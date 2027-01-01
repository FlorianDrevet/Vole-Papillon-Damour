# Revue des décisions proposées (pilote mémoire)

Statut : toutes les pages sont en `proposed`. Aucune n'est acceptée. Une page n'est
acceptée qu'après approbation nommée par l'architecte, conformément à
`LLM-Memory/manifest.yml` (`approvals.decision`, à renseigner).

Légende des verdicts : **confirmée** (chaque source citée a été relue et le fait
vérifié) ; **à corriger** (une affirmation ou une source est fausse ou manquante) ;
**non vérifiable** (le dépôt ne permet pas de trancher).

| Identifiant | Titre | Verdict | Preuves relues (chemin:ligne) | Remarques |
|---|---|---|---|---|
| ADR-001 | Livraison par worktree depuis origin/main et PR vers main | **corrigée** (script présent ; emplacement des worktrees à trancher) | `AGENTS.md:73-81` ; `.github/skills/delivery-workflow/SKILL.md:25-31`, `:105` ; `tools/worktree-dependency-sharing.mjs` (suivi par git, présent sur `origin/main`) ; `docs/development/worktree-dependency-sharing.md` ; `.git/hooks/post-checkout` et helper `vpd-worktree-dependency-sharing.mjs` dans le répertoire hooks du checkout principal | La revue initiale disait le script absent : c'était faux, la page est corrigée. Reste à trancher : `CLAUDE.md:13` et `SKILL.md:28` prévoient un worktree frère, alors que `.worktrees/` (exclu par `.git/info/exclude` du dépôt principal) et des worktrees frères coexistent. |
| ADR-002 | Backend en couches, CQRS, MediatR et FluentValidation | **confirmée** | `.github/copilot-instructions.md:17` ; `src/Backend/Directory.Packages.props:24-25`, `:28` ; `AGENTS.md:67` | Les règles détaillées de couches (`cqrs-feature/SKILL.md`) ne sont pas relues. |
| ADR-003 | Worker isolé, sans migration | **confirmée** | `src/Backend/Vole_Papillon_Damour.Worker/Program.cs:30` ; `infra/modules/ContainerApp/functionContainerApp.module.bicep:48` ; `infra/main.bicep:1740` ; `.github/workflows/worker-deploy.yml:3` | Question ouverte : `worker-deploy.yml` est manuel alors que `books-runtime-deploy.yml` (`infra/README.md:263`) déploie API et Worker ensemble. |
| ADR-004 | Entra External ID en déploiement, Keycloak en local | **corrigée et confirmée** | `src/Backend/Vole_Papillon_Damour.AppHost/Program.cs:49`, `:67` ; `src/Backend/Vole_Papillon_Damour.Api/Program.cs:68-70` ; `infra/main.bicep:1471-1473` ; `src/Backend/Vole_Papillon_Damour.Api/appsettings.json:12` ; `src/Backend/Vole_Papillon_Damour.Infrastructure/DependencyInjection.cs:50`, `:440`, `:516` ; `infra/entra/README.md` | `LegacyJwt` n'est pas dans `Api/Program.cs` mais dans `Infrastructure/DependencyInjection.cs`, appelé par `Api/Program.cs:94` : la page est corrigée. Date de retrait non documentée (ouvert). Le schéma Keycloak existe dans Infrastructure mais n'est actif que si `Authentication:Provider` vaut `Keycloak`. |
| ADR-005 | Infrastructure en Bicep, déployée par workflow | **confirmée** | `infra/main.bicep:451`, `:467` ; `infra/README.md:257-263`, `:328-331` ; `.github/workflows/infra-deploy.yml:26` | La règle « Bicep sans effet tant que Infra - deploy n'a pas tourné » vient de la mémoire (`08-runtime-and-orchestration.md:20`), non vérifiée dans le workflow. |
| ADR-006 | Migrations EF appliquées par workflow | **confirmée** | `.github/workflows/api-deploy.yml:15-18`, `:92-93` ; `.github/workflows/books-runtime-deploy.yml:12-15`, `:96-97` ; `src/Backend/Vole_Papillon_Damour.Api/Program.cs:96-98` | Le corps de `DatabaseMigrationPolicy.ShouldRunOnStartup` n'a pas été relu. |
| ADR-007 | ISBN-13 persisté dans Books.Isbn13 | **confirmée** | `src/Backend/Vole_Papillon_Damour.Infrastructure/Persistence/Configurations/BookConfiguration.cs:13`, `:23`, `:28` | Les SQL bruts existants ne sont pas relus un à un. |
| ADR-008 | Listes et recherches côté serveur | **confirmée** | `.github/skills/perf-guardrails/SKILL.md:33-35` ; `AGENTS.md:71` | Non audité endpoint par endpoint. |
| ADR-009 | Ressources « dev » traitées comme production | **confirmée par l'auteur le 2026-12-16** | `infra/parameters/main.dev.bicepparam:7` ; `.github/workflows/api-deploy.yml:26`, `:31` ; `infra/README.md:3-7` ; confirmation écrite de l'auteur | Le fond n'est pas modifié. Le statut « production » ne se vérifie pas dans le code : il repose sur la confirmation de l'auteur, consignée dans la page. |
| ADR-010 | Claude conçoit, Codex implémente | **confirmée** | `CLAUDE.md:11-15` ; `AGENTS.md:54` (skill `implement-handoff`) | Aucun contrôle automatique de cette répartition. |


## Suivi après correction

1. **ADR-001** : corrigée. Le script existe ; la page ne le dit plus absent. Reste ouvert : trancher l'emplacement des worktrees (frère ou `.worktrees/`) avant acceptation.
2. **ADR-004** : corrigée. `LegacyJwt` est localisé dans `Infrastructure/DependencyInjection.cs`. Reste ouverte la date de retrait du schéma, non documentée dans le dépôt.
3. **ADR-009** : confirmée par l'auteur le 2026-12-16, telle qu'écrite. Le fond n'a pas été modifié.

## Liste d'acceptation

Les pages confirmées (ADR-002, ADR-003, ADR-005, ADR-006, ADR-007, ADR-008, ADR-010) et les pages corrigées (ADR-001, ADR-004, ADR-009) restent en `proposed`. Elles ne peuvent être acceptées qu'après renseignement de l'architecte et de son suppléant dans `LLM-Memory/manifest.yml` (`approvals.decision`, encore vide), puis par une phrase explicite de l'approbateur nommé. Aucune acceptation n'a été faite ici.

