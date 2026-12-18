import { Button } from "@/components/Button";
import { FilterDatePicker } from "@/components/dashboard/FilterDatePicker";
import { FilterSelect } from "@/components/dashboard/FilterField";
import { FilterMultiSelect } from "@/components/dashboard/FilterMultiSelect";
import { FilterIcon } from "@/components/dashboard/icons";
import { itensDaLista } from "@/lib/filtros-multiplos";
import { extrairFiltros, getOpcoesFiltros, SITUACOES_DO_MODELO, type SearchParams } from "./dados";

/**
 * A faixa de filtros dos tres relatorios, no desenho da referencia: datas,
 * "Respondido por" e o local na primeira linha; Checklist, situacao do
 * checklist, Atividades e Filtrar na segunda (nessa ordem, como la; ate
 * 16/12/2026 Atividades vinha antes da situacao). O Analitico filtra por Grupo
 * de Sites, os outros dois por Site -- como la. "Atividades" e o Grupo de
 * Perguntas (11/11/2026, depois de importar os grupos do antigo).
 *
 * Varias escolhas (16/12/2026), como no antigo: local e Atividades nos tres;
 * Checklist so no Indicadores por Site (`variosChecklists`) -- no Analitico e
 * no Detalhamento la e um so.
 */
export async function FiltrosDosRelatorios({
  searchParams,
  local,
  variosChecklists = false,
}: {
  searchParams: Promise<SearchParams>;
  local: "grupo_site" | "site";
  variosChecklists?: boolean;
}) {
  const filtros = extrairFiltros(await searchParams, new Date());
  const opcoes = await getOpcoesFiltros();

  return (
    <form method="get" className="space-y-3 border-b border-slate-800 p-4">
      <div className="flex flex-col gap-3 lg:flex-row">
        <div className="w-full lg:w-44">
          <FilterDatePicker label="Data Inicial" name="data_inicial" defaultValue={filtros.dataInicial} />
        </div>
        <div className="w-full lg:w-44">
          <FilterDatePicker label="Data Final" name="data_final" defaultValue={filtros.dataFinal} />
        </div>
        <div className="min-w-0 flex-1">
          <FilterSelect label="Respondido por" name="usuario" defaultValue={filtros.usuario} options={opcoes.usuarios} />
        </div>
        <div className="min-w-0 flex-1">
          {local === "grupo_site" ? (
            <FilterMultiSelect
              label="Grupo de Sites"
              name="grupo_site"
              defaultValues={itensDaLista(filtros.grupoSite)}
              options={opcoes.gruposSites}
            />
          ) : (
            <FilterMultiSelect label="Sites" name="site" defaultValues={itensDaLista(filtros.site)} options={opcoes.sites} />
          )}
        </div>
      </div>
      <div className="flex flex-col gap-3 lg:flex-row">
        <div className="min-w-0 flex-1">
          {variosChecklists ? (
            <FilterMultiSelect
              label="Checklists"
              name="modelo"
              defaultValues={itensDaLista(filtros.modelo)}
              options={opcoes.modelos}
            />
          ) : (
            <FilterSelect
              label="Checklist"
              name="modelo"
              defaultValue={itensDaLista(filtros.modelo)[0]}
              options={opcoes.modelos}
            />
          )}
        </div>
        <div className="w-full lg:w-64">
          <FilterSelect
            label="Situação do checklist"
            name="situacao"
            defaultValue={filtros.situacao}
            options={SITUACOES_DO_MODELO}
            semOpcaoVazia
          />
        </div>
        <div className="min-w-0 flex-1">
          <FilterMultiSelect
            label="Atividades"
            name="atividade"
            defaultValues={itensDaLista(filtros.atividade)}
            options={opcoes.atividades}
          />
        </div>
        <Button type="submit" className="group w-full lg:w-40">
          <FilterIcon className="h-4 w-4 transition-transform duration-300 group-hover:rotate-12" />
          Filtrar
        </Button>
      </div>
    </form>
  );
}
