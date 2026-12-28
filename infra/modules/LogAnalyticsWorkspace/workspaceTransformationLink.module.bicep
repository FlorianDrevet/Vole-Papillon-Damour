@description('Azure region for the Log Analytics workspace')
param location string

@description('Name of the Log Analytics workspace')
param name string

@description('Resource tags')
param tags object = {}

@description('Current Log Analytics workspace properties')
param workspaceProperties object

@description('Resource ID of the workspace transformation rule')
param dataCollectionRuleResourceId string

resource linkedLogAnalyticsWorkspace 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: name
  location: location
  tags: tags
  properties: union(workspaceProperties, {
    defaultDataCollectionRuleResourceId: dataCollectionRuleResourceId
  })
}
