import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/vendor/$id")({
  beforeLoad: () => {
    throw redirect({ to: "/" });
  },
  component: () => null,
});
