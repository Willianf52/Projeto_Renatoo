#!/usr/bin/env bash
# Confere os arquivos baixados do cofre contra `storage.objects` do banco
# restaurado: cada arquivo que o banco conhece precisa estar na pasta, com o
# mesmo tamanho.
#
#   conferir-arquivos.sh "<URL DO BANCO RESTAURADO>" <pasta>
#
# LOG PUBLICO: so quantidades.
set -euo pipefail

url="$1"
pasta="$2"

esperado=0
faltam=0
diferem=0
while IFS='|' read -r tamanho caminho; do
  [ -n "$caminho" ] || continue
  esperado=$((esperado + 1))
  if [ ! -f "$pasta/$caminho" ]; then
    faltam=$((faltam + 1))
  elif [ "$(stat -c %s "$pasta/$caminho")" != "$tamanho" ]; then
    diferem=$((diferem + 1))
  fi
done < <(psql "$url" --no-psqlrc -v ON_ERROR_STOP=1 -At -F '|' -c \
  "select coalesce(metadata->>'size', '0'), bucket_id || '/' || name from storage.objects where name !~ '(^|/)\.emptyFolderPlaceholder$'")

echo "O banco restaurado aponta para $esperado arquivo(s): $faltam faltando, $diferem com tamanho diferente."
if [ "$faltam" -gt 0 ] || [ "$diferem" -gt 0 ]; then
  echo "::error::O backup dos arquivos nao bate com o banco restaurado."
  exit 1
fi
