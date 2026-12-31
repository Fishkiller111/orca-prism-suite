#!/usr/bin/env bash
set -euo pipefail

# One-command macOS .dmg installer builder for Orca Prism Suite.
# Pure macOS tools (hdiutil, sips, iconutil, codesign), zero third-party deps.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

OUT_PATH="$REPO_ROOT/dist/Orca-Prism-macOS.dmg"
APP_ONLY=0
VERSION_STR=""

while [ $# -gt 0 ]; do
  case "$1" in
    --out)
      OUT_PATH="${2:-}"
      shift 2
      ;;
    --app-only)
      APP_ONLY=1
      shift
      ;;
    --version)
      VERSION_STR="${2:-}"
      shift 2
      ;;
    -h|--help)
      echo "Usage: $0 [--out <path>] [--app-only] [--version <ver>]"
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      exit 2
      ;;
  esac
done

if [ -z "$OUT_PATH" ]; then
  echo "Error: --out path cannot be empty." >&2
  exit 2
fi

if [ -z "$VERSION_STR" ]; then
  VERSION_STR="$(/usr/bin/sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$REPO_ROOT/package.json" | /usr/bin/head -n 1)"
  [ -n "$VERSION_STR" ] || VERSION_STR="1.0.0"
fi

OUT_DIR="$(dirname "$OUT_PATH")"
mkdir -p "$OUT_DIR"
OUT_DIR_ABS="$(cd "$OUT_DIR" && pwd)"
OUT_PATH_ABS="$OUT_DIR_ABS/$(basename "$OUT_PATH")"

ICON_SRC="$REPO_ROOT/src/themes/assets/icons/obsidian.png"
if [ ! -f "$ICON_SRC" ]; then
  ICON_SRC="$REPO_ROOT/assets/icon.png"
fi

if [ "$APP_ONLY" -eq 1 ]; then
  APP_DEST="$OUT_DIR_ABS/Orca Prism.app"
  echo "==> Building standalone app bundle: $APP_DEST (v$VERSION_STR)"
  bash "$SCRIPT_DIR/build-app-bundle.sh" \
    --dest "$APP_DEST" \
    --icon "$ICON_SRC" \
    --version "$VERSION_STR" \
    --repo-root "$REPO_ROOT"
  echo "==> Built standalone app: $APP_DEST"
  exit 0
fi

STAGING_DIR="$(mktemp -d)"
trap 'rm -rf "$STAGING_DIR"' EXIT

echo "==> Staging self-contained Orca Prism.app (v$VERSION_STR)"
bash "$SCRIPT_DIR/build-app-bundle.sh" \
  --dest "$STAGING_DIR/Orca Prism.app" \
  --icon "$ICON_SRC" \
  --version "$VERSION_STR" \
  --repo-root "$REPO_ROOT"

ln -s /Applications "$STAGING_DIR/Applications"

cat >"$STAGING_DIR/卸载 Orca Prism.command" <<'UNINSTALL_EOF'
#!/usr/bin/env bash
set -euo pipefail

# Orca Prism Suite — Interactive Bilingual Uninstaller
# Never modifies /Applications/Orca.app.

AUTO_YES=0
for arg in "$@"; do
  case "$arg" in
    -y|--yes) AUTO_YES=1 ;;
    -h|--help)
      echo "Usage: $0 [--yes]"
      exit 0
      ;;
  esac
done

APP_SUPPORT_DIR="${ORCA_PRISM_APP_SUPPORT:-$HOME/Library/Application Support/orca-prism}"
LAUNCH_AGENTS_DIR="${ORCA_PRISM_LAUNCH_AGENTS_DIR:-$HOME/Library/LaunchAgents}"
PLIST_LABEL="io.fishkiller.orca-prism"
PLIST_DEST="$LAUNCH_AGENTS_DIR/$PLIST_LABEL.plist"

echo "============================================================"
echo " Orca Prism 卸载程序 / Orca Prism Uninstaller"
echo "============================================================"
echo ""
echo "将清理以下项目（绝不修改 /Applications/Orca.app）："
echo "The following items will be removed (/Applications/Orca.app is untouched):"
echo "  - LaunchAgent: $PLIST_DEST"
echo "  - Support Dir: $APP_SUPPORT_DIR"
if [ -n "${ORCA_PRISM_APP_DIR:-}" ]; then
  echo "  - App Bundle:  $ORCA_PRISM_APP_DIR/Orca Prism.app"
else
  echo "  - App Bundle:  /Applications/Orca Prism.app & ~/Applications/Orca Prism.app"
fi
echo ""

if [ "$AUTO_YES" -eq 0 ]; then
  printf "确认卸载 Orca Prism 吗？[y/N] / Confirm uninstall? [y/N]: "
  read -r REPLY || REPLY=""
  case "$REPLY" in
    y|Y|yes|YES) ;;
    *)
      echo "已取消卸载 / Uninstall cancelled."
      exit 0
      ;;
  esac
fi

UNINSTALL_EOF
sed -n '/^# Begin shared uninstall checks$/,/^# End shared uninstall checks$/p' "$SCRIPT_DIR/uninstall.sh" >>"$STAGING_DIR/卸载 Orca Prism.command"
cat >>"$STAGING_DIR/卸载 Orca Prism.command" <<'UNINSTALL_EOF'

check_uninstall_dirs() {
  require_prism_dir "$APP_SUPPORT_DIR" support
  if [ -n "${ORCA_PRISM_APP_DIR:-}" ]; then
    require_prism_dir "$ORCA_PRISM_APP_DIR/Orca Prism.app" app
  else
    require_prism_dir "/Applications/Orca Prism.app" app
    require_prism_dir "$HOME/Applications/Orca Prism.app" app
  fi
}
check_uninstall_dirs

# 1. Attempt clean CDP effect removal if Orca is currently running with CDP
if [ -f "$APP_SUPPORT_DIR/bin/orca-prism.mjs" ]; then
  NODE_BIN="${ORCA_PRISM_NODE_BIN:-$(command -v node || true)}"
  if [ -n "$NODE_BIN" ] && [ -x "$NODE_BIN" ]; then
    echo "==> 正在清理运行中的 Orca 页面光学效果 / Removing active CDP effects..."
    ORCA_PRISM_HOME="$APP_SUPPORT_DIR" "$NODE_BIN" "$APP_SUPPORT_DIR/bin/orca-prism.mjs" remove >/dev/null 2>&1 || true
  else
    for orca_exec in "/Applications/Orca.app/Contents/MacOS/Orca" "$HOME/Applications/Orca.app/Contents/MacOS/Orca"; do
      if [ -x "$orca_exec" ]; then
        echo "==> 正在清理运行中的 Orca 页面光学效果 / Removing active CDP effects..."
        ELECTRON_RUN_AS_NODE=1 ORCA_PRISM_HOME="$APP_SUPPORT_DIR" "$orca_exec" "$APP_SUPPORT_DIR/bin/orca-prism.mjs" remove >/dev/null 2>&1 || true
        break
      fi
    done
  fi
fi

# 2. Unload LaunchAgent
if [ "${ORCA_PRISM_NO_LAUNCHCTL:-0}" != "1" ] && command -v launchctl >/dev/null 2>&1; then
  UID_NUM="$(id -u)"
  echo "==> 正在卸载后台守护进程 / Unloading LaunchAgent: $PLIST_LABEL"
  launchctl bootout "gui/$UID_NUM/$PLIST_LABEL" >/dev/null 2>&1 || true
fi

# 3. Remove plist, support dir, and app bundles
check_uninstall_dirs
rm -f "$PLIST_DEST"
rm -rf -- "$APP_SUPPORT_DIR"

if [ -n "${ORCA_PRISM_APP_DIR:-}" ]; then
  rm -rf -- "$ORCA_PRISM_APP_DIR/Orca Prism.app"
else
  for bundle in "/Applications/Orca Prism.app" "$HOME/Applications/Orca Prism.app"; do
    if [ -e "$bundle" ]; then
      rm -rf -- "$bundle" 2>/dev/null || echo "Warning: Could not remove $bundle (permission denied; delete manually from Finder)." >&2
    fi
  done
fi

echo ""
echo "卸载完成！/Applications/Orca.app 未做任何修改。"
echo "Uninstall complete! /Applications/Orca.app was never modified."
UNINSTALL_EOF
chmod +x "$STAGING_DIR/卸载 Orca Prism.command"

cat >"$STAGING_DIR/使用说明.txt" <<'README_TXT_EOF'
Orca Prism — macOS 快速使用指南 / Quick Start Guide
====================================================

1. 安装 / Install
   - 将 Orca Prism.app 拖入右侧 Applications 文件夹（或直接复制到任意 Mac 的 ~/Applications）。
   - Drag Orca Prism.app into Applications (or copy it directly to any Mac).
   - 前置要求：目标 Mac 已安装 Orca（/Applications/Orca.app 或 ~/Applications/Orca.app）。无需手动安装 Node.js 或执行终端命令（如系统无 Node.js >= 22，将自动回退使用 Orca 内置运行时）。

2. 首次启动 / First Launch
   - 双击启动「Orca Prism.app」，它会自动初始化配置、主题图标与后台守护进程，并以光学桥接模式启动 Orca。
   - Double-click "Orca Prism.app" to launch. No terminal commands are required.
   - 如果新 Mac 上 macOS Gatekeeper 提示「无法打开，因为无法验证开发者」/ "unverified developer"：
     方法 A：右键点击 Orca Prism.app -> 打开（Right-click -> Open）
     方法 B：在终端执行：xattr -cr "/Applications/Orca Prism.app"

3. 切换主题、吉祥物与图标 / Themes, Mascots & Dock Icon
   - 在 Orca 内打开 Settings → 外观 (Appearance) 即可实时无闪切换 9 套内置暗黑主题：
     * 黑曜棱镜 (obsidian)
     * 暗夜吸血鬼 (vampire)
     * 炽焰琥珀 (ember)
     * 樱夜灵狐 (sakura-noir)
     * 翡翠深海 (cyber-jade)
     * 黑金纪元 (aurum-sovereign)
     * 赛博 2077 (cyberpunk-2077 · Flagship APEX)
     * 血源诅咒 · 典藏版 (bloodborne · Flagship APEX)
     * 战锤 40K · 混沌恶魔 (warhammer-chaos · Flagship APEX)
   - 在 Orca 设置 → 外观「应用图标」卡片内直接点击任意主题图标即可零弹窗一键切换 Orca Dock 与窗口图标（默认开启「跟随主题自动切换」，也可点击「设为 Orca 图标」直设当前主题图标）。
   - Click any theme logo directly inside Orca's Settings → Appearance "App Icon" card for instant zero-dialog Dock & window icon switching (with "Auto-sync with theme" enabled by default, or click "Set as Orca Icon").

4. 自定义主题与卸载 / Custom Themes & Uninstall
   - 自定义主题目录 / Custom themes directory:
     ~/Library/Application Support/orca-prism/themes/
   - 配置文件 / Config file:
     ~/Library/Application Support/orca-prism/config.json
   - 完整卸载 / Uninstall:
     双击本镜像中的「卸载 Orca Prism.command」按提示确认即可（绝不修改 /Applications/Orca.app）。
README_TXT_EOF

if command -v xattr >/dev/null 2>&1; then
  xattr -crs "$STAGING_DIR" 2>/dev/null || true
fi

echo "==> Packing compressed UDZO disk image: $OUT_PATH_ABS"
rm -f "$OUT_PATH_ABS"
hdiutil create \
  -volname "Orca Prism" \
  -srcfolder "$STAGING_DIR" \
  -ov \
  -format UDZO \
  -imagekey zlib-level=9 \
  "$OUT_PATH_ABS" >/dev/null

echo "==> Created installer DMG: $OUT_PATH_ABS"
