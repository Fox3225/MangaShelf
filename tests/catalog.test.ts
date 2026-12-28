import { test } from "node:test";
import assert from "node:assert/strict";
import {
  newWork,
  newUnit,
  parsed,
  matches,
  bulk,
  order,
  natural,
  refresh,
  resume,
  pages,
  progress,
  formats,
  trashMissing,
  type Source,
} from "../src/model";
const source = (
  format = "CBZ",
  names = ["1.jpg", "2.png", "10.webp"],
): Source => ({
  id: crypto.randomUUID(),
  names,
  pages: names,
  format,
  hash: "",
  stamp: "",
  path: "C:\\Manga\\Aurora." + format,
  size: 123,
});
test("Aurora e Horizonte", () => {
  for (const [i, format] of ["pdf", "cbz", "cbr", "epub"].entries())
    assert.deepEqual(parsed("Aurora - Vol. 0" + (i + 1) + "." + format), {
      title: "Aurora",
      kind: "Volume",
      num: "0" + (i + 1),
    });
  assert.deepEqual(parsed("C:\\Biblioteca\\Horizonte\\Capítulo 01", true), {
    title: "Horizonte",
    kind: "Capítulo",
    num: "01",
  });
  assert.deepEqual(["10.webp", "1.jpg", "2.png"].sort(natural), source().pages);
});
test("ZIP e RAR preservam o formato original e podem ser filtrados", () => {
  for (const format of ["ZIP", "RAR"]) {
    assert.ok(formats.includes(format));
    const work = newWork("Viagem");
    const unit = newUnit(source(format));
    work.units = [unit];
    assert.equal(unit.num, "Aurora");
    assert.ok(matches(work, { format }));
    assert.ok(!matches(work, { format: format === "ZIP" ? "CBZ" : "CBR" }));
  }
});
test("Remover ausentes mantém as unidades disponíveis e preserva o histórico na lixeira", () => {
  const a = newWork("Aurora");
  const b = newWork("Horizonte");
  const keep = newUnit(source("CBZ"));
  const lost = newUnit(source("ZIP"));
  lost.page = 1;
  lost.notes = [{ type: "Anotação", text: "Voltar", offset: 0, page: 1 }];
  a.units = [keep, lost];
  b.units = [newUnit(source("RAR"))];
  const meta = {
    settings: { watch: ["C:\\Pasta", "C:\\Manga"] },
    history: [
      { id: a.id, unit: lost.id },
      { id: a.id, unit: keep.id },
    ],
  };
  const result = trashMissing([a, b], meta, [
    "c:/manga/aurora.zip",
    b.units[0].src.path,
    "C:\\Pasta\\",
  ]);
  const [active, split, whole] = result.changed;
  assert.deepEqual(active.units, [keep]);
  assert.equal(active.id, a.id);
  assert.deepEqual(split.units, [lost]);
  assert.ok(split.deleted && split.id !== a.id);
  assert.deepEqual(whole, { ...b, deleted: true });
  assert.deepEqual(result.meta.settings.watch, ["C:\\Manga"]);
  assert.equal(result.meta.history[0].id, split.id);
  assert.equal(result.meta.history[1].id, a.id);
  assert.equal(a.units.length, 2);
  assert.deepEqual(
    trashMissing([split, whole], result.meta, [lost.src.path]).changed,
    [],
  );
});
test("Decimais, zeros e extras", () => {
  const items = [
    "Extra 1",
    "Capítulo 2.5",
    "Capítulo 10",
    "Capítulo 02",
    "Capítulo 2.11",
  ]
    .map((name) => ({
      ...newUnit(source()),
      ...parsed("Lua - " + name + ".cbz"),
    }))
    .sort(order);
  assert.deepEqual(
    items.map((u) => u.num),
    ["02", "2.11", "2.5", "10", "1"],
  );
});
test("Filtros combinados e edição não destrutiva", () => {
  let w = newWork("Aurora", {
    fav: true,
    authors: ["Lia"],
    tags: ["Fantasia", "Romance"],
  });
  w.units = [newUnit(source("PDF")), newUnit(source("CBR"))];
  assert.ok(
    matches(w, {
      q: "Fantasia + Romance - Isekai",
      format: "CBR",
      author: "lia",
      fav: true,
    }),
  );
  w = bulk(w, "tags", ["Isekai"], "Adicionar");
  assert.equal(matches(w, { q: "Fantasia + Romance - Isekai" }), false);
  w = bulk(w, "tags", ["Isekai"], "Remover");
  w = bulk(w, "authors", ["Ana"], "Substituir");
  assert.ok(
    matches(w, {
      all: "Fantasia",
      any: "Ação, Romance",
      none: "Isekai",
      author: "Ana",
    }),
  );
  assert.ok(w.fav);
});
test("Retomada entre volumes e adição de página", () => {
  const w = newWork("Aurora");
  w.units = [
    { ...newUnit(source("PDF")), last: 100, done: true },
    newUnit(source("CBZ")),
  ];
  assert.equal(resume(w)?.src.format, "CBZ");
  const old = {
    ...w.units[1],
    page: 1,
    offset: 0.35,
    notes: [{ page: 1, offset: 0, text: "ok", type: "nota" }],
  };
  const next = refresh(old, source("Pasta", ["0.png", ...old.src.pages]));
  assert.equal(next.page, 2);
  assert.equal(next.notes[0].page, 2);
  assert.equal(next.src.id, old.src.id);
  assert.equal(next.offset, 0.35);
});
test("EPUB ajustável não infla páginas físicas", () => {
  const w = newWork("Maré");
  const u = newUnit(source("EPUB"));
  w.units = [u];
  assert.equal(pages(w), 0);
  assert.equal(progress({ ...u, page: 1, ratio: 0.5 }), 0.5);
  u.src.fixed = true;
  assert.equal(pages(w), 3);
});
