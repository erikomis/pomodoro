#!/usr/bin/env bash
# Compiles the Python AI service into a standalone binary using PyInstaller.
#
# Prerequisites: run scripts/setup-ai-service.sh first.
#
# Usage:
#   bash scripts/build-ai-service.sh
#
# Output:
#   ai-service/dist/ai-service   (macOS / Linux)
#   ai-service/dist/ai-service.exe  (Windows)

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SERVICE_DIR="$(dirname "$SCRIPT_DIR")/ai-service"
VENV="$SERVICE_DIR/.venv"

if [ ! -d "$VENV" ]; then
  echo "[build] .venv not found. Run: bash scripts/setup-ai-service.sh"
  exit 1
fi

echo "[build] Installing PyInstaller into venv..."
"$VENV/bin/pip" install pyinstaller --quiet

echo "[build] Running PyInstaller..."
cd "$SERVICE_DIR"
"$VENV/bin/pyinstaller" ai_service.spec --noconfirm

BINARY="$SERVICE_DIR/dist/ai-service"
if [ -f "$BINARY" ] || [ -f "$BINARY.exe" ]; then
  echo ""
  echo "[build] Done. Binary at: $SERVICE_DIR/dist/ai-service"
else
  echo "[build] Build failed – binary not found."
  exit 1
fi
