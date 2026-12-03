import { describe, expect, it, vi } from "vitest";
import {
  extrairFiltros,
  hojeEmBrasilia,
  juntarTelasPeloNome,
  nomeDaTela,
  nomeDoArquivo,
  periodoValido,
  descricaoDoAparelho,
  planilhaDoUso,
  resumo,
  rotuloDoCargo,
} from "./queries";

// O primeiro import do menu (icones) passa dos 5 s padrao numa maquina lenta.
vi.setConfig({ testTimeout: 30_000 });

// 27/11/2026 01:00 em UTC ainda e 26/11 em Brasilia.
const MADRUGADA_UTC = new Date("2026-11-27T01:00:00Z");

describe("filtros", () => {
  it("sem datas, os ultimos 30 dias contados em Brasilia", () => {
    expect(hojeEmBrasilia(MADRUGADA_UTC)).toBe("2026-11-26");
    expect(extrairFiltros({}, MADRUGADA_UTC)).toEqual({ dataInicial: "2026-10-28", dataFinal: "2026-11-26", cargo: undefined });
  });

  it("le datas validas e so cargo que existe", () => {
    expect(extrairFiltros({ data_inicial: "2026-11-01", data_final: "2026-11-10", cargo: "GESTOR" }, MADRUGADA_UTC)).toEqual({
      dataInicial: "2026-11-01",
      dataFinal: "2026-11-10",
      cargo: "GESTOR",
    });
    expect(extrairFiltros({ cargo: "ADMIN", data_inicial: "2026-02-30" }, MADRUGADA_UTC).cargo).toBeUndefined();
    expect(extrairFiltros({ data_inicial: "2026-02-30" }, MADRUGADA_UTC).dataInicial).toBe("2026-10-28");
  });

  it("periodo: fim depois do inicio e no maximo 366 dias, como o banco", () => {
    expect(periodoValido({ dataInicial: "2026-11-01", dataFinal: "2026-11-01" })).toBe(true);
    expect(periodoValido({ dataInicial: "2026-11-02", dataFinal: "2026-11-01" })).toBe(false);
    expect(periodoValido({ dataInicial: "2025-11-26", dataFinal: "2026-11-27" })).toBe(true);
    expect(periodoValido({ dataInicial: "2025-11-25", dataFinal: "2026-11-27" })).toBe(false);
  });
});

describe("nomeDaTela", () => {
  it("usa o nome do menu", () => {
    expect(nomeDaTela("/dashboard/cadastros/qr-code")).toBe("QR-Code");
    expect(nomeDaTela("/dashboard")).toBe("Início");
  });

  it("detalhe, edicao, novo e importar viram sufixo", () => {
    expect(nomeDaTela("/dashboard/cadastros/qr-code/:id/editar")).toBe("QR-Code (editar)");
    expect(nomeDaTela("/dashboard/eventos/painel-de-eventos/:id")).toBe("Painel de Eventos (detalhe)");
    expect(nomeDaTela("/dashboard/cadastros/site-planta/novo")).toBe("Site / Planta (novo)");
    expect(nomeDaTela("/dashboard/cadastros/site-planta/importar")).toBe("Site / Planta (importar)");
  });

  it("sub-pagina sem sufixo conhecido mostra o pedaco que sobra; rota desconhecida aparece como veio", () => {
    expect(nomeDaTela("/dashboard/cadastros/site-planta/emails-em-massa")).toBe("Site / Planta (emails-em-massa)");
    expect(nomeDaTela("/dashboard/nao-existe")).toBe("/dashboard/nao-existe");
  });
});

describe("somas", () => {
  it("junta rotas com o mesmo nome sem contar pessoas duas vezes", () => {
    expect(
      juntarTelasPeloNome([
        { tela: "B", aberturas: 2, pessoas: 1 },
        { tela: "A", aberturas: 3, pessoas: 2 },
        { tela: "B", aberturas: 4, pessoas: 3 },
      ]),
    ).toEqual([
      { tela: "B", aberturas: 6, pessoas: 3 },
      { tela: "A", aberturas: 3, pessoas: 2 },
    ]);
  });

  it("resumo soma as linhas por pessoa", () => {
    const linha = { nome: "x", cargo: "Gestor", diasComAcesso: 1, ultimoAcesso: "" };
    const noApp = { nome: "y", cargo: "Supervisor", diasComAcesso: 1, ultimoAcesso: "", aparelho: "", visitas: 1 };
    expect(
      resumo({
        pessoas: [{ ...linha, logins: 2, telas: 5 }, { ...linha, logins: 1, telas: 3 }],
        // A segunda so tem visita (feita sem sinal): nao conta como "no app".
        app: [{ ...noApp, aberturas: 3 }, { ...noApp, aberturas: 0 }],
        telas: [],
      }),
    ).toEqual({ pessoas: 2, logins: 3, telas: 8, pessoasNoApp: 1 });
  });

  it("aparelho: sistema e versao; so visita, em branco", () => {
    expect(descricaoDoAparelho("android", "1.3.0")).toBe("Android, versão 1.3.0");
    expect(descricaoDoAparelho("ios", "1.3.0")).toBe("iPhone, versão 1.3.0");
    expect(descricaoDoAparelho("ios", null)).toBe("iPhone");
    expect(descricaoDoAparelho(null, null)).toBe("");
  });

  it("rotulo do cargo", () => {
    expect(rotuloDoCargo("SUPERVISOR")).toBe("Supervisor");
    expect(rotuloDoCargo(null)).toBe("");
  });
});

describe("Exportar para Excel", () => {
  const uso = {
    pessoas: [{ nome: "Ana", cargo: "Gestor", logins: 2, telas: 5, diasComAcesso: 1, ultimoAcesso: "27/11/2026 10:00" }],
    app: [
      {
        nome: "Bia",
        cargo: "Supervisor",
        aberturas: 4,
        diasComAcesso: 2,
        ultimoAcesso: "03/12/2026 08:00",
        aparelho: "Android, versão 1.3.0",
        visitas: 3,
      },
    ],
    telas: [{ tela: "QR-Code", aberturas: 3, pessoas: 1 }],
  };

  it("as tres tabelas no mesmo arquivo, todas na largura da mais larga", () => {
    expect(planilhaDoUso(uso)).toEqual({
      colunas: ["Nome", "Cargo", "Logins", "Telas abertas", "Dias com acesso", "Último acesso", ""],
      linhas: [
        ["Ana", "Gestor", "2", "5", "1", "27/11/2026 10:00", ""],
        ["", "", "", "", "", "", ""],
        ["Nome", "Cargo", "Aberturas do app", "Dias com acesso", "Último acesso", "Aparelho", "Visitas"],
        ["Bia", "Supervisor", "4", "2", "03/12/2026 08:00", "Android, versão 1.3.0", "3"],
        ["", "", "", "", "", "", ""],
        ["Tela", "Aberturas", "Pessoas", "", "", "", ""],
        ["QR-Code", "3", "1", "", "", "", ""],
      ],
    });
  });

  it("sem uso, so os cabecalhos do app e das telas, cada um depois da linha em branco", () => {
    expect(planilhaDoUso({ pessoas: [], app: [], telas: [] }).linhas).toHaveLength(4);
  });

  it("o nome do arquivo leva o periodo", () => {
    expect(nomeDoArquivo({ dataInicial: "2026-11-01", dataFinal: "2026-11-27" })).toBe(
      "uso-do-portal-2026-11-01-a-2026-11-27.csv",
    );
  });
});
