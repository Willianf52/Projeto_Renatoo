"use client";

import { useActionState, useRef } from "react";
import { Button } from "@/components/Button";
import { CopyIcon, XIcon } from "@/components/dashboard/icons";
import { CLASSES_DO_TOM, HOVER_DO_TOM } from "@/components/dashboard/tons-de-acao";
import { duplicarSite, type EstadoDaCopia } from "./actions";

/**
 * Duplicar de uma linha do Site/Planta, como no antigo (18/12/2026): abre a
 * janela "Duplicar Site/Planta" com a "Cópia completa", que cria a copia na
 * hora (ver `duplicarSite`).
 */
export function BotaoDuplicarSite({ siteId, nome }: { siteId: number; nome: string }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [estado, formAction, enviando] = useActionState<EstadoDaCopia, FormData>(duplicarSite, {});
  const idDoTitulo = `duplicar-site-${siteId}`;

  return (
    <>
      <button
        type="button"
        onClick={() => dialogo.current?.showModal()}
        title={`Duplicar o cadastro de ${nome}`}
        aria-label={`Duplicar o cadastro de ${nome}`}
        className={`flex h-8 w-8 items-center justify-center rounded-md transition-all duration-200 active:scale-[0.97] ${CLASSES_DO_TOM.neutro} ${HOVER_DO_TOM.neutro}`}
      >
        <CopyIcon className="h-4 w-4" />
      </button>

      <dialog
        ref={dialogo}
        aria-labelledby={idDoTitulo}
        className="m-auto w-[calc(100%-2rem)] max-w-lg whitespace-normal rounded-lg border border-slate-800 bg-brand-surface p-0 text-left text-white shadow-xl backdrop:bg-brand-navy/70"
      >
        <form action={formAction}>
          <input type="hidden" name="id" value={siteId} />

          <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
            <h2 id={idDoTitulo} className="text-sm font-semibold">
              Duplicar Site/Planta
            </h2>
            <button
              type="button"
              aria-label="Fechar"
              onClick={() => dialogo.current?.close()}
              className="rounded-md p-1 text-brand-muted hover:bg-slate-800 hover:text-white"
            >
              <XIcon className="h-5 w-5" />
            </button>
          </div>

          <div className="space-y-3 px-5 py-4 text-sm">
            <h3 className="font-semibold">Cópia completa</h3>
            <p>
              O novo registro é criado copiando todos os campos do registro original, tendo o campo &quot;Nome do
              Site&quot; e &quot;Nome abreviado do site&quot; acrescentado do sufixo &quot;cópia&quot;.
            </p>
            {estado.erro && (
              <p role="alert" className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-red-300">
                {estado.erro}
              </p>
            )}
            <Button type="submit" loading={enviando} disabled={enviando}>
              Cópia Completa
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
