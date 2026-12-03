-- ============================================================================
-- pgTAP -- o aviso da meta de visitas tambem por e-mail (migration 0122)
--
--   1) Cada inspetor abaixo da meta recebe o proprio e-mail, alem do aviso.
--   2) Os gestores da trava recebem UM e-mail com todos os inspetores; o
--      gestor fora da trava, nenhum.
--   3) Rodar de novo no mesmo dia nao repete e-mail.
--   4) A fila nao aparece pela API.
-- ============================================================================

begin;

select plan(8);

insert into auth.users (id, instance_id, aud, role, email)
values
  ('f0000000-0000-0000-0000-000000001221', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'meta22.gestor@teste.local'),
  ('f0000000-0000-0000-0000-000000001222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'meta22.fora@teste.local'),
  ('f0000000-0000-0000-0000-000000001223', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'meta22.ana@teste.local'),
  ('f0000000-0000-0000-0000-000000001224', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'meta22.bruno@teste.local');

update public.profiles set ativo = true, cargo = 'GESTOR', email = 'meta22.gestor@teste.local'
 where id = 'f0000000-0000-0000-0000-000000001221';
update public.profiles set ativo = true, cargo = 'GESTOR', email = 'meta22.fora@teste.local'
 where id = 'f0000000-0000-0000-0000-000000001222';
update public.profiles set ativo = true, cargo = 'INSPETOR', email = 'meta22.ana@teste.local', nome_completo = 'Ana Teste'
 where id = 'f0000000-0000-0000-0000-000000001223';
update public.profiles set ativo = true, cargo = 'INSPETOR', email = 'meta22.bruno@teste.local', nome_completo = 'Bruno Teste'
 where id = 'f0000000-0000-0000-0000-000000001224';

-- So o primeiro gestor esta na trava (como hoje: a lista do dono).
update manutencao.aviso_de_inspecao set somente_para = array['meta22.gestor@teste.local'];

insert into public.grupos_sites (nome) values ('Grupo 0122');
insert into public.sites (grupo_site_id, nome)
  select id, s from public.grupos_sites, unnest(array['Posto A 0122', 'Posto B 0122']) as s where nome = 'Grupo 0122';

-- Ana: 2 lugares sem visita; Bruno: 1. Semana de 30/11 a 06/12/2026; o aviso
-- semanal e na sexta, 04/12.
insert into public.metas_de_visita (usuario_id, site_id, periodo, quantidade, inicia_em)
select u, s.id, 'SEMANAL', 2, '2026-11-01'
  from (values ('f0000000-0000-0000-0000-000000001223'::uuid, 'Posto A 0122'),
               ('f0000000-0000-0000-0000-000000001223'::uuid, 'Posto B 0122'),
               ('f0000000-0000-0000-0000-000000001224'::uuid, 'Posto A 0122')) as m(u, site)
  join public.sites s on s.nome = m.site;

-- 1) Inspetores ------------------------------------------------------------------
select is(
  manutencao.avisar_metas(array['SEMANAL'], '2026-12-04'),
  2,
  'o aviso no sino e no celular continua: um por inspetor abaixo da meta'
);

select is(
  (select array_agg(destinatario order by destinatario) from public.meta_emails
    where destinatario like 'meta22.%' and destinatario not like 'meta22.gestor%' and destinatario not like 'meta22.fora%'),
  array['meta22.ana@teste.local', 'meta22.bruno@teste.local'],
  'cada inspetor recebe o proprio e-mail'
);

select ok(
  (select corpo like '%Posto A 0122: 0 de 2 visitas%' and corpo like '%Posto B 0122: 0 de 2 visitas%' and corpo like '%06/12/2026%'
     from public.meta_emails where destinatario = 'meta22.ana@teste.local'),
  'o e-mail do inspetor lista os lugares e o ultimo dia do prazo'
);

-- 2) Gestores --------------------------------------------------------------------
select is(
  (select count(*)::int from public.meta_emails where destinatario = 'meta22.gestor@teste.local'),
  1,
  'o gestor da trava recebe um e-mail so'
);

select ok(
  (select corpo like '%Ana Teste%' and corpo like '%Bruno Teste%' and assunto = 'Metas de visita: 2 inspetores abaixo da meta'
     from public.meta_emails where destinatario = 'meta22.gestor@teste.local'),
  'o e-mail da gestao traz todos os inspetores abaixo da meta'
);

select is(
  (select count(*)::int from public.meta_emails where destinatario = 'meta22.fora@teste.local'),
  0,
  'o gestor fora da trava nao recebe'
);

-- 3) De novo no mesmo dia ---------------------------------------------------------
select manutencao.avisar_metas(array['SEMANAL'], '2026-12-04');

select is(
  (select count(*)::int from public.meta_emails where destinatario like 'meta22.%'),
  3,
  'rodar de novo no mesmo dia nao repete e-mail'
);

-- 4) Fora da API ------------------------------------------------------------------
select ok(
  not has_function_privilege('authenticated', 'public.reservar_emails_de_meta(integer, text[])', 'EXECUTE')
  and not has_table_privilege('authenticated', 'public.meta_emails', 'SELECT'),
  'a fila e a reserva sao so do service_role'
);

select * from finish();
rollback;
