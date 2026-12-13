/*
 * Orca Prism Suite — Flagship Yharnam Gothic Altar Composer Surround (Bloodborne)
 * Dedicated, lightweight, React-safe, pointer-events:none overlay anchored around
 * the Agent composer via ResizeObserver + throttled rAF. Renders a photorealistic
 * dark hammered wrought-iron & aged oxidized cathedral-bronze gothic frame with a
 * recessed Caryll Hunter's Mark crest, two-pass 3D coiling Eldritch Great One
 * tentacles (C2 Centripetal Catmull-Rom tapered organic meshes with mottled skin
 * grain, muscular creases, and sculpted sucker cups), and physically-based dark
 * oxblood seepage & concave-meniscus clinging beads.
 * Mounted ONLY when activeTheme.composerFrame === "yharnam-altar".
 * Licensed under GPL-3.0-only (see LICENSE and NOTICE).
 */
(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module && typeof module.exports === 'object') {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.__orcaPrismComposerAltar = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (G) {
  'use strict';

  var ALTAR_ID = 'orca-prism-composer-altar';
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var PAD_X = 72;
  var PAD_TOP = 38;
  var PAD_BOTTOM = 42;
  var SAFE_MARGIN = 18;
  var SAFE_INSET = SAFE_MARGIN + 3;
  var TENTACLE_COUNT = 6;
  var TENTACLE_SPINE_SAMPLES = 80;
  var BLOOD_DROP_COUNT = 5;
  var TENTACLE_BLOOD_DROP_COUNT = 4;
  var MAX_BOTTOM_BLOOD_SAG = 11.2;
  var COILING_MODE = 'wrapped';

  var CHAT_ORNAMENT_PROPS = [
    '--orca-bb-bubble-orn-tl',
    '--orca-bb-bubble-orn-br',
    '--orca-bb-card-orn-tl',
    '--orca-bb-card-orn-br',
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

  function createBloodSimState(initialFocus, initialStream) {
    var f0 = initialFocus ? 1 : 0;
    var s0 = initialStream ? 1 : 0;
    return {
      initialized: false,
      tSec: 0,
      focusMix: f0,
      streamMix: s0,
      wavePhase: 0,
      pulsePhase: 0,
      glintPhase: 0,
      cupPhase: 0,
      twitchPhase: 0,
      seepagePhase: 0,
      quiverPhase: 0,
      crestGlowPhase: 0,
      cinderSwayPhase: 0,
      rivuletClock: 0,
      bottomDropClock: 0,
      tentacleDropClock: 0,
      dialogDropClock: 0,
      cinderClock: 0,
      emberClock: 0,
      furnacePulsePhase: 0,
      orbitPhase: 0,
      eyeDilationPhase: 0,
      gazeDriftPhase: 0,
      starlightClock: 0,
      sporeClock: 0,
      abyssalWavePhase: 0,
    };
  }

  function stepBloodSimState(sim, dtSec, targetFocus, targetStream) {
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
      var k = expSmoothFactor(step, 2.6);
      sim.focusMix += (fTarget - sim.focusMix) * k;
      sim.streamMix += (sTarget - sim.streamMix) * k;

      var f = sim.focusMix;
      var s = sim.streamMix;
      sim.tSec += step;
      sim.wavePhase += step * blendStateVal(1.45, 1.95, 2.85, f, s);
      sim.pulsePhase += step * blendStateVal(1.35, 2.10, 3.20, f, s);
      sim.glintPhase += step * blendStateVal(2.8, 4.2, 6.5, f, s);
      sim.cupPhase += step * blendStateVal(1.5, 2.3, 3.5, f, s);
      sim.twitchPhase += step * 4.8;
      sim.seepagePhase += step * 2.8;
      sim.quiverPhase += step * blendStateVal(2.6, 2.6, 5.2, f, s);
      sim.crestGlowPhase += step * blendStateVal(2.0, 2.0, 4.2, f, s);
      sim.cinderSwayPhase += step * 1.8;
      sim.rivuletClock += step * blendStateVal(1.0, 1.22, 1.55, f, s);
      sim.bottomDropClock += step * blendStateVal(1.0, 1.18, 1.42, f, s);
      sim.tentacleDropClock += step * blendStateVal(1.0, 1.20, 1.48, f, s);
      sim.dialogDropClock += step * blendStateVal(1.12, 1.12, 1.48, f, s);
      sim.cinderClock += step * blendStateVal(0.80, 0.80, 1.45, f, s);
      sim.emberClock += step * blendStateVal(0.42, 0.62, 0.94, f, s);
      sim.furnacePulsePhase += step * blendStateVal(1.65, 2.35, 3.60, f, s);
      sim.orbitPhase += step * blendStateVal(0.48, 0.76, 1.18, f, s);
      sim.eyeDilationPhase += step * blendStateVal(1.15, 1.85, 2.85, f, s);
      sim.gazeDriftPhase += step * blendStateVal(0.72, 1.10, 1.65, f, s);
      sim.starlightClock += step * blendStateVal(0.46, 0.68, 1.05, f, s);
      sim.sporeClock += step * blendStateVal(0.38, 0.56, 0.88, f, s);
      sim.abyssalWavePhase += step * blendStateVal(1.15, 1.55, 2.25, f, s);
    }
  }

  function resolveSplineTiming(timeOrSim, isFocus, isStream) {
    if (timeOrSim && typeof timeOrSim === 'object') {
      var f = clamp(Number(timeOrSim.focusMix) || 0, 0, 1);
      var s = clamp(Number(timeOrSim.streamMix) || 0, 0, 1);
      return {
        tSec: Number(timeOrSim.tSec) || 0,
        wavePhase: Number(timeOrSim.wavePhase) || 0,
        pulsePhase: Number(timeOrSim.pulsePhase) || 0,
        glintPhase: Number(timeOrSim.glintPhase) || 0,
        cupPhase: Number(timeOrSim.cupPhase) || 0,
        twitchPhase: Number(timeOrSim.twitchPhase) || 0,
        waveAmp: blendStateVal(2.85, 3.85, 5.10, f, s),
        tipCurlNAmp: blendStateVal(1.9, 2.6, 3.8, f, s),
        tipCurlTAmp: blendStateVal(0.85, 1.2, 1.8, f, s),
        pulseAmp: blendStateVal(0.075, 0.09, 0.12, f, s),
        glintAlphaScale: blendStateVal(0.28, 0.33, 0.38, f, s),
        moistAlphaScale: blendStateVal(0.22, 0.25, 0.28, f, s),
        glazeAlpha: blendStateVal(0.16, 0.22, 0.28, f, s),
        reactAmp: blendStateVal(2.2, 2.4, 3.0, f, s),
      };
    }
    var tSec = Number(timeOrSim) || 0;
    var f0 = !isStream && isFocus ? 1 : 0;
    var s0 = isStream ? 1 : 0;
    var waveSpd = blendStateVal(1.45, 1.95, 2.85, f0, s0);
    var pulseSpd = blendStateVal(1.35, 2.10, 3.20, f0, s0);
    return {
      tSec: tSec,
      wavePhase: tSec * waveSpd,
      pulsePhase: tSec * pulseSpd,
      glintPhase: tSec * blendStateVal(2.8, 4.2, 6.5, f0, s0),
      cupPhase: tSec * blendStateVal(1.5, 2.3, 3.5, f0, s0),
      twitchPhase: tSec * 4.8,
      waveAmp: blendStateVal(2.85, 3.85, 5.10, f0, s0),
      tipCurlNAmp: blendStateVal(1.9, 2.6, 3.8, f0, s0),
      tipCurlTAmp: blendStateVal(0.85, 1.2, 1.8, f0, s0),
      pulseAmp: blendStateVal(0.075, 0.09, 0.12, f0, s0),
      glintAlphaScale: blendStateVal(0.28, 0.33, 0.38, f0, s0),
      moistAlphaScale: blendStateVal(0.22, 0.25, 0.28, f0, s0),
      glazeAlpha: blendStateVal(0.16, 0.22, 0.28, f0, s0),
      reactAmp: blendStateVal(2.2, 2.4, 3.0, f0, s0),
    };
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

  function createSvgNode(doc, tag, attrs) {
    var node = isFn(doc.createElementNS) ? doc.createElementNS(SVG_NS, tag) : doc.createElement(tag);
    if (attrs && isFn(node.setAttribute)) {
      for (var k in attrs) {
        if (attrs[k] !== undefined && attrs[k] !== null) {
          node.setAttribute(k, String(attrs[k]));
        }
      }
    }
    return node;
  }

  function setAttrIfChanged(node, key, val) {
    if (!node || !isFn(node.setAttribute)) return;
    var str = String(val);
    if (node.getAttribute?.(key) !== str) node.setAttribute(key, str);
  }

  function makeCornerPath(cx, cy, sx, sy) {
    // Tightly seated forged-iron corner clasp hugging the rounded-rect composer border
    // with zero protruding or detached filigree hooks.
    var claspPlate =
      'M ' + (cx - sx * 3.6) + ' ' + (cy + sy * 18.5) +
      ' L ' + (cx - sx * 4.2) + ' ' + (cy + sy * 5.0) +
      ' Q ' + (cx - sx * 4.2) + ' ' + (cy - sy * 4.2) + ', ' + (cx + sx * 5.0) + ' ' + (cy - sy * 4.2) +
      ' L ' + (cx + sx * 21.5) + ' ' + (cy - sy * 3.6) +
      ' L ' + (cx + sx * 19.0) + ' ' + (cy + sy * 0.8) +
      ' L ' + (cx + sx * 4.5) + ' ' + (cy + sy * 0.8) +
      ' Q ' + (cx + sx * 0.8) + ' ' + (cy + sy * 0.8) + ', ' + (cx + sx * 0.8) + ' ' + (cy + sy * 4.5) +
      ' L ' + (cx + sx * 0.8) + ' ' + (cy + sy * 16.0) +
      ' Z';

    var bevelEdge =
      'M ' + (cx - sx * 3.7) + ' ' + (cy + sy * 17.5) +
      ' L ' + (cx - sx * 4.0) + ' ' + (cy + sy * 4.8) +
      ' Q ' + (cx - sx * 4.0) + ' ' + (cy - sy * 3.9) + ', ' + (cx + sx * 4.8) + ' ' + (cy - sy * 3.9) +
      ' L ' + (cx + sx * 20.8) + ' ' + (cy - sy * 3.4);

    // Subtle recessed tarnished-bronze chamfer inlay seated strictly inside the iron clasp plate
    var filigree =
      'M ' + (cx + sx * 4.5) + ' ' + (cy - sy * 1.6) +
      ' L ' + (cx + sx * 16.5) + ' ' + (cy - sy * 1.4) +
      ' M ' + (cx - sx * 1.6) + ' ' + (cy + sy * 4.5) +
      ' L ' + (cx - sx * 1.4) + ' ' + (cy + sy * 13.8);

    return { claspPlate: claspPlate, bevelEdge: bevelEdge, filigree: filigree };
  }

  function createCinders() {
    var list = [];
    var phi = 0.6180339887498949;
    for (var i = 0; i < 6; i += 1) {
      list.push({
        t: (i * phi) % 1,
        speed: 0.028 + ((i * 5) % 7) * 0.004,
        drift: 2.2 + (i % 3) * 0.7,
        phase: (i * 1.91) % (Math.PI * 2),
        size: 0.75 + (i % 3) * 0.22,
        warm: i % 2 === 0,
      });
    }
    return list;
  }

  function createBloodDrops() {
    // 5 compact concave-meniscus dark-oxblood clinging beads along the underside of the bottom wrought-iron bezel.
    // All sag & micro-detach droplets stay strictly 4px..11.2px below bottom bezel so footer labels remain completely unobstructed.
    return [
      { id: 'D1', xFrac: 0.085, xOff: 0, cycleSec: 5.4, phase: 0.14, minSag: 4.1, maxSag: 10.6, rootHalfW: 3.1, maxRadius: 2.25 },
      { id: 'D2', xFrac: 0.285, xOff: 0, cycleSec: 6.1, phase: 0.46, minSag: 4.6, maxSag: 11.0, rootHalfW: 3.6, maxRadius: 2.55 },
      { id: 'D3', xFrac: 0.495, xOff: 0, cycleSec: 6.6, phase: 0.29, minSag: 4.0, maxSag: 10.4, rootHalfW: 2.9, maxRadius: 2.15 },
      { id: 'D4', xFrac: 0.685, xOff: 0, cycleSec: 5.8, phase: 0.72, minSag: 4.8, maxSag: 11.1, rootHalfW: 3.7, maxRadius: 2.65 },
      { id: 'D5', xFrac: 0.915, xOff: 0, cycleSec: 5.2, phase: 0.56, minSag: 4.2, maxSag: 10.6, rootHalfW: 3.1, maxRadius: 2.25 },
    ];
  }

  function createTentacleBloodDrops() {
    // 4 viscous oxblood beads pooling on outer flank tentacle hanging bends & dripping smoothly outside composer bounds
    return [
      { id: 'TD1', tentacleId: 'L1', uAnchor: 0.46, cycleSec: 4.6, phase: 0.12, fallDist: 14.5, maxRadius: 2.35 },
      { id: 'TD2', tentacleId: 'L2', uAnchor: 0.64, cycleSec: 5.1, phase: 0.58, fallDist: 16.0, maxRadius: 2.10 },
      { id: 'TD3', tentacleId: 'R1', uAnchor: 0.52, cycleSec: 4.8, phase: 0.36, fallDist: 15.0, maxRadius: 2.35 },
      { id: 'TD4', tentacleId: 'R2', uAnchor: 0.30, cycleSec: 5.4, phase: 0.81, fallDist: 16.5, maxRadius: 2.05 },
    ];
  }

  function createTentacleRivulets(tentacles) {
    var list = [];
    for (var i = 0; i < tentacles.length; i += 1) {
      var t = tentacles[i];
      var isMain = t.baseRadius >= 4.5;
      var count = isMain ? 3 : 2;
      for (var j = 0; j < count; j += 1) {
        list.push({
          tentacleId: t.id,
          phase: ((i * 0.31 + j * 0.37) % 1),
          speed: 0.068 + ((i + j * 2) % 4) * 0.014,
          length: isMain ? 0.19 : 0.16,
          sideBias: j % 2 === 0 ? 0.36 : -0.28,
          widthScale: isMain ? 1.0 : 0.82,
        });
      }
    }
    return list;
  }

  function createTentacles() {
    return [
      { id: 'L1', side: -1, role: 'main-left', baseRadius: 5.8, tipRadius: 0.55, phase: 0.35, hasSuckers: true },
      { id: 'L2', side: -1, role: 'vine-left', baseRadius: 3.7, tipRadius: 0.48, phase: 2.15, hasSuckers: true },
      { id: 'L3', side: -1, role: 'bottom-grip-left', baseRadius: 3.2, tipRadius: 0.48, phase: 4.05, hasSuckers: false },
      { id: 'R1', side: 1, role: 'main-right', baseRadius: 5.7, tipRadius: 0.55, phase: 1.25, hasSuckers: true },
      { id: 'R2', side: 1, role: 'vine-right', baseRadius: 3.6, tipRadius: 0.48, phase: 3.35, hasSuckers: true },
      { id: 'R3', side: 1, role: 'bottom-grip-right', baseRadius: 3.1, tipRadius: 0.48, phase: 5.15, hasSuckers: false },
    ];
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

  function buildSkinGrainPattern(doc, targetCtx) {
    if (!doc || !isFn(doc.createElement) || !targetCtx || !isFn(targetCtx.createPattern)) return null;
    return safe(function () {
      var tile = doc.createElement('canvas');
      tile.width = 64;
      tile.height = 64;
      var pCtx = isFn(tile.getContext) ? tile.getContext('2d') : null;
      if (!pCtx) return null;

      var rand = createMulberry32(0x59484e4d);
      pCtx.clearRect?.(0, 0, 64, 64);

      // Mottled bruised obsidian-plum & slate-ash organic patches (tiling seamlessly)
      for (var i = 0; i < 54; i += 1) {
        var px = rand() * 64;
        var py = rand() * 64;
        var rx = 1.4 + rand() * 4.4;
        var ry = 1.0 + rand() * 3.0;
        var tone = rand();
        var col = tone < 0.45
          ? 'rgba(11, 8, 12, ' + (0.16 + rand() * 0.20).toFixed(2) + ')'
          : tone < 0.82
            ? 'rgba(59, 43, 54, ' + (0.14 + rand() * 0.18).toFixed(2) + ')'
            : 'rgba(176, 160, 176, ' + (0.06 + rand() * 0.10).toFixed(2) + ')';
        pCtx.fillStyle = col;
        for (var ox = -64; ox <= 64; ox += 64) {
          for (var oy = -64; oy <= 64; oy += 64) {
            if (px + ox < -6 || px + ox > 70 || py + oy < -6 || py + oy > 70) continue;
            pCtx.beginPath?.();
            pCtx.arc?.(px + ox, py + oy, (rx + ry) * 0.5, 0, Math.PI * 2);
            pCtx.fill?.();
          }
        }
      }

      // Fine organic skin striations & damp micro-pores
      pCtx.lineWidth = 0.65;
      pCtx.lineCap = 'round';
      for (var j = 0; j < 26; j += 1) {
        var sx = rand() * 64;
        var sy = rand() * 64;
        var len = 3 + rand() * 7;
        var ang = (rand() - 0.5) * 0.9;
        pCtx.strokeStyle = rand() > 0.4 ? 'rgba(9, 6, 11, 0.24)' : 'rgba(196, 180, 196, 0.12)';
        pCtx.beginPath?.();
        pCtx.moveTo?.(sx, sy);
        pCtx.lineTo?.(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
        pCtx.stroke?.();
      }

      return targetCtx.createPattern(tile, 'repeat');
    }) || null;
  }

  function clampInsideCanvas(val, lo, hi) {
    return val < lo ? lo : val > hi ? hi : val;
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

  // Centripetal Catmull-Rom spline evaluation (alpha = 0.5) prevents cusps, loops, and overshoot kinks.
  function evalCentripetalCatmullRom(p0, p1, p2, p3, s) {
    var d01 = Math.hypot(p1.x - p0.x, p1.y - p0.y);
    var d12 = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    var d23 = Math.hypot(p3.x - p2.x, p3.y - p2.y);

    var t0 = 0;
    var t1 = t0 + Math.max(1e-3, Math.sqrt(d01));
    var t2 = t1 + Math.max(1e-3, Math.sqrt(d12));
    var t3 = t2 + Math.max(1e-3, Math.sqrt(d23));

    var t = t1 + s * (t2 - t1);

    var a1w0 = (t1 - t) / (t1 - t0);
    var a1w1 = (t - t0) / (t1 - t0);
    var a1x = a1w0 * p0.x + a1w1 * p1.x;
    var a1y = a1w0 * p0.y + a1w1 * p1.y;

    var a2w1 = (t2 - t) / (t2 - t1);
    var a2w2 = (t - t1) / (t2 - t1);
    var a2x = a2w1 * p1.x + a2w2 * p2.x;
    var a2y = a2w1 * p1.y + a2w2 * p2.y;

    var a3w2 = (t3 - t) / (t3 - t2);
    var a3w3 = (t - t2) / (t3 - t2);
    var a3x = a3w2 * p2.x + a3w3 * p3.x;
    var a3y = a3w2 * p2.y + a3w3 * p3.y;

    var b1w0 = (t2 - t) / (t2 - t0);
    var b1w1 = (t - t0) / (t2 - t0);
    var b1x = b1w0 * a1x + b1w1 * a2x;
    var b1y = b1w0 * a1y + b1w1 * a2y;

    var b2w1 = (t3 - t) / (t3 - t1);
    var b2w2 = (t - t1) / (t3 - t1);
    var b2x = b2w1 * a2x + b2w2 * a3x;
    var b2y = b2w1 * a2y + b2w2 * a3y;

    var cw1 = (t2 - t) / (t2 - t1);
    var cw2 = (t - t1) / (t2 - t1);
    return {
      x: cw1 * b1x + cw2 * b2x,
      y: cw1 * b1y + cw2 * b2y,
    };
  }

  function getTentacleBlueprint(t, fx, fy, fw, fh, focusMix) {
    var tight = 0.65 * (typeof focusMix === 'number' ? clamp(focusMix, 0, 1) : (focusMix ? 1 : 0));

    // Every tentacle root (wp[0], z = -1) originates strictly BEHIND the composer box (Pass 1 evenodd exclusion).
    // Every Pass 1 <-> Pass 2 transition (z = 0) occurs smoothly OUTSIDE the composer border in open space
    // along a continuous C2 curve, eliminating ALL chopped-off flat ends and sharp corner kinks.
    // All tentacles hug tightly within 0..10px of the wrought-iron bezel and stay <= 10px below bottom bezel.

    if (t.id === 'L1') {
      return {
        waypoints: [
          { x: fx + 44, y: fy + fh - 7.5, z: -1, amp: 0.05 },
          { x: fx + 23, y: fy + fh + 6.5, z: -0.6, amp: 0.26 },
          { x: fx + 6.0, y: fy + fh + 8.4, z: 0.0, amp: 0.24 },
          { x: fx - 1.5 + tight * 0.3, y: fy + fh - 2.5 - tight * 0.2, z: 1.0, amp: 0.10 },
          { x: fx - 9.2, y: fy + fh * 0.72, z: 0.0, amp: 0.26 },
          { x: fx - 10.4, y: fy + fh * 0.47, z: -0.7, amp: 0.44 },
          { x: fx - 8.2, y: fy + fh * 0.20, z: 0.0, amp: 0.24 },
          { x: fx + 1.2 + tight * 0.25, y: fy + 2.2 + tight * 0.2, z: 1.0, amp: 0.12 },
          { x: fx + 27, y: fy + 0.8 + tight * 0.15, z: 1.0, amp: 0.22 },
          { x: fx + 55, y: fy - 3.6, z: 0.4, amp: 0.50 },
          { x: fx + 78, y: fy - 7.2, z: 0.2, amp: 0.76 },
        ],
      };
    }

    if (t.id === 'L2') {
      return {
        waypoints: [
          { x: fx + 16, y: fy + fh * 0.17, z: -1, amp: 0.06 },
          { x: fx - 10.2, y: fy + fh * 0.31, z: 0.0, amp: 0.34 },
          { x: fx + 0.4 + tight * 0.2, y: fy + fh * 0.49, z: 1.0, amp: 0.12 },
          { x: fx - 10.6, y: fy + fh * 0.67, z: 0.0, amp: 0.36 },
          { x: fx - 13.2, y: fy + fh * 0.84, z: -0.5, amp: 0.58 },
          { x: fx - 5.2, y: fy + fh + 6.6, z: -0.4, amp: 0.72 },
          { x: fx + 12.0, y: fy + fh + 9.2, z: -0.3, amp: 0.88 },
        ],
      };
    }

    if (t.id === 'L3') {
      return {
        waypoints: [
          { x: fx + fw * 0.195, y: fy + fh - 6.5, z: -1, amp: 0.05 },
          { x: fx + fw * 0.235, y: fy + fh + 6.8, z: 0.0, amp: 0.24 },
          { x: fx + fw * 0.278, y: fy + fh - 0.6 - tight * 0.2, z: 1.0, amp: 0.12 },
          { x: fx + fw * 0.32, y: fy + fh + 5.8, z: 0.5, amp: 0.42 },
          { x: fx + fw * 0.365, y: fy + fh + 8.6, z: 0.2, amp: 0.74 },
        ],
      };
    }

    if (t.id === 'R1') {
      // Smooth emergence from behind upper-right composer well clear of border at handoff -> over top-right -> down outer right rim -> over bottom-right corner
      return {
        waypoints: [
          { x: fx + fw - 66, y: fy + 9.5, z: -1, amp: 0.05 },
          { x: fx + fw - 44, y: fy - 8.5, z: 0.0, amp: 0.26 },
          { x: fx + fw - 23, y: fy - 3.0 + tight * 0.2, z: 1.0, amp: 0.16 },
          { x: fx + fw - 7.5, y: fy + 1.5 + tight * 0.2, z: 1.0, amp: 0.12 },
          { x: fx + fw - 0.6 - tight * 0.25, y: fy + 7.5, z: 1.0, amp: 0.12 },
          { x: fx + fw + 9.2, y: fy + fh * 0.33, z: 0.0, amp: 0.26 },
          { x: fx + fw + 10.2, y: fy + fh * 0.55, z: -0.7, amp: 0.44 },
          { x: fx + fw + 8.4, y: fy + fh * 0.77, z: 0.0, amp: 0.26 },
          { x: fx + fw - 1.2 - tight * 0.3, y: fy + fh - 2.4 - tight * 0.2, z: 1.0, amp: 0.10 },
          { x: fx + fw - 18.5, y: fy + fh + 6.4, z: 0.8, amp: 0.40 },
          { x: fx + fw - 42.0, y: fy + fh + 8.8, z: 0.4, amp: 0.74 },
        ],
      };
    }

    if (t.id === 'R2') {
      return {
        waypoints: [
          { x: fx + fw - 16, y: fy + fh * 0.83, z: -1, amp: 0.06 },
          { x: fx + fw + 10.2, y: fy + fh * 0.69, z: 0.0, amp: 0.34 },
          { x: fx + fw - 0.4 - tight * 0.2, y: fy + fh * 0.51, z: 1.0, amp: 0.12 },
          { x: fx + fw + 10.6, y: fy + fh * 0.33, z: 0.0, amp: 0.36 },
          { x: fx + fw + 13.0, y: fy + fh * 0.15, z: -0.5, amp: 0.58 },
          { x: fx + fw + 4.4, y: fy - 6.6, z: -0.4, amp: 0.72 },
          { x: fx + fw - 14.5, y: fy - 9.2, z: -0.3, amp: 0.88 },
        ],
      };
    }

    // R3: Lower-Right Seam Clasper
    return {
      waypoints: [
        { x: fx + fw * 0.785, y: fy + fh - 6.5, z: -1, amp: 0.05 },
        { x: fx + fw * 0.742, y: fy + fh + 6.8, z: 0.0, amp: 0.24 },
        { x: fx + fw * 0.698, y: fy + fh - 0.6 - tight * 0.2, z: 1.0, amp: 0.12 },
        { x: fx + fw * 0.654, y: fy + fh + 5.8, z: 0.5, amp: 0.42 },
        { x: fx + fw * 0.606, y: fy + fh + 8.6, z: 0.2, amp: 0.74 },
      ],
    };
  }

  function buildDynamicSpans(wps, wpK, segs) {
    // Split spine cleanly at z === 0 handoff stations (which always sit outside the composer border).
    // Extend Pass 1 spans by 1 station under the Pass 2 handoff so Pass 2 overlaps seamlessly with 0 seam gap.
    var spans = [];
    var curStart = 0;
    var curPass = wps[0].z < 0 ? 1 : 2;
    for (var i = 1; i < wps.length - 1; i += 1) {
      if (wps[i].z === 0) {
        var nextPass = wps[i + 1].z < 0 ? 1 : 2;
        if (nextPass !== curPass) {
          var splitK = clamp(wpK[i], 1, segs - 1);
          spans.push({
            pass: curPass,
            kStart: curPass === 1 ? Math.max(0, curStart - 1) : curStart,
            kEnd: curPass === 1 ? Math.min(segs, splitK + 1) : splitK,
          });
          curStart = splitK;
          curPass = nextPass;
        }
      }
    }
    spans.push({
      pass: curPass,
      kStart: curPass === 1 ? Math.max(0, curStart - 1) : curStart,
      kEnd: segs,
    });
    return spans;
  }

  function sampleSplineGeometry(wps, spec, boxW, boxH, timeOrSim, isFocus, isStream, safeInset, pointerReact, motionScale) {
    var inset = safeInset !== undefined ? safeInset : SAFE_INSET;
    var mScale = motionScale !== undefined ? motionScale : 1;
    var tm = resolveSplineTiming(timeOrSim, isFocus, isStream);
    var wpCount = wps.length;
    var segs = TENTACLE_SPINE_SAMPLES;

    var minSafeX = inset + 2;
    var maxSafeX = Math.max(minSafeX + 4, boxW - inset - 2);
    var minSafeY = inset + 2;
    var maxSafeY = Math.max(minSafeY + 4, boxH - inset - 2);

    // Extrapolate phantom start/end points for smooth C2 entry/exit tangents
    var pStart = { x: 2 * wps[0].x - wps[1].x, y: 2 * wps[0].y - wps[1].y };
    var pEnd = { x: 2 * wps[wpCount - 1].x - wps[wpCount - 2].x, y: 2 * wps[wpCount - 1].y - wps[wpCount - 2].y };

    var subSteps = 18;
    var denseX = [];
    var denseY = [];
    var denseZ = [];
    var denseAmp = [];
    var denseArc = [0];
    var wpArc = [0];

    var prevPt = { x: wps[0].x, y: wps[0].y };
    denseX.push(prevPt.x);
    denseY.push(prevPt.y);
    denseZ.push(wps[0].z);
    denseAmp.push(wps[0].amp);

    var totalArc = 0;
    for (var i = 0; i < wpCount - 1; i += 1) {
      var p0 = i === 0 ? pStart : wps[i - 1];
      var p1 = wps[i];
      var p2 = wps[i + 1];
      var p3 = i + 2 >= wpCount ? pEnd : wps[i + 2];

      for (var st = 1; st <= subSteps; st += 1) {
        var frac = st / subSteps;
        var pt = evalCentripetalCatmullRom(p0, p1, p2, p3, frac);
        totalArc += Math.hypot(pt.x - prevPt.x, pt.y - prevPt.y);
        denseX.push(pt.x);
        denseY.push(pt.y);
        denseZ.push(lerp(p1.z, p2.z, frac));
        denseAmp.push(lerp(p1.amp, p2.amp, frac));
        denseArc.push(totalArc);
        prevPt = pt;
      }
      wpArc.push(totalArc);
    }

    var safeTotalArc = Math.max(1e-3, totalArc);
    var wpK = wpArc.map(function (a) {
      return Math.round((a / safeTotalArc) * segs);
    });
    var spans = buildDynamicSpans(wps, wpK, segs);

    // Resample densely at uniform arc-length stations
    var rawX = [];
    var rawY = [];
    var rawZ = [];
    var rawAmp = [];
    var dCursor = 0;
    var denseLen = denseArc.length;

    for (var k = 0; k <= segs; k += 1) {
      var targetArc = (k / segs) * safeTotalArc;
      while (dCursor < denseLen - 2 && denseArc[dCursor + 1] < targetArc) {
        dCursor += 1;
      }
      var a0 = denseArc[dCursor];
      var a1 = denseArc[dCursor + 1];
      var aFrac = a1 > a0 ? clamp((targetArc - a0) / (a1 - a0), 0, 1) : 0;
      rawX.push(lerp(denseX[dCursor], denseX[dCursor + 1], aFrac));
      rawY.push(lerp(denseY[dCursor], denseY[dCursor + 1], aFrac));
      rawZ.push(lerp(denseZ[dCursor], denseZ[dCursor + 1], aFrac));
      rawAmp.push(lerp(denseAmp[dCursor], denseAmp[dCursor + 1], aFrac));
    }

    var waveAmp = tm.waveAmp;
    var pulseAmp = tm.pulseAmp;
    var isBottomGrip = Boolean(spec.role && spec.role.indexOf('bottom-grip') === 0);

    var sx = [];
    var sy = [];
    for (var m = 0; m <= segs; m += 1) {
      var uM = m / segs;
      var q0 = m === 0 ? 0 : m - 1;
      var q1 = m === segs ? segs : m + 1;
      var tx = rawX[q1] - rawX[q0];
      var ty = rawY[q1] - rawY[q0];
      var d = Math.hypot(tx, ty) || 1;
      var utx0 = tx / d;
      var uty0 = ty / d;
      var nx = -uty0;
      var ny = utx0;

      // Multi-harmonic traveling sinuous spine wave + breathing curl + tip-whip oscillation
      var ampM = rawAmp[m];
      var primarySway = Math.sin(tm.wavePhase - uM * 6.2 + spec.phase) * waveAmp * ampM;
      var secondaryWave = Math.sin(tm.wavePhase * 1.72 - uM * 10.5 + spec.phase * 1.45) * (waveAmp * 0.42) * ampM;
      var breathingCurl = Math.sin(tm.wavePhase * 0.58 + spec.phase * 0.7) * (waveAmp * 0.28) * Math.pow(uM, 0.75) * ampM;

      var tipU = clamp((uM - 0.60) / 0.40, 0, 1);
      var tipFactor = tipU * tipU * (3 - 2 * tipU);
      var tipCurlN = Math.sin(tm.wavePhase * 1.38 - tipU * 3.4 + spec.phase * 1.9) * tm.tipCurlNAmp * tipFactor * (ampM > 0 ? 1 : 0);
      var tipCurlT = Math.cos(tm.wavePhase * 1.15 - tipU * 2.6 + spec.phase) * tm.tipCurlTAmp * tipFactor * (ampM > 0 ? 1 : 0);

      // Passive pointer proximity coil/twitch response (velocity-continuous, ultra-gentle)
      var reactDisp = 0;
      if (pointerReact && pointerReact.strength > 0.004 && ampM > 0) {
        var du = (uM - pointerReact.uNearest) / 0.30;
        var bell = Math.exp(-du * du);
        var twitch = 0.80 + 0.20 * Math.sin(tm.twitchPhase + spec.phase);
        reactDisp = pointerReact.strength * pointerReact.dirSign * tm.reactAmp * bell * twitch * ampM;
      }

      var dispN = (primarySway + secondaryWave + breathingCurl + tipCurlN + reactDisp) * mScale;
      var dispT = tipCurlT * mScale;

      var dxTotal = nx * dispN + utx0 * dispT;
      var dyTotal = ny * dispN + uty0 * dispT;
      if (isBottomGrip && uM < 0.55 && dyTotal < -1.4) {
        dyTotal = -1.4;
      }

      var px = clampInsideCanvas(rawX[m] + dxTotal, minSafeX, maxSafeX);
      var py = clampInsideCanvas(rawY[m] + dyTotal, minSafeY, maxSafeY);
      sx.push(px);
      sy.push(py);
    }

    var lx = [];
    var ly = [];
    var rx = [];
    var ry = [];
    var coreL_x = [];
    var coreL_y = [];
    var coreR_x = [];
    var coreR_y = [];
    var ridgeL_x = [];
    var ridgeL_y = [];
    var ridgeR_x = [];
    var ridgeR_y = [];
    var specX = [];
    var specY = [];
    var shEdgeX = [];
    var shEdgeY = [];
    var nxArr = [];
    var nyArr = [];
    var txArr = [];
    var tyArr = [];
    var radii = [];
    var curvatures = [];

    for (var s = 0; s <= segs; s += 1) {
      var uS = s / segs;
      var iPrev = s === 0 ? 0 : s - 1;
      var iNext = s === segs ? segs : s + 1;
      var stx = sx[iNext] - sx[iPrev];
      var sty = sy[iNext] - sy[iPrev];
      var sd = Math.hypot(stx, sty) || 1;
      var utx = stx / sd;
      var uty = sty / sd;
      var snx = -uty;
      var sny = utx;
      txArr.push(utx);
      tyArr.push(uty);
      nxArr.push(snx);
      nyArr.push(sny);

      // Estimate signed local curvature (kappa) to guard against concave self-intersection at tight bends
      var kappa = 0;
      if (s > 0 && s < segs) {
        var v1x = sx[s] - sx[s - 1];
        var v1y = sy[s] - sy[s - 1];
        var v2x = sx[s + 1] - sx[s];
        var v2y = sy[s + 1] - sy[s];
        var len1 = Math.hypot(v1x, v1y) || 1;
        var len2 = Math.hypot(v2x, v2y) || 1;
        var cross = (v1x * v2y - v1y * v2x) / (len1 * len2);
        var avgLen = 0.5 * (len1 + len2);
        kappa = cross / Math.max(1, avgLen);
      }
      curvatures.push(kappa);

      // Smooth organic muscular taper + traveling peristaltic swell (±7.5% to ±12%)
      var peristaltic = 1 + mScale * (
        pulseAmp * Math.sin(tm.pulsePhase - uS * 6.8 + spec.phase) +
        0.025 * Math.cos(tm.pulsePhase * 1.45 - uS * 11.2 + spec.phase)
      );
      var tipEase = Math.pow(uS, 1.22);
      var baseTaper = lerp(spec.baseRadius, spec.tipRadius, tipEase);
      var w = clamp(baseTaper * peristaltic, 0.42, spec.baseRadius * 1.15);
      radii.push(w);

      // Limit concave-side radius if curvature is tight so ribbon edges NEVER cross over or pinch
      var wLeft = w;
      var wRight = w;
      if (kappa > 0.015) {
        wLeft = Math.min(w, 0.72 / kappa);
      } else if (kappa < -0.015) {
        wRight = Math.min(w, 0.72 / -kappa);
      }

      var lpx = clampInsideCanvas(sx[s] + snx * wLeft, inset, boxW - inset);
      var lpy = clampInsideCanvas(sy[s] + sny * wLeft, inset, boxH - inset);
      var rpx = clampInsideCanvas(sx[s] - snx * wRight, inset, boxW - inset);
      var rpy = clampInsideCanvas(sy[s] - sny * wRight, inset, boxH - inset);
      lx.push(lpx);
      ly.push(lpy);
      rx.push(rpx);
      ry.push(rpy);

      // Cool moonlit lighting vector (-0.55, -0.85) determines lit dorsal side vs shadowed ventral side
      var lightBias = snx * -0.55 + sny * -0.85;
      var litSign = lightBias >= 0 ? 1 : -1;
      var litW = litSign > 0 ? wLeft : wRight;
      var shadW = litSign > 0 ? wRight : wLeft;

      var litX = sx[s] + snx * litSign * litW;
      var litY = sy[s] + sny * litSign * litW;
      var shX = sx[s] - snx * litSign * shadW;
      var shY = sy[s] - sny * litSign * shadW;

      // 3D cylindrical lit midtone band (biased slightly toward dorsal lit edge)
      var cCenterX = sx[s] + snx * litSign * (litW * 0.16);
      var cCenterY = sy[s] + sny * litSign * (litW * 0.16);
      coreL_x.push(lerp(cCenterX, litX, 0.68));
      coreL_y.push(lerp(cCenterY, litY, 0.68));
      coreR_x.push(lerp(cCenterX, shX, 0.56));
      coreR_y.push(lerp(cCenterY, shY, 0.56));

      // Upper dorsal ridge highlight band
      var rCenterX = sx[s] + snx * litSign * (litW * 0.34);
      var rCenterY = sy[s] + sny * litSign * (litW * 0.34);
      ridgeL_x.push(lerp(rCenterX, litX, 0.48));
      ridgeL_y.push(lerp(rCenterY, litY, 0.48));
      ridgeR_x.push(lerp(rCenterX, shX, 0.24));
      ridgeR_y.push(lerp(rCenterY, shY, 0.24));

      // Gliding moist wet specular ridge & shadowed ventral edge
      var sheenShift = 0.46 + mScale * 0.11 * Math.sin(tm.pulsePhase * 0.85 - uS * 5.2 + spec.phase);
      specX.push(lerp(sx[s], litX, sheenShift));
      specY.push(lerp(sy[s], litY, sheenShift));
      shEdgeX.push(shX);
      shEdgeY.push(shY);
    }

    return {
      spec: spec,
      segs: segs,
      sx: sx,
      sy: sy,
      lx: lx,
      ly: ly,
      rx: rx,
      ry: ry,
      coreL_x: coreL_x,
      coreL_y: coreL_y,
      coreR_x: coreR_x,
      coreR_y: coreR_y,
      ridgeL_x: ridgeL_x,
      ridgeL_y: ridgeL_y,
      ridgeR_x: ridgeR_x,
      ridgeR_y: ridgeR_y,
      specX: specX,
      specY: specY,
      shEdgeX: shEdgeX,
      shEdgeY: shEdgeY,
      nxArr: nxArr,
      nyArr: nyArr,
      txArr: txArr,
      tyArr: tyArr,
      radii: radii,
      curvatures: curvatures,
      zArr: rawZ,
      spans: spans,
      inset: inset,
      tSec: tm.tSec,
      glintPhase: tm.glintPhase,
      cupPhase: tm.cupPhase,
      glintAlphaScale: tm.glintAlphaScale,
      moistAlphaScale: tm.moistAlphaScale,
      glazeAlpha: tm.glazeAlpha,
    };
  }

  function sampleTentacleGeometry(spec, fx, fy, fw, fh, boxW, boxH, tSec, isFocus, isStream, pointerReact) {
    var bp = getTentacleBlueprint(spec, fx, fy, fw, fh, isFocus);
    return sampleSplineGeometry(bp.waypoints, spec, boxW, boxH, tSec, isFocus, isStream, SAFE_INSET, pointerReact, 1);
  }

  function traceRibbonSpan(ctx, ax, ay, bx, by, sx, sy, kStart, kEnd, isTipSpan, segs) {
    ctx.beginPath?.();
    ctx.moveTo?.(ax[kStart], ay[kStart]);
    for (var a = kStart + 1; a <= kEnd; a += 1) {
      ctx.lineTo?.(ax[a], ay[a]);
    }
    if (isTipSpan) {
      ctx.lineTo?.(sx[segs], sy[segs]);
    }
    for (var b = kEnd; b >= kStart; b -= 1) {
      ctx.lineTo?.(bx[b], by[b]);
    }
    ctx.closePath?.();
  }

  var ABYSSAL_TENTACLE_PALETTE = Object.freeze({
    bodyP2: 'rgba(20, 56, 64, 0.98)',
    bodyP1: 'rgba(13, 38, 46, 0.98)',
    coreP2: 'rgba(42, 108, 114, 0.94)',
    coreP1: 'rgba(29, 79, 86, 0.90)',
    ridgeP2: 'rgba(76, 54, 99, 0.82)',
    ridgeP1: 'rgba(58, 42, 78, 0.72)',
    ventralStroke: 'rgba(5, 18, 22, 0.88)',
    glazeRgb: '45, 212, 191',
    creaseDark: 'rgba(7, 22, 26, ',
    creaseLight: 'rgba(153, 246, 228, ',
    moistRgb: '153, 246, 228',
    glintRgb: '245, 196, 81',
    cupOuter: 'rgba(9, 26, 30, 0.86)',
    cupCollar: 'rgba(56, 152, 158, 0.90)',
    cupInner: 'rgba(6, 18, 22, 0.94)',
    cupRimRgb: '245, 196, 81',
  });

  function drawTentacleSpan(ctx, geom, kStart, kEnd, passNum, fx, fy, fw, fh, boxW, boxH, isFocus, isStream, skinPattern, clipRadius, palette) {
    if (kEnd <= kStart) return;
    var pal = palette || null;
    var inset = geom.inset !== undefined ? geom.inset : SAFE_INSET;
    var segs = geom.segs;
    var sx = geom.sx;
    var sy = geom.sy;
    var lx = geom.lx;
    var ly = geom.ly;
    var rx = geom.rx;
    var ry = geom.ry;
    var specX = geom.specX;
    var specY = geom.specY;
    var shEdgeX = geom.shEdgeX;
    var shEdgeY = geom.shEdgeY;
    var radii = geom.radii;
    var spec = geom.spec;
    var isTipSpan = kEnd >= segs;

    // 1. Soft Cast Contact Shadows:
    //    - Pass 1: grounded deep occlusion shadow outside composer
    //    - Pass 2: two-stage soft penumbra + tight umbra cast directly onto the wrought-iron frame beneath the wrap
    ctx.save?.();
    if (passNum === 2 && isFn(ctx.clip) && fw > 0 && fh > 0) {
      ctx.beginPath?.();
      traceRoundedRect(ctx, fx - 5, fy - 5, fw + 10, fh + 10, clipRadius !== undefined ? clipRadius : 16);
      ctx.clip?.();
    }
    var shPasses = passNum === 2
      ? [
          { dx: 1.8, dy: 3.4, scale: 1.38, alpha: 0.38 },
          { dx: 1.1, dy: 2.0, scale: 1.15, alpha: 0.72 },
        ]
      : [
          { dx: spec.side < 0 ? 1.5 : -1.5, dy: 3.1, scale: 1.14, alpha: 0.46 },
        ];

    for (var sp = 0; sp < shPasses.length; sp += 1) {
      var shp = shPasses[sp];
      ctx.fillStyle = 'rgba(4, 2, 7, ' + shp.alpha + ')';
      ctx.beginPath?.();
      for (var s0 = kStart; s0 <= kEnd; s0 += 1) {
        var slx = clampInsideCanvas(sx[s0] + (lx[s0] - sx[s0]) * shp.scale + shp.dx, inset, boxW - inset);
        var sly = clampInsideCanvas(sy[s0] + (ly[s0] - sy[s0]) * shp.scale + shp.dy, inset, boxH - inset);
        if (s0 === kStart) ctx.moveTo?.(slx, sly);
        else ctx.lineTo?.(slx, sly);
      }
      if (isTipSpan) {
        ctx.lineTo?.(
          clampInsideCanvas(sx[segs] + shp.dx, inset, boxW - inset),
          clampInsideCanvas(sy[segs] + shp.dy, inset, boxH - inset)
        );
      }
      for (var s1 = kEnd; s1 >= kStart; s1 -= 1) {
        var srx = clampInsideCanvas(sx[s1] + (rx[s1] - sx[s1]) * shp.scale + shp.dx, inset, boxW - inset);
        var sry = clampInsideCanvas(sy[s1] + (ry[s1] - sy[s1]) * shp.scale + shp.dy, inset, boxH - inset);
        ctx.lineTo?.(srx, sry);
      }
      ctx.closePath?.();
      ctx.fill?.();
    }
    ctx.restore?.();

    // 2. Volumetric Wet Flesh Body
    ctx.fillStyle = pal ? (passNum === 2 ? pal.bodyP2 : pal.bodyP1) : (passNum === 2 ? 'rgba(22, 16, 24, 0.98)' : 'rgba(15, 11, 17, 0.98)');
    traceRibbonSpan(ctx, lx, ly, rx, ry, sx, sy, kStart, kEnd, isTipSpan, segs);
    ctx.fill?.();

    // Cylindrical 3D lit flesh core
    var coreEnd = isTipSpan ? Math.max(kStart, segs - 4) : kEnd;
    if (coreEnd > kStart + 1) {
      ctx.fillStyle = pal ? (passNum === 2 ? pal.coreP2 : pal.coreP1) : (passNum === 2 ? 'rgba(43, 31, 41, 0.94)' : 'rgba(34, 24, 34, 0.90)');
      traceRibbonSpan(ctx, geom.coreL_x, geom.coreL_y, geom.coreR_x, geom.coreR_y, sx, sy, kStart, coreEnd, false, segs);
      ctx.fill?.();
    }

    // Upper dorsal ridge
    var ridgeEnd = isTipSpan ? Math.max(kStart, segs - 7) : kEnd;
    if (ridgeEnd > kStart + 1) {
      ctx.fillStyle = pal ? (passNum === 2 ? pal.ridgeP2 : pal.ridgeP1) : (passNum === 2 ? 'rgba(59, 43, 54, 0.78)' : 'rgba(46, 34, 44, 0.68)');
      traceRibbonSpan(ctx, geom.ridgeL_x, geom.ridgeL_y, geom.ridgeR_x, geom.ridgeR_y, sx, sy, kStart, ridgeEnd, false, segs);
      ctx.fill?.();
    }

    // Pre-baked 64x64 organic mottled skin-grain & micro-wetness pattern composite (zero per-frame allocs)
    if (skinPattern) {
      ctx.save?.();
      ctx.globalAlpha = passNum === 2 ? 0.34 : 0.26;
      ctx.fillStyle = skinPattern;
      traceRibbonSpan(ctx, lx, ly, rx, ry, sx, sy, kStart, kEnd, isTipSpan, segs);
      ctx.fill?.();
      ctx.restore?.();
    }

    // 3. Deep Shadowed Ventral Contour & Subtle Crevice Glaze
    ctx.strokeStyle = pal ? pal.ventralStroke : 'rgba(7, 4, 9, 0.86)';
    ctx.lineWidth = 1.15;
    ctx.lineCap = 'round';
    ctx.beginPath?.();
    ctx.moveTo?.(shEdgeX[kStart], shEdgeY[kStart]);
    for (var c = kStart + 1; c <= kEnd; c += 1) {
      ctx.lineTo?.(shEdgeX[c], shEdgeY[c]);
    }
    ctx.stroke?.();

    // Very subtle crevice glaze
    if (passNum === 2 && kEnd - kStart >= 6) {
      var glazeA = geom.glazeAlpha !== undefined ? geom.glazeAlpha : (isStream ? 0.28 : isFocus ? 0.22 : 0.16);
      ctx.strokeStyle = 'rgba(' + (pal ? pal.glazeRgb : '74, 8, 16') + ', ' + glazeA.toFixed(2) + ')';
      ctx.lineWidth = 1.05;
      for (var gIdx = kStart + 2; gIdx <= kEnd - 2; gIdx += 1) {
        if (Math.abs(geom.zArr[gIdx]) < 0.72) continue;
        var gx0 = lerp(sx[gIdx], shEdgeX[gIdx], 0.52);
        var gy0 = lerp(sy[gIdx], shEdgeY[gIdx], 0.52);
        var gx1 = lerp(sx[gIdx + 1], shEdgeX[gIdx + 1], 0.52);
        var gy1 = lerp(sy[gIdx + 1], shEdgeY[gIdx + 1], 0.52);
        ctx.beginPath?.();
        ctx.moveTo?.(gx0, gy0);
        ctx.lineTo?.(gx1, gy1);
        ctx.stroke?.();
      }
    }

    // 4. Irregular Subtle Curved Transverse Muscular Skin Creases along flexed bends
    var creaseStart = Math.max(2, kStart + 2);
    var creaseEnd = Math.min(segs - 10, kEnd - 1);
    ctx.lineCap = 'round';
    for (var cr = creaseStart; cr <= creaseEnd; cr += 4) {
      var crRad = radii[cr];
      if (crRad < 2.15) continue;
      // Emphasize creases slightly more around curved bends
      var bendBoost = Math.abs(geom.curvatures[cr]) > 0.012 ? 1.0 : ((cr % 8 === 0) ? 0.75 : 0);
      if (bendBoost <= 0) continue;

      var crNx = geom.nxArr[cr];
      var crNy = geom.nyArr[cr];
      var crTx = geom.txArr[cr];
      var crTy = geom.tyArr[cr];
      var spanW = crRad * 0.58;
      var pAx = sx[cr] - crNx * spanW * 0.35;
      var pAy = sy[cr] - crNy * spanW * 0.35;
      var pBx = sx[cr] + crNx * spanW * 0.72;
      var pBy = sy[cr] + crNy * spanW * 0.72;
      var midCx = lerp(pAx, pBx, 0.5) + crTx * (crRad * 0.32);
      var midCy = lerp(pAy, pBy, 0.5) + crTy * (crRad * 0.32);

      ctx.strokeStyle = (pal ? pal.creaseDark : 'rgba(8, 5, 10, ') + (0.42 * bendBoost).toFixed(2) + ')';
      ctx.lineWidth = 0.75;
      ctx.beginPath?.();
      ctx.moveTo?.(pAx, pAy);
      ctx.quadraticCurveTo?.(midCx, midCy, pBx, pBy);
      ctx.stroke?.();

      ctx.strokeStyle = (pal ? pal.creaseLight : 'rgba(176, 160, 176, ') + (0.14 * bendBoost).toFixed(2) + ')';
      ctx.lineWidth = 0.55;
      ctx.beginPath?.();
      ctx.moveTo?.(pAx + crTx * 0.7, pAy + crTy * 0.7);
      ctx.quadraticCurveTo?.(midCx + crTx * 0.7, midCy + crTy * 0.7, pBx + crTx * 0.7, pBy + crTy * 0.7);
      ctx.stroke?.();
    }

    // 5. Moist Ridge Highlight & Broken Razor-Thin Wet Specular Glints
    var moistBase = geom.moistAlphaScale !== undefined ? geom.moistAlphaScale : (isStream ? 0.28 : isFocus ? 0.25 : 0.22);
    var moistAlpha = moistBase * (passNum === 2 ? 1.08 : 0.84);
    ctx.strokeStyle = 'rgba(' + (pal ? pal.moistRgb : '176, 160, 176') + ', ' + moistAlpha.toFixed(2) + ')';
    ctx.lineWidth = 0.95;
    ctx.beginPath?.();
    ctx.moveTo?.(specX[kStart], specY[kStart]);
    for (var spIdx = kStart + 1; spIdx <= kEnd; spIdx += 1) {
      ctx.lineTo?.(specX[spIdx], specY[spIdx]);
    }
    ctx.stroke?.();

    // Broken hairline specular glints gliding organically along wet skin
    var glintBase = geom.glintAlphaScale !== undefined ? geom.glintAlphaScale : (isStream ? 0.38 : isFocus ? 0.33 : 0.28);
    var glintAlpha = glintBase * (passNum === 2 ? 1.08 : 0.82);
    ctx.strokeStyle = 'rgba(' + (pal ? pal.glintRgb : '226, 214, 226') + ', ' + glintAlpha.toFixed(2) + ')';
    ctx.lineWidth = 0.65;
    var glintClock = geom.glintPhase !== undefined
      ? geom.glintPhase
      : (geom.tSec || 0) * (isStream ? 6.5 : isFocus ? 4.2 : 2.8);
    var glintShift = Math.floor(glintClock + spec.phase * 2.0);
    for (var glIdx = kStart; glIdx < kEnd - 1; glIdx += 1) {
      var glintMod = (glIdx + glintShift) % 7;
      if (glintMod > 3 || glIdx / segs > 0.92) continue;
      ctx.beginPath?.();
      ctx.moveTo?.(specX[glIdx], specY[glIdx]);
      ctx.lineTo?.(specX[glIdx + 1], specY[glIdx + 1]);
      ctx.stroke?.();
    }

    // 6. Sculpted 3D Concave Fleshy Sucker Cups strictly along Ventral/Inner Edge of Primary Tendrils
    if (spec.hasSuckers) {
      var cupFirst = Math.max(4, kStart + 2);
      var cupLast = Math.min(segs - 9, kEnd - 2);
      var cupPhaseBase = geom.cupPhase !== undefined
        ? geom.cupPhase
        : (geom.tSec || 0) * (isStream ? 3.5 : isFocus ? 2.3 : 1.5);
      for (var nIdx = cupFirst; nIdx <= cupLast; nIdx += 5) {
        var locR = radii[nIdx];
        if (locR < 1.85) continue;
        var cupBreath = 1 + 0.09 * Math.sin(cupPhaseBase - (nIdx / segs) * 7.2 + spec.phase);
        var cupX = clampInsideCanvas(lerp(sx[nIdx], shEdgeX[nIdx], 0.66), inset + 1, boxW - inset - 1);
        var cupY = clampInsideCanvas(lerp(sy[nIdx], shEdgeY[nIdx], 0.66), inset + 1, boxH - inset - 1);
        var sizeJitter = 0.86 + ((nIdx * 7 + Math.abs(spec.side || 1) * 3 + 11) % 5) * 0.065;
        var cupR = clamp(locR * 0.30 * sizeJitter * cupBreath, 0.65, 1.92);

        // Dark outer socket shadow
        ctx.fillStyle = pal ? pal.cupOuter : 'rgba(11, 8, 12, 0.84)';
        ctx.beginPath?.();
        ctx.arc?.(cupX, cupY, cupR * 1.15, 0, Math.PI * 2);
        ctx.fill?.();

        // Shaded fleshy collar rim
        ctx.fillStyle = pal ? pal.cupCollar : 'rgba(49, 35, 45, 0.86)';
        ctx.beginPath?.();
        ctx.arc?.(cupX, cupY, cupR * 0.94, 0, Math.PI * 2);
        ctx.fill?.();

        // Deep dark recessed concave interior
        ctx.fillStyle = pal ? pal.cupInner : 'rgba(7, 4, 9, 0.94)';
        ctx.beginPath?.();
        ctx.arc?.(cupX + 0.14, cupY + 0.16, cupR * 0.56, 0, Math.PI * 2);
        ctx.fill?.();

        // Subtle moist rim catchlight along upper-left collar arc
        var rimAlpha = (pal ? 0.36 : 0.19) + 0.08 * Math.sin(cupPhaseBase - nIdx * 0.6);
        ctx.strokeStyle = 'rgba(' + (pal ? pal.cupRimRgb : '182, 168, 184') + ', ' + rimAlpha.toFixed(2) + ')';
        ctx.lineWidth = 0.50;
        ctx.beginPath?.();
        ctx.arc?.(cupX, cupY, cupR * 0.78, Math.PI * 0.95, Math.PI * 1.62);
        ctx.stroke?.();
      }
    }
  }

  function paintOxbloodSeepagePatch(ctx, cx, cy, w, h, lobes, intensity, boxW, boxH, safeInset) {
    // Physically-based Beer-Lambert coagulated oxblood pool:
    // feathered translucent edge glaze -> dark arterial wine midtone -> near-black oxblood core -> hairline rose-bone wet glint
    var inset = safeInset !== undefined ? safeInset : SAFE_INSET;
    var rx = w * 0.5;
    var ry = h * 0.5;

    function traceIrregularLobes(scale, offX, offY) {
      var pts = [];
      var count = lobes.length;
      for (var i = 0; i < count; i += 1) {
        var ang = (i / count) * Math.PI * 2;
        var radMod = lobes[i];
        var px = clampInsideCanvas(cx + offX + Math.cos(ang) * rx * scale * radMod, inset, boxW - inset);
        var py = clampInsideCanvas(cy + offY + Math.sin(ang) * ry * scale * radMod, inset, boxH - inset);
        pts.push({ x: px, y: py });
      }
      ctx.beginPath?.();
      var startMidX = 0.5 * (pts[count - 1].x + pts[0].x);
      var startMidY = 0.5 * (pts[count - 1].y + pts[0].y);
      ctx.moveTo?.(startMidX, startMidY);
      for (var j = 0; j < count; j += 1) {
        var cur = pts[j];
        var nxt = pts[(j + 1) % count];
        ctx.quadraticCurveTo?.(cur.x, cur.y, 0.5 * (cur.x + nxt.x), 0.5 * (cur.y + nxt.y));
      }
      ctx.closePath?.();
    }

    // Feathered translucent capillary edge glaze
    ctx.fillStyle = 'rgba(105, 12, 22, ' + clamp(0.38 * intensity, 0.14, 0.44).toFixed(2) + ')';
    traceIrregularLobes(1.18, 0, 0);
    ctx.fill?.();

    // Dark arterial wine midtone (#3c050c)
    ctx.fillStyle = 'rgba(60, 5, 12, ' + clamp(0.84 * intensity, 0.35, 0.92).toFixed(2) + ')';
    traceIrregularLobes(0.92, 0.2, 0.3);
    ctx.fill?.();

    // Near-black coagulated oxblood core (#120204 -> #230307)
    ctx.fillStyle = 'rgba(22, 2, 5, ' + clamp(0.92 * intensity, 0.45, 0.96).toFixed(2) + ')';
    traceIrregularLobes(0.62, 0.3, 0.5);
    ctx.fill?.();

    // Crisp hairline pale rose-bone wet specular glint (0.75px curve, NEVER round white dot)
    ctx.strokeStyle = 'rgba(232, 208, 212, ' + clamp(0.36 * intensity, 0.14, 0.42).toFixed(2) + ')';
    ctx.lineWidth = 0.78;
    ctx.lineCap = 'round';
    ctx.beginPath?.();
    ctx.moveTo?.(
      clampInsideCanvas(cx - rx * 0.42, inset, boxW - inset),
      clampInsideCanvas(cy - ry * 0.22, inset, boxH - inset)
    );
    ctx.quadraticCurveTo?.(
      clampInsideCanvas(cx - rx * 0.05, inset, boxW - inset),
      clampInsideCanvas(cy - ry * 0.48, inset, boxH - inset),
      clampInsideCanvas(cx + rx * 0.30, inset, boxW - inset),
      clampInsideCanvas(cy - ry * 0.20, inset, boxH - inset)
    );
    ctx.stroke?.();
  }

  function paintOxbloodRunnel(ctx, pts, boxW, boxH, intensity, safeInset) {
    if (!pts || pts.length < 3) return;
    var inset = safeInset !== undefined ? safeInset : SAFE_INSET;
    // Ultra-fine irregular dark-oxblood runnel creeping tightly along vertical iron bevel or bezel lip
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.strokeStyle = 'rgba(86, 8, 18, ' + clamp(0.42 * intensity, 0.15, 0.52).toFixed(2) + ')';
    ctx.lineWidth = 1.65;
    ctx.beginPath?.();
    ctx.moveTo?.(
      clampInsideCanvas(pts[0].x, inset, boxW - inset),
      clampInsideCanvas(pts[0].y, inset, boxH - inset)
    );
    for (var i = 1; i < pts.length; i += 1) {
      ctx.lineTo?.(
        clampInsideCanvas(pts[i].x, inset, boxW - inset),
        clampInsideCanvas(pts[i].y, inset, boxH - inset)
      );
    }
    ctx.stroke?.();

    ctx.strokeStyle = 'rgba(30, 3, 6, ' + clamp(0.92 * intensity, 0.45, 0.96).toFixed(2) + ')';
    ctx.lineWidth = 0.95;
    ctx.beginPath?.();
    ctx.moveTo?.(
      clampInsideCanvas(pts[0].x, inset, boxW - inset),
      clampInsideCanvas(pts[0].y, inset, boxH - inset)
    );
    for (var j = 1; j < pts.length; j += 1) {
      ctx.lineTo?.(
        clampInsideCanvas(pts[j].x, inset, boxW - inset),
        clampInsideCanvas(pts[j].y, inset, boxH - inset)
      );
    }
    ctx.stroke?.();

    // Fine wet hairline catchlight on upper runnel edge
    ctx.strokeStyle = 'rgba(232, 208, 212, ' + clamp(0.32 * intensity, 0.12, 0.38).toFixed(2) + ')';
    ctx.lineWidth = 0.65;
    ctx.beginPath?.();
    ctx.moveTo?.(
      clampInsideCanvas(pts[0].x - 0.35, inset, boxW - inset),
      clampInsideCanvas(pts[0].y, inset, boxH - inset)
    );
    ctx.lineTo?.(
      clampInsideCanvas(pts[1].x - 0.35, inset, boxW - inset),
      clampInsideCanvas(pts[1].y, inset, boxH - inset)
    );
    ctx.stroke?.();
  }

  function drawBloodSeepage(ctx, fx, fy, fw, fh, boxW, boxH, timeOrSim, isFocus, isStream) {
    var pulse;
    if (timeOrSim && typeof timeOrSim === 'object') {
      var f = clamp(Number(timeOrSim.focusMix) || 0, 0, 1);
      var s = clamp(Number(timeOrSim.streamMix) || 0, 0, 1);
      pulse = blendStateVal(0.96, 1.04, 1.10, f, s) + blendStateVal(0, 0, 0.08, f, s) * Math.sin(Number(timeOrSim.seepagePhase) || 0);
    } else {
      var tSec = Number(timeOrSim) || 0;
      pulse = isStream ? 1.10 + 0.08 * Math.sin(tSec * 2.8) : isFocus ? 1.04 : 0.96;
    }
    var midX = fx + fw * 0.5;

    // Layer (a): Irregular organic multi-lobed coagulated bloodstains & wet capillary seepage
    // 1. Asymmetric dark oxblood seepage hugging directly beneath the top-center Caryll Hunter's Mark crest
    paintOxbloodSeepagePatch(ctx, midX - 1.4, fy + 4.4, 13.0, 4.2, [0.85, 1.18, 0.78, 1.14, 0.92, 1.06], pulse * 1.02, boxW, boxH);
    paintOxbloodSeepagePatch(ctx, midX + 6.4, fy + 2.6, 8.2, 3.2, [1.12, 0.80, 1.08, 0.88, 1.16, 0.84], pulse * 0.96, boxW, boxH);

    // 2. Corner & mid-rail constriction seepage seams hugging wrought-iron clasps
    paintOxbloodSeepagePatch(ctx, fx + 7.5, fy + fh - 1.5, 14.0, 5.2, [0.85, 1.15, 0.95, 1.1, 0.82, 1.08], pulse, boxW, boxH);
    paintOxbloodSeepagePatch(ctx, fx + 9.0, fy + 1.8, 15.0, 4.8, [1.1, 0.86, 1.08, 0.9, 1.14, 0.84], pulse, boxW, boxH);
    paintOxbloodSeepagePatch(ctx, fx + fw - 9.0, fy + 2.0, 14.5, 4.8, [0.9, 1.12, 0.85, 1.08, 0.92, 1.14], pulse, boxW, boxH);
    paintOxbloodSeepagePatch(ctx, fx + fw - 7.5, fy + fh - 1.5, 14.0, 5.2, [1.08, 0.84, 1.14, 0.9, 1.06, 0.85], pulse, boxW, boxH);
    paintOxbloodSeepagePatch(ctx, fx + 0.6, fy + fh * 0.49, 6.2, 11.5, [0.85, 1.12, 0.92, 1.15, 0.84, 1.04], pulse * 0.94, boxW, boxH);
    paintOxbloodSeepagePatch(ctx, fx + fw - 0.6, fy + fh * 0.52, 6.2, 11.5, [1.1, 0.88, 1.06, 0.85, 1.14, 0.9], pulse * 0.94, boxW, boxH);

    // Layer (b): 3 ultra-fine irregular dark-oxblood runnels creeping tightly along vertical iron bevels & top bezel lip
    paintOxbloodRunnel(ctx, [
      { x: midX - 1.5, y: fy + 4.5 },
      { x: midX - 2.2, y: fy + 7.2 },
      { x: midX - 1.4, y: fy + 9.8 },
    ], boxW, boxH, pulse * 0.95);
    paintOxbloodRunnel(ctx, [
      { x: fx + 0.8, y: fy + fh * 0.24 },
      { x: fx + 1.4, y: fy + fh * 0.30 },
      { x: fx + 0.6, y: fy + fh * 0.36 },
      { x: fx + 1.1, y: fy + fh * 0.41 },
    ], boxW, boxH, pulse * 0.92);
    paintOxbloodRunnel(ctx, [
      { x: fx + fw - 0.8, y: fy + fh * 0.28 },
      { x: fx + fw - 1.5, y: fy + fh * 0.35 },
      { x: fx + fw - 0.7, y: fy + fh * 0.41 },
      { x: fx + fw - 1.2, y: fy + fh * 0.46 },
    ], boxW, boxH, pulse * 0.92);
  }

  function drawMeniscusBloodDrop(ctx, x, anchorY, tipY, rootHalf, waistHalf, waistY, bulbR, bulbY) {
    // 1. Feathered translucent meniscus edge glaze (rgba(105, 12, 22, 0.40))
    ctx.fillStyle = 'rgba(105, 12, 22, 0.40)';
    ctx.beginPath?.();
    ctx.moveTo?.(x - rootHalf * 1.12, anchorY - 0.3);
    ctx.quadraticCurveTo?.(x - waistHalf * 1.16, waistY, x - bulbR * 1.14, bulbY);
    ctx.quadraticCurveTo?.(x, tipY + 0.7, x + bulbR * 1.14, bulbY);
    ctx.quadraticCurveTo?.(x + waistHalf * 1.16, waistY, x + rootHalf * 1.12, anchorY - 0.3);
    ctx.closePath?.();
    ctx.fill?.();

    // 2. Dark arterial wine body (#3c050c) forming concave meniscus neck + clinging bead
    ctx.fillStyle = 'rgba(60, 5, 12, 0.95)';
    ctx.beginPath?.();
    ctx.moveTo?.(x - rootHalf, anchorY);
    ctx.quadraticCurveTo?.(x - waistHalf, waistY, x - bulbR, bulbY);
    ctx.quadraticCurveTo?.(x, tipY, x + bulbR, bulbY);
    ctx.quadraticCurveTo?.(x + waistHalf, waistY, x + rootHalf, anchorY);
    ctx.closePath?.();
    ctx.fill?.();

    // 3. Near-black Beer-Lambert oxblood core (#120204 -> #230307)
    ctx.fillStyle = 'rgba(22, 2, 5, 0.94)';
    ctx.beginPath?.();
    ctx.arc?.(x, bulbY + bulbR * 0.08, bulbR * 0.72, 0, Math.PI * 2);
    ctx.fill?.();

    // 4. Deep crimson thin meniscus refraction rim at bottom curve (#560812)
    ctx.strokeStyle = 'rgba(86, 8, 18, 0.78)';
    ctx.lineWidth = 0.82;
    ctx.lineCap = 'round';
    ctx.beginPath?.();
    ctx.arc?.(x, bulbY + bulbR * 0.08, bulbR * 0.84, Math.PI * 0.16, Math.PI * 0.84);
    ctx.stroke?.();

    // 5. Tiny razor-sharp curved wet specular reflection (pale rose-bone 0.75px, NO round cartoon dot)
    ctx.strokeStyle = 'rgba(232, 208, 212, 0.42)';
    ctx.lineWidth = 0.78;
    ctx.beginPath?.();
    ctx.arc?.(x, bulbY + bulbR * 0.05, Math.max(0.9, bulbR * 0.62), Math.PI * 1.06, Math.PI * 1.48);
    ctx.stroke?.();
  }

  function drawTentacleBloodRivulets(ctx, geom, rivulets, passNum, boxW, boxH, timeOrSim, isFocus, isStream, outPositions) {
    if (!geom || !rivulets || !rivulets.length) return;
    var inset = geom.inset !== undefined ? geom.inset : SAFE_INSET;
    var segs = geom.segs;
    var isSim = Boolean(timeOrSim && typeof timeOrSim === 'object');
    var rivClock;
    var intensity;
    if (isSim) {
      var f = clamp(Number(timeOrSim.focusMix) || 0, 0, 1);
      var s = clamp(Number(timeOrSim.streamMix) || 0, 0, 1);
      rivClock = Number(timeOrSim.rivuletClock) || 0;
      intensity = blendStateVal(0.90, 0.98, 1.08, f, s);
    } else {
      var tSec = Number(timeOrSim) || 0;
      var speedMul = isStream ? 1.55 : isFocus ? 1.22 : 1.0;
      rivClock = tSec * speedMul;
      intensity = isStream ? 1.08 : isFocus ? 0.98 : 0.90;
    }

    for (var r = 0; r < rivulets.length; r += 1) {
      var riv = rivulets[r];
      if (riv.tentacleId && riv.tentacleId !== geom.spec.id) continue;

      var uHead = (riv.phase + rivClock * riv.speed) % 1;
      var uTail = Math.max(0.05, uHead - riv.length);
      if (uHead <= 0.08) continue;

      var hIdx = Math.round(uHead * segs);
      var tIdx = Math.round(uTail * segs);

      for (var sp = 0; sp < geom.spans.length; sp += 1) {
        var span = geom.spans[sp];
        if (span.pass !== passNum) continue;
        var k0 = Math.max(span.kStart, tIdx);
        var k1 = Math.min(span.kEnd, hIdx);
        if (k1 - k0 < 2) continue;

        var ptsX = [];
        var ptsY = [];
        for (var k = k0; k <= k1; k += 1) {
          var rad = geom.radii[k];
          var off = riv.sideBias * rad * 0.42;
          ptsX.push(clampInsideCanvas(geom.sx[k] + geom.nxArr[k] * off, inset + 1, boxW - inset - 1));
          ptsY.push(clampInsideCanvas(geom.sy[k] + geom.nyArr[k] * off, inset + 1, boxH - inset - 1));
        }

        // 1. Feathered Beer-Lambert capillary stain glaze (#4d0811 -> #660a16)
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(92, 10, 20, ' + clamp(0.56 * intensity, 0.24, 0.64).toFixed(2) + ')';
        ctx.lineWidth = 2.30 * riv.widthScale;
        ctx.beginPath?.();
        ctx.moveTo?.(ptsX[0], ptsY[0]);
        for (var i = 1; i < ptsX.length; i += 1) {
          ctx.lineTo?.(ptsX[i], ptsY[i]);
        }
        ctx.stroke?.();

        // 2. Coagulated arterial oxblood core (#140204 -> #2a0408)
        ctx.strokeStyle = 'rgba(24, 2, 6, ' + clamp(0.94 * intensity, 0.58, 0.98).toFixed(2) + ')';
        ctx.lineWidth = 1.22 * riv.widthScale;
        ctx.beginPath?.();
        ctx.moveTo?.(ptsX[0], ptsY[0]);
        for (var j = 1; j < ptsX.length; j += 1) {
          ctx.lineTo?.(ptsX[j], ptsY[j]);
        }
        ctx.stroke?.();

        // 3. Cold paleblood wet specular glint along creeping blood ridge
        var glintStart = Math.max(0, ptsX.length - 4);
        ctx.strokeStyle = 'rgba(226, 196, 204, ' + clamp(0.46 * intensity, 0.18, 0.52).toFixed(2) + ')';
        ctx.lineWidth = 0.68;
        ctx.beginPath?.();
        ctx.moveTo?.(
          clampInsideCanvas(ptsX[glintStart] - 0.35, inset + 1, boxW - inset - 1),
          clampInsideCanvas(ptsY[glintStart] - 0.35, inset + 1, boxH - inset - 1)
        );
        for (var g = glintStart + 1; g < ptsX.length; g += 1) {
          ctx.lineTo?.(
            clampInsideCanvas(ptsX[g] - 0.35, inset + 1, boxW - inset - 1),
            clampInsideCanvas(ptsY[g] - 0.35, inset + 1, boxH - inset - 1)
          );
        }
        ctx.stroke?.();

        // 4. Advancing viscous meniscus bead at leading rivulet tip
        var lastI = ptsX.length - 1;
        var headX = ptsX[lastI];
        var headY = ptsY[lastI];
        var beadR = clamp(geom.radii[k1] * 0.38 * riv.widthScale, 0.95, 2.35);

        ctx.fillStyle = 'rgba(92, 10, 20, 0.70)';
        ctx.beginPath?.();
        ctx.arc?.(headX, headY, beadR * 1.28, 0, Math.PI * 2);
        ctx.fill?.();

        ctx.fillStyle = 'rgba(20, 2, 4, 0.96)';
        ctx.beginPath?.();
        ctx.arc?.(headX, headY, beadR * 0.86, 0, Math.PI * 2);
        ctx.fill?.();

        ctx.strokeStyle = 'rgba(226, 196, 204, 0.48)';
        ctx.lineWidth = 0.62;
        ctx.beginPath?.();
        ctx.arc?.(headX, headY, Math.max(0.7, beadR * 0.62), Math.PI * 1.05, Math.PI * 1.55);
        ctx.stroke?.();

        if (outPositions) {
          outPositions.push({ id: geom.spec.id + ':' + r, x: Number(headX.toFixed(2)), y: Number(headY.toFixed(2)), u: Number(uHead.toFixed(3)) });
        }
      }
    }
  }

  function drawDetachedOxbloodDroplet(ctx, x, anchorY, fallDist, fallFrac, maxR, boxW, boxH, inset) {
    // Stretched viscous oxblood droplet with fine capillary filament at detach, accelerating under gravity & dissolving cleanly
    var alpha = fallFrac < 0.72 ? 0.96 : clamp(1 - (fallFrac - 0.72) / 0.28, 0, 1);
    if (alpha <= 0.03) return null;

    var gravT = fallFrac * fallFrac;
    var dropY = clampInsideCanvas(anchorY + gravT * fallDist, inset + 2, boxH - inset - 2);
    var dropX = clampInsideCanvas(x, inset + 2, boxW - inset - 2);
    var stretch = 1 + 0.42 * fallFrac;
    var rad = maxR * lerp(0.88, 0.58, fallFrac);

    // Fine dark viscous capillary filament before snap (first 40% of fall)
    if (fallFrac < 0.42) {
      var filAlpha = alpha * (1 - fallFrac / 0.42) * 0.78;
      ctx.strokeStyle = 'rgba(60, 5, 12, ' + filAlpha.toFixed(2) + ')';
      ctx.lineWidth = lerp(0.85, 0.45, fallFrac / 0.42);
      ctx.lineCap = 'round';
      ctx.beginPath?.();
      ctx.moveTo?.(dropX, clampInsideCanvas(anchorY, inset + 1, boxH - inset - 1));
      ctx.lineTo?.(dropX, clampInsideCanvas(dropY - rad * 0.6, inset + 1, boxH - inset - 1));
      ctx.stroke?.();
    }

    // Translucent arterial halo (#4d0811)
    ctx.fillStyle = 'rgba(77, 8, 17, ' + (0.55 * alpha).toFixed(2) + ')';
    ctx.beginPath?.();
    ctx.moveTo?.(dropX, clampInsideCanvas(dropY - rad * (1.25 + stretch * 0.45), inset + 1, boxH - inset - 1));
    ctx.quadraticCurveTo?.(
      clampInsideCanvas(dropX + rad * 1.15, inset + 1, boxW - inset - 1),
      dropY,
      dropX,
      clampInsideCanvas(dropY + rad * stretch, inset + 1, boxH - inset - 1)
    );
    ctx.quadraticCurveTo?.(
      clampInsideCanvas(dropX - rad * 1.15, inset + 1, boxW - inset - 1),
      dropY,
      dropX,
      clampInsideCanvas(dropY - rad * (1.25 + stretch * 0.45), inset + 1, boxH - inset - 1)
    );
    ctx.closePath?.();
    ctx.fill?.();

    // Coagulated core (#140204)
    ctx.fillStyle = 'rgba(20, 2, 4, ' + (0.94 * alpha).toFixed(2) + ')';
    ctx.beginPath?.();
    ctx.arc?.(dropX, dropY, Math.max(0.6, rad * 0.78), 0, Math.PI * 2);
    ctx.fill?.();

    // Cold paleblood specular glint
    ctx.strokeStyle = 'rgba(218, 185, 192, ' + (0.45 * alpha).toFixed(2) + ')';
    ctx.lineWidth = 0.65;
    ctx.beginPath?.();
    ctx.arc?.(dropX, dropY, Math.max(0.65, rad * 0.56), Math.PI * 1.06, Math.PI * 1.50);
    ctx.stroke?.();

    return { x: Number(dropX.toFixed(2)), y: Number(dropY.toFixed(2)) };
  }

  function drawBloodDrops(ctx, drops, fx, fy, fw, fh, boxW, boxH, timeOrSim, isFocus, isStream, outPositions) {
    // Layer (c): 5 compact concave-meniscus dark-oxblood clinging beads along underside of bottom wrought-iron bezel.
    // Swell -> stretch neck -> micro-droplet release & dissolve strictly within 4px..11.2px below bottom bezel
    // so "Google 账户" footer line below remains 100% unobstructed.
    var isSim = Boolean(timeOrSim && typeof timeOrSim === 'object');
    var dropClock = isSim
      ? (Number(timeOrSim.bottomDropClock) || 0)
      : (Number(timeOrSim) || 0) * (isStream ? 1.42 : isFocus ? 1.18 : 1.0);
    var quiverPhase = isSim
      ? (Number(timeOrSim.quiverPhase) || 0)
      : (Number(timeOrSim) || 0) * (isStream ? 5.2 : 2.6);
    var anchorY = fy + fh + 0.6;
    var maxAllowedY = Math.min(boxH - SAFE_INSET - 1.5, fy + fh + MAX_BOTTOM_BLOOD_SAG);

    for (var i = 0; i < drops.length; i += 1) {
      var d = drops[i];
      var x = clampInsideCanvas(fx + fw * d.xFrac + d.xOff, SAFE_INSET + 5, boxW - SAFE_INSET - 5);
      var p = (d.phase + dropClock / d.cycleSec) % 1;

      var sagT = 0;
      var rootFactor = 1;
      if (p < 0.54) {
        // Pool & swell meniscus bead
        sagT = smoothstep(p / 0.54) * 0.62;
      } else if (p < 0.78) {
        // Heavy viscous stretch & capillary neck thinning
        sagT = 0.62 + smoothstep((p - 0.54) / 0.24) * 0.34;
        rootFactor = lerp(1.0, 0.84, (p - 0.54) / 0.24);
      } else {
        // Elastic recoil of clinging meniscus after micro-droplet pinches off
        var rec = smoothstep((p - 0.78) / 0.22);
        sagT = lerp(0.76, 0.04, rec);
        rootFactor = lerp(0.84, 1.04, rec);
      }

      var microQuiver = Math.sin(quiverPhase + i * 1.7) * 0.22;
      var sagDepth = lerp(d.minSag, d.maxSag * 0.78, sagT) + microQuiver;
      var tipY = clampInsideCanvas(anchorY + sagDepth, anchorY + 3.8, maxAllowedY);
      var bulbR = lerp(d.maxRadius * 0.62, d.maxRadius * 0.96, sagT);
      var bulbY = tipY - bulbR * 0.92;
      var rootHalf = d.rootHalfW * rootFactor;
      var waistHalf = lerp(bulbR * 0.92, bulbR * 0.42, sagT);
      var waistY = lerp(anchorY, bulbY, 0.44);

      drawMeniscusBloodDrop(ctx, x, anchorY, tipY, rootHalf, waistHalf, waistY, bulbR, bulbY);

      var trackedY = tipY;
      // Detached micro-droplet falling strictly within MAX_BOTTOM_BLOOD_SAG (11.2px)
      if (p >= 0.74 && p < 0.96) {
        var fallFrac = (p - 0.74) / 0.22;
        var availFall = Math.max(1.2, maxAllowedY - tipY);
        var det = drawDetachedOxbloodDroplet(ctx, x, tipY - 0.6, availFall, fallFrac, d.maxRadius * 0.62, boxW, boxH, SAFE_INSET);
        if (det) trackedY = det.y;
      }

      if (outPositions) {
        outPositions.push({ id: d.id, x: Number(x.toFixed(2)), y: Number(trackedY.toFixed(2)), p: Number(p.toFixed(3)) });
      }
    }
  }

  function drawTentacleBloodDrops(ctx, tentacleDrops, geomsById, boxW, boxH, timeOrSim, isFocus, isStream, outPositions) {
    if (!tentacleDrops || !tentacleDrops.length) return;
    var isSim = Boolean(timeOrSim && typeof timeOrSim === 'object');
    var dropClock = isSim
      ? (Number(timeOrSim.tentacleDropClock) || 0)
      : (Number(timeOrSim) || 0) * (isStream ? 1.48 : isFocus ? 1.20 : 1.0);

    for (var i = 0; i < tentacleDrops.length; i += 1) {
      var td = tentacleDrops[i];
      var geom = geomsById[td.tentacleId];
      if (!geom) continue;
      var k = clamp(Math.round(td.uAnchor * geom.segs), 2, geom.segs - 4);
      var ax = clampInsideCanvas(geom.sx[k], SAFE_INSET + 4, boxW - SAFE_INSET - 4);
      var ay = clampInsideCanvas(geom.sy[k] + geom.radii[k] * 0.75, SAFE_INSET + 4, boxH - SAFE_INSET - 4);
      var p = (td.phase + dropClock / td.cycleSec) % 1;

      var swell = p < 0.66 ? smoothstep(p / 0.66) : lerp(1.0, 0.25, smoothstep((p - 0.66) / 0.34));
      var meniscusSag = lerp(2.8, 6.2, swell);
      var tipY = clampInsideCanvas(ay + meniscusSag, ay + 2.2, boxH - SAFE_INSET - 2);
      var bulbR = lerp(td.maxRadius * 0.56, td.maxRadius, swell);
      var bulbY = tipY - bulbR * 0.90;
      var waistY = lerp(ay, bulbY, 0.45);
      drawMeniscusBloodDrop(ctx, ax, ay, tipY, lerp(2.6, 2.0, swell), lerp(bulbR * 0.85, bulbR * 0.42, swell), waistY, bulbR, bulbY);

      var trackY = tipY;
      if (p >= 0.64 && p < 0.96) {
        var fallFrac = (p - 0.64) / 0.32;
        var maxLocalFall = Math.min(td.fallDist, Math.max(2, boxH - SAFE_INSET - 3 - tipY));
        var det = drawDetachedOxbloodDroplet(ctx, ax, tipY - 0.4, maxLocalFall, fallFrac, td.maxRadius * 0.72, boxW, boxH, SAFE_INSET);
        if (det) trackY = det.y;
      }

      if (outPositions) {
        outPositions.push({ id: td.id, x: Number(ax.toFixed(2)), y: Number(trackY.toFixed(2)), p: Number(p.toFixed(3)) });
      }
    }
  }

  function drawWrappedTentaclesPass(ctx, geoms, passNum, fx, fy, fw, fh, boxW, boxH, isFocus, isStream, skinPattern) {
    for (var i = 0; i < geoms.length; i += 1) {
      var g = geoms[i];
      for (var s = 0; s < g.spans.length; s += 1) {
        var sp = g.spans[s];
        if (sp.pass !== passNum) continue;
        drawTentacleSpan(ctx, g, sp.kStart, sp.kEnd, passNum, fx, fy, fw, fh, boxW, boxH, isFocus, isStream, skinPattern);
      }
    }
  }

  function drawCornerClasp(ctx, cx, cy, sx, sy, slim) {
    // Tightly seated forged-iron & oxidized cathedral-bronze corner clasp hugging rounded corner
    var armV = slim ? 16.0 : 20.5;
    var armH = slim ? 19.5 : 25.0;
    var outerOff = slim ? 2.4 : 3.0;
    var innerOff = slim ? 1.2 : 1.5;
    var cornerR = slim ? 8.5 : 13.5;

    // 1. Soft clasp drop shadow onto rim
    ctx.save?.();
    ctx.fillStyle = 'rgba(3, 2, 6, 0.65)';
    ctx.beginPath?.();
    ctx.moveTo?.(cx - sx * (outerOff + 0.6), cy + sy * (armV + 1.0));
    ctx.lineTo?.(cx - sx * (outerOff + 0.6), cy + sy * cornerR);
    ctx.quadraticCurveTo?.(cx - sx * (outerOff + 0.6), cy - sy * (outerOff + 0.6), cx + sx * cornerR, cy - sy * (outerOff + 0.6));
    ctx.lineTo?.(cx + sx * (armH + 1.0), cy - sy * (outerOff + 0.6));
    ctx.lineTo?.(cx + sx * (armH - 1.5), cy + sy * (innerOff + 1.2));
    ctx.lineTo?.(cx + sx * (cornerR * 0.72), cy + sy * (innerOff + 1.2));
    ctx.quadraticCurveTo?.(cx + sx * (innerOff + 1.0), cy + sy * (innerOff + 1.0), cx + sx * (innerOff + 1.0), cy + sy * (cornerR * 0.72));
    ctx.lineTo?.(cx + sx * (innerOff + 1.0), cy + sy * (armV - 1.5));
    ctx.closePath?.();
    ctx.fill?.();

    // 2. Dark hammered wrought-iron bracket body (#18151A -> #2B2629)
    var plateGrad = isFn(ctx.createLinearGradient)
      ? ctx.createLinearGradient(cx - sx * outerOff, cy - sy * outerOff, cx + sx * armH, cy + sy * armV)
      : null;
    if (plateGrad) {
      plateGrad.addColorStop(0, '#2B2629');
      plateGrad.addColorStop(0.55, '#18151A');
      plateGrad.addColorStop(1, '#121014');
      ctx.fillStyle = plateGrad;
    } else {
      ctx.fillStyle = '#1C181E';
    }
    ctx.beginPath?.();
    ctx.moveTo?.(cx - sx * outerOff, cy + sy * armV);
    ctx.lineTo?.(cx - sx * outerOff, cy + sy * (cornerR * 0.85));
    ctx.quadraticCurveTo?.(cx - sx * outerOff, cy - sy * outerOff, cx + sy * (cornerR * 0.85), cy - sy * outerOff);
    ctx.lineTo?.(cx + sx * armH, cy - sy * outerOff);
    ctx.lineTo?.(cx + sx * (armH - 2.2), cy + sy * innerOff);
    ctx.lineTo?.(cx + sx * (cornerR * 0.68), cy + sy * innerOff);
    ctx.quadraticCurveTo?.(cx + sx * innerOff, cy + sy * innerOff, cx + sx * innerOff, cy + sy * (cornerR * 0.68));
    ctx.lineTo?.(cx + sx * innerOff, cy + sy * (armV - 2.2));
    ctx.closePath?.();
    ctx.fill?.();

    // 3. Oxidized cathedral-bronze chamfer border (#745F44 -> #3E3630)
    ctx.strokeStyle = 'rgba(116, 95, 68, 0.88)';
    ctx.lineWidth = slim ? 0.85 : 1.05;
    ctx.stroke?.();

    // 4. Crisp moonlit silver bevel highlight on outer dorsal ridge
    ctx.strokeStyle = 'rgba(210, 218, 230, 0.28)';
    ctx.lineWidth = 0.72;
    ctx.lineCap = 'round';
    ctx.beginPath?.();
    ctx.moveTo?.(cx - sx * (outerOff - 0.35), cy + sy * (armV - 1.5));
    ctx.lineTo?.(cx - sx * (outerOff - 0.35), cy + sy * (cornerR * 0.85));
    ctx.quadraticCurveTo?.(cx - sx * (outerOff - 0.35), cy - sy * (outerOff - 0.35), cx + sx * (cornerR * 0.85), cy - sy * (outerOff - 0.35));
    ctx.lineTo?.(cx + sx * (armH - 1.5), cy - sy * (outerOff - 0.35));
    ctx.stroke?.();

    // 5. Recessed bronze corner rivet
    var rivX = cx - sx * (outerOff * 0.18);
    var rivY = cy - sy * (outerOff * 0.18);
    ctx.fillStyle = '#0D0B0F';
    ctx.beginPath?.();
    ctx.arc?.(rivX, rivY, slim ? 1.5 : 1.85, 0, Math.PI * 2);
    ctx.fill?.();
    ctx.fillStyle = '#8B7355';
    ctx.beginPath?.();
    ctx.arc?.(rivX, rivY, slim ? 0.95 : 1.2, 0, Math.PI * 2);
    ctx.fill?.();
    ctx.restore?.();
  }

  function renderCornerOrnamentDataUri(doc, cfg) {
    return safe(function () {
      var canvas = doc.createElement('canvas');
      var dpr = 2;
      canvas.width = cfg.w * dpr;
      canvas.height = cfg.h * dpr;
      var c = isFn(canvas.getContext) ? canvas.getContext('2d') : null;
      if (!c) return FALLBACK_TRANSPARENT_PNG;

      c.save?.();
      c.setTransform?.(1, 0, 0, 1, 0, 0);
      c.clearRect?.(0, 0, canvas.width, canvas.height);
      c.scale?.(dpr, dpr);

      var pat = buildSkinGrainPattern(doc, c);
      var inset = 1.2;

      var geoms = [];
      for (var i = 0; i < cfg.tentacles.length; i += 1) {
        var td = cfg.tentacles[i];
        geoms.push(
          sampleSplineGeometry(
            td.waypoints,
            {
              id: td.id,
              side: td.side,
              baseRadius: td.baseRadius,
              tipRadius: td.tipRadius,
              phase: td.phase,
              hasSuckers: td.hasSuckers,
            },
            cfg.w,
            cfg.h,
            0.4,
            false,
            false,
            inset
          )
        );
      }

      // Pass 1: Tentacle roots tucked behind the bubble border & oxidized bronze corner clasp
      c.save?.();
      if (isFn(c.clip)) {
        c.beginPath?.();
        c.rect?.(0, 0, cfg.w, cfg.h);
        traceRoundedRect(c, cfg.boxX, cfg.boxY, cfg.boxW, cfg.boxH, cfg.radius);
        c.clip('evenodd');
      }
      for (var p1 = 0; p1 < geoms.length; p1 += 1) {
        var g1 = geoms[p1];
        for (var s1 = 0; s1 < g1.spans.length; s1 += 1) {
          if (g1.spans[s1].pass !== 1) continue;
          drawTentacleSpan(c, g1, g1.spans[s1].kStart, g1.spans[s1].kEnd, 1, cfg.boxX, cfg.boxY, cfg.boxW, cfg.boxH, cfg.w, cfg.h, false, false, pat, cfg.radius);
        }
      }
      c.restore?.();

      // Clasp: Forged-iron & oxidized bronze corner clasp seated on bubble/card corner
      drawCornerClasp(c, cfg.cornerX, cfg.cornerY, cfg.sx, cfg.sy, cfg.slim);

      // Seepage: Beer-Lambert dark oxblood #140204-#4d0811 capillary pooling & fine iron-bevel runnel
      for (var si = 0; si < cfg.seepages.length; si += 1) {
        var sp = cfg.seepages[si];
        paintOxbloodSeepagePatch(c, sp.cx, sp.cy, sp.w, sp.h, sp.lobes, sp.intensity, cfg.w, cfg.h, inset);
      }
      for (var ri = 0; ri < cfg.runnels.length; ri += 1) {
        paintOxbloodRunnel(c, cfg.runnels[ri], cfg.w, cfg.h, 0.96, inset);
      }

      // Pass 2: Over-wrapping wet-flesh Eldritch tentacles with suckers, skin grain & cast shadow
      for (var p2 = 0; p2 < geoms.length; p2 += 1) {
        var g2 = geoms[p2];
        for (var s2 = 0; s2 < g2.spans.length; s2 += 1) {
          if (g2.spans[s2].pass !== 2) continue;
          drawTentacleSpan(c, g2, g2.spans[s2].kStart, g2.spans[s2].kEnd, 2, cfg.boxX, cfg.boxY, cfg.boxW, cfg.boxH, cfg.w, cfg.h, false, false, pat, cfg.radius);
        }
      }

      // Compact <= 8-9px dark-oxblood meniscus clinging beads along underside of bottom clasp/rim
      for (var bi = 0; bi < cfg.beads.length; bi += 1) {
        var b = cfg.beads[bi];
        var tipY = b.anchorY + b.sag;
        var bulbY = tipY - b.bulbR * 0.92;
        var waistY = lerp(b.anchorY, bulbY, 0.44);
        drawMeniscusBloodDrop(c, b.x, b.anchorY, tipY, b.rootHalf, b.bulbR * 0.56, waistY, b.bulbR, bulbY);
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

  function buildChatOrnamentDataUris(doc) {
    if (!doc || !isFn(doc.createElement)) return null;
    // User Bubble Top-Left (88x44 @ 2x, protrudes 10px outside top/left corner, zero text intrusion)
    var bubbleTl = renderCornerOrnamentDataUri(doc, {
      w: 88,
      h: 44,
      boxX: 10,
      boxY: 10,
      boxW: 160,
      boxH: 120,
      radius: 14,
      cornerX: 10,
      cornerY: 10,
      sx: 1,
      sy: 1,
      slim: false,
      tentacles: [
        {
          id: 'BB_BUBBLE_TL_1',
          side: -1,
          baseRadius: 4.1,
          tipRadius: 0.48,
          phase: 0.4,
          hasSuckers: true,
          waypoints: [
            { x: 12.5, y: 34.5, z: -1, amp: 0 },
            { x: 3.4, y: 26.5, z: 0.0, amp: 0 },
            { x: 8.8, y: 11.8, z: 1.0, amp: 0 },
            { x: 16.5, y: 8.2, z: 1.0, amp: 0 },
            { x: 37.5, y: 3.2, z: 0.0, amp: 0 },
            { x: 54.5, y: 9.8, z: 1.0, amp: 0 },
            { x: 74.0, y: 4.2, z: 0.5, amp: 0 },
            { x: 83.8, y: 6.4, z: 0.3, amp: 0 },
          ],
        },
        {
          id: 'BB_BUBBLE_TL_2',
          side: 1,
          baseRadius: 2.35,
          tipRadius: 0.42,
          phase: 1.9,
          hasSuckers: false,
          waypoints: [
            { x: 24.5, y: 12.2, z: -1, amp: 0 },
            { x: 40.5, y: 3.8, z: 0.0, amp: 0 },
            { x: 50.5, y: 9.5, z: 1.0, amp: 0 },
            { x: 61.5, y: 3.4, z: 0.4, amp: 0 },
          ],
        },
      ],
      seepages: [
        { cx: 16.5, cy: 10.6, w: 12.5, h: 4.0, lobes: [0.85, 1.16, 0.82, 1.14, 0.9, 1.08], intensity: 1.02 },
        { cx: 10.2, cy: 18.8, w: 4.2, h: 10.2, lobes: [0.9, 1.12, 0.84, 1.15, 0.88, 1.06], intensity: 0.96 },
        { cx: 28.5, cy: 9.8, w: 9.2, h: 3.4, lobes: [1.12, 0.84, 1.08, 0.9, 1.14, 0.86], intensity: 0.92 },
      ],
      runnels: [
        [
          { x: 9.8, y: 21.0 },
          { x: 10.5, y: 26.5 },
          { x: 9.6, y: 31.8 },
          { x: 10.2, y: 36.2 },
        ],
      ],
      beads: [],
    });

    // User Bubble Bottom-Right (88x44 @ 2x, protrudes 10px outside bottom/right corner + curled whip tip + compact meniscus beads)
    var bubbleBr = renderCornerOrnamentDataUri(doc, {
      w: 88,
      h: 44,
      boxX: -82,
      boxY: -86,
      boxW: 160,
      boxH: 120,
      radius: 14,
      cornerX: 78,
      cornerY: 34,
      sx: -1,
      sy: -1,
      slim: false,
      tentacles: [
        {
          id: 'BB_BUBBLE_BR_1',
          side: 1,
          baseRadius: 4.1,
          tipRadius: 0.48,
          phase: 1.1,
          hasSuckers: true,
          waypoints: [
            { x: 75.5, y: 9.5, z: -1, amp: 0 },
            { x: 84.4, y: 17.5, z: 0.0, amp: 0 },
            { x: 79.0, y: 32.0, z: 1.0, amp: 0 },
            { x: 70.5, y: 35.6, z: 1.0, amp: 0 },
            { x: 48.0, y: 40.4, z: 0.0, amp: 0 },
            { x: 30.5, y: 34.0, z: 1.0, amp: 0 },
            { x: 13.0, y: 39.2, z: 0.5, amp: 0 },
            { x: 5.5, y: 36.2, z: 0.3, amp: 0 },
          ],
        },
        {
          id: 'BB_BUBBLE_BR_2',
          side: -1,
          baseRadius: 2.3,
          tipRadius: 0.42,
          phase: 2.6,
          hasSuckers: false,
          waypoints: [
            { x: 63.0, y: 31.8, z: -1, amp: 0 },
            { x: 45.0, y: 39.6, z: 0.0, amp: 0 },
            { x: 35.5, y: 34.2, z: 1.0, amp: 0 },
            { x: 24.5, y: 40.0, z: 0.4, amp: 0 },
          ],
        },
      ],
      seepages: [
        { cx: 71.5, cy: 33.4, w: 12.5, h: 4.0, lobes: [1.08, 0.84, 1.14, 0.9, 1.06, 0.85], intensity: 1.02 },
        { cx: 77.6, cy: 25.0, w: 4.2, h: 10.0, lobes: [0.88, 1.12, 0.84, 1.14, 0.9, 1.06], intensity: 0.96 },
        { cx: 58.0, cy: 34.0, w: 9.0, h: 3.4, lobes: [0.85, 1.15, 0.92, 1.1, 0.84, 1.06], intensity: 0.92 },
      ],
      runnels: [
        [
          { x: 78.2, y: 14.0 },
          { x: 77.4, y: 19.2 },
          { x: 78.3, y: 24.0 },
        ],
      ],
      beads: [
        { x: 64.5, anchorY: 34.6, sag: 6.4, rootHalf: 2.7, bulbR: 1.85 },
        { x: 38.5, anchorY: 34.4, sag: 7.4, rootHalf: 2.9, bulbR: 2.0 },
      ],
    });

    // Changed-Files Card Top-Left (72x40 @ 2x, slimmer tendril + oxidized bronze clasp)
    var cardTl = renderCornerOrnamentDataUri(doc, {
      w: 72,
      h: 40,
      boxX: 8,
      boxY: 8,
      boxW: 140,
      boxH: 100,
      radius: 8,
      cornerX: 8,
      cornerY: 8,
      sx: 1,
      sy: 1,
      slim: true,
      tentacles: [
        {
          id: 'BB_CARD_TL_1',
          side: -1,
          baseRadius: 3.1,
          tipRadius: 0.44,
          phase: 0.8,
          hasSuckers: true,
          waypoints: [
            { x: 9.8, y: 29.5, z: -1, amp: 0 },
            { x: 2.4, y: 21.5, z: 0.0, amp: 0 },
            { x: 7.2, y: 9.2, z: 1.0, amp: 0 },
            { x: 14.2, y: 6.8, z: 1.0, amp: 0 },
            { x: 32.5, y: 2.6, z: 0.0, amp: 0 },
            { x: 48.0, y: 7.8, z: 1.0, amp: 0 },
            { x: 66.5, y: 3.6, z: 0.4, amp: 0 },
          ],
        },
      ],
      seepages: [
        { cx: 13.8, cy: 8.6, w: 10.2, h: 3.4, lobes: [0.86, 1.14, 0.82, 1.12, 0.9, 1.06], intensity: 0.96 },
        { cx: 8.2, cy: 15.8, w: 3.6, h: 8.6, lobes: [0.9, 1.12, 0.84, 1.14, 0.88, 1.04], intensity: 0.90 },
      ],
      runnels: [
        [
          { x: 7.9, y: 17.5 },
          { x: 8.5, y: 22.0 },
          { x: 7.8, y: 26.2 },
        ],
      ],
      beads: [],
    });

    // Changed-Files Card Bottom-Right (72x40 @ 2x, slimmer coiling tendril + compact meniscus bead)
    var cardBr = renderCornerOrnamentDataUri(doc, {
      w: 72,
      h: 40,
      boxX: -76,
      boxY: -68,
      boxW: 140,
      boxH: 100,
      radius: 8,
      cornerX: 64,
      cornerY: 32,
      sx: -1,
      sy: -1,
      slim: true,
      tentacles: [
        {
          id: 'BB_CARD_BR_1',
          side: 1,
          baseRadius: 3.1,
          tipRadius: 0.44,
          phase: 1.6,
          hasSuckers: true,
          waypoints: [
            { x: 62.2, y: 10.5, z: -1, amp: 0 },
            { x: 69.2, y: 18.5, z: 0.0, amp: 0 },
            { x: 64.5, y: 30.6, z: 1.0, amp: 0 },
            { x: 56.5, y: 32.8, z: 1.0, amp: 0 },
            { x: 37.5, y: 37.0, z: 0.0, amp: 0 },
            { x: 22.0, y: 31.8, z: 1.0, amp: 0 },
            { x: 6.0, y: 35.6, z: 0.4, amp: 0 },
          ],
        },
      ],
      seepages: [
        { cx: 58.2, cy: 31.4, w: 10.2, h: 3.4, lobes: [1.08, 0.85, 1.14, 0.9, 1.06, 0.84], intensity: 0.96 },
        { cx: 63.8, cy: 23.6, w: 3.6, h: 8.6, lobes: [0.88, 1.12, 0.84, 1.14, 0.9, 1.06], intensity: 0.90 },
      ],
      runnels: [
        [
          { x: 64.1, y: 13.5 },
          { x: 63.4, y: 18.0 },
          { x: 64.2, y: 22.2 },
        ],
      ],
      beads: [
        { x: 50.5, anchorY: 32.4, sag: 5.8, rootHalf: 2.5, bulbR: 1.75 },
      ],
    });

    return {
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
      st.setProperty('--orca-bb-bubble-orn-tl', 'url("' + sprites.bubbleTl + '")');
      st.setProperty('--orca-bb-bubble-orn-br', 'url("' + sprites.bubbleBr + '")');
      st.setProperty('--orca-bb-card-orn-tl', 'url("' + sprites.cardTl + '")');
      st.setProperty('--orca-bb-card-orn-br', 'url("' + sprites.cardBr + '")');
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

  function resolveTargetFps(perfMode, motionLvl) {
    if (motionLvl === 'off') return 0;
    if (perfMode === 'eco' || perfMode === 'performance' || motionLvl === 'subtle' || motionLvl === 'low') {
      return 30;
    }
    return 60;
  }

  function resolveBloodFrameArch(frameStyle, frameVariant) {
    var raw =
      (frameStyle && typeof frameStyle.frameArch === 'string' && frameStyle.frameArch.trim()) ||
      (typeof frameVariant === 'string' && frameVariant.trim()) ||
      '';
    if (raw === 'beasts-scourge-frame' || raw === 'beasts-scourge') return 'beasts-scourge-frame';
    if (raw === 'outer-gods-cosmos-frame' || raw === 'outer-gods') return 'outer-gods-cosmos-frame';
    if (raw === 'great-ones-abyssal-frame' || raw === 'great-ones') return 'great-ones-abyssal-frame';
    return 'yharnam-blood-altar';
  }

  function createFactionParticles(seedNum, count, kind) {
    var rand = createMulberry32(seedNum);
    var list = [];
    for (var i = 0; i < count; i += 1) {
      list.push({
        id: kind + '_' + i,
        t: rand(),
        speed: 0.08 + rand() * 0.14,
        phase: rand() * Math.PI * 2,
        size: 0.9 + rand() * 1.35,
        drift: 1.5 + rand() * 3.5,
        side: i % 2 === 0 ? -1 : 1,
        tone: rand(),
      });
    }
    return list;
  }

  function drawStarSparkle(ctx, x, y, r, rot, colorStr, alpha) {
    if (!ctx || alpha <= 0.01 || r <= 0.2) return;
    ctx.save?.();
    ctx.translate?.(x, y);
    ctx.rotate?.(rot);
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.fillStyle = colorStr;
    ctx.beginPath?.();
    ctx.moveTo?.(0, -r * 1.45);
    ctx.quadraticCurveTo?.(r * 0.2, -r * 0.2, r * 1.45, 0);
    ctx.quadraticCurveTo?.(r * 0.2, r * 0.2, 0, r * 1.45);
    ctx.quadraticCurveTo?.(-r * 0.2, r * 0.2, -r * 1.45, 0);
    ctx.quadraticCurveTo?.(-r * 0.2, -r * 0.2, 0, -r * 1.45);
    ctx.closePath?.();
    ctx.fill?.();
    ctx.beginPath?.();
    ctx.arc?.(0, 0, r * 0.42, 0, Math.PI * 2);
    ctx.fill?.();
    ctx.restore?.();
  }

  function drawInsightEye(ctx, cx, cy, rx, ry, irisColor, glowColor, dilateMix, gazeX, gazeY, rimStroke) {
    if (!ctx) return;
    ctx.save?.();
    // Recessed socket shadow
    ctx.fillStyle = 'rgba(4, 3, 10, 0.96)';
    ctx.beginPath?.();
    ctx.ellipse?.(cx, cy, rx + 1.2, ry + 1.0, 0, 0, Math.PI * 2);
    ctx.fill?.();

    // Soft internal sclera glow
    if (isFn(ctx.createRadialGradient)) {
      var eg = ctx.createRadialGradient(cx + gazeX * 0.35, cy + gazeY * 0.35, 0.2, cx, cy, rx * 1.15);
      eg.addColorStop(0, glowColor);
      eg.addColorStop(0.55, irisColor);
      eg.addColorStop(1, 'rgba(6, 5, 16, 0.92)');
      ctx.fillStyle = eg;
    } else {
      ctx.fillStyle = irisColor;
    }
    ctx.beginPath?.();
    ctx.ellipse?.(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill?.();

    // Vertical eldritch slit pupil with organic dilation
    var slitHalfW = clamp(rx * lerp(0.14, 0.30, dilateMix), 0.55, rx * 0.45);
    var slitHalfH = ry * lerp(0.74, 0.88, dilateMix);
    var px = cx + gazeX;
    var py = cy + gazeY;
    ctx.fillStyle = '#040308';
    ctx.beginPath?.();
    ctx.moveTo?.(px, py - slitHalfH);
    ctx.quadraticCurveTo?.(px + slitHalfW * 1.45, py, px, py + slitHalfH);
    ctx.quadraticCurveTo?.(px - slitHalfW * 1.45, py, px, py - slitHalfH);
    ctx.closePath?.();
    ctx.fill?.();

    // Specular pinpoint catchlight
    ctx.fillStyle = 'rgba(248, 250, 255, 0.88)';
    ctx.beginPath?.();
    ctx.arc?.(cx - rx * 0.30, cy - ry * 0.30, Math.max(0.55, rx * 0.17), 0, Math.PI * 2);
    ctx.fill?.();

    // Socket bezel rim
    if (rimStroke) {
      ctx.strokeStyle = rimStroke;
      ctx.lineWidth = 0.95;
      ctx.beginPath?.();
      ctx.ellipse?.(cx, cy, rx + 0.5, ry + 0.4, 0, 0, Math.PI * 2);
      ctx.stroke?.();
    }
    ctx.restore?.();
  }

  function drawBeastCornerClasp(ctx, cx, cy, sx, sy, slim, emberMix, oxbloodIntensity) {
    if (!ctx) return;
    var sc = slim ? 0.72 : 1.0;
    ctx.save?.();
    ctx.translate?.(cx, cy);
    ctx.scale?.(sx * sc, sy * sc);

    // Contact shadow under bone-antler clasp
    ctx.fillStyle = 'rgba(4, 2, 2, 0.76)';
    ctx.beginPath?.();
    ctx.moveTo?.(-7, -7);
    ctx.lineTo?.(22, -6);
    ctx.lineTo?.(16, 2);
    ctx.lineTo?.(4, 4);
    ctx.lineTo?.(2, 14);
    ctx.lineTo?.(-6, 20);
    ctx.closePath?.();
    ctx.fill?.();

    // Curved bleached bone antler tine flaring outward
    var antlerGrad = isFn(ctx.createLinearGradient)
      ? ctx.createLinearGradient(-8, -8, 18, -14)
      : null;
    if (antlerGrad) {
      antlerGrad.addColorStop(0, '#4a3a2d');
      antlerGrad.addColorStop(0.45, '#b8a48a');
      antlerGrad.addColorStop(0.85, '#e2d6c2');
      antlerGrad.addColorStop(1, '#9c8870');
    }
    ctx.fillStyle = antlerGrad || '#b8a48a';
    ctx.beginPath?.();
    ctx.moveTo?.(-4, -3);
    ctx.quadraticCurveTo?.(-11, -11, -17, -14);
    ctx.quadraticCurveTo?.(-9, -6, -6, -1);
    ctx.quadraticCurveTo?.(-12, -3, -15, -7);
    ctx.quadraticCurveTo?.(-9, 1, -4, 3);
    ctx.closePath?.();
    ctx.fill?.();
    ctx.strokeStyle = 'rgba(28, 18, 14, 0.85)';
    ctx.lineWidth = 0.7;
    ctx.stroke?.();

    // Serrated charred-iron hunter-trap bracket plate
    var plateGrad = isFn(ctx.createLinearGradient)
      ? ctx.createLinearGradient(-5, -5, 16, 16)
      : null;
    if (plateGrad) {
      plateGrad.addColorStop(0, '#332825');
      plateGrad.addColorStop(0.5, '#1b1413');
      plateGrad.addColorStop(1, '#090606');
    }
    ctx.fillStyle = plateGrad || '#1e1615';
    ctx.beginPath?.();
    ctx.moveTo?.(-5, -5);
    ctx.lineTo?.(18, -5);
    ctx.lineTo?.(15, -1);
    ctx.lineTo?.(11, -2);
    ctx.lineTo?.(9, 2);
    ctx.lineTo?.(2, 2);
    ctx.lineTo?.(2, 9);
    ctx.lineTo?.(-2, 11);
    ctx.lineTo?.(-1, 15);
    ctx.lineTo?.(-5, 17);
    ctx.closePath?.();
    ctx.fill?.();
    ctx.strokeStyle = 'rgba(184, 166, 142, 0.45)';
    ctx.lineWidth = 0.75;
    ctx.stroke?.();

    // Frayed dark-crimson blood-soaked hunting bandage wrapping corner joint
    ctx.fillStyle = 'rgba(92, 16, 18, 0.94)';
    ctx.beginPath?.();
    ctx.moveTo?.(-4.2, 2.8);
    ctx.lineTo?.(3.2, -4.4);
    ctx.lineTo?.(6.6, -2.0);
    ctx.lineTo?.(-1.8, 6.2);
    ctx.closePath?.();
    ctx.fill?.();
    ctx.strokeStyle = 'rgba(34, 5, 7, 0.90)';
    ctx.lineWidth = 0.65;
    ctx.stroke?.();
    // Second cross-band wrap
    ctx.fillStyle = 'rgba(66, 10, 12, 0.92)';
    ctx.beginPath?.();
    ctx.moveTo?.(-2.4, 5.2);
    ctx.lineTo?.(5.2, -2.4);
    ctx.lineTo?.(7.4, -0.4);
    ctx.lineTo?.(-0.4, 7.2);
    ctx.closePath?.();
    ctx.fill?.();

    // Smoldering ember rivet & blood sheen
    var emA = 0.48 + 0.45 * clamp(emberMix || 0.5, 0, 1);
    ctx.fillStyle = 'rgba(249, 115, 22, ' + emA.toFixed(2) + ')';
    ctx.beginPath?.();
    ctx.arc?.(-0.8, -0.8, 1.45, 0, Math.PI * 2);
    ctx.fill?.();

    // Clinging Beer-Lambert arterial blood bead on bottom/outer fang
    if (oxbloodIntensity > 0) {
      ctx.fillStyle = 'rgba(46, 5, 8, 0.94)';
      ctx.beginPath?.();
      ctx.arc?.(11, -3.2, 1.35, 0, Math.PI * 2);
      ctx.fill?.();
      ctx.fillStyle = 'rgba(220, 180, 175, 0.45)';
      ctx.beginPath?.();
      ctx.arc?.(10.6, -3.6, 0.42, 0, Math.PI * 2);
      ctx.fill?.();
    }

    ctx.restore?.();
  }

  function drawOuterGodCornerRing(ctx, cx, cy, sx, sy, slim, orbitAng, dilateMix, gazeX, gazeY) {
    if (!ctx) return;
    var sc = slim ? 0.74 : 1.0;
    ctx.save?.();
    ctx.translate?.(cx, cy);
    ctx.scale?.(sc, sc);

    var rOuter = 11.2;
    var rInner = 6.8;

    // Grounded indigo eclipse shadow
    ctx.fillStyle = 'rgba(5, 4, 18, 0.78)';
    ctx.beginPath?.();
    ctx.arc?.(0, 0, rOuter + 1.8, 0, Math.PI * 2);
    ctx.fill?.();

    // Outer tarnished astral-silver ring
    var silverG = isFn(ctx.createLinearGradient)
      ? ctx.createLinearGradient(-rOuter, -rOuter, rOuter, rOuter)
      : null;
    if (silverG) {
      silverG.addColorStop(0, '#e2e8f0');
      silverG.addColorStop(0.45, '#94a3b8');
      silverG.addColorStop(0.8, '#334155');
      silverG.addColorStop(1, '#cbd5e1');
    }
    ctx.strokeStyle = silverG || '#94a3b8';
    ctx.lineWidth = 2.1;
    ctx.beginPath?.();
    ctx.arc?.(0, 0, rOuter, 0, Math.PI * 2);
    ctx.stroke?.();

    // Orbiting lunar-eclipse filaments & moon pips
    ctx.save?.();
    ctx.rotate?.(orbitAng * (sx * sy > 0 ? 1 : -1));
    ctx.strokeStyle = 'rgba(165, 180, 252, 0.78)';
    ctx.lineWidth = 1.05;
    ctx.beginPath?.();
    ctx.arc?.(0, 0, rOuter + 2.4, -0.5, 1.35);
    ctx.stroke?.();
    ctx.beginPath?.();
    ctx.arc?.(0, 0, rOuter + 2.4, Math.PI - 0.5, Math.PI + 1.35);
    ctx.stroke?.();
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath?.();
    ctx.arc?.(rOuter + 2.4, 0, 1.35, 0, Math.PI * 2);
    ctx.fill?.();
    ctx.fillStyle = '#67e8f9';
    ctx.beginPath?.();
    ctx.arc?.(-(rOuter + 2.4), 0, 1.1, 0, Math.PI * 2);
    ctx.fill?.();
    ctx.restore?.();

    // Inner clockwork crescent prongs
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.65)';
    ctx.lineWidth = 1.1;
    ctx.beginPath?.();
    ctx.arc?.(0, 0, rInner + 1.5, 0, Math.PI * 2);
    ctx.stroke?.();

    // Recessed silver socket + dilating/gazing pale-silver Insight Eye
    drawInsightEye(
      ctx,
      0,
      0,
      5.4,
      4.1,
      '#818cf8',
      '#e2e8f0',
      dilateMix,
      gazeX,
      gazeY,
      'rgba(226, 232, 240, 0.72)'
    );

    ctx.restore?.();
  }

  function drawGreatOneCornerCrown(ctx, cx, cy, sx, sy, slim, eyePulse, gazeX, gazeY) {
    if (!ctx) return;
    var sc = slim ? 0.74 : 1.0;
    ctx.save?.();
    ctx.translate?.(cx, cy);
    ctx.scale?.(sx * sc, sy * sc);

    // Abyssal shadow behind calcified shell crown
    ctx.fillStyle = 'rgba(3, 10, 12, 0.76)';
    ctx.beginPath?.();
    ctx.arc?.(0, 0, 11.5, 0, Math.PI * 2);
    ctx.fill?.();

    // Calcified pale-ivory sea-chitin nautilus crown ribs
    var ivoryG = isFn(ctx.createLinearGradient)
      ? ctx.createLinearGradient(-10, -10, 12, 12)
      : null;
    if (ivoryG) {
      ivoryG.addColorStop(0, '#efe8d6');
      ivoryG.addColorStop(0.5, '#b8ad94');
      ivoryG.addColorStop(1, '#4a4338');
    }
    ctx.fillStyle = ivoryG || '#d6ceba';
    ctx.beginPath?.();
    ctx.moveTo?.(-7, -7);
    ctx.quadraticCurveTo?.(4, -12, 16, -4);
    ctx.quadraticCurveTo?.(8, 0, 6, 3);
    ctx.quadraticCurveTo?.(2, 8, -4, 15);
    ctx.quadraticCurveTo?.(-12, 4, -7, -7);
    ctx.closePath?.();
    ctx.fill?.();
    ctx.strokeStyle = 'rgba(40, 34, 28, 0.85)';
    ctx.lineWidth = 0.85;
    ctx.stroke?.();

    // Bioluminescent abyssal-teal crevice rim
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.56)';
    ctx.lineWidth = 0.85;
    ctx.beginPath?.();
    ctx.moveTo?.(-3, -6);
    ctx.quadraticCurveTo?.(5, -8, 12, -3);
    ctx.stroke?.();

    // Recessed glowing golden-amber 99-Insight Frenzy Eye
    drawInsightEye(
      ctx,
      0.5,
      0.5,
      4.5,
      3.5,
      '#d97706',
      '#fef08a',
      eyePulse,
      gazeX * 0.5,
      gazeY * 0.5,
      'rgba(245, 196, 81, 0.82)'
    );

    ctx.restore?.();
  }

  function drawBeastsScourgeFrame(ctx, fx, fy, fw, fh, boxW, boxH, sim, fsObj, embers, outSnapshots) {
    var midX = fx + fw * 0.5;
    var midY = fy + fh * 0.5;
    var fMix = sim.focusMix;
    var sMix = sim.streamMix;
    var emberPulse = 0.5 + 0.5 * Math.sin(sim.furnacePulsePhase);
    var emberGlow = clamp(blendStateVal(0.46, 0.72, 0.96, fMix, sMix) * (0.76 + 0.24 * emberPulse), 0.25, 1.0);

    // 1. Evenodd perimeter clip: strictly inside SAFE_MARGIN and zero composer interior occlusion
    ctx.save?.();
    ctx.beginPath?.();
    ctx.rect?.(SAFE_MARGIN, SAFE_MARGIN, boxW - SAFE_MARGIN * 2, boxH - SAFE_MARGIN * 2);
    traceRoundedRect(ctx, fx + 3, fy + 3, Math.max(8, fw - 6), Math.max(8, fh - 6), 12);
    if (isFn(ctx.clip)) ctx.clip('evenodd');

    // Tight perimeter contact shadow (0..5px outside rails)
    ctx.strokeStyle = 'rgba(4, 2, 2, 0.78)';
    ctx.lineWidth = 7.5;
    ctx.beginPath?.();
    traceRoundedRect(ctx, fx - 1, fy - 1, fw + 2, fh + 2, 14.5);
    ctx.stroke?.();

    // Heavy charred blackened-iron hunting chassis
    var ironG = isFn(ctx.createLinearGradient)
      ? ctx.createLinearGradient(fx, fy, fx + fw, fy + fh)
      : null;
    if (ironG) {
      ironG.addColorStop(0, fsObj.ironPrimary || '#261e1c');
      ironG.addColorStop(0.5, fsObj.ironSecondary || '#15100f');
      ironG.addColorStop(1, fsObj.ironDark || '#090606');
    }
    ctx.strokeStyle = ironG || '#1e1615';
    ctx.lineWidth = 4.6;
    ctx.beginPath?.();
    traceRoundedRect(ctx, fx - 0.8, fy - 0.8, fw + 1.6, fh + 1.6, 14.5);
    ctx.stroke?.();

    // Smoldering Old Yharnam ember under-seam & forged bone-iron inner bevel
    ctx.strokeStyle = 'rgba(217, 56, 30, ' + (0.28 + 0.34 * emberGlow).toFixed(3) + ')';
    ctx.lineWidth = 1.15;
    ctx.beginPath?.();
    traceRoundedRect(ctx, fx + 1.2, fy + 1.2, fw - 2.4, fh - 2.4, 13);
    ctx.stroke?.();
    ctx.strokeStyle = 'rgba(184, 166, 142, 0.36)';
    ctx.lineWidth = 0.85;
    ctx.beginPath?.();
    traceRoundedRect(ctx, fx - 2.4, fy - 2.4, fw + 4.8, fh + 4.8, 15.5);
    ctx.stroke?.();

    // Forged hunter-trap notch teeth along top & outer bottom rails (bottom center stays <= 5px!)
    var crestClear = 34;
    ctx.fillStyle = '#2a211e';
    ctx.strokeStyle = 'rgba(184, 166, 142, 0.42)';
    ctx.lineWidth = 0.65;
    for (var tx = fx + 34; tx < fx + fw - 34; tx += 22) {
      if (Math.abs(tx - midX) < crestClear) continue;
      ctx.beginPath?.();
      ctx.moveTo?.(tx - 3.5, fy - 2.2);
      ctx.lineTo?.(tx, fy - 6.2);
      ctx.lineTo?.(tx + 3.5, fy - 2.2);
      ctx.closePath?.();
      ctx.fill?.();
      ctx.stroke?.();
    }
    for (var bx = fx + 32; bx < fx + fw - 32; bx += 26) {
      if (Math.abs(bx - midX) < fw * 0.28) continue; // keep bottom center sleek <= 6px!
      ctx.beginPath?.();
      ctx.moveTo?.(bx - 3.2, fy + fh + 2.2);
      ctx.lineTo?.(bx, fy + fh + 5.8);
      ctx.lineTo?.(bx + 3.2, fy + fh + 2.2);
      ctx.closePath?.();
      ctx.fill?.();
      ctx.stroke?.();
    }

    // Claw-gouged charred-iron flank pilasters with smoldering ember cracks + short hunter chains
    var flankTop = fy + 22;
    var flankBot = fy + fh - 22;
    if (flankBot > flankTop + 12) {
      for (var side = -1; side <= 1; side += 2) {
        var px = side < 0 ? fx - 12.5 : fx + fw + 1.5;
        var pGrad = isFn(ctx.createLinearGradient)
          ? ctx.createLinearGradient(px, flankTop, px + 11, flankBot)
          : null;
        if (pGrad) {
          pGrad.addColorStop(0, '#2a201d');
          pGrad.addColorStop(0.5, '#140e0d');
          pGrad.addColorStop(1, '#261b18');
        }
        ctx.fillStyle = pGrad || '#1c1514';
        ctx.beginPath?.();
        traceRoundedRect(ctx, px, flankTop, 11, flankBot - flankTop, 3);
        ctx.fill?.();
        ctx.strokeStyle = 'rgba(184, 166, 142, 0.36)';
        ctx.lineWidth = 0.8;
        ctx.stroke?.();

        // Jagged glowing Old Yharnam ember cracks inside pilaster
        ctx.strokeStyle = 'rgba(249, 115, 22, ' + (0.55 + 0.42 * emberGlow).toFixed(2) + ')';
        ctx.lineWidth = 1.15;
        ctx.beginPath?.();
        ctx.moveTo?.(px + 2, flankTop + 8);
        ctx.lineTo?.(px + 6.5, flankTop + 15);
        ctx.lineTo?.(px + 3.5, midY);
        ctx.lineTo?.(px + 8.5, flankBot - 14);
        ctx.lineTo?.(px + 4, flankBot - 6);
        ctx.stroke?.();

        // Short riveted dark-iron hunter-chain links gripping outer flank
        var chainX = side < 0 ? fx - 16.5 : fx + fw + 16.5;
        var linkCount = Math.max(3, Math.min(5, Math.floor((flankBot - flankTop) / 14)));
        for (var li = 0; li < linkCount; li += 1) {
          var ly = lerp(flankTop + 8, flankBot - 8, linkCount === 1 ? 0.5 : li / (linkCount - 1));
          ctx.save?.();
          ctx.translate?.(chainX, ly);
          ctx.strokeStyle = '#090606';
          ctx.lineWidth = 3.2;
          ctx.beginPath?.();
          if (li % 2 === 0) ctx.ellipse?.(0, 0, 2.8, 5.2, 0, 0, Math.PI * 2);
          else ctx.ellipse?.(0, 0, 1.5, 4.8, 0, 0, Math.PI * 2);
          ctx.stroke?.();
          ctx.strokeStyle = '#5a4a42';
          ctx.lineWidth = 1.3;
          ctx.stroke?.();
          ctx.restore?.();
        }
      }
    }
    ctx.restore?.();

    // 2. Four Sculpted Bone-Antler & Claw Corner Clasps + Blood-Soaked Bandages
    drawBeastCornerClasp(ctx, fx + 2, fy + 2, 1, 1, false, emberGlow, 1);
    drawBeastCornerClasp(ctx, fx + fw - 2, fy + 2, -1, 1, false, emberGlow, 1);
    drawBeastCornerClasp(ctx, fx + 2, fy + fh - 2, 1, -1, false, emberGlow, 1);
    drawBeastCornerClasp(ctx, fx + fw - 2, fy + fh - 2, -1, -1, false, emberGlow, 1);

    // 3. Top-Center Sculpted Beasthood Antlered Skull Crest (~60px wide at midX, fy - 2)
    ctx.save?.();
    ctx.translate?.(midX, fy - 2);
    // Antlered skull shadow
    ctx.fillStyle = 'rgba(4, 2, 2, 0.82)';
    ctx.beginPath?.();
    ctx.ellipse?.(0, 0, 18, 11, 0, 0, Math.PI * 2);
    ctx.fill?.();

    // Branching dark-bone antlers sweeping left & right (within SAFE_INSET: top <= -14)
    for (var aSide = -1; aSide <= 1; aSide += 2) {
      ctx.save?.();
      ctx.scale?.(aSide, 1);
      ctx.strokeStyle = '#2d221b';
      ctx.lineWidth = 3.4;
      ctx.lineCap = 'round';
      ctx.beginPath?.();
      ctx.moveTo?.(5, -4);
      ctx.quadraticCurveTo?.(16, -9, 27, -14);
      ctx.moveTo?.(14, -9);
      ctx.lineTo?.(19, -15);
      ctx.moveTo?.(21, -11);
      ctx.lineTo?.(28, -9);
      ctx.stroke?.();

      ctx.strokeStyle = '#cfc0a8';
      ctx.lineWidth = 1.7;
      ctx.stroke?.();
      ctx.restore?.();
    }

    // Dark forged-iron shield mount behind skull
    ctx.fillStyle = '#140e0d';
    ctx.strokeStyle = '#7a6a56';
    ctx.lineWidth = 1.1;
    ctx.beginPath?.();
    ctx.moveTo?.(0, -11);
    ctx.lineTo?.(12, -5);
    ctx.lineTo?.(9, 7);
    ctx.lineTo?.(0, 11);
    ctx.lineTo?.(-9, 7);
    ctx.lineTo?.(-12, -5);
    ctx.closePath?.();
    ctx.fill?.();
    ctx.stroke?.();

    // Gaunt wolf-beast skull relief with recessed nasal cleft & bone fangs
    var skullG = isFn(ctx.createLinearGradient)
      ? ctx.createLinearGradient(0, -9, 0, 9)
      : null;
    if (skullG) {
      skullG.addColorStop(0, '#e8dcc8');
      skullG.addColorStop(0.55, '#b8a68e');
      skullG.addColorStop(1, '#5e4f3f');
    }
    ctx.fillStyle = skullG || '#cfc0a8';
    ctx.beginPath?.();
    ctx.moveTo?.(0, -8.8);
    ctx.lineTo?.(7.8, -3.4);
    ctx.lineTo?.(5.4, 2.8);
    ctx.lineTo?.(3.4, 8.6);
    ctx.lineTo?.(1.5, 6.6);
    ctx.lineTo?.(0, 9.4);
    ctx.lineTo?.(-1.5, 6.6);
    ctx.lineTo?.(-3.4, 8.6);
    ctx.lineTo?.(-5.4, 2.8);
    ctx.lineTo?.(-7.8, -3.4);
    ctx.closePath?.();
    ctx.fill?.();
    ctx.strokeStyle = '#241a14';
    ctx.lineWidth = 0.85;
    ctx.stroke?.();

    // Recessed nasal cavity & brow furrow
    ctx.fillStyle = '#18100d';
    ctx.beginPath?.();
    ctx.moveTo?.(0, 1.4);
    ctx.lineTo?.(1.5, 4.4);
    ctx.lineTo?.(0, 5.2);
    ctx.lineTo?.(-1.5, 4.4);
    ctx.closePath?.();
    ctx.fill?.();
    ctx.strokeStyle = 'rgba(42, 28, 22, 0.72)';
    ctx.lineWidth = 0.7;
    ctx.beginPath?.();
    ctx.moveTo?.(-4.8, -4.4);
    ctx.lineTo?.(0, -2.2);
    ctx.lineTo?.(4.8, -4.4);
    ctx.stroke?.();

    // Smoldering Blood-Moon crimson eyes inside skull sockets
    ctx.fillStyle = 'rgba(217, 56, 30, ' + (0.65 + 0.35 * emberGlow).toFixed(2) + ')';
    ctx.beginPath?.();
    ctx.ellipse?.(-3.0, -1.2, 1.8, 1.1, -0.25, 0, Math.PI * 2);
    ctx.ellipse?.(3.0, -1.2, 1.8, 1.1, 0.25, 0, Math.PI * 2);
    ctx.fill?.();
    ctx.fillStyle = '#ffd699';
    ctx.beginPath?.();
    ctx.arc?.(-2.9, -1.2, 0.72, 0, Math.PI * 2);
    ctx.arc?.(2.9, -1.2, 0.72, 0, Math.PI * 2);
    ctx.fill?.();
    ctx.restore?.();

    // 4. Rising Old Yharnam ash embers & glowing fire-sparks (C1 continuous)
    var safeMinX = SAFE_MARGIN + 4;
    var safeMaxX = Math.max(safeMinX + 4, boxW - SAFE_MARGIN - 4);
    var safeMinY = SAFE_MARGIN + 4;
    var safeMaxY = Math.max(safeMinY + 4, boxH - SAFE_MARGIN - 4);
    for (var ei = 0; ei < embers.length; ei += 1) {
      var ep = embers[ei];
      var prog = (ep.t + sim.emberClock * ep.speed) % 1;
      var baseX = ep.side < 0 ? fx - 8 - ep.tone * 14 : fx + fw + 8 + ep.tone * 14;
      var ex = clampInsideCanvas(baseX + Math.sin(sim.cinderSwayPhase + ep.phase) * ep.drift, safeMinX, safeMaxX);
      var ey = clampInsideCanvas(lerp(fy + fh + 4, fy - 12, prog), safeMinY, safeMaxY);
      var fade = Math.sin(prog * Math.PI);
      var alpha = clamp((0.35 + 0.55 * emberGlow) * fade, 0, 0.92);
      if (alpha > 0.03) {
        ctx.fillStyle = ep.tone > 0.45
          ? 'rgba(249, 115, 22, ' + alpha.toFixed(3) + ')'
          : 'rgba(217, 56, 30, ' + alpha.toFixed(3) + ')';
        ctx.beginPath?.();
        ctx.arc?.(ex, ey, ep.size, 0, Math.PI * 2);
        ctx.fill?.();
      }
      if (outSnapshots && ei < 6) {
        outSnapshots.push({ id: ep.id, x: Number(ex.toFixed(2)), y: Number(ey.toFixed(2)) });
      }
    }
  }

  function drawOuterGodsCosmosFrame(ctx, fx, fy, fw, fh, boxW, boxH, sim, fsObj, stars, outSnapshots) {
    var midX = fx + fw * 0.5;
    var midY = fy + fh * 0.5;
    var fMix = sim.focusMix;
    var sMix = sim.streamMix;
    var dilateMix = 0.5 + 0.5 * Math.sin(sim.eyeDilationPhase);
    var gazeX = Math.cos(sim.gazeDriftPhase) * 1.15;
    var gazeY = Math.sin(sim.gazeDriftPhase * 0.85) * 0.72;
    var astroGlow = clamp(blendStateVal(0.48, 0.76, 0.96, fMix, sMix), 0.25, 1.0);

    // 1. Evenodd perimeter clip inside SAFE_MARGIN with zero interior occlusion
    ctx.save?.();
    ctx.beginPath?.();
    ctx.rect?.(SAFE_MARGIN, SAFE_MARGIN, boxW - SAFE_MARGIN * 2, boxH - SAFE_MARGIN * 2);
    traceRoundedRect(ctx, fx + 3, fy + 3, Math.max(8, fw - 6), Math.max(8, fh - 6), 12);
    if (isFn(ctx.clip)) ctx.clip('evenodd');

    // Midnight-indigo contact shadow
    ctx.strokeStyle = 'rgba(5, 4, 18, 0.78)';
    ctx.lineWidth = 7.0;
    ctx.beginPath?.();
    traceRoundedRect(ctx, fx - 1, fy - 1, fw + 2, fh + 2, 14.5);
    ctx.stroke?.();

    // Starfield-obsidian inner chassis & tarnished astral-silver double rail
    var obsG = isFn(ctx.createLinearGradient)
      ? ctx.createLinearGradient(fx, fy, fx + fw, fy + fh)
      : null;
    if (obsG) {
      obsG.addColorStop(0, fsObj.ironPrimary || '#1e1b3a');
      obsG.addColorStop(0.5, fsObj.ironSecondary || '#111024');
      obsG.addColorStop(1, fsObj.ironDark || '#080714');
    }
    ctx.strokeStyle = obsG || '#16142c';
    ctx.lineWidth = 4.4;
    ctx.beginPath?.();
    traceRoundedRect(ctx, fx - 0.8, fy - 0.8, fw + 1.6, fh + 1.6, 14.5);
    ctx.stroke?.();

    var silG = isFn(ctx.createLinearGradient)
      ? ctx.createLinearGradient(fx, fy, fx + fw, fy)
      : null;
    if (silG) {
      silG.addColorStop(0, '#64748b');
      silG.addColorStop(0.28, '#cbd5e1');
      silG.addColorStop(0.5, '#e2e8f0');
      silG.addColorStop(0.72, '#a5b4fc');
      silG.addColorStop(1, '#64748b');
    }
    ctx.strokeStyle = silG || '#b8c4d9';
    ctx.lineWidth = 1.25;
    ctx.beginPath?.();
    traceRoundedRect(ctx, fx - 2.3, fy - 2.3, fw + 4.6, fh + 4.6, 15.5);
    ctx.stroke?.();

    // Celestial degree markings along top & bottom rails
    ctx.strokeStyle = 'rgba(165, 180, 252, ' + (0.28 + 0.25 * astroGlow).toFixed(2) + ')';
    ctx.lineWidth = 0.75;
    for (var dx = fx + 28; dx < fx + fw - 28; dx += 14) {
      if (Math.abs(dx - midX) < 38) continue;
      var tickH = (Math.round(dx) % 28 === 0) ? 3.5 : 2.0;
      ctx.beginPath?.();
      ctx.moveTo?.(dx, fy - 2.5);
      ctx.lineTo?.(dx, fy - 2.5 - tickH);
      ctx.stroke?.();
      if (Math.abs(dx - midX) > fw * 0.24) {
        ctx.beginPath?.();
        ctx.moveTo?.(dx, fy + fh + 2.5);
        ctx.lineTo?.(dx, fy + fh + 2.5 + tickH);
        ctx.stroke?.();
      }
    }

    // Slender silver-obsidian cathedral buttress ribs inlaid with faceted starlight lenses
    var ribTop = fy + 22;
    var ribBot = fy + fh - 22;
    if (ribBot > ribTop + 12) {
      for (var side = -1; side <= 1; side += 2) {
        var rx = side < 0 ? fx - 11.5 : fx + fw + 1.5;
        ctx.fillStyle = '#13122b';
        ctx.strokeStyle = 'rgba(203, 213, 225, 0.56)';
        ctx.lineWidth = 0.9;
        ctx.beginPath?.();
        traceRoundedRect(ctx, rx, ribTop, 10, ribBot - ribTop, 4.5);
        ctx.fill?.();
        ctx.stroke?.();

        // Faceted starlight lens inset at flank midpoint
        var lx = rx + 5;
        ctx.fillStyle = 'rgba(103, 232, 249, ' + (0.45 + 0.45 * astroGlow).toFixed(2) + ')';
        ctx.beginPath?.();
        ctx.moveTo?.(lx, midY - 7);
        ctx.lineTo?.(lx + 3.2, midY);
        ctx.lineTo?.(lx, midY + 7);
        ctx.lineTo?.(lx - 3.2, midY);
        ctx.closePath?.();
        ctx.fill?.();
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 0.65;
        ctx.stroke?.();
      }
    }
    ctx.restore?.();

    // 2. Four Orbiting Silver Lunar-Eclipse & Dilating Insight Eye Corner Rings
    drawOuterGodCornerRing(ctx, fx + 2, fy + 2, 1, 1, false, sim.orbitPhase, dilateMix, gazeX, gazeY);
    drawOuterGodCornerRing(ctx, fx + fw - 2, fy + 2, -1, 1, false, sim.orbitPhase + 0.8, dilateMix, gazeX, gazeY);
    drawOuterGodCornerRing(ctx, fx + 2, fy + fh - 3, 1, -1, false, sim.orbitPhase + 1.6, dilateMix, gazeX, gazeY);
    drawOuterGodCornerRing(ctx, fx + fw - 2, fy + fh - 3, -1, -1, false, sim.orbitPhase + 2.4, dilateMix, gazeX, gazeY);

    // 3. Top-Center Paleblood Lunar Eclipse & Astral Eye Crest (~68px wide at midX, fy - 2)
    ctx.save?.();
    ctx.translate?.(midX, fy - 2);
    // Sweeping tarnished-silver Astral Clocktower compass prongs
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.6;
    ctx.beginPath?.();
    ctx.moveTo?.(-33, 1);
    ctx.quadraticCurveTo?.(-18, -7, -12, -11);
    ctx.moveTo?.(33, 1);
    ctx.quadraticCurveTo?.(18, -7, 12, -11);
    ctx.stroke?.();

    // Outer pale-silver lunar halo & orbiting arc
    ctx.save?.();
    ctx.rotate?.(sim.orbitPhase * 0.55);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.78)';
    ctx.lineWidth = 1.1;
    ctx.beginPath?.();
    ctx.arc?.(0, 0, 14.5, -0.6, 2.2);
    ctx.stroke?.();
    ctx.beginPath?.();
    ctx.arc?.(0, 0, 14.5, Math.PI - 0.6, Math.PI + 2.2);
    ctx.stroke?.();
    ctx.restore?.();

    // Eclipsed moon disc
    ctx.fillStyle = '#080714';
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.45;
    ctx.beginPath?.();
    ctx.arc?.(0, 0, 11.2, 0, Math.PI * 2);
    ctx.fill?.();
    ctx.stroke?.();

    // Luminous central vertical-slit Cosmic Eye
    drawInsightEye(
      ctx,
      0,
      0,
      7.4,
      5.2,
      '#818cf8',
      '#67e8f9',
      dilateMix,
      gazeX,
      gazeY,
      'rgba(226, 232, 240, 0.85)'
    );
    ctx.restore?.();

    // 4. Drifting stardust motes & "A Call Beyond" starlight sparkles (C1 continuous)
    var safeMinX = SAFE_MARGIN + 4;
    var safeMaxX = Math.max(safeMinX + 4, boxW - SAFE_MARGIN - 4);
    var safeMinY = SAFE_MARGIN + 4;
    var safeMaxY = Math.max(safeMinY + 4, boxH - SAFE_MARGIN - 4);
    var perim = (fw + fh) * 2;
    for (var si = 0; si < stars.length; si += 1) {
      var sp = stars[si];
      var pt = (sp.t + sim.starlightClock * sp.speed) % 1;
      var dist = pt * perim;
      var sx = fx;
      var sy = fy;
      if (dist < fw) {
        sx = fx + dist;
        sy = fy - 4;
      } else if (dist < fw + fh) {
        sx = fx + fw + 6;
        sy = fy + (dist - fw);
      } else if (dist < fw * 2 + fh) {
        sx = fx + fw - (dist - (fw + fh));
        sy = fy + fh + 4;
      } else {
        sx = fx - 6;
        sy = fy + fh - (dist - (fw * 2 + fh));
      }
      sx = clampInsideCanvas(sx + Math.sin(sim.orbitPhase + sp.phase) * sp.drift, safeMinX, safeMaxX);
      sy = clampInsideCanvas(sy + Math.cos(sim.gazeDriftPhase + sp.phase) * sp.drift * 0.5, safeMinY, safeMaxY);
      var twinkle = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(sim.eyeDilationPhase * 1.4 + sp.phase), 2);
      var col = sp.tone > 0.55 ? '#67e8f9' : sp.tone > 0.25 ? '#e2e8f0' : '#c084fc';
      drawStarSparkle(ctx, sx, sy, sp.size * 1.45, sim.orbitPhase * 0.5 + sp.phase, col, twinkle * astroGlow);
      if (outSnapshots && si < 6) {
        outSnapshots.push({ id: sp.id, x: Number(sx.toFixed(2)), y: Number(sy.toFixed(2)) });
      }
    }
  }

  function createAbyssalTentacleSpecs() {
    return [
      { id: 'GO_TL', side: -1, baseRadius: 5.8, tipRadius: 0.55, phase: 0.4, hasSuckers: true },
      { id: 'GO_BL', side: -1, baseRadius: 4.8, tipRadius: 0.52, phase: 2.1, hasSuckers: true },
      { id: 'GO_TR', side: 1, baseRadius: 5.8, tipRadius: 0.55, phase: 3.7, hasSuckers: true },
      { id: 'GO_BR', side: 1, baseRadius: 4.8, tipRadius: 0.52, phase: 5.1, hasSuckers: true },
    ];
  }

  function getAbyssalWaypoints(spec, fx, fy, fw, fh) {
    if (spec.id === 'GO_TL') {
      return [
        { x: fx + 12, y: fy + 16, z: -1, amp: 0.05 },
        { x: fx - 14, y: fy + 10, z: 0.0, amp: 0.28 },
        { x: fx - 24, y: fy + 26, z: -0.4, amp: 0.54 },
        { x: fx - 28, y: fy + 4, z: 0.2, amp: 0.78 },
        { x: fx + 6, y: fy - 11, z: 1.0, amp: 0.48 },
        { x: fx + 44, y: fy - 13, z: 0.4, amp: 0.92 },
      ];
    }
    if (spec.id === 'GO_BL') {
      return [
        { x: fx + 14, y: fy + fh - 16, z: -1, amp: 0.05 },
        { x: fx - 15, y: fy + fh - 8, z: 0.0, amp: 0.28 },
        { x: fx - 28, y: fy + fh - 22, z: 0.4, amp: 0.56 },
        { x: fx - 22, y: fy + fh + 4, z: 0.8, amp: 0.78 },
        { x: fx + 28, y: fy + fh + 6, z: 0.2, amp: 0.92 },
      ];
    }
    if (spec.id === 'GO_TR') {
      return [
        { x: fx + fw - 12, y: fy + 16, z: -1, amp: 0.05 },
        { x: fx + fw + 14, y: fy + 10, z: 0.0, amp: 0.28 },
        { x: fx + fw + 24, y: fy + 26, z: -0.4, amp: 0.54 },
        { x: fx + fw + 28, y: fy + 4, z: 0.2, amp: 0.78 },
        { x: fx + fw - 6, y: fy - 11, z: 1.0, amp: 0.48 },
        { x: fx + fw - 44, y: fy - 13, z: 0.4, amp: 0.92 },
      ];
    }
    return [
      { x: fx + fw - 14, y: fy + fh - 16, z: -1, amp: 0.05 },
      { x: fx + fw + 15, y: fy + fh - 8, z: 0.0, amp: 0.28 },
      { x: fx + fw + 28, y: fy + fh - 22, z: 0.4, amp: 0.56 },
      { x: fx + fw + 22, y: fy + fh + 4, z: 0.8, amp: 0.78 },
      { x: fx + fw - 28, y: fy + fh + 6, z: 0.2, amp: 0.92 },
    ];
  }

  function drawGreatOnesAbyssalFrame(ctx, fx, fy, fw, fh, boxW, boxH, sim, fsObj, skinPattern, abyssalSpecs, spores, outSnapshots) {
    var midX = fx + fw * 0.5;
    var midY = fy + fh * 0.5;
    var fMix = sim.focusMix;
    var sMix = sim.streamMix;
    var eyePulse = 0.5 + 0.5 * Math.sin(sim.eyeDilationPhase);
    var gazeX = Math.cos(sim.gazeDriftPhase) * 0.9;
    var gazeY = Math.sin(sim.gazeDriftPhase * 0.8) * 0.55;
    var bioGlow = clamp(blendStateVal(0.48, 0.74, 0.96, fMix, sMix), 0.25, 1.0);

    // Precompute abyssal tentacle geometries using sim.abyssalWavePhase
    var abSim = {
      tSec: sim.tSec,
      focusMix: sim.focusMix,
      streamMix: sim.streamMix,
      wavePhase: sim.abyssalWavePhase,
      pulsePhase: sim.pulsePhase,
      glintPhase: sim.glintPhase,
      cupPhase: sim.cupPhase,
      twitchPhase: sim.twitchPhase,
    };
    var geoms = [];
    for (var ti = 0; ti < abyssalSpecs.length; ti += 1) {
      var sp = abyssalSpecs[ti];
      var wps = getAbyssalWaypoints(sp, fx, fy, fw, fh);
      var gm = sampleSplineGeometry(wps, sp, boxW, boxH, abSim, false, false, SAFE_INSET, null, 1);
      geoms.push(gm);
      if (outSnapshots) {
        outSnapshots.push({
          id: sp.id,
          x: Number(gm.sx[gm.segs].toFixed(2)),
          y: Number(gm.sy[gm.segs].toFixed(2)),
        });
      }
    }

    // 1. Pass 1: Under-composer abyssal tentacles + sculpted calcified pale-ivory chitin rails
    ctx.save?.();
    ctx.beginPath?.();
    ctx.rect?.(SAFE_MARGIN, SAFE_MARGIN, boxW - SAFE_MARGIN * 2, boxH - SAFE_MARGIN * 2);
    traceRoundedRect(ctx, fx + 3, fy + 3, Math.max(8, fw - 6), Math.max(8, fh - 6), 12);
    if (isFn(ctx.clip)) ctx.clip('evenodd');

    for (var g1 = 0; g1 < geoms.length; g1 += 1) {
      var gm1 = geoms[g1];
      for (var s1 = 0; s1 < gm1.spans.length; s1 += 1) {
        if (gm1.spans[s1].pass !== 1) continue;
        drawTentacleSpan(ctx, gm1, gm1.spans[s1].kStart, gm1.spans[s1].kEnd, 1, fx, fy, fw, fh, boxW, boxH, false, false, skinPattern, 14, ABYSSAL_TENTACLE_PALETTE);
      }
    }

    // Deep-sea shadow & calcified pale-ivory bone-chitin rails
    ctx.strokeStyle = 'rgba(2, 10, 12, 0.78)';
    ctx.lineWidth = 7.2;
    ctx.beginPath?.();
    traceRoundedRect(ctx, fx - 1, fy - 1, fw + 2, fh + 2, 14.5);
    ctx.stroke?.();

    var boneG = isFn(ctx.createLinearGradient)
      ? ctx.createLinearGradient(fx, fy, fx + fw, fy + fh)
      : null;
    if (boneG) {
      boneG.addColorStop(0, fsObj.trimPrimary || '#d6ceba');
      boneG.addColorStop(0.35, fsObj.trimSecondary || '#9a8f78');
      boneG.addColorStop(0.7, fsObj.trimHighlight || '#efe8d6');
      boneG.addColorStop(1, fsObj.trimDark || '#4a4338');
    }
    ctx.strokeStyle = boneG || '#d6ceba';
    ctx.lineWidth = 3.6;
    ctx.beginPath?.();
    traceRoundedRect(ctx, fx - 0.8, fy - 0.8, fw + 1.6, fh + 1.6, 14.5);
    ctx.stroke?.();

    // Inner bioluminescent sea-teal Caryll / Milkweed rune seam
    ctx.strokeStyle = 'rgba(45, 212, 191, ' + (0.34 + 0.36 * bioGlow).toFixed(2) + ')';
    ctx.lineWidth = 1.1;
    ctx.beginPath?.();
    traceRoundedRect(ctx, fx + 1.2, fy + 1.2, fw - 2.4, fh - 2.4, 13);
    ctx.stroke?.();

    // Engraved glowing Caryll / Milkweed rune segments along top & bottom rails
    ctx.strokeStyle = 'rgba(94, 234, 212, ' + (0.42 + 0.38 * bioGlow).toFixed(2) + ')';
    ctx.lineWidth = 0.95;
    for (var rx = fx + 36; rx < fx + fw - 36; rx += 32) {
      if (Math.abs(rx - midX) < 38) continue;
      ctx.beginPath?.();
      ctx.moveTo?.(rx - 5, fy - 1.2);
      ctx.lineTo?.(rx, fy - 4.2);
      ctx.lineTo?.(rx + 5, fy - 1.2);
      ctx.stroke?.();
      if (Math.abs(rx - midX) > fw * 0.25) {
        ctx.beginPath?.();
        ctx.moveTo?.(rx - 4, fy + fh + 1.2);
        ctx.lineTo?.(rx, fy + fh + 4.0);
        ctx.lineTo?.(rx + 4, fy + fh + 1.2);
        ctx.stroke?.();
      }
    }

    // Antique Chalice-Dungeon weathered bone-stone side pilasters
    var pilTop = fy + 22;
    var pilBot = fy + fh - 22;
    if (pilBot > pilTop + 12) {
      for (var side = -1; side <= 1; side += 2) {
        var px = side < 0 ? fx - 12 : fx + fw + 2;
        ctx.fillStyle = '#3b352c';
        ctx.strokeStyle = '#d6ceba';
        ctx.lineWidth = 0.9;
        ctx.beginPath?.();
        traceRoundedRect(ctx, px, pilTop, 10, pilBot - pilTop, 3);
        ctx.fill?.();
        ctx.stroke?.();

        ctx.strokeStyle = 'rgba(45, 212, 191, ' + (0.45 + 0.40 * bioGlow).toFixed(2) + ')';
        ctx.lineWidth = 0.85;
        ctx.beginPath?.();
        ctx.moveTo?.(px + 5, pilTop + 6);
        ctx.lineTo?.(px + 5, pilBot - 6);
        ctx.stroke?.();
      }
    }
    ctx.restore?.();

    // 2. Pass 2: Over-wrapping pearlescent abyssal-teal & bruised-lavender Great One tentacles
    for (var g2 = 0; g2 < geoms.length; g2 += 1) {
      var gm2 = geoms[g2];
      for (var s2 = 0; s2 < gm2.spans.length; s2 += 1) {
        if (gm2.spans[s2].pass !== 2) continue;
        drawTentacleSpan(ctx, gm2, gm2.spans[s2].kStart, gm2.spans[s2].kEnd, 2, fx, fy, fw, fh, boxW, boxH, false, false, skinPattern, 14, ABYSSAL_TENTACLE_PALETTE);
      }
    }

    // 3. Four Calcified Pale-Ivory Sea-Chitin Corner Crowns with 99-Insight Golden Eyes
    drawGreatOneCornerCrown(ctx, fx + 2, fy + 2, 1, 1, false, eyePulse, gazeX, gazeY);
    drawGreatOneCornerCrown(ctx, fx + fw - 2, fy + 2, -1, 1, false, eyePulse, gazeX, gazeY);
    drawGreatOneCornerCrown(ctx, fx + 2, fy + fh - 2, 1, -1, false, eyePulse, gazeX, gazeY);
    drawGreatOneCornerCrown(ctx, fx + fw - 2, fy + fh - 2, -1, -1, false, eyePulse, gazeX, gazeY);

    // 4. Top-Center Great One Wisdom / Milkweed-Sea Crest (~64px wide at midX, fy - 2)
    ctx.save?.();
    ctx.translate?.(midX, fy - 2);
    // Delicate curled bioluminescent teal phantasm fronds
    for (var fSide = -1; fSide <= 1; fSide += 2) {
      ctx.save?.();
      ctx.scale?.(fSide, 1);
      ctx.strokeStyle = 'rgba(45, 212, 191, ' + (0.62 + 0.32 * bioGlow).toFixed(2) + ')';
      ctx.lineWidth = 1.65;
      ctx.lineCap = 'round';
      ctx.beginPath?.();
      ctx.moveTo?.(11, -2);
      ctx.quadraticCurveTo?.(22, -9, 30, -3);
      ctx.quadraticCurveTo?.(27, 4, 21, 2);
      ctx.stroke?.();
      ctx.restore?.();
    }

    // Bifurcated pale-ivory abyssal shell crown
    var crownG = isFn(ctx.createLinearGradient)
      ? ctx.createLinearGradient(0, -14, 0, 10)
      : null;
    if (crownG) {
      crownG.addColorStop(0, '#efe8d6');
      crownG.addColorStop(0.55, '#b8ad94');
      crownG.addColorStop(1, '#4a4338');
    }
    ctx.fillStyle = crownG || '#d6ceba';
    ctx.beginPath?.();
    ctx.moveTo?.(-15, -6);
    ctx.quadraticCurveTo?.(-11, -15, -3, -11);
    ctx.lineTo?.(0, -7);
    ctx.lineTo?.(3, -11);
    ctx.quadraticCurveTo?.(11, -15, 15, -6);
    ctx.quadraticCurveTo?.(12, 7, 0, 11);
    ctx.quadraticCurveTo?.(-12, 7, -15, -6);
    ctx.closePath?.();
    ctx.fill?.();
    ctx.strokeStyle = '#26211c';
    ctx.lineWidth = 1.0;
    ctx.stroke?.();

    // Luminous deep-teal & golden 99-Insight Third Eye
    drawInsightEye(
      ctx,
      0,
      -0.5,
      6.4,
      4.6,
      '#2dd4bf',
      '#f5c451',
      eyePulse,
      gazeX,
      gazeY,
      'rgba(245, 196, 81, 0.88)'
    );
    ctx.restore?.();

    // 5. Drifting bioluminescent sea-teal & pale-gold Phantasm spores (C1 continuous)
    var safeMinX = SAFE_MARGIN + 4;
    var safeMaxX = Math.max(safeMinX + 4, boxW - SAFE_MARGIN - 4);
    var safeMinY = SAFE_MARGIN + 4;
    var safeMaxY = Math.max(safeMinY + 4, boxH - SAFE_MARGIN - 4);
    var perim = (fw + fh) * 2;
    for (var pi = 0; pi < spores.length; pi += 1) {
      var spP = spores[pi];
      var prog = (spP.t + sim.sporeClock * spP.speed) % 1;
      var dist = prog * perim;
      var sx = fx;
      var sy = fy;
      if (dist < fw) {
        sx = fx + dist;
        sy = fy - 5;
      } else if (dist < fw + fh) {
        sx = fx + fw + 8;
        sy = fy + (dist - fw);
      } else if (dist < fw * 2 + fh) {
        sx = fx + fw - (dist - (fw + fh));
        sy = fy + fh + 4;
      } else {
        sx = fx - 8;
        sy = fy + fh - (dist - (fw * 2 + fh));
      }
      sx = clampInsideCanvas(sx + Math.sin(sim.abyssalWavePhase + spP.phase) * spP.drift, safeMinX, safeMaxX);
      sy = clampInsideCanvas(sy + Math.cos(sim.eyeDilationPhase + spP.phase) * spP.drift * 0.55, safeMinY, safeMaxY);
      var glowA = (0.32 + 0.56 * bioGlow) * (0.45 + 0.55 * Math.sin(sim.eyeDilationPhase + spP.phase));
      ctx.fillStyle = spP.tone > 0.42
        ? 'rgba(45, 212, 191, ' + clamp(glowA, 0.05, 0.90).toFixed(3) + ')'
        : 'rgba(245, 196, 81, ' + clamp(glowA, 0.05, 0.90).toFixed(3) + ')';
      ctx.beginPath?.();
      ctx.arc?.(sx, sy, spP.size * 1.15, 0, Math.PI * 2);
      ctx.fill?.();
      if (outSnapshots && pi < 6) {
        outSnapshots.push({ id: spP.id, x: Number(sx.toFixed(2)), y: Number(sy.toFixed(2)) });
      }
    }
  }

  function createComposerAltarController(options) {
    var opts = options || {};
    var doc = opts.doc || (typeof document !== 'undefined' ? document : null);
    var win = opts.win || (typeof window !== 'undefined' ? window : G);
    var isMotionReduced = isFn(opts.isMotionReduced) ? opts.isMotionReduced : function () { return false; };
    var isDestroyed = isFn(opts.isDestroyed) ? opts.isDestroyed : function () { return false; };
    var runGuardedMut = isFn(opts.runGuardedMut) ? opts.runGuardedMut : function (fn) { return fn(); };
    var onStateChange = isFn(opts.onStateChange) ? opts.onStateChange : null;
    var getChatTentaclesState = isFn(opts.getChatTentaclesState) ? opts.getChatTentaclesState : null;

    if (!doc || !isFn(doc.createElement)) {
      var emptyState = function () {
        return {
          mounted: false,
          visible: false,
          state: 'rest',
          streaming: false,
          animating: false,
          frameCount: 0,
          targetFps: 60,
          tentacleCount: 0,
          coilingMode: COILING_MODE,
          bloodDropCount: 0,
          tentacleBloodDropCount: 0,
          rivuletCount: 0,
          pointerActive: false,
          chatOrnamentsReady: false,
          frameArch: null,
          frameVariant: null,
          frameStyle: null,
          composerFound: false,
          rect: null,
          canvasSize: { width: 0, height: 0 },
          motionSnapshot: null,
          chatTentacles: null,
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
    var performanceMode = typeof opts.performanceMode === 'string' ? opts.performanceMode : 'balanced';
    var motionLevel = typeof opts.motionLevel === 'string' ? opts.motionLevel : 'ultra';
    var frameStyle = opts.frameStyle && typeof opts.frameStyle === 'object' ? { ...opts.frameStyle } : null;
    var frameVariant = typeof opts.composerFrameVariant === 'string' ? opts.composerFrameVariant : null;
    var frameArch = resolveBloodFrameArch(frameStyle, frameVariant);
    var altarState = 'rest';

    var rootEl = null;
    var canvasEl = null;
    var ctx = null;
    var skinPattern = null;
    var skinPatternAttempted = false;
    var svgEl = null;
    var anchorEl = null;
    var ro = null;

    var layoutRaf = 0;
    var animRaf = 0;
    var lastSizeSig = '';
    var lastPosL = NaN;
    var lastPosT = NaN;
    var lastFrameAt = 0;
    var animTime = 0;
    var frameCount = 0;
    var curRect = { left: 0, top: 0, width: 0, height: 0 };
    var curVisible = false;
    var chatOrnamentsReady = false;
    var chatOrnamentSprites = buildChatOrnamentDataUris(doc);
    if (chatOrnamentSprites) {
      chatOrnamentsReady = applyChatOrnamentVars(doc, chatOrnamentSprites, runGuardedMut);
    }
    var cinders = createCinders();
    var beastEmbers = createFactionParticles(0x7a120d, 14, 'ember');
    var cosmicStars = createFactionParticles(0x3b318a, 14, 'star');
    var abyssalSpores = createFactionParticles(0x1d4f56, 14, 'spore');
    var abyssalTentacles = createAbyssalTentacleSpecs();
    var tentacles = createTentacles();
    var bloodDrops = createBloodDrops();
    var tentacleBloodDrops = createTentacleBloodDrops();
    var tentacleRivulets = createTentacleRivulets(tentacles);
    var pointerState = { active: false, clientX: 0, clientY: 0, lastMoveAt: 0, ageSec: 0 };
    var tentacleReactCache = {};
    var sim = createBloodSimState(false, streaming);
    var lastMotionSnapshot = { tips: [], rivulets: [], drops: [] };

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
        rootEl.className = 'orca-bb-altar-root';
        rootEl.setAttribute('aria-hidden', 'true');
        rootEl.setAttribute('data-orca-prism-owned', '1');
        rootEl.setAttribute('data-orca-prism-composer-altar', '1');
        rootEl.setAttribute('data-altar-state', altarState);
        rootEl.setAttribute('data-frame-arch', frameArch);
        if (frameVariant) rootEl.setAttribute('data-frame-variant', frameVariant);
        rootEl.setAttribute('data-visible', '0');

        svgEl = createSvgNode(doc, 'svg', {
          class: 'orca-bb-altar-svg',
          'aria-hidden': 'true',
          preserveAspectRatio: 'none',
        });

        canvasEl = doc.createElement('canvas');
        canvasEl.className = 'orca-bb-altar-canvas';
        canvasEl.setAttribute('aria-hidden', 'true');
        ctx = isFn(canvasEl.getContext) ? canvasEl.getContext('2d') : null;
        skinPattern = null;
        skinPatternAttempted = false;

        rootEl.appendChild(svgEl);
        rootEl.appendChild(canvasEl);

        var mountTarget = doc.body || doc.documentElement;
        mountTarget?.appendChild?.(rootEl);
      });
    }

    function buildSvgGeometry(boxW, boxH) {
      if (!svgEl) return;
      var fx = PAD_X;
      var fy = PAD_TOP;
      var fw = Math.max(40, boxW - PAD_X * 2);
      var fh = Math.max(24, boxH - PAD_TOP - PAD_BOTTOM);
      var midX = fx + fw / 2;

      runGuardedMut(function () {
        svgEl.setAttribute('viewBox', '0 0 ' + boxW + ' ' + boxH);
        svgEl.setAttribute('width', String(boxW));
        svgEl.setAttribute('height', String(boxH));
        svgEl.textContent = '';

        if (frameArch !== 'yharnam-blood-altar') {
          for (var hc = 0; hc < 4; hc += 1) {
            svgEl.appendChild(createSvgNode(doc, 'g', { class: 'orca-bb-altar-corner', opacity: '0' }));
          }
          svgEl.appendChild(createSvgNode(doc, 'path', { class: 'orca-bb-altar-rune-glyph', d: 'M 0 0', fill: 'none', stroke: 'none', opacity: '0' }));
          return;
        }

        var defs = createSvgNode(doc, 'defs');

        var aoFilter = createSvgNode(doc, 'filter', {
          id: 'orca-bb-ao-shadow',
          x: '-12%',
          y: '-24%',
          width: '124%',
          height: '148%',
        });
        aoFilter.appendChild(
          createSvgNode(doc, 'feDropShadow', {
            dx: '0',
            dy: '2.5',
            stdDeviation: '3.0',
            'flood-color': '#020104',
            'flood-opacity': '0.84',
          })
        );
        defs.appendChild(aoFilter);

        var fsObj = frameStyle && typeof frameStyle === 'object' ? frameStyle : {};
        var bbIron0 = fsObj.ironPrimary || '#2B2629';
        var bbIron1 = fsObj.ironSecondary || '#18151A';
        var bbIron2 = fsObj.ironDark || '#121014';
        var bbBronze0 = fsObj.trimDark || '#241F1E';
        var bbBronze1 = fsObj.trimSecondary || '#5E4D39';
        var bbBronze2 = fsObj.trimPrimary || fsObj.metalColor || '#745F44';
        var bbBronze3 = fsObj.trimHighlight || '#3E3630';

        var ironGrad = createSvgNode(doc, 'linearGradient', {
          id: 'orca-bb-iron-grad',
          x1: '0%',
          y1: '0%',
          x2: '100%',
          y2: '100%',
        });
        ironGrad.appendChild(createSvgNode(doc, 'stop', { offset: '0%', 'stop-color': bbIron0 }));
        ironGrad.appendChild(createSvgNode(doc, 'stop', { offset: '32%', 'stop-color': bbIron1 }));
        ironGrad.appendChild(createSvgNode(doc, 'stop', { offset: '66%', 'stop-color': bbIron0 }));
        ironGrad.appendChild(createSvgNode(doc, 'stop', { offset: '100%', 'stop-color': bbIron2 }));
        defs.appendChild(ironGrad);

        var bronzeGrad = createSvgNode(doc, 'linearGradient', {
          id: 'orca-bb-bronze-grad',
          x1: '0%',
          y1: '0%',
          x2: '100%',
          y2: '0%',
        });
        bronzeGrad.appendChild(createSvgNode(doc, 'stop', { offset: '0%', 'stop-color': bbBronze0 }));
        bronzeGrad.appendChild(createSvgNode(doc, 'stop', { offset: '22%', 'stop-color': bbBronze1 }));
        bronzeGrad.appendChild(createSvgNode(doc, 'stop', { offset: '50%', 'stop-color': bbBronze2 }));
        bronzeGrad.appendChild(createSvgNode(doc, 'stop', { offset: '78%', 'stop-color': bbBronze3 }));
        bronzeGrad.appendChild(createSvgNode(doc, 'stop', { offset: '100%', 'stop-color': bbIron1 }));
        defs.appendChild(bronzeGrad);

        var bronzeVert = createSvgNode(doc, 'linearGradient', {
          id: 'orca-bb-bronze-vert',
          x1: '0%',
          y1: '0%',
          x2: '0%',
          y2: '100%',
        });
        bronzeVert.appendChild(createSvgNode(doc, 'stop', { offset: '0%', 'stop-color': bbBronze2 }));
        bronzeVert.appendChild(createSvgNode(doc, 'stop', { offset: '45%', 'stop-color': bbBronze3 }));
        bronzeVert.appendChild(createSvgNode(doc, 'stop', { offset: '100%', 'stop-color': bbIron1 }));
        defs.appendChild(bronzeVert);

        var silverBevel = createSvgNode(doc, 'linearGradient', {
          id: 'orca-bb-silver-bevel',
          x1: '0%',
          y1: '0%',
          x2: '100%',
          y2: '0%',
        });
        silverBevel.appendChild(createSvgNode(doc, 'stop', { offset: '0%', 'stop-color': '#9DA6B5', 'stop-opacity': '0.12' }));
        silverBevel.appendChild(createSvgNode(doc, 'stop', { offset: '50%', 'stop-color': '#D2DAE6', 'stop-opacity': '0.32' }));
        silverBevel.appendChild(createSvgNode(doc, 'stop', { offset: '100%', 'stop-color': '#9DA6B5', 'stop-opacity': '0.12' }));
        defs.appendChild(silverBevel);

        var crestPlateGrad = createSvgNode(doc, 'linearGradient', {
          id: 'orca-bb-crest-plate-grad',
          x1: '0%',
          y1: '0%',
          x2: '0%',
          y2: '100%',
        });
        crestPlateGrad.appendChild(createSvgNode(doc, 'stop', { offset: '0%', 'stop-color': '#2B2524' }));
        crestPlateGrad.appendChild(createSvgNode(doc, 'stop', { offset: '52%', 'stop-color': '#18151A' }));
        crestPlateGrad.appendChild(createSvgNode(doc, 'stop', { offset: '100%', 'stop-color': '#0D0B0F' }));
        defs.appendChild(crestPlateGrad);

        svgEl.appendChild(defs);

        // Outer hammered wrought-iron chassis + inner aged tarnished-bronze rail seated tightly on rounded border
        var outerFrame = createSvgNode(doc, 'rect', {
          class: 'orca-bb-altar-iron-rail',
          x: fx - 1.5,
          y: fy - 1.5,
          width: fw + 3,
          height: fh + 3,
          rx: 15,
          ry: 15,
          fill: 'none',
          stroke: 'url(#orca-bb-iron-grad)',
          filter: 'url(#orca-bb-ao-shadow)',
        });
        var innerFrame = createSvgNode(doc, 'rect', {
          class: 'orca-bb-altar-brass-rail',
          x: fx + 0.5,
          y: fy + 0.5,
          width: Math.max(10, fw - 1),
          height: Math.max(10, fh - 1),
          rx: 13.5,
          ry: 13.5,
          fill: 'none',
          stroke: 'url(#orca-bb-bronze-grad)',
        });
        svgEl.appendChild(outerFrame);
        svgEl.appendChild(innerFrame);

        // Crisp 1px moonlit bevel highlights & forged iron rail grooves seated right along the frame
        var crestSpan = 24;
        var topBevelLeft = createSvgNode(doc, 'path', {
          class: 'orca-bb-altar-bevel',
          d: 'M ' + (fx + 26) + ' ' + (fy - 2.2) + ' L ' + (midX - crestSpan) + ' ' + (fy - 2.2),
          fill: 'none',
          stroke: 'url(#orca-bb-silver-bevel)',
        });
        var topBevelRight = createSvgNode(doc, 'path', {
          class: 'orca-bb-altar-bevel',
          d: 'M ' + (midX + crestSpan) + ' ' + (fy - 2.2) + ' L ' + (fx + fw - 26) + ' ' + (fy - 2.2),
          fill: 'none',
          stroke: 'url(#orca-bb-silver-bevel)',
        });
        var topRailLeft = createSvgNode(doc, 'path', {
          class: 'orca-bb-altar-engraving',
          d: 'M ' + (fx + 32) + ' ' + (fy - 3.0) + ' L ' + (midX - crestSpan - 2) + ' ' + (fy - 3.0),
          fill: 'none',
        });
        var topRailRight = createSvgNode(doc, 'path', {
          class: 'orca-bb-altar-engraving',
          d: 'M ' + (midX + crestSpan + 2) + ' ' + (fy - 3.0) + ' L ' + (fx + fw - 32) + ' ' + (fy - 3.0),
          fill: 'none',
        });
        var botRail = createSvgNode(doc, 'path', {
          class: 'orca-bb-altar-engraving',
          d: 'M ' + (fx + 32) + ' ' + (fy + fh + 2.6) + ' L ' + (fx + fw - 32) + ' ' + (fy + fh + 2.6),
          fill: 'none',
        });
        svgEl.appendChild(topBevelLeft);
        svgEl.appendChild(topBevelRight);
        svgEl.appendChild(topRailLeft);
        svgEl.appendChild(topRailRight);
        svgEl.appendChild(botRail);

        // 4 Sculpted Forged-Iron Gothic Corner Clasps seated cleanly on the rounded-rect corners
        var corners = [
          { cx: fx + 2, cy: fy + 2, sx: 1, sy: 1 },
          { cx: fx + fw - 2, cy: fy + 2, sx: -1, sy: 1 },
          { cx: fx + 2, cy: fy + fh - 2, sx: 1, sy: -1 },
          { cx: fx + fw - 2, cy: fy + fh - 2, sx: -1, sy: -1 },
        ];
        for (var c = 0; c < corners.length; c += 1) {
          var cd = corners[c];
          var gCorner = createSvgNode(doc, 'g', {
            class: 'orca-bb-altar-corner',
            filter: 'url(#orca-bb-ao-shadow)',
          });
          var paths = makeCornerPath(cd.cx, cd.cy, cd.sx, cd.sy);
          gCorner.appendChild(
            createSvgNode(doc, 'path', {
              class: 'orca-bb-altar-spire',
              d: paths.claspPlate,
              fill: 'url(#orca-bb-iron-grad)',
              stroke: 'url(#orca-bb-bronze-vert)',
            })
          );
          gCorner.appendChild(
            createSvgNode(doc, 'path', {
              class: 'orca-bb-altar-bevel',
              d: paths.bevelEdge,
              fill: 'none',
              stroke: 'url(#orca-bb-silver-bevel)',
            })
          );
          gCorner.appendChild(
            createSvgNode(doc, 'path', {
              class: 'orca-bb-altar-filigree',
              d: paths.filigree,
              fill: 'none',
              stroke: 'url(#orca-bb-bronze-grad)',
            })
          );
          gCorner.appendChild(
            createSvgNode(doc, 'circle', {
              class: 'orca-bb-altar-gem',
              cx: cd.cx - cd.sx * 1.1,
              cy: cd.cy - cd.sy * 1.1,
              r: 1.55,
            })
          );
          svgEl.appendChild(gCorner);
        }

        // Top-Center Recessed Dark Forged-Iron Caryll Hunter's Mark Crest
        var crestY = fy - 1;
        var gCrest = createSvgNode(doc, 'g', {
          class: 'orca-bb-altar-crest',
          filter: 'url(#orca-bb-ao-shadow)',
        });
        gCrest.appendChild(
          createSvgNode(doc, 'path', {
            class: 'orca-bb-altar-crest-plate',
            d:
              'M ' + midX + ' ' + (crestY - 13.5) +
              ' L ' + (midX + 12) + ' ' + (crestY - 6) +
              ' L ' + (midX + 15) + ' ' + (crestY + 1) +
              ' L ' + (midX + 8.5) + ' ' + (crestY + 8.5) +
              ' L ' + midX + ' ' + (crestY + 12) +
              ' L ' + (midX - 8.5) + ' ' + (crestY + 8.5) +
              ' L ' + (midX - 15) + ' ' + (crestY + 1) +
              ' L ' + (midX - 12) + ' ' + (crestY - 6) +
              ' Z',
            fill: 'url(#orca-bb-crest-plate-grad)',
            stroke: 'url(#orca-bb-bronze-vert)',
          })
        );
        gCrest.appendChild(
          createSvgNode(doc, 'path', {
            class: 'orca-bb-altar-crest-bezel',
            d:
              'M ' + midX + ' ' + (crestY - 10.5) +
              ' L ' + (midX + 9.5) + ' ' + (crestY - 4.5) +
              ' L ' + (midX + 11.5) + ' ' + (crestY + 0.5) +
              ' L ' + midX + ' ' + (crestY + 9.2) +
              ' L ' + (midX - 11.5) + ' ' + (crestY + 0.5) +
              ' L ' + (midX - 9.5) + ' ' + (crestY - 4.5) +
              ' Z',
            fill: '#0A080C',
            stroke: 'rgba(182, 192, 208, 0.24)',
          })
        );
        var runeD =
          'M ' + midX + ' ' + (crestY - 8) + ' L ' + midX + ' ' + (crestY + 6.5) +
          ' M ' + (midX - 5.5) + ' ' + (crestY - 6) + ' L ' + midX + ' ' + (crestY - 1.5) + ' L ' + (midX + 5.5) + ' ' + (crestY - 6) +
          ' M ' + (midX - 4.6) + ' ' + (crestY - 0.2) + ' L ' + (midX + 4.6) + ' ' + (crestY - 0.2) +
          ' M ' + (midX - 3.8) + ' ' + (crestY + 2.2) + ' L ' + midX + ' ' + (crestY + 6.2) + ' L ' + (midX + 3.8) + ' ' + (crestY + 2.2);
        gCrest.appendChild(
          createSvgNode(doc, 'path', {
            class: 'orca-bb-altar-rune-recess',
            d: runeD,
            fill: 'none',
          })
        );
        gCrest.appendChild(
          createSvgNode(doc, 'path', {
            class: 'orca-bb-altar-rune-glyph',
            d: runeD,
            fill: 'none',
          })
        );
        svgEl.appendChild(gCrest);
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
      var pointerFresh = pointerState.active && curVisible;
      var localPtrX = pointerState.clientX - (curRect.left - PAD_X);
      var localPtrY = pointerState.clientY - (curRect.top - PAD_TOP);
      var fx = PAD_X;
      var fy = PAD_TOP;
      var fw = curRect.width;
      var fh = curRect.height;
      var kStrength = expSmoothFactor(dtSec, 4.5);
      var kPos = expSmoothFactor(dtSec, 5.0);

      for (var ti = 0; ti < tentacles.length; ti += 1) {
        var tSpec = tentacles[ti];
        var cachedReact = tentacleReactCache[tSpec.id] || {
          strength: 0,
          uNearest: 0.7,
          dirSign: tSpec.side || 1,
        };
        var targetStrength = 0;
        var targetU = cachedReact.uNearest;
        var targetSign = cachedReact.dirSign;
        if (pointerFresh && fw > 0 && fh > 0) {
          var bp = getTentacleBlueprint(tSpec, fx, fy, fw, fh, sim.focusMix);
          if (bp.waypoints.length > 1) {
            var bestDist = 1e9;
            for (var wi = 1; wi < bp.waypoints.length; wi += 1) {
              var wp = bp.waypoints[wi];
              var dist = Math.hypot(localPtrX - wp.x, localPtrY - wp.y);
              if (dist < bestDist) {
                bestDist = dist;
                targetU = wi / (bp.waypoints.length - 1);
                targetSign = (localPtrX - wp.x) * tSpec.side >= 0 ? -tSpec.side : tSpec.side;
              }
            }
            if (bestDist < 88) {
              targetStrength = smoothstep(1 - bestDist / 88);
            }
          }
        }
        if (cachedReact.strength <= 0.004 && targetStrength > 0) {
          cachedReact.uNearest = targetU;
          cachedReact.dirSign = targetSign;
        } else {
          cachedReact.uNearest += (targetU - cachedReact.uNearest) * kPos;
          cachedReact.dirSign += (targetSign - cachedReact.dirSign) * kStrength;
        }
        cachedReact.strength += (targetStrength - cachedReact.strength) * kStrength;
        tentacleReactCache[tSpec.id] = cachedReact;
      }
    }

    function stepSim(dtSec) {
      var isStream = altarState === 'streaming';
      var isFocus = altarState === 'focus';
      if (!sim.initialized && sim.tSec === 0) {
        stepBloodSimState(sim, 0, isFocus, isStream);
      }
      if (!(dtSec > 0)) return;
      var rem = dtSec;
      while (rem > 0) {
        var step = rem > 0.05 ? 0.05 : rem;
        rem -= step;
        stepBloodSimState(sim, step, isFocus, isStream);
        advancePointerReact(step);
      }
    }

    function drawCanvasFrame() {
      if (!ctx || !canvasEl || !curVisible) return;
      var boxW = curRect.width + PAD_X * 2;
      var boxH = curRect.height + PAD_TOP + PAD_BOTTOM;
      if (boxW <= 0 || boxH <= 0 || canvasEl.width <= 0 || canvasEl.height <= 0) return;

      if (!skinPatternAttempted) {
        skinPatternAttempted = true;
        skinPattern = buildSkinGrainPattern(doc, ctx);
      }

      var dpr = clamp(Number(win?.devicePixelRatio || 1) || 1, 1, 2);
      var isStream = altarState === 'streaming';
      var isFocus = altarState === 'focus';
      if (!sim.initialized && sim.tSec === 0) {
        stepBloodSimState(sim, 0, isFocus, isStream);
      }
      var fMix = sim.focusMix;
      var sMix = sim.streamMix;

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
        var midY = fy + fh * 0.5;
        var fsObj = frameStyle && typeof frameStyle === 'object' ? frameStyle : {};

        if (frameArch === 'beasts-scourge-frame') {
          var beastParticles = [];
          drawBeastsScourgeFrame(ctx, fx, fy, fw, fh, boxW, boxH, sim, fsObj, beastEmbers, beastParticles);
          lastMotionSnapshot = {
            tips: [],
            rivulets: [],
            drops: [],
            particles: beastParticles,
            furnacePulsePhase: Number(sim.furnacePulsePhase.toFixed(4)),
            emberClock: Number(sim.emberClock.toFixed(4)),
          };
          frameCount += 1;
          ctx.restore?.();
          return;
        }

        if (frameArch === 'outer-gods-cosmos-frame') {
          var starParticles = [];
          drawOuterGodsCosmosFrame(ctx, fx, fy, fw, fh, boxW, boxH, sim, fsObj, cosmicStars, starParticles);
          lastMotionSnapshot = {
            tips: [],
            rivulets: [],
            drops: [],
            particles: starParticles,
            orbitPhase: Number(sim.orbitPhase.toFixed(4)),
            eyeDilationPhase: Number(sim.eyeDilationPhase.toFixed(4)),
            gazeDriftPhase: Number(sim.gazeDriftPhase.toFixed(4)),
            starlightClock: Number(sim.starlightClock.toFixed(4)),
          };
          frameCount += 1;
          ctx.restore?.();
          return;
        }

        if (frameArch === 'great-ones-abyssal-frame') {
          var abyssalSnaps = [];
          drawGreatOnesAbyssalFrame(ctx, fx, fy, fw, fh, boxW, boxH, sim, fsObj, skinPattern, abyssalTentacles, abyssalSpores, abyssalSnaps);
          lastMotionSnapshot = {
            tips: abyssalSnaps.filter(function (x) { return x.id.indexOf('GO_') === 0; }),
            rivulets: [],
            drops: [],
            particles: abyssalSnaps.filter(function (x) { return x.id.indexOf('spore_') === 0; }),
            abyssalWavePhase: Number(sim.abyssalWavePhase.toFixed(4)),
            eyeDilationPhase: Number(sim.eyeDilationPhase.toFixed(4)),
            sporeClock: Number(sim.sporeClock.toFixed(4)),
          };
          frameCount += 1;
          ctx.restore?.();
          return;
        }

        // Default yharnam-blood-altar: Precompute continuous C2 centripetal Catmull-Rom spines & normals for all 6 Eldritch tentacles
        var tentacleGeoms = [];
        var geomsById = {};
        var tipPositions = [];
        for (var ti = 0; ti < tentacles.length; ti += 1) {
          var tSpec = tentacles[ti];
          var cachedReact = tentacleReactCache[tSpec.id] || null;
          var bp = getTentacleBlueprint(tSpec, fx, fy, fw, fh, fMix);
          var geom = sampleSplineGeometry(bp.waypoints, tSpec, boxW, boxH, sim, isFocus, isStream, SAFE_INSET, cachedReact, 1);
          tentacleGeoms.push(geom);
          geomsById[tSpec.id] = geom;
          tipPositions.push({
            id: tSpec.id,
            x: Number(geom.sx[geom.segs].toFixed(2)),
            y: Number(geom.sy[geom.segs].toFixed(2)),
          });
        }

        // =========================================================================
        // PASS 1 (UNDER-COMPOSER LAYER): evenodd exclusion clip behind composer/frame
        // =========================================================================
        ctx.save?.();
        ctx.beginPath?.();
        ctx.rect?.(SAFE_MARGIN, SAFE_MARGIN, boxW - SAFE_MARGIN * 2, boxH - SAFE_MARGIN * 2);
        traceRoundedRect(ctx, fx - 1.5, fy - 1.5, fw + 3, fh + 3, 14.5);
        if (isFn(ctx.clip)) {
          ctx.clip('evenodd');
        }

        // Subtle dark oxblood + abyssal AO behind flanks & crest (strictly inside SAFE_MARGIN)
        if (isFn(ctx.createRadialGradient)) {
          var flankR = Math.min(PAD_X - SAFE_MARGIN - 2, 42);
          var shadowAlpha = blendStateVal(0.10, 0.16, 0.24, fMix, sMix);
          var leftG = ctx.createRadialGradient(fx, midY, 2, fx, midY, flankR);
          leftG.addColorStop(0, 'rgba(54, 6, 12, ' + shadowAlpha.toFixed(3) + ')');
          leftG.addColorStop(0.55, 'rgba(6, 4, 8, ' + (shadowAlpha * 0.65).toFixed(3) + ')');
          leftG.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = leftG;
          ctx.beginPath?.();
          ctx.arc?.(fx, midY, flankR, 0, Math.PI * 2);
          ctx.fill?.();

          var rightG = ctx.createRadialGradient(fx + fw, midY, 2, fx + fw, midY, flankR);
          rightG.addColorStop(0, 'rgba(54, 6, 12, ' + shadowAlpha.toFixed(3) + ')');
          rightG.addColorStop(0.55, 'rgba(6, 4, 8, ' + (shadowAlpha * 0.65).toFixed(3) + ')');
          rightG.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = rightG;
          ctx.beginPath?.();
          ctx.arc?.(fx + fw, midY, flankR, 0, Math.PI * 2);
          ctx.fill?.();

          var crestGlowAlpha = blendStateVal(0, 0.20, 0.34, fMix, sMix);
          if (crestGlowAlpha > 0.004) {
            var crestGlowR = Math.min(18, PAD_TOP - SAFE_MARGIN - 1);
            var pulse = 0.72 + 0.28 * Math.sin(sim.crestGlowPhase);
            var cg = ctx.createRadialGradient(midX, fy - 1, 1, midX, fy - 1, crestGlowR);
            cg.addColorStop(0, 'rgba(105, 12, 22, ' + (crestGlowAlpha * pulse).toFixed(3) + ')');
            cg.addColorStop(0.6, 'rgba(60, 5, 12, ' + (crestGlowAlpha * 0.41 * pulse).toFixed(3) + ')');
            cg.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = cg;
            ctx.beginPath?.();
            ctx.arc?.(midX, fy - 1, crestGlowR, 0, Math.PI * 2);
            ctx.fill?.();
          }
        }

        // Draw UNDER-COMPOSER segments of all 6 coiling tentacles + Pass 1 creeping oxblood rivulets
        var rivuletPositions = [];
        drawWrappedTentaclesPass(ctx, tentacleGeoms, 1, fx, fy, fw, fh, boxW, boxH, isFocus, isStream, skinPattern);
        for (var r1 = 0; r1 < tentacleGeoms.length; r1 += 1) {
          drawTentacleBloodRivulets(ctx, tentacleGeoms[r1], tentacleRivulets, 1, boxW, boxH, sim, isFocus, isStream, rivuletPositions);
        }
        ctx.restore?.();

        // =========================================================================
        // PASS 2 (OVER-RIM COILING & DARK OXBLOOD LAYER): hugs 0-10px iron rim
        // =========================================================================
        // 1. Irregular dark-oxblood bloodstains, capillary seepage & iron-bevel runnels
        drawBloodSeepage(ctx, fx, fy, fw, fh, boxW, boxH, sim, isFocus, isStream);

        // 2. Foreground over-wrapping coil arcs + cast contact shadows on the iron bezel + creeping oxblood rivulets
        drawWrappedTentaclesPass(ctx, tentacleGeoms, 2, fx, fy, fw, fh, boxW, boxH, isFocus, isStream, skinPattern);
        for (var r2 = 0; r2 < tentacleGeoms.length; r2 += 1) {
          drawTentacleBloodRivulets(ctx, tentacleGeoms[r2], tentacleRivulets, 2, boxW, boxH, sim, isFocus, isStream, rivuletPositions);
        }

        // 3. Compact concave-meniscus dark-oxblood clinging/dripping beads on bottom rail (<= 11.2px sag) & flank bends
        var dropPositions = [];
        drawBloodDrops(ctx, bloodDrops, fx, fy, fw, fh, boxW, boxH, sim, isFocus, isStream, dropPositions);
        drawTentacleBloodDrops(ctx, tentacleBloodDrops, geomsById, boxW, boxH, sim, isFocus, isStream, dropPositions);

        lastMotionSnapshot = {
          tips: tipPositions,
          rivulets: rivuletPositions,
          drops: dropPositions,
        };
        frameCount += 1;

        // 4. Ultra-fine dark-oxblood ash motes during focus / streaming (smoothly faded)
        var cinderScalePrimary = blendStateVal(0, 0.40, 0.72, fMix, sMix);
        if (cinderScalePrimary > 0.01) {
          var cinderScaleExtra = blendStateVal(0, 0, 0.72, fMix, sMix);
          var riseAmp = blendStateVal(2.2, 2.2, 4.5, fMix, sMix);
          var perim = (fw + fh) * 2;
          var safeMinX = SAFE_MARGIN + 4;
          var safeMaxX = Math.max(safeMinX + 4, boxW - SAFE_MARGIN - 4);
          var safeMinY = SAFE_MARGIN + 4;
          var safeMaxY = Math.max(safeMinY + 4, boxH - SAFE_MARGIN - 4);

          for (var i = 0; i < cinders.length; i += 1) {
            var p = cinders[i];
            var scaleEnv = i < 3 ? cinderScalePrimary : cinderScaleExtra;
            if (scaleEnv <= 0.01) continue;
            var pt = (p.t + sim.cinderClock * p.speed) % 1;
            var dist = pt * perim;
            var px = fx;
            var py = fy;
            if (dist < fw) {
              px = fx + dist;
              py = fy - 3;
            } else if (dist < fw + fh) {
              px = fx + fw + 4;
              py = fy + (dist - fw);
            } else if (dist < fw * 2 + fh) {
              px = fx + fw - (dist - (fw + fh));
              py = fy + fh + 4;
            } else {
              px = fx - 4;
              py = fy + fh - (dist - (fw * 2 + fh));
            }
            var sway = Math.sin(sim.cinderSwayPhase + p.phase) * p.drift;
            var rise = -Math.abs(Math.sin(sim.tSec * 1.4 + p.phase)) * riseAmp;
            var ex = clampInsideCanvas(px + sway * 0.4, safeMinX, safeMaxX);
            var ey = clampInsideCanvas(py + rise, safeMinY, safeMaxY);
            var pAlpha = (0.32 + 0.36 * Math.sin(sim.tSec * 2.6 + p.phase)) * scaleEnv;
            var colRgb = p.warm ? '105, 12, 22' : '68, 6, 14';

            ctx.fillStyle = 'rgba(' + colRgb + ', ' + clamp(pAlpha, 0.02, 0.68).toFixed(3) + ')';
            ctx.beginPath?.();
            ctx.arc?.(ex, ey, p.size, 0, Math.PI * 2);
            ctx.fill?.();
          }
        }

        ctx.restore?.();
      });
    }

    function stopAnimLoop() {
      if (animRaf && cAF) {
        cAF(animRaf);
      }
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
      animTime += dt;
      stepSim(dt * 0.001);
      drawCanvasFrame();
      if (rAF) {
        animRaf = rAF(stepAnim);
      }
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
      var nextState = streaming ? 'streaming' : focused ? 'focus' : 'rest';
      if (nextState !== altarState) {
        altarState = nextState;
      }
      setAttrIfChanged(rootEl, 'data-altar-state', altarState);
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
      var sizeSig = boxW + ':' + boxH + ':' + dpr;
      var sizeChanged = sizeSig !== lastSizeSig;

      curRect = { left: rl, top: rt, width: rw, height: rh };
      curVisible = true;

      runGuardedMut(function () {
        setAttrIfChanged(rootEl, 'data-visible', '1');
        if (rootEl.style) {
          rootEl.style.display = 'block';
          if (rl !== lastPosL) {
            lastPosL = rl;
            rootEl.style.left = rl - PAD_X + 'px';
          }
          if (rt !== lastPosT) {
            lastPosT = rt;
            rootEl.style.top = rt - PAD_TOP + 'px';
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
          buildSvgGeometry(boxW, boxH);
        }
        updateStateAttr();
      });

      if (sizeChanged && frameCount > 0) {
        drawCanvasFrame();
      }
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
    var onPointerMove = function (ev) {
      if (disposed || !curVisible || !ev) return;
      var x = Number(ev.clientX);
      var y = Number(ev.clientY);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      pointerState.clientX = x;
      pointerState.clientY = y;
      pointerState.lastMoveAt = nowMs();
      pointerState.ageSec = 0;
      pointerState.active = true;
    };

    if (win && isFn(win.addEventListener)) {
      win.addEventListener('resize', onResize, { passive: true });
      win.addEventListener('scroll', onScroll, { passive: true, capture: true });
      win.addEventListener('pointermove', onPointerMove, { passive: true });
    }
    if (doc && isFn(doc.addEventListener)) {
      doc.addEventListener('focusin', onFocus, { passive: true, capture: true });
      doc.addEventListener('focusout', onFocus, { passive: true, capture: true });
      doc.addEventListener('visibilitychange', onVis, { passive: true });
    }

    applyLayout();

    function applyStyleUpdate(next) {
      var changed = false;
      if (next && typeof next === 'object') {
        if (next.streaming !== undefined) streaming = Boolean(next.streaming);
        if (next.reducedMotion !== undefined) reducedMotion = Boolean(next.reducedMotion);
        if (typeof next.performanceMode === 'string') performanceMode = next.performanceMode;
        if (typeof next.motionLevel === 'string') motionLevel = next.motionLevel;
        if (next.frameStyle !== undefined || next.composerFrameVariant !== undefined) {
          var nextStyle = next.frameStyle && typeof next.frameStyle === 'object' ? { ...next.frameStyle } : null;
          var nextVariant = typeof next.composerFrameVariant === 'string' ? next.composerFrameVariant : null;
          var nextArch = resolveBloodFrameArch(nextStyle, nextVariant);
          var prevJson = frameStyle ? JSON.stringify(frameStyle) : '';
          var nextJson = nextStyle ? JSON.stringify(nextStyle) : '';
          changed = nextArch !== frameArch || nextVariant !== frameVariant || nextJson !== prevJson;
          frameStyle = nextStyle;
          frameVariant = nextVariant;
          frameArch = nextArch;
          if (rootEl) {
            runGuardedMut(function () {
              setAttrIfChanged(rootEl, 'data-frame-arch', frameArch);
              if (frameVariant) setAttrIfChanged(rootEl, 'data-frame-variant', frameVariant);
              else rootEl.removeAttribute?.('data-frame-variant');
            });
          }
        }
      }
      return changed;
    }

    function sync(next) {
      if (disposed || isDestroyed()) return;
      var styleChanged = applyStyleUpdate(next);
      if (styleChanged) lastSizeSig = '';
      applyLayout();
      if (styleChanged && curVisible) drawCanvasFrame();
    }

    function setState(next) {
      if (disposed || isDestroyed()) return;
      var styleChanged = applyStyleUpdate(next);
      if (styleChanged) lastSizeSig = '';
      updateStateAttr();
      if (styleChanged && curVisible) drawCanvasFrame();
      ensureAnimRunning();
    }

    function advanceTime(dtMs) {
      if (disposed || isDestroyed() || !curVisible) return;
      var dt = Number(dtMs);
      if (Number.isFinite(dt) && dt > 0) {
        animTime += dt;
        stepSim(dt * 0.001);
      } else {
        stepSim(0);
      }
      drawCanvasFrame();
    }

    function getDebugState() {
      var chatState = getChatTentaclesState ? safe(getChatTentaclesState) || null : null;
      var exposedStyle = frameStyle ? { ...frameStyle, frameArch: frameStyle.frameArch || frameArch } : { frameArch: frameArch };
      var activeTentacleCount =
        !curVisible
          ? 0
          : frameArch === 'yharnam-blood-altar'
            ? tentacles.length
            : frameArch === 'great-ones-abyssal-frame'
              ? abyssalTentacles.length
              : 0;
      return {
        mounted: Boolean(rootEl && rootEl.isConnected),
        visible: curVisible,
        state: altarState,
        streaming: streaming,
        animating: isAnimActive(),
        frameCount: frameCount,
        targetFps: resolveTargetFps(performanceMode, motionLevel),
        tentacleCount: activeTentacleCount,
        coilingMode: COILING_MODE,
        bloodDropCount: curVisible && frameArch === 'yharnam-blood-altar' ? bloodDrops.length : 0,
        tentacleBloodDropCount: curVisible && frameArch === 'yharnam-blood-altar' ? tentacleBloodDrops.length : 0,
        rivuletCount: curVisible && frameArch === 'yharnam-blood-altar' ? tentacleRivulets.length : 0,
        pointerActive: pointerState.active,
        chatOrnamentsReady: chatOrnamentsReady,
        frameArch: frameArch,
        frameVariant: frameVariant,
        frameStyle: exposedStyle,
        composerFound: Boolean(anchorEl && anchorEl.isConnected),
        rect: curVisible ? { ...curRect } : null,
        canvasSize: canvasEl ? { width: canvasEl.width || 0, height: canvasEl.height || 0 } : { width: 0, height: 0 },
        motionSnapshot: curVisible ? lastMotionSnapshot : null,
        chatTentacles: chatState,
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
        win.removeEventListener('pointermove', onPointerMove);
      }
      if (doc && isFn(doc.removeEventListener)) {
        doc.removeEventListener('focusin', onFocus, { capture: true });
        doc.removeEventListener('focusout', onFocus, { capture: true });
        doc.removeEventListener('visibilitychange', onVis);
      }
      runGuardedMut(function () {
        if (rootEl) safe(function () { rootEl.remove?.(); });
        var stale = doc.getElementById?.(ALTAR_ID);
        if (stale) safe(function () { stale.remove?.(); });
      });
      clearChatOrnamentVars(doc, runGuardedMut);
      chatOrnamentsReady = false;
      chatOrnamentSprites = null;
      rootEl = null;
      canvasEl = null;
      ctx = null;
      skinPattern = null;
      svgEl = null;
      anchorEl = null;
      curVisible = false;
      pointerState.active = false;
    }

    return {
      sync: sync,
      updateConfig: sync,
      setState: setState,
      advanceTime: advanceTime,
      getState: getDebugState,
      getDebugState: getDebugState,
      dispose: dispose,
    };
  }

  var BLOOD_PRIMITIVES = Object.freeze({
    clamp: clamp,
    lerp: lerp,
    smoothstep: smoothstep,
    expSmoothFactor: expSmoothFactor,
    blendStateVal: blendStateVal,
    createBloodSimState: createBloodSimState,
    stepBloodSimState: stepBloodSimState,
    clampInsideCanvas: clampInsideCanvas,
    traceRoundedRect: traceRoundedRect,
    createMulberry32: createMulberry32,
    buildSkinGrainPattern: buildSkinGrainPattern,
    evalCentripetalCatmullRom: evalCentripetalCatmullRom,
    buildDynamicSpans: buildDynamicSpans,
    sampleSplineGeometry: sampleSplineGeometry,
    drawTentacleSpan: drawTentacleSpan,
    drawTentacleBloodRivulets: drawTentacleBloodRivulets,
    drawDetachedOxbloodDroplet: drawDetachedOxbloodDroplet,
    paintOxbloodSeepagePatch: paintOxbloodSeepagePatch,
    paintOxbloodRunnel: paintOxbloodRunnel,
    drawMeniscusBloodDrop: drawMeniscusBloodDrop,
    drawCornerClasp: drawCornerClasp,
    ABYSSAL_TENTACLE_PALETTE: ABYSSAL_TENTACLE_PALETTE,
    resolveBloodFrameArch: resolveBloodFrameArch,
    drawBeastCornerClasp: drawBeastCornerClasp,
    drawOuterGodCornerRing: drawOuterGodCornerRing,
    drawGreatOneCornerCrown: drawGreatOneCornerCrown,
    drawInsightEye: drawInsightEye,
    drawStarSparkle: drawStarSparkle,
    resolveTargetFps: resolveTargetFps,
  });

  return Object.freeze({
    ALTAR_ID: ALTAR_ID,
    PAD_X: PAD_X,
    PAD_TOP: PAD_TOP,
    PAD_BOTTOM: PAD_BOTTOM,
    SAFE_MARGIN: SAFE_MARGIN,
    COILING_MODE: COILING_MODE,
    CHAT_ORNAMENT_PROPS: CHAT_ORNAMENT_PROPS,
    BLOOD_PRIMITIVES: BLOOD_PRIMITIVES,
    buildChatOrnamentDataUris: buildChatOrnamentDataUris,
    clearChatOrnamentVars: clearChatOrnamentVars,
    createComposerAltarController: createComposerAltarController,
  });
});
