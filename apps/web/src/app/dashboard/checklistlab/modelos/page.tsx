import { Suspense } from "react";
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
import {
  ClipboardListIcon,
  CopyIcon,
  EyeIcon,
  FilterIcon,
  PencilIcon,
  PlusCircleIcon,
  UploadIcon,
} from "@/components/dashboard/icons";
import { podeEditarChecklist } from "@/lib/permissoes";
import { ChaveDeStatus } from "./ChaveDeStatus";
import { MODULOS, ORDENACOES } from "./opcoes";
import { getModelos, toTableRow, PAGE_SIZE, type ModeloFiltros } from "./queries";

/** As colunas da lista do Criar Checklist do antigo (09/12/2026). */
const TABLE_COLUMNS = [
  "ID",
  "Checklists",
  "Descrição",
  "Ord. Perguntas",
  "Ord. Respostas",
  "Módulo",
  "Status",
  "Ações",
];
const MIN_WIDTH = "min-w-[960px]";

/** A descricao quebra linha: a celula da tabela nao quebra sozinha. */
function TextoQueQuebra({ texto }: { texto: string }) {
  return <span className="block min-w-40 max-w-xs whitespace-normal">{texto}</span>;
}

const GRADE_DE_FILTROS = "grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3";

/** "Ativos" do antigo: o padrao e so os ativos. */
const ATIVOS_OPCOES = [
  { value: "ativos", label: "Ativos" },
  { value: "todos", label: "Todos" },
  { value: "inativos", label: "Inativos" },
];

const LISTAGEM = "/dashboard/checklistlab/modelos";

type SearchParams = Record<string, string | string[] | undefined>;
type SearchParamsPromise = Promise<SearchParams>;

function primeiro(valor: string | string[] | undefined): string | undefined {
  return (Array.isArray(valor) ? valor[0] : valor) || undefined;
}

function extrairFiltros(params: SearchParams): ModeloFiltros {
  const ativos = primeiro(params.ativos);
  return {
    nome: primeiro(params.nome),
    ordemPerguntas: primeiro(params.ord_perguntas),
    ordemRespostas: primeiro(params.ord_respostas),
    modulo: primeiro(params.modulo),
    ativos: ativos === "todos" || ativos === "inativos" ? ativos : "ativos",
    busca: primeiro(params.busca),
    pagina: Math.max(1, Number(primeiro(params.pagina)) || 1),
  };
}

/** Pagina sem `async` -- ver o cabecalho de
 * `inspecoes/coletas-importadas/page.tsx` para o porque (Cache Components). */
export default function ModelosDeChecklistPage({ searchParams }: { searchParams: SearchParamsPromise }) {
  return (
    <div className="space-y-4">
      <Suspense fallback={null}>
        <AvisoDeSalvo searchParams={searchParams} listagem={LISTAGEM} mensagem="Modelo salvo com sucesso." />
      </Suspense>

      <div className="animate-fade-in">
        <Breadcrumbs items={[{ label: "ChecklistLab" }, { label: "Modelos de Checklist" }]} />
      </div>

      <div
        className="overflow-hidden rounded-lg bg-brand-surface shadow-sm transition-shadow duration-300 animate-fade-in-up hover:shadow-md"
        style={{ animationDelay: "80ms" }}
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-800 px-4 py-3">
          <h1 className="flex items-center gap-2 text-sm font-semibold text-white">
            <ClipboardListIcon className="h-4 w-4" />
            Modelos de Checklist
          </h1>
          <Suspense fallback={<AcoesEsqueleto quantidade={1} />}>
            <AcaoDeNovoModelo />
          </Suspense>
        </div>

        <Suspense fallback={<FiltrosEmLinhaEsqueleto campos={6} gradeInterna={GRADE_DE_FILTROS} />}>
          <FormularioDeFiltros searchParams={searchParams} />
        </Suspense>

        <Suspense fallback={<TabelaEsqueleto colunas={TABLE_COLUMNS.length} minWidth={MIN_WIDTH} />}>
          <TabelaDeModelos searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

async function AcaoDeNovoModelo() {
  // "Importar Checklists" ao lado do "Novo", como no sistema de referencia.
  return (await podeEditarChecklist()) ? (
    <div className="flex items-center gap-2">
      <Acao titulo="Importar Checklists" href={`${LISTAGEM}/importar`} tom="importar">
        <UploadIcon className="h-4 w-4" />
      </Acao>
      <Acao titulo="Adicionar Checklist" href={`${LISTAGEM}/novo`} tom="novo">
        <PlusCircleIcon className="h-4 w-4" />
      </Acao>
    </div>
  ) : (
    <div className="flex items-center gap-2">
      <AcaoDesabilitada titulo="Importar Checklists" motivo="você não tem permissão" tom="importar">
        <UploadIcon className="h-4 w-4" />
      </AcaoDesabilitada>
      <AcaoDesabilitada titulo="Adicionar Checklist" motivo="você não tem permissão" tom="novo">
        <PlusCircleIcon className="h-4 w-4" />
      </AcaoDesabilitada>
    </div>
  );
}

async function FormularioDeFiltros({ searchParams }: { searchParams: SearchParamsPromise }) {
  const filtros = extrairFiltros(await searchParams);

  return (
    <form method="get" className="flex flex-col gap-3 border-b border-slate-800 p-4 xl:flex-row xl:items-end">
      <div className={`min-w-0 flex-1 ${GRADE_DE_FILTROS}`}>
        <FilterInput label="Nome do Checklist" name="nome" defaultValue={filtros.nome} />
        <FilterSelect
          label="Ordenação das Perguntas"
          name="ord_perguntas"
          options={ORDENACOES}
          defaultValue={filtros.ordemPerguntas}
        />
        <FilterSelect
          label="Ordenação das Respostas"
          name="ord_respostas"
          options={ORDENACOES}
          defaultValue={filtros.ordemRespostas}
        />
        <FilterSelect label="Módulos" name="modulo" options={MODULOS} defaultValue={filtros.modulo} />
        <FilterSelect
          label="Ativos"
          name="ativos"
          options={ATIVOS_OPCOES}
          semOpcaoVazia
          defaultValue={filtros.ativos}
        />
        <FilterInput label="Busca Livre (todos campos)" name="busca" defaultValue={filtros.busca} />
      </div>

      <Button type="submit" className="group shrink-0 xl:w-52">
        <FilterIcon className="h-4 w-4 transition-transform duration-300 group-hover:rotate-12" />
        Filtrar
      </Button>
    </form>
  );
}

async function TabelaDeModelos({ searchParams }: { searchParams: SearchParamsPromise }) {
  const params = await searchParams;
  const filtros = extrairFiltros(params);

  const [resultado, podeAdministrar] = await Promise.all([getModelos(filtros), podeEditarChecklist()]);

  const totalPages = Math.max(1, Math.ceil(resultado.totalItems / PAGE_SIZE));

  // Acoes do antigo: Visualizar, Editar Checklist, Editar Perguntas/Respostas
  // e Duplicar. Visualizar e Perguntas abrem a todos que veem a tela.
  const rows = resultado.rows.map((modelo) => [
    ...toTableRow(modelo).map((celula, indice) =>
      // 2 = Descricao (ver `toTableRow`).
      indice === 2 ? <TextoQueQuebra key={indice} texto={celula} /> : celula,
    ),
    <ChaveDeStatus
      key={`status-${modelo.id}`}
      id={modelo.id}
      nome={modelo.nome}
      ativo={modelo.ativo}
      podeAlterar={podeAdministrar && !modelo.padrao}
    />,
    <div key={modelo.id} className="flex items-center gap-1.5">
      <Acao titulo={`Visualizar ${modelo.nome}`} href={`${LISTAGEM}/${modelo.id}`} tom="neutro">
        <EyeIcon className="h-4 w-4" />
      </Acao>
      {podeAdministrar ? (
        <Acao titulo={`Editar ${modelo.nome}`} href={`${LISTAGEM}/${modelo.id}/editar`} tom="neutro">
          <PencilIcon className="h-4 w-4" />
        </Acao>
      ) : (
        <AcaoDesabilitada titulo="Editar Checklist" motivo="você não tem permissão" tom="neutro">
          <PencilIcon className="h-4 w-4" />
        </AcaoDesabilitada>
      )}
      <Acao
        titulo={`Editar perguntas de ${modelo.nome}`}
        href={`/dashboard/checklistlab/perguntas?modelo=${modelo.id}`}
        tom="neutro"
      >
        <ClipboardListIcon className="h-4 w-4" />
      </Acao>
      {podeAdministrar ? (
        <Acao titulo={`Duplicar ${modelo.nome}`} href={`${LISTAGEM}/${modelo.id}/duplicar`} tom="neutro">
          <CopyIcon className="h-4 w-4" />
        </Acao>
      ) : (
        <AcaoDesabilitada titulo="Duplicar Checklist" motivo="você não tem permissão" tom="neutro">
          <CopyIcon className="h-4 w-4" />
        </AcaoDesabilitada>
      )}
    </div>,
  ]);

  const buildPageHref = (pagina: number) => {
    const query = new URLSearchParams();
    for (const [chave, valor] of Object.entries(params)) {
      const v = primeiro(valor);
      if (v) query.set(chave, v);
    }
    query.set("pagina", String(pagina));
    return `?${query.toString()}`;
  };

  return (
    <DataTable
      columns={TABLE_COLUMNS}
      rows={rows}
      page={filtros.pagina}
      totalPages={totalPages}
      totalItems={resultado.totalItems}
      buildPageHref={buildPageHref}
      minWidth={MIN_WIDTH}
      emptyTitle="Nenhum modelo encontrado"
      emptyDescription="Cada modelo é uma lista de perguntas, respondida pelos sites dos grupos ligados a ele."
    />
  );
}
