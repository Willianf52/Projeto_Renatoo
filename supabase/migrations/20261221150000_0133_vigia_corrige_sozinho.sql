-- ============================================================================
-- 0133: o vigia corrige sozinho o que tem correcao conhecida
--
-- Pedido do dono (21/12/2026): o sistema nao pode parar por um erro que tem
-- correcao sempre igual. Alem da fila de e-mails (0132), agora o vigia:
--
--   * roda de novo, uma vez, a rotina do pg_cron que falhou (so comandos
--     `select manutencao.funcao(...)`, e nunca ele mesmo). Todas sao seguras
--     para repetir: avisos de meta tem chave unica, fechamento e expurgos sao
--     idempotentes. So acusa se a nova tentativa tambem falhar;
--   * reenvia, uma vez, o push que nao chegou ao Expo (sem resposta, 5xx ou
--     429) de aviso da ultima hora. Para isso o envio do push passa por
--     `manutencao.enviar_push()`, que guarda o id do pedido do pg_net em
--     `manutencao.pedidos_de_push`. O alerta de "chamadas com erro" deixa de
--     contar o pedido que foi reenviado (a falha do reenvio ainda conta).
--
-- Cada correcao fica registrada em `manutencao.correcoes_automaticas` (90 dias).
-- Backup atrasado e portal fora do ar continuam so com alerta: corrigir pede
-- chave do GitHub/Vercel guardada no banco, decisao do dono.
-- ============================================================================

create table if not exists manutencao.correcoes_automaticas (
  id bigint generated always as identity primary key,
  feita_em timestamptz not null default now(),
  problema text not null,
  detalhe text not null,
  resolveu boolean not null
);

create table if not exists manutencao.pedidos_de_push (
  pedido bigint primary key,
  notificacao_id bigint not null,
  tentativa smallint not null default 1,
  reenviado boolean not null default false,
  criado_em timestamptz not null default now()
);

create index if not exists pedidos_de_push_criado_em_idx on manutencao.pedidos_de_push (criado_em);

revoke all on manutencao.correcoes_automaticas, manutencao.pedidos_de_push from public, anon, authenticated;

comment on table manutencao.correcoes_automaticas is 'O que o vigia corrigiu sozinho (0133). Guardado por 90 dias.';
comment on table manutencao.pedidos_de_push is 'Pedido do pg_net de cada push, para o vigia reenviar o que nao chegou ao Expo (0133).';

-- ---------------------------------------------------------------------------
-- Envio do push de um aviso (antes dentro do gatilho da 0110)
-- ---------------------------------------------------------------------------
create or replace function manutencao.enviar_push(p_notificacao_id bigint, p_tentativa integer default 1)
returns bigint
language plpgsql
security definer
set search_path = manutencao, public, pg_temp
as $$
declare
  v_mensagens jsonb;
  v_pedido bigint;
begin
  select jsonb_agg(jsonb_build_object(
           'to', d.token,
           'title', n.titulo,
           'body', n.texto,
           'sound', 'default',
           'channelId', 'avisos',
           'priority', 'high',
           'data', jsonb_build_object('notificacao_id', n.id, 'tipo', n.tipo)
         ))
    into v_mensagens
    from public.notificacoes n
    join public.dispositivos_push d on d.usuario_id = n.destinatario_id
   where n.id = p_notificacao_id;

  if v_mensagens is null then
    return null;
  end if;

  if to_regprocedure('net.http_post(text, jsonb, jsonb, jsonb, integer)') is null then
    raise warning 'enviar_push: pg_net indisponivel; aviso % fica so na caixa', p_notificacao_id;
    return null;
  end if;

  execute $q$
    select net.http_post(
      url                  := 'https://exp.host/--/api/v2/push/send',
      body                 := $1,
      params               := '{}'::jsonb,
      headers              := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb,
      timeout_milliseconds := 5000
    )
  $q$ into v_pedido using v_mensagens;

  if v_pedido is not null then
    insert into manutencao.pedidos_de_push (pedido, notificacao_id, tentativa)
    values (v_pedido, p_notificacao_id, p_tentativa)
    on conflict (pedido) do nothing;
  end if;

  return v_pedido;
exception when others then
  -- O push nunca recusa o aviso: ele continua na caixa do portal e do app.
  raise warning 'enviar_push: push nao enviado (aviso %): %', p_notificacao_id, sqlerrm;
  return null;
end;
$$;

revoke all on function manutencao.enviar_push(bigint, integer) from public, anon, authenticated;

create or replace function manutencao.enviar_push_da_notificacao()
returns trigger
language plpgsql
security definer
set search_path = manutencao, public, pg_temp
as $$
begin
  perform manutencao.enviar_push(new.id, 1);
  return null;
exception when others then
  raise warning 'enviar_push_da_notificacao: push nao enviado (aviso %): %', new.id, sqlerrm;
  return null;
end;
$$;

revoke all on function manutencao.enviar_push_da_notificacao() from public, anon, authenticated;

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
  v_chamada bigint;
  v_nova_chamada bigint;
  v_job record;
  v_push record;
  v_erro_job text;
  v_falhas_jobs integer := 0;
  v_texto_jobs text;
  v_total integer := 0;
  v_texto text;
  v_qtd integer;
  v_status integer;
  v_erro text;
  v_url text;
  v_mb numeric;
begin
  select coalesce(ultima_volta, now() - interval '16 minutes'), ping_do_portal, coalesce(falhas_do_portal, 0), chamada_da_fila
    into v_desde, v_ping, v_falhas, v_chamada
    from manutencao.vigia_estado;

  -- 1) Jobs que falharam -----------------------------------------------------------
  -- 0133: cada rotina que falhou roda de novo uma vez, aqui mesmo. So acusa a
  -- que falhou de novo. O proprio vigia fica de fora, e so comando no formato
  -- `select manutencao.funcao(...)` e repetido.
  begin
    if to_regclass('cron.job_run_details') is not null then
      for v_job in execute $q$
        select j.jobname, j.command, left(coalesce(d.return_message, 'sem mensagem'), 200) as msg
          from cron.job_run_details d
          join cron.job j on j.jobid = d.jobid
         where d.status = 'failed' and d.end_time > $1
         order by d.end_time
      $q$ using v_desde
      loop
        v_erro_job := null;
        if v_job.jobname <> 'vigiar-o-sistema'
           and btrim(v_job.command) ~ '^select manutencao\.[a-z0-9_]+\([^;]*\);?$' then
          begin
            execute rtrim(btrim(v_job.command), ';');
          exception when others then
            v_erro_job := left(sqlerrm, 200);
          end;
        else
          v_erro_job := 'sem nova tentativa automática';
        end if;

        insert into manutencao.correcoes_automaticas (problema, detalhe, resolveu)
        values ('jobs', format('%s falhou (%s); nova tentativa: %s', v_job.jobname, v_job.msg, coalesce(v_erro_job, 'deu certo')), v_erro_job is null);

        if v_erro_job is not null then
          v_falhas_jobs := v_falhas_jobs + 1;
          v_texto_jobs := concat_ws(E'\n', v_texto_jobs, format('%s: %s (nova tentativa: %s)', v_job.jobname, v_job.msg, v_erro_job));
        end if;
      end loop;

      if v_falhas_jobs > 0 then
        v_total := v_total + manutencao.alertar(
          'jobs', format('%s rotina(s) automática(s) falharam', v_falhas_jobs), v_texto_jobs);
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
  -- 0132: antes de acusar, chama a fila de novo, em silencio, se houver e-mail
  -- parado: PENDENTE ha mais de 2 minutos desde a ultima tentativa (o aviso do
  -- banco se perdeu ou o envio falhou e voltou a fila) ou ENVIANDO preso ha
  -- mais de 10 (a reserva devolve a fila). Sem isto, so o proximo e-mail novo
  -- ou o cron diario das 08:00 tiravam o e-mail da fila.
  begin
    if exists (select 1 from public.ocorrencia_emails
                where (status = 'PENDENTE' and coalesce(reservado_em, criado_em) < now() - interval '2 minutes')
                   or (status = 'ENVIANDO' and reservado_em < now() - interval '10 minutes'))
       or exists (select 1 from public.checklist_emails
                   where (status = 'PENDENTE' and coalesce(reservado_em, criado_em) < now() - interval '2 minutes')
                      or (status = 'ENVIANDO' and reservado_em < now() - interval '10 minutes'))
       or exists (select 1 from public.meta_emails
                   where (status = 'PENDENTE' and coalesce(reservado_em, criado_em) < now() - interval '2 minutes')
                      or (status = 'ENVIANDO' and reservado_em < now() - interval '10 minutes')) then
      v_nova_chamada := manutencao.chamar_fila_de_emails();
      insert into manutencao.correcoes_automaticas (problema, detalhe, resolveu)
      values ('emails', 'E-mail parado na fila: fila chamada de novo.', v_nova_chamada is not null);
    end if;
  exception when others then
    raise warning 'vigiar (reenvio dos e-mails): %', sqlerrm;
  end;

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
      -- 0133: push que nao chegou ao Expo (sem resposta, erro 5xx ou 429) vai de
      -- novo uma vez, se o aviso for da ultima hora. Erro por aparelho (token
      -- invalido) nao se repete: o pedido inteiro voltaria a quem ja recebeu.
      for v_push in execute $q$
        select p.pedido, p.notificacao_id, p.tentativa,
               coalesce(r.status_code::text, left(coalesce(r.error_msg, 'sem resposta'), 100)) as motivo
          from manutencao.pedidos_de_push p
          join net._http_response r on r.id = p.pedido
         where not p.reenviado
           and p.tentativa < 2
           and p.criado_em > now() - interval '1 hour'
           and (r.error_msg is not null or r.status_code >= 500 or r.status_code = 429)
      $q$
      loop
        update manutencao.pedidos_de_push set reenviado = true where pedido = v_push.pedido;
        insert into manutencao.correcoes_automaticas (problema, detalhe, resolveu)
        values ('push', format('Push do aviso %s falhou (%s): enviado de novo.', v_push.notificacao_id, v_push.motivo),
                manutencao.enviar_push(v_push.notificacao_id, v_push.tentativa + 1) is not null);
      end loop;

      execute $q$
        select count(*)::int
          from net._http_response r
         where r.created > $1
           and r.id is distinct from $2
           and r.id is distinct from $3
           and not exists (select 1 from manutencao.pedidos_de_push p where p.pedido = r.id and p.reenviado)
           and (
             r.error_msg is not null
             or r.status_code >= 400
             or (r.content like '%"status":"error"%' and r.content not like '%DeviceNotRegistered%')
           )
      $q$ into v_qtd using v_desde, v_ping, v_chamada;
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

  delete from manutencao.correcoes_automaticas where feita_em < now() - interval '90 days';

  update manutencao.vigia_estado
     set ultima_volta = now(), ping_do_portal = v_ping, falhas_do_portal = v_falhas, chamada_da_fila = v_nova_chamada;
  return v_total;
end;
$$;

comment on function manutencao.vigiar() is
  'Vigia do sistema (0124, 0131, 0132, 0133): jobs (roda de novo a que falhou), backup, e-mails (chama de novo a fila parada), push (reenvia o que nao chegou ao Expo), limites do plano e portal no ar (avisa na 2a falha seguida); avisa por manutencao.alertar. pg_cron a cada 15 minutos.';

revoke all on function manutencao.vigiar() from public, anon, authenticated;
