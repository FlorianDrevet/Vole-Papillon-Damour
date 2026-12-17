#!/usr/bin/env pwsh
# Copyright (c) 2026 Microsoft Corporation. All rights reserved.
# SPDX-License-Identifier: MIT
#Requires -Version 7.4

<#
.SYNOPSIS
    Validates project-memory decision metadata without checking a Git diff.
.DESCRIPTION
    Delegates to check-diff.ps1 in Validate mode so local and CI callers use
    the same parser, source checks, status checks, and exit-code contract.
.PARAMETER RepoRoot
    Repository root. Defaults to the current directory.
.PARAMETER DecisionRoot
    Decision directory, relative to RepoRoot unless absolute.
.PARAMETER OutputPath
    Optional path for the machine-readable JSON result.
.EXAMPLE
    ./lint.ps1 -RepoRoot .
.EXAMPLE
    ./lint.ps1 -RepoRoot . -DecisionRoot scripts/project-memory/fixtures/invalid
.NOTES
    Exit codes are inherited from check-diff.ps1.
#>

[CmdletBinding()]
param(
    [Parameter(Mandatory = $false)]
    [ValidateNotNullOrEmpty()]
    [string]$RepoRoot = (Get-Location).Path,

    [Parameter(Mandatory = $false)]
    [string]$DecisionRoot,

    [Parameter(Mandatory = $false)]
    [string]$OutputPath
)

$ErrorActionPreference = 'Stop'

#region Main execution

if ($MyInvocation.InvocationName -ne '.') {
    try {
        $checkScript = Join-Path $PSScriptRoot 'check-diff.ps1'
        $arguments = @(
            '-NoProfile'
            '-File'
            $checkScript
            '-RepoRoot'
            $RepoRoot
            '-Mode'
            'Validate'
        )

        if ($DecisionRoot) {
            $arguments += @('-DecisionRoot', $DecisionRoot)
        }

        if ($OutputPath) {
            $arguments += @('-OutputPath', $OutputPath)
        }

        & pwsh @arguments
        exit $LASTEXITCODE
    } catch {
        Write-Error -ErrorAction Continue "lint.ps1 failed: $($_.Exception.Message)"
        exit 3
    }
}

#endregion Main execution
