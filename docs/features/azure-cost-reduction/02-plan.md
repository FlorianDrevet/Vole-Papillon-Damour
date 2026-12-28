# Plan : réduction des coûts Azure

## Résultat attendu

La facture de `rg-vpd-dev` est d'environ 113 €/mois (100,43 € du 1er au 27 décembre 2026).

| Levier | Où | Gain estimé par mois |
|---|---|---|
| BackOffice et Scan à `minReplicas: 1` | `main.dev.bicepparam` | ~15 € |
| Métriques techniques non stockées | DCR, `AppMetrics` | ~8 € |
| SQL de l'API échantillonné à 25 % | DCR, `AppDependencies` | ~6,5 € |
| Logs verbeux de bail Durable non stockés | DCR, `ContainerAppConsoleLogs` | ~3 € |
| Compteurs de performance non stockés | DCR, `AppPerformanceCounters` | ~1,3 € |
| Sondes `/health` réussies non stockées | DCR, `AppRequests` | ~1 € |
| Robots SEO écartés | `robots.txt` du Catalog | non chiffré |

Total estimé : ~35 €/mois. Azure facture un petit supplément quand une transformation retire
plus de la moitié des données entrantes ; son tarif en euros n'a pas été vérifié.

Volumes mesurés le 2026-12-28 sur 6 jours, avec les mêmes filtres que ci-dessous :

| Table | Reçu (Mo) | Conservé (Mo) |
|---|---:|---:|
| `AppDependencies` | 829,3 | 266,9 |
| `AppMetrics` | 684,4 | < 0,1 |
| `AppRequests` | 352,3 | 265,1 |
| `ContainerAppConsoleLogs` | 343,7 | 90,1 |
| `AppPerformanceCounters` | 109,5 | 0 |

## Décisions de conception

1. **Un seul filtre, à l'ingestion.** Les cinq leviers Log Analytics tiennent dans une règle
   de collecte (DCR) `kind: WorkspaceTransforms` liée au workspace, la méthode
   [documentée pour Application Insights](https://learn.microsoft.com/azure/azure-monitor/app/opentelemetry-filter#filter-telemetry-at-ingestion-using-data-collection-rules).
   Le code de l'API, du Worker et du Catalog ne change pas : aucun redéploiement applicatif,
   et le retour arrière est un seul `Infra - deploy`. Le sampling source reste à 100 %, donc
   `AzureMonitorTelemetry.ConfigureSampling` et ses tests ne bougent pas.
2. **Rien d'anormal n'est jeté.** Les appels SQL en échec ou d'au moins 500 ms, les sondes en
   échec ou d'au moins 1 s et les renouvellements de bail en échec sont toujours conservés.
   L'alerte SQL compte les appels de plus de 1 000 ms : elle ne change pas.
3. **Échantillonnage par trace.** Le tri se fait sur le premier caractère hexadécimal de
   `OperationId` (`0` à `3` = 25 % ; 25,1 % mesurés). Une trace garde donc toutes ses
   requêtes SQL ou aucune (sauf les lentes et en échec). `ItemCount` est multiplié par 4 sur
   les lignes échantillonnées pour que les totaux restent justes.
4. **Fronts : option A** (`minReplicas: 1`). Le tarif inactif d'Azure Container Apps exige un
   minimum d'au moins une réplique. Avec `0` et trois heures de cooldown, les deux applications
   étaient facturées au tarif actif environ 20 jours sur 27. Elles n'ont plus de démarrage à froid.
5. **Robots : seulement les robots SEO mesurés** dans les journaux du Catalog. Google, Bing et
   les robots d'IA ne sont pas touchés.

## Tâches

### Tâche 1 : la transformation à l'ingestion

Fichiers : `infra/modules/LogAnalyticsWorkspace/logAnalyticsWorkspace.module.bicep`, deux
nouveaux fichiers dans le même dossier, `infra/main.bicep` si un paramètre est nécessaire.

1. Écrire d'abord `infra/modules/LogAnalyticsWorkspace/WorkspaceTransformations.Tests.ps1`
   (Pester, même style que `infra/scripts/WorkerDurableStatus.Tests.ps1`). Il compile
   `infra/main.bicep` en JSON dans un dossier temporaire et vérifie dans l'ARM généré :
   - une DCR et une seule, `kind` = `WorkspaceTransforms`, une seule destination ;
   - exactement les cinq flux `Microsoft-Table-<Table>` du tableau, un par table ;
   - chaque `transformKql` commence par `source`, tient sur une ligne, et est égal au texte
     ci-dessous ;
   - le workspace final porte `defaultDataCollectionRuleResourceId` et garde SKU, rétention
     et quota ;
   - la liaison dépend de la DCR, et la DCR des tables.
2. Créer `workspaceTransformations.module.bicep` : ressource
   `Microsoft.Insights/dataCollectionRules@2023-03-11`, même région que le workspace, tags,
   sans `dataSources`, sortie de son id. Nom : `<nom du workspace>-transforms`.
3. Dans la boucle des tables, ajouter `schema: { name: tableName }` pour les cinq tables
   transformées seulement : l'appel à l'API Tables les active pour les transformations. Ne
   déclarer aucune colonne. Garder les rétentions actuelles.
4. Lier la DCR sans dépendance circulaire. La DCR a besoin de l'id du workspace, et le
   workspace doit pointer vers la DCR. Extraire les propriétés du workspace dans une variable
   du module, puis, après la DCR, appeler `workspaceTransformationLink.module.bicep` qui
   redéclare le même workspace avec
   `union(workspaceProperties, { defaultDataCollectionRuleResourceId: … })`. Les propriétés
   viennent de la même variable pour qu'elles ne puissent pas diverger. Commenter le motif :
   au premier passage le workspace n'a pas le lien, le second le pose ; les filtres peuvent
   mettre jusqu'à 60 minutes à agir.
5. La sortie `logAnalyticsWorkspaceId` ne change pas.

Requêtes exactes (chacune sur une seule ligne dans le Bicep ; préférer les chaînes `'''…'''`) :

`AppMetrics`

```kusto
source | where Name startswith 'vpd.'
```

`AppPerformanceCounters`

```kusto
source | where false
```

`AppRequests`

```kusto
source | where Success == false or DurationMs >= 1000 or not(Url endswith '/health' or Url endswith '/health/live')
```

`AppDependencies`

```kusto
source | where DependencyType !~ 'SQL' or AppRoleName !contains 'vpd-api' or Success == false or DurationMs >= 500 or substring(OperationId, 0, 1) in ('0', '1', '2', '3') | extend ItemCount = iif(DependencyType =~ 'SQL' and AppRoleName contains 'vpd-api' and Success == true and DurationMs < 500, toint(ItemCount * 4), ItemCount)
```

`ContainerAppConsoleLogs`

```kusto
source | where not(Log startswith 'MS_DURABLE_FUNCTION_EVENTS_LOGS' and Log contains '"Level":5,') or Log contains '"Success":false' or Log contains '"Success":"false"'
```

`Level: 5` est le niveau verbeux : sur 6 jours, il ne contenait que `LeaseRenewalResult`
(226 940 lignes, toutes réussies) et `StartingLeaseRenewal` (20 688 lignes). Les niveaux 3
et 4 restent.

### Tâche 2 : le classeur

`infra/modules/Monitor/workbooks/generate-performance-workbook.mjs`, puis régénérer
`vpd-performance.workbook.json` avec Node. Ne jamais modifier le JSON à la main.

- « Instructions SQL les plus lentes » et « Dépendances par cible » : `count()` devient
  `sum(ItemCount)`, `countif(X)` devient `sumif(ItemCount, X)`, et
  `percentile(DurationMs, N)` devient `percentilew(DurationMs, ItemCount, N)`.
- « Décomposition moyenne par opération » et « Requêtes SQL par opération » : ajouter
  `| where substring(OperationId, 0, 1) in ("0", "1", "2", "3")` aux dépendances **et** aux
  requêtes. Sans cela, une trace écartée qui garde un seul appel lent fausserait la moyenne.
  Ajouter une phrase au texte de la section : ces deux tableaux portent sur 25 % des requêtes.
- Les autres panneaux ne changent pas.

### Tâche 3 : BackOffice et Scan

Dans `infra/parameters/main.dev.bicepparam`, `containerAppBackOfficeScaling` et
`containerAppScanScaling` deviennent `minReplicas: 1`, `maxReplicas: 2`, sans
`cooldownPeriodSeconds`. Réécrire les commentaires avec la raison (décision 4). Ne pas toucher
au CPU, à la mémoire, ni aux autres applications. Ajouter au test Pester la vérification de ces
deux valeurs dans les paramètres compilés, si `bicep build-params` passe avec des variables
d'environnement factices ; sinon lire le fichier.

### Tâche 4 : robots.txt du Catalog

`src/Catalog/public/robots.txt` : garder le groupe `*` et le sitemap, et ajouter avant eux :

```text
User-agent: SemrushBot
User-agent: SERankingBacklinksBot
User-agent: DotBot
Disallow: /
```

Le site principal ne change pas : aucun volume de robot n'y a été mesuré. Fichier statique,
sans test automatisé ; vérifier sa présence dans la sortie du build.

### Tâche 5 : documentation et mémoire

- `docs/bourse-aux-livres/technique/11-observabilite.md` §5 : décrire les cinq filtres, ce qui
  est toujours conservé, et la règle « utiliser `sum(ItemCount)` pour compter des appels SQL ».
  Corriger la phrase « Les signaux backend opérationnels restent complets ». Au §7, signaler
  qu'une trace rapide peut ne pas montrer ses requêtes SQL (3 cas sur 4).
- `infra/README.md` : scaling (BackOffice et Scan à 1), section « Rétention Log Analytics » avec
  la DCR, le délai de 60 minutes, le retour arrière, et la requête de contrôle ci-dessous.
- `docs/development/perf-decisions.md` : une ligne « acceptée » datée du 2026-12-28.
- `.github/memory/08-runtime-and-orchestration.md` et `changelog.md`.

## Vérification

```powershell
az bicep build --file infra/main.bicep --stdout > $null
Invoke-Pester infra/modules/LogAnalyticsWorkspace/WorkspaceTransformations.Tests.ps1
node infra/modules/Monitor/workbooks/generate-performance-workbook.mjs
git diff --check
```

Puis `npm ci` et `npm run build` dans `src/Catalog`. Le backend ne change pas : ne pas lancer
ses suites. Aucune commande Azure en écriture, y compris `what-if`.

Après le déploiement par Florian, à relancer après une heure puis le lendemain :

```kusto
Usage
| where TimeGenerated > ago(3d) and IsBillable == true
| summarize Mo = sum(Quantity) by DataType, bin(TimeGenerated, 1d)
| order by TimeGenerated desc, Mo desc
```

## Risques

- La DCR et l'activation des tables ne peuvent pas être prouvées sans déploiement. `what-if`
  d'abord, puis contrôle de l'ingestion.
- Retour arrière : `logAnalyticsIngestionFiltersEnabled = false`, puis `Infra - deploy`
  (paramètre ajouté après la relecture). Les données déjà écartées ne reviennent pas.
- Constat antérieur, hors de ce lot : `apiServerErrorsAlert`, `apiLatencyAlert` et
  `slowBookMetadataAlert` filtrent `AppRoleName == "vpd-api"`, alors que les données portent
  `[vpd-cae-dev-fc]/vpd-api-ca-dev-fc`. Elles ne se déclenchent donc pas. Ne pas les corriger
  ici ; le signaler dans la PR.
