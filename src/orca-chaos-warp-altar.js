/*
 * Orca Prism Suite — Flagship Warhammer 40K · Chaos Daemons Warp Altar & Chat Ornaments
 * Bespoke High-DPI Canvas 2D renderer mounting ONLY when activeTheme.composerFrame === "chaos-warp-altar".
 * Features:
 *   1. #orca-prism-chaos-altar: Forged blackened daemon-iron & tarnished Chaos-brass composer chassis
 *      with 4 barbed-arrow metallic corner brackets, bolted rivets, top-center 8-pointed Star of Chaos
 *      medallion with breathing warp-magenta/crimson core, living Warp-Rift plasma wisps, rising molten
 *      embers, and streaming Warp-Storm crackling lightning filaments + rotating warp-rune ring.
 *      Enforces 0 painted pixels in the outer 17px border (SAFE_MARGIN = 18) and 0 text occlusion.
 *   2. #orca-prism-chaos-chat-canvas: Single React-safe viewport-clipped overlay canvas rendering
 *      WeakMap-seeded Chaos-brass barbed corner trims, creeping warpfire wisps, and rising molten
 *      embers around visible user bubbles, changed-files cards, and code blocks (<= 8).
 *   3. Strict C1 continuity: monotonic phase integration + exponentially damped state envelopes
 *      across rest <-> focus <-> streaming and pointer proximity (zero click jump/restart).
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

  var PAD_X = 64;
  var PAD_TOP = 36;
  var PAD_BOTTOM = 36;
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

    var glowPrimaryRgb = parseCssColorToRgbTriplet(glowPrimary, '192, 38, 211');
    var glowSecondaryRgb = parseCssColorToRgbTriplet(glowSecondary, '200, 30, 43');
    var trimPrimaryRgb = parseCssColorToRgbTriplet(trimPrimary, '201, 150, 74');
    var trimHighlightRgb = parseCssColorToRgbTriplet(trimHighlight, '243, 208, 138');
    var coreHotRgb = parseCssColorToRgbTriplet(coreHot, '255, 224, 250');
    var runeRgb = parseCssColorToRgbTriplet(runeColor, '232, 121, 249');
    var runeAccentRgb = parseCssColorToRgbTriplet(runeAccent, '230, 179, 92');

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
    if (!doc) return false;
    var html = doc.documentElement;
    if (html?.getAttribute?.('data-modal-overlay-open') === 'true') return true;
    var settingsOverlay = doc.getElementById?.('orca-settings-overlay');
    if (settingsOverlay && settingsOverlay.getAttribute?.('data-open') === 'true') return true;
    return false;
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
    }
  }

  // Draw tiny photorealistic bolted brass/metal rivet
  function drawRivet(ctx, rx, ry, r, intensity, pal) {
    var p = pal || resolveChaosFramePalette(null, null);
    ctx.save?.();
    ctx.beginPath?.();
    ctx.arc?.(rx, ry, r + 0.55, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(4, 2, 6, 0.88)';
    ctx.fill?.();

    ctx.beginPath?.();
    ctx.arc?.(rx, ry, r, 0, Math.PI * 2);
    if (isFn(ctx.createRadialGradient)) {
      var rg = ctx.createRadialGradient(rx - r * 0.35, ry - r * 0.35, 0.1, rx, ry, r);
      rg.addColorStop(0, p.trimHighlight);
      rg.addColorStop(0.45, p.trimPrimary);
      rg.addColorStop(1, p.trimDark);
      ctx.fillStyle = rg;
    } else {
      ctx.fillStyle = p.trimPrimary;
    }
    ctx.fill?.();
    ctx.lineWidth = 0.45;
    ctx.strokeStyle = 'rgba(' + p.trimHighlightRgb + ', ' + (0.35 + intensity * 0.30).toFixed(3) + ')';
    ctx.stroke?.();
    ctx.restore?.();
  }

  // Draw a Warhammer 40K Chaos barbed-arrow tip along a direction vector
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

  // Draw forged blackened daemon-iron & tarnished metal corner bracket with style-aware spurs + rivets
  function drawChaosCornerBracket(ctx, cx, cy, sx, sy, opts) {
    var p = opts.palette || resolveChaosFramePalette(null, null);
    var armH = opts.armH;
    var armV = opts.armV;
    var out = opts.out;
    var thick = opts.thick;
    var spikeReach = opts.spikeReach;
    var intensity = opts.intensity;
    var slim = Boolean(opts.slim);

    var ox = cx - sx * out;
    var oy = cy - sy * out;
    var ix = cx + sx * thick;
    var iy = cy + sy * thick;

    ctx.save?.();
    // 1. Forged armor corner flange
    ctx.beginPath?.();
    ctx.moveTo?.(ox, oy + sy * 6.5);
    ctx.lineTo?.(ox + sx * 6.5, oy);
    ctx.lineTo?.(ox + sx * armH, oy);
    ctx.lineTo?.(ox + sx * (armH - 4.5), iy);
    ctx.lineTo?.(ix + sx * 4.5, iy);
    ctx.lineTo?.(ix, iy + sy * 4.5);
    ctx.lineTo?.(ix, oy + sy * (armV - 4.5));
    ctx.lineTo?.(ox, oy + sy * armV);
    ctx.closePath?.();

    if (isFn(ctx.createLinearGradient)) {
      var ironGrad = ctx.createLinearGradient(ox, oy, ox + sx * armH * 0.75, oy + sy * armV * 0.75);
      ironGrad.addColorStop(0, p.ironPrimary);
      ironGrad.addColorStop(0.45, p.ironSecondary);
      ironGrad.addColorStop(1, p.ironDark);
      ctx.fillStyle = ironGrad;
    } else {
      ctx.fillStyle = p.ironSecondary;
    }
    ctx.fill?.();

    // Machined metallic rim along outer edge
    ctx.beginPath?.();
    ctx.moveTo?.(ox, oy + sy * (armV - 2));
    ctx.lineTo?.(ox, oy + sy * 6.5);
    ctx.lineTo?.(ox + sx * 6.5, oy);
    ctx.lineTo?.(ox + sx * (armH - 2), oy);
    ctx.lineWidth = slim ? 1.45 : 1.95;
    ctx.lineJoin = 'miter';
    if (isFn(ctx.createLinearGradient)) {
      var brassGrad = ctx.createLinearGradient(ox, oy + sy * armV, ox + sx * armH, oy);
      brassGrad.addColorStop(0, p.trimDark);
      brassGrad.addColorStop(0.35, p.trimPrimary);
      brassGrad.addColorStop(0.55, p.trimHighlight);
      brassGrad.addColorStop(0.82, p.trimSecondary);
      brassGrad.addColorStop(1, p.trimDark);
      ctx.strokeStyle = brassGrad;
    } else {
      ctx.strokeStyle = p.trimPrimary;
    }
    ctx.stroke?.();

    // Inner bevel groove
    ctx.beginPath?.();
    ctx.moveTo?.(ox + sx * 8, oy + sy * 2.2);
    ctx.lineTo?.(ox + sx * (armH - 7), oy + sy * 2.2);
    ctx.moveTo?.(ox + sx * 2.2, oy + sy * 8);
    ctx.lineTo?.(ox + sx * 2.2, oy + sy * (armV - 7));
    ctx.lineWidth = 0.75;
    ctx.strokeStyle = 'rgba(' + p.trimHighlightRgb + ', ' + (0.28 + intensity * 0.34).toFixed(3) + ')';
    ctx.stroke?.();

    // 2. Corner Spikes / Finials
    var diagInv = 0.70710678;
    var diagUx = -sx * diagInv;
    var diagUy = -sy * diagInv;
    var diagBaseX = ox + sx * 3.0;
    var diagBaseY = oy + sy * 3.0;
    var diagTipX = diagBaseX + diagUx * spikeReach;
    var diagTipY = diagBaseY + diagUy * spikeReach;

    var spikeStroke = 'rgba(' + p.trimHighlightRgb + ', ' + (0.50 + intensity * 0.35).toFixed(3) + ')';
    var spikeFill = p.trimPrimary;
    if (isFn(ctx.createLinearGradient)) {
      var sg = ctx.createLinearGradient(diagBaseX, diagBaseY, diagTipX, diagTipY);
      sg.addColorStop(0, p.trimDark);
      sg.addColorStop(0.55, p.trimPrimary);
      sg.addColorStop(1, p.trimHighlight);
      spikeFill = sg;
    }

    if (p.cornerMotif === 'astartes-bastion' || p.cornerMotif === 'imperial-laurel' || p.cornerMotif === 'chamfer') {
      // Heroic bolted Ceramite & Imperial Auramite Gold armored bastion corner (ZERO Chaos spikes!)
      var px0 = -diagUy;
      var py0 = diagUx;
      var crestReach = slim ? 6.5 : 9.2;
      var crestW = slim ? 3.2 : 4.6;
      var finX = diagBaseX + diagUx * crestReach;
      var finY = diagBaseY + diagUy * crestReach;
      // Stepped Auramite gold corner bastion cap
      ctx.beginPath?.();
      ctx.moveTo?.(finX, finY);
      ctx.lineTo?.(diagBaseX + diagUx * 2.2 + px0 * crestW, diagBaseY + diagUy * 2.2 + py0 * crestW);
      ctx.lineTo?.(diagBaseX - sx * 0.8, diagBaseY - sy * 0.8);
      ctx.lineTo?.(diagBaseX + diagUx * 2.2 - px0 * crestW, diagBaseY + diagUy * 2.2 - py0 * crestW);
      ctx.closePath?.();
      ctx.fillStyle = spikeFill;
      ctx.fill?.();
      ctx.lineWidth = 0.85;
      ctx.strokeStyle = spikeStroke;
      ctx.stroke?.();

      // Bolted heavy bastion armor flange & subtle purity seal on top-right / bottom-left altar corners
      if (!slim) {
        drawRivet(ctx, ox + sx * (armH * 0.82), oy + sy * 2.5, 1.2, intensity, p);
        drawRivet(ctx, ox + sx * 2.5, oy + sy * (armV * 0.82), 1.2, intensity, p);
        if (sx < 0 && sy > 0) {
          // Top-right corner crimson wax Purity Seal + parchment ribbon
          var sealX = ox + sx * (armH * 0.42);
          var sealY = oy - 1.5;
          ctx.beginPath?.();
          ctx.moveTo?.(sealX - 1.6, sealY + 1.0);
          ctx.lineTo?.(sealX - 3.6, sealY + 10.5);
          ctx.lineTo?.(sealX - 0.8, sealY + 9.2);
          ctx.lineTo?.(sealX + 1.8, sealY + 11.4);
          ctx.lineTo?.(sealX + 1.6, sealY + 1.0);
          ctx.closePath?.();
          ctx.fillStyle = 'rgba(232, 220, 194, 0.88)';
          ctx.fill?.();
          ctx.beginPath?.();
          ctx.arc?.(sealX, sealY, 3.0, 0, Math.PI * 2);
          ctx.fillStyle = '#B91C1C';
          ctx.fill?.();
          ctx.lineWidth = 0.7;
          ctx.strokeStyle = '#FCA5A5';
          ctx.stroke?.();
        }
      }
    } else if (p.cornerMotif === 'khorne-serrated') {
      // Aggressive jagged iron-brass serrated cleaver teeth + angular axe-spur
      var kLen = slim ? 8.2 : 12.2;
      var kHalf = slim ? 3.5 : 4.8;
      var kTipX = diagBaseX + diagUx * kLen;
      var kTipY = diagBaseY + diagUy * kLen;
      var kPx = -diagUy;
      var kPy = diagUx;
      ctx.beginPath?.();
      ctx.moveTo?.(kTipX, kTipY);
      ctx.lineTo?.(diagBaseX + diagUx * (kLen * 0.45) + kPx * kHalf, diagBaseY + diagUy * (kLen * 0.45) + kPy * kHalf);
      ctx.lineTo?.(diagBaseX + diagUx * 2.0 + kPx * (kHalf * 0.55), diagBaseY + diagUy * 2.0 + kPy * (kHalf * 0.55));
      ctx.lineTo?.(diagBaseX, diagBaseY);
      ctx.lineTo?.(diagBaseX + diagUx * 2.0 - kPx * (kHalf * 0.55), diagBaseY + diagUy * 2.0 - kPy * (kHalf * 0.55));
      ctx.lineTo?.(diagBaseX + diagUx * (kLen * 0.45) - kPx * kHalf, diagBaseY + diagUy * (kLen * 0.45) - kPy * kHalf);
      ctx.closePath?.();
      ctx.fillStyle = spikeFill;
      ctx.fill?.();
      ctx.lineWidth = 0.85;
      ctx.strokeStyle = spikeStroke;
      ctx.stroke?.();
      if (!slim) {
        // Serrated saw-teeth along horizontal & vertical armor outer flange
        for (var kt = 0; kt < 3; kt += 1) {
          var kx = ox + sx * (11 + kt * 6.2);
          ctx.beginPath?.();
          ctx.moveTo?.(kx, oy);
          ctx.lineTo?.(kx + sx * 2.4, oy - sy * 3.4);
          ctx.lineTo?.(kx + sx * 4.6, oy);
          ctx.closePath?.();
          ctx.fillStyle = p.trimPrimary;
          ctx.fill?.();
        }
      }
    } else if (p.cornerMotif === 'nurgle-patina') {
      // Weathered corroded patina bronze corner with organic notched plague-pits & tri-ring finial
      var nTipX = diagBaseX + diagUx * (slim ? 6.8 : 9.6);
      var nTipY = diagBaseY + diagUy * (slim ? 6.8 : 9.6);
      ctx.beginPath?.();
      ctx.moveTo?.(diagBaseX, diagBaseY);
      ctx.lineTo?.(nTipX, nTipY);
      ctx.lineWidth = slim ? 1.6 : 2.1;
      ctx.strokeStyle = p.trimSecondary;
      ctx.stroke?.();
      ctx.beginPath?.();
      ctx.arc?.(nTipX, nTipY, slim ? 2.2 : 3.0, 0, Math.PI * 2);
      ctx.fillStyle = p.ironSecondary;
      ctx.fill?.();
      ctx.lineWidth = 1.15;
      ctx.strokeStyle = p.trimPrimary;
      ctx.stroke?.();
      if (!slim) {
        // Corroded plague-blister spore pustules along flange
        drawRivet(ctx, ox + sx * 12, oy - sy * 1.4, 1.6, intensity, p);
        drawRivet(ctx, ox + sx * 20, oy - sy * 1.1, 1.35, intensity, p);
      }
    } else if (p.cornerMotif === 'tzeentch-filigree') {
      // Ornate geometric gold-indigo stepped arcane filigree with twin needle-spire finials
      var tLen = slim ? 9.5 : 13.5;
      var tTipX = diagBaseX + diagUx * tLen;
      var tTipY = diagBaseY + diagUy * tLen;
      var tPx = -diagUy;
      var tPy = diagUx;
      ctx.beginPath?.();
      ctx.moveTo?.(tTipX, tTipY);
      ctx.lineTo?.(diagBaseX + diagUx * (tLen * 0.48) + tPx * 2.8, diagBaseY + diagUy * (tLen * 0.48) + tPy * 2.8);
      ctx.lineTo?.(diagBaseX, diagBaseY);
      ctx.lineTo?.(diagBaseX + diagUx * (tLen * 0.48) - tPx * 2.8, diagBaseY + diagUy * (tLen * 0.48) - tPy * 2.8);
      ctx.closePath?.();
      ctx.fillStyle = spikeFill;
      ctx.fill?.();
      ctx.lineWidth = 0.75;
      ctx.strokeStyle = spikeStroke;
      ctx.stroke?.();
      if (!slim) {
        // Geometric diamond rune inlay on horizontal arm
        var dx0 = ox + sx * (armH + 6.5);
        ctx.beginPath?.();
        ctx.moveTo?.(dx0, oy);
        ctx.lineTo?.(dx0 - sx * 3.5, oy - sy * 2.4);
        ctx.lineTo?.(dx0 - sx * 7.0, oy);
        ctx.lineTo?.(dx0 - sx * 3.5, oy + sy * 2.4);
        ctx.closePath?.();
        ctx.fillStyle = p.glowPrimary;
        ctx.fill?.();
        ctx.strokeStyle = p.trimHighlight;
        ctx.lineWidth = 0.8;
        ctx.stroke?.();
      }
    } else if (p.cornerMotif === 'slaanesh-blade') {
      // Sleek curved rose-gold filigree corner blade with needle-crescent spur
      var sLen = slim ? 9.0 : 13.0;
      var sTipX = diagBaseX + diagUx * sLen;
      var sTipY = diagBaseY + diagUy * sLen;
      var sPx = -diagUy;
      var sPy = diagUx;
      ctx.beginPath?.();
      ctx.moveTo?.(sTipX, sTipY);
      ctx.quadraticCurveTo?.(
        diagBaseX + diagUx * (sLen * 0.6) + sPx * 4.4,
        diagBaseY + diagUy * (sLen * 0.6) + sPy * 4.4,
        diagBaseX,
        diagBaseY
      );
      ctx.quadraticCurveTo?.(
        diagBaseX + diagUx * (sLen * 0.5) - sPx * 2.0,
        diagBaseY + diagUy * (sLen * 0.5) - sPy * 2.0,
        sTipX,
        sTipY
      );
      ctx.fillStyle = spikeFill;
      ctx.fill?.();
      ctx.lineWidth = 0.75;
      ctx.strokeStyle = spikeStroke;
      ctx.stroke?.();
      if (!slim) {
        var sbTipX = ox + sx * (armH + 8.5);
        ctx.beginPath?.();
        ctx.moveTo?.(ox + sx * (armH - 1), oy);
        ctx.quadraticCurveTo?.(ox + sx * (armH + 4), oy - sy * 3.2, sbTipX, oy - sy * 0.6);
        ctx.lineTo?.(ox + sx * (armH + 2), oy + sy * 1.4);
        ctx.closePath?.();
        ctx.fillStyle = p.trimPrimary;
        ctx.fill?.();
        ctx.strokeStyle = spikeStroke;
        ctx.lineWidth = 0.7;
        ctx.stroke?.();
      }
    } else {
      ctx.beginPath?.();
      ctx.moveTo?.(diagBaseX, diagBaseY);
      ctx.lineTo?.(diagTipX - diagUx * 4, diagTipY - diagUy * 4);
      ctx.lineWidth = slim ? 1.5 : 2.1;
      ctx.strokeStyle = p.trimSecondary;
      ctx.stroke?.();

      drawChaosArrowHead(
        ctx,
        diagTipX,
        diagTipY,
        diagUx,
        diagUy,
        slim ? 5.6 : 7.8,
        slim ? 3.2 : 4.4,
        spikeFill,
        spikeStroke
      );

      if (!slim) {
        var hTipX = ox + sx * (armH + 8.5);
        var hTipY = oy - sy * 0.8;
        ctx.beginPath?.();
        ctx.moveTo?.(ox + sx * (armH - 2), oy + sy * 0.4);
        ctx.lineTo?.(hTipX - sx * 3, hTipY);
        ctx.lineWidth = 1.45;
        ctx.strokeStyle = p.trimSecondary;
        ctx.stroke?.();
        drawChaosArrowHead(ctx, hTipX, hTipY, sx, 0, 5.2, 2.7, p.trimPrimary, spikeStroke);

        var vTipX = ox - sx * 0.8;
        var vTipY = oy + sy * (armV + 7.5);
        ctx.beginPath?.();
        ctx.moveTo?.(ox + sx * 0.4, oy + sy * (armV - 2));
        ctx.lineTo?.(vTipX, vTipY - sy * 3);
        ctx.lineWidth = 1.45;
        ctx.strokeStyle = p.trimSecondary;
        ctx.stroke?.();
        drawChaosArrowHead(ctx, vTipX, vTipY, 0, sy, 4.8, 2.5, p.trimPrimary, spikeStroke);
      }
    }

    // 3. Bolted Metal Rivets
    var rivetR = slim ? 1.15 : 1.45;
    drawRivet(ctx, ox + sx * 4.5, oy + sy * 4.5, rivetR, intensity, p);
    drawRivet(ctx, ox + sx * (armH * 0.56), oy + sy * 2.5, rivetR * 0.86, intensity, p);
    if (!slim) {
      drawRivet(ctx, ox + sx * 2.5, oy + sy * (armV * 0.58), rivetR * 0.86, intensity, p);
    }

    ctx.restore?.();
  }

  // Draw top-center Medallion + streaming rune ring (supports 8-pointed-star / aquila / hex / rune emblems)
  function drawChaosStarMedallion(ctx, mx, my, sim, focusMix, streamMix, pointerBoost, pal) {
    var p = pal || resolveChaosFramePalette(null, null);
    ctx.save?.();
    var pulse = 0.5 + 0.5 * Math.sin(sim.starPhase);
    var glowAlpha = clamp(blendStateVal(0.28, 0.48, 0.78, focusMix, streamMix) + pointerBoost * 0.25, 0.12, 0.96);

    // 1. Breathing Aura behind medallion
    if (isFn(ctx.createRadialGradient)) {
      var haloR = lerp(17, 25, clamp(streamMix + pointerBoost * 0.4, 0, 1));
      var hg = ctx.createRadialGradient(mx, my, 1, mx, my, haloR);
      hg.addColorStop(0, 'rgba(' + p.glowPrimaryRgb + ', ' + (glowAlpha * (0.58 + 0.22 * pulse)).toFixed(3) + ')');
      hg.addColorStop(0.45, 'rgba(' + p.glowSecondaryRgb + ', ' + (glowAlpha * 0.36).toFixed(3) + ')');
      hg.addColorStop(1, 'rgba(11, 7, 12, 0)');
      ctx.fillStyle = hg;
      ctx.beginPath?.();
      ctx.arc?.(mx, my, haloR, 0, Math.PI * 2);
      ctx.fill?.();
    }

    // 2. Streaming / Focus rotating arcane rune ring behind emblem
    var runeAlpha = clamp(blendStateVal(0.08, 0.24, 0.78, focusMix, streamMix) + pointerBoost * 0.22, 0, 0.88);
    if (runeAlpha > 0.04) {
      var runeR = 16.5;
      ctx.save?.();
      ctx.translate?.(mx, my);
      ctx.rotate?.(sim.runeRotPhase);
      ctx.beginPath?.();
      ctx.arc?.(0, 0, runeR, 0, Math.PI * 2);
      ctx.lineWidth = 0.85;
      ctx.setLineDash?.([4.5, 3.2]);
      ctx.strokeStyle = 'rgba(' + p.runeRgb + ', ' + (runeAlpha * (0.72 + 0.28 * pulse)).toFixed(3) + ')';
      ctx.stroke?.();
      ctx.setLineDash?.([]);

      for (var rt = 0; rt < 8; rt += 1) {
        var ra = (rt * Math.PI) / 4;
        ctx.beginPath?.();
        ctx.moveTo?.(Math.cos(ra) * (runeR - 2.2), Math.sin(ra) * (runeR - 2.2));
        ctx.lineTo?.(Math.cos(ra) * (runeR + 2.0), Math.sin(ra) * (runeR + 2.0));
        ctx.lineWidth = 1.05;
        ctx.strokeStyle =
          rt % 2 === 0
            ? 'rgba(' + p.runeAccentRgb + ', ' + (runeAlpha * 0.85).toFixed(3) + ')'
            : 'rgba(' + p.glowSecondaryRgb + ', ' + (runeAlpha * 0.85).toFixed(3) + ')';
        ctx.stroke?.();
      }
      ctx.restore?.();
    }

    // 3. Forged octagonal backplate
    ctx.beginPath?.();
    for (var k = 0; k < 8; k += 1) {
      var a0 = (k * Math.PI) / 4 + Math.PI / 8;
      var rx = mx + Math.cos(a0) * 10.6;
      var ry = my + Math.sin(a0) * 10.6;
      if (k === 0) ctx.moveTo?.(rx, ry);
      else ctx.lineTo?.(rx, ry);
    }
    ctx.closePath?.();
    ctx.fillStyle = p.ironDark;
    ctx.fill?.();
    ctx.lineWidth = 1.0;
    ctx.strokeStyle = 'rgba(' + p.trimPrimaryRgb + ', 0.72)';
    ctx.stroke?.();

    // 4. Emblem geometry (6 bespoke Warhammer 40K faction sigils)
    if (p.sigil === 'aquila') {
      // Sculpted Burnished Auramite Gold Double-Headed Imperial Aquila
      for (var side = -1; side <= 1; side += 2) {
        // Upper primary wing + stepped pinion feathers
        ctx.beginPath?.();
        ctx.moveTo?.(mx + side * 2.8, my - 2.0);
        ctx.lineTo?.(mx + side * 17.5, my - 6.6);
        ctx.lineTo?.(mx + side * 16.0, my - 3.6);
        ctx.lineTo?.(mx + side * 14.8, my - 1.2);
        ctx.lineTo?.(mx + side * 13.4, my + 1.2);
        ctx.lineTo?.(mx + side * 11.4, my + 3.4);
        ctx.lineTo?.(mx + side * 4.2, my + 4.2);
        ctx.closePath?.();
        ctx.fillStyle = p.trimPrimary;
        ctx.fill?.();
        ctx.lineWidth = 0.85;
        ctx.strokeStyle = p.trimHighlight;
        ctx.stroke?.();

        // Wing feather notch lines
        ctx.beginPath?.();
        ctx.moveTo?.(mx + side * 6.5, my - 0.5);
        ctx.lineTo?.(mx + side * 14.5, my - 3.2);
        ctx.moveTo?.(mx + side * 6.5, my + 1.5);
        ctx.lineTo?.(mx + side * 12.6, my - 0.5);
        ctx.lineWidth = 0.65;
        ctx.strokeStyle = p.trimDark;
        ctx.stroke?.();

        // Twin eagle heads facing outward
        ctx.beginPath?.();
        ctx.moveTo?.(mx + side * 1.4, my - 3.0);
        ctx.lineTo?.(mx + side * 3.8, my - 9.2);
        ctx.lineTo?.(mx + side * 6.8, my - 8.2);
        ctx.lineTo?.(mx + side * 5.2, my - 6.2);
        ctx.lineTo?.(mx + side * 3.4, my - 2.4);
        ctx.closePath?.();
        ctx.fillStyle = p.trimHighlight;
        ctx.fill?.();
        ctx.lineWidth = 0.6;
        ctx.strokeStyle = p.trimDark;
        ctx.stroke?.();

        // Eagle talon tail spurs below
        ctx.beginPath?.();
        ctx.moveTo?.(mx + side * 1.8, my + 4.0);
        ctx.lineTo?.(mx + side * 6.0, my + 10.8);
        ctx.lineTo?.(mx + side * 3.2, my + 11.5);
        ctx.lineTo?.(mx + side * 1.2, my + 6.4);
        ctx.closePath?.();
        ctx.fillStyle = p.trimSecondary;
        ctx.fill?.();
      }
      // Central Auramite chest shield
      ctx.beginPath?.();
      ctx.moveTo?.(mx, my - 8.2);
      ctx.lineTo?.(mx + 4.0, my - 1.2);
      ctx.lineTo?.(mx + 2.6, my + 7.2);
      ctx.lineTo?.(mx, my + 10.6);
      ctx.lineTo?.(mx - 2.6, my + 7.2);
      ctx.lineTo?.(mx - 4.0, my - 1.2);
      ctx.closePath?.();
      ctx.fillStyle = p.ironPrimary;
      ctx.fill?.();
      ctx.lineWidth = 1.0;
      ctx.strokeStyle = p.trimHighlight;
      ctx.stroke?.();
    } else if (p.sigil === 'khorne') {
      // Forged Blood-Brass Mark of Khorne (angular horned skull-rune)
      // Wide upturned brazen horns
      ctx.beginPath?.();
      ctx.moveTo?.(mx - 12.6, my - 11.5);
      ctx.lineTo?.(mx - 9.2, my - 12.8);
      ctx.lineTo?.(mx - 5.2, my - 6.8);
      ctx.lineTo?.(mx + 5.2, my - 6.8);
      ctx.lineTo?.(mx + 9.2, my - 12.8);
      ctx.lineTo?.(mx + 12.6, my - 11.5);
      ctx.lineTo?.(mx + 8.6, my - 3.2);
      ctx.lineTo?.(mx + 11.5, my + 1.8);
      ctx.lineTo?.(mx + 5.8, my + 3.4);
      ctx.lineTo?.(mx + 7.8, my + 10.5);
      ctx.lineTo?.(mx + 2.5, my + 10.5);
      ctx.lineTo?.(mx, my + 13.0);
      ctx.lineTo?.(mx - 2.5, my + 10.5);
      ctx.lineTo?.(mx - 7.8, my + 10.5);
      ctx.lineTo?.(mx - 5.8, my + 3.4);
      ctx.lineTo?.(mx - 11.5, my + 1.8);
      ctx.lineTo?.(mx - 8.6, my - 3.2);
      ctx.closePath?.();
      ctx.fillStyle = p.trimPrimary;
      ctx.fill?.();
      ctx.lineWidth = 1.05;
      ctx.strokeStyle = p.trimHighlight;
      ctx.stroke?.();

      // Inner crimson angular rune brow & cross-notch
      ctx.beginPath?.();
      ctx.moveTo?.(mx - 4.5, my - 4.0);
      ctx.lineTo?.(mx + 4.5, my - 4.0);
      ctx.lineTo?.(mx + 3.2, my + 5.8);
      ctx.lineTo?.(mx - 3.2, my + 5.8);
      ctx.closePath?.();
      ctx.fillStyle = p.ironDark;
      ctx.fill?.();
      ctx.lineWidth = 0.85;
      ctx.strokeStyle = p.glowPrimary;
      ctx.stroke?.();
    } else if (p.sigil === 'nurgle') {
      // Oxidized Verdigris Bronze Tri-Circle Mark of Nurgle
      var nPts = [
        { x: mx, y: my - 5.4 },
        { x: mx - 5.3, y: my + 4.1 },
        { x: mx + 5.3, y: my + 4.1 },
      ];
      // Radiating tiny plague arrows between the 3 rings
      for (var na = 0; na < 3; na += 1) {
        var angN = -Math.PI / 2 + (na * Math.PI * 2) / 3 + Math.PI / 3;
        var nux = Math.cos(angN);
        var nuy = Math.sin(angN);
        drawChaosArrowHead(
          ctx,
          mx + nux * 13.8,
          my + nuy * 13.8,
          nux,
          nuy,
          4.2,
          2.2,
          p.trimSecondary,
          p.trimHighlight
        );
      }
      for (var ni = 0; ni < 3; ni += 1) {
        var nc = nPts[ni];
        ctx.beginPath?.();
        ctx.arc?.(nc.x, nc.y, 4.9, 0, Math.PI * 2);
        ctx.fillStyle = p.ironSecondary;
        ctx.fill?.();
        ctx.lineWidth = 2.0;
        ctx.strokeStyle = p.trimPrimary;
        ctx.stroke?.();

        ctx.beginPath?.();
        ctx.arc?.(nc.x, nc.y, 2.2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(' + p.glowPrimaryRgb + ', 0.78)';
        ctx.fill?.();
      }
    } else if (p.sigil === 'tzeentch') {
      // Burnished Arcane Gold Eye & Crescent of Tzeentch
      // Upturned mystic crescent horns
      ctx.beginPath?.();
      ctx.arc?.(mx, my + 0.5, 11.8, Math.PI * 0.14, Math.PI * 0.86);
      ctx.quadraticCurveTo?.(mx - 10.5, my - 4.0, mx - 10.2, my - 11.2);
      ctx.quadraticCurveTo?.(mx - 6.5, my - 1.5, mx, my + 6.4);
      ctx.quadraticCurveTo?.(mx + 6.5, my - 1.5, mx + 10.2, my - 11.2);
      ctx.quadraticCurveTo?.(mx + 10.5, my - 4.0, mx + 10.8, my + 5.6);
      ctx.closePath?.();
      ctx.fillStyle = p.trimPrimary;
      ctx.fill?.();
      ctx.lineWidth = 0.9;
      ctx.strokeStyle = p.trimHighlight;
      ctx.stroke?.();

      // Top arcane crown spire
      ctx.beginPath?.();
      ctx.moveTo?.(mx, my - 14.5);
      ctx.lineTo?.(mx + 3.4, my - 7.8);
      ctx.lineTo?.(mx, my - 5.5);
      ctx.lineTo?.(mx - 3.4, my - 7.8);
      ctx.closePath?.();
      ctx.fillStyle = p.trimHighlight;
      ctx.fill?.();

      // Central golden almond eye frame
      ctx.beginPath?.();
      ctx.moveTo?.(mx - 7.6, my - 0.4);
      ctx.quadraticCurveTo?.(mx, my - 6.8, mx + 7.6, my - 0.4);
      ctx.quadraticCurveTo?.(mx, my + 6.0, mx - 7.6, my - 0.4);
      ctx.closePath?.();
      ctx.fillStyle = p.ironDark;
      ctx.fill?.();
      ctx.lineWidth = 1.35;
      ctx.strokeStyle = p.trimHighlight;
      ctx.stroke?.();
    } else if (p.sigil === 'slaanesh') {
      // Polished Rose-Gold Crescent-and-Spear Mark of Slaanesh
      // Vertical spear shaft
      ctx.beginPath?.();
      ctx.moveTo?.(mx, my - 14.5);
      ctx.lineTo?.(mx + 2.4, my - 9.6);
      ctx.lineTo?.(mx + 0.9, my - 9.6);
      ctx.lineTo?.(mx + 0.9, my + 13.0);
      ctx.lineTo?.(mx - 0.9, my + 13.0);
      ctx.lineTo?.(mx - 0.9, my - 9.6);
      ctx.lineTo?.(mx - 2.4, my - 9.6);
      ctx.closePath?.();
      ctx.fillStyle = p.trimHighlight;
      ctx.fill?.();

      // Upper halo circle on spear
      ctx.beginPath?.();
      ctx.arc?.(mx, my - 5.8, 3.6, 0, Math.PI * 2);
      ctx.lineWidth = 1.45;
      ctx.strokeStyle = p.trimPrimary;
      ctx.stroke?.();

      // Horizontal lower cross-bar
      ctx.beginPath?.();
      ctx.moveTo?.(mx - 6.2, my + 7.4);
      ctx.lineTo?.(mx + 6.2, my + 7.4);
      ctx.lineWidth = 1.65;
      ctx.strokeStyle = p.trimPrimary;
      ctx.stroke?.();

      // Sweeping barbed crescent piercing across shaft
      ctx.beginPath?.();
      ctx.moveTo?.(mx - 12.6, my - 4.2);
      ctx.quadraticCurveTo?.(mx, my + 7.5, mx + 12.6, my - 4.2);
      ctx.quadraticCurveTo?.(mx + 7.8, my + 3.2, mx, my + 3.4);
      ctx.quadraticCurveTo?.(mx - 7.8, my + 3.2, mx - 12.6, my - 4.2);
      ctx.closePath?.();
      ctx.fillStyle = p.trimPrimary;
      ctx.fill?.();
      ctx.lineWidth = 0.85;
      ctx.strokeStyle = p.trimHighlight;
      ctx.stroke?.();
    } else if (p.sigil === 'hex' || p.sigil === 'rune') {
      var sides = p.sigil === 'hex' ? 6 : 4;
      ctx.beginPath?.();
      for (var hs = 0; hs < sides; hs += 1) {
        var ha = (hs * Math.PI * 2) / sides - Math.PI / 2;
        var hx = mx + Math.cos(ha) * 12.5;
        var hy = my + Math.sin(ha) * 12.5;
        if (hs === 0) ctx.moveTo?.(hx, hy);
        else ctx.lineTo?.(hx, hy);
      }
      ctx.closePath?.();
      ctx.lineWidth = 1.65;
      ctx.strokeStyle = p.trimHighlight;
      ctx.stroke?.();
    } else {
      for (var s = 0; s < 8; s += 1) {
        var ang = (s * Math.PI) / 4 - Math.PI / 2;
        var ux = Math.cos(ang);
        var uy = Math.sin(ang);
        var isCardinal = s % 2 === 0;
        var reach = isCardinal ? 14.2 : 11.4;
        var innerR = 4.6;
        var sx0 = mx + ux * innerR;
        var sy0 = my + uy * innerR;
        var tipX = mx + ux * reach;
        var tipY = my + uy * reach;

        ctx.beginPath?.();
        ctx.moveTo?.(sx0, sy0);
        ctx.lineTo?.(tipX - ux * 3.0, tipY - uy * 3.0);
        ctx.lineWidth = isCardinal ? 1.85 : 1.45;
        ctx.strokeStyle = p.trimSecondary;
        ctx.stroke?.();

        drawChaosArrowHead(
          ctx,
          tipX,
          tipY,
          ux,
          uy,
          isCardinal ? 5.0 : 4.1,
          isCardinal ? 2.7 : 2.2,
          isCardinal ? p.trimPrimary : p.trimSecondary,
          'rgba(' + p.trimHighlightRgb + ', 0.65)'
        );
      }
    }

    // 5. Inner ring & breathing core (tailored for Tzeentch slit-eye vs circular core)
    if (p.sigil === 'tzeentch') {
      var eyeCoreR = 3.8 + 0.45 * pulse;
      if (isFn(ctx.createRadialGradient)) {
        var eg = ctx.createRadialGradient(mx, my - 0.4, 0.2, mx, my - 0.4, eyeCoreR);
        eg.addColorStop(0, p.coreHot);
        eg.addColorStop(0.55, p.coreGlow);
        eg.addColorStop(1, 'rgba(' + p.glowSecondaryRgb + ', 0.35)');
        ctx.fillStyle = eg;
      } else {
        ctx.fillStyle = p.coreGlow;
      }
      ctx.beginPath?.();
      ctx.arc?.(mx, my - 0.4, eyeCoreR, 0, Math.PI * 2);
      ctx.fill?.();
      // Vertical arcane pupil slit
      ctx.beginPath?.();
      ctx.moveTo?.(mx, my - 4.0);
      ctx.lineTo?.(mx + 0.9, my - 0.4);
      ctx.lineTo?.(mx, my + 3.2);
      ctx.lineTo?.(mx - 0.9, my - 0.4);
      ctx.closePath?.();
      ctx.fillStyle = p.ironDark;
      ctx.fill?.();
    } else {
      ctx.beginPath?.();
      ctx.arc?.(mx, my, 5.0, 0, Math.PI * 2);
      ctx.fillStyle = p.ironSecondary;
      ctx.fill?.();
      ctx.lineWidth = 1.35;
      ctx.strokeStyle = p.trimPrimary;
      ctx.stroke?.();

      var coreR = 3.6 + 0.48 * pulse;
      if (isFn(ctx.createRadialGradient)) {
        var cg = ctx.createRadialGradient(mx, my, 0.2, mx, my, coreR);
        cg.addColorStop(0, p.coreHot);
        cg.addColorStop(0.42, p.coreGlow);
        cg.addColorStop(0.82, p.coreOuter);
        cg.addColorStop(1, 'rgba(' + p.glowSecondaryRgb + ', 0.4)');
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

  // Draw one organic Warp-Rift plasma wisp along a path & return sample anchor for motionSnapshot
  function drawWarpWisp(ctx, pts, rgb, widthPx, alpha, phase, safeBounds, hotRgb) {
    if (!pts || pts.length < 3) return null;
    ctx.save?.();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    var trace = function () {
      ctx.beginPath?.();
      ctx.moveTo?.(pts[0].x, pts[0].y);
      for (var i = 1; i < pts.length - 1; i += 1) {
        var mx = (pts[i].x + pts[i + 1].x) * 0.5;
        var my = (pts[i].y + pts[i + 1].y) * 0.5;
        ctx.quadraticCurveTo?.(pts[i].x, pts[i].y, mx, my);
      }
      var last = pts[pts.length - 1];
      ctx.lineTo?.(last.x, last.y);
    };

    // Pass 1: Soft Warp-Rift plasma bloom
    trace();
    ctx.lineWidth = widthPx * 2.8;
    ctx.strokeStyle = 'rgba(' + rgb + ', ' + (alpha * 0.34).toFixed(3) + ')';
    ctx.stroke?.();

    // Pass 2: Bright inner plasma filament
    trace();
    ctx.lineWidth = widthPx;
    ctx.strokeStyle = 'rgba(' + rgb + ', ' + clamp(alpha * 0.88, 0.05, 0.92).toFixed(3) + ')';
    ctx.stroke?.();

    // Pass 3: Specular hot filament core
    trace();
    ctx.lineWidth = Math.max(0.65, widthPx * 0.42);
    ctx.strokeStyle = 'rgba(' + (hotRgb || '255, 224, 250') + ', ' + (alpha * 0.62).toFixed(3) + ')';
    ctx.stroke?.();
    ctx.restore?.();

    var midPt = pts[Math.floor(pts.length * 0.5)];
    return {
      x: Number(clamp(midPt.x, safeBounds.minX, safeBounds.maxX).toFixed(2)),
      y: Number(clamp(midPt.y, safeBounds.minY, safeBounds.maxY).toFixed(2)),
      phase: Number((phase % (Math.PI * 2)).toFixed(3)),
    };
  }

  // Deterministic pseudo-random helper for lightning & seeding
  function hash01(n) {
    var x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  }

  // Draw jagged Warp-Storm lightning filament between two points
  function drawWarpLightning(ctx, x0, y0, x1, y1, seedVal, alpha, rgb, hotRgb) {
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
      var jitter = (hash01(seedVal + i * 3.17) - 0.5) * 9.5 * Math.sin(u * Math.PI);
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
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = 'rgba(' + rgb + ', ' + (alpha * 0.42).toFixed(3) + ')';
    ctx.stroke?.();

    ctx.lineWidth = 1.05;
    ctx.strokeStyle = 'rgba(' + (hotRgb || '255, 232, 255') + ', ' + clamp(alpha * 0.92, 0.08, 0.96).toFixed(3) + ')';
    ctx.stroke?.();
    ctx.restore?.();
  }

  function createAltarWisps() {
    var specs = [
      { id: 'W0', edge: 'left', u0: 0.22, dir: 1, rgb: '217, 70, 239', phase: 0.2, speed: 0.92, amp: 3.4 },
      { id: 'W1', edge: 'left', u0: 0.72, dir: -1, rgb: '220, 38, 38', phase: 1.7, speed: 0.84, amp: 3.1 },
      { id: 'W2', edge: 'right', u0: 0.24, dir: -1, rgb: '56, 189, 248', phase: 2.9, speed: 0.96, amp: 3.2 },
      { id: 'W3', edge: 'right', u0: 0.74, dir: 1, rgb: '217, 70, 239', phase: 4.1, speed: 0.88, amp: 3.5 },
      { id: 'W4', edge: 'bottom-left', u0: 0.16, dir: 1, rgb: '220, 38, 38', phase: 0.9, speed: 1.02, amp: 2.4 },
      { id: 'W5', edge: 'bottom-right', u0: 0.84, dir: -1, rgb: '217, 70, 239', phase: 3.5, speed: 1.06, amp: 2.4 },
      { id: 'W6', edge: 'top-left', u0: 0.22, dir: 1, rgb: '217, 70, 239', phase: 2.2, speed: 0.94, amp: 2.2 },
      { id: 'W7', edge: 'top-right', u0: 0.78, dir: -1, rgb: '201, 150, 74', phase: 5.0, speed: 0.90, amp: 2.2 },
    ];
    return specs;
  }

  function createAltarEmbers() {
    var out = [];
    for (var i = 0; i < ALTAR_EMBER_COUNT; i += 1) {
      var kind = i % 3 === 0 ? 'brass' : i % 3 === 1 ? 'magenta' : 'crimson';
      out.push({
        id: 'E' + i,
        t0: (i * 0.071) % 1,
        perimFrac: (i * 0.137 + 0.05) % 1,
        speed: 0.36 + (i % 4) * 0.08,
        drift: 2.2 + (i % 3) * 1.1,
        riseMax: 9.0 + (i % 4) * 2.5,
        size: 1.05 + (i % 3) * 0.42,
        phase: i * 1.13,
        kind: kind,
      });
    }
    return out;
  }

  /* ==========================================================================
   * 1. Living Chaos Warp Chat Dialog Ornaments (#orca-prism-chaos-chat-canvas)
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
        flipBias: seedSeq % 2 === 0 ? 1 : -1,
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
          bottom = Math.min(bottom, cr.top - 6);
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
        var intensity = blendStateVal(0.45, 0.72, 0.96, fMix, sMix);
        var clipBounds = {
          minX: clip.left + 2,
          maxX: clip.right - 2,
          minY: clip.top + 2,
          maxY: clip.bottom - 2,
        };

        for (var ti = 0; ti < targets.length; ti += 1) {
          var t = targets[ti];
          var r = t.rect;
          var seed = getTargetSeed(t.el, t.kind);
          var x = r.left;
          var y = r.top;
          var w = r.width;
          var h = r.height;

          // Strictly clip wisps/embers outside interior of the target dialog box (0% text occlusion!)
          ctx.save?.();
          ctx.beginPath?.();
          ctx.rect?.(clip.left, clip.top, clip.width, clip.height);
          traceRoundedRect(ctx, x + 2, y + 2, Math.max(4, w - 4), Math.max(4, h - 4), t.radius);
          if (isFn(ctx.clip)) ctx.clip('evenodd');

          // 1. Forged metallic corner trims (TL + BR)
          drawChaosCornerBracket(ctx, x + 1.5, y + 1.5, 1, 1, {
            armH: t.slim ? 20 : 25,
            armV: t.slim ? 12 : 15,
            out: 2.0,
            thick: 1.5,
            spikeReach: t.slim ? 7.5 : 9.5,
            intensity: intensity,
            slim: true,
            palette: palette,
          });
          drawChaosCornerBracket(ctx, x + w - 1.5, y + h - 1.5, -1, -1, {
            armH: t.slim ? 20 : 25,
            armV: t.slim ? 12 : 15,
            out: 2.0,
            thick: 1.5,
            spikeReach: t.slim ? 7.5 : 9.5,
            intensity: intensity,
            slim: true,
            palette: palette,
          });
          totalCorners += 2;

          // 2. Two creeping wisps hugging outer TL & BR bevels
          var wLen = Math.min(52, Math.max(26, w * 0.16));
          var pTL = localSim.dialogWispPhase + seed.phaseOffset;
          var tlPts = [];
          for (var wi = 0; wi < 5; wi += 1) {
            var u = wi / 4;
            var wx = x + 6 + u * wLen;
            var wy = y - 2.6 - Math.sin(pTL + u * 3.8) * (1.8 + sMix * 1.4);
            tlPts.push({ x: wx, y: wy });
          }
          var wSnap0 = drawWarpWisp(
            ctx,
            tlPts,
            palette.wispRgbs[seed.variant % palette.wispRgbs.length],
            1.15,
            0.46 + 0.24 * Math.sin(pTL * 0.7),
            pTL,
            clipBounds,
            palette.coreHotRgb
          );
          if (wSnap0) {
            wSnap0.id = seed.id + ':W0';
            wispPositions.push(wSnap0);
          }

          var pBR = localSim.dialogWispPhase * 1.07 + seed.phaseOffset + 2.1;
          var brPts = [];
          for (var wj = 0; wj < 5; wj += 1) {
            var v = wj / 4;
            var bx = x + w - 6 - v * wLen;
            var by = y + h + 2.6 + Math.sin(pBR + v * 3.8) * (1.8 + sMix * 1.4);
            brPts.push({ x: bx, y: by });
          }
          var wSnap1 = drawWarpWisp(
            ctx,
            brPts,
            palette.wispRgbs[(seed.variant + 1) % palette.wispRgbs.length],
            1.15,
            0.46 + 0.24 * Math.cos(pBR * 0.7),
            pBR,
            clipBounds,
            palette.coreHotRgb
          );
          if (wSnap1) {
            wSnap1.id = seed.id + ':W1';
            wispPositions.push(wSnap1);
          }
          totalWisps += 2;

          // 3. Two tiny rising embers per target
          for (var ei = 0; ei < 2; ei += 1) {
            var ep = (localSim.dialogEmberClock * (0.78 + ei * 0.22) + seed.phaseOffset * 0.16 + ei * 0.48) % 1;
            var eAlpha = Math.sin(ep * Math.PI) * (0.62 + sMix * 0.28);
            var anchorX = ei === 0 ? x + 12 + seed.variant * 6 : x + w - 12 - seed.variant * 6;
            var anchorY = ei === 0 ? y - 2 : y + h - 4;
            var ex = clamp(anchorX + Math.sin(localSim.swayPhase + ep * 5 + ei) * 3.2, clipBounds.minX, clipBounds.maxX);
            var ey = clamp(anchorY - ep * 12.5, clipBounds.minY, clipBounds.maxY);
            var eRgb = palette.emberRgbs[ei % palette.emberRgbs.length];
            ctx.fillStyle = 'rgba(' + eRgb + ', ' + clamp(eAlpha, 0.05, 0.86).toFixed(3) + ')';
            ctx.beginPath?.();
            ctx.arc?.(ex, ey, 1.15, 0, Math.PI * 2);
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
      if (sharedSim) return; // driven by parent altar loop when coupled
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
   * 2. Chaos Warp Altar Composer Chassis (#orca-prism-chaos-altar)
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
    var lastMotionSnapshot = { starPulse: 0, runeAngle: 0, wisps: [], embers: [] };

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
      var intensity = clamp(blendStateVal(0.45, 0.74, 0.96, fMix, sMix) + ptr * 0.20, 0.25, 1.0);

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
        var midY = fy + fh * 0.5;
        var safeBounds = {
          minX: SAFE_INSET,
          maxX: Math.max(SAFE_INSET + 4, boxW - SAFE_INSET),
          minY: SAFE_INSET,
          maxY: Math.max(SAFE_INSET + 4, boxH - SAFE_INSET),
        };

        // 1. Under-composer Eye-of-Terror ambient rim glow & plasma wisps (evenodd excluded from composer interior!)
        ctx.save?.();
        ctx.beginPath?.();
        ctx.rect?.(SAFE_MARGIN, SAFE_MARGIN, boxW - SAFE_MARGIN * 2, boxH - SAFE_MARGIN * 2);
        traceRoundedRect(ctx, fx + 1, fy + 1, Math.max(8, fw - 2), Math.max(8, fh - 2), 13.5);
        if (isFn(ctx.clip)) ctx.clip('evenodd');

        if (isFn(ctx.createRadialGradient)) {
          var flankR = Math.min(PAD_X - SAFE_MARGIN - 2, 40);
          var glowAlpha = clamp(blendStateVal(0.14, 0.24, 0.38, fMix, sMix) + ptr * 0.14, 0.05, 0.55);
          var lg = ctx.createRadialGradient(fx, midY, 2, fx, midY, flankR);
          lg.addColorStop(0, 'rgba(' + palette.glowPrimaryRgb + ', ' + glowAlpha.toFixed(3) + ')');
          lg.addColorStop(0.55, 'rgba(' + palette.glowSecondaryRgb + ', ' + (glowAlpha * 0.65).toFixed(3) + ')');
          lg.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = lg;
          ctx.beginPath?.();
          ctx.arc?.(fx, midY, flankR, 0, Math.PI * 2);
          ctx.fill?.();

          var rg = ctx.createRadialGradient(fx + fw, midY, 2, fx + fw, midY, flankR);
          rg.addColorStop(0, 'rgba(' + palette.glowPrimaryRgb + ', ' + glowAlpha.toFixed(3) + ')');
          rg.addColorStop(0.55, 'rgba(' + palette.glowSecondaryRgb + ', ' + (glowAlpha * 0.65).toFixed(3) + ')');
          rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = rg;
          ctx.beginPath?.();
          ctx.arc?.(fx + fw, midY, flankR, 0, Math.PI * 2);
          ctx.fill?.();
        }

        // Outer hammered armor chassis rail
        ctx.beginPath?.();
        traceRoundedRect(ctx, fx - 1.5, fy - 1.5, fw + 3, fh + 3, 15);
        ctx.lineWidth = 3.4;
        if (isFn(ctx.createLinearGradient)) {
          var ig = ctx.createLinearGradient(fx, fy, fx + fw, fy + fh);
          ig.addColorStop(0, palette.ironPrimary);
          ig.addColorStop(0.35, palette.ironSecondary);
          ig.addColorStop(0.7, palette.ironPrimary);
          ig.addColorStop(1, palette.ironDark);
          ctx.strokeStyle = ig;
        } else {
          ctx.strokeStyle = palette.ironSecondary;
        }
        ctx.stroke?.();

        // Burnished metallic inner rail
        ctx.beginPath?.();
        traceRoundedRect(ctx, fx + 0.5, fy + 0.5, Math.max(10, fw - 1), Math.max(10, fh - 1), 13.5);
        ctx.lineWidth = 1.35;
        if (isFn(ctx.createLinearGradient)) {
          var bg = ctx.createLinearGradient(fx, fy, fx + fw, fy);
          bg.addColorStop(0.0, palette.trimDark);
          bg.addColorStop(0.22, palette.trimPrimary);
          bg.addColorStop(0.50, palette.trimHighlight);
          bg.addColorStop(0.78, palette.trimSecondary);
          bg.addColorStop(1.0, palette.trimDark);
          ctx.strokeStyle = bg;
        } else {
          ctx.strokeStyle = palette.trimPrimary;
        }
        ctx.stroke?.();

        // Recessed side armor flanges with tiny metallic rivets
        for (var sideSign = -1; sideSign <= 1; sideSign += 2) {
          var sxAnchor = sideSign < 0 ? fx - 1.5 : fx + fw + 1.5;
          var plateW = 5.5;
          var plateH = Math.min(34, Math.max(18, fh * 0.34));
          ctx.beginPath?.();
          ctx.moveTo?.(sxAnchor, midY - plateH * 0.5);
          ctx.lineTo?.(sxAnchor + sideSign * plateW, midY - plateH * 0.35);
          ctx.lineTo?.(sxAnchor + sideSign * plateW, midY + plateH * 0.35);
          ctx.lineTo?.(sxAnchor, midY + plateH * 0.5);
          ctx.closePath?.();
          ctx.fillStyle = palette.ironSecondary;
          ctx.fill?.();
          ctx.lineWidth = 0.9;
          ctx.strokeStyle = palette.trimSecondary;
          ctx.stroke?.();
          drawRivet(ctx, sxAnchor + sideSign * 2.6, midY - plateH * 0.22, 1.05, intensity, palette);
          drawRivet(ctx, sxAnchor + sideSign * 2.6, midY + plateH * 0.22, 1.05, intensity, palette);
        }

        // Living animated plasma wisps coiling around flanks & perimeter rails
        for (var wi = 0; wi < wispSpecs.length; wi += 1) {
          var ws = wispSpecs[wi];
          var ph = sim.wispPhase * ws.speed + ws.phase;
          var pts = [];
          for (var si = 0; si < 6; si += 1) {
            var u = si / 5;
            var px = fx;
            var py = fy;
            if (ws.edge === 'left') {
              px = fx - 5.5 - Math.sin(ph + u * 4.2) * (ws.amp + sMix * 2.1);
              py = fy + fh * (ws.u0 + ws.dir * (u - 0.5) * 0.34);
            } else if (ws.edge === 'right') {
              px = fx + fw + 5.5 + Math.sin(ph + u * 4.2) * (ws.amp + sMix * 2.1);
              py = fy + fh * (ws.u0 + ws.dir * (u - 0.5) * 0.34);
            } else if (ws.edge === 'bottom-left' || ws.edge === 'bottom-right') {
              px = fx + fw * (ws.u0 + ws.dir * (u - 0.5) * 0.16);
              py = fy + fh + 4.2 + Math.sin(ph + u * 4.0) * (ws.amp + sMix * 1.1);
            } else {
              px = fx + fw * (ws.u0 + ws.dir * (u - 0.5) * 0.16);
              py = fy - 4.4 - Math.sin(ph + u * 4.0) * (ws.amp + sMix * 1.2);
            }
            pts.push({
              x: clamp(px, safeBounds.minX, safeBounds.maxX),
              y: clamp(py, safeBounds.minY, safeBounds.maxY),
            });
          }
          var wAlpha = clamp(blendStateVal(0.42, 0.64, 0.88, fMix, sMix) + ptr * 0.14, 0.15, 0.95) * (0.76 + 0.24 * Math.sin(ph * 0.8));
          var wRgb = palette.wispRgbs[wi % palette.wispRgbs.length];
          var wSnap = drawWarpWisp(ctx, pts, wRgb, 1.35 + sMix * 0.35, wAlpha, ph, safeBounds, palette.coreHotRgb);
          if (wSnap) {
            wSnap.id = ws.id;
            wispSnapshots.push(wSnap);
          }
        }

        ctx.restore?.();

        // 2. Four Forged Metallic Corner Brackets with Spikes & Rivets
        var cCfg = {
          armH: 30,
          armV: 18,
          out: 2.8,
          thick: 2.0,
          spikeReach: 13.5,
          intensity: intensity,
          slim: false,
          palette: palette,
        };
        drawChaosCornerBracket(ctx, fx, fy, 1, 1, cCfg);
        drawChaosCornerBracket(ctx, fx + fw, fy, -1, 1, cCfg);
        drawChaosCornerBracket(ctx, fx, fy + fh, 1, -1, cCfg);
        drawChaosCornerBracket(ctx, fx + fw, fy + fh, -1, -1, cCfg);

        // 3. Top-Center Medallion
        drawChaosStarMedallion(ctx, midX, fy - 1, sim, fMix, sMix, ptr, palette);

        // 4. Streaming Lightning Filaments jumping between corner spikes & Medallion
        if (sMix > 0.04) {
          var arcs = [
            { x0: fx - 10, y0: fy - 10, x1: fx + 34, y1: fy - 4, rgb: palette.lightningRgbs[0], off: 0.0 },
            { x0: fx + fw + 10, y0: fy - 10, x1: fx + fw - 34, y1: fy - 4, rgb: palette.lightningRgbs[1 % palette.lightningRgbs.length], off: 1.7 },
            { x0: midX - 18, y0: fy - 2, x1: midX - 58, y1: fy - 3, rgb: palette.lightningRgbs[0], off: 3.1 },
            { x0: midX + 18, y0: fy - 2, x1: midX + 58, y1: fy - 3, rgb: palette.lightningRgbs[2 % palette.lightningRgbs.length], off: 4.5 },
          ];
          for (var ai = 0; ai < arcs.length; ai += 1) {
            var arc = arcs[ai];
            var flicker = 0.5 + 0.5 * Math.sin(sim.lightningPhase + arc.off);
            if (flicker > 0.25) {
              var stepSeed = Math.floor(sim.lightningPhase * 1.8 + ai * 7.3);
              drawWarpLightning(
                ctx,
                clamp(arc.x0, safeBounds.minX, safeBounds.maxX),
                clamp(arc.y0, safeBounds.minY, safeBounds.maxY),
                clamp(arc.x1, safeBounds.minX, safeBounds.maxX),
                clamp(arc.y1, safeBounds.minY, safeBounds.maxY),
                stepSeed,
                sMix * flicker * 0.92,
                arc.rgb,
                palette.coreHotRgb
              );
              lightningCount += 1;
            }
          }
        }

        // 5. Delicate Molten Brass Sparks & Dark Warp-Ash Embers rising from perimeter
        var perim = (fw + fh) * 2;
        var emberVisScale = clamp(blendStateVal(0.45, 0.72, 1.0, fMix, sMix) + ptr * 0.20, 0.2, 1.0);
        for (var ei = 0; ei < emberSpecs.length; ei += 1) {
          var em = emberSpecs[ei];
          var ep = (em.t0 + sim.emberClock * em.speed) % 1;
          var dist = em.perimFrac * perim;
          var ex0 = fx;
          var ey0 = fy;
          if (dist < fw) {
            ex0 = fx + dist;
            ey0 = fy - 2;
          } else if (dist < fw + fh) {
            ex0 = fx + fw + 4;
            ey0 = fy + (dist - fw);
          } else if (dist < fw * 2 + fh) {
            // Keep bottom embers away from bottom-center "Google 账户" label band!
            var botFrac = (dist - (fw + fh)) / Math.max(1, fw);
            if (botFrac > 0.22 && botFrac < 0.78) {
              ex0 = botFrac < 0.5 ? fx + 18 : fx + fw - 18;
            } else {
              ex0 = fx + fw - (dist - (fw + fh));
            }
            ey0 = fy + fh + 3;
          } else {
            ex0 = fx - 4;
            ey0 = fy + fh - (dist - (fw * 2 + fh));
          }
          var sway = Math.sin(sim.swayPhase + em.phase + ep * 4.5) * em.drift;
          var rise = ep * em.riseMax * (0.7 + 0.5 * sMix);
          var ex = clamp(ex0 + sway, safeBounds.minX, safeBounds.maxX);
          var ey = clamp(ey0 - rise, safeBounds.minY, safeBounds.maxY);
          var alpha = Math.sin(ep * Math.PI) * emberVisScale * 0.85;
          var colRgb = palette.emberRgbs[ei % palette.emberRgbs.length];

          ctx.fillStyle = 'rgba(' + colRgb + ', ' + clamp(alpha, 0.04, 0.90).toFixed(3) + ')';
          ctx.beginPath?.();
          ctx.arc?.(ex, ey, em.size, 0, Math.PI * 2);
          ctx.fill?.();
          emberSnapshots.push({
            id: em.id,
            x: Number(ex.toFixed(2)),
            y: Number(ey.toFixed(2)),
            p: Number(ep.toFixed(3)),
          });
        }

        ctx.restore?.();
      });

      curLightningCount = lightningCount;
      lastMotionSnapshot = {
        starPulse: Number((0.5 + 0.5 * Math.sin(sim.starPhase)).toFixed(4)),
        runeAngle: Number((sim.runeRotPhase % (Math.PI * 2)).toFixed(4)),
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
          if (rootEl) {
            runGuardedMut(function () {
              if (palette.variant) setAttrIfChanged(rootEl, 'data-frame-variant', palette.variant);
              else rootEl.removeAttribute?.('data-frame-variant');
            });
          }
        }
      }
      if (chatWarpCtl) chatWarpCtl.sync(next);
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
        frameVariant: palette.variant,
        frameStyle: rawFrameStyle ? { ...rawFrameStyle } : null,
        paletteSummary: {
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
