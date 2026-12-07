import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useIsFocused } from "@react-navigation/native";

import { type Aviso, agruparAvisos, linhasDoTexto } from "../lib/avisos-da-caixa";
import { supabase } from "../lib/supabase";
import { cores, espaco, raio, texto, tipografia } from "../tema";

/**
 * Os avisos da pessoa (0103) no topo da tela inicial: a revisao do veiculo, a
 * meta de visitas, os alertas do vigia. Os mesmos do sino do portal -- a
 * tabela e uma so, e o RLS entrega a cada um so os proprios.
 *
 * So as nao lidas aparecem. Desde 07/12/2026 a caixa e enxuta (com varias
 * metas ela ficava poluida): avisos do mesmo assunto viram UM cartao, com o
 * mais recente na frente (regras em `lib/avisos-da-caixa.ts`); o cartao mostra
 * so o titulo e um toque abre os detalhes; "Ok" marca o grupo inteiro como
 * lido; "Limpar todos" aparece com mais de um cartao. Sem sinal, a caixa
 * simplesmente nao aparece (nada a mostrar nao e erro).
 */

const MAXIMO_DE_CARTOES = 5;
/** O bastante para agrupar semanas de metas diarias sem trazer a tabela toda. */
const MAXIMO_DE_AVISOS = 60;
const ANTERIORES_NOS_DETALHES = 5;

/** `recarga` muda quando a pessoa puxa a tela inicial para atualizar. */
export function CaixaDeAvisos({ recarga = 0 }: { recarga?: number }) {
  const focada = useIsFocused();
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const [aberto, setAberto] = useState<string | null>(null);

  useEffect(() => {
    if (!focada) return;
    let ativo = true;
    void supabase
      .from("notificacoes")
      .select("id, tipo, titulo, texto, chave, criada_em")
      .is("lida_em", null)
      .order("criada_em", { ascending: false })
      .limit(MAXIMO_DE_AVISOS)
      .then(({ data, error }) => {
        if (ativo && !error && data) setAvisos(data);
      });
    return () => {
      ativo = false;
    };
  }, [focada, recarga]);

  const grupos = useMemo(() => agruparAvisos(avisos, MAXIMO_DE_CARTOES), [avisos]);

  const marcarComoLidos = useCallback((ids: number[]) => {
    if (ids.length === 0) return;
    const fora = new Set(ids);
    setAvisos((atuais) => atuais.filter((a) => !fora.has(a.id)));
    void supabase.from("notificacoes").update({ lida_em: new Date().toISOString() }).in("id", ids);
  }, []);

  const limparTodos = useCallback(() => {
    marcarComoLidos(grupos.flatMap((g) => g.ids));
  }, [grupos, marcarComoLidos]);

  if (grupos.length === 0) return null;

  return (
    <View style={estilos.raiz} accessibilityLabel="Avisos">
      <View style={estilos.cabecalho}>
        <Text style={estilos.rotulo}>Avisos</Text>
        {grupos.length > 1 ? (
          <Pressable
            onPress={limparTodos}
            accessibilityRole="button"
            accessibilityLabel="Marcar todos os avisos como lidos"
            hitSlop={8}
            style={({ pressed }) => pressed && estilos.pressionado}
          >
            <Text style={estilos.acao}>Limpar todos</Text>
          </Pressable>
        ) : null}
      </View>

      {grupos.map((grupo) => {
        const estaAberto = aberto === grupo.assunto;
        const linhas = linhasDoTexto(grupo.principal.texto);
        const temDetalhes = linhas.length > 0 || grupo.anteriores.length > 0;
        return (
          <View key={grupo.assunto} style={estilos.aviso}>
            <View style={estilos.linhaDoTitulo}>
              <Pressable
                onPress={() => temDetalhes && setAberto(estaAberto ? null : grupo.assunto)}
                disabled={!temDetalhes}
                accessibilityRole="button"
                accessibilityState={{ expanded: estaAberto }}
                accessibilityHint={temDetalhes ? "Mostra os detalhes do aviso" : undefined}
                style={({ pressed }) => [estilos.miolo, pressed && estilos.pressionado]}
              >
                <Text style={estilos.titulo}>{grupo.principal.titulo}</Text>
                {temDetalhes ? (
                  <Text style={estilos.dica}>
                    {estaAberto
                      ? "Toque para fechar"
                      : grupo.anteriores.length > 0
                        ? `Ver detalhes e mais ${grupo.anteriores.length} ${grupo.anteriores.length === 1 ? "aviso" : "avisos"}`
                        : "Ver detalhes"}
                  </Text>
                ) : null}
              </Pressable>
              <Pressable
                onPress={() => marcarComoLidos(grupo.ids)}
                accessibilityRole="button"
                accessibilityLabel={`Marcar "${grupo.principal.titulo}" como lido`}
                hitSlop={8}
                style={({ pressed }) => [estilos.ok, pressed && estilos.pressionado]}
              >
                <Text style={estilos.acao}>Ok</Text>
              </Pressable>
            </View>

            {estaAberto ? (
              <View style={estilos.detalhes}>
                {linhas.map((linha, i) => (
                  <Text key={i} style={estilos.texto}>
                    {linha}
                  </Text>
                ))}
                {grupo.anteriores.length > 0 ? (
                  <>
                    <Text style={[estilos.dica, estilos.separado]}>Avisos anteriores</Text>
                    {grupo.anteriores.slice(0, ANTERIORES_NOS_DETALHES).map((a) => (
                      <Text key={a.id} style={estilos.texto}>
                        {a.titulo}
                      </Text>
                    ))}
                    {grupo.anteriores.length > ANTERIORES_NOS_DETALHES ? (
                      <Text style={estilos.texto}>
                        e mais {grupo.anteriores.length - ANTERIORES_NOS_DETALHES}
                      </Text>
                    ) : null}
                  </>
                ) : null}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { gap: espaco.minimo },
  cabecalho: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  rotulo: texto(tipografia.rotulo, { cor: cores.textoFraco, caixaAlta: true }),
  aviso: {
    backgroundColor: cores.superficie,
    borderWidth: 1,
    borderColor: cores.primaria,
    borderRadius: raio.cartao,
    padding: espaco.interno,
    gap: espaco.minimo,
  },
  linhaDoTitulo: { flexDirection: "row", alignItems: "center", gap: espaco.entreItens },
  miolo: { flex: 1, gap: 2 },
  titulo: texto(tipografia.corpo, { cor: cores.texto }),
  dica: texto(tipografia.apoio, { cor: cores.primaria }),
  detalhes: { gap: 2 },
  separado: { marginTop: espaco.minimo },
  texto: texto(tipografia.apoio, { cor: cores.textoFraco }),
  ok: { paddingHorizontal: espaco.entreItens, paddingVertical: espaco.minimo, borderRadius: raio.cartao },
  pressionado: { opacity: 0.6 },
  acao: texto(tipografia.rotulo, { cor: cores.primaria }),
});
