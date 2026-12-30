-- ============================================================================
-- pgTAP -- planos e uso (migration 0135)
--
--   1) Os 3 planos existem com os limites pedidos e precos zerados (o preco
--      real e gravado pelo dono, fora do repositorio).
--   2) A instalacao entra no Empresarial.
--   3) O uso conta contas ativas menos CLIENTE, e soma os adicionais.
--   4) So o GESTOR le a assinatura e o uso; os planos, qualquer logado.
--   5) Ninguem altera a assinatura pela API.
-- ============================================================================

begin;

select plan(15);

-- 1) Planos -----------------------------------------------------------------------
select results_eq(
  $$select id, max_inspectors, max_inspections_month, storage_gb, retention_months from public.plans where active order by sort_order$$,
  $$values ('essencial'::text, 3, 300, 10, 12), ('profissional', 10, 1200, 30, 12), ('empresarial', 25, 3500, 100, 12)$$,
  'os 3 planos com os limites pedidos'
);

select is(
  (select sum(monthly_price_cents)::int from public.plans),
  0,
  'precos nascem zerados (o dono grava os reais no banco)'
);

-- Plano Ilimitado (0136): existe, e ilimitado e fica fora da venda.
select is(
  (select row(active, unlimited)::text from public.plans where id = 'ilimitado'),
  row(false, true)::text,
  'o Ilimitado existe, sem limite e fora da tabela de comparacao'
);

-- 2) Assinatura ---------------------------------------------------------------------
select is(
  (select plan_id from public.organization_subscriptions),
  'empresarial',
  'a instalacao entra no Empresarial'
);

-- 3) Uso ------------------------------------------------------------------------------
insert into auth.users (id, instance_id, aud, role, email)
values
  ('f0000000-0000-0000-0000-000000001351', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'plano.gestor@teste.local'),
  ('f0000000-0000-0000-0000-000000001352', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'plano.inspetor@teste.local'),
  ('f0000000-0000-0000-0000-000000001353', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'plano.cliente@teste.local'),
  ('f0000000-0000-0000-0000-000000001354', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'plano.inativo@teste.local');

update public.profiles set ativo = true, cargo = 'GESTOR' where id = 'f0000000-0000-0000-0000-000000001351';
update public.profiles set ativo = true, cargo = 'INSPETOR' where id = 'f0000000-0000-0000-0000-000000001352';
update public.profiles set ativo = true, cargo = 'CLIENTE' where id = 'f0000000-0000-0000-0000-000000001353';
update public.profiles set ativo = false, cargo = 'INSPETOR' where id = 'f0000000-0000-0000-0000-000000001354';

-- Sem sessao (o proprio banco): o portao deixa passar.
select is(
  (select active_users from public.get_organization_usage()),
  (select count(*)::int from public.profiles where ativo and cargo <> 'CLIENTE'),
  'conta as ativas menos CLIENTE'
);

select ok(
  (select active_users from public.get_organization_usage())
    >= 2,
  'o gestor e o inspetor ativos entram na conta'
);

update public.organization_subscriptions set extra_users = 2, extra_storage_gb = 50;

select is(
  (select users_limit from public.get_organization_usage()),
  27,
  'limite de usuarios = 25 do plano + 2 extras'
);

select is(
  (select storage_limit_bytes from public.get_organization_usage()),
  150::bigint * 1024 * 1024 * 1024,
  'limite de armazenamento = 100 GB + 50 GB extras'
);

select is(
  (select unlimited from public.get_organization_usage()),
  false,
  'a instalacao nova nasce no Empresarial, com limite (o Ilimitado e trocado a mao)'
);

update public.organization_subscriptions set plan_id = 'ilimitado';

select is(
  (select unlimited from public.get_organization_usage()),
  true,
  'no Ilimitado o uso volta marcado como sem limite'
);

update public.organization_subscriptions set plan_id = 'empresarial';

-- 4) Quem le ------------------------------------------------------------------------
set local role authenticated;

set local "request.jwt.claims" to '{"sub":"f0000000-0000-0000-0000-000000001351","role":"authenticated"}';

select is(
  (select plan_id from public.get_organization_usage()),
  'empresarial',
  'o GESTOR le o uso'
);

select is(
  (select count(*)::int from public.organization_subscriptions),
  1,
  'o GESTOR le a assinatura'
);

set local "request.jwt.claims" to '{"sub":"f0000000-0000-0000-0000-000000001352","role":"authenticated"}';

select throws_ok(
  'select * from public.get_organization_usage()',
  '42501',
  null,
  'o inspetor nao le o uso'
);

select is(
  (select count(*)::int from public.organization_subscriptions),
  0,
  'o inspetor nao ve a assinatura, mas ve os planos'
);

-- 5) Ninguem altera pela API ------------------------------------------------------------
set local "request.jwt.claims" to '{"sub":"f0000000-0000-0000-0000-000000001351","role":"authenticated"}';

select throws_ok(
  $$update public.organization_subscriptions set plan_id = 'essencial'$$,
  '42501',
  null,
  'nem o GESTOR troca o plano pela API'
);

reset role;

select * from finish();
rollback;
