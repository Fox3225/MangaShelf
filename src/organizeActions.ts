import { call, errorText } from "./native";
import { analyze } from "./formats";
import {
  contentKey,
  entriesOf,
  absent,
  mergePlan,
  type Entry,
} from "./organization";
import {
  parent,
  pathKey,
  refresh,
  unique,
  type Source,
  type Work,
} from "./model";
import { state, pref, commitOrganization } from "./store";

export type Move = {
  old: string;
  path: string;
  error?: string;
  skip?: boolean;
};
export async function locate(entries: Entry[], root?: string) {
  const lost = entries.filter((e) => absent(e.unit.src)).map((e) => e.unit.src);
  if (!lost.length) return [];
  const known = state.works.flatMap((w) => w.units.map((u) => u.src.path));
  await call("reset");
  const result = await call<{
    found: Source[];
    errors: string[];
    missing: string[];
  }>("locate", {
    roots: root ? [root] : pref().watch,
    parents: root
      ? []
      : unique([
          ...lost.map((s) => parent(s.path)),
          ...entries.map((e) => parent(e.unit.src.path)),
        ]),
    excluded: known.map(pathKey),
    sizes: [...new Set(lost.map((s) => s.size))],
    folders: lost.some((s) => s.format === "Pasta"),
  }).finally(() => call("reset"));
  if (
    root &&
    !result.found.length &&
    (result.errors.length || result.missing.length)
  )
    throw Error(result.errors[0] || "Pasta não encontrada.");
  const targets = new Map<string, string[]>();
  for (const s of result.found) {
    const key = contentKey(s);
    if (!targets.has(key)) targets.set(key, []);
    targets.get(key)!.push(s.path);
  }
  return lost.flatMap((s) => {
    const matches = targets.get(contentKey(s)) || [];
    return matches.map((path) => ({
      old: s.path,
      path,
      skip: matches.length > 1,
    }));
  });
}

export async function preview(moves: Move[]) {
  const used = new Set(
    state.works.flatMap((w) => w.units.map((u) => pathKey(u.src.path))),
  );
  const missing = new Set(
    await call<string[]>("missing", { paths: moves.map((m) => m.path) }),
  );
  const seen = new Set<string>();
  return moves.map((m) => {
    const key = pathKey(m.path);
    const error = missing.has(m.path)
      ? "Destino ausente"
      : used.has(key)
        ? "Já cadastrado"
        : undefined;
    const skip = m.skip || !!error || seen.has(key);
    seen.add(key);
    return { ...m, error, skip };
  });
}

export async function applyMoves(moves: Move[]) {
  const selected = moves.filter((m) => !m.skip && !m.error);
  const used = new Set(
    state.works.flatMap((w) => w.units.map((u) => pathKey(u.src.path))),
  );
  const targets = new Map<string, string>();
  const units = new Map(
    entriesOf(state.works).map((e) => [pathKey(e.unit.src.path), e.unit]),
  );
  const changed = new Map<string, Source>();
  const watch: string[] = pref().watch;
  await call("reset");
  for (const m of selected) {
    const key = pathKey(m.old),
      u = units.get(key);
    const watched = watch.some((p) => pathKey(p) === key);
    if (!u && !watched) throw Error("A origem mudou, refaça a prévia.");
    const path = await call<string>("sourcePath", {
      path: m.path,
      folder: watched || u?.src.format === "Pasta",
    });
    if (used.has(pathKey(path)) || targets.has(key))
      throw Error(
        "Selecione apenas um destino por origem e evite caminhos repetidos.",
      );
    targets.set(key, path);
    used.add(pathKey(path));
    if (u) {
      try {
        const item = await analyze(path, "", u.src.id);
        if (
          !item ||
          !contentKey(u.src) ||
          contentKey(item.src) !== contentKey(u.src)
        )
          throw Error(
            "O conteúdo mudou. Confira a unidade e use Mudar caminho individualmente.",
          );
        changed.set(u.id, item.src);
      } catch (e) {
        throw Error(path + " — " + errorText(e));
      }
    }
  }
  const works: Work[] = state.works
    .filter((w) => w.units.some((u) => changed.has(u.id)))
    .map((w) => ({
      ...w,
      units: w.units.map((u) =>
        changed.has(u.id) ? refresh(u, changed.get(u.id)!) : u,
      ),
    }));
  const meta = {
    ...state.meta,
    settings: {
      ...pref(),
      watch: unique(watch.map((p) => targets.get(pathKey(p)) || p)),
    },
  };
  await commitOrganization(works, meta);
  return selected.length === 1
    ? "Caminho atualizado"
    : selected.length + " caminhos atualizados";
}

export async function merge(keep: Entry, other: Entry) {
  const src = keep.unit.src;
  const current = await call<Source>("inspect", { path: src.path, stamp: "" });
  if (contentKey(src) !== contentKey(current))
    throw Error("A origem mudou. Atualize a biblioteca antes de mesclar.");
  const plan = mergePlan(keep, other, state.meta);
  await commitOrganization(plan.changed, plan.meta);
  return "Duplicados mesclados. A outra entrada está na Lixeira.";
}
