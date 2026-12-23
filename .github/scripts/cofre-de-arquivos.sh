#!/usr/bin/env bash
# Backup dos ARQUIVOS do Storage (fotos e assinaturas dos checklists, anexos,
# logotipos). O dump do banco so leva a linha que aponta para o arquivo.
#
#   cofre-de-arquivos.sh guardar            Storage -> cofre
#   cofre-de-arquivos.sh baixar <pasta>     cofre -> pasta, ja decriptado
#   cofre-de-arquivos.sh devolver           cofre -> Storage de um projeto novo
#
# O cofre fica em `arquivos/` no bucket do R2:
#   arquivos/atual/<bucket>/<caminho>.bin            o que existe hoje
#   arquivos/apagados/<data>/<bucket>/<caminho>.bin  o que saiu ou foi trocado
#
# Conteudo criptografado (rclone crypt) com a mesma BACKUP_CHAVE do banco. O
# caminho fica legivel, e so tem numero de visita e codigo: sem isso, a regra
# do Cloudflare que apaga `arquivos/apagados/` depois de 30 dias nao teria
# prefixo para mirar.
#
# LOG PUBLICO: so quantidade e tamanho. O log do rclone traz nome de arquivo e
# nunca e impresso; `rclone obscure` e reversivel, entao a senha obscurecida
# tambem nao sai daqui (nada de GITHUB_ENV).
set -euo pipefail

acao="${1:-}"

: "${BACKUP_CHAVE:?BACKUP_CHAVE ausente}"
: "${COFRE_BASE:?COFRE_BASE ausente (ex.: r2:nome-do-bucket/arquivos)}"

export RCLONE_CONFIG=/dev/null
export RCLONE_CONFIG_COFRE_TYPE=crypt
export RCLONE_CONFIG_COFRE_REMOTE="$COFRE_BASE"
export RCLONE_CONFIG_COFRE_FILENAME_ENCRYPTION=off
export RCLONE_CONFIG_COFRE_DIRECTORY_NAME_ENCRYPTION=false
RCLONE_CONFIG_COFRE_PASSWORD=$(rclone obscure - <<< "$BACKUP_CHAVE")
export RCLONE_CONFIG_COFRE_PASSWORD

if [ -n "${R2_ACCOUNT_ID:-}" ]; then
  export RCLONE_CONFIG_R2_TYPE=s3
  export RCLONE_CONFIG_R2_PROVIDER=Cloudflare
  export RCLONE_CONFIG_R2_ENDPOINT="https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com"
  export RCLONE_CONFIG_R2_REGION=auto
  export RCLONE_CONFIG_R2_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID"
  export RCLONE_CONFIG_R2_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY"
  # O token do R2 so mexe em objeto deste bucket: nao pode criar nem listar buckets.
  export RCLONE_CONFIG_R2_NO_CHECK_BUCKET=true
fi

if [ -n "${STORAGE_ENDPOINT:-}" ]; then
  export RCLONE_CONFIG_STORAGE_TYPE=s3
  export RCLONE_CONFIG_STORAGE_PROVIDER=Other
  export RCLONE_CONFIG_STORAGE_ENDPOINT="$STORAGE_ENDPOINT"
  export RCLONE_CONFIG_STORAGE_REGION="${STORAGE_REGION:?STORAGE_REGION ausente}"
  export RCLONE_CONFIG_STORAGE_ACCESS_KEY_ID="${STORAGE_ACCESS_KEY_ID:?STORAGE_ACCESS_KEY_ID ausente}"
  export RCLONE_CONFIG_STORAGE_SECRET_ACCESS_KEY="${STORAGE_SECRET_ACCESS_KEY:?STORAGE_SECRET_ACCESS_KEY ausente}"
  export RCLONE_CONFIG_STORAGE_FORCE_PATH_STYLE=true
  export RCLONE_CONFIG_STORAGE_LIST_VERSION=2
  export RCLONE_CONFIG_STORAGE_NO_CHECK_BUCKET=true
fi

registro=$(mktemp)
trap 'rm -f "$registro"' EXIT

# Roda o rclone sem deixar nome de arquivo escapar: em erro, so o codigo.
rodar() {
  if ! rclone "$@" --log-file "$registro" --log-level NOTICE; then
    echo "::error::rclone $1 falhou."
    grep -oE 'status code: [0-9]+|StatusCode: [0-9]+|(Access|Signature|NoSuch|Invalid)[A-Za-z]+' "$registro" | sort | uniq -c || true
    exit 1
  fi
}

# `.emptyFolderPlaceholder` e do painel do Supabase, nao e arquivo de ninguem.
filtro=(--exclude '.emptyFolderPlaceholder')

contar() {
  local lista
  lista=$(mktemp)
  # Pasta que ainda nao existe (primeira vez) conta como zero, codigo 3.
  local codigo=0
  rclone lsf "$1" --recursive --files-only "${filtro[@]}" --log-file "$registro" > "$lista" || codigo=$?
  if [ "$codigo" -ne 0 ] && [ "$codigo" -ne 3 ]; then
    rm -f "$lista"
    return "$codigo"
  fi
  wc -l < "$lista" | tr -d ' '
  rm -f "$lista"
}

case "$acao" in
  guardar)
    if ! no_storage=$(contar storage:); then
      echo "::error::Nao deu para listar o Storage. Nada foi alterado no backup."
      exit 1
    fi
    if ! no_cofre=$(contar cofre:atual); then
      echo "::error::Nao deu para listar o backup. Nada foi alterado."
      exit 1
    fi
    echo "Antes: $no_storage arquivo(s) no Storage, $no_cofre no backup."

    # Trava: um Storage que encolheu pela metade de um dia para o outro parece
    # mais acidente do que limpeza. Sem ela, o backup acompanharia o acidente e
    # os arquivos sumiriam de vez em 30 dias.
    if [ "$no_cofre" -gt 20 ] && [ "$((no_storage * 2))" -lt "$no_cofre" ] && [ "${ACEITAR_QUEDA:-}" != "sim" ]; then
      echo "::error::O Storage tem menos da metade dos arquivos do backup. Nada foi alterado: confira antes. Se a limpeza foi de proposito, rode o workflow com \"aceitar_queda\"."
      exit 1
    fi

    # So o que e novo ou mudou. O que saiu do Storage vai para `apagados/`.
    # `--update --use-server-modtime`: compara com a data do envio, sem uma
    # consulta por arquivo.
    rodar sync storage: cofre:atual "${filtro[@]}" \
      --backup-dir "cofre:apagados/$(date -u +%Y-%m-%d)" \
      --update --use-server-modtime --transfers 8

    depois=$(contar cofre:atual)
    echo "Depois: $depois arquivo(s) no backup."
    # Arquivo pode chegar durante a copia; faltar, nao.
    if [ "$depois" -lt "$no_storage" ]; then
      echo "::error::O backup ficou com menos arquivos do que o Storage tinha."
      exit 1
    fi
    if [ -n "${GITHUB_OUTPUT:-}" ]; then echo "arquivos=$depois" >> "$GITHUB_OUTPUT"; fi
    ;;
  baixar)
    pasta="${2:?Diga a pasta de destino}"
    mkdir -p "$pasta"
    rodar copy cofre:atual "$pasta" --transfers 8
    echo "$(find "$pasta" -type f | wc -l | tr -d ' ') arquivo(s) baixado(s) e decriptado(s)."
    ;;
  devolver)
    # Para um projeto NOVO, com o banco ja restaurado (os buckets vem no dump).
    rodar copy cofre:atual storage: --transfers 8
    echo "$(contar storage:) arquivo(s) no Storage de destino."
    ;;
  *)
    echo "uso: $0 guardar | baixar <pasta> | devolver" >&2
    exit 2
    ;;
esac
