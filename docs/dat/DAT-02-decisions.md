---
title: DAT-02 - Décisions d'architecture
description: Synthèse des décisions d'architecture du dépôt, avec renvoi vers LLM-Memory (à rédiger)
id: DAT-02
type: dat-chapter
status: a-revoir
owner: equipe-engineering
mode: redige
lastVerified: 2026-12-16
sources:
  - path: src/Backend/Directory.Packages.props
    sha256: 20ba8991b6651bea93499b718251f2ea796c8e6f1fee8401584609a90ce9244b
    status: current
  - path: src/Backend/Vole_Papillon_Damour.Api/Program.cs
    sha256: 73c2a857597163f23db1727b35eb32837766b9faf4f53f1138b4ca1496ead163
    status: current
  - path: src/Backend/Vole_Papillon_Damour.Worker/Program.cs
    sha256: a64160b822d4a8753c7dc4c7fa8a3736400af0728959ea7d3930aa7b8b09fc70
    status: current
---

# DAT-02 - Décisions d'architecture

> [!NOTE]
> Chapitre rédigé à partir du dépôt, en attente de relecture de l'architecte (statut `a-revoir`).
> Les décisions ADR-001 à ADR-010 sont en `proposed` dans `LLM-Memory/decisions/` : aucune n'est acceptée.

## Style architectural

### Couches backend

Les références de projet imposent le sens des dépendances suivant :

- Domain : aucune référence de projet (`src/Backend/Vole_Papillon_Damour.Domain/Vole_Papillon_Damour.Domain.csproj`).
- Application → Domain (`src/Backend/Vole_Papillon_Damour.Application/Vole_Papillon_Damour.Application.csproj:11`).
- Contracts → Domain (`src/Backend/Vole_Papillon_Damour.Contracts/Vole_Papillon_Damour.Contracts.csproj:11`).
- Infrastructure → Application (`src/Backend/Vole_Papillon_Damour.Infrastructure/Vole_Papillon_Damour.Infrastructure.csproj:39`).
- Api → Contracts, Application, Infrastructure (`src/Backend/Vole_Papillon_Damour.Api/Vole_Papillon_Damour.Api.csproj:33-35`).
- Worker → Application, Infrastructure (`src/Backend/Vole_Papillon_Damour.Worker/Vole_Papillon_Damour.Worker.csproj:24-25`).

Application ne référence pas Infrastructure. L'assemblage est fait à la racine de composition : `Api/Program.cs:94-97` et `Worker/Program.cs:28-32` appellent `AddInfrastructure`.

### CQRS et validation

- MediatR `14.1.0` (`src/Backend/Directory.Packages.props:28`), enregistré par `src/Backend/Vole_Papillon_Damour.Application/DependencyInjection.cs:41` avec `RegisterServicesFromAssemblies`.
- FluentValidation `12.2.0` (`src/Backend/Directory.Packages.props:24`), enregistré par `DependencyInjection.cs:47`.
- Mapster `10.0.7` est référencé (`Directory.Packages.props:26`) ; son usage n'a pas été vérifié. À confirmer par l'architecte.
- Les versions des paquets sont centralisées dans `src/Backend/Directory.Packages.props`.

### Worker isolé

- Azure Functions en worker isolé (`src/Backend/Vole_Papillon_Damour.Worker/Program.cs:20`).
- Les migrations sont désactivées côté Worker (`Worker/Program.cs:30`) et l'authentification n'est pas enregistrée (`Worker/Program.cs:31`).
- Déclencheurs relevés :
  - `Sweep` toutes les heures (`Worker/BookSweepFunction.cs:18`) ;
  - rafraîchissement du tableau de bord toutes les 10 minutes (`Worker/AdminDashboardSnapshotFunction.cs:16`) ;
  - `FairDigest` planifié par configuration (`Worker/FairDigestFunction.cs:21`) ;
  - `Enrich` lancé par HTTP, exécuté par une orchestration Durable (`Worker/BookEnrichmentFunction.cs:14-17`).
- Les déclencheurs HTTP utilisent `AuthorizationLevel.Function` (`Worker/BookEnrichmentFunction.cs:14,28`).

### Points transverses

- Authentification : schéma `Bearer` composite qui route vers Entra, Keycloak ou l'ancien schéma `LegacyJwt` (`src/Backend/Vole_Papillon_Damour.Infrastructure/DependencyInjection.cs:387-391`, `:440`, `:468`, `:488-517`). Détail dans DAT-04.
- Limitation de débit : `Api/Program.cs:99-101`, avec les valeurs par défaut de 10 requêtes par visiteur et par heure pour la recherche publique et de 20 références par jour pour les favoris.
- Télémétrie Azure Monitor activée seulement si la chaîne de connexion est présente (`Api/Program.cs:80-89`).

## Décisions retenues

Les décisions ci-dessous sont proposées, non acceptées (`LLM-Memory/decisions/`) :

| Identifiant | Titre | Statut |
|---|---|---|
| ADR-001 | Livraison par worktree depuis origin/main et pull request vers main | proposed |
| ADR-002 | Backend en couches avec CQRS, MediatR et FluentValidation | proposed |
| ADR-003 | Traitements d'arrière-plan dans un Worker isolé sans migration | proposed |
| ADR-004 | Authentification Entra External ID en déploiement et Keycloak seulement en local | proposed |
| ADR-005 | Infrastructure Azure décrite en Bicep et déployée par workflow GitHub Actions | proposed |
| ADR-006 | Migrations EF Core appliquées par workflow avant la mise en service | proposed |
| ADR-007 | Livre identifié par son ISBN-13 persisté dans Books.Isbn13 | proposed |
| ADR-008 | Pagination, filtre, tri et recherche toujours côté serveur | proposed |
| ADR-009 | Noms de ressources « dev » traités comme production | proposed (statut confirmé par l'auteur le 2026-12-16) |
| ADR-010 | Claude conçoit une fonctionnalité et Codex l'implémente à partir de HANDOFF.md | proposed |

Le détail des preuves est dans les pages ADR et dans `docs/memoire-pilote/revue-decisions.md`.

## Alternatives écartées

Aucune alternative écartée n'est documentée dans les pages ADR ni dans les sources de ce chapitre. À confirmer par l'architecte.

## Sources

- `src/Backend/Directory.Packages.props`
- `src/Backend/Vole_Papillon_Damour.Domain/Vole_Papillon_Damour.Domain.csproj`, `Vole_Papillon_Damour.Application/Vole_Papillon_Damour.Application.csproj`, `Vole_Papillon_Damour.Contracts/Vole_Papillon_Damour.Contracts.csproj`, `Vole_Papillon_Damour.Infrastructure/Vole_Papillon_Damour.Infrastructure.csproj`, `Vole_Papillon_Damour.Api/Vole_Papillon_Damour.Api.csproj`, `Vole_Papillon_Damour.Worker/Vole_Papillon_Damour.Worker.csproj`
- `src/Backend/Vole_Papillon_Damour.Application/DependencyInjection.cs`
- `src/Backend/Vole_Papillon_Damour.Api/Program.cs`
- `src/Backend/Vole_Papillon_Damour.Worker/Program.cs`, `BookSweepFunction.cs`, `AdminDashboardSnapshotFunction.cs`, `FairDigestFunction.cs`, `BookEnrichmentFunction.cs`
- `src/Backend/Vole_Papillon_Damour.Infrastructure/DependencyInjection.cs`
- `LLM-Memory/decisions/ADR-001.md` à `ADR-010.md` (statuts et titres)
- `docs/memoire-pilote/revue-decisions.md`

