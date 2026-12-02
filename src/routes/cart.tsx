import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { StoreHeader } from "@/components/site/StoreHeader";
import {
  EMPTY_ADDRESS,
  PIX_KEY,
  UF_LIST,
  buildPixEmv,
  formatBRL,
  loadCart,
  loadLocalAddress,
  lookupCep,
  maskCep,
  maskCpf,
  renderQrToCanvas,
  saveAddressToProfile,
  saveCart,
  saveLocalAddress,
  saveOrderToProfile,
  type CartItem,
  type SavedOrder,
  type ShippingAddress,
} from "@/lib/pix-br";

export const Route = createFileRoute("/cart")({
  head: () => ({
    meta: [{ title: "Checkout Seguro — Pagamento via PIX | Dead Presidents Brasil" }],
  }),
  component: CheckoutPage,
});

function PixIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" fill="none" aria-hidden="true">
      <path
        d="M377.4 377.4c-25.2 25.2-66.2 25.2-91.4 0l-30-30-30 30c-25.2 25.2-66.2 25.2-91.4 0L66.3 309.1c-25.2-25.2-25.2-66.2 0-91.4l68.3-68.3c25.2-25.2 66.2-25.2 91.4 0l30 30 30-30c25.2-25.2 66.2-25.2 91.4 0l68.3 68.3c25.2 25.2 25.2 66.2 0 91.4l-68.3 68.3z"
        fill="#32BCAD"
      />
    </svg>
  );
}

function GoogleMiniIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3a7.17 7.17 0 0 1-10.68-3.76H1.39v3.09A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.38 14.33A7.21 7.21 0 0 1 5 12c0-.81.14-1.6.38-2.33V6.58H1.39A12 12 0 0 0 0 12c0 1.94.46 3.77 1.39 5.42l3.99-3.09Z" />
      <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.39 6.58l3.99 3.09A7.17 7.17 0 0 1 12 4.75Z" />
    </svg>
  );
}

function CheckoutPage() {
  const [items, setItems] = useState<CartItem[]>(() => loadCart());
  const [user, setUser] = useState<User | null>(null);
  const [address, setAddress] = useState<ShippingAddress>(() => loadLocalAddress());
  const [step, setStep] = useState<1 | 2>(1);
  const [cepLoading, setCepLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [orderId, setOrderId] = useState<string>("");
  const [copiedEmv, setCopiedEmv] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(30 * 60);

  const qrCanvasRef = useRef<HTMLCanvasElement>(null);

  // Sync user & saved address from Supabase profile
  useEffect(() => {
    let alive = true;
    const applyUser = (u: User | null) => {
      if (!alive) return;
      setUser(u);
      if (!u) return;
      const meta = (u.user_metadata || {}) as Record<string, unknown>;
      const savedAddr = meta["shipping_address"] as Partial<ShippingAddress> | undefined;
      const merged: ShippingAddress = {
        ...EMPTY_ADDRESS,
        ...loadLocalAddress(),
        ...(savedAddr || {}),
      };
      if (!merged.nome && typeof meta["full_name"] === "string") {
        merged.nome = meta["full_name"];
      }
      setAddress(merged);
      saveLocalAddress(merged);
    };

    supabase.auth
      .getUser()
      .then(({ data }) => applyUser(data.user ?? null))
      .catch(() => {});

    const { data: sub } = supabase.auth.onAuthStateChange((_ev, session) => {
      applyUser(session?.user ?? null);
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const subtotal = useMemo(
    () => items.reduce((sum, it) => sum + it.unitPrice * it.qty, 0),
    [items],
  );
  const shippingTotal = useMemo(
    () => items.reduce((sum, it) => sum + (it.shipExtra || 0), 0),
    [items],
  );
  const grandTotal = subtotal + shippingTotal;
  const emv = useMemo(() => (grandTotal > 0 ? buildPixEmv(grandTotal) : ""), [grandTotal]);

  // Render QR whenever we are on Step 2 and EMV changes
  useEffect(() => {
    if (step === 2 && qrCanvasRef.current && emv) {
      renderQrToCanvas(qrCanvasRef.current, emv, 232);
    }
  }, [step, emv]);

  // Countdown timer on Step 2
  useEffect(() => {
    if (step !== 2) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [step]);

  const updateQty = (idx: number, delta: number) => {
    setItems((prev) => {
      const next = prev.map((it, i) =>
        i === idx ? { ...it, qty: Math.min(20, Math.max(1, it.qty + delta)) } : it,
      );
      saveCart(next);
      return next;
    });
  };

  const removeItem = (idx: number) => {
    setItems((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      saveCart(next);
      return next;
    });
  };

  const handleCepChange = async (raw: string) => {
    const masked = maskCep(raw);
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

  const handleGoogleShortcut = async () => {
    try {
      await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/cart` },
      });
    } catch {
      window.location.href = "/login?redirect=/cart";
    }
  };

  const handleContinueToPix = async (e: React.FormEvent) => {
    e.preventDefault();
    const cepDigits = address.cep.replace(/\D/g, "");
    if (
      !address.nome.trim() ||
      !address.contato.trim() ||
      cepDigits.length !== 8 ||
      !address.rua.trim() ||
      !address.numero.trim() ||
      !address.bairro.trim() ||
      !address.cidade.trim() ||
      !address.uf.trim()
    ) {
      setFormError("Preencha todos os campos obrigatórios (*) e informe um CEP válido.");
      return;
    }

    setFormError(null);
    setSaving(true);
    await saveAddressToProfile(address);

    const newId = orderId || `#DP-${Math.floor(100000 + Math.random() * 900000)}`;
    setOrderId(newId);

    const order: SavedOrder = {
      id: newId,
      createdAt: new Date().toISOString(),
      total: grandTotal,
      status: "Aguardando pagamento PIX",
      items,
      address,
      emv: buildPixEmv(grandTotal),
    };
    await saveOrderToProfile(order);

    setSaving(false);
    setSecondsLeft(30 * 60);
    setStep(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const copyValue = async (val: string, kind: "emv" | "key") => {
    try {
      await navigator.clipboard.writeText(val);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = val;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); } catch { /* ignore */ }
      document.body.removeChild(ta);
    }
    if (kind === "emv") {
      setCopiedEmv(true);
      setTimeout(() => setCopiedEmv(false), 2400);
    } else {
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2400);
    }
  };

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");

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
      <StoreHeader active="cart" />

      <main style={{ maxWidth: 1120, margin: "28px auto 0", padding: "0 16px" }}>
        {/* Stepper */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 12,
            marginBottom: 26,
            flexWrap: "wrap",
          }}
        >
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "8px 16px",
              borderRadius: 999,
              background: step === 1 ? "#170E21" : "#16A34A",
              color: "#FFFFFF",
              fontWeight: 700,
              fontSize: 13,
            }}
          >
            <span>{step === 2 ? "✓" : "1"}</span>
            <span>Endereço de Entrega</span>
          </div>
          <span style={{ color: "#94A3B8", fontWeight: 700 }}>→</span>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "8px 16px",
              borderRadius: 999,
              background: step === 2 ? "#009688" : "#E2E8F0",
              color: step === 2 ? "#FFFFFF" : "#64748B",
              fontWeight: 700,
              fontSize: 13,
            }}
          >
            <span>2</span>
            <span>Pagamento via PIX</span>
          </div>
        </div>

        {items.length === 0 ? (
          <section
            style={{
              background: "#FFFFFF",
              borderRadius: 20,
              border: "1px solid #E2E8F0",
              padding: "56px 24px",
              textAlign: "center",
              maxWidth: 560,
              margin: "0 auto",
              boxShadow: "0 8px 24px rgba(15,23,42,0.05)",
            }}
          >
            <h1 style={{ margin: "0 0 8px", fontSize: 22, fontWeight: 800, color: "#0F172A" }}>
              Seu carrinho está vazio
            </h1>
            <p style={{ margin: "0 0 22px", fontSize: 14.5, color: "#64748B" }}>
              Escolha um produto no catálogo para iniciar seu pedido com pagamento instantâneo via
              PIX.
            </p>
            <a
              href="/"
              style={{
                display: "inline-block",
                padding: "13px 28px",
                borderRadius: 12,
                background: "#170E21",
                color: "#FFFFFF",
                textDecoration: "none",
                fontWeight: 700,
                fontSize: 15,
              }}
            >
              Ver Produtos Disponíveis
            </a>
          </section>
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
              gap: 24,
              alignItems: "start",
            }}
          >
            {/* LEFT COLUMN: Account Bar + Step 1 or Step 2 */}
            <div style={{ gridColumn: "span 1", display: "grid", gap: 18 }}>
              {/* Account / Google Login Banner */}
              {!user ? (
                <div
                  style={{
                    background: "#FFFFFF",
                    borderRadius: 16,
                    border: "1px solid #E2E8F0",
                    padding: "18px 20px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 12,
                    boxShadow: "0 4px 14px rgba(15,23,42,0.04)",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 800, fontSize: 14.5, color: "#0F172A" }}>
                      Salve seu endereço e acompanhe o pedido
                    </div>
                    <div style={{ fontSize: 12.5, color: "#64748B" }}>
                      Entre com 1 clique pelo Google ou crie sua conta rapidamente.
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      onClick={handleGoogleShortcut}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 8,
                        padding: "9px 14px",
                        borderRadius: 10,
                        border: "1px solid #CBD5E1",
                        background: "#FFFFFF",
                        color: "#0F172A",
                        fontWeight: 700,
                        fontSize: 13,
                        cursor: "pointer",
                      }}
                    >
                      <GoogleMiniIcon />
                      <span>Entrar com Google</span>
                    </button>
                    <a
                      href="/login?redirect=/cart"
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        padding: "9px 14px",
                        borderRadius: 10,
                        background: "#170E21",
                        color: "#FFFFFF",
                        textDecoration: "none",
                        fontWeight: 700,
                        fontSize: 13,
                      }}
                    >
                      E-mail / Criar Conta
                    </a>
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    background: "#ECFDF5",
                    borderRadius: 14,
                    border: "1px solid #A7F3D0",
                    padding: "13px 18px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 10,
                    fontSize: 13,
                    color: "#065F46",
                  }}
                >
                  <span>
                    ✓ Conectado como <strong>{user.email}</strong> — endereço e pedido salvos no seu
                    perfil.
                  </span>
                  <a
                    href="/profile"
                    style={{ color: "#047857", fontWeight: 700, textDecoration: "underline" }}
                  >
                    Meu Perfil
                  </a>
                </div>
              )}

              {step === 1 ? (
                <section
                  style={{
                    background: "#FFFFFF",
                    borderRadius: 18,
                    border: "1px solid #E2E8F0",
                    padding: "26px 24px",
                    boxShadow: "0 8px 24px rgba(15,23,42,0.05)",
                  }}
                >
                  <div style={{ marginBottom: 20 }}>
                    <h1 style={{ margin: "0 0 4px", fontSize: 20, fontWeight: 800, color: "#0F172A" }}>
                      1. Dados de Entrega
                    </h1>
                    <p style={{ margin: 0, fontSize: 13.5, color: "#64748B" }}>
                      Preencha o endereço completo para envio discreto e rastreável em todo o
                      Brasil.
                    </p>
                  </div>

                  {formError ? (
                    <div
                      style={{
                        background: "#FEF2F2",
                        border: "1px solid #FECACA",
                        color: "#B91C1C",
                        borderRadius: 10,
                        padding: "10px 14px",
                        fontSize: 13,
                        fontWeight: 600,
                        marginBottom: 16,
                      }}
                    >
                      {formError}
                    </div>
                  ) : null}

                  <form onSubmit={handleContinueToPix} noValidate>
                    <div style={{ marginBottom: 14 }}>
                      <label style={labelStyle}>Nome completo *</label>
                      <input
                        type="text"
                        required
                        placeholder="Nome de quem vai receber"
                        value={address.nome}
                        onChange={(e) => setAddress({ ...address, nome: e.target.value })}
                        style={inputStyle}
                      />
                    </div>

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr",
                        gap: 12,
                        marginBottom: 14,
                      }}
                    >
                      <div>
                        <label style={labelStyle}>WhatsApp ou Telegram *</label>
                        <input
                          type="text"
                          required
                          placeholder="(11) 99999-9999 ou @user"
                          value={address.contato}
                          onChange={(e) => setAddress({ ...address, contato: e.target.value })}
                          style={inputStyle}
                        />
                      </div>
                      <div>
                        <label style={labelStyle}>CPF (opcional)</label>
                        <input
                          type="text"
                          placeholder="000.000.000-00"
                          value={address.cpf}
                          onChange={(e) =>
                            setAddress({ ...address, cpf: maskCpf(e.target.value) })
                          }
                          style={inputStyle}
                        />
                      </div>
                    </div>

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 2fr",
                        gap: 12,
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
                          placeholder="00000-000"
                          value={address.cep}
                          onChange={(e) => handleCepChange(e.target.value)}
                          style={inputStyle}
                        />
                      </div>
                      <div>
                        <label style={labelStyle}>Rua / Logradouro *</label>
                        <input
                          type="text"
                          required
                          placeholder="Nome da rua ou avenida"
                          value={address.rua}
                          onChange={(e) => setAddress({ ...address, rua: e.target.value })}
                          style={inputStyle}
                        />
                      </div>
                    </div>

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr 1fr",
                        gap: 12,
                        marginBottom: 14,
                      }}
                    >
                      <div>
                        <label style={labelStyle}>Número *</label>
                        <input
                          type="text"
                          required
                          placeholder="123"
                          value={address.numero}
                          onChange={(e) => setAddress({ ...address, numero: e.target.value })}
                          style={inputStyle}
                        />
                      </div>
                      <div>
                        <label style={labelStyle}>Complemento</label>
                        <input
                          type="text"
                          placeholder="Apto, bloco..."
                          value={address.complemento}
                          onChange={(e) =>
                            setAddress({ ...address, complemento: e.target.value })
                          }
                          style={inputStyle}
                        />
                      </div>
                      <div>
                        <label style={labelStyle}>Bairro *</label>
                        <input
                          type="text"
                          required
                          placeholder="Seu bairro"
                          value={address.bairro}
                          onChange={(e) => setAddress({ ...address, bairro: e.target.value })}
                          style={inputStyle}
                        />
                      </div>
                    </div>

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "2fr 1fr",
                        gap: 12,
                        marginBottom: 22,
                      }}
                    >
                      <div>
                        <label style={labelStyle}>Cidade *</label>
                        <input
                          type="text"
                          required
                          placeholder="Sua cidade"
                          value={address.cidade}
                          onChange={(e) => setAddress({ ...address, cidade: e.target.value })}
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
                          <option value="">UF</option>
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
                      disabled={saving}
                      style={{
                        width: "100%",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 10,
                        padding: "15px 24px",
                        borderRadius: 12,
                        border: "none",
                        background: "#009688",
                        color: "#FFFFFF",
                        fontWeight: 800,
                        fontSize: 15.5,
                        cursor: "pointer",
                        boxShadow: "0 10px 24px rgba(0, 150, 136, 0.28)",
                      }}
                    >
                      <PixIcon size={20} />
                      <span>
                        {saving ? "Gerando PIX..." : "Continuar para Pagamento via PIX"}
                      </span>
                    </button>
                  </form>
                </section>
              ) : (
                <section
                  style={{
                    background: "#FFFFFF",
                    borderRadius: 18,
                    border: "2px solid #32BCAD",
                    padding: "26px 24px",
                    boxShadow: "0 12px 32px rgba(0, 150, 136, 0.1)",
                  }}
                >
                  {/* Confirmed address summary */}
                  <div
                    style={{
                      background: "#F8FAFC",
                      border: "1px solid #E2E8F0",
                      borderRadius: 12,
                      padding: "12px 14px",
                      marginBottom: 20,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      gap: 12,
                      fontSize: 13,
                      color: "#334155",
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 800, color: "#0F172A", marginBottom: 2 }}>
                        Entrega confirmada para {address.nome}
                      </div>
                      <div>
                        {address.rua}, {address.numero}
                        {address.complemento ? ` (${address.complemento})` : ""} — {address.bairro},{" "}
                        {address.cidade}/{address.uf} • CEP {address.cep}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      style={{
                        flexShrink: 0,
                        padding: "6px 12px",
                        borderRadius: 8,
                        border: "1px solid #CBD5E1",
                        background: "#FFFFFF",
                        color: "#0F172A",
                        fontWeight: 700,
                        fontSize: 12,
                        cursor: "pointer",
                      }}
                    >
                      Editar
                    </button>
                  </div>

                  {/* PIX header + Timer */}
                  <div style={{ textAlign: "center", marginBottom: 18 }}>
                    <div
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 8,
                        background: "#ECFDF5",
                        color: "#065F46",
                        border: "1px solid #A7F3D0",
                        padding: "6px 14px",
                        borderRadius: 999,
                        fontWeight: 700,
                        fontSize: 12.5,
                        marginBottom: 10,
                      }}
                    >
                      <PixIcon size={18} />
                      <span>
                        Pedido {orderId} • Expira em {mins}:{secs}
                      </span>
                    </div>
                    <h2 style={{ margin: "0 0 4px", fontSize: 22, fontWeight: 800, color: "#0F172A" }}>
                      Pague {formatBRL(grandTotal)} via PIX
                    </h2>
                    <p style={{ margin: 0, fontSize: 13.5, color: "#64748B" }}>
                      Escaneie o QR Code com o app do seu banco ou use o PIX Copia e Cola abaixo.
                    </p>
                  </div>

                  {/* QR Code */}
                  <div style={{ textAlign: "center", marginBottom: 18 }}>
                    <div
                      style={{
                        display: "inline-block",
                        padding: 14,
                        background: "#FFFFFF",
                        border: "1px solid #E2E8F0",
                        borderRadius: 14,
                        boxShadow: "0 4px 16px rgba(15,23,42,0.06)",
                      }}
                    >
                      <canvas ref={qrCanvasRef} style={{ display: "block" }} />
                    </div>
                  </div>

                  {/* EMV Copia e Cola */}
                  <div style={{ marginBottom: 16 }}>
                    <label style={labelStyle}>Código PIX Copia e Cola (EMV)</label>
                    <textarea
                      readOnly
                      rows={3}
                      value={emv}
                      style={{
                        width: "100%",
                        fontFamily: "monospace",
                        fontSize: 11.5,
                        padding: 10,
                        borderRadius: 10,
                        border: "1px solid #CBD5E1",
                        background: "#F8FAFC",
                        color: "#0F172A",
                        resize: "none",
                        wordBreak: "break-all",
                        boxSizing: "border-box",
                      }}
                    />
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: 10,
                      marginBottom: 18,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => copyValue(emv, "emv")}
                      style={{
                        padding: "13px 16px",
                        borderRadius: 10,
                        border: "none",
                        background: copiedEmv ? "#16A34A" : "#009688",
                        color: "#FFFFFF",
                        fontWeight: 800,
                        fontSize: 14,
                        cursor: "pointer",
                      }}
                    >
                      {copiedEmv ? "✓ Código Copiado!" : "Copiar Código PIX"}
                    </button>
                    <button
                      type="button"
                      onClick={() => copyValue(PIX_KEY, "key")}
                      style={{
                        padding: "13px 16px",
                        borderRadius: 10,
                        border: "1px solid #CBD5E1",
                        background: copiedKey ? "#16A34A" : "#F8FAFC",
                        color: copiedKey ? "#FFFFFF" : "#0F172A",
                        fontWeight: 700,
                        fontSize: 13.5,
                        cursor: "pointer",
                      }}
                    >
                      {copiedKey ? "✓ Chave Copiada!" : "Copiar Chave Aleatória"}
                    </button>
                  </div>

                  <div
                    style={{
                      background: "#F8FAFC",
                      borderRadius: 12,
                      padding: "14px 16px",
                      fontSize: 12.5,
                      color: "#475569",
                      marginBottom: 16,
                      lineHeight: 1.55,
                    }}
                  >
                    <div>
                      <strong>Chave PIX:</strong>{" "}
                      <span style={{ fontFamily: "monospace", wordBreak: "break-all" }}>
                        {PIX_KEY}
                      </span>
                    </div>
                    <div style={{ marginTop: 6 }}>
                      1. Abra o aplicativo do seu banco e escolha <strong>PIX Copia e Cola</strong>{" "}
                      ou <strong>Ler QR Code</strong>.
                      <br />
                      2. Confira o valor exato de <strong>{formatBRL(grandTotal)}</strong> e
                      confirme o pagamento.
                      <br />
                      3. Envie o comprovante no Telegram oficial para liberação imediata do rastreio.
                    </div>
                  </div>

                  <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                    <a
                      href="https://t.me/yuminnk"
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        flex: 1,
                        textAlign: "center",
                        padding: "13px 18px",
                        borderRadius: 12,
                        background: "linear-gradient(135deg, #0088CC 0%, #229ED9 100%)",
                        color: "#FFFFFF",
                        textDecoration: "none",
                        fontWeight: 800,
                        fontSize: 14,
                      }}
                    >
                      Enviar Comprovante no Telegram (@yuminnk)
                    </a>
                    <a
                      href="/profile"
                      style={{
                        padding: "13px 18px",
                        borderRadius: 12,
                        border: "1px solid #CBD5E1",
                        background: "#FFFFFF",
                        color: "#0F172A",
                        textDecoration: "none",
                        fontWeight: 700,
                        fontSize: 14,
                      }}
                    >
                      Ver Meus Pedidos
                    </a>
                  </div>
                </section>
              )}
            </div>

            {/* RIGHT COLUMN: Order Summary & Trust Badges */}
            <aside
              style={{
                background: "#FFFFFF",
                borderRadius: 18,
                border: "1px solid #E2E8F0",
                padding: "24px 22px",
                boxShadow: "0 8px 24px rgba(15,23,42,0.05)",
                position: "sticky",
                top: 20,
              }}
            >
              <h2 style={{ margin: "0 0 16px", fontSize: 18, fontWeight: 800, color: "#0F172A" }}>
                Resumo do Pedido
              </h2>

              <div style={{ display: "grid", gap: 14, marginBottom: 18 }}>
                {items.map((item, idx) => {
                  const lineTotal = item.unitPrice * item.qty + (item.shipExtra || 0);
                  return (
                    <div
                      key={`${item.id}-${idx}`}
                      style={{
                        display: "flex",
                        gap: 12,
                        paddingBottom: 14,
                        borderBottom: "1px solid #F1F5F9",
                      }}
                    >
                      <img
                        src={item.image || "/assets/images/logo_tm.png?v=2"}
                        alt={item.name}
                        style={{
                          width: 64,
                          height: 64,
                          borderRadius: 10,
                          objectFit: "cover",
                          flexShrink: 0,
                          border: "1px solid #E2E8F0",
                        }}
                      />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: 14, color: "#0F172A" }}>
                          {item.name}
                        </div>
                        <div style={{ fontSize: 12, color: "#64748B", marginBottom: 8 }}>
                          {item.shipLabel || "Entrega padrão"}
                        </div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 8,
                          }}
                        >
                          <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                            <button
                              type="button"
                              onClick={() => updateQty(idx, -1)}
                              style={{
                                width: 26,
                                height: 26,
                                borderRadius: 6,
                                border: "1px solid #CBD5E1",
                                background: "#F8FAFC",
                                fontWeight: 700,
                                cursor: "pointer",
                              }}
                            >
                              -
                            </button>
                            <span style={{ fontWeight: 700, fontSize: 13.5 }}>{item.qty}</span>
                            <button
                              type="button"
                              onClick={() => updateQty(idx, 1)}
                              style={{
                                width: 26,
                                height: 26,
                                borderRadius: 6,
                                border: "1px solid #CBD5E1",
                                background: "#F8FAFC",
                                fontWeight: 700,
                                cursor: "pointer",
                              }}
                            >
                              +
                            </button>
                            <button
                              type="button"
                              onClick={() => removeItem(idx)}
                              style={{
                                border: "none",
                                background: "transparent",
                                color: "#DC2626",
                                fontSize: 12,
                                fontWeight: 600,
                                cursor: "pointer",
                                marginLeft: 4,
                              }}
                            >
                              Remover
                            </button>
                          </div>
                          <strong style={{ fontSize: 14.5, color: "#0F172A" }}>
                            {formatBRL(lineTotal)}
                          </strong>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div style={{ display: "grid", gap: 8, fontSize: 14, color: "#475569", marginBottom: 16 }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>Subtotal</span>
                  <span>{formatBRL(subtotal)}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>Frete / Envio</span>
                  <span>{shippingTotal > 0 ? formatBRL(shippingTotal) : "Incluso"}</span>
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    paddingTop: 12,
                    borderTop: "2px solid #F1F5F9",
                    fontSize: 18,
                    fontWeight: 800,
                    color: "#0F172A",
                  }}
                >
                  <span>Total no PIX</span>
                  <span style={{ color: "#16A34A" }}>{formatBRL(grandTotal)}</span>
                </div>
              </div>

              <div
                style={{
                  background: "#F8FAFC",
                  borderRadius: 12,
                  padding: 14,
                  display: "grid",
                  gap: 8,
                  fontSize: 12.5,
                  color: "#475569",
                }}
              >
                <div>🛡️ <strong>Garantia Total de Entrega</strong> — reenvio grátis ou 100% de reembolso via PIX se não chegar</div>
                <div>📦 <strong>Rastreio em até 24h úteis</strong> — embalagem neutra e discreta para todo o Brasil</div>
                <div>⚡ <strong>Pagamento Exclusivo PIX</strong> — liberação instantânea</div>
                <div>
                  💬 <strong>Suporte Direto:</strong>{" "}
                  <a href="/support" style={{ color: "#0088CC", fontWeight: 700 }}>
                    @yuminnk no Telegram
                  </a>
                </div>
              </div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
