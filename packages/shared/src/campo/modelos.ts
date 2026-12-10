import { ROTULO_DA_RESPOSTA, type RespostaDoChecklist } from "./checklist";

/**
 * Modelos de checklist (migration 0061): cada grupo de sites responde a sua
 * lista de perguntas, e cada pergunta tem um tipo de resposta.
 *
 * Fonte unica, como o resto de `campo/`: o app decide que botoes desenhar e o
 * painel decide como mostrar a resposta com as MESMAS funcoes -- senao o
 * inspetor responderia "Sim" e o relatorio leria "Conforme".
 */

/**
 * CNA = Conforme / Nao conforme / Nao se aplica; CN = sem o "Nao se aplica";
 * SN = Sim / Nao. Os tres conjuntos que o sistema de referencia usava -- o
 * levantamento de 30/09/2026 nao achou um quarto.
 */
export const TIPOS_DE_RESPOSTA = ["CNA", "CN", "SN"] as const;
export type TipoDeResposta = (typeof TIPOS_DE_RESPOSTA)[number];

export const ROTULO_DO_TIPO_DE_RESPOSTA: Record<TipoDeResposta, string> = {
  CNA: "Conforme / Não conforme / Não se aplica",
  CN: "Conforme / Não conforme",
  SN: "Sim / Não",
};

/** O banco guarda `tipo_resposta` como texto; valor fora da lista cai no CNA,
 * que e o tipo de toda pergunta anterior a 0061. */
export function tipoDeResposta(valor: string | null | undefined): TipoDeResposta {
  return (TIPOS_DE_RESPOSTA as readonly string[]).includes(valor ?? "")
    ? (valor as TipoDeResposta)
    : "CNA";
}

/**
 * Quais respostas a pergunta aceita, na ordem dos botoes. Espelha o trigger
 * `validar_resposta_do_checklist` da 0061: "Nao se aplica" so no CNA.
 */
export function respostasDoTipo(tipo: TipoDeResposta): readonly RespostaDoChecklist[] {
  return tipo === "CNA" ? ["SIM", "NAO", "NA"] : ["SIM", "NAO"];
}

/**
 * O valor gravado e sempre SIM/NAO/NA (0061 nao reescreveu resposta nenhuma);
 * o que muda com o tipo e so o texto. Num Sim/Nao, SIM e "Sim" -- e nao
 * "Conforme", que diria que ter duvida com o RH esta conforme.
 */
export function rotuloDaResposta(tipo: TipoDeResposta, resposta: RespostaDoChecklist): string {
  if (tipo === "SN") return resposta === "SIM" ? "Sim" : resposta === "NAO" ? "Não" : "Não se aplica";
  return ROTULO_DA_RESPOSTA[resposta];
}

/**
 * Nota de 0 a 100: a fatia de "Conforme" entre as perguntas de conformidade
 * respondidas.
 *
 * Ficam de fora, e por isso nao pesam contra nem a favor:
 *   - "Nao se aplica" -- o item nao existe no local;
 *   - perguntas Sim/Nao -- "Duvidas com o RH?" nao e conformidade: um "Sim"
 *     ali nao e defeito do posto, e um "Nao" nao e merito.
 *
 * `null` quando nao sobra pergunta nenhuma para medir (checklist so de Sim/Nao
 * ou todo "Nao se aplica"). Zero ali seria mentira: nada foi reprovado.
 *
 * Calculada, e nao guardada, por decisao de 30/09/2026: e funcao pura das
 * respostas, entao nao ha coluna para ficar desencontrada delas.
 *
 * PESO (0108): na Media Ponderada e no Somatorio, cada resposta conta o peso
 * da pergunta (1 a 10). Ausente ou invalido vale 1. Ver `notaDoChecklist`.
 */
export function pesoDaPergunta(peso: number | null | undefined): number {
  return typeof peso === "number" && Number.isFinite(peso) && peso >= 1 ? Math.min(Math.floor(peso), 10) : 1;
}

/**
 * "Tipo Calculo" do cadastro do checklist (0125). Decisao do dono (10/12):
 * valem Somatorio, Media Aritmetica, Media Ponderada e % de Preenchimento.
 * Media Harmonica, Desvio Padrao e Notas 0-100 so tem sentido com pergunta de
 * nota numerica, que o sistema nao tem: ficam salvos e contam como Media
 * Aritmetica. A mesma regra esta no banco, em `nota_pelo_tipo_de_calculo`.
 */
export const TIPOS_DE_CALCULO = [
  "somatorio",
  "media_aritmetica",
  "media_ponderada",
  "media_harmonica",
  "desvio_padrao",
  "notas_0_a_100",
  "percentual_de_preenchimento",
] as const;
export type TipoDeCalculo = (typeof TIPOS_DE_CALCULO)[number];

/** Valor desconhecido ou ausente: Media Aritmetica, o padrao do cadastro. */
export function tipoDeCalculo(valor: string | null | undefined): TipoDeCalculo {
  return (TIPOS_DE_CALCULO as readonly string[]).includes(valor ?? "") ? (valor as TipoDeCalculo) : "media_aritmetica";
}

/**
 * - Media Aritmetica: % de Conforme entre Conforme e Nao conforme, cada
 *   pergunta valendo 1 (o peso nao conta).
 * - Media Ponderada: a mesma fatia, cada pergunta valendo o seu peso.
 * - Somatorio: a soma dos pesos das perguntas Conforme (pontos, nao %).
 * - % de Preenchimento: respondidas sobre o total de perguntas do checklist
 *   (`totalPerguntas`; ausente, as respondidas). Conta todas as respostas,
 *   inclusive N.A. e Sim/Nao.
 */
export function notaDoChecklist(
  respostas: readonly { tipo: TipoDeResposta; resposta: RespostaDoChecklist; peso?: number | null }[],
  opcoes: { tipoCalculo?: string | null; totalPerguntas?: number } = {},
): number | null {
  const tipo = tipoDeCalculo(opcoes.tipoCalculo);

  if (tipo === "percentual_de_preenchimento") {
    const total = Math.max(opcoes.totalPerguntas ?? respostas.length, respostas.length);
    return total === 0 ? null : Math.round((respostas.length / total) * 100);
  }

  const ponderada = tipo === "media_ponderada" || tipo === "somatorio";
  let medidas = 0;
  let conformes = 0;

  for (const { tipo: tipoDaPergunta, resposta, peso } of respostas) {
    if (tipoDaPergunta === "SN" || resposta === "NA") continue;
    const p = ponderada ? pesoDaPergunta(peso) : 1;
    medidas += p;
    if (resposta === "SIM") conformes += p;
  }

  if (medidas === 0) return null;
  if (tipo === "somatorio") return conformes;
  return Math.round((conformes / medidas) * 100);
}

export type ModeloResumido = {
  id: number;
  nome: string;
  padrao: boolean;
  ativo: boolean;
  /**
   * Exige foto em TODAS as perguntas (0091), como os checklists dos carros no
   * antigo. Opcional: a copia do checklist guardada no aparelho antes da 0091
   * nao a tem, e ausente vale como falso.
   */
  fotoObrigatoria?: boolean;
  /**
   * Quantas assinaturas o checklist deste modelo exige (0092): 1 nos carros, 2
   * nos demais. Opcional pelo mesmo motivo; ausente vale 2.
   */
  quantidadeDeAssinaturas?: number;
  /**
   * Embaralha as perguntas (0108), de forma fixa por inspecao: ver
   * `ordenarPerguntas`. Opcional pelo mesmo motivo; ausente vale falso.
   */
  ordemAleatoria?: boolean;
  /**
   * Minimo de caracteres da observacao do "Nao conforme" neste checklist
   * (0115). Ausente ou nulo: vale o de Cadastros > Cliente.
   */
  minCaracteresObservacao?: number | null;
  /**
   * "Ordenacao das respostas: Randomica" (0125): embaralha os botoes de
   * resposta, ver `ordenarRespostas`. Ausente vale falso.
   */
  ordemRespostasAleatoria?: boolean;
  /**
   * "Visualizacao Formulario - APP" (0125): os botoes de resposta lado a lado
   * (horizontal, o de sempre) ou um embaixo do outro (vertical).
   */
  visualizacaoApp?: VisualizacaoNoApp;
  /**
   * "Tipo Preenchimento" (0125). O app so preenche checklist avulso (a agenda
   * dele e lista, nao abre checklist), entao "agenda" tira o modelo da escolha.
   * Ausente vale "ambos".
   */
  tipoPreenchimento?: TipoDePreenchimento;
  /**
   * "Usuarios" e "Grupo de Usuarios" do checklist (0125): quem pode responder.
   * Os dois vazios (ou ausentes, em copia antiga do aparelho): todos.
   */
  usuarios?: string[];
  gruposDeUsuarios?: number[];
};

export type VisualizacaoNoApp = "horizontal" | "vertical";
export type TipoDePreenchimento = "ambos" | "avulso" | "agenda";

export function visualizacaoNoApp(valor: string | null | undefined): VisualizacaoNoApp {
  return valor === "vertical" ? "vertical" : "horizontal";
}

export function tipoDePreenchimento(valor: string | null | undefined): TipoDePreenchimento {
  return valor === "avulso" || valor === "agenda" ? valor : "ambos";
}

/** Quem esta usando o app: o id do perfil e os grupos de usuarios dele. */
export type QuemResponde = { perfilId: string; grupos: readonly number[] };

/**
 * Se esta pessoa pode responder o modelo, pelo "Usuarios" e "Grupo de
 * Usuarios" do cadastro: os dois vazios liberam todos; senao, basta estar em
 * um dos usuarios ou em um dos grupos.
 */
export function modeloLiberadoPara(modelo: ModeloResumido, quem: QuemResponde): boolean {
  const usuarios = modelo.usuarios ?? [];
  const grupos = modelo.gruposDeUsuarios ?? [];
  if (usuarios.length === 0 && grupos.length === 0) return true;
  return usuarios.includes(quem.perfilId) || grupos.some((grupo) => quem.grupos.includes(grupo));
}

/** O app preenche checklist avulso: so fica de fora o modelo "Agenda". */
export function preenchivelAvulso(modelo: ModeloResumido): boolean {
  return (modelo.tipoPreenchimento ?? "ambos") !== "agenda";
}

/**
 * `modelosDoGrupo` mais as regras de quem responde e do tipo de preenchimento.
 * `semLiberacao` diz que o local TEM checklist, mas nenhum liberado para esta
 * pessoa -- a tela explica isso, em vez de dizer que a leitura falhou.
 */
export function modelosParaResponder(
  grupoSiteId: number,
  modelos: readonly ModeloResumido[],
  ligacoes: readonly LigacaoDeModelo[],
  quem: QuemResponde | null,
): { modelos: ModeloResumido[]; semLiberacao: boolean } {
  const doLocal = modelosDoGrupo(grupoSiteId, modelos, ligacoes);
  const liberados = doLocal.filter(
    (modelo) => preenchivelAvulso(modelo) && (quem === null || modeloLiberadoPara(modelo, quem)),
  );
  return { modelos: liberados, semLiberacao: doLocal.length > 0 && liberados.length === 0 };
}

export type LigacaoDeModelo = { modelo_id: number; grupo_site_id: number };

/**
 * Os modelos que um site responde, pelo grupo dele.
 *
 * Os ativos ligados ao grupo, por nome; se nao houver nenhum, o PADRAO --
 * decisao do dono: grupo sem modelo nao fica sem checklist. Lista vazia so
 * se nem o padrao vier (leitura falhou), e a tela trata isso como erro.
 */
export function modelosDoGrupo(
  grupoSiteId: number,
  modelos: readonly ModeloResumido[],
  ligacoes: readonly LigacaoDeModelo[],
): ModeloResumido[] {
  const ligados = new Set(
    ligacoes.filter((ligacao) => ligacao.grupo_site_id === grupoSiteId).map((ligacao) => ligacao.modelo_id),
  );

  const doGrupo = modelos
    .filter((modelo) => modelo.ativo && ligados.has(modelo.id))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  if (doGrupo.length > 0) return doGrupo;

  return modelos.filter((modelo) => modelo.padrao && modelo.ativo);
}
