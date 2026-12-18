-- ============================================================================
-- pgTAP -- grupos extras do site (migration 0130)
--
-- O que nao pode acontecer: um grupo extra dar a um CLIENTE visao de um site
-- de outro cliente. O escopo continua so pelo grupo principal.
--
--   1) RLS ligado e sem acesso para anon.
--   2) O GESTOR inclui e apaga extras.
--   3) O INSPETOR (nao administra cadastro) nao inclui.
--   4) O CLIENTE do grupo A, posto como extra num site do grupo B, NAO ve o
--      site nem a linha do extra.
--   5) O CLIENTE ve o extra de um site do proprio grupo, e nao escreve.
-- ============================================================================

begin;

select plan(10);

create temporary table ids_teste (chave text primary key, valor bigint);
grant select, insert on ids_teste to public;

insert into auth.users (id, instance_id, aud, role, email)
values
  ('f0000000-0000-0000-0000-000000001301', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'extras.gestor.0130@teste.local'),
  ('f0000000-0000-0000-0000-000000001302', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'extras.inspetor.0130@teste.local'),
  ('f0000000-0000-0000-0000-000000001303', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'extras.cliente.0130@teste.local');

update public.profiles set ativo = true, cargo = 'GESTOR'   where id = 'f0000000-0000-0000-0000-000000001301';
update public.profiles set ativo = true, cargo = 'INSPETOR' where id = 'f0000000-0000-0000-0000-000000001302';
update public.profiles set ativo = true, cargo = 'CLIENTE'  where id = 'f0000000-0000-0000-0000-000000001303';

insert into public.grupos_sites (nome) values ('Grupo Extras 0130 A'), ('Grupo Extras 0130 B'), ('Grupo Extras 0130 C');
insert into ids_teste (chave, valor) select 'gA', id from public.grupos_sites where nome = 'Grupo Extras 0130 A';
insert into ids_teste (chave, valor) select 'gB', id from public.grupos_sites where nome = 'Grupo Extras 0130 B';
insert into ids_teste (chave, valor) select 'gC', id from public.grupos_sites where nome = 'Grupo Extras 0130 C';

-- O CLIENTE e do grupo A.
insert into public.grupos_sites_clientes (grupo_site_id, profile_id)
values ((select valor from ids_teste where chave = 'gA'), 'f0000000-0000-0000-0000-000000001303');

insert into public.sites (grupo_site_id, nome) values
  ((select valor from ids_teste where chave = 'gA'), 'Site do A 0130'),
  ((select valor from ids_teste where chave = 'gB'), 'Site do B 0130');
insert into ids_teste (chave, valor) select 'sA', id from public.sites where nome = 'Site do A 0130';
insert into ids_teste (chave, valor) select 'sB', id from public.sites where nome = 'Site do B 0130';

-- 1) RLS e anon
select ok(
  (select relrowsecurity from pg_class where oid = 'public.sites_grupos_extras'::regclass),
  'RLS ligado em sites_grupos_extras'
);
select ok(
  not has_table_privilege('anon', 'public.sites_grupos_extras', 'select'),
  'anon nao le sites_grupos_extras'
);

-- 2) GESTOR inclui (site do B ganha o grupo A como extra; site do A ganha o C)
set local role authenticated;
set local "request.jwt.claims" to '{"sub": "f0000000-0000-0000-0000-000000001301", "role": "authenticated"}';

select lives_ok(
  format($$ insert into public.sites_grupos_extras (site_id, grupo_site_id) values (%s, %s), (%s, %s) $$,
    (select valor from ids_teste where chave = 'sB'), (select valor from ids_teste where chave = 'gA'),
    (select valor from ids_teste where chave = 'sA'), (select valor from ids_teste where chave = 'gC')),
  'o gestor inclui grupos extras'
);

-- 3) INSPETOR nao inclui
set local "request.jwt.claims" to '{"sub": "f0000000-0000-0000-0000-000000001302", "role": "authenticated"}';

select throws_ok(
  format($$ insert into public.sites_grupos_extras (site_id, grupo_site_id) values (%s, %s) $$,
    (select valor from ids_teste where chave = 'sA'), (select valor from ids_teste where chave = 'gB')),
  '42501', null,
  'o inspetor nao inclui grupo extra'
);

-- 4) e 5) CLIENTE do grupo A
set local "request.jwt.claims" to '{"sub": "f0000000-0000-0000-0000-000000001303", "role": "authenticated"}';

select is(
  (select count(*)::int from public.sites where id = (select valor from ids_teste where chave = 'sB')),
  0,
  'o cliente do A nao ve o site do B, mesmo com o A como extra dele'
);
select is(
  (select count(*)::int from public.sites_grupos_extras where site_id = (select valor from ids_teste where chave = 'sB')),
  0,
  'o cliente do A nao ve o extra do site do B'
);
select is(
  (select count(*)::int from public.sites_grupos_extras where site_id = (select valor from ids_teste where chave = 'sA')),
  1,
  'o cliente ve o extra de um site do proprio grupo'
);
select throws_ok(
  format($$ insert into public.sites_grupos_extras (site_id, grupo_site_id) values (%s, %s) $$,
    (select valor from ids_teste where chave = 'sA'), (select valor from ids_teste where chave = 'gB')),
  '42501', null,
  'o cliente nao inclui grupo extra'
);

-- 2) de novo: o GESTOR apaga
set local "request.jwt.claims" to '{"sub": "f0000000-0000-0000-0000-000000001301", "role": "authenticated"}';

select lives_ok(
  format($$ delete from public.sites_grupos_extras where site_id = %s $$,
    (select valor from ids_teste where chave = 'sB')),
  'o gestor apaga grupo extra'
);

reset role;

select is(
  (select count(*)::int from public.sites_grupos_extras where site_id = (select valor from ids_teste where chave = 'sB')),
  0,
  'o extra apagado saiu mesmo'
);

select * from finish();
rollback;
