import { useEffect, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { StoreHeader } from "@/components/site/StoreHeader";
import {
  EMPTY_ADDRESS,
  UF_LIST,
  formatBRL,
  loadLocalAddress,
  loadLocalOrders,
  lookupCep,
  maskCep,
  maskCpf,
  renderQrToCanvas,
  saveAddressToProfile,
  saveLocalAddress,
  saveLocalOrders,
  type SavedOrder,
  type ShippingAddress,
} from "@/lib/pix-br";

function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3a7.17 7.17 0 0 1-10.68-3.76H1.39v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.38 14.33A7.21 7.21 0 0 1 5 12c0-.81.14-1.6.38-2.33V6.58H1.39A12 12 0 0 0 0 12c0 1.94.46 3.77 1.39 5.42l3.99-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.39 6.58l3.99 3.09A7.17 7.17 0 0 1 12 4.75Z"
      />
    </svg>
  );
}

function OrderQrModal({ order, onClose }: { order: SavedOrder; onClose: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (canvasRef.current && order.emv) {
      renderQrToCanvas(canvasRef.current, order.emv, 220);
    }
  }, [order.emv]);

  const copyEmv = async () => {
    try {
      await navigator.clipboard.writeText(order.emv);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore
    }
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "rgba(15, 23, 42, 0.72)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "#FFFFFF",
          borderRadius: 18,
          maxWidth: 460,
          width: "100%",
          padding: 24,
          textAlign: "center",
          boxShadow: "0 24px 60px rgba(0,0,0,0.3)",
          position: "relative",
        }}
      >
        <button
          type="button"
          onClick={onClose}
          style={{
            position: "absolute",
            top: 14,
            right: 14,
            width: 32,
            height: 32,
            borderRadius: "50%",
            border: "1px solid #E2E8F0",
            background: "#F8FAFC",
            fontSize: 18,
            cursor: "pointer",
          }}
        >
          ×
        </button>
        <div style={{ fontSize: 13, fontWeight: 700, color: "#009688", marginBottom: 4 }}>
          Pedido {order.id}
        </div>
        <div style={{ fontSize: 24, fontWeight: 800, color: "#0F172A", marginBottom: 14 }}>
          {formatBRL(order.total)}
        </div>
        <div
          style={{
            display: "inline-block",
            padding: 12,
            border: "1px solid #E2E8F0",
            borderRadius: 12,
            marginBottom: 14,
          }}
        >
          <canvas ref={canvasRef} style={{ display: "block" }} />
        </div>
        <textarea
          readOnly
          rows={3}
          value={order.emv}
          style={{
            width: "100%",
            fontFamily: "monospace",
            fontSize: 11,
            padding: 10,
            borderRadius: 10,
            border: "1px solid #CBD5E1",
            background: "#F8FAFC",
            marginBottom: 12,
            resize: "none",
            boxSizing: "border-box",
          }}
        />
        <button
          type="button"
          onClick={copyEmv}
          style={{
            width: "100%",
            padding: "12px 16px",
            borderRadius: 10,
            border: "none",
            background: copied ? "#16A34A" : "#009688",
            color: "#FFFFFF",
            fontWeight: 700,
            fontSize: 14,
            cursor: "pointer",
          }}
        >
          {copied ? "Código PIX Copiado!" : "Copiar Código PIX (EMV)"}
        </button>
      </div>
    </div>
  );
}

export function AccountPage({ initialTab = "login" }: { initialTab?: "login" | "profile" }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authMode, setAuthMode] = useState<"login" | "signup">(
    initialTab === "login" ? "login" : "login",
  );
  const [profileTab, setProfileTab] = useState<"address" | "orders">("address");

  // Auth form state
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Profile address & orders state
  const [address, setAddress] = useState<ShippingAddress>(() => loadLocalAddress());
  const [orders, setOrders] = useState<SavedOrder[]>(() => loadLocalOrders());
  const [savingAddr, setSavingAddr] = useState(false);
  const [addrSavedMsg, setAddrSavedMsg] = useState<string | null>(null);
  const [cepLoading, setCepLoading] = useState(false);
  const [activeQrOrder, setActiveQrOrder] = useState<SavedOrder | null>(null);

  const redirectTarget =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("redirect") || "/profile"
      : "/profile";

  const hydrateFromUser = (u: User | null) => {
    setUser(u);
    if (!u) return;
    const meta = (u.user_metadata || {}) as Record<string, unknown>;
    const savedAddr = meta["shipping_address"] as Partial<ShippingAddress> | undefined;
    const mergedAddr: ShippingAddress = {
      ...EMPTY_ADDRESS,
      ...loadLocalAddress(),
      ...(savedAddr || {}),
    };
    if (!mergedAddr.nome && typeof meta["full_name"] === "string") {
      mergedAddr.nome = meta["full_name"];
    }
    setAddress(mergedAddr);
    saveLocalAddress(mergedAddr);

    const cloudOrders = Array.isArray(meta["orders"]) ? (meta["orders"] as SavedOrder[]) : [];
    const localOrders = loadLocalOrders();
    const map = new Map<string, SavedOrder>();
    for (const o of [...cloudOrders, ...localOrders]) {
      if (o && o.id && !map.has(o.id)) map.set(o.id, o);
    }
    const mergedOrders = Array.from(map.values()).slice(0, 25);
    setOrders(mergedOrders);
    saveLocalOrders(mergedOrders);
  };

  useEffect(() => {
    let alive = true;
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (!alive) return;
        hydrateFromUser(data.user ?? null);
        setLoading(false);
      })
      .catch(() => {
        if (alive) setLoading(false);
      });

    const { data: sub } = supabase.auth.onAuthStateChange((_ev, session) => {
      hydrateFromUser(session?.user ?? null);
      setLoading(false);
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const handleGoogleLogin = async () => {
    setAuthError(null);
    setSubmitting(true);
    try {
      const origin = window.location.origin;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${origin}${redirectTarget}`,
        },
      });
      if (error) {
        setAuthError(error.message || "Não foi possível conectar com o Google.");
        setSubmitting(false);
      }
    } catch {
      setAuthError("Erro ao iniciar login com Google. Tente novamente.");
      setSubmitting(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthInfo(null);
    setSubmitting(true);

    try {
      if (authMode === "login") {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) {
          setAuthError("E-mail ou senha inválidos. Verifique seus dados ou crie uma conta.");
        } else if (redirectTarget && redirectTarget !== "/profile") {
          window.location.href = redirectTarget;
        }
      } else {
        if (password.length < 6) {
          setAuthError("A senha precisa ter pelo menos 6 caracteres.");
          setSubmitting(false);
          return;
        }
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: fullName.trim() },
            emailRedirectTo: `${window.location.origin}${redirectTarget}`,
          },
        });
        if (error) {
          setAuthError(error.message || "Não foi possível criar sua conta.");
        } else if (data.session) {
          if (redirectTarget && redirectTarget !== "/profile") {
            window.location.href = redirectTarget;
          }
        } else {
          setAuthInfo(
            "Conta criada com sucesso! Verifique seu e-mail para confirmar e entrar.",
          );
        }
      }
    } catch {
      setAuthError("Erro de conexão. Tente novamente em instantes.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCepChange = async (val: string) => {
    const masked = maskCep(val);
    setAddress((prev) => ({ ...prev, cep: masked }));
    const digits = masked.replace(/\D/g, "");
    if (digits.length === 8) {
      setCepLoading(true);
      const found = await lookupCep(digits);
      setCepLoading(false);
      if (found) {
        setAddress((prev) => ({
          ...prev,
          rua: found.rua || prev.rua,
          bairro: found.bairro || prev.bairro,
          cidade: found.cidade || prev.cidade,
          uf: found.uf || prev.uf,
        }));
      }
    }
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAddr(true);
    setAddrSavedMsg(null);
    await saveAddressToProfile(address);
    setSavingAddr(false);
    setAddrSavedMsg("Endereço salvo com sucesso no seu perfil!");
    setTimeout(() => setAddrSavedMsg(null), 3200);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setUser(null);
  };

  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "11px 13px",
    borderRadius: 10,
    border: "1px solid #CBD5E1",
    fontSize: 14,
    color: "#0F172A",
    background: "#FFFFFF",
    boxSizing: "border-box",
    outline: "none",
  };

  const labelStyle: React.CSSProperties = {
    display: "block",
    fontSize: 12.5,
    fontWeight: 700,
    color: "#334155",
    marginBottom: 5,
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#F4F5F7",
        fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        paddingBottom: 64,
      }}
    >
      <StoreHeader active="profile" />

      <main style={{ maxWidth: user ? 960 : 460, margin: "36px auto 0", padding: "0 16px" }}>
        {loading ? (
          <div
            style={{
              background: "#FFFFFF",
              borderRadius: 16,
              padding: 40,
              textAlign: "center",
              color: "#64748B",
              border: "1px solid #E2E8F0",
            }}
          >
            Carregando sua conta...
          </div>
        ) : !user ? (
          <section
            style={{
              background: "#FFFFFF",
              borderRadius: 20,
              border: "1px solid #E2E8F0",
              boxShadow: "0 16px 40px rgba(15, 23, 42, 0.08)",
              padding: "32px 28px",
            }}
          >
            <div style={{ textAlign: "center", marginBottom: 22 }}>
              <img
                src="/assets/images/logo_tm.png?v=2"
                alt="Dead Presidents Brasil"
                style={{ width: 64, height: 64, borderRadius: "50%", margin: "0 auto 12px", display: "block" }}
              />
              <h1 style={{ margin: "0 0 6px", fontSize: 23, fontWeight: 800, color: "#0F172A" }}>
                {authMode === "login" ? "Entrar na sua conta" : "Criar sua conta"}
              </h1>
              <p style={{ margin: 0, fontSize: 13.5, color: "#64748B" }}>
                Salve seu endereço de entrega e acompanhe todos os seus pedidos PIX.
              </p>
            </div>

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={submitting}
              style={{
                width: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
                padding: "12px 16px",
                borderRadius: 12,
                border: "1px solid #CBD5E1",
                background: "#FFFFFF",
                color: "#0F172A",
                fontWeight: 700,
                fontSize: 14.5,
                cursor: "pointer",
                boxShadow: "0 2px 6px rgba(0,0,0,0.04)",
                marginBottom: 18,
              }}
            >
              <GoogleIcon />
              <span>Continuar com Google</span>
            </button>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                marginBottom: 18,
                color: "#94A3B8",
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              <div style={{ flex: 1, height: 1, background: "#E2E8F0" }} />
              <span>ou use seu e-mail</span>
              <div style={{ flex: 1, height: 1, background: "#E2E8F0" }} />
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 6,
                background: "#F1F5F9",
                padding: 4,
                borderRadius: 10,
                marginBottom: 18,
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setAuthMode("login");
                  setAuthError(null);
                  setAuthInfo(null);
                }}
                style={{
                  padding: "9px 12px",
                  borderRadius: 8,
                  border: "none",
                  background: authMode === "login" ? "#FFFFFF" : "transparent",
                  color: authMode === "login" ? "#0F172A" : "#64748B",
                  fontWeight: 700,
                  fontSize: 13.5,
                  cursor: "pointer",
                  boxShadow: authMode === "login" ? "0 1px 4px rgba(0,0,0,0.08)" : "none",
                }}
              >
                Já tenho conta
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("signup");
                  setAuthError(null);
                  setAuthInfo(null);
                }}
                style={{
                  padding: "9px 12px",
                  borderRadius: 8,
                  border: "none",
                  background: authMode === "signup" ? "#FFFFFF" : "transparent",
                  color: authMode === "signup" ? "#0F172A" : "#64748B",
                  fontWeight: 700,
                  fontSize: 13.5,
                  cursor: "pointer",
                  boxShadow: authMode === "signup" ? "0 1px 4px rgba(0,0,0,0.08)" : "none",
                }}
              >
                Criar conta
              </button>
            </div>

            {authError ? (
              <div
                style={{
                  background: "#FEF2F2",
                  border: "1px solid #FECACA",
                  color: "#B91C1C",
                  borderRadius: 10,
                  padding: "10px 12px",
                  fontSize: 13,
                  fontWeight: 600,
                  marginBottom: 14,
                }}
              >
                {authError}
              </div>
            ) : null}

            {authInfo ? (
              <div
                style={{
                  background: "#ECFDF5",
                  border: "1px solid #A7F3D0",
                  color: "#065F46",
                  borderRadius: 10,
                  padding: "10px 12px",
                  fontSize: 13,
                  fontWeight: 600,
                  marginBottom: 14,
                }}
              >
                {authInfo}
              </div>
            ) : null}

            <form onSubmit={handleEmailAuth}>
              {authMode === "signup" ? (
                <div style={{ marginBottom: 14 }}>
                  <label style={labelStyle}>Nome completo</label>
                  <input
                    type="text"
                    required
                    placeholder="Seu nome completo"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    style={inputStyle}
                  />
                </div>
              ) : null}

              <div style={{ marginBottom: 14 }}>
                <label style={labelStyle}>E-mail</label>
                <input
                  type="email"
                  required
                  placeholder="voce@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div style={{ marginBottom: 18 }}>
                <label style={labelStyle}>Senha</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="Mínimo 6 caracteres"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                style={{
                  width: "100%",
                  padding: "13px 16px",
                  borderRadius: 12,
                  border: "none",
                  background: "#170E21",
                  color: "#FFFFFF",
                  fontWeight: 700,
                  fontSize: 15,
                  cursor: "pointer",
                }}
              >
                {submitting
                  ? "Aguarde..."
                  : authMode === "login"
                    ? "Entrar na Conta"
                    : "Criar Minha Conta"}
              </button>
            </form>
          </section>
        ) : (
          <div style={{ display: "grid", gap: 20 }}>
            {/* Top profile banner */}
            <section
              style={{
                background: "#FFFFFF",
                borderRadius: 18,
                border: "1px solid #E2E8F0",
                padding: "22px 24px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 16,
                boxShadow: "0 4px 16px rgba(15,23,42,0.04)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <div
                  style={{
                    width: 52,
                    height: 52,
                    borderRadius: "50%",
                    background: "linear-gradient(135deg, #170E21 0%, #3B1D5E 100%)",
                    color: "#FACC15",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontWeight: 800,
                    fontSize: 20,
                  }}
                >
                  {(address.nome || user.email || "U").charAt(0).toUpperCase()}
                </div>
                <div>
                  <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: "#0F172A" }}>
                    {address.nome || (user.user_metadata?.["full_name"] as string) || "Minha Conta"}
                  </h1>
                  <div style={{ fontSize: 13.5, color: "#64748B" }}>{user.email}</div>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <a
                  href="/cart"
                  style={{
                    padding: "9px 16px",
                    borderRadius: 10,
                    background: "#009688",
                    color: "#FFFFFF",
                    textDecoration: "none",
                    fontWeight: 700,
                    fontSize: 13.5,
                  }}
                >
                  Ir para o Checkout
                </a>
                <button
                  type="button"
                  onClick={handleLogout}
                  style={{
                    padding: "9px 14px",
                    borderRadius: 10,
                    border: "1px solid #CBD5E1",
                    background: "#FFFFFF",
                    color: "#475569",
                    fontWeight: 700,
                    fontSize: 13.5,
                    cursor: "pointer",
                  }}
                >
                  Sair
                </button>
              </div>
            </section>

            {/* Tabs */}
            <div style={{ display: "flex", gap: 10 }}>
              <button
                type="button"
                onClick={() => setProfileTab("address")}
                style={{
                  padding: "10px 18px",
                  borderRadius: 10,
                  border: profileTab === "address" ? "1px solid #170E21" : "1px solid #CBD5E1",
                  background: profileTab === "address" ? "#170E21" : "#FFFFFF",
                  color: profileTab === "address" ? "#FFFFFF" : "#334155",
                  fontWeight: 700,
                  fontSize: 14,
                  cursor: "pointer",
                }}
              >
                Endereço de Entrega Salvo
              </button>
              <button
                type="button"
                onClick={() => setProfileTab("orders")}
                style={{
                  padding: "10px 18px",
                  borderRadius: 10,
                  border: profileTab === "orders" ? "1px solid #170E21" : "1px solid #CBD5E1",
                  background: profileTab === "orders" ? "#170E21" : "#FFFFFF",
                  color: profileTab === "orders" ? "#FFFFFF" : "#334155",
                  fontWeight: 700,
                  fontSize: 14,
                  cursor: "pointer",
                }}
              >
                Meus Pedidos ({orders.length})
              </button>
            </div>

            {profileTab === "address" ? (
              <section
                style={{
                  background: "#FFFFFF",
                  borderRadius: 18,
                  border: "1px solid #E2E8F0",
                  padding: "26px 24px",
                  boxShadow: "0 4px 16px rgba(15,23,42,0.04)",
                }}
              >
                <h2 style={{ margin: "0 0 6px", fontSize: 18, fontWeight: 800, color: "#0F172A" }}>
                  Endereço Principal de Entrega
                </h2>
                <p style={{ margin: "0 0 20px", fontSize: 13.5, color: "#64748B" }}>
                  Seu endereço fica salvo com segurança na sua conta e é preenchido automaticamente
                  no checkout.
                </p>

                {addrSavedMsg ? (
                  <div
                    style={{
                      background: "#ECFDF5",
                      border: "1px solid #A7F3D0",
                      color: "#065F46",
                      borderRadius: 10,
                      padding: "10px 14px",
                      fontSize: 13.5,
                      fontWeight: 700,
                      marginBottom: 16,
                    }}
                  >
                    {addrSavedMsg}
                  </div>
                ) : null}

                <form onSubmit={handleSaveAddress}>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                      gap: 14,
                      marginBottom: 14,
                    }}
                  >
                    <div>
                      <label style={labelStyle}>Nome completo *</label>
                      <input
                        type="text"
                        required
                        value={address.nome}
                        onChange={(e) => setAddress({ ...address, nome: e.target.value })}
                        placeholder="Nome do destinatário"
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>CPF (opcional)</label>
                      <input
                        type="text"
                        value={address.cpf}
                        onChange={(e) => setAddress({ ...address, cpf: maskCpf(e.target.value) })}
                        placeholder="000.000.000-00"
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>WhatsApp ou Telegram *</label>
                      <input
                        type="text"
                        required
                        value={address.contato}
                        onChange={(e) => setAddress({ ...address, contato: e.target.value })}
                        placeholder="(11) 99999-9999 ou @user"
                        style={inputStyle}
                      />
                    </div>
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                      gap: 14,
                      marginBottom: 14,
                    }}
                  >
                    <div>
                      <label style={labelStyle}>
                        CEP * {cepLoading ? "(buscando...)" : ""}
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={9}
                        value={address.cep}
                        onChange={(e) => handleCepChange(e.target.value)}
                        placeholder="00000-000"
                        style={inputStyle}
                      />
                    </div>
                    <div style={{ gridColumn: "span 2" }}>
                      <label style={labelStyle}>Rua / Logradouro *</label>
                      <input
                        type="text"
                        required
                        value={address.rua}
                        onChange={(e) => setAddress({ ...address, rua: e.target.value })}
                        placeholder="Rua, Avenida..."
                        style={inputStyle}
                      />
                    </div>
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
                      gap: 14,
                      marginBottom: 20,
                    }}
                  >
                    <div>
                      <label style={labelStyle}>Número *</label>
                      <input
                        type="text"
                        required
                        value={address.numero}
                        onChange={(e) => setAddress({ ...address, numero: e.target.value })}
                        placeholder="123"
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Complemento</label>
                      <input
                        type="text"
                        value={address.complemento}
                        onChange={(e) => setAddress({ ...address, complemento: e.target.value })}
                        placeholder="Apto, bloco..."
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Bairro *</label>
                      <input
                        type="text"
                        required
                        value={address.bairro}
                        onChange={(e) => setAddress({ ...address, bairro: e.target.value })}
                        placeholder="Bairro"
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Cidade *</label>
                      <input
                        type="text"
                        required
                        value={address.cidade}
                        onChange={(e) => setAddress({ ...address, cidade: e.target.value })}
                        placeholder="Cidade"
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Estado (UF) *</label>
                      <select
                        required
                        value={address.uf}
                        onChange={(e) => setAddress({ ...address, uf: e.target.value })}
                        style={inputStyle}
                      >
                        <option value="">Selecione</option>
                        {UF_LIST.map((uf) => (
                          <option key={uf} value={uf}>
                            {uf}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingAddr}
                    style={{
                      padding: "12px 24px",
                      borderRadius: 12,
                      border: "none",
                      background: "#009688",
                      color: "#FFFFFF",
                      fontWeight: 700,
                      fontSize: 14.5,
                      cursor: "pointer",
                    }}
                  >
                    {savingAddr ? "Salvando..." : "Salvar Endereço no Perfil"}
                  </button>
                </form>
              </section>
            ) : (
              <section
                style={{
                  background: "#FFFFFF",
                  borderRadius: 18,
                  border: "1px solid #E2E8F0",
                  padding: "26px 24px",
                  boxShadow: "0 4px 16px rgba(15,23,42,0.04)",
                }}
              >
                <h2 style={{ margin: "0 0 16px", fontSize: 18, fontWeight: 800, color: "#0F172A" }}>
                  Histórico de Pedidos
                </h2>

                {orders.length === 0 ? (
                  <div style={{ textAlign: "center", padding: "32px 16px", color: "#64748B" }}>
                    <p style={{ margin: "0 0 14px" }}>Você ainda não realizou nenhum pedido.</p>
                    <a
                      href="/"
                      style={{
                        display: "inline-block",
                        padding: "10px 20px",
                        borderRadius: 10,
                        background: "#170E21",
                        color: "#FFFFFF",
                        textDecoration: "none",
                        fontWeight: 700,
                        fontSize: 14,
                      }}
                    >
                      Explorar Catálogo
                    </a>
                  </div>
                ) : (
                  <div style={{ display: "grid", gap: 14 }}>
                    {orders.map((order) => (
                      <div
                        key={order.id}
                        style={{
                          border: "1px solid #E2E8F0",
                          borderRadius: 14,
                          padding: 18,
                          background: "#F8FAFC",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            flexWrap: "wrap",
                            gap: 10,
                            marginBottom: 10,
                          }}
                        >
                          <div>
                            <strong style={{ fontSize: 15, color: "#0F172A" }}>
                              Pedido {order.id}
                            </strong>
                            <span style={{ marginLeft: 10, fontSize: 12.5, color: "#64748B" }}>
                              {new Date(order.createdAt).toLocaleString("pt-BR")}
                            </span>
                          </div>
                          <span
                            style={{
                              padding: "4px 12px",
                              borderRadius: 999,
                              background: "#FEF3C7",
                              color: "#92400E",
                              fontSize: 12,
                              fontWeight: 700,
                            }}
                          >
                            {order.status}
                          </span>
                        </div>

                        <div style={{ fontSize: 13.5, color: "#334155", marginBottom: 8 }}>
                          {order.items.map((it, i) => (
                            <div key={i}>
                              {it.qty}x {it.name} ({it.shipLabel})
                            </div>
                          ))}
                        </div>

                        <div style={{ fontSize: 12.5, color: "#64748B", marginBottom: 12 }}>
                          <strong>Entrega:</strong> {order.address.rua}, {order.address.numero} —{" "}
                          {order.address.bairro}, {order.address.cidade}/{order.address.uf} (CEP{" "}
                          {order.address.cep})
                        </div>

                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            flexWrap: "wrap",
                            gap: 10,
                          }}
                        >
                          <strong style={{ fontSize: 18, color: "#16A34A" }}>
                            {formatBRL(order.total)}
                          </strong>
                          <div style={{ display: "flex", gap: 8 }}>
                            <button
                              type="button"
                              onClick={() => setActiveQrOrder(order)}
                              style={{
                                padding: "8px 14px",
                                borderRadius: 8,
                                border: "none",
                                background: "#009688",
                                color: "#FFFFFF",
                                fontWeight: 700,
                                fontSize: 13,
                                cursor: "pointer",
                              }}
                            >
                              Ver QR Code PIX
                            </button>
                            <a
                              href="https://t.me/yuminnk"
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{
                                padding: "8px 14px",
                                borderRadius: 8,
                                border: "1px solid #0088CC",
                                background: "#FFFFFF",
                                color: "#0088CC",
                                textDecoration: "none",
                                fontWeight: 700,
                                fontSize: 13,
                              }}
                            >
                              Enviar Comprovante
                            </a>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </main>

      {activeQrOrder ? (
        <OrderQrModal order={activeQrOrder} onClose={() => setActiveQrOrder(null)} />
      ) : null}
    </div>
  );
}
