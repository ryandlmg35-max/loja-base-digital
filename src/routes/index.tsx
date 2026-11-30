import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";

// Clone estatico do .onion hospedado em public/dead-presidents/
// A raiz "/" redireciona para a pagina clonada.
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { httpEquiv: "refresh", content: "0; url=/dead-presidents/" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CloneRedirect,
});

function CloneRedirect() {
  useEffect(() => {
    window.location.replace("/dead-presidents/");
  }, []);

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#1b1b1b",
        color: "#fff",
        fontFamily: "sans-serif",
      }}
    >
      <a href="/dead-presidents/" style={{ color: "#bb86fc" }}>
        Dead Presidents
      </a>
    </div>
  );
}
