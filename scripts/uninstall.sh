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

# Begin shared uninstall checks
check_prism_dir() {
  local dir="$1" kind="$2" runtime="$1" item name physical
  [ -e "$dir" ] || [ -L "$dir" ] || return 0
  physical="$(cd -P -- "$dir" && pwd -P)" || return 1
  [ "$physical" = "${dir%/}" ] && [ "$physical" != / ] && [ "$physical" != "$HOME" ] || return 1
  case "$physical/" in */Orca.app/*) return 1 ;; esac
  local unsafe
  unsafe="$(find "$dir" \( -type l -o -iname Orca.app -o -iname Orca.exe \) -print)" || return 1
  [ -z "$unsafe" ] || return 1
  if [ "$kind" = app ]; then
    runtime="$dir/Contents/Resources/runtime"
    [ -f "$dir/Contents/MacOS/launch" ] || return 1
    [ "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$dir/Contents/Info.plist")" = io.fishkiller.orca-prism.launcher ] || return 1
  fi
  [ -f "$runtime/bin/orca-prism.mjs" ] && [ -f "$runtime/package.json" ] || return 1
  /usr/bin/grep -Eq '^[[:space:]]*"name"[[:space:]]*:[[:space:]]*"orca-prism-suite"[[:space:]]*,?$' "$runtime/package.json" || return 1
  for item in "$dir"/* "$dir"/.[!.]* "$dir"/..?*; do
    [ -e "$item" ] || continue
    name="${item##*/}"
    case "$kind:$name" in
      app:Contents|support:bin|support:src|support:vendor|support:icons|support:themes|support:backups)
        [ -d "$item" ] || return 1 ;;
      support:package.json|support:LICENSE|support:NOTICE|support:.runtime-version|support:config.json|support:daemon.lock|support:daemon.log|support:update-state.json|*:.DS_Store)
        [ -f "$item" ] || return 1 ;;
      *) echo "Unknown item: $item" >&2; return 1 ;;
    esac
  done
}

require_prism_dir() {
  check_prism_dir "$1" "$2" || {
    echo "Refusing unsafe or unverified Orca Prism directory: $1" >&2
    exit 1
  }
}
# End shared uninstall checks

require_prism_dir "$APP_SUPPORT_DIR" support
require_prism_dir "$APP_BUNDLE" app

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

require_prism_dir "$APP_SUPPORT_DIR" support
require_prism_dir "$APP_BUNDLE" app
rm -f "$PLIST_DEST"
rm -rf -- "$APP_BUNDLE"
rm -rf -- "$APP_SUPPORT_DIR"

echo "Orca Prism Suite completely uninstalled. /Applications/Orca.app was never modified."
