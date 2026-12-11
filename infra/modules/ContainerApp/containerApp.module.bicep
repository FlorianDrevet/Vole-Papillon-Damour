// =======================================================================
// Container App Module
// -----------------------------------------------------------------------
// Module: containerApp.module.bicep
// Description: Deploys an Azure Container App resource
// See: https://learn.microsoft.com/en-us/azure/templates/microsoft.app/containerapps
// =======================================================================

import { ContainerRuntimeConfig, ScalingConfig, IngressConfig, HealthProbeConfig, EnvVar, KeyVaultSecretRef, CustomDomainConfig } from './types.bicep'

@description('Azure region for the Container App')
param location string

@description('Name of the Container App')
param name string

@description('Resource ID of the Container App Environment')
param containerAppEnvironmentId string

@description('Container image (overridden by app pipeline after first deploy)')
param containerImage string = 'mcr.microsoft.com/azuredocs/containerapps-helloworld:latest'

@description('Container runtime configuration')
param containerRuntime ContainerRuntimeConfig

@description('Scaling configuration')
param scaling ScalingConfig

@description('Ingress configuration')
param ingress IngressConfig

@description('Health probe configuration')
param healthProbes HealthProbeConfig

@description('ACR login server (e.g. myregistry.azurecr.io)')
param acrLoginServer string

@description('Resource ID of the User Assigned Identity for ACR pull')
param userAssignedIdentityId string

@description('Environment variables for the container')
param envVars EnvVar[] = []

@description('Secrets backed by Key Vault, made available to envVars via secretRef. Resolved using the Container App\'s user-assigned identity.')
param keyVaultSecrets KeyVaultSecretRef[] = []

@description('Custom hostnames and their certificate bindings')
param customDomains CustomDomainConfig[] = []

@description('Resource tags')
param tags object = {}

resource containerApp 'Microsoft.App/containerApps@2025-07-01' = {
  name: name
  location: location
  tags: tags
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: {
      '${userAssignedIdentityId}': {}
    }
  }
  properties: {
    managedEnvironmentId: containerAppEnvironmentId
    configuration: {
      registries: [
        {
          server: acrLoginServer
          identity: userAssignedIdentityId
        }
      ]
      secrets: [for s in keyVaultSecrets: {
        name: s.name
        keyVaultUrl: s.keyVaultUrl
        identity: userAssignedIdentityId
      }]
      ingress: ingress.enabled ? {
        external: ingress.external
        targetPort: ingress.targetPort
        transport: ingress.transportMethod
        allowInsecure: false
        customDomains: customDomains
      } : null
    }
    template: {
      containers: [
        {
          name: name
          image: containerImage
          resources: {
            cpu: json(containerRuntime.cpuCores)
            memory: containerRuntime.memoryGi
          }
          probes: union(
            !empty(healthProbes.readiness.path) && healthProbes.readiness.port > 0 ? [
              union(
                {
                  type: 'Readiness'
                  httpGet: {
                    path: healthProbes.readiness.path
                    port: healthProbes.readiness.port
                  }
                },
                union(
                  healthProbes.readiness.?initialDelaySeconds != null ? { initialDelaySeconds: healthProbes.readiness.?initialDelaySeconds } : {},
                  union(
                    healthProbes.readiness.?periodSeconds != null ? { periodSeconds: healthProbes.readiness.?periodSeconds } : {},
                    union(
                      healthProbes.readiness.?timeoutSeconds != null ? { timeoutSeconds: healthProbes.readiness.?timeoutSeconds } : {},
                      healthProbes.readiness.?failureThreshold != null ? { failureThreshold: healthProbes.readiness.?failureThreshold } : {}
                    )
                  )
                )
              )
            ] : [],
            !empty(healthProbes.liveness.path) && healthProbes.liveness.port > 0 ? [
              union(
                {
                  type: 'Liveness'
                  httpGet: {
                    path: healthProbes.liveness.path
                    port: healthProbes.liveness.port
                  }
                },
                union(
                  healthProbes.liveness.?initialDelaySeconds != null ? { initialDelaySeconds: healthProbes.liveness.?initialDelaySeconds } : {},
                  union(
                    healthProbes.liveness.?periodSeconds != null ? { periodSeconds: healthProbes.liveness.?periodSeconds } : {},
                    union(
                      healthProbes.liveness.?timeoutSeconds != null ? { timeoutSeconds: healthProbes.liveness.?timeoutSeconds } : {},
                      healthProbes.liveness.?failureThreshold != null ? { failureThreshold: healthProbes.liveness.?failureThreshold } : {}
                    )
                  )
                )
              )
            ] : [],
            !empty(healthProbes.startup.path) && healthProbes.startup.port > 0 ? [
              union(
                {
                  type: 'Startup'
                  httpGet: {
                    path: healthProbes.startup.path
                    port: healthProbes.startup.port
                  }
                },
                union(
                  healthProbes.startup.?initialDelaySeconds != null ? { initialDelaySeconds: healthProbes.startup.?initialDelaySeconds } : {},
                  union(
                    healthProbes.startup.?periodSeconds != null ? { periodSeconds: healthProbes.startup.?periodSeconds } : {},
                    union(
                      healthProbes.startup.?timeoutSeconds != null ? { timeoutSeconds: healthProbes.startup.?timeoutSeconds } : {},
                      healthProbes.startup.?failureThreshold != null ? { failureThreshold: healthProbes.startup.?failureThreshold } : {}
                    )
                  )
                )
              )
            ] : []
          )
          env: envVars
        }
      ]
      scale: union(
        {
          minReplicas: scaling.minReplicas
          maxReplicas: scaling.maxReplicas
        },
        scaling.?cooldownPeriodSeconds != null ? {
          cooldownPeriod: scaling.?cooldownPeriodSeconds
        } : {}
      )
    }
  }
}


// Output the fully qualified domain name (FQDN) of the Container App
output containerAppFqdn string = containerApp.properties.configuration.ingress.fqdn
output containerAppResourceId string = containerApp.id
