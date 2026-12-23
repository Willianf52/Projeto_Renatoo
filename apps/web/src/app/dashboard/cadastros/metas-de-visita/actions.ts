"use server";

import { revalidatePath } from "next/cache";
import { texto } from "@/lib/form-data";
import { traduzirErroPostgres } from "@/lib/postgrest-errors";
import { createClient } from "@/lib/supabase/server";
import { ehPeriodo, lerDataDeInicio } from "./periodos";

/**
 * Gravacoes das metas de visita (0105/0106, 0120). Quem pode mora no RLS
 * (quem administra cadastros). Salvar a mesma pessoa, lugar e periodo corrige
 * ou troca a meta, em vez de recusar por duplicidade: e o jeito de "editar"
 * sem tela a mais.
 */

const TELA = "/dashboard/cadastros/metas-de-visita";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MENSAGENS = {
  duplicado: "Essa pessoa já tem meta nesse lugar e período.",
  semPermissao: "Você não tem permissão para cadastrar metas.",
  fkInvalida: "A pessoa ou o lugar escolhido não existe mais.",
  generico: "Não foi possível salvar a meta. Tente novamente.",
};

/** O que a pessoa preencheu, como veio do formulario: volta junto do erro. */
export type ValoresDaMeta = {
  usuarioId: string;
  siteId: string;
  periodo: string;
  quantidade: string;
  iniciaEm: string;
};

export type EstadoDaMeta = { erro?: string; ok?: string; valores?: ValoresDaMeta };

export async function salvarMeta(_estado: EstadoDaMeta, formData: FormData): Promise<EstadoDaMeta> {
  // Depois de um erro, o formulario volta com o que a pessoa tinha preenchido
  // (23/12/2026). Antes voltava tudo vazio e ela escolhia tudo de novo.
  const valores: ValoresDaMeta = {
    usuarioId: texto(formData, "usuario_id"),
    siteId: texto(formData, "site_id"),
    periodo: texto(formData, "periodo"),
    quantidade: texto(formData, "quantidade"),
    iniciaEm: texto(formData, "inicia_em"),
  };
  const erro = (mensagem: string): EstadoDaMeta => ({ erro: mensagem, valores });

  const usuarioId = texto(formData, "usuario_id");
  const siteId = Number(texto(formData, "site_id"));
  const periodo = texto(formData, "periodo");
  const quantidade = Number(texto(formData, "quantidade"));
  const iniciaEm = lerDataDeInicio(texto(formData, "inicia_em"));

  if (!UUID.test(usuarioId)) return erro("Escolha a pessoa.");
  if (!Number.isSafeInteger(siteId) || siteId <= 0) return erro("Escolha o lugar.");
  if (!ehPeriodo(periodo)) return erro("Escolha o período.");
  if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > 200) {
    return erro("A meta deve ser de 1 a 200 visitas.");
  }
  // Na quinzenal, a data ancora os blocos de 15 dias corridos (0107).
  if (!iniciaEm) return erro("Informe a data de início.");

  const supabase = await createClient();
  // Uma funcao so (0120): cria, corrige na mesma data ou TROCA -- a meta
  // antiga fica encerrada na data da nova, e o historico do relatorio de
  // cumprimento segue com a quantidade antiga (decisao do dono, 30/11/2026).
  const { data, error } = await supabase.rpc("salvar_meta_de_visita", {
    p_usuario_id: usuarioId,
    p_site_id: siteId,
    p_periodo: periodo,
    p_quantidade: quantidade,
    p_inicia_em: iniciaEm,
  });
  if (error) return erro(traduzirErroPostgres(error.code, MENSAGENS));

  revalidatePath(TELA);
  return { ok: MENSAGEM_DO_SALVAR[data] ?? "Meta salva." };
}

const MENSAGEM_DO_SALVAR: Record<string, string> = {
  criada: "Meta cadastrada.",
  atualizada: "Meta corrigida.",
  trocada: "Meta trocada: a anterior foi encerrada e o histórico dela continua no relatório de cumprimento.",
  sem_mudanca: "Nada mudou: a meta já estava assim.",
};

/**
 * "Encerrar meta" (0120), no lugar do antigo excluir: a meta para de contar a
 * partir de hoje e os periodos ja fechados continuam no relatorio de
 * cumprimento. Meta sem nenhum periodo fechado (cadastrada por engano) e
 * apagada de vez -- a funcao decide.
 */
export async function encerrarMeta(formData: FormData): Promise<void> {
  const id = Number(formData.get("id"));
  if (!Number.isSafeInteger(id) || id <= 0) return;
  const supabase = await createClient();
  // Sem permissao, a funcao recusa (42501) e a lista simplesmente nao muda.
  await supabase.rpc("encerrar_meta_de_visita", { p_id: id });
  revalidatePath(TELA);
}
