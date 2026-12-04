-- ============================================================================
-- pgTAP -- a fila de e-mail das metas (0122) e o lembrete sem e-mail (0123)
--
--   1) O lembrete antes do prazo continua indo ao inspetor por push e sino.
--   2) Ele NAO manda e-mail (decisao do dono, 0123: e-mail so aos gestores e
--      so depois do prazo, ver push_de_meta_nao_cumprida_test.sql).
--   3) A fila e a reserva sao so do service_role.
-- ============================================================================

begin;

select plan(3);

insert into auth.users (id, instance_id, aud, role, email)
values
  ('f0000000-0000-0000-0000-000000001221', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'meta22.gestor@teste.local'),
  ('f0000000-0000-0000-0000-000000001223', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'meta22.ana@teste.local');

update public.profiles set ativo = true, cargo = 'GESTOR', email = 'meta22.gestor@teste.local'
 where id = 'f0000000-0000-0000-0000-000000001221';
update public.profiles set ativo = true, cargo = 'INSPETOR', email = 'meta22.ana@teste.local', nome_completo = 'Ana Teste'
 where id = 'f0000000-0000-0000-0000-000000001223';

update manutencao.aviso_de_inspecao set somente_para = array['meta22.gestor@teste.local'];

insert into public.grupos_sites (nome) values ('Grupo 0122');
insert into public.sites (grupo_site_id, nome) select id, 'Posto A 0122' from public.grupos_sites where nome = 'Grupo 0122';

-- Ana abaixo da meta na semana de 30/11 a 06/12/2026; o lembrete e na sexta, 04/12.
insert into public.metas_de_visita (usuario_id, site_id, periodo, quantidade, inicia_em)
select 'f0000000-0000-0000-0000-000000001223', id, 'SEMANAL', 2, '2026-11-01' from public.sites where nome = 'Posto A 0122';

select is(
  manutencao.avisar_metas(array['SEMANAL'], '2026-12-04'),
  1,
  'o lembrete ao inspetor continua no sino e no celular'
);

select is(
  (select count(*)::int from public.meta_emails where destinatario like 'meta22.%'),
  0,
  'o lembrete antes do prazo nao manda e-mail a ninguem'
);

select ok(
  not has_function_privilege('authenticated', 'public.reservar_emails_de_meta(integer, text[])', 'EXECUTE')
  and not has_table_privilege('authenticated', 'public.meta_emails', 'SELECT'),
  'a fila e a reserva sao so do service_role'
);

select * from finish();
rollback;
