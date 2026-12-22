use serde_json::{json, Value};
use std::io::{BufRead, BufReader, Write};
use std::process::{Command, Stdio};
use trame_core::{ai::Proposal, files, sample::sample};

#[test]
fn a_whole_session() {
    let dir = std::env::temp_dir().join(format!("trame-mcp-{}", std::process::id()));
    let mut p = sample();
    p.ask = "Une maquette 3D du phare".into();
    p.cards[0].image = Some("img".into());
    let before = serde_json::to_string(&p).unwrap();
    files::put(&dir, &format!("p/{}", p.id), &before).unwrap();
    files::put(&dir, &format!("a/{}/img", p.id), "data:image/jpeg;base64,AAAA").unwrap();
    files::put(&dir, "p/casse", "{").unwrap();

    let mut child = Command::new(env!("CARGO_BIN_EXE_trame-mcp"))
        .env("TRAME_DATA", &dir)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    let mut to = child.stdin.take().unwrap();
    let mut from = BufReader::new(child.stdout.take().unwrap()).lines();
    let mut ask = |method: &str, params: Value| -> Value {
        writeln!(to, "{}", json!({"jsonrpc": "2.0", "id": 7, "method": method, "params": params})).unwrap();
        let r: Value = serde_json::from_str(&from.next().unwrap().unwrap()).unwrap();
        assert_eq!(r["id"], 7);
        r
    };
    let init = ask("initialize", json!({"protocolVersion": "2025-06-18"}));
    assert_eq!(init["result"]["serverInfo"]["name"], "trame");
    assert_eq!(ask("tools/list", json!({}))["result"]["tools"].as_array().unwrap().len(), 7);
    assert_eq!(ask("rien", json!({}))["error"]["code"], -32601);

    let mut call = |name: &str, args: Value| ask("tools/call", json!({"name": name, "arguments": args}))["result"].clone();
    let text = |r: &Value| r["content"][0]["text"].as_str().unwrap_or_default().to_string();
    let list = text(&call("list_projects", json!({})));
    assert!(list.contains(&p.id) && list.lines().count() == 1, "{list}");
    assert!(text(&call("read_project", json!({"project": p.id}))).contains("Une maquette 3D du phare"));
    assert!(text(&call("search", json!({"project": p.id, "query": "phare"}))).contains(&p.cards[3].id));
    assert!(text(&call("read_item", json!({"project": p.id, "item": p.cards[1].id}))).starts_with("### Yann"));
    let board = call("view_board", json!({"project": p.id, "board": p.boards[1].id}));
    assert_eq!(board["content"][0]["mimeType"], "image/png");
    if let Ok(out) = std::env::var("SAVE_PNG") {
        std::fs::write(out, board["content"][0]["data"].as_str().unwrap()).unwrap();
    }
    assert_eq!(call("view_card_image", json!({"project": p.id, "card": p.cards[0].id}))["content"][0]["mimeType"], "image/jpeg");
    for (name, args) in [
        ("read_project", json!({"project": "../../etc/passwd"})),
        ("read_project", json!({})),
        ("propose", json!({"project": p.id, "title": "a", "text": "b", "target": "inconnu"})),
        ("inconnu", json!({"project": p.id})),
    ] {
        assert_eq!(call(name, args)["isError"], true, "{name}");
    }
    let ok = call("propose", json!({"project": p.id, "title": "Montre", "text": "Elle repart", "target": p.cards[0].id}));
    assert_eq!(ok["isError"], Value::Null);
    let keys = files::keys(&dir).unwrap();
    let key = keys.iter().find(|k| k.starts_with(&format!("r/{}/", p.id))).unwrap();
    let x: Proposal = serde_json::from_str(&files::get(&dir, key).unwrap().unwrap()).unwrap();
    assert_eq!((x.title.as_str(), x.target.as_ref()), ("Montre", Some(&p.cards[0].id)));
    assert_eq!(files::get(&dir, &format!("p/{}", p.id)).unwrap().unwrap(), before, "le projet n'est jamais modifié");

    drop(to);
    assert!(child.wait().unwrap().success());
    std::fs::remove_dir_all(&dir).unwrap();
}
