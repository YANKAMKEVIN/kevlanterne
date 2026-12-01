# Lanterne Noire — Les Profondeurs de Morne

Dungeon crawler en vue subjective, case par case, pour une **Compagnie de quatre héros**.
Sous le village minier de Morne, la Lanterne Noire s’est éteinte : ses quatre mèches ont été
emportées par les gardiens des profondeurs. Descendez les **12 étages dessinés à la main**,
rallumez la Lanterne… puis plongez dans **l’Abîme**, sans fond.

Jouable au clavier, à la manette, à la souris et au doigt (téléphone, tablette). Tout est en français.

## Premiers pas (version 1.2)

- **Accueil à un seul bouton**, sous le pouce (à 75 % de la hauteur) : « Jouer » pour un nouveau joueur,
  « Continuer » ensuite. « Nouvelle partie » (emplacement, création de la Compagnie, prologue), « Charger » et
  « Options » restent là, en boutons discrets.
- **« Jouer » mène au Puits en un toucher** : la Compagnie proposée par défaut (Lame, Gardien, Lumen,
  Arcaniste), difficulté normale, premier emplacement libre, entrée du premier étage.
- **Premier pas guidé** : une main fantôme désigne ▲ (ou ↻ si un mur barre la route), la commande s’éclaire et
  le reste s’assombrit. On touche « à travers » la main. Le guidage s’arrête au premier pas et ne revient
  plus (drapeau gardé dans la sauvegarde, v3).
- **Fin de combat** : huit titres de victoire qui changent d’un combat à l’autre (un titre propre aux
  gardiens), une phrase qui nomme la performance (ennemis, tours, héros à terre, embuscade), les gains, puis
  la prochaine récompense en dernier, chaque élément arrivant 0,3 s après le précédent (aucun délai en
  mouvement réduit). Défaite courte : qui restait debout et pourquoi, puis « Retour à Morne » en un toucher.
- **Lisibilité** : textes à 4,5:1 au moins (mesuré dans le navigateur), chiffres des barres en gras à contour
  sombre, repères de la carte en formes distinctes (■ coffre, ● fontaine, ◆ autel, ◎ passage), rareté
  signée (◆ à ◆◆◆, ★), bon et mauvais du journal distincts pour les daltoniens (ΔE ≥ 10).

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

| Action | Clavier | Manette | Tactile |
|---|---|---|---|
| Avancer / reculer | Z·W / S, ↑ / ↓ | croix ou stick ↑ / ↓ | ▲ ▼ ou glisser vers le haut / bas |
| Pivoter | Q / E, ← / → | croix ou stick ← / → | ↺ ↻ ou glisser à gauche / droite |
| Pas de côté | A / D | LB / RB | ◀ ▶ |
| Fouiller (murs secrets, notes) | Espace | A | Fouiller |
| Carte · Équipe · Huile · Menu | M · I · L · Échap | Y · Select · X · Start | boutons à gauche |
| Combat : ordres automatiques du tour | R | LT / RT | Auto |
| Menus, Morne, combat | Tab / Maj+Tab pour parcourir, Entrée ou Espace pour valider, Échap pour fermer ou annuler | croix ou stick vers le bouton voisin à l’écran, A pour valider, B pour fermer ou annuler, ← / → règlent curseurs et listes | toucher |

## Qualité

- TypeScript strict, modules courts (règle ESLint : 400 lignes max par fichier) : `src/core` (règles pures,
  sans DOM), `src/data`, `src/render` (Three.js), `src/ui`, `src/game`, `src/audio`.
- **Tests** (Vitest, ~390) : RNG, héros, chaque compétence de chaque classe, objets et consommables, combat
  (bouclier, rage des gardiens, fuite), IA des monstres (rangs, provocation, soigneurs), exploration et
  déplacement sur la grille (marche au hasard sur les 12 étages), ville, sauvegarde (corruption, troncature,
  stockage plein ou interdit, copie de secours, migrations v1→v2→v3), commandes, réglages, accessibilité de chaque
  étage, Abîme, rendu (cache des ressources GPU, lumières proches, densité de pixels), qualité adaptative,
  interfaces dans un vrai DOM (chaque lieu de Morne, pause, options, notes, prologue, marchand, fiche d’équipe),
  premier pas guidé (`tests/guide.test.ts`, migration v2→v3 comprise), cartes de résultat (`tests/praise.test.ts`),
  palette (contrastes et simulation de daltonisme, `tests/palette.test.ts`), accueil et main fantôme dans un DOM
  (`tests/grilleUi.test.ts`), et **parties complètes jouées par un bot** avec plusieurs compositions d’équipe.
- **Parcours navigateur** (Playwright, `npm run e2e`, Chromium + SwiftShader) sur le build de production :
  création, ville, achat, descente, déplacements, combat, carte, fiche, sauvegarde + rechargement, partie
  entière jouée par le bot dans l’application réelle, Abîme ; rendu WebGL vérifié sur l’image, pause quand
  l’onglet est caché, sauvegarde corrompue, localStorage interdit ; mobile : balayages tactiles, pavé,
  carte/fiche/menu sans défilement horizontal ; **régression visuelle** de six écrans comparés aux captures de
  `e2e/ref/` (`E2E_UPDATE_REF=1` les réécrit après un changement voulu) ; **mesures de perf** (temps d’image,
  mémoire GPU stable sur deux passages des 12 étages, dans `e2e/out/perf.json`). `E2E_PORT` choisit le port,
  `E2E_ONLY=checks` lance seulement les vérifications ciblées. **Grille top 10** (`e2e/grille.mjs`,
  `E2E_ONLY=grille`, téléphone 412 × 915 puis 360 × 640) : bouton d’action d’au moins 240 × 52 px centré entre 72
  et 79 % de la hauteur, au plus 2 touchers avant de jouer, premier pas en moins de 10 s en touchant sous la main,
  main disparue ensuite et pour de bon, textes à 4,5:1, cibles d’au moins 44 px (accueil, Puits, combat), carte de
  victoire en file toutes les 0,3 s.
- **Sauvegarde** versionnée (v3), somme de contrôle, copie de secours automatique, assainissement des
  données, 3 emplacements, sauvegarde auto (changement d’étage, autels, ville, toutes les minutes, fermeture,
  onglet caché) ; lecture sûre même si le stockage est interdit.
- **Perf mobile** : géométrie fusionnée par matériau, matériaux et textures partagés (aucune fuite GPU d’un
  étage à l’autre), boucle de rendu sans allocation, densité de pixels plafonnée (1,5 en « auto » tactile),
  3 niveaux de qualité, rendu 3D coupé hors du donjon et quand l’onglet est caché. En qualité « Automatique »,
  si les images ralentissent durablement (plus de 70 % au-delà de 28 ms), le jeu baisse d’un palier au premier
  moment calme et prévient le joueur ; un choix manuel n’est jamais modifié.
- **Accessibilité** : jouable entièrement au clavier (fenêtres qui prennent le focus et le rendent, Tab
  piégé dans la fenêtre ouverte, Échap qui ne ferme que celle du dessus, combat où le focus suit les ordres
  et les cibles, contour visible à la navigation clavier) ; sur écran tactile, aucune cible sous 44 px.
  Vérifié par `tests/a11y.test.ts` et par une partie menée au clavier seul dans le navigateur (`e2e/a11y.mjs`,
  `E2E_ONLY=a11y`). **Manette** (disposition standard, `src/game/gamepad.ts` et `padNav.ts`) : chaque bouton
  rejoue la touche du clavier équivalente, donc les mêmes règles partout ; dans les menus, la croix va au
  contrôle voisin à l’écran. Vérifié par `tests/gamepad.test.ts` et par une partie menée à la manette seule,
  manette simulée (`e2e/manette.mjs`, `E2E_ONLY=manette`).
- **CI GitHub Actions** : types, lint, tests, build, parcours navigateur ; déploiement GitHub Pages si tout est vert.

## À décider par Kevin

- Départ rapide : « Jouer » saute la création et le prologue (toujours accessibles par « Nouvelle partie »).
  Faut-il montrer le prologue au premier retour à Morne ?
- Nom public, icône et fiche store (propositions dans la PR de la version 1.2).

- Mémoriser entre deux sessions la baisse de qualité décidée par le mode Automatique (aujourd’hui, chaque
  lancement repart du palier choisi).
- Tirage de la forge : recharger la partie permet de relancer un tirage ; le figer serait un changement de règle.
- Afficher les boutons de la manette dans l’aide du menu Halte (texte du jeu, aujourd’hui seul le clavier y figure).

## Appli Android

APK installable (Capacitor), plein écran, icône et écran de démarrage tirés du décor de l’écran titre (l’équipe et sa lanterne au pied de l’escalier). L’APK se télécharge depuis le téléphone : <https://github.com/yankamkevin/kevlanterne/releases/latest/download/kevlanterne.apk> (l’ouvrir, puis autoriser l’installation).

- Bouton retour, comme Échap : une fenêtre ouverte se referme, un récit passe à sa fin, à Morne ou dans le Puits il ouvre la pause, en combat il annule l’ordre en cours ; à la création de l’équipe il revient au titre ; au titre, il quitte l’appli.
- Quand l’appli passe derrière, la partie est enregistrée, le son se coupe et la pause attend au retour.
- Tout est embarqué, polices comprises : l’appli marche hors ligne.

La CI (`.github/workflows/android.yml`) construit l’APK, le fait jouer au doigt sur un émulateur Android (`e2e/android.mjs` : emplacement, création de l’équipe, prologue, Morne, Puits, pavé tactile, combat, pause, arrière-plan, paysage) puis le publie dans les Releases à chaque fusion. Signature : secrets `ANDROID_KEYSTORE_BASE64` et `ANDROID_KEYSTORE_PASSWORD`, créés par `bash mobile/creer-cle.sh`.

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
