#!/usr/bin/env bash
# O que voltou no banco restaurado e igual ao que estava no backup?
#
#   conferir-plataforma.sh "<URL DO BANCO RESTAURADO>" <plataforma.sql do backup>
#
# LOG PUBLICO: so tipo, nome e quantidade.
set -euo pipefail

aqui=$(dirname "$0")
voltou=$(mktemp)
trap 'rm -f "$voltou"' EXIT
bash "$aqui/gerar-plataforma.sh" "$1" > "$voltou"

for tipo in permissao gatilho rotina historico; do
  echo "$tipo: $(grep -c "^-- $tipo " "$2" || true) no backup, $(grep -c "^-- $tipo " "$voltou" || true) no banco restaurado"
done

ligadas=$(psql "$1" --no-psqlrc -Atc "select count(*) from cron.job where active")
if [ "$ligadas" != "0" ]; then
  echo "::error::$ligadas rotina(s) voltaram ligadas; deviam voltar pausadas."
  exit 1
fi

if ! diff -q "$2" "$voltou" > /dev/null; then
  echo "::error::Permissoes, gatilhos, rotinas ou historico nao voltaram iguais ao backup (< backup, > restaurado):"
  diff <(grep -E '^-- (permissao|gatilho|rotina|historico) ' "$2") \
       <(grep -E '^-- (permissao|gatilho|rotina|historico) ' "$voltou") | grep '^[<>]' || true
  exit 1
fi
echo "Tudo voltou igual ao backup, com as rotinas pausadas."
