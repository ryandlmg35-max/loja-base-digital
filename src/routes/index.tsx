import { createFileRoute } from "@tanstack/react-router";
import { ClonePage } from "@/components/site/ClonePage";
import { lookupPage } from "@/clone/pages";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Dead Presidents Brasil — Loja Oficial" },
      {
        name: "description",
        content:
          "Loja oficial Dead Presidents Brasil com Garantia Escrow Multisig. Envio rápido, discreto e rastreável.",
      },
    ],
  }),
  component: HomePage,
});

function HomePage() {
  const page = lookupPage("/dead-presidents");
  if (!page) return null;
  return <ClonePage html={page.html} />;
}
