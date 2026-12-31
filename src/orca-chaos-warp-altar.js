/*
 * Orca Prism Suite — Flagship Warhammer 40K · 6 Bespoke Faction Composer & Chat Frames (Ultra-HD Craft)
 * Bespoke High-DPI (2x-3x supersampled) Canvas 2D renderer mounting ONLY when activeTheme.composerFrame === "chaos-warp-altar".
 * Supports 6 unmistakably distinct faction architectures (selected via frameStyle.frameArch / variant):
 *   1. chaos-undivided-altar (chaos-daemons)     — Forged obsidian-iron grain, layered daemon-claw talons, carved rune obelisks & 76px 8-Pointed Star
 *   2. khorne-brass-chains   (khorne)            — Hammered battle-brass & scorched slag, double-bevel axe cleavers, anatomical brass skulls, 3D chains & oxblood
 *   3. nurgle-blight-vines   (nurgle)            — Pitted verdigris bronze, 2-pass depth-weaving 80-station C2 blight-vines, pustules & viscous ichor
 *   4. tzeentch-astrolabe    (tzeentch)          — Chased Egyptian gold & lapis starlight, 24-tick astrolabe dials, faceted prism pillars & glossy All-Seeing Eye
 *   5. slaanesh-baroque-gems (slaanesh)          — Velvet damask & 3D tubular rose-gold thorny scrollwork, corset filigree & faceted amethyst jewels
 *   6. imperium-ceramite-seals (imperium-astartes) — Brushed Ultramarine ceramite, 3D hex-bolts, Gothic lancet tracery, 88px feathered Aquila & fibrous Purity Seals
 *
 * Hard Invariants:
 *   - 0 painted pixels in outer 17px border (SAFE_MARGIN = 18) across ALL 6 sub-themes
 *   - 0 text occlusion inside composer or chat cards (evenodd clip + <=3px inner trim)
 *   - Bottom status bar clearance: bottom rail overhang <= 8px under [left+12, right-12];
 *     hanging ornaments (Purity Seals, chain drops, blood/ichor beads, thorn tassels) placed strictly on outer flanks
 *   - Strict C1 animation continuity across rest <-> focus <-> streaming <-> pointer <-> sub-theme hot-swap
 * Licensed under GPL-3.0-only (see LICENSE and NOTICE).
 */
(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module && typeof module.exports === 'object') {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.__orcaPrismChaosWarpAltar = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (G) {
  'use strict';

  var ALTAR_ID = 'orca-prism-chaos-altar';
  var CHAT_CANVAS_ID = 'orca-prism-chaos-chat-canvas';
  var FRAME_MODE = 'chaos-warp-altar';

  var PAD_X = 78;
  var PAD_TOP = 52;
  var PAD_BOTTOM = 52;
  var SAFE_MARGIN = 18;
  var SAFE_INSET = SAFE_MARGIN + 2;
  var CORNER_COUNT = 4;
  var ALTAR_WISP_COUNT = 8;
  var ALTAR_EMBER_COUNT = 14;
  var MAX_CHAT_TARGETS = 8;

  var COMPOSER_SELECTORS = [
    '.native-chat-composer-card',
    '[data-native-chat-dock] .native-chat-composer-card',
    '[data-composer-field]',
  ];

  var CHAT_TARGET_DEFS = [
    {
      kind: 'user-bubble',
      selector: '[data-native-chat-message-author="user"] > div.bg-chat-user-surface',
      radius: 12,
      slim: false,
    },
    {
      kind: 'chat-card',
      selector: '.group\\/chat-card',
      radius: 8,
      slim: true,
    },
    {
      kind: 'code-block',
      selector: '[data-native-chat-code-block]',
      radius: 8,
      slim: true,
    },
  ];

  function isFn(v) {
    return typeof v === 'function';
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(t) {
    var x = clamp(t, 0, 1);
    return x * x * (3 - 2 * x);
  }

  function expSmoothFactor(dtSec, rate) {
    if (!(dtSec > 0)) return 0;
    return 1 - Math.exp(-dtSec * rate);
  }

  function blendStateVal(restVal, focusVal, streamVal, focusMix, streamMix) {
    var base = lerp(restVal, focusVal, clamp(focusMix, 0, 1));
    return lerp(base, streamVal, clamp(streamMix, 0, 1));
  }

  function safe(fn) {
    try {
      return fn();
    } catch {
      return undefined;
    }
  }

  function nowMs() {
    return typeof performance !== 'undefined' && isFn(performance.now) ? performance.now() : Date.now();
  }

  function hash01(n) {
    var x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  }

  function createMulberry32(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function parseCssColorToRgbTriplet(val, fallback) {
    if (typeof val !== 'string' || !val.trim()) return fallback;
    var s = val.trim();
    if (/^\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}$/.test(s)) {
      return s.replace(/\s+/g, ' ');
    }
    if (s[0] === '#') {
      var h = s.slice(1);
      if (/^[0-9a-f]{3}$/i.test(h)) {
        return (
          parseInt(h[0] + h[0], 16) +
          ', ' +
          parseInt(h[1] + h[1], 16) +
          ', ' +
          parseInt(h[2] + h[2], 16)
        );
      }
      if (/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(h)) {
        return (
          parseInt(h.slice(0, 2), 16) +
          ', ' +
          parseInt(h.slice(2, 4), 16) +
          ', ' +
          parseInt(h.slice(4, 6), 16)
        );
      }
    }
    var m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(s);
    if (m) {
      return (
        Math.max(0, Math.min(255, Math.round(Number(m[1])))) +
        ', ' +
        Math.max(0, Math.min(255, Math.round(Number(m[2])))) +
        ', ' +
        Math.max(0, Math.min(255, Math.round(Number(m[3]))))
      );
    }
    return fallback;
  }

  function resolveFrameArch(explicitArch, variant, sigil, cornerMotif) {
    var raw = typeof explicitArch === 'string' && explicitArch.trim() ? explicitArch.trim() : '';
    if (raw) return raw;
    if (variant === 'khorne' || sigil === 'khorne' || cornerMotif === 'khorne-serrated') {
      return 'khorne-brass-chains';
    }
    if (variant === 'nurgle' || sigil === 'nurgle' || cornerMotif === 'nurgle-patina') {
      return 'nurgle-blight-vines';
    }
    if (variant === 'tzeentch' || sigil === 'tzeentch' || cornerMotif === 'tzeentch-filigree') {
      return 'tzeentch-astrolabe';
    }
    if (variant === 'slaanesh' || sigil === 'slaanesh' || cornerMotif === 'slaanesh-blade') {
      return 'slaanesh-baroque-gems';
    }
    if (
      variant === 'imperium-astartes' ||
      sigil === 'aquila' ||
      cornerMotif === 'astartes-bastion' ||
      cornerMotif === 'imperial-laurel'
    ) {
      return 'imperium-ceramite-seals';
    }
    return 'chaos-undivided-altar';
  }

  function resolveChaosFramePalette(frameStyle, variant) {
    var fs = frameStyle && typeof frameStyle === 'object' ? frameStyle : {};
    var pickStr = function (keys, fb) {
      for (var i = 0; i < keys.length; i += 1) {
        var v = fs[keys[i]];
        if (typeof v === 'string' && v.trim()) return v.trim();
      }
      return fb;
    };
    var trimPrimary = pickStr(['trimPrimary', 'metalColor', 'borderColor'], '#C9964A');
    var trimSecondary = pickStr(['trimSecondary'], '#9C6D2C');
    var trimHighlight = pickStr(['trimHighlight'], '#F0C77A');
    var trimDark = pickStr(['trimDark'], '#4C3114');
    var ironPrimary = pickStr(['ironPrimary'], '#2C1B30');
    var ironSecondary = pickStr(['ironSecondary'], '#160D19');
    var ironDark = pickStr(['ironDark'], '#09050B');
    var glowPrimary = pickStr(['glowPrimary', 'accentColor'], '#C026D3');
    var glowSecondary = pickStr(['glowSecondary'], '#C81E2B');
    var coreHot = pickStr(['coreHot'], '#FFE9FF');
    var coreGlow = pickStr(['coreGlow', 'glowPrimary', 'accentColor'], '#D946EF');
    var coreOuter = pickStr(['coreOuter', 'glowSecondary'], '#C81E2B');
    var runeColor = pickStr(['runeColor', 'glowPrimary', 'accentColor'], '#E879F9');
    var runeAccent = pickStr(['runeAccent', 'trimPrimary', 'metalColor'], '#E6B35C');
    var sigilRaw = pickStr(['sigil', 'emblem'], 'chaos-star');
    var sigil = sigilRaw === '8-pointed-star' ? 'chaos-star' : sigilRaw;
    var emblem = sigilRaw;
    var cornerMotif = pickStr(['cornerMotif', 'cornerStyle'], 'barbed-chaos');
    var cornerStyle = cornerMotif;
    var frameArch = resolveFrameArch(fs.frameArch, variant, sigil, cornerMotif);

    var oxbloodDark = pickStr(['oxbloodDark'], '#240305');
    var oxbloodMid = pickStr(['oxbloodMid'], '#63080D');
    var verdigrisPrimary = pickStr(['verdigrisPrimary'], '#4B7F67');
    var verdigrisDark = pickStr(['verdigrisDark'], '#2F5A4A');
    var vineBase = pickStr(['vineBase'], '#48542A');
    var vineHighlight = pickStr(['vineHighlight'], '#8A9652');
    var ichorColor = pickStr(['ichorColor'], '#5E5B1E');
    var gemPrimary = pickStr(['gemPrimary'], '#C026D3');
    var gemHighlight = pickStr(['gemHighlight'], '#F5D0FE');
    var gemDark = pickStr(['gemDark'], '#3B0764');
    var waxSealColor = pickStr(['waxSealColor'], '#8B151E');
    var waxSealDark = pickStr(['waxSealDark'], '#4C0A10');
    var parchmentLight = pickStr(['parchmentLight'], '#E5D5B3');
    var parchmentDark = pickStr(['parchmentDark'], '#B89F74');

    var glowPrimaryRgb = parseCssColorToRgbTriplet(glowPrimary, '192, 38, 211');
    var glowSecondaryRgb = parseCssColorToRgbTriplet(glowSecondary, '200, 30, 43');
    var trimPrimaryRgb = parseCssColorToRgbTriplet(trimPrimary, '201, 150, 74');
    var trimHighlightRgb = parseCssColorToRgbTriplet(trimHighlight, '243, 208, 138');
    var coreHotRgb = parseCssColorToRgbTriplet(coreHot, '255, 224, 250');
    var runeRgb = parseCssColorToRgbTriplet(runeColor, '232, 121, 249');
    var runeAccentRgb = parseCssColorToRgbTriplet(runeAccent, '230, 179, 92');

    var defaultPrisms = ['25, 214, 255', '37, 99, 235', '217, 70, 239'];
    var prismRgbs = Array.isArray(fs.prismColors) && fs.prismColors.length > 0
      ? fs.prismColors.map(function (c, idx) {
          return parseCssColorToRgbTriplet(c, defaultPrisms[idx % defaultPrisms.length]);
        })
      : defaultPrisms;

    var defaultWisps = ['217, 70, 239', '220, 38, 38', '56, 189, 248', '201, 150, 74'];
    var rawWisps = Array.isArray(fs.wispColors) && fs.wispColors.length > 0
      ? fs.wispColors
      : typeof fs.wispColor === 'string' && fs.wispColor.trim()
        ? [fs.wispColor, glowSecondary, trimPrimary]
        : null;
    var wispRgbs = rawWisps
      ? rawWisps.map(function (c, idx) {
          return parseCssColorToRgbTriplet(c, defaultWisps[idx % defaultWisps.length]);
        })
      : defaultWisps;

    var defaultEmbers = ['243, 208, 138', '232, 121, 249', '220, 38, 38'];
    var rawEmbers = Array.isArray(fs.emberColors) && fs.emberColors.length > 0
      ? fs.emberColors
      : typeof fs.emberColor === 'string' && fs.emberColor.trim()
        ? [fs.emberColor, trimHighlight, glowPrimary]
        : null;
    var emberRgbs = rawEmbers
      ? rawEmbers.map(function (c, idx) {
          return parseCssColorToRgbTriplet(c, defaultEmbers[idx % defaultEmbers.length]);
        })
      : [trimHighlightRgb, runeRgb, glowSecondaryRgb];

    var defaultLightning = ['232, 121, 249', '220, 38, 38', '56, 189, 248'];
    var rawLightning = Array.isArray(fs.lightningColors) && fs.lightningColors.length > 0
      ? fs.lightningColors
      : null;
    var lightningRgbs = rawLightning
      ? rawLightning.map(function (c, idx) {
          return parseCssColorToRgbTriplet(c, defaultLightning[idx % defaultLightning.length]);
        })
      : [wispRgbs[0] || glowPrimaryRgb, wispRgbs[1] || glowSecondaryRgb, wispRgbs[2] || trimPrimaryRgb];

    return {
      variant: typeof variant === 'string' && variant.trim() ? variant.trim() : null,
      frameArch: frameArch,
      sigil: sigil,
      emblem: emblem,
      cornerMotif: cornerMotif,
      cornerStyle: cornerStyle,
      trimPrimary: trimPrimary,
      trimSecondary: trimSecondary,
      trimHighlight: trimHighlight,
      trimDark: trimDark,
      trimPrimaryRgb: trimPrimaryRgb,
      trimHighlightRgb: trimHighlightRgb,
      ironPrimary: ironPrimary,
      ironSecondary: ironSecondary,
      ironDark: ironDark,
      glowPrimary: glowPrimary,
      glowSecondary: glowSecondary,
      glowPrimaryRgb: glowPrimaryRgb,
      glowSecondaryRgb: glowSecondaryRgb,
      coreHot: coreHot,
      coreHotRgb: coreHotRgb,
      coreGlow: coreGlow,
      coreOuter: coreOuter,
      runeRgb: runeRgb,
      runeAccentRgb: runeAccentRgb,
      oxbloodDark: oxbloodDark,
      oxbloodMid: oxbloodMid,
      verdigrisPrimary: verdigrisPrimary,
      verdigrisDark: verdigrisDark,
      vineBase: vineBase,
      vineHighlight: vineHighlight,
      ichorColor: ichorColor,
      prismRgbs: prismRgbs,
      gemPrimary: gemPrimary,
      gemHighlight: gemHighlight,
      gemDark: gemDark,
      waxSealColor: waxSealColor,
      waxSealDark: waxSealDark,
      parchmentLight: parchmentLight,
      parchmentDark: parchmentDark,
      wispRgbs: wispRgbs,
      emberRgbs: emberRgbs,
      lightningRgbs: lightningRgbs,
    };
  }

  function resolveTargetFps(perfMode, motionLevel) {
    if (motionLevel === 'off') return 0;
    if (perfMode === 'eco') return 30;
    return 60;
  }

  function normalizeRect(r) {
    if (!r) return null;
    var left = Number(r.left) || 0;
    var top = Number(r.top) || 0;
    var width = Number(r.width) || 0;
    var height = Number(r.height) || 0;
    var right = r.right !== undefined ? Number(r.right) : left + width;
    var bottom = r.bottom !== undefined ? Number(r.bottom) : top + height;
    return { left: left, top: top, right: right, bottom: bottom, width: width, height: height };
  }

  function isElementVisible(el) {
    if (!el || !el.isConnected) return false;
    if (el.hidden || el.getAttribute?.('aria-hidden') === 'true') return false;
    var st = el.style;
    if (st && (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0')) return false;
    if (el.closest?.('[hidden], [aria-hidden="true"]')) return false;
    var r = normalizeRect(el.getBoundingClientRect?.());
    return Boolean(r && r.width >= 36 && r.height >= 22);
  }

  function isOccluded(doc) {
    if (!doc) return false;
    var html = doc.documentElement;
    if (html?.getAttribute?.('data-modal-overlay-open') === 'true') return true;
    var settingsOverlay = doc.getElementById?.('orca-settings-overlay');
    if (settingsOverlay && settingsOverlay.getAttribute?.('data-open') === 'true') return true;
    return false;
  }

  function findComposerEl(doc) {
    if (!doc || !isFn(doc.querySelectorAll)) return null;
    var ae = doc.activeElement;
    if (ae && isFn(ae.closest)) {
      var focusedCard = ae.closest('.native-chat-composer-card') || ae.closest('[data-composer-field]');
      if (focusedCard && isElementVisible(focusedCard)) return focusedCard;
    }
    for (var s = 0; s < COMPOSER_SELECTORS.length; s += 1) {
      var list = Array.from(doc.querySelectorAll(COMPOSER_SELECTORS[s]) || []).filter(isElementVisible);
      if (list.length > 0) {
        list.sort(function (a, b) {
          var ra = a.getBoundingClientRect();
          var rb = b.getBoundingClientRect();
          return rb.width * rb.height - ra.width * ra.height;
        });
        return list[0];
      }
    }
    return null;
  }

  function isComposerOccluded(doc) {
    return isOccluded(doc);
  }

  function isComposerFocused(doc, composerEl) {
    if (!doc || !composerEl) return false;
    var ae = doc.activeElement;
    if (ae) {
      if (ae === composerEl) return true;
      if (isFn(composerEl.contains) && composerEl.contains(ae)) return true;
      return false;
    }
    try {
      if (isFn(composerEl.matches) && isFn(doc.hasFocus) && doc.hasFocus() && composerEl.matches(':focus-within')) {
        return true;
      }
    } catch {}
    return false;
  }

  function setAttrIfChanged(node, key, val) {
    if (!node || !isFn(node.setAttribute)) return;
    var str = String(val);
    if (node.getAttribute?.(key) !== str) node.setAttribute(key, str);
  }

  function traceRoundedRect(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.moveTo?.(x + rad, y);
    ctx.lineTo?.(x + w - rad, y);
    ctx.quadraticCurveTo?.(x + w, y, x + w, y + rad);
    ctx.lineTo?.(x + w, y + h - rad);
    ctx.quadraticCurveTo?.(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo?.(x + rad, y + h);
    ctx.quadraticCurveTo?.(x, y + h, x, y + h - rad);
    ctx.lineTo?.(x, y + rad);
    ctx.quadraticCurveTo?.(x, y, x + rad, y);
    ctx.closePath?.();
  }

  function traceChamferedRect(ctx, x, y, w, h, ch) {
    var c = Math.min(ch, w * 0.35, h * 0.35);
    ctx.moveTo?.(x + c, y);
    ctx.lineTo?.(x + w - c, y);
    ctx.lineTo?.(x + w, y + c);
    ctx.lineTo?.(x + w, y + h - c);
    ctx.lineTo?.(x + w - c, y + h);
    ctx.lineTo?.(x + c, y + h);
    ctx.lineTo?.(x, y + h - c);
    ctx.lineTo?.(x, y + c);
    ctx.closePath?.();
  }

  function traceFrameSilhouette(ctx, x, y, w, h, rad, arch) {
    if (arch === 'khorne-brass-chains' || arch === 'imperium-ceramite-seals') {
      traceChamferedRect(ctx, x, y, w, h, Math.max(8, rad));
    } else {
      traceRoundedRect(ctx, x, y, w, h, rad);
    }
  }

  function createChaosSimState(initialFocus, initialStream) {
    var f0 = initialFocus ? 1 : 0;
    var s0 = initialStream ? 1 : 0;
    return {
      initialized: false,
      tSec: 0,
      focusMix: f0,
      streamMix: s0,
      wispPhase: 0,
      starPhase: 0,
      runeRotPhase: 0,
      lightningPhase: 0,
      swayPhase: 0,
      emberClock: 0,
      dialogWispPhase: 0,
      dialogEmberClock: 0,
      sheenPhase: 0,
      astrolabePhase: 0,
      vineSwayPhase: 0,
      clothPhase: 0,
      furnacePhase: 0,
    };
  }

  function stepChaosSimState(sim, dtSec, targetFocus, targetStream) {
    if (!sim) return;
    var fTarget = targetFocus ? 1 : 0;
    var sTarget = targetStream ? 1 : 0;
    if (!sim.initialized && sim.tSec === 0) {
      sim.focusMix = fTarget;
      sim.streamMix = sTarget;
      sim.initialized = true;
    }
    if (!(dtSec > 0)) return;
    sim.initialized = true;
    var rem = dtSec;
    while (rem > 0) {
      var step = rem > 0.05 ? 0.05 : rem;
      rem -= step;
      var k = expSmoothFactor(step, 2.8);
      sim.focusMix += (fTarget - sim.focusMix) * k;
      sim.streamMix += (sTarget - sim.streamMix) * k;

      var f = sim.focusMix;
      var s = sim.streamMix;
      sim.tSec += step;
      sim.wispPhase += step * blendStateVal(1.38, 1.90, 2.85, f, s);
      sim.starPhase += step * blendStateVal(1.65, 2.40, 3.65, f, s);
      sim.runeRotPhase += step * blendStateVal(0.24, 0.42, 1.25, f, s);
      sim.lightningPhase += step * blendStateVal(2.10, 3.10, 6.40, f, s);
      sim.swayPhase += step * 1.95;
      sim.emberClock += step * blendStateVal(0.42, 0.58, 0.96, f, s);
      sim.dialogWispPhase += step * blendStateVal(1.25, 1.62, 2.45, f, s);
      sim.dialogEmberClock += step * blendStateVal(0.38, 0.50, 0.85, f, s);
      sim.sheenPhase += step * blendStateVal(0.46, 0.74, 1.38, f, s);
      sim.astrolabePhase += step * blendStateVal(0.28, 0.48, 1.12, f, s);
      sim.vineSwayPhase += step * blendStateVal(0.86, 1.18, 1.68, f, s);
      sim.clothPhase += step * blendStateVal(1.62, 2.25, 3.40, f, s);
      sim.furnacePhase += step * blendStateVal(1.12, 1.68, 2.65, f, s);
    }
  }

  /* ==========================================================================
   * Cached Procedural Material Texture Shaders (Offscreen Seamless Tiles)
   * ========================================================================== */

  var _materialPatternsCache = typeof WeakMap === 'function' ? new WeakMap() : null;

  function createTilePattern(doc, targetCtx, seed, size, paintFn) {
    if (!doc || !isFn(doc.createElement) || !targetCtx || !isFn(targetCtx.createPattern)) return null;
    return safe(function () {
      var tile = doc.createElement('canvas');
      tile.width = size;
      tile.height = size;
      var pCtx = isFn(tile.getContext) ? tile.getContext('2d') : null;
      if (!pCtx) return null;
      pCtx.clearRect?.(0, 0, size, size);
      paintFn(pCtx, createMulberry32(seed), size);
      return targetCtx.createPattern(tile, 'repeat');
    }) || null;
  }

  function paintWrappedDabs(pCtx, rand, size, count, minR, maxR, pickColor) {
    for (var i = 0; i < count; i += 1) {
      var px = rand() * size;
      var py = rand() * size;
      var rad = minR + rand() * (maxR - minR);
      pCtx.fillStyle = pickColor(rand);
      for (var ox = -size; ox <= size; ox += size) {
        for (var oy = -size; oy <= size; oy += size) {
          if (px + ox < -maxR || px + ox > size + maxR || py + oy < -maxR || py + oy > size + maxR) continue;
          pCtx.beginPath?.();
          pCtx.arc?.(px + ox, py + oy, rad, 0, Math.PI * 2);
          pCtx.fill?.();
        }
      }
    }
  }

  function paintTiledStreaks(pCtx, rand, size, count, minLen, maxLen, baseAng, spreadAng, lw, pickColor) {
    pCtx.lineWidth = lw;
    pCtx.lineCap = 'round';
    for (var i = 0; i < count; i += 1) {
      var sx = rand() * size;
      var sy = rand() * size;
      var len = minLen + rand() * (maxLen - minLen);
      var ang = baseAng + (rand() - 0.5) * spreadAng;
      var dx = Math.cos(ang) * len;
      var dy = Math.sin(ang) * len;
      pCtx.strokeStyle = pickColor(rand);
      for (var ox = -size; ox <= size; ox += size) {
        for (var oy = -size; oy <= size; oy += size) {
          if (sx + ox < -maxLen || sx + ox > size + maxLen || sy + oy < -maxLen || sy + oy > size + maxLen) continue;
          pCtx.beginPath?.();
          pCtx.moveTo?.(sx + ox, sy + oy);
          pCtx.lineTo?.(sx + ox + dx, sy + oy + dy);
          pCtx.stroke?.();
        }
      }
    }
  }

  function getChaosMaterialPatterns(ctx, doc) {
    if (!ctx || !doc || !isFn(ctx.createPattern) || !isFn(doc.createElement)) return null;
    if (_materialPatternsCache && _materialPatternsCache.has(ctx)) {
      return _materialPatternsCache.get(ctx);
    }

    // 1. Forged obsidian dark-iron grain (Chaos Undivided)
    var obsidianIron = createTilePattern(doc, ctx, 0x4348414f, 64, function (c, rand, sz) {
      paintWrappedDabs(c, rand, sz, 58, 1.0, 3.8, function (r) {
        var t = r();
        return t < 0.45
          ? 'rgba(6, 3, 9, ' + (0.26 + r() * 0.22).toFixed(2) + ')'
          : t < 0.84
            ? 'rgba(48, 28, 56, ' + (0.18 + r() * 0.16).toFixed(2) + ')'
            : 'rgba(176, 134, 198, ' + (0.06 + r() * 0.08).toFixed(2) + ')';
      });
      paintTiledStreaks(c, rand, sz, 34, 2.5, 7, -0.3, 1.9, 0.55, function (r) {
        return r() > 0.45 ? 'rgba(5, 2, 8, 0.34)' : 'rgba(205, 178, 132, 0.12)';
      });
    });

    // 2. Antique tarnished burnished-gold patina (Chaos, Imperium)
    var burnishedGold = createTilePattern(doc, ctx, 0x474f4c44, 64, function (c, rand, sz) {
      paintWrappedDabs(c, rand, sz, 34, 1.1, 3.2, function (r) {
        return r() < 0.56
          ? 'rgba(62, 38, 12, ' + (0.15 + r() * 0.16).toFixed(2) + ')'
          : 'rgba(255, 232, 166, ' + (0.09 + r() * 0.11).toFixed(2) + ')';
      });
      paintTiledStreaks(c, rand, sz, 48, 5, 14, 0.08, 0.24, 0.48, function (r) {
        return r() > 0.44 ? 'rgba(255, 238, 182, 0.18)' : 'rgba(52, 32, 10, 0.24)';
      });
    });

    // 3. Hammered battle-brass micro-grain (Khorne)
    var hammeredBrass = createTilePattern(doc, ctx, 0x4b484f52, 64, function (c, rand, sz) {
      paintWrappedDabs(c, rand, sz, 64, 1.4, 4.2, function (r) {
        var t = r();
        return t < 0.44
          ? 'rgba(56, 22, 4, ' + (0.20 + r() * 0.18).toFixed(2) + ')'
          : t < 0.80
            ? 'rgba(186, 126, 40, ' + (0.14 + r() * 0.14).toFixed(2) + ')'
            : 'rgba(254, 224, 130, ' + (0.09 + r() * 0.10).toFixed(2) + ')';
      });
      paintTiledStreaks(c, rand, sz, 28, 2, 6.5, -0.45, 2.1, 0.6, function (r) {
        return r() > 0.5 ? 'rgba(34, 12, 2, 0.30)' : 'rgba(252, 211, 77, 0.16)';
      });
    });

    // 4. Scorched blackened-iron slag texture (Khorne)
    var scorchedSlag = createTilePattern(doc, ctx, 0x534c4147, 64, function (c, rand, sz) {
      paintWrappedDabs(c, rand, sz, 66, 1.0, 3.6, function (r) {
        var t = r();
        return t < 0.52
          ? 'rgba(7, 2, 3, ' + (0.28 + r() * 0.24).toFixed(2) + ')'
          : t < 0.86
            ? 'rgba(52, 16, 18, ' + (0.20 + r() * 0.16).toFixed(2) + ')'
            : 'rgba(220, 68, 38, ' + (0.06 + r() * 0.08).toFixed(2) + ')';
      });
      paintTiledStreaks(c, rand, sz, 26, 2, 6, 0.35, 2.2, 0.62, function (r) {
        return r() > 0.4 ? 'rgba(5, 1, 2, 0.36)' : 'rgba(217, 152, 60, 0.12)';
      });
    });

    // 5. Pitted corroded verdigris-bronze texture (Nurgle)
    var verdigrisBronze = createTilePattern(doc, ctx, 0x56455244, 64, function (c, rand, sz) {
      paintWrappedDabs(c, rand, sz, 56, 1.0, 4.0, function (r) {
        var t = r();
        return t < 0.34
          ? 'rgba(18, 24, 14, ' + (0.26 + r() * 0.22).toFixed(2) + ')'
          : t < 0.72
            ? 'rgba(59, 87, 72, ' + (0.22 + r() * 0.18).toFixed(2) + ')'
            : 'rgba(98, 158, 124, ' + (0.14 + r() * 0.14).toFixed(2) + ')';
      });
      // Corrosion rust pits
      paintWrappedDabs(c, rand, sz, 18, 0.6, 1.7, function () {
        return 'rgba(14, 12, 6, 0.42)';
      });
      paintTiledStreaks(c, rand, sz, 22, 2, 6, 0.5, 2.2, 0.58, function (r) {
        return r() > 0.48 ? 'rgba(118, 178, 142, 0.18)' : 'rgba(22, 26, 12, 0.32)';
      });
    });

    // 6. Mottled wet olive-ochre/umber organic blight-bark skin-grain (Nurgle vines)
    var blightBark = createTilePattern(doc, ctx, 0x424c4947, 64, function (c, rand, sz) {
      paintWrappedDabs(c, rand, sz, 60, 1.2, 4.2, function (r) {
        var t = r();
        return t < 0.42
          ? 'rgba(18, 22, 9, ' + (0.24 + r() * 0.20).toFixed(2) + ')'
          : t < 0.78
            ? 'rgba(72, 86, 38, ' + (0.18 + r() * 0.18).toFixed(2) + ')'
            : 'rgba(154, 168, 86, ' + (0.10 + r() * 0.12).toFixed(2) + ')';
      });
      paintTiledStreaks(c, rand, sz, 32, 3, 8.5, 0.2, 0.85, 0.65, function (r) {
        return r() > 0.42 ? 'rgba(14, 18, 7, 0.34)' : 'rgba(182, 198, 108, 0.16)';
      });
    });

    // 7. Deep midnight-lapis starlight micro-shimmer (Tzeentch)
    var lapisStarlight = createTilePattern(doc, ctx, 0x4c415049, 64, function (c, rand, sz) {
      paintWrappedDabs(c, rand, sz, 38, 2.0, 6.5, function (r) {
        var t = r();
        return t < 0.48
          ? 'rgba(24, 34, 102, ' + (0.16 + r() * 0.14).toFixed(2) + ')'
          : t < 0.82
            ? 'rgba(56, 189, 248, ' + (0.06 + r() * 0.08).toFixed(2) + ')'
            : 'rgba(168, 85, 247, ' + (0.06 + r() * 0.08).toFixed(2) + ')';
      });
      paintWrappedDabs(c, rand, sz, 24, 0.35, 0.72, function (r) {
        return r() > 0.38 ? 'rgba(224, 242, 254, 0.62)' : 'rgba(253, 224, 71, 0.56)';
      });
    });

    // 8. Chased Thousand-Sons Egyptian gold filigree grain (Tzeentch)
    var chasedEgyptianGold = createTilePattern(doc, ctx, 0x545a454e, 64, function (c, rand, sz) {
      paintTiledStreaks(c, rand, sz, 56, 5, 14, 0.02, 0.16, 0.45, function (r) {
        return r() > 0.42 ? 'rgba(254, 240, 138, 0.20)' : 'rgba(104, 52, 8, 0.24)';
      });
      paintWrappedDabs(c, rand, sz, 24, 0.8, 2.4, function (r) {
        return r() > 0.5 ? 'rgba(253, 224, 71, 0.12)' : 'rgba(82, 42, 6, 0.18)';
      });
    });

    // 9. Burnished satin rose-gold grain (Slaanesh)
    var roseGoldSatin = createTilePattern(doc, ctx, 0x524f5345, 64, function (c, rand, sz) {
      paintTiledStreaks(c, rand, sz, 52, 6, 16, -0.12, 0.20, 0.46, function (r) {
        return r() > 0.45 ? 'rgba(252, 231, 243, 0.20)' : 'rgba(84, 24, 52, 0.22)';
      });
      paintWrappedDabs(c, rand, sz, 26, 1.0, 3.0, function (r) {
        return r() > 0.5 ? 'rgba(244, 184, 212, 0.12)' : 'rgba(64, 18, 40, 0.16)';
      });
    });

    // 10. Deep obsidian-velvet damask sheen (Slaanesh)
    var velvetDamask = createTilePattern(doc, ctx, 0x56454c56, 64, function (c, rand, sz) {
      paintWrappedDabs(c, rand, sz, 44, 1.6, 4.8, function (r) {
        return r() < 0.55
          ? 'rgba(10, 4, 14, ' + (0.20 + r() * 0.16).toFixed(2) + ')'
          : 'rgba(72, 24, 82, ' + (0.14 + r() * 0.14).toFixed(2) + ')';
      });
      paintTiledStreaks(c, rand, sz, 30, 4, 10, 0.78, 0.3, 0.42, function (r) {
        return r() > 0.5 ? 'rgba(226, 168, 188, 0.08)' : 'rgba(12, 4, 16, 0.24)';
      });
    });

    // 11. Brushed Ultramarine ceramite micro-grain (Imperium)
    var ultramarineCeramite = createTilePattern(doc, ctx, 0x554c5452, 64, function (c, rand, sz) {
      paintTiledStreaks(c, rand, sz, 54, 4, 14, 0.14, 0.24, 0.46, function (r) {
        var t = r();
        return t < 0.5
          ? 'rgba(9, 18, 46, ' + (0.20 + r() * 0.16).toFixed(2) + ')'
          : t < 0.86
            ? 'rgba(59, 130, 246, ' + (0.10 + r() * 0.10).toFixed(2) + ')'
            : 'rgba(219, 234, 254, ' + (0.06 + r() * 0.08).toFixed(2) + ')';
      });
      paintWrappedDabs(c, rand, sz, 26, 1.0, 3.0, function (r) {
        return r() > 0.5 ? 'rgba(12, 24, 62, 0.20)' : 'rgba(96, 165, 250, 0.08)';
      });
    });

    // 12. Fibrous aged parchment texture (Imperium Purity Seals)
    var agedParchment = createTilePattern(doc, ctx, 0x50415243, 64, function (c, rand, sz) {
      paintWrappedDabs(c, rand, sz, 34, 1.2, 3.8, function (r) {
        return r() < 0.55
          ? 'rgba(148, 118, 72, ' + (0.10 + r() * 0.12).toFixed(2) + ')'
          : 'rgba(248, 238, 214, ' + (0.10 + r() * 0.10).toFixed(2) + ')';
      });
      paintTiledStreaks(c, rand, sz, 38, 2.5, 7, 0.2, 1.9, 0.42, function (r) {
        return r() > 0.45 ? 'rgba(112, 84, 46, 0.16)' : 'rgba(255, 248, 230, 0.16)';
      });
    });

    var bundle = {
      obsidianIron: obsidianIron,
      burnishedGold: burnishedGold,
      hammeredBrass: hammeredBrass,
      scorchedSlag: scorchedSlag,
      verdigrisBronze: verdigrisBronze,
      blightBark: blightBark,
      lapisStarlight: lapisStarlight,
      chasedEgyptianGold: chasedEgyptianGold,
      roseGoldSatin: roseGoldSatin,
      velvetDamask: velvetDamask,
      ultramarineCeramite: ultramarineCeramite,
      agedParchment: agedParchment,
    };
    if (_materialPatternsCache) _materialPatternsCache.set(ctx, bundle);
    return bundle;
  }

  /* ==========================================================================
   * Shared Photorealistic 3D Sculpting & Organic Geometry Primitives
   * ========================================================================== */

  function tracePoly(ctx, pts) {
    if (!pts || pts.length < 2) return;
    ctx.beginPath?.();
    ctx.moveTo?.(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length; i += 1) {
      ctx.lineTo?.(pts[i].x, pts[i].y);
    }
    ctx.closePath?.();
  }

  function makeLinearGrad(ctx, x0, y0, x1, y1, stops, fallback) {
    if (!isFn(ctx.createLinearGradient)) return fallback;
    var g = ctx.createLinearGradient(x0, y0, x1, y1);
    for (var i = 0; i < stops.length; i += 1) {
      g.addColorStop(stops[i][0], stops[i][1]);
    }
    return g;
  }

  function drawPolygonPlate(ctx, pts, fillStyle, hiCol, shCol, rimW, patOverlay, patAlpha) {
    if (!pts || pts.length < 3) return;
    ctx.save?.();
    // 1. Tight contact AO shadow
    ctx.save?.();
    ctx.translate?.(1.3, 2.0);
    tracePoly(ctx, pts);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.62)';
    ctx.fill?.();
    ctx.restore?.();

    // 2. Sculpted body fill
    tracePoly(ctx, pts);
    ctx.fillStyle = fillStyle;
    ctx.fill?.();

    // 3. Cached procedural material grain overlay
    if (patOverlay) {
      ctx.save?.();
      ctx.globalAlpha = patAlpha !== undefined ? patAlpha : 0.42;
      ctx.fillStyle = patOverlay;
      tracePoly(ctx, pts);
      ctx.fill?.();
      ctx.restore?.();
    }

    // 4. Crisp outer bevel shadow edge
    tracePoly(ctx, pts);
    ctx.lineWidth = rimW || 1.1;
    ctx.lineJoin = 'miter';
    ctx.strokeStyle = shCol;
    ctx.stroke?.();

    // 5. Directional top-left catchlight along upper/left facets
    ctx.beginPath?.();
    ctx.moveTo?.(pts[0].x, pts[0].y);
    var half = Math.max(2, Math.ceil(pts.length * 0.52));
    for (var i = 1; i < half; i += 1) {
      ctx.lineTo?.(pts[i].x, pts[i].y);
    }
    ctx.lineWidth = Math.max(0.7, (rimW || 1.1) * 0.78);
    ctx.strokeStyle = hiCol;
    ctx.stroke?.();
    ctx.restore?.();
  }

  // Countersunk 3D faceted hex-bolt with recessed washer collar (Imperium & Khorne warplate)
  function drawHexBolt3D(ctx, rx, ry, r, intensity, pal) {
    var p = pal || resolveChaosFramePalette(null, null);
    ctx.save?.();
    // Recessed dark washer well
    ctx.beginPath?.();
    ctx.arc?.(rx + 0.35, ry + 0.55, r * 1.38, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(2, 3, 8, 0.88)';
    ctx.fill?.();
    ctx.lineWidth = 0.45;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.stroke?.();

    // Hex bolt body
    var pts = [];
    for (var k = 0; k < 6; k += 1) {
      var a = (k * Math.PI) / 3 - Math.PI / 6;
      pts.push({ x: rx + Math.cos(a) * r, y: ry + Math.sin(a) * r });
    }
    tracePoly(ctx, pts);
    ctx.fillStyle = makeLinearGrad(ctx, rx - r, ry - r, rx + r, ry + r, [
      [0, p.trimHighlight],
      [0.48, p.trimPrimary],
      [1, p.trimDark],
    ], p.trimPrimary);
    ctx.fill?.();

    // Faceted hex crown lines
    ctx.lineWidth = 0.55;
    ctx.strokeStyle = p.trimDark;
    ctx.stroke?.();

    ctx.beginPath?.();
    ctx.moveTo?.(pts[5].x, pts[5].y);
    ctx.lineTo?.(pts[0].x, pts[0].y);
    ctx.lineTo?.(pts[1].x, pts[1].y);
    ctx.lineWidth = 0.6;
    ctx.strokeStyle = 'rgba(' + p.trimHighlightRgb + ', ' + (0.55 + intensity * 0.32).toFixed(2) + ')';
    ctx.stroke?.();

    // Center socket indent
    ctx.beginPath?.();
    ctx.arc?.(rx, ry, Math.max(0.38, r * 0.34), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(10, 8, 6, 0.72)';
    ctx.fill?.();
    ctx.restore?.();
  }

  function drawRivet(ctx, rx, ry, r, intensity, pal, hexMode) {
    if (hexMode) {
      drawHexBolt3D(ctx, rx, ry, r, intensity, pal);
      return;
    }
    var p = pal || resolveChaosFramePalette(null, null);
    ctx.save?.();
    ctx.beginPath?.();
    ctx.arc?.(rx + 0.4, ry + 0.6, r + 0.65, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(3, 2, 5, 0.86)';
    ctx.fill?.();

    ctx.beginPath?.();
    ctx.arc?.(rx, ry, r, 0, Math.PI * 2);
    if (isFn(ctx.createRadialGradient)) {
      var rg = ctx.createRadialGradient(rx - r * 0.36, ry - r * 0.36, 0.1, rx, ry, r);
      rg.addColorStop(0, p.trimHighlight);
      rg.addColorStop(0.5, p.trimPrimary);
      rg.addColorStop(1, p.trimDark);
      ctx.fillStyle = rg;
    } else {
      ctx.fillStyle = p.trimPrimary;
    }
    ctx.fill?.();

    // Top-left dome specular arc
    ctx.strokeStyle = 'rgba(' + p.trimHighlightRgb + ', ' + (0.42 + intensity * 0.36).toFixed(3) + ')';
    ctx.lineWidth = 0.55;
    ctx.beginPath?.();
    ctx.arc?.(rx, ry, r * 0.74, Math.PI * 0.92, Math.PI * 1.65);
    ctx.stroke?.();
    ctx.restore?.();
  }

  function drawStarSparkle(ctx, x, y, r, rot, colorStr, alpha) {
    if (!ctx || alpha <= 0.02 || r <= 0.25) return;
    ctx.save?.();
    ctx.translate?.(x, y);
    ctx.rotate?.(rot || 0);
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.fillStyle = colorStr;
    ctx.beginPath?.();
    ctx.moveTo?.(0, -r * 1.45);
    ctx.quadraticCurveTo?.(r * 0.18, -r * 0.18, r * 1.45, 0);
    ctx.quadraticCurveTo?.(r * 0.18, r * 0.18, 0, r * 1.45);
    ctx.quadraticCurveTo?.(-r * 0.18, r * 0.18, -r * 1.45, 0);
    ctx.quadraticCurveTo?.(-r * 0.18, -r * 0.18, 0, -r * 1.45);
    ctx.closePath?.();
    ctx.fill?.();
    ctx.beginPath?.();
    ctx.arc?.(0, 0, r * 0.36, 0, Math.PI * 2);
    ctx.fill?.();
    ctx.restore?.();
  }

  // Photorealistic glossy wet orbital eye (Tzeentch All-Seeing Eye & Chaos Warp-Eye)
  function drawEyePhotorealistic(ctx, cx, cy, rx, ry, irisCol, glowCol, outerCol, dilateMix, gazeX, gazeY, rimStroke) {
    if (!ctx) return;
    ctx.save?.();
    // Deep recessed orbital cavity shadow
    ctx.fillStyle = 'rgba(4, 3, 12, 0.96)';
    ctx.beginPath?.();
    ctx.ellipse?.(cx, cy + 0.35, rx + 1.4, ry + 1.25, 0, 0, Math.PI * 2);
    ctx.fill?.();

    // Corneal dome radial depth
    if (isFn(ctx.createRadialGradient)) {
      var eg = ctx.createRadialGradient(cx + gazeX * 0.4, cy + gazeY * 0.4, 0.2, cx, cy, rx * 1.1);
      eg.addColorStop(0, glowCol);
      eg.addColorStop(0.42, irisCol);
      eg.addColorStop(0.84, outerCol || 'rgba(18, 12, 42, 0.95)');
      eg.addColorStop(1, 'rgba(4, 3, 12, 0.98)');
      ctx.fillStyle = eg;
    } else {
      ctx.fillStyle = irisCol;
    }
    ctx.beginPath?.();
    ctx.ellipse?.(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill?.();

    // Clipped striated iris fibers + slit pupil + corneal specular highlights
    ctx.save?.();
    if (isFn(ctx.clip)) {
      ctx.beginPath?.();
      ctx.ellipse?.(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.clip?.();
    }
    var px = cx + gazeX * 0.65;
    var py = cy + gazeY * 0.65;
    var fiberCount = rx >= 4.5 ? 18 : 12;
    for (var fi = 0; fi < fiberCount; fi += 1) {
      var ang = (fi / fiberCount) * Math.PI * 2;
      ctx.strokeStyle = fi % 2 === 0 ? 'rgba(255, 255, 255, 0.24)' : 'rgba(6, 5, 18, 0.42)';
      ctx.lineWidth = rx >= 4.5 ? 0.46 : 0.35;
      ctx.beginPath?.();
      ctx.moveTo?.(px + Math.cos(ang) * rx * 0.18, py + Math.sin(ang) * ry * 0.18);
      ctx.lineTo?.(cx + Math.cos(ang) * rx * 0.96, cy + Math.sin(ang) * ry * 0.96);
      ctx.stroke?.();
    }

    // Upper eyelid ambient occlusion shadow
    ctx.fillStyle = 'rgba(4, 3, 12, 0.36)';
    ctx.beginPath?.();
    ctx.ellipse?.(cx, cy - ry * 0.72, rx * 1.04, ry * 0.52, 0, 0, Math.PI * 2);
    ctx.fill?.();

    // Vertical arcane slit pupil with luminous rim
    var slitHalfW = clamp(rx * lerp(0.14, 0.27, dilateMix), 0.5, rx * 0.44);
    var slitHalfH = ry * lerp(0.75, 0.88, dilateMix);
    ctx.strokeStyle = glowCol;
    ctx.lineWidth = 0.68;
    ctx.fillStyle = '#030208';
    ctx.beginPath?.();
    ctx.moveTo?.(px, py - slitHalfH);
    ctx.quadraticCurveTo?.(px + slitHalfW * 1.45, py, px, py + slitHalfH);
    ctx.quadraticCurveTo?.(px - slitHalfW * 1.45, py, px, py - slitHalfH);
    ctx.closePath?.();
    ctx.fill?.();
    ctx.stroke?.();

    // Curved wet corneal crescent reflection + tiny opposite bounce dot
    ctx.strokeStyle = 'rgba(248, 252, 255, 0.88)';
    ctx.lineWidth = Math.max(0.55, rx * 0.14);
    ctx.lineCap = 'round';
    ctx.beginPath?.();
    ctx.ellipse?.(cx, cy, rx * 0.68, ry * 0.64, -0.18, Math.PI * 1.06, Math.PI * 1.48);
    ctx.stroke?.();

    ctx.fillStyle = 'rgba(220, 240, 255, 0.62)';
    ctx.beginPath?.();
    ctx.arc?.(cx + rx * 0.32, cy + ry * 0.26, Math.max(0.38, rx * 0.09), 0, Math.PI * 2);
    ctx.fill?.();
    ctx.restore?.();

    if (rimStroke) {
      ctx.strokeStyle = rimStroke;
      ctx.lineWidth = 0.95;
      ctx.beginPath?.();
      ctx.ellipse?.(cx, cy, rx + 0.5, ry + 0.42, 0, 0, Math.PI * 2);
      ctx.stroke?.();
    }
    ctx.restore?.();
  }

  // Sculpted 2-facet 3D metallic barbed Chaos arrowhead
  function drawChaosArrowHead(ctx, tipX, tipY, ux, uy, length, halfW, fillLit, fillDark, strokeStyle) {
    var px = -uy;
    var py = ux;
    var baseX = tipX - ux * length;
    var baseY = tipY - uy * length;
    var barbX = tipX - ux * (length * 1.26);
    var barbY = tipY - uy * (length * 1.26);
    var neckX = tipX - ux * (length * 0.72);
    var neckY = tipY - uy * (length * 0.72);

    ctx.save?.();
    // Contact shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
    ctx.beginPath?.();
    ctx.moveTo?.(tipX + 0.7, tipY + 1.0);
    ctx.lineTo?.(barbX + px * halfW + 0.7, barbY + py * halfW + 1.0);
    ctx.lineTo?.(neckX + px * (halfW * 0.34) + 0.7, neckY + py * (halfW * 0.34) + 1.0);
    ctx.lineTo?.(baseX + 0.7, baseY + 1.0);
    ctx.lineTo?.(neckX - px * (halfW * 0.34) + 0.7, neckY - py * (halfW * 0.34) + 1.0);
    ctx.lineTo?.(barbX - px * halfW + 0.7, barbY - py * halfW + 1.0);
    ctx.closePath?.();
    ctx.fill?.();

    // Left / lit bevel half
    ctx.beginPath?.();
    ctx.moveTo?.(tipX, tipY);
    ctx.lineTo?.(barbX + px * halfW, barbY + py * halfW);
    ctx.lineTo?.(neckX + px * (halfW * 0.34), neckY + py * (halfW * 0.34));
    ctx.lineTo?.(baseX, baseY);
    ctx.closePath?.();
    ctx.fillStyle = fillLit;
    ctx.fill?.();

    // Right / shaded bevel half
    ctx.beginPath?.();
    ctx.moveTo?.(tipX, tipY);
    ctx.lineTo?.(baseX, baseY);
    ctx.lineTo?.(neckX - px * (halfW * 0.34), neckY - py * (halfW * 0.34));
    ctx.lineTo?.(barbX - px * halfW, barbY - py * halfW);
    ctx.closePath?.();
    ctx.fillStyle = fillDark || fillLit;
    ctx.fill?.();

    if (strokeStyle) {
      ctx.beginPath?.();
      ctx.moveTo?.(tipX, tipY);
      ctx.lineTo?.(barbX + px * halfW, barbY + py * halfW);
      ctx.lineTo?.(neckX + px * (halfW * 0.34), neckY + py * (halfW * 0.34));
      ctx.lineTo?.(baseX, baseY);
      ctx.lineTo?.(neckX - px * (halfW * 0.34), neckY - py * (halfW * 0.34));
      ctx.lineTo?.(barbX - px * halfW, barbY - py * halfW);
      ctx.closePath?.();
      ctx.lineWidth = 0.65;
      ctx.strokeStyle = strokeStyle;
      ctx.stroke?.();
    }
    ctx.restore?.();
  }

  // Grimdark sculpted miniature brass skull boss (modeled cranium, brow ridge, zygomatic cheeks, dark sockets & clenched teeth)
  function drawMiniBrassSkull(ctx, sx, sy, scale, pal, brassPat) {
    ctx.save?.();
    ctx.translate?.(sx, sy);
    ctx.scale?.(scale, scale);

    // Cast shadow
    ctx.beginPath?.();
    ctx.arc?.(0.6, 1.0, 5.1, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(2, 0, 1, 0.76)';
    ctx.fill?.();

    // Anatomical cranium + flared zygomatic cheekbones + tapered jaw
    function traceSkull() {
      ctx.beginPath?.();
      ctx.moveTo?.(-3.7, -0.4);
      ctx.bezierCurveTo?.(-4.2, -3.5, -2.4, -5.0, 0, -5.0);
      ctx.bezierCurveTo?.(2.4, -5.0, 4.2, -3.5, 3.7, -0.4);
      ctx.lineTo?.(4.1, 1.2);
      ctx.lineTo?.(2.7, 2.3);
      ctx.lineTo?.(2.2, 4.4);
      ctx.lineTo?.(-2.2, 4.4);
      ctx.lineTo?.(-2.7, 2.3);
      ctx.lineTo?.(-4.1, 1.2);
      ctx.closePath?.();
    }
    traceSkull();
    ctx.fillStyle = makeLinearGrad(ctx, -3.8, -5.0, 3.8, 4.5, [
      [0, pal.trimHighlight],
      [0.42, pal.trimPrimary],
      [0.80, pal.trimSecondary],
      [1, pal.trimDark],
    ], pal.trimPrimary);
    ctx.fill?.();
    if (brassPat) {
      ctx.save?.();
      ctx.globalAlpha = 0.34;
      ctx.fillStyle = brassPat;
      traceSkull();
      ctx.fill?.();
      ctx.restore?.();
    }
    ctx.lineWidth = 0.65;
    ctx.strokeStyle = '#2A0F02';
    ctx.stroke?.();

    // Sculpted temporal ridge & brow shadow
    ctx.strokeStyle = 'rgba(42, 14, 4, 0.72)';
    ctx.lineWidth = 0.75;
    ctx.beginPath?.();
    ctx.moveTo?.(-3.1, -1.2);
    ctx.quadraticCurveTo?.(-1.5, -2.0, 0, -1.2);
    ctx.quadraticCurveTo?.(1.5, -2.0, 3.1, -1.2);
    ctx.stroke?.();

    // Deep angular orbital sockets (NOT cartoon circles!)
    for (var es = -1; es <= 1; es += 2) {
      ctx.fillStyle = '#110204';
      ctx.beginPath?.();
      ctx.moveTo?.(es * 0.55, -0.45);
      ctx.lineTo?.(es * 2.55, -0.95);
      ctx.lineTo?.(es * 2.85, 0.55);
      ctx.lineTo?.(es * 1.15, 0.95);
      ctx.closePath?.();
      ctx.fill?.();
      // Faint recessed crimson ember gleam inside deep socket
      ctx.fillStyle = 'rgba(220, 38, 38, 0.42)';
      ctx.beginPath?.();
      ctx.arc?.(es * 1.65, 0.05, 0.36, 0, Math.PI * 2);
      ctx.fill?.();
    }

    // Inverted heart nasal cavity
    ctx.fillStyle = '#140305';
    ctx.beginPath?.();
    ctx.moveTo?.(0, 0.65);
    ctx.lineTo?.(0.7, 2.05);
    ctx.lineTo?.(0, 1.85);
    ctx.lineTo?.(-0.7, 2.05);
    ctx.closePath?.();
    ctx.fill?.();

    // Clenched maxilla teeth notches
    ctx.fillStyle = '#1B0705';
    ctx.fillRect?.(-1.85, 2.9, 3.7, 0.85);
    ctx.strokeStyle = pal.trimHighlight;
    ctx.lineWidth = 0.45;
    for (var tx = -1.2; tx <= 1.2; tx += 0.8) {
      ctx.beginPath?.();
      ctx.moveTo?.(tx, 2.65);
      ctx.lineTo?.(tx, 4.05);
      ctx.stroke?.();
    }

    // Top-left cranium dome & cheekbone specular highlight
    ctx.strokeStyle = 'rgba(255, 246, 204, 0.65)';
    ctx.lineWidth = 0.62;
    ctx.beginPath?.();
    ctx.arc?.(-0.4, -2.5, 2.2, Math.PI * 0.95, Math.PI * 1.55);
    ctx.stroke?.();
    ctx.restore?.();
  }

  // Heavy 3D cylindrical twisted forged-iron chain link with furnace bounce (Khorne)
  function drawChainLink(ctx, cx, cy, angle, rx, ry, thick, isFlat, pal, emberMix) {
    ctx.save?.();
    ctx.translate?.(cx, cy);
    ctx.rotate?.(angle);
    var emA = clamp(0.14 + 0.28 * (emberMix || 0.4), 0.08, 0.44);
    if (isFlat) {
      // Cast wall shadow
      ctx.beginPath?.();
      ctx.ellipse?.(0.9, 1.2, rx, ry, 0, 0, Math.PI * 2);
      ctx.lineWidth = thick + 1.5;
      ctx.strokeStyle = 'rgba(3, 1, 2, 0.78)';
      ctx.stroke?.();

      // Cylindrical forged dark-iron body
      ctx.beginPath?.();
      ctx.ellipse?.(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.lineWidth = thick;
      ctx.strokeStyle = makeLinearGrad(ctx, -rx, -ry, rx, ry, [
        [0, '#786660'],
        [0.34, '#3B2B2B'],
        [0.72, '#1A1012'],
        [1, '#080405'],
      ], '#2A1B1D');
      ctx.stroke?.();

      // Inner dark soot crevice
      ctx.beginPath?.();
      ctx.ellipse?.(0, 0, Math.max(0.8, rx - thick * 0.48), Math.max(1.2, ry - thick * 0.48), 0, 0, Math.PI * 2);
      ctx.lineWidth = 0.7;
      ctx.strokeStyle = 'rgba(4, 1, 2, 0.88)';
      ctx.stroke?.();

      // Top-left steel specular catchlight + molten furnace rim bounce
      ctx.beginPath?.();
      ctx.ellipse?.(0, 0, rx, ry, 0, Math.PI * 0.92, Math.PI * 1.64);
      ctx.lineWidth = Math.max(0.65, thick * 0.34);
      ctx.strokeStyle = 'rgba(232, 212, 188, 0.62)';
      ctx.stroke?.();

      ctx.beginPath?.();
      ctx.ellipse?.(0, 0, rx, ry, 0, Math.PI * 0.06, Math.PI * 0.56);
      ctx.lineWidth = 0.6;
      ctx.strokeStyle = 'rgba(249, 115, 22, ' + emA.toFixed(2) + ')';
      ctx.stroke?.();
    } else {
      // Edge-on interlocking forged link bar
      ctx.fillStyle = 'rgba(3, 1, 2, 0.74)';
      ctx.beginPath?.();
      traceRoundedRect(ctx, -thick * 0.65 + 0.8, -ry + 0.9, thick * 1.35, ry * 2, thick * 0.55);
      ctx.fill?.();

      ctx.fillStyle = makeLinearGrad(ctx, -thick, 0, thick, 0, [
        [0, '#8A7870'],
        [0.45, '#3A2829'],
        [1, '#0D0608'],
      ], '#3A2829');
      ctx.beginPath?.();
      traceRoundedRect(ctx, -thick * 0.65, -ry, thick * 1.35, ry * 2, thick * 0.55);
      ctx.fill?.();
      ctx.lineWidth = 0.65;
      ctx.strokeStyle = 'rgba(6, 3, 4, 0.88)';
      ctx.stroke?.();

      // Left shoulder specular line
      ctx.strokeStyle = 'rgba(232, 214, 192, 0.48)';
      ctx.lineWidth = 0.58;
      ctx.beginPath?.();
      ctx.moveTo?.(-thick * 0.32, -ry * 0.72);
      ctx.lineTo?.(-thick * 0.32, ry * 0.72);
      ctx.stroke?.();
    }
    ctx.restore?.();
  }

  // Beer-Lambert realistic dark arterial oxblood droplet (Khorne) or viscous olive-amber ichor bead (Nurgle)
  function drawViscousDrop(ctx, dx, dy, r, swell, isIchor, pal) {
    var rad = r * (0.88 + 0.18 * swell);
    var len = rad * (1.92 + 0.42 * swell);
    ctx.save?.();
    // Cast shadow
    ctx.beginPath?.();
    ctx.ellipse?.(dx + 0.65, dy + len * 0.48, rad * 0.96, len * 0.55, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.62)';
    ctx.fill?.();

    // Concave meniscus teardrop silhouette
    ctx.beginPath?.();
    ctx.moveTo?.(dx, dy);
    ctx.bezierCurveTo?.(dx + rad * 0.42, dy + len * 0.32, dx + rad * 1.05, dy + len * 0.72, dx, dy + len);
    ctx.bezierCurveTo?.(dx - rad * 1.05, dy + len * 0.72, dx - rad * 0.42, dy + len * 0.32, dx, dy);
    ctx.closePath?.();

    if (isFn(ctx.createRadialGradient)) {
      var rg = ctx.createRadialGradient(dx - rad * 0.28, dy + len * 0.64, 0.1, dx, dy + len * 0.68, rad * 1.2);
      if (isIchor) {
        rg.addColorStop(0, '#A3AC44');
        rg.addColorStop(0.48, pal.ichorColor);
        rg.addColorStop(1, '#141706');
      } else {
        rg.addColorStop(0, pal.oxbloodMid);
        rg.addColorStop(0.52, pal.oxbloodDark);
        rg.addColorStop(1, '#0C0102');
      }
      ctx.fillStyle = rg;
    } else {
      ctx.fillStyle = isIchor ? pal.ichorColor : pal.oxbloodDark;
    }
    ctx.fill?.();

    ctx.lineWidth = 0.45;
    ctx.strokeStyle = isIchor ? 'rgba(20, 24, 8, 0.85)' : 'rgba(18, 2, 4, 0.88)';
    ctx.stroke?.();

    // Sharp wet meniscus crescent highlight + secondary refraction dot
    ctx.beginPath?.();
    ctx.arc?.(dx - rad * 0.28, dy + len * 0.64, Math.max(0.55, rad * 0.24), 0, Math.PI * 2);
    ctx.fillStyle = isIchor ? 'rgba(232, 238, 174, 0.78)' : 'rgba(255, 212, 212, 0.72)';
    ctx.fill?.();

    ctx.beginPath?.();
    ctx.arc?.(dx + rad * 0.18, dy + len * 0.80, Math.max(0.32, rad * 0.12), 0, Math.PI * 2);
    ctx.fillStyle = isIchor ? 'rgba(210, 224, 140, 0.52)' : 'rgba(220, 120, 120, 0.45)';
    ctx.fill?.();
    ctx.restore?.();
  }

  // Centripetal C2 Catmull-Rom evaluation (alpha = 0.5) for kink-free organic gnarled vines
  function evalCentripetalCatmullRom(p0, p1, p2, p3, s) {
    var d01 = Math.max(0.001, Math.pow(Math.hypot(p1.x - p0.x, p1.y - p0.y), 0.5));
    var d12 = Math.max(0.001, Math.pow(Math.hypot(p2.x - p1.x, p2.y - p1.y), 0.5));
    var d23 = Math.max(0.001, Math.pow(Math.hypot(p3.x - p2.x, p3.y - p2.y), 0.5));
    var t0 = 0;
    var t1 = t0 + d01;
    var t2 = t1 + d12;
    var t3 = t2 + d23;
    var t = lerp(t1, t2, s);
    var A1x = ((t1 - t) / (t1 - t0)) * p0.x + ((t - t0) / (t1 - t0)) * p1.x;
    var A1y = ((t1 - t) / (t1 - t0)) * p0.y + ((t - t0) / (t1 - t0)) * p1.y;
    var A2x = ((t2 - t) / (t2 - t1)) * p1.x + ((t - t1) / (t2 - t1)) * p2.x;
    var A2y = ((t2 - t) / (t2 - t1)) * p1.y + ((t - t1) / (t2 - t1)) * p2.y;
    var A3x = ((t3 - t) / (t3 - t2)) * p2.x + ((t - t2) / (t3 - t2)) * p3.x;
    var A3y = ((t3 - t) / (t3 - t2)) * p2.y + ((t - t2) / (t3 - t2)) * p3.y;
    var B1x = ((t2 - t) / (t2 - t0)) * A1x + ((t - t0) / (t2 - t0)) * A2x;
    var B1y = ((t2 - t) / (t2 - t0)) * A1y + ((t - t0) / (t2 - t0)) * A2y;
    var B2x = ((t3 - t) / (t3 - t1)) * A2x + ((t - t1) / (t3 - t1)) * A3x;
    var B2y = ((t3 - t) / (t3 - t1)) * A2y + ((t - t1) / (t3 - t1)) * A3y;
    return {
      x: ((t2 - t) / (t2 - t1)) * B1x + ((t - t1) / (t2 - t1)) * B2x,
      y: ((t2 - t) / (t2 - t1)) * B1y + ((t - t1) / (t2 - t1)) * B2y,
    };
  }

  function sampleCentripetalVine80(ctrlPts, rStart, rEnd, knotsSeed, stationCount) {
    var totalStations = stationCount || 80;
    var raw = [];
    var spanCount = Math.max(1, ctrlPts.length - 1);
    for (var s = 0; s < totalStations; s += 1) {
      var uGlobal = s / Math.max(1, totalStations - 1);
      var fIdx = uGlobal * spanCount;
      var segIdx = Math.min(spanCount - 1, Math.floor(fIdx));
      var localT = fIdx - segIdx;
      var p0 = ctrlPts[Math.max(0, segIdx - 1)];
      var p1 = ctrlPts[segIdx];
      var p2 = ctrlPts[segIdx + 1];
      var p3 = ctrlPts[Math.min(ctrlPts.length - 1, segIdx + 2)];
      raw.push(evalCentripetalCatmullRom(p0, p1, p2, p3, localT));
    }

    var stations = [];
    for (var i = 0; i < totalStations; i += 1) {
      var prev = raw[Math.max(0, i - 1)];
      var next = raw[Math.min(totalStations - 1, i + 1)];
      var dx = next.x - prev.x;
      var dy = next.y - prev.y;
      var len = Math.max(0.001, Math.hypot(dx, dy));
      var nx = -dy / len;
      var ny = dx / len;
      var u = i / Math.max(1, totalStations - 1);
      // Irregular organic gnarled knot modulation
      var burl =
        1 +
        0.16 * Math.sin(u * Math.PI * 7 + knotsSeed) +
        0.10 * Math.cos(u * Math.PI * 13 + knotsSeed * 1.7);
      var rad = Math.max(0.35, lerp(rStart, rEnd, u) * burl);
      stations.push({
        u: u,
        x: raw[i].x,
        y: raw[i].y,
        nx: nx,
        ny: ny,
        rad: rad,
        lx: raw[i].x + nx * rad,
        ly: raw[i].y + ny * rad,
        rx: raw[i].x - nx * rad,
        ry: raw[i].y - ny * rad,
      });
    }
    return stations;
  }

  // Two-pass depth-weaving C2 organic gnarled blight-vine (Nurgle)
  function drawBlightVineWeavePass(ctx, doc, ctrlPts, rStart, rEnd, knotsSeed, depthFreq, depthPhase, passNum, pal, patterns, addThorns, stationCount) {
    if (!ctrlPts || ctrlPts.length < 3) return;
    var stations = sampleCentripetalVine80(ctrlPts, rStart, rEnd, knotsSeed || 0.7, stationCount || 80);
    var n = stations.length;
    var barkPat = patterns ? patterns.blightBark : null;

    // Partition continuous spans matching passNum (pass 1 = under-rail z < 0; pass 2 = over-rail z >= 0)
    var spans = [];
    var curSpan = null;
    for (var i = 0; i < n; i += 1) {
      var z = depthFreq === 0 ? 1 : Math.sin(stations[i].u * depthFreq + depthPhase);
      var inPass = passNum === 1 ? z < 0.14 : z >= -0.14;
      if (inPass) {
        if (!curSpan) curSpan = [];
        curSpan.push(stations[i]);
      } else if (curSpan) {
        if (curSpan.length >= 2) spans.push(curSpan);
        curSpan = null;
      }
    }
    if (curSpan && curSpan.length >= 2) spans.push(curSpan);

    for (var si = 0; si < spans.length; si += 1) {
      var sp = spans[si];
      var m = sp.length;
      var poly = [];
      for (var a = 0; a < m; a += 1) poly.push({ x: sp[a].lx, y: sp[a].ly });
      for (var b = m - 1; b >= 0; b -= 1) poly.push({ x: sp[b].rx, y: sp[b].ry });

      ctx.save?.();
      // Grounding cast contact shadow onto chassis/rail (stronger on Pass 2 over-rail)
      ctx.save?.();
      ctx.translate?.(passNum === 2 ? 1.5 : 0.9, passNum === 2 ? 2.1 : 1.3);
      tracePoly(ctx, poly);
      ctx.fillStyle = passNum === 2 ? 'rgba(3, 5, 2, 0.68)' : 'rgba(3, 5, 2, 0.44)';
      ctx.fill?.();
      ctx.restore?.();

      // Base organic olive-umber body
      tracePoly(ctx, poly);
      ctx.fillStyle = makeLinearGrad(ctx, sp[0].x, sp[0].y - rStart, sp[m - 1].x, sp[m - 1].y + rStart, [
        [0, passNum === 2 ? '#6E7A3E' : '#3C4722'],
        [0.45, pal.vineBase],
        [1, '#14190A'],
      ], pal.vineBase);
      ctx.fill?.();

      // Cached mottled wet-bark/plague-flesh skin-grain pattern
      if (barkPat) {
        ctx.save?.();
        ctx.globalAlpha = passNum === 2 ? 0.56 : 0.42;
        ctx.fillStyle = barkPat;
        tracePoly(ctx, poly);
        ctx.fill?.();
        ctx.restore?.();
      }

      // Cylindrical dark shadow edge
      tracePoly(ctx, poly);
      ctx.lineWidth = 0.72;
      ctx.strokeStyle = 'rgba(12, 16, 6, 0.88)';
      ctx.stroke?.();

      // Wet damp olive specular spine ridge (brighter on Pass 2 over-rail!)
      if (passNum === 2) {
        ctx.beginPath?.();
        for (var k = 0; k < m; k += 1) {
          var hx = lerp(sp[k].x, sp[k].lx, 0.44);
          var hy = lerp(sp[k].y, sp[k].ly, 0.44);
          if (k === 0) ctx.moveTo?.(hx, hy);
          else ctx.lineTo?.(hx, hy);
        }
        ctx.lineWidth = Math.max(0.52, rStart * 0.22);
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(182, 198, 114, 0.56)';
        ctx.stroke?.();

        // Tiny curved organic thorns along bends
        if (addThorns) {
          for (var ti = 9; ti < m - 8; ti += 15) {
            var st = sp[ti];
            var sideSign = (ti % 2 === 0 ? 1 : -1);
            var baseX = st.x + st.nx * sideSign * st.rad * 0.82;
            var baseY = st.y + st.ny * sideSign * st.rad * 0.82;
            var tipX = baseX + st.nx * sideSign * (2.6 + st.rad * 0.7);
            var tipY = baseY + st.ny * sideSign * (2.6 + st.rad * 0.7) - 1.2;
            ctx.beginPath?.();
            ctx.moveTo?.(baseX - st.ny * 0.9, baseY + st.nx * 0.9);
            ctx.quadraticCurveTo?.(baseX + st.nx * sideSign * 1.4, baseY + st.ny * sideSign * 1.4, tipX, tipY);
            ctx.quadraticCurveTo?.(baseX + st.ny * 0.7, baseY - st.nx * 0.7, baseX + st.ny * 0.9, baseY - st.nx * 0.9);
            ctx.closePath?.();
            ctx.fillStyle = '#333C1D';
            ctx.fill?.();
            ctx.lineWidth = 0.45;
            ctx.strokeStyle = 'rgba(174, 188, 108, 0.55)';
            ctx.stroke?.();
          }
        }
      }
      ctx.restore?.();
    }
  }

  function drawBlightVine(ctx, doc, ctrlPts, rStart, rEnd, pal, patterns) {
    drawBlightVineWeavePass(ctx, doc, ctrlPts, rStart, rEnd, 0.9, 0, 0, 2, pal, patterns, true);
  }

  // Clustered swollen organic plague pustules (Nurgle)
  function drawPlaguePustuleCluster(ctx, cx, cy, scale, pulse, pal) {
    var nodes = [
      { ox: 0, oy: 0, r: 2.3 },
      { ox: 2.8, oy: 1.4, r: 1.75 },
      { ox: -2.2, oy: 2.0, r: 1.55 },
      { ox: 1.2, oy: -2.3, r: 1.35 },
    ];
    ctx.save?.();
    ctx.translate?.(cx, cy);
    ctx.scale?.(scale, scale);
    for (var i = 0; i < nodes.length; i += 1) {
      var nd = nodes[i];
      var r = nd.r * (0.94 + 0.08 * Math.sin((pulse || 0) + i * 1.3));
      // Inflamed dark corrosion crater collar
      ctx.beginPath?.();
      ctx.arc?.(nd.ox, nd.oy, r + 0.75, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(18, 22, 10, 0.85)';
      ctx.fill?.();

      // Swollen translucent yellowish-olive pustule dome
      ctx.beginPath?.();
      ctx.arc?.(nd.ox, nd.oy, r, 0, Math.PI * 2);
      if (isFn(ctx.createRadialGradient)) {
        var pg = ctx.createRadialGradient(nd.ox - r * 0.3, nd.oy - r * 0.3, 0.1, nd.ox, nd.oy, r);
        pg.addColorStop(0, '#D9E57A');
        pg.addColorStop(0.52, '#7D8B3A');
        pg.addColorStop(1, '#262C12');
        ctx.fillStyle = pg;
      } else {
        ctx.fillStyle = pal.vineHighlight;
      }
      ctx.fill?.();

      // Wet pinpoint highlight
      ctx.beginPath?.();
      ctx.arc?.(nd.ox - r * 0.32, nd.oy - r * 0.32, Math.max(0.35, r * 0.24), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(246, 254, 198, 0.78)';
      ctx.fill?.();
    }
    ctx.restore?.();
  }

  // Photorealistic Multi-Facet Cut Amethyst Gemstone with Clawed Rose-Gold Prongs & Internal Caustics (Slaanesh)
  function drawFacetedGem(ctx, gx, gy, rx, ry, angle, pal, glintAlpha) {
    ctx.save?.();
    ctx.translate?.(gx, gy);
    ctx.rotate?.(angle);

    // 1. Cast shadow + rose-gold bezel base
    ctx.beginPath?.();
    ctx.moveTo?.(0.6, -ry - 2.2);
    ctx.lineTo?.(rx + 2.4, 0.7);
    ctx.lineTo?.(0.6, ry + 2.4);
    ctx.lineTo?.(-rx - 2.0, 0.7);
    ctx.closePath?.();
    ctx.fillStyle = 'rgba(4, 1, 6, 0.68)';
    ctx.fill?.();

    ctx.beginPath?.();
    ctx.moveTo?.(0, -ry - 1.7);
    ctx.lineTo?.(rx + 1.7, 0);
    ctx.lineTo?.(0, ry + 1.7);
    ctx.lineTo?.(-rx - 1.7, 0);
    ctx.closePath?.();
    ctx.fillStyle = makeLinearGrad(ctx, -rx, -ry, rx, ry, [
      [0, pal.trimHighlight],
      [0.45, pal.trimPrimary],
      [1, pal.trimDark],
    ], pal.trimPrimary);
    ctx.fill?.();

    // 2. Pavilion & body depth gradient
    ctx.beginPath?.();
    ctx.moveTo?.(0, -ry);
    ctx.lineTo?.(rx, 0);
    ctx.lineTo?.(0, ry);
    ctx.lineTo?.(-rx, 0);
    ctx.closePath?.();
    ctx.fillStyle = makeLinearGrad(ctx, -rx * 0.85, -ry * 0.85, rx * 0.85, ry * 0.85, [
      [0, pal.gemDark],
      [0.36, '#6B138E'],
      [0.72, pal.gemPrimary],
      [1, pal.glowSecondary],
    ], pal.gemPrimary);
    ctx.fill?.();

    // 3. Asymmetric crown & pavilion kite facets for jewel refraction
    var irx = rx * 0.48;
    var iry = ry * 0.48;
    var facetQuads = [
      { pts: [{ x: 0, y: -ry }, { x: rx, y: 0 }, { x: irx, y: 0 }, { x: 0, y: -iry }], col: 'rgba(245, 208, 254, 0.28)' },
      { pts: [{ x: rx, y: 0 }, { x: 0, y: ry }, { x: 0, y: iry }, { x: irx, y: 0 }], col: 'rgba(244, 114, 182, 0.44)' },
      { pts: [{ x: 0, y: ry }, { x: -rx, y: 0 }, { x: -irx, y: 0 }, { x: 0, y: iry }], col: 'rgba(59, 7, 100, 0.52)' },
      { pts: [{ x: -rx, y: 0 }, { x: 0, y: -ry }, { x: 0, y: -iry }, { x: -irx, y: 0 }], col: 'rgba(192, 38, 211, 0.34)' },
    ];
    for (var fq = 0; fq < facetQuads.length; fq += 1) {
      tracePoly(ctx, facetQuads[fq].pts);
      ctx.fillStyle = facetQuads[fq].col;
      ctx.fill?.();
    }

    // Inner glowing caustic reflection arc on lower-right pavilion
    ctx.beginPath?.();
    ctx.ellipse?.(rx * 0.16, ry * 0.18, rx * 0.38, ry * 0.32, 0.25, 0, Math.PI * 0.9);
    ctx.strokeStyle = 'rgba(253, 180, 240, 0.65)';
    ctx.lineWidth = Math.max(0.55, rx * 0.12);
    ctx.stroke?.();

    // Inner table facet
    ctx.beginPath?.();
    ctx.moveTo?.(0, -iry);
    ctx.lineTo?.(irx, 0);
    ctx.lineTo?.(0, iry);
    ctx.lineTo?.(-irx, 0);
    ctx.closePath?.();
    ctx.fillStyle = 'rgba(250, 224, 255, 0.24)';
    ctx.fill?.();
    ctx.lineWidth = 0.52;
    ctx.strokeStyle = 'rgba(255, 242, 255, 0.62)';
    ctx.stroke?.();

    // Crisp crown facet ridge lines
    ctx.beginPath?.();
    ctx.moveTo?.(0, -ry);
    ctx.lineTo?.(0, -iry);
    ctx.moveTo?.(rx, 0);
    ctx.lineTo?.(irx, 0);
    ctx.moveTo?.(0, ry);
    ctx.lineTo?.(0, iry);
    ctx.moveTo?.(-rx, 0);
    ctx.lineTo?.(-irx, 0);
    ctx.strokeStyle = 'rgba(255, 224, 252, 0.48)';
    ctx.stroke?.();

    // 4 sculpted rose-gold prong claws gripping the bezel corners
    var claws = [
      { x: 0, y: -ry - 0.5 },
      { x: rx + 0.5, y: 0 },
      { x: 0, y: ry + 0.5 },
      { x: -rx - 0.5, y: 0 },
    ];
    for (var ci = 0; ci < claws.length; ci += 1) {
      ctx.beginPath?.();
      ctx.arc?.(claws[ci].x, claws[ci].y, 0.85, 0, Math.PI * 2);
      ctx.fillStyle = pal.trimHighlight;
      ctx.fill?.();
    }

    // Pinpoint specular flash + 4-point diamond star sparkle
    ctx.beginPath?.();
    ctx.arc?.(-rx * 0.22, -ry * 0.22, Math.max(0.68, rx * 0.16), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 252, 255, 0.94)';
    ctx.fill?.();

    if (glintAlpha > 0.08) {
      drawStarSparkle(ctx, -rx * 0.22, -ry * 0.22, rx * 0.95 + 1.8, 0.2, 'rgba(255, 245, 255, 0.95)', glintAlpha);
    }
    ctx.restore?.();
  }

  // Photorealistic Crimped Red-Wax Purity Seal + Fibrous Aged Parchment Litany Ribbons (Imperium)
  function drawPuritySeal(ctx, sx, sy, sideDir, ribbonPhase, scale, pal, patterns) {
    var parchPat = patterns ? patterns.agedParchment : null;
    ctx.save?.();
    ctx.translate?.(sx, sy);
    ctx.scale?.(scale, scale);

    // 1. Twin aged fibrous parchment litany ribbons trailing cleanly along outer flank
    for (var rIdx = 0; rIdx < 2; rIdx += 1) {
      var angleBase = rIdx === 0 ? Math.PI * 0.55 : Math.PI * 0.67;
      var len = rIdx === 0 ? 28 : 23;
      var ribW = rIdx === 0 ? 5.2 : 4.4;
      var ptsL = [];
      var ptsR = [];
      var spine = [];
      var segs = 8;
      for (var i = 0; i <= segs; i += 1) {
        var u = i / segs;
        var wave = Math.sin(ribbonPhase + u * 3.9 + rIdx * 1.35) * (1.2 + u * 2.5) * u;
        var baseAng = angleBase + (sideDir < 0 ? 0.13 : -0.13);
        var px = sideDir * Math.cos(baseAng) * (len * u) + wave * 0.82;
        var py = Math.sin(baseAng) * (len * u) + wave * 0.26;
        spine.push({ x: px, y: py });
      }
      for (var j = 0; j < spine.length; j += 1) {
        var prev = spine[Math.max(0, j - 1)];
        var next = spine[Math.min(spine.length - 1, j + 1)];
        var dx = next.x - prev.x;
        var dy = next.y - prev.y;
        var l = Math.max(0.001, Math.hypot(dx, dy));
        var nx = -dy / l;
        var ny = dx / l;
        var half = ribW * 0.5 * (1 - 0.1 * (j / segs));
        ptsL.push({ x: spine[j].x + nx * half, y: spine[j].y + ny * half });
        ptsR.push({ x: spine[j].x - nx * half, y: spine[j].y - ny * half });
      }
      var tip = spine[spine.length - 1];
      var prevTip = spine[spine.length - 2];
      var tdx = tip.x - prevTip.x;
      var tdy = tip.y - prevTip.y;
      var tlen = Math.max(0.001, Math.hypot(tdx, tdy));
      var notchPt = { x: tip.x - (tdx / tlen) * 3.1, y: tip.y - (tdy / tlen) * 3.1 };

      var poly = ptsL.concat([notchPt], ptsR.reverse());
      // Ribbon cast shadow
      ctx.save?.();
      ctx.translate?.(1.1, 1.6);
      tracePoly(ctx, poly);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.54)';
      ctx.fill?.();
      ctx.restore?.();

      // Aged fibrous parchment gradient + grain
      tracePoly(ctx, poly);
      ctx.fillStyle = makeLinearGrad(ctx, 0, 0, tip.x, tip.y, [
        [0, pal.parchmentLight],
        [0.45, '#DBC8A2'],
        [0.78, '#C8B085'],
        [1, pal.parchmentDark],
      ], pal.parchmentLight);
      ctx.fill?.();

      if (parchPat) {
        ctx.save?.();
        ctx.globalAlpha = 0.44;
        ctx.fillStyle = parchPat;
        tracePoly(ctx, poly);
        ctx.fill?.();
        ctx.restore?.();
      }

      // Highlight curl edge & dark sepia border
      tracePoly(ctx, poly);
      ctx.lineWidth = 0.62;
      ctx.strokeStyle = 'rgba(68, 48, 24, 0.78)';
      ctx.stroke?.();

      // High-Gothic micro-script ink lines + red rubrication drop mark
      for (var li = 1; li < spine.length - 1; li += 1) {
        var lp = spine[li];
        ctx.beginPath?.();
        ctx.moveTo?.(lp.x - 1.4, lp.y - 0.35);
        ctx.lineTo?.(lp.x + 1.4, lp.y + 0.35);
        ctx.lineWidth = 0.55;
        ctx.strokeStyle = li === 1 ? 'rgba(139, 21, 30, 0.78)' : 'rgba(58, 38, 20, 0.62)';
        ctx.stroke?.();
      }
    }

    // 2. Irregular Hand-Crimped Crimson Wax Seal Medallion
    ctx.beginPath?.();
    ctx.arc?.(0.85, 1.25, 6.7, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.68)';
    ctx.fill?.();

    ctx.beginPath?.();
    var lobes = 16;
    for (var k = 0; k < lobes * 2; k += 1) {
      var a = (k * Math.PI) / lobes;
      var jitter = (hash01(k * 2.13 + 0.5) - 0.5) * 0.55;
      var rad = (k % 2 === 0 ? 6.45 : 5.55) + jitter;
      var wx = Math.cos(a) * rad;
      var wy = Math.sin(a) * rad;
      if (k === 0) ctx.moveTo?.(wx, wy);
      else ctx.lineTo?.(wx, wy);
    }
    ctx.closePath?.();
    if (isFn(ctx.createRadialGradient)) {
      var wg = ctx.createRadialGradient(-1.9, -1.9, 0.4, 0, 0, 6.5);
      wg.addColorStop(0, '#CA2532');
      wg.addColorStop(0.5, pal.waxSealColor);
      wg.addColorStop(1, pal.waxSealDark);
      ctx.fillStyle = wg;
    } else {
      ctx.fillStyle = pal.waxSealColor;
    }
    ctx.fill?.();
    ctx.lineWidth = 0.68;
    ctx.strokeStyle = '#310408';
    ctx.stroke?.();

    // Glossy melted-wax rim catchlight
    ctx.beginPath?.();
    ctx.arc?.(0, 0, 5.1, Math.PI * 0.92, Math.PI * 1.56);
    ctx.lineWidth = 0.65;
    ctx.strokeStyle = 'rgba(255, 204, 208, 0.52)';
    ctx.stroke?.();

    // Deep circular stamp ring
    ctx.beginPath?.();
    ctx.arc?.(0, 0, 3.8, 0, Math.PI * 2);
    ctx.lineWidth = 0.78;
    ctx.strokeStyle = 'rgba(42, 4, 8, 0.78)';
    ctx.stroke?.();

    // Embossed golden micro-skull relief in wax center
    ctx.beginPath?.();
    ctx.arc?.(0, -0.35, 1.5, 0, Math.PI * 2);
    ctx.fillStyle = pal.trimHighlight;
    ctx.fill?.();
    ctx.fillRect?.(-0.85, 0.75, 1.7, 1.15);
    ctx.fillStyle = '#38050A';
    ctx.beginPath?.();
    ctx.arc?.(-0.55, -0.25, 0.36, 0, Math.PI * 2);
    ctx.arc?.(0.55, -0.25, 0.36, 0, Math.PI * 2);
    ctx.fill?.();

    ctx.restore?.();
  }

  /* ==========================================================================
   * 6 Bespoke Faction Chassis, Corners, Pilasters & Center Crests (Ultra-HD)
   * ========================================================================== */

  function drawChassisRails(ctx, doc, fx, fy, fw, fh, pal, sim, intensity, slim, patterns) {
    var arch = pal.frameArch;
    var rOuter = slim ? 8 : 13;
    var rInner = slim ? 7 : 12;

    ctx.save?.();
    // 1. Tight contact AO shadow hugging the composer perimeter
    ctx.beginPath?.();
    traceFrameSilhouette(ctx, fx - 2.2, fy - 2.2, fw + 4.4, fh + 4.4, rOuter + 1.5, arch);
    ctx.lineWidth = slim ? 4.6 : 6.6;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.62)';
    ctx.stroke?.();

    // 2. Primary sculpted outer chassis rail + cached procedural grain
    ctx.beginPath?.();
    traceFrameSilhouette(ctx, fx - 1.2, fy - 1.2, fw + 2.4, fh + 2.4, rOuter, arch);
    if (arch === 'khorne-brass-chains') {
      ctx.lineWidth = slim ? 3.4 : 5.0;
      ctx.strokeStyle = makeLinearGrad(ctx, fx, fy, fx + fw, fy + fh, [
        [0, '#4F181D'],
        [0.35, '#20080B'],
        [0.7, '#3D1216'],
        [1, '#0F0406'],
      ], pal.ironPrimary);
      ctx.stroke?.();
      if (!slim && patterns && patterns.scorchedSlag) {
        ctx.save?.();
        ctx.globalAlpha = 0.44;
        ctx.strokeStyle = patterns.scorchedSlag;
        ctx.lineWidth = 4.8;
        ctx.stroke?.();
        ctx.restore?.();
      }

      // Molten furnace seam crackle inside armor joint
      var fPulse = 0.5 + 0.5 * Math.sin(sim.furnacePhase);
      ctx.beginPath?.();
      traceFrameSilhouette(ctx, fx + 0.3, fy + 0.3, fw - 0.6, fh - 0.6, rInner, arch);
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = 'rgba(' + pal.glowPrimaryRgb + ', ' + (0.16 + fPulse * 0.24 * intensity).toFixed(3) + ')';
      ctx.stroke?.();

      // Hammered brass inner bevel trim
      ctx.beginPath?.();
      traceFrameSilhouette(ctx, fx + 0.6, fy + 0.6, fw - 1.2, fh - 1.2, rInner, arch);
      ctx.lineWidth = slim ? 1.3 : 1.85;
      ctx.strokeStyle = makeLinearGrad(ctx, fx, fy, fx + fw, fy, [
        [0, pal.trimDark],
        [0.24, pal.trimPrimary],
        [0.5, pal.trimHighlight],
        [0.78, pal.trimSecondary],
        [1, pal.trimDark],
      ], pal.trimPrimary);
      ctx.stroke?.();

      // Heavy asymmetric forged brass-and-iron warplate battle-teeth clusters (NOT uniform tiny triangles!)
      if (!slim) {
        var stepX = 48;
        var idxK = 0;
        for (var tx = fx + 54; tx < fx + fw - 54; tx += stepX) {
          idxK += 1;
          if (Math.abs(tx - (fx + fw * 0.5)) < 50) continue;
          // Forged iron collar base plate
          drawPolygonPlate(
            ctx,
            [
              { x: tx - 10.5, y: fy - 1.6 },
              { x: tx - 8.5, y: fy - 4.6 },
              { x: tx + 8.5, y: fy - 4.6 },
              { x: tx + 10.5, y: fy - 1.6 },
            ],
            pal.ironPrimary,
            pal.trimPrimary,
            pal.ironDark,
            0.75,
            patterns ? patterns.scorchedSlag : null,
            0.38
          );
          // Asymmetric paired faceted brass war-cleats
          var hMain = idxK % 2 === 0 ? 10.2 : 9.0;
          var hSub = idxK % 2 === 0 ? 7.6 : 8.4;
          var teeth = [
            { ox: -4.2, w: 4.0, h: hMain },
            { ox: 4.2, w: 3.6, h: hSub },
          ];
          for (var ti = 0; ti < teeth.length; ti += 1) {
            var th = teeth[ti];
            var bx = tx + th.ox;
            // Left lit brass facet
            ctx.beginPath?.();
            ctx.moveTo?.(bx - th.w, fy - 4.2);
            ctx.lineTo?.(bx + 0.6, fy - th.h);
            ctx.lineTo?.(bx + 0.4, fy - 4.2);
            ctx.closePath?.();
            ctx.fillStyle = pal.trimHighlight;
            ctx.fill?.();
            // Right dark brass facet
            ctx.beginPath?.();
            ctx.moveTo?.(bx + 0.4, fy - 4.2);
            ctx.lineTo?.(bx + 0.6, fy - th.h);
            ctx.lineTo?.(bx + th.w, fy - 4.2);
            ctx.closePath?.();
            ctx.fillStyle = pal.trimSecondary;
            ctx.fill?.();
            ctx.beginPath?.();
            ctx.moveTo?.(bx - th.w, fy - 4.2);
            ctx.lineTo?.(bx + 0.6, fy - th.h);
            ctx.lineTo?.(bx + th.w, fy - 4.2);
            ctx.lineWidth = 0.65;
            ctx.strokeStyle = pal.trimDark;
            ctx.stroke?.();
          }
          drawHexBolt3D(ctx, tx, fy - 3.0, 1.05, intensity, pal);
        }
      }
    } else if (arch === 'nurgle-blight-vines') {
      // Pass 1 (under-rail) depth-weaving 80-station C2 blight-vines wrapping around top shoulders
      var swayTop = Math.sin(sim.vineSwayPhase * 0.9);
      var leftTopVine = [
        { x: fx + 32, y: fy - 1.5 },
        { x: fx + 64, y: fy - 6.8 + swayTop * 0.8 },
        { x: fx + 98, y: fy + 0.8 - swayTop * 0.5 },
        { x: fx + 134, y: fy - 5.2 + swayTop * 0.6 },
        { x: fx + 162, y: fy - 1.4 },
      ];
      var rightTopVine = [
        { x: fx + fw - 32, y: fy - 1.5 },
        { x: fx + fw - 66, y: fy - 6.4 - swayTop * 0.8 },
        { x: fx + fw - 102, y: fy + 0.8 + swayTop * 0.5 },
        { x: fx + fw - 138, y: fy - 4.8 - swayTop * 0.6 },
        { x: fx + fw - 164, y: fy - 1.4 },
      ];
      if (!slim) {
        drawBlightVineWeavePass(ctx, doc, leftTopVine, 3.0, 0.85, 1.1, Math.PI * 3.0, 0.4, 1, pal, patterns, false);
        drawBlightVineWeavePass(ctx, doc, rightTopVine, 3.0, 0.85, 2.3, Math.PI * 3.0, 1.2, 1, pal, patterns, false);
      }

      // Pitted corroded verdigris-bronze rail
      ctx.beginPath?.();
      traceFrameSilhouette(ctx, fx - 1.2, fy - 1.2, fw + 2.4, fh + 2.4, rOuter, arch);
      ctx.lineWidth = slim ? 3.2 : 4.8;
      ctx.strokeStyle = makeLinearGrad(ctx, fx, fy, fx + fw, fy + fh, [
        [0, pal.trimDark],
        [0.25, pal.verdigrisDark],
        [0.52, pal.trimSecondary],
        [0.8, pal.verdigrisPrimary],
        [1, pal.ironDark],
      ], pal.trimSecondary);
      ctx.stroke?.();
      if (!slim && patterns && patterns.verdigrisBronze) {
        ctx.save?.();
        ctx.globalAlpha = 0.52;
        ctx.strokeStyle = patterns.verdigrisBronze;
        ctx.lineWidth = 4.6;
        ctx.stroke?.();
        ctx.restore?.();
      }

      ctx.beginPath?.();
      traceFrameSilhouette(ctx, fx + 0.6, fy + 0.6, fw - 1.2, fh - 1.2, rInner, arch);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = makeLinearGrad(ctx, fx, fy, fx + fw, fy, [
        [0, pal.verdigrisDark],
        [0.35, pal.trimPrimary],
        [0.65, pal.verdigrisPrimary],
        [1, pal.trimDark],
      ], pal.verdigrisPrimary);
      ctx.stroke?.();

      if (!slim) {
        // Pass 2 (over-rail) depth-weaving blight-vines + corrosion pit craters + pustules
        drawBlightVineWeavePass(ctx, doc, leftTopVine, 3.0, 0.85, 1.1, Math.PI * 3.0, 0.4, 2, pal, patterns, true);
        drawBlightVineWeavePass(ctx, doc, rightTopVine, 3.0, 0.85, 2.3, Math.PI * 3.0, 1.2, 2, pal, patterns, true);
        for (var np = fx + 178; np < fx + fw - 178; np += 66) {
          if (Math.abs(np - (fx + fw * 0.5)) < 48) continue;
          // Pitted corrosion crater notch on bronze rail
          ctx.fillStyle = '#12160A';
          ctx.beginPath?.();
          ctx.arc?.(np - 8, fy - 2.6, 1.4, 0, Math.PI * 2);
          ctx.fill?.();
          drawPlaguePustuleCluster(ctx, np, fy - 2.2, 0.55, sim.vineSwayPhase, pal);
        }
      }
    } else if (arch === 'tzeentch-astrolabe') {
      // Midnight-lapis starlight housing + chased Egyptian gold rails + sweeping layered avian wing-fins
      ctx.lineWidth = slim ? 3.2 : 4.6;
      ctx.strokeStyle = makeLinearGrad(ctx, fx, fy, fx + fw, fy + fh, [
        [0, '#1D1A4E'],
        [0.5, '#0D0B28'],
        [1, '#1B1842'],
      ], pal.ironPrimary);
      ctx.stroke?.();
      if (!slim && patterns && patterns.lapisStarlight) {
        ctx.save?.();
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = patterns.lapisStarlight;
        ctx.lineWidth = 4.4;
        ctx.stroke?.();
        ctx.restore?.();
      }

      ctx.beginPath?.();
      traceFrameSilhouette(ctx, fx - 1.7, fy - 1.7, fw + 3.4, fh + 3.4, rOuter + 1, arch);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = !slim && patterns && patterns.chasedEgyptianGold ? patterns.chasedEgyptianGold : pal.trimPrimary;
      ctx.stroke?.();
      ctx.strokeStyle = pal.trimPrimary;
      ctx.lineWidth = 0.9;
      ctx.stroke?.();

      ctx.beginPath?.();
      traceFrameSilhouette(ctx, fx + 0.7, fy + 0.7, fw - 1.4, fh - 1.4, rInner, arch);
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = makeLinearGrad(ctx, fx, fy, fx + fw, fy, [
        [0, pal.trimSecondary],
        [0.28, pal.trimHighlight],
        [0.5, '#19D6FF'],
        [0.72, pal.trimHighlight],
        [1, pal.trimSecondary],
      ], pal.trimHighlight);
      ctx.stroke?.();

      if (!slim) {
        // Multi-feathered sweeping golden avian wing-fins + Thousand-Sons geometric Egyptian chevrons
        for (var sideT = -1; sideT <= 1; sideT += 2) {
          var cxT = sideT < 0 ? fx + 48 : fx + fw - 48;
          // Outer swept feather blade
          drawPolygonPlate(
            ctx,
            [
              { x: cxT, y: fy - 2.4 },
              { x: cxT + sideT * 26, y: fy - 10.2 },
              { x: cxT + sideT * 58, y: fy - 2.4 },
              { x: cxT + sideT * 42, y: fy - 2.0 },
              { x: cxT + sideT * 20, y: fy - 6.0 },
            ],
            makeLinearGrad(ctx, cxT, fy - 10, cxT + sideT * 56, fy - 2, [
              [0, pal.trimHighlight],
              [0.55, pal.trimPrimary],
              [1, pal.trimSecondary],
            ], pal.trimPrimary),
            pal.trimHighlight,
            pal.trimDark,
            0.75,
            patterns ? patterns.chasedEgyptianGold : null,
            0.38
          );
          // Secondary inner feather quill groove
          ctx.beginPath?.();
          ctx.moveTo?.(cxT + sideT * 10, fy - 3.6);
          ctx.quadraticCurveTo?.(cxT + sideT * 25, fy - 8.2, cxT + sideT * 48, fy - 3.0);
          ctx.lineWidth = 0.6;
          ctx.strokeStyle = 'rgba(25, 214, 255, 0.55)';
          ctx.stroke?.();
        }
        // Geometric Egyptian chevron & lapis-gold banding along upper rail
        for (var txCh = fx + 122; txCh < fx + fw - 122; txCh += 48) {
          if (Math.abs(txCh - (fx + fw * 0.5)) < 50) continue;
          ctx.fillStyle = '#121036';
          ctx.fillRect?.(txCh - 8, fy - 4.2, 16, 2.4);
          ctx.beginPath?.();
          ctx.moveTo?.(txCh - 6.5, fy - 1.8);
          ctx.lineTo?.(txCh, fy - 6.0);
          ctx.lineTo?.(txCh + 6.5, fy - 1.8);
          ctx.lineWidth = 1.15;
          ctx.strokeStyle = pal.trimHighlight;
          ctx.stroke?.();
          ctx.beginPath?.();
          ctx.arc?.(txCh, fy - 3.4, 0.9, 0, Math.PI * 2);
          ctx.fillStyle = '#19D6FF';
          ctx.fill?.();
        }
      }
    } else if (arch === 'slaanesh-baroque-gems') {
      // Velvet-obsidian damask rail + chased 3D rose-gold trim with gliding liquid-satin light wave
      ctx.lineWidth = slim ? 3.0 : 4.2;
      ctx.strokeStyle = makeLinearGrad(ctx, fx, fy, fx + fw, fy + fh, [
        [0, '#2E1138'],
        [0.5, '#120617'],
        [1, '#281031'],
      ], pal.ironPrimary);
      ctx.stroke?.();
      if (!slim && patterns && patterns.velvetDamask) {
        ctx.save?.();
        ctx.globalAlpha = 0.52;
        ctx.strokeStyle = patterns.velvetDamask;
        ctx.lineWidth = 4.0;
        ctx.stroke?.();
        ctx.restore?.();
      }

      var sheenU = 0.5 + 0.5 * Math.sin(sim.sheenPhase);
      var s0 = clamp(sheenU - 0.18, 0, 1);
      var s1 = clamp(sheenU, 0, 1);
      var s2 = clamp(sheenU + 0.18, 0, 1);
      ctx.beginPath?.();
      traceFrameSilhouette(ctx, fx + 0.5, fy + 0.5, fw - 1.0, fh - 1.0, rInner, arch);
      ctx.lineWidth = slim ? 1.25 : 1.65;
      ctx.strokeStyle = makeLinearGrad(ctx, fx, fy, fx + fw, fy + fh, [
        [0, pal.trimSecondary],
        [s0, pal.trimPrimary],
        [s1, pal.trimHighlight],
        [s2, pal.trimPrimary],
        [1, pal.trimDark],
      ], pal.trimPrimary);
      ctx.stroke?.();

      // Sculpted 3D tubular Baroque rose-gold S-scroll arches & faceted mini amethyst cabochons
      if (!slim) {
        for (var stx = fx + 62; stx < fx + fw - 62; stx += 66) {
          if (Math.abs(stx - (fx + fw * 0.5)) < 50) continue;
          // Cast shadow
          ctx.beginPath?.();
          ctx.moveTo?.(stx - 12, fy - 1.0);
          ctx.bezierCurveTo?.(stx - 5, fy - 6.2, stx + 5, fy - 6.2, stx + 12, fy - 1.0);
          ctx.lineWidth = 2.6;
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
          ctx.stroke?.();
          // 3D rose-gold body
          ctx.beginPath?.();
          ctx.moveTo?.(stx - 12, fy - 1.8);
          ctx.bezierCurveTo?.(stx - 5, fy - 7.0, stx + 5, fy - 7.0, stx + 12, fy - 1.8);
          ctx.lineWidth = 1.9;
          ctx.strokeStyle = pal.trimPrimary;
          ctx.stroke?.();
          // Champagne-rose top highlight ridge
          ctx.lineWidth = 0.75;
          ctx.strokeStyle = pal.trimHighlight;
          ctx.stroke?.();

          var gPulse = Math.pow(0.5 + 0.5 * Math.sin(sim.sheenPhase * 1.5 + stx * 0.04), 6);
          drawFacetedGem(ctx, stx, fy - 5.2, 2.8, 2.0, 0, pal, gPulse * 0.75);
        }
      }
    } else if (arch === 'imperium-ceramite-seals') {
      // Monumental brushed Ultramarine-cobalt ceramite chassis + burnished cathedral-gold trim
      ctx.lineWidth = slim ? 3.4 : 5.2;
      ctx.strokeStyle = makeLinearGrad(ctx, fx, fy, fx + fw, fy + fh, [
        [0, '#244A9B'],
        [0.45, '#132654'],
        [0.85, '#1C397B'],
        [1, '#0B1638'],
      ], pal.ironPrimary);
      ctx.stroke?.();
      if (!slim && patterns && patterns.ultramarineCeramite) {
        ctx.save?.();
        ctx.globalAlpha = 0.52;
        ctx.strokeStyle = patterns.ultramarineCeramite;
        ctx.lineWidth = 5.0;
        ctx.stroke?.();
        ctx.restore?.();
      }

      var gleamU = 0.5 + 0.5 * Math.sin(sim.sheenPhase * 0.85);
      var g0 = clamp(gleamU - 0.15, 0, 1);
      var g1 = clamp(gleamU, 0, 1);
      var g2 = clamp(gleamU + 0.15, 0, 1);
      ctx.beginPath?.();
      traceFrameSilhouette(ctx, fx + 0.6, fy + 0.6, fw - 1.2, fh - 1.2, rInner, arch);
      ctx.lineWidth = slim ? 1.35 : 1.9;
      ctx.strokeStyle = makeLinearGrad(ctx, fx, fy, fx + fw, fy, [
        [0, pal.trimSecondary],
        [g0, pal.trimPrimary],
        [g1, pal.trimHighlight],
        [g2, pal.trimPrimary],
        [1, pal.trimDark],
      ], pal.trimPrimary);
      ctx.stroke?.();

      // Alternating sculpted 3D Artificer battlements & carved golden Imperial laurel-leaf clusters along top rail
      if (!slim) {
        var idxI = 0;
        for (var cx = fx + 54; cx < fx + fw - 54; cx += 44) {
          idxI += 1;
          if (Math.abs(cx - (fx + fw * 0.5)) < 54) continue;
          drawPolygonPlate(
            ctx,
            [
              { x: cx - 10.5, y: fy - 1.8 },
              { x: cx - 7.8, y: fy - 6.4 },
              { x: cx + 7.8, y: fy - 6.4 },
              { x: cx + 10.5, y: fy - 1.8 },
            ],
            '#183370',
            pal.trimHighlight,
            pal.trimDark,
            0.95,
            patterns ? patterns.ultramarineCeramite : null,
            0.46
          );
          drawHexBolt3D(ctx, cx, fy - 4.0, 1.05, intensity, pal);

          // Carved golden Imperial laurel-leaf spray flanking every second battlement
          if (idxI % 2 === 0 && Math.abs(cx + 22 - (fx + fw * 0.5)) >= 52 && cx + 22 < fx + fw - 50) {
            var lx = cx + 22;
            for (var ld = -1; ld <= 1; ld += 2) {
              ctx.beginPath?.();
              ctx.ellipse?.(lx + ld * 4.5, fy - 3.6, 3.6, 1.45, ld * -0.35, 0, Math.PI * 2);
              ctx.fillStyle = pal.trimPrimary;
              ctx.fill?.();
              ctx.lineWidth = 0.55;
              ctx.strokeStyle = pal.trimHighlight;
              ctx.stroke?.();
            }
          }
        }
      }
    } else {
      // chaos-undivided-altar: Forged obsidian-iron grain + Four-Gods chromatic gradient rails + segmented armor ribs
      ctx.lineWidth = slim ? 3.2 : 4.8;
      ctx.strokeStyle = makeLinearGrad(ctx, fx, fy, fx + fw, fy + fh, [
        [0, '#2B0D14'],
        [0.34, '#182415'],
        [0.68, '#10203C'],
        [1, '#260E28'],
      ], pal.ironSecondary);
      ctx.stroke?.();
      if (!slim && patterns && patterns.obsidianIron) {
        ctx.save?.();
        ctx.globalAlpha = 0.48;
        ctx.strokeStyle = patterns.obsidianIron;
        ctx.lineWidth = 4.6;
        ctx.stroke?.();
        ctx.restore?.();
      }

      var wPulse = 0.5 + 0.5 * Math.sin(sim.starPhase * 0.9);
      var edgeGlowAlpha = 0.24 + wPulse * 0.22 * intensity;
      var bevelLw = slim ? 1.45 : 2.0;

      // Top rail: Khorne Crimson (left) -> Antique Gold (center) -> Tzeentch Cyan (right)
      ctx.beginPath?.();
      ctx.moveTo?.(fx + rInner, fy + 0.5);
      ctx.lineTo?.(fx + fw - rInner, fy + 0.5);
      ctx.lineWidth = slim ? 2.2 : 3.0;
      ctx.strokeStyle = makeLinearGrad(ctx, fx, fy, fx + fw, fy, [
        [0, 'rgba(220, 38, 38, ' + edgeGlowAlpha.toFixed(3) + ')'],
        [0.5, 'rgba(230, 179, 92, ' + (edgeGlowAlpha * 0.85).toFixed(3) + ')'],
        [1, 'rgba(25, 214, 255, ' + edgeGlowAlpha.toFixed(3) + ')'],
      ], 'rgba(230, 179, 92, 0.32)');
      ctx.stroke?.();
      ctx.lineWidth = bevelLw;
      ctx.strokeStyle = makeLinearGrad(ctx, fx, fy, fx + fw, fy, [
        [0, '#DC2626'],
        [0.22, '#D9A441'],
        [0.5, '#F3D08A'],
        [0.78, '#38BDF8'],
        [1, '#19D6FF'],
      ], pal.trimPrimary);
      ctx.stroke?.();

      // Bottom rail: Nurgle Blight Emerald (left) -> Antique Gold (center) -> Slaanesh Orchid Magenta (right)
      ctx.beginPath?.();
      ctx.moveTo?.(fx + rInner, fy + fh - 0.5);
      ctx.lineTo?.(fx + fw - rInner, fy + fh - 0.5);
      ctx.lineWidth = slim ? 2.2 : 3.0;
      ctx.strokeStyle = makeLinearGrad(ctx, fx, fy + fh, fx + fw, fy + fh, [
        [0, 'rgba(124, 179, 66, ' + edgeGlowAlpha.toFixed(3) + ')'],
        [0.5, 'rgba(230, 179, 92, ' + (edgeGlowAlpha * 0.85).toFixed(3) + ')'],
        [1, 'rgba(236, 72, 153, ' + edgeGlowAlpha.toFixed(3) + ')'],
      ], 'rgba(230, 179, 92, 0.32)');
      ctx.stroke?.();
      ctx.lineWidth = bevelLw;
      ctx.strokeStyle = makeLinearGrad(ctx, fx, fy + fh, fx + fw, fy + fh, [
        [0, '#7CB342'],
        [0.24, '#8FA84E'],
        [0.5, '#E6B35C'],
        [0.76, '#D966B8'],
        [1, '#EC4899'],
      ], pal.trimPrimary);
      ctx.stroke?.();

      // Left rail: Khorne Crimson (top) -> Forged Gold (mid) -> Nurgle Emerald (bottom)
      ctx.beginPath?.();
      ctx.moveTo?.(fx + 0.5, fy + rInner);
      ctx.lineTo?.(fx + 0.5, fy + fh - rInner);
      ctx.lineWidth = bevelLw;
      ctx.strokeStyle = makeLinearGrad(ctx, fx, fy, fx, fy + fh, [
        [0, '#DC2626'],
        [0.5, '#C9964A'],
        [1, '#7CB342'],
      ], pal.trimPrimary);
      ctx.stroke?.();

      // Right rail: Tzeentch Cyan (top) -> Forged Gold (mid) -> Slaanesh Magenta (bottom)
      ctx.beginPath?.();
      ctx.moveTo?.(fx + fw - 0.5, fy + rInner);
      ctx.lineTo?.(fx + fw - 0.5, fy + fh - rInner);
      ctx.lineWidth = bevelLw;
      ctx.strokeStyle = makeLinearGrad(ctx, fx + fw, fy, fx + fw, fy + fh, [
        [0, '#19D6FF'],
        [0.5, '#C9964A'],
        [1, '#EC4899'],
      ], pal.trimPrimary);
      ctx.stroke?.();

      // Stepped chamfered obsidian-iron & gold armor rib plates along top rail (tinted left=crimson, right=cyan)
      if (!slim) {
        var midRailX = fx + fw * 0.5;
        for (var rx = fx + 52; rx < fx + fw - 52; rx += 46) {
          if (Math.abs(rx - midRailX) < 48) continue;
          var isLeftHalf = rx < midRailX;
          drawPolygonPlate(
            ctx,
            [
              { x: rx - 9.0, y: fy - 1.6 },
              { x: rx - 6.2, y: fy - 5.8 },
              { x: rx + 6.2, y: fy - 5.8 },
              { x: rx + 9.0, y: fy - 1.6 },
            ],
            isLeftHalf ? '#2B1116' : '#131C3A',
            isLeftHalf ? '#FCD34D' : '#7DD3FC',
            pal.trimDark,
            0.9,
            patterns ? patterns.obsidianIron : null,
            0.42
          );
          drawRivet(
            ctx,
            rx,
            fy - 3.6,
            0.95,
            intensity,
            {
              ...pal,
              trimHighlight: isLeftHalf ? '#EF4444' : '#19D6FF',
              trimPrimary: isLeftHalf ? '#D9A441' : '#F5C451',
            },
            false
          );
        }
      }
    }
    ctx.restore?.();
  }

  function getChaosFourGodPalette(godKey, basePal) {
    var base = basePal || resolveChaosFramePalette(null, null);
    if (godKey === 'khorne') {
      return {
        ...base,
        frameArch: 'khorne-brass-chains',
        trimPrimary: '#D9A441',
        trimSecondary: '#9A6314',
        trimHighlight: '#FCD34D',
        trimDark: '#451A03',
        ironPrimary: '#361115',
        ironSecondary: '#1B0709',
        ironDark: '#0A0203',
        glowPrimary: '#DC2626',
        glowSecondary: '#FF6B35',
        glowPrimaryRgb: '220, 38, 38',
        glowSecondaryRgb: '255, 107, 53',
        oxbloodDark: '#240305',
        oxbloodMid: '#6E0A10',
      };
    }
    if (godKey === 'nurgle') {
      return {
        ...base,
        frameArch: 'nurgle-blight-vines',
        trimPrimary: '#8F8A44',
        trimSecondary: '#5D6632',
        trimHighlight: '#C5D86D',
        trimDark: '#262B14',
        ironPrimary: '#1D2918',
        ironSecondary: '#131C11',
        ironDark: '#080C07',
        verdigrisPrimary: '#3F8F66',
        verdigrisDark: '#225842',
        vineBase: '#4B5B25',
        vineHighlight: '#7CB342',
        ichorColor: '#7A7B22',
        glowPrimary: '#7CB342',
        glowSecondary: '#A3E635',
        glowPrimaryRgb: '124, 179, 66',
        glowSecondaryRgb: '163, 230, 53',
      };
    }
    if (godKey === 'tzeentch') {
      return {
        ...base,
        frameArch: 'tzeentch-astrolabe',
        trimPrimary: '#F5C451',
        trimSecondary: '#C28518',
        trimHighlight: '#FEF08A',
        trimDark: '#472B04',
        ironPrimary: '#1A245E',
        ironSecondary: '#0E153A',
        ironDark: '#06091F',
        glowPrimary: '#19D6FF',
        glowSecondary: '#2563EB',
        coreHot: '#E6FAFF',
        glowPrimaryRgb: '25, 214, 255',
        glowSecondaryRgb: '37, 99, 235',
        prismRgbs: ['25, 214, 255', '37, 99, 235', '125, 211, 252'],
      };
    }
    return {
      ...base,
      frameArch: 'slaanesh-baroque-gems',
      trimPrimary: '#F6B8D8',
      trimSecondary: '#C0729B',
      trimHighlight: '#FDF2F8',
      trimDark: '#4E1734',
      ironPrimary: '#2D1036',
      ironSecondary: '#18071F',
      ironDark: '#09030D',
      gemPrimary: '#C026D3',
      gemHighlight: '#F9A8D4',
      gemDark: '#4A044E',
      glowPrimary: '#EC4899',
      glowSecondary: '#C026D3',
      glowPrimaryRgb: '236, 72, 153',
      glowSecondaryRgb: '192, 38, 211',
    };
  }

  function drawBespokeCorner(ctx, doc, cx, cy, sx, sy, opts) {
    var basePal = opts.palette || resolveChaosFramePalette(null, null);
    var isUndivided = basePal.frameArch === 'chaos-undivided-altar';
    var undividedGod = isUndivided
      ? (sx > 0 ? (sy > 0 ? 'khorne' : 'nurgle') : (sy > 0 ? 'tzeentch' : 'slaanesh'))
      : null;
    var p = isUndivided ? getChaosFourGodPalette(undividedGod, basePal) : basePal;
    var arch = p.frameArch;
    var slim = Boolean(opts.slim);
    var intensity = opts.intensity || 0.7;
    var sim = opts.sim;
    var patterns = opts.patterns || null;
    var armH = slim ? 21 : 36;
    var armV = slim ? 15 : 24;
    var out = slim ? 2.2 : 3.6;
    var thick = slim ? 1.9 : 2.8;
    var ox = cx - sx * out;
    var oy = cy - sy * out;
    var ix = cx + sx * thick;
    var iy = cy + sy * thick;

    ctx.save?.();

    if (arch === 'khorne-brass-chains') {
      // 1. 45-deg chamfered scorched-iron & hammered-brass armor backing with notched battle damage
      var axPts = [
        { x: ox - sx * 1.5, y: oy + sy * 10.5 },
        { x: ox + sx * 10.5, y: oy - sy * 1.5 },
        { x: ox + sx * armH, y: oy },
        { x: ox + sx * (armH - 4), y: iy },
        { x: ix + sx * 6, y: iy },
        { x: ix, y: iy + sy * 6 },
        { x: ix, y: oy + sy * (armV - 4) },
        { x: ox, y: oy + sy * armV },
      ];
      drawPolygonPlate(
        ctx,
        axPts,
        makeLinearGrad(ctx, ox, oy, ox + sx * armH, oy + sy * armV, [
          [0, '#54181D'],
          [0.5, p.ironSecondary],
          [1, p.ironDark],
        ], p.ironSecondary),
        p.trimHighlight,
        p.trimDark,
        slim ? 1.15 : 1.65,
        patterns ? patterns.scorchedSlag : null,
        0.44
      );

      // 2. Broad double-bevel forged-brass Battle-Axe Corner Cleaver sweeping diagonally outward
      var diag = 0.70710678;
      var ux = -sx * diag;
      var uy = -sy * diag;
      var px = -uy;
      var py = ux;
      var bx = ox + sx * 4.2;
      var by = oy + sy * 4.2;
      var reach = slim ? 10.5 : 17.5;
      var bladeW = slim ? 6.8 : 10.4;
      var cleaverPts = [
        { x: bx + ux * reach + px * (bladeW * 0.48), y: by + uy * reach + py * (bladeW * 0.48) },
        { x: bx + ux * (reach * 1.09), y: by + uy * (reach * 1.09) },
        { x: bx + ux * reach - px * (bladeW * 0.48), y: by + uy * reach - py * (bladeW * 0.48) },
        { x: bx + ux * 3.0 - px * (bladeW * 0.64), y: by + uy * 3.0 - py * (bladeW * 0.64) },
        { x: bx, y: by },
        { x: bx + ux * 3.0 + px * (bladeW * 0.64), y: by + uy * 3.0 + py * (bladeW * 0.64) },
      ];
      drawPolygonPlate(
        ctx,
        cleaverPts,
        makeLinearGrad(ctx, bx, by, bx + ux * reach, by + uy * reach, [
          [0, p.trimDark],
          [0.48, p.trimPrimary],
          [0.84, p.trimHighlight],
          [1, '#FEF3C7'],
        ], p.trimPrimary),
        p.trimHighlight,
        p.trimDark,
        0.95,
        patterns ? patterns.hammeredBrass : null,
        0.38
      );

      // Sharpened outer beveled steel/brass edge gleam along cutting arc + subtle battle-damage nick & dark arterial blood streak
      ctx.beginPath?.();
      ctx.moveTo?.(bx + ux * (reach * 0.88) + px * (bladeW * 0.48), by + uy * (reach * 0.88) + py * (bladeW * 0.48));
      ctx.lineTo?.(bx + ux * (reach * 1.09), by + uy * (reach * 1.09));
      ctx.lineTo?.(bx + ux * (reach * 0.88) - px * (bladeW * 0.48), by + uy * (reach * 0.88) - py * (bladeW * 0.48));
      ctx.lineWidth = slim ? 0.95 : 1.4;
      ctx.strokeStyle = '#FFFBEB';
      ctx.stroke?.();

      if (!slim) {
        // Notched battle-damage chip + dark arterial oxblood smear near cutting edge
        ctx.beginPath?.();
        ctx.moveTo?.(bx + ux * (reach * 0.72) + px * (bladeW * 0.44), by + uy * (reach * 0.72) + py * (bladeW * 0.44));
        ctx.lineTo?.(bx + ux * (reach * 0.62) + px * (bladeW * 0.12), by + uy * (reach * 0.62) + py * (bladeW * 0.12));
        ctx.lineWidth = 1.1;
        ctx.strokeStyle = 'rgba(72, 6, 10, 0.82)';
        ctx.stroke?.();

        drawMiniBrassSkull(ctx, ox + sx * 4.4, oy + sy * 4.4, 0.98, p, patterns ? patterns.hammeredBrass : null);
        drawHexBolt3D(ctx, ox + sx * (armH - 6.5), oy + sy * 2.2, 1.35, intensity, p);
        drawHexBolt3D(ctx, ox + sx * 2.2, oy + sy * (armV - 6.5), 1.35, intensity, p);
        // Restrained realistic Beer-Lambert dark arterial oxblood droplets seeping from outer blade / lower corners
        if (sy < 0) {
          var swellK = 0.5 + 0.5 * Math.sin((sim?.furnacePhase || 0) * 0.7 + (sx > 0 ? 0.4 : 2.1));
          drawViscousDrop(ctx, ox - sx * 3.5, oy + sy * 1.0, 2.45, swellK, false, p);
        }
        if (isUndivided) {
          // Chaos Undivided TL Khorne: molten crimson-orange forge crack + 3D forged chain links + clinging oxblood bead under axe edge
          var kForgePulse = 0.5 + 0.5 * Math.sin((sim?.furnacePhase || 0) * 0.9);
          ctx.beginPath?.();
          ctx.moveTo?.(ox + sx * 13.5, oy + sy * 0.6);
          ctx.lineTo?.(ox + sx * 1.0, oy + sy * 0.6);
          ctx.lineTo?.(ox + sx * 1.0, oy + sy * 13.5);
          ctx.lineWidth = 2.0;
          ctx.strokeStyle = 'rgba(220, 38, 38, ' + (0.42 + 0.34 * kForgePulse).toFixed(3) + ')';
          ctx.stroke?.();
          ctx.lineWidth = 0.85;
          ctx.strokeStyle = 'rgba(255, 107, 53, ' + (0.62 + 0.34 * kForgePulse).toFixed(3) + ')';
          ctx.stroke?.();

          var kSway = Math.sin((sim?.swayPhase || 0) * 0.85) * 0.9;
          drawChainLink(ctx, ox - sx * 5.8 + kSway * 0.3, oy + sy * 14.5, 0, 2.4, 3.8, 1.5, true, p, kForgePulse);
          drawChainLink(ctx, ox - sx * 5.8 + kSway * 0.6, oy + sy * 21.0, 0, 2.3, 3.6, 1.45, false, p, kForgePulse);
          drawChainLink(ctx, ox - sx * 5.8 + kSway * 0.9, oy + sy * 27.2, 0.06 * kSway, 2.2, 3.4, 1.35, true, p, kForgePulse);

          var swellTL = 0.5 + 0.5 * Math.sin((sim?.furnacePhase || 0) * 0.72 + 0.6);
          drawViscousDrop(ctx, ox - sx * 11.2, oy - sy * 1.2, 2.25, swellTL, false, p);
        }
      } else {
        drawMiniBrassSkull(ctx, ox + sx * 3.8, oy + sy * 3.8, 0.56, p, patterns ? patterns.hammeredBrass : null);
      }
    } else if (arch === 'nurgle-blight-vines') {
      // 1. Pass 1 (under-plate) depth-weaving 80-station C2 gnarled blight-vine
      var sway = Math.sin((sim?.vineSwayPhase || 0) + (sx > 0 ? 0.3 : 1.9) + (sy > 0 ? 0.5 : 2.4));
      var vScale = slim ? 0.58 : 1.0;
      var cornerVinePts = [
        { x: ox + sx * (armH * 0.82), y: oy + sy * 1.4 },
        { x: ox + sx * (13 * vScale), y: oy - sy * (4.0 * vScale + sway * 1.1) },
        { x: ox - sx * (4.5 * vScale), y: oy - sy * (4.8 * vScale - sway * 0.8) },
        { x: ox - sx * (10.5 * vScale + sway * 1.2), y: oy + sy * (8.5 * vScale) },
        { x: ox - sx * (3.2 * vScale), y: oy + sy * (armV * 0.92) },
      ];
      drawBlightVineWeavePass(
        ctx,
        doc,
        cornerVinePts,
        slim ? 2.4 : 4.0,
        slim ? 0.75 : 1.15,
        sx * 1.3 + sy * 2.1,
        Math.PI * 2.6,
        0.5,
        1,
        p,
        patterns,
        false,
        slim ? 24 : 80
      );

      // 2. Pitted rust-eaten verdigris-bronze armor corner plate
      var nPts = [
        { x: ox, y: oy + sy * 7.5 },
        { x: ox + sx * 7.5, y: oy },
        { x: ox + sx * (armH - 2), y: oy },
        { x: ox + sx * (armH - 6), y: iy },
        { x: ix + sx * 4, y: iy },
        { x: ix, y: iy + sy * 4 },
        { x: ix, y: oy + sy * (armV - 5) },
        { x: ox, y: oy + sy * (armV - 2) },
      ];
      drawPolygonPlate(
        ctx,
        nPts,
        makeLinearGrad(ctx, ox, oy, ox + sx * armH, oy + sy * armV, [
          [0, p.verdigrisDark],
          [0.5, '#262D18'],
          [1, p.ironDark],
        ], p.ironSecondary),
        p.verdigrisPrimary,
        p.trimDark,
        slim ? 1.0 : 1.4,
        patterns ? patterns.verdigrisBronze : null,
        0.54
      );

      // Rust pit craters & vivid turquoise-verdigris oxidation blotches on corroded plate
      if (!slim) {
        ctx.fillStyle = 'rgba(75, 148, 114, 0.42)';
        ctx.beginPath?.();
        ctx.arc?.(ox + sx * 10.2, oy + sy * 2.5, 2.1, 0, Math.PI * 2);
        ctx.arc?.(ox + sx * 2.4, oy + sy * 10.2, 1.9, 0, Math.PI * 2);
        ctx.fill?.();
        ctx.fillStyle = 'rgba(10, 12, 5, 0.84)';
        ctx.beginPath?.();
        ctx.arc?.(ox + sx * 16.5, oy + sy * 1.2, 1.45, 0, Math.PI * 2);
        ctx.arc?.(ox + sx * 1.4, oy + sy * 14.5, 1.3, 0, Math.PI * 2);
        ctx.arc?.(ox + sx * 22.0, oy + sy * 1.8, 1.05, 0, Math.PI * 2);
        ctx.fill?.();
      }

      // 3. Pass 2 (over-plate) depth-weaving blight-vine + thorns + offshoot tendril
      drawBlightVineWeavePass(
        ctx,
        doc,
        cornerVinePts,
        slim ? 2.4 : 4.0,
        slim ? 0.75 : 1.15,
        sx * 1.3 + sy * 2.1,
        Math.PI * 2.6,
        0.5,
        2,
        p,
        patterns,
        !slim,
        slim ? 24 : 80
      );

      if (!slim) {
        drawBlightVineWeavePass(
          ctx,
          doc,
          [
            { x: ox - sx * 2.5, y: oy - sy * 2.5 },
            { x: ox - sx * (12.0 + sway * 1.3), y: oy - sy * (7.8 - sway * 0.9) },
            { x: ox - sx * (19.5 + sway * 1.7), y: oy - sy * (3.2 + sway * 1.1) },
          ],
          2.4,
          0.55,
          2.7,
          0,
          0,
          2,
          p,
          patterns,
          true
        );
        // Clustered organic plague pustules right over the vine weave crossing & corner crook
        drawPlaguePustuleCluster(ctx, ox + sx * 5.2, oy + sy * 3.0, 0.92, sim?.vineSwayPhase || 0, p);
        drawPlaguePustuleCluster(ctx, ox - sx * 3.2, oy - sy * 3.2, 0.72, (sim?.vineSwayPhase || 0) + 1.4, p);
        // Clinging viscous olive-amber ichor bead strictly under outer bottom corners
        if (sy < 0) {
          var swellN = 0.5 + 0.5 * Math.sin((sim?.vineSwayPhase || 0) * 0.65 + (sx > 0 ? 1.1 : 3.2));
          drawViscousDrop(ctx, ox - sx * 5.0, oy + sy * 0.4, 2.7, swellN, true, p);
        }
        if (isUndivided) {
          // Chaos Undivided BL Nurgle: blight-vine tendril creeping upward along lower-left flank + drifting pale-ochre spores
          drawBlightVineWeavePass(
            ctx,
            doc,
            [
              { x: ox - sx * 3.0, y: oy + sy * (armV * 0.78) },
              { x: ox - sx * (7.5 + sway * 0.8), y: oy + sy * 29.0 },
              { x: ox - sx * (4.2 - sway * 0.7), y: oy + sy * 38.5 },
            ],
            2.1,
            0.55,
            3.3,
            0,
            0,
            2,
            p,
            patterns,
            true
          );
          var spPh = sim?.vineSwayPhase || 0;
          var sporeCoords = [
            { x: ox - sx * (14.5 + Math.sin(spPh) * 1.4), y: oy - sy * (11.5 + Math.cos(spPh * 0.8) * 1.2), r: 1.45, col: '#C5D86D' },
            { x: ox - sx * (19.0 + Math.cos(spPh * 1.1) * 1.3), y: oy + sy * (9.5 + Math.sin(spPh * 0.9) * 1.2), r: 1.2, col: '#7CB342' },
            { x: ox + sx * 12.0, y: oy - sy * (10.5 + Math.sin(spPh + 1.2) * 1.1), r: 1.15, col: '#C5D86D' },
          ];
          for (var spi = 0; spi < sporeCoords.length; spi += 1) {
            var spc = sporeCoords[spi];
            ctx.fillStyle = spc.col;
            ctx.beginPath?.();
            ctx.arc?.(spc.x, spc.y, spc.r, 0, Math.PI * 2);
            ctx.fill?.();
          }
        }
      } else {
        drawPlaguePustuleCluster(ctx, ox + sx * 4.2, oy + sy * 4.2, 0.55, sim?.vineSwayPhase || 0, p);
      }
    } else if (arch === 'tzeentch-astrolabe') {
      // Pierced Egyptian-gold counter-rotating astrolabe dials with 24 engraved degree ticks & swept crescent-feather finials
      var dialX = ox + sx * 2.0;
      var dialY = oy + sy * 2.0;
      var outerR = slim ? 8.6 : 14.8;
      var innerR = slim ? 5.2 : 9.4;
      var rot = sim?.astrolabePhase || 0;
      var dir = sx * sy > 0 ? 1 : -1;

      // Stepped midnight-lapis corner backing
      drawPolygonPlate(
        ctx,
        [
          { x: ox, y: oy + sy * 4.5 },
          { x: ox + sx * 4.5, y: oy },
          { x: ox + sx * (armH - 2), y: oy },
          { x: ox + sx * (armH - 8), y: iy },
          { x: ix + sx * 4, y: iy },
          { x: ix, y: iy + sy * 4 },
          { x: ix, y: oy + sy * (armV - 6) },
          { x: ox, y: oy + sy * (armV - 2) },
        ],
        p.ironPrimary,
        p.trimHighlight,
        p.trimDark,
        1.05,
        patterns ? patterns.lapisStarlight : null,
        0.52
      );

      // Swept 3-pinion Egyptian-gold outer crescent-feather finial cradling outer corner
      if (!slim) {
        ctx.save?.();
        ctx.translate?.(dialX, dialY);
        ctx.scale?.(sx, sy);
        var cPinions = [
          [
            { x: -outerR - 0.5, y: 2.5 },
            { x: -outerR - 8.5, y: -6.5 },
            { x: -outerR - 5.2, y: -11.5 },
            { x: -outerR - 0.5, y: -3.5 },
          ],
          [
            { x: -outerR + 0.5, y: -2.0 },
            { x: -outerR - 5.5, y: -12.5 },
            { x: -10.5, y: -outerR - 6.5 },
            { x: -8.0, y: -outerR + 0.5 },
          ],
          [
            { x: -8.5, y: -outerR },
            { x: -12.0, y: -outerR - 5.5 },
            { x: -2.5, y: -outerR - 7.5 },
            { x: 1.5, y: -outerR - 0.5 },
          ],
        ];
        for (var cpi = 0; cpi < cPinions.length; cpi += 1) {
          drawPolygonPlate(
            ctx,
            cPinions[cpi],
            makeLinearGrad(ctx, -outerR - 8, -outerR - 8, 0, 0, [
              [0, p.trimHighlight],
              [0.55, p.trimPrimary],
              [1, p.trimSecondary],
            ], p.trimPrimary),
            p.trimHighlight,
            p.trimDark,
            0.7,
            patterns ? patterns.chasedEgyptianGold : null,
            0.35
          );
        }
        ctx.restore?.();
      }

      // Lapis-blue enamel astrolabe disc
      ctx.beginPath?.();
      ctx.arc?.(dialX, dialY, outerR + 0.8, 0, Math.PI * 2);
      ctx.fillStyle = '#070618';
      ctx.fill?.();
      if (patterns && patterns.lapisStarlight) {
        ctx.save?.();
        ctx.globalAlpha = 0.65;
        ctx.fillStyle = patterns.lapisStarlight;
        ctx.fill?.();
        ctx.restore?.();
      }
      ctx.lineWidth = slim ? 1.15 : 1.75;
      ctx.strokeStyle = p.trimPrimary;
      ctx.stroke?.();

      // 24 engraved hairline degree graduations
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.62)';
      ctx.lineWidth = 0.5;
      var tickCount = slim ? 12 : 24;
      for (var tk0 = 0; tk0 < tickCount; tk0 += 1) {
        var ta0 = (tk0 / tickCount) * Math.PI * 2;
        var inT = tk0 % 4 === 0 ? outerR - 2.6 : outerR - 1.4;
        ctx.beginPath?.();
        ctx.moveTo?.(dialX + Math.cos(ta0) * inT, dialY + Math.sin(ta0) * inT);
        ctx.lineTo?.(dialX + Math.cos(ta0) * (outerR + 0.4), dialY + Math.sin(ta0) * (outerR + 0.4));
        ctx.stroke?.();
      }

      // Rotating outer pierced gold arc + diamond pointers + needle clock hand
      ctx.save?.();
      ctx.translate?.(dialX, dialY);
      ctx.rotate?.(rot * dir);
      ctx.beginPath?.();
      ctx.arc?.(0, 0, outerR - 2.6, 0, Math.PI * 2);
      ctx.lineWidth = 0.8;
      ctx.setLineDash?.([4.5, 2.8]);
      ctx.strokeStyle = p.trimHighlight;
      ctx.stroke?.();
      ctx.setLineDash?.([]);
      for (var tk = 0; tk < 4; tk += 1) {
        var ta = (tk * Math.PI) / 2;
        ctx.beginPath?.();
        ctx.moveTo?.(Math.cos(ta) * (outerR + 2.8), Math.sin(ta) * (outerR + 2.8));
        ctx.lineTo?.(Math.cos(ta + 0.14) * (outerR - 1.1), Math.sin(ta + 0.14) * (outerR - 1.1));
        ctx.lineTo?.(Math.cos(ta - 0.14) * (outerR - 1.1), Math.sin(ta - 0.14) * (outerR - 1.1));
        ctx.closePath?.();
        ctx.fillStyle = p.trimHighlight;
        ctx.fill?.();
      }
      // Delicate rotating gold pointer needle
      ctx.beginPath?.();
      ctx.moveTo?.(-innerR * 0.65, 0);
      ctx.lineTo?.(outerR + 1.2, 0);
      ctx.lineWidth = 0.72;
      ctx.strokeStyle = 'rgba(25, 214, 255, 0.86)';
      ctx.stroke?.();
      ctx.restore?.();

      // Counter-rotating inner turquoise/magenta rune ring
      ctx.save?.();
      ctx.translate?.(dialX, dialY);
      ctx.rotate?.(-rot * 1.45 * dir);
      ctx.beginPath?.();
      ctx.arc?.(0, 0, innerR, 0, Math.PI * 2);
      ctx.lineWidth = slim ? 0.9 : 1.25;
      ctx.strokeStyle = 'rgba(' + p.prismRgbs[0] + ', 0.86)';
      ctx.stroke?.();
      for (var rt = 0; rt < 6; rt += 1) {
        var ra = (rt * Math.PI) / 3;
        ctx.beginPath?.();
        ctx.moveTo?.(Math.cos(ra) * (innerR - 2.0), Math.sin(ra) * (innerR - 2.0));
        ctx.lineTo?.(Math.cos(ra) * (innerR + 1.9), Math.sin(ra) * (innerR + 1.9));
        ctx.strokeStyle = rt % 2 === 0 ? p.trimHighlight : 'rgba(' + p.prismRgbs[2] + ', 0.92)';
        ctx.stroke?.();
      }
      ctx.restore?.();

      // Luminous center jewel pinpoint
      ctx.beginPath?.();
      ctx.arc?.(dialX, dialY, slim ? 1.9 : 3.0, 0, Math.PI * 2);
      ctx.fillStyle = p.coreHot;
      ctx.fill?.();
      ctx.lineWidth = 0.65;
      ctx.strokeStyle = 'rgba(' + p.prismRgbs[0] + ', 0.9)';
      ctx.stroke?.();

      if (isUndivided && !slim) {
        // Chaos Undivided TR Tzeentch: faceted iridescent cyan-sapphire crystal prism on upper-right flank + forked cyan warp-spark
        var pxC = ox - sx * 7.2;
        var pyC = oy + sy * 22.5;
        drawPolygonPlate(
          ctx,
          [
            { x: pxC, y: pyC - 8.2 },
            { x: pxC - sx * 6.0, y: pyC },
            { x: pxC, y: pyC + 8.2 },
            { x: pxC + sx * 4.0, y: pyC },
          ],
          p.trimDark,
          p.trimHighlight,
          p.trimDark,
          0.85,
          patterns ? patterns.chasedEgyptianGold : null,
          0.35
        );
        var tfT = { x: pxC, y: pyC - 6.8 };
        var tfO = { x: pxC - sx * 4.6, y: pyC };
        var tfB = { x: pxC, y: pyC + 6.8 };
        var tfI = { x: pxC + sx * 2.8, y: pyC };
        var tfC = { x: pxC - sx * 0.8, y: pyC - 0.8 };
        var tzFacets = [
          { pts: [tfT, tfO, tfC], col: 'rgba(25, 214, 255, 0.92)' },
          { pts: [tfO, tfB, tfC], col: 'rgba(37, 99, 235, 0.88)' },
          { pts: [tfB, tfI, tfC], col: 'rgba(14, 18, 56, 0.94)' },
          { pts: [tfI, tfT, tfC], col: 'rgba(125, 211, 252, 0.82)' },
        ];
        for (var tfi = 0; tfi < tzFacets.length; tfi += 1) {
          tracePoly(ctx, tzFacets[tfi].pts);
          ctx.fillStyle = tzFacets[tfi].col;
          ctx.fill?.();
        }
        drawRailEnergyArc(
          ctx,
          dialX - sx * (outerR + 1.5),
          dialY - sy * 4.0,
          dialX - sx * 3.0,
          dialY - sy * (outerR + 3.5),
          Math.floor((sim?.lightningPhase || 0) * 1.9 + 5),
          0.74,
          '25, 214, 255',
          '230, 250, 255'
        );
      }
    } else if (arch === 'slaanesh-baroque-gems') {
      // Deeply chased 3D tubular Baroque rose-gold scrollwork & twin-sickle thorny flourishes + cut amethyst gem
      var sc = slim ? 0.64 : 1.0;
      ctx.save?.();

      // Velvet-obsidian damask recessed inlay
      var vPts = [
        { x: ox, y: oy + sy * (16 * sc) },
        { x: ox + sx * (4 * sc), y: oy + sy * (4 * sc) },
        { x: ox + sx * (16 * sc), y: oy },
        { x: ox + sx * (armH * 0.88), y: oy },
        { x: ox + sx * (armH * 0.74), y: iy },
        { x: ix + sx * 4, y: iy },
        { x: ix, y: iy + sy * 4 },
        { x: ix, y: oy + sy * (armV * 0.84) },
      ];
      drawPolygonPlate(
        ctx,
        vPts,
        p.ironPrimary,
        p.trimPrimary,
        p.trimDark,
        1.0,
        patterns ? patterns.velvetDamask : null,
        0.54
      );

      // 3D tubular Baroque rose-gold S-scrolls (cast shadow -> plum-bronze body -> rose-gold core -> champagne highlight!)
      function strokeTubularScroll(drawCurveFn, baseW) {
        ctx.save?.();
        ctx.translate?.(0.9, 1.3);
        ctx.beginPath?.();
        drawCurveFn();
        ctx.lineWidth = baseW + 1.3;
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(4, 1, 6, 0.72)';
        ctx.stroke?.();
        ctx.restore?.();

        ctx.beginPath?.();
        drawCurveFn();
        ctx.lineWidth = baseW + 0.6;
        ctx.lineCap = 'round';
        ctx.strokeStyle = p.trimDark;
        ctx.stroke?.();

        ctx.beginPath?.();
        drawCurveFn();
        ctx.lineWidth = baseW;
        ctx.strokeStyle = makeLinearGrad(ctx, ox, oy, ox + sx * 24 * sc, oy + sy * 20 * sc, [
          [0, p.trimHighlight],
          [0.48, p.trimPrimary],
          [1, p.trimSecondary],
        ], p.trimPrimary);
        ctx.stroke?.();

        ctx.beginPath?.();
        drawCurveFn();
        ctx.lineWidth = Math.max(0.55, baseW * 0.34);
        ctx.strokeStyle = 'rgba(253, 232, 244, 0.78)';
        ctx.stroke?.();
      }

      // Tapered 3D rose-gold Baroque S-scroll blades terminating in razor-sharp curved thorns
      var tipX1 = ox - sx * (16.5 * sc);
      var tipY1 = oy - sy * (7.2 * sc);
      var tipX2 = ox - sx * (7.2 * sc);
      var tipY2 = oy - sy * (16.5 * sc);

      strokeTubularScroll(function () {
        ctx.moveTo?.(ox + sx * (armH * 0.92), oy);
        ctx.bezierCurveTo?.(
          ox + sx * (12 * sc),
          oy - sy * (6.2 * sc),
          ox - sx * (4.5 * sc),
          oy - sy * (12.0 * sc),
          tipX1,
          tipY1
        );
        ctx.bezierCurveTo?.(
          ox - sx * (10.5 * sc),
          oy - sy * (1.2 * sc),
          ox - sx * (1 * sc),
          oy - sy * (2 * sc),
          ox + sx * (2.5 * sc),
          oy + sy * (2.5 * sc)
        );
      }, slim ? 1.45 : 2.2);

      strokeTubularScroll(function () {
        ctx.moveTo?.(ox, oy + sy * (armV * 0.96));
        ctx.bezierCurveTo?.(
          ox - sx * (6.0 * sc),
          oy + sy * (12.5 * sc),
          ox - sx * (11.5 * sc),
          oy - sy * (3.5 * sc),
          tipX2,
          tipY2
        );
      }, slim ? 1.35 : 2.0);

      // Sharp tapered curved rose-gold thorn tips at scroll terminals
      if (!slim) {
        drawPolygonPlate(
          ctx,
          [
            { x: tipX1 + sx * 3.5, y: tipY1 + sy * 1.4 },
            { x: tipX1 - sx * 4.5, y: tipY1 - sy * 2.2 },
            { x: tipX1 + sx * 2.0, y: tipY1 - sy * 1.2 },
          ],
          p.trimHighlight,
          '#FFFFFF',
          p.trimDark,
          0.55
        );
        drawPolygonPlate(
          ctx,
          [
            { x: tipX2 + sx * 1.4, y: tipY2 + sy * 3.5 },
            { x: tipX2 - sx * 2.2, y: tipY2 - sy * 4.5 },
            { x: tipX2 - sx * 1.2, y: tipY2 + sy * 2.0 },
          ],
          p.trimHighlight,
          '#FFFFFF',
          p.trimDark,
          0.55
        );
        ctx.beginPath?.();
        ctx.moveTo?.(ox - sx * 8.5, oy - sy * 9.5);
        ctx.lineTo?.(ox - sx * 13.8, oy - sy * 14.2);
        ctx.lineTo?.(ox - sx * 10.2, oy - sy * 7.8);
        ctx.closePath?.();
        ctx.fillStyle = p.trimHighlight;
        ctx.fill?.();
      }

      var glint = Math.pow(0.5 + 0.5 * Math.sin((sim?.sheenPhase || 0) * 1.6 + (sx > 0 ? 0.5 : 2.3) + (sy > 0 ? 0.2 : 1.7)), 6);
      var gemAng = Math.atan2(sy, sx) + Math.PI * 0.25;
      drawFacetedGem(ctx, ox + sx * (2.2 * sc), oy + sy * (2.2 * sc), slim ? 3.6 : 5.6, slim ? 2.5 : 3.8, gemAng, p, glint);
      if (isUndivided && !slim) {
        // Chaos Undivided BR Slaanesh: graceful orchid-rose thorn filigree curling upward along lower-right flank + star catchlight
        strokeTubularScroll(function () {
          ctx.moveTo?.(ox - sx * 1.4, oy + sy * (armV * 0.86));
          ctx.bezierCurveTo?.(
            ox - sx * 8.0,
            oy + sy * 25.0,
            ox - sx * 9.0,
            oy + sy * 30.0,
            ox - sx * 3.5,
            oy + sy * 35.0
          );
        }, 1.45);
        drawStarSparkle(ctx, ox + sx * 0.4, oy + sy * 0.4, 4.4, (sim?.sheenPhase || 0) * 0.4, '#FDF2F8', 0.55 + glint * 0.42);
      }
      ctx.restore?.();
    } else if (arch === 'imperium-ceramite-seals') {
      // Heavy chiseled Artificer Ultramarine ceramite pauldron + 3D countersunk hex-bolts
      var pPts = [
        { x: ox - sx * 2.5, y: oy + sy * 9.0 },
        { x: ox + sx * 9.0, y: oy - sy * 2.5 },
        { x: ox + sx * (armH + 2), y: oy - sy * 2.0 },
        { x: ox + sx * (armH - 4), y: iy + sy * 1.3 },
        { x: ix + sx * 6.8, y: iy + sy * 1.3 },
        { x: ix + sx * 1.3, y: iy + sy * 6.8 },
        { x: ix + sx * 1.3, y: oy + sy * (armV - 4) },
        { x: ox - sx * 2.0, y: oy + sy * (armV + 2) },
      ];
      drawPolygonPlate(
        ctx,
        pPts,
        makeLinearGrad(ctx, ox, oy, ox + sx * armH, oy + sy * armV, [
          [0, '#2B59B8'],
          [0.45, '#193575'],
          [1, '#0C1B44'],
        ], p.ironPrimary),
        p.trimHighlight,
        p.trimDark,
        slim ? 1.3 : 1.9,
        patterns ? patterns.ultramarineCeramite : null,
        0.52
      );

      // Recessed armor panel seam groove + subtle silver-gold battle edge-wear micro-chips on pauldron
      if (!slim) {
        ctx.beginPath?.();
        ctx.moveTo?.(ox + sx * (armH - 8), oy + sy * 0.2);
        ctx.lineTo?.(ox + sx * 11, oy + sy * 0.2);
        ctx.lineTo?.(ox + sx * 0.2, oy + sy * 11);
        ctx.lineTo?.(ox + sx * 0.2, oy + sy * (armV - 8));
        ctx.lineWidth = 0.75;
        ctx.strokeStyle = 'rgba(5, 10, 28, 0.85)';
        ctx.stroke?.();

        // Micro edge-wear catchlight ticks along outer gold chamfer
        ctx.strokeStyle = 'rgba(255, 250, 224, 0.72)';
        ctx.lineWidth = 0.65;
        ctx.beginPath?.();
        ctx.moveTo?.(ox + sx * 15, oy - sy * 2.0);
        ctx.lineTo?.(ox + sx * 21, oy - sy * 2.0);
        ctx.moveTo?.(ox - sx * 2.0, oy + sy * 12);
        ctx.lineTo?.(ox - sx * 2.0, oy + sy * 17);
        ctx.stroke?.();
      }

      // Stepped burnished cathedral-gold shoulder armor cap
      var diagI = 0.70710678;
      var iux = -sx * diagI;
      var iuy = -sy * diagI;
      var ipx = -iuy;
      var ipy = iux;
      var ibx = ox + sx * 2.0;
      var iby = oy + sy * 2.0;
      var capReach = slim ? 6.2 : 10.2;
      var capW = slim ? 4.4 : 6.8;
      drawPolygonPlate(
        ctx,
        [
          { x: ibx + iux * capReach + ipx * (capW * 0.42), y: iby + iuy * capReach + ipy * (capW * 0.42) },
          { x: ibx + iux * capReach - ipx * (capW * 0.42), y: iby + iuy * capReach - ipy * (capW * 0.42) },
          { x: ibx + iux * 1.5 - ipx * capW, y: iby + iuy * 1.5 - ipy * capW },
          { x: ibx - sx * 1.0, y: iby - sy * 1.0 },
          { x: ibx + iux * 1.5 + ipx * capW, y: iby + iuy * 1.5 + ipy * capW },
        ],
        makeLinearGrad(ctx, ibx, iby, ibx + iux * capReach, iby + iuy * capReach, [
          [0, p.trimSecondary],
          [0.48, p.trimPrimary],
          [1, p.trimHighlight],
        ], p.trimPrimary),
        p.trimHighlight,
        p.trimDark,
        0.95,
        patterns ? patterns.burnishedGold : null,
        0.38
      );

      var hr = slim ? 1.25 : 1.65;
      drawHexBolt3D(ctx, ox + sx * 4.4, oy + sy * 4.4, hr, intensity, p);
      drawHexBolt3D(ctx, ox + sx * (armH * 0.65), oy + sy * 2.2, hr * 0.85, intensity, p);
      if (!slim) {
        drawHexBolt3D(ctx, ox + sx * 2.2, oy + sy * (armV * 0.68), hr * 0.85, intensity, p);
      }
    } else {
      // chaos-undivided-altar: Layered beveled blackened-iron & gold-rimmed Chaos daemon-claw clasps + warp fissure
      var cPts = [
        { x: ox, y: oy + sy * 7.5 },
        { x: ox + sx * 7.5, y: oy },
        { x: ox + sx * armH, y: oy },
        { x: ox + sx * (armH - 5), y: iy },
        { x: ix + sx * 5, y: iy },
        { x: ix, y: iy + sy * 5 },
        { x: ix, y: oy + sy * (armV - 5) },
        { x: ox, y: oy + sy * armV },
      ];
      drawPolygonPlate(
        ctx,
        cPts,
        makeLinearGrad(ctx, ox, oy, ox + sx * armH, oy + sy * armV, [
          [0, p.ironPrimary],
          [0.5, p.ironSecondary],
          [1, p.ironDark],
        ], p.ironSecondary),
        p.trimPrimary,
        p.trimDark,
        slim ? 1.2 : 1.7,
        patterns ? patterns.obsidianIron : null,
        0.48
      );

      // Crackling magenta-crimson warp fissure tucked beneath armor plate seam
      if (!slim) {
        var wfPulse = 0.5 + 0.5 * Math.sin((sim?.starPhase || 0) + (sx > 0 ? 0.5 : 2.1));
        ctx.beginPath?.();
        ctx.moveTo?.(ox + sx * 13, oy + sy * 0.4);
        ctx.lineTo?.(ox + sx * 0.4, oy + sy * 0.4);
        ctx.lineTo?.(ox + sx * 0.4, oy + sy * 13);
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = 'rgba(' + p.glowPrimaryRgb + ', ' + (0.32 + 0.34 * wfPulse).toFixed(2) + ')';
        ctx.stroke?.();
      }

      // Layered curved 3D faceted Chaos daemon-claw talons (central blade + wide splayed flanking curved spurs!)
      var cScale = slim ? 0.64 : 1.0;
      if (!slim) {
        // Flanking secondary curved gauntlet spurs sweeping clearly outside central claw
        drawPolygonPlate(
          ctx,
          [
            { x: ox + sx * 12.5, y: oy - sy * 1.0 },
            { x: ox + sx * 4.5, y: oy - sy * 9.5 },
            { x: ox - sx * 3.5, y: oy - sy * 15.8 },
            { x: ox - sx * 1.5, y: oy - sy * 7.2 },
            { x: ox + sx * 4.2, y: oy + sy * 1.5 },
          ],
          p.ironPrimary,
          p.trimHighlight,
          p.ironDark,
          0.85,
          patterns ? patterns.obsidianIron : null,
          0.42
        );
        drawPolygonPlate(
          ctx,
          [
            { x: ox - sx * 1.0, y: oy + sy * 12.5 },
            { x: ox - sx * 9.5, y: oy + sy * 4.5 },
            { x: ox - sx * 15.8, y: oy - sy * 3.5 },
            { x: ox - sx * 7.2, y: oy - sy * 1.5 },
            { x: ox + sx * 1.5, y: oy + sy * 4.2 },
          ],
          p.ironPrimary,
          p.trimHighlight,
          p.ironDark,
          0.85,
          patterns ? patterns.obsidianIron : null,
          0.42
        );
      }

      // Main central daemon-claw talon with 2-facet metallic shading + central gold spine
      var talonPts = [
        { x: ox - sx * (16.5 * cScale), y: oy - sy * (14.8 * cScale) },
        { x: ox - sx * (6.0 * cScale), y: oy - sy * (10.5 * cScale) },
        { x: ox + sx * (5.2 * cScale), y: oy - sy * (1.2 * cScale) },
        { x: ox + sx * (1.4 * cScale), y: oy + sy * (1.4 * cScale) },
        { x: ox - sx * (1.2 * cScale), y: oy + sy * (5.2 * cScale) },
        { x: ox - sx * (10.5 * cScale), y: oy - sy * (6.0 * cScale) },
      ];
      drawPolygonPlate(
        ctx,
        talonPts,
        makeLinearGrad(ctx, ox, oy, ox - sx * 16 * cScale, oy - sy * 14 * cScale, [
          [0, p.ironPrimary],
          [0.52, p.trimSecondary],
          [1, p.trimHighlight],
        ], p.trimPrimary),
        p.trimHighlight,
        p.trimDark,
        0.95,
        patterns ? patterns.burnishedGold : null,
        0.34
      );

      // Raised tarnished-gold spine ridge along talon
      ctx.beginPath?.();
      ctx.moveTo?.(ox + sx * 2.2, oy + sy * 2.2);
      ctx.quadraticCurveTo?.(ox - sx * (5.5 * cScale), oy - sy * (6.2 * cScale), ox - sx * (15.2 * cScale), oy - sy * (13.6 * cScale));
      ctx.lineWidth = slim ? 0.95 : 1.45;
      ctx.strokeStyle = p.trimHighlight;
      ctx.stroke?.();

      drawHexBolt3D(ctx, ox + sx * 4.6, oy + sy * 4.6, slim ? 1.15 : 1.5, intensity, p);
      if (!slim) {
        drawRivet(ctx, ox + sx * (armH * 0.62), oy + sy * 2.3, 1.25, intensity, p, false);
        drawRivet(ctx, ox + sx * 2.3, oy + sy * (armV * 0.64), 1.25, intensity, p, false);
      }
    }
    ctx.restore?.();
  }

  // Bespoke Left & Right Side Architecture (Obelisk Rune Pilasters / Chains & Forge Cracks / Depth Blight-Vines / Prism Pillars / Corset Filigree / Gothic Lancet Tracery)
  function drawFactionSideFlanks(ctx, doc, fx, fy, fw, fh, pal, sim, intensity, patterns) {
    var arch = pal.frameArch;
    var midY = fy + fh * 0.5;
    var clampH = Math.min(68, Math.max(30, fh * 0.68));
    var topY = midY - clampH * 0.5;
    var botY = midY + clampH * 0.5;

    ctx.save?.();
    for (var side = -1; side <= 1; side += 2) {
      var edgeX = side < 0 ? fx - 1.5 : fx + fw + 1.5;

      if (arch === 'khorne-brass-chains') {
        // 1. Charred scorched-iron side armor rib veined with molten crimson-amber forge fissures
        var ribX = side < 0 ? fx - 12.5 : fx + fw + 1.5;
        var ribW = 11.0;
        drawPolygonPlate(
          ctx,
          [
            { x: ribX + ribW * 0.5, y: topY - 4 },
            { x: ribX + ribW, y: topY + 3 },
            { x: ribX + ribW, y: botY - 3 },
            { x: ribX + ribW * 0.5, y: botY + 4 },
            { x: ribX, y: botY - 3 },
            { x: ribX, y: topY + 3 },
          ],
          pal.ironPrimary,
          pal.trimPrimary,
          pal.ironDark,
          1.0,
          patterns ? patterns.scorchedSlag : null,
          0.46
        );
        var fGlow = 0.5 + 0.5 * Math.sin(sim.furnacePhase + (side < 0 ? 0 : 1.7));
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath?.();
        ctx.moveTo?.(ribX + 3.0, topY + 7);
        ctx.lineTo?.(ribX + 7.6, topY + clampH * 0.34);
        ctx.lineTo?.(ribX + 3.6, midY);
        ctx.lineTo?.(ribX + 8.0, topY + clampH * 0.72);
        ctx.lineTo?.(ribX + 4.0, botY - 6);
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = 'rgba(185, 28, 28, ' + (0.36 + 0.36 * fGlow).toFixed(2) + ')';
        ctx.stroke?.();
        ctx.lineWidth = 1.1;
        ctx.strokeStyle = 'rgba(249, 115, 22, ' + (0.58 + 0.36 * fGlow).toFixed(2) + ')';
        ctx.stroke?.();
        ctx.lineWidth = 0.48;
        ctx.strokeStyle = 'rgba(254, 240, 138, ' + (0.42 + 0.44 * fGlow).toFixed(2) + ')';
        ctx.stroke?.();

        // 2. Heavy 3D cylindrical forged-iron chain anchored in bolted shackles on outer flank
        var chainX = edgeX + side * 16.5;
        var shackleTopY = topY + 3;
        var shackleBotY = botY - 3;
        drawPolygonPlate(
          ctx,
          [
            { x: edgeX + side * 9, y: shackleTopY - 3.8 },
            { x: chainX + side * 4.5, y: shackleTopY - 2.8 },
            { x: chainX + side * 4.5, y: shackleTopY + 2.8 },
            { x: edgeX + side * 9, y: shackleTopY + 3.8 },
          ],
          pal.ironPrimary,
          pal.trimHighlight,
          pal.trimDark,
          0.85
        );
        drawPolygonPlate(
          ctx,
          [
            { x: edgeX + side * 9, y: shackleBotY - 3.8 },
            { x: chainX + side * 4.5, y: shackleBotY - 2.8 },
            { x: chainX + side * 4.5, y: shackleBotY + 2.8 },
            { x: edgeX + side * 9, y: shackleBotY + 3.8 },
          ],
          pal.ironPrimary,
          pal.trimHighlight,
          pal.trimDark,
          0.85
        );
        drawHexBolt3D(ctx, chainX, shackleTopY, 1.35, intensity, pal);
        drawHexBolt3D(ctx, chainX, shackleBotY, 1.35, intensity, pal);

        var span = Math.max(20, shackleBotY - shackleTopY - 6);
        var linkCount = Math.max(4, Math.round(span / 8.5));
        for (var li = 0; li <= linkCount; li += 1) {
          var u = li / linkCount;
          var ly = lerp(shackleTopY + 3, shackleBotY - 3, u);
          var sag = Math.sin(u * Math.PI) * (1.6 + 0.55 * Math.sin(sim.swayPhase + side));
          drawChainLink(ctx, chainX + side * sag, ly, 0, 3.4, 5.2, 2.0, li % 2 === 0, pal, fGlow);
        }

        // Short hanging drop chain links off outer bottom flank (well outside composer!)
        var dropX = edgeX + side * 14.5;
        var dropY0 = fy + fh - 3;
        var swing = Math.sin(sim.swayPhase * 0.9 + (side < 0 ? 0.5 : 2.2)) * 1.4;
        drawChainLink(ctx, dropX + swing * 0.4, dropY0 + 5, 0.1 * swing, 2.9, 4.3, 1.75, true, pal, fGlow);
        drawChainLink(ctx, dropX + swing * 0.9, dropY0 + 12, 0.15 * swing, 2.7, 3.9, 1.65, false, pal, fGlow);
      } else if (arch === 'nurgle-blight-vines') {
        // Two-pass depth-weaving 80-station C2 gnarled blight-vine wrapping over/under eroded bronze side buttress
        var swayV = Math.sin(sim.vineSwayPhase + (side < 0 ? 0.2 : 2.1));
        var flankVinePts = [
          { x: edgeX + side * 1.5, y: topY - 4 },
          { x: edgeX + side * (14.5 + swayV * 1.5), y: topY + clampH * 0.28 },
          { x: edgeX + side * (4.5 - swayV * 1.2), y: midY },
          { x: edgeX + side * (15.5 + swayV * 1.6), y: topY + clampH * 0.74 },
          { x: edgeX + side * 1.5, y: botY + 4 },
        ];
        // Pass 1 (under buttress)
        drawBlightVineWeavePass(ctx, doc, flankVinePts, 3.5, 2.3, side * 1.4, Math.PI * 3.0, 0.6, 1, pal, patterns, false);

        // Eroded pitted bronze flank buttress
        var nbX = side < 0 ? fx - 12.5 : fx + fw + 1.5;
        var nbW = 11.0;
        drawPolygonPlate(
          ctx,
          [
            { x: nbX + nbW * 0.5, y: topY },
            { x: nbX + nbW, y: topY + 6 },
            { x: nbX + nbW, y: botY - 6 },
            { x: nbX + nbW * 0.5, y: botY },
            { x: nbX, y: botY - 6 },
            { x: nbX, y: topY + 6 },
          ],
          makeLinearGrad(ctx, nbX, topY, nbX + nbW, botY, [
            [0, pal.verdigrisDark],
            [0.5, '#222915'],
            [1, pal.ironDark],
          ], pal.ironSecondary),
          pal.verdigrisPrimary,
          pal.trimDark,
          1.0,
          patterns ? patterns.verdigrisBronze : null,
          0.54
        );
        // Corrosion pit hole in buttress
        ctx.fillStyle = '#0D1006';
        ctx.beginPath?.();
        ctx.arc?.(nbX + nbW * 0.5, midY - 12, 1.7, 0, Math.PI * 2);
        ctx.arc?.(nbX + nbW * 0.45, midY + 13, 1.35, 0, Math.PI * 2);
        ctx.fill?.();

        // Pass 2 (over buttress) + thorns + offshoot tendril + pustule cluster
        drawBlightVineWeavePass(ctx, doc, flankVinePts, 3.5, 2.3, side * 1.4, Math.PI * 3.0, 0.6, 2, pal, patterns, true);
        drawBlightVineWeavePass(
          ctx,
          doc,
          [
            { x: edgeX + side * (11 + swayV), y: midY - 4 },
            { x: edgeX + side * (22 + swayV * 1.8), y: midY + 4 },
            { x: edgeX + side * (28 + swayV * 2.2), y: midY + 12 },
          ],
          2.0,
          0.5,
          1.9,
          0,
          0,
          2,
          pal,
          patterns,
          true
        );
        drawPlaguePustuleCluster(ctx, edgeX + side * 7.5, midY, 0.78, sim.vineSwayPhase, pal);
      } else if (arch === 'tzeentch-astrolabe') {
        // Chased gold Egyptian chevron clasps at top & bottom of prism spine bar
        for (var capY = -1; capY <= 1; capY += 2) {
          var cyP = capY < 0 ? topY + 4 : botY - 4;
          drawPolygonPlate(
            ctx,
            [
              { x: edgeX + side * 4.5, y: cyP - 2.2 },
              { x: edgeX + side * 13.5, y: cyP },
              { x: edgeX + side * 4.5, y: cyP + 2.2 },
            ],
            pal.trimPrimary,
            pal.trimHighlight,
            pal.trimDark,
            0.7,
            patterns ? patterns.chasedEgyptianGold : null,
            0.35
          );
        }

        // Tall sculpted gold-bezel Thousand-Sons multi-faceted crystal prism pilasters
        ctx.beginPath?.();
        ctx.moveTo?.(edgeX + side * 9.5, topY + 4);
        ctx.lineTo?.(edgeX + side * 9.5, botY - 4);
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = pal.trimSecondary;
        ctx.stroke?.();

        var shardH = Math.min(19, clampH * 0.29);
        for (var si = -1; si <= 1; si += 1) {
          var sy = midY + si * (shardH * 1.18);
          var sx = edgeX + side * (si === 0 ? 12.5 : 9.5);
          var sw = si === 0 ? 6.6 : 5.0;
          var sh = si === 0 ? shardH * 0.56 : shardH * 0.45;
          var phaseShift = (Math.sin(sim.astrolabePhase * 2.2 + si * 1.4 + (side < 0 ? 0 : 1.7)) + 1) * 0.5;
          var cA = pal.prismRgbs[Math.abs(si) % pal.prismRgbs.length];
          var cB = pal.prismRgbs[(Math.abs(si) + 1) % pal.prismRgbs.length];
          var cC = pal.prismRgbs[(Math.abs(si) + 2) % pal.prismRgbs.length];

          // Gold bezel casing
          drawPolygonPlate(
            ctx,
            [
              { x: sx, y: sy - sh - 1.5 },
              { x: sx + side * (sw + 1.5), y: sy },
              { x: sx, y: sy + sh + 1.5 },
              { x: sx - side * (sw * 0.65 + 1.2), y: sy },
            ],
            pal.trimDark,
            pal.trimHighlight,
            pal.trimDark,
            0.85,
            patterns ? patterns.chasedEgyptianGold : null,
            0.35
          );

          // 4 internal refracting crystal facets (top-left bright, top-right cyan/violet, bottom-right deep sapphire, bottom-left caustic!)
          var fTop = { x: sx, y: sy - sh };
          var fOut = { x: sx + side * sw, y: sy };
          var fBot = { x: sx, y: sy + sh };
          var fIn = { x: sx - side * (sw * 0.58), y: sy };
          var fCtr = { x: sx + side * (sw * 0.14), y: sy - sh * 0.08 };
          var pFacets = [
            { pts: [fTop, fOut, fCtr], col: 'rgba(' + cA + ', ' + (0.78 + 0.18 * phaseShift).toFixed(2) + ')' },
            { pts: [fOut, fBot, fCtr], col: 'rgba(' + cB + ', 0.84)' },
            { pts: [fBot, fIn, fCtr], col: 'rgba(14, 14, 48, 0.92)' },
            { pts: [fIn, fTop, fCtr], col: 'rgba(' + cC + ', ' + (0.58 + 0.22 * phaseShift).toFixed(2) + ')' },
          ];
          for (var pf = 0; pf < pFacets.length; pf += 1) {
            tracePoly(ctx, pFacets[pf].pts);
            ctx.fillStyle = pFacets[pf].col;
            ctx.fill?.();
          }
          // Crisp internal facet specular ridge
          ctx.beginPath?.();
          ctx.moveTo?.(fTop.x, fTop.y);
          ctx.lineTo?.(fCtr.x, fCtr.y);
          ctx.lineTo?.(fBot.x, fBot.y);
          ctx.moveTo?.(fIn.x, fIn.y);
          ctx.lineTo?.(fCtr.x, fCtr.y);
          ctx.lineTo?.(fOut.x, fOut.y);
          ctx.lineWidth = 0.68;
          ctx.strokeStyle = 'rgba(232, 248, 255, 0.82)';
          ctx.stroke?.();
        }
      } else if (arch === 'slaanesh-baroque-gems') {
        // 3D tubular corset-laced double rose-gold thorny filigree ribs + central bezel-set faceted amethyst
        var ribX = edgeX + side * 10.5;
        function strokeCorsetRib(drawFn, lw, col, hi) {
          ctx.save?.();
          ctx.translate?.(0.8, 1.2);
          ctx.beginPath?.();
          drawFn();
          ctx.lineWidth = lw + 1.0;
          ctx.strokeStyle = 'rgba(4, 1, 6, 0.68)';
          ctx.stroke?.();
          ctx.restore?.();

          ctx.beginPath?.();
          drawFn();
          ctx.lineWidth = lw;
          ctx.strokeStyle = col;
          ctx.stroke?.();

          ctx.beginPath?.();
          drawFn();
          ctx.lineWidth = Math.max(0.5, lw * 0.35);
          ctx.strokeStyle = hi;
          ctx.stroke?.();
        }
        strokeCorsetRib(function () {
          ctx.moveTo?.(edgeX, topY);
          ctx.bezierCurveTo?.(ribX + side * 6.5, topY + clampH * 0.25, edgeX + side * 2, midY - 6, ribX, midY);
          ctx.bezierCurveTo?.(edgeX + side * 2, midY + 6, ribX + side * 6.5, botY - clampH * 0.25, edgeX, botY);
        }, 2.0, pal.trimPrimary, pal.trimHighlight);

        strokeCorsetRib(function () {
          ctx.moveTo?.(edgeX + side * 2, topY + 6);
          ctx.bezierCurveTo?.(edgeX + side * 2, midY - 12, ribX + side * 4.5, midY - 6, ribX - side * 2, midY);
          ctx.bezierCurveTo?.(ribX + side * 4.5, midY + 6, edgeX + side * 2, midY + 12, edgeX + side * 2, botY - 6);
        }, 1.35, pal.trimSecondary, pal.trimHighlight);

        var gemGlint = Math.pow(0.5 + 0.5 * Math.sin(sim.sheenPhase * 1.8 + (side < 0 ? 1.0 : 3.4)), 6);
        drawFacetedGem(ctx, ribX + side * 1.8, midY, 4.5, 3.2, side < 0 ? 0 : Math.PI, pal, gemGlint);

        // Delicate outer-flank rose-gold thorn tassel (well outside composer bottom bar!)
        var tY0 = fy + fh - 6;
        var tSway = Math.sin(sim.clothPhase * 0.7 + (side < 0 ? 0.3 : 1.9)) * 1.6;
        ctx.beginPath?.();
        ctx.moveTo?.(edgeX + side * 7.5, tY0);
        ctx.quadraticCurveTo?.(edgeX + side * (11.5 + tSway * 0.5), tY0 + 9, edgeX + side * (8.5 + tSway), tY0 + 18);
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = pal.trimPrimary;
        ctx.stroke?.();
        ctx.beginPath?.();
        ctx.arc?.(edgeX + side * (8.5 + tSway), tY0 + 18, 1.55, 0, Math.PI * 2);
        ctx.fillStyle = pal.gemHighlight;
        ctx.fill?.();
      } else if (arch === 'imperium-ceramite-seals') {
        // Stepped Gothic cathedral buttress pilasters with pointed lancet arch cutout & golden trefoil tracery
        var pilW = 14.5;
        var pilX = edgeX;
        var pilPts = [
          { x: pilX, y: topY - 4 },
          { x: pilX + side * (pilW * 0.75), y: topY - 2 },
          { x: pilX + side * pilW, y: topY + 6 },
          { x: pilX + side * pilW, y: botY - 6 },
          { x: pilX + side * (pilW * 0.75), y: botY + 2 },
          { x: pilX, y: botY + 4 },
        ];
        drawPolygonPlate(
          ctx,
          pilPts,
          makeLinearGrad(ctx, pilX, topY, pilX + side * pilW, botY, [
            [0, '#244A9B'],
            [0.5, '#132654'],
            [1, '#09122E'],
          ], pal.ironPrimary),
          pal.trimHighlight,
          pal.trimDark,
          1.4,
          patterns ? patterns.ultramarineCeramite : null,
          0.5
        );

        // Pointed Gothic lancet stained-glass arch with warm sanctuary halo & fine golden mullion + trefoil tracery
        var lx = pilX + side * (pilW * 0.48);
        var lancetH = Math.min(28, clampH * 0.48);
        if (isFn(ctx.createRadialGradient)) {
          var sGlow = ctx.createRadialGradient(lx, midY, 1, lx, midY, 14);
          sGlow.addColorStop(0, 'rgba(255, 232, 160, 0.34)');
          sGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = sGlow;
          ctx.beginPath?.();
          ctx.arc?.(lx, midY, 14, 0, Math.PI * 2);
          ctx.fill?.();
        }
        ctx.beginPath?.();
        ctx.moveTo?.(lx, midY - lancetH * 0.55);
        ctx.quadraticCurveTo?.(lx + side * 4.2, midY - lancetH * 0.15, lx + side * 3.6, midY + lancetH * 0.46);
        ctx.lineTo?.(lx - side * 3.6, midY + lancetH * 0.46);
        ctx.quadraticCurveTo?.(lx - side * 4.2, midY - lancetH * 0.15, lx, midY - lancetH * 0.55);
        ctx.closePath?.();
        ctx.fillStyle = makeLinearGrad(ctx, lx, midY - lancetH * 0.5, lx, midY + lancetH * 0.5, [
          [0, '#FFF8DC'],
          [0.45, pal.trimHighlight],
          [0.82, 'rgba(236, 193, 100, 0.78)'],
          [1, 'rgba(130, 88, 18, 0.52)'],
        ], pal.trimPrimary);
        ctx.fill?.();
        ctx.lineWidth = 0.9;
        ctx.strokeStyle = pal.trimDark;
        ctx.stroke?.();

        // Fine golden Gothic vertical mullion + upper rose trefoil ring inside lancet
        ctx.beginPath?.();
        ctx.moveTo?.(lx, midY - lancetH * 0.34);
        ctx.lineTo?.(lx, midY + lancetH * 0.45);
        ctx.moveTo?.(lx - side * 2.8, midY + lancetH * 0.06);
        ctx.lineTo?.(lx + side * 2.8, midY + lancetH * 0.06);
        ctx.lineWidth = 0.65;
        ctx.strokeStyle = pal.trimDark;
        ctx.stroke?.();

        ctx.beginPath?.();
        ctx.arc?.(lx, midY - lancetH * 0.18, 1.55, 0, Math.PI * 2);
        ctx.lineWidth = 0.65;
        ctx.strokeStyle = pal.trimDark;
        ctx.stroke?.();

        drawHexBolt3D(ctx, pilX + side * (pilW * 0.5), topY + 3.8, 1.35, intensity, pal);
        drawHexBolt3D(ctx, pilX + side * (pilW * 0.5), botY - 3.8, 1.35, intensity, pal);
      } else {
        // chaos-undivided-altar: Sculpted transitional obsidian-iron flank pilasters bridging all 4 Chaos Gods!
        // Left flank (-1): Upper Khorne crimson forge crack & forged iron chain -> Lower Nurgle corroded verdigris & creeping blight-tendril
        // Right flank (+1): Upper Tzeentch faceted cyan crystal prism -> Lower Slaanesh rose-gold Baroque thorn rib & mini amethyst gem
        var rPilW = 13.5;
        var rPts = [
          { x: edgeX, y: topY - 2 },
          { x: edgeX + side * (rPilW * 0.65), y: topY + 2 },
          { x: edgeX + side * rPilW, y: topY + 8 },
          { x: edgeX + side * rPilW, y: botY - 8 },
          { x: edgeX + side * (rPilW * 0.65), y: botY - 2 },
          { x: edgeX, y: botY + 2 },
        ];
        var upperGradCol = side < 0 ? '#361115' : '#162356';
        var lowerGradCol = side < 0 ? '#182819' : '#2C1135';
        drawPolygonPlate(
          ctx,
          rPts,
          makeLinearGrad(ctx, edgeX, topY, edgeX, botY, [
            [0, upperGradCol],
            [0.5, pal.ironSecondary],
            [1, lowerGradCol],
          ], pal.ironSecondary),
          pal.trimHighlight,
          pal.trimDark,
          1.2,
          patterns ? patterns.obsidianIron : null,
          0.48
        );

        var rxC = edgeX + side * (rPilW * 0.50);
        if (side < 0) {
          // Left Flank Upper Half: Khorne crimson-ember forge fissure + 2 forged iron chain links
          var kFlankPal = getChaosFourGodPalette('khorne', pal);
          var nFlankPal = getChaosFourGodPalette('nurgle', pal);
          var kfGlow = 0.5 + 0.5 * Math.sin(sim.furnacePhase + 0.4);
          ctx.beginPath?.();
          ctx.moveTo?.(rxC + 2.0, topY + 5);
          ctx.lineTo?.(rxC - 2.4, topY + clampH * 0.24);
          ctx.lineTo?.(rxC + 1.4, midY - 5);
          ctx.lineCap = 'round';
          ctx.lineWidth = 2.1;
          ctx.strokeStyle = 'rgba(220, 38, 38, ' + (0.42 + 0.34 * kfGlow).toFixed(2) + ')';
          ctx.stroke?.();
          ctx.lineWidth = 0.9;
          ctx.strokeStyle = 'rgba(255, 107, 53, ' + (0.65 + 0.3 * kfGlow).toFixed(2) + ')';
          ctx.stroke?.();
          drawChainLink(ctx, edgeX + side * 15.0, topY + 10, 0, 2.5, 4.0, 1.5, true, kFlankPal, kfGlow);
          drawChainLink(ctx, edgeX + side * 15.0, topY + 17.5, 0, 2.4, 3.8, 1.45, false, kFlankPal, kfGlow);

          // Left Flank Lower Half: Nurgle verdigris inlay + creeping thorny blight-tendril + mini plague pustule
          ctx.fillStyle = 'rgba(63, 143, 102, 0.48)';
          ctx.beginPath?.();
          ctx.arc?.(rxC, midY + clampH * 0.22, 2.6, 0, Math.PI * 2);
          ctx.fill?.();
          var swN = Math.sin(sim.vineSwayPhase + 0.8);
          drawBlightVineWeavePass(
            ctx,
            doc,
            [
              { x: edgeX + side * 2.0, y: midY + 4 },
              { x: edgeX + side * (14.0 + swN * 1.3), y: midY + clampH * 0.24 },
              { x: edgeX + side * 3.5, y: botY - 2 },
            ],
            2.3,
            0.75,
            1.6,
            0,
            0,
            2,
            nFlankPal,
            patterns,
            true
          );
          drawPlaguePustuleCluster(ctx, rxC - 1.5, botY - 10, 0.56, sim.vineSwayPhase, nFlankPal);
        } else {
          // Right Flank Upper Half: Tzeentch faceted cyan-sapphire crystal prism
          var tFlankPal = getChaosFourGodPalette('tzeentch', pal);
          var sFlankPal = getChaosFourGodPalette('slaanesh', pal);
          var pyT = midY - clampH * 0.23;
          drawPolygonPlate(
            ctx,
            [
              { x: rxC, y: pyT - 9.5 },
              { x: rxC + side * 5.8, y: pyT },
              { x: rxC, y: pyT + 9.5 },
              { x: rxC - side * 4.2, y: pyT },
            ],
            tFlankPal.trimDark,
            tFlankPal.trimHighlight,
            tFlankPal.trimDark,
            0.8,
            patterns ? patterns.chasedEgyptianGold : null,
            0.34
          );
          var tf1 = { x: rxC, y: pyT - 8.0 };
          var tf2 = { x: rxC + side * 4.4, y: pyT };
          var tf3 = { x: rxC, y: pyT + 8.0 };
          var tf4 = { x: rxC - side * 3.0, y: pyT };
          var tfM = { x: rxC + side * 0.7, y: pyT - 0.8 };
          tracePoly(ctx, [tf1, tf2, tfM]);
          ctx.fillStyle = 'rgba(25, 214, 255, 0.90)';
          ctx.fill?.();
          tracePoly(ctx, [tf2, tf3, tfM]);
          ctx.fillStyle = 'rgba(37, 99, 235, 0.88)';
          ctx.fill?.();
          tracePoly(ctx, [tf3, tf4, tfM]);
          ctx.fillStyle = 'rgba(14, 18, 56, 0.94)';
          ctx.fill?.();
          tracePoly(ctx, [tf4, tf1, tfM]);
          ctx.fillStyle = 'rgba(125, 211, 252, 0.78)';
          ctx.fill?.();

          // Right Flank Lower Half: Slaanesh Baroque rose-gold thorn rib + mini faceted amethyst gem
          ctx.beginPath?.();
          ctx.moveTo?.(edgeX + side * 2.0, midY + 4);
          ctx.bezierCurveTo?.(edgeX + side * 14.5, midY + clampH * 0.16, edgeX + side * 4.5, botY - 8, edgeX + side * 10.5, botY - 2);
          ctx.lineWidth = 1.9;
          ctx.strokeStyle = sFlankPal.trimPrimary;
          ctx.stroke?.();
          ctx.lineWidth = 0.7;
          ctx.strokeStyle = sFlankPal.trimHighlight;
          ctx.stroke?.();
          var gGlintR = Math.pow(0.5 + 0.5 * Math.sin(sim.sheenPhase * 1.7 + 1.2), 6);
          drawFacetedGem(ctx, rxC + side * 1.5, midY + clampH * 0.24, 3.8, 2.7, 0, sFlankPal, gGlintR);
        }

        // Central transitional Chaos gold collar rivet
        drawPolygonPlate(
          ctx,
          [
            { x: rxC - 4.8, y: midY - 3.6 },
            { x: rxC + 4.8, y: midY - 3.6 },
            { x: rxC + 5.6, y: midY },
            { x: rxC + 4.8, y: midY + 3.6 },
            { x: rxC - 4.8, y: midY + 3.6 },
            { x: rxC - 5.6, y: midY },
          ],
          pal.ironPrimary,
          pal.trimHighlight,
          pal.trimDark,
          0.85
        );
        drawRivet(ctx, rxC, midY, 1.4, intensity, pal, false);
        drawRivet(ctx, rxC, topY + 4.5, 1.1, intensity, pal, false);
        drawRivet(ctx, rxC, botY - 4.5, 1.1, intensity, pal, false);
      }
    }

    ctx.restore?.();
  }

  // Commanding Top-Center Faction Crest (74-88px wide, strictly inside SAFE_MARGIN=18)
  function drawFactionCenterCrest(ctx, mx, my, sim, focusMix, streamMix, pointerBoost, pal, patterns) {
    var p = pal || resolveChaosFramePalette(null, null);
    var arch = p.frameArch;
    ctx.save?.();
    var pulse = 0.5 + 0.5 * Math.sin(sim.starPhase);
    var glowAlpha = clamp(blendStateVal(0.28, 0.48, 0.78, focusMix, streamMix) + pointerBoost * 0.25, 0.12, 0.96);

    // Tight optical collar aura (<= 17px radius)
    if (isFn(ctx.createRadialGradient)) {
      var haloR = lerp(13, 17, clamp(streamMix + pointerBoost * 0.35, 0, 1));
      var hg = ctx.createRadialGradient(mx, my, 1, mx, my, haloR);
      hg.addColorStop(0, 'rgba(' + p.glowPrimaryRgb + ', ' + (glowAlpha * (0.48 + 0.2 * pulse)).toFixed(3) + ')');
      hg.addColorStop(0.55, 'rgba(' + p.glowSecondaryRgb + ', ' + (glowAlpha * 0.22).toFixed(3) + ')');
      hg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = hg;
      ctx.beginPath?.();
      ctx.arc?.(mx, my, haloR, 0, Math.PI * 2);
      ctx.fill?.();
    }

    if (arch === 'imperium-ceramite-seals' || p.sigil === 'aquila') {
      // Grand Sculpted ~88px Individually-Feathered Imperial Double-Headed Aquila on Studded Ultramarine Heraldic Shield
      drawPolygonPlate(
        ctx,
        [
          { x: mx - 28, y: my + 2 },
          { x: mx - 21, y: my - 10 },
          { x: mx + 21, y: my - 10 },
          { x: mx + 28, y: my + 2 },
          { x: mx + 13, y: my + 11 },
          { x: mx - 13, y: my + 11 },
        ],
        p.ironPrimary,
        p.trimHighlight,
        p.trimDark,
        1.15,
        patterns ? patterns.ultramarineCeramite : null,
        0.52
      );
      // Tiny golden heraldic border studs on gorget
      drawRivet(ctx, mx - 22, my + 2, 1.0, 0.8, p, false);
      drawRivet(ctx, mx + 22, my + 2, 1.0, 0.8, p, false);

      for (var side = -1; side <= 1; side += 2) {
        // 3 individually sculpted overlapping tiered wing feather rows (~88px total wingspan!)
        var tiers = [
          // Row 1: Primary outer sweeping pinions (reach = 44px -> 88px total!)
          [
            { ox: 4.5, oy: -4.2, tx: 44.0, ty: -13.0, bw: 2.3 },
            { ox: 4.5, oy: -2.0, tx: 40.5, ty: -8.6, bw: 2.2 },
            { ox: 4.5, oy: 0.2, tx: 36.5, ty: -4.2, bw: 2.1 },
            { ox: 4.5, oy: 2.4, tx: 31.8, ty: 0.0, bw: 2.0 },
            { ox: 4.5, oy: 4.4, tx: 26.5, ty: 4.0, bw: 1.9 },
          ],
          // Row 2: Middle covert feathers
          [
            { ox: 4.0, oy: -2.5, tx: 27.5, ty: -7.6, bw: 2.0 },
            { ox: 4.0, oy: -0.2, tx: 24.5, ty: -3.2, bw: 1.9 },
            { ox: 4.0, oy: 2.0, tx: 20.8, ty: 1.2, bw: 1.8 },
          ],
          // Row 3: Inner shoulder scapular feathers
          [
            { ox: 3.5, oy: -1.2, tx: 14.5, ty: -3.4, bw: 1.8 },
            { ox: 3.5, oy: 1.4, tx: 12.8, ty: 1.0, bw: 1.7 },
          ],
        ];
        for (var tr = 0; tr < tiers.length; tr += 1) {
          var row = tiers[tr];
          for (var fi = 0; fi < row.length; fi += 1) {
            var ft = row[fi];
            var x0 = mx + side * ft.ox;
            var y0 = my + ft.oy;
            var x1 = mx + side * ft.tx;
            var y1 = my + ft.ty;
            var fdx = x1 - x0;
            var fdy = y1 - y0;
            var flen = Math.max(1, Math.hypot(fdx, fdy));
            var fnx = -fdy / flen;
            var fny = fdx / flen;
            // Ensure upward/outward normal consistency
            var nSign = fny < 0 ? 1 : -1;
            var uxN = fnx * nSign;
            var uyN = fny * nSign;
            var fPts = [
              { x: x0 + uxN * ft.bw, y: y0 + uyN * ft.bw },
              { x: lerp(x0, x1, 0.72) + uxN * (ft.bw * 0.92), y: lerp(y0, y1, 0.72) + uyN * (ft.bw * 0.92) },
              { x: x1, y: y1 },
              { x: lerp(x0, x1, 0.72) - uxN * (ft.bw * 0.45), y: lerp(y0, y1, 0.72) - uyN * (ft.bw * 0.45) },
              { x: x0 - uxN * (ft.bw * 0.55), y: y0 - uyN * (ft.bw * 0.55) },
            ];
            drawPolygonPlate(
              ctx,
              fPts,
              makeLinearGrad(ctx, x0, y0, x1, y1, [
                [0, tr === 2 ? p.trimHighlight : p.trimPrimary],
                [0.65, tr === 0 ? p.trimPrimary : p.trimHighlight],
                [1, '#FFF9DB'],
              ], p.trimPrimary),
              p.trimHighlight,
              p.trimDark,
              0.68,
              patterns ? patterns.burnishedGold : null,
              0.32
            );
          }
        }

        // Twin proud eagle heads facing outward with golden crown crest, carved eye & sharper hooked beak
        ctx.beginPath?.();
        ctx.moveTo?.(mx + side * 1.8, my - 4.0);
        ctx.lineTo?.(mx + side * 4.4, my - 15.8);
        ctx.lineTo?.(mx + side * 6.8, my - 15.0);
        ctx.lineTo?.(mx + side * 5.8, my - 13.6);
        ctx.lineTo?.(mx + side * 12.2, my - 12.4);
        ctx.lineTo?.(mx + side * 10.6, my - 9.8);
        ctx.lineTo?.(mx + side * 9.8, my - 11.2);
        ctx.lineTo?.(mx + side * 7.6, my - 9.6);
        ctx.lineTo?.(mx + side * 5.6, my - 3.2);
        ctx.closePath?.();
        ctx.fillStyle = p.trimHighlight;
        ctx.fill?.();
        ctx.lineWidth = 0.72;
        ctx.strokeStyle = p.trimDark;
        ctx.stroke?.();
        // Carved eagle eye dot
        ctx.beginPath?.();
        ctx.arc?.(mx + side * 6.6, my - 12.2, 0.65, 0, Math.PI * 2);
        ctx.fillStyle = p.ironDark;
        ctx.fill?.();

        // Eagle tail talons
        ctx.beginPath?.();
        ctx.moveTo?.(mx + side * 2.2, my + 5.0);
        ctx.lineTo?.(mx + side * 8.4, my + 11.8);
        ctx.lineTo?.(mx + side * 4.2, my + 12.2);
        ctx.lineTo?.(mx + side * 1.4, my + 7.4);
        ctx.closePath?.();
        ctx.fillStyle = p.trimSecondary;
        ctx.fill?.();
      }
      // Central studded chest shield with glowing sanctum sapphire-gold jewel
      drawPolygonPlate(
        ctx,
        [
          { x: mx, y: my - 9.6 },
          { x: mx + 5.8, y: my - 1.5 },
          { x: mx + 3.6, y: my + 8.0 },
          { x: mx, y: my + 11.6 },
          { x: mx - 3.6, y: my + 8.0 },
          { x: mx - 5.8, y: my - 1.5 },
        ],
        p.ironPrimary,
        p.trimHighlight,
        p.trimDark,
        1.05,
        patterns ? patterns.ultramarineCeramite : null,
        0.5
      );
      ctx.beginPath?.();
      ctx.arc?.(mx, my + 0.5, 2.7 + 0.3 * pulse, 0, Math.PI * 2);
      ctx.fillStyle = p.coreGlow;
      ctx.fill?.();
      ctx.beginPath?.();
      ctx.arc?.(mx - 0.8, my - 0.4, 0.8, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill?.();
    } else if (arch === 'khorne-brass-chains' || p.sigil === 'khorne') {
      // Commanding ~80px Forged Hammered-Brass Mark of Khorne on riveted blackened-iron warplate gorget + twin horn-blades
      drawPolygonPlate(
        ctx,
        [
          { x: mx - 32, y: my + 3 },
          { x: mx - 23, y: my - 11 },
          { x: mx + 23, y: my - 11 },
          { x: mx + 32, y: my + 3 },
          { x: mx + 16, y: my + 11.5 },
          { x: mx - 16, y: my + 11.5 },
        ],
        p.ironDark,
        p.trimPrimary,
        p.trimDark,
        1.3,
        patterns ? patterns.scorchedSlag : null,
        0.5
      );
      drawHexBolt3D(ctx, mx - 23, my + 2, 1.25, 0.85, p);
      drawHexBolt3D(ctx, mx + 23, my + 2, 1.25, 0.85, p);

      // Twin jagged battle-notched forged brass horn-blades sweeping ~80px wide
      for (var ks = -1; ks <= 1; ks += 2) {
        drawPolygonPlate(
          ctx,
          [
            { x: mx + ks * 23, y: my - 3.5 },
            { x: mx + ks * 32, y: my - 8.6 },
            { x: mx + ks * 31.2, y: my - 6.2 },
            { x: mx + ks * 34, y: my - 9.8 },
            { x: mx + ks * 40, y: my - 13.5 },
            { x: mx + ks * 34, y: my - 2.0 },
            { x: mx + ks * 27, y: my + 3.0 },
          ],
          makeLinearGrad(ctx, mx + ks * 23, my, mx + ks * 40, my - 13, [
            [0, p.trimSecondary],
            [0.5, p.trimPrimary],
            [1, p.trimHighlight],
          ], p.trimPrimary),
          p.trimHighlight,
          p.trimDark,
          0.85,
          patterns ? patterns.hammeredBrass : null,
          0.36
        );
      }

      // High-relief angular Mark of Khorne in hammered brass
      var khPts = [
        { x: mx - 17.5, y: my - 15.0 },
        { x: mx - 12.0, y: my - 16.5 },
        { x: mx - 7.0, y: my - 8.5 },
        { x: mx + 7.0, y: my - 8.5 },
        { x: mx + 12.0, y: my - 16.5 },
        { x: mx + 17.5, y: my - 15.0 },
        { x: mx + 11.8, y: my - 3.6 },
        { x: mx + 15.6, y: my + 2.2 },
        { x: mx + 8.0, y: my + 4.0 },
        { x: mx + 9.8, y: my + 11.0 },
        { x: mx + 3.2, y: my + 11.0 },
        { x: mx, y: my + 13.2 },
        { x: mx - 3.2, y: my + 11.0 },
        { x: mx - 9.8, y: my + 11.0 },
        { x: mx - 8.0, y: my + 4.0 },
        { x: mx - 15.6, y: my + 2.2 },
        { x: mx - 11.8, y: my - 3.6 },
      ];
      drawPolygonPlate(
        ctx,
        khPts,
        makeLinearGrad(ctx, mx - 17, my - 16, mx + 17, my + 16, [
          [0, p.trimHighlight],
          [0.48, p.trimPrimary],
          [1, p.trimDark],
        ], p.trimPrimary),
        p.trimHighlight,
        p.trimDark,
        1.1,
        patterns ? patterns.hammeredBrass : null,
        0.42
      );

      // Recessed deep-crimson enamel inner core + chiseled brass forge-grate slit over glowing ember heart
      drawPolygonPlate(
        ctx,
        [
          { x: mx - 6.0, y: my - 5.4 },
          { x: mx + 6.0, y: my - 5.4 },
          { x: mx + 4.4, y: my + 7.6 },
          { x: mx - 4.4, y: my + 7.6 },
        ],
        p.oxbloodDark,
        p.glowPrimary,
        '#090102',
        0.95
      );
      var fCoreR = 4.2 + 0.55 * pulse;
      if (isFn(ctx.createRadialGradient)) {
        var fg = ctx.createRadialGradient(mx, my + 0.8, 0.2, mx, my + 0.8, fCoreR);
        fg.addColorStop(0, p.coreHot);
        fg.addColorStop(0.55, p.coreGlow);
        fg.addColorStop(1, p.oxbloodDark);
        ctx.fillStyle = fg;
      } else {
        ctx.fillStyle = p.coreGlow;
      }
      ctx.beginPath?.();
      ctx.arc?.(mx, my + 0.8, fCoreR, 0, Math.PI * 2);
      ctx.fill?.();
      // Vertical forged brass furnace grate bars
      ctx.strokeStyle = p.trimPrimary;
      ctx.lineWidth = 1.05;
      ctx.beginPath?.();
      ctx.moveTo?.(mx - 2.0, my - 4.0);
      ctx.lineTo?.(mx - 1.6, my + 6.2);
      ctx.moveTo?.(mx + 2.0, my - 4.0);
      ctx.lineTo?.(mx + 1.6, my + 6.2);
      ctx.stroke?.();
    } else if (arch === 'nurgle-blight-vines' || p.sigil === 'nurgle') {
      // ~74px Corroded Verdigris-Bronze Mark of Nurgle Censer with curling outer blight-tendrils & 3 glassy bile orbs
      for (var nSide = -1; nSide <= 1; nSide += 2) {
        drawBlightVineWeavePass(
          ctx,
          null,
          [
            { x: mx + nSide * 18, y: my + 2 },
            { x: mx + nSide * 29, y: my - 6 },
            { x: mx + nSide * 37, y: my - 2 },
          ],
          2.6,
          0.6,
          1.2,
          0,
          0,
          2,
          p,
          patterns,
          true
        );
      }

      drawPolygonPlate(
        ctx,
        [
          { x: mx - 26, y: my + 2 },
          { x: mx - 19, y: my - 12 },
          { x: mx, y: my - 17 },
          { x: mx + 19, y: my - 12 },
          { x: mx + 26, y: my + 2 },
          { x: mx + 15, y: my + 11.5 },
          { x: mx - 15, y: my + 11.5 },
        ],
        makeLinearGrad(ctx, mx - 24, my - 16, mx + 24, my + 12, [
          [0, p.verdigrisPrimary],
          [0.45, '#28301B'],
          [1, p.ironDark],
        ], p.ironSecondary),
        p.verdigrisPrimary,
        p.trimDark,
        1.25,
        patterns ? patterns.verdigrisBronze : null,
        0.56
      );
      drawRivet(ctx, mx - 18, my + 2, 1.15, 0.7, p, false);
      drawRivet(ctx, mx + 18, my + 2, 1.15, 0.7, p, false);

      var nPts = [
        { x: mx, y: my - 7.2 },
        { x: mx - 7.0, y: my + 5.2 },
        { x: mx + 7.0, y: my + 5.2 },
      ];
      for (var na = 0; na < 3; na += 1) {
        var angN = -Math.PI / 2 + (na * Math.PI * 2) / 3 + Math.PI / 3;
        var nux = Math.cos(angN);
        var nuy = Math.sin(angN);
        drawChaosArrowHead(ctx, mx + nux * 17.5, my + nuy * 17.5, nux, nuy, 5.4, 2.9, p.trimPrimary, p.trimDark, p.verdigrisPrimary);
      }
      for (var ni = 0; ni < 3; ni += 1) {
        var nc = nPts[ni];
        // Pitted corroded bronze ring
        ctx.beginPath?.();
        ctx.arc?.(nc.x, nc.y, 6.4, 0, Math.PI * 2);
        ctx.fillStyle = '#0B0F06';
        ctx.fill?.();
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = patterns && patterns.verdigrisBronze ? patterns.verdigrisBronze : p.trimPrimary;
        ctx.stroke?.();
        ctx.lineWidth = 1.25;
        ctx.strokeStyle = p.trimPrimary;
        ctx.stroke?.();

        // Deeply recessed glowing murky bile-emerald/amber censer orb with glassy wet catchlight
        var orbR = 3.8;
        if (isFn(ctx.createRadialGradient)) {
          var og = ctx.createRadialGradient(nc.x - 0.8, nc.y - 0.8, 0.2, nc.x, nc.y, orbR);
          og.addColorStop(0, p.coreHot);
          og.addColorStop(0.42, 'rgba(' + p.glowPrimaryRgb + ', ' + (0.78 + 0.2 * pulse).toFixed(2) + ')');
          og.addColorStop(0.85, '#254414');
          og.addColorStop(1, '#091105');
          ctx.fillStyle = og;
        } else {
          ctx.fillStyle = p.glowPrimary;
        }
        ctx.beginPath?.();
        ctx.arc?.(nc.x, nc.y, orbR, 0, Math.PI * 2);
        ctx.fill?.();

        ctx.beginPath?.();
        ctx.arc?.(nc.x - 1.1, nc.y - 1.1, 0.82, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(246, 254, 210, 0.78)';
        ctx.fill?.();
      }
    } else if (arch === 'tzeentch-astrolabe' || p.sigil === 'tzeentch') {
      // ~86px Sculpted Winged All-Seeing Eye of Tzeentch with 3-tier golden phoenix filigree wings & glossy wet eye
      for (var tw = -1; tw <= 1; tw += 2) {
        // 3 sweeping overlapping feather-flame wing blades (~86px total wingspan!)
        var tzWings = [
          [
            { x: mx + tw * 7.0, y: my + 2.5 },
            { x: mx + tw * 26.0, y: my + 5.2 },
            { x: mx + tw * 43.0, y: my - 6.8 },
            { x: mx + tw * 28.0, y: my - 3.6 },
            { x: mx + tw * 8.0, y: my - 2.0 },
          ],
          [
            { x: mx + tw * 7.5, y: my - 0.8 },
            { x: mx + tw * 23.0, y: my - 2.2 },
            { x: mx + tw * 33.5, y: my - 12.8 },
            { x: mx + tw * 21.0, y: my - 7.8 },
            { x: mx + tw * 7.5, y: my - 4.8 },
          ],
          [
            { x: mx + tw * 7.0, y: my - 3.2 },
            { x: mx + tw * 16.5, y: my - 6.2 },
            { x: mx + tw * 22.5, y: my - 15.2 },
            { x: mx + tw * 13.8, y: my - 10.2 },
            { x: mx + tw * 6.5, y: my - 5.6 },
          ],
        ];
        for (var wf = 0; wf < tzWings.length; wf += 1) {
          drawPolygonPlate(
            ctx,
            tzWings[wf],
            makeLinearGrad(ctx, mx, my - 14, mx + tw * 42, my + 6, [
              [0, p.trimHighlight],
              [0.55, p.trimPrimary],
              [1, p.trimSecondary],
            ], p.trimPrimary),
            p.trimHighlight,
            p.trimDark,
            0.78,
            patterns ? patterns.chasedEgyptianGold : null,
            0.38
          );
          // Engraved feather-quill center spine along each wing tier
          var qw = tzWings[wf];
          ctx.beginPath?.();
          ctx.moveTo?.(qw[0].x, (qw[0].y + qw[4].y) * 0.5);
          ctx.lineTo?.(lerp(qw[0].x, qw[2].x, 0.84), lerp((qw[0].y + qw[4].y) * 0.5, qw[2].y, 0.84));
          ctx.lineWidth = 0.65;
          ctx.strokeStyle = 'rgba(66, 32, 6, 0.72)';
          ctx.stroke?.();
        }
        // Curling iridescent cyan-magenta warpfire feather wisp tip
        ctx.beginPath?.();
        ctx.moveTo?.(mx + tw * 29, my - 7.5);
        ctx.quadraticCurveTo?.(mx + tw * 37, my - 14, mx + tw * 42, my - 10 + Math.sin(sim.astrolabePhase * 2 + tw) * 1.5);
        ctx.lineWidth = 1.1;
        ctx.strokeStyle = 'rgba(' + p.prismRgbs[tw < 0 ? 0 : 2] + ', 0.82)';
        ctx.stroke?.();
      }

      // Rotating graduated arcane halo behind Eye
      ctx.save?.();
      ctx.translate?.(mx, my);
      ctx.rotate?.(sim.astrolabePhase);
      ctx.beginPath?.();
      ctx.arc?.(0, 0, 15.2, 0, Math.PI * 2);
      ctx.lineWidth = 0.95;
      ctx.setLineDash?.([4.5, 3.0]);
      ctx.strokeStyle = 'rgba(' + p.prismRgbs[0] + ', 0.82)';
      ctx.stroke?.();
      ctx.setLineDash?.([]);
      ctx.restore?.();

      // Top diamond astral spire
      drawPolygonPlate(
        ctx,
        [
          { x: mx, y: my - 18.8 },
          { x: mx + 4.8, y: my - 9.4 },
          { x: mx, y: my - 6.2 },
          { x: mx - 4.8, y: my - 9.4 },
        ],
        p.trimHighlight,
        '#FFFFFF',
        p.trimDark,
        0.78,
        patterns ? patterns.chasedEgyptianGold : null,
        0.3
      );

      // Ornate Egyptian-gold almond crescent bezel
      ctx.beginPath?.();
      ctx.moveTo?.(mx - 12.2, my - 0.5);
      ctx.quadraticCurveTo?.(mx, my - 9.8, mx + 12.2, my - 0.5);
      ctx.quadraticCurveTo?.(mx, my + 8.8, mx - 12.2, my - 0.5);
      ctx.closePath?.();
      ctx.fillStyle = p.ironDark;
      ctx.fill?.();
      ctx.lineWidth = 1.75;
      ctx.strokeStyle = p.trimHighlight;
      ctx.stroke?.();

      // Photorealistic glossy wet All-Seeing Eye of Tzeentch
      drawEyePhotorealistic(
        ctx,
        mx,
        my - 0.5,
        7.6,
        5.0,
        '#22D3EE',
        '#F0ABFC',
        '#311068',
        0.4 + 0.4 * pulse,
        Math.sin(sim.astrolabePhase * 0.7) * 0.9,
        Math.cos(sim.astrolabePhase * 0.5) * 0.4,
        p.trimHighlight
      );
    } else if (arch === 'slaanesh-baroque-gems' || p.sigil === 'slaanesh') {
      // ~82px High-Jewelry Rose-Gold Mark of Slaanesh Crown
      for (var sw = -1; sw <= 1; sw += 2) {
        // Outer sweeping 3D tubular thorny baroque scrollwork (~82px span!)
        ctx.save?.();
        ctx.translate?.(0.9, 1.3);
        ctx.beginPath?.();
        ctx.moveTo?.(mx + sw * 7, my + 4.5);
        ctx.bezierCurveTo?.(mx + sw * 22, my + 8.5, mx + sw * 41, my - 4, mx + sw * 37, my - 13);
        ctx.bezierCurveTo?.(mx + sw * 31, my - 5, mx + sw * 19, my - 1.5, mx + sw * 7, my - 2);
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = 'rgba(4, 1, 6, 0.72)';
        ctx.stroke?.();
        ctx.restore?.();

        ctx.beginPath?.();
        ctx.moveTo?.(mx + sw * 7, my + 4.5);
        ctx.bezierCurveTo?.(mx + sw * 22, my + 8.5, mx + sw * 41, my - 4, mx + sw * 37, my - 13);
        ctx.bezierCurveTo?.(mx + sw * 31, my - 5, mx + sw * 19, my - 1.5, mx + sw * 7, my - 2);
        ctx.lineWidth = 2.0;
        ctx.strokeStyle = p.trimPrimary;
        ctx.stroke?.();
        ctx.lineWidth = 0.75;
        ctx.strokeStyle = p.trimHighlight;
        ctx.stroke?.();
      }

      // Continuous thorny rose-gold filigree halo with tiny radiating spikes behind upper spear ring
      ctx.beginPath?.();
      ctx.arc?.(mx, my - 5.5, 7.6, Math.PI * 0.85, Math.PI * 2.15);
      ctx.lineWidth = 0.95;
      ctx.strokeStyle = p.trimPrimary;
      ctx.stroke?.();
      for (var spk = 0; spk < 7; spk += 1) {
        var sa = Math.PI * 0.95 + (spk / 6) * Math.PI * 1.1;
        ctx.beginPath?.();
        ctx.moveTo?.(mx + Math.cos(sa - 0.08) * 7.5, my - 5.5 + Math.sin(sa - 0.08) * 7.5);
        ctx.lineTo?.(mx + Math.cos(sa) * 10.6, my - 5.5 + Math.sin(sa) * 10.6);
        ctx.lineTo?.(mx + Math.cos(sa + 0.08) * 7.5, my - 5.5 + Math.sin(sa + 0.08) * 7.5);
        ctx.closePath?.();
        ctx.fillStyle = p.trimHighlight;
        ctx.fill?.();
      }

      // Beveled ceremonial spear shaft
      drawPolygonPlate(
        ctx,
        [
          { x: mx, y: my - 17.5 },
          { x: mx + 3.4, y: my - 10.6 },
          { x: mx + 1.3, y: my - 10.6 },
          { x: mx + 1.3, y: my + 12.4 },
          { x: mx - 1.3, y: my + 12.4 },
          { x: mx - 1.3, y: my - 10.6 },
          { x: mx - 3.4, y: my - 10.6 },
        ],
        p.trimHighlight,
        '#FFFFFF',
        p.trimDark,
        0.7,
        patterns ? patterns.roseGoldSatin : null,
        0.34
      );

      // Upper halo ring + crossed ceremonial bar
      ctx.beginPath?.();
      ctx.arc?.(mx, my - 6.8, 4.4, 0, Math.PI * 2);
      ctx.lineWidth = 1.75;
      ctx.strokeStyle = p.trimPrimary;
      ctx.stroke?.();

      ctx.beginPath?.();
      ctx.moveTo?.(mx - 9.5, my + 8.0);
      ctx.lineTo?.(mx + 9.5, my + 8.0);
      ctx.lineWidth = 2.0;
      ctx.strokeStyle = p.trimPrimary;
      ctx.stroke?.();

      // Sweeping barbed crescent
      drawPolygonPlate(
        ctx,
        [
          { x: mx - 18.5, y: my - 5.2 },
          { x: mx - 10.0, y: my + 3.2 },
          { x: mx, y: my + 4.4 },
          { x: mx + 10.0, y: my + 3.2 },
          { x: mx + 18.5, y: my - 5.2 },
          { x: mx + 9.8, y: my + 6.4 },
          { x: mx, y: my + 8.2 },
          { x: mx - 9.8, y: my + 6.4 },
        ],
        makeLinearGrad(ctx, mx - 18, my - 4, mx + 18, my + 8, [
          [0, p.trimHighlight],
          [0.5, p.trimPrimary],
          [1, p.trimDark],
        ], p.trimPrimary),
        p.trimHighlight,
        p.trimDark,
        0.85,
        patterns ? patterns.roseGoldSatin : null,
        0.38
      );

      // Commanding centerpiece faceted magenta-amethyst jewel
      var cGlint = Math.pow(0.5 + 0.5 * Math.sin(sim.sheenPhase * 1.9), 5);
      drawFacetedGem(ctx, mx, my + 1.0, 5.6, 4.1, 0, p, cGlint);
    } else {
      // chaos-undivided-altar: ~78px Sculpted 3D 4-Quadrant 8-Pointed Star of Chaos on riveted octagonal obsidian-iron collar + 4-Gods Warp-Eye core
      drawPolygonPlate(
        ctx,
        [
          { x: mx - 29, y: my + 2 },
          { x: mx - 21, y: my - 11.5 },
          { x: mx + 21, y: my - 11.5 },
          { x: mx + 29, y: my + 2 },
          { x: mx + 15.5, y: my + 11.5 },
          { x: mx - 15.5, y: my + 11.5 },
        ],
        p.ironDark,
        p.trimPrimary,
        p.trimDark,
        1.25,
        patterns ? patterns.obsidianIron : null,
        0.52
      );
      drawRivet(ctx, mx - 20.5, my + 1.5, 1.35, 0.75, p, false);
      drawRivet(ctx, mx + 20.5, my + 1.5, 1.35, 0.75, p, false);

      // Four-Gods diagonal quadrant accent veins & glowing rune arcs (TL Crimson, BL Emerald, TR Cyan, BR Magenta)
      var quadHues = [
        { ang0: -Math.PI, ang1: -Math.PI * 0.5, col: '#DC2626', rgb: '220, 38, 38' },      // TL Khorne
        { ang0: Math.PI * 0.5, ang1: Math.PI, col: '#7CB342', rgb: '124, 179, 66' },      // BL Nurgle
        { ang0: -Math.PI * 0.5, ang1: 0, col: '#19D6FF', rgb: '25, 214, 255' },           // TR Tzeentch
        { ang0: 0, ang1: Math.PI * 0.5, col: '#EC4899', rgb: '236, 72, 153' },            // BR Slaanesh
      ];
      for (var qhi = 0; qhi < quadHues.length; qhi += 1) {
        var qh = quadHues[qhi];
        var qMid = (qh.ang0 + qh.ang1) * 0.5;
        ctx.beginPath?.();
        ctx.arc?.(mx, my, 12.2, qh.ang0 + 0.12, qh.ang1 - 0.12);
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = 'rgba(' + qh.rgb + ', ' + clamp(0.46 + 0.34 * pulse + pointerBoost * 0.2, 0.25, 0.92).toFixed(3) + ')';
        ctx.stroke?.();
        ctx.beginPath?.();
        ctx.moveTo?.(mx + Math.cos(qMid) * 6.5, my + Math.sin(qMid) * 6.5);
        ctx.lineTo?.(mx + Math.cos(qMid) * 12.8, my + Math.sin(qMid) * 12.8);
        ctx.lineWidth = 1.15;
        ctx.strokeStyle = qh.col;
        ctx.stroke?.();
      }

      // Slowly rotating finely graduated golden Chaos-rune halo ring
      ctx.save?.();
      ctx.translate?.(mx, my);
      ctx.rotate?.(sim.runeRotPhase);
      ctx.beginPath?.();
      ctx.arc?.(0, 0, 19.2, 0, Math.PI * 2);
      ctx.lineWidth = 0.95;
      ctx.setLineDash?.([4.2, 2.8]);
      ctx.strokeStyle = 'rgba(' + p.runeAccentRgb + ', ' + clamp(0.50 + 0.38 * streamMix + pointerBoost * 0.2, 0.25, 0.92).toFixed(3) + ')';
      ctx.stroke?.();
      ctx.setLineDash?.([]);
      for (var rg = 0; rg < 8; rg += 1) {
        var rga = (rg * Math.PI) / 4;
        ctx.beginPath?.();
        ctx.moveTo?.(Math.cos(rga) * 17.0, Math.sin(rga) * 17.0);
        ctx.lineTo?.(Math.cos(rga) * 20.2, Math.sin(rga) * 20.2);
        ctx.lineWidth = 0.75;
        ctx.strokeStyle = 'rgba(' + p.trimHighlightRgb + ', 0.74)';
        ctx.stroke?.();
      }
      ctx.restore?.();

      // 8-Pointed Star of Chaos (~78px across wide horizontal flare points, or hex/rune fallback)
      if (p.sigil === 'hex' || p.sigil === 'rune') {
        var sides = p.sigil === 'hex' ? 6 : 4;
        ctx.beginPath?.();
        for (var hs = 0; hs < sides; hs += 1) {
          var ha = (hs * Math.PI * 2) / sides - Math.PI / 2;
          var hx = mx + Math.cos(ha) * 15.5;
          var hy = my + Math.sin(ha) * 15.5;
          if (hs === 0) ctx.moveTo?.(hx, hy);
          else ctx.lineTo?.(hx, hy);
        }
        ctx.closePath?.();
        ctx.lineWidth = 1.9;
        ctx.strokeStyle = p.trimHighlight;
        ctx.stroke?.();
      } else {
        // Diagonal ray god hues: s=1 TR Tzeentch, s=3 BR Slaanesh, s=5 BL Nurgle, s=7 TL Khorne
        var diagGodColors = {
          1: { hi: '#5EE7FF', mid: '#19D6FF', dark: '#0E4E7A' },
          3: { hi: '#F9A8D4', mid: '#EC4899', dark: '#701A55' },
          5: { hi: '#BEF264', mid: '#7CB342', dark: '#2F5219' },
          7: { hi: '#FCA5A5', mid: '#DC2626', dark: '#6B1014' },
        };
        for (var s = 0; s < 8; s += 1) {
          var ang = (s * Math.PI) / 4 - Math.PI / 2;
          var ux = Math.cos(ang);
          var uy = Math.sin(ang);
          var isHoriz = s === 2 || s === 6;
          var isCardinal = s % 2 === 0;
          // Horizontal rays flare wide (~78px total span), top reaches -19px (inside SAFE_MARGIN!)
          var reach = isHoriz ? 39.0 : s === 4 ? 13.0 : s === 0 ? 19.0 : 15.2;
          var tipX = mx + ux * reach;
          var tipY = my + uy * reach;
          var pxS = -uy;
          var pyS = ux;
          var shW = isCardinal ? 1.5 : 1.15;
          var dg = diagGodColors[s] || null;

          ctx.beginPath?.();
          ctx.moveTo?.(mx + ux * 5.2 + pxS * shW, my + uy * 5.2 + pyS * shW);
          ctx.lineTo?.(tipX - ux * 3.0, tipY - uy * 3.0);
          ctx.lineTo?.(mx + ux * 5.2, my + uy * 5.2);
          ctx.closePath?.();
          ctx.fillStyle = dg ? dg.hi : p.trimHighlight;
          ctx.fill?.();

          ctx.beginPath?.();
          ctx.moveTo?.(mx + ux * 5.2, my + uy * 5.2);
          ctx.lineTo?.(tipX - ux * 3.0, tipY - uy * 3.0);
          ctx.lineTo?.(mx + ux * 5.2 - pxS * shW, my + uy * 5.2 - pyS * shW);
          ctx.closePath?.();
          ctx.fillStyle = dg ? dg.dark : p.trimDark;
          ctx.fill?.();

          drawChaosArrowHead(
            ctx,
            tipX,
            tipY,
            ux,
            uy,
            isCardinal ? 6.4 : 5.0,
            isCardinal ? 3.3 : 2.75,
            dg ? dg.hi : p.trimHighlight,
            dg ? dg.mid : p.trimSecondary,
            dg ? dg.hi : 'rgba(' + p.trimHighlightRgb + ', 0.78)'
          );
        }
      }

      // Photorealistic swirling 4-Gods Warp-Eye vortex core in octagonal collar
      ctx.beginPath?.();
      ctx.arc?.(mx, my, 6.6, 0, Math.PI * 2);
      ctx.fillStyle = '#09050D';
      ctx.fill?.();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = p.trimPrimary;
      ctx.stroke?.();

      // Rotating 4-Gods chromatic iris ring in C1 motion
      ctx.save?.();
      ctx.translate?.(mx, my);
      ctx.rotate?.(sim.runeRotPhase * 1.4);
      var irisArcs = ['#DC2626', '#7CB342', '#19D6FF', '#EC4899'];
      for (var ia = 0; ia < 4; ia += 1) {
        var ia0 = (ia * Math.PI) / 2;
        ctx.beginPath?.();
        ctx.arc?.(0, 0, 4.7, ia0 + 0.08, ia0 + Math.PI * 0.5 - 0.08);
        ctx.lineWidth = 1.65;
        ctx.strokeStyle = irisArcs[ia];
        ctx.stroke?.();
      }
      ctx.restore?.();

      drawEyePhotorealistic(
        ctx,
        mx,
        my,
        3.4,
        3.2,
        '#F3C86B',
        '#FFF8DC',
        '#9C6D2C',
        0.38 + 0.35 * pulse,
        Math.sin(sim.starPhase * 0.5) * 0.45,
        Math.cos(sim.starPhase * 0.4) * 0.32,
        p.trimHighlight
      );
    }
    ctx.restore?.();
  }

  // Tight crisp rail-hugging plasma/lightning crackle (zero stray floating hairlines!)
  function drawRailEnergyArc(ctx, x0, y0, x1, y1, seedVal, alpha, rgb, hotRgb) {
    if (alpha <= 0.02) return;
    ctx.save?.();
    var segs = 6;
    var dx = x1 - x0;
    var dy = y1 - y0;
    var len = Math.max(1, Math.hypot(dx, dy));
    var nx = -dy / len;
    var ny = dx / len;
    var pts = [{ x: x0, y: y0 }];
    for (var i = 1; i < segs; i += 1) {
      var u = i / segs;
      var jitter = (hash01(seedVal + i * 3.17) - 0.5) * 6.5 * Math.sin(u * Math.PI);
      pts.push({ x: x0 + dx * u + nx * jitter, y: y0 + dy * u + ny * jitter });
    }
    pts.push({ x: x1, y: y1 });

    ctx.beginPath?.();
    ctx.moveTo?.(pts[0].x, pts[0].y);
    for (var j = 1; j < pts.length; j += 1) {
      ctx.lineTo?.(pts[j].x, pts[j].y);
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = 'rgba(' + rgb + ', ' + (alpha * 0.38).toFixed(3) + ')';
    ctx.stroke?.();

    ctx.lineWidth = 0.95;
    ctx.strokeStyle = 'rgba(' + (hotRgb || '255, 232, 255') + ', ' + clamp(alpha * 0.92, 0.08, 0.96).toFixed(3) + ')';
    ctx.stroke?.();
    ctx.restore?.();
  }

  function createAltarWisps() {
    return [
      { id: 'W0', edge: 'left', u0: 0.22, dir: 1, phase: 0.2, speed: 0.92, amp: 2.6 },
      { id: 'W1', edge: 'left', u0: 0.72, dir: -1, phase: 1.7, speed: 0.84, amp: 2.4 },
      { id: 'W2', edge: 'right', u0: 0.24, dir: -1, phase: 2.9, speed: 0.96, amp: 2.6 },
      { id: 'W3', edge: 'right', u0: 0.74, dir: 1, phase: 4.1, speed: 0.88, amp: 2.5 },
      { id: 'W4', edge: 'bottom-left', u0: 0.16, dir: 1, phase: 0.9, speed: 1.02, amp: 1.8 },
      { id: 'W5', edge: 'bottom-right', u0: 0.84, dir: -1, phase: 3.5, speed: 1.06, amp: 1.8 },
      { id: 'W6', edge: 'top-left', u0: 0.22, dir: 1, phase: 2.2, speed: 0.94, amp: 1.8 },
      { id: 'W7', edge: 'top-right', u0: 0.78, dir: -1, phase: 5.0, speed: 0.90, amp: 1.8 },
    ];
  }

  function createAltarEmbers() {
    var out = [];
    for (var i = 0; i < ALTAR_EMBER_COUNT; i += 1) {
      out.push({
        id: 'E' + i,
        t0: (i * 0.071) % 1,
        perimFrac: (i * 0.137 + 0.05) % 1,
        speed: 0.36 + (i % 4) * 0.08,
        drift: 2.2 + (i % 3) * 1.1,
        riseMax: 9.0 + (i % 4) * 2.5,
        size: 1.05 + (i % 3) * 0.42,
        phase: i * 1.13,
      });
    }
    return out;
  }

  function computeMotionAnchor(ws, fx, fy, fw, fh, sim, safeBounds, arch) {
    var ph = sim.wispPhase * ws.speed + ws.phase;
    var activePh = ph;
    if (arch === 'nurgle-blight-vines') activePh = sim.vineSwayPhase * ws.speed + ws.phase;
    else if (arch === 'imperium-ceramite-seals') activePh = sim.clothPhase * ws.speed + ws.phase;
    else if (arch === 'tzeentch-astrolabe') activePh = sim.astrolabePhase * 2.2 * ws.speed + ws.phase;
    else if (arch === 'slaanesh-baroque-gems') activePh = sim.sheenPhase * 1.4 * ws.speed + ws.phase;
    else if (arch === 'khorne-brass-chains') activePh = sim.furnacePhase * ws.speed + ws.phase;

    var px = fx;
    var py = fy;
    if (ws.edge === 'left') {
      px = fx - 10.5 - Math.sin(activePh + 1.5) * ws.amp;
      py = fy + fh * ws.u0 + Math.cos(activePh * 0.7) * 1.2;
    } else if (ws.edge === 'right') {
      px = fx + fw + 10.5 + Math.sin(activePh + 1.5) * ws.amp;
      py = fy + fh * ws.u0 + Math.cos(activePh * 0.7) * 1.2;
    } else if (ws.edge === 'bottom-left' || ws.edge === 'bottom-right') {
      px = fx + fw * ws.u0 + Math.cos(activePh * 0.8) * 1.4;
      py = fy + fh + 3.2 + Math.sin(activePh + 1.1) * ws.amp;
    } else {
      px = fx + fw * ws.u0 + Math.cos(activePh * 0.8) * 1.4;
      py = fy - 3.4 - Math.sin(activePh + 1.1) * ws.amp;
    }
    return {
      id: ws.id,
      x: Number(clamp(px, safeBounds.minX, safeBounds.maxX).toFixed(2)),
      y: Number(clamp(py, safeBounds.minY, safeBounds.maxY).toFixed(2)),
      phase: Number((activePh % (Math.PI * 2)).toFixed(3)),
    };
  }

  /* ==========================================================================
   * 1. Living Faction Chat Dialog Ornaments (#orca-prism-chaos-chat-canvas)
   * ========================================================================== */
  function createChaosChatWarpController(options) {
    var opts = options || {};
    var doc = opts.doc || (typeof document !== 'undefined' ? document : null);
    var win = opts.win || (typeof window !== 'undefined' ? window : G);
    var isMotionReduced = isFn(opts.isMotionReduced) ? opts.isMotionReduced : function () { return false; };
    var isDestroyed = isFn(opts.isDestroyed) ? opts.isDestroyed : function () { return false; };
    var runGuardedMut = isFn(opts.runGuardedMut) ? opts.runGuardedMut : function (fn) { return fn(); };
    var onStateChange = isFn(opts.onStateChange) ? opts.onStateChange : null;
    var sharedSim = opts.sim || null;

    if (!doc || !isFn(doc.createElement)) {
      var emptyChatState = function () {
        return {
          mounted: false,
          visible: false,
          animating: false,
          trackedTargets: 0,
          cornerCount: 0,
          wispCount: 0,
          emberCount: 0,
          frameCount: 0,
          frameArch: null,
          clipRect: null,
          canvasSize: { width: 0, height: 0 },
          motionSnapshot: null,
        };
      };
      return {
        sync: function () {},
        setState: function () {},
        advanceTime: function () {},
        drawFrame: function () {},
        getState: emptyChatState,
        getDebugState: emptyChatState,
        dispose: function () {},
      };
    }

    var disposed = false;
    var streaming = Boolean(opts.streaming);
    var reducedMotion = Boolean(opts.reducedMotion || isMotionReduced());
    var performanceMode = typeof opts.performanceMode === 'string' ? opts.performanceMode : 'balanced';
    var motionLevel = typeof opts.motionLevel === 'string' ? opts.motionLevel : 'ultra';
    var rawFrameStyle = opts.frameStyle && typeof opts.frameStyle === 'object' ? opts.frameStyle : null;
    var frameVariant = typeof opts.composerFrameVariant === 'string' ? opts.composerFrameVariant : null;
    var palette = resolveChaosFramePalette(rawFrameStyle, frameVariant);

    var canvasEl = null;
    var ctx = null;
    var ro = null;
    var layoutRaf = 0;
    var animRaf = 0;
    var lastFrameAt = 0;
    var frameCount = 0;
    var lastSizeSig = '';
    var curVisible = false;
    var curClipRect = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
    var trackedTargetsCount = 0;
    var curCornerCount = 0;
    var curWispCount = 0;
    var curEmberCount = 0;
    var lastMotionSnapshot = { wisps: [], embers: [] };

    var localSim = sharedSim || createChaosSimState(false, streaming);
    var targetSeeds = typeof WeakMap === 'function' ? new WeakMap() : null;
    var seedSeq = 0;

    var rAF =
      (win && isFn(win.requestAnimationFrame) && win.requestAnimationFrame.bind(win)) ||
      (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null);
    var cAF =
      (win && isFn(win.cancelAnimationFrame) && win.cancelAnimationFrame.bind(win)) ||
      (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : null);

    function getTargetSeed(el, kind) {
      if (targetSeeds && targetSeeds.has(el)) return targetSeeds.get(el);
      seedSeq += 1;
      var s = {
        id: 'C' + seedSeq,
        kind: kind,
        variant: seedSeq % 3,
        phaseOffset: (seedSeq * 1.43) % (Math.PI * 2),
      };
      if (targetSeeds) targetSeeds.set(el, s);
      return s;
    }

    function getViewportSize() {
      var vw = Number(win?.innerWidth) || Number(doc?.documentElement?.clientWidth) || 1280;
      var vh = Number(win?.innerHeight) || Number(doc?.documentElement?.clientHeight) || 800;
      return { width: Math.max(1, Math.round(vw)), height: Math.max(1, Math.round(vh)) };
    }

    function findScrollContainer(sampleEl) {
      var explicit = doc.querySelector?.('[data-native-chat-scroll]');
      if (explicit && isElementVisible(explicit)) return explicit;
      var cur = sampleEl ? sampleEl.parentElement : null;
      var getCS = win && isFn(win.getComputedStyle) ? win.getComputedStyle.bind(win) : null;
      while (cur && cur !== doc.documentElement && cur !== doc.body) {
        if (getCS) {
          var cs = safe(function () { return getCS(cur); });
          var oy = cs ? cs.overflowY : '';
          if ((oy === 'auto' || oy === 'scroll') && isElementVisible(cur)) return cur;
        }
        cur = cur.parentElement;
      }
      var root = doc.querySelector?.('[data-native-chat-root]');
      if (root && isElementVisible(root)) return root;
      return null;
    }

    function isOverlayAnchorVisible(el, minW, minH, allowAncestorAriaHidden) {
      if (!el || !el.isConnected) return false;
      if (el.hidden || el.getAttribute?.('aria-hidden') === 'true') return false;
      var st = el.style;
      if (st && (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0')) return false;
      if (!allowAncestorAriaHidden && el.closest?.('[hidden], [aria-hidden="true"]')) return false;
      if (allowAncestorAriaHidden && el.closest?.('[hidden]')) return false;
      var r = normalizeRect(el.getBoundingClientRect?.());
      return Boolean(r && r.width >= (minW || 8) && r.height >= (minH || 8));
    }

    function computeClipRect(sampleEl) {
      var vp = getViewportSize();
      var left = 0;
      var top = 0;
      var right = vp.width;
      var bottom = vp.height;

      var scrollEl = findScrollContainer(sampleEl);
      if (scrollEl) {
        var sr = normalizeRect(scrollEl.getBoundingClientRect?.());
        if (sr && sr.width >= 40 && sr.height >= 40) {
          left = Math.max(left, sr.left);
          top = Math.max(top, sr.top);
          right = Math.min(right, sr.right);
          bottom = Math.min(bottom, sr.bottom);
        }
      }

      var tabStrip = doc.querySelector?.('[data-tab-group-strip-id]');
      if (tabStrip && isElementVisible(tabStrip)) {
        var tr = normalizeRect(tabStrip.getBoundingClientRect?.());
        if (tr && tr.bottom > top && tr.bottom < bottom - 40) {
          top = Math.max(top, tr.bottom + 1);
        }
      }

      var dockEl = doc.querySelector?.('[data-native-chat-dock]');
      if (dockEl && isElementVisible(dockEl)) {
        var dr = normalizeRect(dockEl.getBoundingClientRect?.());
        if (dr && dr.top > top + 40) {
          bottom = Math.min(bottom, dr.top - 2);
        }
      }

      var frameOverhangPx = 20;
      var rawFrameOverhangVar = safe(function () {
        return doc.documentElement?.style?.getPropertyValue?.('--orca-composer-frame-top-overhang');
      });
      if (rawFrameOverhangVar) {
        var parsedFrameOverhang = parseFloat(rawFrameOverhangVar);
        if (Number.isFinite(parsedFrameOverhang) && parsedFrameOverhang >= 0) {
          frameOverhangPx = Math.max(10, parsedFrameOverhang);
        }
      }

      var composerTopRef = vp.height;
      var composer = doc.querySelector?.('.native-chat-composer-card');
      if (composer && isElementVisible(composer)) {
        var cr = normalizeRect(composer.getBoundingClientRect?.());
        if (cr && cr.top > top + 40) {
          composerTopRef = cr.top;
          bottom = Math.min(bottom, cr.top - Math.max(10, frameOverhangPx + 2));
        }
      }

      // Clamp strictly above awake docked mascots above the composer (ignore actively dragged or yielded actors)
      var mascotNodes = safe(function () {
        return doc.querySelectorAll?.('.orca-custom-mascot-actor, .ag-v2-mascot-actor');
      }) || [];
      for (var mi = 0; mi < mascotNodes.length; mi += 1) {
        var mEl = mascotNodes[mi];
        if (!mEl || mEl.getAttribute?.('data-dragging') === '1') continue;
        if (mEl.getAttribute?.('data-orca-mascot-yield') === '1') continue;
        var spriteChild = mEl.querySelector?.('.orca-custom-mascot-sprite, .orca-custom-mascot-sheet');
        var mRectEl = (spriteChild && isOverlayAnchorVisible(spriteChild, 8, 8, true)) ? spriteChild : mEl;
        if (!isOverlayAnchorVisible(mRectEl, 8, 8, true)) continue;
        var mr = normalizeRect(mRectEl.getBoundingClientRect?.());
        if (!mr || mr.top < composerTopRef - 130) continue;
        if (mr.top > top + 40) {
          bottom = Math.min(bottom, mr.top - 2);
        }
      }

      // Clamp strictly above visible Orca floating status/worker/jump-latest pills & task tray bars
      var pillNodes = safe(function () {
        return doc.querySelectorAll?.('[data-worker-dock-chip], [data-native-chat-background-tasks] [role="status"], [data-native-chat-jump-latest][data-shown="true"], [data-composer-tray-row], [data-native-chat-composer-tray-stack]');
      }) || [];
      for (var pi = 0; pi < pillNodes.length; pi += 1) {
        var pEl = pillNodes[pi];
        if (!pEl || pEl.hasAttribute?.('inert')) continue;
        if (pEl.hasAttribute?.('data-native-chat-jump-latest') && pEl.getAttribute?.('data-shown') !== 'true') continue;
        if (!isOverlayAnchorVisible(pEl, 12, 12, false)) continue;
        var pr = normalizeRect(pEl.getBoundingClientRect?.());
        if (pr && pr.top > top + 40) {
          bottom = Math.min(bottom, pr.top - 2);
        }
      }

      var statusBar = doc.querySelector?.('[data-orca-status-bar]');
      if (statusBar && isElementVisible(statusBar)) {
        var sb = normalizeRect(statusBar.getBoundingClientRect?.());
        if (sb && sb.top > top + 40) {
          bottom = Math.min(bottom, sb.top - 2);
        }
      }

      return {
        left: Math.round(left),
        top: Math.round(top),
        right: Math.round(right),
        bottom: Math.round(bottom),
        width: Math.max(0, Math.round(right - left)),
        height: Math.max(0, Math.round(bottom - top)),
      };
    }

    function collectVisibleTargets() {
      var scope = doc.querySelector?.('[data-native-chat-root]') || doc;
      if (!scope || !isFn(scope.querySelectorAll)) {
        return { targets: [], clipRect: computeClipRect(null) };
      }

      var raw = [];
      var seen = new Set();
      for (var d = 0; d < CHAT_TARGET_DEFS.length; d += 1) {
        var def = CHAT_TARGET_DEFS[d];
        var nodes = safe(function () { return scope.querySelectorAll(def.selector); }) || [];
        for (var i = 0; i < nodes.length; i += 1) {
          var el = nodes[i];
          if (!el || seen.has(el) || !isElementVisible(el)) continue;
          seen.add(el);
          raw.push({ el: el, def: def, rect: normalizeRect(el.getBoundingClientRect()) });
        }
      }

      var clipRect = computeClipRect(raw[0]?.el || null);
      if (clipRect.width <= 12 || clipRect.height <= 12) {
        return { targets: [], clipRect: clipRect };
      }

      var pad = 16;
      var visible = [];
      for (var j = 0; j < raw.length; j += 1) {
        var item = raw[j];
        var r = item.rect;
        if (
          r.right + pad <= clipRect.left ||
          r.left - pad >= clipRect.right ||
          r.bottom + pad <= clipRect.top ||
          r.top - pad >= clipRect.bottom
        ) {
          continue;
        }
        var visTop = Math.max(r.top, clipRect.top);
        var visBot = Math.min(r.bottom, clipRect.bottom);
        var visRatio = clamp((visBot - visTop) / Math.max(1, r.height), 0, 1);
        visible.push({
          el: item.el,
          kind: item.def.kind,
          radius: item.def.radius,
          slim: item.def.slim,
          rect: r,
          visRatio: visRatio,
        });
      }

      if (visible.length > MAX_CHAT_TARGETS) {
        visible.sort(function (a, b) {
          var scoreA = a.visRatio * 1000 + a.rect.top * 0.25;
          var scoreB = b.visRatio * 1000 + b.rect.top * 0.25;
          return scoreB - scoreA;
        });
        visible.length = MAX_CHAT_TARGETS;
      }

      return { targets: visible, clipRect: clipRect };
    }

    function ensureCanvas() {
      if (canvasEl && canvasEl.isConnected) return;
      runGuardedMut(function () {
        var existing = doc.getElementById?.(CHAT_CANVAS_ID);
        if (existing) existing.remove?.();
        canvasEl = doc.createElement('canvas');
        canvasEl.id = CHAT_CANVAS_ID;
        canvasEl.className = 'orca-wh-chat-canvas';
        canvasEl.setAttribute('aria-hidden', 'true');
        canvasEl.setAttribute('data-orca-prism-owned', '1');
        canvasEl.setAttribute('data-orca-prism-chaos-chat', '1');
        if (canvasEl.style) {
          canvasEl.style.position = 'fixed';
          canvasEl.style.inset = '0';
          canvasEl.style.left = '0';
          canvasEl.style.top = '0';
          canvasEl.style.pointerEvents = 'none';
          canvasEl.style.zIndex = '2';
        }
        ctx = isFn(canvasEl.getContext) ? canvasEl.getContext('2d') : null;
        var target = doc.body || doc.documentElement;
        target?.appendChild?.(canvasEl);
      });
    }

    function syncCanvasSize(vp, dpr) {
      if (!canvasEl) return;
      var sig = vp.width + ':' + vp.height + ':' + dpr;
      if (sig === lastSizeSig) return;
      lastSizeSig = sig;
      runGuardedMut(function () {
        canvasEl.width = Math.round(vp.width * dpr);
        canvasEl.height = Math.round(vp.height * dpr);
        if (canvasEl.style) {
          canvasEl.style.width = vp.width + 'px';
          canvasEl.style.height = vp.height + 'px';
        }
      });
    }

    function drawFrame() {
      if (disposed || isDestroyed()) return;
      ensureCanvas();
      if (!ctx || !canvasEl) return;

      var vp = getViewportSize();
      var dpr = clamp(Number(win?.devicePixelRatio || 1) || 1, 2, 3);
      syncCanvasSize(vp, dpr);

      var occluded = isOccluded(doc);
      var collected = occluded ? { targets: [], clipRect: computeClipRect(null) } : collectVisibleTargets();
      var targets = collected.targets;
      var clip = collected.clipRect;

      curClipRect = clip;
      trackedTargetsCount = targets.length;
      curVisible = Boolean(!occluded && targets.length > 0 && clip.width > 12 && clip.height > 12);

      var totalCorners = 0;
      var totalWisps = 0;
      var totalEmbers = 0;
      var wispPositions = [];
      var emberPositions = [];

      safe(function () {
        ctx.save?.();
        ctx.setTransform?.(1, 0, 0, 1, 0, 0);
        ctx.clearRect?.(0, 0, canvasEl.width, canvasEl.height);

        if (!curVisible) {
          ctx.restore?.();
          return;
        }

        ctx.scale?.(dpr, dpr);
        ctx.beginPath?.();
        ctx.rect?.(clip.left, clip.top, clip.width, clip.height);
        if (isFn(ctx.clip)) ctx.clip();

        var fMix = localSim.focusMix;
        var sMix = localSim.streamMix;
        var intensity = blendStateVal(0.48, 0.74, 0.96, fMix, sMix);
        var clipBounds = {
          minX: clip.left + 2,
          maxX: clip.right - 2,
          minY: clip.top + 2,
          maxY: clip.bottom - 2,
        };
        var arch = palette.frameArch;
        var patterns = getChaosMaterialPatterns(ctx, doc);

        for (var ti = 0; ti < targets.length; ti += 1) {
          var t = targets[ti];
          var r = t.rect;
          var seed = getTargetSeed(t.el, t.kind);
          var x = r.left;
          var y = r.top;
          var w = r.width;
          var h = r.height;

          // Strict interior mask: clip ornaments outside target dialog box (0% text occlusion!)
          ctx.save?.();
          ctx.beginPath?.();
          ctx.rect?.(clip.left, clip.top, clip.width, clip.height);
          traceRoundedRect(ctx, x + 2, y + 2, Math.max(4, w - 4), Math.max(4, h - 4), t.radius);
          if (isFn(ctx.clip)) ctx.clip('evenodd');

          // 1. Subtle slim procedural perimeter rail accent along card edge
          drawChassisRails(ctx, doc, x, y, w, h, palette, localSim, intensity * 0.85, true, patterns);

          // 2. Bespoke HD Faction Chat Card Corners
          var cOpts = {
            intensity: intensity,
            slim: true,
            palette: palette,
            sim: localSim,
            patterns: patterns,
          };
          drawBespokeCorner(ctx, doc, x + 1.5, y + 1.5, 1, 1, cOpts);
          drawBespokeCorner(ctx, doc, x + w - 1.5, y + h - 1.5, -1, -1, cOpts);
          totalCorners += 2;
          if (arch === 'chaos-undivided-altar') {
            drawBespokeCorner(ctx, doc, x + 1.5, y + h - 1.5, 1, -1, cOpts);
            drawBespokeCorner(ctx, doc, x + w - 1.5, y + 1.5, -1, 1, cOpts);
            totalCorners += 2;
          }

          // Faction-specific HD chat card corner/edge ornaments
          if (arch === 'khorne-brass-chains') {
            var fEm = 0.5 + 0.5 * Math.sin(localSim.furnacePhase + seed.phaseOffset);
            drawChainLink(ctx, x - 3.6, y + 16, 0, 2.3, 3.3, 1.3, true, palette, fEm);
            drawChainLink(ctx, x - 3.6, y + 21.5, 0, 2.1, 2.9, 1.2, false, palette, fEm);
            drawViscousDrop(ctx, x + w + 1.2, y + h - 4, 1.5, fEm, false, palette);
          } else if (arch === 'imperium-ceramite-seals') {
            drawPuritySeal(ctx, x + w + 1.0, y + 8.5, 1, localSim.clothPhase + seed.phaseOffset, 0.64, palette, patterns);
          } else if (arch === 'tzeentch-astrolabe') {
            drawPolygonPlate(
              ctx,
              [
                { x: x + w + 1, y: y - 3.5 },
                { x: x + w + 5.5, y: y + 2 },
                { x: x + w + 1, y: y + 7.5 },
                { x: x + w - 3.2, y: y + 2 },
              ],
              'rgba(' + palette.prismRgbs[0] + ', 0.88)',
              palette.trimHighlight,
              palette.trimDark,
              0.72,
              patterns ? patterns.chasedEgyptianGold : null,
              0.25
            );
          } else if (arch === 'slaanesh-baroque-gems') {
            var glintC = Math.pow(0.5 + 0.5 * Math.sin(localSim.sheenPhase * 1.7 + seed.phaseOffset), 6);
            drawFacetedGem(ctx, x + w - 2, y + 2, 3.4, 2.4, Math.PI * 0.25, palette, glintC);
          } else if (arch === 'nurgle-blight-vines') {
            var swC = Math.sin(localSim.vineSwayPhase + seed.phaseOffset);
            drawBlightVineWeavePass(
              ctx,
              doc,
              [
                { x: x + w - 12, y: y - 1.0 },
                { x: x + w + 2.5, y: y + 1.5 + swC * 0.6 },
                { x: x + w + 1.5, y: y + 15 },
              ],
              1.9,
              0.55,
              seed.phaseOffset,
              0,
              0,
              2,
              palette,
              patterns,
              true
            );
          }

          // 3. Crisp rail-hugging animated motion anchors
          var wLen = Math.min(44, Math.max(22, w * 0.14));
          var pTL = localSim.dialogWispPhase + seed.phaseOffset;
          var ax0 = clamp(x + 12 + wLen * 0.5 + Math.cos(pTL * 0.6) * 2.0, clipBounds.minX, clipBounds.maxX);
          var ay0 = clamp(y - 1.5 - Math.sin(pTL) * (1.2 + sMix * 0.8), clipBounds.minY, clipBounds.maxY);
          var pBR = localSim.dialogWispPhase * 1.07 + seed.phaseOffset + 2.1;
          var ax1 = clamp(x + w - 12 - wLen * 0.5 + Math.cos(pBR * 0.6) * 2.0, clipBounds.minX, clipBounds.maxX);
          var ay1 = clamp(y + h + 1.5 + Math.sin(pBR) * (1.2 + sMix * 0.8), clipBounds.minY, clipBounds.maxY);

          if ((arch === 'chaos-undivided-altar' || arch === 'tzeentch-astrolabe') && y - 1.0 >= clip.top - 2 && y - 1.0 <= clip.bottom + 2) {
            var arcRgb = palette.wispRgbs[seed.variant % palette.wispRgbs.length];
            drawRailEnergyArc(
              ctx,
              clamp(x + 18, clipBounds.minX, clipBounds.maxX),
              y - 1.0,
              clamp(x + 18 + wLen, clipBounds.minX, clipBounds.maxX),
              y - 1.0,
              Math.floor(pTL * 2.1),
              0.38 + 0.24 * Math.sin(pTL * 0.8),
              arcRgb,
              palette.coreHotRgb
            );
          }

          wispPositions.push({ id: seed.id + ':W0', x: Number(ax0.toFixed(2)), y: Number(ay0.toFixed(2)), phase: Number((pTL % (Math.PI * 2)).toFixed(3)) });
          wispPositions.push({ id: seed.id + ':W1', x: Number(ax1.toFixed(2)), y: Number(ay1.toFixed(2)), phase: Number((pBR % (Math.PI * 2)).toFixed(3)) });
          totalWisps += 2;

          // 4. Two delicate embers / spore motes / incense sparks per target
          for (var ei = 0; ei < 2; ei += 1) {
            var ep = (localSim.dialogEmberClock * (0.78 + ei * 0.22) + seed.phaseOffset * 0.16 + ei * 0.48) % 1;
            var eAlpha = Math.sin(ep * Math.PI) * (0.58 + sMix * 0.28);
            var anchorX = ei === 0 ? x + 12 + seed.variant * 6 : x + w - 12 - seed.variant * 6;
            var anchorY = ei === 0 ? y - 2 : y + h - 4;
            var rawEy = anchorY - ep * 11.5;
            var ex = clamp(anchorX + Math.sin(localSim.swayPhase + ep * 5 + ei) * 3.0, clipBounds.minX, clipBounds.maxX);
            var ey = clamp(rawEy, clipBounds.minY, clipBounds.maxY);
            if (rawEy >= clip.top - 4 && rawEy <= clip.bottom + 2) {
              var eRgb = palette.emberRgbs[ei % palette.emberRgbs.length];
              ctx.fillStyle = 'rgba(' + eRgb + ', ' + clamp(eAlpha, 0.05, 0.86).toFixed(3) + ')';
              ctx.beginPath?.();
              ctx.arc?.(ex, rawEy, arch === 'nurgle-blight-vines' ? 1.35 : 1.05, 0, Math.PI * 2);
              ctx.fill?.();
            }
            emberPositions.push({
              id: seed.id + ':E' + ei,
              x: Number(ex.toFixed(2)),
              y: Number(ey.toFixed(2)),
              p: Number(ep.toFixed(3)),
            });
            totalEmbers += 1;
          }

          ctx.restore?.();
        }

        ctx.restore?.();
      });

      curCornerCount = totalCorners;
      curWispCount = totalWisps;
      curEmberCount = totalEmbers;
      lastMotionSnapshot = { wisps: wispPositions, embers: emberPositions };
      frameCount += 1;
    }

    function stopAnimLoop() {
      if (animRaf && cAF) cAF(animRaf);
      animRaf = 0;
    }

    var windowBlurred = typeof doc.hasFocus === 'function' && !doc.hasFocus();

    function isAnimActive() {
      var rm = reducedMotion || isMotionReduced();
      var fps = resolveTargetFps(performanceMode, motionLevel);
      return Boolean(!disposed && !isDestroyed() && !doc.hidden && !windowBlurred && !rm && fps > 0 && !isOccluded(doc));
    }

    function stepAnim(ts) {
      animRaf = 0;
      if (disposed || isDestroyed() || doc.hidden || windowBlurred) return;
      var rm = reducedMotion || isMotionReduced();
      var fps = resolveTargetFps(performanceMode, motionLevel);
      if (rm || fps <= 0) {
        drawFrame();
        return;
      }
      var now = typeof ts === 'number' && Number.isFinite(ts) ? ts : nowMs();
      var minGap = 1000 / fps - 0.5;
      if (lastFrameAt && minGap > 0 && now - lastFrameAt < minGap) {
        if (rAF) animRaf = rAF(stepAnim);
        return;
      }
      var dt = clamp(now - (lastFrameAt || now), 0, 50);
      lastFrameAt = now;
      if (!sharedSim) {
        stepChaosSimState(localSim, dt * 0.001, false, streaming);
      }
      drawFrame();
      if (rAF) animRaf = rAF(stepAnim);
    }

    function ensureAnimRunning() {
      if (sharedSim) return;
      if (disposed || isDestroyed() || doc.hidden || windowBlurred) {
        stopAnimLoop();
        return;
      }
      var rm = reducedMotion || isMotionReduced();
      var fps = resolveTargetFps(performanceMode, motionLevel);
      if (rm || fps <= 0) {
        stopAnimLoop();
        drawFrame();
        return;
      }
      if (!animRaf && rAF) {
        lastFrameAt = nowMs();
        animRaf = rAF(stepAnim);
      } else if (!rAF) {
        drawFrame();
      }
    }

    function applyLayout() {
      layoutRaf = 0;
      if (disposed || isDestroyed()) return;
      drawFrame();
      ensureAnimRunning();
      if (onStateChange) safe(onStateChange);
    }

    function scheduleLayout() {
      if (disposed || isDestroyed()) return;
      if (layoutRaf) return;
      if (rAF) layoutRaf = rAF(applyLayout);
      else applyLayout();
    }

    if (!sharedSim) {
      if (win && isFn(win.ResizeObserver)) {
        ro = new win.ResizeObserver(function () { scheduleLayout(); });
        var cr1 = doc.querySelector?.('[data-native-chat-root]') || doc.body;
        if (cr1) safe(function () { ro.observe(cr1); });
      } else if (typeof ResizeObserver === 'function') {
        ro = new ResizeObserver(function () { scheduleLayout(); });
        var cr2 = doc.querySelector?.('[data-native-chat-root]') || doc.body;
        if (cr2) safe(function () { ro.observe(cr2); });
      }
    }

    var onResize = function () { scheduleLayout(); };
    var onScroll = function () {
      if (!isAnimActive()) drawFrame();
    };
    var onVis = function (ev) {
      if (ev?.type === 'blur') windowBlurred = true;
      if (ev?.type === 'focus') windowBlurred = false;
      if (doc.hidden || windowBlurred) stopAnimLoop();
      else scheduleLayout();
    };

    if (!sharedSim) {
      if (win && isFn(win.addEventListener)) {
        win.addEventListener('resize', onResize, { passive: true });
        win.addEventListener('scroll', onScroll, { passive: true, capture: true });
      }
      if (doc && isFn(doc.addEventListener)) {
        doc.addEventListener('visibilitychange', onVis, { passive: true });
        win?.addEventListener?.('blur', onVis);
        win?.addEventListener?.('focus', onVis);
      }
      applyLayout();
    }

    function sync(next) {
      if (disposed || isDestroyed()) return;
      if (next && typeof next === 'object') {
        if (next.streaming !== undefined) streaming = Boolean(next.streaming);
        if (next.reducedMotion !== undefined) reducedMotion = Boolean(next.reducedMotion);
        if (typeof next.performanceMode === 'string') performanceMode = next.performanceMode;
        if (typeof next.motionLevel === 'string') motionLevel = next.motionLevel;
        if (next.frameStyle !== undefined || next.composerFrameVariant !== undefined) {
          rawFrameStyle = next.frameStyle && typeof next.frameStyle === 'object' ? next.frameStyle : null;
          frameVariant = typeof next.composerFrameVariant === 'string' ? next.composerFrameVariant : null;
          palette = resolveChaosFramePalette(rawFrameStyle, frameVariant);
        }
      }
      applyLayout();
    }

    function setState(next) {
      if (disposed || isDestroyed()) return;
      if (next && typeof next === 'object') {
        if (next.streaming !== undefined) streaming = Boolean(next.streaming);
        if (next.reducedMotion !== undefined) reducedMotion = Boolean(next.reducedMotion);
        if (typeof next.performanceMode === 'string') performanceMode = next.performanceMode;
        if (typeof next.motionLevel === 'string') motionLevel = next.motionLevel;
        if (next.frameStyle !== undefined || next.composerFrameVariant !== undefined) {
          rawFrameStyle = next.frameStyle && typeof next.frameStyle === 'object' ? next.frameStyle : null;
          frameVariant = typeof next.composerFrameVariant === 'string' ? next.composerFrameVariant : null;
          palette = resolveChaosFramePalette(rawFrameStyle, frameVariant);
        }
      }
      drawFrame();
      ensureAnimRunning();
    }

    function advanceTime(dtMs) {
      if (disposed || isDestroyed()) return;
      var dt = Number(dtMs);
      if (!sharedSim) {
        if (Number.isFinite(dt) && dt > 0) {
          stepChaosSimState(localSim, dt * 0.001, false, streaming);
        } else {
          stepChaosSimState(localSim, 0, false, streaming);
        }
      }
      drawFrame();
    }

    function getDebugState() {
      return {
        mounted: Boolean(canvasEl && canvasEl.isConnected),
        visible: curVisible,
        animating: isAnimActive(),
        trackedTargets: trackedTargetsCount,
        cornerCount: curCornerCount,
        wispCount: curWispCount,
        emberCount: curEmberCount,
        frameCount: frameCount,
        frameArch: palette.frameArch,
        targetFps: resolveTargetFps(performanceMode, motionLevel),
        clipRect: curVisible || curClipRect.width > 0 ? { ...curClipRect } : null,
        canvasSize: canvasEl ? { width: canvasEl.width || 0, height: canvasEl.height || 0 } : { width: 0, height: 0 },
        motionSnapshot: curVisible ? lastMotionSnapshot : null,
      };
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      stopAnimLoop();
      if (layoutRaf && cAF) cAF(layoutRaf);
      layoutRaf = 0;
      if (ro) {
        safe(function () { ro.disconnect(); });
        ro = null;
      }
      if (!sharedSim) {
        if (win && isFn(win.removeEventListener)) {
          win.removeEventListener('resize', onResize);
          win.removeEventListener('scroll', onScroll, { capture: true });
        }
        if (doc && isFn(doc.removeEventListener)) {
          doc.removeEventListener('visibilitychange', onVis);
          win?.removeEventListener?.('blur', onVis);
          win?.removeEventListener?.('focus', onVis);
        }
      }
      runGuardedMut(function () {
        if (canvasEl) safe(function () { canvasEl.remove?.(); });
        var stale = doc.getElementById?.(CHAT_CANVAS_ID);
        if (stale) safe(function () { stale.remove?.(); });
      });
      canvasEl = null;
      ctx = null;
      curVisible = false;
      trackedTargetsCount = 0;
      curCornerCount = 0;
      curWispCount = 0;
      curEmberCount = 0;
    }

    return {
      sync: sync,
      setState: setState,
      advanceTime: advanceTime,
      drawFrame: drawFrame,
      getState: getDebugState,
      getDebugState: getDebugState,
      dispose: dispose,
    };
  }

  /* ==========================================================================
   * 2. Warhammer 40K Faction Composer Chassis (#orca-prism-chaos-altar)
   * ========================================================================== */
  function createChaosWarpAltarController(options) {
    var opts = options || {};
    var doc = opts.doc || (typeof document !== 'undefined' ? document : null);
    var win = opts.win || (typeof window !== 'undefined' ? window : G);
    var isMotionReduced = isFn(opts.isMotionReduced) ? opts.isMotionReduced : function () { return false; };
    var isDestroyed = isFn(opts.isDestroyed) ? opts.isDestroyed : function () { return false; };
    var runGuardedMut = isFn(opts.runGuardedMut) ? opts.runGuardedMut : function (fn) { return fn(); };
    var onStateChange = isFn(opts.onStateChange) ? opts.onStateChange : null;
    var manageChatWarp = opts.chatWarp !== false;

    if (!doc || !isFn(doc.createElement)) {
      var emptyAltarState = function () {
        return {
          mounted: false,
          visible: false,
          state: 'rest',
          streaming: false,
          animating: false,
          frameCount: 0,
          targetFps: 60,
          cornerCount: 0,
          wispCount: 0,
          emberCount: 0,
          lightningCount: 0,
          pointerActive: false,
          pointerStrength: 0,
          frameMode: FRAME_MODE,
          frameArch: null,
          frameStyle: null,
          composerFound: false,
          rect: null,
          canvasSize: { width: 0, height: 0 },
          motionSnapshot: null,
          chatWarp: null,
        };
      };
      return {
        sync: function () {},
        setState: function () {},
        advanceTime: function () {},
        getState: emptyAltarState,
        getDebugState: emptyAltarState,
        dispose: function () {},
      };
    }

    var disposed = false;
    var streaming = Boolean(opts.streaming);
    var reducedMotion = Boolean(opts.reducedMotion || isMotionReduced());
    var performanceMode = typeof opts.performanceMode === 'string' ? opts.performanceMode : 'balanced';
    var motionLevel = typeof opts.motionLevel === 'string' ? opts.motionLevel : 'ultra';
    var rawFrameStyle = opts.frameStyle && typeof opts.frameStyle === 'object' ? opts.frameStyle : null;
    var frameVariant = typeof opts.composerFrameVariant === 'string' ? opts.composerFrameVariant : null;
    var palette = resolveChaosFramePalette(rawFrameStyle, frameVariant);
    var altarState = 'rest';

    var rootEl = null;
    var canvasEl = null;
    var ctx = null;
    var anchorEl = null;
    var ro = null;

    var layoutRaf = 0;
    var animRaf = 0;
    var lastSizeSig = '';
    var lastPosL = NaN;
    var lastPosT = NaN;
    var lastFrameAt = 0;
    var frameCount = 0;
    var curRect = { left: 0, top: 0, width: 0, height: 0 };
    var curVisible = false;
    var curLightningCount = 0;
    var lastMotionSnapshot = { starPulse: 0, runeAngle: 0, astrolabeAngle: 0, clothWave: 0, vineSway: 0, sheenU: 0, furnacePulse: 0, wisps: [], embers: [] };

    var sim = createChaosSimState(false, streaming);
    var wispSpecs = createAltarWisps();
    var emberSpecs = createAltarEmbers();
    var pointerState = { active: false, clientX: 0, clientY: 0, ageSec: 0, strength: 0 };

    var chatWarpCtl = manageChatWarp
      ? createChaosChatWarpController({
          doc: doc,
          win: win,
          streaming: streaming,
          reducedMotion: reducedMotion,
          performanceMode: performanceMode,
          motionLevel: motionLevel,
          frameStyle: rawFrameStyle,
          composerFrameVariant: frameVariant,
          isMotionReduced: isMotionReduced,
          isDestroyed: isDestroyed,
          runGuardedMut: runGuardedMut,
          sim: sim,
        })
      : null;

    var rAF =
      (win && isFn(win.requestAnimationFrame) && win.requestAnimationFrame.bind(win)) ||
      (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null);
    var cAF =
      (win && isFn(win.cancelAnimationFrame) && win.cancelAnimationFrame.bind(win)) ||
      (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : null);

    function ensureDom() {
      if (rootEl && rootEl.isConnected) return;
      runGuardedMut(function () {
        var existing = doc.getElementById?.(ALTAR_ID);
        if (existing) existing.remove?.();

        rootEl = doc.createElement('div');
        rootEl.id = ALTAR_ID;
        rootEl.className = 'orca-wh-altar-root';
        rootEl.setAttribute('aria-hidden', 'true');
        rootEl.setAttribute('data-orca-prism-owned', '1');
        rootEl.setAttribute('data-orca-prism-chaos-altar', '1');
        rootEl.setAttribute('data-altar-state', altarState);
        rootEl.setAttribute('data-frame-arch', palette.frameArch);
        if (palette.variant) rootEl.setAttribute('data-frame-variant', palette.variant);
        rootEl.setAttribute('data-visible', '0');

        canvasEl = doc.createElement('canvas');
        canvasEl.className = 'orca-wh-altar-canvas';
        canvasEl.setAttribute('aria-hidden', 'true');
        ctx = isFn(canvasEl.getContext) ? canvasEl.getContext('2d') : null;

        rootEl.appendChild(canvasEl);
        var mountTarget = doc.body || doc.documentElement;
        mountTarget?.appendChild?.(rootEl);
      });
    }

    function advancePointerReact(dtSec) {
      if (!(dtSec > 0)) return;
      if (pointerState.active) {
        pointerState.ageSec += dtSec;
        if (pointerState.ageSec >= 1.4) {
          pointerState.active = false;
        }
      }
      var targetStrength = 0;
      if (pointerState.active && curVisible && curRect.width > 0) {
        var dx = clamp(pointerState.clientX, curRect.left, curRect.left + curRect.width) - pointerState.clientX;
        var dy = clamp(pointerState.clientY, curRect.top, curRect.top + curRect.height) - pointerState.clientY;
        var dist = Math.hypot(dx, dy);
        if (dist < 120) {
          targetStrength = smoothstep(1 - dist / 120);
        }
      }
      var k = expSmoothFactor(dtSec, 4.8);
      pointerState.strength += (targetStrength - pointerState.strength) * k;
    }

    function stepSim(dtSec) {
      var isStream = altarState === 'streaming';
      var isFocus = altarState === 'focus';
      if (!sim.initialized && sim.tSec === 0) {
        stepChaosSimState(sim, 0, isFocus, isStream);
      }
      if (!(dtSec > 0)) return;
      var rem = dtSec;
      while (rem > 0) {
        var step = rem > 0.05 ? 0.05 : rem;
        rem -= step;
        stepChaosSimState(sim, step, isFocus, isStream);
        advancePointerReact(step);
      }
    }

    function drawCanvasFrame() {
      if (!ctx || !canvasEl || !curVisible) return;
      var boxW = curRect.width + PAD_X * 2;
      var boxH = curRect.height + PAD_TOP + PAD_BOTTOM;
      if (boxW <= 0 || boxH <= 0 || canvasEl.width <= 0 || canvasEl.height <= 0) return;

      var dpr = clamp(Number(win?.devicePixelRatio || 1) || 1, 2, 3);
      var isStream = altarState === 'streaming';
      var isFocus = altarState === 'focus';
      if (!sim.initialized && sim.tSec === 0) {
        stepChaosSimState(sim, 0, isFocus, isStream);
      }

      var fMix = sim.focusMix;
      var sMix = sim.streamMix;
      var ptr = pointerState.strength;
      var intensity = clamp(blendStateVal(0.48, 0.76, 0.98, fMix, sMix) + ptr * 0.20, 0.28, 1.0);
      var patterns = getChaosMaterialPatterns(ctx, doc);

      var wispSnapshots = [];
      var emberSnapshots = [];
      var lightningCount = 0;

      safe(function () {
        ctx.save?.();
        ctx.setTransform?.(1, 0, 0, 1, 0, 0);
        ctx.clearRect?.(0, 0, canvasEl.width, canvasEl.height);
        ctx.scale?.(dpr, dpr);

        // HARD INVARIANT: 0 painted pixels in outer 18px border (SAFE_MARGIN = 18 > 17px)!
        ctx.beginPath?.();
        ctx.rect?.(SAFE_MARGIN, SAFE_MARGIN, boxW - SAFE_MARGIN * 2, boxH - SAFE_MARGIN * 2);
        if (isFn(ctx.clip)) ctx.clip();

        var fx = PAD_X;
        var fy = PAD_TOP;
        var fw = curRect.width;
        var fh = curRect.height;
        var midX = fx + fw * 0.5;
        var safeBounds = {
          minX: SAFE_INSET,
          maxX: Math.max(SAFE_INSET + 4, boxW - SAFE_INSET),
          minY: SAFE_INSET,
          maxY: Math.max(SAFE_INSET + 4, boxH - SAFE_INSET),
        };
        var arch = palette.frameArch;

        // 1. Chassis rails & side pilasters clipped strictly outside composer interior (evenodd -> 0 text occlusion!)
        ctx.save?.();
        ctx.beginPath?.();
        ctx.rect?.(SAFE_MARGIN, SAFE_MARGIN, boxW - SAFE_MARGIN * 2, boxH - SAFE_MARGIN * 2);
        traceRoundedRect(ctx, fx + 2.0, fy + 2.0, Math.max(8, fw - 4), Math.max(8, fh - 4), 6.0);
        if (isFn(ctx.clip)) ctx.clip('evenodd');

        drawChassisRails(ctx, doc, fx, fy, fw, fh, palette, sim, intensity, false, patterns);
        drawFactionSideFlanks(ctx, doc, fx, fy, fw, fh, palette, sim, intensity, patterns);

        // Tight rail-hugging energy crackles (Chaos Undivided Four-Gods & Tzeentch)
        if (arch === 'chaos-undivided-altar' || arch === 'tzeentch-astrolabe') {
          var arcAlphaBase = blendStateVal(0.18, 0.34, 0.72, fMix, sMix) + ptr * 0.16;
          var railArcs = arch === 'chaos-undivided-altar'
            ? [
                { x0: fx + 34, y0: fy - 1.5, x1: fx + 108, y1: fy - 1.5, rgb: '220, 38, 38', off: 0.0 },
                { x0: fx + fw - 34, y0: fy - 1.5, x1: fx + fw - 108, y1: fy - 1.5, rgb: '25, 214, 255', off: 1.7 },
                { x0: midX - 42, y0: fy - 1.5, x1: midX - 102, y1: fy - 1.5, rgb: '124, 179, 66', off: 3.1 },
                { x0: midX + 42, y0: fy - 1.5, x1: midX + 102, y1: fy - 1.5, rgb: '236, 72, 153', off: 4.5 },
              ]
            : [
                { x0: fx + 34, y0: fy - 1.5, x1: fx + 108, y1: fy - 1.5, rgb: palette.lightningRgbs[0], off: 0.0 },
                { x0: fx + fw - 34, y0: fy - 1.5, x1: fx + fw - 108, y1: fy - 1.5, rgb: palette.lightningRgbs[1 % palette.lightningRgbs.length], off: 1.7 },
                { x0: midX - 42, y0: fy - 1.5, x1: midX - 102, y1: fy - 1.5, rgb: palette.lightningRgbs[2 % palette.lightningRgbs.length], off: 3.1 },
                { x0: midX + 42, y0: fy - 1.5, x1: midX + 102, y1: fy - 1.5, rgb: palette.lightningRgbs[0], off: 4.5 },
              ];
          for (var ai = 0; ai < railArcs.length; ai += 1) {
            var arc = railArcs[ai];
            var flicker = 0.5 + 0.5 * Math.sin(sim.lightningPhase + arc.off);
            if (flicker > (isStream ? 0.22 : 0.48)) {
              var stepSeed = Math.floor(sim.lightningPhase * 1.8 + ai * 7.3);
              drawRailEnergyArc(
                ctx,
                clamp(arc.x0, safeBounds.minX, safeBounds.maxX),
                clamp(arc.y0, safeBounds.minY, safeBounds.maxY),
                clamp(arc.x1, safeBounds.minX, safeBounds.maxX),
                clamp(arc.y1, safeBounds.minY, safeBounds.maxY),
                stepSeed,
                arcAlphaBase * flicker,
                arc.rgb,
                palette.coreHotRgb
              );
              lightningCount += 1;
            }
          }
        }

        // Track 8 C1-continuous motion anchors directly on live faction features
        for (var wi = 0; wi < wispSpecs.length; wi += 1) {
          wispSnapshots.push(computeMotionAnchor(wispSpecs[wi], fx, fy, fw, fh, sim, safeBounds, arch));
        }

        ctx.restore?.();

        // 2. Four Bespoke Sculpted Corner Hardware, Center Crest & Perimeter Particles
        //    Strictly clipped outside composer interior (> 3px straight -> 0 text occlusion!)
        ctx.save?.();
        ctx.beginPath?.();
        ctx.rect?.(SAFE_MARGIN, SAFE_MARGIN, boxW - SAFE_MARGIN * 2, boxH - SAFE_MARGIN * 2);
        traceRoundedRect(ctx, fx + 3.0, fy + 3.0, Math.max(8, fw - 6), Math.max(8, fh - 6), 5.0);
        if (isFn(ctx.clip)) ctx.clip('evenodd');

        var cOpts = {
          intensity: intensity,
          slim: false,
          palette: palette,
          sim: sim,
          patterns: patterns,
        };
        drawBespokeCorner(ctx, doc, fx, fy, 1, 1, cOpts);
        drawBespokeCorner(ctx, doc, fx + fw, fy, -1, 1, cOpts);
        drawBespokeCorner(ctx, doc, fx, fy + fh, 1, -1, cOpts);
        drawBespokeCorner(ctx, doc, fx + fw, fy + fh, -1, -1, cOpts);

        // Imperium: Stamp 2 Iconic Crimson-Wax Purity Seals strictly on OUTER lower-left & upper-right pauldron flanks!
        if (arch === 'imperium-ceramite-seals') {
          drawPuritySeal(ctx, fx - 6.0, fy + fh - 12, -1, sim.clothPhase, 1.1, palette, patterns);
          drawPuritySeal(ctx, fx + fw + 6.0, fy + 12, 1, sim.clothPhase + 1.8, 1.1, palette, patterns);
        }

        // 3. Commanding Top-Center Faction Crest
        drawFactionCenterCrest(ctx, midX, fy - 9, sim, fMix, sMix, ptr, palette, patterns);

        // 4. Crisp Faction-Tuned Perimeter Particles (Molten Forge Sparks / Spore Motes / Prismatic Wisps / Incense Sparks)
        var perim = (fw + fh) * 2;
        var emberVisScale = clamp(blendStateVal(0.42, 0.68, 0.96, fMix, sMix) + ptr * 0.20, 0.2, 1.0);
        for (var ei = 0; ei < emberSpecs.length; ei += 1) {
          var em = emberSpecs[ei];
          var ep = (em.t0 + sim.emberClock * em.speed) % 1;
          var dist = em.perimFrac * perim;
          var ex0 = fx;
          var ey0 = fy;
          if (dist < fw) {
            ex0 = fx + dist;
            ey0 = fy - 3;
          } else if (dist < fw + fh) {
            ex0 = fx + fw + 9;
            ey0 = fy + (dist - fw);
          } else if (dist < fw * 2 + fh) {
            // Keep bottom particles strictly on far-outer flanks (away from bottom-left / bottom-right status bars!)
            var botFrac = (dist - (fw + fh)) / Math.max(1, fw);
            ex0 = botFrac < 0.5 ? fx - 6 : fx + fw + 6;
            ey0 = fy + fh + 2;
          } else {
            ex0 = fx - 9;
            ey0 = fy + fh - (dist - (fw * 2 + fh));
          }
          var driftPhase = arch === 'nurgle-blight-vines' ? sim.vineSwayPhase : sim.swayPhase;
          var sway = Math.sin(driftPhase + em.phase + ep * 4.5) * em.drift;
          var rise = ep * em.riseMax * (0.65 + 0.45 * sMix);
          var ex = clamp(ex0 + sway, safeBounds.minX, safeBounds.maxX);
          var ey = clamp(ey0 - rise, safeBounds.minY, safeBounds.maxY);
          var alpha = Math.sin(ep * Math.PI) * emberVisScale * 0.82;
          var colRgb = palette.emberRgbs[ei % palette.emberRgbs.length];
          var pSize = arch === 'nurgle-blight-vines' ? em.size * 1.15 : em.size * 0.92;

          ctx.fillStyle = 'rgba(' + colRgb + ', ' + clamp(alpha, 0.04, 0.88).toFixed(3) + ')';
          ctx.beginPath?.();
          ctx.arc?.(ex, ey, pSize, 0, Math.PI * 2);
          ctx.fill?.();
          emberSnapshots.push({
            id: em.id,
            x: Number(ex.toFixed(2)),
            y: Number(ey.toFixed(2)),
            p: Number(ep.toFixed(3)),
          });
        }
        ctx.restore?.();

        ctx.restore?.();
      });

      curLightningCount = lightningCount;
      lastMotionSnapshot = {
        starPulse: Number((0.5 + 0.5 * Math.sin(sim.starPhase)).toFixed(4)),
        runeAngle: Number((sim.runeRotPhase % (Math.PI * 2)).toFixed(4)),
        astrolabeAngle: Number((sim.astrolabePhase % (Math.PI * 2)).toFixed(4)),
        clothWave: Number(Math.sin(sim.clothPhase).toFixed(4)),
        vineSway: Number(Math.sin(sim.vineSwayPhase).toFixed(4)),
        sheenU: Number((0.5 + 0.5 * Math.sin(sim.sheenPhase)).toFixed(4)),
        furnacePulse: Number((0.5 + 0.5 * Math.sin(sim.furnacePhase)).toFixed(4)),
        wisps: wispSnapshots,
        embers: emberSnapshots,
      };
      frameCount += 1;
    }

    function stopAnimLoop() {
      if (animRaf && cAF) cAF(animRaf);
      animRaf = 0;
    }

    var windowBlurred = typeof doc.hasFocus === 'function' && !doc.hasFocus();

    function isAnimActive() {
      var rm = reducedMotion || isMotionReduced();
      return Boolean(!disposed && !isDestroyed() && curVisible && !doc.hidden && !windowBlurred && !rm && resolveTargetFps(performanceMode, motionLevel) > 0);
    }

    function stepAnim(ts) {
      animRaf = 0;
      if (disposed || isDestroyed() || !curVisible || doc.hidden || windowBlurred) return;
      var rm = reducedMotion || isMotionReduced();
      var fps = resolveTargetFps(performanceMode, motionLevel);
      if (rm || fps <= 0) {
        drawCanvasFrame();
        if (chatWarpCtl) chatWarpCtl.drawFrame();
        return;
      }
      var now = typeof ts === 'number' && Number.isFinite(ts) ? ts : nowMs();
      var minGap = 1000 / fps - 0.5;
      if (lastFrameAt && minGap > 0 && now - lastFrameAt < minGap) {
        if (rAF) animRaf = rAF(stepAnim);
        return;
      }
      var dt = clamp(now - (lastFrameAt || now), 0, 50);
      lastFrameAt = now;
      stepSim(dt * 0.001);
      drawCanvasFrame();
      if (chatWarpCtl) chatWarpCtl.drawFrame();
      if (rAF) animRaf = rAF(stepAnim);
    }

    function ensureAnimRunning() {
      if (disposed || isDestroyed() || !curVisible || doc.hidden || windowBlurred) {
        stopAnimLoop();
        return;
      }
      var rm = reducedMotion || isMotionReduced();
      var fps = resolveTargetFps(performanceMode, motionLevel);
      if (rm || fps <= 0) {
        stopAnimLoop();
        drawCanvasFrame();
        if (chatWarpCtl) chatWarpCtl.drawFrame();
        return;
      }
      if (!animRaf && rAF) {
        lastFrameAt = nowMs();
        animRaf = rAF(stepAnim);
      } else if (!rAF) {
        drawCanvasFrame();
        if (chatWarpCtl) chatWarpCtl.drawFrame();
      }
    }

    function updateStateAttr() {
      if (!rootEl) return;
      var focused = isComposerFocused(doc, anchorEl);
      var nextState = streaming ? 'streaming' : focused ? 'focus' : 'rest';
      if (nextState !== altarState) altarState = nextState;
      setAttrIfChanged(rootEl, 'data-altar-state', altarState);
    }

    function applyLayout() {
      layoutRaf = 0;
      if (disposed || isDestroyed()) return;
      ensureDom();

      var target = findComposerEl(doc);
      if (target !== anchorEl) {
        if (ro && anchorEl) safe(function () { ro.unobserve(anchorEl); });
        anchorEl = target;
        if (ro && anchorEl) safe(function () { ro.observe(anchorEl); });
      }

      if (!anchorEl || isComposerOccluded(doc)) {
        curVisible = false;
        setAttrIfChanged(rootEl, 'data-visible', '0');
        if (rootEl.style) rootEl.style.display = 'none';
        stopAnimLoop();
        if (chatWarpCtl) chatWarpCtl.drawFrame();
        return;
      }

      var r = anchorEl.getBoundingClientRect?.();
      if (!r || r.width < 40 || r.height < 24) {
        curVisible = false;
        setAttrIfChanged(rootEl, 'data-visible', '0');
        if (rootEl.style) rootEl.style.display = 'none';
        stopAnimLoop();
        if (chatWarpCtl) chatWarpCtl.drawFrame();
        return;
      }

      var rw = Math.round(r.width);
      var rh = Math.round(r.height);
      var rl = Math.round(r.left);
      var rt = Math.round(r.top);
      var boxW = rw + PAD_X * 2;
      var boxH = rh + PAD_TOP + PAD_BOTTOM;
      var dpr = clamp(Number(win?.devicePixelRatio || 1) || 1, 2, 3);
      var sizeSig = rw + ':' + rh + ':' + dpr;
      var nextLeft = rl - PAD_X;
      var nextTop = rt - PAD_TOP;
      var posChanged = nextLeft !== lastPosL || nextTop !== lastPosT;
      var sizeChanged = sizeSig !== lastSizeSig;

      curRect = { left: rl, top: rt, width: rw, height: rh };
      curVisible = true;

      runGuardedMut(function () {
        setAttrIfChanged(rootEl, 'data-visible', '1');
        if (rootEl.style) {
          if (rootEl.style.display !== 'block') rootEl.style.display = 'block';
          if (posChanged) {
            lastPosL = nextLeft;
            lastPosT = nextTop;
            rootEl.style.left = nextLeft + 'px';
            rootEl.style.top = nextTop + 'px';
          }
          if (sizeChanged) {
            rootEl.style.width = boxW + 'px';
            rootEl.style.height = boxH + 'px';
          }
        }
        if (sizeChanged) {
          lastSizeSig = sizeSig;
          if (canvasEl) {
            canvasEl.width = Math.round(boxW * dpr);
            canvasEl.height = Math.round(boxH * dpr);
            if (canvasEl.style) {
              canvasEl.style.width = boxW + 'px';
              canvasEl.style.height = boxH + 'px';
            }
          }
        }
        updateStateAttr();
      });

      if (sizeChanged || frameCount === 0) {
        drawCanvasFrame();
      }
      if (chatWarpCtl) chatWarpCtl.drawFrame();
      ensureAnimRunning();
      if (onStateChange) safe(onStateChange);
    }

    function scheduleLayout() {
      if (disposed || isDestroyed()) return;
      if (layoutRaf) return;
      if (rAF) layoutRaf = rAF(applyLayout);
      else applyLayout();
    }

    if (win && isFn(win.ResizeObserver)) {
      ro = new win.ResizeObserver(function () { scheduleLayout(); });
    } else if (typeof ResizeObserver === 'function') {
      ro = new ResizeObserver(function () { scheduleLayout(); });
    }

    var onResize = function () { scheduleLayout(); };
    var onScroll = function () {
      if (!isAnimActive()) {
        drawCanvasFrame();
        if (chatWarpCtl) chatWarpCtl.drawFrame();
      }
    };
    var onFocus = function () {
      updateStateAttr();
      ensureAnimRunning();
    };
    var onVis = function (ev) {
      if (ev?.type === 'blur') windowBlurred = true;
      if (ev?.type === 'focus') windowBlurred = false;
      if (doc.hidden || windowBlurred) stopAnimLoop();
      else scheduleLayout();
    };
    var onPointerMove = function (ev) {
      if (disposed || isDestroyed() || !curVisible || !ev) return;
      var cx = Number(ev.clientX);
      var cy = Number(ev.clientY);
      if (!Number.isFinite(cx) || !Number.isFinite(cy)) return;
      pointerState.clientX = cx;
      pointerState.clientY = cy;
      pointerState.ageSec = 0;
      pointerState.active = true;
    };
    var onPointerLeave = function () {
      pointerState.active = false;
    };

    if (win && isFn(win.addEventListener)) {
      win.addEventListener('resize', onResize, { passive: true });
      win.addEventListener('scroll', onScroll, { passive: true, capture: true });
      win.addEventListener('pointermove', onPointerMove, { passive: true });
      win.addEventListener('blur', onPointerLeave, { passive: true });
    }
    if (doc && isFn(doc.addEventListener)) {
      doc.addEventListener('focusin', onFocus, { passive: true, capture: true });
      doc.addEventListener('focusout', onFocus, { passive: true, capture: true });
      doc.addEventListener('visibilitychange', onVis, { passive: true });
      win?.addEventListener?.('blur', onVis);
      win?.addEventListener?.('focus', onVis);
      doc.addEventListener('pointerleave', onPointerLeave, { passive: true });
    }

    applyLayout();

    function applyStyleUpdate(next) {
      var changedStyle = false;
      if (next && typeof next === 'object') {
        if (next.streaming !== undefined) streaming = Boolean(next.streaming);
        if (next.reducedMotion !== undefined) reducedMotion = Boolean(next.reducedMotion);
        if (typeof next.performanceMode === 'string') performanceMode = next.performanceMode;
        if (typeof next.motionLevel === 'string') motionLevel = next.motionLevel;
        if (next.frameStyle !== undefined || next.composerFrameVariant !== undefined) {
          rawFrameStyle = next.frameStyle && typeof next.frameStyle === 'object' ? next.frameStyle : null;
          frameVariant = typeof next.composerFrameVariant === 'string' ? next.composerFrameVariant : null;
          var nextPalette = resolveChaosFramePalette(rawFrameStyle, frameVariant);
          changedStyle =
            nextPalette.frameArch !== palette.frameArch ||
            nextPalette.variant !== palette.variant ||
            nextPalette.sigil !== palette.sigil ||
            nextPalette.trimPrimary !== palette.trimPrimary ||
            nextPalette.glowPrimary !== palette.glowPrimary;
          palette = nextPalette;
          if (rootEl) {
            runGuardedMut(function () {
              setAttrIfChanged(rootEl, 'data-frame-arch', palette.frameArch);
              if (palette.variant) setAttrIfChanged(rootEl, 'data-frame-variant', palette.variant);
              else rootEl.removeAttribute?.('data-frame-variant');
            });
          }
        }
      }
      return changedStyle;
    }

    function sync(next) {
      if (disposed || isDestroyed()) return;
      var styleChanged = applyStyleUpdate(next);
      if (chatWarpCtl) chatWarpCtl.sync(next);
      applyLayout();
      if (styleChanged && curVisible) drawCanvasFrame();
    }

    function setState(next) {
      if (disposed || isDestroyed()) return;
      applyStyleUpdate(next);
      updateStateAttr();
      drawCanvasFrame();
      if (chatWarpCtl) chatWarpCtl.setState(next);
      ensureAnimRunning();
    }

    function advanceTime(dtMs) {
      if (disposed || isDestroyed()) return;
      var dt = Number(dtMs);
      if (Number.isFinite(dt) && dt > 0) {
        stepSim(dt * 0.001);
      } else {
        stepSim(0);
      }
      updateStateAttr();
      drawCanvasFrame();
      if (chatWarpCtl) chatWarpCtl.drawFrame();
    }

    function getDebugState() {
      var chatState = chatWarpCtl ? chatWarpCtl.getState() : null;
      var exposedFrameStyle = rawFrameStyle
        ? { ...rawFrameStyle, frameArch: rawFrameStyle.frameArch || palette.frameArch }
        : { frameArch: palette.frameArch };
      return {
        mounted: Boolean(rootEl && rootEl.isConnected && canvasEl && canvasEl.isConnected),
        visible: curVisible,
        state: altarState,
        streaming: streaming,
        animating: isAnimActive(),
        frameCount: frameCount,
        targetFps: resolveTargetFps(performanceMode, motionLevel),
        cornerCount: curVisible ? CORNER_COUNT : 0,
        wispCount: curVisible ? ALTAR_WISP_COUNT : 0,
        emberCount: curVisible ? ALTAR_EMBER_COUNT : 0,
        lightningCount: curVisible ? curLightningCount : 0,
        pointerActive: pointerState.active,
        pointerStrength: Number(pointerState.strength.toFixed(3)),
        frameMode: FRAME_MODE,
        frameArch: palette.frameArch,
        frameVariant: palette.variant,
        frameStyle: exposedFrameStyle,
        paletteSummary: {
          frameArch: palette.frameArch,
          sigil: palette.sigil,
          emblem: palette.emblem,
          cornerMotif: palette.cornerMotif,
          cornerStyle: palette.cornerStyle,
          trimPrimary: palette.trimPrimary,
          glowPrimaryRgb: palette.glowPrimaryRgb,
          glowSecondaryRgb: palette.glowSecondaryRgb,
        },
        composerFound: Boolean(anchorEl && anchorEl.isConnected),
        rect: curVisible ? { ...curRect } : null,
        canvasSize: canvasEl ? { width: canvasEl.width || 0, height: canvasEl.height || 0 } : { width: 0, height: 0 },
        motionSnapshot: curVisible ? lastMotionSnapshot : null,
        chatWarp: chatState,
      };
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      stopAnimLoop();
      if (layoutRaf && cAF) cAF(layoutRaf);
      layoutRaf = 0;
      if (ro) {
        safe(function () { ro.disconnect(); });
        ro = null;
      }
      if (win && isFn(win.removeEventListener)) {
        win.removeEventListener('resize', onResize);
        win.removeEventListener('scroll', onScroll, { capture: true });
        win.removeEventListener('pointermove', onPointerMove);
        win.removeEventListener('blur', onPointerLeave);
      }
      if (doc && isFn(doc.removeEventListener)) {
        doc.removeEventListener('focusin', onFocus, { capture: true });
        doc.removeEventListener('focusout', onFocus, { capture: true });
        doc.removeEventListener('visibilitychange', onVis);
        win?.removeEventListener?.('blur', onVis);
        win?.removeEventListener?.('focus', onVis);
        doc.removeEventListener('pointerleave', onPointerLeave);
      }
      if (chatWarpCtl) {
        safe(function () { chatWarpCtl.dispose(); });
        chatWarpCtl = null;
      }
      runGuardedMut(function () {
        if (rootEl) safe(function () { rootEl.remove?.(); });
        var stale = doc.getElementById?.(ALTAR_ID);
        if (stale) safe(function () { stale.remove?.(); });
      });
      rootEl = null;
      canvasEl = null;
      ctx = null;
      anchorEl = null;
      curVisible = false;
      curLightningCount = 0;
    }

    return {
      sync: sync,
      setState: setState,
      advanceTime: advanceTime,
      getState: getDebugState,
      getDebugState: getDebugState,
      dispose: dispose,
    };
  }

  return Object.freeze({
    ALTAR_ID: ALTAR_ID,
    CHAT_CANVAS_ID: CHAT_CANVAS_ID,
    FRAME_MODE: FRAME_MODE,
    PAD_X: PAD_X,
    PAD_TOP: PAD_TOP,
    PAD_BOTTOM: PAD_BOTTOM,
    SAFE_MARGIN: SAFE_MARGIN,
    CORNER_COUNT: CORNER_COUNT,
    ALTAR_WISP_COUNT: ALTAR_WISP_COUNT,
    ALTAR_EMBER_COUNT: ALTAR_EMBER_COUNT,
    MAX_CHAT_TARGETS: MAX_CHAT_TARGETS,
    createChaosSimState: createChaosSimState,
    stepChaosSimState: stepChaosSimState,
    createChaosChatWarpController: createChaosChatWarpController,
    createChaosWarpAltarController: createChaosWarpAltarController,
  });
});
