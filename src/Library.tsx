import { useLayoutEffect, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  Heart,
  BookOpen,
  PenLine,
  MoreHorizontal,
  Star,
  FolderOpen,
  FolderPlus,
  ArchiveRestore,
  Trash2,
  Shuffle,
  ArrowLeft,
  ChevronRight,
  ChevronDown,
  SlidersHorizontal,
  ArrowDownAZ,
  ArrowUpAZ,
  CheckCircle2,
  Plus,
  FilePlus2,
  Layers,
  RefreshCw,
  X,
  CheckSquare,
  Settings2,
  ExternalLink,
  AlertCircle,
} from "lucide-react";
import { B, Input, Cover, Reorder } from "./ui";
import { views, Statistics, Settings } from "./System";
import { org } from "./Forms";
import {
  type Work,
  type Props,
  percent,
  pages,
  latest,
  resume,
  unitName,
  counts,
  matches,
  natural,
  unique,
  statuses,
  progress,
  reflow,
  parent,
  today,
} from "./model";
import {
  set,
  state,
  useStore,
  modal,
  patch,
  commit,
  navigate,
  pick,
  settings,
  readUnit,
  relink,
  missing,
  profileNames,
  pref,
} from "./store";
import { call } from "./native";
export function allowed(ws: Work[]) {
  const secret = state.meta.profiles.filter(
    (p: Props) => p.private && !state.meta.revealed,
  );
  return ws.filter(
    (w) =>
      !w.deleted &&
      !secret.some(
        (p: Props) =>
          w.collections.includes(p.name) || (p.smart && matches(w, p.rules)),
      ),
  );
}
export function welcomeActions() {
  return (
    <div className="row wrap">
      <B icon={FilePlus2} className="primary" onClick={() => pick()}>
        Importar arquivos
      </B>
      <B icon={FolderPlus} className="secondary" onClick={() => pick(true)}>
        Adicionar pasta
      </B>
    </div>
  );
}
export function Welcome() {
  return (
    <div className="welcome">
      <div className="hero">
        <div>
          <h1>
            Sua estante
            <br />
            começa aqui.
          </h1>
          <p>
            Reúna seus mangás e quadrinhos em um só lugar. O MangaShelf organiza
            os volumes sem mover seus arquivos.
          </p>
          {welcomeActions()}
        </div>
      </div>
      <div
        className="dropzone"
        onClick={() => pick()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter") void pick();
        }}
      >
        <div className="dropicon">
          <Layers size={29} />
        </div>
        <div>
          <h3>Arraste arquivos ou pastas para cá</h3>
          <p>
            PDF, EPUB, CBZ, CBR, ZIP, RAR e pastas com imagens JPG, PNG ou WEBP
          </p>
        </div>
      </div>
    </div>
  );
}
function open(w: Work) {
  set({ detail: w.id });
  document.querySelector(".detail")?.scrollTo(0, 0);
}
function favorite(w: Work) {
  return (
    <B
      icon={Heart}
      label={w.fav ? "Remover dos favoritos" : "Favoritar"}
      className={w.fav ? "loved" : ""}
      onClick={() => patch(w, { fav: !w.fav })}
    />
  );
}
function random(ws: Work[]) {
  return (
    <B
      icon={Shuffle}
      disabled={!ws.length}
      label="Sortear obra"
      onClick={() => open(ws[Math.floor(Math.random() * ws.length)])}
    />
  );
}
function select(w: Work, ws: Work[], shift: boolean) {
  const { selected } = state,
    last = ws.findIndex((x) => x.id === selected.at(-1)),
    idx = ws.indexOf(w);
  set({
    selected:
      shift && last >= 0
        ? unique([
            ...selected,
            ...ws
              .slice(Math.min(idx, last), Math.max(idx, last) + 1)
              .map((x) => x.id),
          ])
        : selected.includes(w.id)
          ? selected.filter((id) => id !== w.id)
          : [...selected, w.id],
  });
}
function Card({
  w,
  ws,
  row = false,
  home = false,
}: {
  w: Work;
  ws: Work[];
  row?: boolean;
  home?: boolean;
}) {
  const { filter, privateMode, selected } = useStore(),
    p = pref(),
    sel = selected.includes(w.id),
    show = (k: string) =>
      !p.hide.includes(k) && (home || p.view !== "Só capas");
  const [more, expand] = useState(false),
    bad = w.units.some((u) => u.src.error);
  const read = resume(w),
    value = percent(w);
  return (
    <article
      className={"book " + (sel ? "selected " : "") + (row ? "line" : "")}
      onMouseLeave={() => expand(false)}
    >
      <div className="poster">
        <button
          className="hit"
          aria-label={privateMode ? "Obra" : w.title}
          onClick={(e) => {
            if (e.ctrlKey || e.shiftKey || selected.length)
              select(w, ws, e.shiftKey);
            else open(w);
          }}
          onDoubleClick={() => readUnit(read)}
        >
          <Cover w={w} />
        </button>
        {show("Formato") && !row && (
          <span className="format">
            {filter.format ||
              unique(w.units.map((u) => u.src.format)).join(" · ")}
          </span>
        )}
        {show("Conclusão") && w.status === "Concluídos" && (
          <CheckCircle2 className="done" />
        )}
        {show("Favorito") && w.fav && !row && (
          <Heart size={19} className="fav" />
        )}
        {show("Progresso") && !!latest(w) && (
          <progress value={value} max={100} />
        )}
        {!row && (
          <div className="quick">
            <B icon={BookOpen} label="Ler" onClick={() => readUnit(read)} />
            {favorite(w)}
            <B
              icon={PenLine}
              label="Editar"
              onClick={() => modal("edit", { id: w.id })}
            />
          </div>
        )}
      </div>
      <div className="grow min-w-0">
        {show("Título") && (
          <button
            className="title"
            onClick={(e) =>
              e.shiftKey || e.ctrlKey || selected.length
                ? select(w, ws, e.shiftKey)
                : open(w)
            }
          >
            {privateMode ? "••••••" : w.title}
          </button>
        )}
        {!privateMode && show("Autor") && (
          <small className="truncate">
            {w.authors.join(", ") || (read ? unitName(read) : "")}
          </small>
        )}
        {!privateMode && filter.format && (
          <small>
            {w.units
              .filter((u) => u.src.format === filter.format)
              .map(unitName)
              .join(", ")}
          </small>
        )}
        {bad && <small className="error">⚠ Fonte indisponível</small>}
        {(row || !!w.rating || show("Páginas")) && (
          <small>
            {show("Avaliação") && w.rating != null ? "★ " + w.rating + " " : ""}
            {show("Páginas") && pages(w) ? pages(w) + " pág. " : ""}
            {row && show("Progresso") && value + "%"}
          </small>
        )}
        {row && p.view === "Detalhada" && !privateMode && (
          <p className="truncate">{w.summary || w.tags.join(", ")}</p>
        )}
      </div>
      {row && (
        <>
          {show("Favorito") && favorite(w)}
          <B icon={BookOpen} label="Ler" onClick={() => readUnit(read)} />
        </>
      )}
      {show("Opções") && (
        <B
          className="more"
          icon={MoreHorizontal}
          label="Opções"
          onClick={() => expand(!more)}
        />
      )}
      {more && (
        <div className="popover">
          <B icon={CheckSquare} onClick={() => select(w, ws, false)}>
            Selecionar
          </B>
          <B icon={PenLine} onClick={() => modal("edit", { id: w.id })}>
            Editar
          </B>
          <B icon={Trash2} onClick={() => modal("remove", { id: w.id })}>
            Remover
          </B>
        </div>
      )}
    </article>
  );
}
function Grid({ ws }: { ws: Work[] }) {
  const el = useRef<HTMLDivElement>(null),
    [width, measure] = useState(800),
    p = pref(),
    row = views.indexOf(p.view) > 1;
  useLayoutEffect(() => {
    const o = new ResizeObserver(() => measure(el.current?.clientWidth || 800));
    o.observe(el.current!);
    return () => o.disconnect();
  }, []);
  const cols = row
      ? 1
      : Math.max(1, Math.floor((width + p.gap) / (p.size + p.gap))),
    size = (width - p.gap * (cols - 1)) / cols;
  const height = row
    ? p.view === "Compacta"
      ? 83
      : 146
    : size * 1.5 + (p.view === "Só capas" ? 0 : 100) + p.gap;
  const v = useVirtualizer({
    count: Math.ceil(ws.length / cols),
    getScrollElement: () => document.querySelector("main"),
    estimateSize: () => height,
    overscan: 3,
    scrollMargin: el.current?.offsetTop || 0,
  });
  useLayoutEffect(() => v.measure(), [height, ws.length]);
  return (
    <div ref={el} className="gridspace" style={{ height: v.getTotalSize() }}>
      {v.getVirtualItems().map((item) => (
        <div
          key={item.index}
          ref={v.measureElement}
          data-index={item.index}
          className="bookrow"
          style={{
            gridTemplateColumns: "repeat(" + cols + ",minmax(0,1fr))",
            transform:
              "translateY(" + (item.start - v.options.scrollMargin) + "px)",
            paddingBottom: row ? 8 : p.gap,
          }}
        >
          {ws.slice(item.index * cols, (item.index + 1) * cols).map((w) => (
            <Card key={w.id} w={w} ws={ws} row={row} />
          ))}
        </div>
      ))}
    </div>
  );
}
function Shelf({ label, ws }: { label: string; ws: Work[] }) {
  return !ws.length ? null : (
    <section className="shelf">
      <div className="row between">
        <h2>{label}</h2>
        {["Adicionados recentemente", "Continuar lendo", "Favoritos"].includes(
          label,
        ) && (
          <B icon={ChevronRight} onClick={() => navigate(label)}>
            Ver tudo
          </B>
        )}
      </div>
      <div className="rail">
        {ws.slice(0, 24).map((w) => (
          <Card key={w.id} w={w} ws={ws} home />
        ))}
      </div>
    </section>
  );
}
function similar(ws: Work[], w: Work) {
  const all = (x: Work) => [...x.tags, ...x.authors, ...x.genres],
    ref = new Set(all(w)),
    score = (x: Work) => all(x).filter((k) => ref.has(k)).length;
  return ws
    .filter((x) => x.id !== w.id && score(x) > 0)
    .sort((a, b) => score(b) - score(a));
}
function Home({ ws }: { ws: Work[] }) {
  const { privateMode } = useStore(),
    p = pref();
  if (!ws.length) return <Welcome />;
  const recent = ws.slice().sort((a, b) => latest(b) - latest(a)),
    w = recent[0],
    u = resume(w)!;
  return (
    <>
      <div
        className="hero banner"
        style={
          !privateMode && w.bg
            ? {
                backgroundImage:
                  "linear-gradient(90deg,#090a11 3%,#090a1199 60%,transparent),url(" +
                  w.bg +
                  ")",
              }
            : {}
        }
      >
        <div>
          <p>{latest(w) ? "Última leitura" : "Na sua biblioteca"}</p>
          <h1>{privateMode ? "••••••" : w.title}</h1>
          <p>
            {privateMode ? "" : unitName(u)} · {percent(w)}% lido
          </p>
          <div className="row">
            <B icon={BookOpen} className="primary" onClick={() => readUnit(u)}>
              {latest(w) ? "Continuar leitura" : "Ler agora"}
            </B>
            {random(ws)}
          </div>
        </div>
        <button onClick={() => open(w)} className="bannerCover">
          <Cover w={w} />
        </button>
      </div>
      {p.sections
        .filter((l: string) => !p.hidden.includes(l + "#"))
        .map((label: string) =>
          label === "Coleções" ? (
            <Organization key={label} group="Coleções" ws={ws} home />
          ) : (
            <Shelf
              key={label}
              label={label}
              ws={
                label === "Continuar lendo"
                  ? recent.filter((x) => latest(x) && x.status !== "Concluídos")
                  : label === "Favoritos"
                    ? ws.filter((x) => x.fav)
                    : label === "Adicionados recentemente"
                      ? ws.slice().sort((a, b) => b.added - a.added)
                      : similar(ws, w)
              }
            />
          ),
        )}
    </>
  );
}
function Organization({
  group,
  ws,
  home = false,
}: {
  group: string;
  ws: Work[];
  home?: boolean;
}) {
  const { meta, privateMode } = useStore(),
    key = org[group],
    countsByName = new Map(counts(ws, key)),
    profiles: Props[] = meta.profiles.filter(
      (p: Props) => p.key === key && (!p.private || meta.revealed),
    );
  const names = unique([
    ...profiles.map((p) => p.name),
    ...countsByName.keys(),
  ]).sort(natural);
  if (!names.length && home) return null;
  return (
    <section className="stack">
      <div className="row between">
        {home ? <h2>{group}</h2> : <h1>{group}</h1>}
        {key !== "folders" && (
          <B icon={Plus} onClick={() => modal("profile", { group })}>
            Criar
          </B>
        )}
      </div>
      <div className="profiles">
        {names.map((name) => {
          const p = profiles.find((p) => p.name === name),
            count = p?.smart
              ? ws.filter((w) => matches(w, p.rules)).length
              : countsByName.get(name) || 0;
          return (
            <button
              key={name}
              style={{ borderLeftColor: p?.color || "var(--accent)" }}
              onClick={() => navigate(group, name)}
            >
              {p?.art && !privateMode && <img className="mini" src={p.art} />}
              <div className="min-w-0">
                <strong>
                  {p?.icon} {p?.fav ? "♥ " : ""}
                  {privateMode ? "••••" : name}
                </strong>
                <small>
                  {count} obras {p?.category}
                </small>
              </div>
            </button>
          );
        })}
      </div>
      {!names.length && <p>Nenhum item cadastrado.</p>}
    </section>
  );
}
export function Detail({ w }: { w: Work }) {
  const { works, privateMode, meta } = useStore(),
    u = resume(w)!;
  if (!u) return <B onClick={() => set({ detail: undefined })}>Voltar</B>;
  return (
    <div className="detail">
      <div className="detailbg">
        {!privateMode && w.bg ? <img src={w.bg} /> : <Cover w={w} />}
      </div>
      <B icon={ArrowLeft} onClick={() => set({ detail: undefined })}>
        Voltar
      </B>
      <div className="intro">
        <Cover w={w} />
        <div className="stack">
          <h1>{privateMode ? "••••••" : w.title}</h1>
          {!privateMode && (
            <>
              <div className="row wrap">
                {[...w.authors, ...w.artists].map((n, i) => (
                  <B
                    key={i}
                    className="link"
                    onClick={() =>
                      navigate(i < w.authors.length ? "Autores" : "Artistas", n)
                    }
                  >
                    {n}
                  </B>
                ))}
                {w.rating != null && <span>★ {w.rating}/10</span>}
                {w.year} {w.type}
              </div>
              <div className="row wrap">
                {w.tags.map((n) => (
                  <button
                    key={n}
                    className="chip"
                    style={{
                      borderColor: meta.profiles.find(
                        (p: Props) => p.key === "tags" && p.name === n,
                      )?.color,
                    }}
                    onClick={() => navigate("Tags", n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <p>{w.summary}</p>
              {w.link && (
                <B
                  icon={ExternalLink}
                  className="link"
                  onClick={() => call("link", { path: w.link })}
                >
                  Referência
                </B>
              )}
            </>
          )}
          <div className="row">
            <progress max={100} value={percent(w)} />
            {percent(w)}%
          </div>
          <div className="row wrap">
            {w.deleted ? (
              <B
                icon={ArchiveRestore}
                onClick={() => patch(w, { deleted: false })}
              >
                Restaurar
              </B>
            ) : (
              <B
                className="primary"
                icon={BookOpen}
                onClick={() => readUnit(u)}
              >
                {latest(w) ? "Continuar leitura" : "Ler"}
              </B>
            )}
            {favorite(w)}
            <B icon={PenLine} onClick={() => modal("edit", { id: w.id })}>
              Editar
            </B>
            <B
              label="Adicionar à coleção"
              icon={FolderPlus}
              onClick={() => modal("collection", { id: w.id })}
            />
            <B
              label="Abrir localização"
              icon={FolderOpen}
              onClick={() => call("show", { path: u.src.path })}
            />
          </div>
        </div>
      </div>
      <h2>Volumes e capítulos</h2>
      {w.units.map((t, i) => (
        <div className="unit row" key={t.id}>
          <Cover w={w} u={t} />
          <div className="grow min-w-0">
            <strong>{privateMode ? "••••••" : unitName(t)}</strong>
            <small className="truncate" title={t.src.path}>
              {t.src.format} ·{" "}
              {!reflow(t.src) && t.src.pages.length + " pág. · "}
              {Math.floor(progress(t) * 100)}% {t.done ? "✓ Concluído" : ""}{" "}
              {t.last ? " · " + new Date(t.last).toLocaleString("pt-BR") : ""}
            </small>
            {t.src.error && <small className="error">{t.src.error}</small>}
          </div>
          <Reorder
            items={w.units}
            index={i}
            on={(units) => patch(w, { units, manual: true })}
          />
          <B
            icon={PenLine}
            label="Editar volume ou capítulo"
            onClick={() => modal("unit", { id: w.id, unit: t.id })}
          />
          {t.src.error === "Ausente" && !w.deleted ? (
            <div className="row wrap missingControls">
              <B
                icon={FolderOpen}
                onClick={() =>
                  modal("missing", {
                    choice: { action: "replace", paths: [t.src.path] },
                  })
                }
              >
                Mudar caminho
              </B>
              <B
                label="Remover ausente"
                className="danger"
                icon={Trash2}
                onClick={() =>
                  modal("missing", {
                    choice: { action: "remove", paths: [t.src.path] },
                  })
                }
              />
            </div>
          ) : (
            <B
              icon={FolderOpen}
              label="Religar fonte"
              onClick={() => relink(w, t)}
            />
          )}
          <B
            icon={RefreshCw}
            label="Tentar novamente"
            onClick={() => relink(w, t, false)}
          />
          {t.src.error !== "Ausente" && (
            <B icon={BookOpen} label="Abrir" onClick={() => readUnit(t)} />
          )}
        </div>
      ))}
      <Shelf label="Obras semelhantes" ws={similar(allowed(works), w)} />
      <div className="row wrap foot">
        {!w.deleted && (
          <B onClick={() => modal("remove", { id: w.id })}>
            Remover da biblioteca
          </B>
        )}
        <B
          className="danger"
          onClick={() => modal("remove", { id: w.id, disk: true })}
        >
          Excluir do computador
        </B>
      </div>
    </div>
  );
}
function ReadingHistory({ items }: { items: Work[] }) {
  const { meta, privateMode } = useStore(),
    [size, more] = useState(25);
  const ws = new Map(items.map((w) => [w.id, w])),
    entries = meta.history.filter((h: Props) => ws.has(h.id));
  if (!entries.length) return null;
  return (
    <details style={{ marginTop: 16 }}>
      <summary>Sessões de leitura · {entries.length}</summary>
      {entries.slice(0, size).map((h: Props, i: number) => {
        const w = ws.get(h.id)!,
          u = w.units.find((x) => x.id === h.unit);
        return (
          <div className="row between" key={i}>
            <small>{new Date(h.time).toLocaleString("pt-BR")}</small>
            <B onClick={() => readUnit(u || resume(w))}>
              {privateMode ? "••••" : w.title + " · " + (u ? unitName(u) : "")}
            </B>
          </div>
        );
      })}
      {size < entries.length && (
        <B onClick={() => more(size + 25)}>Mostrar mais</B>
      )}
    </details>
  );
}
export function Library() {
  const { works, screen, filter, meta, group, selected, privateMode } =
      useStore(),
    p = pref(),
    ws = allowed(works);
  if (screen === "Início") return <Home ws={ws} />;
  if (screen === "Estatísticas") return <Statistics works={ws} />;
  if (screen === "Configurações") return <Settings />;
  const key = org[screen];
  if (key && !group) return <Organization group={screen} ws={ws} />;
  const profile = meta.profiles.find(
    (p: Props) => p.name === group && p.key === key,
  );
  let items = (
    screen === "Lixeira" ? works.filter((w) => w.deleted && w.units.length) : ws
  ).filter((w) => matches(w, filter));
  if (group)
    items = items.filter((w) =>
      key === "folders"
        ? w.units.some((u) => parent(u.src.path) === group)
        : profile?.smart
          ? matches(w, profile.rules)
          : w[key].includes(group),
    );
  if (screen === "Favoritos") items = items.filter((w) => w.fav);
  if (screen === "Continuar lendo" || screen === "Histórico")
    items = items.filter(
      (w) => latest(w) && (screen === "Histórico" || w.status !== "Concluídos"),
    );
  if (statuses.includes(screen))
    items = items.filter((w) => w.status === screen);
  const ratings = items.filter((w) => w.rating != null),
    history = ["Histórico", "Continuar lendo"].includes(screen),
    recent = screen === "Adicionados recentemente";
  const sort = history ? "Última leitura" : recent ? "Adição" : p.sort;
  const by = (w: Work) =>
    sort === "Adição"
      ? w.added
      : sort === "Última leitura"
        ? latest(w)
        : sort === "Progresso"
          ? percent(w)
          : sort === "Avaliação"
            ? w.rating || 0
            : 0;
  items.sort((a, b) => {
    if (profile?.order?.length)
      return (
        (profile.order.indexOf(a.id) + 1 || Infinity) -
        (profile.order.indexOf(b.id) + 1 || Infinity)
      );
    return (
      ((sort === "Título" ? natural(a.title, b.title) : by(a) - by(b)) ||
        natural(a.title, b.title)) * (history || recent || p.desc ? -1 : 1)
    );
  });
  return (
    <div className="catalog">
      <div className="row between">
        <div className="row">
          {group && (
            <B
              label="Voltar"
              icon={ArrowLeft}
              onClick={() => navigate(screen)}
            />
          )}
          <h1>{privateMode && group ? "••••••" : group || screen}</h1>
          <small>{items.length}</small>
        </div>
        <div className="row">
          {group && key !== "folders" && (
            <B
              icon={PenLine}
              onClick={() => modal("profile", { group: screen, name: group })}
            >
              Editar
            </B>
          )}
          {random(items)}
          {screen === "Biblioteca" && !privateMode && (
            <B
              icon={Layers}
              disabled={!!state.busy}
              onClick={async () => {
                await missing();
                if (!state.modal && !state.busy)
                  modal("organize", {
                    ids: allowed(state.works).map((w) => w.id),
                  });
              }}
            >
              Organizar
            </B>
          )}
          <B
            icon={SlidersHorizontal}
            className={Object.values(filter).some(Boolean) ? "active" : ""}
            onClick={() => modal("filters")}
          >
            Filtros
          </B>
        </div>
      </div>
      {group && !privateMode && (
        <div
          className="profileInfo"
          style={
            !privateMode && profile?.bg
              ? {
                  backgroundImage:
                    "linear-gradient(#15151acc,#15151acc),url(" +
                    profile.bg +
                    ")",
                }
              : {}
          }
        >
          {profile?.art && !privateMode && (
            <img className="mini" src={profile.art} />
          )}
          <p>
            {profile?.description} {profile?.aliases} {profile?.country}{" "}
            {profile?.children}
          </p>
          {profile?.links?.split(/[\s,]+/).map((path: string) => (
            <B
              key={path}
              icon={ExternalLink}
              onClick={() => call("link", { path })}
            >
              {path}
            </B>
          ))}
          {!!ratings.length && (
            <small>
              Média pessoal ·{" "}
              {(
                ratings.reduce((sum, w) => sum + Number(w.rating), 0) /
                ratings.length
              ).toFixed(1)}
            </small>
          )}
        </div>
      )}
      {screen === "Histórico" && <ReadingHistory items={items} />}
      <div className="row wrap toolbar">
        {selected.length ? (
          <>
            <B
              icon={X}
              label="Limpar seleção"
              onClick={() => set({ selected: [] })}
            />
            {selected.length} selecionadas
            <B icon={PenLine} onClick={() => modal("bulk")}>
              Editar em massa
            </B>
            {screen === "Lixeira" ? (
              <B
                onClick={() => {
                  void commit(
                    works
                      .filter((w) => selected.includes(w.id))
                      .map((w) => ({ ...w, deleted: false })),
                  );
                  set({ selected: [] });
                }}
              >
                Restaurar
              </B>
            ) : (
              <B icon={Trash2} onClick={() => modal("remove")}>
                Remover
              </B>
            )}
          </>
        ) : (
          <>
            {!history && !recent && (
              <>
                <Input
                  label=""
                  options={[
                    "Título",
                    "Adição",
                    "Última leitura",
                    "Progresso",
                    "Avaliação",
                  ]}
                  value={sort}
                  on={(sort) => settings({ sort })}
                />
                <B
                  icon={p.desc ? ArrowUpAZ : ArrowDownAZ}
                  label="Inverter ordem"
                  onClick={() => settings({ desc: !p.desc })}
                />
              </>
            )}
            <B
              icon={CheckSquare}
              label="Selecionar todos"
              onClick={() => set({ selected: items.map((w) => w.id) })}
            />
            <div className="grow" />
            {Object.values(filter).some(Boolean) && (
              <B icon={X} onClick={() => set({ filter: {} })}>
                Limpar
              </B>
            )}
            <input
              aria-label="Tamanho das capas"
              type="range"
              min={110}
              max={300}
              value={p.size}
              onChange={(e) => settings({ size: +e.target.value })}
            />
            <Input
              label=""
              value={p.view}
              options={views}
              on={(view) => settings({ view })}
            />
          </>
        )}
      </div>
      {items.length ? (
        <Grid ws={items} />
      ) : (
        <div className="empty">
          <BookOpen size={40} />
          <h2>Nenhuma obra aqui</h2>
          {screen === "Biblioteca" && !works.length ? (
            welcomeActions()
          ) : (
            <B onClick={() => navigate("Biblioteca")}>Ver biblioteca</B>
          )}
        </div>
      )}
    </div>
  );
}
