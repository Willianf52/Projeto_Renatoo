"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/Button";
import { ChevronDownIcon } from "@/components/dashboard/icons";
import { getInputClasses } from "@/components/FormField";
import { PasswordRulesList } from "@/components/PasswordRules";
import { salvarUsuario, type EstadoDoFormulario, type ValoresDoUsuario } from "./actions";
// De `constantes.ts`, e nao de `queries.ts`: este e um Client Component, e
// `queries.ts` importa `lib/supabase/server.ts` -- que puxa `next/headers`.
import { NIVEIS_ACESSO, TIPOS_USUARIO, type FilterOption } from "./constantes";

const LISTAGEM = "/dashboard/cadastros/usuarios";

const rotuloClasses = "mb-1.5 block text-xs font-medium uppercase tracking-wide text-brand-muted";

function Campo({
  id,
  rotulo,
  children,
  ajuda,
  className = "",
}: {
  id: string;
  rotulo: string;
  children: React.ReactNode;
  ajuda?: string;
  className?: string;
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className={rotuloClasses}>
        {rotulo}
      </label>
      {children}
      {ajuda && (
        <p id={`${id}-ajuda`} className="mt-1.5 text-xs text-brand-muted">
          {ajuda}
        </p>
      )}
    </div>
  );
}

const CAMPOS_PESSOAIS = [
  { name: "cpf", chave: "cpf", rotulo: "CPF", exemplo: "000.000.000-00", numerico: true },
  { name: "re", chave: "re", rotulo: "R.E.", exemplo: "", numerico: false },
  { name: "telefone", chave: "telefone", rotulo: "Telefone", exemplo: "(11) 0000-0000", numerico: true },
  { name: "celular", chave: "celular", rotulo: "Celular", exemplo: "(11) 90000-0000", numerico: true },
] as const;

const CAIXAS_DO_SUPERIOR = [
  {
    name: "email_superior_ocorrencia",
    chave: "emailSuperiorOcorrencia",
    rotulo: "Ocorrência",
    ajuda: "Fica gravado, mas ainda não envia e-mail. Para avisar o superior das ocorrências, marque Evento.",
  },
  {
    name: "email_superior_checklist",
    chave: "emailSuperiorChecklist",
    rotulo: "Checklist / ChecklistLab",
    ajuda: "Quando o usuário envia um checklist.",
  },
  {
    name: "email_superior_evento",
    chave: "emailSuperiorEvento",
    rotulo: "Evento",
    ajuda: "Quando um checklist do usuário abre uma ocorrência no Painel de Eventos.",
  },
] as const;

export function UsuarioForm({
  id,
  valoresIniciais,
  superiores,
  gruposSites,
  listas = { setores: [], alertas: [] },
}: {
  /** Ausente na criacao; presente na edicao. */
  id?: string;
  valoresIniciais: ValoresDoUsuario;
  superiores: FilterOption[];
  gruposSites: FilterOption[];
  /** Setor e Tipo de Alerta de Panico (0086). */
  listas?: { setores: FilterOption[]; alertas: FilterOption[] };
}) {
  const [estado, formAction, enviando] = useActionState<EstadoDoFormulario, FormData>(
    salvarUsuario,
    {},
  );

  const criando = id === undefined;

  // A lista de requisitos reage enquanto se digita, como na tela de trocar
  // senha. Sem o estado ela ficaria estatica e neutra -- uma legenda, nao um
  // retorno.
  const [senha, setSenha] = useState("");

  // O escopo por grupo de sites so tem efeito no nivel CLIENTE (migration
  // 0014), entao a secao acompanha o select em vez de ficar sempre visivel
  // pedindo uma escolha que seria descartada.
  const [cargo, setCargo] = useState(valoresIniciais.cargo);
  const ehCliente = cargo === "CLIENTE";

  // Depois de uma recusa, o formulario volta com o que a pessoa tinha digitado.
  // A senha e a excecao: a action a devolve sempre vazia, para nao trafegar de
  // volta e ficar no HTML renderizado.
  const valores = estado.valores ?? valoresIniciais;

  return (
    <form action={formAction} className="space-y-4 p-4">
      {!criando && <input type="hidden" name="id" value={id} />}

      {estado.erro && (
        <p
          role="alert"
          className="rounded-md border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300"
        >
          {estado.erro}
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Campo id="nome_completo" rotulo="Nome completo" className="sm:col-span-2">
          <input
            id="nome_completo"
            name="nome_completo"
            type="text"
            required
            defaultValue={valores.nomeCompleto}
            className={getInputClasses(Boolean(estado.erro))}
          />
        </Campo>

        <Campo
          id="email"
          rotulo="E-mail"
          ajuda={criando ? undefined : "O e-mail de acesso não é alterado por aqui."}
        >
          <input
            id="email"
            name="email"
            type="email"
            required={criando}
            // Na edicao o campo e so leitura: trocar o e-mail de login e uma
            // operacao de autenticacao (confirmacao no endereco novo), nao de
            // cadastro -- e a action ignora o campo quando ha id.
            readOnly={!criando}
            defaultValue={valores.email}
            className={`${getInputClasses(false)} ${criando ? "" : "cursor-not-allowed opacity-60"}`}
          />
        </Campo>

        <Campo id="login" rotulo="Login">
          <input
            id="login"
            name="login"
            type="text"
            defaultValue={valores.login}
            className={getInputClasses(false)}
          />
        </Campo>

        <Campo id="cargo" rotulo="Nível de acesso">
          <div className="relative">
            <select
              id="cargo"
              name="cargo"
              required
              value={cargo}
              onChange={(evento) => setCargo(evento.target.value)}
              className={`peer ${getInputClasses(false)} appearance-none pr-9`}
            >
              {NIVEIS_ACESSO.map((nivel) => (
                <option key={nivel.value} value={nivel.value}>
                  {nivel.label}
                </option>
              ))}
            </select>
            <ChevronDownIcon className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-muted transition-transform duration-200 peer-focus:rotate-180" />
          </div>
        </Campo>

        <Campo id="funcao" rotulo="Função" ajuda="Cargo descritivo. Ex: Ronda, Líder de limpeza.">
          <input
            id="funcao"
            name="funcao"
            type="text"
            defaultValue={valores.funcao}
            className={getInputClasses(false)}
          />
        </Campo>

        <Campo id="pais" rotulo="País">
          <input
            id="pais"
            name="pais"
            type="text"
            defaultValue={valores.pais}
            className={getInputClasses(false)}
          />
        </Campo>

        {/* "Lingua" do sistema de referencia (0082). */}
        <Campo id="lingua" rotulo="Língua">
          <select id="lingua" name="lingua" defaultValue={valores.lingua} className={getInputClasses(false)}>
            <option value="PT">Português</option>
            <option value="ES">Espanhol</option>
          </select>
        </Campo>

        {/* Setor e Tipo de Alerta de Pânico do sistema de referencia (0086). */}
        <Campo id="setor_id" rotulo="Setor">
          <select id="setor_id" name="setor_id" defaultValue={valores.setorId} className={getInputClasses(false)}>
            <option value="">Nenhum</option>
            {listas.setores.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </Campo>

        <Campo id="alerta_panico_id" rotulo="Tipo de Alerta de Pânico">
          <select
            id="alerta_panico_id"
            name="alerta_panico_id"
            defaultValue={valores.alertaPanicoId}
            className={getInputClasses(false)}
          >
            <option value="">Nenhum</option>
            {listas.alertas.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label}
              </option>
            ))}
          </select>
        </Campo>

        {/* Migration 0019. Não é o nível de acesso: diz o que a conta é, não
            quanto ela enxerga -- uma conta de integração pode precisar do
            alcance de um gestor sem ser uma pessoa da operação. */}
        <Campo
          id="tipo"
          rotulo="Tipo de usuário"
          ajuda="Contas de pessoa são Padrão. As demais marcam integrações."
          className="sm:col-span-2"
        >
          <div className="relative">
            <select
              id="tipo"
              name="tipo"
              required
              defaultValue={valores.tipo}
              className={`peer ${getInputClasses(false)} appearance-none pr-9`}
            >
              {TIPOS_USUARIO.map((tipo) => (
                <option key={tipo.value} value={tipo.value}>
                  {tipo.label}
                </option>
              ))}
            </select>
            <ChevronDownIcon className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-muted transition-transform duration-200 peer-focus:rotate-180" />
          </div>
        </Campo>

        <Campo id="superior_id" rotulo="Superior" className="sm:col-span-2">
          <div className="relative">
            <select
              id="superior_id"
              name="superior_id"
              defaultValue={valores.superiorId}
              className={`peer ${getInputClasses(false)} appearance-none pr-9`}
            >
              <option value="">Nenhum</option>
              {superiores.map((superior) => (
                <option key={superior.value} value={superior.value}>
                  {superior.label}
                </option>
              ))}
            </select>
            <ChevronDownIcon className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-muted transition-transform duration-200 peer-focus:rotate-180" />
          </div>
        </Campo>

        <Campo
          id="senha"
          rotulo={criando ? "Senha" : "Nova senha"}
          ajuda={criando ? undefined : "Deixe em branco para manter a senha atual."}
          className="sm:col-span-2"
        >
          <input
            id="senha"
            name="senha"
            type="password"
            required={criando}
            autoComplete="new-password"
            value={senha}
            onChange={(evento) => setSenha(evento.target.value)}
            className={getInputClasses(false)}
          />
          {/* Some quando o campo esta vazio numa edicao: ali "sem senha" e uma
              escolha valida (manter a atual), nao uma pendencia a cumprir. */}
          {(criando || senha !== "") && <PasswordRulesList password={senha} />}
        </Campo>
      </div>

      {/* Migration 0068. Fora de `profiles` no banco: so a service_role le,
          atras da mesma checagem que abre este formulario. */}
      <fieldset className="rounded-md border border-slate-800 p-4">
        <legend className={`${rotuloClasses} mb-0 px-2`}>Dados pessoais</legend>
        <p className="mb-3 text-xs text-brand-muted">Visíveis só para quem administra usuários.</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {CAMPOS_PESSOAIS.map((campo) => (
            <Campo key={campo.name} id={campo.name} rotulo={campo.rotulo}>
              <input
                id={campo.name}
                name={campo.name}
                type="text"
                inputMode={campo.numerico ? "numeric" : undefined}
                placeholder={campo.exemplo}
                defaultValue={valores[campo.chave]}
                className={getInputClasses(false)}
              />
            </Campo>
          ))}
        </div>
      </fieldset>

      {/* "Enviar E-mail para o Superior?" do sistema de referencia (0068):
          quando ESTE usuario gera o que estiver marcado, o superior recebe. */}
      <fieldset className="rounded-md border border-slate-800 p-4">
        <legend className={`${rotuloClasses} mb-0 px-2`}>Enviar e-mail para o superior?</legend>
        <p className="mb-3 text-xs text-brand-muted">
          Quando este usuário gerar o que estiver marcado, o superior dele recebe um e-mail.
        </p>
        <div className="space-y-2">
          {CAIXAS_DO_SUPERIOR.map((caixa) => (
            <label key={caixa.name} htmlFor={caixa.name} className="flex items-start gap-2 text-sm text-white">
              <input
                id={caixa.name}
                name={caixa.name}
                type="checkbox"
                defaultChecked={valores[caixa.chave]}
                className="mt-0.5 h-4 w-4 rounded border-slate-700 bg-brand-navy accent-brand-green"
              />
              <span>
                {caixa.rotulo}
                <span className="block text-xs text-brand-muted">{caixa.ajuda}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {/* Escopo do cliente (migration 0014). Sem vínculo nenhum um CLIENTE não
          enxerga operação alguma -- que é o padrão seguro, mas parece conta
          quebrada se ninguém avisar. Daí o aviso quando a lista está vazia. */}
      {ehCliente && (
        <fieldset className="rounded-md border border-slate-800 p-4">
          <legend className={`${rotuloClasses} mb-0 px-2`}>Grupos de sites visíveis</legend>

          {gruposSites.length === 0 ? (
            <p className="text-sm text-brand-muted">
              Nenhum grupo de sites cadastrado ainda. Cadastre um em Cadastros → Grupo de Sites.
            </p>
          ) : (
            <>
              <p className="mb-3 text-xs text-brand-muted">
                Um cliente só enxerga as coletas, os sites e os checkpoints dos grupos marcados
                aqui. Sem nenhum marcado, não vê nada.
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {gruposSites.map((grupo) => (
                  <label
                    key={grupo.value}
                    htmlFor={`grupo-${grupo.value}`}
                    className="flex items-center gap-2 text-sm text-white"
                  >
                    <input
                      id={`grupo-${grupo.value}`}
                      type="checkbox"
                      name="grupos_do_cliente"
                      value={grupo.value}
                      defaultChecked={valores.gruposDoCliente.includes(grupo.value)}
                      className="h-4 w-4 rounded border-slate-700 bg-brand-navy accent-brand-green"
                    />
                    {grupo.label}
                  </label>
                ))}
              </div>
            </>
          )}
        </fieldset>
      )}

      <div className="flex items-center gap-2">
        <input
          id="ativo"
          name="ativo"
          type="checkbox"
          defaultChecked={valores.ativo}
          className="h-4 w-4 rounded border-slate-700 bg-brand-navy accent-brand-green"
        />
        <label htmlFor="ativo" className="text-sm text-white">
          Ativo
        </label>
      </div>

      {/* Conta nova nasce inativa por decisao de banco (migration 0008). Este
          formulario e justamente o ato deliberado de ativacao que aquela
          migration exige, e o aviso explica por que o checkbox importa. */}
      <p className="text-xs text-brand-muted">
        Um usuário inativo não consegue acessar o sistema, mesmo com a senha correta.
      </p>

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
