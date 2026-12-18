import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { idNaUrl } from "@/lib/id-na-url";

/**
 * O formulario de site abre dentro da lista desde 18/12/2026, como no antigo.
 * Este endereco ficou para links e favoritos antigos: leva para a lista com o
 * formulario de editar aberto. Ver `site-planta/novo/page.tsx`.
 */
export default function EditarSitePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={null}>
      <Redirecionar params={params} />
    </Suspense>
  );
}

async function Redirecionar({ params }: { params: Promise<{ id: string }> }): Promise<null> {
  const id = idNaUrl((await params).id);
  if (id === null) notFound();
  redirect(`/dashboard/cadastros/site-planta?editar=${id}`);
}
