import type { Metadata } from "next";
import { BrandLogo, FundoDaEntrada } from "@/components/HeroPanel";
import { LinksLegais } from "@/components/legal/PaginaLegal";
import { ConteudoDo404 } from "@/components/nao-encontrada/ConteudoDo404";
import { tituloDaPagina } from "@/lib/marca";

export const metadata: Metadata = {
  title: tituloDaPagina("Página não encontrada"),
};

/**
 * 404 de fora do portal (personalizado em 30/11/2026): a mesma cena da tela de
 * login (`FundoDaEntrada`, sempre no tema escuro) com o cartao no meio. Dentro
 * de `/dashboard` quem responde e `app/dashboard/not-found.tsx`, que mantem o
 * menu lateral.
 */
export default function RootNotFound() {
  return (
    <div
      data-tema="escuro"
      className="relative isolate flex min-h-screen flex-col items-center justify-center px-6 py-12 text-white"
    >
      <FundoDaEntrada />

      <main className="w-full max-w-md rounded-2xl border border-white/10 bg-brand-surface/75 px-7 py-10 shadow-2xl shadow-black/40 backdrop-blur-md sm:px-10">
        <div className="mb-8 flex justify-center animate-fade-in">
          <BrandLogo size="sm" />
        </div>

        <ConteudoDo404 destino="/dashboard/principal" rotuloDoDestino="Ir para o portal" />

        <LinksLegais className="mt-9 justify-center border-t border-white/10 pt-5" />
      </main>
    </div>
  );
}
