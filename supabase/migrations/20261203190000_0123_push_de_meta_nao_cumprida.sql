-- ============================================================================
-- 0123: aviso aos gestores quando alguem NAO cumpriu a meta de visitas
--
-- Pedido do dono (03/12/2026), depois da simulacao para o gestor: um aviso
-- do tipo "Fulano nao cumpriu a meta do Posto X", por push e por e-mail.
--
-- Decisoes do dono:
--   * Quem recebe: os gestores da trava do aviso de inspecao
--     (`manutencao.aviso_de_inspecao`, 0080): hoje dono, Renato, Ricardo e
--     Renata. Lista nula = todos os gestores ativos, como na trava.
--   * Quando: na manha seguinte ao fim do prazo, as 08:00 de Sao Paulo. O dia
--     fecha a meia-noite, a semana no domingo, a quinzena e o mes no ultimo
--     dia; o aviso sai no dia seguinte.
--   * O E-MAIL e so isso: so aos gestores e so depois do prazo. O lembrete
--     ao inspetor antes do prazo continua, mas SO por push e sino, como era
--     antes da 0122: `avisar_metas` volta a versao da 0114, sem e-mail. A
--     fila `meta_emails` da 0122 fica e passa a levar este aviso.
--
-- Como: um aviso (sino + push, pelo `manutencao.notificar` da 0103 e o
-- gatilho de push da 0110) POR INSPETOR, com os lugares e periodos que ele
-- nao cumpriu, e UM e-mail por execucao a cada gestor, com todos eles. A conta e a do relatorio Cumprimento de Metas (0119/0120):
-- visitas distintas com checklist enviado pela pessoa no lugar, no periodo;
-- a meta encerrada vale ate a data de encerramento. A chave do `notificar`
-- (e a do e-mail) impede repetir o aviso se a funcao rodar de novo no dia.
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
  v_emails text[];
  v_pessoa record;
  v_total integer := 0;
  -- Um bloco por inspetor, para o e-mail unico da gestao.
  v_blocos text[] := array[]::text[];
begin
  select array_agg(g.id), array_agg(lower(btrim(g.email))) filter (where coalesce(btrim(g.email), '') <> '')
    into v_gestores, v_emails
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
      ) as resumo,
      string_agg(
        format(
          '  - %s: %s de %s visitas (%s)',
          s.nome,
          ct.feitas,
          ct.quantidade,
          case ct.periodo
            when 'DIARIA' then 'dia ' || to_char(ct.inicio, 'DD/MM/YYYY')
            when 'SEMANAL' then 'semana de ' || to_char(ct.inicio, 'DD/MM') || ' a ' || to_char(ct.fim - 1, 'DD/MM/YYYY')
            when 'QUINZENAL' then 'quinzena de ' || to_char(ct.inicio, 'DD/MM') || ' a ' || to_char(ct.fim - 1, 'DD/MM/YYYY')
            else 'mês ' || to_char(ct.inicio, 'MM/YYYY')
          end
        ),
        E'\n' order by s.nome, ct.periodo
      ) as lista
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
    v_blocos := v_blocos || format(E'%s:\n%s', v_pessoa.pessoa, v_pessoa.lista);
  end loop;

  -- Um e-mail so a cada gestor, com todos que nao cumpriram. Um problema
  -- aqui nunca desfaz o push.
  if cardinality(v_blocos) > 0 and v_emails is not null then
    begin
      insert into public.meta_emails (chave, destinatario, assunto, corpo)
      select distinct
        format('metas-nao-cumpridas:%s', v_dia),
        e,
        case when cardinality(v_blocos) = 1
          then 'Metas de visita: 1 pessoa não cumpriu a meta'
          else format('Metas de visita: %s pessoas não cumpriram a meta', cardinality(v_blocos))
        end,
        left(
          format(
            E'O prazo terminou e estas pessoas não cumpriram a meta de visitas:\n\n%s',
            array_to_string(v_blocos, E'\n\n')
          ),
          19000
        )
        from unnest(v_emails) as e
      on conflict (chave, destinatario) do nothing;
    exception when others then
      raise warning 'avisar_metas_nao_cumpridas: e-mail aos gestores nao enfileirado: %', sqlerrm;
    end;
  end if;

  return v_total;
end;
$$;

comment on function manutencao.avisar_metas_nao_cumpridas(date) is
  'Aviso (sino + push + e-mail) aos gestores da trava do aviso de inspecao: quem nao cumpriu a meta de visitas no periodo que terminou ontem. Um aviso por inspetor. pg_cron as 08:00 de Sao Paulo. Ver migration 0123.';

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

-- ---------------------------------------------------------------------------
-- O lembrete ao inspetor volta a ser so push e sino (versao da 0114)
-- ---------------------------------------------------------------------------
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
begin
  for v_pessoa in
    with progresso as (
      select
        m.usuario_id,
        m.periodo,
        p.inicio,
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
      periodo,
      inicio,
      count(*) as lugares,
      string_agg(format('%s: %s de %s', site_nome, feitas, meta), '; ' order by site_nome) as resumo
    from progresso
    where feitas < meta and dia_do_aviso = v_dia
    group by usuario_id, periodo, inicio
  loop
    v_total := v_total + manutencao.notificar(
      array[v_pessoa.usuario_id],
      'META_DE_VISITA',
      format(
        'Meta de visitas %s: %s',
        case v_pessoa.periodo
          when 'DIARIA' then 'de hoje'
          when 'SEMANAL' then 'da semana'
          when 'QUINZENAL' then 'da quinzena'
          else 'do mês'
        end,
        case when v_pessoa.lugares = 1 then 'falta 1 lugar' else format('faltam %s lugares', v_pessoa.lugares) end
      ),
      left(v_pessoa.resumo || '.', 1000),
      null,
      format('meta:%s:%s', v_pessoa.periodo, v_pessoa.inicio)
    );
  end loop;
  return v_total;
end;
$function$;

revoke all on function manutencao.avisar_metas(text[], date) from public, anon, authenticated;
