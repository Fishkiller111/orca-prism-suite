# Orca Prism Suite

Lossless CDP-injected **Obsidian Prism** optical UI, smoked glassmorphism, WebGL2 interactive ASCII character matrix & horizon aurora, 300Hz prism rim highlights, smooth caret, velvet stream feathering, spring micro-interactions, context water vial, effort starfield, usage pace HUD, and multi-theme pixel/SVG mascots + matched app logos for **Orca** on **macOS & Windows** — with **zero modifications to `Orca.app` or `Orca.exe`**.

## Built-in Dark Themes & Matched App Logos

All 5 built-in themes enforce the dark smoked-obsidian invariant (`mode: "dark"`) and ship with liquid-glass 512×512 macOS squircle App Logos (`src/themes/assets/icons/<id>.png`) and 128×128 Retina Settings previews:

| Theme ID | Name | Mascot Tier & Companion | App Logo |
| --- | --- | --- | --- |
| `obsidian` | 黑曜棱镜 (`Obsidian Prism`) | `L1` Clawd Crab (`pixel-rig`) | `icons/obsidian.png` |
| `vampire` | 暗夜吸血鬼 (`Crimson Nocturne`) | `L2` Vampire Count × Bat (`pixel-custom`) | `icons/vampire.png` |
| `ember` | 余烬暖珀 (`Ember Amber`) | `L1` Forge Crab × Dragon (`pixel-rig` + campfire) | `icons/ember.png` |
| `sakura-noir` | 樱夜灵狐 (`Sakura Noir`) | `L2` Sakura Fox (`pixel-custom`) | `icons/sakura-noir.png` |
| `cyber-jade` | 翡翠深海 (`Cyber Jade`) | `L3` Animated Jade Koi (`sprite-pack` SVG) | `icons/cyber-jade.png` |

## Settings → Appearance Theme Switcher & 1-Click Orca Icon Import

Open Orca **Settings → Appearance (`外观`)** to switch themes with zero-flash hot-swap (`#orca-prism-theme-vars` in-place CSS variable update without disrupting active streams or telemetry):

- Each theme card renders its `40×40px` rounded-squircle App Logo preview alongside spectrum swatches and mascot tier badges (custom themes without `appIcon` fall back cleanly to spectrum swatches).
- The watch daemon automatically exports per-theme PNGs to `~/Library/Application Support/orca-prism/icons/<id>.png` on macOS (or `%APPDATA%\orca-prism\icons\` with 256×256 `.ico` files on Windows), and keeps `Orca Prism.app` (`AppIcon.icns`) / Windows `Orca Prism.lnk` shortcuts synced to the active theme.
- Click **`设为 Orca 图标...` / `Set as Orca Icon...`** to copy the active theme's `<iconsDir>/<id>.png` path to your clipboard and open Orca's native custom icon picker (`⌘⇧G` on macOS or `Ctrl+V` on Windows to paste the copied path, then confirm to update Orca's live icon).

## Architecture

- `vendor/obsidian-prism/`: Self-contained core optical & motion engines from [`RMvdesi/obsidian-prism`](https://github.com/RMvdesi/obsidian-prism) (GPL-3.0).
- `src/themes/` & `src/theme-resolver.mjs`: Multi-theme JSON catalog, dark-mode validator, strict path-containment & SVG sanitizer, and custom theme loader (`~/Library/Application Support/orca-prism/themes/` on macOS, `%APPDATA%\orca-prism\themes\` on Windows).
- `src/app-icon-sync.mjs`: Zero-dependency theme icon PNG exporter, pure-JS 256×256 `.ico` builder, macOS `.icns` updater (`sips` + `iconutil`), and Windows `.lnk` shortcut icon updater (`WScript.Shell` + `SHChangeNotify`).
- `src/orca-prism.css`, `src/orca-settings-themes.js`, `src/orca-prism-runtime.js`: Orca-native DOM adapter, smoked glass tokens, Settings → Appearance card switcher, and 100% lossless `window.__orcaPrism.destroy()`.
- `src/cdp-client.mjs`, `src/bundle-builder.mjs`, `src/daemon.mjs`, `bin/orca-prism.mjs`: Zero-dependency Node.js CDP bridge (native `WebSocket` + `fetch`), cross-platform `DevToolsActivePort` discovery, target filter (`index.html` / `space.html` / `popout.html`), reload persistence, and live config/theme hot-reload.
- `src/win-launcher.mjs`, `launcher/win/`, `installer/orca-prism.iss`: Windowless Win32 GUI `OrcaPrism.exe` launcher (zero console flash, `GetOpenFileNameW` fallback picker, `ELECTRON_RUN_AS_NODE=1` zero-Node fallback) + Inno Setup per-user installer.
- `launcher/` & `scripts/`: Lossless macOS `Orca Prism.app` wrapper launcher & `LaunchAgent` scripts, Windows PowerShell install/uninstall/build scripts, and `merge-release-manifests.mjs` for unified dual-platform releases.

## Installation (Windows)

### Option A: Installer (`Orca-Prism-Windows-Setup.exe`)
1. Download **`Orca-Prism-Windows-Setup.exe`** from GitHub Releases and run it (per-user `%LOCALAPPDATA%\Orca Prism`, **no admin/UAC required**, **zero Node.js prerequisite**).
2. Launch **Orca Prism** from the Desktop or Start Menu (`OrcaPrism.exe`).
   - Automatically discovers `Orca.exe` (or opens a one-time **"Select Orca.exe"** file picker and saves `orcaExePath` into `%APPDATA%\orca-prism\config.json`).
   - Uses `node.exe` (>= 22) if available, or falls back transparently to `Orca.exe` with `ELECTRON_RUN_AS_NODE=1`.
   - Registers `HKCU\Software\Microsoft\Windows\CurrentVersion\Run\OrcaPrismDaemon` (running `OrcaPrism.exe --daemon-only` silently without any console window) and launches `Orca.exe --remote-debugging-port=0`.

### Option B: Portable Archive (`Orca-Prism-Windows.zip`)
1. Extract **`Orca-Prism-Windows.zip`** anywhere and double-click **`OrcaPrism.exe`** (or run **`install.bat`** to copy into `%LOCALAPPDATA%\Orca Prism` and create Desktop/Start Menu shortcuts).
2. All user settings and custom themes live under `%APPDATA%\orca-prism\` (`config.json` and `themes\`) and are **100% preserved** across upgrades.

### Building Windows Artifacts Locally (on Windows)
Requires PowerShell, `gcc`+`windres` (MinGW) or `cl`+`rc` (MSVC), and Inno Setup 6 (`iscc.exe`):
```powershell
pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/build-win.ps1
# Outputs dist/Orca-Prism-Windows.zip, dist/Orca-Prism-Windows-Setup.exe, dist/windows-manifest.json
```

## Installation (macOS)

Requires **Node.js >= 22** and **Orca** installed at `/Applications/Orca.app`.

```bash
./scripts/install.sh
```

Then open **`~/Applications/Orca Prism.app`** (or restart Orca with `--remote-debugging-port=0`).

## Distributing to Another Mac (`.dmg` & Self-Contained `.app`)

`Orca Prism.app` is a **fully self-contained macOS app bundle** with its runtime (`bin/`, `src/`, `vendor/`), theme assets, LaunchAgent template, and `VERSION` stamp embedded inside `Contents/Resources/runtime/`. It requires zero terminal commands on the target Mac and automatically falls back to Orca's built-in Electron Node 24 runtime (`ELECTRON_RUN_AS_NODE=1`) if Node.js >= 22 is not installed.

Build a distributable `.dmg` installer (pure macOS `hdiutil`, `sips`, `iconutil`, `codesign`):

```bash
npm run build:dmg
# Output: dist/Orca-Prism-macOS.dmg
```

Options:
- `bash scripts/build-dmg.sh --out /path/to/Orca-Prism.dmg` — custom `.dmg` output path
- `bash scripts/build-dmg.sh --app-only` — build standalone `dist/Orca Prism.app` without creating a `.dmg`

On the target Mac:
1. Open `Orca-Prism-macOS.dmg` and drag **`Orca Prism.app`** into **`Applications`** (or copy it to `~/Applications`).
2. Double-click **`Orca Prism.app`**. On first launch it automatically syncs the runtime into `~/Library/Application Support/orca-prism/` (preserving any existing `config.json` and `themes/`), configures and loads the `io.fishkiller.orca-prism` LaunchAgent, and launches Orca with `--remote-debugging-port=0`.
   - If macOS Gatekeeper warns about an unverified developer on a new Mac, right-click `Orca Prism.app` → **Open**, or run `xattr -cr "/Applications/Orca Prism.app"`.
3. Use **`卸载 Orca Prism.command`** inside the `.dmg` anytime for clean bilingual uninstallation (`/Applications/Orca.app` is never modified).

## Installing from Source on Another Mac

1. Transfer the repository via git or tarball:
   ```bash
   # Either clone:
   git clone <repo-url> orca-prism-suite && cd orca-prism-suite
   # Or unpack a tarball from your primary Mac:
   # tar -czf orca-prism-suite.tar.gz orca-prism-suite
   tar -xzf orca-prism-suite.tar.gz && cd orca-prism-suite
   ```
2. Run the lossless installer (installs runtime + `icons/` + `~/Applications/Orca Prism.app` + LaunchAgent without touching `/Applications/Orca.app`):
   ```bash
   ./scripts/install.sh
   ```
3. Launch **`~/Applications/Orca Prism.app`**.
4. *(Optional)* To carry over your theme selection and custom user themes from another Mac, copy `~/Library/Application Support/orca-prism/config.json` and `~/Library/Application Support/orca-prism/themes/` onto the new Mac; the daemon picks them up automatically.

## CLI Usage

```bash
node bin/orca-prism.mjs version [--json]
node bin/orca-prism.mjs status [--json]
node bin/orca-prism.mjs inject
node bin/orca-prism.mjs remove
node bin/orca-prism.mjs watch

# Auto-update commands
node bin/orca-prism.mjs update --check [--json]
node bin/orca-prism.mjs update [--yes] [--force] [--feed <url>] [--no-restart] [--json]

# Theme & App Icon commands
node bin/orca-prism.mjs theme list [--json]
node bin/orca-prism.mjs theme set <id> [--json]
node bin/orca-prism.mjs theme validate <file> [--json]
node bin/orca-prism.mjs theme icon [--json]
```

## Auto-Update & Dual-Platform Release Pipeline

- **Settings UI**: Open **Settings → Appearance → Orca Prism** to view the installed version (`v1.2.0`), toggle **自动检查更新**, click **检查更新**, preview release notes, and apply updates in one click with live SHA-256 verification, atomic backup/rollback, and zero loss of `config.json` or custom `themes/`.
- **Default Feed**: Public GitHub Releases (`Fishkiller111/orca-prism-suite`, token-free) via unified `latest.json` (with `macosAppZip`, `runtimeTarball`, `macosDmg`, `windowsZip`, and `windowsInstaller`) plus GitHub Releases API fallback and system proxy support (`scutil --proxy` on macOS, `HKCU\...\Internet Settings` on Windows, and `curl`/`curl.exe`).
- **GitHub Actions CI & Release Workflows**:
  - `.github/workflows/ci.yml`: Runs `npm test` + native packaging (`release.sh --build-only` on `macos-latest`, `build-win.ps1` + PE `WINDOWS_GUI` verification on `windows-latest`) on every `main` push and PR.
  - `.github/workflows/release.yml`: Triggered on `v*.*.*` tags or `workflow_dispatch`; builds macOS and Windows assets in parallel, merges unified `latest.json` + `SHA256SUMS.txt` via `scripts/merge-release-manifests.mjs`, and publishes all assets to GitHub Releases.
- **Local Release Build (macOS)**:
  ```bash
  npm run build:release
  # Builds dist/{Orca-Prism-macOS.dmg,Orca-Prism-macOS-app.zip,orca-prism-runtime.tar.gz,SHA256SUMS.txt,latest.json}

  # Merge dual-platform assets in dist/ into unified latest.json + SHA256SUMS.txt:
  node scripts/merge-release-manifests.mjs --dist-dir dist
  ```

## Configuration

Stored at `~/Library/Application Support/orca-prism/config.json` (macOS) or `%APPDATA%\orca-prism\config.json` (Windows):

```json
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
  "usageComponent": true,
  "autoCheckUpdates": true,
  "updateCheckIntervalHours": 6,
  "updateRepo": "Fishkiller111/orca-prism-suite",
  "updateFeedUrl": "",
  "includePrereleases": false,
  "orcaExePath": ""
}
```

## Uninstall

**macOS:**
```bash
./scripts/uninstall.sh
```

**Windows:**
- Use **Settings → Apps → Orca Prism → Uninstall**, or run `uninstall.bat` / `powershell -ExecutionPolicy Bypass -File scripts/uninstall-win.ps1` (pass `-KeepConfig` to preserve `config.json` and `themes\`). `Orca.exe` is never modified.

## License

GNU General Public License v3.0 (`GPL-3.0-only`). See [LICENSE](./LICENSE) and [NOTICE](./NOTICE).
