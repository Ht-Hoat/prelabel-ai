# ============================================================
#  batch_autolabel.ps1 - Auto-label ALL images in a project (YOLO)
#  Calls the running API directly. No Docker rebuild needed.
#
#  Usage:
#   1) Edit the 4 variables below (email, password, projectId, confidence).
#   2) In PowerShell at this folder, run:
#        powershell -ExecutionPolicy Bypass -File .\batch_autolabel.ps1
# ============================================================

# ---- EDIT THESE 4 LINES ----
$BASE       = "http://127.0.0.1:4000"
$EMAIL      = "hoat@gmail.com"
$PASSWORD   = "1234567"
$PROJECT_ID = 2
$CONFIDENCE = 0.4
# ----------------------------

$ErrorActionPreference = "Stop"

Write-Host "Logging in..." -ForegroundColor Cyan
$loginBody = @{ email = $EMAIL; password = $PASSWORD } | ConvertTo-Json
$login = Invoke-RestMethod -Uri "$BASE/auth/login" -Method Post -ContentType "application/json" -Body $loginBody
$token = $login.data.token
if (-not $token) { Write-Host "No token - check email/password." -ForegroundColor Red; exit 1 }
$headers = @{ Authorization = "Bearer $token" }
Write-Host "Login OK." -ForegroundColor Green

Write-Host "Getting images of project $PROJECT_ID ..." -ForegroundColor Cyan
$imgResp = Invoke-RestMethod -Uri "$BASE/projects/$PROJECT_ID/images" -Method Get -Headers $headers
$images  = $imgResp.data
Write-Host ("Found {0} images." -f $images.Count) -ForegroundColor Green

$done = 0
foreach ($im in $images) {
  try {
    $body = @{ confidence = $CONFIDENCE } | ConvertTo-Json
    $r = Invoke-RestMethod -Uri "$BASE/images/$($im.id)/auto-detect" -Method Post -Headers $headers -ContentType "application/json" -Body $body
    $n = 0
    if ($r.data) { $n = @($r.data).Count }
    $done++
    Write-Host ("  [{0}/{1}] image #{2}: AI created {3} labels" -f $done, $images.Count, $im.id, $n) -ForegroundColor Green
  } catch {
    Write-Host ("  image #{0} error: {1}" -f $im.id, $_.Exception.Message) -ForegroundColor Yellow
  }
}

Write-Host ("DONE. Ran YOLO on {0}/{1} images. Reload the web to see labels." -f $done, $images.Count) -ForegroundColor Cyan
