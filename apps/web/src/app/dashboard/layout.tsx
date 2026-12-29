import { Suspense } from "react";
import { AvisoDoPlano } from "@/components/dashboard/AvisoDoPlano";
import { DashboardChrome } from "@/components/dashboard/DashboardChrome";
import {
  IdentidadeNavbar,
  IdentidadeNavbarSkeleton,
  SaudacaoSidebar,
  SaudacaoSidebarSkeleton,
} from "@/components/dashboard/IdentidadeDoUsuario";
import { RegistroDeTelaAberta } from "@/components/dashboard/RegistroDeTelaAberta";
import { RodapeDoDashboard } from "@/components/dashboard/RodapeDoDashboard";
import { MARCA } from "@/lib/marca";

/**
 * Sincrono de proposito: qualquer `await` aqui em cima tira do prerender toda
 * rota abaixo de /dashboard -- eram 41 telas presas na leitura de sessao deste
 * layout. A sessao agora e lida dentro dos <Suspense> abaixo.
 */
export default function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <DashboardChrome
      identidadeNavbar={
        <Suspense fallback={<IdentidadeNavbarSkeleton />}>
          <IdentidadeNavbar />
        </Suspense>
      }
      saudacaoSidebar={
        <Suspense fallback={<SaudacaoSidebarSkeleton />}>
          <SaudacaoSidebar />
        </Suspense>
      }
      rodape={<RodapeDoDashboard />}
      // TODO: substituir por dados reais quando existir tabela de organizacoes
      organization={MARCA.organizacaoNoTopo}
    >
      {/* Alerta de uso do plano (0135), so para o GESTOR. Fronteira propria. */}
      <Suspense fallback={null}>
        <AvisoDoPlano />
      </Suspense>
      {children}
      {/* Telemetria de uso (P2-4). Fronteira propria: ver o componente. */}
      <Suspense fallback={null}>
        <RegistroDeTelaAberta />
      </Suspense>
    </DashboardChrome>
  );
}
