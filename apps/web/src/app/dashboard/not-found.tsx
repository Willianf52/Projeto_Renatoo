import { ConteudoDo404 } from "@/components/nao-encontrada/ConteudoDo404";

/**
 * 404 de dentro do portal (30/11/2026): aparece dentro do layout do painel,
 * com o menu lateral e o cabecalho, em vez de jogar a pessoa numa tela solta
 * como se tivesse saido do sistema. Responde tanto ao endereco que nao existe
 * (`[...nao-encontrada]/page.tsx`) quanto ao `notFound()` de qualquer tela.
 */
export default function DashboardNotFound() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="w-full max-w-lg rounded-lg bg-brand-surface px-6 py-12 shadow-sm">
        <ConteudoDo404 destino="/dashboard/principal" rotuloDoDestino="Ir para a Página Principal" />
      </div>
    </div>
  );
}
