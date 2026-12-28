import type { Source } from "./model";
import { read } from "./native";

// Somente geometria e tipografia. O documento original nunca é inserido na janela.
const properties =
  /^(?:position|display|box-sizing|float|z-index|writing-mode|overflow|top|left|bottom|right|width|height|max-width|max-height|color|background-color|font(?:-size|-family|-style|-weight)?|line-height|text-align|letter-spacing|white-space|object-fit|transform(?:-origin)?|opacity|margin(?:-\w+)?|padding(?:-\w+)?)$/i;
function rules(raw: string) {
  return raw
    .split(";")
    .filter((part) => {
      const [name, value] = part.split(":");
      return (
        value &&
        properties.test(name.trim()) &&
        !/url|expression|[\\@{}<>]/i.test(value)
      );
    })
    .join(";");
}
function sheet(raw: string) {
  return Array.from(raw.matchAll(/([^{}]+)\{([^{}]*)\}/g))
    .map((m) =>
      /^[\w. #,*:>\-+\s]+$/.test(m[1]) ? m[1] + "{" + rules(m[2]) + "}" : "",
    )
    .join("\n");
}
function toData(data: ArrayBuffer, mime: string) {
  return new Promise<string>((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(new Blob([data], { type: mime }));
  });
}
export async function fixedPage(
  s: Source,
  doc: Document,
  file: string,
  resolve: (from: string, href: string) => string,
) {
  const viewport =
    doc.querySelector("meta[name=viewport]")?.getAttribute("content") || "";
  const svg = doc.querySelector("svg"),
    view = svg
      ?.getAttribute("viewBox")
      ?.split(/[\s,]+/)
      .map(Number);
  const width = Number(viewport.match(/width\s*=\s*(\d+)/i)?.[1] || view?.[2]);
  const height = Number(
    viewport.match(/height\s*=\s*(\d+)/i)?.[1] || view?.[3],
  );
  if (!(width > 0 && height > 0 && width * height <= 32000000)) return;
  const x = "http://www.w3.org/1999/xhtml",
    ns = "http://www.w3.org/2000/svg";
  const root = document.createElementNS(ns, "svg");
  root.setAttribute("width", String(width));
  root.setAttribute("height", String(height));
  root.setAttribute("viewBox", "0 0 " + width + " " + height);
  const box = document.createElementNS(ns, "foreignObject");
  box.setAttribute("width", "100%");
  box.setAttribute("height", "100%");
  root.append(box);
  const container = document.createElementNS(x, "div");
  container.setAttribute(
    "style",
    "width:100%;height:100%;background:white;position:relative;overflow:hidden",
  );
  box.append(container);
  const css = document.createElementNS(x, "style");
  css.textContent =
    "img{max-width:100%} " +
    [...doc.querySelectorAll("style")]
      .map((e) => sheet(e.textContent || ""))
      .join("\n");
  for (const link of [...doc.querySelectorAll("link[rel=stylesheet]")].slice(
    0,
    10,
  )) {
    const name = resolve(file, link.getAttribute("href") || "");
    if (name.endsWith(".css") && s.names.includes(name))
      css.textContent += sheet(
        new TextDecoder().decode(await read(s.path, name)).slice(0, 500000),
      );
  }
  container.append(css);
  let total = 0,
    count = 0;
  async function append(target: Element, source: Node) {
    if (++count > 10000) throw Error("Página EPUB complexa demais");
    if (source.nodeType === 3) {
      target.append(document.createTextNode(source.textContent || ""));
      return;
    }
    if (!(source instanceof Element)) return;
    const tag = source.localName.toLowerCase();
    if (
      !/^(html|body|div|a|p|main|article|section|span|ruby|rt|em|strong|i|b|small|br|h[1-6]|img|image|svg|figure|figcaption|sup|sub|ol|ul|li|table|tbody|tr|td)$/.test(
        tag,
      )
    )
      return;
    const el = document.createElementNS(
      x,
      tag === "image" ? "img" : /^(body|a|svg|html)$/.test(tag) ? "div" : tag,
    );
    for (const key of ["id", "class"])
      if (source.hasAttribute(key))
        el.setAttribute(key, source.getAttribute(key)!);
    let style = rules(source.getAttribute("style") || "");
    if (tag === "image" || tag === "img") {
      const name = resolve(
        file,
        source.getAttribute("src") ||
          source.getAttribute("href") ||
          source.getAttribute("xlink:href") ||
          "",
      );
      if (!/\.(png|jpe?g|webp)$/i.test(name) || !s.names.includes(name)) return;
      const data = await read(s.path, name);
      total += data.byteLength;
      if (total > 96 * 1024 * 1024) throw Error("Página EPUB grande demais");
      el.setAttribute(
        "src",
        await toData(
          data,
          "image/" +
            name.split(".").at(-1)!.toLowerCase().replace("jpg", "jpeg"),
        ),
      );
      if (tag === "image")
        style +=
          ";position:absolute;left:" +
          (parseFloat(source.getAttribute("x") || "0") || 0) +
          "px;top:" +
          (parseFloat(source.getAttribute("y") || "0") || 0) +
          "px;";
      for (const key of ["width", "height"]) {
        const v = source.getAttribute(key) || "";
        if (/^\d+%?$/.test(v))
          style += ";" + key + ":" + v + (v.endsWith("%") ? "" : "px");
      }
    }
    el.setAttribute("style", style);
    target.append(el);
    for (const child of source.childNodes) await append(el, child);
  }
  await append(container, doc.querySelector("body") || doc.documentElement);
  if (
    !container.querySelector("img") &&
    !container.lastElementChild?.textContent?.trim()
  )
    return;
  return URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(root)], {
      type: "image/svg+xml",
    }),
  );
}
