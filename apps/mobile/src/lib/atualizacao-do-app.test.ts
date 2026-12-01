import { beforeEach, describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({
  isEnabled: true,
  disponivel: false,
  nova: true,
  falhar: false,
  recarregou: false,
}));

vi.mock("expo-updates", () => ({
  get isEnabled() {
    return estado.isEnabled;
  },
  checkForUpdateAsync: async () => {
    if (estado.falhar) throw new Error("sem rede");
    return { isAvailable: estado.disponivel };
  },
  fetchUpdateAsync: async () => ({ isNew: estado.nova }),
  reloadAsync: async () => {
    estado.recarregou = true;
  },
}));

const { aplicarAtualizacao, buscarAtualizacao } = await import("./atualizacao-do-app");

beforeEach(() => {
  Object.assign(estado, { isEnabled: true, disponivel: false, nova: true, falhar: false, recarregou: false });
});

describe("atualizacao do app ao puxar a tela", () => {
  it("fora do APK (Expo Go) nao procura nada", async () => {
    estado.isEnabled = false;
    expect(await buscarAtualizacao()).toBe("indisponivel");
  });

  it("sem versao nova, nao oferece reiniciar", async () => {
    expect(await buscarAtualizacao()).toBe("sem-novidade");
  });

  it("com versao nova, baixa e avisa", async () => {
    estado.disponivel = true;
    expect(await buscarAtualizacao()).toBe("nova-baixada");
  });

  it("falha de rede nao vira erro na tela", async () => {
    estado.falhar = true;
    expect(await buscarAtualizacao()).toBe("sem-novidade");
  });

  it("aplicar reinicia o app", async () => {
    await aplicarAtualizacao();
    expect(estado.recarregou).toBe(true);
  });
});

describe("linhaDaAtualizacao (rodape, item 9 do app antigo)", () => {
  it("data, hora e o comeco do codigo da atualizacao em uso", async () => {
    const { linhaDaAtualizacao } = await import("./atualizacao-do-app");
    expect(
      linhaDaAtualizacao({
        updateId: "43a133d8-6c52-4315-bbbb-9071d1773f1f",
        createdAt: new Date(2026, 10, 22, 23, 30),
        isEmbeddedLaunch: false,
      }),
    ).toBe("Atualização: 22/11/2026 23:30 (43a133d8)");
  });

  it("rodando o que veio no APK: a da instalacao", async () => {
    const { linhaDaAtualizacao } = await import("./atualizacao-do-app");
    expect(linhaDaAtualizacao({ isEmbeddedLaunch: true })).toBe("Atualização: a da instalação");
  });

  it("sem data (Expo Go, desenvolvimento): nao mostra a linha", async () => {
    const { linhaDaAtualizacao } = await import("./atualizacao-do-app");
    expect(linhaDaAtualizacao({ isEmbeddedLaunch: false, createdAt: null })).toBeNull();
  });
});
