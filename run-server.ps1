# run-server.ps1
# Hidden launcher for Clay Charms (same pattern as Pad). Data lives on the C: SSD, not on D:,
# because the D: HDD has failed before. The Cloudflare tunnel reaches it on 127.0.0.1:5100.

$ErrorActionPreference = 'Stop'
$ProjectDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $ProjectDir

$env:HOST = "127.0.0.1"
$env:PORT = "5100"
$env:DATA_DIR = Join-Path $env:LOCALAPPDATA 'ClayCharms\data'
New-Item -ItemType Directory -Force -Path $env:DATA_DIR | Out-Null

$LogDir = Join-Path $ProjectDir 'logs'
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

$node = Get-Command node -ErrorAction Stop
Start-Process -FilePath $node.Source `
    -ArgumentList 'server.js' `
    -WorkingDirectory $ProjectDir `
    -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $LogDir 'server.log') `
    -RedirectStandardError (Join-Path $LogDir 'server-error.log')
