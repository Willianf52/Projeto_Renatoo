import { describe, expect, it } from "vitest";
import { proximoCodigoPl } from "./proximo-codigo";

describe("proximoCodigoPl", () => {
  it("o seguinte ao maior PL-numero, pelo numero e nao pela ordem do texto", () => {
    expect(proximoCodigoPl(["PL-001", "PL-327332", "PL-286700", "PL-99999"])).toBe("PL-327333");
  });

  it("ignora codigos de outro formato", () => {
    expect(proximoCodigoPl(["TESTE-RONDA-9", "PL-12A", "PL-10"])).toBe("PL-11");
  });

  it("sem nenhum PL ainda, comeca no 1", () => {
    expect(proximoCodigoPl([])).toBe("PL-1");
  });
});
