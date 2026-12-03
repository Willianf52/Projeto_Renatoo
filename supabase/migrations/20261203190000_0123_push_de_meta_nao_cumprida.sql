-- ============================================================================
-- 0123: push aos gestores quando alguem NAO cumpriu a meta de visitas
--
-- Pedido do dono (03/12/2026), depois da simulacao para o gestor: alem do
-- lembrete ao inspetor antes do prazo (0106/0122), um aviso do tipo "Fulano
-- nao cumpriu a meta do Posto X".
--
-- Decisoes do dono:
--   * Quem recebe: os gestores da trava do aviso de inspecao
--     (`manutencao.aviso_de_inspecao`, 0080): hoje dono, Renato, Ricardo e
--     Renata. Lista nula = todos os gestores ativos, como na trava.
--   * Quando: na manha seguinte ao fim do prazo, as 08:00 de Sao Paulo. O dia
--     fecha a meia-noite, a semana no domingo, a quinzena e o mes no ultimo
--     dia; o aviso sai no dia seguinte.
--   * O lembrete ao inspetor antes do prazo continua como esta.
--
-- Como: um aviso (sino + push, pelo `manutencao.notificar` da 0103 e o
-- gatilho de push da 0110) POR INSPETOR, com os lugares e periodos que ele
-- nao cumpriu. A conta e a do relatorio Cumprimento de Metas (0119/0120):
-- visitas distintas com checklist enviado pela pessoa no lugar, no periodo;
-- a meta encerrada vale ate a data de encerramento. A chave do `notificar`
-- impede repetir o aviso se a funcao rodar de novo no mesmo dia.
--
-- Transacional e sem `begin`/`commit` explicito, pela convencao da 0041.
-- ============================================================================

create or replace function manutencao.avisar_metas_nao_cumpridas(p_dia date default null)
returns integer
language plpgsql
security definer
set search_path = manutencao, public, pg_temp
as $$
declare
  -- O dia do aviso; o periodo que interessa e o que terminou ontem.
  v_dia date := coalesce(p_dia, (now() at time zone 'America/Sao_Paulo')::date);
  v_gestores uuid[];
  v_pessoa record;
  v_total integer := 0;
begin
  select array_agg(g.id)
    into v_gestores
    from public.profiles g
   cross join manutencao.aviso_de_inspecao c
   where g.ativo
     and g.cargo = 'GESTOR'
     and (c.somente_para is null or lower(btrim(g.email)) = any (c.somente_para));

  if v_gestores is null then
    return 0;
  end if;

  for v_pessoa in
    with periodos as (
      select m.usuario_id, m.site_id, m.periodo, m.quantidade, p.inicio, p.fim
        from public.metas_de_visita m
       cross join lateral public.periodo_da_meta(m.periodo, v_dia - 1, m.inicia_em) p
       -- O periodo terminou ontem (fim exclusivo = hoje) e a meta valia nele.
       where (m.ativo or m.encerrada_em is not null)
         and v_dia - 1 >= m.inicia_em
         and p.fim = v_dia
         and p.fim <= coalesce(m.encerrada_em, v_dia)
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
      ct.usuario_id,
      coalesce(nullif(btrim(pr.nome_completo), ''), 'Sem nome') as pessoa,
      count(*) as lugares,
      string_agg(
        format(
          '%s: %s de %s (%s)',
          s.nome,
          ct.feitas,
          ct.quantidade,
          case ct.periodo
            when 'DIARIA' then 'dia ' || to_char(ct.inicio, 'DD/MM')
            when 'SEMANAL' then 'semana ' || to_char(ct.inicio, 'DD/MM') || ' a ' || to_char(ct.fim - 1, 'DD/MM')
            when 'QUINZENAL' then 'quinzena ' || to_char(ct.inicio, 'DD/MM') || ' a ' || to_char(ct.fim - 1, 'DD/MM')
            else 'mês ' || to_char(ct.inicio, 'MM/YYYY')
          end
        ),
        '; ' order by s.nome, ct.periodo
      ) as resumo
      from contados ct
      join public.profiles pr on pr.id = ct.usuario_id
      join public.sites s on s.id = ct.site_id
     where ct.feitas < ct.quantidade
     group by ct.usuario_id, pr.nome_completo
  loop
    v_total := v_total + manutencao.notificar(
      v_gestores,
      'META_DE_VISITA',
      left(
        case when v_pessoa.lugares = 1
          then format('%s não cumpriu a meta de visitas', v_pessoa.pessoa)
          else format('%s não cumpriu %s metas de visitas', v_pessoa.pessoa, v_pessoa.lugares)
        end,
        120 -- o limite do titulo em `notificacoes` (0103)
      ),
      left(v_pessoa.resumo || '.', 1000),
      null,
      format('meta-nao-cumprida:%s:%s', v_pessoa.usuario_id, v_dia)
    );
  end loop;

  return v_total;
end;
$$;

comment on function manutencao.avisar_metas_nao_cumpridas(date) is
  'Aviso (sino + push) aos gestores da trava do aviso de inspecao: quem nao cumpriu a meta de visitas no periodo que terminou ontem. Um aviso por inspetor. pg_cron as 08:00 de Sao Paulo. Ver migration 0123.';

revoke all on function manutencao.avisar_metas_nao_cumpridas(date) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'avisar-metas-nao-cumpridas';
    -- 08:00 em Sao Paulo (11:00 UTC).
    perform cron.schedule(
      'avisar-metas-nao-cumpridas',
      '0 11 * * *',
      $cron$select manutencao.avisar_metas_nao_cumpridas()$cron$
    );
  end if;
end;
$$;
