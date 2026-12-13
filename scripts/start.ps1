# Builds and starts MongoDB, the API and the client in Docker, then opens the app in the default browser.
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

docker compose --profile app up --build -d
if ($LASTEXITCODE -ne 0) { throw 'docker compose failed' }

$deadline = (Get-Date).AddSeconds(90)
do {
    try {
        Invoke-WebRequest -Uri 'http://localhost:5080/api/map' -UseBasicParsing -TimeoutSec 10 | Out-Null
        $ready = $true
    } catch {
        $ready = $false
        Start-Sleep -Seconds 1
    }
} until ($ready -or ((Get-Date) -gt $deadline))
if (-not $ready) { throw 'The API did not become ready in time. Check: docker compose logs api' }

Start-Process 'http://localhost:8080'
Write-Host 'Map App is running at http://localhost:8080 (stop it with: docker compose --profile app stop api web)'
