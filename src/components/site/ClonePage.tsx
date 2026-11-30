import { useEffect, useRef } from "react";

/**
 * Renderiza uma pagina HTML clonada dentro da rota do app.
 * - dangerouslySetInnerHTML injeta o documento completo.
 * - Depois da hidratacao, os <script> injetados sao recriados no DOM
 *   (innerHTML nao executa scripts) para restaurar o comportamento original
 *   do site (menu, videos, polling de mensagens).
 */
export function ClonePage({ html }: { html: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const scripts = Array.from(el.querySelectorAll("script"));
    for (const old of scripts) {
      const s = document.createElement("script");
      for (const attr of Array.from(old.attributes)) {
        s.setAttribute(attr.name, attr.value);
      }
      if (!old.getAttribute("src")) {
        s.textContent = old.textContent;
      }
      old.replaceWith(s);
    }
  }, [html]);

  return <div ref={ref} dangerouslySetInnerHTML={{ __html: html }} />;
}
