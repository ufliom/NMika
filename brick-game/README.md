# 🧱 Brick Battle

Un jeu de construction chronométré en famille, avec des briques **Abrick** (Écoiffier) : un pavé bas et de gros plots ronds très hauts.

- **Le téléphone** filme la table et écoute les joueurs (caméra et micro).
- **La télé** affiche la vidéo coupée en deux : un joueur à gauche, un à droite. On y voit aussi le chrono, le thème, les sons et les animations.
- **Maître Brique**, l'IA, mène la partie : il demande les prénoms, tire un thème, lance le chrono, fige l'image à la fin, compte les briques, reconstruit chaque création en 3D, félicite les deux joueurs, puis affiche le classement.

![Verdict](docs/verdict.png)

## Lancer le jeu (sur ton PC, en Wi-Fi)

Le PC sert de serveur local. La télé affiche une page du PC (câble HDMI, ou onglet Chrome diffusé sur la télé) et le téléphone se connecte au PC par le Wi-Fi de la maison.

### 1. Installer (une seule fois)

1. **Node.js** (version LTS) : https://nodejs.org
2. **Claude Code**, qui permet d'utiliser ton **abonnement Claude** sans clé API. Dans PowerShell :
   ```powershell
   irm https://claude.ai/install.ps1 | iex
   ```
   Lance ensuite `claude` une fois et connecte-toi avec ton compte Claude (Pro ou Max). Tu peux le refermer après.
3. **Le jeu** : récupère le dépôt sur la branche `claude/serene-ride-2j5aij` (`git clone`, ou « Download ZIP » sur GitHub), puis :
   ```powershell
   cd NMika\brick-game
   npm install
   ```

### 2. Jouer

```powershell
cd NMika\brick-game
npm start
```

Le terminal affiche les adresses et le moteur d'IA utilisé (« Claude Code, avec ton abonnement Claude »).

| Appareil | Adresse | Remarque |
|---|---|---|
| Télé (le PC) | `http://localhost:8080/tv` | Ouvrir dans Chrome, puis appuyer sur « C'est parti ! » (il faut un clic pour autoriser le son). |
| Téléphone | `https://<ip-du-pc>:8443/phone` | Même Wi-Fi que le PC. Accepter l'avertissement de sécurité, qui est normal (certificat local), puis « Démarrer la caméra ». |

Au premier lancement, Windows demande s'il faut autoriser Node.js sur le réseau : réponds **oui** pour les réseaux privés, sinon le téléphone ne pourra pas se connecter.

### Moteur d'IA

| Moteur | Quand | Coût |
|---|---|---|
| Claude Code | par défaut si la commande `claude` est installée | compte dans les limites de ton abonnement Claude |
| API Claude | si `ANTHROPIC_API_KEY` est défini (ou `BRICK_AI=api`) | facturé au token sur la console Anthropic |
| Démo | `BRICK_DEMO=1`, ou si rien n'est disponible | gratuit, mais les verdicts sont inventés |

### Économie de tokens

Par défaut, une manche ne fait **qu'un seul appel à l'IA** : le verdict final, avec deux images réduites (environ 1 000 tokens chacune) et un effort de réflexion moyen. Le repérage des briques pendant la construction est **coupé par défaut**. On peut l'activer dans les réglages (touche `S`) pour un comptage plus fiable des briques cachées, mais chaque passage coûte deux petits appels.

## Déroulé d'une partie

1. Maître Brique demande le prénom du joueur de gauche, puis de droite (« Je m'appelle Léa »).
2. « Dites *prêts* ! » → roulement de tambour, tirage du thème, 3-2-1, chrono (3 min par défaut).
3. Option : pendant la construction, l'IA peut repérer les briques toutes les 30 à 90 s et mettre à jour leurs coordonnées. Le compteur « 🧱 N briques repérées » s'affiche alors sous chaque nom. C'est coupé par défaut pour économiser les tokens.
4. Fin du chrono, ou « on a fini ! » → **STOP**, l'image est figée.
5. Pour chaque joueur, les briques tombent une à une en 3D pendant que le compteur défile, puis la création tourne.
6. Viennent ensuite le titre, un commentaire bienveillant lu à voix haute et les notes (créativité, thème, construction).
7. Classement. « Encore ! » relance une manche, « nouveaux joueurs » remet tout à zéro.

Raccourcis clavier sur la télé : `Espace` = « prêts » / continuer, `F` = finir la manche, `V` = taper une phrase au lieu de parler, `S` = réglages (durée, miroir, fréquence du repérage, prénoms, remise à zéro).

## Comment marche la 3D

On ne fait pas de reconstruction 3D à partir des images. Les briques sont **déjà modélisées en code** (`public/bricks3d.js`) d'après un catalogue de formats courants (`public/catalog.js`, visible sur `/catalogue.html`).

L'IA ne fait que choisir, pour chaque brique, son **format, sa couleur, sa position (x, y, étage) et sa rotation**. Pendant la partie, elle reprend la liste précédente et ajoute les nouvelles briques sans tout recalculer. À la fin, elle corrige la liste avec l'image figée, et la télé pose chaque brique modélisée à ses coordonnées.

![Catalogue](docs/catalogue.png)

Pour ajouter un format, il suffit d'une ligne dans `FORMATS` (`public/catalog.js`). L'IA le connaît alors automatiquement, et il est dessiné si sa forme (`kind`) existe déjà : brique, pente (toit) ou fenêtre.

Les proportions des Abrick (hauteur du pavé, diamètre et hauteur des plots) sont estimées d'après des photos. Pour les corriger, il suffit de modifier `HEIGHT` et `STUD` en haut de `public/catalog.js`.

## Organisation du code

| Fichier | Rôle |
|---|---|
| `server.js` | Serveur HTTP + HTTPS (certificat auto-signé généré dans `.cert/`), relais WebRTC, API `/api/track` et `/api/judge` |
| `lib/ai.js` | Prompts, choix du moteur d'IA, mode démo |
| `lib/claude-code.js` | Appel à Claude via Claude Code (`claude -p`), pour utiliser l'abonnement |
| `public/phone.*` | Caméra → télé en WebRTC, reconnaissance vocale du navigateur (fr-FR) |
| `public/tv.*` | Déroulé du jeu, interface, voix de Maître Brique (synthèse vocale du navigateur) |
| `public/bricks3d.js` | Modèles 3D des briques et animation « construction + rotation » (Three.js) |
| `public/sound.js` | Effets sonores synthétisés |
| `test/e2e.mjs` | Partie complète automatisée (faux téléphone + télé, mode démo) : `npm test` |

## Limites connues

- Le moteur Claude Code a été testé sur des images de démo (verdict en 25 s environ), mais pas encore sur de vraies photos d'Abrick : le premier essai réel servira à régler les consignes. Le moteur API n'a pas été testé avec une vraie clé.
- Avec une seule caméra fixe, l'arrière des constructions est deviné. Le repérage pendant la construction limite ce problème, car chaque brique est vue au moment où on la pose.
- La reconnaissance vocale passe par le navigateur du téléphone (Chrome Android ou Safari iOS). Ce que dit la télé est ignoré pour éviter que Maître Brique se réponde à lui-même.
- La synthèse vocale dépend des voix françaises installées sur l'ordinateur. Chrome sur PC en propose une bonne.
