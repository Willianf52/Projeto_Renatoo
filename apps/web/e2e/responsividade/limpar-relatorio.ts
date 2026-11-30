import { rmSync } from "node:fs";

/**
 * globalSetup do playwright.leve.config.ts (30/11/2026): roda uma vez, no
 * processo principal, antes de qualquer worker. Apaga as linhas da rodada
 * anterior para o relatorio da varredura nao misturar duas rodadas.
 */
export default function limparRelatorio() {
  rmSync("test-results/responsividade-linhas.jsonl", { force: true });
}
