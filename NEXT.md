Warning: truncated output (original token count: 80449)
Total output lines: 3097

# NEXT — où en est la bourse aux livres

> **À lire en premier en arrivant sur une machine. À mettre à jour en dernier avant de la
> quitter**, même en pleine étape.
>
> Ce fichier porte **ce que git ne sait pas** : l'état d'Azure, du locataire, du DNS, les
> mesures en cours, les tests manuels passés. Les étapes, elles, sont dans
> [`docs/bourse-aux-livres/plan/`](docs/bourse-aux-livres/plan/README.md).
>
> **Ce fichier ne couvre que la bourse aux livres.** L'import des actualités depuis les
> réseaux sociaux avance séparément et tient son propre état dans
> [`docs/actualites-reseaux-sociaux/NEXT.md`](docs/actualites-reseaux-sociaux/NEXT.md).

---

### Incident API Container Apps — 2026-12-11

L'API de production est joignable sur son FQDN ACA : `/health` et `/actuality/latest`
répondent `200`. La révision active `vpd-api-ca-dev-fc--0000044` reçoit 100 % du trafic,
et Application Insights compte encore 42 000 à 56 000 requêtes par jour du 7 au 10 décembre;
il n'y a donc pas eu de coupure totale depuis quatre jours. Le nom
`api.volepapillondamour.fr` renvoie `NXDOMAIN`, mais il n'est pas lié à la Container App ;
les workflows frontaux injectent le FQDN ACA directement.

Le statut d'activation vient des sondes : startup, readiness et liveness appelaient toutes
`/health` (qui contrôle SQL), sans délais explicites, donc avec le délai Azure par défaut
d'une seconde. Le 11 décembre, les journaux montrent des expirations de sondes et des
redémarrages de réplique; une réplique reste saine et sert le trafic. Le correctif durable
est dans `fix/api-health-probes` : `/health/live` sans dépendance SQL pour startup/liveness,
`/health` pour readiness et délais explicites. Aucun changement Azure n'a été appliqué;
après fusion, déployer l'image API puis `Infra - deploy`, sans migration SQL.

## En un coup d'œil

| | |
|---|---|
| **Performances Catalogue — 2026-11-23** | L’enquête App Insights en lecture seule a relevé SSR `GET /` p95 2,76 s / max 125 s, recommandations p95 580 ms / max 7,5 s, statut ISBNdb admin p95/max 59,1 s et compteurs admin p95 ~3,4 s. Les changements sont dans la branche `fix/catalog-performance`, [PR #427](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/427), ouverte vers `main`, CI en cours. Après fusion : `Books runtime - deploy` avec `run_migrations: true`, puis `Catalog - deploy`; vérifier les latences et la page d’accueil en production. La liste des sujets ISBNdb restera vide jusqu’au prochain rafraîchissement Worker (environ 10 min). Aucun changement Azure, aucune migration distante ni hausse de SKU n’a été fait. Application 886/886, accueil Catalog 23/23, builds API/Worker/Catalog et script de migration idempotent réussis. La suite Catalog complète s’est interrompue après la déconnexion Chrome; le spec admin non modifié a 3 échecs d’alerte; Stryker n’a pas abouti. |
| **Lot en cours** | Préparer l'import progressif du CSV application : 155 fichiers de 50 ISBN maximum dans `C:\Users\flori\Downloads\Import_ISBN_2026-10-20\application-only\lots_50`. |
| **Prochaine action** | Valider et fusionner la [PR #345](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/345), lancer `Books runtime - deploy` avec `run_migrations: false`, puis vérifier les p95 et statuts provider dans App Insights. Ensuite, reprendre la [PR #271](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/271), déployer Catalog, vérifier la file ISBN et importer les lots un par un. |
| **Dernière machine** | Windows — `C:\Users\flori\RiderProjects\VPD-scan-metadata-provider-latency-20261025` |
| **Dernière mise à jour** | 2026-10-25 — App Insights (7 jours) : `/books/{isbn13}/metadata` p95 10,932 s, max 15,497 s; `/scan/manual-requests/candidate` p95 10,910 s, max 15,419 s. Cause identifiée dans la résolution Open Library; correctif et suites backend validées dans la [PR #345](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/345), ouverte et non fusionnée. SSR Catalog reste à instrumenter. Aucun changement Azure ni déploiement; voir l’enquête ci-dessous. |
| **Branche** | `fix/catalog-pending-isbn-queue`; PR [#271](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/271) ouverte, non fusionnée. La branche inclut la dernière version de `main`, dont la PR #275 fusionnée. |
| **Prochaine action** | Revoir la [PR #346](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/346) (CI en cours). Après validation et fusion de la PR, déployer `Books runtime - deploy` puis `Catalog - deploy` sans migration, et vérifier la page principale et les statistiques avec données réelles. Le long tail de `/catalog/search` reste à attribuer avec Query Store ou des timings par requête. Reprendre ensuite la [PR #271](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/271) puis continuer le chargement progressif du CSV. |
| **Dernière machine** | Windows — `C:\Users\flori\RiderProjects\VPD-catalog-book-statistics-latency-20261025` |
| **Dernière mise à jour** | 2026-10-25 — Enquête App Insights en lecture seule et PR #346 ouverte, non fusionnée : `/` p95 14,8 s/max 17,9 s, `/recherche` max 13,1 s, statistiques bénévoles max 5,82 s. Application 690/690, tests Catalog ciblés 101/101, builds API et Catalog réussis; suite Catalog 576/580 avec les quatre mêmes échecs déjà présents sur `origin/main`. CI GitHub en cours, aucun déploiement. Le 2026-10-22, la PR #321 a livré le verdict local immédiat et le chargement progressif des notices Scan. |
| **Branche** | `fix/catalog-book-statistics-latency`; [PR #346](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/346) ouverte vers `main`, non fusionnée. |
| **Scan — nouveaux formats** | [PR #426](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/426) ouverte, non fusionnée : bandeau orange « Nouveau format » pour deux formats physiques connus et différents sur des éditions fortement liées. Aucun changement SQL ni déploiement. Builds API et Scan réussis (avertissement budget du bundle Scan : 1,67 Mo / 1,50 Mo) ; pas de tests ni de contrôle navigateur. Après fusion : `Books runtime - deploy` sans migration, puis `Scan - deploy`. |
| **Scan — éditions voisines et réimpression ISBN** | PR [#434](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/434) fusionnée; son déploiement Scan est à vérifier. Bandeau de verdict avec les informations de l’autre édition au scan d’un ISBN différent, icône d’imprimante alignée sur l’ISBN. Tests Scanner 115/115 et build Scan réussis; bundle initial au-dessus du budget (1,69 Mo / 1,50 Mo). |
| **Recherche Scan — exemplaire jeté** | [PR #433](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/433) ouverte, non fusionnée : le rôle Tri peut retirer un exemplaire disponible du stock depuis `/recherche-livre`, sans le compter comme vendu. Builds API et Scan réussis ; tests automatisés et contrôle visuel authentifié non effectués. Aucune migration, donnée Azure ou déploiement. Après fusion : `Books runtime - deploy` sans migration, puis `Scan - deploy`. |
| **Amélioration UI import CSV** | PR [#300](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/300) ouverte sur `fix/admin-catalog-csv-import-ux`; aucun import ni déploiement effectué. |
| **Catalogue admin — pagination et recherche ISBN** | PR [#301](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/301) ouverte sur `fix/catalog-admin-list-lookup`; cinq fiches par page et résultat ISBN désormais visible. Aucun déploiement. |
| **Recommandations** | Implémentées et livrées par la [PR #239](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/239), mais toujours désactivées en DEV. Cette branche ajoute l'activation via `Infra - deploy` et le lancement manuel ; aucun déploiement ni calcul n'a été fait. Le reset catalogue est terminé, mais les lots ISBN restent à importer. Avant ouverture publique : valider la base juridique des suggestions personnalisées et calibrer `SimilarMinScore` sur environ 50 fiches. |
| **Coups de cœur et suggestions personnalisées** | Les PR [#392](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/392) et [#394](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/394) sont fusionnées. Après `Books runtime - deploy` #43627546776 et `Catalog - deploy` #43627561852, `/health` répond 200 et `/catalog/me/favorites` répond 401 sans authentification. La CI du merge #394 (#43627523795) a échoué sur les valeurs par défaut de `RecommendationOptions` et le test d’annulation concurrente. La [PR #395](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/395) corrige le binding et rend ce test déterministe; tous ses contrôles CI passent. Voir `.github/memory/21-book-favorites.md`. |
| **Préférences membre — seuil des suggestions et e-mail avant la bourse** | Branche `feat/member-recommendation-email-default` : le profil ne montre plus le seuil (toujours réglable sur `/trouver-mon-prochain-livre`), l’e-mail utilise trois cœurs et son interrupteur est activé par défaut. Migration additive `20261114221716_EnableFairDigestByDefault`; aucun déploiement ni migration distante effectué. Contrôle visuel interrompu côté navigateur; builds API/Worker et Catalog réussis. PR [#397](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/397) ouverte. |

### Latence API et requêtes les plus longues — 2026-10-25

Lecture seule d’Application Insights sur les sept derniers jours. Même si les ressources
s’appellent `rg-vpd-dev` / `*-dev-fc`, la mémoire du projet indique qu’elles portent
l’environnement de production.

- `GET /books/{isbn13}/metadata` : 5 343 requêtes observées, p95 10,932 s, maximum
  15,497 s, dont 1 293 en échec.
- `GET /scan/manual-requests/candidate` : 5 322 observées, p95 10,910 s, maximum
  15,419 s, dont 989 en échec.
- SQL reste entre 2 et 42 ms sur les traces lentes; ce n’est pas leur cause. Une trace
  metadata de 15,497 s contient une résolution bibliographique de 15,493 s. Les spans
  Open Library expirent souvent après environ 10 s et ses requêtes HTTP atteignent le
  délai configuré de 5 s; les expirations BnF durent environ 800 ms.
- Cause identifiée dans le code et corroborée par ces spans : le chemin courant de scan
  appelait `/isbn/{isbn}.json` (et parfois `/works/{id}.json`) avant `/search.json`, même
  quand `includeBibliographicDetails` était faux. Ces appels Open Library étaient
  séquentiels et chacun pouvait consommer son propre délai HTTP.

Le correctif est dans la [PR #345](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/345),
branche `fix/scan-metadata-provider-latency`, ouverte et non fusionnée : le client Open
Library ne charge les détails édition/œuvre que pour l’enrichissement qui les demande; il
conserve un recours édition si la recherche ne retourne aucun résultat ou aucun `WorkId`. Le
candidat de demande manuelle évite toute résolution réseau s’il n’existe pas de demande
active de portée œuvre et utilise la résolution ciblée du `WorkId`. L’enrichissement complet
continue de demander les détails. Les tests Application (690) et Infrastructure (241)
passent. Aucun changement Azure, rotation de clé ni déploiement.

Autres observations à traiter séparément :

- Catalog SSR `GET /` : 38 requêtes, p95 14,794 s, maximum 17,891 s. Les appels API directs
  des traces durent environ 2,7–3,2 s et n’expliquent pas le reste; la cause n’est pas
  confirmée. Ajouter des spans autour du rendu SSR et du chargement initial avant de choisir
  une correction.
- Worker `EnrichCatalogBatch` : lots d’arrière-plan de 50 livres, p95 environ 164–171 s,
  maximum 179,8 s; ce n’est pas une requête interactive. Réévaluer taille de lot,
  concurrence et reprises après le correctif API.
- Google Books renvoie HTTP 400 sur les appels observés; le Worker a déjà reçu
  `API_KEY_INVALID`. Vérifier l’activation de l’API Google Books et les restrictions de clé,
  puis remplacer le secret Azure par une clé valide. La valeur du secret n’a pas été lue ni
  modifiée.

### Incident de démarrage de route ISBNdb — 2026-10-24

Le 24 octobre, la révision API `vpd-api-ca-dev-fc--0000022` (`vpd-api:8f55d46`) a échoué
au démarrage sur `DELETE /catalog/me/genre-favorites` : le paramètre
`SetMemberGenreFavoriteRequest` devait être annoté `[FromBody]`. La correction et le test de
construction d’endpoint ont été fusionnés par la [PR #341](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/341),
branche `fix/isbndb-api-startup-route`.

Au 25 octobre, la révision active est `vpd-api-ca-dev-fc--0000023` (`vpd-api:6b4418a`),
créée le 24 octobre, contenant le commit de la PR #341 et recevant 100 % du trafic.
L’enquête de latence ci-dessus est restée en lecture seule; aucun changement Azure n’a été fait.
### Latence du catalogue et des statistiques — 2026-10-25

Les ressources Azure du groupe `rg-vpd-dev` et la base `vpd-sql-dev` sont les ressources de production selon MEMORY. Journaux consultés en lecture seule; aucune ressource, base ou configuration modifiée.

Mesures App Insights sur sept jours : Catalog `GET /` (38 requêtes) p95 14,8 s/max 17,9 s; `GET /recherche` (423) p95 1,33 s/max 13,13 s. API `GET /catalog/search` (2 701) p95 471 ms/max 10,86 s, avec 45 échecs; statistiques bénévoles (5) p95/max 5,82 s; flux catalogue (7) p95/max 2,44 s; évolution des foires max 113 ms. Le tableau de bord admin `/books/admin/overview` atteint 5,62 s au maximum.

Les traces SSR lentes de `/` attendaient aussi les requêtes de livres rares et de prochaines foires. La PR #346 sépare ces sections facultatives du premier rendu. Les statistiques bénévoles et de flux filtraient historiquement toutes les sessions et tous les mouvements en mémoire; la PR pousse maintenant période/foire en SQL et ne charge que les fiches/utilisateurs référencés. Les options de foire et les requêtes de statistiques démarrent en parallèle.

Le plus lent `/catalog/search` dure 10,86 s et contient deux appels SQL séquentiels de 5,39 s et 5,43 s; App Insights ne fournit pas leur texte. Les facettes de genre et la lecture paginée sont des candidates visibles dans le handler, mais cette attribution reste à vérifier. La moyenne des moyennes horaires DTU est 0,6 %, avec un maximum horaire de 82 %, sans preuve de saturation continue. Investiguer Query Store/plans ou ajouter des timings et tags par étape avant de choisir une mise en cache ou un changement de capacité.

La [PR #346](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/346) est ouverte et la CI est en cours. Après fusion, déployer Books runtime puis Catalog; aucune migration requise. Aucun déploiement pendant cette enquête.

### Incident API ISBNdb — DEV — 2026-10-24

La révision API `vpd-api-ca-dev-fc--0000022` (`vpd-api:8f55d46`) est **Unhealthy** depuis
07:54 UTC et reçoit 100 % du trafic. Les logs de démarrage à 07:54:56 UTC montrent
`Body was inferred but the method does not allow inferred body parameters` sur
`DELETE /catalog/me/genre-favorites` : le paramètre `SetMemberGenreFavoriteRequest` doit
être explicitement `[FromBody]`. La dernière révision prête, `0000013`, ne reçoit pas le
trafic. Le Worker `vpd-worker-ca-dev-fc--0000024` (`vpd-worker:8f55d46`) est **Healthy**.

Le correctif est dans la [PR #341](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/341),
branche `fix/isbndb-api-startup-route` : annotation `[FromBody]` et test de construction
de l’endpoint. Aucun changement Azure n’a été fait. Après fusion,
redéployer l’API et vérifier que sa nouvelle révision est Healthy, que le trafic passe
dessus et que les routes ISBNdb répondent.

### Sessions de scan Catalog — 2026-10-22

La PR [#320](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/320) est ouverte et non fusionnée. Dans le portail admin Catalog, Toutes et En cours arrivent en tête; le filtre, le badge latéral et le libellé utilisent le statut API InProgress. La vue par défaut est Toutes.

Validation : build Catalog réussi avec les avertissements Angular de budget/CommonJS préexistants. La spec du composant passe 71/73; deux attentes de taille de page à 25 sont obsolètes, le catalogue utilise déjà 5. Les règles responsive flex-wrap/mobile ont été relues; le contrôle visuel authentifié reste à faire. Aucun déploiement ni migration.
### Administration bénévoles — réinitialisation du mot de passe — 2026-10-22

La [PR #316](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/316) ajoute
une action de reset dans `/administration`, pour les comptes locaux ayant un rôle bénévole.
La branche est poussée et la PR reste ouverte, non fusionnée. Aucun appel Entra réel ni
déploiement n’a été fait. Avant l’usage dans le tenant, consentir `User-PasswordProfile.ReadWrite.All`
et attribuer manuellement le rôle d’annuaire `User Administrator` au principal de service.
Les tests ciblés Application (15), Infrastructure (8), Pester (4), BackOffice (14) et les
builds API/BackOffice passent. La vérification visuelle authentifiée reste à faire; le navigateur
de test a été redirigé vers la connexion Entra. Graphify a extrait 2 015 fichiers puis a stagné,
sans fichier généré suivi.

### Administration Catalog — pagination et recherche ISBN — 2026-10-20

La PR [#301](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/301) réduit à cinq le nombre de fiches ordinaires chargées par page dans `/administration/catalogue` ; la pagination API existante est conservée. La recherche ISBN interroge le référentiel externe BnF/Open Library. Le résultat exact est maintenant transmis à la liste qui héberge le formulaire de vérification et d’ajout, ce qui rend la fiche proposée visible. L’en-tête « Le fonds de livres / Toutes les fiches » reprend l’espacement déjà utilisé ailleurs dans l’administration.

Validation : `npm ci`, build Catalog et `git diff --check` réussis. Les avertissements de budget Angular et CommonJS préexistants restent présents. Aucun test automatisé n’a été lancé ; les règles responsive ont été relues, mais le contrôle visuel authentifié avec des données réelles reste à faire. Graphify a extrait 1 739 fichiers, sans rendre le rapport HTML au-delà de 8 312 nœuds. Aucun changement API/base, déploiement ou import n’a été effectué. Après merge, déployer Catalog puis vérifier la pagination et une recherche ISBN dans le portail admin connecté.

### Badges de navigation de l'administration — 2026-10-22

La PR #327 a fusionné le préchargement des totaux Catalogue, ISBN en cours d’analyse et Livres rares à l’arrivée sur `/administration`. Chaque requête de compteur ne demande qu’une fiche ; le sélecteur mobile reprend les mêmes valeurs. Aucun déploiement ni changement API/base n’est inclus.

Validation : les 74 tests de `CatalogAdministrationPageComponent` et le build Catalog passent. Trois attentes obsolètes ont été alignées sur le comportement courant : les deux tailles de page à cinq fiches et l’appel `getOverview` en toutes périodes. Le build conserve les avertissements Angular préexistants de budget et CommonJS. Le contrôle visuel authentifié avec données réelles reste à faire. Graphify a extrait 1 784 fichiers ; le rendu échoue sur la limite du graphe à 8 546 nœuds, y compris avec `--no-viz`.

### Téléversement manuel des couvertures — 2026-10-20

La branche `feat/admin-book-cover-upload` ajoute le remplacement de couverture dans la
fiche Catalog d'administration. Les images JPEG, PNG et WebP (8 Mio maximum) vont dans
le conteneur public `book-covers`; leur URL est enregistrée dans `Books.CoverUrl` et la
correction manuelle est verrouillée contre l'enrichissement. Les couvertures découvertes
par BnF/Open Library/Google Books gardent leurs URLs directes. La [PR #297](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/297)
est ouverte, non fusionnée, et aucun déploiement n'a été fait. Les tests Catalog ciblés
(91), handler (2), Blob (3), builds Catalog/API/AppHost et compilation Bicep passent.
Le contrôle admin authentifié reste à faire ; `graphify update .` a réextrait l'AST mais
la visualisation dépasse la limite de 8 293 nœuds. Après fusion : `Infra - deploy`
(what-if puis deploy), `Books runtime - deploy`, puis `Catalog - deploy`. Aucune migration
SQL n'est requise.

### Vues de recherche du Catalogue — 2026-10-20

La [PR #281](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/281) a été fusionnée le 2026-10-20. Elle ajoute deux modes aux résultats : Grille carrée par défaut et Liste. La liste est un choix explicite avec le paramètre URL view=list ; les URL existantes avec view=grid restent compatibles. Recherche, filtres et pagination sont conservés lors du changement ; les livres rares gardent leur présentation dédiée.

Validation de la PR #281 : 39 tests ciblés réussis et build Catalog réussi. Sur la suite complète, 504/506 tests passent ; les deux échecs sont dans les specs AccountCard préexistantes, non modifiées. Contrôle à 1440×900 et 390×844 ; l’API locale était indisponible pour inspecter des fiches peuplées. Graphify a extrait l’AST, mais ne peut pas rendre la visualisation HTML avec un graphe de 8 242 nœuds.

La [PR #294](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/294) a été fusionnée le 2026-10-20. Elle a compacté « Suivre » en mode grille, mais le bouton restait dans un pied de carte séparé.

La [PR #298](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/298) est ouverte, non fusionnée. Elle aligne « Suivre » à droite de la disponibilité dans la carte, sans bandeau inférieur ; la vue liste reste inchangée. Le clic ajoute le livre au suivi membre existant (œuvre ou édition selon son identifiant) ; le compte membre présente cette destination sous « Livres suivis », distincte de la recherche du catalogue. Le bouton conserve une cible tactile de 44 px et le statut « Suivi » garde la même hauteur pour l’alignement.

Validation : `npm ci` et build Catalog réussis. npm signale 33 vulnérabilités dans les dépendances installées ; le build conserve les avertissements existants de budget et CommonJS. Aucun test automatisé n’a été lancé. L’API du catalogue répond HTTP 503, donc le contrôle visuel responsive avec des fiches peuplées reste à faire. Graphify a extrait l’AST, mais échoue au rendu HTML sur la limite de 8 312 nœuds après le rebase. Après fusion, lancer Catalog - deploy ; aucune migration n’est nécessaire.

### Page publique Livres rares du Catalogue — 2026-10-20

La [PR #287](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/287) est ouverte,
non fusionnée. Elle retire le bloc « Prochaine bourse », demande uniquement les exemplaires
disponibles même si l’URL conserve `includeSold=true`, garde la pagination API et remplace le
select de tri par un menu violet accessible au clavier, aligné sur `/recherche`.

Les 9 tests ciblés et le build Catalog passent. La suite complète est à 509/511, avec deux
échecs AccountCard déjà présents sur le baseline. Le contrôle responsive à 1440×900 et
390×844 ne montre pas de débordement ; l’API locale était indisponible pour charger des fiches
réelles. Graphify extrait l’AST mais sa visualisation HTML dépasse la limite de 5 000 nœuds.
Aucun déploiement ni changement de schéma. Après fusion, lancer Catalog - deploy et vérifier
la page avec l’API disponible.

### Demandes manuelles sans compte — F-12 — 2026-10-15

Les tâches T0–T24 ont été livrées par [PR #252](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/252),
fusionnée le 2026-10-14. Le run [Books runtime - deploy #38689858408](https://github.com/FlorianDrevet/Vole-Papillon-Damour/actions/runs/38689858408)
a appliqué la migration `AddManualBookRequests` et déployé l'API/Worker; les déploiements
[Catalog #38689891967](https://github.com/FlorianDrevet/Vole-Papillon-Damour/actions/runs/38689891967)
et [Scan #38689915502](https://github.com/FlorianDrevet/Vole-Papillon-Damour/actions/runs/38689915502)
ont aussi réussi le 2026-10-15 sur `e26dacc8`.

L'amélioration UX a été livrée par [PR #259](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/259),
fusionnée le 2026-10-15 depuis `feat/manual-request-admin-ux`. Elle ajoute l'onglet paginé des
personnes et la recherche avant création, puis garde portée, recherche et actions fixes autour
d'une liste d'éditions défilante. Aucun changement de schéma n'est inclus dans cette PR.

Validation UX du 2026-10-15 : build API (5 projets, 0 erreur) et build Catalog (0 erreur),
`git diff --check` et `graphify update .` réussis. Les avertissements existants de budget
bundle/CSS et de dépendances CommonJS restent présents. Aucun test automatisé n'a été lancé
sur ce suivi. La page locale reste derrière Microsoft Entra et l'API locale n'était pas
disponible; le contrôle visuel authentifié du dialogue à 390 / 1440 px reste à faire.

Correctif du 2026-11-22 : [PR #417](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/417)
ouverte et non fusionnée. La création d'une personne dans « Demandes manuelles » est désormais
possible sans recherche préalable; la recherche reste disponible pour retrouver une fiche à
réutiliser. Le build Catalog, `git diff --check` et Graphify réussissent (21 585 nœuds,
65 985 arêtes, 634 communautés), avec les avertissements existants de bundle/CSS/CommonJS.
Les tests automatisés n'ont pas été lancés. Le navigateur local atteint l'écran Microsoft
Entra; la revue responsive authentifiée reste à faire. Aucun changement de schéma ou
déploiement. Après fusion, lancer `Catalog - deploy`.

### Navigation mobile du Catalog — 2026-10-15

[PR #261](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/261) a été fusionnée le
15 octobre. Le menu mobile garde uniquement les entrées principales; la liste des
genres reste dans le sous-menu desktop. Le lien « Mon compte » ou le nom du membre connecté
est fixé sous la zone défilante, au-dessus de la zone de sécurité de l'écran.

Le build Catalog passe après rebase. Le contrôle responsive couvre 320×568, 390×844 et
1440×900. Les tests automatisés n'ont pas été lancés. L'API locale et une session authentifiée
n'étaient pas disponibles pour le contrôle visuel. Aucun déploiement ni changement de base
n'est inclus; lancer `Catalog - deploy` après fusion, sans migration.

Validation initiale du 2026-10-12 avant fusion de #252 : build backend 14 projets sans erreur,
976 tests backend réussis, Scan 300/300 et Catalog 485/487 (deux échecs AccountCard déjà
signalés au baseline); suites ciblées `manual-requests` 28/28, administration 61/61 et page
légale 6/6. Les 76 zones dans 17 pages étaient vérifiées et les vues contrôlées à 390 / 1440 px
ne débordaient pas horizontalement.

### Remise à zéro avant import ISBN — DEV — 2026-10-20

La procédure protégée a été livrée par la [PR #244](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/244), fusionnée. La PITR [#39380946520](https://github.com/FlorianDrevet/Vole-Papillon-Damour/actions/runs/39380946520) a réussi le 20 octobre.

La cible confirmée pour cette demande est `vole-papillon-damour-db` en DEV. L'aperçu [#39327940690](https://github.com/FlorianDrevet/Vole-Papillon-Damour/actions/runs/39327940690) n'était pas exploitable : le SQL a échoué sur l'alias réservé `RowCount`, alors que le workflow le déclarait vert. Les PR [#262](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/262), [#263](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/263), [#264](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/264) et [#265](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/265) ont depuis corrigé la portée de suppression aux seules identités Entra désactivées, l'ordre des clés étrangères, le contrôle hash et le tenant Graph.

L'aperçu [#39383030122](https://github.com/FlorianDrevet/Vole-Papillon-Damour/actions/runs/39383030122) a échoué au jeton Entra avant SQL. Le workflow utilise maintenant `ENTRA_GRAPH_TENANT_ID` séparément du tenant Azure. Le run [#39384049102](https://github.com/FlorianDrevet/Vole-Papillon-Damour/actions/runs/39384049102) a obtenu Graph et interrogé la base sans modification ; Graph a renvoyé 0 identité désactivée, puis le SQL a arrêté l'aperçu car il ne trouvait pas exactement une ligne pour chacun des deux comptes protégés attendus.

L'utilisateur confirme que seul `floriandrevet@icloud.com` doit être protégé spécifiquement ; tout autre profil SQL reste conservé s'il n'est pas lié à un identifiant Entra désactivé. La [PR #266](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/266) adapte le script et la procédure à cette règle, puis a été fusionnée. L'aperçu [#39386475994](https://github.com/FlorianDrevet/Vole-Papillon-Damour/actions/runs/39386475994) a réussi : 31 livres, 24 sessions, 75 mouvements, 1 demande manuelle, 1 livre rare, 5 alertes en attente ; 4 profils SQL à conserver, keeper iCloud trouvé exactement une fois, zéro profil Entra désactivé. Les comptes d'événements et d'actualités sont protégés et leur prévisualisation est intacte.

L'application initiale [#39387038172](https://github.com/FlorianDrevet/Vole-Papillon-Damour/actions/runs/39387038172) a échoué avec SQL Server `Msg 1934` : `QUOTED_IDENTIFIER` était désactivé pendant le `DELETE`. Elle n'a pas retourné `COMMITTED`, et l'aperçu [#39387249034](https://github.com/FlorianDrevet/Vole-Papillon-Damour/actions/runs/39387249034) a confirmé le rollback. La correction a été fusionnée dans la [PR #267](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/267).

Après réussite de la PITR [#39380946520](https://github.com/FlorianDrevet/Vole-Papillon-Damour/actions/runs/39380946520), l'aperçu [#39389628834](https://github.com/FlorianDrevet/Vole-Papillon-Damour/actions/runs/39389628834) a confirmé la cible DEV, un profil `floriandrevet@icloud.com`, 4 profils SQL conservés, 0 identité Entra désactivée et le hash `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`. Les volumes avant reset étaient de 31 livres, 24 sessions de scan, 75 mouvements et 5 alertes livres en attente.

L'application [#39389885124](https://github.com/FlorianDrevet/Vole-Papillon-Damour/actions/runs/39389885124) a retourné `COMMITTED` le 2026-10-20 : le compte protégé iCloud est conservé, aucun profil lié à une identité désactivée n'a été supprimé (Graph en a renvoyé 0), et 5 alertes livres en attente ont été supprimées. L'aperçu de contrôle [#39390080334](https://github.com/FlorianDrevet/Vole-Papillon-Damour/actions/runs/39390080334) montre à zéro toutes les tables livres, scans et alertes répertoriées, 4 profils SQL conservés, et des volumes protégés inchangés : Actualities 23, AssoEvents 29, LinePartie 186, Lots 240, Parties 78, SocialPostImports 21.

Le Worker `vpd-worker-ca-dev-fc` a été redémarré après le contrôle ; Azure Container Apps affiche `Running`, `Ready for traffic` et 1 réplica. Le portail signale également une erreur de probe de démarrage (`ProbeFailed`, code 1), une erreur de scaler (`ScaledObjectCheckFailed`) et d'autres erreurs actives ; les journaux du Worker restent à examiner avant l'import ISBN. L'opération concerne les lignes SQL ; elle ne supprime ni identités Entra ni images rares dans Blob Storage.

### Préparation de l'import application — 2026-10-20

La source choisie par l'utilisateur est le fichier
`C:\Users\flori\Downloads\Import_ISBN_2026-10-20\application-only\isbn_application_import.csv`.
Le fichier application préparé contient 7 748 ISBN-13 valides et uniques. L'en-tête source
était `Isbn13;Nombre_de_photos`; le parseur Catalog exige `ISBN;Nombre_de_photos`. La colonne
`Nombre_de_photos` est conservée pour la compatibilité CSV mais n'est pas utilisée comme
quantité de stock ni comme métadonnée de livre. Les lots ont été écrits dans
`C:\Users\flori\Downloads\Import_ISBN_2026-10-20\application-only\lots_50` :
`lot_001.csv` à `lot_154.csv` contiennent 50 ISBN chacun, `lot_155.csv` en contient 48.
`LISEZ-MOI.md` décrit l'ordre et `avancement.csv` fournit une ligne de suivi par lot,
initialisée à `A importer`. Les 7 748 lignes sont présentes une seule fois ; le fichier source
reste inchangé et les CSV de lots restent hors du dépôt.

La PR [#269](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/269) est fusionnée.
Elle livre une route d'administration
`POST /books/admin/books/import` limitée à 100 ISBN-13 par lot, avec validation complète,
transaction par lot et reprise idempotente. L'écran d'administration Catalog lit le CSV
original, présente les lignes valides/invalides et envoie les ISBN en lots séquentiels. Chaque
nouvelle fiche reçoit un exemplaire disponible et une entrée de stock `DirectEntry`, attribuée
au compte administrateur connecté ; les métadonnées restent en attente. Les fiches déjà
présentes ne sont pas modifiées, ce qui rend la relance idempotente. Aucun mouvement ni scan
de session n'est recréé pour les anciens scans effacés. L'utilisateur a testé un premier
échantillon ; aucun lot complet n'a été chargé par l'assistant.

La PR [#275](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/275), fusionnée le
2026-10-20, ajoute la mise
en file immédiate des ISBN créés après le commit SQL et une pause d'une seconde entre ISBN
dans le traitement de la file API et dans le balayage groupé Worker. La file API est en
mémoire ; le balayage horaire reste le mécanisme de reprise après redémarrage. La cadence est
appliquée par processus et n'est pas un limiteur distribué partagé entre API et Worker.
La fonctionnalité n'est pas encore confirmée déployée dans l'environnement DEV.

La PR [#300](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/300), ouverte le
2026-10-20, améliore l'interface d'import : elle accepte plusieurs CSV à la fois ou ajoutés
successivement, déduplique les ISBN entre fichiers et affiche une aide sur le format UTF-8
attendu. Le build Catalog passe après rebase sur `origin/main`. Aucun test automatisé n'a été
lancé et le contrôle responsive authentifié reste à faire, car la page locale demande une
connexion. Aucun lot n'a été importé et aucun déploiement n'a eu lieu ; après fusion, lancer
`Catalog - deploy` sans migration.

### File d'analyse des ISBN incomplets — 2026-10-20

La PR [#271](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/271) filtre les
livres `Pending`, `Failed`, `NotFound` ou sans titre des résultats, détails et sitemap publics,
ainsi que de la liste admin principale. Elle ajoute `/administration/isbn-queue`, qui affiche
ISBN, statut, raison, tentatives et date, avec les actions de correction, relance et suppression.
La suppression est auditée : un candidat avec mouvements est marqué `Discarded` et son stock
disponible est retiré par un mouvement ; une fiche sans mouvement est supprimée. La migration
`20261020132445_AddBookMetadataFailureReason` ajoute la raison d'échec, limitée à 500 caractères.

La branche de cette PR a été fusionnée localement avec la dernière `origin/main` afin de résoudre
les conflits de documentation ; elle garde les changements de filtrage, de file, de relance et
de suppression, ainsi que l'enrichissement immédiat et sa cadence d'une seconde de la PR #275.
Les validations combinées sont Domain 208, Application 548, API 85, Infrastructure 204 ; 91
tests Catalog ciblés, builds Catalog et Worker réussis ; `dotnet ef migrations has-pending-model-changes`
confirme que le modèle correspond à la migration. La suite Catalog complète n'a pas été relancée ;
le résultat antérieur de la PR était 489/492, avec trois échecs dans AccountCard/CatalogNavigation
non modifiés. Aucun déploiement ni import n'a eu lieu. Après fusion, appliquer la migration avec
Books runtime - deploy (`run_migrations: true`), déployer Catalog et vérifier la file et l'absence
de fiches incomplètes dans le catalogue public avant d'importer le CSV.

Contrôle du Worker effectué dans Azure Container Apps après le reset :
`vpd-worker-ca-dev-fc` était `Running` et `Ready for traffic`, avec `minReplicas: 0` et
`maxReplicas: 1`. Le portail listait encore six erreurs de probe au démarrage (cinq retours
code 1 et un délai de 1 seconde), mais les invocations `Functions.Enrich` et `Functions.Sweep`
à 09:00 UTC ont réussi (20,6 s et 24,9 s). Le scaler de timer affichait les quatre règles
attendues. Recontrôler les alertes et le prochain passage du Worker avant l'envoi des lots.
Après fusion et déploiement des PR nécessaires, importer `lot_001.csv`, vérifier dans Catalog
les compteurs de création / fiches déjà présentes, le stock créé et le statut d'enrichissement,
puis mettre à jour `avancement.csv` avant de charger le lot suivant. En cas d'erreur, garder le
lot concerné identifié et le reprendre de façon idempotente. Ne pas charger les autres CSV.

### Signalement livre introuvable — F-11 — 2026-09-24

Les tâches SIG-1 à SIG-16 sont implémentées. La suppression de compte conserve les
signalements ouverts et clôturés, détache le membre et efface le commentaire libre.
Les décisions techniques appliquées fixent le plafond sur 24 heures glissantes, la
caducité dans la transaction qui épuise le stock et la clôture groupée par fiche.

### Suivi du signalement livre introuvable — 2026-10-01

La [PR #248](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/248), fusionnée le
1er octobre, limite le formulaire et le contrat à un commentaire facultatif, place le bloc
de signalement dans sa propre cellule à côté du livre sur grand écran et aligne le schéma
final avec la migration `20261001111037_RemoveNotFoundReportLocation`. L'application de
cette migration en base n'a pas été vérifiée dans cette mise à jour. Le correctif séparé de
`RetireSelectionPersonalStatuses` doit être fusionné avant le prochain déploiement
`Books runtime - deploy` avec `run_migrations: true`; déployer Catalog après l'API.

Validation locale : Domain/Application/Infrastructure/API 171/454/177/64 tests réussis,
build Catalog réussi et suite Catalog 447 réussis avec 3 échecs AccountCard hors périmètre.
Contrôle visuel avant rebase : 1440×1100 et 390×844 sans débordement horizontal. Le contrôle
n'a pas été répété après le rebase sur la PR #247, à la demande de l'utilisateur. Aucun
déploiement ni accès à une base distante n'a été effectué.

### Incident de déploiement DEV — 2026-09-25

Le run `Books runtime - deploy` #36059976334 a construit les images, puis échoué pendant
l'application de `20260924140025_RetireSelectionPersonalStatuses`. La copie des anciens
statuts joignait `Books` sur `b.Id`, alors que `BookConfiguration` mappe la clé `Book.Id`
vers la colonne SQL `Books.Isbn13`. SQL Server a retourné `Invalid column name 'Id'` ;
le workflow n'a donc pas atteint le rollout de l'API ni du Worker. Le correctif remplace
la jointure par `b.Isbn13 = s.Isbn13`. Après fusion, relancer le workflow avec
`run_migrations` activé puis vérifier les endpoints `/books/admin/not-found-reports`
et `/books/admin/not-found-reports/summary`.

Validation du correctif : builds Release Infrastructure (3 projets) et API (5 projets)
réussis ; le script SQL EF généré entre `AddBookNotFoundReports` et
`RetireSelectionPersonalStatuses` contient la jointure `Book…60449 tokens truncated…58 tests ChromeHeadless Catalog, 319 tests backend, builds API/Worker/Catalog et `graphify update .` passés ; aucun déploiement effectué. |
| 2026-09-06 | Windows | **Déploiement post-merge et ACS/e-mails.** Après le merge de la PR #72 (`ead9e79`), les runs `Infra - deploy` `34031915751`, `Books runtime - deploy` `34032046904`, `Website - deploy` `34032231011`, `BackOffice - deploy` `34032230503`, `Catalog - deploy` `34032230663` et `Scan - deploy` `34032231264` sont verts. Le workflow `ACS Email - configure` `34046166674` a vérifié propriété/SPF/DKIM/DKIM2, créé `vpd-acs-comm-dev`, autorisé l'identité Worker, posé le secret webhook dans Key Vault, activé l'envoi Worker et créé l'abonnement Event Grid. PR [#74](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/74) conserve cette configuration reproductible et reste ouverte ; aucun e-mail de test n'a été envoyé. |
| 2026-09-06 | Windows | **Publication du `main` courant après PR #67.** `c490097` a été déployé sur l'API et le Worker par `Books runtime - deploy` `34048120747`, et sur le Catalog par `Catalog - deploy` `34048120650`. Migrations non rejouées car déjà appliquées ; smoke public post-rollout : catalogue, robots, sitemap, API `/health` et recherche en `200`. |
| 2026-09-06 | Windows | **P1-10 — persistance métier de la caisse.** Correction du trou identifié dans la PWA Scan : `VALIDER` ne se contente plus d'effacer l'écran. Les ventes sont conservées dans un magasin IndexedDB dédié, décrémentent immédiatement la projection locale, puis sont rejouées vers `POST /scan/sales` avec `ClientGestureId` idempotent ; la réponse réconcilie `qtyAvailable` et `salesCount`. Le rôle `Caisse` est accepté par le front, le delta catalogue est partagé entre `Tri` et `Caisse`, et l'accès UI est filtré par rôle. Validation locale : 85 tests ChromeHeadless Scan, build production Scan et 292 tests backend ; aucun déploiement ni test manuel de coupure réseau à distance. Branche `fix/scan-cash-sales`, PR à ouvrir. |
| 2026-09-05 | Windows | **Clôture de la reprise nocturne.** PR #65 fusionnée en `f3fd148`; le CI `main` `33934370102` est vert après validation du backend, de MAUI Android, des quatre fronts et des trois images de conteneur. Le dépôt est propre et aucune PR n'est ouverte. La revue finale, les décisions et les gates encore ouvertes sont consignées ci-dessus et dans `docs/bourse-aux-livres/plan/DECISIONS-2026-09-04-overnight.md`. |
| 2026-09-05 | Windows | **Revue finale et traçabilité.** Relecture des changements PR #61 et #63 : la suppression locale est transactionnelle et nettoie les projections strictement membre avant anonymisation/suppression ; le chemin SQLite évite `JSON_VALUE` et le chemin SQL Server optimisé est conservé. Le correctif robots couvre les deux routes privées présentes dans le routage, met à jour le HTML SSR et la meta client, et le smoke live est cohérent. Aucun défaut bloquant supplémentaire trouvé. Point de maintenance : si une sous-route privée est ajoutée, étendre le helper robots, le middleware SSR et les tests. PR #64 est fusionnée en `d097792`; CI `main` `33933202774` vert. Les gates ACS, heartbeats, benchmarks et tests physiques restent ouvertes. |
| 2026-09-05 | Windows | **PR #63 — cohérence SEO et dernier déploiement catalogue.** La revue a détecté que le HTML statique générique rendait les routes privées `/compte` et `/administration` indexables malgré leur en-tête `X-Robots-Tag`. Le correctif pose `noindex, nofollow` par défaut et recalcule la directive sur chaque navigation publique/privée. Validation : 34 tests ChromeHeadless Catalog, build Catalog, smoke SSR local, CI PR #63 (`33931556397`, `33931558967`) et `graphify update .`. PR [#63](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/63) fusionnée en `3a6e887`; `Catalog - deploy` `33932087193` a roulé `vpd-catalog:3a6e887`. Le smoke HTTPS confirme `index, follow` sur `/`, `noindex, nofollow` sur les deux routes privées, et `200` sur robots/sitemap. Aucun changement DNS ou Entra n'était nécessaire. |
| 2026-09-05 | Windows | **PR #61 — revue et déploiement final.** Après reproduction TDD, le lookup de suppression de compte n'utilise plus `JSON_VALUE` dans le chemin SQLite/Aspire. La revue a aussi corrigé la cascade de confidentialité : watchlists, items, historique d'alertes, rebonds et outbox `AlertEmail` sont retirés avant anonymisation ou suppression, tandis que les mouvements et sessions historiques sont conservés. Validation : 291 tests backend, `git diff --check`, tests ciblés et `graphify update .`; les CI `33929259723` et `33929261525` sont vertes. PR [#61](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/61) fusionnée en `dcc0c23`. `Books runtime - deploy` `33929828651` a roulé API/Worker avec ce tag partagé, sans migration ; smoke API/catalogue/Scan, DNS et certificats sont verts. Les heartbeats `Sweep`/`Enrich`, ACS et les campagnes physiques restent à mesurer. |
| 2026-09-04 | Windows | **Runtime Books post-merge.** Le workflow `Books runtime - deploy` `33908408641` a été lancé depuis `main` (`585a0ac`) avec `run_migrations=true` : API et Worker partagent le tag `585a0ac`, toutes les migrations EF en attente ont été appliquées à Azure SQL, la règle firewall temporaire a été supprimée et le rollout a réussi. `/health`, les routes catalogue API et les domaines publics répondent `200`. Le prochain relevé est le heartbeat `Sweep`/`Enrich`; `P1-9` à `P1-11` restent à exécuter. |
| 2026-09-04 | Windows | **Scanette — retours de test terrain.** Depuis `origin/main` fraîchement récupéré dans le worktree `Vole-Papillon-Damour-scan-workflow`, la consultation et la caisse démarrent automatiquement la caméra et la relancent après chaque lecture ; la caisse affiche ses livres sous le cadre et permet de retirer n’importe quelle ligne. `RG-04` signale un ISBN répété en moins de cinq secondes, le verdict est compacté, et la fin de session synchronise/clôt la session distante avant d’effacer le snapshot local afin qu’un nouveau tri ne reprenne pas l’ancien. Validation : 74 tests ChromeHeadless, contrat bootstrap, build production Scan et `graphify update .` ; aucun déploiement. Le contrôle visuel des écrans authentifiés et le retest iPhone restent à faire. PR [#52](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/52) ouverte. |
| 2026-09-04 | Windows | **Correctif catalogue/Scan — publication et prochaine bourse.** Le catalogue choisit désormais la bourse à venir selon `DateStart` et reconstruit les heures civiles depuis la date de la bourse, ce qui corrige le faux « 3 mars 2027 » provoqué par des heures historiques. La Scanette synchronise automatiquement les décisions, refuse de terminer avec un dernier geste `Pending`, puis conserve une demande de clôture jusqu'à confirmation serveur. Validation : 273 tests backend, 78 tests ChromeHeadless et build de production Scan. Après le rollout du runtime Books et des migrations par le run `33908408641`, les contrôles Azure en lecture seule confirment encore `books: []` et la bourse de mars sur `/catalog/fairs/next`, tandis que les événements Website listent la bourse du 7 au 12 octobre ; il reste à déployer ce correctif, puis à laisser rejouer la session locale ou à rescanner si IndexedDB a été perdue. |
| 2026-09-04 | Windows | **Déploiement post-merge et authentification.** Après le merge de la PR #45 (`9f8ec55`), les workflows `Catalog - deploy` `33906639354`, `Scan - deploy` `33906624368` et `Infra - deploy` `33906654599` sont réussis. Les deux domaines répondent en HTTPS ; les URI publiques des inscriptions `vpd-catalog-dev` et `vpd-scan-dev` sont visibles dans Entra. Le redirect Scan atteint l'écran applicatif et applique correctement le contrôle du rôle `Tri`. Le runtime API/Worker et les migrations SQL restent à lancer explicitement. |
| 2026-09-04 | Windows | **Correctif Website — horaires des trois prochains événements.** Depuis `origin/main`, le worktree `Vole-Papillon-Damour-fix-home-event-hours` corrige la carte d'accueil pour reprendre la même règle que la fiche : `hourOpenDoors` pour les bourses aux livres, `dateStart` pour le loto et les autres événements. Le test de non-régression couvre les trois types ; 67 tests ChromeHeadless, le build Website et `graphify update .` passent. Contrôles navigateur lecture seule à 390 px et 1280 px ; aucun déploiement ni changement API. PR #47 ouverte depuis la branche `fix/home-event-hours`. |
| 2026-09-04 | Windows | **Catalogue — activation API.** Le run `API - deploy` `33903473628` a construit et déployé `vpd-api:dc4ec74` sans migration SQL. Après activation de la révision, `/catalog/search` et `/catalog/sitemap.xml` répondent `200`; les smoke tests HTTPS du catalogue (`/`, `/robots.txt`, `/sitemap.xml`) et de la Scanette (`/`) répondent `200`. |
| 2026-09-04 | Windows | **Catalogue + Scan — domaines publics.** Depuis le worktree `feat/catalogue-deploy-auth`, validation OVH des CNAME/TXT `asuid` vers les deux Container Apps et validation Azure des certificats managés SNI `Secured` pour `livres.volepapillondamour.fr` et `scan.volepapillondamour.fr`. Alignement Bicep, Dockerfile, workflow Scan, documentation et URI de redirection Scan sur les origines canoniques. Validation locale : 4 tests de contrat, 61 tests ChromeHeadless, build production Scan, build Docker et compilations Bicep. Les URI Entra publiques ont ensuite été vérifiées dans le portail et le rollout Scan post-merge est réussi. |
| 2026-09-04 | Windows | **Correction du smoke metadata.** Le middleware API mappe désormais l'exception d'indisponibilité des fournisseurs bibliographiques vers `503 Service Unavailable` au lieu de `500`; le résolveur conserve son exception afin que le Worker réessaie plutôt que d'écrire un cache négatif. Test API dédié, 4 tests du résolveur et build API passent. Aucun déploiement applicatif n'a été lancé pour ce correctif ; le endpoint DEV a été retesté séparément en `200` lorsque Open Library était disponible. |
| 2026-09-04 | Windows | **P1-5 — nouveau visuel Scanette.** Intégration locale des écrans de maquette : accueil et choix de session, tri avec verdicts colorés, bandeau hors ligne, saisie manuelle, fin de session, caisse et consultation sans écriture. Ajout de la consultation catalogue locale sans geste d'outbox et conservation de la décision de mode dans IndexedDB. Validation : 53 tests ChromeHeadless, build production Scan et contrôle responsive navigateur à 390 px/1280 px. Aucun déploiement ; la persistance métier de caisse et les gates physiques restent séparées. |
| 2026-09-04 | Windows | **P1-6 à P1-8 — worker, qualité runtime et déploiement.** Ajout de `Sweep`/`Enrich`, fermeture des sessions inactives, release/rattachement des annonces, enrichissement bibliographique avec cache négatif et couvertures Blob, livraison d'alertes ACS désactivée par défaut, bourses Books annulables, plafonds/alertes App Insights, CORS par origines et workflow runtime avec migrations avant rollout. Corrections TDD de l'isolation des types dans l'outbox de suppression de comptes et de la rétention des utilisateurs référencés par l'historique Books. Suite backend complète : 247 tests passés ; build de solution sans erreur. La vérification ACS est encore « underway », et les gates physiques/P1-9 restent non déclarables à distance. |
| 2026-09-03 | Windows | **P1-5 — contrats API, PWA Scan et synchronisation hors ligne.** Ajout des contrats `GET /scan/catalog/delta`, ouverture/rejeu de session, scans et clôture sous autorisation `Tri`, avec projections compactes, suppressions masquées et reprojection lors des changements de listes. Le Scan conserve désormais `catalog`/`outbox`/`session` dans IndexedDB persistant, calcule le verdict local, restaure le dernier geste, protège les appels par MSAL et rejoue la file séquentiellement au retour du réseau ; le service worker ne met en cache que la coquille et les métadonnées publiques. Ajout de la migration locale `20260903211547_AddWatchlistUpdatedAt`, générée avec reprise de `CreatedAt` pour les lignes existantes. Validation finale : 72 tests Domain, 93 Application, 29 Infrastructure, 49 ChromeHeadless, build solution, contrôle EF et builds Scan production/développement. Aucun changement Azure, DNS, secret, déploiement ou migration de production ; `QT-02`, `QT-03` et `QT-08` restent à relever hors dépôt. |
| 2026-09-03 | Windows | **`QT-02` — relevé tenté après la fenêtre d'observation.** La session Azure ouverte est authentifiée dans le locataire `b23c80b3-9776-4840-8255-fcbf3b3500fd`, alors que l'abonnement et `vpd-law-dev` attendent `91a30855-a777-43a6-8fad-66854b9a4d1b` ; le worker et les journaux répondent `401 Aucun accès`. Aucun changement Azure n'a été effectué ; le worker reste gelé jusqu'à une session du bon locataire. |
| 2026-09-03 | Windows | **P1-4 — transport ACS/Event Grid et handshake (`RG-31`).** Ajout de `POST /integrations/acs/email-delivery-reports`, protégé par le secret partagé `X-Vpd-EventGrid-Secret`. L'endpoint désérialise les contrats Event Grid typés, renvoie `validationResponse` pour `SubscriptionValidationEvent`, transmet les rapports ACS non réussis au handler de rebond et acquitte les statuts livrés/étendus, les destinataires inconnus et les membres sans watchlist. Validation : 72 tests Domain, 88 Application, 29 Infrastructure, suite `.slnx` et build ; aucune configuration Azure ni migration n'a été appliquée. |
| 2026-09-03 | Windows | **P1-4 — ledger d'idempotence des rebonds (`RG-31`).** `RecordEmailBounce` accepte l'identifiant fournisseur, le valide, enregistre chaque événement ACS une seule fois dans `EmailBounceEvents` et protège cette identité par un index unique ; un rejeu séquentiel retourne l'état courant sans incrémenter `BounceCount`, et un identifiant déjà associé à un autre membre est rejeté. Ajout de la migration locale `20260903192839_AddEmailBounceEventLedger`, non appliquée à Azure. Validation : 72 tests Domain, 84 Application, 29 Infrastructure, suite `.slnx` et build ; le transport ACS/Event Grid, l'handshake et l'exposition API restent à faire. |
| 2026-09-03 | Windows | **P1-4 — traitement métier des rebonds (`RG-31`).** `Watchlist` compte les échecs consécutifs, suspend les alertes au troisième rebond et réinitialise le compteur après une remise réussie sans réactiver automatiquement une liste suspendue. `RecordEmailBounce` persiste la transition dans une transaction et renvoie uniquement le compteur/statut. Validation : 70 tests Domain, 82 Application, 29 Infrastructure ; aucun changement de schéma ni action Azure. L'identifiant d'événement fournisseur, le transport ACS/Event Grid, l'exposition API et l'appel worker restent à faire. |
| 2026-09-03 | Windows | **P1-4 — actions d'administration sur les alertes (`RG-45`).** Ajout en TDD de `CancelBookAlerts` et `ForceBookAlerts`. L'annulation ne touche que les lignes `AlertEmail` `Pending` de la session ; l'envoi forcé libère un éventuel bail et ramène `DueAt` à l'instant UTC, pour laisser le worker effectuer l'envoi. `ReassignSessionMode` annule puis recalcule les alertes encore en attente dans la même transaction, sans recréer celles déjà envoyées. Validation : 67 tests Domain, 80 Application, 29 Infrastructure ; aucun changement de schéma et aucune action sur Azure. Le rappel de rebond, le transport et `QT-02` restent ouverts. |
| 2026-09-03 | Windows | **P1-4 — listes de recherche et mise en file des alertes.** Ajout en TDD de `Watchlist`, `WatchlistItem`, `UserAlertHistory` et `BookAlertOutbox`. À la clôture, les entrées correspondantes sont groupées par membre dans une seule ligne `AlertEmail`, avec `DueAt` configurable, cooldown anti-répétition et exclusion des membres suspendus ; les annonces `PROCHAINE BOURSE` sans date restent hors file. Ajout de la migration `20260903185500_AddBookWatchlistsAndAlerts`, sans application Azure. Validation : 67 tests Domain, 77 Application, 27 Infrastructure, suite `.slnx`, build et EF sans modèle en attente. L’envoi worker, l’annulation/envoi forcé, les rebonds et le transport restent à faire ; `QT-02` reste ouverte. |
| 2026-09-03 | Windows | **P1-4 — métadonnées et suppression contrôlée.** Ajout en TDD de `UpdateBookMetadata` et `DeleteBook`. Les champs manuellement sélectionnés sont fusionnés dans `ManuallyEditedFields` et ne peuvent plus être remplacés par un rafraîchissement automatique ; une suppression n'est acceptée que si la fiche n'a aucun mouvement ni annonce, et les ventes sont refusées explicitement. Validation : 61 tests Domain, 76 Application, 21 Infrastructure, suite `.slnx`, build et contrôle EF sans modèle en attente. Aucun schéma ni endpoint n'a changé ; l'outbox d'alertes, le transport et `QT-02` restent à traiter. |
| 2026-09-03 | Windows | **P1-4 — socle interne élargi.** Ajout en TDD de `RegisterSale`/`VoidSale` (bourse ouverte, stock nul, horloge suspecte, rejeu et inversion tracée), `AdjustQuantity`, paramètres d'association, rattachement des annonces sans date, indicateurs rare/masqué et `ReassignSessionMode` (inversion/rejeu des entrées de session). La migration `20260903181307_AddSaleReversalLink` rend chaque mouvement d'inversion unique et traçable. Validation : 57 tests Domain, 70 Application, 21 Infrastructure, suite `.slnx`, build et modèle EF sans changement en attente. Aucun endpoint, worker, appel bibliographique ou déploiement de migration n'a été ajouté ; `QT-02` reste ouverte. |
| 2026-09-03 | Windows | **P1-4 — premier flux métier du module livres.** Ajout en TDD de `ScanBook`, `OpenScanSession` et `CloseScanSession`. Le scan normalise ISBN-10/13, suit une redirection canonique, calcule `RG-15` depuis les données internes, écrit mouvement + compteur + éventuelle annonce dans une transaction, rejoue sans doublon via `ClientGestureId`, conserve `OccurredAt`/`ReceivedAt` et marque les horloges suspectes. L'ouverture interdit deux sessions actives par bénévole et la clôture est idempotente. `ClientGestureId` est aussi recopié sur `BookAnnouncements` via la migration `20260903175445_AddClientGestureIdToBookAnnouncements`. Validation : 57 tests Domain, 47 Application, 21 Infrastructure, migration sans changement en attente et build `.slnx` sans erreur. Aucun endpoint, worker, appel bibliographique ou déploiement de migration n'a été ajouté ; `QT-02` reste ouverte. |
| 2026-09-03 | Windows | **P1-3 — domaine et persistance.** Ajout des agrégats `Book`, `BookMovement`, `ScanSession`, `AssociationSettings`, de l'entité `BookAnnouncement`, des identifiants forts, des invariants UTC/quantité/cycle, des cinq configurations EF et de la migration `20260903173750_AddBookExchangeCore`. La migration porte `rowversion`, collation `Latin1_General_100_CI_AI`, contrôles de redirection/quantité et index filtrés d'idempotence/session. Validation : 49 tests Domain, 21 tests Infrastructure et `dotnet test Vole_Papillon_Damour.slnx --no-restore` passent. La migration n'est pas appliquée à la base ; `QT-02` reste ouverte. |
| 2026-09-03 | Windows | **P1-1 — mesure du timer.** Après la campagne `S0-4` concluante sur 300 livres, passage du worker à `minReplicas: 0`, `maxReplicas: 1` via `Infra - deploy` `33780715179` (commit `4acfbb2`). L'observation de deux heures est ouverte jusqu'à 20:50 Europe/Paris ; `QT-02` reste à relever dans les journaux. |
| 2026-09-03 | Windows | **P1-2 — décisions de conception.** Pendant la fenêtre d'observation `P1-1`, ajout de `DT-17` à `DT-21` dans `docs/bourse-aux-livres/technique/01-decisions.md` : instants UTC et calendrier `Europe/Paris`, outbox à états, fusion par redirection ISBN, définition de bourse ouverte et tests Scan par synchronisation isolée avec IndexedDB/transport simulé. Les règles métier, le modèle de données et les flux techniques sont alignés ; `P1-3` a pu commencer localement sans toucher au worker. |
| 2026-09-03 | Windows | **Correctif BackOffice — refresh après connexion.** Le domaine public reproduit une page blanche sur refresh normal avec `uninitialized_public_client_application`, car `AuthSessionService` lit le cache avant l'initialisation MSAL. Ajout de `provideAppInitializer` autour de `MsalService.initialize()`, contrat de bootstrap en échec puis au vert, 9 tests ChromeHeadless et build production passants. Un déploiement BackOffice reste à faire après merge. |
| 2026-09-03 | Windows | **Correctif BackOffice — rôles Entra et 403.** Après le déploiement de l'audience, reproduction TDD d'un token v2 portant `roles=["Administration"]` : `IsInRole("Administration")` échoue avec le mapping JWT par défaut. `MapInboundClaims = false` est activé pour le schéma Entra, le test passe, et une nouvelle branche `fix/backoffice-authorization-403` est préparée pour un déploiement applicatif API. |
| 2026-09-03 | Windows | **Correctif BackOffice — audience Entra v2.** Après `git pull` de `main`, création du worktree `fix/backoffice-event-update-401`. Reproduction TDD du `401` avec un token dont `aud` est l'ID d'application API ; alignement de `AzureAd:Audience` dans `appsettings.Development.json`, `infra/main.bicep` et `Configure-EntraApps.ps1`. Validation : 97 tests backend, compilation Bicep, 9 tests ChromeHeadless et build BackOffice. Aucun déploiement Azure ; le retest des PUT `/asso-events/{id}` et `/product/{id}` reste à faire. |
| 2026-09-03 | Windows | **L0-11 — correctif BackOffice MSAL.** Sur `fix/backoffice-msal-bootstrap`, ajout de l'hôte `<app-redirect>` requis par `MsalRedirectComponent` et correction de l'autorité CIAM tenant-scoped dans les environnements BackOffice. Ajout d'un test de contrat de bootstrap ; 2 tests de bootstrap, 5 tests Angular, le build production et un smoke local jusqu'à l'écran Microsoft passent. Aucun déploiement n'a été effectué. |
| 2026-09-03 | Windows | **S0-2 — couverture de la fiche.** Le résultat garde d'abord l'URL fournie par la notice, essaie une couverture Open Library par ISBN si l'image échoue, puis rend un placeholder accessible si les deux sources sont indisponibles. Le test de non-régression porte ces deux cas ; le Scan passe 24 tests ChromeHeadless et ses builds production/développement. Les détections caméra live et photo sur iPhone ont été confirmées ; le correctif est déployé par `Scan - deploy` `33778535757` avec l'image `vpd-scan:f478a7d`. La campagne `S0-4` sur 300 livres reste à faire. |
| 2026-09-03 | Windows | **S0-2 — rendu asynchrone et lecture photo.** Sur `fix/scan-async-refresh`, ajout de la notification explicite du rendu Angular zoneless après recherche ISBN, détection caméra et analyse photo. Le fallback photo essaie des recadrages, réductions et variantes noir/blanc ; le message d'erreur est rendu immédiatement. `npm test -- --watch=false --browsers=ChromeHeadless` passe avec 22 tests, ainsi que les builds Scan production/développement. La photo fournie d'un écran moiré reste illisible en test navigateur ; le merge, le déploiement et le retest iPhone sur code imprimé restent à faire. |
| 2026-09-03 | Windows | **S0-2 — correction de détection iPhone.** Après le test réel où la caméra s'activait mais ne reconnaissait pas le code ISBN, remplacement de `html5-qrcode` par `@zxing/browser`. Le scanner analyse toute l'image avec `TRY_HARDER` et les formats EAN-13/EAN-8, UPC et QR ; le cadre affiché reste un repère visuel. Ajout de la couverture de tests du moteur et clarification de l'aide utilisateur. `npm ci`, 15 tests ChromeHeadless et le build production passent ; l'image Azure et le test manuel attendent le merge/déploiement. |
| 2026-09-03 | Windows | **S0-2 — publication HTTPS et validation Azure.** Après le merge de la PR #23 (`728939f`), le déploiement de l'infrastructure, du Scan et du Worker est passé par GitHub OIDC. Le Scan public répond `200` sur `/` et `/health`, l'appel ISBN `9783140464079` répond `200`, et le Worker `kind=functionapp` est `Healthy` avec une révision unique, sans ingress public. Le timer `AccountDeletionSweepFunction` s'est exécuté avec succès à `13:20 UTC` (`CompletedCount: 0`). Les secrets ne sont pas exposés ; le test manuel sur iPhone et la campagne `S0-4` restent à faire. |
| 2026-09-03 | Windows | **Correctif local API/worker après le smoke test S0-2.** Le `ClientId` et l'audience Entra dev sont renseignés dans `appsettings.Development.json`, ce qui supprime l'`IDW10106` sur l'endpoint metadata anonyme. Le worker n'enregistre plus l'authentification API ni MediatR/Mapster inutiles ; il démarre avec son seul service de suppression de comptes. L'AppHost transmet désormais les connexions de stockage Aspire et laisse `AzureWebJobsStorage` à l'intégration Functions, au lieu de forcer Azurite sur `127.0.0.1:10000`. Validation : API, Scan et worker healthy, host lock acquis, ISBN `9783140464079` en `200 OK`, 94 tests backend et build Release de la solution sans erreur. |
| 2026-09-03 | Windows | **S0-1/S0-2 — sonde de faisabilité locale.** Fixation préalable des cibles à `≥ 90 %` de lecture au premier essai, `≥ 85 %` de notices trouvées et `≤ 3 s` par livre. Ajout de `src/Scan` : saisie ISBN, scanette clavier, caméra `BarcodeDetector`, normalisation ISBN-10/13 et affichage consultation seule. Ajout de `GET /books/{isbn13}/metadata` avec pipeline BnF SRU puis Open Library, parsing UNIMARC/JSON typé, et intégration AppHost sur `4202` avec API locale `5257` accessible depuis le LAN. La CI compile désormais la sonde. 92 tests backend et 9 tests ChromeHeadless passent ; les builds solution, AppHost, Scan production et développement passent. Aucun déploiement ni test manuel de campagne n'a été effectué. |
| 2026-09-03 | Windows | **L0-11 — étape 8, suppression coordonnée de compte.** Sur `feat/l0-11-account-deletion`, ajout du flux `DELETE /catalog/me` avec outbox durable : Graph est appelé avant la finalisation locale, le `404` est idempotent et le worker Functions rejoue les demandes échouées par lots de 50 avec bail de cinq minutes. Ajout de la migration `20260903002636_AddAccountDeletionOutbox`, de l'application Graph et du secret Key Vault dans les scripts/Bicep, ainsi que de l'intégration Aspire Functions locale. La solution compile et les 94 tests backend passent ; Bicep et PowerShell sont valides. Aucun déploiement Azure, secret ou objet Entra n'a été créé ; les tests manuels de suppression restent à faire. |
| 2026-09-03 | Windows | **L0-11 — caisse MSAL.** Après le merge de la PR #20 dans `main`, création de `feat/l0-11-maui-msal`. Passage de `MauiCashApp` à `net10.0-android` et ajout de `Microsoft.Identity.Client` `4.88.0`, avec `MsalAuthService` en silent-first, handler Bearer Refit et callback Android `msal427c90de-bf59-4b01-af63-dc0799248496://auth`. Le test ciblé passe (1/1) et `dotnet restore` passe ; `dotnet build` reste bloqué localement par `XA5300` (SDK Android absent). Aucun appareil ni déploiement n'a été modifié ; aucun keystore n'existe. |
| 2026-09-03 | Windows | **L0-11 — BackOffice MSAL.** Après le merge de la migration 0 dans `main`, création de la branche `feat/l0-11-backoffice-msal`. Migration du login vers le redirect MSAL Angular (`5.3.1`) avec MSAL Browser (`5.20.0`), remplacement du guard maison par `MsalGuard`, sélection de l'identité active au démarrage et acquisition silencieuse de la portée API pour Axios. Suppression du cookie JWT, des services/façades d'authentification maison et des dépendances `@auth0/angular-jwt`/`ngx-cookie-service`. `npm ci`, les 5 tests ChromeHeadless et les builds production/développement passent ; seules des alertes Angular préexistantes restent. Aucun déploiement n'a été effectué. |
| 2026-09-03 | Windows | **L0-11 — migration 0 préparée.** La décision est prise de perdre les utilisateurs legacy existants et de les recréer dans Entra ; le backup/restauration vérifié par le run `33690143650` couvre ce choix. La migration `20260902223842_MigrateUsersToEntraIdentity` supprime d'abord les lignes `Users`, retire `Password`, `Salt` et `Role`, ajoute les colonnes de projection Entra et l'index `ExternalId`. Elle est volontairement non réversible et n'a pas été appliquée à la base. Les tests backend (71) et le build `.slnx` passent ; les avertissements préexistants sont listés dans la sortie de validation. |
| 2026-09-03 | Windows | **L0-11 — prérequis de l'étape 4 vérifié.** Après le merge de la PR #18, le run GitHub Actions `Database - verify point-in-time restore #33690143650` a restauré un point-in-time Azure SQL dans `vpd-sql-restore-33690143650`, attendu son état `Online`, puis lu 10 tables avec `DbSnapshot`, dont `dbo.Users` (2 lignes). Le firewall et la base temporaire ont été supprimés. La migration 0 n'est pas commencée : le plan ne fixe pas la valeur initiale de `CreatedAt` et `LastSeenAt` pour les utilisateurs existants. |
| 2026-09-03 | Windows | **L0-11 — préparation de l'étape 4.** Ajout du workflow manuel `Database - verify point-in-time restore` dans la PR #18. Il restaure une copie Azure SQL isolée au niveau S1, vérifie la lecture des tables avec `DbSnapshot`, puis nettoie la copie ; aucun workflow n'a pu être lancé avant le merge car GitHub ne répertorie pas encore ce nouveau dispatch sur la branche par défaut. La migration 0 n'est pas commencée : le plan ne fixe pas la valeur initiale de `CreatedAt` et `LastSeenAt` pour les utilisateurs existants. |
| 2026-09-03 | Windows | **L0-11 — étape 3, déploiement 1 API.** Le `ClientId` Entra `ebc68507-2c07-4bab-9448-2d6d489c6112` est désormais la valeur dev par défaut des paramètres Bicep, avec surcharge possible par `ENTRA_API_CLIENT_ID`. Le `what-if` et le déploiement `Infra - deploy` sont passés via GitHub OIDC ; `API - deploy` a construit puis activé `vpd-api:cfd43cb` sans migration de base. `GET /health` répond 200 de façon stable. Les tests backend (71) et le build `.slnx` passent ; les tests manuels Entra restent à faire. |
| 2026-09-02 | Windows | **L0-11 — étapes 1–2, configuration Entra réelle.** Après une simulation `-WhatIf` réussie, création des cinq applications `dev` et des principaux de service, publication de `access_as_user` et attribution des consentements administrateur. AppId et `ApiClientId` sont consignés dans l’état Entra ci-dessus ; `Administration` a été attribué au compte cible et vérifié. Le rapport JSON reste dans `%TEMP%\vpd-entra-dev.json`. Aucun passage API/front/MAUI ni déploiement applicatif n’a été exécuté. |
| 2026-09-02 | Windows | **L0-11 — préparation de l’exécution Entra.** Les scripts déclarent désormais leurs modules Graph requis, dont `Microsoft.Graph.Identity.SignIns` pour les consentements OAuth2 ; le README contient les URI retenues (`https://volepapillondamour.fr`, `http://localhost:4300`, `https://backoffice.volepapillondamour.fr`) et le compte cible. L’exécution reste à faire depuis un PC autorisé : la connexion Azure CLI locale est refusée par Conditional Access, tandis que le déploiement Bicep passe par GitHub OIDC. |
| 2026-09-02 | Windows | **L0-11 — déploiement 1, API.** Ajout de `Microsoft.Identity.Web` `4.14.2`, du routage d’authentification composite `Bearer` vers Entra External ID ou le JWT historique, et des politiques `Tri`, `Caisse` et `Administration`. Les paramètres Bicep injectent l’autorité, le tenant et l’audience de l’API ; le `ClientId` sera renseigné après l’enregistrement Entra. `dotnet restore`, les 71 tests backend, le build `.slnx` et la compilation Bicep passent. Aucun déploiement ni enregistrement Entra n’a été exécuté ; la suppression du JWT et la migration de la base restent pour les passages suivants. |
| 2026-09-02 | Windows | **L0-11 — prérequis Entra.** Le script `Configure-EntraApps.ps1` fusionne désormais les URI de redirection au lieu de les écraser, pose l'URI Android `msal<clientId>://auth` pour `vpd-caisse`, et simule les cinq applications en mode `-WhatIf` même lorsqu'elles sont nouvelles. L'analyse syntaxique passe. L'exécution réelle du `-WhatIf` reste en attente de PowerShell 7 et des modules Microsoft.Graph ; aucune ressource Entra n'a été écrite. La migration API/fronts/MAUI attend encore le nom de l'application Graph de suppression, le nom du secret Key Vault et les versions MSAL non fixés dans le plan. |
| 2026-09-02 | Windows | **L0-10 — Android uniquement.** Choix de l'option A : `ShopAppVpd.csproj` cible désormais `net9.0-android` uniquement ; iOS, Mac Catalyst et Windows ne sont plus des cibles de compilation. Le README et la mémoire indiquent le build direct actuel. `dotnet restore` Android réussit ; `dotnet build` est bloqué localement par l'absence du SDK Android (`XA5300`). Aucun keystore n'a été créé, et les tests manuels d'installation/remplacement sur appareil réel restent à faire. La montée vers `net10.0-android` est conservée pour `L0-11`. |
| 2026-09-02 | Windows | **L0-8/L0-9 — ressources externes et DNS.** Création du locataire Entra External ID `Vole Papillon Damour` (`b23c80b3-9776-4840-8255-fcbf3b3500fd`, `volepapillondamour.onmicrosoft.com`) rattaché à l'abonnement du projet, et création/déploiement de `vpd-acs-email-dev` dans `rg-vpd-dev` avec données en France, domaine `mail.volepapillondamour.fr` et expéditeur `noreply@mail.volepapillondamour.fr`. Publication OVH de la preuve de domaine, du SPF `-all`, des deux CNAME DKIM et du DMARC `v=DMARC1;p=none;`. La propagation DNS et la vérification ACS restent à relever ; les tests manuels de `L0-9` n'ont pas été exécutés. |
| 2026-09-02 | Windows | **L0-7 — déploiement SQL.** Le run GitHub Actions `Infra - deploy #6` a appliqué le passage de la base `vole-papillon-damour-db` à `Standard S1: 20 DTUs` ; le portail Azure confirme le niveau fixe, sans pause automatique. Le test manuel après inactivité reste à faire. Le TXT Search Console était déjà présent dans la zone DNS. L0-8/L0-9 attendent les valeurs ACS non fixées par le plan. |
| 2026-09-02 | - | **L0-7 — base SQL en S1.** Passage du paramètre dev de `GP_S_Gen5_1` serverless à `S1` (`Standard`, 20 DTU, 250 Go, sans pause automatique) et alignement de la documentation du type `DatabaseSkuConfig` du module `SqlServer`. Les deux fichiers Bicep compilent. Le déploiement Azure, le contrôle du portail et le test manuel après inactivité restent à faire ; aucun changement hors dépôt n'a été effectué. |
| 2026-09-02 | - | **L0-6 — points de santé et sondes.** Ajout de `GET /health` avec contrôle de connexion SQL, test de l'enregistrement du contrôle, sondes API readiness/liveness/startup sur `/health:8080` dans les paramètres dev, et validation locale Aspire (`200 OK`, `Healthy`). La solution backend restaure, compile et passe ses 70 tests ; les deux fichiers Bicep compilent. Aucun déploiement Azure ni test manuel de révision cassée n'a été effectué. |
| 2026-09-02 | - | **L0-5 — CI de compilation et tests.** Ajout de `.github/workflows/ci.yml` sur `push` et `pull_request` : SDK .NET `10.0.203`, solution backend `.slnx`, tests Domain/Application/Infrastructure, workload et build MAUI Android, puis `npm ci`/`npm run build` pour BackOffice et Website avec `.nvmrc`. Validation locale backend et fronts réussie ; le workflow GitHub n'a pas été lancé, et la caisse reste localement bloquée par l'absence du SDK Android natif. |
| 2026-09-02 | - | **L0-4 — socle front reproductible.** Déplacement de `link-shared-ui.mjs` dans `src/SharedUi/scripts`, ajout des hooks `prebuild`/`prestart` dans Website et BackOffice, et résolution du lien vers les `node_modules` de l'application appelante. Test Node ciblé : 3/3 ; `npm ci` puis `npm run build` réussissent dans BackOffice seul, et Website compile également. |
| 2026-09-02 | - | **Images Docker — runtime et restore.** Le Dockerfile API copie `Directory.Packages.props` avant le restore centralisé et épingle son SDK sur `10.0.203`, car le contexte Docker ne contient pas le `global.json` racine. Les images Website et BackOffice utilisent désormais Node `24.15.0`, aligné sur `.nvmrc` et leurs champs `engines`. |
| 2026-09-02 | - | **L0-3 — migrations au démarrage.** À la demande, reprise du mécanisme de `infra-pipeline-editor` : `ProjectDbContext` est migré par un hosted service Infrastructure avant que l'API soit prête, avec stratégie d'exécution EF et source de trace `DbMigrations`. Une base SQL temporaire neuve a reçu les 10 migrations existantes avant l'écoute HTTP ; avec la base Aspire, `/actuality/latest` et `/asso-events` répondent HTTP 200. La spécification technique prévoit encore une migration explicite en déploiement ; décision à réarbitrer avant une production multi-réplique. |
| 2026-09-02 | - | **L0-3 — correction du lancement frontend.** `AddJavaScriptApp` conserve la commande npm, avec `--` ajouté avant les arguments Angular. `aspire run` démarre SQL, stockage, API, Website et BackOffice ; les ports 4200 et 4201 répondent HTTP 200. |
| 2026-09-02 | - | **Format des solutions.** Conversion des solutions backend et MAUI de `.sln` vers `.slnx`, puis suppression des anciens fichiers. La restauration et la compilation backend passent avec `.slnx`. La restauration MAUI reste bloquée localement faute du workload `maui-android`. |
| 2026-09-02 | — | **L0-3 — mise à jour.** Alignement du SDK AppHost, des hébergements SQL/stockage/JavaScript et de la CLI Aspire en `13.5.3`, avec `AspireUseCliBundle=true` dans l'AppHost, après vérification de la disponibilité des packages. `dotnet restore` et `dotnet build` passent sur cette version ; le lancement manuel de l'AppHost reste à faire. |
| 2026-09-02 | — | **L0-3.** Aspire, AppHost SDK et hébergements SQL/stockage/JavaScript en `13.4.6`. Remplacement de l'intégration legacy `Aspire.Hosting.NodeJs`/`AddNpmApp` par `Aspire.Hosting.JavaScript`/`AddJavaScriptApp`, avec conservation du script `start` et des arguments Angular. CLI Aspire `13.4.6`. `dotnet restore` et `dotnet build` passent ; le lancement manuel de l'AppHost reste à faire. |
| 2026-09-02 | — | **Arbitrages.** Caisse Android seule, `R-06` ramené en `L0-11`, `Q-07` tranchée (genres depuis les sources, aucun emplacement affiché), `ENF-21` réécrit : aucun repli d'exploitation. Plan débarrassé de ses échéances, tests reformulés pour être faits seul. |
| 2026-09-02 | — | **Revue du plan.** Lot 0 renuméroté (`L0-1` à `L0-13`) : ajout de l'épinglage Node, de la reproductibilité de `SharedUi`, de la préparation de la distribution de la caisse, et découpage de `L0-11` en trois déploiements. DNS du catalogue renvoyé au palier 2. `QT-07`/`QT-08` dotées d'un support de mesure. Lot 2 : stratégie de test des fronts en `P1-2`, `R-13`/`R-14` en `P1-5`, `R-24`/`R-30` en `P1-8`, repli d'exploitation en `P1-10`. Convention de renvoi `F-nn`/`T-nn`. **Rien d'implémenté.** |
| 2026-09-02 | — | Revue de la doc technique (30 constats `R-nn`), décisions `DT-11` à `DT-16`, chapitre observabilité, plan d'exécution et ce fichier. **Rien d'implémenté.** |

---

## Rituel de sortie

Avant de quitter une machine, dans cet ordre :

1. Mettre à jour **En cours**, **État hors dépôt** et **Journal** ci-dessus.
2. Commiter, **y compris du travail incomplet**, sur une branche de travail.
3. Pousser.

**Une branche non poussée est du travail perdu** dès qu'on change de machine.

Un commit de ce fichier seul se nomme `chore(plan): ...` et ne mélange pas de code : un
conflit se résout alors en gardant les deux moitiés, sans réfléchir.
