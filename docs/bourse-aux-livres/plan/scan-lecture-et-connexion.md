# Lecture des codes et connexion du Scan

## Point de départ

Du 10 au 16 décembre 2026, 629 ajouts en caisse observés dans Application Insights ont pris 2,76 s en médiane et 3,34 s au 95ᵉ percentile après validation du code. La lecture IndexedDB du catalogue entier (environ 19 500 livres) est l’étape dominante. Ces événements couvrent les ajouts aboutis et mélangent les modes de saisie. Ils ne mesurent ni le taux de lecture caméra ni la durée du tri.

Le retour caméra et la lecture locale ciblée réduisent le délai mesuré en caisse. La recherche en ligne et la synchronisation en arrière-plan complètent ce parcours. Les contrôles de rejeu et de clôture couvrent les ventes et les gestes conservés pendant la bascule réseau.

## 1. Confirmer la lecture et raccourcir l’attente en caisse

- Afficher près du cadre le code accepté et l’état de la recherche. Après une lecture d’un code incompatible, laisser la caméra prête à lire l’ISBN et afficher une indication distincte. Prévoir une aide de cadrage ou de mise au point si la lecture se prolonge. Conserver la saisie manuelle, la lecture photo, les codes internes et l’association d’une carte adhérent en caisse.
- En caisse, lire le livre par sa clé IndexedDB et vérifier sa fiche rare. Le titre et la couverture peuvent être complétés en arrière-plan. Au tri, mesurer séparément l’enregistrement du geste, le verdict et la notice. Les règles liées au stock et aux autres éditions s’appliquent dès le verdict.
- Mesurer côté navigateur la durée jusqu’au premier code décodé, puis la durée jusqu’au résultat. Compter aussi les lectures rejetées, les sessions caméra fermées sans code et leur durée. Émettre des événements agrégés par ouverture ou tentative utilisateur, sans trames vidéo, contenu de code, identifiant d’adhérent ou ISBN. Distinguer une tentative sans lecture confirmée d’une simple ouverture de caméra.

## 2. Privilégier l’API quand elle répond vite

- La PWA ne peut pas se baser de façon fiable sur la puissance du Wi-Fi. Utiliser les réponses récentes de l’API métier pour estimer sa disponibilité. Les notices bibliographiques peuvent venir du cache du service worker. Un réseau annoncé par le navigateur déclenche une nouvelle tentative, et une succession d’erreurs de transport ou de délais dépassés privilégie temporairement la copie locale. Les erreurs d’autorisation suivent le parcours de reconnexion. Une réponse métier valide, y compris une absence confirmée, reste distincte d’une panne.
- Commencer par une lecture **authentifiée et sans écriture** par code ciblé. En caisse, le contrat doit couvrir l’ISBN, les codes internes, le stock et le statut réel des livres rares. Le détail du catalogue public masque des livres sans notice ou retirés et ne suffit pas pour décider d’une vente. Au tri, ajouter le verdict serveur après comparaison avec les règles locales sur les autres éditions, les demandes, le stock, le mode de session et les réglages de l’association.
- Le point d’entrée Scan renvoie le livre, la fiche rare et, pour le tri, les données nécessaires aux règles d’éditions liées. Les liens ISBN qui pointent vers le code recherché disposent d’un index SQL dédié. Une absence métier est représentée dans une réponse réussie. La migration et la nouvelle API précèdent le déploiement de la PWA.
- Accorder 750 ms au résultat en ligne, puis reprendre la copie locale. Après un échec réseau, Scan privilégie la copie pendant 15 s et autorise une nouvelle tentative dès que le navigateur signale une reconnexion. Une réponse tardive ne remplace pas un verdict déjà présenté ou un nouveau scan. Si une vente ou un geste en attente affecte le résultat, conserver la projection locale correspondante.
- Conserver l’enregistrement durable des gestes, ventes et clôtures dans IndexedDB, le rejeu par identifiant idempotent et les droits Entra. Sur un appareil sans copie exploitable, signaler si le catalogue hors ligne est indisponible lorsque l’API ne répond plus. La file locale reste utilisable indépendamment de la copie du catalogue.

## 3. Rafraîchir la copie en arrière-plan

- Dissocier l’envoi des gestes, ventes et clôtures de la récupération du catalogue. Rafraîchir par delta si la copie manque ou a plus de cinq minutes. En cas d’échec, espacer les tentatives automatiques d’une minute et réessayer au retour de la connexion si le catalogue doit être mis à jour. La synchronisation manuelle force le rafraîchissement. L’envoi des modifications locales des livres rares continue indépendamment de cette cadence.
- Mesurer la concurrence avec les scans au moment de télécharger et d’appliquer le delta. Sérialiser les téléchargements et appliquer le delta et son watermark dans la même transaction que la lecture des gestes et des ventes locales à conserver. Une mise à jour échouée garde le dernier catalogue exploitable. Mesurer la taille et la durée des premiers chargements sur les appareils du local.

## Validation au local des livres

- Répéter une série de scans en tri et en caisse avec des livres connus, des ISBN absents, des codes internes, un livre rare disponible puis vendu, un QR sans rapport et une carte adhérent. Refaire la série depuis la caméra, la saisie manuelle et un lecteur externe.
- Tester sur les téléphones concernés, en Wi-Fi normal, avec délai simulé, avec Wi-Fi sans accès à l’API et lors d’une coupure avant et après lecture. Couvrir un premier démarrage sans copie, un résultat serveur absent malgré une copie ancienne, un jeton expiré et un retour de connexion pendant un nouveau scan. Vérifier la lisibilité et la stabilité de l’interface sur un petit écran. Comparer les temps jusqu’à lecture, jusqu’à affichage et jusqu’à reprise de la caméra.
- Cible initiale de mesure après lecture valide en caisse : affichage de la ligne en moins d’une seconde au 95ᵉ percentile sur le matériel du local. Vérifier qu’aucun geste ou vente n’est perdu, dupliqué ou affiché comme confirmé pendant la coupure. Rejouer après reconnexion avec une synchronisation du catalogue en cours et contrôler le stock final.

## Ordre de déploiement

1. Lancer `Books runtime - deploy` avec les migrations pour livrer l’index des liens ISBN et l’API.
2. Vérifier que les nouvelles révisions API et Worker sont actives. Exécuter le [script SQL de réconciliation](../../../src/Backend/Vole_Papillon_Damour.Infrastructure/Migrations/ReconcileBookIsbndbOtherIsbnRelations.sql) pour reprendre les écritures de notices effectuées par les anciennes révisions pendant le déploiement. Le script verrouille les tables des notices et des liens pendant la reconstruction. Choisir une période creuse.
3. Lancer `Scan - deploy`, puis vérifier le parcours au local des livres.
