import { expect, test } from "@playwright/test";
import { MOTIVO_SEM_STACK, SESSAO_DO_GESTOR, STACK_LOCAL, sufixoUnico } from "./suporte/ambiente";

/**
 * Cadastro de Site / Planta e de QR code, da tela ao banco e de volta.
 *
 * O que os testes de `actions.test.ts` nao alcancam: eles provam a action com
 * o cliente Supabase mockado. Aqui a action roda com o token real da sessao do
 * GESTOR, a policy de INSERT (0012/0032 para sites, 0015 para QR) decide de
 * verdade, e a listagem relida depois do `redirect` e a prova de que a linha
 * entrou -- e de que o RLS de leitura deixa a mesma pessoa ve-la.
 *
 * Os nomes levam sufixo unico: o stack local de quem roda duas vezes seguidas
 * nao e zerado, e a busca precisa achar a linha desta execucao, nao a da
 * anterior.
 */

test.describe("Cadastros de site e QR code", () => {
  test.skip(!STACK_LOCAL, MOTIVO_SEM_STACK);
  test.use({ storageState: SESSAO_DO_GESTOR });

  test("site cadastrado pela tela aparece na listagem", async ({ page }) => {
    const nome = `Site E2E ${sufixoUnico()}`;

    await page.goto("/dashboard/cadastros/site-planta?novo=1");
    // O formulario abre dentro da lista, que tem filtros com rotulos parecidos.
    // O "*" dos obrigatorios entra no texto do rotulo: os de nome exato vao
    // pelo papel, que ignora o asterisco (aria-hidden).
    const form = page.locator("form").filter({ has: page.getByRole("button", { name: "Salvar" }) });

    await form.getByRole("textbox", { name: "Regional", exact: true }).fill("SP");
    await form.getByLabel("Nome do Site").fill(nome);
    await form.getByLabel("Nome abreviado do site").fill("E2E");
    // Grupo de Sites e de varias escolhas (0130): marca um e fecha a lista.
    await form.getByRole("button", { name: "Grupo de Sites", exact: true }).click();
    await form.getByRole("option", { name: "Rede Bom Preço" }).click();
    await page.keyboard.press("Escape");
    // Obrigatorios como no antigo: responsavel, Perda, Prevencao e Status.
    await form.getByLabel("Responsável").selectOption({ index: 1 });
    await form.getByLabel("Perda").selectOption({ index: 1 });
    await form.getByLabel("Prevenção").selectOption({ index: 1 });
    await form.getByLabel("Status").selectOption("ativo");
    // UF e Cidade sao listas com busca; a Cidade so mostra as do estado.
    await form.getByRole("button", { name: "UF", exact: true }).click();
    await page.getByRole("option", { name: "São Paulo", exact: true }).click();
    await form.getByRole("button", { name: "Cidade", exact: true }).click();
    await form.getByLabel("Buscar cidade").fill("Campinas");
    await page.getByRole("option", { name: "Campinas", exact: true }).click();
    await page.getByRole("button", { name: "Salvar" }).click();

    // O `?salvo=1` do redirect vira toast e sai da URL (`AvisoDeSalvo`).
    await expect(page.getByRole("status").filter({ hasText: "Site salvo com sucesso." })).toBeVisible();
    await expect(page).toHaveURL("/dashboard/cadastros/site-planta");

    await page.goto(`/dashboard/cadastros/site-planta?busca=${encodeURIComponent(nome)}`);
    const linha = page.getByRole("row").filter({ hasText: nome });
    await expect(linha).toHaveCount(1);
    await expect(linha).toContainText("SP");
    await expect(linha).toContainText("Campinas");
  });

  test("site sem grupo e recusado sem sair do formulario", async ({ page }) => {
    await page.goto("/dashboard/cadastros/site-planta?novo=1");
    // O formulario abre dentro da lista, que tem filtros com rotulos parecidos.
    // O "*" dos obrigatorios entra no texto do rotulo: os de nome exato vao
    // pelo papel, que ignora o asterisco (aria-hidden).
    const form = page.locator("form").filter({ has: page.getByRole("button", { name: "Salvar" }) });

    // Todos os obrigatorios menos o grupo: quem recusa e o servidor, porque a
    // lista de varias escolhas nao tem `required` do navegador.
    await form.getByRole("textbox", { name: "Regional", exact: true }).fill("SP");
    await form.getByLabel("Nome do Site").fill(`Site sem grupo ${sufixoUnico()}`);
    await form.getByLabel("Nome abreviado do site").fill("E2E");
    await form.getByLabel("Responsável").selectOption({ index: 1 });
    await form.getByLabel("Perda").selectOption({ index: 1 });
    await form.getByLabel("Prevenção").selectOption({ index: 1 });
    await form.getByLabel("Status").selectOption("ativo");
    await form.getByRole("button", { name: "UF", exact: true }).click();
    await page.getByRole("option", { name: "São Paulo", exact: true }).click();
    await form.getByRole("button", { name: "Cidade", exact: true }).click();
    await form.getByLabel("Buscar cidade").fill("Campinas");
    await page.getByRole("option", { name: "Campinas", exact: true }).click();
    await page.getByRole("button", { name: "Salvar" }).click();

    await expect(form.getByRole("alert")).toHaveText("Selecione o grupo de sites.");
    await expect(page).toHaveURL("/dashboard/cadastros/site-planta?novo=1");
  });

  test("QR code cadastrado pela tela aparece na listagem, amarrado ao site", async ({ page }) => {
    const codigo = `QR-E2E-${sufixoUnico().toUpperCase()}`;

    await page.goto("/dashboard/cadastros/qr-code/novo");

    await page.getByLabel("Código").fill(codigo);
    await page.getByLabel("Site / Planta").selectOption({ label: "Loja Ipiranga" });
    await page.getByLabel("Finalidade").fill("Doca de carga");
    await page.getByRole("button", { name: "Salvar" }).click();

    await expect(page.getByRole("status").filter({ hasText: "QR code salvo com sucesso." })).toBeVisible();
    await expect(page).toHaveURL("/dashboard/cadastros/qr-code");

    await page.goto(`/dashboard/cadastros/qr-code?busca=${encodeURIComponent(codigo)}`);
    const linha = page.getByRole("row").filter({ hasText: codigo });
    await expect(linha).toHaveCount(1);
    await expect(linha).toContainText("Loja Ipiranga");
    await expect(linha).toContainText("Doca de carga");
  });

  test("QR code com espaco no codigo e recusado com a mensagem da action", async ({ page }) => {
    await page.goto("/dashboard/cadastros/qr-code/novo");

    await page.getByLabel("Código").fill("QR COM ESPACO");
    await page.getByLabel("Site / Planta").selectOption({ label: "Loja Ipiranga" });
    await page.getByRole("button", { name: "Salvar" }).click();

    await expect(page.locator('p[role="alert"]')).toContainText("sem espaços");
    await expect(page).toHaveURL("/dashboard/cadastros/qr-code/novo");
    // O formulario volta com o que foi digitado, nao em branco.
    await expect(page.getByLabel("Código")).toHaveValue("QR COM ESPACO");
  });
});
