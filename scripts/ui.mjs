import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { mkdirSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
const profile = process.argv[2] || "perfil",
  root = resolve("build", profile);
mkdirSync(root, { recursive: true });
const port = 24000 + Math.floor(Math.random() * 10000);
const child = spawn(
  resolve(process.argv[3] || "src-tauri/target/release/mangashelf.exe"),
  [],
  {
    windowsHide: true,
    env: {
      ...process.env,
      MANGA_TEST:
        process.argv[4] === "organize" ? resolve(root, "Dados") : root,
      MANGA_MANUAL: "1",
      WEBVIEW2_USER_DATA_FOLDER: resolve("build", "testweb-" + profile),
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:
        "--remote-debugging-port=" +
        port +
        " --disable-background-timer-throttling",
    },
  },
);
let browser;
try {
  for (let i = 0; i < 35; i++) {
    await wait(250);
    try {
      browser = await chromium.connectOverCDP("http://127.0.0.1:" + port, {
        timeout: 1200,
      });
      break;
    } catch {}
  }
  if (!browser) throw Error("WebView2 não respondeu");
  const context = browser.contexts()[0],
    p = context.pages()[0];
  p.setDefaultTimeout(4000);
  p.on("pageerror", (e) => console.error("erro", e));
  p.on("console", (m) => {
    if (["warning", "error"].includes(m.type()))
      console.log(m.text().slice(0, 320));
  });
  await context.setOffline(true);
  const shot = async (name) => {
    await wait(600);
    await p.screenshot({ path: "build/" + name + ".png", timeout: 6000 });
  };
  await wait(800);
  console.log(p.url(), (await p.locator("body").innerText()).slice(-720));
  await shot(profile);
  if (process.argv[4] === "organize") {
    await (
      await import("./organize-test.mjs")
    ).exerciseOrganization(p, root, shot);
  } else if (process.argv[4] === "missing") {
    await (
      await import("./missing.mjs")
    ).missingSources(p, process.argv[5], shot);
  } else if (process.argv[4] === "move") {
    await (
      await import("./move-unit.mjs")
    ).moveUnit(p, process.argv[5] === "missing");
  } else if (process.argv[4] === "smoke") {
    const assert = (await import("node:assert/strict")).default;
    await p.locator(".welcome").waitFor();
    assert.equal(await p.locator(".book").count(), 0);
    await p
      .getByRole("button", { name: "Configurações", exact: true })
      .first()
      .click();
    await p.getByText("Sobre o MangaShelf", { exact: true }).click();
    await p.getByText("Licenças de terceiros", { exact: true }).click();
    await p.locator("dialog pre").waitFor();
    assert.match(await p.locator("dialog pre").innerText(), /rar-reader/);
    await p.keyboard.press("Escape");
    await p
      .getByRole("button", { name: "Início", exact: true })
      .first()
      .click();
    await p.setViewportSize({ width: 800, height: 600 });
    await shot("compacta");
    console.log("ok: abertura vazia, licenças offline e layout compacto");
  } else if (process.argv[4] === "exercise") {
    await (await import("./exercise.mjs")).exercise(p, shot, child.pid);
  } else if (profile === "perfil") {
    await p.getByRole("button", { name: "Biblioteca", exact: true }).click();
    await shot("grid");
    await p
      .locator("button.title")
      .filter({ hasText: "Aurora" })
      .first()
      .click();
    await shot("detail");
    await p
      .locator(".unit")
      .first()
      .getByLabel("Abrir", { exact: true })
      .click();
    await wait(800);
    await shot("reader");
    console.log(await p.locator(".reader").innerText());
    await p.keyboard.press("Escape");
  }
} finally {
  if (browser) await browser.close();
  child.kill();
}
