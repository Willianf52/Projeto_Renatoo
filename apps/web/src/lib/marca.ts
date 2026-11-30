/**
 * A marca da empresa dona desta instalacao, num lugar so (30/11/2026).
 *
 * Pedido do dono: o sistema deve ser vendido a outras empresas
 * (`docs/produto-para-outras-empresas.md`). Antes daqui, "Up Serviços" estava
 * escrito em ~20 arquivos (login, titulo da aba, topo do portal, rodape, 404,
 * paginas legais, PDF, e-mails). Para outra empresa, troca-se ESTE arquivo.
 *
 * Fora daqui, de proposito:
 *   - As imagens: `public/logo-up-servicos.png` (caminho em `logo`) e o logo
 *     embutido para papel e PDF (`LOGO_PARA_PAPEL_PNG_BASE64`).
 *   - As cores do tema (`globals.css`).
 *   - O app de campo: nome e icone vao dentro do APK (`apps/mobile/app.json`).
 *   - Os textos legais (termos, privacidade) usam o nome daqui, mas cada
 *     empresa deve revisa-los com o proprio juridico.
 *   - O remetente real dos e-mails vem da Vercel (`EMAIL_REMETENTE`).
 */
export const MARCA = {
  /** Nome curto, como aparece nas telas: "Up Serviços". */
  nome: "Up Serviços",
  /** Quem responde pelos dados (LGPD) e pelos termos. */
  razaoSocial: "Up Serviços Especializados",
  /** CNPJ do controlador; nulo enquanto nao for informado. */
  cnpj: null as string | null,
  /** Nome do produto web: "Portal Operacional". */
  nomeDoPortal: "Portal Operacional",
  /** Nome do app de campo nas lojas e no celular. */
  nomeDoApp: "Up Serviços Inspeção",
  /** Endereco do portal, citado nas paginas legais. */
  dominio: "portalupservicos.com.br",
  /** Topo da hierarquia de sites ("UP Serviços > Grupo > Site"), como no sistema de referencia. */
  organizacaoNaHierarquia: "UP Serviços",
  /** Texto da organizacao na barra superior do portal, copiado do sistema de referencia. */
  organizacaoNoTopo: "UP SERVIÇOS (SUPERVISÃO) - Nova (1876)",
  /** Logo da tela de entrada e do cabecalho de impressao (em `public/`). */
  logo: "/logo-up-servicos.png",
} as const;

/** "Up Serviços - Portal Operacional": titulo da aba do navegador. */
export const TITULO_DO_PORTAL = `${MARCA.nome} - ${MARCA.nomeDoPortal}`;

/** "Portal Operacional Up Serviços": como o portal se apresenta em e-mail e PDF. */
export const PORTAL_DA_MARCA = `${MARCA.nomeDoPortal} ${MARCA.nome}`;

/** "Pagina - Up Serviços": titulo da aba de uma pagina publica. */
export function tituloDaPagina(pagina: string): string {
  return `${pagina} - ${MARCA.nome}`;
}
