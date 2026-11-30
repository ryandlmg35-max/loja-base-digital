import { createFileRoute } from "@tanstack/react-router";
import { ClonePage } from "@/clone/ClonePage";
import { PAGES } from "@/clone/pages";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Dead Presidents Brasil — Loja Oficial | Garantia Escrow Multisig" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: HomeStorefront,
});

function HomeStorefront() {
  const page = PAGES["/dead-presidents"];
  return <ClonePage html={page.html} />;
}
