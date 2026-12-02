import { createFileRoute } from "@tanstack/react-router";
import { AccountPage } from "@/components/site/AccountPage";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [{ title: "Entrar ou Criar Conta | Dead Presidents Brasil" }],
  }),
  component: LoginRoute,
});

function LoginRoute() {
  return <AccountPage initialTab="login" />;
}
