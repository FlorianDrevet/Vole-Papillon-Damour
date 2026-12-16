---
title: Dossier d'architecture technique (DAT) - index
description: Index des chapitres du DAT, statuts de rédaction et règles de maintenance
author: equipe-engineering
ms.topic: reference
keywords:
  - DAT
  - architecture
---

# Dossier d'architecture technique

Ce dossier regroupe les chapitres du DAT de Vole-Papillon-Damour. Les chapitres
sont rédigés à partir du dépôt et attendent la relecture de l'architecte (statut
`a-revoir`). Leur contenu n'est pas une décision et n'est pas normatif tant qu'il n'est
pas relu et accepté.

## Chapitres

| Identifiant | Chapitre | Statut | Fichier |
|---|---|---|---|
| DAT-01 | Contexte et périmètre | a-revoir | [DAT-01-contexte.md](DAT-01-contexte.md) |
| DAT-02 | Décisions d'architecture | a-revoir | [DAT-02-decisions.md](DAT-02-decisions.md) |
| DAT-03 | Infrastructure | a-revoir | [DAT-03-infrastructure.md](DAT-03-infrastructure.md) |
| DAT-04 | Sécurité | a-revoir | [DAT-04-securite.md](DAT-04-securite.md) |
| DAT-05 | Exploitation | a-revoir | [DAT-05-exploitation.md](DAT-05-exploitation.md) |

La numérotation DAT-01 à DAT-05 est un choix provisoire à valider par l'auteur. Le
module mémoire n'impose que la plage DAT-01 à DAT-18.

## Règles

- Chaque source d'un chapitre porte une empreinte `sha256` ; elle est calculée par
  `scripts/project-memory/reverify.ps1` après relecture humaine, jamais à la main.
- Un chapitre passe en `proposed` puis en `accepted` seulement après approbation
  explicite ; ce dossier ne contient aucune acceptation.
- Les décisions justifiant un chapitre sont dans `LLM-Memory/decisions/`.
