---
title: DAT-03 - Infrastructure
description: Ressources Azure, environnements et déploiement Bicep (à rédiger)
id: DAT-03
type: dat-chapter
status: a-revoir
owner: equipe-engineering
mode: redige
lastVerified: 2026-12-16
sources:
  - path: infra/main.bicep
    sha256: d9678d1ba0a3592e8d3a3b69d2caae3c8e47e37b5324a0a0fa35f93c05ba2c00
    status: current
  - path: infra/README.md
    sha256: 6c7f79364afc912410939a1d39149316d0abfdcef0a62e1148d5c27c67f88204
    status: current
  - path: infra/parameters/main.dev.bicepparam
    sha256: abb24c91ac76b0f8c2e656765726f09ff6c0dbc670cefa4906e709e3d431af1e
    status: current
---

# DAT-03 - Infrastructure

> [!NOTE]
> Chapitre rédigé à partir du dépôt, en attente de relecture de l'architecte (statut `a-revoir`).
> Les noms `dev` sont traités comme production (ADR-009, statut confirmé par l'auteur le 2026-12-16).

## Ressources Azure

Le template `infra/main.bicep` (portée subscription, `main.bicep:1`) déclare les ressources suivantes. Le groupe de ressources `rg-vpd-dev` et le serveur SQL existent déjà et sont lus, pas créés (`main.bicep:416-432`).

| Ressource | Déclaration | Remarque |
|---|---|---|
| Groupe `rg-vpd-dev` | `main.bicep:416` (existing) ; `infra/parameters/main.dev.bicepparam:7` | Localisation West Europe conservée |
| Serveur et base SQL | `main.bicep:427`, `:432` (existing) | Non reconfiguré par le déploiement ; `main.bicep:426` |
| Container Apps Environment | `main.bicep:451` | Un environnement pour six applications |
| Container Apps | API `:1318`, Website `:1566`, BackOffice `:1621`, Scan `:1657`, Catalog `:1697`, Worker (Functions) `:1740` | Ingress externe pour les six (`main.dev.bicepparam:39`, `:80`, `:128`, `:160`, `:189`, `:221`) |
| Log Analytics | `main.bicep:441` | Rétention de 7 jours sur les tables Application Insights et Container Apps (`infra/README.md:49-63`) |
| Application Insights | `main.bicep:507`, `:518`, `:530`, `:542`, `:553`, `:565` | Un composant par application |
| Key Vault | applicatif `main.bicep:467`, Worker `:479` | RBAC activé (`infra/modules/KeyVault/keyVault.module.bicep:36`) |
| Stockage Blob | `main.bicep:985` | Six conteneurs d'images, accès `Blob` (`main.bicep:993-1016`) ; SKU `Standard_LRS` (`main.dev.bicepparam:237`) |
| Identités managées | `main.bicep:1051` à `:1101` | Une par application |
| Azure Communication Services (e-mail) | `main.bicep:491`, `:1111` ; abonnement Event Grid `:2059` | Conditionné par `bookAlertsEmailEnabled` (`main.bicep:240`) |
| Azure OpenAI (IA du Worker) | `main.bicep:1123` | Conditionné par `titleGenerationEnabled` ou `recommendationsEnabled` ; `false` par défaut (`main.dev.bicepparam:323`, `:326`) |
| Alertes et supervision | action group `main.bicep:580` ; alertes `:590` à `:834`, anomalies `:858` à `:880`, tests de disponibilité `:895` à `:940`, classeur `:959` | Tests de disponibilité désactivés en dev (`main.dev.bicepparam:268`) |

Le registre de conteneurs `vpdacrshared` est partagé et n'est pas créé par ce template : il est reçu en paramètre (`infra/README.md:38-41`) et lu comme ressource existante (`main.bicep:420`).

## Environnements et migration France Central

- Un seul environnement est déclaré : `development` (`infra/parameters/main.dev.bicepparam:3`). Aucun paramètre de production n'a été trouvé. À confirmer par l'architecte.
- Le groupe `rg-vpd-dev` garde sa localisation West Europe. Les ressources régionales sont créées en parallèle en France Central, avec le suffixe `-dev-fc` (`infra/README.md:5-14` ; `main.dev.bicepparam:8-9`).
- Le basculement est décrit comme effectué le 14 octobre 2026, avec retrait des anciennes ressources et des noms de domaine pointés vers France Central (`infra/README.md:21-30`). Le retour vers West Europe n'est plus disponible selon ce même passage.
- Contradiction à trancher : `MEMORY.md:13` demande de garder les ressources West Europe jusqu'à confirmation de suppression par le propriétaire. À confirmer par l'architecte.
- Les blobs ont été copiés de `vpdstdev` vers `vpdstdevfc`, et les 346 URL de la base réécrites (`infra/README.md:33-34`). La base SQL n'a pas été déplacée ni reconfigurée (`infra/README.md:35-36`).

## Déploiement Bicep

- Workflow `Infra - deploy` : déclenchement manuel uniquement (`.github/workflows/infra-deploy.yml:5`), environnement `development` (`:42`), authentification OIDC avec `id-token: write` (`:20`). Le mode par défaut est `what-if` (`infra/README.md:256`).
- Les pipelines de déploiement applicatif sont également manuels (`infra/README.md:251-252`). Seul `ci.yml` se déclenche sur `push` et `pull_request` (`.github/workflows/ci.yml:4-5`).
- Relancer l'infrastructure réinjecte l'image déjà en service dans chaque Container App : une application ne revient pas au placeholder (`infra/README.md:287-291`). Le placeholder est défini à `main.bicep:411`.
- Validation locale : `az bicep build --file infra/main.bicep` et `az bicep build-params` (`infra/README.md:324-331`). Aucun contrôle de ces commandes n'est exécuté par la CI.
- Les secrets de déploiement ne sont pas dans le dépôt : ils viennent de l'environnement GitHub ou de variables d'environnement (`infra/parameters/main.dev.bicepparam:259-260`).

## Sources

- `infra/main.bicep`
- `infra/README.md`
- `infra/parameters/main.dev.bicepparam`
- `infra/modules/KeyVault/keyVault.module.bicep`, `infra/modules/StorageAccount/storageAccount.module.bicep`, `infra/modules/SqlServer/sqlServer.module.bicep` (consultés, non cités en détail)
- `.github/workflows/infra-deploy.yml`, `.github/workflows/ci.yml`
- `MEMORY.md`
- `docs/dat/DAT-03-infrastructure.md` (front matter : sources empreintées)

