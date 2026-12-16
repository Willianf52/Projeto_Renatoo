import { describe, expect, it } from "vitest";
import { itensDaLista, listaDeIds, listaDeUuids, paramsDaUrl, querystringCompleta } from "./filtros-multiplos";

const U1 = "e0560000-0000-0000-0000-00000000000a";
const U2 = "e0560000-0000-0000-0000-00000000000b";

describe("listaDeIds", () => {
  it("junta os ids repetidos por virgula, sem repetir", () => {
    expect(listaDeIds(["3", "7", "3"])).toBe("3,7");
  });
  it("um id so continua igual", () => {
    expect(listaDeIds("5")).toBe("5");
  });
  it("aceita a lista ja junta e ignora o que nao e id", () => {
    expect(listaDeIds("1,abc,2")).toBe("1,2");
    expect(listaDeIds(["abc", ""])).toBeUndefined();
    expect(listaDeIds(undefined)).toBeUndefined();
  });
});

describe("listaDeUuids", () => {
  it("so uuids validos", () => {
    expect(listaDeUuids([U1, "x", U2])).toBe(`${U1},${U2}`);
    expect(listaDeUuids("x")).toBeUndefined();
  });
});

describe("itensDaLista", () => {
  it("separa a lista", () => {
    expect(itensDaLista("1,2")).toEqual(["1", "2"]);
    expect(itensDaLista(undefined)).toEqual([]);
  });
});

describe("querystringCompleta", () => {
  it("leva todos os valores repetidos e pula os de `sem`", () => {
    expect(querystringCompleta({ sites: ["1", "2"], pagina: "3", evento: "" }, ["pagina"])).toBe("?sites=1&sites=2");
    expect(querystringCompleta({})).toBe("");
  });
});

describe("paramsDaUrl", () => {
  it("guarda os repetidos em lista", () => {
    expect(paramsDaUrl(new URLSearchParams("sites=1&sites=2&evento=4"))).toEqual({ sites: ["1", "2"], evento: "4" });
  });
});
