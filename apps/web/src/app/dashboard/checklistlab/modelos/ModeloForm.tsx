"use client";

import { useActionState, type ReactNode } from "react";
import { Button } from "@/components/Button";
import { ChevronDownIcon } from "@/components/dashboard/icons";
import { SelecaoMultipla, type OpcaoDeSelecao } from "@/components/dashboard/SelecaoMultipla";
import { getInputClasses } from "@/components/FormField";
import { salvarModelo, type EstadoDoFormulario, type ValoresDoModelo } from "./actions";
import {
  ASSINATURAS,
  ENVIOS_DE_EMAIL,
  IMAGENS_NO_PDF,
  LAYOUTS_DO_PDF,
  MODULOS,
  ORDENACOES,
  RESPOSTAS_NO_PDF,
  TIPOS_DE_CALCULO,
  TIPOS_DE_PREENCHIMENTO,
  VISUALIZACOES_NO_APP,
  type OpcaoFixa,
} from "./opcoes";

const LISTAGEM = "/dashboard/checklistlab/modelos";

const rotuloClasses = "mb-1.5 block text-xs font-medium uppercase tracking-wide text-brand-muted";
const ajudaClasses = "mt-1.5 text-xs text-brand-muted";

/** Campos guardados que so passam a valer nas proximas entregas (etapas 3 a 5: visualizacao no app, calculo e PDF). */
const AINDA_SEM_EFEITO = "Fica salvo; passa a valer numa próxima atualização do sistema.";

function Obrigatorio() {
  return <span className="text-red-400"> *</span>;
}

function Seletor({
  id,
  rotulo,
  opcoes,
  valor,
  obrigatorio = false,
  ajuda,
}: {
  id: string;
  rotulo: string;
  opcoes: OpcaoFixa[];
  valor: string;
  obrigatorio?: boolean;
  ajuda?: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className={rotuloClasses}>
        {rotulo}
        {obrigatorio && <Obrigatorio />}
      </label>
      <div className="relative">
        <select
          id={id}
          name={id}
          required={obrigatorio}
          defaultValue={valor}
          className={`peer ${getInputClasses(false)} appearance-none pr-9`}
        >
          {opcoes.map((opcao) => (
            <option key={opcao.value} value={opcao.value}>
              {opcao.label}
            </option>
          ))}
        </select>
        <ChevronDownIcon className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-muted transition-transform duration-200 peer-focus:rotate-180" />
      </div>
      {ajuda && <p className={ajudaClasses}>{ajuda}</p>}
    </div>
  );
}

/**
 * "Adicionar Checklist" / "Editar Checklist", com os campos, os nomes e a ordem
 * do formulario do sistema antigo (dono, 09/12/2026: "exatamente igual").
 * Status nao fica aqui: e a chave da listagem, como la. O unico campo a mais e
 * "Foto obrigatoria", que so existe no portal novo.
 */
export function ModeloForm({
  id,
  padrao = false,
  valoresIniciais,
  grupos,
  usuarios,
  gruposDeUsuarios,
}: {
  /** Ausente na criacao; presente na edicao. */
  id?: number;
  /** O modelo padrao nao se liga a grupo nem pode ser desligado. */
  padrao?: boolean;
  valoresIniciais: ValoresDoModelo;
  grupos: OpcaoDeSelecao[];
  usuarios: OpcaoDeSelecao[];
  gruposDeUsuarios: OpcaoDeSelecao[];
}) {
  const [estado, formAction, enviando] = useActionState<EstadoDoFormulario, FormData>(salvarModelo, {});

  // Depois de uma recusa, o formulario volta com o que a pessoa tinha
  // digitado, e nao com o valor original do banco.
  const valores = estado.valores ?? valoresIniciais;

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

      <div>
        <label htmlFor="nome" className={rotuloClasses}>
          Nome
          <Obrigatorio />
        </label>
        <input
          id="nome"
          name="nome"
          type="text"
          required
          maxLength={200}
          placeholder="Ex.: Condomínios - Portaria"
          defaultValue={valores.nome}
          aria-invalid={Boolean(estado.erro)}
          className={getInputClasses(Boolean(estado.erro))}
        />
      </div>

      <div>
        <label htmlFor="descricao" className={rotuloClasses}>
          Descrição
        </label>
        <textarea
          id="descricao"
          name="descricao"
          rows={3}
          maxLength={500}
          defaultValue={valores.descricao}
          className={getInputClasses(false)}
        />
      </div>

      <fieldset>
        <legend className={rotuloClasses}>
          Ordenações
          <Obrigatorio />
        </legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Seletor
            id="ordenacao_perguntas"
            rotulo="Perguntas"
            opcoes={ORDENACOES}
            valor={valores.ordemAleatoria ? "1" : "2"}
            obrigatorio
            ajuda="Randômica: o app embaralha as perguntas dentro de cada grupo. A condicional continua logo depois da base."
          />
          <Seletor
            id="ordenacao_respostas"
            rotulo="Respostas"
            opcoes={ORDENACOES}
            valor={valores.ordemRespostasAleatoria ? "1" : "2"}
            obrigatorio
            ajuda="Randômica: o app embaralha as opções de resposta de cada pergunta."
          />
        </div>
      </fieldset>

      <div>
        <span className={rotuloClasses}>Usuários</span>
        <SelecaoMultipla
          name="usuarios"
          opcoes={usuarios}
          iniciais={valores.usuarios}
          rotuloDoItem="usuário"
          textoSemOpcoes="Nenhum usuário cadastrado ainda."
        />
      </div>

      <div>
        <span className={rotuloClasses}>Grupo de Usuários</span>
        <SelecaoMultipla
          name="grupos_de_usuarios"
          opcoes={gruposDeUsuarios}
          iniciais={valores.gruposDeUsuarios}
          rotuloDoItem="grupo de usuários"
          textoSemOpcoes="Nenhum grupo de usuários cadastrado ainda."
        />
        <p className={ajudaClasses}>
          Quem responde este checklist no app: os usuários marcados e os membros dos grupos marcados. Vazio nos
          dois: todos respondem.
        </p>
      </div>

      {padrao ? (
        <p className="rounded-md border border-slate-800 bg-brand-navy px-4 py-3 text-sm text-brand-muted">
          Este é o modelo padrão: vale para todo grupo de sites que não tem modelo próprio. Por isso
          ele não é ligado a grupos e não pode ser desativado.
        </p>
      ) : (
        <div>
          <span className={rotuloClasses}>Grupo de Sites</span>
          <SelecaoMultipla
            name="grupos"
            opcoes={grupos}
            iniciais={valores.grupos}
            rotuloDoItem="grupo"
            textoSemOpcoes="Nenhum grupo de sites cadastrado ainda."
          />
          <p className={ajudaClasses}>
            Os sites destes grupos respondem este checklist. Se um grupo tiver mais de um checklist, o inspetor
            escolhe no celular. Grupo sem checklist nenhum usa o padrão.
          </p>
        </div>
      )}

      <div>
        <label htmlFor="emails" className={rotuloClasses}>
          Email
        </label>
        <textarea
          id="emails"
          name="emails"
          rows={2}
          defaultValue={valores.emails}
          placeholder="contato@cliente.com.br"
          className={`${getInputClasses(false)} resize-y`}
        />
        <p className={ajudaClasses}>
          Recebem o checklist finalizado, com o PDF, conforme o Envio Email. Separe por vírgula; até 50.
        </p>
      </div>

      <Seletor
        id="envio_email"
        rotulo="Envio Email"
        opcoes={ENVIOS_DE_EMAIL}
        valor={valores.envioEmail}
        ajuda="De onde saem os e-mails do checklist finalizado: os do site (Cadastros > Site / Planta), os deste checklist, os dois, ou nenhum."
      />

      <Seletor
        id="quantidade_de_assinaturas"
        rotulo="Assinaturas"
        opcoes={ASSINATURAS}
        valor={String(valores.quantidadeDeAssinaturas)}
        ajuda="Quantas assinaturas, cada uma com o nome de quem assinou, o app exige para finalizar o checklist."
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="flex items-start gap-2 text-sm text-white">
          <input type="checkbox" name="exige_aprovacao" defaultChecked={valores.exigeAprovacao} className="mt-1" />
          <span>
            Requer aprovação
            <span className="block text-xs text-brand-muted">
              O checklist enviado fica &quot;Aguardando Autorização&quot; até a gestão aprovar ou reprovar no Histórico.
            </span>
          </span>
        </label>

        <label className="flex items-start gap-2 text-sm text-white">
          <input
            type="checkbox"
            name="exibir_assinatura_no_pdf"
            defaultChecked={valores.exibirAssinaturaNoPdf}
            className="mt-1"
          />
          <span>
            Exibir campo assinatura no PDF
            <span className="block text-xs text-brand-muted">{AINDA_SEM_EFEITO}</span>
          </span>
        </label>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Seletor id="modulo" rotulo="Módulo" opcoes={MODULOS} valor={valores.modulo} />

        <div>
          <label htmlFor="min_caracteres_observacao" className={rotuloClasses}>
            Qtd. mínima de caracteres no campo Observação
          </label>
          <input
            id="min_caracteres_observacao"
            name="min_caracteres_observacao"
            type="number"
            min={0}
            max={500}
            defaultValue={valores.minCaracteresObservacao}
            className={getInputClasses(false)}
          />
          <p className={ajudaClasses}>
            Na observação do Não conforme. Vazio: vale o de Cadastros &gt; Cliente.
          </p>
        </div>
      </div>

      <Seletor
        id="tipo_preenchimento"
        rotulo="Tipo Preenchimento"
        opcoes={TIPOS_DE_PREENCHIMENTO}
        valor={valores.tipoPreenchimento}
        ajuda="Agenda: o checklist não aparece para preencher avulso no app."
      />

      <Seletor
        id="tipo_calculo"
        rotulo="Tipo de cálculo do valor do checklist"
        opcoes={TIPOS_DE_CALCULO}
        valor={valores.tipoCalculo}
        obrigatorio
        ajuda={AINDA_SEM_EFEITO}
      />

      <Seletor
        id="visualizacao_app"
        rotulo="Visualização Formulário - APP"
        opcoes={VISUALIZACOES_NO_APP}
        valor={valores.visualizacaoApp}
        ajuda={AINDA_SEM_EFEITO}
      />

      <fieldset>
        <legend className={rotuloClasses}>Layout PDF</legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Seletor id="layout_pdf" rotulo="PDF do Email" opcoes={LAYOUTS_DO_PDF} valor={valores.layoutPdf} />
          <Seletor
            id="layout_pdf_respostas"
            rotulo="Respostas"
            opcoes={RESPOSTAS_NO_PDF}
            valor={valores.layoutPdfRespostas}
          />
          <Seletor id="layout_pdf_imagens" rotulo="Imagens" opcoes={IMAGENS_NO_PDF} valor={valores.layoutPdfImagens} />
        </div>
        <p className={ajudaClasses}>{AINDA_SEM_EFEITO}</p>
      </fieldset>

      {/* So no portal novo: "Foto obrigatoria" (0091), como o checklist dos carros. */}
      <label className="flex items-start gap-2 text-sm text-white">
        <input type="checkbox" name="foto_obrigatoria" defaultChecked={valores.fotoObrigatoria} className="mt-1" />
        <span>
          Foto obrigatória em todas as perguntas
          <span className="block text-xs text-brand-muted">
            O app só deixa finalizar o checklist depois que cada pergunta tiver ao menos uma foto. Desmarcado, a foto
            é opcional.
          </span>
        </span>
      </label>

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
