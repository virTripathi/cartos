<#.SYNOPSIS
  Wait until Postgres accepts TCP connections on localhost (wrapper around scripts/wait-for-postgres.mjs).
#>
$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $repoRoot
node (Join-Path $PSScriptRoot "wait-for-postgres.mjs")
exit $LASTEXITCODE
