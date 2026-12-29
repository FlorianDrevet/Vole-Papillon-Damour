#requires -Version 7.0
# Recette sur Aspire local isolé. Crée une bourse et conserve ses journaux de test.
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$app = "$root/src/Backend/Vole_Papillon_Damour.AppHost/Vole_Papillon_Damour.AppHost.csproj"
$state = (rtk proxy aspire describe --apphost $app --format Json --non-interactive --nologo | Out-String) | ConvertFrom-Json
$kc = (($state.resources | Where-Object displayName -eq 'keycloak').urls | Where-Object name -eq 'http').url.TrimEnd('/')
$api = (($state.resources | Where-Object displayName -eq 'api').urls | Where-Object name -eq 'https').url.TrimEnd('/')
if ($kc) { $kc = ([Uri]$kc).GetLeftPart('Authority') }
if ($api) { $api = ([Uri]$api).GetLeftPart('Authority') }
if (-not $kc -or -not $api -or ([Uri]$kc).Host -notin @('localhost','127.0.0.1') -or ([Uri]$api).Host -notin @('localhost','127.0.0.1')) { throw 'Local Aspire endpoints unavailable' }
$admin = & "$root/tools/Get-LocalApiToken.ps1" -Persona admin -KeycloakBaseUrl $kc
$tri = & "$root/tools/Get-LocalApiToken.ps1" -Persona tri-volunteer -KeycloakBaseUrl $kc
$cash = & "$root/tools/Get-LocalApiToken.ps1" -Persona cashier -KeycloakBaseUrl $kc
$member = & "$root/tools/Get-LocalApiToken.ps1" -Persona member -KeycloakBaseUrl $kc
function Assert-Vpd($condition, [string]$message) {
    if (-not $condition) { throw "Assertion: $message" }
}
function Call-Vpd([string]$method, [string]$path, [string]$token, $body = $null, [int]$expected = 200) {
    $headers = @{}
    if ($token) { $headers.Authorization = "Bearer $token" }
    $args = @{ Method = $method; Uri = "$api$path"; Headers = $headers; UseBasicParsing = $true }
    if ($null -ne $body) {
        $args.ContentType = 'application/json'
        $args.Body = ConvertTo-Json -InputObject $body -Depth 12 -Compress
    }
    try {
        $response = Invoke-WebRequest @args
        $status = [int]$response.StatusCode
        if ($status -ne $expected) { throw "Unexpected HTTP $status for $method $path, expected $expected" }
        if ($response.Content) { return ($response.Content | ConvertFrom-Json) }
    } catch {
        if ($null -eq $_.Exception.Response) { throw }
        $status = [int]$_.Exception.Response.StatusCode
        if ($status -ne $expected) { throw "HTTP $status for $method $path, expected $expected" }
    }
}
function New-GuidText { [Guid]::NewGuid().ToString() }
function Utc-Stamp { [DateTime]::UtcNow.ToString('o') }
function Gesture($window, $action, $extra) {
    $g = @{ operationId = New-GuidText; windowId = $window; occurredAt = Utc-Stamp; action = $action }
    foreach ($key in $extra.Keys) { $g[$key] = $extra[$key] }
    $g
}
$sessionId = $null
$sessionClosed = $false
$fairId = $null
$dvdId = $null
$discId = $null
$label = 'Recette DVD vinyl ' + (New-GuidText).Substring(0,8)
try {
    Call-Vpd GET '/administration/media/pilots' '' $null 401
    Call-Vpd GET '/administration/media/pilots' $tri $null 403
    Call-Vpd GET '/administration/media/pilots' $member $null 403
    $form = @{
        Name = $label; EventType = 'Books'; Description = 'Bourse locale de recette'
        DateStart = [DateTimeOffset]::UtcNow.AddDays(1).ToString('o')
        DateEnd = [DateTimeOffset]::UtcNow.AddDays(2).ToString('o')
        City = 'Paris'; CityCode = 75000; Road = 'Rue de test'
    }
    $fair = Invoke-RestMethod -Method Post -Uri "$api/asso-events" -Headers @{Authorization="Bearer $admin"} -ContentType 'application/x-www-form-urlencoded' -Body $form
    $fairId = [string]$fair.id
    Assert-Vpd ($fairId -as [Guid]) 'creation de la bourse'
    $pilot = Call-Vpd GET "/administration/media/pilots/$fairId" $admin
    Assert-Vpd (-not $pilot.internalEnabled -and -not $pilot.publicEnabled) 'pilote ferme par defaut'
    $pilot = Call-Vpd PUT "/administration/media/pilots/$fairId" $admin @{internalEnabled=$true; noticesEnabled=$false; publicEnabled=$false}
    $window = [string]$pilot.windowId
    Assert-Vpd ($window -as [Guid]) 'fenetre active'
    Call-Vpd POST '/scan/media/operations' $cash (Gesture $window 1 @{title='Refuse'; dvd=@{discCount=1}}) 403
    $session = Call-Vpd POST '/scan/sessions' $tri @{mode='AvailableNow'; clientSessionId=(New-GuidText); startedAt=(Utc-Stamp)}
    $sessionId = [string]$session.scanSessionId
    Assert-Vpd ($sessionId -as [Guid]) 'session de tri'
    $createDvd = Gesture $window 1 @{title="$label DVD"; dvd=@{discCount=2; distributor='Edition test'; releaseYear=2020}}
    $dvd = Call-Vpd POST '/scan/media/operations' $tri $createDvd
    $dvdId = [string]$dvd.editionId
    $replayed = Call-Vpd POST '/scan/media/operations' $tri $createDvd
    Assert-Vpd ($dvdId -and $replayed.editionId -eq $dvdId) 'creation idempotente DVD'
    $createDisc = Gesture $window 1 @{title="$label Disque"; disc=@{speed=3; diameter=2; material=1; artist='Artiste test'; label='Label test'; catalogueNumber='TEST-78'; discCount=1}}
    $disc = Call-Vpd POST '/scan/media/operations' $tri $createDisc
    $discId = [string]$disc.editionId
    Assert-Vpd ($discId -as [Guid]) 'creation disque'
    $keep = Gesture $window 2 @{editionId=$dvdId; kind=1; sessionId=$sessionId}
    $null = Call-Vpd POST '/scan/media/operations' $tri $keep
    $null = Call-Vpd POST '/scan/media/operations' $tri $keep
    $null = Call-Vpd POST '/scan/media/operations' $tri (Gesture $window 2 @{editionId=$discId; kind=2; sessionId=$sessionId})
    $null = Call-Vpd POST '/scan/media/operations' $tri (Gesture $window 3 @{editionId=$discId; kind=2; sessionId=$sessionId})
    $detail = Call-Vpd GET "/administration/media/$dvdId" $admin
    Assert-Vpd ($detail.edition.quantity -eq 1) 'stock DVD apres rejeu'
    Call-Vpd POST '/scan/media/operations' $tri (Gesture $window 4 @{editionId=$dvdId; kind=1; checkoutPassageId=(New-GuidText)}) 403
    $sale = Gesture $window 4 @{editionId=$dvdId; kind=1; checkoutPassageId=(New-GuidText)}
    $sold = Call-Vpd POST '/scan/media/operations' $cash $sale
    $repeat = Call-Vpd POST '/scan/media/operations' $cash $sale
    Assert-Vpd ($sold.deducted -eq 1 -and $repeat.deducted -eq 1) 'vente idempotente'
    $extra = Gesture $window 4 @{editionId=$dvdId; kind=1; checkoutPassageId=(New-GuidText)}
    $missing = Call-Vpd POST '/scan/media/operations' $cash $extra
    Assert-Vpd ($missing.deducted -eq 0 -and $missing.missing -eq 1) 'ecart dernier exemplaire'
    $null = Call-Vpd POST '/scan/media/operations' $cash (Gesture $window 5 @{saleId=$sale.operationId; note='Annulation de recette'})
    $detail = Call-Vpd GET "/administration/media/$dvdId" $admin
    Assert-Vpd ($detail.edition.quantity -eq 1) 'annulation restaure stock'
    Add-Type -AssemblyName System.Net.Http
    $client = New-Object System.Net.Http.HttpClient
    try {
        $client.DefaultRequestHeaders.Authorization = New-Object System.Net.Http.Headers.AuthenticationHeaderValue('Bearer', $cash)
        $parallel = @((Gesture $window 4 @{editionId=$dvdId; kind=1; checkoutPassageId=(New-GuidText)}),
                      (Gesture $window 4 @{editionId=$dvdId; kind=1; checkoutPassageId=(New-GuidText)}))
        $tasks = @()
        foreach ($g in $parallel) {
            $json = ConvertTo-Json -InputObject $g -Depth 12 -Compress
            $content = New-Object System.Net.Http.StringContent($json, [Text.Encoding]::UTF8, 'application/json')
            $tasks += $client.PostAsync("$api/scan/media/operations", $content)
        }
        [Threading.Tasks.Task]::WaitAll([Threading.Tasks.Task[]]$tasks)
        $results = @()
        foreach ($task in $tasks) {
            $response = $task.Result
            Assert-Vpd ([int]$response.StatusCode -eq 200) ("vente concurrente HTTP " + [int]$response.StatusCode)
            $results += ($response.Content.ReadAsStringAsync().Result | ConvertFrom-Json)
        }
        Assert-Vpd (($results[0].deducted + $results[1].deducted) -eq 1 -and ($results[0].missing + $results[1].missing) -eq 1) 'deux caisses sur le dernier exemplaire'
        foreach ($g in $parallel) {
            $null = Call-Vpd POST "/administration/media/sales/$($g.operationId)/void" $admin @{operationId=(New-GuidText); note='Fin de test concurrent'} 204
        }
    } finally { $client.Dispose() }
    $diff = Call-Vpd GET "/administration/media/discrepancies?fairId=$fairId" $admin
    Assert-Vpd (@($diff.items).Count -ge 1) 'ecart visible'
    $null = Call-Vpd POST "/administration/media/discrepancies/$($extra.operationId)/resolve" $admin @{operationId=(New-GuidText); editionId=$dvdId; note='Rapprochement de recette'} 204
    $detail = Call-Vpd GET "/administration/media/$dvdId" $admin
    Assert-Vpd ($detail.edition.quantity -eq 0) 'rapprochement deduit un exemplaire'
    $null = Call-Vpd POST "/administration/media/sales/$($extra.operationId)/void" $admin @{operationId=(New-GuidText); note='Annulation de recette'} 204
    $detail = Call-Vpd GET "/administration/media/$dvdId" $admin
    Assert-Vpd ($detail.edition.quantity -eq 1) 'annulation rapprochee'
    $null = Call-Vpd POST "/administration/media/$dvdId/stock" $admin @{operationId=(New-GuidText); type=3; quantity=3; expectedQuantity=0; note='Comptage stale'} 409
    $null = Call-Vpd POST "/scan/sessions/$sessionId/close" $tri @{closeReason='Manual'}
    $sessionClosed = $true
    Call-Vpd GET "/catalog/media/$dvdId" '' $null 404
    $null = Call-Vpd PUT "/administration/media/$dvdId/publication" $admin @{published=$true} 204
    Call-Vpd GET "/catalog/media/$dvdId" '' $null 404
    $pilot = Call-Vpd PUT "/administration/media/pilots/$fairId" $admin @{internalEnabled=$true; noticesEnabled=$true; publicEnabled=$true}
    $public = Call-Vpd GET "/catalog/media/$dvdId" ''
    Assert-Vpd ($public.item.id -eq $dvdId) 'fiche publique publiee'
    $mixed = Call-Vpd GET ("/catalog/items?search=" + [Uri]::EscapeDataString($label) + "&pageSize=25") ''
    Assert-Vpd (@($mixed.items).Count -ge 1) 'recherche publique mixte'
    $notice = Call-Vpd POST '/scan/media/notices' $tri @{windowId=$window; kind=1; title='Le Pianiste'}
    Assert-Vpd ($null -ne $notice) 'recherche de notice interactive'
    $cache = Call-Vpd GET "/scan/media/cache?windowId=$window&pageSize=100" $tri
    Assert-Vpd ($null -ne $cache) 'cache de scan'
    $pilot = Call-Vpd PUT "/administration/media/pilots/$fairId" $admin @{internalEnabled=$false; noticesEnabled=$false; publicEnabled=$false}
    $null = Call-Vpd POST '/scan/media/operations' $tri $keep
    Call-Vpd POST '/scan/media/operations' $tri (Gesture $window 2 @{editionId=$dvdId; kind=1; sessionId=$sessionId}) 403
    Write-Output 'OK: droits, creation DVD/disque, tri, rejeu, vente, ecart, rapprochement, annulation, comptage, publication, notices, cache, arret et reprise.'
    Write-Output "Bourse locale de recette: $label ($fairId)"
} finally {
    if ($sessionId -and -not $sessionClosed) {
        try { $null = Call-Vpd POST "/scan/sessions/$sessionId/close" $tri @{closeReason='Manual'} } catch { Write-Output 'Attention: cloture de session a verifier.' }
    }
    if ($fairId) {
        try { $null = Call-Vpd PUT "/administration/media/pilots/$fairId" $admin @{internalEnabled=$false; noticesEnabled=$false; publicEnabled=$false} } catch { Write-Output 'Attention: arret du pilote de recette a verifier.' }
    }
    foreach ($id in @($dvdId, $discId)) {
        if ($id) { try { $null = Call-Vpd PUT "/administration/media/$id/publication" $admin @{published=$false} 204 } catch { Write-Output 'Attention: masquage de la fiche de recette a verifier.' } }
    }
}
