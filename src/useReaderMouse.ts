import { useLayoutEffect, useRef, type RefObject } from "react";
import type { Props } from "./model";

export function useReaderMouse(
  box: RefObject<HTMLDivElement | null>,
  flow: boolean,
  opts: Props,
  cfg: (change: Props) => void,
  capture: () => void,
) {
  const anchor = useRef<{
    node: HTMLElement;
    x: number;
    y: number;
    rx: number;
    ry: number;
  } | null>(null);
  const latest = useRef({ opts, cfg, capture });
  useLayoutEffect(() => {
    latest.current = { opts, cfg, capture };
    const point = anchor.current;
    const el = box.current;
    if (!el || !point || !point.node.isConnected) return;
    anchor.current = null;
    const r = point.node.getBoundingClientRect();
    el.scrollLeft += r.left + r.width * point.rx - point.x;
    el.scrollTop += r.top + r.height * point.ry - point.y;
    requestAnimationFrame(() => latest.current.capture());
  }, [opts]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const lens = document.createElement("div");
    lens.className = "readerLens";
    lens.setAttribute("aria-hidden", "true");
    let pressed = false;
    let image: HTMLImageElement | null = null;
    const hide = () => {
      lens.remove();
      lens.replaceChildren();
      image = null;
      el.classList.remove("magnifying");
    };
    const stop = () => {
      pressed = false;
      hide();
    };
    const draw = (x: number, y: number) => {
      const img = document.elementFromPoint(x, y);
      if (
        !(img instanceof HTMLImageElement) ||
        !el.contains(img) ||
        !img.naturalWidth
      ) {
        hide();
        return;
      }
      if (image !== img) {
        image = img;
        const copy = img.cloneNode(false) as HTMLImageElement;
        const css = getComputedStyle(img);
        Object.assign(copy.style, {
          objectFit: css.objectFit,
          objectPosition: css.objectPosition,
          filter: el.style.filter,
        });
        lens.replaceChildren(copy);
        el.parentElement!.appendChild(lens);
        el.classList.add("magnifying");
      }
      const r = img.getBoundingClientRect(),
        size = lens.clientWidth / 2;
      const copy = lens.firstElementChild as HTMLImageElement;
      const scale = 2.5;
      lens.style.transform =
        "translate(" +
        (x - lens.offsetWidth / 2) +
        "px," +
        (y - lens.offsetHeight / 2) +
        "px)";
      Object.assign(copy.style, {
        width: img.offsetWidth * scale + "px",
        height: img.offsetHeight * scale + "px",
        left:
          size +
          (r.left + r.width / 2 - x - img.offsetWidth / 2) * scale +
          "px",
        top:
          size +
          (r.top + r.height / 2 - y - img.offsetHeight / 2) * scale +
          "px",
      });
    };
    function pointer(e: PointerEvent) {
      if (e.type === "pointerdown" && e.button === 2) {
        pressed = true;
        e.preventDefault();
      }
      if (!pressed) return;
      if (!(e.buttons & 2)) return stop();
      draw(e.clientX, e.clientY);
    }
    function context(e: MouseEvent) {
      if ((e.target as Element).closest(".pageImage")) e.preventDefault();
    }
    function wheel(e: WheelEvent) {
      if (!e.ctrlKey || !e.deltaY) return;
      e.preventDefault();
      e.stopPropagation();
      stop();
      const { opts, cfg } = latest.current;
      const d = -Math.sign(e.deltaY);
      if (flow) {
        cfg({ size: Math.min(48, Math.max(14, opts.size + d * 2)) });
        return;
      }
      const zoom = Math.min(400, Math.max(25, opts.zoom + d * 10));
      if (zoom === opts.zoom) return;
      const node = (e.target as Element).closest<HTMLElement>(".sheet");
      if (node) {
        const r = node.getBoundingClientRect();
        anchor.current = {
          node,
          x: e.clientX,
          y: e.clientY,
          rx: (e.clientX - r.left) / r.width,
          ry: (e.clientY - r.top) / r.height,
        };
      }
      cfg({ zoom });
    }
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("pointerdown", pointer);
    el.addEventListener("pointermove", pointer);
    el.addEventListener("contextmenu", context);
    el.addEventListener("pointerleave", stop);
    el.addEventListener("pointercancel", stop);
    el.addEventListener("scroll", stop);
    window.addEventListener("pointerup", stop, true);
    window.addEventListener("blur", stop);
    return () => {
      stop();
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("pointerdown", pointer);
      el.removeEventListener("pointermove", pointer);
      el.removeEventListener("contextmenu", context);
      el.removeEventListener("pointerleave", stop);
      el.removeEventListener("pointercancel", stop);
      el.removeEventListener("scroll", stop);
      window.removeEventListener("pointerup", stop, true);
      window.removeEventListener("blur", stop);
    };
  }, [box, flow]);
}
