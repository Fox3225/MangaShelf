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
