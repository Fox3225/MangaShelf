use super::*;
use std::time::Duration;
use tauri_plugin_updater::UpdaterExt;

#[cfg(feature = "validation")]
pub fn validate(app: &tauri::AppHandle, folder: &Path) -> Result<()> {
    let mut manifest: V = serde_json::from_slice(&fs::read(folder.join("latest.json"))?)?;
    let mut bytes = fs::read(folder.join("MangaShelf.exe"))?;
    let version = app.package_info().version.to_string();
    ensure!(manifest["version"] == version, "Versão inesperada");
    let updater = app.updater_builder().target("windows-x86_64").build()?;
    ensure!(
        updater.restore_update(manifest.clone())?.is_none(),
        "Versão repetida"
    );
    // Só o ensaio offline verifica o pacote da própria versão. Não instala nada.
    let verifier = app
        .updater_builder()
        .target("windows-x86_64")
        .version_comparator(|_, _| true)
        .build()?;
    let update = verifier
        .restore_update(manifest.clone())?
        .context("Manifesto ausente")?;
    ensure!(
        update.download_url.as_str()
            == format!(
                "https://github.com/Fox3225/MangaShelf/releases/download/v{version}/MangaShelf.exe"
            ),
        "URL incorreta"
    );
    update.verify(&bytes)?;
    bytes[0] ^= 1;
    ensure!(
        update.verify(&bytes).is_err(),
        "O arquivo alterado foi aceito"
    );
    bytes[0] ^= 1;
    manifest["version"] = json!("99.0.0");
    let mismatch = verifier
        .restore_update(manifest)?
        .context("Versão de teste ausente")?;
    ensure!(mismatch.verify(&bytes).is_err(), "Versão incorreta aceita");
    Ok(())
}

#[tauri::command]
pub async fn update(app: tauri::AppHandle, install: Option<String>) -> Result<V, String> {
    check(app, install).await.map_err(|e| format!("{e:#}"))
}

async fn check(app: tauri::AppHandle, install: Option<String>) -> Result<V> {
    ensure!(!LOCK.load(SeqCst), "Biblioteca bloqueada");
    let client = app
        .updater_builder()
        .target("windows-x86_64")
        .timeout(Duration::from_secs(15))
        .build()?;
    let mut update = match client.check().await {
        Ok(Some(u)) => u,
        Ok(None) => return Ok(json!({})),
        Err(tauri_plugin_updater::Error::ReleaseNotFound) => {
            return Ok(json!({"unavailable":true}));
        }
        Err(e) => return Err(e.into()),
    };
    let expected = format!(
        "https://github.com/Fox3225/MangaShelf/releases/download/v{}/MangaShelf.exe",
        update.version
    );
    ensure!(
        update.download_url.as_str() == expected,
        "Origem da atualização inválida"
    );
    let Some(version) = install else {
        return Ok(json!({"version":update.version}));
    };
    ensure!(
        version == update.version,
        "A versão mudou. Verifique novamente."
    );
    update.timeout = Some(Duration::from_secs(240));
    // O plugin verifica a assinatura e a versão antes de devolver os bytes.
    let bytes = update
        .download(|_, _| {}, || {})
        .await
        .context("Não foi possível baixar e validar a atualização")?;
    let root = profile(&app);
    tauri::async_runtime::spawn_blocking(move || -> Result<()> {
        ensure!(!LOCK.load(SeqCst), "Biblioteca bloqueada");
        let temp = tempfile::tempdir()?;
        let file = temp.path().join("MangaShelf.exe");
        fs::write(&file, bytes)?;
        backup(&root, &db::open(&root)?)?;
        self_replace::self_replace(file)
            .context("Verifique a permissão de escrita na pasta do aplicativo")?;
        Ok(())
    })
    .await??;
    app.restart()
}
