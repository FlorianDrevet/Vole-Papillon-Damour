#!/usr/bin/env pwsh
# Copyright (c) 2026 Microsoft Corporation. All rights reserved.
# SPDX-License-Identifier: MIT
#Requires -Version 7.4

<#
.SYNOPSIS
    Writes a proposed or explicitly approved Markdown memory update inside the approved memory root.
.DESCRIPTION
    Validates a destination and proposed page content before writing. The
    writer refuses path traversal and non-memory destinations. Accepted content
    requires both AllowAccepted and explicit human approval evidence mentioning
    the page ID. Use CheckOnly to validate without writing.
.PARAMETER RepoRoot
    Repository root. Defaults to the current directory.
.PARAMETER Destination
    Repository-relative Markdown path below LLM-Memory.
.PARAMETER Content
    Proposed Markdown content for small callers.
.PARAMETER SourcePath
    Repository-relative file containing the proposed Markdown content.
.PARAMETER ContentBase64
    UTF-8 Base64-encoded proposed Markdown content for shell-safe automation.
.PARAMETER CheckOnly
    Validate the update without changing a file.
.PARAMETER AllowAccepted
    Allow a content update whose status is accepted when explicit human
    approval evidence is provided.
.PARAMETER HumanApproval
    Concise approval evidence supplied by a human in the current conversation.
.EXAMPLE
    ./write-update.ps1 -RepoRoot . -Destination components/chat-api.md -SourcePath .copilot-tracking/changes/proposed-chat-api.md
.EXAMPLE
    ./write-update.ps1 -RepoRoot . -Destination ../outside.md -SourcePath .copilot-tracking/changes/proposed.md -CheckOnly
.NOTES
    Exit codes: 0 success, 1 rejected update, 3 execution error.
#>

[CmdletBinding()]
param(
    [Parameter(Mandatory = $false)]
    [ValidateNotNullOrEmpty()]
    [string]$RepoRoot = (Get-Location).Path,

    [Parameter(Mandatory = $true)]
    [ValidateNotNullOrEmpty()]
    [string]$Destination,

    [Parameter(Mandatory = $true, ParameterSetName = 'Inline')]
    [ValidateNotNullOrEmpty()]
    [string]$Content,

    [Parameter(Mandatory = $true, ParameterSetName = 'File')]
    [ValidateNotNullOrEmpty()]
    [string]$SourcePath,

    [Parameter(Mandatory = $true, ParameterSetName = 'Base64')]
    [ValidateNotNullOrEmpty()]
    [string]$ContentBase64,

    [Parameter(Mandatory = $false)]
    [switch]$CheckOnly,

    [Parameter(Mandatory = $false)]
    [switch]$AllowAccepted,

    [Parameter(Mandatory = $false)]
    [string]$HumanApproval
)

$ErrorActionPreference = 'Stop'

#region Helpers

function ConvertTo-RepoPath {
    [OutputType([string])]
    param(
        [Parameter(Mandatory = $true)]
        [string]$Path
    )

    return $Path.Trim().Replace('\', '/').TrimStart('/')
}

function Test-PathUnderRoot {
    [OutputType([bool])]
    param(
        [Parameter(Mandatory = $true)]
        [string]$FullPath,

        [Parameter(Mandatory = $true)]
        [string]$Root
    )

    $rootWithSeparator = $Root.TrimEnd([IO.Path]::DirectorySeparatorChar, [IO.Path]::AltDirectorySeparatorChar) +
        [IO.Path]::DirectorySeparatorChar
    return $FullPath.StartsWith($rootWithSeparator, [StringComparison]::OrdinalIgnoreCase) -or
        $FullPath.Equals($Root, [StringComparison]::OrdinalIgnoreCase)
}

function Get-FrontMatterStatus {
    [OutputType([string])]
    param(
        [Parameter(Mandatory = $true)]
        [string]$Text
    )

    $match = [Regex]::Match($Text, '(?m)^status:\s*(?<status>[A-Za-z-]+)\s*$')
    if ($match.Success) {
        return $match.Groups['status'].Value
    }

    return ''
}

function Get-FrontMatterId {
    [OutputType([string])]
    param(
        [Parameter(Mandatory = $true)]
        [string]$Text
    )

    $match = [Regex]::Match($Text, '(?m)^id:\s*["'']?(?<id>[A-Za-z0-9-]+)["'']?\s*$')
    if ($match.Success) {
        return $match.Groups['id'].Value
    }

    return ''
}

function Get-FrontMatterType {
    [OutputType([string])]
    param(
        [Parameter(Mandatory = $true)]
        [string]$Text
    )

    $match = [Regex]::Match($Text, '(?m)^type:\s*(?<type>[A-Za-z-]+)\s*$')
    if ($match.Success) {
        return $match.Groups['type'].Value
    }

    return ''
}

function Test-HumanApproval {
    [OutputType([bool])]
    param(
        [Parameter(Mandatory = $true)]
        [string]$Text,

        [Parameter(Mandatory = $true)]
        [string]$PageId
    )

    if ([string]::IsNullOrWhiteSpace($Text) -or [string]::IsNullOrWhiteSpace($PageId)) {
        return $false
    }

    $hasApprovalVerb = $Text -match '(?i)\b(accept|accepted|approve|approved|validate|validated|valide|valider|accepte|accepter|approuve|approuver|authorize|authorise|autorise|autoriser)\w*\b'
    $mentionsPage = $Text -match [Regex]::Escape($PageId)
    return $hasApprovalVerb -and $mentionsPage
}

function Get-DeclaredDecisionApprovers {
    [OutputType([string[]])]
    param(
        [Parameter(Mandatory = $true)]
        [string]$ManifestPath
    )

    if (-not (Test-Path -LiteralPath $ManifestPath -PathType Leaf)) {
        throw 'Decision approval requires LLM-Memory/manifest.yml'
    }

    $manifest = Get-Content -LiteralPath $ManifestPath -Raw -ErrorAction Stop
    $decisionMatch = [Regex]::Match(
        $manifest,
        '(?m)^  decision:\s*\{\s*(?<mapping>[^}]+)\s*\}\s*$'
    )
    if (-not $decisionMatch.Success) {
        throw 'manifest.yml must declare approvals.decision with roles, approvers, and deputies lists'
    }

    $mapping = $decisionMatch.Groups['mapping'].Value
    $rolesMatch = [Regex]::Match($mapping, '(?:^|,)\s*roles\s*:\s*\[(?<items>[^\]]*)\]')
    $approversMatch = [Regex]::Match($mapping, '(?:^|,)\s*approvers\s*:\s*\[(?<items>[^\]]*)\]')
    $deputiesMatch = [Regex]::Match($mapping, '(?:^|,)\s*deputies\s*:\s*\[(?<items>[^\]]*)\]')
    if (-not $rolesMatch.Success -or -not $approversMatch.Success -or -not $deputiesMatch.Success) {
        throw 'manifest.yml approvals.decision must contain roles, approvers, and deputies lists'
    }

    $roles = @($rolesMatch.Groups['items'].Value -split ',' | ForEach-Object { $_.Trim().Trim('"').Trim("'") } | Where-Object { $_ })
    if ($roles -notcontains 'architect') {
        throw 'manifest.yml approvals.decision.roles must include architect'
    }
    $allNames = @($approversMatch.Groups['items'].Value -split ',') + @($deputiesMatch.Groups['items'].Value -split ',')
    $names = @($allNames | ForEach-Object { $_.Trim().Trim('"').Trim("'") } | Where-Object { -not [string]::IsNullOrWhiteSpace($_) })
    if ($names.Count -eq 0) {
        throw 'manifest.yml approvals.decision must declare at least one approver or deputy'
    }

    return $names
}

function Get-ApprovedHuman {
    [OutputType([string])]
    param(
        [Parameter(Mandatory = $true)]
        [AllowEmptyString()]
        [string]$Text,

        [Parameter(Mandatory = $true)]
        [string]$PageId,

        [Parameter(Mandatory = $true)]
        [string[]]$AllowedApprovers
    )

    if (-not (Test-HumanApproval -Text $Text -PageId $PageId)) {
        return ''
    }

    foreach ($approver in $AllowedApprovers) {
        $pattern = "(?i)(?<![A-Za-z0-9._-])$([Regex]::Escape($approver))(?![A-Za-z0-9._-])"
        if ($Text -match $pattern) {
            return $approver
        }
    }

    return ''
}

function Test-ProposedContent {
    [OutputType([string[]])]
    param(
        [Parameter(Mandatory = $true)]
        [string]$RelativeDestination,

        [Parameter(Mandatory = $true)]
        [string]$Text
    )

    $errors = [System.Collections.Generic.List[string]]::new()
    $isPage = $RelativeDestination -notmatch '(^|/)(README|index|log)\.md$'
    if ($isPage -and -not $Text.TrimStart().StartsWith('---', [StringComparison]::Ordinal)) {
        $errors.Add('memory pages must start with YAML front matter')
    }

    if ($isPage -and $Text -notmatch '(?m)^title:\s*\S+') {
        $errors.Add('memory pages require title front matter')
    }

    if ($isPage -and $Text -notmatch '(?m)^description:\s*\S+') {
        $errors.Add('memory pages require description front matter')
    }

    if ($isPage -and $Text -notmatch '(?m)^id:\s*\S+') {
        $errors.Add('memory pages require id front matter')
    }

    $id = Get-FrontMatterId -Text $Text
    $type = Get-FrontMatterType -Text $Text
    if ($id -match '^DEC-') {
        $errors.Add('DEC- is retired; rename the page and ID to use the ADR- prefix')
    } elseif ($type -eq 'decision' -and $id -and $id -notmatch '^ADR-[A-Za-z0-9-]+$') {
        $errors.Add('decision IDs must start with ADR- and contain only letters, numbers or hyphens')
    }

    if ($isPage -and $Text -notmatch '(?m)^status:\s*(draft|proposed|candidate|accepted)\s*$') {
        $errors.Add('memory pages must use status draft, proposed, candidate, or accepted')
    }

    return @($errors)
}

#endregion Helpers

#region Main execution

if ($MyInvocation.InvocationName -ne '.') {
    try {
        $repositoryRoot = [IO.Path]::GetFullPath($RepoRoot)
        if (-not (Test-Path -LiteralPath $repositoryRoot -PathType Container)) {
            throw "Repository root does not exist: $repositoryRoot"
        }

        $memoryRoot = [IO.Path]::GetFullPath((Join-Path $repositoryRoot 'LLM-Memory'))
        if (-not (Test-Path -LiteralPath $memoryRoot -PathType Container)) {
            throw "Memory root does not exist: $memoryRoot"
        }

        $relativeDestination = ConvertTo-RepoPath -Path $Destination
        if ([IO.Path]::IsPathRooted($Destination) -or
            $relativeDestination -match '(^|/)\.\.(/|$)' -or
            $relativeDestination -notmatch '^(README|index|log)\.md$|^(decisions|components|architecture|runbooks|glossary)/[A-Za-z0-9._-]+\.md$') {
            throw "Destination must be a Markdown file inside the LLM-Memory namespace: $Destination"
        }

        $destinationPath = [IO.Path]::GetFullPath((Join-Path $memoryRoot $relativeDestination))
        if (-not (Test-PathUnderRoot -FullPath $destinationPath -Root $memoryRoot)) {
            throw "Destination escaped the LLM-Memory namespace: $Destination"
        }

        $proposedContent = switch ($PSCmdlet.ParameterSetName) {
            'File' {
                $sourceFullPath = [IO.Path]::GetFullPath((Join-Path $repositoryRoot $SourcePath))
                if (-not (Test-PathUnderRoot -FullPath $sourceFullPath -Root $repositoryRoot) -or
                    -not (Test-Path -LiteralPath $sourceFullPath -PathType Leaf)) {
                    throw "SourcePath must be an existing file inside the repository: $SourcePath"
                }
                Get-Content -LiteralPath $sourceFullPath -Raw -ErrorAction Stop
                break
            }
            'Base64' {
                try {
                    [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($ContentBase64))
                } catch {
                    throw 'ContentBase64 is not valid UTF-8 Base64'
                }
                break
            }
            default {
                $Content
                break
            }
        }

        $contentErrors = @(Test-ProposedContent -RelativeDestination $relativeDestination -Text $proposedContent)
        if ($contentErrors.Count -gt 0) {
            throw ($contentErrors -join '; ')
        }

        $proposedStatus = Get-FrontMatterStatus -Text $proposedContent
        $proposedId = Get-FrontMatterId -Text $proposedContent
        $proposedType = Get-FrontMatterType -Text $proposedContent
        $approvedBy = ''
        $hasExplicitApproval = $AllowAccepted -and (Test-HumanApproval -Text $HumanApproval -PageId $proposedId)
        if ($proposedStatus -eq 'accepted' -and -not $hasExplicitApproval) {
            throw "Accepted memory content requires -AllowAccepted and explicit HumanApproval mentioning '$proposedId'"
        }

        if ($proposedStatus -eq 'accepted' -and $proposedType -eq 'decision') {
            $manifestPath = Join-Path $memoryRoot 'manifest.yml'
            $allowedApprovers = Get-DeclaredDecisionApprovers -ManifestPath $manifestPath
            $approvedBy = Get-ApprovedHuman -Text $HumanApproval -PageId $proposedId -AllowedApprovers $allowedApprovers
            if (-not $approvedBy) {
                throw 'Accepted decisions require explicit approval by a named approver or deputy listed in manifest.yml'
            }
            $approvalLogPath = Join-Path $memoryRoot 'log.md'
            if (-not (Test-Path -LiteralPath $approvalLogPath -PathType Leaf)) {
                throw 'Accepted decision approval requires LLM-Memory/log.md to trace the approver'
            }
        }

        if ($AllowAccepted -and $proposedStatus -ne 'accepted') {
            throw 'AllowAccepted can only be used when the proposed content has status accepted'
        }

        $destinationExisted = Test-Path -LiteralPath $destinationPath -PathType Leaf
        $existingContent = $null
        if ($destinationExisted) {
            $existingContent = Get-Content -LiteralPath $destinationPath -Raw -ErrorAction Stop
            $existingStatus = Get-FrontMatterStatus -Text $existingContent
            $existingId = Get-FrontMatterId -Text $existingContent
            if ($existingId -and $proposedId -and
                -not $existingId.Equals($proposedId, [StringComparison]::OrdinalIgnoreCase)) {
                throw "Memory page ID cannot change in place: existing '$existingId', proposed '$proposedId'"
            }

            if ($relativeDestination -notmatch '(^|/)(README|index|log)\.md$' -and
                $existingStatus -eq 'accepted' -and -not $hasExplicitApproval) {
                throw "Accepted memory page cannot be overwritten: $relativeDestination"
            }
        }

        $result = [ordered]@{
            destination = $relativeDestination
            memoryRoot = 'LLM-Memory'
            proposedStatus = $proposedStatus
            acceptedWithExplicitApproval = [bool]$hasExplicitApproval
            approver = $approvedBy
            checkOnly = [bool]$CheckOnly
            changed = $false
        }

        if (-not $CheckOnly) {
            $destinationDirectory = Split-Path -Parent $destinationPath
            New-Item -ItemType Directory -Path $destinationDirectory -Force | Out-Null
            $temporaryPath = "$destinationPath.$([Guid]::NewGuid().ToString('N')).tmp"
            try {
                Set-Content -LiteralPath $temporaryPath -Value $proposedContent -Encoding utf8NoBOM
                Move-Item -LiteralPath $temporaryPath -Destination $destinationPath -Force
                $result.changed = $true
            } finally {
                if (Test-Path -LiteralPath $temporaryPath -PathType Leaf) {
                    Remove-Item -LiteralPath $temporaryPath -Force
                }
            }

            if ($proposedStatus -eq 'accepted' -and $proposedType -eq 'decision') {
                $entry = "$([Environment]::NewLine)## [$(Get-Date -Format 'yyyy-MM-dd')] acceptance | $proposedId$([Environment]::NewLine)* Approver: $approvedBy$([Environment]::NewLine)* Destination: $relativeDestination$([Environment]::NewLine)"
                try {
                    Add-Content -LiteralPath $approvalLogPath -Value $entry -Encoding utf8NoBOM
                } catch {
                    try {
                        if ($destinationExisted) {
                            Set-Content -LiteralPath $destinationPath -Value $existingContent -Encoding utf8NoBOM
                        } elseif (Test-Path -LiteralPath $destinationPath -PathType Leaf) {
                            Remove-Item -LiteralPath $destinationPath -Force
                        }
                    } catch {
                        throw "Approval log update failed and the decision page rollback failed: $($_.Exception.Message)"
                    }
                    throw "Approval log update failed; the decision page write was rolled back: $($_.Exception.Message)"
                }
            }
        }

        Write-Host "Memory update validated: $relativeDestination" -ForegroundColor Green
        Write-Output ($result | ConvertTo-Json -Depth 6)
        exit 0
    } catch {
        Write-Error -ErrorAction Continue "write-update.ps1 rejected the update: $($_.Exception.Message)"
        exit 1
    }
}

#endregion Main execution
