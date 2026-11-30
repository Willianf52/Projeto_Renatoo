-- ============================================================================
-- 0120: encerrar a meta de visita em vez de apagar, e mudanca que vale dali
--       para frente
--
-- Achado de 30/11/2026, ao preparar o historico do relatorio de cumprimento
-- (0119): a tela de Metas so APAGAVA a meta (lixeira), e o historico dela
-- sumia do relatorio. E cadastrar de novo a mesma pessoa/lugar/tipo
-- sobrescrevia quantidade e inicio, reavaliando o passado com a meta nova.
--
-- Decisoes do dono (30/11):
--   * "Encerrar em vez de excluir": a meta para de contar dali para frente e os
--     periodos ja fechados continuam no relatorio. Apagar de vez so a meta que
--     ainda nao tem nenhum periodo fechado (cadastrada por engano).
--   * "Mudar a meta vale so dali para frente": a meta antiga e encerrada na
--     data de inicio da nova, e os periodos antigos seguem avaliados pela
--     quantidade antiga.
--
-- Por isso a mesma pessoa/lugar/tipo pode ter varias metas: uma so valendo
-- (unique parcial, sem `encerrada_em`) e as encerradas como historico.
--
-- `encerrada_em` e o primeiro dia em que a meta NAO vale mais (exclusivo),
-- como o `fim` de `periodo_da_meta`. Encerrada = `ativo` falso; o progresso
-- (0106) e os avisos ja ignoram meta inativa.
--
-- As duas escritas sao funcoes SECURITY INVOKER: o RLS de `metas_de_visita`
-- (so quem administra cadastros escreve) continua decidindo, agora numa
-- transacao so para encerrar a antiga e criar a nova.
-- ============================================================================

alter table public.metas_de_visita
  add column if not exists encerrada_em date;

alter table public.metas_de_visita drop constraint if exists metas_de_visita_encerrada_depois_do_inicio;
alter table public.metas_de_visita
  add constraint metas_de_visita_encerrada_depois_do_inicio
  check (encerrada_em is null or encerrada_em > inicia_em);

alter table public.metas_de_visita drop constraint if exists metas_de_visita_encerrada_e_inativa;
alter table public.metas_de_visita
  add constraint metas_de_visita_encerrada_e_inativa
  check (encerrada_em is null or not ativo);

comment on column public.metas_de_visita.encerrada_em is
  'Primeiro dia em que a meta nao vale mais (0120). Nulo = valendo. Os periodos fechados antes disso continuam no relatorio de cumprimento.';

-- Uma meta valendo por pessoa/lugar/tipo; as encerradas ficam como historico.
alter table public.metas_de_visita drop constraint if exists metas_de_visita_unica;
create unique index if not exists metas_de_visita_unica_valendo
  on public.metas_de_visita (usuario_id, site_id, periodo)
  where encerrada_em is null;

grant update (encerrada_em) on public.metas_de_visita to authenticated;

-- ---------------------------------------------------------------------------
-- Salvar: cria, corrige ou troca (encerra a antiga e cria a nova)
-- ---------------------------------------------------------------------------
create or replace function public.salvar_meta_de_visita(
  p_usuario_id uuid,
  p_site_id bigint,
  p_periodo text,
  p_quantidade integer,
  p_inicia_em date
)
returns text
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_atual public.metas_de_visita%rowtype;
begin
  select * into v_atual
    from public.metas_de_visita
   where usuario_id = p_usuario_id and site_id = p_site_id and periodo = p_periodo and encerrada_em is null
   for update;

  if not found then
    insert into public.metas_de_visita (usuario_id, site_id, periodo, quantidade, inicia_em)
    values (p_usuario_id, p_site_id, p_periodo, p_quantidade, p_inicia_em);
    return 'criada';
  end if;

  if v_atual.quantidade = p_quantidade and v_atual.inicia_em = p_inicia_em and v_atual.ativo then
    return 'sem_mudanca';
  end if;

  -- Comeca depois da atual: a atual fecha na vespera e a nova vale dali para
  -- frente. Na mesma data ou antes: e correcao da propria meta.
  if p_inicia_em > v_atual.inicia_em then
    update public.metas_de_visita
       set ativo = false, encerrada_em = p_inicia_em
     where id = v_atual.id;
    if not found then
      raise exception 'Sem permissão para alterar esta meta.' using errcode = '42501';
    end if;
    insert into public.metas_de_visita (usuario_id, site_id, periodo, quantidade, inicia_em)
    values (p_usuario_id, p_site_id, p_periodo, p_quantidade, p_inicia_em);
    return 'trocada';
  end if;

  update public.metas_de_visita
     set quantidade = p_quantidade, inicia_em = p_inicia_em, ativo = true
   where id = v_atual.id;
  if not found then
    raise exception 'Sem permissão para alterar esta meta.' using errcode = '42501';
  end if;
  return 'atualizada';
end;
$$;

-- ---------------------------------------------------------------------------
-- Encerrar: guarda o historico; apaga so a meta sem periodo fechado
-- ---------------------------------------------------------------------------
create or replace function public.encerrar_meta_de_visita(p_id bigint)
returns text
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_meta public.metas_de_visita%rowtype;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_fim_do_primeiro date;
begin
  -- Sem `for update`: ele aplica tambem a policy de UPDATE e esconderia a meta
  -- de quem so le (o INSPETOR), que receberia "nao encontrada" em vez de 42501.
  select * into v_meta from public.metas_de_visita where id = p_id and encerrada_em is null;
  if not found then
    return 'nao_encontrada';
  end if;

  select p.fim into v_fim_do_primeiro
    from public.periodo_da_meta(v_meta.periodo, v_meta.inicia_em, v_meta.inicia_em) p;

  -- Nenhum periodo fechou ainda: nao ha historico a guardar.
  if v_fim_do_primeiro > v_hoje then
    delete from public.metas_de_visita where id = p_id;
    if not found then
      raise exception 'Sem permissão para excluir esta meta.' using errcode = '42501';
    end if;
    return 'excluida';
  end if;

  update public.metas_de_visita
     set ativo = false, encerrada_em = v_hoje
   where id = p_id;
  if not found then
    raise exception 'Sem permissão para encerrar esta meta.' using errcode = '42501';
  end if;
  return 'encerrada';
end;
$$;

revoke all on function public.salvar_meta_de_visita(uuid, bigint, text, integer, date) from public, anon;
revoke all on function public.encerrar_meta_de_visita(bigint) from public, anon;
grant execute on function public.salvar_meta_de_visita(uuid, bigint, text, integer, date) to authenticated;
grant execute on function public.encerrar_meta_de_visita(bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- Relatorio de cumprimento (0119): as encerradas entram ate a data
-- ---------------------------------------------------------------------------
create or replace function public.relatorio_cumprimento_de_metas(
  p_inicio date,
  p_fim date
)
returns table (
  meta_id bigint,
  usuario_id uuid,
  pessoa text,
  site_id bigint,
  lugar text,
  periodo text,
  quantidade integer,
  feitas integer,
  inicio date,
  ultimo_dia date,
  cumpriu boolean
)
language plpgsql
stable
security invoker
set search_path = public, pg_temp
as $$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if p_inicio is null or p_fim is null or p_fim < p_inicio or p_fim - p_inicio > 366 then
    raise exception 'Período inválido: até 366 dias, com a data final depois da inicial.'
      using errcode = '22023';
  end if;

  return query
  with periodos as (
    select distinct m.id as meta_id, m.usuario_id, m.site_id, m.periodo, m.quantidade, p.inicio, p.fim
      from public.metas_de_visita m
     cross join generate_series(p_inicio, p_fim, interval '1 day') as d(dia)
     cross join lateral public.periodo_da_meta(m.periodo, d.dia::date, m.inicia_em) p
     -- Valendo, ou encerrada (0120): a encerrada so ate a data de encerramento.
     where (m.ativo or m.encerrada_em is not null)
       and d.dia::date >= m.inicia_em
       and p.fim <= least(v_hoje, coalesce(m.encerrada_em, v_hoje))
       and (p.fim - 1) between p_inicio and p_fim
  ),
  contados as (
    select pe.*,
      (
        select count(distinct c.visita_id)::integer
          from public.checklists_visita c
          join public.visitas v on v.id = c.visita_id
         where v.site_id = pe.site_id
           and coalesce(c.enviado_por, v.funcionario_id) = pe.usuario_id
           and c.criado_em >= (pe.inicio::timestamp at time zone 'America/Sao_Paulo')
           and c.criado_em < (pe.fim::timestamp at time zone 'America/Sao_Paulo')
      ) as feitas
      from periodos pe
  )
  select
    ct.meta_id,
    ct.usuario_id,
    coalesce(pr.nome_completo, '')::text,
    ct.site_id,
    coalesce(s.nome, '')::text,
    ct.periodo,
    ct.quantidade,
    ct.feitas,
    ct.inicio,
    ct.fim - 1,
    ct.feitas >= ct.quantidade
  from contados ct
  left join public.profiles pr on pr.id = ct.usuario_id
  left join public.sites s on s.id = ct.site_id
  order by ct.fim desc, pr.nome_completo, s.nome;
end;
$$;
