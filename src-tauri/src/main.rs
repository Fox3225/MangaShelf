#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod cache;
mod db;
mod media;
mod updates;
use anyhow::{bail, ensure, Context, Result};
use argon2::{password_hash::SaltString, Argon2, PasswordHash, PasswordHasher, PasswordVerifier};
use base64::Engine;
use serde_json::{json, Value as V};
use std::{
    fs,
    path::{Path, PathBuf},
    sync::atomic::{AtomicBool, Ordering::SeqCst},
};
use tauri::{ipc::Response, Manager};
static LOCK: AtomicBool = AtomicBool::new(false);
fn profile(app: &tauri::AppHandle) -> PathBuf {
    #[cfg(feature = "validation")]
    if let Ok(root) = std::env::var("MANGA_TEST") {
        return PathBuf::from(root);
    }
    let bin = std::env::current_exe().unwrap();
    let home = bin.parent().unwrap();
    if home.join("portable.flag").exists() {
        home.join("Dados")
    } else {
        app.path().app_local_data_dir().unwrap().join("Perfil")
    }
}
fn get<'a>(v: &'a V, k: &str) -> &'a str {
    v[k].as_str().unwrap_or_default()
}
fn number(v: &V, k: &str) -> u64 {
    v[k].as_u64().unwrap_or(0)
}
fn verify(p: &Path, pin: &str) -> Result<()> {
    if p.exists() {
        let hash = fs::read_to_string(p)?;
        let parsed =
            PasswordHash::new(&hash).map_err(|_| anyhow::anyhow!("Verificador inválido"))?;
        ensure!(
            Argon2::default()
                .verify_password(pin.as_bytes(), &parsed)
                .is_ok(),
            "Senha incorreta"
        )
    }
    Ok(())
}
fn backup(root: &Path, db: &rusqlite::Connection) -> Result<V> {
    let folder = root.join("Backups");
    fs::create_dir_all(&folder)?;
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)?
        .as_millis();
    let dest = folder.join(format!("MangaShelf-{now}.sqlite"));
    db::backup(db, &dest)?;
    let mut copies: Vec<_> = fs::read_dir(folder)?
        .flatten()
        .map(|e| e.path())
        .filter(|p| {
            p.file_name()
                .unwrap()
                .to_string_lossy()
                .starts_with("MangaShelf-")
                && media::ext(p) == "sqlite"
        })
        .collect();
    copies.sort();
    for file in copies.iter().rev().skip(7) {
        if file
            .file_stem()
            .unwrap()
            .to_string_lossy()
            .trim_start_matches("MangaShelf-")
            .parse::<u128>()
            .is_ok()
        {
            fs::remove_file(file)?;
        }
    }
    Ok(json!(dest))
}
fn api(root: &Path, op: &str, v: V) -> Result<V> {
    let pin = root.join("bloqueio");
    let path = get(&v, "path");
    let file = Path::new(path);
    match op {
        "locked" => return Ok(json!(LOCK.load(SeqCst))),
        "unlock" => {
            verify(&pin, get(&v, "pin"))?;
            LOCK.store(false, SeqCst);
            return Ok(V::Null);
        }
        _ => ensure!(!LOCK.load(SeqCst), "Biblioteca bloqueada"),
    }
    let picker = rfd::FileDialog::new();
    match op {
        "pin" => {
            verify(&pin, get(&v, "old"))?;
            let code = get(&v, "pin");
            if code.is_empty() {
                if pin.exists() {
                    fs::remove_file(pin)?
                }
            } else {
                let salt = SaltString::generate(&mut rand_core::OsRng);
                let hash = Argon2::default()
                    .hash_password(code.as_bytes(), &salt)
                    .map_err(|_| anyhow::anyhow!("Erro ao salvar senha"))?;
                fs::write(pin, hash.to_string())?;
            }
        }
        "lock" => {
            ensure!(pin.exists(), "Defina uma senha em Configurações");
            LOCK.store(true, SeqCst);
        }
        "info" => return Ok(json!({"root":root,"cache":cache::dir(root),"pin":pin.exists()})),
        "files" => {
            return Ok(json!(picker
                .add_filter("Livros", media::BOOK_EXTENSIONS)
                .pick_files()
                .unwrap_or_default()))
        }
        "folder" => return Ok(json!(picker.pick_folder())),
        "photo" => {
            return Ok(json!(picker
                .add_filter("Imagem", &["png", "jpg", "jpeg", "webp"])
                .pick_file()))
        }
        "reset" => media::STOP.store(false, SeqCst),
        "scan" => return media::scan(serde_json::from_value(v["roots"].clone())?),
        "locate" => return media::locate(&v),
        "inspect" => return media::inspect(path, get(&v, "stamp")),
        "missing" => {
            let paths: Vec<String> = serde_json::from_value(v["paths"].clone())?;
            return Ok(json!(paths
                .into_iter()
                .filter(|p| matches!(Path::new(p).try_exists(), Ok(false)))
                .collect::<Vec<_>>()));
        }
        "sourcePath" => {
            ensure!(
                file.is_absolute() && !path.starts_with(['\\', '/']),
                "Informe um caminho local completo."
            );
            let resolved = std::path::absolute(file)?;
            ensure!(resolved.try_exists()?, "Caminho não encontrado.");
            if v["folder"] == true {
                ensure!(resolved.is_dir(), "Escolha uma pasta.");
            }
            return Ok(json!(resolved));
        }
        "load" => return db::load(&db::open(root)?),
        "save" => db::save(&mut db::open(root)?, v, false)?,
        "replace" => {
            db::validate_catalog(&v)?;
            let mut db = db::open(root)?;
            backup(root, &db)?;
            db::save(&mut db, v, true)?;
        }
        "check" => db::integrity(&db::open(root)?)?,
        "auto" => return backup(root, &db::open(root)?),
        "backup" | "export" => {
            let ext = if op == "backup" { "sqlite" } else { "json" };
            if let Some(p) = picker
                .add_filter("MangaShelf", &[ext])
                .set_file_name(format!("MangaShelf.{ext}"))
                .save_file()
            {
                ensure!(
                    media::ext(&p) == ext && p != root.join("biblioteca.sqlite"),
                    "Escolha um novo arquivo .{ext}"
                );
                let db = db::open(root)?;
                if op == "backup" {
                    db::backup(&db, &p)?
                } else {
                    fs::write(&p, serde_json::to_vec_pretty(&db::load(&db)?)?)?
                }
                return Ok(json!(p));
            }
        }
        "preview" => {
            if let Some(p) = picker
                .add_filter("MangaShelf", &["sqlite", "json"])
                .pick_file()
            {
                return db::preview(&p);
            }
        }
        "cacheDir" => {
            if let Some(p) = picker.pick_folder() {
                fs::write(root.join("cache-path"), p.to_string_lossy().as_bytes())?
            }
        }
        "clean" => cache::prune(root, number(&v, "mb") << 20)?,
        "thumbnail" => {
            let data = base64::engine::general_purpose::STANDARD.decode(get(&v, "data"))?;
            ensure!(
                data.starts_with(&[255, 216]) && data.len() <= 5 << 20,
                "Miniatura inválida"
            );
            fs::create_dir_all(cache::dir(root))?;
            fs::write(cache::file(root, get(&v, "id"))?, data)?;
        }
        "show" => {
            ensure!(file.exists() && file.is_absolute(), "Caminho ausente");
            let mut cmd = std::process::Command::new("explorer.exe");
            if !file.is_dir() {
                cmd.arg("/select,");
            }
            cmd.arg(file).spawn()?;
        }
        "link" => {
            ensure!(
                path.starts_with("https://") || path.starts_with("http://"),
                "Use um endereço http ou https"
            );
            std::process::Command::new("explorer.exe")
                .arg(path)
                .spawn()?;
        }
        "login" => {
            let key = winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER)
                .open_subkey_with_flags(
                    r"Software\Microsoft\Windows\CurrentVersion\Run",
                    winreg::enums::KEY_SET_VALUE,
                )?;
            if v["enable"] == true {
                key.set_value(
                    "MangaShelf",
                    &format!("\"{}\"", std::env::current_exe()?.display()),
                )?
            } else if let Err(e) = key.delete_value("MangaShelf") {
                if e.kind() != std::io::ErrorKind::NotFound {
                    return Err(e.into());
                }
            }
        }
        "trash" => {
            let mut files = vec![];
            for src in v["sources"].as_array().context("Fontes ausentes")? {
                files.extend(media::removable(
                    get(src, "path"),
                    &serde_json::from_value::<Vec<String>>(src["names"].clone())?,
                )?)
            }
            ensure!(!files.is_empty(), "Nenhum arquivo disponível");
            let confirmed=rfd::MessageDialog::new().set_title("Excluir do computador").set_description(format!("Enviar {} arquivo(s) para a Lixeira do Windows? Confira a lista completa na janela do MangaShelf.\n{}",files.len(),files.iter().take(6).map(|p|p.display().to_string()).collect::<Vec<_>>().join("\n"))).set_buttons(rfd::MessageButtons::YesNo).set_level(rfd::MessageLevel::Warning).show();
            if confirmed == rfd::MessageDialogResult::Yes {
                trash::delete_all(files)?;
                return Ok(json!(true));
            }
        }
        #[cfg(feature = "validation")]
        "test" => {
            return Ok(json!(std::env::var("MANGA_TEST")
                .ok()
                .filter(|_| std::env::var_os("MANGA_MANUAL").is_none())))
        }
        #[cfg(feature = "validation")]
        "report" => fs::write(root.join("report.json"), serde_json::to_vec_pretty(&v)?)?,
        #[cfg(feature = "validation")]
        "restoreTest" => return db::preview(file),
        #[cfg(feature = "validation")]
        "mutate" => {
            ensure!(
                std::env::var_os("MANGA_TEST").is_some(),
                "Perfil de teste ausente"
            );
            let dir = root.join(r"Acervo\Horizonte\Capítulo 01");
            fs::copy(dir.join("1.jpg"), dir.join("11.jpg"))?;
            fs::rename(
                root.join(r"Acervo\Aurora - Vol. 01.pdf"),
                root.join("Movido.pdf"),
            )?;
        }
        _ => bail!("Operação desconhecida"),
    };
    Ok(V::Null)
}
#[tauri::command]
fn cancel() {
    media::STOP.store(true, SeqCst)
}
#[tauri::command]
async fn call(app: tauri::AppHandle, op: String, v: V) -> Result<V, String> {
    let root = profile(&app);
    tauri::async_runtime::spawn_blocking(move || api(&root, &op, v).map_err(|e| format!("{e:#}")))
        .await
        .map_err(|e| e.to_string())?
}
#[tauri::command]
async fn bytes(app: tauri::AppHandle, v: V) -> Result<Response, String> {
    if LOCK.load(SeqCst) {
        return Err("Bloqueado".into());
    }
    let root = profile(&app);
    tauri::async_runtime::spawn_blocking(move || {
        let res = if let Some(id) = v["id"].as_str() {
            cache::file(&root, id).and_then(|p| Ok(fs::read(p)?))
        } else {
            media::read(
                get(&v, "path"),
                get(&v, "name"),
                number(&v, "start"),
                number(&v, "length"),
            )
        };
        res.map(Response::new).map_err(|e| format!("{e:#}"))
    })
    .await
    .map_err(|e| e.to_string())?
}
fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            let root = profile(app.handle());
            fs::create_dir_all(&root)?;
            #[cfg(feature = "validation")]
            if let (Some(folder), Some(_)) = (
                std::env::var_os("MANGA_VERIFY_RELEASE"),
                std::env::var_os("MANGA_TEST"),
            ) {
                let result = updates::validate(app.handle(), Path::new(&folder));
                fs::write(
                    root.join("signature.txt"),
                    match result {
                        Ok(()) => "ok".into(),
                        Err(e) => format!("{e:#}"),
                    },
                )?;
                app.handle().exit(0);
                return Ok(());
            }
            db::open(&root)?;
            LOCK.store(root.join("bloqueio").exists(), SeqCst);
            tauri::tray::TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("MangaShelf")
                .on_tray_icon_event(|tray, event| {
                    if let tauri::tray::TrayIconEvent::Click { .. } = event {
                        if let Some(win) = tray.app_handle().get_webview_window("main") {
                            let _ = win.show();
                            let _ = win.unminimize();
                            let _ = win.set_focus();
                        }
                    }
                })
                .build(app)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            call,
            bytes,
            cancel,
            updates::update
        ])
        .run(tauri::generate_context!())
        .expect("Erro ao iniciar MangaShelf")
}

#[cfg(test)]
mod tests;
