# Lanterne Noire — Les Profondeurs de Morne

Dungeon crawler en vue subjective, case par case, pour une **Compagnie de quatre héros**.
Sous le village minier de Morne, la Lanterne Noire s’est éteinte : ses quatre mèches ont été
emportées par les gardiens des profondeurs. Descendez les **12 étages dessinés à la main**,
rallumez la Lanterne… puis plongez dans **l’Abîme**, sans fond.

Jouable au clavier, à la souris et au doigt (téléphone, tablette). Tout est en français.

## Ce qu’il y a dedans

- **6 classes** (Lame, Gardien, Rôdeuse, Lumen, Arcaniste, Cendreur), 42 compétences, niveau 50 max,
  rang avant / rang arrière.
- **12 étages** sur 4 zones (Caves Salines, Nécropole Engloutie, Fonderie Muette, Jardin Sans Soleil) :
  murs secrets, herses et leviers, clés, pivots, téléporteurs, pièges, zones de ténèbres, notes à lire,
  marchands, élites et 4 gardiens.
- **La lanterne** : chaque pas consomme de la lueur. Dans le noir, les monstres attaquent plus souvent,
  vous surprennent, et vos coups portent moins. Huile, autels de lueur, améliorations chez le Lanternier.
- **Butin** : 8 matériaux, 5 raretés, 20 affixes, 9 objets légendaires uniques, affûtage jusqu’à +5.
- **Morne** : auberge, forge, apothicaire, chapelle, lanternier, tableau des primes, monte-charge vers
  les autels activés.
- **32 monstres peints**, combats au tour par tour avec faiblesses élémentaires, altérations, embuscades,
  fuite, combat automatique.
- **Durée** : environ 8 à 12 heures pour l’histoire, puis l’Abîme généré à l’infini.

## Commandes

| Action | Clavier | Tactile |
|---|---|---|
| Avancer / reculer | Z·W / S, ↑ / ↓ | ▲ ▼ ou glisser vers le haut / bas |
| Pivoter | Q / E, ← / → | ↺ ↻ ou glisser à gauche / droite |
| Pas de côté | A / D | ◀ ▶ |
| Fouiller (murs secrets, notes) | Espace | Fouiller |
| Carte · Équipe · Huile · Menu | M · I · L · Échap | boutons à gauche |

## Qualité

- TypeScript strict, modules courts (règle ESLint : 400 lignes max par fichier) : `src/core` (règles pures,
  sans DOM), `src/data`, `src/render` (Three.js), `src/ui`, `src/game`, `src/audio`.
- **Tests** (Vitest) : RNG, héros, objets, combat, exploration, ville, sauvegarde (corruption, copie de secours,
  migration v1→v2), commandes, réglages, accessibilité de chaque étage (clés, leviers, téléporteurs),
  Abîme, et **parties complètes jouées par un bot** avec plusieurs compositions d’équipe.
- **Parcours navigateur** (Playwright, `npm run e2e`) sur le build de production : création, ville, achat,
  descente, déplacements, combat, carte, fiche, sauvegarde + rechargement, partie entière jouée par le bot
  dans l’application réelle, Abîme, et version mobile (pas de défilement horizontal, pavé tactile).
- **Sauvegarde** versionnée (v2), somme de contrôle, copie de secours automatique, assainissement des
  données, 3 emplacements, sauvegarde auto (changement d’étage, autels, ville, toutes les minutes, fermeture).
- **Perf mobile** : géométrie fusionnée par matériau, textures procédurales mises en cache, 3 niveaux de
  qualité (auto selon l’appareil), rendu 3D coupé hors du donjon.
- **CI GitHub Actions** : types, lint, tests, build, parcours navigateur ; déploiement GitHub Pages si tout est vert.

## Développer

```bash
npm ci
npm run dev        # http://localhost:5173
npm run ci         # tout ce que vérifie la CI
```

## Illustrations

Le jeu peint lui-même ses fonds, ses monstres et ses médaillons. Des illustrations plus riches peuvent
être générées avec Codex : `./art/tout.sh` (ou `./art/generer.sh title`). Les images arrivent dans
`src/assets/art/` et remplacent automatiquement les versions procédurales.
