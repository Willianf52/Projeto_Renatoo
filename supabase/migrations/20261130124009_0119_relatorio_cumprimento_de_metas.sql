-- ============================================================================
-- 0119: relatorio de cumprimento das metas de visita
--
-- Pedido do dono (30/11/2026): a gestao precisa ver quem NAO cumpriu a meta,
-- e a tela de Metas de Visita (0105-0107) so mostra o periodo em andamento --
-- quando o periodo vira, o resultado some. Aqui cada periodo JA FECHADO de
-- cada meta ativa vira uma linha: meta, visitas feitas e se cumpriu.
--
-- Decisoes do dono (30/11):
--   * So periodos fechados: o em andamento ja aparece na tela de metas, e
--     contaria "nao cumpriu" para quem ainda tem dias pela frente.
--   * A tela e de GESTOR e SUPERVISOR (o portao fica no portal).
--
-- A conta e a MESMA de `progresso_das_metas` (0106/0114): visitas distintas
-- da pessoa no lugar, pelo checklist enviado dentro do periodo. Os periodos
-- vem de `periodo_da_meta` (dia, semana ISO, quinzena corrida a partir de
-- `inicia_em`, mes).
--
-- Entra o periodo cujo ULTIMO dia cai no filtro [p_inicio, p_fim] e que ja
-- terminou (fim exclusivo <= hoje em Brasilia), a partir do inicio da meta.
-- So metas ativas: a meta nao guarda quando foi desligada, e uma desligada
-- apareceria como "nao cumpriu" em todos os periodos depois disso.
--
-- SECURITY INVOKER: o RLS de `metas_de_visita` (quem administra cadastros ve
-- todas; cada pessoa, as proprias), de `checklists_visita`/`visitas`,
-- `profiles` e `sites` decide o que entra.
-- ============================================================================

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
     where m.ativo
       and d.dia::date >= m.inicia_em
       and p.fim <= v_hoje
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

revoke all on function public.relatorio_cumprimento_de_metas(date, date) from public, anon;
grant execute on function public.relatorio_cumprimento_de_metas(date, date) to authenticated;
