import Link from "next/link";
import { podeAdministrarUsuarios } from "@/lib/permissoes";
import { lerUsoDoPlano, piorNivel } from "@/lib/plano-e-uso";
import { createClient } from "@/lib/supabase/server";

export const ENDERECO_DO_PLANO = "/dashboard/cadastros/plano-e-uso";

/**
 * Faixa do topo do painel quando o uso do plano (0135) passa de 80% (amarela)
 * ou chega a 100% (vermelha). So para o GESTOR, que e quem le o uso e pede o
 * upgrade. Fica atras de um <Suspense> no layout (Cache Components): nunca
 * segura a tela, e qualquer falha de leitura so esconde a faixa.
 */
export async function AvisoDoPlano() {
  if (!(await podeAdministrarUsuarios())) return null;

  const uso = await lerUsoDoPlano(await createClient());
  if (!uso) return null;

  const nivel = piorNivel(uso);
  if (nivel === "normal") return null;

  const limite = nivel === "limite";
  return (
    <div
      role={limite ? "alert" : "status"}
      className={`mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md border px-4 py-3 text-sm ${
        limite
          ? "border-red-500/40 bg-red-500/10 text-red-300"
          : "border-amber-500/40 bg-amber-500/10 text-amber-200"
      }`}
    >
      <span>
        {limite
          ? `O plano ${uso.planoNome} chegou ao limite. Nada do campo é perdido, mas é hora de pedir o upgrade.`
          : `O plano ${uso.planoNome} passou de 80% de uso.`}
      </span>
      <Link href={ENDERECO_DO_PLANO} className="font-semibold underline underline-offset-2">
        Ver Plano e Uso
      </Link>
    </div>
  );
}
