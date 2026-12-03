import { useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";
import Constants from "expo-constants";
import * as Updates from "expo-updates";

import { supabase } from "./supabase";
import { deveRegistrar, detalhesDoAparelho } from "./registro-de-uso";

/**
 * Grava `app_aberto` (0121) ao abrir o app com a sessao valendo -- inclusive
 * logo depois do login -- e ao voltar do segundo plano passado o intervalo de
 * `registro-de-uso.ts`. Autor e cargo o banco carimba; o app manda so os
 * detalhes do aparelho.
 *
 * NUNCA ATRAPALHA O INSPETOR, como a telemetria do portal: nada espera por
 * este insert, e falha (sem sinal, conta recem-desativada) nao aparece na
 * tela nem conta como registro feito -- a proxima volta ao app tenta de novo.
 * Abertura sem sinal se perde; o trabalho de campo em si aparece no
 * relatorio pelas visitas, que chegam ao banco quando o sinal volta.
 */
export function useRegistroDeUso(idDoUsuario: string | null): void {
  /** Ultimo registro BEM-SUCEDIDO, por usuario: trocar de conta grava de novo. */
  const ultimo = useRef<{ id: string; em: number } | null>(null);
  const emVoo = useRef(false);

  useEffect(() => {
    if (!idDoUsuario) return;

    const registrar = () => {
      const anterior = ultimo.current?.id === idDoUsuario ? ultimo.current.em : null;
      if (emVoo.current || !deveRegistrar(anterior, Date.now())) return;
      emVoo.current = true;

      const detalhes = detalhesDoAparelho({
        versao: Constants.expoConfig?.version,
        sistema: Platform.OS,
        updateId: Updates.updateId,
        embutida: Updates.isEmbeddedLaunch,
      });

      void Promise.resolve(supabase.from("eventos_de_uso").insert({ evento: "app_aberto", detalhes }))
        .then(({ error }) => {
          if (!error) ultimo.current = { id: idDoUsuario, em: Date.now() };
        })
        .catch(() => undefined)
        .finally(() => {
          emVoo.current = false;
        });
    };

    registrar();
    const assinatura = AppState.addEventListener("change", (estado) => {
      if (estado === "active") registrar();
    });
    return () => assinatura.remove();
  }, [idDoUsuario]);
}
