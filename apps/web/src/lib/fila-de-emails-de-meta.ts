import "server-only";

import type { ResultadoDaFila } from "@/lib/fila-de-emails-de-ocorrencia";
import { erro } from "@/lib/log";
import { PORTAL_DA_MARCA } from "@/lib/marca";
import { montarHtmlDoEmail } from "@/lib/modelo-de-email";
import { lerConfiguracaoDoCliente, remetenteComNome } from "@/lib/configuracao-do-cliente";
import { configuracaoDoRemetente, enviarEmailDeOcorrencia } from "@/lib/resend";
import type { createAdminClient } from "@/lib/supabase/admin";

type Admin = ReturnType<typeof createAdminClient>;

/** Os mesmos limites das outras filas: a Resend aceita 2 envios/s. */
const INTERVALO_MS = 600;
const LOTE = 20;
const TENTATIVAS = 3;

const espera = (ms: number) => new Promise((resolver) => setTimeout(resolver, ms));

/** Quebra de linha no assunto viraria cabecalho forjado em alguns clientes. */
function umaLinha(texto: string): string {
  return texto.replace(/[\r\n]+/g, " ").trim();
}

/**
 * O corpo vem pronto do banco: de `manutencao.avisar_metas_nao_cumpridas`
 * (0123, tipo META), que sabe quem nao cumpriu a meta, ou de
 * `manutencao.alertar` (0124, tipo ALERTA), o vigia do sistema. Aqui entram
 * so o link e o rodape, que dependem do dominio do portal.
 */
export function montarEmailDeMeta(d: { assunto: string; corpo: string; origem: string; tipo?: string | null }): {
  assunto: string;
  texto: string;
  html: string;
} {
  const rodape =
    d.tipo === "ALERTA"
      ? [
          `Portal: ${d.origem}`,
          "",
          `Mensagem automática do vigia do ${PORTAL_DA_MARCA}, que confere o sistema a cada 15 minutos. Você recebe este alerta por estar na lista de quem cuida do sistema.`,
        ]
      : [
          `Cumprimento de Metas no portal: ${d.origem}/dashboard/inspecoes/relatorios/cumprimento-de-metas`,
          "",
          `Mensagem automática do ${PORTAL_DA_MARCA}. Você recebe este aviso por acompanhar as metas de visita da equipe.`,
        ];
  const texto = [d.corpo.trim(), "", ...rodape].join("\n");
  const alerta = d.tipo === "ALERTA";
  const html = montarHtmlDoEmail({
    selo: alerta ? { texto: "Vigia do sistema", tom: "azul" } : { texto: "Meta de visitas", tom: "laranja" },
    // "Alerta do sistema: Resumo do dia..." -> o prefixo ja esta no selo.
    titulo: umaLinha(d.assunto).replace(/^Alerta do sistema:\s*/i, ""),
    blocos: [{ texto: d.corpo.trim() }],
    botao: alerta
      ? { texto: "Abrir o portal", link: d.origem }
      : { texto: "Ver Cumprimento de Metas", link: `${d.origem}/dashboard/inspecoes/relatorios/cumprimento-de-metas` },
    motivo: alerta
      ? "Você recebe este alerta por estar na lista de quem cuida do sistema."
      : "Você recebe este aviso por acompanhar as metas de visita da equipe.",
  });
  return { assunto: umaLinha(d.assunto), texto, html };
}

/**
 * Esvazia (um lote d)a fila `meta_emails` (migration 0122): o aviso aos
 * gestores de quem nao cumpriu a meta de visitas (0123) e os alertas do vigia
 * (0124). Mesmo caminho das filas de
 * ocorrencia e de checklist, chamado pela mesma rota e pelo mesmo cron.
 * Nunca registra endereco de e-mail em log, so ids.
 */
export async function processarFilaDeEmailsDeMeta(
  admin: Admin,
  origem: string,
  idRequisicao: string,
): Promise<ResultadoDaFila> {
  const { remetente: remetenteBase, somente } = configuracaoDoRemetente();
  const remetente = remetenteComNome(remetenteBase, await lerConfiguracaoDoCliente(admin));
  if (somente && somente.length === 0) return { enviados: 0, falhas: 0 };

  const { data: lote, error } = await admin.rpc("reservar_emails_de_meta", {
    p_limite: LOTE,
    p_somente: somente ?? undefined,
  });
  if (error) {
    erro(idRequisicao, "Fila de e-mails de meta: falha ao reservar o lote.", error);
    return { enviados: 0, falhas: 0 };
  }
  if (!lote?.length) return { enviados: 0, falhas: 0 };

  let enviados = 0;
  let falhas = 0;

  for (const [i, linha] of lote.entries()) {
    if (i > 0) await espera(INTERVALO_MS);
    try {
      const { assunto, texto, html } = montarEmailDeMeta({ assunto: linha.assunto, corpo: linha.corpo, origem, tipo: linha.tipo });
      const idExterno = await enviarEmailDeOcorrencia({
        remetente,
        para: linha.destinatario,
        assunto,
        texto,
        html,
        chave: `meta-email-${linha.id}`,
      });
      await admin
        .from("meta_emails")
        .update({ status: "ENVIADO", enviado_em: new Date().toISOString(), id_externo: idExterno, erro: null })
        .eq("id", linha.id);
      enviados += 1;
    } catch (falha) {
      falhas += 1;
      const mensagem = falha instanceof Error ? falha.message : String(falha);
      const { data: atual } = await admin.from("meta_emails").select("tentativas").eq("id", linha.id).maybeSingle();
      await admin
        .from("meta_emails")
        .update({
          status: (atual?.tentativas ?? TENTATIVAS) >= TENTATIVAS ? "FALHOU" : "PENDENTE",
          erro: mensagem.slice(0, 500),
        })
        .eq("id", linha.id);
      erro(idRequisicao, `Fila de e-mails de meta: falha no envio da linha ${linha.id}.`, mensagem);
    }
  }

  return { enviados, falhas };
}
