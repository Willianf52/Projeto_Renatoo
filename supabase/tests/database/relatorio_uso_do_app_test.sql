-- ============================================================================
-- pgTAP -- uso do app de campo (0121)
--
--   1) `app_aberto` e aceito; evento desconhecido continua recusado.
--   2) Quem acompanha o uso ve aberturas, dias, ultima versao/sistema e as
--      visitas de cada pessoa -- inclusive quem fez visita sem abertura
--      registrada (sem sinal).
--   3) O relatorio do PORTAL nao conta o `app_aberto`.
--   4) Fora da lista, so o proprio uso; anon nao executa.
-- ============================================================================

begin;

select plan(9);

insert into auth.users (id, instance_id, aud, role, email)
values
  ('e5121000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'gestor.0121@teste.local'),
  ('e5121000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'supervisor.0121@teste.local'),
  ('e5121000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'operador.0121@teste.local');

update public.profiles set ativo = true, cargo = 'GESTOR', nome_completo = 'Gestor 0121'
  where id = 'e5121000-0000-0000-0000-000000000001';
update public.profiles set ativo = true, cargo = 'SUPERVISOR', nome_completo = 'Supervisor 0121'
  where id = 'e5121000-0000-0000-0000-000000000002';
update public.profiles set ativo = true, cargo = 'OPERADOR', nome_completo = 'Operador 0121'
  where id = 'e5121000-0000-0000-0000-000000000003';

insert into manutencao.quem_acompanha_o_uso (perfil_id) values ('e5121000-0000-0000-0000-000000000001');

create temporary table hoje_0121 as select (now() at time zone 'America/Sao_Paulo')::date as dia;
grant select on hoje_0121 to public;

-- Visitas: o SUPERVISOR fez 2, o OPERADOR 1 (este sem abertura registrada).
insert into public.grupos_sites (nome) values ('Grupo 0121');
insert into public.sites (grupo_site_id, nome)
  select id, 'Site 0121' from public.grupos_sites where nome = 'Grupo 0121';
insert into public.visitas (numero_coleta, site_id, funcionario_id)
  select n, (select id from public.sites where nome = 'Site 0121'), f::uuid
    from (values ('912101', 'e5121000-0000-0000-0000-000000000002'),
                 ('912102', 'e5121000-0000-0000-0000-000000000002'),
                 ('912103', 'e5121000-0000-0000-0000-000000000003')) as t(n, f);

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "e5121000-0000-0000-0000-000000000002", "role": "authenticated"}';

-- 1) o evento novo entra pela mesma policy
select lives_ok(
  $$ insert into public.eventos_de_uso (evento, detalhes) values
       ('app_aberto', '{"versao": "1.2.0", "sistema": "android", "atualizacao": "aaaa1111"}'),
       ('app_aberto', '{"versao": "1.3.0", "sistema": "ios", "atualizacao": "bbbb2222"}') $$,
  'app_aberto e aceito com a sessao de quem abriu'
);

select throws_ok(
  $$ insert into public.eventos_de_uso (evento) values ('qualquer_coisa') $$,
  '23514', null, 'evento desconhecido continua recusado'
);

-- A segunda abertura e a mais recente (versao 1.3.0, ios).
reset role;
update public.eventos_de_uso set criado_em = now() - interval '1 minute'
  where perfil_id = 'e5121000-0000-0000-0000-000000000002' and detalhes ->> 'versao' = '1.2.0';

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "e5121000-0000-0000-0000-000000000001", "role": "authenticated"}';

-- 2) quem acompanha ve as duas pessoas
select results_eq(
  $$ select nome, aberturas, dias_com_acesso, versao, sistema, visitas
       from public.relatorio_uso_do_app((select dia from hoje_0121), (select dia from hoje_0121))
      where nome like '% 0121' order by nome $$,
  $$ values ('Operador 0121'::text, 0, 0, null::text, null::text, 1),
            ('Supervisor 0121'::text, 2, 1, '1.3.0'::text, 'ios'::text, 2) $$,
  'aberturas, dias, ultima versao/sistema e visitas por pessoa (visita sem abertura tambem aparece)'
);

select is(
  (select count(*)::integer from public.relatorio_uso_do_app((select dia from hoje_0121), (select dia from hoje_0121), 'SUPERVISOR')
    where nome like '% 0121'),
  1,
  'filtro de cargo'
);

select throws_ok(
  $$ select * from public.relatorio_uso_do_app((select dia from hoje_0121), (select dia from hoje_0121) - 1) $$,
  '22023', null, 'periodo invalido e recusado'
);

-- 3) o portal nao conta a abertura do app
select is(
  (select count(*)::integer from public.relatorio_uso_do_portal((select dia from hoje_0121), (select dia from hoje_0121))
    where nome = 'Supervisor 0121'),
  0,
  'app_aberto nao entra no relatorio do portal'
);

-- 4) fora da lista: so o proprio uso
set local "request.jwt.claims" to '{"sub": "e5121000-0000-0000-0000-000000000002", "role": "authenticated"}';

select is(
  (select aberturas from public.relatorio_uso_do_app((select dia from hoje_0121), (select dia from hoje_0121))
    where nome = 'Supervisor 0121'),
  2,
  'quem nao acompanha o uso ve as proprias aberturas'
);

select is(
  (select coalesce(sum(aberturas), 0)::integer from public.relatorio_uso_do_app((select dia from hoje_0121), (select dia from hoje_0121))
    where nome <> 'Supervisor 0121'),
  0,
  'e nao ve aberturas de mais ninguem'
);

reset role;
set local role anon;
select throws_ok(
  $$ select * from public.relatorio_uso_do_app(current_date, current_date) $$,
  '42501', null, 'anon nao executa o relatorio'
);

select * from finish();
rollback;
