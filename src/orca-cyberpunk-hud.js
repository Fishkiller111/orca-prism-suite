/*
 * Orca Prism Suite — Flagship Cyberpunk 2077 4-Variant HUD Composer Frame & Chat Ornaments
 * Dedicated, lightweight, React-safe, pointer-events:none overlay anchored around
 * the Agent composer via ResizeObserver + throttled rAF.
 *
 * Supports 4 completely distinct Cyberpunk 2077 frame architectures (C1 continuous):
 *   1. nightcity-base-hud        (night-city default: 2077 Base Game Relic Biochip HUD)
 *   2. edgerunners-s1-sandevistan (edgerunners-1: Trigger Skewed Sandevistan Spinal Afterimage HUD)
 *   3. edgerunners-s2-broadcast   (edgerunners-2: Pirate Broadcast ● REC Viewfinder Reticles)
 *   4. phantom-liberty-blackwall  (phantom-liberty: FIA Riveted Armor × Blackwall Breach Lattice)
 *
 * Pre-renders 2x High-DPI chat bubble & file card corner ornament PNGs matched to active frameArch.
 * Mounted ONLY when activeTheme.composerFrame === "nightcity-hud".
 * Licensed under GPL-3.0-only (see LICENSE and NOTICE).
 */
(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module && typeof module.exports === 'object') {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.__orcaPrismCyberpunkHud = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (G) {
  'use strict';

  var HUD_ID = 'orca-prism-cyberpunk-hud';
  var HUD_MODE = 'nightcity-hud';
  var PAD_X = 48;
  var PAD_TOP = 30;
  var PAD_BOTTOM = 30;
  var SAFE_MARGIN = 18;
  var SAFE_INSET = SAFE_MARGIN + 1;
  var BRACKET_COUNT = 4;

  var CHAT_ORNAMENT_PROPS = [
    '--orca-cp-bubble-orn-tl',
    '--orca-cp-bubble-orn-br',
    '--orca-cp-card-orn-tl',
    '--orca-cp-card-orn-br',
  ];
  var FALLBACK_TRANSPARENT_PNG =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

  var COMPOSER_SELECTORS = [
    '.native-chat-composer-card',
    '[data-native-chat-dock] .native-chat-composer-card',
    '[data-composer-field]',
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

  function resolveFrameArch(frameStyle, frameVariant) {
    var raw =
      (frameStyle && typeof frameStyle.frameArch === 'string' && frameStyle.frameArch.trim()) ||
      (typeof frameVariant === 'string' && frameVariant.trim()) ||
      'nightcity-base-hud';
    if (raw === 'edgerunners-1' || raw === 'edgerunners-s1-sandevistan') return 'edgerunners-s1-sandevistan';
    if (raw === 'edgerunners-2' || raw === 'edgerunners-s2-broadcast') return 'edgerunners-s2-broadcast';
    if (raw === 'phantom-liberty' || raw === 'phantom-liberty-blackwall') return 'phantom-liberty-blackwall';
    return 'nightcity-base-hud';
  }

  function createCpSimState(initialFocus, initialStream) {
    return {
      initialized: false,
      tSec: 0,
      focusMix: initialFocus ? 1 : 0,
      streamMix: initialStream ? 1 : 0,
      breathPhase: 0,
      sweepPhase: 0,
      glitchClock: 0,
      spinePhase: 0,
      tallyPhase: 0,
      breachPhase: 0,
    };
  }

  function stepCpSimState(sim, dtSec, targetFocus, targetStream) {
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
      var k = expSmoothFactor(step, 3.0);
      sim.focusMix += (fTarget - sim.focusMix) * k;
      sim.streamMix += (sTarget - sim.streamMix) * k;

      var f = sim.focusMix;
      var s = sim.streamMix;
      sim.tSec += step;
      sim.breathPhase += step * blendStateVal(2.0, 2.8, 4.6, f, s);
      sim.sweepPhase += step * blendStateVal(0.16, 0.30, 0.68, f, s);
      sim.glitchClock += step * blendStateVal(0.95, 1.45, 2.35, f, s);
      sim.spinePhase += step * blendStateVal(1.65, 2.65, 4.85, f, s);
      sim.tallyPhase += step * blendStateVal(1.85, 2.85, 5.10, f, s);
      sim.breachPhase += step * blendStateVal(1.30, 2.10, 3.80, f, s);
    }
  }

  function isElementVisible(el) {
    if (!el || !el.isConnected) return false;
    if (el.hidden || el.getAttribute?.('aria-hidden') === 'true') return false;
    var st = el.style;
    if (st && (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0')) return false;
    if (el.closest?.('[hidden], [aria-hidden="true"]')) return false;
    var r = el.getBoundingClientRect?.();
    return Boolean(r && r.width >= 40 && r.height >= 24);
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

  // =========================================================================
  // ARCH 1: nightcity-base-hud — Iconic CDPR 2077 Relic Biochip HUD
  // 45° chamfered Cyber Yellow armor + Samurai Crimson hazard chevrons + Holo-Cyan reticles
  // =========================================================================
  function drawRelicCornerBracket(ctx, cx, cy, sx, sy, opts) {
    var armH = opts.armH;
    var armV = opts.armV;
    var out = opts.out;
    var thick = opts.thick;
    var ch = opts.chamfer;
    var primaryRgb = opts.primaryRgb || '252, 238, 10';
    var secondaryRgb = opts.secondaryRgb || '255, 0, 60';
    var tertiaryRgb = opts.tertiaryRgb || '0, 240, 255';
    var intensity = opts.intensity;

    var ox = cx - sx * out;
    var oy = cy - sy * out;
    var ix = cx + sx * thick;
    var iy = cy + sy * thick;

    ctx.save?.();
    ctx.beginPath?.();
    ctx.moveTo?.(ox, oy + sy * ch);
    ctx.lineTo?.(ox + sx * ch, oy);
    ctx.lineTo?.(ox + sx * armH, oy);
    ctx.lineTo?.(ox + sx * (armH - 5), iy);
    ctx.lineTo?.(ix + sx * 3.5, iy);
    ctx.lineTo?.(ix, iy + sy * 3.5);
    ctx.lineTo?.(ix, oy + sy * (armV - 4));
    ctx.lineTo?.(ox, oy + sy * armV);
    ctx.closePath?.();

    if (isFn(ctx.createLinearGradient)) {
      var mg = ctx.createLinearGradient(ox, oy, ox + sx * armH * 0.75, oy + sy * armV * 0.75);
      mg.addColorStop(0, '#221B30');
      mg.addColorStop(0.55, '#13101D');
      mg.addColorStop(1, '#08070F');
      ctx.fillStyle = mg;
    } else {
      ctx.fillStyle = '#13101D';
    }
    ctx.fill?.();

    // Cyber Yellow primary 45° chamfer outer bevel
    var edgeAlpha = (0.80 + intensity * 0.20).toFixed(3);
    ctx.beginPath?.();
    ctx.moveTo?.(ox, oy + sy * (armV - 4));
    ctx.lineTo?.(ox, oy + sy * ch);
    ctx.lineTo?.(ox + sx * ch, oy);
    ctx.lineTo?.(ox + sx * (armH - 4), oy);
    ctx.lineWidth = 2.25 + intensity * 0.45;
    ctx.lineCap = 'square';
    ctx.lineJoin = 'miter';
    if (isFn(ctx.createLinearGradient)) {
      var eg = ctx.createLinearGradient(ox, oy + sy * armV, ox + sx * armH, oy);
      eg.addColorStop(0, 'rgba(' + primaryRgb + ', ' + edgeAlpha + ')');
      eg.addColorStop(0.66, 'rgba(' + primaryRgb + ', ' + edgeAlpha + ')');
      eg.addColorStop(1, 'rgba(' + secondaryRgb + ', ' + edgeAlpha + ')');
      ctx.strokeStyle = eg;
    } else {
      ctx.strokeStyle = 'rgba(' + primaryRgb + ', ' + edgeAlpha + ')';
    }
    ctx.stroke?.();

    // Inner Relic step-notch wire
    ctx.beginPath?.();
    ctx.moveTo?.(ox + sx * (ch + 2), oy + sy * 1.6);
    ctx.lineTo?.(ox + sx * (armH - 12), oy + sy * 1.6);
    ctx.lineWidth = 0.85;
    ctx.strokeStyle = 'rgba(' + tertiaryRgb + ', ' + (0.45 + intensity * 0.35).toFixed(3) + ')';
    ctx.stroke?.();

    // Samurai Crimson diagonal hazard warning chevrons (///) along horizontal extension
    var hx = ox + sx * (armH + 3.5);
    var hy = oy + sy * 0.5;
    ctx.beginPath?.();
    for (var k = 0; k < 3; k += 1) {
      var x0 = hx + sx * (k * 4.5);
      ctx.moveTo?.(x0, hy + sy * 1.2);
      ctx.lineTo?.(x0 + sx * 2.4, hy - sy * 2.2);
    }
    ctx.lineWidth = 1.45;
    ctx.strokeStyle = 'rgba(' + secondaryRgb + ', ' + (0.78 + intensity * 0.22).toFixed(3) + ')';
    ctx.stroke?.();

    // Holo-Cyan outer calibration crosshair outside chamfer
    var rx = ox - sx * 4.2;
    var ry = oy - sy * 4.2;
    ctx.beginPath?.();
    ctx.moveTo?.(rx - sx * 2.5, ry);
    ctx.lineTo?.(rx + sx * 2.5, ry);
    ctx.moveTo?.(rx, ry - sy * 2.5);
    ctx.lineTo?.(rx, ry + sy * 2.5);
    ctx.lineWidth = 1.15;
    ctx.strokeStyle = 'rgba(' + tertiaryRgb + ', ' + (0.74 + intensity * 0.24).toFixed(3) + ')';
    ctx.stroke?.();

    ctx.restore?.();
  }

  // =========================================================================
  // ARCH 2: edgerunners-s1-sandevistan — Trigger Skewed Afterimage HUD
  // 22° slanted kinetic thruster brackets + 3-ghost Acid-Yellow/Cyan/Lime echoes
  // =========================================================================
  function drawSandevistanBracket(ctx, cx, cy, sx, sy, opts) {
    var armH = opts.armH;
    var armV = opts.armV;
    var out = opts.out;
    var skew = 7.5;
    var intensity = opts.intensity;
    var primaryRgb = opts.primaryRgb || '252, 238, 10';
    var secondaryRgb = opts.secondaryRgb || '0, 240, 255';
    var tertiaryRgb = opts.tertiaryRgb || '57, 255, 20';

    var ox = cx - sx * out;
    var oy = cy - sy * out;

    ctx.save?.();

    // 2 ghost afterimage echoes offset outward in Electric Cyan & Acid Lime
    var ghosts = [
      { dx: -sx * 4.2, dy: -sy * 2.0, rgb: tertiaryRgb, a: 0.36 + intensity * 0.24 },
      { dx: -sx * 2.1, dy: -sy * 1.0, rgb: secondaryRgb, a: 0.56 + intensity * 0.24 },
    ];
    for (var gi = 0; gi < ghosts.length; gi += 1) {
      var g = ghosts[gi];
      ctx.beginPath?.();
      ctx.moveTo?.(ox + g.dx, oy + g.dy + sy * armV * 0.72);
      ctx.lineTo?.(ox + g.dx + sx * skew, oy + g.dy);
      ctx.lineTo?.(ox + g.dx + sx * (armH - 4), oy + g.dy);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(' + g.rgb + ', ' + g.a.toFixed(3) + ')';
      ctx.stroke?.();
    }

    // Skewed Trigger kinetic parallelogram wing
    ctx.beginPath?.();
    ctx.moveTo?.(ox, oy + sy * armV);
    ctx.lineTo?.(ox + sx * skew, oy);
    ctx.lineTo?.(ox + sx * armH, oy);
    ctx.lineTo?.(ox + sx * (armH - 6), oy + sy * 3.8);
    ctx.lineTo?.(ox + sx * (skew + 2.5), oy + sy * 3.8);
    ctx.lineTo?.(ox + sx * 3.2, oy + sy * (armV - 2));
    ctx.closePath?.();
    ctx.fillStyle = '#091122';
    ctx.fill?.();

    // Acid-Yellow -> Electric Cyan -> Acid-Lime primary speed edge
    ctx.beginPath?.();
    ctx.moveTo?.(ox, oy + sy * armV);
    ctx.lineTo?.(ox + sx * skew, oy);
    ctx.lineTo?.(ox + sx * armH, oy);
    ctx.lineWidth = 2.35 + intensity * 0.4;
    if (isFn(ctx.createLinearGradient)) {
      var sg = ctx.createLinearGradient(ox, oy + sy * armV, ox + sx * armH, oy);
      sg.addColorStop(0, 'rgba(' + primaryRgb + ', 0.96)');
      sg.addColorStop(0.55, 'rgba(' + secondaryRgb + ', 0.94)');
      sg.addColorStop(1, 'rgba(' + tertiaryRgb + ', 0.92)');
      ctx.strokeStyle = sg;
    } else {
      ctx.strokeStyle = 'rgba(' + primaryRgb + ', 0.94)';
    }
    ctx.stroke?.();

    // Double kinetic speed chevron (>>) flanking horizontal wing
    for (var ci = 0; ci < 2; ci += 1) {
      var chX = ox + sx * (armH + 5 + ci * 6);
      ctx.beginPath?.();
      ctx.moveTo?.(chX, oy - sy * 2.2);
      ctx.lineTo?.(chX + sx * 3.4, oy + sy * 0.2);
      ctx.lineTo?.(chX, oy + sy * 2.4);
      ctx.lineWidth = 1.45;
      ctx.strokeStyle = 'rgba(' + (ci === 0 ? secondaryRgb : tertiaryRgb) + ', ' + (0.72 + intensity * 0.24).toFixed(3) + ')';
      ctx.stroke?.();
    }

    ctx.restore?.();
  }

  // =========================================================================
  // ARCH 3: edgerunners-s2-broadcast — Pirate Broadcast Camcorder Viewfinder
  // Razor-sharp 90° optical L-reticles (zero chamfer!) + double focus ticks
  // =========================================================================
  function drawBroadcastViewfinderBracket(ctx, cx, cy, sx, sy, opts) {
    var armH = opts.armH;
    var armV = opts.armV;
    var out = opts.out;
    var intensity = opts.intensity;
    var primaryRgb = opts.primaryRgb || '255, 31, 125';
    var secondaryRgb = opts.secondaryRgb || '168, 85, 247';
    var tertiaryRgb = opts.tertiaryRgb || '255, 59, 48';

    var ox = cx - sx * out;
    var oy = cy - sy * out;

    ctx.save?.();

    // Outer optical 90° viewfinder L-bracket (strictly orthogonal, crisp 90° corner!)
    ctx.beginPath?.();
    ctx.moveTo?.(ox, oy + sy * armV);
    ctx.lineTo?.(ox, oy);
    ctx.lineTo?.(ox + sx * armH, oy);
    ctx.lineWidth = 2.4 + intensity * 0.4;
    ctx.lineCap = 'square';
    ctx.lineJoin = 'miter';
    if (isFn(ctx.createLinearGradient)) {
      var vg = ctx.createLinearGradient(ox, oy + sy * armV, ox + sx * armH, oy);
      vg.addColorStop(0, 'rgba(' + secondaryRgb + ', 0.94)');
      vg.addColorStop(0.5, 'rgba(' + primaryRgb + ', 0.96)');
      vg.addColorStop(1, 'rgba(' + tertiaryRgb + ', 0.92)');
      ctx.strokeStyle = vg;
    } else {
      ctx.strokeStyle = 'rgba(' + primaryRgb + ', 0.94)';
    }
    ctx.stroke?.();

    // Inner parallel optical alignment hairline (double-bevel viewfinder frame)
    var ix = ox + sx * 3.4;
    var iy = oy + sy * 3.4;
    ctx.beginPath?.();
    ctx.moveTo?.(ix, iy + sy * (armV * 0.56));
    ctx.lineTo?.(ix, iy);
    ctx.lineTo?.(ix + sx * (armH * 0.62), iy);
    ctx.lineWidth = 0.95;
    ctx.strokeStyle = 'rgba(255, 208, 230, ' + (0.44 + intensity * 0.34).toFixed(3) + ')';
    ctx.stroke?.();

    // Vertical optical focus-ladder ticks along outside flank
    for (var ti = 0; ti < 3; ti += 1) {
      var ty = oy + sy * (5 + ti * 5.2);
      ctx.beginPath?.();
      ctx.moveTo?.(ox - sx * 3.8, ty);
      ctx.lineTo?.(ox - sx * 1.4, ty);
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = 'rgba(' + (ti === 1 ? primaryRgb : secondaryRgb) + ', ' + (0.65 + intensity * 0.28).toFixed(3) + ')';
      ctx.stroke?.();
    }

    // Corner broadcast tally dot outside 90° elbow
    if (isFn(ctx.arc)) {
      ctx.beginPath?.();
      ctx.arc(ox - sx * 3.5, oy - sy * 3.5, 1.75, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(' + tertiaryRgb + ', ' + (0.74 + intensity * 0.26).toFixed(3) + ')';
      ctx.fill?.();
    }

    ctx.restore?.();
  }

  // =========================================================================
  // ARCH 4: phantom-liberty-blackwall — FIA Riveted Armor × Blackwall Breach
  // Stepped wide gunmetal-steel plates + 3 rivets + Amber-Gold bevel + crimson fissures
  // =========================================================================
  function drawBlackwallArmorBracket(ctx, cx, cy, sx, sy, opts) {
    var armH = opts.armH;
    var armV = opts.armV;
    var out = opts.out;
    var thick = opts.thick || 2.8;
    var intensity = opts.intensity;
    var primaryRgb = opts.primaryRgb || '255, 23, 68';
    var secondaryRgb = opts.secondaryRgb || '245, 158, 11';
    var steelRgb = opts.steelRgb || '148, 163, 184';

    var ox = cx - sx * out;
    var oy = cy - sy * out;
    var ix = cx + sx * thick;
    var iy = cy + sy * thick;

    ctx.save?.();

    // Heavy stepped FIA armored plate (2-step bastion geometry)
    ctx.beginPath?.();
    ctx.moveTo?.(ox, oy + sy * 5.0);
    ctx.lineTo?.(ox + sx * 5.0, oy);
    ctx.lineTo?.(ox + sx * (armH * 0.56), oy);
    ctx.lineTo?.(ox + sx * (armH * 0.62), oy + sy * 1.8);
    ctx.lineTo?.(ox + sx * armH, oy + sy * 1.8);
    ctx.lineTo?.(ox + sx * (armH - 3), iy + sy * 1.4);
    ctx.lineTo?.(ix + sx * 2.5, iy + sy * 1.4);
    ctx.lineTo?.(ix, iy + sy * 3.5);
    ctx.lineTo?.(ix, oy + sy * (armV - 3));
    ctx.lineTo?.(ox, oy + sy * armV);
    ctx.closePath?.();
    if (isFn(ctx.createLinearGradient)) {
      var ag = ctx.createLinearGradient(ox, oy, ox + sx * armH, oy + sy * armV);
      ag.addColorStop(0, '#2C2226');
      ag.addColorStop(0.5, '#191316');
      ag.addColorStop(1, '#0B080A');
      ctx.fillStyle = ag;
    } else {
      ctx.fillStyle = '#191316';
    }
    ctx.fill?.();

    // Gunmetal outer armor outline
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = 'rgba(' + steelRgb + ', ' + (0.48 + intensity * 0.28).toFixed(3) + ')';
    ctx.stroke?.();

    // Tactical Amber-Gold inner armor trim
    ctx.beginPath?.();
    ctx.moveTo?.(ox + sx * 1.4, oy + sy * (armV - 5));
    ctx.lineTo?.(ox + sx * 1.4, oy + sy * 5.6);
    ctx.lineTo?.(ox + sx * 5.6, oy + sy * 1.4);
    ctx.lineTo?.(ox + sx * (armH * 0.54), oy + sy * 1.4);
    ctx.lineWidth = 1.9 + intensity * 0.35;
    ctx.strokeStyle = 'rgba(' + secondaryRgb + ', ' + (0.78 + intensity * 0.22).toFixed(3) + ')';
    ctx.stroke?.();

    // 3 stamped metallic micro-rivets along plate spine
    if (isFn(ctx.arc)) {
      var rivets = [
        [ox + sx * 3.5, oy + sy * 3.5],
        [ox + sx * (armH * 0.35), oy + sy * 2.3],
        [ox + sx * 2.3, oy + sy * (armV * 0.55)],
      ];
      for (var ri = 0; ri < rivets.length; ri += 1) {
        ctx.beginPath?.();
        ctx.arc(rivets[ri][0], rivets[ri][1], 1.15, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
        ctx.fill?.();
      }
    }

    // Jagged Blackwall Crimson firewall breach fissure crackling off the outer step
    var fx0 = ox + sx * (armH * 0.62);
    var fy0 = oy + sy * 1.5;
    ctx.beginPath?.();
    ctx.moveTo?.(fx0, fy0);
    ctx.lineTo?.(fx0 + sx * 4.5, fy0 - sy * 2.2);
    ctx.lineTo?.(fx0 + sx * 8.0, fy0 + sy * 0.8);
    ctx.lineTo?.(fx0 + sx * 13.0, fy0 - sy * 1.6);
    ctx.lineWidth = 1.45;
    ctx.strokeStyle = 'rgba(' + primaryRgb + ', ' + (0.78 + intensity * 0.22).toFixed(3) + ')';
    ctx.stroke?.();

    ctx.restore?.();
  }

  // Pre-render 2x High-DPI transparent PNG corner ornaments matched to active frameArch
  function renderCornerOrnamentDataUri(doc, cfg) {
    if (!doc || !isFn(doc.createElement)) return FALLBACK_TRANSPARENT_PNG;
    return safe(function () {
      var scale = 2;
      var canvas = doc.createElement('canvas');
      canvas.width = cfg.w * scale;
      canvas.height = cfg.h * scale;
      var c = isFn(canvas.getContext) ? canvas.getContext('2d') : null;
      if (!c) return FALLBACK_TRANSPARENT_PNG;

      c.save?.();
      c.setTransform?.(scale, 0, 0, scale, 0, 0);
      c.clearRect?.(0, 0, cfg.w, cfg.h);

      var arch = cfg.frameArch || 'nightcity-base-hud';
      if (arch === 'edgerunners-s1-sandevistan') {
        drawSandevistanBracket(c, cfg.cornerX, cfg.cornerY, cfg.sx, cfg.sy, cfg);
      } else if (arch === 'edgerunners-s2-broadcast') {
        drawBroadcastViewfinderBracket(c, cfg.cornerX, cfg.cornerY, cfg.sx, cfg.sy, cfg);
      } else if (arch === 'phantom-liberty-blackwall') {
        drawBlackwallArmorBracket(c, cfg.cornerX, cfg.cornerY, cfg.sx, cfg.sy, cfg);
      } else {
        drawRelicCornerBracket(c, cfg.cornerX, cfg.cornerY, cfg.sx, cfg.sy, cfg);
      }

      // Tiny HUD telemetry dash segments extending cleanly along horizontal rail
      var sx = cfg.sx;
      var sy = cfg.sy;
      var dashStartX = cfg.cornerX + sx * (cfg.armH + 14);
      var dashY = cfg.cornerY - sy * (cfg.out - 0.5);
      var dashPalette = cfg.dashPalette || ['252, 238, 10', '255, 0, 60', '0, 240, 255'];
      c.lineWidth = 1.1;
      for (var i = 0; i < 3; i += 1) {
        var dx = dashStartX + sx * (i * 5.2);
        if (dx < 3 || dx > cfg.w - 3) break;
        c.beginPath?.();
        c.moveTo?.(dx, dashY);
        c.lineTo?.(dx + sx * 2.8, dashY);
        c.strokeStyle = 'rgba(' + dashPalette[i % dashPalette.length] + ', 0.78)';
        c.stroke?.();
      }

      c.restore?.();
      if (isFn(canvas.toDataURL)) {
        var uri = canvas.toDataURL('image/png');
        if (typeof uri === 'string' && uri.indexOf('data:image/png') === 0) {
          return uri;
        }
      }
      return FALLBACK_TRANSPARENT_PNG;
    }) || FALLBACK_TRANSPARENT_PNG;
  }

  function buildChatOrnamentDataUris(doc, frameStyle, frameVariant) {
    if (!doc || !isFn(doc.createElement)) return null;
    var arch = resolveFrameArch(frameStyle, frameVariant);
    var cfgByArch = {
      'nightcity-base-hud': {
        tl: { primaryRgb: '252, 238, 10', secondaryRgb: '255, 0, 60', tertiaryRgb: '0, 240, 255', dashPalette: ['0, 240, 255', '252, 238, 10', '255, 0, 60'] },
        br: { primaryRgb: '255, 0, 60', secondaryRgb: '252, 238, 10', tertiaryRgb: '0, 240, 255', dashPalette: ['255, 0, 60', '252, 238, 10', '0, 240, 255'] },
      },
      'edgerunners-s1-sandevistan': {
        tl: { primaryRgb: '252, 238, 10', secondaryRgb: '0, 240, 255', tertiaryRgb: '57, 255, 20', dashPalette: ['252, 238, 10', '0, 240, 255', '57, 255, 20'] },
        br: { primaryRgb: '57, 255, 20', secondaryRgb: '0, 240, 255', tertiaryRgb: '252, 238, 10', dashPalette: ['57, 255, 20', '0, 240, 255', '252, 238, 10'] },
      },
      'edgerunners-s2-broadcast': {
        tl: { primaryRgb: '255, 31, 125', secondaryRgb: '168, 85, 247', tertiaryRgb: '255, 59, 48', dashPalette: ['255, 31, 125', '168, 85, 247', '255, 59, 48'] },
        br: { primaryRgb: '168, 85, 247', secondaryRgb: '255, 31, 125', tertiaryRgb: '255, 59, 48', dashPalette: ['255, 59, 48', '255, 31, 125', '168, 85, 247'] },
      },
      'phantom-liberty-blackwall': {
        tl: { primaryRgb: '255, 23, 68', secondaryRgb: '245, 158, 11', steelRgb: '148, 163, 184', dashPalette: ['245, 158, 11', '255, 23, 68', '148, 163, 184'] },
        br: { primaryRgb: '245, 158, 11', secondaryRgb: '255, 23, 68', steelRgb: '148, 163, 184', dashPalette: ['255, 23, 68', '245, 158, 11', '148, 163, 184'] },
      },
    };
    var pal = cfgByArch[arch] || cfgByArch['nightcity-base-hud'];

    var bubbleTl = renderCornerOrnamentDataUri(doc, Object.assign({
      w: 84, h: 42, cornerX: 8, cornerY: 8, sx: 1, sy: 1,
      armH: 32, armV: 20, out: 2.2, thick: 2.2, chamfer: 8.0,
      intensity: 0.80, frameArch: arch,
    }, pal.tl));

    var bubbleBr = renderCornerOrnamentDataUri(doc, Object.assign({
      w: 84, h: 42, cornerX: 76, cornerY: 34, sx: -1, sy: -1,
      armH: 32, armV: 20, out: 2.2, thick: 2.2, chamfer: 8.0,
      intensity: 0.80, frameArch: arch,
    }, pal.br));

    var cardTl = renderCornerOrnamentDataUri(doc, Object.assign({
      w: 68, h: 36, cornerX: 6, cornerY: 6, sx: 1, sy: 1,
      armH: 25, armV: 16, out: 1.8, thick: 1.9, chamfer: 6.5,
      intensity: 0.78, frameArch: arch,
    }, pal.tl));

    var cardBr = renderCornerOrnamentDataUri(doc, Object.assign({
      w: 68, h: 36, cornerX: 62, cornerY: 30, sx: -1, sy: -1,
      armH: 25, armV: 16, out: 1.8, thick: 1.9, chamfer: 6.5,
      intensity: 0.78, frameArch: arch,
    }, pal.br));

    return {
      frameArch: arch,
      bubbleTl: bubbleTl,
      bubbleBr: bubbleBr,
      cardTl: cardTl,
      cardBr: cardBr,
    };
  }

  function applyChatOrnamentVars(doc, sprites, runGuardedMut) {
    if (!doc || !doc.documentElement || !doc.documentElement.style || !sprites) return false;
    var apply = function () {
      var st = doc.documentElement.style;
      st.setProperty('--orca-cp-bubble-orn-tl', 'url("' + sprites.bubbleTl + '")');
      st.setProperty('--orca-cp-bubble-orn-br', 'url("' + sprites.bubbleBr + '")');
      st.setProperty('--orca-cp-card-orn-tl', 'url("' + sprites.cardTl + '")');
      st.setProperty('--orca-cp-card-orn-br', 'url("' + sprites.cardBr + '")');
    };
    if (isFn(runGuardedMut)) runGuardedMut(apply);
    else apply();
    return true;
  }

  function clearChatOrnamentVars(doc, runGuardedMut) {
    if (!doc || !doc.documentElement || !doc.documentElement.style) return;
    var clear = function () {
      var st = doc.documentElement.style;
      for (var i = 0; i < CHAT_ORNAMENT_PROPS.length; i += 1) {
        st.removeProperty?.(CHAT_ORNAMENT_PROPS[i]);
      }
    };
    if (isFn(runGuardedMut)) runGuardedMut(clear);
    else clear();
  }

  function createCyberpunkHudController(options) {
    var opts = options || {};
    var doc = opts.doc || (typeof document !== 'undefined' ? document : null);
    var win = opts.win || (typeof window !== 'undefined' ? window : G);
    var isMotionReduced = isFn(opts.isMotionReduced) ? opts.isMotionReduced : function () { return false; };
    var isDestroyed = isFn(opts.isDestroyed) ? opts.isDestroyed : function () { return false; };
    var runGuardedMut = isFn(opts.runGuardedMut) ? opts.runGuardedMut : function (fn) { return fn(); };
    var onStateChange = isFn(opts.onStateChange) ? opts.onStateChange : null;

    if (!doc || !isFn(doc.createElement)) {
      var emptyState = function () {
        return {
          mounted: false,
          visible: false,
          state: 'idle',
          streaming: false,
          bracketCount: 0,
          hudMode: HUD_MODE,
          frameArch: resolveFrameArch(opts.frameStyle, opts.composerFrameVariant),
          chatOrnamentsReady: false,
          composerFound: false,
          rect: null,
          canvasSize: { width: 0, height: 0 },
          motionSnapshot: null,
        };
      };
      return {
        sync: function () {},
        setState: function () {},
        advanceTime: function () {},
        getState: emptyState,
        getDebugState: emptyState,
        dispose: function () {},
      };
    }

    var disposed = false;
    var streaming = Boolean(opts.streaming);
    var reducedMotion = Boolean(opts.reducedMotion || isMotionReduced());
    var frameStyle = opts.frameStyle && typeof opts.frameStyle === 'object' ? { ...opts.frameStyle } : null;
    var frameVariant = typeof opts.composerFrameVariant === 'string' ? opts.composerFrameVariant : null;
    var currentArch = resolveFrameArch(frameStyle, frameVariant);
    var windowBlurred = false;
    var hudState = 'idle';
    var sim = createCpSimState(false, streaming);

    var rootEl = null;
    var canvasEl = null;
    var ctx = null;
    var anchorEl = null;
    var ro = null;

    var layoutRaf = 0;
    var animRaf = 0;
    var lastRectSig = '';
    var lastFrameAt = 0;
    var curRect = { left: 0, top: 0, width: 0, height: 0 };
    var curVisible = false;
    var lastMotionSnapshot = null;

    var chatOrnamentsReady = false;
    var chatOrnamentSprites = buildChatOrnamentDataUris(doc, frameStyle, frameVariant);
    if (chatOrnamentSprites) {
      chatOrnamentsReady = applyChatOrnamentVars(doc, chatOrnamentSprites, runGuardedMut);
    }

    var rAF =
      (win && isFn(win.requestAnimationFrame) && win.requestAnimationFrame.bind(win)) ||
      (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null);
    var cAF =
      (win && isFn(win.cancelAnimationFrame) && win.cancelAnimationFrame.bind(win)) ||
      (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : null);

    function ensureDom() {
      if (rootEl && rootEl.isConnected) return;
      runGuardedMut(function () {
        var existing = doc.getElementById?.(HUD_ID);
        if (existing) existing.remove?.();

        rootEl = doc.createElement('div');
        rootEl.id = HUD_ID;
        rootEl.className = 'orca-cp-hud-root';
        rootEl.setAttribute('aria-hidden', 'true');
        rootEl.setAttribute('data-orca-prism-owned', '1');
        rootEl.setAttribute('data-orca-prism-cyberpunk-hud', '1');
        rootEl.setAttribute('data-hud-state', hudState);
        rootEl.setAttribute('data-frame-arch', currentArch);
        if (frameVariant) rootEl.setAttribute('data-frame-variant', frameVariant);
        rootEl.setAttribute('data-visible', '0');

        canvasEl = doc.createElement('canvas');
        canvasEl.className = 'orca-cp-hud-canvas';
        canvasEl.setAttribute('aria-hidden', 'true');
        ctx = isFn(canvasEl.getContext) ? canvasEl.getContext('2d') : null;

        rootEl.appendChild(canvasEl);

        var mountTarget = doc.body || doc.documentElement;
        mountTarget?.appendChild?.(rootEl);
      });
    }

    function drawSweepSegment(xA, xB, y, width, stops) {
      if (!(xB > xA + 4)) return;
      if (isFn(ctx.createLinearGradient)) {
        var g = ctx.createLinearGradient(xA, y, xB, y);
        for (var i = 0; i < stops.length; i += 1) {
          g.addColorStop(stops[i][0], stops[i][1]);
        }
        ctx.strokeStyle = g;
      } else {
        ctx.strokeStyle = stops[Math.floor(stops.length / 2)][1];
      }
      ctx.lineWidth = width;
      ctx.beginPath?.();
      ctx.moveTo?.(xA, y);
      ctx.lineTo?.(xB, y);
      ctx.stroke?.();
    }

    function drawCanvasFrame() {
      if (!ctx || !canvasEl || !curVisible) return;
      var boxW = curRect.width + PAD_X * 2;
      var boxH = curRect.height + PAD_TOP + PAD_BOTTOM;
      if (boxW <= 0 || boxH <= 0 || canvasEl.width <= 0 || canvasEl.height <= 0) return;

      var dpr = clamp(Number(win?.devicePixelRatio || 1) || 1, 1, 2);
      var arch = currentArch;
      var isStream = hudState === 'streaming';
      var isFocus = hudState === 'focus';
      var fMix = sim.focusMix;
      var sMix = sim.streamMix;
      var intensity = blendStateVal(0.42, 0.84, 1.0, fMix, sMix);
      var breath = 0.5 + 0.5 * Math.sin(sim.breathPhase);
      var crestNodes = [];

      safe(function () {
        ctx.save?.();
        ctx.setTransform?.(1, 0, 0, 1, 0, 0);
        ctx.clearRect?.(0, 0, canvasEl.width, canvasEl.height);
        ctx.scale?.(dpr, dpr);

        var fx = PAD_X;
        var fy = PAD_TOP;
        var fw = curRect.width;
        var fh = curRect.height;
        var midX = fx + fw * 0.5;

        // =========================================================================
        // PASS 1 (UNDER-COMPOSER CHASSIS): strictly inside SAFE_INSET, excluded from
        // composer interior via evenodd clip
        // =========================================================================
        ctx.save?.();
        ctx.beginPath?.();
        ctx.rect?.(SAFE_INSET, SAFE_INSET, boxW - SAFE_INSET * 2, boxH - SAFE_INSET * 2);
        traceRoundedRect(ctx, fx - 1, fy - 1, fw + 2, fh + 2, 13.5);
        if (isFn(ctx.clip)) ctx.clip('evenodd');

        var bezelByArch = {
          'nightcity-base-hud': ['252, 238, 10', '255, 0, 60', '0, 240, 255'],
          'edgerunners-s1-sandevistan': ['252, 238, 10', '0, 240, 255', '57, 255, 20'],
          'edgerunners-s2-broadcast': ['255, 31, 125', '168, 85, 247', '255, 59, 48'],
          'phantom-liberty-blackwall': ['255, 23, 68', '245, 158, 11', '148, 163, 184'],
        }[arch];

        ctx.beginPath?.();
        traceRoundedRect(ctx, fx - 2.6, fy - 2.6, fw + 5.2, fh + 5.2, 14.5);
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = 'rgba(10, 8, 18, 0.92)';
        ctx.stroke?.();

        ctx.beginPath?.();
        traceRoundedRect(ctx, fx - 3.6, fy - 3.6, fw + 7.2, fh + 7.2, 15.0);
        ctx.lineWidth = 0.95;
        var bzA = (0.28 + intensity * 0.30).toFixed(3);
        if (isFn(ctx.createLinearGradient)) {
          var bezelGrad = ctx.createLinearGradient(fx - 3.6, fy, fx + fw + 3.6, fy + fh);
          bezelGrad.addColorStop(0, 'rgba(' + bezelByArch[0] + ', ' + bzA + ')');
          bezelGrad.addColorStop(0.5, 'rgba(' + bezelByArch[1] + ', ' + bzA + ')');
          bezelGrad.addColorStop(1, 'rgba(' + bezelByArch[2] + ', ' + bzA + ')');
          ctx.strokeStyle = bezelGrad;
        } else {
          ctx.strokeStyle = 'rgba(' + bezelByArch[0] + ', ' + bzA + ')';
        }
        ctx.stroke?.();

        // Compact exterior side telemetry flanks
        var flankTop = fy + 24;
        var flankBot = fy + fh - 24;
        if (flankBot > flankTop + 8) {
          var flAlpha = (0.34 + intensity * 0.38).toFixed(3);
          ctx.lineWidth = arch === 'phantom-liberty-blackwall' ? 2.2 : 1.55;
          ctx.strokeStyle = 'rgba(' + bezelByArch[0] + ', ' + flAlpha + ')';
          ctx.beginPath?.();
          ctx.moveTo?.(fx - 5.5, flankTop);
          ctx.lineTo?.(fx - 5.5, flankBot);
          ctx.stroke?.();

          ctx.strokeStyle = 'rgba(' + bezelByArch[1] + ', ' + flAlpha + ')';
          ctx.beginPath?.();
          ctx.moveTo?.(fx + fw + 5.5, flankTop);
          ctx.lineTo?.(fx + fw + 5.5, flankBot);
          ctx.stroke?.();
        }
        ctx.restore?.();

        // =========================================================================
        // PASS 2 (OVER-RIM ARCHITECTURE): clipped strictly inside SAFE_INSET and
        // outside center typing interior
        // =========================================================================
        ctx.save?.();
        ctx.beginPath?.();
        ctx.rect?.(SAFE_INSET, SAFE_INSET, boxW - SAFE_INSET * 2, boxH - SAFE_INSET * 2);
        var clearPadX = 14;
        var clearPadY = 10;
        if (fw > clearPadX * 2 + 20 && fh > clearPadY * 2 + 16) {
          ctx.rect?.(fx + clearPadX, fy + clearPadY, fw - clearPadX * 2, fh - clearPadY * 2);
          if (isFn(ctx.clip)) ctx.clip('evenodd');
        } else if (isFn(ctx.clip)) {
          ctx.clip();
        }

        var topRailY = fy - 1.5;
        var botRailY = fy + fh + 1.5;
        var railAlpha = (0.38 + breath * 0.16 + intensity * 0.24).toFixed(3);
        var notchHalfW = arch === 'edgerunners-s2-broadcast' ? 36 : arch === 'edgerunners-s1-sandevistan' ? 40 : 34;

        // Horizontal rails
        if (isFn(ctx.createLinearGradient)) {
          var rg = ctx.createLinearGradient(fx + 38, topRailY, fx + fw - 38, topRailY);
          rg.addColorStop(0.0, 'rgba(' + bezelByArch[0] + ', ' + railAlpha + ')');
          rg.addColorStop(0.5, 'rgba(' + bezelByArch[1] + ', ' + railAlpha + ')');
          rg.addColorStop(1.0, 'rgba(' + bezelByArch[2] + ', ' + railAlpha + ')');
          ctx.strokeStyle = rg;
        } else {
          ctx.strokeStyle = 'rgba(' + bezelByArch[0] + ', ' + railAlpha + ')';
        }
        ctx.lineWidth = arch === 'phantom-liberty-blackwall' ? 1.5 : 1.25;
        ctx.beginPath?.();
        ctx.moveTo?.(fx + 38, topRailY);
        ctx.lineTo?.(midX - notchHalfW - 4, topRailY);
        ctx.moveTo?.(midX + notchHalfW + 4, topRailY);
        ctx.lineTo?.(fx + fw - 38, topRailY);
        ctx.moveTo?.(fx + 38, botRailY);
        ctx.lineTo?.(fx + fw - 38, botRailY);
        ctx.stroke?.();

        // Variant-specific rails, crests & corners!
        if (arch === 'nightcity-base-hud') {
          // 1A. Night City Base Game: Relic micro-glitch shimmer + RELIC // 2077 biochip notch
          var glitchPulse = 0.5 + 0.5 * Math.sin(sim.glitchClock * 2.1);
          var sweepPos = (sim.sweepPhase % 1 + 1) % 1;
          var segSpan = Math.max(54, fw * 0.24);
          var sX = fx + 24 + sweepPos * Math.max(20, fw - 48);
          drawSweepSegment(
            clamp(sX - segSpan * 0.5, fx + 12, fx + fw - 12),
            clamp(sX + segSpan * 0.5, fx + 12, fx + fw - 12),
            topRailY,
            1.5 + sMix * 0.85,
            [
              [0, 'rgba(252, 238, 10, 0)'],
              [0.35, 'rgba(252, 238, 10, ' + (0.45 + 0.48 * sMix).toFixed(3) + ')'],
              [0.65, 'rgba(255, 0, 60, ' + (0.45 + 0.48 * sMix).toFixed(3) + ')'],
              [1, 'rgba(0, 240, 255, 0)'],
            ]
          );
          var bX = fx + 24 + ((1 - sweepPos + 0.5) % 1) * Math.max(20, fw - 48);
          drawSweepSegment(
            clamp(bX - segSpan * 0.5, fx + 12, fx + fw - 12),
            clamp(bX + segSpan * 0.5, fx + 12, fx + fw - 12),
            botRailY,
            1.4 + sMix * 0.8,
            [
              [0, 'rgba(0, 240, 255, 0)'],
              [0.45, 'rgba(0, 240, 255, ' + (0.42 + 0.48 * sMix).toFixed(3) + ')'],
              [0.75, 'rgba(252, 238, 10, ' + (0.42 + 0.48 * sMix).toFixed(3) + ')'],
              [1, 'rgba(255, 0, 60, 0)'],
            ]
          );

          // Top-center RELIC // 2077 microchip notch (y in [fy-7.5, fy+1.8])
          var nTop = fy - 7.5;
          var nBot = fy + 1.8;
          ctx.beginPath?.();
          ctx.moveTo?.(midX - notchHalfW, nBot);
          ctx.lineTo?.(midX - notchHalfW + 5, nTop);
          ctx.lineTo?.(midX + notchHalfW - 5, nTop);
          ctx.lineTo?.(midX + notchHalfW, nBot);
          ctx.closePath?.();
          ctx.fillStyle = '#0D0B16';
          ctx.fill?.();
          ctx.lineWidth = 1.25;
          ctx.strokeStyle = 'rgba(252, 238, 10, ' + (0.68 + intensity * 0.30).toFixed(3) + ')';
          ctx.stroke?.();

          // Relic gold biochip pins + Samurai crimson core pulse
          for (var pi = -2; pi <= 2; pi += 1) {
            var px = midX + pi * 8.5;
            var isCore = pi === 0;
            var pA = isCore ? 0.65 + 0.35 * glitchPulse : 0.48 + 0.32 * breath;
            ctx.fillStyle = isCore
              ? 'rgba(255, 0, 60, ' + pA.toFixed(3) + ')'
              : pi % 2 === 0
                ? 'rgba(0, 240, 255, ' + pA.toFixed(3) + ')'
                : 'rgba(252, 238, 10, ' + pA.toFixed(3) + ')';
            ctx.beginPath?.();
            ctx.moveTo?.(px - 2.6, nTop + 2.6);
            ctx.lineTo?.(px + 2.6, nTop + 2.6);
            ctx.lineTo?.(px + 2.0, nTop + 5.6);
            ctx.lineTo?.(px - 2.0, nTop + 5.6);
            ctx.closePath?.();
            ctx.fill?.();
            crestNodes.push({ id: 'relic-pin-' + (pi + 2), x: px, y: nTop + 4.1 + glitchPulse * 0.8 });
          }

          var relicCfg = { armH: 36, armV: 21, out: 2.4, thick: 2.2, chamfer: 9.0, intensity: intensity };
          drawRelicCornerBracket(ctx, fx, fy, 1, 1, Object.assign({}, relicCfg, { primaryRgb: '252, 238, 10', secondaryRgb: '255, 0, 60', tertiaryRgb: '0, 240, 255' }));
          drawRelicCornerBracket(ctx, fx, fy + fh, 1, -1, Object.assign({}, relicCfg, { primaryRgb: '0, 240, 255', secondaryRgb: '252, 238, 10', tertiaryRgb: '255, 0, 60' }));
          drawRelicCornerBracket(ctx, fx + fw, fy, -1, 1, Object.assign({}, relicCfg, { primaryRgb: '255, 0, 60', secondaryRgb: '252, 238, 10', tertiaryRgb: '0, 240, 255' }));
          drawRelicCornerBracket(ctx, fx + fw, fy + fh, -1, -1, Object.assign({}, relicCfg, { primaryRgb: '252, 238, 10', secondaryRgb: '0, 240, 255', tertiaryRgb: '255, 0, 60' }));
        } else if (arch === 'edgerunners-s1-sandevistan') {
          // 1B. Edgerunners S1: Trigger skewed speed chevrons + Sandevistan 7-vertebrae spine crest!
          var sWave = (sim.sweepPhase % 1 + 1) % 1;
          var sSpan = Math.max(60, fw * 0.28);
          var wX = fx + 20 + sWave * Math.max(20, fw - 40);
          drawSweepSegment(
            clamp(wX - sSpan * 0.5, fx + 12, fx + fw - 12),
            clamp(wX + sSpan * 0.5, fx + 12, fx + fw - 12),
            topRailY,
            1.7 + sMix * 0.9,
            [
              [0, 'rgba(252, 238, 10, 0)'],
              [0.30, 'rgba(252, 238, 10, ' + (0.52 + 0.45 * sMix).toFixed(3) + ')'],
              [0.62, 'rgba(0, 240, 255, ' + (0.52 + 0.45 * sMix).toFixed(3) + ')'],
              [0.88, 'rgba(57, 255, 20, ' + (0.48 + 0.45 * sMix).toFixed(3) + ')'],
              [1, 'rgba(57, 255, 20, 0)'],
            ]
          );

          // Skewed Trigger kinetic speed chevrons along top/bottom rails
          var chevCount = 6;
          for (var ci = 0; ci < chevCount; ci += 1) {
            var cxT = lerp(fx + 54, fx + fw - 54, ci / (chevCount - 1));
            if (Math.abs(cxT - midX) < notchHalfW + 10) continue;
            var dir = cxT < midX ? -1 : 1;
            var waveGlow = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(sim.spinePhase - ci * 0.65));
            ctx.beginPath?.();
            ctx.moveTo?.(cxT - dir * 3.0, topRailY - 2.6);
            ctx.lineTo?.(cxT + dir * 2.2, topRailY);
            ctx.lineTo?.(cxT - dir * 3.0, topRailY + 2.6);
            ctx.lineWidth = 1.2;
            ctx.strokeStyle = ci % 2 === 0
              ? 'rgba(0, 240, 255, ' + (waveGlow * 0.85).toFixed(3) + ')'
              : 'rgba(57, 255, 20, ' + (waveGlow * 0.82).toFixed(3) + ')';
            ctx.stroke?.();
          }

          // Top-center Sandevistan 7-vertebrae glowing spinal implant crest (<= 9px above fy)
          var spineColors = ['252, 238, 10', '252, 238, 10', '0, 240, 255', '0, 240, 255', '0, 240, 255', '57, 255, 20', '57, 255, 20'];
          for (var vi = 0; vi < 7; vi += 1) {
            var vx = midX + (vi - 3) * 10.2;
            var pulseV = 0.5 + 0.5 * Math.sin(sim.spinePhase - Math.abs(vi - 3) * 0.72);
            var vyTop = fy - 8.5 + Math.abs(vi - 3) * 0.7 - pulseV * 0.8;
            var vyBot = fy + 0.8;
            ctx.beginPath?.();
            ctx.moveTo?.(vx - 3.6, vyBot);
            ctx.lineTo?.(vx - 2.2, vyTop);
            ctx.lineTo?.(vx + 3.6, vyTop);
            ctx.lineTo?.(vx + 2.2, vyBot);
            ctx.closePath?.();
            ctx.fillStyle = 'rgba(' + spineColors[vi] + ', ' + (0.44 + 0.52 * pulseV).toFixed(3) + ')';
            ctx.fill?.();
            crestNodes.push({ id: 'sandevistan-vert-' + vi, x: vx, y: vyTop });
          }

          var s1Cfg = { armH: 38, armV: 22, out: 2.6, intensity: intensity, primaryRgb: '252, 238, 10', secondaryRgb: '0, 240, 255', tertiaryRgb: '57, 255, 20' };
          drawSandevistanBracket(ctx, fx, fy, 1, 1, s1Cfg);
          drawSandevistanBracket(ctx, fx, fy + fh, 1, -1, Object.assign({}, s1Cfg, { primaryRgb: '0, 240, 255', secondaryRgb: '57, 255, 20' }));
          drawSandevistanBracket(ctx, fx + fw, fy, -1, 1, Object.assign({}, s1Cfg, { primaryRgb: '57, 255, 20', secondaryRgb: '0, 240, 255' }));
          drawSandevistanBracket(ctx, fx + fw, fy + fh, -1, -1, Object.assign({}, s1Cfg, { primaryRgb: '252, 238, 10', secondaryRgb: '57, 255, 20' }));
        } else if (arch === 'edgerunners-s2-broadcast') {
          // 1C. Edgerunners S2: Camcorder Viewfinder Reticles + ● REC Broadcast Tally & Waveform
          var rWave = (sim.sweepPhase % 1 + 1) % 1;
          var rSpan = Math.max(52, fw * 0.22);
          var rX = fx + 24 + rWave * Math.max(20, fw - 48);
          drawSweepSegment(
            clamp(rX - rSpan * 0.5, fx + 12, fx + fw - 12),
            clamp(rX + rSpan * 0.5, fx + 12, fx + fw - 12),
            topRailY,
            1.5 + sMix * 0.85,
            [
              [0, 'rgba(168, 85, 247, 0)'],
              [0.35, 'rgba(255, 31, 125, ' + (0.48 + 0.46 * sMix).toFixed(3) + ')'],
              [0.70, 'rgba(255, 59, 48, ' + (0.48 + 0.46 * sMix).toFixed(3) + ')'],
              [1, 'rgba(255, 31, 125, 0)'],
            ]
          );

          // Viewfinder ruler ticks along top & bottom optical edges
          for (var ti2 = 0; ti2 < 10; ti2 += 1) {
            var tx2 = lerp(fx + 52, fx + fw - 52, ti2 / 9);
            if (Math.abs(tx2 - midX) < notchHalfW + 8) continue;
            var tall = ti2 % 3 === 0 ? 3.2 : 1.7;
            ctx.beginPath?.();
            ctx.moveTo?.(tx2, topRailY - tall);
            ctx.lineTo?.(tx2, topRailY);
            ctx.moveTo?.(tx2, botRailY);
            ctx.lineTo?.(tx2, botRailY + tall);
            ctx.lineWidth = 1.05;
            ctx.strokeStyle = ti2 % 2 === 0
              ? 'rgba(255, 31, 125, ' + (0.48 + 0.28 * breath).toFixed(3) + ')'
              : 'rgba(168, 85, 247, ' + (0.46 + 0.28 * breath).toFixed(3) + ')';
            ctx.stroke?.();
          }

          // Top-center ● REC Pirate Broadcast Housing (y in [fy-8, fy+1.5])
          var bTop = fy - 8.0;
          var bBot = fy + 1.5;
          ctx.beginPath?.();
          ctx.moveTo?.(midX - 34, bBot);
          ctx.lineTo?.(midX - 34, bTop);
          ctx.lineTo?.(midX + 34, bTop);
          ctx.lineTo?.(midX + 34, bBot);
          ctx.closePath?.();
          ctx.fillStyle = '#0D0514';
          ctx.fill?.();
          ctx.lineWidth = 1.15;
          ctx.strokeStyle = 'rgba(255, 31, 125, ' + (0.70 + intensity * 0.28).toFixed(3) + ')';
          ctx.stroke?.();

          // Softly pulsing Warning Crimson ● REC tally LED
          var tallyPulse = 0.5 + 0.5 * Math.sin(sim.tallyPhase);
          if (isFn(ctx.arc)) {
            ctx.beginPath?.();
            ctx.arc(midX - 23, bTop + 4.7, 2.3, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(255, 59, 48, ' + (0.46 + 0.54 * tallyPulse).toFixed(3) + ')';
            ctx.fill?.();
          }
          crestNodes.push({ id: 'broadcast-rec-led', x: midX - 23, y: bTop + 4.7 + tallyPulse * 0.5 });

          // 5 animated Hot-Magenta / Electric Violet waveform bars inside REC badge
          for (var wi = 0; wi < 5; wi += 1) {
            var wx = midX - 10 + wi * 7.8;
            var wAmp = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(sim.tallyPhase * 1.35 + wi * 1.15));
            var barH = 2.0 + wAmp * 3.8;
            var barY = bTop + 7.2 - barH;
            ctx.beginPath?.();
            ctx.moveTo?.(wx, bTop + 7.2);
            ctx.lineTo?.(wx, barY);
            ctx.lineTo?.(wx + 3.4, barY);
            ctx.lineTo?.(wx + 3.4, bTop + 7.2);
            ctx.closePath?.();
            ctx.fillStyle = wi % 2 === 0
              ? 'rgba(255, 31, 125, ' + (0.65 + 0.32 * wAmp).toFixed(3) + ')'
              : 'rgba(168, 85, 247, ' + (0.65 + 0.32 * wAmp).toFixed(3) + ')';
            ctx.fill?.();
            crestNodes.push({ id: 'broadcast-wave-' + wi, x: wx + 1.7, y: barY });
          }

          var s2Cfg = { armH: 34, armV: 20, out: 2.5, intensity: intensity, primaryRgb: '255, 31, 125', secondaryRgb: '168, 85, 247', tertiaryRgb: '255, 59, 48' };
          drawBroadcastViewfinderBracket(ctx, fx, fy, 1, 1, s2Cfg);
          drawBroadcastViewfinderBracket(ctx, fx, fy + fh, 1, -1, s2Cfg);
          drawBroadcastViewfinderBracket(ctx, fx + fw, fy, -1, 1, s2Cfg);
          drawBroadcastViewfinderBracket(ctx, fx + fw, fy + fh, -1, -1, s2Cfg);
        } else {
          // 1D. phantom-liberty-blackwall: FIA Riveted Armor × Blackwall Crimson Breach Fissures
          var bwWave = (sim.sweepPhase % 1 + 1) % 1;
          var bwSpan = Math.max(58, fw * 0.25);
          var bwX = fx + 22 + bwWave * Math.max(20, fw - 44);
          drawSweepSegment(
            clamp(bwX - bwSpan * 0.5, fx + 12, fx + fw - 12),
            clamp(bwX + bwSpan * 0.5, fx + 12, fx + fw - 12),
            topRailY,
            1.6 + sMix * 0.9,
            [
              [0, 'rgba(255, 23, 68, 0)'],
              [0.35, 'rgba(255, 23, 68, ' + (0.50 + 0.46 * sMix).toFixed(3) + ')'],
              [0.68, 'rgba(245, 158, 11, ' + (0.48 + 0.46 * sMix).toFixed(3) + ')'],
              [1, 'rgba(255, 23, 68, 0)'],
            ]
          );

          // Creeping Blackwall Crimson jagged firewall lattice fissures along top & bottom rails
          var fissureCount = 4;
          for (var fi = 0; fi < fissureCount; fi += 1) {
            var side = fi < 2 ? -1 : 1;
            var idxInSide = fi % 2;
            var fBaseX = midX + side * (notchHalfW + 32 + idxInSide * Math.max(36, fw * 0.16));
            if (fBaseX < fx + 48 || fBaseX > fx + fw - 48) continue;
            var fFlicker = 0.5 + 0.5 * Math.sin(sim.breachPhase + fi * 1.45);
            var fY = fi % 2 === 0 ? topRailY : botRailY;
            var fDir = fi % 2 === 0 ? -1 : 1;
            ctx.beginPath?.();
            ctx.moveTo?.(fBaseX - 8, fY);
            ctx.lineTo?.(fBaseX - 2, fY + fDir * (2.4 + fFlicker * 1.8));
            ctx.lineTo?.(fBaseX + 3, fY - fDir * 0.5);
            ctx.lineTo?.(fBaseX + 9, fY + fDir * (1.8 + fFlicker * 1.6));
            ctx.lineWidth = 1.35;
            ctx.strokeStyle = 'rgba(255, 23, 68, ' + (0.50 + 0.45 * fFlicker).toFixed(3) + ')';
            ctx.stroke?.();
          }

          // Top-center FIA Hexagonal Shield / Blackwall Breach Core (y in [fy-9.0, fy+2.0])
          var hTop = fy - 8.5;
          var hMid = fy - 3.2;
          var hBot = fy + 2.0;
          ctx.beginPath?.();
          ctx.moveTo?.(midX - 28, hBot);
          ctx.lineTo?.(midX - 33, hMid);
          ctx.lineTo?.(midX - 24, hTop);
          ctx.lineTo?.(midX + 24, hTop);
          ctx.lineTo?.(midX + 33, hMid);
          ctx.lineTo?.(midX + 28, hBot);
          ctx.closePath?.();
          ctx.fillStyle = '#140F12';
          ctx.fill?.();
          ctx.lineWidth = 1.25;
          ctx.strokeStyle = 'rgba(245, 158, 11, ' + (0.72 + intensity * 0.26).toFixed(3) + ')';
          ctx.stroke?.();

          // Inner Blackwall Crimson diamond core + Amber flanking tactical nodes
          var corePulse = 0.5 + 0.5 * Math.sin(sim.breachPhase * 1.2);
          ctx.beginPath?.();
          ctx.moveTo?.(midX, hTop + 1.8);
          ctx.lineTo?.(midX + 6.5, hMid);
          ctx.lineTo?.(midX, hBot - 1.5);
          ctx.lineTo?.(midX - 6.5, hMid);
          ctx.closePath?.();
          ctx.fillStyle = 'rgba(255, 23, 68, ' + (0.60 + 0.38 * corePulse).toFixed(3) + ')';
          ctx.fill?.();
          crestNodes.push({ id: 'blackwall-core', x: midX, y: hMid + corePulse * 0.8 });

          for (var ai = -1; ai <= 1; ai += 2) {
            var ax = midX + ai * 15.5;
            ctx.beginPath?.();
            ctx.moveTo?.(ax - 4, hMid - 1.2);
            ctx.lineTo?.(ax + 4, hMid - 1.2);
            ctx.lineTo?.(ax + 4, hMid + 1.2);
            ctx.lineTo?.(ax - 4, hMid + 1.2);
            ctx.closePath?.();
            ctx.fillStyle = 'rgba(245, 158, 11, ' + (0.62 + 0.32 * breath).toFixed(3) + ')';
            ctx.fill?.();
            crestNodes.push({ id: 'fia-node-' + (ai < 0 ? 'l' : 'r'), x: ax, y: hMid });
          }

          var plCfg = { armH: 40, armV: 22, out: 2.8, thick: 2.6, intensity: intensity, primaryRgb: '255, 23, 68', secondaryRgb: '245, 158, 11', steelRgb: '148, 163, 184' };
          drawBlackwallArmorBracket(ctx, fx, fy, 1, 1, plCfg);
          drawBlackwallArmorBracket(ctx, fx, fy + fh, 1, -1, plCfg);
          drawBlackwallArmorBracket(ctx, fx + fw, fy, -1, 1, plCfg);
          drawBlackwallArmorBracket(ctx, fx + fw, fy + fh, -1, -1, plCfg);
        }

        lastMotionSnapshot = {
          frameArch: arch,
          focusMix: sim.focusMix,
          streamMix: sim.streamMix,
          breathPhase: sim.breathPhase,
          sweepPhase: sim.sweepPhase,
          glitchClock: sim.glitchClock,
          spinePhase: sim.spinePhase,
          tallyPhase: sim.tallyPhase,
          breachPhase: sim.breachPhase,
          crestNodes: crestNodes,
        };

        ctx.restore?.();
        ctx.restore?.();
      });
    }

    function stopAnimLoop() {
      if (animRaf && cAF) {
        cAF(animRaf);
      }
      animRaf = 0;
    }

    function stepAnim(ts) {
      animRaf = 0;
      if (disposed || isDestroyed() || !curVisible || doc.hidden || windowBlurred) return;
      var now = typeof ts === 'number' && Number.isFinite(ts) ? ts : nowMs();
      var rm = reducedMotion || isMotionReduced();
      var dtSec = rm ? 0 : clamp((now - (lastFrameAt || now)) * 0.001, 0, 0.05);
      lastFrameAt = now;
      stepCpSimState(sim, dtSec, hudState === 'focus', hudState === 'streaming');
      drawCanvasFrame();
      if (!rm && rAF) {
        animRaf = rAF(stepAnim);
      }
    }

    function ensureAnimRunning() {
      if (disposed || isDestroyed() || !curVisible || doc.hidden || windowBlurred) {
        stopAnimLoop();
        return;
      }
      var rm = reducedMotion || isMotionReduced();
      if (rm) {
        stopAnimLoop();
        stepCpSimState(sim, 0, hudState === 'focus', hudState === 'streaming');
        drawCanvasFrame();
        return;
      }
      if (!animRaf && rAF) {
        lastFrameAt = nowMs();
        animRaf = rAF(stepAnim);
      } else if (!rAF) {
        drawCanvasFrame();
      }
    }

    function updateStateAttr() {
      if (!rootEl) return;
      var focused = isComposerFocused(doc, anchorEl);
      var nextState = streaming ? 'streaming' : focused ? 'focus' : 'idle';
      if (nextState !== hudState) {
        hudState = nextState;
      }
      setAttrIfChanged(rootEl, 'data-hud-state', hudState);
      setAttrIfChanged(rootEl, 'data-frame-arch', currentArch);
    }

    function applyLayout() {
      layoutRaf = 0;
      if (disposed || isDestroyed()) return;
      ensureDom();

      var target = findComposerEl(doc);
      if (target !== anchorEl) {
        if (ro && anchorEl) {
          safe(function () {
            ro.unobserve(anchorEl);
          });
        }
        anchorEl = target;
        if (ro && anchorEl) {
          safe(function () {
            ro.observe(anchorEl);
          });
        }
      }

      if (!anchorEl || isComposerOccluded(doc)) {
        curVisible = false;
        setAttrIfChanged(rootEl, 'data-visible', '0');
        if (rootEl.style) rootEl.style.display = 'none';
        stopAnimLoop();
        return;
      }

      var r = anchorEl.getBoundingClientRect?.();
      if (!r || r.width < 40 || r.height < 24) {
        curVisible = false;
        setAttrIfChanged(rootEl, 'data-visible', '0');
        if (rootEl.style) rootEl.style.display = 'none';
        stopAnimLoop();
        return;
      }

      var rw = Math.round(r.width);
      var rh = Math.round(r.height);
      var rl = Math.round(r.left);
      var rt = Math.round(r.top);
      var boxW = rw + PAD_X * 2;
      var boxH = rh + PAD_TOP + PAD_BOTTOM;
      var dpr = clamp(Number(win?.devicePixelRatio || 1) || 1, 1, 2);
      var sig = rl + ':' + rt + ':' + rw + ':' + rh + ':' + dpr;

      curRect = { left: rl, top: rt, width: rw, height: rh };
      curVisible = true;

      runGuardedMut(function () {
        setAttrIfChanged(rootEl, 'data-visible', '1');
        if (rootEl.style) {
          rootEl.style.display = 'block';
          rootEl.style.left = rl - PAD_X + 'px';
          rootEl.style.top = rt - PAD_TOP + 'px';
          rootEl.style.width = boxW + 'px';
          rootEl.style.height = boxH + 'px';
        }
        if (sig !== lastRectSig) {
          lastRectSig = sig;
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

      drawCanvasFrame();
      ensureAnimRunning();
      if (onStateChange) safe(onStateChange);
    }

    function scheduleLayout() {
      if (disposed || isDestroyed()) return;
      if (layoutRaf) return;
      if (rAF) {
        layoutRaf = rAF(applyLayout);
      } else {
        applyLayout();
      }
    }

    if (win && isFn(win.ResizeObserver)) {
      ro = new win.ResizeObserver(function () {
        scheduleLayout();
      });
    } else if (typeof ResizeObserver === 'function') {
      ro = new ResizeObserver(function () {
        scheduleLayout();
      });
    }

    var onResize = function () { scheduleLayout(); };
    var onScroll = function () { scheduleLayout(); };
    var onFocus = function () {
      updateStateAttr();
      ensureAnimRunning();
    };
    var onVis = function () {
      if (doc.hidden) stopAnimLoop();
      else scheduleLayout();
    };
    var onBlur = function () {
      windowBlurred = true;
      stopAnimLoop();
    };
    var onWinFocus = function () {
      windowBlurred = false;
      scheduleLayout();
    };

    if (win && isFn(win.addEventListener)) {
      win.addEventListener('resize', onResize, { passive: true });
      win.addEventListener('scroll', onScroll, { passive: true, capture: true });
      win.addEventListener('blur', onBlur, { passive: true });
      win.addEventListener('focus', onWinFocus, { passive: true });
    }
    if (doc && isFn(doc.addEventListener)) {
      doc.addEventListener('focusin', onFocus, { passive: true, capture: true });
      doc.addEventListener('focusout', onFocus, { passive: true, capture: true });
      doc.addEventListener('visibilitychange', onVis, { passive: true });
    }

    applyLayout();

    function applyVariantUpdate() {
      var nextArch = resolveFrameArch(frameStyle, frameVariant);
      if (nextArch !== currentArch || !chatOrnamentSprites || chatOrnamentSprites.frameArch !== nextArch) {
        currentArch = nextArch;
        chatOrnamentSprites = buildChatOrnamentDataUris(doc, frameStyle, frameVariant);
        if (chatOrnamentSprites) {
          chatOrnamentsReady = applyChatOrnamentVars(doc, chatOrnamentSprites, runGuardedMut);
        }
      }
      if (rootEl) {
        runGuardedMut(function () {
          setAttrIfChanged(rootEl, 'data-frame-arch', currentArch);
          if (frameVariant) setAttrIfChanged(rootEl, 'data-frame-variant', frameVariant);
          else rootEl.removeAttribute?.('data-frame-variant');
        });
      }
    }

    function sync(next) {
      if (disposed || isDestroyed()) return;
      if (next && typeof next === 'object') {
        if (next.streaming !== undefined) streaming = Boolean(next.streaming);
        if (next.reducedMotion !== undefined) reducedMotion = Boolean(next.reducedMotion);
        if (next.frameStyle !== undefined || next.composerFrameVariant !== undefined) {
          frameStyle = next.frameStyle && typeof next.frameStyle === 'object' ? { ...next.frameStyle } : null;
          frameVariant = typeof next.composerFrameVariant === 'string' ? next.composerFrameVariant : null;
          applyVariantUpdate();
        }
      }
      applyLayout();
    }

    function setState(next) {
      if (disposed || isDestroyed()) return;
      if (next && typeof next === 'object') {
        if (next.streaming !== undefined) streaming = Boolean(next.streaming);
        if (next.reducedMotion !== undefined) reducedMotion = Boolean(next.reducedMotion);
        if (next.frameStyle !== undefined || next.composerFrameVariant !== undefined) {
          frameStyle = next.frameStyle && typeof next.frameStyle === 'object' ? { ...next.frameStyle } : null;
          frameVariant = typeof next.composerFrameVariant === 'string' ? next.composerFrameVariant : null;
          applyVariantUpdate();
        }
      }
      updateStateAttr();
      drawCanvasFrame();
      ensureAnimRunning();
    }

    function advanceTime(ms) {
      if (disposed || isDestroyed()) return;
      var dtSec = clamp((Number(ms) || 0) * 0.001, 0, 120);
      stepCpSimState(sim, dtSec, hudState === 'focus', hudState === 'streaming');
      drawCanvasFrame();
    }

    function getDebugState() {
      return {
        mounted: Boolean(rootEl && rootEl.isConnected),
        visible: curVisible,
        state: hudState,
        streaming: streaming,
        bracketCount: curVisible ? BRACKET_COUNT : 0,
        hudMode: HUD_MODE,
        frameArch: currentArch,
        frameVariant: frameVariant,
        frameStyle: frameStyle ? { ...frameStyle } : null,
        chatOrnamentsReady: chatOrnamentsReady,
        composerFound: Boolean(anchorEl && anchorEl.isConnected),
        rect: curVisible ? { ...curRect } : null,
        canvasSize: canvasEl ? { width: canvasEl.width || 0, height: canvasEl.height || 0 } : { width: 0, height: 0 },
        motionSnapshot: lastMotionSnapshot ? { ...lastMotionSnapshot } : null,
      };
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      stopAnimLoop();
      if (layoutRaf && cAF) {
        cAF(layoutRaf);
      }
      layoutRaf = 0;
      if (ro) {
        safe(function () {
          ro.disconnect();
        });
        ro = null;
      }
      if (win && isFn(win.removeEventListener)) {
        win.removeEventListener('resize', onResize);
        win.removeEventListener('scroll', onScroll, { capture: true });
        win.removeEventListener('blur', onBlur);
        win.removeEventListener('focus', onWinFocus);
      }
      if (doc && isFn(doc.removeEventListener)) {
        doc.removeEventListener('focusin', onFocus, { capture: true });
        doc.removeEventListener('focusout', onFocus, { capture: true });
        doc.removeEventListener('visibilitychange', onVis);
      }
      runGuardedMut(function () {
        if (rootEl) safe(function () { rootEl.remove?.(); });
        var stale = doc.getElementById?.(HUD_ID);
        if (stale) safe(function () { stale.remove?.(); });
      });
      clearChatOrnamentVars(doc, runGuardedMut);
      chatOrnamentsReady = false;
      chatOrnamentSprites = null;
      rootEl = null;
      canvasEl = null;
      ctx = null;
      anchorEl = null;
      curVisible = false;
      lastMotionSnapshot = null;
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
    HUD_ID: HUD_ID,
    HUD_MODE: HUD_MODE,
    PAD_X: PAD_X,
    PAD_TOP: PAD_TOP,
    PAD_BOTTOM: PAD_BOTTOM,
    SAFE_MARGIN: SAFE_MARGIN,
    BRACKET_COUNT: BRACKET_COUNT,
    CHAT_ORNAMENT_PROPS: CHAT_ORNAMENT_PROPS,
    resolveFrameArch: resolveFrameArch,
    buildChatOrnamentDataUris: buildChatOrnamentDataUris,
    clearChatOrnamentVars: clearChatOrnamentVars,
    createCyberpunkHudController: createCyberpunkHudController,
  });
});
