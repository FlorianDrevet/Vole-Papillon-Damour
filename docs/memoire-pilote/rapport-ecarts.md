# Rapport d'écarts : documentation existante contre code

Produit pendant l'installation du pilote mémoire. Chaque écart renvoie à une preuve
relue dans le dépôt (chemin:ligne). Rien n'a été modifié dans la documentation source.

## Écarts relevés

| # | Documentation | Constat dans le code ou la configuration | Preuves |
|---|---|---|---|
| 1 | `AGENTS.md:70` : « no CI pipeline file is currently present » | Un pipeline CI existe : `name: CI`, déclenché sur `pull_request`, qui construit le backend, les tests Domain/Application/Infrastructure, MAUI Android, BackOffice, Website, Catalog, Scan et les conteneurs Worker/Catalog. | `.github/workflows/ci.yml:1-5`, `:23-102` |
| 2 | `AGENTS.md:11` : MAUI « currently `net9.0-*` » | Le projet cible `net10.0-android`. | `src/MauiCashApp/ShopAppVpd.csproj:4` ; `.github/workflows/ci.yml:42` |
| 3 | `AGENTS.md:9` : frontends Angular « `src/BackOffice/` and `src/Website/` » | Les dossiers `src/Catalog` et `src/Scan` existent et sont construits en CI. | `.github/workflows/ci.yml:74-90` |
| 4 | `AGENTS.md:13` : « the three `*.tests` projects » | La solution référence cinq projets de tests (Domain, Worker, Application, Api, Infrastructure). | `src/Backend/Vole_Papillon_Damour.slnx:17-22` |
| 5 | `AGENTS.md:78` et `.github/skills/delivery-workflow/SKILL.md:17-20` : `tools/worktree-dependency-sharing.mjs` | Le fichier n'existe pas dans le dépôt. Un hook `.git/hooks/post-checkout` appelle un script `vpd-worktree-dependency-sharing.mjs` placé hors suivi git. | Vérification de présence (absent) ; `.git/hooks/post-checkout` |
| 6 | `CLAUDE.md:13` : worktree `../Vole-Papillon-Damour-<slug>` ; `SKILL.md:28` : worktree frère | Les worktrees actifs sont sous `.worktrees/` (exclus par `.git/info/exclude`) et certains en frère. La règle n'est pas unique. | `git worktree list` ; `.git/info/exclude` |
| 7 | `AGENTS.md:9` : « Angular 21 » et `AGENTS.md:8` « .NET 10 » | Cohérent avec `global.json:3` (SDK 10.0.404) et `ci.yml:21`. Pas d'écart, noté pour mémoire. | `global.json:3` ; `.github/workflows/ci.yml:21` |

## Éléments non couverts

- Le contenu des chapitres DAT est un squelette : aucune section n'est rédigée.
- Les huit autres décisions candidates (TDD, Aspire, Podman, Books reset, sauvegarde
  de production, Recommandations, Scan hors ligne, MAUI) n'ont pas été proposées :
  le plan est limité à dix entrées.
- Les sources dans la mémoire du projet (`.github/memory/`) ont servi de piste, pas de preuve.
  Les faits seulement repris de cette mémoire sont signalés dans `revue-decisions.md`.
- Le corps de `DatabaseMigrationPolicy`, `LegacyJwt`, les SQL bruts et les endpoints
  n'ont pas été relus un à un.
- Les frontends (BackOffice, Website, Catalog, Scan) n'ont pas été examinés côté code.
- Aucun build ni test d'application n'a été lancé : seule la mémoire a été validée.
