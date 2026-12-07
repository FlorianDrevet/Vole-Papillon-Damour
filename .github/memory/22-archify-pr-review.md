# Archify PR Review

## Decision

- Installed the official Archify `archify` and `archify-pr` skills locally in `.agents/skills/`, pinned by `skills-lock.json` to the `archify.si` source (Archify v3.3.5).
- Repository mode is `[archify pr: ask, target=comment]`: offer a view for material changes, and attach it only after the PR author agrees.
- This adds a visual explanation workflow, not an Archify .NET analyzer. The installed native Code Analysis module has no C# adapter.

## Appropriate PRs

Offer a diagram when a change materially affects at least one of these:

- responsibilities or topology across multiple backend layers/services;
- a public API or client contract;
- a database schema or relationship;
- an asynchronous workflow, retry, idempotency rule, or state transition.

Skip docs-only, formatting, test-only, and small single-point changes. For VPD, an architecture view can orient a cross-layer change; a sequence view can show API-to-Application-to-Infrastructure calls; a workflow or lifecycle view can show Worker state, retries, and outcomes; an ERD can explain a schema change.

## Review Method

1. Use the `archify-pr` workflow against the forge's three-dot diff, pinned to the merge base and PR head.
2. Select only views that clarify the changed behavior and its immediate neighbors. Cite exact source paths and relevant lines.
3. Use the diagram as a map: inspect the cited diff, contracts, and tests before reaching a review conclusion.
4. Run Archify validation/build and attachment dry-run before attaching. Ask before posting a GitHub comment or attachment.

## .NET Boundary

Agent-authored diagrams can describe .NET flows based on source inspection. They are not a native static dependency graph: Archify v3.3.5 Code Analysis does not include C#. Do not claim C# coupling, dependency, hotspot, or impact analysis unless a future version or an explicitly configured external analyzer supplies that evidence. Archify can import SARIF findings from an external .NET analyzer, but imported C# files do not join its dependency graph; no SARIF source is configured here.

## References

- Project-specific usage: `docs/development/archify-pr-review.md`.
- Upstream PR workflow: <https://github.com/tt-a1i/archify/blob/main/archify/references/pr-review.md>.
- Upstream Code Analysis language support: <https://github.com/tt-a1i/archify/blob/main/archify/modules/code-analysis/README.md>.
- Upstream external diagnostics and SARIF behavior: <https://github.com/tt-a1i/archify/blob/main/archify/modules/code-analysis/docs/EXTERNAL-DIAGNOSTICS.md>.
