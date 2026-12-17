---
description: "Close a completed change by proposing cited Obsidian memory updates or recording that no durable project knowledge was created."
argument-hint: "Task, phase, diff, or RPI changes record"
agent: "Project Memory Closeout"
---

# Close Out Project Memory

## Outcome

Review the completed change and produce a bounded, reviewable project-memory
update. Use the Project Memory Closeout agent and preserve the
Obsidian-compatible Markdown contract. If a prior proposal is present, the
user may explicitly approve its memory ID in a later message; continue the
closeout and complete the page, index and log actions instead of repeating a
non-executable next step.

## Input

Task or changed paths: ${input:task:Describe the completed task, phase, diff, or RPI changes record}

## Required result

Return `memory-update: proposed`, `memory-update: updated`, or `memory-update: none`.

For a proposal, include memory IDs, changed memory paths, current sources, applicable decisions, conflicts, uncertainty, validation and the review action.

For `memory-update: none`, explain why the result is task-only or why no durable knowledge was supported by current evidence.

An explicit approval must name the memory ID and clearly say that it is
accepted or approved. Do not promote a page on `ok`, `looks good` or another
ambiguous acknowledgement. If approval is explicit, return the writer and
linter results for the completed update.
