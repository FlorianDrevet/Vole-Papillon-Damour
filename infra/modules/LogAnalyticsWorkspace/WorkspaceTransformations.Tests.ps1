BeforeAll {
    $repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '../../..')).Path
    $tempDirectory = Join-Path $PSScriptRoot '.workspace-transform-test'
    $templatePath = Join-Path $tempDirectory 'main.json'
    New-Item -ItemType Directory -Path $tempDirectory -Force | Out-Null

    $buildOutput = & az bicep build `
        --file (Join-Path $repoRoot 'infra/main.bicep') `
        --outfile $templatePath 2>&1
    if ($LASTEXITCODE -ne 0) {
        throw "az bicep build failed: $($buildOutput -join [Environment]::NewLine)"
    }

    $script:armTemplate = Get-Content -Path $templatePath -Raw | ConvertFrom-Json -AsHashtable
    function Get-ArmResources {
        param(
            [hashtable] $Template,
            [System.Collections.Generic.List[object]] $Results
        )

        if ($null -eq $Template.resources) {
            return
        }

        $entries = if ($Template.resources -is [System.Collections.IDictionary]) {
            @($Template.resources.GetEnumerator() | ForEach-Object {
                [pscustomobject]@{ SymbolicName = $_.Key; Resource = $_.Value }
            })
        } else {
            @($Template.resources | ForEach-Object {
                [pscustomobject]@{ SymbolicName = $_.name; Resource = $_ }
            })
        }

        foreach ($entry in $entries) {
            $resource = $entry.Resource
            if ($resource -is [System.Collections.IDictionary]) {
                $resource['__symbolicName'] = $entry.SymbolicName
            }
            $Results.Add($resource)
            if ($resource.properties.template) {
                Get-ArmResources -Template $resource.properties.template -Results $Results
            }
        }
    }

    # Compiled as [if(parameters('filtersEnabled'), '<kql>', 'source')], quotes doubled.
    function Get-EnabledTransform {
        param([string] $Expression)

        $match = [regex]::Match($Expression, "^\[if\(parameters\('filtersEnabled'\), '(.+)', 'source'\)\]$")
        return $match.Groups[1].Value.Replace("''", "'")
    }

    $script:armResources = [System.Collections.Generic.List[object]]::new()
    Get-ArmResources -Template $script:armTemplate -Results $script:armResources
    $script:expectedTransforms = @{
        'Microsoft-Table-AppMetrics' = "source | where Name startswith 'vpd.'"
        'Microsoft-Table-AppPerformanceCounters' = 'source | where false'
        'Microsoft-Table-AppRequests' = "source | where Success == false or DurationMs >= 1000 or not(Url endswith '/health' or Url endswith '/health/live')"
        'Microsoft-Table-AppDependencies' = "source | where DependencyType !~ 'SQL' or AppRoleName !contains 'vpd-api' or Success == false or DurationMs >= 500 or substring(OperationId, 0, 1) in ('0', '1', '2', '3') | extend ItemCount = iif(DependencyType =~ 'SQL' and AppRoleName contains 'vpd-api' and Success == true and DurationMs < 500, toint(ItemCount * 4), ItemCount)"
        'Microsoft-Table-ContainerAppConsoleLogs' = "source | where not(Log startswith 'MS_DURABLE_FUNCTION_EVENTS_LOGS' and Log contains '""Level"":5,') or Log contains '""Success"":false' or Log contains '""Success"":""false""'"
    }
}

AfterAll {
    Remove-Item -Path (Join-Path $PSScriptRoot '.workspace-transform-test') -Recurse -Force -ErrorAction SilentlyContinue
}

Describe 'Workspace transformations ARM template' {
    It 'creates one WorkspaceTransforms DCR with one Log Analytics destination and no sources' {
        $rules = @($script:armResources | Where-Object { $_.type -ieq 'Microsoft.Insights/dataCollectionRules' })

        $rules | Should -HaveCount 1
        $rules[0].kind | Should -BeExactly 'WorkspaceTransforms'
        @($rules[0].properties.destinations.logAnalytics) | Should -HaveCount 1
        @($rules[0].properties.dataSources.Keys) | Should -HaveCount 0

        $workspaceModule = $script:armTemplate.resources['logAnalyticsWorkspaceModule']
        $dcrModule = $workspaceModule.properties.template.resources['workspaceTransformations']
        $dcrModule.properties.parameters.name.value | Should -BeExactly "[format('{0}-transforms', parameters('name'))]"
        $dcrModule.properties.parameters.location.value | Should -BeExactly "[parameters('location')]"
        $dcrModule.properties.parameters.tags.value | Should -BeExactly "[parameters('tags')]"
    }

    It 'keeps exactly the five planned streams and exact single-line KQL' {
        $rules = @($script:armResources | Where-Object { $_.type -ieq 'Microsoft.Insights/dataCollectionRules' })
        $rules | Should -HaveCount 1
        $flows = @($rules[0].properties.dataFlows)
        $flows | Should -HaveCount 5

        $actualTransforms = @{}
        foreach ($flow in $flows) {
            @($flow.streams) | Should -HaveCount 1
            $stream = [string] $flow.streams[0]
            $script:expectedTransforms.ContainsKey($stream) | Should -BeTrue
            $kql = Get-EnabledTransform -Expression $flow.transformKql
            $kql | Should -Match '^source\b'
            $kql | Should -Not -Match '[\r\n]'
            $actualTransforms[$stream] = $kql
        }

        @($actualTransforms.Keys | Sort-Object) | Should -Be @($script:expectedTransforms.Keys | Sort-Object)
        foreach ($stream in $script:expectedTransforms.Keys) {
            $actualTransforms[$stream] | Should -BeExactly $script:expectedTransforms[$stream]
        }
    }

    It 'passes every table through unchanged when the filters are switched off' {
        $rules = @($script:armResources | Where-Object { $_.type -ieq 'Microsoft.Insights/dataCollectionRules' })

        foreach ($flow in @($rules[0].properties.dataFlows)) {
            $flow.transformKql | Should -Match "^\[if\(parameters\('filtersEnabled'\), '.+', 'source'\)\]$"
        }
    }

    It 'links the final workspace and preserves its current SKU, retention, and quota' {
        $workspaces = @($script:armResources | Where-Object {
            $_.type -ieq 'Microsoft.OperationalInsights/workspaces' -and
            [string] $_.properties -match 'defaultDataCollectionRuleResourceId'
        })

        $workspaces | Should -HaveCount 1
        [string] $workspaces[0].properties | Should -Match 'parameters\(''workspaceProperties''\)'
        [string] $workspaces[0].properties | Should -Match 'defaultDataCollectionRuleResourceId'

        $workspaceModule = $script:armTemplate.resources['logAnalyticsWorkspaceModule']
        $workspaceProperties = $workspaceModule.properties.template.variables.workspaceProperties
        $workspaceModule.properties.template.resources['logAnalyticsWorkspace'].properties |
            Should -BeExactly "[variables('workspaceProperties')]"
        $link = $workspaceModule.properties.template.resources['workspaceTransformationLink'].properties.parameters
        $link.name.value | Should -BeExactly "[parameters('name')]"
        $link.workspaceProperties.value | Should -BeExactly "[variables('workspaceProperties')]"
        $link.dataCollectionRuleResourceId.value | Should -Match "reference\('workspaceTransformations'\)\.outputs\.id\.value"
        $workspaceProperties.sku.name | Should -BeExactly "[parameters('sku')]"
        $workspaceProperties.retentionInDays | Should -BeExactly "[parameters('retentionInDays')]"
        $workspaceProperties.workspaceCapping.dailyQuotaGb | Should -BeExactly "[parameters('dailyQuotaGb')]"
        $workspaceModule.properties.template.parameters.sku.defaultValue | Should -BeExactly 'PerGB2018'
        $workspaceModule.properties.template.parameters.retentionInDays.defaultValue | Should -Be 30
        $workspaceModule.properties.template.parameters.dailyQuotaGb.defaultValue | Should -Be -1
    }

    It 'enables only the five transformed tables without adding columns' {
        $workspaceModule = $script:armTemplate.resources['logAnalyticsWorkspaceModule']
        $tableNames = @($workspaceModule.properties.template.variables.workspaceTransformTableNames | Sort-Object)
        $expectedTableNames = @('AppDependencies', 'AppMetrics', 'AppPerformanceCounters', 'AppRequests', 'ContainerAppConsoleLogs' | Sort-Object)
        $transformTables = $workspaceModule.properties.template.resources['workspaceTransformTables']
        $otherTables = $workspaceModule.properties.template.resources['sevenDayLogTables']

        $tableNames | Should -Be $expectedTableNames
        $transformTables.copy.count | Should -BeExactly "[length(variables('workspaceTransformTableNames'))]"
        @($transformTables.properties.schema.Keys) | Should -HaveCount 1
        @($transformTables.properties.schema.Keys) | Should -Contain 'name'
        $transformTables.properties.schema.name | Should -BeExactly "[variables('workspaceTransformTableNames')[copyIndex()]]"
        $transformTables.properties.retentionInDays | Should -Be 7
        $transformTables.properties.totalRetentionInDays | Should -Be 7
        @($otherTables.properties.Keys) | Should -Not -Contain 'schema'
    }

    It 'orders table updates before the DCR and the DCR before the workspace link' {
        $deployments = @($script:armResources | Where-Object { $_.type -ieq 'Microsoft.Resources/deployments' })
        $dcrDeployment = @($deployments | Where-Object { $_.__symbolicName -eq 'workspaceTransformations' })
        $linkDeployment = @($deployments | Where-Object { $_.__symbolicName -eq 'workspaceTransformationLink' })

        $dcrDeployment | Should -HaveCount 1
        $linkDeployment | Should -HaveCount 1
        $dcrDeployment[0].dependsOn | Should -Contain 'workspaceTransformTables'
        $linkDeployment[0].dependsOn | Should -Contain 'workspaceTransformations'
        $linkDeployment[0].dependsOn | Should -Contain 'sevenDayLogTables'
    }

    It 'keeps BackOffice and Scan at one minimum and two maximum replicas in compiled dev parameters' {
        $fakeEnvironment = @{
            ACS_EMAIL_WEBHOOK_SECRET = 'fake-secret'
            BOOK_ALERTS_UNSUBSCRIBE_SIGNING_KEY = 'fake-signing-key'
            MEMBER_CARD_SIGNING_KEY = 'fake-signing-key'
            ENTRA_GRAPH_CLIENT_ID = '00000000-0000-0000-0000-000000000001'
            ENTRA_GRAPH_CLIENT_SECRET = 'fake-client-secret'
            SQL_ADMIN_PASSWORD = 'FakePassw0rd!'
            JWT_SECRET = 'fake-jwt-signing-key'
        }
        $previousEnvironment = @{}
        foreach ($name in $fakeEnvironment.Keys) {
            $previousEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
            [Environment]::SetEnvironmentVariable($name, $fakeEnvironment[$name], 'Process')
        }

        try {
            $parametersPath = Join-Path $tempDirectory 'main.dev.parameters.json'
            $parameterFile = Join-Path $repoRoot 'infra/parameters/main.dev.bicepparam'
            $buildOutput = & az bicep build-params --file $parameterFile --outfile $parametersPath 2>&1
            if ($LASTEXITCODE -ne 0) {
                throw "az bicep build-params failed: $($buildOutput -join [Environment]::NewLine)"
            }

            $parameters = Get-Content -Path $parametersPath -Raw | ConvertFrom-Json -AsHashtable
            foreach ($name in @('containerAppBackOfficeScaling', 'containerAppScanScaling')) {
                $scaling = $parameters.parameters[$name].value
                $scaling.minReplicas | Should -Be 1
                $scaling.maxReplicas | Should -Be 2
                @($scaling.Keys) | Should -Not -Contain 'cooldownPeriodSeconds'
            }
        }
        finally {
            foreach ($name in $previousEnvironment.Keys) {
                [Environment]::SetEnvironmentVariable($name, $previousEnvironment[$name], 'Process')
            }
        }
    }
}
