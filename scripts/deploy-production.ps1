# Parlor One-Command Production Deploy (Zero Secrets Printed)
# Deploys:
#   1. Free 24x7 Cloudflare Workers + SQLite Durable Objects -> https://ws.m2hwebsolution.in
#   2. Next.js Web App + APIs -> Vercel -> https://play.m2hwebsolution.in
$ErrorActionPreference = "Continue"

if (-not (Test-Path "serviceAccountKey.json")) {
  Write-Error "serviceAccountKey.json not found in repo root."
  exit 1
}

$sa = Get-Content "serviceAccountKey.json" -Raw | ConvertFrom-Json

# Persist one shared secret locally (ignored by git & .vercelignore) so WS & Vercel always stay matched
$dataDir = ".data"
New-Item -ItemType Directory -Force -Path $dataDir | Out-Null
$localSecPath = Join-Path $dataDir "internal_secret.txt"
if (Test-Path $localSecPath) {
  $internalSecret = (Get-Content $localSecPath -Raw).Trim()
} else {
  $rngBytes = New-Object byte[] 32
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($rngBytes)
  $internalSecret = -join ($rngBytes | ForEach-Object { $_.ToString("x2") })
  [System.IO.File]::WriteAllText($localSecPath, $internalSecret)
}

$tmpDir = Join-Path $env:TEMP "parlor-deploy-secrets"
New-Item -ItemType Directory -Force -Path $tmpDir | Out-Null
try {
  $secFile = Join-Path $tmpDir "internal_secret.txt"
  $emailFile = Join-Path $tmpDir "fb_email.txt"
  $keyFile = Join-Path $tmpDir "fb_key.txt"
  [System.IO.File]::WriteAllText($secFile, $internalSecret)
  [System.IO.File]::WriteAllText($emailFile, $sa.client_email)
  [System.IO.File]::WriteAllText($keyFile, $sa.private_key)

  Write-Host "`n[1/4] Syncing Cloudflare Worker secret (parlor-ws -> ws.m2hwebsolution.in)..." -ForegroundColor Cyan
  Push-Location "workers\parlor-ws"
  try {
    npx.cmd -y wrangler@latest whoami | Out-Null
    if ($LASTEXITCODE -ne 0) {
      npx.cmd -y wrangler@latest login
      if ($LASTEXITCODE -ne 0) { throw "Wrangler login failed." }
    }
    cmd /c "npx.cmd -y wrangler@latest secret put INTERNAL_SOCKET_SECRET < `"$secFile`""
    if ($LASTEXITCODE -ne 0) { throw "Failed to sync INTERNAL_SOCKET_SECRET on Worker." }
  } finally {
    Pop-Location
  }

  Write-Host "`n[2/4] Signing into Vercel CLI (if needed) & linking parlor-games..." -ForegroundColor Cyan
  npx.cmd -y vercel@latest whoami | Out-Null
  if ($LASTEXITCODE -ne 0) {
    npx.cmd -y vercel@latest login
    if ($LASTEXITCODE -ne 0) { throw "Vercel login failed." }
  }
  npx.cmd -y vercel@latest link --yes --project parlor-games --scope team-m2hgamerz
  if ($LASTEXITCODE -ne 0) { throw "Vercel link failed." }

  Write-Host "`n[3/4] Uploading Firebase Admin & internal bridge secrets to Vercel (encrypted)..." -ForegroundColor Cyan
  foreach ($pair in @(
    @{ Name = "FIREBASE_CLIENT_EMAIL"; File = $emailFile },
    @{ Name = "FIREBASE_PRIVATE_KEY"; File = $keyFile },
    @{ Name = "INTERNAL_SOCKET_SECRET"; File = $secFile }
  )) {
    npx.cmd -y vercel@latest env rm $pair.Name production --yes 2>&1 | Out-Null
    cmd /c "npx.cmd -y vercel@latest env add $($pair.Name) production --sensitive < `"$($pair.File)`""
    if ($LASTEXITCODE -ne 0) { throw "Failed to upload $($pair.Name) to Vercel." }
  }

  Write-Host "`n[4/4] Deploying Next.js production app to https://play.m2hwebsolution.in..." -ForegroundColor Cyan
  npx.cmd -y vercel@latest deploy --prod --yes
  if ($LASTEXITCODE -ne 0) { throw "Vercel production deploy failed." }

  Write-Host "`nDONE! Verifying live health endpoints..." -ForegroundColor Green
  Write-Host "WS Health:" (Invoke-RestMethod "https://ws.m2hwebsolution.in/health" | ConvertTo-Json -Compress)
  Write-Host "Web Health:" (Invoke-RestMethod "https://play.m2hwebsolution.in/api/health" | ConvertTo-Json -Compress)
} finally {
  Remove-Item -Recurse -Force $tmpDir -ErrorAction SilentlyContinue
}
