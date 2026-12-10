import {
  modelosParaResponder,
  tipoDeResposta,
  type ModeloResumido,
  type TipoDeResposta,
} from "@projeto-renatoo/shared";

import {
  COLUNAS_DO_MODELO,
  comResponsaveis,
  lerCopiaDoChecklist,
  modeloDaLinha,
  modelosNaCopia,
  perfilLogado,
  perguntasNaCopia,
} from "./checklist-guardado";
import { comPrazo, ESGOTADO, PRAZO_ANTES_DA_COPIA_MS } from "./com-prazo";
import { supabase } from "./supabase";

/**
 * De onde vem a lista de perguntas de uma CONSULTORIA (migration 0061).
 *
 * Fora de componente e sem `setState`, como `lerPerguntas` era -- ver a nota
 * em `SessaoProvider` sobre render em cascata. Devolve o que aconteceu e a
 * tela decide o que pintar.
 *
 * O modelo sai do GRUPO do site: e o vinculo que o levantamento do sistema de
 * referencia mostrou (todo modelo cobre os sites de um grupo). A regra de
 * "grupo sem modelo usa o padrao" e `modelosDoGrupo`, do shared -- a mesma
 * que o painel mostra na listagem de modelos.
 */

export type PerguntaDoModelo = {
  id: number;
  ordem: number;
  texto: string;
  tipoResposta: TipoDeResposta;
  /** Nome do grupo de perguntas (0073), para o seletor da tela; opcional porque copias antigas nao o tem. */
  grupo?: string | null;
  /**
   * "Obrigatorio" do sistema de referencia (0099). Falso: pode ficar sem
   * resposta. Opcional porque copias antigas nao o tem, e ausente vale como
   * verdadeiro -- o comportamento de antes.
   */
  obrigatoria?: boolean;
  /** Peso na nota (0108); ausente vale 1. */
  peso?: number;
  /** Condicional (0108): so aparece quando a base recebe `respostaGatilho`. Ausente: sempre aparece. */
  perguntaBaseId?: number | null;
  respostaGatilho?: string | null;
};

export type ResultadoDosModelos = { ok: true; modelos: ModeloResumido[] } | { ok: false; erro: string };

const ERRO_DE_MODELOS = "Não foi possível carregar o checklist deste site.";

/**
 * O local tem checklist, mas nenhum liberado para esta pessoa ("Usuarios" e
 * "Grupo de Usuarios" do cadastro, 0125). Nao e falha de leitura: a copia do
 * aparelho nao e consultada, senao uma copia antiga liberaria o que o
 * cadastro fechou.
 */
export const ERRO_SEM_LIBERACAO =
  "Nenhum checklist deste local está liberado para você. Fale com a gestão.";

/**
 * Ate quando vale "estamos sem sinal": os modelos acabaram de sair da copia,
 * entao as perguntas, logo em seguida, vao direto nela -- sem esperar outro
 * prazo inteiro do servidor. Um minuto: o bastante para a mesma tela.
 */
let semSinalAte = 0;
const JANELA_SEM_SINAL_MS = 60_000;

/**
 * `siteId` quando o checklist veio do "Ver sites" (a visita ainda nao
 * existe); `visitaId` quando veio de uma visita ja gravada, e o site sai dela.
 *
 * As tres leituras vao juntas, e nao grupo primeiro: as ligacoes sao poucas
 * (uma por grupo com modelo), e trazer todas custa menos que esperar uma ida
 * e volta a mais pela rede movel so para filtrar no servidor.
 */
export async function lerModelosDoSite(alvo: {
  visitaId: number | null;
  siteId: number | null;
}): Promise<ResultadoDosModelos> {
  const leitura = lerModelosDoServidor(alvo);
  if (alvo.siteId === null) return leitura;

  const doServidor = await comPrazo(leitura, PRAZO_ANTES_DA_COPIA_MS);
  if (doServidor !== ESGOTADO && (doServidor.ok || doServidor.erro === ERRO_SEM_LIBERACAO)) return doServidor;

  // Sem sinal (falhou ou nao respondeu no prazo): a copia baixada com o
  // catalogo de QR, ver `checklist-guardado.ts`. Sem copia, espera o servidor.
  const copia = await lerCopiaDoChecklist();
  const daCopia = copia ? modelosNaCopia(copia, alvo.siteId, await perfilLogado()) : { modelos: [], semLiberacao: false };
  if (daCopia.modelos.length > 0) {
    semSinalAte = Date.now() + JANELA_SEM_SINAL_MS;
    return { ok: true, modelos: daCopia.modelos };
  }
  if (daCopia.semLiberacao) return { ok: false, erro: ERRO_SEM_LIBERACAO };
  return doServidor === ESGOTADO ? leitura : doServidor;
}

async function lerModelosDoServidor(alvo: {
  visitaId: number | null;
  siteId: number | null;
}): Promise<ResultadoDosModelos> {
  try {
    const perfilId = await perfilLogado();
    const [grupo, modelos, ligacoes, usuarios, grupos, meusGrupos] = await Promise.all([
      lerGrupoDoSite(alvo),
      supabase.from("modelos_checklist").select(COLUNAS_DO_MODELO),
      supabase.from("modelos_checklist_grupos").select("modelo_id, grupo_site_id"),
      supabase.from("modelos_checklist_usuarios").select("modelo_id, perfil_id"),
      supabase.from("modelos_checklist_grupos_usuarios").select("modelo_id, grupo_usuario_id"),
      perfilId === null
        ? Promise.resolve({ data: [] as { grupo_id: number }[], error: null })
        : supabase.from("grupos_usuarios_membros").select("grupo_id").eq("profile_id", perfilId),
    ]);

    if (grupo === null || modelos.error || ligacoes.error || usuarios.error || grupos.error || meusGrupos.error) {
      return { ok: false, erro: ERRO_DE_MODELOS };
    }

    const todos = comResponsaveis((modelos.data ?? []).map(modeloDaLinha), usuarios.data ?? [], grupos.data ?? []);
    const quem = perfilId === null ? null : { perfilId, grupos: (meusGrupos.data ?? []).map((m) => m.grupo_id) };
    const doSite = modelosParaResponder(grupo, todos, ligacoes.data ?? [], quem);

    if (doSite.semLiberacao) return { ok: false, erro: ERRO_SEM_LIBERACAO };

    // Nem o padrao veio: nao e "site sem checklist" (o padrao existe sempre,
    // 0061), e leitura que nao trouxe o que devia.
    if (doSite.modelos.length === 0) return { ok: false, erro: ERRO_DE_MODELOS };

    return { ok: true, modelos: doSite.modelos };
  } catch {
    // Rejeicao da camada de rede; o `error` do PostgREST ja foi tratado acima.
    return { ok: false, erro: ERRO_DE_MODELOS };
  }
}

async function lerGrupoDoSite(alvo: { visitaId: number | null; siteId: number | null }): Promise<number | null> {
  if (alvo.siteId !== null) {
    const { data, error } = await supabase
      .from("sites")
      .select("grupo_site_id")
      .eq("id", alvo.siteId)
      .maybeSingle();

    return error || !data ? null : data.grupo_site_id;
  }

  if (alvo.visitaId !== null) {
    const { data, error } = await supabase
      .from("visitas")
      .select("sites ( grupo_site_id )")
      .eq("id", alvo.visitaId)
      .maybeSingle();

    return error || !data?.sites ? null : data.sites.grupo_site_id;
  }

  return null;
}

/**
 * As perguntas ativas de um modelo, na `ordem` -- a sequencia de tela que a
 * 0042 declara, agora dentro do modelo (a 0061 fez a ordem unica por modelo).
 */
type PerguntasLidas = { perguntas: PerguntaDoModelo[]; erro: string | null };

export async function lerPerguntasDoModelo(modeloId: number): Promise<PerguntasLidas> {
  const leitura = lerPerguntasDoServidor(modeloId);
  const prazo = Date.now() < semSinalAte ? 0 : PRAZO_ANTES_DA_COPIA_MS;
  const doServidor = await comPrazo(leitura, prazo);
  if (doServidor !== ESGOTADO && doServidor.erro === null) return doServidor;

  // Mesma copia do `lerModelosDoSite`: sem sinal, as perguntas guardadas.
  const copia = await lerCopiaDoChecklist();
  const daCopia = copia ? perguntasNaCopia(copia, modeloId) : [];
  if (daCopia.length > 0) return { perguntas: daCopia, erro: null };
  return doServidor === ESGOTADO ? leitura : doServidor;
}

async function lerPerguntasDoServidor(modeloId: number): Promise<PerguntasLidas> {
  const erro = "Não foi possível carregar as perguntas do checklist.";
  let resposta: {
    data:
      | {
          id: number;
          ordem: number;
          texto: string;
          tipo_resposta: string;
          obrigatoria: boolean;
          peso: number | null;
          pergunta_base_id: number | null;
          resposta_gatilho: string | null;
          grupos_perguntas: { nome: string } | null;
        }[]
      | null;
    error: unknown;
  };
  try {
    resposta = await supabase
      .from("perguntas_checklist")
      .select("id, ordem, texto, tipo_resposta, obrigatoria, peso, pergunta_base_id, resposta_gatilho, grupos_perguntas ( nome )")
      .eq("modelo_id", modeloId)
      .eq("ativo", true)
      .order("ordem", { ascending: true });
  } catch {
    resposta = { data: null, error: true };
  }
  const { data, error } = resposta;

  if (error) {
    return { perguntas: [], erro };
  }

  return {
    perguntas: (data ?? []).map((pergunta) => ({
      id: pergunta.id,
      ordem: pergunta.ordem,
      texto: pergunta.texto,
      tipoResposta: tipoDeResposta(pergunta.tipo_resposta),
      grupo: pergunta.grupos_perguntas?.nome ?? null,
      obrigatoria: pergunta.obrigatoria,
      peso: pergunta.peso ?? 1,
      perguntaBaseId: pergunta.pergunta_base_id,
      respostaGatilho: pergunta.resposta_gatilho,
    })),
    erro: null,
  };
}
