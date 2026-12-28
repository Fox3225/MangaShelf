import { call, errorText } from "./native";
import { analyze, type Candidate } from "./formats";
import { contentKey, absent } from "./organization";
import {
  fold,
  natural,
  newUnit,
  newWork,
  order,
  refresh,
  type Work,
  type Unit,
} from "./model";
export type Batch = {
  items: Candidate[];
  duplicates: number;
  ignored: number;
  errors: string[];
  missing: string[];
  replacements: Record<string, string[]>;
  canceled?: boolean;
};
export async function scan(
  roots: string[],
  works: Work[],
  onProgress: (p: string) => void,
  stopped: () => boolean,
) {
  await call("reset");
  const sources = works.flatMap((w) => w.units.map((u) => u.src)),
    hashes = new Set(sources.map((s) => s.hash)),
    byPath = new Map(sources.map((s) => [s.path.toLowerCase(), s]));
  const { paths, errors, ignored, missing } = await call("scan", { roots });
  const b: Batch = {
    items: [],
    duplicates: 0,
    ignored,
    errors,
    missing,
    replacements: {},
  };
  const lost = works
    .filter((w) => !w.deleted)
    .flatMap((w) => w.units.map((u) => u.src))
    .filter((s) => absent(s) || missing.includes(s.path));
  paths.sort(natural);
  for (const [i, path] of paths.entries()) {
    if (stopped()) break;
    onProgress(
      i + 1 + " de " + paths.length + " • " + path.split(/[\\/]/).pop(),
    );
    const old = byPath.get(path.toLowerCase());
    try {
      const c = await analyze(path, old?.stamp, old?.id);
      if (!c) {
        b.duplicates++;
        continue;
      }
      if (!old && lost.length) {
        const key = contentKey(c.src);
        const matches = lost.filter((s) => key && contentKey(s) === key);
        if (matches.length) {
          for (const s of matches) {
            (b.replacements[s.path] ??= []).push(path);
            if (!b.missing.includes(s.path)) b.missing.push(s.path);
          }
          continue;
        }
      }
      if (!old && hashes.has(c.src.hash)) {
        b.duplicates++;
        continue;
      }
      hashes.add(c.src.hash);
      b.items.push(c);
    } catch (e) {
      b.errors.push(path + " — " + errorText(e));
    }
  }
  if (stopped()) {
    b.canceled = true;
    b.items = [];
  }
  return b;
}
export function integrate(ws: Work[], items: Candidate[]) {
  const works = ws.slice(),
    touched = new Set<string>();
  for (const c of items) {
    if (c.skip || !c.title.trim()) continue;
    let index = works.findIndex((w) =>
      w.units.some((u) => u.src.id === c.src.id),
    );
    if (index >= 0) {
      const w = works[index],
        units = w.units.map((u) =>
          u.src.id === c.src.id ? refresh(u, c.src) : u,
        );
      works[index] = {
        ...w,
        units,
        status:
          w.status === "Concluídos" && units.some((u) => !u.done)
            ? "Lendo"
            : w.status,
      };
      touched.add(w.id);
      continue;
    }
    const u: Unit = { ...newUnit(c.src), kind: c.kind, num: c.num };
    index = works.findIndex(
      (w) => !w.deleted && fold(w.title) === fold(c.title),
    );
    if (index < 0) {
      works.push(newWork(c.title.trim(), c.meta));
      index = works.length - 1;
    }
    const w = works[index],
      units = [...w.units, u];
    if (!w.manual) units.sort(order);
    const patch: Record<string, any> = {};
    for (const [key, value] of Object.entries(c.meta))
      if (!w[key]?.length && value?.length && !w.edited) patch[key] = value;
    works[index] = { ...w, ...patch, units };
    touched.add(w.id);
  }
  return works.filter((w) => touched.has(w.id));
}
