import Link from "next/link";
import { redirect } from "next/navigation";
import { linkDaFoto } from "@/lib/foto-do-usuario";
import { podeVerUsoDoPortal } from "@/lib/permissoes";
import { vePlanoEUso } from "@/lib/plano-da-instalacao";
import { getPerfilAtual, getUsuarioAtual } from "@/lib/perfil-atual";
import { InformarCargoDoMenu } from "./CargoDoMenu";
import { UserIcon } from "./icons";
import { Skeleton } from "./Skeleton";

/**
 * Nome e cargo de quem esta na sessao, lidos atras de <Suspense> para que a
 * casca do dashboard -- navbar, sidebar e o conteudo da rota -- seja
 * pre-renderizada em vez de esperar a sessao.
 *
 * O `redirect("/")` daqui e a segunda linha de defesa, nao a primeira:
 * `proxy.ts` ja derruba para "/" quem chega sem sessao, revalidando o token
 * com getUser() antes do render. Ele segue valendo, so passa a rodar em tempo
 * de requisicao junto com a leitura, em vez de bloquear o prerender de todas
 * as rotas abaixo de /dashboard.
 *
 * Nome e cargo sao dado de exibicao. Permissao continua vindo das funcoes
 * `security definer` por RPC -- ver o aviso em lib/perfil-atual.ts.
 */
async function identidade() {
  const user = await getUsuarioAtual();

  if (!user) {
    redirect("/");
  }

  // Perfil ausente nao derruba a tela: cai no nome do e-mail e segue. O caso e
  // registrado dentro de getPerfilAtual(), junto com a falha de leitura.
  const perfil = await getPerfilAtual();

  return {
    id: user.id,
    nome: perfil?.nome_completo?.trim() || user.email || "Usuário",
    cargo: perfil?.cargo ?? "OPERADOR",
  };
}

/**
 * Avatar e nome no topo. A foto (0112) vem por link temporario do bucket
 * privado; sem foto, o boneco. Clicar leva a "Minha Foto".
 */
export async function IdentidadeNavbar() {
  const { id, nome, cargo } = await identidade();
  const foto = await linkDaFoto(id).catch(() => null);

  return (
    <Link
      href="/dashboard/minha-foto"
      title="Minha foto"
      className="flex min-w-0 items-center gap-2 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-green"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-green/20 text-brand-green">
        {foto ? (
          // eslint-disable-next-line @next/next/no-img-element -- link assinado e temporario do bucket privado
          <img src={foto} alt="" className="h-full w-full object-cover" />
        ) : (
          <UserIcon className="h-5 w-5" />
        )}
      </span>
    <span className="min-w-0 leading-tight">
      <span
        className="block max-w-[220px] truncate text-sm font-medium text-slate-200"
        title={nome}
      >
        {nome}
      </span>
      <span className="block text-xs text-brand-muted">{cargo}</span>
    </span>
    </Link>
  );
}

export function IdentidadeNavbarSkeleton() {
  return (
    <span className="flex items-center gap-2">
      <Skeleton as="span" className="block h-9 w-9 rounded-full" />
    <span className="min-w-0 leading-tight">
      <Skeleton as="span" className="block h-4 w-32" />
      <Skeleton as="span" className="mt-1 block h-3 w-20" />
    </span>
    </span>
  );
}

export async function SaudacaoSidebar() {
  const [{ nome, cargo }, veUsoDoPortal, vePlano] = await Promise.all([
    identidade(),
    podeVerUsoDoPortal(),
    vePlanoEUso(),
  ]);

  return (
    <>
      <span className="block truncate font-medium text-slate-200" title={nome}>
        {nome}
      </span>
      {/* Entrega o cargo ao menu, que esconde os itens de GESTOR dos demais (e o
          "Uso do Portal" de quem nao acompanha o uso, 0118, e o "Plano e Uso" no
          plano Ilimitado, 0136). */}
      <InformarCargoDoMenu
        ehGestor={cargo === "GESTOR"}
        veTodaAOperacao={cargo === "GESTOR" || cargo === "SUPERVISOR"}
        veUsoDoPortal={veUsoDoPortal}
        vePlanoEUso={vePlano}
      />
    </>
  );
}

export function SaudacaoSidebarSkeleton() {
  return <Skeleton as="span" className="mt-1 block h-4 w-36" />;
}
