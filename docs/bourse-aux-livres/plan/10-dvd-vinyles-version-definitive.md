# DVD et vinyles dans le catalogue VPD — plan de la version définitive

## Mandat pour Luna

Mettre en service les DVD et les vinyles comme supports ordinaires de la bourse aux livres. Partir de `origin/main` et du socle livré par la PR #460. Implémenter les lots ci-dessous dans l’ordre, dans un worktree dédié, et livrer l’ensemble dans une PR. Valider les parcours avec Aspire, SQL et les comptes Keycloak locaux. La [spec commune](../12-integration-dvd-vinyles.md) reste la référence pour les formats et les règles métier. Le présent plan remplace ses dispositions sur le pilote, « Tous » et le report du tri « Prochaine bourse ».

La recherche publique propose trois choix, **Livres · DVD · Vinyles**, sous le champ de recherche. **Livres** est sélectionné à l’arrivée sur une URL sans support. Les DVD et vinyles sont utilisables sur chaque bourse ou session qui remplit les règles habituelles du parcours. Une fiche devient publique lorsqu’un administrateur la publie. Le catalogue, le tri, la caisse et la synchronisation fonctionnent avec les fournisseurs de notices coupés.

## Point de départ

| Surface | Socle livré | Travail restant |
|---|---|---|
| Catalogue public | `/recherche` pour les livres, `/catalogue` avec recherche mixte conditionnée, `/medias/:id` pour les fiches | Intégrer le sélecteur au parcours Recherche, conserver les liens et retirer le verrou public global `MediaPilots.Any(PublicEnabled)`. |
| Scanette | Tri, caisse et cache médias via une fenêtre pilote, outbox IndexedDB, panier mixte | Raccorder aux sessions et bourses ordinaires, prendre en charge la préparation et garantir la compatibilité des gestes en attente. |
| Administration | Fiches, publication, stock, mouvements, écarts et paramétrage pilote dans Catalog | Intégrer les actions permanentes et rendre visible la distinction entre stock disponible et préparation. |
| Notices | BnF, Sudoc, DNB, UPCitemdb sous conditions, recherche interactive bornée | Rendre la recherche accessible dans le tri ordinaire et tester ses limites. |
| Worker | Récupération des recommandations de livres activée lors du déploiement de la PR #460 | Les notices médias passent par l’API sur demande. Le passage à la version définitive ne nécessite aucune tâche de fond pour les notices. |

[Socle technique](../technique/12-socle-dvd-vinyles.md) · [Plan historique du pilote](09-dvd-vinyles.md) · [PR #460](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/460).

## Lot 1 — Règles d’accès, données et compatibilité

- **Accès.** Pour un nouveau geste de tri, partir de la session ordinaire, de son propriétaire, du rôle et de sa destination. Pour la vente, utiliser la bourse ouverte et les règles de caisse existantes. Vérifier côté API le type de bourse, les droits et la cohérence session, bourse et action. Une fenêtre pilote n’est plus un prérequis. Une recherche de notices suit les droits de tri et la configuration du fournisseur.
- **Transition des contrats.** Cartographier `MediaPilot`, `MediaPilotWindow`, `MediaScanReceipt`, `SubmitMediaScanCommandHandler`, les endpoints `/scan/media/pilot[s]` et leurs consommateurs. Ajouter une voie typée pour les nouveaux gestes avec leur contexte ordinaire. Pendant la transition, conserver la résolution de l’ancien `windowId` et les règles historiques de datation, d’identité, d’autorisation et de rejeu. Ne pas créer de fenêtres fictives par bourse. Conserver les fenêtres et reçus aussi longtemps que des appareils peuvent avoir des gestes à transmettre. Retirer les routes de pilotage seulement après inventaire des clients et vérification de la reprise.
- **Écritures.** Préserver les identifiants de fiches, références VPD, GTIN, versions, stock, provenance, ventes et journaux. Même identifiant de geste et même contenu donnent le résultat initial. Un contenu différent produit un conflit. Garder la transaction courte et le stock non négatif. Toute modification du schéma est additive pendant la coexistence des clients.
- **Publication.** L’éligibilité publique dépend de la publication de la fiche. Avant la bascule, vérifier les fiches déjà marquées publiées sous le régime pilote, y compris celles que l’ancien verrou masquait. Partager la projection publique entre listes et détails. Une fiche interne ou retirée renvoie 404 par lien direct. Masquer une fiche laisse le stock et l’historique intacts.
- **Formats.** Conserver une fiche par édition physique. Un coffret DVD ou un double LP complet compte pour une unité. Vitesse, diamètre et matière restent indépendants. Couvrir 33⅓, 45, 78, 16⅔ tr/min, autres vitesses et vitesse inconnue, ainsi que 17, 25, 30 cm, autres diamètres ou diamètre inconnu. Inclure la gomme-laque et les autres matières prévues par la spec. Le libellé public « Vinyles » donne accès à toute cette famille. Les caractéristiques de la fiche précisent la matière réelle lorsqu’elle est connue.

**Sortie** — Une bourse ordinaire sans ligne `MediaPilot` permet le parcours selon ses droits. Une base copiée avec des données de la PR #460 conserve ses identifiants et un geste ancien reste rejouable une seule fois.

## Lot 2 — Tri, prochaine bourse et caisse

- **Un lecteur et une action principale.** Dans `src/Scan`, étendre le chemin commun de lecture et « Rechercher ou saisir ». Préserver la priorité ISBN, codes internes livres et carte membre propre au contexte. Normaliser UPC-A/EAN, gérer les codes `VPD-M-`, puis afficher une fiche connue ou les candidats à départager. Pour un code inconnu, choisir DVD ou Vinyles pour cet article. Sans code, permettre la recherche par titre, artiste, label ou référence et la saisie minimale. L’étiquette VPD est facultative.
- **Disponible maintenant.** Contrôler l’état et la complétude, ajouter un exemplaire ou enregistrer un retrait motivé. Afficher le titre, le support, le résultat et revenir au lecteur. Une relecture caméra pendant l’affichage ne compte pas comme un nouveau geste.
- **Prochaine bourse.** Enregistrer l’exemplaire en préparation avec l’édition, la session et la bourse cible ordinaire. Garder la quantité préparée distincte du disponible. Si le parcours ordinaire accepte une session sans date, rattacher sa préparation lorsqu’une bourse cible est choisie. Utiliser une action d’ouverture ou de mise en rayon dans l’administration de la bourse pour transférer le lot confirmé vers le disponible. Vérifier l’action métier existante avant de la réutiliser. Garder le transfert transactionnel, journalisé et idempotent, y compris si un appareil synchronise son tri après le premier transfert. Un geste tardif reste identifiable et transférable une fois. Le changement de date garde la bourse cible. Un report vers une autre bourse ou une annulation passe par une action motivée qui préserve les quantités. Le stock public compte uniquement les exemplaires transférés.
- **Caisse.** Garder un seul panier, une validation et un identifiant de passage avec des résultats et identifiants stables par ligne. Associer la carte membre selon le parcours livres. Après un incident, rejouer seulement les lignes en attente. Un article inconnu ou une quantité supérieure au stock peut donner lieu à un écart explicite. Le rapprochement déduit une seule fois le reliquat. L’annulation compense la quantité réellement déduite et clôt l’écart lié. La caisse utilise les fiches VPD et le cache local.
- **Récapitulatif.** Afficher les entrées, retraits, annulations, préparations et gestes à synchroniser. La fermeture d’une session conserve le rattachement des opérations déjà enregistrées. Les gestes mixtes déjà en file sur un appareil traversent la mise à jour.

**Sortie** — Depuis la même Scanette, trier un livre, un DVD coffret et un disque sans code. Préparer un disque pour la prochaine bourse, transférer sa quantité puis le vendre avec un livre dans le même panier.

## Lot 3 — Hors ligne et administration

- **Cache et reprise.** Réutiliser le curseur et la pagination de `GetMediaCacheQueryHandler` pour charger et actualiser les fiches autorisées. Vérifier la portée du cache et des curseurs entre comptes et contextes, les retraits et l’invalidation. Afficher l’origine et la fraîcheur des données. Migrer IndexedDB de façon additive. Garder l’identifiant, l’ordre, le contexte et les reçus des gestes, même après redémarrage ou mise à jour du service worker. Séparer la reprise des écritures de la fraîcheur du cache.
- **Synchronisation.** Rejouer la création, résoudre l’identifiant serveur puis transmettre ses mouvements. Réutiliser la même fiche pour deux créations seulement si l’identité est confirmée. Un GTIN partagé, une divergence ou des fiches sans code exigent une résolution explicite quand l’identité est ambiguë. Présenter les conflits, les autorisations expirées et les actions attendues sans perdre les opérations.
- **Vues d’administration.** Intégrer « Médias » à la navigation habituelle de Catalog. Réutiliser les tableaux, filtres et formulaires existants. Donner accès aux fiches, à la publication, au comptage, au stock préparé par bourse, aux mises en rayon, aux corrections motivées, aux mouvements paginés et aux écarts de caisse. Retirer les contrôles d’activation pilote de l’interface. Les corrections, rapprochements et annulations laissent une trace consultable.
- **États de caisse.** Afficher distinctement une ligne locale en attente, une ligne acceptée, un écart à rapprocher, un rapprochement et une annulation. Permettre de relier une vente inconnue à une fiche existante ou à une fiche vérifiée. Valider les droits à la lecture, à l’écriture et à la reprise.

**Sortie** — Une migration IndexedDB avec une ancienne outbox, deux postes et une coupure réseau conserve chaque geste. Un rapprochement et une annulation produisent les mêmes résultats après rejeu. Un bénévole ne peut pas publier ni corriger via les routes d’administration.

## Lot 4 — Recherche publique et maquettes

| Interaction | Résultat attendu |
|---|---|
| Ouvrir Recherche depuis l’accueil, le menu ou un favori sans support | **Livres** actif dès le rendu initial. Le formulaire et les résultats livres existants restent utilisables. |
| Choisir DVD ou Vinyles | Même champ et même zone de résultats. Le texte saisi et le filtre commun de disponibilité sont conservés. Le changement reprend à la première page et seuls les filtres du support sélectionné s’appliquent. |
| Partager ou recharger une URL | `/recherche` est le point d’entrée canonique. Le support choisi, la saisie et les filtres pertinents sont représentés dans l’URL. Les anciennes URLs `/catalogue` rejoignent la recherche correspondante. Un ancien choix « Tous », une valeur absente ou inconnue sélectionne Livres, en gardant la saisie. Préserver les anciens liens explicites DVD et disques. |
| Ouvrir une fiche puis revenir | Restituer le support, la recherche, la page et le focus. Garder des URLs stables pour les livres et `/medias/:id` pour les DVD et disques. |
| Rien trouvé ou API temporairement en erreur | Message propre au support et action « Réessayer » en cas d’erreur. Permettre de changer de support en gardant la saisie. |

- Faire converger `CatalogSearchPageComponent` et le parcours `UnifiedCatalogComponent` dans la recherche existante. Réutiliser le parcours livres actuel pour les facettes, le tri, la disponibilité, les renvois bibliographiques et le suivi. Utiliser la recherche médias filtrée par support pour DVD et Vinyles. Maintenir les contrats publics encore consommés pendant la transition, dont `/catalog/items` si nécessaire. Écarter la sélection « Tous » du parcours public. Aligner le rendu SSR et navigateur, les entrées accueil et menu, les liens canoniques et les retours navigateur.
- **Champs.** Livres conserve ses critères. DVD recherche titre, EAN/UPC et référence. Vinyles recherche titre, artiste, référence et GTIN, avec un filtre de vitesse. Vérifier et compléter la recherche exacte dans les données VPD, y compris la référence interne et les équivalences UPC/EAN. La disponibilité initiale est « Disponible maintenant ». Le choix d’inclure les épuisés expose seulement les fiches publiées.
- **Présentation.** Utiliser les cartes et contrôles existants. Afficher les métadonnées utiles et le statut textuel « Disponible » ou « Épuisé ». Les 78 tours et autres disques restent identifiables dans les cartes et les fiches. Employer une vignette neutre lorsqu’aucune image publiable n’est disponible. Sur mobile, les trois choix tiennent sous le champ et le panneau de filtres garde le même emplacement. Valider clavier, focus, annonces des résultats, chargement, erreur et état vide.
- Mettre à jour les maquettes existantes dans [`maquettes/site-actuel`](../maquettes/site-actuel/README.md), en priorité P04 à P06 et leurs variantes mobiles. Documenter les états Livres par défaut, DVD, Vinyles avec filtre de vitesse et les retours depuis les fiches. Mettre la spec et la documentation d’exploitation en cohérence avec les écrans livrés.

**Sortie** — Un lien sans support ouvre Livres, un lien explicite ouvre DVD ou Vinyles, et la recherche d’un même titre ne mélange jamais les supports. Une sélection rapide entre les trois choix affiche seulement les résultats du dernier choix, sans déplacement inattendu du focus.

## Lot 5 — Notices à la demande et charge du Worker

| Entrée de tri inconnue dans VPD | Sources à interroger dans l’ordre |
|---|---|
| DVD avec code | BnF, puis Sudoc. |
| Disque avec code | BnF, puis UPCitemdb uniquement si les droits de conservation et de réutilisation sont établis et la source activée. |
| Disque sans code | BnF, puis DNB par référence normalisée, avec titre et artiste en complément si la référence manque. |
| DVD sans code, aucun résultat exploitable ou fournisseur indisponible | Recherche VPD puis saisie manuelle. |

- Déclencher l’appel à la demande en tri après recherche locale/VPD et confirmation du support. Conserver le budget existant de **1,5 s**, **deux fournisseurs**, **trois appels** et **deux recherches simultanées par réplique API**. Vérifier que l’ordre et la limite de temps couvrent aussi les sous-appels Sudoc et que la saisie est immédiatement disponible. Dédupliquer les recherches par support et identifiant normalisé et respecter `Retry-After`.
- Préserver le quota partagé d’UPCitemdb et ses réglages d’activation. Les résultats trouvés, ambigus, vides, en quota ou en échec restent distincts. Limiter le cache négatif de 24 h aux absences confirmées. La copie d’un candidat reste volontaire, avec provenance par champ. La vérification support, code et édition protège contre les CD, coffrets incomplets et notices de faces d’un 78 tours. Une réponse tardive laisse intacte la fiche déjà saisie. Les images requièrent leurs propres droits de publication.
- **Budget Worker de cette livraison** — zéro nouvelle file, zéro nouveau timer, zéro appel de notice depuis le Worker. Les entrées de stock et les transferts de préparations utilisent des commandes métier transactionnelles. La recherche publique, la caisse, la clôture et la publication ne déclenchent pas de trafic fournisseur. Vérifier que les scans médias n’alimentent ni l’enrichissement ISBN ni les jobs de recommandations. Mesurer les délais, collisions, taux de recours aux sources et quotas dans l’API, sans journaliser les recherches brutes.

**Sortie** — Tester les replis simulés, le délai global et la saturation. Arrêter le Worker dans Aspire et couper les fournisseurs. Le tri manuel, la préparation, le transfert, le panier, la reprise et la publication restent utilisables. La récupération des recommandations reste une vérification d’exploitation distincte.

## Lot 6 — Recette, migration et mise en service

1. **Avant migration.** Relever les clients qui consomment les routes pilote, les fenêtres et reçus existants, les gestes encore en attente et les fiches marquées publiées. Préparer un état de référence des fiches, quantités et mouvements. Tester la migration sur un jeu contenant des données de la PR #460 et des sessions livres existantes.
2. **Recette Aspire.** Utiliser les comptes Keycloak locaux avec les rôles tri, caisse et administration. Tester deux navigateurs avec des bases IndexedDB indépendantes, une version de Scan antérieure à la mise à jour et les scénarios ci-dessous. Adapter [Test-LocalMediaPilot.ps1](../../../tools/Test-LocalMediaPilot.ps1) aux parcours ordinaires et conserver un cas explicite de reprise depuis l’ancien protocole.
3. **Déploiement après revue.** Appliquer les migrations compatibles puis l’API. Déployer Catalog et Scan sur le même commit. Contrôler les nouvelles révisions, la santé de l’API, les routes anciennes et nouvelles, les fiches publiques et la version de Scan. La recette opérationnelle comprend une vente mixte et une reprise hors ligne sur les appareils de la bourse. Une fois les clients compatibles et les gestes anciens transmis, planifier séparément le retrait des routes historiques encore en place. Conserver les reçus nécessaires à l’audit et au rejeu.
4. **Retour arrière.** S’appuyer sur les révisions compatibles et garder les données et le schéma additif. Si un nouveau client a déjà écrit des gestes, garder une API capable de les rejouer jusqu’à la fin de la reprise. La suspension d’une source se fait par sa configuration. Une fiche publique peut être masquée sans affecter sa quantité ni les gestes en attente.

| Scénario de recette | Critère de sortie |
|---|---|
| Deux bourses ordinaires, sans réglage pilote | Tri et caisse accessibles selon les règles normales. Une bourse fermée refuse les nouvelles ventes. |
| Session « Prochaine bourse », report et geste tardif | Chaque unité préparée devient disponible à sa mise en rayon, une seule fois. La préparation ne gonfle pas le stock public. |
| DVD coffret, LP, maxi 45, 78 gomme-laque, 16⅔ et vitesse inconnue | Éditions et unités distinctes. Les filtres de vitesse et les détails décrivent le support physique. |
| Dernier exemplaire vendu sur deux postes, perte de réponse puis rejeu | Une seule déduction initiale. Un écart traçable, une annulation qui restaure uniquement ce qui a été déduit. |
| Ancienne Scanette hors ligne, mise à jour et reconnexion | Identifiants, sessions et gestes conservés. Aucun doublon et aucun mouvement perdu. |
| Fiche interne, publiée, épuisée puis masquée | Visibilité conforme en liste et URL directe. Quantités et journal intacts à la dépublication. |
| Recherche à 390 px, sur ordinateur et au clavier | Trois choix lisibles, Livres par défaut, aucun débordement horizontal et retour à la bonne fiche ou au bon résultat. |
| Fournisseurs en panne, Worker arrêté et deux recherches en cours | Tri et caisse utilisables, budget de recherche respecté, pas de requête externe liée aux validations. |

Lancer les tests ciblés Domain, Application, Infrastructure, API et Worker, les suites Catalog et Scan et les builds de production. Vérifier les filtres et la pagination côté serveur sur un jeu représentatif. Reprendre les objectifs de terrain de la spec, dont zéro mouvement perdu ou dupliqué, stock conforme au comptage et 95 % des consultations en cache en moins d’une seconde sur les appareils de la bourse. Documenter les contrôles physiques et la couverture constatée des fournisseurs sur les dons. Ces mesures alimentent l’exploitation courante et ne créent aucun mode de fonctionnement spécial par bourse.
