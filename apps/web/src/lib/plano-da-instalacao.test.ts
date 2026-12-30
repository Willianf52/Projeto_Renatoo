import { beforeEach, describe, expect, it, vi } from "vitest";

const { gestorMock, rpcMock } = vi.hoisted(() => ({ gestorMock: vi.fn(), rpcMock: vi.fn() }));

vi.mock("@/lib/permissoes", () => ({ podeAdministrarUsuarios: gestorMock }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc: rpcMock }) }));

import { vePlanoEUso } from "./plano-da-instalacao";

const LINHA = {
  plan_id: "empresarial",
  plan_name: "Empresarial",
  status: "ATIVA",
  current_period_end: "2027-01-01",
  extra_users: 0,
  extra_storage_gb: 0,
  active_users: 16,
  users_limit: 25,
  inspections_month: 0,
  inspections_limit: 3500,
  storage_bytes: 0,
  storage_limit_bytes: 1,
  unlimited: false,
};

beforeEach(() => {
  gestorMock.mockReset().mockResolvedValue(true);
  rpcMock.mockReset().mockResolvedValue({ data: [LINHA], error: null });
});

describe("vePlanoEUso", () => {
  it("aparece para o GESTOR onde o plano tem limite", async () => {
    expect(await vePlanoEUso()).toBe(true);
  });

  it("some no plano Ilimitado", async () => {
    rpcMock.mockResolvedValue({ data: [{ ...LINHA, plan_id: "ilimitado", unlimited: true }], error: null });
    expect(await vePlanoEUso()).toBe(false);
  });

  it("some para quem nao e GESTOR, sem nem perguntar ao banco", async () => {
    gestorMock.mockResolvedValue(false);
    expect(await vePlanoEUso()).toBe(false);
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("some quando o plano nao pode ser lido", async () => {
    rpcMock.mockResolvedValue({ data: null, error: { message: "fora" } });
    expect(await vePlanoEUso()).toBe(false);
  });
});
