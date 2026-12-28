use anyhow::{bail, ensure, Context, Result};
use serde_json::{json, Value as V};
use std::{
    fs::{self, File},
    io::{Read, Seek, SeekFrom},
    os::windows::fs::MetadataExt,
    path::{Path, PathBuf},
    sync::atomic::{AtomicBool, Ordering},
};
use walkdir::WalkDir;
const LIMIT: u64 = 96 << 20;
const TOTAL: u64 = 8 << 30;
pub const BOOK_EXTENSIONS: &[&str] = &["pdf", "cbz", "cbr", "zip", "rar", "epub"];
pub static STOP: AtomicBool = AtomicBool::new(false);
pub fn check() -> Result<()> {
    ensure!(!STOP.load(Ordering::Relaxed), "Importação cancelada");
    Ok(())
}
pub fn ext(p: &Path) -> String {
    p.extension()
        .unwrap_or_default()
        .to_string_lossy()
        .to_ascii_lowercase()
}
pub fn photo(p: &Path) -> bool {
    matches!(ext(p).as_str(), "jpg" | "jpeg" | "webp" | "png")
}
fn book(p: &Path) -> bool {
    BOOK_EXTENSIONS.contains(&ext(p).as_str())
}
fn visible(p: &Path) -> bool {
    let name = p.file_name().unwrap_or_default().to_string_lossy();
    !name.starts_with('.')
        && name != "__MACOSX"
        && name != "MangaShelf-miniaturas"
        && p.symlink_metadata()
            .is_ok_and(|m| m.file_attributes() & (2 | 4 | 1024) == 0)
}
pub fn plain(p: &Path) -> bool {
    p.is_file() && visible(p) && (photo(p) || book(p))
}
fn images(p: &Path) -> Result<Vec<PathBuf>> {
    let mut v = vec![];
    for e in fs::read_dir(p)? {
        let q = e?.path();
        if photo(&q) && plain(&q) {
            v.push(q)
        }
    }
    v.sort();
    Ok(v)
}
pub fn scan(roots: Vec<String>) -> Result<V> {
    let mut paths = std::collections::BTreeSet::new();
    let mut missing = vec![];
    let mut errors = vec![];
    let mut ignored = 0;
    for root in roots {
        let p = Path::new(&root);
        match p.try_exists() {
            Ok(true) => {}
            Ok(false) => {
                missing.push(root);
                continue;
            }
            Err(e) => {
                errors.push(format!("{root} — {e}"));
                continue;
            }
        }
        for item in WalkDir::new(p)
            .follow_root_links(false)
            .into_iter()
            .filter_entry(|e| visible(e.path()))
        {
            check()?;
            match item {
                Err(e) => errors.push(e.to_string()),
                Ok(e) if e.file_type().is_file() => {
                    let f = e.path();
                    if book(f) {
                        paths.insert(f.to_owned());
                    } else if photo(f) {
                        paths.insert(f.parent().unwrap().to_owned());
                    } else {
                        ignored += 1
                    }
                }
                _ => (),
            }
        }
    }
    Ok(json!({"paths":paths,"errors":errors,"missing":missing,"ignored":ignored}))
}
// A busca automática examina só os vizinhos imediatos de cada origem.
// A recursão fica restrita às pastas escolhidas ou monitoradas.
pub fn locate(v: &V) -> Result<V> {
    use std::collections::{BTreeSet, HashSet};
    let roots = serde_json::from_value(v["roots"].clone())?;
    let result = scan(roots)?;
    let mut paths: BTreeSet<PathBuf> = serde_json::from_value(result["paths"].clone())?;
    let parents: BTreeSet<PathBuf> = serde_json::from_value(v["parents"].clone())?;
    let excluded: HashSet<String> = serde_json::from_value(v["excluded"].clone())?;
    let sizes: HashSet<u64> = serde_json::from_value(v["sizes"].clone())?;
    for dir in parents {
        if dir.parent().is_none() {
            continue;
        }
        if let Ok(list) = fs::read_dir(&dir) {
            for child in list.flatten() {
                check()?;
                let p = child.path();
                if visible(&p) && ((v["folders"] == true && p.is_dir()) || book(&p)) {
                    paths.insert(p);
                }
            }
        }
    }
    let mut found = Vec::new();
    for p in paths {
        check()?;
        let Some(path) = p.to_str() else { continue };
        if excluded.contains(&path.to_lowercase()) {
            continue;
        }
        if p.is_dir() {
            if v["folders"] != true {
                continue;
            }
        } else if !p.metadata().is_ok_and(|m| sizes.contains(&m.len())) {
            continue;
        }
        if let Ok(s) = inspect(path, "") {
            if sizes.contains(&s["size"].as_u64().unwrap_or_default()) {
                found.push(json!({"path":path, "hash":s["hash"], "format":s["format"],
                    "size":s["size"], "names":if p.is_dir() {s["names"].clone()} else {json!([])}}));
            }
        }
    }
    check()?;
    Ok(json!({"found":found, "errors":result["errors"], "missing":result["missing"]}))
}
fn safe(name: &str) -> bool {
    !name.contains([':', '\0'])
        && name
            .split(['\\', '/'])
            .all(|part| !part.starts_with('.') && !part.is_empty() && part != "__MACOSX")
}
fn rar(p: &Path) -> Result<rar_reader::Archive<File>> {
    let mut l = rar_reader::Limits::default();
    l.max_entry_size = LIMIT;
    l.max_entries = 30000;
    l.max_memory = 128 << 20;
    l.max_total_size = TOTAL;
    Ok(
        rar_reader::Archive::with_limits(File::open(p)?, l).map_err(|e| {
            anyhow::anyhow!("Arquivo RAR/CBR danificado, protegido por senha ou incompatível ({e})")
        })?,
    )
}
fn stamp(p: &Path) -> Result<(u64, u64)> {
    let m = p.metadata()?;
    Ok((m.len(), m.last_write_time()))
}
pub fn inspect(path: &str, old: &str) -> Result<V> {
    let p = Path::new(path);
    ensure!(p.exists(), "Fonte ausente. Localize o arquivo novamente.");
    let mut names = vec![];
    let mut hash = blake3::Hasher::new();
    let mut sig = blake3::Hasher::new();
    let mut size = 0;
    let format;
    if p.is_dir() {
        format = "Pasta".to_string();
        for file in images(p)? {
            check()?;
            let (s, t) = stamp(&file)?;
            size += s;
            let name = file.file_name().unwrap().to_string_lossy().into_owned();
            sig.update(format!("{name}/{s}/{t}").as_bytes());
            names.push(name)
        }
        ensure!(!names.is_empty(), "Pasta sem páginas compatíveis");
        hash.update(path.to_lowercase().as_bytes());
    } else {
        ensure!(plain(p) && book(p), "Formato não suportado");
        format = ext(p).to_uppercase();
        let (s, t) = stamp(p)?;
        size = s;
        sig.update(format!("{s}/{t}").as_bytes());
        if old == sig.finalize().to_hex().as_str() {
            return Ok(V::Null);
        }
        let mut f = File::open(p)?;
        let mut buf = vec![0; 1024 * 1024];
        loop {
            check()?;
            let n = f.read(&mut buf)?;
            if n == 0 {
                break;
            }
            hash.update(&buf[..n]);
        }
        let mut total = 0;
        let mut add = |name: String, len: u64| -> Result<()> {
            ensure!(
                len <= LIMIT && len <= TOTAL - total,
                "Limite de descompactação excedido"
            );
            total += len;
            if safe(&name) {
                names.push(name.replace('\\', "/"))
            }
            Ok(())
        };
        match format.as_str() {
            "CBR" | "RAR" => {
                let ar = rar(p)?;
                for e in ar.entries() {
                    ensure!(!e.encrypted, "{format} protegido por senha");
                    if e.is_file() && e.sanitized_path().is_ok() {
                        add(e.name.clone(), e.size)?;
                    }
                }
            }
            "CBZ" | "ZIP" | "EPUB" => {
                let mut z = zip::ZipArchive::new(File::open(p)?).context("Pacote ZIP inválido")?;
                ensure!(z.len() <= 30000, "Pacote com mais de 30 mil entradas");
                for i in 0..z.len() {
                    let e = z.by_index_raw(i)?;
                    if e.is_file() {
                        ensure!(!e.encrypted(), "Pacote protegido por senha");
                        add(e.name().to_string(), e.size())?;
                    }
                }
            }
            _ => (),
        }
    }
    let stamp = sig.finalize().to_hex().to_string();
    if stamp == old {
        return Ok(V::Null);
    }
    Ok(
        json!({"path":path,"names":names,"format":format,"size":size,"hash":hash.finalize().to_hex().to_string(),"stamp":stamp}),
    )
}
pub fn read(path: &str, name: &str, start: u64, length: u64) -> Result<Vec<u8>> {
    let p = Path::new(path);
    let mut out = vec![];
    if p.is_dir() {
        ensure!(
            photo(Path::new(name)) && safe(name) && !name.contains(['\\', '/']),
            "Página inválida"
        );
        return read(p.join(name).to_str().context("Caminho inválido")?, "", 0, 0);
    }
    ensure!(plain(p), "Arquivo ausente, oculto ou inválido");
    match ext(p).as_str() {
        "pdf" => {
            ensure!(length > 0 && length <= 8 << 20, "Intervalo inválido");
            let mut f = File::open(p)?;
            f.seek(SeekFrom::Start(start))?;
            f.take(length).read_to_end(&mut out)?;
        }
        "cbz" | "zip" | "epub" => {
            ensure!(safe(name), "Entrada inválida");
            let mut ar = zip::ZipArchive::new(File::open(p)?)?;
            let key = if ar.index_for_name(name).is_some() {
                name.to_owned()
            } else {
                name.replace('/', "\\")
            };
            let file = ar.by_name(&key)?;
            ensure!(file.size() <= LIMIT, "Entrada grande demais");
            file.take(LIMIT + 1).read_to_end(&mut out)?;
        }
        "cbr" | "rar" => {
            ensure!(safe(name), "Entrada inválida");
            let mut ar = rar(p)?;
            let i = ar
                .entries()
                .iter()
                .position(|e| e.name.replace('\\', "/") == name && e.sanitized_path().is_ok())
                .context("Página ausente")?;
            ensure!(ar.entries()[i].size <= LIMIT, "Entrada grande demais");
            ar.extract(i, &mut out)
                .context("Arquivo RAR/CBR danificado ou compressão incompatível")?;
        }
        _ => {
            ensure!(photo(p), "Tipo de arquivo inválido");
            File::open(p)?.take(LIMIT + 1).read_to_end(&mut out)?;
        }
    }
    ensure!(out.len() as u64 <= LIMIT, "Limite de 96 MiB por entrada");
    Ok(out)
}
pub fn removable(path: &str, names: &[String]) -> Result<Vec<PathBuf>> {
    let p = Path::new(path);
    if p.is_dir() {
        ensure!(visible(p), "Pasta inválida");
        Ok(images(p)?
            .into_iter()
            .filter(|q| names.iter().any(|n| Some(n.as_ref()) == q.file_name()))
            .collect())
    } else if book(p) && plain(p) {
        Ok(vec![p.to_owned()])
    } else {
        bail!("Fonte indisponível")
    }
}
