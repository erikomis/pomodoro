# PosturePomodoro – AI Service Setup (Windows)
#
# Creates a Python venv inside ai-service\.venv and installs dependencies.
# Requires Python 3.10+ and curl (included in Windows 10 1803+).
#
# Usage (run from the repo root in PowerShell):
#   .\scripts\setup-ai-service.ps1          # production deps only
#   .\scripts\setup-ai-service.ps1 --dev    # includes test deps

param([switch]$Dev)

$ErrorActionPreference = "Stop"

$ScriptDir   = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot    = Split-Path -Parent $ScriptDir
$ServiceDir  = Join-Path $RepoRoot "ai-service"
$VenvDir     = Join-Path $ServiceDir ".venv"
$VenvPython  = Join-Path $VenvDir "Scripts\python.exe"
$VenvPip     = Join-Path $VenvDir "Scripts\pip.exe"

# ---------------------------------------------------------------------------
# Find Python
# ---------------------------------------------------------------------------
Write-Host "[setup] Checking Python..." -ForegroundColor Cyan

$Python = $null
foreach ($candidate in @("python3.12", "python3.11", "python3.10", "python3", "python")) {
    if (Get-Command $candidate -ErrorAction SilentlyContinue) {
        $Python = $candidate
        break
    }
}

if (-not $Python) {
    Write-Error "[setup] Python 3 not found. Install it from https://python.org and ensure it is in PATH."
    exit 1
}

$PythonVersion = & $Python -c "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')"
Write-Host "[setup] Using $Python ($PythonVersion)" -ForegroundColor Green

# ---------------------------------------------------------------------------
# Create venv
# ---------------------------------------------------------------------------
Write-Host "[setup] Creating venv at $VenvDir ..." -ForegroundColor Cyan
& $Python -m venv $VenvDir

# ---------------------------------------------------------------------------
# Install dependencies
# ---------------------------------------------------------------------------
Write-Host "[setup] Upgrading pip..." -ForegroundColor Cyan
& $VenvPip install --upgrade pip -q

if ($Dev) {
    Write-Host "[setup] Installing dev dependencies..." -ForegroundColor Cyan
    & $VenvPip install -r (Join-Path $ServiceDir "requirements-dev.txt") -q
    Write-Host "[setup] Dev dependencies installed (includes pytest, anyio, httpx)." -ForegroundColor Green
} else {
    Write-Host "[setup] Installing dependencies..." -ForegroundColor Cyan
    & $VenvPip install -r (Join-Path $ServiceDir "requirements.txt") -q
}

# ---------------------------------------------------------------------------
# Download MediaPipe pose landmarker model
# ---------------------------------------------------------------------------
$ModelPath = Join-Path $ServiceDir "pose_landmarker_lite.task"
$ModelUrl  = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task"

if (-not (Test-Path $ModelPath)) {
    Write-Host "[setup] Downloading pose landmarker model..." -ForegroundColor Cyan
    Invoke-WebRequest -Uri $ModelUrl -OutFile $ModelPath -UseBasicParsing
    Write-Host "[setup] Model downloaded." -ForegroundColor Green
} else {
    Write-Host "[setup] Model already present, skipping download." -ForegroundColor Yellow
}

# ---------------------------------------------------------------------------
# Done
# ---------------------------------------------------------------------------
Write-Host ""
Write-Host "[setup] Done. To run the AI service manually:" -ForegroundColor Green
Write-Host "  cd ai-service"
Write-Host "  .\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000"
Write-Host ""
Write-Host "[setup] To run tests:" -ForegroundColor Green
Write-Host "  .\scripts\setup-ai-service.ps1 -Dev"
Write-Host "  cd ai-service && .\.venv\Scripts\pytest test_main.py -v"
