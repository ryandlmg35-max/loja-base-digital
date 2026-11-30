# -*- coding: utf-8 -*-
# python3/gen_clone_pages.py — copia public/**/*.html -> src/clone/ e gera src/clone/pages.ts
import os, re, shutil, sys

REPO = sys.argv[1] if len(sys.argv) > 1 else "."
PUB = os.path.join(REPO, "public")
DST = os.path.join(REPO, "src", "clone")

if os.path.isdir(DST):
    shutil.rmtree(DST)
os.makedirs(DST)

entries = []  # (route_key, rel_path, title)
for root, _, files in os.walk(PUB):
    for fn in files:
        if not fn.endswith((".html", ".htm")):
            continue
        src = os.path.join(root, fn)
        rel = os.path.relpath(src, PUB)
        dst = os.path.join(DST, rel)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copy2(src, dst)
        # chave de rota: caminho do arquivo sem /index.html e sem extensao
        key = "/" + rel.replace("\\", "/")
        if key.endswith("/index.html"):
            key = key[: -len("/index.html")]
        elif key.endswith(".html"):
            key = key[: -len(".html")]
        if key == "":
            key = "/tormart-home"
        with open(src, "rb") as f:
            data = f.read()
        try:
            txt = data.decode("utf-8")
        except UnicodeDecodeError:
            txt = data.decode("latin-1")
        m = re.search(r"<title>([\s\S]*?)</title>", txt, re.I)
        title = re.sub(r"\s+", " ", m.group(1)).strip() if m else "Dead Presidents"
        title = title.replace("\\", "\\\\").replace('"', '\\"')
        entries.append((key, rel.replace("\\", "/"), title))

entries.sort()
lines = [
    "// AUTO-GERADO por scripts/gen-clone-pages.py — nao editar manualmente",
    "",
]
for i, (_, rel, _) in enumerate(entries):
    lines.append(f'import h{i} from "./{rel}?raw";')
lines.append("")
lines.append("export interface ClonePage { html: string; title: string }")
lines.append("")
lines.append("const entries: Array<[string, ClonePage]> = [")
for i, (key, _, title) in enumerate(entries):
    lines.append(f'  ["{key}", {{ html: h{i}, title: "{title}" }}],')
lines.append("];")
lines.append("")
lines.append("export const PAGES: Record<string, ClonePage> = Object.fromEntries(entries);")
lines.append("")
lines.append("export function lookupPage(pathname: string): ClonePage | undefined {")
lines.append('  let p = pathname.split("?")[0].split("#")[0];')
lines.append("  try { p = decodeURIComponent(p); } catch { /* mantem cru */ }")
lines.append('  p = "/" + p.replace(/^\\/+/, "").replace(/\\/+$/, "");')
lines.append('  if (p === "/") return undefined;')
lines.append("  return PAGES[p];")
lines.append("}")
lines.append("")

with open(os.path.join(DST, "pages.ts"), "w", encoding="utf-8", newline="\n") as f:
    f.write("\n".join(lines))

print(f"[+] {len(entries)} paginas -> src/clone/ + pages.ts")
for key, _, _ in entries:
    print(f"    {key}")
