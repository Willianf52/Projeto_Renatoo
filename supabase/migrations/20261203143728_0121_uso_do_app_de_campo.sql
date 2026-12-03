-- ============================================================================
-- 0121: uso do app de campo no "Uso do Portal"
--
-- Pedido do dono (03/12/2026), com a equipe de campo comecando a testar o app
-- novo: saber quem ja entrou no app, quando, em que versao e em que aparelho,
-- sem perguntar a cada um. Ate aqui so o portal gravava telemetria (0051);
-- do app, o banco so tinha a ultima entrada de cada conta, que nao separa
-- app de portal.
--
-- 1. Evento novo `app_aberto` em `eventos_de_uso`: o app grava ao abrir com a
--    sessao valendo e ao voltar do segundo plano depois de 30 min. Detalhes
--    so do aparelho (versao, sistema, atualizacao em uso), nunca dado de
--    operacao -- a mesma regra da 0051. Quem e o autor e com qual cargo o
--    banco continua carimbando (`preencher_autor_do_evento`), e o insert
--    continua pela mesma policy ("usuario ativo registra o proprio evento").
--
-- 2. `relatorio_uso_do_portal` passa a somar SO os eventos do portal
--    (`login` e `tela_aberta`). Sem isso, o `app_aberto` entraria nos "dias
--    com acesso" e no "ultimo acesso" do portal.
--
-- 3. `relatorio_uso_do_app`: uma linha por pessoa que abriu o app OU fez
--    visita no periodo. As visitas vem de `visitas` (e nao da telemetria):
--    contam mesmo as feitas sem sinal, que chegam ao banco depois, e que a
--    telemetria perderia.
--
-- SECURITY INVOKER, como a 0117: o RLS de `eventos_de_uso` (0118: so quem
-- acompanha o uso le tudo; os demais, o proprio) e o de `visitas` decidem.
-- ============================================================================

alter table public.eventos_de_uso drop constraint eventos_de_uso_evento_check;
alter table public.eventos_de_uso add constraint eventos_de_uso_evento_check
  check (evento in ('login', 'tela_aberta', 'app_aberto'));

create or replace function public.relatorio_uso_do_portal(
  p_inicio date,
  p_fim date,
  p_cargo text default null
)
returns table (
  perfil_id uuid,
  nome text,
  cargo text,
  logins integer,
  telas integer,
  dias_com_acesso integer,
  ultimo_acesso timestamptz
)
language plpgsql
stable
security invoker
set search_path = public, pg_temp
as $$
begin
  if p_inicio is null or p_fim is null or p_fim < p_inicio or p_fim - p_inicio > 366 then
    raise exception 'Período inválido: até 366 dias, com a data final depois da inicial.'
      using errcode = '22023';
  end if;

  return query
  select
    e.perfil_id,
    coalesce(max(p.nome_completo), 'Conta apagada')::text,
    coalesce(max(p.cargo), max(e.cargo))::text,
    (count(*) filter (where e.evento = 'login'))::integer,
    (count(*) filter (where e.evento = 'tela_aberta'))::integer,
    (count(distinct (e.criado_em at time zone 'America/Sao_Paulo')::date))::integer,
    max(e.criado_em)
  from public.eventos_de_uso e
  left join public.profiles p on p.id = e.perfil_id
  where e.evento in ('login', 'tela_aberta')
    and e.criado_em >= (p_inicio::timestamp at time zone 'America/Sao_Paulo')
    and e.criado_em < ((p_fim + 1)::timestamp at time zone 'America/Sao_Paulo')
    and (p_cargo is null or e.cargo = p_cargo)
  group by e.perfil_id
  order by max(e.criado_em) desc;
end;
$$;

create or replace function public.relatorio_uso_do_app(
  p_inicio date,
  p_fim date,
  p_cargo text default null
)
returns table (
  perfil_id uuid,
  nome text,
  cargo text,
  aberturas integer,
  dias_com_acesso integer,
  ultimo_acesso timestamptz,
  versao text,
  sistema text,
  visitas integer
)
language plpgsql
stable
security invoker
set search_path = public, pg_temp
as $$
declare
  v_de  timestamptz;
  v_ate timestamptz;
begin
  if p_inicio is null or p_fim is null or p_fim < p_inicio or p_fim - p_inicio > 366 then
    raise exception 'Período inválido: até 366 dias, com a data final depois da inicial.'
      using errcode = '22023';
  end if;

  v_de := p_inicio::timestamp at time zone 'America/Sao_Paulo';
  v_ate := (p_fim + 1)::timestamp at time zone 'America/Sao_Paulo';

  return query
  with aberturas as (
    select
      e.perfil_id,
      count(*)::integer as aberturas,
      (count(distinct (e.criado_em at time zone 'America/Sao_Paulo')::date))::integer as dias,
      max(e.criado_em) as ultimo,
      -- Versao e sistema da abertura mais recente: o aparelho que a pessoa usa hoje.
      (array_agg(e.detalhes ->> 'versao' order by e.criado_em desc))[1] as versao,
      (array_agg(e.detalhes ->> 'sistema' order by e.criado_em desc))[1] as sistema
    from public.eventos_de_uso e
    where e.evento = 'app_aberto'
      and e.perfil_id is not null
      and e.criado_em >= v_de
      and e.criado_em < v_ate
    group by e.perfil_id
  ),
  feitas as (
    select v.funcionario_id as perfil_id, count(*)::integer as visitas
    from public.visitas v
    where v.criado_em >= v_de
      and v.criado_em < v_ate
    group by v.funcionario_id
  )
  select
    coalesce(a.perfil_id, f.perfil_id),
    coalesce(p.nome_completo, 'Conta apagada')::text,
    p.cargo::text,
    coalesce(a.aberturas, 0),
    coalesce(a.dias, 0),
    a.ultimo,
    a.versao,
    a.sistema,
    coalesce(f.visitas, 0)
  from aberturas a
  full join feitas f on f.perfil_id = a.perfil_id
  left join public.profiles p on p.id = coalesce(a.perfil_id, f.perfil_id)
  where p_cargo is null or p.cargo = p_cargo
  order by a.ultimo desc nulls last, coalesce(f.visitas, 0) desc, 2;
end;
$$;

revoke all on function public.relatorio_uso_do_app(date, date, text) from public, anon;
grant execute on function public.relatorio_uso_do_app(date, date, text) to authenticated;
