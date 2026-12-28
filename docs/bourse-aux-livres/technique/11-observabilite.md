# 11 — Observabilité, journalisation et débogage

`DT-16` : l'instrumentation s'écrit avec la fonctionnalité, jamais après. Ce chapitre dit
quoi instrumenter, comment, et ce qu'on ne journalise jamais.

## 1. Le problème propre à ce système

**Ses pannes ne lèvent pas d'exception.** C'est la seule chose à retenir avant de lire le
reste.

| Panne | Ce que voit le code | Ce que voit l'utilisateur |
|---|---|---|
| Le worker ne s'exécute plus (`QT-02`) | Rien | Rien — jusqu'à ce qu'un membre ne soit pas prévenu |
| Une annonce ne bascule pas (`RG-23`) | Rien | Un livre annoncé qui ne devient jamais disponible |
| La file d'un appareil ne se vide pas | Rien côté serveur | Un bénévole qui range son téléphone, travail perdu |
| Une session reste ouverte indéfiniment | Rien | Des alertes qui ne partent jamais |
| Le `WorkId` manque (`RG-46`) | Rien | Une alerte manquée, en silence — `07` §4 |

Aucune ne produit de 500, aucune ne remonte dans un journal d'erreurs, et personne ne se
plaint : les gens ne réclament pas un e-mail qu'ils ignorent devoir recevoir. On l'apprend
une bourse plus tard, ou jamais.

**Conséquence directe** : dans ce système, l'observabilité ne sert pas d'abord à diagnostiquer
ce qui a échoué. Elle sert à **détecter ce qui ne s'est pas produit**. C'est ce qui explique
que les mesures les plus importantes du §4 soient des mesures d'absence — un âge, un
retard, une profondeur de file.

## 2. Le socle, et ce qu'on n'ajoute pas

**OpenTelemetry, exporté vers les Application Insights déjà en place.** Chaque hôte serveur
s'instrumente quand `APPLICATIONINSIGHTS_CONNECTION_STRING` existe, et reste muet sinon :

| Hôte | Mécanisme | Ce qui est collecté |
|---|---|---|
| `vpd-api` | `Azure.Monitor.OpenTelemetry.AspNetCore` (`Program.cs`) | Requêtes, dépendances SQL et HTTP, exceptions, journaux, spans et métriques `Vpd.Books` |
| `vpd-worker` | `host.json` en `telemetryMode: OpenTelemetry` + `Microsoft.Azure.Functions.Worker.OpenTelemetry` et l'exporteur Azure Monitor | Exécutions des fonctions (hôte), dépendances SQL et HTTP, journaux, spans `Vpd.Books`, dans une même trace |
| `vpd-catalog` (SSR Node) | `@azure/monitor-opentelemetry` chargé par `node --import ./instrumentation.mjs`, plus l'instrumentation `undici` | Requêtes de rendu, appels `fetch` vers l'API, exceptions. Rien n'est envoyé au navigateur (`ENF-14`) |

Le worker n'utilise pas la distribution ASP.NET Core : son instrumentation des requêtes
doublerait celle que l'hôte Functions émet déjà.

**Aucun second système.** Pas de Grafana, pas de Loki, pas de Sentry, pas d'agent tiers.
`ENF-24` : chaque brique ajoutée est une brique à maintenir, à mettre à jour et à
diagnostiquer quand elle-même tombe. Un système d'observabilité en panne est le pire des
deux mondes — il coûte et il ment.

**Une ressource Application Insights par application**, comme aujourd'hui, mais **un seul
Log Analytics**, comme aujourd'hui aussi. Les six applications à terme partagent donc
l'espace de travail : les requêtes se font au niveau de l'espace, jamais au niveau d'une
ressource. C'est ce qui permet de suivre une trace qui part du scan, traverse l'API et
finit dans le worker.

Chaque hôte pose son `service.name` — `vpd-api`, `vpd-scan`, `vpd-catalog`, `vpd-worker` —
sans quoi tout se mélange dans l'espace commun.

## 3. La corrélation, et la frontière hors ligne

C'est le point difficile, et il est propre à ce projet.

Un geste est produit sur un téléphone **à 14 h 07, sans réseau**. Il dort dans IndexedDB.
Il est transmis **à 17 h 32**, dans un lot de quatre-vingts. La trace serveur de
`POST /scan/sessions/{id}/scans` décrit donc **la transmission**, pas le geste. Elle dure
deux cents millisecondes et couvre trois heures de travail bénévole.

Un contexte de trace propagé par en-tête ne résout rien : il relierait quatre-vingts gestes
à un seul appel, et le lien entre un geste et son moment réel serait perdu.

**La clé de corrélation est le `ClientGestureId`** ([`02`](02-modele-de-donnees.md) §2),
déjà retenu pour l'idempotence. Trois règles :

1. **Toute trace, toute mesure et tout journal qui touche un geste porte son
   `ClientGestureId`** en attribut. C'est ce qui rend « pourquoi ce livre affiche trois
   exemplaires » répondable par une seule recherche.
2. **Le span de traitement d'un lot porte le nombre de gestes, pas leur détail** ; chaque
   geste ouvre son propre span enfant. Un lot de quatre-vingts produit quatre-vingt-un
   spans, ce qui est parfaitement supportable à ce volume (§5).
3. **On ne trace jamais sur `ReceivedAt` quand on veut dire `OccurredAt`.** Les deux
   horodatages du modèle sont exactement cette distinction, et un graphique construit sur
   le mauvais des deux montre trois heures de tri concentrées sur une seconde.

**Le corollaire, souvent oublié** : `ClockSuspect` n'est pas qu'une colonne d'audit, c'est
une **mesure**. Un appareil dont l'horloge dérive produit des mouvements aberrants qui
polluent les statistiques par bourse. Le taux de gestes marqués `ClockSuspect`, par
appareil, dit lequel.

## 4. Ce qu'on mesure

Distinguer les deux natures, parce qu'elles ne servent pas les mêmes personnes.

### Les mesures qui disent que le système va bien

Ce sont des mesures d'absence, et elles priment sur toutes les autres.

| Mesure | Ce que sa dérive signale | Alerte |
|---|---|---|
| **Âge du plus vieux `OutboxMessage` échu non traité** | Le worker ne tourne plus. **La mesure la plus importante du système** | 🔴 Oui |
| Annonces dont la bourse a commencé et qui n'ont pas basculé | Worker arrêté, ou agenda incohérent (`RG-23`, `RG-38`) | 🔴 Oui |
| Sessions `EnCours` dont `LastSyncAt` dépasse un seuil | Un appareil hors ligne avec du travail non transmis (`ENF-07`) | 🟠 Oui |
| Sessions `EnCours` dont `LastScanAt` dépasse largement le seuil de `RG-43` | La clôture par inactivité ne s'exécute pas | 🟠 Oui |
| Messages d'outbox en `Failed` | Envoi cassé : domaine, quota, informations d'authentification | 🔴 Oui |
| Dernière exécution réussie de `sweep` et de `enrich` | Le battement de cœur du worker | 🔴 Oui |

**La première ligne mérite d'être comprise.** Elle ne mesure pas une erreur, elle mesure un
silence. Si `sweep` cesse de s'exécuter — `QT-02` en décrit le scénario exact —, aucune
exception n'est levée nulle part, et cette mesure est le **seul** signal disponible. Elle
se calcule par une requête, pas par un compteur incrémenté dans le code : un compteur
partage le sort du processus qui ne tourne plus.

### Les mesures qui disent que le métier va bien

| Mesure | Pourquoi | Origine |
|---|---|---|
| **Désaccord de verdict client / serveur** | Voir ci-dessous | `ScanBook` |
| Taux de métadonnées `NotFound` par source | Le pari de `DT-01`, mesuré en continu et non une seule fois par `QT-01` | `enrich` |
| Proportion de fiches sans `WorkId` | Conditionne `RG-46` ; sous un seuil, le repli titre + auteur devient nécessaire (`07` §4) | `enrich` |
| Appels sortants par source et par jour | Le jour où un rattrapage martèle la BnF, dont les conditions prévoient un blocage sans préavis | `enrich` |
| Écart constaté à la remise à plat (`RG-34`) | L'indicateur de la discipline de scan en caisse, donc **le principal indicateur de santé du projet** (`05` §6) | Administration |
| Rebonds e-mail, comptes suspendus | `RG-31` | `sweep` |
| Gestes marqués `ClockSuspect`, par appareil | §3 | Réception de lot |

**Le désaccord de verdict est la mesure que personne ne pense à poser, et c'est la plus
utile.** [`04`](04-app-scan.md) §5 pose que « le client affiche, le serveur fait foi » : le
verdict est donc calculé **deux fois**, une fois sur la copie locale et une fois en base.
Comparer les deux à la réception coûte une soustraction et donne, gratuitement :

- le **taux de péremption réel** de la copie embarquée — c'est-à-dire si le bandeau de
  fraîcheur de `ENF-05` est bien réglé ;
- une détection immédiate de toute divergence d'implémentation entre les deux calculs de
  `RG-10` à `RG-15`, qui sont écrits deux fois, dans deux langages ;
- une mesure directe de la qualité de `O1` : un bénévole à qui l'on a affiché « premier
  exemplaire » sur un livre présent en cinq exemplaires a reçu une mauvaise information.

Un désaccord n'est pas une erreur — il est attendu et sans gravité (`04` §4). C'est **sa
courbe** qui informe.

### Ce qu'on ne mesure pas

Processeur, mémoire et débit des conteneurs. À 2,5 requêtes par seconde de pointe, ils
diront toujours que tout va bien, y compris pendant une panne totale des alertes. Les
tableaux de bord d'infrastructure fournis par défaut sont, ici, une distraction.

## 5. L'échantillonnage

Le sampling est maintenant **différencié par environnement et par rôle**. En DEV,
`applicationInsightsUiSamplingPercentage = 25` applique un sampling d'ingestion aux
composants Website, BackOffice et Catalog, qui portent la télémétrie publique la plus
susceptible de grossir. L'API, le worker et la Scanette restent à 100 % : leurs traces,
requêtes et exceptions servent directement au diagnostic et aux alertes opérationnelles.
La production garde 100 % par défaut.

Il s'agit du `SamplingPercentage` du composant Application Insights, donc d'un filtrage
à l'ingestion. Le sampling source OpenTelemetry reste explicitement à 100 % dans les
processus API, worker et Catalog afin de préserver la corrélation et les traces complètes
avant ce filtrage. Cela ne réduit pas les journaux plateforme Container Apps ou les
événements système du workspace ; le plafond journalier et la fréquence des alertes restent
donc nécessaires.

Une DCR `WorkspaceTransforms`, liée au workspace `vpd-law-dev-fc`, applique aussi cinq
filtres à l'ingestion. Elle ne modifie ni le code des applications ni leurs alertes :

- `AppMetrics` conserve les mesures `vpd.*` ; `AppPerformanceCounters` ne conserve aucune ligne.
- `AppRequests` conserve tous les échecs, les durées d'au moins 1 000 ms et les requêtes
  hors des sondes `/health` et `/health/live`. Les sondes réussies de moins d'une seconde
  sont écartées.
- `AppDependencies` conserve les dépendances non SQL, les dépendances d'autres services,
  ainsi que les appels SQL API en échec ou d'au moins 500 ms. Les appels SQL API réussis
  sous 500 ms sont échantillonnés par trace : les traces dont le premier caractère
  d'`OperationId` est `0` à `3` sont conservées (environ 25 %). Leur `ItemCount` est
  multiplié par quatre. Pour compter ces appels dans un classeur, utiliser
  `sum(ItemCount)` ; pour leurs percentiles, utiliser `percentilew`.
- `ContainerAppConsoleLogs` écarte les événements Durable de niveau 5, sauf les événements
  en échec. Les autres niveaux restent.

La liaison est `defaultDataCollectionRuleResourceId` sur le workspace. Les transformations
peuvent mettre jusqu'à 60 minutes à agir.

Les réglages runtime restent explicites et sans limiteur caché :

| Hôte | Réglage source |
|---|---|
| API | `AzureMonitorTelemetry.ConfigureSampling` : `SamplingRatio = 1`, `TracesPerSecond = null` (couvert par un test) |
| Worker | Mêmes options sur `UseAzureMonitorExporter` ; `host.json` en mode OpenTelemetry, sans `samplingSettings` |
| Catalogue SSR | `samplingRatio: 1` et `tracesPerSecond: 0` — sans ce `0`, la distribution Node limite aussi le débit |

Toute montée de version d'un de ces paquets doit relire son journal des modifications à
la recherche du mot « sampler ». Toute modification du taux DEV doit aussi vérifier que
les requêtes d'alerte continuent de cibler des signaux backend non échantillonnés.

**Niveaux de journalisation en production.** L'API tournait avec `Default: Error` : aucun fait
`Information` n'était ingéré. `appsettings.json` pose désormais `Information` par défaut et
`Warning` pour `Microsoft.AspNetCore`, `Microsoft.EntityFrameworkCore` (donc pas de SQL),
`Microsoft.Identity` et `System.Net.Http.HttpClient`, dont les dépendances sont déjà tracées.

**Les leviers de coût sont désormais combinés** : sampling public limité en DEV, alertes
planifiées espacées à quatre évaluations par jour en DEV, rétention incluse et plafond
journalier (§8). Les signaux backend d'échec et de lenteur restent conservés ; les traces
API ne montrent pas toutes les requêtes SQL rapides réussies, qui sont échantillonnées
comme décrit ci-dessus.

## 6. La journalisation

### Les niveaux, et ce qui va dedans

| Niveau | Usage | Exemples |
|---|---|---|
| `Error` | Une intervention humaine est requise | Envoi en `Failed`, migration refusée, source externe en erreur persistante |
| `Warning` | Anormal mais absorbé | `ClockSuspect` levé, métadonnées `NotFound`, arrivée tardive dans une session close |
| `Information` | Les faits métier qu'on voudra reconstituer | Session ouverte et close avec sa cause, lot reçu, alertes mises en file, bascule exécutée, reprise de session |
| `Debug` | Le détail du raisonnement | Verdict calculé et ses entrées, pipeline de résolution étape par étape |

**`Information` porte les faits, pas le déroulé.** « Session `{SessionId}` close, cause
`{CloseReason}`, `{AlertCount}` alertes en file, échéance `{DueAt}` » vaut trente lignes de
progression. Le critère est simple : ce niveau doit permettre de **reconstituer ce qui
s'est passé** un mois plus tard, sans rien de plus.

**Journalisation structurée, jamais d'interpolation.** `LogInformation("Session {SessionId} close", id)`
et non `LogInformation($"Session {id} close")` : le second produit une chaîne unique
qu'aucune requête ne saura regrouper — et c'est irréparable après coup, les données sont
déjà ingérées.

**Ne pas journaliser les instructions SQL en production.** EF Core sait être très bavard ;
c'est le premier poste d'ingestion inutile, et il contient des valeurs de paramètres.

### Ce qui ne va jamais dans un journal

C'est le point que ce chapitre existe pour poser.

**Un journal est une donnée personnelle.** Il est ingéré dans Log Analytics, conservé, et
requêtable par quiconque a accès à l'espace de travail. Les exigences du dossier
s'appliquent à ce qu'on y écrit **exactement comme** à ce qu'on renvoie dans une réponse
HTTP.

| Interdit | Règle | Ce qui arriverait |
|---|---|---|
| L'identité d'un membre qui recherche un livre | `RG-42` | Une ligne « alerte constituée pour `{Email}` sur `{Isbn}` » fait fuiter dans les journaux précisément ce que l'API a interdiction de renvoyer |
| Une adresse e-mail, où que ce soit | `ENF-10`, `ENF-12` | Un e-mail écrit dans un journal **survit à la suppression du compte**. La cascade de `ENF-12` ne touche pas Log Analytics |
| Le contenu d'un e-mail d'alerte | `RG-42`, `ENF-10` | Il contient l'adresse et les titres suivis |
| Un jeton, un en-tête `Authorization`, une chaîne de connexion | — | Évident, et pourtant le mode le plus courant de fuite d'identifiants |

**La règle de remplacement** : on journalise des **identifiants**, jamais des personnes.
`{UserId}` et non `{Email}`, `{RecipientCount}` et non la liste. L'identifiant permet de
retrouver la ligne en base tant que la personne existe — et cesse d'être exploitable une
fois le compte supprimé ou anonymisé (`DT-14`), ce qui est exactement le comportement
voulu.

Ce n'est pas une précaution théorique : `ENF-12` promet un effacement effectif, et une
adresse restée dans les journaux le contredit.

## 7. Le débogage

### Ce que les données répondent déjà

**`BookMovements` est en ajout seul, daté deux fois et attribué** (`RG-41`). Cela signifie
que la question la plus fréquente — « pourquoi ce livre affiche trois exemplaires ? » —
**se répond en base, pas dans les journaux** : la suite des mouvements *est* la
démonstration. C'est une propriété rare, et elle vient du modèle, pas de l'outillage.

L'observabilité sert le complément, qui est plus dur : **pourquoi un mouvement n'est jamais
arrivé.** D'où le §4.

### En local

Le tableau de bord Aspire montre traces, journaux et mesures des ressources orchestrées,
sans configuration. `DT-15` met Aspire à jour, notamment pour la sortie structurée et la
diffusion de télémétrie de la ligne de commande apportées en 13.2.

Deux exigences pour que le local reste utile :

- **Le worker tourne dans l'AppHost**, au même titre que l'API. Un traitement de fond qu'on
  ne sait pas exécuter en local se déboguera en production.
- **Un jeu de données de démonstration** permettant de rejouer une session de tri complète —
  scanner, clôturer, voir les alertes se mettre en file. Sans lui, chaque essai demande de
  reconstituer un état à la main, et on cesse d'essayer.

### En production

Le point d'entrée du diagnostic est une **requête**, pas un tableau de bord. Trois qu'il
faut avoir écrites d'avance, parce qu'on les veut au moment où l'on est pressé :

1. Tout ce qui touche un `ClientGestureId` — le geste, sa transmission, ses mouvements.
2. Le cycle de vie complet d'une session — ouverture, scans, clôture, mise en file, envoi.
3. L'état de la file d'outbox — ce qui est dû, réclamé, envoyé, en échec, et depuis quand.

### Diagnostiquer la livraison des e-mails ACS

Un `202` de `POST /emails:send`, puis une opération ACS `Succeeded`, prouve que le
message a été accepté par ACS pour traitement ; cela ne prouve pas encore sa remise dans
la boîte du destinataire. Le module Bicep `CommunicationService` envoie désormais les
catégories `EmailSendMailOperational` et `EmailStatusUpdateOperational` vers le workspace
Log Analytics partagé. Après le déploiement, le diagnostic ne dépend donc plus d'un
journal applicatif ou d'une inspection manuelle du portail.

Pour retrouver l'identifiant ACS d'un envoi récent :

```kusto
ACSEmailSendMailOperational
| where TimeGenerated > ago(24h)
| project TimeGenerated, CorrelationId, ToRecipientsCount, UniqueRecipientsCount
| order by TimeGenerated desc
```

Puis rechercher le statut terminal de ce message :

```kusto
let messageId = "<CorrelationId>";
ACSEmailStatusUpdateOperational
| where TimeGenerated > ago(7d)
| where CorrelationId == messageId
| project TimeGenerated, CorrelationId, RecipientId, DeliveryStatus,
          SmtpStatusCode, EnhancedSmtpStatusCode, FailureReason, FailureMessage,
          RecipientMailServerHostName
| order by TimeGenerated asc
```

`Delivered` indique une remise acceptée par le serveur destinataire ; `Failed`,
`FilteredSpam`, `Quarantined`, `Bounced` ou `Suppressed` orientent vers un rejet ou un
filtrage en aval. Ces journaux fournisseur peuvent contenir un identifiant de
destinataire : leur accès reste réservé aux personnes habilitées et les lignes ne sont
pas copiées dans un ticket ou une trace applicative.

### Cas iCloud

Il n'existe pas de liste blanche iCloud à activer dans Azure ou ACS. iCloud filtre
automatiquement le courrier ; le domaine expéditeur doit publier SPF, DKIM et une
politique DMARC, et l'expéditeur doit conserver une réputation et un contenu cohérents.
Du côté de la boîte iCloud, vérifier *Indésirables*, les règles de filtrage et les
expéditeurs bloqués ; déplacer un message légitime vers la boîte de réception peut
améliorer le classement des prochains messages. Voir la documentation
[Apple Postmaster iCloud Mail](https://support.apple.com/en-gb/102322) et [gestion des
indésirables iCloud](https://support.apple.com/en-ie/guide/icloud/mm6b1a2ced/icloud), ainsi
que la référence [Azure Monitor des journaux ACS](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/acsemailstatusupdateoperational).

Le DNS ACS vérifié (SPF/DKIM) et le DMARC publié sont nécessaires, mais aucune option
spéciale iCloud ne force une remise. La requête `ACSEmailStatusUpdateOperational` est la
preuve à consulter après un nouvel envoi autorisé.

### Diagnostiquer un scan lent

Le pipeline de métadonnées et le pipeline de persistance ne sont pas le même appel. Le
résultat affiché par Scan attend la résolution bibliographique, alors que la décision
locale est calculée immédiatement. La résolution `GET /books/{isbn13}/metadata` ne lit pas
SQL : elle appelle BnF, puis éventuellement Open Library et Google Books. La synchronisation
de la décision `POST /scan/sessions/{id}/scans`, elle, ouvre une transaction SQL et ne fait
pas d'appel bibliographique synchrone.

1. Commencer par la durée totale de la requête API :

```kusto
AppRequests
| where TimeGenerated > ago(1h)
| where AppRoleName == "vpd-api"
| where Url has "/books/" and Url has "/metadata"
| project TimeGenerated, OperationId, Name, Url, DurationMs, ResultCode, Success
| order by DurationMs desc
```

2. Copier l'`OperationId` d'une ligne lente et afficher ses dépendances :

```kusto
let operationId = "<OperationId>";
AppDependencies
| where OperationId == operationId
| project TimeGenerated, Name, DependencyType, Target, DurationMs, Success, Data, Properties
| order by TimeGenerated asc
```

Les dépendances `DependencyType == "HTTP"` dont la cible contient `bnf.fr` sont les appels BnF ;
`openlibrary.org` et `googleapis.com` identifient les replis correspondants. Une
dépendance `DependencyType == "SQL"` indique Azure SQL. (La colonne `Type` des tables
Log Analytics contient le nom de la table, pas le type de dépendance.) Pour le POST de synchronisation, les
dépendances SQL doivent se trouver sous le même `OperationId` que
`books.scan.persist`.

3. Utiliser les spans métier pour séparer le temps de l'API, de la chaîne de fournisseurs
et de la base :

```kusto
AppDependencies
| where TimeGenerated > ago(1h)
| where AppRoleName == "vpd-api"
| where Name in ("books.metadata.resolve", "books.metadata.provider", "books.scan.persist")
| extend Provider = tostring(Properties["book.metadata.provider"]),
         Outcome = tostring(Properties["book.metadata.outcome"]),
         PersistenceOutcome = tostring(Properties["scan.persistence.outcome"])
| project TimeGenerated, OperationId, Name, DurationMs, Provider, Outcome, PersistenceOutcome
| order by TimeGenerated desc
```

Une résolution lente avec un span `books.metadata.provider` BnF proche de sa durée totale
indique la BnF. Si le provider est en `timeout`, le délai est le timeout configuré avant
le repli. Une résolution rapide mais une requête lente indique le transport ou le code API.
Pour un scan synchronisé, `books.scan.persist` et les dépendances `SQL` mesurent la partie
base/transaction.

Les histogrammes exportés permettent ensuite de suivre les percentiles et les issues :

```kusto
AppMetrics
| where TimeGenerated > ago(24h)
| where Name in (
    "vpd.books.metadata.provider.duration",
    "vpd.books.metadata.resolution.duration",
    "vpd.books.scan.persistence.duration")
| project TimeGenerated, Name, Sum, Count, Min, Max, Properties
```

Une trace rapide peut ne pas montrer ses requêtes SQL : trois cas sur quatre n'ont pas
leurs appels SQL réussis de moins de 500 ms stockés. Les appels SQL en échec ou d'au moins
500 ms restent visibles.

Les tags de métriques restent volontairement limités au fournisseur et à l'issue ; l'ISBN
et le `ClientGestureId` sont réservés aux traces pour éviter une cardinalité coûteuse.

### Diagnostiquer une latence API

Le point de départ est le classeur Azure Monitor **« VPD - Performance et santé »**
(groupe de ressources applicatif, *Classeurs*). Il est déclaré en Bicep
(`infra/modules/Monitor/workbook.module.bicep`) ; ses requêtes se modifient dans
`infra/modules/Monitor/workbooks/generate-performance-workbook.mjs`, puis on régénère le JSON.

1. **Quelle opération ?** Onglet *API*, tableau « Opérations, triées par P95 ». On regarde
   le P95 et le P99, pas la moyenne : une moyenne correcte cache très bien un appel sur vingt
   à huit secondes.
2. **Toujours, ou par moments ?** Le graphique P50/P95/P99. Un P50 qui monte avec le P95
   signale un problème structurel (requête, index, code). Un P95 seul qui décolle signale
   une contention ou un cas particulier (gros panier, cache froid, fournisseur lent).
3. **Où passe le temps ?** Onglet *Où passe le temps*, « Décomposition moyenne par
   opération » :

   | Constat | Cause probable | Suite |
   |---|---|---|
   | `PartDependance` SQL proche de 100 % | Requête lente ou index manquant | « Instructions SQL les plus lentes », plan d'exécution dans Azure SQL (*Query Performance Insight*) |
   | `AppelsMoyens` SQL élevé | N+1 : une requête par élément | « Requêtes SQL par opération » ; projeter en une requête |
   | `PartDependance` HTTP élevée | Fournisseur externe ou Graph Entra | Tableau « Dépendances par cible », puis `books.metadata.provider` |
   | Dépendances faibles, durée élevée | Code API, sérialisation, démarrage de réplique | Trace complète de l'`OperationId` ; vérifier un redémarrage de conteneur à la même heure |

4. **Une requête précise.** Copier l'`OperationId` d'une ligne de « Les 50 requêtes les
   plus lentes » et le coller dans *Recherche de transactions* d'Application Insights : la
   vue en cascade montre chaque span, SQL compris. Si l'appel vient d'un front-end, la
   trace commence dans le navigateur (en-têtes de corrélation limités à l'hôte de l'API).
5. **Vu du navigateur.** Onglet *Front-ends et disponibilité*, « Appels API vus du
   navigateur ». Un écart important entre la durée navigateur et la durée serveur de la
   même opération est du réseau ou de la file d'attente, pas du code.

Après correction, le même tableau sert de preuve : P95 avant/après sur une période
comparable, en tenant compte du rythme d'une bourse par mois.

### Embeddings et coût estimé

L'onglet **Embeddings et coûts** suit chaque lot envoyé par l'API ou le Worker à Azure
OpenAI : réussite/échec, nombre de textes du lot, modèle, tokens d'entrée remontés par le
SDK, durée et percentiles. La dépendance `books.recommendations.embedding.generate` ne
contient ni texte, ni ISBN, ni identifiant de livre.

Le coût affiché est une estimation : tokens d'entrée observés × tarif USD par million de
tokens. Le tarif initial est `0.02` USD et peut être changé avec le paramètre Bicep
`embeddingCostUsdPerMillionTokens` (ou dans le paramètre du classeur). Il faut le remplacer
par le tarif du modèle, de la région et du contrat Azure réellement utilisés. Ce calcul ne
remplace pas Cost Management/la facture, ne comprend que les tokens rapportés par le SDK et
affiche séparément les lots sans comptage de tokens. Sans appels au modèle pendant la période,
les vues restent vides ; elles ne génèrent pas de données synthétiques.

L'onglet **Infrastructure** affiche les pics de CPU et de mémoire, le nombre de réplicas et
les redémarrages des six Container Apps, ainsi que le maximum de DTU SQL. Les pourcentages
CPU/mémoire sont les métriques de plateforme par replica ; une app à zéro replica peut ne
pas avoir de point. Les latences P95/P99 des services restent accessibles dans la même vue.

### La télémétrie côté navigateur

L'application de scan tourne sur le téléphone personnel d'un bénévole, dans un local mal
éclairé, souvent sans réseau. Quand une bénévole dit « ça a planté », il n'y a
aujourd'hui rien à regarder.

| Application | Télémétrie navigateur | Motif |
|---|---|---|
| `scan` | **Oui** — erreurs et faits de session | Outil interne, utilisé par des bénévoles identifiés |
| `catalog`, zone d'administration | **Oui** | Idem |
| `catalog`, pages publiques | **Non, jamais** | `ENF-14` : aucun traceur, et une mesure d'audience doit fonctionner sans consentement |

**Les erreurs Angular doivent être transmises explicitement.** Angular intercepte les erreurs
de composants et de gabarits avant `window.onerror` : sans intervention, le SDK navigateur
ne les voit jamais. Scan, Website et BackOffice enregistrent donc
`ApplicationInsightsErrorHandler`, qui conserve la sortie console et appelle
`trackException`.

La distinction n'est pas de commodité : `ENF-14` porte sur les visiteurs du site public,
pas sur les outils de travail de l'association. Elle doit néanmoins être **appliquée par la
construction** — deux applications distinctes, donc deux configurations —, et non par une
condition dans le code, qui finira par être fausse.

**La télémétrie du client ne se met pas en file durable.** Il serait tentant de réutiliser
le mécanisme de l'`outbox` ; c'est une erreur. La file de sortie est précieuse
([`04`](04-app-scan.md) §2) et rien ne doit la concurrencer pour la place de stockage. La
télémétrie reste au mieux : un tampon circulaire des derniers événements, envoyé si le
réseau le permet, jeté sinon. Ce tampon a une seconde vertu — il est **affichable dans
l'application**, ce qui donne à une bénévole de quoi décrire ce qu'elle a vu.

### Suivre les gestes mis de cote

La Scanette emet l'evenement Application Insights `scan_gesture_set_aside` pour chaque
geste place dans un etat de reprise. Les proprietes sont limitees a `setAsideReason`,
`isbn13` et `clientGestureId` : aucun identifiant de compte n'est ajoute.

La requete minimale a enregistrer dans Application Insights pour suivre L3 est :

```kusto
customEvents
| where timestamp > ago(30d)
| where name == "scan_gesture_set_aside"
| extend setAsideReason = tostring(customDimensions.setAsideReason)
| summarize gestures = count() by bin(timestamp, 1d), setAsideReason
| order by timestamp asc, setAsideReason asc
```

La tendance attendue apres L3 est une baisse du nombre quotidien. La ventilation par
cause permet de distinguer une reprise normale (`undecided`, `other-volunteer`) d'un
probleme de session (`no-session`) ou d'un refus serveur (`server-refused`).

## 8. Les alertes

**Une mesure que personne ne regarde n'est pas une alerte.** Les mesures du §4 marquées
🔴 et 🟠 portent une règle Azure Monitor, déclarée en Bicep comme le reste, avec un groupe
d'actions qui envoie un e-mail à la personne qui maintient le système.

Trois principes, faute de quoi les alertes seront désactivées au bout d'un mois :

- **Peu d'alertes, toutes actionnables.** Six règles qu'on lit valent mieux que trente
  qu'on filtre. Chacune doit répondre à « et je fais quoi ? ».
- **Des seuils tenant compte du rythme réel.** L'association trie une semaine par mois.
  Une alerte « aucun scan depuis 48 h » se déclencherait trois semaines sur quatre.
- **Une alerte de battement de cœur**, qui se déclenche sur l'**absence** de signal du
  worker. C'est la seule qui détecte le cas de `QT-02`, et c'est le mode de panne le plus
  probable du système.

### Destinataire

Toutes les règles passent par l'unique groupe d'actions `vpd-alerts-<env>`, qui envoie un
e-mail à **`afdrevet@outlook.com`** (`monitoringAlertEmail` dans `main.dev.bicepparam`).
**Aucune notification d'infrastructure Azure ne va à `volepapillondamour@sfr.fr`** : c'est
l'adresse de contact publique de l'association, affichée sur les sites.

Les règles *Failure Anomalies* qu'Azure crée d'office pour l'API, le worker et le catalogue
sont redéclarées en Bicep sous le même nom, pour qu'elles utilisent ce groupe plutôt que
le groupe implicite « Application Insights Smart Detection ».

Hors du code, des notifications de niveau abonnement (facturation, Service Health, Defender
for Cloud, Entra) partent vers les contacts du compte Azure. Elles se vérifient dans le
portail : *Cost Management > Budgets*, *Service Health > Alertes*, *Defender for Cloud >
Paramètres d'environnement > Notifications par e-mail*, et les contacts de facturation.

### Règles en place

| Règle | Signal | Sévérité |
|---|---|---|
| Heartbeat worker (`Sweep`, `Enrich`) | Absence de « Worker sweep/enrichment completed » | 1 / 2 |
| Annonces en retard, file d'alertes en retard | Journaux du worker | 2 |
| **E-mails d'alerte en échec** | `AlertFailed > 0` dans le compte rendu du balayage | 1 |
| Import social (échecs, authentification, jeton) | Journaux du worker | 0 à 1 |
| Métadonnées lentes | `/books/{isbn13}/metadata` > 3 s | 2 |
| **Erreurs serveur API** | ≥ 5 réponses 5xx dans la fenêtre configurée (DEV : 6 h) | 1 |
| **Opération API lente** | P95 > 2 s sur une opération d'au moins 10 appels dans la fenêtre configurée | 2 |
| **SQL lent** | ≥ 10 appels SQL > 1 s dans la fenêtre configurée pour un même service | 2 |
| **Exceptions serveur répétées** | Même `ProblemId` ≥ 5 fois dans la fenêtre configurée (API, worker, SSR) | 2 |
| **Failure Anomalies** | Hausse anormale du taux d'échec (apprentissage Azure) | 2 |
| **Disponibilité** | API `/health`, site, catalogue, scan : au moins 2 régions en échec | 1 |

Les tests de disponibilité sont la seule détection qui fonctionne **sans trafic** : en
dehors des bourses, une panne totale ne produit aucune requête en échec. Ils sont facturés
à l'exécution (environ 0,0005 € par région et par passage) : 4 tests, 3 régions, toutes les
15 minutes, soit de l'ordre de 17 € par mois. En DEV, `availabilityTestsEnabled = false`
les laisse déclarés mais désactive à la fois le test et son alerte ; cette forme est
volontaire pour qu'un déploiement incrémental mette aussi à jour les ressources existantes.

### Coût et garde-fous

L'ingestion Log Analytics se facture au gigaoctet. À ce volume, sans échantillonnage mais
sans journalisation SQL, on reste très en dessous de ce qui compte — mais un rattrapage
mal réglé ou une boucle bavarde peut le faire monter vite, et silencieusement.

| Garde-fou | Réglage |
|---|---|
| **Plafond journalier** sur chaque Application Insights | Le filet de sécurité contre la boucle bavarde. À poser dès la création, pas après la facture |
| **Rétention** | La durée incluse suffit : au-delà, le diagnostic passe par les données métier, qui sont conservées (`ENF-22`) |
| **Sampling d'ingestion DEV** | 25 % sur Website, BackOffice et Catalog ; API, worker et Scan à 100 % |
| **Cadence des alertes DEV** | `PT6H`, soit quatre évaluations par jour ; la production garde la valeur par défaut `PT5M` |
| Journalisation SQL en production | Désactivée |

## 9. Ce que cela impose au fil du développement

`DT-16` fait de l'instrumentation une condition de livraison. En pratique, une tranche
n'est terminée que si l'on peut répondre à ces quatre questions :

1. **Que voit-on quand elle fonctionne ?** Un fait au niveau `Information`, avec ses
   identifiants — jamais ses personnes.
2. **Que voit-on quand elle échoue bruyamment ?** Une erreur avec de quoi agir.
3. **Peut-elle échouer en silence ?** Si oui, quelle mesure le révèle, et quelle alerte la
   porte. Si l'on ne sait pas répondre, la tranche n'est pas comprise.
4. **Comment la déboguer sans y ajouter de code ?** Si la réponse est « en ajoutant un
   journal et en redéployant », l'instrumentation est insuffisante.

La quatrième est le vrai test. C'est aussi celle qui se paie le plus cher quand on
l'ignore : ajouter un journal à un traitement différé qui ne s'exécute qu'une fois par
mois, c'est attendre un mois pour savoir.
