#!/usr/bin/env bash
# Build horse as a real macOS app and copy it into /Applications.
# Usage: npm run app
set -euo pipefail

cd "$(dirname "$0")/.."

# Only build the .app bundle (skips the .dmg, which is slower and not needed here).
npx tauri build --bundles app

SRC="src-tauri/target/release/bundle/macos/horse.app"
DEST="/Applications/horse.app"

if [ ! -d "$SRC" ]; then
  echo "Build finished but $SRC was not found." >&2
  exit 1
fi

# Replace the old copy. Removing first avoids leftover files from older builds.
rm -rf "$DEST"
ditto "$SRC" "$DEST"

echo ""
echo "Installed $DEST"
if pgrep -xq horse; then
  echo "Note: horse is still running the old version. Quit it (Cmd+Q) and reopen to get the new one."
fi
