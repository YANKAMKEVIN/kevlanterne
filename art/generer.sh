#!/usr/bin/env bash
# Génère une illustration avec Codex : ./art/generer.sh title
# L’image est écrite dans src/assets/art/<nom>.webp ; le jeu l’utilise automatiquement
# (sinon il garde la version peinte par le code).
set -euo pipefail
cd "$(dirname "$0")/.."
nom="$1"
adn="$(cat art/prompts/_ADN.txt)"
sujet="$(cat "art/prompts/$nom.txt")"
mkdir -p src/assets/art
codex exec --full-auto "Génère une image avec ton outil de génération d’images. $adn

Sujet : $sujet

Enregistre le résultat en WebP (qualité 85) dans src/assets/art/$nom.webp, sans rien modifier d’autre dans le dépôt."
echo "→ src/assets/art/$nom.webp"
