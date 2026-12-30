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

### DVD et vinyles en fonctionnement courant — 2026-12-30

Le [plan définitif](docs/bourse-aux-livres/plan/10-dvd-vinyles-version-definitive.md) a été fusionné
dans la [PR #463](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/463). La recherche propose
**Livres · DVD · Vinyles**, avec Livres par défaut.
Les préparations sont mises en rayon depuis l’administration et les anciens gestes restent rejouables.
Le Worker ne reçoit aucune nouvelle tâche d’enrichissement des médias.

La recette locale Aspire et Keycloak couvre les droits, le tri, le report, la mise en rayon, la vente,
la publication et la reprise historique avec `tools/Test-LocalMediaStandard.ps1`. Les vérifications
sur caméra, imprimante, deux appareils et dons réels restent à effectuer sur le terrain.
Voir la [procédure](docs/bourse-aux-livres/technique/13-medias-version-definitive.md).

Le commit `bb78917` est déployé sur Azure dans `rg-vpd-dev`. Les workflows
[API et Worker](https://github.com/FlorianDrevet/Vole-Papillon-Damour/actions/runs/52781701710),
[Catalog](https://github.com/FlorianDrevet/Vole-Papillon-Damour/actions/runs/52782896744) et
[Scan](https://github.com/FlorianDrevet/Vole-Papillon-Damour/actions/runs/52782904894) ont réussi.
La migration SQL a été appliquée. Les quatre révisions sont prêtes et en cours d’exécution.
L’API, la recherche publique et Scan répondent en HTTP 200. La récupération des recommandations
du Worker reste activée. Aucun enrichissement média en arrière-plan n’a été ajouté.

### Pilote DVD et disques — 2026-12-29

Les cinq lots du [plan](docs/bourse-aux-livres/plan/09-dvd-vinyles.md) sont regroupés dans la [PR #460](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/460). Les fiches, le stock, la Scanette hors ligne, l’administration, les notices à la demande et le catalogue public sont raccordés. Aucun enrichissement Worker n’est planifié. Les activations du pilote sont fermées par défaut.

La recette Aspire locale avec les comptes Keycloak a vérifié les droits, la création et le tri, le rejeu, la caisse concurrente sur le dernier exemplaire, les écarts, leur rapprochement et leur annulation, la publication et les notices. La commande reproductible est `rtk proxy pwsh -NoProfile -File tools/Test-LocalMediaPilot.ps1` avec un AppHost local isolé. Elle crée une bourse de recette et conserve ses journaux. Elle ferme ses activations et masque ses fiches à la fin.

Les tests .NET hors catégorie SqlServerIntegration et les tests Scan passent. Catalog conserve trois échecs de tests de compte reproduits sur `main`. Les builds Scan et Catalog passent. La consultation responsive est vérifiée à 390 et 1440 px. La recette physique sur deux appareils, l’imprimante et le p95 sur des dons réels restent à faire.

Le 30 décembre, la PR #460 a été fusionnée et le socle a été déployé en DEV avec les [migrations, l’API et le Worker](https://github.com/FlorianDrevet/Vole-Papillon-Damour/actions/runs/52723886144), puis [Catalog](https://github.com/FlorianDrevet/Vole-Papillon-Damour/actions/runs/52724804516) et [Scan](https://github.com/FlorianDrevet/Vole-Papillon-Damour/actions/runs/52724814026).

La prochaine étape est le [plan de la version définitive pour Luna](docs/bourse-aux-livres/plan/10-dvd-vinyles-version-definitive.md). Il retire le mode pilote, couvre la préparation « Prochaine bourse » et ouvre la recherche sur **Livres**, avec **DVD** et **Vinyles** comme seuls autres choix.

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
| **Fusion et déploiement — 2026-12-14** | La PR #440 est rebasée sur `main`; les conflits scan ont été résolus en gardant la correction de la [PR #442](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/442), déjà fusionnée. Application 887/887, Blob 1/1, Catalog 81/81 et build Catalog passent; Graphify est à jour. Le CPU/mémoire ne sera pas augmenté. Après CI : fusionner #440, lancer Books runtime avec `run_migrations: false`, puis Catalog. État de déploiement à consigner après les workflows. |
| **Triage Azure DEV — 2026-12-11** | Le workbook a identifié l’erreur de fermeture de session (code interne traité comme ISBN), déjà corrigée par la [PR #442](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/442) fusionnée le 12 décembre, 191 dépendances Blob 409 sur `book-covers`, un Worker recommandations à 312 s / sortie 137 et des pages SSR livre/œuvre bloquées 125 s sur l’API. La [PR #440](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/440) porte le retrait du contrôle Blob redondant et la borne SSR 6 s; aucune modification Azure ni aucun déploiement n’avait été fait à ce relevé. Token Instagram, permission Graph et réponse Google Books restent des actions de configuration; hausse de ressources non autorisée. |
| **Performances Catalogue — 2026-11-23** | Les correctifs ont été fusionnés dans [PR #427](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/427). L’état de déploiement après fusion n’est pas confirmé par cette entrée; voir le nouveau relevé Azure DEV du 2026-12-11. |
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
`RetireSelectionPersonalStatuses` contient la jointure `Books.Isbn13`. Aucun test xUnit
ni accès SQL Azure n'a été exécuté ; le run de déploiement reste à relancer après fusion.

Validation locale du 2026-09-24, après correction du SDK Functions et des tests SQLite :

- `dotnet build src/Backend/Vole_Papillon_Damour.slnx` : 14 projets, 0 erreur, 79 avertissements.
  Le Worker peut maintenant résoudre `Azure.Functions.Sdk` via `global.json`. Les avertissements
  incluent le fallback de restauration des extensions Functions et les alertes NU1903. Le Worker
  seul passe aussi avec `dotnet build ...Worker.csproj --no-restore` (5 projets, 0 erreur).
- Domain : 164/164 ; Application : 392/392 ; Infrastructure : 162/162 ; API : 59/59.
- Les deux tests de tri décimal SQLite fixent la culture de leur exécution à invariant, car la
  collation SQLite d'EF parse ses valeurs avec la culture courante ; les autres tests gardent
  la culture du processus.
- Catalog : tests ciblés administration 58/58, suite complète 417/417 ; build réussi.
  Le build garde les avertissements de budget (bundle initial 1,27 Mo, feuille admin
  59,99 Ko) et les dépendances CommonJS déjà signalées.
- `graphify update .` a reconstruit le graphe (9 679 nœuds, 14 203 liens).

La validation SIG-16 est verte ; le test RGPD passe 1/1 après son
échec attendu avant implémentation. La migration `20260924135152_AddBookNotFoundReports` n'a pas
été appliquée à un environnement. Les dix points de recette et le contrôle authentifié restent
manuels.

Le correctif de suivi des livres rares de la PR #228 reste décrit ci-dessous ; aucune
opération Azure de cette fonctionnalité n'a été effectuée ici.

### Recommandations de livres — 2026-09-25

Les recommandations sont implémentées sur `feat/book-recommendations` et restent
désactivées par défaut. « Dans le même esprit » est public ; « Pour vous » utilise les
achats associés du membre, peut être désactivé depuis ses préférences et exclut toutes
les œuvres déjà achetées. La page « Vos données et le RGPD » décrit le traitement avec
l'intérêt légitime comme base proposée ; l'association doit valider cette base avant
l'ouverture publique.

Avant ouverture publique, relire une cinquantaine de fiches réelles et calibrer
`SimilarMinScore`. Le déploiement Azure `text-embedding-3-small` avait été créé
manuellement le 24 septembre avec le même nom ; le Bicep reprend son nom,
`GlobalStandard` et la capacité 50. Aucun déploiement Azure n'a été exécuté pour cette
livraison.


### Recommandations de livres — 2026-10-22

Une nouvelle livraison remplace le calcul nocturne par une queue Azure traitée à la
clôture des sessions de scan. Elle ajoute un statut persistant par livre, la réutilisation
des embeddings, un rattrapage global et les relances depuis le Back Office. Le
`Recommendations TimerTrigger` est supprimé ; la queue `book-recommendations` est
provisionnée dans le compte Storage.

Le déclencheur HTTP manuel d’Enrich reste dans la PR indépendante #317. Cette livraison
réémet une demande de recommandations lorsqu’Enrich termine les métadonnées d’un livre
qui attendait encore sa notice.

La PR reste à valider et aucune ressource Azure n'a été déployée dans cette livraison.
Après fusion, suivre [`docs/recommandations-livres/10-runbook-activation-et-lancement.md`](docs/recommandations-livres/10-runbook-activation-et-lancement.md)
pour activer le service puis lancer le premier rattrapage depuis le Back Office. La
fonctionnalité reste désactivée par défaut.

### Correctif livres rares Catalog — 2026-09-24

Les photos sélectionnées dans le formulaire de création sont désormais prévisualisées
immédiatement et mises en attente jusqu'à l'enregistrement de la fiche. Leur envoi commence
ensuite. Les fiches rares, les contrats API et les écrans Catalog/Scan partagent un modèle
centré sur les informations bibliographiques, l'état, le prix et les photos. La galerie
affiche le nombre de photos et le prix est présenté sans note de totalisation.

Validation locale : 381 tests Catalog, 283 Scan, 151 Domain, 339 Application (deux tests de
tri par prix exclus car la collation SQLite locale ne parse pas `10.0` sous la culture
courante), 156 Infrastructure et 46 API ; builds Catalog et Scan, migration EF sans
changement de modèle en attente, et `graphify update .`. Le build de solution backend reste
bloqué par la résolution préexistante de `Azure.Functions.Sdk` dans le Worker. La page publique ne déborde pas à
320, 375 ou 1440 px. L'éditeur reste à vérifier dans un navigateur connecté à Microsoft Entra.
Le build solution backend est bloqué par la résolution préexistante de `Azure.Functions.Sdk`
dans le projet Worker. Aucun déploiement ou application de migration n'a eu lieu. La migration
supprimera les valeurs des six colonnes au prochain déploiement avec migrations activées.

### Incident infra — 2026-09-23

Le déploiement manuel [Infra - deploy #35846830759](https://github.com/FlorianDrevet/Vole-Papillon-Damour/actions/runs/35846830759), en mode `deploy` sur `main` (`32462e6`), a échoué pendant la validation ARM. Scan et BackOffice ont rejeté `template.scale.cooldownPeriod` parce que le module Container App utilisait encore l'API `2024-03-01`, qui ne déclare pas cette propriété. Les trois modules Failure Anomalies ont aussi reçu `PT6H` (360 minutes) depuis la fréquence des alertes planifiées, cadence refusée par `FailureAnomaliesDetector`.

La PR #220 est fusionnée dans `main` (`df6298d`) : elle passe Container Apps à l'API `2025-07-01` et sépare la fréquence des Failure Anomalies de celle des alertes planifiées. Le nouveau déploiement réel [Infra - deploy #35858128356](https://github.com/FlorianDrevet/Vole-Papillon-Damour/actions/runs/35858128356) a franchi la validation Container Apps, puis échoué sur les trois détecteurs avec `BAD_REQUEST: Frequency 5 is not supported for smart detector FailureAnomaliesDetector` (`PT5M`). L'exemple Bicep Microsoft pour ce détecteur utilise `PT1M` ; le module fixe maintenant cette cadence. La compilation locale ne valide pas encore la création réelle de la règle sur Azure.

Les deux runs étaient des opérations `deploy`, pas des `what-if` ; l'état Azure après les échecs des déploiements `vpd-infra-65` et `vpd-infra-66` n'a pas été vérifié et peut inclure des mises à jour partielles. Avant le prochain `deploy`, relever leurs opérations/états et lancer un nouveau `what-if`. Le run `35662330783` du 21 septembre était un `what-if` seulement, donc il ne valide pas l'application réelle de ces changements.

### État actualisé — 2026-09-22 — parité des maquettes Scanette livres rares

Le parcours Scanette des livres rares est maintenant aligné sur les trois maquettes Claude
fournies : accueil avec accès `Livres rares`, liste compacte filtrable, création en trois
étapes (identification, description/prix, photos), et caisse avec ajout/recherche d'un rare
et ligne violette dédiée. Les surfaces sont responsives jusqu'à 390×844, conservent les
actions hors ligne existantes et gardent le prix comme information de lecture, sans total ni
panier.

Validation locale : 254 tests Scan ChromeHeadless, build de production Scan, `git diff --check`
et vérification Playwright à 390×844 et 1280×900 avec une session autorisée simulée. Aucun
compte Entra, appel API réel, contrôle sur appareil physique ou déploiement n'a été effectué ;
la PR de cette branche reste à ouvrir puis à faire valider avant fusion.

### État actualisé — 2026-09-22 — réduction des coûts de supervision DEV

Le template Bicep prépare la réduction de la facture Azure Monitor du DEV : les quatre
tests de disponibilité restent déclarés mais sont désactivés par `availabilityTestsEnabled = false`,
les alertes planifiées et les *Failure Anomalies* passent à quatre évaluations par jour,
et l'ingestion Application Insights est échantillonnée à 25 % pour Website, BackOffice et
Catalog. L'API, le worker et la Scanette restent à 100 % pour conserver les signaux
opérationnels. Aucun déploiement Azure n'a encore été effectué depuis ce worktree ; il faudra
appliquer la PR puis vérifier dans Cost Management et dans les règles Azure que les tests
sont inactifs et que la consommation baisse.

### État actualisé — 2026-09-22 — palier SQL et scale-to-zero ACA

Depuis le worktree `fix/azure-cost-scaling`, le paramètre DEV aligne désormais Bicep sur
le passage demandé de la base Azure SQL `S1` (20 DTU) à `S0` (10 DTU), toujours en
Standard, 250 Go et sans pause automatique. Le portail Azure a déjà été modifié par
l'utilisateur ; aucun déploiement depuis ce worktree n'a encore été effectué.

Le BackOffice et la Scanette sont configurés à `minReplicas: 0`, avec ingress HTTP,
`maxReplicas: 2` et un cooldown de `10 800` secondes (trois heures) avant le passage de
la dernière réplique à zéro. Un premier appel HTTP réveille l'application et chaque
activité rapprochée réinitialise cette fenêtre ; le premier appel après une longue
inactivité peut donc subir un démarrage à froid. Après déploiement, vérifier le réveil,
le retour à zéro et le comportement d'une session de plusieurs heures sur les deux
domaines.
### État actualisé — 2026-09-22 — proposition fonctionnelle du compte membre

Le worktree Vole-Papillon-Damour-account-features-doc, sur la branche
docs/account-features-functional-spec, ajoute
docs/bourse-aux-livres/10-evolution-compte-selection-achats.md. La proposition sépare
la liste de recherche existante de Ma sélection, décrit une carte QR facultative pour
associer un passage de caisse, l'historique Mes achats, le hors-ligne, le RGPD et les
règles RG-52 à RG-66. Aucun code runtime, compte, jeton ou déploiement n'a été créé ;
la PR doit être relue et validée avant toute implémentation.

### Compte membre CS-1 à CS-26 — 2026-09-24

Tous les changements de code CS-1 à CS-26 sont dans la PR [#224](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/224), branche `feat/account-selection-pr1`. À la création, la référence distante `origin/design/account-features-mockups` manquait ; avec ton accord, elle a été publiée puis la branche de tâche a été synchronisée avec `origin/main`. La PR documentaire #217 n'est pas fusionnée et ses commits de spécification restent une dépendance visible dans cette PR. Le découpage en cinq PR du plan a été regroupé en une seule PR à ta demande, en gardant un commit par tâche. Les migrations `20260923191942_AddMemberSelection`, `20260923215711_AddMemberCards` et `20260923223323_AddCheckoutPassages` restent non appliquées.

Validation locale : Catalog, 373 tests ChromeHeadless et build de production ; Scan, 280 tests ChromeHeadless et build de production ; Domain/Application/Infrastructure/API, 153/341/155/45 tests réussis. `dotnet test src/Backend/Vole_Papillon_Damour.slnx` termine en échec quand le Worker ne résout pas `Azure.Functions.Sdk` (version absente du projet et de `global.json`). Le rendu public non authentifié de `/compte` à 390×844 mesure 390 px de viewport et 375 px de largeur de document, sans débordement horizontal. Les écrans authentifiés Ma carte et Mes achats n'ont pas été testés avec un compte réel.

Vérifications manuelles restantes : tous les parcours A–H de F-10 §14 sur une vraie instance, test de rejeu hors ligne et d'idempotence sur deux appareils, lecture du QR à 20 et 40 cm, vente anonyme avec une ancienne Scanette, association/correction/suppression avec carte invalidée. Les écrans m-14a à m-21e ont été lus dans le HTML source ; le plan présent sur ces branches ne contient pas la section de correspondance annoncée et l'ouverture du HTML local dans Chrome était bloquée par sa politique. Le rendu Chrome à 390 px couvre l'état vide anonyme de Ma sélection, sans comparaison visuelle avec le fichier maquette. Aucun déploiement ni application de migration n'a été effectué.

Le secret GitHub `MEMBER_CARD_SIGNING_KEY` n'est pas créé ; le propriétaire du dépôt doit l'ajouter avant le déploiement de cette livraison. Le dépôt contient uniquement la clé de développement factice explicitement marquée, sans secret de production. À la prochaine bourse, relever les mesures de F-10 §18 : part de passages associés, associations en attente, nombres `Unresolved`/`Dissociated`, sélections passées à `Purchased`, taux de première lecture QR et durée ajoutée. La purge automatique après inactivité et la durée maximale de conservation des mouvements anonymisés restent à décider.

### État actualisé — 2026-09-24 — chargement des livres rares Scanette

La liste des fiches rares termine maintenant le chargement si l'API ne répond pas : la
requête admin expire après 30 secondes et l'écran affiche l'erreur existante avec son action
« Réessayer ». Une liste vide indique « Aucune fiche rare pour le moment » ; l'absence de
résultats après recherche ou filtrage garde un message distinct. Aucun réglage Azure, compte,
appel API réel ou déploiement n'a été effectué.

La correction est proposée dans la [PR #226](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/226),
branche `fix/scan-rare-books-empty-state`.

Validation locale : 282 tests Scan ChromeHeadless, build de production et `graphify update .`
passés. Le contrôle Playwright local de `/livres-rares` a été redirigé vers `/accueil` par la
protection Entra ; le rendu authentifié sur appareil réel reste à vérifier.

### État actualisé — 2026-09-21 — correctif de chargement Scanette

La liste Scanette des livres rares protège désormais les appels `/rare-books/*` avec le
jeton d’accès API MSAL. Un échec de rafraîchissement en ligne n’est plus avalé : l’écran
affiche un message explicite et « Réessayer ». Le loader partagé est utilisé, le fond violet
remplit la hauteur de la fenêtre avec un défilement interne, et « Ajouter un livre rare » est
placé dans l’en-tête au niveau du titre.

Validation locale : 247 tests Scan ChromeHeadless, 6 tests bootstrap Scan, build de production
Scan, `graphify update .` et `git diff --check` passent. Aucun compte Entra, appel API réel,
contrôle responsive authentifié ou déploiement n’a été effectué depuis cette branche ; la
vérification de production et le rafraîchissement du service worker restent à faire.

### État actualisé — 2026-09-16 — Livres rares, lot 0

Le lot 0 est implémenté dans le worktree `Vole-Papillon-Damour-livres-rares-lot0`. La
suppression de blob ne déduit plus le conteneur depuis l’URL : le contrat reçoit un
`BlobContainer` explicite, conserve le garde-fou qui refuse une URL d’un autre conteneur et
retourne le nom du blob supprimé. Les deux appelants existants d’actualités ont été adaptés.
Le conteneur `livres-rares` est déclaré dans les paramètres API, Aspire et Bicep ; aucune
photo rare ni donnée métier n’a encore été créée.

Validation locale : test d’infrastructure rouge puis vert couvrant la suppression dans un
conteneur non-actualités, 468 tests backend via la solution, build de solution et compilation
Bicep. `graphify update .` a ré-extrait l’AST, mais son étape de visualisation reste bloquée par
la limite de 5 100 nœuds. Aucun déploiement Azure ni contrôle de production n’a été effectué. La
[PR #203](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/203) est ouverte vers
`main` et n’est pas fusionnée.

### État actualisé — 2026-09-16 — Livres rares, lot 1

Le domaine `RareBook` est ajouté sous `Domain/RareBookAggregate`. L’agrégat porte ses
les métadonnées bibliographiques, son ISBN facultatif, son prix ferme en `decimal`, son état
brouillon/publié, la traçabilité de sortie et une collection de photos protégée. Le slug est
calculé une seule fois, normalisé sans accents et limité à 120 caractères. La publication
autorise l’absence de photo comme avertissement non bloquant, tandis que la vente exige une fiche
publiée et reste idempotente. Aucune logique de panier, de total ou de recette n’est introduite.

Validation locale : test rouge puis vert, 18 tests ciblés et 110 tests `Domain.tests` passés.
La suite backend complète et le build de solution passent ; `graphify update .` a ré-extrait
l’AST, mais sa visualisation HTML reste bloquée par la limite de 5 100 nœuds. Aucun changement
de persistance, migration, API, front, Azure ou donnée métier n’a été effectué dans ce lot.

### État actualisé — 2026-09-16 — Livres rares, lot 2

La persistance EF expose désormais `RareBooks` et `RareBookPhotos` dans `IProjectDbContext` et
`ProjectDbContext`. Les deux configurations convertissent les value objects, imposent le prix en
`decimal(10,2)`, la concurrence par `RowVersion`, le slug et l’ISBN uniques filtré, l’index de
liste `(Status, IsSold, Price)` et l’ordre unique des photos ; la suppression d’une fiche cascade
sur ses lignes photo, sans supprimer elle-même les blobs. La migration
`20260916143408_AddRareBooks` crée les deux tables et conserve volontairement `Books.IsRare` :
son retrait et l’export des ISBN marqués restent le lot 6.

Validation locale : tests de modèle rouges puis verts, migration sans changement de modèle en
attente, scripts SQL d’application et d’annulation générés, et 488 tests backend passés. Une
application réelle sur une base locale reste à faire : cette machine n’a ni LocalDB ni moteur SQL
Server Docker disponible. Aucun déploiement Azure ni contrôle de production n’a été effectué.

### État actualisé — 2026-09-16 — Livres rares, lot 3

Le lot 3 expose le cycle de vie applicatif des fiches rares : création, modification avec
concurrence optimiste, publication et dépublication, vente idempotente, restauration dans
les 30 secondes, suppression, recherche publique/admin/caisse et mutations des photos.
Les contrats et les routes prévues sont ajoutés dans l’API ; les routes publiques sont
anonymes, l’administration utilise provisoirement la politique `Administration` et la
recherche caisse `ScanVolunteer`, en attendant le lot 4 et le rôle dédié. Les photos
acceptent JPEG/WebP/PNG jusqu’à 8 MiB et la suppression appelle le conteneur dédié avant
la suppression en base. Le prix ferme est stocké et affiché pour être lu, sans panier,
total, montant de vente ni recette calculée.

Validation locale : TDD rouge puis vert, 116 tests `Domain.tests`, 253 tests
`Application.tests`, 121 tests `Infrastructure.tests` et 30 tests `Api.tests` ; build de
solution et `dotnet ef migrations has-pending-model-changes` passent. Les avertissements
de vulnérabilités NuGet existants restent présents. `graphify update .` ré-extrait l’AST,
mais son rendu HTML reste bloqué par la limite de 5 100 nœuds. Aucun déploiement Azure,
test manuel authentifié ou application réelle sur SQL Server n’a été effectué.

### État actualisé — 2026-09-16 — Livres rares, lot 4

Le rôle Entra `LivresRares` est déclaré avec le GUID fixe
`84bf89c1-ecae-4951-90d2-03dc6012a1dd`, dans `Configure-EntraApps.ps1` et
`Set-VpdUserRole.ps1`. `AccountRoles` le normalise et le valide ; la politique API
`RareBooks` accepte `LivresRares`, `Administration` et le rôle legacy `Admin`, tandis que
`ScanVolunteer` reste strictement limité à `Tri` et `Caisse`. Les routes d'administration
des fiches rares utilisent désormais `RareBooks` ; les routes publiques restent anonymes
et la recherche de caisse reste protégée par `ScanVolunteer`.

Catalog reconnaît le rôle, propose son attribution dans l'espace comptes, ajoute la
pastille violette et le lien mobile « Livres rares », et enregistre la section
`/administration/rare-books` ; l'éditeur de comptes historique BackOffice accepte aussi
la valeur dans son contrat. La Scanette reconnaît un compte ne portant que ce rôle,
publie son état comme autorisé et réserve les droits tri/caisse : la tuile et les routes
de gestion elles-mêmes restent le lot 7, conformément au séquencement de `08` ; le
portail restreint et sa fiche autonome restent le lot 5. Q4 conserve le défaut appliqué
au lot 1 ; Q2 (contact public par `mailto:`) ne concerne pas ce lot et reste à traiter au
lot 8.

Validation locale : tests rouges puis verts sur `AccountRoles` (3), l'autorisation des
routes rares (4), le script Entra (2), les suites Catalog (276), Scan (214) et BackOffice
(22), ainsi que le bootstrap Scan (6) ; les builds des trois frontends, le build/test
backend (523) et les 23 tests Pester Entra passent. Les avertissements de budget et de
vulnérabilités existants restent présents. Aucun compte Entra, jeton réel, appel API,
déploiement Azure ou contrôle responsive authentifié n'a été effectué. La [PR #203](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/203)
reste ouverte vers `main` et n'est pas fusionnée.

### État actualisé — 2026-09-16 — Livres rares, lot 5

Le portail Catalog autonome `Livres rares` est livré : liste filtrable et paginée,
compteurs de brouillons et de fiches publiées sans photo, création depuis une fiche
catalogue ordinaire avec préremplissage bibliographique, formulaire de fiche rare,
publication/dépublication, suppression avec confirmation et galerie de photos. Les
photos acceptent JPEG/WebP/PNG jusqu'à 8 Mo côté interface, la première reste la
vignette, et les actions de légende, ordre et suppression passent par les endpoints
typés protégés par `RareBooks`. Le prix est affiché comme prix ferme à lire en caisse ;
aucun panier, total ou recette n'est introduit. La fiche catalogue ordinaire ne porte
plus l'interrupteur de marquage : elle propose de créer ou consulter sa fiche rare.

Le shell d'administration réserve ce workspace au rôle `LivresRares` seul : les autres
sections ne sont pas affichées et les routes directes sont redirigées. La documentation
métier §4 est amendée ; Q4 reste appliqué, Q2 (`mailto:`) reste réservé au lot 8, et la
tuile/les routes Scan restent le lot 7. Les anciens marquages `Books.IsRare` sont
supprimés au lot 6 après export dans la note de la PR, sans conversion.

Validation locale : TDD rouge puis vert, 297 tests Catalog ChromeHeadless et build SSR/
navigateur passés ; les avertissements de budget Angular existants restent présents.
`graphify update .` a ré-extrait l'AST, mais sa visualisation HTML reste bloquée par la
limite actuelle du graphe. Le contrôle responsive authentifié à 1280 et 390×844, l'appel API
réel et le déploiement restent à faire. La [PR #203](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/203)
reste ouverte vers `main` et n'est pas fusionnée.

### État actualisé — 2026-09-17 — Livres rares, lot 6

Le marquage historique `Book.IsRare` est supprimé du domaine, de la persistance et des
deux portails d'administration. Les filtres, projections publiques/admin, verdict de tri,
statistiques bénévoles et signal caisse reposent désormais sur une fiche `RareBook` liée,
publiée et disponible ; la fiche rare reste l'unique source de son prix ferme. Le delta de
la Scanette transporte les fiches rares publiées, leur prix, leur description courte et leur
vignette, ainsi que les tombstones des changements incrémentaux.

La migration `20260916220924_RemoveLegacyRareBookFlag` supprime `Books.IsRare` sans
conversion ; son `Down` recrée la colonne à `false`. L'export des ISBN a été demandé et
documenté dans la PR avant le code et la migration, mais aucune base runtime autorisée
n'était accessible sur cette machine : la migration doit rester bloquée au déploiement
tant que l'opération DBA n'a pas ajouté la liste réelle à la note. `RG-51` reste inchangée.

Validation locale : tests rouges puis verts, 257 tests Application, 121 tests Infrastructure,
297 tests Catalog et 22 tests BackOffice ; builds API/Infrastructure et frontends concernés
passés. `graphify update .` ré-extrait l'AST, mais la visualisation HTML reste bloquée par la
limite actuelle du graphe. Aucun déploiement ni contrôle responsive authentifié n'a été effectué.
La [PR #203](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/203) reste ouverte
vers `main` et n'est pas fusionnée.

### État actualisé — 2026-09-17 — Livres rares, lot 7

La Scanette reconnaît le rôle `LivresRares`, affiche une tuile dédiée et protège les
routes `/livres-rares`, `/livres-rares/nouveau` et `/livres-rares/:id`. Le parcours couvre
la recherche ISBN, la saisie sans ISBN, la proposition de notice BnF/Open Library, la
création d'une fiche en brouillon, puis les trois écrans d'identification, description/prix
et photos. Les fiches et la file photo sont persistées dans IndexedDB ; les photos restent
des `Blob` JPEG compressés, jamais du base64. Le quota est contrôlé avant chaque ajout et
la reprise en ligne crée la fiche une seule fois grâce à `ClientGestureId`, puis envoie les
photos séquentiellement avec reprise bornée ; le navigateur réencode en JPEG quand il le
permet, sinon le PNG/WebP source est conservé comme Blob. Le prix ferme est affiché pour lecture et
aucun total n'est calculé.

Validation locale : tests rouges puis verts sur le service hors ligne, la synchronisation,
le formulaire et le routage Scanette ; la compatibilité du delta conserve les fiches rares
publiées et disponibles, et les suppressions rares sont transmises par tombstones. Aucun
compte Entra, appareil réel, quota navigateur réel ou appel API authentifié n'a été contrôlé
manuellement. Q4 reste configuré par défaut ;
la gestion Scanette ne modifie pas les livres ordinaires.

### État actualisé — 2026-09-17 — Livres rares, lot 8

Le Catalog public expose `/livres-rares` et `/livres-rares/:slug` avec une liste triable
par prix ou arrivée, une carte dédiée et une fiche galerie. Les livres
rares ne sont pas mélangés aux cartes ordinaires ; la fiche affiche le prix ferme comme
information à lire, sans panier, paiement ni total. L'accueil, l'en-tête, le pied de page,
les routes SSR et le sitemap dynamique renvoient vers la section dédiée. Q2 est appliqué
avec le contact par défaut `mailto:volepapillondamour@sfr.fr`.

Validation locale : tests rouges puis verts des contrats API, routes, recherche rare, lien
ISBN vers la fiche rare, liste, fiche et accueil Catalog ; les builds SSR/navigateur et le
test de sitemap backend passent. Aucun contrôle responsive authentifié, appel API public
déployé ou vérification Search Console n'a encore été effectué. La migration de retrait de
`Books.IsRare` reste bloquée au déploiement jusqu'à l'export DBA réel documenté dans la note
de la PR.

### État actualisé — 2026-09-17 — Livres rares, lot 9

La liste de suivi accepte désormais une cible `RareBook` distincte de l'œuvre et de
l'édition. Le compte membre et la vue d'administration affichent cette cible, son prix
ferme de lecture et son historique sans la transformer en article de panier. Une sortie
d'un rare publié crée une alerte dédiée dans l'outbox pour chaque suiveur ; le worker
réutilise le pipeline d'e-mails existant, enregistre l'historique une seule fois et
respecte le délai de refroidissement. Une restauration annule les alertes encore en
attente.

Validation locale : tests rouges puis verts sur le domaine, les handlers, les projections
de compte/admin, l'outbox, le contenu d'e-mail, les routes et l'autorisation. Aucun
envoi réel ni déploiement n'a été effectué. La migration `Books.IsRare` reste bloquée au
déploiement jusqu'à l'export DBA réel documenté dans la note de la PR.

### État actualisé — 2026-09-17 — Livres rares, lot 10

Le mode Caisse de la Scanette ajoute le bouton violet « Ajouter un livre rare », la
recherche locale par titre/auteur/ISBN, la ligne rare avec vignette et prix ferme à lire,
et la détection d'un rare par scan ISBN. La validation conserve les gestes rares dans
un magasin IndexedDB séparé, sans prix ni quantité, marque localement l'exemplaire vendu,
puis rejoue `MarkRareBookSold` de façon sûre et séquentielle. La correction dans les
30 secondes restaure localement ou appelle la route dédiée ; le serveur révoque alors
l'alerte non envoyée. Le total et le panier n'existent toujours pas, et `RG-51` reste
inchangée.

Validation locale : 238 tests Scan ChromeHeadless, 6 tests de bootstrap Scan, 5 tests de
bootstrap BackOffice, les builds Scan/Catalog/BackOffice et les scénarios Caisse rare passent.
Les ventes rares n'envoient ni prix ni quantité ; une annulation locale conserve un marqueur
pour rejouer la restauration si le serveur a déjà traité la vente. Le contrôle sur appareil
réel, la migration runtime et le déploiement restent à faire. L'export DBA réel des anciens
ISBN rares reste le prérequis bloquant avant application de la migration.

---

### État actualisé — 2026-09-16 — diagnostic de délivrabilité ACS et iCloud

L'envoi observé a été accepté par ACS (`202`, puis opération `Succeeded`) ; aucune preuve
de livraison ou de rejet iCloud n'était disponible dans le workspace. La tentative forcée
suivante pour le même livre a été annulée par la règle anti-répétition de 30 jours avant un
nouvel appel ACS : ce n'est pas un échec iCloud.

La [PR #205](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/205) déclare dans
`CommunicationService` les catégories `EmailSendMailOperational` et
`EmailStatusUpdateOperational` vers `vpd-law-dev`, et ajoute les requêtes Kusto associées.
Le DNS observé pour le domaine expéditeur fournit SPF, DKIM/DKIM2 et un DMARC publié en
`p=none`. iCloud ne propose pas de liste blanche destinataire à configurer dans Azure ou
ACS ; après déploiement, il faut vérifier les indésirables/règles iCloud et lire le statut
terminal ACS d'un nouvel envoi éligible.

Aucun déploiement Azure n'a été effectué depuis cette branche. Après fusion : `Infra - deploy`
en `what-if`, puis `deploy`, vérification de `emailOperationalLogs`, et test avec un nouveau
livre suivi ou un destinataire explicitement autorisé. La [PR #205](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/205)
reste ouverte et n'est pas fusionnée.

### État actualisé — 2026-09-18 — habillage du mail d'alerte

La branche `feat/email-bimi-branding` ajoute le logo public de l'association dans
l'en-tête HTML des alertes envoyées par le Worker, via le paramètre configurable
`BookAlerts:Email:LogoUrl` et l'injection Bicep correspondante. La partie BIMI est
documentée dans [`docs/email-branding.md`](docs/email-branding.md), mais reste à
activer hors dépôt : le SVG Tiny P/S officiel, le certificat VMC/CMC éventuel et la
publication TXT `default._bimi.mail` nécessitent une action dans la zone DNS OVH.
Une lecture DNS publique du 2026-09-18 confirme SPF et DKIM/DKIM2, ainsi que DMARC
en `p=quarantine`, mais aucun enregistrement BIMI. La zone n'a pas été modifiée :
un SVG vectorisé `src/Website/public/icons/vpd_bimi.svg` est maintenant présent dans
la branche, mais doit encore être déployé et validé par un fournisseur BIMI ; aucun
certificat VMC/CMC n'est disponible. Le passage éventuel de DMARC à `p=reject` reste
une décision séparée.

### État actualisé — 2026-09-16 — feuille de confirmation et actions caisse Scan

Depuis `origin/main` fraîchement récupéré dans le worktree
`Vole-Papillon-Damour-scan-confirm-cash-ui`, la feuille tactile de confirmation de fin de session
est désormais au-dessus de l’aperçu caméra, qui ne masque plus ses titres ni ses actions. En mode
Caisse, le texte d’aide « Aucun prix, aucun total — l’encaissement reste manuel » est retiré et
les boutons « Annuler dernier » et « Valider » passent de 60 à 52 px pour rendre davantage de
place à la liste des livres.

Validation locale : TDD rouge puis vert, 213 tests Scan ChromeHeadless, build de production,
6 contrats de bootstrap et `git diff --check` passent. `python -m graphify update .` ré-extrait
le graphe mais échoue encore lors de la visualisation HTML au-delà de la limite de 5 100 nœuds.
Le shell local atteint l’écran de connexion Entra ; l’accès authentifié à `/tri` et `/caisse`, le
contrôle manuel mobile et le retest caméra sur appareil réel restent à faire. Aucun déploiement,
compte, session, API, Azure ou Entra n’a été modifié. La [PR #201](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/201)
est ouverte vers `main` et n’est pas fusionnée.

### État actualisé — 2026-09-16 — retrait du bandeau de persistance du Scan

Depuis `origin/main` fraîchement récupéré dans le worktree
`Vole-Papillon-Damour-remove-scan-offline-warning`, le bandeau compact du Scan est masqué
lorsque la seule alerte est « Données hors ligne non protégées ». Une autre alerte d’état
conserve son propre message dans le bandeau ; l’absence totale d’IndexedDB reste une alerte
critique. La modal et la demande explicite de protection du stockage ne sont pas supprimées.

Validation locale : TDD rouge puis vert, 75 tests ciblés puis 211 tests Scan ChromeHeadless,
build de production et `git diff --check`. `graphify update .` a ré-extrait l’AST, mais la
visualisation HTML reste bloquée par la limite du graphe (5 114 nœuds). Le serveur local a
répondu dans Chrome, mais `/tri` redirige vers la connexion Entra ; aucun login, test
authentifié, appareil réel, déploiement ou changement Azure n’a été effectué. La [PR #198](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/198)
est ouverte vers `main` et n’est pas fusionnée.

### État actualisé — 2026-09-16 — couvertures nettes sur l’accueil Catalog

Depuis `origin/main` fraîchement récupéré dans le worktree
`Vole-Papillon-Damour-catalog-cover-frame`, les cartes récentes de l’accueil Catalog
normalisent désormais les anciennes URLs de miniatures BnF vers la version originale
redimensionnée à 660×990. La carte `home` supprime son padding d’image et utilise
`object-fit: cover` afin que la couverture remplisse le cadre carré ; la même fonction
partagée conserve la netteté sur la fiche livre. Aucun contrat API ni enregistrement de
catalogue n’a été modifié.

Validation locale : TDD rouge puis vert, 267 tests Catalog ChromeHeadless, build SSR/navigateur,
smoke Chrome desktop et mobile à 390 px avec API mockée, et `git diff --check` passent.
`graphify update .` a bien ré-extrait les fichiers mais son étape de visualisation
échoue sur la taille actuelle du graphe (5 113 nœuds). L’API locale réelle n’était pas démarrée ;
aucun déploiement, changement Azure/Entra ou merge n’a été effectué. La [PR #197](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/197)
est ouverte vers `main` et n’a pas été fusionnée.

### État actualisé — 2026-09-16 — création de compte bénévole avec prénom et nom

Depuis `origin/main` fraîchement récupéré dans le worktree
`Vole-Papillon-Damour-account-registration-name-fields-fix`, les écrans Catalog et BackOffice
remplacent le champ « Nom affiché » par « Prénom » et « Nom ». Le contrat `POST /accounts/admin`
transporte `firstName` et `lastName`; l’application les nettoie et les valide séparément, puis
l’adaptateur Microsoft Graph renseigne `givenName` et `surname` et reconstruit `displayName` pour
la lecture annuaire. Les réponses et les listes existantes peuvent continuer à afficher le
display name dérivé.

Validation locale : TDD rouge puis vert, 263 tests Catalog ChromeHeadless, 21 tests BackOffice
ChromeHeadless, 463 tests backend via la solution .NET, builds de production Catalog et
BackOffice, `git diff --check`. `graphify update .` a bien ré-extrait les fichiers mais son étape
de visualisation échoue sur la taille actuelle du graphe (5 103 nœuds) ; aucun artefact source
n’a été modifié. Le smoke Chrome desktop du serveur local atteint correctement la route
`/administration/accounts` et son shell responsive, mais la page demande une connexion Microsoft;
aucune authentification, création de compte, modification Entra ou déploiement n’a été effectué.
`rtk` n’est pas installé sur cette machine ; les commandes natives équivalentes ont été utilisées.
La [PR #191](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/191) est ouverte vers
`main` et n’a pas été fusionnée.

### État actualisé — 2026-09-15 — overlay du genre sur l’accueil Catalog

Depuis `origin/main` fraîchement récupéré dans le worktree
`Vole-Papillon-Damour-home-genre-overlay`, le filtre « Genre » de la recherche héro de
l’accueil n’utilise plus le popup natif du navigateur : il reprend le panneau custom du tri de
`/recherche`, avec le style Catalog, le genre sélectionné, la navigation clavier et la fermeture
au clic extérieur. La recherche conserve son overlay custom « Trier par ».

Validation locale : TDD rouge puis vert, 220 tests Catalog ChromeHeadless, build SSR/navigateur,
`rtk graphify update .` et `git diff --check`. Les avertissements de budget Angular existants
restent présents. Le smoke visuel desktop/mobile et le contrôle avec API/Entra connectés restent
à faire ; aucun déploiement ni merge n’a été effectué ; la [PR #179](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/179)
est ouverte pour relecture.

### État actualisé — 2026-09-15 — état de session Auth Catalog

Le Catalog distingue désormais le compte présent dans le cache MSAL d’une session réellement
utilisable : l’état passe par `initializing`, `authenticated`, `reauthentication-required` ou
`signed-out`. Une restauration silencieuse est tentée au démarrage et un `401` sur une requête
protégée déclenche au plus un renouvellement silencieux forcé. Si Entra demande une interaction,
le nom du compte et les rôles disparaissent immédiatement du header ; `/compte` affiche un bouton
« Se reconnecter ». Les requêtes publiques et l’accueil ne déclenchent aucune redirection
interactive. Le bouton de reconnexion reste explicite ; si la session SSO Entra est encore active,
le redirect peut revenir directement sans afficher un formulaire, ce qui est normal.

Validation locale : TDD rouge puis vert, 203 tests Catalog ChromeHeadless, build Catalog
SSR/navigateur, `graphify update .`, `git diff --check`, smoke Chrome desktop de l’accueil et de
`/compte`. Le scénario d’expiration réel reste à vérifier après déploiement avec un compte de test.
Aucun déploiement, changement Azure/Entra ou donnée de compte n’a été effectué. `rtk` n’est pas
installé sur cette machine ; les commandes Git/npm natives équivalentes ont été utilisées.

### État actualisé — 2026-09-15 — recherche Catalog limitée aux disponibles

Depuis `origin/main` fraîchement récupéré dans le worktree
`Vole-Papillon-Damour-catalog-search-available-only`, l'onglet `/recherche` envoie désormais
`availability=available` par défaut et coche « Disponible maintenant » dès son ouverture. La
réinitialisation des filtres revient au même périmètre. `/catalogue` conserve le catalogue
complet par défaut et le filtre explicite « Tout » permet toujours de retrouver les titres
épuisés pour une liste de recherche.

Validation locale : TDD rouge puis vert, 27 tests ciblés, 210 tests Catalog ChromeHeadless, build
Catalog SSR/navigateur, `python -m graphify update .`, `git diff --check` et smoke Chrome desktop
sur `/recherche`. L'API locale n'était pas démarrée : le smoke a contrôlé le shell, le filtre
coché et l'état d'erreur ; les résultats avec données sont couverts par le contrat API et les
tests. Aucun déploiement, changement API, Azure, Entra ou donnée de compte n'a été effectué ; la
[PR #176](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/176) est ouverte vers
`main`. `rtk` n'est pas installé sur cette machine ; les commandes natives ont été utilisées.

### État actualisé — 2026-09-13 — interactions de recherche Catalog

Depuis `origin/main` fraîchement récupéré dans le worktree
`Vole-Papillon-Damour-catalog-search-interactions`, l'écran de recherche sépare désormais
la saisie en cours de la dernière recherche validée : le titre « Résultats pour » ne change
plus avant soumission. Les chargements et erreurs du catalogue local et des références
externes sont indépendants ; changer une page ne remplace que la section concernée, et le
loader global du shell ne s'affiche plus pour une navigation limitée aux paramètres de query.
Le suivi global est activé lorsque les résultats proposent un groupe majoritaire de même
titre et peut ajouter chaque `WorkId` distinct identifié, tandis que les résultats ambigus ou
vides restent protégés et que le suivi d'une édition précise demeure disponible.

Validation locale : TDD rouge puis vert, 191 tests Catalog ChromeHeadless, build Catalog
SSR/navigateur, `python -m graphify update .`, `git diff --check` et smoke Chrome mobile à
390×844 sur les états de recherche. L'API locale n'était pas démarrée : le smoke a donc
contrôlé le shell et les états d'erreur, et les résultats avec données sont couverts par les
tests. Aucun déploiement, changement API, Entra ou compte n'a été effectué ; la [PR #162](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/162)
est ouverte pour relecture.
`rtk` n'est pas installé sur cette machine ; les commandes Git/npm natives équivalentes ont
été utilisées.

### État actualisé — 2026-09-13 — état de suivi dans la recherche Catalog

Depuis `origin/main` fraîchement récupéré dans le worktree
`Vole-Papillon-Damour-search-follow-state`, la recherche Catalog charge la liste de recherche
de façon silencieuse pour reconnaître les cibles `Work` et `Edition` déjà suivies. Une édition
présente remplace le bouton « Suivre cette édition » par l'indication « Déjà dans votre liste
de recherche » ; une cible Work déjà suivie remplace de la même manière l'action globale.
Après un clic, le bouton conserve sa place et n'affiche plus « Ajout… » : seul le loader circulaire
est visible pendant la requête, puis l'indication de suivi et le message de confirmation sont
rendus. Les doublons sont également ignorés côté composant.

Le contrôle passif utilise `tryGetApiAccessToken()` afin qu'un jeton silencieux indisponible ne
déclenche pas une redirection interactive pendant une simple consultation ; la redirection reste
réservée à l'action explicite. Validation locale : TDD rouge puis vert, 196 tests Catalog
ChromeHeadless, build production et `graphify update .`. Le navigateur local a bien servi le
bundle de cette branche, mais les résultats ne peuvent pas être chargés sans l'instance SQL
nécessaire au backend de développement. Aucun déploiement, changement Azure/Entra ou donnée de
compte n'a été effectué ; [PR #163](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/163) est ouverte vers `main`. `rtk` n'est pas installé et les commandes natives ont été utilisées.

### État actualisé — 2026-09-12 — RGPD du compte Catalog

Depuis `origin/main` fraîchement récupéré dans le worktree
`Vole-Papillon-Damour-rgpd`, le Catalog expose `/donnees-personnelles`, une page publique
avec le responsable du traitement, les données du compte, les droits RGPD, le parcours de
demande par e-mail, les délais et le recours CNIL. Le footer et la carte déconnectée de
`/compte` y renvoient ; la route est couverte par le routage, les robots et le titre SSR.
Le libellé de suppression du compte correspond maintenant au nettoyage local durable et
à la demande de suppression de l'identité Entra pouvant se terminer en arrière-plan.

La documentation fonctionnelle et technique corrige aussi les anciennes affirmations
« aucun nom », « aucune adresse e-mail transmise » et « mesure sans consentement ». Le
point de conformité restant est explicite : `LastSeenAt` existe, mais la purge automatique
des comptes inactifs après trois ans et relance n'a pas été trouvée dans le worker actuel ;
il faut la décider, l'implémenter et la tester avant de l'annoncer.

Validation locale : TDD rouge puis vert, 179 tests Catalog ChromeHeadless, build SSR et
browser, `graphify update .`, `git diff --check`, contrôle Chrome desktop de la page RGPD,
du footer et de la carte de création de compte. La [PR #156](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/156)
est ouverte pour relecture ; les warnings de budget Angular et de dépendances npm restent
ceux du dépôt. Aucun déploiement ni changement Azure, Entra, compte ou API n'a été effectué.
`rtk` n'est pas installé sur cette machine ; les commandes Git/npm natives équivalentes ont
été utilisées.

### État actualisé — 2026-09-12 — centrage du loader de recherche Catalog

Depuis `origin/main` fraîchement récupéré dans le worktree
`Vole-Papillon-Damour-catalog-search-loader-centered`, le loader de la section « Pas encore
dans la bourse aux livres » est placé dans une zone dédiée centrée horizontalement et
verticalement, avec une hauteur minimale pour ne plus coller à l'en-tête. Le comportement est
couvert par une régression du composant de recherche ; aucune logique API ou contrat n'est
modifié.

Validation locale : TDD rouge puis vert, 183 tests ChromeHeadless Catalog, build SSR/navigateur,
`graphify update .`, `git diff --check` passe, et smoke Chrome avec API mockée à
la taille par défaut puis à 390×844 et 320×740 sans débordement horizontal. Aucun déploiement,
changement Azure/Entra ou donnée de catalogue n'a été effectué ; PR [#160](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/160) ouverte.

### État actualisé — 2026-09-13 — erreur de liste sur `/compte`

Le parcours authentifié a été reproduit dans Chrome avec le compte déjà présent : le Catalog
affiche le message générique, mais aucun `GET /catalog/me/watchlist` correspondant n'est visible
dans les logs HTTP de `vpd-api-ca-dev`. L'échec arrive donc dans `CatalogAuthService.getApiAccessToken()`
pendant `acquireTokenSilent`, après que MSAL a conservé le compte en cache. Le message initial
ne permettait pas de distinguer ce cas d'un `500`.

L'API Azure appelée par le bundle Catalog est saine (`/health` en `200`, CORS accepté, route
watchlist protégée répondant `401` sans jeton). L'incident de schéma EF Core de la veille est
résolu : l'exécution API `34721709446` a appliqué `20260912214304_AddWatchlistItemCoverUrl`.
Le fallback d'environnement source pointe encore vers le service Render suspendu, mais le bundle
Catalog déployé injecte l'URL Azure via `catalog-deploy.yml` ; ce service Render n'est pas la
cause de cette reproduction.

Le correctif de la branche détecte les codes MSAL interaction-required même sans `instanceof`,
décrit séparément les indisponibilités réseau/5xx, et fournit `Réessayer` ou `Se reconnecter`
dans l'état d'erreur de la liste. Validation locale : TDD rouge puis vert, 188 tests Catalog
ChromeHeadless, build SSR/navigateur, `graphify update .` et `git diff --check`. Aucun compte,
jeton ou secret n'a été extrait ; le déploiement et le retest live restent à faire.

## Décisions prises

Les arbitrages que le plan ne pouvait pas prendre seul sont tranchés. Rien n'attend
plus de réponse ; ceci est un rappel, le détail est dans les documents cités.

| Sujet | Décision |
|---|---|
| Caisse | **Android seul**, téléphones et tablettes. iOS, Mac Catalyst et Windows retirés du `.csproj`. APK signé, posé à la main sur chaque appareil (`L0-10`) |
| Authentification BackOffice | **MSAL Angular `5.3.1` avec MSAL Browser `5.20.0`**, dernière ligne compatible avec Angular 21. Les routes utilisent `MsalGuard`, la connexion passe par le redirect Entra et Axios acquiert silencieusement la portée API via un adaptateur dédié ; `MsalInterceptor` n'est pas utilisé car le BackOffice utilise Axios (`L0-11`) |
| Authentification caisse | **MSAL.NET `4.88.0`**, sans broker pour cette première livraison. `MauiCashApp` acquiert silencieusement la portée API puis utilise le parcours interactif Android avec `msal<clientId>://auth` (`L0-11`) |
| Suppression du compte dans le locataire | **Demande coordonnée via Microsoft Graph et outbox durable** : Graph avant finalisation locale, `404` idempotent ; purge automatique d'inactivité encore à livrer (`ENF-13`) |
| Genres et classement | **Depuis les sources bibliographiques**, et le site n'indique **jamais** où se trouve un livre dans le local (`Q-07`) |
| Repli d'exploitation | **Aucun.** Une panne fait vendre sans enregistrer, rien n'est rattrapé. Le hors-ligne de la caisse devient la seule protection (`ENF-21`, `P1-10`) |
| Fuseau horaire du module livres | **Instants UTC ; calendrier et minuit métier en `Europe/Paris`**, conversion centralisée dans Application (`DT-17`) |
| Outbox de scan | **`Pending` local puis décision finale ; annulation locale avant transmission, mouvement inverse après transmission** (`DT-18`) |
| Fusion de fiches | **Redirection ISBN vers une fiche canonique**, sans réécriture de `BookMovements` (`DT-19`) |
| Bourse ouverte | **Intervalle `[OpenAt, CloseAt)` des seuls `AssoEvents` de type `Books`**, chevauchements refusés (`DT-20`) |
| Tests du front Scan | **Jasmine/Karma/ChromeHeadless**, IndexedDB réel et transport réseau simulé ; pas de suite E2E en v1 (`DT-21`) |

Les **chiffres cibles du palier 0** (`S0-1`) sont fixés avant la campagne. Le **choix du
matériel de scan** (`Q-08`) reste à trancher après la campagne, s'il s'avère nécessaire.

---

## Le mode de travail

**Pas de date, pas d'échéance.** On construit au fil de l'eau, on teste en même temps, et
on ne montre l'ensemble que lorsqu'il tient debout. Les paliers restent un **ordre de
construction** : ils disent quoi écrire avant quoi, pas quand livrer.

Les 🧪 des lots sont des tests à faire soi-même, seul. Trois choses y échappent et
attendront l'usage réel : le ressenti d'un bénévole sur le geste de scan, la discipline de
scan en caisse un jour de bourse, et la réputation du domaine d'envoi — d'où `L0-9`, très
en avance sur son besoin.

---

## Reprendre le travail

```bash
git pull
# puis lire ce fichier en entier avant de toucher à quoi que ce soit
```

**Prérequis sur une machine neuve** — à compléter au fil du lot 0 :

| Outil | Version | Posé ? |
|---|---|---|
| SDK .NET | `10.0.203` | Oui |
| Node | `24.15.0` | Oui |
| CLI Aspire | `13.5.3` | Oui |
| Azure CLI, connecté au bon abonnement | — | — |
| PowerShell 7 + modules Microsoft.Graph | `Authentication`, `Applications`, `Identity.SignIns`, `Users` pour `infra/entra/` | Oui — PowerShell `7.6.5`, modules Graph `2.39.0` installés localement |
| Docker | pour les images | — |

## En cours

### DVD et disques — lot DVD-V1 — 2026-12-29

Le socle interne ajoute les fiches physiques, le stock versionné, les mouvements et
les écarts. La branche `feat/dvd-vinyles-socle` porte la migration additive et les
accès authentifiés. La Scanette, la caisse et les écrans d’administration restent
à raccorder dans les lots suivants. Voir [le socle](docs/bourse-aux-livres/technique/12-socle-dvd-vinyles.md)
et le [plan](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/459).

### Azure DEV — erreurs récentes et latence — 2026-12-11

L’enquête read-only a porté sur les sept derniers jours du workbook `VPD - Performance et santé` et son workspace Log Analytics lié. Le point code corrigé ici est `POST /scan/sessions/{scanSessionId}/close` : 175 réponses 500, causées par la mise en file de recommandations pour des codes internes qui ne sont pas des ISBN. Le même chemin est utilisé par le Worker lors du balayage des sessions inactives. Le handler ignore maintenant ces codes et garde la fermeture de session.

Le Catalog plafonnait plusieurs pages livre/œuvre à environ 125 secondes, presque entièrement sur l’appel API sortant. Les lectures serveur livre, œuvres et livres similaires ont maintenant une limite de six secondes; le navigateur n’a pas de limite ajoutée. Le Worker `ProcessBookRecommendations` mesure p95 235,8 s et maximum 311,8 s. Le calcul incrémental parcourt et désérialise encore le corpus complet; une optimisation algorithme/mémoire est possible, mais doit être profilée et validée contre les mêmes résultats.

Erreurs qui demandent une intervention externe : le secret Instagram est refusé (renouveler le token); Microsoft Graph répond 403 (vérifier le droit d’application et le consentement admin); Google Books répond 400 (vérifier la configuration/limite du fournisseur sans exposer la clé). Les 404 OpenLibrary/ISBNdb sont des notices absentes; `/null` est un robot `meta-webindexer`; les 499 sont des clients qui abandonnent leur requête. Le 503 santé du 2026-12-11 00:21 UTC est isolé.

Le triage n’a modifié aucune ressource Azure, donnée ou secret. Après fusion, déployer Books runtime (API + Worker, sans migration) puis Catalog et comparer les erreurs et durées dans le workbook. Les ressources restent à 0,25 vCPU / 0,5 GiB selon la demande de ne pas augmenter le CPU. Branche `fix/azure-errors-and-latency-20261211`; après rebase : Application 887/887, test Blob ciblé 1/1, specs Catalog ciblées 81/81, build Catalog réussi avec avertissements budget existants. La [PR #440](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/440) est ouverte vers `main`.

### Scan — recherche ISBN sur une page dédiée et réimpression — 2026-11-22

L’utilisateur confirme que la [PR #419](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/419) a été fusionnée et déployée. Ce suivi remplace le formulaire intégré à l’accueil par un bouton d’action qui ouvre `/recherche-livre`. La nouvelle page permet de saisir ou scanner l’ISBN, affiche la fiche publique et propose « Réimprimer l’étiquette » vers l’aperçu existant `/etiquette?isbn=…`, sous la même autorisation d’impression. Validation : Scan 413/413, build production réussi, `graphify update .` et `git diff --check` réussis ; page vérifiée à 320 px sans débordement. Le navigateur local demande une session Entra, donc le contrôle visuel authentifié et l’essai de l’imprimante restent à faire après déploiement. Worktree `VPD-scan-home-book-search-label`, branche `feat/scan-home-book-search-and-label-reprint` ; PR à ouvrir vers `main`.

La [PR #433](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/433) ajoute à cette page « Jeter un exemplaire » pour le rôle Tri : confirmation, retrait d’une unité du stock avec mouvement `Discard`, sans incrémenter les ventes. L’action conserve le geste client en cas de reprise réseau et permet ensuite de jeter une autre unité avec une nouvelle confirmation. Builds API et Scan réussis ; aucun test automatisé ni contrôle visuel authentifié n’a été exécuté. La CI PR reste à vérifier. Après fusion, lancer `Books runtime - deploy` avec `run_migrations: false`, puis `Scan - deploy`; contrôler le parcours sur mobile et la trace du mouvement en base. Aucun changement Azure ou déploiement n’a été fait.

### Coups de cœur — suivi du merge et de la CI — 2026-11-14

Les PR [#392](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/392) et [#394](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/394) sont fusionnées. Après le merge de #394, `Books runtime - deploy` #43627546776 et `Catalog - deploy` #43627561852 ont réussi. Le contrôle public répond `/health` 200 et `/catalog/me/favorites` 401 sans jeton, ce qui confirme que la route protégée ne renvoie plus 404. `AddBookFavorites` a déjà été appliquée.

La CI du merge #394, run #43627523795, a échoué sur deux tests : Infrastructure attendait les valeurs par défaut de `RecommendationOptions.HeartThresholds` sur une instance directe; le test Application `Handle_SingleCallerCancellationDoesNotCancelSharedFactoryWhileAnotherCallerIsWaiting` n’a pas reçu l’annulation attendue. Le premier échec est reproduit : la correction #394 avait laissé le tableau vide sur le modèle. Le test concurrent avait une course de synchronisation : il ne vérifiait l’annulation du premier appel qu’après avoir terminé la recherche partagée. Il attend maintenant explicitement cette annulation avant de libérer le second appel.

La branche `fix/ci-book-favorites-after-merge-20261114` — [PR #395](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/395), ouverte vers `main` — restaure les seuils sur le modèle puis vide le tableau dans le configure action DI juste avant `Bind`; les tests couvrent les valeurs configurées sans concaténation et le repli quand la section est absente. Le test concurrent n’utilise plus de délais fixes et passe 10/10 exécutions ciblées. La branche ne nécessite aucune migration.

Validation locale : `RecommendationOptionsTests` 3/3, Infrastructure.tests 255/255, Application.tests 759/759; builds Release API et Worker réussis. Le test d’annulation passe aussi 10/10 exécutions ciblées. La CI de la PR #395 passe sur les builds/tests du push (#43630785075) et de la PR (#43630789431), les analyses statiques et CodeQL. Les avertissements observés concernent `WithOpenApi` dans l’API et `DURABLE0011` dans une orchestration Worker, hors fichiers modifiés. Graphify et `git diff --check` réussis. Aucun déploiement n’a été lancé par Codex dans cette session.

Avant activation publique, revoir l’aperçu sur une vraie bourse, confirmer le texte RGPD et calibrer `SimilarMinScore` sur environ 50 suggestions.

### Scan caisse — latence d’ajout d’un livre — 2026-11-13

Lecture seule d’Application Insights sur vpd-scan-appi-dev-fc et vpd-api-appi-dev-fc
(les ressources *-dev* portent la production, selon l’état ci-dessus). Sur les données
disponibles des dernières 24 h, le navigateur a mesuré GET /books/{isbn13}/metadata
sur 41 appels, p95 1,695 s et maximum 1,861 s; le p95 de la requête API correspondante
était d’environ 0,31 s. Le code caisse attendait la réponse metadata, en plus du résultat
local, avant d’ajouter la ligne. Le temps réseau du navigateur retenait donc inutilement
l’ajout. Les lectures du catalogue IndexedDB et de la fiche rare n’étaient pas mesurées;
elles ne peuvent pas encore être exclues comme source de latence supplémentaire.

La branche fix/scan-cash-lookup-latency retire l’attente metadata : la caisse ajoute
d’abord le livre depuis le catalogue local (ou son ISBN), puis complète la ligne en
arrière-plan. Elle émet scan_cash_lookup, scan_catalog_lookup et scan_cash_metadata,
avec les durées de chaque phase et sans ISBN, compte ni identifiant de bénévole. Ces
nouvelles mesures ne seront visibles qu’après fusion et déploiement de Scan. Aucun
déploiement ni changement Azure n’a été fait.
La [PR #391](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/391) est ouverte,
non fusionnée.

Après déploiement, requête Kusto pour comparer les étapes sur la dernière journée :

~~~kusto
customEvents
| where timestamp > ago(1d)
| where name in ("scan_cash_lookup", "scan_catalog_lookup", "scan_cash_metadata")
| extend result = tostring(customDimensions.result),
         totalMs = tolong(customDimensions.totalMs),
         localLookupMs = tolong(customDimensions.localLookupMs),
         rareLookupMs = tolong(customDimensions.rareLookupMs),
         catalogReadMs = tolong(customDimensions.catalogReadMs),
         metadataMs = tolong(customDimensions.metadataMs)
| summarize events = count(),
            p50TotalMs = percentile(totalMs, 50),
            p95TotalMs = percentile(totalMs, 95),
            p95LocalMs = percentile(localLookupMs, 95),
            p95RareMs = percentile(rareLookupMs, 95),
            p95CatalogReadMs = percentile(catalogReadMs, 95),
            p95MetadataMs = percentile(metadataMs, 95)
  by name, result
| order by name asc, result asc
~~~

### Scan — reprise de la caméra caisse — 2026-11-11

Le scanner détecte l’arrêt inattendu de la piste vidéo et tente une seule réacquisition
en conservant la pause anti-double-scan. Si Android ne fournit pas de nouveau flux, la
caisse affiche « Réessayer la caméra » sans quitter l’écran. Suite Scan 336/336, build
Scan réussi (budget bundle initial dépassé de 13,62 kB), bootstrap 6/6. Graphify mis à jour
à 19 082 nœuds. La [PR #389](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/389)
est ouverte et non fusionnée. Aucun déploiement.

### Scan — en-tête du compte et aperçu caméra — 2026-11-11

Le nom du compte scanné apparaît à gauche dans l’en-tête, sans préfixe « Client : »;
il est tronqué par des points de suspension si nécessaire, et devient « Anonyme »
sans compte. L’aperçu caméra de la caisse couvre toute la largeur, gagne de la hauteur
(160–190 px) et n’affiche plus le message par défaut de mise au point. Tests Scan
318/318, build de production et tests bootstrap 6/6 réussis. Aucun changement externe
ni déploiement pour ce correctif. La [PR #382](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/382)
est ouverte, non fusionnée.

### Coût Azure Monitor et journaux du Worker — 2026-10-30

Lecture seule du workspace `vpd-law-dev-fc` : du 16 au 30 octobre (données disponibles
jusqu’au 30 octobre à 08:00 UTC), ingestion Analytics d’environ 11,894 Go. Les sorties
`ContainerAppConsoleLogs` en représentent 6,890 Go (58 %), dont 6,806 Go pour
`vpd-worker-ca-dev-fc`; viennent ensuite `AppMetrics` (2,623 Go) et
`AppDependencies` (1,347 Go). Les catégories dominantes de console incluent des journaux
Azure SDK et Durable Functions répétitifs. Cost Management a renvoyé HTTP 429 et les
détails d’usage ne fournissent aucun montant, donc les 28 € ne peuvent pas être répartis
exactement par source.

La PR [#355](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/355) réduit les
informations console Azure SDK/Durable en production et conserve les messages applicatifs,
les résumés de fonctions, les succès d’exécution, les avertissements et les erreurs.
21 tests Worker passent; Graphify a été actualisé. Après fusion et déploiement, vérifier
les résumés et erreurs puis comparer l’ingestion `ContainerAppConsoleLogs`. Aucun
changement Azure ni déploiement effectué.

### Coût Azure Monitor et rétention LAW — 2026-12-02

Relevé Azure en lecture seule après le déploiement Worker du 30 octobre (run
[41041069071](https://github.com/FlorianDrevet/Vole-Papillon-Damour/actions/runs/41041069071)).
Du 1er novembre au 1er décembre, la table `Usage` comptabilise 12,876 Go Analytics
facturables : `AppMetrics` 5,278 Go (41 %), `AppDependencies` 2,953 Go (23 %),
`ContainerAppConsoleLogs` 1,840 Go (14 %) et `AppRequests` 1,357 Go (11 %). Cost
Management ActualCost attribue 30,75 € HT de novembre au seul compteur
`Analytics Logs Data Ingestion` du LAW ; aucun compteur de rétention n'apparaît.

Dans `AppMetrics`, l'API produit 2,380 Go de `http.client.open_connections` et 0,827 Go
de `http.client.active_requests` (3,207 Go, 25 % de l'ingestion totale). Dans
`AppDependencies`, 2,653 Go et 3,167 millions d'événements viennent des dépendances SQL
de l'API. Les métriques ne sont pas réduites par l'échantillonnage OpenTelemetry ; une
vue `AddView(..., MetricStreamConfiguration.Drop)` sur les deux instruments est une
piste mesurée (~7,7 €/mois au prorata du coût Cost Management de novembre), pas appliquée.
Le sampling des traces API/Worker reste à 100 % selon `11-observabilite.md`.

Le workspace `PerGB2018` refuse une rétention par défaut de 7 jours (`InvalidParameter`)
et reste à 30 jours. Les 14 tables Analytics applicatives et Container Apps qui reçoivent
des logs sont réglées individuellement à 7 jours de rétention interactive et totale.
`Usage` et `AzureActivity` imposent 90 jours minimum. La suppression des données plus
anciennes attend la période de sécurité Azure de 30 jours. La liste et la rétention des
tables sont déclarées dans `infra/modules/LogAnalyticsWorkspace/`; le champ de rétention
obsolète des composants Application Insights workspace-based a été retiré. La
[PR #429](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/429) a été fusionnée,
puis le what-if ([run 46918160677](https://github.com/FlorianDrevet/Vole-Papillon-Damour/actions/runs/46918160677))
et le déploiement `Infra - deploy`
([run 46919536366](https://github.com/FlorianDrevet/Vole-Papillon-Damour/actions/runs/46919536366))
ont réussi le 2026-12-02. La vérification Azure confirme 7/7 jours sur les 14 tables,
90/90 jours sur `Usage` et `AzureActivity`, et 30 jours par défaut sur le workspace.

Cette réduction à 7 jours ne réduit pas la facture : 31 jours de rétention Analytics sont
inclus dans le prix d’ingestion et Azure attend 30 jours avant de supprimer les données
après une baisse de rétention totale
([documentation Microsoft](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/data-retention-configure)).
Le principal levier reste donc l’ingestion : en novembre, Cost Management comptabilisait
30,75 € HT sur le compteur d’ingestion du LAW ; `AppMetrics` représentait 41 % du volume,
`AppDependencies` 23 %, `ContainerAppConsoleLogs` 14 % et `AppRequests` 11 %. Une réduction
mesurée des métriques `http.client.open_connections` et `http.client.active_requests`
reste une piste estimée à ~7,7 €/mois, non appliquée car elle retirerait ces métriques de
l’observabilité.

### Compteur de l’accueil Catalog — 2026-10-22

Dans le worktree `VPD-catalog-home-book-count-20261022`, le compteur sous la recherche compte tous les titres publics du catalogue, y compris ceux sans stock disponible. Le chargement des huit nouveautés disponibles reste séparé. Les réponses incohérentes entre `totalCount` et `hasMore` ne sont pas présentées comme un total exact.

Le build Catalog réussit ; aucun test automatisé n’a été lancé. L’API de production répond HTTP 503, donc le compteur réel et son rendu avec les données ne peuvent pas être contrôlés. `graphify update .` a réextrait l’AST mais le rendu HTML dépasse la limite de 8 546 nœuds. Aucun déploiement ni accès aux données n’a eu lieu. Branche `fix/catalog-home-book-count`, [PR #330](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/330) ouverte, non fusionnée.

### Scan — verdict immédiat et notice progressive — 2026-10-22

Dans le worktree `Vole-Papillon-Damour-scan-progressive-metadata-20261022`, l’écran affiche le verdict local « Jeter » ou « Garder » dès que l’enregistrement est prêt. Les métadonnées et la couverture arrivent ensuite sur des squelettes. Une fiche absente affiche une icône rouge et indique que les informations pourront être renseignées manuellement. La [PR #321](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/321) est ouverte, non fusionnée.

App Insights sur les dernières 24 h : endpoint de métadonnées p95 3,50 s; SQL p95 ~5,8 ms, sans échec; BnF 25 résultats timeout; Open Library p95 ~954 ms; Google Books 103 réponses HTTP 400, p95 ~670 ms. Les appels fournisseurs sont séquentiels. Le corps des 400 et la valeur de la clé ne sont pas visibles; clé invalide ou restrictions restent des hypothèses, pas une cause établie. Requête Google Books construite conforme à la documentation officielle. Aucune modification Azure ni aucun déploiement.

Validation : Scan 304/304, build de production et `git diff --check` réussis; `graphify update .` a extrait 18 763 nœuds. Fixture avec CSS compilé contrôlée à 320, 390 et 1440 px sans débordement. Le smoke de la route réelle reste à faire avec authentification MSAL.

### Fiche livre Catalog — lien œuvre et carrousel — 2026-10-20

Dans le worktree `VPD-catalog-book-detail-polish`, le lien « Voir les autres éditions de
cette œuvre » reste sous la couverture et n’apparaît plus une seconde fois dans le détail.
Le carrousel masque sa barre de défilement, place une flèche de chaque côté et retire la
mention sur les données personnelles. La [PR #295](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/295)
est ouverte vers `main`, non fusionnée.

Validation : build Catalog réussi ; contrôle Chrome desktop et 390 × 844 avec une API
fictive, sans débordement horizontal ; `git diff --check` réussi. Aucun test automatisé
n’a été lancé. L’API de production était suspendue, donc le contrôle avec des données
réelles reste à faire. `graphify update .` a réextrait l’AST, mais le rendu HTML dépasse la
limite de 8 272 nœuds. Aucun déploiement ni changement de données.

### Alignement des documents du catalogue — 2026-10-15

Dans le worktree `Vole-Papillon-Damour-remove-book-locations`, le texte d'administration,
les spécifications fonctionnelles, les notes de modèle et les maquettes ont été alignés sur
le catalogue actuel. Les fiches existantes et les formulations de signalement sont conservées.
Aucune donnée, migration, API ou page d'administration n'a été supprimée ou ajoutée.
`PR à ouvrir`.

### Fiche publique livre rare — URLs par identifiant et présentation — 2026-09-28

Dans le worktree `Vole-Papillon-Damour-rare-book-detail-id`, la fiche Catalog utilise
`/livres-rares/{id}`. Les liens de cartes, d’administration et depuis une édition, ainsi que
le canonical et le sitemap, transportent l’UUID. L’API accepte toujours les anciens slugs
pour les liens existants. Les infos d’exemplaire précèdent le panneau violet « Préparer ma
visite » ; l’ancien bouton « Suivre cet exemplaire », le lien de question et leur texte
associé ont été retirés.

Validation locale : tests ciblés Catalog 35/35, Application 455/455 et endpoint API 5/5 ;
build SSR Catalog réussi. La suite Catalog complète est à 447/449, avec deux échecs dans
`AccountCardComponent` hors périmètre. Le smoke Playwright sur API simulée ne montre aucun
débordement à 320, 375 et 1440 px. `graphify update .` a ré-extrait 16 606 nœuds. Branche
`fix/website-rare-book-detail-id` ; [PR #245](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/245)
ouverte vers `main`, non fusionnée.

### Infrastructure — ressources minimales ACA — 2026-10-01

Dans le worktree `Vole-Papillon-Damour-aca-minimum-resources`, les paramètres DEV alignent
l'API, Website, BackOffice, Scan, Catalog et Worker sur `0.25` vCPU / `0.5Gi` par réplique,
la combinaison minimale Consumption documentée par Azure. Les compilations Bicep du template
et des paramètres passent ; les valeurs de secrets manquantes localement ont été remplacées
par des placeholders réservés à la compilation. `graphify update .` a reconstruit 16 613
nœuds. La [PR #246](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/246) est
ouverte vers `main`. Après fusion, lancer le `what-if` puis le déploiement manuel Infra.

### Books runtime — résolution du SDK Worker dans Docker — 2026-09-24

Le run manuel [Books runtime - deploy #36054120349](https://github.com/FlorianDrevet/Vole-Papillon-Damour/actions/runs/36054120349)
a échoué au `dotnet restore` du Worker : le projet utilise `Azure.Functions.Sdk` sans version
inline, résolue par le `global.json` racine, absent du contexte Docker `src/Backend`. Le correctif
sur `fix/worker-docker-sdk-resolution` prépare le même contexte dans les workflows Books runtime
et CI ; le Dockerfile Worker place ensuite le fichier dans `/src` avant le restore. Les builds
Docker API et Worker passent localement avec ce contexte. Aucun SQL, aucune migration et aucun
déploiement ACA n'ont été exécutés. Le check CI GitHub couvre aussi le build Worker avec ce contexte.

### État actualisé — 2026-09-16 — retrait des doublons de la recherche externe Catalog

Depuis `origin/main` fraîchement récupéré dans le worktree
`Vole-Papillon-Damour-catalog-search-filter-external-duplicates`, la page `/recherche`
retire de « Pas encore dans la bourse aux livres » les références dont l’ISBN correspond à
une édition déjà renvoyée par le catalogue local. Les autres éditions du même titre restent
visibles ; l’endpoint bibliographique partagé avec l’administration n’est pas modifié.

Validation locale : TDD rouge puis vert, 269 tests Catalog ChromeHeadless, build
SSR/navigateur, `git diff --check` et smoke Chrome desktop passent. L’API bibliographique
externe a renvoyé une erreur pendant le smoke, donc le rendu avec données est couvert par la
régression de composant. `graphify update .` a ré-extrait le graphe mais l’export HTML reste
bloqué par la limite de 5 116 nœuds. Aucun déploiement, changement API/Entra ou donnée de
catalogue n’a été effectué ; la [PR #199](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/199)
est ouverte vers `main` et n’est pas fusionnée.

### État actualisé — 2026-09-16 — affichage opt-in des livres épuisés dans la recherche Catalog

Depuis `origin/main` fraîchement récupéré dans le worktree
`Vole-Papillon-Damour-catalog-search-exhausted-toggle`, la recherche publique porte désormais
`includeExhausted=true` pour la case « Afficher les livres épuisés », décochée par défaut. La
règle distingue une fiche réellement épuisée (zéro exemplaire disponible et aucune annonce active)
d'une fiche annoncée pour une prochaine bourse : cette dernière reste visible avec son état
« annoncé prochainement ». Le backend applique la règle sur `/catalog/search`, et le Catalog la
conserve sur `/recherche`, `/catalogue`, les listes de l'accueil, les genres, la disponibilité, le
tri et la pagination. La case ajoute les épuisés au périmètre choisi sans remplacer les autres
filtres ; les fiches et œuvres directes restent accessibles pour les alertes et les liens indexés.

Validation locale : TDD rouge puis vert, 234 tests Application, 92 Domain, 116 Infrastructure et
24 API (466 backend), 264 tests Catalog, builds de la solution backend et du Catalog, `git diff
--check`, et smoke Chrome local du filtre et de la conservation de l'URL. `python -m graphify
update .` a rafraîchi l'AST et le rapport ; la visualisation HTML reste bloquée par la limite du
graphe (5 106 nœuds). L'API/SQL locale n'était pas disponible, donc le rendu avec données réelles
reste à contrôler après déploiement. Aucun changement Azure/Entra, déploiement ou merge n'a été
effectué ; la [PR #192](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/192) est ouverte.

### État actualisé — 2026-09-16 — permutation Catalogue/Inventaire de l’administration Catalog

Depuis `origin/main` fraîchement récupéré dans le worktree
`Vole-Papillon-Damour-inventory-catalogue-labels`, les deux entrées du groupe « Le fonds de
livres » sont permutées de façon cohérente : `Catalogue` pointe vers
`/administration/catalogue` et rend le workspace fiche/stock, tandis qu’`Inventaire` pointe
vers `/administration/inventory` et rend la file de correction des métadonnées. Les icônes,
badges, chargeurs et titres de page suivent cette correspondance ; la route publique
`/catalogue` n’est pas modifiée.

Validation locale : TDD rouge puis vert, 262 tests Catalog ChromeHeadless, build SSR/navigateur,
smoke Chrome desktop et mobile à 390×844 sans débordement horizontal, `git diff --check`.
`python -m graphify update .` a relu le code et écrit le graphe/rapport, mais retourne une
erreur lors de la génération HTML car le graphe compte 5 103 nœuds, au-delà de la limite de
visualisation. Aucun déploiement, changement API/Entra ou donnée de compte n’a été effectué ;
la vérification authentifiée avec données métier reste à faire ; la [PR #190](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/190) est ouverte vers `main`.

### État actualisé — 2026-09-16 — reprise d’une session serveur fermée dans le Scan

Depuis `origin/main` fraîchement récupéré dans le worktree
`Vole-Papillon-Damour-fix-scan-closed-session`, la synchronisation détecte désormais une
session serveur déjà clôturée avant d’envoyer une décision. Elle crée une nouvelle identité
de session locale, déplace atomiquement les décisions `Kept`/`Rejected` et la demande de
fermeture, remet leur retry à zéro, puis synchronise et clôture la session de remplacement.
Une course de fermeture entre l’ouverture et l’envoi est également rejouée sur une nouvelle
session. Si le serveur a déjà fermé une session sans geste restant, la demande locale est
finalisée au lieu de rester dans un état d’alerte. Le résumé indique explicitement qu’une
« décision enregistrée » attend la synchronisation ; un geste déjà effectué n’est plus
présenté comme une décision à prendre.

Validation locale : TDD rouge puis vert, tests ciblés des workflows, 210 tests Scan
ChromeHeadless, build de production, 6 contrats de bootstrap et smoke Chrome du shell local
à la largeur mobile sans débordement. `git diff --check` passe.
`graphify update .` a ré-extrait le graphe, mais l’export HTML est refusé par la limite de
visualisation du dépôt (5 110 nœuds). Aucun appareil, compte, session réelle, API, Azure,
Entra ou déploiement n’a été modifié ; la [PR #194](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/194)
est ouverte vers `main` et n’est pas fusionnée.

### État actualisé — 2026-09-15 — netteté des couvertures des fiches Catalog

Depuis `origin/main` fraîchement récupéré dans le worktree
`Vole-Papillon-Damour-book-cover-resolution`, les fiches livre du Catalog demandent une
version BnF redimensionnée jusqu’à `660×990` lorsque la donnée persistée est encore la
miniature `92×150`. Les cartes de recherche et les autres fournisseurs de couverture ne
changent pas ; aucune API, migration ou donnée distante n’est modifiée.

Validation locale : TDD rouge puis vert, 234 tests Catalog ChromeHeadless, build SSR/navigateur,
smoke Chrome avec API mockée à 1280×965 et 390×844, couverture BnF réelle contrôlée à
`604×990`, `graphify update .` et `git diff --check`. Aucun déploiement ni merge n’a été
effectué ; la [PR #183](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/183) est
ouverte vers `main` et n’est pas fusionnée.

### État actualisé — 2026-09-15 — fin de session Scan

Depuis `origin/main` fraîchement récupéré dans le worktree
`Vole-Papillon-Damour-scan-session-fix`, la fin d’une session Scan conserve la route
`/tri/fin` au lieu de revenir au tri : l’initialisation respecte désormais l’écran de résumé,
les compteurs et le mode sont transférés lors de la recréation du composant, et le garde de
route accepte ce résumé transitoire pendant que la fermeture serveur termine. La synchronisation
recalcule l’état local avant d’afficher une relance de clôture, ce qui évite le faux bandeau
après une fermeture déjà retournée en `200`. La confirmation est une feuille tactile pleine
largeur sur mobile, avec zones sûres et actions empilées.

Validation locale : TDD rouge puis vert, 205 tests Scan ChromeHeadless, build de production,
6 contrats de bootstrap, `python -m graphify update .` et `git diff --check`. Le contrôle
connecté sur téléphone avec API réelle reste à faire ; aucun déploiement ni merge n’a été
effectué. La [PR #185](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/185) est
ouverte vers `main` et n’est pas fusionnée.

### État actualisé — 2026-09-15 — décision du livre courant dans le Scan

Depuis `origin/main` fraîchement récupéré dans le worktree
`Vole-Papillon-Damour-scan-current-book-action`, le bandeau d’action global du Scan ne
compte plus le livre actuellement affiché comme une action séparée : il reste réservé aux
décisions antérieures encore à traiter. Les compteurs de session sont maintenant persistés
dans IndexedDB ; la synchronisation peut donc supprimer le geste de l’outbox sans faire
revenir « trié » à zéro ni remplacer le parcours par « Retour » juste après « Garder ».
Les anciennes sessions sans compteurs gardent leur repli de calcul depuis l’outbox.

Validation locale : TDD rouge puis vert, 193 tests Scan ChromeHeadless, build Scan,
bootstrap des contrats, `graphify update .`, `git diff --check` et smoke Chrome du shell
local à la taille desktop puis à 390×844 sans débordement. Le parcours connecté réel n’a pas
été modifié pendant le smoke afin de ne pas changer une session bénévole ; il reste couvert
par les tests du composant, du workflow IndexedDB et de la synchronisation. Aucun déploiement
ni merge n’a été effectué ; la [PR #175](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/175)
est ouverte depuis la branche `fix/scan-current-book-action`.
`rtk` n’est pas installé sur cette machine ; les commandes natives équivalentes sont utilisées.
### État actualisé — 2026-09-15 — comptes admin et inversion Catalogue/Inventaire Catalog

Depuis `origin/main` fraîchement récupéré dans le worktree
`Vole-Papillon-Damour-admin-catalog-inventory-account-actions`, la sidebar conserve les deux
positions du fonds de livres mais affiche désormais `Inventaire` en première position et
`Catalogue` en seconde, avec les espaces correspondants derrière chaque libellé. La page
`Comptes & rôles` propose les sous-onglets `Bénévoles` et `Membres du site` comme les
statistiques. Le bouton `Désactiver`/`Réactiver` des bénévoles appelle un nouvel endpoint
Administration qui met à jour `accountEnabled` dans Entra Graph et refuse l'auto-désactivation
de l'administrateur connecté.

`Voir la fiche` ouvre maintenant une modal Catalog avec les informations, la liste de suivi,
l'historique d'alertes et les actions. Le texte de support/commercialisation a été retiré.
La suppression est confirmée dans une seconde modal puis utilise le chemin de suppression
durable déjà prévu : suppression Graph avant nettoyage local, ou mise en file de reprise si
Graph est temporairement indisponible ; le retour API est affiché dans le toast admin.

Validation locale : TDD rouge puis vert, 212 tests ChromeHeadless Catalog, build Catalog
SSR/navigateur, 92 tests Domain, 224 Application, 101 Infrastructure et 24 API, `graphify
update .` et `git diff --check`. Les warnings de budget
initial Angular, de dépendances npm et de packages NuGet vulnérables sont ceux du dépôt. Le
smoke connecté avec Entra/Graph et API joignables reste à faire ; aucun compte, secret, Azure
ou déploiement n'a été modifié. La [PR #178](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/178)
est ouverte vers `main` et n'est pas fusionnée. `rtk` n'est pas installé sur cette machine ;
les commandes natives équivalentes sont utilisées.

### État actualisé — 2026-09-15 — modal de confirmation de l’inventaire Catalog

Depuis `origin/main` fraîchement récupéré dans le worktree
`Vole-Papillon-Damour-inventory-modal`, la section Inventaire de `/administration` ouvre
désormais une vraie modal Catalog lors d’un clic sur `+` ou `−`. Elle reprend la fiche,
le motif, le stock actuel et le stock après correction ; aucun appel de correction n’est
envoyé avant la confirmation. L’annulation, la touche `Échap` et le clic sur le voile
ferment la modal sans modifier le stock. Les confirmations natives du navigateur restent
réservées aux autres actions d’administration hors de ce parcours.

Validation locale : TDD rouge puis vert, 26 tests ciblés et 197 tests ChromeHeadless
Catalog, build de production SSR/navigateur, `graphify update .` et `git diff --check`.
Le shell local non authentifié a été contrôlé dans Chrome ; le smoke connecté de la modal
avec Entra et l’API reste à faire. Aucun déploiement ni merge n’a été effectué ; la [PR
#168](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/168) est ouverte depuis la
branche `fix/catalog-inventory-confirm-modal`.
`rtk` n’est pas installé sur cette machine ; les commandes natives équivalentes ont été
utilisées.

### État actualisé — 2026-09-15 — inventaire Catalog : pagination API et recherche différée

Depuis `origin/main` fraîchement récupéré dans le worktree
`Vole-Papillon-Damour-inventory-ux`, l'inventaire de l'administration Catalog ne rend plus
les encarts d'aide et d'historique devenus inutiles, ni l'action « Afficher toutes les fiches ».
La liste reste chargée par page via `GET /books/admin/books` : la recherche et la pagination
transmettent leurs paramètres à l'API et le navigateur ne reçoit que la page demandée. La
recherche se lance automatiquement deux secondes après la dernière frappe, en revenant à la
première page ; le bouton « Actualiser » affiche le loader annulaire partagé pendant le
chargement. Les boutons de ligne conservent la correction confirmée d'une unité avec la note
d'audit existante.

Validation locale : TDD rouge puis vert, 209 tests ChromeHeadless Catalog et build
SSR/navigateur passants ; les avertissements de budget Angular existants restent présents.
`graphify update .` et `git diff --check` passent après la dernière mise à jour de la branche.
Aucun déploiement, changement Azure/Entra, compte, donnée ou API distante n'a été effectué ; le
contrôle authentifié avec API joignable reste à faire.

### État actualisé — 2026-09-12 — callout de suivi global dans la recherche Catalog

Depuis `origin/main` fraîchement récupéré dans le worktree
`Vole-Papillon-Damour-catalog-title-watch-all`, la recherche Catalog rend maintenant un
unique callout de suivi au-dessus des références bibliographiques. Il explique le suivi de
toutes les éditions d’un même titre, conserve les boutons de suivi d’édition dans chaque
carte et reste présent lorsque la réponse externe est vide. Le bouton est désactivé avec un
état visuel neutre et `disabled` natif lorsqu’aucun `WorkId` unique n’est identifiable
(réponse vide ou résultats correspondant à plusieurs œuvres), afin de ne jamais suivre par
erreur la première réponse d’une recherche large. Lorsqu’un même `WorkId` est confirmé, le
POST `Work` existant est conservé avec le snapshot titre/auteur/éditeur/année.

Le contrat API, la persistance `WatchlistItem`, le matching des alertes par `WorkId` et la
restitution des métadonnées dans `/compte` ont été vérifiés par les suites existantes : aucun
changement de contrat ni migration n’est nécessaire pour cette correction d’interface.
Validation locale : TDD rouge puis vert, 182 tests Catalog ChromeHeadless, build Catalog
SSR/navigateur, 22 tests Watchlist Application, 21 tests BookAlertOutbox Infrastructure,
12 tests d’autorisation API, `python -m graphify update .` et `git diff --check`. Le shell
local a été ouvert dans Chrome ; l’API publique n’autorise pas l’origine locale utilisée
pour le rendu de données, donc le smoke visuel connecté avec résultats externes reste à
refaire après déploiement. Aucun déploiement ni merge n’a été effectué. La [PR #158](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/158)
est ouverte pour relecture.
`rtk` n’est pas installé sur cette machine ; les commandes natives équivalentes ont été
utilisées.

### État actualisé — 2026-09-12 — centrage du loader de recherche Catalog

Le worktree `Vole-Papillon-Damour-catalog-search-loader-centered` réserve désormais une zone
de `150px` sous l'en-tête de la section « Pas encore dans la bourse aux livres » et y centre le
loader de recherche bibliographique. Le test du composant vérifie le centrage CSS ; le reste du
parcours de recherche et les états d'erreur restent inchangés. La branche est poussée après la
validation finale et la PR [#160](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/160) est ouverte.

### État actualisé — 2026-09-12 — incident 500 de la liste de recherche Catalog

Après le déploiement du commit `0443c5d` contenant les métadonnées bibliographiques des
suivis, `GET /catalog/me/watchlist` renvoie `500` dans l'environnement DEV. Les exécutions
GitHub `34717607127` et `34718378378` ont bien livré l'image, mais ont laissé l'étape
« Apply the EF Core migrations before rollout » à l'état `skipped`, car l'entrée manuelle
`run_migrations` avait `default: false`. L'API déployée ne migre volontairement pas sa base
au démarrage ; les colonnes `Title`, `Authors`, `Publisher` et `PublicationYear` de
`WatchlistItem` peuvent donc manquer dans Azure SQL, ce qui explique le 500.

Le worktree `Vole-Papillon-Damour-api-migration-guard` rend `run_migrations` vrai par défaut
dans `API - deploy` et `Books runtime - deploy`, tout en conservant l'option explicite de
désactivation pour un rollout strictement applicatif. Ce changement ne lance aucune action
Azure. La restauration immédiate reste à faire depuis GitHub : relancer `API - deploy` sur
`main` avec `run_migrations=true`, puis vérifier la route authentifiée et les logs de l'API.

Validation locale : contrôle statique du diff YAML et `git diff --check` ; aucun code
exécutable n'a changé et aucune base ni ressource Azure n'a été modifiée depuis ce worktree.
La [PR #157](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/157) est ouverte pour
relecture.

### État actualisé — 2026-09-12 — couverture des suivis Catalog

Depuis `origin/main` fraîchement récupéré dans le worktree
`Vole-Papillon-Damour-watchlist-cover`, la recherche et la fiche livre transmettent aussi
la couverture de la référence externe lorsqu'un membre suit un Work ou une Edition. Le
backend la valide comme URL HTTPS, la conserve comme snapshot optionnel de
`WatchlistItem.CoverUrl` et la restitue dans `GET /catalog/me/watchlist`. La liste du compte
utilise ce snapshot quand aucune fiche locale ou couverture live n'est encore disponible ;
les anciennes lignes restent compatibles et gardent leur placeholder.

La migration `20260912214304_AddWatchlistItemCoverUrl` est générée. Les tests ciblés
Watchlist et Catalog sont verts, ainsi que les 183 tests Catalog, les 426 tests backend,
les builds API/solution/Catalog, `graphify update .` et `git diff --check`. Le shell
déconnecté a été contrôlé sur desktop ; le parcours connecté avec compte Entra et API
joignable, ainsi que le contrôle mobile authentifié, restent des vérifications distantes.
La branche est rebasée sur `origin/main`, poussée et proposée dans la [PR
#159](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/159). Aucun déploiement ni
changement Azure, Entra, compte ou base distante n'a été effectué.

### État actualisé — 2026-09-12 — métadonnées des cartes de liste Catalog

Depuis `origin/main` fraîchement récupéré dans le worktree
`Vole-Papillon-Damour-watchlist-book-metadata`, la liste de recherche du compte Catalog
affiche maintenant le titre bibliographique comme libellé principal, avec ISBN compact,
auteur et éditeur. Les suivis ajoutés depuis la recherche ou la fiche livre transmettent et
conservent ces métadonnées dans `WatchlistItem`; le GET les restitue lorsqu'aucune fiche
locale n'est encore arrivée au catalogue. La phrase d'alerte répétée a été retirée de la
carte et le titre de page a été réduit.

Validation locale : TDD rouge puis vert, 423 tests backend, 178 tests ChromeHeadless Catalog,
build API, build Catalog SSR/navigateur, migration EF et `git diff --check` passent. Le shell
Catalog signé-out a été contrôlé dans Chrome sur le worktree local ; le smoke connecté avec
un compte Entra et une API joignable reste à faire, ainsi que la vérification responsive
mobile du parcours authentifié. Les anciennes lignes de liste sans snapshot de métadonnées
conservent leur repli ISBN. Aucun déploiement ni merge n'a été effectué ; la PR
[#155](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/155) est ouverte pour
relecture.

### État actualisé — 2026-09-12 — gestion fiche par fiche de l'inventaire Catalog

Depuis `origin/main` fraîchement récupéré dans le worktree
`Vole-Papillon-Damour-inventory-admin`, la page `/administration` du Catalog remplace
l'ancien écran de remise à plat par un espace Inventaire centré sur les fiches. Toutes les
fiches administratives sont listées avec recherche et pagination ; la quantité disponible
peut être augmentée ou diminuée par une correction confirmée et motivée, tandis que la
quantité annoncée reste séparée. Une fiche peut être préparée depuis un ISBN normalisé ou
une recherche bibliographique externe, puis ajoutée après vérification de la notice.

Validation locale : TDD rouge puis vert, 24 tests ciblés de l'administration Catalog, 174
tests ChromeHeadless Catalog, build SSR/navigateur, `python -m graphify update .` et
`git diff --check`. Le shell desktop local a été contrôlé dans Chrome ; le smoke connecté
avec un compte Entra Administration et une API joignable reste à faire pour vérifier les
parcours métier réels. Aucun déploiement ni merge n'a été effectué. La PR
[#151](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/151) est ouverte pour
relecture.

### État actualisé — 2026-09-12 — statistiques d'administration Catalog

Depuis `origin/main` fraîchement récupéré dans le worktree
`Vole-Papillon-Damour-backoffice-statistics-section`, cette tranche ajoute l'entrée latérale
`Statistiques` dans `src/Catalog`, avec les onglets `Statistiques par bourse` et
`Statistiques des bénévoles`. Un endpoint Administration unique,
`GET /books/admin/volunteers/stats`, agrège les sessions, mouvements, ventes nettes,
contributions, activité mensuelle, renouvellement et genres dominants ; aucune migration ni
modification Azure/Entra n'est nécessaire. Le sous-onglet qualité des données et l'écran 4C
de la maquette sont volontairement exclus.

Validation locale : les quatre suites backend passent (Application 209, API 23, Infrastructure
97 et Domain 92 tests), les 176 tests Catalog passent, ainsi que les builds API et Catalog.
Graphify a été mis à jour. Le build Catalog conserve l'avertissement de budget initial et le
budget de style du composant est à 51,21 kB pour 50 kB (sous le seuil d'erreur de 60 kB) ; les
avertissements de vulnérabilités NuGet/npm sont ceux des dépendances existantes. Le smoke
connecté avec un compte Administration et la vérification responsive finale restent à faire.
La branche de livraison est `feat/backoffice-statistics-section` ; aucun déploiement ni merge
n'a été effectué. La PR [#154](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/154)
est ouverte pour relecture.

### État actualisé — 2026-09-12 — statistiques privées des bénévoles

Depuis `origin/main` fraîchement récupéré dans le worktree
`Vole-Papillon-Damour-volunteer-statistics`, cette tranche implémente la vue « Mes stats »
de la maquette dans `src/Scan` et « Ma contribution » dans le compte Catalog. Le backend
expose `GET /scan/me/statistics`, protégé par `ScanVolunteer`, et reconstruit les chiffres
personnels depuis les sessions, mouvements, livres, bourses et alertes envoyées. Les durées
de caisse, cadences, rapprochements, liens lecteur et parts de recette restent explicitement
estimés ; aucune migration ni donnée Azure/Entra n'est touchée.

Validation locale après rebase : Application 207, Infrastructure 97, API 23, Scan
ChromeHeadless 178, Catalog ChromeHeadless 168, builds Scan/Catalog et API passants. Le warning
de budget initial Catalog reste celui du dépôt ; le build complet reste limité par le projet
Worker et sa résolution locale de `Azure.Functions.Sdk`. Le smoke connecté sur compte `Tri`,
`Caisse` et double rôle, ainsi que le recontrôle mobile post-déploiement, restent à faire.
La PR [#149](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/149) est ouverte ;
aucun déploiement ni merge n'a été effectué.

### État actualisé — 2026-09-12 — accueil et statistiques de l’app de scan

L’accueil authentifié de `src/Scan` présente maintenant ses deux actions secondaires dans
des cartes tactiles équilibrées : « Mes statistiques » utilise une icône de graphique en
barres, et « Changer d’utilisateur » conserve le parcours de déconnexion avec une icône
de changement de compte. Le texte complémentaire reste lisible sur les petits écrans.

La route privée `/statistiques` fixe désormais sa surface à la hauteur du viewport, la
clipse et laisse `.statistics-scroll` gérer le défilement vertical tactile. Le verrouillage
global de `html`, `body` et des écrans de scan n’est donc pas rouvert. Les régressions
ChromeHeadless couvrent les deux cartes, l’icône de statistiques et le défilement effectif
(`scrollHeight`/`scrollTop`). Les 186 tests Scan et le build de production passent ; le
contrôle authentifié sur appareil réel/navigateur reste à faire. Aucun déploiement n’a été
effectué. La PR [#152](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/152) est
ouverte pour relecture.

### État actualisé — 2026-09-12 — alerte de conservation hors ligne du Scan

Depuis `origin/main` dans le worktree
`Vole-Papillon-Damour-fix-scan-storage-alert`, l’alerte de capacité de stockage du Scan
explique désormais qu’il s’agit d’une autorisation du navigateur, et non d’un échec de
synchronisation. La modal ne répète plus le même message : elle propose une demande explicite
de protection des données hors ligne, tandis que le réessai de synchronisation n’apparaît que
lorsqu’un envoi ou une erreur de synchronisation le justifie. L’alerte de capacité est masquée
sur les écrans de choix (`home` et `session-mode`), avant le scan opératoire.

Validation locale : TDD rouge puis vert, 184 tests Scan ChromeHeadless, build de production et
`graphify update .` passent. Le shell local a été vérifié dans Chrome ; la vérification
responsive/appareil réel avec une session bénévole reste à faire, car aucune connexion n’a été
automatisée. Aucun déploiement ni changement Azure, Entra, compte ou API publique n’a été effectué.
La PR [#150](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/150) est ouverte ; aucun
déploiement ni merge n’a été effectué.

### État actualisé — 2026-09-11 — toasts de validation de l'administration Catalog

Depuis `origin/main` dans le worktree `Vole-Papillon-Damour-site-validation-toasts`, les
confirmations et erreurs de validation de l'administration Catalog sont regroupées dans un
toast fixe, accessible et fermable. Il reste au-dessus du flux de page, se repositionne sous
le header sur mobile et ne permet plus à un ancien succès de rester affiché avec une erreur de
validation ; les messages de chargement et les états contextuels restent dans le contenu.

Validation : TDD rouge puis vert, 165 tests Catalog ChromeHeadless, build SSR/navigateur avec
l'avertissement de budget initial connu, `graphify update .` et `git diff --check`. Le smoke
manuel avec un compte administrateur reste à refaire ; aucun déploiement ni changement Azure,
Entra, compte ou API publique n'a été effectué. La PR [#146](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/146)
est ouverte ; aucun déploiement n'a été effectué.

### État actualisé — 2026-09-11 — catalogue de loaders Website / Catalog / Scan

Depuis `origin/main` fraîchement récupéré dans le worktree
`Vole-Papillon-Damour-loader-system`, le catalogue des loaders issu de l'artefact de design
est mutualisé dans `src/SharedUi`. Les écrans 1a à 2d sont disponibles sous forme de variantes
typées : progression de page, vol plein écran, carrés, skeleton grille/liste, anneau, traversée
de page, groupe de papillons, progression déterminée et variante compacte. Website emploie la
ligne pendant les changements de route et les skeletons pour les actualités/rendez-vous.
Catalog emploie la traversée pour les navigations, les carrés à la recherche, les skeletons pour
les listes, les papillons pendant la recherche bibliographique et les variantes compacte/anneau
pour les fiches, le compte et les actions.

Dans Scan, l'écran 1b (`flight`) est volontairement rendu par le shell uniquement lorsque
l'état d'authentification est `checking` : il apparaît donc à l'arrivée sur l'application, avant
que la surface de connexion ne soit affichée, sans temporisation artificielle. Les recherches
du scanner réutilisent le loader 2b. Le loader 2c reste prêt pour une opération dont le client
connaîtra réellement le pourcentage ; aucun flux actuel n'en fabrique un.

Validation locale : test TDD rouge puis vert pour le shell Scan et le composant partagé, 75 tests
Website, 165 tests Catalog, 175 tests Scan ChromeHeadless, les trois builds de production,
`graphify update .` et `git diff --check`. Les commandes ont été lancées séquentiellement car le
le lien `src/SharedUi/node_modules` est partagé entre les applications. `rtk` n'est pas installé
sur cette machine ; les commandes équivalentes directes ont été utilisées. La PR
[#147](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/147) est ouverte, aucun
déploiement ni changement Azure, Entra, compte ou API publique n'a été effectué.

### État actualisé — 2026-09-11 — noms séparés Entra dans le Catalog

Le formulaire public collecte maintenant `givenName` et `surname`, et non plus
`displayName`. Le Catalog reconstruit le libellé de compte avec les claims
`given_name`/`family_name` (ou `givenName`/`surname`) ; il ignore un claim `name` égal à
`unknown` et retombe ensuite sur le nom lisible puis l'adresse de connexion. Le même
profil séparé est extrait par l'API et transmis à la projection membre pour les routes
watchlist et scan. `Configure-EntraApps.ps1` ajoute les claims optionnels aux jetons
Catalog/API sans écraser les autres claims déjà configurés. L'API synchronise aussi
`displayName` vers Entra avec `givenName + surname` lors de l'utilisation d'un compte ;
`Sync-EntraDisplayNames.ps1` permet de rattraper les comptes déjà créés avec `unknown`.

Validation : 368 tests backend sur la solution, 160 tests Catalog ChromeHeadless, build
backend et build Catalog SSR/navigateur, parse PowerShell, 4 tests Pester du script de
migration, 5 tests Pester du user flow et 9 tests Pester du branding ; `git diff --check`
et `graphify update .` passent. Aucun tenant, compte, secret ou déploiement n'a
été modifié.

### État actualisé — 2026-09-11 — badge administrateur du header Catalog

Depuis `origin/main` dans le worktree `Vole-Papillon-Damour-admin-header-link`, le header
Catalog ne duplique plus l'accès `Espace administrateur` dans la navigation desktop ou le
drawer mobile. Le tag `Administration` devient le lien unique vers `/administration` et
partage la hauteur de contrôle de `42px` avec le bouton de compte, avec des états hover/focus
accessibles.

Validation : test TDD rouge puis vert, 160 tests Catalog ChromeHeadless, build SSR/navigateur
avec l'avertissement de budget initial connu, `graphify update .` et `git diff --check`.
La PR [#141](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/141) est ouverte ; aucun
déploiement ni changement Azure, Entra, compte ou API publique n'a été effectué.

### État actualisé — 2026-09-11 — suivi du titre au-dessus des éditions Catalog

Depuis `origin/main` fraîchement récupéré dans le worktree
`Vole-Papillon-Damour-book-search-follow-ui`, la recherche Catalog place désormais l'action
« Suivre toutes les éditions » dans un callout au-dessus de la liste lorsqu'un même `workId`
est partagé par les références affichées. Le texte explique le choix entre le suivi de toute
l'œuvre et celui d'une édition précise ; les cartes ne gardent que « Suivre cette édition ».
Quand la recherche externe ne renvoie rien, aucun CTA d'œuvre n'est proposé. Les références
ayant la même œuvre mais des ISBN différents reçoivent aussi des clés de suivi Angular
distinctes.

Validation : test rouge puis vert, 12 tests ciblés et 152 tests Catalog ChromeHeadless, build
SSR/production (avertissement de budget initial connu), `graphify update .`, `git diff --check`
et smoke Chrome local desktop avec deux références mockées puis une recherche vide. L'émulation
mobile exacte n'était pas disponible dans la session ; les règles responsive existantes restent
à recontrôler sur appareil ou viewport mobile avant mise en production. La PR
[#138](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/138) est ouverte ; aucun
déploiement ni changement Azure, Entra ou API publique n'a été effectué.

### État actualisé — 2026-09-11 — résolution des conflits de la PR #134

Depuis le worktree `Vole-Papillon-Damour-pr134-conflicts`, la branche de livraison a intégré
`feat/catalog-session-and-search-polish` à `origin/main` (`3a96844`). La résolution conserve
les corrections de l’espace administrateur Catalog présentes dans `main`, ainsi que la
reconnexion automatique, le suivi direct œuvre/édition et les ajustements visuels de la PR
[#134](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/134). Les deux régressions
de recherche — le sélecteur de tri et les traits de section — sont couvertes dans le spec
fusionné.

Validation locale : `npm ci`, 150 tests Catalog ChromeHeadless, build de production
(766,68 kB initiaux pour un budget de 500 kB — avertissement connu), `graphify update .` et
`git diff --check`. Les workflows CI GitHub n’ont pas été attendus ; aucun déploiement n’a
été effectué.

### État actualisé — 2026-09-11 — corrections de l’espace administrateur Catalog

La branche `fix/backoffice-admin-catalog-corrections` corrige les retours sur `src/Catalog`.
Les titres « Tableau de bord » et « Bénévoles » restent maintenant alignés à gauche comme
les autres vues. Les périodes du tableau de bord sont devenues interactives — `30 derniers
jours`, `3 derniers mois` et `Année` — et rechargent `/books/admin/overview` avec des bornes
UTC typées ; `Année` correspond aux douze derniers mois. Le badge « Sessions de scan » reprend
la même règle que « Encore corrigeables » (alertes encore en attente sur une session non
annulée). Les projections de session affichent le prénom et le nom du bénévole ; si le profil
historique ne contient aucun nom, l’interface affiche un libellé neutre plutôt que l’e-mail.

La requête `/books/admin/fairs` filtre désormais le type Books via le convertisseur EF de la
valeur objet et garde le tri de date côté application pour rester compatible avec le provider
SQLite de test ; les statistiques par bourse utilisent la même stratégie pour les bourses
précédentes. Les erreurs de transport/JSON du répertoire Entra sont transformées en erreur
`503 Service Unavailable`, et les collections Graph omises sont traitées comme vides. Le
déploiement doit néanmoins charger la configuration Graph réelle. Enfin, le tri de
`Catalogue par genre` conserve un `<select>` accessible mais reçoit un habillage Catalog
personnalisé, et l’icône Paramètres de la sidebar a été remplacée par un tracé SVG équilibré.

Validation : Domain `86`, Application `183`, Infrastructure `74`, API `16` tests ; `147`
tests Catalog ChromeHeadless ; build `src/Backend/Vole_Papillon_Damour.slnx` et build
production Catalog passants. Le contrôle Chrome local à 1280 px et 390 px couvre le catalogue
public et la shell d’administration non authentifiée ; le tableau de bord authentifié et
les réponses API avec données réelles n’ont pas été exercés sans identifiants. Les avertissements
NuGet `NU1903` et le budget initial Angular restent ceux du dépôt. Aucun déploiement ni smoke
Azure n’a été effectué ; après merge, déployer API/Catalog, appliquer la migration Books via le
workflow runtime avec `run_migrations=true` si nécessaire, puis vérifier les secrets Graph et
les deux endpoints administratifs.

### État actualisé — 2026-09-11 — reconnexion Catalog et suivi direct

Dans le worktree `Vole-Papillon-Damour-catalog-polish`, le shell navigateur du Catalog initialise
désormais le service MSAL dès l'arrivée côté client. Le cache de compte actif est donc restauré
automatiquement : un membre ou un administrateur déjà connu voit son nom et ses affordances sans
devoir cliquer sur « Me connecter ». L'initialisation reste SSR-safe, idempotente et tolère une
panne de configuration sans rendre le catalogue public indisponible.

Le header garde une largeur stable entre les comptes connectés simples et administrateurs ; les
cartes « Arrivés cette semaine » utilisent des tags de disponibilité colorés inspirés de la
maquette. La section `Parcourir — Par genres`, déjà présente après `Livres rares` dans la base
fraîche, est conservée. Dans la recherche, « Disponibilité » respire davantage, les deux traits
de section reprennent le gradient bleu → orange habituel, et « Pas encore dans la bourse aux
livres » remplace la modale de choix par des actions inline : suivi de toute l'œuvre quand une
référence unique le permet, suivi d'une édition précise sous chaque référence, avec reprise
directe après la connexion.

La PR [#134](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/134) est ouverte pour
relecture ; elle n'est pas fusionnée.

Validation locale : 147 tests Catalog ChromeHeadless, build de production (764,65 kB initiaux
pour un budget de 500 kB — avertissement connu), `git diff --check`, `graphify update .`
(4 309 nœuds, 7 343 liens) et contrôle Chrome local du shell mobile et de la recherche. L'API
locale n'étant pas démarrée, les cartes alimentées par les données et le parcours authentifié
restent à vérifier en smoke connecté après déploiement. Aucun déploiement n'a été effectué.

### État actualisé — 2026-09-11 — résolution des conflits de la PR #129

La PR [#129](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/129) a été
réconciliée avec `origin/main` (`b359829`) depuis le worktree
`Vole-Papillon-Damour-pr129-conflicts`. La résolution conserve les changements d'administration
et de Scan présents dans `main`, ainsi que les sections « Par genres », « Avec un compte » et
la carte compacte `home` de l'accueil Catalog. Le composant partagé `BookCardComponent` garde
désormais explicitement ses variantes `default`/`grid`, `list` (résultats avec métadonnées et
disponibilité) et `home` (accueil), avec le placeholder de couverture sans image.

Validation : `npm ci`, 139 tests Catalog, build de production, `graphify update .` (4 307 nœuds,
7 330 liens), requête Graphify `BookCard`, `git diff --check`, et contrôles Chrome locaux à
1280 px et 390 px sans débordement horizontal. L'API locale a renvoyé l'état indisponible
pendant le contrôle visuel, donc les cartes alimentées par les données ont été vérifiées par
les tests plutôt que par un rendu avec données. L'avertissement connu de budget initial Angular
reste présent (771,40 kB pour un budget de 500 kB). Aucun déploiement ni smoke public n'a été
effectué ; la PR reste ouverte pour relecture.

### État actualisé — 2026-09-11 — synchronisation automatique et hiérarchie d’état Scan

Dans `src/Scan`, le shell authentifié ne rend plus l’ancien en-tête global « Retour / Bourse aux
livres », ni le panneau de synchronisation au-dessus du trait multicolore. La synchronisation
reste automatique à l’arrivée après l’initialisation locale et l’autorisation du compte, puis à
la reconnexion et sur le cycle périodique existant. Une réussite affiche seulement le toast
éphémère « Synchronisation réussie ».

Les échecs et états nécessitant une intervention sont regroupés dans `scan-status-bar` sous
l’en-tête de mode et, lorsqu’il existe, sous la barre de session bénévole. La ligne compacte
affiche les tags `(hors connexion)` et `(action à faire)` puis ouvre une modal d’état avec les
actions disponibles : réessai, reprise de session, retour au tri ou ouverture des reprises.
Les détails critiques restent accessibles dans cette modal ; aucun nouveau stockage ou contrat
API n’est introduit. La PR [#127](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/127) est ouverte ; le smoke connecté de production reste à faire après revue.

### État actualisé — 2026-09-11 — sections de l'accueil Catalog

Depuis `origin/main` fraîchement récupéré dans le worktree
`Vole-Papillon-Damour-catalog-home-sections`, la page d'accueil du Catalog conserve son
header actuel mais reprend les blocs utiles de la maquette : « Parcourir — Par genres » et
« Avec un compte — Suivez un livre, on vous prévient quand il arrive. » sont placés après
« Livres rares », et « Votre sélection » est supprimé. Les livres de « Arrivés cette
semaine » utilisent une variante compacte des cartes de la maquette ; les cartes rares
conservent leur rendu existant et le placeholder de couverture reste utilisé sans image.

Validation : tests TDD rouge puis vert, 19 tests ciblés et 128 tests Catalog complets, build
de production, `graphify update .`, et contrôles Chrome locaux à 1280 px et 390×844 avec
API mockée sans débordement. L'API publique a renvoyé `503` pendant le contrôle ; aucun
déploiement ni smoke public n'a été effectué. La branche `feat/catalog-home-sections` est
poussée et la PR [#129](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/129) est
ouverte.

### État actualisé — 2026-09-10 — formulation du film de Maxence

Depuis `origin/main` après la fusion de la PR [#124](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/124),
la description du film « Vole, Papillon d’amour » devient « Le film qui raconte le combat
de Maxence. » dans la vidéothèque Website. La description du clip avec Michael Jones et le
reste de la navigation restent inchangés.

Validation : test rouge puis vert, 74 tests ChromeHeadless Website, build SSR/prérendu de
25 routes, Graphify et smoke Chrome local desktop/mobile (390×844) sans débordement. Les
avertissements de budget Angular et de dépendances CommonJS restent ceux du projet ; aucun
déploiement ni smoke de production n’a été effectué. La PR [#126](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/126)
est ouverte.

### État actualisé — 2026-09-10 — libellés de la galerie Website

Depuis `origin/main` fraîchement récupéré dans le worktree `fix/website-gallery-labels`, les
deux descriptions vidéo de `/association/photos` sont corrigées : le film « Vole, Papillon
d’amour » est présenté comme le combat de Maxence, et « Le clip » mentionne la chanson et
la participation de Michael Jones. L’entrée du menu, le pied de page, le fil d’Ariane, le
titre de page et les libellés de galerie utilisent désormais « Photos et vidéothèque ».

Validation : 74 tests ChromeHeadless Website, build SSR/prérendu de 25 routes, Graphify et
smoke Chrome local desktop/mobile (390×844) sans débordement. Les avertissements de budget
Angular et de dépendances CommonJS restent ceux du projet ; aucun déploiement ni smoke de
production n’a été effectué. La PR [#124](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/124)
a été fusionnée dans `origin/main`.

### État actualisé — 2026-09-10 — alertes et mise en page de l’app de scan

Sur téléphone, le bandeau « Mode dégradé » était rendu à côté de l’écran au lieu d’être
au-dessus (le conteneur `.scan-shell` était une rangée), et l’aperçu caméra, `position:
fixed` calé à `top: 92px`, recouvrait le panneau de synchronisation. Les deux sont
corrigés : un conteneur colonne `.scan-viewport` empile les alertes au-dessus de l’écran,
et l’aperçu se cale désormais sur un emplacement réservé dans le flux, mesuré à chaque
cycle de rendu puis rogné par ses conteneurs, si bien qu’il rétrécit au lieu de masquer
quoi que ce soit — 367 px sans alerte, 140 px dans le pire empilement, jamais par-dessus
la barre d’actions.

Les quatre canaux d’alerte qui pouvaient s’empiler sont regroupés dans un rail unique et
classés : `critical` (gestes orphelins, quarantaine, écriture locale échouée, IndexedDB
absent, décision manquante avant clôture) et `warning` (mode dégradé, catalogue non
synchronisé, persistance non garantie) restent dépliés ; les `info` (hors ligne, file en
attente, ré-essais automatiques) sont repliés derrière une pastille dépliable. Le rail est
plafonné à `38dvh`. Le panneau de synchronisation redevient une ligne compacte. Au
passage, `storageError` mélangeait la capacité du navigateur (fait durable, désormais
dérivé de `persistenceStatus`) et l’échec de la dernière écriture (transitoire, désormais
remis à zéro à chaque scan).

Côté barre d’actions : « Saisir un code », « Photo » et « Galerie » tiennent sur une ligne,
la galerie étant un second `input file` sans `capture` ; un retour vers le menu apparaît
tant que la session n’a rien trié ; l’écran de choix de mode reçoit lui aussi un retour.
Code mort supprimé (`.offline-strip` et ce que ce remaniement a rendu inutile) — un
contrôle croisé templates/TS ne trouve plus aucune classe morte.

Les 141 tests ChromeHeadless, le build Scan, Graphify et une vérification navigateur en
360×740 passent. Aucun déploiement ni contrôle de production n’a été effectué. La PR
[#121](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/121) est ouverte.

### État actualisé — 2026-09-10 — catalogue des albums photos Website

La PR [#119](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/119), sur la
branche `feat/website-photo-albums`, remplace la modal de la galerie par des pages
d’albums accessibles sous `/association/photos/:albumSlug`, avec un retour vers la liste.
Le catalogue est séparé entre 23 albums de la vie de Maxence (un par année de 2004 à
2026) et trois albums événements (bourse aux livres, célébrités, anniversaire des 20 ans).
Les trois dossiers 2005 sont regroupés dans un album de 94 photos ; les chapitres existants
de `/maxence/histoire` (2004–2016) proposent leur album correspondant, sans lien ajouté
pour les années sans chapitre. Les fichiers transmis ont été copiés dans le Website : 612
photos Maxence et 103 photos événements, soit 715 images (~379 MB). Les 72 tests
ChromeHeadless, le build SSR/prérendu, Graphify et un smoke navigateur desktop local
passent ; l’émulation mobile exacte n’était pas disponible dans la session navigateur et
aucun déploiement ni smoke de production n’a été effectué. Le build conserve ses
avertissements existants de budget Angular, styles et dépendances CommonJS.
### État actualisé — 2026-09-10 — enrichissement des genres bibliographiques

Depuis `origin/main` fraîchement récupéré dans le worktree `catalog-genre-enrichment`, le
pipeline de métadonnées transporte désormais le genre depuis les notices BnF (UNIMARC),
Open Library (`subject`) et Google Books (`categories`). Le resolver conserve la priorité
BnF puis complète les champs manquants avec Open Library et Google Books. Le Worker active
le backfill des livres déjà résolus sans genre, par lots de 50 et avec un délai de 30 jours
entre deux tentatives ; les champs marqués manuellement restent protégés. Aucun changement
de schéma n'est requis : `Books.Genre` existait déjà.

Validation locale : Domain `84`, Application `174`, Infrastructure `73`, API `14` tests
passants, build `src/Backend/Vole_Papillon_Damour.slnx` passant et Graphify mis à jour.
Les avertissements de vulnérabilités NuGet existants (`Microsoft.OpenApi` et
`SQLitePCLRaw.lib.e_sqlite3`) restent présents. Aucun déploiement ni test manuel en production
n'a été effectué ; la PR [#123](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/123) est ouverte.

### État actualisé — 2026-09-10 — retour OAuth de l'inscription Catalog

Depuis `origin/main` fraîchement récupéré dans le worktree `fix/account-registration-button`,
le shell racine du Catalog détecte un retour MSAL `code`/`error` et initialise le service
d'authentification avant que le retour `redirectStartPage` vers `/compte` soit perdu. Le
chargement reste différé pour les visiteurs anonymes. La régression est couverte par le
test AppComponent ; les 122 tests ChromeHeadless et le build SSR/navigateur passent avec
l'avertissement de budget initial connu. Aucun déploiement, compte ou changement Entra n'a
été effectué ; la PR et le retest public restent à faire.

### État actualisé — 2026-09-10 — ajustements du header Catalog

La branche `fix/catalog-upcoming-dates-mobile-ui` recompose les cartes de la section
« Toutes les prochaines dates » de `/prochaines-dates` : date et titre restent groupés,
les horaires et adresses forment un bloc de métadonnées lisible, les actions deviennent
des contrôles tactiles explicites et les titres longs ne sont plus tronqués. Sous 700 px,
la carte s'empile avec deux actions côte à côte quand la largeur le permet, puis les
empile à 320 px ; les paliers tablette et desktop conservent une présentation dense.

Validation : 121 tests ChromeHeadless Catalog, build SSR/navigateur avec l'avertissement de
budget initial connu, `graphify update .`, et contrôles navigateur locaux à 320, 390, 768
et 1280 px avec une API d'événements mockée. L'API publique a répondu `503` pendant le
contrôle live ; aucun déploiement ni changement hors dépôt n'a été effectué. La PR
[#120](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/120) est ouverte.

### État actualisé — 2026-09-10 — galerie Website et fichiers média manquants

La PR [#114](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/114) est maintenant
fusionnée dans `origin/main`. La branche `fix/website-full-photo-albums` conserve les six
cartes du catalogue et leur boîte de dialogue accessible, mais indique explicitement
qu’une carte n’ouvre qu’une sélection lorsque ses fichiers originaux ne sont pas importés.
Le dépôt ne contient actuellement que les trois visuels de prévisualisation de l’album
2004–2010, pas ses 231 photos complètes ; les fichiers source devront être fournis pour
ouvrir cet album en entier. La grille vidéo utilise des cartes étendues à la hauteur de
leur ligne, avec un bloc texte flexible, et conserve le cadre média 16:9 avec
`object-contain`. Les 70 tests ChromeHeadless, le build Website, Graphify et un smoke
navigateur desktop local passent ; l’émulation mobile et la production restent à vérifier.
La PR [#115](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/115) est ouverte.

### État actualisé — 2026-09-09 — galerie familiale, vidéos et récits éditoriaux

La branche `feat/media-gallery-and-content` rassemble les contenus transmis par les mails non lus de Famille Drevet : six albums photo (dont la bourse aux livres simplifiée), quatorze vidéos accessibles depuis la nouvelle vidéothèque `/association/photos`, la suite du récit scolaire jusqu'à 2026 et la page de greffe réécrite autour des deux histoires de greffe. Les archives de téléchargement ont été nettoyées du worktree ; seuls les visuels sélectionnés et les vidéos destinées au site restent dans `src/Website/public/`. Les 67 tests ChromeHeadless, le build Website et le smoke test navigateur local passent. Aucun déploiement ni vérification de production n'a été effectué ; la branche est synchronisée avec `origin/main` et la PR #112 est ouverte.

### État actualisé — 2026-09-09 — carte et agenda des prochaines bourses

La branche `feat/upcoming-bourses-card` améliore `/prochaines-dates` dans `src/Catalog` :
la carte de la prochaine édition est plus lisible, ses icônes réutilisent les assets du
Website, la carte Google Maps reprend l’URL qui fonctionne sur le Website après un
consentement dédié, et un lien externe reste disponible sans accord. La page affiche aussi
toutes les futures bourses aux livres issues de la collection publique `/asso-events`, sous
la carte mise en avant. La PR [#110](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/110) est ouverte ; aucun déploiement n’a été effectué.

### État actualisé — 2026-09-08 — audit catalogue/Scanette, lot 1

Depuis `origin/main`, la branche `fix/catalogue-scan-lot1` corrige les sept anomalies
du lot 1 : propriété des sessions, reprise et horodatage hors ligne, filigrane du delta,
purge au changement d'utilisateur et consentement/robustesse du Catalog. Les migrations
de base n'ont pas été modifiées : le filigrane API-07 utilise la `rowversion` déjà
présente sur `Book`. Les validations locales sont vertes ; le retest physique hors ligne,
la validation RGPD et l'arbitrage du contrat de filigrane restent à faire avant mise en
production.

### État actualisé — 2026-09-08 — déploiement et référencement du Catalogue

La PR [#94](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/94) est fusionnée
dans `main` au commit `e232d0f`. Les deux lancements `Catalog - deploy`
`34165470413` et `34165490064` sont réussis ; les variables publiques dédiées
`CATALOG_GOOGLE_ANALYTICS_MEASUREMENT_ID` et `CLARITY_PROJECT_ID` sont présentes dans
l’environnement `development`, tandis que la variable GA4 du Website est conservée.

Le smoke HTTPS du 2026-09-08 renvoie `200` sur les cinq routes légales, `robots.txt` et
`sitemap.xml`. Dans un navigateur neuf, la bannière s’affiche sans charger Clarity ou GA4 ;
le choix personnalisé charge exactement Clarity `yerabb7gnt` et GA4 `G-GBHC67EGGF`, puis le
lien « Gérer les cookies » permet de retirer le choix sans erreur console. Le sitemap
`https://livres.volepapillondamour.fr/sitemap.xml` est maintenant soumis dans la propriété
de domaine Search Console `volepapillondamour.fr`, avec l’état « Opération effectuée » et
3 pages découvertes. Les tableaux Clarity/GA4 et le prochain crawl Search Console restent
à observer après leur délai de traitement.

### État actualisé — 2026-09-07 — footer dédié au Catalog

Dans `src/Catalog`, le footer ne reprend plus les rubriques éditoriales du Website
(`Maxence`, galerie, presse et contact). Il présente désormais les parcours propres au
catalogue — recherche, genres, prochaines dates et liste de recherche — ainsi que le
renvoi vers le site de l'association et les deux pages légales locales. Le message de
confidentialité et la grille responsive suivent la maquette Catalog.

Validation locale : 87 tests ChromeHeadless Catalog, build SSR/navigateur avec
l'avertissement de budget initial connu, et contrôles Chrome à 1905 px et 390 px. La PR
et le déploiement restent à faire.

### État actualisé — 2026-09-07 — branding External ID appliqué

Le contrôle du Catalog public après le merge de la PR précédente avait confirmé que la
redirection d'inscription et la langue française fonctionnaient, mais que les écrans
restaient sur le rendu neutre blanc d'External ID. Graph a montré que le tenant CIAM ne
possédait pas encore de ressource de branding ; le script lisait les localisations trop tôt
et les erreurs des cmdlets de flux n'étaient pas bloquantes.

La branche `fix/entra-branding-initialization` traite le tenant neuf, utilise la localisation
External ID `0` pour le branding par défaut et les flux CSS, et rend chaque écriture Graph
bloquante. Pester `Configure-EntraBranding.Tests.ps1` passe avec 6 tests. L'exécution réelle
retourne `localization-updated, default-updated, default-css-updated,
localization-css-updated`; Graph sert le même CSS de 2636 octets sur `0` et `fr-FR`.

Le smoke navigateur du Catalog montre désormais le fond bleu pâle, la carte et la typographie
personnalisés, les textes français et la mention de sécurité du catalogue sur l'inscription
comme sur la connexion. Aucun mot de passe ni compte de test n'a été saisi ou créé. Le
redéploiement Catalog `34162378838` est terminé avec succès ; le parcours public a été
recontrôlé après ce déploiement.

### État actualisé — 2026-09-08 — V2 visuelle du branding External ID

La V2 du branding hébergé est préparée sur `feat/entra-branding-site-theme`. Le CSS reprend
le thème Catalog bleu/orange avec fond dégradé, carte arrondie, boutons orange, états de
focus/erreur, footer sombre et règle mobile ; l'image `papillon_without_back.png` est
téléversée comme fond External ID sur les localisations `0` et `fr-FR`. Le script accepte
désormais `-BackgroundImagePath` et limite les images à 300 KB.

Validation locale : Pester `Configure-EntraBranding.Tests.ps1` — 8/8, analyse syntaxique
PowerShell réussie et Graphify régénéré. L'application réelle au tenant
`b23c80b3-9776-4840-8255-fcbf3b3500fd` est terminée sur `0` et `fr-FR` avec les six actions
attendues, dont le CSS et l'image du papillon. Le smoke navigateur public confirme désormais
le rendu bleu/orange complet sur l'inscription et la connexion : fond dégradé, papillon visible,
carte arrondie, accent orange et textes français. Aucun mot de passe ni compte de test n'a été
saisi ou créé.

### État actualisé — 2026-09-08 — maquette 1a External ID

La variante 1a du branding hébergé est préparée sur
`feat/entra-branding-maquette-1a`. Elle remplace le grand fond bleu par un canvas bleu
papier, centre la carte d'authentification dans le wrapper External ID, reprend la ligne
supérieure Catalog, place le papillon à côté du titre et conserve les boutons, états de
focus/erreur et footer français. Le même thème s'applique à l'inscription et à la connexion.

Le script a été rejoué sur le tenant réel `b23c80b3-9776-4840-8255-fcbf3b3500fd` sur `0`
et `fr-FR`. Le CSS distant relu par Graph correspond au fichier local, avec les règles
responsive `100vw`/`box-sizing` ajoutées après un contrôle mobile. Le smoke desktop public
confirme l'inscription et la connexion avec la carte centrée ; aucun mot de passe ni compte
de test n'a été saisi ou créé. Le navigateur de contrôle a encore servi une ancienne feuille
mise en cache pour le dernier essai mobile ; une nouvelle session après propagation CDN reste
le contrôle manuel final.

### État actualisé — 2026-09-09 — détails visuels du branding External ID

La page hébergée reprend maintenant les derniers détails de la maquette 1a : les champs
ont un espace intérieur de `16px`, un décor de tranches de livres apparaît derrière la
carte et le grand papillon de chargement est supprimé. Le tenant conservait l'image papillon
comme `backgroundImage` ; l'endpoint Graph de suppression renvoie `405` sur ce tenant CIAM,
donc le script téléverse à présent `infra/entra/vpd-authentication-background.png`, un PNG
bleu clair neutre, sur `0` et `fr-FR`. Le wrapper External ID reste transparent pour laisser
ce fond éditorial apparaître derrière la carte, sans flash visuel.

Le correctif est porté par `fix/entra-branding-mockup-details`. Pester
`Configure-EntraBranding.Tests.ps1` passe avec 9 tests ; le formulaire n'a pas été soumis et
aucun compte ni mot de passe n'a été utilisé pendant le contrôle.

### État actualisé — 2026-09-07 — displayName et personnalisation du signup External ID

Le user flow public External ID a été exécuté par l'utilisateur après le merge de la
branche précédente. Le test de création a ensuite montré que `Florian Drevet` était
refusé par la validation `displayName` du formulaire hébergé, avec un message trop vague.
La nouvelle branche `feat/catalog-custom-signup` remplace cette expression régulière
fragile par une règle portable limitée à 256 caractères : `displayName` reste un attribut
texte facultatif, sans collecte de mot de passe par le Catalog ni l'API.

Le Catalog demande désormais `ui_locales=fr-FR` et `mkt=fr-FR` pour la connexion,
l'inscription et le renouvellement interactif de jeton. `infra/entra/Configure-EntraBranding.ps1`
crée ou met à jour la personnalisation `fr-FR`, publie le CSS aligné sur le design system
du Catalog et accepte en option un logo d'en-tête et un favicon PNG/JPEG. Le script est
idempotent, supporte `-WhatIf` et demande le rôle Graph de personnalisation de marque.

Cette solution conserve le parcours **browser-delegated** sécurisé, dont la page reste
hébergée par External ID mais n'affiche plus le style générique principal. Un formulaire
entièrement servi par le Catalog nécessiterait une décision séparée vers **Native
Authentication** (`@azure/msal-browser/custom-auth`) et un proxy CORS ; les custom policies
ne sont pas nécessaires pour ce besoin.

Validation locale : Pester `Configure-EntraBranding.Tests.ps1` — 4/4, Pester
`Configure-EntraUserFlow.Tests.ps1` — 5/5, Catalog — 84 tests ChromeHeadless et build
SSR/navigateur. Le build passe avec l'avertissement de budget initial existant ; aucun
changement de tenant n'a été effectué par cette branche.

Après le merge, appliquer d'abord `Configure-EntraUserFlow.ps1 -WhatIf`, puis le script
réel pour que la nouvelle validation portable prenne effet dans le flow déjà créé.
Exécuter ensuite `Configure-EntraBranding.ps1 -WhatIf`, puis le script réel avec un compte
disposant de `OrganizationalBranding.ReadWrite.All`. Enfin, lancer **Catalog - deploy** :
aucun déploiement API, BackOffice, Scanette, Worker ou base n'est requis pour ce périmètre.
### État actualisé — 2026-09-07 — feedback caméra Scanette

Dans `src/Scan`, les trois parcours de scan (`Trier`, `Caisse`, `Consultation`) affichent
maintenant « Scan détecté » avec un indicateur pendant la recherche locale et bibliographique.
La prévisualisation caméra est tactile/cliquable et demande une remise au point via les
contraintes `single-shot`/`continuous` quand le navigateur les expose ; sinon l'autofocus
natif reste actif. La permission et le flux caméra existants sont conservés.

Validation locale : 97 tests ChromeHeadless Scan, 4 tests bootstrap, builds production et
développement, et `graphify update .`. Le contrôle navigateur/appareil réel n'a pas pu être
fait : aucune surface navigateur CUA n'est disponible dans cette session et aucun appareil
avec caméra n'est connecté. Aucun déploiement n'a été effectué ; PR [#89](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/89) ouverte.
### État actualisé — 2026-09-07 — parcours Accueil / prochaines dates du Catalog

Dans `src/Catalog`, la racine `/` est maintenant l'onglet « Accueil » : elle rassemble le
hero de recherche, les livres récemment arrivés, les livres rares, les genres et un rappel
compact de la prochaine bourse aux livres avec sa date et ses horaires. « Les prochaines
dates » mène à `/prochaines-dates`, une page recentrée sur les informations complètes du
prochain rendez-vous, sans recherche, catégories ni liste d'autres dates. Le visuel du hero
est une composition CSS de livres. La PR [#87](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/87)
est ouverte ; 85 tests ChromeHeadless et le build Catalog passent, avec l'avertissement de
budget initial Angular déjà connu. Le déploiement et le contrôle sur l'URL publique restent
à faire.
### État actualisé — 2026-09-07 — diagnostic du temps de scan

Le socle Azure existant possède déjà six Application Insights reliés à `vpd-law-dev`,
avec instrumentation automatique .NET pour les requêtes HTTP entrantes, `HttpClient` et
SQL Client lorsque `APPLICATIONINSIGHTS_CONNECTION_STRING` est présent. En revanche, le
code ne distinguait pas le temps de la résolution bibliographique du temps de la
persistance d'un scan, et aucun nom de service API ni alerte de latence metadata n'était
déclaré explicitement.

La branche `feat/scan-observability` ajoute les spans `books.metadata.resolve`,
`books.metadata.provider` et `books.scan.persist`, les histogrammes de durée associés,
`OTEL_SERVICE_NAME=vpd-api`, la corrélation CORS du navigateur Scan et l'alerte Azure sur
`GET /books/{isbn13}/metadata` au-delà de trois secondes. Les identifiants ISBN, session et
geste restent uniquement sur les traces ; les métriques ne portent que des dimensions à
faible cardinalité (fournisseur et issue). Les requêtes Kusto sont dans
[`11-observabilite.md`](docs/bourse-aux-livres/technique/11-observabilite.md).

Validation locale : tests RED puis GREEN ciblés, suite backend complète, build API,
compilation Bicep et 90 tests/build Scan passent. Le build de la solution complète reste
bloqué par le SDK `Azure.Functions.Sdk` du Worker absent de l'environnement local, sans
rapport avec ce patch. `az account show` n'est pas authentifié sur cette machine ; l'état
Azure réel, le déploiement et la présence des nouvelles données dans le workspace restent
 donc à vérifier après la PR.

### État actualisé — 2026-09-07 — alignement du header Catalog

Dans `src/Catalog`, le bouton « Mon compte » est maintenant un frère du `nav` desktop :
le groupe de liens ne l’absorbe plus dans son calcul de largeur. Les liens et le bouton
partagent une hauteur de contrôle centrée de 42 px, et le seuil mobile passe à 1040 px pour
éviter le débordement sur les largeurs intermédiaires. Validation : 72 tests Catalog,
build SSR/navigateur avec l’avertissement de budget initial connu, et contrôle Chrome
lecture seule à 1200, 1041, 1040 et 390 px sans chevauchement ni débordement horizontal.
La PR et le déploiement restent à faire.

### État actualisé — 2026-09-07 — création de compte public External ID

La branche `fix/catalog-account-registration`, basée sur `origin/main` frais, ajoute
`infra/entra/Configure-EntraUserFlow.ps1`. Le script Graph v1.0 crée ou met à jour le
formulaire hébergé par Entra, l'associe uniquement à `vpd-catalog-dev`, et refuse de
remplacer silencieusement un flow déjà attaché à une autre application. Le Catalog
conserve son appel MSAL `prompt=create` et son retour vers `/compte` : aucun formulaire
de mot de passe n'est collecté par le site ou l'API.

Les tests Pester du script passent (4/4). Le script n'a pas encore été exécuté contre le
tenant réel : aucun compte, consentement, secret, déploiement ou ressource Entra n'a été
modifié dans cette session. Après la PR, exécuter d'abord le `-WhatIf`, puis le script
réel décrit dans `infra/entra/README.md`, et vérifier le parcours de création sur le
catalogue ainsi que l'absence d'inscription libre-service sur Scan/BackOffice/Caisse.

### État actualisé — 2026-09-07 — filtres de genres du catalogue

La branche `fix/catalogue-genre-filters` (PR [#84](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/84)) ajoute cinq genres mis en avant sur l'accueil du
Catalog (`Romans`, `Jeunesse`, `BD`, `Policier` et `Documentaires`) sous forme de cartes.
Chaque carte ouvre `/recherche?genre=...`; la page de recherche lance alors sa recherche
avec le genre sélectionné et conserve aussi le genre dans le filtre lorsque l'API ne renvoie
pas encore de liste de genres. Le sélecteur de l'accueil et celui de la recherche disposent
du même repli éditorial, tout en conservant les genres supplémentaires fournis par l'API.

Validation locale : 83 tests Catalog ChromeHeadless, build Angular SSR/navigateur et
contrôle responsive à 1280 px et 390 px. L'API catalogue locale était indisponible pendant
le smoke navigateur : les états vide/erreur ont été vérifiés, mais aucun résultat distant
n'est déclaré sain. La PR est ouverte ; aucun déploiement n'a été effectué.

### État actualisé — 2026-09-06 — gestion des comptes et rôles BackOffice

Le worktree `feat/backoffice-account-roles` ajoute l’onglet **Comptes et rôles** au
BackOffice : recherche paginée des comptes Entra, création avec mot de passe temporaire,
sélection des rôles `Tri`, `Caisse` et `Administration` (libellé « Administrateur »), et
modification des rôles compte par compte. L’API expose `GET/POST /accounts/admin` et
`PUT /accounts/admin/{externalId}/roles`, protégés par la policy `Administration`, avec
handlers CQRS et garde-fou empêchant un administrateur de retirer son propre rôle.

L’adaptateur Graph utilise l’application app-only existante pour créer les identités
locales du tenant External ID, lire les attributions et synchroniser les app roles. Le
script Entra demande désormais `User.ReadWrite.All`, `Application.Read.All` et
`AppRoleAssignment.ReadWrite.All`; Bicep transmet le domaine du tenant et l’AppClientId
de l’API. Aucun consentement Entra, secret, déploiement Azure ou compte réel n’a été
modifié dans cette session : ces contrôles restent à faire après la PR.

Validation locale : tests ciblés Application (5), Infrastructure (1), API (13),
BackOffice (17 ChromeHeadless + bootstrap), build BackOffice, build API et compilation
Bicep. Les avertissements de vulnérabilités NuGet/npm et de budgets Angular restent
signalés par les outils ; `rtk` n’est pas installé, les commandes Git natives ont été
utilisées pour le workflow.

### État actualisé — 2026-09-06 (déploiement final)

Le `main` courant est le commit `5601c2e` (fusion de la PR #73) et a été déployé sur
l'infrastructure dev par `Infra - deploy` `34050062897`. Les images runtime portent toutes
ce même tag : `Books runtime - deploy` `34050215862`, `Website - deploy` `34050215968`,
`BackOffice - deploy` `34050216166`, `Scan - deploy` `34050216134` et `Catalog - deploy`
`34050216526`. Les deux CI de merge `34049614770` et `34049623771` sont vertes ; les
migrations EF n'ont pas été rejouées car la base dev était déjà à jour.

Le workflow ACS final `34050574089` est vert après le rollout : propriété du domaine,
SPF, DKIM et DKIM2 sont vérifiés ; Communication Service, permission de l'identité Worker,
référence Key Vault, envoi Worker et Event Grid sont actifs. `DMARC` reste `NotStarted`
côté ACS. Aucun message réel n'a été envoyé automatiquement.

Le smoke final renvoie `200` sur le catalogue public
(`https://livres.volepapillondamour.fr/`, `robots.txt`, `sitemap.xml`), l'API (`/health`,
`/catalog/search`), le Website, le BackOffice, la Scanette et le Catalog interne. La
prochaine validation opérationnelle est l'envoi d'un message réel vers une boîte autorisée,
suivi d'une vérification de livraison ou de rebond.

### État actualisé — 2026-09-06

Le catalogue Angular `src/Catalog` a été migré vers la convention visuelle V2 validée : shell
avec logo réel et dropdowns, footer association en quatre colonnes, hero éditorial avec genre
et compteur API, filtres de recherche en colonne, cartes, fiches, œuvres, compte, pages légales
et cadre administration responsive. Le lien agenda `.ics` de la prochaine bourse est généré
localement à partir des données de l'API.

Les parcours P2/P3 sont maintenant raccordés : recherche locale séparée du référentiel
externe, suivi œuvre/édition, watchlist, préférence d'alertes, désinscription authentifiée,
et espaces administration pour tableau de bord, catalogue, sessions, désengorgement,
bourses, alertes, membres et paramètres. Les rôles applicatifs restent attribués dans
Entra ; les cartons physiques ne sont pas modélisés et aucune donnée n'est simulée lorsque
l'API est indisponible. La convention visuelle est dans
[`V2-CONVENTION.md`](docs/bourse-aux-livres/maquettes/catalogue/V2-CONVENTION.md) et les
contrats de reprise dans
[`06-reprise-front-catalogue-p2-p3.md`](docs/bourse-aux-livres/06-reprise-front-catalogue-p2-p3.md).

Le correctif en cours sur `fix/catalog-account-admin` traite le parcours observé après
connexion : le Catalog lit le rôle `Administration` du jeton d'accès API, rend l'espace
administration atteignable depuis `/compte` et conserve l'URL privée lors d'un renouvellement
MSAL interactif au lieu d'afficher une erreur générique. La protection effective reste côté
API. Aucun déploiement de ce correctif n'a encore été effectué ; le retest du compte admin
sur le domaine public reste à faire après merge et `Catalog - deploy`.

Validation locale : `src/Catalog` — `65` tests ChromeHeadless et `npm run build` SSR +
navigateur ; `src/BackOffice` — `15` tests ChromeHeadless et bootstrap validé ; backend —
`82` Domain, `154` Application, `66` Infrastructure, `12` API et compilation de la solution.
Le smoke SSR retourne `200` pour les routes publiques et privées ; `/compte`,
`/administration` et `/desinscription` exposent `noindex, nofollow`. Les données du backend
public distant répondaient `503` pendant le contrôle, donc l'aperçu local affiche ses états
de repli sans déclarer le catalogue distant sain.

La tranche P2/P3 de cette branche complète le backend du module livres : contrats HTTP
administration, CQRS pour les fiches, quantités, retraits, annonces, fusions, recettes,
sessions, alertes, membres et paramètres ; recherche bibliographique externe Open Library ;
correction/retrait idempotent des mouvements de session ; et persistance de la recette
facultative d'une bourse via `20260906101759_AddBookFairRevenue`. Le membre peut également
suspendre ou réactiver ses alertes via `PATCH /catalog/me/alerts`, sans pouvoir contourner
un blocage administratif.

Le BackOffice et le Catalog exposent désormais `/administration` avec vue d'ensemble,
fiches/stock, bourses/statistiques, sessions de rattrapage, alertes, membres et paramètres.
La liste des contrats, états, limites et contrôles opératoires est maintenue dans
[`docs/bourse-aux-livres/06-reprise-front-catalogue-p2-p3.md`](docs/bourse-aux-livres/06-reprise-front-catalogue-p2-p3.md).

La migration a été appliquée à la base dev par `Books runtime - deploy` `34032046904` et les
applications ont ensuite été roulées depuis le `main` courant (`c490097`) par les runs
`34048120747` (Books API/Worker) et `34048120650` (Catalog). Le domaine d'envoi ACS est vérifié
et la chaîne Worker → ACS → Event Grid → API est configurée. Le smoke public ne remplace pas
encore un envoi e-mail réel vers une boîte de test.

### État actualisé — 2026-09-06 (post-merge et configuration ACS)

`P2/P3` est livré dans `origin/main` au commit `ead9e79` (PR #72 fusionnée). Les runs
`Infra - deploy` `34031915751`, `Books runtime - deploy` `34032046904`, `Website - deploy`
`34032231011`, `BackOffice - deploy` `34032230503`, `Catalog - deploy` `34032230663` et
`Scan - deploy` `34032231264` sont réussis. L'API expose les lectures anonymes du
catalogue — recherche, fiche ISBN, prochaine bourse, page d'œuvre et sitemap XML — et les
routes membres protégées pour le compte, la liste de recherche et la suppression de compte.
La projection exclut les fiches masquées ou redirigées, conserve les livres épuisés, et sépare
les quantités disponibles des annonces futures.

La PR #67 a ensuite été fusionnée dans `origin/main` au commit `c490097` ; elle a été publiée
par `Books runtime - deploy` `34048120747` et `Catalog - deploy` `34048120650`. Les deux
workflows sont verts et le smoke post-rollout catalogue/API répond `200`.

`src/Catalog` est une application Angular SSR distincte du Website, du BackOffice et de la
Scanette. Elle contient l'accueil, la recherche, le catalogue par genre, les fiches livres,
les œuvres, les pages légales, un espace membre `/compte` avec connexion, inscription, lecture et
retrait de watchlist, et demande de suppression de compte. Le rendu public reste sans traceur,
avec canoniques, `schema.org/Book`, `robots.txt` et sitemap dynamique. Le bloc « Pas encore
reçu » reste réservé au futur raccordement du référentiel externe ; l'envoi des alertes est
activé dans l'environnement dev et attend seulement un test réel avec une boîte destinataire.

La PR #56 a livré la watchlist et l'espace compte. La revue post-merge a ensuite identifié un
défaut de regroupement : la BnF fournit souvent une notice sans `WorkId`, ce qui rendait les
listes « œuvre » presque toujours vides. La PR #58 enrichit uniquement ce champ depuis Open
Library quand nécessaire, conserve tous les champs BnF comme autorité, et garde la notice BnF
si Open Library est indisponible. Elle est fusionnée au commit `6a5a736`.

Le workflow `Books runtime - deploy` `33924236821` a construit et roulé API et Worker avec le
tag partagé `6a5a736` sans nouvelle migration — les migrations SQL étaient déjà appliquées par
`33922677695`. Le workflow `Scan - deploy` `33924618301`, lancé après la PR #57, a déployé le
wildcard MSAL `/scan/*` qui ajoute le bearer token aux routes imbriquées `/scan/catalog/delta`
et `/scan/sessions`. Les deux workflows ont réussi.

La PR #59 (`dfd8e69`) corrige l'équité de reprise du Worker : une panne fournisseur horodate
`LastAttemptAt` sans consommer le budget des réponses `NotFound`, les livres `Pending` échoués
attendent une heure avant reprise, et les lignes jamais tentées restent prioritaires. Le
workflow `Books runtime - deploy` `33926622823` a roulé API et Worker avec ce tag partagé,
sans migration ; les étapes SQL/firewall ont bien été ignorées.

La PR #61 (`dcc0c23`) corrige deux défauts relevés en revue : la recherche d'une suppression de
compte en attente est désormais compatible avec SQLite/Aspire tout en conservant la requête
SQL Server optimisée, et la finalisation supprime explicitement les projections strictement
membre (watchlist, historique d'alertes, rebonds et outbox `AlertEmail`) avant d'anonymiser ou
supprimer l'utilisateur. Les mouvements de livres et sessions historiques restent conservés
quand le plan l'exige. Les tests backend passent à `291`; les deux contrôles CI de la PR
(`33929259723`, `33929261525`) sont verts.

Le workflow `Books runtime - deploy` `33929828651` a ensuite construit et roulé les images
API/Worker `vpd-api:dcc0c23` et `vpd-worker:dcc0c23` depuis le même commit, avec
`run_migrations=false`. Le déploiement est réussi et les smoke tests post-rollout sont verts.

Le diagnostic du 2026-09-05 a reproduit le symptôme signalé sur le catalogue public :
les réponses HTTP arrivaient bien, mais les pages Angular zoneless de recherche, fiche livre
et fiche œuvre ne planifiaient pas de nouvelle détection après leurs subscriptions RxJS.
La correction locale appelle `ChangeDetectorRef.markForCheck()` et couvre ces trois parcours
par des tests asynchrones. Le même flux a révélé que `ScanBook` créait une fiche `Pending`
sans déclencher le point 6 prévu par `03-backend.md` ; l'API place désormais l'ISBN canonique
dans une file dédupliquée traitée hors réponse, avec le Worker horaire comme rattrapage.
Le worktree de résolution `fix/pr-67-conflicts` passe 58 tests ChromeHeadless Catalog,
319 tests backend et les builds API/Worker/Catalog. Le chemin Blob des couvertures prévu par
la PR a été écarté : `main` utilise désormais les URL HTTPS directes de la migration
`20260906101426_ReplaceBookCoverBlobWithDirectCoverUrl`. Aucun déploiement de cette correction
n'a encore été lancé.

Smoke du 2026-09-05 : catalogue, Scanette et API répondent `200`; `/catalog/me/watchlist` sans
jeton répond `401`; `/compte` et `/administration` portent `X-Robots-Tag: noindex, nofollow`;
`GET /books/9782070612758/metadata` répond une notice BnF avec `WorkId=OL10263W`. Les CNAME,
TXT `asuid` et certificats SNI managés de `livres.volepapillondamour.fr` et
`scan.volepapillondamour.fr` restent valides. Les URI publiques Entra du catalogue et de la
Scanette sont présentes ; l'URI localhost du catalogue n'a pas été ajoutée car elle ne sert
pas le déploiement public et sa sauvegarde nécessite une confirmation interactive dans Entra.
Le redirect Entra du catalogue a aussi été vérifié depuis `/compte` dans un profil Chrome déjà
authentifié : le bouton « Se connecter avec Microsoft » revient sur `/compte` avec le compte
actif et une watchlist vide. Aucun identifiant, consentement ou donnée de test n'a été saisi.

La PR #63 (`3a6e887`) a corrigé la cohérence SEO des routes privées du catalogue : la meta
HTML statique par défaut est `noindex, nofollow`, puis l'application recalcule la directive
sur chaque navigation (`index, follow` pour les routes publiques, `noindex, nofollow` pour
`/compte` et `/administration`). Le workflow `Catalog - deploy` `33932087193` a roulé
`vpdacrdev.azurecr.io/vpd-catalog:3a6e887`. Le smoke post-déploiement vérifie les deux
signaux `noindex` sur les routes privées, `index, follow` sur `/`, ainsi que `robots.txt`
et `sitemap.xml` en `200`.

### ACS / e-mails — état externe 2026-09-06

Le workflow `ACS Email - configure` `34050574089` a terminé avec succès. Pour
`mail.volepapillondamour.fr`, ACS affiche `Domain=Verified`, `SPF=Verified`, `DKIM=Verified`
et `DKIM2=Verified`. `DMARC` reste `NotStarted` côté ACS ; l'enregistrement OVH existant
est `v=DMARC1;p=none;` et ne bloque pas l'envoi dev.

Les deux CNAME DKIM sont publiés sous `selector1/2-azurecomm-prod-net._domainkey.mail`.
La ressource Communication Services `vpd-acs-comm-dev` est créée et liée au domaine Email
vérifié. L'identité managée du Worker possède le rôle `Communication and Email Service Owner`
sur cette ressource ; le secret du webhook est dans `vpd-kv-dev`, référencé par l'API. Le
Worker est activé avec l'expéditeur `DoNotReply@mail.volepapillondamour.fr`, et
l'abonnement Event Grid `vpd-acs-email-delivery-reports-dev` envoie
`Microsoft.Communication.EmailDeliveryReportReceived` vers
`/integrations/acs/email-delivery-reports` avec le header partagé configuré. Aucun e-mail de
test n'a été envoyé automatiquement.

### Correction IaC ACS — 2026-09-16

Le diagnostic de la session forcée a confirmé que l'outbox avait bien créé l'alerte,
mais que le Worker n'avait aucune configuration `BookAlerts:Email` et restait donc
désactivé. Le run ACS `35098468030` a ensuite échoué pendant la validation Event Grid :
les cinq appels du webhook API ont répondu `503` pendant que la nouvelle révision
chargeait la référence Key Vault du secret.

La branche dédiée déplace ce câblage dans Bicep : secret Key Vault, références API/Worker,
identité et rôle ACS, abonnement Event Grid, plus un deployment script qui attend la
disponibilité réelle du webhook avant le handshake. Le domaine client ACS est créé
uniquement avec un flag de bootstrap ; les déploiements suivants le référencent sans PUT
pour ne pas réinitialiser ses vérifications DNS. La PR doit encore être fusionnée puis
déployée ; après cela, refaire un test réel à un destinataire autorisé et vérifier le
passage de l'outbox à `Sent`.

Le premier déploiement de la PR a révélé que l'ancien workflow avait déjà créé le rôle ACS
avec un GUID différent de celui calculé par le nouveau module. `main.dev.bicepparam` fournit
désormais ce GUID existant pour que Bicep adopte l'affectation au lieu de tenter un doublon ;
les nouveaux environnements gardent le nom déterministe par défaut.

### État actualisé — 2026-09-06 (worktree couvertures)

La branche `feat/book-cover-direct-urls`, dans le worktree
`C:\Users\flori\RiderProjects\Vole-Papillon-Damour-book-cover-url`, remplace la couverture
Blob par `Books.CoverUrl`, avec `CoverSource` et `CoverCheckedAt`. Le Worker ne télécharge
plus ni ne stocke de blob : il vérifie l'URL et réessaie les couvertures absentes après 30
jours. La résolution essaie BnF puis Open Library puis Google Books ; la BnF est considérée
comme indisponible lorsqu'elle renvoie son HTTP 500 historique, et Google Books n'est retenu
que pour une édition dont l'ISBN-13 correspond exactement. La clé Google est facultative et
vient de Key Vault lorsqu'elle est configurée.

Le catalogue et la Scanette partagent maintenant un placeholder éditorial sans rayures quand
aucune URL ne fonctionne. La migration `20260906101426_ReplaceBookCoverBlobWithDirectCoverUrl`
renomme la colonne, augmente sa longueur à 2048, ajoute les métadonnées de contrôle et
efface les anciennes références de blob afin que le Worker puisse les reconstituer. Cette
branche n'a pas encore été déployée sur Azure ; l'application de la migration et les smoke
tests de fournisseurs restent à faire après la PR. Le retrait de `book-covers` de Bicep
ne supprime pas un conteneur Azure existant en déploiement incrémental : après le smoke
test, vérifier l'absence de consommateurs puis supprimer explicitement ce conteneur.

Validation locale de cette branche : suite backend complète `297` tests, Catalog `45`
tests ChromeHeadless et build SSR/production, Scan `86` tests ChromeHeadless, `4` tests de
bootstrap et build de production, compilation Bicep du template et des paramètres, script EF
de migration valide, et `graphify update .` exécuté. Les avertissements déjà présents du
dépôt (vulnérabilités NuGet/npm et dépréciations) restent à traiter séparément.

Validation : `291` tests backend locaux pour la PR #61, CI #57/#58/#59/#61/#63 au vert, 79 tests
ChromeHeadless Scan et 4 tests de bootstrap sur la PR #57, builds front et conteneurs réussis,
34 tests ChromeHeadless Catalog, build Catalog et smoke SSR local réussis, `graphify update`
exécuté. Le CI `main` final `33934370102` a ensuite validé backend, tests, MAUI Android, les quatre
builds Angular et les trois images de conteneur. Les avertissements NuGet/npm et
dépréciations GitHub Actions restent
ceux du dépôt. Les relevés manuels `QT-02` du nouveau `Sweep`/`Enrich`, `P1-9`, `P1-10` et
`P1-11` restent à faire. La vérification ACS et le câblage runtime sont terminés ; le cycle
d'e-mail réel reste à exécuter avec un destinataire autorisé.

Le récit historique du lot 0 et de P1-5 ci-dessous est conservé pour la traçabilité des
états précédents ; l'état courant est décrit dans les paragraphes ci-dessus et les tableaux
opérationnels ci-dessous.

Le prérequis de l'étape 4 est vérifié par le run GitHub Actions
`Database - verify point-in-time restore #33690143650` : une copie isolée a été restaurée
depuis la chaîne de sauvegardes Azure SQL au niveau S1, puis l'outil `DbSnapshot` a lu les
10 tables applicatives, dont `dbo.Users` avec 2 lignes. Le firewall et la copie
`vpd-sql-restore-33690143650` ont ensuite été supprimés. La décision est prise de ne pas
conserver les utilisateurs legacy : la migration 0 supprime toutes les lignes `Users` et
les recréations se feront dans Entra. Entra ne réplique pas automatiquement ses comptes
dans cette table ; la projection applicative sera réconciliée par le code d'identité du
déploiement 2.

La migration 0 est préparée dans `20260902223842_MigrateUsersToEntraIdentity` : elle retire
`Password`, `Salt` et `Role`, ajoute `ExternalId`, `CreatedAt`, `LastSeenAt` et
`AnonymizedAt`, rend le nom nullable et crée l'index unique filtré attendu. Elle est
explicitement non réversible car les identifiants legacy sont supprimés. La migration n'a
été appliquée à la base de développement par `Books runtime - deploy` `33908408641` après
le backup vérifié.

`L0-7` est terminé. `infra/parameters/main.dev.bicepparam` cible désormais Azure SQL `S1`
(`Standard`, 20 DTU, 250 Go) sans pause automatique, et le type
`infra/modules/SqlServer/types.bicep` documente explicitement les paramètres des paliers DTU.
Les deux fichiers Bicep compilent. Le run GitHub Actions `Infra - deploy #6` a déployé le
changement le 2026-09-02 ; le portail Azure confirme `Standard S1: 20 DTUs` pour
`vole-papillon-damour-db`. Le test manuel après plusieurs heures d'inactivité reste à faire.

`L0-8` est réalisé côté OVH le 2026-09-02. Les enregistrements de propriété, SPF, DKIM et
DMARC sont posés pour `mail.volepapillondamour.fr` ; le SPF racine existant et le TXT
Search Console n'ont pas été modifiés. OVH annonce une propagation pouvant durer jusqu'à
24 h.

`L0-9` est réalisé côté ressources : le locataire Entra External ID et la ressource ACS
Email sont créés. ACS est déployé par le run GitHub Actions `Infra - deploy #10` ; la
vérification du domaine d'envoi reste à relever après propagation DNS. Le choix retenu est
`vpd-acs-email-dev`, données en France, expéditeur `DoNotReply@mail.volepapillondamour.fr` et
DMARC `p=none`. Aucun e-mail applicatif n'est envoyé avant `P3`.

`L0-10` est en cours avec l'option A : `MauiCashApp` cible désormais uniquement
`net10.0-android`, montée regroupée avec `L0-11` et MSAL comme prévu par `DT-15`.
Le mode actuel est le build direct de l'application. Aucun magasin de clés n'existe et aucun
keystore n'a été créé. La restauration Android passe, mais le build local est bloqué par
l'absence de SDK Android détectable (`XA5300`). La publication signée et la redistribution
durable sont reportées conformément au choix fait pour cette étape.

`L0-11` est en cours avec le déploiement 1 côté API : `Microsoft.Identity.Web` 4.14.2 est
enregistré, le schéma composite `Bearer` dirige les jetons Entra External ID vers le
schéma `Entra` et conserve le schéma `LegacyJwt` pour les sessions issues de
`/auth/login`. Les politiques `Tri`, `Caisse` et `Administration` sont posées ; l’alias
`IsAdmin` et l’inventaire JWT restent volontairement présents jusqu’aux déploiements 2 et
3. Les PR de préparation et d’API sont fusionnées dans `main`. PowerShell 7 et les
modules Graph sont maintenant installés localement ; `-UseDeviceCode` permet d’exécuter
les scripts Graph sans `az login`, en validant la connexion dans un navigateur séparé.
Les cinq enregistrements d’application et les principaux de service ont été créés par
`Configure-EntraApps.ps1` après simulation `-WhatIf` réussie ; les consentements vers
`access_as_user` ont été accordés. Le compte cible a reçu le rôle `Administration`,
attribution vérifiée par `Get-VpdUserRoles.ps1`. Le rapport est conservé hors dépôt dans
`%TEMP%\vpd-entra-dev.json`. Le déploiement 1 API est maintenant actif : le run GitHub
Actions `Infra - deploy #20` a injecté `AzureAd__ClientId` et `AzureAd__Audience`, puis
`API - deploy #7` a construit et déployé l’image `vpd-api:cfd43cb` sans migration de base ;
`GET /health` répond 200. Les déploiements Azure de cette branche passent par GitHub OIDC.
La migration de base 0 est fusionnée dans `main` et a été appliquée à la base de développement
par `Books runtime - deploy` `33908408641`. Le
BackOffice est maintenant migré sur `main` après le merge de la PR #20 : les anciens
formulaires username/mot de passe, le cookie JWT, `@auth0/angular-jwt` et
`ngx-cookie-service` sont retirés ; les identifiants publics MSAL sont configurés dans les
environnements et le jeton d'API est ajouté aux requêtes Axios après acquisition silencieuse.
La caisse est en cours sur `feat/l0-11-maui-msal` : `Microsoft.Identity.Client` `4.88.0`,
acquisition silencieuse puis interactive de la portée `access_as_user`, handler Bearer sur
Refit et redirection Android `msal427c90de-bf59-4b01-af63-dc0799248496://auth`. Le test ciblé
du handler passe (1/1) et la restauration MAUI passe. La compilation Android locale reste
bloquée par l'absence du SDK Android (`XA5300`) ; aucun déploiement 2 n'a été effectué.
Pour un essai local, l'enregistrement SPA `vpd-backoffice-dev` doit contenir
`http://localhost:4200` en plus de l'URI de production ; cet état n'est pas confirmé par le
rapport Entra conservé ci-dessus.

Le correctif d'audience de `fix/backoffice-event-update-401` a été mergé dans `main` puis
déployé par l'infrastructure. Le `401` a disparu, mais les PUT BackOffice (`/asso-events/{id}`
et `/product/{id}`) renvoient désormais `403` avec un token qui porte bien
`roles=["Administration"]`. La cause est le mapping par défaut des claims JWT : la claim
Entra `roles` n'est plus reconnue par `RequireRole`. Le correctif `fix/backoffice-authorization-403`
désactive ce mapping pour le schéma Entra et ajoute une régression qui valide réellement
`IsInRole("Administration")`. Cette branche nécessite un déploiement applicatif API après
le merge ; l'infrastructure seule ne met pas à jour le code de l'image.

Après le déploiement applicatif API du correctif des rôles, les écritures fonctionnent. Un
nouveau défaut reste visible côté BackOffice : un refresh normal après connexion peut laisser
une page blanche, alors qu'un `Ctrl+Shift+R` la débloque. Le défaut est reproduit sur le domaine
public avec `BrowserAuthError: uninitialized_public_client_application` : `AuthSessionService`
lit le cache MSAL dans son constructeur avant l'initialisation de `PublicClientApplication`.
La branche courante ajoute `provideAppInitializer(() => inject(MsalService).initialize())`
et son contrat de bootstrap ; un déploiement BackOffice sera nécessaire après le merge.

Un correctif isolé est préparé sur `fix/backoffice-msal-bootstrap` dans le worktree
`C:\Users\flori\RiderProjects\Vole-Papillon-Damour-backoffice-login-fix`. La cause de
`NG05104` était l'absence de `<app-redirect>` dans `src/BackOffice/src/index.html` alors que
`MsalRedirectComponent` était bootstrappé ; MSAL ne s'initialisait donc pas et le clic de
connexion échouait avant toute requête réseau. L'autorité CIAM des deux environnements a
également été corrigée pour inclure le tenant. Le contrat de bootstrap (2 tests), les 5 tests
Angular, le build production et un smoke local qui atteint l'écran Microsoft passent. Aucun
déploiement n'a été effectué ; après merge, vérifier l'URI SPA
`https://backoffice.volepapillondamour.fr` et le parcours de redirection sur le domaine public.

L'étape 8 de `L0-11` est implémentée côté dépôt. `DELETE /catalog/me` crée une demande
d'effacement durable dans `OutboxMessages`, appelle Microsoft Graph avec l'application
`User.ReadWrite.All`, puis supprime ou anonymise la projection locale. Un `404` Graph est
traité comme « déjà supprimé » ; une panne avant la finalisation laisse la demande rejouable.
Le worker Functions partage `Application` et `Infrastructure`, réclame au plus 50 messages
avec un bail de cinq minutes et ouvre une portée DI par déclenchement. La migration
`20260903002636_AddAccountDeletionOutbox` a été appliquée avec les autres migrations par
`Books runtime - deploy` `33908408641`. Le worker est intégré à l'AppHost pour le développement local et dispose désormais
d'un module Bicep ACA natif (`kind=functionapp`), d'une identité managée dédiée, de secrets
Key Vault et d'un pipeline `Worker - deploy`. Il reste fixé à une réplique minimum et
maximum jusqu'à la mesure du timer.

La configuration Bicep, le workflow d'infrastructure et `Configure-EntraApps.ps1` sont prêts
pour l'application `vpd-account-deletion-dev`, son secret hors dépôt et le secret Key Vault
`entra-graph-client-secret`. Les secrets GitHub `ENTRA_GRAPH_CLIENT_ID` et
`ENTRA_GRAPH_CLIENT_SECRET` sont présents dans l'environnement `development`. Après le merge
de la PR #23, l'infrastructure a été déployée par `Infra - deploy` (`33758954044`), puis
`Scan - deploy` (`33759976040`) et `Worker - deploy` (`33759966121`) ont été exécutés depuis
le commit `728939f`. Validation locale : solution `.slnx` compilée ; 94 tests backend
passés ; compilation Bicep et analyse syntaxique PowerShell passées.

La sonde `S0-2` est maintenant implémentée dans `src/Scan` : saisie ISBN, scanette
clavier, caméra avec `@zxing/browser`/ZXing en mode `TRY_HARDER` (sans dépendre de
`BarcodeDetector`), analyse de toute l'image vidéo, sélection d'une photo sur iPhone,
conversion ISBN-10 → ISBN-13 et appel public à `GET /books/{isbn13}/metadata`. L'API
interroge la BnF SRU puis Open Library en repli. La tranche `P1-5` ajoute les trois
magasins IndexedDB, le verdict local, la file durable `Pending`/`Kept`/`Rejected`, la
restauration du dernier geste, les contrats delta/session/scan, l'idempotence par
`ClientSessionId`/`ClientGestureId`, l'authentification MSAL du bénévole `Tri` et la
vidange séquentielle au retour du réseau. L'image Scan est maintenant
conteneurisée avec nginx, son ingress HTTPS public est déclaré en Bicep et le workflow
`Scan - deploy` construit le bundle avec le FQDN public de l'API et l'URI de redirection
du FQDN Scan. Les cibles `S0-1` sont
`≥ 90 %` de lecture au premier essai, `≥ 85 %` de notices trouvées et `≤ 3 s` par livre.
La caméra et la photo utilisent le décodeur ZXing ; la photo réessaie des recadrages, une
réduction et un seuillage noir/blanc pour les cas difficiles. Comme l'application utilise
le mode Angular zoneless, le composant notifie explicitement le rendu après les callbacks
asynchrones de caméra, photo et API.
Validation locale : 94 tests backend, 22 tests ChromeHeadless, build de la solution et de
l'AppHost, ainsi que les builds Scan production/développement. Le build Scan production
présente uniquement un avertissement de budget initial non bloquant. Le smoke test Aspire du
2026-09-03 retourne `200 OK` pour l'ISBN `9783140464079`; l'API et le scan sont healthy,
le worker découvre `AccountDeletionSweepFunction` et acquiert son host lock. Le défaut de
configuration Entra local (`ClientId` absent) et les erreurs DI du worker ont été corrigés.
Le déploiement `development` est opérationnel : Scan `https://vpd-scan-ca-dev.mangoground-a76d7dbc.westeurope.azurecontainerapps.io`,
API `https://vpd-api-ca-dev.mangoground-a76d7dbc.westeurope.azurecontainerapps.io`, image
Scan `vpd-scan:f478a7d`, image Worker `vpd-worker:728939f`. `/health` du Scan répond `200`
et l'appel ISBN public répond `200`; le timer Worker s'est exécuté avec succès à `13:20 UTC`.
Après les PR #25 et #26, le correctif ZXing et le verrou npm multiplateforme sont fusionnés.
Le correctif de rafraîchissement zoneless, de lecture photo et de couverture est sur
`fix/scan-async-refresh` ; le repli de couverture essaie Open Library par ISBN lorsque la
source de la notice ne sert pas l'image, puis affiche un état explicite si les deux sources
échouent. Le run `Scan - deploy` `33778535757` a déployé l'image `vpd-scan:f478a7d` ; le
smoke test public sur l'ISBN `9782070612758` renvoie une fiche BnF avec une image chargée.
La caméra live et la photo ont été testées avec succès sur iPhone. La photo de test fournie,
prise sur un écran fortement moiré, reste un cas non fiable pour un décodeur navigateur.
La campagne de mesure `S0-4` a été réalisée le 2026-09-03 sur 300 livres réels ; le
retour manuel est concluant et le flux a fonctionné sur l'ensemble de la campagne. Les
sous-mesures détaillées (taux au premier essai, délai moyen, recours manuel, cadence à
200 livres et couverture des sources) n'ont pas été chiffrées dans cette reprise ; le
verdict `S0-5` est donc favorable sur le fonctionnement observé, sans inventer de
pourcentages. La suite engagée est `P1-1`, la mesure du réveil du worker sans réplica
chaud. Le déploiement de la configuration `minReplicas: 0`, `maxReplicas: 1` a réussi via
`Infra - deploy` `33780715179` sur le commit `4acfbb2`, terminé le 2026-09-03 à 16:50 UTC
(18:50 Europe/Paris). La fenêtre de deux heures est terminée, mais `QT-02` n'est pas
relevable depuis la session Azure disponible : le worker et `vpd-law-dev` répondent
`401 Aucun accès`, car le jeton du locataire `b23c80b3-9776-4840-8255-fcbf3b3500fd`
ne correspond pas au locataire de l'abonnement `91a30855-a777-43a6-8fad-66854b9a4d1b`.
Le worker reste gelé jusqu'à un relevé effectué avec une session du bon locataire.

`P1-2` est terminé côté conception : `DT-17` à `DT-21` fixent le temps UTC, les états de l'outbox, la fusion par redirection, l'intervalle d'une bourse ouverte et la stratégie de test du front Scan. `P1-3` est implémenté localement : les agrégats `Book`, `BookMovement`, `ScanSession`, `AssociationSettings`, l'entité `BookAnnouncement`, leurs configurations EF et la migration `20260903173750_AddBookExchangeCore` sont en place. `P1-4` couvre maintenant `ScanBook`, `OpenScanSession`, `CloseScanSession`, `RegisterSale`, `VoidSale`, `AdjustQuantity`, la lecture/écriture des paramètres, le rattachement des annonces sans date, les indicateurs de fiche, `ReassignSessionMode`, la correction manuelle des métadonnées, la suppression contrôlée d'une fiche, la mise en file des alertes, les actions d'administration `RG-45`, le traitement métier de rebond `RG-31`, son ledger d'idempotence fournisseur et son endpoint ACS/Event Grid : ISBN-10/13 normalisé, redirection canonique, verdict sans appel externe, stock/annonce en transaction, geste idempotent, horloge suspecte, clôture idempotente, inversion/rejeu de session, respect des verrous de champs manuels, groupement des alertes par membre avec délai configurable, annulation ciblée des messages `Pending`, envoi forcé par échéance immédiate, recalcul des alertes encore en attente après reprise de session, compteur de rebonds consécutifs et suspension au troisième échec. Une remise réussie remet le compteur consécutif à zéro sans réactiver automatiquement une liste suspendue ; un identifiant ACS déjà enregistré ne réincrémente pas le compteur, et un identifiant déjà lié à un autre membre est rejeté ; une correction automatique ne remplace jamais un champ verrouillé ; une suppression n'est permise que sans vente, mouvement ni annonce afin de préserver le ledger append-only. Les listes de recherche correspondent à un ISBN ou à une œuvre, les membres suspendus et le cooldown sont exclus, et une annonce sans date ne produit aucune alerte. La copie de `ClientGestureId` sur les annonces est portée par `20260903175445_AddClientGestureIdToBookAnnouncements`; le lien unique d'inversion des mouvements par `20260903181307_AddSaleReversalLink`; les tables de listes/historique par `20260903185500_AddBookWatchlistsAndAlerts`; le ledger des événements de rebond et son index unique par `20260903192839_AddEmailBounceEventLedger`. Le point d'entrée `POST /integrations/acs/email-delivery-reports` désérialise le schéma Event Grid typé, répond à la validation synchrone et protège les livraisons par le secret `X-Vpd-EventGrid-Secret`; les destinataires inconnus ou sans liste sont acquittés sans effet. `P1-5` ajoute maintenant les contrats API et la PWA Scan locale : delta compact avec entrées masquées et paramètres, file IndexedDB `Pending`/`Kept`/`Rejected`, restauration du dernier geste, authentification MSAL `Tri`, idempotence `ClientSessionId`/`ClientGestureId`, service worker et vidange séquentielle au retour du réseau. La migration `20260903211547_AddWatchlistUpdatedAt` couvre aussi les changements d'état des listes dans le filigrane. Validation locale finale : 72 tests de domaine, 93 d'application et 29 d'infrastructure ; la suite `.slnx`, le build de solution et le contrôle EF sans modèle en attente passent ; les 49 tests ChromeHeadless et les builds Scan production/développement passent également. Les migrations ne sont pas encore appliquées à Azure SQL. `QT-02` reste indépendante et le worker ne doit pas être modifié avant son relevé avec le bon locataire. Il reste la file de métadonnées, l'envoi worker et les vérifications physiques `QT-03`/`QT-08`.

`L0-6` est fusionné via la PR #6 : l'API expose `GET /health` avec un contrôle de connexion à
la base, et les sondes API readiness/liveness/startup ciblent `/health` sur le port `8080`.
La validation locale et la validation GitHub sont réussies ; la compilation MAUI locale reste
bloquée par l'absence du SDK Android natif (`XA5300`).

> Ce qui va ici : une étape commencée et non finie, avec **l'état exact** — quel fichier,
> quelle idée, ce qui reste. Écrire deux lignes ici coûte moins qu'une demi-heure de
> reconstitution.
>
> Cas particulier : `L0-11` se déploie **en trois passages** étalés sur plusieurs jours.
> Noter lequel est fait.

---

## En attente d'un délai externe

La propagation DNS OVH est relevée et correspond aux valeurs demandées par ACS. La
vérification du domaine ACS est terminée pour la propriété, le SPF et les deux sélecteurs
DKIM. La réputation du domaine d'envoi reste à construire et le cycle d'e-mail réel reste
à relever.

> Ce qui va ici : ce qui avance sans vous et qu'il faut penser à relever.
>
> | Sujet | Lancé le | Relevable à partir du |
> |---|---|---|
> | Heartbeat du nouveau `Sweep`/`Enrich` (`P1-6`/`P1-7`) | `2026-09-05`, après le run `34032046904` | après quelques cycles du timer, puis campagne de deux heures si nécessaire |
> | Migration EF et rollout API/Worker | run `34032046904` réussi depuis `ead9e79` | terminé ; smoke API/public validé, heartbeat encore à relever |
> | `QT-08` — session de 48 h puis ouverture en mode avion (page jetable, `L0-12`) | | |
> | Propagation DNS des entrées ACS | `2026-09-02` | relevée le `2026-09-06`, CNAME DKIM complets alignés |
> | Vérification du domaine d'envoi ACS | `2026-09-02` | terminée dans le workflow `34046166674` : propriété/SPF/DKIM/DKIM2 vérifiés ; DMARC reste `NotStarted` |
> | Test d'envoi e-mail réel | — | non exécuté ; nécessite une boîte destinataire autorisée |
> | Réputation du domaine d'envoi | *(des semaines — lancer tôt)* | |
> | Exploration du sitemap Catalogue dans Search Console | `2026-09-08` | sitemap soumis, état « Opération effectuée », 3 pages découvertes ; attendre le prochain crawl |
> | Premières données Clarity/GA4 | `2026-09-08` | scripts chargés après consentement sur le domaine public ; relever les tableaux après délai de collecte |

---

## État hors dépôt

Le lot DVD-V1 n’a fait l’objet d’aucun déploiement ni d’aucune activation de pilote.
Aucun fournisseur ou traitement Worker n’a été ajouté.

**La section qui justifie ce fichier.** Tout ce qui a été fait à la main, ou qui existe
dans Azure sans être déductible du dépôt.

Au 2026-12-11, l’enquête read-only du workbook `VPD - Performance et santé` a interrogé les tables App Requests, App Exceptions, App Dependencies et les métriques Container Apps sur sept jours. Le LAW `vpd-law-dev-fc` est relié à l’environnement `vpd-cae-dev-fc`, dont le tag Azure actuel est `environment=development`; la nature des données servies n’a pas été vérifiée indépendamment dans ce triage. API : 175 `POST /scan/sessions/{scanSessionId}/close` en HTTP 500, `ArgumentException` « A canonical ISBN-13 is required »; le même défaut de codes internes a été corrigé par la PR #442, fusionnée le 2026-12-12. Quatre `GET /health` en 503 au 00:21 UTC; 43 health checks 499 et 39 `GET /scan/catalog/delta` 499, donc les clients ont abandonné. Catalog : 128 `GET /null` en 404 ont le navigateur `meta-webindexer 1.1`. Ces valeurs sont des mesures datées, pas un état permanent.

Worker : 143 sorties `dotnet exited with code 137`; au même intervalle le 2026-12-11 à 13:20–13:40 UTC la mémoire culminait à 99 %, le CPU atteignait 93,8 % de sa limite sur 0,25 vCPU, et le conteneur ne disposait que de 0,5 GiB. `ProcessBookRecommendations` (144 appels) : p95 235,8 s, max 311,8 s, 142 échecs; le handler charge tous les livres/profils, désérialise les notices et compare les voisins. Les dépendances instrumentées expliquent bien moins que la durée totale. API : mémoire max 96 % vers 12:00 UTC, une réplique puis environ deux autour de 12:10–12:15; le CPU était bas et SQL ne montrait pas de saturation durable. Les pages Catalog `/livres/...` et `/oeuvre/...` ont plusieurs réponses à 125 s; les appels dépendants API occupent presque tout le temps dans les traces corrélées. Le flux SSE `tableau/sse` est long par conception et doit rester hors du classement des pages.

Dépendances externes observées sur sept jours : 547 erreurs BnF 500, 461/456 OpenLibrary 404 (API/Worker), 73 Graph 403, 53 Google Books 400, 37/26 ISBNdb 404 (API/Worker), 191 Blob 409 et 14 appels Instagram 401. Le token Instagram a été explicitement refusé. Les erreurs BnF/Google/Graph demandent de vérifier la disponibilité et la configuration autorisée; aucune clé ni aucun secret n’a été lu. Les 404 de notices manquantes ne démontrent pas un défaut applicatif.

Les 191 dépendances Blob 409 ciblent toutes `vpdstdevfc/book-covers`; leur télémétrie ne contient que le statut 409, sans code d’erreur Storage. L’upload effectuait `CreateIfNotExists` avant chaque envoi, alors que le conteneur public est provisionné par Bicep. Ce contrôle redondant est supprimé dans la branche pour retirer un aller-retour et la source probable des 409 `ContainerAlreadyExists`; la baisse devra être confirmée après déploiement.

Les correctifs code sont dans le worktree isolé; aucun secret, ressource, base ou déploiement Azure n’a été modifié. Le workspace est en Consumption à France Central. Le changement de mémoire/CPU reste une option payante distincte; vérifier le coût réel sur le compte avant toute activation.

Au 2026-12-02, le LAW `vpd-law-dev-fc` conserve 30 jours par défaut ; 14 tables Analytics
applicatives/Container Apps sont individuellement configurées à 7 jours interactifs et
7 jours totaux. `Usage` et `AzureActivity` restent à 90 jours, minimum Azure. L'essai de
mise à 7 jours au niveau workspace a été rejeté par les limites du SKU. La PR #429 est
fusionnée et le workflow `Infra - deploy` run 46919536366 a réussi après le what-if
46918160677 ; la vérification Azure directe confirme les rétentions ci-dessus. Le paramètre
`recommendations_enabled=true` a conservé l'état actif déjà présent. La baisse de rétention
ne réduit pas le coût, car 31 jours Analytics sont inclus dans le tarif d'ingestion ; voir
la [documentation Microsoft](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/data-retention-configure).
Le déploiement a aussi réappliqué la configuration de l'infrastructure DEV ; aucun workflow
de déploiement applicatif distinct n'était nécessaire pour cette PR.

Au 2026-11-22, l’utilisateur confirme la fusion et le déploiement de la PR #419. Ce
travail n’a modifié aucun service, compte Entra, donnée ni ressource Azure. Le contrôle avec
une session bénévole authentifiée et l’essai de l’imprimante restent à faire.

Au 2026-12-07, la [PR #433](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/433) ajoute le retrait « jeté » d’un exemplaire depuis la recherche Scan. Aucun changement Azure, migration, écriture de donnée déployée ou déploiement n’a eu lieu. Après fusion, lancer `Books runtime - deploy` avec `run_migrations: false`, puis `Scan - deploy`. Le contrôle visuel authentifié responsive et la vérification en base du mouvement `Discard` restent à faire.

Au 2026-11-11, l’utilisateur a confirmé la fusion de la [PR #381](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/381)
et son déploiement. Le correctif en cours ne modifie aucun service externe; son
déploiement reste en attente de fusion puis de lancement manuel du workflow Scan.

Au 2026-10-30, le workspace `vpd-law-dev-fc` est conservé 30 jours, sur Analytics. La
rétention jusqu’à 31 jours est incluse dans le prix d’ingestion; purger l’historique ne
réduirait donc pas cette facture et détruirait des données utiles. Aucune donnée n’a été
purgée et aucune ressource Azure n’a été modifiée. La [PR #355](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/355)
est ouverte; les nouveaux filtres de logs attendent une fusion et un déploiement.

Au 2026-10-22, l’investigation App Insights de la latence des notices Scan est restée en lecture seule. Échantillon des dernières 24 h : p95 endpoint 3,50 s; SQL p95 ~5,8 ms sans échec; BnF 25 timeouts; Open Library p95 ~954 ms; Google Books 103 HTTP 400 (p95 ~670 ms). Les traces ne montrent pas le corps des 400. La valeur de la clé Google Books n’a pas été lue et aucun secret, ressource, configuration ni déploiement Azure n’a été modifié. Vérifier dans Google Cloud que Books API est activée et que les restrictions de la clé référencée par Container Apps lui permettent cet appel; l’hypothèse de clé invalide ou restreinte n’est pas confirmée.

Au 2026-10-22, l’API de production du Catalog répond HTTP 503 à la recherche publique. Le compteur de l’accueil ne peut pas être vérifié avec les données réelles ; aucun déploiement, accès aux données ou changement de service n’a eu lieu.

Au 2026-10-20, la finition de la fiche Catalog reste limitée au dépôt et à la
[PR #295](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/295). Aucun déploiement,
changement Azure/SQL ou accès aux données de catalogue n’a eu lieu. L’API de production a
retourné « Service Suspended » ; le contrôle visuel a utilisé une API fictive locale.

Au 2026-10-20, l’ajustement de l’interface publique du Catalog est livré par la
[PR #283](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/283), fusionnée dans `main`.
Aucun déploiement ni accès à une API de données réelle n’a été effectué ; l’API locale n’était
pas démarrée pendant le contrôle visuel. La vérification des genres avec les données réelles
reste à faire après le prochain déploiement Catalog.

Au 2026-10-15, cette tâche reste limitée au dépôt : aucun accès à une base ou à un service,
aucun déploiement et aucune suppression de fiche ou de donnée n'ont été effectués.

Au 2026-10-01, les ressources minimales des six Container Apps sont préparées dans le dépôt
sur `fix/aca-minimum-resources` ; la [PR #246](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/246)
est ouverte. Azure garde son état actuel jusqu'au lancement du workflow manuel `Infra - deploy`
après fusion.

Au 2026-09-28, le travail sur la fiche livre rare a été vérifié dans un navigateur local
avec une API simulée ; aucun changement d’Azure, de DNS, de tenant, de données ou de
déploiement n’a été effectué.

Au 2026-09-16, la reprise des sessions Scan déjà clôturées est limitée au dépôt et à la
branche `fix/scan-closed-session-recovery` ; aucun appareil, compte bénévole, session réelle,
API, donnée de bourse, configuration Azure/Entra ou déploiement n’a été modifié. Le contrôle
connecté après publication reste à faire.

Au 2026-09-15, le correctif de fin de session Scan est limité au dépôt et à la branche
`fix/scan-session-completion` ; aucun appareil, compte bénévole, API réelle, session ou donnée
de bourse n’a été modifié. Le contrôle connecté sur téléphone reste à refaire après ouverture
de la PR et déploiement éventuel ; la [PR #185](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/185)
est ouverte vers `main`.

Au 2026-09-15, le filtrage par défaut de l'onglet `/recherche` reste limité au dépôt et à la
branche `fix/catalog-search-available-only` ; aucune donnée de catalogue, configuration Azure,
compte, tenant Entra ou déploiement n'a été modifié. Le smoke local a utilisé le shell Catalog
sans API de données démarrée et a contrôlé que « Disponible maintenant » était coché. La
[PR #176](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/176) est ouverte vers
`main`.

Au 2026-09-09, l’amélioration de la page des prochaines bourses est limitée au dépôt et à
la PR [#110](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/110). Aucun changement
Azure, DNS, Entra, Search Console, consentement distant ou donnée de bourse n’a été effectué ;
le déploiement Catalog et le contrôle sur l’URL publique restent à faire après le merge.

Le correctif du header administrateur Catalog est également limité au dépôt, à la branche
`fix/catalog-admin-header-link` et à la PR [#141](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/141).
Aucun déploiement Catalog, compte, changement Entra ou donnée de bourse n'a été effectué ; le
contrôle sur l'URL publique reste à faire après le merge.

L'alignement de l'accueil Catalog décrit ci-dessus est également limité au dépôt et à sa
PR [#129](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/129). Le contrôle local a utilisé une API mockée parce que l'API publique renvoyait
`503`; aucun changement Azure, DNS, Entra, Search Console, consentement distant ou donnée
de bourse n'a été effectué, et le smoke public reste à faire après le merge et le déploiement.

Le correctif du suivi du titre dans la recherche Catalog est limité au dépôt et à la PR
[#138](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/138). Le contrôle local a
utilisé un stub HTTP en mémoire pour deux références du même titre puis une réponse vide ;
aucun changement Azure, DNS, Entra, compte, migration ou donnée de bourse n'a été effectué.

Le correctif du centrage du loader de recherche Catalog est limité au dépôt, à la branche
`fix/catalog-search-loader-centered` et à sa PR [#160](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/160). Le contrôle local a utilisé une API
mockée uniquement pour maintenir la recherche externe en chargement ; aucun changement Azure,
DNS, Entra, compte, migration ou donnée de bourse n'a été effectué.

Le correctif du retour OAuth Catalog est également limité au dépôt : aucun déploiement
Catalog, compte ou changement du locataire Entra n’a été effectué. Le contrôle public après
mise en ligne reste à faire.

La simplification de l'inventaire Catalog est limitée au dépôt, à la branche
`fix/catalog-inventory-ux` et à la [PR #169](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/169).
Aucun déploiement Catalog, changement Azure/Entra, compte, donnée de catalogue ou appel API
distant n'a été effectué ; le contrôle authentifié et le smoke avec une API joignable restent
à faire après le déploiement.

### Azure

| Ressource | État | Depuis |
|---|---|---|
| Base SQL | `S0` (`Standard`, 10 DTU, 250 Go), sans pause automatique ; passage à 10 DTU rapporté comme déjà effectué dans le portail ; l'état réel après le déploiement infra échoué du 2026-09-23 reste à vérifier | `2026-09-23` |
| Sondes de santé | Paramètres API posés dans le dépôt (`/health`, port `8080`, `L0-6`) ; Azure non modifié | — |
| Container Apps | Bicep : `api`, `website`, `catalog` à `minReplicas: 1`, BackOffice et Scan à `minReplicas: 0` avec cooldown 3 h ; le run du 2026-09-23 a échoué sur le schéma des deux apps et l'état Azure après l'échec n'est pas relevé. `worker` reste à `minReplicas: 0`, `maxReplicas: 1`, privé et `Running` avant ce run | `2026-09-23` |
| API Entra | `/health` répond 200 et les PUT BackOffice fonctionnent après le déploiement du correctif audience + rôles ; le correctif de page blanche reste côté image BackOffice | `2026-09-03` |
| Locataire Entra External ID | Créé : `Vole Papillon Damour`, tenant ID `b23c80b3-9776-4840-8255-fcbf3b3500fd`, domaine `volepapillondamour.onmicrosoft.com`, France/Europe, rattaché à l'abonnement `Florian - 15-07-2026` | `2026-09-02` |
| Application Graph de suppression | Créée par `Configure-EntraApps.ps1` ; permissions/consentements et principal utilisés par le worker dev vérifiés dans le flux de déploiement | `2026-09-02` |
| Application Graph — gestion des comptes | Le code et le script exigent désormais `User.ReadWrite.All`, `User.EnableDisableAccount.All`, `Application.Read.All` et `AppRoleAssignment.ReadWrite.All` ; le consentement/attribution de la nouvelle permission et le retest `accountEnabled` restent à faire | `2026-09-16` |
| Secret Graph dans Key Vault | Renseigné hors dépôt pour le worker dev ; les noms des secrets GitHub sont conservés sans leurs valeurs | `2026-09-02` |
| ACS Email | `vpd-acs-email-dev` dans `rg-vpd-dev`, données en France, domaine `mail.volepapillondamour.fr`, expéditeur `DoNotReply@mail.volepapillondamour.fr` ; propriété, SPF, DKIM et DKIM2 vérifiés, DMARC ACS `NotStarted` | `2026-09-06` |
| ACS Communication Service | `vpd-acs-comm-dev`, lié au domaine Email vérifié, endpoint `https://vpd-acs-comm-dev.communication.azure.com` | `2026-09-06` |
| ACS runtime | Worker `vpd-worker-id-dev` autorisé par `Communication and Email Service Owner`; secret webhook dans `vpd-kv-dev`, référence Key Vault active sur l'API, envoi Worker activé | `2026-09-06` |
| Event Grid ACS | `vpd-acs-email-delivery-reports-dev`, événement `Microsoft.Communication.EmailDeliveryReportReceived`, webhook API `/integrations/acs/email-delivery-reports` et header partagé configurés | `2026-09-06` |
| API catalogue | Image `vpdacrdev.azurecr.io/vpd-api:5601c2e` déployée avec le Worker par `Books runtime - deploy` run `34050215862`; `/health`, `/catalog/search`, `/catalog/sitemap.xml` et metadata BnF/Open Library répondent `200` | `2026-09-06` |
| Catalogue public | Image `vpdacrdev.azurecr.io/vpd-catalog:5601c2e` déployée par `Catalog - deploy` run `34050216526`; `/`, `/robots.txt`, `/sitemap.xml` répondent `200`, les routes privées sont `noindex` côté HTML et en-tête | `2026-09-06` |
| Catalogue public — légal/analytics | Commit `e232d0f` déployé par `Catalog - deploy` runs `34165470413` et `34165490064`; routes légales en `200`, consentement et chargement post-accord de Clarity/GA4 vérifiés | `2026-09-08` |
| Runtime Books | API `vpd-api:5601c2e` et Worker `vpd-worker:5601c2e` construits depuis le même commit ; migrations EF déjà appliquées, rollout réussi | `2026-09-06` |
| Plafonds journaliers App Insights | Déclarés dans `main.bicep` à 1 Go/jour par composant ; confirmation post-déploiement à relever | `2026-09-04` |
| Règles d'alerte | Déclarées dans `main.bicep` : heartbeat absent, annonces en retard, file d'alertes en retard et metadata API au-delà de 3 s ; confirmation post-déploiement à relever | `2026-09-07` |

### DNS — `volepapillondamour.fr`

Domaine détenu et administré par l'association, main pleine et entière.

| Enregistrement | Lot | Posé ? | Le |
|---|---|---|---|
| `TXT` propriété + SPF + DKIM sur `mail` | `L0-8` | Oui — `TXT mail = "ms-domain-verification=57bdf09a-9c44-4816-b564-9a700cb19d07"`; `TXT mail = "v=spf1 include:spf.protection.outlook.com -all"`; CNAME `selector1-azurecomm-prod-net._domainkey.mail.volepapillondamour.fr` et `selector2-azurecomm-prod-net._domainkey.mail.volepapillondamour.fr` → sélecteurs correspondants `azurecomm.net` | `2026-09-06` |
| `DMARC` | `L0-8` | Oui — `TXT _dmarc.mail = "v=DMARC1;p=none;"` | `2026-09-02` |
| `TXT` Search Console | `L0-8` | Oui — déjà présent | `2026-09-02` |
| `CNAME` + `TXT asuid` sur `livres` | **Palier 2** — `livres` → `vpd-catalog-ca-dev.mangoground-a76d7dbc.westeurope.azurecontainerapps.io`, TXT `asuid.livres` avec le jeton ACA | Oui — certificat managé `livres.volepapillondamour.fr-vpd-cae--260904173001`, binding SNI `Secured` | `2026-09-04` |
| `CNAME` + `TXT asuid` sur `scan` | **Palier 2** — `scan` → `vpd-scan-ca-dev.mangoground-a76d7dbc.westeurope.azurecontainerapps.io`, TXT `asuid.scan` avec le même jeton ACA | Oui — certificat managé `scan.volepapillondamour.fr-vpd-cae--260904173447`, binding SNI `Secured` | `2026-09-04` |

### Entra

| Élément | État |
|---|---|
| Locataire | Créé : `b23c80b3-9776-4840-8255-fcbf3b3500fd` (`volepapillondamour.onmicrosoft.com`) |
| Enregistrements d'application | Créés en réel le `2026-09-02` par `Configure-EntraApps.ps1` : `vpd-api-dev` → `ebc68507-2c07-4bab-9448-2d6d489c6112` ; `vpd-catalog-dev` → `9ceb5499-d273-4d7c-b0d0-047eff9f0541` ; `vpd-scan-dev` → `cabcb17b-537f-4d87-956b-60477103e0ec` ; `vpd-backoffice-dev` → `b5e7446e-2e87-4eed-8a6a-d40b3c913c9c` ; `vpd-caisse-dev` → `427c90de-bf59-4b01-af63-dc0799248496` |
| URI publiques | Vérifiées dans le portail après authentification MFA : `vpd-catalog-dev` contient `https://livres.volepapillondamour.fr` et `vpd-scan-dev` contient `https://scan.volepapillondamour.fr`, en conservant les URI locales/techniques existantes. |
| ApiClientId / portée | `ebc68507-2c07-4bab-9448-2d6d489c6112` / `api://ebc68507-2c07-4bab-9448-2d6d489c6112/access_as_user` |
| Comptes administrateurs recréés | `florian.drevet_magellangroup.eu#EXT#@volepapillondamour.onmicrosoft.com` — rôle `Administration` attribué puis vérifié le `2026-09-02 21:47:41` |
| Appareils de caisse mis à jour | **Aucun** — voir `L0-10` et `L0-11`, ils ne se mettent pas à jour tout seuls |

### Appareils de caisse

**Liste à tenir, elle ne se déduit de rien** — c'est ce qu'on cherchera à chaque
livraison, et le jour où `/auth/login` disparaît, un appareil oublié est un appareil hors
service.

| Appareil | Modèle / Android | Version installée | Mise à jour le |
|---|---|---|---|
| *(à recenser en `L0-10`)* | | | |

Le **magasin de clés de signature** de l'APK n'existe pas encore. Le choix actuel est le
build direct de l'application ; noter ici plus tard *où le magasin sera conservé et qui en
aura une copie* — jamais son mot de passe. Sa création et la redistribution signée sont
reportées.

### Secrets GitHub

*Les noms seulement, jamais les valeurs.*

| Secret | État |
|---|---|
| `ENTRA_GRAPH_CLIENT_ID` | Présent dans l'environnement `development` |
| `ENTRA_GRAPH_CLIENT_SECRET` | Présent dans l'environnement `development` ; valeur jamais écrite dans le dépôt |

### Variables GitHub

| Variable | État |
|---|---|
| `CATALOG_GOOGLE_ANALYTICS_MEASUREMENT_ID` | `G-GBHC67EGGF`, identifiant public GA4 dédié au Catalogue |
| `CLARITY_PROJECT_ID` | `yerabb7gnt`, identifiant public Clarity dédié au Catalogue |
| `GOOGLE_ANALYTICS_MEASUREMENT_ID` | `G-D67DMFCTDG`, identifiant GA4 du Website conservé sans réutilisation par le Catalogue |

### Analytics et référencement

| Service | État |
|---|---|
| Microsoft Clarity | Projet `Vole Papillon d'Amour Catalogue`, URL `https://livres.volepapillondamour.fr`, identifiant `yerabb7gnt`; script vérifié après consentement |
| Google Analytics 4 | Propriété `Vole Papillon d'Amour Catalogue`, flux `Catalogue Vole Papillon d'Amour`, identifiant de mesure `G-GBHC67EGGF`, stream `15735961796`; script vérifié après consentement |
| Google Search Console | Propriété de domaine `sc-domain:volepapillondamour.fr`; sitemap `https://livres.volepapillondamour.fr/sitemap.xml` soumis le `2026-09-08`, « Opération effectuée », 3 pages découvertes |

---

## Mesures faites

| # | Sujet | Résultat | Le |
|---|---|---|---|
| Catalogue/admin — perf (avant / après) | Avant, App Insights 14/11 : `/catalog/search` Roman p50/p90 3,5/3,9 s ; overview 5,0/10,3 s. Relevé local 15/11 : statistics 13,4 ms, bénévoles 26,2 ms, flow 155,2 ms, stats de bourse 120,1 ms (cinq appels chacun). Pas de nouvelle mesure à la validation finale : daemon Podman/Docker indisponible ; le relevé local n'est pas directement comparable à la production. Voir `docs/features/perf-catalogue-admin/perf/README.md`. | 2026-11-15 |
| Scan — latence des notices (App Insights, échantillon 24 h) | Endpoint metadata p95 3,50 s; SQL p95 ~5,8 ms/0 échec; BnF 25 timeouts; Open Library p95 ~954 ms; Google Books 103 HTTP 400, p95 ~670 ms | 2026-10-22 |
| `QT-01` | Couverture des sources bibliographiques | — | — |
| `QT-02` | Déclencheur planifié à zéro réplica | **Passé pour le timer historique `AccountDeletionSweepFunction`** : 28 `Executing`, 28 `Succeeded`, 28 messages de fin, sans trou sur la fenêtre UTC `2026-09-03 16:45`–`19:05` dans `vpd-law-dev` ; le nouveau heartbeat `Sweep` reste à observer après rollout | 2026-09-04 |
| `QT-03` | Lecture du code-barres au navigateur | Campagne `S0-4` déclarée réussie sur 300 livres ; sous-mesures détaillées non consignées | 2026-09-03 |
| `QT-04` | Dimensionnement Entra | Coût tranché : gratuit à notre échelle | doc |
| `QT-07` | Connexion seule, sans inscription | — | — |
| `QT-08` *(partie jeton, `L0-12`)* | Durée de vie des jetons hors ligne | — | — |
| `QT-08` *(partie geste, `P1-5`)* | Scan possible hors ligne après 48 h | — | — |
| `QT-09` | Tenue de `S0` sur disque dur | — | — |
| `P1-9` | Mesures SQL et traitement sur dataset de développement | Non chiffré : aucun benchmark reproductible n'a été exécuté dans cette reprise ; ne pas inventer de cadence ou de volume | 2026-09-04 |
| `Catalogue legal/analytics` | Déploiement et consentement vérifiés sur le domaine public ; scripts Clarity/GA4 absents avant accord, présents après accord, retrait fonctionnel | 2026-09-08 |
| `Catalogue sitemap` | Soumission Search Console acceptée ; état « Opération effectuée », 3 pages découvertes | 2026-09-08 |

**Chiffres cibles du palier 0** *(à écrire en `S0-1`, avant la campagne — pas après)* :

| Mesure | Cible |
|---|---|
| Taux de lecture au premier essai | `≥ 90 %` |
| Taux de métadonnées trouvées | `≥ 85 %` |
| Cadence tenable au bout de 200 livres | `≤ 3 s par livre` |

---

## Tests manuels passés

| Test | Résultat | Le |
|---|---|---|
| Smoke post-merge — domaines publics | Catalogue `/`, `/robots.txt`, `/sitemap.xml` et Scan `/` répondent `200`; certificats ACA managés `Secured`/SNI confirmés | `2026-09-05` |
| Smoke SEO post-déploiement — catalogue | `/` contient `index, follow`; `/compte` et `/administration` contiennent et renvoient `noindex, nofollow`; `robots.txt` et `sitemap.xml` répondent `200` | `2026-09-05` |
| Smoke post-merge — sécurité API/catalogue | `/catalog/me/watchlist` sans jeton répond `401`; `/compte` et `/administration` portent `X-Robots-Tag: noindex, nofollow` | `2026-09-05` |
| `Books runtime - deploy` `33924236821` | Build/push API + Worker sur le tag partagé `6a5a736`, migrations non requises, rollout des deux Container Apps réussi | `2026-09-05` |
| `Books runtime - deploy` `33929828651` | Build/push API + Worker sur le tag partagé `dcc0c23`, correctif suppression de compte, migrations non requises et étapes SQL/firewall ignorées, rollout des deux Container Apps réussi | `2026-09-05` |
| `Scan - deploy` `33924618301` | Image Scan reconstruite depuis `64c347e`, wildcard MSAL déployé, rollout réussi | `2026-09-05` |
| Smoke runtime API après les rollouts | `/health`, `/catalog/fairs/next`, metadata ISBN BnF/Open Library répondent `200`; les domaines publics catalogue et Scan répondent également `200` | `2026-09-05` |
| Smoke test Aspire — `GET /books/9783140464079/metadata` via `http://localhost:5257` | `200 OK` après redirection HTTPS ; notice « Le petit prince » renvoyée par Open Library | `2026-09-03` |
| Démarrage Functions worker via Aspire | `AccountDeletionSweepFunction` découverte ; host lock acquis ; aucune erreur DI ni erreur de listener | `2026-09-03` |
| `QT-02` — observation du timer historique dans `vpd-law-dev` | 28 exécutions, 28 succès, 28 complétions sur la fenêtre UTC observée, sans trou ; le nouveau `Sweep` reste à relever après déploiement | `2026-09-04` |
| POC Scan — détection caméra live sur iPhone | Détection réussie et parcours jusqu'à la fiche | `2026-09-03` |
| POC Scan — détection à partir d'une photo sur iPhone | Détection réussie et parcours jusqu'à la fiche | `2026-09-03` |
| Scan public — fiche BnF `9782070612758` après `Scan - deploy` `33778535757` | `200 OK`, couverture chargée dans Chrome (`103 × 150`) | `2026-09-03` |
| Campagne `S0-4` — 300 livres réels | Test manuel déclaré concluant ; le flux a fonctionné sur les 300 livres, sans relevé chiffré des sous-mesures | `2026-09-03` |
| Smoke post-merge — Catalogue légal/analytics | Les cinq routes légales, `/robots.txt` et `/sitemap.xml` répondent `200`; le rendu initial ne contient pas de scripts d’audience | `2026-09-08` |
| Consentement Catalogue — accord puis retrait | Le choix personnalisé charge `https://www.clarity.ms/tag/yerabb7gnt` et `https://www.googletagmanager.com/gtag/js?id=G-GBHC67EGGF`; « Gérer les cookies » rouvre la bannière et le refus la ferme sans erreur console | `2026-09-08` |
| Search Console — sitemap Catalogue | `https://livres.volepapillondamour.fr/sitemap.xml` soumis dans `sc-domain:volepapillondamour.fr`; retour « Sitemap envoyé », puis tableau « Opération effectuée », 3 pages découvertes | `2026-09-08` |

> Un test manuel non consigné sera refait. Noter au minimum : quoi, quand, et ce qui a été
> observé — pas seulement « OK ».

---

## Journal

Une ligne par session de travail. Le plus récent en haut.

| Date | Machine | Ce qui a avancé |
|---|---|---|
| 2026-12-29 | Windows — `VPD-dvd-vinyles-socle` | Socle DVD-V1 des fiches, du stock et des écarts. Accès internes authentifiés, migration additive et tests ciblés. Aucun déploiement ni traitement Worker ajouté. |
| 2026-12-14 | Windows — `Vole-Papillon-Damour-azure-errors-20261211` | **Rebase et livraison Azure erreurs/performance.** Résolution des conflits de #440 en conservant la correction de clôture de sessions arrivée dans `main` via #442; aucun doublon code/test. Après rebase : Application 887/887, Blob 1/1, Catalog 81/81, build Catalog et Graphify réussis. L’utilisateur a refusé la hausse CPU; fusion/rollout attendent les contrôles CI. |
| 2026-12-11 | Windows — `Vole-Papillon-Damour-azure-errors-20261211` | **Erreurs Azure DEV et latence.** Triage read-only du workbook/App Insights (7 jours); la fermeture des sessions a été corrigée séparément par la PR #442. La PR #440 retire le contrôle Blob redondant et borne le SSR à 6 s pour livres/œuvres/livres similaires. Après rebase : Application 887/887, Blob ciblé 1/1, Catalog ciblé 81/81, build Catalog et Graphify réussis. Aucun changement de ressources, secret ou déploiement à ce stade. [PR #440](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/440) ouverte vers `main`. |
| 2026-12-07 | Windows — `VPD-book-discard` | **Recherche Scan — jeter un exemplaire.** Ajout d’une action confirmée réservée au rôle Tri, d’un mouvement `Discard` idempotent à quantité `-1` et de la mise à jour du stock affiché; le compteur des ventes reste inchangé et la réimpression d’étiquette est conservée. Builds API et Scan réussis; tests automatisés, contrôle navigateur authentifié et essai imprimante non exécutés. Graphify et `git diff --check` réussis. Aucun changement Azure ou déploiement. [PR #433](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/433) ouverte vers `main`. |
| 2026-11-22 | Windows — `VPD-scan-home-book-search-label` | **Scan — déplacer la recherche ISBN sur une page et réimprimer l’étiquette.** Après confirmation utilisateur de la fusion et du déploiement de la PR #419, remplacement de la carte intégrée à l’accueil par un bouton vers `/recherche-livre`; page dédiée avec saisie/caméra, fiche publique et bouton de réimpression qui réutilise `/etiquette?isbn=…`. Scan 413/413, build réussi avec route lazy (`17,88 kB`), `graphify update .` et `git diff --check` réussis. Le bundle initial dépasse le budget de 166,13 kB. Test responsive Chrome à 320 px ; contrôle visuel authentifié et imprimante réelle en attente d’une session Entra. Aucun changement API/Azure ni déploiement. Branche `feat/scan-home-book-search-and-label-reprint` ; PR à ouvrir vers `main`. |
| 2026-11-22 | Windows — `VPD-scan-isbn-search` | **Scan — recherche de fiche ISBN depuis l’accueil.** Dans le worktree `VPD-scan-isbn-search` (`feat/scan-isbn-search`), saisie ISBN-10/13 normalisée ou scan caméra, consultation de l’endpoint public du catalogue, fiche avec disponibilités et état explicite en cas de 404 ou d’indisponibilité. Suite Scan 407/407, build de production et `graphify update .` réussis ; `git diff --check` réussi. Le bundle initial dépasse le budget Angular de 173,12 kB. La connexion Entra empêche le contrôle navigateur authentifié ; test de largeur 320 px sans débordement. Aucun changement Azure ni déploiement. [PR #419](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/419) ouverte vers `main`, non fusionnée. |
| 2026-11-22 | Windows — `VPD-manual-request-create-person` | **Demandes manuelles — créer une fiche sans recherche.** Le bouton Personnes et `newRequester()` ne bloquent plus la création avant recherche; la recherche reste disponible pour réutiliser une fiche. Build Catalog, `git diff --check` et Graphify passent. Tests automatisés non lancés; revue visuelle authentifiée bloquée par l’écran Entra. Aucun changement de schéma ni déploiement. [PR #417](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/417) ouverte vers `main`, non fusionnée. |
| 2026-11-15 | Windows — `Vole-Papillon-Damour-perf-catalogue-admin` | **Portail Catalog — tâches 14–15.** États de chargement par bloc, squelettes, reprise locale et réponses tardives ignorées. Specs ciblées 95/95 ; suite Catalog 659/663 avec quatre échecs reproduits sur les fichiers inchangés de `origin/main` (3 AccountCard, 1 CatalogAccountPage). Build Catalog, build BackOffice et tests .NET 1 164/1 164 réussis. Les contrôles bootstrap BackOffice passent 4/6 (deux attentes du script ne correspondent pas au bootstrap conditionnel présent sur `main`). Vérification réseau/seed impossible faute de daemon Podman/Docker ; les mesures locales précédentes et App Insights avant correctif sont conservées dans le rapport. Le contrôle visuel authentifié à 390/1 440 px reste en attente, l’outil Computer Use ayant arrêté le navigateur par garde de sécurité. Aucun changement Azure ni déploiement. PR à ouvrir après validation finale. |
| 2026-11-14 | Windows — `VPD-ci-book-favorites-after-merge-20261114` | **CI après le merge des coups de cœur.** La CI #43627523795 a échoué sur les valeurs par défaut de `RecommendationOptions` et une assertion d’annulation concurrente. Restauration du défaut modèle et remise à zéro du tableau avant le binding; tests DI ajoutés. Le test concurrent n’utilise plus de délais fixes et passe 10/10 exécutions; Infrastructure 255/255, Application 759/759, builds API/Worker Release réussis. Pas de déploiement par Codex. La [PR #395](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/395) est ouverte vers `main`; les contrôles CI passent. |
| 2026-11-14 | Windows — `VPD-book-favorites-production-20261114` | **Suivi de mise en production des coups de cœur.** Diagnostic de l’API `0000032` en `CrashLoopBackOff` (`Recommendations:HeartThresholds`) et correction du binding. La recherche ajout de coup de cœur filtre les résultats aux éditions françaises; le texte, l’état vide, le consentement du profil et la navigation ont été ajustés. Builds API, Worker et Catalog réussis; vérification responsive headless à 390 et 1 440 px; tests automatisés non lancés; Graphify actualisé. La [PR #394](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/394) a été fusionnée; Books runtime et Catalog ont été déployés, et la route protégée répond désormais 401 sans authentification. La CI post-merge a révélé un défaut de valeurs par défaut et un échec intermittent de test; voir l’entrée de suivi ci-dessus. |
| 2026-11-14 | Windows — `Vole-Papillon-Damour-book-favorites` | **Coups de cœur et suggestions personnalisées.** T0–T25 implémentés : déclarations anonymes et membres, suggestions pondérées par cœurs, accueil Catalog, préférence d’e-mail, campagne avant bourse pilotée en administration et compteur E10 au Scan. Backend 1 397/1 397, Scan 346/346, build Catalog/Scan/backend et compilation Bicep réussis. Catalog 630/634, les quatre échecs de dialogue de demandes manuelles/carte de compte sont préexistants sur `origin/main`. E2/E3 vérifiés localement à 390 et 1 440 px. La [PR #392](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/392) a été fusionnée et déployée; la migration favorites est appliquée. Après déploiement Infra #43621670567, l’API a démarré en échec sur `Recommendations:HeartThresholds`; voir la PR de suivi dans l’entrée de session du 2026-11-14. |
| 2026-11-13 | Windows | **Scan — latence de la caisse.** Depuis origin/main (1716dc5a) dans VPD-scan-cash-lookup-latency-20261113, la ligne caisse apparaît dès le résultat local sans attendre les métadonnées; App Insights mesure séparément le catalogue IndexedDB, la fiche rare, l’enrichissement et la mise en cache. Le navigateur mesurait l’endpoint metadata à p95 1,695 s contre ~0,31 s côté API. Scan 338/338, bootstrap 6/6 et build passent; le budget initial reste dépassé de 16,86 kB. Graphify actualisé. La [PR #391](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/391) est ouverte, non fusionnée; aucun déploiement ni changement Azure. Examiner les événements le lendemain de la fusion et du déploiement Scan. |
| 2026-11-11 | Windows | **Scan — reprise de la caméra caisse.** Depuis `origin/main` (`6723b05d`) dans `VPD-scan-cashier-camera-continuity-20261111`, réacquisition unique après une piste vidéo terminée, pause de lecture conservée pendant le traitement d’un scan, et bouton « Réessayer la caméra » si la réouverture échoue. Suite Scan 336/336, build et bootstrap 6/6 passent; le bundle initial dépasse son budget existant de 13,62 kB. Graphify 19 082 nœuds. La [PR #389](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/389) est ouverte, non fusionnée; aucun déploiement. |
| 2026-11-11 | Windows | **Scan — en-tête du compte et aperçu caméra.** Depuis `origin/main` (`c493fe2f`) dans `VPD-scan-cashier-camera-followup` (`fix/scan-cashier-camera-header-20261111`), le nom du compte scanné (ou « Anonyme ») apparaît sans préfixe et se tronque proprement; la zone caméra est pleine largeur, un peu plus haute, et ne montre plus la consigne de mise au point par défaut. Tests Scan 318/318, build et bootstrap 6/6 réussis. Graphify a extrait l’AST mais le rapport HTML dépasse la limite de visualisation à 9 402 nœuds. Pas de déploiement de ce suivi. [PR #382](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/382) ouverte, non fusionnée. |
| 2026-11-11 | Windows | **Scan — écran de caisse compact.** Depuis `origin/main` dans `VPD-scan-cashier-refresh` (`feat/scan-cashier-layout-20261111`), déplacement du scan de carte client et de l’accueil dans l’en-tête, affichage du client associé/anonyme, réduction de l’aperçu caméra et du dock pour libérer la liste des livres. Actions du dock : annuler le dernier, saisir un code, valider. Tests ChromeHeadless 317/317, build Scan et tests bootstrap 6/6 réussis. Graphify a extrait l’AST mais n’a pas régénéré le rapport, qui dépasse la limite de visualisation avec 9 402 nœuds. L’utilisateur a confirmé que la [PR #381](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/381) a été fusionnée et déployée. |
| 2026-10-30 | Windows | **Worker — baisse du volume de logs console.** Dans `VPD-worker-console-log-volume-20261030`, le runtime Functions passe par défaut à `Warning`, tandis que les résumés applicatifs, résultats d’exécution, avertissements et erreurs restent accessibles. En production, seuls les logs `Information` des SDK Azure/Durable sont filtrés de la console. Tests Worker 21/21; Graphify et `git diff --check` réussis. Investigation Azure en lecture seule, aucune purge ni déploiement. [PR #355](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/355) ouverte et non fusionnée. Vérifier les logs utiles et la baisse d’ingestion après déploiement. |
| 2026-10-22 | Windows | **Catalog — compteur d’accueil.** Le compteur de la recherche couvre tous les titres publics, y compris sans stock ; le chargement des huit nouveautés disponibles est séparé et un couple `totalCount` / `hasMore` incohérent ne s’affiche pas comme valeur exacte. Build Catalog réussi ; tests non lancés. API de production HTTP 503, donc contrôle live impossible. Graphify a réextrait l’AST, mais le rendu HTML dépasse la limite de 8 546 nœuds. Aucun déploiement ni accès aux données. [PR #330](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/330) ouverte, non fusionnée. |
| 2026-10-22 | Windows | **Scan — verdict immédiat et notice progressive.** Dans le worktree `Vole-Papillon-Damour-scan-progressive-metadata-20261022`, la décision locale « Jeter »/« Garder » arrive avec l’enregistrement; la notice et sa couverture se chargent sur squelettes, avec une icône rouge et une consigne de saisie manuelle si aucune fiche Internet n’existe. Enquête App Insights en lecture seule : endpoint metadata p95 3,50 s, SQL p95 ~5,8 ms sans échec, BnF 25 timeouts, Open Library p95 ~954 ms, Google Books 103 HTTP 400 (p95 ~670 ms); cause des 400 non confirmée faute de corps de réponse. Tests Scan 304/304, build, diff check et Graphify réussis; fixture responsive 320/390/1440 sans débordement. Smoke authentifié MSAL reste à faire. Aucune modification Azure ni aucun déploiement. [PR #321](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/321) ouverte, non fusionnée. |
| 2026-10-20 | Windows | **Catalog — finition de la fiche livre.** Depuis `origin/main` dans le worktree `VPD-catalog-book-detail-polish`, conservation du lien vers les éditions sous la couverture, suppression du doublon et de la mention sur les données personnelles ; le carrousel masque la barre de défilement et place les flèches à ses deux extrémités. Build Catalog réussi ; contrôle Chrome desktop et 390 × 844 avec API fictive, aucun débordement ; tests automatisés non lancés. L’API réelle était suspendue. Graphify a réextrait l’AST, sans visualisation HTML au-delà de 8 272 nœuds. Aucun déploiement ni accès aux données réelles. [PR #295](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/295) ouverte, non fusionnée. |
| 2026-10-20 | Windows | **Catalog — recherche et navigation simplifiées.** Depuis `origin/main` dans le worktree `VPD-catalog-search-filters-20261020`, tous les genres renvoyés apparaissent dans `/recherche`, le contrôle des livres épuisés disparaît de l’interface et la barre est centrée. « Catalogue par genre » est retiré des menus et du pied de page ; la navigation cesse aussi de charger la liste de genres. Tests ciblés 58/58 et build Catalog réussis ; suite complète 499/502 avec les trois échecs `AccountCardComponent` hors périmètre. Contrôle visuel desktop et 390 × 844 px ; API locale indisponible. Graphify a relu l’AST mais l’export HTML dépasse la limite de 8 239 nœuds. Aucun déploiement ; [PR #283](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/283) fusionnée le 20 octobre 2026. |
| 2026-10-15 | Windows | **Catalogue — retrait des références de rangement.** Depuis `origin/main` dans le worktree `Vole-Papillon-Damour-remove-book-locations`, reformulation des libellés d'administration et de scan et alignement des documents, contrats décrits et maquettes sur le modèle actuel. Le vocabulaire et les formulaires de signalement restent inchangés ; aucune fiche, donnée, migration ou API n'a changé. Builds de production Catalog et Scan, `graphify update .` et `git diff --check` réussis. Aucun test automatisé ni contrôle visuel navigateur lancé. [PR #260](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/260) ouverte vers `main`, non fusionnée. |
| 2026-10-01 | Windows | **Infrastructure — ressources minimales ACA.** Depuis `origin/main` dans le worktree `Vole-Papillon-Damour-aca-minimum-resources`, les six Container Apps DEV utilisent `0.25` vCPU / `0.5Gi` par réplique. Le template et les paramètres Bicep compilent avec des secrets factices locaux ; les avertissements ACS BCP081 préexistants restent. Documentation infra et mémoire mises à jour. `graphify update .` a reconstruit 16 613 nœuds. [PR #246](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/246) ouverte, aucun déploiement Azure effectué. |
| 2026-09-28 | Windows | **Catalog — fiche publique livre rare.** Depuis `origin/main` dans le worktree `Vole-Papillon-Damour-rare-book-detail-id`, les URLs publiques utilisent l’UUID, l’API maintient les slugs historiques et la fiche regroupe ses infos avant son panneau violet de sélection. Tests ciblés : Catalog 35/35, Application 455/455, endpoint API 5/5 ; build Catalog réussi. Suite Catalog 447/449 avec deux échecs AccountCard hors périmètre ; Playwright à 320/375/1440 px sans débordement, API simulée. Aucun changement externe ; [PR #245](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/245) ouverte vers `main`, non fusionnée. |
| 2026-09-22 | Windows | **Infrastructure — réduction SQL/ACA.** Depuis `origin/main` dans le worktree `Vole-Papillon-Damour-azure-cost-scaling`, alignement de `main.dev.bicepparam` sur Azure SQL `S0`/10 DTU ; BackOffice et Scan passent à `minReplicas: 0` avec réveil HTTP et cooldown de trois heures. Compilation du template et des paramètres Bicep réussie avec une clé de validation locale ; les avertissements ACS préexistants restent présents. `graphify update .` a ré-extrait le graphe ; aucun déploiement Azure n'a été effectué. |
| 2026-09-16 | Windows | **Scan — retrait du bandeau de persistance hors ligne.** Depuis `origin/main` dans le worktree `Vole-Papillon-Damour-remove-scan-offline-warning`, le bandeau compact ne s'affiche plus lorsque la seule alerte est « Données hors ligne non protégées » ; les alertes critiques et les autres états restent visibles, et la modal de protection est conservée. Validation : TDD rouge puis vert, 75 tests ciblés, 211 tests Scan ChromeHeadless, build de production et `git diff --check`. Graphify ré-extrait l’AST mais l’export HTML dépasse la limite de 5 114 nœuds ; le smoke Chrome local redirige `/tri` vers la connexion Entra, donc aucun contrôle authentifié, déploiement ou changement Azure. [PR #198](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/198) ouverte vers `main`, non fusionnée. |
| 2026-09-16 | Windows | **Catalog — permutation des espaces Catalogue/Inventaire.** Depuis `origin/main` dans le worktree `Vole-Papillon-Damour-inventory-catalogue-labels`, `Catalogue` est désormais le lien `/administration/catalogue` avec l’icône livre et le workspace fiche/stock ; `Inventaire` devient `/administration/inventory` avec l’icône boîte et la file de correction des métadonnées. Les badges, chargeurs et titres suivent la permutation ; le `/catalogue` public reste inchangé. Validation : TDD rouge/vert, 262 tests Catalog, build SSR/navigateur, smoke Chrome desktop/mobile à 390×844 et `git diff --check`. Graphify a mis à jour le code graph mais ne génère pas la visualisation HTML au-delà de 5 000 nœuds ; aucun déploiement ni merge, [PR #190](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/190) ouverte. |
| 2026-09-16 | Windows | **Scan — reprise après fermeture serveur.** Depuis `origin/main` dans le worktree `Vole-Papillon-Damour-fix-scan-closed-session`, détection d’une session `Completed` ou d’un `409 Book.ScanSessionClosed`, création d’une nouvelle session client et déplacement atomique des décisions déjà prises avec la demande de fermeture ; une session déjà fermée sans outbox restant est maintenant considérée comme clôturée. Le résumé distingue « décision enregistrée » et « décision à prendre ». Validation : TDD rouge puis vert, 210 tests Scan ChromeHeadless, build production, 6 contrats bootstrap, smoke Chrome du shell local à la largeur mobile sans débordement et `git diff --check` ; `graphify update .` a ré-extrait le graphe mais l’export HTML dépasse la limite de 5 110 nœuds. Aucun déploiement ni contrôle connecté réel ; [PR #194](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/194) ouverte vers `main`, non fusionnée. |
| 2026-09-15 | Windows | **Scan — fin de session et confirmation mobile.** Depuis `origin/main` dans le worktree `Vole-Papillon-Damour-scan-session-fix`, conservation de la route `/tri/fin` et du résumé après recréation du composant, suppression du faux état de fermeture à réessayer après synchronisation concurrente, et feuille de confirmation tactile responsive. Validation : TDD rouge puis vert, 205 tests Scan ChromeHeadless, build de production, 6 contrats bootstrap, Graphify et `git diff --check` ; contrôle connecté téléphone/API réelle restant à faire, aucun déploiement ni merge. [PR #185](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/185) ouverte. |
| 2026-09-15 | Windows | **Catalog — recherche disponible par défaut.** Depuis `origin/main` fraîchement récupéré dans le worktree `Vole-Papillon-Damour-catalog-search-available-only`, l'onglet `/recherche` charge avec `availability=available`, coche « Disponible maintenant » et y revient après réinitialisation ; `/catalogue` garde son périmètre complet. Validation : TDD rouge puis vert, 27 tests ciblés, 210 tests Catalog, build SSR/navigateur, Graphify, `git diff --check` et smoke Chrome desktop ; l'API locale n'était pas démarrée, aucun déploiement ni changement hors dépôt, [PR #176](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/176) ouverte. |
| 2026-09-15 | Windows | **Catalog — simplification de l'inventaire.** Depuis `origin/main` dans le worktree `Vole-Papillon-Damour-inventory-ux`, suppression des encarts d'ajustement/historique et du bouton « Afficher toutes les fiches », conservation du chargement paginé côté API, loader annulaire pendant l'actualisation et recherche automatique après 2 secondes d'inactivité. Validation : TDD rouge puis vert, 209 tests Catalog, 223 tests Application, build SSR/navigateur, Graphify et `git diff --check` passants ; la [PR #169](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/169) est ouverte. Aucun déploiement ni changement hors dépôt. |
| 2026-09-12 | Windows | **Catalog — centrage du loader de recherche.** Depuis `origin/main` fraîchement récupéré dans le worktree `Vole-Papillon-Damour-catalog-search-loader-centered`, ajout d'une zone de chargement de 150 px centrée sous l'en-tête de « Pas encore dans la bourse aux livres », sans toucher au loader partagé ni aux contrats. Validation : TDD rouge puis vert, 183 tests ChromeHeadless Catalog, build SSR/navigateur, Graphify et smoke Chrome avec API mockée à la taille par défaut, 390×844 et 320×740 sans débordement. Aucun déploiement ni changement hors dépôt ; PR [#160](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/160) ouverte. |
| 2026-09-12 | Windows | **Scan — accueil authentifié et statistiques.** Les deux actions secondaires deviennent des cartes tactiles équilibrées, avec une icône de graphique pour « Mes statistiques » et une icône de changement de compte. La route `/statistiques` possède son propre viewport fixe et son conteneur de scroll tactile ; les autres écrans conservent le verrouillage global. Validation : 186 tests ChromeHeadless et build de production Scan ; contrôle authentifié appareil/navigateur à faire, aucun déploiement. PR [#152](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/152) ouverte. |
| 2026-09-11 | Windows | **Catalog — toasts de validation de l’administration.** Depuis `origin/main` dans le worktree `Vole-Papillon-Damour-site-validation-toasts`, regroupement des succès et erreurs dans un toast fixe, accessible et fermable, avec remplacement atomique des états de feedback pour éviter les messages périmés. Validation : TDD rouge puis vert, 165 tests Catalog ChromeHeadless, build SSR/navigateur avec l’avertissement de budget initial connu, `graphify update .` et `git diff --check` ; smoke connecté à refaire, aucun déploiement ni changement hors dépôt. PR [#146](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/146) ouverte. |
| 2026-09-11 | Windows | **Catalog — sélection des statistiques par bourse.** Depuis `origin/main` dans le worktree `Vole-Papillon-Damour-admin-statistics-date`, les options de la liste des statistiques affichent désormais la date de la bourse (et sa plage si nécessaire) avant le nom et le statut, afin de distinguer les éditions qui partagent « Bourse aux livres ». Ajout d’une régression Angular avec deux bourses au même nom. Validation : test rouge puis vert, 161 tests Catalog ChromeHeadless, build SSR/navigateur, smoke local à 390×844 et 1280×900 sans débordement, `graphify update .` et aucun déploiement ni changement hors dépôt. |
| 2026-09-11 | Windows | **Catalog/Entra — synchronisation du `displayName`.** Depuis `origin/main` dans le worktree `Vole-Papillon-Damour-entra-name-claims`, l'API met à jour le `displayName` Graph depuis `givenName + surname` lors des requêtes membres, avec cache des succès et reprise après échec ; la projection locale reste disponible si Graph est indisponible. Ajout du script `Sync-EntraDisplayNames.ps1` pour les comptes existants, protégé par `-WhatIf`, avec 4 tests Pester. Validation finale : 368 tests backend, 160 tests Catalog, builds backend/Catalog, parse PowerShell, 4+5+9 tests Pester, Graphify et `git diff --check` passants. PR #140 mise à jour ; aucun changement Entra réel. |

| 2026-09-11 | Windows | **Catalog — accès administration depuis le badge.** Depuis `origin/main` dans le worktree `Vole-Papillon-Damour-admin-header-link`, suppression des liens `Espace administrateur` du header desktop et du drawer mobile, transformation du tag `Administration` en lien vers `/administration` et alignement à `42px` avec le bouton de compte. Validation : test rouge puis vert, 160 tests ChromeHeadless Catalog, build SSR/navigateur, `graphify update .` et `git diff --check` ; aucun déploiement ni changement hors dépôt. PR [#141](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/141) ouverte. |
| 2026-09-11 | Windows | **Catalog — suivi du titre au-dessus des éditions.** Depuis `origin/main` dans le worktree `Vole-Papillon-Damour-book-search-follow-ui`, déplacement du CTA œuvre au-dessus de la liste des références, texte explicatif entre toutes les éditions et édition précise, suppression des CTA œuvre par carte, absence du CTA quand la réponse externe est vide, et clés `track` uniques pour plusieurs ISBN d'une même œuvre. Validation : test rouge puis vert, 152 tests Catalog, build SSR/production, Graphify, `git diff --check` et smoke Chrome local desktop avec stub mémoire ; émulation mobile exacte indisponible, aucun déploiement. PR [#138](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/138) ouverte. |
| 2026-09-11 | Windows | **Catalog — panneau personnalisé du tri de la recherche.** Depuis `origin/main` (`359eea7`), remplacement du `select` natif de `/recherche` par un menu accessible qui conserve la pastille de déclenchement, affiche l’option active et ses descriptions, gère le focus/clavier et se ferme au clic extérieur. Validation TDD (RED/GREEN), 153 tests ChromeHeadless, build SSR/navigateur avec l’avertissement de budget initial connu, `graphify update .`, smoke desktop local à `127.0.0.1:4301` et rendu headless à `390×844` sans débordement. L’ouverture interactive du panneau en émulation mobile reste à refaire avec une surface dédiée ; aucun déploiement ni changement hors dépôt, PR à ouvrir. |
| 2026-09-11 | Windows | **Correctif branding Entra — suppression du fond derrière la carte.** Depuis `origin/main` dans le worktree `Vole-Papillon-Damour-entra-auth-card-background`, le CSS partagé des écrans de connexion et de création de compte force un canvas uni et supprime `background-image`, ce qui masque les barres de l'ancien asset déjà stocké dans le tenant. Le runbook et la mémoire sont alignés. Validation : test statique rouge puis vert, parse PowerShell, `graphify update .` et `git diff --check` ; Pester reste bloqué par l'absence du module Graph local. PR [#133](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/133) ouverte, aucun tenant ni déploiement modifié. |
| 2026-09-11 | Windows | **PR #129 — résolution des conflits publiée.** Depuis `origin/main` (`b359829`) dans le worktree `Vole-Papillon-Damour-pr129-conflicts`, conservation des changements main de Scan/administration et réconciliation des variantes `BookCardComponent` `list` et `home` avec les sections de l'accueil Catalog. La branche locale `fix/pr-129-conflicts` a publié la résolution sur `feat/catalog-home-sections`, head de la PR [#129](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/129). Validation : 139 tests Catalog, build de production, `graphify update .`, requête Graphify, `git diff --check` et contrôles Chrome à 1280/390 px sans débordement ; l'API locale était indisponible pendant le smoke, aucun déploiement. |
| 2026-09-11 | Windows | **Catalog — sections de l'accueil et cartes récentes.** Depuis `origin/main` dans le worktree `Vole-Papillon-Damour-catalog-home-sections`, ajout de « Par genres » et du callout « Avec un compte » après les livres rares, suppression de « Votre sélection » et ajout d'une variante de carte récente inspirée de la maquette, avec le placeholder conservé pour les couvertures absentes. Validation : test rouge puis vert, 128 tests Catalog, build de production, `graphify update .` et contrôles Chrome locaux à 1280/390×844 avec API mockée ; l'API publique a renvoyé `503`, aucun déploiement. Branche `feat/catalog-home-sections`, PR [#129](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/129) ouverte. |
| 2026-09-10 | Windows | **Website — formulation du film de Maxence.** Après la fusion de la PR #124, la description de « Vole, Papillon d’amour » devient « Le film qui raconte le combat de Maxence. ». Validation : test rouge puis vert, 74 tests ChromeHeadless, build SSR/prérendu, `graphify update .`, contrôle Chrome desktop/mobile à 390×844 sans débordement ; avertissements Angular connus, aucun déploiement. PR [#126](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/126) ouverte. |
| 2026-09-10 | Windows | **Website — libellés de la galerie.** Depuis `origin/main`, correction des descriptions du film consacré au combat de Maxence et du clip avec Michael Jones ; l’entrée de navigation devient « Photos et vidéothèque » et ses relais (footer, fil d’Ariane, titre) sont alignés. Validation : 74 tests ChromeHeadless, build SSR/prérendu, `graphify update .`, contrôle Chrome desktop/mobile à 390×844 sans débordement ; avertissements de budget Angular/CommonJS connus, aucun déploiement. PR [#124](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/124) fusionnée. |
| 2026-09-10 | Windows | **PR #113 — résolution des conflits publiée.** Depuis `origin/main` (`31fcead`) dans le worktree `Vole-Papillon-Damour-pr113-conflicts`, réconciliation de `feat/scanette-reprise-gestes-lots` avec le rail d’alertes et le positionnement caméra de `main`, en conservant les parcours reprise/statut/diagnostic, les contrôles de session et les évolutions backend/BackOffice. Le commit `823cbad` est publié sur le head de la PR #113, déclarée mergeable ; les deux checks CI sont en cours. Validation locale : 165 tests ChromeHeadless Scan, 5 contrats bootstrap BackOffice, 349 tests backend, builds Scan/BackOffice/backend et `graphify update .` ; aucun déploiement. |
| 2026-09-10 | Windows | **Catalog — refonte mobile de « Toutes les prochaines dates ».** La branche `fix/catalog-upcoming-dates-mobile-ui` sépare l'en-tête date/titre, les métadonnées et les actions de chaque carte, supprime la troncature des titres et adapte les boutons au tactile avec repli à 320 px. Validation : 121 tests ChromeHeadless Catalog, build SSR/navigateur, `graphify update .`, contrôles locaux à 320/390/768/1280 px avec API mockée ; l'API publique a renvoyé `503`, aucun déploiement. PR [#120](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/120) ouverte. |
| 2026-09-10 | Windows | **Catalog — alignement du header et état déconnecté.** Le lien « Le site de l’association » utilise la même hauteur de contrôle de 42 px que les liens desktop et reçoit leur soulignement orange au survol/focus ; le bouton « Mon compte » ne rend plus le rond vide lorsqu’il est déconnecté. Validation : 122 tests ChromeHeadless Catalog, build SSR/navigateur, `graphify update .` et contrôles Chrome à 1200/390 px sans débordement ; avertissement de budget initial Angular connu, aucun déploiement, PR [#117](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/117) ouverte. |
| 2026-09-10 | Windows | **Correctif Catalog — création de compte.** Après reproduction du retour OAuth sur la racine (`#code=...`) qui laissait l’accueil affiché, le shell initialise MSAL uniquement lorsqu’un callback est présent afin de restaurer `/compte`. Validation TDD : test rouge puis vert, 121 tests ChromeHeadless, build SSR/navigateur et `graphify update .` passants ; avertissement de budget initial connu, aucune ressource Entra ni déploiement modifié, PR à ouvrir. |
| 2026-09-09 | Windows | **Catalog — carte et agenda des prochaines bourses.** La PR [#110](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/110) met en avant la prochaine édition, réutilise les assets d’icônes du Website, restaure l’embed Google Maps après consentement dédié avec lien de repli, et liste toutes les futures bourses depuis `/asso-events`. Validation : 120 tests ChromeHeadless, build SSR/navigateur, `graphify update .` et `git diff --check` passants ; avertissement de budget initial Angular connu, aucun déploiement. |
| 2026-09-08 | Windows | **PR #99 — résolution des conflits.** Depuis `origin/main` (`fbf42fb`), intégration de `fix/audit-catalog-public` en conservant les lots Scanette et Catalog, les genres fournis par l’API, le périmètre `availability=available` et le lien Maps statique. L’option de consentement devenue inutile pour l’iframe a été retirée de la bannière et de la politique. Validation : 117 tests ChromeHeadless Catalog, build SSR/production et `graphify update .` ; avertissement de budget initial connu, aucun déploiement. |
| 2026-09-08 | Windows | **Audit catalogue/Scanette — lot 1.** Depuis `origin/main`, correction TDD de `API-01`, `API-02`, `API-03`, `API-07`, `SCAN-03`, `CAT-01` et `CAT-02` sur le worktree `fix/catalogue-scan-lot1`. Suites Application/API/Scan/Catalog et builds concernés passent localement ; aucune migration ni ressource distante n'a été modifiée. Le retest terrain hors ligne, la validation RGPD et l'arbitrage du nouveau filigrane restent à faire. |
| 2026-09-08 | Windows | **Catalogue — post-merge et setup final.** PR #94 fusionnée (`e232d0f`) ; `Catalog - deploy` `34165470413` et `34165490064` réussis. Smoke public : cinq routes légales, robots et sitemap en `200`; aucun script avant consentement, Clarity `yerabb7gnt` et GA4 `G-GBHC67EGGF` chargés après accord, retrait vérifié sans erreur console. Sitemap Catalogue soumis dans Search Console avec « Opération effectuée » et 3 pages découvertes. Les premières données analytics et le prochain crawl restent à relever. |
| 2026-09-07 | Windows | **Catalogue — mentions légales et mesure consentie.** Ajout des pages mentions légales, confidentialité, politique de cookies et accessibilité, avec les informations de l’association, l’hébergement Azure Container Apps, les droits, les comptes/listes/alertes et les limites encore à valider (durées de conservation, transferts, audit RGAA). Ajout d’une bannière permettant d’accepter, refuser ou personnaliser ; Microsoft Clarity et GA4 ne sont chargés qu’après consentement explicite. Création du projet Clarity `yerabb7gnt`, de la propriété/du flux GA4 avec l’identifiant `G-GBHC67EGGF`, et configuration des variables GitHub dédiées du Catalogue ; la variable Website `G-D67DMFCTDG` a été préservée. Le sitemap Catalogue est prêt dans Search Console mais son envoi final reste à confirmer. Validation locale : 103 tests ChromeHeadless, build SSR/production et smoke des quatre pages légales. |
| 2026-09-07 | Windows | **Footer dédié au Catalog.** Remplacement des liens Website « L'association / Maxence / Contact » par les parcours du catalogue (recherche, genres, prochaines dates, liste de recherche), le renvoi vers le site associatif et les pages légales locales. La grille passe à trois colonnes avec le rappel qu'aucune donnée n'est nécessaire pour consulter le catalogue. Validation : 87 tests ChromeHeadless, build SSR/navigateur et contrôles responsive à 1905/390 px ; PR et déploiement à faire. |
| 2026-09-07 | Windows | **Scanette — feedback caméra.** Les trois destinations affichent immédiatement « Scan détecté » avec un loader pendant la recherche du livre. La prévisualisation active est accessible au toucher/clavier et demande une remise au point via `single-shot`/`continuous` lorsque le navigateur expose ces contraintes, avec repli sur l'autofocus natif. Validation : 97 tests ChromeHeadless Scan, 4 tests bootstrap, builds production et développement et `graphify update .`. Aucun test réel avec navigateur/appareil caméra ni déploiement n'a été effectué ; PR [#89](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/89) ouverte. |
| 2026-09-07 | Windows | **Inscription publique External ID.** Le Catalog envoyait déjà `prompt=create` vers `/compte`, mais le flow External ID n'était pas provisionné ni associé à `vpd-catalog-dev`, ce qui pouvait renvoyer vers le parcours administrateur du tenant. Ajout de `Configure-EntraUserFlow.ps1` (Graph v1.0, email/mot de passe, nom affiché, association exclusive au Catalog, mode `-WhatIf`) et de 4 tests Pester ; documentation infra, identité et mémoire alignées. Aucun tenant réel, compte ou déploiement n'a été modifié ; la configuration et le retest live restent à faire après la PR. |
| 2026-09-07 | Windows | **Catalog — ajustements de l'accueil.** Le hero retire son quadrillage et ses cercles décoratifs, affiche le papillon officiel de l'association, précise « bourse aux livres », supprime le doublon de date et la flèche du bouton de recherche, et reformule le compteur en titres disponibles. Validation : 71 tests ChromeHeadless Catalog, build SSR/navigateur et contrôles visuels à 375, 768 et 1440 px ; aucun déploiement effectué. |
| 2026-09-07 | Windows | **Correctif d’alignement du header Catalog.** Le bouton « Mon compte » sort du groupe flex de navigation, les liens desktop sont centrés sur la même hauteur de contrôle et la bascule mobile intervient à 1040 px pour éviter le décalage et le débordement aux largeurs intermédiaires. Validation : 72 tests ChromeHeadless, build SSR/navigateur, `graphify update .` et contrôles Chrome lecture seule à 1200/1041/1040/390 px. PR et déploiement à faire. |
| 2026-09-06 | Windows | **Correctif Scanette — permission caméra répétée.** Après une lecture, le flux caméra reste ouvert et la détection est seulement mise en pause ; le choix « Garder »/« Écarter » reprend le même flux au lieu de rappeler `getUserMedia()`. Ajout de tests de reprise du flux et mise à jour du README Scan. Validation : 90 tests ChromeHeadless Scan et build de production passés ; aucun déploiement ni retest iPhone effectué. |
| 2026-09-06 | Windows | **BackOffice — comptes et rôles.** Depuis `origin/main` (`dba7127`) dans le worktree `feat/backoffice-account-roles`, ajout de l’onglet « Comptes et rôles » avec recherche, création de comptes Entra, rôles `Tri`/`Caisse`/`Administration` et garde-fou d’auto-révocation. Ajout des handlers CQRS, contrats/API, adaptateur Graph, permissions Entra/Bicep et régressions. Validation : 5 tests Application, 1 Infrastructure, 13 API, 17 BackOffice ChromeHeadless + bootstrap, builds BackOffice/API et compilation Bicep. Aucun consentement, secret, compte réel ou déploiement n’a été modifié ; PR à ouvrir. |
| 2026-09-06 | Windows | **Correctif de la liste de recherche du Catalog.** Le parcours « Suivre ce titre » pouvait rester visuellement sur « Ajout… » après la réponse API, car l’état plain-property du composant n’était pas replanifié par Angular zoneless. Ajout de `ChangeDetectorRef.markForCheck()` en fin de parcours et d’une régression ChromeHeadless avec observable différé. Validation : 59 tests Catalog et build production ; aucun déploiement effectué, PR à ouvrir. |
| 2026-09-06 | Windows | **Correctif Catalog compte/admin — en attente de déploiement.** Depuis `origin/main` dans `fix/catalog-account-admin`, le jeton d'accès API est maintenant la source du rôle `Administration`/`Admin`, `/compte` expose l'espace administration, les menus desktop/mobile le rendent atteignable, et le renouvellement MSAL interactif revient à l'URL privée sans afficher l'erreur générique. Validation locale : 65 tests ChromeHeadless Catalog, build production SSR et smoke SSR `/`, `/compte`, `/administration` en `200`. Le contrôle visuel mobile authentifié et le retest live après `Catalog - deploy` restent à faire ; aucun déploiement n'a été lancé. |
| 2026-09-06 | Windows | **Refonte Catalog `/compte` déconnecté — en attente de PR et déploiement.** Depuis une worktree dédiée basée sur `origin/main`, l'écran membre présente désormais le langage V2 du catalogue, trois bénéfices concrets, les actions séparées « Se connecter »/« Créer un compte » et un prompt d'inscription qui revient sur `/compte`, sans libellé Microsoft dans l'interface. Validation locale : 70 tests ChromeHeadless Catalog, build SSR/navigateur, `graphify update .`, smoke `200` avec `X-Robots-Tag: noindex, nofollow` et contrôle visuel desktop ; aucun déploiement n'a été lancé. |
| 2026-09-06 | Windows | **Catalogue — ajustements UX.** Les fiches n'affichent plus le prix sur place et ne proposent l'alerte que lorsqu'aucun exemplaire n'est disponible. La recherche distingue clairement les livres dans la bourse de ceux qui n'y sont pas encore, permet de les ajouter à la liste de recherche, masque le fournisseur externe et tronque les métadonnées longues ; le déclencheur du compte administrateur n'affiche plus deux fois les initiales. Validation locale : 68 tests Catalog ; PR [#78](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/78) ouverte. |
| 2026-09-06 | Windows | **Déploiement final du `main` et activation ACS/e-mails.** Le commit `5601c2e` a été déployé par `Infra - deploy` `34050062897`, `Books runtime - deploy` `34050215862`, `Website - deploy` `34050215968`, `BackOffice - deploy` `34050216166`, `Scan - deploy` `34050216134` et `Catalog - deploy` `34050216526`. Le workflow ACS `34050574089` est vert avec domaine, SPF, DKIM et DKIM2 vérifiés ; l'envoi Worker, Key Vault et Event Grid sont actifs. Le smoke public final est vert sur catalogue, API, Website, BackOffice, Scanette et Catalog interne. `DMARC` reste `NotStarted` et un envoi réel vers une boîte autorisée reste à effectuer. |
| 2026-09-06 | Windows | **PR #67 — résolution des conflits et revue de pertinence.** Les correctifs de détection zoneless sur recherche, fiche livre et fiche œuvre sont conservés, ainsi que l'enrichissement bibliographique ciblé après commit d'un scan avec le Worker horaire comme repli. Le chemin Blob des couvertures, devenu obsolète après `ReplaceBookCoverBlobWithDirectCoverUrl`, est retiré de la résolution. Validation : 58 tests ChromeHeadless Catalog, 319 tests backend, builds API/Worker/Catalog et `graphify update .` passés ; aucun déploiement effectué. |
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
