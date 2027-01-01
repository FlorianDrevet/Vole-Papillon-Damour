# Télécommande du loto sur téléphone

> Demande d'origine (2027-01-01) : piloter le déroulement du loto depuis un téléphone connecté au
> backoffice, sur la même vue que l'ordinateur relié au vidéoprojecteur. Les deux appareils restent
> synchronisés en direct, dans les deux sens. Le téléphone n'est qu'une télécommande : la grille et
> les boutons tiennent à l'écran sans défilement, sans les lots.

- Branche : `claude/project-thread-20gvep`
- Conception par Claude Opus, implémentation par Claude Sonnet, à la demande explicite de Florian
  pour cette feature (et non par Codex). Pas de maquettes Claude Design : non demandées.

## Statut

- [x] 1. Spécification fonctionnelle — [`01-fonctionnel.md`](01-fonctionnel.md)
- [x] 2. Spécification technique et plan — [`02-technique.md`](02-technique.md)
- [x] 3. Implémentation
- [x] 4. Vérification à deux écrans simulés (Chromium, deux instances de l'API réelle sur SQLite,
  authentification simulée). Migration appliquée sur SQL Server
  par les tests d'intégration. Restent à faire : un vrai téléphone et Entra.

La fiche du loto, porte d'entrée du téléphone, était écrasée à 48 px de large : `max-w-shell` prenait
la valeur de l'espacement `shell` avec Tailwind 4. Corrigé ici (`max-w-shell-max`).
