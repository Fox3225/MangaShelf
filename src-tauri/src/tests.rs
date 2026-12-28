use super::*;
fn sandbox() -> PathBuf {
    let p = std::env::temp_dir().join(format!(
        "ms-test-{}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos()
    ));
    fs::create_dir(&p).unwrap();
    p
}
#[test]
fn scan_separates_missing_paths_from_invalid_files() -> Result<()> {
    let root = sandbox();
    let absent = root.join("ausente.zip");
    let corrupt = root.join("invalido.rar");
    fs::write(&corrupt, b"invalid")?;
    let result = media::scan(vec![
        absent.to_string_lossy().into_owned(),
        corrupt.to_string_lossy().into_owned(),
    ])?;
    assert_eq!(result["missing"], json!([absent]));
    assert_eq!(result["paths"], json!([corrupt]));
    assert_eq!(result["errors"], json!([]));
    fs::remove_file(corrupt)?;
    fs::remove_dir(root)?;
    Ok(())
}
#[test]
fn native_archives_are_read_in_place() -> Result<()> {
    use std::io::Write;
    let root = sandbox();
    let zip = root.join("Volume.ZiP");
    let rar = root.join("Volume.RAR");
    let mut writer = zip::ZipWriter::new(fs::File::create(&zip)?);
    for name in [
        "parte/2.jpg",
        "parte/10.png",
        "../fora.jpg",
        "__MACOSX/x.jpg",
    ] {
        writer.start_file(name, zip::write::SimpleFileOptions::default())?;
        writer.write_all(name.as_bytes())?;
    }
    drop(writer.finish()?);
    fs::write(&rar, b"invalid")?;
    let z = zip.to_str().unwrap();
    let r = rar.to_str().unwrap();
    let scan = media::scan(vec![root.to_str().unwrap().to_owned()])?;
    assert_eq!(scan["paths"].as_array().unwrap().len(), 2);
    let info = media::inspect(z, "")?;
    assert_eq!(info["format"], "ZIP");
    assert_eq!(info["names"], json!(["parte/2.jpg", "parte/10.png"]));
    assert_eq!(media::read(z, "parte/2.jpg", 0, 0)?, b"parte/2.jpg");
    assert!(media::read(z, "../fora.jpg", 0, 0).is_err());
    assert!(media::inspect(r, "").is_err());
    assert!(media::read(r, "../fora.jpg", 0, 0).is_err());
    assert_eq!(fs::read_dir(&root)?.count(), 2);
    fs::remove_file(zip)?;
    fs::remove_file(rar)?;
    fs::remove_dir(root)?;
    Ok(())
}
#[test]
fn restrict_pages_and_removal() -> Result<()> {
    let p = sandbox();
    for name in ["pagina.JPG", "2.png", "outro.txt", ".ignorar.png"] {
        fs::write(p.join(name), b"teste")?
    }
    let path = p.to_str().unwrap();
    assert!(media::read(path, "../pagina.JPG", 0, 0).is_err());
    assert_eq!(
        media::removable(path, &["pagina.JPG".into()])?,
        vec![p.join("pagina.JPG")]
    );
    assert_eq!(
        media::inspect(path, "")?["names"].as_array().unwrap().len(),
        2
    );
    assert!(p.join("outro.txt").is_file());
    for name in ["pagina.JPG", "2.png", "outro.txt", ".ignorar.png"] {
        fs::remove_file(p.join(name))?
    }
    fs::remove_dir(p)?;
    Ok(())
}
#[test]
fn rollback_on_duplicate_source() -> Result<()> {
    let mut db = rusqlite::Connection::open_in_memory()?;
    db.execute_batch(include_str!("../migrations/001.sql"))?;
    let id = "11111111-1111-1111-1111-111111111111";
    let w = json!({"id":id,"title":"Aurora","units":[{"id":id,"kind":"Volume","src":{"id":id,"path":"A.cbz"}}]});
    db::save(&mut db, json!({"works":[w]}), false)?;
    let mut invalid = w.clone();
    invalid["title"] = json!("Errado");
    invalid["units"]
        .as_array_mut()
        .unwrap()
        .push(w["units"][0].clone());
    assert!(db::save(&mut db, json!({"works":[invalid]}), false).is_err());
    assert_eq!(db::load(&db)?["works"][0], w);
    db::integrity(&db)
}
#[test]
fn password_gate() -> Result<()> {
    let p = sandbox();
    api(&p, "pin", json!({"pin":"1234"}))?;
    assert!(verify(&p.join("bloqueio"), "9999").is_err());
    verify(&p.join("bloqueio"), "1234")?;
    api(&p, "pin", json!({"old":"1234","pin":""}))?;
    fs::remove_dir(p)?;
    Ok(())
}
