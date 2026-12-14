# pull-backup.ps1
# Daily off-Cloudflare copy of the Clay shop: newest D1 dump + every photo not yet on this PC.
# Runs from the "ClayCharmsBackup" scheduled task. Files land in %LOCALAPPDATA%\ClayCharms\backups.
# Restore: node tools\restore-d1.js <db-YYYY-MM-DD.json> restore.sql, then
#          npx wrangler@4 d1 execute clay-charms --remote --file=restore.sql ; photos go back with wrangler r2 object put.

$ErrorActionPreference = 'Stop'
$Base  = 'https://clay.nikolatesla.co.in'
$Root  = Join-Path $env:LOCALAPPDATA 'ClayCharms'
$Out   = Join-Path $Root 'backups'
$Token = (Get-Content (Join-Path $Root 'backup-token.txt') -Raw).Trim()
$H     = @{ Authorization = "Bearer $Token" }
New-Item -ItemType Directory -Force -Path (Join-Path $Out 'db'), (Join-Path $Out 'photos') | Out-Null
$Log = Join-Path $Out 'backup.log'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

try {
    $m = Invoke-RestMethod -Uri "$Base/backup/manifest" -Headers $H
    $got = 0
    if ($m.latest) {
        $dest = Join-Path $Out ('db\' + ($m.latest -replace '^backups/', ''))
        if (-not (Test-Path $dest)) { Invoke-WebRequest -UseBasicParsing -Uri "$Base/backup/file?key=$($m.latest)" -Headers $H -OutFile $dest; $got++ }
    }
    foreach ($k in $m.photos) {
        $dest = Join-Path $Out ('photos\' + ($k -replace '^uploads/', ''))
        if (-not (Test-Path $dest)) { Invoke-WebRequest -UseBasicParsing -Uri "$Base/backup/file?key=$k" -Headers $H -OutFile $dest; $got++ }
    }
    # Keep 90 days of dumps locally.
    Get-ChildItem (Join-Path $Out 'db') -Filter 'db-*.json' | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-90) } | Remove-Item -Confirm:$false
    Add-Content $Log ("{0:u} ok: latest {1}, {2} photos online, {3} files new" -f (Get-Date), $m.latest, @($m.photos).Count, $got)
} catch {
    Add-Content $Log ("{0:u} FAILED: {1}" -f (Get-Date), $_.Exception.Message)
    exit 1
}
