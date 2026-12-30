# DVD et disques dans la bourse

La [spécification commune](../12-integration-dvd-vinyles.md) et le [plan des cinq lots](../plan/09-dvd-vinyles.md) décrivent le pilote de la [PR #460](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/460).

La suite est décrite dans le [plan de la version définitive](../plan/10-dvd-vinyles-version-definitive.md), qui prévoit la transition des contrats utilisés par les Scanettes déjà installées.

## Données et stock

Une fiche représente une édition physique. Un coffret ou un double LP compte pour une unité. Les disques distinguent vitesse, diamètre et matière. Les valeurs inconnues et les autres formats restent possibles. Le code commercial est normalisé, avec équivalence UPC-A et EAN-13. Un même code peut désigner plusieurs éditions. Les références internes VPD-M- sont distinctes des codes livres.

Une fiche est interne à la création. La publication ne modifie pas le stock. Les mouvements conservent auteur, date, motif et liens vers la session, la bourse et le passage en caisse. Les écritures sont versionnées. Un identifiant de geste stable permet de rejouer une réponse perdue. Un même identifiant avec un contenu différent produit un conflit. Une vente sans stock crée un écart. Rapprochement et annulation compensent uniquement les unités réellement déduites.

## Scanette et administration

Le tri « Disponible maintenant » crée ou retrouve une fiche puis ajoute ou écarte un exemplaire. En « Prochaine bourse », le média est mis de côté pour le tri ultérieur. La caisse accepte un panier mixte et signale les ventes à rapprocher. Une référence interne permet d’imprimer une étiquette sans code commercial. La synchronisation conserve les gestes dans IndexedDB, rejoue les créations avant les mouvements et garde les erreurs visibles. Les opérations déjà enregistrées restent transmissibles après la fermeture du pilote.

L’administration gère les fiches, la publication, les corrections motivées, les mouvements, les écarts et le comptage. L’activation interne, la recherche de notices et l’exposition publique sont réglables par bourse. L’exposition publique ouvre les fiches publiées du fonds global. Les recherches et listes sont paginées et filtrées côté serveur. Les fiches internes restent inaccessibles au public, y compris par URL directe.

## Recherche de notices

La recherche externe est déclenchée explicitement depuis la Scanette pour un article inconnu. BnF est prioritaire, puis Sudoc pour un DVD identifié par code, DNB pour une référence ou un titre de disque, ou UPCitemdb pour un disque identifié par code. Les notices doivent être vérifiées avant copie. La provenance est conservée par champ et retirée pour les champs modifiés manuellement.

Le budget initial est de 1,5 s, deux sources, trois appels et deux recherches simultanées par réplica. Les absences confirmées sont mises en cache 24 h. Le quota UPCitemdb est partagé par SQL et limité à un appel par 15 s et 60 par jour. Il faut activer MediaNotices:UpcItemDb:Enabled et MediaNotices:UpcItemDb:RightsConfirmed après validation des droits de conservation. Les échecs et délais laissent la saisie manuelle disponible. Les métriques ne portent que le support, le fournisseur et le statut.

Aucune tâche Worker de notices n’est planifiée. Le tri, la caisse et la publication fonctionnent avec les fournisseurs coupés. Un traitement différé reste une décision ultérieure fondée sur les mesures du pilote.

## Routes principales

| Route | Usage |
|---|---|
| GET /scan/media/pilots, GET /scan/media/cache, GET /scan/media/catalog | Bourses actives, cache et recherche de tri |
| POST /scan/media/lookup, POST /scan/media/operations | Recherche exacte et gestes authentifiés |
| POST /scan/media/notices | Recherche interactive réservée au tri |
| GET/PUT /administration/media/pilots/{fairId} | Commandes du pilote |
| GET/POST /administration/media, GET/PUT /administration/media/{id} | Fiches internes |
| PUT /administration/media/{id}/publication, POST /administration/media/{id}/stock | Publication et stock |
| GET /administration/media/movements, GET /administration/media/discrepancies | Journaux paginés |
| POST /administration/media/discrepancies/{id}/resolve, POST /administration/media/sales/{id}/void | Rapprochement et annulation |
| GET /catalog/items, GET /catalog/media/{id} | Recherche mixte et fiche publiée |

## Mise en service et retour arrière

Appliquer les migrations additives avec le runtime Books, puis l’API et les clients compatibles. Vérifier la reprise d’une ancienne Scanette avant d’activer une seule bourse. Tester le tri, la caisse, le comptage, les étiquettes et une coupure réseau. Ouvrir le public après recette des fiches et du stock. Mesurer les temps de tri, le p95 en cache, la durée de reprise et les résultats des fournisseurs sur des dons réels.

En cas d’incident, couper les notices, les nouveaux gestes ou l’exposition publique selon le besoin. Conserver les tables et les journaux tant que des gestes peuvent rester sur les appareils. Vérifier les écarts avant toute suppression de données. Le retour des migrations supprime les tables ajoutées et exige une sauvegarde et une décision explicite.
