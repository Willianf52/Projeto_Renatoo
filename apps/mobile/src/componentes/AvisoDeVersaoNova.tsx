import { useEffect, useState } from "react";
import { Modal, StyleSheet, Text, View } from "react-native";
import * as Updates from "expo-updates";

import { aplicarAtualizacao } from "../lib/atualizacao-do-app";
import { cores, espaco, raio, texto, tipografia } from "../tema";
import { Botao } from "./Botao";
import { IconeDeAtualizacao } from "./icones";

/**
 * "Atualizacao disponivel", a janela do app do sistema de referencia
 * (comparacao de 17/11/2026, item 8; trocada de faixa para JANELA a pedido do
 * dono em 01/12/2026, igual a do antigo 5.0.6): seta para cima, titulo, texto
 * e os botoes "Atualizar agora" e "Agora nao".
 *
 * NAO BLOQUEIA: "Agora nao" fecha e o inspetor segue usando o app. A janela
 * nao volta nesta abertura para a mesma atualizacao; volta na proxima abertura
 * ou se sair outra. Quem bloqueia e so o piso de versao (`usePisoDeVersao`).
 *
 * Vale para a atualizacao pelo ar (OTA): o app pergunta ao EAS ao abrir a tela
 * inicial. "Atualizar agora" baixa (se ainda nao baixou) e reinicia o app na
 * versao nova. O que esta preenchido fica: rascunho e fila estao no aparelho.
 *
 * Fora do APK (Expo Go, desenvolvimento) as atualizacoes estao desligadas e a
 * janela nunca aparece.
 */

/** A atualizacao que a pessoa dispensou nesta abertura do app. */
let dispensada: string | null = null;

export function AvisoDeVersaoNova() {
  const { isUpdateAvailable, isUpdatePending, availableUpdate, downloadedUpdate } = Updates.useUpdates();
  const [baixando, setBaixando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [, setDispensou] = useState(0);

  // Pergunta uma vez ao abrir a tela. A resposta chega pelo `useUpdates`.
  useEffect(() => {
    if (!Updates.isEnabled) return;
    Updates.checkForUpdateAsync().catch(() => undefined);
  }, []);

  const codigo = (downloadedUpdate ?? availableUpdate)?.updateId ?? "nova";
  const aberta = Updates.isEnabled && (isUpdateAvailable || isUpdatePending) && dispensada !== codigo;
  if (!aberta) return null;

  const agoraNao = () => {
    dispensada = codigo;
    setErro(null);
    setDispensou((n) => n + 1);
  };

  const atualizarAgora = async () => {
    setBaixando(true);
    setErro(null);
    try {
      if (!isUpdatePending) await Updates.fetchUpdateAsync();
      await aplicarAtualizacao();
    } catch {
      setBaixando(false);
      setErro("Não foi possível baixar agora. Tente de novo com sinal.");
    }
  };

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={agoraNao}>
      <View style={estilos.fundo}>
        <View style={estilos.caixa} accessibilityRole="alert">
          <View style={estilos.icone}>
            <IconeDeAtualizacao cor={cores.textoSobrePrimaria} />
          </View>
          <Text style={estilos.titulo}>Atualização disponível</Text>
          <Text style={estilos.corpo}>
            Uma nova versão do app está disponível. Atualize para ter acesso às melhorias e correções mais recentes.
          </Text>
          <Text style={estilos.apoio}>O que você está preenchendo fica guardado no aparelho.</Text>
          {erro ? <Text style={estilos.erro}>{erro}</Text> : null}
          <View style={estilos.botoes}>
            <Botao titulo="Atualizar agora" larguraTotal carregando={baixando} aoPressionar={() => void atualizarAgora()} />
            <Botao titulo="Agora não" variante="secundaria" larguraTotal desabilitado={baixando} aoPressionar={agoraNao} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  fundo: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "center",
    padding: espaco.interno,
  },
  caixa: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
    alignItems: "center",
    backgroundColor: cores.superficie,
    borderRadius: raio.cartao,
    padding: espaco.interno,
    gap: espaco.minimo,
  },
  icone: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: cores.primaria,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: espaco.minimo,
  },
  titulo: { ...texto(tipografia.subtitulo, { cor: cores.texto }), textAlign: "center" },
  corpo: { ...texto(tipografia.corpo, { cor: cores.texto }), textAlign: "center" },
  apoio: { ...texto(tipografia.apoio, { cor: cores.textoFraco }), textAlign: "center" },
  erro: { ...texto(tipografia.apoio, { cor: cores.erroTexto }), textAlign: "center" },
  botoes: { alignSelf: "stretch", gap: espaco.minimo, marginTop: espaco.entreItens },
});
