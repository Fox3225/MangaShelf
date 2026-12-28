import { useEffect, useMemo, useState } from "react";
import { FolderOpen, Search, ArrowRight, GitMerge } from "lucide-react";
import { B, Dialog, Input } from "./ui";
import { call, cancel, errorText } from "./native";
import { useStore, modal, toast, pref } from "./store";
import {
  entriesOf,
  duplicates,
  mergePlan,
  remap,
  absent,
  type Entry,
} from "./organization";
import {
  locate,
  preview,
  applyMoves,
  merge,
  type Move,
} from "./organizeActions";
import { progress, unitName, parent, unique, pathKey } from "./model";

const tabs = ["Localizar ausentes", "Mesclar duplicados", "Mudar caminhos"];
function UnitInfo({ entry }: { entry: Entry }) {
  const { unit, work } = entry;
  return (
    <div className="sourceSummary">
      <strong>
        {work.title} · {unitName(unit)} · {Math.floor(progress(unit) * 100)}%
      </strong>
      <div className="hint">{unit.src.path}</div>
      {absent(unit.src) && <small className="error">Ausente</small>}
    </div>
  );
}
export function Organizer({ ids }: { ids: string[] }) {
  const { works, meta } = useStore();
  const entries = useMemo(
    () => entriesOf(works.filter((w) => ids.includes(w.id))),
    [works, ids],
  );
  const lost = entries.filter((e) => absent(e.unit.src));
  const pairs = useMemo(() => duplicates(entries), [entries]);
  const [tab, select] = useState(0),
    [busy, status] = useState(""),
    [error, fail] = useState(""),
    [moves, show] = useState<Move[]>(),
    [from, origin] = useState(""),
    [to, target] = useState(""),
    [pair, compare] = useState<[Entry, Entry]>();
  const watch: string[] = pref().watch;
  const folders = unique([
    ...watch,
    ...entries.flatMap((e) =>
      e.unit.src.format === "Pasta"
        ? [e.unit.src.path, parent(e.unit.src.path)]
        : [parent(e.unit.src.path)],
    ),
  ]);
  const selected = moves?.filter((m) => !m.skip && !m.error).length || 0;
  const close = () => {
    if (!busy) modal();
  };
  async function run(label: string, fn: () => Promise<void>) {
    if (busy) return;
    status(label);
    fail("");
    try {
      await fn();
    } catch (e) {
      fail(errorText(e));
    } finally {
      status("");
    }
  }
  function search(root?: string) {
    return run("Procurando origens…", async () => {
      show(undefined);
      show(await preview(await locate(entries, root)));
    });
  }
  useEffect(() => {
    if (lost.length) void search();
  }, []);
  function plan() {
    return run("Verificando os destinos…", async () => {
      const paths = unique([...entries.map((e) => e.unit.src.path), ...watch]);
      const rows = paths.flatMap((old) => {
        const path = remap(old, from.trim(), to.trim());
        return path ? [{ old, path }] : [];
      });
      if (!rows.length)
        throw Error(
          "Nenhum caminho corresponde à pasta de origem. Confira os dois campos.",
        );
      show(await preview(rows));
    });
  }
  const confirm = () =>
    run("Salvando biblioteca…", async () => {
      const message = pair ? await merge(...pair) : await applyMoves(moves!);
      modal();
      toast(message);
    });
  const pick = async (set: (path: string) => void) => {
    const dir = await call<string>("folder");
    if (dir) {
      set(dir);
      show(undefined);
    }
  };
  const result = pair ? mergePlan(...pair, meta).merged : undefined;
  return (
    <Dialog
      title="Organizar biblioteca"
      close={close}
      footer={
        <>
          {busy.startsWith("Procurando") && (
            <B onClick={cancel}>Interromper busca</B>
          )}
          <B
            disabled={!!busy}
            onClick={
              pair
                ? () => {
                    compare(undefined);
                    fail("");
                  }
                : close
            }
          >
            {pair ? "Voltar" : "Fechar"}
          </B>
          {(pair || selected > 0) && (
            <B className="primary" disabled={!!busy} onClick={confirm}>
              {pair
                ? "Confirmar mesclagem"
                : "Aplicar alterações (" + selected + ")"}
            </B>
          )}
        </>
      }
    >
      <div className="row wrap organizeTabs">
        {tabs.map((label, i) => (
          <B
            key={label}
            disabled={!!busy}
            className={tab === i ? "active" : ""}
            aria-pressed={tab === i}
            onClick={() => {
              select(i);
              compare(undefined);
              show(undefined);
              fail("");
              if (!i && lost.length) void search();
            }}
          >
            {label}
          </B>
        ))}
      </div>
      {busy && <p role="status">{busy}</p>}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {tab === 0 && (
        <>
          {!lost.length ? (
            <p>Nenhuma origem ausente na biblioteca.</p>
          ) : (
            <>
              <p>
                {lost.length === 1
                  ? "Uma origem ausente."
                  : lost.length + " origens ausentes."}{" "}
                A busca compara o conteúdo dos arquivos ou a lista de imagens e
                o tamanho das pastas. Quando houver várias cópias, selecione um
                destino por origem.
              </p>
              <div className="row wrap">
                <B icon={Search} disabled={!!busy} onClick={() => search()}>
                  Buscar novamente
                </B>
                <B
                  icon={FolderOpen}
                  disabled={!!busy}
                  onClick={async () => {
                    const path = await call("folder");
                    if (path) await search(path);
                  }}
                >
                  Procurar em outra pasta
                </B>
              </div>
              {!moves?.length && !busy && (
                <p className="hint">
                  Nenhuma correspondência nas pastas verificadas. Escolha outra
                  pasta ou confira se a obra já aparece em Mesclar duplicados.
                </p>
              )}
              {lost
                .filter((e) => !moves?.some((m) => m.old === e.unit.src.path))
                .map((e) => (
                  <UnitInfo key={e.unit.id} entry={e} />
                ))}
            </>
          )}
        </>
      )}
      {tab === 1 && !pair && (
        <>
          <p>
            Compare os caminhos antes de mesclar. Os arquivos originais
            permanecem no disco.
          </p>
          {!pairs.length && (
            <p className="hint">Nenhuma duplicata provável encontrada.</p>
          )}
          {pairs.map(([a, b, reason]) => (
            <div className="missingCard" key={a.unit.id + b.unit.id}>
              <strong>{reason}</strong>
              <UnitInfo entry={a} />
              <UnitInfo entry={b} />
              <B icon={GitMerge} onClick={() => compare([a, b])}>
                Revisar mesclagem
              </B>
            </div>
          ))}
        </>
      )}
      {tab === 1 && pair && result && (
        <>
          <div className="missingCard">
            <strong>Manter na biblioteca</strong>
            <UnitInfo entry={pair[0]} />
            {!absent(pair[1].unit.src) && (
              <B disabled={!!busy} onClick={() => compare([pair[1], pair[0]])}>
                Manter a outra cópia
              </B>
            )}
          </div>
          <div className="missingCard">
            <strong>Enviar para a Lixeira interna</strong>
            <UnitInfo entry={pair[1]} />
          </div>
          <p>
            Resultado previsto · {Math.floor(progress(result) * 100)}% de
            leitura · Notas e marcadores ({result.notes.length})
          </p>
          <p className="hint">
            A posição mais avançada, os favoritos, as coleções e o histórico
            serão reunidos. Confirme se os dois itens são a mesma unidade.
          </p>
        </>
      )}
      {tab === 2 && (
        <>
          <p>
            Indique a pasta antiga e a nova. Os caminhos relativos serão
            preservados, inclusive nas pastas monitoradas. Os arquivos não serão
            movidos.
          </p>
          <div className="sourcePicker">
            <Input
              label="Pasta de origem"
              suggestions={folders}
              placeholder="C:\Acervo"
              value={from}
              on={(v) => {
                origin(v);
                show(undefined);
              }}
              disabled={!!busy}
            />
            <B
              label="Escolher origem"
              icon={FolderOpen}
              disabled={!!busy}
              onClick={() => pick(origin)}
            />
          </div>
          <div className="sourcePicker">
            <Input
              label="Nova pasta"
              placeholder="D:\Livros"
              value={to}
              on={(v) => {
                target(v);
                show(undefined);
              }}
              disabled={!!busy}
            />
            <B
              label="Escolher destino"
              icon={FolderOpen}
              disabled={!!busy}
              onClick={() => pick(target)}
            />
          </div>
          <B
            icon={ArrowRight}
            disabled={!from.trim() || !to.trim() || !!busy}
            onClick={plan}
          >
            Revisar caminhos
          </B>
        </>
      )}
      {moves?.map((m, i) => (
        <div className="missingCard" key={i}>
          <Input
            type="checkbox"
            label={m.old}
            value={!m.skip}
            disabled={!!m.error || !!busy}
            on={(v) =>
              show(
                moves.map((x, j) =>
                  j === i
                    ? { ...m, skip: !v }
                    : v &&
                        (pathKey(x.old) === pathKey(m.old) ||
                          pathKey(x.path) === pathKey(m.path))
                      ? { ...x, skip: true }
                      : x,
                ),
              )
            }
          />
          <div className="hint">→ {m.path}</div>
          {m.error && <small className="error">{m.error}</small>}
        </div>
      ))}
      {(pair || !!moves?.length) && (
        <small>
          Um backup será salvo antes da alteração. Nenhum arquivo será excluído
          do computador.
        </small>
      )}
    </Dialog>
  );
}
