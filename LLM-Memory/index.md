---
title: Project memory index
description: Navigation for decisions, components, architecture and runbooks
author: Project Team
ms.topic: reference
keywords:
  - index
  - project-memory
---

> [!NOTE]
> `accepted` entries are reviewed and cited. `draft`, `proposed` and
> `candidate` entries are not normative until a human accepts them.

## Navigation

- [[decisions/README|Decisions]]
- [[components/README|Components]]
- [[architecture/README|Architecture]]
- [[runbooks/README|Runbooks]]
- [[glossary/README|Glossary]]
- [[log|Audit log]]

## Accepted entries

- [[decisions/ADR-002|ADR-002]] : Backend en couches avec CQRS, MediatR et FluentValidation
- [[decisions/ADR-003|ADR-003]] : Traitements d'arrière-plan dans un Worker isolé sans migration
- [[decisions/ADR-004|ADR-004]] : Authentification Entra External ID en déploiement et Keycloak seulement en local
- [[decisions/ADR-005|ADR-005]] : Infrastructure Azure décrite en Bicep et déployée par workflow GitHub Actions
- [[decisions/ADR-006|ADR-006]] : Migrations EF Core appliquées par workflow avant la mise en service
- [[decisions/ADR-007|ADR-007]] : Livre identifié par son ISBN-13 persisté dans Books.Isbn13
- [[decisions/ADR-008|ADR-008]] : Pagination, filtre, tri et recherche toujours côté serveur
- [[decisions/ADR-009|ADR-009]] : Noms de ressources « dev » traités comme production
- [[decisions/ADR-010|ADR-010]] : Claude conçoit une fonctionnalité et Codex l'implémente à partir de HANDOFF.md

## Proposed or candidate entries

- [[decisions/ADR-001|ADR-001]] : Livraison par worktree depuis origin/main et pull request vers main (emplacement des worktrees à trancher)

## Indexing rules

- Use one stable ID per entry.
- Add a concise summary and a vault-root wikilink for every entry.
- Keep accepted IDs immutable.
- Supersede an accepted page with a new ID and a `supersededBy` link.
- Run `lint.ps1` after updating the index.
