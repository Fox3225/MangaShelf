import assert from "node:assert/strict";

export async function missingSources(p, replacement, shot) {
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const rows = p.locator(".detail .unit");
  const open = async (section) => {
    await click(section);
    await p
      .locator(".book .title")
      .filter({ hasText: "Horizonte" })
      .first()
      .click();
    await rows.first().waitFor();
  };
  const close = () => p.locator("dialog").waitFor({ state: "hidden" });
  await open("Biblioteca");
  assert.equal(await rows.count(), 2);
  await rows.nth(1).getByText("Ausente", { exact: true }).waitFor();
  const original = await rows.locator("small.truncate").allInnerTexts();
  const taken = await rows
    .first()
    .locator("small.truncate")
    .getAttribute("title");
  await click("Remover ausente");
  await click("Cancelar");
  await close();
  assert.equal(await rows.count(), 2);
  await click("Voltar");
  await click("Atualizar biblioteca");
  await p.locator("dialog .missingCard").waitFor();
  assert.equal(await p.locator("dialog .missingCard").count(), 1);
  const inDialog = (name) =>
    p.locator("dialog").getByRole("button", { name, exact: true }).click();
  if (replacement) {
    await shot("revisar-ausente");
    await inDialog("Mudar caminho");
    const field = p.getByLabel("Novo caminho");
    await field.fill(taken);
    await inDialog("Salvar caminho");
    await p.getByText(/Caminho já vinculado/).waitFor();
    await field.fill(replacement);
    await inDialog("Salvar caminho");
  } else {
    await inDialog("Remover ausente");
    await inDialog("Confirmar remoção");
  }
  await close();
  await p.reload();
  await open("Biblioteca");
  assert.deepEqual(
    await rows.locator("small.truncate").allInnerTexts(),
    replacement ? original : original.slice(0, 1),
  );
  assert.equal(await rows.locator(".error").count(), 0);
  if (replacement) {
    assert.equal(
      await rows.nth(1).locator("small.truncate").getAttribute("title"),
      replacement,
    );
  } else {
    await click("Voltar");
    await click("Atualizar biblioteca");
    await p.getByText(/fontes já cadastradas/).waitFor();
    await open("Lixeira");
    assert.deepEqual(
      await rows.locator("small.truncate").allInnerTexts(),
      original.slice(1),
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    replacement
      ? "OK caminho atualizado e progresso preservado"
      : "OK unidade ausente na lixeira, sem novo alerta",
  );
}
