# BeatPath 🎛️

App Android « façon Duolingo » pour apprendre les bases de la prod sur FL Studio,
avec des morceaux de DAW simplifiés et jouables au doigt :

- **Channel Rack** (step sequencer 16 pas) — kick, snare, clap, hi-hats, 808…
- **Piano Roll** — placer des notes, longueurs, accords, mélodies à l'oreille
- **Playlist** — arranger des patterns sur 8 mesures
- **Mixer** — faders, panoramique, reverb, low cut, vumètres en direct

Parcours de 6 unités / 22 leçons, XP, série de jours 🔥, cœurs ❤️, objectif quotidien,
badges, mascotte (Woofy), plus un **Studio libre** pour faire ses propres loops.
Tout le son est synthétisé en direct (Web Audio) : aucun sample, l'app marche hors-ligne.

## Structure

| Chemin | Rôle |
|---|---|
| `www/js/audio.js` | Moteur audio : instruments synthétisés, tranches de mixer, séquenceur |
| `www/js/components.js` | Composants mini-DAW tactiles (StepGrid, PianoRoll, Playlist, Mixer) |
| `www/js/lessons.js` | **Contenu des leçons** — c'est ici qu'on ajoute des unités / exercices |
| `www/js/app.js` | Parcours, moteur de leçon, exercices, studio, profil |
| `android/` | Projet Android Capacitor |
| `tools/make-icons.js` | Regénère icônes et splash depuis le SVG de la mascotte |

Types d'exercices : `info`, `mcq` (avec écoute A/B), `match`, `order`, `steps`, `piano`,
`tempo`, `mixer`, `playlist`.

## Tester dans le navigateur

```bash
cd beatpath && npm run serve   # puis http://localhost:8765 (mode mobile du navigateur)
```

## Obtenir l'APK

Chaque push qui touche `beatpath/` lance le workflow GitHub Actions **BeatPath APK**,
qui compile l'APK et le publie dans la release `beatpath-latest` (lien direct à ouvrir
depuis le téléphone).

En local (Android SDK + JDK 21 requis) :

```bash
cd beatpath && npm ci && npx cap sync android
cd android && ./gradlew assembleDebug   # → app/build/outputs/apk/debug/app-debug.apk
```

BeatPath est une app d'apprentissage indépendante, non affiliée à Image-Line.
FL Studio est une marque déposée d'Image-Line Software. Police Nunito sous licence SIL OFL.
