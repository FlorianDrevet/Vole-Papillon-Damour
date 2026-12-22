---
title: DAT-04 - Sécurité
description: Authentification, autorisation, secrets et frontières de sécurité (à rédiger)
id: DAT-04
type: dat-chapter
status: a-revoir
owner: equipe-engineering
mode: redige
lastVerified: 2026-12-16
sources:
  - path: src/Backend/Vole_Papillon_Damour.Api/Program.cs
    sha256: 73c2a857597163f23db1727b35eb32837766b9faf4f53f1138b4ca1496ead163
    status: current
  - path: src/Backend/Vole_Papillon_Damour.AppHost/Program.cs
    sha256: db4c87488464cb5d1197a3c8f9acf7d50fdf7881d8ae8949873103dee47a4d0c
    status: current
  - path: infra/entra/README.md
    sha256: ec78d378bd1e4432e5f0db152b4b897fc97c8d310f81ab953be7added7746871
    status: current
---

# DAT-04 - Sécurité

> [!NOTE]
> Chapitre rédigé à partir du dépôt, en attente de relecture de l'architecte (statut `a-revoir`).
> Aucun secret, jeton ni chaîne de connexion n'est reporté ici. Les valeurs ont été lues dans le code, non recopiées.

## Authentification

- En déploiement Azure, le fournisseur est `Entra` : `infra/main.bicep:1471-1473` (`Authentication__Provider` = `Entra`) et `src/Backend/Vole_Papillon_Damour.Api/appsettings.json:12`.
- En développement, le fournisseur est `Keycloak` (`src/Backend/Vole_Papillon_Damour.Api/appsettings.Development.json:9`). Keycloak est démarré par l'AppHost Aspire sur le port 8080 (`src/Backend/Vole_Papillon_Damour.AppHost/Program.cs:49`), qui force ce fournisseur (`Program.cs:67`).
- Le code valide le fournisseur : seules les valeurs `Entra` et `Keycloak` sont acceptées (`src/Backend/Vole_Papillon_Damour.Infrastructure/DependencyInjection.cs:387-391`). Keycloak exige une autorité et une audience en HTTPS, ou en HTTP sur une adresse de bouclage (`DependencyInjection.cs:394-418`).
- Schéma `Bearer` composite : il route chaque jeton vers `Entra` si l'émetteur est `*.ciamlogin.com`, vers `Keycloak` si l'autorité correspond, et vers `LegacyJwt` sinon (`DependencyInjection.cs:488-517`).
- Schéma `Entra` : `AddMicrosoftIdentityWebApi` (`DependencyInjection.cs:454`).
- Schéma `LegacyJwt` : toujours enregistré (`DependencyInjection.cs:50`, `:440`), couvert par des tests (`src/Backend/Vole_Papillon_Damour.Infrastructure.tests/AuthenticationRegistrationTests.cs:46`, `:78`, `:160`). Sa date de retrait n'est écrite nulle part dans le dépôt : l'API parle seulement de « the final deployment » (`src/Backend/Vole_Papillon_Damour.Api/Program.cs:68-70`). À confirmer par l'architecte.
- La clé de signature des jetons de l'ancien schéma est dans le Key Vault (secret `jwt-secret`, `infra/modules/KeyVault/appSecrets.module.bicep:104`). Le README d'infrastructure la dit « voué à disparaître » (`infra/README.md:226`).
- Configuration Entra : tout passe par des scripts, pas par le portail (`infra/entra/README.md:1-4`). L'application `vpd-account-deletion-<environnement>` reçoit des permissions Microsoft Graph applicatives (`infra/entra/README.md:10-12`). Son secret est transmis au secret GitHub `ENTRA_GRAPH_CLIENT_SECRET`, hors du dépôt (`infra/entra/README.md:17-19`).

## Autorisation

- Politiques de rôle enregistrées dans l'API (`src/Backend/Vole_Papillon_Damour.Api/Program.cs:67-77`) : `Administration`, `RareBooks`, `Tri`, `TriOrAdmin`, `Caisse`, `ScanVolunteer` et `IsAdmin`.
- Les contrôleurs appellent `RequireAuthorization` avec ces politiques (par exemple `src/Backend/Vole_Papillon_Damour.Api/Controllers/AssoEventsController/LinePartieController.cs:46`, `:70` avec `IsAdmin`). La couverture endpoint par endpoint n'a pas été auditée. À confirmer par l'architecte.
- Alias de compatibilité : `IsAdmin` et le rôle `Admin` restent acceptés pendant la migration vers le rôle Entra (`Program.cs:68-70`, `:71-72`, `:77`).
- Endpoints anonymes :
  - webhook ACS : `src/Backend/Vole_Papillon_Damour.Api/Integrations/AcsEmail/AcsEmailEventGridController.cs:150` (`AllowAnonymous`). Il exige l'en-tête `X-Vpd-EventGrid-Secret` (`Integrations/AcsEmail/EmailBounceWebhookOptions.cs:6`), comparé à temps constant (`AcsEmailEventGridController.cs:154-161`) ; sans secret configuré, il répond 503 (`:36-38`).
  - désabonnement des e-mails : `src/Backend/Vole_Papillon_Damour.Api/Integrations/AcsEmail/EmailUnsubscribeController.cs:56`, `:74` (`AllowAnonymous`).
- Worker : les déclencheurs HTTP `Enrich` et `ResumeEnrich` exigent une clé de fonction (`src/Backend/Vole_Papillon_Damour.Worker/BookEnrichmentFunction.cs:14`, `:28`, `AuthorizationLevel.Function`).
- Limitation de débit : `Api/Program.cs:99-101`, appliquée après l'authentification pour partitionner par identifiant membre (`Program.cs:136`).
- CORS : si `Cors:AllowedOrigins` est vide, l'API accepte toute origine (`Program.cs:51`). La liste de production est dans `appsettings.json:30-37`. Une liste vide ne doit pas être déployée en production (`infra/README.md:315-317`).
- En-têtes transférés : l'API fait confiance sans restriction à `X-Forwarded-For` et `X-Forwarded-Proto` (`Program.cs:22-33`), en s'appuyant sur le fait que l'ingress Container Apps est le seul accès. Cette hypothèse dépend de la configuration Azure. À confirmer par l'architecte.

## Secrets et accès aux ressources

- Key Vault en RBAC (`infra/modules/KeyVault/keyVault.module.bicep:36`), suppression réversible (`:41`) et protection contre la purge désactivée par défaut (`:21`, `:40`).
- Secrets créés dans le Key Vault (`infra/modules/KeyVault/appSecrets.module.bicep:67-76`) : connexions SQL et Storage, clé JWT, secret Graph, secret du webhook ACS, clés de signature des alertes et des cartes membre, clés API Google Books et ISBNdb, jeton Instagram. Les valeurs sont fournies en paramètres, lues depuis l'environnement (`infra/parameters/main.dev.bicepparam:259-260`).
- Identités managées : une par application (`infra/main.bicep:1051` à `:1101`) ; attribution de rôles sur le Key Vault à l'API et au Worker (`main.bicep:1223`, `:1253`, `:1268`, `:1284`).
- Authentification GitHub vers Azure : OIDC, sans secret (`infra/README.md:180`).
- Stockage : TLS 1.2 minimum (`infra/modules/StorageAccount/storageAccount.module.bicep:43`), accès réseau public autorisé (`:47`, `:50` `defaultAction: 'Allow'`). Six conteneurs d'images sont en accès public lecture `Blob` (`infra/main.bicep:995-1016`, `storageAccount.module.bicep:45`).
- SQL Server : TLS 1.2 (`infra/modules/SqlServer/sqlServer.module.bicep:45`), accès réseau public activé (`:46`), règle de pare-feu `AllowAllWindowsAzureIps` créée par défaut (`:32`, `:72-77`). La migration ouvre une règle temporaire pour l'IP du runner (`infra/README.md:293-296`).
- Une chaîne de connexion Application Insights a été commitée dans `appsettings.json` par le passé ; elle a été retirée, mais elle reste dans l'historique git. La clé correspondante doit être révoquée côté Azure (`infra/README.md:311-314`). Statut de la révocation : À confirmer par l'architecte.
- Une adresse e-mail personnelle est écrite en clair dans le paramètre `monitoringAlertEmail` (`infra/parameters/main.dev.bicepparam:265`). Valeur non reproduite ici. À confirmer par l'architecte : donnée personnelle dans le dépôt.

## Sources

- `infra/main.bicep`, `infra/README.md`, `infra/entra/README.md`, `infra/parameters/main.dev.bicepparam`
- `infra/modules/KeyVault/keyVault.module.bicep`, `infra/modules/KeyVault/appSecrets.module.bicep`, `infra/modules/StorageAccount/storageAccount.module.bicep`, `infra/modules/SqlServer/sqlServer.module.bicep`
- `src/Backend/Vole_Papillon_Damour.Api/Program.cs`, `appsettings.json`, `appsettings.Development.json`, `Controllers/AssoEventsController/LinePartieController.cs`, `Integrations/AcsEmail/AcsEmailEventGridController.cs`, `Integrations/AcsEmail/EmailUnsubscribeController.cs`, `Integrations/AcsEmail/EmailBounceWebhookOptions.cs`
- `src/Backend/Vole_Papillon_Damour.Infrastructure/DependencyInjection.cs`
- `src/Backend/Vole_Papillon_Damour.Infrastructure.tests/AuthenticationRegistrationTests.cs`
- `src/Backend/Vole_Papillon_Damour.AppHost/Program.cs`
- `src/Backend/Vole_Papillon_Damour.Worker/BookEnrichmentFunction.cs`
- `.github/workflows/infra-deploy.yml`
- `docs/dat/DAT-04-securite.md` (front matter : sources empreintées)

