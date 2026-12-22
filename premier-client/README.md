# Premier Client

Jeu de simulation en français pour s'entraîner à trouver des clients, vendre, livrer et se faire payer, sur 90 jours. Il fonctionne comme une page (artifact) claude.ai : les personnages et les débriefs passent par le compte Claude de la personne qui joue, sans clé API.

- `engine.js` : calendrier, argent, marché, contrats. Aucun appel à Claude, hasard à graine.
- `prompts.js` : ce que le jeu demande à Claude, et le contrôle de ses débriefs.
- `contenu.js` : indices, exercices, missions réelles. `dessins.js` : illustrations. `app.js` : interface.

Règle de conception : le code décide des faits, Claude joue les humains. Chaque réponse de Claude est bornée et vérifiée par `E.tour`.

## Tests

```bash
node tests/moteur.test.js           # règles et 100 parties automatiques par stratégie
node tests/navigateur.js            # parcours complet dans Chromium, avec un faux Claude
node tests/dialogues.js             # vraies conversations, consomme des appels à Claude
```

La page déclare les capacités `sample`, `db`, `user`, `tts` et `dictation`.
