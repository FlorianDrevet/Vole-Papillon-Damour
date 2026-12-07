# Archify pour les revues de PR VPD

Archify est installé comme compétence locale au dépôt (`.agents/skills/archify/` et `.agents/skills/archify-pr/`). `skills-lock.json` enregistre leur source. Le parcours `archify-pr` prépare des diagrammes qui rendent visibles les zones touchées, leurs relations et le déroulement d’un flux.

## Quand le proposer

Proposer une vue si la PR change matériellement :

- les responsabilités entre plusieurs couches ou services;
- un contrat API partagé entre l’API, Angular ou MAUI;
- le schéma SQL ou les relations entre entités;
- un traitement Worker, une file, une reprise, une règle d’idempotence ou une machine à états.

Ne pas en proposer pour une PR limitée à la documentation, au formatage, aux tests ou à une petite modification locale. Le dépôt utilise le mode `ask` : l’auteur choisit si le diagramme vaut la peine d’être joint. La cible définie est un commentaire GitHub.

## Choisir la vue

| Changement | Vue utile |
|---|---|
| Frontières entre API, Application, Domain, Infrastructure et clients | Architecture |
| Appel d’un endpoint jusqu’au stockage et retour au client | Séquence |
| Worker, étapes métier, reprises et résultats | Workflow ou cycle de vie |
| Migration, clés et relations entre tables | ERD |

La vue doit expliquer le diff trois points de la PR et citer les chemins source avec les lignes pertinentes. Garder les vues proches du changement; les voisins servent seulement à donner le contexte utile.

## Ce que le diagramme prouve

Le diagramme est une carte de lecture de la PR. Le reviewer vérifie ensuite le code cité, les contrats et les tests avant de conclure. Il ne remplace pas l’examen du diff et ne donne aucun verdict de risque ou de mergeabilité.

Pour une revue demandée explicitement, lire le workflow de `.agents/skills/archify-pr/SKILL.md`, puis ses références. Celui-ci fixe le diff à partir du merge-base, valide et construit le pack, exécute un dry-run avant de joindre la vue. Ne publier aucun commentaire ni pièce jointe GitHub sans l’accord de l’auteur.

Exemple de demande : « Explique cette PR avec Archify. Montre le flux entre l’API, le handler CQRS, le stockage et le client, avec les fichiers source qui justifient chaque étape. »

## Limite actuelle pour .NET

Les diagrammes rédigés par l’agent peuvent expliquer le code .NET si chaque étape est vérifiée dans les sources. Toutefois, Archify v3.3.5 ne fournit pas d’adaptateur C# dans son module natif Code Analysis. Ces vues ne sont donc pas une analyse automatique des dépendances .NET et ne doivent pas être présentées comme telle. Archify peut importer un rapport SARIF produit par un outil .NET externe; cela apporte des diagnostics avec leurs preuves, mais les fichiers C# importés ne rejoignent pas son graphe de dépendances. Aucun import SARIF n’est configuré ici.

Références : [workflow PR Archify](https://github.com/tt-a1i/archify/blob/main/archify/references/pr-review.md), [langages du module Code Analysis](https://github.com/tt-a1i/archify/blob/main/archify/modules/code-analysis/README.md).
