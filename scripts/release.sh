#!/usr/bin/env bash
set -euo pipefail

# One-command release artifact packager & optional GitHub publisher for Orca Prism Suite.
# Default mode is --build-only (safe, local-only). Pass --publish to upload via `gh`.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

VERSION_STR=""
REPO_SLUG="Fishkiller111/orca-prism-suite"
NOTES_TEXT=""
NOTES_FILE=""
OUT_DIR="$REPO_ROOT/dist"
MODE="build-only"

while [ $# -gt 0 ]; do
  case "$1" in
    --version)
      VERSION_STR="${2:-}"
      shift 2
      ;;
    --repo)
      REPO_SLUG="${2:-}"
      shift 2
      ;;
    --notes)
      NOTES_TEXT="${2:-}"
      shift 2
      ;;
    --notes-file)
      NOTES_FILE="${2:-}"
      shift 2
      ;;
    --out-dir)
      OUT_DIR="${2:-}"
      shift 2
      ;;
    --build-only)
      MODE="build-only"
      shift
      ;;
    --publish)
      MODE="publish"
      shift
      ;;
    -h|--help)
      cat <<'HELP'
Usage: scripts/release.sh [options]

Options:
  --version <X.Y.Z>    Release semver (default: package.json version)
  --repo <owner/repo>  GitHub repo slug (default: Fishkiller111/orca-prism-suite)
  --notes <text>       Release notes text
  --notes-file <path>  Read release notes from file
  --out-dir <dir>      Output directory (default: dist/)
  --build-only         Build local release assets only (default)
  --publish            Publish release & assets to GitHub via `gh`
  -h, --help           Show help
HELP
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      exit 2
      ;;
  esac
done

if [ -z "$VERSION_STR" ]; then
  VERSION_STR="$(/usr/bin/sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$REPO_ROOT/package.json" | /usr/bin/head -n 1)"
fi
VERSION_STR="${VERSION_STR#v}"
if [ -z "$VERSION_STR" ]; then
  echo "Error: could not determine release version." >&2
  exit 1
fi

if ! printf '%s' "$REPO_SLUG" | /usr/bin/grep -Eq '^[A-Za-z0-9._-]+/[A-Za-z0-9._-]+$'; then
  echo "Error: invalid --repo slug: $REPO_SLUG" >&2
  exit 2
fi

if [ -n "$NOTES_FILE" ]; then
  if [ ! -f "$NOTES_FILE" ]; then
    echo "Error: notes file not found: $NOTES_FILE" >&2
    exit 1
  fi
  NOTES_TEXT="$(/bin/cat "$NOTES_FILE")"
fi
if [ -z "$NOTES_TEXT" ]; then
  NOTES_TEXT="Orca Prism Suite v$VERSION_STR"
fi

mkdir -p "$OUT_DIR"
OUT_DIR_ABS="$(cd "$OUT_DIR" && pwd)"

DMG_NAME="Orca-Prism-macOS.dmg"
ZIP_NAME="Orca-Prism-macOS-app.zip"
TAR_NAME="orca-prism-runtime.tar.gz"
SUMS_NAME="SHA256SUMS.txt"
MANIFEST_NAME="latest.json"

DMG_PATH="$OUT_DIR_ABS/$DMG_NAME"
ZIP_PATH="$OUT_DIR_ABS/$ZIP_NAME"
TAR_PATH="$OUT_DIR_ABS/$TAR_NAME"
SUMS_PATH="$OUT_DIR_ABS/$SUMS_NAME"
MANIFEST_PATH="$OUT_DIR_ABS/$MANIFEST_NAME"

STAGING_DIR="$(mktemp -d)"
trap 'rm -rf "$STAGING_DIR"' EXIT

ICON_SRC="$REPO_ROOT/src/themes/assets/icons/obsidian.png"
if [ ! -f "$ICON_SRC" ]; then
  ICON_SRC="$REPO_ROOT/assets/icon.png"
fi

echo "==> Building signed Universal Orca Prism.app (v$VERSION_STR)"
STAGED_APP="$STAGING_DIR/Orca Prism.app"
bash "$SCRIPT_DIR/build-app-bundle.sh" \
  --dest "$STAGED_APP" \
  --icon "$ICON_SRC" \
  --version "$VERSION_STR" \
  --repo-root "$REPO_ROOT"

# Ensure embedded runtime package.json matches --version when overridden
NODE_BIN="$(command -v node || true)"
if [ -n "$NODE_BIN" ] && [ -x "$NODE_BIN" ]; then
  UPDATED_PKG="$("$NODE_BIN" -e '
const fs = require("fs");
const p = process.argv[1];
const ver = process.argv[2];
const pkg = JSON.parse(fs.readFileSync(p, "utf8"));
if (pkg.version !== ver) {
  pkg.version = ver;
  fs.writeFileSync(p, JSON.stringify(pkg, null, 2) + "\n", "utf8");
  process.stdout.write("1");
} else {
  process.stdout.write("0");
}
' "$STAGED_APP/Contents/Resources/runtime/package.json" "$VERSION_STR")"
  if [ "$UPDATED_PKG" = "1" ]; then
    CONTENT_HASH="$(
      cd "$STAGED_APP/Contents/Resources/runtime" && \
      find . -type f ! -name 'VERSION' -print0 | \
      LC_ALL=C sort -z | \
      xargs -0 /usr/bin/shasum -a 256 | \
      /usr/bin/shasum -a 256 | \
      /usr/bin/awk '{print substr($1, 1, 12)}'
    )"
    printf '%s+%s\n' "$VERSION_STR" "$CONTENT_HASH" > "$STAGED_APP/Contents/Resources/runtime/VERSION"
    if command -v codesign >/dev/null 2>&1; then
      codesign --force --deep --sign - "$STAGED_APP" >/dev/null
      codesign --verify --deep --strict "$STAGED_APP" >/dev/null
    fi
  fi
fi

echo "==> Creating $ZIP_NAME via ditto"
rm -f "$ZIP_PATH"
ditto -c -k --sequesterRsrc --keepParent "$STAGED_APP" "$ZIP_PATH"

echo "==> Creating $TAR_NAME"
rm -f "$TAR_PATH"
tar -czf "$TAR_PATH" -C "$STAGED_APP/Contents/Resources/runtime" .

echo "==> Creating $DMG_NAME"
bash "$SCRIPT_DIR/build-dmg.sh" \
  --out "$DMG_PATH" \
  --version "$VERSION_STR"

echo "==> Writing $SUMS_NAME and $MANIFEST_NAME"
if [ -z "$NODE_BIN" ] || [ ! -x "$NODE_BIN" ]; then
  echo "Error: node is required to generate $MANIFEST_NAME cleanly." >&2
  exit 1
fi

"$NODE_BIN" "$REPO_ROOT/scripts/merge-release-manifests.mjs" \
  --version "$VERSION_STR" \
  --repo "$REPO_SLUG" \
  --notes "$NOTES_TEXT" \
  --dist-dir "$OUT_DIR_ABS" \
  --out-manifest "$MANIFEST_PATH" \
  --out-sums "$SUMS_PATH"

echo "==> Release artifacts built in $OUT_DIR_ABS:"
ls -lh "$DMG_PATH" "$ZIP_PATH" "$TAR_PATH" "$SUMS_PATH" "$MANIFEST_PATH"

if [ "$MODE" = "publish" ]; then
  if ! command -v gh >/dev/null 2>&1; then
    echo "Error: gh CLI is required for --publish." >&2
    exit 1
  fi
  gh auth status >/dev/null
  TAG_NAME="v$VERSION_STR"
  RELEASE_URL="https://github.com/$REPO_SLUG/releases/tag/$TAG_NAME"
  PUBLISH_FILES=("$DMG_PATH" "$ZIP_PATH" "$TAR_PATH" "$SUMS_PATH" "$MANIFEST_PATH")
  if [ -f "$OUT_DIR_ABS/Orca-Prism-Windows.zip" ]; then
    PUBLISH_FILES+=("$OUT_DIR_ABS/Orca-Prism-Windows.zip")
  fi
  if [ -f "$OUT_DIR_ABS/Orca-Prism-Windows-Setup.exe" ]; then
    PUBLISH_FILES+=("$OUT_DIR_ABS/Orca-Prism-Windows-Setup.exe")
  fi
  echo "==> Publishing GitHub Release $TAG_NAME to $REPO_SLUG"
  if gh release view "$TAG_NAME" --repo "$REPO_SLUG" >/dev/null 2>&1; then
    gh release upload "$TAG_NAME" --repo "$REPO_SLUG" --clobber "${PUBLISH_FILES[@]}"
  else
    gh release create "$TAG_NAME" --repo "$REPO_SLUG" \
      --title "Orca Prism $TAG_NAME" \
      --notes "$NOTES_TEXT" \
      "${PUBLISH_FILES[@]}"
  fi
  echo "==> Published $RELEASE_URL"
fi
