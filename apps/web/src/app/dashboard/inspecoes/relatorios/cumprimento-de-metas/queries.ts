import { PERIODOS, rotuloDoPeriodo } from "@/app/dashboard/cadastros/metas-de-visita/periodos";
import { dataValida, FUSO_DO_PROJETO } from "@/lib/data-hora";
import { filtroDeUuid } from "@/lib/id-na-url";
import { createClient } from "@/lib/supabase/server";

/**
 * Inspecoes > Relatorios > Cumprimento de Metas de Visita (30/11/2026, 0119):
 * cada periodo JA FECHADO de cada meta ativa, com visitas feitas e se cumpriu.
 * A tela de Metas de Visita mostra so o periodo em andamento; aqui fica o
 * historico de quem nao cumpriu. Decisoes do dono: GESTOR e SUPERVISOR; abre
 * filtrando "Nao cumpriu"; o periodo em andamento nao entra.
 */

export type SearchParams = Record<string, string | string[] | undefined>;

export function primeiro(valor: string | string[] | undefined): string | undefined {
  return (Array.isArray(valor) ? valor[0] : valor) || undefined;
}

export const SITUACOES = [
  { value: "nao_cumpriu", label: "Não cumpriu" },
  { value: "cumpriu", label: "Cumpriu" },
  { value: "todas", label: "Todas" },
] as const;

export type Situacao = (typeof SITUACOES)[number]["value"];

export type Filtros = {
  dataInicial: string;
  dataFinal: string;
  situacao: Situacao;
  pessoa?: string;
  periodo?: string;
};

export function hojeEmBrasilia(agora: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSO_DO_PROJETO }).format(agora);
}

function diasAntes(dia: string, dias: number): string {
  const data = new Date(`${dia}T00:00:00Z`);
  data.setUTCDate(data.getUTCDate() - dias);
  return data.toISOString().slice(0, 10);
}

/** Sem datas na URL, os ultimos 30 dias; sem situacao, "Nao cumpriu". */
export function extrairFiltros(params: SearchParams, agora: Date = new Date()): Filtros {
  const hoje = hojeEmBrasilia(agora);
  const situacao = primeiro(params.situacao);
  const periodo = primeiro(params.periodo);
  return {
    dataInicial: dataValida(primeiro(params.data_inicial)) ?? diasAntes(hoje, 29),
    dataFinal: dataValida(primeiro(params.data_final)) ?? hoje,
    situacao: SITUACOES.some((s) => s.value === situacao) ? (situacao as Situacao) : "nao_cumpriu",
    pessoa: filtroDeUuid(primeiro(params.pessoa)),
    periodo: PERIODOS.some((p) => p.value === periodo) ? periodo : undefined,
  };
}

/** O mesmo teto da funcao do banco (0119). */
export function periodoValido(filtros: Filtros): boolean {
  const inicio = Date.parse(`${filtros.dataInicial}T00:00:00Z`);
  const fim = Date.parse(`${filtros.dataFinal}T00:00:00Z`);
  return fim >= inicio && (fim - inicio) / 86_400_000 <= 366;
}

export type LinhaDeCumprimento = {
  pessoa: string;
  usuarioId: string;
  lugar: string;
  periodo: string;
  inicio: string;
  ultimoDia: string;
  meta: number;
  feitas: number;
  cumpriu: boolean;
};

type LinhaDoBanco = {
  pessoa: string;
  usuario_id: string;
  lugar: string;
  periodo: string;
  inicio: string;
  ultimo_dia: string;
  quantidade: number;
  feitas: number;
  cumpriu: boolean;
};

/** Pessoa, periodo e situacao sao filtrados aqui: a funcao devolve o periodo inteiro, ja recortado pelo RLS. */
export function aplicarFiltros(linhas: LinhaDoBanco[], filtros: Filtros): LinhaDeCumprimento[] {
  return linhas
    .filter((l) => !filtros.pessoa || l.usuario_id === filtros.pessoa)
    .filter((l) => !filtros.periodo || l.periodo === filtros.periodo)
    .filter((l) => filtros.situacao === "todas" || l.cumpriu === (filtros.situacao === "cumpriu"))
    .map((l) => ({
      pessoa: l.pessoa,
      usuarioId: l.usuario_id,
      lugar: l.lugar,
      periodo: l.periodo,
      inicio: l.inicio,
      ultimoDia: l.ultimo_dia,
      meta: l.quantidade,
      feitas: l.feitas,
      cumpriu: l.cumpriu,
    }));
}

export async function getCumprimento(filtros: Filtros): Promise<{ linhas: LinhaDeCumprimento[]; pessoas: Opcao[] }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("relatorio_cumprimento_de_metas", {
    p_inicio: filtros.dataInicial,
    p_fim: filtros.dataFinal,
  });
  if (error) throw error;
  const todas = data ?? [];
  // As pessoas do filtro sao as que tem meta no periodo, e nao a lista inteira de usuarios.
  const pessoas = [...new Map(todas.map((l) => [l.usuario_id, l.pessoa])).entries()]
    .map(([value, label]) => ({ value, label: label || "(sem nome)" }))
    .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
  return { linhas: aplicarFiltros(todas, filtros), pessoas };
}

export type Opcao = { value: string; label: string };

function diaMes(iso: string): string {
  const [, mes, dia] = iso.split("-");
  return `${dia}/${mes}`;
}

/** "06/01" para um dia so; "05/01 a 11/01" para o resto. */
export function intervalo(inicio: string, ultimoDia: string): string {
  const ano = ultimoDia.slice(0, 4);
  return inicio === ultimoDia ? `${diaMes(inicio)}/${ano}` : `${diaMes(inicio)} a ${diaMes(ultimoDia)}/${ano}`;
}

export const COLUNAS = ["Pessoa", "Lugar", "Tipo de meta", "Período", "Meta", "Feitas", "Situação"];

export function linhaDaTabela(l: LinhaDeCumprimento): string[] {
  return [
    l.pessoa,
    l.lugar,
    rotuloDoPeriodo(l.periodo),
    intervalo(l.inicio, l.ultimoDia),
    String(l.meta),
    String(l.feitas),
    l.cumpriu ? "Cumpriu" : "Não cumpriu",
  ];
}

/** Os numeros do topo, sobre as linhas da tela (ja filtradas). */
export function resumo(linhas: LinhaDeCumprimento[]): { periodos: number; naoCumpridos: number; pessoasAbaixo: number } {
  const abaixo = linhas.filter((l) => !l.cumpriu);
  return {
    periodos: linhas.length,
    naoCumpridos: abaixo.length,
    pessoasAbaixo: new Set(abaixo.map((l) => l.usuarioId)).size,
  };
}

export function nomeDoArquivo(filtros: Filtros): string {
  return `cumprimento-de-metas-${filtros.dataInicial}-a-${filtros.dataFinal}.csv`;
}
