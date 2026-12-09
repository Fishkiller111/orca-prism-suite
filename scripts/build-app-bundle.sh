#!/usr/bin/env bash
set -euo pipefail

# Shared builder for self-contained Orca Prism.app bundle.
# Used by both scripts/install.sh and scripts/build-dmg.sh.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
APP_BUNDLE=""
ICON_SRC=""
VERSION_STR=""

while [ $# -gt 0 ]; do
  case "$1" in
    --dest)
      APP_BUNDLE="${2:-}"
      shift 2
      ;;
    --icon)
      ICON_SRC="${2:-}"
      shift 2
      ;;
    --version)
      VERSION_STR="${2:-}"
      shift 2
      ;;
    --repo-root)
      REPO_ROOT="${2:-}"
      shift 2
      ;;
    -h|--help)
      echo "Usage: $0 --dest <path/to/Orca Prism.app> [--icon <icon.png>] [--version <ver>] [--repo-root <dir>]"
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      exit 2
      ;;
  esac
done

if [ -z "$APP_BUNDLE" ]; then
  echo "Error: --dest <path/to/Orca Prism.app> is required." >&2
  exit 2
fi

REPO_ROOT="$(cd "$REPO_ROOT" && pwd)"

if [ -z "$VERSION_STR" ]; then
  VERSION_STR="$(/usr/bin/sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$REPO_ROOT/package.json" | /usr/bin/head -n 1)"
  [ -n "$VERSION_STR" ] || VERSION_STR="1.0.0"
fi

if [ -z "$ICON_SRC" ]; then
  if [ -f "$REPO_ROOT/src/themes/assets/icons/obsidian.png" ]; then
    ICON_SRC="$REPO_ROOT/src/themes/assets/icons/obsidian.png"
  else
    ICON_SRC="$REPO_ROOT/assets/icon.png"
  fi
fi

CONTENTS_DIR="$APP_BUNDLE/Contents"
MACOS_DIR="$CONTENTS_DIR/MacOS"
RESOURCES_DIR="$CONTENTS_DIR/Resources"
RUNTIME_DIR="$RESOURCES_DIR/runtime"

mkdir -p "$MACOS_DIR" "$RESOURCES_DIR"
cp "$REPO_ROOT/launcher/Info.plist" "$CONTENTS_DIR/Info.plist"
BUNDLE_VERSION_NUM="${VERSION_STR%%[-+]*}"
[ -n "$BUNDLE_VERSION_NUM" ] || BUNDLE_VERSION_NUM="$VERSION_STR"
if command -v plutil >/dev/null 2>&1; then
  plutil -replace CFBundleShortVersionString -string "$VERSION_STR" "$CONTENTS_DIR/Info.plist"
  plutil -replace CFBundleVersion -string "$BUNDLE_VERSION_NUM" "$CONTENTS_DIR/Info.plist"
  plutil -lint "$CONTENTS_DIR/Info.plist" >/dev/null
fi

cp "$REPO_ROOT/launcher/launch.sh" "$RESOURCES_DIR/launch.sh"
chmod +x "$RESOURCES_DIR/launch.sh"

if command -v clang >/dev/null 2>&1; then
  if ! clang -O2 -Wall -Wextra -Werror -arch arm64 -arch x86_64 -mmacosx-version-min=12.0 "$REPO_ROOT/launcher/launcher.c" -o "$MACOS_DIR/launch" 2>/dev/null; then
    clang -O2 -Wall -Wextra "$REPO_ROOT/launcher/launcher.c" -o "$MACOS_DIR/launch"
  fi
  chmod +x "$MACOS_DIR/launch"
else
  cp "$REPO_ROOT/launcher/launch.sh" "$MACOS_DIR/launch"
  chmod +x "$MACOS_DIR/launch"
fi

if [ -f "$ICON_SRC" ] && command -v sips >/dev/null 2>&1 && command -v iconutil >/dev/null 2>&1; then
  TMP_ICON_DIR="$(mktemp -d)"
  trap 'rm -rf "$TMP_ICON_DIR"' EXIT
  ICONSET="$TMP_ICON_DIR/AppIcon.iconset"
  mkdir -p "$ICONSET"
  for sz in 16 32 128 256 512; do
    sips -z "$sz" "$sz" "$ICON_SRC" --out "$ICONSET/icon_${sz}x${sz}.png" >/dev/null
    sz2=$((sz * 2))
    sips -z "$sz2" "$sz2" "$ICON_SRC" --out "$ICONSET/icon_${sz}x${sz}@2x.png" >/dev/null
  done
  iconutil -c icns "$ICONSET" -o "$RESOURCES_DIR/AppIcon.icns"
  /usr/bin/shasum -a 256 "$ICON_SRC" | /usr/bin/awk '{print tolower($1)}' > "$RESOURCES_DIR/AppIcon.sha256"
  rm -rf "$TMP_ICON_DIR"
  trap - EXIT
fi

rm -rf "$RUNTIME_DIR"
mkdir -p "$RUNTIME_DIR/launcher" "$RUNTIME_DIR/assets"
cp -R "$REPO_ROOT/bin" "$RUNTIME_DIR/bin"
cp -R "$REPO_ROOT/src" "$RUNTIME_DIR/src"
cp -R "$REPO_ROOT/vendor" "$RUNTIME_DIR/vendor"
cp "$REPO_ROOT/launcher/io.fishkiller.orca-prism.plist" "$RUNTIME_DIR/launcher/io.fishkiller.orca-prism.plist"
cp "$REPO_ROOT/assets/icon.png" "$RUNTIME_DIR/assets/icon.png"
cp "$REPO_ROOT/package.json" "$RUNTIME_DIR/package.json"
cp "$REPO_ROOT/LICENSE" "$RUNTIME_DIR/LICENSE"
cp "$REPO_ROOT/NOTICE" "$RUNTIME_DIR/NOTICE"
chmod +x "$RUNTIME_DIR/bin/orca-prism.mjs"
find "$RUNTIME_DIR" -name '.DS_Store' -delete 2>/dev/null || true

CONTENT_HASH="$(
  cd "$RUNTIME_DIR" && \
  find . -type f ! -name 'VERSION' -print0 | \
  LC_ALL=C sort -z | \
  xargs -0 /usr/bin/shasum -a 256 | \
  /usr/bin/shasum -a 256 | \
  /usr/bin/awk '{print substr($1, 1, 12)}'
)"
printf '%s+%s\n' "$VERSION_STR" "$CONTENT_HASH" > "$RUNTIME_DIR/VERSION"

if command -v xattr >/dev/null 2>&1; then
  xattr -crs "$APP_BUNDLE" 2>/dev/null || true
fi

if command -v codesign >/dev/null 2>&1; then
  codesign --force --deep --sign - "$APP_BUNDLE" >/dev/null
  codesign --verify --deep --strict "$APP_BUNDLE" >/dev/null
fi
