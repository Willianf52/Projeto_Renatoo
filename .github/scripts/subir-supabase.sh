#!/usr/bin/env bash
# Sobe o Supabase local da CI com ate 3 tentativas.
#
# Por que (14/12/2026): de vez em quando o Docker da maquina do GitHub recusa
# ligar o container do banco ("failed to start docker container ... Error
# response from daemon") ou o registro de imagens responde "toomanyrequests".
# Nao e defeito do codigo: rodar de novo passa. Em 30 dias foram pelo menos 4
# falhas assim. Entre uma tentativa e outra o stack e derrubado, para a
# proxima comecar limpa.
#
# Uso: bash .github/scripts/subir-supabase.sh -x studio,realtime,...
set -uo pipefail

for tentativa in 1 2 3; do
  if pnpm exec supabase start "$@"; then
    exit 0
  fi
  echo "::warning::supabase start falhou (tentativa $tentativa de 3)."
  pnpm exec supabase stop --no-backup || true
  [ "$tentativa" -lt 3 ] && sleep $((tentativa * 15))
done

echo "::error::supabase start falhou 3 vezes seguidas."
exit 1
