use anyhow::{ensure, Result};
use std::{
    fs,
    path::{Path, PathBuf},
};
pub fn dir(root: &Path) -> PathBuf {
    let base = fs::read_to_string(root.join("cache-path"))
        .ok()
        .map(PathBuf::from)
        .filter(|p| p.is_dir())
        .unwrap_or_else(|| root.to_owned());
    base.join("MangaShelf-miniaturas")
}
pub fn file(root: &Path, key: &str) -> Result<PathBuf> {
    ensure!(
        key.len() == 36 && key.bytes().all(|c| c.is_ascii_hexdigit() || c == b'-'),
        "Chave inválida"
    );
    Ok(dir(root).join(format!("{key}.jpg")))
}
pub fn prune(root: &Path, limit: u64) -> Result<()> {
    let folder = dir(root);
    if !folder.is_dir() {
        return Ok(());
    }
    let mut files = vec![];
    let mut total = 0;
    for e in fs::read_dir(&folder)? {
        let entry = e?;
        let p = entry.path();
        if p.file_stem()
            .and_then(|s| s.to_str())
            .and_then(|id| file(root, id).ok())
            .as_ref()
            != Some(&p)
            || !entry.file_type()?.is_file()
        {
            continue;
        }
        let m = entry.metadata()?;
        total += m.len();
        files.push((m.modified()?, p, m.len()))
    }
    files.sort();
    for (_, p, size) in files {
        if total <= limit {
            break;
        }
        fs::remove_file(p)?;
        total -= size;
    }
    Ok(())
}
