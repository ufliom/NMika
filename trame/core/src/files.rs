//! Un fichier par clé. Partagé par l'app et le connecteur Claude.

use std::fs;
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};

/// `p/abc` → `p.abc.txt`. Refuse tout ce qui pourrait sortir du dossier.
fn path(dir: &Path, key: &str) -> Result<PathBuf, String> {
    let ok = !key.is_empty() && key.chars().all(|c| c.is_ascii_alphanumeric() || c == '/');
    if !ok {
        return Err(format!("clé refusée : {key}"));
    }
    Ok(dir.join(format!("{}.txt", key.replace('/', "."))))
}

pub fn get(dir: &Path, key: &str) -> Result<Option<String>, String> {
    match fs::read_to_string(path(dir, key)?) {
        Ok(s) => Ok(Some(s)),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

/// Écrit à côté puis renomme : une coupure ne laisse jamais un projet à moitié écrit.
pub fn put(dir: &Path, key: &str, value: &str) -> Result<(), String> {
    let to = path(dir, key)?;
    let tmp = to.with_extension("tmp");
    let write = || -> std::io::Result<()> {
        fs::create_dir_all(dir)?;
        let mut f = fs::File::create(&tmp)?;
        f.write_all(value.as_bytes())?;
        f.sync_all()?;
        fs::rename(&tmp, &to)
    };
    write().map_err(|e| e.to_string())
}

pub fn del(dir: &Path, key: &str) -> Result<(), String> {
    match fs::remove_file(path(dir, key)?) {
        Err(e) if e.kind() != ErrorKind::NotFound => Err(e.to_string()),
        _ => Ok(()),
    }
}

pub fn keys(dir: &Path) -> Result<Vec<String>, String> {
    let list = match fs::read_dir(dir) {
        Ok(l) => l,
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(vec![]),
        Err(e) => return Err(e.to_string()),
    };
    Ok(list
        .filter_map(|f| f.ok()?.file_name().to_str()?.strip_suffix(".txt").map(|k| k.replace('.', "/")))
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trip_and_refuse_escapes() {
        let dir = std::env::temp_dir().join(format!("trame-test-{}", std::process::id()));
        assert_eq!(keys(&dir).unwrap(), Vec::<String>::new());
        put(&dir, "p/abc", "é1").unwrap();
        put(&dir, "p/abc", "é2").unwrap();
        put(&dir, "a/abc/img", "x").unwrap();
        assert_eq!(get(&dir, "p/abc").unwrap().as_deref(), Some("é2"));
        assert_eq!(get(&dir, "p/zzz").unwrap(), None);
        let mut k = keys(&dir).unwrap();
        k.sort();
        assert_eq!(k, ["a/abc/img", "p/abc"]);
        for bad in ["../x", "", "p/..", "c:\\x"] {
            assert!(put(&dir, bad, "x").is_err(), "{bad}");
        }
        del(&dir, "p/abc").unwrap();
        del(&dir, "p/abc").unwrap();
        assert_eq!(keys(&dir).unwrap(), ["a/abc/img"]);
        fs::remove_dir_all(&dir).unwrap();
    }
}
