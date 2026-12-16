import { filtroDeId, filtroDeUuid } from "@/lib/id-na-url";

/**
 * Filtros de varias escolhas dos relatorios (16/12/2026): como no sistema
 * antigo, Sites, Eventos, Usuarios, Grupos e Atividades aceitam mais de uma
 * opcao. O `FilterMultiSelect` repete o nome na URL (`sites=1&sites=2`).
 *
 * Dentro do relatorio a escolha segue como TEXTO, os ids juntos por virgula
 * ("1,2"): assim o `p_filtros` das funcoes do banco nao muda de forma (a 0128
 * le a virgula; um id so continua valendo), e os `extrairFiltros` e as rotas
 * de exportar seguem com `string | undefined`.
 */

type Valor = string | string[] | undefined;

function valores(valor: Valor): string[] {
  return (Array.isArray(valor) ? valor : valor ? [valor] : []).flatMap((v) => v.split(","));
}

/** Os ids validos do parametro, juntos por virgula, ou `undefined` se nenhum. */
export function listaDeIds(valor: Valor): string | undefined {
  const ids = [...new Set(valores(valor).flatMap((v) => filtroDeId(v.trim()) ?? []))];
  return ids.length > 0 ? ids.join(",") : undefined;
}

/** Idem, para uuids (`profiles.id`). */
export function listaDeUuids(valor: Valor): string | undefined {
  const ids = [...new Set(valores(valor).flatMap((v) => filtroDeUuid(v.trim()) ?? []))];
  return ids.length > 0 ? ids.join(",") : undefined;
}

/** "1,2" -> ["1", "2"]; `undefined` -> []. Para o `.in()` e o `defaultValues`. */
export function itensDaLista(lista: string | undefined): string[] {
  return lista ? lista.split(",") : [];
}

/**
 * Querystring com TODOS os valores de cada parametro, menos os de `sem`: os
 * links de exportar levavam so o primeiro (`primeiro`), e com varias escolhas
 * o arquivo sairia com outro filtro.
 */
export function querystringCompleta(params: Record<string, Valor>, sem: readonly string[] = []): string {
  const query = new URLSearchParams();
  for (const [chave, valor] of Object.entries(params)) {
    if (sem.includes(chave)) continue;
    for (const v of Array.isArray(valor) ? valor : valor ? [valor] : []) {
      if (v) query.append(chave, v);
    }
  }
  const texto = query.toString();
  return texto ? `?${texto}` : "";
}

/** Os parametros de uma URL com os repetidos em lista. As rotas de exportar
 * liam com `Object.fromEntries`, que guarda so o ULTIMO valor repetido. */
export function paramsDaUrl(url: URLSearchParams): Record<string, Valor> {
  const params: Record<string, Valor> = {};
  for (const chave of new Set(url.keys())) {
    const todos = url.getAll(chave);
    params[chave] = todos.length > 1 ? todos : todos[0];
  }
  return params;
}
