# Décisions de performance (recommandations payantes ou infra)

Journal des recommandations du skill [`perf-guardrails`](../../.github/skills/perf-guardrails/SKILL.md)
§B. L'agent y consigne chaque proposition et la réponse de l'utilisateur, pour ne pas
reposer la même question. Une reco refusée ne se représente que si son déclencheur change.

Statuts : `acceptée`, `refusée`, `reportée`.

| Date | Reco | Déclencheur | Gain / coût annoncés | Décision | Remarques |
|------|------|-------------|----------------------|----------|-----------|
| 2026-12-28 | Réduire l'ingestion Log Analytics et maintenir BackOffice/Scan à une réplique minimum | Mesures du 1er au 27 décembre 2026 : 100,43 € de facture ; cinq tables mesurées sur six jours. | Environ 35 €/mois estimés ; le supplément Azure pour les transformations qui retirent plus de la moitié des données n'est pas chiffré. | acceptée | DCR à l'ingestion, workbook pondéré, `minReplicas: 1` pour BackOffice/Scan et robots SEO mesurés. Pas de changement d'alertes ni de sampling source. |
| 2026-11-23 | Augmentation du SKU Azure SQL | Demande d'optimisation des performances ; l'utilisateur interdit toute hausse de SKU pendant cette implémentation. | Aucun palier supérieur proposé ni chiffrage ; la télémétrie du SSR lent ne montrait pas de saturation DTU soutenue. | refusée | Ne pas représenter cette hausse tant que les optimisations gratuites ne sont pas déployées et que les mesures ne montrent pas une saturation soutenue. |
| 2026-12-14 | Passer API + Worker à 0,5 vCPU / 1 Gio chacun | Worker à 99 % de mémoire et sortie 137; API à 96 % de mémoire. | +38,88 $ US/mois (total estimé 77,76 $ US/mois au tarif actif 24 h/24, un réplica minimum chacun); la facturation idle et les crédits peuvent réduire le montant. | refusée | L'utilisateur a demandé de ne pas augmenter le CPU. Aucun changement CPU ou mémoire effectué; ne pas représenter avant changement du déclencheur ou nouvelle demande explicite. |
