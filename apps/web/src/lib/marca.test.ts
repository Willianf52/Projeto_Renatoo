import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { MARCA, PORTAL_DA_MARCA, TITULO_DO_PORTAL, tituloDaPagina } from "./marca";

const SRC = fileURLToPath(new URL("..", import.meta.url));

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return arquivos(caminho);
    return /\.(ts|tsx)$/.test(nome) && !/\.test\.tsx?$/.test(nome) ? [caminho] : [];
  });
}

/** Tira comentarios: a marca citada em documentacao nao aparece na tela. */
function semComentarios(codigo: string): string {
  return codigo
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .filter((linha) => !/^\s*\/\//.test(linha))
    .join("\n");
}

describe("marca da empresa num lugar so (30/11/2026)", () => {
  it("os nomes derivados usam a marca", () => {
    expect(TITULO_DO_PORTAL).toBe(`${MARCA.nome} - ${MARCA.nomeDoPortal}`);
    expect(PORTAL_DA_MARCA).toBe(`${MARCA.nomeDoPortal} ${MARCA.nome}`);
    expect(tituloDaPagina("Termos de Uso")).toBe(`Termos de Uso - ${MARCA.nome}`);
  });

  // Guarda: para vender a outra empresa, troca-se `lib/marca.ts`. Um nome
  // escrito direto em outro arquivo ficaria para tras sem ninguem perceber.
  it("nenhum arquivo do portal escreve a marca direto, fora de lib/marca.ts", () => {
    const proibidos = [MARCA.nome, MARCA.organizacaoNaHierarquia, MARCA.dominio, MARCA.logo, MARCA.razaoSocial];
    const achados = arquivos(SRC)
      .filter((caminho) => !caminho.endsWith(join("lib", "marca.ts")))
      .flatMap((caminho) => {
        const codigo = semComentarios(readFileSync(caminho, "utf8"));
        return proibidos.filter((p) => codigo.includes(p)).map((p) => `${relative(SRC, caminho)}: "${p}"`);
      });
    expect(achados).toEqual([]);
  });
});
