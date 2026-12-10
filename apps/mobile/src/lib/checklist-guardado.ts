import {
  modelosParaResponder,
  tipoDePreenchimento,
  tipoDeResposta,
  visualizacaoNoApp,
  type LigacaoDeModelo,
  type ModeloResumido,
} from "@projeto-renatoo/shared";

import { abrirFila } from "../campo/fila";
import { supabase } from "./supabase";
import { assinaturasExigidasPeloModelo } from "../campo/assinaturas";
import type { PerguntaDoModelo } from "./modelos-do-checklist";

/**
 * Copia do checklist no aparelho: que grupo cada site tem, os modelos, as
 * ligacoes modelo-grupo e as perguntas ativas de cada modelo.
 *
 * POR QUE EXISTE (teste no emulador, 12/10/2026): sem sinal desde a entrada, o
 * "Ver sites" ja mostrava o site (catalogo de QR), mas o checklist parava em
 * "Nao foi possivel carregar o checklist deste site" -- as perguntas so vinham
 * do servidor. O inspetor que chegasse a um subsolo sem ter aberto o checklist
 * antes nao conseguia trabalhar.
 *
 * E baixada junto com o catalogo de QR (ao abrir a leitura com rede) e no
 * "Sincronizar" da tela inicial; falha sem sinal nao apaga a anterior. So e
 * lida quando a leitura do servidor falha -- com rede, vale sempre o servidor.
 * Nada aqui e segredo: o RLS ja deixa este inspetor ler cada linha copiada.
 */

export type CopiaDoChecklist = {
  /** id do site -> id do grupo. Chave texto: e o que o JSON devolve. */
  gruposDosSites: Record<string, number>;
  modelos: ModeloResumido[];
  ligacoes: LigacaoDeModelo[];
  /** id do modelo -> perguntas ativas, na ordem. */
  perguntas: Record<string, PerguntaDoModelo[]>;
  /**
   * De quem e a copia e os grupos de usuarios dessa pessoa (0125), para a
   * regra de quem responde funcionar sem sinal. Ausentes em copia antiga:
   * ai nao se filtra por pessoa.
   */
  perfilId?: string;
  meusGrupos?: number[];
};

const CHAVE = "checklist_guardado";
const TAMANHO_DA_PAGINA = 500;

/**
 * Os modelos de um site pela copia, com a mesma regra do servidor
 * (`modelosParaResponder`). `perfilAtual`: quem esta logado agora; a regra de
 * quem responde so vale se a copia for dessa mesma pessoa.
 */
export function modelosNaCopia(
  copia: CopiaDoChecklist,
  siteId: number,
  perfilAtual: string | null = null,
): { modelos: ModeloResumido[]; semLiberacao: boolean } {
  const grupo = copia.gruposDosSites[String(siteId)];
  if (grupo === undefined) return { modelos: [], semLiberacao: false };
  const quem =
    perfilAtual !== null && copia.perfilId === perfilAtual && Array.isArray(copia.meusGrupos)
      ? { perfilId: perfilAtual, grupos: copia.meusGrupos }
      : null;
  return modelosParaResponder(grupo, copia.modelos, copia.ligacoes, quem);
}

export function perguntasNaCopia(copia: CopiaDoChecklist, modeloId: number): PerguntaDoModelo[] {
  return copia.perguntas[String(modeloId)] ?? [];
}

/** Confere a forma do que voltou do disco; copia estranha vale como ausente. */
export function copiaValida(valor: unknown): CopiaDoChecklist | null {
  if (typeof valor !== "object" || valor === null) return null;
  const { gruposDosSites, modelos, ligacoes, perguntas } = valor as Record<string, unknown>;
  if (typeof gruposDosSites !== "object" || gruposDosSites === null) return null;
  if (!Array.isArray(modelos) || !Array.isArray(ligacoes)) return null;
  if (typeof perguntas !== "object" || perguntas === null) return null;
  return valor as CopiaDoChecklist;
}

/** Junta as linhas da tabela em perguntas por modelo, ja na ordem. */
export function agruparPerguntas(
  linhas: readonly {
    id: number;
    modelo_id: number;
    ordem: number;
    texto: string;
    tipo_resposta: string;
    obrigatoria?: boolean;
    peso?: number | null;
    pergunta_base_id?: number | null;
    resposta_gatilho?: string | null;
    grupos_perguntas?: { nome: string } | null;
  }[],
): Record<string, PerguntaDoModelo[]> {
  const porModelo: Record<string, PerguntaDoModelo[]> = {};
  for (const linha of [...linhas].sort((a, b) => a.ordem - b.ordem)) {
    (porModelo[String(linha.modelo_id)] ??= []).push({
      id: linha.id,
      ordem: linha.ordem,
      texto: linha.texto,
      tipoResposta: tipoDeResposta(linha.tipo_resposta),
      grupo: linha.grupos_perguntas?.nome ?? null,
      obrigatoria: linha.obrigatoria ?? true,
      peso: linha.peso ?? 1,
      perguntaBaseId: linha.pergunta_base_id ?? null,
      respostaGatilho: linha.resposta_gatilho ?? null,
    });
  }
  return porModelo;
}

async function todasAsPaginas<T>(
  pagina: (de: number, ate: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const todas: T[] = [];
  for (let de = 0; ; de += TAMANHO_DA_PAGINA) {
    const { data, error } = await pagina(de, de + TAMANHO_DA_PAGINA - 1);
    if (error) throw error;
    todas.push(...(data ?? []));
    if ((data ?? []).length < TAMANHO_DA_PAGINA) return todas;
  }
}

/** As colunas de `modelos_checklist` que o app le (servidor e copia). */
export const COLUNAS_DO_MODELO =
  "id, nome, padrao, ativo, foto_obrigatoria, quantidade_de_assinaturas, ordem_aleatoria, min_caracteres_observacao, ordem_respostas_aleatoria, visualizacao_app, tipo_preenchimento";

/**
 * Uma linha de `modelos_checklist` no formato do app. `foto_obrigatoria` (0091)
 * ausente ou nula vale como falso; `quantidade_de_assinaturas` (0092), 2; os
 * campos da 0125, os padroes de sempre.
 */
export function modeloDaLinha(linha: {
  id: number;
  nome: string;
  padrao: boolean;
  ativo: boolean;
  foto_obrigatoria?: boolean | null;
  quantidade_de_assinaturas?: number | null;
  ordem_aleatoria?: boolean | null;
  min_caracteres_observacao?: number | null;
  ordem_respostas_aleatoria?: boolean | null;
  visualizacao_app?: string | null;
  tipo_preenchimento?: string | null;
}): ModeloResumido {
  return {
    id: linha.id,
    nome: linha.nome,
    padrao: linha.padrao,
    ativo: linha.ativo,
    fotoObrigatoria: linha.foto_obrigatoria === true,
    quantidadeDeAssinaturas: assinaturasExigidasPeloModelo(linha.quantidade_de_assinaturas),
    ordemAleatoria: linha.ordem_aleatoria === true,
    minCaracteresObservacao: linha.min_caracteres_observacao ?? null,
    ordemRespostasAleatoria: linha.ordem_respostas_aleatoria === true,
    visualizacaoApp: visualizacaoNoApp(linha.visualizacao_app),
    tipoPreenchimento: tipoDePreenchimento(linha.tipo_preenchimento),
    usuarios: [],
    gruposDeUsuarios: [],
  };
}

/** Junta a cada modelo os "Usuarios" e "Grupo de Usuarios" dele (0125). */
export function comResponsaveis(
  modelos: readonly ModeloResumido[],
  usuarios: readonly { modelo_id: number; perfil_id: string }[],
  grupos: readonly { modelo_id: number; grupo_usuario_id: number }[],
): ModeloResumido[] {
  return modelos.map((modelo) => ({
    ...modelo,
    usuarios: usuarios.filter((u) => u.modelo_id === modelo.id).map((u) => u.perfil_id),
    gruposDeUsuarios: grupos.filter((g) => g.modelo_id === modelo.id).map((g) => g.grupo_usuario_id),
  }));
}

/** Quem esta logado, pela sessao guardada no aparelho (funciona sem sinal). */
export async function perfilLogado(): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.user.id ?? null;
  } catch {
    return null;
  }
}

/** Baixa tudo e troca a copia de uma vez. Rejeita sem sinal; a anterior fica. */
export async function atualizarCopiaDoChecklist(): Promise<void> {
  const perfilId = await perfilLogado();
  const [sites, modelos, ligacoes, perguntas, usuariosDosModelos, gruposDosModelos, meusGrupos] = await Promise.all([
    todasAsPaginas((de, ate) => supabase.from("sites").select("id, grupo_site_id").order("id").range(de, ate)),
    todasAsPaginas((de, ate) =>
      supabase.from("modelos_checklist").select(COLUNAS_DO_MODELO).order("id").range(de, ate),
    ),
    todasAsPaginas((de, ate) =>
      supabase
        .from("modelos_checklist_grupos")
        .select("modelo_id, grupo_site_id")
        .order("modelo_id")
        .order("grupo_site_id")
        .range(de, ate),
    ),
    todasAsPaginas((de, ate) =>
      supabase
        .from("perguntas_checklist")
        .select("id, modelo_id, ordem, texto, tipo_resposta, obrigatoria, peso, pergunta_base_id, resposta_gatilho, grupos_perguntas ( nome )")
        .eq("ativo", true)
        .order("id")
        .range(de, ate),
    ),
    todasAsPaginas((de, ate) =>
      supabase.from("modelos_checklist_usuarios").select("modelo_id, perfil_id").order("modelo_id").order("perfil_id").range(de, ate),
    ),
    todasAsPaginas((de, ate) =>
      supabase
        .from("modelos_checklist_grupos_usuarios")
        .select("modelo_id, grupo_usuario_id")
        .order("modelo_id")
        .order("grupo_usuario_id")
        .range(de, ate),
    ),
    perfilId === null
      ? Promise.resolve([] as { grupo_id: number }[])
      : todasAsPaginas((de, ate) =>
          supabase.from("grupos_usuarios_membros").select("grupo_id").eq("profile_id", perfilId).order("grupo_id").range(de, ate),
        ),
  ]);

  const copia: CopiaDoChecklist = {
    gruposDosSites: Object.fromEntries(sites.map((site) => [String(site.id), site.grupo_site_id])),
    modelos: comResponsaveis(modelos.map(modeloDaLinha), usuariosDosModelos, gruposDosModelos),
    ligacoes,
    perguntas: agruparPerguntas(perguntas),
    ...(perfilId === null ? {} : { perfilId, meusGrupos: meusGrupos.map((m) => m.grupo_id) }),
  };

  const banco = await abrirFila();
  await banco.runAsync(
    "insert into meta (chave, valor) values (?, ?) on conflict (chave) do update set valor = excluded.valor",
    CHAVE,
    JSON.stringify(copia),
  );
}

export async function lerCopiaDoChecklist(): Promise<CopiaDoChecklist | null> {
  try {
    const banco = await abrirFila();
    const linha = await banco.getFirstAsync<{ valor: string }>("select valor from meta where chave = ?", CHAVE);
    return linha ? copiaValida(JSON.parse(linha.valor)) : null;
  } catch {
    return null;
  }
}
