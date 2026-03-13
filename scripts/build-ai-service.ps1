# PosturePomodoro – Build AI service binary (Windows)
#
# Compiles the Python AI service into a standalone .exe using PyInstaller.
# Prerequisites: run .\scripts\setup-ai-service.ps1 first.
#
# Usage (from repo root in PowerShell):
#   .\scripts\build-ai-service.ps1

param()
$ErrorActionPreference = "Stop"

$ScriptDir        = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot         = Split-Path -Parent $ScriptDir
$ServiceDir       = Join-Path $RepoRoot "ai-service"
$VenvDir          = Join-Path $ServiceDir ".venv"
$VenvPip          = Join-Path $VenvDir "Scripts\pip.exe"
$VenvPyInstaller  = Join-Path $VenvDir "Scripts\pyinstaller.exe"

if (-not (Test-Path $VenvDir)) {
    Write-Error "[build] .venv not found. Run: .\scripts\setup-ai-service.ps1"
    exit 1
}

Write-Host "[build] Installing PyInstaller into venv..." -ForegroundColor Cyan
& $VenvPip install pyinstaller --quiet

Write-Host "[build] Running PyInstaller..." -ForegroundColor Cyan
Push-Location $ServiceDir
& $VenvPyInstaller ai_service.spec --noconfirm
Pop-Location

$Binary = Join-Path $ServiceDir "dist\ai-service.exe"
if (Test-Path $Binary) {
    Write-Host ""
    Write-Host "[build] Done. Binary at: $Binary" -ForegroundColor Green
} else {
    Write-Error "[build] Build failed – binary not found at $Binary"
    exit 1
}
