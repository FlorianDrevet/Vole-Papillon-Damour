#!/usr/bin/env pwsh
#Requires -Version 7.4

<#
.SYNOPSIS
    Creates proposed decision pages from a JSON evidence plan.
.DESCRIPTION
    The seeder is intentionally conservative: it creates only proposed pages,
    writes only below LLM-Memory through write-update.ps1, and never updates
    the index or promotes a page to accepted.
.PARAMETER RepoRoot
    Target repository root.
.PARAMETER PlanPath
    JSON seed plan containing an entries array.
.PARAMETER CheckOnly
    Validate the generated pages without writing them.
#>

[CmdletBinding()]
param(
    [Parameter(Mandatory = $false)]
    [ValidateNotNullOrEmpty()]
    [string]$RepoRoot = (Get-Location).Path,

    [Parameter(Mandatory = $true)]
    [ValidateNotNullOrEmpty()]
    [string]$PlanPath,

    [Parameter(Mandatory = $false)]
    [switch]$CheckOnly
)

$ErrorActionPreference = 'Stop'

function ConvertTo-YamlQuote {
    param([Parameter(Mandatory = $true)][AllowEmptyString()][string]$Value)

    return "'" + $Value.Replace("'", "''") + "'"
}

function Get-PlanValue {
    param(
        [Parameter(Mandatory = $true)][object]$Entry,
        [Parameter(Mandatory = $true)][string]$Name
    )

    $property = $Entry.PSObject.Properties[$Name]
    if ($null -eq $property) {
        return $null
    }

    return $property.Value
}

function ConvertTo-MemoryPage {
    param([Parameter(Mandatory = $true)][object]$Entry)

    $id = [string](Get-PlanValue -Entry $Entry -Name 'id')
    $title = [string](Get-PlanValue -Entry $Entry -Name 'title')
    $description = [string](Get-PlanValue -Entry $Entry -Name 'description')
    $owner = [string](Get-PlanValue -Entry $Entry -Name 'owner')
    $type = [string](Get-PlanValue -Entry $Entry -Name 'type')
    $summary = [string](Get-PlanValue -Entry $Entry -Name 'summary')
    $uncertainty = [string](Get-PlanValue -Entry $Entry -Name 'uncertainty')
    $scope = @((Get-PlanValue -Entry $Entry -Name 'scope'))
    $sources = @((Get-PlanValue -Entry $Entry -Name 'sources'))
    $related = @((Get-PlanValue -Entry $Entry -Name 'related'))
    $deciders = @((Get-PlanValue -Entry $Entry -Name 'deciders'))
    $supersedes = @((Get-PlanValue -Entry $Entry -Name 'supersedes'))
    $origin = Get-PlanValue -Entry $Entry -Name 'origin'

    if ($id -notmatch '^ADR-[A-Za-z0-9-]+$') {
        throw "Seed entry has an invalid ADR ID: $id"
    }

    if ($type -notin @('decision', 'component', 'architecture', 'runbook', 'glossary')) {
        throw "Seed entry '$id' has an unsupported type: $type"
    }

    if ([string]::IsNullOrWhiteSpace($title) -or
        [string]::IsNullOrWhiteSpace($description) -or
        [string]::IsNullOrWhiteSpace($owner) -or
        $scope.Count -eq 0 -or
        $sources.Count -eq 0) {
        throw "Seed entry '$id' must provide title, description, owner, scope and sources"
    }

    $lines = [System.Collections.Generic.List[string]]::new()
    $lines.Add('---')
    $lines.Add("title: $(ConvertTo-YamlQuote -Value $title)")
    $lines.Add("description: $(ConvertTo-YamlQuote -Value $description)")
    $lines.Add("id: $id")
    $lines.Add("type: $type")
    $lines.Add('status: proposed')
    $lines.Add("owner: $(ConvertTo-YamlQuote -Value $owner)")
    if ($deciders.Count -eq 0) {
        $lines.Add('deciders: []')
    } else {
        $lines.Add('deciders:')
        foreach ($decider in $deciders) {
            $lines.Add("  - $(ConvertTo-YamlQuote -Value ([string]$decider))")
        }
    }
    if ($null -eq $origin -or [string]::IsNullOrWhiteSpace([string]$origin)) {
        $origin = 'project'
    }
    if ($origin -is [System.Management.Automation.PSCustomObject]) {
        $module = [string](Get-PlanValue -Entry $origin -Name 'module')
        $version = [string](Get-PlanValue -Entry $origin -Name 'version')
        $variant = [string](Get-PlanValue -Entry $origin -Name 'variant')
        if ([string]::IsNullOrWhiteSpace($module) -or [string]::IsNullOrWhiteSpace($version)) {
            throw "Seed entry '$id' has an invalid module origin"
        }
        $originValue = "{ module: $(ConvertTo-YamlQuote -Value $module), version: $(ConvertTo-YamlQuote -Value $version)"
        if ($variant) {
            $originValue += ", variant: $(ConvertTo-YamlQuote -Value $variant)"
        }
        $lines.Add("origin: $originValue }")
    } elseif ([string]$origin -in @('project', 'hors-catalogue')) {
        $lines.Add("origin: $origin")
    } else {
        throw "Seed entry '$id' has an unsupported origin"
    }
    if ($supersedes.Count -eq 0) {
        $lines.Add('supersedes: []')
    } else {
        $lines.Add('supersedes:')
        foreach ($supersededId in $supersedes) {
            if ([string]$supersededId -notmatch '^ADR-[A-Za-z0-9-]+$') {
                throw "Seed entry '$id' has an invalid superseded ADR ID: $supersededId"
            }
            $lines.Add("  - $supersededId")
        }
    }
    $lines.Add("lastVerified: $(Get-Date -Format 'yyyy-MM-dd')")
    $lines.Add('scope:')
    foreach ($path in $scope) {
        $lines.Add("  - $(ConvertTo-YamlQuote -Value ([string]$path))")
    }
    $lines.Add('enforcement: advisory')
    $lines.Add('sources:')
    foreach ($source in $sources) {
        if ($source.path) {
            $lines.Add("  - path: $(ConvertTo-YamlQuote -Value ([string]$source.path))")
        } elseif ($source.ref) {
            $kind = if ($source.kind) { [string]$source.kind } else { 'external' }
            $lines.Add("  - kind: $(ConvertTo-YamlQuote -Value $kind)")
            $lines.Add("    ref: $(ConvertTo-YamlQuote -Value ([string]$source.ref))")
        } else {
            throw "Seed entry '$id' contains a source without path or ref"
        }

        $sourceStatus = if ($source.status) { [string]$source.status } else { 'candidate' }
        $lines.Add("    status: $(ConvertTo-YamlQuote -Value $sourceStatus)")
    }
    $lines.Add('related:')
    foreach ($link in $related) {
        $lines.Add("  - $(ConvertTo-YamlQuote -Value ([string]$link))")
    }
    $lines.Add('guards: []')
    $lines.Add('---')
    $lines.Add('')
    $lines.Add('## Proposal')
    $lines.Add('')
    $lines.Add($summary)
    if (-not [string]::IsNullOrWhiteSpace($uncertainty)) {
        $lines.Add('')
        $lines.Add('## Uncertainty')
        $lines.Add('')
        $lines.Add($uncertainty)
    }
    $lines.Add('')
    $lines.Add('> [!WARNING]')
    $lines.Add('> This page was generated by the seed workflow and requires human verification.')

    return ($lines -join [Environment]::NewLine)
}

$repositoryRoot = [IO.Path]::GetFullPath($RepoRoot)
$planFullPath = [IO.Path]::GetFullPath((Join-Path $repositoryRoot $PlanPath))
if (-not (Test-Path -LiteralPath $planFullPath -PathType Leaf)) {
    throw "Seed plan does not exist: $planFullPath"
}

$plan = Get-Content -LiteralPath $planFullPath -Raw | ConvertFrom-Json
$entries = @($plan.entries)
if ($entries.Count -eq 0) {
    throw 'Seed plan must contain at least one entry'
}

$ids = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
$writer = Join-Path $repositoryRoot 'scripts/project-memory/write-update.ps1'
foreach ($entry in $entries) {
    $id = [string](Get-PlanValue -Entry $entry -Name 'id')
    if (-not $ids.Add($id)) {
        throw "Duplicate seed ID: $id"
    }

    $page = ConvertTo-MemoryPage -Entry $entry
    $encoded = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($page))
    $arguments = @(
        '-NoProfile', '-File', $writer,
        '-RepoRoot', $repositoryRoot,
        '-Destination', "decisions/$id.md",
        '-ContentBase64', $encoded
    )
    if ($CheckOnly) {
        $arguments += '-CheckOnly'
    }

    & pwsh @arguments
    if ($LASTEXITCODE -ne 0) {
        throw "Seed entry failed: $id"
    }
}

if (-not $CheckOnly) {
    & pwsh -NoProfile -File (Join-Path $repositoryRoot 'scripts/project-memory/lint.ps1') `
        -RepoRoot $repositoryRoot
    if ($LASTEXITCODE -ne 0) {
        throw 'Seed pages were written, but lint failed'
    }
}

Write-Host "Seed plan processed: $($entries.Count) proposed entr$(if ($entries.Count -eq 1) { 'y' } else { 'ies' })." -ForegroundColor Green
