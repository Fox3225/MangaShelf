import { scan, integrate } from "./importer";
import { call, bytes, read, cancel } from "./native";
import { imageAt, blocks, decode, release, resize, analyze } from "./formats";
import {
  bulk,
  refresh,
  matches,
  type Catalog,
  reflow,
  unitName,
  type Work,
} from "./model";
export async function validate() {
  const root = await call("test");
  if (!root) return false;
  const report: any[] = [];
  const log = async (v: any) => {
    report.push(v);
    await call("report", report);
  };
  const ensure = (ok: any, label: string) => {
    if (!ok) throw Error(label);
  };
  const acervo = root + "\\Acervo",
    run = (paths: string[], ws: Work[] = []) =>
      scan(
        paths,
        ws,
        () => {},
        () => false,
      );
  try {
    const current: Catalog = await call("load");
    if (current.works.length) {
      for (const w of current.works) {
        if (w.title === "Longo") continue;
        ensure(
          w.authors.includes("Lia") &&
            w.fav &&
            matches(w, { q: "Fantasia + Romance - Isekai" }),
          "Metadados",
        );
        for (const u of w.units) {
          ensure(
            u.page === 1 && u.notes[0].text === "Retomar",
            "Posição e nota",
          );
          const src = await imageAt(u.src, u.page, 700);
          await decode(src);
          URL.revokeObjectURL(src);
          release(u.src);
          await log([w.title, u.src.format, u.page, u.anchor]);
        }
      }
      ensure(
        current.meta.history.length === 1 &&
          current.works[0].cover?.startsWith("data:image/"),
        "Arte e histórico",
      );
      await log("reiniciado");
      return true;
    }
    const batch = await run([
      acervo,
      root + "\\falha.cbz",
      root + "\\ausente",
      root + "\\sem-paginas.zip",
      root + "\\invalido.rar",
    ]);
    ensure(
      batch.missing.join() === root + "\\ausente" &&
        batch.errors.length === 3 &&
        batch.items.length === 9 &&
        batch.errors.some((e) => e.includes("Não há páginas compatíveis")) &&
        batch.errors.some((e) => e.includes("invalido.rar")),
      "Falhas isoladas " + JSON.stringify(batch.errors),
    );
    await log(batch.errors);
    let works = integrate([], batch.items);
    ensure(
      works.length === 4 &&
        works
          .find((w) => w.title === "Aurora")
          ?.units.map((u) => u.src.format)
          .join() === "PDF,CBZ,CBR,EPUB",
      "Aurora",
    );
    const packs = works.find((w) => w.title === "Viagem")!;
    ensure(
      packs.units.map((u) => u.src.format).join() === "ZIP,RAR" &&
        packs.units.every(
          (u) =>
            u.src.pages.join() ===
            "Parte 1/1.jpg,Parte 1/2.png,Parte 1/10.webp",
        ),
      "ZIP e RAR com subpastas e ordem natural",
    );
    const direct = await run(packs.units.map((u) => u.src.path));
    ensure(
      direct.items.length === 2 && !direct.errors.length,
      "Importação direta de ZIP e RAR",
    );
    const horizon = works.find((w) => w.title === "Horizonte")!;
    ensure(
      horizon.units.length === 2 &&
        horizon.units[0].src.pages.join() === "1.jpg,2.png,10.webp",
      "Horizonte",
    );
    for (const w of works) {
      await log([w.title, w.units.map((u) => unitName(u))]);
      for (const u of w.units) {
        const s = u.src;
        const photo = (await bytes({ id: s.id })).byteLength;
        const url = await imageAt(s, 1);
        const img = await decode(url);
        if (!w.cover) w.cover = await resize(url, 360);
        URL.revokeObjectURL(url);
        u.page = 1;
        u.last = Date.now();
        u.notes = [
          { type: "Anotação", text: "Retomar", page: 1, offset: 0.25 },
        ];
        if (reflow(s)) {
          u.anchor = "21:3";
          ensure(
            (await blocks(s, 1))[21].text?.includes("Trecho 20"),
            "EPUB de texto",
          );
        }
        await log([s.format, s.pages, photo, img.width, img.height]);
        release(s);
      }
    }
    works = works.map((w) =>
      bulk(
        bulk({ ...w, fav: true }, "tags", ["Fantasia", "Romance"], "Adicionar"),
        "authors",
        ["Lia"],
        "Adicionar",
      ),
    );
    const meta = {
      history: [
        { time: Date.now(), id: works[0].id, unit: works[0].units[0].id },
      ],
    };
    await call("save", { works, meta });
    await call("check");
    const again = await run([acervo], works);
    ensure(again.duplicates === 9 && again.items.length === 0, "Duplicatas");
    await log("Nove fontes repetidas ignoradas");
    const src = horizon.units[0].src,
      original = (await read(src.path, src.pages[0])).byteLength;
    await call("save", { works: [{ ...horizon, deleted: true }] });
    ensure(
      (await read(src.path, src.pages[0])).byteLength === original,
      "Originais",
    );
    await log("Remoção lógica preserva os originais");
    const backup = await call("auto");
    const restore = await call("restoreTest", { path: backup });
    ensure(
      restore.meta.history.length === 1 &&
        restore.works[0].cover &&
        restore.works[0].units[0].notes.length === 1,
      "Cópia",
    );
    await call("replace", restore);
    await call("save", { works, meta });
    await call("check");
    await log("Backup, prévia, restauração e integridade");
    await call("reset");
    await cancel();
    try {
      await call("scan", { roots: [acervo] });
      throw Error("Não cancelou");
    } catch (e) {
      ensure(String(e).includes("cancelada"), "Cancelamento");
    }
    await call("reset");
    await call("mutate");
    const updated = await run([acervo], works),
      changes = integrate(works, updated.items);
    ensure(
      changes.length === 1 &&
        changes[0].units[0].src.pages.length === 4 &&
        changes[0].units[0].page === 1,
      "Atualização de pasta",
    );
    const aurora = works.find((w) => w.title === "Aurora")!,
      old = aurora.units[0];
    const moved = await analyze(root + "\\Movido.pdf", "", old.src.id);
    const relinked = refresh(old, moved!.src);
    ensure(
      relinked.id === old.id &&
        relinked.src.id === old.src.id &&
        relinked.page === 1,
      "Religar arquivo",
    );
    await call("save", {
      works: [
        ...changes,
        { ...aurora, units: [relinked, ...aurora.units.slice(1)] },
      ],
    });
    await log("Cancelamento, página nova e arquivo movido");
    const long = await run([root + "\\Longo.cbz"]);
    await call("save", { works: integrate([], long.items) });
    await log("ok");
  } catch (e) {
    await log("erro: " + String(e) + " " + (e as Error).stack);
  }
  return true;
}
