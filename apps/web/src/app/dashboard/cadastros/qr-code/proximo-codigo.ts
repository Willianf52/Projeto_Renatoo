/**
 * O proximo codigo de etiqueta (03/12/2026). Desde 03/12 cliente novo e
 * cadastrado so no portal novo, e quem gerava o numero era o sistema antigo
 * ("PL-" + numero, em sequencia). O portal sugere o seguinte ao maior "PL-"
 * cadastrado; a pessoa pode trocar, e o banco recusa codigo repetido
 * (unique, 0003).
 *
 * So entram os codigos "PL-" seguidos so de digitos; os de teste
 * ("TESTE-RONDA-1") e outros formatos ficam de fora. Pura: o teste confere.
 */
export function proximoCodigoPl(codigos: readonly string[]): string {
  let maior = 0;
  for (const codigo of codigos) {
    const achado = /^PL-(\d+)$/.exec(codigo.trim());
    if (achado) maior = Math.max(maior, Number(achado[1]));
  }
  return `PL-${maior + 1}`;
}
