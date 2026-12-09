import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/dashboard/Breadcrumbs";
import { PaginaDeFormularioEsqueleto } from "@/components/dashboard/EsqueletosDeListagem";
import { EyeIcon } from "@/components/dashboard/icons";
import { Button } from "@/components/Button";
import { idNaUrl } from "@/lib/id-na-url";
import { createClient } from "@/lib/supabase/server";
import {
  ENVIOS_DE_EMAIL,
  IMAGENS_NO_PDF,
  LAYOUTS_DO_PDF,
  MODULOS,
  ORDENACOES,
  RESPOSTAS_NO_PDF,
  rotuloDe,
  TIPOS_DE_CALCULO,
  TIPOS_DE_PREENCHIMENTO,
  VISUALIZACOES_NO_APP,
} from "../opcoes";
import { getModelo, getOpcoesDeGrupos, getOpcoesDeResponsaveis } from "../queries";

const LISTAGEM = "/dashboard/checklistlab/modelos";

/**
 * "Visualizar Checklist/Perguntas" da lista do antigo: o cadastro do checklist
 * e as perguntas dele, so leitura. Aberta a quem ve a listagem.
 */
export default function VisualizarModeloPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PaginaDeFormularioEsqueleto largura="max-w-4xl" campos={6} />}>
      <Conteudo params={params} />
    </Suspense>
  );
}

function nomesDe(ids: string[], opcoes: { value: string; label: string }[]): string {
  const porId = new Map(opcoes.map((opcao) => [opcao.value, opcao.label]));
  return ids
    .map((id) => porId.get(id))
    .filter((nome): nome is string => Boolean(nome))
    .sort((a, b) => a.localeCompare(b, "pt-BR"))
    .join(", ");
}

async function Conteudo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const idNumerico = idNaUrl(id);
  if (idNumerico === null) notFound();

  const supabase = await createClient();
  const [modelo, grupos, responsaveis, perguntas] = await Promise.all([
    getModelo(idNumerico),
    getOpcoesDeGrupos(),
    getOpcoesDeResponsaveis(),
    supabase
      .from("perguntas_checklist")
      .select("id, ordem, texto, ativo, grupos_perguntas ( nome )")
      .eq("modelo_id", idNumerico)
      .order("ordem"),
  ]);
  if (!modelo) notFound();
  if (perguntas.error) throw perguntas.error;

  const campos: [string, string][] = [
    ["Nome", modelo.nome],
    ["Descrição", modelo.descricao],
    ["Ordenação das perguntas", rotuloDe(ORDENACOES, modelo.ordemAleatoria ? "1" : "2")],
    ["Ordenação das respostas", rotuloDe(ORDENACOES, modelo.ordemRespostasAleatoria ? "1" : "2")],
    ["Usuários", nomesDe(modelo.usuarios, responsaveis.usuarios)],
    ["Grupo de Usuários", nomesDe(modelo.gruposDeUsuarios, responsaveis.gruposDeUsuarios)],
    ["Grupo de Sites", modelo.padrao ? "Todo grupo sem modelo próprio" : nomesDe(modelo.grupos, grupos)],
    ["Email", modelo.emails],
    ["Envio Email", rotuloDe(ENVIOS_DE_EMAIL, modelo.envioEmail)],
    ["Assinaturas", modelo.quantidadeDeAssinaturas === 1 ? "1 assinatura" : "2 assinaturas"],
    ["Requer aprovação", modelo.exigeAprovacao ? "Sim" : "Não"],
    ["Exibir campo assinatura no PDF", modelo.exibirAssinaturaNoPdf ? "Sim" : "Não"],
    ["Módulo", rotuloDe(MODULOS, modelo.modulo)],
    ["Qtd. mínima de caracteres no campo Observação", modelo.minCaracteresObservacao],
    ["Tipo Preenchimento", rotuloDe(TIPOS_DE_PREENCHIMENTO, modelo.tipoPreenchimento)],
    ["Tipo de cálculo do valor do checklist", rotuloDe(TIPOS_DE_CALCULO, modelo.tipoCalculo)],
    ["Visualização Formulário - APP", rotuloDe(VISUALIZACOES_NO_APP, modelo.visualizacaoApp)],
    [
      "Layout PDF",
      [
        rotuloDe(LAYOUTS_DO_PDF, modelo.layoutPdf),
        rotuloDe(RESPOSTAS_NO_PDF, modelo.layoutPdfRespostas),
        rotuloDe(IMAGENS_NO_PDF, modelo.layoutPdfImagens),
      ].join(", "),
    ],
    ["Foto obrigatória em todas as perguntas", modelo.fotoObrigatoria ? "Sim" : "Não"],
    ["Status", modelo.ativo ? "Ativo" : "Inativo"],
  ];

  return (
    <div className="space-y-4">
      <div className="animate-fade-in">
        <Breadcrumbs items={[{ label: "ChecklistLab" }, { label: "Modelos de Checklist" }, { label: modelo.nome }]} />
      </div>

      <div className="max-w-4xl overflow-hidden rounded-lg bg-brand-surface shadow-sm animate-fade-in-up">
        <div className="flex items-center justify-between gap-4 border-b border-slate-800 px-4 py-3">
          <h1 className="flex items-center gap-2 text-sm font-semibold text-white">
            <EyeIcon className="h-4 w-4" />
            Visualizar Checklist
          </h1>
          <Button href={LISTAGEM} variant="secondary">
            Voltar
          </Button>
        </div>

        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 p-4 sm:grid-cols-2">
          {campos.map(([rotulo, valor]) => (
            <div key={rotulo}>
              <dt className="text-xs font-medium uppercase tracking-wide text-brand-muted">{rotulo}</dt>
              <dd className="mt-0.5 whitespace-pre-line break-words text-sm text-white">{valor}</dd>
            </div>
          ))}
        </dl>

        <div className="border-t border-slate-800 p-4">
          <h2 className="mb-3 text-sm font-semibold text-white">Perguntas ({perguntas.data.length})</h2>
          {perguntas.data.length === 0 ? (
            <p className="text-sm text-brand-muted">Nenhuma pergunta cadastrada neste checklist.</p>
          ) : (
            <ol className="space-y-1.5 text-sm text-white">
              {perguntas.data.map((pergunta) => (
                <li key={pergunta.id} className={pergunta.ativo ? "" : "opacity-60"}>
                  <span className="text-brand-muted">{pergunta.ordem}.</span> {pergunta.texto}
                  {pergunta.grupos_perguntas?.nome && (
                    <span className="text-xs text-brand-muted"> ({pergunta.grupos_perguntas.nome})</span>
                  )}
                  {!pergunta.ativo && <span className="text-xs text-brand-muted"> (inativa)</span>}
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}
