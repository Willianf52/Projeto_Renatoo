# Para vender a outras empresas

> Pedido do dono (30/11/2026): no futuro o sistema será vendido a outras
> empresas. Este documento junta o que o sistema de referência (o antigo) tem e
> o novo **não tem**, e o que hoje é **próprio de uma empresa só**. Para a
> primeira empresa nada disso fez falta: cada item diz quanto era usado lá. Para
> outro cliente, pode ser exatamente o que ele precisa.
>
> Quando um item for construído, mover para "Já feito" no fim, com a PR.

## 1. Primeiro, a decisão de arquitetura: uma empresa por instalação ou várias numa só

Hoje o sistema é de **uma empresa só**. O banco não tem "empresa" em nenhuma
tabela; a marca (logo, nome, cores), o remetente dos e-mails, o domínio, a
política de privacidade (com a empresa como controladora) e as contas das lojas
de app são dessa empresa.

O antigo é **multiempresa**: uma conta de usuário pode ser ligada a várias
empresas ("Forçar atualização de vínculos", no cadastro de Usuários).

Dois caminhos, a decidir antes de vender:

| | Uma instalação por empresa | Várias empresas no mesmo sistema |
|---|---|---|
| Como | Um projeto Supabase, um portal na Vercel e um app (ou canal) por cliente | Coluna de empresa em todas as tabelas e em todas as regras de acesso (RLS) |
| Esforço | Baixo no código; alto na operação (cada cliente é um ambiente a manter, atualizar e fazer backup) | Alto e arriscado: toca cada tabela, cada policy e cada teste; um erro vaza dado entre empresas |
| Isolamento | Total, por construção | Depende de cada regra estar certa |
| Custo | Um plano por cliente | Um plano só, maior |

Com poucos clientes, uma instalação por empresa é o caminho mais seguro. Em
qualquer caso, a marca precisa ser configuração, e não texto espalhado pelo
código. **Feito no portal em 30/11/2026:** nome, razão social, CNPJ, nome do
portal e do app, domínio, texto da organização no topo e caminho do logo ficam
em `apps/web/src/lib/marca.ts`, e um teste (`marca.test.ts`) falha se alguém
voltar a escrever a marca direto em outro arquivo. Ainda fora: as imagens do
logo (`public/` e o logo embutido para papel e PDF), as cores do tema e o app
de campo (nome e ícone vão no APK).

## 2. O que o antigo tem e o novo não

Uso medido no antigo da primeira empresa (77 checklists, 977 perguntas), em
25 e 30/11/2026, só por leitura.

### Checklist

| Função | Uso na primeira empresa | Tamanho |
|---|---|---|
| **Tipos de pergunta**: Booleana, Múltipla escolha, Intensidade, Data e Hora, Texto, Numérico, Escolha simples. O novo só tem a escolha Conforme / Não conforme / N.A. | 977 de 977 perguntas no mesmo tipo (Conforme / Não conforme / N.A.); respostas gravadas "Conforme" | Grande: banco (tipo e opções por pergunta, resposta em texto/número/data), cadastro da pergunta, app (um componente por tipo), PDF, nota e relatórios |
| **Evento por resposta**: cada resposta pode abrir um tipo de evento próprio. No novo o evento é da pergunta (0063/0073). | Sem uso | Médio |
| **Tipo de cálculo da nota**: Somatório, Média Aritmética, Média Ponderada, Harmônica, Desvio Padrão, Notas 0-100, % de Preenchimento. O novo faz média ponderada pelo peso (0108). | 77 de 77 na Média Aritmética | Médio |
| **Ordenação das respostas** (randômica) | 77 de 77 "Na ordem" | Pequeno |
| **E-mail por checklist** (destinatários do checklist finalizado) e **Envio de e-mail** por site, por checklist, ambos ou nenhum. O novo tem e-mails por site e a lista fixa do aviso de inspeção. | Usado: quase todos para a mesma caixa central (por isso não foi feito) | Pequeno a médio |
| **Usuários e Grupos de usuários** que respondem cada checklist | 77 de 77 no mesmo grupo (sem efeito) | Médio |
| **Tipo de preenchimento** (Avulso, Agenda, Ambos) | 77 de 77 "Ambos" | Pequeno |
| **Visualização no app** (horizontal ou vertical) | 77 de 77 horizontal | Pequeno |
| **Layout do PDF** (normal ou compacto; respostas na vertical, horizontal ou só as selecionadas; imagens pequenas ou grandes) | 77 de 77 no padrão | Médio |
| **Módulos**: FieldLab, Livro Ata, InspeçãoLab, Gestão de Leitos, SAC | 77 de 77 no Checklab | Grande (cada um é um produto) |

### Eventos e ocorrências

| Função | Uso | Tamanho |
|---|---|---|
| Tempo para atendimento mudando o status para **Crítico** sozinho (no novo o prazo só fica registrado, 0072) | Nenhum evento usava | Pequeno (pg_cron) |
| NPS, alarme, finalização automática, "Solicita Fácil", notificações e permissões por grupo no cadastro do evento | Todos no padrão | Médio |

### Usuários e comunicação

| Função | Uso | Tamanho |
|---|---|---|
| **Idioma por usuário**: o campo existe no novo (`lingua`), mas a interface é só em português | Adiado pelo dono (novembro/2026) | Grande (todos os textos do portal e do app) |
| **SMS** (o cadastro de usuário do antigo cita envio de SMS pelo celular). O novo avisa por e-mail e notificação no app | Não conferido | Médio, com custo por mensagem |
| Central de Ajuda e Suporte Técnico do fornecedor. O novo tem um "Suporte" configurável (`NEXT_PUBLIC_URL_SUPORTE`) | Trocado pelo WhatsApp | Pequeno |
| **Alterar E-mails em Massa** e Duplicar site/usuário | Já feito no novo (#350) | |

## 3. O que nenhum dos dois tem e pode ser diferencial

- **Cerca virtual (geofence)**: o site tem latitude, longitude e raio, e cada
  leitura do app guarda a posição (0088), mas nada confere se a leitura foi
  feita dentro do raio. Ver `docs/arquitetura.md`, "Limites conhecidos".

## 4. O que o novo tem e o antigo não

Útil para apresentar o produto: frota com km e revisão, metas de visita com
relatório de cumprimento, máquinas e acessórios por site, notificações no
celular, PDF do checklist baixado no app, vários checklists por inspeção,
pergunta condicional e peso, app que funciona sem internet, "Uso do Portal",
páginas legais (termos, privacidade, cookies) e testes automáticos de ponta a
ponta a cada mudança.

## Já feito

- Alterar E-mails em Massa (#350, 25/11/2026).
- Marca do portal num lugar só (`apps/web/src/lib/marca.ts`, 30/11/2026).
