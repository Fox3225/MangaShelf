import { useSyncExternalStore } from "react";
import { call, cancel, errorText } from "./native";
import { analyze } from "./formats";
import { integrate, scan, type Batch } from "./importer";
import {
  refresh,
  pathKey,
  trashMissing,
  today,
  unique,
  type Work,
  type Props,
  type Unit,
  type Catalog,
} from "./model";
export const sections = [
  "Continuar lendo",
  "Adicionados recentemente",
  "Favoritos",
  "Coleções",
  "Sugestões para você",
];
export const groups = [
  [
    "Início",
    "Biblioteca",
    "Favoritos",
    "Continuar lendo",
    "Adicionados recentemente",
    "Histórico",
  ],
  [
    "Lendo",
    "Quero ler",
    "Concluídos",
    "Pausados",
    "Abandonados",
    "Não iniciados",
  ],
  ["Coleções", "Autores", "Artistas", "Gêneros", "Tags", "Pastas"],
  ["Estatísticas", "Configurações", "Lixeira"],
];
export const defaults: Props = {
  theme: "Escuro",
  accent: "#8b5cf6",
  size: 164,
  gap: 20,
  radius: 9,
  font: "Manrope Variable",
  text: 14,
  opacity: 90,
  view: "Grade",
  home: "Início",
  sections,
  groups,
  hidden: [],
  hide: [],
  watch: [],
  cache: 512,
  auto: true,
  updates: true,
  shortcuts: {
    next: "ArrowRight",
    prev: "ArrowLeft",
    full: "F11",
    mark: "m",
    settings: "s",
  },
  sort: "Título",
  desc: false,
};
export const initial = () => ({
  settings: { ...defaults },
  profiles: [],
  saved: [],
  history: [],
  daily: {},
});
type State = {
  works: Work[];
  meta: Props;
  info: Props;
  update: Props;
  screen: string;
  filter: Props;
  group?: string;
  detail?: string;
  reader?: string;
  readerFullscreen: boolean;
  modal?: Props;
  toast: string;
  busy: string;
  selected: string[];
  compact: boolean;
  locked: boolean;
  ready: boolean;
  privateMode: boolean;
};
export let state: State = {
  works: [],
  meta: initial(),
  info: {},
  update: {},
  screen: "Início",
  readerFullscreen: false,
  filter: {},
  toast: "",
  busy: "",
  selected: [],
  compact: false,
  locked: false,
  ready: false,
  privateMode: false,
};
const listeners = new Set<() => void>();
export const useStore = () =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    () => state,
  );
export function set(p: Partial<State>) {
  state = { ...state, ...p };
  listeners.forEach((fn) => fn());
}
let timer = 0;
export function toast(msg: unknown) {
  clearTimeout(timer);
  set({ toast: errorText(msg) });
  timer = window.setTimeout(() => set({ toast: "" }), 5200);
}
export function modal(kind?: string, data: Props = {}) {
  set({ modal: kind ? { kind, ...data } : undefined });
}
export function navigate(screen: string, group?: string, filter: Props = {}) {
  set({
    screen,
    group,
    filter,
    detail: undefined,
    selected: [],
    modal: undefined,
  });
  document.querySelector("main")?.scrollTo(0, 0);
}
export const findWork = (id: string) => state.works.find((w) => w.id === id)!;
export const pref = () => state.meta.settings as Props;
let queue = Promise.resolve();
export const flush = () => queue;
export function commit(
  works: Work[] = [],
  meta?: Props,
  navigation?: Pick<State, "detail" | "modal">,
) {
  applyChanges(works, meta, navigation);
  return save(works, meta);
}
function applyChanges(
  works: Work[],
  meta?: Props,
  navigation?: Pick<State, "detail" | "modal">,
) {
  const changed = new Map(works.map((w) => [w.id, w]));
  const merged = works.length
    ? state.works.map((w) => {
        const newValue = changed.get(w.id);
        changed.delete(w.id);
        return newValue || w;
      })
    : [];
  set({
    ...navigation,
    works: works.length ? [...merged, ...changed.values()] : state.works,
    meta: meta || state.meta,
  });
}
function save(works: Work[], meta?: Props) {
  queue = queue
    .catch(() => {})
    .then(() =>
      call<void>("save", {
        works,
        meta: meta ? { ...meta, revealed: false } : undefined,
      }),
    )
    .catch((e) => {
      toast("Falha ao salvar. " + e);
      throw e;
    });
  queue.catch(() => {});
  return queue;
}
export function patch(w: Work, data: Props) {
  return commit([{ ...findWork(w.id), ...data }]);
}
export async function commitOrganization(works: Work[], meta: Props) {
  await flush();
  await call("auto");
  await save(works, meta);
  applyChanges(works, meta);
  set({ selected: [] });
}
export function updateMeta(p: Props) {
  return commit([], { ...state.meta, ...p });
}
export function settings(p: Props) {
  return updateMeta({ settings: { ...pref(), ...p } });
}
export function changeUnit(w: Work, u: Unit, p: Props) {
  const fresh = findWork(w.id);
  return patch(fresh, {
    units: fresh.units.map((x) => (x.id === u.id ? { ...x, ...p } : x)),
  });
}
export function readUnit(u?: Unit) {
  if (!u) return;
  const w = state.works.find((w) => w.units.some((x) => x.id === u.id))!;
  const now = Date.now();
  commit(
    [
      {
        ...w,
        status: u.done ? w.status : "Lendo",
        start: w.start || today(),
        units: w.units.map((x) => (x.id === u.id ? { ...x, last: now } : x)),
      },
    ],
    {
      ...state.meta,
      history: [{ id: w.id, unit: u.id, time: now }, ...state.meta.history],
    },
  );
  set({ reader: u.id, modal: undefined });
}
export async function relink(w: Work, u: Unit, choose = true) {
  const path = choose
    ? u.src.format === "Pasta"
      ? await call("folder")
      : (await call("files"))[0]
    : u.src.path;
  if (path) await replacePath(u.src.path, path, w);
}
export function sourceAt(path: string) {
  const key = pathKey(path);
  for (const work of state.works) {
    if (work.deleted) continue;
    const unit = work.units.find((t) => pathKey(t.src.path) === key);
    if (unit) return { work, unit };
  }
}
export async function replacePath(old: string, input: string, work?: Work) {
  const key = pathKey(old);
  const w = work || sourceAt(old)?.work;
  const u = w?.units.find((t) => pathKey(t.src.path) === key);
  const watch: string[] = pref().watch;
  const watched = watch.some((p) => pathKey(p) === key);
  if (!u && !watched) throw Error("A origem não está mais cadastrada.");
  const path = await call<string>("sourcePath", {
    path: input.trim().replace(/^"(.*)"$/, "$1"),
    folder: watched || u?.src.format === "Pasta",
  });
  if (
    u &&
    state.works.some((x) =>
      x.units.some(
        (t) => t.id !== u.id && pathKey(t.src.path) === pathKey(path),
      ),
    )
  )
    throw Error(
      "Caminho já vinculado a outra unidade. Confira também a Lixeira.",
    );
  const changed: Work[] = [];
  if (w && u) {
    const item = await analyze(path, "", u.src.id);
    if (!item) throw Error("Não foi possível ler a nova origem.");
    const current = findWork(w.id);
    const unit = current?.units.find(
      (t) => t.id === u.id && pathKey(t.src.path) === key,
    );
    if (!unit) throw Error("A unidade mudou. Atualize a biblioteca.");
    const updated = refresh(unit, item.src);
    changed.push({
      ...current,
      units: current.units.map((t) => (t.id === u.id ? updated : t)),
    });
  }
  const meta = watched
    ? {
        ...state.meta,
        settings: {
          ...pref(),
          watch: unique(watch.map((p) => (pathKey(p) === key ? path : p))),
        },
      }
    : undefined;
  await save(changed, meta);
  applyChanges(changed, meta);
  toast("Origem atualizada");
  return path;
}
export async function removeMissing(paths: string[]) {
  const absent = await call<string[]>("missing", { paths });
  if (!paths.length || absent.length !== paths.length)
    throw Error(
      "Um caminho voltou a ficar disponível ou não pôde ser verificado. Atualize a biblioteca.",
    );
  const { changed, meta } = trashMissing(state.works, state.meta, paths);
  await save(changed, meta);
  const closeDetail = changed.some((w) => w.deleted && w.id === state.detail);
  applyChanges(changed, meta, closeDetail ? { detail: undefined } : undefined);
  toast(
    changed.length
      ? "Ausentes movidos para a Lixeira da biblioteca"
      : "Monitoramento removido",
  );
}
export async function missing() {
  const paths = state.works.flatMap((w) => w.units.map((u) => u.src.path));
  if (!paths.length) return;
  const absent = new Set(await call<string[]>("missing", { paths }));
  set({
    works: state.works.map((w) => ({
      ...w,
      units: w.units.map((u) => ({
        ...u,
        src: {
          ...u.src,
          error: absent.has(u.src.path)
            ? "Ausente"
            : u.src.error === "Ausente"
              ? undefined
              : u.src.error,
        },
      })),
    })),
  });
}
export async function boot() {
  if (await call("locked")) {
    set({ ready: true, locked: true });
    return;
  }
  const data = await call<Catalog>("load"),
    info = await call("info"),
    meta: Props = {
      ...initial(),
      ...data.meta,
      revealed: false,
      settings: { ...defaults, ...data.meta.settings },
    };
  set({
    info,
    works: data.works,
    meta,
    screen: meta.settings.home,
    locked: false,
    ready: true,
  });
  void missing();
  if (meta.settings.auto && meta.backupDay !== today() && data.works.length) {
    await call("auto");
    await updateMeta({ backupDay: today() });
  }
}
let stopped = false;
export function stop() {
  stopped = true;
  void cancel();
}
export async function startImport(roots: string[], automatic = false) {
  if (!roots.length || state.busy || state.locked || state.modal) return;
  stopped = false;
  set({ busy: "Buscando arquivos…" });
  try {
    const batch = await scan(
      roots,
      state.works,
      (busy) => set({ busy }),
      () => stopped,
    );
    if (stopped) {
      toast("Importação cancelada");
      return;
    }
    if (automatic) {
      await accept(batch, true);
      if (batch.errors.length) toast(batch.errors[0]);
      else if (Object.keys(batch.replacements).length)
        toast(
          "Possível nova origem encontrada. Confira em Biblioteca → Organizar.",
        );
    } else if (
      batch.items.length ||
      batch.errors.length ||
      batch.missing.length
    )
      modal("import", { batch, roots });
    else
      toast(
        batch.duplicates +
          " fontes já cadastradas • " +
          batch.ignored +
          " ignoradas",
      );
  } catch (e) {
    if (stopped) toast("Importação cancelada");
    else throw e;
  } finally {
    set({ busy: "" });
  }
}
export async function accept(batch: Batch, automatic = false) {
  const works = integrate(state.works, batch.items);
  if (works.length) await commit(works);
  await call("clean", { mb: pref().cache });
  if (!automatic) {
    modal();
    toast(
      batch.items.filter((c) => !c.skip).length +
        " fontes processadas • " +
        batch.duplicates +
        " repetidas • " +
        batch.errors.length +
        " erros",
    );
    if (works.length) navigate("Biblioteca");
  }
}
export async function pick(folder = false) {
  const roots = folder
    ? [await call("folder")].filter(Boolean)
    : await call("files");
  return startImport(roots);
}
export async function rescan() {
  await missing();
  await startImport(
    unique([
      ...pref().watch,
      ...state.works
        .filter((w) => !w.deleted)
        .flatMap((w) => w.units.map((u) => u.src.path)),
    ]),
  );
}
export function profileNames(key: string) {
  return unique([
    ...state.meta.profiles
      .filter((p: Props) => p.key === key)
      .map((p: Props) => p.name),
    ...state.works.flatMap((w) => w[key] || []),
  ]);
}
