# Promotions par quantité à la caisse — spec courte et plan

Demande de Florian (2027-01-01) : saisir dans le BackOffice des promotions « nombre acheté → prix »
(ex. Bingo 3 €, 2 pour 5 €) et que la tablette les applique seule. Plan Opus, code Sonnet, fusion et
déploiement directs, à sa demande : pas de maquettes ni de handoff Codex pour cette feature.

## Constat
- L'API et la base gèrent déjà les promotions (`Promotions`, `GET /product`) ; en production « Bingo » porte déjà « 2 pour 5 € ».
- Le BackOffice n'a aucun champ pour les saisir et masque les promotions existantes.
- La tablette les reçoit et les met en cache (`PromotionsJson`), mais calcule `Price * Quantity`.
- Pas de migration nécessaire.

## Règles métier
- **P1** Une promotion = quantité entière ≥ 2 et prix total du lot > 0 (2 décimales au plus).
- **P2** Une seule promotion par quantité et par produit ; 10 au plus par produit.
- **P3** Le prix du lot doit être strictement inférieur à quantité × prix unitaire (BackOffice et API).
- **P4** Une promotion s'applique autant de fois que possible, le reste au prix unitaire : avec 3 € et 2 pour 5 €, 1 → 3, 2 → 5, 3 → 8, 4 → 10, 5 → 13.
- **P5** Avec plusieurs promotions, la tablette retient la combinaison la moins chère. Un lot devenu plus cher que l'unité (prix baissé ensuite) n'est donc jamais appliqué.
- **P6** Même calcul hors ligne. Un total par ligne ; pas de mélange entre produits différents.

## Tâche 1 — API (`src/Backend`)
- `PUT /product/{id:guid}/promotions`, corps `{ "promotions": [{ "quantity": 2, "discountedPrice": 5 }] }`, `RequireAuthorization("IsAdmin")`, réponse `ProductResponse`. Remplace toute la liste ; liste vide = tout supprimer ; `promotions` absent ou null = 400.
- `Contracts/Product/Requests/ReplacePromotionsRequest.cs`, `Application/Products/Commands/ReplacePromotions/` (command, handler, validator FluentValidation pour P1 et P2).
- `Product.ReplacePromotions(IReadOnlyCollection<Promotion>)` : garde les lignes identiques, retire et ajoute le reste. Handler : produit introuvable → 404 ; P3 → `Errors.Promotion.InvalidDiscountedPrice()` (Validation).
- Comparer les prix en `decimal`.
- Ne pas toucher à POST/DELETE `/product/promotion`.
- Tests : Domain (remplacement), Application (handler + validator), Api (route protégée), Infrastructure SQLite (ajout, modification et suppression réellement persistés par `ProductRepository`, relus dans un nouveau contexte).

## Tâche 2 — BackOffice (`src/BackOffice`)
- Modale produit : bloc « Promotions » après le prix. Lignes `FormArray` « Quantité » + « Prix du lot (€) » + bouton supprimer (aria-label), bouton « Ajouter une promotion », aide : « Exemple : 2 pour 5 €. La caisse applique la promotion toute seule dès que la quantité est atteinte. » Erreurs P1, P2, P3 en clair sous la ligne, réévaluées aussi quand le prix unitaire change. Accepter virgule ou point. Utilisable à 390 px.
- Enregistrement : d'abord le produit, puis `ProductFacadeService.putPromotions$(id, promotions)` si la liste a changé (ou non vide en création). Fermer avec la réponse du dernier appel. Si seul le second échoue : message « Le produit est enregistré, mais pas ses promotions », la modale reste ouverte, et un nouvel essai ne doit PAS créer un second produit ; fermer ensuite doit tout de même rendre le produit enregistré à la liste.
- `prices.component.html` : `[showPromotions]="true"` pour voir les promotions sur les cartes ; vérifier que la carte de 190 px ne coupe pas le texte (ajuster la hauteur si besoin dans SharedUi sans dégrader Website).
- Tests Karma : préremplissage, validations, appel, échec partiel.

## Tâche 3 — Tablette (`src/MauiCashApp`)
- `Services/PromotionPricing.cs`, statique et pur : `ComputeTotal(double unitPrice, IEnumerable<Promotion> promotions, int quantity)`, programmation dynamique en `decimal`, promotions invalides ignorées (quantité < 2, prix ≤ 0).
- `ShoppedProductViewModel.Total` l'utilise, promotions désérialisées une seule fois. `Total`, `HasPromotionApplied`, `PromotionLabel` notifiés à CHAQUE changement de `Quantity` (aujourd'hui `existing.Quantity++` dans `AddToCart` ne notifie pas `Total`) : `NotifyPropertyChangedFor`.
- Carte produit : ligne « 2 pour 5,00 € » par promotion (au plus 2 lignes, taille lisible, hauteur de carte ajustée). Panier : total de ligne visible et libellé « Promo appliquée » quand le total est inférieur au plein tarif.
- Version : `ApplicationDisplayVersion` 1.5, `ApplicationVersion` 6.
- Tests : `PromotionPricingTests` (P4, P5, 0, prix décimaux, promo invalide) et `MainViewModelTests` (Bingo 1 à 5, `CartTotal`, notification, diminution). Ajouter les `Compile Include` du csproj de tests.

## Tâche 4 — Publication 1.5
- L'APK est construit et signé sur l'ordinateur de Florian (le certificat debug n'existe que là), empreinte SHA-256 du certificat `14:BD:75:EC:…:0C:50` identique à la 1.4.
- `src/BackOffice/public/apks/caisse-app-v1.5.apk`, `latest.json` (1.5, code 6, SHA-256 du fichier), liens de `login.component.html` (page publique) et `caisse.component.html`, et leurs specs.
- Déployer l'API, puis le BackOffice. Vérifier sans connexion : `/login` propose la 1.5, l'APK servi a le SHA-256 du manifeste.
