import { cache } from "react";
import { podeAdministrarUsuarios } from "@/lib/permissoes";
import { lerUsoDoPlano, type UsoDoPlano } from "@/lib/plano-e-uso";
import { createClient } from "@/lib/supabase/server";

/**
 * O uso do plano para as telas, uma leitura por requisicao: o menu, a Pagina
 * Principal, a faixa do topo e a propria tela "Plano e Uso" perguntam a mesma
 * coisa. `null` para quem nao e GESTOR (o banco recusaria, 0135) e em falha.
 */
export const usoDaInstalacao = cache(async function usoDaInstalacao(): Promise<UsoDoPlano | null> {
  if (!(await podeAdministrarUsuarios())) return null;
  return lerUsoDoPlano(await createClient());
});

/**
 * "Plano e Uso" no menu e nos atalhos: so onde ha plano com limite. No plano
 * Ilimitado (0136, a instalacao do dono do servico) a tela nao tem o que dizer
 * e mostraria os precos vendidos a outras empresas (pedido do dono,
 * 30/12/2026). Sem conseguir ler o plano, o item fica escondido.
 */
export async function vePlanoEUso(): Promise<boolean> {
  const uso = await usoDaInstalacao();
  return uso !== null && !uso.ilimitado;
}
