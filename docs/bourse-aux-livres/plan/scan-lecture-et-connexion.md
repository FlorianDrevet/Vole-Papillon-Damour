# Lecture des codes et connexion du Scan

## Point de départ

Du 10 au 16 décembre 2026, 629 ajouts en caisse observés dans Application Insights ont pris 2,76 s en médiane et 3,34 s au 95ᵉ percentile après validation du code. La lecture IndexedDB du catalogue entier (environ 19 500 livres) est l’étape dominante. Ces événements couvrent les ajouts aboutis et mélangent les modes de saisie. Ils ne mesurent ni le taux de lecture caméra ni la durée du tri.

La première livraison vise le délai mesuré en caisse et le retour caméra. Le changement de cadence de synchronisation peut être livré indépendamment de la lecture en ligne, dès que les tests de rejeu et de clôture le couvrent. Pour la lecture en ligne, valider la caisse avant d’étendre le contrat au tri.

## 1. Confirmer la lecture et raccourcir l’attente en caisse

- Afficher près du cadre le code accepté et l’état de la recherche. Après une lecture d’un code incompatible, laisser la caméra prête à lire l’ISBN et afficher une indication distincte. Prévoir une aide de cadrage ou de mise au point si la lecture se prolonge. Conserver la saisie manuelle, la lecture photo, les codes internes et l’association d’une carte adhérent en caisse.
- En caisse, lire le livre par sa clé IndexedDB et vérifier sa fiche rare. Le titre et la couverture peuvent être complétés en arrière-plan. Au tri, mesurer séparément l’enregistrement du geste, le verdict et la notice. Les règles liées au stock et aux autres éditions s’appliquent dès le verdict.
- Mesurer côté navigateur la durée jusqu’au premier code décodé, puis la durée jusqu’au résultat. Compter aussi les lectures rejetées, les sessions caméra fermées sans code et leur durée. Émettre des événements agrégés par ouverture ou tentative utilisateur, sans trames vidéo, contenu de code, identifiant d’adhérent ou ISBN. Distinguer une tentative sans lecture confirmée d’une simple ouverture de caméra.

## 2. Privilégier l’API quand elle répond vite

- La PWA ne peut pas se baser de façon fiable sur la puissance du Wi-Fi. Utiliser les réponses récentes de l’API métier pour estimer sa disponibilité. Les notices bibliographiques peuvent venir du cache du service worker. Un réseau annoncé par le navigateur déclenche une nouvelle tentative, et une succession d’erreurs de transport ou de délais dépassés privilégie temporairement la copie locale. Les erreurs d’autorisation suivent le parcours de reconnexion. Une réponse métier valide, y compris une absence confirmée, reste distincte d’une panne.
- Commencer par une lecture **authentifiée et sans écriture** par code ciblé. En caisse, le contrat doit couvrir l’ISBN, les codes internes, le stock et le statut réel des livres rares. Le détail du catalogue public masque des livres sans notice ou retirés et ne suffit pas pour décider d’une vente. Au tri, ajouter le verdict serveur après comparaison avec les règles locales sur les autres éditions, les demandes, le stock, le mode de session et les réglages de l’association.
- Essayer une fenêtre initiale de 750 ms pour le résultat en ligne avant le repli local et un délai de récupération de 30 s après un échec réseau. Ajuster ces valeurs à partir de la télémétrie et du Wi-Fi réel. Une réponse tardive ne remplace jamais un verdict déjà présenté ou un nouveau scan. Superposer les ventes et gestes locaux en attente s’ils concernent le résultat. Tester la parité avant de généraliser la bascule au tri.
- Conserver l’enregistrement durable des gestes, ventes et clôtures dans IndexedDB, le rejeu par identifiant idempotent et les droits Entra. Sur un appareil sans copie exploitable, signaler si le catalogue hors ligne est indisponible lorsque l’API ne répond plus. La file locale reste utilisable indépendamment de la copie du catalogue.

## 3. Rafraîchir la copie en arrière-plan

- Dissocier l’envoi des gestes, ventes et clôtures de la récupération du catalogue. Rafraîchir par delta à l’ouverture si la copie manque ou est ancienne, puis à cadence espacée en fonctionnement normal et au retour d’un réseau utilisable si elle est due. Garder la synchronisation manuelle immédiate. La mise à jour des fiches rares suit le même principe, avec l’envoi de leurs modifications locales préservé.
- Mesurer la concurrence avec les scans au moment de télécharger et d’appliquer le delta. Limiter la reprise à une opération à la fois et conserver le dernier catalogue exploitable et son watermark si une mise à jour échoue. Si les premiers chargements ou les gros deltas perturbent le tri, mesurer la taille et la durée des lots avant de modifier le contrat de synchronisation.

## Validation au local des livres

- Répéter une série de scans en tri et en caisse avec des livres connus, des ISBN absents, des codes internes, un livre rare disponible puis vendu, un QR sans rapport et une carte adhérent. Refaire la série depuis la caméra, la saisie manuelle et un lecteur externe.
- Tester sur les téléphones concernés, en Wi-Fi normal, avec délai simulé, avec Wi-Fi sans accès à l’API et lors d’une coupure avant et après lecture. Couvrir un premier démarrage sans copie, un résultat serveur absent malgré une copie ancienne, un jeton expiré et un retour de connexion pendant un nouveau scan. Vérifier la lisibilité et la stabilité de l’interface sur un petit écran. Comparer les temps jusqu’à lecture, jusqu’à affichage et jusqu’à reprise de la caméra.
- Cible initiale de mesure après lecture valide en caisse : affichage de la ligne en moins d’une seconde au 95ᵉ percentile sur le matériel du local. Vérifier qu’aucun geste ou vente n’est perdu, dupliqué ou affiché comme confirmé pendant la coupure. Rejouer après reconnexion avec une synchronisation du catalogue en cours et contrôler le stock final.
