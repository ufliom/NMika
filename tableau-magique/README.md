# Tableau magique ✦

**Le prof parle, le tableau s'écrit tout seul.**

On ouvre la page sur le vidéoprojecteur, on clique sur le micro et on fait cours normalement.
L'IA (Claude) écoute, comprend et construit en direct un tableau de cours illustré :
titre, définitions, formules, chiffres clés, frises, images trouvées sur Wikipédia, encadré « À retenir ».
Quand le prof passe à une autre partie, le tableau change tout seul de diapositive.

## Lancer

### Le plus simple : avec ton abonnement Claude (sans clé API)

1. Installe **Python 3** ([python.org](https://www.python.org/downloads/), coche « Add python.exe to PATH » sous Windows).
2. Installe **Claude Code** puis connecte-toi une fois à ton compte Claude :
   - Windows (PowerShell) : `irm https://claude.ai/install.ps1 | iex`
   - macOS / Linux : `curl -fsSL https://claude.ai/install.sh | bash`
   - puis tape `claude` dans un terminal et suis la connexion.
3. Double-clique sur **`lancer.bat`** (Windows) ou **`lancer.command`** (macOS). Le tableau s'ouvre tout seul
   dans le navigateur (prends Chrome ou Edge pour la reconnaissance vocale).

Le serveur appelle la commande `claude` (sans outils, sans mémoire) : les requêtes comptent sur ton abonnement.
Par défaut il utilise **Sonnet**, et garde un seul `claude` ouvert pendant tout le cours : pas de démarrage à chaque
phrase, et le tableau se construit pendant que l'IA écrit (titre en ~1 s, premiers blocs en ~2 s).
Sur ton ordinateur, les **images** sont cherchées sur Wikipédia / Wikimedia Commons.

### Avec une clé API

```bash
cd tableau-magique
pip install -r requirements.txt
export ANTHROPIC_API_KEY=sk-ant-...   # dès qu'une clé est définie, le serveur passe par l'API
python3 server.py
```

Sans clé, le bouton **Voir la démo** marche quand même : c'est un cours de SVT scénarisé
(aucun appel à l'IA). Tu peux aussi ouvrir directement `http://localhost:8000/?demo`.

## Utilisation

| Action | Comment |
|---|---|
| Démarrer / couper le micro | bouton micro, ou touche **M** |
| Changer de page | **←** **→**, ou les points en bas |
| Plein écran | **F** |
| Mode jour (salle très éclairée) / nuit | bouton soleil |
| Taper au lieu de parler (Firefox, Safari, tests) | bouton clavier, puis Entrée |
| Distribuer le cours aux élèves | bouton télécharger → « Enregistrer en PDF » (une page par diapo) |

## Comment ça marche

```
micro ──► reconnaissance vocale du navigateur (gratuite, Chrome/Edge)
      ──► tous les ~22 mots ou après une pause : POST /api/board
      ──► server.py envoie à Claude : la nouvelle parole + le contexte + l'état du tableau
      ──► Claude renvoie des opérations JSON (ajouter / modifier / retirer un bloc, nouvelle page)
      ──► le navigateur anime les blocs, cherche les images sur Wikipédia / Wikimedia Commons
```

| Fichier | Rôle |
|---|---|
| `server.py` | Serveur local + appel à Claude (prompt, schéma JSON des réponses, nettoyage) |
| `static/index.html`, `static/styles.css` | Interface et direction artistique (6 thèmes de couleur selon la matière) |
| `static/board.js` | Le tableau : pages, 11 types de blocs, mise en page automatique, animations |
| `static/app.js` | Chef d'orchestre : micro → serveur → tableau, raccourcis, export |
| `static/speech.js` | Reconnaissance vocale + niveau du micro |
| `static/images.js` | Recherche d'images libres (Wikipédia FR, puis EN, puis Commons) |
| `static/demo.js` | Le cours de démonstration |
| `tests/` | Tests du serveur (avec un faux Claude, sans réseau) : `python3 -m unittest discover -s tests` |

Types de blocs : définition, idée clé, exemple, liste, attention (piège), chiffre clé (avec compteur animé),
formule (rendue avec KaTeX), citation, à retenir, frise chronologique, image.

## Réglages

| Variable | Défaut | Rôle |
|---|---|---|
| `TABLEAU_BACKEND` | `auto` | `abonnement` (commande `claude`), `api` (clé), ou `auto` (API si une clé est définie) |
| `TABLEAU_MODEL` | `sonnet` (abonnement) / `claude-opus-5-5` (API) | Modèle Claude utilisé |
| `TABLEAU_NO_BROWSER` | | Mets `1` pour ne pas ouvrir le navigateur au lancement |
| `TABLEAU_EFFORT` | `low` | Profondeur de réflexion (`low` = réponse plus rapide, adapté au direct) |
| `PORT` | `8000` | Port du serveur |

**Coût indicatif (API) :** une requête toutes les 15 à 30 secondes de parole, soit environ 120 à 240 par heure de cours.
Avec Opus 5.5 (4 $ / 20 $ par million de jetons), compte de l'ordre de **2 à 5 $ par heure**.
Pour beaucoup moins cher (quelques centimes de l'heure), essaie `TABLEAU_MODEL=claude-haiku-5-5` et compare la qualité.

## Vie privée en classe

Seule la voix du prof est captée, sur l'ordinateur du prof, avec son accord. Le texte transcrit part
au serveur puis à l'API Claude. Rien n'est enregistré sur disque et rien ne concerne les élèves.
La reconnaissance vocale de Chrome passe par les serveurs de Google : à mentionner au prof.

## Idées pour la suite

- Schémas générés (flèches entre blocs, cycles, mini-graphiques).
- Commandes vocales (« efface ça », « reviens à la page 2 », « mets ça en rouge »).
- QR code en fin de cours pour que les élèves récupèrent le PDF.
- Mode révision : l'IA transforme le cours en quiz.
- Hébergement en ligne pour que n'importe quel prof l'utilise sans rien installer.

Polices : Fraunces, Space Grotesk, Caveat (SIL Open Font License). Formules : KaTeX (MIT).
