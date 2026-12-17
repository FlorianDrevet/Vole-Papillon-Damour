# PWA de scan et de tri

Le scanner Angular couvre maintenant `S0-2` et la tranche locale `P1-5`. Il accepte un
ISBN saisi au clavier, envoyé par une scanette USB, ou lu par la caméra du navigateur,
et sépare la recherche du livre de son enrichissement bibliographique.

En tri et en caisse, Scan essaie la recherche authentifiée par code lorsque l’API est
joignable. Si la réponse tarde ou si le réseau coupe, la recherche utilise la copie
locale. L’application continue à tenir compte des ventes et gestes locaux en attente.
La notice bibliographique est récupérée à part par `GET /books/{isbn13}/metadata`.

Les quatre magasins IndexedDB (`catalog`, `outbox`, `sales`, `session`) conservent la copie
de travail, les décisions, les ventes locales et la session active. Une décision `Kept` ou
`Rejected` est transmise séquentiellement avec son `ClientGestureId` dès que le réseau et
un bénévole portant le rôle Entra `Tri` sont disponibles. Une validation de caisse crée
également une vente durable avec son propre `ClientGestureId`, décrémente immédiatement la
projection locale et la rejoue vers `POST /scan/sales` dès que le réseau et le rôle `Caisse`
sont disponibles. Une session terminée demande aussi sa clôture serveur ; cette demande
reste dans IndexedDB jusqu'à confirmation, afin que les livres soient publiés même après
une coupure réseau. Les gestes et ventes non transmis survivent à la fermeture et sont
restaurés au prochain lancement ; aucune donnée d'outbox n'est supprimée par une purge du
catalogue.

L'accès à l'application est protégé par Entra : l'écran de connexion est affiché tant
qu'aucun compte n'est ouvert, et un compte portant le rôle `Tri` ou `Caisse` peut atteindre
le scan. Les actions d'accueil restent filtrées selon les rôles : `Tri` ouvre le tri et
peut ajouter des livres sans ISBN, `Caisse` ouvre la vente, et le rôle de gestion des livres
rares ouvre leurs fiches et leur création, avec aussi l'accès à la création sans ISBN.
L'écran de consultation du catalogue a été retiré. Une perte de session ou un échec
de renouvellement du jeton renvoie également vers cet écran. Les environnements déclarent
l'autorité CIAM avec le chemin du tenant ; le service de connexion fournit aussi
explicitement la page de retour de l'application et affiche l'échec de démarrage au lieu de
l'ignorer. Le service worker Angular met en cache la coquille et les notices
bibliographiques, sans mélanger le cache navigateur avec IndexedDB.
L’écran d’accueil affiche la version du commit embarqué dans le build et vérifie les mises
à jour disponibles. Une mise à jour prête est appliquée au choix du bénévole via **Mettre à
jour**, qui recharge la PWA avec la nouvelle version.

La caméra utilise `@zxing/browser` avec le décodeur ZXing en mode de recherche renforcé
(`TRY_HARDER`) pour les codes 1D. Sur l'écran de tri, elle démarre automatiquement à
l'arrivée dans la vue de scan ; le bouton d'activation n'est donc plus nécessaire. Elle
accepte les EAN-13/EAN-8 des livres, ainsi que les QR codes dont le contenu est un ISBN,
et fonctionne dans les navigateurs mobiles modernes, notamment Safari iOS, lorsqu'elle est
ouverte sur une URL HTTPS. Une photo peut aussi être sélectionnée depuis le téléphone si la
caméra continue n'est pas disponible.

L'écran `Caisse` ouvre lui aussi la caméra dès son arrivée et conserve le même flux autorisé
entre deux lectures pour enchaîner les livres sans
redemander l’autorisation. Après une détection, le flux reste ouvert mais la détection est
mise en pause pendant l’affichage du résultat ; elle reprend dès que nécessaire. La caisse
affiche les sorties en cours sous le cadre caméra et chaque ligne peut être retirée
individuellement. En tri, le même ISBN relu en moins de cinq secondes dans la session
affiche « déjà scanné à
l'instant » sans bloquer la décision (`RG-04`). La fin d'une session vide le snapshot
local uniquement après synchronisation et clôture de la session distante ; en cas
d'échec réseau, les gestes restent conservés localement.

Après une lecture caméra, les trois parcours affichent immédiatement « Scan détecté » avec
un indicateur de recherche pendant le chargement de la fiche. La prévisualisation caméra
est également tactile : touchez-la pour redemander une mise au point. Le navigateur
utilise le mode de focus de la piste vidéo lorsqu'il est disponible ; sinon l'autofocus
natif de l'appareil reste en charge de la mise au point, sans interrompre le scan.

La réponse à la demande d'autorisation de caméra est conservée par le navigateur, pas
par l'application. Pendant une session, l'application conserve toutefois le flux déjà
autorisé au lieu de rappeler `getUserMedia()` après chaque livre. Pour éviter une nouvelle
demande à chaque visite, utiliser toujours
la même origine HTTPS (même protocole, hôte et port), hors navigation privée, et vérifier
le réglage Caméra du site dans le navigateur utilisé. Sur iPhone, ce réglage se trouve dans
Safari ; sur les autres appareils, utilisez les réglages du navigateur concerné. Le cache MSAL en
`localStorage` conserve la session Entra, mais ne peut pas mémoriser cette permission.

Pour une photo, le décodeur essaie également des recadrages, une réduction de taille et
un seuillage noir/blanc afin de mieux tolérer les prises de vue difficiles. Une photo d'un
écran avec moirage ou reflets peut toutefois rester illisible ; une photo nette du code
EAN imprimé est le cas de référence.

## Extraire le journal local pour le support

Sur le téléphone concerné, ouvrir
`https://scan.volepapillondamour.fr/?diagnostic=1`. Cette adresse ouvre un écran de
diagnostic même si la connexion Entra a échoué. Appuyer sur **Copier le journal local**,
puis coller le résultat dans le message adressé au responsable ou au support.

Le journal contient les entrées des quatre magasins locaux, notamment le statut réel de
chaque entrée de la file d’envoi. Il ne contient pas l'identifiant du compte ni de jeton.
**Ne pas vider les données du site, désinstaller l'application ou effacer le cache avant
d'avoir extrait et conservé ce journal** : les gestes qui n'ont pas encore quitté le
téléphone ne peuvent pas être récupérés autrement.

## Connexion et copie hors ligne

Le navigateur peut signaler une reconnexion et déclencher une nouvelle tentative. La
disponibilité du catalogue en ligne dépend du temps de réponse de l’API.
La mise à jour du catalogue hors ligne se fait par delta en arrière-plan, séparément de
l’envoi des gestes, des ventes et des demandes de clôture. La synchronisation manuelle
permet de demander un rafraîchissement immédiat.

## Lancer en local

Depuis `src/Scan` :

```bash
npm ci
npm start -- --port 4300
```

Le port `4300` correspond à l'URI SPA locale déclarée par `infra/entra/Configure-EntraApps.ps1`.
En production, l'origine canonique est `https://scan.volepapillondamour.fr` ; le FQDN
technique ACA reste une adresse de secours. Un compte Entra doté du rôle `Tri` ou `Caisse`
est nécessaire pour passer l'écran de connexion et ouvrir l'application.

Le lancement de l'AppHost est recommandé pour démarrer l'API et la sonde ensemble :

```bash
dotnet run --project ../Backend/Vole_Papillon_Damour.AppHost
```

Le mode développement reste disponible sur `http://<IP-DU-PORTABLE>:4202` pour la
saisie clavier et les essais LAN. L'accès caméra d'un iPhone exige toutefois un
contexte sécurisé : pour un essai réel sur téléphone, utiliser l'URL publique HTTPS
produite par le workflow `Scan - deploy`, sans tunnel réseau.

## Déployer sur Azure

Le workflow manuel `.github/workflows/scan-deploy.yml` construit l'image avec l'URL
publique de l'API et l'origine `https://scan.volepapillondamour.fr`, la pousse dans
`vpdacrdev`, puis met à jour `vpd-scan-ca-dev`. Son résumé GitHub fournit l'origine
canonique et le FQDN ACA de secours. L'infrastructure est créée par `Infra - deploy` et
le worker par `Worker - deploy`.

Ordre du premier déploiement : `Infra - deploy` en `what-if`, `Infra - deploy` en
`deploy`, `API - deploy` avec migration, puis `Scan - deploy` et `Worker - deploy`.

## Vérifications

```bash
npm test -- --watch=false --browsers=ChromeHeadless
npm run build
```

Le build de production génère `ngsw-worker.js`, `ngsw.json` et le manifeste PWA. Le
service worker est désactivé en développement afin de ne pas conserver un bundle obsolète
pendant les essais. L'image de production expose aussi `/version.json` sans cache : le
contrôle de version peut comparer le build chargé au build servi et proposer un rechargement
dans les navigateurs qui ne prennent pas en charge le service worker.
