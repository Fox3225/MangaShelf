import { fixedPage } from "./fixed";
import { call, read, url } from "./native";
import {
  basename,
  list,
  natural,
  parsed,
  uid,
  type Source,
  type Props,
  reflow,
} from "./model";
import * as pdf from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
pdf.GlobalWorkerOptions.workerSrc = worker;
const picture = /\.(jpg|jpeg|png|webp)$/i;
const decoder = new TextDecoder();
async function xml(s: Source, name: string) {
  const raw = decoder.decode(await read(s.path, name));
  if (/<!ENTITY/i.test(raw))
    throw Error("Entidades XML externas não são permitidas");
  const doc = new DOMParser().parseFromString(
    raw.replace(/&nbsp;/g, "&#160;"),
    "application/xml",
  );
  if (doc.getElementsByTagName("parsererror").length)
    throw Error("XML inválido em " + name);
  return doc;
}
const nodes = (d: Document | Element, tag: string) => [
  ...d.getElementsByTagNameNS("*", tag),
];
const attr = (e: Element | undefined, a: string) => e?.getAttribute(a) || "";
const text = (d: Document, tag: string) =>
  nodes(d, tag)[0]?.textContent?.trim() || "";
function relative(from: string, href: string) {
  if (!href || /^[a-z]+:|^[/\\]/i.test(href)) return "";
  const segments = from.split("/");
  segments.pop();
  for (const p of decodeURIComponent(href.split(/[?#]/)[0]).split("/")) {
    if (p === "..") {
      if (!segments.length) return "";
      segments.pop();
    } else if (p && p !== ".") segments.push(p);
  }
  return segments.join("/");
}
async function epub(s: Source, meta: Props) {
  const root = attr(
    nodes(await xml(s, "META-INF/container.xml"), "rootfile")[0],
    "full-path",
  );
  if (!root) throw Error("EPUB sem pacote OPF");
  if (s.names.includes("META-INF/encryption.xml")) {
    const doc = await xml(s, "META-INF/encryption.xml");
    if (
      nodes(doc, "EncryptionMethod").some(
        (e) => !/embedding|obfuscation/i.test(attr(e, "Algorithm")),
      )
    )
      throw Error("EPUB protegido por DRM. Não é possível acessar o conteúdo.");
  }
  const opf = await xml(s, root),
    items = nodes(opf, "item"),
    metas = nodes(opf, "meta");
  const path = (e?: Element) => relative(root, attr(e, "href"));
  const byId = (id: string) => items.find((i) => attr(i, "id") === id);
  const spine = nodes(opf, "spine")[0];
  if (!spine) throw Error("EPUB sem sequência de leitura");
  s.pages = nodes(spine, "itemref")
    .filter((e) => attr(e, "linear") !== "no")
    .map((e) => path(byId(attr(e, "idref"))))
    .filter(Boolean);
  s.fixed =
    metas.some(
      (e) =>
        attr(e, "property") === "rendition:layout" &&
        e.textContent?.trim() === "pre-paginated",
    ) ||
    nodes(spine, "itemref").some((e) =>
      attr(e, "properties").includes("layout-pre-paginated"),
    );
  s.cover = path(
    items.find((e) => attr(e, "properties").includes("cover-image")) ||
      byId(
        attr(
          metas.find((e) => attr(e, "name") === "cover"),
          "content",
        ),
      ),
  );
  meta.authors = nodes(opf, "creator")
    .map((n) => n.textContent || "")
    .filter(Boolean);
  meta.summary = text(opf, "description");
  meta.language = text(opf, "language");
  meta.publisher = text(opf, "publisher");
  const nav = path(
    items.find((e) => attr(e, "properties").split(" ").includes("nav")) ||
      byId(attr(spine, "toc")),
  );
  if (nav) {
    try {
      const doc = await xml(s, nav);
      s.toc = [];
      for (const n of [...nodes(doc, "a"), ...nodes(doc, "navPoint")]) {
        const p = relative(
          nav,
          attr(n, "href") || attr(nodes(n, "content")[0], "src"),
        );
        const index = s.pages.indexOf(p);
        if (index >= 0)
          s.toc.push([
            (nodes(n, "text")[0] || n).textContent?.trim() || basename(p),
            index,
          ]);
      }
    } catch {
      /* O sumário é opcional. */
    }
  }
  return text(opf, "title");
}
export type Block = { text?: string; img?: string; tag: string; style?: Props };
export async function blocks(s: Source, index: number) {
  const page = s.pages[index],
    out: Block[] = [];
  if (picture.test(page)) return [{ img: page, tag: "img" }] as Block[];
  const doc = await xml(s, page);
  function walk(e: Element) {
    const tag = e.localName.toLowerCase();
    if (
      [
        "script",
        "style",
        "iframe",
        "object",
        "embed",
        "audio",
        "video",
        "head",
        "form",
        "link",
      ].includes(tag)
    )
      return;
    if (["image", "img"].includes(tag)) {
      const img = relative(
        page,
        attr(e, "src") || attr(e, "href") || attr(e, "xlink:href"),
      );
      if (picture.test(img) && s.names.includes(img)) out.push({ img, tag });
      return;
    }
    let buf = "";
    const emit = () => {
      if (buf.trim()) out.push({ tag, text: buf.trim() });
      buf = "";
    };
    for (const child of e.childNodes) {
      if (child.nodeType === 3) buf += child.textContent;
      else if (child instanceof Element) {
        if (
          /^(span|em|i|strong|b|a|small|ruby|sup|sub)$/i.test(
            child.localName,
          ) &&
          !child.querySelector("img,image,script,style")
        )
          buf += child.textContent;
        else {
          emit();
          walk(child);
        }
      }
    }
    emit();
  }
  walk(nodes(doc, "body")[0] || doc.documentElement);
  if (!out.length) throw Error("Trecho vazio ou com recursos não compatíveis");
  return out;
}
let openDocs = new Map<string, Promise<pdf.PDFDocumentProxy>>();
async function openPdf(s: Source) {
  const size = 512 * 1024;
  const range = new pdf.PDFDataRangeTransport(
    s.size,
    new Uint8Array(await read(s.path, "", 0, size)),
  );
  range.requestDataRange = (start, end) => {
    void (async () => {
      for (let p = start; p < end; p += size) {
        const chunk = await read(s.path, "", p, Math.min(size, end - p));
        range.onDataRange(p, new Uint8Array(chunk));
      }
    })().catch(() => void task.destroy());
  };
  const base = new URL("/", location.href).href;
  const task = pdf.getDocument({
    range,
    rangeChunkSize: size,
    disableAutoFetch: true,
    disableStream: true,
    enableXfa: false,
    stopAtErrors: true,
    cMapUrl: base + "cmaps/",
    standardFontDataUrl: base + "standard_fonts/",
    wasmUrl: base + "wasm/",
    iccUrl: base + "iccs/",
    maxImageSize: 64000000,
  });
  return task.promise;
}
function documentFor(s: Source) {
  if (!openDocs.has(s.id)) openDocs.set(s.id, openPdf(s));
  return openDocs.get(s.id)!;
}
export function release(s: Source) {
  const d = openDocs.get(s.id);
  openDocs.delete(s.id);
  d?.then((x) => x.loadingTask.destroy()).catch(() => {});
}
async function pictureUrl(s: Source, index: number, width: number) {
  if (s.format === "PDF") {
    const doc = await documentFor(s),
      page = await doc.getPage(index + 1),
      base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({
      scale: Math.min(
        width / base.width,
        Math.sqrt(16000000 / (base.width * base.height)),
      ),
    });
    const canvas = document.createElement("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({
      canvas,
      viewport,
      annotationMode: pdf.AnnotationMode.DISABLE,
    }).promise;
    page.cleanup();
    return blobUrl(canvas);
  }
  let name = s.pages[index];
  if (s.format === "EPUB" && !picture.test(name)) {
    if (s.fixed) {
      const fixed = await fixedPage(s, await xml(s, name), name, relative);
      if (fixed) return fixed;
    }
    const parts = await blocks(s, index);
    const img = parts.find((b) => b.img)?.img;
    if (!img) {
      const canvas = document.createElement("canvas");
      canvas.width = 760;
      canvas.height = 1140;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#f8f1e3";
      ctx.fillRect(0, 0, 760, 1140);
      ctx.fillStyle = "#221e30";
      ctx.font = "26px Georgia";
      let y = 78;
      for (const b of parts) {
        let line = "";
        for (const word of (b.text || "").split(/\s+/)) {
          if (ctx.measureText(line + word).width > 630) {
            ctx.fillText(line, 58, y);
            y += 38;
            line = "";
          }
          line += word + " ";
          if (y > 1090) break;
        }
        ctx.fillText(line, 58, y);
        y += 64;
        if (y > 1090) break;
      }
      return blobUrl(canvas);
    }
    name = img;
  }
  return url(await read(s.path, name));
}
function blobUrl(canvas: HTMLCanvasElement) {
  return new Promise<string>((resolve, reject) =>
    canvas.toBlob(
      (b) =>
        b
          ? resolve(URL.createObjectURL(b))
          : reject(Error("Imagem grande demais")),
      "image/jpeg",
      0.95,
    ),
  );
}
export async function imageAt(
  s: Source,
  index: number,
  width = 1900,
  crop = false,
) {
  const src = await pictureUrl(s, index, width);
  if (!crop) return src;
  try {
    const img = await decode(src);
    const c = document.createElement("canvas");
    c.width = 240;
    c.height = Math.min(1800, Math.round((img.height * 240) / img.width));
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const pixels = ctx.getImageData(0, 0, c.width, c.height).data;
    let x = c.width,
      y = c.height,
      r = 0,
      b = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (
        pixels[i] + pixels[i + 1] + pixels[i + 2] < 699 &&
        pixels[i + 3] > 100
      ) {
        let a = (i / 4) % c.width,
          t = Math.floor(i / 4 / c.width);
        x = Math.min(a, x);
        y = Math.min(t, y);
        r = Math.max(r, a);
        b = Math.max(b, t);
      }
    }
    if (r <= x || b <= y || img.width * img.height > 32000000) return src;
    const sx = img.width / c.width,
      sy = img.height / c.height;
    c.width = (r - x + 1) * sx;
    c.height = (b - y + 1) * sy;
    ctx.drawImage(img, -x * sx, -y * sy);
    const result = await blobUrl(c);
    URL.revokeObjectURL(src);
    return result;
  } catch {
    return src;
  }
}
export async function decode(src: string) {
  const i = new Image();
  i.src = src;
  await i.decode();
  return i;
}
export async function resize(src: string, width = 680) {
  const img = await decode(src),
    c = document.createElement("canvas"),
    scale = Math.min(1, width / img.width, (width * 2) / img.height);
  c.width = Math.max(1, img.width * scale);
  c.height = Math.max(1, img.height * scale);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.88);
}
export async function pickArt() {
  const path = await call("photo");
  if (!path) return;
  const u = url(await read(path));
  try {
    return await resize(u, 1560);
  } finally {
    URL.revokeObjectURL(u);
  }
}
export async function cover(s: Source) {
  for (let i = s.cover ? -1 : 0; i < Math.min(8, s.pages.length); i++) {
    let u = "";
    try {
      u =
        i === -1 ? url(await read(s.path, s.cover)) : await imageAt(s, i, 760);
      const data = await resize(u);
      await call("thumbnail", { id: s.id, data: data.split(",")[1] });
      return data;
    } catch (e) {
      if (i === Math.min(8, s.pages.length) - 1)
        throw Error("Não foi possível ler a capa. " + String(e));
    } finally {
      if (u) URL.revokeObjectURL(u);
    }
  }
  throw Error("Nenhuma página legível");
}
export type Candidate = {
  src: Source;
  title: string;
  kind: string;
  num: string;
  meta: Props;
  skip?: boolean;
};
export async function analyze(
  path: string,
  stamp = "",
  id: string = uid(),
): Promise<Candidate | null> {
  const s: Source = await call("inspect", { path, stamp });
  if (!s) return null;
  s.id = id;
  const parsedName = parsed(path, s.format === "Pasta"),
    meta: Props = {};
  let title = "";
  try {
    if (s.format === "PDF") {
      const doc = await documentFor(s);
      s.pages = Array.from({ length: doc.numPages }, (_, i) => String(i + 1));
      const info = (await doc.getMetadata()).info as Props;
      title = info.Title;
      meta.authors = list(info.Author || "");
      const outline = await doc.getOutline().catch(() => null);
      s.toc = [];
      for (const item of outline || []) {
        try {
          let d =
            typeof item.dest === "string"
              ? await doc.getDestination(item.dest)
              : item.dest;
          if (d) s.toc.push([item.title, await doc.getPageIndex(d[0])]);
        } catch {}
      }
    } else if (s.format === "EPUB") title = await epub(s, meta);
    else {
      s.pages = s.names.filter((n) => picture.test(n)).sort(natural);
      const info = s.names.find((n) => /^comicinfo\.xml$/i.test(basename(n)));
      if (info) {
        try {
          const d = await xml(s, info);
          title = text(d, "Series") || text(d, "Title");
          meta.authors = list(text(d, "Writer"));
          meta.artists = list(text(d, "Penciller"));
          meta.genres = list(text(d, "Genre"));
          meta.tags = list(text(d, "Tags"));
          meta.summary = text(d, "Summary");
          meta.publisher = text(d, "Publisher");
          meta.year = text(d, "Year");
          if (text(d, "Number")) {
            parsedName.kind = "Volume";
            parsedName.num = text(d, "Number");
          }
          s.cover =
            s.pages[
              Number(
                attr(
                  nodes(d, "Page").find(
                    (e) => attr(e, "Type") === "FrontCover",
                  ),
                  "Image",
                ) || 0,
              )
            ];
        } catch {}
      }
    }
    if (!s.pages.length) throw Error("Não há páginas compatíveis");
    if (reflow(s)) await blocks(s, 0);
    await cover(s);
    return {
      ...parsedName,
      title:
        parsedName.kind === "Avulso" && title
          ? title
          : parsedName.title || title,
      src: s,
      meta,
    };
  } finally {
    release(s);
  }
}
