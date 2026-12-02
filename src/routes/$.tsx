import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { AccountPage } from "@/components/site/AccountPage";
import { ClonePage } from "@/components/site/ClonePage";
import { lookupPage } from "@/clone/pages";

/** Params do splat: o router expoe `_splat` (e `*` em runtime). */
function splatOf(params: object): string {
  const p = params as Record<string, string | undefined>;
  return p["_splat"] ?? p["*"] ?? "";
}

function normalizedPath(params: object): string {
  return "/" + splatOf(params).replace(/[?#].*$/, "").replace(/^\/+|\/+$/g, "");
}

export const Route = createFileRoute("/$")({
  beforeLoad: ({ params }) => {
    const p = normalizedPath(params);
    if (p === "/proof-reviews") {
      throw redirect({ to: "/", hash: "avaliacoes" });
    }
    if (p === "/auth" || p === "/profile") return;
    if (!lookupPage(splatOf(params))) {
      throw notFound();
    }
  },
  head: ({ params }) => {
    const p = normalizedPath(params);
    if (p === "/auth") {
      return { meta: [{ title: "Entrar ou Criar Conta | Dead Presidents Brasil" }] };
    }
    if (p === "/profile") {
      return { meta: [{ title: "Minha Conta | Dead Presidents Brasil" }] };
    }
    const page = lookupPage(splatOf(params));
    return {
      meta: [{ title: page ? page.title : "Dead Presidents Brasil" }],
    };
  },
  component: CloneRoute,
});

function CloneRoute() {
  const p = normalizedPath(Route.useParams());
  if (p === "/auth") return <AccountPage initialTab="login" />;
  if (p === "/profile") return <AccountPage initialTab="profile" />;
  const page = lookupPage(splatOf(Route.useParams()));
  if (!page) throw notFound();
  return <ClonePage html={page.html} />;
}
