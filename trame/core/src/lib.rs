//! Cœur de Trame : tout ce qui n'est pas de l'affichage.
//! Aucune dépendance au navigateur ni à Android, donc testable avec `cargo test`.

pub mod ai;
pub mod board;
pub mod export;
pub mod files;
pub mod model;
pub mod sample;
pub mod template;
pub mod text;

pub use model::*;
