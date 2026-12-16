import { Suspense } from "react";
import { Acao } from "@/components/dashboard/Acao";
import { AcaoDesabilitada } from "@/components/dashboard/AcaoDesabilitada";
import { AvisoDeSalvo } from "@/components/dashboard/AvisoDeSalvo";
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
  ExcelIcon,
  FilterIcon,
  MegaphoneIcon,
  PdfIcon,
  PencilIcon,
  PlusCircleIcon,
  UploadIcon,
} from "@/components/dashboard/icons";
import { podeConfigurarEventos } from "@/lib/permissoes";
import { BotaoExcluirEvento } from "./BotaoExcluirEvento";
import {
  COLUNAS,
  extrairFiltros,
  getEventos,
  getOpcoesDosGrupos,
  primeiro,
  SITUACOES,
  type SearchParams,
} from "./queries";
import { formatarMinutos, LISTAGEM } from "./regras";

const TABLE_COLUMNS = [...COLUNAS, "Ações"];
// Sem largura minima (dono, 16/12/2026): com a largura fixa a tabela passava
// da tela e as ultimas colunas so apareciam rolando de lado; na referencia
// todas cabem. A coluna de texto longo quebra linha no lugar.
const MIN_WIDTH = "min-w-0";

type SearchParamsPromise = Promise<SearchParams>;

/** Pagina sem `async` -- ver o cabecalho de
 * `inspecoes/coletas-importadas/page.tsx` (Cache Components). */
export default function CadastroDeEventosPage({ searchParams }: { searchParams: SearchParamsPromise }) {
  return (
    <div className="space-y-4">
      <Suspense fallback={null}>
        <AvisoDeSalvo searchParams={searchParams} listagem={LISTAGEM} mensagem="Evento salvo com sucesso." />
      </Suspense>

      <div className="animate-fade-in">
        <Breadcrumbs items={[{ label: "Eventos" }, { label: "Cadastro de Eventos" }]} />
      </div>

      <Suspense fallback={null}>
        <AvisoDePermissao />
      </Suspense>
      <Suspense fallback={null}>
        <AvisoDeSalvo
          searchParams={searchParams}
          listagem={LISTAGEM}
          mensagem="Evento excluído com sucesso."
          parametro="excluido"
        />
      </Suspense>

      <div
        className="overflow-hidden rounded-lg bg-brand-surface shadow-sm transition-shadow duration-300 animate-fade-in-up hover:shadow-md"
        style={{ animationDelay: "80ms" }}
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-800 px-4 py-3">
          <h1 className="flex items-center gap-2 text-sm font-semibold text-white">
            <MegaphoneIcon className="h-4 w-4" />
            Cadastro de Eventos
          </h1>
          <Suspense fallback={<AcoesEsqueleto quantidade={4} />}>
            <AcoesDoCabecalho searchParams={searchParams} />
          </Suspense>
        </div>

        <Suspense fallback={<FiltrosEmLinhaEsqueleto />}>
          <FormularioDeFiltros searchParams={searchParams} />
        </Suspense>

        <Suspense fallback={<TabelaEsqueleto colunas={TABLE_COLUMNS.length} minWidth={MIN_WIDTH} />}>
          <TabelaDeEventos searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

/** Escrita e e-mails so do GESTOR (0072). Sem o aviso, o SUPERVISOR veria os
 * botoes apagados e a coluna E-mails vazia sem saber por que. */
async function AvisoDePermissao() {
  if (await podeConfigurarEventos()) return null;
  return (
    <p className="rounded-lg border border-slate-800 bg-brand-surface px-4 py-3 text-sm text-brand-muted animate-fade-in">
      Você pode consultar os eventos. Cadastrar, editar e ver os e-mails é só para o nível Gestor.
    </p>
  );
}

function queryDosFiltros(params: SearchParams): string {
  const query = new URLSearchParams();
  for (const chave of ["busca", "situacao", "grupo_usuario", "grupo_local"]) {
    const v = primeiro(params[chave]);
    if (v) query.set(chave, v);
  }
  const texto = query.toString();
  return texto ? `?${texto}` : "";
}

async function AcoesDoCabecalho({ searchParams }: { searchParams: SearchParamsPromise }) {
  const query = queryDosFiltros(await searchParams);
  const podeEditar = await podeConfigurarEventos();

  return (
    <div className="flex items-center gap-2">
      <Acao titulo="Exportar para Excel" href={`${LISTAGEM}/export/excel${query}`} tom="excel" target="_blank">
        <ExcelIcon className="h-4 w-4" />
      </Acao>
      <Acao titulo="Exportar para PDF" href={`${LISTAGEM}/export/pdf${query}`} tom="pdf" baixar>
        <PdfIcon className="h-4 w-4" />
      </Acao>
      {podeEditar ? (
        <>
          <Acao titulo="Importar Eventos" href={`${LISTAGEM}/importar`} tom="importar">
            <UploadIcon className="h-4 w-4" />
          </Acao>
          {/* "Alterar Eventos" do sistema de referencia: permissoes em massa (0083). */}
          <Acao titulo="Alterar Eventos" href={`${LISTAGEM}/alterar-em-massa`} tom="neutro">
            <PencilIcon className="h-4 w-4" />
          </Acao>
          <Acao titulo="Novo evento" href={`${LISTAGEM}/novo`} tom="novo">
            <PlusCircleIcon className="h-4 w-4" />
          </Acao>
        </>
      ) : (
        <>
          <AcaoDesabilitada titulo="Importar Eventos" motivo="você não tem permissão" tom="importar">
            <UploadIcon className="h-4 w-4" />
          </AcaoDesabilitada>
          <AcaoDesabilitada titulo="Alterar Eventos" motivo="você não tem permissão" tom="neutro">
            <PencilIcon className="h-4 w-4" />
          </AcaoDesabilitada>
          <AcaoDesabilitada titulo="Novo evento" motivo="você não tem permissão" tom="novo">
            <PlusCircleIcon className="h-4 w-4" />
          </AcaoDesabilitada>
        </>
      )}
    </div>
  );
}

async function FormularioDeFiltros({ searchParams }: { searchParams: SearchParamsPromise }) {
  const filtros = extrairFiltros(await searchParams);
  const grupos = await getOpcoesDosGrupos();

  return (
    <form method="get" className="flex flex-col gap-3 border-b border-slate-800 p-4 xl:flex-row xl:items-end">
      <div className="min-w-0 flex-1">
        <FilterInput label="Filtre por descrição ou código..." name="busca" defaultValue={filtros.busca} />
      </div>
      {/* Grupo de Usuarios e Grupo de Locais, como os filtros da lista do antigo
          (olham as permissoes de visualizacao do evento, 0089). */}
      <div className="w-full xl:w-48">
        <FilterSelect label="Grupo de Usuários" name="grupo_usuario" defaultValue={filtros.grupoUsuario} options={grupos.usuarios} />
      </div>
      <div className="w-full xl:w-48">
        <FilterSelect label="Grupo de Locais" name="grupo_local" defaultValue={filtros.grupoLocal} options={grupos.locais} />
      </div>
      <div className="w-full xl:w-48">
        <FilterSelect label="Status" name="situacao" defaultValue={filtros.situacao} options={SITUACOES} semOpcaoVazia />
      </div>
      <Button type="submit" className="group shrink-0 xl:w-52">
        <FilterIcon className="h-4 w-4 transition-transform duration-300 group-hover:rotate-12" />
        Filtrar
      </Button>
    </form>
  );
}

/** Ate tres sites pelo nome; o resto, contado. A lista inteira esta na edicao. */
function resumoDosSites(sites: { nome: string }[]): string {
  if (sites.length <= 3) return sites.map((s) => s.nome).join(", ");
  return `${sites
    .slice(0, 3)
    .map((s) => s.nome)
    .join(", ")} e mais ${sites.length - 3}`;
}

async function TabelaDeEventos({ searchParams }: { searchParams: SearchParamsPromise }) {
  const params = await searchParams;
  const filtros = extrairFiltros(params);
  const [eventos, podeEditar] = await Promise.all([getEventos(filtros), podeConfigurarEventos()]);
  // Os filtros atuais, para a exclusao voltar a mesma lista filtrada.
  const filtrosAtuais = queryDosFiltros(params).replace(/^\?/, "");

  const linhas = eventos.map((e) => [
    String(e.id),
    <span key="nome" className="block min-w-36 whitespace-normal">{e.nome}</span>,
    e.descricao,
    e.superior,
    resumoDosSites(e.sites),
    <span key="emails" className="block whitespace-normal">{e.emails.join(", ")}</span>,
    formatarMinutos(e.tempoAtendimentoMinutos),
    formatarMinutos(e.bloqueioRepeticaoMinutos),
    e.ativo ? "ATIVO" : "INATIVO",
    podeEditar ? (
      <div key="acoes" className="flex items-center gap-1.5">
        <Acao titulo={`Editar ${e.nome}`} href={`${LISTAGEM}/${e.id}/editar`} tom="neutro">
          <PencilIcon className="h-4 w-4" />
        </Acao>
        {/* A lixeira do antigo: o banco recusa o que tem historico (0094). */}
        <BotaoExcluirEvento eventoId={e.id} nome={e.nome} filtros={filtrosAtuais} />
      </div>
    ) : (
      <AcaoDesabilitada key="acoes" titulo={`Editar ${e.nome}`} motivo="você não tem permissão" tom="neutro">
        <PencilIcon className="h-4 w-4" />
      </AcaoDesabilitada>
    ),
  ]);

  return (
    <DataTable
      columns={TABLE_COLUMNS}
      rows={linhas}
      page={1}
      totalPages={1}
      totalItems={eventos.length}
      minWidth={MIN_WIDTH}
      titulosQuebram
      emptyTitle={filtros.busca ? "Nenhum evento encontrado" : "Nenhum evento nesta situação"}
      emptyDescription="Ajuste a busca ou o status acima."
    />
  );
}
