import { expect, test } from "@playwright/test";
import { MOTIVO_SEM_STACK, SESSAO_DO_GESTOR, STACK_LOCAL } from "./suporte/ambiente";

/**
 * Calendario e listas abrem inteiros, por cima da pagina (23/12/2026).
 *
 * Os quadros tem `overflow-hidden` e cortavam o painel quando ele passava da
 * borda. `toBeInViewport({ ratio: 1 })` mede o que de fato aparece, ja com o
 * corte dos pais; `toBeVisible` passaria mesmo com o calendario escondido.
 */
test.describe("Paineis dos campos", () => {
  test.skip(!STACK_LOCAL, MOTIVO_SEM_STACK);
  test.use({ storageState: SESSAO_DO_GESTOR });

  test("Metas de Visita: o calendario do Inicio aparece inteiro e troca a data", async ({ page }) => {
    await page.goto("/dashboard/cadastros/metas-de-visita");
    await page.getByRole("button", { name: /^Início:/ }).click();

    const calendario = page.getByRole("dialog", { name: "Calendário: Início" });
    await expect(calendario).toBeInViewport({ ratio: 1 });
    await calendario.getByRole("button", { name: "20", exact: true }).click();
    await expect(calendario).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Início:/ })).toContainText("20/");
  });

  test("relatorio sem dados: a lista abre inteira, com o cursor na busca", async ({ page }) => {
    await page.goto("/dashboard/checklistlab/relatorios/indicadores-por-site");
    const campo = page.locator('main [aria-haspopup="listbox"]').first();
    await campo.click();

    const busca = page.getByRole("textbox", { name: /^Buscar em/ });
    await expect(busca).toBeFocused();
    await expect(page.getByRole("listbox")).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Escape");
    await expect(page.getByRole("listbox")).toHaveCount(0);
  });
});
