import { notFound } from "next/navigation";

/**
 * Pega qualquer endereco de `/dashboard/...` que nenhuma tela atende e manda
 * para `app/dashboard/not-found.tsx`. Sem isto, o Next usa o 404 da raiz, que
 * fica fora do layout do painel (sem menu). Rota "pega-tudo": so entra quando
 * nenhuma outra casa, entao nao rouba endereco de tela existente.
 */
export default function PaginaNaoEncontrada() {
  notFound();
}
