import { beforeEach, describe, expect, it, vi } from "vitest";

type ErroSupabase = { code: string } | null;

const { createClientMock, redirectMock, revalidatePathMock, resultados, chamadas, chamadasDosExtras } = vi.hoisted(
  () => {
    const resultados = {
      insert: { error: null as ErroSupabase },
      update: { data: null as { id: number } | null, error: null as ErroSupabase },
      leitura: { data: null as Record<string, unknown> | null, error: null as ErroSupabase },
      extras: { data: [] as { grupo_site_id: number }[], error: null as ErroSupabase },
    };
    // Chamadas em `sites_grupos_extras` (0130), separadas das de `sites`.
    const chamadasDosExtras: Array<{ tipo: string; args: unknown[] }> = [];
    const chamadas: Array<{ tipo: "insert" | "update"; linha: Record<string, unknown> }> = [];

    const createClientMock = vi.fn(async () => ({
      from: (tabela: string) => tabela === "sites_grupos_extras" ? extras() : ({
        select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve(resultados.leitura) }) }),
        insert: (linha: Record<string, unknown>) => {
          chamadas.push({ tipo: "insert", linha });
          return {
            select: () => ({
              single: () =>
                Promise.resolve(
                  resultados.insert.error ? { data: null, error: resultados.insert.error } : { data: { id: 99 }, error: null },
                ),
            }),
          };
        },
        update: (linha: Record<string, unknown>) => {
          chamadas.push({ tipo: "update", linha });
          return {
            eq: () => ({
              select: () => ({ maybeSingle: () => Promise.resolve(resultados.update) }),
            }),
          };
        },
      }),
    }));

    function extras() {
      const apagar = {
        eq: (...args: unknown[]) => {
          chamadasDosExtras.push({ tipo: "delete.eq", args });
          return apagar;
        },
        not: (...args: unknown[]) => {
          chamadasDosExtras.push({ tipo: "delete.not", args });
          return apagar;
        },
        then: (ok: (v: { error: null }) => unknown) => Promise.resolve({ error: null }).then(ok),
      };
      return {
        select: () => ({ eq: () => Promise.resolve(resultados.extras) }),
        delete: () => apagar,
        upsert: (linhas: unknown) => {
          chamadasDosExtras.push({ tipo: "upsert", args: [linhas] });
          return Promise.resolve({ error: null });
        },
      };
    }

    return {
      chamadasDosExtras,
      createClientMock,
      redirectMock: vi.fn(),
      revalidatePathMock: vi.fn(),
      resultados,
      chamadas,
    };
  },
);

vi.mock("@/lib/supabase/server", () => ({ createClient: createClientMock }));
vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));
vi.mock("next/navigation", () => ({ redirect: redirectMock }));

const { criarQrcodeAutomaticoMock } = vi.hoisted(() => ({
  criarQrcodeAutomaticoMock: vi.fn(async (_supabase: unknown, _siteId: number) => ({ ok: true })),
}));
vi.mock("./qrcode-automatico", () => ({ criarQrcodeAutomatico: criarQrcodeAutomaticoMock }));

const { duplicarSite, salvarEmailsDoSite, salvarSite } = await import("./actions");

const LISTAGEM = "/dashboard/cadastros/site-planta";

/** Campos minimos para o formulario passar na validacao. */
const MINIMO = {
  nome: "Agência Centro",
  regional: "SP",
  grupo_site_id: "3",
  sigla: "AC",
  responsavel_id: "e75fb18e-35e4-4a7f-82ec-7ec3b2fed0a3",
  responsavel_perda_id: "e75fb18e-35e4-4a7f-82ec-7ec3b2fed0a3",
  responsavel_prevencao_id: "e75fb18e-35e4-4a7f-82ec-7ec3b2fed0a3",
  uf: "SP",
  cidade: "Campinas",
};

function formulario(campos: Record<string, string>) {
  const dados = new FormData();
  for (const [chave, valor] of Object.entries(campos)) dados.set(chave, valor);
  return dados;
}

beforeEach(() => {
  vi.clearAllMocks();
  chamadas.length = 0;
  chamadasDosExtras.length = 0;
  resultados.extras = { data: [], error: null };
  resultados.insert = { error: null };
  resultados.update = { data: { id: 1 }, error: null };
});

describe("salvarSite", () => {
  describe("validação, antes de chegar ao banco", () => {
    it("recusa nome vazio", async () => {
      const estado = await salvarSite({}, formulario({ ...MINIMO, nome: "   " }));

      expect(estado.erro).toBe("Informe o nome do site.");
      expect(chamadas).toHaveLength(0);
      expect(redirectMock).not.toHaveBeenCalled();
    });

    it("recusa sem grupo de sites", async () => {
      // `grupo_site_id` e `not null` no banco (migration 0003): sem esta
      // checagem o insert falharia com o texto cru do Postgres.
      const estado = await salvarSite({}, formulario({ ...MINIMO, grupo_site_id: "" }));

      expect(estado.erro).toBe("Selecione o grupo de sites.");
      expect(chamadas).toHaveLength(0);
    });

    it("recusa UF que nao tem exatamente duas letras", async () => {
      // `uf` e char(2): um valor maior seria truncado em silencio pelo Postgres
      // e o cadastro sairia com a UF errada.
      const estado = await salvarSite({}, formulario({ ...MINIMO, uf: "RSX" }));

      expect(estado.erro).toContain("exatamente 2 letras");
      expect(chamadas).toHaveLength(0);
    });

    it("devolve o que a pessoa digitou junto do erro", async () => {
      // Sem isto o formulario recarrega vazio e a pessoa redigita tudo.
      const estado = await salvarSite({}, formulario({ ...MINIMO, nome: "", cidade: "Canoas" }));

      expect(estado.valores?.cidade).toBe("Canoas");
    });
  });

  describe("normalização", () => {
    it("cria o site e volta para a listagem", async () => {
      await salvarSite({}, formulario({ ...MINIMO, cidade: "Porto Alegre", uf: "rs" }));

      expect(chamadas).toEqual([
        {
          tipo: "insert",
          linha: expect.objectContaining({
            nome: "Agência Centro",
            grupo_site_id: 3,
            cidade: "Porto Alegre",
            // Minusculas viram maiusculas: `uf` e comparada por igualdade nos
            // relatorios, e "rs" nao casaria com "RS".
            uf: "RS",
            // Campo "status" ausente: ativo por padrao (ver testes abaixo).
            ativo: true,
          }),
        },
      ]);
      expect(revalidatePathMock).toHaveBeenCalledWith(LISTAGEM);
      expect(redirectMock).toHaveBeenCalledWith(`${LISTAGEM}?salvo=1`);
    });

    it("converte campo de texto vazio em null, e nao em string vazia", async () => {
      // "" e um valor; null e "nao informado". A tela distingue os dois.
      await salvarSite({}, formulario({ ...MINIMO, complemento: "  " }));

      const linha = chamadas[0].linha;
      expect(linha.complemento).toBeNull();
    });

    it("recusa status em ':: Selecione ::', como no antigo", async () => {
      const estado = await salvarSite({}, formulario({ ...MINIMO, status: "" }));

      expect(estado.erro).toBe("Selecione o status.");
      expect(chamadas).toHaveLength(0);
    });

    it("recusa sigla em branco, como no antigo", async () => {
      const estado = await salvarSite({}, formulario({ ...MINIMO, sigla: "" }));

      expect(estado.erro).toBe("Informe o nome abreviado do site.");
    });

    it("recusa regional em branco, como no antigo", async () => {
      const estado = await salvarSite({}, formulario({ ...MINIMO, regional: "  " }));

      expect(estado.erro).toBe("Informe a regional.");
      expect(chamadas).toHaveLength(0);
    });

    it("status ausente cai em ativo por padrao", async () => {
      // "status" e um Select, nao um checkbox: sem valor no formulario nao
      // quer dizer "desativado", quer dizer que o campo nao foi tocado.
      await salvarSite({}, formulario(MINIMO));

      expect(chamadas[0].linha.ativo).toBe(true);
    });

    it('status "inativo" desativa o site', async () => {
      await salvarSite({}, formulario({ ...MINIMO, status: "inativo" }));

      expect(chamadas[0].linha.ativo).toBe(false);
    });

    it('status "ativo" mantem o site ativo', async () => {
      await salvarSite({}, formulario({ ...MINIMO, status: "ativo" }));

      expect(chamadas[0].linha.ativo).toBe(true);
    });
  });

  describe("Gerar QRCode Automático", () => {
    it("site novo com a caixa marcada ganha o QR-Code", async () => {
      await salvarSite({}, formulario({ ...MINIMO, gerar_qrcode_automatico: "on" }));

      expect(criarQrcodeAutomaticoMock).toHaveBeenCalledTimes(1);
      expect(criarQrcodeAutomaticoMock.mock.calls[0][1]).toBe(99);
      expect(redirectMock).toHaveBeenCalledWith(`${LISTAGEM}?salvo=1`);
    });

    it("com a caixa desmarcada, nada de QR-Code", async () => {
      await salvarSite({}, formulario(MINIMO));

      expect(criarQrcodeAutomaticoMock).not.toHaveBeenCalled();
    });

    it("editar um site nao gera QR-Code", async () => {
      await salvarSite({}, formulario({ ...MINIMO, id: "1", gerar_qrcode_automatico: "on" }));

      expect(criarQrcodeAutomaticoMock).not.toHaveBeenCalled();
    });

    it("se o QR-Code falhar, avisa que o site ja foi salvo", async () => {
      criarQrcodeAutomaticoMock.mockResolvedValueOnce({ ok: false });

      const estado = await salvarSite({}, formulario({ ...MINIMO, gerar_qrcode_automatico: "on" }));

      expect(estado.erro).toContain("O site foi salvo, mas o QR-Code não foi gerado");
      expect(redirectMock).not.toHaveBeenCalled();
    });
  });

  describe("erros do banco", () => {
    it("traduz nome duplicado", async () => {
      resultados.insert = { error: { code: "23505" } };

      const estado = await salvarSite({}, formulario(MINIMO));

      expect(estado.erro).toBe("Já existe um site com esse nome neste grupo.");
      expect(redirectMock).not.toHaveBeenCalled();
    });

    it("traduz insert barrado pelo RLS", async () => {
      // Mensagem generica faria a pessoa repetir a acao para sempre, porque
      // tentar de novo nao resolve falta de permissao.
      resultados.insert = { error: { code: "42501" } };

      const estado = await salvarSite({}, formulario(MINIMO));

      expect(estado.erro).toBe("Você não tem permissão para cadastrar sites.");
    });

    it("traduz FK apontando para registro que sumiu", async () => {
      resultados.insert = { error: { code: "23503" } };

      const estado = await salvarSite({}, formulario(MINIMO));

      expect(estado.erro).toContain("não existe mais");
    });
  });

  describe("edição", () => {
    it("atualiza quando o id vem no formulario", async () => {
      await salvarSite({}, formulario({ ...MINIMO, id: "42" }));

      expect(chamadas[0].tipo).toBe("update");
      expect(redirectMock).toHaveBeenCalledWith(`${LISTAGEM}?salvo=1`);
    });

    it("recusa id que nao e inteiro", async () => {
      const estado = await salvarSite({}, formulario({ ...MINIMO, id: "abc" }));

      expect(estado.erro).toBe("Registro inválido.");
      expect(chamadas).toHaveLength(0);
    });

    /**
     * UPDATE barrado pelo RLS nao devolve erro, devolve zero linhas alteradas.
     * Sem conferir isso, quem nao tem permissao veria sucesso e voltaria para
     * a listagem com o registro intacto.
     */
    it("avisa quando o update nao alterou linha nenhuma", async () => {
      resultados.update = { data: null, error: null };

      const estado = await salvarSite({}, formulario({ ...MINIMO, id: "42" }));

      expect(estado.erro).toContain("não tem permissão para editar este site");
      expect(redirectMock).not.toHaveBeenCalled();
    });
  });
});

/** Campos da migration 0021. */
describe("endereço, hierarquia e códigos", () => {
  it("grava os campos novos", async () => {
    await salvarSite(
      {},
      formulario({
        ...MINIMO,
        cep: "90000-000",
        endereco: "Av. Ipiranga",
        numero: "s/n",
        bairro: "Centro",
        complemento: "Sala 2",
        pais: "Brasil",
        raio_metros: "150",
        cod_cliente: "C-1",
        cod_posto: "P-9",
        filial: "F-3",
        info_adicional_1: "um",
        info_adicional_2: "dois",
      }),
    );

    expect(chamadas.find((c) => c.tipo === "insert")?.linha).toMatchObject({
      cep: "90000-000",
      endereco: "Av. Ipiranga",
      // Texto e nao inteiro: "s/n" e numero de porta legitimo.
      numero: "s/n",
      bairro: "Centro",
      complemento: "Sala 2",
      raio_metros: 150,
      cod_cliente: "C-1",
      cod_posto: "P-9",
      filial: "F-3",
      info_adicional_1: "um",
      info_adicional_2: "dois",
    });
  });

  it("campo em branco vira null, e nao string vazia", async () => {
    await salvarSite({}, formulario(MINIMO));

    expect(chamadas.find((c) => c.tipo === "insert")?.linha).toMatchObject({
      cep: null,
      endereco: null,
      site_superior_id: null,
      raio_metros: null,
    });
  });

  /** `pais` e `not null default 'Brasil'`: em branco cai no default em vez de
   * virar erro por algo que ninguem digitou. */
  it("país em branco cai em Brasil", async () => {
    await salvarSite({}, formulario({ ...MINIMO, pais: "" }));

    expect(chamadas.find((c) => c.tipo === "insert")?.linha).toMatchObject({ pais: "Brasil" });
  });

  it("grava os e-mails de eventos em minúsculas e sem repetidos", async () => {
    await salvarSite(
      {},
      formulario({ ...MINIMO, emails_eventos: "Contato@Cliente.com.br; gerente@cliente.com.br\ncontato@cliente.com.br" }),
    );

    expect(chamadas.find((c) => c.tipo === "insert")?.linha).toMatchObject({
      emails_eventos: ["contato@cliente.com.br", "gerente@cliente.com.br"],
    });
  });

  it("sem e-mails de eventos grava lista vazia", async () => {
    await salvarSite({}, formulario(MINIMO));

    expect(chamadas.find((c) => c.tipo === "insert")?.linha).toMatchObject({ emails_eventos: [] });
  });

  it("recusa e-mail de eventos inválido", async () => {
    const estado = await salvarSite({}, formulario({ ...MINIMO, emails_eventos: "contato@cliente, sem-arroba" }));

    expect(estado.erro).toBe("E-mail inválido: contato@cliente");
    expect(chamadas).toHaveLength(0);
  });

  it("grava os campos da 0082 e recusa data, dias e tipo de intervenção tortos", async () => {
    const pessoa = "e0530000-0000-0000-0000-000000000009";
    const fd = formulario({
      ...MINIMO,
      emails_checklist: "Checklist@Cliente.com.br",
      tipo_intervencao: "CADEADO_BLUETOOTH",
      data_instalacao: "2026-10-01",
      dias_instalacao: "15",
    });
    fd.append("notificar_eventos", pessoa);
    await salvarSite({}, fd);
    expect(chamadas.find((c) => c.tipo === "insert")?.linha).toMatchObject({
      emails_checklist: ["checklist@cliente.com.br"],
      notificar_eventos: [pessoa],
      tipo_intervencao: "CADEADO_BLUETOOTH",
      data_instalacao: "2026-10-01",
      dias_instalacao: 15,
      data_desinstalacao: null,
    });

    const tortos: Record<string, string>[] = [
      { data_instalacao: "2026-02-30" },
      { dias_instalacao: "-1" },
      { tipo_intervencao: "DRONE" },
    ];
    for (const torto of tortos) {
      const estado = await salvarSite({}, formulario({ ...MINIMO, ...torto }));
      expect(estado.erro, JSON.stringify(torto)).toBeTruthy();
    }
  });

  it("recusa raio negativo, que o banco aceitaria", async () => {
    const estado = await salvarSite({}, formulario({ ...MINIMO, raio_metros: "-5" }));

    expect(estado.erro).toBe("O raio não pode ser negativo.");
    expect(chamadas).toHaveLength(0);
  });

  it("recusa raio que não é inteiro", async () => {
    const estado = await salvarSite({}, formulario({ ...MINIMO, raio_metros: "12,5" }));

    expect(estado.erro).toContain("número inteiro");
    expect(chamadas).toHaveLength(0);
  });

  /**
   * A constraint da 0021 tambem barra, mas la a mensagem seria o texto cru do
   * Postgres. O select da tela ja exclui o proprio site; isto cobre o POST
   * montado a mao.
   */
  it("recusa o site apontar para si mesmo como superior", async () => {
    const estado = await salvarSite(
      {},
      formulario({ ...MINIMO, id: "42", site_superior_id: "42" }),
    );

    expect(estado.erro).toBe("Um site não pode ser superior de si mesmo.");
    expect(chamadas).toHaveLength(0);
  });

  it("aceita outro site como superior", async () => {
    await salvarSite({}, formulario({ ...MINIMO, id: "42", site_superior_id: "7" }));

    expect(chamadas.find((c) => c.tipo === "update")?.linha).toMatchObject({
      site_superior_id: 7,
    });
  });

  it("recusa texto longo demais nos campos de endereço", async () => {
    const estado = await salvarSite({}, formulario({ ...MINIMO, bairro: "x".repeat(101) }));

    expect(estado.erro).toBe("O bairro deve ter no máximo 100 caracteres.");
    expect(chamadas).toHaveLength(0);
  });

  it("checkbox ausente vira false; presente vira true", async () => {
    await salvarSite({}, formulario({ ...MINIMO, recebe_visita: "on" }));

    expect(chamadas.find((c) => c.tipo === "insert")?.linha).toMatchObject({
      recebe_visita: true,
      gerar_qrcode_automatico: false,
      gerar_registro_coletas: false,
    });
  });
});

/** Coordenadas (migration 0025) -- de volta apos a remocao da 0022. */
describe("latitude e longitude", () => {
  it("em branco vira null", async () => {
    await salvarSite({}, formulario(MINIMO));

    expect(chamadas.find((c) => c.tipo === "insert")?.linha).toMatchObject({
      latitude: null,
      longitude: null,
    });
  });

  it("grava valores validos", async () => {
    await salvarSite(
      {},
      formulario({ ...MINIMO, latitude: "-30.0346", longitude: "-51.2177" }),
    );

    expect(chamadas.find((c) => c.tipo === "insert")?.linha).toMatchObject({
      latitude: -30.0346,
      longitude: -51.2177,
    });
  });

  it("aceita virgula decimal, como o teclado numerico em pt-BR produz", async () => {
    await salvarSite({}, formulario({ ...MINIMO, latitude: "-30,0346" }));

    expect(chamadas.find((c) => c.tipo === "insert")?.linha).toMatchObject({ latitude: -30.0346 });
  });

  it("recusa latitude fora do intervalo -90..90", async () => {
    const estado = await salvarSite({}, formulario({ ...MINIMO, latitude: "91" }));

    expect(estado.erro).toBe("A latitude deve estar entre -90 e 90.");
    expect(chamadas).toHaveLength(0);
  });

  it("recusa longitude fora do intervalo -180..180", async () => {
    const estado = await salvarSite({}, formulario({ ...MINIMO, longitude: "181" }));

    expect(estado.erro).toBe("A longitude deve estar entre -180 e 180.");
    expect(chamadas).toHaveLength(0);
  });

  it("recusa texto que nao e numero", async () => {
    const estado = await salvarSite({}, formulario({ ...MINIMO, latitude: "abc" }));

    expect(estado.erro).toBe("A latitude deve ser um número.");
    expect(chamadas).toHaveLength(0);
  });
});

describe("duplicarSite (Cópia completa)", () => {
  it("copia tudo e poe ' cópia' no nome e na sigla, como no antigo", async () => {
    resultados.leitura = { data: { nome: "RAFARD", sigla: "RAF", grupo_site_id: 3, uf: "SP" }, error: null };
    const dados = new FormData();
    dados.set("id", "7");

    await duplicarSite({}, dados);

    expect(chamadas[0]).toEqual({
      tipo: "insert",
      linha: { nome: "RAFARD cópia", sigla: "RAF cópia", grupo_site_id: 3, uf: "SP" },
    });
    expect(redirectMock).toHaveBeenCalledWith(`${LISTAGEM}?salvo=1`);
  });

  it("site que sumiu nao cria nada", async () => {
    resultados.leitura = { data: null, error: null };
    const dados = new FormData();
    dados.set("id", "7");

    const estado = await duplicarSite({}, dados);

    expect(estado.erro).toBe("O site não existe mais. Recarregue a página.");
    expect(chamadas).toHaveLength(0);
  });
});

describe("salvarEmailsDoSite (linha de e-mails)", () => {
  const dados = (campos: Record<string, string>) => {
    const fd = new FormData();
    fd.set("id", "7");
    for (const [chave, valor] of Object.entries(campos)) fd.set(chave, valor);
    return fd;
  };

  it("grava os 5 contatos de uma vez, sem repetidos e em minusculas", async () => {
    resultados.update = { data: { id: 7 }, error: null };

    const estado = await salvarEmailsDoSite(
      {},
      dados({
        emails_ocorrencias: "A@x.com; a@x.com",
        emails_checklist: "c@x.com",
        emails_eventos: "",
        emails_fieldlab: "f@x.com",
        celulares_sms: "11999999999, 1133334444",
      }),
    );

    expect(estado).toEqual({ ok: true });
    expect(chamadas[0]).toEqual({
      tipo: "update",
      linha: {
        emails_ocorrencias: ["a@x.com"],
        emails_checklist: ["c@x.com"],
        emails_eventos: [],
        emails_fieldlab: ["f@x.com"],
        celulares_sms: ["11999999999", "1133334444"],
      },
    });
  });

  it("recusa celular com mascara ou sem DDD", async () => {
    const estado = await salvarEmailsDoSite({}, dados({ celulares_sms: "(11) 99999-9999" }));

    expect(estado.erro).toMatch(/^Celular inválido/);
    expect(chamadas).toHaveLength(0);
  });

  it("recusa e-mail invalido", async () => {
    const estado = await salvarEmailsDoSite({}, dados({ emails_fieldlab: "sem-arroba" }));

    expect(estado.erro).toBe("E-mail inválido: sem-arroba");
    expect(chamadas).toHaveLength(0);
  });

  it("avisa quando o RLS nao deixa gravar", async () => {
    resultados.update = { data: null, error: null };

    const estado = await salvarEmailsDoSite({}, dados({}));

    expect(estado.erro).toBe("Sem permissão ou o site não existe mais.");
  });
});

describe("grupos de sites: principal + extras (0130)", () => {
  const comGrupos = (grupos: string[], principalAtual = "") => {
    const dados = formulario({ ...MINIMO, grupo_site_id: "", grupo_principal: principalAtual });
    for (const grupo of grupos) dados.append("grupos_site", grupo);
    return dados;
  };

  it("site novo: o primeiro marcado e o principal, os outros viram extras", async () => {
    await salvarSite({}, comGrupos(["5", "8", "9"]));

    expect(chamadas[0].linha.grupo_site_id).toBe(5);
    expect(chamadasDosExtras).toContainEqual({
      tipo: "upsert",
      args: [[{ site_id: 99, grupo_site_id: 8 }, { site_id: 99, grupo_site_id: 9 }]],
    });
  });

  it("na edicao, o principal atual continua se ainda estiver marcado", async () => {
    const dados = comGrupos(["3", "7"], "7");
    dados.set("id", "1");

    await salvarSite({}, dados);

    expect(chamadas[0].linha.grupo_site_id).toBe(7);
    expect(chamadasDosExtras).toContainEqual({ tipo: "delete.not", args: ["grupo_site_id", "in", "(3)"] });
  });

  it("sem grupo nenhum marcado, recusa", async () => {
    const estado = await salvarSite({}, comGrupos([]));

    expect(estado.erro).toBe("Selecione o grupo de sites.");
    expect(chamadas).toHaveLength(0);
  });

  it("so o principal: apaga os extras que havia e nao inclui nenhum", async () => {
    await salvarSite({}, comGrupos(["5"]));

    expect(chamadasDosExtras.some((c) => c.tipo === "upsert")).toBe(false);
    expect(chamadasDosExtras).toContainEqual({ tipo: "delete.eq", args: ["site_id", 99] });
  });
});
