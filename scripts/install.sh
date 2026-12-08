#!/usr/bin/env bash
set -euo pipefail

# Orca Prism Suite — Lossless macOS Installer
# Never modifies, kills, or restarts /Applications/Orca.app.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

APP_SUPPORT_DIR="${ORCA_PRISM_APP_SUPPORT:-$HOME/Library/Application Support/orca-prism}"
APP_INSTALL_DIR="${ORCA_PRISM_APP_DIR:-$HOME/Applications}"
LAUNCH_AGENTS_DIR="${ORCA_PRISM_LAUNCH_AGENTS_DIR:-$HOME/Library/LaunchAgents}"
PLIST_LABEL="io.fishkiller.orca-prism"
PLIST_DEST="$LAUNCH_AGENTS_DIR/$PLIST_LABEL.plist"
APP_BUNDLE="$APP_INSTALL_DIR/Orca Prism.app"

NO_LAUNCHCTL=0
for arg in "$@"; do
  case "$arg" in
    --no-launchctl) NO_LAUNCHCTL=1 ;;
    -h|--help)
      echo "Usage: $0 [--no-launchctl]"
      exit 0
      ;;
    *)
      echo "Unknown option: $arg" >&2
      exit 2
      ;;
  esac
done

NODE_BIN="${ORCA_PRISM_NODE_BIN:-$(command -v node || true)}"
if [ -z "$NODE_BIN" ] || [ ! -x "$NODE_BIN" ]; then
  echo "Error: node executable not found in PATH." >&2
  exit 1
fi

echo "==> Installing Orca Prism runtime into: $APP_SUPPORT_DIR"
mkdir -p "$APP_SUPPORT_DIR" "$APP_SUPPORT_DIR/themes"
rm -rf "$APP_SUPPORT_DIR/bin" "$APP_SUPPORT_DIR/src" "$APP_SUPPORT_DIR/vendor"
cp -R "$REPO_ROOT/bin" "$APP_SUPPORT_DIR/bin"
cp -R "$REPO_ROOT/src" "$APP_SUPPORT_DIR/src"
cp -R "$REPO_ROOT/vendor" "$APP_SUPPORT_DIR/vendor"
cp "$REPO_ROOT/package.json" "$APP_SUPPORT_DIR/package.json"
cp "$REPO_ROOT/LICENSE" "$APP_SUPPORT_DIR/LICENSE"
cp "$REPO_ROOT/NOTICE" "$APP_SUPPORT_DIR/NOTICE"
chmod +x "$APP_SUPPORT_DIR/bin/orca-prism.mjs"

CONFIG_FILE="$APP_SUPPORT_DIR/config.json"
if [ ! -f "$CONFIG_FILE" ]; then
  cat >"$CONFIG_FILE" <<'JSON'
{
  "theme": "obsidian",
  "palette": "obsidian",
  "motionLevel": "ultra",
  "performanceMode": "balanced",
  "ambientIntensity": 1,
  "accentTone": "follow",
  "homeRipple": true,
  "prismRim": true,
  "convAura": true,
  "mascot": "crab",
  "smoothCaret": true,
  "streamFade": true,
  "glassmorphism": true,
  "hideVideoWallpaper": true,
  "contextVial": true,
  "effortSlider": true,
  "streamTelemetry": true,
  "clickRipple": true,
  "usageComponent": true
}
JSON
  echo "==> Wrote default config: $CONFIG_FILE"
else
  echo "==> Preserved existing config: $CONFIG_FILE"
fi

echo "==> Exporting theme app icons into: $APP_SUPPORT_DIR/icons"
mkdir -p "$APP_SUPPORT_DIR/icons"
if [ -d "$REPO_ROOT/src/themes/assets/icons" ]; then
  for icon_png in "$REPO_ROOT/src/themes/assets/icons/"*.png; do
    [ -f "$icon_png" ] || continue
    case "$(basename "$icon_png")" in
      *-thumb.png) continue ;;
    esac
    cp "$icon_png" "$APP_SUPPORT_DIR/icons/$(basename "$icon_png")"
  done
fi

ACTIVE_THEME="$("$NODE_BIN" -e '
const fs = require("fs");
try {
  const cfg = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
  const t = typeof cfg.theme === "string" ? cfg.theme.trim() : "";
  if (t && /^[a-z0-9][a-z0-9_-]{0,47}$/.test(t)) {
    process.stdout.write(t);
    process.exit(0);
  }
} catch {}
process.stdout.write("obsidian");
' "$CONFIG_FILE")"

ACTIVE_ICON_SRC="$APP_SUPPORT_DIR/icons/$ACTIVE_THEME.png"
if [ ! -f "$ACTIVE_ICON_SRC" ] && [ -f "$APP_SUPPORT_DIR/icons/obsidian.png" ]; then
  ACTIVE_ICON_SRC="$APP_SUPPORT_DIR/icons/obsidian.png"
fi
if [ -f "$ACTIVE_ICON_SRC" ]; then
  cp "$ACTIVE_ICON_SRC" "$APP_SUPPORT_DIR/icons/current.png"
  ICON_SRC="$ACTIVE_ICON_SRC"
else
  ICON_SRC="$REPO_ROOT/assets/icon.png"
fi

echo "==> Building lossless wrapper app: $APP_BUNDLE (icon: $(basename "$ICON_SRC"))"
mkdir -p "$APP_BUNDLE/Contents/MacOS" "$APP_BUNDLE/Contents/Resources"
cp "$REPO_ROOT/launcher/Info.plist" "$APP_BUNDLE/Contents/Info.plist"
cp "$REPO_ROOT/launcher/launch.sh" "$APP_BUNDLE/Contents/MacOS/launch"
chmod +x "$APP_BUNDLE/Contents/MacOS/launch"
plutil -lint "$APP_BUNDLE/Contents/Info.plist" >/dev/null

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
  iconutil -c icns "$ICONSET" -o "$APP_BUNDLE/Contents/Resources/AppIcon.icns"
  rm -rf "$TMP_ICON_DIR"
  trap - EXIT
fi

echo "==> Generating LaunchAgent plist: $PLIST_DEST"
mkdir -p "$LAUNCH_AGENTS_DIR"
"$NODE_BIN" -e '
const fs = require("fs");
const [tpl, dest, nodeBin, appDir] = process.argv.slice(1);
const xmlEsc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const content = fs.readFileSync(tpl, "utf8")
  .replaceAll("__NODE_BIN__", xmlEsc(nodeBin))
  .replaceAll("__APP_SUPPORT_DIR__", xmlEsc(appDir));
fs.writeFileSync(dest, content, "utf8");
' "$REPO_ROOT/launcher/$PLIST_LABEL.plist" "$PLIST_DEST" "$NODE_BIN" "$APP_SUPPORT_DIR"

plutil -lint "$PLIST_DEST" >/dev/null

if [ "$NO_LAUNCHCTL" -eq 0 ] && command -v launchctl >/dev/null 2>&1; then
  UID_NUM="$(id -u)"
  SERVICE_TARGET="gui/$UID_NUM/$PLIST_LABEL"
  launchctl bootout "$SERVICE_TARGET" >/dev/null 2>&1 || true
  # launchctl bootout releases the service slot asynchronously; wait up to ~3s
  for _ in $(seq 1 15); do
    if ! launchctl print "$SERVICE_TARGET" >/dev/null 2>&1; then
      break
    fi
    sleep 0.2
  done
  if ! launchctl bootstrap "gui/$UID_NUM" "$PLIST_DEST" 2>/dev/null; then
    sleep 1
    launchctl bootstrap "gui/$UID_NUM" "$PLIST_DEST"
  fi
  launchctl kickstart -k "$SERVICE_TARGET" >/dev/null 2>&1 || true
  echo "==> LaunchAgent loaded: $PLIST_LABEL"
else
  echo "==> Skipped launchctl registration (--no-launchctl)"
fi

echo ""
echo "Orca Prism Suite installed cleanly (zero changes to /Applications/Orca.app)."
echo "Launch Orca via: \"$APP_BUNDLE\" to activate the optical bridge."
