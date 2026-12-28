export type Source = {
  id: string;
  path: string;
  format: string;
  hash: string;
  stamp: string;
  size: number;
  names: string[];
  pages: string[];
  manual?: boolean;
  fixed?: boolean;
  cover?: string;
  toc?: [string, number][];
  error?: string;
};
export type Note = {
  page: number;
  offset: number;
  anchor?: string;
  text: string;
  type: string;
};
export type Unit = {
  id: string;
  kind: string;
  num: string;
  volume?: string;
  src: Source;
  page: number;
  offset: number;
  anchor?: string;
  last: number;
  done: boolean;
  notes: Note[];
  art?: string;
  ratio?: number;
};
export type Work = {
  id: string;
  title: string;
  units: Unit[];
  authors: string[];
  artists: string[];
  tags: string[];
  genres: string[];
  collections: string[];
  status: string;
  added: number;
  fav: boolean;
  deleted?: boolean;
  rating?: number;
  cover?: string;
  bg?: string;
  type?: string;
  prefs?: Props;
  [key: string]: any;
};
export type Props = Record<string, any>;
export type Catalog = { works: Work[]; meta: Props; version: number };
export const uid = () => crypto.randomUUID();
export const statuses = [
  "Lendo",
  "Quero ler",
  "Concluídos",
  "Pausados",
  "Abandonados",
  "Não iniciados",
];
export const types = ["Mangá", "Manhwa", "Manhua", "HQ", "Livro"];
export const imageArchives = ["CBZ", "CBR", "ZIP", "RAR"];
export const formats = ["PDF", ...imageArchives, "EPUB", "Pasta"];
export const fields: Record<string, string> = {
  title: "Título",
  original: "Título original",
  aliases: "Títulos alternativos",
  type: "Tipo",
  country: "País",
  language: "Idioma",
  year: "Ano",
  authors: "Autores",
  artists: "Artistas",
  publisher: "Editora",
  translator: "Tradutor",
  group: "Grupo de tradução",
  genres: "Gêneros",
  tags: "Tags",
  collections: "Coleções",
  age: "Classificação indicativa",
  publication: "Publicação",
  status: "Leitura",
  rating: "Avaliação",
  start: "Início",
  end: "Conclusão",
  notes: "Observações pessoais",
  summary: "Sinopse",
  volumes: "Total de volumes",
  chapters: "Total de capítulos",
  link: "Referência",
};
export const multi = ["tags", "authors", "artists", "genres", "collections"];
export const list = (s: string) => [
  ...new Set(
    s
      .split(/[,;]/)
      .map((v) => v.trim())
      .filter(Boolean),
  ),
];
export const fold = (s: any) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .trim()
    .toLowerCase();
export const natural = (a: string, b: string) =>
  a.localeCompare(b, "pt-BR", { numeric: true, sensitivity: "base" });
export const basename = (s: string) => s.split(/[\\/]/).pop()!;
export const parent = (s: string) => s.replace(/[\\/][^\\/]+$/, "");
export const today = (t = Date.now()) =>
  new Date(t - new Date(t).getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
export const unique = (a: string[]) => [...new Set(a.filter(Boolean))];
export const pathKey = (path: string) =>
  path.replace(/\//g, "\\").replace(/\\+$/, "").toLowerCase();

// A lixeira guarda obras. Quando só uma parte sai, separe-a com os IDs
// originais das unidades para manter as notas e o histórico recuperáveis.
export function trashMissing(works: Work[], meta: Props, paths: string[]) {
  const keys = new Set(paths.map(pathKey));
  const changed: Work[] = [];
  const moved = new Map<string, string>();
  for (const w of works) {
    if (w.deleted) continue;
    const removed = w.units.filter((u) => keys.has(pathKey(u.src.path)));
    if (!removed.length) continue;
    if (removed.length === w.units.length) {
      changed.push({ ...w, deleted: true });
    } else {
      const id = uid();
      for (const unit of removed) moved.set(unit.id, id);
      changed.push(
        { ...w, units: w.units.filter((u) => !moved.has(u.id)) },
        { ...w, id, units: removed, deleted: true },
      );
    }
  }
  const watch = meta.settings.watch.filter(
    (p: string) => !keys.has(pathKey(p)),
  );
  const history = meta.history.map((entry: Props) =>
    moved.has(entry.unit) ? { ...entry, id: moved.get(entry.unit) } : entry,
  );
  return {
    changed,
    meta: { ...meta, history, settings: { ...meta.settings, watch } },
  };
}
export const textList = (v: any) =>
  Array.isArray(v) ? v.join(", ") : (v ?? "");
export function parsed(path: string, folder = false) {
  let name = basename(path);
  if (!folder) name = name.replace(/\.[^.]+$/, "");
  const m = name.match(
    /^(.*?)(?:^|[\s_.\-–\[]+)(vol(?:ume)?|v|cap(?:[ií]tulo)?|ch(?:apter)?|c|extra)[\s._#-]*(\d+(?:[.,]\d+)?[a-z]?|especial)?(?:\]|\s.*)?$/i,
  );
  const num = m?.[3] || (!m ? name : "");
  const title =
    m?.[1]?.trim() ||
    (m || (folder && /^\d+/.test(name)) ? basename(parent(path)) : name);
  return {
    title: title || name,
    kind: m
      ? /^v/i.test(m[2])
        ? "Volume"
        : /^extra/i.test(m[2])
          ? "Extra"
          : "Capítulo"
      : folder && /^\d+/.test(name)
        ? "Capítulo"
        : "Avulso",
    num: num || name,
  };
}
export const unitName = (u: Unit) =>
  u.kind === "Avulso"
    ? u.num
    : [u.volume && "Vol. " + u.volume, u.kind, u.num].filter(Boolean).join(" ");
export function order(a: Unit, b: Unit) {
  const vol = (u: Unit) =>
    Number(u.volume || (u.kind === "Volume" ? u.num : 0)) || 0;
  return (
    vol(a) - vol(b) ||
    Number(a.kind === "Extra") - Number(b.kind === "Extra") ||
    parseFloat(a.num.replace(",", ".")) - parseFloat(b.num.replace(",", ".")) ||
    natural(a.num, b.num)
  );
}
export function newWork(title: string, meta: Props = {}): Work {
  return {
    id: uid(),
    title,
    authors: [],
    artists: [],
    genres: [],
    tags: [],
    collections: [],
    status: statuses[5],
    added: Date.now(),
    fav: false,
    ...meta,
    units: [],
  };
}
export function newUnit(src: Source): Unit {
  const { kind, num } = parsed(src.path, src.format === "Pasta");
  return {
    id: uid(),
    kind,
    num,
    src,
    page: 0,
    offset: 0,
    last: 0,
    notes: [],
    done: false,
  };
}
export const reflow = (s: Source) => s.format === "EPUB" && !s.fixed;
export const pages = (w: Work) =>
  w.units.reduce((n, u) => n + (reflow(u.src) ? 0 : u.src.pages.length), 0);
export const progress = (u: Unit) =>
  u.done
    ? 1
    : Math.min(
        0.999,
        (u.page + (u.ratio ?? u.offset ?? 0)) / Math.max(1, u.src.pages.length),
      );
export const percent = (w: Work) =>
  w.units.length
    ? w.units.every((u) => u.done)
      ? 100
      : Math.floor(
          (w.units.reduce((n, u) => n + progress(u), 0) * 100) / w.units.length,
        )
    : 0;
export const latest = (w: Work) => Math.max(0, ...w.units.map((u) => u.last));
export const resume = (w: Work) => {
  let u = w.units.find((x) => x.last === latest(w));
  return u?.done ? w.units[w.units.indexOf(u) + 1] || u : u;
};
export const counts = (ws: Work[], key: string) => {
  const d = new Map<string, number>();
  for (const w of ws)
    for (const v of unique(
      key === "folders" ? w.units.map((u) => parent(u.src.path)) : w[key] || [],
    ))
      d.set(v, (d.get(v) || 0) + 1);
  return [...d].sort((a, b) => b[1] - a[1] || natural(a[0], b[0]));
};
export function matches(w: Work, f: Props = {}) {
  const tags = w.tags.map(fold);
  const has = (t: string) => tags.includes(fold(t));
  let q = fold(f.q);
  let must = list(f.all || ""),
    none = list(f.none || ""),
    any = list(f.any || "");
  if (/\s[+-]\s/.test(q)) {
    for (const m of ("+ " + q).matchAll(/([+-])\s*([^+-]+)/g))
      (m[1] === "-" ? none : must).push(m[2]);
    q = "";
  }
  const hay = fold(
    [
      w.title,
      w.original,
      w.aliases,
      w.authors,
      w.artists,
      w.tags,
      w.genres,
      w.publisher,
      w.translator,
      w.collections,
      ...w.units.map((u) => u.src.path),
    ].join(" "),
  );
  return (
    (!q || hay.includes(q)) &&
    (!f.exclude || !hay.includes(fold(f.exclude))) &&
    must.every(has) &&
    !none.some(has) &&
    (!any.length || any.some(has)) &&
    (!f.format || w.units.some((u) => u.src.format === f.format)) &&
    ["type", "language", "year", "status", "publication"].every(
      (k) => !f[k] || fold(w[k]) === fold(f[k]),
    ) &&
    (!f.author || w.authors.map(fold).includes(fold(f.author))) &&
    (!f.fav || w.fav) &&
    (!f.rating || Number(w.rating) >= Number(f.rating)) &&
    (!f.min || pages(w) >= +f.min) &&
    (!f.max || pages(w) <= +f.max) &&
    (!f.volumes ||
      w.units.filter((u) => u.kind === "Volume").length === +f.volumes) &&
    (!f.added || today(w.added) >= f.added) &&
    (!f.until || today(w.added) <= f.until) &&
    (!f.last || today(latest(w)) >= f.last)
  );
}
export function bulk(w: Work, key: string, value: any, op: string) {
  const next = multi.includes(key)
    ? op === "Adicionar"
      ? unique([...w[key], ...value])
      : op === "Remover"
        ? w[key].filter((v: string) => !value.includes(v))
        : value
    : value;
  return { ...w, [key]: next };
}
export function refresh(u: Unit, src: Source): Unit {
  if (u.src.manual) {
    const available = new Set(src.pages),
      old = new Set(u.src.pages);
    src = {
      ...src,
      manual: true,
      pages: [
        ...u.src.pages.filter((p) => available.has(p)),
        ...src.pages.filter((p) => !old.has(p)),
      ],
    };
  }
  const current = u.src.pages[u.page],
    page = src.pages.indexOf(current);
  return {
    ...u,
    src: { ...src, id: u.src.id },
    page:
      page >= 0 ? page : Math.max(0, Math.min(u.page, src.pages.length - 1)),
    done: u.done && src.pages.length <= u.src.pages.length,
    notes: u.notes.map((n) => ({
      ...n,
      page: src.pages.includes(u.src.pages[n.page])
        ? src.pages.indexOf(u.src.pages[n.page])
        : n.page,
    })),
  };
}
export function move<T>(a: T[], i: number, d: number) {
  let next = a.slice();
  if (i + d >= 0 && i + d < a.length) {
    next.splice(i + d, 0, ...next.splice(i, 1));
  }
  return next;
}
