import { useState } from "react";
import { UpdateDialog } from "./Updates";
import { Organizer } from "./Organizer";
import {
  Plus,
  Trash2,
  X,
  Check,
  FolderOpen,
  ArrowUpRight,
  Save,
} from "lucide-react";
import { B, Art, Input, Dialog, bind, Reorder, Cover } from "./ui";
import {
  state,
  accept,
  modal,
  commit,
  navigate,
  patch,
  set,
  profileNames,
  toast,
  useStore,
  startImport,
  initial,
} from "./store";
import { type Batch } from "./importer";
import { MissingList, ResolveMissing, type Resolution } from "./MissingSources";
import { call } from "./native";
import {
  bulk,
  fields,
  formats,
  imageArchives,
  pathKey,
  list,
  multi,
  statuses,
  types,
  unique,
  uid,
  textList,
  basename,
  unitName,
  newWork,
  type Props,
  type Work,
  type Unit,
} from "./model";
const kinds = ["Avulso", "Volume", "Capítulo", "Extra"];
export const org: Record<string, string> = {
  Coleções: "collections",
  Autores: "authors",
  Artistas: "artists",
  Gêneros: "genres",
  Tags: "tags",
  Pastas: "folders",
};
function ImportForm({ batch, roots }: { batch: Batch; roots: string[] }) {
  const [items, edit] = useState(batch.items);
  const [missing, updateMissing] = useState(batch.missing);
  const [retry, updateRoots] = useState(roots);
  const [choice, choose] = useState<Resolution>();
  if (choice) {
    return (
      <ResolveMissing
        choice={choice}
        suggestions={batch.replacements[choice.paths[0]]}
        cancel={() => choose(undefined)}
        done={(newPath) => {
          const resolved = new Set(choice.paths.map(pathKey));
          const remaining = missing.filter((p) => !resolved.has(pathKey(p)));
          const pending = newPath
            ? items.filter((c) => pathKey(c.src.path) !== pathKey(newPath))
            : items;
          updateMissing(remaining);
          edit(pending);
          updateRoots(
            unique([
              ...retry.filter((p) => !resolved.has(pathKey(p))),
              ...(newPath ? [newPath] : []),
            ]),
          );
          choose(undefined);
          if (!remaining.length && !pending.length && !batch.errors.length)
            modal();
        }}
      />
    );
  }
  return (
    <Dialog
      title="Revisar importação"
      footer={
        <>
          <B onClick={() => modal()}>{items.length ? "Cancelar" : "Fechar"}</B>
          {!!items.length && (
            <B
              className="primary"
              disabled={!items.some((x) => !x.skip && x.title.trim())}
              onClick={() => accept({ ...batch, items, missing })}
            >
              Importar {items.filter((x) => !x.skip).length} fontes
            </B>
          )}
        </>
      }
    >
      {!!items.length && (
        <p>
          Use o mesmo título para agrupar volumes. Para separar, altere o
          título. Os arquivos permanecem onde estão.
        </p>
      )}
      <div className="hint">
        {items.length} encontradas • {batch.duplicates} repetidas •{" "}
        {batch.ignored} ignoradas • {batch.errors.length} erros
        {!!missing.length &&
          " • " +
            missing.length +
            (missing.length === 1 ? " ausente" : " ausentes")}
      </div>
      {!!missing.length && <MissingList paths={missing} choose={choose} />}
      {items.map((c, i) => {
        const existing = state.works.some((w) =>
          w.units.some((u) => u.src.id === c.src.id),
        );
        const change = (v: Props) =>
          edit(items.map((x, j) => (i === j ? { ...x, ...v } : x)));
        return (
          <div className="importLine" key={c.src.id}>
            <Input
              label={basename(c.src.path) + " · " + c.src.format}
              type="checkbox"
              value={!c.skip}
              on={(v) => change({ skip: !v })}
            />
            {existing ? (
              <small>Atualizar páginas e preservar a organização</small>
            ) : (
              <div className="row">
                <Input
                  label="Obra"
                  value={c.title}
                  on={(title) => change({ title })}
                  suggestions={unique([
                    ...items.map((x) => x.title),
                    ...state.works.map((w) => w.title),
                  ])}
                />
                <Input
                  label="Unidade"
                  options={kinds}
                  value={c.kind}
                  on={(kind) => change({ kind })}
                />
                <Input
                  label="Número"
                  value={c.num}
                  on={(num) => change({ num })}
                />
              </div>
            )}
          </div>
        );
      })}
      {batch.errors.map((e, i) => (
        <p className="error" key={i}>
          {e}
        </p>
      ))}
      {(!!batch.errors.length || !!missing.length) && (
        <B
          onClick={() => {
            modal();
            return startImport(retry);
          }}
        >
          Tentar novamente
        </B>
      )}
    </Dialog>
  );
}
function Field({
  k,
  data,
  put,
}: {
  k: string;
  data: Props;
  put: (v: Props) => void;
}) {
  const options = ({ status: statuses, type: ["", ...types] } as Props)[k];
  const type = ["notes", "summary"].includes(k)
    ? "textarea"
    : ["start", "end"].includes(k)
      ? "date"
      : ["year", "rating", "volumes", "chapters"].includes(k)
        ? "number"
        : "text";
  const value = textList(data[k]),
    many = multi.includes(k),
    prefix = value.slice(0, value.lastIndexOf(",") + 1);
  return (
    <Input
      label={fields[k]}
      type={type}
      options={options}
      min={0}
      max={k === "rating" ? 10 : undefined}
      step={k === "rating" ? 0.1 : undefined}
      suggestions={
        many
          ? profileNames(k).map((x) => (prefix ? prefix + " " + x : x))
          : undefined
      }
      value={value}
      on={(v) => put({ ...data, [k]: v })}
    />
  );
}
function Edit({ w }: { w: Work }) {
  const [d, put] = useState<Props>({ ...w, extra: w.extra || [] });
  async function save() {
    const value: Props = { ...d, edited: true };
    for (const k of multi) value[k] = list(textList(d[k]));
    if (
      !d.title.trim() ||
      (d.rating !== undefined && (d.rating < 0 || d.rating > 10))
    )
      return toast("Confira título e avaliação (0 a 10).");
    delete value.units;
    await patch(w, value);
    modal();
  }
  return (
    <Dialog
      title="Editar obra"
      footer={
        <B icon={Save} className="primary" onClick={save}>
          Salvar alterações
        </B>
      }
    >
      <div className="row">
        <Cover w={d as Work} />
        <div className="stack grow">
          <Art label="Capa local" {...bind(d, put, "cover")} />
          <Art label="Fundo" {...bind(d, put, "bg")} />
          <Input
            label="Exibir capa inteira"
            type="checkbox"
            {...bind(d, put, "contain")}
          />
          {["x", "y"].map((k) => (
            <Input
              key={k}
              type="range"
              label={k === "x" ? "Horizontal" : "Vertical"}
              value={d[k] ?? 50}
              on={(v) => put({ ...d, [k]: v })}
            />
          ))}
        </div>
      </div>
      <p>Separe nomes, tags e coleções por vírgula.</p>
      <div className="form">
        {Object.keys(fields).map((k) => (
          <Field key={k} k={k} data={d} put={put} />
        ))}
      </div>
      {d.extra.map((a: string[], i: number) => (
        <div className="row" key={i}>
          {["Campo", "Valor"].map((l, j) => (
            <Input
              label={l}
              key={l}
              value={a[j]}
              on={(v) =>
                put({
                  ...d,
                  extra: d.extra.map((x: string[], n: number) =>
                    n === i ? x.map((y, m) => (m === j ? v : y)) : x,
                  ),
                })
              }
            />
          ))}
          <B
            label="Excluir campo"
            icon={X}
            onClick={() =>
              put({
                ...d,
                extra: d.extra.filter((_: any, n: number) => n !== i),
              })
            }
          />
        </div>
      ))}
      <B
        icon={Plus}
        onClick={() => put({ ...d, extra: [...d.extra, ["", ""]] })}
      >
        Campo personalizado
      </B>
    </Dialog>
  );
}
function Bulk({ ws }: { ws: Work[] }) {
  const [k, key] = useState("tags"),
    [op, mode] = useState("Adicionar"),
    [data, put] = useState<Props>({});
  const many = multi.includes(k),
    next = ws.map((w) =>
      bulk(w, k, many ? list(textList(data[k])) : (data[k] ?? ""), op),
    );
  return (
    <Dialog
      title={"Editar " + ws.length + " obras"}
      footer={
        <B
          className="primary"
          disabled={
            data[k] === undefined ||
            (k === "rating" && (data[k] > 10 || data[k] < 0))
          }
          onClick={async () => {
            await commit(next.map((w) => ({ ...w, edited: true })));
            set({ selected: [], modal: undefined });
          }}
        >
          Aplicar alterações
        </B>
      }
    >
      <Input
        label="Campo"
        options={Object.values(fields).slice(1)}
        value={fields[k]}
        on={(v) => key(Object.keys(fields).find((x) => fields[x] === v)!)}
      />
      {many && (
        <Input
          label="Operação"
          options={["Adicionar", "Remover", "Substituir"]}
          value={op}
          on={mode}
        />
      )}
      <Field k={k} data={data} put={put} />
      <h3>Prévia</h3>
      {next.map((w, i) => (
        <p key={w.id}>
          {w.title} · {textList(ws[i][k]) || "—"} → {textList(w[k]) || "—"}
        </p>
      ))}
    </Dialog>
  );
}
export function Rules({ f, put }: { f: Props; put: (v: Props) => void }) {
  const tags = profileNames("tags");
  return (
    <div className="form">
      {[
        ["all", "E · Todas"],
        ["any", "OU · Ao menos uma"],
        ["none", "NÃO · Excluir"],
      ].map(([k, label]) => (
        <div className="wide stack" key={k}>
          <Input
            label={label}
            {...bind(f, put, k)}
            placeholder="Separe por vírgulas"
          />
          <div className="row wrap">
            {tags.map((t) => {
              const arr = list(f[k] || ""),
                active = arr.includes(t);
              return (
                <B
                  key={t}
                  className={active ? "active chip" : "chip"}
                  onClick={() =>
                    put({
                      ...f,
                      [k]: (active
                        ? arr.filter((v) => v !== t)
                        : [...arr, t]
                      ).join(", "),
                    })
                  }
                >
                  {t}
                </B>
              );
            })}
          </div>
        </div>
      ))}
      {Object.entries({
        q: "Pesquisar",
        exclude: "Excluir termo",
        author: "Autor",
        format: "Formato",
        type: "Tipo",
        language: "Idioma",
        status: "Leitura",
        publication: "Publicação",
        year: "Ano",
        rating: "Nota mínima",
        min: "Páginas mínimas",
        max: "Páginas máximas",
        volumes: "Volumes",
        added: "Adição a partir de",
        until: "Adição até",
        last: "Leitura desde",
      }).map(([k, label]) => (
        <Input
          key={k}
          label={label}
          type={
            ["added", "until", "last"].includes(k)
              ? "date"
              : ["rating", "min", "max", "year", "volumes"].includes(k)
                ? "number"
                : "text"
          }
          options={
            (
              {
                status: ["", ...statuses],
                format: ["", ...formats],
                type: ["", ...types],
              } as Props
            )[k]
          }
          {...bind(f, put, k)}
        />
      ))}
      <Input label="Só favoritos" type="checkbox" {...bind(f, put, "fav")} />
    </div>
  );
}
function Filters() {
  const [f, put] = useState(state.filter),
    [name, rename] = useState("");
  return (
    <Dialog
      title="Filtros e pesquisas"
      footer={
        <>
          <B onClick={() => put({})}>Limpar</B>
          <B
            className="primary"
            onClick={() => {
              set({ filter: f, modal: undefined });
            }}
          >
            Aplicar filtros
          </B>
        </>
      }
    >
      {state.meta.saved.map((s: Props, i: number) => (
        <div key={i} className="row">
          <B onClick={() => put(s.f)}>{s.name}</B>
          <B
            icon={X}
            label="Excluir pesquisa"
            onClick={() =>
              commit([], {
                ...state.meta,
                saved: state.meta.saved.filter((_: any, j: number) => i !== j),
              })
            }
          />
        </div>
      ))}
      <Rules f={f} put={put} />
      <div className="row">
        <Input label="Nome da pesquisa" value={name} on={rename} />
        <B
          disabled={!name}
          onClick={() => {
            void commit([], {
              ...state.meta,
              saved: [...state.meta.saved, { name, f }],
            });
            rename("");
          }}
        >
          Salvar pesquisa
        </B>
      </div>
    </Dialog>
  );
}
function Profile({ group, name }: { group: string; name: string }) {
  const key = org[group],
    profiles: Props[] = state.meta.profiles,
    old = profiles.find((p) => p.key === key && p.name === name);
  const [d, put] = useState<Props>(
    old || { key, name: name || "", color: "#8b5cf6", order: [], rules: {} },
  );
  const isCreator = ["authors", "artists"].includes(key),
    tags = key === "tags",
    collection = key === "collections",
    related = state.works
      .filter((w) => !w.deleted && w[key].includes(name))
      .sort(
        (a, b) =>
          (d.order.indexOf(a.id) + 1 || Infinity) -
          (d.order.indexOf(b.id) + 1 || Infinity),
      );
  const [confirm, ask] = useState(false),
    [removing, remove] = useState(false);
  async function save(remove = false) {
    const next = d.name.trim(),
      match = profiles.find(
        (p) => p.key === key && p.name === next && p !== old,
      );
    if (!remove && (!next || next.includes(",")))
      return toast("Use um nome sem vírgula");
    if (
      !remove &&
      next !== name &&
      profileNames(key).includes(next) &&
      !confirm
    ) {
      ask(true);
      return;
    }
    const updated = profiles.filter((p) => p !== old);
    if (!remove && !match) updated.push({ ...d, name: next });
    await commit(
      state.works
        .filter((w) => w[key].includes(name))
        .map((w) => ({
          ...w,
          [key]: unique(
            w[key].map((n: string) => (n !== name ? n : remove ? "" : next)),
          ),
        })),
      { ...state.meta, profiles: updated },
    );
    navigate(group, remove ? undefined : next);
  }
  return (
    <Dialog
      title={name || "Novo cadastro"}
      footer={
        <>
          {name && (
            <B
              className="danger"
              icon={Trash2}
              onClick={() => (removing ? save(true) : remove(true))}
            >
              {removing ? "Confirmar exclusão do cadastro" : "Excluir"}
            </B>
          )}
          <B className="primary" onClick={() => save()}>
            {confirm ? "Confirmar mesclagem" : "Salvar"}
          </B>
        </>
      }
    >
      <div className="form">
        {Object.entries({
          name: "Nome",
          ...(isCreator
            ? {
                aliases: "Pseudônimos",
                country: "Nacionalidade",
                description: "Biografia",
                links: "Links externos",
              }
            : {
                color: "Cor",
                icon: "Ícone ou emoji",
                description: "Descrição",
              }),
          ...(tags ? { category: "Categoria", children: "Subtags" } : {}),
        }).map(([k, label]) => (
          <Input
            key={k}
            label={label}
            type={
              k === "color"
                ? "color"
                : k === "description"
                  ? "textarea"
                  : "text"
            }
            {...bind(d, put, k)}
          />
        ))}
      </div>
      {!tags && (
        <Art label={isCreator ? "Foto" : "Capa"} {...bind(d, put, "art")} />
      )}
      {isCreator && (
        <Input label="Favoritar" type="checkbox" {...bind(d, put, "fav")} />
      )}
      {collection && (
        <>
          <Art label="Fundo" {...bind(d, put, "bg")} />
          <Input label="Privada" type="checkbox" {...bind(d, put, "private")} />
          <Input
            label="Coleção inteligente"
            type="checkbox"
            {...bind(d, put, "smart")}
          />
          {d.smart ? (
            <Rules f={d.rules} put={(rules) => put({ ...d, rules })} />
          ) : (
            related.map((w, i) => (
              <div className="row between" key={w.id}>
                {w.title}
                <Reorder
                  items={related.map((x) => x.id)}
                  index={i}
                  on={(order) => put({ ...d, order })}
                />
              </div>
            ))
          )}
        </>
      )}
      {removing && (
        <p>
          O cadastro será removido de todas as obras. Os títulos serão mantidos.
        </p>
      )}
      {confirm && (
        <p>
          O nome já existe. A mesclagem une as obras e mantém o cadastro de
          destino.
        </p>
      )}
    </Dialog>
  );
}
function UnitForm({ w, u }: { w: Work; u: Unit }) {
  const [d, put] = useState<Props>({ ...u, target: w.title }),
    pages = d.src.pages as string[];
  async function save() {
    const { target, ...value } = d;
    if (!target.trim()) return;
    if (target === w.title) {
      const units = w.units.map((t) => (t.id === u.id ? (value as Unit) : t));
      await patch(w, { units, manual: true });
      modal();
      return;
    }
    const units = w.units.filter((t) => t.id !== u.id);
    const dest =
      state.works.find((t) => !t.deleted && t.title === target) ||
      newWork(target);
    // O editor e a obra de origem deixam de apontar para a unidade juntos.
    await commit(
      [
        { ...w, units, deleted: !units.length },
        { ...dest, units: [...dest.units, value as Unit] },
      ],
      undefined,
      { modal: undefined, detail: dest.id },
    );
  }
  return (
    <Dialog
      title={unitName(u)}
      footer={
        <B className="primary" onClick={save}>
          Salvar unidade
        </B>
      }
    >
      <Input
        label="Obra de destino • use outro título para separar ou unir"
        suggestions={state.works.filter((w) => !w.deleted).map((w) => w.title)}
        {...bind(d, put, "target")}
      />
      <div className="form">
        <Input label="Unidade" options={kinds} {...bind(d, put, "kind")} />
        <Input label="Número" {...bind(d, put, "num")} />
        {d.kind === "Capítulo" && (
          <Input label="Volume do capítulo" {...bind(d, put, "volume")} />
        )}
      </div>
      <Art label="Capa da unidade" {...bind(d, put, "art")} />
      <Input label="Concluída" type="checkbox" {...bind(d, put, "done")} />
      {(u.src.format === "Pasta" || imageArchives.includes(u.src.format)) && (
        <>
          <h3>Ordem das páginas</h3>
          {pages.map((p, i) => (
            <div className="row between" key={p}>
              {p}
              <Reorder
                items={pages}
                index={i}
                on={(a) =>
                  put({
                    ...d,
                    page: a.indexOf(pages[d.page]),
                    notes: d.notes.map((n: Props) => ({
                      ...n,
                      page: a.indexOf(pages[n.page]),
                    })),
                    src: { ...d.src, pages: a, manual: true },
                  })
                }
              />
            </div>
          ))}
        </>
      )}
    </Dialog>
  );
}
function Remove({ ws, disk }: { ws: Work[]; disk: boolean }) {
  const sources = ws.flatMap((w) => w.units.map((u) => u.src));
  return (
    <Dialog
      title={disk ? "Excluir do computador" : "Remover da biblioteca"}
      footer={
        <>
          <B onClick={() => modal()}>Cancelar</B>
          <B
            className="danger"
            onClick={async () => {
              if (disk && !(await call("trash", { sources }))) return;
              await commit(ws.map((w) => ({ ...w, deleted: true })));
              set({ detail: undefined, selected: [], modal: undefined });
              toast("Movido para a lixeira interna");
            }}
          >
            {disk ? "Enviar para a Lixeira do Windows" : "Remover"}
          </B>
        </>
      }
    >
      <p>
        {disk
          ? "Estes arquivos serão enviados para a Lixeira do Windows. Restaurar os metadados não restaura os originais."
          : "A lixeira interna permite restaurar as obras. Os arquivos originais permanecerão intactos."}
      </p>
      {disk
        ? sources
            .flatMap((s) =>
              s.format === "Pasta"
                ? s.names.map((n) => s.path + "\\" + n)
                : [s.path],
            )
            .map((p) => <small key={p}>{p}</small>)
        : ws.map((w) => <strong key={w.id}>{w.title}</strong>)}
    </Dialog>
  );
}
function Reveal() {
  const [pin, enter] = useState("");
  return (
    <Dialog
      title="Revelar coleções privadas"
      footer={
        <B
          className="primary"
          onClick={async () => {
            await call("unlock", { pin });
            set({ meta: { ...state.meta, revealed: true }, modal: undefined });
          }}
        >
          Revelar
        </B>
      }
    >
      <Input type="password" label="Senha ou PIN" value={pin} on={enter} />
    </Dialog>
  );
}
export function Forms() {
  const { modal: m, works, selected, meta, toast: message } = useStore();
  if (!m) return null;
  const w = works.find((w) => w.id === m.id)!,
    ws = w ? [w] : works.filter((w) => selected.includes(w.id));
  switch (m.kind) {
    case "update":
      return <UpdateDialog />;
    case "organize":
      return <Organizer ids={m.ids} />;
    case "reveal":
      return <Reveal />;
    case "notices":
      return (
        <Dialog title="Licenças de terceiros">
          <pre
            style={{
              whiteSpace: "pre-wrap",
              userSelect: "text",
              overflowWrap: "anywhere",
            }}
          >
            {m.text}
          </pre>
        </Dialog>
      );
    case "edit":
      return <Edit w={w} />;
    case "bulk":
      return <Bulk ws={ws} />;
    case "unit": {
      const unit = w?.units.find((u) => u.id === m.unit);
      return w && unit ? <UnitForm w={w} u={unit} /> : null;
    }
    case "import":
      return <ImportForm batch={m.batch} roots={m.roots} />;
    case "missing":
      return (
        <ResolveMissing
          choice={m.choice}
          cancel={() => modal()}
          done={() => modal()}
        />
      );
    case "profile":
      return <Profile group={m.group} name={m.name} />;
    case "remove":
      return <Remove ws={ws} disk={m.disk} />;
    case "filters":
      return <Filters />;
    case "collection":
      return (
        <Dialog title="Adicionar à coleção">
          {profileNames("collections")
            .filter(
              (n) =>
                !meta.profiles.some(
                  (p: Props) =>
                    p.key === "collections" && p.name === n && p.smart,
                ),
            )
            .map((n) => (
              <Input
                key={n}
                label={n}
                type="checkbox"
                value={w.collections.includes(n)}
                on={(v) =>
                  patch(w, {
                    collections: v
                      ? [...w.collections, n]
                      : w.collections.filter((x) => x !== n),
                  })
                }
              />
            ))}
          <B onClick={() => modal("edit", { id: w.id })}>
            Editar ou criar coleções na obra
          </B>
        </Dialog>
      );
    case "restore":
      return (
        <Dialog
          title="Restaurar biblioteca"
          footer={
            <B
              className="primary"
              onClick={async () => {
                await call("replace", m.data);
                location.reload();
              }}
            >
              Substituir e reiniciar
            </B>
          }
        >
          <p>
            Uma cópia automática será salva antes de substituir a biblioteca. Os
            originais ficam de fora.
          </p>
          <p>
            {m.data.works.length} obras • {m.data.meta.history?.length || 0}{" "}
            leituras
          </p>
          {m.data.works.map((w: Work) => (
            <div key={w.id}>
              {w.title} • {w.units.length} fontes
            </div>
          ))}
        </Dialog>
      );
    default:
      return null;
  }
}
