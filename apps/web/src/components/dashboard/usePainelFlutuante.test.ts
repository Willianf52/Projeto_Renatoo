import { describe, expect, it } from "vitest";
import { posicaoDoPainel } from "./usePainelFlutuante";

const janela = { largura: 1000, altura: 600 };
const painel = { largura: 288, altura: 230 };

describe("posicaoDoPainel", () => {
  it("abre embaixo do campo, alinhado a esquerda", () => {
    expect(posicaoDoPainel({ left: 100, top: 100, bottom: 140 }, painel, janela)).toEqual({ left: 100, top: 144 });
  });

  it("sem espaco embaixo, abre em cima", () => {
    expect(posicaoDoPainel({ left: 100, top: 500, bottom: 540 }, painel, janela)).toEqual({ left: 100, top: 266 });
  });

  it("campo na borda direita: o painel nao sai da janela", () => {
    expect(posicaoDoPainel({ left: 900, top: 100, bottom: 140 }, painel, janela).left).toBe(704);
  });

  it("janela baixa, sem espaco dos dois lados: encosta na borda de baixo", () => {
    const baixa = { largura: 1000, altura: 300 };
    expect(posicaoDoPainel({ left: 100, top: 130, bottom: 170 }, painel, baixa).top).toBe(62);
  });

  it("janela menor que o painel: fica a margem, sem coordenada negativa", () => {
    expect(posicaoDoPainel({ left: 5, top: 60, bottom: 100 }, painel, { largura: 200, altura: 150 })).toEqual({
      left: 8,
      top: 8,
    });
  });
});
