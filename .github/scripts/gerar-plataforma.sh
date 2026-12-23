#!/usr/bin/env bash
# Escreve, em SQL, o que e nosso mas mora em esquema da plataforma, e por isso
# o `supabase db dump` deixa de fora:
#
#   - permissoes (policies) de storage, auth e realtime
#   - gatilhos nossos em tabelas da plataforma (auth.users)
#   - rotinas agendadas (cron)
#   - historico de migrations, sem o qual o `db push` tentaria refazer todas
#
#   bash gerar-plataforma.sh "<URL DO BANCO>" > plataforma.sql
#
# AS ROTINAS SAEM PAUSADAS, de proposito: elas mandam e-mail e aviso no celular.
# Num banco recem-restaurado (ou no do ensaio) nada pode disparar antes de
# alguem conferir. Como ligar: docs/backup-e-restauracao.md.
#
# Sem segredo aqui: os do Vault ficam de fora e sao refeitos a mao.
#
# Cada bloco comeca com `-- <tipo> <nome> <md5 da definicao>`. O ensaio gera
# este arquivo de novo a partir do banco restaurado e compara: as linhas de
# cabecalho dizem o que faltou sem mostrar conteudo no log, que e publico.
set -euo pipefail

psql "$1" --no-psqlrc --quiet --tuples-only --no-align \
  --variable ON_ERROR_STOP=1 --variable VERBOSITY=sqlstate <<'SQL'
-- Vazio: assim todo nome sai com o esquema junto, igual em qualquer banco.
set search_path = '';

with bloco as (
  select 1 as ordem, 'permissao' as tipo,
         format('%I.%I %I', schemaname, tablename, policyname) as nome,
         format('create policy %I on %I.%I as %s for %s to %s%s%s;',
                policyname, schemaname, tablename, permissive, cmd,
                (select string_agg(case when papel = 'public' then 'public' else quote_ident(papel) end, ', ' order by papel)
                   from unnest(roles) as papel),
                case when qual is null then '' else format(' using (%s)', qual) end,
                case when with_check is null then '' else format(' with check (%s)', with_check) end) as definicao
    from pg_catalog.pg_policies
   where schemaname in ('storage', 'auth', 'realtime')
  union all
  select 2, 'gatilho',
         format('%I.%I %I', tn.nspname, c.relname, t.tgname),
         pg_catalog.pg_get_triggerdef(t.oid) || ';'
         || case t.tgenabled when 'D' then format(' alter table %I.%I disable trigger %I;', tn.nspname, c.relname, t.tgname) else '' end
    from pg_catalog.pg_trigger t
    join pg_catalog.pg_class c on c.oid = t.tgrelid
    join pg_catalog.pg_namespace tn on tn.oid = c.relnamespace
    join pg_catalog.pg_proc p on p.oid = t.tgfoid
    join pg_catalog.pg_namespace pn on pn.oid = p.pronamespace
   where not t.tgisinternal
     and tn.nspname in ('storage', 'auth', 'realtime')
     and pn.nspname not in ('storage', 'auth', 'realtime', 'supabase_functions', 'net', 'extensions', 'pg_catalog')
  union all
  select 3, 'rotina', jobname,
         format('select cron.alter_job(cron.schedule(%L, %L, %L), active := false);', jobname, schedule, command)
    from cron.job
   where jobname is not null
  union all
  select 4, 'historico', 'supabase_migrations.schema_migrations',
         'create schema if not exists supabase_migrations; '
         || 'create table if not exists supabase_migrations.schema_migrations (version text not null primary key, statements text[], name text); '
         || 'insert into supabase_migrations.schema_migrations (version, name) values '
         || string_agg(format('(%L, %L)', version, name), ', ' order by version)
         || ' on conflict (version) do nothing;'
    from supabase_migrations.schema_migrations
  having count(*) > 0
)
select format(E'-- %s %s %s\n%s', tipo, nome, md5(definicao), definicao)
  from bloco
 order by ordem, nome collate "C";
SQL
