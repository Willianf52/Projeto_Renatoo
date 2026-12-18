import { describe, expect, it } from "vitest";
import { carregarCidades, ESTADOS_DO_BRASIL } from "./estados-e-cidades";

describe("estados e cidades", () => {
  it("27 estados na ordem do nome, como a lista do antigo", () => {
    expect(ESTADOS_DO_BRASIL.map((e) => e.sigla).join(",")).toBe(
      "AC,AL,AP,AM,BA,CE,DF,ES,GO,MA,MT,MS,MG,PA,PB,PR,PE,PI,RJ,RN,RS,RO,RR,SC,SP,SE,TO",
    );
  });

  it("todo estado tem cidades; SP tem as 645, em ordem sem acento", async () => {
    const cidades = await carregarCidades();
    for (const { sigla } of ESTADOS_DO_BRASIL) expect(cidades[sigla]?.length).toBeGreaterThan(0);
    expect(cidades.SP).toHaveLength(645);
    expect(cidades.SP.slice(0, 4)).toEqual(["Adamantina", "Adolfo", "Aguaí", "Águas da Prata"]);
    expect(cidades.SP).toContain("Boituva");
    expect(cidades.SP).toContain("São Paulo");
  });
});
