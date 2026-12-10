import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Animated,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type LayoutChangeEvent,
} from "react-native";
import type { ScrollViewInstance, TextInputInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, usePreventRemove } from "@react-navigation/native";
import * as SeletorDeImagem from "expo-image-picker";
import {
  alturaDeControle,
  LIMITE_MOTIVO,
  LIMITE_OBSERVACAO,
  MAXIMO_DE_FOTOS,
  MAXIMO_DE_FOTOS_POR_PERGUNTA,
  ordenarPerguntas,
  ordenarRespostas,
  perguntasVisiveis,
  respostasDoTipo,
  rotuloDaResposta,
  ROTULO_DO_TIPO,
  type ModeloResumido,
  type RespostaDoChecklist,
  type TipoDeVisita,
} from "@projeto-renatoo/shared";

import { useSessao } from "../auth/SessaoProvider";
import {
  pendenciasDoChecklist,
  progressoDasPerguntas,
  textoDoResumo,
  type Pendencia,
} from "../campo/pendencias-do-checklist";
import { gruposDasPerguntas } from "../campo/navegacao-do-checklist";
import {
  apagarDoCache,
  descartarRascunho,
  esquecerFoto,
  guardarFoto,
  lerRascunho,
  salvarRascunho,
} from "../campo/rascunho";
import { abrirPdfDoChecklist } from "../lib/abrir-pdf";
import { tituloDaColeta } from "../lib/titulo-da-coleta";
import { toqueDeEscolha, toqueDeSucesso } from "../lib/toque";
import { criarVisitaPeloSite, type SiteParaVisita } from "../campo/visita-pelo-site";
import { AVISO_DE_SAIDA, saidaPerdeAssinaturas } from "../campo/saida-do-checklist";
import { SecaoDeAssinaturas } from "../componentes/SecaoDeAssinaturas";
import { assinaturasExigidasPeloModelo, type AssinaturaColhida } from "../campo/assinaturas";
import { Aviso } from "../componentes/Aviso";
import { Botao } from "../componentes/Botao";
import { Campo } from "../componentes/Campo";
import { Cartao } from "../componentes/Cartao";
import { EsqueletoDaLista } from "../componentes/Esqueleto";
import { enviarChecklist, type MidiaJaEnviada } from "../lib/envio-de-checklist";
import { lerModelosDoSite, lerPerguntasDoModelo, type PerguntaDoModelo } from "../lib/modelos-do-checklist";
import { capturarErro } from "../lib/observabilidade";
import { reduzirFoto } from "../lib/reduzir-foto";
import { supabase } from "../lib/supabase";
import { colunaDeLeitura, cores, espaco, raio, texto, tipografia } from "../tema";

/** De onde e uma foto: do checklist inteiro (`null`) ou de uma pergunta. */
type DonoDaFoto = number | null;

/** Secoes do formulario para onde a rolagem pode levar. */
type Secao = "motivo" | "perguntas" | "fotos" | "assinatura";

/**
 * Janela do "Desfazer" depois de remover uma foto. Cinco segundos: o bastante
 * para perceber o toque errado e voltar o dedo, curto o bastante para a faixa
 * nao ficar ocupando a secao de fotos.
 */
const DURACAO_DO_DESFAZER = 5000;

/**
 * O "✕" de remover foto: 28 visiveis + folga de cada lado = 52, a mesma altura
 * de toque dos botoes de resposta (`alturaDeControle.padrao`). Antes eram
 * 22 + 11 = 44 -- o minimo, e pouco para quem trabalha de luva (auditoria de
 * ergonomia de campo, 12/10/2026). Toque acidental nao perde a foto: a
 * remocao tem "Desfazer" por `DURACAO_DO_DESFAZER`.
 */
const LADO_DO_REMOVER = 28;
const FOLGA_DO_REMOVER = (alturaDeControle.padrao - LADO_DO_REMOVER) / 2;

/**
 * Fechamento de uma visita em campo.
 *
 * A tela e um formulario **progressivo**: nasce mostrando so a escolha do
 * tipo, e o resto aparece depois que o inspetor escolhe. Nao e enfeite -- as
 * duas opcoes pedem coisas diferentes (motivo de um lado, dez perguntas do
 * outro), e mostrar os dois conjuntos de campos ao mesmo tempo obrigaria a
 * pessoa a descobrir qual metade ignorar, em pe, com o aparelho na mao.
 *
 * A assinatura fica fora do galho condicional porque os dois caminhos a pedem.
 * As fotos gerais, nao: desde 03/11/2026 so a corretiva as tem (pedido do dono,
 * como no sistema de referencia, onde a consultoria so tem foto por pergunta).
 *
 * UMA PERGUNTA POR VEZ (pedido do dono, 11/10/2026, como no app do sistema de
 * referencia): na consultoria, cada pergunta ocupa a tela, com "Progresso do
 * checklist X de N" e Anterior/Proximo no rodape; depois da ultima vem o
 * resumo, com a assinatura e o "Enviar checklist". A
 * corretiva continua numa tela so -- e o motivo, uma foto e a assinatura.
 */
export function TelaDeChecklist({
  visitaId,
  site,
  numeroColeta,
  tipo,
  aoConcluir,
}: {
  /**
   * `null` quando o checklist veio do "Ver sites": a visita so e criada no
   * envio (ver `campo/visita-pelo-site.ts`), e ate la `site` diz onde.
   */
  visitaId: number | null;
  site?: SiteParaVisita;
  numeroColeta: string;
  /**
   * Escolhido na tela anterior (`TelaDeTipoDeVisita`), e nao aqui: e o fluxo
   * do material que a supervisao distribuiu. Chega como prop, e nao como
   * estado, porque trocar de tipo no meio do preenchimento nao e "mudar um
   * campo" -- e comecar outro formulario. Voltar e escolher de novo deixa isso
   * explicito, em vez de esvaziar respostas por baixo do dedo.
   */
  tipo: TipoDeVisita;
  /**
   * Depois do envio, com o id da visita (a do "Ver sites" nasce no envio):
   * volta para a tela da inspecao, que segue aberta para outro checklist
   * ou para o "Finalizar inspecao" (0114).
   */
  aoConcluir: (visitaId: number) => void;
}) {
  const { sessao } = useSessao();
  const funcionarioId = sessao?.user.id ?? null;

  /**
   * Chave do rascunho e da pasta das fotos. Sem visita ainda, e o id do site
   * negativado -- ids de visita sao positivos, entao as duas nunca colidem, e
   * voltar ao mesmo site pelo "Ver sites" recupera o que ficou preenchido.
   */
  const chave = visitaId ?? -(site?.id ?? 0);

  /** A visita do envio: a da rota, ou a criada no primeiro "Finalizar". */
  const visitaCriada = useRef<number | null>(visitaId);

  const [motivo, setMotivo] = useState("");

  /**
   * Os modelos do grupo do site (0061). `null` e "ainda nao buscados". Quase
   * sempre vem um so, e a tela segue direto para as perguntas; com mais de um
   * (o "geral + limpeza"), o inspetor escolhe no topo.
   */
  const [modelos, setModelos] = useState<ModeloResumido[] | null>(null);
  /** O escolhido pelo inspetor, ou o que voltou do rascunho. */
  const [modeloEscolhido, setModeloEscolhido] = useState<number | null>(null);

  // As perguntas carregadas, junto do modelo de onde vieram: trocar de modelo
  // torna a lista velha invalida sem precisar de effect para limpa-la -- a
  // comparacao abaixo ja a descarta. `null` e "ainda nao buscadas", `[]` e
  // "buscadas e nao ha nenhuma" -- um mostra esqueleto, o outro diz que o
  // checklist esta vazio.
  const [carregadas, setCarregadas] = useState<{ modeloId: number; perguntas: PerguntaDoModelo[] } | null>(null);
  const [erroDePerguntas, setErroDePerguntas] = useState<string | null>(null);
  const [respostas, setRespostas] = useState<Record<number, RespostaDoChecklist>>({});
  const [fotos, setFotos] = useState<string[]>([]);
  const [fotosDePergunta, setFotosDePergunta] = useState<Record<number, string[]>>({});
  /** Observacao de cada pergunta (o "Adicione observacao" da referencia). */
  const [observacoes, setObservacoes] = useState<Record<number, string>>({});
  /**
   * Minimo de caracteres da descricao do "Nao conforme" (Cadastros >
   * Cliente, 0085/0086). Sem rede ou sem leitura, fica zero: o checklist
   * offline nunca trava por uma configuracao que nao chegou.
   */
  const [minimoDoCliente, setMinimoDoCliente] = useState(0);
  useEffect(() => {
    let ativo = true;
    supabase
      .from("cliente")
      .select("min_caracteres_descricao")
      .maybeSingle()
      .then(
        ({ data }) => {
          if (ativo && data) setMinimoDoCliente(data.min_caracteres_descricao ?? 0);
        },
        () => undefined,
      );
    return () => {
      ativo = false;
    };
  }, []);

  /**
   * Em qual pergunta o inspetor esta, amarrada ao modelo: trocar de modelo
   * comeca do inicio dele sem effect para zerar. `null` ate o primeiro toque
   * -- ate la a tela abre na primeira pergunta sem resposta, que e onde um
   * rascunho recuperado deve reabrir.
   */
  const [posicao, setPosicao] = useState<{ modeloId: number; indice: number } | null>(null);
  // As duas assinaturas, cada uma com o nome de quem assinou (04/11/2026).
  const [assinaturas, setAssinaturas] = useState<AssinaturaColhida[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const bordas = useSafeAreaInsets();

  /**
   * Levar o inspetor ate o que falta. O "Finalizar" fica no rodape e a
   * pendencia pode estar dez perguntas acima: antes, o aviso aparecia no topo
   * da tela, fora da vista, e o toque parecia nao ter feito nada.
   *
   * As posicoes vem do `onLayout` de cada secao (filhas diretas do conteudo
   * rolavel, entao o `y` ja e o do conteudo). Pergunta mede relativo a secao
   * de perguntas, dai a soma em `rolarAte`.
   */
  const rolagem = useRef<ScrollViewInstance>(null);
  const campoDoMotivo = useRef<TextInputInstance>(null);
  const posicaoDaSecao = useRef<Partial<Record<Secao, number>>>({});

  /**
   * Pendencia da ultima tentativa de envio, para pintar o item na tela. So o
   * alvo: se o inspetor resolve o item, a condicao de destaque (derivada do
   * estado atual, la embaixo) deixa de valer sozinha, sem limpar nada aqui.
   */
  const [destaque, setDestaque] = useState<Pendencia["alvo"] | null>(null);

  /** Foto aberta em tela cheia. Tocar na miniatura abre; nao remove mais. */
  const [fotoAberta, setFotoAberta] = useState<{ uri: string; dono: DonoDaFoto } | null>(null);

  /**
   * Remocao com "Desfazer". O arquivo so e apagado do disco (`esquecerFoto`)
   * quando a janela fecha -- apagar na hora tornaria o desfazer impossivel.
   * Ref para o timer e o endereco; estado so para a faixa aparecer.
   */
  const remocaoPendente = useRef<{
    uri: string;
    dono: DonoDaFoto;
    indice: number;
    espera: ReturnType<typeof setTimeout>;
  } | null>(null);
  const [temRemocaoPendente, setTemRemocaoPendente] = useState(false);

  /**
   * Guarda contra dois envios em voo ao mesmo tempo -- a mesma peca que
   * `revalidacaoEmVoo` em `useCicloDeVidaDaSessao`, e pelo mesmo motivo.
   *
   * REF E NAO O `enviando`: `enviando` e estado, e so vira `true` depois do
   * `await` da captura da assinatura (o `toDataURL` nativo rasteriza o SVG e
   * demora). Ate la o botao seguia ativo, e dois toques nessa janela viravam
   * dois envios completos: as fotos subiam duas vezes e o segundo batia na
   * unique `checklists_visita_visita_unica` (migration 0042) -- depois de
   * gastar a rede de campo inteira de novo e deixar o dobro de orfaos no
   * bucket. Uma ref e lida no mesmo tique do toque, antes de qualquer render.
   */
  const envioEmVoo = useRef(false);
  /** A gravacao do rascunho que o respiro ainda nao fez (ver o efeito de desmonte). */
  const gravacaoPendente = useRef<(() => void) | null>(null);
  /** Envio aceito pelo banco: o desmonte nao recria o rascunho descartado. */
  const envioConcluido = useRef(false);

  /** O que ja subiu ao Storage -- ver `MidiaJaEnviada` em `envio-de-checklist.ts`. */
  const midiaJaEnviada = useRef<MidiaJaEnviada>(new Map());

  /**
   * Sair com assinatura colhida e nao enviada pede confirmacao (07/12/2026):
   * a assinatura nao vai no rascunho (ver `campo/saida-do-checklist.ts`), e
   * sem sinal o inspetor voltava de tela e a perdia sem saber. Cobre a seta do
   * cabecalho, o gesto e o voltar do Android. O app morto pelo sistema nao tem
   * como avisar; para isso a mensagem de "Sem conexao" diz para ficar na tela.
   *
   * Depois do envio aceito, `aoConcluir` navega no mesmo tique, antes de o
   * estado refletir o sucesso: a ref deixa essa saida passar direto.
   */
  const navegacaoDaTela = useNavigation();
  usePreventRemove(
    saidaPerdeAssinaturas({ assinaturasColhidas: assinaturas.length, enviando, enviado: false }),
    ({ data }) => {
      if (envioConcluido.current) {
        navegacaoDaTela.dispatch(data.action);
        return;
      }
      Alert.alert(AVISO_DE_SAIDA.titulo, AVISO_DE_SAIDA.mensagem, [
        { text: AVISO_DE_SAIDA.ficar, style: "cancel" },
        { text: AVISO_DE_SAIDA.sair, style: "destructive", onPress: () => navegacaoDaTela.dispatch(data.action) },
      ]);
    },
  );

  /**
   * Falso ate o rascunho ser lido. Sem esta trava, o salvamento abaixo rodaria
   * no primeiro render com o formulario ainda vazio e sobrescreveria no disco
   * justamente o rascunho que se quer restaurar.
   */
  const [rascunhoLido, setRascunhoLido] = useState(false);

  useEffect(() => {
    if (!funcionarioId) return;
    let ativo = true;

    lerRascunho(chave, funcionarioId)
      .then((rascunho) => {
        if (!ativo || !rascunho) return;
        setMotivo(rascunho.motivo);
        setRespostas(rascunho.respostas);
        setFotos(rascunho.fotos);
        setModeloEscolhido(rascunho.modeloId);
        setFotosDePergunta(rascunho.fotosDePergunta);
        setObservacoes(rascunho.observacoes);
      })
      .catch((falha) => {
        // Rascunho ilegivel nao impede de preencher: a tela abre vazia, como
        // abria antes de o rascunho existir.
        capturarErro(falha, { onde: "lerRascunho", visita: String(chave) });
      })
      .finally(() => {
        if (ativo) setRascunhoLido(true);
      });

    return () => {
      ativo = false;
    };
  }, [chave, funcionarioId]);

  /**
   * Grava a cada mudanca, com um respiro de meio segundo: digitar o motivo
   * nao pode virar uma escrita em disco por tecla. Falha de gravacao nao
   * interrompe o preenchimento -- o rascunho e rede de seguranca, nao etapa.
   */
  useEffect(() => {
    if (!rascunhoLido || !funcionarioId) return;

    const salvar = () => {
      gravacaoPendente.current = null;
      salvarRascunho(chave, funcionarioId, {
        motivo,
        respostas,
        fotos,
        modeloId: modeloEscolhido,
        fotosDePergunta,
        observacoes,
      }).catch((falha) => {
        capturarErro(falha, { onde: "salvarRascunho", visita: String(chave) });
      });
    };
    gravacaoPendente.current = salvar;
    const espera = setTimeout(salvar, 500);

    return () => clearTimeout(espera);
  }, [rascunhoLido, funcionarioId, chave, motivo, respostas, fotos, modeloEscolhido, fotosDePergunta, observacoes]);

  /**
   * O respiro de meio segundo acima tinha um buraco: a observacao digitada e
   * a tela fechada logo em seguida (voltar, trocar de app) perdiam o fim do
   * texto -- o desmonte cancelava o timer antes de gravar (teste no emulador,
   * 12/10/2026). No desmonte, grava o que ficou pendente. Nao depois de um
   * envio bem-sucedido: o rascunho acabou de ser descartado de proposito.
   */
  useEffect(
    () => () => {
      if (!envioConcluido.current) gravacaoPendente.current?.();
    },
    [],
  );

  /**
   * Os modelos so sao buscados na CONSULTORIA, e nao na abertura da tela: numa
   * corretiva essa consulta nunca serviria para nada, e o app roda em rede
   * movel de canteiro de obra.
   */
  const idDoSite = site?.id ?? null;

  useEffect(() => {
    if (tipo !== "CONSULTORIA" || modelos !== null) return;

    // Mesma guarda do `SessaoProvider`: resposta que chega depois de a tela
    // sair nao pode pintar nada.
    let ativo = true;

    // `void`: `lerModelosDoSite` nao rejeita (tem o proprio `catch`). Lista
    // vazia com erro: a tela mostra o aviso e nao fica em esqueleto para sempre.
    void lerModelosDoSite({ visitaId, siteId: idDoSite }).then((resultado) => {
      if (!ativo) return;
      setModelos(resultado.ok ? resultado.modelos : []);
      setErroDePerguntas(resultado.ok ? null : resultado.erro);
    });

    return () => {
      ativo = false;
    };
  }, [tipo, modelos, visitaId, idDoSite]);

  /**
   * O modelo que vale. O do rascunho so se ainda estiver entre os do grupo --
   * modelo desativado depois de o rascunho nascer nao pode voltar a tela. Com
   * um modelo so, ele mesmo, sem perguntar nada ao inspetor.
   */
  const modeloEfetivo =
    modelos === null
      ? null
      : modelos.some((modelo) => modelo.id === modeloEscolhido)
        ? modeloEscolhido
        : modelos.length === 1
          ? modelos[0].id
          : null;

  useEffect(() => {
    if (modeloEfetivo === null || carregadas?.modeloId === modeloEfetivo) return;

    let ativo = true;

    lerPerguntasDoModelo(modeloEfetivo)
      .then((resultado) => {
        if (!ativo) return;
        setCarregadas({ modeloId: modeloEfetivo, perguntas: resultado.perguntas });
        setErroDePerguntas(resultado.erro);
      })
      .catch(() => {
        // `lerPerguntasDoModelo` ja traduz erro do PostgREST; o que falta e a
        // rejeicao da camada de rede. Sem este ramo o esqueleto fica na tela
        // para sempre -- o mesmo spinner eterno que `TelaDeInspecoes` documenta.
        if (!ativo) return;
        setCarregadas({ modeloId: modeloEfetivo, perguntas: [] });
        setErroDePerguntas("Não foi possível carregar as perguntas do checklist.");
      });

    return () => {
      ativo = false;
    };
  }, [modeloEfetivo, carregadas]);

  // Derivados, e nao estados a sincronizar: lista de outro modelo vale como
  // "ainda nao buscada".
  const perguntasDoModelo =
    modeloEfetivo !== null && carregadas?.modeloId === modeloEfetivo ? carregadas.perguntas : null;

  // 0108: a ordem de tela (embaralhada quando o modelo pede, sempre a mesma
  // para esta inspecao e este dia) e so as perguntas visiveis -- a condicional
  // aparece quando a base recebe a resposta-gatilho. Tudo o que vem depois
  // (paginas, pendencias, fotos, envio) le esta lista: a pergunta escondida
  // nao e cobrada nem enviada, mesmo que tenha sido respondida antes de a
  // base mudar.
  const ordemAleatoria = modelos?.find((modelo) => modelo.id === modeloEfetivo)?.ordemAleatoria === true;
  // "Ordenacao das respostas: Randomica" (0125): os botoes de cada pergunta
  // embaralhados, fixos por inspecao e pergunta (`ordenarRespostas`).
  const ordemRespostasAleatoria =
    modelos?.find((modelo) => modelo.id === modeloEfetivo)?.ordemRespostasAleatoria === true;
  const sementeDaOrdem = `${chave}:${new Date().toDateString()}`;
  const perguntasOrdenadas = useMemo(
    () => (perguntasDoModelo ? ordenarPerguntas(perguntasDoModelo, ordemAleatoria, sementeDaOrdem) : null),
    [perguntasDoModelo, ordemAleatoria, sementeDaOrdem],
  );
  const perguntas = useMemo(
    () => (perguntasOrdenadas ? perguntasVisiveis(perguntasOrdenadas, respostas) : null),
    [perguntasOrdenadas, respostas],
  );
  const escolhaDeModeloPendente =
    tipo === "CONSULTORIA" && modelos !== null && modelos.length > 1 && modeloEfetivo === null;
  const carregandoPerguntas =
    tipo === "CONSULTORIA" &&
    erroDePerguntas === null &&
    (modelos === null || (modeloEfetivo !== null && perguntas === null));

  /** Fotos de pergunta que contam: so as das perguntas do modelo na tela. */
  const fotosDasPerguntas = useMemo(
    () => (perguntas ?? []).flatMap((pergunta) => (fotosDePergunta[pergunta.id] ?? []).map((uri) => ({ perguntaId: pergunta.id, uri }))),
    [perguntas, fotosDePergunta],
  );

  // O modelo escolhido exige foto em todas as perguntas (0091)? Os carros da empresa, sim.
  // Minimo da observacao do "Nao conforme": o do checklist (0115) quando
  // preenchido; senao o de Cadastros > Cliente, como antes.
  const minimoDoModelo = modelos?.find((modelo) => modelo.id === modeloEfetivo)?.minCaracteresObservacao;
  const minimoDaObservacao = typeof minimoDoModelo === "number" ? minimoDoModelo : minimoDoCliente;

  const fotoObrigatoriaPorPergunta =
    tipo === "CONSULTORIA" && (modelos?.find((modelo) => modelo.id === modeloEfetivo)?.fotoObrigatoria ?? false);

  // Quantas assinaturas o modelo exige (0092): uma nos carros, duas nos demais e na corretiva.
  const assinaturasExigidas =
    tipo === "CONSULTORIA"
      ? assinaturasExigidasPeloModelo(modelos?.find((modelo) => modelo.id === modeloEfetivo)?.quantidadeDeAssinaturas)
      : assinaturasExigidasPeloModelo(null);

  // Trocou para um modelo que pede menos: vale so o que ele exige, na ordem colhida.
  const assinaturasValidas = useMemo(
    () => assinaturas.slice(0, assinaturasExigidas),
    [assinaturas, assinaturasExigidas],
  );

  const estadoDoChecklist = useMemo(
    () => ({
      tipo,
      motivo,
      perguntas,
      respostas,
      escolhaDeModeloPendente,
      // Gerais e de pergunta, somadas: qualquer uma comprova a visita.
      quantidadeDeFotos: fotos.length + (tipo === "CONSULTORIA" ? fotosDasPerguntas.length : 0),
      assinaturasColhidas: assinaturasValidas.length,
      assinaturasExigidas,
      fotoObrigatoriaPorPergunta,
      fotosPorPergunta: Object.fromEntries(
        Object.entries(fotosDePergunta).map(([id, lista]) => [id, lista.length]),
      ) as Record<number, number>,
      observacoes,
      minimoDaObservacao,
    }),
    [
      tipo,
      motivo,
      perguntas,
      respostas,
      escolhaDeModeloPendente,
      fotos.length,
      fotosDasPerguntas.length,
      assinaturasValidas.length,
      assinaturasExigidas,
      fotoObrigatoriaPorPergunta,
      fotosDePergunta,
      observacoes,
      minimoDaObservacao,
    ],
  );
  const pendencias = useMemo(() => pendenciasDoChecklist(estadoDoChecklist), [estadoDoChecklist]);
  const progresso = progressoDasPerguntas(estadoDoChecklist);

  // Paginacao da consultoria. `indice === total` e o resumo.
  const total = perguntas?.length ?? 0;
  const paginado = tipo === "CONSULTORIA" && total > 0;
  // A tela abre na primeira obrigatoria sem resposta: a nao obrigatoria (0099)
  // em branco nao e pendencia.
  const primeiraSemResposta = perguntas
    ? perguntas.findIndex((pergunta) => pergunta.obrigatoria !== false && !respostas[pergunta.id])
    : -1;
  const indice = !paginado
    ? 0
    : posicao !== null && posicao.modeloId === modeloEfetivo
      ? Math.min(posicao.indice, total)
      : primeiraSemResposta === -1
        ? total
        : primeiraSemResposta;
  const perguntaAtual = paginado && indice < total ? (perguntas ?? [])[indice] : null;
  // Fotos (so da corretiva), assinatura e "Finalizar": na corretiva sempre; na
  // consultoria, so no resumo. Escolhendo o modelo ou carregando, nada disso.
  const noFechamento = perguntaAtual === null && !escolhaDeModeloPendente && !carregandoPerguntas;

  /** Leva a uma pergunta (ou ao resumo, com `total`) e volta a tela ao topo. */
  const irPara = useCallback(
    (destino: number) => {
      if (modeloEfetivo === null) return;
      setPosicao({ modeloId: modeloEfetivo, indice: destino });
      setErro(null);
      setDestaque(null);
      rolagem.current?.scrollTo({ y: 0, animated: false });
    },
    [modeloEfetivo],
  );

  const avancar = useCallback(() => {
    if (perguntaAtual === null) return;
    // Pergunta nao obrigatoria (0099) pode passar em branco, como no antigo.
    const emBrancoPermitido = perguntaAtual.obrigatoria === false && !respostas[perguntaAtual.id];
    if (emBrancoPermitido) {
      irPara(indice + 1);
      return;
    }
    if (!respostas[perguntaAtual.id]) {
      setErro("Responda esta pergunta para continuar.");
      setDestaque("perguntas");
      // As opcoes ficam no topo do cartao: quem rolou ate a foto ou a
      // observacao tocava em "Proximo" e o destaque acontecia fora da vista.
      rolagem.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    // Modelo com foto obrigatoria (0091): a pergunta so libera o "Proximo"
    // depois de ter ao menos uma foto, e o aviso aparece aqui, nao so no fim.
    if (fotoObrigatoriaPorPergunta && (fotosDePergunta[perguntaAtual.id]?.length ?? 0) === 0) {
      setErro("Anexe ao menos uma foto nesta pergunta para continuar.");
      setDestaque(null);
      return;
    }
    irPara(indice + 1);
  }, [fotoObrigatoriaPorPergunta, fotosDePergunta, indice, irPara, perguntaAtual, respostas]);

  const grupos = useMemo(() => gruposDasPerguntas(perguntas ?? []), [perguntas]);

  const rolarAte = useCallback((pendencia: Pendencia) => {
    // Pergunta sem resposta nao se alcanca rolando: cada uma tem a sua tela.
    if (pendencia.alvo === "perguntas") {
      const destino = (perguntas ?? []).findIndex((pergunta) => pergunta.id === pendencia.perguntaId);
      if (destino !== -1) {
        if (modeloEfetivo !== null) setPosicao({ modeloId: modeloEfetivo, indice: destino });
        rolagem.current?.scrollTo({ y: 0, animated: false });
      }
      return;
    }

    const secao = posicaoDaSecao.current[pendencia.alvo];
    if (secao === undefined) return;

    rolagem.current?.scrollTo({
      // Um respiro acima do item: colado na borda de cima, o cartao parece
      // cortado e o inspetor nao ve de onde a tela veio.
      y: Math.max(0, secao - espaco.confortavel),
      animated: true,
    });

    // O motivo e digitado: alem de mostrar o campo, ja deixa o teclado pronto.
    if (pendencia.alvo === "motivo") campoDoMotivo.current?.focus();
  }, [modeloEfetivo, perguntas]);

  /** Fecha a janela do "Desfazer" e apaga o arquivo de vez. */
  const confirmarRemocao = useCallback(() => {
    const pendente = remocaoPendente.current;
    if (!pendente) return;

    clearTimeout(pendente.espera);
    remocaoPendente.current = null;
    setTemRemocaoPendente(false);
    esquecerFoto(chave, pendente.uri);
  }, [chave]);

  const removerFoto = useCallback(
    (uri: string, dono: DonoDaFoto) => {
      const lista = dono === null ? fotos : (fotosDePergunta[dono] ?? []);
      const indice = lista.indexOf(uri);
      if (indice === -1) return;

      // Um desfazer por vez: a remocao anterior, se ainda estava na janela,
      // passa a valer agora.
      confirmarRemocao();

      setFotoAberta(null);
      if (dono === null) {
        setFotos((atuais) => atuais.filter((foto) => foto !== uri));
      } else {
        setFotosDePergunta((atuais) =>
          comFotos(atuais, dono, (atuais[dono] ?? []).filter((foto) => foto !== uri)),
        );
      }
      remocaoPendente.current = {
        uri,
        dono,
        indice,
        espera: setTimeout(confirmarRemocao, DURACAO_DO_DESFAZER),
      };
      setTemRemocaoPendente(true);
    },
    [confirmarRemocao, fotos, fotosDePergunta],
  );

  const desfazerRemocao = useCallback(() => {
    const pendente = remocaoPendente.current;
    if (!pendente) return;

    const { dono } = pendente;
    const lista = dono === null ? fotos : (fotosDePergunta[dono] ?? []);
    const teto = dono === null ? MAXIMO_DE_FOTOS : MAXIMO_DE_FOTOS_POR_PERGUNTA;

    // Outra foto ocupou a vaga dentro da janela: nao ha onde devolver esta, e
    // passar do teto quebraria o `esquemaDeChecklistDeVisita` so no envio.
    if (lista.length >= teto) {
      confirmarRemocao();
      return;
    }

    clearTimeout(pendente.espera);
    remocaoPendente.current = null;
    setTemRemocaoPendente(false);

    const restaurar = (atuais: string[]) => {
      const restauradas = [...atuais];
      restauradas.splice(Math.min(pendente.indice, restauradas.length), 0, pendente.uri);
      return restauradas;
    };

    if (dono === null) setFotos(restaurar);
    else setFotosDePergunta((atuais) => comFotos(atuais, dono, restaurar(atuais[dono] ?? [])));
  }, [confirmarRemocao, fotos, fotosDePergunta]);

  // Saindo da tela dentro da janela, a remocao vale: o inspetor tocou em
  // remover e nao desfez.
  useEffect(() => confirmarRemocao, [confirmarRemocao]);

  /** `dono` nulo: foto do checklist inteiro; um id: foto daquela pergunta. */
  const anexarFoto = useCallback(async (dono: DonoDaFoto) => {
    try {
      // `requestCameraPermissionsAsync` a cada toque, e nao uma vez na
      // abertura: a permissao pode ser revogada pelas configuracoes do sistema
      // com o app aberto, e pedir no momento do uso e o que o inspetor entende
      // -- ele acabou de tocar em "Tirar foto".
      const permissao = await SeletorDeImagem.requestCameraPermissionsAsync();

      if (!permissao.granted) {
        setDestaque(null);
        setErro("Autorize o acesso à câmera para anexar a foto.");
        return;
      }

      const resultado = await SeletorDeImagem.launchCameraAsync({
        mediaTypes: ["images"],
        // A foto e prova de campo, nao material de catalogo: 0.6 corta o
        // arquivo a uma fracao sem perder o que a imagem precisa mostrar, e e
        // a diferenca entre o envio terminar ou nao numa rede fraca.
        quality: 0.6,
      });

      if (resultado.canceled) return;

      // Reduz (ver `reduzirFoto`) e copia para fora do cache antes de entrar
      // na tela -- ver `guardarFoto`. Nessa ordem: o rascunho guarda a versao
      // que vai ser enviada, e nao a de 12 MP.
      const guardadas = await Promise.all(
        resultado.assets.map(async (a) => {
          const reduzida = await reduzirFoto(a.uri);
          const guardada = await guardarFoto(chave, reduzida);
          // Reduzida virou outro arquivo: o original de 12 MP fica sobrando no cache.
          if (reduzida !== a.uri) apagarDoCache(a.uri);
          return guardada;
        }),
      );

      setErro(null);
      if (dono === null) {
        setFotos((atuais) => [...atuais, ...guardadas].slice(0, MAXIMO_DE_FOTOS));
      } else {
        setFotosDePergunta((atuais) =>
          comFotos(atuais, dono, [...(atuais[dono] ?? []), ...guardadas].slice(0, MAXIMO_DE_FOTOS_POR_PERGUNTA)),
        );
      }
    } catch {
      // As duas chamadas acima REJEITAM de verdade -- camera indisponivel,
      // outro seletor ja aberto. A funcao e descartada com `void` no botao,
      // entao sem este ramo a rejeicao sumia sem deixar rastro: o inspetor
      // tocava em "Tirar foto" e a tela nao reagia nem explicava, que e o
      // formato de falha mais caro para quem esta em campo.
      setDestaque(null);
      setErro("Não foi possível abrir a câmera. Tente de novo.");
    }
  }, [chave]);

  const enviar = useCallback(async () => {
    if (envioEmVoo.current) return;

    envioEmVoo.current = true;

    try {
      setErro(null);
      setDestaque(null);

      // Checagens locais antes de gastar rede: subir cinco fotos para depois
      // descobrir que falta a assinatura e o pior desfecho possivel aqui. A
      // primeira pendencia e a de cima na tela -- e para la que a rolagem vai.
      const [pendencia] = pendencias;

      if (pendencia) {
        setErro(pendencia.mensagem);
        setDestaque(pendencia.alvo);
        rolarAte(pendencia);
        return;
      }

      const lista = perguntas ?? [];
      setEnviando(true);

      // Depois das checagens locais e antes da primeira foto: o caminho da
      // midia no Storage leva o id da visita. Guardado na ref, um segundo
      // "Finalizar" depois de falha no envio reusa a mesma visita.
      if (visitaCriada.current === null) {
        if (!site || !funcionarioId) {
          setErro("Não foi possível registrar a visita. Tente de novo.");
          return;
        }
        const criada = await criarVisitaPeloSite(site, funcionarioId, numeroColeta);
        if (!criada.ok) {
          setErro(criada.erro);
          return;
        }
        visitaCriada.current = criada.visitaId;
      }

      const resultado = await enviarChecklist({
        visitaId: visitaCriada.current,
        tipo,
        motivo: tipo === "CORRETIVA" ? motivo : undefined,
        modeloId: tipo === "CONSULTORIA" ? (modeloEfetivo ?? undefined) : undefined,
        fotosDePergunta: tipo === "CONSULTORIA" ? fotosDasPerguntas : undefined,
        respostas:
          tipo === "CONSULTORIA"
            ? lista
                // A nao obrigatoria deixada em branco (0099) nao vai: o banco so
                // guarda resposta dada.
                .filter((pergunta) => respostas[pergunta.id])
                .map((pergunta) => ({
                perguntaId: pergunta.id,
                resposta: respostas[pergunta.id],
                observacao: observacoes[pergunta.id]?.trim() || null,
              }))
            : undefined,
        fotos,
        assinaturas: assinaturasValidas,
        assinaturasExigidas,
      }, midiaJaEnviada.current);

      if (!resultado.ok) {
        setErro(resultado.erro);
        return;
      }

      const visitaEnviada = visitaCriada.current;

      // O checklist ja esta no banco: o rascunho perdeu o motivo de existir.
      // Falhar aqui nao desfaz o envio, entao so registra e segue.
      envioConcluido.current = true;
      gravacaoPendente.current = null;
      toqueDeSucesso();
      await descartarRascunho(chave).catch((falha) => {
        capturarErro(falha, { onde: "descartarRascunho", visita: String(chave) });
      });

      // "Baixar PDF" logo depois do envio (18/11/2026): o inspetor costuma
      // mostrar o PDF ao cliente ali mesmo. O PDF e montado no portal, entao
      // so oferece quando o envio devolveu o numero do checklist.
      if ("checklistId" in resultado) {
        const checklistId = resultado.checklistId;
        Alert.alert(
          "Checklist enviado",
          "Quer abrir o PDF desta inspeção para mostrar ao cliente?",
          [
            { text: "Agora não", style: "cancel", onPress: () => aoConcluir(visitaEnviada) },
            {
              text: "Baixar PDF",
              onPress: () => {
                void abrirPdfDoChecklist(checklistId)
                  .then((falha) => {
                    if (falha) Alert.alert("PDF", `${falha} O PDF também fica em Checklists respondidos.`);
                  })
                  .finally(() => aoConcluir(visitaEnviada));
              },
            },
          ],
          { cancelable: false },
        );
      } else {
        aoConcluir(visitaEnviada);
      }
    } catch {
      // `enviarChecklist` nao rejeita, mas a captura da assinatura e o resto
      // deste bloco sao chamados com `void` pelo botao: uma rejeicao aqui
      // sumiria calada e o inspetor ficaria sem resposta nenhuma na tela.
      setErro("Não foi possível enviar o checklist.");
    } finally {
      // No `finally`, e nao so depois do envio: qualquer saida deste bloco
      // precisa soltar o botao, ou ele fica em "enviando" para sempre.
      setEnviando(false);
      envioEmVoo.current = false;
    }
  }, [aoConcluir, assinaturasValidas, assinaturasExigidas, chave, fotos, fotosDasPerguntas, funcionarioId, modeloEfetivo, motivo, numeroColeta, observacoes, pendencias, perguntas, respostas, rolarAte, site, tipo]);

  // Chamada de dentro de uma arrow no `onLayout`, e nao devolvendo o handler
  // pronto: uma fabrica chamada no render "passa a ref" durante o render, que
  // e o que o `react-hooks/refs` do React Compiler recusa.
  const medirSecao = useCallback((secao: Secao, evento: LayoutChangeEvent) => {
    posicaoDaSecao.current[secao] = evento.nativeEvent.layout.y;
  }, []);

  /** Pintar o item so enquanto ele continua pendente. */
  const destacar = (alvo: Pendencia["alvo"]) =>
    destaque === alvo && pendencias.some((pendencia) => pendencia.alvo === alvo);

  // Erro de pendencia some quando a pendencia e resolvida, e o rodape volta a
  // mostrar o resumo. Erro sem alvo (rede, camera) fica ate a proxima acao.
  const erroVisivel =
    erro && (destaque === null || pendencias.some((pendencia) => pendencia.alvo === destaque))
      ? erro
      : null;

  return (
    <KeyboardAvoidingView
      style={estilos.raiz}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        ref={rolagem}
        style={estilos.rolagem}
        contentContainerStyle={estilos.conteudo}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <Text style={estilos.titulo}>{tituloDaColeta(visitaId)}</Text>
        <Text style={estilos.subtitulo}>{ROTULO_DO_TIPO[tipo]}</Text>

        {tipo === "CORRETIVA" ? (
          <View style={estilos.secao} onLayout={(evento) => medirSecao("motivo", evento)}>
            <Campo
              ref={campoDoMotivo}
              rotulo="Motivo da visita"
              valor={motivo}
              aoMudar={setMotivo}
              erro={destacar("motivo") ? "Informe o motivo da visita." : undefined}
              placeholder="Descreva o que motivou a visita"
              // O mesmo teto que o `esquemaDeChecklistDeVisita` aplica, aqui
              // no campo -- como o `LIMITE_EMAIL` no login, e pela mesma razao,
              // que neste caminho custa mais caro: o `safeParse` do envio roda
              // DEPOIS de a assinatura e todas as fotos ja terem subido
              // (`envio-de-checklist.ts`). Sem o limite na digitacao, um texto
              // colado longo demais so falhava no fim, com a rede de campo ja
              // gasta e os arquivos orfaos no bucket.
              maxLength={LIMITE_MOTIVO}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
          </View>
        ) : null}

        {tipo === "CONSULTORIA" ? (
          <View style={estilos.secao} onLayout={(evento) => medirSecao("perguntas", evento)}>
            {erroDePerguntas ? <Aviso mensagem={erroDePerguntas} /> : null}

            {/* So quando o grupo tem mais de um modelo -- com um, a tela segue
                direto. Fica na tela da primeira pergunta para permitir trocar:
                as respostas ficam guardadas por pergunta, entao voltar ao
                primeiro modelo nao perde o que foi marcado nele. */}
            {modelos !== null && modelos.length > 1 && (escolhaDeModeloPendente || (perguntaAtual !== null && indice === 0)) ? (
              <View style={estilos.escolhaDoModelo}>
                <Text style={[estilos.rotulo, escolhaDeModeloPendente && destacar("perguntas") && estilos.rotuloPendente]}>
                  Qual checklist?
                </Text>
                <View accessibilityRole="radiogroup" accessibilityLabel="Qual checklist?" style={estilos.modelos}>
                  {modelos.map((modelo) => {
                    const escolhido = modelo.id === modeloEfetivo;

                    return (
                      <Pressable
                        key={modelo.id}
                        onPress={() => setModeloEscolhido(modelo.id)}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: escolhido }}
                        style={({ pressed }) => [
                          estilos.resposta,
                          estilos.modelo,
                          escolhido && ESTILO_DA_ESCOLHA.SIM.opcao,
                          pressed && estilos.opcaoPressionada,
                        ]}
                      >
                        <Text style={[estilos.respostaTexto, escolhido && ESTILO_DA_ESCOLHA.SIM.texto]}>
                          {modelo.nome}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {/* "Grupo de perguntas", como no app de referencia: pular para um
                grupo. So aparece se o checklist tem grupo. ("Exibir apenas
                questoes em branco" foi tirado a pedido do dono, 04/11.) */}
            {perguntaAtual && !carregandoPerguntas && grupos.length > 0 ? (
              <View style={estilos.escolhaDoModelo}>
                {grupos.length > 0 ? (
                  <>
                    <Text style={estilos.rotulo}>Grupo de perguntas</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={estilos.grupos}>
                      {grupos.map((grupo) => {
                        const atual = perguntaAtual.grupo?.trim() === grupo.nome;
                        return (
                          <Pressable
                            key={grupo.nome}
                            onPress={() => irPara(grupo.primeiro)}
                            accessibilityRole="button"
                            accessibilityState={{ selected: atual }}
                            accessibilityLabel={`Ir para o grupo ${grupo.nome}, ${grupo.quantidade} perguntas`}
                            style={({ pressed }) => [
                              estilos.resposta,
                              estilos.modelo,
                              atual && ESTILO_DA_ESCOLHA.SIM.opcao,
                              pressed && estilos.opcaoPressionada,
                            ]}
                          >
                            <Text style={[estilos.respostaTexto, atual && ESTILO_DA_ESCOLHA.SIM.texto]}>{grupo.nome}</Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  </>
                ) : null}
              </View>
            ) : null}

            {carregandoPerguntas ? (
              <EsqueletoDaLista />
            ) : perguntaAtual ? (
              <Cartao
                key={perguntaAtual.id}
                estilo={[
                  estilos.pergunta,
                  destacar("perguntas") && !respostas[perguntaAtual.id] && estilos.perguntaPendente,
                ]}
              >
                {perguntaAtual.grupo ? <Text style={estilos.rotulo}>{perguntaAtual.grupo}</Text> : null}
                {/* A posicao na tela, e nao a `ordem` do cadastro (18/11/2026): com a
                    ordem aleatoria ou uma condicional escondida (0108), o numero
                    do cadastro saia fora de sequencia ("7.", "2.", "11."). */}
                <Text style={estilos.perguntaTexto}>
                  {indice + 1}. {perguntaAtual.texto}
                </Text>
                {perguntaAtual.obrigatoria === false ? (
                  <Text style={estilos.rotulo}>Opcional: pode passar sem responder.</Text>
                ) : null}

                {/* Uma opcao por linha, como na referencia: com a pergunta
                    sozinha na tela ha espaco, e o alvo de toque fica do tamanho
                    da largura -- mais facil de acertar em pe e de luva. */}
                <View
                  style={estilos.respostasEmColuna}
                  accessibilityRole="radiogroup"
                  accessibilityLabel={perguntaAtual.texto}
                >
                  {ordenarRespostas(
                    respostasDoTipo(perguntaAtual.tipoResposta),
                    ordemRespostasAleatoria,
                    sementeDaOrdem,
                    perguntaAtual.id,
                  ).map((valor) => {
                    const escolhida = respostas[perguntaAtual.id] === valor;
                    // Sim/Nao nao e conformidade: "Sim" em "Duvidas com o
                    // RH?" nao e acerto nem falha, entao os dois ficam na
                    // cor neutra, e nao no verde/vermelho de Conforme.
                    const estilo = perguntaAtual.tipoResposta === "SN" ? ESTILO_DA_ESCOLHA.NA : ESTILO_DA_ESCOLHA[valor];

                    return (
                      <OpcaoDeResposta key={`${perguntaAtual.id}-${valor}`} escolhida={escolhida}>
                        <Pressable
                          onPress={() => {
                            if (!escolhida) toqueDeEscolha();
                            setRespostas((atuais) => ({ ...atuais, [perguntaAtual.id]: valor }));
                            // O aviso do "Proximo" e desta pergunta: respondida,
                            // ele sai -- as outras sem resposta nao o mantem.
                            setErro(null);
                            setDestaque(null);
                            // Fixa a posicao no primeiro toque: sem isto, a tela
                            // seguiria a "primeira sem resposta" e pularia para a
                            // proxima sozinha, antes do "Proximo".
                            if (modeloEfetivo !== null) {
                              setPosicao((atual) =>
                                atual !== null && atual.modeloId === modeloEfetivo
                                  ? atual
                                  : { modeloId: modeloEfetivo, indice },
                              );
                            }
                          }}
                          accessibilityRole="radio"
                          accessibilityState={{ selected: escolhida }}
                          style={({ pressed }) => [
                            estilos.resposta,
                            estilos.respostaEmLinha,
                            escolhida && estilo.opcao,
                            pressed && estilos.opcaoPressionada,
                          ]}
                        >
                          <Text style={[estilos.respostaTexto, escolhida && estilo.texto]}>
                            {rotuloDaResposta(perguntaAtual.tipoResposta, valor)}
                          </Text>
                        </Pressable>
                      </OpcaoDeResposta>
                    );
                  })}
                </View>

                <FotosDaPergunta
                  fotos={fotosDePergunta[perguntaAtual.id] ?? []}
                  aoAbrir={(uri) => setFotoAberta({ uri, dono: perguntaAtual.id })}
                  aoRemover={(uri) => removerFoto(uri, perguntaAtual.id)}
                  aoTirar={() => {
                    void anexarFoto(perguntaAtual.id);
                  }}
                />

                <Campo
                  rotulo="Observação"
                  valor={observacoes[perguntaAtual.id] ?? ""}
                  aoMudar={(valor) => setObservacoes((atuais) => comObservacao(atuais, perguntaAtual.id, valor))}
                  placeholder="Adicione observação"
                  maxLength={LIMITE_OBSERVACAO}
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                />
              </Cartao>
            ) : paginado ? (
              // O resumo: cada pergunta com a resposta dada. Tocar volta a ela.
              <View style={estilos.resumoDasRespostas}>
                <Text style={estilos.rotulo}>Resumo</Text>
                {(perguntas ?? []).map((pergunta, posicaoNaLista) => {
                  const resposta = respostas[pergunta.id];
                  const quantasFotos = fotosDePergunta[pergunta.id]?.length ?? 0;
                  const extras = [
                    quantasFotos > 0 ? (quantasFotos === 1 ? "1 foto" : `${quantasFotos} fotos`) : null,
                    observacoes[pergunta.id] ? "com observação" : null,
                  ].filter(Boolean);

                  return (
                    <Pressable
                      key={pergunta.id}
                      onPress={() => irPara(posicaoNaLista)}
                      accessibilityRole="button"
                      accessibilityLabel={`Rever a pergunta ${posicaoNaLista + 1}`}
                      style={({ pressed }) => [estilos.linhaDoResumo, pressed && estilos.opcaoPressionada]}
                    >
                      <Text style={estilos.linhaDoResumoTexto}>
                        {posicaoNaLista + 1}. {pergunta.texto}
                      </Text>
                      <Text
                        style={[
                          estilos.linhaDoResumoResposta,
                          ((!resposta && pergunta.obrigatoria !== false) ||
                            (resposta === "NAO" && pergunta.tipoResposta !== "SN")) &&
                            estilos.rotuloPendente,
                        ]}
                      >
                        {resposta
                          ? rotuloDaResposta(pergunta.tipoResposta, resposta)
                          : pergunta.obrigatoria === false
                            ? "Sem resposta (opcional)"
                            : "Sem resposta"}
                        {extras.length > 0 ? ` · ${extras.join(" · ")}` : ""}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>
        ) : null}

        {noFechamento ? (
          <>
            {/* Consultoria sem fotos gerais (03/11/2026): so foto por pergunta,
                como no sistema de referencia. O rascunho de antes da mudanca que
                ja tinha foto geral continua mostrando-a, para nao sumir com ela. */}
            {tipo !== "CONSULTORIA" || fotos.length > 0 ? (
              <View style={estilos.secao} onLayout={(evento) => medirSecao("fotos", evento)}>
                <View style={estilos.cabecalhoDaSecao}>
                  <Text style={[estilos.rotulo, destacar("fotos") && estilos.rotuloPendente]}>
                    {/* Na consultoria, "gerais": ha tambem a foto de cada pergunta. */}
                    {/* So a quantidade tirada, sem o teto: o limite existe (regras.ts) mas a pessoa
                        nao precisa ve-lo (pedido do dono, 21/10/2026). */}
                    {tipo === "CONSULTORIA" ? "Fotos gerais" : "Fotos"}{fotos.length > 0 ? ` (${fotos.length})` : ""}
                  </Text>
                </View>

                {fotos.length > 0 ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={estilos.tiras}>
                    {fotos.map((uri, indice) => (
                      // Miniatura e "remover" sao irmaos, e nao um dentro do outro:
                      // um Pressable acessivel engole os filhos para o leitor de
                      // tela, e o "remover" deixaria de ser alcancavel.
                      <View key={uri} style={estilos.tira}>
                        <Pressable
                          onPress={() => setFotoAberta({ uri, dono: null })}
                          accessibilityRole="imagebutton"
                          accessibilityLabel={`Ver foto ${indice + 1} de ${fotos.length}`}
                        >
                          <Image source={{ uri }} alt="Foto anexada à visita" style={estilos.miniatura} />
                        </Pressable>
                        <Pressable
                          onPress={() => removerFoto(uri, null)}
                          // O circulo tem 22 de desenho; o alvo de toque vai a 44
                          // pelo `hitSlop`, sem crescer por cima da foto.
                          hitSlop={FOLGA_DO_REMOVER}
                          accessibilityRole="button"
                          accessibilityLabel={`Remover foto ${indice + 1}`}
                          style={estilos.remover}
                        >
                          <Text style={estilos.removerTexto}>✕</Text>
                        </Pressable>
                      </View>
                    ))}
                  </ScrollView>
                ) : null}

                {tipo !== "CONSULTORIA" ? (
                  <Botao
                    titulo="Tirar foto"
                    variante="secundaria"
                    tamanho="medio"
                    larguraTotal
                    desabilitado={fotos.length >= MAXIMO_DE_FOTOS}
                    aoPressionar={() => {
                      void anexarFoto(null);
                    }}
                  />
                ) : null}
              </View>
            ) : null}

            <View style={estilos.secao} onLayout={(evento) => medirSecao("assinatura", evento)}>
              <SecaoDeAssinaturas
                assinaturas={assinaturasValidas}
                exigidas={assinaturasExigidas}
                aoMudar={setAssinaturas}
                destacada={destacar("assinatura")}
              />
            </View>
          </>
        ) : null}
      </ScrollView>

      {/* Rodape fixo: o "Finalizar" fica sempre na zona do polegar, e o que
          falta fica escrito ao lado dele -- antes, numa consultoria de dez
          perguntas, o inspetor so descobria a pendencia rolando ate o fim. */}
      <View style={[estilos.rodape, { paddingBottom: espaco.interno + bordas.bottom }]}>
        {/* Miolo na coluna de leitura: a barra vai de borda a borda, mas
            botao e resumo ficam alinhados com o formulario em cima. */}
        <View style={estilos.rodapeMiolo}>
          {perguntaAtual ? (
            // "Progresso do checklist X de N", como na referencia: a posicao na
            // lista, e nao quantas foram respondidas -- isso o resumo mostra.
            <View style={estilos.progresso}>
              <View
                style={estilos.trilho}
                accessibilityRole="progressbar"
                accessibilityLabel="Progresso do checklist"
                accessibilityValue={{ min: 0, max: total, now: indice + 1 }}
              >
                <View style={[estilos.preenchimento, { width: `${((indice + 1) / total) * 100}%` }]} />
              </View>
              <Text style={estilos.contagem}>
                Progresso do checklist {indice + 1} de {total}
              </Text>
            </View>
          ) : progresso ? (
            <View style={estilos.progresso}>
              <View
                style={estilos.trilho}
                accessibilityRole="progressbar"
                accessibilityLabel="Perguntas respondidas"
                accessibilityValue={{ min: 0, max: progresso.total, now: progresso.respondidas }}
              >
                <View
                  style={[
                    estilos.preenchimento,
                    { width: `${(progresso.respondidas / progresso.total) * 100}%` },
                  ]}
                />
              </View>
              <Text style={estilos.contagem}>
                {progresso.respondidas}/{progresso.total}
              </Text>
            </View>
          ) : null}

          {/* O "Desfazer" mora aqui, no lugar da linha de resumo e com a mesma
              altura, e nao na secao de fotos: la, quando a janela fechava, o
              "Tirar foto" subia para onde ele estava e o toque atrasado abria a
              camera. Aqui, sumir nao move nada -- o toque atrasado cai no texto
              do resumo, que nao faz nada. */}
          {temRemocaoPendente ? (
            <View style={estilos.desfazer} accessibilityLiveRegion="polite">
              <Text style={estilos.resumo}>Foto removida.</Text>
              <Pressable
                onPress={desfazerRemocao}
                hitSlop={espaco.entreItens}
                accessibilityRole="button"
                accessibilityLabel="Desfazer remoção da foto"
              >
                <Text style={estilos.desfazerAcao}>Desfazer</Text>
              </Pressable>
            </View>
          ) : erroVisivel ? (
            <Aviso mensagem={erroVisivel} />
          ) : perguntaAtual ? null : (
            <Text
              style={[estilos.resumo, pendencias.length === 0 && estilos.resumoPronto]}
              accessibilityLiveRegion="polite"
            >
              {escolhaDeModeloPendente ? "Escolha o checklist acima para começar." : textoDoResumo(pendencias)}
            </Text>
          )}

          {perguntaAtual ? (
            <View style={estilos.navegacao}>
              <View style={estilos.botaoDaNavegacao}>
                <Botao
                  titulo="Anterior"
                  variante="secundaria"
                  larguraTotal
                  desabilitado={indice === 0}
                  aoPressionar={() => irPara(indice - 1)}
                />
              </View>
              <View style={estilos.botaoDaNavegacao}>
                <Botao
                  titulo={indice === total - 1 ? "Ver resumo" : "Próximo"}
                  larguraTotal
                  aoPressionar={avancar}
                />
              </View>
            </View>
          ) : escolhaDeModeloPendente ? null : (
            <View style={estilos.navegacao}>
              {paginado ? (
                <View style={estilos.botaoDaNavegacao}>
                  <Botao
                    titulo="Anterior"
                    variante="secundaria"
                    larguraTotal
                    aoPressionar={() => irPara(total - 1)}
                  />
                </View>
              ) : null}
              <View style={estilos.botaoDaNavegacao}>
                <Botao
                  // "Enviar checklist", e nao "Finalizar visita" (22/11/2026):
                  // desde a 0114 a inspecao segue aberta depois do envio, e
                  // quem a encerra e o "Finalizar inspecao" da tela anterior.
                  titulo="Enviar checklist"
                  larguraTotal
                  carregando={enviando}
                  // Nao desabilitado por campo faltando, de proposito: um botao
                  // inerte nao diz *o que* falta. Ele envia e a validacao acima
                  // aponta a pendencia -- que e o comportamento do formulario de
                  // login do painel.
                  aoPressionar={() => {
                    void enviar();
                  }}
                />
              </View>
            </View>
          )}
        </View>
      </View>

      <Modal
        visible={fotoAberta !== null}
        animationType="fade"
        onRequestClose={() => setFotoAberta(null)}
        statusBarTranslucent
      >
        <View
          style={[
            estilos.visualizacao,
            { paddingTop: bordas.top + espaco.interno, paddingBottom: bordas.bottom + espaco.interno },
          ]}
        >
          {fotoAberta ? (
            <Image
              source={{ uri: fotoAberta.uri }}
              alt="Foto anexada à visita, em tela cheia"
              style={estilos.fotoInteira}
              resizeMode="contain"
            />
          ) : null}
          <View style={estilos.acoesDaFoto}>
            <Botao
              titulo="Fechar"
              variante="secundaria"
              aoPressionar={() => setFotoAberta(null)}
              estilo={estilos.acaoDaFoto}
            />
            <Botao
              titulo="Remover"
              variante="perigo"
              aoPressionar={() => {
                if (fotoAberta) removerFoto(fotoAberta.uri, fotoAberta.dono);
              }}
              estilo={estilos.acaoDaFoto}
            />
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

/**
 * Moldura de uma opcao de resposta que "assenta" quando vira a escolhida
 * (31/10/2026): encolhe a 96% e volta com mola, junto com a troca de cor. A cor
 * sozinha mudava num quadro so, e de luva, no sol, o toque nao parecia ter
 * pego. `Animated` do proprio React Native, sem biblioteca nova: e uma escala
 * so, e o driver nativo a anima fora da thread do JavaScript.
 */
function OpcaoDeResposta({ escolhida, children }: { escolhida: boolean; children: React.ReactNode }) {
  // Inicializador preguicoso, como em `componentes/entrada.ts`: ler
  // `useRef(...).current` durante a renderizacao e o que `react-hooks/refs` recusa.
  const [escala] = useState(() => new Animated.Value(1));
  // So a troca feita agora anima: voltar a uma pergunta ja respondida monta a
  // opcao ja escolhida, e ela nao deve pular sozinha.
  const anterior = useRef(escolhida);

  useEffect(() => {
    const acabouDeSerEscolhida = escolhida && !anterior.current;
    anterior.current = escolhida;
    if (!acabouDeSerEscolhida) return;
    escala.setValue(0.96);
    Animated.spring(escala, { toValue: 1, friction: 5, tension: 160, useNativeDriver: true }).start();
  }, [escolhida, escala]);

  return <Animated.View style={{ transform: [{ scale: escala }] }}>{children}</Animated.View>;
}

/**
 * Fotos de uma pergunta, dentro do cartao dela (0061): miniaturas e um botao
 * pequeno de camera. Pequeno de proposito -- o cartao e da resposta, e a foto
 * e opcional; um CTA do tamanho do "Tirar foto" geral disputaria a atencao
 * com os botoes de resposta, que sao obrigatorios.
 */
function FotosDaPergunta({
  fotos,
  aoAbrir,
  aoRemover,
  aoTirar,
}: {
  fotos: string[];
  aoAbrir: (uri: string) => void;
  aoRemover: (uri: string) => void;
  aoTirar: () => void;
}) {
  const cheia = fotos.length >= MAXIMO_DE_FOTOS_POR_PERGUNTA;

  return (
    <View style={estilos.fotosDaPergunta}>
      {fotos.map((uri, indice) => (
        // Irmaos, e nao um dentro do outro -- mesma razao das fotos gerais.
        <View key={uri}>
          <Pressable
            onPress={() => aoAbrir(uri)}
            accessibilityRole="imagebutton"
            accessibilityLabel={`Ver foto ${indice + 1} da pergunta`}
          >
            <Image source={{ uri }} alt="Foto da pergunta" style={estilos.miniaturaDaPergunta} />
          </Pressable>
          <Pressable
            onPress={() => aoRemover(uri)}
            hitSlop={FOLGA_DO_REMOVER}
            accessibilityRole="button"
            accessibilityLabel={`Remover foto ${indice + 1} da pergunta`}
            style={estilos.remover}
          >
            <Text style={estilos.removerTexto}>✕</Text>
          </Pressable>
        </View>
      ))}

      {cheia ? null : (
        <Pressable
          onPress={aoTirar}
          accessibilityRole="button"
          accessibilityLabel="Tirar foto desta pergunta"
          style={({ pressed }) => [estilos.tirarFotoDaPergunta, pressed && estilos.opcaoPressionada]}
        >
          <Text style={estilos.tirarFotoDaPerguntaTexto}>
            {fotos.length === 0 ? "+ Foto" : `+ Foto (${fotos.length})`}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

/** Troca a observacao de uma pergunta no mapa; vazia sai, como as fotos. */
function comObservacao(mapa: Record<number, string>, perguntaId: number, texto: string): Record<number, string> {
  const novo = { ...mapa };
  if (texto === "") delete novo[perguntaId];
  else novo[perguntaId] = texto;
  return novo;
}

/**
 * Troca a lista de uma pergunta no mapa. Lista vazia sai do mapa: pergunta
 * sem foto e pergunta ausente, e o rascunho nao guarda chave que nao diz nada.
 */
function comFotos(mapa: Record<number, string[]>, perguntaId: number, lista: string[]): Record<number, string[]> {
  const novo = { ...mapa };
  if (lista.length === 0) delete novo[perguntaId];
  else novo[perguntaId] = lista;
  return novo;
}

const estilos = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: cores.fundo },
  rolagem: { flex: 1 },
  conteudo: { ...colunaDeLeitura, padding: espaco.interno, paddingBottom: espaco.secao },
  titulo: texto(tipografia.titulo, { cor: cores.texto }),
  subtitulo: {
    ...texto(tipografia.apoio, { cor: cores.textoFraco }),
    marginTop: espaco.rotulo,
    marginBottom: espaco.confortavel,
  },
  // Cor da escolha em `ESTILO_DA_ESCOLHA`, no fim do arquivo.
  opcaoPressionada: { opacity: 0.7 },

  secao: { marginTop: espaco.entreCampos, gap: espaco.entreItens },
  cabecalhoDaSecao: { flexDirection: "row", justifyContent: "space-between" },
  rotulo: texto(tipografia.rotulo, { cor: cores.textoFraco, caixaAlta: true }),
  rotuloPendente: { color: cores.erroTextoDeCampo },

  // `marginBottom` no cartao, e nao `gap` na secao: o cartao agora vive dentro
  // de uma View que mede a posicao dele para a rolagem.
  pergunta: { gap: espaco.entreItens, marginBottom: espaco.entreItens },
  // A mesma borda de campo com erro (`Campo.entradaComErro`).
  perguntaPendente: { borderColor: cores.erroBorda },
  perguntaTexto: texto(tipografia.apoio, { cor: cores.texto }),
  respostas: { flexDirection: "row", gap: espaco.minimo, marginTop: espaco.entreItens },
  // O controle mais tocado da tela: altura do CTA (`alturaDeControle.padrao`,
  // 52) e texto de botao denso. Antes era ~34 de altura com texto de 12 --
  // abaixo do minimo de toque do Android (48), em uso com luva e ao sol.
  resposta: {
    flex: 1,
    minHeight: alturaDeControle.padrao,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: espaco.minimo,
    borderWidth: 1,
    borderColor: cores.borda,
    borderRadius: raio.medio,
  },
  respostaTexto: { ...texto(tipografia.botaoDenso, { cor: cores.textoFraco }), textAlign: "center" },
  // Na pergunta sozinha na tela, uma opcao por linha e o texto a esquerda,
  // como na referencia.
  respostasEmColuna: { gap: espaco.minimo, marginTop: espaco.entreItens },
  respostaEmLinha: { flex: 0, alignItems: "flex-start", paddingHorizontal: espaco.interno },

  resumoDasRespostas: { gap: espaco.minimo },
  linhaDoResumo: {
    gap: 2,
    paddingVertical: espaco.entreItens,
    borderBottomWidth: 1,
    borderBottomColor: cores.borda,
  },
  linhaDoResumoTexto: texto(tipografia.apoio, { cor: cores.texto }),
  linhaDoResumoResposta: texto(tipografia.nota, { cor: cores.textoFraco }),

  // Os modelos em coluna, e nao lado a lado como as respostas: sao nomes, de
  // tamanho imprevisivel, e dois lado a lado quebrariam no meio da palavra.
  escolhaDoModelo: { gap: espaco.entreItens, marginBottom: espaco.entreItens },
  modelos: { gap: espaco.minimo },
  modelo: { flex: 0, paddingHorizontal: espaco.interno },
  grupos: { gap: espaco.minimo },

  fotosDaPergunta: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: espaco.minimo },
  // 72, e nao 56: com o "✕" de 28 no canto, a miniatura menor ficava quase
  // toda coberta pelo botao de remover.
  miniaturaDaPergunta: { width: 72, height: 72, borderRadius: raio.medio, backgroundColor: cores.superficie },
  // Altura de toque dos botoes de resposta: discreto (tracejado, texto fraco),
  // porque e opcional, mas facil de acertar de luva.
  tirarFotoDaPergunta: {
    minHeight: alturaDeControle.padrao,
    justifyContent: "center",
    paddingHorizontal: espaco.interno,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: cores.borda,
    borderRadius: raio.medio,
  },
  tirarFotoDaPerguntaTexto: texto(tipografia.botaoDenso, { cor: cores.textoFraco }),

  tiras: { flexGrow: 0 },
  tira: { marginRight: espaco.minimo },
  miniatura: { width: 84, height: 84, borderRadius: raio.medio, backgroundColor: cores.superficie },
  remover: {
    position: "absolute",
    top: 4,
    right: 4,
    width: LADO_DO_REMOVER,
    height: LADO_DO_REMOVER,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: raio.pilula,
    backgroundColor: cores.fundo,
  },
  removerTexto: texto(tipografia.nota, { cor: cores.texto }),

  // Sem borda nem padding: a linha tem de medir o mesmo que o `resumo` que ela
  // substitui (as duas com altura de linha 20), para o rodape nao mudar de
  // tamanho quando ela aparece e some.
  desfazer: { flexDirection: "row", justifyContent: "center", gap: espaco.minimo },
  desfazerAcao: texto(tipografia.botaoDenso, { cor: cores.primaria }),

  rodape: {
    paddingHorizontal: espaco.interno,
    paddingTop: espaco.entreItens,
    borderTopWidth: 1,
    borderTopColor: cores.borda,
    backgroundColor: cores.fundo,
  },
  rodapeMiolo: { ...colunaDeLeitura, gap: espaco.entreItens },
  progresso: { flexDirection: "row", alignItems: "center", gap: espaco.minimo },
  trilho: {
    flex: 1,
    height: 4,
    borderRadius: raio.pilula,
    backgroundColor: cores.borda,
    overflow: "hidden",
  },
  preenchimento: { height: "100%", borderRadius: raio.pilula, backgroundColor: cores.primaria },
  contagem: texto(tipografia.nota, { cor: cores.textoFraco }),
  // Largura fixa na linha e base zero nos botoes: sem isto a linha crescia com
  // o texto ("Ver resumo" e maior que "Anterior") e empurrava o botao da
  // direita para fora da tela.
  navegacao: { flexDirection: "row", gap: espaco.entreItens, width: "100%" },
  botaoDaNavegacao: { flex: 1, flexBasis: 0 },
  resumo: { ...texto(tipografia.apoio, { cor: cores.textoFraco }), textAlign: "center" },
  resumoPronto: { color: cores.primaria },

  visualizacao: {
    flex: 1,
    gap: espaco.interno,
    paddingHorizontal: espaco.interno,
    backgroundColor: cores.fundo,
  },
  fotoInteira: { flex: 1, width: "100%" },
  acoesDaFoto: { flexDirection: "row", gap: espaco.entreItens },
  acaoDaFoto: { flex: 1 },
});

/**
 * Cor da resposta escolhida, a mesma leitura do detalhe do checklist no
 * painel (`corDaResposta`): "Nao conforme" em vermelho, que e o que vira nao
 * conformidade no relatorio; "Conforme" em verde; "Nao se aplica" neutro.
 * Antes as tres ficavam iguais, em verde, e o inspetor so via qual tinha
 * marcado lendo o rotulo.
 *
 * So "Nao conforme" ganha fundo (`erroFundo`, o do `Aviso`): e a unica que o
 * gestor precisa achar batendo o olho. Verde de fundo nao entra -- deixaria o
 * texto claro em 1.5:1 (ver `textoSobrePrimaria`).
 */
const ESTILO_DA_ESCOLHA = {
  SIM: StyleSheet.create({
    opcao: { borderColor: cores.primaria },
    texto: { color: cores.primaria },
  }),
  NAO: StyleSheet.create({
    opcao: { borderColor: cores.erroTextoDeCampo, backgroundColor: cores.erroFundo },
    texto: { color: cores.erroTextoDeCampo },
  }),
  NA: StyleSheet.create({
    opcao: { borderColor: cores.textoFraco },
    texto: { color: cores.texto },
  }),
} satisfies Record<RespostaDoChecklist, { opcao: object; texto: object }>;
