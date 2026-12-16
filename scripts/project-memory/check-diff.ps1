#!/usr/bin/env pwsh
# Copyright (c) 2026 Microsoft Corporation. All rights reserved.
# SPDX-License-Identifier: MIT
#Requires -Version 7.4

<#
.SYNOPSIS
    Validates project memory and checks changed paths against accepted decisions.
.DESCRIPTION
    Runs a dependency-free validation of the limited YAML front matter used by
    project-memory decision pages. Preflight and diff modes report applicable
    decisions and deterministic guards. Validate mode checks the memory tree.
    The parser supports simple inline and block scalar front matter values.
.PARAMETER RepoRoot
    Repository root. Defaults to the current directory.
.PARAMETER Mode
    Preflight or Diff checks changed paths; Validate checks memory metadata only.
.PARAMETER DecisionRoot
    Optional validation-root override, relative to RepoRoot unless absolute.
    When omitted, all roots in manifest.yml validatedRoots are checked.
.PARAMETER MemoryRoot
    Project memory directory, relative to RepoRoot unless absolute. Defaults to
    LLM-Memory.
.PARAMETER Paths
    Explicit repository-relative paths to check. When omitted, Git changes are used.
.PARAMETER BaseRef
    Git ref used as the left side of a three-dot diff against HEAD.
.PARAMETER OutputPath
    Optional path for the machine-readable JSON result.
.EXAMPLE
    ./check-diff.ps1 -RepoRoot . -Mode Preflight
.EXAMPLE
    ./check-diff.ps1 -RepoRoot . -Mode Diff -BaseRef origin/dev -OutputPath memory-preflight.json
.NOTES
    The script uses only PowerShell 7.4 and Git. Exit codes: 0 clean or
    warning-only, 1 invalid memory, 2 blocking guard conflict, 3 execution error.
#>

[CmdletBinding()]
param(
    [Parameter(Mandatory = $false)]
    [ValidateNotNullOrEmpty()]
    [string]$RepoRoot = (Get-Location).Path,

    [Parameter(Mandatory = $false)]
    [ValidateSet('Preflight', 'Diff', 'Validate')]
    [string]$Mode = 'Preflight',

    [Parameter(Mandatory = $false)]
    [string]$DecisionRoot,

    [Parameter(Mandatory = $false)]
    [string]$MemoryRoot = 'LLM-Memory',

    [Parameter(Mandatory = $false)]
    [string[]]$Paths,

    [Parameter(Mandatory = $false)]
    [string]$BaseRef,

    [Parameter(Mandatory = $false)]
    [string]$OutputPath
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'source-fingerprints.ps1')

#region Path helpers

function ConvertTo-RepoPath {
    [OutputType([string])]
    param(
        [Parameter(Mandatory = $true)]
        [AllowEmptyString()]
        [string]$Path
    )

    $normalized = $Path.Trim().Replace('\', '/')
    while ($normalized.StartsWith('./', [StringComparison]::Ordinal)) {
        $normalized = $normalized.Substring(2)
    }

    return $normalized.TrimStart('/')
}

function Resolve-RepositoryPath {
    [OutputType([string])]
    param(
        [Parameter(Mandatory = $true)]
        [string]$Path
    )

    if ([IO.Path]::IsPathRooted($Path)) {
        return [IO.Path]::GetFullPath($Path)
    }

    return [IO.Path]::GetFullPath((Join-Path $script:RepositoryRoot $Path))
}

function Test-PathUnderRepository {
    [OutputType([bool])]
    param(
        [Parameter(Mandatory = $true)]
        [string]$FullPath
    )

    $rootWithSeparator = $script:RepositoryRoot.TrimEnd([IO.Path]::DirectorySeparatorChar, [IO.Path]::AltDirectorySeparatorChar) +
        [IO.Path]::DirectorySeparatorChar

    return $FullPath.StartsWith($rootWithSeparator, [StringComparison]::OrdinalIgnoreCase) -or
        $FullPath.Equals($script:RepositoryRoot, [StringComparison]::OrdinalIgnoreCase)
}

function Get-RelativeRepositoryPath {
    [OutputType([string])]
    param(
        [Parameter(Mandatory = $true)]
        [string]$FullPath
    )

    $resolvedPath = [IO.Path]::GetFullPath($FullPath)
    if (-not (Test-PathUnderRepository -FullPath $resolvedPath)) {
        throw "Path must stay inside the repository: $FullPath"
    }
    return [IO.Path]::GetRelativePath($script:RepositoryRoot, $resolvedPath).Replace('\', '/')
}

function Get-MemoryMarkdownFiles {
    [OutputType([System.IO.FileInfo[]])]
    param(
        [Parameter(Mandatory = $true)]
        [string]$Root
    )

    $allowedPattern = '^(README|index|log)\.md$|^(decisions|components|architecture|runbooks|glossary)/'
    $rootRelativePath = ConvertTo-RepoPath -Path (Get-RelativeRepositoryPath -FullPath $Root)
    $files = @(Get-ChildItem -LiteralPath $Root -Recurse -File -Filter '*.md' -ErrorAction Stop)
    return @($files | Where-Object {
        $relativePath = Get-RelativeRepositoryPath -FullPath $_.FullName
        if (-not $relativePath.StartsWith("$rootRelativePath/", [StringComparison]::OrdinalIgnoreCase)) {
            return $false
        }

        $memoryPath = $relativePath.Substring($rootRelativePath.Length + 1)
        return $memoryPath -match $allowedPattern
    })
}

#endregion Path helpers

#region Git and parsing helpers

function Invoke-GitText {
    [OutputType([string[]])]
    param(
        [Parameter(Mandatory = $true)]
        [string[]]$Arguments
    )

    $output = @(& git -C $script:RepositoryRoot @Arguments 2>&1)
    if ($LASTEXITCODE -ne 0) {
        throw "Git command failed: git $($Arguments -join ' ')`n$($output -join [Environment]::NewLine)"
    }

    return @($output | ForEach-Object { $_.ToString() })
}

function Add-StatusPaths {
    param(
        [Parameter(Mandatory = $true)]
        [AllowEmptyCollection()]
        [System.Collections.Generic.HashSet[string]]$PathSet,

        [Parameter(Mandatory = $true)]
        [string[]]$Arguments
    )

    foreach ($line in (Invoke-GitText -Arguments $Arguments)) {
        if ([string]::IsNullOrWhiteSpace($line)) {
            continue
        }

        $parts = $line -split "`t"
        if ($parts.Count -ge 3 -and ($parts[0] -match '^[RC]')) {
            [void]$PathSet.Add((ConvertTo-RepoPath -Path $parts[1]))
            [void]$PathSet.Add((ConvertTo-RepoPath -Path $parts[2]))
            continue
        }

        if ($parts.Count -ge 2) {
            [void]$PathSet.Add((ConvertTo-RepoPath -Path $parts[1]))
        }
    }
}

function Get-ChangedRepositoryPaths {
    [OutputType([string[]])]
    param(
        [Parameter(Mandatory = $false)]
        [string[]]$ExplicitPaths,

        [Parameter(Mandatory = $false)]
        [string]$DiffBase
    )

    $pathSet = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)

    if ($ExplicitPaths -and $ExplicitPaths.Count -gt 0) {
        foreach ($path in $ExplicitPaths) {
            if (-not [string]::IsNullOrWhiteSpace($path)) {
                [void]$pathSet.Add((ConvertTo-RepoPath -Path $path))
            }
        }

        return @($pathSet | Sort-Object)
    }

    if ($DiffBase) {
        Add-StatusPaths -PathSet $pathSet -Arguments @('diff', '--name-status', '-M', "$DiffBase...HEAD")
        return @($pathSet | Sort-Object)
    }

    Add-StatusPaths -PathSet $pathSet -Arguments @('diff', '--name-status', '-M')
    Add-StatusPaths -PathSet $pathSet -Arguments @('diff', '--cached', '--name-status', '-M')

    foreach ($path in (Invoke-GitText -Arguments @('ls-files', '--others', '--exclude-standard'))) {
        if (-not [string]::IsNullOrWhiteSpace($path)) {
            [void]$pathSet.Add((ConvertTo-RepoPath -Path $path))
        }
    }

    return @($pathSet | Sort-Object)
}

function ConvertFrom-SimpleYamlScalar {
    [OutputType([object])]
    param(
        [Parameter(Mandatory = $true)]
        [AllowEmptyString()]
        [string]$Value
    )

    $value = $Value.Trim()
    if ($value -eq '[]') {
        return ,@()
    }

    if ($value.StartsWith('[') -and $value.EndsWith(']')) {
        $inner = $value.Substring(1, $value.Length - 2).Trim()
        $items = if ([string]::IsNullOrWhiteSpace($inner)) {
            @()
        } else {
            @($inner -split ',' | ForEach-Object { ConvertFrom-SimpleYamlScalar -Value $_ })
        }
        return ,$items
    }

    if ($value -match '^null$') {
        return $null
    }

    if ($value -match '^(true|false)$') {
        return [bool]::Parse($value)
    }

    if ($value.StartsWith('{') -and $value.EndsWith('}')) {
        $mapping = [ordered]@{}
        $inner = $value.Substring(1, $value.Length - 2).Trim()
        foreach ($entry in ($inner -split ',')) {
            if ([string]::IsNullOrWhiteSpace($entry)) {
                continue
            }

            $separator = $entry.IndexOf(':')
            if ($separator -lt 1) {
                continue
            }

            $key = $entry.Substring(0, $separator).Trim()
            $scalar = $entry.Substring($separator + 1).Trim()
            $mapping[$key] = ConvertFrom-SimpleYamlScalar -Value $scalar
        }

        return $mapping
    }

    if ($value.Length -ge 2 -and (($value.StartsWith('"') -and $value.EndsWith('"')) -or
            ($value.StartsWith("'") -and $value.EndsWith("'")))) {
        return $value.Substring(1, $value.Length - 2)
    }

    return $value
}

function Get-MapValue {
    param(
        [Parameter(Mandatory = $true)]
        [System.Collections.IDictionary]$Map,

        [Parameter(Mandatory = $true)]
        [string]$Key
    )

    if ($Map.Contains($Key)) {
        $value = $Map[$Key]
        if ($value -is [System.Collections.IList] -and $value.Count -eq 0) {
            return ,$value
        }
        return $value
    }

    return $null
}

function Read-DecisionFrontMatter {
    [OutputType([object])]
    param(
        [Parameter(Mandatory = $true)]
        [System.IO.FileInfo]$File
    )

    $lines = @(Get-Content -LiteralPath $File.FullName -ErrorAction Stop)
    $errors = [System.Collections.Generic.List[string]]::new()
    $data = [ordered]@{}

    if ($lines.Count -eq 0 -or $lines[0].Trim() -ne '---') {
        $errors.Add('front matter must start with ---')
        return [pscustomobject]@{
            File = Get-RelativeRepositoryPath -FullPath $File.FullName
            Data = $data
            Errors = @($errors)
        }
    }

    $end = -1
    for ($index = 1; $index -lt $lines.Count; $index++) {
        if ($lines[$index].Trim() -eq '---') {
            $end = $index
            break
        }
    }

    if ($end -lt 0) {
        $errors.Add('front matter has no closing ---')
        return [pscustomobject]@{
            File = Get-RelativeRepositoryPath -FullPath $File.FullName
            Data = $data
            Errors = @($errors)
        }
    }

    $section = $null
    $currentObject = $null
    $nestedObject = $null

    for ($index = 1; $index -lt $end; $index++) {
        $line = $lines[$index]
        if ([string]::IsNullOrWhiteSpace($line) -or $line.TrimStart().StartsWith('#')) {
            continue
        }

        $indent = $line.Length - $line.TrimStart().Length
        $trimmed = $line.Trim()

        if ($indent -eq 0 -and $line -match '^(?<key>[A-Za-z][A-Za-z0-9_-]*):(?:\s*(?<value>.*))?$') {
            $key = $Matches.key
            $value = if ($null -eq $Matches.value) { '' } else { $Matches.value }
            $section = $null
            $currentObject = $null
            $nestedObject = $null

            if ([string]::IsNullOrWhiteSpace($value)) {
                $data[$key] = [System.Collections.ArrayList]::new()
                $section = $key
            } elseif ($value -match '^[|>][+-]?$') {
                $blockLines = [System.Collections.Generic.List[string]]::new()
                $blockIndent = $null
                $nextIndex = $index + 1
                while ($nextIndex -lt $end) {
                    $blockLine = $lines[$nextIndex]
                    $blockLineIndent = $blockLine.Length - $blockLine.TrimStart().Length
                    if (-not [string]::IsNullOrWhiteSpace($blockLine) -and $blockLineIndent -eq 0) {
                        break
                    }

                    if (-not [string]::IsNullOrWhiteSpace($blockLine)) {
                        if ($null -eq $blockIndent) {
                            $blockIndent = $blockLineIndent
                        } elseif ($blockLineIndent -lt $blockIndent) {
                            break
                        }
                    }

                    if ($null -eq $blockIndent -or [string]::IsNullOrWhiteSpace($blockLine)) {
                        [void]$blockLines.Add('')
                    } else {
                        [void]$blockLines.Add($blockLine.Substring([Math]::Min($blockIndent, $blockLine.Length)))
                    }

                    $nextIndex++
                }

                $data[$key] = if ($value.StartsWith('>')) {
                    ($blockLines -join ' ').Trim()
                } else {
                    ($blockLines -join "`n").TrimEnd()
                }
                $index = $nextIndex - 1
            } else {
                $data[$key] = ConvertFrom-SimpleYamlScalar -Value $value
            }

            continue
        }

        if ($indent -eq 2 -and $trimmed -match '^-?\s*(?<key>[A-Za-z][A-Za-z0-9_-]*):(?:\s*(?<value>.*))?$' -and
            $section -in @('sources', 'guards')) {
            $currentObject = [ordered]@{}
            $nestedObject = $null
            $itemKey = $Matches.key
            $itemValue = if ($null -eq $Matches.value) { '' } else { $Matches.value }
            if ([string]::IsNullOrWhiteSpace($itemValue)) {
                $currentObject[$itemKey] = [ordered]@{}
                $nestedObject = $itemKey
            } else {
                $currentObject[$itemKey] = ConvertFrom-SimpleYamlScalar -Value $itemValue
            }
            [void]$data[$section].Add($currentObject)
            continue
        }

        if ($indent -eq 2 -and $trimmed -match '^-\s*(?<value>.*)$' -and
            $section -in @('scope', 'related', 'deciders', 'supersedes')) {
            [void]$data[$section].Add((ConvertFrom-SimpleYamlScalar -Value $Matches.value))
            continue
        }

        if ($indent -eq 4 -and $currentObject -and
            $trimmed -match '^(?<key>[A-Za-z][A-Za-z0-9_-]*):(?:\s*(?<value>.*))?$') {
            $itemKey = $Matches.key
            $itemValue = if ($null -eq $Matches.value) { '' } else { $Matches.value }
            if ([string]::IsNullOrWhiteSpace($itemValue)) {
                $currentObject[$itemKey] = [ordered]@{}
                $nestedObject = $itemKey
            } else {
                $currentObject[$itemKey] = ConvertFrom-SimpleYamlScalar -Value $itemValue
                $nestedObject = $null
            }
            continue
        }

        if ($indent -ge 6 -and $currentObject -and $nestedObject -and
            $trimmed -match '^(?<key>[A-Za-z][A-Za-z0-9_-]*):(?:\s*(?<value>.*))?$') {
            $itemKey = $Matches.key
            $itemValue = if ($null -eq $Matches.value) { '' } else { $Matches.value }
            $currentObject[$nestedObject][$itemKey] = ConvertFrom-SimpleYamlScalar -Value $itemValue
        }
    }

    return [pscustomobject]@{
        File = Get-RelativeRepositoryPath -FullPath $File.FullName
        Data = $data
        Errors = @($errors)
    }
}

function ConvertTo-GlobRegex {
    [OutputType([string])]
    param(
        [Parameter(Mandatory = $true)]
        [string]$Pattern
    )

    $pattern = (ConvertTo-RepoPath -Path $Pattern).Trim()
    $builder = [Text.StringBuilder]::new()
    [void]$builder.Append('^')

    for ($index = 0; $index -lt $pattern.Length; $index++) {
        $character = $pattern[$index]
        if ($character -eq '*' -and $index + 1 -lt $pattern.Length -and $pattern[$index + 1] -eq '*') {
            [void]$builder.Append('.*')
            $index++
            continue
        }

        if ($character -eq '*') {
            [void]$builder.Append('[^/]*')
            continue
        }

        if ($character -eq '?') {
            [void]$builder.Append('[^/]')
            continue
        }

        [void]$builder.Append([Regex]::Escape([string]$character))
    }

    [void]$builder.Append('$')
    return $builder.ToString()
}

function Test-GlobMatch {
    [OutputType([bool])]
    param(
        [Parameter(Mandatory = $true)]
        [string]$Path,

        [Parameter(Mandatory = $true)]
        [string]$Pattern
    )

    $normalizedPath = ConvertTo-RepoPath -Path $Path
    $regex = ConvertTo-GlobRegex -Pattern $Pattern
    return [Regex]::IsMatch($normalizedPath, $regex, [Text.RegularExpressions.RegexOptions]::IgnoreCase)
}

#endregion Git and parsing helpers

#region Validation

function Get-StringList {
    param(
        [Parameter(Mandatory = $false)]
        [object]$Value
    )

    if ($null -eq $Value) {
        return @()
    }

    if ($Value -is [System.Collections.IEnumerable] -and $Value -isnot [string]) {
        return @($Value | ForEach-Object { $_.ToString() })
    }

    return @($Value.ToString())
}

function Test-Decision {
    [OutputType([object])]
    param(
        [Parameter(Mandatory = $true)]
        [object]$Parsed
    )

    $errors = [System.Collections.Generic.List[string]]::new()
    $warnings = [System.Collections.Generic.List[string]]::new()
    $data = $Parsed.Data
    foreach ($parseError in $Parsed.Errors) {
        $errors.Add("$($Parsed.File): $parseError")
    }

    $type = [string](Get-MapValue -Map $data -Key 'type')
    $required = @('title', 'id', 'type', 'status', 'owner', 'lastVerified', 'sources')
    if ($type -eq 'dat-chapter') {
        $required += 'mode'
    } else {
        $required += @('description', 'scope')
    }
    foreach ($field in $required) {
        $value = Get-MapValue -Map $data -Key $field
        if ($null -eq $value -or ([string]::IsNullOrWhiteSpace($value.ToString()) -and $field -notin @('sources', 'scope'))) {
            $errors.Add("$($Parsed.File): missing required field '$field'")
        }
    }

    $id = [string](Get-MapValue -Map $data -Key 'id')
    if ($type -eq 'decision' -and $id -match '^DEC-') {
        $errors.Add("$($Parsed.File): DEC- is retired; rename the page and ID to use the ADR- prefix")
    } elseif ($type -eq 'decision' -and $id -and $id -notmatch '^ADR-[A-Za-z0-9-]+$') {
        $errors.Add("$($Parsed.File): decision id must start with ADR- and contain only letters, numbers or hyphens")
    } elseif ($type -eq 'dat-chapter' -and $id -and $id -notmatch '^DAT-(0[1-9]|1[0-8])$') {
        $errors.Add("$($Parsed.File): dat-chapter id must be DAT-01 through DAT-18")
    } elseif ($type -notin @('decision', 'dat-chapter') -and $id -and $id -notmatch '^[A-Za-z0-9-]+$') {
        $errors.Add("$($Parsed.File): id must contain only letters, numbers or hyphens")
    }

    $allowedTypes = @('decision', 'component', 'architecture', 'runbook', 'glossary', 'dat-chapter')
    if ($type -and $type -notin $allowedTypes) {
        $errors.Add("$($Parsed.File): unsupported type '$type'")
    }

    if ($type -eq 'dat-chapter') {
        $mode = [string](Get-MapValue -Map $data -Key 'mode')
        if ($mode -notin @('redige', 'assiste', 'genere')) {
            $errors.Add("$($Parsed.File): dat-chapter mode must be redige, assiste or genere")
        }
    }

    $status = [string](Get-MapValue -Map $data -Key 'status')
    if ($status -and $status -notin @('draft', 'proposed', 'accepted', 'superseded', 'retired', 'candidate', 'a-revoir', 'a-rediger')) {
        $errors.Add("$($Parsed.File): unsupported status '$status'")
    }

    $enforcement = [string](Get-MapValue -Map $data -Key 'enforcement')
    if ($enforcement -and $enforcement -notin @('advisory', 'blocking')) {
        $errors.Add("$($Parsed.File): enforcement must be advisory or blocking")
    }

    $lastVerified = [string](Get-MapValue -Map $data -Key 'lastVerified')
    $verificationDate = [DateTime]::MinValue
    if ($lastVerified -and -not [DateTime]::TryParseExact(
            $lastVerified,
            'yyyy-MM-dd',
            [Globalization.CultureInfo]::InvariantCulture,
            [Globalization.DateTimeStyles]::None,
            [ref]$verificationDate)) {
        $errors.Add("$($Parsed.File): lastVerified must use yyyy-MM-dd")
    }

    $scopes = Get-StringList -Value (Get-MapValue -Map $data -Key 'scope')
    if ($type -ne 'dat-chapter' -and $scopes.Count -eq 0 -and $status -notin @('draft', 'retired')) {
        $errors.Add("$($Parsed.File): scope must contain at least one path pattern")
    }

    $broadScope = $scopes | Where-Object { $_ -in @('**', '**/*', 'src/**', 'infrastructure/**') }
    $scopeBreadth = [string](Get-MapValue -Map $data -Key 'scopeBreadth')
    if ($broadScope -and $scopeBreadth -ne 'intentional') {
        $errors.Add("$($Parsed.File): broad scope requires scopeBreadth: intentional")
    }

    $sourcesValue = Get-MapValue -Map $data -Key 'sources'
    if ($sourcesValue -is [System.Collections.IList] -and $sourcesValue.Count -eq 0) {
        $sources = @()
    } else {
        $sources = @($sourcesValue)
    }
    if ($sources.Count -eq 0 -and $status -notin @('draft', 'retired')) {
        $errors.Add("$($Parsed.File): sources must contain at least one current or candidate source")
    }

    $sourcePaths = [System.Collections.Generic.List[string]]::new()
    foreach ($source in $sources) {
        $sourcePath = ''
        $sourceRef = ''
        $sourceKind = ''
        if ($source -is [System.Collections.IDictionary]) {
            $sourcePath = [string](Get-MapValue -Map $source -Key 'path')
            $sourceRef = [string](Get-MapValue -Map $source -Key 'ref')
            $sourceKind = [string](Get-MapValue -Map $source -Key 'kind')
        } else {
            $sourcePath = [string]$source
        }

        if ([string]::IsNullOrWhiteSpace($sourcePath) -and [string]::IsNullOrWhiteSpace($sourceRef)) {
            $errors.Add("$($Parsed.File): every source must contain a path or ref")
            continue
        }

        $sourceReference = if ($sourcePath) {
            $sourcePath
        } else {
            "${sourceKind}:$sourceRef"
        }
        $sourcePaths.Add($sourceReference)
        if ($sourcePath -and $sourcePath -notmatch '^(https?|file)://') {
            if ($type -eq 'dat-chapter') {
                try {
                    [void](Get-RepositorySourceFiles -RepoRoot $script:RepositoryRoot -Pattern $sourcePath)
                } catch {
                    $errors.Add("$($Parsed.File): source does not exist or is unsafe '$sourcePath'")
                }
            } else {
                $fullSourcePath = Resolve-RepositoryPath -Path $sourcePath
                if (-not (Test-Path -LiteralPath $fullSourcePath)) {
                    $errors.Add("$($Parsed.File): source does not exist '$sourcePath'")
                }
            }
        }
    }

    $supersededBy = [string](Get-MapValue -Map $data -Key 'supersededBy')
    if ($status -eq 'superseded' -and [string]::IsNullOrWhiteSpace($supersededBy)) {
        $errors.Add("$($Parsed.File): superseded decisions require supersededBy")
    }

    if ($type -eq 'decision') {
        if (-not $data.Contains('deciders')) {
            $errors.Add("$($Parsed.File): decision requires deciders metadata")
        } else {
            $deciderValues = $data['deciders']
            if ($deciderValues -isnot [System.Collections.IList]) {
                $errors.Add("$($Parsed.File): deciders must be a list of names")
            } else {
                foreach ($decider in $deciderValues) {
                    if ($decider -isnot [string] -or [string]::IsNullOrWhiteSpace([string]$decider)) {
                        $errors.Add("$($Parsed.File): deciders must contain non-empty names")
                    }
                }
            }
        }

        if (-not $data.Contains('origin')) {
            $errors.Add("$($Parsed.File): decision requires origin metadata")
        } else {
            $origin = Get-MapValue -Map $data -Key 'origin'
            if ($origin -is [System.Collections.IDictionary]) {
                $originModule = [string](Get-MapValue -Map $origin -Key 'module')
                $originVersion = [string](Get-MapValue -Map $origin -Key 'version')
                if ([string]::IsNullOrWhiteSpace($originModule) -or [string]::IsNullOrWhiteSpace($originVersion)) {
                    $errors.Add("$($Parsed.File): module origin requires module and version")
                }
                $originKeys = @($origin.Keys | ForEach-Object { [string]$_ })
                if ($originKeys | Where-Object { $_ -notin @('module', 'version', 'variant') }) {
                    $errors.Add("$($Parsed.File): module origin supports only module, version and optional variant")
                }
            } elseif ([string]$origin -notin @('project', 'hors-catalogue')) {
                $errors.Add("$($Parsed.File): origin must be project, hors-catalogue or a module mapping")
            }
        }

        if (-not $data.Contains('supersedes')) {
            $errors.Add("$($Parsed.File): decision requires supersedes metadata")
        } elseif ($data['supersedes'] -isnot [System.Collections.IList]) {
            $errors.Add("$($Parsed.File): supersedes must be a list of ADR identifiers")
        }
        foreach ($supersededId in (Get-StringList -Value (Get-MapValue -Map $data -Key 'supersedes'))) {
            if ($supersededId -notmatch '^ADR-[A-Za-z0-9-]+$') {
                $errors.Add("$($Parsed.File): supersedes entries must use ADR- identifiers")
            }
        }
    }

    $guards = if ($type -eq 'dat-chapter') { @() } else { @(Get-MapValue -Map $data -Key 'guards') }
    if ($enforcement -eq 'blocking' -and $guards.Count -eq 0 -and $status -notin @('draft', 'retired')) {
        $errors.Add("$($Parsed.File): blocking enforcement requires at least one guard")
    }

    foreach ($guard in $guards) {
        if ($guard -isnot [System.Collections.IDictionary]) {
            $errors.Add("$($Parsed.File): every guard must be a mapping")
            continue
        }

        $guardName = [string](Get-MapValue -Map $guard -Key 'name')
        $severity = [string](Get-MapValue -Map $guard -Key 'severity')
        $match = Get-MapValue -Map $guard -Key 'match'
        if ([string]::IsNullOrWhiteSpace($guardName) -or $guardName -notmatch '^[a-z0-9-]+$') {
            $errors.Add("$($Parsed.File): guard name must be lowercase kebab-case")
        }
        if ($severity -notin @('warning', 'blocking')) {
            $errors.Add("$($Parsed.File): guard '$guardName' severity must be warning or blocking")
        }
        if ($match -isnot [System.Collections.IDictionary] -or
            [string]::IsNullOrWhiteSpace([string](Get-MapValue -Map $match -Key 'pathPattern'))) {
            $errors.Add("$($Parsed.File): guard '$guardName' requires a pathPattern in the MVP")
        }
    }

    return [pscustomobject]@{
        File = $Parsed.File
        Data = $data
        Errors = @($errors)
        Warnings = @($warnings)
        SourcePaths = @($sourcePaths)
    }
}

function Get-DecisionApprovalConfiguration {
    [OutputType([object])]
    param(
        [Parameter(Mandatory = $true)]
        [AllowEmptyString()]
        [string]$ManifestContent
    )

    $errors = [System.Collections.Generic.List[string]]::new()
    $decisionMatch = [Regex]::Match(
        $ManifestContent,
        '(?m)^  decision:\s*\{\s*(?<mapping>[^}]+)\s*\}\s*$'
    )
    if (-not $decisionMatch.Success) {
        $errors.Add('manifest.yml must declare approvals.decision with roles, approvers, and deputies lists')
        return [pscustomobject]@{
            Roles = @()
            Approvers = @()
            Deputies = @()
            Errors = @($errors)
        }
    }

    $mapping = $decisionMatch.Groups['mapping'].Value
    $lists = [ordered]@{}
    foreach ($key in @('roles', 'approvers', 'deputies')) {
        $match = [Regex]::Match($mapping, "(?:^|,)\s*$key\s*:\s*\[(?<items>[^\]]*)\]")
        if (-not $match.Success) {
            $errors.Add("approvals.decision.$key must be a YAML list")
            $lists[$key] = @()
            continue
        }

        $items = @($match.Groups['items'].Value -split ',' | ForEach-Object {
            $_.Trim().Trim('"').Trim("'")
        } | Where-Object { -not [string]::IsNullOrWhiteSpace($_) })
        $lists[$key] = $items
    }

    if ($lists.roles -notcontains 'architect') {
        $errors.Add('approvals.decision.roles must include architect')
    }
    if ($lists.approvers.Count -eq 0) {
        $errors.Add('approvals.decision.approvers must include at least one declared approver')
    }

    return [pscustomobject]@{
        Roles = @($lists.roles)
        Approvers = @($lists.approvers)
        Deputies = @($lists.deputies)
        Errors = @($errors)
    }
}

function Add-DecisionApprovalErrors {
    param(
        [Parameter(Mandatory = $true)]
        [AllowEmptyCollection()]
        [object[]]$Decisions,

        [Parameter(Mandatory = $true)]
        [object]$ApprovalConfiguration
    )

    $allowedApprovers = @($ApprovalConfiguration.Approvers) + @($ApprovalConfiguration.Deputies)
    foreach ($decision in $Decisions) {
        $type = [string](Get-MapValue -Map $decision.Data -Key 'type')
        $status = [string](Get-MapValue -Map $decision.Data -Key 'status')
        if ($type -ne 'decision' -or $status -ne 'accepted') {
            continue
        }

        $deciders = Get-StringList -Value (Get-MapValue -Map $decision.Data -Key 'deciders')
        if (-not ($deciders | Where-Object { $_ -in $allowedApprovers })) {
            $decision.Errors = @($decision.Errors + "$($decision.File): accepted decision deciders must include an approver declared in manifest.yml")
        }
    }
}

function Get-FreshnessConfiguration {
    [OutputType([object])]
    param([Parameter(Mandatory = $true)][AllowEmptyString()][string]$ManifestContent)

    $errors = [System.Collections.Generic.List[string]]::new()
    $configuration = [ordered]@{}
    $section = [Regex]::Match(
        $ManifestContent,
        '(?m)^freshness:[ \t]*\r?\n(?<body>(?:^[ \t][^\r\n]*(?:\r?\n|$))*)'
    )
    if (-not $section.Success) {
        $errors.Add('manifest.yml must declare freshness policies by page type')
        return [pscustomobject]@{ Types = $configuration; Errors = @($errors) }
    }

    $typeMatches = [Regex]::Matches($section.Groups['body'].Value, '(?m)^  (?<type>[a-z][a-z-]*):\s*\{(?<mapping>[^}]+)\}\s*$')
    $supportedTypes = @('decision', 'component', 'architecture', 'runbook', 'glossary', 'dat-chapter')
    foreach ($typeMatch in $typeMatches) {
        $type = $typeMatch.Groups['type'].Value
        if ($type -notin $supportedTypes) {
            $errors.Add("freshness.$type is not a supported page type")
            continue
        }
        $mapping = $typeMatch.Groups['mapping'].Value
        $daysMatch = [Regex]::Match($mapping, '(?:^|,)\s*warnAfterDays\s*:\s*(?<days>\d+)')
        $actionMatch = [Regex]::Match($mapping, '(?:^|,)\s*action\s*:\s*(?<action>[a-z-]+)')
        if (-not $daysMatch.Success -or -not $actionMatch.Success) {
            $errors.Add("freshness.$type must declare warnAfterDays and action")
            continue
        }

        $days = 0
        if (-not [int]::TryParse($daysMatch.Groups['days'].Value, [ref]$days)) {
            $errors.Add("freshness.$type.warnAfterDays must be a non-negative integer")
            continue
        }
        $action = $actionMatch.Groups['action'].Value
        if ($action -notin @('reverify', 'propose-expiry')) {
            $errors.Add("freshness.$type.action must be reverify or propose-expiry")
            continue
        }
        $configuration[$type] = [pscustomobject]@{ WarnAfterDays = $days; Action = $action }
    }

    $pageTypesSection = [Regex]::Match(
        $ManifestContent,
        '(?m)^pageTypes:[ \t]*\r?\n(?<body>(?:^  - [^\r\n]*(?:\r?\n|$))*)'
    )
    if (-not $pageTypesSection.Success) {
        $errors.Add('manifest.yml must declare pageTypes as a list')
    } else {
        $pageTypes = @([Regex]::Matches($pageTypesSection.Groups['body'].Value, '(?m)^  - (?<type>[a-z][a-z-]*)\s*$') |
            ForEach-Object { $_.Groups['type'].Value })
        foreach ($type in $pageTypes) {
            if (-not $configuration.Contains($type)) {
                $errors.Add("manifest.yml freshness is missing a policy for page type '$type'")
            }
        }
    }

    if ($configuration.Count -eq 0) {
        $errors.Add('manifest.yml freshness must include at least one page type')
    }
    return [pscustomobject]@{ Types = $configuration; Errors = @($errors) }
}

function Add-FreshnessWarnings {
    param(
        [Parameter(Mandatory = $true)]
        [AllowEmptyCollection()]
        [object[]]$Decisions,

        [Parameter(Mandatory = $true)]
        [string]$RepoRoot,

        [Parameter(Mandatory = $true)]
        [object]$FreshnessConfiguration
    )

    foreach ($decision in $Decisions) {
        $type = [string](Get-MapValue -Map $decision.Data -Key 'type')
        $id = [string](Get-MapValue -Map $decision.Data -Key 'id')
        if ($FreshnessConfiguration.Types.Contains($type)) {
            $policy = $FreshnessConfiguration.Types[$type]
            $lastVerified = [string](Get-MapValue -Map $decision.Data -Key 'lastVerified')
            $verifiedDate = [DateTime]::MinValue
            if ([DateTime]::TryParseExact(
                    $lastVerified,
                    'yyyy-MM-dd',
                    [Globalization.CultureInfo]::InvariantCulture,
                    [Globalization.DateTimeStyles]::None,
                    [ref]$verifiedDate)) {
                $ageDays = [int]((Get-Date).Date - $verifiedDate.Date).TotalDays
                if ($ageDays -gt $policy.WarnAfterDays) {
                    if ($policy.Action -eq 'reverify') {
                        $decision.Warnings = @($decision.Warnings + "$id`: [freshness-reverify] lastVerified is $ageDays days old; review the cited sources and reverify the page")
                    } else {
                        $decision.Warnings = @($decision.Warnings + "$id`: [freshness-expiry-proposed] lastVerified is $ageDays days old; review whether the page should be retired")
                    }
                }
            }
        }

        $sources = @($decision.Data['sources'])
        foreach ($source in $sources) {
            if ($source -isnot [System.Collections.IDictionary]) {
                if ($type -eq 'dat-chapter') {
                    $decision.Errors = @($decision.Errors + "$($decision.File): dat-chapter sources must be path mappings with sha256 fingerprints")
                }
                continue
            }

            $path = [string](Get-MapValue -Map $source -Key 'path')
            $storedHash = [string](Get-MapValue -Map $source -Key 'sha256')
            $requiresHash = $type -eq 'dat-chapter' -or -not [string]::IsNullOrWhiteSpace($storedHash)
            if (-not $requiresHash) {
                continue
            }
            if ([string]::IsNullOrWhiteSpace($path)) {
                $decision.Errors = @($decision.Errors + "$($decision.File): fingerprinted sources require a path")
                continue
            }
            if ($storedHash -notmatch '^[a-fA-F0-9]{64}$') {
                $decision.Errors = @($decision.Errors + "$($decision.File): source '$path' requires a 64-character sha256 fingerprint")
                continue
            }

            try {
                $currentFingerprint = Get-SourceFingerprint -RepoRoot $RepoRoot -Pattern $path
                if (-not $storedHash.Equals($currentFingerprint.Sha256, [StringComparison]::OrdinalIgnoreCase)) {
                    $decision.Warnings = @($decision.Warnings + "$id`: [freshness-source-changed] source '$path' changed; reverify the page after human review")
                }
            } catch {
                $decision.Errors = @($decision.Errors + "$($decision.File): could not fingerprint source '$path': $($_.Exception.Message)")
            }
        }
    }
}

function Get-ValidatedRoots {
    [OutputType([object])]
    param(
        [Parameter(Mandatory = $true)][string]$RepoRoot,
        [Parameter(Mandatory = $true)][AllowEmptyString()][string]$ManifestContent
    )

    $errors = [System.Collections.Generic.List[string]]::new()
    $roots = [System.Collections.Generic.List[object]]::new()
    $inlineSection = [Regex]::Match($ManifestContent, '(?m)^validatedRoots:\s*\[(?<items>[^\]]*)\]\s*$')
    if ($inlineSection.Success) {
        $relativePaths = @($inlineSection.Groups['items'].Value -split ',' |
            ForEach-Object { $_.Trim().Trim('"').Trim("'") } |
            Where-Object { -not [string]::IsNullOrWhiteSpace($_) })
    } else {
        $blockSection = [Regex]::Match(
            $ManifestContent,
            '(?m)^validatedRoots:[ \t]*\r?\n(?<body>(?:^  - [^\r\n]*(?:\r?\n|$))*)'
        )
        if (-not $blockSection.Success) {
            $errors.Add('manifest.yml must declare validatedRoots as a list')
            return [pscustomobject]@{ Roots = @(); Errors = @($errors) }
        }
        $relativePaths = @([Regex]::Matches($blockSection.Groups['body'].Value, '(?m)^  - (?<path>[^\r\n#]+?)\s*$') |
            ForEach-Object { $_.Groups['path'].Value.Trim().Trim('"').Trim("'") })
    }

    if ($relativePaths.Count -eq 0) {
        $errors.Add('manifest.yml validatedRoots must include at least one path')
        return [pscustomobject]@{ Roots = @(); Errors = @($errors) }
    }

    $repositoryRoot = [IO.Path]::GetFullPath($RepoRoot)
    $separator = [IO.Path]::DirectorySeparatorChar
    $repositoryPrefix = $repositoryRoot.TrimEnd($separator, [IO.Path]::AltDirectorySeparatorChar) + $separator
    $seen = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    foreach ($relativePath in $relativePaths) {
        $normalized = $relativePath.Trim().Replace('\', '/')
        if ([string]::IsNullOrWhiteSpace($normalized) -or [IO.Path]::IsPathRooted($normalized) -or
            $normalized -match '(^|/)\.\.?(/|$)') {
            $errors.Add("validatedRoots path must be a repository-relative path without dot segments: '$relativePath'")
            continue
        }

        $fullPath = [IO.Path]::GetFullPath((Join-Path $repositoryRoot $normalized))
        if (-not ($fullPath.StartsWith($repositoryPrefix, [StringComparison]::OrdinalIgnoreCase) -or
                $fullPath.Equals($repositoryRoot, [StringComparison]::OrdinalIgnoreCase))) {
            $errors.Add("validatedRoots path must stay inside the repository: '$relativePath'")
            continue
        }
        if (-not $seen.Add($fullPath)) {
            $errors.Add("validatedRoots contains duplicate path '$relativePath'")
            continue
        }

        $currentPath = $repositoryRoot
        $hasLink = $false
        foreach ($segment in $normalized.Split('/')) {
            $currentPath = Join-Path $currentPath $segment
            if (-not (Test-Path -LiteralPath $currentPath)) {
                continue
            }
            $item = Get-Item -LiteralPath $currentPath -ErrorAction Stop
            if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) {
                $errors.Add("validatedRoots path cannot contain a symbolic link: '$relativePath'")
                $hasLink = $true
                break
            }
        }
        if ($hasLink) {
            continue
        }
        if (-not (Test-Path -LiteralPath $fullPath -PathType Container)) {
            $errors.Add("validatedRoots directory does not exist: '$relativePath'")
            continue
        }

        $roots.Add([pscustomobject]@{ RelativePath = $normalized; FullPath = $fullPath })
    }

    return [pscustomobject]@{ Roots = @($roots); Errors = @($errors) }
}

function Get-Decisions {
    [OutputType([object[]])]
    param(
        [Parameter(Mandatory = $true)]
        [AllowEmptyCollection()]
        [string[]]$Root
    )

    if ($Root.Count -eq 0) {
        return @()
    }

    $fileSet = [System.Collections.Generic.Dictionary[string, System.IO.FileInfo]]::new([StringComparer]::OrdinalIgnoreCase)
    foreach ($decisionRoot in $Root) {
        if (-not (Test-Path -LiteralPath $decisionRoot -PathType Container)) {
            throw "Decision root does not exist: $decisionRoot"
        }

        foreach ($file in (Get-ChildItem -LiteralPath $decisionRoot -Recurse -File -Filter '*.md' -ErrorAction Stop |
                Where-Object { ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -eq 0 -and
                    $_.Name -ne 'README.md' -and -not $_.Name.StartsWith('_') })) {
            $relativeToMemory = [IO.Path]::GetRelativePath($script:MemoryVaultRoot, $file.FullName).Replace('\', '/')
            if ($relativeToMemory -in @('index.md', 'log.md')) {
                continue
            }
            $fileSet[$file.FullName] = $file
        }
    }

    $files = @($fileSet.Values | Sort-Object FullName)

    $decisions = @($files | ForEach-Object {
        $parsed = Read-DecisionFrontMatter -File $_
        Test-Decision -Parsed $parsed
    })

    $byId = @{}
    foreach ($decision in $decisions) {
        $id = [string](Get-MapValue -Map $decision.Data -Key 'id')
        if ([string]::IsNullOrWhiteSpace($id)) {
            continue
        }
        if ($byId.ContainsKey($id)) {
            $decision.Errors = @($decision.Errors + "$($decision.File): duplicate decision id '$id'")
            $byId[$id].Errors = @($byId[$id].Errors + "$($byId[$id].File): duplicate decision id '$id'")
            continue
        }
        $byId[$id] = $decision
    }

    foreach ($decision in $decisions) {
        $id = [string](Get-MapValue -Map $decision.Data -Key 'id')
        foreach ($supersededId in (Get-StringList -Value (Get-MapValue -Map $decision.Data -Key 'supersedes'))) {
            if (-not $byId.ContainsKey($supersededId)) {
                $decision.Errors = @($decision.Errors + "$($decision.File): superseded decision '$supersededId' does not exist")
                continue
            }

            $superseded = $byId[$supersededId]
            $supersededStatus = [string](Get-MapValue -Map $superseded.Data -Key 'status')
            if ($supersededStatus -ne 'superseded') {
                $decision.Errors = @($decision.Errors + "$($decision.File): '$supersededId' must be superseded before '$id' replaces it")
            }
        }
    }

    return $decisions
}

function Test-MemoryStructure {
    [OutputType([object])]
    param(
        [Parameter(Mandatory = $true)]
        [string]$Root,

        [Parameter(Mandatory = $false)]
        [AllowEmptyCollection()]
        [object[]]$Decisions = @()
    )

    $errors = [System.Collections.Generic.List[string]]::new()
    $warnings = [System.Collections.Generic.List[string]]::new()
    $requiredFiles = @('manifest.yml', 'index.md', 'log.md')

    foreach ($requiredFile in $requiredFiles) {
        $fullPath = Join-Path $Root $requiredFile
        if (-not (Test-Path -LiteralPath $fullPath -PathType Leaf)) {
            $errors.Add("Memory root is missing required file '$requiredFile'")
        }
    }

    foreach ($file in (Get-MemoryMarkdownFiles -Root $Root)) {
        $content = Get-Content -LiteralPath $file.FullName -Raw -ErrorAction Stop
        if (-not $content.TrimStart().StartsWith('---', [StringComparison]::Ordinal)) {
            $errors.Add("$(Get-RelativeRepositoryPath -FullPath $file.FullName): Markdown file must start with YAML front matter")
        }
    }

    $manifestPath = Join-Path $Root 'manifest.yml'
    if (Test-Path -LiteralPath $manifestPath -PathType Leaf) {
        $manifest = Get-Content -LiteralPath $manifestPath -Raw -ErrorAction Stop
        foreach ($requiredManifestKey in @('schemaVersion:', 'memoryRoot:', 'landingPage:', 'index:', 'log:', 'requiredMetadata:', 'requiredMetadataByType:', 'approvals:', 'freshness:', 'pageTypes:', 'validatedRoots:')) {
            if ($manifest -notmatch "(?m)^$([Regex]::Escape($requiredManifestKey))") {
                $errors.Add("manifest.yml is missing '$requiredManifestKey'")
            }
        }
        $approvalConfiguration = Get-DecisionApprovalConfiguration -ManifestContent $manifest
        foreach ($approvalError in $approvalConfiguration.Errors) {
            $errors.Add("manifest.yml: $approvalError")
        }
        $freshnessConfiguration = Get-FreshnessConfiguration -ManifestContent $manifest
        foreach ($freshnessError in $freshnessConfiguration.Errors) {
            $errors.Add("manifest.yml: $freshnessError")
        }
    }

    $indexPath = Join-Path $Root 'index.md'
    if (Test-Path -LiteralPath $indexPath -PathType Leaf) {
        $index = Get-Content -LiteralPath $indexPath -Raw -ErrorAction Stop
        foreach ($decision in $Decisions) {
            if ([string](Get-MapValue -Map $decision.Data -Key 'status') -eq 'accepted') {
                $id = [string](Get-MapValue -Map $decision.Data -Key 'id')
                if ($id -and $index -notmatch [Regex]::Escape($id)) {
                    $errors.Add("index.md does not contain accepted decision '$id'")
                }
            }
        }

    }

    $logPath = Join-Path $Root 'log.md'
    if (Test-Path -LiteralPath $logPath -PathType Leaf) {
        $log = Get-Content -LiteralPath $logPath -Raw -ErrorAction Stop
        if ($log -notmatch '(?m)^## \[\d{4}-\d{2}-\d{2}\] ') {
            $errors.Add('log.md must contain at least one dated operation heading')
        }
    }

    return [pscustomobject]@{
        Errors = @($errors)
        Warnings = @($warnings)
    }
}

function Get-WikilinkPath {
    [OutputType([string])]
    param(
        [Parameter(Mandatory = $true)]
        [string]$Target
    )

    $targetPath = ($Target -split '\|', 2)[0].Trim()
    $targetPath = ($targetPath -split '#', 2)[0].Trim()
    if ([string]::IsNullOrWhiteSpace($targetPath) -or $targetPath -match '^(https?|file):') {
        return ''
    }

    $candidate = Join-Path $script:MemoryVaultRoot $targetPath

    if ([IO.Path]::GetExtension($candidate) -eq '') {
        foreach ($extension in @('.md', '.yml', '.yaml')) {
            $candidateWithExtension = "$candidate$extension"
            if (Test-Path -LiteralPath $candidateWithExtension -PathType Leaf) {
                return [IO.Path]::GetFullPath($candidateWithExtension)
            }
        }
        $candidate = "$candidate.md"
    }

    return [IO.Path]::GetFullPath($candidate)
}

function Test-MemoryWikilinks {
    [OutputType([string[]])]
    param(
        [Parameter(Mandatory = $true)]
        [string]$Root
    )

    $errors = [System.Collections.Generic.List[string]]::new()
    foreach ($file in (Get-MemoryMarkdownFiles -Root $Root)) {
        $relativeFile = Get-RelativeRepositoryPath -FullPath $file.FullName
        $content = Get-Content -LiteralPath $file.FullName -Raw -ErrorAction Stop
        foreach ($match in [Regex]::Matches($content, '\[\[([^\]]+)\]\]')) {
            $rawTarget = ($match.Groups[1].Value -split '\|', 2)[0].Trim()
            if ($rawTarget -match '^(?:\./|\.\./|/|LLM-Memory/)') {
                $errors.Add("$($relativeFile): Obsidian wikilink must be absolute from the LLM-Memory vault root '$rawTarget'")
                continue
            }

            $targetPath = Get-WikilinkPath -Target $match.Groups[1].Value
            if (-not $targetPath) {
                continue
            }

            if (-not (Test-Path -LiteralPath $targetPath -PathType Leaf)) {
                $errors.Add("$($relativeFile): broken Obsidian wikilink '$($match.Groups[1].Value)'")
            }
        }
    }

    return @($errors)
}

function Get-GuardMatches {
    param(
        [Parameter(Mandatory = $true)]
        [object]$Decision,

        [Parameter(Mandatory = $true)]
        [string[]]$ChangedPaths
    )

    $matches = [System.Collections.Generic.List[object]]::new()
    foreach ($guard in @((Get-MapValue -Map $Decision.Data -Key 'guards'))) {
        if ($guard -isnot [System.Collections.IDictionary]) {
            continue
        }

        $match = Get-MapValue -Map $guard -Key 'match'
        $pathPattern = if ($match -is [System.Collections.IDictionary]) {
            [string](Get-MapValue -Map $match -Key 'pathPattern')
        } else {
            ''
        }

        foreach ($path in $ChangedPaths) {
            if ($pathPattern -and (Test-GlobMatch -Path $path -Pattern $pathPattern)) {
                $matches.Add([pscustomobject]@{
                    Guard = [string](Get-MapValue -Map $guard -Key 'name')
                    Severity = [string](Get-MapValue -Map $guard -Key 'severity')
                    Path = $path
                    Pattern = $pathPattern
                })
            }
        }
    }

    return @($matches)
}

#endregion Validation

#region Main execution

if ($MyInvocation.InvocationName -ne '.') {
    try {
        $script:RepositoryRoot = [IO.Path]::GetFullPath($RepoRoot)
        if (-not (Test-Path -LiteralPath $script:RepositoryRoot -PathType Container)) {
            throw "Repository root does not exist: $script:RepositoryRoot"
        }

        $explicitDecisionRoot = -not [string]::IsNullOrWhiteSpace($DecisionRoot)
        if (-not $explicitDecisionRoot) {
            $DecisionRoot = 'LLM-Memory/decisions'
        }

        $memoryRootFullPath = Resolve-RepositoryPath -Path $MemoryRoot
        if (-not (Test-Path -LiteralPath $memoryRootFullPath -PathType Container)) {
            throw "Memory root does not exist: $MemoryRoot"
        }
        $script:MemoryVaultRoot = $memoryRootFullPath

        $decisionRootFullPath = Resolve-RepositoryPath -Path $DecisionRoot
        if (-not (Test-PathUnderRepository -FullPath $decisionRootFullPath)) {
            throw "Decision root must be inside the repository: $DecisionRoot"
        }

        $manifestPath = Join-Path $memoryRootFullPath 'manifest.yml'
        $manifestContent = if (Test-Path -LiteralPath $manifestPath -PathType Leaf) {
            Get-Content -LiteralPath $manifestPath -Raw -ErrorAction Stop
        } else {
            ''
        }
        $errors = [System.Collections.Generic.List[string]]::new()
        $warnings = [System.Collections.Generic.List[string]]::new()
        $validatedRootConfiguration = Get-ValidatedRoots -RepoRoot $script:RepositoryRoot -ManifestContent $manifestContent
        foreach ($rootError in $validatedRootConfiguration.Errors) {
            $errors.Add("manifest.yml: $rootError")
        }
        $decisionRootPaths = [System.Collections.Generic.List[string]]::new()
        if ($explicitDecisionRoot) {
            $decisionRootPaths.Add($decisionRootFullPath)
        } else {
            foreach ($validatedRoot in $validatedRootConfiguration.Roots) {
                $decisionRootPaths.Add($validatedRoot.FullPath)
            }
        }
        [object[]]$decisions = @()
        if ($decisionRootPaths.Count -gt 0) {
            $decisions = @(Get-Decisions -Root $decisionRootPaths.ToArray())
        }
        $approvalConfiguration = Get-DecisionApprovalConfiguration -ManifestContent $manifestContent
        Add-DecisionApprovalErrors -Decisions $decisions -ApprovalConfiguration $approvalConfiguration
        $freshnessConfiguration = Get-FreshnessConfiguration -ManifestContent $manifestContent
        Add-FreshnessWarnings -Decisions $decisions -RepoRoot $script:RepositoryRoot -FreshnessConfiguration $freshnessConfiguration

        $productionDecisionRoot = [IO.Path]::GetFullPath((Join-Path $memoryRootFullPath 'decisions'))
        $memoryRelativeRoot = Get-RelativeRepositoryPath -FullPath $memoryRootFullPath
        [object[]]$decisionsForIndex = @()
        if (-not $explicitDecisionRoot) {
            $decisionsForIndex = @($decisions | Where-Object {
                $_.File.StartsWith("$memoryRelativeRoot/", [StringComparison]::OrdinalIgnoreCase)
            })
        } elseif ($decisionRootFullPath.Equals($productionDecisionRoot, [StringComparison]::OrdinalIgnoreCase)) {
            $decisionsForIndex = [object[]]$decisions
        }

        $memoryStructure = Test-MemoryStructure -Root $memoryRootFullPath -Decisions $decisionsForIndex
        foreach ($memoryError in $memoryStructure.Errors) {
            $errors.Add($memoryError)
        }
        foreach ($memoryWarning in $memoryStructure.Warnings) {
            $warnings.Add($memoryWarning)
        }
        foreach ($linkError in (Test-MemoryWikilinks -Root $memoryRootFullPath)) {
            $errors.Add($linkError)
        }

        foreach ($decision in $decisions) {
            foreach ($errorMessage in $decision.Errors) {
                $errors.Add($errorMessage)
            }
            foreach ($warningMessage in $decision.Warnings) {
                $warnings.Add($warningMessage)
            }
        }

        $changedPaths = if ($Mode -eq 'Validate') {
            @()
        } else {
            @(Get-ChangedRepositoryPaths -ExplicitPaths $Paths -DiffBase $BaseRef)
        }

        $applicableDecisions = [System.Collections.Generic.List[object]]::new()
        $blockingConflicts = [System.Collections.Generic.List[object]]::new()
        $scopeWarnings = [System.Collections.Generic.List[object]]::new()

        foreach ($decision in $decisions) {
            $status = [string](Get-MapValue -Map $decision.Data -Key 'status')
            if ($Mode -eq 'Validate' -or $status -ne 'accepted') {
                continue
            }

            $scopeMatches = [System.Collections.Generic.List[string]]::new()
            foreach ($scope in (Get-StringList -Value (Get-MapValue -Map $decision.Data -Key 'scope'))) {
                foreach ($path in $changedPaths) {
                    if (Test-GlobMatch -Path $path -Pattern $scope) {
                        $scopeMatches.Add($path)
                    }
                }
            }

            $uniqueScopeMatches = @($scopeMatches | Sort-Object -Unique)
            if ($uniqueScopeMatches.Count -eq 0) {
                continue
            }

            $entry = [pscustomobject]@{
                Id = [string](Get-MapValue -Map $decision.Data -Key 'id')
                Title = [string](Get-MapValue -Map $decision.Data -Key 'title')
                Status = $status
                Enforcement = [string](Get-MapValue -Map $decision.Data -Key 'enforcement')
                Paths = $uniqueScopeMatches
                SourcePaths = $decision.SourcePaths
                File = $decision.File
            }
            $applicableDecisions.Add($entry)
            $scopeWarnings.Add($entry)
            $warnings.Add("$($entry.Id): accepted decision applies to $($uniqueScopeMatches -join ', ')")

            foreach ($guardMatch in (Get-GuardMatches -Decision $decision -ChangedPaths $uniqueScopeMatches)) {
                $guardMatch | Add-Member -NotePropertyName DecisionId -NotePropertyValue $entry.Id
                $guardMatch | Add-Member -NotePropertyName DecisionFile -NotePropertyValue $entry.File
                if ($guardMatch.Severity -eq 'blocking') {
                    $blockingConflicts.Add($guardMatch)
                } else {
                    $warnings.Add("$($entry.Id): warning guard '$($guardMatch.Guard)' matched $($guardMatch.Path)")
                }
            }
        }

        $exitCode = 0
        if ($errors.Count -gt 0) {
            $exitCode = 1
        } elseif ($blockingConflicts.Count -gt 0) {
            $exitCode = 2
        }

        $result = [ordered]@{
            generatedAt = (Get-Date).ToUniversalTime().ToString('o')
            mode = $Mode
            repositoryRoot = $script:RepositoryRoot
            memoryRoot = Get-RelativeRepositoryPath -FullPath $memoryRootFullPath
            decisionRoot = Get-RelativeRepositoryPath -FullPath $decisionRootFullPath
            validatedRoots = @($validatedRootConfiguration.Roots | ForEach-Object { $_.RelativePath })
            baseRef = $BaseRef
            changedPaths = @($changedPaths)
            applicableDecisions = @($applicableDecisions)
            scopeWarnings = @($scopeWarnings)
            blockingConflicts = @($blockingConflicts)
            warnings = @($warnings)
            errors = @($errors)
            noApplicableDecision = ($Mode -ne 'Validate' -and $applicableDecisions.Count -eq 0 -and $errors.Count -eq 0)
            exitCode = $exitCode
        }

        $json = $result | ConvertTo-Json -Depth 12
        if ($OutputPath) {
            $outputFullPath = [IO.Path]::GetFullPath($OutputPath)
            $outputDirectory = Split-Path -Parent $outputFullPath
            if ($outputDirectory) {
                New-Item -ItemType Directory -Path $outputDirectory -Force | Out-Null
            }
            Set-Content -LiteralPath $outputFullPath -Value $json -Encoding utf8NoBOM
            Write-Host "Memory result written to $outputFullPath" -ForegroundColor Cyan
        }

        if ($errors.Count -gt 0) {
            Write-Host "Memory validation failed: $($errors.Count) error(s)" -ForegroundColor Red
        } elseif ($blockingConflicts.Count -gt 0) {
            Write-Host "Memory blocking conflict detected: $($blockingConflicts.Count)" -ForegroundColor Red
        } elseif ($applicableDecisions.Count -gt 0) {
            Write-Host "Applicable memory decisions: $($applicableDecisions.Count)" -ForegroundColor Yellow
        } else {
            Write-Host "No applicable memory decision found." -ForegroundColor Green
        }

        Write-Output $json
        exit $exitCode
    } catch {
        Write-Error -ErrorAction Continue "check-diff.ps1 failed: $($_.Exception.Message)"
        exit 3
    }
}

#endregion Main execution
