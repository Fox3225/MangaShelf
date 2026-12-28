import { useState } from "react";
import { Updates } from "./Updates";
import {
  X,
  FolderPlus,
  RefreshCw,
  Lock,
  Download,
  Upload,
  FileJson,
  Database,
  FolderOpen,
} from "lucide-react";
import { Input, B, Reorder, Art } from "./ui";
import {
  useStore,
  defaults,
  settings,
  modal,
  toast,
  set,
  startImport,
  flush,
} from "./store";
import { call } from "./native";
import {
  counts,
  pages,
  progress,
  reflow,
  today,
  unique,
  type Props,
  type Work,
} from "./model";
export const badges = [
  "Título",
  "Autor",
  "Favorito",
  "Formato",
  "Progresso",
  "Páginas",
  "Conclusão",
  "Avaliação",
  "Opções",
];
export const views = ["Grade", "Só capas", "Compacta", "Detalhada"];
const toggle = (a: string[], v: string) =>
  a.includes(v) ? a.filter((x) => x !== v) : [...a, v];
export function Settings() {
  const { meta, info } = useStore(),
    p = meta.settings,
    [old, previous] = useState(""),
    [pin, code] = useState("");
  const input = (
    key: string,
    label: string,
    type = "checkbox",
    options?: string[],
    min?: number,
    max?: number,
  ) => (
    <Input
      key={key}
      label={label}
      type={type}
      value={p[key]}
      options={options}
      min={min}
      max={max}
      on={async (v) => {
        if (key === "login") await call("login", { enable: v });
        await settings({ [key]: v });
      }}
    />
  );
  const names = ["Principal", "Status de leitura", "Organização", "Sistema"];
  const arrange = (items: string[], group: number) => (
    <div>
      {items.map((name, i) => (
        <div key={name} className="row between">
          <Input
            type="checkbox"
            label={name}
            value={!p.hidden.includes(name + (group < 0 ? "#" : ""))}
            on={() =>
              settings({
                hidden: toggle(p.hidden, name + (group < 0 ? "#" : "")),
              })
            }
          />
          <Reorder
            items={items}
            index={i}
            on={(a) =>
              settings(
                group < 0
                  ? { sections: a }
                  : {
                      groups: p.groups.map((g: any, j: number) =>
                        j === group ? a : g,
                      ),
                    },
              )
            }
          />
        </div>
      ))}
    </div>
  );
  return (
    <div className="settings stack">
      <h1>Configurações</h1>
      <Updates />
      <details open>
        <summary>Aparência</summary>
        <div className="form">
          {input("theme", "Tema", "text", ["Escuro", "Claro", "AMOLED"])}
          {input("accent", "Cor principal", "color")}
          {input("font", "Fonte", "text", [
            "Manrope Variable",
            "Segoe UI",
            "Verdana",
            "Georgia",
            "Arial",
          ])}
          {input("text", "Texto", "range", undefined, 12, 20)}
          {input("opacity", "Opacidade do fundo", "range", undefined, 15, 100)}
          {input("motionOff", "Reduzir animações")}
          <Art
            label="Imagem de fundo"
            value={p.background}
            on={(background) => settings({ background })}
          />
          {Object.entries({
            bg: "Fundo",
            side: "Menu",
            card: "Cartões",
            hover: "Seleção",
            ink: "Texto",
            muted: "Texto secundário",
            heart: "Favorito",
            done: "Conclusão",
            reading: "Em andamento",
          }).map(([k, l]) => (
            <Input
              key={k}
              label={l}
              type="color"
              value={
                p.palette?.[k] ||
                getComputedStyle(document.documentElement)
                  .getPropertyValue("--" + k)
                  .trim()
              }
              on={(v) => settings({ palette: { ...p.palette, [k]: v } })}
            />
          ))}
        </div>
      </details>
      <details>
        <summary>Capas e informações</summary>
        <div className="form">
          {input("view", "Visualização", "text", views)}
          {input("size", "Largura", "range", undefined, 110, 300)}
          {input("radius", "Cantos", "range", undefined, 0, 30)}
          {input("gap", "Espaçamento", "range", undefined, 5, 44)}
          {badges.map((l) => (
            <Input
              key={l}
              label={l}
              type="checkbox"
              value={!p.hide.includes(l)}
              on={() => settings({ hide: toggle(p.hide, l) })}
            />
          ))}
        </div>
      </details>
      <details>
        <summary>Menu lateral e início</summary>
        <div className="form">
          {[...p.groups, p.sections].map((a: string[], i) => (
            <div key={i}>
              <h3>{names[i] || "Seções da tela inicial"}</h3>
              {arrange(a, i === 4 ? -1 : i)}
            </div>
          ))}
        </div>
      </details>
      <details>
        <summary>Inicialização e atalhos</summary>
        <div className="form">
          {input("home", "Abrir em", "text", p.groups.flat())}
          {input("login", "Iniciar com o Windows")}
          {input("tray", "Minimizar para a bandeja")}
          {Object.entries({
            next: "Próxima página",
            prev: "Página anterior",
            mark: "Marcador",
            full: "Tela cheia",
            settings: "Ajustes",
          }).map(([k, l]) => (
            <Input
              key={k}
              label={l}
              value={p.shortcuts[k]}
              readOnly
              on={() => {}}
              onKeyDown={(e: React.KeyboardEvent) => {
                if (e.key === "Tab") return;
                e.preventDefault();
                void settings({ shortcuts: { ...p.shortcuts, [k]: e.key } });
              }}
            />
          ))}
        </div>
      </details>
      <details>
        <summary>Pastas monitoradas e cache</summary>
        <p>Verificação a cada minuto enquanto o aplicativo estiver aberto.</p>
        {p.watch.map((path: string) => (
          <div className="row between" key={path}>
            {path}
            <B
              label="Parar monitoramento"
              icon={X}
              onClick={() => settings({ watch: toggle(p.watch, path) })}
            />
          </div>
        ))}
        <B
          icon={FolderPlus}
          onClick={async () => {
            const path = await call("folder");
            if (path) {
              await settings({ watch: unique([...p.watch, path]) });
              await startImport([path]);
            }
          }}
        >
          Monitorar pasta
        </B>
        <p>{info.cache}</p>
        {input("cache", "Limite em MiB", "range", undefined, 32, 4096)}
        <div className="row">
          <B
            onClick={async () => {
              await call("cacheDir");
              set({ info: await call("info") });
            }}
          >
            Escolher diretório
          </B>
          <B
            onClick={async () => {
              await call("clean");
              toast("Miniaturas removidas");
            }}
          >
            Limpar miniaturas
          </B>
        </div>
      </details>
      <details>
        <summary>Backup e manutenção</summary>
        <p>
          O banco e o JSON incluem metadados, capas personalizadas, histórico,
          anotações e ajustes. Arquivos originais, senha e miniaturas geradas
          ficam de fora. Os backups automáticos mantêm as sete últimas cópias
          locais.
        </p>
        {input("auto", "Backup diário ao iniciar")}
        <div className="row wrap">
          {[
            ["backup", "Salvar banco", Download],
            ["export", "Exportar JSON", FileJson],
            ["preview", "Restaurar banco ou JSON", Upload],
            ["check", "Verificar integridade", Database],
            ["show", "Abrir perfil", FolderOpen],
          ].map(([op, name, Icon]) => (
            <B
              key={String(op)}
              icon={Icon as typeof X}
              onClick={async () => {
                await flush();
                const result = await call(String(op), { path: info.root });
                if (op === "preview") {
                  if (result) modal("restore", { data: result });
                } else if (op === "check") toast("Integridade verificada");
                else if (result) toast("Salvo em " + result);
              }}
            >
              {String(name)}
            </B>
          ))}
        </div>
      </details>
      <details>
        <summary>Privacidade e senha</summary>
        <p>
          O bloqueio restringe o acesso pelo aplicativo. Os arquivos originais,
          o banco e os backups não são criptografados. Coleções privadas ficam
          ocultas até você revelar os itens privados.
        </p>
        <Input
          label="Mostrar itens privados nesta sessão"
          type="checkbox"
          value={!!meta.revealed}
          on={async (v) => {
            if (v && info.pin) {
              modal("reveal");
              return;
            }
            set({ meta: { ...meta, revealed: v } });
          }}
        />
        <div className="form">
          {info.pin && (
            <Input
              label="Senha atual"
              type="password"
              value={old}
              on={previous}
            />
          )}
          <Input
            label="Nova senha ou PIN"
            type="password"
            value={pin}
            on={code}
          />
        </div>
        <div className="row">
          <B
            icon={Lock}
            disabled={!pin && !info.pin}
            onClick={async () => {
              await call("pin", { old, pin });
              set({ info: await call("info") });
              code("");
              previous("");
              toast(pin ? "Senha salva" : "Senha removida");
            }}
          >
            {info.pin && !pin ? "Remover senha" : "Salvar senha"}
          </B>
          {info.pin && (
            <B
              onClick={async () => {
                await flush();
                await call("lock");
                location.reload();
              }}
            >
              Bloquear agora
            </B>
          )}
        </div>
      </details>
      <details>
        <summary>Sobre o MangaShelf</summary>
        <p>Versão 0.3.0 · Windows x64</p>
        <B
          onClick={async () =>
            modal("notices", {
              text: await (await fetch("/LICENCAS.txt")).text(),
            })
          }
        >
          Licenças de terceiros
        </B>
      </details>
      <B
        icon={RefreshCw}
        onClick={async () => {
          if (p.login) await call("login", { enable: false });
          await settings({
            ...defaults,
            background: "",
            reading: {},
            palette: {},
            login: false,
            tray: false,
            motionOff: false,
            private: false,
          });
          location.reload();
        }}
      >
        Restaurar configurações padrão
      </B>
    </div>
  );
}
export function Statistics({ works }: { works: Work[] }) {
  const { meta } = useStore(),
    p = meta.settings,
    [period, periodChange] = useState("Semana"),
    daily: Record<string, number> = meta.daily;
  const units = works.flatMap((w) => w.units),
    time = Object.values(daily).reduce((n, t) => n + t, 0),
    minutes = (s: number) =>
      (s / 60).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " min";
  const days = Array.from({ length: 365 }, (_, i) => {
    let d = new Date();
    d.setDate(d.getDate() - 364 + i);
    return today(+d);
  });
  const data =
    period === "Ano"
      ? Array.from({ length: 12 }, (_, i) => {
          let d = new Date();
          d.setDate(1);
          d.setMonth(d.getMonth() + i - 11);
          const month = today(+d).slice(0, 7);
          return [
            month,
            Object.entries(daily).reduce(
              (n, [day, t]) => n + (day.startsWith(month) ? t : 0),
              0,
            ),
          ] as const;
        })
      : days
          .slice(period === "Semana" ? -7 : -30)
          .map((d) => [d, daily[d] || 0] as const);
  const max = Math.max(60, ...data.map(([, n]) => n));
  return (
    <div className="stack">
      <h1>Estatísticas</h1>
      <div className="stats">
        {Object.entries({
          Obras: works.length,
          Volumes: units.filter((u) => u.kind === "Volume").length,
          Capítulos: units.filter((u) => u.kind === "Capítulo").length,
          Páginas: works.reduce((n, w) => n + pages(w), 0),
          "Páginas lidas": units.reduce(
            (n, u) =>
              n + (reflow(u.src) ? 0 : u.done ? u.src.pages.length : u.page),
            0,
          ),
          Concluídas: works.filter((w) => w.status === "Concluídos").length,
          Favoritos: works.filter((w) => w.fav).length,
          "Espaço em disco":
            (units.reduce((n, u) => n + u.src.size, 0) / 1048576).toFixed(1) +
            " MiB",
          Leitura: minutes(time),
          "Por dia ativo": minutes(
            time / Math.max(1, Object.keys(daily).length),
          ),
        }).map(([k, v]) => (
          <div key={k}>
            <strong>{v}</strong>
            {k}
          </div>
        ))}
      </div>
      <div className="row between">
        <h2>Tempo de leitura</h2>
        <Input
          label=""
          value={period}
          on={periodChange}
          options={["Semana", "Mês", "Ano"]}
        />
      </div>
      <div className="chart">
        {data.map(([d, n]) => (
          <div
            key={d}
            title={d + " · " + minutes(n)}
            style={{ height: Math.max(2, (n * 100) / max) + "%" }}
          />
        ))}
      </div>
      <div className="row between">
        <small>{data[0][0]}</small>
        <small>{data.at(-1)![0]}</small>
      </div>
      <Input
        label="Meta diária em minutos"
        type="number"
        min={1}
        value={p.goal || 20}
        on={(goal) => settings({ goal })}
      />
      <progress value={daily[today()] || 0} max={(p.goal || 20) * 60} />
      <strong>Hoje · {minutes(daily[today()] || 0)}</strong>
      <h2>Últimos 365 dias</h2>
      <div className="calendar">
        {days.map((d) => (
          <span
            key={d}
            title={d + " · " + minutes(daily[d] || 0)}
            style={{
              opacity: Math.max(0.12, Math.min(1, (daily[d] || 0) / 1200)),
            }}
          />
        ))}
      </div>
      <div className="form">
        {Object.entries({
          authors: "Autores",
          genres: "Gêneros",
          tags: "Tags",
        }).map(([k, l]) => (
          <div key={k}>
            <h3>{l}</h3>
            {counts(works, k)
              .slice(0, 10)
              .map(([name, count]) => (
                <p key={name}>
                  {name} · {count}
                </p>
              ))}
          </div>
        ))}
      </div>
    </div>
  );
}
