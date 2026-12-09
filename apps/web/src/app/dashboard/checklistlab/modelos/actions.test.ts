import { beforeEach, describe, expect, it, vi } from "vitest";

type ErroSupabase = { code: string } | null;
type Chamada = { tipo: string; args: unknown[] };
type Linha = { id: number; padrao: boolean } | null;

const { createClientMock, redirectMock, revalidatePathMock, resultados, chamadas } = vi.hoisted(() => {
  const resultados = {
    insert: { data: { id: 9, padrao: false } as Linha, error: null as ErroSupabase },
    update: { data: { id: 4, padrao: false } as Linha, error: null as ErroSupabase },
    sincronizarGrupos: { error: null as ErroSupabase },
  };
  const chamadas: Chamada[] = [];
  const registrar = (tipo: string, ...args: unknown[]) => chamadas.push({ tipo, args });

  const createClientMock = vi.fn(async () => ({
    from: () => ({
      insert: (linha: unknown) => {
        registrar("insert", linha);
        return { select: () => ({ maybeSingle: () => Promise.resolve(resultados.insert) }) };
      },
      update: (linha: unknown) => {
        registrar("update", linha);
        return {
          eq: (_coluna: string, id: unknown) => {
            registrar("updateId", id);
            return {
              select: () => ({ maybeSingle: () => Promise.resolve(resultados.update) }),
              // A chave de Status: `.eq("id").eq("padrao", false)`, sem select.
              eq: () => Promise.resolve({ error: null }),
            };
          },
        };
      },
    }),
    rpc: (nome: string, params: unknown) => {
      registrar(nome, params);
      return Promise.resolve(resultados.sincronizarGrupos);
    },
  }));

  return {
    createClientMock,
    redirectMock: vi.fn(),
    revalidatePathMock: vi.fn(),
    resultados,
    chamadas,
  };
});

vi.mock("@/lib/supabase/server", () => ({ createClient: createClientMock }));
vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));
vi.mock("next/navigation", () => ({ redirect: redirectMock }));

const { alternarStatusDoModelo, duplicarModelo, salvarModelo } = await import("./actions");

const LISTAGEM = "/dashboard/checklistlab/modelos";

function formulario(campos: Record<string, string>, grupos: string[] = []) {
  const dados = new FormData();
  for (const [chave, valor] of Object.entries(campos)) dados.set(chave, valor);
  for (const grupo of grupos) dados.append("grupos", grupo);
  return dados;
}

const tipos = () => chamadas.map((chamada) => chamada.tipo);
const primeira = (tipo: string) => chamadas.find((chamada) => chamada.tipo === tipo);

beforeEach(() => {
  vi.clearAllMocks();
  chamadas.length = 0;
  resultados.insert = { data: { id: 9, padrao: false }, error: null };
  resultados.update = { data: { id: 4, padrao: false }, error: null };
  resultados.sincronizarGrupos = { error: null };
});

describe("salvarModelo — validação antes do banco", () => {
  it("recusa nome vazio ou só com espaço", async () => {
    for (const nome of ["", "   "]) {
      const estado = await salvarModelo({}, formulario({ nome }));

      expect(estado.erro).toBe("Informe o nome do modelo.");
      expect(chamadas).toHaveLength(0);
    }
  });

  it("recusa grupo que não é id -- o POST pode ser montado à mão", async () => {
    const estado = await salvarModelo({}, formulario({ nome: "Portaria" }, ["3", "abc"]));

    expect(estado.erro).toBe("Grupo inválido.");
    expect(chamadas).toHaveLength(0);
  });

  it("devolve o que a pessoa digitou junto do erro", async () => {
    const estado = await salvarModelo({}, formulario({ nome: "" }, ["3"]));

    expect(estado.valores).toEqual({ nome: "", descricao: "", grupos: ["3"], exigeAprovacao: false, fotoObrigatoria: false, ordemAleatoria: false, quantidadeDeAssinaturas: 2, minCaracteresObservacao: "", usuarios: [], gruposDeUsuarios: [], ordemRespostasAleatoria: false, emails: "", envioEmail: "site_e_checklist", exibirAssinaturaNoPdf: false, modulo: "checklab", tipoPreenchimento: "ambos", tipoCalculo: "media_aritmetica", visualizacaoApp: "horizontal", layoutPdf: "normal", layoutPdfRespostas: "vertical", layoutPdfImagens: "pequenas" });
  });
});

describe("salvarModelo — escrita", () => {
  it("cria o modelo, liga os grupos por RPC atômica e volta para a listagem", async () => {
    await salvarModelo({}, formulario({ nome: "  Portaria  " }, ["3", "7"]));

    expect(tipos()).toEqual(["insert", "sincronizar_grupos_do_modelo", "sincronizar_responsaveis_do_modelo"]);
    expect(primeira("insert")?.args[0]).toEqual({ nome: "Portaria", descricao: null, exige_aprovacao: false, foto_obrigatoria: false, ordem_aleatoria: false, quantidade_de_assinaturas: 2, min_caracteres_observacao: null, ordem_respostas_aleatoria: false, emails: [], envio_email: "site_e_checklist", exibir_assinatura_no_pdf: false, modulo: "checklab", tipo_preenchimento: "ambos", tipo_calculo: "media_aritmetica", visualizacao_app: "horizontal", layout_pdf: "normal", layout_pdf_respostas: "vertical", layout_pdf_imagens: "pequenas" });
    expect(primeira("sincronizar_grupos_do_modelo")?.args[0]).toEqual({
      p_modelo_id: 9,
      p_grupos: [3, 7],
    });
    expect(revalidatePathMock).toHaveBeenCalledWith(LISTAGEM);
    expect(redirectMock).toHaveBeenCalledWith(`${LISTAGEM}?salvo=1`);
  });

  it("sincroniza com lista vazia quando nenhum grupo foi marcado -- desliga todos", async () => {
    await salvarModelo({}, formulario({ id: "4", nome: "Portaria" }));

    expect(primeira("sincronizar_grupos_do_modelo")?.args[0]).toEqual({ p_modelo_id: 4, p_grupos: [] });
  });

  it("no modelo padrão, não mexe em grupos de sites (usuários sim)", async () => {
    resultados.update = { data: { id: 1, padrao: true }, error: null };

    await salvarModelo({}, formulario({ id: "1", nome: "Padrão" }, ["3"]));

    expect(tipos()).toEqual(["update", "updateId", "sincronizar_responsaveis_do_modelo"]);
    expect(redirectMock).toHaveBeenCalled();
  });

  it("traduz nome repetido", async () => {
    resultados.insert = { data: null, error: { code: "23505" } };

    const estado = await salvarModelo({}, formulario({ nome: "Portaria" }));

    expect(estado.erro).toBe("Já existe um modelo com esse nome.");
    expect(tipos()).not.toContain("sincronizar_grupos_do_modelo");
  });

  it("traduz o check de opção fora da lista", async () => {
    resultados.update = { data: null, error: { code: "23514" } };

    const estado = await salvarModelo({}, formulario({ id: "4", nome: "Portaria" }));

    expect(estado.erro).toBe("Opção inválida. Recarregue a página.");
  });

  it("não trata UPDATE de zero linhas como sucesso", async () => {
    resultados.update = { data: null, error: null };

    const estado = await salvarModelo({}, formulario({ id: "4", nome: "Portaria" }));

    expect(estado.erro).toBe("Você não tem permissão para editar este modelo, ou ele não existe mais.");
    expect(tipos()).not.toContain("sincronizar_grupos_do_modelo");
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it("traduz falha da sincronização de grupos e não redireciona", async () => {
    resultados.sincronizarGrupos = { error: { code: "23503" } };

    const estado = await salvarModelo({}, formulario({ nome: "Portaria" }, ["3"]));

    expect(estado.erro).toBe("Um dos grupos ou usuários escolhidos não existe mais. Recarregue a página.");
    expect(redirectMock).not.toHaveBeenCalled();
  });
});

describe("salvarModelo — campos do Criar Checklist (0125)", () => {
  const USUARIO = "f0000000-0000-0000-0000-000000001251";

  function completo() {
    const dados = formulario({
      nome: "Portaria",
      ordenacao_respostas: "1",
      emails: "A@x.com.br; b@y.com.br, a@x.com.br",
      envio_email: "so_checklist",
      exibir_assinatura_no_pdf: "on",
      modulo: "checklab",
      tipo_preenchimento: "avulso",
      tipo_calculo: "somatorio",
      visualizacao_app: "vertical",
      layout_pdf: "compacto",
      layout_pdf_respostas: "selecionadas",
      layout_pdf_imagens: "grandes",
    });
    dados.append("usuarios", USUARIO);
    dados.append("grupos_de_usuarios", "5");
    return dados;
  }

  it("grava cada campo, com os e-mails limpos e sem repetidos", async () => {
    await salvarModelo({}, completo());

    expect(primeira("insert")?.args[0]).toMatchObject({
      ordem_respostas_aleatoria: true,
      emails: ["a@x.com.br", "b@y.com.br"],
      envio_email: "so_checklist",
      exibir_assinatura_no_pdf: true,
      tipo_preenchimento: "avulso",
      tipo_calculo: "somatorio",
      visualizacao_app: "vertical",
      layout_pdf: "compacto",
      layout_pdf_respostas: "selecionadas",
      layout_pdf_imagens: "grandes",
    });
    expect(primeira("sincronizar_responsaveis_do_modelo")?.args[0]).toEqual({
      p_modelo_id: 9,
      p_usuarios: [USUARIO],
      p_grupos_usuarios: [5],
    });
  });

  it("recusa opção fora da lista antes do banco", async () => {
    const dados = completo();
    dados.set("tipo_calculo", "mediana");

    const estado = await salvarModelo({}, dados);

    expect(estado.erro).toBe("Opção inválida. Recarregue a página.");
    expect(chamadas).toHaveLength(0);
  });

  it("recusa e-mail inválido", async () => {
    const dados = completo();
    dados.set("emails", "a@x.com.br, nao-e-email");

    const estado = await salvarModelo({}, dados);

    expect(estado.erro).toBe("E-mail inválido: nao-e-email");
    expect(chamadas).toHaveLength(0);
  });

  it("recusa usuário e grupo de usuários que não são id", async () => {
    const comUsuarioTorto = completo();
    comUsuarioTorto.set("usuarios", "1; drop");
    expect((await salvarModelo({}, comUsuarioTorto)).erro).toBe("Usuário inválido.");

    const comGrupoTorto = completo();
    comGrupoTorto.set("grupos_de_usuarios", "abc");
    expect((await salvarModelo({}, comGrupoTorto)).erro).toBe("Grupo de usuários inválido.");
    expect(chamadas).toHaveLength(0);
  });

  it("não grava Status: a chave da listagem é que liga e desliga", async () => {
    await salvarModelo({}, formulario({ id: "4", nome: "Portaria", status: "inativo" }));

    expect(primeira("update")?.args[0]).not.toHaveProperty("ativo");
  });

  it("traduz falha da troca de usuários e não redireciona", async () => {
    resultados.sincronizarGrupos = { error: { code: "23503" } };

    const estado = await salvarModelo({}, completo());

    expect(estado.erro).toBe("Um dos grupos ou usuários escolhidos não existe mais. Recarregue a página.");
    expect(redirectMock).not.toHaveBeenCalled();
  });
});

describe("alternarStatusDoModelo", () => {
  it("grava o contrário, nunca no padrão, e atualiza a lista", async () => {
    const dados = new FormData();
    dados.set("id", "4");
    dados.set("ativo", "0");

    await alternarStatusDoModelo(dados);

    expect(primeira("update")?.args[0]).toEqual({ ativo: false });
    expect(revalidatePathMock).toHaveBeenCalledWith(LISTAGEM);
  });

  it("ignora id torto", async () => {
    const dados = new FormData();
    dados.set("id", "abc");
    dados.set("ativo", "1");

    await alternarStatusDoModelo(dados);

    expect(chamadas).toHaveLength(0);
  });
});

describe("duplicarModelo (0073)", () => {
  function dados(campos: Record<string, string>) {
    const f = new FormData();
    for (const [k, v] of Object.entries(campos)) f.set(k, v);
    return f;
  }

  it("copia pela funcao do banco e abre a edicao do novo", async () => {
    Object.assign(resultados.sincronizarGrupos, { data: 12, error: null });

    await duplicarModelo({}, dados({ origem: "4", nome: "  ACE Portaria  " }));

    expect(chamadas).toContainEqual({ tipo: "duplicar_modelo", args: [{ p_modelo_id: 4, p_nome: "ACE Portaria" }] });
    expect(redirectMock).toHaveBeenCalledWith("/dashboard/checklistlab/modelos/12/editar");
  });

  it("recusa nome vazio e origem torta sem chegar ao banco", async () => {
    expect((await duplicarModelo({}, dados({ origem: "4", nome: "" }))).erro).toBe("Informe o nome do modelo.");
    expect((await duplicarModelo({}, dados({ origem: "x", nome: "Copia" }))).erro).toBe("Modelo inválido.");
    expect(chamadas.filter((c) => c.tipo === "duplicar_modelo")).toHaveLength(0);
  });

  it("traduz nome repetido", async () => {
    Object.assign(resultados.sincronizarGrupos, { data: null, error: { code: "23505" } });

    const estado = await duplicarModelo({}, dados({ origem: "4", nome: "ACE Limpeza" }));

    expect(estado.erro).toBe("Já existe um modelo com esse nome.");
    expect(redirectMock).not.toHaveBeenCalled();
  });
});

describe("ordem aleatoria (0108)", () => {
  it("grava a ordem aleatoria marcada no formulario", async () => {
    const dados = new FormData();
    dados.set("nome", "Ronda embaralhada");
    dados.set("ordenacao_perguntas", "1");
    await salvarModelo({}, dados);
    expect(primeira("insert")?.args[0]).toMatchObject({ ordem_aleatoria: true });
  });
});

describe("Qtd. minima de caracteres no campo Observacao (0115)", () => {
  function formularioComMinimo(minimo: string) {
    const dados = new FormData();
    dados.set("nome", "Checklist com minimo");
    dados.set("min_caracteres_observacao", minimo);
    return dados;
  }

  it("grava o minimo do checklist", async () => {
    await salvarModelo({}, formularioComMinimo("20"));
    expect(primeira("insert")?.args[0]).toMatchObject({ min_caracteres_observacao: 20 });
  });

  it("vazio grava nulo (vale o de Cadastros > Cliente)", async () => {
    await salvarModelo({}, formularioComMinimo(""));
    expect(primeira("insert")?.args[0]).toMatchObject({ min_caracteres_observacao: null });
  });

  it("recusa numero fora de 0 a 500 antes do banco", async () => {
    for (const minimo of ["-1", "501", "2.5", "abc"]) {
      const estado = await salvarModelo({}, formularioComMinimo(minimo));
      expect(estado.erro).toBe("A quantidade mínima de caracteres deve ser de 0 a 500.");
    }
    expect(primeira("insert")).toBeUndefined();
  });

  it("Ordenacao das perguntas: Na ordem grava sem embaralhar", async () => {
    const dados = formularioComMinimo("");
    dados.set("ordenacao_perguntas", "2");
    await salvarModelo({}, dados);
    expect(primeira("insert")?.args[0]).toMatchObject({ ordem_aleatoria: false });
  });
});
