$ErrorActionPreference = 'Stop'
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$backend = Join-Path $repoRoot 'backend'
$python = Join-Path $backend '.venv/Scripts/python.exe'

if (-not (Test-Path -LiteralPath $python -PathType Leaf)) {
    throw 'Tao backend\.venv va cai backend\requirements.txt truoc khi chay.'
}

# Fixed credentials are for this loopback-only throwaway database.
$env:POSTGRES_USER = 'schedule_qa'
$env:POSTGRES_PASSWORD = 'local-qa-only'
$env:POSTGRES_DB = 'schedule_qa_acceptance'
$env:POSTGRES_PORT = '25432'
$env:DATABASE_URL = 'postgresql+psycopg://schedule_qa:local-qa-only@127.0.0.1:25432/schedule_qa_acceptance'
$env:JWT_SECRET_KEY = ([guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N'))
$env:API_PREFIX = '/api'
$env:CORS_ORIGINS = '["http://localhost:5173","http://localhost:5175"]'
$env:GOOGLE_SYNC_ENABLED = 'false'

Push-Location $repoRoot
try {
    docker compose -p soa-qa up -d --wait --wait-timeout 60 db
    if ($LASTEXITCODE -ne 0) { throw 'Khong khoi dong duoc PostgreSQL kiem thu.' }

    Set-Location $backend
    & $python -m alembic upgrade head
    if ($LASTEXITCODE -ne 0) { throw 'Khong ap dung duoc Alembic migrations.' }

    & $python -m alembic current
    if ($LASTEXITCODE -ne 0) { throw 'Khong xac minh duoc migration hien tai.' }
} finally {
    Pop-Location
}

Write-Host 'PostgreSQL QA: 127.0.0.1:25432/schedule_qa_acceptance. Chay lenh kiem thu trong cung cua so PowerShell.'
