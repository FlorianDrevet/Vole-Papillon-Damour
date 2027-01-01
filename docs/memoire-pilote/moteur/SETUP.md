<!-- markdownlint-disable-file -->
# Setup rapide

## Prérequis

* Git ;
* PowerShell 7.4 ou plus récent ;
* un dépôt cible déjà cloné ;
* Azure DevOps si la pipeline fournie doit devenir une Build Validation ;
* Obsidian en option.

## Installation dans un dépôt existant

Depuis le dossier de ce template :

```powershell
pwsh -NoProfile -File .\setup-project-memory.ps1 `
  -TargetRoot C:\src\my-project
```

Le script copie le contrat mémoire, les scripts, les agents, les prompts et
la pipeline. Il refuse d'écraser un fichier existant par défaut.

Si l'équipe a relu les différences et souhaite remplacer les fichiers du kit :

```powershell
pwsh -NoProfile -File .\setup-project-memory.ps1 `
  -TargetRoot C:\src\my-project `
  -Force
```

Un `copilot-instructions.md` existant doit être fusionné manuellement avec le
bloc mémoire du template ; ne pas perdre les règles déjà présentes du projet.

## Vérification de l'installation

```powershell
Set-Location C:\src\my-project
pwsh -NoProfile -File scripts/project-memory/lint.ps1 -RepoRoot .
pwsh -NoProfile -File scripts/project-memory/test.ps1 -RepoRoot .
pwsh -NoProfile -File scripts/project-memory/check-diff.ps1 -RepoRoot . -Mode Preflight
```

Les codes du checker sont :

| Code | Signification |
|---:|---|
| `0` | valide ou warning non bloquant |
| `1` | mémoire invalide |
| `2` | garde bloquante |
| `3` | erreur d'exécution |

## Configuration de la PR

1. Ouvrir `pipelines/memory-validation.yml`.
2. Remplacer `main` par `dev` si le dépôt utilise `dev`.
3. Vérifier les filtres de chemins.
4. Créer une Build Validation Azure DevOps obligatoire.
5. Publier l'artefact `memory-validation`.

## Configuration d'Obsidian

Ouvrir `LLM-Memory/` comme vault, pas le dossier parent. Les fichiers
`.obsidian/appearance.json`, `core-plugins.json` et `graph.json` sont partagés.
Les fichiers `app.json` et `workspace.json` restent locaux et ne doivent pas
être commités.
