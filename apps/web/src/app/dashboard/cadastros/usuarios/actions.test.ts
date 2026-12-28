import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * O foco destes testes e o portao de permissao.
 *
 * `salvarUsuario` escreve com service_role, que ignora o RLS inteiro -- nao ha
 * politica no banco atras dela para segurar o que passar. A checagem em
 * `podeAdministrarUsuarios()` e a unica coisa entre um POST montado a mao e a
 * coluna `cargo`. Por isso "nao escreve nada quando nao autorizado" e o caso
 * mais importante do arquivo, e nao um detalhe.
 */

type Erro = { message: string } | null;

const {
  podeAdministrarUsuariosMock,
  senhaVazadaMock,
  createAdminClientMock,
  createClientMock,
  redirectMock,
  revalidatePathMock,
  resultados,
  chamadas,
} = vi.hoisted(() => {
  const resultados = {
    criarUsuario: {
      data: { user: { id: "novo-id" } } as { user: { id: string } | null },
      error: null as Erro,
    },
    atualizarPerfil: { error: null as Erro },
    lerPerfil: {
      data: { cargo: "OPERADOR", ativo: true } as { cargo: string; ativo: boolean } | null,
      error: null as Erro,
    },
    trocarSenha: { error: null as Erro },
    sessao: { data: { user: { id: "quem-edita" } } },
    limparEscopo: { error: null as Erro },
    inserirEscopo: { error: null as Erro },
    dadosPessoais: { error: null as Erro },
    inserirAuditoria: { error: null as Erro },
    // Escopo atual do usuario (grupos_sites_clientes), lido antes de editar
    // para o "antes" da auditoria.
    lerEscopo: { data: [] as { grupo_site_id: number }[] | null, error: null as Erro },
    // Checklists ativos com os grupos de usuarios que cada um libera.
    lerChecklists: {
      data: [] as { modelos_checklist_grupos_usuarios: { grupo_usuario_id: number }[] }[] | null,
      error: null as Erro,
    },
    inserirNoGrupo: { error: null as Erro },
  };

  type Chamada = { tipo: string; args: unknown[] };
  const chamadas: Chamada[] = [];
  const registrar = (tipo: string, ...args: unknown[]) => chamadas.push({ tipo, args });

  const createAdminClientMock = vi.fn(() => ({
    auth: {
      admin: {
        createUser: async (dados: unknown) => {
          registrar("createUser", dados);
          return resultados.criarUsuario;
        },
        deleteUser: async (id: string) => {
          registrar("deleteUser", id);
          return { error: null };
        },
        updateUserById: async (id: string, dados: unknown) => {
          registrar("updateUserById", id, dados);
          return resultados.trocarSenha;
        },
      },
    },
    // A tabela importa: `profiles`, `grupos_sites_clientes` e `auditoria`
    // passam pelo mesmo `from`, e os testes de escopo/auditoria precisam
    // distinguir as tres.
    from: (tabela: string) => ({
      update: (linha: Record<string, unknown>) => {
        registrar("updatePerfil", linha);
        return { eq: async () => resultados.atualizarPerfil };
      },
      insert: (linhas: unknown) => {
        if (tabela === "auditoria") {
          registrar("inserirAuditoria", linhas);
          return Promise.resolve(resultados.inserirAuditoria);
        }
        if (tabela === "grupos_usuarios_membros") {
          registrar("inserirNoGrupo", linhas);
          return Promise.resolve(resultados.inserirNoGrupo);
        }
        registrar("inserirEscopo", linhas);
        return Promise.resolve(resultados.inserirEscopo);
      },
      // Dados pessoais (0068): tabela propria, com upsert ou delete.
      upsert: async (linha: unknown) => {
        registrar("gravarDadosPessoais", tabela, linha);
        return resultados.dadosPessoais;
      },
      delete: () => ({
        eq: async (coluna: string, valor: unknown) => {
          if (tabela === "dados_pessoais_dos_usuarios") {
            registrar("limparDadosPessoais", tabela, coluna, valor);
            return resultados.dadosPessoais;
          }
          registrar("limparEscopo", tabela, coluna, valor);
          return resultados.limparEscopo;
        },
      }),
      select: () => ({
        eq: () =>
          tabela === "modelos_checklist"
            ? Promise.resolve(resultados.lerChecklists)
            : tabela === "grupos_sites_clientes"
            ? Promise.resolve(resultados.lerEscopo)
            : { maybeSingle: async () => resultados.lerPerfil },
      }),
    }),
  }));

  const createClientMock = vi.fn(async () => ({
    auth: { getUser: async () => resultados.sessao },
  }));

  return {
    podeAdministrarUsuariosMock: vi.fn(async () => true),
    senhaVazadaMock: vi.fn(async () => false),
    createAdminClientMock,
    createClientMock,
    redirectMock: vi.fn(),
    revalidatePathMock: vi.fn(),
    resultados,
    chamadas,
  };
});

vi.mock("@/lib/permissoes", () => ({ podeAdministrarUsuarios: podeAdministrarUsuariosMock }));
vi.mock("@/lib/senha-vazada", () => ({ senhaVazada: senhaVazadaMock }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: createAdminClientMock }));
vi.mock("@/lib/supabase/server", () => ({ createClient: createClientMock }));
vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));
vi.mock("next/navigation", () => ({ redirect: redirectMock }));

const { salvarUsuario } = await import("./actions");
const { gruposQueLiberamOsChecklists } = await import("./criar-conta");

const LISTAGEM = "/dashboard/cadastros/usuarios";
const SENHA_VALIDA = "Senha@123";

/** Campos minimos para criar; cada teste sobrescreve o que exercita. */
const CRIAR = {
  nome_completo: "Maria Silva",
  email: "maria@exemplo.com",
  senha: SENHA_VALIDA,
  cargo: "OPERADOR",
  tipo: "PADRAO",
};

/** Minimos para editar: sem e-mail nem senha. */
const EDITAR = {
  id: "alvo-id",
  nome_completo: "Maria Silva",
  cargo: "OPERADOR",
  tipo: "PADRAO",
};

function formulario(campos: Record<string, string>) {
  const dados = new FormData();
  for (const [chave, valor] of Object.entries(campos)) dados.set(chave, valor);
  return dados;
}

const tipos = () => chamadas.map((c) => c.tipo);
const primeira = (tipo: string) => chamadas.find((c) => c.tipo === tipo);

beforeEach(() => {
  vi.clearAllMocks();
  chamadas.length = 0;
  podeAdministrarUsuariosMock.mockResolvedValue(true);
  senhaVazadaMock.mockResolvedValue(false);
  resultados.criarUsuario = { data: { user: { id: "novo-id" } }, error: null };
  resultados.atualizarPerfil = { error: null };
  resultados.lerPerfil = { data: { cargo: "OPERADOR", ativo: true }, error: null };
  resultados.trocarSenha = { error: null };
  resultados.sessao = { data: { user: { id: "quem-edita" } } };
  resultados.limparEscopo = { error: null };
  resultados.lerChecklists = { data: [], error: null };
  resultados.inserirNoGrupo = { error: null };
  resultados.dadosPessoais = { error: null };
  resultados.inserirEscopo = { error: null };
  resultados.inserirAuditoria = { error: null };
  resultados.lerEscopo = { data: [], error: null };
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("autorização", () => {
  it("não escreve nada quando quem chama não administra usuários", async () => {
    podeAdministrarUsuariosMock.mockResolvedValue(false);

    const estado = await salvarUsuario({}, formulario(CRIAR));

    expect(estado.erro).toContain("não tem permissão");
    // O ponto do teste: nem o cliente admin chegou a ser instanciado.
    expect(createAdminClientMock).not.toHaveBeenCalled();
    expect(chamadas).toHaveLength(0);
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it("recusa a edição também, não só a criação", async () => {
    podeAdministrarUsuariosMock.mockResolvedValue(false);

    await salvarUsuario({}, formulario(EDITAR));

    expect(chamadas).toHaveLength(0);
  });

  it("checa a permissão antes de qualquer validação", async () => {
    // Um formulario invalido nao deve revelar, pela mensagem, que teria
    // passado no portao.
    podeAdministrarUsuariosMock.mockResolvedValue(false);

    const estado = await salvarUsuario({}, formulario({ ...CRIAR, nome_completo: "" }));

    expect(estado.erro).toContain("não tem permissão");
  });
});

describe("validação", () => {
  it("recusa nível de acesso fora da lista fechada", async () => {
    // O `<select>` da tela nao e garantia: o POST pode ser montado a mao, e
    // `cargo` e a coluna que define poder.
    const estado = await salvarUsuario({}, formulario({ ...CRIAR, cargo: "SUPERADMIN" }));

    expect(estado.erro).toBe("Selecione um nível de acesso válido.");
    expect(chamadas).toHaveLength(0);
  });

  it("recusa tipo de usuário fora da lista fechada", async () => {
    // Mesmo raciocinio do cargo, agora contra `profiles_tipo_check`
    // (migration 0019): sem a peneira o valor iria cru para o banco e voltaria
    // como erro de constraint, que nao explica nada.
    const estado = await salvarUsuario({}, formulario({ ...CRIAR, tipo: "ROOT" }));

    expect(estado.erro).toBe("Selecione um tipo de usuário válido.");
    expect(chamadas).toHaveLength(0);
  });

  it("recusa nome vazio", async () => {
    const estado = await salvarUsuario({}, formulario({ ...CRIAR, nome_completo: "  " }));

    expect(estado.erro).toBe("Informe o nome completo.");
    expect(chamadas).toHaveLength(0);
  });

  it("recusa e-mail inválido na criação", async () => {
    const estado = await salvarUsuario({}, formulario({ ...CRIAR, email: "maria@" }));

    expect(estado.erro).toBe("Informe um e-mail válido.");
    expect(tipos()).not.toContain("createUser");
  });

  it("recusa senha fraca antes de tocar no banco", async () => {
    const estado = await salvarUsuario({}, formulario({ ...CRIAR, senha: "123" }));

    expect(estado.erro).toBe("A senha não atende aos requisitos.");
    expect(chamadas).toHaveLength(0);
  });

  it("recusa senha vazada em bases de vazamento antes de tocar no banco", async () => {
    senhaVazadaMock.mockResolvedValue(true);

    const estado = await salvarUsuario({}, formulario(CRIAR));

    expect(estado.erro).toContain("vazamentos");
    expect(chamadas).toHaveLength(0);
    expect(createAdminClientMock).not.toHaveBeenCalled();
  });

  it("não checa vazamento para senha que já falhou a política de composição", async () => {
    // Checagem de rede: so vale a pena pagar depois que a senha ja passou
    // pela validacao local, mais barata.
    await salvarUsuario({}, formulario({ ...CRIAR, senha: "123" }));

    expect(senhaVazadaMock).not.toHaveBeenCalled();
  });

  it("nunca devolve a senha para a tela", async () => {
    // Devolvida, ela atravessaria a resposta e ficaria no HTML renderizado.
    const estado = await salvarUsuario({}, formulario({ ...CRIAR, nome_completo: "" }));

    expect(estado.valores?.senha).toBe("");
    expect(estado.valores?.nomeCompleto).toBe("");
  });
});

describe("criação", () => {
  /** A coluna nao tem grant para `authenticated` (migration 0019): se ela nao
   * sair daqui, nao ha outro caminho pelo qual sair. */
  it("aplica o tipo escolhido, e nao o default da coluna", async () => {
    await salvarUsuario({}, formulario({ ...CRIAR, tipo: "SISTEMA" }));

    expect(primeira("updatePerfil")?.args[0]).toMatchObject({ tipo: "SISTEMA" });
  });

  it("cria a conta já confirmada e aplica o perfil escolhido", async () => {
    await salvarUsuario({}, formulario({ ...CRIAR, cargo: "SUPERVISOR", ativo: "on" }));

    // `email_confirm` porque quem cria e a gestao: nao ha e-mail de
    // confirmacao para a pessoa responder, e sem isso a conta nasce sem logar.
    expect(primeira("createUser")?.args[0]).toMatchObject({
      email: "maria@exemplo.com",
      email_confirm: true,
    });

    // O trigger da 0008 cria o perfil sempre OPERADOR e inativo; o nivel e a
    // situacao escolhidos sao aplicados neste segundo passo.
    expect(primeira("updatePerfil")?.args[0]).toMatchObject({
      nome_completo: "Maria Silva",
      cargo: "SUPERVISOR",
      ativo: true,
    });

    expect(primeira("updatePerfil")?.args[0]).toMatchObject({ tipo: "PADRAO" });

    expect(revalidatePathMock).toHaveBeenCalledWith(LISTAGEM);
    expect(redirectMock).toHaveBeenCalledWith(`${LISTAGEM}?salvo=1`);
  });

  it("normaliza o e-mail para minúsculas", async () => {
    await salvarUsuario({}, formulario({ ...CRIAR, email: "Maria@Exemplo.COM" }));

    expect(primeira("createUser")?.args[0]).toMatchObject({ email: "maria@exemplo.com" });
  });

  it("desfaz a conta quando o perfil não grava", async () => {
    // A conta de autenticacao ja existe neste ponto. Deixa-la com o perfil
    // pela metade seria pior que nao ter criado: o e-mail ficaria ocupado.
    resultados.atualizarPerfil = { error: { message: "falha" } };

    const estado = await salvarUsuario({}, formulario(CRIAR));

    expect(tipos()).toEqual(["createUser", "updatePerfil", "deleteUser"]);
    expect(tipos()).not.toContain("limparEscopo");
    expect(primeira("deleteUser")?.args[0]).toBe("novo-id");
    expect(estado.erro).toBeTruthy();
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it("traduz e-mail já cadastrado", async () => {
    resultados.criarUsuario = {
      data: { user: null },
      error: { message: "A user with this email address has already been registered" },
    };

    const estado = await salvarUsuario({}, formulario(CRIAR));

    expect(estado.erro).toBe("Já existe um usuário com esse e-mail.");
  });

  it("converte campos de texto vazios em null", async () => {
    // "" e um valor; null e "nao informado". A listagem distingue os dois.
    await salvarUsuario({}, formulario(CRIAR));

    const perfil = primeira("updatePerfil")?.args[0] as Record<string, unknown>;
    expect(perfil.login).toBeNull();
    expect(perfil.funcao).toBeNull();
    expect(perfil.superior_id).toBeNull();
  });

  it("nasce inativo quando o checkbox não vem", async () => {
    await salvarUsuario({}, formulario(CRIAR));

    expect(primeira("updatePerfil")?.args[0]).toMatchObject({ ativo: false });
  });

  it("registra em auditoria a criação, sem dados_antigos", async () => {
    await salvarUsuario({}, formulario({ ...CRIAR, cargo: "SUPERVISOR" }));

    expect(primeira("inserirAuditoria")?.args[0]).toMatchObject({
      tabela: "profiles",
      registro_id: "novo-id",
      operacao: "INSERT",
      ator_id: "quem-edita",
      dados_antigos: null,
      dados_novos: { cargo: "SUPERVISOR", email: "maria@exemplo.com" },
    });
  });

  it("nao registra em auditoria quando a conta e desfeita por falha no perfil", async () => {
    resultados.atualizarPerfil = { error: { message: "falha" } };

    await salvarUsuario({}, formulario(CRIAR));

    expect(tipos()).not.toContain("inserirAuditoria");
  });
});

describe("edição", () => {
  it("atualiza o perfil sem tocar na senha quando ela vem em branco", async () => {
    await salvarUsuario({}, formulario(EDITAR));

    // `limparEscopo` entra em todo salvamento: um nivel diferente de CLIENTE
    // limpa o vinculo em vez de ignora-lo -- ver a suite "escopo do cliente".
    // `inserirAuditoria` entra depois do `updatePerfil`: e o registro em
    // `auditoria` que a acao grava explicitamente (migration 0034).
    // `limparDadosPessoais`: sem CPF/RE/telefone/celular, a linha da 0068
    // nao existe -- apagar e o "salvar em branco" dela.
    expect(tipos()).toEqual(["limparEscopo", "updatePerfil", "limparDadosPessoais", "inserirAuditoria"]);
    expect(redirectMock).toHaveBeenCalledWith(`${LISTAGEM}?salvo=1`);
  });

  it("registra em auditoria quem editou e o antes/depois do perfil", async () => {
    resultados.lerPerfil = {
      data: { cargo: "OPERADOR", ativo: true, nome_completo: "Nome Antigo" } as never,
      error: null,
    };

    await salvarUsuario({}, formulario({ ...EDITAR, nome_completo: "Nome Novo", cargo: "SUPERVISOR" }));

    expect(primeira("inserirAuditoria")?.args[0]).toMatchObject({
      tabela: "profiles",
      registro_id: "alvo-id",
      operacao: "UPDATE",
      ator_id: "quem-edita",
      dados_antigos: { cargo: "OPERADOR", ativo: true, nome_completo: "Nome Antigo" },
      dados_novos: { cargo: "SUPERVISOR", nome_completo: "Nome Novo" },
    });
  });

  /** Revisao de seguranca de 15/10/2026: trocar os sites que um CLIENTE
   * enxerga e controle de acesso, e nao deixava rastro. */
  it("registra na auditoria os grupos do cliente antes e depois", async () => {
    resultados.lerPerfil = { data: { cargo: "CLIENTE", ativo: true } as never, error: null };
    resultados.lerEscopo = { data: [{ grupo_site_id: 7 }, { grupo_site_id: 2 }], error: null };
    const dados = formulario({ ...EDITAR, cargo: "CLIENTE" });
    dados.append("grupos_do_cliente", "9");
    dados.append("grupos_do_cliente", "2");
    dados.append("grupos_do_cliente", "2");

    await salvarUsuario({}, dados);

    expect(primeira("inserirAuditoria")?.args[0]).toMatchObject({
      dados_antigos: { grupos_do_cliente: [2, 7] },
      dados_novos: { grupos_do_cliente: [2, 9] },
    });
  });

  it("deixa os grupos do cliente vazios na auditoria quando o nivel nao e CLIENTE", async () => {
    resultados.lerEscopo = { data: [{ grupo_site_id: 4 }], error: null };
    const dados = formulario({ ...EDITAR, cargo: "OPERADOR" });
    dados.append("grupos_do_cliente", "4");

    await salvarUsuario({}, dados);

    expect(primeira("inserirAuditoria")?.args[0]).toMatchObject({
      dados_antigos: { grupos_do_cliente: [4] },
      dados_novos: { grupos_do_cliente: [] },
    });
  });

  it("troca a senha quando preenchida", async () => {
    await salvarUsuario({}, formulario({ ...EDITAR, senha: SENHA_VALIDA }));

    expect(primeira("updateUserById")?.args).toEqual(["alvo-id", { password: SENHA_VALIDA }]);
  });

  it("recusa a troca quando a nova senha está vazada", async () => {
    senhaVazadaMock.mockResolvedValue(true);

    const estado = await salvarUsuario({}, formulario({ ...EDITAR, senha: SENHA_VALIDA }));

    expect(estado.erro).toContain("vazamentos");
    expect(tipos()).not.toContain("updateUserById");
  });

  it("recusa senha fraca antes de gravar o perfil", async () => {
    // A ordem importa: recusada depois, o perfil ficaria salvo e so a senha
    // por aplicar -- meio salvamento sem aviso nenhum.
    const estado = await salvarUsuario({}, formulario({ ...EDITAR, senha: "123" }));

    expect(estado.erro).toBe("A senha não atende aos requisitos.");
    expect(chamadas).toHaveLength(0);
  });

  it("avisa quando o usuário não existe mais", async () => {
    resultados.lerPerfil = { data: null, error: null };

    const estado = await salvarUsuario({}, formulario(EDITAR));

    expect(estado.erro).toBe("Usuário não encontrado.");
    expect(tipos()).not.toContain("updatePerfil");
  });

  it("recusa um usuário como superior de si mesmo", async () => {
    const estado = await salvarUsuario(
      {},
      formulario({ ...EDITAR, superior_id: "alvo-id" }),
    );

    expect(estado.erro).toBe("Um usuário não pode ser o próprio superior.");
    expect(tipos()).not.toContain("updatePerfil");
  });
});

describe("proteção contra se trancar para fora", () => {
  /** Quem edita e o proprio alvo. */
  const proprioPerfil = { ...EDITAR, id: "quem-edita" };

  it("impede desativar a própria conta", async () => {
    // Sem isto o gestor perde a sessao no proximo passo do middleware, e se
    // for o unico nao sobra ninguem para reativa-lo.
    resultados.lerPerfil = { data: { cargo: "GESTOR", ativo: true }, error: null };

    const estado = await salvarUsuario({}, formulario({ ...proprioPerfil, cargo: "GESTOR" }));

    expect(estado.erro).toBe("Você não pode desativar a própria conta.");
    expect(tipos()).not.toContain("updatePerfil");
  });

  it("impede alterar o próprio nível de acesso", async () => {
    resultados.lerPerfil = { data: { cargo: "GESTOR", ativo: true }, error: null };

    const estado = await salvarUsuario(
      {},
      formulario({ ...proprioPerfil, cargo: "OPERADOR", ativo: "on" }),
    );

    expect(estado.erro).toContain("não pode alterar o próprio nível de acesso");
    expect(tipos()).not.toContain("updatePerfil");
  });

  it("deixa editar os próprios dados quando nível e situação não mudam", async () => {
    resultados.lerPerfil = { data: { cargo: "GESTOR", ativo: true }, error: null };

    await salvarUsuario(
      {},
      formulario({ ...proprioPerfil, cargo: "GESTOR", ativo: "on", funcao: "Coordenação" }),
    );

    expect(primeira("updatePerfil")?.args[0]).toMatchObject({ funcao: "Coordenação" });
  });

  it("deixa outro gestor mudar o nível de acesso de alguém", async () => {
    // O caso legitimo continua possivel -- por outro gestor, que e como uma
    // mudanca de poder deve acontecer.
    resultados.lerPerfil = { data: { cargo: "OPERADOR", ativo: true }, error: null };

    await salvarUsuario({}, formulario({ ...EDITAR, cargo: "GESTOR", ativo: "on" }));

    expect(primeira("updatePerfil")?.args[0]).toMatchObject({ cargo: "GESTOR" });
  });
});

describe("escopo do cliente", () => {
  /**
   * Migration 0014. Sem vinculo, um CLIENTE nao enxerga operacao nenhuma --
   * que e o padrao seguro, e o motivo de o vinculo ser gravado aqui e nao
   * ficar a cargo de quem cadastra depois.
   */
  it("grava os grupos escolhidos para um CLIENTE", async () => {
    const dados = formulario({ ...EDITAR, cargo: "CLIENTE" });
    dados.append("grupos_do_cliente", "1");
    dados.append("grupos_do_cliente", "3");

    await salvarUsuario({}, dados);

    expect(primeira("inserirEscopo")?.args[0]).toEqual([
      { profile_id: "alvo-id", grupo_site_id: 1 },
      { profile_id: "alvo-id", grupo_site_id: 3 },
    ]);
  });

  it("limpa o vínculo antes de gravar, para o formulário refletir o estado final", async () => {
    // Sem a limpeza, desmarcar um grupo nao teria efeito nenhum: o insert so
    // acrescenta.
    const dados = formulario({ ...EDITAR, cargo: "CLIENTE" });
    dados.append("grupos_do_cliente", "1");

    await salvarUsuario({}, dados);

    expect(tipos().indexOf("limparEscopo")).toBeLessThan(tipos().indexOf("inserirEscopo"));
    expect(primeira("limparEscopo")?.args).toEqual([
      "grupos_sites_clientes",
      "profile_id",
      "alvo-id",
    ]);
  });

  it("limpa o vínculo quando o nível deixa de ser CLIENTE", async () => {
    // Rebaixar alguem e depois promove-lo de volta a CLIENTE reativaria em
    // silencio um escopo que ninguem reviu. Some junto com o nivel.
    const dados = formulario({ ...EDITAR, cargo: "OPERADOR" });
    dados.append("grupos_do_cliente", "1");

    await salvarUsuario({}, dados);

    expect(tipos()).toContain("limparEscopo");
    expect(tipos()).not.toContain("inserirEscopo");
  });

  it("aceita CLIENTE sem grupo nenhum, sem inserir linha vazia", async () => {
    await salvarUsuario({}, formulario({ ...EDITAR, cargo: "CLIENTE" }));

    expect(tipos()).toContain("limparEscopo");
    expect(tipos()).not.toContain("inserirEscopo");
  });

  it("recusa id de grupo que não é número", async () => {
    // Os checkboxes da tela nao sao garantia: o POST pode ser montado a mao, e
    // o valor vai para uma FK bigint.
    const dados = formulario({ ...EDITAR, cargo: "CLIENTE" });
    dados.append("grupos_do_cliente", "1; drop table");

    const estado = await salvarUsuario({}, dados);

    expect(estado.erro).toBe("Grupo de sites inválido.");
    expect(chamadas).toHaveLength(0);
  });

  it("desfaz a conta nova quando o escopo não grava", async () => {
    // Um CLIENTE sem o escopo que era para ter enxerga zero coletas e parece
    // conta quebrada -- mesmo raciocinio da falha ao gravar o perfil.
    resultados.inserirEscopo = { error: { message: "falha" } };

    const dados = formulario({ ...CRIAR, cargo: "CLIENTE" });
    dados.append("grupos_do_cliente", "1");

    const estado = await salvarUsuario({}, dados);

    expect(tipos()).toContain("deleteUser");
    expect(estado.erro).toBeTruthy();
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it("não grava o perfil se o escopo falhou na edição", async () => {
    resultados.inserirEscopo = { error: { message: "falha" } };

    const dados = formulario({ ...EDITAR, cargo: "CLIENTE" });
    dados.append("grupos_do_cliente", "1");

    await salvarUsuario({}, dados);

    expect(tipos()).not.toContain("updatePerfil");
  });
});

describe("service_role ausente", () => {
  it("explica o que falta em vez de estourar", async () => {
    createAdminClientMock.mockImplementationOnce(() => {
      throw new Error("Variável de ambiente ausente: SUPABASE_SERVICE_ROLE_KEY.");
    });

    const estado = await salvarUsuario({}, formulario(CRIAR));

    expect(estado.erro).toContain("SUPABASE_SERVICE_ROLE_KEY");
    expect(redirectMock).not.toHaveBeenCalled();
  });
});

describe("dados pessoais e e-mail ao superior (0068)", () => {
  it("grava CPF, RE, telefone e celular so com digitos, na tabela propria", async () => {
    await salvarUsuario(
      {},
      formulario({
        ...EDITAR,
        cpf: "529.982.247-25",
        re: " RE-77 ",
        telefone: "(11) 3333-4444",
        celular: "(11) 98765-4321",
      }),
    );

    expect(primeira("gravarDadosPessoais")?.args[0]).toBe("dados_pessoais_dos_usuarios");
    expect(primeira("gravarDadosPessoais")?.args[1]).toMatchObject({
      profile_id: "alvo-id",
      cpf: "52998224725",
      re: "RE-77",
      telefone: "1133334444",
      celular: "11987654321",
    });
  });

  it("nao poe os dados pessoais na auditoria", async () => {
    await salvarUsuario({}, formulario({ ...EDITAR, cpf: "529.982.247-25" }));

    expect(JSON.stringify(primeira("inserirAuditoria")?.args[0])).not.toContain("52998224725");
  });

  it("CPF invalido e recusado antes de qualquer escrita", async () => {
    const estado = await salvarUsuario({}, formulario({ ...EDITAR, cpf: "111.111.111-11" }));

    expect(estado.erro).toBe("CPF inválido.");
    expect(estado.valores?.cpf).toBe("111.111.111-11");
    expect(tipos()).not.toContain("updatePerfil");
  });

  it("as tres caixas vao para o perfil", async () => {
    await salvarUsuario({}, formulario({ ...EDITAR, email_superior_checklist: "on", email_superior_evento: "on" }));

    expect(primeira("updatePerfil")?.args[0]).toMatchObject({
      email_superior_ocorrencia: false,
      email_superior_checklist: true,
      email_superior_evento: true,
    });
  });

  it("na criacao, falha nos dados pessoais desfaz a conta", async () => {
    resultados.dadosPessoais = { error: { message: "falha" } };

    const estado = await salvarUsuario({}, formulario({ ...CRIAR, cpf: "529.982.247-25" }));

    expect(estado.erro).toBeDefined();
    expect(tipos()).toContain("deleteUser");
  });
});

/** Checklists de mentira: cada lista sao os grupos que liberam um deles. */
const checklists = (...grupos: number[][]) =>
  grupos.map((ids) => ({ modelos_checklist_grupos_usuarios: ids.map((id) => ({ grupo_usuario_id: id })) }));

describe("grupo que libera os checklists (28/12/2026)", () => {
  it("inclui a conta nova no grupo que libera a maioria dos checklists", async () => {
    resultados.lerChecklists = { data: checklists([19], [19], [19, 20], []), error: null };

    await salvarUsuario({}, formulario({ ...CRIAR, cargo: "OPERACIONAL" }));

    expect(primeira("inserirNoGrupo")?.args[0]).toEqual([{ grupo_id: 19, profile_id: "novo-id" }]);
    expect(primeira("inserirAuditoria")?.args[0]).toMatchObject({ dados_novos: { grupos_de_usuarios: [19] } });
    expect(redirectMock).toHaveBeenCalledWith(`${LISTAGEM}?salvo=1`);
  });

  it("nao inclui CLIENTE, que nao responde checklist", async () => {
    resultados.lerChecklists = { data: checklists([19], [19]), error: null };

    await salvarUsuario({}, formulario({ ...CRIAR, cargo: "CLIENTE" }));

    expect(tipos()).toContain("createUser");
    expect(tipos()).not.toContain("inserirNoGrupo");
  });

  it("com os checklists abertos a todos, cria sem grupo", async () => {
    resultados.lerChecklists = { data: checklists([], []), error: null };

    await salvarUsuario({}, formulario(CRIAR));

    expect(tipos()).toContain("createUser");
    expect(tipos()).not.toContain("inserirNoGrupo");
  });

  it("nao mexe nos grupos ao editar: quem saiu do grupo de proposito continua fora", async () => {
    resultados.lerChecklists = { data: checklists([19]), error: null };

    await salvarUsuario({}, formulario({ ...CRIAR, id: "alvo", senha: "" }));

    expect(tipos()).toContain("updatePerfil");
    expect(tipos()).not.toContain("inserirNoGrupo");
  });

  it("se nao da para ler os grupos, recusa antes de criar a conta", async () => {
    resultados.lerChecklists = { data: null, error: { message: "timeout" } };

    const estado = await salvarUsuario({}, formulario(CRIAR));

    expect(estado.erro).toBeTruthy();
    expect(tipos()).not.toContain("createUser");
  });

  it("se nao entra no grupo, desfaz a conta em vez de deixa-la sem checklist", async () => {
    resultados.lerChecklists = { data: checklists([19]), error: null };
    resultados.inserirNoGrupo = { error: { message: "falha" } };

    const estado = await salvarUsuario({}, formulario(CRIAR));

    expect(estado.erro).toBeTruthy();
    expect(primeira("deleteUser")?.args[0]).toBe("novo-id");
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it("um checklist liberado so a outro grupo nao desliga a regra, e metade nao e maioria", () => {
    expect(gruposQueLiberamOsChecklists(checklists([19], [19], [19], [20]))).toEqual([19]);
    expect(gruposQueLiberamOsChecklists(checklists([19], [20]))).toEqual([]);
    expect(gruposQueLiberamOsChecklists([])).toEqual([]);
  });
});
