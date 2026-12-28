targetScope = 'subscription'

import { EnvironmentName, environments } from './types.bicep'
import { BuildResourceName, BuildStorageAccountName } from './functions.bicep'
import { RbacRoles } from './constants.bicep'
import { ContainerRuntimeConfig, HealthProbeConfig, IngressConfig, ScalingConfig } from './modules/ContainerApp/types.bicep'
import { SkuName as KeyVaultSkuName } from './modules/KeyVault/types.bicep'
import { SkuName as StorageSkuName } from './modules/StorageAccount/types.bicep'

// -----------------------------------------------------------------------
// Environment
// -----------------------------------------------------------------------

@description('The target deployment environment')
param environmentName EnvironmentName

@description('Existing application resource group. Its Azure metadata location remains unchanged while regional resources are deployed beside it.')
param applicationResourceGroupName string

@description('Azure region for the parallel application resources')
param targetLocation string

@description('Suffix added to region-specific resource names')
param targetEnvironmentSuffix string

@description('Short environment suffix used by globally scoped resource names')
param targetEnvironmentShort string

@description('Name of the shared Container Registry')
param containerRegistryName string

@description('Resource group containing the shared Container Registry')
param containerRegistryResourceGroupName string

@description('Subscription containing the shared Container Registry')
param containerRegistrySubscriptionId string = subscription().subscriptionId

@description('Principal ID of the CI identity that receives full access to the shared Container Registry')
param containerRegistryCiPrincipalId string = ''

// -----------------------------------------------------------------------
// Container Apps - runtime configuration
// -----------------------------------------------------------------------

@description('Value for containerRuntime of ContainerApp resource api.')
param containerAppApiContainerRuntime ContainerRuntimeConfig
@description('Value for scaling of ContainerApp resource api.')
param containerAppApiScaling ScalingConfig
@description('Value for ingress of ContainerApp resource api.')
param containerAppApiIngress IngressConfig
@description('Value for healthProbes of ContainerApp resource api.')
param containerAppApiHealthProbes HealthProbeConfig

@description('Value for containerRuntime of ContainerApp resource website.')
param containerAppWebsiteContainerRuntime ContainerRuntimeConfig
@description('Value for scaling of ContainerApp resource website.')
param containerAppWebsiteScaling ScalingConfig
@description('Value for ingress of ContainerApp resource website.')
param containerAppWebsiteIngress IngressConfig
@description('Value for healthProbes of ContainerApp resource website.')
param containerAppWebsiteHealthProbes HealthProbeConfig

@description('Value for containerRuntime of ContainerApp resource backoffice.')
param containerAppBackOfficeContainerRuntime ContainerRuntimeConfig
@description('Value for scaling of ContainerApp resource backoffice.')
param containerAppBackOfficeScaling ScalingConfig
@description('Value for ingress of ContainerApp resource backoffice.')
param containerAppBackOfficeIngress IngressConfig
@description('Value for healthProbes of ContainerApp resource backoffice.')
param containerAppBackOfficeHealthProbes HealthProbeConfig

@description('Value for containerRuntime of ContainerApp resource scan.')
param containerAppScanContainerRuntime ContainerRuntimeConfig
@description('Value for scaling of ContainerApp resource scan.')
param containerAppScanScaling ScalingConfig
@description('Value for ingress of ContainerApp resource scan.')
param containerAppScanIngress IngressConfig
@description('Value for healthProbes of ContainerApp resource scan.')
param containerAppScanHealthProbes HealthProbeConfig

@description('Value for containerRuntime of ContainerApp resource catalog.')
param containerAppCatalogContainerRuntime ContainerRuntimeConfig
@description('Value for scaling of ContainerApp resource catalog.')
param containerAppCatalogScaling ScalingConfig
@description('Value for ingress of ContainerApp resource catalog.')
param containerAppCatalogIngress IngressConfig
@description('Value for healthProbes of ContainerApp resource catalog.')
param containerAppCatalogHealthProbes HealthProbeConfig

@description('Value for containerRuntime of the Functions worker Container App.')
param containerAppWorkerContainerRuntime ContainerRuntimeConfig
@description('Value for scaling of the Functions worker Container App.')
param containerAppWorkerScaling ScalingConfig
@description('Value for ingress of the Functions worker Container App.')
param containerAppWorkerIngress IngressConfig

@description('Apex hostname bound to the Website Container App')
param websiteCustomDomain string
@description('WWW hostname bound to the Website Container App')
param websiteWwwCustomDomain string
@description('Hostname bound to the BackOffice Container App')
param backOfficeCustomDomain string
@description('Existing managed certificate resource name for the Website apex hostname')
param websiteCustomDomainCertificateName string
@description('Existing managed certificate resource name for the Website WWW hostname')
param websiteWwwCustomDomainCertificateName string
@description('Existing managed certificate resource name for the BackOffice hostname')
param backOfficeCustomDomainCertificateName string
@description('Hostname bound to the public catalog Container App; leave empty until DNS is ready')
param catalogCustomDomain string = ''
@description('Existing managed certificate resource name for the catalog hostname')
param catalogCustomDomainCertificateName string = ''
@description('Hostname bound to the Scan Container App; leave empty until DNS is ready')
param scanCustomDomain string = ''
@description('Existing managed certificate resource name for the Scan hostname')
param scanCustomDomainCertificateName string = ''
@description('Uploaded Cloudflare Origin CA certificate name for all proxied custom domains; leave empty to keep ACA managed certificates')
param cloudflareOriginCertificateName string = ''

// -----------------------------------------------------------------------
// Container images
// -----------------------------------------------------------------------
// The application pipelines own the image tag. Leave these empty when creating
// a brand-new environment; on later runs the infra pipeline reads the image
// currently running on each Container App and passes it back here, so that
// re-deploying the infra never rolls an application back to the placeholder.

@description('Image for the API Container App. Empty deploys the placeholder image.')
param apiImage string = ''
@description('Image for the Website Container App. Empty deploys the placeholder image.')
param websiteImage string = ''
@description('Image for the BackOffice Container App. Empty deploys the placeholder image.')
param backOfficeImage string = ''
@description('Image for the Scan Container App. Empty deploys the placeholder image.')
param scanImage string = ''
@description('Image for the public catalog Container App. Empty deploys the placeholder image.')
param catalogImage string = ''
@description('Image for the account-deletion Functions Container App. Empty deploys the placeholder image.')
param workerImage string = ''

// -----------------------------------------------------------------------
// Key Vault
// -----------------------------------------------------------------------

@description('SKU of the Key Vault')
param keyVaultSku KeyVaultSkuName

@description('Enable purge protection on the Key Vault. Keep false outside production.')
param keyVaultEnablePurgeProtection bool = false

@description('Object ID of the operator who can provision and read the local Worker function invocation key.')
param workerFunctionKeyOperatorPrincipalId string

// -----------------------------------------------------------------------
// SQL
// -----------------------------------------------------------------------

@description('SQL administrator login')
@secure()
param sqlAdministratorLogin string

@description('SQL administrator password')
@secure()
param sqlAdministratorLoginPassword string

@description('Name of the application database')
param sqlDatabaseName string

// -----------------------------------------------------------------------
// Storage
// -----------------------------------------------------------------------

@description('SKU of the Storage Account')
param storageAccountSku StorageSkuName

@description('Blob container holding the loto images (BlobSettings__ContainerName)')
param blobContainerLotoImages string
@description('Blob container holding the actuality images (BlobSettings__ContainerActualityImagesName)')
param blobContainerActualityImages string
@description('Blob container holding the event images (BlobSettings__BlobContainerEventImagesClient)')
param blobContainerEventImages string
@description('Blob container holding the product images (BlobSettings__BlobContainerProductsImagesClient)')
param blobContainerProductImages string
@description('Blob container holding the rare book photos (BlobSettings__BlobContainerRareBookPhotosClient)')
param blobContainerRareBookPhotos string
@description('Blob container holding manually uploaded book covers (BlobSettings__BlobContainerBookCoversClient)')
param blobContainerBookCovers string
// -----------------------------------------------------------------------
// ACS Email
// -----------------------------------------------------------------------

@description('Name of the Azure Communication Services Email resource')
param communicationEmailServiceName string

@description('ACS data-residency geography, not an Azure region')
param communicationEmailDataLocation string

@description('Customer-managed domain used for sending email')
param communicationEmailSendingDomain string

@description('Name of the Azure Communication Service used by the book-alert worker')
param communicationServiceName string

@description('Optional existing role-assignment resource name to adopt. Leave empty to generate a deterministic name for a new environment.')
param communicationServiceRoleAssignmentName string = ''

@description('Create the ACS Email service and customer-managed domain during bootstrap. Keep false after the domain is verified so later deployments do not reset ACS verification state.')
param communicationEmailCreateResources bool = false

@description('Name of the Event Grid subscription receiving ACS delivery reports')
param communicationEmailEventSubscriptionName string

@description('Header used to authenticate ACS Event Grid delivery reports')
param communicationEmailWebhookHeaderName string = 'X-Vpd-EventGrid-Secret'

@description('Shared secret used by Event Grid and the API webhook')
@secure()
param acsEmailWebhookSecret string

@description('Signing key for the one-click unsubscribe tokens carried by book alert emails')
@secure()
@minLength(1)
param bookAlertsUnsubscribeSigningKey string

@description('Signing key for member-card QR and recovery credentials')
@secure()
@minLength(1)
param memberCardSigningKey string

@description('Association name shown in book-alert emails')
param bookAlertsEmailAssociationName string = 'Vole Papillon d\'Amour'

@description('Public HTTPS logo URL shown in book-alert emails')
param bookAlertsEmailLogoUrl string = 'https://volepapillondamour.fr/icons/vpd_icon.png'

@description('Account page URL used by book-alert email unsubscribe links')
param bookAlertsEmailUnsubscribeUrl string

@description('Enable delivery of book-alert emails from the worker')
param bookAlertsEmailEnabled bool = true

@description('Email address receiving operational Azure Monitor alerts')
param monitoringAlertEmail string

@description('Enable the synthetic availability tests (billed per execution, about EUR 17 per month with the defaults)')
param availabilityTestsEnabled bool = true

@description('Ingestion sampling percentage for browser and public SSR telemetry')
@minValue(0)
@maxValue(100)
param applicationInsightsUiSamplingPercentage int = 100

@description('Whether the Log Analytics ingestion filters are active. Set to false to store everything again.')
param logAnalyticsIngestionFiltersEnabled bool = true

@description('How often Azure evaluates scheduled query alerts')
param monitoringEvaluationFrequency string = 'PT5M'

@description('Lookback window used by scheduled query alerts')
param monitoringWindowSize string = 'PT15M'

@description('KQL duration literal used by alerts with an explicit ago() lookback')
param monitoringQueryLookback string = '15m'

@description('Browser origins allowed to call the API')
param corsAllowedOrigins string[]

// -----------------------------------------------------------------------
// API application settings
// -----------------------------------------------------------------------

@description('Authority of the Microsoft Entra External ID tenant')
param entraAuthority string

@description('Tenant ID of the Microsoft Entra External ID tenant')
param entraTenantId string

@description('Initial domain of the Microsoft Entra External ID tenant, used for local account identities')
param entraTenantDomain string

@description('Application (client) ID of the protected API registration')
param entraApiClientId string

@description('Application (client) ID of the app-only Graph account-deletion registration')
param entraGraphClientId string

@description('Client secret of the app-only Graph account-deletion registration')
@secure()
param entraGraphClientSecret string

@description('Signing key for the API JWT tokens')
@secure()
param jwtSecret string

@description('Issuer of the API JWT tokens')
param jwtIssuer string

@description('Audience of the API JWT tokens')
param jwtAudience string

@description('Lifetime of the API JWT tokens, in minutes')
param jwtExpiryMinutes int

@description('Optional API key for the Google Books volumes API')
@secure()
param googleBooksApiKey string = ''

@description('Optional API key for ISBNdb')
@secure()
param isbndbApiKey string = ''

@description('Optional long-lived Instagram Graph API access token')
@secure()
param instagramAccessToken string = ''

@description('Timer schedule for the social actuality import Function')
param socialImportSchedule string = '0 0 0,12 * * *'

@description('Instagram Graph API version used by the social actuality importer')
param socialImportGraphApiVersion string = 'v22.0'

@description('Professional Instagram account identifier used by the social actuality importer')
param socialImportUserId string = ''

@description('UTC date before which Instagram publications are ignored')
param socialImportFloorDate string = ''

@description('Maximum number of social actualities created by one import pass')
param socialImportMaxPostsPerRun int = 5

@description('ISO-8601 timestamp when the configured Instagram long-lived token was issued')
param socialImportAccessTokenIssuedAt string = ''

@description('Whether Worker title generation is enabled')
param titleGenerationEnabled bool = false

@description('Whether personalized and similar-book recommendations are enabled')
param recommendationsEnabled bool = false

@description('Whether the Worker relaunches interrupted and stuck recommendation jobs')
param recommendationsRecoveryEnabled bool = false

@description('Whether pre-fair recommendation emails are enabled')
param fairDigestEnabled bool = false

@description('Timer schedule for the pre-fair email Function')
param fairDigestSchedule string = '0 5 * * * *'

@description('Number of days before a book fair to send the recommendation email')
param fairDigestDaysBefore int = 3

@description('Paris local hour for the pre-fair email')
param fairDigestSendHourParis int = 10

@description('Maximum number of new-book recommendations in one email')
param fairDigestNewsMax int = 8

@description('Maximum number of returned books in one email')
param fairDigestBackMax int = 6

@description('Minimum returned-book count required when no new recommendations are available')
param fairDigestBackMinCount int = 3

@description('Minimum sales count for considering a sold-out book as highly requested')
param fairDigestSoldOutMinSales int = 3

@description('Number of top-selling works considered for returned-book recommendations')
param fairDigestTopSellersCount int = 20

@description('Name of the Azure OpenAI embedding deployment used for recommendations')
param recommendationsEmbeddingDeploymentName string = 'text-embedding-3-small'

@description('Cache version for the embedding model; change it to invalidate saved vectors when the underlying model version changes')
param recommendationsEmbeddingModelVersion string = 'text-embedding-3-small-v1'

@description('Estimated Azure OpenAI embedding input price in USD per million tokens, shown in the monitoring workbook')
param embeddingCostUsdPerMillionTokens string = '0.02'

@description('Name of the existing Azure OpenAI account shared by Worker AI features')
param titleGenerationAccountName string = ''

@description('Name of the Azure OpenAI title-generation deployment')
param titleGenerationDeploymentName string = 'actuality-title'

// -----------------------------------------------------------------------
// Computed
// -----------------------------------------------------------------------

var env = environments[environmentName]
var tags = env.tags
var targetEnv = {
  envName: env.envName
  envShort: targetEnvironmentShort
  envSuffix: targetEnvironmentSuffix
  envPrefix: '${targetEnvironmentShort}-'
  location: targetLocation
  tags: tags
}
var workerFunctionKeyVaultName = BuildResourceName('vpd-worker-fn', 'kv', targetEnv)
// Azure's Key Vault DNS suffix includes its leading dot (for example,
// ".vault.azure.net"), so append it directly to avoid an invalid double dot.
var workerFunctionKeyVaultUri = 'https://${workerFunctionKeyVaultName}${environment().suffixes.keyvaultDns}'
var corsEnvVars = [for (origin, index) in corsAllowedOrigins: {
  name: 'Cors__AllowedOrigins__${index}'
  value: origin
}]
var containerRegistryResourceGroup = resourceGroup(containerRegistrySubscriptionId, containerRegistryResourceGroupName)
var managedCertificateNames = concat(
  !empty(websiteCustomDomain) && !empty(websiteCustomDomainCertificateName) ? [websiteCustomDomainCertificateName] : [],
  !empty(websiteWwwCustomDomain) && !empty(websiteWwwCustomDomainCertificateName) ? [websiteWwwCustomDomainCertificateName] : [],
  !empty(backOfficeCustomDomain) && !empty(backOfficeCustomDomainCertificateName) ? [backOfficeCustomDomainCertificateName] : [],
  !empty(catalogCustomDomain) && !empty(catalogCustomDomainCertificateName) ? [catalogCustomDomainCertificateName] : [],
  !empty(scanCustomDomain) && !empty(scanCustomDomainCertificateName) ? [scanCustomDomainCertificateName] : []
)

// Deployed until an application pipeline pushes the first real image.
var placeholderImage = 'mcr.microsoft.com/azuredocs/containerapps-helloworld:latest'
var communicationServiceEndpoint = 'https://${communicationServiceName}.communication.azure.com'
var bookAlertsEmailFrom = 'DoNotReply@${communicationEmailSendingDomain}'
var bookAlertsUnsubscribeEndpoint = 'https://${containerAppApiModule.outputs.containerAppFqdn}/integrations/email/unsubscribe'

resource applicationResourceGroup 'Microsoft.Resources/resourceGroups@2024-07-01' existing = {
  name: applicationResourceGroupName
}

resource sharedContainerRegistry 'Microsoft.ContainerRegistry/registries@2023-07-01' existing = {
  name: containerRegistryName
  scope: containerRegistryResourceGroup
}

// SQL is deliberately read as an existing resource. This regional rollout
// reuses the live database and must not reconfigure its server, SKU, or firewall.
resource existingSqlServer 'Microsoft.Sql/servers@2023-08-01-preview' existing = {
  name: BuildResourceName('vpd', 'sql', env)
  scope: applicationResourceGroup
}

resource existingSqlDatabase 'Microsoft.Sql/servers/databases@2023-08-01-preview' existing = {
  parent: existingSqlServer
  name: sqlDatabaseName
}

// -----------------------------------------------------------------------
// Platform
// -----------------------------------------------------------------------

module logAnalyticsWorkspaceModule './modules/LogAnalyticsWorkspace/logAnalyticsWorkspace.module.bicep' = {
  name: 'logAnalyticsWorkspace'
  scope: applicationResourceGroup
  params: {
    location: targetLocation
    name: BuildResourceName('vpd', 'law', targetEnv)
    ingestionFiltersEnabled: logAnalyticsIngestionFiltersEnabled
    tags: tags
  }
}

module containerAppEnvironmentModule './modules/ContainerAppEnvironment/containerAppEnvironment.module.bicep' = {
  name: 'containerAppEnvironment'
  scope: applicationResourceGroup
  params: {
    location: targetLocation
    name: BuildResourceName('vpd', 'cae', targetEnv)
    tags: tags
    // Keep the ACA-managed external environment: it has standard internet
    // egress for the Worker to reach the public Azure OpenAI endpoint.
    internalLoadBalancerEnabled: false
    logAnalyticsWorkspaceId: logAnalyticsWorkspaceModule.outputs.logAnalyticsWorkspaceId
    managedCertificateNames: managedCertificateNames
    cloudflareOriginCertificateName: cloudflareOriginCertificateName
  }
}

module keyVaultModule './modules/KeyVault/keyVault.module.bicep' = {
  name: 'keyVault'
  scope: applicationResourceGroup
  params: {
    location: targetLocation
    name: BuildResourceName('vpd', 'kv', targetEnv)
    tags: tags
    sku: keyVaultSku
    enablePurgeProtection: keyVaultEnablePurgeProtection
  }
}

module workerFunctionKeyVaultModule './modules/KeyVault/keyVault.module.bicep' = {
  name: 'workerFunctionKeyVault'
  scope: applicationResourceGroup
  params: {
    location: targetLocation
    name: workerFunctionKeyVaultName
    tags: tags
    sku: keyVaultSku
    enablePurgeProtection: keyVaultEnablePurgeProtection
  }
}

module communicationEmailModule './modules/CommunicationEmail/communicationEmail.module.bicep' = {
  name: 'communicationEmail'
  scope: applicationResourceGroup
  params: {
    name: communicationEmailServiceName
    dataLocation: communicationEmailDataLocation
    sendingDomain: communicationEmailSendingDomain
    createResources: communicationEmailCreateResources
    tags: tags
  }
}

// -----------------------------------------------------------------------
// Observability - one Application Insights per application
// -----------------------------------------------------------------------

module applicationInsightsApiModule './modules/ApplicationInsights/applicationInsights.module.bicep' = {
  name: 'applicationInsightsApi'
  scope: applicationResourceGroup
  params: {
    location: targetLocation
    name: BuildResourceName('vpd-api', 'appi', targetEnv)
    tags: tags
    logAnalyticsWorkspaceId: logAnalyticsWorkspaceModule.outputs.logAnalyticsWorkspaceId
  }
}

module applicationInsightsWebsiteModule './modules/ApplicationInsights/applicationInsights.module.bicep' = {
  name: 'applicationInsightsWebsite'
  scope: applicationResourceGroup
  params: {
    location: targetLocation
    name: BuildResourceName('vpd-web', 'appi', targetEnv)
    tags: tags
    logAnalyticsWorkspaceId: logAnalyticsWorkspaceModule.outputs.logAnalyticsWorkspaceId
    samplingPercentage: applicationInsightsUiSamplingPercentage
  }
}

module applicationInsightsBackOfficeModule './modules/ApplicationInsights/applicationInsights.module.bicep' = {
  name: 'applicationInsightsBackOffice'
  scope: applicationResourceGroup
  params: {
    location: targetLocation
    name: BuildResourceName('vpd-bo', 'appi', targetEnv)
    tags: tags
    logAnalyticsWorkspaceId: logAnalyticsWorkspaceModule.outputs.logAnalyticsWorkspaceId
    samplingPercentage: applicationInsightsUiSamplingPercentage
  }
}

module applicationInsightsScanModule './modules/ApplicationInsights/applicationInsights.module.bicep' = {
  name: 'applicationInsightsScan'
  scope: applicationResourceGroup
  params: {
    location: targetLocation
    name: BuildResourceName('vpd-scan', 'appi', targetEnv)
    tags: tags
    logAnalyticsWorkspaceId: logAnalyticsWorkspaceModule.outputs.logAnalyticsWorkspaceId
  }
}

module applicationInsightsCatalogModule './modules/ApplicationInsights/applicationInsights.module.bicep' = {
  name: 'applicationInsightsCatalog'
  scope: applicationResourceGroup
  params: {
    location: targetLocation
    name: BuildResourceName('vpd-catalog', 'appi', targetEnv)
    tags: tags
    logAnalyticsWorkspaceId: logAnalyticsWorkspaceModule.outputs.logAnalyticsWorkspaceId
    samplingPercentage: applicationInsightsUiSamplingPercentage
  }
}

module applicationInsightsWorkerModule './modules/ApplicationInsights/applicationInsights.module.bicep' = {
  name: 'applicationInsightsWorker'
  scope: applicationResourceGroup
  params: {
    location: targetLocation
    name: BuildResourceName('vpd-worker', 'appi', targetEnv)
    tags: tags
    logAnalyticsWorkspaceId: logAnalyticsWorkspaceModule.outputs.logAnalyticsWorkspaceId
  }
}

// -----------------------------------------------------------------------
// Observability rules
// -----------------------------------------------------------------------

module monitoringActionGroup './modules/Monitor/actionGroup.module.bicep' = {
  name: 'monitoringActionGroup'
  scope: applicationResourceGroup
  params: {
    name: BuildResourceName('vpd', 'alerts', targetEnv)
    emailAddress: monitoringAlertEmail
    tags: tags
  }
}

module workerHeartbeatAlert './modules/Monitor/scheduledQueryRule.module.bicep' = {
  name: 'workerHeartbeatAlert'
  scope: applicationResourceGroup
  params: {
    name: BuildResourceName('vpd-worker-heartbeat', 'alert', targetEnv)
    location: targetLocation
    displayName: 'VPD worker heartbeat missing'
    ruleDescription: 'The worker has not completed a sweep in the configured monitoring window.'
    workspaceId: logAnalyticsWorkspaceModule.outputs.logAnalyticsWorkspaceId
    query: 'AppTraces | where Message startswith "Worker sweep completed"'
    operator: 'LessThan'
    threshold: 1
    actionGroupId: monitoringActionGroup.outputs.resourceId
    severity: 1
    evaluationFrequency: monitoringEvaluationFrequency
    windowSize: monitoringWindowSize
    tags: tags
  }
}

module workerEnrichmentHeartbeatAlert './modules/Monitor/scheduledQueryRule.module.bicep' = {
  name: 'workerEnrichmentHeartbeatAlert'
  scope: applicationResourceGroup
  params: {
    name: BuildResourceName('vpd-worker-enrichment-heartbeat', 'alert', targetEnv)
    location: targetLocation
    displayName: 'VPD worker enrichment heartbeat missing'
    ruleDescription: 'The worker has not completed an enrichment run in the configured monitoring window.'
    workspaceId: logAnalyticsWorkspaceModule.outputs.logAnalyticsWorkspaceId
    query: 'AppTraces | where Message startswith "Worker enrichment completed"'
    operator: 'LessThan'
    threshold: 1
    actionGroupId: monitoringActionGroup.outputs.resourceId
    severity: 2
    evaluationFrequency: monitoringEvaluationFrequency
    windowSize: monitoringWindowSize
    tags: tags
  }
}

module lateAnnouncementAlert './modules/Monitor/scheduledQueryRule.module.bicep' = {
  name: 'lateAnnouncementAlert'
  scope: applicationResourceGroup
  params: {
    name: BuildResourceName('vpd-book-announcements-late', 'alert', targetEnv)
    location: targetLocation
    displayName: 'Book announcements are late'
    ruleDescription: 'Due book announcements remain unreleased after a worker sweep.'
    workspaceId: logAnalyticsWorkspaceModule.outputs.logAnalyticsWorkspaceId
    query: 'AppTraces | where Message startswith "Book announcements are late"'
    operator: 'GreaterThan'
    threshold: 0
    actionGroupId: monitoringActionGroup.outputs.resourceId
    severity: 2
    evaluationFrequency: monitoringEvaluationFrequency
    windowSize: monitoringWindowSize
    tags: tags
  }
}

module lateAlertQueueAlert './modules/Monitor/scheduledQueryRule.module.bicep' = {
  name: 'lateAlertQueueAlert'
  scope: applicationResourceGroup
  params: {
    name: BuildResourceName('vpd-book-alert-queue-late', 'alert', targetEnv)
    location: targetLocation
    displayName: 'Book alert queue is late'
    ruleDescription: 'The oldest due book alert has been waiting for at least 30 minutes.'
    workspaceId: logAnalyticsWorkspaceModule.outputs.logAnalyticsWorkspaceId
    query: 'AppTraces | where Message startswith "Book alert queue is late"'
    operator: 'GreaterThan'
    threshold: 0
    actionGroupId: monitoringActionGroup.outputs.resourceId
    severity: 2
    evaluationFrequency: monitoringEvaluationFrequency
    windowSize: monitoringWindowSize
    tags: tags
  }
}

module slowBookMetadataAlert './modules/Monitor/scheduledQueryRule.module.bicep' = {
  name: 'slowBookMetadataAlert'
  scope: applicationResourceGroup
  params: {
    name: BuildResourceName('vpd-book-metadata-slow', 'alert', targetEnv)
    location: targetLocation
    displayName: 'Book metadata lookup is slow'
    ruleDescription: 'At least one API book metadata request exceeded three seconds in the configured monitoring window.'
    workspaceId: logAnalyticsWorkspaceModule.outputs.logAnalyticsWorkspaceId
    query: 'AppRequests | where AppRoleName == "vpd-api" | where Url has "/books/" and Url has "/metadata" | where DurationMs > 3000'
    operator: 'GreaterThan'
    threshold: 0
    actionGroupId: monitoringActionGroup.outputs.resourceId
    severity: 2
    evaluationFrequency: monitoringEvaluationFrequency
    windowSize: monitoringWindowSize
    tags: tags
  }
}

module socialImportFailureAlert './modules/Monitor/scheduledQueryRule.module.bicep' = if (!empty(instagramAccessToken) && !empty(socialImportUserId)) {
  name: 'socialImportFailureAlert'
  scope: applicationResourceGroup
  params: {
    name: BuildResourceName('vpd-social-import-failures', 'alert', targetEnv)
    location: targetLocation
    displayName: 'Social actuality import failed three times'
    ruleDescription: 'Three consecutive social actuality import passes failed within the configured observation window.'
    workspaceId: logAnalyticsWorkspaceModule.outputs.logAnalyticsWorkspaceId
    query: 'AppTraces | where TimeGenerated > ago(${monitoringQueryLookback}) | where Message startswith "Social actuality import completed." or Message startswith "Social actuality import authentication failed" or Message startswith "Social actuality import was throttled" or Message startswith "Social actuality import failed unexpectedly." | sort by TimeGenerated asc | serialize | extend IsFailure = iff(Message startswith "Social actuality import completed.", 0, 1) | extend FailureSequence = row_cumsum(1 - IsFailure) | summarize FailureCount = countif(IsFailure == 1), LastFailure = maxif(TimeGenerated, IsFailure == 1) by FailureSequence | where FailureCount >= 3 and LastFailure > ago(${monitoringQueryLookback})'
    operator: 'GreaterThan'
    threshold: 0
    actionGroupId: monitoringActionGroup.outputs.resourceId
    severity: 1
    evaluationFrequency: monitoringEvaluationFrequency
    windowSize: monitoringWindowSize
    tags: tags
  }
}

module socialImportAuthenticationAlert './modules/Monitor/scheduledQueryRule.module.bicep' = if (!empty(instagramAccessToken) && !empty(socialImportUserId)) {
  name: 'socialImportAuthenticationAlert'
  scope: applicationResourceGroup
  params: {
    name: BuildResourceName('vpd-social-authentication', 'alert', targetEnv)
    location: targetLocation
    displayName: 'Social actuality import authentication rejected'
    ruleDescription: 'The Instagram provider rejected the configured access token or permissions.'
    workspaceId: logAnalyticsWorkspaceModule.outputs.logAnalyticsWorkspaceId
    query: 'AppTraces | where Message startswith "Social actuality import authentication failed"'
    operator: 'GreaterThan'
    threshold: 0
    actionGroupId: monitoringActionGroup.outputs.resourceId
    severity: 0
    evaluationFrequency: monitoringEvaluationFrequency
    windowSize: monitoringWindowSize
    tags: tags
  }
}

module socialImportTokenExpiryAlert './modules/Monitor/scheduledQueryRule.module.bicep' = if (!empty(instagramAccessToken) && !empty(socialImportUserId) && !empty(socialImportAccessTokenIssuedAt)) {
  name: 'socialImportTokenExpiryAlert'
  scope: applicationResourceGroup
  params: {
    name: BuildResourceName('vpd-social-token-expiry', 'alert', targetEnv)
    location: targetLocation
    displayName: 'Social actuality access token is near expiry'
    ruleDescription: 'The configured long-lived Instagram access token is at least 45 days old and must be renewed.'
    workspaceId: logAnalyticsWorkspaceModule.outputs.logAnalyticsWorkspaceId
    query: 'AppTraces | where Message startswith "Social actuality access token is near expiry"'
    operator: 'GreaterThan'
    threshold: 0
    actionGroupId: monitoringActionGroup.outputs.resourceId
    severity: 1
    evaluationFrequency: monitoringEvaluationFrequency
    windowSize: monitoringWindowSize
    tags: tags
  }
}

module alertDeliveryFailureAlert './modules/Monitor/scheduledQueryRule.module.bicep' = {
  name: 'alertDeliveryFailureAlert'
  scope: applicationResourceGroup
  params: {
    name: BuildResourceName('vpd-book-alert-delivery-failed', 'alert', targetEnv)
    location: targetLocation
    displayName: 'Book alert e-mails failed'
    ruleDescription: 'A worker sweep moved at least one book alert e-mail to Failed (sending domain, quota or credentials).'
    workspaceId: logAnalyticsWorkspaceModule.outputs.logAnalyticsWorkspaceId
    query: 'AppTraces | where Message startswith "Worker sweep completed" | where toint(Properties.AlertFailed) > 0'
    operator: 'GreaterThan'
    threshold: 0
    actionGroupId: monitoringActionGroup.outputs.resourceId
    severity: 1
    evaluationFrequency: monitoringEvaluationFrequency
    windowSize: monitoringWindowSize
    tags: tags
  }
}

// -----------------------------------------------------------------------
// Observability - API performance and backend failures
// -----------------------------------------------------------------------

module apiServerErrorsAlert './modules/Monitor/scheduledQueryRule.module.bicep' = {
  name: 'apiServerErrorsAlert'
  scope: applicationResourceGroup
  params: {
    name: BuildResourceName('vpd-api-server-errors', 'alert', targetEnv)
    location: targetLocation
    displayName: 'API returns server errors'
    ruleDescription: 'The API answered at least five 5xx responses in the configured monitoring window.'
    workspaceId: logAnalyticsWorkspaceModule.outputs.logAnalyticsWorkspaceId
    query: 'AppRequests | where AppRoleName == "vpd-api" | where toint(ResultCode) >= 500 | summarize Failures = count(), Operations = make_set(Name, 10) | where Failures >= 5'
    operator: 'GreaterThan'
    threshold: 0
    actionGroupId: monitoringActionGroup.outputs.resourceId
    severity: 1
    evaluationFrequency: monitoringEvaluationFrequency
    windowSize: monitoringWindowSize
    tags: tags
  }
}

module apiLatencyAlert './modules/Monitor/scheduledQueryRule.module.bicep' = {
  name: 'apiLatencyAlert'
  scope: applicationResourceGroup
  params: {
    name: BuildResourceName('vpd-api-latency', 'alert', targetEnv)
    location: targetLocation
    displayName: 'API operation is slow'
    ruleDescription: 'An API operation with at least ten calls had a P95 above two seconds in the configured monitoring window. Metadata lookups have their own rule.'
    workspaceId: logAnalyticsWorkspaceModule.outputs.logAnalyticsWorkspaceId
    query: 'AppRequests | where AppRoleName == "vpd-api" | where Name !contains "/health" and Name !contains "/metadata" | summarize Requests = count(), P95 = percentile(DurationMs, 95) by Name | where Requests >= 10 and P95 > 2000'
    operator: 'GreaterThan'
    threshold: 0
    actionGroupId: monitoringActionGroup.outputs.resourceId
    severity: 2
    evaluationFrequency: monitoringEvaluationFrequency
    windowSize: monitoringWindowSize
    tags: tags
  }
}

module slowSqlAlert './modules/Monitor/scheduledQueryRule.module.bicep' = {
  name: 'slowSqlAlert'
  scope: applicationResourceGroup
  params: {
    name: BuildResourceName('vpd-sql-slow', 'alert', targetEnv)
    location: targetLocation
    displayName: 'SQL queries are slow'
    ruleDescription: 'At least ten SQL calls from one service took more than one second in the configured monitoring window (missing index, lock, or DTU saturation).'
    workspaceId: logAnalyticsWorkspaceModule.outputs.logAnalyticsWorkspaceId
    query: 'AppDependencies | where DependencyType =~ "SQL" | where DurationMs > 1000 | summarize SlowCalls = count(), P95 = percentile(DurationMs, 95) by AppRoleName | where SlowCalls >= 10'
    operator: 'GreaterThan'
    threshold: 0
    actionGroupId: monitoringActionGroup.outputs.resourceId
    severity: 2
    evaluationFrequency: monitoringEvaluationFrequency
    windowSize: monitoringWindowSize
    tags: tags
  }
}

module backendExceptionsAlert './modules/Monitor/scheduledQueryRule.module.bicep' = {
  name: 'backendExceptionsAlert'
  scope: applicationResourceGroup
  params: {
    name: BuildResourceName('vpd-backend-exceptions', 'alert', targetEnv)
    location: targetLocation
    displayName: 'Backend exceptions are repeating'
    ruleDescription: 'The same server-side exception occurred at least five times in the configured monitoring window in the API, the worker or the Catalog SSR host.'
    workspaceId: logAnalyticsWorkspaceModule.outputs.logAnalyticsWorkspaceId
    query: 'AppExceptions | where ClientType != "Browser" | summarize Occurrences = count() by AppRoleName, ProblemId | where Occurrences >= 5'
    operator: 'GreaterThan'
    threshold: 0
    actionGroupId: monitoringActionGroup.outputs.resourceId
    severity: 2
    evaluationFrequency: monitoringEvaluationFrequency
    windowSize: monitoringWindowSize
    tags: tags
  }
}

// Failure Anomalies is created implicitly by Azure with its own recipients.
// Declaring it here keeps every notification on the project action group. Its
// detector-specific cadence is fixed by the module instead of sharing the
// slower scheduled-query alert frequency.
module apiFailureAnomalies './modules/Monitor/failureAnomalies.module.bicep' = {
  name: 'apiFailureAnomalies'
  scope: applicationResourceGroup
  params: {
    applicationInsightsName: applicationInsightsApiModule.outputs.name
    applicationInsightsId: applicationInsightsApiModule.outputs.resourceId
    actionGroupId: monitoringActionGroup.outputs.resourceId
    tags: tags
  }
}

module workerFailureAnomalies './modules/Monitor/failureAnomalies.module.bicep' = {
  name: 'workerFailureAnomalies'
  scope: applicationResourceGroup
  params: {
    applicationInsightsName: applicationInsightsWorkerModule.outputs.name
    applicationInsightsId: applicationInsightsWorkerModule.outputs.resourceId
    actionGroupId: monitoringActionGroup.outputs.resourceId
    tags: tags
  }
}

module catalogFailureAnomalies './modules/Monitor/failureAnomalies.module.bicep' = {
  name: 'catalogFailureAnomalies'
  scope: applicationResourceGroup
  params: {
    applicationInsightsName: applicationInsightsCatalogModule.outputs.name
    applicationInsightsId: applicationInsightsCatalogModule.outputs.resourceId
    actionGroupId: monitoringActionGroup.outputs.resourceId
    tags: tags
  }
}

// -----------------------------------------------------------------------
// Observability - synthetic availability
// -----------------------------------------------------------------------

module apiAvailabilityTest './modules/Monitor/availabilityTest.module.bicep' = {
  name: 'apiAvailabilityTest'
  scope: applicationResourceGroup
  params: {
    name: BuildResourceName('vpd-api-health', 'webtest', targetEnv)
    displayName: 'API /health'
    location: targetLocation
    applicationInsightsId: applicationInsightsApiModule.outputs.resourceId
    url: 'https://${containerAppApiModule.outputs.containerAppFqdn}/health'
    actionGroupId: monitoringActionGroup.outputs.resourceId
    enabled: availabilityTestsEnabled
    tags: tags
  }
}

module websiteAvailabilityTest './modules/Monitor/availabilityTest.module.bicep' = {
  name: 'websiteAvailabilityTest'
  scope: applicationResourceGroup
  params: {
    name: BuildResourceName('vpd-web-home', 'webtest', targetEnv)
    displayName: 'Website home page'
    location: targetLocation
    applicationInsightsId: applicationInsightsWebsiteModule.outputs.resourceId
    url: 'https://${empty(websiteCustomDomain) ? containerAppWebsiteModule.outputs.containerAppFqdn : websiteCustomDomain}/'
    actionGroupId: monitoringActionGroup.outputs.resourceId
    enabled: availabilityTestsEnabled
    tags: tags
  }
}

module catalogAvailabilityTest './modules/Monitor/availabilityTest.module.bicep' = {
  name: 'catalogAvailabilityTest'
  scope: applicationResourceGroup
  params: {
    name: BuildResourceName('vpd-catalog-home', 'webtest', targetEnv)
    displayName: 'Catalog home page'
    location: targetLocation
    applicationInsightsId: applicationInsightsCatalogModule.outputs.resourceId
    url: 'https://${empty(catalogCustomDomain) ? containerAppCatalogModule.outputs.containerAppFqdn : catalogCustomDomain}/'
    actionGroupId: monitoringActionGroup.outputs.resourceId
    enabled: availabilityTestsEnabled
    tags: tags
  }
}

module scanAvailabilityTest './modules/Monitor/availabilityTest.module.bicep' = {
  name: 'scanAvailabilityTest'
  scope: applicationResourceGroup
  params: {
    name: BuildResourceName('vpd-scan-home', 'webtest', targetEnv)
    displayName: 'Scan application shell'
    location: targetLocation
    applicationInsightsId: applicationInsightsScanModule.outputs.resourceId
    url: 'https://${empty(scanCustomDomain) ? containerAppScanModule.outputs.containerAppFqdn : scanCustomDomain}/'
    actionGroupId: monitoringActionGroup.outputs.resourceId
    enabled: availabilityTestsEnabled
    tags: tags
  }
}

// -----------------------------------------------------------------------
// Observability - shared performance workbook
// -----------------------------------------------------------------------

module performanceWorkbook './modules/Monitor/workbook.module.bicep' = {
  name: 'performanceWorkbook'
  scope: applicationResourceGroup
  params: {
    location: targetLocation
    displayName: 'VPD - Performance et santé'
    workspaceId: logAnalyticsWorkspaceModule.outputs.logAnalyticsWorkspaceId
    containerAppResourceIds: [
      containerAppApiModule.outputs.containerAppResourceId
      containerAppWebsiteModule.outputs.containerAppResourceId
      containerAppBackOfficeModule.outputs.containerAppResourceId
      containerAppScanModule.outputs.containerAppResourceId
      containerAppCatalogModule.outputs.containerAppResourceId
      containerAppWorkerModule.outputs.containerAppResourceId
    ]
    sqlDatabaseResourceId: existingSqlDatabase.id
    embeddingCostUsdPerMillionTokens: embeddingCostUsdPerMillionTokens
    resourceNameSuffix: targetEnvironmentShort
    tags: tags
  }
}

// -----------------------------------------------------------------------
// Data
// -----------------------------------------------------------------------

module storageAccountModule './modules/StorageAccount/storageAccount.module.bicep' = {
  name: 'storageAccount'
  scope: applicationResourceGroup
  params: {
    location: targetLocation
    name: BuildStorageAccountName('vpd', 'st', targetEnv)
    tags: tags
    sku: storageAccountSku
    containers: [
      {
        name: blobContainerLotoImages
        publicAccess: 'Blob'
      }
      {
        name: blobContainerActualityImages
        publicAccess: 'Blob'
      }
      {
        name: blobContainerEventImages
        publicAccess: 'Blob'
      }
      {
        name: blobContainerProductImages
        publicAccess: 'Blob'
      }
      {
        name: blobContainerRareBookPhotos
        publicAccess: 'Blob'
      }
      {
        name: blobContainerBookCovers
        publicAccess: 'Blob'
      }
    ]
    queues: ['book-recommendations']
  }
}

module appSecretsModule './modules/KeyVault/appSecrets.module.bicep' = {
  name: 'appSecrets'
  scope: applicationResourceGroup
  params: {
    keyVaultName: BuildResourceName('vpd', 'kv', targetEnv)
    storageAccountName: storageAccountModule.outputs.name
    sqlServerFqdn: existingSqlServer.properties.fullyQualifiedDomainName
    sqlDatabaseName: existingSqlDatabase.name
    sqlAdministratorLogin: sqlAdministratorLogin
    sqlAdministratorLoginPassword: sqlAdministratorLoginPassword
    jwtSecret: jwtSecret
    entraGraphClientSecret: entraGraphClientSecret
    acsEmailWebhookSecret: acsEmailWebhookSecret
    bookAlertsUnsubscribeSigningKey: bookAlertsUnsubscribeSigningKey
    memberCardSigningKey: memberCardSigningKey
    googleBooksApiKey: googleBooksApiKey
    isbndbApiKey: isbndbApiKey
    instagramAccessToken: instagramAccessToken
  }
  dependsOn: [
    keyVaultModule
  ]
}

// -----------------------------------------------------------------------
// Identities - one per application, so each app only gets what it needs
// -----------------------------------------------------------------------

module userAssignedIdentityApiModule './modules/UserAssignedIdentity/userAssignedIdentity.module.bicep' = {
  name: 'userAssignedIdentityApi'
  scope: applicationResourceGroup
  params: {
    location: targetLocation
    name: BuildResourceName('vpd-api', 'id', targetEnv)
    tags: tags
  }
}

module userAssignedIdentityWebsiteModule './modules/UserAssignedIdentity/userAssignedIdentity.module.bicep' = {
  name: 'userAssignedIdentityWebsite'
  scope: applicationResourceGroup
  params: {
    location: targetLocation
    name: BuildResourceName('vpd-web', 'id', targetEnv)
    tags: tags
  }
}

module userAssignedIdentityBackOfficeModule './modules/UserAssignedIdentity/userAssignedIdentity.module.bicep' = {
  name: 'userAssignedIdentityBackOffice'
  scope: applicationResourceGroup
  params: {
    location: targetLocation
    name: BuildResourceName('vpd-bo', 'id', targetEnv)
    tags: tags
  }
}

module userAssignedIdentityScanModule './modules/UserAssignedIdentity/userAssignedIdentity.module.bicep' = {
  name: 'userAssignedIdentityScan'
  scope: applicationResourceGroup
  params: {
    location: targetLocation
    name: BuildResourceName('vpd-scan', 'id', targetEnv)
    tags: tags
  }
}

module userAssignedIdentityCatalogModule './modules/UserAssignedIdentity/userAssignedIdentity.module.bicep' = {
  name: 'userAssignedIdentityCatalog'
  scope: applicationResourceGroup
  params: {
    location: targetLocation
    name: BuildResourceName('vpd-catalog', 'id', targetEnv)
    tags: tags
  }
}

module userAssignedIdentityWorkerModule './modules/UserAssignedIdentity/userAssignedIdentity.module.bicep' = {
  name: 'userAssignedIdentityWorker'
  scope: applicationResourceGroup
  params: {
    location: targetLocation
    name: BuildResourceName('vpd-worker', 'id', targetEnv)
    tags: tags
  }
}

module communicationServiceModule './modules/CommunicationService/communicationService.module.bicep' = {
  name: 'communicationService'
  scope: applicationResourceGroup
  params: {
    name: communicationServiceName
    workerPrincipalId: userAssignedIdentityWorkerModule.outputs.principalId
    roleAssignmentName: communicationServiceRoleAssignmentName
    logAnalyticsWorkspaceId: logAnalyticsWorkspaceModule.outputs.logAnalyticsWorkspaceId
    diagnosticSettingsName: 'emailOperationalLogs-${targetEnvironmentShort}'
  }
}

module workerAzureOpenAiModule './modules/AiFoundry/aiFoundry.module.bicep' = if (titleGenerationEnabled || recommendationsEnabled) {
  name: 'workerAzureOpenAiAccess'
  scope: applicationResourceGroup
  params: {
    name: titleGenerationAccountName
    workerPrincipalId: userAssignedIdentityWorkerModule.outputs.principalId
  }
}

// -----------------------------------------------------------------------
// Role assignments
// -----------------------------------------------------------------------

module containerRegistryCiRoles './modules/ContainerRegistry/containerregistry.roleassignments.module.bicep' = if (!empty(containerRegistryCiPrincipalId)) {
  name: 'containerRegistryCiRoles'
  scope: containerRegistryResourceGroup
  params: {
    name: containerRegistryName
    principalId: containerRegistryCiPrincipalId
    roles: [
      RbacRoles.containerregistry.Owner
      RbacRoles.containerregistry.AcrPush
      RbacRoles.containerregistry.AcrDelete
    ]
  }
}

module containerAppApiAcrRoles './modules/ContainerRegistry/containerregistry.roleassignments.module.bicep' = {
  name: 'containerAppApiAcrRoles'
  scope: containerRegistryResourceGroup
  params: {
    name: containerRegistryName
    principalId: userAssignedIdentityApiModule.outputs.principalId
    roles: [
      RbacRoles.containerregistry.AcrPull
    ]
  }
}

module containerAppWebsiteAcrRoles './modules/ContainerRegistry/containerregistry.roleassignments.module.bicep' = {
  name: 'containerAppWebsiteAcrRoles'
  scope: containerRegistryResourceGroup
  params: {
    name: containerRegistryName
    principalId: userAssignedIdentityWebsiteModule.outputs.principalId
    roles: [
      RbacRoles.containerregistry.AcrPull
    ]
  }
}

module containerAppBackOfficeAcrRoles './modules/ContainerRegistry/containerregistry.roleassignments.module.bicep' = {
  name: 'containerAppBackOfficeAcrRoles'
  scope: containerRegistryResourceGroup
  params: {
    name: containerRegistryName
    principalId: userAssignedIdentityBackOfficeModule.outputs.principalId
    roles: [
      RbacRoles.containerregistry.AcrPull
    ]
  }
}

module containerAppScanAcrRoles './modules/ContainerRegistry/containerregistry.roleassignments.module.bicep' = {
  name: 'containerAppScanAcrRoles'
  scope: containerRegistryResourceGroup
  params: {
    name: containerRegistryName
    principalId: userAssignedIdentityScanModule.outputs.principalId
    roles: [
      RbacRoles.containerregistry.AcrPull
    ]
  }
}

module containerAppCatalogAcrRoles './modules/ContainerRegistry/containerregistry.roleassignments.module.bicep' = {
  name: 'containerAppCatalogAcrRoles'
  scope: containerRegistryResourceGroup
  params: {
    name: containerRegistryName
    principalId: userAssignedIdentityCatalogModule.outputs.principalId
    roles: [
      RbacRoles.containerregistry.AcrPull
    ]
  }
}

module containerAppWorkerAcrRoles './modules/ContainerRegistry/containerregistry.roleassignments.module.bicep' = {
  name: 'containerAppWorkerAcrRoles'
  scope: containerRegistryResourceGroup
  params: {
    name: containerRegistryName
    principalId: userAssignedIdentityWorkerModule.outputs.principalId
    roles: [
      RbacRoles.containerregistry.AcrPull
    ]
  }
}

// The API and the worker read secrets: the front-ends carry no secretRef.
module containerAppApiKeyVaultRoles './modules/KeyVault/keyvault.roleassignments.module.bicep' = {
  name: 'containerAppApiKeyVaultRoles'
  scope: applicationResourceGroup
  params: {
    name: BuildResourceName('vpd', 'kv', targetEnv)
    principalId: userAssignedIdentityApiModule.outputs.principalId
    roles: [
      RbacRoles.keyvault['Key Vault Secrets User']
    ]
  }
  dependsOn: [
    keyVaultModule
  ]
}

module containerAppApiApplicationInsightsRoles './modules/ApplicationInsights/applicationinsights.roleassignments.module.bicep' = {
  name: 'containerAppApiApplicationInsightsRoles'
  scope: applicationResourceGroup
  params: {
    name: BuildResourceName('vpd-api', 'appi', targetEnv)
    principalId: userAssignedIdentityApiModule.outputs.principalId
    roles: [
      RbacRoles.monitor.MonitoringMetricsPublisher
    ]
  }
  dependsOn: [
    applicationInsightsApiModule
  ]
}

module containerAppWorkerKeyVaultRoles './modules/KeyVault/keyvault.roleassignments.module.bicep' = {
  name: 'containerAppWorkerKeyVaultRoles'
  scope: applicationResourceGroup
  params: {
    name: BuildResourceName('vpd', 'kv', targetEnv)
    principalId: userAssignedIdentityWorkerModule.outputs.principalId
    roles: [
      RbacRoles.keyvault['Key Vault Secrets User']
    ]
  }
  dependsOn: [
    keyVaultModule
  ]
}

module workerFunctionKeyVaultOperatorRoles './modules/KeyVault/keyvault.roleassignments.module.bicep' = {
  name: 'workerFunctionKeyVaultOperatorRoles'
  scope: applicationResourceGroup
  params: {
    name: workerFunctionKeyVaultName
    principalId: workerFunctionKeyOperatorPrincipalId
    principalType: 'User'
    roles: [
      RbacRoles.keyvault['Key Vault Secrets Officer']
    ]
  }
  dependsOn: [
    workerFunctionKeyVaultModule
  ]
}

module containerAppWorkerFunctionKeyVaultRoles './modules/KeyVault/keyvault.roleassignments.module.bicep' = {
  name: 'containerAppWorkerFunctionKeyVaultRoles'
  scope: applicationResourceGroup
  params: {
    name: workerFunctionKeyVaultName
    principalId: userAssignedIdentityWorkerModule.outputs.principalId
    roles: [
      RbacRoles.keyvault['Key Vault Secrets Officer']
    ]
  }
  dependsOn: [
    workerFunctionKeyVaultModule
  ]
}

module containerAppWorkerApplicationInsightsRoles './modules/ApplicationInsights/applicationinsights.roleassignments.module.bicep' = {
  name: 'containerAppWorkerApplicationInsightsRoles'
  scope: applicationResourceGroup
  params: {
    name: BuildResourceName('vpd-worker', 'appi', targetEnv)
    principalId: userAssignedIdentityWorkerModule.outputs.principalId
    roles: [
      RbacRoles.monitor.MonitoringMetricsPublisher
    ]
  }
  dependsOn: [
    applicationInsightsWorkerModule
  ]
}

// -----------------------------------------------------------------------
// Applications
// -----------------------------------------------------------------------

module containerAppApiModule './modules/ContainerApp/containerApp.module.bicep' = {
  name: 'containerAppApi'
  scope: applicationResourceGroup
  params: {
    location: targetLocation
    name: BuildResourceName('vpd-api', 'ca', targetEnv)
    tags: tags
    containerImage: empty(apiImage) ? placeholderImage : apiImage
    containerRuntime: containerAppApiContainerRuntime
    scaling: containerAppApiScaling
    ingress: containerAppApiIngress
    healthProbes: containerAppApiHealthProbes
    containerAppEnvironmentId: containerAppEnvironmentModule.outputs.id
    acrLoginServer: sharedContainerRegistry.properties.loginServer
    userAssignedIdentityId: userAssignedIdentityApiModule.outputs.resourceId
    keyVaultSecrets: concat([
      {
        name: 'sql-connectionstring'
        keyVaultUrl: appSecretsModule.outputs.secretUris['sql-connectionstring']
      }
      {
        name: 'storage-connectionstring'
        keyVaultUrl: appSecretsModule.outputs.secretUris['storage-connectionstring']
      }
      {
        name: 'jwt-secret'
        keyVaultUrl: appSecretsModule.outputs.secretUris['jwt-secret']
      }
      {
        name: 'entra-graph-client-secret'
        keyVaultUrl: appSecretsModule.outputs.secretUris['entra-graph-client-secret']
      }
      {
        name: 'email-bounce-webhook-secret'
        keyVaultUrl: appSecretsModule.outputs.secretUris['email-bounce-webhook-secret']
      }
      {
        name: 'book-alerts-unsubscribe-signing-key'
        keyVaultUrl: appSecretsModule.outputs.secretUris['book-alerts-unsubscribe-signing-key']
      }
      {
        name: 'member-card-signing-key'
        keyVaultUrl: appSecretsModule.outputs.secretUris['member-card-signing-key']
      }
    ], empty(googleBooksApiKey) ? [] : [{
      name: 'google-books-api-key'
      keyVaultUrl: appSecretsModule.outputs.secretUris['google-books-api-key']
    }], empty(isbndbApiKey) ? [] : [{
      name: 'isbndb-api-key'
      keyVaultUrl: appSecretsModule.outputs.secretUris['isbndb-api-key']
    }])
    envVars: concat([
      {
        name: 'ASPNETCORE_ENVIRONMENT'
        value: 'Production'
      }
      {
        name: 'ASPNETCORE_URLS'
        value: 'http://+:${containerAppApiIngress.targetPort}'
      }
      {
        name: 'Recommendations__Enabled'
        value: string(recommendationsEnabled)
      }
      {
        name: 'FairDigest__Enabled'
        value: string(fairDigestEnabled)
      }
      {
        name: 'FairDigest__Schedule'
        value: fairDigestSchedule
      }
      {
        name: 'FairDigest__DaysBefore'
        value: string(fairDigestDaysBefore)
      }
      {
        name: 'FairDigest__SendHourParis'
        value: string(fairDigestSendHourParis)
      }
      {
        name: 'FairDigest__NewsMax'
        value: string(fairDigestNewsMax)
      }
      {
        name: 'FairDigest__BackMax'
        value: string(fairDigestBackMax)
      }
      {
        name: 'FairDigest__BackMinCount'
        value: string(fairDigestBackMinCount)
      }
      {
        name: 'FairDigest__SoldOutMinSales'
        value: string(fairDigestSoldOutMinSales)
      }
      {
        name: 'FairDigest__TopSellersCount'
        value: string(fairDigestTopSellersCount)
      }
      {
        name: 'Isbndb__RequestsPerSecond'
        value: '1'
      }
      {
        name: 'Isbndb__CatchUpSchedule'
        value: '0 30 2 * * *'
      }
      {
        name: 'ConnectionStrings__ProjectDatabase'
        secretRef: 'sql-connectionstring'
      }
      {
        name: 'ConnectionStrings__AzureBlobStorageConnectionString'
        secretRef: 'storage-connectionstring'
      }
      {
        name: 'JwtSettings__Secret'
        secretRef: 'jwt-secret'
      }
      {
        name: 'EmailBounceWebhook__SharedSecret'
        secretRef: 'email-bounce-webhook-secret'
      }
      {
        name: 'BookAlerts__Unsubscribe__SigningKey'
        secretRef: 'book-alerts-unsubscribe-signing-key'
      }
      {
        name: 'MemberCards__SigningKey'
        secretRef: 'member-card-signing-key'
      }
      {
        name: 'BookAlerts__Unsubscribe__AccountUrl'
        value: bookAlertsEmailUnsubscribeUrl
      }
      {
        name: 'JwtSettings__Issuer'
        value: jwtIssuer
      }
      {
        name: 'JwtSettings__Audience'
        value: jwtAudience
      }
      {
        name: 'JwtSettings__ExpiryMinutes'
        value: string(jwtExpiryMinutes)
      }
      {
        name: 'AzureAd__Instance'
        value: entraAuthority
      }
      {
        // Azure deployments always validate Entra tokens; Keycloak is local Aspire infrastructure only.
        name: 'Authentication__Provider'
        value: 'Entra'
      }
      {
        name: 'AzureAd__TenantId'
        value: entraTenantId
      }
      {
        name: 'AzureAd__ClientId'
        value: entraApiClientId
      }
      {
        // Entra v2 access tokens carry the API application ID in `aud`.
        // The `api://<id>/access_as_user` form is the delegated scope, not
        // the audience used by the token issued for this API.
        name: 'AzureAd__Audience'
        value: entraApiClientId
      }
      {
        name: 'EntraGraph__TenantId'
        value: entraTenantId
      }
      {
        name: 'EntraGraph__TenantDomain'
        value: entraTenantDomain
      }
      {
        name: 'EntraGraph__ApiClientId'
        value: entraApiClientId
      }
      {
        name: 'EntraGraph__ClientId'
        value: entraGraphClientId
      }
      {
        name: 'EntraGraph__ClientSecret'
        secretRef: 'entra-graph-client-secret'
      }
      {
        name: 'BlobSettings__ContainerName'
        value: blobContainerLotoImages
      }
      {
        name: 'BlobSettings__ContainerActualityImagesName'
        value: blobContainerActualityImages
      }
      {
        name: 'BlobSettings__BlobContainerEventImagesClient'
        value: blobContainerEventImages
      }
      {
        name: 'BlobSettings__BlobContainerProductsImagesClient'
        value: blobContainerProductImages
      }
      {
        name: 'BlobSettings__BlobContainerRareBookPhotosClient'
        value: blobContainerRareBookPhotos
      }
      {
        name: 'BlobSettings__BlobContainerBookCoversClient'
        value: blobContainerBookCovers
      }
      {
        name: 'APPLICATIONINSIGHTS_CONNECTION_STRING'
        value: applicationInsightsApiModule.outputs.connectionString
      }
      {
        name: 'OTEL_SERVICE_NAME'
        value: 'vpd-api'
      }
      {
        name: 'AZURE_CLIENT_ID'
        value: userAssignedIdentityApiModule.outputs.clientId
      }
    ], empty(googleBooksApiKey) ? [] : [
      // The Google Books key is optional. Do not create a dangling Container App
      // secret reference when the deployment intentionally uses quota-less mode.
      {
        name: 'Bibliographic__GoogleBooksApiKey'
        secretRef: 'google-books-api-key'
      }
    ], empty(isbndbApiKey) ? [] : [
      {
        name: 'Isbndb__ApiKey'
        secretRef: 'isbndb-api-key'
      }
    ], corsEnvVars)
  }
  dependsOn: [
    containerAppApiAcrRoles
    containerAppApiKeyVaultRoles
  ]
}

module containerAppWebsiteModule './modules/ContainerApp/containerApp.module.bicep' = {
  name: 'containerAppWebsite'
  scope: applicationResourceGroup
  params: {
    location: targetLocation
    name: BuildResourceName('vpd-web', 'ca', targetEnv)
    tags: tags
    containerImage: empty(websiteImage) ? placeholderImage : websiteImage
    containerRuntime: containerAppWebsiteContainerRuntime
    scaling: containerAppWebsiteScaling
    ingress: containerAppWebsiteIngress
    // Bind only certificates already issued in this new environment. This lets
    // the parallel apps start before OVH DNS is switched for domain validation.
    customDomains: concat(
      !empty(websiteCustomDomain) && !empty(websiteCustomDomainCertificateName) ? [{
        name: websiteCustomDomain
        bindingType: 'SniEnabled'
        certificateId: !empty(cloudflareOriginCertificateName)
          ? containerAppEnvironmentModule.outputs.cloudflareOriginCertificateId
          : containerAppEnvironmentModule.outputs.managedCertificateIds[indexOf(managedCertificateNames, websiteCustomDomainCertificateName)]
      }] : [],
      !empty(websiteWwwCustomDomain) && !empty(websiteWwwCustomDomainCertificateName) ? [{
        name: websiteWwwCustomDomain
        bindingType: 'SniEnabled'
        certificateId: !empty(cloudflareOriginCertificateName)
          ? containerAppEnvironmentModule.outputs.cloudflareOriginCertificateId
          : containerAppEnvironmentModule.outputs.managedCertificateIds[indexOf(managedCertificateNames, websiteWwwCustomDomainCertificateName)]
      }] : []
    )
    healthProbes: containerAppWebsiteHealthProbes
    containerAppEnvironmentId: containerAppEnvironmentModule.outputs.id
    acrLoginServer: sharedContainerRegistry.properties.loginServer
    userAssignedIdentityId: userAssignedIdentityWebsiteModule.outputs.resourceId
    envVars: [
      {
        name: 'NODE_ENV'
        value: 'production'
      }
      {
        name: 'PORT'
        value: string(containerAppWebsiteIngress.targetPort)
      }
      // The Angular bundle is built with its api_url baked in by the application
      // pipeline; this one is read by the SSR server process.
      {
        name: 'APPLICATIONINSIGHTS_CONNECTION_STRING'
        value: applicationInsightsWebsiteModule.outputs.connectionString
      }
    ]
  }
  dependsOn: [
    containerAppWebsiteAcrRoles
  ]
}

module containerAppBackOfficeModule './modules/ContainerApp/containerApp.module.bicep' = {
  name: 'containerAppBackOffice'
  scope: applicationResourceGroup
  params: {
    location: targetLocation
    name: BuildResourceName('vpd-bo', 'ca', targetEnv)
    tags: tags
    containerImage: empty(backOfficeImage) ? placeholderImage : backOfficeImage
    containerRuntime: containerAppBackOfficeContainerRuntime
    scaling: containerAppBackOfficeScaling
    ingress: containerAppBackOfficeIngress
    customDomains: !empty(backOfficeCustomDomain) && !empty(backOfficeCustomDomainCertificateName) ? [{
      name: backOfficeCustomDomain
      bindingType: 'SniEnabled'
      certificateId: !empty(cloudflareOriginCertificateName)
        ? containerAppEnvironmentModule.outputs.cloudflareOriginCertificateId
        : containerAppEnvironmentModule.outputs.managedCertificateIds[indexOf(managedCertificateNames, backOfficeCustomDomainCertificateName)]
    }] : []
    healthProbes: containerAppBackOfficeHealthProbes
    containerAppEnvironmentId: containerAppEnvironmentModule.outputs.id
    acrLoginServer: sharedContainerRegistry.properties.loginServer
    userAssignedIdentityId: userAssignedIdentityBackOfficeModule.outputs.resourceId
    envVars: [
      // The BackOffice image is static content served by nginx: this value is
      // exposed for tooling only, the browser SDK is wired in at build time.
      {
        name: 'APPLICATIONINSIGHTS_CONNECTION_STRING'
        value: applicationInsightsBackOfficeModule.outputs.connectionString
      }
    ]
  }
  dependsOn: [
    containerAppBackOfficeAcrRoles
  ]
}

module containerAppScanModule './modules/ContainerApp/containerApp.module.bicep' = {
  name: 'containerAppScan'
  scope: applicationResourceGroup
  params: {
    location: targetLocation
    name: BuildResourceName('vpd-scan', 'ca', targetEnv)
    tags: tags
    containerImage: empty(scanImage) ? placeholderImage : scanImage
    containerRuntime: containerAppScanContainerRuntime
    scaling: containerAppScanScaling
    ingress: containerAppScanIngress
    customDomains: !empty(scanCustomDomain) && !empty(scanCustomDomainCertificateName) ? [
      {
        name: scanCustomDomain
        bindingType: 'SniEnabled'
        certificateId: !empty(cloudflareOriginCertificateName)
          ? containerAppEnvironmentModule.outputs.cloudflareOriginCertificateId
          : containerAppEnvironmentModule.outputs.managedCertificateIds[indexOf(managedCertificateNames, scanCustomDomainCertificateName)]
      }
    ] : []
    healthProbes: containerAppScanHealthProbes
    containerAppEnvironmentId: containerAppEnvironmentModule.outputs.id
    acrLoginServer: sharedContainerRegistry.properties.loginServer
    userAssignedIdentityId: userAssignedIdentityScanModule.outputs.resourceId
    envVars: [
      // API_URL and the public host are compiled into the Angular bundle by
      // the Scan application pipeline. This value is still exposed for
      // runtime diagnostics and follows the same observability contract as
      // the other frontends.
      {
        name: 'APPLICATIONINSIGHTS_CONNECTION_STRING'
        value: applicationInsightsScanModule.outputs.connectionString
      }
    ]
  }
  dependsOn: [
    containerAppScanAcrRoles
  ]
}

module containerAppCatalogModule './modules/ContainerApp/containerApp.module.bicep' = {
  name: 'containerAppCatalog'
  scope: applicationResourceGroup
  params: {
    location: targetLocation
    name: BuildResourceName('vpd-catalog', 'ca', targetEnv)
    tags: tags
    containerImage: empty(catalogImage) ? placeholderImage : catalogImage
    containerRuntime: containerAppCatalogContainerRuntime
    scaling: containerAppCatalogScaling
    ingress: containerAppCatalogIngress
    healthProbes: containerAppCatalogHealthProbes
    customDomains: !empty(catalogCustomDomain) && !empty(catalogCustomDomainCertificateName) ? [
      {
        name: catalogCustomDomain
        bindingType: 'SniEnabled'
        certificateId: !empty(cloudflareOriginCertificateName)
          ? containerAppEnvironmentModule.outputs.cloudflareOriginCertificateId
          : containerAppEnvironmentModule.outputs.managedCertificateIds[indexOf(managedCertificateNames, catalogCustomDomainCertificateName)]
      }
    ] : []
    containerAppEnvironmentId: containerAppEnvironmentModule.outputs.id
    acrLoginServer: sharedContainerRegistry.properties.loginServer
    userAssignedIdentityId: userAssignedIdentityCatalogModule.outputs.resourceId
    envVars: [
      // Catalog pages are public and carry no secrets. This connection string
      // is read only by the Node SSR process (instrumentation.mjs); it is never
      // shipped to the browser, so public pages stay tracker-free (ENF-14).
      {
        name: 'APPLICATIONINSIGHTS_CONNECTION_STRING'
        value: applicationInsightsCatalogModule.outputs.connectionString
      }
      {
        name: 'OTEL_SERVICE_NAME'
        value: 'vpd-catalog'
      }
    ]
  }
  dependsOn: [
    containerAppCatalogAcrRoles
  ]
}

module containerAppWorkerModule './modules/ContainerApp/functionContainerApp.module.bicep' = {
  name: 'containerAppWorker'
  scope: applicationResourceGroup
  params: {
    location: targetLocation
    name: BuildResourceName('vpd-worker', 'ca', targetEnv)
    tags: tags
    containerImage: empty(workerImage) ? placeholderImage : workerImage
    containerRuntime: containerAppWorkerContainerRuntime
    scaling: containerAppWorkerScaling
    ingress: containerAppWorkerIngress
    containerAppEnvironmentId: containerAppEnvironmentModule.outputs.id
    acrLoginServer: sharedContainerRegistry.properties.loginServer
    userAssignedIdentityId: userAssignedIdentityWorkerModule.outputs.resourceId
    keyVaultSecrets: concat([
      {
        name: 'sql-connectionstring'
        keyVaultUrl: appSecretsModule.outputs.secretUris['sql-connectionstring']
      }
      {
        name: 'storage-connectionstring'
        keyVaultUrl: appSecretsModule.outputs.secretUris['storage-connectionstring']
      }
      {
        name: 'entra-graph-client-secret'
        keyVaultUrl: appSecretsModule.outputs.secretUris['entra-graph-client-secret']
      }
      {
        name: 'book-alerts-unsubscribe-signing-key'
        keyVaultUrl: appSecretsModule.outputs.secretUris['book-alerts-unsubscribe-signing-key']
      }
    ], empty(googleBooksApiKey) ? [] : [{
      name: 'google-books-api-key'
      keyVaultUrl: appSecretsModule.outputs.secretUris['google-books-api-key']
    }], empty(isbndbApiKey) ? [] : [{
      name: 'isbndb-api-key'
      keyVaultUrl: appSecretsModule.outputs.secretUris['isbndb-api-key']
    }], empty(instagramAccessToken) ? [] : [{
      name: 'instagram-access-token'
      keyVaultUrl: appSecretsModule.outputs.secretUris['instagram-access-token']
    }])
    envVars: concat([
      {
        name: 'ASPNETCORE_ENVIRONMENT'
        value: 'Production'
      }
      {
        name: 'FUNCTIONS_WORKER_RUNTIME'
        value: 'dotnet-isolated'
      }
      {
        name: 'FUNCTIONS_EXTENSION_VERSION'
        value: '~4'
      }
      {
        name: 'Recommendations__Enabled'
        value: string(recommendationsEnabled)
      }
      {
        name: 'Recommendations__RecoveryEnabled'
        value: string(recommendationsRecoveryEnabled)
      }
      {
        name: 'FairDigest__Enabled'
        value: string(fairDigestEnabled)
      }
      {
        name: 'FairDigest__Schedule'
        value: fairDigestSchedule
      }
      {
        name: 'FairDigest__DaysBefore'
        value: string(fairDigestDaysBefore)
      }
      {
        name: 'FairDigest__SendHourParis'
        value: string(fairDigestSendHourParis)
      }
      {
        name: 'FairDigest__NewsMax'
        value: string(fairDigestNewsMax)
      }
      {
        name: 'FairDigest__BackMax'
        value: string(fairDigestBackMax)
      }
      {
        name: 'FairDigest__BackMinCount'
        value: string(fairDigestBackMinCount)
      }
      {
        name: 'FairDigest__SoldOutMinSales'
        value: string(fairDigestSoldOutMinSales)
      }
      {
        name: 'FairDigest__TopSellersCount'
        value: string(fairDigestTopSellersCount)
      }
      {
        name: 'Isbndb__RequestsPerSecond'
        value: '1'
      }
      {
        name: 'Isbndb__CatchUpSchedule'
        value: '0 30 2 * * *'
      }
      {
        name: 'FUNCTIONS_WORKER_RUNTIME_VERSION'
        value: '10.0'
      }
      {
        name: 'AzureWebJobsScriptRoot'
        value: '/home/site/wwwroot'
      }
      {
        name: 'AzureFunctionsJobHost__Logging__Console__IsEnabled'
        value: 'true'
      }
      {
        name: 'SocialImport__Schedule'
        value: socialImportSchedule
      }
      {
        name: 'SocialImport__GraphApiVersion'
        value: socialImportGraphApiVersion
      }
      {
        name: 'SocialImport__UserId'
        value: socialImportUserId
      }
      {
        name: 'SocialImport__MaxPostsPerRun'
        value: string(socialImportMaxPostsPerRun)
      }
      {
        name: 'AzureWebJobsStorage'
        secretRef: 'storage-connectionstring'
      }
      {
        name: 'AzureWebJobsSecretStorageType'
        value: 'keyvault'
      }
      {
        name: 'AzureWebJobsSecretStorageKeyVaultUri'
        value: workerFunctionKeyVaultUri
      }
      {
        name: 'AzureWebJobsSecretStorageKeyVaultClientId'
        value: userAssignedIdentityWorkerModule.outputs.clientId
      }
      {
        name: 'ConnectionStrings__ProjectDatabase'
        secretRef: 'sql-connectionstring'
      }
      {
        name: 'ConnectionStrings__AzureBlobStorageConnectionString'
        secretRef: 'storage-connectionstring'
      }
      {
        name: 'BlobSettings__ContainerName'
        value: blobContainerLotoImages
      }
      {
        name: 'BlobSettings__ContainerActualityImagesName'
        value: blobContainerActualityImages
      }
      {
        name: 'BlobSettings__BlobContainerEventImagesClient'
        value: blobContainerEventImages
      }
      {
        name: 'BlobSettings__BlobContainerProductsImagesClient'
        value: blobContainerProductImages
      }
      {
        name: 'BlobSettings__BlobContainerRareBookPhotosClient'
        value: blobContainerRareBookPhotos
      }
      {
        name: 'BlobSettings__BlobContainerBookCoversClient'
        value: blobContainerBookCovers
      }
      {
        name: 'EntraGraph__TenantId'
        value: entraTenantId
      }
      {
        name: 'EntraGraph__TenantDomain'
        value: entraTenantDomain
      }
      {
        name: 'EntraGraph__ApiClientId'
        value: entraApiClientId
      }
      {
        name: 'EntraGraph__ClientId'
        value: entraGraphClientId
      }
      {
        name: 'EntraGraph__ClientSecret'
        secretRef: 'entra-graph-client-secret'
      }
      {
        name: 'APPLICATIONINSIGHTS_CONNECTION_STRING'
        value: applicationInsightsWorkerModule.outputs.connectionString
      }
      {
        name: 'OTEL_SERVICE_NAME'
        value: 'vpd-worker'
      }
      {
        name: 'AZURE_CLIENT_ID'
        value: userAssignedIdentityWorkerModule.outputs.clientId
      }
      {
        name: 'BookAlerts__Email__Enabled'
        value: string(bookAlertsEmailEnabled)
      }
      {
        name: 'BookAlerts__Email__Endpoint'
        value: communicationServiceEndpoint
      }
      {
        name: 'BookAlerts__Email__MailFrom'
        value: bookAlertsEmailFrom
      }
      {
        name: 'BookAlerts__Email__ManagedIdentityClientId'
        value: userAssignedIdentityWorkerModule.outputs.clientId
      }
      {
        name: 'BookAlerts__Unsubscribe__SigningKey'
        secretRef: 'book-alerts-unsubscribe-signing-key'
      }
      {
        name: 'BookAlerts__Unsubscribe__Endpoint'
        value: bookAlertsUnsubscribeEndpoint
      }
      {
        name: 'BookAlerts__Email__AssociationName'
        value: bookAlertsEmailAssociationName
      }
      {
        name: 'BookAlerts__Email__LogoUrl'
        value: bookAlertsEmailLogoUrl
      }
      {
        name: 'BookAlerts__Email__UnsubscribeUrl'
        value: bookAlertsEmailUnsubscribeUrl
      }
    ], empty(socialImportFloorDate) ? [] : [
      {
        name: 'SocialImport__ImportFloorDate'
        value: socialImportFloorDate
      }
    ], empty(socialImportAccessTokenIssuedAt) ? [] : [
      {
        name: 'SocialImport__AccessTokenIssuedAt'
        value: socialImportAccessTokenIssuedAt
      }
    ], empty(googleBooksApiKey) ? [] : [
      // The Google Books key is optional. Do not create a dangling Container App
      // secret reference when the deployment intentionally uses quota-less mode.
      {
        name: 'Bibliographic__GoogleBooksApiKey'
        secretRef: 'google-books-api-key'
      }
    ], empty(isbndbApiKey) ? [] : [
      {
        name: 'Isbndb__ApiKey'
        secretRef: 'isbndb-api-key'
      }
    ], empty(instagramAccessToken) ? [] : [
      {
        name: 'SocialImport__AccessToken'
        secretRef: 'instagram-access-token'
      }
    ], titleGenerationEnabled ? [
      {
        name: 'TitleGeneration__Endpoint'
        value: workerAzureOpenAiModule!.outputs.endpoint
      }
      {
        name: 'TitleGeneration__DeploymentName'
        value: titleGenerationDeploymentName
      }
    ] : [], recommendationsEnabled ? [
      {
        name: 'Recommendations__Endpoint'
        value: workerAzureOpenAiModule!.outputs.endpoint
      }
      {
        name: 'Recommendations__EmbeddingDeploymentName'
        value: recommendationsEmbeddingDeploymentName
      }
      {
        name: 'Recommendations__EmbeddingModelVersion'
        value: recommendationsEmbeddingModelVersion
      }
    ] : [])
  }
  dependsOn: [
    containerAppWorkerAcrRoles
    containerAppWorkerKeyVaultRoles
    containerAppWorkerFunctionKeyVaultRoles
    containerAppWorkerApplicationInsightsRoles
  ]
}

module webhookReadinessModule './modules/DeploymentScript/webhookReadiness.module.bicep' = if (bookAlertsEmailEnabled) {
  name: 'acsEmailWebhookReadiness'
  scope: applicationResourceGroup
  params: {
    name: BuildResourceName('vpd', 'acs-webhook-ready', targetEnv)
    location: targetLocation
    endpointUrl: 'https://${containerAppApiModule.outputs.containerAppFqdn}/integrations/acs/email-delivery-reports'
    webhookHeaderName: communicationEmailWebhookHeaderName
    webhookSecret: acsEmailWebhookSecret
    forceUpdateTag: deployment().name
    tags: tags
  }
}

module communicationEmailEventSubscriptionModule './modules/EventGrid/communicationEmailEventSubscription.module.bicep' = if (bookAlertsEmailEnabled) {
  name: 'communicationEmailEventSubscription'
  scope: applicationResourceGroup
  params: {
    name: communicationEmailEventSubscriptionName
    communicationServiceName: communicationServiceName
    endpointUrl: 'https://${containerAppApiModule.outputs.containerAppFqdn}/integrations/acs/email-delivery-reports'
    webhookHeaderName: communicationEmailWebhookHeaderName
    webhookSecret: acsEmailWebhookSecret
  }
  dependsOn: [
    communicationServiceModule
    webhookReadinessModule
  ]
}

// -----------------------------------------------------------------------
// Outputs - consumed by the application pipelines
// -----------------------------------------------------------------------

output resourceGroupName string = applicationResourceGroup.name
output containerRegistryName string = containerRegistryName
output containerRegistryLoginServer string = sharedContainerRegistry.properties.loginServer

output apiContainerAppName string = BuildResourceName('vpd-api', 'ca', targetEnv)
output websiteContainerAppName string = BuildResourceName('vpd-web', 'ca', targetEnv)
output backOfficeContainerAppName string = BuildResourceName('vpd-bo', 'ca', targetEnv)
output scanContainerAppName string = BuildResourceName('vpd-scan', 'ca', targetEnv)
output catalogContainerAppName string = BuildResourceName('vpd-catalog', 'ca', targetEnv)
output workerContainerAppName string = BuildResourceName('vpd-worker', 'ca', targetEnv)
output workerFunctionKeyVaultName string = BuildResourceName('vpd-worker-fn', 'kv', targetEnv)

output apiUrl string = 'https://${containerAppApiModule.outputs.containerAppFqdn}'
output websiteUrl string = 'https://${containerAppWebsiteModule.outputs.containerAppFqdn}'
output backOfficeUrl string = 'https://${containerAppBackOfficeModule.outputs.containerAppFqdn}'
output scanUrl string = 'https://${containerAppScanModule.outputs.containerAppFqdn}'
output catalogUrl string = 'https://${containerAppCatalogModule.outputs.containerAppFqdn}'
output workerUrl string = 'https://${containerAppWorkerModule.outputs.containerAppFqdn}'

output sqlServerName string = existingSqlServer.name
output sqlServerFqdn string = existingSqlServer.properties.fullyQualifiedDomainName
output sqlDatabaseName string = existingSqlDatabase.name
output storageAccountName string = storageAccountModule.outputs.name
output keyVaultName string = BuildResourceName('vpd', 'kv', targetEnv)
output communicationEmailServiceName string = communicationEmailModule.outputs.name
output communicationEmailSendingDomain string = communicationEmailModule.outputs.sendingDomain
output communicationServiceName string = communicationServiceName
output communicationEmailEventSubscriptionName string = communicationEmailEventSubscriptionName
