# Trame sur PC, connecté à Claude

Vous imaginez dans Trame, Claude exécute dans Blender, Unreal ou ailleurs.

## 1. Installer (une seule fois, sous Windows 10 ou 11)

1. Installez **Trame** avec [Trame_0.2.0_x64-setup.exe](https://github.com/ufliom/nmika/raw/claude/sweet-planck-g1o7ub/trame/telechargements/Trame_0.2.0_x64-setup.exe).
   Windows peut afficher « Windows a protégé votre ordinateur », car l'app n'est pas signée par un éditeur connu :
   « Informations complémentaires », puis « Exécuter quand même ».
2. Installez **Claude Desktop** si ce n'est pas fait : <https://claude.com/download>.
3. Téléchargez [trame-claude-0.2.0.mcpb](https://github.com/ufliom/nmika/raw/claude/sweet-planck-g1o7ub/trame/telechargements/trame-claude-0.2.0.mcpb)
   et ouvrez-le avec Claude Desktop (double-clic, ou Paramètres → Extensions).
4. Ajoutez l'outil de création :
   - **Blender** : le connecteur « Blender » dans les connecteurs de Claude Desktop, plus son module dans Blender
     ([tutoriel](https://claude.com/resources/tutorials/using-the-blender-connector-in-claude)).
   - **Unreal Engine 5.8 ou plus récent** : le plugin expérimental « Unreal MCP » d'Epic, prévu pour Claude Code
     ([documentation](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-mcp-in-unreal-editor)).

Pour Claude Code, décompressez le `.mcpb` (c'est un zip), puis :

```
claude mcp add trame -- C:\chemin\vers\server\trame-mcp.exe
```

## 2. Passer un projet du téléphone au PC

1. Sur le téléphone : Concept → **Avec l'IA** → **Envoyer vers l'ordinateur**, et choisissez Google Drive (ou un autre dossier partagé).
2. Sur le PC : ouvrez Trame → **Importer** → le fichier `.trame.json`.
   Si le projet est déjà là, Trame propose de le remplacer ou de garder les deux.

Le chemin inverse marche de la même façon.

## 3. Travailler

1. Dans **Avec l'IA**, écrivez votre demande, vos interdits et le degré de précision.
2. **Copier la demande**, puis collez-la dans Claude.
3. Claude lit le projet et regarde vos planches. Ses ajouts arrivent dans **Propositions reçues** : vous gardez ou refusez.

## Ce que Claude peut faire dans Trame

Il peut lire les projets du dossier `Documents/Trame` et déposer des propositions. Il **ne peut pas** modifier ni supprimer vos textes.
Ce qu'il lit est envoyé à Claude, comme tout ce que vous écrivez dans une conversation, et compte dans votre abonnement.
