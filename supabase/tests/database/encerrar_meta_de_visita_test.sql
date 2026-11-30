-- ============================================================================
-- pgTAP -- encerrar a meta em vez de apagar, mudanca vale dali para frente (0120)
--
--   1) salvar: cria, nao muda nada quando igual, corrige na mesma data e
--      TROCA quando a nova comeca depois (a antiga fica encerrada).
--   2) No relatorio de cumprimento, os periodos antigos seguem com a
--      quantidade antiga e os novos com a nova.
--   3) Encerrar guarda o historico; meta sem periodo fechado e apagada.
--   4) So uma meta valendo por pessoa/lugar/tipo; o INSPETOR nao encerra.
-- ============================================================================

begin;

select plan(14);

create temporary table ids_teste (chave text primary key, valor bigint);
grant select, insert on ids_teste to public;

insert into auth.users (id, instance_id, aud, role, email)
values
  ('f0000000-0000-0000-0000-000000001201', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'encerrar.gestor@teste.local'),
  ('f0000000-0000-0000-0000-000000001202', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'encerrar.ana@teste.local');

update public.profiles set ativo = true, cargo = 'GESTOR', nome_completo = 'Gestor 0120' where id = 'f0000000-0000-0000-0000-000000001201';
update public.profiles set ativo = true, cargo = 'INSPETOR', nome_completo = 'Ana 0120' where id = 'f0000000-0000-0000-0000-000000001202';

insert into public.grupos_sites (nome) values ('Grupo Meta 0120');
insert into public.sites (grupo_site_id, nome)
  select id, 'Site Meta 0120' from public.grupos_sites where nome = 'Grupo Meta 0120';
insert into ids_teste (chave, valor) select 'site', id from public.sites where nome = 'Site Meta 0120';

set local role authenticated;
set local "request.jwt.claims" to '{"sub": "f0000000-0000-0000-0000-000000001201", "role": "authenticated"}';

-- 1) Salvar
select is(
  public.salvar_meta_de_visita('f0000000-0000-0000-0000-000000001202', (select valor from ids_teste where chave = 'site'), 'DIARIA', 1, '2026-01-05'),
  'criada', 'a primeira vez cria');

select is(
  public.salvar_meta_de_visita('f0000000-0000-0000-0000-000000001202', (select valor from ids_teste where chave = 'site'), 'DIARIA', 1, '2026-01-05'),
  'sem_mudanca', 'igual nao muda nada');

select is(
  public.salvar_meta_de_visita('f0000000-0000-0000-0000-000000001202', (select valor from ids_teste where chave = 'site'), 'DIARIA', 1, '2026-01-05'),
  'sem_mudanca', 'continua igual');

select is(
  public.salvar_meta_de_visita('f0000000-0000-0000-0000-000000001202', (select valor from ids_teste where chave = 'site'), 'DIARIA', 2, '2026-01-10'),
  'trocada', 'comecando depois, troca');

select results_eq(
  $$ select quantidade, inicia_em, encerrada_em, ativo from public.metas_de_visita
      where site_id = (select valor from ids_teste where chave = 'site') and periodo = 'DIARIA' order by inicia_em $$,
  $$ values (1, '2026-01-05'::date, '2026-01-10'::date, false), (2, '2026-01-10'::date, null::date, true) $$,
  'a antiga fica encerrada na data da nova; a nova vale dali para frente'
);

-- 2) Relatorio: dias 05 a 09 pela meta de 1, dias 10 a 12 pela de 2.
select results_eq(
  $$ select ultimo_dia, quantidade from public.relatorio_cumprimento_de_metas('2026-01-08', '2026-01-11')
      where pessoa = 'Ana 0120' order by ultimo_dia $$,
  $$ values ('2026-01-08'::date, 1), ('2026-01-09', 1), ('2026-01-10', 2), ('2026-01-11', 2) $$,
  'periodos antigos com a quantidade antiga, novos com a nova'
);

select is(
  public.salvar_meta_de_visita('f0000000-0000-0000-0000-000000001202', (select valor from ids_teste where chave = 'site'), 'DIARIA', 3, '2026-01-10'),
  'atualizada', 'na mesma data e correcao da meta valendo');

-- 3) Encerrar
select is(
  public.salvar_meta_de_visita('f0000000-0000-0000-0000-000000001202', (select valor from ids_teste where chave = 'site'), 'SEMANAL', 2, '2026-01-05'),
  'criada', 'meta semanal desde 05/01');

insert into ids_teste select 'semanal', id from public.metas_de_visita
 where site_id = (select valor from ids_teste where chave = 'site') and periodo = 'SEMANAL';

select is(public.encerrar_meta_de_visita((select valor from ids_teste where chave = 'semanal')), 'encerrada',
  'com periodo fechado, encerra');

select is(
  (select count(*)::integer from public.relatorio_cumprimento_de_metas('2026-01-05', '2026-01-18')
    where pessoa = 'Ana 0120' and periodo = 'SEMANAL'),
  2,
  'as semanas fechadas da meta encerrada continuam no relatorio'
);

select is(
  (select count(*)::integer from public.progresso_das_metas() p
    where p.meta_id = (select valor from ids_teste where chave = 'semanal')),
  0,
  'a encerrada sai do progresso (tela de Metas e avisos)'
);

select is(
  public.salvar_meta_de_visita('f0000000-0000-0000-0000-000000001202', (select valor from ids_teste where chave = 'site'), 'MENSAL', 4,
    ((now() at time zone 'America/Sao_Paulo')::date + 3)),
  'criada', 'meta mensal que ainda nao comecou');

select is(
  public.encerrar_meta_de_visita((select id from public.metas_de_visita
    where site_id = (select valor from ids_teste where chave = 'site') and periodo = 'MENSAL')),
  'excluida', 'sem periodo fechado, e apagada (cadastrada por engano)');

-- 4) O INSPETOR nao encerra a propria meta.
set local "request.jwt.claims" to '{"sub": "f0000000-0000-0000-0000-000000001202", "role": "authenticated"}';

select throws_ok(
  format($$ select public.encerrar_meta_de_visita(%s) $$, (select id from public.metas_de_visita
    where site_id = (select valor from ids_teste where chave = 'site') and periodo = 'DIARIA' and encerrada_em is null)),
  '42501', null, 'o INSPETOR nao encerra meta'
);

select * from finish();
rollback;
