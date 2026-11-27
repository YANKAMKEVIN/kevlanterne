#!/usr/bin/env bash
# Génère toutes les illustrations manquantes.
set -euo pipefail
cd "$(dirname "$0")/.."
for f in art/prompts/*.txt; do
  nom="$(basename "$f" .txt)"
  [ "$nom" = "_ADN" ] && continue
  [ -f "src/assets/art/$nom.webp" ] && { echo "déjà là : $nom"; continue; }
  ./art/generer.sh "$nom"
done
