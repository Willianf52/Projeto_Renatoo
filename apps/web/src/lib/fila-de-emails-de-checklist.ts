import "server-only";

import { notaDoChecklist, tipoDeResposta, type RespostaDoChecklist } from "@projeto-renatoo/shared";
import { montarEmailDeChecklist } from "@/lib/emails-de-checklist";
import { gerarPdfDoChecklist } from "@/lib/pdf-do-checklist";
import type { ResultadoDaFila } from "@/lib/fila-de-emails-de-ocorrencia";
import { erro } from "@/lib/log";
import { lerConfiguracaoDoCliente, remetenteComNome } from "@/lib/configuracao-do-cliente";
import { configuracaoDoRemetente, enviarEmailDeOcorrencia } from "@/lib/resend";
import type { createAdminClient } from "@/lib/supabase/admin";

type Admin = ReturnType<typeof createAdminClient>;

/** Os mesmos limites da fila das ocorrencias: a Resend aceita 2 envios/s. */
const INTERVALO_MS = 600;
const LOTE = 20;
const TENTATIVAS = 3;

const espera = (ms: number) => new Promise((resolver) => setTimeout(resolver, ms));

type ChecklistDoEmail = {
  id: number;
  tipo: string;
  motivo: string | null;
  criado_em: string;
  modelo_id: number | null;
  modelos_checklist: { nome: string; tipo_calculo?: string | null } | null;
  visitas: { sites: { nome: string } | null; profiles: { nome_completo: string | null } | null } | null;
  checklist_respostas: { resposta: string; perguntas_checklist: { tipo_resposta: string; peso?: number | null } | null }[];
};

/** "Nao conforme" e nota, pela mesma regra do Historico (`montarLinha`). */
export function resumoDasRespostas(
  respostas: ChecklistDoEmail["checklist_respostas"],
  calculo: { tipoCalculo?: string | null; totalPerguntas?: number } = {},
): {
  naoConformidades: number;
  nota: number | null;
} {
  const comTipo = respostas
    .filter((r): r is typeof r & { resposta: RespostaDoChecklist } => ["SIM", "NAO", "NA"].includes(r.resposta))
    .map((r) => ({
      tipo: tipoDeResposta(r.perguntas_checklist?.tipo_resposta),
      resposta: r.resposta,
      peso: r.perguntas_checklist?.peso ?? 1,
    }));

  return {
    naoConformidades: comTipo.filter((r) => r.tipo !== "SN" && r.resposta === "NAO").length,
    nota: notaDoChecklist(comTipo, calculo),
  };
}

/**
 * Esvazia (um lote d)a fila `checklist_emails` (migration 0068): o aviso ao
 * superior de quem enviou o checklist. Mesmo caminho da fila das ocorrencias
 * (`fila-de-emails-de-ocorrencia.ts`), chamado pela mesma rota e pelo mesmo
 * cron. Nunca registra endereco de e-mail em log -- so ids.
 */
export async function processarFilaDeEmailsDeChecklist(
  admin: Admin,
  origem: string,
  idRequisicao: string,
): Promise<ResultadoDaFila> {
  const { remetente: remetenteBase, somente } = configuracaoDoRemetente();
  // "Usar Nome Fantasia no FROM dos emails" (Cadastros > Cliente, 0085).
  const remetente = remetenteComNome(remetenteBase, await lerConfiguracaoDoCliente(admin));
  if (somente && somente.length === 0) return { enviados: 0, falhas: 0 };

  const { data: lote, error } = await admin.rpc("reservar_emails_de_checklist", {
    p_limite: LOTE,
    p_somente: somente ?? undefined,
  });
  if (error) {
    erro(idRequisicao, "Fila de e-mails de checklist: falha ao reservar o lote.", error);
    return { enviados: 0, falhas: 0 };
  }
  if (!lote?.length) return { enviados: 0, falhas: 0 };

  const { data: checklists, error: erroDeLeitura } = await admin
    .from("checklists_visita")
    .select(
      `id, tipo, motivo, criado_em, modelo_id,
       modelos_checklist ( nome, tipo_calculo ),
       visitas ( sites ( nome ), profiles ( nome_completo ) ),
       checklist_respostas ( resposta, perguntas_checklist ( tipo_resposta, peso ) )`,
    )
    .in("id", [...new Set(lote.map((l) => l.checklist_id))]);
  if (erroDeLeitura) {
    erro(idRequisicao, "Fila de e-mails de checklist: falha ao ler os checklists do lote.", erroDeLeitura);
    // Ficam ENVIANDO; a proxima reserva devolve a fila depois de 10 minutos.
    return { enviados: 0, falhas: 0 };
  }

  const porId = new Map(((checklists ?? []) as unknown as ChecklistDoEmail[]).map((c) => [c.id, c]));

  // Perguntas ativas de cada modelo do lote, para o % de Preenchimento (0125).
  // Falhou a leitura, a nota desse tipo sai sobre as respondidas.
  const modelosDoLote = [...new Set([...porId.values()].flatMap((c) => (c.modelo_id === null ? [] : [c.modelo_id])))];
  const perguntasPorModelo = new Map<number, number>();
  if (modelosDoLote.length > 0) {
    const { data: perguntas } = await admin
      .from("perguntas_checklist")
      .select("modelo_id")
      .eq("ativo", true)
      .in("modelo_id", modelosDoLote);
    for (const { modelo_id } of perguntas ?? []) perguntasPorModelo.set(modelo_id, (perguntasPorModelo.get(modelo_id) ?? 0) + 1);
  }

  // Um PDF por checklist, e nao por destinatario: o mesmo checklist vai para
  // todos os gestores do lote. Falhou o PDF, o aviso sai sem o anexo -- quem
  // recebe ainda tem o "Ver no portal", e saber da inspecao vale mais que o
  // arquivo.
  const pdfs = new Map<number, Promise<{ arquivo: Uint8Array; nome: string } | null>>();
  const pdfDo = (checklistId: number) => {
    if (!pdfs.has(checklistId)) {
      pdfs.set(
        checklistId,
        gerarPdfDoChecklist(admin, checklistId).catch((falha) => {
          erro(idRequisicao, `Fila de e-mails de checklist: PDF do checklist ${checklistId} nao gerado.`, falha);
          return null;
        }),
      );
    }
    return pdfs.get(checklistId)!;
  };

  let enviados = 0;
  let falhas = 0;

  for (const [i, linha] of lote.entries()) {
    if (i > 0) await espera(INTERVALO_MS);

    const c = porId.get(linha.checklist_id);
    try {
      if (!c) throw new Error("checklist não encontrado");
      const pdf = await pdfDo(c.id);
      const { assunto, texto, html } = montarEmailDeChecklist({
        comPdf: pdf !== null,
        tipo: c.tipo,
        modelo: c.modelos_checklist?.nome ?? null,
        site: c.visitas?.sites?.nome ?? "Site",
        funcionario: c.visitas?.profiles?.nome_completo ?? "Funcionário",
        enviadoEm: c.criado_em,
        motivo: c.motivo,
        link: `${origem}/dashboard/checklistlab/historico-de-checklist/${c.id}`,
        ...resumoDasRespostas(c.checklist_respostas ?? [], {
          tipoCalculo: c.modelos_checklist?.tipo_calculo,
          totalPerguntas: c.modelo_id === null ? undefined : perguntasPorModelo.get(c.modelo_id),
        }),
      });

      const idExterno = await enviarEmailDeOcorrencia({
        remetente,
        para: linha.destinatario,
        assunto,
        texto,
        html,
        chave: `checklist-email-${linha.id}`,
        anexos: pdf ? [{ nome: pdf.nome, conteudo: pdf.arquivo }] : undefined,
      });

      await admin
        .from("checklist_emails")
        .update({ status: "ENVIADO", enviado_em: new Date().toISOString(), id_externo: idExterno, erro: null })
        .eq("id", linha.id);
      enviados += 1;
    } catch (falha) {
      falhas += 1;
      const mensagem = falha instanceof Error ? falha.message : String(falha);
      const { data: atual } = await admin.from("checklist_emails").select("tentativas").eq("id", linha.id).maybeSingle();
      await admin
        .from("checklist_emails")
        .update({
          status: (atual?.tentativas ?? TENTATIVAS) >= TENTATIVAS ? "FALHOU" : "PENDENTE",
          erro: mensagem.slice(0, 500),
        })
        .eq("id", linha.id);
      erro(idRequisicao, `Fila de e-mails de checklist: falha no envio da linha ${linha.id}.`, mensagem);
    }
  }

  return { enviados, falhas };
}
