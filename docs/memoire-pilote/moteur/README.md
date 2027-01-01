# Moteur de mémoire de projet

Ce dossier contient les fichiers de référence du moteur repris de
`Magellan.CopilotMemory.Template`. Le module `memoire` reste planifié pour le
lot 5b et n'est pas installable à cette étape.

Les scripts de validation et d'écriture utilisent PowerShell 7.4 ou plus
récent. Depuis la racine du dépôt, exécuter la suite du moteur avec :

```powershell
pwsh modules/memoire/tests/test.ps1 -EngineRoot modules/memoire/reference
```

Les fixtures de régression sont conservées dans `modules/memoire/tests/`.

Le manifeste du projet déclare les racines `LLM-Memory` et `docs/dat`. Le
moteur valide les pages des deux racines ; seuls les contenus de `LLM-Memory`
entrent dans son index. Les chapitres du DAT portent un ID `DAT-01` à `DAT-18`,
le type `dat-chapter` et le mode `redige`, `assiste` ou `genere`.

Après avoir relu les sources d'une page, lancer `pwsh
scripts/project-memory/reverify.ps1 -Id <id>` pour actualiser les empreintes et
la date de vérification. La commande demande confirmation avant d'écrire.
