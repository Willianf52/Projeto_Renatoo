import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Breadcrumbs } from "@/components/dashboard/Breadcrumbs";
import { PaginaDeFormularioEsqueleto } from "@/components/dashboard/EsqueletosDeListagem";
import { ClipboardListIcon } from "@/components/dashboard/icons";
import { podeEditarChecklist } from "@/lib/permissoes";
import { ModeloForm } from "../ModeloForm";
import { getOpcoesDeGrupos, getOpcoesDeResponsaveis, VALORES_DE_MODELO_NOVO } from "../queries";

/**
 * Pagina sem `async`: com Cache Components, o `await` no corpo travava a
 * navegacao ate tudo voltar -- ver `site-planta/novo/page.tsx`.
 */
export default function NovoModeloPage() {
  return (
    <Suspense fallback={<PaginaDeFormularioEsqueleto largura="max-w-4xl" campos={3} />}>
      <Conteudo />
    </Suspense>
  );
}

async function Conteudo() {
  // A policy da 0061 ja recusaria o insert, mas depois de preencher tudo.
  if (!(await podeEditarChecklist())) {
    redirect("/dashboard/checklistlab/modelos");
  }

  const [grupos, responsaveis] = await Promise.all([getOpcoesDeGrupos(), getOpcoesDeResponsaveis()]);

  return (
    <div className="space-y-4">
      <div className="animate-fade-in">
        <Breadcrumbs
          items={[{ label: "ChecklistLab" }, { label: "Modelos de Checklist" }, { label: "Novo" }]}
        />
      </div>

      <div
        className="max-w-4xl overflow-hidden rounded-lg bg-brand-surface shadow-sm animate-fade-in-up"
        style={{ animationDelay: "80ms" }}
      >
        <div className="border-b border-slate-800 px-4 py-3">
          <h1 className="flex items-center gap-2 text-sm font-semibold text-white">
            <ClipboardListIcon className="h-4 w-4" />
            Adicionar Checklist
          </h1>
        </div>

        <ModeloForm
          valoresIniciais={VALORES_DE_MODELO_NOVO}
          grupos={grupos}
          usuarios={responsaveis.usuarios}
          gruposDeUsuarios={responsaveis.gruposDeUsuarios}
        />
      </div>
    </div>
  );
}
