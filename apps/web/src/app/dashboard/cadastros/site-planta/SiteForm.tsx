"use client";

import { EditorDeTextoFormatado } from "@/components/dashboard/TextoFormatado";
import { useActionState, useEffect, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { ChevronDownIcon } from "@/components/dashboard/icons";
import { getInputClasses } from "@/components/FormField";
import { FilterDatePicker } from "@/components/dashboard/FilterDatePicker";
import { SelecaoMultipla } from "@/components/dashboard/SelecaoMultipla";
import { SelectComBusca } from "@/components/dashboard/SelectComBusca";
import { carregarCidades, ESTADOS_DO_BRASIL, type CidadesPorUf } from "@/lib/estados-e-cidades";
import { TIPOS_DE_INTERVENCAO } from "./constantes";
import { salvarSite, type EstadoDoFormulario, type ValoresDoSite } from "./actions";
import type { Opcao } from "./queries";

const LISTAGEM = "/dashboard/cadastros/site-planta";

const rotuloClasses = "mb-1.5 block text-xs font-medium uppercase tracking-wide text-brand-muted";

function Campo({
  id,
  rotulo,
  obrigatorio,
  children,
  className = "",
}: {
  id: string;
  rotulo: string;
  obrigatorio?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className={rotuloClasses}>
        {rotulo}
        {obrigatorio && <span className="text-red-400"> *</span>}
      </label>
      {children}
    </div>
  );
}

/**
 * Select do formulario, nao do filtro. `FilterSelect` nao serve aqui: ele usa
 * a primeira opcao como rotulo flutuante (nao ha `<label>` na barra de
 * filtros) e pinta o texto de `brand-muted`. Num formulario o valor escolhido
 * precisa ler como valor preenchido, e o rotulo e um `<label>` de verdade.
 */
function Select({
  id,
  name,
  options,
  defaultValue,
  required,
  vazio,
  comVazio = true,
}: {
  id: string;
  name: string;
  options: Opcao[];
  defaultValue: string;
  required?: boolean;
  vazio: string;
  /** `false` tira a opcao em branco -- usado em "Status", cuja coluna e
   * boolean `not null`: nao ha estado "nenhum" legitimo para oferecer. */
  comVazio?: boolean;
}) {
  return (
    <div className="relative">
      <select
        id={id}
        name={name}
        required={required}
        defaultValue={defaultValue}
        className={`peer ${getInputClasses(false)} appearance-none pr-9`}
      >
        {comVazio && <option value="">{vazio}</option>}
        {options.map((opcao) => (
          <option key={opcao.value} value={opcao.value}>
            {opcao.label}
          </option>
        ))}
      </select>
      <ChevronDownIcon className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-muted transition-transform duration-200 peer-focus:rotate-180" />
    </div>
  );
}

/** Campo de texto simples -- o formulario tem mais de uma dezena deles, e
 * repetir a marcacao inteira em cada um so espalha oportunidade de divergir.
 * `inputRef` e separado de `resto` porque `ref` nao passa por spread de props
 * comuns sem `forwardRef`; aqui basta encaminhar manualmente. */
function Texto({
  id,
  rotulo,
  valor,
  obrigatorio,
  inputRef,
  className = "",
  ...resto
}: {
  id: string;
  rotulo: string;
  valor: string;
  obrigatorio?: boolean;
  inputRef?: React.Ref<HTMLInputElement>;
  className?: string;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Campo id={id} rotulo={rotulo} obrigatorio={obrigatorio} className={className}>
      <input
        id={id}
        name={id}
        type="text"
        ref={inputRef}
        defaultValue={valor}
        className={getInputClasses(false)}
        {...resto}
      />
    </Campo>
  );
}

function Checkbox({ id, rotulo, marcado }: { id: string; rotulo: string; marcado: boolean }) {
  return (
    <label htmlFor={id} className="flex items-center gap-2 text-sm text-white">
      <input
        id={id}
        name={id}
        type="checkbox"
        defaultChecked={marcado}
        className="h-4 w-4 rounded border-slate-700 bg-brand-navy accent-brand-green"
      />
      {rotulo}
    </label>
  );
}

const STATUS_OPCOES: Opcao[] = [
  { value: "ativo", label: "Ativo" },
  { value: "inativo", label: "Inativo" },
];

export function SiteForm({
  id,
  valoresIniciais,
  opcoes,
  sitesSuperiores,
}: {
  /** Ausente na criacao; presente na edicao. */
  id?: number;
  valoresIniciais: ValoresDoSite;
  opcoes: { gruposSites: Opcao[]; tiposServico: Opcao[]; responsaveis: Opcao[]; tiposCurva: Opcao[] };
  /** Migration 0021. Ja vem sem o proprio site em edicao -- ver
   * `getSitesParaSuperior`. */
  sitesSuperiores: Opcao[];
}) {
  const [estado, formAction, enviando] = useActionState<EstadoDoFormulario, FormData>(
    salvarSite,
    {},
  );

  // Depois de uma recusa, o formulario volta com o que a pessoa tinha digitado,
  // e nao com o valor original do banco.
  const valores = estado.valores ?? valoresIniciais;

  const cepRef = useRef<HTMLInputElement>(null);
  const enderecoRef = useRef<HTMLInputElement>(null);
  const bairroRef = useRef<HTMLInputElement>(null);
  const latitudeRef = useRef<HTMLInputElement>(null);
  const longitudeRef = useRef<HTMLInputElement>(null);

  // UF e Cidade sao listas, como no antigo (18/12/2026): a Cidade mostra so
  // as do estado escolhido. Controladas aqui porque a busca de CEP preenche as
  // duas.
  const [uf, setUf] = useState(valores.uf);
  const [cidade, setCidade] = useState(valores.cidade);
  const [cidadesPorUf, setCidadesPorUf] = useState<CidadesPorUf | null>(null);
  useEffect(() => {
    carregarCidades().then(setCidadesPorUf, () => setCidadesPorUf({}));
  }, []);
  const opcoesDeUf: { value: string; label: string }[] = ESTADOS_DO_BRASIL.map((estado) => ({
    value: estado.sigla,
    label: estado.nome,
  }));
  // UF antiga fora da lista (texto livre de antes) continua aparecendo, para
  // salvar nao apaga-la sem ninguem pedir. O mesmo vale para a cidade.
  if (uf && !opcoesDeUf.some((opcao) => opcao.value === uf)) opcoesDeUf.unshift({ value: uf, label: uf });
  const nomesDasCidades = cidadesPorUf?.[uf] ?? [];
  const opcoesDeCidade = nomesDasCidades.map((nome) => ({ value: nome, label: nome }));
  if (cidade && !nomesDasCidades.includes(cidade)) opcoesDeCidade.unshift({ value: cidade, label: cidade });

  const [buscandoCep, setBuscandoCep] = useState(false);
  const [erroCep, setErroCep] = useState<string | null>(null);
  const [buscandoGps, setBuscandoGps] = useState(false);
  const [erroGps, setErroGps] = useState<string | null>(null);

  /**
   * Preenche Endereço/Bairro/Cidade/UF a partir do CEP, via `/api/cep` --
   * proxy nosso para o ViaCEP, não o ViaCEP direto (ver o comentário em
   * `app/api/cep/route.ts`: a CSP deste app restringe `connect-src` ao
   * Supabase de propósito, e chamar um domínio externo direto do navegador
   * cairia bloqueado nela). Só ajuda a digitar -- quem preenche os campos
   * manda o que quiser no submit, a busca não valida nada sozinha.
   */
  async function buscarCep() {
    const digitos = (cepRef.current?.value ?? "").replace(/\D/g, "");
    if (digitos.length !== 8) {
      setErroCep("Informe um CEP com 8 dígitos.");
      return;
    }

    setErroCep(null);
    setBuscandoCep(true);
    try {
      const resposta = await fetch(`/api/cep?cep=${digitos}`);
      const dados = await resposta.json();

      if (!resposta.ok) {
        setErroCep(resposta.status === 404 ? "CEP não encontrado." : "Não foi possível buscar o CEP agora. Tente novamente.");
        return;
      }

      if (enderecoRef.current) enderecoRef.current.value = dados.logradouro ?? "";
      if (bairroRef.current) bairroRef.current.value = dados.bairro ?? "";
      setUf(dados.uf ?? "");
      setCidade(dados.localidade ?? "");
    } catch {
      setErroCep("Não foi possível buscar o CEP agora. Tente novamente.");
    } finally {
      setBuscandoCep(false);
    }
  }

  /** Captura a posição atual do navegador em Latitude/Longitude. Pede
   * permissão do próprio navegador -- nada aqui contorna esse aviso. */
  function capturarGps() {
    if (!navigator.geolocation) {
      setErroGps("Seu navegador não oferece geolocalização.");
      return;
    }

    setErroGps(null);
    setBuscandoGps(true);
    navigator.geolocation.getCurrentPosition(
      (posicao) => {
        if (latitudeRef.current) latitudeRef.current.value = posicao.coords.latitude.toFixed(7);
        if (longitudeRef.current) longitudeRef.current.value = posicao.coords.longitude.toFixed(7);
        setBuscandoGps(false);
      },
      () => {
        setErroGps("Não foi possível obter sua localização. Verifique a permissão do navegador.");
        setBuscandoGps(false);
      },
    );
  }

  return (
    <form action={formAction} className="space-y-4 p-4">
      {id !== undefined && <input type="hidden" name="id" value={id} />}

      {estado.erro && (
        <p
          role="alert"
          className="rounded-md border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300"
        >
          {estado.erro}
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Texto id="regional" rotulo="Regional" valor={valores.regional} obrigatorio required />

        {/* Como no antigo (18/12/2026): obrigatorio com "Raiz" de padrao, o
            caminho inteiro de cada site e busca no topo da lista. */}
        <Campo id="site_superior_id" rotulo="Site Superior" obrigatorio>
          <SelectComBusca
            id="site_superior_id"
            name="site_superior_id"
            options={sitesSuperiores}
            defaultValue={valores.siteSuperiorId}
            vazio="Raiz"
            rotuloDaBusca="Buscar site superior"
          />
        </Campo>

        <Campo id="nome" rotulo="Nome do Site" obrigatorio>
          <input
            id="nome"
            name="nome"
            type="text"
            required
            defaultValue={valores.nome}
            className={getInputClasses(Boolean(estado.erro))}
          />
        </Campo>

        {/* Junto do Nome do Site, como na referencia -- as duas flags mais
            comuns de um site novo, sem precisar rolar ate o fim do formulario
            para achá-las. */}
        <div className="flex items-center gap-5 sm:pt-6">
          <Checkbox id="recebe_visita" rotulo="Recebe visita" marcado={valores.recebeVisita} />
          <Checkbox
            id="gerar_qrcode_automatico"
            rotulo="Gerar QR-Code automático"
            marcado={valores.gerarQrcodeAutomatico}
          />
        </div>

        <Texto id="sigla" rotulo="Nome abreviado do site" valor={valores.sigla} />

        <Campo id="responsavel_id" rotulo="Responsável">
          <Select
            id="responsavel_id"
            name="responsavel_id"
            options={opcoes.responsaveis}
            defaultValue={valores.responsavelId}
            vazio="Nenhum"
          />
        </Campo>

        <Campo id="observacao" rotulo="Observação" className="sm:col-span-2">
          {/* Negrito, italico e lista, como o editor do sistema de referencia. */}
          <EditorDeTextoFormatado
            id="observacao"
            name="observacao"
            rows={3}
            defaultValue={valores.observacao}
            className={`${getInputClasses(false)} resize-y`}
          />
        </Campo>

        <Campo id="tipo_servico_id" rotulo="Tipo de Serviço">
          <Select
            id="tipo_servico_id"
            name="tipo_servico_id"
            options={opcoes.tiposServico}
            defaultValue={valores.tipoServicoId}
            vazio="Nenhum"
          />
        </Campo>

        <Campo id="grupo_site_id" rotulo="Grupo de Sites" obrigatorio>
          <Select
            id="grupo_site_id"
            name="grupo_site_id"
            required
            options={opcoes.gruposSites}
            defaultValue={valores.grupoSiteId}
            vazio="Selecione..."
          />
        </Campo>

        <div>
          <label htmlFor="cep" className={rotuloClasses}>
            CEP
          </label>
          <div className="flex gap-2">
            <input
              id="cep"
              name="cep"
              type="text"
              ref={cepRef}
              inputMode="numeric"
              defaultValue={valores.cep}
              className={getInputClasses(false)}
            />
            <button
              type="button"
              onClick={buscarCep}
              disabled={buscandoCep}
              className="shrink-0 rounded-md bg-brand-blue px-4 text-sm font-medium text-branco transition-colors hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {buscandoCep ? "Buscando..." : "Procurar CEP"}
            </button>
          </div>
          {erroCep && <p className="mt-1.5 text-xs text-red-400">{erroCep}</p>}
        </div>

        <Texto id="endereco" rotulo="Endereço" valor={valores.endereco} inputRef={enderecoRef} />

        <div className="grid grid-cols-3 gap-3 sm:col-span-2">
          <div>
            <label htmlFor="numero" className={rotuloClasses}>
              Número
            </label>
            <div className="flex gap-2">
              {/* Texto e nao number: "123-A", "s/n" e "km 12" sao numeros de
                  porta legitimos, e nenhum deles cabe num campo numerico. */}
              <input
                id="numero"
                name="numero"
                type="text"
                defaultValue={valores.numero}
                className={getInputClasses(false)}
              />
              <button
                type="button"
                onClick={capturarGps}
                disabled={buscandoGps}
                className="shrink-0 rounded-md bg-brand-blue px-3 text-sm font-medium text-branco transition-colors hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {buscandoGps ? "..." : "GPS"}
              </button>
            </div>
          </div>

          <Texto id="bairro" rotulo="Bairro" valor={valores.bairro} inputRef={bairroRef} />
          <Texto id="complemento" rotulo="Complemento" valor={valores.complemento} />
        </div>
        {erroGps && <p className="-mt-2 text-xs text-red-400 sm:col-span-2">{erroGps}</p>}

        <Texto id="pais" rotulo="País" valor={valores.pais} />
        <div />

        <div className="grid grid-cols-3 gap-3 sm:col-span-2">
          <Campo id="uf" rotulo="UF">
            <SelectComBusca
              id="uf"
              name="uf"
              options={opcoesDeUf}
              value={uf}
              onChange={(nova) => {
                // Trocar de estado limpa a cidade: a de antes nao e dele.
                if (nova !== uf) setCidade("");
                setUf(nova);
              }}
              vazio="Selecione"
              rotuloDaBusca="Buscar estado"
            />
          </Campo>

          <Campo id="cidade" rotulo="Cidade" className="col-span-2">
            <SelectComBusca
              id="cidade"
              name="cidade"
              options={opcoesDeCidade}
              value={cidade}
              onChange={setCidade}
              vazio="Selecione"
              rotuloDaBusca="Buscar cidade"
            />
          </Campo>
        </div>

        <div className="grid grid-cols-3 gap-3 sm:col-span-2">
          <Texto
            id="latitude"
            rotulo="Latitude"
            valor={valores.latitude}
            inputRef={latitudeRef}
            inputMode="decimal"
          />
          <Texto
            id="longitude"
            rotulo="Longitude"
            valor={valores.longitude}
            inputRef={longitudeRef}
            inputMode="decimal"
          />
          <Texto
            id="raio_metros"
            rotulo="Raio (metros)"
            valor={valores.raioMetros}
            inputMode="numeric"
          />
        </div>

        <div className="grid grid-cols-3 gap-3 sm:col-span-2">
          <Texto id="cod_cliente" rotulo="Cód. Cliente" valor={valores.codCliente} />
          <Texto id="cod_posto" rotulo="Cód. Posto" valor={valores.codPosto} />
          <Texto id="filial" rotulo="Filial" valor={valores.filial} />
        </div>

        <Texto
          id="info_adicional_1"
          rotulo="Informações Adicionais 1"
          valor={valores.infoAdicional1}
          className="sm:col-span-2"
        />
        <Texto
          id="info_adicional_2"
          rotulo="Informações Adicionais 2"
          valor={valores.infoAdicional2}
          className="sm:col-span-2"
        />

        <Campo id="emails_eventos" rotulo="E-mails Eventos" className="sm:col-span-2">
          <textarea
            id="emails_eventos"
            name="emails_eventos"
            rows={2}
            defaultValue={valores.emailsEventos}
            placeholder="contato@cliente.com.br, gerente@cliente.com.br"
            className={`${getInputClasses(false)} resize-y`}
          />
        </Campo>

        <Campo id="emails_checklist" rotulo="E-mails Checklist" className="sm:col-span-2">
          <textarea
            id="emails_checklist"
            name="emails_checklist"
            rows={2}
            defaultValue={valores.emailsChecklist}
            placeholder="contato@cliente.com.br"
            className={`${getInputClasses(false)} resize-y`}
          />
        </Campo>

        <div className="sm:col-span-2">
          <SelecaoMultipla
            name="notificar_eventos"
            opcoes={opcoes.responsaveis}
            iniciais={valores.notificarEventos}
            rotuloDoItem="pessoa"
            textoSemOpcoes="Nenhum usuário cadastrado ainda."
          />
        </div>

        <Campo id="responsavel_perda_id" rotulo="Perda">
          <Select
            id="responsavel_perda_id"
            name="responsavel_perda_id"
            options={opcoes.responsaveis}
            defaultValue={valores.responsavelPerdaId}
            vazio="Nenhum"
          />
        </Campo>

        <Campo id="responsavel_prevencao_id" rotulo="Prevenção">
          <Select
            id="responsavel_prevencao_id"
            name="responsavel_prevencao_id"
            options={opcoes.responsaveis}
            defaultValue={valores.responsavelPrevencaoId}
            vazio="Nenhum"
          />
        </Campo>

        <Campo id="tipo_curva_id" rotulo="Tipo de Curva">
          <Select
            id="tipo_curva_id"
            name="tipo_curva_id"
            options={opcoes.tiposCurva}
            defaultValue={valores.tipoCurvaId}
            vazio="Nenhum"
          />
        </Campo>

        <Campo id="tipo_intervencao" rotulo="Tipo Intervenção">
          <Select
            id="tipo_intervencao"
            name="tipo_intervencao"
            options={TIPOS_DE_INTERVENCAO}
            defaultValue={valores.tipoIntervencao}
            vazio="Nenhum"
          />
        </Campo>

        <div className="grid grid-cols-3 gap-3">
          <Campo id="data_instalacao" rotulo="Data Instalação">
            <FilterDatePicker label="Data Instalação" name="data_instalacao" defaultValue={valores.dataInstalacao} />
          </Campo>
          <Texto
            id="dias_instalacao"
            rotulo="Dias de Instalação"
            valor={valores.diasInstalacao}
            inputMode="numeric"
          />
          <Campo id="data_desinstalacao" rotulo="Data Desinstalação">
            <FilterDatePicker
              label="Data Desinstalação"
              name="data_desinstalacao"
              defaultValue={valores.dataDesinstalacao}
            />
          </Campo>
        </div>

        <Campo id="status" rotulo="Status">
          <Select
            id="status"
            name="status"
            options={STATUS_OPCOES}
            defaultValue={valores.ativo ? "ativo" : "inativo"}
            vazio="Selecione"
            comVazio={false}
          />
        </Campo>

        <div className="flex items-center sm:pt-6">
          <Checkbox
            id="gerar_registro_coletas"
            rotulo="Gerar registro em Coletas Importadas"
            marcado={valores.gerarRegistroColetas}
          />
        </div>
      </div>

      <div className="flex items-center gap-3 pt-2">
        <Button type="submit" loading={enviando} disabled={enviando}>
          {enviando ? "Salvando..." : "Salvar"}
        </Button>
        <Button href={LISTAGEM} variant="secondary" disabled={enviando}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
