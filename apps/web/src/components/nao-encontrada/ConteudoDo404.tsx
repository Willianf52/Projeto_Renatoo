import { Button } from "@/components/Button";

/**
 * O miolo das duas paginas de "nao encontrada" (30/11/2026): a de fora do
 * portal (`app/not-found.tsx`, sobre o fundo do login) e a de dentro
 * (`app/dashboard/not-found.tsx`, com o menu lateral). Mesmo texto e mesmos
 * botoes nas duas; muda so a moldura.
 *
 * "Ir para o portal" leva a Pagina Principal: com sessao, abre direto; sem
 * sessao, o middleware manda ao login e devolve a pessoa para la depois
 * (`redirectTo`). O "/" mostraria o login mesmo para quem ja entrou.
 *
 * O Suporte e o mesmo do menu (`NEXT_PUBLIC_URL_SUPORTE`); sem a variavel, o
 * botao some em vez de virar link morto.
 */
export function ConteudoDo404({ destino, rotuloDoDestino }: { destino: string; rotuloDoDestino: string }) {
  const suporte = process.env.NEXT_PUBLIC_URL_SUPORTE?.trim();
  const temSuporte = suporte !== undefined && /^https:\/\/\S+$/.test(suporte);

  return (
    <div className="flex flex-col items-center text-center">
      <p
        aria-hidden="true"
        className="animate-fade-in-up bg-gradient-to-br from-brand-green to-sky-400 bg-clip-text text-7xl font-extrabold leading-none tracking-tight text-transparent sm:text-8xl"
        style={{ fontFamily: "var(--font-outfit), var(--font-inter), sans-serif" }}
      >
        404
      </p>

      <div className="mt-5 animate-fade-in-up" style={{ animationDelay: "80ms" }}>
        <h1 className="text-xl font-bold tracking-tight text-white">Página não encontrada</h1>
        <p className="mt-2 max-w-sm text-sm text-brand-muted">
          O endereço que você acessou não existe ou foi movido. Confira o link ou volte para o portal.
        </p>
      </div>

      <div
        className="mt-7 flex flex-wrap items-center justify-center gap-3 animate-fade-in-up"
        style={{ animationDelay: "160ms" }}
      >
        <Button href={destino}>{rotuloDoDestino}</Button>
        {temSuporte && (
          <a
            href={suporte}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center rounded-md border border-slate-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:border-brand-green hover:text-brand-green"
          >
            Falar com o suporte
          </a>
        )}
      </div>
    </div>
  );
}
