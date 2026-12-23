"use client";

import { useRef, useState } from "react";
import { getInputClasses } from "@/components/FormField";
import { ChevronDownIcon } from "./icons";
import { useClickOutside } from "./useClickOutside";
import { usePainelFlutuante } from "./usePainelFlutuante";

export type OpcaoComBusca = { value: string; label: string };

/**
 * Select de UMA escolha com caixa de busca no topo da lista, como o "Site
 * Superior" do sistema antigo (18/12/2026): clica, abre a lista com o campo de
 * busca e a opcao vazia ("Raiz") em primeiro, digita parte do nome e escolhe.
 * Com 250 sites, um `<select>` comum obrigava a rolar a lista inteira.
 *
 * Vai no `<form>` como um `<input type="hidden">` com o `name` do campo, entao
 * a Server Action le igual ao select de antes.
 */
export function SelectComBusca({
  id,
  name,
  options,
  defaultValue = "",
  value,
  onChange,
  vazio,
  rotuloDaBusca = "Buscar",
}: {
  id: string;
  name: string;
  options: OpcaoComBusca[];
  defaultValue?: string;
  /** Com `value`, quem manda e o pai (UF e Cidade, que o CEP preenche). */
  value?: string;
  onChange?: (valor: string) => void;
  /** Rotulo da opcao vazia, a primeira da lista ("Raiz"). */
  vazio: string;
  rotuloDaBusca?: string;
}) {
  const [valorInterno, setValorInterno] = useState(defaultValue);
  const valor = value ?? valorInterno;
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState("");
  const [ativo, setAtivo] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const listaRef = useRef<HTMLDivElement>(null);
  useClickOutside(containerRef, aberto, () => setAberto(false));
  const painelRef = usePainelFlutuante(containerRef, aberto, true);

  const todas: OpcaoComBusca[] = [{ value: "", label: vazio }, ...options];
  const termo = busca.trim().toLocaleLowerCase("pt-BR");
  const visiveis = termo ? todas.filter((opcao) => opcao.label.toLocaleLowerCase("pt-BR").includes(termo)) : todas;
  const escolhida = todas.find((opcao) => opcao.value === valor) ?? todas[0];

  function abrir() {
    setBusca("");
    setAtivo(Math.max(0, todas.findIndex((opcao) => opcao.value === valor)));
    setAberto(true);
  }

  function escolher(opcao: OpcaoComBusca) {
    setValorInterno(opcao.value);
    onChange?.(opcao.value);
    setAberto(false);
  }

  function rolarAte(indice: number) {
    listaRef.current?.children[indice]?.scrollIntoView({ block: "nearest" });
  }

  return (
    <div
      ref={containerRef}
      className="relative"
      onKeyDown={(evento) => {
        if (evento.key === "Escape") setAberto(false);
      }}
    >
      <input type="hidden" name={name} value={valor} />
      <button
        id={id}
        type="button"
        onClick={() => (aberto ? setAberto(false) : abrir())}
        aria-haspopup="listbox"
        aria-expanded={aberto}
        title={escolhida.label}
        data-campo=""
        className={`${getInputClasses(false)} flex items-center pr-9 text-left`}
      >
        <span className="truncate">{escolhida.label}</span>
      </button>
      <ChevronDownIcon
        className={`pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-muted transition-transform duration-200 ${
          aberto ? "rotate-180" : ""
        }`}
      />

      {aberto && (
        <div ref={painelRef} className="absolute left-0 right-0 top-full z-30 mt-1 rounded-md border border-slate-700 bg-brand-surface shadow-lg">
          <div className="border-b border-slate-800 p-2">
            <input
              type="text"
              value={busca}
              onChange={(evento) => {
                setBusca(evento.target.value);
                setAtivo(0);
              }}
              onKeyDown={(evento) => {
                if (evento.key === "ArrowDown" || evento.key === "ArrowUp") {
                  evento.preventDefault();
                  const proximo = Math.min(
                    visiveis.length - 1,
                    Math.max(0, ativo + (evento.key === "ArrowDown" ? 1 : -1)),
                  );
                  setAtivo(proximo);
                  rolarAte(proximo);
                } else if (evento.key === "Enter") {
                  // Sem isto o Enter enviaria o formulario inteiro.
                  evento.preventDefault();
                  if (visiveis[ativo]) escolher(visiveis[ativo]);
                }
              }}
              aria-label={rotuloDaBusca}
              autoFocus
              className="h-8 w-full rounded border border-slate-800 bg-brand-navy px-2 text-sm text-white outline-none focus:border-brand-green"
            />
          </div>
          <div ref={listaRef} role="listbox" aria-labelledby={id} className="max-h-64 overflow-y-auto p-1">
            {visiveis.length === 0 ? (
              <p className="px-3 py-1.5 text-sm text-brand-muted">Nada encontrado.</p>
            ) : (
              visiveis.map((opcao, indice) => (
                <button
                  key={opcao.value || "vazio"}
                  type="button"
                  role="option"
                  aria-selected={opcao.value === valor}
                  onClick={() => escolher(opcao)}
                  onMouseEnter={() => setAtivo(indice)}
                  className={`block w-full rounded px-2 py-1.5 text-left text-sm text-white transition-colors ${
                    indice === ativo ? "bg-brand-green/20" : ""
                  } ${opcao.value === valor ? "font-semibold" : ""}`}
                >
                  {opcao.label}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
