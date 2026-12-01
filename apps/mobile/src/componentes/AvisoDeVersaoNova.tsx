import { useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import * as Updates from "expo-updates";

import { aplicarAtualizacao } from "../lib/atualizacao-do-app";
import { cores, espaco, raio, texto, tipografia } from "../tema";

/**
 * "Nova Versao Disponivel · Atualizar", como no app do sistema de referencia
 * (comparacao de 17/11/2026, item 8; pedido do dono em 01/12/2026). NAO
 * BLOQUEIA: e uma faixa no topo da tela inicial, e o inspetor segue usando o
 * app. Quem bloqueia e so o piso de versao (`usePisoDeVersao`), para APK velho
 * demais.
 *
 * Vale para a atualizacao pelo ar (OTA): o app pergunta ao EAS ao abrir; se ha
 * uma nova, a faixa aparece. "Atualizar" baixa (se ainda nao baixou) e
 * reinicia o app nela, depois de confirmar. O que esta preenchido fica: o
 * rascunho do checklist e a fila estao no aparelho.
 *
 * Fora do APK (Expo Go, desenvolvimento) as atualizacoes estao desligadas e a
 * faixa nunca aparece.
 */
export function AvisoDeVersaoNova() {
  const { isUpdateAvailable, isUpdatePending } = Updates.useUpdates();
  const [baixando, setBaixando] = useState(false);

  // Pergunta uma vez ao abrir a tela. A resposta chega pelo `useUpdates`.
  useEffect(() => {
    if (!Updates.isEnabled) return;
    Updates.checkForUpdateAsync().catch(() => undefined);
  }, []);

  if (!Updates.isEnabled || !(isUpdateAvailable || isUpdatePending)) return null;

  const atualizar = () => {
    Alert.alert(
      "Nova versão disponível",
      "O app vai reiniciar já na versão nova. O que você está preenchendo fica guardado no aparelho.",
      [
        { text: "Agora não", style: "cancel" },
        {
          text: "Atualizar",
          onPress: async () => {
            setBaixando(true);
            try {
              if (!isUpdatePending) await Updates.fetchUpdateAsync();
              await aplicarAtualizacao();
            } catch {
              setBaixando(false);
              Alert.alert("Nova versão disponível", "Não foi possível baixar agora. Tente de novo com sinal.");
            }
          },
        },
      ],
    );
  };

  return (
    <Pressable
      onPress={atualizar}
      disabled={baixando}
      accessibilityRole="button"
      accessibilityLabel="Nova versão disponível. Atualizar"
      style={({ pressed }) => [estilos.faixa, pressed && estilos.pressionada]}
    >
      <View style={estilos.miolo}>
        <Text style={estilos.titulo}>Nova versão disponível</Text>
        <Text style={estilos.acao}>{baixando ? "Baixando..." : "Atualizar"}</Text>
      </View>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  faixa: {
    backgroundColor: "rgba(0, 230, 118, 0.12)",
    borderWidth: 1,
    borderColor: cores.primaria,
    borderRadius: raio.cartao,
    paddingVertical: espaco.entreItens,
    paddingHorizontal: espaco.interno,
  },
  pressionada: { opacity: 0.8 },
  miolo: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espaco.entreItens },
  titulo: texto(tipografia.apoioMedio, { cor: cores.texto }),
  acao: texto(tipografia.destaque, { cor: cores.primaria }),
});
