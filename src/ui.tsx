import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type ButtonHTMLAttributes,
} from "react";
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  ImagePlus,
  X,
  type LucideIcon,
} from "lucide-react";
import { cover, pickArt, release } from "./formats";
import { bytes, url } from "./native";
import { modal, toast, useStore } from "./store";
import { move, type Props, type Work, type Unit } from "./model";
type Btn = ButtonHTMLAttributes<HTMLButtonElement> & {
  icon?: LucideIcon;
  label?: string;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => any;
};
export function B({
  icon: Icon,
  label,
  children,
  onClick,
  className = "",
  ...rest
}: Btn) {
  return (
    <button
      type="button"
      {...rest}
      title={label || rest.title}
      aria-label={label}
      className={className + (!children ? " icon" : "")}
      onClick={(e) => {
        try {
          Promise.resolve(onClick?.(e)).catch(toast);
        } catch (error) {
          toast(error);
        }
      }}
    >
      {Icon && <Icon size={18} />} {children}
    </button>
  );
}
export function Input({
  label,
  value,
  on,
  options,
  type = "text",
  suggestions,
  ...props
}: {
  label: string;
  value?: any;
  on: (v: any) => void;
  options?: string[];
  type?: string;
  suggestions?: string[];
  [k: string]: any;
}) {
  const id = ReactId();
  const attrs = {
    ...props,
    value: value ?? "",
    onChange: (e: any) =>
      on(
        type === "number" || type === "range"
          ? e.target.value === ""
            ? ""
            : Number(e.target.value)
          : e.target.value,
      ),
  };
  if (type === "checkbox")
    return (
      <label className="check">
        <input
          type="checkbox"
          checked={!!value}
          onChange={(e) => on(e.target.checked)}
        />
        {label}
      </label>
    );
  return (
    <label className={"field " + (type === "textarea" ? "wide" : "")}>
      {label && (
        <span>
          {label}
          {type === "range" ? "  " + value : ""}
        </span>
      )}
      {options ? (
        <select aria-label={label || props.title || "Opções"} {...attrs}>
          {options.map((v) => (
            <option key={v} value={v}>
              {v || "Todos"}
            </option>
          ))}
        </select>
      ) : type === "textarea" ? (
        <textarea {...attrs} />
      ) : (
        <input
          aria-label={label}
          type={type}
          list={suggestions ? id : undefined}
          {...attrs}
        />
      )}
      {suggestions && (
        <datalist id={id}>
          {suggestions.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </datalist>
      )}
    </label>
  );
}
import { useId as ReactId } from "react";
export function Art({
  label,
  value,
  on,
}: {
  label: string;
  value?: string;
  on: (v: string) => void;
}) {
  return (
    <div className="row">
      {value && <img src={value} className="mini" />}
      <B
        icon={ImagePlus}
        onClick={async () => {
          const img = await pickArt();
          if (img) on(img);
        }}
      >
        {label}
      </B>
      {value && <B icon={X} label="Remover imagem" onClick={() => on("")} />}
    </div>
  );
}
export function Cover({
  w,
  u,
  raw = false,
}: {
  w: Work;
  u?: Unit;
  raw?: boolean;
}) {
  const { privateMode } = useStore(),
    s = (u || w.units[0])?.src;
  const art = u ? u.art : w.cover || w.units[0]?.art;
  const [src, setSrc] = useState("");
  useEffect(() => {
    setSrc("");
    if (!s || art || privateMode) return;
    let alive = true,
      object = "";
    bytes({ id: s.id })
      .then((data) => {
        if (alive) {
          object = url(data);
          setSrc(object);
        }
      })
      .catch(async () => {
        if (!alive || s.error) return;
        try {
          const data = await cover(s);
          if (alive) setSrc(data);
        } catch {
        } finally {
          release(s);
        }
      });
    return () => {
      alive = false;
      if (object) URL.revokeObjectURL(object);
    };
  }, [s?.id, s?.stamp, art, privateMode]);
  return (
    <div className={"cover " + (raw ? "raw" : "")}>
      {!privateMode && (art || src) ? (
        <img
          loading="lazy"
          src={art || src}
          alt=""
          style={{
            objectPosition: (w.x ?? 50) + "% " + (w.y ?? 50) + "%",
            objectFit: w.contain ? "contain" : "cover",
          }}
        />
      ) : (
        <BookOpen size={32} />
      )}
    </div>
  );
}
export function Dialog({
  title,
  children,
  footer,
  close = () => modal(),
}: {
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  close?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    { toast: message } = useStore();
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <h2>{title}</h2>
        <B label="Fechar" icon={X} onClick={close} />
      </header>
      <section>{children}</section>
      {footer && <footer>{footer}</footer>}
      {message && (
        <div role="status" className="toast">
          {message}
        </div>
      )}
    </dialog>
  );
}
export function Reorder({
  items,
  index,
  on,
}: {
  items: any[];
  index: number;
  on: (items: any[]) => void;
}) {
  return (
    <div className="row tight">
      {[-1, 1].map((d) => (
        <B
          key={d}
          icon={d < 0 ? ChevronUp : ChevronDown}
          label={d < 0 ? "Subir" : "Descer"}
          disabled={!items[index + d]}
          onClick={() => on(move(items, index, d))}
        />
      ))}
    </div>
  );
}
export const bind = (p: Props, on: (p: Props) => void, k: string) => ({
  value: p[k],
  on: (v: any) => on({ ...p, [k]: v }),
});
