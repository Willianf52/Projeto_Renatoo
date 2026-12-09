-- ============================================================================
-- 0125: "Criar Checklist" com todos os campos do sistema antigo
--
-- O dono, em 09/12/2026: o cadastro do checklist deve ficar exatamente igual
-- ao do sistema antigo, e funcionando. Esta migration e a etapa 1 (banco e
-- tela): guarda cada campo. O efeito de cada um entra nas etapas seguintes
-- (e-mails, app, nota, PDF); ate la o valor fica salvo e nada muda.
--
-- Os padroes sao os valores que os 77 checklists do antigo usam hoje (lidos
-- em 09/12/2026), entao os modelos de hoje nascem iguais ao antigo:
--   Ordenacao das respostas: Na ordem          Modulo: Checklab
--   Envio Email: por site e pelo checklist     Tipo Preenchimento: Ambos
--   Exibir campo assinatura no PDF: nao        Tipo de calculo: Media Aritmetica
--   Visualizacao Formulario - APP: Horizontal  Layout PDF: Normal, Vertical, Pequenas
--
-- Usuarios e Grupo de Usuarios do checklist sao tabelas de ligacao, no mesmo
-- desenho de modelos_checklist_grupos (0061): leitura para usuario ativo,
-- escrita so para quem administra cadastros, troca atomica por RPC.
-- ============================================================================

alter table public.modelos_checklist
  add column if not exists ordem_respostas_aleatoria boolean not null default false,
  add column if not exists emails text[] not null default '{}',
  add column if not exists envio_email text not null default 'site_e_checklist',
  add column if not exists exibir_assinatura_no_pdf boolean not null default false,
  add column if not exists modulo text not null default 'checklab',
  add column if not exists tipo_preenchimento text not null default 'ambos',
  add column if not exists tipo_calculo text not null default 'media_aritmetica',
  add column if not exists visualizacao_app text not null default 'horizontal',
  add column if not exists layout_pdf text not null default 'normal',
  add column if not exists layout_pdf_respostas text not null default 'vertical',
  add column if not exists layout_pdf_imagens text not null default 'pequenas';

alter table public.modelos_checklist
  drop constraint if exists modelos_checklist_envio_email_check,
  drop constraint if exists modelos_checklist_modulo_check,
  drop constraint if exists modelos_checklist_tipo_preenchimento_check,
  drop constraint if exists modelos_checklist_tipo_calculo_check,
  drop constraint if exists modelos_checklist_visualizacao_app_check,
  drop constraint if exists modelos_checklist_layout_pdf_check,
  drop constraint if exists modelos_checklist_layout_pdf_respostas_check,
  drop constraint if exists modelos_checklist_layout_pdf_imagens_check,
  drop constraint if exists modelos_checklist_emails_check;

alter table public.modelos_checklist
  add constraint modelos_checklist_envio_email_check
    check (envio_email in ('site_e_checklist', 'so_site', 'so_checklist', 'nenhum')),
  add constraint modelos_checklist_modulo_check
    check (modulo in ('checklab', 'firelab', 'fieldlab', 'livro_ata', 'inspecaolab', 'gestao_de_leitos', 'sac')),
  add constraint modelos_checklist_tipo_preenchimento_check
    check (tipo_preenchimento in ('ambos', 'avulso', 'agenda')),
  add constraint modelos_checklist_tipo_calculo_check
    check (tipo_calculo in ('somatorio', 'media_aritmetica', 'media_ponderada', 'media_harmonica',
                            'desvio_padrao', 'notas_0_a_100', 'percentual_de_preenchimento')),
  add constraint modelos_checklist_visualizacao_app_check
    check (visualizacao_app in ('horizontal', 'vertical')),
  add constraint modelos_checklist_layout_pdf_check
    check (layout_pdf in ('normal', 'compacto')),
  add constraint modelos_checklist_layout_pdf_respostas_check
    check (layout_pdf_respostas in ('vertical', 'horizontal', 'selecionadas')),
  add constraint modelos_checklist_layout_pdf_imagens_check
    check (layout_pdf_imagens in ('pequenas', 'grandes')),
  -- Teto generoso so para ninguem gravar uma lista sem fim por POST montado a mao.
  add constraint modelos_checklist_emails_check
    check (cardinality(emails) <= 50);

comment on column public.modelos_checklist.ordem_respostas_aleatoria is
  '"Ordenacao das respostas" do antigo: true = Randomica, false = Na ordem (0125).';
comment on column public.modelos_checklist.emails is
  '"Email" do checklist no antigo: quem recebe o checklist finalizado (0125; envio na etapa 2).';
comment on column public.modelos_checklist.envio_email is
  '"Envio Email" do antigo: site_e_checklist | so_site | so_checklist | nenhum (0125).';
comment on column public.modelos_checklist.exibir_assinatura_no_pdf is
  '"Exibir campo assinatura no PDF" do antigo (0125).';
comment on column public.modelos_checklist.modulo is
  '"Modulo" do antigo (0125). A Up so usa checklab.';
comment on column public.modelos_checklist.tipo_preenchimento is
  '"Tipo Preenchimento" do antigo: ambos | avulso | agenda (0125).';
comment on column public.modelos_checklist.tipo_calculo is
  '"Tipo de calculo do valor do checklist" do antigo (0125).';
comment on column public.modelos_checklist.visualizacao_app is
  '"Visualizacao Formulario - APP" do antigo: horizontal | vertical (0125).';
comment on column public.modelos_checklist.layout_pdf is
  '"Layout PDF > PDF do Email" do antigo: normal | compacto (0125).';
comment on column public.modelos_checklist.layout_pdf_respostas is
  '"Layout PDF > Respostas" do antigo: vertical | horizontal | selecionadas (0125).';
comment on column public.modelos_checklist.layout_pdf_imagens is
  '"Layout PDF > Imagens" do antigo: pequenas | grandes (0125).';

grant select (ordem_respostas_aleatoria, emails, envio_email, exibir_assinatura_no_pdf, modulo,
              tipo_preenchimento, tipo_calculo, visualizacao_app, layout_pdf, layout_pdf_respostas,
              layout_pdf_imagens),
      insert (ordem_respostas_aleatoria, emails, envio_email, exibir_assinatura_no_pdf, modulo,
              tipo_preenchimento, tipo_calculo, visualizacao_app, layout_pdf, layout_pdf_respostas,
              layout_pdf_imagens),
      update (ordem_respostas_aleatoria, emails, envio_email, exibir_assinatura_no_pdf, modulo,
              tipo_preenchimento, tipo_calculo, visualizacao_app, layout_pdf, layout_pdf_respostas,
              layout_pdf_imagens)
  on public.modelos_checklist to authenticated;

-- Usuarios e Grupos de Usuarios do checklist ---------------------------------

create table if not exists public.modelos_checklist_usuarios (
  modelo_id bigint not null references public.modelos_checklist (id) on delete cascade,
  perfil_id uuid not null references public.profiles (id) on delete cascade,
  primary key (modelo_id, perfil_id)
);

comment on table public.modelos_checklist_usuarios is
  '"Usuarios" do checklist no antigo: quem responde este modelo (0125).';

create index if not exists modelos_checklist_usuarios_perfil_idx
  on public.modelos_checklist_usuarios (perfil_id);

create table if not exists public.modelos_checklist_grupos_usuarios (
  modelo_id bigint not null references public.modelos_checklist (id) on delete cascade,
  grupo_usuario_id bigint not null references public.grupos_usuarios (id) on delete cascade,
  primary key (modelo_id, grupo_usuario_id)
);

comment on table public.modelos_checklist_grupos_usuarios is
  '"Grupo de Usuarios" do checklist no antigo: grupos que respondem este modelo (0125).';

create index if not exists modelos_checklist_grupos_usuarios_grupo_idx
  on public.modelos_checklist_grupos_usuarios (grupo_usuario_id);

alter table public.modelos_checklist_usuarios enable row level security;
alter table public.modelos_checklist_grupos_usuarios enable row level security;

grant select, insert, delete on public.modelos_checklist_usuarios to authenticated;
grant select, insert, delete on public.modelos_checklist_grupos_usuarios to authenticated;

drop policy if exists "Leitura dos usuarios do modelo para usuarios ativos" on public.modelos_checklist_usuarios;
create policy "Leitura dos usuarios do modelo para usuarios ativos" on public.modelos_checklist_usuarios
  for select to authenticated
  using (autorizacao.usuario_ativo());

drop policy if exists "Gestao liga usuario ao modelo" on public.modelos_checklist_usuarios;
create policy "Gestao liga usuario ao modelo" on public.modelos_checklist_usuarios
  for insert to authenticated
  with check (autorizacao.pode_administrar_cadastros());

drop policy if exists "Gestao desliga usuario do modelo" on public.modelos_checklist_usuarios;
create policy "Gestao desliga usuario do modelo" on public.modelos_checklist_usuarios
  for delete to authenticated
  using (autorizacao.pode_administrar_cadastros());

drop policy if exists "Leitura dos grupos de usuarios do modelo para usuarios ativos" on public.modelos_checklist_grupos_usuarios;
create policy "Leitura dos grupos de usuarios do modelo para usuarios ativos" on public.modelos_checklist_grupos_usuarios
  for select to authenticated
  using (autorizacao.usuario_ativo());

drop policy if exists "Gestao liga grupo de usuarios ao modelo" on public.modelos_checklist_grupos_usuarios;
create policy "Gestao liga grupo de usuarios ao modelo" on public.modelos_checklist_grupos_usuarios
  for insert to authenticated
  with check (autorizacao.pode_administrar_cadastros());

drop policy if exists "Gestao desliga grupo de usuarios do modelo" on public.modelos_checklist_grupos_usuarios;
create policy "Gestao desliga grupo de usuarios do modelo" on public.modelos_checklist_grupos_usuarios
  for delete to authenticated
  using (autorizacao.pode_administrar_cadastros());

-- Auditoria igual a modelos_checklist_grupos (0070): chave composta como argumento.
drop trigger if exists auditoria_trigger on public.modelos_checklist_usuarios;
create trigger auditoria_trigger
  after insert or update or delete on public.modelos_checklist_usuarios
  for each row execute function public.registrar_auditoria('modelo_id', 'perfil_id');

drop trigger if exists auditoria_trigger on public.modelos_checklist_grupos_usuarios;
create trigger auditoria_trigger
  after insert or update or delete on public.modelos_checklist_grupos_usuarios
  for each row execute function public.registrar_auditoria('modelo_id', 'grupo_usuario_id');

-- Troca atomica de usuarios e grupos de usuarios, como sincronizar_grupos_do_modelo (0061).
create or replace function public.sincronizar_responsaveis_do_modelo(
  p_modelo_id bigint,
  p_usuarios uuid[],
  p_grupos_usuarios bigint[]
)
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  delete from public.modelos_checklist_usuarios where modelo_id = p_modelo_id;
  insert into public.modelos_checklist_usuarios (modelo_id, perfil_id)
  select distinct p_modelo_id, u from unnest(coalesce(p_usuarios, '{}')) as u;

  delete from public.modelos_checklist_grupos_usuarios where modelo_id = p_modelo_id;
  insert into public.modelos_checklist_grupos_usuarios (modelo_id, grupo_usuario_id)
  select distinct p_modelo_id, g from unnest(coalesce(p_grupos_usuarios, '{}')) as g;
end;
$$;

comment on function public.sincronizar_responsaveis_do_modelo(bigint, uuid[], bigint[]) is
  'Substitui os Usuarios e Grupos de Usuarios de um modelo de checklist, atomicamente.
   security invoker: a autorizacao e a policy das tabelas de ligacao. Migration 0125.';

revoke all on function public.sincronizar_responsaveis_do_modelo(bigint, uuid[], bigint[]) from public, anon;
grant execute on function public.sincronizar_responsaveis_do_modelo(bigint, uuid[], bigint[]) to authenticated;

-- Duplicar leva tudo, como o "Duplicar Checklist" do antigo -----------------

create or replace function public.duplicar_modelo(p_modelo_id bigint, p_nome text)
returns bigint
language plpgsql
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_id bigint;
begin
  if not exists (select 1 from public.modelos_checklist where id = p_modelo_id) then
    raise exception 'Modelo inexistente.' using errcode = '23514';
  end if;

  -- Nasce ativo e sem grupos de sites: so passa a valer quando alguem ligar a um grupo.
  insert into public.modelos_checklist (
    nome, ativo, descricao, ordem_aleatoria, min_caracteres_observacao,
    exige_aprovacao, foto_obrigatoria, quantidade_de_assinaturas,
    ordem_respostas_aleatoria, emails, envio_email, exibir_assinatura_no_pdf, modulo,
    tipo_preenchimento, tipo_calculo, visualizacao_app, layout_pdf, layout_pdf_respostas, layout_pdf_imagens)
  select btrim(p_nome), true, m.descricao, m.ordem_aleatoria, m.min_caracteres_observacao,
         m.exige_aprovacao, m.foto_obrigatoria, m.quantidade_de_assinaturas,
         m.ordem_respostas_aleatoria, m.emails, m.envio_email, m.exibir_assinatura_no_pdf, m.modulo,
         m.tipo_preenchimento, m.tipo_calculo, m.visualizacao_app, m.layout_pdf, m.layout_pdf_respostas, m.layout_pdf_imagens
    from public.modelos_checklist m
   where m.id = p_modelo_id
  returning id into v_id;

  insert into public.modelos_checklist_usuarios (modelo_id, perfil_id)
  select v_id, perfil_id from public.modelos_checklist_usuarios where modelo_id = p_modelo_id;

  insert into public.modelos_checklist_grupos_usuarios (modelo_id, grupo_usuario_id)
  select v_id, grupo_usuario_id from public.modelos_checklist_grupos_usuarios where modelo_id = p_modelo_id;

  insert into public.perguntas_checklist (modelo_id, ordem, texto, tipo_resposta, evento_id, grupo_pergunta_id, ativo, obrigatoria, peso)
  select v_id, p.ordem, p.texto, p.tipo_resposta, p.evento_id, p.grupo_pergunta_id, p.ativo, p.obrigatoria, p.peso
    from public.perguntas_checklist p
   where p.modelo_id = p_modelo_id;

  update public.perguntas_checklist copia
     set pergunta_base_id = base_copia.id,
         resposta_gatilho = original.resposta_gatilho
    from public.perguntas_checklist original
    join public.perguntas_checklist base_original on base_original.id = original.pergunta_base_id
    join public.perguntas_checklist base_copia
      on base_copia.modelo_id = v_id and base_copia.ordem = base_original.ordem
   where original.modelo_id = p_modelo_id
     and copia.modelo_id = v_id
     and copia.ordem = original.ordem;

  return v_id;
end;
$function$;
