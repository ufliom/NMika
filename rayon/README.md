# Rayon : GPS de magasin (prototype)

On entre dans un magasin, son plan se charge, et le trajet le plus court entre les rayons de la liste s'affiche.
« Rayon » est un nom provisoire.

- `core.js` : placement des articles, calcul du trajet, détection du magasin, lecture d'OpenStreetMap (sans dépendance)
- `index.html` : l'interface
- `tests/` : `node --test rayon/tests/core.test.js`

Pour l'essayer : `python3 -m http.server -d rayon`, puis http://localhost:8000.
Le GPS demande `localhost` ou HTTPS. Il envoie la position à OpenStreetMap (Overpass) pour trouver les magasins proches.

## Limites

- Les magasins fournis sont fictifs, sauf E.Leclerc Langon, dont le plan et les coordonnées GPS restent à relever.
- La position dans le magasin est déduite du dernier article coché ou du rayon touché, pas mesurée.
- Le plan est schématique : allées parallèles, un couloir devant et un au fond.
- La lecture des photos ne marche que dans la version publiée sur claude.ai.
- Les plans créés restent sur l'appareil : le partage entre utilisateurs reste à faire.
