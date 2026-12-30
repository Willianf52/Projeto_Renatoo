/**
 * Plano e uso da instalacao (migration 0135): as contas que o portal faz em
 * cima de `get_organization_usage()`. Puro, sem Supabase, para ser testado
 * sozinho; quem le o banco e `lerUsoDoPlano`, no fim do arquivo.
 *
 * Regra do dono (29/12/2026): dado de campo nunca e recusado. Vistoria e
 * armazenamento so geram alerta (amarelo a partir de 80%, vermelho em 100%);
 * o unico bloqueio e criar ou reativar conta que usa o app.
 */

export type UsoDoPlano = {
  planoId: string;
  planoNome: string;
  situacao: string;
  renovaEm: string | null;
  usuariosExtras: number;
  armazenamentoExtraGb: number;
  usuariosAtivos: number;
  limiteDeUsuarios: number;
  vistoriasNoMes: number;
  limiteDeVistorias: number;
  armazenamentoBytes: number;
  limiteDeArmazenamentoBytes: number;
  /** Plano Ilimitado (0136): a instalacao do dono do servico, sem limite nenhum. */
  ilimitado: boolean;
};

export type NivelDeUso = "normal" | "alerta" | "limite";

/** A partir de quanto o uso vira alerta amarelo (80%). */
export const LIMIAR_DE_ALERTA = 0.8;

/** Fração usada (0 a 1 ou mais). Limite zero ou inválido conta como cheio. */
export function fracaoDeUso(usado: number, limite: number): number {
  if (!Number.isFinite(limite) || limite <= 0) return 1;
  return Math.max(0, usado) / limite;
}

export function nivelDeUso(usado: number, limite: number): NivelDeUso {
  const fracao = fracaoDeUso(usado, limite);
  if (fracao >= 1) return "limite";
  if (fracao >= LIMIAR_DE_ALERTA) return "alerta";
  return "normal";
}

/** Porcentagem inteira para a barra, travada em 100 (a barra não passa do fim). */
export function porcentagemDaBarra(usado: number, limite: number): number {
  return Math.min(100, Math.round(fracaoDeUso(usado, limite) * 100));
}

const GB = 1024 * 1024 * 1024;

/** "1,5 GB", "0,02 GB", "100 GB": vírgula decimal, sem zeros sobrando. */
export function formatarGb(bytes: number): string {
  const gb = Math.max(0, bytes) / GB;
  const casas = gb >= 10 ? 0 : gb >= 1 ? 1 : 2;
  return `${gb.toLocaleString("pt-BR", { maximumFractionDigits: casas })} GB`;
}

/** O pior nível entre os três usos: decide a faixa do topo do painel. */
export function piorNivel(uso: UsoDoPlano): NivelDeUso {
  if (uso.ilimitado) return "normal";
  const niveis = [
    nivelDeUso(uso.usuariosAtivos, uso.limiteDeUsuarios),
    nivelDeUso(uso.vistoriasNoMes, uso.limiteDeVistorias),
    nivelDeUso(uso.armazenamentoBytes, uso.limiteDeArmazenamentoBytes),
  ];
  if (niveis.includes("limite")) return "limite";
  if (niveis.includes("alerta")) return "alerta";
  return "normal";
}

/** Conta que entra no limite do plano: ativa e de quem usa o app (todos menos CLIENTE). */
export function contaNoLimite(conta: { cargo: string; ativo: boolean }): boolean {
  return conta.ativo && conta.cargo !== "CLIENTE";
}

/**
 * Recusa amigável para quem tenta passar do limite de contas, ou `null` se
 * cabe. `novas` é quantas contas a operação acrescenta ao limite.
 */
export function recusaPorLimiteDeUsuarios(uso: UsoDoPlano | null, novas: number): string | null {
  // Sem o uso (banco fora, assinatura ausente), não bloqueia: o limite é
  // comercial, e um cadastro travado por falha de leitura pararia a operação.
  if (!uso || uso.ilimitado || novas <= 0) return null;
  if (uso.usuariosAtivos + novas <= uso.limiteDeUsuarios) return null;
  const vagas = Math.max(0, uso.limiteDeUsuarios - uso.usuariosAtivos);
  const quanto =
    vagas === 0
      ? "não há vaga para nenhuma conta nova"
      : `há vaga para só mais ${vagas} ${vagas === 1 ? "conta" : "contas"}`;
  return (
    `O plano ${uso.planoNome} permite ${uso.limiteDeUsuarios} contas ativas que usam o app, e ${quanto}. ` +
    "Inative uma conta ou peça o upgrade em Cadastros > Plano e Uso."
  );
}

type LinhaDoUso = {
  plan_id: string;
  plan_name: string;
  status: string;
  current_period_end: string | null;
  extra_users: number;
  extra_storage_gb: number;
  active_users: number;
  users_limit: number;
  inspections_month: number;
  inspections_limit: number;
  storage_bytes: number;
  storage_limit_bytes: number;
  unlimited?: boolean | null;
};

export function usoDaLinha(linha: LinhaDoUso): UsoDoPlano {
  return {
    planoId: linha.plan_id,
    planoNome: linha.plan_name,
    situacao: linha.status,
    renovaEm: linha.current_period_end,
    usuariosExtras: Number(linha.extra_users),
    armazenamentoExtraGb: Number(linha.extra_storage_gb),
    usuariosAtivos: Number(linha.active_users),
    limiteDeUsuarios: Number(linha.users_limit),
    vistoriasNoMes: Number(linha.inspections_month),
    limiteDeVistorias: Number(linha.inspections_limit),
    armazenamentoBytes: Number(linha.storage_bytes),
    limiteDeArmazenamentoBytes: Number(linha.storage_limit_bytes),
    ilimitado: linha.unlimited === true,
  };
}

/** Qualquer cliente Supabase com `rpc` (o da sessão do GESTOR). */
type ClienteComRpc = {
  rpc: (fn: "get_organization_usage") => PromiseLike<{ data: unknown; error: unknown }>;
};

/**
 * Lê o uso pelo cliente da sessão. Devolve `null` em qualquer falha (sem
 * permissão, sem assinatura, banco fora): quem chama decide o que mostrar,
 * e uma leitura de plano nunca derruba uma tela ou um cadastro.
 */
export async function lerUsoDoPlano(supabase: ClienteComRpc): Promise<UsoDoPlano | null> {
  try {
    const { data, error } = await supabase.rpc("get_organization_usage");
    if (error || !Array.isArray(data) || data.length === 0) return null;
    return usoDaLinha(data[0] as LinhaDoUso);
  } catch {
    return null;
  }
}
