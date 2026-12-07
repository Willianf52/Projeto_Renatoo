import { PORTAL_DA_MARCA } from "@/lib/marca";
import { montarHtmlDoEmail, type TomDoSelo } from "@/lib/modelo-de-email";
/**
 * Texto do aviso de checklist enviado: ao superior de quem enviou ("Enviar
 * E-mail para o Superior?" > Checklist, migration 0068) e aos gestores (0080). Puro e sem I/O, como
 * `emails-de-ocorrencia.ts`: quem busca os dados e envia e
 * `fila-de-emails-de-checklist.ts`; quem decide QUEM recebe e o banco.
 */

export type DadosDoChecklist = {
  /** "CONSULTORIA" | "CORRETIVA" (0042). */
  tipo: string;
  /** Nome do modelo; nulo na corretiva. */
  modelo: string | null;
  site: string;
  funcionario: string;
  /** ISO, como vem do banco. */
  enviadoEm: string;
  /** Respostas "Nao conforme" -- o "Nao" de pergunta Sim/Nao nao conta (0061). */
  naoConformidades: number;
  /** `notaDoChecklist` do shared; nula sem o que medir. */
  nota: number | null;
  /** Motivo digitado na corretiva. */
  motivo: string | null;
  /** Link absoluto para o detalhe no Historico de Checklist. */
  link: string;
  /** O PDF do checklist vai anexado (0080); falso quando nao deu para gerar. */
  comPdf?: boolean;
};

const DATA_HORA = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Sao_Paulo",
});

/** Quebra de linha no assunto viraria cabecalho forjado em alguns clientes. */
function umaLinha(texto: string): string {
  return texto.replace(/[\r\n]+/g, " ").trim();
}

function situacao(d: DadosDoChecklist): string {
  if (d.tipo === "CORRETIVA") return "Corretiva";
  if (d.naoConformidades === 0) return "Conforme";
  return `${d.naoConformidades} não ${d.naoConformidades === 1 ? "conformidade" : "conformidades"}`;
}

function tomDaSituacao(d: DadosDoChecklist): TomDoSelo {
  if (d.tipo === "CORRETIVA") return "azul";
  return d.naoConformidades === 0 ? "verde" : "laranja";
}

export function montarEmailDeChecklist(d: DadosDoChecklist): { assunto: string; texto: string; html: string } {
  const nomeDoChecklist = d.tipo === "CORRETIVA" ? "Corretiva" : (d.modelo ?? "Consultoria");
  // Como o aviso do sistema antigo: quem inspecionou qual lugar.
  const assunto = umaLinha(`Inspeção realizada - ${d.funcionario} - ${d.site} - ${nomeDoChecklist}`);

  const linhas = [
    `${d.funcionario} realizou uma inspeção em ${d.site}.`,
    "",
    `Checklist: ${d.tipo === "CORRETIVA" ? "Corretiva" : `Consultoria (${d.modelo ?? "sem modelo"})`}`,
    `Site: ${d.site}`,
    `Enviado em: ${DATA_HORA.format(new Date(d.enviadoEm))}`,
    `Situação: ${situacao(d)}`,
  ];
  if (d.nota !== null) linhas.push(`Nota: ${d.nota}%`);
  if (d.motivo?.trim()) linhas.push("", "Motivo:", d.motivo.trim());

  if (d.comPdf) linhas.push("", "O PDF do checklist vai anexado a este e-mail.");

  linhas.push(
    "",
    `Ver no portal: ${d.link}`,
    "",
    `Mensagem automática do ${PORTAL_DA_MARCA}. Você recebe este aviso por ser gestor no portal ou superior de ${umaLinha(d.funcionario)}.`,
  );

  const html = montarHtmlDoEmail({
    selo: { texto: situacao(d), tom: tomDaSituacao(d) },
    titulo: `Inspeção realizada em ${umaLinha(d.site)}`,
    introducao: `${umaLinha(d.funcionario)} enviou um checklist pelo aplicativo de campo.`,
    campos: [
      { rotulo: "Checklist", valor: d.tipo === "CORRETIVA" ? "Corretiva" : `Consultoria (${d.modelo ?? "sem modelo"})` },
      { rotulo: "Local", valor: d.site },
      { rotulo: "Inspetor", valor: d.funcionario },
      { rotulo: "Enviado em", valor: DATA_HORA.format(new Date(d.enviadoEm)) },
      { rotulo: "Situação", valor: situacao(d) },
      { rotulo: "Nota", valor: d.nota !== null ? `${d.nota}%` : null },
    ],
    blocos: d.motivo?.trim() ? [{ titulo: "Motivo", texto: d.motivo.trim() }] : [],
    nota: d.comPdf ? "O PDF do checklist está anexado a este e-mail." : undefined,
    botao: { texto: "Ver no portal", link: d.link },
    motivo: `Você recebe este aviso por ser gestor no portal ou superior de ${umaLinha(d.funcionario)}.`,
  });

  return { assunto, texto: linhas.join("\n"), html };
}
