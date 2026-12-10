import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * De onde vem o checklist de uma consultoria (0061). O Supabase entra como
 * duble que devolve, por tabela, o que o teste mandar -- o que se prova e o
 * caminho ate o modelo (site direto ou pela visita) e o que acontece quando
 * uma das leituras falha.
 */
type Resposta = { data: unknown; error: { message: string } | null };

const { respostas, filtros, guardada, sessao } = vi.hoisted(() => ({
  /** Quem esta logado; nulo = sem sessao (a regra de quem responde nao filtra). */
  sessao: { perfilId: null as string | null },
  respostas: {} as Record<string, Resposta>,
  /** `[tabela, coluna, valor]` de cada `.eq()`, para conferir o recorte. */
  filtros: [] as [string, string, unknown][],
  /** A copia do aparelho (`checklist-guardado.ts`); nula = nunca baixada. */
  guardada: { copia: null as unknown },
}));

vi.mock("./checklist-guardado", async () => {
  const real = await vi.importActual<typeof import("./checklist-guardado")>("./checklist-guardado");
  return { ...real, lerCopiaDoChecklist: () => Promise.resolve(guardada.copia) };
});
vi.mock("../campo/fila", () => ({ abrirFila: vi.fn() }));

vi.mock("./supabase", () => {
  function construtor(tabela: string) {
    const resposta = () => Promise.resolve(respostas[tabela] ?? { data: null, error: null });
    const builder = {
      select: () => builder,
      eq: (coluna: string, valor: unknown) => {
        filtros.push([tabela, coluna, valor]);
        return builder;
      },
      order: () => builder,
      maybeSingle: resposta,
      then: (resolver: (valor: Resposta) => unknown, rejeitar: (motivo: unknown) => unknown) =>
        resposta().then(resolver, rejeitar),
    };
    return builder;
  }

  return {
    supabase: {
      from: construtor,
      auth: {
        getSession: () =>
          Promise.resolve({ data: { session: sessao.perfilId ? { user: { id: sessao.perfilId } } : null } }),
      },
    },
  };
});

const { ERRO_SEM_LIBERACAO, lerModelosDoSite, lerPerguntasDoModelo } = await import("./modelos-do-checklist");

const PADRAO = { id: 1, nome: "Padrão", padrao: true, ativo: true, fotoObrigatoria: false, quantidadeDeAssinaturas: 2, ordemAleatoria: false, minCaracteresObservacao: null, ordemRespostasAleatoria: false, visualizacaoApp: "horizontal" as const, tipoPreenchimento: "ambos" as const, usuarios: [] as string[], gruposDeUsuarios: [] as number[] };
const GERAL = { id: 2, nome: "Geral", padrao: false, ativo: true, fotoObrigatoria: false, quantidadeDeAssinaturas: 2, ordemAleatoria: false, minCaracteresObservacao: null, ordemRespostasAleatoria: false, visualizacaoApp: "horizontal" as const, tipoPreenchimento: "ambos" as const, usuarios: [] as string[], gruposDeUsuarios: [] as number[] };
const LIMPEZA = { id: 3, nome: "Limpeza", padrao: false, ativo: true, fotoObrigatoria: false, quantidadeDeAssinaturas: 2, ordemAleatoria: false, minCaracteresObservacao: null, ordemRespostasAleatoria: false, visualizacaoApp: "horizontal" as const, tipoPreenchimento: "ambos" as const, usuarios: [] as string[], gruposDeUsuarios: [] as number[] };
const FROTA = { id: 4, nome: "Frota", padrao: false, ativo: true, fotoObrigatoria: true, quantidadeDeAssinaturas: 1, ordemAleatoria: false, minCaracteresObservacao: null, ordemRespostasAleatoria: false, visualizacaoApp: "horizontal" as const, tipoPreenchimento: "ambos" as const, usuarios: [] as string[], gruposDeUsuarios: [] as number[] };

beforeEach(() => {
  for (const chave of Object.keys(respostas)) delete respostas[chave];
  filtros.length = 0;
  guardada.copia = null;
  sessao.perfilId = null;
  // O servidor devolve a coluna `foto_obrigatoria` (0091); o app a traduz.
  respostas.modelos_checklist = {
    data: [PADRAO, GERAL, LIMPEZA, FROTA].map(({ fotoObrigatoria, quantidadeDeAssinaturas, ordemAleatoria: _ordem, minCaracteresObservacao: _minimo, ordemRespostasAleatoria: _respostas, visualizacaoApp: _visualizacao, tipoPreenchimento: _preenchimento, usuarios: _usuarios, gruposDeUsuarios: _grupos, ...linha }) => ({
      ...linha,
      foto_obrigatoria: fotoObrigatoria,
      quantidade_de_assinaturas: quantidadeDeAssinaturas,
    })),
    error: null,
  };
  respostas.modelos_checklist_grupos = {
    data: [
      { modelo_id: 2, grupo_site_id: 10 },
      { modelo_id: 3, grupo_site_id: 10 },
      { modelo_id: 2, grupo_site_id: 20 },
    ],
    error: null,
  };
});

describe("lerModelosDoSite", () => {
  it("traz se o modelo exige foto em todas as perguntas (0091) e quantas assinaturas (0092)", async () => {
    respostas.modelos_checklist_grupos = { data: [{ modelo_id: 4, grupo_site_id: 10 }], error: null };
    respostas.sites = { data: { grupo_site_id: 10 }, error: null };

    expect(await lerModelosDoSite({ visitaId: null, siteId: 5 })).toEqual({ ok: true, modelos: [FROTA] });
  });

  it("pelo site (\"Ver sites\"), devolve os modelos do grupo dele", async () => {
    respostas.sites = { data: { grupo_site_id: 10 }, error: null };

    expect(await lerModelosDoSite({ visitaId: null, siteId: 5 })).toEqual({ ok: true, modelos: [GERAL, LIMPEZA] });
    expect(filtros).toContainEqual(["sites", "id", 5]);
  });

  it("pela visita, chega ao grupo pelo site da visita", async () => {
    respostas.visitas = { data: { sites: { grupo_site_id: 20 } }, error: null };

    expect(await lerModelosDoSite({ visitaId: 81, siteId: null })).toEqual({ ok: true, modelos: [GERAL] });
    expect(filtros).toContainEqual(["visitas", "id", 81]);
  });

  it("grupo sem modelo cai no padrao", async () => {
    respostas.sites = { data: { grupo_site_id: 99 }, error: null };

    expect(await lerModelosDoSite({ visitaId: null, siteId: 5 })).toEqual({ ok: true, modelos: [PADRAO] });
  });

  it("site que nao voltou (RLS, apagado) e erro, e nao o padrao", async () => {
    respostas.sites = { data: null, error: null };

    expect(await lerModelosDoSite({ visitaId: null, siteId: 5 })).toEqual({
      ok: false,
      erro: "Não foi possível carregar o checklist deste site.",
    });
  });

  it("falha na leitura dos modelos e erro", async () => {
    respostas.sites = { data: { grupo_site_id: 10 }, error: null };
    respostas.modelos_checklist = { data: null, error: { message: "rede" } };

    expect((await lerModelosDoSite({ visitaId: null, siteId: 5 })).ok).toBe(false);
  });

  it("sem nem o padrao na resposta e erro -- o padrao existe sempre", async () => {
    respostas.sites = { data: { grupo_site_id: 99 }, error: null };
    respostas.modelos_checklist = { data: [GERAL], error: null };

    expect((await lerModelosDoSite({ visitaId: null, siteId: 5 })).ok).toBe(false);
  });
});

describe("lerPerguntasDoModelo", () => {
  it("recorta pelo modelo e so as ativas, com o tipo de resposta", async () => {
    respostas.perguntas_checklist = {
      data: [
        { id: 11, ordem: 1, texto: "Extintores?", tipo_resposta: "CNA" },
        { id: 12, ordem: 2, texto: "Dúvidas com o RH?", tipo_resposta: "SN" },
      ],
      error: null,
    };

    const resultado = await lerPerguntasDoModelo(3);

    expect(resultado.erro).toBeNull();
    expect(resultado.perguntas.map((p) => p.tipoResposta)).toEqual(["CNA", "SN"]);
    expect(filtros).toContainEqual(["perguntas_checklist", "modelo_id", 3]);
    expect(filtros).toContainEqual(["perguntas_checklist", "ativo", true]);
  });

  it("traduz o erro do PostgREST", async () => {
    respostas.perguntas_checklist = { data: null, error: { message: "x" } };

    expect(await lerPerguntasDoModelo(3)).toEqual({
      perguntas: [],
      erro: "Não foi possível carregar as perguntas do checklist.",
    });
  });
});

describe("sem sinal: a copia do aparelho", () => {
  const copia = {
    gruposDosSites: { "5": 10 },
    modelos: [PADRAO, GERAL, LIMPEZA],
    ligacoes: [{ modelo_id: 3, grupo_site_id: 10 }],
    perguntas: { "3": [{ id: 7, ordem: 1, texto: "Uniforme", tipoResposta: "CNA" }] },
  };

  it("modelos e perguntas saem da copia quando o servidor falha", async () => {
    respostas.sites = { data: null, error: { message: "FetchError: Network request failed" } };
    respostas.perguntas_checklist = { data: null, error: { message: "FetchError: Network request failed" } };
    guardada.copia = copia;

    expect(await lerModelosDoSite({ visitaId: null, siteId: 5 })).toEqual({ ok: true, modelos: [LIMPEZA] });
    expect(await lerPerguntasDoModelo(3)).toEqual({ perguntas: copia.perguntas["3"], erro: null });
  });

  it("com sinal vale o servidor, mesmo havendo copia", async () => {
    respostas.sites = { data: { grupo_site_id: 10 }, error: null };
    guardada.copia = { ...copia, ligacoes: [] };

    expect(await lerModelosDoSite({ visitaId: null, siteId: 5 })).toEqual({ ok: true, modelos: [GERAL, LIMPEZA] });
  });
});

describe("quem responde (0125)", () => {
  beforeEach(() => {
    sessao.perfilId = "u1";
    respostas.modelos_checklist_grupos_usuarios = {
      data: [
        { modelo_id: 2, grupo_usuario_id: 19 },
        { modelo_id: 3, grupo_usuario_id: 19 },
      ],
      error: null,
    };
  });

  it("no grupo dos modelos, ve os dois; o recorte e pelo proprio perfil", async () => {
    respostas.sites = { data: { grupo_site_id: 10 }, error: null };
    respostas.grupos_usuarios_membros = { data: [{ grupo_id: 19 }], error: null };

    const resultado = await lerModelosDoSite({ visitaId: null, siteId: 5 });

    expect(resultado.ok && resultado.modelos.map((m) => m.id)).toEqual([2, 3]);
    expect(filtros).toContainEqual(["grupos_usuarios_membros", "profile_id", "u1"]);
  });

  it("fora do grupo: a mensagem de nada liberado, sem cair na copia antiga", async () => {
    respostas.sites = { data: { grupo_site_id: 10 }, error: null };
    respostas.grupos_usuarios_membros = { data: [], error: null };
    guardada.copia = {
      gruposDosSites: { "5": 10 },
      modelos: [GERAL],
      ligacoes: [{ modelo_id: 2, grupo_site_id: 10 }],
      perguntas: {},
    };

    expect(await lerModelosDoSite({ visitaId: null, siteId: 5 })).toEqual({ ok: false, erro: ERRO_SEM_LIBERACAO });
  });
});
