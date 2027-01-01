# Télécommande du loto — spécification technique et plan

> Exécutant : Claude Sonnet. Spec : [`01-fonctionnel.md`](01-fonctionnel.md).

## 1. Ce qui existe

- `GET /asso-events/{id}/tableau/sse` diffuse l'état complet à chaque changement, avec
  `LiveRevision` comme identifiant, un `ping` après 15 s de silence, et une synchronisation par la
  base toutes les secondes entre instances de l'API (`LiveTableauSyncService`).
- Les écritures (`numeros`, `win-partie`, `bingo-win`) exigent `IsAdmin` et publient dans le flux.
  `LiveRevision` est un jeton de concurrence : un conflit répond 409.
- `TableauComponent` du BackOffice lit l'événement une fois puis n'affiche que ses propres réponses.
  La pause (`overlay`) y est locale.
- `SseClientService` du BackOffice est un reliquat inutilisé. Celui du Website est complet.

## 2. Décisions

| # | Décision | Raison |
|---|---|---|
| D1 | Réutiliser le flux SSE et les routes HTTP existantes. Pas de SignalR ni de ressource Azure. | Le transport dans les deux sens existe déjà : écriture HTTP, lecture SSE. |
| D2 | Persister la pause : `AssoEvents.LivePaused`, portée par `EventResponse`. | Seule façon de la partager entre instances de l'API et de la retrouver après rechargement. |
| D3 | Le serveur décide de la pause après une partie et de sa fin au tirage. | Une règle appliquée par chaque client divergerait. |
| D4 | Même route `evenement/:id/loto-tableau` ; l'affichage dépend de la taille d'écran. | « Sur la même vue que l'ordinateur ». |
| D5 | Télécommande si `(max-width: 600px), (max-height: 500px) and (pointer: coarse)`. | N'atteint ni un portable tactile ni une tablette : l'ordinateur projeté ne peut pas basculer. |
| D6 | L'annonce se déduit de la comparaison de deux états, pas de l'action locale. | Même chemin pour un tirage local ou distant, donc une seule annonce. |

## 3. Backend

1. **Domain** `AssoEvents` : `public bool LivePaused { get; private set; }` et
   `public bool SetLivePaused(bool paused)` qui renvoie `true` si la valeur change. La méthode
   n'appelle pas `MarkLiveChange()` : l'appelant le fait une seule fois par commande (à documenter).
2. **Infrastructure** : `LivePaused` avec `HasDefaultValue(false)` dans `AssoEventConfiguration`, et
   migration EF `AddAssoEventLivePaused` générée par `dotnet ef` (colonne `bit` non nulle, défaut 0).
   Aucune autre opération ne doit y figurer.
3. **Application** :
   - `Events/Commands/Events/SetLivePause/SetLivePauseCommand(AssoEventsId, bool IsPaused)` et son
     handler : événement absent → `AssoEventNotFound` ; valeur inchangée → état courant, sans
     écriture ; sinon `SetLivePaused`, `MarkLiveChange`, `UpdateAsync`.
   - `AddWinPartieCommandHandler` : quand `partie.AddWin()` termine la partie et que
     `partie.PauseAfter`, `SetLivePaused(true)`.
   - `AddNumeroToEventCommandHandler` : tirage accepté → `SetLivePaused(false)`.
   - `RemoveLastNumero` et `AddBingoWin` ne touchent pas à la pause.
   - `AssoEventResult` et `EventResponse` : `bool LivePaused`.
4. **API** : `PUT /asso-events/{id}/pause`, corps `{ "isPaused": true }` (`SetLivePauseRequest`,
   `bool? IsPaused`, 400 si absent), `RequireAuthorization(IsAdmin)`, publication dans le hub comme
   les routes voisines.

## 4. BackOffice

1. **`SseClientService`** (`shared/clients/`) : remplacer le reliquat par l'équivalent du service du
   Website, fourni par le composant. En plus :
   - `accept(snapshot)` public, pour appliquer la réponse d'une commande. Ignore un état de révision
     inférieure **ou égale** à l'état courant du même événement ;
   - surveillance : tout message ou `ping` réarme un délai de 35 s ; à l'échéance, fermer et
     rouvrir le flux. Au retour au premier plan, rouvrir si rien n'a été reçu depuis 20 s.
2. **`VpdEventModel`** : `liveRevision?: number`, `livePaused?: boolean`.
   **`LotoFacadeService`** : `putPause$(id, isPaused)`.
3. **`loto-regie.ts`** : fonction pure `newlyDrawnNumero(before, after): number | null`. Renvoie le
   dernier numéro de la partie courante d'`after` si cette partie a plus de `lastNumeros` que dans
   `before` ; `null` si `before` est nul ou d'un autre événement. Supprimer `shouldPauseAfterWin`,
   devenue une règle serveur.
4. **`TableauComponent`** : l'état vient de `SseClientService.eventAsso`. Un `effect` compare l'état
   précédent et le nouveau : numéro tiré → annonce ; passage en pause → annonce interrompue.
   `screen` : chargement, puis annonce, puis `pause` si `livePaused`, puis la phase. L'action
   `pause` devient un appel HTTP, soumise à `busy` et aux toasts d'erreur comme les autres. P, G et F
   restent locales. Changer d'événement ne doit jamais annoncer.
5. **`LotoTelecommandeComponent`** (`tableau/telecommande/`, `app-loto-telecommande`), de
   présentation seule : entrées `view`, `paused`, `busy`, `toast`, `connection` ; sortie
   `action: RegieAction`. `TableauComponent` l'affiche à la place de la scène quand la requête média
   de D5 est vraie, en suivant ses changements.
   Styles dans `src/scss/_loto-telecommande.scss` (le budget d'un composant est de 4 Ko), couleurs
   de la palette sombre de la projection. Conteneur `position: fixed; inset: 0; height: 100dvh`,
   `overflow: hidden`, `overscroll-behavior: none`, `touch-action: manipulation`, marges
   `env(safe-area-inset-*)`. La grille prend la place restante (`minmax(0, 1fr)`).
   Boutons d'au moins 44 px de haut. Le toast ne recouvre pas les boutons.
6. **Fiche du loto** (`bingo-event`) : lien « Ouvrir le tableau du loto » vers
   `/evenement/:id/loto-tableau`, près du titre « Lots du loto ».

## 5. Tests (écrits d'abord)

| Zone | Cas |
|---|---|
| Domain | `SetLivePaused` : changement, valeur identique |
| Application | pause : introuvable, inchangée, lancée, reprise ; ligne finale avec et sans `PauseAfter` ; tirage qui termine la pause ; une seule révision par commande |
| Infrastructure | `LivePaused` relue après enregistrement |
| API | `PUT pause` publie dans le hub et renvoie `livePaused` ; 400 sans valeur ; couverte par le test d'autorisation |
| BackOffice | `newlyDrawnNumero` ; service SSE (révision, reconnexion, surveillance) ; tirage distant → une annonce, pas de seconde avec la réponse locale ; état initial et annulation → aucune annonce ; pause distante ; télécommande : 90 cases, actions émises, états désactivés ; lien de la fiche |

## 6. Performance et coût

Au plus quelques connexions SSE de plus par loto. Aucune liste ni requête nouvelle, aucun index
nécessaire : lecture et écriture se font par clé. Aucune ressource payante.

## 7. Mise en production

`API` avec `run_migrations: true`, **puis** `BackOffice`. La colonne a une valeur par défaut :
l'API actuelle continue de fonctionner une fois la migration appliquée. Déployer le BackOffice avant
l'API rendrait le bouton Pause inopérant.
