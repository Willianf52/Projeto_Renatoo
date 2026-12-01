import * as Updates from "expo-updates";

/**
 * Atualizacao pelo ar puxada a mao (20/11/2026): ao puxar a tela inicial para
 * baixo, o app pergunta ao EAS se ha versao nova e ja a baixa.
 *
 * Sem isto, a atualizacao so chegava em duas aberturas: a primeira baixava
 * (`checkAutomatically: ON_LOAD`) e so a segunda rodava a versao nova, e o
 * dono precisava explicar "abre, fecha de verdade, abre de novo" a cada
 * mudanca.
 *
 * Fora do APK (Expo Go, desenvolvimento) as atualizacoes estao desligadas e
 * nada aqui roda. Falha de rede nao e erro para a tela: vira "sem novidade".
 */

export type ResultadoDaBusca = "nova-baixada" | "sem-novidade" | "indisponivel";

export async function buscarAtualizacao(): Promise<ResultadoDaBusca> {
  if (!Updates.isEnabled) return "indisponivel";
  try {
    const verificacao = await Updates.checkForUpdateAsync();
    if (!verificacao.isAvailable) return "sem-novidade";
    const baixada = await Updates.fetchUpdateAsync();
    return baixada.isNew ? "nova-baixada" : "sem-novidade";
  } catch {
    return "sem-novidade";
  }
}

/** Reinicia o app ja na versao baixada. */
export async function aplicarAtualizacao(): Promise<void> {
  await Updates.reloadAsync();
}

/**
 * A linha "Atualizacao" do rodape da tela inicial (comparacao com o app
 * antigo, item 9; pedido do dono em 01/12/2026): o antigo mostra a versao da
 * atualizacao pelo ar e a data dela. Aqui: a data e hora em que a atualizacao
 * em uso foi publicada e o comeco do codigo dela (o mesmo que aparece no EAS).
 * Rodando o que veio no APK, sem atualizacao baixada: "a da instalacao".
 * Pura: a tela passa o `currentlyRunning` do `useUpdates`.
 */
export function linhaDaAtualizacao(emUso: {
  updateId?: string | null;
  createdAt?: Date | null;
  isEmbeddedLaunch?: boolean;
}): string | null {
  if (emUso.isEmbeddedLaunch) return "Atualização: a da instalação";
  if (!emUso.createdAt || Number.isNaN(emUso.createdAt.getTime())) return null;
  const d = emUso.createdAt;
  const dois = (n: number) => String(n).padStart(2, "0");
  const quando = `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()} ${dois(d.getHours())}:${dois(d.getMinutes())}`;
  const codigo = emUso.updateId ? ` (${emUso.updateId.slice(0, 8)})` : "";
  return `Atualização: ${quando}${codigo}`;
}
