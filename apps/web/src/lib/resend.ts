import "server-only";
import { Resend } from "resend";
import { MARCA, PORTAL_DA_MARCA } from "@/lib/marca";
import { montarHtmlDoEmail } from "@/lib/modelo-de-email";

// Server-only por definicao: nunca importado por componente "use client",
// entao process.env.RESEND_API_KEY nao precisa (nem pode) ser NEXT_PUBLIC_.
function requireServerEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Variável de ambiente ausente: ${name}. Confira o .env.local.`);
  }
  return value;
}

let resendClient: Resend | null = null;

function getResendClient(): Resend {
  if (!resendClient) {
    resendClient = new Resend(requireServerEnv("RESEND_API_KEY"));
  }
  return resendClient;
}

/**
 * Remetente de teste da Resend: so entrega para o e-mail dono da conta. Vale
 * enquanto `EMAIL_REMETENTE` (endereco do dominio verificado em Resend >
 * Domains) nao estiver configurada -- ver `configuracaoDoRemetente`.
 */
const REMETENTE_DE_TESTE = `${MARCA.nome} <onboarding@resend.dev>`;

/** Todos os e-mails do portal saem daqui: um remetente so, o do dominio quando houver. */
function remetente(): string {
  return process.env.EMAIL_REMETENTE?.trim() || REMETENTE_DE_TESTE;
}

/**
 * Remetente dos e-mails das ocorrencias, que vao para gente de fora (contatos
 * dos sites). `EMAIL_REMETENTE` (ex.: "Up Serviços <eventos@dominio>") so
 * deve ser configurada depois do dominio verificado na Resend. Sem ela o envio
 * fica em MODO DE TESTE: remetente de teste, e so o dono da conta Resend
 * (`ALERTA_OPERACAO_EMAIL`) recebe -- o resto espera na fila (migration 0065).
 */
export function configuracaoDoRemetente(): { remetente: string; somente: string[] | null } {
  if (process.env.EMAIL_REMETENTE?.trim()) return { remetente: remetente(), somente: null };
  const dono = process.env.ALERTA_OPERACAO_EMAIL?.trim().toLowerCase();
  return { remetente: REMETENTE_DE_TESTE, somente: dono ? [dono] : [] };
}

/**
 * Um e-mail de ocorrencia. `chave` vira a chave de idempotencia na Resend: um
 * reenvio da mesma linha da fila (a funcao caiu depois de enviar e antes de
 * marcar) nao chega duas vezes.
 */
export async function enviarEmailDeOcorrencia(mensagem: {
  remetente: string;
  para: string;
  assunto: string;
  texto: string;
  /** Versao com a marca (`modelo-de-email.ts`); o texto vai junto, sempre. */
  html?: string;
  chave: string;
  /** Arquivos anexados -- o PDF do checklist no aviso de inspecao (0080). */
  anexos?: { nome: string; conteudo: Uint8Array }[];
}): Promise<string | null> {
  const resend = getResendClient();
  const { data, error } = await resend.emails.send(
    {
      from: mensagem.remetente,
      to: mensagem.para,
      subject: mensagem.assunto,
      text: mensagem.texto,
      html: mensagem.html,
      attachments: mensagem.anexos?.map((anexo) => ({ filename: anexo.nome, content: Buffer.from(anexo.conteudo) })),
    },
    { idempotencyKey: mensagem.chave },
  );
  if (error) throw new Error(error.message);
  return data?.id ?? null;
}

export async function enviarAvisoSenhaAlterada(destinatario: string) {
  const resend = getResendClient();

  const { error } = await resend.emails.send({
    from: remetente(),
    to: destinatario,
    subject: "Sua senha foi alterada",
    text:
      `A senha da sua conta no ${PORTAL_DA_MARCA} foi alterada agora.\n\n` +
      "Se foi você, pode ignorar este e-mail.\n\n" +
      "Se não foi você, procure o administrador do sistema imediatamente: alguém " +
      "com acesso à sua sessão trocou sua senha.",
    html: montarHtmlDoEmail({
      selo: { texto: "Segurança", tom: "vermelho" },
      titulo: "Sua senha foi alterada",
      introducao: `A senha da sua conta no ${PORTAL_DA_MARCA} foi alterada agora.`,
      blocos: [
        {
          texto:
            "Se foi você, pode ignorar este e-mail.\nSe não foi você, procure o administrador do sistema imediatamente: alguém com acesso à sua sessão trocou sua senha.",
        },
      ],
      motivo: "Este aviso é enviado sempre que a senha da conta muda.",
    }),
  });

  if (error) {
    throw new Error(`Falha ao enviar aviso de troca de senha: ${error.message}`);
  }
}

/**
 * Alerta operacional (falha de lote de importação, silêncio prolongado) --
 * ver `api/importar/coletas/route.ts` e `api/cron/verificar-importacoes/route.ts`.
 *
 * Vai para `ALERTA_OPERACAO_EMAIL`, não para quem quer que seja. Sem
 * `EMAIL_REMETENTE` (ver `REMETENTE_DE_TESTE` acima), a entrega só funciona se
 * esse endereço for o mesmo da conta Resend.
 */
export async function enviarAlertaOperacional(assunto: string, corpo: string) {
  const resend = getResendClient();
  const destinatario = requireServerEnv("ALERTA_OPERACAO_EMAIL");

  const { error } = await resend.emails.send({
    from: remetente(),
    to: destinatario,
    subject: assunto,
    text: corpo,
    html: montarHtmlDoEmail({
      selo: { texto: "Alerta", tom: "vermelho" },
      titulo: assunto,
      blocos: [{ texto: corpo }],
      motivo: "Você recebe este alerta por cuidar da operação do sistema.",
    }),
  });

  if (error) {
    throw new Error(`Falha ao enviar alerta operacional: ${error.message}`);
  }
}
