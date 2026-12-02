import { createFileRoute } from "@tanstack/react-router";
import { ClonePage } from "@/components/site/ClonePage";
import { lookupPage } from "@/clone/pages";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [{ title: "Área do Cliente - Login | Dead Presidents Brasil" }],
  }),
  component: LoginPage,
});

function LoginPage() {
  const page = lookupPage("/auth");
  if (!page) return null;
  return <ClonePage html={page.html} />;
}
