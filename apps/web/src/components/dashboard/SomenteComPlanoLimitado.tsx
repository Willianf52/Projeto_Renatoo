import { redirect } from "next/navigation";
import { Suspense } from "react";
import { usoDaInstalacao } from "@/lib/plano-da-instalacao";

/**
 * Portao da tela "Plano e Uso": na instalacao com o plano Ilimitado (0136) ela
 * nao existe, nem digitando o endereco. Com o plano ilegivel a tela abre e
 * mostra o aviso dela, em vez de mandar embora quem veio ver o plano.
 *
 * O `await` fica atras do <Suspense>, como no `SomenteGestor`.
 */
export function SomenteComPlanoLimitado({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <Portao>{children}</Portao>
    </Suspense>
  );
}

async function Portao({ children }: { children: React.ReactNode }) {
  if ((await usoDaInstalacao())?.ilimitado) {
    redirect("/dashboard/principal");
  }
  return children;
}
