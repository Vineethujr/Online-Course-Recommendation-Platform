$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

Write-Host "Starting Recommender (port 8000), LMS API (port 3001), and Web UI (port 3000)..." -ForegroundColor Cyan

Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\apps\reco'; .\.venv\Scripts\uvicorn.exe app:app --host 0.0.0.0 --port 8000"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\apps\api'; `$env:USE_LOCAL_DB='true'; npm run start:dev"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\apps\web'; npm run dev"

Write-Host "Launched all 3 windows! Open http://localhost:3000 once they finish booting." -ForegroundColor Green
