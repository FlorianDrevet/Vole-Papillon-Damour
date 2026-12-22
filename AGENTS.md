# Copilot Instructions

This repository has been bootstrapped for the actual `Vole-Papillon-Damour` application stack.

## Solution Snapshot

- Open-source repo for the `Vole-Papillon-Damour` application stack
- Backend: **.NET 10** ASP.NET Core API with layered CQRS, in `src/Backend/`
- Web frontends: **Angular 22** apps in `src/BackOffice/`, `src/Website/`, `src/Catalog/`
  (public books catalogue) and `src/Scan/` (triage and cash PWA), sharing `src/SharedUi/`
  through the `@vpd/ui` tsconfig alias
- Background jobs: isolated .NET Worker in `src/Backend/Vole_Papillon_Damour.Worker/`
- Native client: **.NET MAUI** app in `src/MauiCashApp/`, targeting `net10.0-android`, **not
  referenced by `Vole_Papillon_Damour.slnx`** — building the solution does not build it
- Tests: xUnit tests in the five `*.tests` projects (Domain, Application, Infrastructure,
  Api, Worker); each Angular app has its own specs, run locally with `npm test`

> The *bourse aux livres* module is **implemented and in production**, and still evolving.
> Read [`NEXT.md`](NEXT.md) before touching it: it carries the current step and everything
> git cannot (Azure, DNS, tenant, measurements).

## Agents

| Agent | Purpose | File |
|-------|---------|------|
| `dev` | Main entry point for research, routing, memory, and validation | `.github/agents/dev.agent.md` |
| `memory-bootstrap` | Rebootstrap the project memory, agents, and MCP config after structural changes | `.github/agents/memory-bootstrap.agent.md` |
| `architect` | Architecture review and implementation planning | `.github/agents/architect.agent.md` |
| `dotnet-dev` | Backend .NET and MAUI specialist | `.github/agents/dotnet-dev.agent.md` |
| `angular-front` | Angular specialist for `BackOffice` and `Website` | `.github/agents/angular-front.agent.md` |
| `documentation-professor` | Technical documentation and onboarding | `.github/agents/documentation-professor.agent.md` |
| `review-expert` | Pre-merge review and quality gate | `.github/agents/review-expert.agent.md` |
| `vibe-coding-refractaire` | Anti-slop review and maintainability triage | `.github/agents/vibe-coding-refractaire.agent.md` |
| `review-remediator` | Apply the review backlog | `.github/agents/review-remediator.agent.md` |
| `audit-expert` | Technical audits | `.github/agents/audit-expert.agent.md` |
| `dream` | Memory consolidation pass | `.github/agents/dream.agent.md` |
| `merge-main` | Merge helper | `.github/agents/merge-main.agent.md` |
| `pr-manager` | PR conventions | `.github/agents/pr-manager.agent.md` |

## Skills

| Skill | Purpose | File |
|-------|---------|------|
| `memory-management` | Memory update rules and routing | `.github/skills/memory-management/SKILL.md` |
| `graphify-corpus` | Corpus-level architecture and documentation exploration | `.github/skills/graphify-corpus/SKILL.md` |
| `tdd-workflow` | Mandatory TDD cycle | `.github/skills/tdd-workflow/SKILL.md` |
| `audit-workflow` | Audit report format and findings lifecycle | `.github/skills/audit-workflow/SKILL.md` |
| `cqrs-feature` | CQRS workflow for backend features | `.github/skills/cqrs-feature/SKILL.md` |
| `dotnet-patterns` | .NET backend conventions used in this repo | `.github/skills/dotnet-patterns/SKILL.md` |
| `local-auth-testing` | Aspire Keycloak personas and non-interactive local API tokens | `.github/skills/local-auth-testing/SKILL.md` |
| `xunit-unit-testing` | xUnit, FluentAssertions, NSubstitute, AutoFixture conventions | `.github/skills/xunit-unit-testing/SKILL.md` |
| `angular-patterns` | Angular application patterns | `.github/skills/angular-patterns/SKILL.md` |
| `ui-ux-front-saas` | UI guardrails for visible frontend work | `.github/skills/ui-ux-front-saas/SKILL.md` |
| `delivery-workflow` | Mandatory worktree, branch, validation and PR delivery workflow | `.github/skills/delivery-workflow/SKILL.md` |
| `perf-guardrails` | Absolute performance rules (server-side pagination/filtering, EF reads, indexes, timeouts, images…) plus paid/infra recommendations the user accepts or declines | `.github/skills/perf-guardrails/SKILL.md` |
| `implement-handoff` | Execute a validated design handoff (`docs/features/<slug>/HANDOFF.md`): plan, TDD, visual check against mockups, PR | `.agents/skills/implement-handoff/SKILL.md` |
| `book-data-reset` | Safely reset deployed book data while retaining two users and preserving events/news | `.agents/skills/book-data-reset/SKILL.md` |
| `vpd-prod-backup` | Export the production Azure SQL database and Blob containers to a dated Desktop folder; restore guidance | `.agents/skills/vpd-prod-backup/SKILL.md` |
| `archify` | Generate source-backed architecture and flow diagrams | `.agents/skills/archify/SKILL.md` |
| `archify-pr` | Prepare optional diagrams for material PR changes | `.agents/skills/archify-pr/SKILL.md` |

## MCP Resources

- `graphify` via `.vscode/mcp.json` (stdio, `graphify.serve`)
- `github` via `.vscode/mcp.json` with token input

## Always Do

- Keep backend work inside the existing layer boundaries.
- Write tests before executable production changes.
- Update thematic memory after non-trivial work.
- Validate the touched application surface locally: CI (`.github/workflows/ci.yml`) builds every app and runs the Domain, Application and Infrastructure tests, but not the Api, Worker or frontend test suites.
- Apply [`perf-guardrails`](.github/skills/perf-guardrails/SKILL.md) §A to every list/table/search screen, list endpoint, EF query, import/export, image and outbound call. Pagination, filtering and sorting are **always server-side**. Paid or infrastructure options (Redis, CDN, bigger SQL tier…) are only proposed in one line (§B) and never implemented without the user's yes.

## Mandatory delivery workflow

For every request that changes this repository (code, tests, documentation, configuration or generated project files), follow [`.github/skills/delivery-workflow/SKILL.md`](.github/skills/delivery-workflow/SKILL.md) without exception:

- Start in a dedicated new worktree created from the freshly fetched `origin/main`, on a new task branch. Do not implement repository changes directly on `main`, in the primary checkout, or in another task's worktree.
- Before creating a worktree, run `node tools/worktree-dependency-sharing.mjs --install` when that script is available in the current checkout. This idempotently enables the clone-local dependency-sharing hook.
- Keep the task branch isolated, validate the touched surface, and synchronize it with the latest `origin/main` before pushing.
- Push the branch and open a GitHub pull request targeting `main` with a complete, accurate description of the change, validation, limitations and manual checks still required.
- A repository-changing task is not complete until the PR exists and its GitHub link has been returned to the user for validation. Never merge it unless the user explicitly asks for that separately.
- If the required clean base, remote, credentials or GitHub access is unavailable, report the blocker instead of silently changing the workflow.

## Never Do

- Never edit a shared symbol without checking impact first.
- Never introduce a second backend technology path that is not already present.
- Never bypass typed contracts with weakly typed payloads when the schema is known.
- Never commit visible UI changes without checking responsive behavior.

## Architecture diagrams in PR reviews

[archify pr: ask, target=comment]

- For material cross-layer, API-contract, schema, async-flow, retry, or state-machine changes, use `.agents/skills/archify-pr/SKILL.md` to offer an optional source-backed diagram.
- Treat diagrams as navigation aids; source code, tests, and contract evidence remain the review basis. Archify's native Code Analysis currently has no C# adapter, so do not claim native .NET dependency analysis.
- Ask before attaching a diagram to GitHub. Follow the VPD-specific workflow in `docs/development/archify-pr-review.md`.

## graphify

This project has a Graphify knowledge graph at `graphify-out/`.

Rules:

- Before answering architecture or codebase questions, read `graphify-out/GRAPH_REPORT.md` for god nodes and community structure.
- If `graphify-out/wiki/index.md` exists, navigate it instead of reading raw files.
- If the Graphify MCP server is active, use `query_graph`, `get_node`, `get_neighbors`, `get_community`, `god_nodes`, `graph_stats`, and `shortest_path` for graph exploration.
- After modifying code files in this session, run `graphify update .` to keep the graph current (AST-only, no API cost).
