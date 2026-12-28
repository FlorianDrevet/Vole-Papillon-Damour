@description('Azure region for the workspace transformation rule')
param location string

@description('Name of the workspace transformation rule')
param name string

@description('Resource tags')
param tags object = {}

@description('Resource ID of the destination Log Analytics workspace')
param workspaceResourceId string

@description('False replaces every filter with a pass-through, which is the supported rollback')
param filtersEnabled bool = true

resource workspaceTransformations 'Microsoft.Insights/dataCollectionRules@2023-03-11' = {
  name: name
  location: location
  kind: 'WorkspaceTransforms'
  tags: tags
  properties: {
    dataSources: {}
    destinations: {
      logAnalytics: [
        {
          name: 'workspace'
          workspaceResourceId: workspaceResourceId
        }
      ]
    }
    dataFlows: [
      {
        streams: ['Microsoft-Table-AppMetrics']
        destinations: ['workspace']
        transformKql: filtersEnabled ? 'source | where Name startswith \'vpd.\'' : 'source'
      }
      {
        streams: ['Microsoft-Table-AppPerformanceCounters']
        destinations: ['workspace']
        transformKql: filtersEnabled ? '''source | where false''' : 'source'
      }
      {
        streams: ['Microsoft-Table-AppRequests']
        destinations: ['workspace']
        transformKql: filtersEnabled ? '''source | where Success == false or DurationMs >= 1000 or not(Url endswith '/health' or Url endswith '/health/live')''' : 'source'
      }
      {
        streams: ['Microsoft-Table-AppDependencies']
        destinations: ['workspace']
        transformKql: filtersEnabled ? '''source | where DependencyType !~ 'SQL' or AppRoleName !contains 'vpd-api' or Success == false or DurationMs >= 500 or substring(OperationId, 0, 1) in ('0', '1', '2', '3') | extend ItemCount = iif(DependencyType =~ 'SQL' and AppRoleName contains 'vpd-api' and Success == true and DurationMs < 500, toint(ItemCount * 4), ItemCount)''' : 'source'
      }
      {
        streams: ['Microsoft-Table-ContainerAppConsoleLogs']
        destinations: ['workspace']
        transformKql: filtersEnabled ? 'source | where not(Log startswith \'MS_DURABLE_FUNCTION_EVENTS_LOGS\' and Log contains \'"Level":5,\') or Log contains \'"Success":false\' or Log contains \'"Success":"false"\'' : 'source'
      }
    ]
  }
}

output id string = workspaceTransformations.id
