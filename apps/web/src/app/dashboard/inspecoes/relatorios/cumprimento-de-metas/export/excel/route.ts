import { paraCsv } from "@/lib/csv";
import { podeVerTodaAOperacao } from "@/lib/permissoes";
import { COLUNAS, extrairFiltros, getCumprimento, linhaDaTabela, nomeDoArquivo, periodoValido } from "../../queries";

/** "Exportar para Excel": CSV com os mesmos filtros da tela. */
export async function GET(request: Request) {
  // A tela e da gestao (`layout.tsx`); rota de API nao passa pelo layout.
  if (!(await podeVerTodaAOperacao())) {
    return new Response("Sem permissão.", { status: 403 });
  }
  const filtros = extrairFiltros(Object.fromEntries(new URL(request.url).searchParams));
  if (!periodoValido(filtros)) {
    return new Response("Período inválido: até 366 dias, com a data final depois da inicial.", { status: 400 });
  }
  const { linhas } = await getCumprimento(filtros);

  return new Response(paraCsv(COLUNAS, linhas.map(linhaDaTabela)), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nomeDoArquivo(filtros)}"`,
    },
  });
}
