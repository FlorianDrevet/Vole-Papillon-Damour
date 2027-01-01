# Pilote de mémoire décisionnelle : runbook

Ce dossier décrit l'installation pilote du moteur de mémoire (module `memoire`) dans
Vole-Papillon-Damour. Rien n'est accepté, commité, poussé ni activé côté Azure DevOps.

## Ce qui est fait

Branche `feature/memoire-pilote` créée depuis `origin/main` (`90f5c52c`), dans le
worktree `.worktrees/memoire-pilote`. Tout le travail est non commité.

- **Moteur** (copie de `reference/` du module `memoire` de portulan, `origin/main`
  `bc3be21`, version 1.1.1) : `LLM-Memory/`, `scripts/project-memory/`,
  `.github/skills/project-memory/`, `.github/agents/project-memory-*.agent.md`,
  `.github/prompts/project-memory-*.prompt.md`, `seeding/seed-plan.example.json`.
- **Procédure copiée** : `docs/memoire-pilote/moteur/{README,SETUP,SEEDING}.md`.
- **Fusion manuelle** : bloc « Project memory (décisions) » ajouté à la fin de
  `.github/copilot-instructions.md`. Aucune règle existante supprimée.
- **Manifeste** : rôle `architect` ; `approvers` et `deputies` vides, marqués
  `TODO(auteur)` ; racine `docs/dat` ; préfixe `ADR-`.
- **Seed (5a-2)** : `seeding/seed-plan.json`, 10 décisions `ADR-001` à `ADR-010`, toutes
  en `proposed` dans `LLM-Memory/decisions/`. Lint et check-diff vérifiés.
- **Revue** : `docs/memoire-pilote/revue-decisions.md` (verdicts et preuves).
- **DAT (5a-3, rédaction)** : `docs/dat/` avec `README.md` et DAT-01 à DAT-05 en `a-revoir` (en attente de relecture de l'architecte). Chaque chapitre est rédigé à partir du dépôt, avec des renvois `chemin:ligne`, une section « Sources » et les points « À confirmer par l'architecte ». Le front matter (sources empreintées) n'a pas changé.
- **Corrections du 2026-12-16** : ADR-001 (le script `tools/worktree-dependency-sharing.mjs` existe ; l'emplacement des worktrees reste ouvert), ADR-004 (`LegacyJwt` est dans `Infrastructure/DependencyInjection.cs`), ADR-009 (confirmée par l'auteur, fond inchangé). `seeding/seed-plan.json` est aligné sur ces pages.
- **Rapport d'écarts** : `docs/memoire-pilote/rapport-ecarts.md`.

## Résultats des contrôles (worktree, 2026-12-16)

| Contrôle | Code de sortie | Remarque |
|---|---:|---|
| `lint.ps1 -RepoRoot .` | 1 | Une seule erreur : approbateurs vides (voulu). |
| `check-diff.ps1 -Mode Preflight` | 1 | Même erreur. Les empreintes DAT sont à jour. |
| Tests de régression du moteur (`tests/test.ps1` du module, lancé sur la copie `reference/` de `origin/main`) | 0 | Lancé hors worktree : le dépôt ne contient pas `scripts/project-memory/test.ps1`. |
| `seed.ps1 -CheckOnly` | 0 | 10 entrées valides. |
| `seed.ps1` (écriture) | 1 | Pages écrites ; le lint final échoue sur la seule erreur des approbateurs. |

## Écarts d'installation à connaître

- **Module non installable selon sa recette.** `module.yaml` le déclare `maturity:
  planned`, `plannedFor: lot 5b`, et `recipe/memoire.md` indique « N'appliquez aucune
  modification à partir de ce module ». L'installation a été faite à la demande de
  l'auteur, à la main, sans script `setup-project-memory.ps1` (absent du module).
- **Version** : `origin/main` de portulan est en 1.1.1 ; la copie locale est en 1.0.2.
- **Pipeline absente** : `pipelines/memory-validation.yml` n'est pas fourni par le
  module. Non inventée.
- **Hébergement** : le dépôt a pour remote GitHub (`FlorianDrevet/Vole-Papillon-Damour`).
  La procédure parle de Build Validation Azure DevOps : ce n'est pas applicable tel quel.
  Il faudra une protection de branche GitHub avec contrôle requis, ou un pipeline Azure
  DevOps si l'équipe en utilise un autre pour ce dépôt.
- **Préfixe `ADR-`** : choix par défaut du cadrage, à valider.
- **Numérotation DAT** : DAT-01 à DAT-05 choisis ici ; le module impose seulement la plage
  DAT-01 à DAT-18. Titres et ordre à valider.
- **`related` vide** dans le seed : aucun lien wiki posé, pour éviter les liens cassés.
- **Lignes de preuve** : les sources du seed sont des fichiers. Les numéros de ligne
  figurent dans les résumés et dans `revue-decisions.md`.

## Ce qui reste (à faire ou à décider)

Limite connue : le moteur ne peut pas lire les sources sous `.github/` dans la CI Linux (erreur « Could not find item … .github », non reproduite sous Windows). Les trois workflows de déploiement cités par DAT-05 ne sont donc pas suivis par empreinte ; leurs renvois restent dans le corps du chapitre. À remonter à l'équipe portulan.

Ordre recommandé (mis à jour le 2026-12-16) :

1. **Architecte** : `florian.drevet@magellangroup.eu` déclaré dans `approvals.decision.approvers` (manifeste) et dans `deciders` des pages acceptées. **Suppléant** : toujours `TODO(auteur)`, à renseigner.
2. **Préfixe** : `ADR-` confirmé.
3. **Emplacement du DAT** : `docs/dat/` et DAT-01 à DAT-05 confirmés.
4. **ADR-004 corrigée, ADR-009 confirmée par l'auteur** (2026-12-16, `revue-decisions.md`). **ADR-001** : reste à trancher l'emplacement des worktrees (`CLAUDE.md:13` prévoit un worktree frère, la pratique utilise aussi `.worktrees/`), donc non acceptée.
5. **Acceptations faites** (approbation de l'auteur, journal `LLM-Memory/log.md`) : ADR-002, 003, 004, 005, 006, 007, 008, 009, 010. Restent : ADR-001 (après tranchage des worktrees) et un point ouvert sur la date de retrait de `LegacyJwt` (ADR-004). Chaque acceptation passe par `write-update.ps1 -AllowAccepted -HumanApproval`. Ne pas éditer à la main.
6. **Relecture des chapitres DAT** (`a-revoir`) par l'architecte, qui lève les points « À confirmer par l'architecte ». Les sources citées dans le corps ne sont pas dans le front matter : ajouter ces sources et leurs empreintes relève de `reverify.ps1`, à lancer après relecture humaine seulement.
7. **Contrôles en PR (non activés)** :
   - écrire `pipelines/memory-validation.yml` (ou un workflow GitHub Actions) qui lance
     `lint.ps1` et `check-diff.ps1 -Mode Preflight`, et publie l'artefact
     `memory-validation` ;
   - déclencher sur les chemins `LLM-Memory/**`, `docs/dat/**`, `scripts/project-memory/**`,
     `seeding/**` ;
   - faire de ce contrôle une exigence de la branche par défaut (`main`, à confirmer) avec
     les permissions de lecture seule du dépôt ;
   - ne pas l'activer avant validation de la revue.
8. **Observation d'un mois** : suivre les faux positifs et le coût de maintenance avant
   d'étendre la mémoire.
9. **Branche de base** : confirmer `main` (le dépôt ne parle que de `main`).
10. **Version du moteur** : décider si l'équipe attend un module livré (`maturity` à
    passer de `planned`) ou valide l'installation pilote telle quelle.
11. **Points relevés, à traiter par l'auteur** (non corrigés ici, hors périmètre) :
    - une connection string Application Insights a été commitée puis retirée, mais reste dans l'historique git : la clé est à révoquer côté Azure (`infra/README.md:311-314`) ;
    - une adresse e-mail personnelle est écrite en clair dans `infra/parameters/main.dev.bicepparam:265` (valeur non reproduite ici) ;
    - `.github/copilot-instructions.md:18-19` indique Angular 21 et MAUI `net9.0-android`, alors que le code indique Angular 22 (`src/BackOffice/package.json:25`) et `net10.0-android` (`src/MauiCashApp/ShopAppVpd.csproj:4`) ;
    - le CI n'exécute pas les tests `Api.tests` ni `Worker.tests` (`.github/workflows/ci.yml:29-36`) ;
    - `MEMORY.md:13` et `infra/README.md:21-30` se contredisent sur la conservation des ressources West Europe.

## Hors périmètre de cette installation

Aucun commit, push, merge ni PR. Aucune acceptation de décision. Aucune écriture Azure
DevOps, aucune création de pipeline ni de politique. Les fichiers non suivis de la branche
d'origine (`feat/book-labels`, suppressions de polices et autres) n'ont pas été touchés.
