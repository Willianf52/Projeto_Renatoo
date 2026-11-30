import { describe, expect, it } from "vitest";
import { aplicarFiltros, extrairFiltros, intervalo, linhaDaTabela, nomeDoArquivo, periodoValido, resumo } from "./queries";

// 30/11/2026 01:00 em UTC ainda e 29/11 em Brasilia.
const MADRUGADA_UTC = new Date("2026-11-30T01:00:00Z");
const ANA = "11111111-1111-4111-8111-111111111111";
const BIA = "22222222-2222-4222-8222-222222222222";

const banco = [
  { pessoa: "Ana", usuario_id: ANA, lugar: "Posto", periodo: "DIARIA", inicio: "2026-11-05", ultimo_dia: "2026-11-05", quantidade: 1, feitas: 0, cumpriu: false },
  { pessoa: "Ana", usuario_id: ANA, lugar: "Posto", periodo: "SEMANAL", inicio: "2026-11-02", ultimo_dia: "2026-11-08", quantidade: 3, feitas: 3, cumpriu: true },
  { pessoa: "Bia", usuario_id: BIA, lugar: "Loja", periodo: "DIARIA", inicio: "2026-11-05", ultimo_dia: "2026-11-05", quantidade: 2, feitas: 1, cumpriu: false },
];

describe("filtros", () => {
  it("sem nada, os ultimos 30 dias em Brasilia e so quem nao cumpriu", () => {
    expect(extrairFiltros({}, MADRUGADA_UTC)).toEqual({
      dataInicial: "2026-10-31",
      dataFinal: "2026-11-29",
      situacao: "nao_cumpriu",
      pessoa: undefined,
      periodo: undefined,
    });
  });

  it("le situacao, pessoa e tipo validos e ignora o resto", () => {
    expect(extrairFiltros({ situacao: "todas", pessoa: ANA, periodo: "SEMANAL" }, MADRUGADA_UTC)).toMatchObject({
      situacao: "todas",
      pessoa: ANA,
      periodo: "SEMANAL",
    });
    expect(extrairFiltros({ situacao: "x", pessoa: "nao-e-uuid", periodo: "ANUAL" }, MADRUGADA_UTC)).toMatchObject({
      situacao: "nao_cumpriu",
      pessoa: undefined,
      periodo: undefined,
    });
  });

  it("periodo: fim depois do inicio e no maximo 366 dias, como o banco", () => {
    const base = { situacao: "todas" as const };
    expect(periodoValido({ ...base, dataInicial: "2026-11-01", dataFinal: "2026-11-01" })).toBe(true);
    expect(periodoValido({ ...base, dataInicial: "2026-11-02", dataFinal: "2026-11-01" })).toBe(false);
    expect(periodoValido({ ...base, dataInicial: "2025-11-01", dataFinal: "2026-11-30" })).toBe(false);
  });
});

describe("aplicarFiltros", () => {
  const filtros = { dataInicial: "2026-11-01", dataFinal: "2026-11-29" };

  it("Nao cumpriu tira quem cumpriu", () => {
    expect(aplicarFiltros(banco, { ...filtros, situacao: "nao_cumpriu" }).map((l) => [l.pessoa, l.periodo])).toEqual([
      ["Ana", "DIARIA"],
      ["Bia", "DIARIA"],
    ]);
  });

  it("Cumpriu, Todas, pessoa e tipo de meta", () => {
    expect(aplicarFiltros(banco, { ...filtros, situacao: "cumpriu" })).toHaveLength(1);
    expect(aplicarFiltros(banco, { ...filtros, situacao: "todas" })).toHaveLength(3);
    expect(aplicarFiltros(banco, { ...filtros, situacao: "todas", pessoa: BIA }).map((l) => l.pessoa)).toEqual(["Bia"]);
    expect(aplicarFiltros(banco, { ...filtros, situacao: "todas", periodo: "SEMANAL" })).toHaveLength(1);
  });
});

describe("tela e planilha", () => {
  it("intervalo de um dia e de varios", () => {
    expect(intervalo("2026-11-05", "2026-11-05")).toBe("05/11/2026");
    expect(intervalo("2026-11-02", "2026-11-08")).toBe("02/11 a 08/11/2026");
  });

  it("linha da tabela com o nome do tipo e a situacao", () => {
    const [linha] = aplicarFiltros([banco[2]], { dataInicial: "2026-11-01", dataFinal: "2026-11-29", situacao: "todas" });
    expect(linhaDaTabela(linha)).toEqual(["Bia", "Loja", "Diário", "05/11/2026", "2", "1", "Não cumpriu"]);
  });

  it("resumo conta periodos, nao cumpridos e pessoas abaixo", () => {
    const linhas = aplicarFiltros(banco, { dataInicial: "2026-11-01", dataFinal: "2026-11-29", situacao: "todas" });
    expect(resumo(linhas)).toEqual({ periodos: 3, naoCumpridos: 2, pessoasAbaixo: 2 });
  });

  it("nome do arquivo leva o periodo", () => {
    expect(nomeDoArquivo({ dataInicial: "2026-11-01", dataFinal: "2026-11-29", situacao: "todas" })).toBe(
      "cumprimento-de-metas-2026-11-01-a-2026-11-29.csv",
    );
  });
});
