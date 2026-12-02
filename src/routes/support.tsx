import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { NO_AUTO_ACTIVE_CLASS } from "@/components/site/link";

const TELEGRAM_HANDLE = "@yuminnk";
const TELEGRAM_URL = "https://t.me/yuminnk";

export const Route = createFileRoute("/support")({
  head: () => ({
    meta: [
      { title: "Suporte Oficial | Dead Presidents Brasil" },
      {
        name: "description",
        content: "Atendimento direto e sigiloso pelo Telegram oficial @yuminnk.",
      },
    ],
  }),
  component: SupportPage,
});

function TelegramIcon({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      style={{ display: "inline-block", verticalAlign: "middle", flexShrink: 0 }}
    >
      <path
        d="M21.944 4.112a1.25 1.25 0 0 0-1.335-.193L2.86 11.17a1.25 1.25 0 0 0 .08 2.345l4.46 1.49 1.72 5.29a1.15 1.15 0 0 0 1.94.43l2.49-2.55 4.49 3.31a1.3 1.3 0 0 0 2.04-.78l2.24-15.17a1.25 1.25 0 0 0-.376-1.423ZM9.74 14.43l-.62 3.31-1.08-3.32 9.48-6.44-7.78 6.45Z"
        fill="currentColor"
      />
    </svg>
  );
}

function SupportPage() {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(TELEGRAM_HANDLE);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "linear-gradient(180deg, #170E21 0%, #1F132E 42%, #F4F5F7 42%, #F4F5F7 100%)",
        fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        padding: "0 16px 64px",
      }}
    >
      <header
        style={{
          maxWidth: 1080,
          margin: "0 auto",
          padding: "18px 0",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
        }}
      >
        <a
          href="/dead-presidents/"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 12,
            textDecoration: "none",
            color: "#FFFFFF",
            fontWeight: 800,
            fontSize: 16,
          }}
        >
          <img
            src="/assets/images/logo_tm.png?v=2"
            alt="Dead Presidents Brasil"
            style={{ width: 46, height: 46, borderRadius: "50%", display: "block" }}
          />
          <span>Dead Presidents Brasil</span>
        </a>
        <a
          href="/dead-presidents/"
          style={{
            color: "#E2E8F0",
            textDecoration: "none",
            fontSize: 14,
            fontWeight: 600,
            padding: "8px 14px",
            borderRadius: 999,
            border: "1px solid rgba(255,255,255,0.18)",
          }}
        >
          Voltar para a Loja
        </a>
      </header>

      <main style={{ maxWidth: 680, margin: "28px auto 0" }}>
        <section
          style={{
            background: "#FFFFFF",
            borderRadius: 20,
            border: "1px solid #E5E7EB",
            boxShadow: "0 20px 50px rgba(23, 14, 33, 0.16)",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              background: "linear-gradient(135deg, #0088CC 0%, #229ED9 100%)",
              padding: "36px 28px 32px",
              textAlign: "center",
              color: "#FFFFFF",
            }}
          >
            <div
              style={{
                width: 72,
                height: 72,
                margin: "0 auto 16px",
                borderRadius: "50%",
                background: "rgba(255, 255, 255, 0.18)",
                border: "2px solid rgba(255, 255, 255, 0.4)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 8px 24px rgba(0,0,0,0.15)",
              }}
            >
              <TelegramIcon size={36} />
            </div>

            <span
              style={{
                display: "inline-block",
                padding: "4px 12px",
                borderRadius: 999,
                background: "rgba(255,255,255,0.2)",
                fontSize: 12,
                fontWeight: 700,
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                marginBottom: 12,
              }}
            >
              Atendimento Online
            </span>

            <h1
              style={{
                margin: "0 0 10px",
                fontSize: 28,
                fontWeight: 800,
                lineHeight: 1.2,
                color: "#FFFFFF",
              }}
            >
              Suporte Direto no Telegram
            </h1>

            <p
              style={{
                margin: "0 auto",
                maxWidth: 460,
                fontSize: 15,
                lineHeight: 1.55,
                color: "rgba(255,255,255,0.92)",
              }}
            >
              Fale diretamente com nossa equipe para tirar dúvidas sobre pedidos, envios, prazos ou
              pagamentos — atendimento rápido e 100% sigiloso.
            </p>
          </div>

          <div style={{ padding: "32px 28px 36px", textAlign: "center" }}>
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 10,
                background: "#F1F5F9",
                border: "1px solid #CBD5E1",
                borderRadius: 12,
                padding: "10px 18px",
                marginBottom: 22,
              }}
            >
              <span style={{ fontSize: 13, color: "#64748B", fontWeight: 600 }}>
                Telegram Oficial:
              </span>
              <strong style={{ fontSize: 18, color: "#0F172A", letterSpacing: "0.01em" }}>
                {TELEGRAM_HANDLE}
              </strong>
            </div>

            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "center",
                gap: 12,
                marginBottom: 28,
              }}
            >
              <a
                href={TELEGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 10,
                  background: "linear-gradient(135deg, #0088CC 0%, #229ED9 100%)",
                  color: "#FFFFFF",
                  textDecoration: "none",
                  fontWeight: 700,
                  fontSize: 16,
                  padding: "14px 28px",
                  borderRadius: 12,
                  boxShadow: "0 8px 20px rgba(0, 136, 204, 0.35)",
                }}
              >
                <TelegramIcon size={20} />
                <span>Abrir Conversa no Telegram</span>
              </a>

              <button
                type="button"
                onClick={handleCopy}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: copied ? "#16A34A" : "#F8FAFC",
                  color: copied ? "#FFFFFF" : "#0F172A",
                  border: copied ? "1px solid #16A34A" : "1px solid #CBD5E1",
                  fontWeight: 700,
                  fontSize: 14,
                  padding: "14px 20px",
                  borderRadius: 12,
                  cursor: "pointer",
                }}
              >
                {copied ? "Copiado! @yuminnk" : "Copiar @yuminnk"}
              </button>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
                gap: 12,
                textAlign: "left",
                marginBottom: 24,
              }}
            >
              <div
                style={{
                  background: "#F8FAFC",
                  border: "1px solid #E2E8F0",
                  borderRadius: 12,
                  padding: 14,
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 14, color: "#0F172A", marginBottom: 4 }}>
                  Resposta Rápida
                </div>
                <div style={{ fontSize: 13, color: "#475569", lineHeight: 1.45 }}>
                  Suporte ativo todos os dias direto pelo chat do Telegram.
                </div>
              </div>
              <div
                style={{
                  background: "#F8FAFC",
                  border: "1px solid #E2E8F0",
                  borderRadius: 12,
                  padding: 14,
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 14, color: "#0F172A", marginBottom: 4 }}>
                  100% Sigiloso
                </div>
                <div style={{ fontSize: 13, color: "#475569", lineHeight: 1.45 }}>
                  Conversa privada e criptografada direto com o suporte oficial.
                </div>
              </div>
              <div
                style={{
                  background: "#F8FAFC",
                  border: "1px solid #E2E8F0",
                  borderRadius: 12,
                  padding: 14,
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 14, color: "#0F172A", marginBottom: 4 }}>
                  Pedidos &amp; Envios
                </div>
                <div style={{ fontSize: 13, color: "#475569", lineHeight: 1.45 }}>
                  Acompanhamento completo de rastreio e entrega no Brasil.
                </div>
              </div>
            </div>

            <div style={{ fontSize: 13.5, color: "#64748B" }}>
              Dúvidas comuns? Veja também as{" "}
              <Link
                {...NO_AUTO_ACTIVE_CLASS}
                to="/faq"
                style={{ color: "#0088CC", fontWeight: 700, textDecoration: "none" }}
              >
                Perguntas Frequentes
              </Link>
              .
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
