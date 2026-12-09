import { alternarStatusDoModelo } from "./actions";

/**
 * A coluna Status da listagem: uma chave liga/desliga, como no antigo. E um
 * formulario simples (funciona sem JavaScript): cada clique grava o contrario
 * do estado atual. Sem permissao, ou no modelo padrao, so mostra o estado.
 */
export function ChaveDeStatus({
  id,
  nome,
  ativo,
  podeAlterar,
}: {
  id: number;
  nome: string;
  ativo: boolean;
  podeAlterar: boolean;
}) {
  const trilho = ativo ? "bg-brand-green" : "bg-slate-600";
  const bolinha = ativo ? "translate-x-4" : "translate-x-0";
  const desenho = (
    <span className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${trilho}`}>
      <span className={`h-4 w-4 rounded-full bg-white shadow transition-transform ${bolinha}`} />
    </span>
  );
  const texto = ativo ? "Ativo" : "Inativo";

  if (!podeAlterar) {
    return (
      <span className="inline-flex items-center gap-2 opacity-70" title={texto}>
        {desenho}
        <span className="text-xs">{texto}</span>
      </span>
    );
  }

  return (
    <form action={alternarStatusDoModelo}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="ativo" value={ativo ? "0" : "1"} />
      <button
        type="submit"
        role="switch"
        aria-checked={ativo}
        aria-label={`${ativo ? "Desativar" : "Ativar"} ${nome}`}
        title={ativo ? "Clique para desativar" : "Clique para ativar"}
        className="inline-flex items-center gap-2 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-green"
      >
        {desenho}
        <span className="text-xs">{texto}</span>
      </button>
    </form>
  );
}
