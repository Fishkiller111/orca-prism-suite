#!/bin/sh
set -eu

# Orca Prism lossless wrapper launcher (never modifies /Applications/Orca.app)
PREFERRED_APP='/Applications/Orca.app'

resolve_target_app() {
  if [ -n "$PREFERRED_APP" ] && [ -d "$PREFERRED_APP" ]; then
    printf '%s\n' "$PREFERRED_APP"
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
  NOT_FOUND_MSG='未在 /Applications 或 ~/Applications 中找到 Orca.app。'
  /usr/bin/osascript - "$NOT_FOUND_MSG" <<'APPLESCRIPT' >/dev/null 2>&1 || true
on run argv
  display dialog (item 1 of argv) with title "Orca Prism" buttons {"OK"} default button "OK"
end run
APPLESCRIPT
  exit 1
fi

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
  exec /usr/bin/open -a "$TARGET_APP"
fi

if [ "$HOST_STATE" = "bare" ]; then
  LOCALE_HINT="${ORCA_PRISM_LANG:-${LC_ALL:-${LANG:-}}}"
  if [ -z "$LOCALE_HINT" ]; then
    LOCALE_HINT="$(/usr/bin/defaults read -g AppleLanguages 2>/dev/null | /usr/bin/head -n 3 | /usr/bin/tr '\n' ' ' || true)"
  fi
  case "$LOCALE_HINT" in
    *zh*|*ZH*|*cn*|*CN*)
      PROMPT_BTN="温和重启并激活"
      KEEP_BTN="保持现状"
      PROMPT_TITLE="Orca Prism"
      PROMPT_MSG="$(printf '检测到 Orca 未开启光学桥接端口（--remote-debugging-port=0），是否温和重启以激活 Orca Prism？')"
      ;;
    *)
      PROMPT_BTN="Relaunch with Prism"
      KEEP_BTN="Keep Running"
      PROMPT_TITLE="Orca Prism"
      PROMPT_MSG="$(printf 'Orca is currently running without --remote-debugging-port=0.\n\nGracefully relaunch Orca now to activate Orca Prism?')"
      ;;
  esac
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
