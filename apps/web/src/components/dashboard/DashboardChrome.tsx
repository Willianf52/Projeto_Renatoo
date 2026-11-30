"use client";

import { useState } from "react";
import { ToastProvider } from "@/components/Toast";
import { DashboardNavbar } from "./DashboardNavbar";
import { DashboardSidebar } from "./DashboardSidebar";

export function DashboardChrome({
  identidadeNavbar,
  saudacaoSidebar,
  rodape,
  organization,
  children,
}: {
  identidadeNavbar: React.ReactNode;
  saudacaoSidebar: React.ReactNode;
  rodape: React.ReactNode;
  organization: string;
  children: React.ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // Tela grande: o mesmo botao recolhe o menu lateral, como no sistema de
  // referencia (06/11/2026), e a tabela ganha a largura dele. So enquanto o
  // painel esta aberto -- recarregar a pagina traz o menu de volta.
  const [recolhido, setRecolhido] = useState(false);

  const alternarMenu = () => {
    if (window.matchMedia("(min-width: 1024px)").matches) setRecolhido((atual) => !atual);
    else setSidebarOpen((open) => !open);
  };

  return (
    <ToastProvider>
      <div data-densidade="compacta" className="min-h-screen bg-brand-navy print:bg-branco">
        {/* "Pular para o conteudo" (acessibilidade, 30/11/2026): invisivel ate
            receber o foco do teclado. Sem ele, quem usa so o teclado passava
            por ~16 itens do topo e do menu em cada tela (WCAG 2.4.1). */}
        <a
          href="#conteudo"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-brand-green focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-sobre-verde focus:shadow-lg print:hidden"
        >
          Pular para o conteúdo
        </a>
        {/* print:hidden direto no <header>, nao num <div> em volta: um wrapper
            sem altura propria fica do tamanho exato do header (h-16) -- e um
            elemento sticky so tem folga pra "grudar" dentro dos limites do
            proprio container. Com o container do tamanho exato do header, essa
            folga e zero: ele se comporta como static desde o primeiro pixel de
            rolagem. A sidebar abaixo nao tem este problema porque o wrapper
            dela e filho de um `flex` e estica para a altura da linha inteira. */}
        <DashboardNavbar
          identidade={identidadeNavbar}
          organization={organization}
          onToggleSidebar={alternarMenu}
          menuRecolhido={recolhido}
        />

        <div className="flex">
          <div className={`print:hidden ${recolhido ? "lg:hidden" : ""}`}>
            <DashboardSidebar
              saudacao={saudacaoSidebar}
              mobileOpen={sidebarOpen}
              onCloseMobile={() => setSidebarOpen(false)}
            />
          </div>

          {/* `tabIndex={-1}`: o atalho acima leva o foco para ca, e o proximo Tab
              segue para o primeiro controle da tela. */}
          <main
            id="conteudo"
            tabIndex={-1}
            className="flex min-w-0 flex-1 flex-col p-4 outline-none sm:p-6 lg:p-8 print:p-0"
          >
            <div className="flex-1">{children}</div>
            {rodape}
          </main>
        </div>
      </div>
    </ToastProvider>
  );
}
