-- ============================================================================
-- pgTAP -- o vigia chama de novo a fila de e-mails parada (0132)
--
--   1) E-mail PENDENTE ha menos de 2 minutos: o vigia nao chama a fila.
--   2) PENDENTE ha mais de 2 minutos: chama a fila (um POST para a rota dos
--      e-mails) e nao acusa nada.
--   3) PENDENTE ha mais de 30 minutos: chama e tambem acusa.
--   4) ENVIANDO preso ha mais de 10 minutos: chama.
--   5) A funcao nova e so do banco.
--
-- Os POSTs sao contados em net.http_request_queue, com segredos de teste no
-- Vault (como emails_das_ocorrencias_test.sql).
-- ============================================================================

begin;

select plan(8);

insert into auth.users (id, instance_id, aud, role, email)
values ('f0000000-0000-0000-0000-000000001321', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'vigia.fila@teste.local');

update public.profiles set ativo = true, cargo = 'GESTOR', email = 'vigia.fila@teste.local'
 where id = 'f0000000-0000-0000-0000-000000001321';

delete from manutencao.vigia_destinatarios;
insert into manutencao.vigia_destinatarios (usuario_id, por_email)
values ('f0000000-0000-0000-0000-000000001321', false);

-- Backup recente: o vigia nao acusa backup atrasado no meio do teste.
insert into manutencao.backups_feitos (feito_em) values (now());

create temporary table chamadas (caso text, disponivel boolean, motivo text, posts int, alertas int);

create function pg_temp.posts_desde(p_antes bigint) returns int language plpgsql as $f$
declare v int;
begin
  execute format(
    $q$select count(*)::int from net.http_request_queue
        where id > %s and url = 'http://127.0.0.1:9/api/webhooks/ocorrencia-emails'$q$, p_antes)
    into v;
  return v;
end;
$f$;

create function pg_temp.alertas_de_email() returns int language sql as $f$
  select count(*)::int from public.notificacoes
   where destinatario_id = 'f0000000-0000-0000-0000-000000001321' and chave like 'vigia:emails:%'
$f$;

do $$
declare
  v_antes bigint;
begin
  if to_regclass('vault.decrypted_secrets') is null or to_regclass('net.http_request_queue') is null then
    insert into chamadas (caso, disponivel, motivo) values ('todos', false, 'vault ou pg_net ausentes');
    return;
  end if;

  execute $q$select vault.create_secret('segredo-de-teste-0132', 'webhook_user_updated_secret')$q$;
  execute $q$select vault.create_secret('http://127.0.0.1:9/api/webhooks/user-updated', 'webhook_user_updated_url')$q$;

  -- 1) Recente: nao chama.
  insert into public.meta_emails (chave, destinatario, assunto, corpo, status, criado_em)
  values ('teste-0132-recente', 'alguem@teste.local', 'x', 'x', 'PENDENTE', now() - interval '1 minute');
  execute $q$select coalesce(max(id), 0) from net.http_request_queue$q$ into v_antes;
  perform manutencao.vigiar();
  insert into chamadas values ('recente', true, null, pg_temp.posts_desde(v_antes), pg_temp.alertas_de_email());

  -- 2) Parado ha 5 minutos: chama, sem alerta.
  update public.meta_emails set criado_em = now() - interval '5 minutes' where chave = 'teste-0132-recente';
  execute $q$select coalesce(max(id), 0) from net.http_request_queue$q$ into v_antes;
  perform manutencao.vigiar();
  insert into chamadas values ('parado', true, null, pg_temp.posts_desde(v_antes), pg_temp.alertas_de_email());

  -- 3) Parado ha 40 minutos: chama e acusa.
  update public.meta_emails set criado_em = now() - interval '40 minutes' where chave = 'teste-0132-recente';
  execute $q$select coalesce(max(id), 0) from net.http_request_queue$q$ into v_antes;
  perform manutencao.vigiar();
  insert into chamadas values ('antigo', true, null, pg_temp.posts_desde(v_antes), pg_temp.alertas_de_email());

  -- 4) ENVIANDO preso ha 15 minutos (e nada PENDENTE): chama.
  update public.meta_emails
     set status = 'ENVIANDO', criado_em = now() - interval '20 minutes', reservado_em = now() - interval '15 minutes'
   where chave = 'teste-0132-recente';
  execute $q$select coalesce(max(id), 0) from net.http_request_queue$q$ into v_antes;
  perform manutencao.vigiar();
  insert into chamadas values ('preso', true, null, pg_temp.posts_desde(v_antes), pg_temp.alertas_de_email());
end;
$$;

-- Sem Vault/pg_net os asserts abaixo nao provam nada: este falha e diz o motivo.
select ok(
  not exists (select 1 from chamadas where not disponivel),
  coalesce('Vault e pg_net disponiveis no teste' || (select ' -- ' || motivo from chamadas where not disponivel limit 1), 'Vault e pg_net disponiveis no teste')
);

select is((select posts from chamadas where caso = 'recente'), 0, 'e-mail pendente ha 1 minuto: o vigia nao chama a fila');
select is((select posts from chamadas where caso = 'parado'), 1, 'pendente ha 5 minutos: o vigia chama a fila');
select is((select alertas from chamadas where caso = 'parado'), 0, 'pendente ha 5 minutos: sem alerta');
select is((select posts from chamadas where caso = 'antigo'), 1, 'pendente ha 40 minutos: chama a fila');
select is((select alertas from chamadas where caso = 'antigo'), 1, 'pendente ha 40 minutos: acusa');
select is((select posts from chamadas where caso = 'preso'), 1, 'ENVIANDO preso ha 15 minutos: chama a fila');

select ok(
  not has_function_privilege('authenticated', 'manutencao.chamar_fila_de_emails()', 'EXECUTE')
  and not has_function_privilege('anon', 'manutencao.chamar_fila_de_emails()', 'EXECUTE'),
  'a chamada da fila e so do banco'
);

select * from finish();
rollback;
