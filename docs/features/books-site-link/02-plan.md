# Lien vers le site des livres — plan d'implémentation

> Exécutant : Codex, skill implement-handoff. Spec : 01-fonctionnel.md. Maquettes : maquettes/preview/.

**But.** Un bouton permanent vers le site des livres dans l'en-tête du site de l'association et,
jusqu'au 25 janvier 2027, une visite guidée, un indice, un badge et un encart d'accueil.

**Architecture** (`src/Website/src/app/`).
- `shared/books-site/books-site.ts` : fonctions et constantes pures (URL, étapes, dates du lancement).
- `shared/books-site/books-site-tour.service.ts` : état de la visite et de l'indice, en signaux, `providedIn: 'root'`.
- `core/layouts/books-site-tour/` : la fenêtre, placée une fois dans `app.component.html`.
- `feature/home/components/books-site-banner/` : l'encart.
- Composants dans les NgModules existants (`standalone: false`), signaux, sans dépendance npm.

**SSR.** Aucun accès à `window`, `document`, `localStorage` ou `matchMedia` hors navigateur
(`isPlatformBrowser`). Patron de stockage en `try/catch` : `core/layouts/today-banner/`.

---

## Tâche 0 — État initial

Dans `src/Website` puis `src/Catalog` : `npm ci`, `npm test -- --watch=false --browsers=ChromeHeadless`,
`npm run build`. Noter les échecs déjà présents pour la PR, sans les corriger. Pas de commit.

## Tâche 1 — Catalog : `/trouver-mon-prochain-livre` répond 200 (RG-12)

**Fichiers** : `src/Catalog/src/app/core/catalog-route.ts` ; nouveau `catalog-route.spec.ts` à côté.

La route existe dans `app-routing.module.ts` et `app.routes.server.ts`, mais manque dans
`KNOWN_STATIC_ROUTE_PATHS`, que `src/server.ts` utilise pour le statut. Avant de l'ajouter, lire
`catalog-robots.ts`, qui utilise la même fonction : la page peut devenir indexable. C'est voulu
(page publique), sauf si ce fichier l'exclut explicitement.

**Tests d'abord** : `isKnownCatalogRoute` est vrai pour `/trouver-mon-prochain-livre`, avec
paramètres et avec `/` final ; vrai pour `/`, `/prochaines-dates`, `/compte` ; faux pour `/inconnue`.
Puis lancer le serveur SSR construit et vérifier le statut des quatre destinations de la visite.

**Commit** : `fix(catalog): répondre 200 sur la page de suggestions`

## Tâche 2 — Logique pure du lancement et des étapes (RG-04, § 3)

**Fichiers** : `shared/books-site/books-site.ts` et `.spec.ts`.

- `BOOKS_SITE_URL = 'https://livres.volepapillondamour.fr'`, constante publique, pas de variable
  d'environnement.
- `BOOKS_FAIR_START_DAY = '2027-01-20'`, `BOOKS_LAUNCH_LAST_DAY = '2027-01-25'`.
- `isBooksLaunchActive(now: Date)` et `booksBannerText(now: Date)` comparent le **jour civil à Paris**
  (`Intl.DateTimeFormat` avec `timeZone: 'Europe/Paris'`), pas l'heure du serveur. Réutiliser un
  utilitaire de `shared/events/` s'il existe déjà.
- `BOOKS_TOUR_STEPS` : les quatre étapes, textes mot pour mot de la spec, espaces insécables avant
  « ? » et dans « 20 000 ».

**Tests d'abord** : actif le 25/01/2027 à 23:59 à Paris, inactif le 26 à 00:00 (soit
`2027-01-25T23:00:00Z`) ; texte de l'encart le 19 et le 20 ; quatre étapes et leurs URL complètes.

**Commit** : `feat(website): règles du lancement du site des livres`

## Tâche 3 — Service de la visite (RG-05, RG-06, RG-08, RG-09)

**Fichiers** : `shared/books-site/books-site-tour.service.ts` et `.spec.ts`.

- État en lecture seule : `isOpen`, `step` (0 à 3), `playing`, `hintVisible`. Actions :
  `open('auto' | 'manual')`, `close('dismiss' | 'cta' | 'navigation')`, `next`, `previous`, `goTo`,
  `togglePlaying`, `dismissHint`.
- `open` remet l'étape à 1 et la lecture selon `prefers-reduced-motion`, masque l'indice, écrit la clé.
- `close` affiche l'indice seulement si l'ouverture était `auto`, la fermeture `dismiss` et le
  lancement actif.
- Ouverture automatique : combiner l'URL (`/accueil`, avec ou sans paramètres),
  `CookieConsentService.bannerVisible$` et `panelOpen$`, l'état du menu mobile et la clé ; attendre
  1 s ; annuler si une condition tombe. Attention : `bannerVisible$` vaut `false` au rendu serveur, donc
  ne rien évaluer hors navigateur. Le minuteur ne doit pas retarder la stabilité de l'application
  (hydratation) : le démarrer après `afterNextRender`, hors zone si le site utilise zone.js.
- L'état ouvert du menu est interne à `NavigationMobileComponent` : l'exposer par ce service ou par
  un signal partagé, sans changer son comportement.
- Un `NavigationEnd` vers une autre URL ferme la visite et l'indice.

**Tests d'abord** (`fakeAsync` ou horloge Jasmine) : chaque condition de RG-05 prise seule bloque
l'ouverture ; choix des cookies sur l'accueil, puis ouverture après 1 s ; départ avant 1 s, rien ;
clé présente, rien ; `localStorage` qui lève une exception, rien ; rendu serveur, rien ; indice selon
RG-09 ; réouverture à l'étape 1.

**Commit** : `feat(website): état de la visite guidée du site des livres`

## Tâche 4 — Bouton permanent, ordinateur (RG-01 à RG-04)

**Maquette :** preview/E1-Accueil.html — zones E1-bouton-livres, E1-badge-nouveau
**Maquette :** preview/E1-Compact.html — zones E1-bouton-livres

**Fichiers** : `core/layouts/navigation/navigation.component.{html,ts}`, nouveau `navigation.component.spec.ts`.

- Seuil ordinateur : remplacer `lg:flex` et `lg:hidden` de l'en-tête par `min-[1200px]:flex` et
  `min-[1200px]:hidden`. Ne toucher à aucun autre `lg:` du site.
- Espacement du menu de 24 à 18 px ; 16 px sous 1360 px. « · depuis 2010 » et le libellé long à partir
  de 1360 px.
- Le lien porte `aria-label="Bourse aux livres (nouvel onglet)"` ; badge en `aria-hidden`.

**Tests d'abord** : `href`, `target`, `rel`, nom accessible ; badge présent pendant le lancement et
absent après ; pas d'en-tête sur `/tableau`.

**Commit** : `feat(website): bouton Bourse aux livres dans la navigation`

## Tâche 5 — Bouton permanent, mobile (RG-01 à RG-04)

**Maquette :** preview/E1-Accueil-mobile.html — zones E1-lien-livres-mobile, E1-badge-nouveau
**Maquette :** preview/E1-Menu-mobile.html — zones E1-menu-mobile, E1-carte-menu

**Fichiers** : `navigation-mobile/navigation-mobile.component.{html,ts}` et un `.spec.ts`.

- Lien à droite du fil d'Ariane, zone tactile d'au moins 44 px. Un fil d'Ariane long se tronque, le
  lien jamais.
- Carte en tête du menu ouvert ; un clic dessus ferme le menu.

**Tests d'abord** : lien et carte présents avec la bonne cible ; sous-rubriques toujours affichées ;
menu fermé après le clic.

**Commit** : `feat(website): accès au site des livres sur mobile`

## Tâche 6 — Images de la visite (RG-11)

Copier les 16 fichiers de `maquettes/preview/images/demos/` dans
`src/Website/public/images/bourse-livres/`, renommés `visite-<1..4>-<ordinateur|mobile>[-fixe].v1.webp`.
Le serveur les met en cache un an sans empreinte : tout remplacement futur change le suffixe `.v1`.
Ne pas recompresser.

**Commit** : `feat(website): animations de la visite guidée`

## Tâche 7 — Fenêtre de la visite (RG-07, RG-08, RG-10, RG-11, RG-13)

**Maquette :** preview/Main.html — zones E2-visite, E2-animation, E2-pause, E2-fermer, E2-plus-tard, E2-etapes, E2-texte-1, E2-cta-1
**Maquette :** preview/E2-Visite-2.html — zones E2-texte-2, E2-cta-2
**Maquette :** preview/E2-Visite-3.html — zones E2-texte-3, E2-cta-3
**Maquette :** preview/E2-Visite-4.html — zones E2-texte-4, E2-cta-4
**Maquette :** preview/E2-Mobile-1.html — zones E2-visite, E2-pause, E2-etapes (idem pages mobiles 2 à 4)

**Fichiers** : `core/layouts/books-site-tour/books-site-tour.component.{ts,html,scss,spec.ts}`,
`core/core.module.ts`, `app.component.html`.

- `<dialog>` natif ouvert par `showModal()` : focus gardé dedans, fond inerte. Intercepter `cancel`
  (Échap) pour passer par `close('dismiss')`. Nom accessible : « Nouveau : le site de la bourse aux
  livres ». Focus initial sur le titre de l'étape (`tabindex="-1"`).
- Défilement de la page bloqué avec la classe `no-scroll` existante, retirée à la fermeture et à la
  destruction.
- Onglets : boutons avec `aria-current="step"`, comme la maquette. Région `aria-live="polite"` qui
  annonce « Étape n sur 4 » et le titre. ← et → changent d'étape.
- Image : contenu rendu seulement si la visite est ouverte (`@if`), donc aucune requête avant.
  `<picture>` avec `media="(max-width: 767px)"` pour la version mobile. Afficher la fixe, puis
  l'animation une fois chargée. Ne pas précharger les étapes suivantes.
- Boutons d'action bleus : `app-pill-button` n'a pas de variante bleue pleine ; en ajouter une
  (`blue`) sans changer les autres. Vérifier un contraste d'au moins 4,5:1.
- Rendre le focus selon RG-08.

**Tests d'abord** : textes et liens des quatre étapes ; flèches inactives aux extrémités ; clavier ;
pause conservée d'une étape à l'autre ; mouvement réduit, donc image fixe ; Échap, croix et « Plus
tard » ferment ; aucune `<img>` avant l'ouverture ; focus rendu ; `no-scroll` retiré.

**Commit** : `feat(website): visite guidée du site des livres`

## Tâche 8 — Indice (RG-09)

**Maquette :** preview/E1-Indice.html — zones E1-indice
**Maquette :** preview/E1-Indice-mobile.html — zones E1-indice-mobile

**Fichiers** : les deux composants de navigation et leurs tests.

`role="status"`, sans prise de focus. L'indice est ancré au bouton visible et ne provoque pas de
défilement horizontal. Un seul indice est exposé aux lecteurs d'écran à la fois.

**Tests d'abord** : affiché selon le service ; « D'accord » et Échap le ferment.

**Commit** : `feat(website): rappeler où se trouve le site des livres`

## Tâche 9 — Encart d'accueil (§ 3 E3, RG-04)

**Maquette :** preview/E1-Accueil.html — zones E3-encart, E3-cta, E3-revoir-visite
**Maquette :** preview/E1-Accueil-mobile.html — zones E3-encart, E3-cta, E3-revoir-visite

**Fichiers** : `feature/home/components/books-site-banner/`, `home.component.html` (juste après
`<app-vpd-events-section>`), module qui déclare les composants de l'accueil, `home.component.spec.ts`.

L'illustration est la vraie capture du site : `visite-1-ordinateur-fixe.v1.webp`, `loading="lazy"`,
dimensions déclarées, alternative vide (décorative). Pas de dessin en HTML à la place.

Le rendu serveur et le navigateur doivent calculer le même état (jour civil à Paris).

**Tests d'abord** : placement ; textes du 19 et du 20 janvier ; absent le 26 ; « Faire la visite
guidée » ouvre la visite en mode manuel, même déjà vue.

**Commit** : `feat(website): encart du site des livres sur l'accueil`

## Tâche 10 — Validation et PR

1. Critères d'acceptation § 6 de la spec, un par un, sur le site construit et servi en SSR, avec
   Playwright. **Ne jamais cliquer « Ajouter » un coup de cœur sur le site des livres en ligne** :
   cela incrémente un compteur de production.
2. Aucune erreur d'hydratation dans la console ; budgets de `angular.json` respectés.
3. Mettre à jour `.github/memory/04-*` (frontends) et `changelog.md` : bouton permanent, date de fin,
   éléments à retirer du code après le 25 janvier 2027.
4. Suite complète, `graphify update .`, puis PR selon le handoff.

**Commit** : `docs(website): mémoire du lien vers le site des livres`

## Zones non implémentées

Aucune.
