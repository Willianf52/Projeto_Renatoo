import { beforeEach, describe, expect, it, vi } from "vitest";

type Resultado = { data: unknown[]; error: null };
type Chamada = { metodo: string; args: unknown[] };

const { createClientMock, fromResultado, chamadas } = vi.hoisted(() => {
  const fromResultado: Resultado = { data: [], error: null };
  const chamadas: Chamada[] = [];

  const createClientMock = vi.fn(async () => ({
    from() {
      const chain: Record<string, unknown> = {};
      for (const metodo of ["select", "order", "range", "or", "eq", "maybeSingle"]) {
        chain[metodo] = (...args: unknown[]) => {
          chamadas.push({ metodo, args });
          return metodo === "maybeSingle" ? Promise.resolve({ data: null, error: null }) : chain;
        };
      }
      chain.then = (resolve: (resultado: Resultado) => void) => resolve(fromResultado);
      return chain;
    },
  }));

  return { createClientMock, fromResultado, chamadas };
});

vi.mock("@/lib/supabase/server", () => ({ createClient: createClientMock }));

const { caminhosDosSites, doGrupo, extrairFiltros, getSitesParaExportar, montarOpcoesDeSuperior, ordenarPelaArvore, toTableRow, COLUNAS_EXPORTACAO, LIMITE_EXPORTACAO } =
  await import("./queries");

/** Filtros minimos para as consultas; `situacao` e obrigatoria desde que
 * ganhou "todos" e passou a ter padrao. */
function filtros(extra: Record<string, unknown> = {}) {
  return { situacao: "todos" as const, ...extra };
}

/** Posicao de cada coluna, para os testes nao carregarem numero solto. */
const COL = Object.fromEntries(COLUNAS_EXPORTACAO.map((nome, i) => [nome, i])) as Record<
  string,
  number
>;

beforeEach(() => {
  fromResultado.data = [];
  fromResultado.error = null;
  chamadas.length = 0;
});

/** Linha completa do banco; cada teste sobrescreve so o que exercita. */
function siteRow(extra: Record<string, unknown> = {}) {
  return {
    id: 7,
    nome: "Agência Centro",
    sigla: "AGC",
    regional: "Sul",
    cidade: "Porto Alegre",
    uf: "RS",
    latitude: null,
    longitude: null,
    observacao: null,
    ativo: true,
    criado_em: "2026-03-17T18:09:00.000Z",
    grupo_site_id: 1,
    tipo_servico_id: 2,
    responsavel_id: null,
    grupos_sites: { nome: "Cooplivre" },
    tipos_servico: { nome: "Portaria" },
    responsavel: { nome_completo: "Maria Silva" },
    // Migration 0021.
    site_superior_id: null,
    cep: null,
    endereco: null,
    numero: null,
    bairro: null,
    complemento: null,
    pais: "Brasil",
    raio_metros: null,
    cod_cliente: null,
    cod_posto: null,
    filial: null,
    info_adicional_1: null,
    info_adicional_2: null,
    emails_eventos: [],
    emails_checklist: [],
    emails_ocorrencias: [],
    emails_fieldlab: [],
    celulares_sms: [],
    notificar_eventos: [],
    responsavel_perda_id: null,
    responsavel_prevencao_id: null,
    tipo_intervencao: null,
    data_instalacao: null,
    dias_instalacao: null,
    data_desinstalacao: null,
    tipo_curva_id: null,
    recebe_visita: true,
    gerar_qrcode_automatico: true,
    gerar_registro_coletas: false,
    ...extra,
  };
}

describe("extrairFiltros", () => {
  it("mapeia os nomes da querystring para o filtro", () => {
    expect(
      extrairFiltros({
        busca: "centro",
        grupo_site: "1",
        tipo_servico: "2",
        responsavel: "e75fb18e-35e4-4a7f-82ec-7ec3b2fed0a3",
        situacao: "inativos",
        pagina: "3",
      }),
    ).toEqual({
      busca: "centro",
      grupoSite: "1",
      tipoServico: "2",
      responsavel: "e75fb18e-35e4-4a7f-82ec-7ec3b2fed0a3",
      situacao: "inativos",
      pagina: 3,
    });
  });

  /** A tela abre escondendo site desativado, como no sistema de referencia. */
  it("cai em 'ativos' quando a situacao nao vem na URL", () => {
    expect(extrairFiltros({}).situacao).toBe("ativos");
  });

  it("cai no padrao para situacao fora da lista, em vez de nao filtrar", () => {
    // `?situacao=xyz` mostrando tudo seria mentira silenciosa: a URL e editavel.
    expect(extrairFiltros({ situacao: "xyz" }).situacao).toBe("ativos");
  });

  it("aceita 'todos' como escolha explicita de nao filtrar", () => {
    expect(extrairFiltros({ situacao: "todos" }).situacao).toBe("todos");
  });

  it("usa a primeira ocorrencia quando a chave vem repetida na URL", () => {
    expect(extrairFiltros({ busca: ["centro", "norte"] }).busca).toBe("centro");
  });

  it("cai na pagina 1 para valor ausente, zero ou negativo", () => {
    expect(extrairFiltros({}).pagina).toBe(1);
    expect(extrairFiltros({ pagina: "0" }).pagina).toBe(1);
    expect(extrairFiltros({ pagina: "-5" }).pagina).toBe(1);
    expect(extrairFiltros({ pagina: "abc" }).pagina).toBe(1);
  });
});

describe("toTableRow", () => {
  it("tem uma celula por coluna da exportacao", () => {
    // Se as duas listas saem de sincronia, o CSV desloca todas as colunas a
    // partir do ponto de divergencia -- sem erro nenhum.
    expect(toTableRow(siteRow())).toHaveLength(COLUNAS_EXPORTACAO.length);
  });

  it("separa cidade e UF em colunas proprias, como na referencia", () => {
    const linha = toTableRow(siteRow());

    expect(linha[COL["Cidade"]]).toBe("Porto Alegre");
    expect(linha[COL["UF"]]).toBe("RS");
  });

  it("traduz o booleano de situacao", () => {
    expect(toTableRow(siteRow())[COL["Status"]]).toBe("Ativo");
    expect(toTableRow(siteRow({ ativo: false }))[COL["Status"]]).toBe("Inativo");
  });

  it("hierarquia e o caminho pelo Site Superior, com setas como no antigo", () => {
    expect(
      toTableRow(siteRow({ hierarquia: ["UP Serviços", "Cooplivre", "Agência Centro"] }))[COL["Hierarquia"]],
    ).toBe("UP Serviços → Cooplivre → Agência Centro");
  });

  it("sem caminho calculado, cai em organizacao, grupo e site", () => {
    expect(toTableRow(siteRow({ grupos_sites: null }))[COL["Hierarquia"]]).toBe("UP Serviços → Agência Centro");
  });

  it("data de criacao no formato do antigo", () => {
    expect(toTableRow(siteRow())[COL["Data Criação"]]).toBe("17/03/2026 - 15:09 hs");
  });

  /** No antigo a coluna "Usuário" e o responsavel pelo site, nao quem o
   * cadastrou (auditoria de paridade de 28/10/2026). */
  it("traz o responsavel pelo site", () => {
    expect(toTableRow(siteRow())[COL["Usuário"]]).toBe("Maria Silva");
  });

  it("site sem responsavel fica com a celula vazia", () => {
    expect(toTableRow(siteRow({ responsavel: null }))[COL["Usuário"]]).toBe("");
  });
});

// `montarHierarquiaDeResponsaveis` (renomeada `montarHierarquiaDePerfis`) saiu
// daqui para `lib/hierarquia-de-perfis.ts` quando Grupo de Usuarios passou a
// precisar do mesmo algoritmo -- os testes dela foram junto, para
// `lib/hierarquia-de-perfis.test.ts`.

describe("getSitesParaExportar", () => {
  it("sem busca, nao aplica o filtro or()", async () => {
    await getSitesParaExportar(filtros());

    expect(chamadas.some((c) => c.metodo === "or")).toBe(false);
  });

  it("com busca textual, procura em nome, sigla, cidade e regional", async () => {
    await getSitesParaExportar(filtros({ busca: "centro" }));

    const or = chamadas.find((c) => c.metodo === "or");
    expect(or?.args[0]).toContain("nome.ilike");
    expect(or?.args[0]).toContain("sigla.ilike");
    expect(or?.args[0]).toContain("cidade.ilike");
    expect(or?.args[0]).toContain("regional.ilike");
  });

  /**
   * `id` e bigint: `id.eq.abc` faz o PostgREST recusar a consulta inteira
   * (22P02). Por isso o ramo do id so entra quando o termo e so digito.
   */
  it("busca por id quando o termo e numerico", async () => {
    await getSitesParaExportar(filtros({ busca: "439341" }));

    expect(chamadas.find((c) => c.metodo === "or")?.args[0]).toContain("id.eq.439341");
  });

  it("nao arrisca o ramo de id quando o termo tem letra", async () => {
    await getSitesParaExportar(filtros({ busca: "Rafard" }));

    expect(chamadas.find((c) => c.metodo === "or")?.args[0]).not.toContain("id.eq");
  });

  it("aplica os mesmos filtros de select da listagem", async () => {
    await getSitesParaExportar(
      filtros({ grupoSite: "1", tipoServico: "2", responsavel: "e75fb18e-35e4-4a7f-82ec-7ec3b2fed0a3", situacao: "inativos" }),
    );

    const eqs = chamadas.filter((c) => c.metodo === "eq").map((c) => c.args);
    // O grupo filtra em memoria (principal ou extra, 0130): ver `doGrupo`.
    expect(eqs).not.toContainEqual(["grupo_site_id", "1"]);
    expect(eqs).toContainEqual(["tipo_servico_id", "2"]);
    expect(eqs).toContainEqual(["responsavel_id", "e75fb18e-35e4-4a7f-82ec-7ec3b2fed0a3"]);
    expect(eqs).toContainEqual(["ativo", false]);
  });

  it("'todos' e a unica situacao que nao vira clausula", async () => {
    await getSitesParaExportar(filtros({ situacao: "todos" }));

    const eqs = chamadas.filter((c) => c.metodo === "eq").map((c) => c.args[0]);
    expect(eqs).not.toContain("ativo");
  });

  it("ordena pela arvore em memoria, sem order do banco", async () => {
    await getSitesParaExportar(filtros());

    expect(chamadas.some((c) => c.metodo === "order")).toBe(false);
  });

  it("nao truncado quando o resultado cabe no limite", async () => {
    fromResultado.data = [siteRow()];

    const { rows, truncado } = await getSitesParaExportar(filtros());

    expect(rows).toHaveLength(1);
    expect(truncado).toBe(false);
  });

  it("truncado quando a consulta devolve um a mais que o limite", async () => {
    fromResultado.data = Array.from({ length: LIMITE_EXPORTACAO + 1 }, (_, i) =>
      siteRow({ id: i }),
    );

    const { rows, truncado } = await getSitesParaExportar(filtros());

    expect(rows).toHaveLength(LIMITE_EXPORTACAO);
    expect(truncado).toBe(true);
  });
});

describe("montarOpcoesDeSuperior", () => {
  const sites = [
    { id: 1, nome: "UP Serviços", site_superior_id: null, ativo: true },
    { id: 2, nome: "Villa Flora", site_superior_id: 1, ativo: true },
    { id: 3, nome: "Condomínio das Acacias", site_superior_id: 2, ativo: true },
    { id: 4, nome: "SICOOB VINHEDO", site_superior_id: 1, ativo: true },
    { id: 5, nome: "Sicoob Boituva", site_superior_id: 1, ativo: true },
    { id: 6, nome: "Antigo", site_superior_id: 1, ativo: false },
  ];

  it("caminho inteiro, raiz sem seta, na ordem do texto como no antigo", () => {
    expect(montarOpcoesDeSuperior(sites).map((o) => o.label)).toEqual([
      "UP Serviços",
      "-> UP Serviços -> SICOOB VINHEDO",
      "-> UP Serviços -> Sicoob Boituva",
      "-> UP Serviços -> Villa Flora",
      "-> UP Serviços -> Villa Flora -> Condomínio das Acacias",
    ]);
  });

  it("tira o proprio site e mantem o superior atual mesmo inativo", () => {
    const comInativo = [...sites, { id: 7, nome: "Filho", site_superior_id: 6, ativo: true }];
    const valores = montarOpcoesDeSuperior(comInativo, 7).map((o) => o.value);
    expect(valores).not.toContain("7");
    expect(valores).toContain("6");
    expect(montarOpcoesDeSuperior(sites).map((o) => o.value)).not.toContain("6");
  });

  it("ciclo nao trava", () => {
    const ciclo = [
      { id: 1, nome: "A", site_superior_id: 2, ativo: true },
      { id: 2, nome: "B", site_superior_id: 1, ativo: true },
    ];
    expect(montarOpcoesDeSuperior(ciclo)).toHaveLength(2);
  });
});

describe("arvore de sites", () => {
  const nos = [
    { id: 1, nome: "UP Serviços", site_superior_id: null },
    { id: 2, nome: "Villa Flora", site_superior_id: 1 },
    { id: 3, nome: "Condomínio das Acacias", site_superior_id: 2 },
    { id: 4, nome: "ACE Limpeza", site_superior_id: 1 },
  ];

  it("caminho da raiz ao site", () => {
    const caminhos = caminhosDosSites(nos);
    expect(caminhos.get(3)).toEqual(["UP Serviços", "Villa Flora", "Condomínio das Acacias"]);
    expect(caminhos.get(1)).toEqual(["UP Serviços"]);
  });

  it("ordena cada site logo abaixo do seu superior", () => {
    const linhas = nos.map((no) => siteRow({ id: no.id, nome: no.nome })) as never[];
    const ordem = ordenarPelaArvore(linhas, caminhosDosSites(nos)).map((site) => site.id);
    expect(ordem).toEqual([1, 4, 2, 3]);
  });

  it("ciclo nao trava", () => {
    const ciclo = [
      { id: 1, nome: "A", site_superior_id: 2 },
      { id: 2, nome: "B", site_superior_id: 1 },
    ];
    expect(caminhosDosSites(ciclo).get(1)!.length).toBeLessThanOrEqual(11);
  });
});

describe("filtro Grupo de Sites (principal ou extra, 0130)", () => {
  const site = (id: number, grupo: number, extras: number[] = []) =>
    ({ id, grupo_site_id: grupo, grupos_extras: extras.map((g) => ({ grupo_site_id: g })) }) as unknown as Parameters<typeof doGrupo>[0][number];

  it("acha o site pelo grupo principal e pelo extra", () => {
    const linhas = [site(1, 10), site(2, 20, [10]), site(3, 20), site(4, 30, [40])];

    expect(doGrupo(linhas, "10").map((s) => s.id)).toEqual([1, 2]);
  });

  it("sem filtro devolve tudo", () => {
    const linhas = [site(1, 10), site(2, 20)];

    expect(doGrupo(linhas, undefined)).toHaveLength(2);
  });
});
