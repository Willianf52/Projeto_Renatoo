import { Suspense } from "react";
import { Breadcrumbs } from "@/components/dashboard/Breadcrumbs";
import { DataTable } from "@/components/dashboard/DataTable";
import { TabelaEsqueleto } from "@/components/dashboard/EsqueletosDeListagem";
import { ClipboardListIcon, XIcon } from "@/components/dashboard/icons";
import { podeAdministrarCadastros } from "@/lib/permissoes";
import { encerrarMeta } from "./actions";
import { MetaForm } from "./MetaForm";
import { dataNaTela, hojeEmSaoPaulo, intervaloNaTela, rotuloDoPeriodo } from "./periodos";
import { getMetas, getOpcoesDoFormulario } from "./queries";

/**
 * Cadastros > Metas de Visita (pedido do gestor, 0105/0106): meta por pessoa,
 * lugar e periodo (diario, semanal, quinzenal, mensal), com o "1 de 4" do
 * periodo corrente. Quem administra cadastros cadastra e ve todas; os demais
 * veem so as proprias (RLS).
 */

const COLUNAS = ["Pessoa", "Lugar", "Período", "Meta", "Início", "Período atual", "Feitas", "Situação", "Ações"];
const MIN_WIDTH = "min-w-[980px]";

export default function MetasDeVisitaPage() {
  return (
    <div className="space-y-4">
      <div className="animate-fade-in">
        <Breadcrumbs items={[{ label: "Cadastros" }, { label: "Metas de Visita" }]} />
      </div>

      <Suspense fallback={null}>
        <Formulario />
      </Suspense>

      <div className="overflow-hidden rounded-lg bg-brand-surface shadow-sm animate-fade-in-up" style={{ animationDelay: "80ms" }}>
        <Suspense fallback={<TabelaEsqueleto colunas={COLUNAS.length} minWidth={MIN_WIDTH} />}>
          <Tabela />
        </Suspense>
      </div>
    </div>
  );
}

async function Formulario() {
  if (!(await podeAdministrarCadastros())) return null;
  const { usuarios, sites } = await getOpcoesDoFormulario();
  return (
    <section className="overflow-hidden rounded-lg bg-brand-surface shadow-sm animate-fade-in-up">
      <h2 className="border-b border-slate-800 px-4 py-3 text-sm font-semibold text-white">Nova meta</h2>
      <MetaForm usuarios={usuarios} sites={sites} />
    </section>
  );
}

async function Tabela() {
  const [linhas, podeAdministrar] = await Promise.all([getMetas(), podeAdministrarCadastros()]);

  const hoje = hojeEmSaoPaulo();
  const rows = linhas.map((m) => {
    const batida = m.feitas >= m.meta;
    // "aaaa-mm-dd" compara como texto: a meta ainda nao comecou (0107).
    const naoComecou = m.iniciaEm > hoje;
    return [
      m.usuarioNome,
      m.siteNome,
      rotuloDoPeriodo(m.periodo),
      m.meta,
      dataNaTela(m.iniciaEm),
      m.inicio && m.fim && m.ativo ? intervaloNaTela(m.inicio, m.fim) : "",
      naoComecou || !m.ativo ? "" : `${m.feitas} de ${m.meta}`,
      m.encerradaEm ? (
        <span key="s" className="text-brand-muted">Encerrada em {dataNaTela(m.encerradaEm)}</span>
      ) : !m.ativo ? (
        <span key="s" className="text-brand-muted">Inativa</span>
      ) : naoComecou ? (
        <span key="s" className="text-brand-muted">Começa em {dataNaTela(m.iniciaEm)}</span>
      ) : batida ? (
        <span key="s" className="text-brand-green">Meta batida</span>
      ) : (
        <span key="s" className="text-amber-400">
          {m.meta - m.feitas === 1 ? "Falta 1" : `Faltam ${m.meta - m.feitas}`}
        </span>
      ),
      podeAdministrar && !m.encerradaEm ? (
        // "Encerrar" (0120), no lugar do antigo excluir: o historico fica no
        // relatorio de cumprimento. Sem periodo fechado, a funcao apaga.
        <form key="a" action={encerrarMeta}>
          <input type="hidden" name="id" value={m.id} />
          <button
            type="submit"
            title={`Encerrar a meta ${rotuloDoPeriodo(m.periodo).toLowerCase()} de ${m.usuarioNome} em ${m.siteNome}: deixa de contar a partir de hoje e os períodos já fechados continuam no relatório de cumprimento. Sem nenhum período fechado, ela é excluída.`}
            aria-label={`Encerrar a meta ${rotuloDoPeriodo(m.periodo).toLowerCase()} de ${m.usuarioNome} em ${m.siteNome}`}
            className="rounded-md border border-slate-700 p-1.5 text-slate-300 transition-colors hover:border-amber-500 hover:bg-amber-500/10 hover:text-amber-400"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </form>
      ) : (
        ""
      ),
    ];
  });

  return (
    <>
      <div className="flex items-center justify-between gap-4 border-b border-slate-800 px-4 py-3">
        <h1 className="flex items-center gap-2 text-sm font-semibold text-white">
          <ClipboardListIcon className="h-4 w-4" />
          Metas de Visita
        </h1>
      </div>
      <DataTable
        columns={COLUNAS}
        rows={rows}
        page={1}
        totalPages={1}
        totalItems={rows.length}
        buildPageHref={() => "?"}
        minWidth={MIN_WIDTH}
        emptyTitle="Nenhuma meta cadastrada"
        emptyDescription={podeAdministrar ? "Cadastre a primeira meta no formulário acima." : "As metas são cadastradas pela gestão."}
      />
    </>
  );
}
