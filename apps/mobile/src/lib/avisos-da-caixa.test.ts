import { describe, expect, it } from "vitest";

import { type Aviso, agruparAvisos, assuntoDoAviso, linhasDoTexto } from "./avisos-da-caixa";

let proximoId = 1;
function aviso(chave: string | null, criada_em: string, tipo = "META_DE_VISITA"): Aviso {
  const id = proximoId++;
  return { id, tipo, titulo: `aviso ${id}`, texto: "", chave, criada_em };
}

describe("assunto do aviso", () => {
  it("meta: o periodo e o assunto, a data nao", () => {
    expect(assuntoDoAviso(aviso("meta:DIARIA:2026-12-03", "2026-12-03"))).toBe(
      assuntoDoAviso(aviso("meta:DIARIA:2026-12-04", "2026-12-04")),
    );
    expect(assuntoDoAviso(aviso("meta:DIARIA:2026-12-03", "2026-12-03"))).not.toBe(
      assuntoDoAviso(aviso("meta:SEMANAL:2026-11-30", "2026-12-03")),
    );
  });

  it("meta nao cumprida: um assunto so para todas as pessoas", () => {
    expect(assuntoDoAviso(aviso("meta-nao-cumprida:pessoa-a:2026-12-03", "2026-12-03"))).toBe(
      assuntoDoAviso(aviso("meta-nao-cumprida:pessoa-b:2026-12-04", "2026-12-04")),
    );
  });

  it("resumo do vigia de dias diferentes: mesmo assunto; alerta de outro tipo nao", () => {
    const resumo = assuntoDoAviso(aviso("vigia:resumo-diario:202612070000", "2026-12-07", "ALERTA_DO_SISTEMA"));
    expect(assuntoDoAviso(aviso("vigia:resumo-diario:202612060000", "2026-12-06", "ALERTA_DO_SISTEMA"))).toBe(resumo);
    expect(assuntoDoAviso(aviso("vigia:backup:202612060000", "2026-12-06", "ALERTA_DO_SISTEMA"))).not.toBe(resumo);
  });

  it("sem chave: fica sozinho", () => {
    expect(assuntoDoAviso(aviso(null, "2026-12-03"))).not.toBe(assuntoDoAviso(aviso(null, "2026-12-03")));
  });
});

describe("agrupar avisos", () => {
  it("cinco metas diarias viram um cartao, com a mais recente na frente e todas no Ok", () => {
    const dias = ["2026-12-01", "2026-12-03", "2026-12-02", "2026-12-05", "2026-12-04"];
    const avisos = dias.map((d) => aviso(`meta:DIARIA:${d}`, `${d}T11:00:00Z`));

    const grupos = agruparAvisos(avisos, 5);

    expect(grupos).toHaveLength(1);
    expect(grupos[0].principal.chave).toBe("meta:DIARIA:2026-12-05");
    expect(grupos[0].anteriores.map((a) => a.chave)).toEqual([
      "meta:DIARIA:2026-12-04",
      "meta:DIARIA:2026-12-03",
      "meta:DIARIA:2026-12-02",
      "meta:DIARIA:2026-12-01",
    ]);
    expect([...grupos[0].ids].sort()).toEqual(avisos.map((a) => a.id).sort());
  });

  it("assuntos diferentes, cartoes diferentes, na ordem do mais recente", () => {
    const semana = aviso("meta:SEMANAL:2026-11-30", "2026-12-04T11:00:00Z");
    const resumo = aviso("vigia:resumo-diario:202612070000", "2026-12-07T11:00:00Z", "ALERTA_DO_SISTEMA");
    const dia = aviso("meta:DIARIA:2026-12-03", "2026-12-03T11:00:00Z");

    expect(agruparAvisos([dia, semana, resumo], 5).map((g) => g.principal.id)).toEqual([resumo.id, semana.id, dia.id]);
  });

  it("corta no maximo de cartoes", () => {
    const avisos = [1, 2, 3, 4].map((n) => aviso(null, `2026-12-0${n}T11:00:00Z`));
    expect(agruparAvisos(avisos, 3)).toHaveLength(3);
  });

  it("sem avisos, sem cartoes", () => {
    expect(agruparAvisos([], 5)).toEqual([]);
  });
});

describe("linhas do texto", () => {
  it("a lista de lugares da meta vira uma linha por lugar", () => {
    expect(linhasDoTexto("Posto A: 0 de 3; Posto B: 1 de 2.")).toEqual(["Posto A: 0 de 3", "Posto B: 1 de 2"]);
  });

  it("texto com quebra de linha tambem", () => {
    expect(linhasDoTexto("Tudo certo.\nE-mails: 1 enviado")).toEqual(["Tudo certo", "E-mails: 1 enviado"]);
  });

  it("vazio, nenhuma linha", () => {
    expect(linhasDoTexto("")).toEqual([]);
  });
});
