import { createFileRoute, notFound } from "@tanstack/react-router";
import { ClonePage } from "@/components/site/ClonePage";
import { lookupPage } from "@/clone/pages";

/** Params do splat: o router expoe `_splat` (e `*` em runtime). */
function splatOf(params: object): string {
  const p = params as Record<string, string | undefined>;
  return p["_splat"] ?? p["*"] ?? "";
}

/**
 * Rota catch-all (splat) que serve as paginas clonadas do .onion.
 * Qualquer caminho nao mapeado pelas rotas do app cai aqui e, se existir
 * no espelho estatico, renderiza o HTML original. Caso contrario, 404.
 */
export const Route = createFileRoute("/$")({
  beforeLoad: ({ params }) => {
    if (!lookupPage(splatOf(params))) {
      throw notFound();
    }
  },
  head: ({ params }) => {
    const page = lookupPage(splatOf(params));
    return {
      meta: [{ title: page ? page.title : "Dead Presidents" }],
    };
  },
  component: CloneRoute,
});

function CloneRoute() {
  const page = lookupPage(splatOf(Route.useParams()));
  if (!page) throw notFound();
  return <ClonePage html={page.html} />;
}
