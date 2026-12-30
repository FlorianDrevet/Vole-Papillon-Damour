# Lien vers le site des livres — spécification fonctionnelle

## 1. But

Le site de l'association (`src/Website`, volepapillondamour.fr) ne mène pas au site de la bourse
aux livres (`src/Catalog`, livres.volepapillondamour.fr). On ajoute :

- un **bouton permanent** dans la navigation (E1) ;
- **pour le lancement seulement**, une visite guidée en quatre étapes (E2), un encart sur
  l'accueil (E3) et un badge « Nouveau ».

Hors périmètre : toute évolution du site des livres, sauf la correction RG-12 ; le backoffice ;
l'API ; la base de données ; toute nouvelle mesure d'audience.

## 2. Règles

| Règle | Contenu |
|---|---|
| **RG-01** Bouton permanent | « Bourse aux livres » est présent sur toutes les pages qui ont l'en-tête, donc pas sur `/tableau`. Il ouvre `https://livres.volepapillondamour.fr/` dans un nouvel onglet, avec `rel="noopener noreferrer"`. C'est un vrai lien, rendu côté serveur. |
| **RG-02** Nouvel onglet annoncé | Tout lien vers le site des livres porte l'icône ↗ (décorative) et un texte pour lecteur d'écran « (nouvel onglet) ». |
| **RG-03** Largeurs | ≥ 1360 px : libellé « Bourse aux livres ». De 1200 à 1359 px : « Livres », et « · depuis 2010 » disparaît du logo ; le nom accessible reste « Bourse aux livres ». Sous 1200 px : en-tête mobile (le seuil est aujourd'hui à 1024 px), avec le lien dans la barre du fil d'Ariane. |
| **RG-04** Période de lancement | Du déploiement au **25 janvier 2027 inclus, heure de Paris** (dernier jour de la bourse). Ensuite, le badge, l'ouverture automatique, l'indice et l'encart disparaissent sans nouveau déploiement. Seul le bouton reste. |
| **RG-05** Ouverture automatique | La visite s'ouvre seule si toutes ces conditions sont vraies : période de lancement ; page d'accueil ; choix des cookies fait et panneau des cookies fermé ; menu mobile fermé ; visite jamais ouverte sur ce navigateur. Délai : 1 seconde après que tout est réuni. Quitter l'accueil pendant ce délai l'annule. |
| **RG-06** Une seule fois | La visite est notée comme vue **dès son ouverture**, automatique ou non, dans `localStorage`, clé `vpd.visite-livres.vue`, valeur `1`. Aucune donnée personnelle, aucun envoi. Si le stockage est indisponible, la visite ne s'ouvre jamais seule. |
| **RG-07** Navigation dans la visite | Flèches précédent et suivant, inactives aux extrémités ; onglets sur ordinateur ; touches ← et → ; étape annoncée aux lecteurs d'écran. La visite n'avance jamais seule. Elle commence toujours à l'étape 1, animation en lecture. |
| **RG-08** Fermeture | « Plus tard », la croix et Échap ferment la visite. Un clic sur un bouton d'action ouvre le site des livres dans un nouvel onglet **et** ferme la visite. Cliquer sur le fond ne ferme pas. Le focus revient sur le déclencheur, ou sur le bouton permanent visible après une ouverture automatique. |
| **RG-09** Indice | Après une ouverture **automatique** refermée sans bouton d'action, l'indice « Le site des livres reste ici. » s'affiche près du bouton permanent. Il disparaît avec « D'accord », Échap ou un changement de page, et ne revient pas. Il ne prend pas le focus et ne bloque pas la page. |
| **RG-10** Animations | « Mettre en pause » remplace l'animation par son image fixe, « Lire l'animation » la relance. Avec `prefers-reduced-motion`, l'image fixe est affichée d'emblée et le bouton permet de lire quand même. Le choix vaut pour toutes les étapes jusqu'à la fermeture. |
| **RG-11** Poids | Aucune **animation** n'est téléchargée avant l'ouverture de la visite. Seule exception avant ouverture : l'encart E3 montre l'image fixe de l'étape 1 (version ordinateur, 49 ko), en chargement différé (`loading="lazy"`). Ensuite, seule l'étape affichée est chargée, dans la seule version utile (ordinateur ou mobile), image fixe d'abord. |
| **RG-12** Liens profonds | Les quatre destinations répondent 200 en accès direct. Aujourd'hui `/trouver-mon-prochain-livre` répond **404** ; à corriger dans `src/Catalog`, et à déployer **avant** le site de l'association. |
| **RG-13** Pas d'incitation trompeuse | « Sans compte » et « Avec un compte gratuit » restent visibles à chaque étape. L'étape 3 garde « Rien n'est réservé. » |

## 3. Écrans

### E1 — Bouton permanent

- Ordinateur : pilule à contour bleu, icône livre, ↗, juste avant « Nous aider ». Badge « Nouveau »
  pendant le lancement.
- Mobile et tablette : lien dans la barre du fil d'Ariane, hauteur utile de 44 px au moins.
- Menu mobile : carte en tête, « Bourse aux livres » / « Chercher un livre dans le catalogue ». Les
  rubriques et sous-rubriques ne changent pas.
- Indice : « Le site des livres reste ici. » / « Vous pouvez l'ouvrir quand vous voulez, depuis
  toutes les pages. » / « D'accord ».

### E2 — Visite guidée « Nouveau : le site de la bourse aux livres »

| Étape | Titre | Texte | Compte | Bouton | Destination |
|---|---|---|---|---|---|
| 1 Rechercher | Cherchez votre livre avant de venir. | Plus de 20 000 titres, par titre, auteur ou code-barres. Vous voyez tout de suite si un exemplaire est disponible. | Sans compte | Chercher un livre | `/` |
| 2 Trouver une idée | Dites ce que vous avez aimé, trouvez la suite. | Ajoutez un coup de cœur. Le site vous montre les livres de la bourse qui lui ressemblent, avec un indice de confiance en cœurs. | Sans compte | Trouver mon prochain livre | `/trouver-mon-prochain-livre` |
| 3 Préparer ma visite | Préparez votre visite. | Notez dans Ma sélection les livres à retrouver sur place, puis consultez les dates, les horaires et l'adresse. Rien n'est réservé. | Sans compte | Voir les prochaines dates | `/prochaines-dates` |
| 4 Suivre un livre | Il n'est pas encore là ? Suivez-le. | Vous recevez un e-mail dès qu'un exemplaire arrive à la bourse. Suivez un titre ou une édition précise. | Avec un compte gratuit | Créer mon compte | `/compte` |

Ordinateur : fenêtre de 1120 px au plus. Sous 768 px : plein écran, « Étape n sur 4 » et barres à la
place des onglets ; le bouton d'action reste atteignable sur un petit téléphone (320 × 568).

### E3 — Encart d'accueil (lancement)

Après la section des événements. Titre : « Le catalogue de la bourse aux livres est en ligne. »
Boutons : « Ouvrir le site des livres » et « Faire la visite guidée » (ouvre E2, autant de fois
que voulu).

- Jusqu'au 19 janvier 2027 : « Cherchez un titre, trouvez une idée de lecture et préparez votre
  visite avant la prochaine bourse, du 20 au 25 janvier 2027 à Andrézieux-Bouthéon. »
- Du 20 au 25 janvier 2027, « avant la prochaine bourse » serait faux : « Cherchez un titre, trouvez
  une idée de lecture et préparez votre visite à la bourse, du 20 au 25 janvier 2027 à
  Andrézieux-Bouthéon. »

## 4. États et cas limites

- Sans JavaScript : le bouton, le menu et l'encart affichent leurs liens ; pas de visite.
- Image non chargée : fond uni et texte alternatif, les textes et boutons restent utilisables.
- Redimensionnement pendant la visite : l'étape et la pause sont conservées.
- Bouton Précédent du navigateur, ou changement de page pendant la visite : elle se ferme, sans indice.

## 5. Décisions prises à la rédaction

Elles n'étaient pas sur la maquette. Florian peut les changer :

1. fin du lancement le 25 janvier 2027 inclus (RG-04) ;
2. variante du texte de l'encart pendant la bourse (E3) ;
3. indice réservé à l'ouverture automatique (RG-09) ;
4. fermeture de la visite après un clic sur un bouton d'action (RG-08).

## 6. Critères d'acceptation

1. Première visite de l'accueil, cookies refusés ou acceptés : la visite s'ouvre une fois. Après
   rechargement : elle ne s'ouvre plus.
2. Première visite sur une autre page : rien ne s'ouvre ; la visite s'ouvre à l'arrivée sur l'accueil.
3. Clavier seul : parcours complet, focus gardé dans la visite puis rendu.
4. Horloge au 26 janvier 2027, heure de Paris : il ne reste que le bouton, sans badge.
5. À 320, 390, 768, 1199, 1200, 1240, 1359, 1360 et 1440 px : aucun défilement horizontal, aucun libellé coupé.
6. Avant l'ouverture : aucune requête vers les images de la visite, hormis l'image fixe de l'encart E3 quand on en approche.
7. Les quatre destinations répondent 200 en accès direct sur la version livrée du Catalog.
