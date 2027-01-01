#!/usr/bin/env pwsh
# Copyright (c) 2026 Microsoft Corporation. All rights reserved.
# SPDX-License-Identifier: MIT
#Requires -Version 7.4

<#
.SYNOPSIS
    Refreshes the source fingerprints and review date for one memory page.
.DESCRIPTION
    Locates one page by ID inside the configured validation roots, computes its
    current source fingerprints, and writes the result only after confirmation.
.PARAMETER RepoRoot
    Repository root. Defaults to the current directory.
.PARAMETER Id
    Page ID to reverify.
.EXAMPLE
    ./reverify.ps1 -RepoRoot . -Id ADR-001
#>

[CmdletBinding(SupportsShouldProcess = $true, ConfirmImpact = 'High')]
param(
    [Parameter(Mandatory = $false)]
    [ValidateNotNullOrEmpty()]
    [string]$RepoRoot = (Get-Location).Path,

    [Parameter(Mandatory = $true)]
    [ValidatePattern('^[A-Za-z0-9-]+$')]
    [string]$Id
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'source-fingerprints.ps1')

function Get-ConfiguredValidationRoots {
    param([Parameter(Mandatory = $true)][string]$ManifestPath)

    if (-not (Test-Path -LiteralPath $ManifestPath -PathType Leaf)) {
        return @('LLM-Memory', 'docs/dat')
    }

    $manifest = Get-Content -LiteralPath $ManifestPath -Raw -Encoding utf8 -ErrorAction Stop
    $inlineSection = [Regex]::Match($manifest, '(?m)^validatedRoots:\s*\[(?<items>[^\]]*)\]\s*$')
    if ($inlineSection.Success) {
        $roots = @($inlineSection.Groups['items'].Value -split ',' |
            ForEach-Object { $_.Trim().Trim('"').Trim("'") } |
            Where-Object { -not [string]::IsNullOrWhiteSpace($_) })
        if ($roots.Count -eq 0) {
            throw 'manifest.yml validatedRoots must include at least one path'
        }
        return $roots
    }
    $section = [Regex]::Match(
        $manifest,
        '(?m)^validatedRoots:[ \t]*\r?\n(?<body>(?:^  - [^\r\n]*(?:\r?\n|$))*)'
    )
    if (-not $section.Success) {
        return @('LLM-Memory', 'docs/dat')
    }

    $roots = @([Regex]::Matches($section.Groups['body'].Value, '(?m)^  - (?<root>[^\r\n#]+?)\s*$') |
        ForEach-Object { $_.Groups['root'].Value.Trim().Trim('"').Trim("'") })
    if ($roots.Count -eq 0) {
        throw 'manifest.yml validatedRoots must include at least one path'
    }
    return $roots
}

try {
    $repositoryRoot = [IO.Path]::GetFullPath($RepoRoot)
    if (-not (Test-Path -LiteralPath $repositoryRoot -PathType Container)) {
        throw "Repository root does not exist: $repositoryRoot"
    }
    $separator = [IO.Path]::DirectorySeparatorChar
    $repositoryPrefix = $repositoryRoot.TrimEnd($separator, [IO.Path]::AltDirectorySeparatorChar) + $separator
    $manifestPath = Join-Path $repositoryRoot 'LLM-Memory/manifest.yml'
    $pageMatches = [System.Collections.Generic.List[System.IO.FileInfo]]::new()

    foreach ($relativeRoot in (Get-ConfiguredValidationRoots -ManifestPath $manifestPath)) {
        $normalizedRoot = $relativeRoot.Trim().Replace('\', '/')
        if ([IO.Path]::IsPathRooted($normalizedRoot) -or $normalizedRoot -match '(^|/)\.\.?(/|$)') {
            throw "Validation root must be a repository-relative path without dot segments: $relativeRoot"
        }

        $root = [IO.Path]::GetFullPath((Join-Path $repositoryRoot $normalizedRoot))
        if (-not ($root.StartsWith($repositoryPrefix, [StringComparison]::OrdinalIgnoreCase) -or
                $root.Equals($repositoryRoot, [StringComparison]::OrdinalIgnoreCase))) {
            throw "Validation root must stay inside the repository: $relativeRoot"
        }
        $currentRoot = $repositoryRoot
        foreach ($segment in $normalizedRoot.Split('/')) {
            $currentRoot = Join-Path $currentRoot $segment
            if (-not (Test-Path -LiteralPath $currentRoot)) {
                continue
            }
            $rootSegment = Get-Item -LiteralPath $currentRoot -ErrorAction Stop
            if (($rootSegment.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) {
                throw "Validation root cannot contain a symbolic link: $relativeRoot"
            }
        }
        if (-not (Test-Path -LiteralPath $root -PathType Container)) {
            continue
        }

        $rootInfo = Get-Item -LiteralPath $root -ErrorAction Stop
        if (($rootInfo.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) {
            throw "Validation root cannot be a symbolic link: $relativeRoot"
        }

        foreach ($file in (Get-ChildItem -LiteralPath $root -Recurse -File -Filter '*.md' -ErrorAction Stop |
                Where-Object { ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -eq 0 })) {
            $content = Get-Content -LiteralPath $file.FullName -Raw -Encoding utf8 -ErrorAction Stop
            if ($content -match '(?m)^id:\s*["'']?(?<id>[A-Za-z0-9-]+)["'']?\s*$' -and
                $Matches.id.Equals($Id, [StringComparison]::OrdinalIgnoreCase)) {
                $pageMatches.Add($file)
            }
        }
    }

    if ($pageMatches.Count -ne 1) {
        throw "Expected exactly one page with ID '$Id' in the configured validation roots; found $($pageMatches.Count)"
    }

    $page = $pageMatches[0]
    $content = Get-Content -LiteralPath $page.FullName -Raw -Encoding utf8 -ErrorAction Stop
    $updatedContent = Set-MemorySourceFingerprints -Content $content -RepoRoot $repositoryRoot
    if ($PSCmdlet.ShouldProcess($page.FullName, "Record reviewed source fingerprints and lastVerified for $Id")) {
        $temporaryPath = Join-Path $page.DirectoryName ".$($page.Name).reverify-$([Guid]::NewGuid().ToString('N')).tmp"
        try {
            [IO.File]::WriteAllText($temporaryPath, $updatedContent, [Text.UTF8Encoding]::new($false))
            Move-Item -LiteralPath $temporaryPath -Destination $page.FullName -Force -ErrorAction Stop
        } finally {
            if (Test-Path -LiteralPath $temporaryPath -PathType Leaf) {
                Remove-Item -LiteralPath $temporaryPath -Force
            }
        }
        Write-Host "Reverified $Id in $($page.FullName)" -ForegroundColor Green
    } else {
        Write-Host "Reverification previewed for $Id; no file was changed." -ForegroundColor Yellow
    }
} catch {
    Write-Error -ErrorAction Continue "reverify.ps1 failed: $($_.Exception.Message)"
    exit 1
}
