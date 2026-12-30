import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  isGroup,
  itemDoSuporte,
  itensDoMenu,
  naRota,
  NAV_ITEMS,
  TELAS_DO_MENU,
  telasDoMenu,
} from "./telas-do-menu";

const MAPA = "/dashboard/eventos/relatorios/mapa-de-eventos";

describe("naRota", () => {
  it("marca a propria rota do item", () => {
    expect(naRota(MAPA, MAPA)).toBe(true);
  });

  it("marca as rotas abaixo dela (export, novo, editar)", () => {
    expect(naRota(`${MAPA}/export/pdf`, MAPA)).toBe(true);
  });

  it("nao marca outra rota que so comeca com o mesmo texto", () => {
    // O bug: abrir "Mapa de Eventos por Site" marcava "Mapa de Eventos" junto.
    expect(naRota(`${MAPA}-por-site`, MAPA)).toBe(false);
  });

  it("nao marca nada antes da hidratacao (pathname nulo)", () => {
    expect(naRota(null, MAPA)).toBe(false);
  });
});

describe("itemDoSuporte", () => {
  it("vira link externo com o endereco da variavel", () => {
    expect(itemDoSuporte(" https://wa.me/5500000000000 ")).toMatchObject({
      label: "Suporte",
      href: "https://wa.me/5500000000000",
      externo: true,
    });
  });

  it("some sem variavel, ou com endereco que nao e https", () => {
    expect(itemDoSuporte(undefined)).toBeNull();
    expect(itemDoSuporte("   ")).toBeNull();
    expect(itemDoSuporte("http://wa.me/5500000000000")).toBeNull();
    expect(itemDoSuporte("javascript:alert(1)")).toBeNull();
  });
});

describe("TELAS_DO_MENU", () => {
  it("nao inclui link externo: atalho da Pagina Principal e so tela do painel", () => {
    expect(TELAS_DO_MENU.every((tela) => tela.href.startsWith("/dashboard/"))).toBe(true);
  });
});

/** Todos os links de um menu, achatados. */
const hrefsDo = (itens: typeof NAV_ITEMS) =>
  itens.flatMap((item) =>
    item.children.flatMap((child) => (isGroup(child) ? child.items : [child]).map((link) => link.href)),
  );

const SEM_ACESSO = { ehGestor: false, veTodaAOperacao: false, veUsoDoPortal: false, vePlanoEUso: false };

const DO_GESTOR = TELAS_DO_MENU.filter((tela) => tela.somenteGestor).map((tela) => tela.href);

describe("telas so do GESTOR (issue #209)", () => {
  it("sao as telas do menu do GESTOR na referencia", () => {
    expect(DO_GESTOR).toEqual([
      // Plano e Uso (0135, 29/12/2026): so o GESTOR le o uso do plano.
      "/dashboard/cadastros/plano-e-uso",
      "/dashboard/eventos/painel-de-eventos",
      "/dashboard/eventos/cadastro-de-eventos",
      "/dashboard/eventos/registrar-evento",
      "/dashboard/eventos/tipos-de-analise",
      "/dashboard/eventos/tipos-de-classificacao",
      "/dashboard/eventos/relatorios/analitico-de-eventos",
      "/dashboard/eventos/relatorios/graficos-por-classificacao",
      // So do GESTOR desde 06/11/2026, a pedido do dono.
      "/dashboard/checklistlab/novo-checklist",
      "/dashboard/checklistlab/agendamentos",
      "/dashboard/checklistlab/relatorios/analitico-por-checklist",
      "/dashboard/checklistlab/relatorios/indicadores-por-site",
      "/dashboard/checklistlab/relatorios/detalhamento-do-checklist",
      "/dashboard/checklistlab/modelos",
      "/dashboard/checklistlab/agendas",
      "/dashboard/checklistlab/grupo-perguntas",
    ]);
  });

  it("o GESTOR ve o menu inteiro", () => {
    const gestor = { ehGestor: true, veTodaAOperacao: true, veUsoDoPortal: false, vePlanoEUso: true };
    expect(hrefsDo(itensDoMenu(NAV_ITEMS, gestor))).toEqual(
      hrefsDo(NAV_ITEMS).filter((href) => href !== "/dashboard/cadastros/uso-do-portal"),
    );
    expect(telasDoMenu(gestor)).toEqual(TELAS_DO_MENU.filter((tela) => !tela.somenteQuemAcompanhaOUso));
  });

  it("os demais nao veem nenhuma delas, nem no menu nem nos atalhos", () => {
    const menu = hrefsDo(itensDoMenu(NAV_ITEMS, SEM_ACESSO));
    const atalhos = telasDoMenu(SEM_ACESSO).map((tela) => tela.href);
    for (const href of DO_GESTOR) {
      expect(menu).not.toContain(href);
      expect(atalhos).not.toContain(href);
    }
    // E o resto do menu continua la.
    expect(menu).toContain("/dashboard/eventos/relatorios/registro-de-eventos");
    expect(menu).toContain("/dashboard/checklistlab/historico-de-checklist");
  });

  it("subgrupo que fica vazio some (a Administracao do ChecklistLab), a secao nao", () => {
    const checklistlab = itensDoMenu(NAV_ITEMS, SEM_ACESSO).find((item) => item.label === "ChecklistLab");
    expect(checklistlab?.children.map((child) => child.label)).toEqual(["Histórico de Checklist"]);
  });

  // Esconder do menu e so vitrine. O portao e o `layout.tsx` da pasta.
  // O Painel de Eventos fica de fora de proposito: o SUPERVISOR chega a ele
  // pela lupa do Registro de Eventos para analisar e finalizar (0064).
  it.each(DO_GESTOR.filter((href) => !href.endsWith("/painel-de-eventos")))(
    "%s tem o portao SomenteGestor no layout",
    (href) => {
      const layout = fileURLToPath(new URL(`../../app${href}/layout.tsx`, import.meta.url));
      expect(existsSync(layout)).toBe(true);
      expect(readFileSync(layout, "utf8")).toContain("<SomenteGestor>");
    },
  );
});

// Pedido do dono (27/11/2026, 0118): "Uso do Portal" so para quem acompanha o
// uso, nem os outros GESTORES veem.
describe("Uso do Portal so para quem acompanha o uso", () => {
  const USO = "/dashboard/cadastros/uso-do-portal";

  it("e a unica tela com essa marca", () => {
    expect(TELAS_DO_MENU.filter((tela) => tela.somenteQuemAcompanhaOUso).map((tela) => tela.href)).toEqual([USO]);
  });

  it("aparece so para quem acompanha, seja ou nao GESTOR", () => {
    expect(hrefsDo(itensDoMenu(NAV_ITEMS, { ehGestor: true, veTodaAOperacao: true, veUsoDoPortal: false, vePlanoEUso: false }))).not.toContain(USO);
    expect(hrefsDo(itensDoMenu(NAV_ITEMS, SEM_ACESSO))).not.toContain(USO);
    expect(hrefsDo(itensDoMenu(NAV_ITEMS, { ehGestor: true, veTodaAOperacao: true, veUsoDoPortal: true, vePlanoEUso: false }))).toContain(USO);
    expect(telasDoMenu({ ehGestor: false, veTodaAOperacao: false, veUsoDoPortal: true, vePlanoEUso: false }).map((tela) => tela.href)).toContain(USO);
  });

  it("o layout tem o portao proprio", () => {
    const layout = fileURLToPath(new URL(`../../app${USO}/layout.tsx`, import.meta.url));
    expect(readFileSync(layout, "utf8")).toContain("<SomenteQuemAcompanhaOUso>");
  });
});

// Pedido do dono (30/12/2026, 0136): na instalacao com o plano Ilimitado a tela
// nao aparece para ninguem; nas empresas clientes, continua para o GESTOR.
describe("Plano e Uso so onde o plano tem limite", () => {
  const PLANO = "/dashboard/cadastros/plano-e-uso";
  const gestor = { ehGestor: true, veTodaAOperacao: true, veUsoDoPortal: true };

  it("e a unica tela com essa marca", () => {
    expect(TELAS_DO_MENU.filter((tela) => tela.somenteComPlanoLimitado).map((tela) => tela.href)).toEqual([PLANO]);
  });

  it("some do menu e dos atalhos do GESTOR no Ilimitado, e so ela", () => {
    const acessos = { ...gestor, vePlanoEUso: false };
    expect(hrefsDo(itensDoMenu(NAV_ITEMS, acessos))).toEqual(hrefsDo(NAV_ITEMS).filter((href) => href !== PLANO));
    expect(telasDoMenu(acessos).map((tela) => tela.href)).not.toContain(PLANO);
  });

  it("aparece para o GESTOR com plano limitado, e nunca para os demais", () => {
    expect(hrefsDo(itensDoMenu(NAV_ITEMS, { ...gestor, vePlanoEUso: true }))).toContain(PLANO);
    expect(hrefsDo(itensDoMenu(NAV_ITEMS, { ...SEM_ACESSO, vePlanoEUso: true }))).not.toContain(PLANO);
  });

  it("o layout tem o portao proprio", () => {
    const layout = fileURLToPath(new URL(`../../app${PLANO}/layout.tsx`, import.meta.url));
    expect(readFileSync(layout, "utf8")).toContain("<SomenteComPlanoLimitado>");
  });
});

// Pedido do dono (30/11/2026, 0119): o relatorio de cumprimento das metas e da
// gestao, GESTOR e SUPERVISOR; os demais nao veem.
describe("Cumprimento de Metas de Visita so para a gestao", () => {
  const METAS = "/dashboard/inspecoes/relatorios/cumprimento-de-metas";

  it("e a unica tela com essa marca", () => {
    expect(TELAS_DO_MENU.filter((tela) => tela.somenteGestao).map((tela) => tela.href)).toEqual([METAS]);
  });

  it("aparece para GESTOR e SUPERVISOR, e nao para os demais", () => {
    const supervisor = { ehGestor: false, veTodaAOperacao: true, veUsoDoPortal: false, vePlanoEUso: false };
    expect(hrefsDo(itensDoMenu(NAV_ITEMS, supervisor))).toContain(METAS);
    expect(telasDoMenu(supervisor).map((tela) => tela.href)).toContain(METAS);
    expect(hrefsDo(itensDoMenu(NAV_ITEMS, SEM_ACESSO))).not.toContain(METAS);
    expect(telasDoMenu(SEM_ACESSO).map((tela) => tela.href)).not.toContain(METAS);
  });

  it("o layout tem o portao da gestao", () => {
    const layout = fileURLToPath(new URL(`../../app${METAS}/layout.tsx`, import.meta.url));
    expect(readFileSync(layout, "utf8")).toContain("<SomenteGestao>");
  });
});
