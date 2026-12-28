import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
export async function exercise(p, shot, pid) {
  const button = (name) => p.getByRole("button", { name, exact: true }).first();
  const click = async (name) => button(name).click();
  const open = async (title) => {
    await click("Biblioteca");
    await p.locator(".book .title").filter({ hasText: title }).first().click();
  };
  const unit = async (i) => {
    await p
      .locator(".unit")
      .nth(i)
      .getByLabel("Abrir", { exact: true })
      .click();
    await wait(450);
  };
  const key = async (k) => {
    await p.keyboard.press(k);
    await wait(180);
  };
  const close = async () => {
    await p.mouse.move(30, 35);
    await p.locator('.reader [aria-label="Voltar"]').click();
  };
  const mode = async (text) => {
    await p.mouse.move(300, 32);
    await click("Ajustes do leitor");
    await p.getByLabel("Modo", { exact: true }).selectOption({ label: text });
    await p.locator('.readerPanel [aria-label="Fechar"]').click();
    await wait(800);
  };
  const results = [];
  function log(...r) {
    console.log(...r);
    results.push(r);
  }
  const memory = () =>
    Number(
      execFileSync(
        "powershell.exe",
        [
          "-NoProfile",
          "-Command",
          "$tree=Get-CimInstance Win32_Process;$ids=@(" +
            pid +
            ");1..5|ForEach-Object{$ids+=@($tree|Where-Object {$_.ParentProcessId -in $ids}|ForEach-Object {$_.ProcessId})};[Math]::Round((Get-Process -Id ($ids|Select-Object -Unique) -ErrorAction SilentlyContinue|Measure-Object WorkingSet64 -Sum).Sum/1MB)",
        ],
        { windowsHide: true },
      )
        .toString()
        .trim(),
    );
  await open("Aurora");
  await unit(0);
  await key("End");
  await key("ArrowRight");
  await p.locator(".finish .primary").click();
  await p.locator(".reader .sheet img").first().waitFor();
  assert.match(await p.locator(".readtop").innerText(), /Volume 02/);
  log("PDF → CBZ");
  await key("Home");
  await mode("Dupla");
  await key("ArrowRight");
  await wait(650);
  assert.equal(await p.locator(".sheet img").count(), 2);
  await shot("dupla");
  log("dupla", await p.locator(".sheet img").count());
  await mode("Webtoon");
  await key("End");
  await wait(1200);
  const scroll = async () =>
    p.locator(".viewport").evaluate((el) => {
      el.scrollTop = el.scrollHeight - 1800;
      return [el.scrollTop, el.scrollHeight];
    });
  const before = await scroll();
  await wait(850);
  await close();
  await unit(1);
  await wait(1200);
  const after = await p
    .locator(".viewport")
    .evaluate((el) => [el.scrollTop, el.scrollHeight]);
  log("rolagem", before, after);
  assert.ok(Math.abs(before[1] - before[0] - (after[1] - after[0])) < 5);
  await close();
  await click("Voltar");
  await open("Maré");
  await unit(0);
  const txt = async () =>
    p
      .locator(".prose")
      .evaluate((el) =>
        [...el.querySelectorAll("[data-block]")]
          .find((x) => x.getBoundingClientRect().bottom > 3)
          ?.textContent?.slice(0, 14),
      );
  await p.locator(".prose").evaluate((el) => (el.scrollTop = 11530));
  await wait(750);
  const t = await txt();
  await click("Ajustes do leitor");
  await p.locator(".readerPanel input[type=range]").first().focus();
  await key("ArrowRight");
  await p.locator('.readerPanel [aria-label="Fechar"]').click();
  await wait(650);
  let t2 = await txt();
  await close();
  await unit(0);
  await wait(800);
  const t3 = await txt();
  log("EPUB", t, t2, t3);
  assert.equal(t, t2);
  assert.equal(t2, t3);
  await close();
  await click("Voltar");
  if (await p.locator(".book .title").filter({ hasText: "Longo" }).count()) {
    await open("Longo");
    await unit(0);
    const metrics = [memory()];
    await mode("Webtoon");
    for (const i of [5, 15, 35, 64, 90, 125, 150, 179]) {
      await p
        .locator(".viewport")
        .evaluate(
          (el, n) =>
            el.querySelector('[data-page="' + n + '"]').scrollIntoView(),
          i,
        );
      await wait(430);
      if ([15, 90, 179].includes(i)) metrics.push(memory());
    }
    log(
      "memória MiB",
      metrics,
      "imagens ativas",
      await p.locator(".sheet img").count(),
    );
    await close();
    await click("Voltar");
  }
  await click("Selecionar todos");
  await click("Editar em massa");
  await p.locator("dialog input").first().fill("Fantasia, Romance");
  await p.locator("dialog").getByText("Aplicar alterações").click();
  await wait(400);
  await p.locator("#search").fill("Fantasia + Romance - Isekai");
  await wait(400);
  log("filtro", await p.locator(".book .title").allInnerTexts());
  await p.reload();
  await wait(800);
  await click("Biblioteca");
  await p.locator("#search").fill("Fantasia + Romance - Isekai");
  await wait(500);
  assert.ok((await p.locator(".book").count()) >= 3);
  log("filtro persistente");
  writeFileSync("build/ui-report.json", JSON.stringify(results, null, 2));
}
