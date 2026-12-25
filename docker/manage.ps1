param([ValidateSet('init','up','check','setup','seed','inspect','audit','stop')][string]$Action='check')
$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path $PSScriptRoot -Parent)
$compose=@('compose','-p','erpnextrestlab','--env-file','docker/.env','-f','docker/compose.yml')

function New-LabPassword {
    $bytes=New-Object byte[] 24
    $rng=[System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    return [BitConverter]::ToString($bytes).Replace('-','')
}

if ($Action -eq 'init') {
    if (Test-Path docker/.env) { throw 'docker/.env already exists' }
    @("QA_DB_PASSWORD=$(New-LabPassword)","QA_ADMIN_PASSWORD=$(New-LabPassword)") |
        Set-Content docker/.env -Encoding ascii
    docker @compose config --quiet
    exit $LASTEXITCODE
}
if (!(Test-Path docker/.env)) { throw 'Run manage.ps1 init first' }
if ($Action -eq 'up') { docker @compose up -d; exit $LASTEXITCODE }
if ($Action -eq 'stop') { docker @compose stop; exit $LASTEXITCODE }
if ($Action -eq 'check') {
    docker @compose ps -a
    docker @compose exec -T backend bench version
    if ($LASTEXITCODE) { throw 'Backend unavailable' }
    $reply=Invoke-RestMethod -Uri 'http://127.0.0.1:18086/api/method/ping'
    if ($reply.message -ne 'pong') { throw 'Unexpected ping response' }
    Write-Output 'Frappe ping OK'
    exit 0
}
if ($Action -eq 'seed' -and (Test-Path .env)) { throw 'Existing .env at project root. Use a fresh checkout.' }
if ($Action -eq 'setup') {
    $id=docker @compose ps -a -q create-site
    if (!$id -or (docker wait $id) -ne '0') { throw 'Site installation failed' }
}
$source=Get-Content "docker/$Action.py" -Raw
$out=$source | docker @compose exec -T -w /home/frappe/frappe-bench/sites backend /home/frappe/frappe-bench/env/bin/python -
if ($LASTEXITCODE) { throw "Failed to run $Action" }
if ($Action -eq 'seed') {
    $line=$out | Where-Object {$_ -match '^ENVJSON'}
    if (!$line) { throw 'Seed produced no environment' }
    $data=$line.Substring(7) | ConvertFrom-Json
    $data.psobject.Properties | ForEach-Object {"ERP_"+$_.Name+"="+$_.Value} | Set-Content .env -Encoding ascii
    Write-Output 'Created .env with writes disabled'
} else { $out }

