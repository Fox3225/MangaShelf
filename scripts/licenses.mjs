import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
const metadata = JSON.parse(
  execFileSync(
    "cargo",
    [
      "metadata",
      "--locked",
      "--format-version",
      "1",
      "--filter-platform",
      "x86_64-pc-windows-msvc",
      "--manifest-path",
      "src-tauri/Cargo.toml",
    ],
    { maxBuffer: 12e6 },
  ),
);
const texts = new Map(),
  rows = [];
function add(dir, label, license, url) {
  const files = readdirSync(dir, { withFileTypes: true }).filter(
    (e) =>
      e.isFile() && /^(license|licence|notice|copying|unlicense)/i.test(e.name),
  );
  const ids = files.map((file) => {
    const text = readFileSync(join(dir, file.name), "utf8")
      .trim()
      .replaceAll("\r", "");
    if (!texts.has(text)) texts.set(text, texts.size + 1);
    return "[" + texts.get(text) + "]";
  });
  rows.push([label, license, url, ids.join(" ")].join("    "));
}
for (const p of metadata.packages)
  if (p.source)
    add(
      p.name.startsWith("webview2-com")
        ? "scripts/webview2"
        : dirname(
            metadata.packages.find(
              (q) =>
                q.name ===
                ({ "alloc-stdlib": "alloc-no-stdlib", selectors: "cssparser" }[
                  p.name
                ] || p.name),
            ).manifest_path,
          ),
      p.name + " " + p.version,
      p.license,
      "https://crates.io/crates/" + p.name + "/" + p.version + "/download",
    );
for (const mod of [
  "@fontsource-variable/manrope",
  "@tanstack/react-virtual",
  "@tanstack/virtual-core",
  "react",
  "react-dom",
  "scheduler",
  "lucide-react",
  "@tauri-apps/api",
  "pdfjs-dist",
  "tailwindcss",
]) {
  const dir = "node_modules/" + mod,
    p = JSON.parse(readFileSync(dir + "/package.json", "utf8"));
  add(
    dir,
    p.name + " " + p.version,
    p.license,
    "https://www.npmjs.com/package/" + mod + "/v/" + p.version,
  );
}
for (const k of ["standard_fonts", "cmaps", "wasm", "iccs"])
  add(
    "node_modules/pdfjs-dist/" + k,
    "PDF.js " + k,
    "Consultar avisos",
    "https://github.com/mozilla/pdf.js",
  );
writeFileSync(
  "public/LICENCAS.txt",
  "MangaShelf — componentes de terceiros e ferramentas de compilação\n\nOs endereços indicam onde obter o código-fonte das versões originais. Os componentes MPL-2.0 são utilizados sem alteração. Os avisos estão agrupados por número. SQLite é de domínio público. O WebView2 é um componente do sistema, com termos da Microsoft.\n\n" +
    rows.join("\n") +
    "\n\n" +
    Array.from(texts, ([text, id]) => "[" + id + "]\n" + text).join("\n\n"),
);
console.log(
  rows.length,
  "componentes e grupos;",
  texts.size,
  "avisos distintos.",
);
console.log(
  "Conferir sem licença local:",
  rows
    .filter((s) => !s.includes("["))
    .map((s) => s.split(" ")[0])
    .join(", "),
);
