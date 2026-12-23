param(
  [ValidateSet("backup", "verify-sum")]
  [string]$Action = "backup",
  [string]$OutDir = "d:\projects\mobile_Ludo\infra\backups"
)

$ErrorActionPreference = "Stop"

switch ($Action) {
  "backup" {
    New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
    $ts = Get-Date -Format "yyyyMMdd_HHmmss"
    $file = Join-Path $OutDir "ludo_db_$ts.sql"
    docker exec ludo_postgres pg_dump -U ludo -d ludo_db --no-owner > $file
    Write-Output "Saved PostgreSQL backup -> $file"
  }
  "verify-sum" {
    docker exec ludo_postgres psql -U ludo -d ludo_db -c "SELECT currency, SUM(balance) AS global_zero_sum FROM wallet_accounts GROUP BY currency;"
  }
}
