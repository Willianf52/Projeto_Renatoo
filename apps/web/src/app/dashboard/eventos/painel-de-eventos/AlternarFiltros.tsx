"use client";

import { useState } from "react";
import { FilterIcon } from "@/components/dashboard/icons";
import { CLASSES_DO_TOM, HOVER_DO_TOM } from "@/components/dashboard/tons-de-acao";

/**
 * Botao de funil do Painel de Eventos (dono, 16/12/2026), como no sistema de
 * referencia: os filtros ficam fechados e o funil abre e fecha. Mostra e
 * esconde o formulario pelo `id`, sem recarregar a tela. O servidor decide o
 * estado inicial: aberto quando algum filtro esta na URL, para quem filtrou
 * ver o que esta filtrando.
 */
export function AlternarFiltros({ alvo, abertoNoInicio }: { alvo: string; abertoNoInicio: boolean }) {
  const [aberto, setAberto] = useState(abertoNoInicio);

  function alternar() {
    const formulario = document.getElementById(alvo);
    if (!formulario) return;
    const proximo = !aberto;
    formulario.hidden = !proximo;
    setAberto(proximo);
  }

  const titulo = aberto ? "Esconder filtros" : "Mostrar filtros";
  return (
    <button
      type="button"
      onClick={alternar}
      title={titulo}
      aria-label={titulo}
      aria-controls={alvo}
      aria-expanded={aberto}
      className={`flex h-8 w-8 items-center justify-center rounded-md transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-green focus-visible:ring-offset-2 focus-visible:ring-offset-brand-surface active:scale-[0.97] ${CLASSES_DO_TOM.neutro} ${HOVER_DO_TOM.neutro}`}
    >
      <FilterIcon className="h-4 w-4" />
    </button>
  );
}
