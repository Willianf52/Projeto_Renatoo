import { SomenteGestao } from "@/components/dashboard/SomenteGestao";

/** Cumprimento de Metas de Visita: GESTOR e SUPERVISOR (decisao do dono, 30/11/2026). */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <SomenteGestao>{children}</SomenteGestao>;
}
