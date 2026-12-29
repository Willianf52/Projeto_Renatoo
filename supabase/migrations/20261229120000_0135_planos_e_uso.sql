-- ============================================================================
-- 0135: planos e uso (Cadastros > Plano e Uso)
--
-- Pedido do dono (29/12/2026), para vender o sistema a outras empresas.
-- Decisoes dele:
--   - PLANO POR INSTALACAO: cada empresa cliente tem o proprio sistema
--     (docs/produto-para-outras-empresas.md, secao 1). A "organizacao" e a
--     linha unica de `public.cliente` (0085); nenhuma tabela existente ganha
--     coluna de empresa.
--   - Contam no limite de "inspetores" as contas ATIVAS que usam o app de
--     campo: todos os cargos menos CLIENTE.
--   - A instalacao atual entra no plano Empresarial, para nao interromper o
--     uso.
--   - PRECOS FORA DO REPOSITORIO (ele e publico): os valores nascem zerados e
--     o dono grava os reais direto no banco.
--
-- O QUE TEM AQUI
--   - `plans`: os 3 planos e os limites de cada um (leitura de quem esta
--     logado).
--   - `plan_addons`: preco do usuario extra e do pacote extra de
--     armazenamento (uma linha so).
--   - `organization_subscriptions`: a assinatura desta instalacao (uma linha
--     so), com os adicionais contratados. So o GESTOR le; ninguem altera pela
--     API: a troca de plano e feita pelo dono, no banco.
--   - `get_organization_usage()`: uso real x limite (plano + adicionais).
--   - `manutencao.avisar_limites_do_plano()`: job diario que avisa o dono
--     (vigia, 0124) quando algum uso chega a 100%.
--
-- O QUE NAO TEM, DE PROPOSITO
--   - Nenhum bloqueio de vistoria, envio do app ou upload: dado de campo
--     nunca e descartado nem recusado. Passou do limite, o portal mostra o
--     alerta e o dono e avisado. O unico bloqueio e criar ou reativar conta,
--     feito no portal (cadastro e importacao de Usuarios).
--   - Retencao: `retention_months` e informativa; nada e apagado.
--
-- Transacional e sem `begin`/`commit` explicito, pela convencao da 0041.
-- ============================================================================

-- 1) Planos ------------------------------------------------------------------------

create table if not exists public.plans (
  id text primary key check (id ~ '^[a-z_]{3,30}$'),
  name text not null check (length(btrim(name)) between 1 and 40),
  -- Em centavos. Nasce 0: o preco real e gravado pelo dono no banco.
  monthly_price_cents integer not null default 0 check (monthly_price_cents >= 0),
  max_inspectors integer not null check (max_inspectors > 0),
  max_inspections_month integer not null check (max_inspections_month > 0),
  storage_gb integer not null check (storage_gb > 0),
  retention_months integer not null default 12 check (retention_months > 0),
  sort_order integer not null default 0,
  active boolean not null default true
);

comment on table public.plans is
  'Planos do sistema e seus limites (0135). Precos em centavos, gravados pelo dono no banco (o repositorio e publico).';

insert into public.plans (id, name, max_inspectors, max_inspections_month, storage_gb, retention_months, sort_order)
values
  ('essencial', 'Essencial', 3, 300, 10, 12, 1),
  ('profissional', 'Profissional', 10, 1200, 30, 12, 2),
  ('empresarial', 'Empresarial', 25, 3500, 100, 12, 3)
on conflict (id) do update
  set name = excluded.name,
      max_inspectors = excluded.max_inspectors,
      max_inspections_month = excluded.max_inspections_month,
      storage_gb = excluded.storage_gb,
      retention_months = excluded.retention_months,
      sort_order = excluded.sort_order;

alter table public.plans enable row level security;
revoke all on public.plans from anon, authenticated;
grant select on public.plans to authenticated;
grant all on public.plans to service_role;

drop policy if exists "Quem esta logado le os planos" on public.plans;
create policy "Quem esta logado le os planos" on public.plans
  for select to authenticated using (true);

-- 2) Adicionais ---------------------------------------------------------------------

create table if not exists public.plan_addons (
  unica boolean primary key default true check (unica),
  extra_user_price_cents integer not null default 0 check (extra_user_price_cents >= 0),
  storage_pack_gb integer not null default 50 check (storage_pack_gb > 0),
  storage_pack_price_cents integer not null default 0 check (storage_pack_price_cents >= 0)
);

comment on table public.plan_addons is
  'Precos dos adicionais (usuario extra e pacote de armazenamento), uma linha so (0135). Gravados pelo dono no banco.';

insert into public.plan_addons (unica) values (true) on conflict (unica) do nothing;

alter table public.plan_addons enable row level security;
revoke all on public.plan_addons from anon, authenticated;
grant select on public.plan_addons to authenticated;
grant all on public.plan_addons to service_role;

drop policy if exists "Quem esta logado le os adicionais" on public.plan_addons;
create policy "Quem esta logado le os adicionais" on public.plan_addons
  for select to authenticated using (true);

-- 3) Assinatura desta instalacao ------------------------------------------------------

create table if not exists public.organization_subscriptions (
  -- A instalacao tem uma organizacao so: a linha unica de `cliente` (0085).
  organization_id boolean primary key default true
    references public.cliente (unica) on delete cascade,
  plan_id text not null references public.plans (id),
  status text not null default 'ATIVA'
    check (status in ('ATIVA', 'TESTE', 'SUSPENSA', 'CANCELADA')),
  extra_users integer not null default 0 check (extra_users between 0 and 1000),
  extra_storage_gb integer not null default 0 check (extra_storage_gb between 0 and 100000),
  current_period_start date not null,
  current_period_end date not null,
  updated_at timestamptz not null default now(),
  constraint organization_subscriptions_periodo_check check (current_period_end > current_period_start)
);

comment on table public.organization_subscriptions is
  'A assinatura desta instalacao (uma linha so, ligada a cliente): plano, situacao, adicionais e periodo (0135). Alterada so pelo dono, no banco.';

-- A instalacao atual entra no Empresarial, no mes corrente.
insert into public.organization_subscriptions (plan_id, status, current_period_start, current_period_end)
select 'empresarial',
       'ATIVA',
       date_trunc('month', now() at time zone 'America/Sao_Paulo')::date,
       (date_trunc('month', now() at time zone 'America/Sao_Paulo') + interval '1 month')::date
 where exists (select 1 from public.cliente)
on conflict (organization_id) do nothing;

alter table public.organization_subscriptions enable row level security;
revoke all on public.organization_subscriptions from anon, authenticated;
grant select on public.organization_subscriptions to authenticated;
grant all on public.organization_subscriptions to service_role;

drop policy if exists "Gestor le a assinatura" on public.organization_subscriptions;
create policy "Gestor le a assinatura" on public.organization_subscriptions
  for select to authenticated using ((select autorizacao.pode_administrar_usuarios()));

-- 4) Uso x limite -----------------------------------------------------------------------

-- A conta de verdade e SECURITY DEFINER (conta contas e arquivos de toda a
-- instalacao, que o RLS esconderia) e por isso mora em `autorizacao`, fora do
-- schema exposto pela API -- regra da 0050, coberta por
-- `funcoes_de_rls_fora_da_api_test.sql`. Em `public` fica so o envelope
-- invoker que o portal chama por RPC.
create or replace function autorizacao.uso_da_organizacao()
returns table (
  plan_id text,
  plan_name text,
  status text,
  current_period_end date,
  extra_users integer,
  extra_storage_gb integer,
  active_users integer,
  users_limit integer,
  inspections_month integer,
  inspections_limit integer,
  storage_bytes bigint,
  storage_limit_bytes bigint
)
language plpgsql
stable
security definer
set search_path = autorizacao, public, pg_temp
as $$
#variable_conflict use_column
declare
  v_inicio_do_mes timestamptz := date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
begin
  -- SECURITY DEFINER porque conta contas e arquivos de toda a instalacao, que
  -- o RLS esconderia. Por isso o portao fica aqui dentro: so o GESTOR (ou o
  -- proprio banco, sem sessao) passa.
  if auth.uid() is not null and not autorizacao.pode_administrar_usuarios() then
    raise exception 'Apenas Gestor pode ver o plano e o uso.' using errcode = '42501';
  end if;

  return query
  select p.id,
         p.name,
         s.status,
         s.current_period_end,
         s.extra_users,
         s.extra_storage_gb,
         (select count(*)::int from public.profiles pr where pr.ativo and pr.cargo <> 'CLIENTE'),
         p.max_inspectors + s.extra_users,
         (select count(*)::int from public.checklists_visita c where c.criado_em >= v_inicio_do_mes),
         p.max_inspections_month,
         (select coalesce(sum((o.metadata->>'size')::bigint), 0)::bigint from storage.objects o),
         (p.storage_gb::bigint + s.extra_storage_gb::bigint) * 1024 * 1024 * 1024
    from public.organization_subscriptions s
    join public.plans p on p.id = s.plan_id
   limit 1;
end;
$$;

comment on function autorizacao.uso_da_organizacao() is
  'Uso real x limite do plano desta instalacao (contas ativas que usam o app, checklists no mes, armazenamento). So o GESTOR. Chamada pelo envelope public.get_organization_usage(). 0135.';

revoke all on function autorizacao.uso_da_organizacao() from public, anon;
grant execute on function autorizacao.uso_da_organizacao() to authenticated, service_role;

create or replace function public.get_organization_usage()
returns table (
  plan_id text,
  plan_name text,
  status text,
  current_period_end date,
  extra_users integer,
  extra_storage_gb integer,
  active_users integer,
  users_limit integer,
  inspections_month integer,
  inspections_limit integer,
  storage_bytes bigint,
  storage_limit_bytes bigint
)
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select * from autorizacao.uso_da_organizacao();
$$;

comment on function public.get_organization_usage() is
  'Envelope invoker de autorizacao.uso_da_organizacao() (0135): uso real x limite do plano. So o GESTOR passa.';

revoke all on function public.get_organization_usage() from public, anon;
grant execute on function public.get_organization_usage() to authenticated, service_role;

-- 5) Aviso ao dono quando chega a 100% ----------------------------------------------------

create or replace function manutencao.avisar_limites_do_plano()
returns integer
language plpgsql
security definer
set search_path = manutencao, public, pg_temp
as $$
declare
  u record;
  v_total integer := 0;
begin
  select * into u from public.get_organization_usage();
  if not found then
    return 0;
  end if;

  if u.active_users >= u.users_limit then
    v_total := v_total + manutencao.alertar(
      'plano-usuarios',
      format('Limite de usuários do plano %s atingido', u.plan_name),
      format('Há %s contas ativas que usam o app, para %s do plano com adicionais. Novas contas ficam bloqueadas no portal até o upgrade ou a inativação de alguém.',
             u.active_users, u.users_limit),
      interval '1 day');
  end if;

  if u.inspections_month >= u.inspections_limit then
    v_total := v_total + manutencao.alertar(
      'plano-vistorias',
      format('Limite de vistorias do plano %s atingido', u.plan_name),
      format('%s vistorias neste mês, para %s do plano. Nada foi bloqueado: as vistorias continuam chegando do app.',
             u.inspections_month, u.inspections_limit),
      interval '1 day');
  end if;

  if u.storage_bytes >= u.storage_limit_bytes then
    v_total := v_total + manutencao.alertar(
      'plano-armazenamento',
      format('Armazenamento do plano %s cheio', u.plan_name),
      format('Os arquivos somam %s MB, para %s MB do plano com adicionais. Nada foi bloqueado: fotos e PDFs continuam sendo guardados.',
             round(u.storage_bytes / 1048576.0), round(u.storage_limit_bytes / 1048576.0)),
      interval '1 day');
  end if;

  return v_total;
end;
$$;

comment on function manutencao.avisar_limites_do_plano() is
  'Avisa o dono (manutencao.alertar, 0124) quando usuarios, vistorias ou armazenamento chegam ao limite do plano. Job diario. 0135.';

revoke all on function manutencao.avisar_limites_do_plano() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'avisar-limites-do-plano';
    perform cron.schedule('avisar-limites-do-plano', '30 11 * * *', $cron$select manutencao.avisar_limites_do_plano()$cron$);
  end if;
end;
$$;
