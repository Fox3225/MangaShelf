import { createRoot } from "react-dom/client";
import { useEffect, useLayoutEffect, useState } from "react";
import {
  Home,
  LibraryBig,
  Heart,
  BookOpen,
  Clock3,
  History,
  BookMarked,
  Bookmark,
  CheckCircle2,
  PauseCircle,
  CircleSlash,
  Circle,
  Layers,
  PenTool,
  Brush,
  Shapes,
  Tags,
  Folder,
  ChartColumn,
  Settings,
  Trash2,
  Minus,
  Square,
  X,
  PanelLeft,
  Search,
  Plus,
  RefreshCw,
  Eye,
  EyeOff,
  Lock,
  Loader2,
  ChevronDown,
  FilePlus2,
  FolderPlus,
  HardDrive,
  CloudOff,
  type LucideIcon,
} from "lucide-react";
import {
  state,
  boot,
  useStore,
  groups,
  set,
  toast,
  stop,
  pick,
  rescan,
  startImport,
  navigate,
  flush,
  pref,
  missing,
  modal,
} from "./store";
import { B, Input } from "./ui";
import { call, win } from "./native";
import { Library, Detail, allowed } from "./Library";
import { Forms } from "./Forms";
import { Reader } from "./Reader";
import { UpdateNotice } from "./Updates";
import "@fontsource-variable/manrope/index.css";
import "./style.css";
const icons = new Map(
  groups
    .flat()
    .map((k, i) => [
      k,
      [
        Home,
        LibraryBig,
        Heart,
        BookOpen,
        Clock3,
        History,
        BookMarked,
        Bookmark,
        CheckCircle2,
        PauseCircle,
        CircleSlash,
        Circle,
        Layers,
        PenTool,
        Brush,
        Shapes,
        Tags,
        Folder,
        ChartColumn,
        Settings,
        Trash2,
      ][i],
    ]),
);
const headings = ["Principal", "Status de leitura", "Organização", "Sistema"];
function Sidebar() {
  const { screen, meta, compact, works } = useStore(),
    p = meta.settings,
    [closed, collapse] = useState<number[]>([1]);
  return (
    <aside className={"sidebar " + (compact ? "small" : "")}>
      <div className="brand" data-tauri-drag-region>
        <img src="/mark.svg" alt="" />
        {!compact && <strong>MangaShelf</strong>}
      </div>
      <nav>
        {p.groups.map((group: string[], i: number) => (
          <div key={i} className="navgroup">
            {!compact && (
              <button
                className="navhead"
                onClick={() =>
                  collapse(
                    closed.includes(i)
                      ? closed.filter((n) => n !== i)
                      : [...closed, i],
                  )
                }
              >
                {headings[i]}
                <ChevronDown
                  size={14}
                  style={{ rotate: closed.includes(i) ? "-90deg" : "" }}
                />
              </button>
            )}
            {(compact || window.innerWidth < 931 || !closed.includes(i)) &&
              group
                .filter((s) => !p.hidden.includes(s))
                .map((name) => (
                  <B
                    key={name}
                    label={name}
                    icon={icons.get(name)}
                    className={screen === name ? "chosen" : ""}
                    onClick={() => navigate(name)}
                  >
                    {!compact && (
                      <>
                        <span>
                          {name === "Adicionados recentemente"
                            ? "Adições recentes"
                            : name}
                        </span>
                        {name === "Biblioteca" && (
                          <small>{allowed(works).length}</small>
                        )}
                      </>
                    )}
                  </B>
                ))}
          </div>
        ))}
      </nav>
      <div className="offline">
        <HardDrive size={16} />
        {!compact && "Biblioteca local"}
      </div>
    </aside>
  );
}
function App() {
  const {
      ready,
      locked,
      reader,
      readerFullscreen,
      compact,
      works,
      detail,
      meta,
      info,
      privateMode,
      busy,
      toast: msg,
      filter,
      modal: m,
    } = useStore(),
    p = meta.settings,
    [pin, code] = useState(""),
    [drag, hover] = useState(false),
    [adding, menu] = useState(false);
  useEffect(() => {
    void boot().catch((e) => {
      toast(e);
      set({ ready: true });
    });
    const listening = win.onDragDropEvent((e) => {
      if (state.locked || state.readerFullscreen) {
        hover(false);
        return;
      }
      hover(e.payload.type === "over" || e.payload.type === "enter");
      if (e.payload.type === "drop")
        void startImport(e.payload.paths).catch(toast);
    });
    const close = win.onCloseRequested(async (e) => {
      e.preventDefault();
      window.dispatchEvent(new Event("shelf-flush"));
      await flush();
      await win.destroy();
    });
    const check = setInterval(() => {
      if (!state.ready || state.busy || state.modal || state.locked) return;
      void missing()
        .then(() => {
          if (pref().watch.length) return startImport(pref().watch, true);
        })
        .catch(toast);
    }, 60000);
    function key(e: KeyboardEvent) {
      if (state.reader || state.locked || state.modal) return;
      if (e.key === "Escape") {
        menu(false);
        set({ detail: undefined, selected: [] });
      }
      if (e.ctrlKey && e.key === "f") {
        e.preventDefault();
        document.getElementById("search")?.focus();
      }
      if (e.ctrlKey && e.key === ",") navigate("Configurações");
    }
    window.addEventListener("keydown", key);
    return () => {
      void listening.then((f) => f());
      void close.then((f) => f());
      clearInterval(check);
      window.removeEventListener("keydown", key);
    };
  }, []);
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = p.theme;
    root.className = p.motionOff ? "still" : "";
    for (const k of [
      "bg",
      "side",
      "card",
      "hover",
      "ink",
      "muted",
      "heart",
      "done",
      "reading",
    ])
      root.style.removeProperty("--" + k);
    for (const [k, v] of Object.entries({
      ...p.palette,
      accent: p.accent,
      gap: p.gap + "px",
      radius: p.radius + "px",
      size: p.size + "px",
    }))
      root.style.setProperty("--" + k, String(v));
    root.style.fontSize = p.text + "px";
    root.style.fontFamily = p.font + ",sans-serif";
  }, [p]);
  const active = works.find((w) => w.units.some((t) => t.id === reader)),
    selected = works.find((w) => w.id === detail);
  const windowButtons = (
    <div className="controls">
      <B
        icon={Minus}
        label="Minimizar"
        onClick={() => (p.tray ? win.hide() : win.minimize())}
      />
      <B icon={Square} label="Maximizar" onClick={() => win.toggleMaximize()} />
      <B icon={X} label="Fechar" onClick={() => win.close()} />
    </div>
  );
  return (
    <>
      {!ready ? (
        <div className="empty">
          <Loader2 />
        </div>
      ) : locked ? (
        <div className="unlock stack" data-tauri-drag-region>
          {windowButtons}
          <img src="/mark.svg" width={60} />
          <h1>MangaShelf</h1>
          <Input
            label="Senha ou PIN"
            autoFocus
            type="password"
            value={pin}
            on={code}
            onKeyDown={(e: React.KeyboardEvent) => {
              if (e.key === "Enter") document.getElementById("unlock")?.click();
            }}
          />
          <B
            id="unlock"
            icon={Lock}
            className="primary"
            onClick={async () => {
              await call("unlock", { pin });
              code("");
              await boot();
            }}
          >
            Desbloquear
          </B>
        </div>
      ) : (
        <>
          <div className="shell" inert={!!reader}>
            <Sidebar />
            <div className="body">
              <header className="top" data-tauri-drag-region>
                <B
                  label="Alternar menu"
                  icon={PanelLeft}
                  onClick={() => set({ compact: !compact })}
                />
                <div className="search">
                  <Search size={17} />
                  <input
                    id="search"
                    placeholder="Buscar na biblioteca"
                    aria-label="Buscar na biblioteca"
                    value={filter.q || ""}
                    onChange={(e) => {
                      if (state.screen !== "Biblioteca" || state.detail)
                        navigate("Biblioteca");
                      set({ filter: { ...state.filter, q: e.target.value } });
                    }}
                  />
                  {filter.q ? (
                    <B
                      label="Limpar busca"
                      icon={X}
                      onClick={() => set({ filter: { ...filter, q: "" } })}
                    />
                  ) : (
                    <kbd>Ctrl F</kbd>
                  )}
                </div>
                <div className="grow" data-tauri-drag-region />
                <div className="row tight">
                  <UpdateNotice />
                  <B
                    icon={privateMode ? EyeOff : Eye}
                    label="Privacidade"
                    onClick={() => set({ privateMode: !privateMode })}
                  />
                  <B
                    label="Atualizar biblioteca"
                    disabled={!!busy}
                    icon={RefreshCw}
                    onClick={() => rescan()}
                  />
                  <B
                    label="Configurações"
                    icon={Settings}
                    onClick={() => navigate("Configurações")}
                  />
                </div>
                <div className="relative">
                  <B className="add" icon={Plus} onClick={() => menu(!adding)}>
                    Importar
                  </B>
                  {adding && (
                    <>
                      <div className="shade" onClick={() => menu(false)} />
                      <div className="popover">
                        <B
                          icon={FilePlus2}
                          onClick={() => {
                            menu(false);
                            return pick();
                          }}
                        >
                          Importar arquivos
                        </B>
                        <B
                          icon={FolderPlus}
                          onClick={() => {
                            menu(false);
                            return pick(true);
                          }}
                        >
                          Adicionar pasta
                        </B>
                      </div>
                    </>
                  )}
                </div>
                {windowButtons}
              </header>
              {p.background && (
                <img
                  className="background"
                  src={p.background}
                  style={{ opacity: (100 - p.opacity) / 100 }}
                />
              )}
              <main inert={!!selected}>
                <div className="content">
                  <Library />
                </div>
              </main>
              {selected && <Detail w={selected} />}
            </div>
          </div>
          {active && (
            <Reader
              key={reader}
              work={active}
              unit={active.units.find((t) => t.id === reader)!}
            />
          )}
          {busy && !readerFullscreen && (
            <div className="busy row">
              <Loader2 className="spin" size={18} />
              {busy}
              <B icon={X} onClick={stop}>
                Cancelar
              </B>
            </div>
          )}
          {drag && !readerFullscreen && (
            <div className="drag">Solte aqui para importar</div>
          )}
          {m && !readerFullscreen && <Forms key={m.kind} />}
        </>
      )}
      {msg && !m && !readerFullscreen && (
        <div role="status" className="toast">
          {msg}
        </div>
      )}
    </>
  );
}
window.addEventListener("unhandledrejection", (e) => toast(e.reason));
async function main() {
  if (
    import.meta.env.VITE_VALIDATION === "1" &&
    (await call("test").catch(() => false))
  ) {
    const v = await import("./validation");
    if (await v.validate()) return;
  }
  createRoot(document.getElementById("root")!).render(<App />);
}
void main();
