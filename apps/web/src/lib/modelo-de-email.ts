import { MARCA } from "@/lib/marca";

/**
 * O visual dos e-mails automaticos (07/12/2026). Ate aqui todos saiam em
 * texto puro, e o dono os achou simples demais. Agora cada e-mail leva as
 * duas versoes: este HTML com a marca e o texto de sempre (quem nao mostra
 * HTML, ou bloqueia imagens, le o texto; e a versao em texto ajuda contra o
 * filtro de spam).
 *
 * Feito para cliente de e-mail, nao para navegador: tabelas, estilo inline,
 * nada de CSS externo, fonte web ou script. O logo e branco com fundo
 * transparente, por isso o topo e escuro (o navy da marca). Tudo que vem de
 * fora (nome de site, observacao digitada, corpo gravado no banco) passa por
 * `escapar`.
 *
 * Puro e sem I/O, como os `montarEmailDe*` que o usam.
 */

export type TomDoSelo = "verde" | "laranja" | "vermelho" | "azul";

export type ConteudoDoEmail = {
  /** Etiqueta acima do titulo: "Conforme", "Meta de visitas"... */
  selo: { texto: string; tom: TomDoSelo };
  titulo: string;
  /** Frase de abertura, em texto (escapado aqui). */
  introducao?: string;
  /** Pares rotulo/valor, em tabela. Valor vazio some. */
  campos?: { rotulo: string; valor: string | null | undefined }[];
  /** Blocos de texto livre com titulo ("Motivo", "Análise"...). */
  blocos?: { titulo?: string; texto: string }[];
  /** Destaque cinza, ex.: "O PDF do checklist está anexado". */
  nota?: string;
  botao?: { texto: string; link: string };
  /** Por que a pessoa recebe: vai no rodape. */
  motivo: string;
};

const CORES_DO_SELO: Record<TomDoSelo, { fundo: string; texto: string }> = {
  verde: { fundo: "#e3f7ec", texto: "#006b35" },
  laranja: { fundo: "#fff4e0", texto: "#8a5a00" },
  vermelho: { fundo: "#fdeaea", texto: "#a3242a" },
  azul: { fundo: "#e8eefc", texto: "#2b4fa8" },
};

const FONTE = "'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export function escapar(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Texto com quebras de linha vira paragrafos; linhas "- item" viram lista. */
export function textoEmHtml(texto: string): string {
  const partes: string[] = [];
  let lista: string[] = [];
  const fecharLista = () => {
    if (lista.length === 0) return;
    partes.push(
      `<ul style="margin:0 0 12px;padding-left:20px;color:#172033;font-size:14px;line-height:1.55">${lista
        .map((item) => `<li style="margin:2px 0">${escapar(item)}</li>`)
        .join("")}</ul>`,
    );
    lista = [];
  };
  for (const bruta of texto.split(/\r?\n/)) {
    const linha = bruta.trim();
    const item = /^[-•*]\s+(.*)$/.exec(linha);
    if (item) {
      lista.push(item[1]);
      continue;
    }
    fecharLista();
    if (linha) partes.push(`<p style="margin:0 0 12px;color:#172033;font-size:14px;line-height:1.55">${escapar(linha)}</p>`);
  }
  fecharLista();
  return partes.join("");
}

/** So http(s): um link de outro esquema nao vira botao. */
function linkSeguro(link: string): string | null {
  return /^https?:\/\//i.test(link.trim()) ? link.trim() : null;
}

export function montarHtmlDoEmail(c: ConteudoDoEmail): string {
  const selo = CORES_DO_SELO[c.selo.tom];
  const logo = `https://${MARCA.dominio}${MARCA.logo}`;

  const campos = (c.campos ?? []).filter((campo) => campo.valor != null && String(campo.valor).trim() !== "");
  const tabela = campos.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 8px">${campos
        .map(
          (campo) =>
            `<tr><td style="padding:10px 12px 10px 0;border-bottom:1px solid #e6e9ef;color:#5a6478;font-size:13px;width:38%;vertical-align:top">${escapar(campo.rotulo)}</td><td style="padding:10px 0;border-bottom:1px solid #e6e9ef;color:#172033;font-size:14px;font-weight:600;vertical-align:top">${escapar(String(campo.valor))}</td></tr>`,
        )
        .join("")}</table>`
    : "";

  const blocos = (c.blocos ?? [])
    .filter((bloco) => bloco.texto.trim())
    .map(
      (bloco) =>
        `<div style="margin:18px 0 0">${bloco.titulo ? `<p style="margin:0 0 6px;color:#5a6478;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.05em">${escapar(bloco.titulo)}</p>` : ""}${textoEmHtml(bloco.texto)}</div>`,
    )
    .join("");

  const nota = c.nota
    ? `<p style="margin:20px 0 0;padding:12px 14px;background:#f3f5f9;border-radius:8px;color:#4a5568;font-size:13px;line-height:1.5">${escapar(c.nota)}</p>`
    : "";

  const link = c.botao ? linkSeguro(c.botao.link) : null;
  const botao =
    c.botao && link
      ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 4px"><tr><td style="background:#006b35;border-radius:8px"><a href="${escapar(link)}" target="_blank" style="display:inline-block;padding:12px 22px;color:#ffffff;font-family:${FONTE};font-size:14px;font-weight:700;text-decoration:none">${escapar(c.botao.texto)}</a></td></tr></table>`
      : "";

  const introducao = c.introducao
    ? `<p style="margin:0 0 18px;color:#4a5568;font-size:14px;line-height:1.55">${escapar(c.introducao)}</p>`
    : "";

  return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escapar(c.titulo)}</title></head>
<body style="margin:0;padding:0;background:#f3f5f9">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f5f9;padding:28px 12px;font-family:${FONTE}">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden">
<tr><td style="background:#03031a;padding:20px 28px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td><img src="${escapar(logo)}" width="84" alt="${escapar(MARCA.nome)}" style="display:block;border:0;color:#ffffff;font-size:16px;font-weight:700"></td><td align="right" style="color:#a0aec0;font-size:12px;letter-spacing:.06em;text-transform:uppercase">${escapar(MARCA.nomeDoPortal)}</td></tr></table></td></tr>
<tr><td style="height:4px;background:#00e676;font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td style="padding:28px">
<span style="display:inline-block;padding:4px 10px;border-radius:999px;background:${selo.fundo};color:${selo.texto};font-size:12px;font-weight:700">${escapar(c.selo.texto)}</span>
<h1 style="margin:14px 0 8px;font-size:20px;line-height:1.3;color:#172033;font-weight:700">${escapar(c.titulo)}</h1>
${introducao}${tabela}${blocos}${nota}${botao}
</td></tr>
<tr><td style="padding:18px 28px;background:#f8f9fb;border-top:1px solid #e6e9ef;color:#7a8499;font-size:12px;line-height:1.5">Mensagem automática do ${escapar(MARCA.nomeDoPortal)} da ${escapar(MARCA.nome)}. ${escapar(c.motivo)}<br>Não responda este e-mail.</td></tr>
</table>
</td></tr>
</table>
</body></html>`;
}
