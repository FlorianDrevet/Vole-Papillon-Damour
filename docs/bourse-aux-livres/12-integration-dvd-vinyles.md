# Ajouter les DVD et les vinyles à la bourse aux livres

> **Version définitive.** Le [plan pour Luna](plan/10-dvd-vinyles-version-definitive.md)
> remplace les dispositions de cette spec sur le pilote et le tri « Prochaine bourse ».
> La section « Catalogue public » décrit la recherche de la version définitive.

**Statut** — Spécification fonctionnelle proposée à la validation de l’association.

Les visiteurs retrouvent un livre, un DVD ou un disque dans le même catalogue et voient ce
qui est disponible. Les bénévoles peuvent trier et vendre les trois supports dans les
parcours actuels. Cette proposition reprend les règles de la spécification DVD et les
étend aux vinyles, aux autres disques à sillons et au catalogue public.
[Spécification DVD d’origine, PR #455](https://github.com/FlorianDrevet/Vole-Papillon-Damour/pull/455)

## 1. Périmètre et mise en service

| Étape | Périmètre |
|---|---|
| Pilote interne sur une bourse | Tri en « Disponible maintenant », recherche, stock, caisse, étiquettes internes des articles sans code, corrections et synchronisation pour les DVD et les disques. |
| Ouverture du catalogue public | Recherche et fiches des deux supports dans Catalog après vérification du stock et du parcours sur la bourse pilote. L’administration peut valider la publication de chaque fiche et la retirer. |
| Extensions à décider | Annonce pour une prochaine bourse, suivi et alertes, réservations, recommandations et historique d’achat membre pour les nouveaux supports. |

Les DVD **vidéo** sont acceptés seuls ou en coffret complet. Les disques à sillons couvrent
les **33⅓, 45, 78 et 16⅔ tours**, ainsi que les autres vitesses ou formats saisis manuellement.
Un disque de 30 cm peut être un 33 tours ou un maxi 45 tours. Un 78 tours peut être en
gomme-laque. Le libellé **« Disques »** inclut ces cas dans la recherche. Les Blu-ray, CD,
DVD audio, supports inscriptibles et coffrets mixtes hors périmètre sont mis de côté.
[Formats de disques](https://musicbrainz.org/doc/Release/Format)

La bourse conserve son encaissement physique. La Scanette comptabilise les sorties. Les
règles de prix existantes s’appliquent aux livres. Le prix des DVD et disques est fixé au
comptoir selon les règles de l’association. [Parcours de tri et de caisse](03-parcours-benevole-scan.md)

## 2. Fiche et stock

**Une fiche correspond à une édition physique.** Deux exemplaires de la même édition
alimentent la même quantité. Un double LP ou un coffret complet compte pour une unité.
Une réédition, un pressage confirmé distinct ou un coffret différent est une autre
fiche. Un titre commun, un numéro d’éditeur commun ou une ressemblance visuelle
ne suffit pas à rapprocher deux fiches. Pour un disque à deux titres, garder le
titre retenu au tri et indiquer l’autre face en détail si elle est identifiée.

| Champ | DVD | Disque |
|---|---|---|
| Obligatoire | Titre et support « DVD » | Titre et support « Disque ». La vitesse peut rester « Inconnue ». |
| Identification | Référence VPD stable, EAN-13 ou UPC-A s’il existe | Référence VPD stable, EAN-13 ou UPC-A s’il existe, référence imprimée et label si lisibles |
| Informations facultatives | Année d’édition, distributeur, langues, sous-titres, zone, nombre de disques | Artiste ou mention « Artistes divers », label, année et pays du pressage, diamètre, matière, nombre de disques. Couleur, finition et type d’édition si distinctifs. |
| Champs de format | Nombre et complétude du coffret | Vitesse 33⅓, 45, 78, 16⅔, autre ou inconnue. Diamètre 17, 25, 30 cm, autre ou inconnu. Matière vinyle, gomme-laque, autre ou inconnue. |

Un code commercial valide identifie une fiche si la correspondance est unique et
cohérente. L’équivalent d’un UPC-A sur 13 chiffres est recherché comme le même code.
Si plusieurs éditions portent le même code ou que le support diverge, le bénévole
choisit à partir du boîtier ou de la pochette. La référence VPD distingue les fiches.
Un article sans code peut recevoir une étiquette VPD scannable, distincte des ISBN,
des codes internes livres et des cartes membre. L’étiquette se colle sur un sachet ou
une protection. La recherche par titre ou référence reste possible sans imprimante.
[Représentation des GTIN](https://support.gs1.org/support/solutions/articles/43000734355-what-is-the-required-format-of-gtin-in-gs1-edi-standards-)

Chaque entrée, sortie, annulation, retrait et correction conserve la fiche, la quantité,
la date, l’auteur et la session ou la bourse applicable. Le stock disponible est un
entier positif ou nul. Le tri vérifie l’état, la concordance avec le boîtier ou la pochette
et la complétude du coffret. Un exemplaire incomplet ou impropre à la vente est mis de côté.
Si un exemplaire déjà compté est écarté, un retrait motivé diminue le stock.

## 3. Catalogue public

Le champ de recherche garde sa place sur l’accueil et la page de résultats. Le sélecteur
sous le champ propose **Livres · DVD · Vinyles**. À l’ouverture sans support explicite,
**Livres** est sélectionné. Chaque choix affiche uniquement les résultats de ce support,
dans la même page. « Vinyles » inclut tous les disques physiques prévus dans le périmètre,
dont les 78 tours en gomme-laque. Le visiteur cherche par titre, par auteur pour un livre
ou par artiste pour un disque. La recherche exacte accepte l’ISBN côté livres et l’EAN/UPC
ou la référence d’édition côté médias.

- **Navigation.** Un lien partagé ouvre la même recherche, le même support et ses filtres.
  Un changement de support conserve la saisie et repart de la première page. Les anciens
  liens « Tous » ouvrent Livres en conservant la saisie.
- **Filtres.** « Disponible maintenant » reste le choix initial. Les filtres propres
  aux livres, aux DVD ou aux disques apparaissent quand le support correspondant est
  sélectionné. Pour les disques, le premier filtre dédié est la vitesse. Les filtres
  restent dans le panneau habituel sur mobile. Les critères inapplicables cessent de
  filtrer lors d’un changement de support. Le renvoi vers la recherche bibliographique
  et le suivi figurent dans le parcours Livres.
- **Résultat.** La carte garde la hiérarchie existante. Titre d’abord, puis auteur,
  artiste ou information d’édition utile, enfin le statut textuel « Disponible » ou
  « Épuisé ». Le libellé « DVD », « Disque » ou « Livre » suffit à identifier le
  support. La vitesse apparaît pour un disque lorsqu’elle est connue. Une vignette
  neutre de même encombrement remplace toute image manquante ou non autorisée.
- **Fiche.** Une URL stable ouvre l’édition sélectionnée et sa disponibilité indicative.
  Les champs facultatifs apparaissent seulement s’ils apportent une information.
  Une nouvelle fiche reste interne jusqu’à validation de sa publication. Une fiche
  publiée à stock nul indique « Épuisé ». Une fiche interne ou retirée de la
  publication est inaccessible par recherche et par lien direct. La disponibilité
  affichée provient du stock VPD.
- **États de recherche.** Sans résultat, permettre de changer de support ou d’élargir la disponibilité
  en conservant la saisie. En cas d’erreur, expliquer l’échec et proposer « Réessayer ».
  La pagination, la recherche, le filtrage et le tri s’effectuent côté serveur.
  Les résultats et les états de chargement gardent la même structure sur mobile
  et ordinateur.

Sur mobile, le champ et le sélecteur de support sont utilisables dès l’arrivée.
Les contrôles ont des libellés lisibles et le support ne repose pas sur une couleur.
Au clavier, les filtres sont accessibles et le retour depuis une fiche restitue
les résultats et le focus. [Catalogue public](04-site-public.md) ·
[Maquettes du site de référence](maquettes/site-actuel/README.md)

## 4. Trier dans la Scanette

Le bénévole ouvre **Trier** une fois, choisit la destination et peut alterner les
supports au même lecteur. Le mode, la connectivité et le nombre de gestes en attente
restent visibles. Le contrôle ISBN et étiquette livre garde la priorité pour leurs
parcours. Une carte membre reste traitée selon l’écran et les droits en vigueur.

| Lecture ou action | Comportement |
|---|---|
| Article connu, code commercial ou étiquette VPD | Afficher un seul résultat avec le support, le titre et la quantité connue. Le bénévole contrôle l’exemplaire et utilise « Ajouter 1 exemplaire » pour un DVD ou un disque conforme. Il revient ensuite au lecteur. |
| Code commercial valide sans fiche | Afficher « Quel support avez-vous ? » et proposer « DVD » ou « Disque » pour cette lecture. Après le choix, démarrer la recherche de notice et laisser visible « Saisir la fiche ». Le choix ne verrouille pas le support du scan suivant. |
| Code absent, illisible ou recherche manuelle | Action unique « Rechercher ou saisir » au niveau du lecteur. Chercher titre, artiste, référence ou code. Afficher les résultats du stock avec leur support et permettre de sélectionner une édition ou de créer la fiche. Un code invalide ne déclenche aucun appel externe. |
| Plusieurs éditions possibles | Afficher les candidats dans une liste courte avec ce qui les distingue, par exemple label, référence, pays, année, vitesse ou coffret. Montrer les valeurs connues. Le bénévole compare son exemplaire et confirme son choix, ou saisit la fiche. |
| Support incompatible, disque ou coffret incomplet | Indiquer le motif et proposer « Reprendre le scan » ou « Mettre de côté ». L’action d’ajout devient disponible seulement sur une fiche du bon support et pour une unité complète. |
| Session « Prochaine bourse » au pilote | Le message explique que l’entrée DVD ou disque se fait en « Disponible maintenant ». Le bénévole peut mettre l’article de côté pour le retrier. Le geste n’entre pas en stock. |

L’écran montre une seule action de validation au premier niveau. Les champs
facultatifs sont repliés sous « Détails de l’édition ». Pendant l’enrichissement, l’état
« Recherche de notice… » laisse la saisie accessible. Une réponse arrivée plus tard
peut être consultée et ne remplace jamais la saisie ou une fiche déjà validée.
Pour un disque sans code, « Imprimer l’étiquette » est disponible après création
si le matériel est prêt et le bénévole peut continuer le tri sans l’imprimer.

Une caméra qui relit le même code tant que la fiche courante est à l’écran ne crée pas
un deuxième geste. Un nouveau scan ou une action d’ajout distincte après validation
permet de compter le deuxième exemplaire. L’action « Annuler » reste accessible
selon les droits de session. Le récapitulatif compte entrées, retraits, annulations
et gestes à transmettre par support. L’écran de consultation indique si les
résultats viennent du cache et quand ils ont été actualisés.
[Parcours bénévoles et choix de destination](03-parcours-benevole-scan.md)

## 5. Notices et sources de secours

La source de départ est toujours le catalogue VPD, en ligne ou dans le cache
de la Scanette. Le bénévole confirme le support et l’édition avant tout ajout en stock.
Les sources externes proposent des données quand aucune fiche VPD n’a été identifiée.

| Recherche | Ordre de consultation | Validation avant de proposer |
|---|---|---|
| DVD avec code-barres | BnF par code, puis Sudoc | Vérifier le code et la mention de DVD vidéo dans la notice. Pour un coffret, rechercher la notice du produit complet. Si les notices de composants ou d’autres supports créent une ambiguïté, demander le choix ou la saisie. |
| Disque avec code-barres | BnF par code, puis UPCitemdb si ses conditions de réutilisation sont compatibles | Vérifier le GTIN, l’identité et le support. Les catégories générales d’UPCitemdb peuvent être erronées. Une suggestion sans vitesse laisse ce champ « Inconnue ». |
| Disque sans code-barres | BnF, puis Deutsche Nationalbibliothek (DNB), par référence imprimée ou normalisée. Recherche par artiste et titre si nécessaire. | Vérifier le label, l’artiste et la description physique. Quand un 78 tours fait l’objet de deux notices de faces, le bénévole choisit un seul disque. |
| DVD sans code ni fiche locale, ou aucun candidat suffisamment précis | Recherche VPD par titre et référence, puis saisie | Une fiche minimale suffit avec titre et support. Le bénévole peut compléter après le tri. |

Les codes invalides, les recherches en doublon et les fournisseurs momentanément
indisponibles ne multiplient pas les appels. Un délai dépassé, un quota atteint ou
une réponse avec support incompatible fait avancer la recherche. Une panne reste
distincte d’une absence de fiche. Seule une réponse effective sans résultat
peut être mise en cache comme absence temporaire. Aucune API externe n’intervient
au moment de la validation de caisse. Les champs repris conservent leur fournisseur,
leur identifiant de notice et la date de récupération. Les images exigent des droits
de publication identifiés. Le formulaire de saisie reste utilisable même si toutes
les sources sont indisponibles.

**Résultats de cadrage.** Pour les DVD, BnF et Sudoc ont confirmé chacun 26 éditions
et leur combinaison 32 sur 40. Pour les disques, BnF et UPCitemdb ont retrouvé
11 éditions sur 12 codées. La BnF a retrouvé 7 des 8 pressages anciens sans code
après normalisation de la référence. La DNB a confirmé les deux 78 tours du lot.
Ces résultats motivent l’ordre proposé et la mesure de couverture sur les dons.
Discogs exigeait une authentification lors de l’essai. MusicBrainz a produit trop
d’erreurs et de dépassements de délai pour le retenir dans la chaîne du pilote.
L’éventuel ajout de MusicBrainz, Discogs, MyBluray ou Barcode Report dépendra des
éditions manquantes et des conditions d’usage. [Catalogue BnF](https://api.bnf.fr/fr/api-sru-catalogue-general) ·
[Réutilisation BnF](https://www.bnf.fr/fr/conditions-de-reutilisations-des-donnees-de-la-bnf) ·
[API Abes](https://abes.fr/api-et-web-services/) ·
[Réutilisation Sudoc](https://abes.fr/reseau-sudoc/reutiliser-les-donnees-sudoc/formats-de-donnees-disponibles/) ·
[Service SRU DNB](https://services.dnb.de/sru/dnb?version=1.1&operation=explain) ·
[Conditions UPCitemdb](https://www.upcitemdb.com/terms)

## 6. Caisse, hors ligne et administration

**Caisse mixte.** Le caissier utilise le lecteur ou « Rechercher ou saisir » pour
l’ensemble du panier. Chaque ligne affiche titre, support et quantité. Le bouton
« Valider » enregistre la sortie pour la bourse ouverte. La carte membre reste
compatible avec les lignes livres. Les lignes DVD et disques figurent dans le
journal de caisse. Une ligne retirée avant validation sort du panier. Après
validation, une annulation autorisée neutralise la vente et restaure seulement
la quantité effectivement déduite, y compris au rapprochement. Elle clôt l’écart
lié, si nécessaire.

**Écarts.** Si une vente physique a lieu avec un article inconnu ou un stock
insuffisant, le caissier choisit « Enregistrer un écart ». Il renseigne le code ou
une courte description s’il ne dispose pas de fiche reconnue. Une sortie inconnue
ne déduit aucune quantité avant rapprochement. Si deux postes vendent le dernier
exemplaire, une seule unité est déduite. La seconde vente déclarée reste traçable
avec un écart. Rapprocher un écart n’applique qu’une seule déduction pour la quantité
qui n’avait pas encore été déduite. Le stock reste positif ou nul.

**Coupure réseau.** Avant la bourse, la Scanette peut charger les fiches et droits
nécessaires. Pendant une coupure, elle affiche « Hors ligne », la dernière mise à
jour du stock et les gestes enregistrés sur l’appareil avec « À synchroniser ».
Les fiches créées localement sont utilisables sur le même poste. Elles apparaissent
sur les autres postes après synchronisation et actualisation du cache. Les gestes
et leur rattachement à la session survivent à la fermeture ou au rechargement.
À la reprise, les droits sont vérifiés et les fiches sont rapprochées avant leurs
mouvements. Un rejeu ne compte jamais deux fois le même geste.

Deux bénévoles qui créent la même édition avec le même GTIN comptent chacun leur
exemplaire après rapprochement. Une divergence de fiche ou un code partagé par
plusieurs éditions passe en résolution manuelle. Les fiches sans code ne sont pas
fusionnées automatiquement. Chaque geste rejeté reste affiché avec son motif et
l’action adaptée, par exemple se reconnecter ou demander un rapprochement.
La clôture indique les gestes à transmettre. Désactiver le pilote ferme la
saisie de nouveaux gestes et laisse traiter ceux qui ont déjà été enregistrés.

| Acteur | Actions |
|---|---|
| Bénévole au tri | Identifier ou créer une fiche, ajouter un exemplaire, enregistrer un retrait motivé et annuler ses gestes selon les droits de session. |
| Bénévole en caisse | Rechercher, valider une sortie, signaler un écart et annuler une vente selon ses habilitations. |
| Administration | Rechercher et filtrer par support, bourse et session. Corriger les fiches et le stock avec motif pour les mouvements, rapprocher les écarts et publier ou masquer les fiches publiques. |

L’administration réutilise les vues du catalogue et du journal de la bourse.
Les vues sont paginées et les recherches et filtres s’appliquent côté serveur.
L’administration voit l’historique des mouvements et des rapprochements. Masquer
une fiche publique ne change ni son stock ni le journal.
[Administration](05-administration.md) · [Exigences non fonctionnelles](07-exigences-non-fonctionnelles.md)

## 7. Recette et décisions avant ouverture

| Scénario | Résultat attendu |
|---|---|
| Recherche publique mobile et ordinateur, changement de support, ouverture d’une fiche puis retour | Une seule recherche, des cartes homogènes, des filtres pertinents et une URL partageable. Le retour restitue la saisie, le filtre et le focus. Aucun défilement horizontal. |
| Un film au même titre existe en livre, DVD et CD de bande originale | Les fiches VPD reconnues restent distinctes. Le CD ne produit pas de fiche DVD ou Disque. Une carte membre n’est jamais proposée comme un article. |
| Trier un livre, un DVD inconnu, un LP sans code et un 78 tours, puis continuer | Les quatre gestes sont comptés une fois. Le choix du support apparaît seulement au besoin. La saisie et la recherche restent utilisables sans API ni imprimante. |
| Même album en 33 tours et en maxi 45 tours de 30 cm, double LP et 78 à deux notices | Les éditions restent distinctes. La vitesse n’est pas déduite du diamètre. Le double LP ou le 78 complet compte pour une unité. |
| La BnF ne trouve pas le DVD coffret ou l’API suivante renvoie le mauvais support | Proposer le bon coffret si identifiable, sinon laisser le choix ou la saisie. Un résultat tardif ne remplace pas la saisie validée. |
| Même édition créée sur deux appareils, un des deux sans réseau | Deux entrées distinctes, une seule fiche si l’identité est confirmée. Un redémarrage ou un rejeu ne crée pas de doublon. Une divergence reste visible en administration. |
| Vente du dernier exemplaire par deux caisses, puis rejeu et annulation | Déduire une seule unité initialement. Tracer l’écart de la deuxième vente et neutraliser uniquement les effets de la vente annulée. |
| Vente d’un article inconnu, rapprochement puis annulation | La sortie reste traçable. Le rapprochement déduit au plus une fois. L’annulation restaure ce qui a effectivement été déduit. |
| Fiche interne, publiée, épuisée puis masquée | Le catalogue ne révèle pas la fiche interne ou masquée. La fiche publiée indique le bon état. La visibilité publique reste indépendante du stock physique. |
| Coupure, clôture, redémarrage, reprise avec geste rejeté, puis désactivation du pilote | La file garde ses gestes et leur origine. Le geste rejeté a un motif visible, la reprise n’applique aucune opération deux fois et les gestes déjà en attente restent transmissibles. |

Répéter sur **deux postes** de la bourse avec 50 à 100 DVD et 30 à 50 disques issus
des dons, dont des coffrets, des exemplaires sans code, des 45 et 78 tours et
plusieurs éditions du même titre. Mesurer le taux de lecture, la contribution réelle
de chaque API, le temps de saisie sans code et le retard de synchronisation.
Critères proposés avant ouverture publique **zéro erreur de support, zéro mouvement
perdu ou dupliqué, stock rapproché conforme au comptage et 95 % des consultations
de fiches en cache en moins d’une seconde**. Vérifier la lisibilité à 390 px, en
mode déconnecté et avec les appareils et l’imprimante de la bourse.

- **Préparation avant événement.** Confirmer que le premier tri peut alimenter le stock
  disponible. Si les dons doivent être mis de côté jusqu’à une date, ajouter l’annonce
  pour cette bourse et le transfert de quantité à l’ouverture avant le pilote concerné.
- **Publication et fournisseurs.** Valider le lot public après la répétition et
  confirmer les droits UPCitemdb avant activation de ce secours. Mesurer les cas
  non résolus avant de choisir une troisième source et décider des images publiques.
