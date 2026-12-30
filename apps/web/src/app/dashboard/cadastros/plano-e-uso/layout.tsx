import { SomenteComPlanoLimitado } from "@/components/dashboard/SomenteComPlanoLimitado";
import { SomenteGestor } from "@/components/dashboard/SomenteGestor";

/**
 * "Plano e Uso" so para o GESTOR (0135; o portao de verdade e o banco,
 * get_organization_usage) e so onde o plano tem limite (0136).
 */
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <SomenteGestor>
      <SomenteComPlanoLimitado>{children}</SomenteComPlanoLimitado>
    </SomenteGestor>
  );
}
