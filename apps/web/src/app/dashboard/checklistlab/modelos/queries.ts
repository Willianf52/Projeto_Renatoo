import { createClient } from "@/lib/supabase/server";
import { termoParaOr } from "@/lib/postgrest-escape";
import { paginar } from "@/lib/supabase/query-helpers";
import type { ValoresDoModelo } from "./actions";
import { MODULOS, ORDENACOES, rotuloDe } from "./opcoes";

export const PAGE_SIZE = 25;

export type ModeloFiltros = {
  /** "Nome do Checklist". */
  nome?: string;
  /** "Ordenação das Perguntas" / "Respostas": "1" Randômica, "2" Na ordem. */
  ordemPerguntas?: string;
  ordemRespostas?: string;
  modulo?: string;
  /** "Ativos": "ativos" (padrão, como no antigo) | "todos" | "inativos". */
  ativos: string;
  /** "Busca Livre (todos campos)": nome ou descrição. */
  busca?: string;
  pagina: number;
};

export type ModeloRow = {
  id: number;
  nome: string;
  descricao: string;
  padrao: boolean;
  ativo: boolean;
  ordemAleatoria: boolean;
  ordemRespostasAleatoria: boolean;
  modulo: string;
};

const COLUNAS = "id, nome, descricao, padrao, ativo, ordem_aleatoria, ordem_respostas_aleatoria, modulo";

export async function getModelos(filtros: ModeloFiltros): Promise<{
  rows: ModeloRow[];
  totalItems: number;
}> {
  const supabase = await createClient();
  const { from, to } = paginar(filtros.pagina, PAGE_SIZE);

  let query = supabase
    .from("modelos_checklist")
    .select(COLUNAS, { count: "exact" })
    // O padrao primeiro: e o que vale para todo grupo sem modelo, e quem abre
    // a tela precisa ve-lo antes de concluir que um grupo "nao tem checklist".
    // Sem outro desempate: `nome` e unico (indice da 0061).
    .order("padrao", { ascending: false })
    .order("nome", { ascending: true })
    .range(from, to);

  if (filtros.ativos === "ativos") query = query.eq("ativo", true);
  if (filtros.ativos === "inativos") query = query.eq("ativo", false);
  if (filtros.ordemPerguntas === "1" || filtros.ordemPerguntas === "2") {
    query = query.eq("ordem_aleatoria", filtros.ordemPerguntas === "1");
  }
  if (filtros.ordemRespostas === "1" || filtros.ordemRespostas === "2") {
    query = query.eq("ordem_respostas_aleatoria", filtros.ordemRespostas === "1");
  }
  if (filtros.modulo) query = query.eq("modulo", filtros.modulo);
  if (filtros.nome) query = query.ilike("nome", `%${filtros.nome.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
  if (filtros.busca) {
    const termo = termoParaOr(filtros.busca);
    query = query.or(`nome.ilike."%${termo}%",descricao.ilike."%${termo}%"`);
  }

  const { data, error, count } = await query;
  if (error) throw error;

  return {
    rows: (data ?? []).map((bruta) => ({
      id: bruta.id,
      nome: bruta.nome,
      descricao: bruta.descricao ?? "",
      padrao: bruta.padrao,
      ativo: bruta.ativo,
      ordemAleatoria: bruta.ordem_aleatoria,
      ordemRespostasAleatoria: bruta.ordem_respostas_aleatoria,
      modulo: bruta.modulo,
    })),
    totalItems: count ?? 0,
  };
}

export type ModeloEmEdicao = ValoresDoModelo & {
  id: number;
  padrao: boolean;
  ativo: boolean;
};

const COLUNAS_DA_EDICAO =
  "id, nome, descricao, padrao, ativo, exige_aprovacao, foto_obrigatoria, ordem_aleatoria, quantidade_de_assinaturas, min_caracteres_observacao, ordem_respostas_aleatoria, emails, envio_email, exibir_assinatura_no_pdf, modulo, tipo_preenchimento, tipo_calculo, visualizacao_app, layout_pdf, layout_pdf_respostas, layout_pdf_imagens, modelos_checklist_grupos ( grupo_site_id ), modelos_checklist_usuarios ( perfil_id ), modelos_checklist_grupos_usuarios ( grupo_usuario_id )";

export async function getModelo(id: number): Promise<ModeloEmEdicao | null> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("modelos_checklist")
    .select(COLUNAS_DA_EDICAO)
    .eq("id", id)
    // `maybeSingle`: id que nao existe e 404 da tela, nao erro do Postgres.
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  return {
    id: data.id,
    nome: data.nome,
    descricao: data.descricao ?? "",
    padrao: data.padrao,
    ativo: data.ativo,
    grupos: data.modelos_checklist_grupos.map((ligacao) => String(ligacao.grupo_site_id)),
    usuarios: data.modelos_checklist_usuarios.map((ligacao) => ligacao.perfil_id),
    gruposDeUsuarios: data.modelos_checklist_grupos_usuarios.map((ligacao) => String(ligacao.grupo_usuario_id)),
    exigeAprovacao: data.exige_aprovacao,
    fotoObrigatoria: data.foto_obrigatoria,
    ordemAleatoria: data.ordem_aleatoria,
    quantidadeDeAssinaturas: data.quantidade_de_assinaturas === 1 ? 1 : 2,
    minCaracteresObservacao: data.min_caracteres_observacao === null ? "" : String(data.min_caracteres_observacao),
    ordemRespostasAleatoria: data.ordem_respostas_aleatoria,
    emails: data.emails.join(", "),
    envioEmail: data.envio_email,
    exibirAssinaturaNoPdf: data.exibir_assinatura_no_pdf,
    modulo: data.modulo,
    tipoPreenchimento: data.tipo_preenchimento,
    tipoCalculo: data.tipo_calculo,
    visualizacaoApp: data.visualizacao_app,
    layoutPdf: data.layout_pdf,
    layoutPdfRespostas: data.layout_pdf_respostas,
    layoutPdfImagens: data.layout_pdf_imagens,
  };
}

/** O que um modelo novo traz: os padroes que os checklists do antigo usam. */
export const VALORES_DE_MODELO_NOVO: ValoresDoModelo = {
  nome: "",
  descricao: "",
  grupos: [],
  usuarios: [],
  gruposDeUsuarios: [],
  exigeAprovacao: false,
  fotoObrigatoria: false,
  ordemAleatoria: false,
  quantidadeDeAssinaturas: 2,
  minCaracteresObservacao: "",
  ordemRespostasAleatoria: false,
  emails: "",
  envioEmail: "site_e_checklist",
  exibirAssinaturaNoPdf: false,
  modulo: "checklab",
  tipoPreenchimento: "ambos",
  tipoCalculo: "media_aritmetica",
  visualizacaoApp: "horizontal",
  layoutPdf: "normal",
  layoutPdfRespostas: "vertical",
  layoutPdfImagens: "pequenas",
};

export type Opcao = { value: string; label: string };

/**
 * Todos os grupos, ativos ou nao: um modelo ligado a um grupo que foi
 * desativado depois precisa continuar aparecendo marcado na edicao -- sumir da
 * lista faria o proximo "Salvar" desligar o grupo sem ninguem pedir.
 */
export async function getOpcoesDeGrupos(): Promise<Opcao[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("grupos_sites")
    .select("id, nome, ativo")
    .order("nome", { ascending: true });

  if (error) throw error;

  return (data ?? []).map((grupo) => ({
    value: String(grupo.id),
    label: grupo.ativo ? grupo.nome : `${grupo.nome} (inativo)`,
  }));
}

/**
 * "Usuarios" e "Grupo de Usuarios" do checklist. Usuario inativo entra
 * marcado, pelo mesmo motivo dos grupos de sites: sumir da lista desligaria no
 * proximo Salvar. Cliente fica de fora: nao responde checklist.
 */
export async function getOpcoesDeResponsaveis(): Promise<{ usuarios: Opcao[]; gruposDeUsuarios: Opcao[] }> {
  const supabase = await createClient();
  const [usuarios, grupos] = await Promise.all([
    supabase.from("profiles").select("id, nome_completo, ativo").neq("cargo", "CLIENTE").order("nome_completo"),
    supabase.from("grupos_usuarios").select("id, nome").order("nome"),
  ]);
  if (usuarios.error) throw usuarios.error;
  if (grupos.error) throw grupos.error;

  return {
    usuarios: (usuarios.data ?? []).map((p) => {
      const nome = p.nome_completo ?? "(sem nome)";
      return { value: p.id, label: p.ativo ? nome : `${nome} (inativo)` };
    }),
    gruposDeUsuarios: (grupos.data ?? []).map((g) => ({ value: String(g.id), label: g.nome })),
  };
}

/**
 * Modelos para os selects de Perguntas do Checklist, o padrao primeiro.
 * Inativos entram marcados como tal: perguntas de modelo desligado continuam
 * existindo e precisam ser filtraveis.
 */
export async function getOpcoesDeModelos(): Promise<(Opcao & { padrao: boolean })[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("modelos_checklist")
    .select("id, nome, padrao, ativo")
    .order("padrao", { ascending: false })
    .order("nome", { ascending: true });

  if (error) throw error;

  return (data ?? []).map((modelo) => ({
    value: String(modelo.id),
    label: modelo.ativo ? modelo.nome : `${modelo.nome} (inativo)`,
    padrao: modelo.padrao,
  }));
}

/** Colunas de texto da linha, como a lista do antigo; Status e Ações sao montadas na pagina. */
export function toTableRow(modelo: ModeloRow): string[] {
  return [
    String(modelo.id),
    modelo.padrao ? `${modelo.nome} (padrão)` : modelo.nome,
    modelo.descricao,
    rotuloDe(ORDENACOES, modelo.ordemAleatoria ? "1" : "2"),
    rotuloDe(ORDENACOES, modelo.ordemRespostasAleatoria ? "1" : "2"),
    rotuloDe(MODULOS, modelo.modulo),
  ];
}
