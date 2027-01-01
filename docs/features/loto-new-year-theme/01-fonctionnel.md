# Loto · thème « Nouvel An » — ce qui change

> Loto du **3 janvier 2027**. Maquette validée par Florian le 1er janvier 2027.
> Référence : [`maquettes/`](maquettes/) (`sources/*.dc.html` font foi) et le
> [canvas jouable](https://claude.ai/artifact/FK1m1qwxTzaSddqjDZzQfx).
> Base : [`halloween-loto-board`](../halloween-loto-board/01-fonctionnel.md). **RG-25 à RG-40
> s'appliquent telles quelles**, sauf les écarts ci-dessous.

## Règles propres au Nouvel An

| Règle | Énoncé |
|---|---|
| **NA-01** | Un loto peut porter le thème **Nouvel An** (valeur `NewYear`), choisi dans le backoffice à côté de Classique et Halloween. Il habille le bandeau du site (toutes largeurs) et le tableau sur téléphone (moins de 768 px). Le tableau plus large et la projection ne changent pas. |
| **NA-02** | L'année affichée (« 2027 ») est l'**année de la date de début de l'événement, à l'heure de Paris**. Rien n'est écrit en dur. Sans date exploitable, l'année et les mentions qui la contiennent sont omises. |
| **NA-03** | Aucune horloge, et aucun élément d'Halloween (citrouille, fantôme, chauve-souris, araignée, toile, lune, brume violette, bonbon, pierre tombale, sorcière, flamme), y compris dans les états rares et le bouton « remonter ». |
| **NA-04** | Les étoiles filantes vont **en ligne droite à vitesse constante**, orientées dans le sens de leur trajet, sur toute taille de téléphone, et sortent de l'écran avant de disparaître. |
| **NA-05** | À la partie suivante, **chaque numéro sorti part en feu d'artifice**, colonne par colonne (0,13 s d'écart), pendant que le papillon passe. La grille se vide en **2,3 s au plus** (au lieu de 2 s, RG-29). Après une ligne qui termine la partie, la limite de 6,5 s (RG-32) ne change pas. |
| **NA-06** | La page Événements, le calendrier, l'accueil et la fiche événement, non couverts par la maquette, affichent le loto avec l'**habillage Loto ordinaire**. Aucune scène n'est inventée. |

## Correspondance des décors

| Halloween | Nouvel An |
|---|---|
| Citrouille | Boule de fête à chapeau (souffle dans un sans-gêne quand on gagne) |
| Chauves-souris | Étoiles filantes |
| Fantôme | Papillon à chapeau |
| Chaudron / sorcière (pause) | Seau à bulles / fusée |
| Lune | Année lumineuse |
| Flamme du dernier numéro et de « En direct » | Étincelle |
| Pierres tombales des cinq d'avant | Boules rondes, chacune avec son petit chapeau de couleur |
| Toile et araignée | Guirlande d'ampoules et boule à facettes |
| Bonbons | Confettis (26 par ligne, 40 au bingo) et feux d'artifice |
| Brume | Neige |
| Cimetière | Village aux fenêtres allumées |

## Textes

- Avant : « Le premier loto de 2027 va commencer ».
- Ligne ou bingo : bannière avec « Bonne année 2027 » et, pour une ligne, le nom du lot.
- Partie suivante : « 2027 », « Partie x sur y », nom de la partie.
- Fin : « Merci et bonne année 2027 ! ».
- Les noms d'événement, de parties et de lots viennent des données ; ceux de la maquette sont
  des exemples.

## Écarts assumés avec la maquette

1. Un lot gagné reste lisible **sans être barré**, avec « gagné » : c'est le comportement actuel
   du tableau Halloween, protégé par un test.
2. Le bouton « Calmer » reste présent sur l'écran « Terminé » (RG-34).
3. Les silhouettes de chargement des cinq numéros sont rondes, pas en forme de pierre tombale,
   et le voile d'annonce est bleu nuit, pas violet (NA-03).
4. Les étoiles finissent leur trajet ; la démo les coupe en vol.

## Hors périmètre

- Habillage Nouvel An des pages Événements, accueil et fiche.
- La légende du calendrier affiche toujours « Loto d'Halloween », même en janvier : c'est
  l'existant, à trancher séparément avec Florian.

## Critères d'acceptation

1. Thème réglé sur Nouvel An : bandeau et tableau changent sans rechargement du tableau ouvert.
2. Chaque zone de la maquette est reconnaissable à 390 px ; le bandeau aussi à 1440 px.
3. Nouveau numéro, annulation, ligne, bingo, partie suivante et pause jouent une seule fois la
   bonne animation ; rien ne se joue à l'ouverture de la page.
4. Mode calme ou réduction des animations : décor figé, aucun effet. Page cachée : tout s'arrête.
5. Halloween et Classique sont inchangés (leurs tests passent sans modification).
