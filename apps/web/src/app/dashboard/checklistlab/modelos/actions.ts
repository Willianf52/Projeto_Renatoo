"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { verificarEscritaComRls } from "@/lib/escrita-rls";
import { texto } from "@/lib/form-data";
import { traduzirErroPostgres } from "@/lib/postgrest-errors";
import { lerListaDeEmails } from "@/lib/lista-de-emails";
import { createClient } from "@/lib/supabase/server";
import {
  ENVIOS_DE_EMAIL,
  IMAGENS_NO_PDF,
  LAYOUTS_DO_PDF,
  MODULOS,
  RESPOSTAS_NO_PDF,
  TIPOS_DE_CALCULO,
  TIPOS_DE_PREENCHIMENTO,
  VISUALIZACOES_NO_APP,
  type OpcaoFixa,
} from "./opcoes";

/**
 * Cadastro dos modelos de checklist (migration 0061).
 *
 * Mesmo desenho de `grupo-de-usuarios/actions.ts`: grava o modelo com o token
 * da propria pessoa (a policy `pode_administrar_cadastros()` e o portao) e
 * troca os grupos por RPC atomica (`sincronizar_grupos_do_modelo`) -- dois
 * `.from()` separados deixariam, numa falha entre eles, o modelo sem grupo
 * nenhum, e os grupos dele cairiam calados no modelo padrao.
 *
 * Sem exclusao: modelo respondido e historico (`checklists_visita.modelo_id`
 * e `on delete restrict`, e nao ha grant de DELETE). Despublicar e o Status.
 *
 * O modelo PADRAO nao tem grupos: ele vale para os grupos que nao tem modelo.
 * A tela nem mostra o campo, e a action ignora o que vier -- nao por
 * seguranca (ligar grupo ao padrao nao da acesso a nada), mas para a
 * listagem nao mostrar um padrao "ligado" a grupos, que seria contraditorio.
 */

const LISTAGEM = "/dashboard/checklistlab/modelos";

const esquemaDoModelo = z.object({
  nome: z
    .string()
    .min(1, "Informe o nome do modelo.")
    .max(200, "O nome deve ter no máximo 200 caracteres."),
  descricao: z.string().max(500, "A descrição deve ter no máximo 500 caracteres.").optional(),
});

export type ValoresDoModelo = {
  nome: string;
  /** "Descricao" do sistema de referencia (0099): opcional, ate 500. */
  descricao: string;
  grupos: string[];
  /** "Usuarios" e "Grupo de Usuarios" do checklist (0125): ids. */
  usuarios: string[];
  gruposDeUsuarios: string[];
  /** "Ordenacao > Respostas" (0125): true = Randomica. */
  ordemRespostasAleatoria: boolean;
  /** "Email" (0125), como digitado: separado por virgula, espaco ou linha. */
  emails: string;
  envioEmail: string;
  exibirAssinaturaNoPdf: boolean;
  modulo: string;
  tipoPreenchimento: string;
  tipoCalculo: string;
  visualizacaoApp: string;
  layoutPdf: string;
  layoutPdfRespostas: string;
  layoutPdfImagens: string;
  /** "Exige aprovacao" (0089): o checklist nasce Aguardando Autorizacao. */
  exigeAprovacao: boolean;
  /** "Foto obrigatoria" (0091): o app exige foto em todas as perguntas. */
  fotoObrigatoria: boolean;
  /** "Ordem aleatoria" (0108): o app embaralha as perguntas, fixo por inspecao. */
  ordemAleatoria: boolean;
  /** "Assinaturas" (0092): quantas o app exige, 1 ou 2. */
  quantidadeDeAssinaturas: 1 | 2;
  /**
   * "Qtd. minima de caracteres no campo Observacao" (0115), em texto como vem
   * do campo. Vazio: vale o de Cadastros > Cliente.
   */
  minCaracteresObservacao: string;
};

export type EstadoDoFormulario = {
  erro?: string;
  /** Devolvido para o formulario nao perder o que a pessoa digitou. */
  valores?: ValoresDoModelo;
};

function extrairValores(formData: FormData): ValoresDoModelo {
  return {
    nome: texto(formData, "nome"),
    descricao: texto(formData, "descricao"),
    usuarios: lista(formData, "usuarios"),
    gruposDeUsuarios: lista(formData, "grupos_de_usuarios"),
    ordemRespostasAleatoria: String(formData.get("ordenacao_respostas") ?? "") === "1",
    emails: texto(formData, "emails"),
    envioEmail: texto(formData, "envio_email") || "site_e_checklist",
    exibirAssinaturaNoPdf: formData.get("exibir_assinatura_no_pdf") === "on",
    modulo: texto(formData, "modulo") || "checklab",
    tipoPreenchimento: texto(formData, "tipo_preenchimento") || "ambos",
    tipoCalculo: texto(formData, "tipo_calculo") || "media_aritmetica",
    visualizacaoApp: texto(formData, "visualizacao_app") || "horizontal",
    layoutPdf: texto(formData, "layout_pdf") || "normal",
    layoutPdfRespostas: texto(formData, "layout_pdf_respostas") || "vertical",
    layoutPdfImagens: texto(formData, "layout_pdf_imagens") || "pequenas",
    exigeAprovacao: formData.get("exige_aprovacao") === "on",
    fotoObrigatoria: formData.get("foto_obrigatoria") === "on",
    // "Ordenacao das perguntas" do sistema antigo: 1 = Randomica, 2 = Na ordem.
    ordemAleatoria: String(formData.get("ordenacao_perguntas") ?? "") === "1",
    minCaracteresObservacao: texto(formData, "min_caracteres_observacao"),
    // Qualquer coisa diferente de "1" cai em 2, o padrao.
    quantidadeDeAssinaturas: String(formData.get("quantidade_de_assinaturas") ?? "") === "1" ? 1 : 2,
    // `getAll`: um checkbox escondido por grupo marcado (`SelecaoMultipla`).
    grupos: lista(formData, "grupos"),
  };
}

/** `getAll`: um checkbox escondido por item marcado (`SelecaoMultipla`). */
function lista(formData: FormData, nome: string): string[] {
  return formData
    .getAll(nome)
    .map((valor) => String(valor).trim())
    .filter(Boolean);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Os selects do antigo: valor fora da lista so chega por POST montado a mao.
 * Campo ausente vale o padrao da coluna (o mesmo dos checklists do antigo).
 */
const LISTAS: [keyof ValoresDoModelo, OpcaoFixa[]][] = [
  ["envioEmail", ENVIOS_DE_EMAIL],
  ["modulo", MODULOS],
  ["tipoPreenchimento", TIPOS_DE_PREENCHIMENTO],
  ["tipoCalculo", TIPOS_DE_CALCULO],
  ["visualizacaoApp", VISUALIZACOES_NO_APP],
  ["layoutPdf", LAYOUTS_DO_PDF],
  ["layoutPdfRespostas", RESPOSTAS_NO_PDF],
  ["layoutPdfImagens", IMAGENS_NO_PDF],
];

type Validado = { ok: true; grupos: number[]; gruposDeUsuarios: number[]; emails: string[] };

function validar(valores: ValoresDoModelo): Validado | { ok: false; erro: string } {
  const validado = esquemaDoModelo.safeParse(valores);
  if (!validado.success) return { ok: false, erro: validado.error.issues[0].message };

  // O POST pode ser montado a mao: o valor vai para uma FK `bigint`.
  const grupos = valores.grupos.map(Number);
  if (grupos.some((id) => !Number.isInteger(id) || id <= 0)) return { ok: false, erro: "Grupo inválido." };

  const gruposDeUsuarios = valores.gruposDeUsuarios.map(Number);
  if (gruposDeUsuarios.some((id) => !Number.isInteger(id) || id <= 0)) {
    return { ok: false, erro: "Grupo de usuários inválido." };
  }
  if (valores.usuarios.some((id) => !UUID.test(id))) return { ok: false, erro: "Usuário inválido." };

  for (const [campo, opcoes] of LISTAS) {
    if (!opcoes.some((opcao) => opcao.value === valores[campo])) return { ok: false, erro: "Opção inválida. Recarregue a página." };
  }

  const emails = lerListaDeEmails(valores.emails, 50, "e-mails");
  if (!emails.ok) return { ok: false, erro: emails.erro };

  if (valores.minCaracteresObservacao !== "") {
    const minimo = Number(valores.minCaracteresObservacao);
    if (!Number.isInteger(minimo) || minimo < 0 || minimo > 500) {
      return { ok: false, erro: "A quantidade mínima de caracteres deve ser de 0 a 500." };
    }
  }

  return { ok: true, grupos, gruposDeUsuarios, emails: emails.emails };
}

/** `nome` e unico sem distinguir maiusculas (indice `modelos_checklist_nome_unico`, 0061). */
const MENSAGENS_DE_ERRO = {
  duplicado: "Já existe um modelo com esse nome.",
  semPermissao: "Você não tem permissão para cadastrar modelos de checklist.",
  fkInvalida: "Um dos grupos ou usuários escolhidos não existe mais. Recarregue a página.",
  generico: "Não foi possível salvar o modelo. Tente novamente.",
};

export async function salvarModelo(
  _estado: EstadoDoFormulario,
  formData: FormData,
): Promise<EstadoDoFormulario> {
  const valores = extrairValores(formData);

  const idBruto = formData.get("id");
  const id = idBruto ? Number(idBruto) : null;
  if (idBruto && !Number.isInteger(id)) {
    return { erro: "Registro inválido.", valores };
  }

  const validacao = validar(valores);
  if (!validacao.ok) return { erro: validacao.erro, valores };

  const supabase = await createClient();
  // Sem `ativo`: o Status e a chave da listagem, como no antigo. Modelo novo
  // nasce ativo pelo default da coluna.
  const linha = {
    nome: valores.nome,
    descricao: valores.descricao || null,
    exige_aprovacao: valores.exigeAprovacao,
    foto_obrigatoria: valores.fotoObrigatoria,
    ordem_aleatoria: valores.ordemAleatoria,
    quantidade_de_assinaturas: valores.quantidadeDeAssinaturas,
    min_caracteres_observacao: valores.minCaracteresObservacao === "" ? null : Number(valores.minCaracteresObservacao),
    ordem_respostas_aleatoria: valores.ordemRespostasAleatoria,
    emails: validacao.emails,
    envio_email: valores.envioEmail,
    exibir_assinatura_no_pdf: valores.exibirAssinaturaNoPdf,
    modulo: valores.modulo,
    tipo_preenchimento: valores.tipoPreenchimento,
    tipo_calculo: valores.tipoCalculo,
    visualizacao_app: valores.visualizacaoApp,
    layout_pdf: valores.layoutPdf,
    layout_pdf_respostas: valores.layoutPdfRespostas,
    layout_pdf_imagens: valores.layoutPdfImagens,
  };

  let modeloId: number;
  let padrao = false;

  if (id === null) {
    // `.select()` para o id gerado, que os grupos precisam -- e para nao
    // seguir gravando grupos num modelo que a leitura nao confirma.
    const resultado = await supabase
      .from("modelos_checklist")
      .insert(linha)
      .select("id, padrao")
      .maybeSingle();

    const verificacao = verificarEscritaComRls(resultado, MENSAGENS_DE_ERRO, MENSAGENS_DE_ERRO.semPermissao);
    if (!verificacao.ok) return { erro: verificacao.erro, valores };
    modeloId = verificacao.data.id;
  } else {
    // Ver `lib/escrita-rls.ts`: um UPDATE barrado pelo RLS nao devolve erro,
    // devolve zero linhas alteradas.
    const resultado = await supabase
      .from("modelos_checklist")
      .update(linha)
      .eq("id", id)
      .select("id, padrao")
      .maybeSingle();

    // 23514: um dos checks da 0125 (opcao fora da lista). A action ja confere
    // antes, entao so chega se a lista do banco e a da tela se desencontrarem.
    if (resultado.error?.code === "23514") {
      return { erro: "Opção inválida. Recarregue a página.", valores };
    }

    const verificacao = verificarEscritaComRls(
      resultado,
      MENSAGENS_DE_ERRO,
      "Você não tem permissão para editar este modelo, ou ele não existe mais.",
    );
    if (!verificacao.ok) return { erro: verificacao.erro, valores };

    modeloId = id;
    padrao = verificacao.data.padrao;
  }

  if (!padrao) {
    const { error } = await supabase.rpc("sincronizar_grupos_do_modelo", {
      p_modelo_id: modeloId,
      p_grupos: validacao.grupos,
    });
    if (error) return { erro: traduzirErroPostgres(error.code, MENSAGENS_DE_ERRO), valores };
  }

  const { error: erroDosResponsaveis } = await supabase.rpc("sincronizar_responsaveis_do_modelo", {
    p_modelo_id: modeloId,
    p_usuarios: valores.usuarios,
    p_grupos_usuarios: validacao.gruposDeUsuarios,
  });
  if (erroDosResponsaveis) {
    return { erro: traduzirErroPostgres(erroDosResponsaveis.code, MENSAGENS_DE_ERRO), valores };
  }

  revalidatePath(LISTAGEM);
  redirect(`${LISTAGEM}?salvo=1`);
}

/**
 * A chave de Status da listagem, como no antigo. O padrao nao desliga (check
 * `modelos_checklist_padrao_ativo`); a tela nem mostra a chave nele.
 */
export async function alternarStatusDoModelo(formData: FormData): Promise<void> {
  const id = Number(texto(formData, "id"));
  if (!Number.isSafeInteger(id) || id <= 0) return;
  const ativo = texto(formData, "ativo") === "1";

  const supabase = await createClient();
  await supabase.from("modelos_checklist").update({ ativo }).eq("id", id).eq("padrao", false);
  revalidatePath(LISTAGEM);
}

export type EstadoDaDuplicacao = { erro?: string; nome?: string };

/**
 * "Duplicar Checklist" da referencia: modelo novo com todas as perguntas do
 * original, numa transacao (`duplicar_modelo`, 0073). Sem os grupos de sites:
 * o duplicado nasce para outro lugar, e e na edicao dele que se escolhe qual.
 */
export async function duplicarModelo(
  _estado: EstadoDaDuplicacao,
  formData: FormData,
): Promise<EstadoDaDuplicacao> {
  const nome = texto(formData, "nome");
  const origem = Number(texto(formData, "origem"));
  if (!Number.isSafeInteger(origem) || origem <= 0) return { erro: "Modelo inválido.", nome };

  const validado = esquemaDoModelo.safeParse({ nome });
  if (!validado.success) return { erro: validado.error.issues[0].message, nome };

  const supabase = await createClient();
  const { data: novoId, error } = await supabase.rpc("duplicar_modelo", { p_modelo_id: origem, p_nome: nome });
  if (error || novoId === null) {
    return { erro: traduzirErroPostgres(error?.code, MENSAGENS_DE_ERRO), nome };
  }

  revalidatePath(LISTAGEM);
  // Direto para a edicao do novo: o proximo passo e ligar a um grupo de sites.
  redirect(`${LISTAGEM}/${novoId}/editar`);
}
