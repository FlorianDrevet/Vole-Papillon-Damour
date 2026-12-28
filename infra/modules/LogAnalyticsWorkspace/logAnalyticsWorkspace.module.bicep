// =======================================================================
// Log Analytics Workspace Module
// -----------------------------------------------------------------------
// Module: logAnalyticsWorkspace.module.bicep
// Description: Deploys an Azure Log Analytics Workspace resource
// See: https://learn.microsoft.com/en-us/azure/templates/microsoft.operationalinsights/workspaces
// =======================================================================

import { SkuName } from './types.bicep'

@description('Azure region for the Log Analytics workspace')
param location string

@description('Name of the Log Analytics workspace')
param name string

@description('SKU of the Log Analytics workspace')
param sku SkuName = 'PerGB2018'

@description('Number of days to retain data')
param retentionInDays int = 30

// These tables contain the billable application telemetry and Container Apps
// logs currently written to this workspace. The Usage and AzureActivity tables
// keep their Azure-managed 90-day minimum and are intentionally not overridden.
var sevenDayLogTableNames = [
  'AppAvailabilityResults'
  'AppBrowserTimings'
  'AppExceptions'
  'AppEvents'
  'AppPageViews'
  'AppSystemEvents'
  'AppTraces'
  'ContainerAppHTTPLogs'
  'ContainerAppSystemLogs'
]

var workspaceTransformTableNames = [
  'AppMetrics'
  'AppPerformanceCounters'
  'AppRequests'
  'AppDependencies'
  'ContainerAppConsoleLogs'
]

@description('Daily ingestion quota in GB (-1 for unlimited)')
param dailyQuotaGb int = -1

@description('Whether ingestion filters drop low-value telemetry. False stores everything again.')
param ingestionFiltersEnabled bool = true

@description('Resource tags')
param tags object = {}

var workspaceProperties = {
  sku: {
    name: sku
  }
  retentionInDays: retentionInDays
  workspaceCapping: {
    dailyQuotaGb: dailyQuotaGb
  }
}

resource logAnalyticsWorkspace 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: name
  location: location
  tags: tags
  properties: workspaceProperties
}

resource sevenDayLogTables 'Microsoft.OperationalInsights/workspaces/tables@2022-10-01' = [for tableName in sevenDayLogTableNames: {
  parent: logAnalyticsWorkspace
  name: tableName
  properties: {
    retentionInDays: 7
    totalRetentionInDays: 7
  }
}]

resource workspaceTransformTables 'Microsoft.OperationalInsights/workspaces/tables@2022-10-01' = [for tableName in workspaceTransformTableNames: {
  parent: logAnalyticsWorkspace
  name: tableName
  properties: {
    retentionInDays: 7
    totalRetentionInDays: 7
    schema: {
      name: tableName
    }
  }
}]

module workspaceTransformations './workspaceTransformations.module.bicep' = {
  name: 'workspaceTransformations'
  params: {
    location: location
    name: '${name}-transforms'
    tags: tags
    workspaceResourceId: logAnalyticsWorkspace.id
    filtersEnabled: ingestionFiltersEnabled
  }
  dependsOn: [
    workspaceTransformTables
  ]
}

// The first deployment pass creates the workspace without a link; this second pass links
// the DCR after it exists. Transformations can take up to 60 minutes to apply.
module workspaceTransformationLink './workspaceTransformationLink.module.bicep' = {
  name: 'workspaceTransformationLink'
  params: {
    location: location
    name: name
    tags: tags
    workspaceProperties: workspaceProperties
    dataCollectionRuleResourceId: workspaceTransformations.outputs.id
  }
  // Every table update must finish before the workspace is written again.
  dependsOn: [
    sevenDayLogTables
  ]
}

output logAnalyticsWorkspaceId string = logAnalyticsWorkspace.id
