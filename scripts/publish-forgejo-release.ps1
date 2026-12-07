[CmdletBinding()]
param(
  [string]$Tag = 'v4.0.5',
  [string]$ForgejoUrl = $env:FORGEJO_URL,
  [string]$Repo = $env:FORGEJO_REPO,
  [string]$Token = $env:FORGEJO_TOKEN,
  [switch]$DryRun,
  [switch]$ConfirmPush
)

$ErrorActionPreference = 'Stop'

$rootDir = Split-Path -Parent $PSScriptRoot
$downloadsDir = Join-Path $rootDir 'downloads'

$requiredAssets = @(
  (Join-Path $downloadsDir 'Cakma-Setup.exe'),
  (Join-Path $downloadsDir 'Cakma-Setup.exe.sha256'),
  (Join-Path $downloadsDir 'Cakma.apk'),
  (Join-Path $downloadsDir 'Cakma.apk.sha256'),
  (Join-Path $downloadsDir 'latest.json')
)

$optionalAab = Join-Path $downloadsDir 'Cakma.aab'
$optionalAabSha = Join-Path $downloadsDir 'Cakma.aab.sha256'
if (Test-Path $optionalAab) {
  $requiredAssets += $optionalAab
  if (Test-Path $optionalAabSha) {
    $requiredAssets += $optionalAabSha
  }
}

foreach ($asset in $requiredAssets) {
  if (-not (Test-Path $asset)) {
    throw "Eksik sürüm dosyası: $asset"
  }
}

# Verify SHA-256 digests match .sha256 sidecar files before publishing
foreach ($pair in @(
  @{ Bin = (Join-Path $downloadsDir 'Cakma-Setup.exe'); Sha = (Join-Path $downloadsDir 'Cakma-Setup.exe.sha256') },
  @{ Bin = (Join-Path $downloadsDir 'Cakma.apk'); Sha = (Join-Path $downloadsDir 'Cakma.apk.sha256') }
)) {
  $actualHash = (Get-FileHash -Path $pair.Bin -Algorithm SHA256).Hash.ToLowerInvariant()
  $expectedLine = (Get-Content -Path $pair.Sha -Raw).Trim()
  if (-not $expectedLine.ToLowerInvariant().StartsWith($actualHash)) {
    throw "SHA-256 uyuşmazlığı: $($pair.Bin) ($actualHash vs $expectedLine)"
  }
}

$isDry = $DryRun -or (-not $ConfirmPush)
if ($isDry) {
  Write-Host "DRY-RUN: Tag=$Tag doğrulanmış dosyalar:" -ForegroundColor Yellow
  foreach ($asset in $requiredAssets) {
    Write-Host " - $asset"
  }
  Write-Host 'Gerçek yükleme için -ConfirmPush, -ForgejoUrl, -Repo ve -Token (veya FORGEJO_TOKEN) gereklidir.'
  return
}

if (-not $ForgejoUrl -or -not $Repo -or -not $Token) {
  throw 'Forgejo yüklemesi için -ForgejoUrl, -Repo ve -Token parametreleri zorunludur.'
}

$cleanBase = $ForgejoUrl.TrimEnd('/')
$headers = @{
  Authorization = "token $Token"
  Accept = 'application/json'
}

$releaseBody = @{
  tag_name = $Tag
  name = "Çakma $Tag"
  body = "Çakma $Tag imzalı Windows ve Android sürüm paketleri."
  draft = $false
  prerelease = $false
} | ConvertTo-Json

$releaseUrl = "$cleanBase/api/v1/repos/$Repo/releases"
$releaseResp = Invoke-RestMethod -Method Post -Uri $releaseUrl -Headers $headers -ContentType 'application/json' -Body $releaseBody
$releaseId = $releaseResp.id
if (-not $releaseId) {
  throw 'Forgejo release yanıtı id içermiyor.'
}

foreach ($asset in $requiredAssets) {
  $fileName = [System.IO.Path]::GetFileName($asset)
  $uploadUrl = "$cleanBase/api/v1/repos/$Repo/releases/${releaseId}/assets?name=$([System.Uri]::EscapeDataString($fileName))"
  Write-Host "Yükleniyor: $fileName -> $uploadUrl"
  $form = @{ attachment = Get-Item -Path $asset }
  Invoke-RestMethod -Method Post -Uri $uploadUrl -Headers $headers -Form $form | Out-Null
}

Write-Host "Forgejo Release $Tag ($releaseId) tamamlandı." -ForegroundColor Green
