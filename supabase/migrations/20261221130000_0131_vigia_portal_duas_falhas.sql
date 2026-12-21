-- ============================================================================
-- 0131: o vigia so avisa "portal fora do ar" na segunda falha seguida
--
-- Em 21/12/2026 as 08:30 a verificacao de saude do portal (pg_net -> Vercel)
-- ficou 10 s presa no handshake TLS e estourou o tempo; a das 08:45 ja
-- respondeu 200, o monitor de uptime do Sentry (a cada 60 s) nao viu queda e a
-- Vercel nao teve erro. Mesmo assim o dono recebeu "Portal fora do ar ou com
-- problema" por e-mail, push e sino: o vigia da 0124 avisava na PRIMEIRA falha.
--
-- Agora `manutencao.vigia_estado.falhas_do_portal` conta as falhas seguidas:
-- volta com 200 zera, sem 200 soma, e o alerta so sai a partir da segunda
-- (portal fora ha ~15 minutos). Resposta ainda nao processada pelo pg_net nao
-- conta nem zera. O resto do vigia e a 0124 sem mudanca.
--
-- Achado pelo pgTAP desta migration: na 0124 o teste "sem linha" usava FOUND
-- depois de um EXECUTE ... INTO, que nao atualiza o FOUND; um ping ainda nao
-- gravado podia virar alerta "sem resposta (erro desconhecido)". Agora a
-- contagem vem do GET DIAGNOSTICS.
-- ============================================================================

alter table manutencao.vigia_estado
  add column if not exists falhas_do_portal integer not null default 0;

create or replace function manutencao.vigiar()
returns integer
language plpgsql
security definer
set search_path = manutencao, public, pg_temp
as $$
declare
  v_desde timestamptz;
  v_ping bigint;
  v_falhas integer;
  v_total integer := 0;
  v_texto text;
  v_qtd integer;
  v_status integer;
  v_erro text;
  v_url text;
  v_mb numeric;
begin
  select coalesce(ultima_volta, now() - interval '16 minutes'), ping_do_portal, coalesce(falhas_do_portal, 0)
    into v_desde, v_ping, v_falhas
    from manutencao.vigia_estado;

  -- 1) Jobs que falharam ------------------------------------------------------------
  begin
    if to_regclass('cron.job_run_details') is not null then
      execute $q$
        select count(*)::int,
               string_agg(format('%s: %s', j.jobname, left(coalesce(d.return_message, 'sem mensagem'), 200)), E'\n')
          from cron.job_run_details d
          join cron.job j on j.jobid = d.jobid
         where d.status = 'failed' and d.end_time > $1
      $q$ into v_qtd, v_texto using v_desde;
      if v_qtd > 0 then
        v_total := v_total + manutencao.alertar(
          'jobs', format('%s rotina(s) automática(s) falharam', v_qtd), v_texto);
      end if;
    end if;
  exception when others then
    raise warning 'vigiar (jobs): %', sqlerrm;
  end;

  -- 2) Backup -----------------------------------------------------------------------
  begin
    if (select max(feito_em) from manutencao.backups_feitos) < now() - interval '26 hours' then
      v_total := v_total + manutencao.alertar(
        'backup',
        'Backup do banco atrasado',
        format('O último backup terminado foi em %s. Confira o workflow "Backup do banco" no GitHub.',
               to_char((select max(feito_em) from manutencao.backups_feitos) at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI')),
        interval '1 day');
    end if;
  exception when others then
    raise warning 'vigiar (backup): %', sqlerrm;
  end;

  -- 3) E-mails ----------------------------------------------------------------------
  begin
    select count(*) filter (where status = 'FALHOU' and criado_em > now() - interval '6 hours'),
           count(*) filter (where status = 'PENDENTE' and criado_em < now() - interval '30 minutes')
      into v_qtd, v_status
      from (
        select status, criado_em from public.ocorrencia_emails where status in ('FALHOU', 'PENDENTE')
        union all
        select status, criado_em from public.checklist_emails where status in ('FALHOU', 'PENDENTE')
        union all
        select status, criado_em from public.meta_emails where status in ('FALHOU', 'PENDENTE')
      ) e;
    if v_qtd > 0 or v_status > 0 then
      v_total := v_total + manutencao.alertar(
        'emails',
        'E-mails do sistema com problema',
        format('%s e-mail(s) falharam nas últimas 6 horas e %s estão parados na fila há mais de 30 minutos. Confira a Resend e o log da Vercel.',
               v_qtd, v_status));
    end if;
  exception when others then
    raise warning 'vigiar (emails): %', sqlerrm;
  end;

  -- 4) Push e chamadas externas -------------------------------------------------------
  begin
    if to_regclass('net._http_response') is not null then
      execute $q$
        select count(*)::int
          from net._http_response r
         where r.created > $1
           and r.id is distinct from $2
           and (
             r.error_msg is not null
             or r.status_code >= 400
             or (r.content like '%"status":"error"%' and r.content not like '%DeviceNotRegistered%')
           )
      $q$ into v_qtd using v_desde, v_ping;
      if v_qtd > 0 then
        v_total := v_total + manutencao.alertar(
          'chamadas',
          'Push ou aviso ao portal com erro',
          format('%s chamada(s) do banco para fora (push do Expo ou aviso ao portal) falharam nos últimos minutos.', v_qtd));
      end if;
    end if;
  exception when others then
    raise warning 'vigiar (chamadas): %', sqlerrm;
  end;

  -- 5) Limites do plano gratis -----------------------------------------------------------
  begin
    v_mb := pg_database_size(current_database()) / 1024.0 / 1024.0;
    if v_mb > 400 then
      v_total := v_total + manutencao.alertar(
        'limite-banco', 'Banco perto do limite do plano grátis',
        format('O banco está com %s MB de 500 MB.', round(v_mb)), interval '1 day');
    end if;
    select coalesce(sum((metadata->>'size')::bigint), 0) / 1024.0 / 1024.0 into v_mb from storage.objects;
    if v_mb > 800 then
      v_total := v_total + manutencao.alertar(
        'limite-arquivos', 'Arquivos perto do limite do plano grátis',
        format('Fotos, assinaturas e PDFs somam %s MB de 1 GB.', round(v_mb)), interval '1 day');
    end if;
  exception when others then
    raise warning 'vigiar (limites): %', sqlerrm;
  end;

  -- 6) Portal no ar: le a resposta do ping anterior e manda o proximo ----------------------
  begin
    if v_ping is not null and to_regclass('net._http_response') is not null then
      execute 'select status_code, error_msg from net._http_response where id = $1'
        into v_status, v_erro using v_ping;
      -- EXECUTE nao atualiza o FOUND (na 0124 ele vinha do comando anterior);
      -- a contagem de linhas sai do GET DIAGNOSTICS.
      get diagnostics v_qtd = row_count;
      -- Sem linha: o pg_net ainda nao processou; fica para a proxima volta
      -- (e a contagem de falhas nao muda).
      if v_qtd > 0 then
        if v_status = 200 then
          v_falhas := 0;
        else
          v_falhas := v_falhas + 1;
          -- 0131: uma falha sozinha e soluco de rede (21/12/2026, 10 s de
          -- handshake entre o banco e a Vercel); so avisa na segunda seguida,
          -- ou seja, com o portal fora ha uns 15 minutos.
          if v_falhas >= 2 then
            v_total := v_total + manutencao.alertar(
              'portal',
              'Portal fora do ar ou com problema',
              format('A verificação de saúde do portal falhou %s vezes seguidas (a última respondeu %s). Confira a Vercel e o Supabase.',
                     v_falhas,
                     coalesce(v_status::text, 'sem resposta (' || left(coalesce(v_erro, 'erro desconhecido'), 150) || ')')));
          end if;
        end if;
      end if;
    end if;

    v_ping := null;
    if to_regclass('vault.decrypted_secrets') is not null
       and to_regprocedure('net.http_get(text, jsonb, jsonb, integer)') is not null then
      -- O endereco do portal sai do mesmo segredo dos webhooks (0053/0065).
      execute $q$select decrypted_secret from vault.decrypted_secrets where name = 'webhook_user_updated_url'$q$
        into v_url;
      v_url := regexp_replace(v_url, '/api/webhooks/user-updated/?$', '/api/health');
      if v_url ~ '^https://[^/]+/api/health$' then
        execute 'select net.http_get(url := $1, timeout_milliseconds := 10000)' into v_ping using v_url;
      end if;
    end if;
  exception when others then
    raise warning 'vigiar (portal): %', sqlerrm;
  end;

  update manutencao.vigia_estado set ultima_volta = now(), ping_do_portal = v_ping, falhas_do_portal = v_falhas;
  return v_total;
end;
$$;

comment on function manutencao.vigiar() is
  'Vigia do sistema (0124, 0131): jobs, backup, e-mails, push, limites do plano e portal no ar (avisa na 2a falha seguida); avisa por manutencao.alertar. pg_cron a cada 15 minutos.';

revoke all on function manutencao.vigiar() from public, anon, authenticated;
