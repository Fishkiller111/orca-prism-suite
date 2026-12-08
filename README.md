# Orca Prism Suite

Lossless CDP-injected **Obsidian Prism** optical UI, smoked glassmorphism, WebGL2 interactive ASCII character matrix & horizon aurora, 300Hz prism rim highlights, smooth caret, velvet stream feathering, spring micro-interactions, and dual pixel mascots (Clawd Crab + Gemini Cat) for **Orca** — with **zero modifications to `/Applications/Orca.app`**.

## Architecture

- `vendor/obsidian-prism/`: Self-contained core optical & motion engines from [`RMvdesi/obsidian-prism`](https://github.com/RMvdesi/obsidian-prism) (GPL-3.0).
- `src/orca-prism.css` & `src/orca-prism-runtime.js`: Orca-native DOM adapter, smoked obsidian optical tokens, `.native-chat-composer-card` `[contain:paint]` unclipping for mascots, and 100% lossless `window.__orcaPrism.destroy()`.
- `src/cdp-client.mjs`, `src/bundle-builder.mjs`, `src/daemon.mjs`, `bin/orca-prism.mjs`: Zero-dependency Node.js CDP bridge (native `WebSocket` + `fetch`), target filter (`index.html` / `space.html` / `popout.html`), `Page.addScriptToEvaluateOnNewDocument` reload persistence, and live config hot-reload.
- `launcher/` & `scripts/`: Lossless macOS `Orca Prism.app` wrapper launcher (`--remote-debugging-port=0`) + `LaunchAgent` installer & uninstaller.

## Installation (macOS)

```bash
./scripts/install.sh
```

Then open **`~/Applications/Orca Prism.app`** (or restart Orca with `--remote-debugging-port=0`).

## CLI Usage

```bash
node bin/orca-prism.mjs status
node bin/orca-prism.mjs inject
node bin/orca-prism.mjs remove
node bin/orca-prism.mjs watch
```

## Configuration

Stored at `~/Library/Application Support/orca-prism/config.json`:

```json
{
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
  "hideVideoWallpaper": true
}
```

## Uninstall

```bash
./scripts/uninstall.sh
```

## License

GNU General Public License v3.0 (`GPL-3.0-only`). See [LICENSE](./LICENSE) and [NOTICE](./NOTICE).
