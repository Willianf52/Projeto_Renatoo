import { cache, Suspense } from "react";
import { idNaUrl } from "@/lib/id-na-url";
import { createClient } from "@/lib/supabase/server";
import { AnexosDoSite } from "./AnexosDoSite";
import { BotaoDuplicarSite } from "./BotaoDuplicarSite";
import { LinhaDeEmailsDoSite } from "./LinhaDeEmailsDoSite";
import { SiteForm } from "./SiteForm";
import { valoresDoSite, valoresParaDuplicar } from "./constantes";
import { AvisoDeSalvo } from "@/components/dashboard/AvisoDeSalvo";
import { Acao } from "@/components/dashboard/Acao";
import { AcaoDesabilitada } from "@/components/dashboard/AcaoDesabilitada";
import { Breadcrumbs } from "@/components/dashboard/Breadcrumbs";
import { Button } from "@/components/Button";
import { DataTable } from "@/components/dashboard/DataTable";
import {
  AcoesEsqueleto,
  FiltrosEmLinhaEsqueleto,
  TabelaEsqueleto,
} from "@/components/dashboard/EsqueletosDeListagem";
import { FilterInput, FilterSelect } from "@/components/dashboard/FilterField";
import { Skeleton } from "@/components/dashboard/Skeleton";
import {
  BuildingIcon,
  CopyIcon,
  ExcelIcon,
  FilterIcon,
  MailIcon,
  MapPinIcon,
  MapPinOffIcon,
  ListIcon,
  MinusCircleIcon,
  PdfIcon,
  PencilIcon,
  PlusCircleIcon,
  UploadIcon,
} from "@/components/dashboard/icons";
import { descricaoDeListaVazia, temFiltroAplicado } from "@/lib/lista-vazia";
import { podeAdministrarCadastros } from "@/lib/permissoes";
import {
  extrairFiltros,
  getOpcoes,
  getSite,
  getSites,
  getSitesParaSuperior,
  montarHierarquia,
  primeiro,
  toTableRow,
  COLUNAS_EXPORTACAO,
  INDICE_HIERARQUIA,
  INDICE_LAT_LONG,
  formatarLatLong,
  PAGE_SIZE,
  SITUACAO_PADRAO,
  SITUACOES,
  type SearchParams,
  type SiteRow,
} from "./queries";

/**
 * Pino que abre o ponto no mapa, como na coluna Lat/Long da referencia.
 *
 * Link externo comum, aberto por clique -- nada e enviado a ninguem enquanto
 * a tabela so estiver na tela. Sem coordenada nao vira link: o pino apagado
 * diria "tem lugar" para um site que ainda nao tem.
 */
function PinoDoMapa({ site }: { site: SiteRow }) {
  const coordenadas = formatarLatLong(site);
  // Sem coordenada, o pino riscado vermelho, como no antigo.
  if (!coordenadas) {
    return (
      <span title="Sem latitude e longitude" className="inline-flex text-red-400">
        <MapPinOffIcon className="h-4 w-4" />
        <span className="sr-only">Sem latitude e longitude</span>
      </span>
    );
  }

  return (
    <a
      href={`https://www.google.com/maps?q=${encodeURIComponent(coordenadas)}`}
      target="_blank"
      rel="noopener noreferrer"
      title={`Abrir ${site.nome} no mapa (${coordenadas})`}
      className="inline-flex text-red-400 transition-colors hover:text-red-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-green"
    >
      <MapPinIcon className="h-4 w-4" />
      <span className="sr-only">{coordenadas}</span>
    </a>
  );
}

/** Caminho pelo Site Superior, texto corrido com setas, como no antigo:
 * "UP Serviços → Coopertativa de Credito Cooplivre → RAFARD". */
function Hierarquia({ site }: { site: SiteRow }) {
  return <span className="block min-w-24 whitespace-normal">{montarHierarquia(site).join(" → ")}</span>;
}

// A ultima coluna so existe na tela: a exportacao (COLUNAS_EXPORTACAO) nao a
// tem, pelo mesmo motivo que a de coletas nao tem.
const TABLE_COLUMNS = [...COLUNAS_EXPORTACAO, "Ações"];
// Sem largura minima e com Nome, Sigla, Hierarquia, Observacao e Cidade
// quebrando linha (dono, 16/12/2026): com 1100px a tabela passava da tela e
// Status e Cidade so apareciam rolando de lado; na referencia todas as colunas
// cabem. Nome, Sigla e Hierarquia ficam com ao menos 96px para nao virarem
// uma palavra por linha.
const MIN_WIDTH = "min-w-0";
const COLUNAS_QUE_QUEBRAM = new Map<number, string>([
  [COLUNAS_EXPORTACAO.indexOf("Nome"), "block min-w-24 whitespace-normal"],
  [COLUNAS_EXPORTACAO.indexOf("Sigla"), "block min-w-24 whitespace-normal"],
  [COLUNAS_EXPORTACAO.indexOf("Observação"), "block whitespace-normal"],
  [COLUNAS_EXPORTACAO.indexOf("Cidade"), "block whitespace-normal"],
  // A data "16/03/2026 - 14:52 hs" quebra em duas linhas para o Status caber.
  [COLUNAS_EXPORTACAO.indexOf("Data Criação"), "block min-w-20 whitespace-normal"],
]);

/** `auto-fit` pelo mesmo motivo da tela de Usuarios: sao cinco campos e um
 * numero fixo de colunas por breakpoint quebraria a linha. */
const GRADE_DE_FILTROS = "grid grid-cols-1 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))]";

type SearchParamsPromise = Promise<SearchParams>;

/**
 * O contador do titulo e a tabela pedem a MESMA consulta de fronteiras
 * diferentes. Memoizar por requisicao evita o segundo round-trip -- mesmo
 * mecanismo de `lib/permissoes.ts`.
 *
 * A chave e o objeto de `searchParams` ja resolvido, que o Next entrega
 * identico as duas fronteiras da mesma requisicao. A CORRECAO nao depende
 * disso: se a identidade mudasse, o pior caso seria a consulta repetida, e
 * nunca resultado errado.
 */
const carregarSites = cache((params: SearchParams) => getSites(extrairFiltros(params)));

/** Pagina sem `async` -- ver o cabecalho de
 * `inspecoes/coletas-importadas/page.tsx` para o porque (Cache Components). */
export default function SitePlantaPage({ searchParams }: { searchParams: SearchParamsPromise }) {
  return (
    <div className="space-y-4">
      <Suspense fallback={null}>
        <AvisoDeSalvo
          searchParams={searchParams}
          listagem="/dashboard/cadastros/site-planta"
          mensagem="Site salvo com sucesso."
        />
      </Suspense>

      <div className="animate-fade-in">
        <Breadcrumbs items={[{ label: "Cadastros" }, { label: "Site / Planta" }]} />
      </div>

      <div
        className="overflow-hidden rounded-lg bg-brand-surface shadow-sm transition-shadow duration-300 animate-fade-in-up hover:shadow-md"
        style={{ animationDelay: "80ms" }}
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-800 px-4 py-3">
          {/* Contador no titulo, como na referencia -- mas so o total. O
              "(223/500)" de la e teto de plano, que aqui nao existe: inventar
              um denominador seria numero falso na tela.

              O rotulo fica no shell estatico e so o numero suspende: assim o
              titulo da tela aparece de imediato, sem esperar a consulta. */}
          <h1 className="flex items-center gap-2 text-sm font-semibold text-white">
            <BuildingIcon className="h-4 w-4" />
            Sites{" "}
            <Suspense fallback={<Skeleton as="span" className="inline-block h-3 w-12" />}>
              <ContadorDeSites searchParams={searchParams} />
            </Suspense>
          </h1>
          <Suspense fallback={<AcoesEsqueleto quantidade={4} />}>
            <AcoesDoCabecalho searchParams={searchParams} />
          </Suspense>
        </div>

        {/* Novo e Editar abrem aqui, em cima da lista, como no antigo. */}
        <Suspense fallback={null}>
          <FormularioNaLista searchParams={searchParams} />
        </Suspense>

        <Suspense fallback={null}>
          <ListaDeSites searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

/**
 * Filtros e tabela. Com o formulario aberto (Novo, Editar, Duplicar) somem,
 * como no antigo (dono, 18/12/2026): la, abrir o cadastro esconde a lista, e o
 * "-" do topo fecha o formulario e traz a lista de volta.
 */
async function ListaDeSites({ searchParams }: { searchParams: SearchParamsPromise }) {
  const params = await searchParams;
  if (formularioAberto(params) && (await podeAdministrarCadastros())) return null;

  return (
    <>
      <Suspense fallback={<FiltrosEmLinhaEsqueleto campos={5} gradeInterna={GRADE_DE_FILTROS} />}>
        <FormularioDeFiltros searchParams={searchParams} />
      </Suspense>

      <Suspense fallback={<TabelaEsqueleto colunas={TABLE_COLUMNS.length} minWidth={MIN_WIDTH} />}>
        <TabelaDeSites searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function ContadorDeSites({ searchParams }: { searchParams: SearchParamsPromise }) {
  const resultado = await carregarSites(await searchParams);
  return <>({resultado.totalItems})</>;
}

/** Chaves da URL que abrem o formulario em cima da lista. */
const CHAVES_DO_FORMULARIO: string[] = ["novo", "editar", "duplicar"];
/** Chaves que abrem algo na tela e nao entram na exportacao nem na paginacao. */
const CHAVES_DE_TELA: string[] = [...CHAVES_DO_FORMULARIO, "emails"];

/**
 * Mesmos filtros da listagem, sem a paginacao -- getSitesParaExportar ignora
 * pagina de proposito (ver queries.ts).
 */
function montarQueryDeExportacao(params: SearchParams): string {
  const query = new URLSearchParams();
  for (const [chave, valor] of Object.entries(params)) {
    if (["pagina", "salvo", ...CHAVES_DE_TELA].includes(chave)) continue;
    const v = primeiro(valor);
    if (v) query.set(chave, v);
  }
  const texto = query.toString();
  return texto ? `?${texto}` : "";
}

function formularioAberto(params: SearchParams): boolean {
  return CHAVES_DO_FORMULARIO.some((chave) => Boolean(primeiro(params[chave])));
}

/** A mesma lista (filtros e pagina), com ou sem o formulario aberto. */
function hrefDaLista(params: SearchParams, abrir?: [string, string]): string {
  const query = new URLSearchParams();
  for (const [chave, valor] of Object.entries(params)) {
    if (CHAVES_DE_TELA.includes(chave) || chave === "salvo") continue;
    const v = primeiro(valor);
    if (v) query.set(chave, v);
  }
  if (abrir) query.set(abrir[0], abrir[1]);
  const texto = query.toString();
  return texto ? `?${texto}` : LISTAGEM;
}

const LISTAGEM = "/dashboard/cadastros/site-planta";

async function AcoesDoCabecalho({ searchParams }: { searchParams: SearchParamsPromise }) {
  const params = await searchParams;
  const queryExportacao = montarQueryDeExportacao(params);
  const aberto = formularioAberto(params);
  const podeAdministrar = await podeAdministrarCadastros();

  return (
    <div className="flex items-center gap-2">
      {/* Ordem do antigo (18/12/2026): e-mails em massa, importar, Excel, PDF, novo. */}
      {podeAdministrar ? (
        <Acao titulo="Alterar E-mails em Massa" href="/dashboard/cadastros/site-planta/emails-em-massa" tom="amarelo">
          <MailIcon className="h-4 w-4" />
        </Acao>
      ) : (
        <AcaoDesabilitada titulo="Alterar E-mails em Massa" motivo="você não tem permissão" tom="amarelo">
          <MailIcon className="h-4 w-4" />
        </AcaoDesabilitada>
      )}
      {podeAdministrar ? (
        <Acao titulo="Importar sites" href="/dashboard/cadastros/site-planta/importar" tom="importar">
          <UploadIcon className="h-4 w-4" />
        </Acao>
      ) : (
        <AcaoDesabilitada titulo="Importar sites" motivo="você não tem permissão" tom="importar">
          <UploadIcon className="h-4 w-4" />
        </AcaoDesabilitada>
      )}
      <Acao
        titulo="Exportar para Excel"
        href={`/dashboard/cadastros/site-planta/export/excel${queryExportacao}`} tom="excel"
        target="_blank"
      >
        <ExcelIcon className="h-4 w-4" />
      </Acao>
      <Acao
        titulo="Exportar para PDF"
        href={`/dashboard/cadastros/site-planta/export/pdf${queryExportacao}`} tom="pdf"
        baixar
      >
        <PdfIcon className="h-4 w-4" />
      </Acao>
      {/* Como no antigo: o + abre o formulario em cima da lista e vira -,
          que fecha. */}
      {podeAdministrar && aberto ? (
        <Acao titulo="Fechar o formulário" href={hrefDaLista(params)} tom="novo">
          <MinusCircleIcon className="h-4 w-4" />
        </Acao>
      ) : podeAdministrar ? (
        <Acao titulo="Novo site" href={hrefDaLista(params, ["novo", "1"])} tom="novo">
          <PlusCircleIcon className="h-4 w-4" />
        </Acao>
      ) : (
        <AcaoDesabilitada
          titulo="Novo site"
          motivo="você não tem permissão" tom="novo"
        >
          <PlusCircleIcon className="h-4 w-4" />
        </AcaoDesabilitada>
      )}
    </div>
  );
}

/** Mesmo mecanismo das demais telas: form GET, filtros na querystring, sem JS
 * no cliente. */
async function FormularioDeFiltros({ searchParams }: { searchParams: SearchParamsPromise }) {
  const filtros = extrairFiltros(await searchParams);
  const opcoes = await getOpcoes();

  return (
    <form
      method="get"
      className="flex flex-col gap-3 border-b border-slate-800 p-4 xl:flex-row xl:items-end"
    >
      <div className={`min-w-0 flex-1 ${GRADE_DE_FILTROS}`}>
        <FilterSelect
          label="Responsável"
          name="responsavel"
          defaultValue={filtros.responsavel}
          options={opcoes.responsaveis}
        />
        <FilterSelect
          label="Tipo Serviços"
          name="tipo_servico"
          defaultValue={filtros.tipoServico}
          options={opcoes.tiposServico}
        />
        {/* Sem placeholder vazio: "Todos" ja e a opcao de nao filtrar, e o
            padrao e "Ativos" -- ver SITUACAO_PADRAO em queries.ts. */}
        <FilterSelect
          label="Situação"
          name="situacao"
          defaultValue={filtros.situacao}
          options={SITUACOES}
          semOpcaoVazia
        />
        <FilterInput
          label="Busca Livre (ID, Regional, Nome)"
          name="busca"
          defaultValue={filtros.busca}
        />
        <FilterSelect
          label="Grupo de Sites"
          name="grupo_site"
          defaultValue={filtros.grupoSite}
          options={opcoes.gruposSites}
        />
      </div>

      <Button type="submit" className="group shrink-0 xl:w-52">
        <FilterIcon className="h-4 w-4 transition-transform duration-300 group-hover:rotate-12" />
        Filtrar
      </Button>
    </form>
  );
}

async function TabelaDeSites({ searchParams }: { searchParams: SearchParamsPromise }) {
  const params = await searchParams;
  const filtros = extrairFiltros(params);

  const [resultado, podeAdministrar] = await Promise.all([
    carregarSites(params),
    podeAdministrarCadastros(),
  ]);

  const totalPages = Math.max(1, Math.ceil(resultado.totalItems / PAGE_SIZE));

  // Quem nao administra continua vendo o botao, desabilitado: escondê-lo faria
  // a coluna "Ações" aparecer vazia, sem explicar por que. Mesmo criterio da
  // tela de Grupo de Sites.
  // `?emails=<id>`: a linha de e-mails aberta embaixo do site, como no antigo.
  const idDosEmails = podeAdministrar ? idNaUrl(primeiro(params.emails) ?? "") : null;
  const indiceDosEmails = resultado.rows.findIndex((site) => site.id === idDosEmails);
  const siteDosEmails = indiceDosEmails >= 0 ? resultado.rows[indiceDosEmails] : null;

  const rows = resultado.rows.map((site) => [
    // A linha de texto e a mesma que a exportacao usa; a tela troca so a celula
    // de Hierarquia pela cadeia formatada. Manter a base compartilhada evita as
    // duas ordens divergirem em silencio.
    ...toTableRow(site).map((celula, indice) => {
      if (indice === INDICE_HIERARQUIA) return <Hierarquia key="hierarquia" site={site} />;
      if (indice === INDICE_LAT_LONG) return <PinoDoMapa key="lat-long" site={site} />;
      const quebra = COLUNAS_QUE_QUEBRAM.get(indice);
      if (quebra && celula) return <span key={indice} className={quebra}>{celula}</span>;
      return celula;
    }),
    podeAdministrar ? (
      <div key={site.id} className="flex items-center gap-2">
        <Acao
          titulo={`Editar ${site.nome}`}
          href={hrefDaLista(params, ["editar", String(site.id)])} tom="neutro"
        >
          <PencilIcon className="h-4 w-4" />
        </Acao>
        {/* Como no antigo: abre (e fecha) a linha de e-mails embaixo do site. */}
        <Acao
          titulo={`E-mails de ${site.nome}`}
          href={idDosEmails === site.id ? hrefDaLista(params) : hrefDaLista(params, ["emails", String(site.id)])}
          tom="neutro"
        >
          <ListIcon className="h-4 w-4" />
        </Acao>
        <BotaoDuplicarSite siteId={site.id} nome={site.nome} />
      </div>
    ) : (
      <div key={site.id} className="flex items-center gap-2">
        <AcaoDesabilitada
          titulo="Editar site"
          motivo="você não tem permissão" tom="neutro"
        >
          <PencilIcon className="h-4 w-4" />
        </AcaoDesabilitada>
        <AcaoDesabilitada
          titulo="E-mails do site"
          motivo="você não tem permissão" tom="neutro"
        >
          <ListIcon className="h-4 w-4" />
        </AcaoDesabilitada>
        <AcaoDesabilitada
          titulo="Duplicar site"
          motivo="você não tem permissão" tom="neutro"
        >
          <CopyIcon className="h-4 w-4" />
        </AcaoDesabilitada>
      </div>
    ),
  ]);

  const buildPageHref = (pagina: number) => {
    const query = new URLSearchParams();
    for (const [chave, valor] of Object.entries(params)) {
      if (["salvo", ...CHAVES_DE_TELA].includes(chave)) continue;
      const v = primeiro(valor);
      if (v) query.set(chave, v);
    }
    query.set("pagina", String(pagina));
    return `?${query.toString()}`;
  };

  // Tabela vazia sem filtro e cadastro que ainda nao existe, nao busca que
  // nao achou nada (ver `lib/lista-vazia.ts`).
  const filtrado = temFiltroAplicado(params, { situacao: SITUACAO_PADRAO });

  return (
    <DataTable
      columns={TABLE_COLUMNS}
      rows={rows}
      page={filtros.pagina}
      totalPages={totalPages}
      totalItems={resultado.totalItems}
      buildPageHref={buildPageHref}
      minWidth={MIN_WIDTH}
      linhaAberta={
        siteDosEmails
          ? {
              indice: indiceDosEmails,
              conteudo: (lugar) => (
                <LinhaDeEmailsDoSite
                  key={`${siteDosEmails.id}-${lugar}`}
                  siteId={siteDosEmails.id}
                  lugar={lugar}
                  contatos={{
                    emails_ocorrencias: siteDosEmails.emails_ocorrencias,
                    emails_checklist: siteDosEmails.emails_checklist,
                    emails_eventos: siteDosEmails.emails_eventos,
                    emails_fieldlab: siteDosEmails.emails_fieldlab,
                    celulares_sms: siteDosEmails.celulares_sms,
                  }}
                />
              ),
            }
          : undefined
      }
      emptyTitle={filtrado ? "Nenhum site encontrado" : "Nenhum site ativo cadastrado"}
      emptyDescription={descricaoDeListaVazia({
        filtrado,
        podeCadastrar: podeAdministrar,
        descricaoFiltrada: "Ajuste os filtros acima para localizar cadastros.",
      })}
    />
  );
}

/**
 * Formulario de Novo/Editar dentro da lista, como no antigo (18/12/2026):
 * `?novo=1`, `?editar=<id>` ou `?duplicar=<id>` (Duplicar abre o formulario
 * ja preenchido, ver `constantes.ts`). Quem nao administra nao ve.
 */
async function FormularioNaLista({ searchParams }: { searchParams: SearchParamsPromise }) {
  const params = await searchParams;
  if (!formularioAberto(params) || !(await podeAdministrarCadastros())) return null;

  const idEditar = idNaUrl(primeiro(params.editar) ?? "");
  const idDuplicar = idNaUrl(primeiro(params.duplicar) ?? "");
  const idDoSite = idEditar ?? idDuplicar;

  const [opcoes, sitesSuperiores, site] = await Promise.all([
    getOpcoes(),
    getSitesParaSuperior(idEditar ?? undefined),
    idDoSite !== null ? getSite(idDoSite) : Promise.resolve(null),
  ]);

  return (
    <div className="border-b border-slate-800">
      {idEditar !== null && site ? (
        <>
          <SiteForm
            key={`editar-${site.id}`}
            id={site.id}
            opcoes={opcoes}
            sitesSuperiores={sitesSuperiores}
            valoresIniciais={valoresDoSite(site)}
          />
          <AnexosNaLista siteId={site.id} />
        </>
      ) : (
        <SiteForm
          key={idDuplicar !== null ? `duplicar-${idDuplicar}` : "novo"}
          opcoes={opcoes}
          sitesSuperiores={sitesSuperiores}
          valoresIniciais={valoresParaDuplicar(idDuplicar !== null ? site : null)}
        />
      )}
    </div>
  );
}

/** Anexos do site em edicao (0089), logo abaixo do formulario. */
async function AnexosNaLista({ siteId }: { siteId: number }) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("site_anexos")
    .select("id, nome_original, criado_em")
    .eq("site_id", siteId)
    .order("criado_em", { ascending: false });

  return (
    <div className="px-4 pb-4">
      <h2 className="mb-2 text-sm font-semibold text-white">Anexos</h2>
      <AnexosDoSite
        siteId={siteId}
        anexos={(data ?? []).map((a) => ({ id: a.id, nome: a.nome_original, criadoEm: a.criado_em }))}
      />
    </div>
  );
}
