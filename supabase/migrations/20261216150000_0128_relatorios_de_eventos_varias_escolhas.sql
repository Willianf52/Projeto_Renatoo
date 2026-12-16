-- 0128: os filtros dos relatorios de Eventos aceitam varias escolhas
-- (16/12/2026), como no sistema antigo: Sites, Grupos Sites, Usuarios,
-- Eventos, Grupos Usuarios e Atividades.
--
-- A tela manda os ids juntos por virgula no MESMO campo de `p_filtros`
-- ("1,2"), entao a forma do objeto nao muda e um id so ("1") continua
-- valendo: esta versao pode ser aplicada antes do codigo novo da tela.
--
-- So a leitura dos filtros muda (`= f.x` vira `= any(f.x)`); o resto e a
-- funcao da 0072 sem alteracao. `create or replace` mantem os grants e o
-- comentario.

create or replace function public.ocorrencias_de_evento(
  p_inicio timestamp with time zone,
  p_fim timestamp with time zone,
  p_por_data_insercao boolean default false,
  p_filtros jsonb default '{}'::jsonb
)
returns table(site_id bigint, site_nome text, grupo_site_nome text, evento_id bigint, evento_nome text, quando timestamp with time zone)
language sql
stable
set search_path to 'public', 'pg_temp'
as $function$
  with f as (
    select
      string_to_array(nullif(p_filtros ->> 'site', ''), ',')::bigint[]          as site,
      string_to_array(nullif(p_filtros ->> 'grupo_site', ''), ',')::bigint[]    as grupo_site,
      string_to_array(nullif(p_filtros ->> 'funcionario', ''), ',')::uuid[]     as funcionario,
      string_to_array(nullif(p_filtros ->> 'evento', ''), ',')::bigint[]        as evento,
      string_to_array(nullif(p_filtros ->> 'grupo_usuario', ''), ',')::bigint[] as grupo_usuario,
      string_to_array(nullif(p_filtros ->> 'coletor_dados', ''), ',')::bigint[] as coletor_dados,
      string_to_array(nullif(p_filtros ->> 'atividade', ''), ',')::bigint[]     as atividade
  ),
  lidas as (
    select
      v.site_id as sid,
      s.nome    as snome,
      g.nome    as gnome,
      l.evento_id as eid,
      e.nome    as enome,
      case when p_por_data_insercao then l.data_integracao else l.data_hora end as q
    from public.leituras l
    join public.visitas v on v.id = l.visita_id
    join public.sites s on s.id = v.site_id
    join public.eventos e on e.id = l.evento_id
    left join public.grupos_sites g on g.id = s.grupo_site_id
    cross join f
    where l.evento_id is not null
      and (f.site is null or v.site_id = any (f.site))
      and (f.grupo_site is null or s.grupo_site_id = any (f.grupo_site))
      and (f.funcionario is null or v.funcionario_id = any (f.funcionario))
      and (f.evento is null or l.evento_id = any (f.evento))
      and (f.coletor_dados is null or v.coletor_dados_id = any (f.coletor_dados))
      and (f.atividade is null or l.acao_id = any (f.atividade))
      and (f.grupo_usuario is null or exists (
        select 1 from public.grupos_usuarios_membros m
         where m.profile_id = v.funcionario_id and m.grupo_id = any (f.grupo_usuario)
      ))
  ),
  -- Do checklist e manuais. `left join` na visita: a manual nao tem; o
  -- "usuario" dela e quem abriu.
  abertas as (
    select
      o.site_id as sid,
      s.nome    as snome,
      g.nome    as gnome,
      o.evento_id as eid,
      e.nome    as enome,
      o.criado_em as q
    from public.ocorrencias o
    left join public.visitas v on v.id = o.visita_id
    join public.sites s on s.id = o.site_id
    join public.eventos e on e.id = o.evento_id
    left join public.grupos_sites g on g.id = s.grupo_site_id
    cross join f
    where f.atividade is null
      and (f.site is null or o.site_id = any (f.site))
      and (f.grupo_site is null or s.grupo_site_id = any (f.grupo_site))
      and (f.funcionario is null or coalesce(v.funcionario_id, o.aberta_por) = any (f.funcionario))
      and (f.evento is null or o.evento_id = any (f.evento))
      and (f.coletor_dados is null or v.coletor_dados_id = any (f.coletor_dados))
      and (f.grupo_usuario is null or exists (
        select 1 from public.grupos_usuarios_membros m
         where m.profile_id = coalesce(v.funcionario_id, o.aberta_por) and m.grupo_id = any (f.grupo_usuario)
      ))
  )
  select sid, snome, gnome, eid, enome, q
  from (select * from lidas union all select * from abertas) t
  where q >= p_inicio
    and q < p_fim
$function$;
