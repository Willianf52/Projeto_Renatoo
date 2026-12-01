import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";

import { Aviso } from "../componentes/Aviso";
import { Botao } from "../componentes/Botao";
import { Campo } from "../componentes/Campo";
import { EsqueletoDaLista } from "../componentes/Esqueleto";
import { EstadoVazio } from "../componentes/EstadoVazio";
import {
  dataBr,
  datasDoPeriodo,
  intervaloDigitado,
  lerAgendamentos,
  mascaraDeData,
  PERIODOS,
  ROTULO_DO_STATUS,
  type Agendamento,
  type Intervalo,
  type Periodo,
  type StatusDoAgendamento,
} from "../lib/agendados-e-respondidos";
import { colunaDeLeitura, cores, espaco, raio, texto, tipografia } from "../tema";

/**
 * "Checklists agendados", como no app do sistema de referencia: os
 * agendamentos das agendas do portal (ChecklistLab › Criar Agenda) no periodo,
 * com a legenda de cores. Aberta de dentro de uma inspecao, mostra so os do
 * local (`siteId`).
 *
 * "ESCOLHER DATAS" (01/12/2026), como no antigo: data inicial e final
 * digitadas e o botao Buscar, alem dos tres periodos prontos.
 *
 * Antes (ate 03/11/2026) era um estado vazio: o banco nao tinha agenda. Com a
 * 0084 no portal e a 0088 liberando a leitura para o campo, a lista e real.
 */

/** Cores da legenda; texto escuro sobre o amarelo para contraste. */
export const COR_DO_STATUS: Record<StatusDoAgendamento, { fundo: string; texto: string }> = {
  FINALIZADO: { fundo: "#16a34a", texto: "#ffffff" },
  AGENDADO: { fundo: "#eab308", texto: "#1f2937" },
  NO_PRAZO: { fundo: "#2563eb", texto: "#ffffff" },
  ATRASADO: { fundo: "#dc2626", texto: "#ffffff" },
  // Os dois do portal desde a 0098 (11/11/2026), nas cores da legenda de la.
  FINALIZADO_COM_ATRASO: { fundo: "#0e7490", texto: "#ffffff" },
  NAO_REALIZADO: { fundo: "#9f1239", texto: "#ffffff" },
};

export function SeloDoStatus({ status }: { status: StatusDoAgendamento }) {
  const cor = COR_DO_STATUS[status];
  return (
    <View style={[estilos.selo, { backgroundColor: cor.fundo }]}>
      <Text style={[estilos.seloTexto, { color: cor.texto }]}>{ROTULO_DO_STATUS[status]}</Text>
    </View>
  );
}

/** Os tres prontos ou as datas digitadas. */
type Escolha = Periodo | "datas";

/** dd/mm/aaaa de uma data aaaa-mm-dd. */
function paraDigitar(aaaaMmDd: string): string {
  return dataBr(aaaaMmDd);
}

export function TelaDeAgendados({ siteId = null }: { siteId?: number | null }) {
  const [escolha, setEscolha] = useState<Escolha>("proximos7");
  // Comecam nos proximos 7 dias, o periodo padrao.
  const [de, setDe] = useState(() => paraDigitar(datasDoPeriodo("proximos7").inicio));
  const [ate, setAte] = useState(() => paraDigitar(datasDoPeriodo("proximos7").fim));
  const [intervalo, setIntervalo] = useState<Intervalo | null>(null);
  const [erroDasDatas, setErroDasDatas] = useState<string | null>(null);
  // O que esta valendo na lista: um periodo pronto ou o intervalo buscado.
  const periodo: Periodo | Intervalo | null = escolha === "datas" ? intervalo : escolha;
  const [lista, setLista] = useState<Agendamento[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [atualizando, setAtualizando] = useState(false);

  const carregar = useCallback(
    async (escolhido: Periodo | Intervalo) => {
      const resultado = await lerAgendamentos(escolhido, siteId);
      if (resultado.ok) {
        setLista(resultado.lista);
        setErro(null);
      } else {
        setLista((atual) => atual ?? []);
        setErro(resultado.erro);
      }
    },
    [siteId],
  );

  useEffect(() => {
    // "Escolher datas" so busca no botao Buscar.
    if (periodo === null) return;
    let ativo = true;
    void lerAgendamentos(periodo, siteId).then((resultado) => {
      if (!ativo) return;
      if (resultado.ok) {
        setLista(resultado.lista);
        setErro(null);
      } else {
        setLista([]);
        setErro(resultado.erro);
      }
    });
    return () => {
      ativo = false;
    };
  }, [periodo, siteId]);

  const atualizar = async () => {
    if (periodo === null) return;
    setAtualizando(true);
    await carregar(periodo);
    setAtualizando(false);
  };

  const buscar = () => {
    const resultado = intervaloDigitado(de, ate);
    if (!resultado.ok) {
      setErroDasDatas(resultado.erro);
      return;
    }
    setErroDasDatas(null);
    setLista(null);
    setIntervalo(resultado.intervalo);
  };

  return (
    <View style={estilos.raiz}>
      <View style={estilos.topo}>
        <View style={estilos.periodos} accessibilityRole="radiogroup" accessibilityLabel="Período">
          {[...PERIODOS, { valor: "datas" as const, rotulo: "Escolher datas" }].map((p) => {
            const escolhido = p.valor === escolha;
            return (
              <Pressable
                key={p.valor}
                onPress={() => {
                  if (p.valor === escolha) return;
                  setLista(p.valor === "datas" && intervalo === null ? [] : null);
                  setErroDasDatas(null);
                  setEscolha(p.valor);
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected: escolhido }}
                style={[estilos.periodo, escolhido && estilos.periodoEscolhido]}
              >
                <Text style={[estilos.periodoTexto, escolhido && estilos.periodoTextoEscolhido]}>{p.rotulo}</Text>
              </Pressable>
            );
          })}
        </View>
        {escolha === "datas" ? (
          <View style={estilos.datas}>
            <View style={estilos.data}>
              <Campo
                rotulo="Data inicial"
                valor={de}
                aoMudar={(v) => setDe(mascaraDeData(v))}
                placeholder="dd/mm/aaaa"
                keyboardType="number-pad"
                maxLength={10}
              />
            </View>
            <View style={estilos.data}>
              <Campo
                rotulo="Data final"
                valor={ate}
                aoMudar={(v) => setAte(mascaraDeData(v))}
                placeholder="dd/mm/aaaa"
                keyboardType="number-pad"
                maxLength={10}
                returnKeyType="search"
                onSubmitEditing={buscar}
              />
            </View>
            <Botao titulo="Buscar" tamanho="medio" larguraTotal aoPressionar={buscar} />
            {erroDasDatas ? <Aviso mensagem={erroDasDatas} /> : null}
          </View>
        ) : null}
        <View style={estilos.legenda}>
          <Text style={estilos.legendaRotulo}>Legenda:</Text>
          {(Object.keys(COR_DO_STATUS) as StatusDoAgendamento[]).map((s) => (
            <SeloDoStatus key={s} status={s} />
          ))}
        </View>
        {erro ? <Aviso mensagem={erro} /> : null}
      </View>

      {lista === null ? (
        <View style={estilos.conteudo}>
          <EsqueletoDaLista />
        </View>
      ) : (
        <FlatList
          data={lista}
          keyExtractor={(item) => item.chave}
          contentContainerStyle={[estilos.conteudo, lista.length === 0 && estilos.vazio]}
          refreshControl={<RefreshControl refreshing={atualizando} onRefresh={atualizar} />}
          ListEmptyComponent={
            erro ? undefined : (
              <EstadoVazio
                titulo="Não há checklists para mostrar."
                descricao={
                  escolha === "datas" && intervalo === null
                    ? "Digite a data inicial e a final e toque em Buscar."
                    : "Nenhum agendamento no período escolhido. Os agendamentos vêm das agendas do portal."
                }
              />
            )
          }
          renderItem={({ item }) => (
            <View
              style={estilos.item}
              accessible
              accessibilityLabel={`${item.modelo}, ${item.site}, ${dataBr(item.dataPlanejada)}, ${ROTULO_DO_STATUS[item.status]}`}
            >
              <View style={estilos.itemTopo}>
                <Text style={estilos.itemTitulo}>{item.modelo}</Text>
                <SeloDoStatus status={item.status} />
              </View>
              {siteId === null ? <Text style={estilos.itemTexto}>{item.site}</Text> : null}
              <Text style={estilos.itemApoio}>
                Data planejada {dataBr(item.dataPlanejada)} · prazo {dataBr(item.prazo)}
              </Text>
              <Text style={estilos.itemApoio}>Agenda: {item.agenda}</Text>
            </View>
          )}
        />
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: cores.fundo },
  topo: { ...colunaDeLeitura, paddingHorizontal: espaco.interno, paddingTop: espaco.interno, gap: espaco.minimo },
  periodos: { flexDirection: "row", flexWrap: "wrap", gap: espaco.minimo },
  periodo: {
    borderWidth: 1,
    borderColor: cores.borda,
    borderRadius: raio.pilula,
    paddingHorizontal: espaco.entreItens,
    paddingVertical: espaco.minimo,
  },
  periodoEscolhido: { backgroundColor: cores.primaria, borderColor: cores.primaria },
  periodoTexto: texto(tipografia.apoio, { cor: cores.texto }),
  periodoTextoEscolhido: { color: cores.textoSobrePrimaria },
  datas: { flexDirection: "row", flexWrap: "wrap", gap: espaco.entreItens },
  data: { flexGrow: 1, flexBasis: 140 },
  legenda: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: espaco.minimo },
  legendaRotulo: texto(tipografia.apoio, { cor: cores.textoFraco }),
  selo: { borderRadius: raio.pilula, paddingHorizontal: espaco.minimo, paddingVertical: 2 },
  seloTexto: texto(tipografia.nota, {}),
  conteudo: { ...colunaDeLeitura, padding: espaco.interno, gap: espaco.entreItens },
  vazio: { flexGrow: 1, justifyContent: "center" },
  item: {
    backgroundColor: cores.superficie,
    borderRadius: raio.cartao,
    borderWidth: 1,
    borderColor: cores.borda,
    padding: espaco.interno,
    gap: 4,
  },
  itemTopo: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espaco.minimo },
  itemTitulo: { ...texto(tipografia.destaque, { cor: cores.texto }), flex: 1 },
  itemTexto: texto(tipografia.apoio, { cor: cores.texto }),
  itemApoio: texto(tipografia.nota, { cor: cores.textoFraco }),
});
