# Loto · thème « Nouvel An » — plan d'implémentation

Spécification : [`01-fonctionnel.md`](01-fonctionnel.md). Règles RG-25 à RG-40 :
[`../halloween-loto-board/01-fonctionnel.md`](../halloween-loto-board/01-fonctionnel.md).

**Référence visuelle : `maquettes/sources/*.dc.html`** (CSS, SVG, keyframes, logique). Dans ces
fichiers, quand une règle CSS est déclarée deux fois, **la dernière gagne** : les premières sont
des restes d'Halloween (`.moon`, `.witch`, `.spider`, `.web`…), ne les copier que si elles sont
utilisées. `maquettes/preview/*.html` est une exportation figée où des `{{…}}` et des personnages
manquent : ne pas s'y fier pour les dynamiques. Le rendu complet est le
[canvas jouable](https://claude.ai/artifact/FK1m1qwxTzaSddqjDZzQfx).

Chemins abrégés : `WEB` = `src/Website/src/app`, `BO` = `src/BackOffice/src/app`,
`API` = `src/Backend`.

## Décisions

| Sujet | Décision | Pourquoi |
|---|---|---|
| Valeur | `NewYear = 2` dans l'enum ; chaîne JSON `"NewYear"` | La colonne est un `int`, l'analyse de la chaîne existe déjà |
| Migration EF | **Aucune** | Ni colonne, ni défaut, ni contrainte ne changent |
| Logique | Deux classes de base extraites d'Halloween (`ThemedLotoBoard`, `ThemedTodayBanner`) | Une seule logique de moments, de mode calme et de pause ; les tests Halloween servent de filet |
| Gabarits HTML | Un par thème | Les décors y sont trop mêlés au contenu |
| CSS tableau | Couche `.hw.ny` / `.fx.fx-ny` par-dessus `halloween-theme.scss` | Même mise en page, comme dans la maquette ; aucune règle Halloween à modifier |
| `HalloweenPreferences`, `HalloweenFx`, `TodayBannerHalloweenMotionService` | Réutilisés, **non renommés** | Renommer toucherait une dizaine de fichiers sans effet visible |
| Année | `eventYear(event)` : `parisDay(event.dateStart).slice(0, 4)` | `dateStart` est déjà dans `/asso-events/{id}`, le flux SSE et `/asso-events/today` |
| `eventIdentity` | Code inchangé : `NewYear` donne `'loto'` | Repli le plus sobre, sans scène inventée (NA-06) |
| Chargement | Dans le bundle initial, **pas de chargement différé** | Référence mesurée le 1er janvier : 1,86 Mo brut, erreur à 3 Mo. Un morceau différé qui échoue sur le réseau de la salle laisserait un tableau vide. `@defer` serait sans effet : `FeatureModule` importe tout statiquement. Plafond : **+150 Ko brut** (RG-37) |
| Styles | Globaux, via `styles.scss` | Le budget `anyComponentStyle` échoue à 8 Ko |

### Endroits qui testent `'Halloween'`

| Endroit | Action |
|---|---|
| `WEB/shared/models/vpdEvent.model.ts`, `today-event.model.ts`, `BO/shared/models/vpdEvent.model.ts` | Ajouter `'NewYear'` à l'union |
| `WEB/feature/tableau/tableau.component.{ts,html}` | Nouvelle branche |
| `WEB/core/layouts/today-banner/today-banner.component.{ts,html}` | Nouvelle branche |
| `BO/shared/components/dialogs/create-update-event-dialog/` | Option et aide |
| `WEB/shared/events/event-identity.ts` et ses consommateurs (`agenda-liste`, `agenda-calendrier`, `featured-event`, `event-detail`, `home/…/vpd-event-sections`) | **Ne rien changer**, verrouiller par des tests |
| Annonce des photos d'Halloween (`today-banner-state.ts`) | Ne rien changer : expirée depuis le 9 novembre 2026 |

## Préparer l'environnement

```bash
cd /home/user/Vole-Papillon-Damour/src/Website
npx -y npm@11 ci --no-audit --no-fund   # npm 10 (Node 22) refuse le lockfile
npm run build
CHROME_BIN=/usr/bin/google-chrome npx ng test --watch=false --browsers=ChromeHeadless
```

Référence avant tout changement : **243 tests, 1 échec connu** (`EventDetailComponent uses the
Halloween scene…`, attend « Demain » pour le 1er novembre 2026 sans figer l'horloge). Ne pas le
corriger ici. `src/SharedUi/node_modules` est un lien créé par le build : **ne jamais le
committer**. Le lien vise une seule application : avant de tester l'une après l'autre, relancer
`npm run link:shared-ui` dans celle qu'on teste.

Chaque tâche : écrire les tests, les voir échouer, implémenter, les voir passer, committer.

---

## Tâche 1 · Valeur `NewYear` dans l'API

Tests d'abord :

- `API/Vole_Papillon_Damour.Domain.tests/AssoEventsAggregateTests/AssoEventsTests.cs` :
  `CreateFromString("NewYear")` donne `NewYear` ; `"inconnu"` reste `Classic`.
- `API/Vole_Papillon_Damour.Infrastructure.tests/Persistence/EventRepositoryLiveTableauTests.cs` :
  enregistrement puis relecture conservent `NewYear`.
- `API/Vole_Papillon_Damour.Api.tests/LiveTableau/LiveTableauEndpointTests.cs` : la requête
  `"NewYear"` arrive dans les commandes de création et de modification ; les réponses événement et
  « today » contiennent `"liveTheme":"NewYear"`.

Implémentation :

- `API/Vole_Papillon_Damour.Domain/AssoEventsAggregate/ValueObjects/LiveTheme.cs` : `NewYear = 2`.
- `API/Vole_Papillon_Damour.Contracts/Events/Responses/TodayEventResponse.cs` : commentaire XML.

```bash
cd /home/user/Vole-Papillon-Damour
export DOTNET_ROOT=/home/user/.dotnet PATH=/home/user/.dotnet:$PATH
dotnet test src/Backend/Vole_Papillon_Damour.slnx --nologo
```

`ProjectDbContextModelSnapshot.cs` ne doit pas changer.

## Tâche 2 · Option dans le backoffice

Dossier `BO/shared/components/dialogs/create-update-event-dialog/`.

- Test (`…component.spec.ts`) : `NewYear` est envoyé dans `LiveTheme` pour un loto ; l'aide change
  quand ce thème est choisi. Ne pas modifier les tests existants.
- `…component.html` : `<mat-option value="NewYear">Nouvel An</mat-option>` après Halloween. Pour
  `NewYear`, l'aide devient : « Habille le bandeau du site et le tableau sur téléphone. La
  projection ne change pas. » Les autres thèmes gardent l'aide actuelle.
- `BO/shared/models/vpdEvent.model.ts` : union.

```bash
cd src/BackOffice && npx -y npm@11 ci --no-audit --no-fund && npm run build
CHROME_BIN=/usr/bin/google-chrome npx ng test --watch=false --browsers=ChromeHeadless
```

## Tâche 3 · Modèles du site, année, replis

- Unions de `vpdEvent.model.ts` et `today-event.model.ts`.
- Nouveau `WEB/shared/events/event-year.ts` et `event-year.spec.ts` :
  `eventYear(event: {dateStart: Date | string} | null | undefined): string | null`.
  Cas : `2027-01-03T12:00:00Z` → `"2027"` ; `2026-12-31T23:30:00Z` → `"2027"` (Paris) ; `null`,
  date absente ou invalide → `null`, sans exception.
- `WEB/shared/events/event-identity.spec.ts` : Bingo + `NewYear` → `'loto'`.
- `WEB/feature/event-detail/event-detail.component.spec.ts` et
  `WEB/feature/vpd-events/vpd-events-page.component.spec.ts` : pour `NewYear`, aucune scène
  Halloween.

## Tâche 4 · Extraire la logique commune, sans changer Halloween

**Aucun fichier de test Halloween n'est modifié** : ils doivent rester verts.

1. `WEB/feature/tableau/halloween/halloween-fx.ts` : ajouter
   `protected readonly timings = {numeroMs: 1600, partieFreezeMs: 2000};` et l'utiliser dans
   `start()` à la place des deux constantes correspondantes.
2. Nouveau `WEB/feature/tableau/themed/themed-loto-board.ts` :
   `@Directive() export abstract class ThemedLotoBoard implements OnChanges, AfterViewChecked`.
   Y déplacer tel quel depuis `TableauHalloweenComponent` : entrées, `@ViewChild('fxLayer')`,
   `preferences`, `fx`, l'`effect`, `ngOnChanges`, `ngAfterViewChecked`, `toggleCalm`,
   `finishedCandyPlayed`, `markFinishedCandyPlayed`, `tombTilts`, `shouldShowFx`,
   `shouldDeferIntermission`, `isUndoCell`, `lineLotName`, `isLineEndingPartie`, `displayCells`,
   `shouldFadeCell`, et `playBats` renommée `playFlights`. Points d'extension :
   - `protected readonly flightSelector: string = '.bat'` ;
   - `protected abstract flight(index: number): {frames: Keyframe[]; duration: number; delay: number; easing: string} | null`.
   `cellOutDelay`, les trajets de chauves-souris et les bonbons restent dans Halloween.
3. Nouveau `WEB/core/layouts/today-banner/themed-today-banner.ts` :
   `@Directive() export abstract class ThemedTodayBanner` avec toute la classe
   `TodayBannerHalloweenComponent`. Celle-ci l'étend et ne garde que `photoAnnouncement`.

## Tâche 5 · Personnages, feu d'artifice et polices

Dossier `WEB/shared/components/mascots/fete/`, composants autonomes calqués sur
`../vpd-citrouille.component.ts` (`size`, `mood`, conteneur `aria-hidden="true"`).

| Fichiers `.ts` + `.html` | Sélecteur | Source | États |
|---|---|---|---|
| `vpd-boule-fete.component` | `vpd-boule-fete` | `Boule.dc.html` | `idle`, `sourire`, `rire`, `dort`, `salut` ; h = l × 146/160 |
| `vpd-papillon-fete.component` | `vpd-papillon-fete` | `Papillon.dc.html` | `coucou`, `lanterne`, `course` ; h = l × 124/160 |
| `vpd-etoile-filante.component` | `vpd-etoile-filante` | `Etoile.dc.html` | `vol`, `dort` ; h = l × 40/96 |
| `vpd-seau-bulles.component` | `vpd-seau-bulles` | `Seau.dc.html` | un seul ; h = l × 150/160 |
| `vpd-feu-artifice.component` | `vpd-feu-artifice` | `<svg class="fw">` | entrée `color` ; 10 rayons (0°, 36°…) et 10 points (18°, 54°…) par `@for`, pas de SVG recopié |

- Les identifiants de dégradé (`boSkin`, `etTrail`) sont suffixés par un `instanceId`, comme la
  citrouille.
- `vpd-papillon` existe déjà (autre dessin) : ne pas le modifier.
- Styles dans `mascots-fete.scss`, portés par les sélecteurs, keyframes préfixées `fete-`, ajouté
  par `@use` dans `src/Website/src/styles.scss`. Y reprendre la fin de
  `mascots.scss` pour les cinq sélecteurs : `.calm`, `:root.calm`, `.paused`, `:root.paused`,
  `prefers-reduced-motion`.
- `mascots-fete.spec.ts` : chaque état produit la bonne classe et la bonne hauteur ; deux boules
  ont des identifiants différents ; un feu a 10 rayons et 10 points de la bonne couleur.

Polices dans `src/Website/public/fonts/` (Fraunces, licence OFL déjà présente). Obtenir l'adresse
woff2 du bloc `latin` avec `curl` et un User-Agent de navigateur, et vérifier la signature `wOF2` :

- `fraunces-latin-900-italic.woff2` (22 Ko) :
  `https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@1,72,900`
- `fraunces-chiffres-900.woff2` (2 Ko, chiffres et tiret cadratin) :
  `https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@144,900&text=0123456789%E2%80%94`,
  déclaré sous la famille **`Fraunces Chiffres`** pour `.hw.ny .num` : le fichier 900 existant est
  plus gras que la maquette dans cette taille.

Les `@font-face` (500 italique, 800, 900, 900 italique, Chiffres) sont dans un partiel
`fete/_fraunces-faces.scss`, chargé par les deux composants Nouvel An. Ainsi le bandeau affiche
Fraunces hors du tableau, sans rien changer à Halloween. Jamais d'appel à Google au chargement.

## Tâche 6 · Animations du tableau

Dossier `WEB/feature/tableau/new-year/`. Tests d'abord.

- `new-year-fx.ts` : `@Injectable() NewYearFx extends HalloweenFx` avec
  `timings = {numeroMs: 2150, partieFreezeMs: 2300}`. 2150 ms laisse sortir la quatrième étoile
  (320 + 1800 ms) ; 2300 ms laisse finir la dixième colonne (1,47 + 0,8 s). Test : grille encore
  figée à 2299 ms, libérée à 2300 ; numéro encore actif à 2149 ms, fini à 2150.
- `shooting-stars.ts` : fonction pure `shootingStarFlight(index, viewportWidth, viewportHeight)`.
  Convertir les points `fly-1` à `fly-5` de `Main.dc.html` (écran 390 × 844) à l'écran réel, puis
  **calculer l'angle** avec `atan2(dy, dx)` sur les pixels convertis. Deux images clés seulement,
  même rotation dans les deux, `easing: 'linear'`, échelle 1,15 pour la troisième.
  Tailles `[78, 54, 112, 40, 60]`, durées `[1500, 1700, 1150, 1800, 1500]`, délais
  `[0, 100, 220, 320, 420]`.
  Tests à 390 × 844 et 360 × 640 : deux images, angle constant aligné sur le trajet, départ et
  arrivée hors écran, accélération linéaire.
- `confetti.ts` : `createConfetti()` donne 40 éléments déterministes selon la logique `candies` de
  `Main.dc.html` (position en vw ; 26 affichés pour une ligne).

## Tâche 7 · Tableau Nouvel An

Fichiers : `WEB/feature/tableau/new-year/tableau-new-year.component.{ts,html,scss,spec.ts}` et
`new-year-theme.scss`.

Le composant étend `ThemedLotoBoard`, fournit
`{provide: HalloweenFx, useClass: NewYearFx}`, fixe `flightSelector = '.shooting'`, calcule
`year` par `eventYear(event)` et `cellOutDelay` par `.30 + .13 * ((value - 1) % 10)` secondes.

**Gabarit** : partir de `tableau-halloween.component.html`, garder contenu, conditions, rôles ARIA
et classes structurelles ; remplacer le décor. Racine `<main class="hw ny">`, calque
`<div class="fx fx-ny">`. Supprimer lucioles, nuages, lune, toile, araignée, cimetière, sorcière.
Mettre les `data-zone` ci-dessous. Tout décor est `aria-hidden="true"` et dans un conteneur
`.deco`. Nouveaux décors : classes neuves (`.garland`, `.disco`, `.snow`, `.year`, `.rocket`,
`.village`) et position en ligne pour les étoiles, car `today-banner-halloween.scss` définit
globalement `.moon`, `.star-1`, `.web`, `.fog`, `.spider`.

| Zone | À faire |
|---|---|
| `E2-ecran`, `E2-retour`, `E5-bouton-animations` | Inchangés sauf couleurs |
| `E2-etat-connexion` | Étincelle à quatre branches ; couleur halo en direct et en pause, lilas sinon |
| `E2-scene-ciel`, `E2-dernier-numero` | 6 étoiles, année 28 px en haut à droite, 3 feux, halo |
| `E2-boule` | Boule 104 px ; `sourire` pendant un nouveau numéro |
| `E2-precedents` | Boules rondes, chapeau `::before`, pompon `::after`, couleurs `:nth-child` |
| `E2-grille`, `E2-case-derniere` | Cases ; étincelle de 22 px à la place de la flamme |
| `E2-boule-a-facettes` | Guirlande 150 × 50 et boule qui se balance ; `padding-right: 130px` au titre |
| `E2-partie`, `E2-lots`, `E2-bingo` | Données réelles ; lot gagné non barré, avec « gagné » |
| `E2-neige` | Deux couches, défilement existant |
| `E3-etoiles-filantes` | 5 `.shooting`, numéro et bingo |
| `E3-pluie-confettis`, `E3-feux-d-artifice` | 26 ou 40 confettis, 4 feux (1,9 s, deux fois) |
| `E3-boules-en-fete` | 130, 156, 130 px, état `rire` |
| `E3-banniere` | Titre, « Bonne année {année} », lot |
| `E3-papillon` | 120 px, trajet rectiligne linéaire de 2,6 s, jusqu'à `calc(100vw + 50px)` |
| `E3-feux-partie-suivante` | 4 feux ; mêmes conditions que le papillon |
| `E3-annonce-partie` | Année 76 px, partie, nom |
| `E4-avant`, `E4-village`, `E4-boule-endormie` | Année 48 px, 2 feux, village, boule `dort` 150 px ; titre avec l'année, ou « Le loto va commencer » sans année |
| `E4-pause`, `E4-fusee`, `E4-seau` | Année 52 px, un feu, fusée rectiligne, seau 190 px |
| `E4-termine`, `E4-salut` | 3 feux, boules `salut` 110 et 130, papillon 120, 5 confettis, « Merci et bonne année {année} ! ». Délais `.1, .5, .25, .8, .4` : c'est le **quatrième** qui finit en dernier et appelle `markFinishedCandyPlayed()` |
| `E4-chargement` | Silhouettes : année, boule à chapeau, **cinq ronds**, grille |
| `E4-reconnexion`, `E4-etoile-endormie` | Étoile `dort` 44 px à la place de la chauve-souris |
| `E4-introuvable`, `E4-papillon-lanterne` | Papillon `lanterne` 180 px |

**`new-year-theme.scss`**, chargé dans `styles.scss` **après** `halloween-theme`, tout sous
`.hw.ny` ou `.fx.fx-ny`, keyframes préfixées `ny-` :

- Variables de `.hw` redéfinies sur **`.hw.ny, .fx.fx-ny`** : `--nuit #0a1030`, `--velours #141d48`,
  `--ardoise #212c63`, `--citrouille #ffc94a`, `--citrouille-rgb 255, 201, 74`, `--braise #ffe08a`,
  `--cire #fbf3dc`, `--sorciere #63e0c4`, `--lilas #b7c0ea`, `--prune #3a46a0`, `--encre #111538`,
  `--hero #101842`. Le calque `.fx` est **hors** de `.hw` : sans ces variables, la bannière est
  transparente (défaut visible dans Halloween, à ne pas reproduire).
- Redéfinir les couleurs écrites en dur : halo, éclat et allumage de la dernière case, fond du
  bingo `#1a2255`, tirets des lots `#36427f`, titre de bannière `#b0245f`, alerte `#222d66`,
  `.state-sky`, silhouettes de chargement, voile d'annonce `rgba(10,16,48,.78)`.
- Tailles des écrans E4 selon `Etats.dc.html` : ciel de 300 px remonté de 60 px sous l'en-tête
  (`z-index: 2` pour `.top`), titres 46, 64, 52 et 32 px en Fraunces 900.
- **Départ en feu d'artifice** : reprendre `cell-out` (0,8 s) et `boom` sur `.cell.out::after`, avec
  les trois couleurs `:nth-child`. Ajouter
  `.hw.ny.paused .cell.out::after { animation-play-state: paused !important; }` : la règle
  actuelle `.hw.paused *` n'atteint pas les pseudo-éléments.
- Confettis : chute en `vh` sans rebond, rotation linéaire.
- Bouton « remonter » : `body:has(.hw.ny) app-go-up button` en velours et or.

**Branchement** : `tableau.component.ts` ajoute
`newYear = computed(() => liveTheme === 'NewYear' && phone())` sans toucher à `halloween`.
`tableau.component.html` ajoute `@else if (newYear())` avec les mêmes trois entrées.
Importer le composant dans `WEB/feature/feature.module.ts`.

**Tests** : adapter `tableau-halloween.component.spec.ts` au nouveau composant (90 cases, voisins,
lot non barré, calme, pause, ligne 26 confettis et 3 boules, bingo 40, tous les états, fin), plus :

- année issue de `dateStart` (essayer 2028) et textes sans année si la date manque ;
- partie suivante : toutes les cases sorties ont `.out`, délai croissant par colonne, puis
  disparition à 2,3 s et annonce ;
- aucune occurrence de `vpd-citrouille`, `vpd-fantome`, `vpd-chauve-souris`, `vpd-chaudron`,
  `.spider`, `.web`, `.moon` ou `.cell-flame` ;
- `tableau.component.spec.ts` : `NewYear` au téléphone, classique au-delà, Halloween inchangé.

## Tâche 8 · Bandeau du site

Fichiers dans `WEB/core/layouts/today-banner/` : `today-banner-new-year.component.{ts,html,scss}`
(étend `ThemedTodayBanner`, le `.scss` ne contient que les polices) et `today-banner-new-year.scss`
(global, après `today-banner-halloween`, tout sous `.hb.hb-ny`).

| Zone | À faire |
|---|---|
| `E6-bandeau` | Nuit, guirlande à gauche, 4 étoiles, année 24 px à 63 %, neige |
| `E6-bandeau-mobile` | **Deux lignes** sous 768 px ; sans guirlande, année ni boule à facettes ; horaire visible en 13 px |
| `E6-boule`, `E6-boule-a-facettes` | Boule 34 px (30 au téléphone) ; facettes à droite |
| `E6-etat`, `E6-dernier-numero`, `E6-bouton-suivre` | Mêmes données ; pastille or qui s'embrase ; nom en `flex: 0 1 auto` |
| `E6-papillon-course` | Papillon `course`, 46 ou 40 px, 2,8 ou 2,2 s, linéaire, une fois par chargement |
| `E6-etoiles-filantes` | 30 et 22 px, trajets linéaires de `hbat-1` et `hbat-2`, bornes en `100vw`, noms `-a`/`-b` pour rejouer |

- Mettre `.hb-k` en graisse 500 : avec la face 900 italique présente, 600 choisirait 900.
- Les étoiles passent derrière le bouton (`z-index` 2 contre 3), rien ne capte le pointeur.
- Le bandeau de 1440 px a beaucoup de contenu : l'année est un décor et passe **derrière** les
  textes ; la masquer sous 1200 px si elle touche l'horaire ou le lien.
- `today-banner.component.{ts,html}` : `newYear` et sa branche après Halloween ; importer dans
  `WEB/core/core.module.ts`.
- Tests dans `today-banner.component.spec.ts`, avec l'horloge simulée existante : variante
  `NewYear` sur les étapes J-1, jour J, direct et fin ; papillon une seule fois ; deux étoiles sur
  un nouveau numéro ; rien en mode calme ; Halloween et Classic inchangés.

## Tâche 9 · Vérification visuelle

Faite par Sonnet puis refaite par la session qui coordonne. Playwright est global :
`/opt/node22/lib/node_modules/playwright`, navigateur `/usr/bin/google-chrome`. Script hors dépôt.

1. `npm start` sert le site avec `api_url = https://localhost:7246`.
2. Intercepter l'API par `page.route` : `/asso-events/today`, `/asso-events/{id}` ; remplacer
   `window.EventSource` par `addInitScript` pour pousser des états complets et ouvrir ou couper la
   connexion. Augmenter `liveRevision` à chaque envoi. **Attendre 3 s avant le premier
   changement** : les effets sont ignorés juste après l'affichage.
3. Parties de test : au moins 20 numéros sortis, répartis sur les dix colonnes ; une partie
   `pauseAfter` ; une partie +1 / −1 ; un nom d'événement long.
4. Captures dans `docs/features/loto-new-year-theme/screenshots/`, comparées côte à côte au canvas :

| Capture | Zones à contrôler |
|---|---|
| Tableau 390 × 1400 | toutes les `E2-*`, chapeaux entiers, aucun numéro caché |
| Numéro à 0,3 ; 0,8 ; 1,3 ; 2 s | `E3-etoiles-filantes` : alignées, sans coupure |
| Ligne et bingo à 1,5 s | `E3-banniere` **opaque**, `E3-boules-en-fete`, confettis, feux |
| Partie suivante à 0,6 ; 1,2 ; 1,9 ; 2,8 s | départ colonne par colonne, `E3-papillon`, `E3-annonce-partie` |
| Ligne qui termine la partie | fête, puis départ des numéros |
| États E4 | les six écrans ; chargement et introuvable par montage de test si l'événement est absent |
| Bandeau 1440 et 390 | les `E6-*`, avant, direct, terminé ; aucun débordement à 320 |
| 360, 430, 767 et 768 px | mise en page ; 768 = thème classique |
| Calme, mouvement réduit, page cachée | décor figé, aucun effet |
| Événements, accueil, fiche ; Halloween | loto ordinaire ; Halloween identique à avant |

5. Partie suivante et bingo avec processeur ralenti ×4 : aucune tâche longue répétée au-delà de
   50 ms. Si les ombres de `boom` coûtent trop, garder le même dessin mais le peindre en
   `radial-gradient` fixe et n'animer que `transform: scale()` et `opacity`.
6. Contrastes calculés sur la palette : numéros 7,3:1 au moins, textes 5,8:1 au moins. Revérifier
   seulement les textes posés sur un feu ou la neige.

## Tâche 10 · Clôture

```bash
cd /home/user/Vole-Papillon-Damour
python3 .claude/skills/feature/scripts/check_zones.py docs/features/loto-new-year-theme
```

- Builds et tests des tâches 1, 2 et 3 complets ; total initial du site sous 2,01 Mo brut ; aucun
  nouvel avertissement. Comparer le nombre d'échecs à la référence.
- Ajouter une section courte à `.github/memory/18-halloween-loto-board.md` (valeur `NewYear`,
  classes de base, couche `.ny`) et une ligne à `.github/memory/changelog.md`.
- `graphify update .` si la commande existe (absente de ce conteneur le 1er janvier).

## Déploiement

Les déploiements sont manuels (`workflow_dispatch`) et demandent l'accord de Florian. Viser le
**2 janvier**.

1. `api-deploy.yml`, avec `run_migrations` à **false**.
2. `website-deploy.yml`.
3. `backoffice-deploy.yml`, en dernier : une ancienne API enregistrerait `NewYear` comme
   `Classic` sans erreur.
4. Florian choisit « Nouvel An » sur le loto du 3 janvier. Le bandeau change **dès ce moment**
   pour tous les visiteurs.
5. Contrôle sur un vrai téléphone : bandeau puis écran « Le premier loto de 2027 va commencer ».

Retour arrière : remettre « Classique » dans le backoffice, sans redéploiement. Le faire aussi
**avant** tout retour à une ancienne version de l'API.
