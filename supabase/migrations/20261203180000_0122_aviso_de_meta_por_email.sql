-- ============================================================================
-- 0122: o aviso da meta de visitas tambem por e-mail
--
-- Pedido do gestor (03/12/2026), autorizado pelo dono: quando o posto nao foi
-- visitado no prazo, alem do aviso no celular (push, 0110) e do sino do portal
-- (0103), sai um e-mail. Decisao do dono sobre QUEM recebe: o inspetor da meta
-- e os gestores que ja recebem o aviso de inspecao.
--
-- O que muda:
--   * `meta_emails`: a fila, no molde de `checklist_emails` (0068). O banco
--     decide quem recebe e monta o texto; o portal so envia pela Resend
--     (`lib/fila-de-emails-de-meta.ts`) e acrescenta o link e o rodape.
--   * `manutencao.avisar_metas` (versao da 0114, mesma conta e mesmos dias de
--     aviso) passa a enfileirar:
--       - ao INSPETOR, um e-mail com os lugares dele abaixo da meta (o mesmo
--         conteudo do push). Sem a trava: foi ele que o dono escolheu;
--       - aos GESTORES, UM e-mail por execucao com todos os inspetores abaixo
--         da meta, e nao um por inspetor: poupa o limite diario da Resend.
--         Pela trava do aviso de inspecao (`manutencao.aviso_de_inspecao`,
--         0080): hoje dono, Renato, Ricardo e Renata.
--   * `chave` + unique: rodar o aviso de novo no mesmo dia (cron repetido ou
--     teste manual) nao repete o e-mail, como a chave do `notificar`.
--   * Um problema no e-mail nunca derruba o push: cada insert fica num bloco
--     proprio que vira `warning`.
--
-- Transacional e sem `begin`/`commit` explicito, pela convencao da 0041.
-- ============================================================================

-- 1) A fila ---------------------------------------------------------------------

create table if not exists public.meta_emails (
  id bigint generated always as identity primary key,
  chave text not null check (length(chave) <= 200),
  destinatario text not null check (length(destinatario) <= 254),
  assunto text not null check (length(assunto) <= 300),
  corpo text not null check (length(corpo) <= 20000),
  status text not null default 'PENDENTE'
    check (status in ('PENDENTE', 'ENVIANDO', 'ENVIADO', 'FALHOU', 'DESCARTADO')),
  tentativas smallint not null default 0,
  erro text,
  criado_em timestamptz not null default now(),
  reservado_em timestamptz,
  enviado_em timestamptz,
  id_externo text,
  unique (chave, destinatario)
);

comment on table public.meta_emails is
  'E-mail do aviso da meta de visitas (ao inspetor e aos gestores): fila de envio. So o service_role le e escreve. Ver migration 0122.';

create index if not exists meta_emails_fila_idx on public.meta_emails (id) where status in ('PENDENTE', 'ENVIANDO');

alter table public.meta_emails enable row level security;

-- Como a `checklist_emails`: a fila nao aparece em tela nenhuma.
drop policy if exists "Nenhum acesso pela API" on public.meta_emails;
create policy "Nenhum acesso pela API" on public.meta_emails
  for all to anon, authenticated
  using (false)
  with check (false);

revoke all on public.meta_emails from anon, authenticated;
grant all on public.meta_emails to service_role;

-- O mesmo aviso ao portal da 0065: a rota esvazia as filas.
drop trigger if exists avisar_portal_dos_emails_de_meta on public.meta_emails;
create trigger avisar_portal_dos_emails_de_meta
  after insert on public.meta_emails
  referencing new table as novos_emails
  for each statement execute function manutencao.avisar_portal_dos_emails_de_ocorrencia();

-- 2) A reserva (mesma da 0068) -----------------------------------------------------

create or replace function public.reservar_emails_de_meta(
  p_limite integer default 50,
  p_somente text[] default null
)
returns table (id bigint, destinatario text, assunto text, corpo text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
#variable_conflict use_column
begin
  update public.meta_emails
     set status = case when tentativas >= 3 then 'FALHOU' else 'PENDENTE' end,
         erro = coalesce(erro, 'envio interrompido')
   where status = 'ENVIANDO'
     and reservado_em < now() - interval '10 minutes';

  -- Um lembrete de meta que chega dias depois ja perdeu o prazo que avisava.
  update public.meta_emails
     set status = 'DESCARTADO',
         erro = 'Não enviado em 2 dias: o aviso perdeu o sentido.'
   where status = 'PENDENTE'
     and criado_em < now() - interval '2 days';

  return query
  update public.meta_emails e
     set status = 'ENVIANDO',
         tentativas = e.tentativas + 1,
         reservado_em = now()
   where e.id in (
     select x.id
       from public.meta_emails x
      where x.status = 'PENDENTE'
        and (p_somente is null or x.destinatario = any (p_somente))
      order by x.id
      limit greatest(1, least(coalesce(p_limite, 50), 100))
      for update skip locked
   )
  returning e.id, e.destinatario, e.assunto, e.corpo;
end;
$$;

comment on function public.reservar_emails_de_meta(integer, text[]) is
  'Entrega um lote de e-mails do aviso de meta para envio (status ENVIANDO), sem repetir entre chamadas simultaneas. So o service_role executa. Ver migration 0122.';

revoke all on function public.reservar_emails_de_meta(integer, text[]) from public, anon, authenticated;
grant execute on function public.reservar_emails_de_meta(integer, text[]) to service_role;

-- 3) O aviso: push e sino como antes, e agora o e-mail ------------------------------

create or replace function manutencao.avisar_metas(p_periodos text[], p_dia date default null::date)
returns integer
language plpgsql
security definer
set search_path to 'manutencao', 'public', 'pg_temp'
as $function$
declare
  v_dia date := coalesce(p_dia, (now() at time zone 'America/Sao_Paulo')::date);
  v_pessoa record;
  v_total integer := 0;
  v_titulo text;
  v_prazo text;
  v_lugares text;
  -- Uma linha por inspetor abaixo da meta, para o e-mail unico da gestao.
  v_gestao text[] := array[]::text[];
  v_inspetores integer := 0;
begin
  for v_pessoa in
    with progresso as (
      select
        m.usuario_id,
        pr.nome_completo,
        pr.email,
        m.periodo,
        p.inicio,
        p.fim,
        s.nome as site_nome,
        m.quantidade as meta,
        (
          -- Visitas, e nao checklists (0114).
          select count(distinct c.visita_id)::integer
            from public.checklists_visita c
            join public.visitas v on v.id = c.visita_id
           where v.site_id = m.site_id
             and coalesce(c.enviado_por, v.funcionario_id) = m.usuario_id
             and c.criado_em >= (p.inicio::timestamp at time zone 'America/Sao_Paulo')
             and c.criado_em < (p.fim::timestamp at time zone 'America/Sao_Paulo')
        ) as feitas,
        -- O dia do aviso de cada periodo (ver o cabecalho da 0106).
        case m.periodo
          when 'DIARIA' then p.inicio
          when 'SEMANAL' then p.inicio + 4
          when 'QUINZENAL' then p.fim - 3
          when 'MENSAL' then p.fim - 4
        end as dia_do_aviso
      from public.metas_de_visita m
      cross join lateral public.periodo_da_meta(m.periodo, v_dia, m.inicia_em) p
      join public.sites s on s.id = m.site_id
      join public.profiles pr on pr.id = m.usuario_id and pr.ativo
      where m.ativo and m.periodo = any (p_periodos) and m.inicia_em <= v_dia
    )
    select
      usuario_id,
      nome_completo,
      email,
      periodo,
      inicio,
      fim,
      count(*) as lugares,
      string_agg(format('%s: %s de %s', site_nome, feitas, meta), '; ' order by site_nome) as resumo,
      string_agg(format('  - %s: %s de %s visitas', site_nome, feitas, meta), E'\n' order by site_nome) as lista
    from progresso
    where feitas < meta and dia_do_aviso = v_dia
    group by usuario_id, nome_completo, email, periodo, inicio, fim
  loop
    v_prazo := case v_pessoa.periodo
      when 'DIARIA' then 'de hoje'
      when 'SEMANAL' then 'da semana'
      when 'QUINZENAL' then 'da quinzena'
      else 'do mês'
    end;
    v_lugares := case when v_pessoa.lugares = 1 then 'falta 1 lugar' else format('faltam %s lugares', v_pessoa.lugares) end;
    v_titulo := format('Meta de visitas %s: %s', v_prazo, v_lugares);

    -- Sino e push, como na 0106.
    v_total := v_total + manutencao.notificar(
      array[v_pessoa.usuario_id],
      'META_DE_VISITA',
      v_titulo,
      left(v_pessoa.resumo || '.', 1000),
      null,
      format('meta:%s:%s', v_pessoa.periodo, v_pessoa.inicio)
    );

    -- E-mail ao inspetor (0122).
    begin
      if coalesce(btrim(v_pessoa.email), '') <> '' then
        insert into public.meta_emails (chave, destinatario, assunto, corpo)
        values (
          format('meta:%s:%s:%s', v_pessoa.usuario_id, v_pessoa.periodo, v_pessoa.inicio),
          lower(btrim(v_pessoa.email)),
          v_titulo,
          format(
            E'Olá, %s.\n\nO prazo da sua meta de visitas %s termina em %s e ainda faltam visitas nestes lugares:\n\n%s\n\nA visita conta quando o checklist é enviado pelo aplicativo.',
            coalesce(nullif(btrim(v_pessoa.nome_completo), ''), 'inspetor'),
            v_prazo,
            to_char(v_pessoa.fim - 1, 'DD/MM/YYYY'),
            v_pessoa.lista
          )
        )
        on conflict (chave, destinatario) do nothing;
      end if;
    exception when others then
      raise warning 'avisar_metas: e-mail ao inspetor nao enfileirado (%): %', v_pessoa.usuario_id, sqlerrm;
    end;

    v_inspetores := v_inspetores + 1;
    v_gestao := v_gestao || format(
      E'%s (meta %s, até %s):\n%s',
      coalesce(nullif(btrim(v_pessoa.nome_completo), ''), 'Sem nome'),
      v_prazo,
      to_char(v_pessoa.fim - 1, 'DD/MM/YYYY'),
      v_pessoa.lista
    );
  end loop;

  -- Um e-mail so aos gestores, com todos os inspetores abaixo da meta (0122).
  if v_inspetores > 0 then
    begin
      insert into public.meta_emails (chave, destinatario, assunto, corpo)
      select distinct
        format('metas-gestao:%s:%s', v_dia, array_to_string(p_periodos, ',')),
        lower(btrim(g.email)),
        case when v_inspetores = 1
          then 'Metas de visita: 1 inspetor abaixo da meta'
          else format('Metas de visita: %s inspetores abaixo da meta', v_inspetores)
        end,
        left(
          format(
            E'Estes inspetores ainda não cumpriram a meta de visitas e o prazo está terminando:\n\n%s',
            array_to_string(v_gestao, E'\n\n')
          ),
          19000
        )
        from public.profiles g
       cross join manutencao.aviso_de_inspecao c
       where g.ativo
         and g.cargo = 'GESTOR'
         and coalesce(btrim(g.email), '') <> ''
         and (c.somente_para is null or lower(btrim(g.email)) = any (c.somente_para))
      on conflict (chave, destinatario) do nothing;
    exception when others then
      raise warning 'avisar_metas: e-mail aos gestores nao enfileirado: %', sqlerrm;
    end;
  end if;

  return v_total;
end;
$function$;

revoke all on function manutencao.avisar_metas(text[], date) from public, anon, authenticated;
