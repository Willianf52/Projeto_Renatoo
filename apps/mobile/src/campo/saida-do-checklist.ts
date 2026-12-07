/**
 * As assinaturas e o sinal (07/12/2026, revisao do caminho sem sinal).
 *
 * O checklist so envia com internet (fotos e assinaturas sobem na hora), e as
 * assinaturas NAO entram no rascunho, de proposito (ver `rascunho.ts`: a
 * assinatura e o aceite do responsavel sobre o que esta na tela). Respostas e
 * fotos sobrevivem a tudo; as assinaturas so enquanto a tela estiver aberta.
 *
 * O risco era o inspetor terminar sem sinal, tocar "Finalizar", ler "Sem
 * conexao" e voltar de tela -- e as assinaturas sumiam sem aviso, com o
 * responsavel ja longe. Aqui ficam a regra de quando avisar e os textos; o
 * efeito mora em `TelaDeChecklist`.
 */

/** Sair agora perde assinatura colhida que ainda nao subiu? */
export function saidaPerdeAssinaturas(estado: {
  assinaturasColhidas: number;
  enviando: boolean;
  enviado: boolean;
}): boolean {
  return estado.assinaturasColhidas > 0 && !estado.enviando && !estado.enviado;
}

export const AVISO_DE_SAIDA = {
  titulo: "Assinaturas não enviadas",
  mensagem:
    "As assinaturas ainda não foram enviadas e serão perdidas se você sair. As respostas e as fotos continuam salvas no aparelho.",
  ficar: "Ficar",
  sair: "Sair mesmo assim",
} as const;

/** O que fazer sem sinal, dito no erro do envio. */
const FIQUE_NA_TELA =
  "Fique nesta tela até ter sinal e toque em Finalizar de novo. Respostas e fotos estão salvas no aparelho; as assinaturas só ficam enquanto esta tela estiver aberta.";

export const ERRO_SEM_CONEXAO = `Sem conexão. ${FIQUE_NA_TELA}`;

export const ERRO_AO_ENVIAR_IMAGENS = `Não foi possível enviar as imagens. ${FIQUE_NA_TELA}`;
