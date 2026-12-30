# Handoff Codex — Lien vers le site des livres

> À exécuter avec la skill `implement-handoff` (`.agents/skills/implement-handoff/SKILL.md`).
> Ce fichier ne contient que ce qui est propre à cette feature.

## Objectif

Sur le site de l'association, un bouton permanent « Bourse aux livres » ouvre le site des livres.
Pour le lancement, jusqu'au 25 janvier 2027 inclus, s'y ajoutent une visite guidée en quatre étapes,
ouverte une seule fois sur l'accueil, un indice, un badge « Nouveau » et un encart d'accueil.

## Espace de travail (déjà créé, ne pas en créer d'autre)

- Worktree : `C:\Users\florian.drevet\RiderProjects\Vole-Papillon-Damour-books-site-link`
- Branche : **`claude/project-thread-jqpz7j`**, et non `feat/<slug>`. Partout où la skill dit
  `feat/<slug>`, utiliser cette branche. Elle contient déjà la conception.
- Ne pousser sur aucune autre branche. Pour intégrer `main`, préférer un merge de `origin/main` à un
  rebase : la branche est déjà poussée.

## À lire, dans cet ordre

1. `docs/features/books-site-link/01-fonctionnel.md` : **la spec, elle fait foi** (RG-01 à RG-13)
2. `docs/features/books-site-link/02-plan.md` : **le plan à exécuter** (tâches 0 à 10)
3. `docs/features/books-site-link/maquettes/README.md`, puis `maquettes/preview/index.html`
4. `maquettes/sources/decouvrir.css` et `Main.dc.html` : valeurs exactes et états
5. Skills : `.github/skills/angular-patterns`, `tdd-workflow`, `perf-guardrails`

## Maquettes ↔ tâches

| Tâche | Page `maquettes/preview/` | Zones `data-zone` |
|---|---|---|
| 4 | `E1-Accueil.html`, `E1-Compact.html` | `E1-bouton-livres`, `E1-badge-nouveau` |
| 5 | `E1-Accueil-mobile.html`, `E1-Menu-mobile.html` | `E1-lien-livres-mobile`, `E1-menu-mobile`, `E1-carte-menu` |
| 7 | `Main.html`, `E2-Visite-2.html` à `E2-Visite-4.html`, `E2-Mobile-1.html` à `E2-Mobile-4.html` | `E2-*` |
| 8 | `E1-Indice.html`, `E1-Indice-mobile.html` | `E1-indice`, `E1-indice-mobile` |
| 9 | `E1-Accueil.html`, `E1-Accueil-mobile.html` | `E3-*` |

Largeurs de vérification : 320, 390, 768, 1199, 1200, 1240, 1359, 1360 et 1440 px.

## Spécifique à cette feature

- **Constantes non négociables** : `https://livres.volepapillondamour.fr` ; dernier jour
  `2027-01-25`, heure de Paris ; clé `vpd.visite-livres.vue` ; délai de 1 s ; seuils 768, 1200 et
  1360 px.
- **Interdits** : dépendance npm ; GIF ou vidéo ; nouvelle mesure d'audience ; modification du
  backend, du backoffice ou du site des livres (sauf tâche 1) ; toute écriture sur les sites en ligne,
  notamment l'ajout d'un coup de cœur ; donnée personnelle dans le repo, qui est public.
- **Azure / infra** : aucun déploiement, aucune commande `az` en écriture. Ne pas fusionner la PR.

## PR

- Titre : `feat(website): link to the books site with a launch tour`
- Base : `main`. Assigner `FlorianDrevet` et demander sa relecture. Le corps commence par :

  ```
  <!-- claude-projects-attribution: {"github_login":"FlorianDrevet"} -->
  _Requested by **Florian** · [project thread](https://claude.ai/code/project/chan_01SYYCZ4TgqTkumbyeX266AW?thread=cmsg_01SYYCZ4TgqTkumbyeX266AWUCQaed3yeq26ywg7shAFXF)_
  ```

- Pipelines après merge : `Catalog - deploy`, **puis** `Website - deploy`.
- « Risks and follow-up » :
  - déployer Catalog avant Website, sinon le bouton de l'étape 2 mène à une 404 ;
  - beaucoup de coups de cœur ne donnent encore aucune suggestion (3 livres sur 5 testés le
    2026-12-29), alors que l'étape 2 en promet ;
  - les quatre décisions du § 5 de la spec, que Florian n'a pas relues ;
  - code du lancement à retirer après le 25 janvier 2027.
