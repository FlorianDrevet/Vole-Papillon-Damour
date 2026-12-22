---
title: DAT-01 - Contexte et périmètre
description: Contexte métier, périmètre applicatif et contraintes du DAT (à rédiger)
id: DAT-01
type: dat-chapter
status: a-revoir
owner: equipe-engineering
mode: redige
lastVerified: 2026-12-16
sources:
  - path: AGENTS.md
    sha256: 8b6b504c0ca7d9c6d3525c603099cace6e95ace90404e363793aa7e0885b7cd7
    status: current
  - path: CLAUDE.md
    sha256: 5d0cc0ec597b1b1e9491f234ed6f76342edb6fcd996c72bff3c85ddd0eae37fc
    status: current
  - path: MEMORY.md
    sha256: 02401648cf692909f7cea19417655636169319c3c2a3b343992353daf9faeacb
    status: current
---

# DAT-01 - Contexte et périmètre

> [!NOTE]
> Chapitre rédigé à partir du dépôt, en attente de relecture de l'architecte (statut `a-revoir`).
> Les points marqués « À confirmer par l'architecte » ne sont pas vérifiés dans le dépôt.

## Contexte métier

Le dépôt porte l'application de l'association Vole Papillon d'Amour : le nom de l'association apparaît comme expéditeur des e-mails d'alerte (`infra/main.bicep:231`). Le travail en cours porte sur la « bourse aux livres » (`NEXT.md:1`).

Le périmètre fonctionnel est visible dans les contrôleurs de l'API enregistrés dans `src/Backend/Vole_Papillon_Damour.Api/Program.cs:144-159` : comptes membres, actualités, livres (catalogue, administration, références bibliographiques, livres rares), demandes de livres non trouvés et saisies manuelles, encaissement (`CheckoutPassageController`), produits, commandes et événements (`Controllers/AssoEventsController/`).

## Périmètre applicatif

| Composant | Rôle | Preuve |
|---|---|---|
| API | API HTTP ASP.NET Core, .NET 10 | `src/Backend/Vole_Papillon_Damour.Api/Vole_Papillon_Damour.Api.csproj:4` |
| Worker | Traitements en arrière-plan : rattrapage et enrichissement des livres, livraison des alertes (`Worker/BookSweepFunction.cs:32-34`), digest, tableau de bord | Azure Functions isolé, `src/Backend/Vole_Papillon_Damour.Worker/Vole_Papillon_Damour.Worker.csproj:1,4` ; `Worker/Program.cs:20` ; `Worker/BookSweepFunction.cs:16` ; `Worker/FairDigestFunction.cs:19` |
| BackOffice | Administration, Angular | `src/BackOffice/package.json:25` (`@angular/core` `^22.2.6`) |
| Website | Site public rendu côté serveur, Angular SSR | `src/Website/package.json:32` (`@angular/ssr` `^22.2.7`) |
| Catalog | Catalogue public de livres, Angular SSR | `src/Catalog/package.json:28` (`@angular/ssr` `^22.2.7`) |
| Scan | Scanette PWA (ISBN, tri, ventes) | `src/Scan/package.json:29` (`@angular/service-worker` `^22.2.6`) |
| Client MAUI | Caisse, Android uniquement | `src/MauiCashApp/ShopAppVpd.csproj:4` (`net10.0-android`) ; hors de `src/Backend/Vole_Papillon_Damour.slnx` (aucune référence) |
| AppHost | Orchestration locale Aspire : API, Worker, SQL Server, stockage, Keycloak | `src/Backend/Vole_Papillon_Damour.AppHost/Program.cs:39-54` |

Données : SQL Server via EF Core (`src/Backend/Vole_Papillon_Damour.Infrastructure/DependencyInjection.cs:78-79`) et stockage Blob avec six conteneurs d'images (`infra/main.bicep:993-1016`).

Les composants sont sur les environnements décrits dans DAT-03 et les déploiements décrits dans DAT-05.

## Contraintes

- Couches backend : Domain, Application, Infrastructure, Contracts, Api (détail dans DAT-02).
- Livraison : chaque modification passe par un worktree créé depuis `origin/main`, puis une pull request vers `main` ; pas de fusion sans demande explicite (`AGENTS.md:77-81`).
- Pagination, filtre, tri et recherche toujours côté serveur (`AGENTS.md:71`).
- Ressources dont le nom contient `dev` : traitées comme production (ADR-009, proposition confirmée par l'auteur le 2026-12-16 ; `infra/parameters/main.dev.bicepparam:7` ; `infra/README.md:3-7`).
- Région cible : France Central (`infra/parameters/main.dev.bicepparam:8`). Le groupe de ressources d'origine reste en West Europe (`infra/README.md:5-7`).
- Origines CORS : liste en configuration (`src/Backend/Vole_Papillon_Damour.Api/appsettings.json:30-37`). Sans liste, l'API accepte toute origine (`Api/Program.cs:51`).
- Un seul fichier de paramètres de déploiement est présent : `infra/parameters/main.dev.bicepparam`. Aucun paramètre de production séparé n'a été trouvé. À confirmer par l'architecte.

## Écarts relevés dans le dépôt

- Versions : `.github/copilot-instructions.md:18-19` indique Angular 21 et MAUI `net9.0-android`. Le code indique Angular `^22.2.6` (`src/BackOffice/package.json:25`) et `net10.0-android` (`src/MauiCashApp/ShopAppVpd.csproj:4`). Le fichier d'instructions est à corriger. À confirmer par l'architecte.
- Ancienne région : `infra/README.md:24-30` indique que les anciennes ressources West Europe sont retirées après le basculement du 14 octobre 2026, alors que `MEMORY.md:13` demande de garder les ressources West Europe jusqu'à confirmation de suppression par le propriétaire. À confirmer par l'architecte.

## Sources

- `AGENTS.md`, `CLAUDE.md`, `MEMORY.md`, `NEXT.md`
- `.github/copilot-instructions.md`, `.github/memory/01-solution-overview.md` (contexte, non normatif)
- `src/Backend/Vole_Papillon_Damour.slnx`, `src/Backend/Vole_Papillon_Damour.Api/Program.cs`, `src/Backend/Vole_Papillon_Damour.Api/appsettings.json`, `src/Backend/Vole_Papillon_Damour.Api/*.csproj`
- `src/Backend/Vole_Papillon_Damour.Worker/Program.cs`, `BookSweepFunction.cs`, `FairDigestFunction.cs`, `*.csproj`
- `src/Backend/Vole_Papillon_Damour.AppHost/Program.cs`
- `src/Backend/Vole_Papillon_Damour.Infrastructure/DependencyInjection.cs`
- `src/BackOffice/package.json`, `src/Website/package.json`, `src/Catalog/package.json`, `src/Scan/package.json`
- `src/MauiCashApp/ShopAppVpd.csproj`, `src/MauiCashApp/ShopAppVpd.slnx`
- `infra/main.bicep`, `infra/README.md`, `infra/parameters/main.dev.bicepparam`
- `.github/workflows/ci.yml`

