# Handoff Codex : réduction des coûts Azure

> À exécuter avec la skill `implement-handoff` (`.agents/skills/implement-handoff/SKILL.md`).
> Ce fichier ne contient que ce qui est propre à ce lot.

## Objectif

Réduire la facture Azure d'environ 35 €/mois sans changer le comportement des applications ni
perdre les signaux dont dépendent les alertes.

## Espace de travail

- Branche : `claude/project-thread-qbfv2o`, qui contient déjà le plan.
- Worktree : `C:\Users\florian.drevet\RiderProjects\Vole-Papillon-Damour-azure-cost-reduction`

## À lire

1. `docs/features/azure-cost-reduction/02-plan.md` : **il fait foi** (5 tâches). Il n'y a ni
   spécification fonctionnelle ni maquettes, car aucun écran ne change.
2. `infra/README.md` et `docs/bourse-aux-livres/technique/11-observabilite.md` (§5 et §8).

## Spécifique à ce lot

- **Non négociable** : les cinq `transformKql` du plan, au caractère près. Si l'un ne peut pas
  être repris tel quel, s'arrêter et le dire.
- **Interdits** : toute commande Azure en écriture ou `what-if`, tout déploiement, tout
  changement de CPU, de mémoire, de SKU, de code applicatif ou de requête d'alerte.
- Un commit par tâche.

## Fin de travail (remplace l'étape PR de la skill)

Pousser la branche, **ne pas ouvrir de PR** : une relecture a lieu avant. Terminer par un
compte rendu : commits, commandes lancées avec leur résultat, écarts au plan, non testé.
