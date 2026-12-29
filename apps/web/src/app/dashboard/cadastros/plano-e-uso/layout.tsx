import { SomenteGestor } from "@/components/dashboard/SomenteGestor";

/** "Plano e Uso" so para o GESTOR (0135); o portao de verdade e o banco (get_organization_usage). */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <SomenteGestor>{children}</SomenteGestor>;
}
