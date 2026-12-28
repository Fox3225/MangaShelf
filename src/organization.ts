import {
  basename,
  fold,
  pathKey,
  progress,
  refresh,
  unique,
  trashMissing,
  type Props,
  type Source,
  type Unit,
  type Work,
} from "./model";

export type Entry = { work: Work; unit: Unit };
export const entriesOf = (works: Work[]) =>
  works
    .filter((w) => !w.deleted)
    .flatMap((work) => work.units.map((unit) => ({ work, unit })));
export const absent = (s: Source) => s.error === "Ausente";
export const contentKey = (s: Source) => {
  if (s.format !== "Pasta") return s.hash ? "file:" + s.hash : "";
  return s.names.length
    ? "folder:" + s.size + ":" + JSON.stringify(s.names.map(pathKey).sort())
    : "";
};

export function remap(path: string, from: string, to: string) {
  const base = pathKey(from);
  const key = pathKey(path);
  if (!base || !to || (key !== base && !key.startsWith(base + "\\"))) return;
  const mapped =
    to.replace(/[\\/]+$/, "") + path.replace(/\//g, "\\").slice(base.length);
  return pathKey(mapped) === key ? undefined : mapped;
}

export function duplicates(entries: Entry[]) {
  const groups = new Map<string, Entry[]>(),
    pairs = new Map<string, [Entry, Entry, string]>();
  for (const entry of entries) {
    const { unit: u } = entry,
      s = u.src;
    const identity = contentKey(s);
    const name = fold(basename(s.path));
    const byName = "name:" + s.format + ":" + s.pages.length + ":" + name;
    for (const key of [identity, byName]) {
      if (!key) continue;
      const group = groups.get(key) || [];
      const other = group.find((x) => !absent(x.unit.src)) || group[0];
      if (other && !(absent(other.unit.src) && absent(s))) {
        const id = [other.unit.id, u.id].sort().join("/");
        if (!pairs.has(id)) {
          const a = absent(other.unit.src) ? entry : other;
          const b = a === entry ? other : entry;
          const reason =
            key === byName
              ? "Mesmo nome e número de páginas"
              : s.format === "Pasta"
                ? "Mesmas páginas e tamanho"
                : "Conteúdo idêntico";
          pairs.set(id, [a, b, reason]);
        }
      }
      if (!other || (absent(other.unit.src) && !absent(s)))
        group.unshift(entry);
      groups.set(key, group);
    }
  }
  return [...pairs.values()];
}

export function mergePlan(keep: Entry, other: Entry, meta: Props) {
  const a = keep.unit,
    b = other.unit;
  if (a.id === b.id || absent(a.src))
    throw Error("Escolha uma origem disponível.");
  const source = keep.work,
    original = other.work;
  // Reposicione a leitura e as notas de acordo com os nomes das páginas da cópia mantida.
  const mapped = refresh({ ...b, src: { ...b.src, manual: false } }, a.src);
  const best = progress(b) > progress(a) ? mapped : a;
  const notes = [
    ...new Map(
      [...a.notes, ...mapped.notes].map((n) => {
        const note = { ...n, page: Math.min(n.page, a.src.pages.length - 1) };
        return [
          JSON.stringify([
            note.type,
            note.text,
            note.page,
            note.offset,
            note.anchor,
          ]),
          note,
        ];
      }),
    ).values(),
  ];
  const merged: Unit = {
    ...a,
    page: best.page,
    offset: best.offset,
    anchor: best.anchor,
    ratio: best.ratio,
    done: a.done || b.done,
    last: Math.max(a.last, b.last),
    art: a.art || b.art,
    notes,
  };
  const dest: Work = {
    ...source,
    fav: source.fav || original.fav,
    cover: source.cover || original.cover,
    units: source.units
      .filter((t) => t.id !== b.id)
      .map((t) => (t.id === a.id ? merged : t)),
  };
  for (const field of ["tags", "genres", "collections", "authors", "artists"])
    dest[field] = unique([...source[field], ...original[field]]);
  if (dest.units.every((t) => t.done)) dest.status = "Concluídos";
  else if (progress(merged) > 0 && dest.status === "Não iniciados")
    dest.status = "Lendo";
  const archived = trashMissing([original], meta, [b.src.path]);
  const changed = [dest, ...archived.changed.filter((w) => w.id !== dest.id)];
  const history = meta.history.map((h: Props) =>
    h.unit === b.id ? { ...h, unit: a.id, id: source.id } : h,
  );
  return { changed, meta: { ...archived.meta, history }, merged };
}
