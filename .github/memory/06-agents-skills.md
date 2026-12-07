# 06 - Agents And Skills

## Generated Agents

- `dev` - main orchestrator
- `memory-bootstrap` - rebootstrap agent for future structural changes
- `architect` - architecture analysis and implementation planning
- `dotnet-dev` - backend .NET and MAUI specialist for this repository
- `angular-front` - Angular web specialist for `BackOffice` and `Website`
- `documentation-professor` - docs and onboarding
- `review-expert` - pre-merge review
- `vibe-coding-refractaire` - anti-slop technical review
- `review-remediator` - review backlog remediation
- `audit-expert` - technical audits
- `dream` - memory consolidation
- `merge-main` - semantic merge helper
- `pr-manager` - PR conventions
- `memory` - deprecated redirect to `dev`

## Backend Routing Rule

- This repository has a .NET backend and no verified Python backend.
- Backend and MAUI tasks route to `dotnet-dev`.
- Angular web tasks route to `angular-front`.

## Source Of Truth Note

- Treat this file and `MEMORY.md` as the source of truth for the active project stack.
- Some generic bootstrap-oriented agent files may still mention optional Graphify, Python, or Aspire branches; those are not the active runtime stack of this repository.

## Active Skills

- Base: `memory-management`, `graphify-corpus`, `tdd-workflow`, `audit-workflow`
- Backend: `cqrs-feature`, `dotnet-patterns`, `xunit-unit-testing`
- API persona smoke tests: `local-auth-testing` (Aspire Keycloak seeded users and API tokens)
- Frontend: `angular-patterns`, `ui-ux-front-saas`
- Operations: `book-data-reset` for explicitly requested SQL books-data resets that preserve events and news; `vpd-prod-backup` for explicit local backups of the user's production Azure SQL and Blob data
- PR visualization: `archify` and `archify-pr` v3.3.5; offer source-backed views for material changes and ask before attaching to GitHub

## Archify And .NET Scope

- `archify-pr` can create agent-authored architecture, sequence, workflow, and lifecycle views from the pinned PR diff, including .NET code when cited against repository sources.
- The installed Archify v3.3.5 native Code Analysis module has no C# adapter. Do not describe agent-authored views as an automatically extracted .NET dependency graph.
- Use diagrams to orient a review, then verify the cited code, contracts, and tests. The default repository policy is ask-before-attach (`[archify pr: ask, target=comment]`).
- VPD-specific triggers, diagram choices, and review steps are in `docs/development/archify-pr-review.md`.

## Mutation Review

- `src/Backend/.config/dotnet-tools.json` pins `dotnet-stryker` 5.1.0. For nontrivial tested Domain/Application/Worker logic, agents run targeted Stryker.NET with `-m` file filters after green tests; the solution uses xUnit v2/VSTest, so keep Stryker's default runner. Review `Survived` and `NoCoverage` mutants and justify equivalents; do not use mutation score as a target or mutate DI/EF wiring/migrations.
- `vibe-coding-refractaire` treats missing targeted mutation evidence as a review gap for behavior-changing backend/Worker logic, while retaining explicit boundary tests for FluentValidation rules.

## Skills Not Generated

- `python-patterns` is not part of the active project stack.
- No CI/CD-specific skill was generated; the repository CI entry point is `.github/workflows/ci.yml`.

## Routing Heuristics

- Shared backend symbol change -> perform structural impact review first, then use `dotnet-dev`
- Angular UI or state change -> `angular-front`, plus `ui-ux-front-saas` for visible UI work
- Cross-surface contract change -> backend first, then Angular and MAUI follow-up validation
- API authorization smoke test -> load `local-auth-testing` and use a seeded Keycloak persona
