import { createClient } from "@/lib/supabase/server";

export type Plano = {
  id: string;
  nome: string;
  precoCentavos: number;
  inspetores: number;
  vistoriasPorMes: number;
  armazenamentoGb: number;
  retencaoMeses: number;
};

export type Adicionais = {
  precoUsuarioExtraCentavos: number;
  pacoteGb: number;
  precoPacoteCentavos: number;
};

/** Os planos ativos, do menor para o maior (0135). Vazio em falha: a tela segue com o uso. */
export async function getPlanos(): Promise<Plano[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("plans")
    .select("id, name, monthly_price_cents, max_inspectors, max_inspections_month, storage_gb, retention_months")
    .eq("active", true)
    .order("sort_order");
  if (error || !data) return [];
  return data.map((p) => ({
    id: p.id,
    nome: p.name,
    precoCentavos: p.monthly_price_cents,
    inspetores: p.max_inspectors,
    vistoriasPorMes: p.max_inspections_month,
    armazenamentoGb: p.storage_gb,
    retencaoMeses: p.retention_months,
  }));
}

export async function getAdicionais(): Promise<Adicionais | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("plan_addons")
    .select("extra_user_price_cents, storage_pack_gb, storage_pack_price_cents")
    .maybeSingle();
  if (error || !data) return null;
  return {
    precoUsuarioExtraCentavos: data.extra_user_price_cents,
    pacoteGb: data.storage_pack_gb,
    precoPacoteCentavos: data.storage_pack_price_cents,
  };
}

/** "R$ 750", "R$ 49,90"; preço zero (ainda não gravado pelo dono) fica em branco. */
export function formatarPreco(centavos: number): string {
  if (!Number.isFinite(centavos) || centavos <= 0) return "";
  return (centavos / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: centavos % 100 === 0 ? 0 : 2,
  });
}

const SITUACOES: Record<string, string> = {
  ATIVA: "Ativa",
  TESTE: "Em teste",
  SUSPENSA: "Suspensa",
  CANCELADA: "Cancelada",
};

export function rotuloDaSituacao(situacao: string): string {
  return SITUACOES[situacao] ?? situacao;
}

/** "2027-01-01" vira "01/01/2027"; vazio ou formato estranho fica em branco. */
export function formatarData(iso: string | null): string {
  const partes = iso?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return partes ? `${partes[3]}/${partes[2]}/${partes[1]}` : "";
}
