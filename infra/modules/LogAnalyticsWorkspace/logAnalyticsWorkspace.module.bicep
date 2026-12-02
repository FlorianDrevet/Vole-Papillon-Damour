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
  'AppDependencies'
  'AppExceptions'
  'AppEvents'
  'AppMetrics'
  'AppPageViews'
  'AppPerformanceCounters'
  'AppRequests'
  'AppSystemEvents'
  'AppTraces'
  'ContainerAppConsoleLogs'
  'ContainerAppHTTPLogs'
  'ContainerAppSystemLogs'
]

@description('Daily ingestion quota in GB (-1 for unlimited)')
param dailyQuotaGb int = -1

@description('Resource tags')
param tags object = {}

resource logAnalyticsWorkspace 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: name
  location: location
  tags: tags
  properties: {
    sku: {
      name: sku
    }
    retentionInDays: retentionInDays
    workspaceCapping: {
      dailyQuotaGb: dailyQuotaGb
    }
  }
}

resource sevenDayLogTables 'Microsoft.OperationalInsights/workspaces/tables@2022-10-01' = [for tableName in sevenDayLogTableNames: {
  parent: logAnalyticsWorkspace
  name: tableName
  properties: {
    retentionInDays: 7
    totalRetentionInDays: 7
  }
}]

output logAnalyticsWorkspaceId string = logAnalyticsWorkspace.id
