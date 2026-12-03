import { describe, expect, it } from "vitest";

import { INTERVALO_ENTRE_REGISTROS_MS, deveRegistrar, detalhesDoAparelho } from "./registro-de-uso";

describe("quando gravar a abertura do app", () => {
  const agora = 1_800_000_000_000;

  it("primeira vez nesta execucao: grava", () => {
    expect(deveRegistrar(null, agora)).toBe(true);
  });

  it("voltou da camera ou do WhatsApp logo depois: nao grava de novo", () => {
    expect(deveRegistrar(agora - 5 * 60 * 1000, agora)).toBe(false);
  });

  it("voltou passado o intervalo: grava", () => {
    expect(deveRegistrar(agora - INTERVALO_ENTRE_REGISTROS_MS, agora)).toBe(true);
  });
});

describe("detalhes do aparelho", () => {
  it("versao, sistema e o comeco do codigo da OTA em uso", () => {
    expect(
      detalhesDoAparelho({ versao: "1.3.0", sistema: "android", updateId: "66af66b1-a29f-4d95", embutida: false }),
    ).toEqual({ versao: "1.3.0", sistema: "android", atualizacao: "66af66b1" });
  });

  it("rodando o que veio no APK: atualizacao 'instalacao'", () => {
    expect(detalhesDoAparelho({ versao: "1.3.0", sistema: "ios", updateId: "qualquer", embutida: true }).atualizacao).toBe(
      "instalacao",
    );
    expect(detalhesDoAparelho({ versao: "1.3.0", sistema: "ios", updateId: null, embutida: false }).atualizacao).toBe(
      "instalacao",
    );
  });

  it("versao ilegivel nao derruba: 'desconhecida'", () => {
    expect(detalhesDoAparelho({ versao: undefined, sistema: "android", updateId: null, embutida: true }).versao).toBe(
      "desconhecida",
    );
  });
});
