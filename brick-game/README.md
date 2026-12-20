# 🧱 Brick Battle

Un jeu de construction chronométré en famille, avec des briques **Abrick** (Écoiffier) : un pavé bas et de gros plots ronds très hauts.

- **Le téléphone** filme la table et écoute les joueurs (caméra et micro).
- **La télé** affiche la vidéo coupée en deux : un joueur à gauche, un à droite. On y voit aussi le chrono, le thème, les sons et les animations.
- **Maître Brique**, l'IA, mène la partie : il demande les prénoms, tire un thème, lance le chrono, fige l'image à la fin, compte les briques, reconstruit chaque création en 3D, félicite les deux joueurs, puis affiche le classement.

![Verdict](docs/verdict.png)

## Lancer le jeu

Il faut un ordinateur branché à la télé (HDMI) ou dont l'onglet est diffusé sur la télé. Le téléphone et l'ordinateur doivent être sur le **même Wi-Fi**.

```bash
cd brick-game
npm install
ant auth login        # ou : export ANTHROPIC_API_KEY=...
npm start
```

Le terminal affiche deux adresses :

| Appareil | Adresse | Remarque |
|---|---|---|
| Télé (l'ordinateur) | `http://localhost:8080/tv` | Ouvrir dans Chrome, puis appuyer sur « C'est parti ! » (il faut un clic pour autoriser le son). |
| Téléphone | `https://<ip-du-pc>:8443/phone` | Accepter l'avertissement de sécurité, qui est normal (certificat local), puis « Démarrer la caméra ». |

Sans identifiants Claude, le jeu démarre en **mode démo** : tout fonctionne, mais le comptage, la 3D et les verdicts sont inventés. On peut aussi forcer ce mode avec `BRICK_DEMO=1 npm start`.

### Installation conseillée

- Téléphone **en paysage**, posé ou sur un support, face à la table.
- Une zone de construction par joueur, de part et d'autre du milieu de l'image (le trait au centre de l'écran). Deux plaques ou deux sets de table de couleurs différentes aident beaucoup l'IA.
- Bonne lumière, pas de briques en vrac dans les zones de construction.
- L'effet miroir est activé par défaut : chacun se voit de son côté, comme dans un miroir. On peut le changer dans les réglages.

## Déroulé d'une partie

1. Maître Brique demande le prénom du joueur de gauche, puis de droite (« Je m'appelle Léa »).
2. « Dites *prêts* ! » → roulement de tambour, tirage du thème, 3-2-1, chrono (3 min par défaut).
3. Pendant la construction, l'IA repère les briques toutes les 30 s et met à jour leurs coordonnées. Le compteur « 🧱 N briques repérées » s'affiche sous chaque nom.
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
| `lib/ai.js` | Appels à Claude (vision + sortie JSON structurée), prompts, mode démo |
| `public/phone.*` | Caméra → télé en WebRTC, reconnaissance vocale du navigateur (fr-FR) |
| `public/tv.*` | Déroulé du jeu, interface, voix de Maître Brique (synthèse vocale du navigateur) |
| `public/bricks3d.js` | Modèles 3D des briques et animation « construction + rotation » (Three.js) |
| `public/sound.js` | Effets sonores synthétisés |
| `test/e2e.mjs` | Partie complète automatisée (faux téléphone + télé, mode démo) : `npm test` |

## Limites connues

- Le chemin Claude (vrais appels à l'IA) n'a pas encore été testé avec de vrais identifiants : seul le mode démo l'a été de bout en bout. Le premier essai réel servira à régler les prompts.
- Avec une seule caméra fixe, l'arrière des constructions est deviné. Le repérage pendant la construction limite ce problème, car chaque brique est vue au moment où on la pose.
- La reconnaissance vocale passe par le navigateur du téléphone (Chrome Android ou Safari iOS). Ce que dit la télé est ignoré pour éviter que Maître Brique se réponde à lui-même.
- La synthèse vocale dépend des voix françaises installées sur l'ordinateur. Chrome sur PC en propose une bonne.
