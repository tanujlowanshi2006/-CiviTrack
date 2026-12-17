# =====================================================================
# CiviTrack Read-Only PostgREST & Storage Security Verification
# (Windows PowerShell 5.1 compatible)
#
# WARNING:
#   This script tests ONLY direct Supabase PostgREST and Storage API
#   authorization boundaries. It does NOT replace browser-level E2E
#   testing (Next.js proxy redirects, SSR/RSC rendering, Server Actions,
#   UI Access Denied screens, or cookie-based session handling).
#
# Safety Guarantees:
#   - Uses ONLY NEXT_PUBLIC_SUPABASE_URL & NEXT_PUBLIC_SUPABASE_ANON_KEY
#     from local .env.local (NEVER service_role).
#   - Strictly read-only GET requests + temporary signed-URL probes
#     (creates/modifies NO database rows, officer states, or files).
#   - Never prints, logs, or saves passwords, JWTs, API keys, photo
#     paths, signed URLs, or HTTP response bodies (including on errors).
#   - Displays ONLY: Test, Endpoint, HttpStatus, RowCount, Result.
#
# Memory Note:
#   In .NET / PowerShell, System.String values (passwords, JWTs, keys)
#   are immutable in managed memory. Setting variables to $null and
#   calling [GC]::Collect() removes references and requests collection,
#   but does NOT guarantee immediate erasure of string bytes in process
#   memory (only Marshal.ZeroFreeBSTR zeroes the unmanaged BSTR).
#   Close this PowerShell window immediately after testing.
# =====================================================================

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Web.Extensions

$jsonSerializer = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$uuidRegex = '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
$results = New-Object System.Collections.Generic.List[object]
$supabaseUrl = $null
$anonKey = $null
$session = $null

function Add-Result {
  param(
    [string]$TestName,
    [string]$Endpoint,
    [string]$HttpStatus,
    [string]$RowCount,
    [string]$Status
  )
  $results.Add([pscustomobject]@{
    Test       = $TestName
    Endpoint   = $Endpoint
    HttpStatus = $HttpStatus
    RowCount   = $RowCount
    Result     = $Status
  }) | Out-Null
}

function Get-LocalAuthSession {
  param([string]$AccountLabel)
  $email = Read-Host "Enter existing $AccountLabel email (or press Enter to skip)"
  if ([string]::IsNullOrWhiteSpace($email)) { return $null }

  $secPw = Read-Host "Enter password for $AccountLabel (hidden)" -AsSecureString
  $bstr = [IntPtr]::Zero
  $plainPw = $null
  $body = $null
  try {
    $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secPw)
    $plainPw = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)

    $body = @{ email = $email.Trim(); password = $plainPw } | ConvertTo-Json -Compress
    $resp = Invoke-WebRequest -UseBasicParsing -Method Post `
      -Uri "$supabaseUrl/auth/v1/token?grant_type=password" `
      -Headers @{ apikey = $anonKey; "Content-Type" = "application/json" } `
      -Body $body

    $parsed = $jsonSerializer.DeserializeObject([string]$resp.Content)
    if (
      $parsed -is [System.Collections.IDictionary] -and
      $parsed.ContainsKey("access_token") -and
      $parsed.ContainsKey("user") -and
      $parsed["user"] -is [System.Collections.IDictionary] -and
      $parsed["user"].ContainsKey("id") -and
      -not [string]::IsNullOrWhiteSpace([string]$parsed["access_token"]) -and
      -not [string]::IsNullOrWhiteSpace([string]$parsed["user"]["id"])
    ) {
      return [pscustomobject]@{
        Token  = [string]$parsed["access_token"]
        UserId = [string]$parsed["user"]["id"]
      }
    }
    Write-Warning "Sign-in for $AccountLabel did not return a valid session. Marking dependent tests NOT TESTED."
    return $null
  } catch [System.Net.WebException] {
    $code = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode.value__ } else { "NETWORK_ERR" }
    Write-Warning "Sign-in failed for $AccountLabel (HTTP $code). Response body suppressed. Marking dependent tests NOT TESTED."
    return $null
  } catch {
    Write-Warning "Sign-in failed for $AccountLabel. Details suppressed. Marking dependent tests NOT TESTED."
    return $null
  } finally {
    if ($bstr -ne [IntPtr]::Zero) {
      [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
    }
    $plainPw = $null
    $secPw = $null
    $body = $null
  }
}

function Invoke-PostgRestJsonArray {
  param(
    [string]$PathAndQuery,
    [string]$Token
  )
  try {
    $resp = Invoke-WebRequest -UseBasicParsing -Method Get `
      -Uri "$supabaseUrl$PathAndQuery" `
      -Headers @{
        apikey        = $anonKey
        Authorization = "Bearer $Token"
        Accept        = "application/json"
      }
    $code = [int]$resp.StatusCode
    if ($code -ne 200) {
      return [pscustomobject]@{ Ok = $false; HttpStatus = [string]$code; IsValidArray = $false; Items = $null }
    }
    $raw = if ($null -ne $resp.Content) { [string]$resp.Content } else { "" }
    if ([string]::IsNullOrWhiteSpace($raw)) {
      return [pscustomobject]@{ Ok = $false; HttpStatus = "200"; IsValidArray = $false; Items = $null }
    }
    $parsed = $jsonSerializer.DeserializeObject($raw)
    if ($parsed -is [System.Object[]]) {
      return [pscustomobject]@{ Ok = $true; HttpStatus = "200"; IsValidArray = $true; Items = $parsed }
    }
    return [pscustomobject]@{ Ok = $false; HttpStatus = "200"; IsValidArray = $false; Items = $null }
  } catch [System.Net.WebException] {
    $code = if ($_.Exception.Response) { [string]([int]$_.Exception.Response.StatusCode.value__) } else { "ERR" }
    return [pscustomobject]@{ Ok = $false; HttpStatus = $code; IsValidArray = $false; Items = $null }
  } catch {
    return [pscustomobject]@{ Ok = $false; HttpStatus = "ERR"; IsValidArray = $false; Items = $null }
  }
}

function Get-VerifiedRoleState {
  param(
    [string]$UserId,
    [string]$Token
  )
  $role = $null
  $hasOfficerRow = $false
  $hasValidActiveFlag = $false
  $isActiveOfficer = $null

  $prof = Invoke-PostgRestJsonArray -PathAndQuery "/rest/v1/profiles?id=eq.$UserId&select=id,role" -Token $Token
  if ($prof.IsValidArray -and $prof.Items.Length -eq 1 -and $prof.Items[0] -is [System.Collections.IDictionary]) {
    if ($prof.Items[0].ContainsKey("role") -and ($prof.Items[0]["role"] -is [string])) {
      $role = [string]$prof.Items[0]["role"]
    }
  }

  if ($role -eq "officer") {
    $off = Invoke-PostgRestJsonArray -PathAndQuery "/rest/v1/officers?user_id=eq.$UserId&select=user_id,is_active" -Token $Token
    if ($off.IsValidArray -and $off.Items.Length -eq 1 -and $off.Items[0] -is [System.Collections.IDictionary]) {
      $hasOfficerRow = $true
      # Strictly accept ONLY a real JSON Boolean (never cast null/missing/string to [bool])
      if ($off.Items[0].ContainsKey("is_active") -and ($off.Items[0]["is_active"] -is [bool])) {
        $hasValidActiveFlag = $true
        $isActiveOfficer = $off.Items[0]["is_active"]
      }
    }
  }

  return [pscustomobject]@{
    Role               = $role
    HasOfficerRow      = $hasOfficerRow
    HasValidActiveFlag = $hasValidActiveFlag
    IsActiveOfficer    = $isActiveOfficer
  }
}

function Get-ValidatedOwnedPhotoPath {
  param(
    [string]$RawPath,
    [string]$OwnerUserId
  )
  if ([string]::IsNullOrWhiteSpace($RawPath) -or [string]::IsNullOrWhiteSpace($OwnerUserId)) {
    return $null
  }
  $normalized = $RawPath.Trim().TrimStart("/")
  if (
    [string]::IsNullOrWhiteSpace($normalized) -or
    $normalized.Contains("\") -or
    $normalized.Contains("..") -or
    $normalized.Contains("?") -or
    $normalized.Contains("#")
  ) {
    return $null
  }
  $segments = $normalized -split "/"
  if ($segments.Length -lt 2) { return $null }
  foreach ($seg in $segments) {
    if ([string]::IsNullOrWhiteSpace($seg) -or $seg -eq ".") { return $null }
  }
  if ($segments[0].ToLowerInvariant() -ne $OwnerUserId.ToLowerInvariant()) {
    return $null
  }
  return $normalized
}

function Test-CitizenARelatedTableBaseline {
  param(
    [string]$BaselineLabel,
    [string]$PathAndQuery,
    [string]$DisplayEndpoint,
    [string]$Token
  )
  $res = Invoke-PostgRestJsonArray -PathAndQuery $PathAndQuery -Token $Token
  if ($res.HttpStatus -eq "200" -and $res.IsValidArray) {
    $count = $res.Items.Length
    if ($count -ge 1) {
      Add-Result -TestName $BaselineLabel -Endpoint $DisplayEndpoint -HttpStatus "200" -RowCount ([string]$count) -Status "PASS"
      return $true
    } else {
      # Zero rows exist for this complaint -> dependent tests must be NOT TESTED (no false PASS)
      Add-Result -TestName $BaselineLabel -Endpoint $DisplayEndpoint -HttpStatus "200" -RowCount "0" -Status "NOT TESTED"
      return $false
    }
  }
  Add-Result -TestName $BaselineLabel -Endpoint $DisplayEndpoint -HttpStatus $res.HttpStatus -RowCount "N/A" -Status "NOT TESTED"
  return $false
}

function Test-PostgRestDenied {
  param(
    [string]$TestName,
    [string]$PathAndQuery,
    [string]$DisplayEndpoint,
    [string]$Token,
    [bool]$BaselineHasRows
  )
  if (-not $BaselineHasRows) {
    Add-Result -TestName $TestName -Endpoint $DisplayEndpoint -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
    return
  }

  $res = Invoke-PostgRestJsonArray -PathAndQuery $PathAndQuery -Token $Token
  if ($res.HttpStatus -eq "200") {
    if ($res.IsValidArray) {
      $count = $res.Items.Length
      $verdict = if ($count -eq 0) { "PASS" } else { "FAIL" }
      Add-Result -TestName $TestName -Endpoint $DisplayEndpoint -HttpStatus "200" -RowCount ([string]$count) -Status $verdict
    } else {
      # Empty body, JSON null, malformed JSON, or non-array -> FAIL
      Add-Result -TestName $TestName -Endpoint $DisplayEndpoint -HttpStatus "200" -RowCount "INVALID" -Status "FAIL"
    }
  } elseif ($res.HttpStatus -in @("401", "403")) {
    Add-Result -TestName $TestName -Endpoint $DisplayEndpoint -HttpStatus $res.HttpStatus -RowCount "0" -Status "PASS"
  } else {
    Add-Result -TestName $TestName -Endpoint $DisplayEndpoint -HttpStatus $res.HttpStatus -RowCount "N/A" -Status "FAIL"
  }
}

function Test-StorageCitizenABaseline {
  param(
    [string]$NormalizedOwnedPhotoPath,
    [string]$Token
  )
  $encodedPath = ($NormalizedOwnedPhotoPath -split "/" | ForEach-Object { [Uri]::EscapeDataString($_) }) -join "/"
  $signPath = "/storage/v1/object/sign/issue-photos/$encodedPath"
  $statusCode = "ERR"
  $confirmed = $false

  try {
    $resp = Invoke-WebRequest -UseBasicParsing -Method Post `
      -Uri "$supabaseUrl$signPath" `
      -Headers @{
        apikey         = $anonKey
        Authorization  = "Bearer $Token"
        "Content-Type" = "application/json"
      } `
      -Body '{"expiresIn":60}'
    $code = [int]$resp.StatusCode
    $statusCode = [string]$code
    if ($code -eq 200 -and -not [string]::IsNullOrWhiteSpace([string]$resp.Content)) {
      $parsed = $jsonSerializer.DeserializeObject([string]$resp.Content)
      if ($parsed -is [System.Collections.IDictionary]) {
        $hasSigned = ($parsed.ContainsKey("signedURL") -and -not [string]::IsNullOrWhiteSpace([string]$parsed["signedURL"])) -or
                     ($parsed.ContainsKey("signedUrl") -and -not [string]::IsNullOrWhiteSpace([string]$parsed["signedUrl"]))
        if ($hasSigned) { $confirmed = $true }
      }
    }
  } catch [System.Net.WebException] {
    if ($_.Exception.Response) {
      $statusCode = [string]([int]$_.Exception.Response.StatusCode.value__)
    }
  } catch {
    $confirmed = $false
  }

  Add-Result `
    -TestName "0b. Citizen A -> Photo Baseline" `
    -Endpoint "/storage/v1/object/sign/issue-photos/<path>" `
    -HttpStatus $statusCode `
    -RowCount "N/A" `
    -Status $(if ($confirmed) { "PASS" } else { "NOT TESTED" })

  return $confirmed
}

function Get-StorageDeniedVerdict {
  param(
    [int]$HttpCode,
    [System.Net.WebResponse]$WebResponse,
    [string]$ErrorDetailsMessage = $null,
    [bool]$BaselineConfirmed = $false,
    [switch]$IsPublicEndpoint
  )
  # Direct HTTP 401/403 -> confirmed authorization denial -> PASS (only when baseline confirmed).
  if ($HttpCode -in @(401, 403) -and $BaselineConfirmed) { return "PASS" }

  # Supabase Storage v1 wraps RLS-masked 403/404 denials inside outer HTTP 400.
  # Mark PASS ONLY when Citizen A's exact photo baseline was confirmed AND the
  # inner JSON explicitly indicates access denial / object masking.
  if ($HttpCode -eq 400 -and $BaselineConfirmed -and (-not [string]::IsNullOrWhiteSpace($ErrorDetailsMessage) -or $null -ne $WebResponse)) {
    $rawBody = $ErrorDetailsMessage
    $stream = $null
    $reader = $null
    try {
      if ([string]::IsNullOrWhiteSpace($rawBody) -and $null -ne $WebResponse) {
        $stream = $WebResponse.GetResponseStream()
        if ($null -ne $stream) {
          if ($stream.CanSeek) { $stream.Position = 0 }
          $reader = New-Object System.IO.StreamReader($stream)
          $rawBody = $reader.ReadToEnd()
        }
      }
      if (-not [string]::IsNullOrWhiteSpace($rawBody)) {
        $parsed = $jsonSerializer.DeserializeObject($rawBody)
        if ($parsed -is [System.Collections.IDictionary]) {
          $innerCode = if ($parsed.ContainsKey("statusCode") -and $null -ne $parsed["statusCode"]) {
            ([string]$parsed["statusCode"]).Trim()
          } else { "" }
          $innerErr = if ($parsed.ContainsKey("error") -and $null -ne $parsed["error"]) {
            ([string]$parsed["error"]).Trim().ToLowerInvariant()
          } else { "" }

          $isMaskedNotFound = ($innerCode -eq "404") -and (
            $innerErr -in @("not_found", "object not found") -or
            ($IsPublicEndpoint -and $innerErr -eq "bucket not found")
          )
          $isUnauthorized = ($innerCode -in @("401", "403")) -and (
            $innerErr -in @("unauthorized", "forbidden", "access denied")
          )

          if ($isMaskedNotFound -or $isUnauthorized) {
            return "PASS"
          }
        }
      }
    } catch {
      # Malformed JSON or unreadable stream -> NOT TESTED (never print raw body)
      return "NOT TESTED"
    } finally {
      if ($null -ne $reader) { $reader.Dispose() }
      if ($null -ne $stream) { $stream.Dispose() }
      $rawBody = $null
    }
    return "NOT TESTED"
  }

  if ($HttpCode -in @(400, 404)) { return "NOT TESTED" }
  return "FAIL"
}

function Test-StorageDenied {
  param(
    [string]$TestName,
    [string]$NormalizedOwnedPhotoPath,
    [string]$Token,
    [bool]$BaselineConfirmed = $false
  )
  $encodedPath = ($NormalizedOwnedPhotoPath -split "/" | ForEach-Object { [Uri]::EscapeDataString($_) }) -join "/"

  # 1) Signed URL probe (read-only; any HTTP 2xx -> FAIL)
  $signPath = "/storage/v1/object/sign/issue-photos/$encodedPath"
  $statusCode = "ERR"; $verdict = "FAIL"
  try {
    $resp = Invoke-WebRequest -UseBasicParsing -Method Post `
      -Uri "$supabaseUrl$signPath" `
      -Headers @{
        apikey         = $anonKey
        Authorization  = "Bearer $Token"
        "Content-Type" = "application/json"
      } `
      -Body '{"expiresIn":60}'
    $statusCode = [string]([int]$resp.StatusCode)
    $verdict = "FAIL"
  } catch [System.Net.WebException] {
    if ($_.Exception.Response) {
      $code = [int]$_.Exception.Response.StatusCode.value__
      $statusCode = [string]$code
      $errMsg = if ($_.ErrorDetails) { [string]$_.ErrorDetails.Message } else { $null }
      $verdict = Get-StorageDeniedVerdict -HttpCode $code -WebResponse $_.Exception.Response -ErrorDetailsMessage $errMsg -BaselineConfirmed $BaselineConfirmed
      $errMsg = $null
    }
  } catch {
    $verdict = "FAIL"
  }
  Add-Result -TestName "$TestName (Sign)" -Endpoint "/storage/v1/object/sign/issue-photos/<path>" -HttpStatus $statusCode -RowCount "N/A" -Status $verdict

  # 2) Authenticated object fetch (any HTTP 2xx -> FAIL)
  $authPath = "/storage/v1/object/authenticated/issue-photos/$encodedPath"
  $statusCode = "ERR"; $verdict = "FAIL"
  try {
    $resp = Invoke-WebRequest -UseBasicParsing -Method Get `
      -Uri "$supabaseUrl$authPath" `
      -Headers @{ apikey = $anonKey; Authorization = "Bearer $Token" }
    $statusCode = [string]([int]$resp.StatusCode)
    $verdict = "FAIL"
  } catch [System.Net.WebException] {
    if ($_.Exception.Response) {
      $code = [int]$_.Exception.Response.StatusCode.value__
      $statusCode = [string]$code
      $errMsg = if ($_.ErrorDetails) { [string]$_.ErrorDetails.Message } else { $null }
      $verdict = Get-StorageDeniedVerdict -HttpCode $code -WebResponse $_.Exception.Response -ErrorDetailsMessage $errMsg -BaselineConfirmed $BaselineConfirmed
      $errMsg = $null
    }
  } catch {
    $verdict = "FAIL"
  }
  Add-Result -TestName "$TestName (Auth Fetch)" -Endpoint "/storage/v1/object/authenticated/issue-photos/<path>" -HttpStatus $statusCode -RowCount "N/A" -Status $verdict

  # 3) Public URL fetch without JWT (any HTTP 2xx -> FAIL)
  $pubPath = "/storage/v1/object/public/issue-photos/$encodedPath"
  $statusCode = "ERR"; $verdict = "FAIL"
  try {
    $resp = Invoke-WebRequest -UseBasicParsing -Method Get -Uri "$supabaseUrl$pubPath"
    $statusCode = [string]([int]$resp.StatusCode)
    $verdict = "FAIL"
  } catch [System.Net.WebException] {
    if ($_.Exception.Response) {
      $code = [int]$_.Exception.Response.StatusCode.value__
      $statusCode = [string]$code
      $errMsg = if ($_.ErrorDetails) { [string]$_.ErrorDetails.Message } else { $null }
      $verdict = Get-StorageDeniedVerdict -HttpCode $code -WebResponse $_.Exception.Response -ErrorDetailsMessage $errMsg -BaselineConfirmed $BaselineConfirmed -IsPublicEndpoint
      $errMsg = $null
    }
  } catch {
    $verdict = "FAIL"
  }
  Add-Result -TestName "$TestName (Public Fetch)" -Endpoint "/storage/v1/object/public/issue-photos/<path>" -HttpStatus $statusCode -RowCount "N/A" -Status $verdict
}

try {
  # Load ONLY public URL + anon/publishable key from local .env.local
  if (-not (Test-Path ".env.local")) { throw ".env.local not found in current directory." }
  foreach ($line in Get-Content ".env.local") {
    if ($line -match '^\s*NEXT_PUBLIC_SUPABASE_URL\s*=\s*(.+?)\s*$') {
      $supabaseUrl = $Matches[1].Trim('"', "'").TrimEnd("/")
    } elseif ($line -match '^\s*NEXT_PUBLIC_SUPABASE_ANON_KEY\s*=\s*(.+?)\s*$') {
      $anonKey = $Matches[1].Trim('"', "'")
    }
  }
  if (-not $supabaseUrl -or -not $anonKey) {
    throw "NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY missing in .env.local."
  }

  $issueId      = (Read-Host "Enter Citizen A's complaint UUID (ISSUE_ID)").Trim()
  $rawPhotoPath = (Read-Host "Enter Citizen A's private photo path (<uid>/<file>, or Enter to skip)").Trim()

  # --- Step 0: Citizen A Complaint, Related-Table, & Photo Baselines ---
  $tableBaseline = @{
    issues             = $false
    status_history     = $false
    comments           = $false
    upvotes            = $false
    notifications      = $false
    complaint_feedback = $false
  }
  $photoBaselineConfirmed     = $false
  $validatedPhotoPath         = $null
  $citizenAUserId             = $null
  $assignmentStateKnown       = $false
  $baselineAssignedOfficerId  = $null

  if ($issueId -notmatch $uuidRegex) {
    Write-Warning "Supplied ISSUE_ID is not a valid UUID. Marking all baselines and dependent tests NOT TESTED."
    Add-Result -TestName "0a. Citizen A -> issues Baseline"         -Endpoint "/rest/v1/issues"             -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
    Add-Result -TestName "0b. Citizen A -> Photo Baseline"          -Endpoint "/storage/v1/object/sign/issue-photos/<path>" -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
    Add-Result -TestName "0c. Citizen A -> status_history Baseline" -Endpoint "/rest/v1/status_history"     -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
    Add-Result -TestName "0d. Citizen A -> comments Baseline"       -Endpoint "/rest/v1/comments"           -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
    Add-Result -TestName "0e. Citizen A -> upvotes Baseline"        -Endpoint "/rest/v1/upvotes"            -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
    Add-Result -TestName "0f. Citizen A -> notifications Baseline"  -Endpoint "/rest/v1/notifications"      -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
    Add-Result -TestName "0g. Citizen A -> feedback Baseline"       -Endpoint "/rest/v1/complaint_feedback" -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
  } else {
    $session = Get-LocalAuthSession -AccountLabel "Citizen A (complaint, related-table, & photo baselines)"
    if ($session) {
      $citizenAUserId = $session.UserId
      $baseRes = Invoke-PostgRestJsonArray `
        -PathAndQuery "/rest/v1/issues?id=eq.$issueId&select=id,reporter_id,assigned_officer_id" `
        -Token $session.Token

      if (
        $baseRes.HttpStatus -eq "200" -and
        $baseRes.IsValidArray -and
        $baseRes.Items.Length -eq 1 -and
        $baseRes.Items[0] -is [System.Collections.IDictionary] -and
        ([string]$baseRes.Items[0]["id"]).ToLowerInvariant() -eq $issueId.ToLowerInvariant() -and
        ([string]$baseRes.Items[0]["reporter_id"]).ToLowerInvariant() -eq $citizenAUserId.ToLowerInvariant()
      ) {
        $tableBaseline["issues"] = $true
        if ($baseRes.Items[0].ContainsKey("assigned_officer_id")) {
          $rawAssigned = $baseRes.Items[0]["assigned_officer_id"]
          if ($null -eq $rawAssigned -or [string]::IsNullOrWhiteSpace([string]$rawAssigned)) {
            $assignmentStateKnown      = $true
            $baselineAssignedOfficerId = $null
          } elseif (([string]$rawAssigned).Trim() -match $uuidRegex) {
            $assignmentStateKnown      = $true
            $baselineAssignedOfficerId = ([string]$rawAssigned).Trim()
          }
        }
        Add-Result -TestName "0a. Citizen A -> issues Baseline" -Endpoint "/rest/v1/issues" -HttpStatus "200" -RowCount "1" -Status "PASS"

        # Verify at least 1 existing row per related table before running unauthorized isolation tests
        $tableBaseline["status_history"]     = Test-CitizenARelatedTableBaseline -BaselineLabel "0c. Citizen A -> status_history Baseline" -PathAndQuery "/rest/v1/status_history?issue_id=eq.$issueId&select=id"         -DisplayEndpoint "/rest/v1/status_history"     -Token $session.Token
        $tableBaseline["comments"]           = Test-CitizenARelatedTableBaseline -BaselineLabel "0d. Citizen A -> comments Baseline"       -PathAndQuery "/rest/v1/comments?issue_id=eq.$issueId&select=id"               -DisplayEndpoint "/rest/v1/comments"           -Token $session.Token
        $tableBaseline["upvotes"]            = Test-CitizenARelatedTableBaseline -BaselineLabel "0e. Citizen A -> upvotes Baseline"        -PathAndQuery "/rest/v1/upvotes?issue_id=eq.$issueId&select=issue_id"          -DisplayEndpoint "/rest/v1/upvotes"            -Token $session.Token
        $tableBaseline["notifications"]      = Test-CitizenARelatedTableBaseline -BaselineLabel "0f. Citizen A -> notifications Baseline"  -PathAndQuery "/rest/v1/notifications?issue_id=eq.$issueId&select=id"          -DisplayEndpoint "/rest/v1/notifications"      -Token $session.Token
        $tableBaseline["complaint_feedback"] = Test-CitizenARelatedTableBaseline -BaselineLabel "0g. Citizen A -> feedback Baseline"       -PathAndQuery "/rest/v1/complaint_feedback?complaint_id=eq.$issueId&select=id" -DisplayEndpoint "/rest/v1/complaint_feedback" -Token $session.Token
      } else {
        $rc = if ($baseRes.IsValidArray) { [string]$baseRes.Items.Length } else { "N/A" }
        Add-Result -TestName "0a. Citizen A -> issues Baseline"         -Endpoint "/rest/v1/issues"             -HttpStatus $baseRes.HttpStatus -RowCount $rc -Status "NOT TESTED"
        Add-Result -TestName "0c. Citizen A -> status_history Baseline" -Endpoint "/rest/v1/status_history"     -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
        Add-Result -TestName "0d. Citizen A -> comments Baseline"       -Endpoint "/rest/v1/comments"           -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
        Add-Result -TestName "0e. Citizen A -> upvotes Baseline"        -Endpoint "/rest/v1/upvotes"            -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
        Add-Result -TestName "0f. Citizen A -> notifications Baseline"  -Endpoint "/rest/v1/notifications"      -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
        Add-Result -TestName "0g. Citizen A -> feedback Baseline"       -Endpoint "/rest/v1/complaint_feedback" -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
      }

      # Validate photo ownership path starts with Citizen A's exact user ID + '/'
      $validatedPhotoPath = Get-ValidatedOwnedPhotoPath -RawPath $rawPhotoPath -OwnerUserId $citizenAUserId
      if ($validatedPhotoPath) {
        $photoBaselineConfirmed = Test-StorageCitizenABaseline -NormalizedOwnedPhotoPath $validatedPhotoPath -Token $session.Token
      } else {
        if (-not [string]::IsNullOrWhiteSpace($rawPhotoPath)) {
          Write-Warning "Supplied photo path failed ownership or format validation (must start with Citizen A's user ID + '/'). Marking photo tests NOT TESTED."
        }
        Add-Result -TestName "0b. Citizen A -> Photo Baseline" -Endpoint "/storage/v1/object/sign/issue-photos/<path>" -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
      }

      $session = $null
    } else {
      Add-Result -TestName "0a. Citizen A -> issues Baseline"         -Endpoint "/rest/v1/issues"             -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
      Add-Result -TestName "0b. Citizen A -> Photo Baseline"          -Endpoint "/storage/v1/object/sign/issue-photos/<path>" -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
      Add-Result -TestName "0c. Citizen A -> status_history Baseline" -Endpoint "/rest/v1/status_history"     -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
      Add-Result -TestName "0d. Citizen A -> comments Baseline"       -Endpoint "/rest/v1/comments"           -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
      Add-Result -TestName "0e. Citizen A -> upvotes Baseline"        -Endpoint "/rest/v1/upvotes"            -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
      Add-Result -TestName "0f. Citizen A -> notifications Baseline"  -Endpoint "/rest/v1/notifications"      -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
      Add-Result -TestName "0g. Citizen A -> feedback Baseline"       -Endpoint "/rest/v1/complaint_feedback" -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
    }
  }

  # --- Test 1 & Test 2: Citizen B ---
  if (-not $tableBaseline["issues"] -and -not $photoBaselineConfirmed) {
    Add-Result -TestName "1. Citizen B -> Complaint Isolation" -Endpoint "PostgREST" -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
    Add-Result -TestName "2. Citizen B -> Private Photo"       -Endpoint "/storage/v1/object/*/issue-photos/<path>" -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
  } else {
    $session = Get-LocalAuthSession -AccountLabel "Citizen B"
    if ($session) {
      $bState = Get-VerifiedRoleState -UserId $session.UserId -Token $session.Token
      $isDistinctCitizenB = ($bState.Role -eq "citizen") -and ($session.UserId.ToLowerInvariant() -ne $citizenAUserId.ToLowerInvariant())

      if (-not $isDistinctCitizenB) {
        Write-Warning "Entered Citizen B account could not be confirmed as a distinct citizen role. Marking Citizen B tests NOT TESTED."
        Add-Result -TestName "1-2. Citizen B Tests" -Endpoint "Prerequisite (distinct citizen)" -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
      } else {
        Test-PostgRestDenied -TestName "1a. Citizen B -> issues"         -PathAndQuery "/rest/v1/issues?id=eq.$issueId&select=id"                        -DisplayEndpoint "/rest/v1/issues"             -Token $session.Token -BaselineHasRows $tableBaseline["issues"]
        Test-PostgRestDenied -TestName "1b. Citizen B -> status_history" -PathAndQuery "/rest/v1/status_history?issue_id=eq.$issueId&select=id"         -DisplayEndpoint "/rest/v1/status_history"     -Token $session.Token -BaselineHasRows $tableBaseline["status_history"]
        Test-PostgRestDenied -TestName "1c. Citizen B -> comments"       -PathAndQuery "/rest/v1/comments?issue_id=eq.$issueId&select=id"               -DisplayEndpoint "/rest/v1/comments"           -Token $session.Token -BaselineHasRows $tableBaseline["comments"]
        Test-PostgRestDenied -TestName "1d. Citizen B -> upvotes"        -PathAndQuery "/rest/v1/upvotes?issue_id=eq.$issueId&select=issue_id"          -DisplayEndpoint "/rest/v1/upvotes"            -Token $session.Token -BaselineHasRows $tableBaseline["upvotes"]
        Test-PostgRestDenied -TestName "1e. Citizen B -> notifications"  -PathAndQuery "/rest/v1/notifications?issue_id=eq.$issueId&select=id"          -DisplayEndpoint "/rest/v1/notifications"      -Token $session.Token -BaselineHasRows $tableBaseline["notifications"]
        Test-PostgRestDenied -TestName "1f. Citizen B -> feedback"       -PathAndQuery "/rest/v1/complaint_feedback?complaint_id=eq.$issueId&select=id" -DisplayEndpoint "/rest/v1/complaint_feedback" -Token $session.Token -BaselineHasRows $tableBaseline["complaint_feedback"]

        if ($photoBaselineConfirmed) {
          Test-StorageDenied -TestName "2. Citizen B -> Private Photo" -NormalizedOwnedPhotoPath $validatedPhotoPath -Token $session.Token -BaselineConfirmed $photoBaselineConfirmed
        } else {
          Add-Result -TestName "2. Citizen B -> Private Photo" -Endpoint "/storage/v1/object/*/issue-photos/<path>" -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
        }
      }
      $session = $null
    } else {
      Add-Result -TestName "1-2. Citizen B Tests" -Endpoint "PostgREST + Storage" -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
    }
  }

  # --- Test 3: Existing Inactive Officer (strictly verified role='officer' & Boolean is_active=false) ---
  if (-not $tableBaseline["issues"]) {
    Add-Result -TestName "3. Inactive Officer Tests" -Endpoint "PostgREST + Storage" -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
  } else {
    $session = Get-LocalAuthSession -AccountLabel "Inactive Officer (existing only; Enter to skip)"
    if ($session) {
      $offState = Get-VerifiedRoleState -UserId $session.UserId -Token $session.Token
      if ($offState.Role -eq "officer" -and $offState.HasOfficerRow -and $offState.HasValidActiveFlag -and ($offState.IsActiveOfficer -eq $false)) {
        Test-PostgRestDenied -TestName "3a. Inactive Officer -> issues"         -PathAndQuery "/rest/v1/issues?id=eq.$issueId&select=id"                -DisplayEndpoint "/rest/v1/issues"         -Token $session.Token -BaselineHasRows $tableBaseline["issues"]
        Test-PostgRestDenied -TestName "3b. Inactive Officer -> status_history" -PathAndQuery "/rest/v1/status_history?issue_id=eq.$issueId&select=id" -DisplayEndpoint "/rest/v1/status_history" -Token $session.Token -BaselineHasRows $tableBaseline["status_history"]
        if ($photoBaselineConfirmed) {
          Test-StorageDenied -TestName "3c. Inactive Officer -> Private Photo" -NormalizedOwnedPhotoPath $validatedPhotoPath -Token $session.Token -BaselineConfirmed $photoBaselineConfirmed
        } else {
          Add-Result -TestName "3c. Inactive Officer -> Private Photo" -Endpoint "/storage/v1/object/*/issue-photos/<path>" -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
        }
      } else {
        Write-Warning "Account could not be confirmed as an inactive officer (requires role='officer' & Boolean is_active=false). Marking Test 3 NOT TESTED."
        Add-Result -TestName "3. Inactive Officer Tests" -Endpoint "Prerequisite (inactive officer)" -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
      }
      $session = $null
    } else {
      Add-Result -TestName "3. Inactive Officer Tests" -Endpoint "PostgREST + Storage" -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
    }
  }

  # --- Test 4: Existing Unassigned Active Officer (role='officer', Boolean is_active=true, not assigned to ISSUE_ID) ---
  if (-not $tableBaseline["issues"] -or -not $assignmentStateKnown) {
    Add-Result -TestName "4. Unassigned Officer Tests" -Endpoint "PostgREST + Storage" -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
  } else {
    $session = Get-LocalAuthSession -AccountLabel "Unassigned Active Officer (existing only; Enter to skip)"
    if ($session) {
      $offState = Get-VerifiedRoleState -UserId $session.UserId -Token $session.Token
      $isUnassignedToIssue = ($null -eq $baselineAssignedOfficerId) -or
                             ($baselineAssignedOfficerId.ToLowerInvariant() -ne $session.UserId.ToLowerInvariant())

      if ($offState.Role -eq "officer" -and $offState.HasOfficerRow -and $offState.HasValidActiveFlag -and ($offState.IsActiveOfficer -eq $true) -and $isUnassignedToIssue) {
        Test-PostgRestDenied -TestName "4a. Unassigned Officer -> issues"         -PathAndQuery "/rest/v1/issues?id=eq.$issueId&select=id"                -DisplayEndpoint "/rest/v1/issues"         -Token $session.Token -BaselineHasRows $tableBaseline["issues"]
        Test-PostgRestDenied -TestName "4b. Unassigned Officer -> status_history" -PathAndQuery "/rest/v1/status_history?issue_id=eq.$issueId&select=id" -DisplayEndpoint "/rest/v1/status_history" -Token $session.Token -BaselineHasRows $tableBaseline["status_history"]
        Test-PostgRestDenied -TestName "4c. Unassigned Officer -> comments"       -PathAndQuery "/rest/v1/comments?issue_id=eq.$issueId&select=id"       -DisplayEndpoint "/rest/v1/comments"       -Token $session.Token -BaselineHasRows $tableBaseline["comments"]
        if ($photoBaselineConfirmed) {
          Test-StorageDenied -TestName "4d. Unassigned Officer -> Private Photo" -NormalizedOwnedPhotoPath $validatedPhotoPath -Token $session.Token -BaselineConfirmed $photoBaselineConfirmed
        } else {
          Add-Result -TestName "4d. Unassigned Officer -> Private Photo" -Endpoint "/storage/v1/object/*/issue-photos/<path>" -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
        }
      } else {
        Write-Warning "Account/complaint prerequisite not met (requires role='officer', Boolean is_active=true, and not assigned to ISSUE_ID). Marking Test 4 NOT TESTED."
        Add-Result -TestName "4. Unassigned Officer Tests" -Endpoint "Prerequisite (unassigned active officer)" -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
      }
      $session = $null
    } else {
      Add-Result -TestName "4. Unassigned Officer Tests" -Endpoint "PostgREST + Storage" -HttpStatus "N/A" -RowCount "N/A" -Status "NOT TESTED"
    }
  }

  # Print ONLY the sanitized summary table
  $results | Format-Table -AutoSize
} finally {
  # Remove variable references and request GC (immutable .NET strings are not guaranteed
  # zeroed in-place; close the PowerShell window after testing to release process memory)
  $session = $null
  $anonKey = $null
  $supabaseUrl = $null
  $rawPhotoPath = $null
  $validatedPhotoPath = $null
  Remove-Variable -Name session, anonKey, supabaseUrl, rawPhotoPath, validatedPhotoPath -ErrorAction SilentlyContinue
  [GC]::Collect()
  [GC]::WaitForPendingFinalizers()
}
