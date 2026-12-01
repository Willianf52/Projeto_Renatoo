import { describe, expect, it, vi } from "vitest";

vi.mock("./supabase", () => ({ supabase: {} }));

import { dataBr, datasDoPeriodo, statusDoAgendamento } from "./agendados-e-respondidos";

describe("datasDoPeriodo", () => {
  const hoje = new Date(2026, 10, 4, 10, 0, 0);

  it("hoje: o proprio dia", () => {
    expect(datasDoPeriodo("hoje", hoje)).toEqual({ inicio: "2026-11-04", fim: "2026-11-04" });
  });

  it("proximos 7 dias", () => {
    expect(datasDoPeriodo("proximos7", hoje)).toEqual({ inicio: "2026-11-04", fim: "2026-11-11" });
  });

  it("ultimos 15 dias, atravessando o mes", () => {
    expect(datasDoPeriodo("ultimos15", hoje)).toEqual({ inicio: "2026-10-20", fim: "2026-11-04" });
  });
});

describe("dataBr e statusDoAgendamento", () => {
  it("formata sem fuso", () => {
    expect(dataBr("2026-11-04")).toBe("04/11/2026");
  });

  it("status desconhecido vira Agendado", () => {
    expect(statusDoAgendamento("ATRASADO")).toBe("ATRASADO");
    expect(statusDoAgendamento("OUTRO")).toBe("AGENDADO");
  });
});

describe("escolher datas (item 7 do app antigo)", () => {
  it("poe as barras enquanto digita", async () => {
    const { mascaraDeData } = await import("./agendados-e-respondidos");
    expect(mascaraDeData("0")).toBe("0");
    expect(mascaraDeData("0112")).toBe("01/12");
    expect(mascaraDeData("01122026")).toBe("01/12/2026");
    expect(mascaraDeData("01/12/20269")).toBe("01/12/2026");
  });

  it("le dd/mm/aaaa e recusa data que nao existe", async () => {
    const { dataDigitada } = await import("./agendados-e-respondidos");
    expect(dataDigitada("01/12/2026")).toBe("2026-12-01");
    expect(dataDigitada("31/02/2026")).toBeNull();
    expect(dataDigitada("1/12/2026")).toBeNull();
  });

  it("intervalo: fim antes do inicio e mais de um ano sao recusados", async () => {
    const { intervaloDigitado } = await import("./agendados-e-respondidos");
    expect(intervaloDigitado("01/12/2026", "08/12/2026")).toEqual({
      ok: true,
      intervalo: { inicio: "2026-12-01", fim: "2026-12-08" },
    });
    expect(intervaloDigitado("08/12/2026", "01/12/2026")).toEqual({ ok: false, erro: "A data final vem antes da inicial." });
    expect(intervaloDigitado("01/01/2026", "05/01/2027")).toEqual({ ok: false, erro: "Escolha um intervalo de até um ano." });
    expect(intervaloDigitado("xx", "01/12/2026")).toEqual({ ok: false, erro: "Data inicial inválida. Use dd/mm/aaaa." });
  });
});
