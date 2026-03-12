#!/usr/bin/env bash
# Creates a Python venv inside ai-service/.venv and installs dependencies.
#
# Usage:
#   bash scripts/setup-ai-service.sh          # production deps only
#   bash scripts/setup-ai-service.sh --dev    # includes test deps

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SERVICE_DIR="$(dirname "$SCRIPT_DIR")/ai-service"
VENV="$SERVICE_DIR/.venv"

echo "[setup] Checking Python..."
PYTHON=""
for candidate in python3.11 python3.12 python3.10 python3 python; do
  if command -v "$candidate" &>/dev/null; then
    PYTHON="$candidate"
    break
  fi
done

if [ -z "$PYTHON" ]; then
  echo "[setup] Error: Python 3 not found. Install it with: brew install python@3.11"
  exit 1
fi

PYTHON_VERSION=$("$PYTHON" -c "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')")
echo "[setup] Using $PYTHON ($PYTHON_VERSION)"

echo "[setup] Creating venv at $VENV ..."
"$PYTHON" -m venv "$VENV"

echo "[setup] Installing dependencies..."
if [ "$1" = "--dev" ]; then
  "$VENV/bin/pip" install --upgrade pip -q
  "$VENV/bin/pip" install -r "$SERVICE_DIR/requirements-dev.txt" -q
  echo "[setup] Dev dependencies installed (includes pytest, anyio, httpx)."
else
  "$VENV/bin/pip" install --upgrade pip -q
  "$VENV/bin/pip" install -r "$SERVICE_DIR/requirements.txt" -q
fi

echo "[setup] Downloading pose landmarker model..."
MODEL="$SERVICE_DIR/pose_landmarker_lite.task"
if [ ! -f "$MODEL" ]; then
  curl -L \
    "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task" \
    -o "$MODEL" --progress-bar
  echo "[setup] Model downloaded."
else
  echo "[setup] Model already present, skipping download."
fi

echo ""
echo "[setup] Done. To run the AI service manually:"
echo "  $VENV/bin/python -m uvicorn main:app --host 127.0.0.1 --port 8000"
echo ""
echo "[setup] To run tests:"
echo "  bash scripts/setup-ai-service.sh --dev"
echo "  cd ai-service && ../.venv/bin/pytest test_main.py -v"
