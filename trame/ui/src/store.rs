//! Stockage clé → texte. Fichiers via Tauri dans l'app, IndexedDB dans un navigateur.

use js_sys::{Array, Object, Reflect};
use rexie::{ObjectStore, Rexie, TransactionMode};
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(catch, js_namespace = ["window", "__TAURI__", "core"], js_name = invoke)]
    async fn tauri_invoke(cmd: &str, args: JsValue) -> Result<JsValue, JsValue>;
}

pub fn in_app() -> bool {
    Reflect::has(&leptos::prelude::window(), &"__TAURI__".into()).unwrap_or(false)
}

fn err(e: impl std::fmt::Debug) -> String {
    format!("{e:?}")
}

pub async fn invoke(cmd: &str, args: &[(&str, &str)]) -> Result<JsValue, String> {
    let o = Object::new();
    for (k, v) in args {
        Reflect::set(&o, &(*k).into(), &(*v).into()).map_err(err)?;
    }
    tauri_invoke(cmd, o.into()).await.map_err(|e| e.as_string().unwrap_or_else(|| err(e)))
}

async fn db() -> Result<Rexie, String> {
    Rexie::builder("trame").version(1).add_object_store(ObjectStore::new("kv")).build().await.map_err(err)
}

pub async fn get(key: &str) -> Result<Option<String>, String> {
    if in_app() {
        return Ok(invoke("store_get", &[("key", key)]).await?.as_string());
    }
    let db = db().await?;
    let tx = db.transaction(&["kv"], TransactionMode::ReadOnly).map_err(err)?;
    let v = tx.store("kv").map_err(err)?.get(key.into()).await.map_err(err)?;
    Ok(v.and_then(|v| v.as_string()))
}

pub async fn put(key: &str, value: &str) -> Result<(), String> {
    if in_app() {
        return invoke("store_put", &[("key", key), ("value", value)]).await.map(|_| ());
    }
    let db = db().await?;
    let tx = db.transaction(&["kv"], TransactionMode::ReadWrite).map_err(err)?;
    tx.store("kv").map_err(err)?.put(&value.into(), Some(&key.into())).await.map_err(err)?;
    tx.done().await.map(|_| ()).map_err(err)
}

pub async fn del(key: &str) -> Result<(), String> {
    if in_app() {
        return invoke("store_del", &[("key", key)]).await.map(|_| ());
    }
    let db = db().await?;
    let tx = db.transaction(&["kv"], TransactionMode::ReadWrite).map_err(err)?;
    tx.store("kv").map_err(err)?.delete(key.into()).await.map_err(err)?;
    tx.done().await.map(|_| ()).map_err(err)
}

pub async fn keys(prefix: &str) -> Result<Vec<String>, String> {
    let all: Vec<String> = if in_app() {
        Array::from(&invoke("store_keys", &[]).await?).iter().filter_map(|k| k.as_string()).collect()
    } else {
        let db = db().await?;
        let tx = db.transaction(&["kv"], TransactionMode::ReadOnly).map_err(err)?;
        let keys = tx.store("kv").map_err(err)?.get_all_keys(None, None).await.map_err(err)?;
        keys.iter().filter_map(|k| k.as_string()).collect()
    };
    Ok(all.into_iter().filter(|k| k.starts_with(prefix)).collect())
}
