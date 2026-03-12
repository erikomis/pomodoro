#!/usr/bin/env bash
# Generates all Tauri icon formats from assets/icon.svg
# Requires: npm run tauri (which uses @tauri-apps/cli)
#
# Usage:
#   bash scripts/generate-icons.sh

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
SVG="$PROJECT_DIR/assets/icon.svg"

if [ ! -f "$SVG" ]; then
  echo "Error: $SVG not found."
  exit 1
fi

# Convert SVG → 1024x1024 PNG using rsvg-convert, Inkscape, or cairosvg
PNG="$PROJECT_DIR/assets/icon.png"

if command -v rsvg-convert &>/dev/null; then
  rsvg-convert -w 1024 -h 1024 "$SVG" -o "$PNG"
elif command -v inkscape &>/dev/null; then
  inkscape --export-filename="$PNG" --export-width=1024 --export-height=1024 "$SVG"
elif command -v cairosvg &>/dev/null; then
  cairosvg "$SVG" -W 1024 -H 1024 -o "$PNG"
else
  echo "Need rsvg-convert, inkscape, or cairosvg to convert SVG → PNG."
  echo "  macOS: brew install librsvg"
  exit 1
fi

echo "Generated $PNG"

# Let Tauri generate all icon variants (32x32, 128x128, .icns, .ico, etc.)
cd "$PROJECT_DIR"
npm run tauri icon "$PNG"

echo "Done. Icons written to src-tauri/icons/"
