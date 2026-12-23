param(
  [ValidateSet("api", "gameserver", "worker", "migrate", "build", "test", "infra-up", "infra-down", "reverse")]
  [string]$Task = "test"
)

$ErrorActionPreference = "Stop"
$BackendDir = Split-Path -Parent $PSScriptRoot
$RepoRoot = Split-Path -Parent $BackendDir

function Ensure-AdbReverse {
  if (-not (Get-Command adb -ErrorAction SilentlyContinue)) {
    return
  }
  $lines = & adb devices 2>$null
  if (-not $lines) {
    return
  }
  $serials = @()
  foreach ($line in $lines) {
    if ($line -match '^([^\s]+)\s+device$') {
      $serials += $Matches[1]
    }
  }
  if ($serials.Count -eq 0) {
    Write-Host "[adb] No Android device attached (skipping reverse tunnels)." -ForegroundColor Yellow
    return
  }
  foreach ($serial in $serials) {
    & adb -s $serial reverse tcp:8080 tcp:8080 | Out-Null
    & adb -s $serial reverse tcp:8085 tcp:8085 | Out-Null
    & adb -s $serial reverse tcp:8081 tcp:8081 | Out-Null
    Write-Host "[adb] Reverse tunnels active on ${serial}: 8080 (api), 8081 (metro), 8085 (gameserver)" -ForegroundColor Green
  }
}

switch ($Task) {
  "api" {
    Ensure-AdbReverse
    Push-Location $BackendDir
    try { go run ./cmd/api } finally { Pop-Location }
  }
  "gameserver" {
    Ensure-AdbReverse
    Push-Location $BackendDir
    try { go run ./cmd/gameserver } finally { Pop-Location }
  }
  "reverse" {
    Ensure-AdbReverse
  }
  "worker" {
    Push-Location $BackendDir
    try { go run ./cmd/worker } finally { Pop-Location }
  }
  "migrate" {
    Push-Location $BackendDir
    try { go run ./cmd/migrate } finally { Pop-Location }
  }
  "build" {
    Push-Location $BackendDir
    try { go build ./... } finally { Pop-Location }
  }
  "test" {
    Push-Location $BackendDir
    try { go test -race -v ./... } finally { Pop-Location }
  }
  "infra-up" {
    docker compose -f (Join-Path $RepoRoot "infra\docker-compose.yml") up -d
  }
  "infra-down" {
    docker compose -f (Join-Path $RepoRoot "infra\docker-compose.yml") down
  }
}
