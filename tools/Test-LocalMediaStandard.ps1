#requires -Version 7.0
# Recette locale sur un AppHost Aspire isolé. Les écritures et journaux de recette sont conservés.
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$app = "$root/src/Backend/Vole_Papillon_Damour.AppHost/Vole_Papillon_Damour.AppHost.csproj"
$state = (rtk proxy aspire describe --apphost $app --format Json --non-interactive --nologo | Out-String) | ConvertFrom-Json
function Local-Origin([string]$resource, [string]$endpoint) {
    $url = (($state.resources | Where-Object displayName -eq $resource).urls | Where-Object name -eq $endpoint).url
    if (-not $url -or ([Uri]$url).Host -notin @('localhost', '127.0.0.1')) { throw "Endpoint local $resource indisponible." }
    ([Uri]$url).GetLeftPart('Authority')
}
$api = Local-Origin api http
$kc = Local-Origin keycloak http
$admin = & "$root/tools/Get-LocalApiToken.ps1" -Persona admin -KeycloakBaseUrl $kc
$tri = & "$root/tools/Get-LocalApiToken.ps1" -Persona tri-volunteer -KeycloakBaseUrl $kc
$cash = & "$root/tools/Get-LocalApiToken.ps1" -Persona cashier -KeycloakBaseUrl $kc
$member = & "$root/tools/Get-LocalApiToken.ps1" -Persona member -KeycloakBaseUrl $kc

function Assert-Vpd($condition, [string]$message) { if (-not $condition) { throw "Assertion : $message" } }
function Call-Vpd([string]$method, [string]$path, [string]$token, $body = $null, [int]$expected = 200) {
    $headers = @{}
    if ($token) { $headers.Authorization = "Bearer $token" }
    $request = @{ Method = $method; Uri = "$api$path"; Headers = $headers; SkipHttpErrorCheck = $true }
    if ($null -ne $body) {
        $request.ContentType = 'application/json'
        $request.Body = ConvertTo-Json -InputObject $body -Depth 12 -Compress
    }
    $response = Invoke-WebRequest @request
    if ([int]$response.StatusCode -ne $expected) {
        $action = if ($body -and $body.ContainsKey('action')) { $body.action } else { '' }
        $detail = if ($response.Headers['Content-Type'] -match 'json') { [string]$response.Content } else { '' }
        throw "HTTP $($response.StatusCode) pour $method $path (geste $action), attendu $expected. $detail"
    }
    if ($expected -ge 400) { return }
    if ($response.Content) {
        $content = if ($response.Content -is [byte[]]) { [Text.Encoding]::UTF8.GetString($response.Content) } else { [string]$response.Content }
        try { return (ConvertFrom-Json -InputObject $content) }
        catch {
            if ($content -as [Guid]) { return $content }
            throw "Réponse inattendue pour $method $path."
        }
    }
}
function New-Id { [Guid]::NewGuid().ToString() }
function Stamp { [DateTime]::UtcNow.ToString('o') }
function Gesture($fair, $action, $extra) {
    $g = @{ operationId = New-Id; fairId = $fair; occurredAt = Stamp; action = $action }
    foreach ($key in $extra.Keys) { $g[$key] = $extra[$key] }
    $g
}
function New-Fair([string]$name, [DateTimeOffset]$start, [DateTimeOffset]$end) {
    $form = @{ Name=$name; EventType='Books'; Description='Recette locale médias'; DateStart=$start.ToString('o')
        DateEnd=$end.ToString('o'); City='Paris'; CityCode=75000; Road='Rue de test' }
    Invoke-RestMethod -Method Post -Uri "$api/asso-events" -Headers @{Authorization="Bearer $admin"} `
        -ContentType 'application/x-www-form-urlencoded' -Body $form
}
$sessions = @()
$editions = @()
$label = 'Recette médias ' + (New-Id).Substring(0,8)
try {
    $now = [DateTimeOffset]::UtcNow
    $fair = [string](New-Fair "$label actuelle" $now.AddHours(-1) $now.AddHours(1)).id
    $next = [string](New-Fair "$label prochaine" $now.AddDays(1) $now.AddDays(2)).id
    Assert-Vpd ($fair -as [Guid]) 'création de deux bourses ordinaires'
    $null = Call-Vpd GET '/scan/media/fairs' $member $null 403
    $null = Call-Vpd GET '/administration/media/preparations' $tri $null 403
    $null = Call-Vpd GET '/scan/media/fairs' $tri
    $open = Call-Vpd GET "/scan/media/fairs?openOnly=true&fairId=$fair" $cash
    Assert-Vpd (@($open.items | Where-Object id -eq $fair).Count -eq 1) 'bourse ouverte en caisse'
    $notOpen = Call-Vpd GET "/scan/media/fairs?openOnly=true&fairId=$next" $cash
    Assert-Vpd (@($notOpen.items).Count -eq 0) 'bourse future absente de la caisse'
    $session = Call-Vpd POST '/scan/sessions' $tri @{mode='NextFair'; targetAssoEventsId=$next; clientSessionId=(New-Id); startedAt=(Stamp)}
    $sessions += $session.scanSessionId
    $create = Gesture $next 1 @{title="$label disque"; disc=@{speed=3; diameter=2; material=2; artist='Artiste test'; label='Label test'; catalogueNumber='TEST-78'; discCount=1}}
    $disc = Call-Vpd POST '/scan/media/standard/operations' $tri $create
    $editions += $disc.editionId
    $replay = Call-Vpd POST '/scan/media/standard/operations' $tri $create
    Assert-Vpd ($replay.editionId -eq $disc.editionId) 'création idempotente'
    $keep = Gesture $next 2 @{editionId=$disc.editionId; kind=2; sessionId=$session.scanSessionId; condition=1; completeness=1}
    $null = Call-Vpd POST '/scan/media/standard/operations' $tri $keep
    $null = Call-Vpd POST '/scan/media/standard/operations' $tri $keep
    $detail = Call-Vpd GET "/administration/media/$($disc.editionId)" $admin
    Assert-Vpd ($detail.edition.quantity -eq 0) 'préparation hors stock disponible'
    $pending = Call-Vpd GET "/administration/media/preparations?fairId=$next" $admin
    Assert-Vpd (@($pending.items | Where-Object id -eq $keep.operationId).Count -eq 1) 'préparation visible'
    Assert-Vpd ($pending.items[0].editionTitle -eq "$label disque" -and $pending.items[0].fairName -eq "$label prochaine") 'préparation identifiable'
    $null = Call-Vpd POST "/scan/sessions/$($session.scanSessionId)/close" $tri @{closeReason='Manual'}
    $sessions = @()
    $transfer = @{operationId=(New-Id); destinationFairId=$fair; newPreparationId=(New-Id); note='Report de recette'}
    $null = Call-Vpd POST "/administration/media/preparations/$($keep.operationId)/change" $admin $transfer
    $null = Call-Vpd POST "/administration/media/preparations/$($keep.operationId)/change" $admin $transfer
    $release = @{operationId=(New-Id)}
    $null = Call-Vpd POST "/administration/media/preparations/$($transfer.newPreparationId)/release" $admin $release
    $null = Call-Vpd POST "/administration/media/preparations/$($transfer.newPreparationId)/release" $admin $release
    $detail = Call-Vpd GET "/administration/media/$($disc.editionId)" $admin
    Assert-Vpd ($detail.edition.quantity -eq 1) 'mise en rayon unique'
    $null = Call-Vpd PUT "/administration/media/$($disc.editionId)/publication" $admin @{published=$true} 204
    $public = Call-Vpd GET "/catalog/media/$($disc.editionId)" ''
    Assert-Vpd ($public.item.id -eq $disc.editionId) 'publication sans pilote'
    Assert-Vpd ($public.item.available -and $public.item.speed -eq 3 -and $public.item.material -eq 2) 'fiche publique du 78 tours'
    $matched = Call-Vpd GET "/catalog/media?kind=2&speed=3&search=$($public.item.reference)" ''
    Assert-Vpd ($matched.items.Count -eq 1 -and $matched.items[0].id -eq $disc.editionId) 'recherche par référence et vitesse'
    $otherKind = Call-Vpd GET "/catalog/media?kind=1&search=$($public.item.reference)" ''
    Assert-Vpd ($otherKind.items.Count -eq 0) 'séparation DVD et disques'
    $sale = Gesture $fair 4 @{editionId=$disc.editionId; kind=2; checkoutPassageId=(New-Id)}
    $null = Call-Vpd POST '/scan/media/standard/operations' $tri $sale 403
    $sold = Call-Vpd POST '/scan/media/standard/operations' $cash $sale
    $again = Call-Vpd POST '/scan/media/standard/operations' $cash $sale
    Assert-Vpd ($sold.deducted -eq 1 -and $again.deducted -eq 1) 'vente idempotente'
    $available = Call-Vpd GET "/catalog/media?kind=2&search=$($public.item.reference)" ''
    $exhausted = Call-Vpd GET "/catalog/media?kind=2&search=$($public.item.reference)&includeExhausted=true" ''
    Assert-Vpd ($available.items.Count -eq 0 -and $exhausted.items.Count -eq 1 -and !$exhausted.items[0].available) 'filtre des éditions épuisées'
    $extra = Gesture $fair 4 @{editionId=$disc.editionId; kind=2; checkoutPassageId=(New-Id)}
    $missing = Call-Vpd POST '/scan/media/standard/operations' $cash $extra
    Assert-Vpd ($missing.deducted -eq 0 -and $missing.missing -eq 1) 'écart de caisse'
    $null = Call-Vpd POST "/administration/media/sales/$($extra.operationId)/void" $admin @{operationId=(New-Id); note='Fin de recette'} 204
    $null = Call-Vpd POST "/administration/media/sales/$($sale.operationId)/void" $admin @{operationId=(New-Id); note='Fin de recette'} 204
    $closed = Gesture $next 4 @{editionId=$disc.editionId; kind=2; checkoutPassageId=(New-Id)}
    $null = Call-Vpd POST '/scan/media/standard/operations' $cash $closed 403
    $session = Call-Vpd POST '/scan/sessions' $tri @{mode='AvailableNow'; clientSessionId=(New-Id); startedAt=(Stamp)}
    $sessions += $session.scanSessionId
    $createDvd = Gesture $fair 1 @{title="$label DVD"; dvd=@{discCount=2; distributor='Éditeur test'; releaseYear=2020}}
    $dvd = Call-Vpd POST '/scan/media/standard/operations' $tri $createDvd
    $editions += $dvd.editionId
    $null = Call-Vpd GET "/catalog/media/$($dvd.editionId)" '' $null 404
    $incomplete = Gesture $fair 2 @{editionId=$dvd.editionId; kind=1; sessionId=$session.scanSessionId; condition=1; completeness=2}
    $null = Call-Vpd POST '/scan/media/standard/operations' $tri $incomplete 400
    $keepDvd = Gesture $fair 2 @{editionId=$dvd.editionId; kind=1; sessionId=$session.scanSessionId; condition=2; completeness=1}
    $null = Call-Vpd POST '/scan/media/standard/operations' $tri $keepDvd
    $reject = Gesture $fair 3 @{editionId=$dvd.editionId; kind=1; sessionId=$session.scanSessionId; note='Coffret incomplet'}
    $null = Call-Vpd POST '/scan/media/standard/operations' $tri $reject
    $null = Call-Vpd POST "/scan/sessions/$($session.scanSessionId)/close" $tri @{closeReason='Manual'}
    $sessions = @()

    # Simule une ancienne Scanette, puis rejoue ses gestes après fermeture de la fenêtre.
    $pilot = Call-Vpd PUT "/administration/media/pilots/$fair" $admin @{internalEnabled=$true; noticesEnabled=$false; publicEnabled=$false}
    try {
        $legacy = @{operationId=(New-Id); windowId=$pilot.windowId; occurredAt=(Stamp); action=1
            title="$label ancien DVD"; dvd=@{discCount=1}}
        $old = Call-Vpd POST '/scan/media/operations' $tri $legacy
        $editions += $old.editionId
    } finally {
        $null = Call-Vpd PUT "/administration/media/pilots/$fair" $admin @{internalEnabled=$false; noticesEnabled=$false; publicEnabled=$false}
    }
    $oldReplay = Call-Vpd POST '/scan/media/operations' $tri $legacy
    Assert-Vpd ($oldReplay.editionId -eq $old.editionId) 'reprise du protocole précédent'
    Write-Output "Recette médias ordinaire réussie, bourses $fair et $next."
} finally {
    foreach ($id in $sessions) {
        try { $null = Call-Vpd POST "/scan/sessions/$id/close" $tri @{closeReason='Manual'} } catch { Write-Warning 'Clôture de session à vérifier.' }
    }
    foreach ($id in $editions) {
        try { $null = Call-Vpd PUT "/administration/media/$id/publication" $admin @{published=$false} 204 } catch { Write-Warning 'Masquage de fiche à vérifier.' }
    }
}
