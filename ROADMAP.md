# SILO — Feuille de route d’évolution radicale (Handoff pour Astra)

Ce document décrit le socle fondamental qui vient d’être livré (**Phase 1**) ainsi que les chantiers suivants, ordonnés par rapport valeur / risque technique, avec les fichiers à toucher et les invariants critiques du projet.

---

## Phase 1 — Livrée : Macro-topologies & Sculpture urbaine déterministe

Les deux fondations les plus structurantes du moteur urbain sont en place et testées :

### 1. Moteur de Macro-topologies (`src/world/topology.ts`)
Quatre morphologies urbaines pilotées par `state.topology` (synchronisé dans l’URL et l’Atlas) :
- **`grid`** *(défaut)* : comportement historique strictement inchangé (déterminisme bit-à-bit préservé sur toutes les graines existantes).
- **`radial`** *(Citadelle radiale)* : acropole centrale surélevée, deux boulevards circulaires concentriques, douve circulaire navigable (avec `riverPath` bouclé pour les barges), axes cardinaux/diagonaux et ponts-portes monumentaux.
- **`arcology`** *(Arcologie · Strates)* : trame orthogonale en canyon + **3 mégapodiums aériens sur pilotis** (`buildArcologyStrata`), passerelles aériennes (`skybridges`), jardins suspendus et **seconde strate de bâtiments cliquables en altitude** (avec `walkPads`, obstacles et drone pads).
- **`archipelago`** *(Archipel · Viaducs)* : 5 îles escarpées séparées par des chenaux navigables, reliées par des **viaducs monumentaux sur piles** dont les plus longs portent des **pavillons habités en encorbellement** (type *Ponte Vecchio*), praticables en mode Marche.
- **Scènes galerie** : `citadel`, `arcology`, `archipelago` ajoutées dans `src/ui/gallery.ts`.

### 2. Couche d’éditions & Sculpture directe (`src/world/edits.ts`, `src/ui/sculpt.ts`)
SILO n’est plus seulement contemplatif : chaque ville est directement sculptable sans perdre le déterminisme :
- **Mode Sculpture** (raccourci `E` ou dossier *EXPLORER → SCULPTER LA VILLE*) :
  - Pinceaux `1×1` ou `3×3` avec curseur 3D sur la grille (ray-march exact sur la carte de hauteurs `pickGridCell`) : *Élever*, *Canal/Creuser*, *Route*, *Centre*, *Industrie*, *Parc*.
  - Pile **Undo / Redo** (`Ctrl+Z` / `Ctrl+Y` / `Cmd+Shift+Z`) via `EditHistory`.
- **Mutations directes depuis la fiche bâtiment (`#bcard`)** :
  - Clic sur un bâtiment → boutons `↻ STYLE`, `+2 ÉT.`, `-2 ÉT.`, `★ MONUMENT` (couronne + flèche), `♣ PARC` (démolition en bosquet), `↺ RÀZ`.
- **Sérialisation URL compacte (`edits=...`)** : toutes les retouches sont encodées de façon canonique et bornée dans `state.edits`, donc partageables par lien et conservées dans l’Atlas.

---

## Phase 2 — Coupe architecturale interactive et export SVG

- **Explorer → Coupe** règle l’axe X, Y ou Z, la position du plan et le côté conservé. Ces réglages suivent les liens et l’Atlas.
- `sectionCut.ts` active la découpe locale des matériaux, y compris les ombres. `sectionGeometry.ts` calcule le poché et les hachures sur le CPU à partir des maillages existants. Les surfaces minces ouvertes de la coque donnent un trait de coupe. La coupe désactive l’occlusion ambiante Studio et le reflet miroir de l’eau tant qu’elle est active.
- **Créer → Exporter SVG · Vue** projette la caméra active. Une grille de profondeur masque les traits occultés avant de les écrire dans les groupes terrain, bâtiments, annotations et coupe. Le SVG contient des tracés vectoriels, sans image incorporée.
- Les tests couvrent l’axe, le sens, la conservation des vides, l’occultation et le partage. Le parcours Playwright est dans `e2e/section.spec.ts`.

---

## Phase 3 — Intérieurs vitrés, surfaces mouillées et mode maquette

- **Atmos → Intérieurs vitrés** calcule la parallaxe sur les façades en verre, à partir des normales et des étages existants. Les stores et l’éclairage chaud ou froid varient par pièce. L’heure et les pannes de courant commandent les luminaires.
- **Atmos → Surfaces mouillées** utilise un attribut de sommet pour distinguer les chaussées du reste du terrain. Sous la pluie, les routes et les surfaces horizontales des bâtiments reçoivent des flaques procédurales, avec des reflets stylisés du ciel et des néons. L’effet est suspendu sous la coque.
- **PRINT → Mode maquette** déplace la bande nette dans une vue unique hors mode Marche. Le flou et le grade partagent la même passe plein écran. Le flou ne crée pas de tampon de profondeur dédié.
- Les effets de surface sont activés par défaut en rendu couleur et suspendus en mode Encre et pendant le chantier. Les réglages suivent l’URL et l’Atlas. Les tests vérifient les matériaux, la sérialisation et le rendu WebGL avec une coupe active.

---

## Phase 4 — Chronologie vivante `1850 → 2150`

- **Modèle d’époque (`src/core/era.ts`)** : `state.era` vaut 0 (ville actuelle complète) ou une année entière de 1850 à 2150. Elle suit l’URL (`era=`) et l’Atlas. Les années viennent de canaux RNG dédiés (`era:*`), donc la ville générée reste identique bit à bit, chronologie active ou non.
- **Années par couche** : chaque parcelle reçoit une date de lotissement selon son quartier (faubourgs dès 1852, industrie 1874–1962, quartiers mixtes 1902–2045, centre 1948–2088). Ses volumes suivent avec 0 à 11 ans d’écart. Les infrastructures ont des dates fixes (`LAYER_YEAR`) : port 1866, ponts 1886, viaducs 1898, monorail 1958, métro 1968, néons 2004, drones 2016, arcologies à partir de 2040, montée des eaux dès 2088, coque SILO en 2112. Les ruines antiques précèdent la ville. La fiche bâtiment affiche la même année.
- **Rendu sans régénération** : `GeoBuckets` écrit un attribut `aEra` par sommet. Le shader de `construction.ts` enterre ce qui n’est pas né et fait monter chaque volume en 7 ans (`ERA_RISE`), avec un seul uniforme `uEra`. Les traits encre reçoivent la naissance de leur volume (`edgeTags` dans `city.ts`, puis `jitterLineGeometry`). Le sommet partagé le plus tardif l’emporte.
- **Côté CPU** : marche (pads et obstacles datés), fiche bâtiment, fumée des cheminées, grues, train, navette du métro, trafic, drones, néons, zeppelin (1910–1937, puis à partir de 2034), crue et coque. La coupe, l’affiche A3 et les exports SVG, GLB et STL ignorent ce qui n’est pas construit (`setGeometryEra` dans `sectionGeometry.ts`).
- **Interface** : dossier *CHRONOLOGIE* (interrupteur, curseur d’année, défilement, vidéo) et touche `T`. Un tampon d’année et de période s’affiche en haut de l’écran.
- **Vidéo** : *FILMER LA CHRONOLOGIE* enregistre le défilement 1850 → 2150 en 24 s, avec l’année incrustée. `exportWebm.ts` accepte une incrustation par image dessinée dans un canvas 2D. Le fichier s’appelle `<ville>-<graine>-1850-2150.webm`.
- **Tests** : `src/core/era.test.ts`, `src/world/era.test.ts` (déterminisme, arêtes, marche, export) et `src/ui/url.test.ts`. Le parcours Playwright est dans `e2e/era.spec.ts`.
- **Limites connues** : pendant le défilement, la coupe garde l’année du début et se met à jour à l’arrêt. Les étiquettes de quartier restent visibles en 1850. Les fondations d’une parcelle apparaissent à sa date de lotissement, avant ses bâtiments.

---

## Livraisons et suite (phases 5 à 7)

### Phase 5 — Livrée : Interface Studio, Palette `⌘K` & Comparaison A↔B

- **Dock Studio (`src/ui/studioHud.ts`)** : barre flottante basse à cinq onglets (*Explorer · Composer · Temps · Caméra · Tirages*), repliée par défaut. Les topologies ont des mini-cartes procédurales, les sept palettes montrent leurs quatre tons réels et les ambiances viennent de `looks.ts`. Les commandes principales de marche, sculpture, chronologie, caméra, Atlas, variantes et exports réutilisent les handlers des phases 1 à 4.
- **Mode Expert** : `lil-gui` reste entièrement monté et devient visible avec le bouton *Expert*. Le paramètre `debug` l’ouvre aussi afin de préserver les anciens parcours de test et les outils de diagnostic.
- **Palette locale `⌘K` (`src/ui/commandPalette.ts`)** : recherche clavier dans les actions, scènes, styles architecturaux, palettes, ambiances, topologies et vues. Le parseur FR/EN fonctionne par lexiques normalisés, sans appel réseau ni nouvelle dépendance. Par exemple, *« arcologie sous la pluie la nuit encre rouge »* règle la topologie, le ciel, la pluie, la palette, le filaire, le papier et le grade PRINT puis emprunte le chemin normal de régénération/synchronisation URL.
- **Comparaison A↔B** : *Tirages → Comparer A/B* capture temporairement la variante A, dérive B avec la même graine et superpose A à la scène B derrière un rideau vertical accessible au clavier. La capture est libérée à la fermeture ; aucune seconde scène, passe de post-traitement ou cible WebGL permanente n’est créée.
- **Accessibilité et adaptation** : cibles tactiles, états `aria-pressed`, focus visible, dialogue de commandes, échappement, réduction des mouvements et disposition mobile sont inclus. Les tests unitaires du parseur sont dans `src/ui/commandPalette.test.ts` et le parcours Studio dans `e2e/studio.spec.ts`.
- **Validation Mac (28 novembre 2026)** : lint et typecheck passent ; les 135 tests Vitest passent avec un plafond de 15 s pour les générations lourdes ; le build Vite passe ; les 29 scénarios Playwright sont passés sur la campagne complète puis les reprises ciblées (dont chronologie, coupe/SVG, Atlas, GLB/STL, surfaces et Studio). Le seuil historique de 5 s de `npm run test` reste parfois trop court sur ce Mac pour `world/explore` ou `world/edits`, sans échec d’assertion ; la campagne validée a utilisé `vitest --testTimeout=15000` sans modifier ce seuil du projet.
- **Limites connues** : A est une image du cadrage au moment de la comparaison ; caméra et cadrage restent donc volontairement bloqués derrière le rideau jusqu’à sa fermeture. La comparaison porte sur deux valeurs de `variant` consécutives et conserve B à la fermeture. Le parseur est intentionnellement borné à un vocabulaire FR/EN explicite : il n’essaie pas de deviner une consigne inconnue.

---

### Phase 6 — Livrée : audio 3D, vol FPV, cabines et événements urbains

- **Audio 3D** (`src/audio/ambient.ts`). *Caméra → Audio 3D* active un contexte Web Audio avec neuf voix HRTF au maximum. L’écouteur suit la caméra active. Les sons synthétisés localement proviennent des quais, du wagon de tête, des néons et des places. Le grondement varie avec la vitesse radiale du train par rapport à la caméra. En mode Marche, un convolveur ajoute la réverbération de rue. Le son reste facultatif et le réglage `sound` suit les liens.
- **Caméras immersives** (`src/ui/drone.ts`). Les modes *Vol FPV*, *Cabine du train* et *Cabine de barge* sont accessibles depuis *Caméra* et `⌘K`. Le drone répond à ZQSD/WASD, aux flèches ou au glisser pour viser, à Espace et X pour l’altitude, et à Maj pour accélérer. Des commandes tactiles sont disponibles sur écran tactile. Le drone freine avec inertie et glisse le long des obstacles. La préférence de mouvement réduit désactive le tangage et le roulis liés au pilotage. Échap ou *Quitter* rend la vue orbitale. Les cabines suivent la tête du train ou la première barge visible dès que l’époque et la ville les rendent disponibles.
- **Événements** (`src/render/events.ts`, `traffic.ts`, `life.ts`). L’onglet *Temps* donne accès au marché, à la crue et à la panne ainsi qu’au mode automatique. La panne part du quartier industriel quand il existe, s’étend par distance et coupe l’émission des matériaux et des néons, ainsi que leur bourdonnement. La montée des eaux immobilise les voitures des axes submergés. Elles repartent à la décrue. Les jours de marché, les places construites se remplissent, les piétons convergent sur les rues proches et les barges rejoignent les points accessibles sur leur chenal.
- **Périmètre technique**. Les collisions du drone réutilisent les volumes simplifiés de la marche, le relief, les tabliers et la surface de l’eau. Les quartiers électriques sont délimités par proximité de leur centre. Les cabines sont des points de vue temporaires. Les comportements s’appuient sur les données générées par la graine et les ressources de rendu existantes. En cabine de barge, l’eau et la vie sont rendues temporairement en mode Encre.
- **Validation sur Mac Apple Silicon**. ESLint, TypeScript et les builds web et mono-fichier passent. Vitest passe avec 141 tests et un délai de 15 s après expiration du seuil de 5 s sur le test historique des variantes. Les 31 parcours Playwright passent en Chromium headless, dont les deux scénarios de la phase 6. La validation audio couvre l’activation du graphe HRTF, le déplacement de l’écouteur et la réverbération en mode Marche.

---

### Phase 7 — Livrée : grandes grilles et import de carte réelle

- **Explorer → Taille de la grille** propose 44 × 44, 64 × 64 et 88 × 88. Les liens historiques ouvrent la grille de 44 cellules. Les grandes grilles regroupent les voxels de terrain par hauteur et revêtement dans des `InstancedMesh`. Les coupes et le SVG parcourent leurs transformations ; les exports GLB et STL déplient les instances à la demande.
- **Génération**. Un Web Worker exécute `CityGenerator` et transfère les tampons des géométries (positions, normales, couleurs, indices, croissance, époque) ainsi que les matrices d’instances. Les traits visibles et cachés partagent leurs géométries. Le thread principal installe le résultat et rattache les matériaux, les libellés et les animations. Une nouvelle demande annule la précédente. L’artefact embarque le worker et dispose d’un repli synchrone si l’hôte bloque son lancement.
- **Explorer → Carte réelle → Importer un GeoJSON** accepte un extrait local WGS84 avec attributs OSM, directement dans les propriétés ou sous `tags`. Les lignes et polygones simples ou multiples alimentent les routes, l’eau et les emprises. La projection conserve les proportions locales et oriente le nord en haut. La taille se choisit avant l’import. Le lien et l’Atlas conservent la grille projetée et les retouches.
- **Limites**. La résolution est celle de la grille choisie ; les petites emprises peuvent disparaître. Les bâtiments restent des interprétations architecturales de SILO. Les extraits sont limités à 4 Mo et 100 000 coordonnées. L’import fonctionne hors ligne sur les trois cibles. La requête Overpass facultative n’est pas intégrée. Le premier envoi des géométries au GPU et les exports restent tributaires du volume de la ville.
- **Validation sur Mac Apple Silicon**. ESLint, TypeScript, build web et build mono-fichier passent. Les 32 parcours Playwright passent en Chrome headless avec Metal. Ils couvrent le passage de 64 à 88, le rejet d’un fichier invalide, l’import GeoJSON et le rechargement du lien. Les 144 tests unitaires sont validés ; sur la dernière campagne, le test historique des variantes a dépassé 120 s sous charge et a passé en relance isolée. L’artefact ouvert depuis le disque a généré une ville de 88 × 88 avec son worker et une ville de 44 × 44 avec le worker bloqué, sans requête HTTP dans les deux cas.

---

### Phase 8 — Livrée : parcours caméra partageables et mesure locale

Dans **Caméra → Parcours caméra**, enregistrer deux ou trois cadrages orbitaux. Chaque bouton permet ensuite de remplacer son cadrage. La durée est réglable de 2 à 120 secondes (12 par défaut). **Lire** rejoue le trajet ; le curseur **Position** permet de retrouver un instant précis au dixième de seconde. Le trajet suit le lien de partage (`path`) et les villes enregistrées dans l’Atlas. Changer de variante conserve les cadrages.

La caméra interpole la cible, le zoom et les angles à partir du temps écoulé. L’azimut suit le chemin le plus court. Avec trois cadrages, le deuxième tombe exactement à mi-parcours. Une manipulation orbitale ou une régénération interrompt la lecture.

À la fin de la lecture, le Studio affiche le 95ᵉ percentile du temps entre images et les maxima de triangles et d’appels de dessin par image. La résolution adaptative est suspendue pendant le trajet. Le temps mesuré comprend l’ordonnancement du navigateur et le travail de rendu. Pour reproduire le parcours local sur Mac, lancer `npm run e2e -- e2e/camera-path.spec.ts` avec Chrome installé. Le scénario utilise Metal en mode headless, la graine PORT8, une grille de 88 × 88, deux variantes et une fenêtre de 1 280 × 600.

**Validation sur Mac Apple Silicon**. Lint, typecheck, 145 tests unitaires et builds web et mono-fichier passent. Les deux parcours Playwright ciblés (caméra et Studio) passent. Le test caméra efface le parcours puis le restaure depuis l’Atlas, recharge le lien et vérifie le même cadrage à 6 s sur les deux variantes. Sur une exécution locale de 12 s par variante, le p95 atteint 52,5 ms et 52,7 ms, avec respectivement 543 440 et 534 646 triangles au maximum et 86 et 85 appels de dessin au maximum. Ces valeurs constituent la référence initiale du parcours.

**Optimisation du terrain en 64 × 64 et 88 × 88.** Quand les quatre voisins couvrent les flancs d’une cellule, le rendu dessine seulement son dessus et son dessous. Les bords de carte, les marches et les ouvertures du métro gardent leurs faces exposées. Les coupes et les exports utilisent toujours les voxels complets.

Sur le même Mac et le parcours PORT8 ci-dessus, le p95 avant modification était de 45,4 et 62,7 ms (variantes 0 et 1). Deux passages après modification donnent 29,3 et 45,3 ms, puis 41,5 et 58,4 ms. Le pic baisse d’environ 46 600 triangles par variante, avec 30 appels de dessin supplémentaires. Ces mesures concernent ce parcours et cette machine. Le découpage des bâtiments en tuiles et les niveaux de détail à distance restent des pistes distinctes.

---

## Ouverture maquette

Sans ville dans l’URL, SILO ouvre sur **Iron Quay**, un archipel en lumière rasante. **Autre maquette** parcourt cinq compositions déterministes. Le cartouche indique le nom de la ville, sa topologie, sa graine et l’heure ou l’année affichée. Le bouton **Plan** donne accès à la minicarte.

La scène se dévoile en 1,5 s avec la pousse existante du terrain et des bâtiments. Une interaction termine l’animation et la préférence de mouvement réduit affiche directement la ville. Le réglage **Socle maquette**, dans **Composer**, suit les liens de partage. Le socle compte un seul mesh et l’ombre de contact est approximée par sommet, sans passe d’occlusion supplémentaire. Le socle s’efface en coupe, en mode Encre et sous la coque.

---

## Studio, planche A3 et chronique

- **Composer → Coupe 3D** donne accès aux axes, au déplacement du plan et à l’inversion. Le réglage rejoint les liens de partage et reste accessible dans le pupitre Expert.
- **Explorer → Scènes de la galerie** charge les compositions existantes. Les cinq onglets du dock ont chacun une icône distincte.
- **Tirages → Atelier A3** ouvre un aperçu de la planche avec vue, plan, coupe et légende. Le téléchargement PNG utilise cette même planche en 3508 × 4961 px.
- Les boutons des panneaux portent un pictogramme au trait. Les gestes évidents du parcours caméra (enregistrer ou remplacer les points 1 à 3, lire, arrêter, effacer) et l’inversion de la coupe sont des boutons-icônes, dont le libellé reste le nom accessible et l’infobulle. Les formats PNG, SVG, GLB et STL gardent leur seul nom. Le champ Durée et la ligne de chronologie s’alignent sur la hauteur des boutons. Les vignettes Citadelle, Arcologie et Archipel montrent une seule composition au lieu d’un motif répété.
- La chronologie affiche le dernier jalon atteint, en français ou en anglais, dans le tampon de la ville et dans sa vidéo WebM. Elle utilise l’année du premier bâtiment et les dates des infrastructures présentes dans la ville générée.

Quand le son est activé, un coup de sculpture qui modifie la ville produit un bref son de contact. Pendant la lecture de la chronologie, une note distincte signale le passage d’un jalon. Le déplacement manuel du curseur reste silencieux.

---

### Carte postale vidéo

Dans **Caméra**, enregistrer au moins deux cadrages et choisir la durée du parcours. **Tirages → Carte postale vidéo** filme ce parcours en WebM, de 1850 à 2150, avec l’année et le jalon de la ville en incrustation. La caméra et l’année suivent le même temps écoulé. La fin de l’export, le bouton **Annuler** et la touche **Échap** rendent le cadrage et l’année de départ. Le navigateur doit prendre en charge l’enregistrement WebM.

Le parcours automatisé sur Mac filme quatre secondes dans Chrome. Il vérifie le mouvement de caméra, le changement d’année, l’absence de téléchargement après Échap et la production d’un fichier WebM après une prise complète. Dans les deux cas, il contrôle le cadrage, l’année et le lien partagé.

### Cartes réelles embarquées

**Explorer → Scènes de la galerie → Cartes réelles** propose Paris, autour de l’île de la Cité, et Amsterdam, autour de la ceinture des canaux. Chaque extrait embarque une grille de 88 × 88 cellules avec l’eau, la voirie et les emprises bâties. SILO génère les volumes à partir de ces emprises. La grille simplifie les contours et ne conserve ni les hauteurs réelles ni les ponts qui se superposent à l’eau.

Le lien partagé contient la grille dans le paramètre `map`. Une fois SILO chargé, l’ouverture des scènes et leur partage fonctionnent sans service de cartes distant. Le crédit apparaît dans la scène et dans les tirages PNG et A3.

Les rasters de [galleryMaps.ts](src/ui/galleryMaps.ts) sont dérivés de données © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), sous licence [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Les extraits ont été téléchargés le 2 décembre 2026. Pour Paris, la géométrie de la Seine provient de la [relation 2191006](https://www.openstreetmap.org/relation/2191006). Les voies principales et locales, hors tunnels, les polygones d’eau et les emprises bâties simples ont été découpés aux limites des extraits, puis convertis avec l’importeur GeoJSON de SILO.

- [Extrait de Paris](https://api.openstreetmap.org/api/0.6/map?bbox=2.3408,48.8517,2.3553,48.8586)
- [Extrait d’Amsterdam](https://api.openstreetmap.org/api/0.6/map?bbox=4.8845,52.3640,4.8990,52.3710)

Sur le Mac, le parcours Chrome sans interface a chargé les deux scènes en bloquant les requêtes externes. Il a retrouvé la grille et son crédit après rechargement du lien, puis vérifié le retrait de la carte. Les parcours d’import GeoJSON et de tirage A3 passent également.

---

## Invariants techniques & pièges à connaître pour Astra

1. **Déterminisme `grid` + `edits === ''`** : `src/world/city.test.ts` et `e2e/app.spec.ts` vérifient qu’une même graine produit exactement les mêmes structures. Ne jamais consommer les RNG (`rTer`, `rRoad`, `rZone`, `rPar`, `rArch`) différemment pour le mode `grid` par défaut.
2. **Fusion de géométries (`mergeCompatible`)** : toujours passer par `GeoBuckets` / `mergeCompatible` (`src/architecture/builder.ts`) quand on mélange `BoxGeometry`/`CylinderGeometry` (indexées) et `IcosahedronGeometry` (non indexée), sinon `mergeGeometries` renvoie `null`.
3. **Shaders `onBeforeCompile`** : `MaterialKit` chaîne `applyTone` (`src/render/palettes.ts`) puis `installGrowth` (`src/render/construction.ts`). Toute nouvelle injection shader (coupe architecturale, interior mapping, pluie) **doit** préserver l’ancien `onBeforeCompile` et concaténer `customProgramCacheKey`.
4. **Budget VRAM & rendu** : la machine de dev a 8 Go de VRAM souvent partagés avec le compositeur ; garder les nouvelles passes post-traitement optionnelles ou très légères (1 pass full-screen max), et respecter `sceneKit.adapt(raw)` dans `src/render/sceneSetup.ts`.
5. **Triple cible de distribution** :
   - Web (`npm run build`)
   - Desktop Electron (`npm run electron:build:linux`)
   - Artefact mono-fichier Claude (`npm run build:artifact` — aucune dépendance réseau obligatoire ; les téléchargements binaires passent par `src/ui/download.ts` + `src/ui/zip.ts`).
6. **Commandes de validation avant tout commit / handoff** :
   ```bash
   npm run lint && npm run typecheck && npm run test && npm run build
   # Et pour les parcours navigateur complets :
   npm run e2e
   ```
