import "server-only";

import type { createClient } from "@/lib/supabase/server";
import { proximoCodigoPl } from "../qr-code/proximo-codigo";

type Cliente = Awaited<ReturnType<typeof createClient>>;

/** Codigo repetido (unique em `qr_codes.codigo`, 0003): outro cadastro pegou o mesmo numero. */
const CODIGO_REPETIDO = "23505";
const TENTATIVAS = 3;

/**
 * "Gerar QRCode Automático" (21/12/2026): no cadastro de um site novo com a
 * caixa marcada, o QR-Code do site nasce junto, com o proximo "PL-" numero,
 * como o sistema antigo fazia. Antes a caixa so era gravada e o site ficava
 * sem QR, e a pessoa tinha de ir a tela QR-Code.
 *
 * Usa o cliente da sessao: quem pode cadastrar site pode cadastrar QR-Code, e
 * o RLS decide. Se dois cadastros pegarem o mesmo numero ao mesmo tempo, o
 * banco recusa o segundo e ele tenta o numero seguinte.
 */
export async function criarQrcodeAutomatico(supabase: Cliente, siteId: number): Promise<{ ok: boolean }> {
  for (let tentativa = 0; tentativa < TENTATIVAS; tentativa += 1) {
    const codigos = await lerCodigosPl(supabase);
    if (codigos === null) return { ok: false };

    const { error } = await supabase
      .from("qr_codes")
      .insert({ codigo: proximoCodigoPl(codigos), site_id: siteId, ativo: true });
    if (!error) return { ok: true };
    if (error.code !== CODIGO_REPETIDO) return { ok: false };
  }
  return { ok: false };
}

async function lerCodigosPl(supabase: Cliente): Promise<string[] | null> {
  const codigos: string[] = [];
  for (let inicio = 0; ; inicio += 1000) {
    const { data, error } = await supabase
      .from("qr_codes")
      .select("codigo")
      .like("codigo", "PL-%")
      .order("id")
      .range(inicio, inicio + 999);
    if (error || !data) return null;
    codigos.push(...data.map((linha) => linha.codigo));
    if (data.length < 1000) return codigos;
  }
}
