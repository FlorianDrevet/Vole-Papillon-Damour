# Intégrer les DVD à la bourse aux livres

**Statut** — Proposition fonctionnelle à valider avant réalisation.

## 1. Objectif et périmètre du pilote

Un bénévole peut recevoir, identifier et retrouver des DVD vidéo, puis enregistrer leur
sortie au même comptoir que les livres. La Scanette permet d’alterner les deux supports
dans la même session de tri et dans le même écran de caisse. Le prix est décidé et encaissé
au comptoir selon les règles de la bourse. L’application suit les quantités et les
mouvements. [Parcours de tri et de caisse](03-parcours-benevole-scan.md) ·
[Règles de la bourse](06-regles-metier.md)

Le pilote couvre les DVD vidéo disponibles dès le tri, à l’unité ou en coffret complet.
Il traite les EAN-13, les boîtiers sans code lisible, la saisie manuelle, les corrections
d’inventaire et les coupures réseau. Son activation est réservée à une bourse pilote.

L’annonce à une prochaine bourse, la publication dans le catalogue public, l’historique
d’achat membre, l’impression d’étiquettes DVD et la prise en charge des Blu-ray, des
combos et des UPC-A sont des extensions à décider après le pilote. Voir
[Décisions à valider](#8-décisions-à-valider).

| Acteur | Actions autorisées |
|---|---|
| Tri | Identifier ou créer une fiche DVD, enregistrer une entrée, retirer un exemplaire détérioré et annuler ses gestes de tri selon les droits de session existants. |
| Caisse | Rechercher une fiche, valider une sortie, signaler un écart et annuler une vente selon les habilitations existantes. |
| Administration | Corriger les fiches et les quantités avec un motif, résoudre les écarts et consulter l’historique. |

## 2. Fiche DVD et stock

- **Une fiche représente une édition physique.** Plusieurs boîtiers de la même édition
  partagent une quantité. Deux éditions portant des codes différents ont deux fiches,
  même si le film et le titre sont identiques. Un coffret complet constitue une unité,
  quel que soit le nombre de disques.
- **Une référence VPD identifie chaque fiche.** L’EAN-13, facultatif et contrôlé, identifie
  au plus une fiche DVD et sert à la recherche. Un DVD sans code reste trouvable par titre
  et référence VPD. Une correspondance de titre seule ne suffit pas à fusionner deux fiches.
- **Le titre est obligatoire.** L’année de l’édition, le distributeur, les langues, la
  zone et le nombre de disques sont facultatifs. Une fiche affiche le support DVD et sa
  disponibilité. Un champ inconnu peut rester vide. Le pilote utilise une vignette neutre.
- **Chaque mouvement est traçable.** Une entrée, une sortie, une annulation, un retrait
  ou une correction conserve la fiche, la quantité, l’horodatage et l’auteur, ainsi que
  la session de tri ou la bourse lorsqu’elle s’applique. Le stock disponible est un entier
  positif ou nul. Les corrections restent visibles dans l’historique.

## 3. Trier et retrouver un DVD

1. Dans une session « Disponible maintenant », le bénévole scanne un boîtier ou saisit
   son code. Un ISBN, une étiquette livre ou une carte membre suivent le traitement
   existant selon l’écran et les droits. Ces codes ne peuvent créer une fiche DVD.
2. Si le code correspond à un DVD du stock, la Scanette affiche son titre et sa quantité.
   Le bénévole vérifie le disque, la cohérence avec le boîtier et la complétude d’un
   coffret, puis valide l’entrée. La lecture répétée du même code par la caméra désigne
   le même geste tant qu’il n’a pas été validé ou écarté. Une nouvelle validation permet
   d’ajouter un autre exemplaire.
3. Si l’EAN-13 est inconnu, le bénévole confirme qu’il s’agit d’un DVD. Il peut accepter
   une proposition de notice ou saisir le titre immédiatement. En cas de code illisible
   ou absent, il recherche d’abord l’édition par titre, puis choisit une fiche ou en
   crée une avec une référence VPD. Un code invalide ne déclenche pas d’appel externe.
4. Si le support est incompatible, l’écran affiche le support trouvé et permet de
   reprendre le scan. Si le DVD ou le coffret est incomplet ou impropre à la vente,
   le bénévole le met de côté sans entrée en stock. Si sa fiche était déjà en stock,
   un retrait motivé diminue le stock sans compter une vente.
5. Le récapitulatif de session affiche les entrées, les retraits et les gestes DVD
   encore à transmettre, à côté des compteurs livres. En mode « Prochaine bourse »,
   une tentative d’entrée DVD propose de mettre le boîtier de côté pour un tri ultérieur
   en mode disponible. Elle ne modifie aucun stock.

La recherche de la Scanette retourne les livres et DVD visibles pour le rôle courant.
Elle permet une recherche par titre, code ou référence et des filtres par support et
disponibilité. Les résultats portent un libellé de support, en complément de tout
repère visuel. En ligne, la recherche, les filtres et la pagination s’effectuent côté
serveur. Hors ligne, l’écran indique que les résultats et quantités viennent du cache.

## 4. Proposer une notice à partir du code-barres

| Ordre | Source | Règle de passage à la suite |
|---|---|---|
| 1 | Catalogue VPD, en ligne et dans le cache de la Scanette | Une fiche VPD identifiée suffit. Si le réseau est indisponible, le bénévole peut poursuivre avec le cache ou la saisie manuelle. |
| 2 | BnF, recherche exacte par EAN | En l’absence de proposition exploitable, passer au Sudoc. |
| 3 | Sudoc, recherche par numéro et vérification de l’EAN dans la notice | Si aucune proposition exploitable n’est trouvée, la saisie manuelle reste ouverte. |

La Scanette propose une fiche uniquement si la notice contient le code exact, un titre
et un support DVD vidéo. Pour un coffret, elle privilégie la notice du coffret complet.
Plusieurs résultats indissociables ou des informations incohérentes déclenchent un choix
explicite ou une saisie manuelle. Le bénévole valide toujours une nouvelle fiche avant
son entrée en stock. L’application conserve la source, la référence de la notice et la
date de récupération des champs repris. Une notice arrivée après la validation ne remplace
pas un titre ou un champ saisi par le bénévole. [Recherche par EAN à la BnF](https://api.bnf.fr/fr/node/2688) ·
[Conditions de la BnF](https://www.bnf.fr/fr/conditions-de-reutilisations-des-donnees-de-la-bnf) ·
[Guide SRU du Sudoc](https://abes.fr/wp-content/uploads/2023/05/guide-utilisation-service-sru-catalogue-sudoc.pdf) ·
[Réutilisation des données Sudoc](https://abes.fr/reseau-sudoc/reutiliser-les-donnees-sudoc/formats-de-donnees-disponibles/)

La saisie manuelle est utilisable pendant la recherche. Les appels externes ont un délai
limite et les lectures répétées d’un même code partagent la recherche en cours. Un délai
dépassé, un quota atteint ou une panne permet de passer à la source suivante. L’absence de
notice et l’indisponibilité d’un fournisseur sont des états distincts. Seule une réponse
effective sans notice peut être mémorisée comme une absence temporaire.

**Justification de l’ordre.** Sur 40 DVD de référence, chaque catalogue en a confirmé
26 et leur combinaison en a confirmé 32. La BnF a renvoyé moins de notices concurrentes.
Le test comprenait aussi quatre témoins de supports différents. MyBluray a reconnu les
40 DVD avec une même provenance marchande, E.Leclerc. Une troisième source est à étudier
sur les échecs réels du pilote. MyBluray suppose la confirmation de ses droits d’usage
pour la bourse et Barcode Report doit démontrer un gain sur les éditions manquantes.
[MyBluray](https://www.mybluray.fr/api) · [Barcode Report](https://barcodereport.com/barcode-api/documentation#coverage-test)

## 5. Vendre et corriger en caisse

- **Sortie d’un DVD connu.** Le caissier scanne le boîtier ou sélectionne sa fiche. Il
  voit le titre, le support et la quantité demandée. La validation enregistre la sortie
  pour la bourse courante. L’identification en caisse s’appuie sur le catalogue VPD et
  son cache. L’encaissement suit le parcours habituel.
- **Stock insuffisant.** Si la vente physique a lieu, la caisse peut la déclarer. La
  Scanette déduit uniquement le stock disponible et ouvre un écart pour le reste.
  Deux caisses qui valident le dernier exemplaire produisent une seule déduction de
  stock. La seconde vente est visible avec l’écart correspondant.
- **DVD non identifié.** Le caissier vérifie le titre ou le code, puis peut enregistrer
  une sortie à rapprocher s’il a remis le DVD. L’écart porte le code valide s’il est
  lisible, sinon une courte description. Il apparaît dans le récapitulatif de caisse.
  L’administration peut le rattacher à une fiche en conservant la vente d’origine,
  avec une déduction de stock au plus une fois. Avant rapprochement, le stock par
  édition reste inchangé pour cette vente.
- **Annulation.** Avant validation, retirer la ligne efface la saisie de caisse. Après
  validation, une annulation crée un mouvement lié, neutralise la vente et restaure
  seulement la quantité effectivement déduite. Elle clôt l’écart correspondant le cas
  échéant. Un deuxième envoi de l’annulation restitue le résultat initial.
- **Panier mixte.** Le comptoir peut valider une sortie DVD et une sortie livre dans le
  même parcours. Une carte membre reste utilisable pour les lignes livres. L’historique
  des ventes DVD du pilote est visible dans l’administration de la bourse.

## 6. Reprendre après une coupure et suivre les écarts

L’appareil peut charger le stock DVD avant l’événement. En cas de coupure, la Scanette
conserve les créations, entrées, sorties et annulations enregistrées localement. Elle
affiche le nombre de gestes en attente et les conserve après rechargement. Lors de la
reprise, les droits sont vérifiés avant d’appliquer les gestes. Une fiche
DVD créée hors ligne est utilisable sur l’appareil qui l’a créée. Elle est visible sur
un autre poste après synchronisation et actualisation du cache de ce poste.

Au retour du réseau, une fiche est rapprochée avant les mouvements qui en dépendent.
Deux créations du même EAN aboutissent à une seule fiche et les deux entrées distinctes
sont comptées. Si les titres saisis divergent, la fiche déjà enregistrée est conservée
et le désaccord apparaît en administration. Les fiches sans EAN ne sont pas
rapprochées automatiquement. Chaque geste garde la même identité lors d’un rejeu,
y compris après une réponse perdue ou un redémarrage. Un geste rejeté reste visible
avec son motif et l’action de reprise disponible. La clôture d’une session indique
les gestes encore à transmettre et conserve leur rattachement à la session.

L’administration offre une recherche paginée et un historique filtrable par support,
session et bourse. Elle affiche les entrées, les ventes, les annulations, les retraits,
les corrections et les écarts à rapprocher. Une correction de quantité exige un motif.
Une désactivation du pilote suspend les nouveaux gestes DVD et laisse partir les
gestes déjà enregistrés. [Administration de la bourse](05-administration.md) ·
[Exigences de disponibilité et d’accessibilité](07-exigences-non-fonctionnelles.md)

## 7. Recette du pilote

| Situation | Résultat attendu |
|---|---|
| Une session alterne livre, DVD connu et DVD sans code. | Les trois articles peuvent être validés. Chaque mouvement est compté une seule fois dans la bonne catégorie. |
| Deux exemplaires du même EAN et une réédition au code différent sont triés. | Deux unités sur la première édition et une unité sur la seconde. Un coffret complet est compté comme une unité. |
| La BnF échoue, puis le Sudoc trouve le coffret et ses composants. | La fiche proposée correspond au coffret ou les choix restent explicites. Le stock évolue à la validation du bénévole. |
| Les deux fournisseurs sont indisponibles ou une réponse arrive après la validation. | Le titre saisi permet de terminer le tri. Le titre validé est conservé. |
| Un Blu-ray, un CD, un code ISBN et une carte membre passent au lecteur. | Aucun des quatre ne crée de mouvement DVD. Les parcours existants traitent l’ISBN et la carte selon l’écran. |
| Deux caisses tentent de vendre le dernier DVD et l’une rejoue son envoi. | Une seule déduction. Deux ventes déclarées si les deux validations ont été faites, dont une avec écart. Le rejeu ne crée aucune vente supplémentaire. |
| Un DVD inconnu est vendu puis rapproché ou annulé. | La vente est traçable dès la caisse. Le rapprochement applique au plus une déduction et l’annulation neutralise uniquement ses effets réels. |
| Le réseau coupe après le tri et l’appareil redémarre avant la synchronisation. | La fiche et les gestes restent exploitables sur l’appareil. Après reprise, le serveur les enregistre une fois et les compteurs convergent. |
| Le pilote est désactivé avec une file en attente. | Les gestes déjà validés arrivent au serveur et le comptoir reprend son parcours livres habituel. |

Avant ouverture, répéter ces scénarios sur deux postes avec **50 à 100 DVD issus des
dons**. Mesurer le taux de lecture, la couverture supplémentaire de chaque fournisseur,
le temps de saisie manuelle et les écarts de synchronisation. Les critères de départ
proposés sont **zéro erreur de support, zéro mouvement perdu ou dupliqué** et une fiche
DVD déjà en cache visible en moins d’une seconde dans 95 % des consultations sur les
appareils de la bourse. Le stock final doit correspondre au comptage physique après traitement des écarts.

## 8. Décisions à valider

- **Préparation de la prochaine bourse.** Confirmer que le premier tri DVD peut
  alimenter le stock disponible. Si les DVD sont majoritairement triés en amont et
  mis de côté pour un événement, inclure l’annonce et le transfert de stock avant
  l’ouverture du pilote.
- **Étiquettes et codes importés.** Mesurer la part des boîtiers sans code exploitable
  et des UPC-A dans les dons. Ces deux chiffres permettent de décider si l’impression
  et la lecture UPC-A doivent entrer dans le périmètre du premier déploiement.
- **Extension après le pilote.** Décider de la publication des DVD sur le site, de
  l’historique membre et d’une troisième source selon les usages et les lacunes
  mesurées. Confirmer séparément les droits de conservation, de publication et
  d’utilisation des images pour tout fournisseur supplémentaire.
