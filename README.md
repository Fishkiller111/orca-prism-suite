<p align="center">
  <img src="docs/assets/banner.gif" alt="Orca Prism Suite — 9-Theme Prismatic Transformation Banner" width="100%" />
</p>

<p align="center">
  <a href="README.md"><strong>English</strong></a> · <a href="README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <a href="https://github.com/Fishkiller111/orca-prism-suite/releases/latest">
    <img src="https://img.shields.io/github/v/release/Fishkiller111/orca-prism-suite?style=flat-square&color=669DF6&label=Release" alt="Latest Release" />
  </a>
  <a href="https://github.com/Fishkiller111/orca-prism-suite/actions/workflows/ci.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/Fishkiller111/orca-prism-suite/ci.yml?branch=main&style=flat-square&label=CI%20(macOS%20%2B%20Windows)" alt="CI Status" />
  </a>
  <img src="https://img.shields.io/badge/Platforms-macOS%20(Universal)%20%C2%B7%20Windows-2DD4BF?style=flat-square" alt="Platforms: macOS (Universal) · Windows" />
  <img src="https://img.shields.io/badge/Host%20Mutation-Zero%20(Lossless%20CDP)-9B72CB?style=flat-square" alt="Zero Host Modification (Lossless CDP)" />
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/License-GPL--3.0-F59E0B?style=flat-square" alt="License: GPL-3.0" />
  </a>
</p>

<h1 align="center">Orca Prism Suite</h1>

<p align="center">
  Lossless CDP-injected smoked-glass optics, WebGL2 interactive shaders, live stream telemetry, liquid quota vials, and multi-theme mascots for <strong>Orca</strong> on <strong>macOS &amp; Windows</strong>.
</p>

<p align="center">
  <sub>Inspired by &amp; built with deep respect for <a href="https://github.com/RMvdesi/obsidian-prism"><strong>RMvdesi/obsidian-prism</strong></a> (GPL-3.0) — adapted for Orca on macOS &amp; Windows.</sub>
</p>

---

## Official Launch Trailer (English · 1080p)

<p align="center">
  <a href="https://github.com/Fishkiller111/orca-prism-suite/blob/main/docs/assets/promo/en/orca-prism-promo-en-1080p.mp4">
    <img src="docs/assets/promo/en/poster-en.jpg" alt="Orca Prism Suite — Official Launch Trailer (English · 1080p)" width="100%" />
  </a>
</p>

<p align="center">
  <a href="https://github.com/Fishkiller111/orca-prism-suite/blob/main/docs/assets/promo/en/orca-prism-promo-en-1080p.mp4"><strong>Watch on GitHub (English · 1080p)</strong></a>
  ·
  <a href="https://raw.githubusercontent.com/Fishkiller111/orca-prism-suite/main/docs/assets/promo/en/orca-prism-promo-en-1080p.mp4"><strong>Direct MP4 Download (English)</strong></a>
  ·
  <a href="https://github.com/Fishkiller111/orca-prism-suite/blob/main/docs/assets/promo/zh/orca-prism-promo-zh-1080p.mp4"><strong>Chinese Edition (1080p)</strong></a>
</p>

---

## Why Orca Prism?

- **100% Lossless CDP Runtime Injection**: Attaches via Chromium DevTools Protocol (`--remote-debugging-port=0`) and injects cleanly into `index.html`, `space.html`, and `popout.html`. **Never patches, unpacks, or modifies `Orca.app` or `Orca.exe`.**
- **Zero Node.js Prerequisite on End-User Machines**: Both the Universal macOS `Orca Prism.app` and the windowless Win32 `OrcaPrism.exe` automatically fall back to Orca's built-in Electron runtime (`ELECTRON_RUN_AS_NODE=1`) if Node.js &gt;= 22 is not installed.
- **Real-Time WebGL2 Optics**: Interactive ASCII matrix ripple field, bottom-up theme horizon aurora, 300 Hz prism rim highlights, smooth caret, velvet stream feathering, and foreground click-ripple bursts.
- **Built-in SHA-256 Auto-Updater**: Check, preview release notes, verify checksums, and apply updates with atomic backup/rollback directly from **Settings → Appearance** or the CLI.
- **Persistent Cold-Launch Auto-Bridge**: When `autoBridgeColdLaunch` is enabled (default `true`, toggleable via **Auto-bridge** in Settings), the background daemon automatically attaches Prism if native `Orca.app` / `Orca.exe` is freshly opened or restarted after an official update, without ever interrupting active sessions.

---

## 9 Built-in Dark Themes (Including 3 Flagship APEX Tiers)

All 9 built-in themes enforce the smoked-obsidian dark-mode invariant (`mode: "dark"`), ship with matched 512×512 squircle App Logos (`src/themes/assets/icons/<id>.png`), and hot-swap in place via `#orca-prism-theme-vars` with zero reload or stream interruption.

| Theme ID | Name | Tier | Accent Palette | Mascot &amp; Tier | Exclusive FX Signature |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `warhammer-chaos` | **Warhammer 40K** (6 Faction Sub-Themes) | **APEX (Flagship)** | `#C9964A` `#C026D3` `#C81E2B` `#130B15` | `L3` 6 Faction Rosters (`chaos-daemons`, `khorne`, `nurgle`, `tzeentch`, `slaanesh`, `imperium-astartes`) (`sprite-pack` PNG) | **6 Ultra-HD 2×–3× Sculpted Faction Frames** (12 procedural material textures; **Four-Gods Chaos Undivided** 4-corner altar, 4-quadrant 78px Chaos Star &amp; isolated global chromatic gradient, Khorne brass axes &amp; anatomical skulls, Nurgle 2-pass 80-station vines, Tzeentch astrolabes &amp; glossy Eye, Slaanesh rose-gold &amp; multi-faceted amethysts, Imperium 88px 3-tier Aquila &amp; crimped fibrous Purity Seals) + **Alternating 4-Gods / Warp-Rift** click VFX + `chaos-warp-forge` |
| `bloodborne` | **Bloodborne** (4 Flagship Sub-Themes) | **APEX (Flagship)** | `#B81D2B` `#C4A470` `#C8D3E6` `#16141D` | `L3` 4 Sub-Theme Rosters (`yharnam-paleblood`, `beasts-scourge`, `outer-gods`, `great-ones`) (`sprite-pack` PNG) | **4 Bespoke Ultra-HD 2× Sculpted Frames** (Yharnam Forged-Iron Collar &amp; C² Oxblood Tentacles, 360° 3-stratum wolf fur with 4-corner + mid-rail blood-stained talons &amp; Beer-Lambert arterial drips, Astral Clocktower Astrolabes &amp; Insight Eyes, Abyssal Pearlescent Tentacles &amp; Coral-Bone Crowns) + **Blood-Rune / Beast-Claw / Call Beyond / Augur of Ebrietas** click VFX + `paleblood-hunt` |
| `cyberpunk-2077` | **Cyberpunk 2077** (4 Flagship Sub-Themes) | **APEX (Flagship)** | `#FCEE0A` `#FF003C` `#00F0FF` `#181526` | `L3` 4 Sub-Theme Rosters (`night-city` default, `edgerunners-1`, `edgerunners-2`, `phantom-liberty`) (`sprite-pack` PNG) | **4 Bespoke 2× HUD Frame Architectures** (2077 Base Game `RELIC // 2077` Biochip HUD, Edgerunners S1 Trigger Skewed Sandevistan Spine HUD, Edgerunners S2 `● REC` Pirate Broadcast Viewfinder, Phantom Liberty FIA Riveted Armor × Blackwall Breach Lattice) + **4 Distinct Canvas 2D Click VFX** + `cyber-glitch` |
| `obsidian` | **Obsidian Prism** | Standard | `#669DF6` `#9B72CB` `#EA4335` `#FBBC04` | `L1` Pixel Crab (`pixel-rig`) | `prism-refraction` — crisp 300 Hz prism rim &amp; optical pointer sheen |
| `vampire` | **Crimson Nocturne** | Standard | `#E11D48` `#9333EA` `#FB7185` `#FDE68A` | `L2` Vampire Count × Night Bat (`pixel-custom`) | `blood-moon` — crimson heartbeat glow &amp; gothic spotlight |
| `ember` | **Ember Caldera** | Standard | `#FF541C` `#DC2626` `#FF8533` `#FFA84C` | `L2` Fire Dragon × Erupting Volcano (`pixel-custom`) | `forge-ember` — blazing volcanic lava spotlight, dragon-fire sweep &amp; crimson-orange pulse |
| `sakura-noir` | **Sakura Noir** | Standard | `#F472B6` `#C084FC` `#FB7185` `#FDE047` | `L2` Sakura Fox (`pixel-custom`) | `sakura-shimmer` — nocturnal plum &amp; sakura orchid shimmer |
| `cyber-jade` | **Cyber Jade** | Standard | `#2DD4BF` `#38BDF8` `#34D399` `#A7F3D0` | `L3` Cyber Koi (`sprite-pack` SVG) | `cyber-scan` — bioluminescent jade sonar pulse |
| `aurum-sovereign` | **Aurum Sovereign** | Standard | `#E8C468` `#F8E4A8` `#B89038` `#D4AF37` | `L2` Aurum Sovereign Mech-Cat × Bullion Holo-Drone (`pixel-custom`) | `aurum-gild` — 24K champagne-gold spotlight, bullion sheen &amp; Sovereign Vault bevel |

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/themes/warhammer-chaos.png" alt="Warhammer 40K Chaos Daemons Flagship Theme" width="100%" />
      <br />
      <strong>Flagship APEX — Warhammer 40K · Four-Gods Chaos Undivided</strong> — Eye-of-Terror warp-obsidian chiaroscuro featuring all <strong>Four Chaos Gods at the 4 corners</strong> (Khorne TL, Nurgle BL, Tzeentch TR, Slaanesh BR), 4-quadrant 78px <strong>8-Pointed Chaos Star</strong>, matching 4-Gods chat card corners, isolated <strong>global Four-Gods chromatic gradient</strong> across aurora, headings, quotes, bubbles, cards, tabs, sidebar &amp; buttons, and 4 L3 Daemon companions (plus 5 mono-faction / Imperium sub-themes)
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/details/warhammer-fx.png" alt="Warhammer 40K Four-Gods Chaos Undivided Altar & Alternating Click VFX" width="100%" />
      <br />
      <strong>Flagship APEX: Four-Gods Chaos Altar &amp; Alternating 4-Gods Click VFX</strong> — Ultra-HD 2×–3× sculpted frame built with 12 offscreen procedural material textures, 4-quadrant 78px 8-Pointed Chaos Star, Khorne/Nurgle/Tzeentch/Slaanesh corner hardware, matching 4-Gods chat card corners, isolated global Four-Gods chromatic gradient, <code>chaos-warp-forge</code> sheen, and alternating 4-Gods click burst VFX
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/themes/bloodborne.png" alt="Bloodborne Yharnam Paleblood Flagship Theme" width="100%" />
      <br />
      <strong>Flagship APEX — Bloodborne · Yharnam Paleblood</strong> — Midnight obsidian &amp; congealed arterial crimson chiaroscuro, octagonal wrought-iron Hunter's Mark collar &amp; C² oxblood tentacles, matching chat bubble/card corner ornaments, unified sub-theme typography, and 4 painted L3 companions (Plain Doll, Great One, Dream Messenger Lantern &amp; Yharnam Hunter — plus 3 additional hot-swappable Bloodborne sub-themes)
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/themes/cyberpunk-2077.png" alt="Cyberpunk 2077 Night City Flagship Theme" width="100%" />
      <br />
      <strong>Flagship APEX — Cyberpunk 2077 (4 Built-In Sub-Themes · Night City Default)</strong> — Iconic 2077 Base Game Cyber Yellow (<code>#FCEE0A</code>) × Samurai Crimson (<code>#FF003C</code>) × Holo-Cyan (<code>#00F0FF</code>) Relic Biochip HUD with V, Johnny Silverhand, Judy Alvarez &amp; Adam Smasher — plus 3 hot-swappable sub-themes: <strong>Edgerunners S1</strong>, <strong>Edgerunners S2</strong> &amp; <strong>Phantom Liberty</strong>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/themes/obsidian.png" alt="Obsidian Prism Theme" width="100%" />
      <br />
      <strong>Obsidian Prism</strong> — Cool cyan/iris smoked glass, Pixel Crab (<code>L1</code>), active WebGL2 ASCII ripple &amp; horizon aura
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/themes/vampire.png" alt="Crimson Nocturne Theme" width="100%" />
      <br />
      <strong>Crimson Nocturne</strong> — Blood-moon bottom-up glow, Vampire Count × Night Bat (<code>L2</code>)
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/themes/ember.png" alt="Ember Caldera Theme" width="100%" />
      <br />
      <strong>Ember Caldera</strong> — Volcanic basalt &amp; blazing magma orange-red glow, Fire Dragon × Erupting Volcano (<code>L2</code>)
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/themes/sakura-noir.png" alt="Sakura Noir Theme" width="100%" />
      <br />
      <strong>Sakura Noir</strong> — Nocturnal plum sakura glow, handcrafted Sakura Fox (<code>L2</code>)
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/themes/cyber-jade.png" alt="Cyber Jade Theme" width="100%" />
      <br />
      <strong>Cyber Jade</strong> — Abyssal bioluminescent teal glow, animated Cyber Koi SVG sprite pack (<code>L3</code>)
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/themes/aurum-sovereign.png" alt="Aurum Sovereign Theme" width="100%" />
      <br />
      <strong>Aurum Sovereign</strong> — Carbon-black &amp; 24K champagne-gold glow, Aurum Mech-Cat × Bullion Holo-Drone (<code>L2</code>)
    </td>
  </tr>
</table>

---

## APEX Flagship Sub-Themes &amp; Unified Typography Sync (14 Built-In Sub-Themes: Warhammer 40K × 6 · Bloodborne × 4 · Cyberpunk 2077 × 4)

Flagship APEX themes support **built-in and drop-in sub-themes** (`themes/subthemes/<motherId>/*.json`) addressed via `mother:subId`. Switch with one click under **Settings → Appearance → Flagship Sub-Themes** or via CLI (`node bin/orca-prism.mjs theme set cyberpunk-2077:phantom-liberty`).

All **14 built-in flagship sub-themes** across **Warhammer 40K** (6 factions), **Bloodborne** (4 sub-themes), and **Cyberpunk 2077** (4 sub-themes) preserve the mother layout while hot-swapping **mascots, ultra-HD sculpted frame architecture, button palette, click VFX, app icon, and unified sub-theme typography** — dynamically tinting markdown headings, bold emphasis, prose warmth, inline code pills, links, blockquotes, user bubbles, changed-file cards, composer caret/selection/placeholder, active tabs, sidebar highlights, and model effort (`XHigh`) labels while maintaining crisp dark-mode contrast and zero-residue teardown.

<p align="center">
  <img src="docs/assets/details/warhammer-subthemes.png" alt="Warhammer 40K — 6 Faction Sub-Themes, Bespoke Sculpted Frames & Per-Faction Typography" width="100%" />
</p>

| Warhammer Sub-Theme ID | Faction | Ultra-HD 2×–3× Sculpted Frame (12 Procedural Textures) &amp; VFX Signature | Faction Mascot Roster (`L3`) |
| :--- | :--- | :--- | :--- |
| `chaos-daemons` | **Chaos Undivided (Four-Gods)** | All **Four Chaos Gods at the 4 corners** (Khorne axe/skull/chain TL, Nurgle verdigris blight-vine BL, Tzeentch 24-tick astrolabe/prism TR, Slaanesh 3D rose-gold thorn/amethyst BR), 4-quadrant 78px Eight-Pointed Chaos Star, matching 4-Gods chat card corners, alternating 4-Gods click burst &amp; isolated **global Four-Gods chromatic gradient** across aurora, headings, quotes, bubbles, cards, tabs, sidebar &amp; buttons (zero bleed to mono-factions) | Bloodletter × Nurgling × Pink Horror × Daemonette |
| `khorne` | **Khorne** | 45° serrated brass battle-axe corners, 3D iron chains, anatomical brass skulls &amp; forge embers | Bloodletter × Flesh Hound × Bloodthirster |
| `nurgle` | **Nurgle** | Corroded verdigris bronze, 2-pass 80-station C² blight-vines, Tri-Circle sigil &amp; toxic spores | Nurgling × Plaguebearer × Great Unclean One |
| `tzeentch` | **Tzeentch** | Counter-rotating 24-tick gold astrolabes, iridescent crystal pillars &amp; glossy Eye of Tzeentch | Pink Horror × Flamer × Lord of Change |
| `slaanesh` | **Slaanesh** | Baroque rose-gold thorny scrollwork, multi-faceted amethyst gems &amp; satin sheen | Daemonette × Fiend × Keeper of Secrets |
| `imperium-astartes` | **Imperium · Space Marines** | Chamfered Ultramarine-cobalt &amp; gold ceramite plates, Gothic buttresses, 88px 3-tier feathered Aquila, crimped red-wax fibrous Purity Seals &amp; Imperial Aquila app icon | Intercessor × Terminator Captain × Servo-Skull × Redemptor Dreadnought |

<p align="center">
  <img src="docs/assets/details/bloodborne-subthemes.png" alt="Bloodborne — 4 Flagship Sub-Themes, Ultra-HD 2x Sculpted Frames & Sub-Theme Typography" width="100%" />
</p>

| Bloodborne Sub-Theme ID | Sub-Theme | Ultra-HD 2× Sculpted Frame &amp; VFX Signature | Sub-Theme Mascot Roster (`L3`) |
| :--- | :--- | :--- | :--- |
| `yharnam-paleblood` | **Yharnam Paleblood** *(default)* | Octagonal forged wrought-iron Hunter's Mark collar, obsidian-plum C² tentacles, Beer-Lambert oxblood seepage &amp; Blood-Rune Slash click VFX | Plain Doll × Great One × Dream Messenger × Yharnam Hunter |
| `beasts-scourge` | **Scourge of Beasts** | Full-perimeter 360° 3-stratum C¹-swaying matted wolf fur around all 4 sides, gripping blood-stained curved talons at all 4 corners + top/bottom mid-rails, low-profile snarling jaw clasp clearing floating pills, staggered slow-dripping Beer-Lambert arterial blood droplets &amp; triple beast-claw arterial slash VFX | Cleric Beast × Vicar Amelia × Blood-Starved Beast |
| `outer-gods` | **Outer Gods** | Astral Clocktower pierced silver astrolabe dials, photorealistic glossy corneal Insight Eyes, Gothic stained-glass starfield pilasters, Paleblood Lunar Eclipse orbit crest &amp; "A Call Beyond" cosmic starlight burst VFX | Moon Presence × Amygdala × Celestial Emissary |
| `great-ones` | **Great Ones** | Two-pass depth-weaving 80-station pearlescent abyssal-teal &amp; lavender C² tentacles, calcified coral-bone crowns with recessed 99-Insight golden eyes, Caryll-rune stone pilasters, bifurcated Ebrietas bone-fan crest &amp; "Augur of Ebrietas" surge VFX | Ebrietas × Rom the Vacuous Spider × Orphan of Kos |

<p align="center">
  <img src="docs/assets/details/cyberpunk-subthemes.png" alt="Cyberpunk 2077 — 4 Flagship Sub-Themes, Bespoke Night City HUD Frames &amp; Sub-Theme Typography" width="100%" />
</p>

| Cyberpunk 2077 Sub-Theme ID | Sub-Theme | 2× Tactical HUD Frame &amp; Canvas 2D Click VFX Signature | Sub-Theme Mascot Roster (`L3`) |
| :--- | :--- | :--- | :--- |
| `night-city` | **Night City 2077** *(default)* | Iconic 2077 Base Game palette (Cyber Yellow `#FCEE0A` × Samurai Crimson `#FF003C` × Holo-Cyan `#00F0FF`), 45°-chamfered armored Relic brackets with diagonal hazard chevrons, `RELIC // 2077` biochip notch, Relic Malfunction hex-lock click VFX &amp; Relic chat card ornaments | V (Mercenary) × Johnny Silverhand × Judy Alvarez × Adam Smasher |
| `edgerunners-1` | **Edgerunners S1** | Trigger-inspired Sandevistan Acid-Yellow (`#FCEE0A`) × Electric Cyan (`#00F0FF`) × Acid Lime (`#39FF14`), 22°-skewed kinetic thruster brackets with 3-ghost echoes, 7-vertebrae Sandevistan spinal wave crest &amp; Sandevistan Afterimage click VFX | David Martinez × Lucy × Rebecca × Maine |
| `edgerunners-2` | **Edgerunners S2** | Nocturnal noir Hot-Magenta (`#FF1F7D`) × Warning Crimson (`#FF3B30`) × Electric Violet (`#A855F7`), sharp 90° optical viewfinder reticles, pulsing `● REC` pirate broadcast tally LED &amp; animated waveform bars + Broadcast Glitch Shutter click VFX | Weak Kingsley × Talia Yang × Holocam Drone (`levitate`) × Noir Netrunner |
| `phantom-liberty` | **Phantom Liberty** | Dogtown × FIA Blackwall Crimson (`#FF1744`) × Tactical Amber-Gold (`#F59E0B`) × Gunmetal Steel (`#94A3B8`), riveted stepped FIA armor plates with creeping Blackwall firewall lattice fissures, hexagonal FIA/Blackwall shield crest &amp; Blackwall Breach shatter click VFX | Songbird × Solomon Reed × Kurt Hansen × Chimera Mech |

---

## Product Details Showcase

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/details/bloodborne-fx.png" alt="Bloodborne Flagship Yharnam Gothic Altar & Blood-Rune Slash FX" width="100%" />
      <br />
      <strong>Flagship APEX: Yharnam Gothic Altar &amp; Blood-Rune Slash</strong>
      <br />
      <sub>Hammered wrought-iron &amp; oxidized bronze frame with 6 coiling 3D wet-flesh Eldritch tentacles, dark oxblood seepage, matching 2x PNG bubble/card corner ornaments, recessed Caryll Rune crest, forged-steel Saw-Cleaver slash click VFX, and 4 L3 Yharnam companions.</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/details/cyberpunk-fx.png" alt="Cyberpunk 2077 Night City Relic Biochip HUD & Relic Malfunction Click VFX" width="100%" />
      <br />
      <strong>Flagship APEX: Night City Relic HUD &amp; Relic Malfunction VFX</strong>
      <br />
      <sub>2× Canvas Night City <code>RELIC // 2077</code> Biochip HUD chassis in Cyber Yellow (<code>#FCEE0A</code>), Samurai Crimson (<code>#FF003C</code>), and Holo-Cyan (<code>#00F0FF</code>) with 45°-chamfered hazard brackets, Relic bubble/card corner ornaments, Relic Malfunction hex-lock Canvas 2D click VFX, and 4 L3 Night City companions (V, Johnny Silverhand, Judy Alvarez &amp; Adam Smasher) — plus 3 hot-swappable sub-themes.</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/details/mascot-stack.png" alt="Draggable & Stackable Mascots" width="100%" />
      <br />
      <strong>Draggable &amp; Stackable Mascots</strong>
      <br />
      <sub>Grab any companion directly on the composer rail and stack them piggyback-style (shown: Night Bat perched on Vampire Count above the crimson bottom-up aura).</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/details/quota-vials.png" alt="WebGL2 Liquid Quota Water Vials" width="100%" />
      <br />
      <strong>WebGL2 Liquid Quota Water Vials</strong>
      <br />
      <sub>Click the composer <code>5h</code> capsule to inspect dual live WebGL2 meniscus physics vials for your 5-hour and weekly rate-limit windows.</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/details/token-telemetry.png" alt="Live Token Generation Telemetry" width="100%" />
      <br />
      <strong>Live Token Speed &amp; Oscilloscope HUD</strong>
      <br />
      <sub>Measured directly from streaming DOM deltas (never fabricated): live <code>tok/s</code>, TTFT, Peak TPS, oscilloscope waveform, and recent turn history.</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/details/button-fx.png" alt="Theme-Signature Button FX & Click Ripples" width="100%" />
      <br />
      <strong>Signature Button FX &amp; Interactive Ripples</strong>
      <br />
      <sub>Delegated <code>rAF</code> cursor spotlight sheen (<code>--orca-mx</code>/<code>--orca-my</code>), active theme heartbeat glow, and foreground click-ripple bursts.</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/details/settings-appearance.png" alt="Settings Appearance Hub" width="100%" />
      <br />
      <strong>Settings → Appearance Hub (Theme Switcher, Sub-Themes &amp; Auto-Updater)</strong>
      <br />
      <sub>Zero-flash 3×3 theme switching, Flagship Sub-Theme switcher strip (14 built-in sub-themes: 6 Warhammer 40K factions, 4 Bloodborne presets &amp; 4 Cyberpunk 2077 presets), 1-click <strong>Set as Orca Icon</strong>, cold-launch <strong>Auto-bridge</strong>, and built-in SHA-256 auto-update controls.</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/details/icon-picker.png" alt="Direct In-Card App Icon Picker" width="100%" />
      <br />
      <strong>Direct 1-Click App Icon Picker (Zero Dialog)</strong>
      <br />
      <sub>Mounted right inside Orca's native App Icon card: click any theme logo to update the Dock &amp; window icon immediately with zero file dialog, plus <strong>Auto-sync with theme</strong>.</sub>
    </td>
  </tr>
</table>

---

## Quick Start & Downloads

Download the latest release from **[GitHub Releases](https://github.com/Fishkiller111/orca-prism-suite/releases/latest)**:

### macOS (Universal `arm64 + x86_64`)

1. Download **`Orca-Prism-macOS.dmg`**, open it, and drag **`Orca Prism.app`** into **`Applications`**.
2. Double-click **`Orca Prism.app`** (zero Node.js required; falls back to Orca's built-in Electron Node runtime).
   - First launch syncs the runtime into `~/Library/Application Support/orca-prism/`, loads the `io.fishkiller.orca-prism` LaunchAgent, and launches `/Applications/Orca.app` with `--remote-debugging-port=0`.
   - If Gatekeeper warns about an unverified developer, right-click `Orca Prism.app` → **Open**, or run `xattr -cr "/Applications/Orca Prism.app"`.

### Windows (Per-User Installer &amp; Portable)

- **Installer (Recommended)**: Download **`Orca-Prism-Windows-Setup.exe`** and run it. Installs per-user under `%LOCALAPPDATA%\Orca Prism` (**zero UAC/admin**, **zero Node.js prerequisite**), registers silent `HKCU\...\Run\OrcaPrismDaemon`, and launches windowless `OrcaPrism.exe`.
- **Portable**: Extract **`Orca-Prism-Windows.zip`** anywhere and double-click **`OrcaPrism.exe`** (or run `install.bat` for shortcuts and auto-start).
- All user config and custom themes reside in `%APPDATA%\orca-prism\` and are **100% preserved** across upgrades.

### Developer Source Install

**macOS** (requires Node.js &gt;= 22 and `/Applications/Orca.app`):
```bash
git clone https://github.com/Fishkiller111/orca-prism-suite.git
cd orca-prism-suite
bash scripts/install.sh
```

**Windows** (PowerShell + MinGW `gcc`/`windres` or MSVC `cl`/`rc`, plus Inno Setup 6 `iscc.exe` for installer):
```powershell
pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/build-win.ps1
# Outputs dist/Orca-Prism-Windows.zip, dist/Orca-Prism-Windows-Setup.exe, dist/windows-manifest.json
```

**macOS Release Bundle / DMG**:
```bash
npm run build:dmg      # Builds dist/Orca-Prism-macOS.dmg
npm run build:release  # Builds .dmg, .app.zip, runtime.tar.gz, SHA256SUMS.txt, latest.json
```

---

## Built-in Auto-Updates

- **In-App**: Open **Orca → Settings → Appearance** to check the installed version, toggle **Auto-check**, preview release notes, and click **Update Now** with SHA-256 verification and automatic backup/rollback.
- **Feed &amp; Proxy Support**: Pulls token-free from public GitHub Releases (`latest.json` with GitHub API fallback) and honors system proxies (`scutil --proxy` on macOS, `HKCU\...\Internet Settings` on Windows, and `curl`).

---

## Custom Themes (`L1` / `L2` / `L3` + PNG/SVG Mascots)

Drop custom `.json` themes into:
- **macOS**: `~/Library/Application Support/orca-prism/themes/` (or `themes/subthemes/<motherId>/*.json` for APEX flagship sub-themes)
- **Windows**: `%APPDATA%\orca-prism\themes\` (or `themes\subthemes\<motherId>\*.json` for APEX flagship sub-themes)

Orca Prism enforces `mode: "dark"`, validates path containment &amp; sanitizes SVGs, and supports 3 mascot tiers:
- **`L1` (`pixel-rig`)**: Built-in dual pixel companions (`crab`, `r:c1,d1`, `campfire`, palette overrides).
- **`L2` (`pixel-custom`)**: Custom pixel matrices (`mascot.species` with `palette` + `frames.idle/typing/working/sleep`).
- **`L3` (`sprite-pack`)**: Multi-state animated SVG or PNG sprite packs (`mascot.states`).

Validate any custom theme before loading:
```bash
node bin/orca-prism.mjs theme validate /path/to/my-theme.json
```

---

## CLI Reference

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
node bin/orca-prism.mjs theme set <id> [--json]                  # Supports mother:subId (e.g. warhammer-chaos:khorne)
node bin/orca-prism.mjs theme validate <file> [--json]
node bin/orca-prism.mjs theme icon [--json]
```

---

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
  "orcaExePath": "",
  "autoBridgeColdLaunch": true,
  "coldLaunchWindowSeconds": 15,
  "autoSyncOrcaIcon": true
}
```

---

## Lossless Architecture &amp; Uninstall

- `vendor/obsidian-prism/`: Self-contained core optical &amp; motion engines.
- `src/themes/` &amp; `src/theme-resolver.mjs`: Theme JSON catalog, dark-mode validator, SVG sanitizer, and custom loader.
- `src/app-icon-sync.mjs`: Per-theme PNG/ICO/ICNS icon exporter and launcher shortcut sync.
- `src/orca-*.js` &amp; `src/orca-prism.css`: DOM adapters, smoked-glass tokens, and zero-residue `window.__orcaPrism.destroy()`.
- `src/cdp-client.mjs`, `src/bundle-builder.mjs`, `src/daemon.mjs`: Zero-dependency Node.js CDP bridge, `DevToolsActivePort` watcher, and hot-reload loop.
- `launcher/` &amp; `installer/`: Universal macOS `.app` launcher, windowless Win32 `OrcaPrism.exe`, and Inno Setup script.

**Clean Uninstall** (`Orca.app` and `Orca.exe` are never touched):
- **macOS**: Run the bundled uninstaller `.command` script inside the `.dmg`, or `./scripts/uninstall.sh`.
- **Windows**: Use **Settings → Apps → Orca Prism → Uninstall**, or run `uninstall.bat` / `powershell -ExecutionPolicy Bypass -File scripts/uninstall-win.ps1` (pass `-KeepConfig` to preserve `config.json` and `themes\`).

---

## Tribute, Credits &amp; License

### Tribute to Upstream (`RMvdesi/obsidian-prism`)

Orca Prism Suite is built with deep gratitude and respect for **[RMvdesi](https://github.com/RMvdesi)** and **[obsidian-prism](https://github.com/RMvdesi/obsidian-prism)** (`GPL-3.0-only`), whose pioneering engineering laid the optical and motion foundation of this project — including the smoked-obsidian aesthetic, WebGL2 ASCII character-matrix ripple &amp; horizon aurora shaders, 300 Hz GPU prism rim, shallow-water quota vial physics, smooth typing caret, velvet stream choreography, and pixel mascot rig.

### Independent Derivative Scope

Orca Prism Suite is an independent **GPL-3.0** derivative and cross-platform adaptation tailored for **Orca** on macOS and Windows. On top of the vendored core engines in [`vendor/obsidian-prism/`](vendor/obsidian-prism/), this repository adds:
- A zero-dependency **Orca CDP bridge** (`index.html`, `space.html`, `popout.html`) with lossless runtime injection and teardown
- **9 built-in dark themes** (led by 3 Flagship APEX editions totaling **14 built-in sub-themes**: **Warhammer 40K** × 6 factions, **Bloodborne** × 4 sub-themes, and **Cyberpunk 2077** × 4 sub-themes) with unified sub-theme typography sync and an extensible `L1` / `L2` / `L3` **custom theme &amp; sub-theme engine** with SVG sanitization
- **Settings → Appearance hub** with zero-flash theme switching and **theme-matched app logos**
- **Universal drag-and-stack mascots** across all themes and custom species
- **Native macOS `.dmg` &amp; Windows `.exe` launchers/installers** (zero Node.js prerequisite on end-user machines)
- **Built-in SHA-256 auto-updater** with atomic backup and rollback

### Upstream Open-Source Credits &amp; License

- **Upstream Foundation**: [`RMvdesi/obsidian-prism`](https://github.com/RMvdesi/obsidian-prism) — Copyright (C) 2026 RMvdesi (`GPL-3.0-only`).
- **Preserved Upstream MIT Inspirations** (documented in [`vendor/obsidian-prism/THIRD_PARTY_NOTICES.md`](vendor/obsidian-prism/THIRD_PARTY_NOTICES.md)):
  - [`0DNANCY/agy-claude-style`](https://github.com/0DNANCY/agy-claude-style) (MIT)
  - [`wp3171216237/dsh-TUI`](https://github.com/wp3171216237/dsh-TUI) (MIT)
  - [`Nwflower/dsh-claude-style`](https://github.com/Nwflower/dsh-claude-style)
  - [`LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider`](https://github.com/LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider) (MIT)
- **License**: Licensed under **GNU General Public License v3.0 (`GPL-3.0-only`)**. See [LICENSE](LICENSE), [NOTICE](NOTICE), and [vendor/obsidian-prism/THIRD_PARTY_NOTICES.md](vendor/obsidian-prism/THIRD_PARTY_NOTICES.md) for full license text and modification notices.
