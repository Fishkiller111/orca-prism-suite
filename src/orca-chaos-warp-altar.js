/*
 * Orca Prism Suite — Flagship Warhammer 40K · 6 Bespoke Faction Composer & Chat Frames
 * Bespoke High-DPI Canvas 2D renderer mounting ONLY when activeTheme.composerFrame === "chaos-warp-altar".
 * Supports 6 unmistakably distinct faction architectures (selected via frameStyle.frameArch / variant):
 *   1. chaos-undivided-altar (chaos-daemons)   — Forged obsidian-iron, Chaos talon clasps, rune pilasters & 8-Pointed Star
 *   2. khorne-brass-chains   (khorne)          — 45-deg chamfered warplate, serrated axe cleavers, 3D iron chains & skull bosses
 *   3. nurgle-blight-vines   (nurgle)          — Corroded verdigris bronze, C2 volumetric blight-vines, spores & ichor beads
 *   4. tzeentch-astrolabe    (tzeentch)        — Midnight-lapis filigree gold, counter-rotating astrolabe dials & prism pilasters
 *   5. slaanesh-baroque-gems (slaanesh)        — Baroque rose-gold thorny scrollwork, corset filigree & 6 faceted amethyst gems
 *   6. imperium-ceramite-seals (imperium-astartes) — Ultramarine ceramite pauldrons, Gothic lancet pilasters, Aquila & Purity Seals
 *
 * Hard Invariants:
 *   - 0 painted pixels in outer 17px border (SAFE_MARGIN = 18) across ALL 6 sub-themes
 *   - 0 text occlusion inside composer or chat cards (evenodd clip + <=3px inner trim)
 *   - Bottom status bar clearance: bottom rail overhang <= 8px under [left+12, right-12];
 *     hanging ornaments (Purity Seals, chain drops, ichor beads, thorn tassels) placed on outer flanks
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

  var PAD_X = 74;
  var PAD_TOP = 46;
  var PAD_BOTTOM = 46;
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
   * Shared 3D Sculpting & Material Primitives
   * ========================================================================== */

  var _nurgleGrimePatternCache = new WeakMap();

  function getNurgleGrimePattern(ctx, doc) {
    if (!ctx || !isFn(ctx.createPattern) || !doc || !isFn(doc.createElement)) return null;
    if (_nurgleGrimePatternCache.has(ctx)) return _nurgleGrimePatternCache.get(ctx);
    var pat = safe(function () {
      var off = doc.createElement('canvas');
      off.width = 48;
      off.height = 48;
      var octx = off.getContext?.('2d');
      if (!octx) return null;
      octx.fillStyle = '#384321';
      octx.fillRect(0, 0, 48, 48);
      for (var i = 0; i < 64; i += 1) {
        var x = hash01(i * 1.73 + 0.4) * 48;
        var y = hash01(i * 2.91 + 1.2) * 48;
        var r = 1.2 + hash01(i * 4.11) * 3.4;
        octx.beginPath?.();
        octx.arc?.(x, y, r, 0, Math.PI * 2);
        octx.fillStyle = i % 3 === 0 ? 'rgba(94, 102, 48, 0.45)' : i % 3 === 1 ? 'rgba(22, 27, 13, 0.55)' : 'rgba(75, 127, 103, 0.25)';
        octx.fill?.();
      }
      return ctx.createPattern(off, 'repeat');
    });
    _nurgleGrimePatternCache.set(ctx, pat || null);
    return pat || null;
  }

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

  function drawPolygonPlate(ctx, pts, fillStyle, hiCol, shCol, rimW) {
    if (!pts || pts.length < 3) return;
    ctx.save?.();
    // Tight contact AO shadow
    ctx.save?.();
    ctx.translate?.(1.4, 2.1);
    tracePoly(ctx, pts);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
    ctx.fill?.();
    ctx.restore?.();

    // Sculpted body fill
    tracePoly(ctx, pts);
    ctx.fillStyle = fillStyle;
    ctx.fill?.();

    // Crisp bevel edge
    ctx.lineWidth = rimW || 1.1;
    ctx.lineJoin = 'miter';
    ctx.strokeStyle = shCol;
    ctx.stroke?.();

    // Directional top-left catchlight along upper edges
    ctx.beginPath?.();
    ctx.moveTo?.(pts[0].x, pts[0].y);
    var half = Math.max(2, Math.ceil(pts.length * 0.5));
    for (var i = 1; i < half; i += 1) {
      ctx.lineTo?.(pts[i].x, pts[i].y);
    }
    ctx.lineWidth = Math.max(0.7, (rimW || 1.1) * 0.8);
    ctx.strokeStyle = hiCol;
    ctx.stroke?.();
    ctx.restore?.();
  }

  function drawRivet(ctx, rx, ry, r, intensity, pal, hexMode) {
    var p = pal || resolveChaosFramePalette(null, null);
    ctx.save?.();
    ctx.beginPath?.();
    ctx.arc?.(rx + 0.4, ry + 0.6, r + 0.65, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(3, 2, 5, 0.85)';
    ctx.fill?.();

    ctx.beginPath?.();
    if (hexMode) {
      for (var k = 0; k < 6; k += 1) {
        var a = (k * Math.PI) / 3;
        var hx = rx + Math.cos(a) * r;
        var hy = ry + Math.sin(a) * r;
        if (k === 0) ctx.moveTo?.(hx, hy);
        else ctx.lineTo?.(hx, hy);
      }
      ctx.closePath?.();
    } else {
      ctx.arc?.(rx, ry, r, 0, Math.PI * 2);
    }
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
    ctx.lineWidth = 0.5;
    ctx.strokeStyle = 'rgba(' + p.trimHighlightRgb + ', ' + (0.35 + intensity * 0.32).toFixed(3) + ')';
    ctx.stroke?.();
    ctx.restore?.();
  }

  function drawChaosArrowHead(ctx, tipX, tipY, ux, uy, length, halfW, fillStyle, strokeStyle) {
    var px = -uy;
    var py = ux;
    var baseX = tipX - ux * length;
    var baseY = tipY - uy * length;
    var barbX = tipX - ux * (length * 1.24);
    var barbY = tipY - uy * (length * 1.24);
    var neckX = tipX - ux * (length * 0.72);
    var neckY = tipY - uy * (length * 0.72);

    ctx.beginPath?.();
    ctx.moveTo?.(tipX, tipY);
    ctx.lineTo?.(barbX + px * halfW, barbY + py * halfW);
    ctx.lineTo?.(neckX + px * (halfW * 0.34), neckY + py * (halfW * 0.34));
    ctx.lineTo?.(baseX, baseY);
    ctx.lineTo?.(neckX - px * (halfW * 0.34), neckY - py * (halfW * 0.34));
    ctx.lineTo?.(barbX - px * halfW, barbY - py * halfW);
    ctx.closePath?.();
    ctx.fillStyle = fillStyle;
    ctx.fill?.();
    if (strokeStyle) {
      ctx.lineWidth = 0.75;
      ctx.strokeStyle = strokeStyle;
      ctx.stroke?.();
    }
  }

  // Sculpted tiny brass skull boss (Khorne corner plates)
  function drawMiniBrassSkull(ctx, sx, sy, scale, pal) {
    ctx.save?.();
    ctx.translate?.(sx, sy);
    ctx.scale?.(scale, scale);
    // Shadow
    ctx.beginPath?.();
    ctx.arc?.(0.5, 0.8, 4.4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.fill?.();
    // Cranium + jaw
    ctx.beginPath?.();
    ctx.arc?.(0, -0.6, 3.8, Math.PI * 0.85, Math.PI * 0.15, false);
    ctx.lineTo?.(2.6, 2.2);
    ctx.lineTo?.(1.9, 3.8);
    ctx.lineTo?.(-1.9, 3.8);
    ctx.lineTo?.(-2.6, 2.2);
    ctx.closePath?.();
    ctx.fillStyle = makeLinearGrad(ctx, -3, -4, 3, 4, [
      [0, pal.trimHighlight],
      [0.45, pal.trimPrimary],
      [1, pal.trimDark],
    ], pal.trimPrimary);
    ctx.fill?.();
    ctx.lineWidth = 0.6;
    ctx.strokeStyle = pal.trimDark;
    ctx.stroke?.();
    // Eye sockets & nasal slit
    ctx.fillStyle = '#140406';
    ctx.beginPath?.();
    ctx.arc?.(-1.35, 0.1, 0.95, 0, Math.PI * 2);
    ctx.arc?.(1.35, 0.1, 0.95, 0, Math.PI * 2);
    ctx.fill?.();
    ctx.beginPath?.();
    ctx.moveTo?.(0, 0.9);
    ctx.lineTo?.(0.55, 2.0);
    ctx.lineTo?.(-0.55, 2.0);
    ctx.closePath?.();
    ctx.fill?.();
    ctx.restore?.();
  }

  // 3D shaded interlocking heavy dark-iron chain link (Khorne flanks)
  function drawChainLink(ctx, cx, cy, angle, rx, ry, thick, isFlat, pal) {
    ctx.save?.();
    ctx.translate?.(cx, cy);
    ctx.rotate?.(angle);
    if (isFlat) {
      // Front-facing oval link
      ctx.beginPath?.();
      ctx.ellipse?.(0.8, 1.0, rx, ry, 0, 0, Math.PI * 2);
      ctx.lineWidth = thick + 1.4;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.64)';
      ctx.stroke?.();

      ctx.beginPath?.();
      ctx.ellipse?.(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.lineWidth = thick;
      ctx.strokeStyle = makeLinearGrad(ctx, -rx, -ry, rx, ry, [
        [0, '#6B5A58'],
        [0.35, '#3E2D2E'],
        [0.75, '#1D1214'],
        [1, '#090506'],
      ], '#2A1B1D');
      ctx.stroke?.();

      // Top-left steel specular catchlight
      ctx.beginPath?.();
      ctx.ellipse?.(0, 0, rx, ry, 0, Math.PI * 0.92, Math.PI * 1.62);
      ctx.lineWidth = Math.max(0.7, thick * 0.35);
      ctx.strokeStyle = pal.trimPrimary;
      ctx.stroke?.();
    } else {
      // Edge-on interlocking link bar
      ctx.beginPath?.();
      ctx.roundRect?.(-thick * 0.65, -ry, thick * 1.3, ry * 2, thick * 0.55);
      if (!isFn(ctx.roundRect)) {
        traceRoundedRect(ctx, -thick * 0.65, -ry, thick * 1.3, ry * 2, thick * 0.55);
      }
      ctx.fillStyle = makeLinearGrad(ctx, -thick, 0, thick, 0, [
        [0, '#786663'],
        [0.45, '#3A2829'],
        [1, '#0F080A'],
      ], '#3A2829');
      ctx.fill?.();
      ctx.lineWidth = 0.65;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.stroke?.();
    }
    ctx.restore?.();
  }

  // Beer-Lambert realistic dark arterial oxblood clinging droplet (Khorne) or viscous ichor bead (Nurgle)
  function drawViscousDrop(ctx, dx, dy, r, swell, isIchor, pal) {
    var rad = r * (0.88 + 0.18 * swell);
    var len = rad * (1.85 + 0.45 * swell);
    ctx.save?.();
    // Cast drop shadow
    ctx.beginPath?.();
    ctx.ellipse?.(dx + 0.6, dy + len * 0.48, rad * 0.95, len * 0.54, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fill?.();

    // Teardrop silhouette
    ctx.beginPath?.();
    ctx.moveTo?.(dx, dy);
    ctx.bezierCurveTo?.(dx + rad * 0.55, dy + len * 0.35, dx + rad, dy + len * 0.72, dx, dy + len);
    ctx.bezierCurveTo?.(dx - rad, dy + len * 0.72, dx - rad * 0.55, dy + len * 0.35, dx, dy);
    ctx.closePath?.();

    if (isFn(ctx.createRadialGradient)) {
      var rg = ctx.createRadialGradient(dx - rad * 0.25, dy + len * 0.62, 0.1, dx, dy + len * 0.66, rad * 1.15);
      if (isIchor) {
        rg.addColorStop(0, '#8A8932');
        rg.addColorStop(0.55, pal.ichorColor);
        rg.addColorStop(1, '#1C1E0B');
      } else {
        rg.addColorStop(0, pal.oxbloodMid);
        rg.addColorStop(0.55, pal.oxbloodDark);
        rg.addColorStop(1, '#0F0102');
      }
      ctx.fillStyle = rg;
    } else {
      ctx.fillStyle = isIchor ? pal.ichorColor : pal.oxbloodDark;
    }
    ctx.fill?.();

    // Pinpoint wet meniscus highlight
    ctx.beginPath?.();
    ctx.arc?.(dx - rad * 0.28, dy + len * 0.66, Math.max(0.55, rad * 0.24), 0, Math.PI * 2);
    ctx.fillStyle = isIchor ? 'rgba(218, 224, 152, 0.72)' : 'rgba(255, 196, 196, 0.62)';
    ctx.fill?.();
    ctx.restore?.();
  }

  // C2 Centripetal Catmull-Rom volumetric tapered vine (Nurgle blight-vines)
  function evalCatmullRom(p0, p1, p2, p3, t) {
    var t2 = t * t;
    var t3 = t2 * t;
    return {
      x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
      y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
    };
  }

  function drawBlightVine(ctx, doc, ctrlPts, rStart, rEnd, pal) {
    if (!ctrlPts || ctrlPts.length < 3) return;
    var samples = [];
    var segSteps = 6;
    for (var i = 0; i < ctrlPts.length - 1; i += 1) {
      var p0 = ctrlPts[Math.max(0, i - 1)];
      var p1 = ctrlPts[i];
      var p2 = ctrlPts[i + 1];
      var p3 = ctrlPts[Math.min(ctrlPts.length - 1, i + 2)];
      for (var s = 0; s < segSteps; s += 1) {
        samples.push(evalCatmullRom(p0, p1, p2, p3, s / segSteps));
      }
    }
    samples.push(ctrlPts[ctrlPts.length - 1]);

    var leftPts = [];
    var rightPts = [];
    var n = samples.length;
    for (var j = 0; j < n; j += 1) {
      var prev = samples[Math.max(0, j - 1)];
      var next = samples[Math.min(n - 1, j + 1)];
      var dx = next.x - prev.x;
      var dy = next.y - prev.y;
      var len = Math.max(0.001, Math.hypot(dx, dy));
      var nx = -dy / len;
      var ny = dx / len;
      var u = j / Math.max(1, n - 1);
      var rad = lerp(rStart, rEnd, u) * (1 + 0.14 * Math.sin(u * Math.PI * 5));
      leftPts.push({ x: samples[j].x + nx * rad, y: samples[j].y + ny * rad });
      rightPts.push({ x: samples[j].x - nx * rad, y: samples[j].y - ny * rad });
    }

    var poly = leftPts.concat(rightPts.reverse());
    ctx.save?.();
    // Grounding cast shadow
    ctx.save?.();
    ctx.translate?.(1.4, 2.0);
    tracePoly(ctx, poly);
    ctx.fillStyle = 'rgba(4, 6, 3, 0.58)';
    ctx.fill?.();
    ctx.restore?.();

    // Organic mottled texture fill + cylindrical shadow
    tracePoly(ctx, poly);
    var grimePat = getNurgleGrimePattern(ctx, doc);
    ctx.fillStyle = grimePat || pal.vineBase;
    ctx.fill?.();
    ctx.fillStyle = makeLinearGrad(
      ctx,
      samples[0].x,
      samples[0].y - rStart,
      samples[n - 1].x,
      samples[n - 1].y + rStart,
      [
        [0, 'rgba(138, 150, 82, 0.42)'],
        [0.45, 'rgba(56, 67, 33, 0.18)'],
        [1, 'rgba(12, 16, 7, 0.74)'],
      ],
      'rgba(12, 16, 7, 0.25)'
    );
    ctx.fill?.();

    ctx.lineWidth = 0.75;
    ctx.strokeStyle = 'rgba(18, 22, 10, 0.85)';
    ctx.stroke?.();

    // Wet specular spine ridge
    ctx.beginPath?.();
    for (var k = 0; k < n; k += 1) {
      var u2 = k / Math.max(1, n - 1);
      var sp = samples[k];
      var lpt = leftPts[k];
      var hx = lerp(sp.x, lpt.x, 0.45);
      var hy = lerp(sp.y, lpt.y, 0.45);
      if (k === 0) ctx.moveTo?.(hx, hy);
      else ctx.lineTo?.(hx, hy);
      if (u2 > 0.88) break;
    }
    ctx.lineWidth = Math.max(0.55, rStart * 0.24);
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(164, 178, 104, 0.48)';
    ctx.stroke?.();
    ctx.restore?.();
  }

  // Faceted Marquise / Diamond-cut Gemstone (Slaanesh)
  function drawFacetedGem(ctx, gx, gy, rx, ry, angle, pal, glintAlpha) {
    ctx.save?.();
    ctx.translate?.(gx, gy);
    ctx.rotate?.(angle);

    // Rose-gold claw bezel + shadow
    ctx.beginPath?.();
    ctx.moveTo?.(0.5, -ry - 2.0);
    ctx.lineTo?.(rx + 2.2, 0.6);
    ctx.lineTo?.(0.5, ry + 2.2);
    ctx.lineTo?.(-rx - 1.8, 0.6);
    ctx.closePath?.();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.62)';
    ctx.fill?.();

    ctx.beginPath?.();
    ctx.moveTo?.(0, -ry - 1.5);
    ctx.lineTo?.(rx + 1.5, 0);
    ctx.lineTo?.(0, ry + 1.5);
    ctx.lineTo?.(-rx - 1.5, 0);
    ctx.closePath?.();
    ctx.fillStyle = makeLinearGrad(ctx, -rx, -ry, rx, ry, [
      [0, pal.trimHighlight],
      [0.5, pal.trimPrimary],
      [1, pal.trimDark],
    ], pal.trimPrimary);
    ctx.fill?.();

    // Gemstone body
    ctx.beginPath?.();
    ctx.moveTo?.(0, -ry);
    ctx.lineTo?.(rx, 0);
    ctx.lineTo?.(0, ry);
    ctx.lineTo?.(-rx, 0);
    ctx.closePath?.();
    ctx.fillStyle = makeLinearGrad(ctx, -rx * 0.8, -ry * 0.8, rx * 0.8, ry * 0.8, [
      [0, pal.gemDark],
      [0.42, pal.gemPrimary],
      [0.78, pal.glowSecondary],
      [1, pal.gemHighlight],
    ], pal.gemPrimary);
    ctx.fill?.();

    // Inner table facet
    var irx = rx * 0.48;
    var iry = ry * 0.48;
    ctx.beginPath?.();
    ctx.moveTo?.(0, -iry);
    ctx.lineTo?.(irx, 0);
    ctx.lineTo?.(0, iry);
    ctx.lineTo?.(-irx, 0);
    ctx.closePath?.();
    ctx.fillStyle = 'rgba(245, 208, 254, 0.24)';
    ctx.fill?.();
    ctx.lineWidth = 0.55;
    ctx.strokeStyle = 'rgba(255, 240, 255, 0.55)';
    ctx.stroke?.();

    // Crisp crown facet lines
    ctx.beginPath?.();
    ctx.moveTo?.(0, -ry);
    ctx.lineTo?.(0, -iry);
    ctx.moveTo?.(rx, 0);
    ctx.lineTo?.(irx, 0);
    ctx.moveTo?.(0, ry);
    ctx.lineTo?.(0, iry);
    ctx.moveTo?.(-rx, 0);
    ctx.lineTo?.(-irx, 0);
    ctx.strokeStyle = 'rgba(255, 224, 252, 0.45)';
    ctx.stroke?.();

    // Pinpoint specular flash + 4-point star glint
    ctx.beginPath?.();
    ctx.arc?.(-rx * 0.24, -ry * 0.24, Math.max(0.7, rx * 0.16), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 250, 255, 0.92)';
    ctx.fill?.();

    if (glintAlpha > 0.08) {
      var gLen = (rx + 3.5) * glintAlpha;
      ctx.beginPath?.();
      ctx.moveTo?.(-rx * 0.24 - gLen, -ry * 0.24);
      ctx.lineTo?.(-rx * 0.24 + gLen, -ry * 0.24);
      ctx.moveTo?.(-rx * 0.24, -ry * 0.24 - gLen);
      ctx.lineTo?.(-rx * 0.24, -ry * 0.24 + gLen);
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = 'rgba(255, 245, 255, ' + clamp(glintAlpha * 0.9, 0, 0.95).toFixed(3) + ')';
      ctx.stroke?.();
    }
    ctx.restore?.();
  }

  // Iconic Warhammer 40K Crimson Wax Purity Seal + Fluttering Twin Parchment Litany Ribbons
  function drawPuritySeal(ctx, sx, sy, sideDir, ribbonPhase, scale, pal) {
    ctx.save?.();
    ctx.translate?.(sx, sy);
    ctx.scale?.(scale, scale);

    // Twin parchment ribbons trailing outward & downward along the outer flank (clear of bottom bar!)
    for (var rIdx = 0; rIdx < 2; rIdx += 1) {
      var angleBase = rIdx === 0 ? Math.PI * 0.56 : Math.PI * 0.68;
      var len = rIdx === 0 ? 27 : 22;
      var ribW = rIdx === 0 ? 5.0 : 4.2;
      var ptsL = [];
      var ptsR = [];
      var spine = [];
      var segs = 7;
      for (var i = 0; i <= segs; i += 1) {
        var u = i / segs;
        var wave = Math.sin(ribbonPhase + u * 3.8 + rIdx * 1.3) * (1.2 + u * 2.5) * u;
        var baseAng = angleBase + (sideDir < 0 ? 0.14 : -0.14);
        var px = sideDir * Math.cos(baseAng) * (len * u) + wave * 0.85;
        var py = Math.sin(baseAng) * (len * u) + wave * 0.28;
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
        var half = ribW * 0.5 * (1 - 0.12 * (j / segs));
        ptsL.push({ x: spine[j].x + nx * half, y: spine[j].y + ny * half });
        ptsR.push({ x: spine[j].x - nx * half, y: spine[j].y - ny * half });
      }
      var tip = spine[spine.length - 1];
      var prevTip = spine[spine.length - 2];
      var tdx = tip.x - prevTip.x;
      var tdy = tip.y - prevTip.y;
      var tlen = Math.max(0.001, Math.hypot(tdx, tdy));
      var notchPt = { x: tip.x - (tdx / tlen) * 3.0, y: tip.y - (tdy / tlen) * 3.0 };

      var poly = ptsL.concat([notchPt], ptsR.reverse());
      // Ribbon shadow
      ctx.save?.();
      ctx.translate?.(1.1, 1.5);
      tracePoly(ctx, poly);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
      ctx.fill?.();
      ctx.restore?.();

      // Aged parchment gradient
      tracePoly(ctx, poly);
      ctx.fillStyle = makeLinearGrad(ctx, 0, 0, tip.x, tip.y, [
        [0, pal.parchmentLight],
        [0.65, '#D4C19B'],
        [1, pal.parchmentDark],
      ], pal.parchmentLight);
      ctx.fill?.();
      ctx.lineWidth = 0.6;
      ctx.strokeStyle = 'rgba(72, 54, 30, 0.72)';
      ctx.stroke?.();

      // Micro litany ink lines on parchment
      ctx.beginPath?.();
      for (var li = 1; li < spine.length - 1; li += 1) {
        var lp = spine[li];
        ctx.moveTo?.(lp.x - 1.2, lp.y - 0.3);
        ctx.lineTo?.(lp.x + 1.2, lp.y + 0.3);
      }
      ctx.lineWidth = 0.55;
      ctx.strokeStyle = 'rgba(66, 44, 24, 0.55)';
      ctx.stroke?.();
    }

    // Crimped Crimson Wax Seal Disc
    ctx.beginPath?.();
    ctx.arc?.(0.8, 1.1, 6.2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.62)';
    ctx.fill?.();

    ctx.beginPath?.();
    var lobes = 14;
    for (var k = 0; k < lobes * 2; k += 1) {
      var a = (k * Math.PI) / lobes;
      var rad = k % 2 === 0 ? 6.1 : 5.3;
      var wx = Math.cos(a) * rad;
      var wy = Math.sin(a) * rad;
      if (k === 0) ctx.moveTo?.(wx, wy);
      else ctx.lineTo?.(wx, wy);
    }
    ctx.closePath?.();
    if (isFn(ctx.createRadialGradient)) {
      var wg = ctx.createRadialGradient(-1.8, -1.8, 0.4, 0, 0, 6.2);
      wg.addColorStop(0, '#B91C28');
      wg.addColorStop(0.55, pal.waxSealColor);
      wg.addColorStop(1, pal.waxSealDark);
      ctx.fillStyle = wg;
    } else {
      ctx.fillStyle = pal.waxSealColor;
    }
    ctx.fill?.();
    ctx.lineWidth = 0.65;
    ctx.strokeStyle = '#38050A';
    ctx.stroke?.();

    // Inner stamped ring + tiny embossed gold skull/aquila dot
    ctx.beginPath?.();
    ctx.arc?.(0, 0, 3.6, 0, Math.PI * 2);
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = 'rgba(248, 180, 180, 0.42)';
    ctx.stroke?.();

    ctx.beginPath?.();
    ctx.arc?.(0, 0, 1.35, 0, Math.PI * 2);
    ctx.fillStyle = pal.trimHighlight;
    ctx.fill?.();

    ctx.restore?.();
  }

  /* ==========================================================================
   * 6 Bespoke Faction Chassis, Corners, Pilasters & Center Crests
   * ========================================================================== */

  function drawChassisRails(ctx, doc, fx, fy, fw, fh, pal, sim, intensity, slim) {
    var arch = pal.frameArch;
    var rOuter = slim ? 8 : 13;
    var rInner = slim ? 7 : 12;

    ctx.save?.();
    // 1. Tight contact Ambient Occlusion hugging the rail (2.5px-4px, zero muddy wide haze!)
    ctx.beginPath?.();
    traceFrameSilhouette(ctx, fx - 2.0, fy - 2.0, fw + 4.0, fh + 4.0, rOuter + 1.5, arch);
    ctx.lineWidth = slim ? 4.5 : 6.2;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.56)';
    ctx.stroke?.();

    // 2. Primary sculpted outer chassis rail
    ctx.beginPath?.();
    traceFrameSilhouette(ctx, fx - 1.2, fy - 1.2, fw + 2.4, fh + 2.4, rOuter, arch);
    if (arch === 'khorne-brass-chains') {
      ctx.lineWidth = slim ? 3.2 : 4.8;
      ctx.strokeStyle = makeLinearGrad(ctx, fx, fy, fx + fw, fy + fh, [
        [0, '#4A181D'],
        [0.35, '#20090C'],
        [0.7, '#3D1318'],
        [1, '#0F0406'],
      ], pal.ironPrimary);
      ctx.stroke?.();

      // Glowing molten furnace seam crackle inside armor joint (tight <= 7px optical bleed)
      var fPulse = 0.5 + 0.5 * Math.sin(sim.furnacePhase);
      ctx.beginPath?.();
      traceFrameSilhouette(ctx, fx + 0.2, fy + 0.2, fw - 0.4, fh - 0.4, rInner, arch);
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = 'rgba(' + pal.glowPrimaryRgb + ', ' + (0.14 + fPulse * 0.22 * intensity).toFixed(3) + ')';
      ctx.stroke?.();

      // Hammered brass inner trim
      ctx.beginPath?.();
      traceFrameSilhouette(ctx, fx + 0.5, fy + 0.5, fw - 1.0, fh - 1.0, rInner, arch);
      ctx.lineWidth = slim ? 1.25 : 1.75;
      ctx.strokeStyle = makeLinearGrad(ctx, fx, fy, fx + fw, fy, [
        [0, pal.trimDark],
        [0.24, pal.trimPrimary],
        [0.5, pal.trimHighlight],
        [0.78, pal.trimSecondary],
        [1, pal.trimDark],
      ], pal.trimPrimary);
      ctx.stroke?.();

      // Sculpted 3D blackened-iron & hammered-brass sawtooth armor cleats along top flange
      if (!slim) {
        var stepX = 36;
        for (var tx = fx + 48; tx < fx + fw - 48; tx += stepX) {
          if (Math.abs(tx - (fx + fw * 0.5)) < 46) continue;
          // Dark iron base collar
          ctx.fillStyle = pal.ironDark;
          ctx.fillRect?.(tx - 6.0, fy - 3.8, 12.0, 2.2);
          // Left lit brass bevel facet
          ctx.beginPath?.();
          ctx.moveTo?.(tx - 4.8, fy - 3.2);
          ctx.lineTo?.(tx, fy - 8.2);
          ctx.lineTo?.(tx, fy - 3.2);
          ctx.closePath?.();
          ctx.fillStyle = pal.trimHighlight;
          ctx.fill?.();
          // Right shadow brass facet
          ctx.beginPath?.();
          ctx.moveTo?.(tx, fy - 3.2);
          ctx.lineTo?.(tx, fy - 8.2);
          ctx.lineTo?.(tx + 4.8, fy - 3.2);
          ctx.closePath?.();
          ctx.fillStyle = pal.trimSecondary;
          ctx.fill?.();
          ctx.beginPath?.();
          ctx.moveTo?.(tx - 4.8, fy - 3.2);
          ctx.lineTo?.(tx, fy - 8.2);
          ctx.lineTo?.(tx + 4.8, fy - 3.2);
          ctx.lineWidth = 0.65;
          ctx.strokeStyle = pal.trimDark;
          ctx.stroke?.();
        }
      }
    } else if (arch === 'nurgle-blight-vines') {
      // Corroded ancient bronze + verdigris patina rail with pitted notches & creeping blight-vine tendrils
      ctx.lineWidth = slim ? 3.0 : 4.4;
      ctx.strokeStyle = makeLinearGrad(ctx, fx, fy, fx + fw, fy + fh, [
        [0, pal.trimDark],
        [0.25, pal.verdigrisDark],
        [0.52, pal.trimSecondary],
        [0.8, pal.verdigrisPrimary],
        [1, pal.ironDark],
      ], pal.trimSecondary);
      ctx.stroke?.();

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
        var swayTop = Math.sin(sim.vineSwayPhase * 0.9);
        // Creeping asymmetric blight-vine tendrils hugging outer top shoulders
        drawBlightVine(
          ctx,
          doc,
          [
            { x: fx + 34, y: fy - 1.5 },
            { x: fx + 62, y: fy - 5.2 + swayTop * 0.7 },
            { x: fx + 92, y: fy - 1.2 - swayTop * 0.5 },
            { x: fx + 124, y: fy - 4.0 + swayTop * 0.6 },
          ],
          2.6,
          0.7,
          pal
        );
        drawBlightVine(
          ctx,
          doc,
          [
            { x: fx + fw - 34, y: fy - 1.5 },
            { x: fx + fw - 66, y: fy - 4.8 - swayTop * 0.7 },
            { x: fx + fw - 98, y: fy - 1.0 + swayTop * 0.5 },
            { x: fx + fw - 128, y: fy - 3.8 - swayTop * 0.6 },
          ],
          2.6,
          0.7,
          pal
        );
        // Corroded verdigris pit notches & tiny spore pustules along top rail
        for (var np = fx + 150; np < fx + fw - 150; np += 72) {
          if (Math.abs(np - (fx + fw * 0.5)) < 46) continue;
          drawRivet(ctx, np, fy - 2.2, 1.35, intensity, pal, false);
          drawRivet(ctx, np + 5.5, fy - 1.6, 0.95, intensity, pal, false);
        }
      }
    } else if (arch === 'tzeentch-astrolabe') {
      // Midnight-lapis housing + double stepped filigree gold rails + sweeping avian shoulder fins
      ctx.lineWidth = slim ? 3.0 : 4.2;
      ctx.strokeStyle = makeLinearGrad(ctx, fx, fy, fx + fw, fy + fh, [
        [0, '#1C1848'],
        [0.5, '#0F0D2A'],
        [1, '#1B1840'],
      ], pal.ironPrimary);
      ctx.stroke?.();

      ctx.beginPath?.();
      traceFrameSilhouette(ctx, fx - 1.6, fy - 1.6, fw + 3.2, fh + 3.2, rOuter + 1, arch);
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = pal.trimPrimary;
      ctx.stroke?.();

      ctx.beginPath?.();
      traceFrameSilhouette(ctx, fx + 0.7, fy + 0.7, fw - 1.4, fh - 1.4, rInner, arch);
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = makeLinearGrad(ctx, fx, fy, fx + fw, fy, [
        [0, pal.trimSecondary],
        [0.3, pal.trimHighlight],
        [0.5, '#19D6FF'],
        [0.7, pal.trimHighlight],
        [1, pal.trimSecondary],
      ], pal.trimHighlight);
      ctx.stroke?.();

      // Sweeping avian filigree wing fins + geometric Egyptian gold chevron inlays along top rail
      if (!slim) {
        for (var sideT = -1; sideT <= 1; sideT += 2) {
          var cxT = sideT < 0 ? fx + 52 : fx + fw - 52;
          ctx.beginPath?.();
          ctx.moveTo?.(cxT, fy - 2.6);
          ctx.quadraticCurveTo?.(cxT + sideT * 26, fy - 9.5, cxT + sideT * 56, fy - 2.6);
          ctx.lineTo?.(cxT + sideT * 42, fy - 2.2);
          ctx.quadraticCurveTo?.(cxT + sideT * 20, fy - 5.8, cxT, fy - 2.6);
          ctx.closePath?.();
          ctx.fillStyle = pal.trimPrimary;
          ctx.fill?.();
          ctx.lineWidth = 0.7;
          ctx.strokeStyle = pal.trimHighlight;
          ctx.stroke?.();
        }
        for (var txCh = fx + 122; txCh < fx + fw - 122; txCh += 52) {
          if (Math.abs(txCh - (fx + fw * 0.5)) < 48) continue;
          ctx.beginPath?.();
          ctx.moveTo?.(txCh - 6, fy - 2.0);
          ctx.lineTo?.(txCh, fy - 5.2);
          ctx.lineTo?.(txCh + 6, fy - 2.0);
          ctx.lineWidth = 1.1;
          ctx.strokeStyle = pal.trimHighlight;
          ctx.stroke?.();
        }
      }
    } else if (arch === 'slaanesh-baroque-gems') {
      // Velvet-obsidian rail with tapered rose-gold filigree + gliding liquid-satin light wave
      ctx.lineWidth = slim ? 2.8 : 3.8;
      ctx.strokeStyle = makeLinearGrad(ctx, fx, fy, fx + fw, fy + fh, [
        [0, '#2A1132'],
        [0.5, '#130718'],
        [1, '#27122E'],
      ], pal.ironPrimary);
      ctx.stroke?.();

      var sheenU = 0.5 + 0.5 * Math.sin(sim.sheenPhase);
      var s0 = clamp(sheenU - 0.18, 0, 1);
      var s1 = clamp(sheenU, 0, 1);
      var s2 = clamp(sheenU + 0.18, 0, 1);
      ctx.beginPath?.();
      traceFrameSilhouette(ctx, fx + 0.5, fy + 0.5, fw - 1.0, fh - 1.0, rInner, arch);
      ctx.lineWidth = slim ? 1.15 : 1.5;
      ctx.strokeStyle = makeLinearGrad(ctx, fx, fy, fx + fw, fy + fh, [
        [0, pal.trimSecondary],
        [s0, pal.trimPrimary],
        [s1, pal.trimHighlight],
        [s2, pal.trimPrimary],
        [1, pal.trimDark],
      ], pal.trimPrimary);
      ctx.stroke?.();

      // Delicate Baroque rose-gold S-scroll arches & pearl-amethyst cabochon studs along upper rail
      if (!slim) {
        for (var stx = fx + 62; stx < fx + fw - 62; stx += 68) {
          if (Math.abs(stx - (fx + fw * 0.5)) < 48) continue;
          ctx.beginPath?.();
          ctx.moveTo?.(stx - 11, fy - 1.8);
          ctx.bezierCurveTo?.(stx - 5, fy - 6.2, stx + 5, fy - 6.2, stx + 11, fy - 1.8);
          ctx.lineWidth = 1.15;
          ctx.strokeStyle = pal.trimPrimary;
          ctx.stroke?.();
          ctx.beginPath?.();
          ctx.arc?.(stx, fy - 4.8, 1.35, 0, Math.PI * 2);
          ctx.fillStyle = pal.gemHighlight;
          ctx.fill?.();
        }
      }
    } else if (arch === 'imperium-ceramite-seals') {
      // Monumental Ultramarine-cobalt ceramite armor chassis + burnished cathedral-gold inner trim + sculpted crenellations
      ctx.lineWidth = slim ? 3.2 : 5.0;
      ctx.strokeStyle = makeLinearGrad(ctx, fx, fy, fx + fw, fy + fh, [
        [0, '#224691'],
        [0.45, '#132654'],
        [0.85, '#1B3675'],
        [1, '#0B1638'],
      ], pal.ironPrimary);
      ctx.stroke?.();

      var gleamU = 0.5 + 0.5 * Math.sin(sim.sheenPhase * 0.85);
      var g0 = clamp(gleamU - 0.15, 0, 1);
      var g1 = clamp(gleamU, 0, 1);
      var g2 = clamp(gleamU + 0.15, 0, 1);
      ctx.beginPath?.();
      traceFrameSilhouette(ctx, fx + 0.5, fy + 0.5, fw - 1.0, fh - 1.0, rInner, arch);
      ctx.lineWidth = slim ? 1.3 : 1.8;
      ctx.strokeStyle = makeLinearGrad(ctx, fx, fy, fx + fw, fy, [
        [0, pal.trimSecondary],
        [g0, pal.trimPrimary],
        [g1, pal.trimHighlight],
        [g2, pal.trimPrimary],
        [1, pal.trimDark],
      ], pal.trimPrimary);
      ctx.stroke?.();

      // Sculpted 3D chamfered Ultramarine-cobalt & cathedral-gold armor crenellation battlements
      if (!slim) {
        for (var cx = fx + 54; cx < fx + fw - 54; cx += 44) {
          if (Math.abs(cx - (fx + fw * 0.5)) < 50) continue;
          drawPolygonPlate(
            ctx,
            [
              { x: cx - 10, y: fy - 1.8 },
              { x: cx - 7.5, y: fy - 5.8 },
              { x: cx + 7.5, y: fy - 5.8 },
              { x: cx + 10, y: fy - 1.8 },
            ],
            '#183370',
            pal.trimHighlight,
            pal.trimDark,
            0.95
          );
          drawRivet(ctx, cx, fy - 3.6, 0.9, intensity, pal, true);
        }
      }
    } else {
      // chaos-undivided-altar: Forged obsidian-iron & segmented armor ribs + tarnished gold inner rail
      ctx.lineWidth = slim ? 3.1 : 4.4;
      ctx.strokeStyle = makeLinearGrad(ctx, fx, fy, fx + fw, fy + fh, [
        [0, pal.ironPrimary],
        [0.4, pal.ironSecondary],
        [0.75, pal.ironPrimary],
        [1, pal.ironDark],
      ], pal.ironSecondary);
      ctx.stroke?.();

      ctx.beginPath?.();
      traceFrameSilhouette(ctx, fx + 0.5, fy + 0.5, fw - 1.0, fh - 1.0, rInner, arch);
      ctx.lineWidth = slim ? 1.2 : 1.5;
      ctx.strokeStyle = makeLinearGrad(ctx, fx, fy, fx + fw, fy, [
        [0, pal.trimDark],
        [0.25, pal.trimPrimary],
        [0.5, pal.trimHighlight],
        [0.75, pal.trimSecondary],
        [1, pal.trimDark],
      ], pal.trimPrimary);
      ctx.stroke?.();

      // Stepped gothic iron-gold armor rib segments along top rail
      if (!slim) {
        for (var rx = fx + 52; rx < fx + fw - 52; rx += 46) {
          if (Math.abs(rx - (fx + fw * 0.5)) < 44) continue;
          drawPolygonPlate(
            ctx,
            [
              { x: rx - 8, y: fy - 1.5 },
              { x: rx - 5.5, y: fy - 5.0 },
              { x: rx + 5.5, y: fy - 5.0 },
              { x: rx + 8, y: fy - 1.5 },
            ],
            pal.ironPrimary,
            pal.trimPrimary,
            pal.trimDark,
            0.85
          );
        }
      }
    }
    ctx.restore?.();
  }

  function drawBespokeCorner(ctx, doc, cx, cy, sx, sy, opts) {
    var p = opts.palette || resolveChaosFramePalette(null, null);
    var arch = p.frameArch;
    var slim = Boolean(opts.slim);
    var intensity = opts.intensity || 0.7;
    var sim = opts.sim;
    var armH = slim ? 20 : 34;
    var armV = slim ? 14 : 22;
    var out = slim ? 2.2 : 3.4;
    var thick = slim ? 1.8 : 2.6;
    var ox = cx - sx * out;
    var oy = cy - sy * out;
    var ix = cx + sx * thick;
    var iy = cy + sy * thick;

    ctx.save?.();

    if (arch === 'khorne-brass-chains') {
      // Heavy 45-deg chamfered brass & iron armor backing + serrated battle-axe corner cleaver + brass skull boss
      var axPts = [
        { x: ox - sx * 1.5, y: oy + sy * 10 },
        { x: ox + sx * 10, y: oy - sy * 1.5 },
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
          [0, '#4F181D'],
          [0.5, p.ironSecondary],
          [1, p.ironDark],
        ], p.ironSecondary),
        p.trimHighlight,
        p.trimDark,
        slim ? 1.1 : 1.55
      );

      // Broad faceted battle-axe corner cleaver sweeping diagonally outward
      var diag = 0.70710678;
      var ux = -sx * diag;
      var uy = -sy * diag;
      var px = -uy;
      var py = ux;
      var bx = ox + sx * 4.5;
      var by = oy + sy * 4.5;
      var reach = slim ? 9.5 : 15.8;
      var bladeW = slim ? 6.2 : 9.4;
      var cleaverPts = [
        { x: bx + ux * reach + px * (bladeW * 0.48), y: by + uy * reach + py * (bladeW * 0.48) },
        { x: bx + ux * (reach * 1.08), y: by + uy * (reach * 1.08) },
        { x: bx + ux * reach - px * (bladeW * 0.48), y: by + uy * reach - py * (bladeW * 0.48) },
        { x: bx + ux * 3.0 - px * (bladeW * 0.62), y: by + uy * 3.0 - py * (bladeW * 0.62) },
        { x: bx, y: by },
        { x: bx + ux * 3.0 + px * (bladeW * 0.62), y: by + uy * 3.0 + py * (bladeW * 0.62) },
      ];
      drawPolygonPlate(
        ctx,
        cleaverPts,
        makeLinearGrad(ctx, bx, by, bx + ux * reach, by + uy * reach, [
          [0, p.trimDark],
          [0.5, p.trimPrimary],
          [1, p.trimHighlight],
        ], p.trimPrimary),
        p.trimHighlight,
        p.trimDark,
        0.95
      );

      if (!slim) {
        drawMiniBrassSkull(ctx, ox + sx * 4.2, oy + sy * 4.2, 0.92, p);
        drawRivet(ctx, ox + sx * (armH - 6), oy + sy * 2.2, 1.25, intensity, p, true);
        drawRivet(ctx, ox + sx * 2.2, oy + sy * (armV - 6), 1.25, intensity, p, true);
        // Realistic Beer-Lambert dark arterial oxblood droplets seeping from far-outer lower corner teeth
        if (sy < 0) {
          var swellK = 0.5 + 0.5 * Math.sin((sim?.furnacePhase || 0) * 0.7 + (sx > 0 ? 0.4 : 2.1));
          drawViscousDrop(ctx, ox - sx * 3.0, oy + sy * 1.0, 2.3, swellK, false, p);
        }
      } else {
        drawRivet(ctx, ox + sx * 4.2, oy + sy * 4.2, 1.1, intensity, p, true);
      }
    } else if (arch === 'nurgle-blight-vines') {
      // Corroded verdigris bronze corner plate + living C2 gnarled blight-vines + pustule clusters
      var nPts = [
        { x: ox, y: oy + sy * 7 },
        { x: ox + sx * 7, y: oy },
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
          [0.5, '#252B19'],
          [1, p.ironDark],
        ], p.ironSecondary),
        p.verdigrisPrimary,
        p.trimDark,
        slim ? 1.0 : 1.35
      );

      var sway = Math.sin((sim?.vineSwayPhase || 0) + (sx > 0 ? 0.3 : 1.9) + (sy > 0 ? 0.5 : 2.4));
      var vScale = slim ? 0.58 : 1.0;
      drawBlightVine(
        ctx,
        doc,
        [
          { x: ox + sx * (armH * 0.78), y: oy + sy * 1.2 },
          { x: ox + sx * (12 * vScale), y: oy - sy * (3.5 * vScale + sway * 1.1) },
          { x: ox - sx * (4.5 * vScale), y: oy - sy * (4.0 * vScale - sway * 0.8) },
          { x: ox - sx * (9.5 * vScale + sway * 1.2), y: oy + sy * (8.0 * vScale) },
          { x: ox - sx * (3.0 * vScale), y: oy + sy * (armV * 0.88) },
        ],
        slim ? 2.2 : 3.8,
        slim ? 0.7 : 1.1,
        p
      );
      if (!slim) {
        // Offshoot tendril curving outward
        drawBlightVine(
          ctx,
          doc,
          [
            { x: ox - sx * 2.5, y: oy - sy * 2.5 },
            { x: ox - sx * (11.5 + sway * 1.3), y: oy - sy * (7.2 - sway * 0.9) },
            { x: ox - sx * (18.5 + sway * 1.8), y: oy - sy * (3.5 + sway * 1.2) },
          ],
          2.3,
          0.55,
          p
        );
        // Clustered organic plague pustules in corner crook
        drawRivet(ctx, ox + sx * 5.2, oy + sy * 2.6, 1.85, intensity, p, false);
        drawRivet(ctx, ox + sx * 2.8, oy + sy * 5.4, 1.45, intensity, p, false);
        drawRivet(ctx, ox + sx * 8.2, oy + sy * 2.1, 1.2, intensity, p, false);
        // Clinging viscous olive-amber ichor bead under outer bottom corners
        if (sy < 0) {
          var swellN = 0.5 + 0.5 * Math.sin((sim?.vineSwayPhase || 0) * 0.65 + (sx > 0 ? 1.1 : 3.2));
          drawViscousDrop(ctx, ox - sx * 4.5, oy + sy * 0.5, 2.4, swellN, true, p);
        }
      } else {
        drawRivet(ctx, ox + sx * 4.5, oy + sy * 4.5, 1.35, intensity, p, false);
      }
    } else if (arch === 'tzeentch-astrolabe') {
      // Layered counter-rotating arcane astrolabe corner dials in midnight-lapis & gold filigree
      var dialX = ox + sx * 2.0;
      var dialY = oy + sy * 2.0;
      var outerR = slim ? 8.2 : 14.2;
      var innerR = slim ? 5.2 : 9.2;
      var rot = sim?.astrolabePhase || 0;
      var dir = sx * sy > 0 ? 1 : -1;

      // Stepped midnight-lapis corner backing
      drawPolygonPlate(
        ctx,
        [
          { x: ox, y: oy + sy * 4 },
          { x: ox + sx * 4, y: oy },
          { x: ox + sx * (armH - 3), y: oy },
          { x: ox + sx * (armH - 8), y: iy },
          { x: ix + sx * 4, y: iy },
          { x: ix, y: iy + sy * 4 },
          { x: ix, y: oy + sy * (armV - 6) },
          { x: ox, y: oy + sy * (armV - 2) },
        ],
        p.ironPrimary,
        p.trimHighlight,
        p.trimDark,
        1.0
      );

      // Astrolabe backing disc
      ctx.beginPath?.();
      ctx.arc?.(dialX, dialY, outerR, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(8, 7, 22, 0.90)';
      ctx.fill?.();
      ctx.lineWidth = slim ? 1.05 : 1.45;
      ctx.strokeStyle = p.trimPrimary;
      ctx.stroke?.();

      // Rotating outer astrolabe dial ring + diamond pointer ticks
      ctx.save?.();
      ctx.translate?.(dialX, dialY);
      ctx.rotate?.(rot * dir);
      ctx.beginPath?.();
      ctx.arc?.(0, 0, outerR - 2.2, 0, Math.PI * 2);
      ctx.lineWidth = 0.75;
      ctx.setLineDash?.([4.2, 2.8]);
      ctx.strokeStyle = p.trimHighlight;
      ctx.stroke?.();
      ctx.setLineDash?.([]);
      for (var tk = 0; tk < 4; tk += 1) {
        var ta = (tk * Math.PI) / 2;
        var tx0 = Math.cos(ta) * (outerR + 2.4);
        var ty0 = Math.sin(ta) * (outerR + 2.4);
        ctx.beginPath?.();
        ctx.moveTo?.(tx0, ty0);
        ctx.lineTo?.(Math.cos(ta + 0.14) * (outerR - 1.2), Math.sin(ta + 0.14) * (outerR - 1.2));
        ctx.lineTo?.(Math.cos(ta - 0.14) * (outerR - 1.2), Math.sin(ta - 0.14) * (outerR - 1.2));
        ctx.closePath?.();
        ctx.fillStyle = p.trimHighlight;
        ctx.fill?.();
      }
      ctx.restore?.();

      // Counter-rotating inner turquoise/cyan rune ring
      ctx.save?.();
      ctx.translate?.(dialX, dialY);
      ctx.rotate?.(-rot * 1.45 * dir);
      ctx.beginPath?.();
      ctx.arc?.(0, 0, innerR, 0, Math.PI * 2);
      ctx.lineWidth = slim ? 0.9 : 1.25;
      ctx.strokeStyle = 'rgba(' + p.prismRgbs[0] + ', 0.85)';
      ctx.stroke?.();
      for (var rt = 0; rt < 6; rt += 1) {
        var ra = (rt * Math.PI) / 3;
        ctx.beginPath?.();
        ctx.moveTo?.(Math.cos(ra) * (innerR - 2), Math.sin(ra) * (innerR - 2));
        ctx.lineTo?.(Math.cos(ra) * (innerR + 1.8), Math.sin(ra) * (innerR + 1.8));
        ctx.strokeStyle = rt % 2 === 0 ? p.trimHighlight : 'rgba(' + p.prismRgbs[2] + ', 0.9)';
        ctx.stroke?.();
      }
      ctx.restore?.();

      // Luminous center jewel pinpoint
      ctx.beginPath?.();
      ctx.arc?.(dialX, dialY, slim ? 1.8 : 2.8, 0, Math.PI * 2);
      ctx.fillStyle = p.coreHot;
      ctx.fill?.();
    } else if (arch === 'slaanesh-baroque-gems') {
      // Sweeping Baroque S-curve rose-gold scrollwork & curved sickle-thorns cradling a cut amethyst gemstone
      var sc = slim ? 0.62 : 1.0;
      ctx.save?.();
      // Velvet obsidian corner backing
      ctx.beginPath?.();
      ctx.moveTo?.(ox, oy + sy * (16 * sc));
      ctx.quadraticCurveTo?.(ox, oy, ox + sx * (16 * sc), oy);
      ctx.lineTo?.(ox + sx * (armH * 0.85), oy);
      ctx.lineTo?.(ox + sx * (armH * 0.72), iy);
      ctx.lineTo?.(ix + sx * 4, iy);
      ctx.lineTo?.(ix, iy + sy * 4);
      ctx.lineTo?.(ix, oy + sy * (armV * 0.8));
      ctx.closePath?.();
      ctx.fillStyle = p.ironPrimary;
      ctx.fill?.();
      ctx.lineWidth = 1.0;
      ctx.strokeStyle = p.trimPrimary;
      ctx.stroke?.();

      // Twin sweeping rose-gold S-scrolls & curved sickle thorns
      var scrollGrad = makeLinearGrad(ctx, ox, oy, ox + sx * 24 * sc, oy + sy * 20 * sc, [
        [0, p.trimHighlight],
        [0.5, p.trimPrimary],
        [1, p.trimDark],
      ], p.trimPrimary);

      ctx.beginPath?.();
      ctx.moveTo?.(ox + sx * (armH * 0.9), oy);
      ctx.bezierCurveTo?.(
        ox + sx * (12 * sc),
        oy - sy * (5.5 * sc),
        ox - sx * (4 * sc),
        oy - sy * (11 * sc),
        ox - sx * (14 * sc),
        oy - sy * (6.5 * sc)
      );
      ctx.bezierCurveTo?.(
        ox - sx * (10 * sc),
        oy - sy * (1.0 * sc),
        ox - sx * (1 * sc),
        oy - sy * (2 * sc),
        ox + sx * (2 * sc),
        oy + sy * (2 * sc)
      );
      ctx.lineWidth = slim ? 1.5 : 2.2;
      ctx.strokeStyle = scrollGrad;
      ctx.stroke?.();

      ctx.beginPath?.();
      ctx.moveTo?.(ox, oy + sy * (armV * 0.95));
      ctx.bezierCurveTo?.(
        ox - sx * (5.5 * sc),
        oy + sy * (12 * sc),
        ox - sx * (11 * sc),
        oy - sy * (3 * sc),
        ox - sx * (6.5 * sc),
        oy - sy * (14 * sc)
      );
      ctx.lineWidth = slim ? 1.4 : 2.0;
      ctx.strokeStyle = scrollGrad;
      ctx.stroke?.();

      // Faceted marquise amethyst gemstone at corner bezel
      var glint = Math.pow(0.5 + 0.5 * Math.sin((sim?.sheenPhase || 0) * 1.6 + (sx > 0 ? 0.5 : 2.3) + (sy > 0 ? 0.2 : 1.7)), 6);
      var gemAng = Math.atan2(sy, sx) + Math.PI * 0.25;
      drawFacetedGem(ctx, ox + sx * (2.2 * sc), oy + sy * (2.2 * sc), slim ? 3.5 : 5.4, slim ? 2.4 : 3.6, gemAng, p, glint);
      ctx.restore?.();
    } else if (arch === 'imperium-ceramite-seals') {
      // Heavy chamfered octagonal Ultramarine-cobalt & burnished cathedral-gold ceramite armor pauldron
      var pPts = [
        { x: ox - sx * 2.5, y: oy + sy * 8.5 },
        { x: ox + sx * 8.5, y: oy - sy * 2.5 },
        { x: ox + sx * (armH + 2), y: oy - sy * 2.0 },
        { x: ox + sx * (armH - 4), y: iy + sy * 1.2 },
        { x: ix + sx * 6.5, y: iy + sy * 1.2 },
        { x: ix + sx * 1.2, y: iy + sy * 6.5 },
        { x: ix + sx * 1.2, y: oy + sy * (armV - 4) },
        { x: ox - sx * 2.0, y: oy + sy * (armV + 2) },
      ];
      drawPolygonPlate(
        ctx,
        pPts,
        makeLinearGrad(ctx, ox, oy, ox + sx * armH, oy + sy * armV, [
          [0, '#2954AD'],
          [0.45, '#193575'],
          [1, '#0C1B44'],
        ], p.ironPrimary),
        p.trimHighlight,
        p.trimDark,
        slim ? 1.25 : 1.85
      );

      // Stepped cathedral-gold shoulder armor corner cap (zero chaos spikes!)
      var diagI = 0.70710678;
      var iux = -sx * diagI;
      var iuy = -sy * diagI;
      var ipx = -iuy;
      var ipy = iux;
      var ibx = ox + sx * 2.0;
      var iby = oy + sy * 2.0;
      var capReach = slim ? 6.0 : 9.6;
      var capW = slim ? 4.2 : 6.4;
      drawPolygonPlate(
        ctx,
        [
          { x: ibx + iux * capReach + ipx * (capW * 0.4), y: iby + iuy * capReach + ipy * (capW * 0.4) },
          { x: ibx + iux * capReach - ipx * (capW * 0.4), y: iby + iuy * capReach - ipy * (capW * 0.4) },
          { x: ibx + iux * 1.5 - ipx * capW, y: iby + iuy * 1.5 - ipy * capW },
          { x: ibx - sx * 1.0, y: iby - sy * 1.0 },
          { x: ibx + iux * 1.5 + ipx * capW, y: iby + iuy * 1.5 + ipy * capW },
        ],
        makeLinearGrad(ctx, ibx, iby, ibx + iux * capReach, iby + iuy * capReach, [
          [0, p.trimSecondary],
          [0.5, p.trimPrimary],
          [1, p.trimHighlight],
        ], p.trimPrimary),
        p.trimHighlight,
        p.trimDark,
        0.9
      );

      // Recessed metallic hex-bolts
      var hr = slim ? 1.2 : 1.55;
      drawRivet(ctx, ox + sx * 4.2, oy + sy * 4.2, hr, intensity, p, true);
      drawRivet(ctx, ox + sx * (armH * 0.65), oy + sy * 2.2, hr * 0.85, intensity, p, true);
      if (!slim) {
        drawRivet(ctx, ox + sx * 2.2, oy + sy * (armV * 0.68), hr * 0.85, intensity, p, true);
      }
    } else {
      // chaos-undivided-altar: Sculpted curved forged-iron Chaos talon/claw armor clasps (NO wire-ball sticks!)
      var cPts = [
        { x: ox, y: oy + sy * 7 },
        { x: ox + sx * 7, y: oy },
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
        slim ? 1.15 : 1.65
      );

      // Broad curved forged-iron Chaos talon/claw gripping corner diagonally
      var cScale = slim ? 0.62 : 1.0;
      var talonPts = [
        { x: ox - sx * (14.5 * cScale), y: oy - sy * (13.0 * cScale) },
        { x: ox - sx * (5.5 * cScale), y: oy - sy * (9.5 * cScale) },
        { x: ox + sx * (5.0 * cScale), y: oy - sy * (1.2 * cScale) },
        { x: ox + sx * (1.2 * cScale), y: oy + sy * (1.2 * cScale) },
        { x: ox - sx * (1.2 * cScale), y: oy + sy * (5.0 * cScale) },
        { x: ox - sx * (9.5 * cScale), y: oy - sy * (5.5 * cScale) },
      ];
      drawPolygonPlate(
        ctx,
        talonPts,
        makeLinearGrad(ctx, ox, oy, ox - sx * 14 * cScale, oy - sy * 13 * cScale, [
          [0, p.ironPrimary],
          [0.55, p.trimSecondary],
          [1, p.trimHighlight],
        ], p.trimPrimary),
        p.trimHighlight,
        p.trimDark,
        0.9
      );

      // Tarnished gold ridge spine along talon
      ctx.beginPath?.();
      ctx.moveTo?.(ox + sx * 2.0, oy + sy * 2.0);
      ctx.quadraticCurveTo?.(ox - sx * (5 * cScale), oy - sy * (6 * cScale), ox - sx * (13.5 * cScale), oy - sy * (12 * cScale));
      ctx.lineWidth = slim ? 0.9 : 1.3;
      ctx.strokeStyle = p.trimHighlight;
      ctx.stroke?.();

      drawRivet(ctx, ox + sx * 4.5, oy + sy * 4.5, slim ? 1.15 : 1.45, intensity, p, false);
      if (!slim) {
        drawRivet(ctx, ox + sx * (armH * 0.6), oy + sy * 2.3, 1.2, intensity, p, false);
        drawRivet(ctx, ox + sx * 2.3, oy + sy * (armV * 0.62), 1.2, intensity, p, false);
      }
    }
    ctx.restore?.();
  }

  // Bespoke Left & Right Side Architecture (Pilasters / Chains / Blight Vines / Prisms / Corset Filigree / Gothic Lancets)
  function drawFactionSideFlanks(ctx, doc, fx, fy, fw, fh, pal, sim, intensity) {
    var arch = pal.frameArch;
    var midY = fy + fh * 0.5;
    var clampH = Math.min(64, Math.max(28, fh * 0.66));
    var topY = midY - clampH * 0.5;
    var botY = midY + clampH * 0.5;

    ctx.save?.();
    for (var side = -1; side <= 1; side += 2) {
      var edgeX = side < 0 ? fx - 1.5 : fx + fw + 1.5;

      if (arch === 'khorne-brass-chains') {
        // Vertical heavy 3D interlocking dark-iron chain anchored between brass shackles along flanks
        var chainX = edgeX + side * 12.5;
        var shackleTopY = topY + 2;
        var shackleBotY = botY - 2;
        // Anchor bracket shackles
        drawPolygonPlate(
          ctx,
          [
            { x: edgeX, y: shackleTopY - 4 },
            { x: chainX + side * 4.5, y: shackleTopY - 3 },
            { x: chainX + side * 4.5, y: shackleTopY + 3 },
            { x: edgeX, y: shackleTopY + 4 },
          ],
          pal.ironPrimary,
          pal.trimHighlight,
          pal.trimDark,
          0.9
        );
        drawPolygonPlate(
          ctx,
          [
            { x: edgeX, y: shackleBotY - 4 },
            { x: chainX + side * 4.5, y: shackleBotY - 3 },
            { x: chainX + side * 4.5, y: shackleBotY + 3 },
            { x: edgeX, y: shackleBotY + 4 },
          ],
          pal.ironPrimary,
          pal.trimHighlight,
          pal.trimDark,
          0.9
        );
        drawRivet(ctx, chainX, shackleTopY, 1.4, intensity, pal, true);
        drawRivet(ctx, chainX, shackleBotY, 1.4, intensity, pal, true);

        // Interlocking 3D metallic links
        var span = Math.max(20, shackleBotY - shackleTopY - 6);
        var linkCount = Math.max(4, Math.round(span / 8.5));
        for (var li = 0; li <= linkCount; li += 1) {
          var u = li / linkCount;
          var ly = lerp(shackleTopY + 3, shackleBotY - 3, u);
          var sag = Math.sin(u * Math.PI) * (1.8 + 0.55 * Math.sin(sim.swayPhase + side));
          drawChainLink(ctx, chainX + side * sag, ly, 0, 3.6, 5.2, 2.0, li % 2 === 0, pal);
        }

        // Short hanging drop chain links cleanly off the outer bottom shackle (aligned with flank chain, well outside composer!)
        var dropX = edgeX + side * 12.5;
        var dropY0 = fy + fh - 3;
        var swing = Math.sin(sim.swayPhase * 0.9 + (side < 0 ? 0.5 : 2.2)) * 1.4;
        drawChainLink(ctx, dropX + swing * 0.4, dropY0 + 5, 0.1 * swing, 3.0, 4.4, 1.75, true, pal);
        drawChainLink(ctx, dropX + swing * 0.9, dropY0 + 12, 0.15 * swing, 2.8, 4.0, 1.65, false, pal);
      } else if (arch === 'nurgle-blight-vines') {
        // Coiling living C2 blight-vine creeping along the flank + spore pustules
        var swayV = Math.sin(sim.vineSwayPhase + (side < 0 ? 0.2 : 2.1));
        drawBlightVine(
          ctx,
          doc,
          [
            { x: edgeX + side * 1.5, y: topY - 4 },
            { x: edgeX + side * (12.5 + swayV * 1.5), y: topY + clampH * 0.28 },
            { x: edgeX + side * (5.5 - swayV * 1.2), y: midY },
            { x: edgeX + side * (13.5 + swayV * 1.6), y: topY + clampH * 0.74 },
            { x: edgeX + side * 1.5, y: botY + 4 },
          ],
          3.4,
          2.2,
          pal
        );
        // Smaller thorny side tendril
        drawBlightVine(
          ctx,
          doc,
          [
            { x: edgeX + side * (10 + swayV), y: midY - 4 },
            { x: edgeX + side * (20 + swayV * 2.0), y: midY + 4 },
            { x: edgeX + side * (25 + swayV * 2.4), y: midY + 11 },
          ],
          1.9,
          0.5,
          pal
        );
        drawRivet(ctx, edgeX + side * 6.5, midY, 1.8, intensity, pal, false);
        drawRivet(ctx, edgeX + side * 8.5, midY - 6, 1.3, intensity, pal, false);
      } else if (arch === 'tzeentch-astrolabe') {
        // Faceted iridescent crystalline prism pilasters connected by a slender gold spine bar
        ctx.beginPath?.();
        ctx.moveTo?.(edgeX + side * 8.5, topY + 4);
        ctx.lineTo?.(edgeX + side * 8.5, botY - 4);
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = pal.trimSecondary;
        ctx.stroke?.();
        var shardH = Math.min(18, clampH * 0.28);
        for (var si = -1; si <= 1; si += 1) {
          var sy = midY + si * (shardH * 1.18);
          var sx = edgeX + side * (si === 0 ? 11.5 : 8.5);
          var sw = si === 0 ? 6.2 : 4.8;
          var sh = si === 0 ? shardH * 0.56 : shardH * 0.44;
          var prismPts = [
            { x: sx, y: sy - sh },
            { x: sx + side * sw, y: sy },
            { x: sx, y: sy + sh },
            { x: sx - side * (sw * 0.55), y: sy },
          ];
          var phaseShift = (Math.sin(sim.astrolabePhase * 2.2 + si * 1.4 + (side < 0 ? 0 : 1.7)) + 1) * 0.5;
          var cA = pal.prismRgbs[Math.abs(si) % pal.prismRgbs.length];
          var cB = pal.prismRgbs[(Math.abs(si) + 1) % pal.prismRgbs.length];
          drawPolygonPlate(
            ctx,
            prismPts,
            makeLinearGrad(ctx, sx - sw, sy - sh, sx + sw, sy + sh, [
              [0, 'rgba(' + cA + ', ' + (0.72 + 0.22 * phaseShift).toFixed(3) + ')'],
              [0.55, 'rgba(' + cB + ', 0.84)'],
              [1, 'rgba(12, 10, 32, 0.92)'],
            ], 'rgba(' + cA + ', 0.8)'),
            pal.trimHighlight,
            pal.trimSecondary,
            1.0
          );
          // Crisp facet gleam line
          ctx.beginPath?.();
          ctx.moveTo?.(sx, sy - sh + 1.5);
          ctx.lineTo?.(sx, sy + sh - 1.5);
          ctx.lineWidth = 0.7;
          ctx.strokeStyle = 'rgba(224, 248, 255, 0.75)';
          ctx.stroke?.();
        }
      } else if (arch === 'slaanesh-baroque-gems') {
        // Slender corset-laced double rose-gold filigree ribs + central inlaid amethyst gem + outer thorn tassel
        var ribX = edgeX + side * 9.5;
        ctx.beginPath?.();
        ctx.moveTo?.(edgeX, topY);
        ctx.bezierCurveTo?.(ribX + side * 6, topY + clampH * 0.25, edgeX + side * 2, midY - 6, ribX, midY);
        ctx.bezierCurveTo?.(edgeX + side * 2, midY + 6, ribX + side * 6, botY - clampH * 0.25, edgeX, botY);
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = pal.trimPrimary;
        ctx.stroke?.();

        ctx.beginPath?.();
        ctx.moveTo?.(edgeX + side * 2, topY + 6);
        ctx.bezierCurveTo?.(edgeX + side * 2, midY - 12, ribX + side * 4, midY - 6, ribX - side * 2, midY);
        ctx.bezierCurveTo?.(ribX + side * 4, midY + 6, edgeX + side * 2, midY + 12, edgeX + side * 2, botY - 6);
        ctx.lineWidth = 1.05;
        ctx.strokeStyle = pal.trimHighlight;
        ctx.stroke?.();

        var gemGlint = Math.pow(0.5 + 0.5 * Math.sin(sim.sheenPhase * 1.8 + (side < 0 ? 1.0 : 3.4)), 6);
        drawFacetedGem(ctx, ribX + side * 1.5, midY, 4.2, 3.0, side < 0 ? 0 : Math.PI, pal, gemGlint);

        // Delicate outer-flank rose-gold thorn tassel (well outside composer bottom bar!)
        var tY0 = fy + fh - 6;
        var tSway = Math.sin(sim.clothPhase * 0.7 + (side < 0 ? 0.3 : 1.9)) * 1.6;
        ctx.beginPath?.();
        ctx.moveTo?.(edgeX + side * 7, tY0);
        ctx.quadraticCurveTo?.(edgeX + side * (11 + tSway * 0.5), tY0 + 9, edgeX + side * (8 + tSway), tY0 + 18);
        ctx.lineWidth = 1.15;
        ctx.strokeStyle = pal.trimPrimary;
        ctx.stroke?.();
        ctx.beginPath?.();
        ctx.arc?.(edgeX + side * (8 + tSway), tY0 + 18, 1.5, 0, Math.PI * 2);
        ctx.fillStyle = pal.gemHighlight;
        ctx.fill?.();
      } else if (arch === 'imperium-ceramite-seals') {
        // Gothic cathedral buttress pilasters with pointed lancet arch cutout emitting warm sanctuary gold light
        var pilW = 13.5;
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
            [0, '#224691'],
            [0.5, '#132654'],
            [1, '#09122E'],
          ], pal.ironPrimary),
          pal.trimHighlight,
          pal.trimDark,
          1.35
        );

        // Pointed Gothic lancet arch cutout glowing softly with warm sanctuary gold
        var lx = pilX + side * (pilW * 0.48);
        var lancetH = Math.min(24, clampH * 0.44);
        ctx.beginPath?.();
        ctx.moveTo?.(lx, midY - lancetH * 0.55);
        ctx.quadraticCurveTo?.(lx + side * 3.8, midY - lancetH * 0.15, lx + side * 3.2, midY + lancetH * 0.45);
        ctx.lineTo?.(lx - side * 3.2, midY + lancetH * 0.45);
        ctx.quadraticCurveTo?.(lx - side * 3.8, midY - lancetH * 0.15, lx, midY - lancetH * 0.55);
        ctx.closePath?.();
        ctx.fillStyle = makeLinearGrad(ctx, lx, midY - lancetH * 0.5, lx, midY + lancetH * 0.5, [
          [0, pal.trimHighlight],
          [0.55, 'rgba(236, 193, 100, 0.72)'],
          [1, 'rgba(155, 113, 28, 0.45)'],
        ], pal.trimPrimary);
        ctx.fill?.();
        ctx.lineWidth = 0.85;
        ctx.strokeStyle = pal.trimDark;
        ctx.stroke?.();

        drawRivet(ctx, pilX + side * (pilW * 0.5), topY + 3.5, 1.3, intensity, pal, true);
        drawRivet(ctx, pilX + side * (pilW * 0.5), botY - 3.5, 1.3, intensity, pal, true);
      } else {
        // chaos-undivided-altar: Recessed vertical Chaos rune pilasters with glowing engraved chevron runes
        var rPilW = 12.0;
        var rPts = [
          { x: edgeX, y: topY },
          { x: edgeX + side * rPilW, y: topY + 6 },
          { x: edgeX + side * rPilW, y: botY - 6 },
          { x: edgeX, y: botY },
        ];
        drawPolygonPlate(
          ctx,
          rPts,
          makeLinearGrad(ctx, edgeX, topY, edgeX + side * rPilW, botY, [
            [0, pal.ironPrimary],
            [0.5, pal.ironSecondary],
            [1, pal.ironDark],
          ], pal.ironSecondary),
          pal.trimPrimary,
          pal.trimDark,
          1.15
        );
        // 3 engraved glowing Chaos chevron runes
        var rxC = edgeX + side * (rPilW * 0.52);
        for (var ri = -1; ri <= 1; ri += 1) {
          var ryC = midY + ri * 12;
          var rGlow = 0.55 + 0.45 * Math.sin(sim.starPhase + ri * 1.2 + (side < 0 ? 0 : 1.5));
          ctx.beginPath?.();
          ctx.moveTo?.(rxC - 2.8, ryC + 2.2);
          ctx.lineTo?.(rxC, ryC - 2.6);
          ctx.lineTo?.(rxC + 2.8, ryC + 2.2);
          ctx.lineWidth = 1.4;
          ctx.strokeStyle = 'rgba(' + (ri === 0 ? pal.glowPrimaryRgb : pal.glowSecondaryRgb) + ', ' + (rGlow * intensity).toFixed(3) + ')';
          ctx.stroke?.();
        }
        drawRivet(ctx, rxC, topY + 7, 1.15, intensity, pal, false);
        drawRivet(ctx, rxC, botY - 7, 1.15, intensity, pal, false);
      }
    }

    ctx.restore?.();
  }

  // Commanding Top-Center Faction Crest (48-76px wide, 14-22px above top rail, strictly inside SAFE_MARGIN=18)
  function drawFactionCenterCrest(ctx, mx, my, sim, focusMix, streamMix, pointerBoost, pal) {
    var p = pal || resolveChaosFramePalette(null, null);
    var arch = p.frameArch;
    ctx.save?.();
    var pulse = 0.5 + 0.5 * Math.sin(sim.starPhase);
    var glowAlpha = clamp(blendStateVal(0.28, 0.48, 0.78, focusMix, streamMix) + pointerBoost * 0.25, 0.12, 0.96);

    // Tight optical collar aura (<= 17px radius — never muddy!)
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
      // Grand Sculpted 74px Double-Headed Imperial Aquila on Ultramarine Shield Gorget
      drawPolygonPlate(
        ctx,
        [
          { x: mx - 24, y: my + 2 },
          { x: mx - 18, y: my - 9 },
          { x: mx + 18, y: my - 9 },
          { x: mx + 24, y: my + 2 },
          { x: mx + 11, y: my + 10 },
          { x: mx - 11, y: my + 10 },
        ],
        p.ironPrimary,
        p.trimHighlight,
        p.trimDark,
        1.1
      );

      for (var side = -1; side <= 1; side += 2) {
        // Tiered outstretched pinion feather wings (~74px total wingspan!)
        ctx.beginPath?.();
        ctx.moveTo?.(mx + side * 3.5, my - 3.0);
        ctx.lineTo?.(mx + side * 37.0, my - 11.5);
        ctx.lineTo?.(mx + side * 33.5, my - 6.8);
        ctx.lineTo?.(mx + side * 31.0, my - 3.0);
        ctx.lineTo?.(mx + side * 27.5, my + 0.5);
        ctx.lineTo?.(mx + side * 23.0, my + 3.8);
        ctx.lineTo?.(mx + side * 17.5, my + 6.0);
        ctx.lineTo?.(mx + side * 5.0, my + 5.8);
        ctx.closePath?.();
        ctx.fillStyle = makeLinearGrad(ctx, mx, my - 10, mx + side * 36, my + 6, [
          [0, p.trimHighlight],
          [0.55, p.trimPrimary],
          [1, p.trimSecondary],
        ], p.trimPrimary);
        ctx.fill?.();
        ctx.lineWidth = 0.85;
        ctx.strokeStyle = p.trimDark;
        ctx.stroke?.();

        // Carved feather pinion grooves
        ctx.beginPath?.();
        ctx.moveTo?.(mx + side * 8.5, my - 1.2);
        ctx.lineTo?.(mx + side * 31.5, my - 6.5);
        ctx.moveTo?.(mx + side * 8.5, my + 1.2);
        ctx.lineTo?.(mx + side * 26.5, my - 2.0);
        ctx.moveTo?.(mx + side * 8.0, my + 3.2);
        ctx.lineTo?.(mx + side * 21.0, my + 1.5);
        ctx.lineWidth = 0.7;
        ctx.strokeStyle = p.trimDark;
        ctx.stroke?.();

        // Twin proud eagle heads facing outward
        ctx.beginPath?.();
        ctx.moveTo?.(mx + side * 1.8, my - 4.0);
        ctx.lineTo?.(mx + side * 4.8, my - 14.2);
        ctx.lineTo?.(mx + side * 10.2, my - 12.2);
        ctx.lineTo?.(mx + side * 7.4, my - 9.4);
        ctx.lineTo?.(mx + side * 5.2, my - 3.2);
        ctx.closePath?.();
        ctx.fillStyle = p.trimHighlight;
        ctx.fill?.();
        ctx.lineWidth = 0.7;
        ctx.strokeStyle = p.trimDark;
        ctx.stroke?.();

        // Eagle tail talons
        ctx.beginPath?.();
        ctx.moveTo?.(mx + side * 2.2, my + 5.0);
        ctx.lineTo?.(mx + side * 7.8, my + 11.2);
        ctx.lineTo?.(mx + side * 4.0, my + 11.6);
        ctx.lineTo?.(mx + side * 1.4, my + 7.2);
        ctx.closePath?.();
        ctx.fillStyle = p.trimSecondary;
        ctx.fill?.();
      }
      // Central chest shield with glowing sanctum jewel
      drawPolygonPlate(
        ctx,
        [
          { x: mx, y: my - 9.2 },
          { x: mx + 5.4, y: my - 1.5 },
          { x: mx + 3.4, y: my + 7.8 },
          { x: mx, y: my + 11.2 },
          { x: mx - 3.4, y: my + 7.8 },
          { x: mx - 5.4, y: my - 1.5 },
        ],
        p.ironPrimary,
        p.trimHighlight,
        p.trimDark,
        1.0
      );
      ctx.beginPath?.();
      ctx.arc?.(mx, my + 0.5, 2.5 + 0.3 * pulse, 0, Math.PI * 2);
      ctx.fillStyle = p.coreGlow;
      ctx.fill?.();
    } else if (arch === 'khorne-brass-chains' || p.sigil === 'khorne') {
      // Commanding 56px Forged Blood-Brass Mark of Khorne on angled warplate gorget
      drawPolygonPlate(
        ctx,
        [
          { x: mx - 28, y: my + 3 },
          { x: mx - 20, y: my - 10 },
          { x: mx + 20, y: my - 10 },
          { x: mx + 28, y: my + 3 },
          { x: mx + 14, y: my + 11 },
          { x: mx - 14, y: my + 11 },
        ],
        p.ironDark,
        p.trimPrimary,
        p.trimDark,
        1.25
      );
      // Twin short flanking brass spikes on gorget
      for (var ks = -1; ks <= 1; ks += 2) {
        drawPolygonPlate(
          ctx,
          [
            { x: mx + ks * 21, y: my - 4 },
            { x: mx + ks * 29, y: my - 13 },
            { x: mx + ks * 26, y: my + 1 },
          ],
          p.trimPrimary,
          p.trimHighlight,
          p.trimDark,
          0.75
        );
      }
      // Angular horned skull-rune Mark of Khorne
      var khPts = [
        { x: mx - 16.0, y: my - 14.2 },
        { x: mx - 11.5, y: my - 15.6 },
        { x: mx - 6.8, y: my - 8.2 },
        { x: mx + 6.8, y: my - 8.2 },
        { x: mx + 11.5, y: my - 15.6 },
        { x: mx + 16.0, y: my - 14.2 },
        { x: mx + 11.0, y: my - 3.6 },
        { x: mx + 14.4, y: my + 2.0 },
        { x: mx + 7.4, y: my + 3.8 },
        { x: mx + 9.2, y: my + 10.6 },
        { x: mx + 3.0, y: my + 10.6 },
        { x: mx, y: my + 12.5 },
        { x: mx - 3.0, y: my + 10.6 },
        { x: mx - 9.2, y: my + 10.6 },
        { x: mx - 7.4, y: my + 3.8 },
        { x: mx - 14.4, y: my + 2.0 },
        { x: mx - 11.0, y: my - 3.6 },
      ];
      drawPolygonPlate(
        ctx,
        khPts,
        makeLinearGrad(ctx, mx - 16, my - 16, mx + 16, my + 16, [
          [0, p.trimHighlight],
          [0.5, p.trimPrimary],
          [1, p.trimDark],
        ], p.trimPrimary),
        p.trimHighlight,
        p.trimDark,
        1.0
      );
      // Crimson-enamel inner core
      drawPolygonPlate(
        ctx,
        [
          { x: mx - 5.5, y: my - 5.2 },
          { x: mx + 5.5, y: my - 5.2 },
          { x: mx + 4.0, y: my + 7.2 },
          { x: mx - 4.0, y: my + 7.2 },
        ],
        p.oxbloodDark,
        p.glowPrimary,
        '#090102',
        0.95
      );
      ctx.beginPath?.();
      ctx.arc?.(mx, my + 0.8, 3.2 + 0.5 * pulse, 0, Math.PI * 2);
      ctx.fillStyle = p.coreGlow;
      ctx.fill?.();
    } else if (arch === 'nurgle-blight-vines' || p.sigil === 'nurgle') {
      // 52px Heavy Corroded Verdigris Bronze Mark of Nurgle with 3 sunken murky bile-amber censer orbs
      drawPolygonPlate(
        ctx,
        [
          { x: mx - 24, y: my + 2 },
          { x: mx - 17, y: my - 11 },
          { x: mx, y: my - 16 },
          { x: mx + 17, y: my - 11 },
          { x: mx + 24, y: my + 2 },
          { x: mx + 14, y: my + 11 },
          { x: mx - 14, y: my + 11 },
        ],
        makeLinearGrad(ctx, mx - 22, my - 15, mx + 22, my + 12, [
          [0, p.verdigrisPrimary],
          [0.45, '#28301B'],
          [1, p.ironDark],
        ], p.ironSecondary),
        p.verdigrisPrimary,
        p.trimDark,
        1.25
      );
      var nPts = [
        { x: mx, y: my - 6.8 },
        { x: mx - 6.6, y: my + 5.0 },
        { x: mx + 6.6, y: my + 5.0 },
      ];
      for (var na = 0; na < 3; na += 1) {
        var angN = -Math.PI / 2 + (na * Math.PI * 2) / 3 + Math.PI / 3;
        var nux = Math.cos(angN);
        var nuy = Math.sin(angN);
        drawChaosArrowHead(ctx, mx + nux * 16.5, my + nuy * 16.5, nux, nuy, 5.2, 2.8, p.trimSecondary, p.verdigrisPrimary);
      }
      for (var ni = 0; ni < 3; ni += 1) {
        var nc = nPts[ni];
        ctx.beginPath?.();
        ctx.arc?.(nc.x, nc.y, 6.0, 0, Math.PI * 2);
        ctx.fillStyle = p.ironDark;
        ctx.fill?.();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = p.trimPrimary;
        ctx.stroke?.();

        ctx.beginPath?.();
        ctx.arc?.(nc.x, nc.y, 2.8 + 0.4 * pulse, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(' + p.glowPrimaryRgb + ', ' + (0.68 + 0.24 * pulse).toFixed(3) + ')';
        ctx.fill?.();
      }
    } else if (arch === 'tzeentch-astrolabe' || p.sigil === 'tzeentch') {
      // 64px Sculpted All-Seeing Eye of Tzeentch cradled by outstretched golden crescent-flame & feathered filigree wings
      for (var tw = -1; tw <= 1; tw += 2) {
        ctx.beginPath?.();
        ctx.moveTo?.(mx + tw * 6.0, my + 2.0);
        ctx.quadraticCurveTo?.(mx + tw * 19, my + 6.0, mx + tw * 32, my - 5.5);
        ctx.quadraticCurveTo?.(mx + tw * 25, my - 2.0, mx + tw * 22, my - 10.5);
        ctx.quadraticCurveTo?.(mx + tw * 16, my - 2.5, mx + tw * 7.5, my - 4.5);
        ctx.closePath?.();
        ctx.fillStyle = makeLinearGrad(ctx, mx, my - 10, mx + tw * 32, my + 6, [
          [0, p.trimHighlight],
          [0.6, p.trimPrimary],
          [1, p.trimSecondary],
        ], p.trimPrimary);
        ctx.fill?.();
        ctx.lineWidth = 0.85;
        ctx.strokeStyle = p.trimDark;
        ctx.stroke?.();
      }
      // Rotating arcane halo behind Eye
      ctx.save?.();
      ctx.translate?.(mx, my);
      ctx.rotate?.(sim.astrolabePhase);
      ctx.beginPath?.();
      ctx.arc?.(0, 0, 14.5, 0, Math.PI * 2);
      ctx.lineWidth = 0.9;
      ctx.setLineDash?.([4.5, 3.0]);
      ctx.strokeStyle = 'rgba(' + p.prismRgbs[0] + ', 0.78)';
      ctx.stroke?.();
      ctx.setLineDash?.([]);
      ctx.restore?.();

      // Top diamond astral spire
      drawPolygonPlate(
        ctx,
        [
          { x: mx, y: my - 18.0 },
          { x: mx + 4.4, y: my - 9.2 },
          { x: mx, y: my - 6.2 },
          { x: mx - 4.4, y: my - 9.2 },
        ],
        p.trimHighlight,
        '#FFFFFF',
        p.trimDark,
        0.75
      );
      // Almond Eye bezel + luminous cyan-violet slit pupil
      ctx.beginPath?.();
      ctx.moveTo?.(mx - 10.5, my - 0.5);
      ctx.quadraticCurveTo?.(mx, my - 9.0, mx + 10.5, my - 0.5);
      ctx.quadraticCurveTo?.(mx, my + 8.0, mx - 10.5, my - 0.5);
      ctx.closePath?.();
      ctx.fillStyle = p.ironDark;
      ctx.fill?.();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = p.trimHighlight;
      ctx.stroke?.();

      var eyeR = 4.6 + 0.45 * pulse;
      if (isFn(ctx.createRadialGradient)) {
        var eg = ctx.createRadialGradient(mx, my - 0.5, 0.2, mx, my - 0.5, eyeR);
        eg.addColorStop(0, p.coreHot);
        eg.addColorStop(0.55, p.coreGlow);
        eg.addColorStop(1, 'rgba(' + p.glowSecondaryRgb + ', 0.45)');
        ctx.fillStyle = eg;
      } else {
        ctx.fillStyle = p.coreGlow;
      }
      ctx.beginPath?.();
      ctx.arc?.(mx, my - 0.5, eyeR, 0, Math.PI * 2);
      ctx.fill?.();

      ctx.beginPath?.();
      ctx.moveTo?.(mx, my - 4.8);
      ctx.lineTo?.(mx + 1.15, my - 0.5);
      ctx.lineTo?.(mx, my + 3.8);
      ctx.lineTo?.(mx - 1.15, my - 0.5);
      ctx.closePath?.();
      ctx.fillStyle = p.ironDark;
      ctx.fill?.();
    } else if (arch === 'slaanesh-baroque-gems' || p.sigil === 'slaanesh') {
      // 58px High-Jewelry Mark of Slaanesh: rose-gold spear-cross + crescent cradle + thorny halo + central amethyst gem
      // Baroque thorn-scroll collar
      for (var sw = -1; sw <= 1; sw += 2) {
        ctx.beginPath?.();
        ctx.moveTo?.(mx + sw * 6, my + 4);
        ctx.bezierCurveTo?.(mx + sw * 18, my + 7, mx + sw * 29, my - 4, mx + sw * 26, my - 11);
        ctx.bezierCurveTo?.(mx + sw * 22, my - 4, mx + sw * 14, my - 1, mx + sw * 6, my - 2);
        ctx.lineWidth = 1.7;
        ctx.strokeStyle = p.trimPrimary;
        ctx.stroke?.();
      }
      // Vertical spear shaft
      ctx.beginPath?.();
      ctx.moveTo?.(mx, my - 16.0);
      ctx.lineTo?.(mx + 3.0, my - 10.2);
      ctx.lineTo?.(mx + 1.2, my - 10.2);
      ctx.lineTo?.(mx + 1.2, my + 12.2);
      ctx.lineTo?.(mx - 1.2, my + 12.2);
      ctx.lineTo?.(mx - 1.2, my - 10.2);
      ctx.lineTo?.(mx - 3.0, my - 10.2);
      ctx.closePath?.();
      ctx.fillStyle = p.trimHighlight;
      ctx.fill?.();

      // Upper halo ring + lower cross bar
      ctx.beginPath?.();
      ctx.arc?.(mx, my - 6.5, 4.2, 0, Math.PI * 2);
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = p.trimPrimary;
      ctx.stroke?.();
      ctx.beginPath?.();
      ctx.moveTo?.(mx - 8.5, my + 7.8);
      ctx.lineTo?.(mx + 8.5, my + 7.8);
      ctx.lineWidth = 1.85;
      ctx.strokeStyle = p.trimPrimary;
      ctx.stroke?.();

      // Sweeping barbed crescent
      ctx.beginPath?.();
      ctx.moveTo?.(mx - 16.5, my - 4.8);
      ctx.quadraticCurveTo?.(mx, my + 9.2, mx + 16.5, my - 4.8);
      ctx.quadraticCurveTo?.(mx + 10.2, my + 4.0, mx, my + 4.2);
      ctx.quadraticCurveTo?.(mx - 10.2, my + 4.0, mx - 16.5, my - 4.8);
      ctx.closePath?.();
      ctx.fillStyle = p.trimPrimary;
      ctx.fill?.();
      ctx.lineWidth = 0.85;
      ctx.strokeStyle = p.trimHighlight;
      ctx.stroke?.();

      // Central cut amethyst gemstone
      var cGlint = Math.pow(0.5 + 0.5 * Math.sin(sim.sheenPhase * 1.9), 5);
      drawFacetedGem(ctx, mx, my + 1.0, 5.2, 3.8, 0, p, cGlint);
    } else {
      // chaos-undivided-altar: Sculpted 52px 8-Pointed Star of Chaos on riveted obsidian-iron gorget + rotating rune ring
      drawPolygonPlate(
        ctx,
        [
          { x: mx - 24, y: my + 2 },
          { x: mx - 17, y: my - 10 },
          { x: mx + 17, y: my - 10 },
          { x: mx + 24, y: my + 2 },
          { x: mx + 13, y: my + 10 },
          { x: mx - 13, y: my + 10 },
        ],
        p.ironDark,
        p.trimPrimary,
        p.trimDark,
        1.15
      );
      drawRivet(ctx, mx - 17, my + 1, 1.25, 0.7, p, false);
      drawRivet(ctx, mx + 17, my + 1, 1.25, 0.7, p, false);

      // Rotating arcane gold ring
      ctx.save?.();
      ctx.translate?.(mx, my);
      ctx.rotate?.(sim.runeRotPhase);
      ctx.beginPath?.();
      ctx.arc?.(0, 0, 17.5, 0, Math.PI * 2);
      ctx.lineWidth = 0.9;
      ctx.setLineDash?.([4.5, 3.2]);
      ctx.strokeStyle = 'rgba(' + p.runeAccentRgb + ', ' + clamp(0.45 + 0.4 * streamMix + pointerBoost * 0.2, 0.25, 0.9).toFixed(3) + ')';
      ctx.stroke?.();
      ctx.setLineDash?.([]);
      ctx.restore?.();

      // 8-Pointed Chaos Star (or hex/rune fallback)
      if (p.sigil === 'hex' || p.sigil === 'rune') {
        var sides = p.sigil === 'hex' ? 6 : 4;
        ctx.beginPath?.();
        for (var hs = 0; hs < sides; hs += 1) {
          var ha = (hs * Math.PI * 2) / sides - Math.PI / 2;
          var hx = mx + Math.cos(ha) * 14.5;
          var hy = my + Math.sin(ha) * 14.5;
          if (hs === 0) ctx.moveTo?.(hx, hy);
          else ctx.lineTo?.(hx, hy);
        }
        ctx.closePath?.();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = p.trimHighlight;
        ctx.stroke?.();
      } else {
        for (var s = 0; s < 8; s += 1) {
          var ang = (s * Math.PI) / 4 - Math.PI / 2;
          var ux = Math.cos(ang);
          var uy = Math.sin(ang);
          var isCardinal = s % 2 === 0;
          var reach = s === 4 ? 12.2 : isCardinal ? 15.6 : 12.8;
          var tipX = mx + ux * reach;
          var tipY = my + uy * reach;
          ctx.beginPath?.();
          ctx.moveTo?.(mx + ux * 5.0, my + uy * 5.0);
          ctx.lineTo?.(tipX - ux * 3.2, tipY - uy * 3.2);
          ctx.lineWidth = isCardinal ? 2.1 : 1.55;
          ctx.strokeStyle = p.trimSecondary;
          ctx.stroke?.();
          drawChaosArrowHead(
            ctx,
            tipX,
            tipY,
            ux,
            uy,
            isCardinal ? 5.6 : 4.6,
            isCardinal ? 3.0 : 2.5,
            isCardinal ? p.trimPrimary : p.trimSecondary,
            'rgba(' + p.trimHighlightRgb + ', 0.72)'
          );
        }
      }

      // Pulsing Warp Plasma Core
      ctx.beginPath?.();
      ctx.arc?.(mx, my, 5.6, 0, Math.PI * 2);
      ctx.fillStyle = p.ironSecondary;
      ctx.fill?.();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = p.trimPrimary;
      ctx.stroke?.();

      var coreR = 4.0 + 0.5 * pulse;
      if (isFn(ctx.createRadialGradient)) {
        var cg = ctx.createRadialGradient(mx, my, 0.2, mx, my, coreR);
        cg.addColorStop(0, p.coreHot);
        cg.addColorStop(0.42, p.coreGlow);
        cg.addColorStop(0.85, p.coreOuter);
        cg.addColorStop(1, 'rgba(' + p.glowSecondaryRgb + ', 0.35)');
        ctx.fillStyle = cg;
      } else {
        ctx.fillStyle = p.coreGlow;
      }
      ctx.beginPath?.();
      ctx.arc?.(mx, my, coreR, 0, Math.PI * 2);
      ctx.fill?.();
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

      var composer = doc.querySelector?.('.native-chat-composer-card');
      if (composer && isElementVisible(composer)) {
        var cr = normalizeRect(composer.getBoundingClientRect?.());
        if (cr && cr.top > top + 40) {
          bottom = Math.min(bottom, cr.top - 10);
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
      var dpr = clamp(Number(win?.devicePixelRatio || 1) || 1, 1, 2);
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

        for (var ti = 0; ti < targets.length; ti += 1) {
          var t = targets[ti];
          var r = t.rect;
          var seed = getTargetSeed(t.el, t.kind);
          var x = r.left;
          var y = r.top;
          var w = r.width;
          var h = r.height;

          // Strictly clip ornaments outside interior of the target dialog box (0% text occlusion!)
          ctx.save?.();
          ctx.beginPath?.();
          ctx.rect?.(clip.left, clip.top, clip.width, clip.height);
          traceRoundedRect(ctx, x + 2, y + 2, Math.max(4, w - 4), Math.max(4, h - 4), t.radius);
          if (isFn(ctx.clip)) ctx.clip('evenodd');

          // 1. Bespoke Faction Chat Card Corners (TL + BR, plus mini TR/BL for user bubbles)
          var cOpts = {
            intensity: intensity,
            slim: true,
            palette: palette,
            sim: localSim,
          };
          drawBespokeCorner(ctx, doc, x + 1.5, y + 1.5, 1, 1, cOpts);
          drawBespokeCorner(ctx, doc, x + w - 1.5, y + h - 1.5, -1, -1, cOpts);
          totalCorners += 2;

          // Faction-specific extra ornament on chat card corners
          if (arch === 'khorne-brass-chains') {
            // 2-3 mini interlocking iron chain links hanging off outer TL edge
            drawChainLink(ctx, x - 3.5, y + 16, 0, 2.2, 3.2, 1.25, true, palette);
            drawChainLink(ctx, x - 3.5, y + 21, 0, 2.0, 2.8, 1.15, false, palette);
          } else if (arch === 'imperium-ceramite-seals') {
            // Miniature stamped crimson-wax Purity Seal with fluttering micro-ribbon on top-right corner
            drawPuritySeal(ctx, x + w + 1.0, y + 8.0, 1, localSim.clothPhase + seed.phaseOffset, 0.62, palette);
          } else if (arch === 'tzeentch-astrolabe') {
            // Crisp cyan/magenta crystal diamond shard at TR corner
            drawPolygonPlate(
              ctx,
              [
                { x: x + w + 1, y: y - 3 },
                { x: x + w + 5, y: y + 2 },
                { x: x + w + 1, y: y + 7 },
                { x: x + w - 3, y: y + 2 },
              ],
              'rgba(' + palette.prismRgbs[0] + ', 0.85)',
              palette.trimHighlight,
              palette.trimDark,
              0.7
            );
          } else if (arch === 'slaanesh-baroque-gems') {
            var glintC = Math.pow(0.5 + 0.5 * Math.sin(localSim.sheenPhase * 1.7 + seed.phaseOffset), 6);
            drawFacetedGem(ctx, x + w - 2, y + 2, 3.2, 2.2, Math.PI * 0.25, palette, glintC);
          }

          // 2. Crisp rail-hugging animated motion anchors (zero stray floating hairlines!)
          var wLen = Math.min(44, Math.max(22, w * 0.14));
          var pTL = localSim.dialogWispPhase + seed.phaseOffset;
          var ax0 = clamp(x + 12 + wLen * 0.5 + Math.cos(pTL * 0.6) * 2.0, clipBounds.minX, clipBounds.maxX);
          var ay0 = clamp(y - 1.5 - Math.sin(pTL) * (1.2 + sMix * 0.8), clipBounds.minY, clipBounds.maxY);
          var pBR = localSim.dialogWispPhase * 1.07 + seed.phaseOffset + 2.1;
          var ax1 = clamp(x + w - 12 - wLen * 0.5 + Math.cos(pBR * 0.6) * 2.0, clipBounds.minX, clipBounds.maxX);
          var ay1 = clamp(y + h + 1.5 + Math.sin(pBR) * (1.2 + sMix * 0.8), clipBounds.minY, clipBounds.maxY);

          if (arch === 'chaos-undivided-altar' || arch === 'tzeentch-astrolabe') {
            var arcRgb = palette.wispRgbs[seed.variant % palette.wispRgbs.length];
            drawRailEnergyArc(
              ctx,
              clamp(x + 18, clipBounds.minX, clipBounds.maxX),
              clamp(y - 1.0, clipBounds.minY, clipBounds.maxY),
              clamp(x + 18 + wLen, clipBounds.minX, clipBounds.maxX),
              clamp(y - 1.0, clipBounds.minY, clipBounds.maxY),
              Math.floor(pTL * 2.1),
              0.38 + 0.24 * Math.sin(pTL * 0.8),
              arcRgb,
              palette.coreHotRgb
            );
          }

          wispPositions.push({ id: seed.id + ':W0', x: Number(ax0.toFixed(2)), y: Number(ay0.toFixed(2)), phase: Number((pTL % (Math.PI * 2)).toFixed(3)) });
          wispPositions.push({ id: seed.id + ':W1', x: Number(ax1.toFixed(2)), y: Number(ay1.toFixed(2)), phase: Number((pBR % (Math.PI * 2)).toFixed(3)) });
          totalWisps += 2;

          // 3. Two delicate embers / spore motes / incense sparks per target
          for (var ei = 0; ei < 2; ei += 1) {
            var ep = (localSim.dialogEmberClock * (0.78 + ei * 0.22) + seed.phaseOffset * 0.16 + ei * 0.48) % 1;
            var eAlpha = Math.sin(ep * Math.PI) * (0.58 + sMix * 0.28);
            var anchorX = ei === 0 ? x + 12 + seed.variant * 6 : x + w - 12 - seed.variant * 6;
            var anchorY = ei === 0 ? y - 2 : y + h - 4;
            var ex = clamp(anchorX + Math.sin(localSim.swayPhase + ep * 5 + ei) * 3.0, clipBounds.minX, clipBounds.maxX);
            var ey = clamp(anchorY - ep * 11.5, clipBounds.minY, clipBounds.maxY);
            var eRgb = palette.emberRgbs[ei % palette.emberRgbs.length];
            ctx.fillStyle = 'rgba(' + eRgb + ', ' + clamp(eAlpha, 0.05, 0.86).toFixed(3) + ')';
            ctx.beginPath?.();
            ctx.arc?.(ex, ey, arch === 'nurgle-blight-vines' ? 1.35 : 1.05, 0, Math.PI * 2);
            ctx.fill?.();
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

    function isAnimActive() {
      var rm = reducedMotion || isMotionReduced();
      var fps = resolveTargetFps(performanceMode, motionLevel);
      return Boolean(!disposed && !isDestroyed() && !doc.hidden && !rm && fps > 0 && !isOccluded(doc));
    }

    function stepAnim(ts) {
      animRaf = 0;
      if (disposed || isDestroyed() || doc.hidden) return;
      var rm = reducedMotion || isMotionReduced();
      var fps = resolveTargetFps(performanceMode, motionLevel);
      if (rm || fps <= 0) {
        drawFrame();
        return;
      }
      var now = typeof ts === 'number' && Number.isFinite(ts) ? ts : nowMs();
      var minGap = fps <= 30 ? 31 : 0;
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
      if (disposed || isDestroyed() || doc.hidden) {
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
    var onVis = function () {
      if (doc.hidden) stopAnimLoop();
      else scheduleLayout();
    };

    if (!sharedSim) {
      if (win && isFn(win.addEventListener)) {
        win.addEventListener('resize', onResize, { passive: true });
        win.addEventListener('scroll', onScroll, { passive: true, capture: true });
      }
      if (doc && isFn(doc.addEventListener)) {
        doc.addEventListener('visibilitychange', onVis, { passive: true });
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

      var dpr = clamp(Number(win?.devicePixelRatio || 1) || 1, 1, 2);
      var isStream = altarState === 'streaming';
      var isFocus = altarState === 'focus';
      if (!sim.initialized && sim.tSec === 0) {
        stepChaosSimState(sim, 0, isFocus, isStream);
      }

      var fMix = sim.focusMix;
      var sMix = sim.streamMix;
      var ptr = pointerState.strength;
      var intensity = clamp(blendStateVal(0.48, 0.76, 0.98, fMix, sMix) + ptr * 0.20, 0.28, 1.0);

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

        drawChassisRails(ctx, doc, fx, fy, fw, fh, palette, sim, intensity, false);
        drawFactionSideFlanks(ctx, doc, fx, fy, fw, fh, palette, sim, intensity);

        // Tight rail-hugging energy crackles (only for Chaos Undivided & Tzeentch, zero stray hairlines!)
        if (arch === 'chaos-undivided-altar' || arch === 'tzeentch-astrolabe') {
          var arcAlphaBase = blendStateVal(0.18, 0.34, 0.72, fMix, sMix) + ptr * 0.16;
          var railArcs = [
            { x0: fx + 34, y0: fy - 1.5, x1: fx + 108, y1: fy - 1.5, rgb: palette.lightningRgbs[0], off: 0.0 },
            { x0: fx + fw - 34, y0: fy - 1.5, x1: fx + fw - 108, y1: fy - 1.5, rgb: palette.lightningRgbs[1 % palette.lightningRgbs.length], off: 1.7 },
            { x0: midX - 38, y0: fy - 1.5, x1: midX - 96, y1: fy - 1.5, rgb: palette.lightningRgbs[2 % palette.lightningRgbs.length], off: 3.1 },
            { x0: midX + 38, y0: fy - 1.5, x1: midX + 96, y1: fy - 1.5, rgb: palette.lightningRgbs[0], off: 4.5 },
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
        //    Strictly clipped outside composer interior (>= 3px straight / < 4.5px diagonal -> 0 text occlusion!)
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
        };
        drawBespokeCorner(ctx, doc, fx, fy, 1, 1, cOpts);
        drawBespokeCorner(ctx, doc, fx + fw, fy, -1, 1, cOpts);
        drawBespokeCorner(ctx, doc, fx, fy + fh, 1, -1, cOpts);
        drawBespokeCorner(ctx, doc, fx + fw, fy + fh, -1, -1, cOpts);

        // Imperium: Stamp 2 Iconic Crimson-Wax Purity Seals cleanly in front of OUTER lower-left & upper-right pauldron flanks!
        if (arch === 'imperium-ceramite-seals') {
          drawPuritySeal(ctx, fx - 5.5, fy + fh - 11, -1, sim.clothPhase, 1.08, palette);
          drawPuritySeal(ctx, fx + fw + 5.5, fy + 11, 1, sim.clothPhase + 1.8, 1.08, palette);
        }

        // 3. Commanding Top-Center Faction Crest
        drawFactionCenterCrest(ctx, midX, fy - 9, sim, fMix, sMix, ptr, palette);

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

    function isAnimActive() {
      var rm = reducedMotion || isMotionReduced();
      return Boolean(!disposed && !isDestroyed() && curVisible && !doc.hidden && !rm && resolveTargetFps(performanceMode, motionLevel) > 0);
    }

    function stepAnim(ts) {
      animRaf = 0;
      if (disposed || isDestroyed() || !curVisible || doc.hidden) return;
      var rm = reducedMotion || isMotionReduced();
      var fps = resolveTargetFps(performanceMode, motionLevel);
      if (rm || fps <= 0) {
        drawCanvasFrame();
        if (chatWarpCtl) chatWarpCtl.drawFrame();
        return;
      }
      var now = typeof ts === 'number' && Number.isFinite(ts) ? ts : nowMs();
      var minGap = fps <= 30 ? 31 : 0;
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
      if (disposed || isDestroyed() || !curVisible || doc.hidden) {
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
      var dpr = clamp(Number(win?.devicePixelRatio || 1) || 1, 1, 2);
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
    var onVis = function () {
      if (doc.hidden) stopAnimLoop();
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
          changedStyle = nextPalette.frameArch !== palette.frameArch || nextPalette.variant !== palette.variant || nextPalette.sigil !== palette.sigil;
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
