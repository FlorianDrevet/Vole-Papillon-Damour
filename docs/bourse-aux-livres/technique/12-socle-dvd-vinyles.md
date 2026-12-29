# Socle des éditions DVD et disques

Ce premier lot met en place les fiches, le stock et le journal nécessaires au pilote.
La [spécification commune](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/456)
et le [plan des cinq lots](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/459)
donnent le périmètre complet.

## Données et règles

- Une fiche représente une édition physique. Un coffret complet ou un double LP
  compte pour une unité. Le titre et le support suffisent à la création.
- Les vitesses 33⅓, 45, 78 et 16⅔ tours, le diamètre et la matière sont indépendants.
  Les valeurs inconnues et les autres formats restent possibles.
- Les références `VPD-M-` suivies d’un identifiant sont réservées aux médias.
  Les UPC-A et EAN-13 équivalents partagent un GTIN normalisé. Plusieurs éditions
  peuvent porter le même GTIN. La recherche retourne alors les candidats. Les codes
  réservés aux livres restent exclus des identifiants médias.
- Une fiche est interne à sa création. Publication et masquage ne changent pas le stock.
  Les auteurs et dates de création et de modification sont conservés.
- Chaque champ repris d’une notice peut conserver le fournisseur, l’identifiant
  de notice et la date UTC de récupération. Le remplacement manuel efface les
  anciennes attributions qui ne sont pas fournies dans la mise à jour.
- Chaque mouvement conserve son auteur, sa date, son motif et les liens disponibles
  vers la session, la bourse et le passage en caisse. Une vente peut enregistrer un
  écart. Le rapprochement déduit la quantité manquante et une annulation restaure
  uniquement les unités effectivement déduites.
- Le stock ne peut pas devenir négatif. Les versions de stock et de fiche protègent
  les écritures concurrentes. Une opération de stock ou de vente possède un
  identifiant stable. Le rejeu identique restitue son résultat et un identifiant
  réutilisé avec d’autres données provoque un conflit.

## Accès disponibles dans ce lot

| Route | Autorisation et usage |
|---|---|
| `POST /scan/media/lookup` | Rôle Tri ou Caisse. Recherche exacte d’un GTIN ou d’une référence VPD. Les codes livres et cartes membre gardent leur parcours. |
| `GET /administration/media` | Administration. Recherche par préfixe, support et pagination. |
| `POST /administration/media` | Administration. Crée une fiche interne avec son identifiant fourni par le client. |
| `GET` et `PUT /administration/media/{id}` | Administration. Consulte ou remplace les métadonnées et les codes de la fiche. Le support reste fixe. |
| `PUT /administration/media/{id}/publication` | Administration. Publie ou masque une fiche. |
| `POST /administration/media/{id}/stock` | Administration. Enregistre une entrée, un retrait ou une correction motivée. Pour une correction, la quantité demandée est le comptage final. |
| `GET /administration/media/movements` | Administration. Journal paginé avec filtres par fiche, bourse, session et support. |
| `GET /administration/media/discrepancies` | Administration. Écarts paginés, filtrables par bourse, statut et support. |
| `POST /administration/media/discrepancies/{id}/resolve` | Administration. Rapproche un écart avec une édition du bon support. |
| `POST /administration/media/sales/{id}/void` | Administration. Annule une vente et ses effets effectifs sur le stock. |

Les listes sont filtrées et paginées côté serveur, avec 25 résultats par défaut et
100 au maximum. Un conflit HTTP 409 demande une actualisation. Pour une opération
dont la réponse a été perdue, conserver son identifiant au rejeu.

## Limites du lot

Les commandes de vente sont disponibles pour le raccordement de la caisse au lot
suivant. Les écrans Scanette et administration, le rejeu hors ligne, l’activation
par bourse et les lectures publiques restent à livrer. Aucun appel de fournisseur,
traitement planifié ou enrichissement Worker n’est ajouté. Les livres et leurs
contrats restent inchangés.

La migration `AddMediaCatalogStock` ajoute cinq tables. Son retour arrière les
supprime. Dès que des données de pilote existent, conserver les tables et les journaux
pendant la reprise des postes avant d’envisager une suppression.
