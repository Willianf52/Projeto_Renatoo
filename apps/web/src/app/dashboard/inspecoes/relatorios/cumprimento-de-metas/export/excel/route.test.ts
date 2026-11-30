import { beforeEach, describe, expect, it, vi } from "vitest";

const { podeMock, cumprimentoMock } = vi.hoisted(() => ({
  podeMock: vi.fn(async () => true),
  cumprimentoMock: vi.fn(async () => ({
    linhas: [
      { pessoa: "Bia", usuarioId: "x", lugar: "Loja", periodo: "DIARIA", inicio: "2026-11-05", ultimoDia: "2026-11-05", meta: 2, feitas: 1, cumpriu: false },
    ],
    pessoas: [],
  })),
}));

vi.mock("@/lib/permissoes", () => ({ podeVerTodaAOperacao: podeMock }));
vi.mock("../../queries", async (original) => ({
  ...(await original<typeof import("../../queries")>()),
  getCumprimento: cumprimentoMock,
}));

const { GET } = await import("./route");

const pedido = (query = "") =>
  new Request(`http://localhost/dashboard/inspecoes/relatorios/cumprimento-de-metas/export/excel${query}`);

beforeEach(() => {
  podeMock.mockResolvedValue(true);
  cumprimentoMock.mockClear();
});

describe("Exportar para Excel do Cumprimento de Metas", () => {
  it("quem nao e da gestao recebe 403 e nada e consultado", async () => {
    podeMock.mockResolvedValue(false);
    expect((await GET(pedido())).status).toBe(403);
    expect(cumprimentoMock).not.toHaveBeenCalled();
  });

  it("periodo invalido recebe 400", async () => {
    expect((await GET(pedido("?data_inicial=2026-11-29&data_final=2026-11-01"))).status).toBe(400);
  });

  it("devolve o CSV com o periodo no nome", async () => {
    const resposta = await GET(pedido("?data_inicial=2026-11-01&data_final=2026-11-29"));
    expect(resposta.headers.get("Content-Disposition")).toBe(
      'attachment; filename="cumprimento-de-metas-2026-11-01-a-2026-11-29.csv"',
    );
    expect(await resposta.text()).toContain('"Bia";"Loja";"Diário";"05/11/2026";"2";"1";"Não cumpriu"');
  });
});
