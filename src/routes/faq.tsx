import { createFileRoute } from "@tanstack/react-router";
import { ClonePage } from "@/components/site/ClonePage";
import { lookupPage } from "@/clone/pages";

export const Route = createFileRoute("/faq")({
  head: () => ({
    meta: [{ title: "Perguntas Frequentes | Dead Presidents Brasil" }],
  }),
  component: FaqPage,
});

function FaqPage() {
  const page = lookupPage("/frequently-asked-questions");
  if (!page) return null;
  return <ClonePage html={page.html} />;
}
