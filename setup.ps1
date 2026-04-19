<#
.SYNOPSIS
  Optional port sweep + helpers to run CartOS dev (Turbo + npm) from the repo root.

.DESCRIPTION
  Default: runs root `npm run free:dev-ports` (kill-port) then reminds you to run `npm run dev`.

  -ExternalWindows — eight separate PowerShell.exe windows (legacy).
  -WindowsTerminal (-Wt) — one wt.exe window, one tab per app.

  commerce-core still needs a working DATABASE_URL; see apps/commerce-core/.env.example.

.EXAMPLE
  .\setup.ps1
  .\setup.ps1 -ExternalWindows
  powershell -NoProfile -ExecutionPolicy Bypass -File .\setup.ps1 -WindowsTerminal
#>
[CmdletBinding(DefaultParameterSetName = 'Integrated')]
param(
  [Parameter(ParameterSetName = 'ExternalWindows')]
  [switch]$ExternalWindows,

  [Parameter(ParameterSetName = 'WindowsTerminal')]
  [Alias('Wt')]
  [switch]$WindowsTerminal
)

$ErrorActionPreference = 'Stop'
$Root = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }

function Invoke-FreeDevPorts {
  Write-Host 'Freeing CartOS dev ports (root kill-port sweep)...' -ForegroundColor Cyan
  Push-Location $Root
  try {
    $prev = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    & npm run free:dev-ports 2>&1 | Out-Null
    $ErrorActionPreference = $prev
  }
  finally {
    Pop-Location
  }
}

$apps = @(
  @{ Title = 'commerce-core';     Ws = '@cartos/commerce-core' },
  @{ Title = 'event-engine';      Ws = '@cartos/event-engine' },
  @{ Title = 'ai-engine';         Ws = '@cartos/ai-engine' },
  @{ Title = 'messaging-gateway'; Ws = '@cartos/messaging-gateway' },
  @{ Title = 'mcp-server';        Ws = '@cartos/mcp-server' },
  @{ Title = 'payments';          Ws = '@cartos/payments' },
  @{ Title = 'auth-server';       Ws = '@cartos/auth-server' },
  @{ Title = 'admin-panel';       Ws = '@cartos/admin-panel' }
)

function Build-DevCommand {
  param([string]$Workspace)
  return "npm run dev --workspace=$Workspace"
}

Invoke-FreeDevPorts

if ($WindowsTerminal) {
  $wt = Get-Command wt -ErrorAction SilentlyContinue
  if (-not $wt) {
    Write-Error 'Windows Terminal (wt.exe) not found on PATH. Install Windows Terminal or run `npm run dev` in this folder.'
  }
  $wtArgs = [System.Collections.ArrayList]@('-w', '0')
  foreach ($a in $apps) {
    $cmd = Build-DevCommand -Workspace $a.Ws
    $psCmd = "Set-Location -LiteralPath '$Root'; $cmd"
    [void]$wtArgs.Add('new-tab')
    [void]$wtArgs.Add('--title')
    [void]$wtArgs.Add($a.Title)
    [void]$wtArgs.Add('-d')
    [void]$wtArgs.Add($Root)
    [void]$wtArgs.Add('powershell')
    [void]$wtArgs.Add('-NoExit')
    [void]$wtArgs.Add('-NoProfile')
    [void]$wtArgs.Add('-Command')
    [void]$wtArgs.Add($psCmd)
  }
  Write-Host "Launching $($apps.Count) apps in Windows Terminal (one window, multiple tabs)..." -ForegroundColor Green
  Start-Process -FilePath $wt.Source -ArgumentList $wtArgs -WorkingDirectory $Root
  Write-Host 'Done. Close each tab to stop that app.'
  return
}

if ($ExternalWindows) {
  Write-Host "Launching $($apps.Count) apps in separate PowerShell windows..." -ForegroundColor Green
  foreach ($a in $apps) {
    $cmd = Build-DevCommand -Workspace $a.Ws
    $title = $a.Title
    $psCmd = "Set-Location -LiteralPath '$Root'; Write-Host ""[$title] starting..."" -ForegroundColor Cyan; $cmd"
    Start-Process -FilePath 'powershell.exe' -ArgumentList @(
      '-NoExit',
      '-NoProfile',
      '-Command',
      $psCmd
    ) -WorkingDirectory $Root
  }
  Write-Host 'Done. Close each window to stop that app.'
  return
}

Write-Host ''
Write-Host 'Run all app dev servers (Turbo, prefixed logs):' -ForegroundColor Green
Write-Host '  npm run dev' -ForegroundColor White
Write-Host ''
Write-Host 'Or from Cursor: Tasks: Run Task → CartOS: npm dev (turbo, all apps)' -ForegroundColor DarkGray
Write-Host 'Single workspace: npm run dev --workspace=@cartos/ai-engine' -ForegroundColor DarkGray
Write-Host 'Shortcuts: npm run dev:core   |   npm run dev:admin' -ForegroundColor DarkGray
Write-Host ''
Write-Host 'External windows instead:  .\setup.ps1 -ExternalWindows   or   .\setup.ps1 -WindowsTerminal' -ForegroundColor DarkGray
Write-Host ''
Write-Host 'If commerce-core hangs on Postgres: set DATABASE_URL in apps\commerce-core\.env, create DB `cartos`, then npm run db:migrate.' -ForegroundColor Yellow
