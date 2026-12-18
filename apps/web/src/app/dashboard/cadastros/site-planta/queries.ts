import { createClient } from "@/lib/supabase/server";
import { formatarDataHora } from "@/lib/data-hora";
import { montarHierarquiaDePerfis } from "@/lib/hierarquia-de-perfis";
import { niveisDoSite, ORGANIZACAO } from "@/lib/hierarquia-de-sites";
import { termoParaOr } from "@/lib/postgrest-escape";
import { LIMITE_EXPORTACAO, paginar, resultadoExportacao } from "@/lib/supabase/query-helpers";
import { filtroDeId, filtroDeUuid } from "@/lib/id-na-url";

export { LIMITE_EXPORTACAO };

// 10 por pagina, como no antigo (18/12/2026).
export const PAGE_SIZE = 10;

export type Situacao = "ativos" | "inativos" | "todos";

export type SiteFiltros = {
  busca?: string;
  grupoSite?: string;
  tipoServico?: string;
  responsavel?: string;
  situacao: Situacao;
  pagina: number;
};

export type SiteRow = {
  id: number;
  nome: string;
  sigla: string | null;
  regional: string | null;
  cidade: string | null;
  uf: string | null;
  // Migration 0025 -- de volta apos a remocao da 0022, so em `sites`.
  latitude: number | null;
  longitude: number | null;
  observacao: string | null;
  ativo: boolean;
  criado_em: string;
  grupo_site_id: number;
  tipo_servico_id: number | null;
  responsavel_id: string | null;
  // Migration 0021.
  site_superior_id: number | null;
  cep: string | null;
  endereco: string | null;
  numero: string | null;
  bairro: string | null;
  complemento: string | null;
  pais: string;
  raio_metros: number | null;
  cod_cliente: string | null;
  cod_posto: string | null;
  filial: string | null;
  info_adicional_1: string | null;
  info_adicional_2: string | null;
  emails_eventos: string[];
  emails_checklist: string[];
  // Migration 0129: so guardados (linha de e-mails da lista).
  emails_ocorrencias: string[];
  emails_fieldlab: string[];
  celulares_sms: string[];
  notificar_eventos: string[];
  responsavel_perda_id: string | null;
  responsavel_prevencao_id: string | null;
  tipo_intervencao: string | null;
  data_instalacao: string | null;
  dias_instalacao: number | null;
  data_desinstalacao: string | null;
  tipo_curva_id: number | null;
  recebe_visita: boolean;
  gerar_qrcode_automatico: boolean;
  gerar_registro_coletas: boolean;
  grupos_sites: { nome: string } | null;
  // Migration 0130: os grupos a mais (so cadastro).
  grupos_extras?: { grupo_site_id: number }[];
  tipos_servico: { nome: string } | null;
  responsavel: { nome_completo: string } | null;
  /** Caminho pelo Site Superior, da raiz ao proprio site (preenchido em
   * `getSites`/`getSitesParaExportar`, nao vem do banco). */
  hierarquia?: string[];
};

/**
 * A FK do responsavel precisa ir nomeada (`!responsavel_id`): `sites` aponta
 * para `profiles` duas vezes -- por `responsavel_id` e por `criado_por`. Sem
 * dizer qual, o PostgREST recusa a consulta inteira com PGRST201 em vez de
 * escolher uma, e a tela cai no error boundary sem renderizar linha nenhuma.
 *
 * Nada de comentario dentro desta string: ela vai crua na querystring do
 * PostgREST, que so tolera a remocao de espaco em branco feita pelo client.
 */
const COLUNAS = `
  id, nome, sigla, regional, cidade, uf, latitude, longitude, observacao, ativo, criado_em,
  site_superior_id, cep, endereco, numero, bairro, complemento, pais, raio_metros,
  cod_cliente, cod_posto, filial, info_adicional_1, info_adicional_2, emails_eventos,
  emails_checklist, notificar_eventos, responsavel_perda_id, responsavel_prevencao_id,
  emails_ocorrencias, emails_fieldlab, celulares_sms,
  tipo_intervencao, data_instalacao, dias_instalacao, data_desinstalacao, tipo_curva_id,
  recebe_visita, gerar_qrcode_automatico, gerar_registro_coletas,
  grupo_site_id, tipo_servico_id, responsavel_id,
  grupos_sites ( nome ),
  grupos_extras:sites_grupos_extras ( grupo_site_id ),
  tipos_servico ( nome ),
  responsavel:profiles!responsavel_id ( nome_completo )
`;

/**
 * "Todos" e opcao explicita, e "Ativos" e o default -- como no sistema de
 * referencia. A tela abre escondendo site desativado, que e ruido no dia a dia.
 *
 * O preco: para quem nao repara no filtro, "desativado" e "nao existe" ficam
 * parecidos. Dai "Todos" estar na lista e nao so o par Ativos/Inativos.
 */
export const SITUACAO_PADRAO: Situacao = "ativos";

export const SITUACOES = [
  { value: "ativos", label: "Ativos" },
  { value: "todos", label: "Todos" },
  { value: "inativos", label: "Inativos" },
];

/** Formato bruto do `searchParams` do Next -- cada chave pode vir repetida na
 * URL, daí o valor poder ser array. */
export type SearchParams = Record<string, string | string[] | undefined>;

export function primeiro(valor: string | string[] | undefined): string | undefined {
  return (Array.isArray(valor) ? valor[0] : valor) || undefined;
}

/**
 * Le os filtros da querystring. Exportada (nao so usada por `page.tsx`) para
 * as rotas de exportar em Excel/PDF lerem exatamente os mesmos filtros da
 * listagem, sem duplicar o mapeamento campo a campo -- mesmo arranjo de
 * `coletas-importadas/queries.ts`.
 */
export function extrairFiltros(params: SearchParams): SiteFiltros {
  const situacao = primeiro(params.situacao);

  return {
    busca: primeiro(params.busca),
    grupoSite: filtroDeId(primeiro(params.grupo_site)),
    tipoServico: filtroDeId(primeiro(params.tipo_servico)),
    responsavel: filtroDeUuid(primeiro(params.responsavel)),
    // Valor fora da lista cai no padrao em vez de virar filtro vazio: a URL e
    // editavel a mao, e `?situacao=xyz` mostrando tudo seria mentira silenciosa.
    situacao: SITUACOES.some((s) => s.value === situacao)
      ? (situacao as Situacao)
      : SITUACAO_PADRAO,
    pagina: Math.max(1, Number(primeiro(params.pagina)) || 1),
  };
}

/** Cabecalhos da tabela, sem a coluna "Ações" -- que so existe na tela.
 * Compartilhados com as duas rotas de exportacao. */
export const COLUNAS_EXPORTACAO = [
  "ID",
  "Regional",
  "Nome",
  "Sigla",
  "Lat/Long",
  "Hierarquia",
  "Observação",
  "Cidade",
  "UF",
  "Usuário",
  "Data Criação",
  "Status",
];

/**
 * Posicao da celula de Hierarquia dentro da linha.
 *
 * A tela renderiza a cadeia com separadores e destaque no ultimo nivel; a
 * exportacao leva o texto simples. Constante exportada, e nao numero solto em
 * `page.tsx`, porque ela so faz sentido junto da lista acima -- mexer na ordem
 * sem mexer aqui poria a cadeia na coluna errada.
 */
export const INDICE_HIERARQUIA = COLUNAS_EXPORTACAO.indexOf("Hierarquia");

/**
 * Posicao da celula de Lat/Long, pelo mesmo motivo do indice acima.
 *
 * A tela mostra um pino que abre o mapa naquele ponto, como o sistema de
 * referencia; a exportacao leva o par de numeros, que e o que serve numa
 * planilha. Site sem coordenada fica vazio nos dois lados -- e o caso real de
 * quem cadastrou a unidade antes de ir ate la.
 */
export const INDICE_LAT_LONG = COLUNAS_EXPORTACAO.indexOf("Lat/Long");

/** "-23.5, -46.6" para a planilha; vazio quando falta uma das duas pontas. */
export function formatarLatLong(site: Pick<SiteRow, "latitude" | "longitude">): string {
  return site.latitude !== null && site.longitude !== null ? `${site.latitude}, ${site.longitude}` : "";
}

// `ORGANIZACAO` mora em `lib/hierarquia-de-sites.ts` desde Registro de Eventos;
// re-exportada para quem ja importava daqui.
export { ORGANIZACAO };

/**
 * Busca livre em nome, sigla e cidade -- os tres campos por onde se procura
 * uma unidade na pratica. Coberta pelos indices trigram da migration 0012;
 * `ilike '%termo%'` nao usa btree comum.
 *
 * Mesmo padrao (e mesma ressalva de tipo) de `comBusca` em
 * `grupo-de-sites/queries.ts`: o cliente do Supabase aqui nao carrega o
 * generic `Database`, entao o builder do PostgREST nao expoe um tipo proprio
 * para "o mesmo builder de volta" depois do `.or()`.
 */
function comBusca<Q extends { or(filtro: string): unknown }>(query: Q, busca: string | undefined): Q {
  if (!busca) return query;

  const termo = termoParaOr(busca);
  const ramos = [
    `nome.ilike."%${termo}%"`,
    `sigla.ilike."%${termo}%"`,
    `cidade.ilike."%${termo}%"`,
    `regional.ilike."%${termo}%"`,
  ];

  // `id` e bigint: `ilike` nele nao existe, e mandar `id.eq.abc` faz o
  // PostgREST recusar a consulta inteira (22P02). Por isso o ramo do id so
  // entra quando o termo e so digito -- procurar por "439341" acha o site,
  // procurar por "Rafard" nem tenta.
  if (/^\d+$/.test(busca)) ramos.push(`id.eq.${busca}`);

  return query.or(ramos.join(",")) as Q;
}

/** `query: any` pelo mesmo motivo descrito em `coletas-importadas/queries.ts`:
 * reencadear tipado exigiria repetir cada metodo do builder na assinatura. */
function aplicarFiltros(query: any, filtros: Omit<SiteFiltros, "pagina">) {
  let q = comBusca(query, filtros.busca);

  // Grupo de Sites: fora daqui, em `doGrupo` -- o grupo pode ser o principal
  // ou um extra (0130), e a lista ja vem inteira para a ordem da arvore.
  if (filtros.tipoServico) q = q.eq("tipo_servico_id", filtros.tipoServico);
  if (filtros.responsavel) q = q.eq("responsavel_id", filtros.responsavel);

  // "todos" nao filtra -- e a unica das tres opcoes que nao vira clausula.
  if (filtros.situacao === "ativos") q = q.eq("ativo", true);
  if (filtros.situacao === "inativos") q = q.eq("ativo", false);

  return q;
}

/** Filtro "Grupo de Sites": o site entra se o grupo e o principal ou um dos
 * extras (0130), como no antigo, onde o site pode estar em varios grupos. */
export function doGrupo(rows: SiteRow[], grupoDoFiltro: string | undefined): SiteRow[] {
  if (!grupoDoFiltro) return rows;
  const grupo = Number(grupoDoFiltro);
  return rows.filter(
    (site) => site.grupo_site_id === grupo || (site.grupos_extras ?? []).some((g) => g.grupo_site_id === grupo),
  );
}

/** Linha minima de `sites` para montar o caminho pelo Site Superior. */
export type NoDaArvore = { id: number; nome: string; site_superior_id: number | null };

/**
 * Caminho de cada site pelo Site Superior, da raiz ao proprio site: "UP
 * Serviços", "Villa Flora", "Condomínio das Acacias". E a coluna Hierarquia e
 * a lista de Site Superior do antigo. Para em 10 niveis, para um ciclo
 * A > B > A nao travar a tela. Pura, para testar sem o Supabase.
 */
export function caminhosDosSites(nos: readonly NoDaArvore[]): Map<number, string[]> {
  const porId = new Map(nos.map((no) => [no.id, no]));
  const caminhos = new Map<number, string[]>();
  for (const no of nos) {
    const nomes = [no.nome];
    let atual = no.site_superior_id === null ? undefined : porId.get(no.site_superior_id);
    for (let i = 0; atual && i < 10; i += 1) {
      nomes.unshift(atual.nome);
      atual = atual.site_superior_id === null ? undefined : porId.get(atual.site_superior_id);
    }
    caminhos.set(no.id, nomes);
  }
  return caminhos;
}

/** Ordem do texto byte a byte, a mesma da lista de Site Superior do antigo
 * ("SICOOB VINHEDO" antes de "Sicoob Boituva"). */
function compararTexto(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Poe o caminho em cada linha e ordena pela arvore: cada site logo abaixo do
 * seu superior, em ordem alfabetica, desempate pelo id. Pura.
 */
export function ordenarPelaArvore(rows: SiteRow[], caminhos: Map<number, string[]>): SiteRow[] {
  return rows
    .map((site) => ({ ...site, hierarquia: caminhos.get(site.id) ?? [site.nome] }))
    .sort((a, b) => compararTexto(a.hierarquia.join(" -> "), b.hierarquia.join(" -> ")) || a.id - b.id);
}

async function getArvore(): Promise<Map<number, string[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("sites").select("id, nome, site_superior_id").range(0, 4999);
  if (error) throw error;
  return caminhosDosSites((data ?? []) as NoDaArvore[]);
}

/**
 * Lista da tela. A ordem e a da arvore (pelo Site Superior), que o PostgREST
 * nao sabe fazer: busca todas as linhas do filtro, ordena aqui e corta a
 * pagina. Sao algumas centenas de sites; se passar de milhares, a ordem vai
 * para uma funcao no banco.
 */
export async function getSites(filtros: SiteFiltros): Promise<{
  rows: SiteRow[];
  totalItems: number;
}> {
  const supabase = await createClient();

  const [resposta, caminhos] = await Promise.all([
    aplicarFiltros(supabase.from("sites").select(COLUNAS).range(0, 4999), filtros),
    getArvore(),
  ]);
  const { data, error } = resposta;
  if (error) throw error;

  const ordenadas = ordenarPelaArvore(doGrupo((data ?? []) as unknown as SiteRow[], filtros.grupoSite), caminhos);
  const { from, to } = paginar(filtros.pagina, PAGE_SIZE);
  return { rows: ordenadas.slice(from, to + 1), totalItems: ordenadas.length };
}

/**
 * Mesma consulta de `getSites`, sem paginacao -- para os botoes de exportar,
 * que precisam do resultado inteiro dentro do filtro, nao so a pagina atual.
 * Pede um a mais que o limite para saber se o resultado foi cortado.
 */
export async function getSitesParaExportar(
  filtros: Omit<SiteFiltros, "pagina">,
): Promise<{ rows: SiteRow[]; truncado: boolean }> {
  const supabase = await createClient();

  const [resposta, caminhos] = await Promise.all([
    aplicarFiltros(supabase.from("sites").select(COLUNAS).range(0, 4999), filtros),
    getArvore(),
  ]);
  const { data, error } = resposta;
  if (error) throw error;

  const ordenadas = ordenarPelaArvore(doGrupo((data ?? []) as unknown as SiteRow[], filtros.grupoSite), caminhos);
  return resultadoExportacao(ordenadas.slice(0, LIMITE_EXPORTACAO + 1));
}

export async function getSite(id: number): Promise<SiteRow | null> {
  const supabase = await createClient();

  const { data, error } = await supabase.from("sites").select(COLUNAS).eq("id", id).maybeSingle();

  if (error) throw error;
  return data as unknown as SiteRow | null;
}

export type Opcao = { value: string; label: string };

// `montarHierarquiaDeResponsaveis` morava aqui; virou `montarHierarquiaDePerfis`
// em `lib/hierarquia-de-perfis.ts` quando Grupo de Usuarios passou a precisar
// do mesmo algoritmo para o campo "Usuários". Reexportada com o nome antigo
// para nao obrigar quem ja importa daqui a mudar.
export { montarHierarquiaDePerfis as montarHierarquiaDeResponsaveis } from "@/lib/hierarquia-de-perfis";

/**
 * Listas para os selects, tanto do filtro quanto do formulario.
 *
 * Sem o recorte de `ativo` que `coletas-importadas/queries.ts` aplica: la as
 * opcoes filtram dado historico e um grupo desativado nao interessa mais;
 * aqui elas preenchem um cadastro que pode estar justamente sendo corrigido
 * para sair de um grupo desativado. Esconder a opcao impediria a correcao.
 */
export async function getOpcoes(): Promise<{
  gruposSites: Opcao[];
  tiposServico: Opcao[];
  responsaveis: Opcao[];
  tiposCurva: Opcao[];
}> {
  const supabase = await createClient();

  const [grupos, tipos, perfis, curvas] = await Promise.all([
    supabase.from("grupos_sites").select("id, nome").order("nome"),
    supabase.from("tipos_servico").select("id, nome").order("nome"),
    // `profiles` e recortado pelo RLS (migration 0006): um operador so enxerga
    // a propria linha. A lista fica curta para quem nao e gestao, o que e o
    // comportamento correto -- e quem nao e gestao tambem nao edita cadastro.
    //
    // Ordenado por nome ja aqui: `montarHierarquiaDePerfis` preserva a
    // ordem de entrada dentro de cada nivel, entao a arvore sai alfabetica
    // irmao a irmao sem precisar reordenar depois.
    supabase
      .from("profiles")
      .select("id, nome_completo, superior_id")
      .eq("ativo", true)
      .order("nome_completo"),
    supabase.from("tipos_curva").select("id, nome").eq("ativo", true).order("nome"),
  ]);

  return {
    gruposSites: (grupos.data ?? []).map((g) => ({ value: String(g.id), label: g.nome })),
    tiposServico: (tipos.data ?? []).map((t) => ({ value: String(t.id), label: t.nome })),
    responsaveis: montarHierarquiaDePerfis(perfis.data ?? []),
    tiposCurva: (curvas.data ?? []).map((c) => ({ value: String(c.id), label: c.nome })),
  };
}

/** Uma linha de `sites` para montar a lista de "Site Superior". */
export type SiteParaSuperior = { id: number; nome: string; site_superior_id: number | null; ativo: boolean };

/**
 * Opcoes de "Site Superior" como no sistema antigo (18/12/2026): o caminho
 * inteiro de cada site, "UP Serviços" na raiz e os demais como
 * "-> UP Serviços -> Villa Flora -> Condomínio das Acacias", na ordem do
 * caminho. So os sites ativos -- la sao os 253 ativos --, mais o superior
 * atual do site em edicao, se estiver inativo: sem ele o select cairia em
 * "Raiz" e salvar apagaria o vinculo sem ninguem pedir.
 *
 * A ordem compara o texto byte a byte, nao `localeCompare`: e a do antigo,
 * em que "SICOOB VINHEDO" vem antes de "Sicoob Boituva". O caminho para em
 * 10 niveis, para um ciclo A > B > A nao travar a tela.
 *
 * Pura, para testar sem o Supabase.
 */
export function montarOpcoesDeSuperior(sites: readonly SiteParaSuperior[], excluirId?: number): Opcao[] {
  const porId = new Map(sites.map((site) => [site.id, site]));
  const superiorAtual = excluirId !== undefined ? porId.get(excluirId)?.site_superior_id : undefined;

  const caminho = (site: SiteParaSuperior): string[] => {
    const nomes = [site.nome];
    let atual = site.site_superior_id === null ? undefined : porId.get(site.site_superior_id);
    for (let i = 0; atual && i < 10; i += 1) {
      nomes.unshift(atual.nome);
      atual = atual.site_superior_id === null ? undefined : porId.get(atual.site_superior_id);
    }
    return nomes;
  };

  return sites
    .filter((site) => site.id !== excluirId && (site.ativo || site.id === superiorAtual))
    .map((site) => {
      const nomes = caminho(site);
      return {
        value: String(site.id),
        label: nomes.length === 1 ? nomes[0] : `-> ${nomes.join(" -> ")}`,
        chave: nomes.join(" -> "),
      };
    })
    .sort((a, b) => (a.chave < b.chave ? -1 : a.chave > b.chave ? 1 : 0))
    .map(({ value, label }) => ({ value, label }));
}

/**
 * Candidatos a "Site Superior" (migration 0021). Exclui o proprio site em
 * edicao -- nenhum site e pai de si mesmo, e a action recusa esse caso de
 * qualquer forma. Le todos os sites (inclusive inativos) porque o caminho de
 * um ativo pode passar por um inativo.
 */
export async function getSitesParaSuperior(excluirId?: number): Promise<Opcao[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("sites").select("id, nome, site_superior_id, ativo");
  return montarOpcoesDeSuperior((data ?? []) as SiteParaSuperior[], excluirId);
}

/**
 * Coluna "Hierarquia": o caminho pelo Site Superior, como no antigo
 * (18/12/2026). Sem o caminho calculado (linha que nao passou por `getSites`),
 * cai na cadeia antiga organizacao > grupo > site.
 */
export function montarHierarquia(site: SiteRow): string[] {
  return site.hierarquia ?? niveisDoSite(site.grupos_sites?.nome, site.nome);
}

/** "17/03/2026 - 15:09 hs", o formato da coluna Data Criação do antigo. */
export function formatarDataDeCriacao(valor: string): string {
  const texto = formatarDataHora(valor);
  return texto ? `${texto.replace(", ", " - ")} hs` : "";
}

/** Colunas de texto da linha; a coluna "Ações" e montada na pagina. */
export function toTableRow(site: SiteRow): string[] {
  return [
    String(site.id),
    site.regional ?? "",
    site.nome,
    site.sigla ?? "",
    formatarLatLong(site),
    montarHierarquia(site).join(" → "),
    site.observacao ?? "",
    site.cidade ?? "",
    site.uf ?? "",
    // "Usuário" e o responsavel, como no antigo (o campo `usuario_id` do
    // formulario de la), e nao quem cadastrou: os sites importados mostravam
    // o nome de quem rodou a importacao (auditoria de paridade de 28/10/2026).
    site.responsavel?.nome_completo ?? "",
    formatarDataDeCriacao(site.criado_em),
    site.ativo ? "Ativo" : "Inativo",
  ];
}
