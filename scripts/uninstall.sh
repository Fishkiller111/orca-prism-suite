#!/usr/bin/env bash
set -euo pipefail

# Orca Prism Suite — Lossless macOS Uninstaller
# Removes injected effects from live Orca pages, unloads LaunchAgent, and deletes
# all Orca Prism files without touching /Applications/Orca.app.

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
if [ -n "$NODE_BIN" ] && [ -x "$NODE_BIN" ] && [ -f "$APP_SUPPORT_DIR/bin/orca-prism.mjs" ]; then
  echo "==> Removing Orca Prism runtime from live Orca CDP pages (if any)..."
  ORCA_PRISM_HOME="$APP_SUPPORT_DIR" "$NODE_BIN" "$APP_SUPPORT_DIR/bin/orca-prism.mjs" remove >/dev/null 2>&1 || true
fi

if [ "$NO_LAUNCHCTL" -eq 0 ] && command -v launchctl >/dev/null 2>&1; then
  UID_NUM="$(id -u)"
  echo "==> Unloading LaunchAgent: $PLIST_LABEL"
  launchctl bootout "gui/$UID_NUM/$PLIST_LABEL" >/dev/null 2>&1 || true
fi

rm -f "$PLIST_DEST"
rm -rf "$APP_BUNDLE"
rm -rf "$APP_SUPPORT_DIR"

echo "Orca Prism Suite completely uninstalled. /Applications/Orca.app was never modified."
