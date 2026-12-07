import { File, Paths } from "expo-file-system";
import {
  caminhoDeMidiaDaVisita,
  esquemaDeChecklistDeVisita,
  type RespostaDeChecklist,
  type TipoDeVisita,
} from "@projeto-renatoo/shared";

import {
  QUANTIDADE_DE_ASSINATURAS,
  mensagemDaPendenciaDeAssinaturas,
  normalizarNome,
  problemaNoNome,
  type AssinaturaColhida,
} from "../campo/assinaturas";
import { ERRO_AO_ENVIAR_IMAGENS } from "../campo/saida-do-checklist";
import { capturarErro, capturarFalhaDeCampo } from "./observabilidade";
import { supabase } from "./supabase";

/**
 * Envio do checklist: sobe a midia para o Storage e grava as linhas.
 *
 * Fora de componente e sem `setState`, como `lerVisitas` em
 * `TelaDeInspecoes` -- devolve o que aconteceu e deixa a tela decidir o que
 * pintar.
 *
 * A ORDEM IMPORTA. A midia sobe **antes** das linhas porque `assinatura_path`
 * e `not null`: nao ha linha para apontar para um arquivo que ainda nao
 * existe. O custo dessa ordem e o arquivo orfao quando o insert falha depois
 * do upload -- aceito de proposito, porque a alternativa (linha primeiro,
 * arquivo depois) deixaria no banco um checklist apontando para um PNG que
 * nunca chegou, e o painel abriria a inspecao com um quadrado quebrado no
 * lugar da assinatura. Orfao no bucket e lixo; linha apontando para o vazio e
 * dado errado.
 *
 * As tres linhas (checklist, fotos, respostas) vao numa chamada so, pelo RPC
 * `registrar_checklist` da migration 0042 -- ver la por que tres chamadas
 * separadas do PostgREST nao serviam.
 */

const BUCKET = "checklists";

export type EnvioDeChecklist = {
  visitaId: number;
  tipo: TipoDeVisita;
  /** Obrigatorio na CORRETIVA, ausente na CONSULTORIA. */
  motivo?: string;
  /** Preenchido so na CONSULTORIA. */
  respostas?: RespostaDeChecklist[];
  /** O modelo respondido (0061). So na CONSULTORIA. */
  modeloId?: number;
  /** URIs locais devolvidas pelo seletor de imagem. */
  fotos: string[];
  /** Fotos de cada pergunta, URIs locais. So na CONSULTORIA. */
  fotosDePergunta?: { perguntaId: number; uri: string }[];
  /**
   * As assinaturas, na ordem em que foram colhidas: o nome de quem assinou e o
   * PNG em base64, sem o prefixo `data:`. O app exige `QUANTIDADE_DE_ASSINATURAS`
   * (0090); a primeira tambem vai em `assinatura_path`, que o banco mantem.
   */
  assinaturas: AssinaturaColhida[];
  /** Quantas o modelo exige (0092). Ausente: `QUANTIDADE_DE_ASSINATURAS`. */
  assinaturasExigidas?: number;
};

export type ResultadoDoEnvio =
  | { ok: true; checklistId: number }
  /** O checklist desta visita ja estava no banco -- ver o ramo do 23505. */
  | { ok: true; jaFinalizada: true }
  | { ok: false; erro: string };

/**
 * O que ja subiu para o Storage nesta tela, por origem local -> caminho no
 * bucket.
 *
 * REENVIO NAO SOBE DE NOVO. Sem isto, cada toque em "Finalizar" depois de uma
 * falha (a quarta foto caiu no meio, o RPC voltou erro de rede) subia a
 * assinatura e TODAS as fotos outra vez, com sufixo novo: o inspetor gastava a
 * rede de campo inteira a cada tentativa, justamente quando ela esta ruim, e
 * cada tentativa deixava um lote de orfaos no bucket. Quem guarda o mapa e a
 * tela (uma ref), porque ele vale enquanto o formulario estiver aberto -- a
 * origem local (uri da foto, base64 da assinatura) so tem sentido ali.
 */
export type MidiaJaEnviada = Map<string, string>;

export async function enviarChecklist(
  envio: EnvioDeChecklist,
  jaEnviadas: MidiaJaEnviada = new Map(),
): Promise<ResultadoDoEnvio> {
  try {
    // Antes de gastar rede: sao as que o modelo exige, e cada uma com nome.
    const exigidas = envio.assinaturasExigidas ?? QUANTIDADE_DE_ASSINATURAS;
    if (envio.assinaturas.length !== exigidas) {
      return { ok: false, erro: mensagemDaPendenciaDeAssinaturas(0, exigidas) ?? "Colha as assinaturas." };
    }
    for (const assinatura of envio.assinaturas) {
      const problema = problemaNoNome(assinatura.nome);
      if (problema) return { ok: false, erro: problema };
    }

    // A chave de cada assinatura e a POSICAO e o traco: colhida de novo, e
    // outra imagem e sobe outra vez; a mesma, reaproveita no reenvio. A
    // posicao entra (22/11/2026) porque duas assinaturas identicas ponto a
    // ponto caiam na mesma chave, viravam o mesmo arquivo e o banco recusava
    // a segunda (`checklist_assinaturas_path_unico`). A mao nunca repete um
    // traco, mas o envio nao pode depender disso: cada uma tem o seu arquivo.
    const assinaturasEnviadas: { nome: string; storage_path: string }[] = [];

    for (const [indice, assinatura] of envio.assinaturas.entries()) {
      const origemDaAssinatura = `assinatura:${indice}:${assinatura.png}`;
      let caminhoDaAssinatura = jaEnviadas.get(origemDaAssinatura);

      if (caminhoDaAssinatura === undefined) {
        const caminho = caminhoDeMidiaDaVisita(envio.visitaId, `assinatura-${sufixo()}`, "png");
        const bytesDaAssinatura = await bytesDoBase64(assinatura.png);
        const falhaNaAssinatura = await subir(caminho, bytesDaAssinatura, "image/png");
        if (falhaNaAssinatura) return { ok: false, erro: falhaNaAssinatura };
        jaEnviadas.set(origemDaAssinatura, caminho);
        caminhoDaAssinatura = caminho;
      }

      assinaturasEnviadas.push({ nome: normalizarNome(assinatura.nome), storage_path: caminhoDaAssinatura });
    }

    // `assinatura_path` do checklist e a primeira: `not null` e lido por tudo
    // que ainda pergunta "a assinatura".
    const assinaturaPath = assinaturasEnviadas[0].storage_path;

    const fotos: string[] = [];

    for (const uri of envio.fotos) {
      const origem = `foto:${uri}`;
      let caminho = jaEnviadas.get(origem);

      if (caminho === undefined) {
        caminho = caminhoDeMidiaDaVisita(envio.visitaId, `foto-${sufixo()}`, "jpg");
        const falha = await subir(caminho, await new File(uri).arrayBuffer(), "image/jpeg");
        if (falha) return { ok: false, erro: falha };
        jaEnviadas.set(origem, caminho);
      }

      fotos.push(caminho);
    }

    // Mesmo mapa de "ja subiu" das fotos gerais: a chave e o arquivo local, e
    // uma foto so esta num lugar por vez (geral ou de uma pergunta).
    const fotosDePergunta: { perguntaId: number; caminho: string }[] = [];

    for (const { perguntaId, uri } of envio.fotosDePergunta ?? []) {
      const origem = `foto:${uri}`;
      let caminho = jaEnviadas.get(origem);

      if (caminho === undefined) {
        caminho = caminhoDeMidiaDaVisita(envio.visitaId, `foto-p${perguntaId}-${sufixo()}`, "jpg");
        const falha = await subir(caminho, await new File(uri).arrayBuffer(), "image/jpeg");
        if (falha) return { ok: false, erro: falha };
        jaEnviadas.set(origem, caminho);
      }

      fotosDePergunta.push({ perguntaId, caminho });
    }

    // A validacao autoritativa roda aqui, com os caminhos ja reais: o esquema
    // do shared e o mesmo que o painel usa, e e ele que garante que uma
    // CORRETIVA sem motivo (ou uma CONSULTORIA com um) nao chega ao banco.
    const checklist = esquemaDeChecklistDeVisita.safeParse(
      envio.tipo === "CORRETIVA"
        ? {
            visitaId: envio.visitaId,
            tipo: "CORRETIVA",
            motivo: envio.motivo,
            fotos,
            assinaturaPath,
          }
        : {
            visitaId: envio.visitaId,
            tipo: "CONSULTORIA",
            modeloId: envio.modeloId,
            respostas: envio.respostas ?? [],
            fotos,
            fotosDePergunta,
            assinaturaPath,
          },
    );

    if (!checklist.success) {
      return { ok: false, erro: checklist.error.issues[0].message };
    }

    const dados = checklist.data;

    const { data, error } = await supabase.rpc("registrar_checklist", {
      p_visita_id: dados.visitaId,
      p_tipo: dados.tipo,
      // String vazia e nao `null` na consultoria: o gerador de tipos marca
      // todo argumento sem default como obrigatorio e nao-nulo, entao `null`
      // aqui nao passa no `tsc` mesmo sendo aceito pelo Postgres. O
      // `nullif(btrim(coalesce(p_motivo, '')), '')` dentro de
      // `registrar_checklist` existe justamente para colapsar os dois no
      // mesmo `null` antes do insert -- e o check do banco continua sendo
      // quem recusa uma CONSULTORIA que chegar com motivo de verdade.
      p_motivo: dados.tipo === "CORRETIVA" ? dados.motivo : "",
      p_assinatura_path: dados.assinaturaPath,
      p_assinaturas: assinaturasEnviadas,
      p_fotos: dados.fotos,
      p_respostas:
        dados.tipo === "CONSULTORIA"
          ? dados.respostas.map((resposta) => ({
              pergunta_id: resposta.perguntaId,
              resposta: resposta.resposta,
              observacao: resposta.observacao,
            }))
          : [],
      // Na corretiva vao o default do RPC: `p_modelo_id` nulo (o RPC ignora
      // modelo fora da consultoria) e nenhuma foto de pergunta. O tipo
      // gerado nao aceita `null` num argumento com default, dai `undefined`.
      p_modelo_id: dados.tipo === "CONSULTORIA" ? dados.modeloId : undefined,
      p_fotos_de_pergunta:
        dados.tipo === "CONSULTORIA"
          ? dados.fotosDePergunta.map((foto) => ({ pergunta_id: foto.perguntaId, storage_path: foto.caminho }))
          : [],
    });

    if (error) {
      // 23505 e a unique de `visita_id`: a visita ja foi fechada. Tem duas
      // origens, e elas pedem desfechos opostos:
      //
      // - o PROPRIO usuario tocou em Enviar de novo depois de um envio que
      //   pareceu falhar mas chegou (a resposta se perdeu na rede). Devolver
      //   erro ali prendia a pessoa na tela sobre um trabalho ja feito -- o
      //   desfecho e o do sucesso;
      // - OUTRA pessoa fechou a visita antes. Ate a 0059 isso nao existia (so
      //   o inspetor dono gravava); desde que o GESTOR tambem fecha, tratar
      //   como sucesso descartava calado tudo o que foi preenchido aqui, e
      //   ainda apagava o rascunho. Aqui e erro, e o rascunho fica.
      //
      // Quem desempata e `enviado_por` (gravado pelo trigger da 0059, nunca
      // pelo cliente).
      // Desde a 0114 a visita recebe varios checklists e a unique e a de
      // `assinatura_path`: o 23505 e o reenvio deste mesmo formulario (o
      // caminho da assinatura e reaproveitado entre tentativas).
      if (error.code === "23505") {
        return await desfechoDaVisitaJaFechada(dados.assinaturaPath);
      }

      // Recusa do RPC que NAO e a unique conhecida: policy, check do banco,
      // contrato fora de sincronia. Vale como aviso agregado -- se aparecer
      // em varios aparelhos ao mesmo tempo, o problema nao esta no aparelho.
      capturarFalhaDeCampo("checklist", String(envio.visitaId), error.message);

      return { ok: false, erro: "Não foi possível enviar o checklist." };
    }

    return { ok: true, checklistId: Number(data) };
  } catch (excecao) {
    // Rejeicao da camada de rede ou de leitura de arquivo -- o `error` do
    // PostgREST ja foi tratado acima. Sem este ramo a tela ficaria com o botao
    // em "enviando" para sempre, que e o mesmo bug do spinner eterno que
    // `TelaDeInspecoes` documenta.
    //
    // Era daqui que NADA saia. Este `catch` cobre a assinatura, as fotos, o
    // disco e a rede -- o checklist inteiro --, e ate agora transformava
    // qualquer um desses em uma frase de tela e mais nada: sem stack, sem
    // aparelho, sem o que aconteceu. Era o ponto cego mais caro do app.
    capturarErro(excecao, { onde: "enviarChecklist", visita: String(envio.visitaId) });

    return { ok: false, erro: "Não foi possível enviar o checklist." };
  }
}

export const ERRO_FINALIZADA_POR_OUTRA_PESSOA =
  "Esta visita já foi finalizada por outra pessoa. Volte para a lista de visitas.";

export const ERRO_FINALIZADA_SEM_CONFIRMAR_AUTOR =
  "Esta visita já foi finalizada. Confira na lista de visitas.";

/**
 * O 23505 veio do meu envio anterior ou do de outra pessoa?
 *
 * Na duvida (a leitura falhou, sem sessao), NAO e sucesso: sucesso apaga o
 * rascunho, e apagar o que alguem preencheu por um palpite e o mesmo erro que
 * este desempate existe para evitar. O custo do lado conservador e o usuario
 * voltar pela seta do header num caso que ja era de rede ruim duas vezes.
 */
async function desfechoDaVisitaJaFechada(assinaturaPath: string): Promise<ResultadoDoEnvio> {
  const [{ data: sessao }, { data: existente, error }] = await Promise.all([
    supabase.auth.getSession(),
    supabase
      .from("checklists_visita")
      .select("id, enviado_por")
      .eq("assinatura_path", assinaturaPath)
      .maybeSingle(),
  ]);

  const eu = sessao.session?.user.id;

  if (error || !existente || !eu) {
    return { ok: false, erro: ERRO_FINALIZADA_SEM_CONFIRMAR_AUTOR };
  }

  if (existente.enviado_por === eu) {
    // Com o id, a tela ainda oferece o PDF do checklist que ja chegou.
    return typeof existente.id === "number" ? { ok: true, checklistId: existente.id } : { ok: true, jaFinalizada: true };
  }

  return { ok: false, erro: ERRO_FINALIZADA_POR_OUTRA_PESSOA };
}

async function subir(
  caminho: string,
  conteudo: ArrayBuffer,
  contentType: string,
): Promise<string | null> {
  const { error } = await supabase.storage.from(BUCKET).upload(caminho, conteudo, {
    contentType,
    // Sem `upsert`: o caminho carrega um sufixo aleatorio, entao colidir
    // significa que algo esta errado -- e sobrescrever esconderia isso.
    upsert: false,
  });

  if (!error) return null;

  return ERRO_AO_ENVIAR_IMAGENS;
}

/**
 * Base64 para bytes sem depender de `atob`.
 *
 * O React Native nao garante `atob` global, e um polyfill so para isto seria
 * mais uma dependencia. O arquivo de cache faz a decodificacao do lado nativo
 * -- e um ida e volta ao disco, mas so uma vez por assinatura.
 */
async function bytesDoBase64(base64: string): Promise<ArrayBuffer> {
  const arquivo = new File(Paths.cache, `assinatura-${sufixo()}.png`);

  arquivo.create({ overwrite: true });
  // No SDK 58 o `write` passou a ser assincrono (o sincrono e `writeSync`): sem
  // o `await`, o `arrayBuffer` abaixo podia ler o arquivo antes de gravado, e a
  // assinatura subia vazia ou cortada.
  await arquivo.write(base64, { encoding: "base64" });

  try {
    return await arquivo.arrayBuffer();
  } finally {
    // O cache do app nao e limpo sozinho enquanto houver espaco; sem isto,
    // uma assinatura de cada visita fica no aparelho para sempre.
    arquivo.delete();
  }
}

/** Sufixo unico por arquivo -- `storage_path` e unique na 0042. */
function sufixo(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}
