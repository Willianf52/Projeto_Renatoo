import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { criarQrcodeAutomatico } = await import("./qrcode-automatico");

type Erro = { code: string } | null;

/** Cliente falso: `codigos` e o que ja existe; `errosDoInsert`, um por tentativa. */
function cliente(codigos: string[], errosDoInsert: Erro[] = []) {
  const inseridos: Array<Record<string, unknown>> = [];
  const existentes = [...codigos];
  const supabase = {
    from: () => ({
      select: () => ({
        like: () => ({
          order: () => ({
            range: () => Promise.resolve({ data: existentes.map((codigo) => ({ codigo })), error: null }),
          }),
        }),
      }),
      insert: (linha: Record<string, unknown>) => {
        inseridos.push(linha);
        const erro = errosDoInsert.shift() ?? null;
        // Quem pegou o numero antes: na proxima leitura ele ja existe.
        if (erro?.code === "23505") existentes.push(String(linha.codigo));
        return Promise.resolve({ error: erro });
      },
    }),
  };
  return { supabase: supabase as never, inseridos };
}

describe("criarQrcodeAutomatico", () => {
  it("cria o QR-Code com o proximo PL- numero, ativo, no site", async () => {
    const { supabase, inseridos } = cliente(["PL-10", "PL-327332", "TESTE-RONDA-1"]);

    const resultado = await criarQrcodeAutomatico(supabase, 472);

    expect(resultado.ok).toBe(true);
    expect(inseridos).toEqual([{ codigo: "PL-327333", site_id: 472, ativo: true }]);
  });

  it("codigo repetido por outro cadastro: tenta o numero seguinte", async () => {
    const { supabase, inseridos } = cliente(["PL-5"], [{ code: "23505" }]);

    const resultado = await criarQrcodeAutomatico(supabase, 1);

    expect(resultado.ok).toBe(true);
    expect(inseridos.map((l) => l.codigo)).toEqual(["PL-6", "PL-7"]);
  });

  it("outro erro (RLS): desiste na hora", async () => {
    const { supabase, inseridos } = cliente(["PL-5"], [{ code: "42501" }]);

    const resultado = await criarQrcodeAutomatico(supabase, 1);

    expect(resultado.ok).toBe(false);
    expect(inseridos).toHaveLength(1);
  });

  it("para depois de 3 codigos repetidos", async () => {
    const { supabase, inseridos } = cliente(["PL-5"], [{ code: "23505" }, { code: "23505" }, { code: "23505" }]);

    const resultado = await criarQrcodeAutomatico(supabase, 1);

    expect(resultado.ok).toBe(false);
    expect(inseridos).toHaveLength(3);
  });
});
