import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { Props } from "./model";
export const win = getCurrentWindow();
export const call = <T = any>(op: string, v: Props = {}) =>
  invoke<T>("call", { op, v });
export const bytes = (v: Props) => invoke<ArrayBuffer>("bytes", { v });
export const cancel = () => invoke("cancel");
export const read = (path: string, name = "", start = 0, length = 0) =>
  bytes({ path, name, start, length });
export const url = (data: ArrayBuffer) => URL.createObjectURL(new Blob([data]));
export const errorText = (e: unknown) => String(e).replace(/^Error: /, "");
