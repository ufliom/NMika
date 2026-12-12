#!/bin/bash
# Tableau magique : double-clique pour lancer (macOS). Sous Linux : ./lancer.command
cd "$(dirname "$0")" || exit 1
if ! command -v claude >/dev/null 2>&1; then
  echo
  echo " Claude Code n'est pas installé (il sert à utiliser ton abonnement Claude)."
  echo " Dans un terminal :  curl -fsSL https://claude.ai/install.sh | bash"
  echo " Puis tape  claude  une fois pour te connecter, et relance ce fichier."
  echo " (Sans lui, seule la démo marche.)"
  echo
fi
if ! command -v python3 >/dev/null 2>&1; then
  echo " Python 3 n'est pas installé : https://www.python.org/downloads/"
  read -r -p " Entrée pour fermer…" _
  exit 1
fi
exec python3 server.py
