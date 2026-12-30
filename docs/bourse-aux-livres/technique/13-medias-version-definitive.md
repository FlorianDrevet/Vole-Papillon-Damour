# DVD et vinyles en fonctionnement courant

Le [plan de la version définitive](../plan/10-dvd-vinyles-version-definitive.md) complète le
[socle historique](12-socle-dvd-vinyles.md). Les médias suivent les bourses et sessions ordinaires.
Une fiche devient visible au public après publication par l’administration. Une fenêtre pilote
n’est plus nécessaire aux nouveaux gestes.

## Parcours et données

- La recherche `/recherche` ouvre Livres par défaut. DVD et Vinyles conservent la saisie et la
  disponibilité. Les liens `/catalogue` rejoignent cette recherche. Les fiches restent accessibles
  sur `/medias/:id` et proposent un retour vers la recherche.
- Une édition physique représente un coffret ou un disque complet. Vitesse, diamètre et matière
  sont indépendants. Les vitesses inconnues, 16⅔, 33⅓, 45, 78 tours et autres sont prises en charge.
- Le tri vérifie la session, son propriétaire et la bourse. En prochaine bourse, les unités
  restent préparées jusqu’à leur mise en rayon. L’administration peut les transférer vers une autre
  bourse ou les annuler avec un motif. Les mouvements liés empêchent une seconde mise en rayon.
- La caisse exige une bourse de livres ouverte à la date du geste. Les ventes, écarts,
  rapprochements et annulations conservent leurs identifiants et leur historique. Le stock global
  ne devient disponible qu’après mise en rayon.
- Le cache et la file IndexedDB restent indépendants. Un geste rejoué avec le même contenu garde
  son résultat. Un contenu différent avec le même identifiant produit un conflit.

## Contrats et charge

Les nouveaux clients utilisent `/scan/media/fairs` et `/scan/media/standard/{cache,catalog,notices,operations}`.
Les routes historiques `/scan/media/operations` et les fenêtres associées restent disponibles pour
les gestes en attente des anciens clients. Inventorier les appareils et leurs files avant de les retirer.
Les routes `/administration/media/preparations` et ses actions `release` et `change` protègent la
mise en rayon et le report par le rôle Administration.

Les notices sont demandées depuis le tri et restent facultatives. Le budget par recherche est de
1,5 s, deux sources, trois appels et deux recherches simultanées par réplica. UPCitemdb reste soumis
à l’activation et à la confirmation des droits. Aucune file, minuterie ou tâche d’enrichissement média
n’est ajoutée au Worker. Les autres traitements du Worker conservent leur configuration.

## Mise en service et retour arrière

1. Relever les fiches publiées, les stocks, les mouvements, les fenêtres et les appareils hors ligne.
   Vérifier les fiches qui étaient publiées pendant le pilote, car la publication les rend visibles.
2. Appliquer la migration `StandardMediaOperations`, puis déployer l’API et les clients compatibles
   Catalog et Scan du même commit. Contrôler les routes standard et historiques ainsi que les stocks.
3. Exécuter `rtk proxy pwsh -NoProfile -File tools/Test-LocalMediaStandard.ps1` sur un AppHost
   Aspire local isolé. Le script crée des données de recette et conserve leurs journaux.
4. Vérifier sur les appareils de terrain la caméra, l’impression, deux caisses et la reprise après
   coupure. Mesurer le p95 en cache et la couverture des notices sur des dons réels.

En cas d’incident, masquer les fiches concernées ou couper les fournisseurs de notices selon le
besoin. Conserver une API compatible avec les gestes déjà émis. Le retour de migration est bloqué
si des gestes standard existent et demande une sauvegarde ainsi qu’une décision explicite.
