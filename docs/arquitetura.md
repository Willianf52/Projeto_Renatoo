# Arquitetura

Como o sistema é montado de ponta a ponta — painel web, app de campo, banco e
a operação em volta deles — e o padrão a seguir ao mexer em cada parte. Não é
aspiracional: reflete o que está em produção. O que ainda falta está em
"Limites conhecidos", no fim, com data.

Última conferência contra o código: **25/09/2026** (`main` em `4f2ec37`,
migrations até a 0059).

## Visão geral

```
                 ┌────────────────────────────┐
  navegador ───▶ │ Painel web (apps/web)      │── Resend (e-mail de aviso)
                 │ Next.js 16 · Vercel gru1   │── ViaCEP (via /api/cep)
                 └─────────────┬──────────────┘
                               │ sessão do usuário / service_role (só servidor)
  sistema de origem ──POST────▶│ /api/importar/coletas (segredo compartilhado)
                               ▼
                 ┌────────────────────────────┐
                 │ Supabase · sa-east-1       │  Postgres 17 + RLS
                 │ Auth · Storage · pg_cron   │  pg_net + Vault (webhooks)
                 └─────────────▲──────────────┘
                               │ token da sessão do inspetor (nunca service_role)
                 ┌─────────────┴──────────────┐
  inspetor ────▶ │ App de campo (apps/mobile) │  fila offline em SQLite
                 │ Expo 57 · Android · EAS    │  sessão no Keystore
                 └────────────────────────────┘

  Sentry: painel (javascript-nextjs) e app (app-inspetores)
  GitHub Actions: CI, backup diário para o R2, ensaio mensal de restauração
```

Três peças de código, um banco só. **Quem autoriza é o banco**, não o cliente:
painel e app são duas interfaces sobre as mesmas policies de RLS.

## Monorepo

`pnpm` workspaces, sem Turborepo nem Nx — o `package.json` da raiz só repassa
comandos por `--filter`.

| Pacote | O que é | Roda onde |
|---|---|---|
| `apps/web` | Painel administrativo e relatórios, mais as rotas de API | Vercel |
| `apps/mobile` | App dos inspetores (ronda, checklist, assinatura) | Android, via EAS |
| `packages/shared` (`@projeto-renatoo/shared`) | Tipos do banco, cargos, contrato do formulário de campo (zod), factory do cliente Supabase, tema | importado pelos dois |

**`packages/shared` é a fronteira anti-drift.** Uma regra de campo que vale
para os dois clientes (validação de leitura, lista de cargos, forma do
checklist) entra lá, e não no app que a pediu primeiro. Um valor divergente
entre web e mobile não dá erro de compilação: dá tela vazia de um lado e dado
de mais do outro. O pacote não carrega dependência nativa de React Native — o
armazenamento da sessão entra por parâmetro (`ArmazenamentoDeSessao`).

Cada workspace tem seu `tsconfig` e roda seu próprio `tsc --noEmit` na CI: o do
Expo não inclui `dom`, então um `window` indevido no app falha lá em vez de
passar herdando a config do painel.

## Autorização mora no banco

O RLS é a autorização. O TypeScript só decide o que **mostrar**
(`lib/permissoes.ts` chama as funções do banco por RPC para desabilitar um
botão); quem **permite** é a policy.

- **Funções de autorização no schema `autorizacao`** (0050): `usuario_ativo`,
  `nivel_acesso_atual`, `e_inspetor`, `e_cliente`, `pode_ver_*`,
  `pode_administrar_*`. O PostgREST não expõe esse schema, então elas não são
  chamáveis por `/rest/v1/rpc`. As policies as guardam por OID.
- **Rotinas internas no schema `manutencao`**: expurgo por retenção, validação
  da leitura de campo e o aviso de troca de senha.
- **Grants explícitos por papel** (0038, 0039): o schema é auto-suficiente,
  sem depender do default ACL da plataforma. `anon` não escreve nada;
  `authenticated` só tem o grant que a policy precisa.
- **Conta nova nasce inativa** (0008, 0019), e conta inativa é bloqueio de
  banco, não de tela: `e_inspetor()` é `usuario_ativo() AND nivel = 'INSPETOR'`.
- **Escopo de cliente** (0014): usuário `CLIENTE` só enxerga o grupo de sites
  ao qual está vinculado.
- **Toda mudança sensível deixa trilha** em `auditoria` (0034), gravada por
  trigger `security definer`, não pela aplicação.

### Os quatro caminhos de escrita

| Caminho | Quem usa | Credencial | Exemplo |
|---|---|---|---|
| Server Action com a sessão | painel | cookie do usuário, sob RLS | cadastros, perguntas do checklist |
| `service_role` no servidor | painel | `lib/supabase/admin.ts`, `server-only` | criar conta, `/api/importar/coletas`, `/api/health` |
| INSERT direto pelo token do inspetor | app | JWT do inspetor, sob RLS | `visitas`, `leituras` (0036, 0054) |
| RPC `security invoker` com contrato | app | JWT do inspetor ou do gestor | `registrar_checklist` (0042, 0059) |

A `service_role` nunca entra em cliente: nem no bundle do navegador (o
`import "server-only"` quebra o build) nem no APK, de onde seria extraível.
Nenhum arquivo `"use client"` importa `@/lib/supabase/server` ou
`@/lib/supabase/admin` — conferido por grep em 25/09.

O inspetor tem **só INSERT** em `visitas`/`leituras`: sem grant de UPDATE nem
de DELETE, o que recusa por permissão antes mesmo do RLS. Leitura enviada não
se edita pelo app, por decisão de produto.

Para escrever policy nova, ver a skill `supabase-rls-security` e os pgTAP em
`supabase/tests/database/`.

## Fluxos que atravessam o sistema

### Ronda de campo, offline por padrão

1. Cada leitura grava a visita e a leitura em **SQLite**
   (`apps/mobile/src/campo/fila.ts`) — sobrevive ao app morto pelo sistema no
   meio da ronda. Migração do schema local por `PRAGMA user_version`, nunca
   trocando de arquivo. A leitura do QR é pela câmera (`TelaDeLeitura`,
   `expo-camera`, com lanterna e "Digitar identificador") e entra na fila por
   `registrarLeitura` (`campo/ronda.ts`). Cada leitura guarda também latitude,
   longitude e precisão do aparelho (0088), sem bloquear a leitura quando a
   permissão de localização é negada.
2. `numero_coleta` é um **UUID cunhado no aparelho** na primeira leitura
   (0047), chave de idempotência junto com `site_id`.
3. Com rede, `sincronizacao.ts` drena a fila **do inspetor logado** (o RLS
   exige `funcionario_id = auth.uid()`). O reenvio é `INSERT ... ON CONFLICT DO
   NOTHING` (`ignoreDuplicates`) seguido de `select` para recuperar o id — não
   `upsert`, porque o ramo de UPDATE exigiria uma policy que não existe.
   **Uma drenagem por vez** por inspetor: a promessa em voo é memoizada, e um
   segundo toque em "Sincronizar" recebe o resultado do primeiro em vez de
   rodar outra drenagem sobre a mesma fila (#123). Falha de sessão vencida
   (`PGRST301`/`PGRST303`) e de rede chega à tela como instrução ("saia e entre
   de novo", "tente com sinal"); a fila e o Sentry guardam o texto cru.
4. Dois relógios: `data_hora` é o do aparelho no scan; `criado_em` é o do
   Postgres na chegada. A diferença denuncia aparelho com hora errada.
5. O trigger `manutencao.validar_leitura_de_campo` (0054) confere a leitura no
   banco antes de aceitá-la.

### Checklist com foto e assinatura

**Quem fecha a visita:** o INSPETOR, na própria visita, e o GESTOR, em
qualquer visita que enxerga (0059). A regra mora numa função só,
`autorizacao.pode_finalizar_visita`, usada pelas quatro policies de escrita
(checklist, respostas, fotos e o upload no bucket); no app, a mesma lista está
em `CARGOS_QUE_FINALIZAM_VISITA` (`packages/shared`). O checklist grava
**quem enviou** em `enviado_por`, preenchido por trigger com o usuário da
sessão — o cliente não escolhe o autor —, e o detalhe do Histórico mostra
"Enviado por" ao lado do Responsável.

A mídia sobe **antes** das linhas para o bucket privado `checklists`, porque
`assinatura_path` é `not null`. As três tabelas (checklist, fotos, respostas)
entram numa chamada só, pelo RPC `registrar_checklist`. Arquivo órfão no bucket
quando o insert falha é aceito: é lixo, não dado errado. O painel lê a mídia
por URL assinada.

Resiliência do lado do app (#123):

- **Reenvio não sobe de novo o que já chegou.** A tela guarda, por origem
  local (uri da foto, traço da assinatura), o caminho já gravado no bucket; um
  novo toque em "Finalizar" depois de uma falha só sobe o que faltou.
- **`23505` é sucesso.** Desde a 0114 a guarda do reenvio é a unique de
  `assinatura_path`: o app reaproveita o mesmo caminho da assinatura em toda
  tentativa do mesmo formulário, então o segundo envio colide e significa que o
  primeiro chegou e a resposta se perdeu. O app conclui em vez de prender o
  inspetor num aviso de erro. (Até a 0114 era a unique de `visita_id`, que
  também impedia mais de um checklist por inspeção.)
- **Rascunho no aparelho** (`campo/rascunho.ts`, tabela
  `rascunhos_de_checklist`, schema local v3): motivo, respostas e fotos são
  gravados meio segundo depois de cada mudança e voltam se o app morrer no
  meio. As fotos são **copiadas** do cache da câmera para `Paths.document`,
  que o sistema não limpa. Recorte por `funcionario_id`, como a fila. A
  **assinatura não é restaurada**, de propósito: ela é o aceite sobre o que
  estava na tela no momento em que foi colhida. O rascunho é apagado quando o
  checklist chega ao banco.

### Vários checklists por inspeção (0114)

Dentro de uma inspeção o inspetor responde quantos checklists quiser, e a
inspeção só termina no "Finalizar inspeção" (ou "Converter para Visita",
"Encerrar ronda"). `visitas.finalizada_em` marca o fim: o Término gravado pelo
app finaliza; o Término que o envio de checklist grava (0096) não. Inspeção
esquecida aberta fecha sozinha à meia-noite (job `fechar-inspecoes-esquecidas`,
03:05 UTC), com o Término na hora do último checklist. A tela "Inspeção em
andamento" do "Ver sites" (`campo/inspecoes-em-andamento.ts`) mostra o que o
toque retoma: rascunho com conteúdo ou visita de hoje sem Término.

### Peso, pergunta condicional e ordem aleatória (0108)

- **Peso** (1 a 10, padrão 1) em cada pergunta: a nota é a média ponderada dos
  Conforme. A mesma conta está no banco (`historico_de_checklist`, inclusive o
  filtro de nota) e no `notaDoChecklist` do `shared`; peso 1 em todas dá a nota
  de antes.
- **Condicional**: a pergunta aparece só quando a pergunta base recebe a
  resposta escolhida. Um nível só, no mesmo modelo, garantido pelo gatilho
  `validar_pergunta_condicional`. Escondida, não é cobrada nem enviada (o banco
  nunca exigiu resposta, 0099).
- **Ordem aleatória** (Ordenação das perguntas "Randômica"): o app embaralha
  dentro de cada grupo de perguntas, fixo por inspeção e dia, com a condicional
  logo depois da base. A numeração na tela é a posição (1, 2, 3...), não a
  ordem do cadastro.

As regras de tela moram em `packages/shared/src/campo/condicionais.ts`.

### PDF do checklist no celular

O PDF é o mesmo do Histórico e do aviso por e-mail (`lib/pdf-do-checklist.ts`,
montado no servidor). O app pede o link em
`POST /api/app/checklists/[id]/link-do-pdf` com o próprio token: o portal
confere pelo RLS que a pessoa enxerga o checklist e devolve um link assinado
(HMAC derivado da service_role, 5 minutos, um checklist só) para
`GET /api/app/pdf/[token]`, que o navegador do celular abre sem login. O
botão "Baixar PDF" aparece depois do envio e em "Checklists respondidos".

### Notificações e push (0103, 0110)

A caixa de avisos de cada pessoa é `notificacoes`: só funções do banco criam
(`manutencao.notificar`, com `chave` contra aviso repetido), cada um lê e marca
como lidas só as próprias, e um expurgo diário apaga as lidas há mais de 90
dias e qualquer uma com mais de 180. O portal mostra no sino; o app, na caixa
"Avisos".

Cada aviso novo vira também notificação no celular: o app (APK 1.3.0, com
`expo-notifications` e o Firebase) registra o endereço de push do aparelho em
`dispositivos_push` por `registrar_dispositivo_push`, e um gatilho em
`notificacoes` manda a mensagem ao serviço de push do Expo pelo `pg_net`,
assíncrono. O endereço é do aparelho: outra pessoa que entra no mesmo celular
passa a ser a dona dele, e sair do app apaga o registro.

### Veículos, km e manutenção (0104, 0109)

Cadastro de veículo (modelo, placa, cor, empresa) com histórico de km e de
manutenção. `km_atual` só muda pelo banco: o maior km já registrado.
`registrado_por` é sempre quem está logado. A revisão é a cada 10.000 km, com
aviso aos 9.000 para GESTOR, SUPERVISOR e OPERADOR ativos, pela caixa de
notificações. O app pede o km a cada abertura, para todos, com a frota inteira
na lista. Manutenção de veículo é só dos cargos da UP (não CLIENTE).

### Metas de visita (0105 a 0107)

Meta por pessoa, lugar e período: diário, semanal (segunda a domingo),
quinzenal (15 dias corridos a partir de `inicia_em`) ou mensal. Conta as
visitas da pessoa no lugar dentro do período (`progresso_das_metas`, security
invoker). Meta que ainda não começou fica fora do progresso e do aviso. Quem
está abaixo recebe aviso perto do fim do período (pg_cron). Não confundir com
`metas_visitas` (0004), que é por site e mês, para o relatório de Visitas de
Supervisão.

### Máquinas, acessórios e clientes atendidos (0111, 0113)

Máquinas são de um site, com histórico de manutenção preventiva, autônoma e
corretiva; todos os cargos registram manutenção, inclusive o CLIENTE no seu
escopo (`autorizacao.pode_ver_site`). Acessórios e produtos são uma lista por
site. "Clientes atendidos" liga a pessoa aos grupos de sites que ela atende:
é cadastro e consulta, não muda o que ela enxerga (o escopo do CLIENTE segue
em `grupos_sites_clientes`, 0014).

### Foto do usuário (0112)

Bucket privado `fotos-de-usuario` (`<id>/foto`), registro em
`fotos_de_usuario`. Vê e troca a própria pessoa e o GESTOR. A foto sobe do
navegador direto para o bucket (Server Action aceita só 1 MB) e a tela mostra
por link assinado de uma hora, também na prévia logo depois do envio. A CSP
`img-src` inclui a origem do Supabase.

### Uso do Portal (0117, 0118)

Cadastros > Uso do Portal: a soma de `eventos_de_uso` (logins e telas abertas
no portal; o app de campo não grava telemetria). Duas funções no banco,
`relatorio_uso_do_portal` (por pessoa: logins, telas, dias com acesso, último
acesso) e `relatorio_telas_do_portal` (aberturas e pessoas por rota), ambas
`security invoker`, com período em dias de Brasília de até 366. A tela traduz a
rota no nome do menu (`nomeDaTela`).

**Só para quem acompanha o uso**, a pedido do dono (27/11/2026): a lista
`manutencao.quem_acompanha_o_uso` (hoje só ele), preenchida por SQL no painel
e nunca por migration, porque o repositório é público. A 0118 trocou a policy
"gestão lê os eventos de uso" por "quem acompanha o uso lê tudo", então GESTOR
fora da lista lê só o próprio uso, como qualquer outro. No portal,
`pode_ver_uso_do_portal()` decide o item do menu e dos atalhos
(`somenteQuemAcompanhaOUso`, `AcessosDoMenu`) e o portão
`SomenteQuemAcompanhaOUso` no `layout.tsx`. Incluir alguém:
`insert into manutencao.quem_acompanha_o_uso (perfil_id) values ('<uuid>')`.

### Alterar E-mails em Massa (Site / Planta)

Igual ao do sistema antigo (25/11/2026): `site-planta/emails-em-massa`. Escolhe
grupos de sites (que trazem todos os seus locais) e locais avulsos, e os
e-mails **substituem** a lista marcada de cada local: "Checklists"
(`emails_checklist`, 0082) e/ou "Eventos (ocorrências)" (`emails_eventos`,
0065). O FieldLab do antigo não existe aqui. Grava com o cliente da sessão: o
RLS e o grant por coluna de `sites` decidem, e zero linhas alteradas vira aviso
de permissão. A trava do aviso de inspeção (`aviso_de_inspecao.somente_para`)
continua valendo sobre os e-mails do site. Regras em `regras.ts`, testadas.

O "Forçar atualização de vínculos" do antigo (Usuários) ficou de fora de
propósito: lá ele liga usuários a outras contas de empresa (sistema
multiempresa), o que não existe no novo.

### Importação do sistema de origem

`POST /api/importar/coletas`, autenticado por `x-importacao-secret` comparado
em tempo constante. Escreve com `service_role` e registra **toda tentativa**
em `importacoes` (0033), inclusive as recusadas. O cron diário da Vercel
(`/api/cron/verificar-importacoes`) alertava quando a integração
ficava em silêncio; o agendamento saiu do `vercel.json` em 16/12/2026 (a
integração nunca foi usada e o alerta chegava todo dia sem motivo). Contrato completo em `docs/importacao-de-coletas.md`.

### Aviso de troca de senha

Trigger `manutencao.avisar_troca_de_senha` em `auth.users` → `pg_net`, com URL
e segredo lidos do **Vault** → `POST /api/webhooks/user-updated` → e-mail pela
Resend. Os destinatários são `array[new.email, old.email]` sem repetição: numa
troca de e-mail e senha no mesmo `UPDATE`, o dono antigo também é avisado
(0053). O corpo não carrega hash nem credencial. Sem Vault ou `pg_net`, o
trigger avisa e **não falha** a troca de senha.

### Relatórios

Agregação **no banco**, por funções `relatorio_*` (0049, 0055–0057), e não em
TypeScript: o painel recebe as linhas já somadas, em vez de baixar a operação
inteira para agrupar em memória. A regra de negócio de cada relatório mora
junto do SQL e tem pgTAP próprio.

## Painel web (`apps/web`)

### Feature-first via colocation de rota

O App Router já é um índice de features: cada pasta sob
`apps/web/src/app/dashboard/<área>/<feature>/` contém tudo que aquela feature
precisa, junto da rota — em vez de espalhado por um `src/features/` paralelo.
É o padrão "Split project files by feature or route" da documentação do Next
(`node_modules/next/dist/docs/01-app/01-getting-started/02-project-structure.md`).

| Área | Features |
|---|---|
| `cadastros/` | `usuarios`, `grupo-de-usuarios`, `grupo-de-sites` (com `importar/`), `site-planta`, `qr-code`, `trocar-senha` |
| `checklistlab/` | `perguntas`, `historico-de-checklist` |
| `inspecoes/` | `coletas-importadas` e `relatorios/*` (6 relatórios) |
| `eventos/relatorios/` | 7 relatórios, 2 deles ainda sem a migration da não conformidade |

A forma de uma feature de cadastro:

```
dashboard/cadastros/usuarios/
  page.tsx                 # Server Component — monta a tela, chama queries.ts
  actions.ts               # "use server" — toda mutação passa por aqui
  queries.ts               # leitura, roda no server (createClient() lê cookies)
  UsuarioForm.tsx          # "use client" só aqui — precisa de useState/eventos
  constantes.ts
  actions.test.ts
  queries.test.ts
  novo/page.tsx
  [id]/editar/page.tsx
  export/{excel,pdf}/      # route handlers de exportação
```

**Ao adicionar uma feature nova, comece copiando a forma de uma dessas — não
um `src/features/` novo.** Os detalhes de formulário, filtro e exportação estão
na skill `nextjs-architecture-patterns`.

### Onde vive código compartilhado

| Pasta | Conteúdo | Exemplos |
|---|---|---|
| `apps/web/src/components/` | UI genérica, sem saber de domínio | `Button`, `Toast`, `FormField`, `Spinner`, `HeroPanel` |
| `apps/web/src/components/dashboard/` | UI compartilhada *entre* features do painel | `DataTable`, `Filter*Picker`, `GraficoDePizza`, `DashboardSidebar` |
| `apps/web/src/lib/` | Lógica de negócio e infra, sem JSX | `supabase/`, `permissoes.ts`, `limite-compartilhado.ts`, `relatorios.ts`, `id-na-url.ts`, `csv.ts` |
| `packages/shared/` | O que o app de campo também usa | cargos, esquemas de campo, tipos do banco |

Regra prática: se um componente aparece em mais de uma feature, sobe para
`components/dashboard/`. Se nasceu numa feature e só ela usa, fica na pasta da
feature. Se o app de campo também precisa, vai para `packages/shared`.

### Server Components, Client Components e Server Actions

- **Padrão é Server Component.** `"use client"` só entra quando o arquivo usa
  `useState`/`useEffect`/`useRef` ou responde a evento de navegador — são 31
  arquivos client hoje.
- **Mutação sempre por Server Action** em `actions.ts` com `"use server"` no
  topo — nunca `fetch` direto do client para o Supabase em escrita. A única
  escrita que sai do navegador é a telemetria de uso (abaixo), por desenho.
- **`cacheComponents: true`** no `next.config.ts`. As páginas de impressão
  declaram `instant = false`.
- **`proxy.ts`** (o antigo `middleware.ts`, renomeado no Next 16, roda em
  `nodejs`) renova a sessão e barra rota privada sem login. Não roda em
  `/api/*` — cada rota de API se autentica sozinha — nem em `/monitoring`, o
  túnel do Sentry.

### Parâmetros que chegam pela URL

Valor fora do tipo da coluna não "deixa de achar": o Postgres **recusa** a
consulta (`22P02` para `abc` numa coluna bigint ou uuid, `22003` para um número
maior que bigint), e a tela inteira cai em "Não foi possível carregar esta
página". Por isso (#126):

- **Filtro de id** em `extrairFiltros` passa por `filtroDeId`, e **filtro de
  uuid** (funcionário, usuário, responsável) por `filtroDeUuid`, ambos de
  `lib/id-na-url.ts`. O inválido é descartado, como se não tivesse vindo.
  Valem para as 15 listagens e relatórios com filtro de id, inclusive os que
  calculam no banco (o SQL faz `::bigint`/`::uuid` sobre `p_filtros`) e as
  exportações, que leem o mesmo `extrairFiltros`.
- **Segmento `[id]` da rota** passa por `idNaUrl` e responde `notFound()`
  quando não serve. `Number.isInteger` não é peneira: aceita
  `99999999999999999999`, que estoura o bigint. Em `usuarios/[id]/editar`, o
  id é uuid e passa por `filtroDeUuid`.

**Filtro novo de listagem nasce peneirado.** Só texto livre (busca) vai cru,
e esse já passa por `escaparLike`.

### Importar pela tela

"Importar grupos" em Cadastros › Grupo de Sites (#124) é o modelo para os
outros botões de importar:

- **O formato é o do nosso próprio Exportar para Excel.** A pessoa exporta,
  edita e importa de volta. Colunas achadas pelo nome do cabeçalho; `ID` é
  ignorado (quem dá id é o banco). `lib/csv.ts` tem o leitor (`lerCsv`), o
  inverso de `paraCsv`: aceita `;` ou `,`, UTF-8 ou Windows-1252 (o "CSV"
  padrão do Excel em pt-BR) e desfaz o apóstrofo antifórmula da exportação.
- **O que já existe é pulado, nunca atualizado**, comparando sem acento nem
  maiúscula. **Uma linha com erro barra o arquivo inteiro**, e a tela aponta o
  número da linha na planilha.
- A regra é uma função pura (`importacao.ts`); a Server Action só lê o arquivo,
  busca os nomes existentes e faz **um `insert` só**, atômico. Limites de 1.000
  linhas e 512 KB, abaixo do teto de 1 MB das Server Actions.

### Rotas de API

| Rota | Autenticação | Limite |
|---|---|---|
| `/api/importar/coletas` | `x-importacao-secret` | por chamador |
| `/api/webhooks/user-updated` | `SUPABASE_WEBHOOK_SECRET` | por chamador |
| `/api/webhooks/ocorrencia-emails` | segredo compartilhado | global |
| `/api/cron/verificar-importacoes` | `Authorization: Bearer <CRON_SECRET>` | por chamador |
| `/api/cron/enviar-emails-de-ocorrencia` | `Authorization: Bearer <CRON_SECRET>` | global |
| `/api/entrar-com-login` | pública (é o próprio login) | 20/min |
| `/api/app/checklists/[id]/link-do-pdf` | token do app + RLS | 30/min |
| `/api/app/pdf/[token]` | link assinado (HMAC, 5 min) | 30/min |
| `/api/senha/verificar-vazamento` | sessão | por chamador |
| `/api/cep` | sessão | 30/min |
| `/api/health` | pública | 60/min |
| `/api/app/versao-minima` | pública | 60/min |

**Limite de taxa compartilhado** (0048): o contador mora no Postgres
(`consumir_limite_de_taxa`, atômico), então vale entre todas as instâncias
serverless. A chave vai com sha256 — o banco não guarda IP em claro. Com o
banco fora, cai para um `Map` por instância: limite frouxo, mas limite.

### Páginas públicas e legais

Abrem sem login (`PUBLIC_ROUTES` em `lib/supabase/middleware.ts`):
`/privacidade`, `/termos` e `/cookies` (25/11/2026), com a moldura
`components/legal/PaginaLegal.tsx` e os links das três no rodapé do login. Os
links vão com `prefetch={false}`: o prefetch deles somava requisições ao login
e estourava o orçamento do check `desempenho`.

A Política de Cookies descreve o que o código guarda: o cookie da sessão
(`cookie-options.ts`, 30 dias), o tema e o "lembrar meu login" no
`localStorage` e o bloqueio de tentativas (30 s) no `sessionStorage`. Por ser
só o necessário, **não há aviso de consentimento**. Entrar qualquer coisa não
essencial (Google Analytics, por exemplo) exige mudar a página, a CSP e pôr o
aviso com "aceitar" e "recusar" antes de carregar o script. Em 25/11 o dono
perguntou pelo Google Analytics; em 27/11 a resposta foi o relatório "Uso do
Portal" (abaixo), sem cookie e sem serviço de fora.

### Cabeçalhos e CSP

Um lugar só emite cabeçalho de segurança: `headers()` no `next.config.ts`, a
partir de `lib/security-headers.ts`, casando todas as rotas. A CSP está
aplicada (não Report-Only), com `connect-src` restrito à própria origem e ao
Supabase — por isso o Sentry passa pelo túnel `/monitoring` e o ViaCEP por
`/api/cep`. `script-src` mantém `'unsafe-inline'`: nonce foi tentado e
revertido porque exigiria tornar dinâmicas as páginas prerenderizadas (o motivo
está no arquivo).

### Região das funções na Vercel

`apps/web/vercel.json` fixa `"regions": ["gru1"]` (São Paulo). O banco está em
`sa-east-1`, também em São Paulo, e o padrão da Vercel sem essa chave é `iad1`
(Washington). Medido em 16/09/2026 pelo cabeçalho `X-Vercel-Id`: a borda
atendia em `gru1`, mas a função executava em `iad1` (`gru1::iad1::…`) — toda
consulta ao Supabase ia aos EUA e voltava, e cada navegação no painel faz pelo
menos duas antes de desenhar a tela (`getUser()` e `profiles` no `proxy.ts`).
`/api/health` sozinho levava de 0,76 a 2,3 s.

Se o banco mudar de região, esta chave muda junto. Conferir depois de um
deploy: `curl -sI <url>/api/health | grep -i x-vercel-id` deve mostrar `gru1`
nos dois segmentos.

## App de campo (`apps/mobile`)

Expo SDK 58, React Native 0.88, React Navigation. Só Android em produção:
`eas.json` só tem perfil Android. Para teste, o app abre no Expo Go 58 do
iPhone (`pnpm run apresentar`, com o computador e o celular no mesmo Wi-Fi),
sem push. O APK dos aparelhos é o 1.3.0 (com push e Firebase).

- **Sessão no Keystore**, não no AsyncStorage (`lib/armazenamento-seguro.ts`).
  A sessão do Supabase já nasce com mais de 2048 bytes, o teto do SecureStore
  no Android, então ela é gravada em pedaços com um manifesto.
- **Ciclo de vida da sessão** (`auth/ciclo-de-vida.ts`): o refresh de token
  liga e desliga com o `AppState`, e o perfil é revalidado ao voltar para o
  primeiro plano, com no máximo uma consulta a cada 30 s. Uma desativação feita
  no painel aparece na próxima vez que o inspetor pegar o aparelho.
- **Piso de versão vindo do servidor** (`lib/versao-minima.ts` →
  `/api/app/versao-minima`), e não de uma env do bundle, que o aparelho velho
  carregaria junto. **Falha aberta:** sem rede ou com o painel fora, o app
  segue — o portão não pode parar a ronda.
- **Barreira de erro na raiz** (`componentes/LimiteDeErro.tsx`, #123): erro
  de render mostra "Algo deu errado nesta tela" com "Tentar de novo", que
  remonta a árvore. Sem ela, o erro fechava o app no build de release —
  `Sentry.wrap` só reporta, não desenha nada no lugar. Fila e sessão ficam fora
  da árvore, então nada se perde na remontagem.
- **Contador "a inspecionar" sem baixar linha**: `count: exact, head: true`
  com o anti-join `checklists_visita!left` + `.is(null)`, sem o teto antigo de
  100 visitas. Se o PostgREST recusar a forma nova, volta para a consulta
  antiga.
- **Observabilidade por porta e adaptador** (`lib/observabilidade.ts` e
  `observabilidade-sentry.ts`): a lógica de campo testável em Node não importa o
  SDK do Sentry.
- **Lógica fora do componente.** `fila.ts`, `sincronizacao.ts`, `rascunho.ts`,
  `envio-de-checklist.ts` e `ciclo-de-vida.ts` são funções puras ou quase,
  cobertas pelo Vitest com `environment: node`. As telas são casca fina.

### Build e distribuição

| Perfil EAS | Saída | `EXPO_PUBLIC_AMBIENTE` | Uso |
|---|---|---|---|
| `development` | dev client | `desenvolvimento` | emulador + Metro |
| `preview` | APK, distribuição interna | `homologacao` | piloto; aponta para o Supabase de produção |
| `production` | AAB, `autoIncrement` | `producao` | Play Store |

`appVersionSource: remote`: o `versionCode` é do EAS, não do `app.json`. As
variáveis do app e o `SENTRY_AUTH_TOKEN` estão nos ambientes `preview` e
`production` do EAS, e não no `env` do `eas.json`: o `eas update` ignora o
`env` do perfil. O `.env` local não vai para o build na nuvem.

**Atualização remota (EAS Update)**, ligada pelo `updates.url` do `app.json`
desde a #122: mudança só de JavaScript chega pelo canal do perfil
(`pnpm atualizar:preview`). O app baixa em segundo plano ao abrir, sem esperar
a rede, e aplica na abertura seguinte. `runtimeVersion` segue a `version` do
app: mudança nativa exige subir a versão e gerar um APK novo. O procedimento
está no README. O build na nuvem
precisa de `EAS_SKIP_AUTO_FINGERPRINT=1`, e o build Android local precisa do
virtual store do pnpm num caminho curto (`virtualStoreDir`, edição local
proibida de commitar — há um portão na CI para isso).

## Tipagem integrada com o Supabase

`packages/shared/src/database.types.ts` é gerado a partir do schema e alimenta
o generic `Database` em todos os clientes:

- `apps/web/src/lib/supabase/server.ts` — `createServerClient<Database>(...)`
- `apps/web/src/lib/supabase/client.ts` — `createBrowserClient<Database>(...)`
- `apps/web/src/lib/supabase/admin.ts` — `createClient<Database>(...)`
- `packages/shared/src/supabase-client.ts` — o do app de campo

**Para regenerar** depois de uma migration nova:

```
supabase start            # aplica supabase/migrations/ num Postgres local
pnpm run types:generate   # gen types --local > database.types.ts
```

Contra o **local**, de propósito: é o único schema que já contém a migration
do branch atual. O job `banco` da CI repete o comando e falha se o arquivo
commitado divergir. `pnpm run types:generate:remoto` gera pelo projeto
hospedado e reflete o que já está em produção, não o que o PR propõe — e por
isso produz um arquivo que a CI pode recusar.

### Por que `aplicarFiltros`/`aplicarFiltrosDeColeta` continuam com `query: any`

Três funções (`coletas-importadas/queries.ts`, `qr-code/queries.ts`,
`site-planta/queries.ts`) recebem um builder do PostgREST já criado e
re-encadeiam `.eq()`/`.gte()`/`.lte()` condicionalmente. O generic `Database`
tipa o que `.from()` devolve, mas não resolve reencadear um builder já tipado
sem repetir cada método na assinatura da função — por isso continuam `any`, de
propósito, com o motivo documentado em cada uma. É uma troca já avaliada.

## Migrations e banco

- **Numeração `NNNN_` dentro do nome, carimbo de data na frente** a partir da
  0028. A ordem de aplicação é a do carimbo, não a do número: a 0053 e a 0054
  foram aplicadas depois da 0057, e os arquivos foram renomeados para bater com
  a versão registrada em produção.
- **O schema é auto-suficiente**: `supabase start` num banco vazio chega ao
  mesmo estado de produção, grants inclusive (0038). O `seed.sql` liga `vault`
  e `pg_net` no stack local e traz os dados de que o e2e depende.
- **Agendamentos no `pg_cron`**: expurgo de `eventos_de_uso` com mais de 12
  meses, diário às 06:30 UTC (0052). A retenção de cada tabela está em
  `docs/lgpd-privacidade.md`.
- **Storage**: bucket privado `checklists`, com o caminho amarrado à visita
  (0045) e tipo e tamanho validados no banco (0046).
- **Índices nas chaves estrangeiras que crescem** (0116, 25/11/2026): as 15
  do advisor nas tabelas de ocorrências, andamentos, e-mails de ocorrência,
  aprovação do checklist, km e manutenções. As outras 17 apontadas são de
  cadastros pequenos e ficam sem índice de propósito; tabela nova que cresça
  com o uso já nasce com índice na chave estrangeira.

## Observabilidade

| Sinal | Painel | App |
|---|---|---|
| Erros | Sentry `javascript-nextjs`, túnel `/monitoring`, sem corpo, cookie nem dado de usuário (`lib/sentry-privacidade.ts`) | Sentry `app-inspetores`, source maps enviados no build do EAS |
| Log | `lib/log.ts`: id de correlação por requisição, stdout da Vercel e Sentry | — |
| Uso | `eventos_de_uso` (0051): login e tela aberta, com autor preenchido por trigger; relatório "Uso do Portal" (0117, só para quem acompanha o uso, 0118) | — |
| Saúde | `/api/health` (consulta o banco) | — |
| Integração | `importacoes` + alerta de silêncio pelo cron | — |

As consultas diárias de acompanhamento do piloto estão em
`docs/piloto-de-operacao.md`.

## Entrega

### CI (`.github/workflows/ci.yml`)

Quatro jobs em paralelo, **todos obrigatórios** na proteção da `main`, que
também exige a branch em dia com a `main` (`strict`):

| Job | O que garante |
|---|---|
| `build` | nenhum segredo nem `virtualStoreDir` versionado, `pnpm audit` (high), lint, `tsc` nos três workspaces, Vitest com piso de cobertura por pacote, `next build` |
| `banco` | `database.types.ts` em dia com as migrations; pgTAP das policies de RLS |
| `e2e` | Playwright contra um Supabase local (nunca contra produção), fluxos de login e de negócio |
| `desempenho` | orçamento de bundle, requisições e CLS no build de produção, mais teste de carga |

As actions são fixadas por SHA de commit. Merge na `main` publica produção na
Vercel e **apaga a branch do PR** (`delete_branch_on_merge`, ligado em 25/09).
Migration **não** é aplicada pela CI: entra em produção por
`supabase db push`/MCP, em passo manual e conferido.

### Testes numa máquina de 8 GB

Fora da CI, para rodar local sem emulador nem janela (#125, comandos no
README):

- `pnpm test:leve` — Vitest dos três workspaces com um worker e sem
  isolamento, um pacote por vez (~10 s).
- `pnpm test:e2e:leve` — `playwright.leve.config.ts`: `chromium-headless-shell`,
  um worker, sem trace/vídeo/HTML, contra `next start` (exige `pnpm build`
  antes). Medido: ~1,1 GB de RAM no pico.
- **Varredura de responsividade** (`e2e/responsividade/`): 6 tamanhos de tela,
  de 1920×1080 a tablet em retrato, acusando rolagem horizontal, elemento
  cortado na borda e controles sobrepostos, com relatório em texto em
  `test-results/relatorio-responsividade.txt`. Fica fora do `test:e2e` da CI de
  propósito; as telas do painel só entram com `E2E_EMAIL`/`E2E_PASSWORD`.

### Dependências

Dependabot semanal: patch e minor agrupados num PR só (a fila travava com um
PR por pacote e `strict` ligado), `vitest` e `@vitest/*` juntos, espera mínima
de 3 dias (7 para major) por causa do `minimumReleaseAge` do pnpm 11. Patch e
minor entram por auto-merge depois da CI. Pacotes do SDK do Expo sobem junto
com o SDK, nunca soltos. Vulnerabilidade transitiva sem correção a montante
vira `overrides` no `pnpm-workspace.yaml`, com o motivo escrito.

### Backup e restauração

Dois workflows, detalhados em `docs/backup-e-restauracao.md`:

- **Backup do banco**, diário às 09:00 UTC: `pg_dump` cifrado com GPG
  (`BACKUP_CHAVE`) e enviado ao Cloudflare R2, com contagem de linhas para
  conferência.
- **Ensaio de restauração**, mensal: tira um dump de produção, restaura num
  Supabase descartável dentro do runner (cronometrado — é o RTO medido),
  compara a contagem de linhas de cada tabela e confere que o backup mais
  recente do R2 decripta e está inteiro. Em PR que mexe em
  `supabase/migrations/`, aplica as migrations novas por cima do dado real: é
  o ensaio de migration que substitui um ambiente de staging. O dump nunca
  vira artifact, porque o repositório é público.

Sem os secrets, os dois se pulam e o job aparece como *skipped*, com aviso
dizendo que não existe cópia (#115). O sinal de que funcionaram é a
**duração** — minutos, não segundos —, não a cor do run.

## Limites conhecidos (revisto em 25/11/2026)

Estado real, não plano. Cada item diz o que falta para sair daqui.

- **Não existe geofence.** `sites` tem latitude, longitude e `raio_metros`
  (0021), e desde a 0088 cada leitura do app guarda a própria latitude,
  longitude e precisão (`expo-location`). Mas nada compara a posição da
  leitura com o raio do site: `raio_metros` só é gravado (formulário e
  importação de Site/Planta) e nunca lido. Leitura fora do lugar não é
  recusada nem marcada. É o item M3 aberto em `docs/auditoria-seguranca.md`
  (prova de presença).
- **Importar grupos nunca gravou em produção.** Ao vivo, só o caminho que não
  grava foi exercido (arquivo recusado e pulados listados). Não reconferido
  em 16/11.
- **Região única.** Painel e banco estão só em São Paulo; não há réplica nem
  failover. É coerente com o porte atual, e está registrado para não ser
  descoberto num incidente.

**Resolvidos desde a lista de 25/09:**

- *Backup:* o workflow do R2 roda desde 28/09, e o ensaio de restauração
  passou.
- *Leitor de QR:* o app lê o QR pela câmera (`TelaDeLeitura`, `expo-camera`)
  e registra as leituras pela fila (`campo/ronda.ts`, `registrarLeitura`).
- *Aparelho físico:* o app rodou no iPhone (Expo Go) e num tablet Android com
  o APK da EAS, e a resiliência do #123 chegou aos aparelhos por OTA.
- *Remetente de e-mail:* domínio próprio verificado na Resend desde 18/10.
- *Ciclo de vida da não conformidade:* as ocorrências têm análise,
  andamentos e finalização (0063 a 0065), e os relatórios de ranking e de
  tempo médio usam isso.
