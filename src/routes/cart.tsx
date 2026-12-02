import { createFileRoute } from "@tanstack/react-router";
import { ClonePage } from "@/components/site/ClonePage";
import { lookupPage } from "@/clone/pages";

export const Route = createFileRoute("/cart")({
  head: () => ({
    meta: [{ title: "Carrinho de compras | Dead Presidents Brasil" }],
  }),
  component: CartPage,
});

function CartPage() {
  const page = lookupPage("/cart");
  if (!page) return null;
  return <ClonePage html={page.html} />;
}
