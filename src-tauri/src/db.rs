use anyhow::{ensure, Context, Result};
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value as V};
use std::path::Path;
pub fn open(root: &Path) -> Result<Connection> {
    let db = Connection::open(root.join("biblioteca.sqlite"))?;
    db.busy_timeout(std::time::Duration::from_secs(10))?;
    db.execute_batch("PRAGMA foreign_keys=ON;PRAGMA trusted_schema=OFF;")?;
    if db.pragma_query_value(None, "user_version", |r| r.get::<_, i32>(0))? == 0 {
        db.execute_batch(include_str!("../migrations/001.sql"))?
    }
    Ok(db)
}
pub fn integrity(db: &Connection) -> Result<()> {
    let check: String = db.query_row("PRAGMA integrity_check", [], |r| r.get(0))?;
    ensure!(check == "ok", "{check}");
    ensure!(
        !db.prepare("PRAGMA foreign_key_check")?.exists([])?,
        "Vínculos inválidos"
    );
    Ok(())
}
pub fn load(db: &Connection) -> Result<V> {
    let mut works = Vec::<V>::new();
    let mut items=db.prepare("SELECT units.data,sources.data FROM units JOIN sources ON sources.unit=units.id WHERE units.work=? ORDER BY ordinal")?;
    let mut query = db.prepare("SELECT id,data FROM works ORDER BY rowid")?;
    let mut rows = query.query([])?;
    while let Some(row) = rows.next()? {
        let mut w: V = serde_json::from_str(&row.get::<_, String>(1)?)?;
        let mut units = vec![];
        let mut parts = items.query([row.get::<_, String>(0)?])?;
        while let Some(part) = parts.next()? {
            let mut u: V = serde_json::from_str(&part.get::<_, String>(0)?)?;
            u["src"] = serde_json::from_str(&part.get::<_, String>(1)?)?;
            units.push(u);
        }
        w["units"] = json!(units);
        works.push(w);
    }
    let m: Option<String> = db
        .query_row("SELECT data FROM meta WHERE id=1", [], |r| r.get(0))
        .optional()?;
    Ok(
        json!({"version":1,"works":works,"meta":serde_json::from_str::<V>(m.as_deref().unwrap_or("{}"))?}),
    )
}
fn key(v: &V) -> Result<&str> {
    let id = v["id"].as_str().context("Identificador ausente")?;
    ensure!(
        id.len() == 36 && id.bytes().all(|c| c.is_ascii_hexdigit() || c == b'-'),
        "Identificador inválido"
    );
    Ok(id)
}
pub fn save(db: &mut Connection, mut v: V, replace: bool) -> Result<()> {
    let t = db.transaction()?;
    let works = v["works"].as_array_mut().context("Acervo inválido")?;
    if replace {
        t.execute("DELETE FROM works", [])?;
    } else {
        for w in works.iter() {
            t.execute("DELETE FROM units WHERE work=?", [key(w)?])?;
        }
    }
    for w in works {
        let units = w["units"].take();
        let id = key(w)?;
        let title = w["title"].as_str().context("Título ausente")?;
        t.execute("INSERT INTO works VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,data=excluded.data",params![id,title,w.to_string()])?;
        for (n, mut u) in units
            .as_array()
            .context("Volumes ausentes")?
            .iter()
            .cloned()
            .enumerate()
        {
            let src = u["src"].take();
            let uid = key(&u)?;
            t.execute(
                "INSERT INTO units VALUES(?,?,?,?,?)",
                params![uid, id, u["kind"].as_str(), n, u.to_string()],
            )?;
            t.execute(
                "INSERT INTO sources VALUES(?,?,?,?,?)",
                params![
                    key(&src)?,
                    uid,
                    src["path"].as_str(),
                    src["hash"].as_str(),
                    src.to_string()
                ],
            )?;
        }
    }
    if v["meta"].is_object() {
        t.execute(
            "INSERT OR REPLACE INTO meta VALUES(1,?)",
            [v["meta"].to_string()],
        )?;
    }
    t.commit()?;
    Ok(())
}
pub fn backup(db: &Connection, p: &Path) -> Result<()> {
    db.backup(rusqlite::MAIN_DB, p, None)?;
    Ok(())
}
pub fn preview(path: &Path) -> Result<V> {
    let data = if super::media::ext(path) == "json" {
        serde_json::from_reader(std::fs::File::open(path)?)?
    } else {
        let db = Connection::open_with_flags(path, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY)?;
        db.execute_batch("PRAGMA trusted_schema=OFF")?;
        integrity(&db)?;
        load(&db)?
    };
    ensure!(
        data["version"] == 1 && data["works"].is_array() && data["meta"].is_object(),
        "Backup desconhecido"
    );
    validate_catalog(&data)?;
    Ok(data)
}
pub fn validate_catalog(data: &V) -> Result<()> {
    ensure!(
        data["version"] == 1 && data["meta"].is_object(),
        "Versão de backup incompatível"
    );
    let meta = &data["meta"];
    for k in ["history", "profiles", "saved"] {
        ensure!(
            meta[k].is_null() || meta[k].is_array(),
            "Lista inválida em {k}"
        );
    }
    if let Some(settings) = meta["settings"].as_object() {
        for k in ["watch", "sections", "groups", "hide", "hidden"] {
            ensure!(
                settings.get(k).is_none_or(V::is_array),
                "Configuração inválida em {k}"
            );
        }
        if let Some(watches) = settings.get("watch").and_then(V::as_array) {
            for w in watches {
                ensure!(local(w.as_str().unwrap_or("")), "Pasta inválida no backup");
            }
        }
    }
    for w in data["works"].as_array().context("Obras ausentes")? {
        key(w)?;
        ensure!(w["title"].is_string(), "Título inválido");
        for field in ["tags", "genres", "authors", "artists", "collections"] {
            ensure!(
                w[field]
                    .as_array()
                    .is_some_and(|a| a.iter().all(V::is_string)),
                "Lista inválida em {field}"
            );
        }
        let units = w["units"].as_array().context("Unidades ausentes")?;
        ensure!(!units.is_empty() || w["deleted"] == true, "Obra sem fonte");
        for u in units {
            key(u)?;
            let src = &u["src"];
            key(src)?;
            ensure!(
                local(src["path"].as_str().unwrap_or("")),
                "Caminho local inválido"
            );
            ensure!(
                matches!(
                    src["format"].as_str(),
                    Some("PDF" | "Pasta" | "CBZ" | "CBR" | "ZIP" | "RAR" | "EPUB")
                ),
                "Formato inválido"
            );
            let pages = src["pages"].as_array().context("Páginas ausentes")?;
            ensure!(
                !pages.is_empty()
                    && pages.iter().all(V::is_string)
                    && src["names"].is_array()
                    && u["notes"].is_array(),
                "Índice inválido"
            );
            ensure!(
                u["page"].as_u64().is_some_and(|v| v < pages.len() as u64),
                "Posição inválida"
            );
        }
    }
    Ok(())
}
fn local(path: &str) -> bool {
    Path::new(path).is_absolute() && !path.starts_with(['\\', '/']) && !path.contains('\0')
}
