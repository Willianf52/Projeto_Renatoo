"use client";

import { EditorDeTextoFormatado } from "@/components/dashboard/TextoFormatado";
import { useActionState, useEffect, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { ChevronDownIcon } from "@/components/dashboard/icons";
import { getInputClasses } from "@/components/FormField";
import { FilterMultiSelect } from "@/components/dashboard/FilterMultiSelect";
import { SelectComBusca } from "@/components/dashboard/SelectComBusca";
import { carregarCidades, ESTADOS_DO_BRASIL, type CidadesPorUf } from "@/lib/estados-e-cidades";
import { salvarSite, type EstadoDoFormulario, type ValoresDoSite } from "./actions";
import type { Opcao } from "./queries";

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
      {/* `key`: depois de um erro ao salvar, o React limpa o formulario e cada
          campo volta ao valor padrao. No `<select>`, o padrao e o da primeira
          montagem (vazio no site novo), e Responsavel, Perda, Prevencao e
          Status sumiam (21/12/2026). Com a chave, o campo e montado de novo
          com o valor que a pessoa tinha escolhido. */}
      <select
        key={defaultValue}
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
  { value: "ativo", label: "ATIVO" },
  { value: "inativo", label: "INATIVO" },
];

/** Os paises da lista do antigo (18/12/2026), na mesma ordem. */
const PAISES: Opcao[] = [
  "Argentina",
  "Bolívia",
  "Brasil",
  "Chile",
  "Colômbia",
  "Costa Rica",
  "Equador",
  "México",
  "Peru",
].map((nome) => ({ value: nome, label: nome }));

/**
 * Uma linha do formulario como no antigo (18/12/2026): o nome do campo a
 * esquerda, numa coluna fixa, e o campo a direita. No celular o nome sobe
 * para cima do campo.
 */
function Linha({
  id,
  rotulo,
  obrigatorio,
  children,
}: {
  id?: string;
  rotulo: string;
  obrigatorio?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[10rem_1fr] sm:gap-4">
      <label htmlFor={id} className="text-sm font-semibold text-white sm:pt-2">
        {rotulo}
        {obrigatorio && <span aria-hidden="true" className="text-red-400">*</span>}
      </label>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Nome de campo no meio da linha (Bairro, Longitude, Cód. Posto...). */
function RotuloNaLinha({ id, rotulo, obrigatorio }: { id: string; rotulo: string; obrigatorio?: boolean }) {
  return (
    <label htmlFor={id} className="shrink-0 text-sm font-semibold text-white sm:pt-2">
      {rotulo}
      {obrigatorio && <span aria-hidden="true" className="text-red-400">*</span>}
    </label>
  );
}

/** Campo de texto simples, sem rotulo (a `Linha` poe o rotulo). */
function Entrada({
  id,
  valor,
  className = "",
  inputRef,
  ...resto
}: {
  id: string;
  valor: string;
  className?: string;
  inputRef?: React.Ref<HTMLInputElement>;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    // A largura vai num envoltorio: na classe do campo o `w-full` venceria.
    <div className={className}>
      <input
        id={id}
        name={id}
        type="text"
        ref={inputRef}
        defaultValue={valor}
        className={getInputClasses(false)}
        {...resto}
      />
    </div>
  );
}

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

  // Site novo abre com o Status em ":: Selecione ::", como no antigo; na
  // edicao (ou depois de uma recusa) vem o que ja estava.
  const statusInicial = id === undefined && !estado.valores ? "" : valores.ativo ? "ativo" : "inativo";

  return (
    <form action={formAction} className="space-y-4 p-4">
      {id !== undefined && <input type="hidden" name="id" value={id} />}
      {/* Fora do formulario no antigo, mas guardados no site: vao escondidos
          para salvar nao apaga-los. Os e-mails se editam na linha da lista. */}
      <input type="hidden" name="emails_eventos" value={valores.emailsEventos} />
      <input type="hidden" name="emails_checklist" value={valores.emailsChecklist} />
      <input type="hidden" name="tipo_intervencao" value={valores.tipoIntervencao} />
      <input type="hidden" name="data_instalacao" value={valores.dataInstalacao} />
      <input type="hidden" name="dias_instalacao" value={valores.diasInstalacao} />
      <input type="hidden" name="data_desinstalacao" value={valores.dataDesinstalacao} />

      <div className="border-b border-slate-800">
        <span className="inline-block rounded-t-md border border-b-0 border-slate-700 px-4 py-2 text-sm text-white">
          Site
        </span>
      </div>

      {estado.erro && (
        <p
          role="alert"
          className="rounded-md border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300"
        >
          {estado.erro}
        </p>
      )}

      <Linha id="regional" rotulo="Regional" obrigatorio>
        <Entrada id="regional" valor={valores.regional} required placeholder="Digite o Nome da Regional" className="max-w-md" />
      </Linha>

      <Linha id="site_superior_id" rotulo="Site Superior" obrigatorio>
        <div className="max-w-2xl">
          <SelectComBusca
            id="site_superior_id"
            name="site_superior_id"
            options={sitesSuperiores}
            defaultValue={valores.siteSuperiorId}
            vazio="Raiz"
            rotuloDaBusca="Buscar site superior"
          />
        </div>
      </Linha>

      <Linha id="nome" rotulo="Nome do Site" obrigatorio>
        <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
          <Entrada
            id="nome"
            valor={valores.nome}
            required
            placeholder="Digite o Nome do Local"
            className="max-w-md flex-1"
          />
          <Checkbox id="recebe_visita" rotulo="Recebe visita" marcado={valores.recebeVisita} />
          <Checkbox id="gerar_qrcode_automatico" rotulo="Gerar QRCode Automático" marcado={valores.gerarQrcodeAutomatico} />
        </div>
      </Linha>

      <Linha id="sigla" rotulo="Nome abreviado do site" obrigatorio>
        <div className="flex items-center gap-2">
          <Entrada id="sigla" valor={valores.sigla} required placeholder="Digite o Nome da Sigla do Local" className="max-w-56" />
          <span
            title="Este nome será utilizado na etiqueta QrCode"
            className="flex h-4 w-4 shrink-0 cursor-help items-center justify-center rounded-full bg-slate-300 text-[10px] font-bold text-brand-navy"
          >
            ?
          </span>
        </div>
      </Linha>

      <Linha id="responsavel_id" rotulo="Responsável" obrigatorio>
        <div className="max-w-sm">
          <Select
            id="responsavel_id"
            name="responsavel_id"
            required
            options={opcoes.responsaveis}
            defaultValue={valores.responsavelId}
            vazio=""
          />
        </div>
      </Linha>

      <Linha rotulo="E-mails de Classificação">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <div className="flex flex-col gap-1.5 sm:flex-row sm:gap-3">
            <RotuloNaLinha id="responsavel_perda_id" rotulo="Perda" obrigatorio />
            <div className="flex-1">
              <Select
                id="responsavel_perda_id"
                name="responsavel_perda_id"
                required
                options={opcoes.responsaveis}
                defaultValue={valores.responsavelPerdaId}
                vazio=""
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5 sm:flex-row sm:gap-3">
            <RotuloNaLinha id="responsavel_prevencao_id" rotulo="Prevenção" obrigatorio />
            <div className="flex-1">
              <Select
                id="responsavel_prevencao_id"
                name="responsavel_prevencao_id"
                required
                options={opcoes.responsaveis}
                defaultValue={valores.responsavelPrevencaoId}
                vazio=""
              />
            </div>
          </div>
        </div>
      </Linha>

      <Linha id="observacao" rotulo="Observação">
        {/* Negrito, italico e lista, como o editor do antigo. */}
        <EditorDeTextoFormatado
          id="observacao"
          name="observacao"
          rows={5}
          defaultValue={valores.observacao}
          className={`${getInputClasses(false)} resize-y`}
        />
      </Linha>

      <Linha id="tipo_servico_id" rotulo="Tipo Serviços">
        <div className="max-w-sm">
          <Select
            id="tipo_servico_id"
            name="tipo_servico_id"
            options={opcoes.tiposServico}
            defaultValue={valores.tipoServicoId}
            vazio=""
          />
        </div>
      </Linha>

      <Linha rotulo="Notificações Eventos">
        <div className="max-w-sm">
          <FilterMultiSelect
            label="Notificações Eventos"
            name="notificar_eventos"
            options={opcoes.responsaveis}
            defaultValues={valores.notificarEventos}
            textoVazio=""
          />
        </div>
      </Linha>

      <Linha rotulo="Grupo de Sites" obrigatorio>
        {/* Varias escolhas, como no antigo (0130). O grupo principal (o que
            decide o que o cliente ve e o checklist) fica o atual, se continuar
            marcado; os outros sao so cadastro. Ver `separarGrupos`. */}
        <input type="hidden" name="grupo_principal" value={valores.grupoSiteId} />
        <div className="max-w-sm">
          <FilterMultiSelect
            label="Grupo de Sites"
            name="grupos_site"
            options={opcoes.gruposSites}
            defaultValues={[valores.grupoSiteId, ...valores.gruposExtras].filter(Boolean)}
            textoVazio=""
          />
        </div>
      </Linha>

      <Linha id="tipo_curva_id" rotulo="Tipo de Curva">
        <div className="max-w-sm">
          <Select
            id="tipo_curva_id"
            name="tipo_curva_id"
            options={opcoes.tiposCurva}
            defaultValue={valores.tipoCurvaId}
            vazio="Tipo de Curva"
          />
        </div>
      </Linha>

      <Linha id="cep" rotulo="CEP">
        <div className="flex flex-wrap items-center gap-3">
          <Entrada id="cep" valor={valores.cep} inputRef={cepRef} inputMode="numeric" placeholder="Digite o CEP" className="max-w-56" />
          <button
            type="button"
            onClick={buscarCep}
            disabled={buscandoCep}
            className="h-10 w-full max-w-xs rounded-md bg-brand-blue px-4 text-sm font-medium text-branco transition-colors hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {buscandoCep ? "Buscando..." : "Procurar CEP"}
          </button>
        </div>
        {erroCep && <p className="mt-1.5 text-xs text-red-400">{erroCep}</p>}
      </Linha>

      <Linha id="endereco" rotulo="Endereço">
        <Entrada id="endereco" valor={valores.endereco} inputRef={enderecoRef} className="max-w-md" />
      </Linha>

      <Linha id="numero" rotulo="Número">
        <div className="flex flex-wrap items-start gap-3">
          {/* Texto e nao number: "123-A", "s/n" e "km 12" sao numeros de
              porta legitimos, e nenhum deles cabe num campo numerico. */}
          <Entrada id="numero" valor={valores.numero} className="w-16" />
          <button
            type="button"
            onClick={capturarGps}
            disabled={buscandoGps}
            className="h-10 shrink-0 rounded-md bg-brand-blue px-3 text-sm font-medium text-branco transition-colors hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {buscandoGps ? "..." : "GPS"}
          </button>
          <RotuloNaLinha id="bairro" rotulo="Bairro" />
          <Entrada id="bairro" valor={valores.bairro} inputRef={bairroRef} className="w-56" />
          <RotuloNaLinha id="complemento" rotulo="Complemento" />
          <Entrada id="complemento" valor={valores.complemento} className="w-36" />
        </div>
        {erroGps && <p className="mt-1.5 text-xs text-red-400">{erroGps}</p>}
      </Linha>

      <Linha id="pais" rotulo="País" obrigatorio>
        <div className="max-w-2xl">
          <Select id="pais" name="pais" required options={PAISES} defaultValue={valores.pais || "Brasil"} vazio="" />
        </div>
      </Linha>

      <Linha id="uf" rotulo="UF" obrigatorio>
        <div className="flex flex-wrap items-start gap-3">
          <div className="w-40">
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
              vazio="Estado"
              rotuloDaBusca="Buscar estado"
            />
          </div>
          <RotuloNaLinha id="cidade" rotulo="Cidade" obrigatorio />
          <div className="w-56">
            <SelectComBusca
              id="cidade"
              name="cidade"
              options={opcoesDeCidade}
              value={cidade}
              onChange={setCidade}
              vazio="Cidade"
              rotuloDaBusca="Buscar cidade"
            />
          </div>
        </div>
      </Linha>

      <Linha id="latitude" rotulo="Latitude">
        <div className="flex flex-wrap items-start gap-3">
          <Entrada id="latitude" valor={valores.latitude} inputRef={latitudeRef} inputMode="decimal" className="w-36" />
          <RotuloNaLinha id="longitude" rotulo="Longitude" />
          <Entrada id="longitude" valor={valores.longitude} inputRef={longitudeRef} inputMode="decimal" className="w-36" />
          <RotuloNaLinha id="raio_metros" rotulo="Raio (metros)" />
          <Entrada id="raio_metros" valor={valores.raioMetros} inputMode="numeric" className="w-16" />
        </div>
      </Linha>

      <Linha id="cod_cliente" rotulo="Cód. Cliente">
        <div className="flex flex-wrap items-start gap-3">
          <Entrada id="cod_cliente" valor={valores.codCliente} className="w-24" />
          <RotuloNaLinha id="cod_posto" rotulo="Cód. Posto" />
          <Entrada id="cod_posto" valor={valores.codPosto} className="w-24" />
          <RotuloNaLinha id="filial" rotulo="Filial" />
          <Entrada id="filial" valor={valores.filial} className="w-24" />
        </div>
      </Linha>

      <Linha id="info_adicional_1" rotulo="Informações Adicionais 1">
        <Entrada id="info_adicional_1" valor={valores.infoAdicional1} />
      </Linha>

      <Linha id="info_adicional_2" rotulo="Informações Adicionais 2">
        <Entrada id="info_adicional_2" valor={valores.infoAdicional2} />
      </Linha>

      <Linha id="status" rotulo="Status" obrigatorio>
        <div className="max-w-xs">
          <Select
            id="status"
            name="status"
            required
            options={STATUS_OPCOES}
            defaultValue={statusInicial}
            vazio=":: Selecione ::"
          />
        </div>
      </Linha>

      <Linha rotulo="">
        <div className="flex items-center gap-2">
          <Checkbox
            id="gerar_registro_coletas"
            rotulo="Gerar Registro em Coletas Importadas"
            marcado={valores.gerarRegistroColetas}
          />
          <span
            title="Ao marcar este campo, será criado automaticamente um registro adicional do local"
            className="flex h-4 w-4 shrink-0 cursor-help items-center justify-center rounded-full bg-slate-300 text-[10px] font-bold text-brand-navy"
          >
            ?
          </span>
        </div>
      </Linha>

      <div className="flex justify-end pt-2">
        <Button type="submit" loading={enviando} disabled={enviando} className="w-full sm:w-36">
          {enviando ? "Salvando..." : "Salvar"}
        </Button>
      </div>
    </form>
  );
}
