# Backup e restauração do banco

P1-1 e P1-2 da auditoria de 11/09/2026. Decisões tomadas pelo dono do produto
em 13/09/2026. Este documento é a metade operacional que faltava em
`docs/lgpd-privacidade.md`: quanto se perde, em quanto tempo volta e quem
executa.

## A situação real, sem arredondar

- A organização do Supabase está no plano **Free**, e fica nele: **decisão de
  14/09/2026, o projeto não assina o Pro**. No Free, backup diário não é
  acessível pelo painel nem pela API — a documentação do Supabase manda
  projetos Free fazerem o próprio dump.
- Artifact do GitHub foi **recusado** como lugar de backup: o repositório é
  **público**, e artifact de repositório público pode ser baixado por qualquer
  conta do GitHub. O dump contém dado pessoal.
- **Decisão de 14/09/2026: o backup vai para um bucket privado no Cloudflare
  R2**, criptografado, uma vez por dia (`.github/workflows/backup-do-banco.yml`).
- O **ensaio** mensal (`ensaio-de-restauracao.yml`) baixa o backup mais recente
  do R2, restaura num banco descartável, mede o tempo e confere as contagens.

**Enquanto os secrets da seção "Configuração que falta" não existirem, os dois
workflows se pulam sozinhos e continua não existindo backup nenhum.**

| Medida | Valor (com os secrets configurados) | Por quê |
|---|---|---|
| **RPO** (quanto se perde) | **Até 24 horas** | Um backup por dia, às 06:00 de Brasília. |
| **Retenção** | 30 dias (regra de ciclo de vida do bucket) | Configurada no painel do Cloudflare, não no workflow — um bug no workflow não consegue apagar histórico. |
| **RTO** (em quanto tempo volta) | Medido a cada ensaio — ver o resumo do último run de *Ensaio de restauração* | Tempo de restaurar o dump num Postgres novo. Não inclui baixar o backup, criar projeto nem reapontar a aplicação (~30 min a mais). |
| **Quem executa** | Dono do projeto | Único com a senha do banco, a chave do backup e o acesso ao R2. |

### Custo

R2 no plano gratuito: 10 GB de armazenamento, 1 milhão de escritas e 10
milhões de leituras por mês, **sem cobrança de saída**. Um backup diário deste
banco fica na casa dos kB a poucos MB; com 30 dias de retenção, o uso fica
ordens de grandeza abaixo da cota.

O Cloudflare **pede um meio de pagamento para ativar o R2**, mesmo no gratuito.
Não há cobrança dentro da cota; a regra de retenção de 30 dias é o que garante
que o volume não cresça até ela.

### Saída de emergência (paga, e só em último caso)

A documentação do Supabase informa que projetos Free têm até 7 backups diários
guardados internamente, acessíveis só com upgrade para Pro (US$ 25/mês) — e
avisa que isso pode deixar de valer. Não faz parte do plano; fica registrado
só como o que existe tecnicamente se o R2 falhar junto com o banco.

## O backup diário (`.github/workflows/backup-do-banco.yml`)

1. `supabase db dump` de produção em três arquivos (roles, schema, dados) — o
   mesmo formato que o ensaio restaura. Mais o `plataforma.sql`, com o que é
   nosso e o dump não leva (ver "O que sobra para fazer à mão").
2. Junta `contagem-antes.txt` e `contagem.txt` (linhas por tabela, antes e depois
   do dump, para conferir uma restauração) e
   `manifesto.txt` (data, commit e última migration aplicada).
3. Empacota (`tar.gz`) e **criptografa com GPG simétrico, AES-256**, com a
   senha do secret `BACKUP_CHAVE`. O dump em claro é apagado do runner logo em
   seguida.
4. Envia para `banco/AAAA/MM/banco-AAAAMMDD-HHMMSS.tar.gz.gpg` no bucket e
   confere que o tamanho lá bate com o enviado.

Falha de backup agendado chega por e-mail do GitHub para o dono do repositório
(notificação padrão de workflow agendado que falha).

### Fotos, assinaturas e anexos (23/12/2026)

O dump do banco só leva a linha que aponta para o arquivo. Os arquivos do
Storage vão num job próprio do mesmo workflow, logo depois do banco
(`.github/scripts/cofre-de-arquivos.sh`, com `rclone`):

- `arquivos/atual/` no bucket do R2: cópia do que existe hoje. Só sobe o que é
  novo ou mudou.
- `arquivos/apagados/<data>/`: o que saiu do Storage ou foi trocado. Uma regra
  do Cloudflare apaga essa pasta depois de 30 dias, a mesma retenção do banco.
- O conteúdo é criptografado com a mesma `BACKUP_CHAVE`; o caminho (número da
  visita e código do arquivo) fica legível.
- **Trava:** se o Storage tiver menos da metade dos arquivos do backup, nada é
  alterado e o run falha. Se a limpeza foi de propósito, rodar o workflow à mão
  com `aceitar_queda`.

## Como restaurar um backup

Numa máquina com `aws` CLI, `gpg` e `psql`:

```bash
export AWS_ACCESS_KEY_ID=...        # token do R2 (leitura basta)
export AWS_SECRET_ACCESS_KEY=...
export AWS_DEFAULT_REGION=auto
export AWS_REQUEST_CHECKSUM_CALCULATION=when_required
export AWS_RESPONSE_CHECKSUM_VALIDATION=when_required
R2="https://<ACCOUNT_ID>.r2.cloudflarestorage.com"

# 1) Escolher o backup
aws s3 ls s3://<BUCKET>/banco/ --recursive --endpoint-url "$R2"
aws s3 cp s3://<BUCKET>/banco/2026/09/banco-....tar.gz.gpg . --endpoint-url "$R2"

# 2) Decriptar e abrir (pede a BACKUP_CHAVE)
gpg --decrypt banco-....tar.gz.gpg | tar -xzf -
cat backup/manifesto.txt

# 3) Restaurar num banco NOVO e vazio (projeto Supabase novo: connection string
#    do Session pooler dele). É o mesmo script do ensaio, com os mesmos ajustes;
#    ele se recusa a rodar num banco que já tem tabelas.
REPO=<pasta do repositório>
(cd backup && bash "$REPO/.github/scripts/restaurar-dump.sh" "<URL DO BANCO NOVO>")

# 4) Conferir contra as contagens gravadas no backup
bash "$REPO/.github/scripts/contar-linhas.sh" "<URL DO BANCO NOVO>" > restaurado.txt
bash "$REPO/.github/scripts/comparar-contagens.sh" \
  backup/contagem-antes.txt backup/contagem.txt restaurado.txt
```

Os arquivos, num projeto novo com o banco **já restaurado** (os buckets vêm no
dump). As chaves do Storage novo saem em *Storage → S3 → Access keys*:

```bash
export BACKUP_CHAVE=... R2_ACCOUNT_ID=... R2_ACCESS_KEY_ID=... R2_SECRET_ACCESS_KEY=...
export COFRE_BASE=r2:<BUCKET>/arquivos
export STORAGE_ENDPOINT=https://<REF DO PROJETO NOVO>.storage.supabase.co/storage/v1/s3
export STORAGE_REGION=sa-east-1 STORAGE_ACCESS_KEY_ID=... STORAGE_SECRET_ACCESS_KEY=...
bash "$REPO/.github/scripts/cofre-de-arquivos.sh" devolver
```

Depois: a lista da seção "O que sobra para fazer à mão", abaixo.

## O ensaio (`.github/workflows/ensaio-de-restauracao.yml`)

Roda **no dia 1 de cada mês**, sob demanda (*Actions → Ensaio de restauração →
Run workflow*) e em **todo PR que altera `supabase/migrations/`**.

**Agendado ou sob demanda: restaura o backup guardado.** É o caminho de um
desastre de verdade, e não encosta em produção.

1. Baixa o backup mais recente do R2, decripta com `BACKUP_CHAVE` e confere que
   os arquivos estão lá e não vazios.
2. Sobe um Supabase **vazio** dentro do runner e restaura, **cronometrado**.
3. Confere cada tabela dos nossos esquemas e `auth.users` contra as contagens gravadas
   dentro do próprio backup. Tabela ausente reprova.
4. Gera o `plataforma.sql` de novo, a partir do banco restaurado: tem de sair
   idêntico ao do backup, com as rotinas pausadas.
5. Baixa e decripta as fotos e assinaturas e confere uma a uma contra o banco
   restaurado: arquivo faltando ou com outro tamanho reprova.

**Em PR de migration: restaura um dump tirado na hora.**

1. Conta as linhas em produção, tira o dump e conta de novo (produção segue
   recebendo escrita durante o dump).
2. Restaura e confere do mesmo jeito: cada tabela precisa ficar entre a contagem
   de antes e a de depois.
3. Aplica, por cima da cópia, as migrations do PR que ainda não estão no
   histórico de produção. É o P1-1: a migration roda contra dado real antes de
   rodar contra a operação.

O dump do ensaio **nunca** sai do runner, e o log não mostra dado: o repositório é
público. Erros do `psql` saem só com o código (`VERBOSITY=sqlstate`), porque a
mensagem padrão carrega valor de linha.

### O que sobra para fazer à mão

O `restaurar-dump.sh` recoloca também o que o dump do Supabase deixa de fora:
permissões do Storage, gatilhos em `auth.users`, rotinas agendadas e histórico
de migrations (`plataforma.sql`, gerado por `.github/scripts/gerar-plataforma.sh`).
Num projeto novo ainda falta, **nesta ordem**:

1. **Login e e-mail**, no painel do Supabase (*Authentication*): Site URL e
   Redirect URLs, SMTP, modelos de e-mail, regras de senha e o que mais estiver
   em `supabase/config.toml`, seção `[auth]`.
2. **Chaves novas** nos lugares que apontam para o projeto: env vars da Vercel,
   env vars do app de campo (e uma atualização OTA), secrets do GitHub.
3. **Segredos do Vault**, que não entram em backup. São dois: a migration `0053`
   mostra o comando.
   - `webhook_user_updated_url`: o endereço do portal com
     `/api/webhooks/user-updated` no fim.
   - `webhook_user_updated_secret`: o mesmo valor de `SUPABASE_WEBHOOK_SECRET`
     na Vercel.
4. **Fotos e assinaturas**: o `devolver` da seção acima.
5. **Entrar no portal**, abrir um checklist com foto e enviar um pelo app.
6. **Ligar as rotinas**, por último. Elas voltam pausadas, porque mandam e-mail
   e aviso no celular:

   ```sql
   select cron.alter_job(jobid, active := true) from cron.job;
   ```

## Configuração que falta (uma vez)

Sem estes secrets, os dois workflows rodam e **se pulam sozinhos**, com um
aviso. Todos em *GitHub → Settings → Secrets and variables → Actions → New
repository secret*.

### 1. Banco de produção — `PRODUCAO_DB_URL`

1. No painel do Supabase: *Connect* → **Session pooler** → copiar a connection
   string. **Não** a conexão direta: o runner do GitHub não tem IPv6, e o host
   direto do Supabase só responde em IPv6.
2. Trocar `[YOUR-PASSWORD]` pela senha do banco (*Project Settings → Database*;
   se ninguém souber, resetar ali — a aplicação não usa essa senha, usa as
   chaves de API).
3. Salvar como **`PRODUCAO_DB_URL`**.

### 2. Bucket no Cloudflare R2

1. No painel do Cloudflare: *R2 Object Storage* → ativar (pede meio de
   pagamento; ver "Custo" acima) → *Create bucket*. Nome sugerido:
   `upservicos-backup`. Localização: automática. **Não** ligar acesso público.
2. No bucket: *Settings* → *Object lifecycle rules* → *Add rule* → prefixo
   `banco/`, **apagar objetos após 30 dias**.
3. *R2* → *Manage API tokens* → *Create API token*: permissão **Object Read &
   Write**, **só este bucket**. Anotar o *Access Key ID* e o *Secret Access
   Key* (aparecem uma vez só).
4. O *Account ID* aparece na página inicial do R2 (e no próprio endpoint
   `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`).
5. Salvar os secrets: **`R2_ACCOUNT_ID`**, **`R2_BUCKET`**,
   **`R2_ACCESS_KEY_ID`** e **`R2_SECRET_ACCESS_KEY`**.

### 3. Chave de criptografia — `BACKUP_CHAVE`

1. Gerar uma senha longa e aleatória (ex.: `openssl rand -base64 48`, ou o
   gerador do gerenciador de senhas).
2. Salvar como **`BACKUP_CHAVE`**.
3. **Guardar a mesma senha fora do GitHub** (gerenciador de senhas). Secret do
   GitHub não pode ser lido de volta: se ele for apagado e a senha não estiver
   em outro lugar, **todos os backups ficam ilegíveis para sempre**.

### 4. Fotos e assinaturas — `STORAGE_ACCESS_KEY_ID` e `STORAGE_SECRET_ACCESS_KEY`

1. No painel do Supabase: *Storage → S3 → Access keys → New access key*. Nome
   sugerido: `backup-github`. A chave alcança só o Storage, não o banco nem as
   contas, e pode ser apagada ali a qualquer momento.
2. Salvar os dois valores como secrets do GitHub, com os nomes acima (o segundo
   aparece uma vez só).
3. No Cloudflare, no bucket: *Settings → Object lifecycle rules → Add rule*,
   prefixo `arquivos/apagados/`, apagar após 30 dias. Conferir ali que a regra
   antiga tem o prefixo `banco/`: sem prefixo, ela apagaria as fotos também.

### 5. Primeira execução

1. *Actions → Backup do banco → Run workflow* e conferir no resumo o objeto
   criado no R2.
2. *Actions → Ensaio de restauração → Run workflow* e conferir que o passo
   "Backup mais recente do R2" e "Contagens batem?" passaram.

O secret dá acesso de leitura **e escrita** ao banco inteiro. Em repositório
público ele continua protegido (secret não aparece em log nem vai para PR de
fork), mas quem tem permissão de escrita no repositório consegue usá-lo num
workflow. Hoje isso é só o dono do projeto.

## P1-1: por que não há projeto de staging

Um segundo projeto Free custaria US$ 0, mas ocupa a última vaga de projeto
ativo da organização e pausa sozinho após 7 dias sem uso. A decisão foi **não
criar agora**. O objetivo do item — testar migration contra dado real antes de
produção — ficou coberto pelo ensaio em PR, sem projeto novo e sem copiar
dado pessoal para fora do runner.

Continua sem existir um ambiente de staging **para a aplicação** (uma URL onde
testar o painel contra dado de verdade). Se isso for necessário, a decisão de
criar o projeto volta à mesa.
