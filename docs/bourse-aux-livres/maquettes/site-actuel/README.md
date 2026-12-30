# Maquette de référence du site des livres

## Recherche des supports

Les écrans P04 à P06 proposent **Livres · DVD · Vinyles**, avec Livres sélectionné à l’ouverture.
Le sélecteur conserve la saisie. Les DVD et vinyles présentent leurs résultats séparément,
avec la disponibilité et, pour les disques, le filtre de vitesse. Le choix « Inclure les épuisés »
permet de voir les fiches publiées sans stock. Ouvrir une carte puis revenir conserve le support.
Les exemples de médias sont fictifs. Les variantes mobiles importent les mêmes écrans.

**Point de départ de toute évolution de livres.volepapillondamour.fr.** Elle reproduit le
site déployé le 28 décembre 2026 (commit `28abd68`), à 1440 et 390 px : 75 écrans et états.

- Maquette en ligne : [Site des livres : maquette de référence](https://claude.ai/artifact/V88MGaCgm7jyuBwvy4Zad9), 21 pages rangées
  en « Public », « Membre » et « Admin ».
- Ce dossier contient les mêmes fichiers. C'est le seul jeu de sources.

Les maquettes de [`../catalogue/`](../catalogue/) sont l'historique : ne plus partir d'elles.

## Fichiers

- `*.dc.html` : un écran, ouvrable dans un navigateur. Réduire la fenêtre montre la version mobile.
- `*-mobile.dc.html` : planche de 390 px, qui importe l'écran ordinateur. Une seule source à
  modifier. Exceptions, avec leur propre contenu : `P07`, `P11`, `P12`, `P13` et `P27`.
- `base.css` : styles réels du Catalog et de SharedUi, rangés par composant. `data-c="x"`
  désigne un élément du composant Angular `x`, `data-h="x"` sa racine.
- `data-zone` : zones à citer dans un plan.
- `canvas.json` : pages, positions et titres.

## Fidélité

Le code de `28abd68`, recompilé avec la configuration de production, donne des fichiers
identiques à ceux servis en ligne. Les écrans ont été rendus avec ce code, convertis, puis
comparés image par image au rendu d'origine : écart d'environ 1 % des pixels au plus.

Colonne « Vérifié » : « en ligne » = écran aussi consulté sur le site, sans rien y modifier ;
« code déployé » = état non ouvert en ligne (formulaire, fenêtre, état vide, carte
personnelle), rendu depuis le code déployé.

## Données

- Réels : titres, auteurs, éditeurs du catalogue public, prochaine bourse, 20028 titres.
- Exemples : toutes les personnes, coordonnées, achats et chiffres d'administration, les livres
  `[Exemple]`, les livres rares (la vitrine en ligne est vide), les couvertures et les résumés.
- Ne jamais mettre ici de donnée d'un membre ou d'un demandeur : le dépôt est public.

## Écarts entre les anciennes maquettes et le site

### Site public

| Sujet | Ancienne maquette | Site actuel |
|---|---|---|
| Menu | Rechercher, Catalogue par genre, La prochaine bourse | Accueil, Rechercher, Trouver mon prochain livre, Livres rares, Les prochaines dates, site de l'association |
| Accueil | Recherche simple, bourse en grand bloc | Genre dans la recherche, bourse en une ligne, encart coups de cœur, étapes « Suivez un livre » |
| Catalogue par genre | Page à part, pages numérotées | Fondu dans la recherche, avec Précédente et Suivante |
| Recherche | Liste seule | Liste ou grille, 3 à 5 cartes par rangée, genres favoris, fenêtre de tous les genres |
| Livres absents | « Ajouter à ma liste de recherche » | « Suivre ce titre », « Suivre cette édition », « Suivre ces titres » |
| Fiche livre | Disponibilité seule | Résumé, Ma sélection, coup de cœur, livres proches, autres éditions |
| Sans maquette d'ensemble | | Livres rares, Prochaines dates, Trouver mon prochain livre, Œuvre, pages d'information, cookies, désinscription |

### Espace connecté

| Sujet | Ancienne maquette | Site actuel |
|---|---|---|
| Onglets | Ma liste de recherche, Préférences et compte | Livres recherchés, Ma sélection, Mes achats, Ma carte, Compte et données, et Ma contribution pour un bénévole |
| Accueil | Identique pour tous | Suggestions personnelles d'après les coups de cœur |
| Livre introuvable | Maquette séparée | Intégré à Ma sélection |

### Administration

| Sujet | Ancienne maquette | Site actuel |
|---|---|---|
| Menu | Pilotage, Travail, Comptes, Réglages | Pendant la bourse, Le fonds de livres, Réservé à l'administration, avec compteurs |
| Inventaire (remise à plat) | Écran complet et tuile d'écart | **N'existe pas sur le site** |
| Tableau de bord | 8 tuiles, choix de période | 4 tuiles, tout l'historique, état d'ISBNdb, livres introuvables et demandes |
| Catalogue | Trois files de travail | Liste des livres disponibles, recherche, ajustement du nombre d'exemplaires |
| Fiches incomplètes | Une file du Catalogue | Trois pages : Analyse des ISBNs, ISBN non trouvés, Livres hors ISBNdb |
| Statistiques | Une page par bourse | Quatre onglets : bourse, évolution, livres, bénévoles |
| Comptes | Bénévoles et membres sur la même page | Deux onglets, rôle Livres rares en plus, fiche d'un membre |
| Nouvelles rubriques | | Livres introuvables, Demandes manuelles, Livres rares, Livres sans ISBN, E-mail avant la bourse |

## Anomalies du site reproduites telles quelles

1. Mentions légales à 390 px : le texte est coupé à droite, le contenu fait 445 px de large.
2. `/trouver-mon-prochain-livre` répond 404 en accès direct ; le lien du menu fonctionne.
3. Administration : des statuts restent en anglais (« Completed », « Resolved », « Manual »).
4. `/administration/alerts` existe mais n'est dans aucun menu.
5. Accueil : le bouton orange « Rechercher » a un contraste de 2,7:1 (4,5:1 recommandé).

## Hors périmètre

E-mails envoyés (voir `docs/features/book-alert-email-template/maquettes/`), écrans de
connexion Microsoft, application de scan, messages d'erreur et de chargement.

## Garder la maquette à jour

1. Une évolution part d'une copie des écrans concernés, de `base.css`, `images/` et `fonts/`.
2. Une fois l'évolution déployée, reporter ses écrans ici et dans la maquette en ligne.
3. Relire la maquette en ligne avant de la modifier : Florian a pu la retoucher.

## Écrans

### Public · Accueil et menu

| Écran | Fichier | Adresse | Vérifié |
|---|---|---|---|
| Accueil, visiteur | `Main.dc.html` | `/` | en ligne |
| Accueil, menu des genres ouvert | `P02-Accueil-genres.dc.html` | `/` | code déployé |
| Bandeau cookies | `P26-Bandeau-cookies.dc.html` | `/` | code déployé |
| Menu mobile ouvert | `P27-Menu-mobile.dc.html` | `/` | code déployé |

### Public · Recherche

| Écran | Fichier | Adresse | Vérifié |
|---|---|---|---|
| Recherche, tout le catalogue (grille) | `P04-Recherche.dc.html` | `/recherche` | en ligne |
| Recherche « harry », vue liste | `P05-Recherche-liste.dc.html` | `/recherche?q=harry` | en ligne |
| Recherche sans résultat | `P06-Recherche-vide.dc.html` | `/recherche?q=zzzzqq` | en ligne |
| Recherche, choix des genres | `P07-Recherche-genres.dc.html` | `/recherche` | code déployé |

### Public · Fiches livre et œuvre

| Écran | Fichier | Adresse | Vérifié |
|---|---|---|---|
| Fiche livre, disponible | `P11-Fiche-disponible.dc.html` | `/livres/…-9782070528189` | en ligne |
| Fiche livre, annoncé pour la prochaine bourse | `P12-Fiche-annonce.dc.html` | `/livres/…-9780000000019` | code déployé |
| Fiche livre, épuisé | `P13-Fiche-epuise.dc.html` | `/livres/…-9780000000026` | code déployé |
| Fiche livre sans ISBN | `P14-Fiche-sans-ISBN.dc.html` | `/livres/…-2000000001197` | en ligne |
| Éditions d’une œuvre | `P15-Oeuvre.dc.html` | `/oeuvre/OL82536W` | en ligne |

### Public · Livres rares

| Écran | Fichier | Adresse | Vérifié |
|---|---|---|---|
| Livres rares, avec fiches | `P08-Livres-rares.dc.html` | `/livres-rares` | code déployé |
| Livres rares, vitrine vide (état du 28/12/2026) | `P09-Livres-rares-vide.dc.html` | `/livres-rares` | en ligne |
| Fiche d’un livre rare | `P10-Livre-rare.dc.html` | `/livres-rares/exemple-livre-rare-1` | code déployé |

### Public · Prochaines dates

| Écran | Fichier | Adresse | Vérifié |
|---|---|---|---|
| Les prochaines dates | `P03-Prochaines-dates.dc.html` | `/prochaines-dates` | en ligne |

### Public · Trouver mon prochain livre et connexion

| Écran | Fichier | Adresse | Vérifié |
|---|---|---|---|
| Trouver mon prochain livre, sans coup de cœur | `P16-Coups-de-coeur-vide.dc.html` | `/trouver-mon-prochain-livre` | code déployé |
| Trouver mon prochain livre, visiteur | `P17-Coups-de-coeur-visiteur.dc.html` | `/trouver-mon-prochain-livre` | code déployé |
| Mon compte, non connecté | `P18-Connexion.dc.html` | `/compte` | en ligne |

### Public · Pages d’information

| Écran | Fichier | Adresse | Vérifié |
|---|---|---|---|
| Mentions légales | `P19-Mentions-legales.dc.html` | `/mentions-legales` | en ligne |
| Confidentialité | `P20-Confidentialite.dc.html` | `/confidentialite` | en ligne |
| Vos données et le RGPD | `P21-Donnees-personnelles.dc.html` | `/donnees-personnelles` | en ligne |
| Politique de cookies | `P22-Cookies.dc.html` | `/politique-de-cookies` | en ligne |
| Accessibilité | `P23-Accessibilite.dc.html` | `/accessibilite` | en ligne |
| Désinscription des e-mails, non connecté | `P24-Desinscription.dc.html` | `/desinscription` | en ligne |
| Page introuvable (404) | `P25-Introuvable.dc.html` | `/adresse inconnue` | en ligne |

### Membre · Accueil et coups de cœur

| Écran | Fichier | Adresse | Vérifié |
|---|---|---|---|
| Accueil, membre avec suggestions | `C01-Accueil-membre.dc.html` | `/` | en ligne |
| Trouver mon prochain livre, membre | `C12-Coups-de-coeur.dc.html` | `/trouver-mon-prochain-livre` | en ligne |
| Ajouter un coup de cœur | `C13-Ajouter-coup-de-coeur.dc.html` | `/trouver-mon-prochain-livre` | code déployé |

### Membre · Livres recherchés

| Écran | Fichier | Adresse | Vérifié |
|---|---|---|---|
| Livres recherchés | `C02-Livres-recherches.dc.html` | `/compte` | en ligne |
| Livres recherchés, liste vide | `C03-Livres-recherches-vide.dc.html` | `/compte` | code déployé |

### Membre · Ma sélection

| Écran | Fichier | Adresse | Vérifié |
|---|---|---|---|
| Ma sélection | `C04-Ma-selection.dc.html` | `/compte` | en ligne |
| Ma sélection, vide | `C05-Ma-selection-vide.dc.html` | `/compte` | code déployé |
| Ma sélection, signaler un livre introuvable | `C06-Signaler-introuvable.dc.html` | `/compte` | code déployé |

### Membre · Achats et carte

| Écran | Fichier | Adresse | Vérifié |
|---|---|---|---|
| Mes achats | `C07-Mes-achats.dc.html` | `/compte` | en ligne |
| Mes achats, vide | `C08-Mes-achats-vide.dc.html` | `/compte` | code déployé |
| Ma carte | `C09-Ma-carte.dc.html` | `/compte` | code déployé |

### Membre · Compte et bénévole

| Écran | Fichier | Adresse | Vérifié |
|---|---|---|---|
| Compte et données | `C10-Compte-et-donnees.dc.html` | `/compte` | en ligne |
| Ma contribution (bénévole) | `C11-Ma-contribution.dc.html` | `/compte` | code déployé |

### Admin · Pilotage et accès

| Écran | Fichier | Adresse | Vérifié |
|---|---|---|---|
| Tableau de bord | `A01-Tableau-de-bord.dc.html` | `/administration/overview` | en ligne |
| Administration, non connecté | `A35-Connexion-admin.dc.html` | `/administration/overview` | code déployé |
| Administration, espace réservé | `A34-Acces-refuse.dc.html` | `/administration/overview` | code déployé |
| Alertes (page hors menu) | `A33-Alertes.dc.html` | `/administration/alerts` | code déployé |

### Admin · Sessions de scan

| Écran | Fichier | Adresse | Vérifié |
|---|---|---|---|
| Sessions de scan | `A02-Sessions.dc.html` | `/administration/sessions` | en ligne |
| Corriger une session | `A03-Corriger-session.dc.html` | `/administration/sessions` | code déployé |

### Admin · Désengorgement et introuvables

| Écran | Fichier | Adresse | Vérifié |
|---|---|---|---|
| Désengorgement | `A04-Desengorgement.dc.html` | `/administration/dead-stock` | en ligne |
| Livres introuvables, à vérifier | `A05-Introuvables.dc.html` | `/administration/not-found` | en ligne |
| Livres introuvables, traités | `A06-Introuvables-traites.dc.html` | `/administration/not-found` | code déployé |
| Livres introuvables, retirer un exemplaire | `A07-Introuvables-retrait.dc.html` | `/administration/not-found` | code déployé |

### Admin · Demandes manuelles

| Écran | Fichier | Adresse | Vérifié |
|---|---|---|---|
| Demandes manuelles, à remettre | `A08-Demandes-trouvees.dc.html` | `/administration/manual-requests` | en ligne |
| Demandes manuelles, en recherche | `A09-Demandes-en-cours.dc.html` | `/administration/manual-requests` | code déployé |
| Demandes manuelles, closes | `A10-Demandes-closes.dc.html` | `/administration/manual-requests` | code déployé |
| Demandes manuelles, personnes | `A11-Demandes-personnes.dc.html` | `/administration/manual-requests` | code déployé |
| Demandes manuelles, fiche d’une personne | `A12-Demandes-fiche-personne.dc.html` | `/administration/manual-requests` | code déployé |

### Admin · Catalogue

| Écran | Fichier | Adresse | Vérifié |
|---|---|---|---|
| Catalogue | `A13-Catalogue.dc.html` | `/administration/catalogue` | en ligne |
| Fiche livre en édition | `A14-Fiche-livre.dc.html` | `/administration/catalogue` | code déployé |

### Admin · ISBN et sources

| Écran | Fichier | Adresse | Vérifié |
|---|---|---|---|
| Analyse des ISBNs | `A15-Analyse-ISBN.dc.html` | `/administration/isbn-queue` | en ligne |
| ISBN non trouvés | `A16-ISBN-non-trouves.dc.html` | `/administration/isbn-not-found` | en ligne |
| ISBN non trouvés, importer un CSV | `A17-ISBN-import.dc.html` | `/administration/isbn-not-found` | code déployé |
| Livres hors ISBNdb | `A18-Hors-ISBNdb.dc.html` | `/administration/isbndb-absent` | en ligne |

### Admin · Livres rares et sans ISBN

| Écran | Fichier | Adresse | Vérifié |
|---|---|---|---|
| Livres rares | `A19-Livres-rares.dc.html` | `/administration/rare-books` | en ligne |
| Fiche rare en édition | `A20-Livre-rare-edition.dc.html` | `/administration/rare-books` | code déployé |
| Livres sans ISBN | `A21-Sans-ISBN.dc.html` | `/administration/books-without-isbn` | en ligne |
| Livres sans ISBN, ajouter un livre | `A22-Sans-ISBN-ajout.dc.html` | `/administration/books-without-isbn` | code déployé |

### Admin · Statistiques

| Écran | Fichier | Adresse | Vérifié |
|---|---|---|---|
| Statistiques par bourse | `A23-Stats-bourse.dc.html` | `/administration/statistics` | en ligne |
| Statistiques, évolution | `A24-Stats-evolution.dc.html` | `/administration/statistics?tab=evolution` | en ligne |
| Statistiques, les livres | `A25-Stats-livres.dc.html` | `/administration/statistics?tab=books` | en ligne |
| Statistiques des bénévoles | `A26-Stats-benevoles.dc.html` | `/administration/statistics?tab=volunteers` | en ligne |

### Admin · Comptes, e-mail et paramètres

| Écran | Fichier | Adresse | Vérifié |
|---|---|---|---|
| Comptes et rôles, bénévoles | `A27-Comptes.dc.html` | `/administration/accounts` | en ligne |
| Comptes et rôles, créer un compte | `A28-Creer-compte.dc.html` | `/administration/accounts` | code déployé |
| Comptes et rôles, membres du site | `A29-Membres.dc.html` | `/administration/accounts` | code déployé |
| Fiche d’un membre | `A30-Fiche-membre.dc.html` | `/administration/accounts` | code déployé |
| E-mail avant la bourse | `A31-Email-avant-bourse.dc.html` | `/administration/fair-digest` | en ligne |
| Paramètres | `A32-Parametres.dc.html` | `/administration/settings` | en ligne |
