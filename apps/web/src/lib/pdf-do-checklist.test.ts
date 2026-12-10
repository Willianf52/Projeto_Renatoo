import { describe, expect, it, vi } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";

vi.mock("server-only", () => ({}));

const getChecklist = vi.fn();
vi.mock("@/app/dashboard/checklistlab/historico-de-checklist/queries", () => ({
  getChecklistPeloCliente: (...args: unknown[]) => getChecklist(...args),
  TIPO_CONSULTORIA: "CONSULTORIA",
}));

const {
  assinaturasParaDesenhar,
  enderecoDoSite,
  gerarPdfDoChecklist,
  gerarPdfUnificado,
  legendaDaAssinatura,
  nomeDoArquivo,
  notaComVirgula,
  opcoesDoPdf,
  paraWinAnsi,
  pintarPng,
  quebrarEmLinhas,
} =
  await import("./pdf-do-checklist");
const UPNGTipos = await import("@pdf-lib/upng");
const UPNG = (UPNGTipos as unknown as { default?: typeof UPNGTipos }).default ?? UPNGTipos;

/** PNG de 1x1 pixel: suficiente para o pdf-lib embutir. */
const PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="),
  (c) => c.charCodeAt(0),
);

const DETALHE = {
  linha: {
    id: 46,
    numeroAno: "00029/2026",
    checklist: "Consultoria",
    tipo: "CONSULTORIA",
    totalPerguntas: 2,
    modelo: "Cooperativa de Crédito",
    site: "Posto Central",
    responsavel: "Ana Souza",
    nota: 91,
    enviadoEm: "2026-11-03T03:42:21Z",
  },
  visitaId: 113,
  respostas: [
    {
      perguntaId: 10,
      ordem: 1,
      pergunta: "Uniformes da equipe de limpeza",
      valor: "NAO",
      tipo: "CNA",
      resposta: "Não conforme",
      observacao: "Camisa rasgada 😕",
      fotos: [{ id: 1, criadoEm: "" }],
    },
    { perguntaId: 11, ordem: 2, pergunta: "Dúvidas com o RH", valor: "NAO", tipo: "SN", resposta: "Não", observacao: null, fotos: [] },
  ],
  fotos: [{ id: 2, criadoEm: "" }, { id: 3, criadoEm: "" }],
  motivoDaCorretiva: null,
};

/** Banco falso: so as duas consultas e o download que o gerador usa. */
function bancoFalso(arquivos: Record<string, Uint8Array>, baixados: string[] = [], modelo: Record<string, unknown> | null = null) {
  return {
    from: (tabela: string) => ({
      select: () => ({
        eq: () =>
          tabela === "checklist_assinaturas"
            ? {
                // Fora de ordem de proposito: o gerador tem que ordenar.
                order: async () => ({
                  data: [
                    { ordem: 2, nome: "Gesiel", storage_path: "113/assinatura-b.png" },
                    { ordem: 1, nome: "Willian", storage_path: "113/assinatura-a.png" },
                  ],
                }),
              }
            : tabela === "checklist_fotos"
            ? {
                order: async () => ({
                  data: [
                    { id: 1, storage_path: "113/foto-1.jpg", pergunta_id: 10 },
                    { id: 2, storage_path: "113/foto-2.jpg", pergunta_id: null },
                    // Nao e imagem: fica de fora sem derrubar o PDF.
                    { id: 3, storage_path: "113/foto-3.jpg", pergunta_id: null },
                  ],
                }),
              }
            : tabela === "modelos_checklist"
            ? { maybeSingle: async () => ({ data: modelo }) }
            : tabela === "visitas"
              ? {
                  maybeSingle: async () => ({
                    data: {
                      id: 113,
                      criado_em: "2026-11-03T03:41:33Z",
                      sites: { nome: "Posto Central", endereco: null, numero: null, bairro: null, cidade: "São Paulo", uf: "SP" },
                      leituras: [{ data_hora: "2026-11-03T03:41:33Z", qr_code_id: 601, area_id: null }],
                    },
                  }),
                }
              : { maybeSingle: async () => ({ data: { assinatura_path: "113/assinatura.png", criado_em: "2026-11-03T03:42:21Z" } }) },
      }),
    }),
    storage: {
      from: () => ({
        download: async (caminho: string) => {
          baixados.push(caminho);
          return caminho in arquivos ? { data: new Blob([arquivos[caminho] as BlobPart]), error: null } : { data: null, error: new Error("404") };
        },
      }),
    },
  } as never;
}

describe("paraWinAnsi", () => {
  it("troca a seta e as aspas curvas e tira o que a Helvetica nao desenha", () => {
    expect(paraWinAnsi("Rede → Agência “A” – ok 😕")).toBe('Rede > Agência "A" - ok ');
  });
});

describe("quebrarEmLinhas", () => {
  it("quebra pela largura e respeita a quebra digitada", async () => {
    const fonte = await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica);
    const linhas = quebrarEmLinhas("uma frase bem comprida que nao cabe\nsegunda", fonte, 10, 80);

    expect(linhas.length).toBeGreaterThan(2);
    expect(linhas.at(-1)).toBe("segunda");
    for (const linha of linhas) expect(fonte.widthOfTextAtSize(linha, 10)).toBeLessThanOrEqual(80);
  });
});

describe("gerarPdfDoChecklist", () => {
  it("gera um PDF valido com as fotos que sao imagem e as duas assinaturas", async () => {
    getChecklist.mockResolvedValue(DETALHE);
    const baixados: string[] = [];
    const admin = bancoFalso({
      "113/foto-1.jpg": PNG,
      "113/foto-2.jpg": PNG,
      "113/foto-3.jpg": new TextEncoder().encode("<html>nao e foto</html>"),
      "113/assinatura-a.png": PNG,
      "113/assinatura-b.png": PNG,
    }, baixados);

    const pdf = await gerarPdfDoChecklist(admin, 46);

    // As duas assinaturas da tabela nova foram buscadas, e nao a do caminho antigo.
    expect(baixados).toEqual(expect.arrayContaining(["113/assinatura-a.png", "113/assinatura-b.png"]));
    expect(baixados).not.toContain("113/assinatura.png");

    expect(pdf?.nome).toBe("checklist-00029-2026.pdf");
    const lido = await PDFDocument.load(pdf!.arquivo);
    expect(lido.getPageCount()).toBeGreaterThanOrEqual(1);
    expect(lido.getTitle()).toBe("Posto Central 00029/2026");
  });

  it("checklist que nao existe devolve null", async () => {
    getChecklist.mockResolvedValue(null);
    expect(await gerarPdfDoChecklist(bancoFalso({}), 999)).toBeNull();
  });
});

describe("assinaturas do checklist (0090)", () => {
  it("a legenda leva o nome de quem assinou", () => {
    expect(legendaDaAssinatura("Willian")).toBe("Assinado por Willian");
    expect(legendaDaAssinatura("  Willian  ")).toBe("Assinado por Willian");
  });

  it("sem nome, a legenda de sempre", () => {
    expect(legendaDaAssinatura(null)).toBe("Assinatura do responsável no local");
    expect(legendaDaAssinatura("   ")).toBe("Assinatura do responsável no local");
  });

  it("desenha as da tabela na ordem colhida", () => {
    expect(
      assinaturasParaDesenhar(
        [
          { ordem: 2, nome: "Gesiel", storage_path: "1/b.png" },
          { ordem: 1, nome: "Willian", storage_path: "1/a.png" },
        ],
        "1/a.png",
      ),
    ).toEqual([
      { nome: "Willian", caminho: "1/a.png" },
      { nome: "Gesiel", caminho: "1/b.png" },
    ]);
  });

  it("sem a tabela nova, cai na assinatura antiga, sem nome", () => {
    expect(assinaturasParaDesenhar([], "1/assinatura.png")).toEqual([{ nome: null, caminho: "1/assinatura.png" }]);
    expect(assinaturasParaDesenhar(null, "1/assinatura.png")).toEqual([{ nome: null, caminho: "1/assinatura.png" }]);
  });

  it("sem nenhuma, nao desenha nada", () => {
    expect(assinaturasParaDesenhar([], null)).toEqual([]);
  });
});

describe("pintarPng", () => {
  it("pinta o traco branco da assinatura e mantem o transparente", () => {
    const rgba = new Uint8Array([255, 255, 255, 255, 0, 0, 0, 0]);
    const png = new Uint8Array(UPNG.encode([rgba.buffer], 2, 1, 0));

    const pintado = new Uint8Array(UPNG.toRGBA8(UPNG.decode(pintarPng(png, { r: 26, g: 79, b: 176 }).slice().buffer))[0]);

    expect([...pintado.slice(0, 4)]).toEqual([26, 79, 176, 255]);
    expect(pintado[7]).toBe(0);
  });
});

describe("cabecalho no formato do antigo", () => {
  it("nota com virgula e endereco sem as partes vazias", () => {
    expect(notaComVirgula(100)).toBe("100,00");
    expect(notaComVirgula(91)).toBe("91,00");
    expect(enderecoDoSite({ endereco: null, numero: null, bairro: null, cidade: "São Paulo", uf: "SP" })).toBe("São Paulo, SP");
    expect(enderecoDoSite({ endereco: "Rua A", numero: "10", bairro: "Centro", cidade: "Barueri", uf: "SP" })).toBe(
      "Rua A, 10 - Centro, Barueri, SP",
    );
  });
});

describe("nomeDoArquivo", () => {
  it("sem Numero/Ano, usa o id", () => {
    expect(nomeDoArquivo({ linha: { id: 46, numeroAno: "" } as never })).toBe("checklist-46.pdf");
  });
});

/** PDF Unificado do Historico no desenho do antigo (10/11/2026). */
describe("gerarPdfUnificado", () => {
  const arquivos = { "113/foto-1.jpg": PNG, "113/foto-2.jpg": PNG, "113/assinatura-a.png": PNG, "113/assinatura-b.png": PNG };

  it("o desenho unificado de um checklist e um PDF valido", async () => {
    getChecklist.mockResolvedValue(DETALHE);

    const pdf = await gerarPdfDoChecklist(bancoFalso(arquivos), 46, new Date(), "unificado");

    const lido = await PDFDocument.load(pdf!.arquivo);
    expect(lido.getPageCount()).toBeGreaterThanOrEqual(1);
  });

  it("junta os checklists num arquivo so, cada um com as suas folhas", async () => {
    getChecklist.mockResolvedValue(DETALHE);
    const um = await gerarPdfDoChecklist(bancoFalso(arquivos), 46, new Date(), "unificado");
    const folhasDeUm = (await PDFDocument.load(um!.arquivo)).getPageCount();

    const unificado = await gerarPdfUnificado(bancoFalso(arquivos), [46, 46, 46]);

    expect((await PDFDocument.load(unificado)).getPageCount()).toBe(folhasDeUm * 3);
  });

  it("checklist que sumiu fica de fora sem derrubar o resto", async () => {
    getChecklist.mockImplementation(async (_admin: unknown, id: number) => (id === 46 ? DETALHE : null));
    const um = await gerarPdfDoChecklist(bancoFalso(arquivos), 46, new Date(), "unificado");

    const unificado = await gerarPdfUnificado(bancoFalso(arquivos), [46, 999]);

    expect((await PDFDocument.load(unificado)).getPageCount()).toBe((await PDFDocument.load(um!.arquivo)).getPageCount());
  });

  it("sem checklist nenhum, uma folha com o aviso", async () => {
    const unificado = await gerarPdfUnificado(bancoFalso({}), []);

    expect((await PDFDocument.load(unificado)).getPageCount()).toBe(1);
  });
});

describe("opcoes do PDF do cadastro (0125, etapa 5)", () => {
  it("le o modelo; ausente ou estranho, o padrao", () => {
    expect(opcoesDoPdf(null)).toEqual({ compacto: false, respostas: "vertical", imagensGrandes: false, comAssinatura: true });
    expect(
      opcoesDoPdf({
        layout_pdf: "compacto",
        layout_pdf_respostas: "selecionadas",
        layout_pdf_imagens: "grandes",
        exibir_assinatura_no_pdf: false,
      }),
    ).toEqual({ compacto: true, respostas: "selecionadas", imagensGrandes: true, comAssinatura: false });
    expect(opcoesDoPdf({ layout_pdf_respostas: "diagonal" }).respostas).toBe("vertical");
  });

  const arquivos = {
    "113/foto-1.jpg": PNG,
    "113/foto-2.jpg": PNG,
    "113/assinatura-a.png": PNG,
    "113/assinatura-b.png": PNG,
  };

  it.each([
    { layout_pdf: "compacto", layout_pdf_respostas: "horizontal", layout_pdf_imagens: "grandes" },
    { layout_pdf: "normal", layout_pdf_respostas: "selecionadas", layout_pdf_imagens: "pequenas" },
  ])("gera PDF valido com %o", async (modelo) => {
    getChecklist.mockResolvedValue({ ...DETALHE, linha: { ...DETALHE.linha, modeloId: 7 } });
    const pdf = await gerarPdfDoChecklist(bancoFalso(arquivos, [], modelo), 46);
    expect((await PDFDocument.load(pdf!.arquivo)).getPageCount()).toBeGreaterThanOrEqual(1);
  });

  it("assinatura desligada: nem baixa as assinaturas", async () => {
    getChecklist.mockResolvedValue({ ...DETALHE, linha: { ...DETALHE.linha, modeloId: 7 } });
    const baixados: string[] = [];
    await gerarPdfDoChecklist(bancoFalso(arquivos, baixados, { exibir_assinatura_no_pdf: false }), 46);
    expect(baixados.some((caminho) => caminho.includes("assinatura"))).toBe(false);
    expect(baixados).toContain("113/foto-1.jpg");
  });
});
