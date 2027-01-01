<!-- markdownlint-disable-file -->
# Seeding a new project's memory

Seeding is the controlled creation of the first project-memory proposals from
current project evidence. It is not a bulk import of old documentation or a
conversation transcript.

## 1. Prepare the repository

Run the setup script, then confirm the target repository has:

```text
LLM-Memory/manifest.yml
LLM-Memory/index.md
LLM-Memory/log.md
scripts/project-memory/
.github/skills/project-memory/SKILL.md
```

Run the baseline checks:

```powershell
pwsh -NoProfile -File scripts/project-memory/lint.ps1 -RepoRoot .
pwsh -NoProfile -File scripts/project-memory/test.ps1 -RepoRoot .
```

## 2. Define the seed list

Start from `seeding/seed-plan.example.json` and create a project-owned copy.
For each candidate decision, provide:

* a stable `ADR-...` identifier;
* a short title and description;
* an owner role;
* an origin (`project`, `hors-catalogue`, or a module and version);
* deciders and replaced ADR identifiers, when known;
* precise file scopes;
* current sources;
* a one-paragraph proposal;
* uncertainty or alternatives when evidence is incomplete.

Use current code, tests, configuration, deployment files, human decisions and
recent reviewed work as evidence. Treat old wiki content as a lead only.

Recommended first-pass categories:

1. repository and delivery topology;
2. architecture and dependency boundaries;
3. security and access-control boundaries;
4. migration and operational procedures;
5. API or component contracts;
6. build and deployment conventions.

Do not seed every fact. Seed only knowledge that another contributor or agent
will need again.

## 3. Generate proposed pages

Preview the seed plan without writing:

```powershell
pwsh -NoProfile -File scripts/project-memory/seed.ps1 `
  -RepoRoot . `
  -PlanPath seeding/seed-plan.json `
  -CheckOnly
```

Generate the pages as `proposed`:

```powershell
pwsh -NoProfile -File scripts/project-memory/seed.ps1 `
  -RepoRoot . `
  -PlanPath seeding/seed-plan.json
```

The seeder only writes below `LLM-Memory/decisions/` through the bounded
writer. It never creates `accepted` pages and never copies source documents.

## 4. Verify each proposal

For every generated page:

1. open the cited current sources;
2. check that the scope is neither too broad nor too narrow;
3. remove temporary implementation details;
4. record contradictions as uncertainty;
5. add related component, architecture or runbook links;
6. decide whether the page is still a proposal or should be discarded.

Then run:

```powershell
pwsh -NoProfile -File scripts/project-memory/lint.ps1 -RepoRoot .
pwsh -NoProfile -File scripts/project-memory/check-diff.ps1 -RepoRoot . -Mode Preflight
```

## 5. Human review and acceptance

Open a normal pull request. A reviewer may explicitly approve a named
decision in the agent conversation:

```text
contoso-architect valide ADR-EXAMPLE-001 comme accepted.
Ajoute-le à l'index et au journal.
```

The closeout agent must then use `write-update.ps1` with
`-AllowAccepted` and `-HumanApproval`. For a decision, the named approver must
be declared in `approvals.decision.approvers` or `approvals.decision.deputies`.
Do not edit `accepted` by hand and do not promote a page from an ambiguous `ok`.

## 6. Complete the index and log

After review:

* add accepted entries to `LLM-Memory/index.md`;
* record the operation in `LLM-Memory/log.md`;
* run lint again;
* make the memory-validation pipeline required on the target branch.

## 7. Maintain the memory

At the end of a durable change, run the closeout workflow. Revalidate accepted
pages at least every 180 days. Supersede a decision with a new ID instead of
changing the old ID in place.
