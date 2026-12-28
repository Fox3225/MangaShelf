import assert from "node:assert/strict";

export async function moveUnit(p, missing) {
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const rows = p.locator(".detail .unit");
  const open = async (title) => {
    await p.getByRole("button", { name: "Biblioteca", exact: true }).click();
    await p.locator(".book .title").filter({ hasText: title }).first().click();
    await p
      .getByRole("heading", { name: title, exact: true })
      .first()
      .waitFor();
  };
  const save = async (row, title) => {
    await row.getByLabel("Editar volume ou capítulo").click();
    await p.locator("dialog input[list]").first().fill(title);
    await p.getByRole("button", { name: "Salvar unidade" }).click();
    await p.locator("dialog").waitFor({ state: "hidden", timeout: 4000 });
    assert.ok(
      await p.locator("#root > *").count(),
      "Tela vazia ao salvar unidade",
    );
    assert.deepEqual(errors, []);
    assert.equal(await p.locator(".detail h1").innerText(), title);
  };
  await open("Horizonte");
  assert.equal(await rows.count(), 2);
  const source = rows.nth(1);
  if (missing)
    await source
      .getByText("Ausente", { exact: true })
      .waitFor({ timeout: 4000 });
  const original = await rows.allInnerTexts();
  await save(source, "Temporária");
  assert.deepEqual(await rows.allInnerTexts(), [original[1]]);

  await p.reload();
  await open("Horizonte");
  assert.deepEqual(await rows.allInnerTexts(), [original[0]]);
  await p
    .locator(".detail")
    .getByRole("button", { name: "Voltar", exact: true })
    .click();
  await open("Temporária");
  assert.deepEqual(await rows.allInnerTexts(), [original[1]]);
  await save(rows.first(), "Horizonte");
  assert.deepEqual(await rows.allInnerTexts(), original);
  await save(rows.first(), "Horizonte");
  assert.deepEqual(await rows.allInnerTexts(), original);
  await p.reload();
  await open("Horizonte");
  assert.deepEqual(await rows.allInnerTexts(), original);
  assert.deepEqual(errors, []);
  console.log(
    "OK: separar, reunir e editar sem perder dados nem apagar a interface",
  );
}
