---
title: Project memory contract
description: Rules for reading, proposing and validating durable project memory
author: Project Team
ms.topic: reference
keywords:
  - project-memory
  - Obsidian
  - governance
---

## Purpose

`LLM-Memory/` is a Git-first, cited representation of durable project
knowledge. It helps contributors, Copilot and HVE agents reuse decisions
without making the LLM an authority.

Current code, tests and explicit human decisions remain the sources of truth.
An `accepted` page is a reviewed, scoped and cited project rule.

## Read

1. Read [[manifest.yml|the manifest]].
2. Read [[index|the index]].
3. Follow relevant pages and their sources.
4. Run the deterministic preflight for a planned or changed file scope.

The manifest validates pages under both `LLM-Memory/` and `docs/dat/`. DAT
chapters use IDs `DAT-01` through `DAT-18` and `type: dat-chapter`; they are
validated by the same engine and freshness policy but are not memory index
entries. After a human reviews a page's sources, refresh its fingerprints and
review date with `scripts/project-memory/reverify.ps1 -Id <id>`.

```powershell
pwsh -NoProfile -File scripts/project-memory/check-diff.ps1 `
  -RepoRoot . -Mode Preflight
```

## Write

Use the Project Memory Closeout agent. It must create `draft` or `proposed`
pages through `scripts/project-memory/write-update.ps1`.

Decision pages use `ADR-` identifiers and declare `deciders`, `origin`
(`project`, `hors-catalogue`, or a module mapping) and `supersedes`.

Never copy a conversation transcript into the memory. Capture durable
knowledge, sources, scope, uncertainty and replacement conditions.

## Review

An explicit human approval must name the memory ID, for example:

```text
contoso-architect explicitly approves ADR-EXAMPLE-001 as accepted.
Add it to the index and the log.
```

For a decision, the named approver must appear in `approvals.decision.approvers`
or `approvals.decision.deputies` in the manifest. The writer rejects `accepted`
content without explicit approval evidence and records the approver in the log.
