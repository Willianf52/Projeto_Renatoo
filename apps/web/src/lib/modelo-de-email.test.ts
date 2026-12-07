import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { montarEmailDeChecklist } from "./emails-de-checklist";
import { montarEmailDeOcorrencia } from "./emails-de-ocorrencia";
import { montarEmailDeMeta } from "./fila-de-emails-de-meta";
import { escapar, montarHtmlDoEmail, textoEmHtml } from "./modelo-de-email";

describe("modelo de e-mail", () => {
  it("escapa o que vem de fora: nome de site nao vira HTML", () => {
    const html = montarHtmlDoEmail({
      selo: { texto: "Conforme", tom: "verde" },
      titulo: "Inspeção em <script>alert(1)</script>",
      campos: [{ rotulo: "Local", valor: 'Posto "A" & <b>B</b>' }],
      motivo: "teste",
    });
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("Posto &quot;A&quot; &amp; &lt;b&gt;B&lt;/b&gt;");
  });

  it("leva o logo hospedado, o botao com o link e o rodape", () => {
    const html = montarHtmlDoEmail({
      selo: { texto: "Conforme", tom: "verde" },
      titulo: "T",
      botao: { texto: "Ver no portal", link: "https://portal.test/x?a=1&b=2" },
      motivo: "Você recebe por ser gestor.",
    });
    expect(html).toContain('src="https://portalupservicos.com.br/logo-up-servicos.png"');
    expect(html).toContain('href="https://portal.test/x?a=1&amp;b=2"');
    expect(html).toContain("Não responda este e-mail");
    expect(html).toContain("Você recebe por ser gestor.");
  });

  it("link que nao e http(s) nao vira botao", () => {
    const html = montarHtmlDoEmail({
      selo: { texto: "x", tom: "azul" },
      titulo: "T",
      botao: { texto: "Abrir", link: "javascript:alert(1)" },
      motivo: "m",
    });
    expect(html).not.toContain("javascript:");
  });

  it("campo vazio some da tabela", () => {
    const html = montarHtmlDoEmail({
      selo: { texto: "x", tom: "azul" },
      titulo: "T",
      campos: [
        { rotulo: "Nota", valor: null },
        { rotulo: "Local", valor: "Posto" },
      ],
      motivo: "m",
    });
    expect(html).not.toContain(">Nota<");
    expect(html).toContain(">Local<");
  });

  it("texto livre: linhas viram paragrafos e '- item' vira lista", () => {
    const html = textoEmHtml("Ana:\n  - Posto: 0 de 1\n  - Loja: 1 de 2\n\nFim.");
    expect(html).toContain("<p");
    expect(html.match(/<li/g)).toHaveLength(2);
    expect(html).toContain("Fim.");
  });

  it("escapar cobre os cinco caracteres", () => {
    expect(escapar(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  });

  it("nenhum travessao no texto fixo do modelo", () => {
    const html = montarHtmlDoEmail({ selo: { texto: "x", tom: "azul" }, titulo: "T", motivo: "m" });
    expect(html).not.toMatch(/[—–]/);
  });
});

describe("cada e-mail sai com as duas versoes", () => {
  it("checklist", () => {
    const e = montarEmailDeChecklist({
      tipo: "CONSULTORIA",
      modelo: "Padrão",
      site: "Posto Central",
      funcionario: "Ana Souza",
      enviadoEm: "2026-12-07T17:32:00Z",
      naoConformidades: 1,
      nota: 80,
      motivo: null,
      link: "https://portal.test/c/1",
      comPdf: true,
    });
    expect(e.texto).toContain("Posto Central");
    expect(e.html).toContain("Inspeção realizada em Posto Central");
    expect(e.html).toContain("1 não conformidade");
    expect(e.html).toContain("O PDF do checklist está anexado");
  });

  it("ocorrencia", () => {
    const e = montarEmailDeOcorrencia({
      motivo: "ABERTURA",
      numero: 3,
      ano: 2026,
      evento: "Porta aberta",
      site: "Posto Central",
      abertaEm: "2026-12-07T17:32:00Z",
      pergunta: "Porta fechada?",
      resposta: "NAO",
      observacao: "Sem cadeado",
      textoDoAndamento: null,
      link: "https://portal.test/o/3",
    });
    expect(e.html).toContain("Evento nº 3/2026: Porta aberta");
    expect(e.html).toContain("Não conforme");
    expect(e.html).toContain("Sem cadeado");
  });

  it("meta e alerta do vigia", () => {
    const meta = montarEmailDeMeta({ assunto: "Metas", corpo: "Ana:\n  - Posto: 0 de 1", origem: "https://portal.test", tipo: "META" });
    expect(meta.html).toContain("Meta de visitas");
    expect(meta.html).toContain("/dashboard/inspecoes/relatorios/cumprimento-de-metas");
    const alerta = montarEmailDeMeta({
      assunto: "Alerta do sistema: Resumo do dia 07/12: tudo certo",
      corpo: "Tudo certo.",
      origem: "https://portal.test",
      tipo: "ALERTA",
    });
    expect(alerta.html).toContain("Vigia do sistema");
    expect(alerta.html).toContain(">Resumo do dia 07/12: tudo certo<");
  });
});
