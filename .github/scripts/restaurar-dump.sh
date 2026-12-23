#!/usr/bin/env bash
# Restaura um dump do Supabase num banco NOVO e vazio.
#
#   cd <pasta com roles.sql, schema.sql, data.sql e plataforma.sql>
#   bash restaurar-dump.sh "<URL DO BANCO NOVO>"
#
# Usado pelo ensaio (.github/workflows/ensaio-de-restauracao.yml) e por quem
# restaurar de verdade (docs/backup-e-restauracao.md): os mesmos ajustes nos
# dois casos. Os arquivos do dump sao alterados no lugar.
#
# LOG PUBLICO: so sai codigo de erro, nome de tabela ou coluna e tempo. Nunca
# conteudo de linha.
set -euo pipefail

destino="$1"

for arquivo in roles.sql schema.sql data.sql; do
  if [ ! -s "$arquivo" ]; then
    echo "::error::$arquivo ausente ou vazio."
    exit 1
  fi
done

# Trava: so restaura em banco vazio. Uma URL trocada por engano (a de producao)
# para aqui, antes de qualquer escrita.
tabelas=$(psql "$destino" --no-psqlrc -Atc "select count(*) from pg_tables where schemaname = 'public'")
if [ "$tabelas" != "0" ]; then
  echo "::error::O banco de destino ja tem $tabelas tabela(s) em public. Restaure num banco novo."
  exit 1
fi

# Permissoes do Storage, gatilhos em auth.users, rotinas (pausadas) e historico
# de migrations: gerar-plataforma.sh. Backup anterior a 24/12/2026 nao tem.
plataforma=()
if [ -s plataforma.sql ]; then
  plataforma=(--command 'SET session_replication_role = DEFAULT' --file plataforma.sql)
else
  echo "::warning::Sem plataforma.sql: permissoes do Storage, gatilhos de auth.users e rotinas terao de ser refeitos a mao."
fi

# Os dois ajustes documentados pelo Supabase para restaurar dump de
# projeto da plataforma: o GRANT do papel de login da CLI e a posse
# por `supabase_admin`, que o `postgres` local nao pode conceder.
sed -i -E 's/^(GRANT "postgres" TO "cli_login_postgres".*)$/-- \1/' roles.sql
sed -i -E 's/^(ALTER .* OWNER TO "supabase_admin";)$/-- \1/' schema.sql
# Terceiro ajuste, achado no primeiro ensaio real (28/09/2026):
# `GRANT SET ON PARAMETER ... TO "supabase_realtime_admin"` e
# permissao interna da plataforma, e so superusuario concede --
# o `postgres` local nao e. Nao toca em dado nem em papel nosso.
sed -i -E 's/^(GRANT .* ON PARAMETER .*;)$/-- \1/' roles.sql

# Quarto ajuste (28/09/2026): a plataforma atualiza o Auth/Storage
# antes da imagem local da CLI, e o dump de dados traz tabelas que o
# Supabase descartavel ainda nao tem (em 28/09: SCIM, WebAuthn,
# OAuth customizado) -- o COPY parava em 42P01. So se olham tabelas
# que o schema.sql NAO cria, porque as nossas so existem depois dele.
# Vazia: o bloco do COPY sai do data.sql e o nome vai para o log.
# Com linha: falha, porque ai o ensaio deixaria dado de fora.
faltando=""
for tabela in $(grep -oE '^COPY "[^"]+"\."[^"]+"' data.sql | cut -d' ' -f2 | sort -u); do
  if grep -qF "CREATE TABLE IF NOT EXISTS $tabela " schema.sql \
     || grep -qF "CREATE TABLE $tabela " schema.sql; then
    continue
  fi
  if [ "$(psql "$destino" -Atc "select to_regclass('$tabela') is not null")" != "t" ]; then
    faltando="$faltando $tabela"
  fi
done
if [ -n "$faltando" ]; then
  echo "Tabelas do dump ausentes no Supabase local:$faltando"
  if ! awk -v faltando="$faltando" '
        BEGIN { n = split(faltando, l, " "); for (i = 1; i <= n; i++) f[l[i]] = 1 }
        pulando && $0 == "\\." { pulando = 0; next }
        pulando { if (!avisado[alvo]++) print "::error::" alvo " tem linhas e nao existe no Supabase local." > "/dev/stderr"; ruim = 1; next }
        /^COPY / && ($2 in f) { pulando = 1; alvo = $2; next }
        { print }
        END { exit ruim }
      ' data.sql > data.filtrado.sql; then
    exit 1
  fi
  mv data.filtrado.sql data.sql
fi

# O mesmo para COLUNAS (28/09/2026, 42703): tabela que o local tem,
# mas sem uma coluna que a plataforma ja acrescentou. A coluna sai
# do COPY se for nula em todas as linhas; com valor, falha.
extras=""
while IFS= read -r cabecalho; do
  tabela=$(cut -d' ' -f2 <<< "$cabecalho")
  if grep -qF "CREATE TABLE IF NOT EXISTS $tabela " schema.sql \
     || grep -qF "CREATE TABLE $tabela " schema.sql; then
    continue
  fi
  do_dump=$(sed -E 's/^COPY [^ ]+ \((.*)\) FROM stdin;$/\1/' <<< "$cabecalho" | tr -d '" ' | tr ',' '\n' | sort)
  locais=$(psql "$destino" -Atc "select attname from pg_attribute where attrelid = '$tabela'::regclass and attnum > 0 and not attisdropped" | sort)
  fora=$(comm -23 <(echo "$do_dump") <(echo "$locais") | paste -sd, -)
  if [ -n "$fora" ]; then extras="$extras $tabela=$fora"; fi
done < <(grep -E '^COPY "' data.sql)
if [ -n "$extras" ]; then
  echo "Colunas do dump ausentes no Supabase local:$extras"
  if ! awk -v extras="$extras" '
        BEGIN {
          n = split(extras, l, " ")
          for (i = 1; i <= n; i++) { split(l[i], p, "="); fora[p[1]] = "," p[2] "," }
        }
        copiando && $0 == "\\." { copiando = 0; print; next }
        copiando {
          k = split($0, v, "\t"); linha = ""; tem = 0
          for (i = 1; i <= k; i++) {
            if (i in tira) { if (v[i] != "\\N") { if (!avisado[alvo]++) print "::error::" alvo " tem valor numa coluna que o Supabase local nao tem." > "/dev/stderr"; ruim = 1 } continue }
            linha = tem ? linha "\t" v[i] : v[i]; tem = 1
          }
          print linha; next
        }
        /^COPY / && ($2 in fora) {
          alvo = $2; delete tira
          inicio = index($0, "(") + 1; fim = index($0, ") FROM stdin;")
          k = split(substr($0, inicio, fim - inicio), c, ", "); lista = ""
          for (i = 1; i <= k; i++) {
            nome = c[i]; gsub(/"/, "", nome)
            if (index(fora[alvo], "," nome ",")) { tira[i] = 1; continue }
            lista = (lista == "") ? c[i] : lista ", " c[i]
          }
          print "COPY " alvo " (" lista ") FROM stdin;"; copiando = 1; next
        }
        { print }
        END { exit ruim }
      ' data.sql > data.filtrado.sql; then
    exit 1
  fi
  mv data.filtrado.sql data.sql
fi

inicio=$(date +%s)
# `set +e`: sem isto, o psql falhando derrubava o script na hora --
# antes do `status=$?` e do grep abaixo --, e o ensaio saia com "exit
# code 3" sem dizer onde o dump quebrou (primeiro ensaio real,
# 28/09/2026).
set +e
psql \
  --single-transaction \
  --quiet \
  --variable ON_ERROR_STOP=1 \
  --variable VERBOSITY=sqlstate \
  --file roles.sql \
  --file schema.sql \
  --command 'SET session_replication_role = replica' \
  --file data.sql \
  "${plataforma[@]}" \
  --dbname "$destino" > restauracao.log 2>&1
status=$?
set -e
duracao=$(( $(date +%s) - inicio ))
if [ -n "${GITHUB_OUTPUT:-}" ]; then echo "duracao=$duracao" >> "$GITHUB_OUTPUT"; fi

if [ "$status" -ne 0 ]; then
  # So "arquivo:linha: ERROR: CODIGO". Nada da mensagem.
  grep -E '^psql:[^:]+:[0-9]+: ERROR:\s+[0-9A-Z]{5}$' restauracao.log || true
  # Excecao: se quebrou no `roles.sql`, mostra o comando. Ali so ha
  # definicao de papel -- o `db dump --role-only` sai sem senha --,
  # nenhum dado de cliente; e sem o comando nao da para saber qual
  # atributo de papel o `postgres` local nao pode conceder.
  linha=$(grep -oE '^psql:roles\.sql:[0-9]+' restauracao.log | head -1 | cut -d: -f3 || true)
  if [ -n "$linha" ]; then
    sed -n "${linha}p" roles.sql | sed -E "s/PASSWORD '[^']*'/PASSWORD '***'/g"
  fi
  echo "::error::Restauracao falhou (psql saiu com $status) apos ${duracao}s."
  exit 1
fi
echo "Restauracao concluida em ${duracao}s."
