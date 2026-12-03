/**
 * "Uso do app de campo" (03/12/2026, migration 0121): o app grava um evento
 * `app_aberto` em `eventos_de_uso` -- a mesma tabela que o portal ja usa para
 * logins e telas -- para o dono ver no "Uso do Portal" quem ja entrou no app,
 * quando, em que versao e em que aparelho.
 *
 * Aqui so as regras, puras e testadas; o efeito (AppState, insert) mora em
 * `useRegistroDeUso.ts`.
 */

/**
 * Volta do segundo plano so conta como nova abertura depois disto. O inspetor
 * alterna entre o app e a camera, o WhatsApp, a ligacao: cada troca nao e uma
 * "entrada no app", e gravar todas encheria a tabela sem dizer nada novo.
 */
export const INTERVALO_ENTRE_REGISTROS_MS = 30 * 60 * 1000;

/**
 * Grava agora? Na primeira vez (nunca gravou nesta execucao) sim; depois, so
 * passado o intervalo. `ultimoEm` so avanca quando o insert da certo: sem
 * sinal, a proxima volta ao app tenta de novo.
 */
export function deveRegistrar(ultimoEm: number | null, agora: number): boolean {
  return ultimoEm === null || agora - ultimoEm >= INTERVALO_ENTRE_REGISTROS_MS;
}

export type DetalhesDoAparelho = {
  versao: string;
  sistema: string;
  atualizacao: string;
};

/**
 * Os detalhes do evento: SO do aparelho, nunca dado de operacao (a regra da
 * 0051). `atualizacao` e o comeco do codigo da OTA em uso, o mesmo do rodape
 * da tela inicial e do EAS; sem OTA baixada, "instalacao".
 */
export function detalhesDoAparelho(dados: {
  versao: string | null | undefined;
  sistema: string;
  updateId: string | null | undefined;
  embutida: boolean;
}): DetalhesDoAparelho {
  return {
    versao: dados.versao?.trim() || "desconhecida",
    sistema: dados.sistema,
    atualizacao: dados.embutida || !dados.updateId ? "instalacao" : dados.updateId.slice(0, 8),
  };
}
