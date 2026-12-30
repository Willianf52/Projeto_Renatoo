import { Suspense } from "react";
import { Breadcrumbs } from "@/components/dashboard/Breadcrumbs";
import { Button } from "@/components/Button";
import { TabelaEsqueleto } from "@/components/dashboard/EsqueletosDeListagem";
import { BarChartIcon } from "@/components/dashboard/icons";
import { itemDoSuporte } from "@/components/dashboard/telas-do-menu";
import { formatarGb, lerUsoDoPlano, nivelDeUso, porcentagemDaBarra, type NivelDeUso } from "@/lib/plano-e-uso";
import { createClient } from "@/lib/supabase/server";
import {
  formatarData,
  formatarPreco,
  getAdicionais,
  getPlanos,
  rotuloDaSituacao,
  type Adicionais,
  type Plano,
} from "./queries";

/** Recursos que todo plano tem: a tabela comparativa mostra em todas as colunas. */
const RECURSOS_INCLUSOS = [
  "App de campo que funciona sem internet",
  "Compressão automática das fotos",
  "PDF do checklist na hora",
] as const;

/** Pagina sem `async` -- ver `inspecoes/coletas-importadas/page.tsx` (Cache Components). */
export default function PlanoEUsoPage() {
  return (
    <div className="space-y-4">
      <div className="animate-fade-in">
        <Breadcrumbs items={[{ label: "Cadastros" }, { label: "Plano e Uso" }]} />
      </div>

      <div
        className="overflow-hidden rounded-lg bg-brand-surface shadow-sm animate-fade-in-up"
        style={{ animationDelay: "80ms" }}
      >
        <div className="border-b border-slate-800 px-4 py-3">
          <h1 className="flex items-center gap-2 text-sm font-semibold text-white">
            <BarChartIcon className="h-4 w-4" />
            Plano e Uso
          </h1>
          <p className="mt-1 text-xs text-brand-muted">
            O plano contratado e quanto dele já foi usado. Vistorias e arquivos do campo nunca são recusados: passando
            do limite, o sistema só avisa.
          </p>
        </div>

        <Suspense fallback={<TabelaEsqueleto colunas={3} minWidth="min-w-full" />}>
          <Conteudo />
        </Suspense>
      </div>
    </div>
  );
}

async function Conteudo() {
  const [uso, planos, adicionais] = await Promise.all([
    lerUsoDoPlano(await createClient()),
    getPlanos(),
    getAdicionais(),
  ]);

  return (
    <div className="space-y-6 p-4">
      {uso ? (
        <>
          <section className="rounded-md border border-slate-800 px-4 py-3">
            <p className="text-xs uppercase tracking-wide text-brand-muted">Plano atual</p>
            <p className="mt-1 text-2xl font-semibold text-white">{uso.planoNome}</p>
            <dl className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
              <Dado rotulo="Situação" valor={rotuloDaSituacao(uso.situacao)} />
              <Dado rotulo="Renovação" valor={uso.ilimitado ? "Sem vencimento" : formatarData(uso.renovaEm)} />
              <Dado
                rotulo="Adicionais"
                valor={[
                  uso.usuariosExtras > 0 ? `${uso.usuariosExtras} ${uso.usuariosExtras === 1 ? "usuário" : "usuários"}` : "",
                  uso.armazenamentoExtraGb > 0 ? `${uso.armazenamentoExtraGb} GB` : "",
                ]
                  .filter(Boolean)
                  .join(", ")}
              />
            </dl>
          </section>

          {uso.ilimitado ? (
            <section className="space-y-3">
              <p className="text-sm text-brand-muted">
                Instalação do dono do serviço: sem limite de contas, vistorias ou armazenamento. Os números abaixo
                são só para acompanhar.
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Numero rotulo="Inspetores ativos" valor={uso.usuariosAtivos.toLocaleString("pt-BR")} />
                <Numero rotulo="Vistorias no mês" valor={uso.vistoriasNoMes.toLocaleString("pt-BR")} />
                <Numero rotulo="Armazenamento" valor={formatarGb(uso.armazenamentoBytes)} />
              </div>
            </section>
          ) : (
          <section className="space-y-4">
            <Barra
              rotulo="Inspetores ativos"
              detalhe="Contas ativas que usam o app de campo (todas menos Cliente)."
              usado={uso.usuariosAtivos}
              limite={uso.limiteDeUsuarios}
              texto={`${uso.usuariosAtivos} / ${uso.limiteDeUsuarios}`}
            />
            <Barra
              rotulo="Vistorias no mês"
              detalhe="Checklists recebidos neste mês."
              usado={uso.vistoriasNoMes}
              limite={uso.limiteDeVistorias}
              texto={`${uso.vistoriasNoMes.toLocaleString("pt-BR")} / ${uso.limiteDeVistorias.toLocaleString("pt-BR")}`}
            />
            <Barra
              rotulo="Armazenamento"
              detalhe="Fotos, assinaturas e PDFs guardados."
              usado={uso.armazenamentoBytes}
              limite={uso.limiteDeArmazenamentoBytes}
              texto={`${formatarGb(uso.armazenamentoBytes)} / ${formatarGb(uso.limiteDeArmazenamentoBytes)}`}
            />
          </section>
          )}
        </>
      ) : (
        <p role="alert" className="rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          Não foi possível ler o plano e o uso agora. Tente de novo em alguns minutos.
        </p>
      )}

      {planos.length > 0 && <Comparativo planos={planos} atual={uso?.planoId ?? null} adicionais={adicionais} />}

      {!uso?.ilimitado && <Upgrade />}
    </div>
  );
}

function Numero({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="rounded-md border border-slate-800 px-4 py-3">
      <p className="text-xs uppercase tracking-wide text-brand-muted">{rotulo}</p>
      <p className="mt-1 text-2xl font-semibold text-white">{valor}</p>
    </div>
  );
}

function Dado({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div>
      <dt className="inline text-brand-muted">{rotulo}: </dt>
      <dd className="inline text-white">{valor}</dd>
    </div>
  );
}

const COR_DA_BARRA: Record<NivelDeUso, string> = {
  normal: "bg-emerald-500",
  alerta: "bg-amber-500",
  limite: "bg-red-500",
};

const AVISO_DO_NIVEL: Record<NivelDeUso, string> = {
  normal: "",
  alerta: "Passou de 80% do plano.",
  limite: "Limite do plano atingido.",
};

function Barra(props: { rotulo: string; detalhe: string; usado: number; limite: number; texto: string }) {
  const nivel = nivelDeUso(props.usado, props.limite);
  const porcentagem = porcentagemDaBarra(props.usado, props.limite);
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-semibold text-white">{props.rotulo}</p>
        <p className="text-sm tabular-nums text-white">{props.texto}</p>
      </div>
      <div
        className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-800"
        role="progressbar"
        aria-label={props.rotulo}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={porcentagem}
        aria-valuetext={props.texto}
      >
        <div className={`h-full rounded-full ${COR_DA_BARRA[nivel]}`} style={{ width: `${porcentagem}%` }} />
      </div>
      <p className="mt-1 text-xs text-brand-muted">
        {props.detalhe}
        {nivel !== "normal" && (
          <span className={nivel === "limite" ? " font-semibold text-red-400" : " font-semibold text-amber-400"}>
            {" "}
            {AVISO_DO_NIVEL[nivel]}
          </span>
        )}
      </p>
    </div>
  );
}

function Comparativo({ planos, atual, adicionais }: { planos: Plano[]; atual: string | null; adicionais: Adicionais | null }) {
  const linhas: { rotulo: string; valor: (p: Plano) => string }[] = [
    { rotulo: "Preço por mês", valor: (p) => formatarPreco(p.precoCentavos) },
    { rotulo: "Inspetores", valor: (p) => `até ${p.inspetores}` },
    { rotulo: "Vistorias por mês", valor: (p) => `até ${p.vistoriasPorMes.toLocaleString("pt-BR")}` },
    { rotulo: "Armazenamento", valor: (p) => `${p.armazenamentoGb} GB` },
    { rotulo: "Retenção dos dados", valor: (p) => `${p.retencaoMeses} meses` },
    ...RECURSOS_INCLUSOS.map((recurso) => ({ rotulo: recurso, valor: () => "Incluso" })),
  ];

  const usuarioExtra = adicionais ? formatarPreco(adicionais.precoUsuarioExtraCentavos) : "";
  const pacote = adicionais ? formatarPreco(adicionais.precoPacoteCentavos) : "";

  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold text-white">Compare os planos</h2>
      <div className="overflow-x-auto rounded-md border border-slate-800">
        <table className="w-full min-w-[32rem] text-sm">
          <thead>
            <tr className="border-b border-slate-800 text-left">
              <th scope="col" className="px-3 py-2 font-semibold text-brand-muted">
                Recurso
              </th>
              {planos.map((p) => (
                <th
                  key={p.id}
                  scope="col"
                  className={`px-3 py-2 font-semibold ${p.id === atual ? "bg-brand-green/10 text-white" : "text-white"}`}
                >
                  {p.nome}
                  {p.id === atual && <span className="ml-1 text-xs font-normal text-brand-muted">(atual)</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {linhas.map((linha) => (
              <tr key={linha.rotulo} className="border-b border-slate-800 last:border-0">
                <th scope="row" className="px-3 py-2 text-left font-normal text-brand-muted">
                  {linha.rotulo}
                </th>
                {planos.map((p) => (
                  <td key={p.id} className={`px-3 py-2 text-white ${p.id === atual ? "bg-brand-green/10" : ""}`}>
                    {linha.valor(p)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {(usuarioExtra || pacote) && adicionais && (
        <p className="mt-2 text-xs text-brand-muted">
          Adicionais:
          {usuarioExtra && ` usuário extra por ${usuarioExtra}/mês.`}
          {pacote && ` Pacote de ${adicionais.pacoteGb} GB de armazenamento por ${pacote}/mês.`}
        </p>
      )}
    </section>
  );
}

function Upgrade() {
  const suporte = itemDoSuporte(process.env.NEXT_PUBLIC_URL_SUPORTE);
  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-800 px-4 py-3">
      <p className="text-sm text-white">Precisa de mais inspetores, vistorias ou espaço?</p>
      {suporte?.href ? (
        <Button href={suporte.href} target="_blank" rel="noopener noreferrer">
          Solicitar Upgrade / Falar com Suporte
        </Button>
      ) : (
        <p className="text-sm text-brand-muted">Fale com o suporte do sistema para pedir o upgrade.</p>
      )}
    </section>
  );
}
