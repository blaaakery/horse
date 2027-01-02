#!/usr/bin/env bash
# Build the disk image people download, then check it.
# Usage: npm run dmg                 for this Mac's kind of processor
#        npm run dmg -- --universal  Apple silicon and Intel in one app
#          (once: rustup target add x86_64-apple-darwin)
#
# With no Apple certificate the app gets a plain "ad hoc" signature: it runs,
# but macOS warns people the first time. docs/RELEASING.md explains the rest.
set -euo pipefail
cd "$(dirname "$0")/.."

export CI=true # so the image is laid out without opening Finder windows
target="src-tauri/target"
args=(--bundles app,dmg)
if [ "${1:-}" = "--universal" ]; then
  args+=(--target universal-apple-darwin)
  target="$target/universal-apple-darwin"
fi

# Rust writes the folders it built from into the app, and those hold your
# username. Shorten them. The last match wins, so the widest folder goes first.
# (This form of RUSTFLAGS, split by \x1f, is safe for folders with spaces.)
remap=(
  "--remap-path-prefix=$HOME=/home"
  "--remap-path-prefix=${CARGO_HOME:-$HOME/.cargo}=/cargo"
  "--remap-path-prefix=$PWD=/horse"
)
CARGO_ENCODED_RUSTFLAGS="$(IFS=$'\x1f'; echo "${remap[*]}")"
export CARGO_ENCODED_RUSTFLAGS

rm -rf "$target/release/bundle/dmg"
npx tauri build "${args[@]}"
dmg="$(ls "$target"/release/bundle/dmg/*.dmg)"

# Check the copy inside the image, not the one it was made from.
mount="$(mktemp -d)"
hdiutil attach "$dmg" -nobrowse -readonly -quiet -mountpoint "$mount"
trap 'hdiutil detach "$mount" -quiet' EXIT
codesign --verify --deep --strict "$mount/horse.app"
if grep -raFl -e "$HOME" -e "$PWD" "$mount/horse.app" dist; then
  echo "The files above still hold a folder from this computer." >&2
  exit 1
fi
version="$(node -p 'require("./package.json").version')"
built="$(/usr/libexec/PlistBuddy -c "Print CFBundleShortVersionString" "$mount/horse.app/Contents/Info.plist")"
if [ "$version" != "$built" ]; then
  echo "The app says $built but package.json says $version." >&2
  exit 1
fi

echo ""
echo "horse $version for: $(lipo -archs "$mount/horse.app/Contents/MacOS/horse")"
shasum -a 256 "$dmg"
