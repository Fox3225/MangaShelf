import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { join, basename, resolve } from "node:path";
import {
  mkdirSync,
  copyFileSync,
  cpSync,
  writeFileSync,
  existsSync,
} from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
export function prepare(profile, exe) {
  assert.match(profile, /^ensaio-[\w-]+$/);
  const base = resolve("build", profile);
  assert.ok(existsSync(join(base, "ok.json")));
  const root = resolve("build", "org-" + crypto.randomUUID());
  mkdirSync(root);
  const dir = (name) => {
    const p = join(root, name);
    mkdirSync(p);
    return p;
  };
  const dados = dir("Dados"),
    old = dir("Origem"),
    dest = dir("Destino"),
    other = dir("Busca");
  copyFileSync(exe, join(root, "MangaShelf.exe"));
  writeFileSync(join(root, "portable.flag"), "");
  copyFileSync(
    join(base, "biblioteca.sqlite"),
    join(dados, "biblioteca.sqlite"),
  );
  const db = new DatabaseSync(join(dados, "biblioteca.sqlite"));
  const rows = db
    .prepare(
      "select works.title,units.ordinal,units.data as u,sources.data as s from works join units on works.id=units.work join sources on sources.unit=units.id",
    )
    .all();
  const archive = JSON.parse(
    rows.find((r) => r.title === "Horizonte" && r.ordinal === 1).s,
  );
  cpSync(archive.path, join(root, "Disponível"), { recursive: true });
  for (const r of rows) {
    let s = JSON.parse(r.s),
      u = JSON.parse(r.u);
    if (r.title === "Viagem") {
      const name = basename(s.path);
      copyFileSync(s.path, join(old, name));
      copyFileSync(s.path, join(dest, name));
      s.path = join(old, name);
    } else if (r.title === "Horizonte") {
      s = {
        ...archive,
        id: s.id,
        path: join(root, r.ordinal ? "Antiga" : "Disponível"),
      };
      u.page = 0;
      u.offset = r.ordinal ? 0.8 : 0;
      u.done = false;
    } else if (r.title === "Longo") {
      copyFileSync(s.path, join(other, "Renomeado.cbz"));
      s.path = join(other, "Ausente.cbz");
    } else continue;
    db.prepare("update sources set path=?,hash=?,data=? where id=?").run(
      s.path,
      s.hash,
      JSON.stringify(s),
      s.id,
    );
    db.prepare("update units set data=? where id=?").run(
      JSON.stringify(u),
      u.id,
    );
  }
  const meta = JSON.parse(db.prepare("select data from meta").get().data);
  meta.settings = { ...meta.settings, updates: false, watch: [] };
  db.prepare("update meta set data=?").run(JSON.stringify(meta));
  db.close();
  console.log(basename(root));
}
export async function exerciseOrganization(p, root, shot) {
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const done = async () => {
    await p.locator("dialog").waitFor({ state: "hidden" });
    assert.deepEqual(errors, []);
  };
  await click("Biblioteca");
  await click("Organizar");
  await p
    .getByText(/Renomeado.cbz/)
    .first()
    .waitFor({ timeout: 12000 });
  const chosen = p
    .locator("dialog .missingCard")
    .filter({ hasText: "Renomeado.cbz" })
    .getByRole("checkbox");
  await chosen.check();
  await shot("030-locate");
  await click("Aplicar alterações (1)");
  await done();
  await click("Organizar");
  await click("Mesclar duplicados");
  await click("Revisar mesclagem");
  await p.getByText(/Resultado previsto · 40%/).waitFor();
  await shot("030-merge");
  await click("Confirmar mesclagem");
  await done();
  await click("Organizar");
  await click("Mudar caminhos");
  await p
    .getByLabel("Pasta de origem", { exact: true })
    .fill(join(root, "Origem"));
  await p.getByLabel("Nova pasta", { exact: true }).fill(join(root, "Destino"));
  await click("Revisar caminhos");
  await shot("030-bulk");
  await click("Aplicar alterações (2)");
  await done();
  await p.reload();
  await click("Biblioteca");
  const open = async (title) =>
    p.locator(".book .title").filter({ hasText: title }).first().click();
  await open("Horizonte");
  const rows = p.locator(".detail .unit");
  assert.equal(await rows.count(), 1);
  assert.match(await rows.first().innerText(), /40%/);
  await click("Voltar");
  await open("Longo");
  assert.match(
    await rows.first().locator("small.truncate").getAttribute("title"),
    /Renomeado.cbz/,
  );
  await click("Voltar");
  await open("Viagem");
  for (const r of await rows.all())
    assert.ok(
      (await r.locator("small.truncate").getAttribute("title")).includes(
        join(root, "Destino"),
      ),
    );
  await rows.first().getByLabel("Abrir", { exact: true }).click();
  const img = p.locator(".sheet img").first();
  await img.waitFor();
  await wait(650);
  await click("Ajustar à altura");
  await wait(300);
  const bounds = await img.boundingBox(),
    x = bounds.x + bounds.width / 2,
    y = bounds.y + bounds.height / 2;
  const page = p.getByLabel("Página", { exact: true }),
    before = await page.inputValue();
  await p.mouse.move(x, y);
  await p.keyboard.down("Control");
  await p.mouse.wheel(0, -120);
  await p.keyboard.up("Control");
  await wait(450);
  assert.match(await p.locator(".readtop").innerText(), /110%/);
  assert.equal(await page.inputValue(), before);
  assert.ok((await img.boundingBox()).height > bounds.height);
  await p.mouse.down({ button: "right" });
  await p.mouse.move(x + 24, y + 10);
  await p.locator(".readerLens img").waitFor();
  await shot("030-lens");
  await p.mouse.up({ button: "right" });
  await wait(150);
  assert.equal(await p.locator(".readerLens").count(), 0);
  assert.equal(await page.inputValue(), before);
  await p.keyboard.down("Control");
  await p.mouse.wheel(0, 120);
  await p.keyboard.up("Control");
  await wait(350);
  assert.match(await p.locator(".readtop").innerText(), /100%/);
  assert.deepEqual(errors, []);
  console.log(
    "OK busca automática, mesclagem 40%, mudança de raiz, zoom e lupa",
  );
}
