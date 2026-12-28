import { call, errorText } from "./native";
import { analyze, type Candidate } from "./formats";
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
  canceled?: boolean;
};
export async function scan(
  roots: string[],
  works: Work[],
  onProgress: (p: string) => void,
  stopped: () => boolean,
) {
  const b: Batch = { items: [], duplicates: 0, ignored: 0, errors: [] };
  await call("reset");
  const sources = works.flatMap((w) => w.units.map((u) => u.src)),
    hashes = new Set(sources.map((s) => s.hash)),
    byPath = new Map(sources.map((s) => [s.path.toLowerCase(), s]));
  const { paths, errors, ignored } = await call("scan", { roots });
  b.errors = errors;
  b.ignored = ignored;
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
