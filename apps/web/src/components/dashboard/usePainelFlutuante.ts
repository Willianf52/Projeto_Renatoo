"use client";

import { RefObject, useLayoutEffect, useRef } from "react";

const FOLGA = 4;
const MARGEM = 8;

type Retangulo = { left: number; top: number; bottom: number };
type Tamanho = { largura: number; altura: number };

/**
 * Onde o painel abre: embaixo do campo; sem espaco embaixo, em cima; sem
 * espaco nos dois, encostado na borda da janela. Nunca sai pela direita.
 */
export function posicaoDoPainel(campo: Retangulo, painel: Tamanho, janela: Tamanho): { left: number; top: number } {
  const left = Math.max(MARGEM, Math.min(campo.left, janela.largura - painel.largura - MARGEM));

  const embaixo = campo.bottom + FOLGA;
  if (embaixo + painel.altura <= janela.altura - MARGEM) return { left, top: embaixo };

  const emCima = campo.top - FOLGA - painel.altura;
  if (emCima >= MARGEM) return { left, top: emCima };

  return { left, top: Math.max(MARGEM, janela.altura - painel.altura - MARGEM) };
}

/**
 * Abre o painel de um campo (calendario, hora, lista) por cima da pagina
 * inteira (23/12/2026). Com `absolute`, os quadros com `overflow-hidden`
 * cortavam o painel: na Nova meta o calendario abria escondido, e nos
 * relatorios sem dados as listas tambem.
 *
 * Usa a camada de cima do navegador (`popover`), que nenhum `overflow` corta e
 * nenhum `z-index` cobre. O painel continua filho do campo no DOM, entao o
 * formulario e o `useClickOutside` seguem iguais. Num navegador sem `popover`,
 * fica como era: `absolute`, pelas classes do proprio painel.
 *
 * `larguraDoCampo`: o painel acompanha a largura do campo (as listas).
 */
export function usePainelFlutuante(
  campoRef: RefObject<HTMLElement | null>,
  aberto: boolean,
  larguraDoCampo = false,
): RefObject<HTMLDivElement | null> {
  const painelRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const campo = campoRef.current;
    const painel = painelRef.current;
    if (!aberto || !campo || !painel || typeof painel.showPopover !== "function") return;

    // Entrar na camada de cima esconde o painel por um instante: a caixa de
    // busca, que abre com o cursor, precisa receber o foco de volta.
    const focado = painel.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null;
    painel.setAttribute("popover", "manual");
    // Desfaz o estilo padrao do navegador para `[popover]` (centralizado, com
    // rolagem e cor propria).
    Object.assign(painel.style, {
      position: "fixed",
      right: "auto",
      bottom: "auto",
      margin: "0",
      overflow: "visible",
      color: "inherit",
    });
    painel.showPopover();
    focado?.focus({ preventScroll: true });

    function posicionar() {
      if (!campo || !painel) return;
      const retangulo = campo.getBoundingClientRect();
      if (larguraDoCampo) painel.style.width = `${retangulo.width}px`;
      const { left, top } = posicaoDoPainel(
        retangulo,
        { largura: painel.offsetWidth, altura: painel.offsetHeight },
        { largura: document.documentElement.clientWidth, altura: window.innerHeight },
      );
      painel.style.left = `${left}px`;
      painel.style.top = `${top}px`;
    }

    posicionar();
    // `true`: pega tambem a rolagem de um quadro interno, que nao borbulha.
    window.addEventListener("scroll", posicionar, true);
    window.addEventListener("resize", posicionar);
    // A lista encolhe ao buscar, e o calendario muda de altura com o conteudo.
    const observador = new ResizeObserver(posicionar);
    observador.observe(painel);
    return () => {
      window.removeEventListener("scroll", posicionar, true);
      window.removeEventListener("resize", posicionar);
      observador.disconnect();
    };
  }, [aberto, campoRef, larguraDoCampo]);

  return painelRef;
}
