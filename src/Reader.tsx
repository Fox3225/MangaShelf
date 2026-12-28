import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  ArrowLeft,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Expand,
  Heart,
  Images,
  List,
  MoveHorizontal,
  MoveVertical,
  MessageSquare,
  RotateCw,
  Settings2,
  X,
  ZoomIn,
  ZoomOut,
  BookOpenCheck,
} from "lucide-react";
import {
  type Work,
  type Unit,
  type Source,
  type Props,
  type Note,
  unitName,
  reflow,
  today,
} from "./model";
import {
  blocks,
  decode,
  imageAt,
  release,
  resize,
  type Block,
} from "./formats";
import { errorText, read, url, win } from "./native";
import {
  changeUnit,
  commit,
  findWork,
  patch,
  pref,
  readUnit,
  set,
  state,
  toast,
  updateMeta,
} from "./store";
import { B, Input } from "./ui";
import { useReaderMouse } from "./useReaderMouse";
export const modes = [
  "Individual",
  "Dupla",
  "Vertical",
  "Horizontal",
  "Webtoon",
];
const initial = {
  mode: "Individual",
  fit: "Janela",
  zoom: 100,
  rotation: 0,
  brightness: 100,
  contrast: 100,
  bg: "#0a0a0c",
  gap: 8,
  cover: true,
  align: "Centro",
  size: 22,
  font: "Georgia",
  margin: 12,
  line: 1.7,
  auto: true,
};
const fitButtons = [
  { fit: "Altura", Icon: MoveVertical },
  { fit: "Largura", Icon: MoveHorizontal },
] as const;
export function PageImage({
  s,
  n,
  opts,
  thumb = false,
  ready,
  asset,
  fail,
}: {
  s: Source;
  n: number;
  opts: Props;
  thumb?: boolean;
  ready?: (ratio: number) => void;
  asset?: string;
  fail?: (e: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null),
    [visible, show] = useState(false),
    [src, change] = useState(""),
    [error, err] = useState("");
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => show(entries[0].isIntersecting),
      { rootMargin: thumb ? "120px" : "105% 110%" },
    );
    io.observe(ref.current!);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!visible) return;
    let alive = true,
      u = "";
    (async () => {
      try {
        u = asset
          ? url(await read(s.path, asset))
          : await imageAt(
              s,
              n,
              thumb ? 210 : Math.max(1900, Math.min(3600, opts.zoom * 15)),
              opts.crop,
            );
        if (!alive) {
          URL.revokeObjectURL(u);
          return;
        }
        const img = await decode(u);
        if (alive) {
          change(u);
          ready?.(img.width / img.height);
        }
      } catch (e) {
        if (alive) {
          err(errorText(e));
          fail?.(errorText(e));
        }
      }
    })();
    return () => {
      alive = false;
      change("");
      if (u) URL.revokeObjectURL(u);
    };
  }, [visible, asset, n, s.id, opts.crop, Math.ceil(opts.zoom / 150)]);
  return (
    <div className={"pageImage " + (thumb ? "thumb" : "")} ref={ref}>
      {error ? (
        <small>{error}</small>
      ) : src ? (
        <img
          src={src}
          alt={"Página " + (n + 1)}
          draggable={false}
          style={{ rotate: opts.rotation + "deg" }}
        />
      ) : (
        <span className="spinner" />
      )}
    </div>
  );
}
export function locateText(box: HTMLElement) {
  const bounds = box.getBoundingClientRect();
  const el = [...box.querySelectorAll<HTMLElement>("[data-block]")].find(
    (e) => e.getBoundingClientRect().bottom > bounds.top + 2,
  );
  if (!el) return "";
  const r = el.getBoundingClientRect(),
    text = el.firstChild;
  let offset = 0;
  if (text?.nodeType === 3 && r.top < bounds.top) {
    const range = document.createRange();
    let lo = 0,
      hi = text.textContent?.length || 0;
    while (lo < hi) {
      let mid = (lo + hi) >> 1;
      range.setStart(text, mid);
      range.setEnd(text, mid + 1);
      if (range.getBoundingClientRect().bottom < bounds.top + 2) lo = mid + 1;
      else hi = mid;
    }
    offset = lo;
  }
  return el.dataset.block + ":" + offset;
}
export function restoreText(box: HTMLElement, anchor: string) {
  const [block, pos] = anchor.split(":").map(Number),
    el = box.querySelector<HTMLElement>('[data-block="' + block + '"]');
  if (!el) return;
  let y = el.getBoundingClientRect().top;
  const t = el.firstChild;
  if (t?.nodeType === 3 && pos > 0 && pos < (t.textContent?.length || 0)) {
    const range = document.createRange();
    range.setStart(t, pos);
    range.setEnd(t, pos + 1);
    y = range.getBoundingClientRect().top;
  }
  box.scrollTop += y - box.getBoundingClientRect().top - 1;
}
export function Reader({ work: w, unit: u }: { work: Work; unit: Unit }) {
  const s = u.src,
    total = s.pages.length,
    flow = reflow(s);
  const [opts, configure] = useState<Props>({
    ...initial,
    ...pref().reading?.[w.type || "Mangá"],
    ...w.prefs,
  });
  const [n, page] = useState(u.page),
    [panel, menu] = useState(""),
    [parts, content] = useState<Block[]>([]),
    [show, controls] = useState(true),
    [exitVisible, showExit] = useState(false),
    [ratios, ratio] = useState<Props>({}),
    [finished, end] = useState(false),
    [note, write] = useState("");
  const box = useRef<HTMLDivElement>(null),
    pos = useRef({
      page: u.page,
      offset: u.offset,
      anchor: u.anchor || "",
      ratio: u.ratio || 0,
    }),
    timer = useRef(0),
    idle = useRef(Date.now()),
    hidden = useRef(0),
    switchingScreen = useRef(false),
    restoring = useRef(true),
    clock = useRef(0);
  const horizontal = !flow && opts.mode === "Horizontal",
    web = !flow && opts.mode === "Webtoon",
    continuous = !flow && (web || opts.mode === "Vertical" || horizontal);
  const fullscreen = state.readerFullscreen;
  const visible = !fullscreen && (show || !!panel || !opts.auto || finished);
  const rotated = opts.rotation % 180 !== 0;
  const fitClass =
    opts.fit === "Altura" ? "height" : opts.fit === "Largura" ? "width" : "fit";
  const double = !flow && opts.mode === "Dupla",
    pair =
      double &&
      (!opts.cover || n !== 0) &&
      n + 1 < total &&
      !(ratios[n] > 1.12 || ratios[n + 1] > 1.12);
  const active = pair ? [n, n + 1] : [n],
    next = w.units[w.units.indexOf(u) + 1];
  const current = () => findWork(w.id).units.find((t) => t.id === u.id)!;
  function persist(done = false) {
    clearTimeout(timer.current);
    const work = findWork(w.id),
      units = work.units.map((t) =>
        t.id === u.id
          ? { ...t, ...pos.current, last: Date.now(), done: done || t.done }
          : t,
      );
    const complete = units.every((t) => t.done);
    void commit([
      {
        ...work,
        units,
        ...(complete ? { status: "Concluídos", end: today() } : {}),
      },
    ]);
  }
  function interact() {
    idle.current = Date.now();
    if (state.readerFullscreen) return;
    controls(true);
    clearTimeout(hidden.current);
    hidden.current = window.setTimeout(() => controls(false), 3000);
  }
  async function changeFullscreen(enter: boolean) {
    if (switchingScreen.current || state.readerFullscreen === enter) return;
    switchingScreen.current = true;
    showExit(false);
    if (enter) {
      clearTimeout(hidden.current);
      menu("");
      set({ readerFullscreen: true });
    }
    try {
      await win.setFullscreen(enter);
      if (!enter) {
        set({ readerFullscreen: false });
        interact();
      }
    } catch (error) {
      set({ readerFullscreen: !enter });
      if (enter) interact();
      toast(error);
    } finally {
      switchingScreen.current = false;
    }
  }
  function cfg(p: Props) {
    const value = { ...opts, ...p };
    configure(value);
    void patch(w, { prefs: value });
  }
  function chooseFit(fit: string) {
    if (!continuous) {
      pos.current.offset = 0;
      if (box.current) box.current.scrollLeft = 0;
      saveLater();
    }
    cfg({ fit, zoom: 100 });
  }
  function saveLater() {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => persist(), 480);
  }
  function capture() {
    const el = box.current;
    if (!el || restoring.current) return;
    const position = pos.current;
    if (flow) {
      position.anchor = locateText(el);
      position.ratio =
        el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight);
    } else if (continuous) {
      const start = el.getBoundingClientRect(),
        nodes = el.querySelectorAll<HTMLElement>("[data-page]");
      let lo = 0,
        hi = nodes.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1,
          r = nodes[mid].getBoundingClientRect();
        if (
          horizontal
            ? opts.rtl
              ? r.left >= start.right - 1
              : r.right <= start.left + 1
            : r.bottom <= start.top + 1
        )
          lo = mid + 1;
        else hi = mid;
      }
      const e = nodes[lo];
      if (!e) return;
      const r = e.getBoundingClientRect();
      position.page = lo;
      page(lo);
      position.offset = Math.max(
        0,
        Math.min(
          0.999,
          horizontal
            ? (opts.rtl ? r.right - start.right : start.left - r.left) / r.width
            : (start.top - r.top) / r.height,
        ),
      );
    } else position.offset = el.scrollTop / Math.max(1, el.scrollHeight);
    saveLater();
  }
  function restore() {
    const el = box.current;
    if (!el) return;
    restoring.current = true;
    const p = pos.current;
    if (flow) {
      if (p.anchor) restoreText(el, p.anchor);
      else el.scrollTop = p.ratio * (el.scrollHeight - el.clientHeight);
    } else if (continuous) {
      const item = el.querySelector<HTMLElement>(
        '[data-page="' + p.page + '"]',
      );
      if (item) {
        const r = item.getBoundingClientRect(),
          a = el.getBoundingClientRect();
        if (horizontal)
          el.scrollLeft += opts.rtl
            ? r.right - a.right - p.offset * r.width
            : r.left - a.left + p.offset * r.width;
        else el.scrollTop += r.top - a.top + p.offset * r.height;
      }
    } else el.scrollTop = p.offset * el.scrollHeight;
    requestAnimationFrame(() => {
      restoring.current = false;
    });
  }
  function jump(i: number, mark?: Note) {
    i = Math.max(0, Math.min(total - 1, i));
    pos.current = {
      page: i,
      offset: mark?.offset || 0,
      anchor: mark?.anchor || "",
      ratio: 0,
    };
    page(i);
    end(false);
    saveLater();
    requestAnimationFrame(restore);
  }
  function advance(dir: number) {
    const step =
      dir > 0
        ? active.length
        : double &&
            n > 1 &&
            !(ratios[n - 1] > 1.12 || ratios[n - 2] > 1.12) &&
            !(opts.cover && n === 2)
          ? 2
          : 1;
    if (dir > 0 && n + step >= total) {
      persist(true);
      end(true);
      controls(true);
      return;
    }
    jump(n + dir * step);
  }
  function scroll(dir: number) {
    const el = box.current;
    if (!el) return;
    if (
      !horizontal &&
      el.scrollHeight > el.clientHeight + 2 &&
      (dir > 0
        ? el.scrollTop + el.clientHeight < el.scrollHeight - 2
        : el.scrollTop > 0)
    ) {
      el.scrollBy({ top: dir * el.clientHeight * 0.88, behavior: "smooth" });
      return;
    }
    if (continuous && dir > 0 && !horizontal) {
      jump(total - 1);
      persist(true);
      end(true);
      return;
    }
    advance(dir);
  }
  function mark(type: string) {
    const notes = current().notes,
      exists = notes.some((m) => m.page === n && m.type === type);
    const item = { ...pos.current, type, text: note };
    void changeUnit(w, u, {
      notes:
        exists && !note
          ? notes.filter((m) => m.page !== n || m.type !== type)
          : [...notes, item],
    });
    write("");
    toast(exists && !note ? "Marca removida" : "Página salva");
  }
  useEffect(() => {
    const save = () => persist();
    window.addEventListener("shelf-flush", save);
    return () => window.removeEventListener("shelf-flush", save);
  });
  function close() {
    persist();
    set({ reader: undefined });
  }
  function problem(msg: string) {
    void changeUnit(w, u, { src: { ...s, error: msg } });
    toast(msg);
  }
  useEffect(() => {
    if (!flow) return;
    let alive = true;
    content([]);
    blocks(s, n)
      .then((v) => {
        if (alive) content(v);
      })
      .catch(problem);
    return () => {
      alive = false;
    };
  }, [n]);
  useLayoutEffect(() => {
    restore();
  }, [opts, parts, ratios, continuous ? 0 : n, !flow && visible]);
  useReaderMouse(box, flow, opts, cfg, capture);
  useEffect(() => {
    window.addEventListener("resize", restore);
    return () => window.removeEventListener("resize", restore);
  });
  useEffect(() => {
    interact();
    const id = setInterval(() => {
      if (document.hasFocus() && Date.now() - idle.current < 60000) {
        clock.current++;
        if (clock.current >= 10) tick();
      }
    }, 1000);
    function tick() {
      if (clock.current) {
        const day = today();
        void updateMeta({
          daily: {
            ...state.meta.daily,
            [day]: (state.meta.daily[day] || 0) + clock.current,
          },
        });
        clock.current = 0;
      }
    }
    return () => {
      clearInterval(id);
      clearTimeout(timer.current);
      clearTimeout(hidden.current);
      tick();
      release(s);
    };
  }, []);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        ["INPUT", "TEXTAREA", "SELECT"].includes(
          (e.target as HTMLElement)?.tagName,
        )
      )
        return;
      const k = pref().shortcuts;
      interact();
      if (
        state.readerFullscreen &&
        ["Escape", k.full, k.settings].includes(e.key)
      ) {
        e.preventDefault();
        return;
      }
      if (e.key === "Escape") {
        if (panel) menu("");
        else close();
      } else if (e.key === k.full) void changeFullscreen(true);
      else if (e.key === k.mark) mark("Marcador");
      else if (e.key === k.settings) menu("Ajustes");
      else if (e.key === k.next || e.key === k.prev)
        advance((e.key === k.next ? 1 : -1) * (opts.rtl ? -1 : 1));
      else if (
        [" ", "PageDown", "ArrowDown", "PageUp", "ArrowUp"].includes(e.key)
      )
        scroll(e.key.endsWith("Up") ? -1 : 1);
      else if (e.key === "Home") jump(0);
      else if (e.key === "End") jump(total - 1);
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  useEffect(() => {
    if (continuous || flow) return;
    let alive = true;
    const id = window.setTimeout(async () => {
      for (const index of [n + active.length, n - 1])
        if (index >= 0 && index < total && alive) {
          try {
            const src = await imageAt(s, index, 1200);
            const i = await decode(src);
            URL.revokeObjectURL(src);
            if (alive && double)
              ratio((r) => ({ ...r, [index]: i.width / i.height }));
          } catch {}
        }
    }, 350);
    return () => {
      alive = false;
      clearTimeout(id);
    };
  }, [n, continuous, pair]);
  const bind = (k: string) => ({
    value: opts[k],
    on: (v: any) => cfg({ [k]: v }),
  });
  const toggle = (name: string) => menu(panel === name ? "" : name);
  const style = {
    "--zoom": opts.zoom / 100,
    "--gap": (opts.gap ?? 0) + "px",
    background: opts.bg,
  } as CSSProperties;
  return (
    <div
      className={flow ? "reader" : "reader fixedPages"}
      data-fullscreen={fullscreen}
      style={style}
      onPointerMove={(e) => {
        interact();
        if (!fullscreen) return;
        const nearExit =
          e.clientY <= 104 && Math.abs(e.clientX - window.innerWidth / 2) <= 88;
        if (exitVisible !== nearExit) showExit(nearExit);
      }}
      onPointerLeave={() => showExit(false)}
      onPointerDown={interact}
      onWheel={() => {
        idle.current = Date.now();
      }}
    >
      <div
        className={
          flow
            ? "viewport prose"
            : [
                "viewport",
                horizontal ? "horizontal" : continuous ? "vertical" : "spread",
                fitClass,
                rotated ? "rotated" : "",
              ].join(" ")
        }
        ref={box}
        onScroll={capture}
        style={{
          filter:
            "brightness(" +
            opts.brightness +
            "%) contrast(" +
            opts.contrast +
            "%)",
          direction: horizontal && opts.rtl ? "rtl" : "ltr",
          ...(flow
            ? {
                fontSize: opts.size,
                fontFamily: opts.font,
                lineHeight: opts.line,
                paddingInline: opts.margin + "%",
                color:
                  parseInt(opts.bg.slice(1, 3), 16) > 150 ? "#161616" : "#eee",
              }
            : {}),
          ...(continuous || flow
            ? {}
            : {
                flexDirection:
                  !!opts.rtl !== !!opts.reverse ? "row-reverse" : "row",
                alignItems:
                  opts.align === "Topo"
                    ? "flex-start"
                    : opts.align === "Base"
                      ? "safe flex-end"
                      : "safe center",
              }),
        }}
        onClick={(e) => {
          if (window.getSelection()?.toString()) return;
          const x = e.clientX / window.innerWidth;
          if (x < 0.22 || x > 0.78)
            scroll((x < 0.22 ? -1 : 1) * (opts.rtl ? -1 : 1));
          else if (!fullscreen) controls(!show);
        }}
        onWheel={(e) => {
          if (e.ctrlKey) return;
          const el = e.currentTarget;
          if (horizontal && el.scrollHeight <= el.clientHeight + 2) {
            el.scrollLeft += e.deltaY * (opts.rtl ? -1 : 1);
          } else if (
            !continuous &&
            el.scrollHeight <= el.clientHeight + 2 &&
            Math.abs(e.deltaY) > 12
          ) {
            const now = Date.now();
            if (now - (+el.dataset.t! || 0) > 320) advance(Math.sign(e.deltaY));
            el.dataset.t = String(now);
          }
        }}
      >
        {flow
          ? parts.map((b, i) => (
              <div
                key={i}
                data-block={i}
                className={b.tag.startsWith("h") ? "heading" : ""}
              >
                {b.img ? (
                  <PageImage
                    s={s}
                    n={n}
                    opts={opts}
                    asset={b.img}
                    ready={() => restore()}
                  />
                ) : (
                  b.text
                )}
              </div>
            ))
          : (continuous ? s.pages.map((_, i) => i) : active).map((i) => (
              <div
                className="sheet"
                key={i}
                data-page={i}
                style={
                  {
                    aspectRatio: rotated
                      ? 1 / (ratios[i] || 0.68)
                      : ratios[i] || 0.68,
                  } as CSSProperties
                }
              >
                <PageImage
                  s={s}
                  n={i}
                  opts={opts}
                  ready={(r) =>
                    ratio((prev) =>
                      prev[i] === r ? prev : { ...prev, [i]: r },
                    )
                  }
                  fail={problem}
                />
              </div>
            ))}
      </div>
      {fullscreen && exitVisible && (
        <button
          type="button"
          className="exitFullscreen"
          aria-label="Sair da tela cheia"
          onClick={() => changeFullscreen(false)}
        >
          <X size={22} aria-hidden="true" />
        </button>
      )}
      {visible && (
        <>
          <header className="readtop">
            <B icon={ArrowLeft} label="Voltar" onClick={close} />
            <div className="grow truncate">
              <strong>{state.privateMode ? "••••" : w.title}</strong> ·{" "}
              {state.privateMode ? s.format : unitName(u)}
            </div>
            {!flow && (
              <>
                <div
                  className="fitButtons"
                  role="group"
                  aria-label="Enquadramento da página"
                >
                  {fitButtons.map(({ fit, Icon }) => (
                    <B
                      key={fit}
                      label={"Ajustar à " + fit.toLowerCase()}
                      aria-pressed={opts.fit === fit && opts.zoom === 100}
                      onClick={() => chooseFit(fit)}
                    >
                      Fit <Icon size={16} aria-hidden="true" />
                    </B>
                  ))}
                </div>
                <B
                  icon={ZoomOut}
                  label="Afastar"
                  onClick={() => cfg({ zoom: Math.max(25, opts.zoom - 10) })}
                />
                {opts.zoom}%
                <B
                  icon={ZoomIn}
                  label="Aproximar"
                  onClick={() => cfg({ zoom: Math.min(400, opts.zoom + 10) })}
                />
              </>
            )}
            <B
              icon={Images}
              label="Miniaturas"
              onClick={() => toggle("Miniaturas")}
            />
            <B
              icon={List}
              label="Sumário e anotações"
              onClick={() => toggle("Sumário")}
            />
            {[Bookmark, Heart].map((Icon, i) => {
              const type = i ? "Favorita" : "Marcador";
              return (
                <B
                  key={type}
                  icon={Icon}
                  label={type}
                  className={
                    u.notes.some((m) => m.type === type && m.page === n)
                      ? "active"
                      : ""
                  }
                  onClick={() => mark(type)}
                />
              );
            })}
            <B
              icon={Settings2}
              label="Ajustes do leitor"
              onClick={() => toggle("Ajustes")}
            />
            <B
              icon={Expand}
              label="Tela cheia"
              onClick={() => changeFullscreen(true)}
            />
          </header>
          <footer className="readbottom">
            <B
              icon={ChevronLeft}
              label="Anterior"
              onClick={() => advance(-1)}
            />
            <input
              aria-label="Progresso"
              type="range"
              min={1}
              max={total}
              value={n + 1}
              onChange={(e) => jump(+e.target.value - 1)}
            />
            <input
              aria-label={flow ? "Trecho" : "Página"}
              type="number"
              min={1}
              max={total}
              key={n}
              defaultValue={n + 1}
              onKeyDown={(e) => {
                if (e.key === "Enter") jump(+e.currentTarget.value - 1);
              }}
            />{" "}
            / {total}
            <B icon={ChevronRight} label="Próxima" onClick={() => advance(1)} />
            <B
              icon={BookOpenCheck}
              label="Concluir"
              onClick={() => {
                persist(true);
                end(true);
              }}
            />
          </footer>
        </>
      )}
      {!fullscreen && panel && (
        <aside className="readerPanel">
          <div className="row between">
            <h2>{panel}</h2>
            <B icon={X} label="Fechar" onClick={() => menu("")} />
          </div>
          {panel === "Ajustes" ? (
            <div className="stack">
              {flow ? (
                <>
                  <Input
                    label="Fonte"
                    options={[
                      "Georgia",
                      "Manrope Variable",
                      "Arial",
                      "Cambria",
                      "Verdana",
                    ]}
                    {...bind("font")}
                  />
                  {[
                    ["size", "Texto", 14, 48, 1],
                    ["margin", "Margens", 2, 30, 1],
                    ["line", "Entrelinhas", 1, 2.5, 0.1],
                  ].map(([k, label, min, max, step]) => (
                    <Input
                      key={k}
                      label={String(label)}
                      type="range"
                      min={min}
                      max={max}
                      step={step}
                      {...bind(String(k))}
                    />
                  ))}
                </>
              ) : (
                <>
                  <Input
                    label="Modo"
                    options={modes}
                    value={opts.mode}
                    on={(mode) =>
                      cfg({
                        mode,
                        ...(mode === "Webtoon"
                          ? { gap: 0, zoom: 100, fit: "Largura" }
                          : {}),
                      })
                    }
                  />
                  <Input
                    label="Ajustar à"
                    options={["Janela", "Altura", "Largura"]}
                    value={opts.fit}
                    on={chooseFit}
                  />
                  <Input
                    label="Espaçamento"
                    type="range"
                    min={0}
                    max={50}
                    {...bind("gap")}
                  />
                  <Input
                    label="Direita para esquerda"
                    type="checkbox"
                    {...bind("rtl")}
                  />
                  {double && (
                    <>
                      <Input
                        label="Capa isolada"
                        type="checkbox"
                        {...bind("cover")}
                      />
                      <Input
                        label="Inverter par"
                        type="checkbox"
                        {...bind("reverse")}
                      />
                      <Input
                        label="Alinhamento"
                        options={["Centro", "Topo", "Base"]}
                        {...bind("align")}
                      />
                    </>
                  )}
                  <Input
                    label="Recortar margens"
                    type="checkbox"
                    {...bind("crop")}
                  />
                  <B
                    icon={RotateCw}
                    onClick={() =>
                      cfg({ rotation: (opts.rotation + 90) % 360 })
                    }
                  >
                    Girar 90°
                  </B>
                </>
              )}
              <Input
                label="Brilho"
                type="range"
                min={30}
                max={180}
                {...bind("brightness")}
              />
              <Input
                label="Contraste"
                type="range"
                min={40}
                max={200}
                {...bind("contrast")}
              />
              <Input type="color" label="Fundo" {...bind("bg")} />
              <Input
                label="Ocultar controles"
                type="checkbox"
                {...bind("auto")}
              />
              <B
                onClick={() => {
                  void updateMeta({
                    settings: {
                      ...pref(),
                      reading: { ...pref().reading, [w.type || "Mangá"]: opts },
                    },
                  });
                  toast("Padrão salvo");
                }}
              >
                Usar para {w.type || "Mangá"}
              </B>
            </div>
          ) : panel === "Miniaturas" ? (
            <div className="thumbnails">
              {s.pages.map((p, i) => (
                <button key={i} onClick={() => jump(i)}>
                  <PageImage s={s} opts={{}} n={i} thumb />
                  {i + 1}
                </button>
              ))}
            </div>
          ) : (
            <div className="stack">
              {(s.toc?.length
                ? s.toc
                : w.units.map((t) => [unitName(t), t] as const)
              ).map(([name, t], i) => (
                <B
                  key={i}
                  onClick={() => {
                    if (typeof t === "number") jump(t);
                    else {
                      persist();
                      readUnit(t);
                    }
                    menu("");
                  }}
                >
                  {name}
                </B>
              ))}
              <Input label="Anotação" type="textarea" value={note} on={write} />
              <B
                icon={MessageSquare}
                disabled={!note.trim()}
                onClick={() => mark("Anotação")}
              >
                Salvar anotação
              </B>
              {u.notes.map((m, i) => (
                <div key={i} className="row">
                  <B onClick={() => jump(m.page, m)}>
                    {m.page + 1} • {m.text || m.type}
                  </B>
                  <B
                    icon={X}
                    label="Excluir marca"
                    onClick={() =>
                      changeUnit(w, u, {
                        notes: u.notes.filter((x) => x !== m),
                      })
                    }
                  />
                </div>
              ))}
              {["obra", "unidade"].map((k) => (
                <B
                  key={k}
                  onClick={async () => {
                    const src = await imageAt(s, n, 1300);
                    try {
                      const img = await resize(src, 1200);
                      if (k === "obra") await patch(w, { cover: img });
                      else await changeUnit(w, u, { art: img });
                      toast("Capa atualizada");
                    } finally {
                      URL.revokeObjectURL(src);
                    }
                  }}
                >
                  Usar como capa da {k}
                </B>
              ))}
            </div>
          )}
        </aside>
      )}
      {!fullscreen && finished && (
        <div className="finish stack">
          <h2>Leitura concluída</h2>
          {next && (
            <B className="primary" onClick={() => readUnit(next)}>
              Continuar • {unitName(next)} ({next.src.format})
            </B>
          )}
          <B onClick={close}>Voltar à biblioteca</B>
          <B onClick={() => end(false)}>Continuar aqui</B>
        </div>
      )}
    </div>
  );
}
