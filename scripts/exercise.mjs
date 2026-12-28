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
  await open("Viagem");
  for (const [index, format] of ["ZIP", "RAR"].entries()) {
    assert.match(
      await p.locator(".unit").nth(index).innerText(),
      new RegExp(format + " · 3 pág"),
    );
    await unit(index);
    const page = p.getByLabel("Página", { exact: true });
    assert.equal(await page.inputValue(), "2");
    for (const [number, width] of [
      [2, 700],
      [3, 680],
      [1, 600],
    ]) {
      if (number === 3) await key("End");
      if (number === 1) await key("Home");
      const image = p.locator('.sheet img[alt="Página ' + number + '"]');
      await image.waitFor();
      assert.equal(
        await image.evaluate(async (img) => {
          await img.decode();
          return img.naturalWidth;
        }),
        width,
      );
    }
    await close();
    log(format, "retomada e leitura das três imagens em subpasta");
  }
  await click("Voltar");
  await open("Aurora");
  await unit(0);
  await mode("Individual");
  const viewport = p.locator(".reader .viewport");
  const measure = async () => {
    await viewport.locator(".sheet img").first().waitFor();
    return viewport.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      const img = el.querySelector(".sheet img");
      const r = img.getBoundingClientRect();
      return {
        width: r.width,
        height: r.height,
        ratio: img.naturalWidth / img.naturalHeight,
        availableWidth: el.clientWidth,
        availableHeight: el.clientHeight,
        overflowX: el.scrollWidth - el.clientWidth,
        overflowY: el.scrollHeight - el.clientHeight,
        center: r.left + r.width / 2 - rect.left - el.clientWidth / 2,
        top: r.top - rect.top,
        header:
          document.querySelector(".readtop")?.getBoundingClientRect().bottom ??
          0,
        footer:
          document.querySelector(".readbottom")?.getBoundingClientRect().top ??
          window.innerHeight,
        viewportTop: rect.top,
        viewportBottom: rect.bottom,
      };
    });
  };
  const checkFit = async (axis) => {
    const buttonName = "Ajustar à " + axis;
    await click(buttonName);
    await wait(200);
    assert.equal(await button(buttonName).getAttribute("aria-pressed"), "true");
    assert.equal(
      await p.locator('.fitButtons [aria-pressed="true"]').count(),
      1,
    );
    const m = await measure();
    log("Fit", axis, m);
    assert.ok(
      m.viewportTop >= m.header - 1 && m.viewportBottom <= m.footer + 1,
    );
    assert.ok(Math.abs(m.width / m.height - m.ratio) < 0.002);
    assert.ok(Math.abs(m.center) <= 1 && m.overflowX <= 1);
    assert.ok(Math.abs(m.top) <= 1);
    if (axis === "altura") {
      assert.ok(
        Math.abs(m.height - m.availableHeight) <= 1 && m.overflowY <= 1,
      );
    } else {
      assert.ok(Math.abs(m.width - m.availableWidth) <= 1 && m.overflowY > 0);
    }
  };
  await click("Aproximar");
  await checkFit("altura");
  await shot("fit-altura");
  await checkFit("largura");
  await shot("fit-largura");
  await viewport.evaluate((el) => (el.scrollTop = 125));
  await wait(150);
  assert.ok((await measure()).top < -120);
  const currentPage = await p
    .getByLabel("Página", { exact: true })
    .inputValue();
  const fullReader = p.locator('.reader[data-fullscreen="true"]');
  const exit = button("Sair da tela cheia");
  const checkFullscreen = async () => {
    await fullReader.waitFor();
    await wait(450);
    const { width, height } = await p.evaluate(() => ({
      width: window.innerWidth,
      height: window.innerHeight,
    }));
    const middle = Math.round(width / 2);
    const bounds = await viewport.boundingBox();
    assert.deepEqual(bounds, { x: 0, y: 0, width, height });
    assert.equal(
      await viewport.evaluate((el) => getComputedStyle(el).scrollbarWidth),
      "none",
    );
    await p.mouse.move(15, 2);
    await p.mouse.click(middle, Math.round(height / 2));
    await p.mouse.move(width - 2, height - 2);
    await key("s");
    await key("Escape");
    await key("F11");
    assert.equal(await fullReader.count(), 1);
    assert.equal(
      await p
        .locator(".readtop, .readbottom, .readerPanel, .finish, .toast, .busy")
        .count(),
      0,
    );
    assert.equal(await exit.count(), 0);
    await shot("tela-cheia");
    await p.mouse.move(middle, 1);
    await exit.waitFor();
    await p.mouse.move(middle + 160, 10);
    await exit.waitFor({ state: "hidden" });
    await p.mouse.move(middle, 1);
    await p.mouse.move(middle, 66, { steps: 10 });
    await exit.waitFor();
    const rect = await exit.boundingBox();
    assert.ok(Math.abs(rect.x + rect.width / 2 - middle) <= 1 && rect.y < 80);
    await shot("tela-cheia-sair");
    // O ponteiro pode sair da área de ativação durante a captura do WebView2.
    await p.mouse.move(middle, 1);
    await p.mouse.move(middle, rect.y + rect.height / 2);
    await exit.click();
    await p.locator(".readtop").waitFor();
    await wait(400);
    assert.equal(await fullReader.count(), 0);
    assert.equal(await exit.count(), 0);
    assert.equal(
      await p.getByLabel("Página", { exact: true }).inputValue(),
      currentPage,
    );
    assert.ok(Math.abs((await measure()).top + 125) < 3);
    log("Tela cheia sem barras, saída pelo X", width, height, currentPage);
  };
  await click("Tela cheia");
  await checkFullscreen();
  await click("Ajustes do leitor");
  await key("F11");
  await checkFullscreen();
  await close();
  await unit(0);
  assert.equal(
    await button("Ajustar à largura").getAttribute("aria-pressed"),
    "true",
  );
  await checkFit("altura");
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
  await click("Ajustar à largura");
  await wait(200);
  assert.ok((await measure()).overflowX <= 1);
  await click("Ajustar à altura");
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
