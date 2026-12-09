# Orca Prism Suite

Lossless CDP-injected **Obsidian Prism** optical UI, smoked glassmorphism, WebGL2 interactive ASCII character matrix & horizon aurora, 300Hz prism rim highlights, smooth caret, velvet stream feathering, spring micro-interactions, context water vial, effort starfield, usage pace HUD, and multi-theme pixel/SVG mascots + matched app logos for **Orca** — with **zero modifications to `/Applications/Orca.app`**.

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
- The watch daemon automatically exports per-theme PNGs to `~/Library/Application Support/orca-prism/icons/<id>.png` (plus `current.png`) and keeps `~/Applications/Orca Prism.app` (`AppIcon.icns`) synced to the active theme.
- Click **`设为 Orca 图标...` / `Set as Orca Icon...`** to copy the active theme's `<iconsDir>/<id>.png` path to your clipboard and open Orca's native custom icon picker (`⌘⇧G` to paste the copied path, then confirm to update Orca's live Dock icon).

## Architecture

- `vendor/obsidian-prism/`: Self-contained core optical & motion engines from [`RMvdesi/obsidian-prism`](https://github.com/RMvdesi/obsidian-prism) (GPL-3.0).
- `src/themes/` & `src/theme-resolver.mjs`: Multi-theme JSON catalog, dark-mode validator, strict path-containment & SVG sanitizer, and custom theme loader (`~/Library/Application Support/orca-prism/themes/`).
- `src/app-icon-sync.mjs`: Zero-dependency theme icon PNG exporter and non-blocking macOS `.icns` updater (`sips` + `iconutil`).
- `src/orca-prism.css`, `src/orca-settings-themes.js`, `src/orca-prism-runtime.js`: Orca-native DOM adapter, smoked glass tokens, Settings → Appearance card switcher, and 100% lossless `window.__orcaPrism.destroy()`.
- `src/cdp-client.mjs`, `src/bundle-builder.mjs`, `src/daemon.mjs`, `bin/orca-prism.mjs`: Zero-dependency Node.js CDP bridge (native `WebSocket` + `fetch`), target filter (`index.html` / `space.html` / `popout.html`), reload persistence, and live config/theme hot-reload.
- `launcher/` & `scripts/`: Lossless macOS `Orca Prism.app` wrapper launcher (`--remote-debugging-port=0`) + `LaunchAgent` installer & uninstaller.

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

## Auto-Update & Release Packaging

- **Settings UI**: Open **Settings → Appearance → Orca Prism** to view the installed version (`v1.1.0`), toggle **自动检查更新**, click **检查更新**, preview release notes, and apply updates in one click with live SHA-256 verification, atomic backup/rollback, and zero loss of `config.json` or custom `themes/`.
- **Default Feed**: Public GitHub Releases (`Fishkiller111/orca-prism-suite`, token-free) via `latest.json` with automatic GitHub Releases API fallback and macOS system proxy (`scutil --proxy` + `curl`) support.
- **One-Command Release Builder**:
  ```bash
  npm run build:release
  # Builds dist/{Orca-Prism-macOS.dmg,Orca-Prism-macOS-app.zip,orca-prism-runtime.tar.gz,SHA256SUMS.txt,latest.json}

  # Publish to GitHub Releases via `gh`:
  bash scripts/release.sh --publish --notes "Release notes..."
  ```

## Configuration

Stored at `~/Library/Application Support/orca-prism/config.json`:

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
  "includePrereleases": false
}
```

## Uninstall

```bash
./scripts/uninstall.sh
```

## License

GNU General Public License v3.0 (`GPL-3.0-only`). See [LICENSE](./LICENSE) and [NOTICE](./NOTICE).
