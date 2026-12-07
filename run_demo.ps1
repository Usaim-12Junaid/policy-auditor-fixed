param(
    [switch]$ApiOnly,
    [switch]$Presentation,
    [string]$DemoDirectory = (Join-Path $env:TEMP 'policyos-local-demo-v1')
)

$ErrorActionPreference = 'Stop'
if ($ApiOnly -and $Presentation) { throw 'Choose either API-only or presentation mode.' }
$root = $PSScriptRoot
$venvDirectory = Join-Path $demoDirectory 'venv'
$python = Join-Path $venvDirectory 'Scripts\python.exe'
$configPath = Join-Path $demoDirectory 'settings.json'
$requirementsPath = Join-Path $root 'requirements-demo.txt'
$installStamp = Join-Path $venvDirectory 'policyos-requirements.sha256'

New-Item -ItemType Directory -Force -Path $demoDirectory | Out-Null
if (-not (Test-Path -LiteralPath $python)) {
    Write-Host 'Creating the ComplianceOS demo Python environment...'
    & python -m venv $venvDirectory
    if ($LASTEXITCODE -ne 0) { throw 'Could not create the demo Python environment.' }
}

$requirementsHash = (Get-FileHash -LiteralPath $requirementsPath -Algorithm SHA256).Hash
$installedHash = if (Test-Path -LiteralPath $installStamp) { (Get-Content -LiteralPath $installStamp -Raw).Trim() }
if ($installedHash -ne $requirementsHash) {
    Write-Host 'Installing the local ComplianceOS API dependencies...'
    & $python -m pip install --disable-pip-version-check -r $requirementsPath
    if ($LASTEXITCODE -ne 0) { throw 'Demo dependency installation failed. Check the pip output and rerun this launcher.' }
    Set-Content -LiteralPath $installStamp -Value $requirementsHash -Encoding ascii
}

if (-not (Test-Path -LiteralPath $configPath)) {
    $newConfig = & $python -c 'import base64,json,secrets; print(json.dumps(dict(jwt=secrets.token_urlsafe(48), fernet=base64.urlsafe_b64encode(secrets.token_bytes(32)).decode(), password=secrets.token_urlsafe(18))))'
    if ($LASTEXITCODE -ne 0) { throw 'Could not generate the local demo credentials.' }
    Set-Content -LiteralPath $configPath -Value $newConfig -Encoding ascii
}
$demo = Get-Content -LiteralPath $configPath -Raw | ConvertFrom-Json
$databasePath = (Join-Path $demoDirectory 'policyos.db').Replace('\', '/')
$env:DATABASE_URL = "sqlite+aiosqlite:///$databasePath"
$env:POSTGRES_USER = 'policyos_demo'
$env:POSTGRES_PASSWORD = 'local-unused'
$env:POSTGRES_DB = 'policyos_demo'
$env:REDIS_URL = 'redis://127.0.0.1:6379/0'
$env:REDIS_PASSWORD = 'local-unused'
$env:CELERY_BROKER_URL = 'memory://'
$env:CELERY_RESULT_BACKEND = 'cache+memory://'
$env:JWT_SECRET_KEY = $demo.jwt
$env:FERNET_ENCRYPTION_KEY = $demo.fernet
$env:SEED_ADMIN_EMAIL = 'admin@policyos.com'
$env:SEED_ADMIN_PASSWORD = $demo.password
$env:SEED_AUDITOR_PASSWORD = $demo.password
$env:APP_ENV = 'demo'
$env:CORS_ORIGINS = '["http://127.0.0.1:5173","http://localhost:5173"]'

Push-Location $root
$frontend = $null
try {
    & $python -m scripts.seed_demo_user
    if ($LASTEXITCODE -ne 0) { throw 'Could not initialize the local demo database.' }

    $dist = Join-Path $root 'frontend/dist'
    if ($Presentation -and (!(Test-Path -LiteralPath (Join-Path $dist 'index.html')) -or !(Test-Path -LiteralPath (Join-Path $dist 'assets')))) {
        Push-Location (Join-Path $root 'frontend')
        try {
            if (-not (Test-Path -LiteralPath 'node_modules/vite/bin/vite.js')) {
                & npm.cmd ci
                if ($LASTEXITCODE -ne 0) { throw 'Could not install frontend dependencies.' }
            }
            & npm.cmd run build
            if ($LASTEXITCODE -ne 0) { throw 'The presentation frontend could not be built.' }
        } finally {
            Pop-Location
        }
    }

    if (-not $ApiOnly -and -not $Presentation) {
        $frontend = Start-Process -WindowStyle Hidden -FilePath 'npm.cmd' -PassThru `
            -ArgumentList @('run', 'dev', '--', '--host', '127.0.0.1', '--strictPort') `
            -WorkingDirectory (Join-Path $root 'frontend') `
            -RedirectStandardOutput (Join-Path $demoDirectory 'frontend.log') `
            -RedirectStandardError (Join-Path $demoDirectory 'frontend-error.log')
    }

    $workspace = if ($Presentation) { 'http://127.0.0.1:8000/' } else { 'http://127.0.0.1:5173/' }
    Write-Host "Workspace: $workspace"
    Write-Host 'API health: http://127.0.0.1:8000/health'
    Write-Host "Demo email: $env:SEED_ADMIN_EMAIL"
    Write-Host "Demo password: $env:SEED_ADMIN_PASSWORD"
    Write-Host 'Keep this window open while using the workspace. Live SSH audit workers are configured separately.'
    & $python -m uvicorn main:app --host 127.0.0.1 --port 8000
    if ($LASTEXITCODE -ne 0) { throw 'The ComplianceOS API could not start. See the startup error above.' }
} finally {
    if ($frontend -and -not $frontend.HasExited) {
        & taskkill.exe /PID $frontend.Id /T /F | Out-Null
    }
    Pop-Location
}
