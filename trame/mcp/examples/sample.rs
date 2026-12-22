//! Écrit le projet d'exemple dans un dossier : `cargo run -p trame-mcp --example sample -- DOSSIER`
fn main() {
    let dir = std::env::args().nth(1).expect("dossier");
    let p = trame_core::sample::sample();
    trame_core::files::put(dir.as_ref(), &format!("p/{}", p.id), &serde_json::to_string(&p).unwrap()).unwrap();
    println!("{} {} {}", p.id, p.boards[1].id, p.cards[0].id);
}
