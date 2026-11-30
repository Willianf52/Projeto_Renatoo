import { redirect } from "next/navigation";
import { Suspense } from "react";
import { podeVerTodaAOperacao } from "@/lib/permissoes";

/**
 * Portao das telas da gestao (GESTOR e SUPERVISOR, `pode_ver_toda_operacao`),
 * como o "Cumprimento de Metas de Visita" (30/11/2026). Mesmo arranjo do
 * `SomenteGestor`: quem nao e da gestao volta para a Pagina Principal, mesmo
 * digitando o endereco. Rota de API nao passa por layout e confere sozinha.
 */
export function SomenteGestao({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <Portao>{children}</Portao>
    </Suspense>
  );
}

async function Portao({ children }: { children: React.ReactNode }) {
  if (!(await podeVerTodaAOperacao())) {
    redirect("/dashboard/principal");
  }
  return children;
}
