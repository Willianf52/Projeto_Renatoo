import { beforeEach, describe, expect, it, vi } from "vitest";

import { ERRO_AO_ENVIAR_IMAGENS } from "../campo/saida-do-checklist";

/**
 * O caminho critico do app de campo: subir midia e gravar o checklist.
 *
 * Os dubles imitam as duas fronteiras nativas que o modulo toca -- o arquivo
 * (`expo-file-system`) e a rede (`supabase`) -- porque e justamente nelas que
 * mora o que se quer provar: a ORDEM (midia antes das linhas, ver o cabecalho
 * de `envio-de-checklist.ts`) e o que acontece quando uma das duas falha.
 *
 * `environment: node` continua valendo: nada aqui monta componente.
 */
const { estado } = vi.hoisted(() => ({
  estado: {
    /** Caminhos passados ao Storage, na ordem em que subiram. */
    subidos: [] as string[],
    /** Arquivos de cache criados e apagados pela decodificacao da assinatura. */
    criados: [] as string[],
    apagados: [] as string[],
    /** Liga a falha de leitura do arquivo para exercitar o `catch` do modulo. */
    falharLeituraDeArquivo: false,
    /** Resposta do upload; `null` e sucesso. */
    erroDoUpload: null as { message: string } | null,
  },
}));

vi.mock("expo-file-system", () => {
  class File {
    caminho: string;

    constructor(...partes: string[]) {
      this.caminho = partes.join("/");
    }

    create() {
      estado.criados.push(this.caminho);
    }

    write(_conteudo: string) {
      // O duble nao decodifica base64: o que importa para o modulo e que o
      // ida e volta ao disco devolve bytes, nao quais bytes.
    }

    async arrayBuffer(): Promise<ArrayBuffer> {
      if (estado.falharLeituraDeArquivo) {
        throw new Error("arquivo ilegivel");
      }

      return new Uint8Array([1, 2, 3]).buffer;
    }

    delete() {
      estado.apagados.push(this.caminho);
    }
  }

  return { File, Paths: { cache: "cache" } };
});

const { upload, rpc, getSession, checklistExistente } = vi.hoisted(() => ({
  upload: vi.fn(),
  rpc: vi.fn(),
  getSession: vi.fn(),
  /** Resposta da leitura de `checklists_visita` que desempata o 23505. */
  checklistExistente: vi.fn(),
}));

vi.mock("./supabase", () => ({
  supabase: {
    storage: { from: () => ({ upload }) },
    rpc,
    auth: { getSession },
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: checklistExistente }),
      }),
    }),
  },
}));

const {
  enviarChecklist,
  ERRO_FINALIZADA_POR_OUTRA_PESSOA,
  ERRO_FINALIZADA_SEM_CONFIRMAR_AUTOR,
} = await import("./envio-de-checklist");

const EU = "11111111-1111-1111-1111-111111111111";
const OUTRA_PESSOA = "22222222-2222-2222-2222-222222222222";

/** Uma corretiva valida -- o menor envio que o esquema aceita. */
const CORRETIVA = {
  visitaId: 42,
  tipo: "CORRETIVA" as const,
  motivo: "Extintor vencido no corredor B.",
  fotos: ["file:///tmp/foto-1.jpg"],
  assinaturas: [
    { nome: "Willian", png: "iVBORw0KGgo=" },
    { nome: "Gesiel", png: "iVBORw0KGgp=" },
  ],
};

/** Uma consultoria valida: sem motivo, com ao menos uma resposta. */
const CONSULTORIA = {
  visitaId: 7,
  tipo: "CONSULTORIA" as const,
  modeloId: 3,
  respostas: [{ perguntaId: 1, resposta: "SIM" as const, observacao: "" }],
  fotos: ["file:///tmp/foto-1.jpg"],
  assinaturas: [
    { nome: "Willian", png: "iVBORw0KGgo=" },
    { nome: "Gesiel", png: "iVBORw0KGgp=" },
  ],
};

beforeEach(() => {
  estado.subidos = [];
  estado.criados = [];
  estado.apagados = [];
  estado.falharLeituraDeArquivo = false;
  estado.erroDoUpload = null;

  upload.mockReset();
  upload.mockImplementation(async (caminho: string) => {
    estado.subidos.push(caminho);
    return { error: estado.erroDoUpload };
  });

  rpc.mockReset();
  rpc.mockResolvedValue({ data: 99, error: null });

  getSession.mockReset();
  getSession.mockResolvedValue({ data: { session: { user: { id: EU } } } });

  checklistExistente.mockReset();
  checklistExistente.mockResolvedValue({ data: { enviado_por: EU }, error: null });
});

describe("envio bem-sucedido", () => {
  it("devolve o id que o RPC gravou", async () => {
    const resultado = await enviarChecklist(CORRETIVA);

    expect(resultado).toEqual({ ok: true, checklistId: 99 });
  });

  it("sobe a assinatura ANTES de gravar as linhas", async () => {
    // A regra que o cabecalho do modulo documenta: `assinatura_path` e
    // `not null`, entao nao ha linha para apontar para um arquivo que ainda
    // nao existe. Invertida, a ordem deixaria no banco um checklist apontando
    // para um PNG que nunca chegou.
    await enviarChecklist(CORRETIVA);

    expect(upload.mock.invocationCallOrder[0]).toBeLessThan(rpc.mock.invocationCallOrder[0]);
  });

  it("sobe as duas assinaturas como png e a foto como jpeg", async () => {
    await enviarChecklist(CORRETIVA);

    expect(upload.mock.calls[0][2]).toMatchObject({ contentType: "image/png" });
    expect(upload.mock.calls[1][2]).toMatchObject({ contentType: "image/png" });
    expect(upload.mock.calls[2][2]).toMatchObject({ contentType: "image/jpeg" });
  });

  /** O nome de cada pessoa vai junto, na ordem colhida, para o PDF (0090). */
  it("manda as duas assinaturas com o nome e o caminho de cada uma", async () => {
    await enviarChecklist(CORRETIVA);

    const args = rpc.mock.calls[0][1];
    expect(args.p_assinaturas).toEqual([
      { nome: "Willian", storage_path: estado.subidos[0] },
      { nome: "Gesiel", storage_path: estado.subidos[1] },
    ]);
    // O caminho antigo e o da primeira.
    expect(args.p_assinatura_path).toBe(estado.subidos[0]);
  });

  // Duas assinaturas identicas ponto a ponto (desenho por comando no
  // emulador, 22/11/2026) viravam o mesmo arquivo e o banco recusava a
  // segunda. Cada uma tem o seu arquivo.
  it("assinaturas identicas sobem em arquivos separados", async () => {
    await enviarChecklist({
      ...CORRETIVA,
      assinaturas: [
        { nome: "Willian", png: "iVBORw0KGgo=" },
        { nome: "Gesiel", png: "iVBORw0KGgo=" },
      ],
    });

    const [primeira, segunda] = rpc.mock.calls[0][1].p_assinaturas;
    expect(primeira.storage_path).not.toBe(segunda.storage_path);
    expect(estado.subidos.filter((c: string) => c.includes("assinatura"))).toHaveLength(2);
  });

  it("apara o nome antes de mandar", async () => {
    await enviarChecklist({
      ...CORRETIVA,
      assinaturas: [
        { nome: "  Willian   Souza ", png: "iVBORw0KGgo=" },
        { nome: "Gesiel", png: "iVBORw0KGgp=" },
      ],
    });

    expect(rpc.mock.calls[0][1].p_assinaturas[0].nome).toBe("Willian Souza");
  });

  it("com uma assinatura so, recusa sem subir nada", async () => {
    const resultado = await enviarChecklist({ ...CORRETIVA, assinaturas: [CORRETIVA.assinaturas[0]] });

    expect(resultado).toEqual({ ok: false, erro: "Colha as 2 assinaturas." });
    expect(upload).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("modelo que exige uma assinatura so (carros): aceita uma e manda uma", async () => {
    const resultado = await enviarChecklist({
      ...CORRETIVA,
      assinaturas: [CORRETIVA.assinaturas[0]],
      assinaturasExigidas: 1,
    });

    expect(resultado.ok).toBe(true);
    const args = rpc.mock.calls[0][1];
    expect(args.p_assinaturas).toHaveLength(1);
    expect(args.p_assinaturas[0].nome).toBe(CORRETIVA.assinaturas[0].nome.trim());
  });

  it("modelo que exige uma so: duas assinaturas tambem sao recusadas", async () => {
    const resultado = await enviarChecklist({ ...CORRETIVA, assinaturasExigidas: 1 });

    expect(resultado).toEqual({ ok: false, erro: "Colha a assinatura." });
    expect(upload).not.toHaveBeenCalled();
  });

  it("com nome em branco, recusa sem subir nada", async () => {
    const resultado = await enviarChecklist({
      ...CORRETIVA,
      assinaturas: [CORRETIVA.assinaturas[0], { nome: "   ", png: "iVBORw0KGgp=" }],
    });

    expect(resultado).toEqual({ ok: false, erro: "Informe o nome de quem vai assinar." });
    expect(upload).not.toHaveBeenCalled();
  });

  it("nunca sobrescreve: upsert fica desligado em todo upload", async () => {
    // O caminho carrega sufixo aleatorio, entao colidir significa que algo
    // esta errado -- e o upsert esconderia isso.
    await enviarChecklist({ ...CORRETIVA, fotos: ["a.jpg", "b.jpg"] });

    for (const chamada of upload.mock.calls) {
      expect(chamada[2]).toMatchObject({ upsert: false });
    }
  });

  it("guarda cada midia sob a pasta da visita", async () => {
    await enviarChecklist(CORRETIVA);

    for (const caminho of estado.subidos) {
      expect(caminho.startsWith("42/")).toBe(true);
    }
  });

  it("da caminhos diferentes a duas fotos do mesmo envio", async () => {
    // `storage_path` e unique na 0042: dois nomes iguais derrubariam o
    // segundo upload em vez de anexar a segunda foto.
    await enviarChecklist({ ...CORRETIVA, fotos: ["a.jpg", "b.jpg"] });

    const fotos = estado.subidos.slice(2);
    expect(fotos).toHaveLength(2);
    expect(new Set(fotos).size).toBe(2);
  });

  it("apaga o arquivo de cache da assinatura depois de ler os bytes", async () => {
    // Sem isto, uma assinatura de cada visita fica no aparelho para sempre.
    await enviarChecklist(CORRETIVA);

    // Uma por assinatura.
    expect(estado.criados).toHaveLength(2);
    expect(estado.apagados).toEqual(estado.criados);
  });
});

describe("consultoria", () => {
  it("sem nenhuma foto, envia: no checklist a foto e opcional (10/11/2026)", async () => {
    const resultado = await enviarChecklist({ ...CONSULTORIA, fotos: [], fotosDePergunta: [] });

    expect(resultado.ok).toBe(true);
    const argumentos = rpc.mock.calls[0][1];
    expect(argumentos).toMatchObject({ p_modelo_id: 3, p_fotos: [] });
  });

  it("manda o modelo respondido e sobe as fotos de cada pergunta (0061)", async () => {
    await enviarChecklist({
      ...CONSULTORIA,
      fotos: [],
      fotosDePergunta: [{ perguntaId: 1, uri: "file:///tmp/foto-p1.jpg" }],
    });

    const argumentos = rpc.mock.calls[0][1];
    expect(argumentos).toMatchObject({ p_modelo_id: 3, p_fotos: [] });
    expect(argumentos.p_fotos_de_pergunta).toHaveLength(1);
    expect(argumentos.p_fotos_de_pergunta[0]).toMatchObject({ pergunta_id: 1 });
    // A foto da pergunta mora na pasta da visita, como toda midia (0045).
    expect(argumentos.p_fotos_de_pergunta[0].storage_path.startsWith("7/")).toBe(true);
    expect(estado.subidos).toContain(argumentos.p_fotos_de_pergunta[0].storage_path);
  });

  it("reenvio nao sobe de novo a foto de pergunta que ja subiu", async () => {
    const jaEnviadas = new Map<string, string>();
    const envio = { ...CONSULTORIA, fotosDePergunta: [{ perguntaId: 1, uri: "file:///tmp/foto-p1.jpg" }] };

    rpc.mockResolvedValueOnce({ data: null, error: { code: "08006", message: "rede" } });
    await enviarChecklist(envio, jaEnviadas);
    const subidosNaPrimeira = estado.subidos.length;

    await enviarChecklist(envio, jaEnviadas);

    expect(estado.subidos).toHaveLength(subidosNaPrimeira);
  });

  it("consultoria sem modelo e recusada antes do RPC", async () => {
    const { modeloId: _semModelo, ...semModelo } = CONSULTORIA;
    const resultado = await enviarChecklist(semModelo);

    expect(resultado.ok).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("corretiva nao manda modelo nem foto de pergunta", async () => {
    await enviarChecklist(CORRETIVA);

    expect(rpc.mock.calls[0][1]).toMatchObject({ p_modelo_id: undefined, p_fotos_de_pergunta: [] });
  });

  it("manda motivo vazio, e nao null", async () => {
    // O gerador de tipos marca todo argumento sem default como nao-nulo,
    // entao `null` nao passa no tsc; o `nullif(btrim(...))` dentro de
    // `registrar_checklist` colapsa os dois no mesmo null antes do insert.
    await enviarChecklist(CONSULTORIA);

    expect(rpc.mock.calls[0][1]).toMatchObject({ p_motivo: "", p_tipo: "CONSULTORIA" });
  });

  it("converte as respostas para as colunas do banco", async () => {
    await enviarChecklist({
      ...CONSULTORIA,
      respostas: [{ perguntaId: 1, resposta: "SIM" as const, observacao: "Tudo certo." }],
    });

    expect(rpc.mock.calls[0][1].p_respostas).toEqual([
      { pergunta_id: 1, resposta: "SIM", observacao: "Tudo certo." },
    ]);
  });

  it("normaliza observacao em branco para null antes de gravar", async () => {
    // `textoOpcional` no shared colapsa "" em `null` de proposito: a coluna e
    // nullable, e string vazia e `null` no banco significariam a mesma coisa
    // ("o inspetor nao escreveu nada") gravadas de dois jeitos diferentes.
    await enviarChecklist(CONSULTORIA);

    expect(rpc.mock.calls[0][1].p_respostas).toEqual([
      { pergunta_id: 1, resposta: "SIM", observacao: null },
    ]);
  });

  it("manda lista de respostas vazia numa corretiva", async () => {
    await enviarChecklist(CORRETIVA);

    expect(rpc.mock.calls[0][1]).toMatchObject({
      p_respostas: [],
      p_motivo: "Extintor vencido no corredor B.",
    });
  });
});

describe("validacao antes do banco", () => {
  it("recusa corretiva sem motivo sem chamar o RPC", async () => {
    const resultado = await enviarChecklist({ ...CORRETIVA, motivo: "" });

    expect(resultado.ok).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("recusa consultoria sem resposta nenhuma", async () => {
    const resultado = await enviarChecklist({ ...CONSULTORIA, respostas: [] });

    expect(resultado).toEqual({ ok: false, erro: "Responda o checklist antes de enviar." });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("recusa envio sem foto", async () => {
    const resultado = await enviarChecklist({ ...CORRETIVA, fotos: [] });

    expect(resultado).toEqual({ ok: false, erro: "Anexe ao menos uma foto." });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("recusa a mesma pergunta respondida duas vezes", async () => {
    const resultado = await enviarChecklist({
      ...CONSULTORIA,
      respostas: [
        { perguntaId: 1, resposta: "SIM" as const, observacao: "" },
        { perguntaId: 1, resposta: "NAO" as const, observacao: "" },
      ],
    });

    expect(resultado).toEqual({
      ok: false,
      erro: "A mesma pergunta foi respondida mais de uma vez.",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("devolve a mensagem do esquema, e nao um erro generico", async () => {
    // O esquema do shared e o mesmo que o painel usa: a mensagem que ele
    // escreve e a que o inspetor precisa ler para consertar o envio.
    const resultado = await enviarChecklist({ ...CORRETIVA, fotos: [] });

    expect(resultado.ok).toBe(false);
    if (!resultado.ok) {
      expect(resultado.erro).not.toBe("Não foi possível enviar o checklist.");
    }
  });
});

describe("falha de upload", () => {
  it("nao grava linha nenhuma quando a assinatura nao sobe", async () => {
    // O oposto do orfao aceito: aqui nada foi para o banco, entao nao ha
    // checklist apontando para arquivo que nao existe.
    estado.erroDoUpload = { message: "sem sinal" };

    const resultado = await enviarChecklist(CORRETIVA);

    expect(resultado).toEqual({
      ok: false,
      erro: ERRO_AO_ENVIAR_IMAGENS,
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("para na primeira foto que falha, sem tentar as seguintes", async () => {
    upload.mockImplementation(async (caminho: string) => {
      estado.subidos.push(caminho);
      // Passa a assinatura, quebra na primeira foto.
      return { error: estado.subidos.length === 1 ? null : { message: "sem sinal" } };
    });

    const resultado = await enviarChecklist({ ...CORRETIVA, fotos: ["a.jpg", "b.jpg"] });

    expect(resultado.ok).toBe(false);
    expect(estado.subidos).toHaveLength(2);
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("erro vindo do banco", () => {
  it("trata o reenvio (unique da assinatura, 0114) como envio ja concluido quando fui eu que enviei", async () => {
    // 23505 acontece quando o inspetor toca em Enviar de novo depois de um
    // envio que pareceu falhar mas chegou -- devolver erro ali prendia o
    // inspetor na tela sobre um trabalho que ja estava feito.
    rpc.mockResolvedValue({ data: null, error: { code: "23505" } });

    const resultado = await enviarChecklist(CORRETIVA);

    expect(resultado).toEqual({ ok: true, jaFinalizada: true });
  });

  it("recusa quando outra pessoa ja fechou a visita", async () => {
    // Desde a 0059 o GESTOR tambem fecha visita: o 23505 pode ser o checklist
    // de outra pessoa. Sucesso aqui apagaria o rascunho de quem preencheu.
    rpc.mockResolvedValue({ data: null, error: { code: "23505" } });
    checklistExistente.mockResolvedValue({ data: { enviado_por: OUTRA_PESSOA }, error: null });

    const resultado = await enviarChecklist(CORRETIVA);

    expect(resultado).toEqual({ ok: false, erro: ERRO_FINALIZADA_POR_OUTRA_PESSOA });
  });

  it("recusa quando o autor do checklist existente nao pode ser confirmado", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "23505" } });
    checklistExistente.mockResolvedValue({ data: null, error: { message: "sem sinal" } });

    const resultado = await enviarChecklist(CORRETIVA);

    expect(resultado).toEqual({ ok: false, erro: ERRO_FINALIZADA_SEM_CONFIRMAR_AUTOR });
  });

  it("recusa quando o checklist existente veio de conta apagada", async () => {
    // `enviado_por` e `on delete set null`: sem autor, nao ha como ser eu.
    rpc.mockResolvedValue({ data: null, error: { code: "23505" } });
    checklistExistente.mockResolvedValue({ data: { enviado_por: null }, error: null });

    const resultado = await enviarChecklist(CORRETIVA);

    expect(resultado).toEqual({ ok: false, erro: ERRO_FINALIZADA_POR_OUTRA_PESSOA });
  });

  it("usa a mensagem generica para qualquer outro codigo", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501" } });

    const resultado = await enviarChecklist(CORRETIVA);

    expect(resultado).toEqual({ ok: false, erro: "Não foi possível enviar o checklist." });
  });
});

describe("rejeicao fora do PostgREST", () => {
  it("devolve erro em vez de propagar quando o arquivo nao pode ser lido", async () => {
    // Sem o `catch` do modulo, a tela ficaria com o botao em "enviando" para
    // sempre -- o mesmo bug do spinner eterno que TelaDeInspecoes documenta.
    estado.falharLeituraDeArquivo = true;

    const resultado = await enviarChecklist(CORRETIVA);

    expect(resultado).toEqual({ ok: false, erro: "Não foi possível enviar o checklist." });
  });

  it("devolve erro quando a propria chamada de rede rejeita", async () => {
    rpc.mockRejectedValue(new Error("timeout"));

    await expect(enviarChecklist(CORRETIVA)).resolves.toEqual({
      ok: false,
      erro: "Não foi possível enviar o checklist.",
    });
  });
});

describe("reenvio depois de falha", () => {
  /**
   * O inspetor toca em Finalizar, a segunda foto cai, e ele toca de novo. O
   * que ja chegou ao bucket nao pode subir outra vez: rede de campo gasta em
   * dobro e orfaos novos a cada tentativa.
   */
  it("so sobe o que ainda nao tinha chegado", async () => {
    const jaEnviadas = new Map<string, string>();
    const envio = { ...CORRETIVA, fotos: ["a.jpg", "b.jpg"] };

    let chamadas = 0;
    upload.mockImplementation(async (caminho: string) => {
      chamadas += 1;
      estado.subidos.push(caminho);
      // duas assinaturas ok, foto "a" ok, foto "b" falha na primeira tentativa
      return { error: chamadas === 4 ? { message: "rede caiu" } : null };
    });

    const primeira = await enviarChecklist(envio, jaEnviadas);
    expect(primeira.ok).toBe(false);
    expect(estado.subidos).toHaveLength(4);

    const segunda = await enviarChecklist(envio, jaEnviadas);
    expect(segunda).toEqual({ ok: true, checklistId: 99 });

    // Uma ida so a mais: a foto "b". As duas assinaturas e a foto "a" reaproveitadas.
    expect(estado.subidos).toHaveLength(5);
    expect(rpc.mock.calls[0][1].p_fotos).toEqual([estado.subidos[2], estado.subidos[4]]);
    expect(rpc.mock.calls[0][1].p_assinatura_path).toBe(estado.subidos[0]);
  });

  it("assinatura colhida de novo sobe de novo", async () => {
    const jaEnviadas = new Map<string, string>();

    await enviarChecklist(CORRETIVA, jaEnviadas);
    await enviarChecklist({ ...CORRETIVA, assinaturas: [CORRETIVA.assinaturas[0], { nome: "Gesiel", png: "outroTraco=" }] }, jaEnviadas);

    // 3 da primeira (duas assinaturas + foto) + 1 da segunda (so a assinatura nova)
    expect(upload).toHaveBeenCalledTimes(4);
  });
});
