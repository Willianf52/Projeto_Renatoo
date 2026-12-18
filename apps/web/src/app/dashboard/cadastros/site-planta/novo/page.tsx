import { Suspense } from "react";
import { redirect } from "next/navigation";
import { primeiro } from "../queries";

/**
 * O formulario de site abre dentro da lista desde 18/12/2026, como no antigo.
 * Este endereco ficou para links e favoritos antigos: leva para a lista com o
 * formulario aberto (e o `?duplicar=` de antes vira `?duplicar=` de la).
 *
 * Sem `async` no corpo pelo mesmo motivo das demais paginas (Cache Components):
 * quem le `searchParams` fica dentro do `<Suspense>`.
 */
type SearchParamsPromise = Promise<Record<string, string | string[] | undefined>>;

export default function NovoSitePage({ searchParams }: { searchParams: SearchParamsPromise }) {
  return (
    <Suspense fallback={null}>
      <Redirecionar searchParams={searchParams} />
    </Suspense>
  );
}

async function Redirecionar({ searchParams }: { searchParams: SearchParamsPromise }): Promise<null> {
  const duplicar = Number(primeiro((await searchParams).duplicar));
  redirect(
    Number.isInteger(duplicar) && duplicar > 0
      ? `/dashboard/cadastros/site-planta?duplicar=${duplicar}`
      : "/dashboard/cadastros/site-planta?novo=1",
  );
}
