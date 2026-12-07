/**
 * A caixa de avisos da tela inicial (07/12/2026): com varios avisos de meta
 * a caixa ficava poluida -- um cartao por dia de meta diaria, cada um com a
 * lista inteira de lugares. Aqui so as regras, puras e testadas; a tela mora
 * em `componentes/CaixaDeAvisos.tsx`.
 *
 * Regra: avisos do MESMO ASSUNTO viram um cartao so, com o mais recente na
 * frente. O assunto sai da `chave` que o banco grava (`manutencao.notificar`):
 *   - `meta:SEMANAL:2026-11-30`              -> `meta:SEMANAL` (a meta da semana
 *     passada nao importa mais; a de hoje ja diz o que falta)
 *   - `vigia:resumo-diario:202612070000`     -> `vigia:resumo-diario`
 *   - `meta-nao-cumprida:<pessoa>:<dia>`     -> `meta-nao-cumprida` (o gestor
 *     ve um cartao so para todos que nao cumpriram, nao um por pessoa)
 * Aviso sem chave fica sozinho.
 */

export type Aviso = {
  id: number;
  tipo: string;
  titulo: string;
  texto: string;
  chave: string | null;
  criada_em: string;
};

export type GrupoDeAvisos = {
  assunto: string;
  /** O mais recente: e ele que aparece no cartao. */
  principal: Aviso;
  /** Os outros do mesmo assunto, do mais novo para o mais velho. */
  anteriores: Aviso[];
  /** Todos os ids do grupo: o "Ok" marca todos como lidos. */
  ids: number[];
};

/** Chaves em que o assunto e so o primeiro pedaco (o meio identifica a pessoa). */
const ASSUNTO_PELO_PRIMEIRO_PEDACO = new Set(["meta-nao-cumprida"]);

export function assuntoDoAviso(aviso: Pick<Aviso, "id" | "tipo" | "chave">): string {
  const chave = aviso.chave?.trim();
  if (!chave) return `aviso:${aviso.id}`;
  const pedacos = chave.split(":");
  if (ASSUNTO_PELO_PRIMEIRO_PEDACO.has(pedacos[0])) return `${aviso.tipo}|${pedacos[0]}`;
  if (pedacos.length === 1) return `${aviso.tipo}|${chave}`;
  return `${aviso.tipo}|${pedacos.slice(0, -1).join(":")}`;
}

/**
 * Agrupa por assunto, na ordem do aviso mais recente de cada grupo, e corta
 * em `maximo` cartoes. Os avisos de grupos cortados ficam de fora (aparecem
 * quando a pessoa limpar os de cima).
 */
export function agruparAvisos(avisos: Aviso[], maximo: number): GrupoDeAvisos[] {
  const ordenados = [...avisos].sort(
    (a, b) => Date.parse(b.criada_em) - Date.parse(a.criada_em) || b.id - a.id,
  );
  const grupos = new Map<string, GrupoDeAvisos>();
  for (const aviso of ordenados) {
    const assunto = assuntoDoAviso(aviso);
    const grupo = grupos.get(assunto);
    if (grupo) {
      grupo.anteriores.push(aviso);
      grupo.ids.push(aviso.id);
    } else {
      grupos.set(assunto, { assunto, principal: aviso, anteriores: [], ids: [aviso.id] });
    }
  }
  return [...grupos.values()].slice(0, maximo);
}

/**
 * O texto do aviso em linhas: o de meta vem como "Lugar A: 0 de 3; Lugar B:
 * 1 de 2." e fica uma linha por lugar.
 */
export function linhasDoTexto(texto: string): string[] {
  return texto
    .split(/;\s*|\n/)
    .map((linha) => linha.trim().replace(/\.$/, ""))
    .filter((linha) => linha.length > 0);
}
