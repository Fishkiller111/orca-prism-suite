#!/bin/sh
set -eu

# Orca Prism lossless self-bootstrapping wrapper launcher
# Never modifies /Applications/Orca.app.

unset ELECTRON_RUN_AS_NODE

is_zh_locale() {
  _hint="${ORCA_PRISM_LANG:-${LC_ALL:-${LANG:-}}}"
  if [ -z "$_hint" ]; then
    _hint="$(/usr/bin/defaults read -g AppleLanguages 2>/dev/null | /usr/bin/head -n 3 | /usr/bin/tr '\n' ' ' || true)"
  fi
  case "$_hint" in
    *zh*|*ZH*|*cn*|*CN*) return 0 ;;
    *) return 1 ;;
  esac
}

show_error_dialog() {
  _msg="$1"
  /usr/bin/osascript - "$_msg" <<'APPLESCRIPT' >/dev/null 2>&1 || true
on run argv
  display dialog (item 1 of argv) with title "Orca Prism" buttons {"OK"} default button "OK"
end run
APPLESCRIPT
}

# 1. Locate Orca.app
resolve_target_app() {
  if [ -n "${ORCA_PRISM_TARGET_APP:-}" ] && [ -d "$ORCA_PRISM_TARGET_APP" ]; then
    printf '%s\n' "$ORCA_PRISM_TARGET_APP"
    return 0
  fi
  if [ -d "/Applications/Orca.app" ]; then
    printf '%s\n' "/Applications/Orca.app"
    return 0
  fi
  if [ -d "$HOME/Applications/Orca.app" ]; then
    printf '%s\n' "$HOME/Applications/Orca.app"
    return 0
  fi
  return 1
}

TARGET_APP="$(resolve_target_app || true)"
if [ -z "$TARGET_APP" ]; then
  if is_zh_locale; then
    NOT_FOUND_MSG="$(printf '未在 /Applications 或 ~/Applications 中找到 Orca.app。\n\n请先安装 Orca，再启动 Orca Prism。')"
  else
    NOT_FOUND_MSG="$(printf 'Orca.app was not found in /Applications or ~/Applications.\n\nPlease install Orca first, then launch Orca Prism.')"
  fi
  show_error_dialog "$NOT_FOUND_MSG"
  printf '%s\n' "$NOT_FOUND_MSG" >&2
  exit 1
fi

# 2. Locate Embedded Runtime inside Orca Prism.app
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_CONTENTS="$(cd "$SCRIPT_DIR/.." && pwd)"
APP_BUNDLE="$(cd "$APP_CONTENTS/.." && pwd)"
EMBEDDED_RUNTIME="$APP_CONTENTS/Resources/runtime"

if [ ! -f "$EMBEDDED_RUNTIME/bin/orca-prism.mjs" ] || [ ! -d "$EMBEDDED_RUNTIME/src" ] || [ ! -d "$EMBEDDED_RUNTIME/vendor" ]; then
  if is_zh_locale; then
    BAD_BUNDLE_MSG='Orca Prism.app 内置运行时不完整，请重新从安装包拖入应用程序文件夹。'
  else
    BAD_BUNDLE_MSG='Orca Prism.app embedded runtime is incomplete. Please reinstall from the .dmg image.'
  fi
  show_error_dialog "$BAD_BUNDLE_MSG"
  printf '%s\n' "$BAD_BUNDLE_MSG" >&2
  exit 1
fi

# 3. Sync Embedded Runtime into $APP_SUPPORT_DIR (strictly preserving config.json & themes/)
APP_SUPPORT_DIR="${ORCA_PRISM_APP_SUPPORT:-$HOME/Library/Application Support/orca-prism}"
LAUNCH_AGENTS_DIR="${ORCA_PRISM_LAUNCH_AGENTS_DIR:-$HOME/Library/LaunchAgents}"
PLIST_LABEL="io.fishkiller.orca-prism"
PLIST_DEST="$LAUNCH_AGENTS_DIR/$PLIST_LABEL.plist"
CONFIG_FILE="$APP_SUPPORT_DIR/config.json"

EMBEDDED_VERSION=""
if [ -f "$EMBEDDED_RUNTIME/VERSION" ]; then
  EMBEDDED_VERSION="$(/bin/cat "$EMBEDDED_RUNTIME/VERSION" 2>/dev/null || true)"
fi
INSTALLED_VERSION=""
if [ -f "$APP_SUPPORT_DIR/.runtime-version" ]; then
  INSTALLED_VERSION="$(/bin/cat "$APP_SUPPORT_DIR/.runtime-version" 2>/dev/null || true)"
fi

NEED_RUNTIME_SYNC=0
if [ -z "$EMBEDDED_VERSION" ] || [ "$EMBEDDED_VERSION" != "$INSTALLED_VERSION" ]; then
  NEED_RUNTIME_SYNC=1
elif [ ! -f "$APP_SUPPORT_DIR/bin/orca-prism.mjs" ] || [ ! -d "$APP_SUPPORT_DIR/src" ] || [ ! -d "$APP_SUPPORT_DIR/vendor" ] || [ ! -f "$APP_SUPPORT_DIR/icons/current.png" ]; then
  NEED_RUNTIME_SYNC=1
fi

RUNTIME_SYNCED=0
if [ "$NEED_RUNTIME_SYNC" -eq 1 ]; then
  /bin/mkdir -p "$APP_SUPPORT_DIR" "$APP_SUPPORT_DIR/themes" "$APP_SUPPORT_DIR/icons"
  /bin/rm -rf "$APP_SUPPORT_DIR/bin" "$APP_SUPPORT_DIR/src" "$APP_SUPPORT_DIR/vendor"
  /bin/cp -R "$EMBEDDED_RUNTIME/bin" "$APP_SUPPORT_DIR/bin"
  /bin/cp -R "$EMBEDDED_RUNTIME/src" "$APP_SUPPORT_DIR/src"
  /bin/cp -R "$EMBEDDED_RUNTIME/vendor" "$APP_SUPPORT_DIR/vendor"
  /bin/cp "$EMBEDDED_RUNTIME/package.json" "$APP_SUPPORT_DIR/package.json"
  /bin/cp "$EMBEDDED_RUNTIME/LICENSE" "$APP_SUPPORT_DIR/LICENSE"
  /bin/cp "$EMBEDDED_RUNTIME/NOTICE" "$APP_SUPPORT_DIR/NOTICE"
  /bin/chmod +x "$APP_SUPPORT_DIR/bin/orca-prism.mjs"

  if [ -d "$APP_SUPPORT_DIR/src/themes/assets/icons" ]; then
    for icon_png in "$APP_SUPPORT_DIR/src/themes/assets/icons/"*.png; do
      [ -f "$icon_png" ] || continue
      icon_base="$(/usr/bin/basename "$icon_png")"
      case "$icon_base" in
        *-thumb.png) continue ;;
      esac
      /bin/cp "$icon_png" "$APP_SUPPORT_DIR/icons/$icon_base"
    done
  fi
  RUNTIME_SYNCED=1
fi

/bin/mkdir -p "$APP_SUPPORT_DIR" "$APP_SUPPORT_DIR/themes" "$APP_SUPPORT_DIR/icons"
if [ ! -f "$CONFIG_FILE" ]; then
  /bin/cat >"$CONFIG_FILE" <<'JSON'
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
fi

# 4. Resolve Compatible JS Runtime (Node >= 22 OR fallback ELECTRON_RUN_AS_NODE=1 on Orca.app)
check_js_runtime() {
  _bin="$1"
  _use_electron="$2"
  [ -n "$_bin" ] && [ -x "$_bin" ] || return 1
  if [ "$_use_electron" = "1" ]; then
    ELECTRON_RUN_AS_NODE=1 "$_bin" -e 'process.exit(typeof WebSocket==="function"&&typeof fetch==="function"?0:1)' >/dev/null 2>&1
  else
    (
      unset ELECTRON_RUN_AS_NODE
      "$_bin" -e 'process.exit(typeof WebSocket==="function"&&typeof fetch==="function"?0:1)' >/dev/null 2>&1
    )
  fi
}

RUNTIME_BIN=""
USE_ELECTRON_AS_NODE=0

if [ "${ORCA_PRISM_SKIP_SYSTEM_NODE:-0}" != "1" ]; then
  # 4.1 Explicit ORCA_PRISM_NODE_BIN override
  if [ -n "${ORCA_PRISM_NODE_BIN:-}" ] && check_js_runtime "$ORCA_PRISM_NODE_BIN" 0; then
    RUNTIME_BIN="$ORCA_PRISM_NODE_BIN"
  fi

  # 4.2 node on PATH
  if [ -z "$RUNTIME_BIN" ]; then
    _path_node="$(command -v node 2>/dev/null || true)"
    if [ -n "$_path_node" ] && check_js_runtime "$_path_node" 0; then
      RUNTIME_BIN="$_path_node"
    fi
  fi

  # 4.3 Homebrew / standard macOS locations
  if [ -z "$RUNTIME_BIN" ]; then
    for _cand in /opt/homebrew/bin/node /usr/local/bin/node; do
      if check_js_runtime "$_cand" 0; then
        RUNTIME_BIN="$_cand"
        break
      fi
    done
  fi

  # 4.4 Latest nvm version (descending)
  if [ -z "$RUNTIME_BIN" ] && [ -d "$HOME/.nvm/versions/node" ]; then
    _nvm_candidates="$(
      for _d in "$HOME/.nvm/versions/node"/*; do
        [ -d "$_d" ] || continue
        _base="$(/usr/bin/basename "$_d")"
        printf '%s\t%s\n' "${_base#v}" "$_d/bin/node"
      done | /usr/bin/sort -t. -k1,1nr -k2,2nr -k3,3nr | /usr/bin/cut -f2
    )"
    for _cand in $_nvm_candidates; do
      if check_js_runtime "$_cand" 0; then
        RUNTIME_BIN="$_cand"
        break
      fi
    done
  fi

  # 4.5 Volta / fnm / asdf / mise
  if [ -z "$RUNTIME_BIN" ]; then
    for _cand in \
      "$HOME/.volta/bin/node" \
      "$HOME/.fnm/aliases/default/bin/node" \
      "$HOME/.asdf/shims/node" \
      "$HOME/.local/share/mise/shims/node"; do
      if check_js_runtime "$_cand" 0; then
        RUNTIME_BIN="$_cand"
        break
      fi
    done
  fi
fi

# 4.6 Zero-Node Fallback: Orca.app built-in Electron runtime with ELECTRON_RUN_AS_NODE=1
if [ -z "$RUNTIME_BIN" ]; then
  ORCA_EXEC="$TARGET_APP/Contents/MacOS/Orca"
  if check_js_runtime "$ORCA_EXEC" 1; then
    RUNTIME_BIN="$ORCA_EXEC"
    USE_ELECTRON_AS_NODE=1
  fi
fi

if [ -z "$RUNTIME_BIN" ]; then
  if is_zh_locale; then
    NO_JS_MSG="$(printf '未找到兼容的 Node.js (>= 22) 运行时，且 Orca 内置运行时检查未通过。\n\n请安装 Node.js 22+（例如执行 brew install node 或访问 https://nodejs.org）后重试。')"
  else
    NO_JS_MSG="$(printf 'No compatible Node.js (>= 22) runtime was found, and Orca built-in Electron fallback failed.\n\nPlease install Node.js 22+ (e.g. brew install node or https://nodejs.org) and try again.')"
  fi
  show_error_dialog "$NO_JS_MSG"
  printf '%s\n' "$NO_JS_MSG" >&2
  exit 1
fi

# Finish Step 3 icon & version stamp once runtime is resolved
if [ "$RUNTIME_SYNCED" -eq 1 ] || [ ! -f "$APP_SUPPORT_DIR/icons/current.png" ] || [ ! -f "$APP_SUPPORT_DIR/.runtime-version" ]; then
  _js_probe='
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
'
  if [ "$USE_ELECTRON_AS_NODE" = "1" ]; then
    ACTIVE_THEME="$(ELECTRON_RUN_AS_NODE=1 "$RUNTIME_BIN" -e "$_js_probe" "$CONFIG_FILE" 2>/dev/null || printf 'obsidian')"
  else
    ACTIVE_THEME="$("$RUNTIME_BIN" -e "$_js_probe" "$CONFIG_FILE" 2>/dev/null || printf 'obsidian')"
  fi

  ACTIVE_ICON_SRC="$APP_SUPPORT_DIR/icons/$ACTIVE_THEME.png"
  if [ ! -f "$ACTIVE_ICON_SRC" ] && [ -f "$APP_SUPPORT_DIR/icons/obsidian.png" ]; then
    ACTIVE_ICON_SRC="$APP_SUPPORT_DIR/icons/obsidian.png"
  fi
  if [ -f "$ACTIVE_ICON_SRC" ]; then
    /bin/cp "$ACTIVE_ICON_SRC" "$APP_SUPPORT_DIR/icons/current.png"
  fi
  if [ -n "$EMBEDDED_VERSION" ]; then
    printf '%s\n' "$EMBEDDED_VERSION" > "$APP_SUPPORT_DIR/.runtime-version"
  fi
fi

# 5. Ensure LaunchAgent plist is generated & loaded
xml_escape() {
  printf '%s' "$1" | /usr/bin/sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g'
}

/bin/mkdir -p "$LAUNCH_AGENTS_DIR"
PLIST_TEMPLATE="$EMBEDDED_RUNTIME/launcher/$PLIST_LABEL.plist"
TMP_PLIST="$(/usr/bin/mktemp "${TMPDIR:-/tmp}/orca-prism-plist.XXXXXX")"
trap '/bin/rm -f "$TMP_PLIST"' EXIT

if [ "$USE_ELECTRON_AS_NODE" = "1" ]; then
  ELECTRON_ENV_SNIPPET="$(printf '<key>ELECTRON_RUN_AS_NODE</key>\n    <string>1</string>')"
else
  ELECTRON_ENV_SNIPPET=""
fi

T_NODE="$(xml_escape "$RUNTIME_BIN")" \
T_APP_SUPPORT="$(xml_escape "$APP_SUPPORT_DIR")" \
T_APP_BUNDLE="$(xml_escape "$APP_BUNDLE")" \
T_ELECTRON_ENV="$ELECTRON_ENV_SNIPPET" \
/usr/bin/awk '
  function replace_all(s, tok, val,    pos, out, tlen) {
    out = ""
    tlen = length(tok)
    while ((pos = index(s, tok)) > 0) {
      out = out substr(s, 1, pos - 1) val
      s = substr(s, pos + tlen)
    }
    return out s
  }
  {
    line = $0
    if (ENVIRON["T_ELECTRON_ENV"] == "" && index(line, "<!-- __ELECTRON_RUN_AS_NODE_ENV__ -->") > 0) {
      next
    }
    line = replace_all(line, "__NODE_BIN__", ENVIRON["T_NODE"])
    line = replace_all(line, "__APP_SUPPORT_DIR__", ENVIRON["T_APP_SUPPORT"])
    line = replace_all(line, "__APP_BUNDLE_PATH__", ENVIRON["T_APP_BUNDLE"])
    line = replace_all(line, "<!-- __ELECTRON_RUN_AS_NODE_ENV__ -->", ENVIRON["T_ELECTRON_ENV"])
    print line
  }
' "$PLIST_TEMPLATE" > "$TMP_PLIST"

/usr/bin/plutil -lint "$TMP_PLIST" >/dev/null

PLIST_CHANGED=0
if [ ! -f "$PLIST_DEST" ] || ! /usr/bin/cmp -s "$TMP_PLIST" "$PLIST_DEST"; then
  /bin/mv "$TMP_PLIST" "$PLIST_DEST"
  PLIST_CHANGED=1
else
  /bin/rm -f "$TMP_PLIST"
fi
trap - EXIT

if [ "${ORCA_PRISM_NO_LAUNCHCTL:-0}" != "1" ] && command -v launchctl >/dev/null 2>&1; then
  UID_NUM="$(/usr/bin/id -u)"
  SERVICE_TARGET="gui/$UID_NUM/$PLIST_LABEL"
  PRINT_OUT="$(/bin/launchctl print "$SERVICE_TARGET" 2>/dev/null || true)"
  if [ "$PLIST_CHANGED" -eq 1 ] || [ "$RUNTIME_SYNCED" -eq 1 ] || [ -z "$PRINT_OUT" ]; then
    if [ -n "$PRINT_OUT" ]; then
      /bin/launchctl bootout "$SERVICE_TARGET" >/dev/null 2>&1 || true
      BOOTOUT_WAIT=0
      while [ "$BOOTOUT_WAIT" -lt 15 ]; do
        if ! /bin/launchctl print "$SERVICE_TARGET" >/dev/null 2>&1; then
          break
        fi
        /bin/sleep 0.2
        BOOTOUT_WAIT=$((BOOTOUT_WAIT + 1))
      done
    fi
    if ! /bin/launchctl bootstrap "gui/$UID_NUM" "$PLIST_DEST" >/dev/null 2>&1; then
      /bin/sleep 0.5
      /bin/launchctl bootstrap "gui/$UID_NUM" "$PLIST_DEST" >/dev/null 2>&1 || true
    fi
  elif ! printf '%s\n' "$PRINT_OUT" | /usr/bin/grep -q 'state = running'; then
    /bin/launchctl kickstart "$SERVICE_TARGET" >/dev/null 2>&1 || true
  fi
fi

# 6. Support bootstrap-only mode for isolated tests
if [ "${ORCA_PRISM_BOOTSTRAP_ONLY:-0}" = "1" ]; then
  exit 0
fi

# 7. CRITICAL: Ensure GUI Orca.app NEVER inherits ELECTRON_RUN_AS_NODE
unset ELECTRON_RUN_AS_NODE

detect_host_state() {
  /bin/ps -ax -o pid=,command= | /usr/bin/awk -v app="$TARGET_APP" '
    BEGIN {
      app_low = tolower(app)
      main_pfx = app_low "/contents/macos/orca"
      cdp_pid = 0
      bare_pid = 0
    }
    {
      pid = $1
      cmd = $0
      sub(/^[[:space:]]*[0-9]+[[:space:]]+/, "", cmd)
      low = tolower(cmd)
      if (index(low, "--type=") > 0 || index(low, "orca-prism") > 0 || index(low, "daemon.mjs") > 0) next
      pos = index(low, main_pfx)
      if (pos == 0) next
      after = substr(low, pos + length(main_pfx), 1)
      if (after != "" && after != " " && after != "\t" && after != "\"") next
      if (index(low, "--remote-debugging-port") > 0) {
        if (cdp_pid == 0) cdp_pid = pid
      } else {
        if (bare_pid == 0) bare_pid = pid
      }
    }
    END {
      if (cdp_pid > 0) printf "cdp %s\n", cdp_pid
      else if (bare_pid > 0) printf "bare %s\n", bare_pid
      else printf "none 0\n"
    }
  '
}

list_family_pids() {
  /bin/ps -ax -o pid=,command= | /usr/bin/awk -v app="$TARGET_APP" '
    BEGIN {
      app_low = tolower(app)
      macos_pfx = app_low "/contents/macos/"
      fw_pfx = app_low "/contents/frameworks/"
    }
    {
      pid = $1
      cmd = $0
      sub(/^[[:space:]]*[0-9]+[[:space:]]+/, "", cmd)
      low = tolower(cmd)
      if (index(low, "orca-prism") > 0 || index(low, "daemon.mjs") > 0) next
      if (index(low, macos_pfx) > 0 || index(low, fw_pfx) > 0) print pid
    }
  '
}

is_singleton_lock_held() {
  LOCK_PATH="$HOME/Library/Application Support/orca/SingletonLock"
  if [ -L "$LOCK_PATH" ]; then
    LINK_DEST="$(/usr/bin/readlink "$LOCK_PATH" 2>/dev/null || true)"
    LOCK_PID="${LINK_DEST##*-}"
    case "$LOCK_PID" in
      ''|*[!0-9]*) return 0 ;;
      *) /bin/kill -0 "$LOCK_PID" 2>/dev/null && return 0 || return 1 ;;
    esac
  fi
  [ -e "$LOCK_PATH" ]
}

STATE_LINE="$(detect_host_state || printf 'none 0')"
HOST_STATE="${STATE_LINE%% *}"
HOST_PID="${STATE_LINE#* }"

if [ "$HOST_STATE" = "cdp" ]; then
  /usr/bin/open -a "$TARGET_APP" >/dev/null 2>&1 || true
  if [ "${ORCA_PRISM_NO_ACTIVATE:-0}" != "1" ]; then
    if [ "$TARGET_APP" = "/Applications/Orca.app" ] || [ "$(/usr/bin/basename "$TARGET_APP")" = "Orca.app" ]; then
      /usr/bin/osascript -e 'tell application id "com.stablyai.orca" to activate' >/dev/null 2>&1 || \
        /usr/bin/osascript -e 'tell application "Orca" to activate' >/dev/null 2>&1 || true
    fi
    if [ "$RUNTIME_SYNCED" -eq 1 ] || [ "$PLIST_CHANGED" -eq 1 ]; then
      if is_zh_locale; then
        /usr/bin/osascript -e 'display notification "Orca Prism 已就绪并已附加到 Orca。" with title "Orca Prism"' >/dev/null 2>&1 || true
      else
        /usr/bin/osascript -e 'display notification "Orca Prism is ready and attached to Orca." with title "Orca Prism"' >/dev/null 2>&1 || true
      fi
    fi
  fi
  exit 0
fi

if [ "$HOST_STATE" = "bare" ]; then
  if is_zh_locale; then
    PROMPT_BTN="温和重启并激活"
    KEEP_BTN="保持现状"
    PROMPT_TITLE="Orca Prism"
    PROMPT_MSG="$(printf '检测到 Orca 未开启光学桥接端口（--remote-debugging-port=0），是否温和重启以激活 Orca Prism？')"
  else
    PROMPT_BTN="Relaunch with Prism"
    KEEP_BTN="Keep Running"
    PROMPT_TITLE="Orca Prism"
    PROMPT_MSG="$(printf 'Orca is currently running without --remote-debugging-port=0.\n\nGracefully relaunch Orca now to activate Orca Prism?')"
  fi
  USER_CHOICE="$(/usr/bin/osascript - "$PROMPT_MSG" "$PROMPT_TITLE" "$KEEP_BTN" "$PROMPT_BTN" <<'APPLESCRIPT' 2>/dev/null || true
on run argv
  set msgText to item 1 of argv
  set titleText to item 2 of argv
  set keepBtn to item 3 of argv
  set relaunchBtn to item 4 of argv
  set res to display dialog msgText with title titleText buttons {keepBtn, relaunchBtn} default button relaunchBtn
  return button returned of res
end run
APPLESCRIPT
)"
  if [ "$USER_CHOICE" != "$PROMPT_BTN" ]; then
    exec /usr/bin/open -a "$TARGET_APP"
  fi

  APP_BASE="$(/usr/bin/basename "$TARGET_APP")"
  if [ "$TARGET_APP" = "/Applications/Orca.app" ] || [ "$APP_BASE" = "Orca.app" ]; then
    /usr/bin/osascript -e 'tell application "Orca" to quit' >/dev/null 2>&1 || /bin/kill -TERM "$HOST_PID" 2>/dev/null || true
  else
    /usr/bin/osascript - "$TARGET_APP" <<'APPLESCRIPT' >/dev/null 2>&1 || /bin/kill -TERM "$HOST_PID" 2>/dev/null || true
on run argv
  tell application (POSIX file (item 1 of argv) as text) to quit
end run
APPLESCRIPT
  fi

  WAIT_COUNT=0
  while [ "$WAIT_COUNT" -lt 80 ]; do
    ALIVE_PIDS="$(list_family_pids || true)"
    if [ -z "$ALIVE_PIDS" ] && ! is_singleton_lock_held; then
      break
    fi
    /bin/sleep 0.12
    WAIT_COUNT=$((WAIT_COUNT + 1))
  done

  ALIVE_PIDS="$(list_family_pids || true)"
  if [ -n "$ALIVE_PIDS" ]; then
    for P in $ALIVE_PIDS; do
      /bin/kill -TERM "$P" 2>/dev/null || true
    done
    HARD_COUNT=0
    while [ "$HARD_COUNT" -lt 40 ]; do
      ALIVE_PIDS="$(list_family_pids || true)"
      if [ -z "$ALIVE_PIDS" ] && ! is_singleton_lock_held; then
        break
      fi
      /bin/sleep 0.1
      HARD_COUNT=$((HARD_COUNT + 1))
    done
  fi
  /bin/sleep 0.5
fi

exec /usr/bin/open -na "$TARGET_APP" --args --remote-debugging-port=0
