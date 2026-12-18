"use client";

import { useActionState } from "react";
import { Button } from "@/components/Button";
import { getInputClasses } from "@/components/FormField";
import { salvarEmailsDoSite, type EstadoDosEmails } from "./actions";

/** Os 5 campos da linha de e-mails do antigo (18/12/2026), na mesma ordem. */
const CAMPOS = [
  { nome: "emails_ocorrencias", rotulo: "E-mails Ocorrências" },
  { nome: "emails_checklist", rotulo: "E-mails Checklists / ChecklistLabs" },
  { nome: "emails_eventos", rotulo: "E-mails Eventos" },
  { nome: "emails_fieldlab", rotulo: "E-mails FieldLab" },
  { nome: "celulares_sms", rotulo: "Celulares SMS (ex. 11999999999)" },
] as const;

export type ContatosDoSite = Record<(typeof CAMPOS)[number]["nome"], string[]>;

/**
 * Linha que abre embaixo do site na lista, como no antigo: os cinco contatos
 * separados por virgula, salvos de uma vez. `lugar` so separa os ids: a mesma
 * linha aparece na tabela (computador) e no cartao (celular).
 */
export function LinhaDeEmailsDoSite({
  siteId,
  contatos,
  lugar,
}: {
  siteId: number;
  contatos: ContatosDoSite;
  lugar: "tabela" | "cartao";
}) {
  const [estado, formAction, enviando] = useActionState<EstadoDosEmails, FormData>(salvarEmailsDoSite, {});

  return (
    <form action={formAction} className="space-y-3 whitespace-normal">
      <input type="hidden" name="id" value={siteId} />
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
        {CAMPOS.map((campo) => {
          const id = `${campo.nome}-${siteId}-${lugar}`;
          return (
            <div key={campo.nome}>
              <label htmlFor={id} className="mb-1.5 block text-xs font-semibold text-white">
                {campo.rotulo}
              </label>
              <input
                id={id}
                name={campo.nome}
                type="text"
                defaultValue={contatos[campo.nome].join(", ")}
                className={getInputClasses(false)}
              />
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-end gap-3">
        {estado.erro && (
          <p role="alert" className="text-sm text-red-300">
            {estado.erro}
          </p>
        )}
        {estado.ok && !enviando && (
          <p role="status" className="text-sm text-brand-green">
            Salvo.
          </p>
        )}
        <Button type="submit" loading={enviando} disabled={enviando} className="w-full sm:w-36">
          {enviando ? "Salvando..." : "Salvar"}
        </Button>
      </div>
    </form>
  );
}
