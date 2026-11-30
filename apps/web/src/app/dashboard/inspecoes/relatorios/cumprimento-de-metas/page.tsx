import { Suspense } from "react";
import { Acao } from "@/components/dashboard/Acao";
import { Breadcrumbs } from "@/components/dashboard/Breadcrumbs";
import { Button } from "@/components/Button";
import { DataTable } from "@/components/dashboard/DataTable";
import { FiltrosEmGradeEsqueleto, TabelaEsqueleto } from "@/components/dashboard/EsqueletosDeListagem";
import { FilterDatePicker } from "@/components/dashboard/FilterDatePicker";
import { FilterSelect } from "@/components/dashboard/FilterField";
import { ClipboardListIcon, ExcelIcon, FilterIcon } from "@/components/dashboard/icons";
import { PERIODOS } from "@/app/dashboard/cadastros/metas-de-visita/periodos";
import {
  COLUNAS,
  extrairFiltros,
  getCumprimento,
  linhaDaTabela,
  periodoValido,
  primeiro,
  resumo,
  SITUACOES,
  type SearchParams,
} from "./queries";

type SearchParamsPromise = Promise<SearchParams>;

const OPCOES_DE_PERIODO = PERIODOS.map((p) => ({ value: p.value, label: p.label }));

/** Pagina sem `async` -- ver `inspecoes/coletas-importadas/page.tsx` (Cache Components). */
export default function CumprimentoDeMetasPage({ searchParams }: { searchParams: SearchParamsPromise }) {
  return (
    <div className="space-y-4">
      <div className="animate-fade-in">
        <Breadcrumbs
          items={[{ label: "Inspeções" }, { label: "Relatórios" }, { label: "Cumprimento de Metas de Visita" }]}
        />
      </div>

      <div
        className="overflow-hidden rounded-lg bg-brand-surface shadow-sm animate-fade-in-up"
        style={{ animationDelay: "80ms" }}
      >
        <div className="border-b border-slate-800 px-4 py-3">
          <div className="flex items-center justify-between gap-4">
            <h1 className="flex items-center gap-2 text-sm font-semibold text-white">
              <ClipboardListIcon className="h-4 w-4" />
              Cumprimento de Metas de Visita
            </h1>
            <Suspense fallback={null}>
              <Exportar searchParams={searchParams} />
            </Suspense>
          </div>
          <p className="mt-1 text-xs text-brand-muted">
            Cada período que já terminou, com as visitas feitas e se a meta foi cumprida. O período em andamento fica
            na tela Cadastros &gt; Metas de Visita.
          </p>
        </div>

        <Suspense fallback={<FiltrosEmGradeEsqueleto celulas={6} colunas="xl:grid-cols-6" />}>
          <Filtros searchParams={searchParams} />
        </Suspense>

        <Suspense fallback={<TabelaEsqueleto colunas={COLUNAS.length} />}>
          <Conteudo searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

async function Exportar({ searchParams }: { searchParams: SearchParamsPromise }) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const chave of ["data_inicial", "data_final", "situacao", "pessoa", "periodo"]) {
    const valor = primeiro(params[chave]);
    if (valor) query.set(chave, valor);
  }
  const texto = query.toString();
  return (
    <Acao
      titulo="Exportar para Excel"
      href={`/dashboard/inspecoes/relatorios/cumprimento-de-metas/export/excel${texto ? `?${texto}` : ""}`}
      tom="excel"
      target="_blank"
    >
      <ExcelIcon className="h-4 w-4" />
    </Acao>
  );
}

async function Filtros({ searchParams }: { searchParams: SearchParamsPromise }) {
  const filtros = extrairFiltros(await searchParams);
  // As pessoas vem do proprio relatorio (quem tem meta no periodo), e nao da lista inteira.
  const pessoas = periodoValido(filtros) ? (await getCumprimento({ ...filtros, situacao: "todas" })).pessoas : [];

  return (
    <form method="get" className="grid grid-cols-1 gap-3 border-b border-slate-800 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      <FilterDatePicker label="Data Inicial" name="data_inicial" defaultValue={filtros.dataInicial} />
      <FilterDatePicker label="Data Final" name="data_final" defaultValue={filtros.dataFinal} />
      <FilterSelect label="Pessoa" name="pessoa" defaultValue={filtros.pessoa} options={pessoas} />
      <FilterSelect label="Tipo de meta" name="periodo" defaultValue={filtros.periodo} options={OPCOES_DE_PERIODO} />
      <FilterSelect
        label="Situação"
        name="situacao"
        defaultValue={filtros.situacao}
        options={[...SITUACOES]}
        semOpcaoVazia
      />
      <Button type="submit" className="group">
        <FilterIcon className="h-4 w-4 transition-transform duration-300 group-hover:rotate-12" />
        Filtrar
      </Button>
    </form>
  );
}

function Numero({ rotulo, valor }: { rotulo: string; valor: number }) {
  return (
    <div className="rounded-md border border-slate-800 px-4 py-3">
      <p className="text-xs uppercase tracking-wide text-brand-muted">{rotulo}</p>
      <p className="mt-1 text-2xl font-semibold text-white">{valor.toLocaleString("pt-BR")}</p>
    </div>
  );
}

async function Conteudo({ searchParams }: { searchParams: SearchParamsPromise }) {
  const filtros = extrairFiltros(await searchParams);
  if (!periodoValido(filtros)) {
    return (
      <p role="alert" className="m-4 rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
        Escolha um período de até 366 dias, com a data final depois da inicial.
      </p>
    );
  }

  const { linhas } = await getCumprimento(filtros);
  const totais = resumo(linhas);

  return (
    <div className="space-y-4 p-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Numero rotulo="Períodos na lista" valor={totais.periodos} />
        <Numero rotulo="Não cumpridos" valor={totais.naoCumpridos} />
        <Numero rotulo="Pessoas abaixo da meta" valor={totais.pessoasAbaixo} />
      </div>

      <DataTable
        columns={COLUNAS}
        rows={linhas.map(linhaDaTabela)}
        page={1}
        totalPages={linhas.length > 0 ? 1 : 0}
        totalItems={linhas.length}
        emptyTitle={
          filtros.situacao === "nao_cumpriu" ? "Ninguém ficou abaixo da meta neste período" : "Nenhum período fechado neste intervalo"
        }
        emptyDescription="Ajuste os filtros acima. Só aparecem metas ativas, a partir da data de início de cada uma."
      />
    </div>
  );
}
