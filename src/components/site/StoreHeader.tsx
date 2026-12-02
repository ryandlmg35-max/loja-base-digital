import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { loadCart } from "@/lib/pix-br";

export function StoreHeader({ active }: { active?: "cart" | "profile" | "support" }) {
  const [userLabel, setUserLabel] = useState<string | null>(null);
  const [cartCount, setCartCount] = useState<number>(0);

  useEffect(() => {
    const refreshCount = () => {
      const total = loadCart().reduce((sum, it) => sum + (it.qty || 1), 0);
      setCartCount(total);
    };
    refreshCount();
    window.addEventListener("storage", refreshCount);
    return () => window.removeEventListener("storage", refreshCount);
  }, []);

  useEffect(() => {
    let alive = true;
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (!alive) return;
        const u = data.user;
        if (u) {
          const name = (u.user_metadata?.["full_name"] as string | undefined) || u.email || "Conta";
          setUserLabel(name.split(" ")[0] || name);
        }
      })
      .catch(() => {});

    const { data: sub } = supabase.auth.onAuthStateChange((_ev, session) => {
      const u = session?.user;
      if (u) {
        const name = (u.user_metadata?.["full_name"] as string | undefined) || u.email || "Conta";
        setUserLabel(name.split(" ")[0] || name);
      } else {
        setUserLabel(null);
      }
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const linkStyle = (isActive: boolean): React.CSSProperties => ({
    color: isActive ? "#FACC15" : "#E2E8F0",
    textDecoration: "none",
    fontSize: 13.5,
    fontWeight: isActive ? 700 : 500,
    whiteSpace: "nowrap",
  });

  return (
    <header
      style={{
        background: "#170E21",
        borderBottom: "1px solid rgba(255,255,255,0.08)",
        padding: "12px 16px",
        fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      }}
    >
      <div
        style={{
          maxWidth: 1120,
          margin: "0 auto",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
          flexWrap: "wrap",
        }}
      >
        <a
          href="/"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            textDecoration: "none",
            color: "#FFFFFF",
            fontWeight: 800,
            fontSize: 15,
          }}
        >
          <img
            src="/assets/images/logo_tm.png?v=2"
            alt="Dead Presidents Brasil"
            style={{ width: 42, height: 42, borderRadius: "50%", display: "block" }}
          />
          <span>Dead Presidents Brasil</span>
        </a>

        <nav style={{ display: "flex", alignItems: "center", gap: 20, flexWrap: "wrap" }}>
          <a href="/#catalogo" style={linkStyle(false)}>
            Catálogo
          </a>
          <a href="/#cartoes" style={linkStyle(false)}>
            Cartões
          </a>
          <a href="/#como-funciona" style={linkStyle(false)}>
            Como Funciona
          </a>
          <a href="/escrow" style={linkStyle(false)}>
            Garantia
          </a>
          <a href="/frequently-asked-questions" style={linkStyle(false)}>
            Perguntas Frequentes
          </a>
          <a href="/support" style={linkStyle(active === "support")}>
            Suporte
          </a>
          <a
            href="/cart"
            style={{
              ...linkStyle(active === "cart"),
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <span>Carrinho</span>
            {cartCount > 0 ? (
              <span
                style={{
                  background: "#16A34A",
                  color: "#FFFFFF",
                  borderRadius: 999,
                  fontSize: 11,
                  fontWeight: 800,
                  padding: "1px 7px",
                  lineHeight: "16px",
                }}
              >
                {cartCount}
              </span>
            ) : null}
          </a>
          <a
            href="/profile"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "7px 14px",
              borderRadius: 999,
              background: active === "profile" ? "#FACC15" : "rgba(255,255,255,0.1)",
              color: active === "profile" ? "#170E21" : "#FFFFFF",
              textDecoration: "none",
              fontSize: 13,
              fontWeight: 700,
              whiteSpace: "nowrap",
            }}
          >
            <span>{userLabel ? `Olá, ${userLabel}` : "Entrar / Conta"}</span>
          </a>
        </nav>
      </div>
    </header>
  );
}
