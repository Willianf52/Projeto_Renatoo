import {
  BarChartIcon,
  BuildingIcon,
  CarIcon,
  ClipboardListIcon,
  GridIcon,
  KeyIcon,
  MegaphoneIcon,
  PieChartIcon,
  PlusCircleIcon,
  PrinterIcon,
  QrCodeIcon,
  SearchIcon,
  SitemapIcon,
  SlidersIcon,
  UserIcon,
  UsersIcon,
} from "./icons";

/**
 * As telas do painel, na ordem e com os nomes do menu do sistema de
 * referencia. Fonte unica para a `DashboardSidebar` e para os atalhos da
 * Pagina Principal (`app/dashboard/principal`), que lista exatamente estas
 * telas -- uma tela nova entra no menu e passa a poder virar atalho no mesmo
 * lugar.
 */

export type IconComponent = (props: { className?: string }) => React.ReactElement;

export type NavLink = {
  label: string;
  href: string;
  icon: IconComponent;
  /**
   * So aparece para o GESTOR, no menu e nos atalhos da Pagina Principal: as
   * telas que, no sistema de referencia, so existem no menu do GESTOR (issue
   * #209). Esconder aqui e so a vitrine: o portao de verdade e o `layout.tsx`
   * de cada pasta (`SomenteGestor`) e as policies do banco.
   */
  somenteGestor?: boolean;
  /**
   * So para quem acompanha o uso do portal (0118, hoje so o dono): "Uso do
   * Portal". Mesma logica de vitrine do `somenteGestor`; o portao e o
   * `layout.tsx` da tela e o RLS de `eventos_de_uso`.
   */
  somenteQuemAcompanhaOUso?: boolean;
  /**
   * So para a gestao (GESTOR e SUPERVISOR, `pode_ver_toda_operacao`): o
   * "Cumprimento de Metas de Visita" (30/11/2026). Vitrine; o portao e o
   * `layout.tsx` (`SomenteGestao`).
   */
  somenteGestao?: boolean;
  /**
   * So onde o plano da instalacao tem limite (0136): "Plano e Uso" some no
   * Ilimitado (30/12/2026). Vitrine; o portao e o `layout.tsx`
   * (`SomenteComPlanoLimitado`).
   */
  somenteComPlanoLimitado?: boolean;
};

/** O que decide os itens do menu de quem esta logado. */
export type AcessosDoMenu = {
  ehGestor: boolean;
  veTodaAOperacao: boolean;
  veUsoDoPortal: boolean;
  vePlanoEUso: boolean;
};

/** Sub-secao dentro de um item do menu, como "Relatorios" dentro de
 * "Inspecoes" -- um segundo nivel de agrupamento, com seu proprio toggle. */
export type NavGroup = {
  label: string;
  icon: IconComponent;
  items: NavLink[];
};

export type NavChild = NavLink | NavGroup;

/**
 * Secao de primeiro nivel. Com `href`, e um link direto (a "Pagina
 * Principal", como no sistema de referencia); sem, abre os `children`.
 */
export type NavItem = {
  label: string;
  icon: IconComponent;
  href?: string;
  /** `href` fora do painel (o WhatsApp do Suporte): abre em outra aba e nao
   * vira atalho da Pagina Principal. */
  externo?: boolean;
  children: NavChild[];
};

/**
 * "Suporte", como no sistema de referencia (auditoria de 12/10/2026): la sao
 * dois links do fornecedor antigo; aqui, o atendimento por WhatsApp que o
 * dono definiu.
 *
 * O endereco vem de `NEXT_PUBLIC_URL_SUPORTE` (Vercel), e nao do codigo: o
 * repositorio e publico, e o numero nao precisa ficar no GitHub. Sem a
 * variavel -- ou com algo que nao seja https --, o item some, em vez de
 * aparecer como link morto.
 */
export function itemDoSuporte(url: string | undefined): NavItem | null {
  const endereco = url?.trim();
  if (!endereco || !/^https:\/\/\S+$/.test(endereco)) return null;
  return { label: "Suporte", icon: UserIcon, href: endereco, externo: true, children: [] };
}

// Literal `process.env.NEXT_PUBLIC_...`: e assim que o Next troca pelo valor
// no build do bundle do navegador (a sidebar e client component).
const SUPORTE = itemDoSuporte(process.env.NEXT_PUBLIC_URL_SUPORTE);

export const isGroup = (child: NavChild): child is NavGroup => "items" in child;

export const NAV_ITEMS: NavItem[] = [
  { label: "Página Principal", href: "/dashboard/principal", icon: GridIcon, children: [] },
  {
    label: "Cadastros",
    icon: PlusCircleIcon,
    children: [
      { label: "Grupo de Sites", href: "/dashboard/cadastros/grupo-de-sites", icon: SitemapIcon },
      { label: "Site / Planta", href: "/dashboard/cadastros/site-planta", icon: BuildingIcon },
      { label: "Usuários", href: "/dashboard/cadastros/usuarios", icon: UserIcon },
      {
        label: "Grupo de Usuários",
        href: "/dashboard/cadastros/grupo-de-usuarios",
        icon: UsersIcon,
      },
      // Cliente, Setores, Tipos de Alerta de Panico e Tipos de Curva (0085 e
      // 0086) sairam do menu a pedido do dono (05/11/2026). As telas e os dados
      // continuam: a configuracao do Cliente (minimo de caracteres, e-mails) e
      // as listas do Cadastro de Eventos seguem valendo; so nao ha atalho.
      { label: "QR-Code", href: "/dashboard/cadastros/qr-code", icon: QrCodeIcon },
      // Pedido do gestor (17/11/2026, 0104): frota com km e revisao.
      { label: "Veículos", href: "/dashboard/cadastros/veiculos", icon: CarIcon },
      { label: "Metas de Visita", href: "/dashboard/cadastros/metas-de-visita", icon: ClipboardListIcon },
      // Pedido do gestor (22/11/2026, 0111): maquinas e a lista de acessorios e produtos de cada site.
      { label: "Máquinas", href: "/dashboard/cadastros/maquinas", icon: SlidersIcon },
      { label: "Acessórios e Produtos", href: "/dashboard/cadastros/acessorios-e-produtos", icon: ClipboardListIcon },
      // No lugar do Google Analytics (27/11/2026): soma de `eventos_de_uso` (0117).
      // So para quem acompanha o uso (0118, pedido do dono em 27/11/2026).
      {
        label: "Uso do Portal",
        href: "/dashboard/cadastros/uso-do-portal",
        icon: BarChartIcon,
        somenteQuemAcompanhaOUso: true,
      },
      // Pedido do dono (29/12/2026, 0135): plano contratado e uso. So o GESTOR.
      {
        label: "Plano e Uso",
        href: "/dashboard/cadastros/plano-e-uso",
        icon: BarChartIcon,
        somenteGestor: true,
        somenteComPlanoLimitado: true,
      },
      { label: "Trocar Senha", href: "/dashboard/cadastros/trocar-senha", icon: KeyIcon },
    ],
  },
  {
    label: "Inspeções",
    icon: SearchIcon,
    children: [
      {
        label: "Coletas Importadas",
        href: "/dashboard/inspecoes/coletas-importadas",
        icon: ClipboardListIcon,
      },
      {
        label: "Relatórios",
        icon: PrinterIcon,
        items: [
          {
            label: "Visitas de Supervisão",
            href: "/dashboard/inspecoes/relatorios/visitas-de-supervisao",
            icon: PieChartIcon,
          },
          {
            label: "Registro das Rondas Por Tempo de Permanência",
            href: "/dashboard/inspecoes/relatorios/registro-de-rondas",
            icon: ClipboardListIcon,
          },
          {
            label: "Ranking de Inspeções",
            href: "/dashboard/inspecoes/relatorios/ranking-de-inspecoes",
            icon: BarChartIcon,
          },
          {
            label: "Mapa de Quantidade de Locais Inspecionados",
            href: "/dashboard/inspecoes/relatorios/mapa-de-locais-inspecionados",
            icon: ClipboardListIcon,
          },
          {
            label: "Quantidade de Horas por Usuário",
            href: "/dashboard/inspecoes/relatorios/horas-por-usuario",
            icon: ClipboardListIcon,
          },
          {
            label: "Inspeções com Início e Fim de Visita",
            href: "/dashboard/inspecoes/relatorios/inspecoes-inicio-fim-visita",
            icon: ClipboardListIcon,
          },
          // Pedido do dono (30/11/2026, 0119): quem nao cumpriu as metas de visita.
          {
            label: "Cumprimento de Metas de Visita",
            href: "/dashboard/inspecoes/relatorios/cumprimento-de-metas",
            icon: ClipboardListIcon,
            somenteGestao: true,
          },
        ],
      },
    ],
  },
  {
    label: "Eventos",
    icon: MegaphoneIcon,
    children: [
      // Ordem do menu do GESTOR na referencia (issue #209). O Painel ja
      // existia (0063/0064), mas so se chegava a ele pela lupa do Registro de
      // Eventos.
      {
        label: "Painel de Eventos",
        href: "/dashboard/eventos/painel-de-eventos",
        icon: ClipboardListIcon,
        // So o item do menu: a tela segue aberta ao SUPERVISOR pela lupa do
        // Registro de Eventos, como no sistema de referencia, porque ele
        // analisa e finaliza ocorrencias (0064).
        somenteGestor: true,
      },
      {
        label: "Cadastro de Eventos",
        href: "/dashboard/eventos/cadastro-de-eventos",
        icon: MegaphoneIcon,
        somenteGestor: true,
      },
      {
        label: "Registrar Evento",
        href: "/dashboard/eventos/registrar-evento",
        icon: PlusCircleIcon,
        somenteGestor: true,
      },
      {
        label: "Tipos de Análise",
        href: "/dashboard/eventos/tipos-de-analise",
        icon: SlidersIcon,
        somenteGestor: true,
      },
      {
        label: "Tipos de Classificação",
        href: "/dashboard/eventos/tipos-de-classificacao",
        icon: SlidersIcon,
        somenteGestor: true,
      },
      {
        label: "Relatórios",
        icon: PrinterIcon,
        items: [
          {
            label: "Registro de Eventos",
            href: "/dashboard/eventos/relatorios/registro-de-eventos",
            icon: ClipboardListIcon,
          },
          {
            label: "Mapa de Eventos",
            href: "/dashboard/eventos/relatorios/mapa-de-eventos",
            icon: BarChartIcon,
          },
          {
            label: "Mapa de Eventos por Site",
            href: "/dashboard/eventos/relatorios/mapa-de-eventos-por-site",
            icon: BarChartIcon,
          },
          {
            label: "Eventos por Site",
            href: "/dashboard/eventos/relatorios/eventos-por-site",
            icon: BarChartIcon,
          },
          {
            label: "Gráficos de Eventos",
            href: "/dashboard/eventos/relatorios/graficos-de-eventos",
            icon: PieChartIcon,
          },
          {
            label: "Tempo Médio de Resolução das Não Conformidades",
            href: "/dashboard/eventos/relatorios/tempo-medio-resolucao-nao-conformidades",
            icon: BarChartIcon,
          },
          {
            label: "Ranking das Não Conformidades",
            href: "/dashboard/eventos/relatorios/ranking-nao-conformidades",
            icon: BarChartIcon,
          },
          {
            label: "Analítico de Eventos",
            href: "/dashboard/eventos/relatorios/analitico-de-eventos",
            icon: ClipboardListIcon,
            somenteGestor: true,
          },
          {
            label: "Gráficos por Classificação",
            href: "/dashboard/eventos/relatorios/graficos-por-classificacao",
            icon: BarChartIcon,
            somenteGestor: true,
          },
        ],
      },
    ],
  },
  {
    label: "ChecklistLab",
    icon: ClipboardListIcon,
    children: [
      // "Responder Novo Checklist", antes do Historico, com o nome e a posicao do
      // sistema de referencia. So do GESTOR desde 06/11/2026, a pedido do dono.
      // Desde 13/11/2026 abre o Historico, como la (ver novo-checklist/page.tsx).
      {
        label: "Responder Novo Checklist",
        href: "/dashboard/checklistlab/novo-checklist",
        icon: ClipboardListIcon,
        somenteGestor: true,
      },
      {
        label: "Histórico de Checklist",
        href: "/dashboard/checklistlab/historico-de-checklist",
        icon: ClipboardListIcon,
      },
      // Agendas de checklist (0084), na posicao do sistema de referencia.
      {
        label: "Agendamentos",
        href: "/dashboard/checklistlab/agendamentos",
        icon: ClipboardListIcon,
        somenteGestor: true,
      },
      {
        label: "Relatórios",
        icon: PrinterIcon,
        items: [
          {
            label: "Analítico por Checklist",
            href: "/dashboard/checklistlab/relatorios/analitico-por-checklist",
            icon: ClipboardListIcon,
            somenteGestor: true,
          },
          {
            label: "Indicadores por Site",
            href: "/dashboard/checklistlab/relatorios/indicadores-por-site",
            icon: PieChartIcon,
            somenteGestor: true,
          },
          {
            label: "Detalhamento do Checklist",
            href: "/dashboard/checklistlab/relatorios/detalhamento-do-checklist",
            icon: BarChartIcon,
            somenteGestor: true,
          },
        ],
      },
      // O editor voltou em 16/10/2026 (issue #209, revendo a decisao de 01/10
      // que tirou as telas na #155), no lugar e com os nomes da referencia.
      // As perguntas de cada checklist abrem pela linha dele em Criar Checklist.
      {
        label: "Administração",
        icon: SlidersIcon,
        items: [
          {
            label: "Criar Checklist",
            href: "/dashboard/checklistlab/modelos",
            icon: ClipboardListIcon,
            somenteGestor: true,
          },
          {
            label: "Criar Agenda",
            href: "/dashboard/checklistlab/agendas",
            icon: ClipboardListIcon,
            somenteGestor: true,
          },
          {
            label: "Grupo Perguntas",
            href: "/dashboard/checklistlab/grupo-perguntas",
            icon: GridIcon,
            somenteGestor: true,
          },
        ],
      },
    ],
  },
  ...(SUPORTE ? [SUPORTE] : []),
];

/**
 * A rota do item ou qualquer rota ABAIXO dela (`/novo`, `/[id]/editar`,
 * `/export/pdf`). Com o limite de segmento, e nao `startsWith` puro: sem ele
 * `/mapa-de-eventos-por-site` comeca com `/mapa-de-eventos`, e abrir o
 * primeiro marcava os dois itens no menu.
 *
 * `pathname` so existe depois da hidratacao: na casca estatica ele e null e
 * nenhum item aparece marcado.
 */
export const naRota = (pathname: string | null, href: string) =>
  pathname !== null && (pathname === href || pathname.startsWith(`${href}/`));

/** Uma tela que pode virar atalho: o link e a secao do menu onde ela mora. */
export type TelaDoMenu = NavLink & { secao: string };

/**
 * Todas as telas do menu, achatadas, na ordem do menu. A "Pagina Principal"
 * e a propria secao, como no sistema de referencia.
 */
export const TELAS_DO_MENU: TelaDoMenu[] = NAV_ITEMS.filter((item) => !item.externo).flatMap((item) => [
  ...(item.href ? [{ label: item.label, href: item.href, icon: item.icon, secao: item.label }] : []),
  ...item.children.flatMap((child) =>
    isGroup(child)
      ? child.items.map((link) => ({ ...link, secao: item.label }))
      : [{ ...child, secao: item.label }],
  ),
]);

const visivel = (link: NavLink, acessos: AcessosDoMenu) =>
  (acessos.ehGestor || !link.somenteGestor) &&
  (acessos.veTodaAOperacao || !link.somenteGestao) &&
  (acessos.veUsoDoPortal || !link.somenteQuemAcompanhaOUso) &&
  (acessos.vePlanoEUso || !link.somenteComPlanoLimitado);

/**
 * O menu de quem esta logado: sem os itens `somenteGestor` para quem nao e
 * GESTOR, e sem o subgrupo que ficar vazio (a "Administracao" do ChecklistLab).
 * Uma secao de primeiro nivel nunca some: as que tem item de GESTOR tambem tem
 * itens de todos.
 */
export function itensDoMenu(itens: NavItem[], acessos: AcessosDoMenu): NavItem[] {
  if (acessos.ehGestor && acessos.veTodaAOperacao && acessos.veUsoDoPortal && acessos.vePlanoEUso) return itens;
  return itens.map((item) => ({
    ...item,
    children: item.children.flatMap((child): NavChild[] => {
      if (!isGroup(child)) return visivel(child, acessos) ? [child] : [];
      const items = child.items.filter((link) => visivel(link, acessos));
      return items.length > 0 ? [{ ...child, items }] : [];
    }),
  }));
}

/** As telas que podem virar atalho na Pagina Principal de quem esta logado. */
export function telasDoMenu(acessos: AcessosDoMenu): TelaDoMenu[] {
  return TELAS_DO_MENU.filter((tela) => visivel(tela, acessos));
}
