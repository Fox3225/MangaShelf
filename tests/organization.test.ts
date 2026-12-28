import { test } from "node:test";
import assert from "node:assert/strict";
import { newUnit, newWork, progress, type Source } from "../src/model";
import {
  entriesOf,
  duplicates,
  mergePlan,
  remap,
  contentKey,
} from "../src/organization";
const src = (path: string): Source => ({
  id: crypto.randomUUID(),
  path,
  format: "Pasta",
  hash: path,
  names: ["1.jpg", "2.jpg"],
  pages: ["1.jpg", "2.jpg"],
  stamp: "",
  size: 123,
});
const meta = { settings: { watch: [] }, history: [] };
test("Mudança de raiz respeita o limite entre pastas e conserva a subpasta", () => {
  assert.equal(
    remap("C:\\Acervo\\A\\B.zip", "c:/acervo/", "D:\\Livros\\"),
    "D:\\Livros\\A\\B.zip",
  );
  assert.equal(
    remap("C:\\Acervo antigo\\A", "C:\\Acervo", "D:\\Livros"),
    undefined,
  );
  assert.equal(remap("D:\\A.rar", "D:\\", "F:\\"), "F:\\A.rar");
});
test("Sugestão por conteúdo distingue arquivo e pasta e ignora a ordem da lista", () => {
  const a = src("A"),
    b = src("B");
  b.names.reverse();
  assert.equal(contentKey(a), contentKey(b));
  b.size++;
  assert.notEqual(contentKey(a), contentKey(b));
  assert.equal(
    contentKey({ ...a, format: "CBZ", hash: "igual" }),
    contentKey({ ...b, format: "ZIP", hash: "igual" }),
  );
});
test("Mescla os 40% da origem ausente sem perder a cópia disponível, o favorito e as notas", () => {
  const a = newWork("Atual"),
    b = newWork("Antiga", { fav: true, collections: ["Viagens"] });
  const keep = newUnit(src("C:\\Atual")),
    old = newUnit(src("D:\\Antiga"));
  old.offset = 0.8;
  old.last = 107;
  old.src.error = "Ausente";
  old.notes = [{ type: "Anotação", text: "lembrar", page: 0, offset: 0.25 }];
  keep.notes = [...old.notes, { ...old.notes[0], text: "ler" }];
  a.units = [keep];
  b.units = [old];
  const [[first, second]] = duplicates(entriesOf([b, a]));
  const plan = mergePlan(first, second, {
    ...meta,
    history: [{ id: b.id, unit: old.id }],
  });
  assert.equal(plan.merged.src.path, keep.src.path);
  assert.equal(progress(plan.merged), 0.4);
  assert.equal(plan.merged.notes.length, 2);
  assert.equal(plan.changed[0].fav, true);
  assert.deepEqual(plan.changed[0].collections, ["Viagens"]);
  assert.equal(plan.changed[1].deleted, true);
  assert.deepEqual(plan.meta.history, [{ id: a.id, unit: keep.id }]);
  assert.equal(progress(keep), 0);
  assert.throws(() => mergePlan(second, first, meta));
});
test("Duas unidades na mesma obra mantêm os outros capítulos, sem duplicar o registro", () => {
  const work = newWork("A");
  const one = newUnit(src("C:\\A")),
    two = newUnit(src("D:\\A")),
    third = newUnit(src("D:\\B"));
  third.src.size = 101;
  work.units = [one, two, third];
  two.page = 1;
  const [[a, b]] = duplicates(entriesOf([work]));
  const plan = mergePlan(a, b, meta);
  assert.deepEqual(
    plan.changed[0].units.map((u) => u.id),
    [one.id, third.id],
  );
  assert.equal(plan.changed[1].units[0].id, two.id);
  assert.equal(plan.changed[1].deleted, true);
  assert.equal(plan.merged.page, 1);
});
