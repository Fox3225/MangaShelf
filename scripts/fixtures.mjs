import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import { PDFDocument, rgb } from "pdf-lib";
import sharp from "sharp";
import { zipSync, strToU8 as str } from "fflate";
const root = resolve(process.argv[2] || "build/perfil"),
  base = join(root, "Acervo");
const folder = (p) => mkdirSync(p, { recursive: true });
folder(base);
const save = (p, data) => writeFileSync(join(base, p), data);
const image = (width, height, background, format) =>
  sharp({ create: { width, height, channels: 3, background } })
    .toFormat(format)
    .toBuffer();
const a = await image(600, 900, "#8844aa", "jpeg"),
  b = await image(700, 950, "#f1926d", "png"),
  c = await image(680, 2800, "#114d92", "webp");
for (const dir of ["Horizonte/Capítulo 01", "Horizonte/Capítulo 02"])
  folder(join(base, dir));
save("Horizonte/Capítulo 01/1.jpg", a);
save("Horizonte/Capítulo 01/2.png", b);
save("Horizonte/Capítulo 01/10.webp", c);
save("Horizonte/Capítulo 02/001.jpeg", a);
save("Horizonte/Capítulo 02/002.JPG", a);
const pdf = await PDFDocument.create();
pdf.setTitle("Aurora I");
pdf.setAuthor("Lia");
for (let i = 0; i < 4; i++) {
  const page = pdf.addPage([480, 720]);
  page.drawText("Aurora " + (i + 1), {
    x: 40,
    y: 480,
    size: 50,
    color: rgb(0.5, 0.25, 0.8),
  });
}
save("Aurora - Vol. 01.pdf", await pdf.save());
const comic = {
  "1.jpg": a,
  "10.webp": c,
  "2.png": b,
  "ComicInfo.xml": str(
    "<ComicInfo><Series>Aurora</Series><Writer>Lia</Writer><Genre>Aventura</Genre><Tags>Fantasia, Romance</Tags></ComicInfo>",
  ),
};
save("Aurora - Vol. 02.cbz", zipSync(comic));
const src = join(root, "RAR");
folder(src);
for (const [k, v] of Object.entries(comic)) writeFileSync(join(src, k), v);
execFileSync(
  "C:/Program Files/WinRAR/Rar.exe",
  [
    "a",
    "-ma5",
    "-ep",
    "-m3",
    "-idq",
    join(src, "file.rar"),
    "1.jpg",
    "10.webp",
    "2.png",
    "ComicInfo.xml",
  ],
  { cwd: src, windowsHide: true },
);
save("Aurora - Vol. 03.cbr", readFileSync(join(src, "file.rar")));
const packs = join(base, "Pacotes");
folder(packs);
folder(join(src, "Parte 1"));
const nested = {
  "Parte 1/10.webp": c,
  "Parte 1/2.png": b,
  "Parte 1/1.jpg": a,
  "leia-me.txt": str("Teste"),
};
save("Pacotes/Viagem - Vol. 01.ZIP", zipSync(nested));
for (const [name, data] of Object.entries(nested))
  writeFileSync(join(src, name), data);
execFileSync(
  "C:/Program Files/WinRAR/Rar.exe",
  [
    "a",
    "-ma5",
    "-s-",
    "-m3",
    "-idq",
    join(packs, "Viagem - Vol. 02.rar"),
    ...Object.keys(nested),
  ],
  { cwd: src, windowsHide: true },
);
writeFileSync(
  join(root, "sem-paginas.zip"),
  zipSync({ "texto.txt": str("Teste") }),
);
writeFileSync(join(root, "invalido.rar"), "invalido");
for (const fixed of [true, false]) {
  const title = fixed ? "Aurora" : "Maré";
  const content = {
    mimetype: str("application/epub+zip"),
    "META-INF/container.xml": str(
      '<container><rootfiles><rootfile full-path="Livro/pacote.opf"/></rootfiles></container>',
    ),
    "Livro/capa.jpg": a,
    "Livro/outra.png": b,
    "Livro/pacote.opf": str(
      '<package xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata><dc:title>' +
        title +
        '</dc:title><dc:creator>Lia</dc:creator><meta property="rendition:layout">' +
        (fixed ? "pre-paginated" : "reflowable") +
        '</meta></metadata><manifest><item id="cover" properties="cover-image" href="capa.jpg"/><item id="nav" properties="nav" href="nav.xhtml"/><item id="p1" href="1.xhtml"/><item id="p2" href="2.xhtml"/></manifest><spine><itemref idref="p1"/><itemref idref="p2"/></spine></package>',
    ),
    "Livro/nav.xhtml": str(
      '<html><body><nav><a href="1.xhtml">Primeira parte</a><a href="2.xhtml">Segunda parte</a></nav></body></html>',
    ),
  };
  for (let i = 1; i < 3; i++)
    content["Livro/" + i + ".xhtml"] = str(
      '<html xmlns="http://www.w3.org/1999/xhtml"><head><meta name="viewport" content="width=700,height=950"/></head><body>' +
        (fixed
          ? '<img src="' + (i === 1 ? "capa.jpg" : "outra.png") + '"/>'
          : "<h1>Maré</h1>" +
            Array.from(
              { length: 100 },
              (_, j) =>
                "<p>Trecho " +
                j +
                ". As ondas voltavam, uma a uma. " +
                "Luz e espuma sobre o mar. ".repeat(8) +
                "</p>",
            ).join("")) +
        '<script>throw Error("script")</script><img src="https://example.invalid/never.jpg"/></body></html>',
    );
  save(fixed ? "Aurora - Vol. 04.epub" : "Maré.epub", zipSync(content));
}
writeFileSync(join(root, "falha.cbz"), "invalido");
writeFileSync(
  join(root, "Longo.cbz"),
  zipSync(
    Object.fromEntries(Array.from({ length: 180 }, (_, i) => [i + ".webp", c])),
  ),
);
