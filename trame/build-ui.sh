#!/usr/bin/env bash
# Compile l'interface Rust en WebAssembly dans dist/.
# Demande : rustup target add wasm32-unknown-unknown, cargo install wasm-bindgen-cli --version 0.2.130
# Usage : ./build-ui.sh [--dev]
set -euo pipefail
cd "$(dirname "$0")"
if [ "${1:-}" = --dev ]; then flags=(); profile=debug; else flags=(--release); profile=release; fi
cargo build -p trame-ui --target wasm32-unknown-unknown "${flags[@]}"
rm -rf dist && mkdir -p dist/assets
wasm-bindgen --target web --no-typescript --out-dir dist "target/wasm32-unknown-unknown/$profile/trame-ui.wasm"
cp ui/index.html ui/style.css ui/boot.js dist/
cp ui/assets/*.woff2 dist/assets/
if [ "$profile" = release ] && command -v wasm-opt >/dev/null; then
  # Pas de --all-features : il active des encodages que les navigateurs ne lisent pas encore.
  wasm-opt -Os --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext --enable-mutable-globals \
    --enable-reference-types --enable-multivalue dist/trame-ui_bg.wasm -o dist/trame-ui_bg.wasm
fi
du -sh dist
