-- ============================================================================
-- 0130 -- Um site em varios grupos, como no antigo: grupo principal + extras
--
-- No cadastro de site do sistema de referencia, "Grupo de Sites" e de varias
-- escolhas. Aqui `sites.grupo_site_id` e um so, e ele decide coisas que nao
-- podem ficar ambiguas:
--   - o que cada usuario CLIENTE ve (escopo, 0014/0032);
--   - qual modelo de checklist o inspetor recebe no site (0061).
-- Decisao do dono (18/12/2026): o grupo de `sites.grupo_site_id` continua o
-- PRINCIPAL e segue decidindo tudo isso. Os grupos a mais moram nesta tabela
-- e servem so ao cadastro: aparecem no formulario do site, contam no filtro
-- "Grupo de Sites" da lista e na tela de Grupo de Sites. NAO dao visao a
-- cliente nenhum e NAO mudam o checklist.
--
-- Acesso (sem regra nova, so as auxiliares que `sites` ja usa):
--   - ler: os extras de um site que a pessoa ja ve (o `exists` em `sites`
--     passa pelo RLS de `sites`);
--   - gravar e apagar: quem administra cadastros, num site que ve, e so com
--     grupo que ve. Sem UPDATE: trocar e apagar e inserir.
-- ============================================================================

-- `id` proprio: o `registrar_auditoria` grava o id da linha (0113).
create table if not exists public.sites_grupos_extras (
  id bigint generated always as identity primary key,
  site_id bigint not null references public.sites (id) on delete cascade,
  grupo_site_id bigint not null references public.grupos_sites (id) on delete cascade,
  criado_em timestamptz not null default now(),
  constraint sites_grupos_extras_unico unique (site_id, grupo_site_id)
);

comment on table public.sites_grupos_extras is
  'Grupos a mais de um site, alem do principal (sites.grupo_site_id). So cadastro: nao mudam escopo de cliente nem checklist (0130).';

create index if not exists sites_grupos_extras_grupo_idx on public.sites_grupos_extras (grupo_site_id);

alter table public.sites_grupos_extras enable row level security;
revoke all on public.sites_grupos_extras from anon, authenticated;
grant select, insert, delete on public.sites_grupos_extras to authenticated;

drop policy if exists sites_grupos_extras_ler on public.sites_grupos_extras;
create policy sites_grupos_extras_ler on public.sites_grupos_extras
  for select to authenticated
  using (exists (select 1 from public.sites s where s.id = site_id));

drop policy if exists sites_grupos_extras_incluir on public.sites_grupos_extras;
create policy sites_grupos_extras_incluir on public.sites_grupos_extras
  for insert to authenticated
  with check (
    (select autorizacao.pode_administrar_cadastros())
    and autorizacao.pode_ver_grupo_site(grupo_site_id)
    and exists (select 1 from public.sites s where s.id = site_id)
  );

drop policy if exists sites_grupos_extras_apagar on public.sites_grupos_extras;
create policy sites_grupos_extras_apagar on public.sites_grupos_extras
  for delete to authenticated
  using (
    (select autorizacao.pode_administrar_cadastros())
    and exists (select 1 from public.sites s where s.id = site_id)
  );

drop trigger if exists auditoria_trigger on public.sites_grupos_extras;
create trigger auditoria_trigger
  after insert or update or delete on public.sites_grupos_extras
  for each row execute function public.registrar_auditoria();
