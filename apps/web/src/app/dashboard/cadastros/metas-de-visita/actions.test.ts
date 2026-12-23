import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpcMock } = vi.hoisted(() => ({
  rpcMock: vi.fn(async (): Promise<{ data: unknown; error: { code: string } | null }> => ({ data: "criada", error: null })),
}));

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(async () => ({ rpc: rpcMock })) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { encerrarMeta, salvarMeta } = await import("./actions");

const PESSOA = "11111111-1111-4111-8111-111111111111";

function formulario(campos: Record<string, string>) {
  const dados = new FormData();
  for (const [chave, valor] of Object.entries(campos)) dados.set(chave, valor);
  return dados;
}

const VALIDO = { usuario_id: PESSOA, site_id: "7", periodo: "SEMANAL", quantidade: "3", inicia_em: "2026-12-01" };

beforeEach(() => {
  rpcMock.mockReset();
  rpcMock.mockResolvedValue({ data: "criada", error: null });
});

describe("salvarMeta (0120)", () => {
  it("grava pela funcao do banco, numa chamada so", async () => {
    expect(await salvarMeta({}, formulario(VALIDO))).toEqual({ ok: "Meta cadastrada." });
    expect(rpcMock).toHaveBeenCalledWith("salvar_meta_de_visita", {
      p_usuario_id: PESSOA,
      p_site_id: 7,
      p_periodo: "SEMANAL",
      p_quantidade: 3,
      p_inicia_em: "2026-12-01",
    });
  });

  it("a troca avisa que o historico da anterior continua", async () => {
    rpcMock.mockResolvedValue({ data: "trocada", error: null });
    const r = await salvarMeta({}, formulario(VALIDO));
    expect(r.ok).toMatch(/anterior foi encerrada/);
  });

  it("sem permissao vira mensagem, e formulario invalido nao chega ao banco", async () => {
    rpcMock.mockResolvedValue({ data: null, error: { code: "42501" } });
    expect(await salvarMeta({}, formulario(VALIDO))).toMatchObject({ erro: "Você não tem permissão para cadastrar metas." });

    rpcMock.mockClear();
    expect(await salvarMeta({}, formulario({ ...VALIDO, quantidade: "0" }))).toMatchObject({
      erro: "A meta deve ser de 1 a 200 visitas.",
    });
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("o erro devolve o que a pessoa preencheu, para o formulario nao voltar vazio", async () => {
    const r = await salvarMeta({}, formulario({ ...VALIDO, quantidade: "0" }));
    expect(r.valores).toEqual({
      usuarioId: VALIDO.usuario_id,
      siteId: VALIDO.site_id,
      periodo: VALIDO.periodo,
      quantidade: "0",
      iniciaEm: VALIDO.inicia_em,
    });
  });

  it("depois de salvar nao devolve valores: o formulario volta limpo", async () => {
    const r = await salvarMeta({}, formulario(VALIDO));
    expect(r.valores).toBeUndefined();
  });
});

describe("encerrarMeta (0120)", () => {
  it("chama a funcao de encerrar, que guarda o historico", async () => {
    await encerrarMeta(formulario({ id: "12" }));
    expect(rpcMock).toHaveBeenCalledWith("encerrar_meta_de_visita", { p_id: 12 });
  });

  it("id invalido nao chega ao banco", async () => {
    await encerrarMeta(formulario({ id: "abc" }));
    expect(rpcMock).not.toHaveBeenCalled();
  });
});
