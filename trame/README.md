# Trame

App de téléphone pour concevoir des histoires, des jeux, des films, des séries et des BD.
Tout est écrit en Rust, fonctionne hors ligne et reste sur l'appareil.

**[Télécharger l'APK Android](https://github.com/ufliom/nmika/raw/claude/sweet-planck-g1o7ub/trame/apk/trame-0.1.1.apk)** (version 0.1.1, Android 8 ou plus récent, 32 et 64 bits)

## Ce qu'on peut y faire

- **Concept** : pitch, thème, ton, univers… Les champs changent selon le type de projet
  (boucle de jeu pour un jeu, image et son pour un film). Les idées en vrac se notent en deux gestes.
- **Récit** : actes et scènes à réordonner au doigt, avec 5 structures de départ (trois actes, voyage du héros,
  quatre temps, épisode, progression de jeu). L'éditeur a une barre adaptée au roman ou au scénario.
- **Univers** : fiches de personnages, lieux, groupes, objets, créatures, évènements, mécaniques et savoirs, avec image,
  liens et étiquettes. Les fiches citées dans un texte sont retrouvées automatiquement. Les évènements forment une frise.
- **Planches** : dessin au doigt ou au stylet et schémas sur la même page. Modèles : carte des relations (créée depuis
  les fiches), storyboard, carte mentale, arbre de choix, boucle de jeu.
- Recherche sans tenir compte des accents, corbeille, annulation, thème sombre.
- Export : sauvegarde réimportable, dossier illustré (HTML), Markdown, texte seul, scénario Fountain.

**Les projets ne sont que sur le téléphone.** Pensez à exporter une sauvegarde de temps en temps.

## Organisation

| Dossier | Rôle |
|---|---|
| `core/` | Modèle, recherche, géométrie des planches, exports. Sans interface, testé seul |
| `ui/` | Interface en Rust (Leptos), compilée en WebAssembly |
| `app/` | Coque Tauri 2 : fichiers, export, projet Android (`app/gen/android`) |
| `e2e/` | Parcours complet dans un navigateur mobile (Playwright) |

## Construire

```bash
rustup target add wasm32-unknown-unknown aarch64-linux-android armv7-linux-androideabi x86_64-linux-android
cargo install wasm-bindgen-cli --version 0.2.130 --locked
cargo install tauri-cli --version '^2' --locked

cargo test                                  # cœur
./build-ui.sh --dev && node e2e/run.js      # parcours complet

# APK (SDK Android 37, NDK 28, ANDROID_HOME et NDK_HOME définis)
cd app && cargo tauri android build --apk --target aarch64 armv7 x86_64
```

L'APK obtenu n'est pas signé : signez-le avec `apksigner` et votre propre clé, à ne jamais mettre dans le dépôt.
Pour essayer l'interface sans téléphone, servez `dist/` avec n'importe quel serveur web local.

Polices : Familjen Grotesk, Literata et Courier Prime, sous licence OFL (`ui/assets/OFL.txt`).
