import { describe, expect, it } from "vitest";
import {
  modeloLiberadoPara,
  modelosDoGrupo,
  modelosParaResponder,
  notaDoChecklist,
  respostasDoTipo,
  rotuloDaResposta,
  tipoDeCalculo,
  tipoDePreenchimento,
  tipoDeResposta,
  visualizacaoNoApp,
  type ModeloResumido,
} from "./modelos";

describe("tipoDeResposta", () => {
  it("aceita os tres tipos da 0061", () => {
    expect(tipoDeResposta("CNA")).toBe("CNA");
    expect(tipoDeResposta("CN")).toBe("CN");
    expect(tipoDeResposta("SN")).toBe("SN");
  });

  it("cai no CNA com valor desconhecido ou ausente -- o tipo de toda pergunta antiga", () => {
    expect(tipoDeResposta("XYZ")).toBe("CNA");
    expect(tipoDeResposta(null)).toBe("CNA");
    expect(tipoDeResposta(undefined)).toBe("CNA");
  });
});

describe("respostasDoTipo", () => {
  it("so o CNA oferece Nao se aplica", () => {
    expect(respostasDoTipo("CNA")).toEqual(["SIM", "NAO", "NA"]);
    expect(respostasDoTipo("CN")).toEqual(["SIM", "NAO"]);
    expect(respostasDoTipo("SN")).toEqual(["SIM", "NAO"]);
  });
});

describe("rotuloDaResposta", () => {
  it("le SIM como Conforme numa pergunta de conformidade", () => {
    expect(rotuloDaResposta("CNA", "SIM")).toBe("Conforme");
    expect(rotuloDaResposta("CN", "NAO")).toBe("Não conforme");
    expect(rotuloDaResposta("CNA", "NA")).toBe("Não se aplica");
  });

  it("le SIM como Sim numa pergunta Sim/Nao", () => {
    expect(rotuloDaResposta("SN", "SIM")).toBe("Sim");
    expect(rotuloDaResposta("SN", "NAO")).toBe("Não");
  });
});

describe("notaDoChecklist", () => {
  it("e a fatia de Conforme entre as perguntas de conformidade", () => {
    expect(
      notaDoChecklist([
        { tipo: "CNA", resposta: "SIM" },
        { tipo: "CNA", resposta: "SIM" },
        { tipo: "CN", resposta: "SIM" },
        { tipo: "CNA", resposta: "NAO" },
      ]),
    ).toBe(75);
  });

  it("ignora Nao se aplica e as perguntas Sim/Nao", () => {
    expect(
      notaDoChecklist([
        { tipo: "CNA", resposta: "SIM" },
        { tipo: "CNA", resposta: "NA" },
        { tipo: "SN", resposta: "NAO" },
        { tipo: "SN", resposta: "SIM" },
      ]),
    ).toBe(100);
  });

  it("arredonda para inteiro", () => {
    expect(
      notaDoChecklist([
        { tipo: "CNA", resposta: "SIM" },
        { tipo: "CNA", resposta: "SIM" },
        { tipo: "CNA", resposta: "NAO" },
      ]),
    ).toBe(67);
  });

  it("e nula quando nao sobra nada para medir -- zero diria que algo foi reprovado", () => {
    expect(notaDoChecklist([])).toBeNull();
    expect(notaDoChecklist([{ tipo: "CNA", resposta: "NA" }])).toBeNull();
    expect(notaDoChecklist([{ tipo: "SN", resposta: "NAO" }])).toBeNull();
  });
});

describe("modelosDoGrupo", () => {
  const PADRAO: ModeloResumido = { id: 1, nome: "Padrão", padrao: true, ativo: true };
  const GERAL: ModeloResumido = { id: 2, nome: "Condomínio - Geral", padrao: false, ativo: true };
  const LIMPEZA: ModeloResumido = { id: 3, nome: "Condomínio - Limpeza", padrao: false, ativo: true };
  const DESLIGADO: ModeloResumido = { id: 4, nome: "Antigo", padrao: false, ativo: false };
  const MODELOS = [LIMPEZA, PADRAO, DESLIGADO, GERAL];

  it("devolve os modelos ligados ao grupo, por nome", () => {
    const ligacoes = [
      { modelo_id: 3, grupo_site_id: 10 },
      { modelo_id: 2, grupo_site_id: 10 },
      { modelo_id: 2, grupo_site_id: 20 },
    ];

    expect(modelosDoGrupo(10, MODELOS, ligacoes)).toEqual([GERAL, LIMPEZA]);
  });

  it("usa o padrao quando o grupo nao tem modelo", () => {
    expect(modelosDoGrupo(30, MODELOS, [{ modelo_id: 2, grupo_site_id: 10 }])).toEqual([PADRAO]);
  });

  it("modelo desligado nao conta -- grupo so com ele cai no padrao", () => {
    expect(modelosDoGrupo(10, MODELOS, [{ modelo_id: 4, grupo_site_id: 10 }])).toEqual([PADRAO]);
  });

  it("fica vazio se nem o padrao veio -- a tela trata como falha de leitura", () => {
    expect(modelosDoGrupo(10, [GERAL], [])).toEqual([]);
  });
});

describe("nota com peso (0108)", () => {
  it("pondera pelo peso da pergunta", () => {
    // Conforme de peso 3 e Nao conforme de peso 1: 3/4 = 75 (sem peso, 50).
    expect(
      notaDoChecklist([
        { tipo: "CNA", resposta: "SIM", peso: 3 },
        { tipo: "CNA", resposta: "NAO", peso: 1 },
      ], { tipoCalculo: "media_ponderada" }),
    ).toBe(75);
  });

  it("peso ausente ou invalido vale 1", () => {
    expect(
      notaDoChecklist([
        { tipo: "CNA", resposta: "SIM" },
        { tipo: "CNA", resposta: "NAO", peso: 0 },
        { tipo: "CN", resposta: "NAO", peso: Number.NaN },
      ], { tipoCalculo: "media_ponderada" }),
    ).toBe(33);
  });

  it("Sim/Nao e Nao se aplica continuam fora, com qualquer peso", () => {
    expect(
      notaDoChecklist([
        { tipo: "SN", resposta: "NAO", peso: 10 },
        { tipo: "CNA", resposta: "NA", peso: 10 },
        { tipo: "CNA", resposta: "SIM", peso: 2 },
      ], { tipoCalculo: "media_ponderada" }),
    ).toBe(100);
  });
});

describe("tipo de calculo da nota (0125, etapa 4)", () => {
  const respostas = [
    { tipo: "CNA" as const, resposta: "SIM" as const, peso: 3 },
    { tipo: "CNA" as const, resposta: "NAO" as const, peso: 1 },
    { tipo: "CNA" as const, resposta: "NA" as const, peso: 1 },
    { tipo: "SN" as const, resposta: "SIM" as const, peso: 1 },
  ];

  it("Media Aritmetica (o padrao) ignora o peso", () => {
    expect(notaDoChecklist(respostas)).toBe(50);
    expect(notaDoChecklist(respostas, { tipoCalculo: "media_aritmetica" })).toBe(50);
  });

  it("Media Ponderada conta o peso", () => {
    expect(notaDoChecklist(respostas, { tipoCalculo: "media_ponderada" })).toBe(75);
  });

  it("Somatorio soma os pesos dos Conformes", () => {
    expect(notaDoChecklist(respostas, { tipoCalculo: "somatorio" })).toBe(3);
  });

  it("% de Preenchimento: respondidas sobre o total de perguntas", () => {
    expect(notaDoChecklist(respostas, { tipoCalculo: "percentual_de_preenchimento", totalPerguntas: 8 })).toBe(50);
    expect(notaDoChecklist([], { tipoCalculo: "percentual_de_preenchimento", totalPerguntas: 0 })).toBeNull();
  });

  it("Harmonica, Desvio Padrao, Notas 0-100 e valor estranho contam como Media Aritmetica", () => {
    for (const tipo of ["media_harmonica", "desvio_padrao", "notas_0_a_100", "xyz", null]) {
      expect(notaDoChecklist(respostas, { tipoCalculo: tipo })).toBe(50);
    }
    expect(tipoDeCalculo("xyz")).toBe("media_aritmetica");
  });
});

describe("quem responde e tipo de preenchimento (0125)", () => {
  const base = { nome: "M", padrao: false, ativo: true };
  const ligacoes = [
    { modelo_id: 1, grupo_site_id: 10 },
    { modelo_id: 2, grupo_site_id: 10 },
  ];
  const quem = { perfilId: "u1", grupos: [5] };

  it("sem usuarios nem grupos no modelo, todos respondem", () => {
    expect(modeloLiberadoPara({ id: 1, ...base }, quem)).toBe(true);
    expect(modeloLiberadoPara({ id: 1, ...base, usuarios: [], gruposDeUsuarios: [] }, quem)).toBe(true);
  });

  it("libera pelo usuario ou por um dos grupos; fora dos dois, nao", () => {
    expect(modeloLiberadoPara({ id: 1, ...base, usuarios: ["u1"] }, quem)).toBe(true);
    expect(modeloLiberadoPara({ id: 1, ...base, gruposDeUsuarios: [9, 5] }, quem)).toBe(true);
    expect(modeloLiberadoPara({ id: 1, ...base, usuarios: ["u2"], gruposDeUsuarios: [9] }, quem)).toBe(false);
  });

  it("modelo so de agenda fica fora do preenchimento avulso", () => {
    const modelos = [
      { id: 1, ...base, nome: "A", tipoPreenchimento: "agenda" as const },
      { id: 2, ...base, nome: "B" },
    ];
    expect(modelosParaResponder(10, modelos, ligacoes, quem).modelos.map((m) => m.id)).toEqual([2]);
  });

  it("local com checklist, mas nenhum liberado: semLiberacao", () => {
    const modelos = [{ id: 1, ...base, gruposDeUsuarios: [9] }];
    expect(modelosParaResponder(10, modelos, ligacoes, quem)).toEqual({ modelos: [], semLiberacao: true });
  });

  it("sem saber quem e (copia antiga do aparelho), nao filtra por pessoa", () => {
    const modelos = [{ id: 1, ...base, gruposDeUsuarios: [9] }];
    expect(modelosParaResponder(10, modelos, ligacoes, null).modelos).toHaveLength(1);
  });

  it("valores estranhos caem nos padroes", () => {
    expect(visualizacaoNoApp("diagonal")).toBe("horizontal");
    expect(visualizacaoNoApp("vertical")).toBe("vertical");
    expect(tipoDePreenchimento(null)).toBe("ambos");
    expect(tipoDePreenchimento("agenda")).toBe("agenda");
  });
});
