@description('Azure region for the workspace transformation rule')
param location string

@description('Name of the workspace transformation rule')
param name string

@description('Resource tags')
param tags object = {}

@description('Resource ID of the destination Log Analytics workspace')
param workspaceResourceId string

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
        transformKql: 'source | where Name startswith \'vpd.\''
      }
      {
        streams: ['Microsoft-Table-AppPerformanceCounters']
        destinations: ['workspace']
        transformKql: '''source | where false'''
      }
      {
        streams: ['Microsoft-Table-AppRequests']
        destinations: ['workspace']
        transformKql: '''source | where Success == false or DurationMs >= 1000 or not(Url endswith '/health' or Url endswith '/health/live')'''
      }
      {
        streams: ['Microsoft-Table-AppDependencies']
        destinations: ['workspace']
        transformKql: '''source | where DependencyType !~ 'SQL' or AppRoleName !contains 'vpd-api' or Success == false or DurationMs >= 500 or substring(OperationId, 0, 1) in ('0', '1', '2', '3') | extend ItemCount = iif(DependencyType =~ 'SQL' and AppRoleName contains 'vpd-api' and Success == true and DurationMs < 500, toint(ItemCount * 4), ItemCount)'''
      }
      {
        streams: ['Microsoft-Table-ContainerAppConsoleLogs']
        destinations: ['workspace']
        transformKql: 'source | where not(Log startswith \'MS_DURABLE_FUNCTION_EVENTS_LOGS\' and Log contains \'"Level":5,\') or Log contains \'"Success":false\' or Log contains \'"Success":"false"\''
      }
    ]
  }
}

output id string = workspaceTransformations.id
