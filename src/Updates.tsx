import { useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Download, RefreshCw } from "lucide-react";
import { B, Dialog, Input } from "./ui";
import { state, set, flush, modal, settings, useStore } from "./store";
import { errorText } from "./native";

type Result = { version?: string; unavailable?: boolean };
async function check() {
  if (state.update.checking || state.locked) return;
  set({ update: { checking: true } });
  try {
    const result = await invoke<Result>("update");
    set({
      update: {
        ...result,
        message: result.unavailable
          ? "O GitHub ainda não disponibilizou uma atualização assinada."
          : result.version
            ? "Nova versão disponível"
            : "Você está na versão mais recente.",
      },
    });
  } catch {
    set({
      update: {
        message:
          "Não foi possível verificar o GitHub. Tente novamente quando estiver conectado.",
      },
    });
  }
}

export function UpdateNotice() {
  const { meta, ready, locked, reader, update } = useStore();
  const enabled = ready && !locked && meta.settings.updates;
  useEffect(() => {
    if (!enabled || import.meta.env.VITE_VALIDATION || import.meta.env.DEV)
      return;
    const run = () => {
      if (
        Date.now() - Number(localStorage.getItem("updateChecked") || 0) <
        86400000
      )
        return;
      localStorage.setItem("updateChecked", String(Date.now()));
      void check();
    };
    const first = setTimeout(run, 4000),
      timer = setInterval(run, 3600000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [enabled]);
  if (!ready || locked || reader || !update.version) return null;
  return (
    <B
      label={"Atualização disponível v" + update.version}
      className="active"
      icon={Download}
      onClick={() => modal("update")}
    />
  );
}

export function Updates() {
  const { meta, update } = useStore();
  return (
    <details>
      <summary>
        Atualizações pelo GitHub{update.version && " · v" + update.version}
      </summary>
      <Input
        label="Verificar automaticamente uma vez por dia"
        type="checkbox"
        value={meta.settings.updates}
        on={(updates) => settings({ updates })}
      />
      <p>
        A consulta usa apenas o canal público de versões do MangaShelf. A
        biblioteca continua disponível offline.
      </p>
      <div className="row wrap">
        <B icon={RefreshCw} disabled={update.checking} onClick={check}>
          {update.checking ? "Verificando…" : "Verificar agora"}
        </B>
        {update.version && (
          <B className="primary" onClick={() => modal("update")}>
            Atualizar para v{update.version}
          </B>
        )}
        <span role="status" className="hint">
          {update.message}
        </span>
      </div>
    </details>
  );
}
export function UpdateDialog() {
  const { update, busy } = useStore();
  const close = () => {
    if (!state.update.installing) modal();
  };
  return (
    <Dialog
      close={close}
      title={"Atualizar para v" + update.version + "?"}
      footer={
        <>
          <B disabled={update.installing} onClick={close}>
            Agora não
          </B>
          <B
            className="primary"
            disabled={!!busy || update.installing}
            onClick={async () => {
              set({ update: { ...update, installing: true, error: "" } });
              try {
                await flush();
                await invoke("update", { install: update.version });
                set({
                  update: {
                    message: "Verifique novamente a versão disponível.",
                  },
                });
                modal();
              } catch (e) {
                set({
                  update: { ...update, installing: false, error: errorText(e) },
                });
              }
            }}
          >
            {update.installing ? "Atualizando…" : "Baixar e reiniciar"}
          </B>
        </>
      }
    >
      <p>
        O MangaShelf verificará a assinatura da atualização, fará um backup da
        biblioteca e reiniciará. Seus arquivos e a pasta do perfil serão
        mantidos.
      </p>
      {update.error && (
        <p role="alert" className="error">
          {update.error}
        </p>
      )}
    </Dialog>
  );
}
