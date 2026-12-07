import { describe, expect, it } from "vitest";

import { ERRO_AO_ENVIAR_IMAGENS, ERRO_SEM_CONEXAO, saidaPerdeAssinaturas } from "./saida-do-checklist";

describe("sair do checklist com assinatura nao enviada", () => {
  it("assinatura colhida e nada enviado: avisa", () => {
    expect(saidaPerdeAssinaturas({ assinaturasColhidas: 1, enviando: false, enviado: false })).toBe(true);
  });

  it("sem assinatura: sai direto (respostas e fotos estao no rascunho)", () => {
    expect(saidaPerdeAssinaturas({ assinaturasColhidas: 0, enviando: false, enviado: false })).toBe(false);
  });

  it("ja enviado: sai direto", () => {
    expect(saidaPerdeAssinaturas({ assinaturasColhidas: 2, enviando: false, enviado: true })).toBe(false);
  });

  it("no meio do envio: nao interrompe com aviso", () => {
    expect(saidaPerdeAssinaturas({ assinaturasColhidas: 2, enviando: true, enviado: false })).toBe(false);
  });
});

describe("mensagens sem sinal", () => {
  it("dizem para ficar na tela e que as assinaturas so ficam com ela aberta", () => {
    for (const mensagem of [ERRO_SEM_CONEXAO, ERRO_AO_ENVIAR_IMAGENS]) {
      expect(mensagem).toContain("Fique nesta tela");
      expect(mensagem).toContain("assinaturas só ficam enquanto esta tela estiver aberta");
      expect(mensagem).not.toMatch(/[—–]/);
    }
  });
});
