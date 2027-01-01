#Requires -Version 7.4

function ConvertTo-SourceGlobRegex {
    [OutputType([string])]
    param([Parameter(Mandatory = $true)][string]$Pattern)

    $builder = [Text.StringBuilder]::new()
    [void]$builder.Append('^')
    for ($index = 0; $index -lt $Pattern.Length; $index++) {
        $character = $Pattern[$index]
        if ($character -eq '*' -and $index + 1 -lt $Pattern.Length -and $Pattern[$index + 1] -eq '*') {
            if ($index + 2 -lt $Pattern.Length -and $Pattern[$index + 2] -eq '/') {
                [void]$builder.Append('(?:.*/)?')
                $index += 2
            } else {
                [void]$builder.Append('.*')
                $index++
            }
        } elseif ($character -eq '*') {
            [void]$builder.Append('[^/]*')
        } elseif ($character -eq '?') {
            [void]$builder.Append('[^/]')
        } else {
            [void]$builder.Append([Regex]::Escape([string]$character))
        }
    }
    [void]$builder.Append('$')
    return $builder.ToString()
}

function Assert-SourcePathWithoutLinks {
    param(
        [Parameter(Mandatory = $true)][string]$RepoRoot,
        [Parameter(Mandatory = $true)][string]$RelativePath
    )

    $currentPath = [IO.Path]::GetFullPath($RepoRoot)
    foreach ($segment in $RelativePath.Split('/')) {
        if ($segment.IndexOfAny([char[]]@('*', '?')) -ge 0) {
            break
        }
        $currentPath = Join-Path $currentPath $segment
        if (-not (Test-Path -LiteralPath $currentPath)) {
            continue
        }
        $item = Get-Item -LiteralPath $currentPath -ErrorAction Stop
        if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) {
            throw "Source path cannot contain a symbolic link: $RelativePath"
        }
    }
}

function Get-RepositorySourceFiles {
    [OutputType([System.IO.FileInfo[]])]
    param(
        [Parameter(Mandatory = $true)][string]$RepoRoot,
        [Parameter(Mandatory = $true)][string]$Pattern
    )

    $root = [IO.Path]::GetFullPath($RepoRoot)
    $normalized = $Pattern.Trim().Replace('\', '/')
    if ([IO.Path]::IsPathRooted($Pattern) -or $normalized -match '(^|/)\.\.(/|$)') {
        throw "Source path must stay inside the repository: $Pattern"
    }
    Assert-SourcePathWithoutLinks -RepoRoot $root -RelativePath $normalized

    $separator = [IO.Path]::DirectorySeparatorChar
    $rootPrefix = $root.TrimEnd($separator, [IO.Path]::AltDirectorySeparatorChar) + $separator
    $hasWildcard = $normalized.IndexOfAny([char[]]@('*', '?')) -ge 0
    if (-not $hasWildcard) {
        $candidate = [IO.Path]::GetFullPath((Join-Path $root $normalized))
        if (-not ($candidate.StartsWith($rootPrefix, [StringComparison]::OrdinalIgnoreCase) -or
                $candidate.Equals($root, [StringComparison]::OrdinalIgnoreCase))) {
            throw "Source path must stay inside the repository: $Pattern"
        }
        if (Test-Path -LiteralPath $candidate -PathType Leaf) {
            $file = Get-Item -LiteralPath $candidate -ErrorAction Stop
            if (($file.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) {
                throw "Source path cannot be a symbolic link: $Pattern"
            }
            return @($file)
        }
        if (Test-Path -LiteralPath $candidate -PathType Container) {
            $directory = Get-Item -LiteralPath $candidate -ErrorAction Stop
            if (($directory.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) {
                throw "Source path cannot be a symbolic link: $Pattern"
            }
            $files = @(Get-ChildItem -LiteralPath $candidate -Recurse -File -ErrorAction Stop |
                Where-Object { ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -eq 0 } |
                Sort-Object FullName)
            if ($files.Count -gt 0) {
                return $files
            }
        }
        throw "Source path does not match a file: $Pattern"
    }

    $regex = ConvertTo-SourceGlobRegex -Pattern $normalized
    $matches = @(Get-ChildItem -LiteralPath $root -Recurse -File -ErrorAction Stop |
        Where-Object {
            ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -eq 0 -and
            [Regex]::IsMatch([IO.Path]::GetRelativePath($root, $_.FullName).Replace('\', '/'), $regex, [Text.RegularExpressions.RegexOptions]::IgnoreCase)
        } |
        Sort-Object FullName)
    if ($matches.Count -eq 0) {
        throw "Source path does not match a file: $Pattern"
    }
    return $matches
}

function ConvertTo-NormalizedYamlContent {
    [OutputType([string])]
    param([Parameter(Mandatory = $true)][AllowEmptyString()][string]$Content)

    $canonical = [System.Collections.Generic.List[string]]::new()
    $indentStack = [System.Collections.Generic.List[int]]::new()
    foreach ($rawLine in ($Content -replace "`r`n?", "`n" -split "`n")) {
        $line = $rawLine.TrimEnd()
        if ($line.Length -gt 0 -and [int]$line[0] -eq 0xFEFF) {
            $line = $line.Substring(1)
        }

        $inSingleQuote = $false
        $inDoubleQuote = $false
        $cutAt = $line.Length
        for ($index = 0; $index -lt $line.Length; $index++) {
            $character = $line[$index]
            if ($character -eq "'" -and -not $inDoubleQuote) {
                if ($inSingleQuote -and $index + 1 -lt $line.Length -and $line[$index + 1] -eq "'") {
                    $index++
                    continue
                }
                $inSingleQuote = -not $inSingleQuote
                continue
            }
            if ($character -eq '"' -and -not $inSingleQuote -and ($index -eq 0 -or $line[$index - 1] -ne '\')) {
                $inDoubleQuote = -not $inDoubleQuote
                continue
            }
            if ($character -eq '#' -and -not $inSingleQuote -and -not $inDoubleQuote -and
                ($index -eq 0 -or [char]::IsWhiteSpace($line[$index - 1]))) {
                $cutAt = $index
                break
            }
        }

        $line = $line.Substring(0, $cutAt).TrimEnd()
        if ([string]::IsNullOrWhiteSpace($line)) {
            continue
        }

        $indent = $line.Length - $line.TrimStart().Length
        while ($indentStack.Count -gt 0 -and $indent -lt $indentStack[$indentStack.Count - 1]) {
            $indentStack.RemoveAt($indentStack.Count - 1)
        }
        if ($indentStack.Count -eq 0 -or $indent -gt $indentStack[$indentStack.Count - 1]) {
            $indentStack.Add($indent)
        }
        $depth = $indentStack.Count - 1
        $body = $line.Trim()
        $mapping = [Regex]::Match($body, '^(?<key>[^:]+?)\s*:\s*(?<value>.*)$')
        if ($mapping.Success) {
            $body = "$($mapping.Groups['key'].Value.Trim()):$($mapping.Groups['value'].Value.Trim())"
        }
        $canonical.Add("$depth|$body")
    }

    return $canonical -join "`n"
}

function Get-Sha256Hex {
    [OutputType([string])]
    param([Parameter(Mandatory = $true)][byte[]]$Bytes)

    $algorithm = [Security.Cryptography.SHA256]::Create()
    try {
        return [Convert]::ToHexString($algorithm.ComputeHash($Bytes)).ToLowerInvariant()
    } finally {
        $algorithm.Dispose()
    }
}

function Get-SourceFileFingerprint {
    [OutputType([object])]
    param([Parameter(Mandatory = $true)][System.IO.FileInfo]$File)

    $extension = $File.Extension.ToLowerInvariant()
    if ($extension -in @('.yaml', '.yml')) {
        $content = Get-Content -LiteralPath $File.FullName -Raw -Encoding utf8 -ErrorAction Stop
        $normalized = ConvertTo-NormalizedYamlContent -Content $content
        return [pscustomobject]@{
            Sha256 = Get-Sha256Hex -Bytes ([Text.Encoding]::UTF8.GetBytes($normalized))
            Method = 'yaml-normalized'
        }
    }

    if ($extension -eq '.bicep') {
        $bicep = Get-Command bicep -ErrorAction SilentlyContinue
        if ($bicep) {
            $compiled = @(& $bicep.Source build $File.FullName --stdout --no-restore 2>&1)
            if ($LASTEXITCODE -ne 0) {
                throw "Bicep compilation failed for '$($File.Name)': $($compiled -join ' ')"
            }
            $compiledText = $compiled -join "`n"
            try {
                $compiledJson = ConvertFrom-Json -InputObject $compiledText -ErrorAction Stop
                $compiledText = ConvertTo-Json -InputObject $compiledJson -Depth 100 -Compress
            } catch {
                $compiledText = $compiledText.Trim()
            }
            return [pscustomobject]@{
                Sha256 = Get-Sha256Hex -Bytes ([Text.Encoding]::UTF8.GetBytes($compiledText))
                Method = 'bicep-compiled'
            }
        }
    }

    return [pscustomobject]@{
        Sha256 = Get-Sha256Hex -Bytes ([IO.File]::ReadAllBytes($File.FullName))
        Method = 'file'
    }
}

function Get-SourceFingerprint {
    [OutputType([object])]
    param(
        [Parameter(Mandatory = $true)][string]$RepoRoot,
        [Parameter(Mandatory = $true)][string]$Pattern
    )

    $root = [IO.Path]::GetFullPath($RepoRoot)
    $files = @(Get-RepositorySourceFiles -RepoRoot $root -Pattern $Pattern)
    $parts = [System.Collections.Generic.List[string]]::new()
    $fingerprints = [System.Collections.Generic.List[object]]::new()
    $methods = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    foreach ($file in $files) {
        $relative = [IO.Path]::GetRelativePath($root, $file.FullName).Replace('\', '/')
        $fingerprint = Get-SourceFileFingerprint -File $file
        $fingerprints.Add($fingerprint)
        [void]$methods.Add($fingerprint.Method)
        $parts.Add("$relative|$($fingerprint.Sha256)")
    }

    $hash = if ($files.Count -eq 1) {
        $fingerprints[0].Sha256
    } else {
        Get-Sha256Hex -Bytes ([Text.Encoding]::UTF8.GetBytes(($parts -join "`n")))
    }
    return [pscustomobject]@{
        Sha256 = $hash
        Method = if ($methods.Count -eq 1) { @($methods)[0] } else { 'mixed' }
        Files = @($files | ForEach-Object { [IO.Path]::GetRelativePath($root, $_.FullName).Replace('\', '/') })
    }
}

function Set-MemorySourceFingerprints {
    [OutputType([string])]
    param(
        [Parameter(Mandatory = $true)][string]$Content,
        [Parameter(Mandatory = $true)][string]$RepoRoot
    )

    $newline = if ($Content.Contains("`r`n")) { "`r`n" } else { "`n" }
    $lines = [System.Collections.Generic.List[string]]::new()
    foreach ($line in [Regex]::Split($Content, "`r?`n")) {
        $lines.Add($line)
    }
    if ($lines.Count -lt 3 -or $lines[0].Trim() -ne '---') {
        throw 'Memory page front matter must start with ---'
    }

    $frontMatterEnd = -1
    for ($index = 1; $index -lt $lines.Count; $index++) {
        if ($lines[$index].Trim() -eq '---') {
            $frontMatterEnd = $index
            break
        }
    }
    if ($frontMatterEnd -lt 0) {
        throw 'Memory page front matter has no closing ---'
    }

    $sourcesIndex = -1
    for ($index = 1; $index -lt $frontMatterEnd; $index++) {
        if ($lines[$index].Trim() -eq 'sources:') {
            $sourcesIndex = $index
            break
        }
    }
    if ($sourcesIndex -lt 0) {
        throw 'Memory page requires a sources list before it can be reverified'
    }

    $sourceItems = [System.Collections.Generic.List[object]]::new()
    for ($index = $sourcesIndex + 1; $index -lt $frontMatterEnd; $index++) {
        $match = [Regex]::Match($lines[$index], '^\s{2}-\s*path:\s*(?<path>.+?)\s*$')
        if (-not $match.Success) {
            continue
        }

        $path = $match.Groups['path'].Value.Trim().Trim('"').Trim("'")
        $endIndex = $index + 1
        while ($endIndex -lt $frontMatterEnd -and
            ($lines[$endIndex].Length - $lines[$endIndex].TrimStart().Length) -gt 2) {
            $endIndex++
        }
        $sourceItems.Add([pscustomobject]@{ Index = $index; EndIndex = $endIndex; Path = $path })
    }
    if ($sourceItems.Count -eq 0) {
        throw 'Memory page requires path-based sources before it can be reverified'
    }

    foreach ($source in @($sourceItems | Sort-Object Index -Descending)) {
        $fingerprint = Get-SourceFingerprint -RepoRoot $RepoRoot -Pattern $source.Path
        $hashIndex = -1
        for ($index = $source.Index + 1; $index -lt [Math]::Min($source.EndIndex, $frontMatterEnd); $index++) {
            if ($lines[$index] -match '^\s{4}sha256\s*:') {
                $hashIndex = $index
                break
            }
        }
        if ($hashIndex -ge 0) {
            $lines[$hashIndex] = "    sha256: $($fingerprint.Sha256)"
        } else {
            $lines.Insert($source.Index + 1, "    sha256: $($fingerprint.Sha256)")
            $frontMatterEnd++
        }
    }

    $lastVerifiedIndex = -1
    for ($index = 1; $index -lt $frontMatterEnd; $index++) {
        if ($lines[$index] -match '^lastVerified\s*:') {
            $lastVerifiedIndex = $index
            break
        }
    }
    if ($lastVerifiedIndex -lt 0) {
        throw 'Memory page requires lastVerified before it can be reverified'
    }
    $lines[$lastVerifiedIndex] = "lastVerified: $(Get-Date -Format 'yyyy-MM-dd')"

    return [string]::Join($newline, $lines)
}
