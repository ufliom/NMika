# Prompt pour Claude Code : V2 (comptage) et V3 (3D) de Brick Battle

À copier tel quel dans Claude Code, lancé à la racine du dépôt `NMika`, sur la branche `claude/serene-ride-2j5aij`.

---

Tu travailles sur **Brick Battle** (dossier `brick-game/`). C'est un jeu de construction chronométré pour jouer en famille, avec ma nièce. Un téléphone filme la table et écoute les joueurs. La télé affiche la vidéo coupée en deux, un joueur à gauche et un à droite, avec l'interface du jeu. Une IA, « Maître Brique », mène la partie, puis compte et juge les constructions. Les briques sont des **Abrick (Écoiffier)**, en deux familles qui ne s'emboîtent pas entre elles : « abrick » (plots moyens) et « maxi » (très gros plots).

Commence par lire `brick-game/README.md`, puis `public/catalog.js`, `lib/ai.js`, `lib/claude-code.js`, `public/tv.js` et `public/bricks3d.js`. La V1 marche déjà de bout en bout :
- l'IA renvoie une liste de briques `{format, color, x, y, z, rot}` sur une grille, et `public/bricks3d.js` pose les briques déjà modélisées à ces coordonnées ;
- un repérage optionnel pendant la construction, coupé par défaut, met cette liste à jour toutes les N secondes ;
- le verdict final corrige la liste à partir de l'image figée.

Ton travail : rendre le **comptage fiable (V2)** et la **3D fidèle et spectaculaire (V3)**, sans faire exploser la consommation de tokens.

## Contraintes à respecter

- **Tokens** : l'IA passe par mon abonnement Claude via Claude Code (`claude -p`, moteur `claude-code` dans `lib/ai.js`). Vise au plus 1 appel pour le verdict, plus 6 à 8 petits appels de repérage par manche quand le repérage est activé. Pour ces petits appels : effort `low`, images petites, recadrées sur la zone utile quand c'est possible. Tout ce qui peut se calculer localement dans le navigateur (détection de mouvement, différence d'images, vérifications géométriques) doit l'être, gratuitement. Affiche dans la console du serveur le nombre d'appels et la durée de chaque manche.
- Garde les trois moteurs (`claude-code`, `api`, `demo`) et le **mode démo** jouable sans IA.
- `npm test` (test de bout en bout avec Playwright, faux téléphone et télé) doit rester vert. Ajoute des tests pour ce que tu crées.
- Le jeu doit tourner sur **Windows** (le PC sert de serveur local en Wi-Fi). N'ajoute pas de dépendance lourde ni de service externe.
- Interface et voix en **français**, ton bienveillant pour les enfants.
- Le catalogue `public/catalog.js` reste la seule source de vérité sur les briques (formats, familles, proportions).
- Committe par petites étapes sur la branche `claude/serene-ride-2j5aij`, avec des messages en français.

## V2 — Comptage fiable

1. **Repérage déclenché par le mouvement, plus par un minuteur.** Dans `tv.js`, compare des images basse résolution de chaque moitié, sur un canvas, sans IA. Quand une zone a bougé (une main pose une brique) puis est redevenue immobile pendant 2 à 3 s, déclenche un repérage pour **cette zone seulement**. Respecte un budget maximum d'appels par manche et un délai minimum entre deux appels. Au début de la manche, garde une image de référence de chaque zone vide (« calibration »).
2. **Réponses en différence, plus en liste complète.** Chaque brique reçoit un `id` stable. Le repérage renvoie seulement `{added: [...], removed: [ids], moved: [...]}`, ce qui donne moins de tokens en sortie et une liste plus stable. Mets à jour le schéma JSON et les consignes dans `lib/ai.js`. Envoie si possible l'image précédente recadrée, ou une description de la zone qui a changé.
3. **Vérification géométrique locale**, gratuite, dans un module partagé, par exemple `public/physics.js`, utilisé à la fois par le serveur et par la télé :
   - recaler chaque brique sur la grille ;
   - interdire les chevauchements ;
   - appliquer la gravité : toute brique au-dessus de l'étage 0 doit reposer sur une brique en dessous, sinon on la descend ;
   - interdire de mélanger les familles dans une même construction.
   Applique-la à toute réponse de l'IA avant de l'utiliser.
4. **Compteur en direct** sous le nom de chaque joueur, s'il est activé, avec une petite animation quand il augmente.
5. **Jeu d'essai pour mesurer la précision.** Crée `brick-game/test/photos/`, avec des photos de vraies constructions et un fichier JSON par photo (nombre réel de briques, famille, idéalement la liste des formats). Écris `npm run eval`, qui envoie ces photos à l'IA et affiche, pour chaque photo et en moyenne : nombre trouvé, nombre réel, écart, tokens ou durée. Ce script sert à régler les consignes de façon mesurée. **Demande-moi les photos** : je les prendrai avec le téléphone, posé comme pendant une partie.
6. **Proportions réelles.** Demande-moi de mesurer une brique de chaque famille, en millimètres : écart entre deux plots, diamètre d'un plot, hauteur d'un plot, hauteur du pavé. Mets à jour `FAMILIES` dans `catalog.js`. Demande-moi aussi la liste des formes que je possède vraiment, et retire du catalogue celles que je n'ai pas : moins de choix, c'est moins d'erreurs pour l'IA.

## V3 — 3D fidèle et spectaculaire

1. **Rejouer la construction dans l'ordre réel.** Si le repérage était activé, chaque brique garde l'instant où elle a été vue pour la première fois. Pendant la révélation, les briques tombent dans cet ordre, avec un petit rebond et le son « pop » déjà présent.
2. **Fidélité des modèles.** Utilise les proportions mesurées. Les plots recouverts par une brique au-dessus ne doivent plus être dessinés. Pour les performances, fusionne les géométries ou utilise de l'instanciation. Ajoute un matériau plastique un peu brillant.
3. **Mise en scène de la révélation.** Commence par la photo figée du joueur, qui se transforme en 3D (fondu ou balayage). Ensuite la caméra tourne autour de la construction et fait un zoom final sur la brique la plus haute. Garde l'animation du compteur qui défile pendant que les briques tombent.
4. **Option facultative, l'arrière caché.** À la fin, Maître Brique peut dire « Montrez-moi votre création de l'autre côté ! ». On capture une seconde image et on l'envoie avec la première dans le même appel de verdict, sans appel supplémentaire. Cette option est désactivable dans les réglages.
5. **Mini-vue 3D en direct.** Pendant la construction, si le repérage est actif, affiche une petite vue 3D de chaque construction dans un coin. Un seul contexte WebGL suffit pour les deux vues (voir le rendu par images fixes de `public/catalogue.html`).

## Comment avancer

1. Lis le code, puis propose-moi un plan court, étape par étape, avant de coder.
2. Fais d'abord la vérification géométrique et le jeu d'essai (V2.3 et V2.5) : ils servent à mesurer tout le reste.
3. Après chaque étape : `npm test`, une capture d'écran de la télé (Playwright) que tu regardes toi-même, puis un commit.
4. À la fin, mets à jour le README : comment activer le repérage, le coût en appels par manche, comment lancer `npm run eval`.
5. Pour ce qui dépend du matériel (photos, mesures, test sur le vrai téléphone et la vraie télé), arrête-toi et demande-moi plutôt que de deviner.
