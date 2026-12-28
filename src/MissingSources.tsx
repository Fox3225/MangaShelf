import { useState } from "react";
import { FolderOpen, Trash2, AlertCircle } from "lucide-react";
import { B, Dialog, Input } from "./ui";
import { call, errorText } from "./native";
import { pathKey, progress, unitName } from "./model";
import { pref, removeMissing, replacePath, sourceAt, state } from "./store";

export type Resolution = { action: "remove" | "replace"; paths: string[] };

function describe(path: string) {
  const source = sourceAt(path);
  const watched = pref().watch.some(
    (p: string) => pathKey(p) === pathKey(path),
  );
  return { path, source, watched };
}

function Summary({ entry }: { entry: ReturnType<typeof describe> }) {
  const { path, source, watched } = entry;
  return (
    <div className="sourceSummary">
      {source && (
        <strong>
          {state.privateMode
            ? "••••"
            : source.work.title + " · " + unitName(source.unit)}
          {" · "}
          {Math.floor(progress(source.unit) * 100)}%
        </strong>
      )}
      {watched && <small>Pasta monitorada</small>}
      <div className="hint">{state.privateMode ? "••••" : path}</div>
    </div>
  );
}

export function MissingList({
  paths,
  choose,
}: {
  paths: string[];
  choose: (choice: Resolution) => void;
}) {
  const entries = paths.map(describe);
  const registered = entries.filter((e) => e.source || e.watched);
  return (
    <>
      {entries.map((entry) => (
        <div className="missingCard" key={entry.path}>
          <div className="row error">
            <AlertCircle size={16} />
            Caminho ausente
          </div>
          <Summary entry={entry} />
          {(entry.source || entry.watched) && (
            <div className="row wrap">
              <B
                icon={FolderOpen}
                onClick={() =>
                  choose({ action: "replace", paths: [entry.path] })
                }
              >
                Mudar caminho
              </B>
              <B
                icon={Trash2}
                className="danger"
                onClick={() =>
                  choose({ action: "remove", paths: [entry.path] })
                }
              >
                {entry.source ? "Remover ausente" : "Parar de monitorar"}
              </B>
            </div>
          )}
        </div>
      ))}
      {registered.length > 1 && (
        <B
          className="danger"
          icon={Trash2}
          onClick={() =>
            choose({ action: "remove", paths: registered.map((e) => e.path) })
          }
        >
          Remover todos os ausentes ({registered.length})
        </B>
      )}
    </>
  );
}

export function ResolveMissing({
  choice,
  suggestions = [],
  cancel,
  done,
}: {
  choice: Resolution;
  suggestions?: string[];
  cancel: () => void;
  done: (newPath?: string) => void;
}) {
  const entries = choice.paths.map(describe);
  const change = choice.action === "replace";
  const folder =
    !entries[0].source || entries[0].source.unit.src.format === "Pasta";
  const watched = entries.some((e) => e.watched);
  const sources = entries.some((e) => e.source);
  const [path, type] = useState(suggestions.length === 1 ? suggestions[0] : "");
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const close = () => {
    if (!busy) cancel();
  };
  async function browse() {
    const picked = folder ? await call("folder") : (await call("files"))[0];
    if (picked) type(picked);
  }
  async function confirm() {
    wait(true);
    fail("");
    try {
      if (change) done(await replacePath(entries[0].path, path));
      else {
        await removeMissing(choice.paths);
        done();
      }
    } catch (e) {
      fail(errorText(e));
      wait(false);
    }
  }
  return (
    <Dialog
      title={
        change
          ? "Mudar caminho de origem"
          : sources
            ? "Remover ausentes da biblioteca?"
            : "Parar de monitorar?"
      }
      close={close}
      footer={
        <>
          <B disabled={busy} onClick={close}>
            Cancelar
          </B>
          <B
            className={change ? "primary" : "danger"}
            disabled={busy || (change && !path.trim())}
            onClick={confirm}
          >
            {busy
              ? "Salvando…"
              : change
                ? "Salvar caminho"
                : sources
                  ? "Confirmar remoção"
                  : "Confirmar"}
          </B>
        </>
      }
    >
      {entries.map((entry) => (
        <Summary entry={entry} key={entry.path} />
      ))}
      {change ? (
        <>
          <div className="sourcePicker">
            <Input
              label="Novo caminho"
              suggestions={suggestions.length ? suggestions : undefined}
              value={path}
              on={type}
              disabled={busy}
              placeholder={
                folder ? "Cole o caminho da pasta" : "Cole o caminho do arquivo"
              }
            />
            <B icon={FolderOpen} disabled={busy} onClick={browse}>
              {folder ? "Escolher pasta" : "Escolher arquivo"}
            </B>
          </div>
          {sources && (
            <p>
              A posição de leitura e as anotações serão mantidas. Escolha a
              mesma obra no novo local.
            </p>
          )}
          {watched && <p>O monitoramento passará para a nova pasta.</p>}
        </>
      ) : (
        <>
          {sources && (
            <p>
              Somente as unidades indicadas irão para a Lixeira da biblioteca,
              com o progresso e as anotações. As demais continuarão na obra.
            </p>
          )}
          {watched && (
            <p>As pastas monitoradas indicadas deixarão de ser verificadas.</p>
          )}
          <strong>Nenhum arquivo será excluído do computador.</strong>
        </>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </Dialog>
  );
}
