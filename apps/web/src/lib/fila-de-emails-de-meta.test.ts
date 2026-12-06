import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const enviar = vi.fn();
const configuracao = vi.fn();
vi.mock("@/lib/resend", () => ({
  enviarEmailDeOcorrencia: (...args: unknown[]) => enviar(...args),
  configuracaoDoRemetente: () => configuracao(),
}));
vi.mock("@/lib/log", () => ({ erro: vi.fn() }));
vi.mock("@/lib/configuracao-do-cliente", () => ({
  lerConfiguracaoDoCliente: async () => null,
  remetenteComNome: (remetente: string) => remetente,
}));

const { montarEmailDeMeta, processarFilaDeEmailsDeMeta } = await import("./fila-de-emails-de-meta");

type Linha = { id: number; destinatario: string; assunto: string; corpo: string };

const LINHA: Linha = {
  id: 7,
  destinatario: "gestor@x.test",
  assunto: "Metas de visita: 1 pessoa não cumpriu a meta",
  corpo: "O prazo terminou e estas pessoas não cumpriram a meta de visitas:\n\nAna:\n  - Posto: 0 de 1 visitas (dia 06/12/2026)",
};

/** Banco falso: so o que a fila usa -- rpc, update ... eq, select ... eq. */
function bancoFalso(lote: Linha[], tentativas = 1) {
  const updates: { id: number; dados: Record<string, unknown> }[] = [];
  const rpc = vi.fn(async () => ({ data: lote, error: null }));
  const from = () => ({
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { tentativas }, error: null }) }) }),
    update: (dados: Record<string, unknown>) => ({
      eq: async (_coluna: string, id: number) => {
        updates.push({ id, dados });
        return { error: null };
      },
    }),
  });
  return { admin: { rpc, from } as never, rpc, updates };
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 1000 });
  enviar.mockReset();
  configuracao.mockReturnValue({ remetente: "Teste <t@x>", somente: null });
});

describe("montarEmailDeMeta", () => {
  it("acrescenta o link do Cumprimento de Metas e o rodape, sem travessao", () => {
    const { assunto, texto } = montarEmailDeMeta({ assunto: "Meta\r\nBcc: x", corpo: LINHA.corpo, origem: "https://portal.test" });
    expect(assunto).toBe("Meta Bcc: x");
    expect(texto).toContain("https://portal.test/dashboard/inspecoes/relatorios/cumprimento-de-metas");
    expect(texto.startsWith("O prazo terminou")).toBe(true);
    expect(texto).not.toMatch(/[—–]/);
  });
  it("o alerta do vigia leva o rodape do vigia e o endereco do portal", () => {
    const { texto } = montarEmailDeMeta({ assunto: "Alerta", corpo: "Backup atrasado.", origem: "https://portal.test", tipo: "ALERTA" });
    expect(texto).toContain("vigia");
    expect(texto).toContain("Portal: https://portal.test");
    expect(texto).not.toContain("cumprimento-de-metas");
    expect(texto).not.toMatch(/[—–]/);
  });
});

describe("processarFilaDeEmailsDeMeta", () => {
  it("envia com chave de idempotencia e marca ENVIADO", async () => {
    enviar.mockResolvedValue("re_1");
    const { admin, rpc, updates } = bancoFalso([LINHA]);

    const resultado = await processarFilaDeEmailsDeMeta(admin, "https://portal.test", "req");

    expect(resultado).toEqual({ enviados: 1, falhas: 0 });
    expect(rpc).toHaveBeenCalledWith("reservar_emails_de_meta", { p_limite: 20, p_somente: undefined });
    expect(enviar.mock.calls[0][0]).toMatchObject({ para: "gestor@x.test", chave: "meta-email-7", assunto: LINHA.assunto });
    expect(updates[0]).toMatchObject({ id: 7, dados: { status: "ENVIADO", id_externo: "re_1" } });
  });

  it("falha volta para a fila ate a terceira tentativa", async () => {
    enviar.mockRejectedValue(new Error("limite"));
    const { admin, updates } = bancoFalso([LINHA], 1);
    expect(await processarFilaDeEmailsDeMeta(admin, "https://portal.test", "req")).toEqual({ enviados: 0, falhas: 1 });
    expect(updates[0].dados).toMatchObject({ status: "PENDENTE", erro: "limite" });

    const terceira = bancoFalso([LINHA], 3);
    await processarFilaDeEmailsDeMeta(terceira.admin, "https://portal.test", "req");
    expect(terceira.updates[0].dados).toMatchObject({ status: "FALHOU" });
  });

  it("em modo de teste sem dono configurado nao reserva nada", async () => {
    configuracao.mockReturnValue({ remetente: "Teste <t@x>", somente: [] });
    const { admin, rpc } = bancoFalso([LINHA]);
    expect(await processarFilaDeEmailsDeMeta(admin, "https://portal.test", "req")).toEqual({ enviados: 0, falhas: 0 });
    expect(rpc).not.toHaveBeenCalled();
  });
});
