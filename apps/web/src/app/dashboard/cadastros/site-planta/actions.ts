"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { verificarEscritaComRls } from "@/lib/escrita-rls";
import { texto } from "@/lib/form-data";
import { lerListaDeEmails } from "@/lib/lista-de-emails";
import { traduzirErroPostgres } from "@/lib/postgrest-errors";
import type { Database } from "@projeto-renatoo/shared";
import { createClient } from "@/lib/supabase/server";
import { TIPOS_DE_INTERVENCAO } from "./constantes";
import { criarQrcodeAutomatico } from "./qrcode-automatico";
import { esquemaDeTexto, lerCelulares, lerCoordenada, lerRaio } from "./esquema";

const LISTAGEM = "/dashboard/cadastros/site-planta";

export type ValoresDoSite = {
  nome: string;
  sigla: string;
  grupoSiteId: string;
  /** Grupos a mais (0130): so cadastro, nao mudam escopo nem checklist. */
  gruposExtras: string[];
  tipoServicoId: string;
  responsavelId: string;
  siteSuperiorId: string;
  regional: string;
  cidade: string;
  uf: string;
  // Migration 0025 -- de volta apos a remocao da 0022, so em `sites`.
  latitude: string;
  longitude: string;
  observacao: string;
  cep: string;
  endereco: string;
  numero: string;
  bairro: string;
  complemento: string;
  pais: string;
  raioMetros: string;
  codCliente: string;
  codPosto: string;
  filial: string;
  infoAdicional1: string;
  infoAdicional2: string;
  /** "E-mails Eventos" (0065), como digitado: separados por virgula ou linha. */
  emailsEventos: string;
  /** "E-mails Checklist" (0082): recebem o aviso de inspecao do site. */
  emailsChecklist: string;
  /** "Notificacoes Eventos" (0082): ids das pessoas avisadas na abertura. */
  notificarEventos: string[];
  responsavelPerdaId: string;
  responsavelPrevencaoId: string;
  tipoIntervencao: string;
  dataInstalacao: string;
  diasInstalacao: string;
  dataDesinstalacao: string;
  /** "Tipo de Curva" (0086): id da lista, ou vazio. */
  tipoCurvaId: string;
  recebeVisita: boolean;
  gerarQrcodeAutomatico: boolean;
  gerarRegistroColetas: boolean;
  ativo: boolean;
  /** Status enviado em ":: Selecione ::" (o antigo obriga a escolher). */
  statusEmBranco?: boolean;
};

export type EstadoDoFormulario = {
  erro?: string;
  /** Devolvido para o formulario nao perder o que a pessoa digitou. */
  valores?: ValoresDoSite;
};

/**
 * "Grupo de Sites" e de varias escolhas, como no antigo (0130). O principal
 * (`sites.grupo_site_id`, que decide o escopo do cliente e o checklist) fica
 * o que ja era, se continuar marcado; senao, o primeiro marcado. Os outros
 * viram extras. Sem `grupos_site` no envio (planilha, chamadas antigas), vale
 * o `grupo_site_id` de sempre.
 */
function separarGrupos(formData: FormData): { principal: string; extras: string[] } {
  const marcados = Array.from(
    new Set(formData.getAll("grupos_site").map((v) => String(v).trim()).filter((v) => /^[0-9]+$/.test(v))),
  );
  if (marcados.length === 0) return { principal: texto(formData, "grupo_site_id"), extras: [] };

  const atual = texto(formData, "grupo_principal");
  const principal = marcados.includes(atual) ? atual : marcados[0];
  return { principal, extras: marcados.filter((g) => g !== principal) };
}

function extrairValores(formData: FormData): ValoresDoSite {
  const grupos = separarGrupos(formData);
  return {
    nome: texto(formData, "nome"),
    sigla: texto(formData, "sigla"),
    grupoSiteId: grupos.principal,
    gruposExtras: grupos.extras,
    tipoServicoId: texto(formData, "tipo_servico_id"),
    responsavelId: texto(formData, "responsavel_id"),
    siteSuperiorId: texto(formData, "site_superior_id"),
    regional: texto(formData, "regional"),
    cidade: texto(formData, "cidade"),
    uf: texto(formData, "uf").toUpperCase(),
    latitude: texto(formData, "latitude"),
    longitude: texto(formData, "longitude"),
    observacao: texto(formData, "observacao"),
    cep: texto(formData, "cep"),
    endereco: texto(formData, "endereco"),
    numero: texto(formData, "numero"),
    bairro: texto(formData, "bairro"),
    complemento: texto(formData, "complemento"),
    pais: texto(formData, "pais"),
    raioMetros: texto(formData, "raio_metros"),
    codCliente: texto(formData, "cod_cliente"),
    codPosto: texto(formData, "cod_posto"),
    filial: texto(formData, "filial"),
    infoAdicional1: texto(formData, "info_adicional_1"),
    infoAdicional2: texto(formData, "info_adicional_2"),
    emailsEventos: texto(formData, "emails_eventos"),
    emailsChecklist: texto(formData, "emails_checklist"),
    notificarEventos: formData.getAll("notificar_eventos").map((v) => String(v).trim()).filter(Boolean),
    responsavelPerdaId: texto(formData, "responsavel_perda_id"),
    responsavelPrevencaoId: texto(formData, "responsavel_prevencao_id"),
    tipoIntervencao: texto(formData, "tipo_intervencao"),
    dataInstalacao: texto(formData, "data_instalacao"),
    diasInstalacao: texto(formData, "dias_instalacao"),
    dataDesinstalacao: texto(formData, "data_desinstalacao"),
    tipoCurvaId: texto(formData, "tipo_curva_id"),
    // Checkbox nao marcado nao e enviado pelo navegador -- ausencia e "false".
    recebeVisita: formData.get("recebe_visita") !== null,
    gerarQrcodeAutomatico: formData.get("gerar_qrcode_automatico") !== null,
    gerarRegistroColetas: formData.get("gerar_registro_coletas") !== null,
    // "status" e um Select ("ativo"/"inativo"), nao um checkbox -- ver
    // grupo-de-sites/actions.ts, mesmo padrao.
    ativo: String(formData.get("status") ?? "") !== "inativo",
    statusEmBranco: formData.get("status") === "",
  };
}

type LinhaDoSite = {
  nome: string;
  sigla: string | null;
  grupo_site_id: number;
  tipo_servico_id: number | null;
  responsavel_id: string | null;
  site_superior_id: number | null;
  regional: string | null;
  cidade: string | null;
  uf: string | null;
  latitude: number | null;
  longitude: number | null;
  observacao: string | null;
  cep: string | null;
  endereco: string | null;
  numero: string | null;
  bairro: string | null;
  complemento: string | null;
  pais: string;
  raio_metros: number | null;
  cod_cliente: string | null;
  cod_posto: string | null;
  filial: string | null;
  info_adicional_1: string | null;
  info_adicional_2: string | null;
  emails_eventos: string[];
  emails_checklist: string[];
  notificar_eventos: string[];
  responsavel_perda_id: string | null;
  responsavel_prevencao_id: string | null;
  tipo_intervencao: string | null;
  data_instalacao: string | null;
  dias_instalacao: number | null;
  data_desinstalacao: string | null;
  tipo_curva_id: number | null;
  recebe_visita: boolean;
  gerar_qrcode_automatico: boolean;
  gerar_registro_coletas: boolean;
  ativo: boolean;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATA = /^\d{4}-\d{2}-\d{2}$/;

/** "aaaa-mm-dd" que existe no calendario, ou vazio. */
function lerData(valor: string, rotulo: string): { ok: true; valor: string | null } | { ok: false; erro: string } {
  if (!valor) return { ok: true, valor: null };
  const data = new Date(`${valor}T12:00:00Z`);
  if (!DATA.test(valor) || Number.isNaN(data.getTime()) || data.toISOString().slice(0, 10) !== valor) {
    return { ok: false, erro: `${rotulo} inválida.` };
  }
  return { ok: true, valor };
}

/**
 * `id` do site em edicao, para barrar o site apontar para si mesmo como
 * superior. O banco tambem barra (constraint da 0021), mas la a mensagem seria
 * o texto cru do Postgres.
 */
function validar(
  valores: ValoresDoSite,
  idEmEdicao: number | null,
): { ok: true; linha: LinhaDoSite } | { ok: false; erro: string } {
  const textoValidado = esquemaDeTexto.safeParse(valores);
  if (!textoValidado.success) {
    return { ok: false, erro: textoValidado.error.issues[0].message };
  }

  // Obrigatoria no formulario, como no antigo (18/12/2026). Fica fora do
  // `esquemaDeTexto` porque a importacao de planilha usa o mesmo esquema.
  if (valores.regional === "") {
    return { ok: false, erro: "Informe a regional." };
  }

  // Os demais obrigatorios do formulario do antigo (18/12/2026).
  const obrigatorios: [string, string][] = [
    [valores.sigla, "Informe o nome abreviado do site."],
    [valores.responsavelId, "Selecione o responsável."],
    [valores.responsavelPerdaId, "Selecione o responsável de Perda."],
    [valores.responsavelPrevencaoId, "Selecione o responsável de Prevenção."],
    [valores.uf, "Selecione a UF."],
    [valores.cidade, "Selecione a cidade."],
  ];
  for (const [valor, erro] of obrigatorios) {
    if (valor === "") return { ok: false, erro };
  }
  if (valores.statusEmBranco) return { ok: false, erro: "Selecione o status." };

  // `uf` e char(2) no banco: um valor maior seria truncado em silencio pelo
  // Postgres, e o cadastro sairia com a UF errada sem ninguem perceber.
  if (valores.uf !== "" && !/^[A-Z]{2}$/.test(valores.uf)) {
    return { ok: false, erro: "A UF deve ter exatamente 2 letras (ex: RS)." };
  }

  const grupoSiteId = Number(valores.grupoSiteId);
  if (!valores.grupoSiteId || !Number.isInteger(grupoSiteId)) {
    return { ok: false, erro: "Selecione o grupo de sites." };
  }

  // Os dois seguintes sao opcionais no banco (FK com `on delete set null`),
  // entao vazio e um valor legitimo -- mas preenchido tem que ser um id.
  let tipoServicoId: number | null = null;
  if (valores.tipoServicoId) {
    tipoServicoId = Number(valores.tipoServicoId);
    if (!Number.isInteger(tipoServicoId)) {
      return { ok: false, erro: "Tipo de serviço inválido." };
    }
  }

  let siteSuperiorId: number | null = null;
  if (valores.siteSuperiorId) {
    siteSuperiorId = Number(valores.siteSuperiorId);
    if (!Number.isInteger(siteSuperiorId)) {
      return { ok: false, erro: "Site superior inválido." };
    }
    if (idEmEdicao !== null && siteSuperiorId === idEmEdicao) {
      return { ok: false, erro: "Um site não pode ser superior de si mesmo." };
    }
  }

  const raio = lerRaio(valores.raioMetros);
  if (!raio.ok) return raio;

  const latitude = lerCoordenada(valores.latitude, 90, "A latitude");
  if (!latitude.ok) return latitude;

  const longitude = lerCoordenada(valores.longitude, 180, "A longitude");
  if (!longitude.ok) return longitude;

  // Mesmo teto do CHECK `sites_emails_eventos_validos` (0065).
  const emails = lerListaDeEmails(valores.emailsEventos, 20, "e-mails de eventos");
  if (!emails.ok) return emails;

  // Campos da 0082. Mesmos tetos dos CHECK de la.
  const emailsChecklist = lerListaDeEmails(valores.emailsChecklist, 20, "e-mails de checklist");
  if (!emailsChecklist.ok) return emailsChecklist;

  const notificar = Array.from(new Set(valores.notificarEventos));
  if (notificar.length > 50 || !notificar.every((id) => UUID.test(id))) {
    return { ok: false, erro: "Seleção de pessoas para notificar inválida." };
  }
  for (const [id, rotulo] of [
    [valores.responsavelPerdaId, "Perda"],
    [valores.responsavelPrevencaoId, "Prevenção"],
  ] as const) {
    if (id && !UUID.test(id)) return { ok: false, erro: `Responsável de ${rotulo} inválido.` };
  }
  if (valores.tipoIntervencao && !TIPOS_DE_INTERVENCAO.some((t) => t.value === valores.tipoIntervencao)) {
    return { ok: false, erro: "Tipo de intervenção inválido." };
  }
  const dataInstalacao = lerData(valores.dataInstalacao, "Data de instalação");
  if (!dataInstalacao.ok) return dataInstalacao;
  const dataDesinstalacao = lerData(valores.dataDesinstalacao, "Data de desinstalação");
  if (!dataDesinstalacao.ok) return dataDesinstalacao;
  if (valores.tipoCurvaId && !/^[1-9]\d{0,17}$/.test(valores.tipoCurvaId)) {
    return { ok: false, erro: "Tipo de curva inválido." };
  }
  let diasInstalacao: number | null = null;
  if (valores.diasInstalacao) {
    diasInstalacao = Number(valores.diasInstalacao);
    if (!Number.isInteger(diasInstalacao) || diasInstalacao < 0 || diasInstalacao > 36500) {
      return { ok: false, erro: "Dias de instalação deve ser um número inteiro entre 0 e 36500." };
    }
  }

  return {
    ok: true,
    linha: {
      nome: valores.nome,
      sigla: valores.sigla || null,
      grupo_site_id: grupoSiteId,
      tipo_servico_id: tipoServicoId,
      responsavel_id: valores.responsavelId || null,
      site_superior_id: siteSuperiorId,
      regional: valores.regional || null,
      cidade: valores.cidade || null,
      uf: valores.uf || null,
      latitude: latitude.valor,
      longitude: longitude.valor,
      observacao: valores.observacao || null,
      cep: valores.cep || null,
      endereco: valores.endereco || null,
      numero: valores.numero || null,
      bairro: valores.bairro || null,
      complemento: valores.complemento || null,
      // `pais` e `not null default 'Brasil'` no banco: campo em branco cai no
      // mesmo default, em vez de virar erro por algo que ninguem digitou.
      pais: valores.pais || "Brasil",
      raio_metros: raio.valor,
      cod_cliente: valores.codCliente || null,
      cod_posto: valores.codPosto || null,
      filial: valores.filial || null,
      info_adicional_1: valores.infoAdicional1 || null,
      info_adicional_2: valores.infoAdicional2 || null,
      emails_eventos: emails.emails,
      emails_checklist: emailsChecklist.emails,
      notificar_eventos: notificar,
      responsavel_perda_id: valores.responsavelPerdaId || null,
      responsavel_prevencao_id: valores.responsavelPrevencaoId || null,
      tipo_intervencao: valores.tipoIntervencao || null,
      data_instalacao: dataInstalacao.valor,
      dias_instalacao: diasInstalacao,
      data_desinstalacao: dataDesinstalacao.valor,
      tipo_curva_id: valores.tipoCurvaId ? Number(valores.tipoCurvaId) : null,
      recebe_visita: valores.recebeVisita,
      gerar_qrcode_automatico: valores.gerarQrcodeAutomatico,
      gerar_registro_coletas: valores.gerarRegistroColetas,
      ativo: valores.ativo,
    },
  };
}

/** `(grupo_site_id, nome)` e unique (migration 0012). */
const MENSAGENS_DE_ERRO = {
  duplicado: "Já existe um site com esse nome neste grupo.",
  semPermissao: "Você não tem permissão para cadastrar sites.",
  fkInvalida: "Grupo, tipo de serviço ou responsável não existe mais. Recarregue a página.",
  generico: "Não foi possível salvar o site. Tente novamente.",
};

export async function salvarSite(
  _estado: EstadoDoFormulario,
  formData: FormData,
): Promise<EstadoDoFormulario> {
  const valores = extrairValores(formData);

  // O id vem antes da validacao porque ela precisa dele: um site nao pode
  // apontar para si mesmo como superior.
  const idBruto = formData.get("id");
  const id = idBruto ? Number(idBruto) : null;
  if (idBruto && !Number.isInteger(id)) {
    return { erro: "Registro inválido.", valores };
  }

  const validacao = validar(valores, id);
  if (!validacao.ok) return { erro: validacao.erro, valores };

  const supabase = await createClient();

  let idDoSite: number;
  if (id === null) {
    const { data, error } = await supabase.from("sites").insert(validacao.linha).select("id").single();

    if (error || !data) return { erro: traduzirErroPostgres(error?.code, MENSAGENS_DE_ERRO), valores };
    idDoSite = data.id;

    // "Gerar QRCode Automático": o QR-Code do site novo nasce junto.
    if (valores.gerarQrcodeAutomatico) {
      const qr = await criarQrcodeAutomatico(supabase, idDoSite);
      if (!qr.ok) {
        revalidatePath(LISTAGEM);
        return {
          erro: "O site foi salvo, mas o QR-Code não foi gerado. Não salve de novo: cadastre o QR-Code na tela QR-Code.",
          valores,
        };
      }
    }
  } else {
    // `.select()` nao e enfeite -- ver `lib/escrita-rls.ts`: um UPDATE barrado
    // pelo RLS nao devolve erro, devolve zero linhas alteradas.
    const resultado = await supabase.from("sites").update(validacao.linha).eq("id", id).select("id").maybeSingle();

    const verificacao = verificarEscritaComRls(
      resultado,
      MENSAGENS_DE_ERRO,
      "Você não tem permissão para editar este site, ou ele não existe mais.",
    );
    if (!verificacao.ok) return { erro: verificacao.erro, valores };
    idDoSite = id;
  }

  const extras = await gravarGruposExtras(supabase, idDoSite, valores.gruposExtras.map(Number));
  if (!extras.ok) {
    return { erro: "O site foi salvo, mas os grupos a mais não. Abra o site e salve de novo.", valores };
  }

  revalidatePath(LISTAGEM);
  redirect(`${LISTAGEM}?salvo=1`);
}

/**
 * Deixa os grupos extras do site iguais a `grupos` (0130): apaga os que
 * sairam e inclui os que entraram. O RLS da tabela decide quem pode.
 */
async function gravarGruposExtras(
  supabase: Awaited<ReturnType<typeof createClient>>,
  siteId: number,
  grupos: number[],
): Promise<{ ok: boolean }> {
  let apagar = supabase.from("sites_grupos_extras").delete().eq("site_id", siteId);
  if (grupos.length > 0) apagar = apagar.not("grupo_site_id", "in", `(${grupos.join(",")})`);
  const { error: erroAoApagar } = await apagar;
  if (erroAoApagar) return { ok: false };

  if (grupos.length === 0) return { ok: true };
  const { error } = await supabase
    .from("sites_grupos_extras")
    .upsert(
      grupos.map((grupo) => ({ site_id: siteId, grupo_site_id: grupo })),
      { onConflict: "site_id,grupo_site_id", ignoreDuplicates: true },
    );
  return { ok: !error };
}

/** Colunas que a "Cópia completa" leva do site original (todas menos id,
 * criacao e quem criou). */
const COLUNAS_DA_COPIA = [
  "grupo_site_id", "nome", "sigla", "regional", "cidade", "uf", "observacao", "tipo_servico_id",
  "responsavel_id", "ativo", "site_superior_id", "cep", "endereco", "numero", "bairro", "complemento",
  "pais", "raio_metros", "cod_cliente", "cod_posto", "filial", "info_adicional_1", "info_adicional_2",
  "recebe_visita", "gerar_qrcode_automatico", "gerar_registro_coletas", "latitude", "longitude",
  "emails_eventos", "emails_checklist", "notificar_eventos", "responsavel_perda_id",
  "responsavel_prevencao_id", "tipo_intervencao", "data_instalacao", "dias_instalacao",
  "data_desinstalacao", "tipo_curva_id", "emails_ocorrencias", "emails_fieldlab", "celulares_sms",
].join(", ");

export type EstadoDaCopia = { erro?: string };

/**
 * "Cópia completa" do Duplicar, como no antigo (18/12/2026): cria na hora um
 * site com todos os campos do original e " cópia" no fim do Nome do Site e do
 * Nome abreviado. O RLS decide quem pode (mesma regra do cadastro).
 */
export async function duplicarSite(_estado: EstadoDaCopia, formData: FormData): Promise<EstadoDaCopia> {
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) return { erro: "Registro inválido." };

  const supabase = await createClient();
  const { data: original, error: erroLeitura } = await supabase
    .from("sites")
    .select(COLUNAS_DA_COPIA)
    .eq("id", id)
    .maybeSingle();
  if (erroLeitura || !original) return { erro: "O site não existe mais. Recarregue a página." };

  const copia = original as unknown as Database["public"]["Tables"]["sites"]["Insert"];
  const { data: nova, error } = await supabase
    .from("sites")
    .insert({
      ...copia,
      nome: `${copia.nome} cópia`,
      sigla: copia.sigla ? `${copia.sigla} cópia` : null,
    })
    .select("id")
    .single();
  if (error || !nova) return { erro: traduzirErroPostgres(error?.code, MENSAGENS_DE_ERRO) };

  // Os grupos a mais (0130) vao junto: e uma copia completa.
  const { data: extras } = await supabase.from("sites_grupos_extras").select("grupo_site_id").eq("site_id", id);
  const gravados = await gravarGruposExtras(supabase, nova.id, (extras ?? []).map((e) => e.grupo_site_id));
  if (!gravados.ok) return { erro: "A cópia foi criada, mas os grupos a mais não. Abra a cópia e salve de novo." };

  revalidatePath(LISTAGEM);
  redirect(`${LISTAGEM}?salvo=1`);
}

export type EstadoDosEmails = { erro?: string; ok?: boolean };

/**
 * Linha de e-mails da lista, como no antigo (18/12/2026): os 5 contatos do
 * site salvos de uma vez, sem abrir o formulario. Escrita pela sessao: o RLS
 * de UPDATE do site decide quem pode (0012/0032).
 */
export async function salvarEmailsDoSite(_estado: EstadoDosEmails, formData: FormData): Promise<EstadoDosEmails> {
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) return { erro: "Registro inválido." };

  // Mesmos tetos dos CHECK (0065, 0082, 0129).
  const ocorrencias = lerListaDeEmails(texto(formData, "emails_ocorrencias"), 20, "e-mails de ocorrências");
  if (!ocorrencias.ok) return { erro: ocorrencias.erro };
  const checklist = lerListaDeEmails(texto(formData, "emails_checklist"), 20, "e-mails de checklist");
  if (!checklist.ok) return { erro: checklist.erro };
  const eventos = lerListaDeEmails(texto(formData, "emails_eventos"), 20, "e-mails de eventos");
  if (!eventos.ok) return { erro: eventos.erro };
  const fieldlab = lerListaDeEmails(texto(formData, "emails_fieldlab"), 20, "e-mails do FieldLab");
  if (!fieldlab.ok) return { erro: fieldlab.erro };
  const celulares = lerCelulares(texto(formData, "celulares_sms"));
  if (!celulares.ok) return { erro: celulares.erro };

  const supabase = await createClient();
  const resultado = await supabase
    .from("sites")
    .update({
      emails_ocorrencias: ocorrencias.emails,
      emails_checklist: checklist.emails,
      emails_eventos: eventos.emails,
      emails_fieldlab: fieldlab.emails,
      celulares_sms: celulares.celulares,
    })
    .eq("id", id)
    .select("id")
    .maybeSingle();
  const verificacao = verificarEscritaComRls(resultado, MENSAGENS_DE_ERRO, "Sem permissão ou o site não existe mais.");
  if (!verificacao.ok) return { erro: verificacao.erro };

  revalidatePath(LISTAGEM);
  return { ok: true };
}
