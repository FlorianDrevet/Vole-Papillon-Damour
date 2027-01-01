# Télécommande du loto — spécification fonctionnelle

## 1. Contexte

Pendant un loto, un ordinateur portable relié en HDMI projette la page « Tableau du loto » du
backoffice. L'animateur doit rester devant cet ordinateur pour saisir les numéros, annuler, déclarer
les lignes et le bingo, et lancer la pause.

Le direct existe déjà vers le site public, mais la page du backoffice ne l'écoute pas : elle
n'affiche que ses propres saisies. La pause, elle, n'existe que dans l'onglet de l'ordinateur.

## 2. Objectifs

1. Piloter tout le déroulement du loto depuis un téléphone connecté au backoffice.
2. Afficher chaque action sur l'ordinateur projeté comme si elle y avait été saisie.
3. Garder l'ordinateur utilisable : ce qu'il saisit apparaît aussi sur le téléphone.
4. Faire tenir la télécommande sur l'écran du téléphone, sans défilement.

## 3. Hors périmètre

- Les règles du jeu, inchangées, et le tableau public des joueurs.
- Les lots, le QR code et les annonces plein écran sur le téléphone.
- Les réglages propres à l'ordinateur : palette (P), grille avant le début (G), plein écran (F).
  Un navigateur n'autorise d'ailleurs pas le plein écran à distance. Le téléphone a son propre bouton.
- Le pilotage hors connexion.

## 4. Parcours

1. L'animateur ouvre la fiche du loto sur l'ordinateur, puis « Ouvrir le tableau du loto », et le
   projette comme aujourd'hui.
2. Sur son téléphone, il se connecte au backoffice, ouvre la même fiche et le même bouton. La page
   s'affiche en télécommande.
3. Il touche une case : le numéro s'affiche en grand sur la toile pendant environ 2 s, puis la case
   s'allume sur les deux appareils.
4. Il touche « Annuler le dernier », « Ligne gagnée », « Bingo gagné » ou « Pause ». La toile suit.
5. Si quelqu'un saisit sur l'ordinateur, le téléphone se met à jour seul.

## 5. Écrans

| # | Écran | Nature |
|---|---|---|
| **E1** | Fiche d'un loto : bouton « Ouvrir le tableau du loto » | *modifié* (aucun lien ne menait à cette page) |
| **E2** | Tableau projeté : même affichage, désormais à l'écoute du direct | *modifié* |
| **E3** | Télécommande, même adresse que E2, affichée sur un téléphone | *nouveau* |

### E3 — Télécommande

Tient dans l'écran de 360 × 560 à 430 × 932 px en portrait, et de 640 × 320 à 932 × 430 en paysage.

1. **Bandeau** : dernier numéro, partie et ligne en cours (« Partie 2 / 8 · 1 ligne · 1ʳᵉ fois »),
   état de la connexion (« En direct », « Connexion… », « Reconnexion… », « Hors ligne »).
2. **Grille** 1 à 90, dans la même disposition que la toile (10 colonnes × 9 lignes), avec les mêmes
   états : non sorti, sorti, dernier, voisin du +1 / −1.
3. **Quatre boutons** : « Annuler le dernier », « Ligne gagnée », « Bingo gagné » (ou « Annuler le
   bingo »), « Pause » (ou « Reprendre »).

Un bouton « Plein écran » (ajouté le 2027-01-01) est à droite du bandeau. Il agit sur le téléphone
seul, et n'apparaît que si le navigateur le permet : Safari sur iPhone ne le permet pas.

En paysage, la grille est à gauche, le bandeau et les boutons sont à droite.

Avant le premier numéro, le bandeau indique « Le loto n'a pas commencé ». À la fin, il indique
« Loto terminé » ; la grille, « Ligne gagnée » et « Bingo gagné » sont désactivés, « Annuler le
dernier » reste disponible. Pendant la pause, il indique « Pause affichée à l'écran ».

## 6. Règles

| N° | Règle |
|---|---|
| **RT-01** | La page et toutes les actions exigent d'être connecté au backoffice avec le droit d'administration. Sans connexion, la page renvoie vers l'écran de connexion. |
| **RT-02** | Toute action enregistrée sur un appareil apparaît sur les autres en 2 s au plus, en conditions normales. |
| **RT-03** | La pause est partagée : la lancer ou la reprendre sur un appareil agit sur tous. Elle survit à un rechargement de la page. |
| **RT-04** | Un numéro tiré, quel que soit l'appareil, déclenche l'annonce plein écran sur la toile, une seule fois. Une annulation, l'ouverture de la page ou une ligne gagnée n'en déclenchent pas. |
| **RT-05** | Une ligne gagnée qui termine une partie « pause après » ouvre la pause sur tous les appareils (comportement actuel, rendu commun). |
| **RT-06** | Tirer un numéro pendant une pause met fin à la pause (comportement actuel). |
| **RT-07** | Un numéro déjà sorti est refusé avec « Le numéro <n> est déjà sorti. », sans changer le tableau. |
| **RT-08** | Si deux appareils agissent au même instant, une seule action passe ; l'autre appareil affiche un message et peut réessayer. |
| **RT-09** | Après une coupure ou une mise en veille, chaque appareil se reconnecte seul et affiche l'état complet à jour. Une connexion muette est détectée et relancée. |
| **RT-10** | La télécommande ne défile pas et ne zoome pas au double toucher. |
| **RT-11** | La télécommande ne s'affiche que sur un écran de téléphone. Ordinateur et tablette gardent la projection. |
| **RT-12** | La pause ne change rien au tableau public des joueurs. |

## 7. Critères d'acceptation

1. Ordinateur et téléphone ouverts sur le même loto : numéro, annulation, ligne, bingo et pause
   lancés du téléphone apparaissent sur l'ordinateur, et inversement, sans recharger.
2. L'annonce plein écran s'affiche sur l'ordinateur pour un numéro tiré au téléphone.
3. Aucun défilement aux dimensions du §5, les 90 cases et les 4 boutons entièrement visibles.
4. Sans connexion, ni la page ni les actions ne sont accessibles.
5. Une coupure réseau du téléphone, suivie de tirages sur l'ordinateur, se rattrape seule.
