import { Fragment } from "react";
import { colunasNumericas } from "@/lib/colunas-numericas";
import { textoDaPaginacao } from "@/lib/paginacao";
import { BotaoDePaginacao } from "./BotaoDePaginacao";
import { ChevronLeftIcon, ChevronRightIcon, ChevronsLeftIcon, ChevronsRightIcon, SearchIcon } from "./icons";

/** Coluna de botoes das telas de cadastro: no cartao, vai para o pe. */
const COLUNA_DE_ACOES = "Ações";

/**
 * Celula fixa na borda (cabecalho no topo, primeira coluna na esquerda) com
 * fundo solido: sem ele, o conteudo que rola passaria visivel por baixo. A
 * divisoria vem de sombra interna, e nao de `border`, porque com
 * `border-collapse` a borda fica na tabela e nao acompanha a celula fixa.
 */
const FUNDO_FIXO = "bg-brand-surface";
const DIVISORIA_EMBAIXO = "shadow-[inset_0_-1px_0_var(--color-slate-800)]";
const DIVISORIA_A_DIREITA = "shadow-[inset_-1px_0_0_var(--color-slate-800)]";
/** Canto do cabecalho: uma sombra so, deslocada nos dois eixos -- duas
 * classes `shadow-*` na mesma celula disputariam a mesma propriedade. */
const DIVISORIA_DO_CANTO = "shadow-[inset_-1px_-1px_0_var(--color-slate-800)]";
/** A coluna "Acoes" fica fixa na DIREITA, como a primeira na esquerda: com
 * muitas colunas a tabela rola de lado, e Editar e Excluir ficavam fora da
 * tela (19/10). Divisoria do lado que encosta no conteudo que rola. */
const DIVISORIA_A_ESQUERDA = "shadow-[inset_1px_0_0_var(--color-slate-800)]";
const DIVISORIA_DO_CANTO_DIREITO = "shadow-[inset_1px_-1px_0_var(--color-slate-800)]";

/**
 * O realce de linha (`hover:bg-white/5`) e translucido; na celula fixa, que
 * precisa ser opaca, ele entra como camada de imagem por cima do mesmo fundo
 * -- a mesma cor final das outras celulas, sem hex novo.
 */
const REALCE_DA_CELULA_FIXA =
  "group-hover:bg-[linear-gradient(rgb(255_255_255/0.05),rgb(255_255_255/0.05))]";

export function DataTable({
  columns,
  rows = [],
  loading = false,
  page = 1,
  totalPages = 0,
  totalItems = 0,
  totalAproximado = false,
  buildPageHref,
  emptyTitle = "Nenhuma coleta encontrada",
  emptyDescription = "Ajuste o período ou os filtros acima para localizar registros.",
  minWidth = "min-w-[1280px]",
  rotulo = "Resultados",
  rodape,
  cartaoCompacto,
  titulosQuebram = false,
  linhaAberta,
}: {
  columns: string[];
  /** ReactNode e nao string: a coluna "Acoes" das telas de cadastro leva
   * botao, nao texto. Celula vazia continua virando travessao. */
  rows?: React.ReactNode[][];
  loading?: boolean;
  page?: number;
  totalPages?: number;
  totalItems?: number;
  /** Marca o total com "~". Telas que contam por estimativa (count=estimated)
   * recebem um numero que pode ser aproximado, e apresenta-lo como contagem
   * exata seria afirmar mais do que se sabe. */
  totalAproximado?: boolean;
  /** Sem isto, a paginacao renderiza desabilitada (uso sem dados reais). */
  buildPageHref?: (page: number) => string;
  /** Padrao voltado a tela de coletas, a primeira a usar a tabela. */
  emptyTitle?: string;
  emptyDescription?: string;
  /** Largura minima em classe Tailwind: depende de quantas colunas a tela
   * tem. Com poucas colunas, forcar 1280px cria rolagem horizontal inutil. */
  minWidth?: string;
  /** Nome acessivel da area rolavel (ver o `tabIndex` abaixo). */
  rotulo?: string;
  /**
   * Linha fixa no pe da tabela, uma celula por coluna -- a linha "TOTAL:" de
   * Registro de Eventos. Em `<tfoot>` e nao como mais uma linha de `rows`
   * porque ela nao e um registro: nao pagina junto (o total e do filtro
   * inteiro), nao tem hover e o leitor de tela precisa saber que e resumo.
   * Some junto com a tabela quando nao ha resultado.
   */
  rodape?: React.ReactNode[];
  /**
   * Cartao baixo no celular, para telas com muitas colunas (Coletas
   * Importadas tem 11: no cartao padrao, cada coleta ocupava uma tela
   * inteira, com os rotulos vazios incluidos). Achado do dono em 23/10/2026.
   * Nao vale para o rodape: so use em tela sem linha de total.
   */
  cartaoCompacto?: CartaoCompacto;
  /** Titulo longo ("Tempo para Atendimento") quebra em duas linhas em vez de
   * alargar a coluna: para a tabela caber na tela sem rolar de lado. */
  titulosQuebram?: boolean;
  /**
   * Uma linha que abre embaixo de um registro, ocupando a largura toda (a
   * linha de e-mails do Site/Planta, como no antigo). `conteudo` recebe onde
   * vai aparecer porque a mesma linha e desenhada na tabela e no cartao.
   */
  linhaAberta?: LinhaAberta;
}) {
  const podeVoltar = page > 1;
  const podeAvancar = totalPages > 0 && page < totalPages;
  const vazio = !loading && rows.length === 0;
  const numericas = colunasNumericas(rows);
  const alinhamento = (coluna: number) => (numericas.has(coluna) ? "text-right" : "");

  return (
    <div>
      {vazio ? (
        <div className="px-4 py-16">
          <EmptyState title={emptyTitle} description={emptyDescription} />
        </div>
      ) : (
        <>
          {/* Tabela a partir de `lg`; abaixo disso, cartoes (mais embaixo).
              Com 12 colunas numa tela de tablet em pe, a tabela so existia
              rolando de lado, e a linha que se estava lendo sumia da vista.

              Focavel por teclado: a area pode rolar de lado, e sem
              `tabIndex` quem nao usa mouse nao alcanca o que esta fora da
              vista (axe `scrollable-region-focusable`). `role="region"` com
              nome para o leitor de tela anunciar o que recebeu o foco.

              Uma rolagem so, a da pagina (dono, 10/12/2026: "quase tudo tenho
              que ficar arrastando"). Antes a area tinha altura maxima e
              rolagem propria para o cabecalho ficar fixo; num notebook isso
              deixava cinco linhas a vista dentro de uma pagina que tambem
              rolava. A area so rola de lado, quando a tabela nao cabe. */}
          <div
            role="region"
            aria-label={rotulo}
            tabIndex={0}
            className={`${loading ? "" : "hidden lg:block"} overflow-x-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-green`}
          >
            {/* 1280px: em 1100px as 12 colunas ficam na largura minima do
                conteudo e os titulos encostam um no outro. A folga extra e
                distribuida entre elas; abaixo disso a area rola na horizontal.

                `tabular-nums`: algarismos de largura igual (recurso da propria
                Inter, nao outra fonte), para numero, data e hora formarem
                coluna -- sem ele, "11:11" e "08:08" tem larguras diferentes. */}
            <table className={`w-full ${minWidth} border-collapse text-left text-sm tabular-nums`}>
              <thead>
                <tr className="text-xs font-semibold uppercase tracking-wide text-brand-muted">
                  {columns.map((column, indice) => (
                    <th
                      key={column}
                      scope="col"
                      className={`sticky top-0 ${titulosQuebram ? "whitespace-normal" : "whitespace-nowrap"} border-b border-slate-800 px-4 py-3.5 ${FUNDO_FIXO} ${
                        indice === 0
                          ? `left-0 z-20 ${DIVISORIA_DO_CANTO}`
                          : column === COLUNA_DE_ACOES
                            ? `right-0 z-20 ${DIVISORIA_DO_CANTO_DIREITO}`
                            : `z-10 ${DIVISORIA_EMBAIXO}`
                      } ${alinhamento(indice)}`}
                    >
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              {/* Uma entrada suave para o corpo inteiro, e nao uma cascata por
                  linha: a cascata (30ms x 12 linhas, mais 500ms de animacao)
                  se repetia a cada troca de pagina, e quem audita um
                  relatorio pagina muito -- era quase um segundo esperando a
                  ultima linha assentar para comecar a ler. */}
              <tbody className="animate-fade-in">
                {loading ? (
                  <TableSkeleton columns={columns} />
                ) : (
                  rows.map((row, rowIndex) => (
                    <Fragment key={rowIndex}>
                    <tr className="group border-b border-slate-800/60 transition-colors duration-150 hover:bg-brand-green/5">
                      {row.map((cell, cellIndex) => (
                        <td
                          key={cellIndex}
                          className={`whitespace-nowrap px-4 py-3.5 text-white ${
                            cellIndex === 0
                              ? `sticky left-0 z-[5] ${FUNDO_FIXO} ${DIVISORIA_A_DIREITA} ${REALCE_DA_CELULA_FIXA}`
                              : columns[cellIndex] === COLUNA_DE_ACOES
                                ? `sticky right-0 z-[5] ${FUNDO_FIXO} ${DIVISORIA_A_ESQUERDA} ${REALCE_DA_CELULA_FIXA}`
                                : ""
                          } ${alinhamento(cellIndex)}`}
                        >
                          {cell}
                        </td>
                      ))}
                    </tr>
                    {linhaAberta?.indice === rowIndex && (
                      <tr className="border-b border-slate-800">
                        <td colSpan={columns.length} className="bg-brand-navy/40 px-4 py-4">
                          {linhaAberta.conteudo("tabela")}
                        </td>
                      </tr>
                    )}
                    </Fragment>
                  ))
                )}
              </tbody>
              {rodape && !loading && (
                <tfoot>
                  <tr className="border-t border-slate-800 bg-brand-navy/40 font-semibold text-white">
                    {rodape.map((cell, cellIndex) => (
                      <td
                        key={cellIndex}
                        className={`whitespace-nowrap px-4 py-3 ${
                          cellIndex === 0 ? `sticky left-0 ${FUNDO_FIXO} ${DIVISORIA_A_DIREITA}` : ""
                        } ${alinhamento(cellIndex)}`}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {loading ? null : (
            <Cartoes
              columns={columns}
              rows={rows}
              rodape={rodape}
              rotulo={rotulo}
              numericas={numericas}
              compacto={cartaoCompacto}
              linhaAberta={linhaAberta}
            />
          )}
        </>
      )}

      {/* Fora da area rolavel: antes ela rolava de lado junto com a tabela, e
          no tablet os botoes de pagina saiam da tela. */}
      <div className="flex items-center justify-end gap-1 border-t border-slate-800 px-4 py-3">
        <BotaoDePaginacao
          disabled={!podeVoltar}
          href={podeVoltar ? buildPageHref?.(1) : undefined}
          rotulo="Primeira página"
        >
          <ChevronsLeftIcon className="h-4 w-4" />
        </BotaoDePaginacao>
        <BotaoDePaginacao
          disabled={!podeVoltar}
          href={podeVoltar ? buildPageHref?.(page - 1) : undefined}
          rotulo="Página anterior"
        >
          <ChevronLeftIcon className="h-4 w-4" />
        </BotaoDePaginacao>
        <span className="px-3 text-xs text-brand-muted tabular-nums">
          {textoDaPaginacao({
            pagina: page,
            totalPaginas: totalPages,
            totalItens: totalItems,
            aproximado: totalAproximado,
          })}
        </span>
        <BotaoDePaginacao
          disabled={!podeAvancar}
          href={podeAvancar ? buildPageHref?.(page + 1) : undefined}
          rotulo="Próxima página"
        >
          <ChevronRightIcon className="h-4 w-4" />
        </BotaoDePaginacao>
        <BotaoDePaginacao
          disabled={!podeAvancar}
          href={podeAvancar ? buildPageHref?.(totalPages) : undefined}
          rotulo="Última página"
        >
          <ChevronsRightIcon className="h-4 w-4" />
        </BotaoDePaginacao>
      </div>
    </div>
  );
}

/**
 * Quais colunas ficam a vista no cartao compacto. `titulo`: a primeira vira o
 * titulo e as demais ficam ao lado dele, em letra menor. `principais`: pares
 * rotulo/valor em duas colunas, so os que tem valor. O resto, tambem so o que
 * tem valor, abre em "Mais detalhes".
 */
export type LinhaAberta = {
  indice: number;
  conteudo: (lugar: "tabela" | "cartao") => React.ReactNode;
};

export type CartaoCompacto = {
  titulo: string[];
  principais: string[];
};

const temValor = (valor: React.ReactNode) => valor !== "" && valor !== null && valor !== undefined && valor !== false;

/**
 * A mesma linha, empilhada: a primeira coluna vira titulo do cartao, as
 * outras viram pares rotulo/valor (o rotulo com o desenho do `<th>`), e a
 * coluna "Acoes" vai para o pe, onde o polegar alcanca. E a traducao que o
 * `LinhaDoCartao` do app de campo ja faz para o celular.
 */
function Cartoes({
  columns,
  rows,
  rodape,
  rotulo,
  numericas,
  compacto,
  linhaAberta,
}: {
  columns: string[];
  rows: React.ReactNode[][];
  rodape?: React.ReactNode[];
  rotulo: string;
  numericas: Set<number>;
  compacto?: CartaoCompacto;
  linhaAberta?: LinhaAberta;
}) {
  const indiceDeAcoes = columns.indexOf(COLUNA_DE_ACOES);

  if (compacto) {
    return (
      <ul aria-label={rotulo} className="animate-fade-in lg:hidden">
        {rows.map((row, rowIndex) => (
          <LinhaCompacta key={rowIndex} columns={columns} row={row} compacto={compacto} indiceDeAcoes={indiceDeAcoes} />
        ))}
      </ul>
    );
  }

  return (
    <ul aria-label={rotulo} className="animate-fade-in lg:hidden">
      {rows.map((row, rowIndex) => (
        <li key={rowIndex} className="border-b border-slate-800/60 px-4 py-4">
          <p className="text-sm font-semibold text-white">{row[0]}</p>
          <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 md:grid-cols-3">
            {columns.map((column, indice) =>
              indice === 0 || indice === indiceDeAcoes ? null : (
                <ParDoCartao key={column} rotulo={column} numerico={numericas.has(indice)}>
                  {row[indice]}
                </ParDoCartao>
              ),
            )}
          </dl>
          {indiceDeAcoes >= 0 && row[indiceDeAcoes] ? (
            <div className="mt-4 flex flex-wrap gap-2">{row[indiceDeAcoes]}</div>
          ) : null}
          {linhaAberta?.indice === rowIndex && <div className="mt-4">{linhaAberta.conteudo("cartao")}</div>}
        </li>
      ))}

      {rodape ? (
        <li className="bg-brand-navy/40 px-4 py-4">
          <p className="text-sm font-semibold text-white">{rodape[0] || "Total"}</p>
          <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 md:grid-cols-3">
            {columns.map((column, indice) =>
              indice === 0 || !rodape[indice] ? null : (
                <ParDoCartao key={column} rotulo={column} numerico>
                  {rodape[indice]}
                </ParDoCartao>
              ),
            )}
          </dl>
        </li>
      ) : null}
    </ul>
  );
}

function LinhaCompacta({
  columns,
  row,
  compacto,
  indiceDeAcoes,
}: {
  columns: string[];
  row: React.ReactNode[];
  compacto: CartaoCompacto;
  indiceDeAcoes: number;
}) {
  const valorDe = (coluna: string) => row[columns.indexOf(coluna)];
  const [primeira, ...aoLado] = compacto.titulo;
  const principais = compacto.principais.filter((coluna) => temValor(valorDe(coluna)));
  const demais = columns.filter(
    (coluna, indice) =>
      indice !== indiceDeAcoes &&
      !compacto.titulo.includes(coluna) &&
      !compacto.principais.includes(coluna) &&
      temValor(row[indice]),
  );

  return (
    <li className="border-b border-slate-800/60 px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <p className="text-sm font-semibold text-white">{valorDe(primeira)}</p>
        {aoLado.map((coluna) => (
          <p key={coluna} className="text-xs tabular-nums text-brand-muted">
            {valorDe(coluna)}
          </p>
        ))}
      </div>
      {principais.length > 0 ? (
        <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2">
          {principais.map((coluna) => (
            <ParDoCartao key={coluna} rotulo={coluna} numerico={false}>
              {valorDe(coluna)}
            </ParDoCartao>
          ))}
        </dl>
      ) : null}
      {demais.length > 0 ? (
        <details className="mt-1">
          <summary className="inline-flex min-h-8 cursor-pointer items-center text-xs font-semibold text-brand-muted underline underline-offset-2 hover:text-white">
            Mais detalhes
          </summary>
          <dl className="mt-1 grid grid-cols-1 gap-y-2 pb-1">
            {demais.map((coluna) => (
              <ParDoCartao key={coluna} rotulo={coluna} numerico={false}>
                {valorDe(coluna)}
              </ParDoCartao>
            ))}
          </dl>
        </details>
      ) : null}
      {indiceDeAcoes >= 0 && row[indiceDeAcoes] ? (
        <div className="mt-2 flex flex-wrap gap-2">{row[indiceDeAcoes]}</div>
      ) : null}
    </li>
  );
}

function ParDoCartao({
  rotulo,
  numerico,
  children,
}: {
  rotulo: string;
  numerico: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold uppercase tracking-wide text-brand-muted">{rotulo}</dt>
      <dd className={`mt-0.5 break-words text-sm text-white ${numerico ? "tabular-nums" : ""}`}>{children}</dd>
    </div>
  );
}

/** Placeholder pulsante exibido enquanto os dados carregam. */
function TableSkeleton({ columns }: { columns: string[] }) {
  return (
    <>
      {Array.from({ length: 5 }).map((_, rowIndex) => (
        <tr
          key={rowIndex}
          className="border-b border-slate-800/60 animate-fade-in"
          style={{ animationDelay: `${rowIndex * 60}ms` }}
        >
          {columns.map((column) => (
            <td key={column} className="px-4 py-3.5">
              <div className="brilho-de-carregamento h-3 animate-pulse rounded bg-white/10" />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="mx-auto flex max-w-sm flex-col items-center gap-3 text-center animate-fade-in-up">
      <div className="rounded-full bg-brand-navy p-3 text-brand-muted">
        <SearchIcon className="h-6 w-6" />
      </div>
      {/* slate-600 em vez de slate-400: garante contraste WCAG AA. */}
      <p className="text-sm font-medium text-white">{title}</p>
      <p className="text-sm text-brand-muted">{description}</p>
    </div>
  );
}
