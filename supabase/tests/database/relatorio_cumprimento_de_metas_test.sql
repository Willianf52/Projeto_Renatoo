-- ============================================================================
-- pgTAP -- relatorio de cumprimento das metas de visita (0119)
--
--   1) Cada periodo fechado vira uma linha, com visitas feitas e se cumpriu.
--   2) Visitas fora do periodo nao contam; varios checklists na mesma visita
--      contam uma (como em progresso_das_metas).
--   3) Periodo em andamento (hoje) fica de fora.
--   4) O GESTOR ve todo mundo; o INSPETOR, so as proprias metas.
--   5) Periodo invalido e recusado; anon nao executa.
-- Datas fixas de janeiro de 2026: o resultado nao depende do dia do teste.
-- ============================================================================

begin;

select plan(9);

create temporary table ids_teste (chave text primary key, valor bigint);
grant select, insert on ids_teste to public;

insert into auth.users (id, instance_id, aud, role, email)
values
  ('f0000000-0000-0000-0000-000000001191', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'cumprimento.gestor@teste.local'),
  ('f0000000-0000-0000-0000-000000001192', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'cumprimento.ana@teste.local'),
  ('f0000000-0000-0000-0000-000000001193', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'cumprimento.bia@teste.local');

update public.profiles set ativo = true, cargo = 'GESTOR', nome_completo = 'Gestor 0119' where id = 'f0000000-0000-0000-0000-000000001191';
update public.profiles set ativo = true, cargo = 'INSPETOR', nome_completo = 'Ana 0119' where id = 'f0000000-0000-0000-0000-000000001192';
update public.profiles set ativo = true, cargo = 'INSPETOR', nome_completo = 'Bia 0119' where id = 'f0000000-0000-0000-0000-000000001193';

insert into public.grupos_sites (nome) values ('Grupo Meta 0119');
insert into public.sites (grupo_site_id, nome)
  select id, 'Site Meta 0119' from public.grupos_sites where nome = 'Grupo Meta 0119';
insert into ids_teste (chave, valor) select 'site', id from public.sites where nome = 'Site Meta 0119';

-- Meta diaria de 1 visita para as duas, desde 05/01/2026.
insert into public.metas_de_visita (usuario_id, site_id, periodo, quantidade, inicia_em) values
  ('f0000000-0000-0000-0000-000000001192', (select valor from ids_teste where chave = 'site'), 'DIARIA', 1, '2026-01-05'),
  ('f0000000-0000-0000-0000-000000001193', (select valor from ids_teste where chave = 'site'), 'DIARIA', 1, '2026-01-05');

-- Ana: uma visita no dia 06 com DOIS checklists (conta uma) e uma no dia 03,
-- antes da meta comecar (nao entra). Bia: nenhuma visita.
set local "request.jwt.claims" to '{}';
insert into public.visitas (numero_coleta, site_id, funcionario_id) values
  ('911901', (select valor from ids_teste where chave = 'site'), 'f0000000-0000-0000-0000-000000001192'),
  ('911902', (select valor from ids_teste where chave = 'site'), 'f0000000-0000-0000-0000-000000001192');
insert into public.checklists_visita (visita_id, tipo, assinatura_path, criado_em)
select v.id, 'CONSULTORIA', v.id || '/assinatura-' || n || '.png',
       case when v.numero_coleta = '911901' then '2026-01-06 12:00:00-03'::timestamptz else '2026-01-03 12:00:00-03'::timestamptz end
  from public.visitas v cross join generate_series(1, 2) n
 where v.numero_coleta in ('911901', '911902') and (v.numero_coleta = '911901' or n = 1);

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "f0000000-0000-0000-0000-000000001191", "role": "authenticated"}';

-- 1) e 2) O GESTOR ve os dias 05 a 07 das duas.
select results_eq(
  $$ select pessoa, ultimo_dia, feitas, cumpriu
       from public.relatorio_cumprimento_de_metas('2026-01-05', '2026-01-07')
      where pessoa like '% 0119' order by pessoa, ultimo_dia $$,
  $$ values ('Ana 0119'::text, '2026-01-05'::date, 0, false), ('Ana 0119', '2026-01-06', 1, true), ('Ana 0119', '2026-01-07', 0, false),
            ('Bia 0119', '2026-01-05', 0, false), ('Bia 0119', '2026-01-06', 0, false), ('Bia 0119', '2026-01-07', 0, false) $$,
  'cada dia fechado vira uma linha; dois checklists na mesma visita contam uma'
);

select is(
  (select count(*)::integer from public.relatorio_cumprimento_de_metas('2026-01-01', '2026-01-04') where pessoa like '% 0119'),
  0,
  'antes do inicio da meta nao ha periodo (a visita do dia 03 nao cria linha)'
);

select is(
  (select lugar from public.relatorio_cumprimento_de_metas('2026-01-05', '2026-01-05') where pessoa = 'Ana 0119'),
  'Site Meta 0119',
  'traz o nome do lugar'
);

-- 3) O dia de hoje ainda nao fechou.
select is(
  (select count(*)::integer
     from public.relatorio_cumprimento_de_metas((now() at time zone 'America/Sao_Paulo')::date, (now() at time zone 'America/Sao_Paulo')::date)
    where pessoa like '% 0119'),
  0,
  'periodo em andamento fica de fora'
);

-- 4) O INSPETOR so ve a propria meta.
set local "request.jwt.claims" to '{"sub": "f0000000-0000-0000-0000-000000001193", "role": "authenticated"}';

select results_eq(
  $$ select distinct pessoa from public.relatorio_cumprimento_de_metas('2026-01-05', '2026-01-07') where pessoa like '% 0119' $$,
  $$ values ('Bia 0119'::text) $$,
  'o INSPETOR ve so as proprias metas'
);

-- 5) Periodo invalido e anon
select throws_ok(
  $$ select * from public.relatorio_cumprimento_de_metas('2026-01-07', '2026-01-05') $$,
  '22023', null, 'data final antes da inicial e recusada'
);

select throws_ok(
  $$ select * from public.relatorio_cumprimento_de_metas('2025-01-01', '2026-01-07') $$,
  '22023', null, 'periodo acima de 366 dias e recusado'
);

select ok(
  not has_function_privilege('anon', 'public.relatorio_cumprimento_de_metas(date, date)', 'execute'),
  'anon nao executa o relatorio'
);

select ok(
  has_function_privilege('authenticated', 'public.relatorio_cumprimento_de_metas(date, date)', 'execute'),
  'quem esta logado executa (o RLS recorta)'
);

select * from finish();
rollback;
