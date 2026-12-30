-- ============================================================================
-- 0136: plano Ilimitado
--
-- Adendo do dono (29/12/2026) a 0135: a instalacao que ele mesmo opera (o
-- dono do servico) nao conta para plano nenhum. Nasce o plano `ilimitado`:
--   - `unlimited = true`: sem limite de contas, vistorias ou armazenamento;
--     o portal nao bloqueia conta, nao mostra faixa de alerta e o job diario
--     nao avisa;
--   - `active = false`: fora da tabela de comparacao (nao se vende).
--
-- A TROCA DA INSTALACAO PARA O ILIMITADO NAO ESTA AQUI, de proposito: esta
-- migration roda tambem na instalacao de cada empresa cliente, que nasce no
-- Empresarial (0135). A instalacao do dono e trocada com um update direto no
-- banco dela, como os precos.
--
-- O retorno de `get_organization_usage()` ganha `unlimited`; mudar o retorno
-- exige recriar as duas funcoes (o envelope depende da de autorizacao).
--
-- Transacional e sem `begin`/`commit` explicito, pela convencao da 0041.
-- ============================================================================

alter table public.plans
  add column if not exists unlimited boolean not null default false;

comment on column public.plans.unlimited is
  'Sem limite de contas, vistorias ou armazenamento (0136): a instalacao do dono do servico.';

insert into public.plans (id, name, max_inspectors, max_inspections_month, storage_gb, retention_months, sort_order, active, unlimited)
values ('ilimitado', 'Ilimitado', 1000000, 1000000000, 1000000, 12, 99, false, true)
on conflict (id) do update
  set name = excluded.name, active = false, unlimited = true;

-- Uso x limite, agora com `unlimited` -----------------------------------------------

drop function if exists public.get_organization_usage();
drop function if exists autorizacao.uso_da_organizacao();

create function autorizacao.uso_da_organizacao()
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
  storage_limit_bytes bigint,
  unlimited boolean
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
  -- SECURITY DEFINER e fora de `public` pelos motivos da 0135: so o GESTOR
  -- (ou o proprio banco, sem sessao) passa.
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
         (p.storage_gb::bigint + s.extra_storage_gb::bigint) * 1024 * 1024 * 1024,
         p.unlimited
    from public.organization_subscriptions s
    join public.plans p on p.id = s.plan_id
   limit 1;
end;
$$;

comment on function autorizacao.uso_da_organizacao() is
  'Uso real x limite do plano desta instalacao (contas ativas que usam o app, checklists no mes, armazenamento) e se o plano e ilimitado. So o GESTOR. 0135/0136.';

revoke all on function autorizacao.uso_da_organizacao() from public, anon;
grant execute on function autorizacao.uso_da_organizacao() to authenticated, service_role;

create function public.get_organization_usage()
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
  storage_limit_bytes bigint,
  unlimited boolean
)
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select * from autorizacao.uso_da_organizacao();
$$;

comment on function public.get_organization_usage() is
  'Envelope invoker de autorizacao.uso_da_organizacao() (0135/0136): uso real x limite do plano. So o GESTOR passa.';

revoke all on function public.get_organization_usage() from public, anon;
grant execute on function public.get_organization_usage() to authenticated, service_role;

-- O aviso diario nao vale para o Ilimitado --------------------------------------------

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
  if not found or u.unlimited then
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

revoke all on function manutencao.avisar_limites_do_plano() from public, anon, authenticated;
