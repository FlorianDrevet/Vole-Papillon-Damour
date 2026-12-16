---
description: "Review a code or infrastructure diff against accepted project decisions and report advisory memory conflicts with evidence."
argument-hint: "PR, diff, commit, or changed paths"
agent: "Project Memory Reviewer"
---

# Review Project Memory Conflicts

## Outcome

Use the Project Memory Reviewer agent to compare the supplied change with accepted decisions and current sources. Return its advisory `## Memory Conflict Review` section without editing files.

## Input

Change to review: ${input:scope:Provide a PR, commit, diff, or list of changed paths}

## Required behavior

* Inspect the deterministic memory preflight first. If the selected host
  cannot execute commands or no result is supplied, report that validation as
  `unknown` rather than claiming it was run.
* Read the relevant accepted decisions and cited current sources.
* Classify each result as `no-conflict`, `possible-conflict`, `confirmed-conflict`, or `unknown`.
* Include decision IDs, paths, evidence, confidence and the required human action.
* Never turn an uncertain semantic finding into an automatic blocking result.
