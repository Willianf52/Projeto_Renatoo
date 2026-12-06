-- ============================================================================
-- 0124: o vigia do sistema
--
-- Pedido do dono (06/12/2026): um agente "24 horas em monitoracao". Decisao:
-- a vigilancia de rotina nao precisa de IA nem de segredo novo -- mora no
-- proprio banco, num job do pg_cron a cada 15 minutos, e avisa o dono por
-- push, sino e e-mail quando algo quebra. (O resumo diario com IA e um agente
-- agendado fora do repositorio; ele avisa pela mesma `manutencao.alertar`.)
--
-- O QUE O VIGIA CONFERE (`manutencao.vigiar`):
--   1. Job do pg_cron que falhou desde a ultima volta.
--   2. Backup: o workflow `backup-do-banco` passa a registrar cada backup
--      terminado (`manutencao.registrar_backup`); mais de 26 h sem = alerta.
--   3. E-mails das tres filas (ocorrencia, checklist, meta) que FALHARAM nas
--      ultimas 6 h ou estao PENDENTES ha mais de 30 minutos.
--   4. Push recusado pelo Expo (fora "DeviceNotRegistered": app desinstalado
--      nao e defeito do sistema) e chamadas externas com erro.
--   5. Limites do plano gratis: banco acima de 400 MB (de 500) e arquivos
--      acima de 800 MB (de 1 GB).
--   6. Portal no ar: a cada volta o vigia chama `/api/health` pelo pg_net e,
--      na volta seguinte, le a resposta. Sem 200 = alerta.
--   Se o banco inteiro cair, nada aqui roda: quem cobre esse caso e o
--   workflow `vigia-externo` do GitHub.
--
-- QUEM RECEBE: `manutencao.vigia_destinatarios`, preenchida a mao no banco
-- (o repositorio e publico; nada de id ou e-mail de pessoa aqui). Push e
-- sino para todos da lista; e-mail so para quem tem `por_email`.
--
-- SEM ENXURRADA: cada problema avisa no maximo uma vez por janela (6 h; os
-- limites e o backup, 1 dia), pela chave do `notificar` e da fila de e-mail.
--
-- E-MAIL: reaproveita a fila da 0122 (`meta_emails`), que ganha `tipo`
-- (META ou ALERTA) para o portal escolher o rodape.
--
-- Transacional e sem `begin`/`commit` explicito, pela convencao da 0041.
-- ============================================================================

-- 1) A fila de e-mail ganha o tipo ------------------------------------------------

alter table public.meta_emails
  add column if not exists tipo text not null default 'META' check (tipo in ('META', 'ALERTA'));

comment on table public.meta_emails is
  'E-mails do aviso de meta (0122/0123) e dos alertas do vigia (0124): fila de envio. So o service_role le e escreve.';

drop function if exists public.reservar_emails_de_meta(integer, text[]);
create function public.reservar_emails_de_meta(
  p_limite integer default 50,
  p_somente text[] default null
)
returns table (id bigint, destinatario text, assunto text, corpo text, tipo text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
#variable_conflict use_column
begin
  update public.meta_emails
     set status = case when tentativas >= 3 then 'FALHOU' else 'PENDENTE' end,
         erro = coalesce(erro, 'envio interrompido')
   where status = 'ENVIANDO'
     and reservado_em < now() - interval '10 minutes';

  update public.meta_emails
     set status = 'DESCARTADO',
         erro = 'Não enviado em 2 dias: o aviso perdeu o sentido.'
   where status = 'PENDENTE'
     and criado_em < now() - interval '2 days';

  return query
  update public.meta_emails e
     set status = 'ENVIANDO',
         tentativas = e.tentativas + 1,
         reservado_em = now()
   where e.id in (
     select x.id
       from public.meta_emails x
      where x.status = 'PENDENTE'
        and (p_somente is null or x.destinatario = any (p_somente))
      order by x.id
      limit greatest(1, least(coalesce(p_limite, 50), 100))
      for update skip locked
   )
  returning e.id, e.destinatario, e.assunto, e.corpo, e.tipo;
end;
$$;

comment on function public.reservar_emails_de_meta(integer, text[]) is
  'Entrega um lote da fila meta_emails (metas e alertas do vigia) para envio, sem repetir entre chamadas simultaneas. So o service_role executa. 0122/0124.';

revoke all on function public.reservar_emails_de_meta(integer, text[]) from public, anon, authenticated;
grant execute on function public.reservar_emails_de_meta(integer, text[]) to service_role;

-- 2) Estado do vigia ----------------------------------------------------------------

create table if not exists manutencao.vigia_destinatarios (
  usuario_id uuid primary key references public.profiles (id) on delete cascade,
  por_email boolean not null default true
);

comment on table manutencao.vigia_destinatarios is
  'Quem recebe os alertas do vigia (0124): push e sino para todos; e-mail para quem tem por_email. Preenchida a mao no banco.';

create table if not exists manutencao.backups_feitos (
  id bigint generated always as identity primary key,
  feito_em timestamptz not null default now(),
  tamanho bigint
);

comment on table manutencao.backups_feitos is
  'Cada backup terminado pelo workflow backup-do-banco (0124). O vigia alerta com mais de 26 h sem nenhum.';

-- O primeiro registro e o momento da migration: sem ele, o vigia acusaria
-- "sem backup" ate o proximo backup rodar.
insert into manutencao.backups_feitos (feito_em, tamanho)
select now(), null
 where not exists (select 1 from manutencao.backups_feitos);

create table if not exists manutencao.vigia_estado (
  unica boolean primary key default true check (unica),
  ultima_volta timestamptz,
  ping_do_portal bigint
);

insert into manutencao.vigia_estado (unica) values (true) on conflict (unica) do nothing;

revoke all on manutencao.vigia_destinatarios, manutencao.backups_feitos, manutencao.vigia_estado from public, anon, authenticated;

-- 3) Registrar o backup (chamada pelo workflow, com a conexao de producao) -----------

create or replace function manutencao.registrar_backup(p_tamanho bigint default null)
returns void
language sql
security definer
set search_path = manutencao, pg_temp
as $$
  insert into manutencao.backups_feitos (tamanho) values (p_tamanho);
  delete from manutencao.backups_feitos where feito_em < now() - interval '90 days';
$$;

revoke all on function manutencao.registrar_backup(bigint) from public, anon, authenticated;

-- 4) Avisar o dono --------------------------------------------------------------------

create or replace function manutencao.alertar(
  p_problema text,
  p_titulo text,
  p_texto text,
  p_janela interval default interval '6 hours'
)
returns integer
language plpgsql
security definer
set search_path = manutencao, public, pg_temp
as $$
declare
  v_segundos double precision := greatest(extract(epoch from p_janela), 60);
  v_chave text := format(
    'vigia:%s:%s',
    p_problema,
    to_char(to_timestamp(floor(extract(epoch from now()) / v_segundos) * v_segundos), 'YYYYMMDDHH24MI')
  );
  v_criados integer;
begin
  v_criados := manutencao.notificar(
    (select array_agg(usuario_id) from manutencao.vigia_destinatarios),
    'ALERTA_DO_SISTEMA',
    left(p_titulo, 120),
    left(coalesce(p_texto, ''), 1000),
    null,
    v_chave
  );

  -- So manda e-mail se o aviso e novo nesta janela (o notificar criou algo).
  if coalesce(v_criados, 0) > 0 then
    begin
      insert into public.meta_emails (chave, destinatario, assunto, corpo, tipo)
      select v_chave, lower(btrim(p.email)), left('Alerta do sistema: ' || p_titulo, 300), left(coalesce(p_texto, ''), 19000), 'ALERTA'
        from manutencao.vigia_destinatarios d
        join public.profiles p on p.id = d.usuario_id
       where d.por_email
         and p.ativo
         and coalesce(btrim(p.email), '') <> ''
      on conflict (chave, destinatario) do nothing;
    exception when others then
      raise warning 'alertar: e-mail nao enfileirado (%): %', p_problema, sqlerrm;
    end;
  end if;

  return coalesce(v_criados, 0);
end;
$$;

comment on function manutencao.alertar(text, text, text, interval) is
  'Alerta ao dono (vigia_destinatarios): push e sino, e e-mail a quem tem por_email; no maximo um por problema por janela. 0124.';

revoke all on function manutencao.alertar(text, text, text, interval) from public, anon, authenticated;

-- 5) O vigia ----------------------------------------------------------------------------

create or replace function manutencao.vigiar()
returns integer
language plpgsql
security definer
set search_path = manutencao, public, pg_temp
as $$
declare
  v_desde timestamptz;
  v_ping bigint;
  v_total integer := 0;
  v_texto text;
  v_qtd integer;
  v_status integer;
  v_erro text;
  v_url text;
  v_mb numeric;
begin
  select coalesce(ultima_volta, now() - interval '16 minutes'), ping_do_portal
    into v_desde, v_ping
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
      -- Sem linha: o pg_net ainda nao processou; fica para a proxima volta.
      if found and (v_status is distinct from 200) then
        v_total := v_total + manutencao.alertar(
          'portal',
          'Portal fora do ar ou com problema',
          format('A verificação de saúde do portal respondeu %s. Confira a Vercel e o Supabase.',
                 coalesce(v_status::text, 'sem resposta (' || left(coalesce(v_erro, 'erro desconhecido'), 150) || ')')));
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

  update manutencao.vigia_estado set ultima_volta = now(), ping_do_portal = v_ping;
  return v_total;
end;
$$;

comment on function manutencao.vigiar() is
  'Vigia do sistema (0124): jobs, backup, e-mails, push, limites do plano e portal no ar; avisa por manutencao.alertar. pg_cron a cada 15 minutos.';

revoke all on function manutencao.vigiar() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'vigiar-o-sistema';
    perform cron.schedule('vigiar-o-sistema', '*/15 * * * *', $cron$select manutencao.vigiar()$cron$);
  end if;
end;
$$;
