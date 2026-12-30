# 09 — Plan d’implémentation DVD et vinyles

> Plan historique de la PR #460. Pour supprimer le mode pilote et livrer le
> parcours permanent, suivre le [plan de la version définitive](10-dvd-vinyles-version-definitive.md).

**Statut** — Les cinq lots sont regroupés dans la [PR #460](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/460). La recette locale est consignée dans [NEXT](../../../NEXT.md). Ce plan suit la
[spécification commune, PR #456](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/456)
et les [maquettes de référence mises à jour, PR #458](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/458).
Il vise d’abord un pilote interne sur une bourse, puis la publication contrôlée des fiches dans Catalog.

## Choix de mise en œuvre

Le tri, la caisse, la reprise des gestes et la lecture du catalogue fonctionnent avec
SQL et le stock local de la Scanette. Ils peuvent être livrés et testés **Worker arrêté et
fournisseurs coupés**. Une notice augmente la qualité d’une fiche. Elle ne conditionne
jamais la création, la validation d’un geste ou la publication d’un stock confirmé.

Le Worker tourne déjà avec des responsabilités distinctes. `Sweep` ferme les sessions
inactives, rattache ou libère les annonces et traite les alertes et certaines suppressions.
`Enrich` lance une orchestration manuelle pour le catalogue ISBN. Son traitement appelle
`EnrichPendingBooksCommand`, qui peut mettre des livres en file pour les recommandations.
Les passages voisins et la reprise des recommandations utilisent leurs propres
horaires. La nouvelle fonctionnalité suit ces frontières. On réserve un éventuel
traitement différé aux **seules recherches de notices explicitement demandées**.
[Worker et traitements différés](../technique/06-traitements-differes.md) ·
[Balayage existant](../../../src/Backend/Vole_Papillon_Damour.Worker/BookSweepFunction.cs) ·
[Enrichissement existant](../../../src/Backend/Vole_Papillon_Damour.Worker/BookEnrichmentFunction.cs) ·
[Lot ISBN](../../../src/Backend/Vole_Papillon_Damour.Worker/EnrichCatalogBatchFunction.cs)

Commencer chaque lot par ses tests métier ou de contrat. Livrer le stock et la
caisse séparément de l’enrichissement, pour que chaque PR puisse être validée en autonomie.

## DVD-V1 — Fiches, stock et droits

- Ajouter au domaine des éditions DVD et disques avec identifiant VPD stable, statut de
  publication et métadonnées physiques typées. Pour un disque, vitesse, diamètre et
  matière sont indépendants. Une valeur inconnue est représentable. Pour un DVD, le
  coffret complet constitue une unité. Un UPC-A et son EAN équivalent pointent vers
  la même recherche. Un GTIN partagé affiche des candidats. L’identité de la fiche
  reste sa référence VPD et l’identité d’une notice externe inclut sa source.
- Livrer des tables additives pour fiches, identifiants, stock, mouvements et écarts.
  Relier les mouvements aux sessions et bourses existantes. Conserver saisie, motif,
  auteur et provenance des notices. Une fiche est interne à sa création. Opérer les
  écritures de stock dans une transaction courte, avec contrainte de quantité positive
  ou nulle et protection contre deux écritures concurrentes sur le dernier exemplaire.
  Indexer le code normalisé, la référence et les chemins de recherche, de journal et
  de synchronisation nécessaires aux écrans livrés. Vérifier les plans sur un volume
  représentatif.
- Garder le contrat `BookCode` pour les ISBN et codes internes livres. Ajouter au
  routage Scan un GTIN validé et une étiquette VPD discriminée. Définir leur ordre avec
  l’identification de carte membre. Les métadonnées des DVD et disques ne déclenchent
  ni enrichissement ISBN, ni embeddings, ni recommandations. Les rôles existants
  cadrent tri, caisse, correction et publication. L’API impose ces droits sur chaque
  commande, y compris au rejeu hors ligne. Les lectures publiques projettent seulement
  les fiches publiées et le stock confirmé.
- **Sortie du lot.** Tests du domaine, de l’API et de l’infrastructure pour codes,
  distinctions de pressages, règles de publication, rôles, transaction et concurrence.
  Vérifier la migration avec une base contenant déjà livres, bourses et sessions.

## DVD-V2 — Scanette, caisse et reprise

- Introduire les opérations DVD et disques dans le parcours Scan et l’outbox existants,
  avec une identité de geste persistée et un résultat d’acceptation stable. Exposer des
  contrats typés pour recherche locale, création, tri, vente, annulation et reprise.
  Une répétition avec la même identité restitue le résultat initial. Un second geste
  est nécessaire pour compter un second exemplaire. À la clôture, la session conserve
  le rattachement des gestes de stock à traiter au retour du réseau.
- Adopter une migration IndexedDB additive. Télécharger le stock par lots plafonnés
  et utiliser un curseur de changement pour les actualisations, y compris les retraits
  et masquages pertinents. Garder les gestes, erreurs et correspondances identifiants
  locaux–serveur après rechargement. Rejouer d’abord la création, puis ses mouvements.
  Les appareils rapprochent une édition uniquement si l’identité est confirmée. Un
  support ou une édition ambigus restent à traiter en administration. Les autorisations
  expirées ou refusées produisent un état explicite et une reprise possible.
- Utiliser le lecteur et la saisie existants. Un article reconnu va directement à sa
  fiche. Pour un code inconnu, choisir le support pour ce seul article. Sans code,
  chercher titre, artiste ou référence, puis saisir ou utiliser une étiquette VPD.
  Le premier tri alimente « Disponible maintenant ». Le mode « Prochaine bourse »
  propose de mettre le média de côté. Valider ce périmètre avec l’association si une
  part significative des dons est préparée avant la date de vente.
- En caisse, conserver un panier et une validation utilisateur. Les lignes portent
  un type et leur propre identité, avec un identifiant commun de passage pour
  rattacher les résultats. Si une validation se transmet en plusieurs opérations,
  afficher les statuts par ligne et ne rejouer que les lignes en attente, en gardant
  leurs identités. Réutiliser le parcours de carte membre pour les livres. Enregistrer
  les médias dans le journal de caisse. Déduire uniquement le stock existant et tracer
  le reliquat des remises en écart. Rapprocher et annuler sous transaction, en
  compensant uniquement les unités effectivement déduites. L’encaissement reste au comptoir.
- **Sortie du lot.** Tests d’intégration de deux caisses sur le dernier exemplaire,
  réponse perdue après écriture, création hors ligne sur deux appareils, rapprochement,
  annulation et coexistence avec une outbox de livres créée avant la mise à jour.
  Parcours Scan en mode avion puis après redémarrage, sans faire d’appel de notices.
  [Synchronisation Scan](../../../src/Scan/src/app/offline/scan-sync.service.ts)

## DVD-V3 — Administration et pilote manuel

- Ajouter le filtre de support au fonds et au journal dans l’administration Catalog.
  Exposer les fiches, mouvements et écarts paginés, les corrections motivées, la
  publication et le retrait. Au rapprochement, afficher la quantité encore à déduire
  et conserver la vente initiale. Différencier « en attente sur un poste », « reçu
  et à rapprocher », « rapproché » et « annulé ». Préparer une vue de rapprochement
  du comptage physique par bourse. Réutiliser les composants de tableau, de formulaire
  et de filtres du catalogue.
- Installer trois commandes d’exploitation indépendantes. L’activation interne d’une
  bourse autorise ses nouveaux gestes. La recherche de notices peut être suspendue
  seule. L’exposition publique des nouveaux supports s’active après recette. Un
  arrêt des nouveaux gestes de tri ou de vente laisse les reprises déjà enregistrées
  transmissibles, et les rapprochements autorisés restent accessibles.
- **Sortie du lot.** Démonstration du tri, de la vente, des corrections, des étiquettes
  et du rapprochement de stock sans fournisseurs. Vérifier les rôles par entrée et
  le parcours mobile. Relever les temps de tri et la part de saisie sans code pour
  dimensionner le lot suivant.

## DVD-V4 — Notices à la demande et budget Worker

### Recherche interactive

1. Chercher dans VPD et le cache de la Scanette. Une fiche identifiée termine la recherche.
  L’ouverture de la fiche, sa validation, la caisse, la clôture et la publication
   ne créent aucun travail de notices.
2. Sur un article inconnu, après confirmation du support ou recherche volontaire
  d’une référence, consulter le résultat bibliographique déjà disponible. Pour
  le pilote, une recherche en ligne a un délai global initial de **1,5 s**, au
  plus **deux fournisseurs et trois appels**, dont le code et une notice pour
  Sudoc. Deux recherches actives au plus par réplica côté API constituent un
  premier plafond. Les réglages sont des hypothèses à valider.
   Une source commence seulement s’il reste du délai et un emplacement dans le
   budget de concurrence. La saisie demeure disponible dès l’ouverture. Une
   échéance renvoie un état exploitable plutôt qu’une attente supplémentaire.
3. Reprendre le routage mesuré dans la spec. DVD par code **BnF → Sudoc**.
   Disque par code **BnF → UPCitemdb** si usage et conservation autorisés.
   Disque par référence normalisée **BnF → DNB**, avec titre et artiste si la
   référence est insuffisante. Garder les adaptateurs typés et distincts du résolveur
   ISBN. Pour Sudoc, borner la récupération des PPN et conserver uniquement les
   candidats dont le support et le code sont vérifiables. Au-delà du budget ou en cas
   d’ambiguïté, proposer le choix ou la saisie. Aucune notice tardive n’écrase une fiche
   validée. Les candidats et la fiche publiée ont des cycles de vie séparés.
4. Partager la recherche en cours et les résultats autorisés par clé de support et
   identifiant normalisé, ce qui inclut les UPC équivalents aux EAN. Distinguer
   trouvé, vide, ambigu, quota, panne et délai dépassé. Mettre en cache des absences
   uniquement quand une source a répondu effectivement sans résultat, pour **24 h au
   départ**. Les réponses positives suivent les conditions de conservation de leur
   source. Appliquer le
   débit et le budget par fournisseur à l’échelle de l’hôte concerné et, si plusieurs
   répliques ou hôtes partagent le quota, par état partagé. Respecter `Retry-After`.
   Simuler les sources dans les tests.

### Traitement différé, uniquement si le pilote en a besoin

Après les mesures du lot, activer ce sous-lot si le budget court empêche régulièrement
de retrouver des éditions utiles. Faire apparaître alors « Continuer la recherche »
sur une fiche interne en attente. L’opération dépose **une demande par clé de recherche**
et seulement sur action explicite. L’API et le Worker partagent le résultat et
l’avancement pour que la suite reprenne à la source pertinente. Une copie de cette
demande ne redémarre jamais une recherche déjà active.

| Garde-fou | Réglage initial proposé et effet |
|---|---|
| Déclenchement | Désactivé par défaut. Quand activé, une invocation toutes les 2 min sur un créneau décalé des tâches existantes, à choisir à partir des horaires configurés et des mesures. Une file vide coûte une lecture indexée courte. |
| Concurrence et temps | 1 demande revendiquée par invocation, **1 demande active au total** entre répliques, **≤ 2 appels** et **4 s maximum** par invocation. À l’échéance, enregistrer l’avancement et rendre la main. À cadence maximale, cela borne l’activité à 30 invocations et 120 s de temps de traitement par heure, hors réveil de l’hôte. |
| File et expiration | Plafond de départ **50 demandes actives**. Au plafond, afficher la saisie ou demander de réessayer ultérieurement. Date d’échéance et prochaine date de tentative indexées. Expirer les demandes après **2 h** et rendre leur statut consultable. |
| Quotas et reprises | Compter les appels directs et différés dans le même quota fournisseur. Pour UPCitemdb, commencer à **4/min et 60/jour** pour les disques, dans la limite de l’offre réellement ouverte. Sur panne, au plus une reprise par étape avec temporisation et respect de `Retry-After`. Quand le quota est épuisé, ne pas interroger en boucle. |
| Revendication et reprise | Revendiquer par un bail SQL court et clôturer sous condition de version. Fermer la transaction avant l’appel réseau. Une réplique qui perd le bail ne valide plus le résultat. Résultat idempotent, tentative de reprise bornée. |

Réutiliser l’hôte Worker et les handlers Application. Stocker de petits documents de
résultats autorisés, sans photos, extraits audio ni traitement de lots. Le statut
est accessible à l’ouverture de la fiche ou lors du rafraîchissement normal de
l’administration. Le pilote prévoit un rafraîchissement borné sur l’écran qui suit
une recherche, sans multiplier les appels par poste ou par ligne. Le Worker ne
consomme ni la file ISBN ni l’outbox des gestes de la Scanette. Le rattrapage des
demandes expirées doit être borné lui aussi. Garder la coupure de ce traitement
indépendante du tri. [Garde-fous de performance](../../../.github/skills/perf-guardrails/SKILL.md)

**Sortie du lot.** Mesurer résultats uniques par fournisseur, temps de réponse
global, quotas, travail évité par le cache, âge du plus ancien travail et CPU
et mémoire du Worker en parallèle d’une reprise ou d’un enrichissement ISBN.
Conserver le traitement différé coupé si le gain sur les dons est faible. Le suspendre
en cas de redémarrage par manque de mémoire ou si une tâche existante manque son
échéance après activation. Reprendre après comparaison avec le relevé de référence
et un essai à débit réduit.

## DVD-V5 — Catalogue public et mise en service

- Étendre la recherche publique VPD pour projeter les trois types de fiche dans un
  contrat explicite. Filtrer, trier et paginer côté serveur avec ordre stable et
  plafond de page. Garder « Disponible maintenant » par défaut, des critères
  partageables et les filtres dédiés par support. L’écran de référence reste le point
  de départ UI. Un résultat DVD ou disque montre son support, son édition et sa
  disponibilité confirmée, avec vignette neutre. La fiche interne ou retirée est
  également inaccessible par URL directe. Les liens livres, le suivi membre et
  l’historique continuent selon leur périmètre actuel.
- Déployer la migration additive avec le runtime Books, puis l’API et les clients
  compatibles avec les anciens contrats. Vérifier la synchronisation entre une
  version Scan ancienne et l’API nouvelle avant d’activer le pilote. Valider Catalog
  en DEV avec l’exposition publique fermée. Activer les écritures internes sur une
  bourse seulement, puis ouvrir le public après recette, avec les mesures consignées
  dans `NEXT.md`. Activer les notifications ou annonces pour une prochaine bourse dans
  un lot distinct si l’association les retient.
- **Retour arrière.** Suspendre la recherche et le travail différé en cas de pression.
  Si l’écart est fonctionnel, couper les nouveaux gestes du pilote et masquer le
  catalogue des supports concernés. Garder l’API de reprise, la migration additive et
  les journaux tant que des gestes peuvent rester sur les appareils. Vérifier le nombre
  de gestes en attente avant tout retrait de contrat.
- **Sortie du lot.** Recherche mixte et fiche sur mobile et desktop, clavier et retour de
  focus, cache et index sur des données réalistes, brouillons masqués et disponibilité
  cohérente au retour de réseau. Tester les régressions du catalogue livres, de la
  Scanette, de la caisse et des rôles. [Catalogue public](../04-site-public.md) ·
  [Observabilité](../technique/11-observabilite.md)

## Décision de mise en service

Répéter la recette de la spec sur **deux postes** de la bourse avec 50 à 100 DVD
et 30 à 50 disques issus des dons. Inclure un coffret, des disques sans code, des
pressages ambigus, des 45 et 78 tours, une coupure et deux ventes concurrentes.
Mesurer le chronométrage du tri, la durée de rattrapage après coupure et le stock
physique. Exiger zéro erreur de support, zéro geste perdu ou dupliqué, stock
rapproché conforme et **p95 sous 1 s pour une fiche déjà en cache** sur ces appareils.

Relever une période comparable **avant/après** dans App Insights et les métriques
Container Apps et SQL. Examiner la durée et les échecs de `Sweep`, des alertes
et des recommandations, les redémarrages et pics de mémoire du Worker, les
lectures SQL, le p95 des requêtes de scan ainsi que les délais et abandons de
notices. Journaliser les compteurs, le support et le statut fournisseur avec un
volume borné. Aucun titre saisi, code de carte ou donnée personnelle n’est nécessaire
dans ces traces. Décider d’activer le différé uniquement sur son apport mesuré.
