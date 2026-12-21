-- ============================================================================
-- pgTAP -- o vigia so avisa "portal fora do ar" na segunda falha seguida (0131)
--
--   1) Uma falha sozinha conta, mas nao avisa.
--   2) A segunda seguida avisa.
--   3) Uma resposta 200 zera a contagem; depois dela, uma falha volta a
--      nao avisar.
--   4) Resposta ainda nao processada pelo pg_net nao conta nem zera.
--
-- As respostas do ping sao linhas falsas em net._http_response, apontadas em
-- manutencao.vigia_estado.ping_do_portal antes de cada volta.
-- ============================================================================

begin;

select plan(7);

insert into auth.users (id, instance_id, aud, role, email)
values ('f0000000-0000-0000-0000-000000001311', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'vigia.portal@teste.local');

update public.profiles set ativo = true, cargo = 'GESTOR', email = 'vigia.portal@teste.local'
 where id = 'f0000000-0000-0000-0000-000000001311';

delete from manutencao.vigia_destinatarios;
insert into manutencao.vigia_destinatarios (usuario_id, por_email)
values ('f0000000-0000-0000-0000-000000001311', true);

-- Backup recente: o vigia nao acusa backup atrasado no meio do teste.
insert into manutencao.backups_feitos (feito_em) values (now());

insert into net._http_response (id, status_code, timed_out, error_msg) values
  (913101, null, true, 'Timeout of 10000 ms reached (teste 0131)'),
  (913102, 503, false, null),
  (913103, 200, false, null),
  (913104, null, true, 'Timeout of 10000 ms reached (teste 0131)');

create function pg_temp.avisos_do_portal() returns integer language sql as $$
  select count(*)::int from public.notificacoes
   where destinatario_id = 'f0000000-0000-0000-0000-000000001311' and chave like 'vigia:portal:%'
$$;

-- 1) Primeira falha: conta, nao avisa ------------------------------------------------
update manutencao.vigia_estado set ping_do_portal = 913101, falhas_do_portal = 0;
select manutencao.vigiar();

select is(pg_temp.avisos_do_portal(), 0, 'uma falha sozinha nao avisa');
select is((select falhas_do_portal from manutencao.vigia_estado), 1, 'a falha fica contada');

-- 4) Resposta que o pg_net ainda nao gravou: nao conta nem zera ------------------------
update manutencao.vigia_estado set ping_do_portal = 913199;
select manutencao.vigiar();

select is((select falhas_do_portal from manutencao.vigia_estado), 1, 'ping sem resposta gravada nao mexe na contagem');

-- 2) Segunda falha seguida: avisa --------------------------------------------------------
update manutencao.vigia_estado set ping_do_portal = 913102;
select manutencao.vigiar();

select is(pg_temp.avisos_do_portal(), 1, 'a segunda falha seguida avisa');
select ok(
  exists (select 1 from public.meta_emails
           where chave like 'vigia:portal:%' and destinatario = 'vigia.portal@teste.local'
             and corpo like '%2 vezes seguidas%'),
  'o e-mail diz quantas falhas seguidas'
);

-- 3) Resposta 200 zera; a falha seguinte volta a nao contar como segunda ------------------
update manutencao.vigia_estado set ping_do_portal = 913103;
select manutencao.vigiar();

select is((select falhas_do_portal from manutencao.vigia_estado), 0, 'resposta 200 zera a contagem');

update manutencao.vigia_estado set ping_do_portal = 913104;
select manutencao.vigiar();

select is((select falhas_do_portal from manutencao.vigia_estado), 1, 'depois do 200, uma falha conta de novo a partir de 1');

select * from finish();
rollback;
