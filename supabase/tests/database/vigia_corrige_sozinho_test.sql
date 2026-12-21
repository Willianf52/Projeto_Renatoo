-- ============================================================================
-- pgTAP -- o vigia corrige sozinho (0133)
--
--   1) Push que nao chegou ao Expo (sem resposta) vai de novo uma vez; o
--      pedido reenviado nao conta como chamada com erro; a falha do reenvio
--      conta e nao gera terceira tentativa.
--   2) Rotina do pg_cron que falhou roda de novo; se der certo, nada de
--      alerta; se falhar de novo, alerta.
--   3) Cada correcao fica registrada.
-- ============================================================================

begin;

select plan(9);

insert into auth.users (id, instance_id, aud, role, email) values
  ('f0000000-0000-0000-0000-000000001331', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'vigia.corrige@teste.local'),
  ('f0000000-0000-0000-0000-000000001332', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'push.corrige@teste.local');

update public.profiles set ativo = true, cargo = 'GESTOR'
 where id in ('f0000000-0000-0000-0000-000000001331', 'f0000000-0000-0000-0000-000000001332');

delete from manutencao.vigia_destinatarios;
insert into manutencao.vigia_destinatarios (usuario_id, por_email)
values ('f0000000-0000-0000-0000-000000001331', false);

insert into manutencao.backups_feitos (feito_em) values (now());

-- So o usuario 2 tem celular: os alertas do vigia (usuario 1) nao geram push.
insert into public.dispositivos_push (token, usuario_id)
values ('ExponentPushToken[teste0133abcdefgh]', 'f0000000-0000-0000-0000-000000001332');

create function pg_temp.alertas(p_problema text) returns int language sql as $f$
  select count(*)::int from public.notificacoes
   where destinatario_id = 'f0000000-0000-0000-0000-000000001331' and chave like 'vigia:' || p_problema || ':%'
$f$;

create temporary table r (caso text primary key, valor int);

-- ---------------------------------------------------------------------------
-- 1) Push
-- ---------------------------------------------------------------------------
do $$
declare
  v_aviso bigint;
  v_pedido bigint;
  v_reenvio bigint;
begin
  if to_regprocedure('net.http_post(text, jsonb, jsonb, jsonb, integer)') is null then
    insert into r values ('push_disponivel', 0);
    return;
  end if;
  insert into r values ('push_disponivel', 1);

  insert into public.notificacoes (destinatario_id, tipo, titulo, texto)
  values ('f0000000-0000-0000-0000-000000001332', 'META_DE_VISITA', 'Teste 0133', 'Push de teste')
  returning id into v_aviso;

  select pedido into v_pedido from manutencao.pedidos_de_push where notificacao_id = v_aviso and tentativa = 1;
  insert into r values ('pedido_guardado', (v_pedido is not null)::int);

  execute 'insert into net._http_response (id, status_code, timed_out, error_msg) values ($1, null, true, $2)'
    using v_pedido, 'Timeout of 5000 ms reached (teste 0133)';

  update manutencao.vigia_estado set ultima_volta = now() - interval '1 minute';
  perform manutencao.vigiar();

  select pedido into v_reenvio from manutencao.pedidos_de_push where notificacao_id = v_aviso and tentativa = 2;
  insert into r values ('reenviado', (v_reenvio is not null)::int);
  insert into r values ('alerta_apos_reenvio', pg_temp.alertas('chamadas'));

  -- O reenvio tambem falha: agora acusa, e nao tenta a terceira vez.
  execute 'insert into net._http_response (id, status_code, timed_out, error_msg) values ($1, 503, false, null)'
    using v_reenvio;
  update manutencao.vigia_estado set ultima_volta = now() - interval '1 minute';

  perform manutencao.vigiar();

  insert into r values ('terceira', (select count(*)::int from manutencao.pedidos_de_push where notificacao_id = v_aviso));
  insert into r values ('alerta_reenvio_falhou', pg_temp.alertas('chamadas'));
end;
$$;

select ok((select valor from r where caso = 'push_disponivel') = 1, 'pg_net disponivel no teste');
select is((select valor from r where caso = 'pedido_guardado'), 1, 'o push guarda o pedido do pg_net');
select is((select valor from r where caso = 'reenviado'), 1, 'push sem resposta vai de novo');
select is((select valor from r where caso = 'alerta_apos_reenvio'), 0, 'o pedido reenviado nao vira alerta');
select is((select valor from r where caso = 'terceira'), 2, 'nao ha terceira tentativa');
select is((select valor from r where caso = 'alerta_reenvio_falhou'), 1, 'a falha do reenvio vira alerta');

-- ---------------------------------------------------------------------------
-- 2) Rotina do pg_cron
-- ---------------------------------------------------------------------------
create table manutencao.teste_0133 (n int not null default 0, quebrar boolean not null default false);
insert into manutencao.teste_0133 values (0, false);

create function manutencao.rotina_de_teste_0133() returns int language plpgsql as $f$
begin
  if (select quebrar from manutencao.teste_0133) then
    raise exception 'quebrada de proposito';
  end if;
  update manutencao.teste_0133 set n = n + 1;
  return 1;
end;
$f$;

do $$
declare
  v_job bigint;
begin
  if to_regclass('cron.job_run_details') is null then
    insert into r values ('cron', 0);
    return;
  end if;
  insert into r values ('cron', 1);

  execute $q$select cron.schedule('teste-0133', '0 0 1 1 *', 'select manutencao.rotina_de_teste_0133()')$q$ into v_job;

  -- Falhou e a nova tentativa da certo.
  update manutencao.vigia_estado set ultima_volta = now() - interval '1 minute';
  execute $q$insert into cron.job_run_details (jobid, runid, job_pid, database, username, command, status, return_message, start_time, end_time)
             values ($1, 913301, 0, current_database(), current_user, 'x', 'failed', 'falha de teste', now(), now())$q$ using v_job;
  perform manutencao.vigiar();
  insert into r values ('rodou_de_novo', (select n from manutencao.teste_0133));
  insert into r values ('alerta_jobs_ok', pg_temp.alertas('jobs'));

  -- Falhou e a nova tentativa falha tambem.
  update manutencao.teste_0133 set quebrar = true;
  update manutencao.vigia_estado set ultima_volta = now() - interval '1 minute';
  execute $q$insert into cron.job_run_details (jobid, runid, job_pid, database, username, command, status, return_message, start_time, end_time)
             values ($1, 913302, 0, current_database(), current_user, 'x', 'failed', 'falha de teste', now(), now())$q$ using v_job;
  perform manutencao.vigiar();
  insert into r values ('alerta_jobs_falhou', pg_temp.alertas('jobs'));
end;
$$;

select ok(
  (select valor from r where caso = 'cron') = 0
  or ((select valor from r where caso = 'rodou_de_novo') = 1 and (select valor from r where caso = 'alerta_jobs_ok') = 0),
  'rotina que falhou roda de novo e, dando certo, nao acusa'
);
select ok(
  (select valor from r where caso = 'cron') = 0 or (select valor from r where caso = 'alerta_jobs_falhou') = 1,
  'rotina que falha de novo acusa'
);

select ok(
  (select count(*) from manutencao.correcoes_automaticas where problema = 'push') >= 1,
  'as correcoes ficam registradas'
);

select * from finish();
rollback;
