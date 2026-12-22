//! Coque de l'app : fenêtre, stockage et export de fichiers. Tout le reste est dans `ui` et `core`.

use std::io::Write;
use std::path::PathBuf;
use tauri::{AppHandle, Manager, Runtime};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_fs::{FsExt, OpenOptions};
use trame_core::files;

/// Téléphone : dossier privé. Ordinateur : `Documents/Trame`, que lit aussi le connecteur Claude.
fn dir<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, String> {
    let path = app.path();
    let dir = if cfg!(mobile) { path.app_data_dir().map(|d| d.join("data")) } else { path.document_dir().map(|d| d.join("Trame")) };
    dir.map_err(|e| e.to_string())
}

// Commandes synchrones : elles s'exécutent dans l'ordre d'appel, donc une
// sauvegarde ancienne ne peut pas écraser une plus récente.

#[tauri::command]
fn store_get(app: AppHandle, key: String) -> Result<Option<String>, String> {
    files::get(&dir(&app)?, &key)
}

#[tauri::command]
fn store_put(app: AppHandle, key: String, value: String) -> Result<(), String> {
    files::put(&dir(&app)?, &key, &value)
}

#[tauri::command]
fn store_del(app: AppHandle, key: String) -> Result<(), String> {
    files::del(&dir(&app)?, &key)
}

#[tauri::command]
fn store_keys(app: AppHandle) -> Result<Vec<String>, String> {
    files::keys(&dir(&app)?)
}

/// Demande où enregistrer (téléchargements, Drive…) et écrit le fichier. `false` si annulé.
#[tauri::command]
async fn export_file(app: AppHandle, name: String, content: String) -> Result<bool, String> {
    let Some(to) = app.dialog().file().set_file_name(&name).blocking_save_file() else {
        return Ok(false);
    };
    let mut opts = OpenOptions::new();
    opts.write(true).create(true).truncate(true);
    let mut f = app.fs().open(to, opts).map_err(|e| e.to_string())?;
    f.write_all(content.as_bytes()).and_then(|_| f.flush()).map_err(|e| e.to_string())?;
    Ok(true)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![store_get, store_put, store_del, store_keys, export_file])
        .run(tauri::generate_context!())
        .expect("démarrage de Trame");
}
