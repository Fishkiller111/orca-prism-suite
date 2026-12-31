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
  var PAD_X = 78;
  var PAD_TOP = 50;
  var PAD_BOTTOM = 44;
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
      furSwayPhase: 0,
      furBreezePhase: 0,
      bloodDripClock: 0,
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
      sim.furSwayPhase += step * blendStateVal(1.35, 1.85, 2.75, f, s);
      sim.furBreezePhase += step * blendStateVal(0.55, 0.78, 1.15, f, s);
      sim.bloodDripClock += step * blendStateVal(0.85, 1.02, 1.28, f, s);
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

  function buildMaterialPatterns(doc, targetCtx) {
    if (!doc || !targetCtx) return null;
    var skinGrain = buildSkinGrainPattern(doc, targetCtx);

    // Hammered charred wrought iron + forge soot micro-pits (Beasts)
    var charredIron = createTilePattern(doc, targetCtx, 0x42454153, 64, function (c, rand, sz) {
      paintWrappedDabs(c, rand, sz, 62, 1.2, 4.2, function (r) {
        var t = r();
        return t < 0.48
          ? 'rgba(8, 5, 5, ' + (0.24 + r() * 0.22).toFixed(2) + ')'
          : t < 0.85
            ? 'rgba(42, 30, 26, ' + (0.18 + r() * 0.16).toFixed(2) + ')'
            : 'rgba(130, 106, 92, ' + (0.08 + r() * 0.08).toFixed(2) + ')';
      });
      paintTiledStreaks(c, rand, sz, 28, 2, 6, -0.35, 1.8, 0.6, function (r) {
        return r() > 0.45 ? 'rgba(6, 4, 4, 0.30)' : 'rgba(194, 166, 140, 0.12)';
      });
    });

    // Striated bleached bone-grain + longitudinal Haversian fissures (Beasts & Great Ones)
    var boneGrain = createTilePattern(doc, targetCtx, 0x424f4e45, 64, function (c, rand, sz) {
      paintWrappedDabs(c, rand, sz, 34, 1.0, 3.0, function (r) {
        return r() < 0.6
          ? 'rgba(56, 44, 34, ' + (0.10 + r() * 0.14).toFixed(2) + ')'
          : 'rgba(244, 232, 210, ' + (0.08 + r() * 0.10).toFixed(2) + ')';
      });
      paintTiledStreaks(c, rand, sz, 44, 5, 14, 0.18, 0.28, 0.55, function (r) {
        return r() > 0.38 ? 'rgba(48, 36, 28, 0.24)' : 'rgba(248, 240, 224, 0.18)';
      });
    });

    // Brushed tarnished antique silver + fine astral patina (Outer Gods)
    var tarnishedSilver = createTilePattern(doc, targetCtx, 0x53494c56, 64, function (c, rand, sz) {
      paintWrappedDabs(c, rand, sz, 32, 1.2, 3.6, function (r) {
        return r() < 0.55
          ? 'rgba(20, 22, 48, ' + (0.14 + r() * 0.14).toFixed(2) + ')'
          : 'rgba(226, 232, 240, ' + (0.07 + r() * 0.09).toFixed(2) + ')';
      });
      paintTiledStreaks(c, rand, sz, 48, 6, 16, 0.05, 0.18, 0.45, function (r) {
        return r() > 0.42 ? 'rgba(226, 232, 240, 0.16)' : 'rgba(30, 41, 68, 0.22)';
      });
    });

    // Deep starry nebula micro-shimmer (Outer Gods lancet glass & eclipse core)
    var nebulaGrain = createTilePattern(doc, targetCtx, 0x4e454255, 64, function (c, rand, sz) {
      paintWrappedDabs(c, rand, sz, 40, 2.2, 7.0, function (r) {
        var t = r();
        return t < 0.45
          ? 'rgba(79, 70, 229, ' + (0.08 + r() * 0.10).toFixed(2) + ')'
          : t < 0.8
            ? 'rgba(139, 92, 246, ' + (0.06 + r() * 0.09).toFixed(2) + ')'
            : 'rgba(56, 189, 248, ' + (0.05 + r() * 0.07).toFixed(2) + ')';
      });
      paintWrappedDabs(c, rand, sz, 22, 0.35, 0.75, function (r) {
        return r() > 0.35 ? 'rgba(226, 232, 240, 0.55)' : 'rgba(103, 232, 249, 0.62)';
      });
    });

    // Wet mottled bruised-lavender & ocean-teal abyssal skin-grain (Great Ones tentacles)
    var abyssalSkin = createTilePattern(doc, targetCtx, 0x41425953, 64, function (c, rand, sz) {
      paintWrappedDabs(c, rand, sz, 56, 1.4, 4.4, function (r) {
        var t = r();
        return t < 0.40
          ? 'rgba(7, 22, 26, ' + (0.20 + r() * 0.18).toFixed(2) + ')'
          : t < 0.76
            ? 'rgba(76, 54, 99, ' + (0.16 + r() * 0.16).toFixed(2) + ')'
            : 'rgba(94, 234, 212, ' + (0.07 + r() * 0.09).toFixed(2) + ')';
      });
      paintTiledStreaks(c, rand, sz, 26, 3, 7, 0.25, 0.9, 0.6, function (r) {
        return r() > 0.42 ? 'rgba(5, 18, 22, 0.28)' : 'rgba(153, 246, 228, 0.14)';
      });
    });

    // Calcified pitted ancient coral-bone & micro-barnacle texture (Great Ones)
    var calcifiedCoral = createTilePattern(doc, targetCtx, 0x434f5241, 64, function (c, rand, sz) {
      paintWrappedDabs(c, rand, sz, 50, 0.9, 2.8, function (r) {
        var t = r();
        return t < 0.46
          ? 'rgba(38, 32, 24, ' + (0.16 + r() * 0.18).toFixed(2) + ')'
          : t < 0.82
            ? 'rgba(154, 143, 120, ' + (0.12 + r() * 0.12).toFixed(2) + ')'
            : 'rgba(239, 232, 214, ' + (0.10 + r() * 0.12).toFixed(2) + ')';
      });
      paintTiledStreaks(c, rand, sz, 22, 2, 6, 0.4, 1.4, 0.55, function (r) {
        return r() > 0.5 ? 'rgba(28, 24, 19, 0.24)' : 'rgba(245, 240, 226, 0.16)';
      });
    });

    return {
      skinGrain: skinGrain,
      charredIron: charredIron,
      boneGrain: boneGrain,
      tarnishedSilver: tarnishedSilver,
      nebulaGrain: nebulaGrain,
      abyssalSkin: abyssalSkin,
      calcifiedCoral: calcifiedCoral,
    };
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
    bodyP2: 'rgba(22, 34, 48, 0.98)',
    bodyP1: 'rgba(14, 24, 34, 0.98)',
    coreP2: 'rgba(38, 96, 106, 0.95)',
    coreP1: 'rgba(26, 68, 76, 0.91)',
    ridgeP2: 'rgba(88, 64, 118, 0.84)',
    ridgeP1: 'rgba(64, 46, 88, 0.74)',
    ventralStroke: 'rgba(4, 14, 18, 0.90)',
    glazeRgb: '45, 212, 191',
    creaseDark: 'rgba(6, 18, 22, ',
    creaseLight: 'rgba(186, 246, 236, ',
    moistRgb: '192, 244, 236',
    glintRgb: '238, 224, 184',
    cupOuter: 'rgba(8, 20, 26, 0.88)',
    cupCollar: 'rgba(64, 134, 140, 0.90)',
    cupInner: 'rgba(5, 14, 18, 0.95)',
    cupRimRgb: '214, 244, 236',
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

  function drawIronRivet(ctx, x, y, r, hiCol, midCol, darkCol) {
    if (!ctx) return;
    ctx.save?.();
    ctx.fillStyle = 'rgba(3, 2, 3, 0.78)';
    ctx.beginPath?.();
    ctx.arc?.(x + 0.35, y + 0.45, r + 0.6, 0, Math.PI * 2);
    ctx.fill?.();

    if (isFn(ctx.createRadialGradient)) {
      var rg = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, 0.1, x, y, r);
      rg.addColorStop(0, hiCol);
      rg.addColorStop(0.55, midCol);
      rg.addColorStop(1, darkCol);
      ctx.fillStyle = rg;
    } else {
      ctx.fillStyle = midCol;
    }
    ctx.beginPath?.();
    ctx.arc?.(x, y, r, 0, Math.PI * 2);
    ctx.fill?.();

    ctx.strokeStyle = 'rgba(245, 236, 224, 0.38)';
    ctx.lineWidth = 0.55;
    ctx.beginPath?.();
    ctx.arc?.(x, y, r * 0.76, Math.PI * 0.95, Math.PI * 1.65);
    ctx.stroke?.();
    ctx.restore?.();
  }

  function drawForgedChainLink3D(ctx, cx, cy, angle, rx, ry, thick, isFaceOn, emberMix) {
    if (!ctx) return;
    ctx.save?.();
    ctx.translate?.(cx, cy);
    ctx.rotate?.(angle);
    var emA = clamp(0.14 + 0.24 * (emberMix || 0), 0.08, 0.42);
    if (isFaceOn) {
      // Cast wall shadow
      ctx.beginPath?.();
      ctx.ellipse?.(0.9, 1.2, rx, ry, 0, 0, Math.PI * 2);
      ctx.lineWidth = thick + 1.5;
      ctx.strokeStyle = 'rgba(3, 2, 2, 0.72)';
      ctx.stroke?.();

      // Cylindrical forged dark-iron body
      var lg = isFn(ctx.createLinearGradient) ? ctx.createLinearGradient(-rx, -ry, rx, ry) : null;
      if (lg) {
        lg.addColorStop(0, '#6a5b54');
        lg.addColorStop(0.32, '#342926');
        lg.addColorStop(0.72, '#171110');
        lg.addColorStop(1, '#080505');
      }
      ctx.beginPath?.();
      ctx.ellipse?.(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.lineWidth = thick;
      ctx.strokeStyle = lg || '#2a201d';
      ctx.stroke?.();

      // Inner dark soot crevice
      ctx.beginPath?.();
      ctx.ellipse?.(0, 0, Math.max(0.8, rx - thick * 0.48), Math.max(1.2, ry - thick * 0.48), 0, 0, Math.PI * 2);
      ctx.lineWidth = 0.7;
      ctx.strokeStyle = 'rgba(4, 2, 2, 0.85)';
      ctx.stroke?.();

      // Top-left steel specular catchlight + subtle furnace rim bounce
      ctx.beginPath?.();
      ctx.ellipse?.(0, 0, rx, ry, 0, Math.PI * 0.94, Math.PI * 1.65);
      ctx.lineWidth = Math.max(0.65, thick * 0.34);
      ctx.strokeStyle = 'rgba(214, 198, 178, 0.56)';
      ctx.stroke?.();

      ctx.beginPath?.();
      ctx.ellipse?.(0, 0, rx, ry, 0, Math.PI * 0.05, Math.PI * 0.55);
      ctx.lineWidth = 0.6;
      ctx.strokeStyle = 'rgba(249, 115, 22, ' + emA.toFixed(2) + ')';
      ctx.stroke?.();
    } else {
      // Edge-on interlocking forged link bar
      ctx.fillStyle = 'rgba(3, 2, 2, 0.70)';
      ctx.beginPath?.();
      traceRoundedRect(ctx, -thick * 0.65 + 0.8, -ry + 0.9, thick * 1.35, ry * 2, thick * 0.55);
      ctx.fill?.();

      var bg = isFn(ctx.createLinearGradient) ? ctx.createLinearGradient(-thick, 0, thick, 0) : null;
      if (bg) {
        bg.addColorStop(0, '#857369');
        bg.addColorStop(0.45, '#332724');
        bg.addColorStop(1, '#0c0808');
      }
      ctx.fillStyle = bg || '#332724';
      ctx.beginPath?.();
      traceRoundedRect(ctx, -thick * 0.65, -ry, thick * 1.35, ry * 2, thick * 0.55);
      ctx.fill?.();
      ctx.lineWidth = 0.65;
      ctx.strokeStyle = 'rgba(8, 5, 5, 0.88)';
      ctx.stroke?.();

      // Highlight strip along left shoulder
      ctx.strokeStyle = 'rgba(222, 208, 188, 0.45)';
      ctx.lineWidth = 0.6;
      ctx.beginPath?.();
      ctx.moveTo?.(-thick * 0.32, -ry * 0.72);
      ctx.lineTo?.(-thick * 0.32, ry * 0.72);
      ctx.stroke?.();
    }
    ctx.restore?.();
  }

  function drawTaperedBoneHorn(ctx, p0, cp, p1, wBase, wMid, wTip, bonePattern, grooveCount, shadowOff) {
    if (!ctx) return;
    var steps = 14;
    var sx = [];
    var sy = [];
    var lx = [];
    var ly = [];
    var rx = [];
    var ry = [];
    var hx = [];
    var hy = [];
    for (var i = 0; i <= steps; i += 1) {
      var t = i / steps;
      var omt = 1 - t;
      var x = omt * omt * p0.x + 2 * omt * t * cp.x + t * t * p1.x;
      var y = omt * omt * p0.y + 2 * omt * t * cp.y + t * t * p1.y;
      var tx = 2 * omt * (cp.x - p0.x) + 2 * t * (p1.x - cp.x);
      var ty = 2 * omt * (cp.y - p0.y) + 2 * t * (p1.y - cp.y);
      var d = Math.hypot(tx, ty) || 1;
      var nx = -ty / d;
      var ny = tx / d;
      var w = t < 0.45 ? lerp(wBase, wMid, t / 0.45) : lerp(wMid, wTip, (t - 0.45) / 0.55);
      sx.push(x);
      sy.push(y);
      lx.push(x + nx * w);
      ly.push(y + ny * w);
      rx.push(x - nx * w);
      ry.push(y - ny * w);
      var litSign = (nx * -0.55 + ny * -0.85) >= 0 ? 1 : -1;
      hx.push(x + nx * litSign * w * 0.56);
      hy.push(y + ny * litSign * w * 0.56);
    }

    function traceHorn(ox, oy) {
      ctx.beginPath?.();
      ctx.moveTo?.(lx[0] + ox, ly[0] + oy);
      for (var a = 1; a <= steps; a += 1) ctx.lineTo?.(lx[a] + ox, ly[a] + oy);
      ctx.lineTo?.(p1.x + ox, p1.y + oy);
      for (var b = steps; b >= 0; b -= 1) ctx.lineTo?.(rx[b] + ox, ry[b] + oy);
      ctx.closePath?.();
    }

    // Cast shadow
    var shX = shadowOff ? shadowOff.x : 1.0;
    var shY = shadowOff ? shadowOff.y : 1.6;
    ctx.fillStyle = 'rgba(4, 2, 2, 0.72)';
    traceHorn(shX, shY);
    ctx.fill?.();

    // Base bone gradient
    var bg = isFn(ctx.createLinearGradient) ? ctx.createLinearGradient(p0.x, p0.y, p1.x, p1.y) : null;
    if (bg) {
      bg.addColorStop(0, '#46372c');
      bg.addColorStop(0.38, '#a69278');
      bg.addColorStop(0.78, '#dfd2bc');
      bg.addColorStop(1, '#786856');
    }
    ctx.fillStyle = bg || '#b8a48a';
    traceHorn(0, 0);
    ctx.fill?.();

    if (bonePattern) {
      ctx.save?.();
      ctx.globalAlpha = 0.34;
      ctx.fillStyle = bonePattern;
      traceHorn(0, 0);
      ctx.fill?.();
      ctx.restore?.();
    }

    ctx.strokeStyle = 'rgba(26, 18, 14, 0.88)';
    ctx.lineWidth = 0.75;
    traceHorn(0, 0);
    ctx.stroke?.();

    // Longitudinal bone grooves
    var gc = grooveCount || 2;
    for (var g = 0; g < gc; g += 1) {
      var bias = gc === 1 ? 0 : (g === 0 ? -0.32 : 0.28);
      ctx.strokeStyle = 'rgba(38, 28, 20, 0.56)';
      ctx.lineWidth = 0.55;
      ctx.beginPath?.();
      for (var k = 1; k < steps - 1; k += 1) {
        var gx = lerp(sx[k], lx[k], bias + 0.5) * 0.5 + sx[k] * 0.5;
        var gy = lerp(sy[k], ly[k], bias + 0.5) * 0.5 + sy[k] * 0.5;
        if (k === 1) ctx.moveTo?.(gx, gy);
        else ctx.lineTo?.(gx, gy);
      }
      ctx.stroke?.();
    }

    // Ivory-ash dorsal catchlight ridge
    ctx.strokeStyle = 'rgba(244, 234, 214, 0.62)';
    ctx.lineWidth = 0.72;
    ctx.lineCap = 'round';
    ctx.beginPath?.();
    ctx.moveTo?.(hx[1], hy[1]);
    for (var h = 2; h <= steps - 1; h += 1) ctx.lineTo?.(hx[h], hy[h]);
    ctx.stroke?.();
  }

  function drawFrayedBandageStrip(ctx, x0, y0, x1, y1, halfW, bloodSoak) {
    if (!ctx) return;
    var dx = x1 - x0;
    var dy = y1 - y0;
    var len = Math.hypot(dx, dy) || 1;
    var nx = -dy / len;
    var ny = dx / len;
    var mx = (x0 + x1) * 0.5 + nx * 0.9;
    var my = (y0 + y1) * 0.5 + ny * 0.9;

    ctx.save?.();
    // Cast cloth shadow
    ctx.fillStyle = 'rgba(5, 2, 3, 0.65)';
    ctx.beginPath?.();
    ctx.moveTo?.(x0 + nx * halfW + 0.7, y0 + ny * halfW + 0.9);
    ctx.quadraticCurveTo?.(mx + nx * halfW + 0.7, my + ny * halfW + 0.9, x1 + nx * halfW + 0.7, y1 + ny * halfW + 0.9);
    ctx.lineTo?.(x1 - nx * halfW + 0.7, y1 - ny * halfW + 0.9);
    ctx.quadraticCurveTo?.(mx - nx * halfW + 0.7, my - ny * halfW + 0.9, x0 - nx * halfW + 0.7, y0 - ny * halfW + 0.9);
    ctx.closePath?.();
    ctx.fill?.();

    // Aged Healing Church linen gradient
    var cg = isFn(ctx.createLinearGradient)
      ? ctx.createLinearGradient(x0 + nx * halfW, y0 + ny * halfW, x1 - nx * halfW, y1 - ny * halfW)
      : null;
    if (cg) {
      cg.addColorStop(0, '#cbbca4');
      cg.addColorStop(0.5, '#9d8974');
      cg.addColorStop(1, '#645243');
    }
    ctx.fillStyle = cg || '#a38f79';
    ctx.beginPath?.();
    ctx.moveTo?.(x0 + nx * halfW, y0 + ny * halfW);
    ctx.quadraticCurveTo?.(mx + nx * halfW, my + ny * halfW, x1 + nx * halfW, y1 + ny * halfW);
    ctx.lineTo?.(x1 + nx * (halfW * 0.2), y1 + ny * (halfW * 0.2));
    ctx.lineTo?.(x1 - nx * (halfW * 0.35), y1 - ny * (halfW * 0.35));
    ctx.lineTo?.(x1 - nx * halfW, y1 - ny * halfW);
    ctx.quadraticCurveTo?.(mx - nx * halfW, my - ny * halfW, x0 - nx * halfW, y0 - ny * halfW);
    ctx.closePath?.();
    ctx.fill?.();

    // Beer-Lambert dried arterial oxblood soaking along torn bandage hem
    if (bloodSoak > 0.05) {
      var bg = isFn(ctx.createLinearGradient) ? ctx.createLinearGradient(x0, y0, x1, y1) : null;
      if (bg) {
        bg.addColorStop(0, 'rgba(34, 4, 7, ' + (0.76 * bloodSoak).toFixed(2) + ')');
        bg.addColorStop(0.45, 'rgba(72, 8, 12, ' + (0.62 * bloodSoak).toFixed(2) + ')');
        bg.addColorStop(1, 'rgba(26, 3, 5, ' + (0.86 * bloodSoak).toFixed(2) + ')');
      }
      ctx.fillStyle = bg || 'rgba(56, 6, 10, 0.72)';
      ctx.beginPath?.();
      ctx.moveTo?.(x0 - nx * halfW * 0.15, y0 - ny * halfW * 0.15);
      ctx.quadraticCurveTo?.(mx - nx * halfW * 0.35, my - ny * halfW * 0.35, x1 - nx * halfW * 0.25, y1 - ny * halfW * 0.25);
      ctx.lineTo?.(x1 - nx * halfW, y1 - ny * halfW);
      ctx.quadraticCurveTo?.(mx - nx * halfW, my - ny * halfW, x0 - nx * halfW, y0 - ny * halfW);
      ctx.closePath?.();
      ctx.fill?.();
    }

    // Crisp woven linen crease & dark edge thread
    ctx.strokeStyle = 'rgba(24, 14, 10, 0.82)';
    ctx.lineWidth = 0.6;
    ctx.stroke?.();
    ctx.strokeStyle = 'rgba(232, 220, 200, 0.36)';
    ctx.lineWidth = 0.5;
    ctx.beginPath?.();
    ctx.moveTo?.(x0 + nx * (halfW * 0.62), y0 + ny * (halfW * 0.62));
    ctx.quadraticCurveTo?.(mx + nx * (halfW * 0.62), my + ny * (halfW * 0.62), x1 + nx * (halfW * 0.62), y1 + ny * (halfW * 0.62));
    ctx.stroke?.();
    ctx.restore?.();
  }

  function drawInsightEye(ctx, cx, cy, rx, ry, irisColor, glowColor, dilateMix, gazeX, gazeY, rimStroke) {
    if (!ctx) return;
    ctx.save?.();
    // Deep recessed anatomical orbital cavity shadow
    ctx.fillStyle = 'rgba(3, 3, 9, 0.96)';
    ctx.beginPath?.();
    ctx.ellipse?.(cx, cy + 0.35, rx + 1.5, ry + 1.35, 0, 0, Math.PI * 2);
    ctx.fill?.();

    // Corneal dome radial depth gradient
    if (isFn(ctx.createRadialGradient)) {
      var eg = ctx.createRadialGradient(cx + gazeX * 0.45, cy + gazeY * 0.45, 0.2, cx, cy, rx * 1.12);
      eg.addColorStop(0, glowColor);
      eg.addColorStop(0.36, irisColor);
      eg.addColorStop(0.82, 'rgba(14, 12, 34, 0.94)');
      eg.addColorStop(1, 'rgba(4, 3, 12, 0.98)');
      ctx.fillStyle = eg;
    } else {
      ctx.fillStyle = irisColor;
    }
    ctx.beginPath?.();
    ctx.ellipse?.(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill?.();

    // Finely striated radial iris fibers (16 spokes inside corneal ellipse)
    ctx.save?.();
    if (isFn(ctx.clip)) {
      ctx.beginPath?.();
      ctx.ellipse?.(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.clip?.();
    }
    var px = cx + gazeX * 0.72;
    var py = cy + gazeY * 0.72;
    var fiberCount = rx >= 4.2 ? 18 : 12;
    for (var fi = 0; fi < fiberCount; fi += 1) {
      var ang = (fi / fiberCount) * Math.PI * 2;
      ctx.strokeStyle = fi % 2 === 0 ? 'rgba(255, 255, 255, 0.22)' : 'rgba(6, 5, 16, 0.38)';
      ctx.lineWidth = rx >= 4.2 ? 0.48 : 0.36;
      ctx.beginPath?.();
      ctx.moveTo?.(px + Math.cos(ang) * rx * 0.18, py + Math.sin(ang) * ry * 0.18);
      ctx.lineTo?.(cx + Math.cos(ang) * rx * 0.96, cy + Math.sin(ang) * ry * 0.96);
      ctx.stroke?.();
    }

    // Upper eyelid ambient occlusion shadow over top of wet cornea
    ctx.fillStyle = 'rgba(4, 3, 12, 0.36)';
    ctx.beginPath?.();
    ctx.ellipse?.(cx, cy - ry * 0.72, rx * 1.05, ry * 0.55, 0, 0, Math.PI * 2);
    ctx.fill?.();

    // Vertical eldritch slit pupil with subtle luminous inner rim
    var slitHalfW = clamp(rx * lerp(0.13, 0.28, dilateMix), 0.45, rx * 0.44);
    var slitHalfH = ry * lerp(0.74, 0.88, dilateMix);
    ctx.strokeStyle = glowColor;
    ctx.lineWidth = 0.65;
    ctx.fillStyle = '#030207';
    ctx.beginPath?.();
    ctx.moveTo?.(px, py - slitHalfH);
    ctx.quadraticCurveTo?.(px + slitHalfW * 1.45, py, px, py + slitHalfH);
    ctx.quadraticCurveTo?.(px - slitHalfW * 1.45, py, px, py - slitHalfH);
    ctx.closePath?.();
    ctx.fill?.();
    ctx.stroke?.();

    // Curved wet corneal crescent specular reflection + tiny opposite refraction glint
    ctx.strokeStyle = 'rgba(248, 252, 255, 0.86)';
    ctx.lineWidth = Math.max(0.55, rx * 0.14);
    ctx.lineCap = 'round';
    ctx.beginPath?.();
    ctx.ellipse?.(cx, cy, rx * 0.68, ry * 0.64, -0.18, Math.PI * 1.06, Math.PI * 1.48);
    ctx.stroke?.();

    ctx.fillStyle = 'rgba(220, 240, 255, 0.58)';
    ctx.beginPath?.();
    ctx.arc?.(cx + rx * 0.34, cy + ry * 0.28, Math.max(0.38, rx * 0.09), 0, Math.PI * 2);
    ctx.fill?.();
    ctx.restore?.();

    // Carved orbital socket bezel rim
    if (rimStroke) {
      ctx.strokeStyle = rimStroke;
      ctx.lineWidth = 0.9;
      ctx.beginPath?.();
      ctx.ellipse?.(cx, cy, rx + 0.55, ry + 0.45, 0, 0, Math.PI * 2);
      ctx.stroke?.();
    }
    ctx.restore?.();
  }

  function createBeastFurStrands(seedNum) {
    var rand = createMulberry32(seedNum || 0x42454153);
    var strands = [];
    // Layer 0: deep dark undercoat clumps (~72); Layer 1: mid-pelage wolf-umber/ash locks (~96); Layer 2: silver-ash guard hairs & blood-clotted tips (~60)
    function pushStrand(zone, u, layer, len, baseW, baseAng, curl, tone, bloodClot, swayAmp) {
      strands.push({
        id: 'fur_' + strands.length,
        zone: zone,
        u: u,
        layer: layer,
        len: len,
        baseW: baseW,
        baseAng: baseAng,
        curl: curl,
        tone: tone,
        bloodClot: bloodClot,
        swayAmp: swayAmp,
        freq: 0.78 + rand() * 0.68,
        phase: rand() * Math.PI * 2,
        zoneSeed: rand() * Math.PI * 2,
      });
    }

    // 1. Four Corner Feral Pelt Clusters (30 strands per corner = 120)
    var corners = ['TL', 'TR', 'BL', 'BR'];
    for (var ci = 0; ci < corners.length; ci += 1) {
      var cz = corners[ci];
      var isTop = cz[0] === 'T';
      var isLeft = cz[1] === 'L';
      for (var k = 0; k < 30; k += 1) {
        var layer = k < 9 ? 0 : k < 21 ? 1 : 2;
        var frac = k / 29;
        // Fan outward along outer flank & corner; harmonically tapered to match top/bottom pelage
        var sx = isLeft ? -1 : 1;
        var sy = isTop ? -1 : 1;
        var spreadAng = lerp(-0.22, 1.52, frac) + (rand() - 0.5) * 0.24;
        var dx = sx * Math.cos(spreadAng);
        var dy = sy * Math.sin(spreadAng);
        if (!isTop) {
          // Keep bottom-corner fur compact vertically to clear status bar while blending into bottom rail
          dy = dy * 0.40 + 0.28;
          dx = dx * 1.06;
        }
        var ang = Math.atan2(dy, dx);
        var maxL = !isTop ? (layer === 0 ? 22 : layer === 1 ? 26 : 21) : (layer === 0 ? 24 : layer === 1 ? 28 : 23);
        var len = lerp(12, maxL, rand());
        var baseW = layer === 0 ? lerp(2.5, 3.9, rand()) : layer === 1 ? lerp(1.35, 2.4, rand()) : lerp(0.68, 1.2, rand());
        var curl = (rand() - 0.5) * 0.54 + (isLeft ? 0.16 : -0.16);
        var bloodClot = rand() < 0.48 ? 0.56 + rand() * 0.44 : rand() * 0.35;
        pushStrand(cz, frac, layer, len, baseW, ang, curl, rand(), bloodClot, lerp(1.5, 3.1, rand()));
      }
    }

    // 2. Left & Right Cascading Flank Pelts (38 strands per side = 76, harmonically tapered to ~18-20px visual mass)
    for (var sideIdx = 0; sideIdx < 2; sideIdx += 1) {
      var fZone = sideIdx === 0 ? 'L_FLANK' : 'R_FLANK';
      var sSign = sideIdx === 0 ? -1 : 1;
      for (var fi = 0; fi < 38; fi += 1) {
        var flayer = fi < 11 ? 0 : fi < 27 ? 1 : 2;
        var fu = lerp(0.05, 0.95, fi / 37) + (rand() - 0.5) * 0.04;
        // Ragged wild angle sweeping outward & downward like Cleric Beast shoulder mane
        var outBias = lerp(0.56, 1.12, rand());
        var downBias = lerp(0.36, 1.08, rand());
        var fang = Math.atan2(downBias, sSign * outBias);
        var flen = flayer === 0 ? lerp(14, 22, rand()) : flayer === 1 ? lerp(15, 25, rand()) : lerp(12, 20, rand());
        var fwBase = flayer === 0 ? lerp(2.6, 4.0, rand()) : flayer === 1 ? lerp(1.4, 2.4, rand()) : lerp(0.68, 1.25, rand());
        var fcurl = sSign * lerp(0.10, 0.40, rand()) + (rand() - 0.5) * 0.26;
        var fblood = rand() < 0.52 ? 0.58 + rand() * 0.42 : rand() * 0.38;
        pushStrand(fZone, clamp(fu, 0.04, 0.96), flayer, flen, fwBase, fang, fcurl, rand(), fblood, lerp(1.6, 3.3, rand()));
      }
    }

    // 3. Top & Bottom Continuous Full-Width 3-Stratum Wolf-Mane Pelts (180 top, 180 bottom = 360)
    for (var ti = 0; ti < 180; ti += 1) {
      var tlayer = ti < 54 ? 0 : ti < 134 ? 1 : 2;
      var tu = lerp(0.02, 0.98, ti / 179) + (rand() - 0.5) * 0.007;
      tu = clamp(tu, 0.02, 0.98);
      var nearTopCenter = Math.abs(tu - 0.5) < 0.085;
      var topClump = 0.78 + 0.30 * (0.5 + 0.5 * Math.sin(tu * 29.0 + 0.7));
      // Sweeping tangential wolf-mane locks overlap tightly along rail; sleek behind jaw clasp (x=41.5%-58.5%), lush 11-16px elsewhere
      var tlen = nearTopCenter
        ? lerp(10.0, 14.5, rand())
        : (tlayer === 0 ? lerp(15.0, 22.0, rand()) : tlayer === 1 ? lerp(16.0, 24.0, rand()) : lerp(12.0, 18.5, rand())) * topClump;
      var topSweep = nearTopCenter ? lerp(0.95, 1.28, rand()) : lerp(0.76, 1.18, rand());
      var tang = -Math.PI * 0.5 + (tu < 0.5 ? -topSweep : topSweep) + (rand() - 0.5) * 0.32;
      var tw = tlayer === 0 ? lerp(3.0, 4.6, rand()) : tlayer === 1 ? lerp(1.5, 2.5, rand()) : lerp(0.55, 0.98, rand());
      var tblood = rand() < 0.34 ? 0.55 + rand() * 0.32 : 0.18;
      pushStrand('TOP', tu, tlayer, tlen, tw, tang, (rand() - 0.5) * 0.48, rand() * 0.78, tblood, lerp(1.1, 2.2, rand()));
    }
    for (var bi = 0; bi < 180; bi += 1) {
      var blayer = bi < 54 ? 0 : bi < 134 ? 1 : 2;
      var bu = lerp(0.02, 0.98, bi / 179) + (rand() - 0.5) * 0.007;
      bu = clamp(bu, 0.02, 0.98);
      // Open bottom middle (x = 32.5%..73.5%) flows fuller (11-16px clumps); status-bar zones (2%-32%, 74%-98%) weave densely along rim (<= 8.6px down)
      var inOpenBottomMid = bu >= 0.325 && bu <= 0.735;
      var botClump = 0.78 + 0.30 * (0.5 + 0.5 * Math.sin(bu * 27.0 + 1.9));
      var blen = inOpenBottomMid
        ? (blayer === 0 ? lerp(15.0, 22.0, rand()) : blayer === 1 ? lerp(16.0, 24.0, rand()) : lerp(12.5, 18.5, rand())) * botClump
        : (blayer === 0 ? lerp(13.5, 19.5, rand()) : blayer === 1 ? lerp(14.5, 21.0, rand()) : lerp(11.0, 16.0, rand()));
      var botSweep = inOpenBottomMid ? lerp(0.72, 1.15, rand()) : lerp(1.02, 1.30, rand());
      var bang = Math.PI * 0.5 + (bu < 0.5 ? -botSweep : botSweep) + (rand() - 0.5) * 0.28;
      var bw = blayer === 0 ? lerp(3.0, 4.5, rand()) : blayer === 1 ? lerp(1.5, 2.45, rand()) : lerp(0.55, 0.95, rand());
      var bblood = rand() < (inOpenBottomMid ? 0.40 : 0.30) ? 0.56 + rand() * 0.34 : 0.20;
      pushStrand('BOT', bu, blayer, blen, bw, bang, (rand() - 0.5) * 0.40, rand() * 0.78, bblood, inOpenBottomMid ? lerp(1.1, 2.2, rand()) : lerp(0.85, 1.65, rand()));
    }

    // Sort by layer once so draw loop runs strictly back-to-front (0 -> 1 -> 2)
    strands.sort(function (a, b) {
      return a.layer - b.layer;
    });
    return strands;
  }

  function createBeastDripEmitters(seedNum) {
    var rand = createMulberry32(seedNum || 0x44524950);
    // 21 staggered physical blood drip emitters anchored to corner claws, outer flank pelts, AND open bottom-center claws/fur (x=36%-64%)
    var defs = [
      // Left outer flank & top-left splayed claws (open space x < fx - 6, long gravity fall!)
      { id: 'BD_TL_claw1', kind: 'TL_CLAW', offX: -19.0, offY: 6.5, maxR: 3.60, fallDist: 76, speed: 0.142 },
      { id: 'BD_TL_claw2', kind: 'TL_CLAW', offX: -11.5, offY: 13.5, maxR: 3.25, fallDist: 62, speed: 0.168 },
      { id: 'BD_L_fur1', kind: 'L_FLANK', u: 0.28, offX: -21.0, offY: 14.0, maxR: 3.40, fallDist: 60, speed: 0.128 },
      { id: 'BD_L_fur2', kind: 'L_FLANK', u: 0.50, offX: -23.5, offY: 15.5, maxR: 3.70, fallDist: 50, speed: 0.154 },
      { id: 'BD_L_fur3', kind: 'L_FLANK', u: 0.72, offX: -20.0, offY: 12.5, maxR: 3.15, fallDist: 36, speed: 0.182 },
      { id: 'BD_BL_claw1', kind: 'BL_CLAW', offX: -19.5, offY: 1.5, maxR: 3.35, fallDist: 19, speed: 0.136 },
      { id: 'BD_BL_fur1', kind: 'BL_CLAW', offX: -12.0, offY: 5.0, maxR: 2.95, fallDist: 16, speed: 0.192 },

      // Right outer flank & top-right splayed claws (open space x > fx + fw + 6, long gravity fall!)
      { id: 'BD_TR_claw1', kind: 'TR_CLAW', offX: 19.5, offY: 7.0, maxR: 3.65, fallDist: 80, speed: 0.148 },
      { id: 'BD_TR_claw2', kind: 'TR_CLAW', offX: 12.0, offY: 14.0, maxR: 3.20, fallDist: 64, speed: 0.174 },
      { id: 'BD_R_fur1', kind: 'R_FLANK', u: 0.26, offX: 21.5, offY: 14.5, maxR: 3.45, fallDist: 62, speed: 0.132 },
      { id: 'BD_R_fur2', kind: 'R_FLANK', u: 0.48, offX: 24.0, offY: 16.0, maxR: 3.75, fallDist: 52, speed: 0.158 },
      { id: 'BD_R_fur3', kind: 'R_FLANK', u: 0.70, offX: 20.5, offY: 13.0, maxR: 3.20, fallDist: 38, speed: 0.186 },
      { id: 'BD_BR_claw1', kind: 'BR_CLAW', offX: 20.0, offY: 2.0, maxR: 3.40, fallDist: 19, speed: 0.140 },
      { id: 'BD_BR_fur1', kind: 'BR_CLAW', offX: 12.5, offY: 5.5, maxR: 3.00, fallDist: 16, speed: 0.196 },

      // Open Bottom-Center Claws & Blood-Matted Fur Tips (x = 36%..64%, completely clear of status bars, fading >= 22px inside canvas!)
      { id: 'BD_BM_claw1', kind: 'BOT_MID', u: 0.372, offX: 0, offY: 4.5, maxR: 3.10, fallDist: 12.5, speed: 0.144 },
      { id: 'BD_BM_claw2', kind: 'BOT_MID', u: 0.402, offX: 0, offY: 5.2, maxR: 2.85, fallDist: 12.0, speed: 0.172 },
      { id: 'BD_BM_fur1', kind: 'BOT_MID', u: 0.448, offX: 0, offY: 5.5, maxR: 3.15, fallDist: 11.8, speed: 0.136 },
      { id: 'BD_BM_fur2', kind: 'BOT_MID', u: 0.500, offX: 0, offY: 5.8, maxR: 3.30, fallDist: 11.5, speed: 0.162 },
      { id: 'BD_BM_fur3', kind: 'BOT_MID', u: 0.552, offX: 0, offY: 5.5, maxR: 3.15, fallDist: 11.8, speed: 0.150 },
      { id: 'BD_BM_claw3', kind: 'BOT_MID', u: 0.598, offX: 0, offY: 5.2, maxR: 2.90, fallDist: 12.0, speed: 0.180 },
      { id: 'BD_BM_claw4', kind: 'BOT_MID', u: 0.628, offX: 0, offY: 4.5, maxR: 3.10, fallDist: 12.5, speed: 0.140 },
    ];
    for (var i = 0; i < defs.length; i += 1) {
      defs[i].phaseOffset = (i / defs.length + rand() * 0.08) % 1;
      defs[i].swayPhase = rand() * Math.PI * 2;
    }
    return defs;
  }

  function pickFurColor(layer, tone, bloodClot) {
    if (layer === 0) {
      return tone < 0.45 ? '#160f0d' : tone < 0.8 ? '#231815' : '#2f211c';
    }
    if (layer === 1) {
      if (bloodClot > 0.60) {
        return tone < 0.5 ? '#420a0d' : '#5e0c12';
      }
      return tone < 0.34 ? '#3d2e28' : tone < 0.68 ? '#554138' : '#6c5347';
    }
    if (bloodClot > 0.64) {
      return tone < 0.5 ? '#680810' : '#850c15';
    }
    return tone < 0.45 ? '#8c7a6c' : tone < 0.82 ? '#a99787' : '#c4b2a1';
  }

  function drawTaperedFurLock(ctx, ax, ay, cx, cy, tx, ty, wBase, fillStyle, alpha, bloodGlaze) {
    if (!ctx) return;
    var dx = tx - ax;
    var dy = ty - ay;
    var len = Math.hypot(dx, dy) || 1;
    var nx = -dy / len;
    var ny = dx / len;
    var wMid = wBase * 0.46;

    ctx.save?.();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = fillStyle;
    ctx.beginPath?.();
    ctx.moveTo?.(ax + nx * wBase, ay + ny * wBase);
    ctx.quadraticCurveTo?.(cx + nx * wMid, cy + ny * wMid, tx, ty);
    ctx.quadraticCurveTo?.(cx - nx * wMid, cy - ny * wMid, ax - nx * wBase, ay - ny * wBase);
    ctx.closePath?.();
    ctx.fill?.();

    if (bloodGlaze > 0.54) {
      var mx = 0.25 * ax + 0.5 * cx + 0.25 * tx;
      var my = 0.25 * ay + 0.5 * cy + 0.25 * ty;
      var tipCtrlX = lerp(cx, tx, 0.55);
      var tipCtrlY = lerp(cy, ty, 0.55);
      ctx.globalAlpha = clamp(alpha * 0.92, 0, 0.96);
      ctx.fillStyle = bloodGlaze > 0.76 ? '#9e0e19' : '#56050b';
      ctx.beginPath?.();
      ctx.moveTo?.(mx + nx * wMid, my + ny * wMid);
      ctx.quadraticCurveTo?.(tipCtrlX + nx * (wMid * 0.45), tipCtrlY + ny * (wMid * 0.45), tx, ty);
      ctx.quadraticCurveTo?.(tipCtrlX - nx * (wMid * 0.45), tipCtrlY - ny * (wMid * 0.45), mx - nx * wMid, my - ny * wMid);
      ctx.closePath?.();
      ctx.fill?.();

      if (wBase >= 0.85 && bloodGlaze > 0.68) {
        ctx.strokeStyle = 'rgba(255, 222, 224, 0.58)';
        ctx.lineWidth = 0.56;
        ctx.lineCap = 'round';
        ctx.beginPath?.();
        ctx.moveTo?.(lerp(mx, tx, 0.16) + nx * (wMid * 0.28), lerp(my, ty, 0.16) + ny * (wMid * 0.28));
        ctx.lineTo?.(lerp(mx, tx, 0.74) + nx * (wMid * 0.12), lerp(my, ty, 0.74) + ny * (wMid * 0.12));
        ctx.stroke?.();
      }
    }
    ctx.restore?.();
  }

  function drawBeastFurCluster(ctx, cx, cy, count, radiusSpread, baseAng, spreadAng, minLen, maxLen, swayPhase, seedVal, alphaScale) {
    if (!ctx || count <= 0) return;
    var rand = createMulberry32(seedVal || 0x465552);
    var aSc = alphaScale !== undefined ? alphaScale : 1;
    for (var i = 0; i < count; i += 1) {
      var layer = i < count * 0.34 ? 0 : i < count * 0.74 ? 1 : 2;
      var frac = count > 1 ? i / (count - 1) : 0.5;
      var ang = baseAng + (frac - 0.5) * spreadAng + (rand() - 0.5) * 0.24;
      var off = (rand() - 0.5) * radiusSpread;
      var ax = cx + Math.cos(ang + Math.PI * 0.5) * off;
      var ay = cy + Math.sin(ang + Math.PI * 0.5) * off;
      var len = lerp(minLen, maxLen, rand());
      var freq = 0.8 + rand() * 0.65;
      var ph = rand() * Math.PI * 2;
      var sway = (Math.sin(swayPhase * freq + ph) * 0.7 + Math.sin(swayPhase * freq * 1.6 + ph * 1.3) * 0.3) * 1.65;
      var nx = -Math.sin(ang);
      var ny = Math.cos(ang);
      var tx = ax + Math.cos(ang) * len + nx * sway;
      var ty = ay + Math.sin(ang) * len + ny * sway;
      var curl = (rand() - 0.5) * len * 0.28;
      var cpx = lerp(ax, tx, 0.52) + nx * (curl + sway * 0.45);
      var cpy = lerp(ay, ty, 0.52) + ny * (curl + sway * 0.45);
      var wBase = layer === 0 ? lerp(1.7, 2.7, rand()) : layer === 1 ? lerp(0.95, 1.7, rand()) : lerp(0.45, 0.9, rand());
      var bloodClot = rand() < 0.46 ? 0.58 + rand() * 0.42 : 0.2;
      var tone = rand();
      var col = pickFurColor(layer, tone, bloodClot);
      var al = (layer === 0 ? 0.90 : layer === 1 ? 0.94 : 0.84) * aSc;
      drawTaperedFurLock(ctx, ax, ay, cpx, cpy, tx, ty, wBase, col, al, layer >= 1 ? bloodClot : 0);
    }
  }

  function drawBeastTalon(ctx, p0, cp, p1, wBase, wMid, bloodCover, bonePattern, shadowOff) {
    if (!ctx) return;
    var steps = 14;
    var sx = [];
    var sy = [];
    var lx = [];
    var ly = [];
    var rx = [];
    var ry = [];
    var hx = [];
    var hy = [];
    for (var i = 0; i <= steps; i += 1) {
      var t = i / steps;
      var omt = 1 - t;
      var x = omt * omt * p0.x + 2 * omt * t * cp.x + t * t * p1.x;
      var y = omt * omt * p0.y + 2 * omt * t * cp.y + t * t * p1.y;
      var tx = 2 * omt * (cp.x - p0.x) + 2 * t * (p1.x - cp.x);
      var ty = 2 * omt * (cp.y - p0.y) + 2 * t * (p1.y - cp.y);
      var d = Math.hypot(tx, ty) || 1;
      var nx = -ty / d;
      var ny = tx / d;
      var w = t < 0.42 ? lerp(wBase, wMid, t / 0.42) : lerp(wMid, 0.22, (t - 0.42) / 0.58);
      sx.push(x);
      sy.push(y);
      lx.push(x + nx * w);
      ly.push(y + ny * w);
      rx.push(x - nx * w);
      ry.push(y - ny * w);
      var litSign = (nx * -0.55 + ny * -0.85) >= 0 ? 1 : -1;
      hx.push(x + nx * litSign * w * 0.54);
      hy.push(y + ny * litSign * w * 0.54);
    }

    function traceTalon(ox, oy, kFrom) {
      var k0 = kFrom || 0;
      ctx.beginPath?.();
      ctx.moveTo?.(lx[k0] + ox, ly[k0] + oy);
      for (var a = k0 + 1; a <= steps; a += 1) ctx.lineTo?.(lx[a] + ox, ly[a] + oy);
      ctx.lineTo?.(p1.x + ox, p1.y + oy);
      for (var b = steps; b >= k0; b -= 1) ctx.lineTo?.(rx[b] + ox, ry[b] + oy);
      ctx.closePath?.();
    }

    // 1. Cast contact shadow underneath claw
    var shX = shadowOff ? shadowOff.x : 1.0;
    var shY = shadowOff ? shadowOff.y : 1.8;
    ctx.fillStyle = 'rgba(3, 1, 2, 0.80)';
    traceTalon(shX, shY, 0);
    ctx.fill?.();

    // 2. Knotted dark keratin root -> striated weathered bone-ivory shaft -> dark razor tip
    var bg = isFn(ctx.createLinearGradient) ? ctx.createLinearGradient(p0.x, p0.y, p1.x, p1.y) : null;
    if (bg) {
      bg.addColorStop(0, '#1a1312');
      bg.addColorStop(0.24, '#473931');
      bg.addColorStop(0.62, '#9a8774');
      bg.addColorStop(0.84, '#6e584d');
      bg.addColorStop(1, '#1d1010');
    }
    ctx.fillStyle = bg || '#786658';
    traceTalon(0, 0, 0);
    ctx.fill?.();

    if (bonePattern) {
      ctx.save?.();
      ctx.globalAlpha = 0.30;
      ctx.fillStyle = bonePattern;
      traceTalon(0, 0, 0);
      ctx.fill?.();
      ctx.restore?.();
    }

    // 3. Longitudinal keratin stress grooves & dorsal specular ridge
    ctx.strokeStyle = 'rgba(26, 17, 14, 0.62)';
    ctx.lineWidth = 0.55;
    ctx.beginPath?.();
    for (var k = 1; k < steps - 1; k += 1) {
      var gx = lerp(sx[k], lx[k], 0.35);
      var gy = lerp(sy[k], ly[k], 0.35);
      if (k === 1) ctx.moveTo?.(gx, gy);
      else ctx.lineTo?.(gx, gy);
    }
    ctx.stroke?.();

    ctx.strokeStyle = 'rgba(244, 232, 212, 0.56)';
    ctx.lineWidth = 0.68;
    ctx.lineCap = 'round';
    ctx.beginPath?.();
    ctx.moveTo?.(hx[1], hy[1]);
    for (var h = 2; h <= steps - 2; h += 1) ctx.lineTo?.(hx[h], hy[h]);
    ctx.stroke?.();

    // 4. Wet glistening Beer-Lambert arterial oxblood coating the hooked tip & cutting edge
    var bCov = clamp(bloodCover !== undefined ? bloodCover : 0.58, 0, 0.92);
    if (bCov > 0.05) {
      var kBlood = clamp(Math.floor((1 - bCov) * steps), 2, steps - 2);
      // Translucent capillary bleed glaze
      ctx.fillStyle = 'rgba(154, 12, 22, 0.64)';
      traceTalon(0, 0, Math.max(1, kBlood - 1));
      ctx.fill?.();

      // Rich arterial oxblood coat
      var bGrad = isFn(ctx.createLinearGradient)
        ? ctx.createLinearGradient(sx[kBlood], sy[kBlood], p1.x, p1.y)
        : null;
      if (bGrad) {
        bGrad.addColorStop(0, 'rgba(92, 6, 12, 0.74)');
        bGrad.addColorStop(0.45, 'rgba(148, 12, 22, 0.95)');
        bGrad.addColorStop(1, 'rgba(46, 3, 6, 0.98)');
      }
      ctx.fillStyle = bGrad || 'rgba(104, 8, 14, 0.92)';
      traceTalon(0, 0, kBlood);
      ctx.fill?.();

      // Razor-crisp wet blood meniscus specular curve near tip
      var kSpec0 = Math.min(steps - 2, kBlood + 1);
      ctx.strokeStyle = 'rgba(255, 228, 228, 0.74)';
      ctx.lineWidth = 0.74;
      ctx.beginPath?.();
      ctx.moveTo?.(hx[kSpec0], hy[kSpec0]);
      for (var hs = kSpec0 + 1; hs <= steps - 1; hs += 1) ctx.lineTo?.(hx[hs], hy[hs]);
      ctx.stroke?.();
    }

    ctx.strokeStyle = 'rgba(14, 8, 8, 0.90)';
    ctx.lineWidth = 0.72;
    traceTalon(0, 0, 0);
    ctx.stroke?.();
  }

  function drawBeastDripCycle(ctx, anchorX, anchorY, maxR, targetFallDist, cycleProg, boxW, boxH, safeInset, outPos) {
    if (!ctx) return;
    var p = ((cycleProg % 1) + 1) % 1;
    var inset = safeInset !== undefined ? safeInset : 22;
    var minX = inset;
    var maxX = Math.max(minX + 4, boxW - inset);
    var minY = inset;
    var maxY = Math.max(minY + 4, boxH - inset);
    var ax = clampInsideCanvas(anchorX, minX, maxX);
    var ay = clampInsideCanvas(anchorY, minY, maxY);

    // 1. Always render wet glistening clinging sheen / residual bead at tip so transitions are 100% C1 seamless
    var tipBeadR;
    var tipStretch;
    if (p < 0.16) {
      // Wet creep along tip
      var u0 = smoothstep(p / 0.16);
      tipBeadR = lerp(1.05, 1.45, u0);
      tipStretch = lerp(2.5, 3.4, u0);
    } else if (p < 0.68) {
      // Gradual meniscus swell before critical pinch-off
      var u1 = smoothstep((p - 0.16) / 0.52);
      tipBeadR = lerp(1.45, maxR, u1);
      tipStretch = lerp(3.4, maxR * 2.45, Math.pow(u1, 1.12));
    } else {
      // Post-pinch residual bead slowly refills cleanly back to 1.05px at p=1.0
      var u2 = (p - 0.68) / 0.32;
      tipBeadR = lerp(maxR * 0.36, 1.05, smoothstep(clamp(u2, 0, 1)));
      tipStretch = lerp(2.9, 2.5, smoothstep(clamp(u2, 0, 1)));
    }

    var bulbY = clampInsideCanvas(ay + tipStretch - tipBeadR * 0.75, minY, maxY);
    var tipY = clampInsideCanvas(ay + tipStretch, minY, maxY);
    var waistY = lerp(ay, bulbY, 0.48);
    var rootHalf = clamp(tipBeadR * 0.76, 0.75, 2.4);
    var waistHalf = p >= 0.16 && p < 0.68
      ? lerp(rootHalf * 0.76, 0.45, smoothstep((p - 0.16) / 0.52))
      : rootHalf * 0.70;

    drawMeniscusBloodDrop(ctx, ax, ay, tipY, rootHalf, waistHalf, waistY, tipBeadR, bulbY);

    // Rich arterial Beer-Lambert caustic & fresh ruby rim on swelling bead so blood reads unmistakably
    var swellC = p >= 0.16 && p < 0.68 ? 0.55 + 0.45 * smoothstep((p - 0.16) / 0.45) : 0.48;
    ctx.fillStyle = 'rgba(138, 12, 22, ' + (0.58 * swellC).toFixed(2) + ')';
    ctx.beginPath?.();
    ctx.arc?.(ax, bulbY + tipBeadR * 0.16, Math.max(0.7, tipBeadR * 0.78), 0, Math.PI * 2);
    ctx.fill?.();
    ctx.strokeStyle = 'rgba(218, 28, 42, ' + (0.82 * swellC).toFixed(2) + ')';
    ctx.lineWidth = 0.85;
    ctx.lineCap = 'round';
    ctx.beginPath?.();
    ctx.arc?.(ax, bulbY + tipBeadR * 0.12, Math.max(0.65, tipBeadR * 0.76), Math.PI * 0.16, Math.PI * 0.84);
    ctx.stroke?.();
    ctx.strokeStyle = 'rgba(255, 228, 228, ' + (0.76 * swellC).toFixed(2) + ')';
    ctx.lineWidth = 0.72;
    ctx.beginPath?.();
    ctx.arc?.(ax, bulbY, Math.max(0.65, tipBeadR * 0.58), Math.PI * 1.05, Math.PI * 1.48);
    ctx.stroke?.();

    var reportX = ax;
    var reportY = tipY;

    // 2. Pinch-off & Gravity Fall (0.68 -> 0.96) strictly inside safe margin (fade out cleanly by maxY)
    if (p >= 0.68 && p < 0.96) {
      var fallFrac = (p - 0.68) / 0.28;
      var startY = ay + tipStretch * 0.85;
      var availFall = Math.max(0, Math.min(targetFallDist, maxY - startY - maxR * 1.15));
      if (availFall >= 4) {
        var alpha = fallFrac < 0.60 ? 0.98 : clamp(1 - smoothstep((fallFrac - 0.60) / 0.40), 0, 1);
        if (alpha > 0.025) {
          var gravT = fallFrac * fallFrac;
          var dropY = clampInsideCanvas(startY + gravT * availFall, minY, maxY);
          var stretch = 1 + 0.52 * fallFrac;
          var rad = maxR * lerp(0.92, 0.54, fallFrac);

          // Thin capillary thread snapping cleanly right after detach
          if (fallFrac < 0.24) {
            var filA = alpha * (1 - fallFrac / 0.24) * 0.86;
            ctx.strokeStyle = 'rgba(138, 12, 22, ' + filA.toFixed(2) + ')';
            ctx.lineWidth = lerp(0.95, 0.38, fallFrac / 0.24);
            ctx.lineCap = 'round';
            ctx.beginPath?.();
            ctx.moveTo?.(ax, tipY);
            ctx.lineTo?.(ax, clampInsideCanvas(dropY - rad * 0.65, minY, maxY));
            ctx.stroke?.();
          }

          // Translucent arterial ruby outer halo
          ctx.fillStyle = 'rgba(168, 14, 26, ' + (0.68 * alpha).toFixed(2) + ')';
          ctx.beginPath?.();
          ctx.moveTo?.(ax, clampInsideCanvas(dropY - rad * (1.35 + stretch * 0.50), minY, maxY));
          ctx.quadraticCurveTo?.(clampInsideCanvas(ax + rad * 1.22, minX, maxX), dropY, ax, clampInsideCanvas(dropY + rad * stretch, minY, maxY));
          ctx.quadraticCurveTo?.(clampInsideCanvas(ax - rad * 1.22, minX, maxX), dropY, ax, clampInsideCanvas(dropY - rad * (1.35 + stretch * 0.50), minY, maxY));
          ctx.closePath?.();
          ctx.fill?.();

          // Deep arterial crimson body + dark oxblood core + bright ruby lower caustic + crisp white-rose catchlight
          ctx.fillStyle = 'rgba(116, 8, 16, ' + (0.94 * alpha).toFixed(2) + ')';
          ctx.beginPath?.();
          ctx.ellipse?.(ax, dropY + rad * 0.08, rad * 0.88, rad * stretch * 0.90, 0, 0, Math.PI * 2);
          ctx.fill?.();

          ctx.fillStyle = 'rgba(34, 2, 5, ' + (0.92 * alpha).toFixed(2) + ')';
          ctx.beginPath?.();
          ctx.ellipse?.(ax, dropY + rad * 0.02, rad * 0.54, rad * stretch * 0.56, 0, 0, Math.PI * 2);
          ctx.fill?.();

          ctx.strokeStyle = 'rgba(222, 30, 44, ' + (0.86 * alpha).toFixed(2) + ')';
          ctx.lineWidth = 0.82;
          ctx.beginPath?.();
          ctx.arc?.(ax, dropY + rad * 0.16, Math.max(0.55, rad * 0.72), Math.PI * 0.18, Math.PI * 0.82);
          ctx.stroke?.();

          ctx.strokeStyle = 'rgba(255, 228, 228, ' + (0.82 * alpha).toFixed(2) + ')';
          ctx.lineWidth = 0.78;
          ctx.beginPath?.();
          ctx.arc?.(ax, dropY, Math.max(0.55, rad * 0.60), Math.PI * 1.05, Math.PI * 1.48);
          ctx.stroke?.();

          reportY = dropY;
        }
      }
    }

    if (outPos) {
      outPos.x = Number(reportX.toFixed(2));
      outPos.y = Number(reportY.toFixed(2));
      outPos.p = Number(p.toFixed(4));
    }
  }

  function drawBeastRakeScars(ctx, x, y, angle, scale, intensity) {
    if (!ctx) return;
    ctx.save?.();
    ctx.translate?.(x, y);
    ctx.rotate?.(angle);
    ctx.scale?.(scale, scale);
    ctx.lineCap = 'round';
    var offsets = [-3.6, 0, 3.6];
    var lengths = [12, 16, 11];
    for (var i = 0; i < 3; i += 1) {
      var ox = offsets[i];
      var len = lengths[i];
      // Recessed black gouge
      ctx.strokeStyle = 'rgba(5, 2, 2, 0.92)';
      ctx.lineWidth = 1.65;
      ctx.beginPath?.();
      ctx.moveTo?.(-len * 0.5, ox);
      ctx.quadraticCurveTo?.(0, ox - 0.9, len * 0.5, ox + 0.5);
      ctx.stroke?.();

      // Arterial blood pooled inside slash
      ctx.strokeStyle = 'rgba(104, 10, 16, ' + clamp(0.72 * intensity, 0.35, 0.88).toFixed(2) + ')';
      ctx.lineWidth = 0.85;
      ctx.beginPath?.();
      ctx.moveTo?.(-len * 0.38, ox);
      ctx.quadraticCurveTo?.(0, ox - 0.7, len * 0.38, ox + 0.35);
      ctx.stroke?.();

      // Torn bevel catchlight
      ctx.strokeStyle = 'rgba(202, 184, 160, 0.34)';
      ctx.lineWidth = 0.45;
      ctx.beginPath?.();
      ctx.moveTo?.(-len * 0.42, ox + 0.95);
      ctx.lineTo?.(len * 0.42, ox + 1.25);
      ctx.stroke?.();
    }
    ctx.restore?.();
  }

  function drawBeastCornerClasp(ctx, cx, cy, sx, sy, slim, emberMix, oxbloodIntensity, patterns, swayPhase) {
    if (!ctx) return;
    var sc = slim ? 0.68 : 1.0;
    var bonePat = patterns ? patterns.boneGrain : null;
    var sw = swayPhase || 0;
    ctx.save?.();
    ctx.translate?.(cx, cy);
    ctx.scale?.(sx * sc, sy * sc);

    // Compact matted knuckle fur mantle behind claw roots
    drawBeastFurCluster(ctx, -2, -2, slim ? 10 : 14, 7, Math.PI * 1.25, 1.85, slim ? 8 : 11, slim ? 14 : 19, sw, (sx > 0 ? 17 : 53) + (sy > 0 ? 7 : 31), 0.95);

    // 3 asymmetrical curved blood-stained razor talons gripping over the corner bevel
    // Primary inner biting talon (hooks cleanly onto outer corner bevel <= 3.2px inside)
    drawBeastTalon(
      ctx,
      { x: -11.5, y: -4.5 },
      { x: -1.5, y: -6.5 },
      { x: 3.2, y: 2.2 },
      3.1,
      1.9,
      0.66,
      bonePat,
      { x: 0.9, y: 1.4 }
    );
    // Secondary corner-wrapping talon
    drawBeastTalon(
      ctx,
      { x: -5.5, y: -11.0 },
      { x: 3.5, y: -7.5 },
      { x: 9.8, y: 0.4 },
      2.6,
      1.5,
      0.58,
      bonePat,
      { x: 0.8, y: 1.2 }
    );
    // Outer splayed talon (serves as natural blood-drip tip along outer flank)
    drawBeastTalon(
      ctx,
      { x: -10.5, y: 2.0 },
      { x: -16.5, y: 6.5 },
      { x: -19.5, y: 15.0 },
      2.7,
      1.6,
      0.70,
      bonePat,
      { x: 0.9, y: 1.3 }
    );
    if (!slim) {
      drawBeastTalon(
        ctx,
        { x: -4.0, y: -12.0 },
        { x: -11.0, y: -16.5 },
        { x: -17.0, y: -14.0 },
        2.1,
        1.25,
        0.54,
        bonePat,
        { x: 0.7, y: 1.1 }
      );
    }

    if (oxbloodIntensity > 0 && slim) {
      drawMeniscusBloodDrop(ctx, -19.0, 14.5, 19.2, 1.5, 0.75, 16.4, 1.2, 17.8);
    }

    ctx.restore?.();
  }

  function drawOuterGodCornerRing(ctx, cx, cy, sx, sy, slim, orbitAng, dilateMix, gazeX, gazeY, patterns) {
    if (!ctx) return;
    var sc = slim ? 0.74 : 1.0;
    var silPat = patterns ? patterns.tarnishedSilver : null;
    var nebPat = patterns ? patterns.nebulaGrain : null;
    ctx.save?.();
    ctx.translate?.(cx, cy);
    ctx.scale?.(sc, sc);

    var rOuter = 12.2;
    var rInner = 7.4;

    // 1. Pierced Gothic Astral Clocktower bracket mount hugging corner
    ctx.save?.();
    ctx.scale?.(sx, sy);
    ctx.fillStyle = 'rgba(4, 3, 14, 0.82)';
    ctx.beginPath?.();
    ctx.moveTo?.(-5, -5);
    ctx.lineTo?.(22, -4);
    ctx.lineTo?.(16, 3);
    ctx.lineTo?.(3, 3);
    ctx.lineTo?.(3, 16);
    ctx.lineTo?.(-4, 21);
    ctx.closePath?.();
    ctx.fill?.();

    var mountGrad = isFn(ctx.createLinearGradient)
      ? ctx.createLinearGradient(-4, -4, 18, 18)
      : null;
    if (mountGrad) {
      mountGrad.addColorStop(0, '#cbd5e1');
      mountGrad.addColorStop(0.45, '#475569');
      mountGrad.addColorStop(1, '#111428');
    }
    ctx.fillStyle = mountGrad || '#334155';
    ctx.beginPath?.();
    ctx.moveTo?.(-4, -4);
    ctx.lineTo?.(20, -4);
    ctx.quadraticCurveTo?.(15, 0, 14, 2.2);
    ctx.lineTo?.(2.2, 2.2);
    ctx.lineTo?.(2.2, 14);
    ctx.quadraticCurveTo?.(0, 15, -4, 20);
    ctx.closePath?.();
    ctx.fill?.();
    if (silPat) {
      ctx.save?.();
      ctx.globalAlpha = 0.38;
      ctx.fillStyle = silPat;
      ctx.fill?.();
      ctx.restore?.();
    }
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.64)';
    ctx.lineWidth = 0.72;
    ctx.stroke?.();
    drawIronRivet(ctx, 15.2, -2.0, 1.05, '#f1f5f9', '#64748b', '#0f172a');
    drawIronRivet(ctx, -2.0, 15.2, 1.05, '#f1f5f9', '#64748b', '#0f172a');
    ctx.restore?.();

    // 2. Deep midnight-nebula backing disc
    ctx.fillStyle = '#070615';
    ctx.beginPath?.();
    ctx.arc?.(0, 0, rOuter + 1.4, 0, Math.PI * 2);
    ctx.fill?.();
    if (nebPat) {
      ctx.save?.();
      ctx.globalAlpha = 0.65;
      ctx.fillStyle = nebPat;
      ctx.fill?.();
      ctx.restore?.();
    }

    // 3. Graduated tarnished Astral Clocktower silver bezel with 24 fine celestial degree ticks
    var silverG = isFn(ctx.createLinearGradient)
      ? ctx.createLinearGradient(-rOuter, -rOuter, rOuter, rOuter)
      : null;
    if (silverG) {
      silverG.addColorStop(0, '#cbd5e1');
      silverG.addColorStop(0.35, '#7c8ba1');
      silverG.addColorStop(0.75, '#2b344b');
      silverG.addColorStop(1, '#94a3b8');
    }
    ctx.strokeStyle = silverG || '#7c8ba1';
    ctx.lineWidth = 1.9;
    ctx.beginPath?.();
    ctx.arc?.(0, 0, rOuter, 0, Math.PI * 2);
    ctx.stroke?.();

    ctx.strokeStyle = 'rgba(226, 232, 240, 0.56)';
    ctx.lineWidth = 0.52;
    for (var tk = 0; tk < 24; tk += 1) {
      var ta = (tk / 24) * Math.PI * 2;
      var innerTick = tk % 6 === 0 ? rOuter - 2.4 : tk % 3 === 0 ? rOuter - 1.7 : rOuter - 1.1;
      ctx.beginPath?.();
      ctx.moveTo?.(Math.cos(ta) * innerTick, Math.sin(ta) * innerTick);
      ctx.lineTo?.(Math.cos(ta) * (rOuter + 0.6), Math.sin(ta) * (rOuter + 0.6));
      ctx.stroke?.();
    }

    // 4. Counter-rotating crescent astrolabe blades & razor-thin clock needles
    var dir = sx * sy > 0 ? 1 : -1;
    ctx.save?.();
    ctx.rotate?.(orbitAng * dir);
    ctx.strokeStyle = 'rgba(165, 180, 252, 0.84)';
    ctx.lineWidth = 0.95;
    ctx.beginPath?.();
    ctx.arc?.(0, 0, rOuter + 2.3, -0.45, 1.15);
    ctx.stroke?.();
    ctx.beginPath?.();
    ctx.arc?.(0, 0, rOuter + 2.3, Math.PI - 0.45, Math.PI + 1.15);
    ctx.stroke?.();
    // Cardinal moonlet diamond & clock hand
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath?.();
    ctx.moveTo?.(rOuter + 3.6, 0);
    ctx.lineTo?.(rOuter + 1.6, -1.2);
    ctx.lineTo?.(rOuter + 0.4, 0);
    ctx.lineTo?.(rOuter + 1.6, 1.2);
    ctx.closePath?.();
    ctx.fill?.();
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.78)';
    ctx.lineWidth = 0.75;
    ctx.beginPath?.();
    ctx.moveTo?.(-(rInner + 0.6), 0);
    ctx.lineTo?.(-(rOuter + 1.4), 0);
    ctx.stroke?.();
    ctx.restore?.();

    // Inner counter-rotating clockwork ring
    ctx.save?.();
    ctx.rotate?.(-orbitAng * 1.35 * dir);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.62)';
    ctx.lineWidth = 0.85;
    ctx.beginPath?.();
    ctx.arc?.(0, 0, rInner + 1.4, 0.25, Math.PI * 1.45);
    ctx.stroke?.();
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.58)';
    ctx.beginPath?.();
    ctx.arc?.(0, 0, rInner + 1.4, Math.PI * 1.55, Math.PI * 1.95);
    ctx.stroke?.();
    ctx.restore?.();

    // 5. Photorealistic glossy wet Cosmic Insight Eye
    drawInsightEye(
      ctx,
      0,
      0,
      5.6,
      4.2,
      '#6366f1',
      '#a5f3fc',
      dilateMix,
      gazeX,
      gazeY,
      'rgba(226, 232, 240, 0.78)'
    );

    ctx.restore?.();
  }

  function drawGreatOneCornerCrown(ctx, cx, cy, sx, sy, slim, eyePulse, gazeX, gazeY, patterns) {
    if (!ctx) return;
    var sc = slim ? 0.72 : 1.0;
    var coralPat = patterns ? patterns.calcifiedCoral : null;
    ctx.save?.();
    ctx.translate?.(cx, cy);
    ctx.scale?.(sx * sc, sy * sc);

    // 1. Deep abyssal contact shadow beneath calcified coral-bone clasp
    ctx.fillStyle = 'rgba(3, 10, 12, 0.78)';
    ctx.beginPath?.();
    ctx.moveTo?.(-7, -7);
    ctx.quadraticCurveTo?.(6, -12, 18, -3);
    ctx.quadraticCurveTo?.(11, 2, 7, 5);
    ctx.quadraticCurveTo?.(2, 10, -4, 18);
    ctx.quadraticCurveTo?.(-12, 6, -7, -7);
    ctx.closePath?.();
    ctx.fill?.();

    // 2. Sculpted ancient calcified pale-ivory bone/coral chitin clasp
    function traceChitinClasp() {
      ctx.beginPath?.();
      ctx.moveTo?.(-6.2, -6.2);
      ctx.quadraticCurveTo?.(4, -11.5, 16.5, -4.2);
      ctx.lineTo?.(12.2, -0.5);
      ctx.quadraticCurveTo?.(7.2, 0.6, 5.2, 3.2);
      ctx.quadraticCurveTo?.(1.6, 7.6, -4.0, 15.8);
      ctx.quadraticCurveTo?.(-11.4, 4.5, -6.2, -6.2);
      ctx.closePath?.();
    }
    var ivoryG = isFn(ctx.createLinearGradient)
      ? ctx.createLinearGradient(-10, -10, 14, 14)
      : null;
    if (ivoryG) {
      ivoryG.addColorStop(0, '#efe8d6');
      ivoryG.addColorStop(0.45, '#b2a68d');
      ivoryG.addColorStop(0.82, '#655c4b');
      ivoryG.addColorStop(1, '#332e25');
    }
    ctx.fillStyle = ivoryG || '#d6ceba';
    traceChitinClasp();
    ctx.fill?.();
    if (coralPat) {
      ctx.save?.();
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = coralPat;
      traceChitinClasp();
      ctx.fill?.();
      ctx.restore?.();
    }
    ctx.strokeStyle = 'rgba(30, 26, 20, 0.90)';
    ctx.lineWidth = 0.8;
    traceChitinClasp();
    ctx.stroke?.();

    // Carved fossilized bone-coral ridges & wet coastal catchlight
    ctx.strokeStyle = 'rgba(244, 238, 224, 0.45)';
    ctx.lineWidth = 0.65;
    ctx.beginPath?.();
    ctx.moveTo?.(-4.2, -5.2);
    ctx.quadraticCurveTo?.(4.5, -8.5, 13.5, -3.5);
    ctx.moveTo?.(-5.2, -3.0);
    ctx.quadraticCurveTo?.(-6.5, 4.5, -3.5, 12.6);
    ctx.stroke?.();

    // Micro-barnacle encrustations along coral clasp rim
    var barnacles = [
      { x: 9.2, y: -5.4, r: 1.4 },
      { x: 12.2, y: -3.2, r: 1.1 },
      { x: -5.2, y: 8.6, r: 1.3 },
    ];
    for (var bi = 0; bi < barnacles.length; bi += 1) {
      var bn = barnacles[bi];
      ctx.fillStyle = '#bfb49b';
      ctx.beginPath?.();
      ctx.arc?.(bn.x, bn.y, bn.r, 0, Math.PI * 2);
      ctx.fill?.();
      ctx.fillStyle = '#181410';
      ctx.beginPath?.();
      ctx.arc?.(bn.x, bn.y, bn.r * 0.44, 0, Math.PI * 2);
      ctx.fill?.();
    }

    // 3. Asymmetric cluster of deeply-recessed wet 99-Insight amber eyes nestled inside shadowed bone crevices
    drawInsightEye(
      ctx,
      -0.6,
      -0.4,
      2.7,
      2.0,
      '#92400e',
      '#fcd34d',
      eyePulse,
      gazeX * 0.45,
      gazeY * 0.45,
      'rgba(32, 26, 18, 0.94)'
    );
    drawInsightEye(
      ctx,
      4.6,
      -2.6,
      1.65,
      1.25,
      '#78350f',
      '#fbbf24',
      eyePulse,
      gazeX * 0.35,
      gazeY * 0.35,
      'rgba(28, 22, 16, 0.92)'
    );
    if (!slim) {
      drawInsightEye(
        ctx,
        -2.8,
        4.2,
        1.5,
        1.15,
        '#78350f',
        '#fbbf24',
        eyePulse,
        gazeX * 0.35,
        gazeY * 0.35,
        'rgba(28, 22, 16, 0.92)'
      );
    }

    ctx.restore?.();
  }

  function drawBeastsScourgeFrame(ctx, fx, fy, fw, fh, boxW, boxH, sim, fsObj, embers, outSnapshots, patterns, furStrands, dripEmitters, pointerState, outTips, outDrops) {
    var midX = fx + fw * 0.5;
    var midY = fy + fh * 0.5;
    var fMix = sim.focusMix;
    var sMix = sim.streamMix;
    var emberPulse = 0.5 + 0.5 * Math.sin(sim.furnacePulsePhase);
    var emberGlow = clamp(blendStateVal(0.46, 0.74, 0.96, fMix, sMix) * (0.76 + 0.24 * emberPulse), 0.25, 1.0);
    var ironPat = patterns ? patterns.charredIron : null;
    var bonePat = patterns ? patterns.boneGrain : null;
    var swayAmpScale = 1 + 0.28 * fMix + 0.55 * sMix;
    var ptrStr = pointerState && pointerState.beastStrength ? pointerState.beastStrength : 0;
    var ptrX = pointerState && Number.isFinite(pointerState.beastLocalX) ? pointerState.beastLocalX : -9999;
    var ptrY = pointerState && Number.isFinite(pointerState.beastLocalY) ? pointerState.beastLocalY : -9999;

    function resolveStrandAnchor(st) {
      var ax = fx;
      var ay = fy;
      if (st.zone === 'TL') {
        ax = fx + 2 + st.u * 8 - 3;
        ay = fy + 2 + (1 - st.u) * 8 - 3;
      } else if (st.zone === 'TR') {
        ax = fx + fw - 2 - st.u * 8 + 3;
        ay = fy + 2 + (1 - st.u) * 8 - 3;
      } else if (st.zone === 'BL') {
        ax = fx + 2 + st.u * 7 - 3;
        ay = fy + fh - 2 - (1 - st.u) * 7 + 2;
      } else if (st.zone === 'BR') {
        ax = fx + fw - 2 - st.u * 7 + 3;
        ay = fy + fh - 2 - (1 - st.u) * 7 + 2;
      } else if (st.zone === 'L_FLANK') {
        ax = fx - 1.5;
        ay = fy + st.u * fh;
      } else if (st.zone === 'R_FLANK') {
        ax = fx + fw + 1.5;
        ay = fy + st.u * fh;
      } else if (st.zone === 'TOP') {
        ax = fx + st.u * fw;
        ay = fy - 1.0;
      } else {
        ax = fx + st.u * fw;
        ay = fy + fh + 0.8;
      }
      return { x: ax, y: ay };
    }

    function evalFurStrandTip(st, ax, ay) {
      var breeze = Math.sin(sim.furBreezePhase + st.u * 4.2 + st.zoneSeed) * 0.55;
      var w1 = Math.sin(sim.furSwayPhase * st.freq + st.phase);
      var w2 = Math.sin(sim.furSwayPhase * st.freq * 1.67 + st.phase * 1.38) * 0.42;
      var sway = (w1 * 0.72 + w2 + breeze) * st.swayAmp * swayAmpScale;

      var nx = -Math.sin(st.baseAng);
      var ny = Math.cos(st.baseAng);
      var bristleX = 0;
      var bristleY = 0;
      if (ptrStr > 0.004) {
        var pdx = ax - ptrX;
        var pdy = ay - ptrY;
        var pdist = Math.hypot(pdx, pdy);
        if (pdist < 68) {
          var pFall = smoothstep(1 - pdist / 68) * ptrStr * (2.6 + 0.55 * Math.sin(sim.twitchPhase + st.phase));
          var pLen = pdist || 1;
          bristleX = (pdx / pLen) * pFall;
          bristleY = (pdy / pLen) * pFall;
        }
      }

      var tx = ax + Math.cos(st.baseAng) * st.len + nx * sway + bristleX;
      var ty = ay + Math.sin(st.baseAng) * st.len + ny * sway + bristleY;
      // Ergonomic clearance on real Orca:
      // - Top center (41.5%..58.5%): <= fy - 9.0px to stay below `1个运行中 ^` pill; elsewhere lush 12-16px upward
      // - Bottom status zones (0%..32.5% and 73.5%..100%): <= fy + fh + 8.6px to stay well above `fish的Mac mini` & `Google 账户`
      // - Bottom open middle (32.5%..73.5%): lush 11-16px shaggy pelt overhang (<= fy + fh + 16.0px)
      if (st.zone === 'BOT') {
        var inOpenMid = st.u >= 0.325 && st.u <= 0.735;
        ty = Math.min(ty, fy + fh + (inOpenMid ? 15.8 : 8.6));
      }
      if (st.zone === 'BL' || st.zone === 'BR') {
        if (ax > fx - 8 && ax < fx + fw + 8) {
          ty = Math.min(ty, fy + fh + 8.6);
        }
      }
      if (st.zone === 'TOP') {
        if (Math.abs(st.u - 0.5) < 0.085) {
          ty = Math.max(ty, fy - 9.0);
        } else {
          ty = Math.max(ty, fy - 16.5);
        }
      }
      tx = clampInsideCanvas(tx, SAFE_MARGIN + 2, boxW - SAFE_MARGIN - 2);
      ty = clampInsideCanvas(ty, SAFE_MARGIN + 2, boxH - SAFE_MARGIN - 2);
      var cpx = lerp(ax, tx, 0.52) + nx * (st.curl * st.len * 0.68 + sway * 0.48);
      var cpy = lerp(ay, ty, 0.52) + ny * (st.curl * st.len * 0.68 + sway * 0.48);
      return { tx: tx, ty: ty, cpx: cpx, cpy: cpy };
    }

    function drawTornHideRailBand(isTopRail) {
      var segs = Math.max(36, Math.floor(fw / 15));
      var xStart = fx + 10;
      var xEnd = fx + fw - 10;
      var yInner = isTopRail ? fy + 2.4 : fy + fh - 2.4;
      var dir = isTopRail ? -1 : 1;
      var baseOut = isTopRail ? 7.2 : 5.4;
      var grad = isFn(ctx.createLinearGradient)
        ? ctx.createLinearGradient(xStart, yInner, xStart, yInner + dir * 11)
        : null;
      if (grad) {
        grad.addColorStop(0, '#0f0908');
        grad.addColorStop(0.55, '#1e1411');
        grad.addColorStop(1, '#070404');
      }
      ctx.save?.();
      // Deep ragged dark pelt-bed shadow behind top/bottom fur so locks read as a lush continuous mane
      ctx.fillStyle = 'rgba(4, 2, 2, 0.84)';
      ctx.beginPath?.();
      ctx.moveTo?.(xStart, yInner);
      for (var si = 0; si <= segs; si += 1) {
        var sf = si / segs;
        var spx = lerp(xStart, xEnd, sf);
        var sCenterDip = (isTopRail && Math.abs(sf - 0.5) < 0.085) ? -2.8 : 0;
        var sOpenBoost = (!isTopRail && sf >= 0.325 && sf <= 0.735) ? 3.2 : 0;
        var sNotch = Math.sin(sf * 31.0 + (isTopRail ? 0.5 : 2.1)) * 1.9
          + Math.sin(sf * 79.0 + (isTopRail ? 1.8 : 0.4)) * 1.1;
        var spy = (isTopRail ? fy : fy + fh) + dir * Math.max(2.5, baseOut + 1.6 + sCenterDip + sOpenBoost + sNotch);
        ctx.lineTo?.(spx, spy);
      }
      ctx.lineTo?.(xEnd, yInner);
      ctx.closePath?.();
      ctx.fill?.();

      // Torn beast-hide main layer
      ctx.fillStyle = grad || '#19100e';
      ctx.beginPath?.();
      ctx.moveTo?.(xStart, yInner);
      for (var i = 0; i <= segs; i += 1) {
        var frac = i / segs;
        var px = lerp(xStart, xEnd, frac);
        var centerDip = (isTopRail && Math.abs(frac - 0.5) < 0.085) ? -2.2 : 0;
        var openBoost = (!isTopRail && frac >= 0.325 && frac <= 0.735) ? 2.4 : 0;
        var notch = Math.sin(frac * 37.0 + (isTopRail ? 0.5 : 2.1)) * 1.4
          + Math.sin(frac * 83.0 + (isTopRail ? 1.8 : 0.4)) * 0.85;
        var py = (isTopRail ? fy : fy + fh) + dir * Math.max(2.0, baseOut + centerDip + openBoost + notch);
        ctx.lineTo?.(px, py);
      }
      ctx.lineTo?.(xEnd, yInner);
      ctx.closePath?.();
      ctx.fill?.();
      // Torn hide edge highlight & subtle oxblood seam stain
      ctx.strokeStyle = 'rgba(112, 16, 20, 0.42)';
      ctx.lineWidth = 0.85;
      ctx.beginPath?.();
      for (var j = 0; j <= segs; j += 1) {
        var f2 = j / segs;
        var px2 = lerp(xStart, xEnd, f2);
        var cd2 = (isTopRail && Math.abs(f2 - 0.5) < 0.085) ? -2.2 : 0;
        var ob2 = (!isTopRail && f2 >= 0.325 && f2 <= 0.735) ? 2.4 : 0;
        var n2 = Math.sin(f2 * 37.0 + (isTopRail ? 0.5 : 2.1)) * 1.4
          + Math.sin(f2 * 83.0 + (isTopRail ? 1.8 : 0.4)) * 0.85;
        var py2 = (isTopRail ? fy : fy + fh) + dir * Math.max(1.8, baseOut + cd2 + ob2 + n2 - 0.5);
        if (j === 0) ctx.moveTo?.(px2, py2);
        else ctx.lineTo?.(px2, py2);
      }
      ctx.stroke?.();
      ctx.restore?.();
    }

    ctx.save?.();
    // Hard outer safety clip: 0 pixels in outer 18px border
    ctx.beginPath?.();
    ctx.rect?.(SAFE_MARGIN, SAFE_MARGIN, boxW - SAFE_MARGIN * 2, boxH - SAFE_MARGIN * 2);
    if (isFn(ctx.clip)) ctx.clip();

    // 1. Evenodd perimeter clip: strictly <= 3.5px bevel overlap, zero composer interior occlusion
    ctx.save?.();
    ctx.beginPath?.();
    ctx.rect?.(SAFE_MARGIN, SAFE_MARGIN, boxW - SAFE_MARGIN * 2, boxH - SAFE_MARGIN * 2);
    traceRoundedRect(ctx, fx + 3.2, fy + 3.2, Math.max(8, fw - 6.4), Math.max(8, fh - 6.4), 12);
    if (isFn(ctx.clip)) ctx.clip('evenodd');

    // Deep dark contact shadow around torn pelt & chassis
    ctx.strokeStyle = 'rgba(3, 1, 1, 0.90)';
    ctx.lineWidth = 12.2;
    ctx.beginPath?.();
    traceRoundedRect(ctx, fx - 1.6, fy - 1.6, fw + 3.2, fh + 3.2, 14.5);
    ctx.stroke?.();

    // Stratum 0: Deep charcoal-soot & shadow-umber undercoat fur clumps
    var strands = furStrands || [];
    var sIdx = 0;
    for (; sIdx < strands.length && strands[sIdx].layer === 0; sIdx += 1) {
      var st0 = strands[sIdx];
      var a0 = resolveStrandAnchor(st0);
      var g0 = evalFurStrandTip(st0, a0.x, a0.y);
      // Soft dark cast fur shadow
      drawTaperedFurLock(ctx, a0.x + 1.0, a0.y + 1.5, g0.cpx + 1.0, g0.cpy + 1.5, g0.tx + 1.0, g0.ty + 1.5, st0.baseW * 1.15, 'rgba(3, 1, 1, 0.58)', 0.58, 0);
      drawTaperedFurLock(ctx, a0.x, a0.y, g0.cpx, g0.cpy, g0.tx, g0.ty, st0.baseW, pickFurColor(0, st0.tone, st0.bloodClot), 0.95, 0);
    }

    // Rugged organic torn beast-hide backing along top & bottom rails (eliminates sterile thin line)
    drawTornHideRailBand(true);
    drawTornHideRailBand(false);

    // Torn & scarred dark beast-iron inner chassis
    var ironG = isFn(ctx.createLinearGradient)
      ? ctx.createLinearGradient(fx, fy, fx + fw, fy + fh)
      : null;
    if (ironG) {
      ironG.addColorStop(0, fsObj.ironPrimary || '#241a18');
      ironG.addColorStop(0.5, fsObj.ironSecondary || '#140f0e');
      ironG.addColorStop(1, fsObj.ironDark || '#080505');
    }
    ctx.strokeStyle = ironG || '#1a1211';
    ctx.lineWidth = 6.2;
    ctx.beginPath?.();
    traceRoundedRect(ctx, fx - 1.0, fy - 1.0, fw + 2.0, fh + 2.0, 14.5);
    ctx.stroke?.();
    if (ironPat) {
      ctx.save?.();
      ctx.globalAlpha = 0.44;
      ctx.strokeStyle = ironPat;
      ctx.lineWidth = 5.6;
      ctx.stroke?.();
      ctx.restore?.();
    }

    // Subtle dark arterial & Old Yharnam ember vein inside inner scratch seam (no neon)
    ctx.strokeStyle = 'rgba(156, 22, 16, ' + (0.30 + 0.30 * emberGlow).toFixed(3) + ')';
    ctx.lineWidth = 1.1;
    ctx.beginPath?.();
    traceRoundedRect(ctx, fx + 1.3, fy + 1.3, fw - 2.6, fh - 2.6, 13);
    ctx.stroke?.();

    // Asymmetric triple parallel beast claw-rake gouges scarred across top & bottom rails
    drawBeastRakeScars(ctx, fx + Math.min(92, fw * 0.19), fy - 0.8, 0.42, 0.94, 0.85 + 0.2 * emberGlow);
    drawBeastRakeScars(ctx, fx + fw * 0.36, fy - 1.0, -0.34, 0.88, 0.88 + 0.18 * emberGlow);
    drawBeastRakeScars(ctx, fx + fw * 0.65, fy - 1.0, 0.36, 0.88, 0.88 + 0.18 * emberGlow);
    drawBeastRakeScars(ctx, fx + fw - Math.min(102, fw * 0.21), fy - 0.6, -0.38, 0.94, 0.85 + 0.2 * emberGlow);
    drawBeastRakeScars(ctx, fx + Math.min(82, fw * 0.17), fy + fh + 0.8, -0.36, 0.84, 0.84);
    drawBeastRakeScars(ctx, fx + fw * 0.39, fy + fh + 1.0, 0.32, 0.88, 0.86);
    drawBeastRakeScars(ctx, fx + fw * 0.61, fy + fh + 1.0, -0.34, 0.88, 0.86);
    drawBeastRakeScars(ctx, fx + fw - Math.min(88, fw * 0.18), fy + fh + 0.8, 0.40, 0.84, 0.84);

    // Arterial seepage patches tucked directly beneath the 4 corners AND 4 mid-rail claw grip points
    paintOxbloodSeepagePatch(ctx, fx + 8.5, fy + 2.2, 16.0, 5.2, [1.1, 0.84, 1.12, 0.88, 1.16, 0.82], 0.98, boxW, boxH);
    paintOxbloodSeepagePatch(ctx, fx + fw - 8.5, fy + 2.2, 15.5, 5.0, [0.88, 1.14, 0.84, 1.10, 0.92, 1.16], 0.98, boxW, boxH);
    paintOxbloodSeepagePatch(ctx, fx + 8.0, fy + fh - 1.6, 14.5, 4.8, [0.86, 1.16, 0.92, 1.12, 0.84, 1.08], 0.96, boxW, boxH);
    paintOxbloodSeepagePatch(ctx, fx + fw - 8.0, fy + fh - 1.6, 14.5, 4.8, [1.10, 0.84, 1.14, 0.88, 1.08, 0.86], 0.96, boxW, boxH);
    paintOxbloodSeepagePatch(ctx, fx + fw * 0.35, fy - 0.5, 17.5, 4.4, [0.92, 1.15, 0.86, 1.12, 0.94, 1.08], 0.95, boxW, boxH);
    paintOxbloodSeepagePatch(ctx, fx + fw * 0.66, fy - 0.5, 17.5, 4.4, [1.12, 0.88, 1.10, 0.84, 1.16, 0.90], 0.95, boxW, boxH);
    paintOxbloodSeepagePatch(ctx, fx + fw * 0.38, fy + fh + 0.5, 18.0, 4.6, [1.08, 0.86, 1.14, 0.90, 1.12, 0.84], 0.96, boxW, boxH);
    paintOxbloodSeepagePatch(ctx, fx + fw * 0.62, fy + fh + 0.5, 18.0, 4.6, [0.88, 1.12, 0.84, 1.16, 0.90, 1.10], 0.96, boxW, boxH);

    // Stratum 1 & 2: Mid-pelage wolf-brown/ash locks + silver-ash guard hairs + glossy wet blood-matted tips
    var tipSampleCount = 0;
    for (; sIdx < strands.length; sIdx += 1) {
      var st = strands[sIdx];
      var anc = resolveStrandAnchor(st);
      var gm = evalFurStrandTip(st, anc.x, anc.y);
      var col = pickFurColor(st.layer, st.tone, st.bloodClot);
      var al = st.layer === 1 ? 0.95 : 0.86;
      drawTaperedFurLock(ctx, anc.x, anc.y, gm.cpx, gm.cpy, gm.tx, gm.ty, st.baseW, col, al, st.bloodClot);
      if (outTips && st.layer === 1 && (sIdx % 19 === 0) && tipSampleCount < 10) {
        outTips.push({ id: st.id, x: Number(gm.tx.toFixed(2)), y: Number(gm.ty.toFixed(2)) });
        tipSampleCount += 1;
      }
    }
    ctx.restore?.();

    // 2. Four Savage Blood-Stained Gripping Beast Claw Paws (3-4 curved talons per corner biting onto bevel!)
    var clawClipTop = Math.max(8, fh - 6.4);
    ctx.save?.();
    ctx.beginPath?.();
    ctx.rect?.(SAFE_MARGIN, SAFE_MARGIN, boxW - SAFE_MARGIN * 2, boxH - SAFE_MARGIN * 2);
    traceRoundedRect(ctx, fx + 3.4, fy + 3.4, Math.max(8, fw - 6.8), clawClipTop, 11.5);
    if (isFn(ctx.clip)) ctx.clip('evenodd');

    // Top-Left Beast Paw (claws gripping violently over corner + splayed outer drip talons)
    drawBeastFurCluster(ctx, fx - 5, fy + 1, 16, 10, Math.PI * 1.18, 1.75, 11, 20, sim.furSwayPhase, 101, 0.96);
    drawBeastTalon(ctx, { x: fx - 14, y: fy - 6 }, { x: fx - 2, y: fy - 11 }, { x: fx + 4.5, y: fy + 2.6 }, 3.4, 2.0, 0.72, bonePat, { x: 1.0, y: 1.6 });
    drawBeastTalon(ctx, { x: fx - 6, y: fy - 13 }, { x: fx + 6, y: fy - 10 }, { x: fx + 13.5, y: fy + 1.6 }, 2.9, 1.7, 0.64, bonePat, { x: 0.9, y: 1.4 });
    drawBeastTalon(ctx, { x: fx - 13, y: fy + 1 }, { x: fx - 19, y: fy + 5 }, { x: fx - 20.5, y: fy + 16.5 }, 3.1, 1.8, 0.76, bonePat, { x: 1.0, y: 1.5 });
    drawBeastTalon(ctx, { x: fx - 9, y: fy + 8 }, { x: fx - 11, y: fy + 12 }, { x: fx - 12.0, y: fy + 19.5 }, 2.5, 1.45, 0.74, bonePat, { x: 0.8, y: 1.2 });

    // Top-Right Beast Paw (asymmetric mirror gripping over corner + splayed outer drip talons)
    drawBeastFurCluster(ctx, fx + fw + 5, fy + 1, 16, 10, -Math.PI * 0.18, 1.75, 11, 20, sim.furSwayPhase + 0.7, 202, 0.96);
    drawBeastTalon(ctx, { x: fx + fw + 14, y: fy - 6 }, { x: fx + fw + 2, y: fy - 11 }, { x: fx + fw - 4.5, y: fy + 2.8 }, 3.4, 2.0, 0.72, bonePat, { x: -1.0, y: 1.6 });
    drawBeastTalon(ctx, { x: fx + fw + 6, y: fy - 13 }, { x: fx + fw - 6, y: fy - 10 }, { x: fx + fw - 13.5, y: fy + 1.5 }, 2.9, 1.7, 0.64, bonePat, { x: -0.9, y: 1.4 });
    drawBeastTalon(ctx, { x: fx + fw + 13, y: fy + 1 }, { x: fx + fw + 20, y: fy + 5 }, { x: fx + fw + 21.5, y: fy + 17.0 }, 3.1, 1.8, 0.76, bonePat, { x: -1.0, y: 1.5 });
    drawBeastTalon(ctx, { x: fx + fw + 9, y: fy + 8 }, { x: fx + fw + 11.5, y: fy + 12 }, { x: fx + fw + 12.5, y: fy + 20.0 }, 2.5, 1.45, 0.74, bonePat, { x: -0.8, y: 1.2 });

    // Bottom-Left Beast Paw (compact vertically near composer bottom, outer splayed talons in open left margin)
    drawBeastFurCluster(ctx, fx - 5, fy + fh - 2, 14, 9, Math.PI * 0.88, 1.5, 10, 18, sim.furSwayPhase + 1.4, 303, 0.95);
    drawBeastTalon(ctx, { x: fx - 14, y: fy + fh + 2 }, { x: fx - 2, y: fy + fh + 6.5 }, { x: fx + 4.8, y: fy + fh - 2.4 }, 3.2, 1.9, 0.70, bonePat, { x: 1.0, y: 1.3 });
    drawBeastTalon(ctx, { x: fx - 6, y: fy + fh + 7.5 }, { x: fx + 4, y: fy + fh + 7.5 }, { x: fx + 12.0, y: fy + fh - 1.2 }, 2.7, 1.55, 0.62, bonePat, { x: 0.8, y: 1.1 });
    drawBeastTalon(ctx, { x: fx - 12, y: fy + fh - 5 }, { x: fx - 19, y: fy + fh - 1 }, { x: fx - 21.0, y: fy + fh + 6.5 }, 2.9, 1.65, 0.78, bonePat, { x: 1.0, y: 1.4 });
    drawBeastTalon(ctx, { x: fx - 8, y: fy + fh - 1 }, { x: fx - 11.5, y: fy + fh + 4 }, { x: fx - 12.5, y: fy + fh + 9.5 }, 2.4, 1.4, 0.74, bonePat, { x: 0.8, y: 1.2 });

    // Bottom-Right Beast Paw
    drawBeastFurCluster(ctx, fx + fw + 5, fy + fh - 2, 14, 9, Math.PI * 0.12, 1.5, 10, 18, sim.furSwayPhase + 2.1, 404, 0.95);
    drawBeastTalon(ctx, { x: fx + fw + 14, y: fy + fh + 2 }, { x: fx + fw + 2, y: fy + fh + 6.5 }, { x: fx + fw - 4.8, y: fy + fh - 2.4 }, 3.2, 1.9, 0.70, bonePat, { x: -1.0, y: 1.3 });
    drawBeastTalon(ctx, { x: fx + fw + 6, y: fy + fh + 7.5 }, { x: fx + fw - 4, y: fy + fh + 7.5 }, { x: fx + fw - 12.0, y: fy + fh - 1.2 }, 2.7, 1.55, 0.62, bonePat, { x: -0.8, y: 1.1 });
    drawBeastTalon(ctx, { x: fx + fw + 12, y: fy + fh - 5 }, { x: fx + fw + 19.5, y: fy + fh - 1 }, { x: fx + fw + 21.5, y: fy + fh + 7.0 }, 2.9, 1.65, 0.78, bonePat, { x: -1.0, y: 1.4 });
    drawBeastTalon(ctx, { x: fx + fw + 8, y: fy + fh - 1 }, { x: fx + fw + 12.0, y: fy + fh + 4 }, { x: fx + fw + 13.0, y: fy + fh + 9.8 }, 2.4, 1.4, 0.74, bonePat, { x: -0.8, y: 1.2 });

    // Mid-Flank lateral gripping beast claws emerging from thick side pelts
    if (fh >= 56) {
      drawBeastTalon(ctx, { x: fx - 14, y: midY - 6 }, { x: fx - 4, y: midY - 4 }, { x: fx + 2.4, y: midY + 1.5 }, 2.7, 1.55, 0.68, bonePat, { x: 0.8, y: 1.3 });
      drawBeastTalon(ctx, { x: fx - 13, y: midY + 4 }, { x: fx - 4, y: midY + 7 }, { x: fx + 2.0, y: midY + 11.5 }, 2.3, 1.35, 0.65, bonePat, { x: 0.8, y: 1.3 });
      drawBeastTalon(ctx, { x: fx + fw + 14, y: midY - 8 }, { x: fx + fw + 4, y: midY - 6 }, { x: fx + fw - 2.4, y: midY - 0.5 }, 2.7, 1.55, 0.68, bonePat, { x: -0.8, y: 1.3 });
      drawBeastTalon(ctx, { x: fx + fw + 13, y: midY + 2 }, { x: fx + fw + 4, y: midY + 5 }, { x: fx + fw - 2.0, y: midY + 9.5 }, 2.3, 1.35, 0.65, bonePat, { x: -0.8, y: 1.3 });
    }

    // Top-Rail Mid-Span Gripping Beast Paw-Claw Clusters (x ~ 35% & x ~ 66%, sweeping crescent talons clear of x=42%-58% pill!)
    var topPawSpecs = [
      { cx: fx + fw * 0.35, dir: 1, seed: 611, ph: 0.5 },
      { cx: fx + fw * 0.66, dir: -1, seed: 622, ph: 1.3 },
    ];
    for (var tpi = 0; tpi < topPawSpecs.length; tpi += 1) {
      var tp = topPawSpecs[tpi];
      var td = tp.dir;
      drawBeastFurCluster(ctx, tp.cx - td * 8, fy - 4.0, 16, 12, -Math.PI * 0.5 - td * 0.58, 1.55, 10, 17.5, sim.furSwayPhase + tp.ph, tp.seed, 0.96);
      drawBeastTalon(ctx, { x: tp.cx - td * 22, y: fy - 6.0 }, { x: tp.cx - td * 11, y: fy - 14.5 }, { x: tp.cx - td * 3.0, y: fy + 2.4 }, 3.0, 1.80, 0.72, bonePat, { x: td * 0.8, y: 1.3 });
      drawBeastTalon(ctx, { x: tp.cx - td * 10, y: fy - 10.5 }, { x: tp.cx + td * 2, y: fy - 13.5 }, { x: tp.cx + td * 8.5, y: fy + 2.8 }, 3.3, 1.95, 0.76, bonePat, { x: td * 0.9, y: 1.4 });
      drawBeastTalon(ctx, { x: tp.cx + td * 2, y: fy - 8.0 }, { x: tp.cx + td * 13, y: fy - 10.0 }, { x: tp.cx + td * 19.5, y: fy + 1.8 }, 2.6, 1.48, 0.68, bonePat, { x: td * 0.8, y: 1.2 });

      // Tiny wet glistening arterial meniscus beads creeping along top-rail claw tips (strictly <= fy + 3.2px!)
      var topTipXs = [tp.cx - td * 3.0, tp.cx + td * 8.5, tp.cx + td * 19.5];
      for (var tbi = 0; tbi < topTipXs.length; tbi += 1) {
        var tbOsc = 0.5 + 0.5 * Math.sin(sim.bloodDripClock * 1.15 + tpi * 1.9 + tbi * 2.1);
        var tbR = lerp(0.85, 1.35, tbOsc);
        var tbY = fy + 0.5;
        var tbTipY = fy + lerp(2.2, 3.1, tbOsc);
        drawMeniscusBloodDrop(ctx, topTipXs[tbi], tbY, tbTipY, tbR * 0.85, tbR * 0.45, lerp(tbY, tbTipY, 0.5), tbR, tbTipY - tbR * 0.5);
        ctx.fillStyle = 'rgba(218, 28, 42, ' + (0.66 + 0.24 * tbOsc).toFixed(2) + ')';
        ctx.beginPath?.();
        ctx.arc?.(topTipXs[tbi], tbTipY - tbR * 0.45, tbR * 0.55, 0, Math.PI * 2);
        ctx.fill?.();
      }
    }

    // Bottom-Rail Mid-Span Gripping Beast Paw-Claw Clusters (x ~ 38% & x ~ 62%, sweeping crescent talons in open bottom-center span!)
    var botPawSpecs = [
      { cx: fx + fw * 0.38, dir: 1, seed: 711, ph: 1.7 },
      { cx: fx + fw * 0.62, dir: -1, seed: 722, ph: 2.5 },
    ];
    for (var bpi = 0; bpi < botPawSpecs.length; bpi += 1) {
      var bp = botPawSpecs[bpi];
      var bd = bp.dir;
      drawBeastFurCluster(ctx, bp.cx - bd * 8, fy + fh + 4.0, 16, 12, Math.PI * 0.5 - bd * 0.58, 1.55, 10, 17.0, sim.furSwayPhase + bp.ph, bp.seed, 0.96);
      drawBeastTalon(ctx, { x: bp.cx - bd * 22, y: fy + fh + 6.0 }, { x: bp.cx - bd * 11, y: fy + fh + 14.5 }, { x: bp.cx - bd * 3.0, y: fy + fh - 2.4 }, 3.0, 1.80, 0.74, bonePat, { x: bd * 0.8, y: 1.2 });
      drawBeastTalon(ctx, { x: bp.cx - bd * 10, y: fy + fh + 10.5 }, { x: bp.cx + bd * 2, y: fy + fh + 13.5 }, { x: bp.cx + bd * 8.5, y: fy + fh - 2.8 }, 3.3, 1.95, 0.78, bonePat, { x: bd * 0.9, y: 1.3 });
      drawBeastTalon(ctx, { x: bp.cx + bd * 2, y: fy + fh + 8.0 }, { x: bp.cx + bd * 13, y: fy + fh + 10.0 }, { x: bp.cx + bd * 19.5, y: fy + fh - 1.8 }, 2.6, 1.48, 0.70, bonePat, { x: bd * 0.8, y: 1.1 });
    }
    ctx.restore?.();

    // 3. Low-Profile Snarling Beast-Fang & Crossed-Claw Top-Center Clasp (<= 13.5px rise above fy to clear floating pill!)
    ctx.save?.();
    ctx.beginPath?.();
    ctx.rect?.(SAFE_MARGIN, SAFE_MARGIN, boxW - SAFE_MARGIN * 2, boxH - SAFE_MARGIN * 2);
    traceRoundedRect(ctx, fx + 5, fy + 4.2, Math.max(8, fw - 10), Math.max(8, fh - 10), 10);
    if (isFn(ctx.clip)) ctx.clip('evenodd');
    ctx.translate?.(midX, fy - 1);

    // Compact contact shadow & fierce shaggy fur collar hugging top rail (y >= -12)
    ctx.fillStyle = 'rgba(3, 1, 1, 0.86)';
    ctx.beginPath?.();
    ctx.ellipse?.(0, -1, 36, 10.5, 0, 0, Math.PI * 2);
    ctx.fill?.();
    drawBeastFurCluster(ctx, -20, -2, 11, 7, Math.PI * 1.06, 1.05, 9, 17, sim.furSwayPhase + 0.4, 505, 0.96);
    drawBeastFurCluster(ctx, 20, -2, 11, 7, -Math.PI * 0.06, 1.05, 9, 17, sim.furSwayPhase + 1.1, 506, 0.96);

    // Flanking low-profile crossed savage talons gripping horizontally along top rail (rise <= 11.5px)
    for (var cSide = -1; cSide <= 1; cSide += 2) {
      ctx.save?.();
      ctx.scale?.(cSide, 1);
      drawBeastTalon(ctx, { x: 12, y: -4.5 }, { x: 26, y: -10.5 }, { x: 38, y: -1.5 }, 2.7, 1.55, 0.64, bonePat, { x: 0.7, y: 1.2 });
      drawBeastTalon(ctx, { x: 14, y: -1.2 }, { x: 24, y: -5.2 }, { x: 31, y: 2.4 }, 2.1, 1.2, 0.68, bonePat, { x: 0.6, y: 1.0 });
      ctx.restore?.();
    }

    // Compact fierce gaunt wolf-beast cranial brow & snarling jaw (top <= -12.0px -> total rise <= 13px above fy!)
    var jawG = isFn(ctx.createLinearGradient) ? ctx.createLinearGradient(-15, -12, 15, 6) : null;
    if (jawG) {
      jawG.addColorStop(0, '#ddd0bc');
      jawG.addColorStop(0.55, '#8c7a66');
      jawG.addColorStop(1, '#3b2e26');
    }
    ctx.fillStyle = jawG || '#9d8c78';
    ctx.beginPath?.();
    ctx.moveTo?.(0, -12.2);
    ctx.quadraticCurveTo?.(4.5, -9.2, 16.2, -10.2);
    ctx.quadraticCurveTo?.(16.6, -5.2, 14.2, -2.0);
    ctx.lineTo?.(11.2, 2.4);
    ctx.lineTo?.(7.2, 4.6);
    ctx.lineTo?.(3.0, 1.6);
    ctx.lineTo?.(0, 4.4);
    ctx.lineTo?.(-3.0, 1.6);
    ctx.lineTo?.(-7.2, 4.6);
    ctx.lineTo?.(-11.2, 2.4);
    ctx.lineTo?.(-14.2, -2.0);
    ctx.quadraticCurveTo?.(-16.6, -5.2, -16.2, -10.2);
    ctx.quadraticCurveTo?.(-4.5, -9.2, 0, -12.2);
    ctx.closePath?.();
    ctx.fill?.();
    if (bonePat) {
      ctx.save?.();
      ctx.globalAlpha = 0.36;
      ctx.fillStyle = bonePat;
      ctx.fill?.();
      ctx.restore?.();
    }
    ctx.strokeStyle = '#1b120e';
    ctx.lineWidth = 0.85;
    ctx.stroke?.();

    // Jagged brow ridges & cranial fracture suture
    ctx.strokeStyle = 'rgba(28, 16, 12, 0.82)';
    ctx.lineWidth = 0.72;
    ctx.beginPath?.();
    ctx.moveTo?.(0, -11.5);
    ctx.lineTo?.(0, -4.5);
    ctx.moveTo?.(-12.5, -8.2);
    ctx.lineTo?.(-3.2, -3.5);
    ctx.moveTo?.(12.5, -8.2);
    ctx.lineTo?.(3.2, -3.5);
    ctx.stroke?.();

    // 4 curved blood-tipped ivory canine fangs bared downward over the top bevel
    drawBeastTalon(ctx, { x: -8.8, y: 0.2 }, { x: -9.4, y: 3.4 }, { x: -7.4, y: 5.5 }, 1.65, 0.95, 0.56, bonePat, { x: 0.4, y: 0.7 });
    drawBeastTalon(ctx, { x: 8.8, y: 0.2 }, { x: 9.4, y: 3.4 }, { x: 7.4, y: 5.5 }, 1.65, 0.95, 0.56, bonePat, { x: -0.4, y: 0.7 });
    drawBeastTalon(ctx, { x: -3.6, y: 0.8 }, { x: -3.8, y: 3.0 }, { x: -2.8, y: 4.8 }, 1.15, 0.65, 0.48, bonePat, { x: 0.3, y: 0.6 });
    drawBeastTalon(ctx, { x: 3.6, y: 0.8 }, { x: 3.8, y: 3.0 }, { x: 2.8, y: 4.8 }, 1.15, 0.65, 0.48, bonePat, { x: -0.3, y: 0.6 });

    // Recessed nasal cleft & fierce narrow smoldering Blood-Moon eyes
    ctx.fillStyle = '#120807';
    ctx.beginPath?.();
    ctx.moveTo?.(0, -3.5);
    ctx.lineTo?.(2.2, 0.5);
    ctx.lineTo?.(0, 1.5);
    ctx.lineTo?.(-2.2, 0.5);
    ctx.closePath?.();
    ctx.fill?.();

    ctx.fillStyle = '#0c0505';
    ctx.beginPath?.();
    ctx.ellipse?.(-5.6, -5.2, 3.4, 1.25, -0.34, 0, Math.PI * 2);
    ctx.ellipse?.(5.6, -5.2, 3.4, 1.25, 0.34, 0, Math.PI * 2);
    ctx.fill?.();

    ctx.fillStyle = 'rgba(217, 56, 30, ' + (0.72 + 0.28 * emberGlow).toFixed(2) + ')';
    ctx.beginPath?.();
    ctx.ellipse?.(-5.5, -5.2, 2.2, 0.82, -0.34, 0, Math.PI * 2);
    ctx.ellipse?.(5.5, -5.2, 2.2, 0.82, 0.34, 0, Math.PI * 2);
    ctx.fill?.();
    ctx.fillStyle = '#ffd89a';
    ctx.beginPath?.();
    ctx.arc?.(-5.2, -5.2, 0.58, 0, Math.PI * 2);
    ctx.arc?.(5.2, -5.2, 0.58, 0, Math.PI * 2);
    ctx.fill?.();
    ctx.restore?.();

    // 4. Gradual Physical Fresh Blood Seepage & Gravity Dripping (21 Staggered Emitters across flanks, corners & open bottom-center, fading cleanly >= 22px inside canvas!)
    var emitters = dripEmitters || [];
    for (var di = 0; di < emitters.length; di += 1) {
      var em = emitters[di];
      var dx = fx;
      var dy = fy;
      if (em.kind === 'TL_CLAW') {
        dx = fx + em.offX;
        dy = fy + em.offY;
      } else if (em.kind === 'TR_CLAW') {
        dx = fx + fw + em.offX;
        dy = fy + em.offY;
      } else if (em.kind === 'BL_CLAW') {
        dx = fx + em.offX;
        dy = fy + fh + em.offY;
      } else if (em.kind === 'BR_CLAW') {
        dx = fx + fw + em.offX;
        dy = fy + fh + em.offY;
      } else if (em.kind === 'L_FLANK') {
        dx = fx + em.offX + Math.sin(sim.furSwayPhase + em.swayPhase) * 0.85;
        dy = fy + fh * em.u + em.offY;
      } else if (em.kind === 'R_FLANK') {
        dx = fx + fw + em.offX + Math.sin(sim.furSwayPhase + em.swayPhase) * 0.85;
        dy = fy + fh * em.u + em.offY;
      } else if (em.kind === 'BOT_MID') {
        dx = fx + fw * em.u + em.offX + Math.sin(sim.furSwayPhase + em.swayPhase) * 0.55;
        dy = fy + fh + em.offY;
      }
      var cyc = (em.phaseOffset + sim.bloodDripClock * em.speed) % 1;
      var dSnap = outDrops && (di % 2 === 0) ? { id: em.id, x: 0, y: 0, p: 0 } : null;
      drawBeastDripCycle(ctx, dx, dy, em.maxR, em.fallDist, cyc, boxW, boxH, 22, dSnap);
      if (dSnap && outDrops) outDrops.push(dSnap);
    }

    // 5. Restrained Old Yharnam ash cinders drifting along outer flanks (<= 8 subtle sparks, C1 continuous)
    var safeMinX = SAFE_MARGIN + 4;
    var safeMaxX = Math.max(safeMinX + 4, boxW - SAFE_MARGIN - 4);
    var safeMinY = SAFE_MARGIN + 4;
    var safeMaxY = Math.max(safeMinY + 4, boxH - SAFE_MARGIN - 4);
    var emberLimit = Math.min(8, embers.length);
    for (var ei = 0; ei < emberLimit; ei += 1) {
      var ep = embers[ei];
      var prog = (ep.t + sim.emberClock * ep.speed) % 1;
      var baseX = ep.side < 0 ? fx - 14 - ep.tone * 18 : fx + fw + 14 + ep.tone * 18;
      var ex = clampInsideCanvas(baseX + Math.sin(sim.cinderSwayPhase + ep.phase) * ep.drift, safeMinX, safeMaxX);
      var ey = clampInsideCanvas(lerp(fy + fh + 2, fy - 12, prog), safeMinY, safeMaxY);
      var fade = Math.sin(prog * Math.PI);
      var alpha = clamp((0.24 + 0.42 * emberGlow) * fade, 0, 0.72);
      if (alpha > 0.03) {
        ctx.fillStyle = ep.tone > 0.48
          ? 'rgba(249, 115, 22, ' + alpha.toFixed(3) + ')'
          : 'rgba(217, 56, 30, ' + alpha.toFixed(3) + ')';
        ctx.beginPath?.();
        ctx.arc?.(ex, ey, ep.size * 0.85, 0, Math.PI * 2);
        ctx.fill?.();
      }
      if (outSnapshots && ei < 6) {
        outSnapshots.push({ id: ep.id, x: Number(ex.toFixed(2)), y: Number(ey.toFixed(2)) });
      }
    }

    ctx.restore?.();
  }

  function drawOuterGodsCosmosFrame(ctx, fx, fy, fw, fh, boxW, boxH, sim, fsObj, stars, outSnapshots, patterns, pointerOffset) {
    var midX = fx + fw * 0.5;
    var midY = fy + fh * 0.5;
    var fMix = sim.focusMix;
    var sMix = sim.streamMix;
    var dilateMix = 0.5 + 0.5 * Math.sin(sim.eyeDilationPhase);
    var ptrGx = pointerOffset ? pointerOffset.x : 0;
    var ptrGy = pointerOffset ? pointerOffset.y : 0;
    var gazeX = clamp(Math.cos(sim.gazeDriftPhase) * 0.95 + ptrGx * 0.65, -1.6, 1.6);
    var gazeY = clamp(Math.sin(sim.gazeDriftPhase * 0.85) * 0.58 + ptrGy * 0.45, -1.1, 1.1);
    var astroGlow = clamp(blendStateVal(0.48, 0.76, 0.96, fMix, sMix), 0.25, 1.0);
    var silPat = patterns ? patterns.tarnishedSilver : null;
    var nebPat = patterns ? patterns.nebulaGrain : null;

    ctx.save?.();
    // Hard outer safety clip: 0 pixels in outer 18px border
    ctx.beginPath?.();
    ctx.rect?.(SAFE_MARGIN, SAFE_MARGIN, boxW - SAFE_MARGIN * 2, boxH - SAFE_MARGIN * 2);
    if (isFn(ctx.clip)) ctx.clip();

    // 1. Evenodd perimeter clip inside SAFE_MARGIN with zero interior occlusion
    ctx.save?.();
    ctx.beginPath?.();
    ctx.rect?.(SAFE_MARGIN, SAFE_MARGIN, boxW - SAFE_MARGIN * 2, boxH - SAFE_MARGIN * 2);
    traceRoundedRect(ctx, fx + 3, fy + 3, Math.max(8, fw - 6), Math.max(8, fh - 6), 12);
    if (isFn(ctx.clip)) ctx.clip('evenodd');

    // Midnight-indigo contact shadow
    ctx.strokeStyle = 'rgba(4, 3, 16, 0.84)';
    ctx.lineWidth = 7.6;
    ctx.beginPath?.();
    traceRoundedRect(ctx, fx - 1.2, fy - 1.2, fw + 2.4, fh + 2.4, 14.5);
    ctx.stroke?.();

    // Starfield-obsidian inner chassis + tarnished antique-silver pattern
    var obsG = isFn(ctx.createLinearGradient)
      ? ctx.createLinearGradient(fx, fy, fx + fw, fy + fh)
      : null;
    if (obsG) {
      obsG.addColorStop(0, fsObj.ironPrimary || '#1e1b3a');
      obsG.addColorStop(0.5, fsObj.ironSecondary || '#111024');
      obsG.addColorStop(1, fsObj.ironDark || '#080714');
    }
    ctx.strokeStyle = obsG || '#16142c';
    ctx.lineWidth = 5.0;
    ctx.beginPath?.();
    traceRoundedRect(ctx, fx - 0.8, fy - 0.8, fw + 1.6, fh + 1.6, 14.5);
    ctx.stroke?.();
    if (silPat) {
      ctx.save?.();
      ctx.globalAlpha = 0.34;
      ctx.strokeStyle = silPat;
      ctx.lineWidth = 4.6;
      ctx.stroke?.();
      ctx.restore?.();
    }

    // Outer stepped antique-silver trim + silky gliding moonlight sheen
    var gleamU = (sim.orbitPhase * 0.14) % 1;
    var gLo = clamp(gleamU - 0.14, 0.02, 0.96);
    var gHi = clamp(gleamU + 0.14, gLo + 0.02, 0.98);
    var silG = isFn(ctx.createLinearGradient)
      ? ctx.createLinearGradient(fx, fy, fx + fw, fy)
      : null;
    if (silG) {
      silG.addColorStop(0, '#475569');
      silG.addColorStop(gLo, '#94a3b8');
      silG.addColorStop(clamp(gleamU, 0.03, 0.97), '#f8fafc');
      silG.addColorStop(gHi, '#a5b4fc');
      silG.addColorStop(1, '#475569');
    }
    ctx.strokeStyle = silG || '#b8c4d9';
    ctx.lineWidth = 1.35;
    ctx.beginPath?.();
    traceRoundedRect(ctx, fx - 2.6, fy - 2.6, fw + 5.2, fh + 5.2, 15.8);
    ctx.stroke?.();

    // Inner obsidian hairline bevel
    ctx.strokeStyle = 'rgba(129, 140, 248, ' + (0.28 + 0.24 * astroGlow).toFixed(2) + ')';
    ctx.lineWidth = 0.78;
    ctx.beginPath?.();
    traceRoundedRect(ctx, fx + 1.4, fy + 1.4, fw - 2.8, fh - 2.8, 13);
    ctx.stroke?.();

    // Engraved astronomical degree graduations & waxing/waning lunar phase pips along top & bottom rails
    ctx.strokeStyle = 'rgba(184, 196, 224, ' + (0.34 + 0.28 * astroGlow).toFixed(2) + ')';
    ctx.lineWidth = 0.65;
    var tickIdx = 0;
    for (var dx = fx + 30; dx < fx + fw - 30; dx += 11) {
      tickIdx += 1;
      if (Math.abs(dx - midX) < 46) continue;
      var isMajor = tickIdx % 4 === 0;
      var tickH = isMajor ? 4.2 : 2.0;
      ctx.beginPath?.();
      ctx.moveTo?.(dx, fy - 2.6);
      ctx.lineTo?.(dx, fy - 2.6 - tickH);
      ctx.stroke?.();
      if (isMajor && tickIdx % 8 === 0) {
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath?.();
        ctx.arc?.(dx, fy - 8.2, 1.35, 0, Math.PI * 2);
        ctx.fill?.();
        ctx.fillStyle = '#09081a';
        ctx.beginPath?.();
        ctx.arc?.(dx + (dx < midX ? 0.55 : -0.55), fy - 8.2, 1.05, 0, Math.PI * 2);
        ctx.fill?.();
      }
      if (Math.abs(dx - midX) > fw * 0.25) {
        ctx.beginPath?.();
        ctx.moveTo?.(dx, fy + fh + 2.6);
        ctx.lineTo?.(dx, fy + fh + 2.6 + (isMajor ? 3.4 : 1.8));
        ctx.stroke?.();
      }
    }

    // Left & Right Flanks: Gothic Astral Clocktower Stained-Glass Pilasters (lancet cutouts + nebula starfield + faceted crystal)
    var ribTop = fy + 20;
    var ribBot = fy + fh - 20;
    if (ribBot > ribTop + 14) {
      for (var side = -1; side <= 1; side += 2) {
        var rx = side < 0 ? fx - 14.5 : fx + fw + 2.5;
        var rw = 12;
        var pilG = isFn(ctx.createLinearGradient) ? ctx.createLinearGradient(rx, ribTop, rx + rw, ribBot) : null;
        if (pilG) {
          pilG.addColorStop(0, '#94a3b8');
          pilG.addColorStop(0.35, '#1e223d');
          pilG.addColorStop(0.7, '#334155');
          pilG.addColorStop(1, '#111328');
        }
        ctx.fillStyle = pilG || '#1b1d36';
        ctx.beginPath?.();
        ctx.moveTo?.(rx + rw * 0.5, ribTop - 5.5);
        ctx.lineTo?.(rx + rw, ribTop + 3.5);
        ctx.lineTo?.(rx + rw, ribBot - 3.5);
        ctx.lineTo?.(rx + rw * 0.5, ribBot + 5.5);
        ctx.lineTo?.(rx, ribBot - 3.5);
        ctx.lineTo?.(rx, ribTop + 3.5);
        ctx.closePath?.();
        ctx.fill?.();
        if (silPat) {
          ctx.save?.();
          ctx.globalAlpha = 0.36;
          ctx.fillStyle = silPat;
          ctx.fill?.();
          ctx.restore?.();
        }
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.65)';
        ctx.lineWidth = 0.85;
        ctx.stroke?.();

        // Pointed Gothic lancet window opening revealing swirling nebula starfield
        var winX = rx + 2.4;
        var winW = rw - 4.8;
        ctx.fillStyle = '#060514';
        ctx.beginPath?.();
        ctx.moveTo?.(winX + winW * 0.5, ribTop + 3.5);
        ctx.quadraticCurveTo?.(winX + winW, ribTop + 8, winX + winW, ribTop + 13);
        ctx.lineTo?.(winX + winW, ribBot - 13);
        ctx.quadraticCurveTo?.(winX + winW, ribBot - 8, winX + winW * 0.5, ribBot - 3.5);
        ctx.quadraticCurveTo?.(winX, ribBot - 8, winX, ribBot - 13);
        ctx.lineTo?.(winX, ribTop + 13);
        ctx.quadraticCurveTo?.(winX, ribTop + 8, winX + winW * 0.5, ribTop + 3.5);
        ctx.closePath?.();
        ctx.fill?.();
        if (nebPat) {
          ctx.save?.();
          ctx.globalAlpha = 0.78;
          ctx.fillStyle = nebPat;
          ctx.fill?.();
          ctx.restore?.();
        }
        ctx.strokeStyle = 'rgba(165, 180, 252, 0.55)';
        ctx.lineWidth = 0.6;
        ctx.stroke?.();

        // Faceted lunar-silver crystal boss at midpoint
        var lx = rx + rw * 0.5;
        var cg = isFn(ctx.createLinearGradient) ? ctx.createLinearGradient(lx - 4, midY - 8, lx + 4, midY + 8) : null;
        if (cg) {
          cg.addColorStop(0, '#e0f2fe');
          cg.addColorStop(0.45, 'rgba(103, 232, 249, ' + (0.55 + 0.35 * astroGlow).toFixed(2) + ')');
          cg.addColorStop(1, '#4f46e5');
        }
        ctx.fillStyle = cg || '#67e8f9';
        ctx.beginPath?.();
        ctx.moveTo?.(lx, midY - 7.8);
        ctx.lineTo?.(lx + 3.6, midY);
        ctx.lineTo?.(lx, midY + 7.8);
        ctx.lineTo?.(lx - 3.6, midY);
        ctx.closePath?.();
        ctx.fill?.();
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 0.65;
        ctx.stroke?.();
        ctx.beginPath?.();
        ctx.moveTo?.(lx, midY - 7.8);
        ctx.lineTo?.(lx, midY + 7.8);
        ctx.moveTo?.(lx - 3.6, midY);
        ctx.lineTo?.(lx + 3.6, midY);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.lineWidth = 0.45;
        ctx.stroke?.();
      }
    }
    ctx.restore?.();

    // 2. Four Pierced Astral Clocktower Astrolabe Reliquary Corners with Wet Insight Eyes
    drawOuterGodCornerRing(ctx, fx + 2, fy + 2, 1, 1, false, sim.orbitPhase, dilateMix, gazeX, gazeY, patterns);
    drawOuterGodCornerRing(ctx, fx + fw - 2, fy + 2, -1, 1, false, sim.orbitPhase + 0.8, dilateMix, gazeX, gazeY, patterns);
    drawOuterGodCornerRing(ctx, fx + 2, fy + fh - 3, 1, -1, false, sim.orbitPhase + 1.6, dilateMix, gazeX, gazeY, patterns);
    drawOuterGodCornerRing(ctx, fx + fw - 2, fy + fh - 3, -1, -1, false, sim.orbitPhase + 2.4, dilateMix, gazeX, gazeY, patterns);

    // 3. Top-Center Grand Paleblood Eclipsed Moon & Astral Clocktower Corona (~88px wide at midX, fy - 4)
    ctx.save?.();
    ctx.beginPath?.();
    ctx.rect?.(SAFE_MARGIN, SAFE_MARGIN, boxW - SAFE_MARGIN * 2, boxH - SAFE_MARGIN * 2);
    traceRoundedRect(ctx, fx + 5, fy + 11.5, Math.max(8, fw - 10), Math.max(8, fh - 18), 10);
    if (isFn(ctx.clip)) ctx.clip('evenodd');
    ctx.translate?.(midX, fy - 4);

    // Blazing subtle eclipse corona halo (clipped strictly outside composer text interior)
    if (isFn(ctx.createRadialGradient)) {
      var corG = ctx.createRadialGradient(0, 0, 7, 0, 0, 20);
      corG.addColorStop(0, 'rgba(226, 232, 240, ' + (0.28 + 0.20 * astroGlow).toFixed(2) + ')');
      corG.addColorStop(0.55, 'rgba(129, 140, 248, ' + (0.16 + 0.14 * astroGlow).toFixed(2) + ')');
      corG.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = corG;
      ctx.beginPath?.();
      ctx.arc?.(0, 0, 20, 0, Math.PI * 2);
      ctx.fill?.();
    }

    // Pierced Gothic Astral Clocktower filigree wings spanning +-44px (= 88px total!)
    for (var wSide = -1; wSide <= 1; wSide += 2) {
      ctx.save?.();
      ctx.scale?.(wSide, 1);
      var wg = isFn(ctx.createLinearGradient) ? ctx.createLinearGradient(11, -10, 44, 4) : null;
      if (wg) {
        wg.addColorStop(0, '#cbd5e1');
        wg.addColorStop(0.55, '#7c8ba1');
        wg.addColorStop(1, '#334155');
      }
      ctx.fillStyle = 'rgba(12, 11, 28, 0.86)';
      ctx.strokeStyle = wg || '#94a3b8';
      ctx.lineWidth = 1.55;
      ctx.lineCap = 'round';
      ctx.beginPath?.();
      ctx.moveTo?.(11, -4.5);
      ctx.quadraticCurveTo?.(26, -15.5, 44, -1.5);
      ctx.quadraticCurveTo?.(31, -3.5, 14, 3.0);
      ctx.closePath?.();
      ctx.fill?.();
      ctx.stroke?.();

      // Pierced Gothic lancet tracery & spire needles
      ctx.strokeStyle = 'rgba(165, 180, 252, 0.72)';
      ctx.lineWidth = 0.78;
      ctx.beginPath?.();
      ctx.moveTo?.(14, -1.5);
      ctx.quadraticCurveTo?.(25, -8.5, 36, -1.5);
      ctx.moveTo?.(21, -9.8);
      ctx.lineTo?.(23.5, -14.8);
      ctx.moveTo?.(29, -8.0);
      ctx.lineTo?.(32.5, -11.8);
      ctx.stroke?.();
      // Tiny silver trefoil eye inside wing arch
      ctx.fillStyle = 'rgba(103, 232, 249, 0.58)';
      ctx.beginPath?.();
      ctx.arc?.(22.5, -4.6, 1.15, 0, Math.PI * 2);
      ctx.fill?.();
      ctx.restore?.();
    }

    // Fine Lady Maria Astral Clocktower hour & minute clock hands rotating slowly behind eclipse rim
    for (var hand = 0; hand < 2; hand += 1) {
      ctx.save?.();
      ctx.rotate?.(hand === 0 ? sim.orbitPhase * 0.25 - 0.85 : sim.orbitPhase * 1.15 + 1.1);
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.78)';
      ctx.lineWidth = hand === 0 ? 1.15 : 0.78;
      ctx.beginPath?.();
      ctx.moveTo?.(0, 0);
      ctx.lineTo?.(0, hand === 0 ? -15.6 : -18.2);
      ctx.stroke?.();
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath?.();
      ctx.moveTo?.(0, hand === 0 ? -17.2 : -19.8);
      ctx.lineTo?.(1.3, hand === 0 ? -14.0 : -16.8);
      ctx.lineTo?.(-1.3, hand === 0 ? -14.0 : -16.8);
      ctx.closePath?.();
      ctx.fill?.();
      ctx.restore?.();
    }

    // Tilted fine celestial orbit ring + 2 orbiting moonlet nodes
    ctx.save?.();
    ctx.rotate?.(-0.22);
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.54)';
    ctx.lineWidth = 0.75;
    ctx.beginPath?.();
    ctx.ellipse?.(0, 0, 29, 7.2, 0, 0, Math.PI * 2);
    ctx.stroke?.();
    var mAng = sim.orbitPhase * 0.9;
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath?.();
    ctx.arc?.(Math.cos(mAng) * 29, Math.sin(mAng) * 7.2, 1.45, 0, Math.PI * 2);
    ctx.fill?.();
    ctx.fillStyle = '#c084fc';
    ctx.beginPath?.();
    ctx.arc?.(Math.cos(mAng + Math.PI) * 29, Math.sin(mAng + Math.PI) * 7.2, 1.15, 0, Math.PI * 2);
    ctx.fill?.();
    ctx.restore?.();

    // Counter-rotating Astral Clocktower dial halo & razor-thin clock hands
    ctx.save?.();
    ctx.rotate?.(sim.orbitPhase * 0.45);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.80)';
    ctx.lineWidth = 1.05;
    ctx.beginPath?.();
    ctx.arc?.(0, 0, 14.2, -0.5, 2.0);
    ctx.stroke?.();
    ctx.beginPath?.();
    ctx.arc?.(0, 0, 14.2, Math.PI - 0.5, Math.PI + 2.0);
    ctx.stroke?.();
    for (var ct = 0; ct < 12; ct += 1) {
      var ca = (ct / 12) * Math.PI * 2;
      ctx.strokeStyle = ct % 3 === 0 ? '#f8fafc' : 'rgba(165, 180, 252, 0.65)';
      ctx.lineWidth = ct % 3 === 0 ? 0.9 : 0.5;
      ctx.beginPath?.();
      ctx.moveTo?.(Math.cos(ca) * 12.2, Math.sin(ca) * 12.2);
      ctx.lineTo?.(Math.cos(ca) * 14.8, Math.sin(ca) * 14.8);
      ctx.stroke?.();
    }
    ctx.restore?.();

    // Clocktower pointed Gothic crown pinnacle above moon
    ctx.fillStyle = '#1b1d36';
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 0.85;
    ctx.beginPath?.();
    ctx.moveTo?.(0, -19.8);
    ctx.lineTo?.(4.2, -11.5);
    ctx.lineTo?.(-4.2, -11.5);
    ctx.closePath?.();
    ctx.fill?.();
    ctx.stroke?.();

    // Photorealistic shaded Paleblood Eclipsed Moon disc + razor-crisp corona rim
    ctx.fillStyle = '#070615';
    ctx.beginPath?.();
    ctx.arc?.(0, 0, 11.2, 0, Math.PI * 2);
    ctx.fill?.();
    if (nebPat) {
      ctx.save?.();
      ctx.globalAlpha = 0.65;
      ctx.fillStyle = nebPat;
      ctx.fill?.();
      ctx.restore?.();
    }
    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 1.45;
    ctx.stroke?.();

    // Serene luminous vertical cosmic slit-eye gazing from eclipse core
    drawInsightEye(
      ctx,
      0,
      0,
      8.0,
      5.5,
      '#6366f1',
      '#67e8f9',
      dilateMix,
      gazeX,
      gazeY,
      'rgba(241, 245, 249, 0.88)'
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
      sx = clampInsideCanvas(sx + Math.sin(sim.orbitPhase + sp.phase) * sp.drift, safeMinX, safeMaxX);
      sy = clampInsideCanvas(sy + Math.cos(sim.gazeDriftPhase + sp.phase) * sp.drift * 0.5, safeMinY, safeMaxY);
      var twinkle = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(sim.eyeDilationPhase * 1.4 + sp.phase), 2);
      var col = sp.tone > 0.55 ? '#67e8f9' : sp.tone > 0.25 ? '#e2e8f0' : '#c084fc';
      drawStarSparkle(ctx, sx, sy, sp.size * 1.45, sim.orbitPhase * 0.5 + sp.phase, col, twinkle * astroGlow);
      if (outSnapshots && si < 6) {
        outSnapshots.push({ id: sp.id, x: Number(sx.toFixed(2)), y: Number(sy.toFixed(2)) });
      }
    }

    ctx.restore?.();
  }

  function createAbyssalTentacleSpecs() {
    return [
      { id: 'GO_L1', side: -1, baseRadius: 5.8, tipRadius: 0.52, phase: 0.35, hasSuckers: true },
      { id: 'GO_L2', side: -1, baseRadius: 3.8, tipRadius: 0.46, phase: 2.15, hasSuckers: true },
      { id: 'GO_L3', side: -1, baseRadius: 3.2, tipRadius: 0.46, phase: 4.10, hasSuckers: false },
      { id: 'GO_R1', side: 1, baseRadius: 5.8, tipRadius: 0.52, phase: 1.35, hasSuckers: true },
      { id: 'GO_R2', side: 1, baseRadius: 3.8, tipRadius: 0.46, phase: 3.25, hasSuckers: true },
      { id: 'GO_R3', side: 1, baseRadius: 3.2, tipRadius: 0.46, phase: 5.15, hasSuckers: false },
    ];
  }

  function getAbyssalWaypoints(spec, fx, fy, fw, fh) {
    // All waypoints keep bottom center [fx + fw * 0.24 .. fx + fw * 0.76] completely clear (<= 7px overhang)
    // and weave smoothly through Pass 1 (under) & Pass 2 (over) at z === 0 outside the rail.
    if (spec.id === 'GO_L1') {
      return [
        { x: fx + 34, y: fy + fh - 7.5, z: -1, amp: 0.05 },
        { x: fx + 15, y: fy + fh + 6.5, z: -0.5, amp: 0.25 },
        { x: fx - 12, y: fy + fh + 5.0, z: 0.0, amp: 0.34 },
        { x: fx - 2.2, y: fy + fh - 5.0, z: 1.0, amp: 0.14 },
        { x: fx - 13.5, y: fy + fh * 0.66, z: 0.0, amp: 0.36 },
        { x: fx - 17.5, y: fy + fh * 0.40, z: -0.7, amp: 0.52 },
        { x: fx - 11.5, y: fy + fh * 0.15, z: 0.0, amp: 0.30 },
        { x: fx + 2.5, y: fy + 1.5, z: 1.0, amp: 0.16 },
        { x: fx + 34, y: fy - 1.5, z: 0.8, amp: 0.36 },
        { x: fx + 68, y: fy - 9.5, z: 0.3, amp: 0.78 },
      ];
    }
    if (spec.id === 'GO_L2') {
      return [
        { x: fx + 16, y: fy + fh * 0.20, z: -1, amp: 0.06 },
        { x: fx - 13.0, y: fy + fh * 0.34, z: 0.0, amp: 0.34 },
        { x: fx - 1.2, y: fy + fh * 0.52, z: 1.0, amp: 0.14 },
        { x: fx - 15.5, y: fy + fh * 0.72, z: 0.0, amp: 0.42 },
        { x: fx - 24.0, y: fy + fh * 0.88, z: -0.4, amp: 0.66 },
        { x: fx - 9.0, y: fy + fh + 7.5, z: 0.2, amp: 0.86 },
      ];
    }
    if (spec.id === 'GO_L3') {
      return [
        { x: fx + fw * 0.10, y: fy + fh - 6.0, z: -1, amp: 0.05 },
        { x: fx + fw * 0.125, y: fy + fh + 6.4, z: 0.0, amp: 0.26 },
        { x: fx + fw * 0.15, y: fy + fh - 0.5, z: 1.0, amp: 0.14 },
        { x: fx + fw * 0.175, y: fy + fh + 5.8, z: 0.4, amp: 0.52 },
        { x: fx + fw * 0.205, y: fy + fh + 7.6, z: 0.2, amp: 0.78 },
      ];
    }
    if (spec.id === 'GO_R1') {
      return [
        { x: fx + fw - 56, y: fy + 9.0, z: -1, amp: 0.05 },
        { x: fx + fw - 36, y: fy - 8.5, z: 0.0, amp: 0.28 },
        { x: fx + fw - 18, y: fy - 2.2, z: 1.0, amp: 0.16 },
        { x: fx + fw - 2.0, y: fy + 3.0, z: 1.0, amp: 0.14 },
        { x: fx + fw + 13.0, y: fy + fh * 0.30, z: 0.0, amp: 0.34 },
        { x: fx + fw + 17.0, y: fy + fh * 0.56, z: -0.7, amp: 0.52 },
        { x: fx + fw + 11.5, y: fy + fh * 0.82, z: 0.0, amp: 0.30 },
        { x: fx + fw - 2.2, y: fy + fh - 2.2, z: 1.0, amp: 0.14 },
        { x: fx + fw - 24.0, y: fy + fh + 6.5, z: 0.5, amp: 0.48 },
        { x: fx + fw - 54.0, y: fy + fh + 8.0, z: 0.2, amp: 0.78 },
      ];
    }
    if (spec.id === 'GO_R2') {
      return [
        { x: fx + fw - 16, y: fy + fh * 0.80, z: -1, amp: 0.06 },
        { x: fx + fw + 13.0, y: fy + fh * 0.66, z: 0.0, amp: 0.34 },
        { x: fx + fw + 1.2, y: fy + fh * 0.48, z: 1.0, amp: 0.14 },
        { x: fx + fw + 15.5, y: fy + fh * 0.28, z: 0.0, amp: 0.42 },
        { x: fx + fw + 24.0, y: fy + fh * 0.12, z: -0.4, amp: 0.66 },
        { x: fx + fw + 8.0, y: fy - 8.5, z: 0.2, amp: 0.86 },
      ];
    }
    return [
      { x: fx + fw * 0.90, y: fy + fh - 6.0, z: -1, amp: 0.05 },
      { x: fx + fw * 0.875, y: fy + fh + 6.4, z: 0.0, amp: 0.26 },
      { x: fx + fw * 0.85, y: fy + fh - 0.5, z: 1.0, amp: 0.14 },
      { x: fx + fw * 0.825, y: fy + fh + 5.8, z: 0.4, amp: 0.52 },
      { x: fx + fw * 0.795, y: fy + fh + 7.6, z: 0.2, amp: 0.78 },
    ];
  }

  function drawGreatOnesAbyssalFrame(ctx, fx, fy, fw, fh, boxW, boxH, sim, fsObj, patterns, abyssalSpecs, spores, outSnapshots, reactById) {
    var midX = fx + fw * 0.5;
    var midY = fy + fh * 0.5;
    var fMix = sim.focusMix;
    var sMix = sim.streamMix;
    var eyePulse = 0.5 + 0.5 * Math.sin(sim.eyeDilationPhase);
    var gazeX = Math.cos(sim.gazeDriftPhase) * 0.85;
    var gazeY = Math.sin(sim.gazeDriftPhase * 0.8) * 0.50;
    var bioGlow = clamp(blendStateVal(0.48, 0.74, 0.96, fMix, sMix), 0.25, 1.0);
    var abyssalPat = patterns ? patterns.abyssalSkin : null;
    var coralPat = patterns ? patterns.calcifiedCoral : null;
    var bonePat = patterns ? patterns.boneGrain : null;

    ctx.save?.();
    // Hard outer safety clip: 0 pixels in outer 18px border
    ctx.beginPath?.();
    ctx.rect?.(SAFE_MARGIN, SAFE_MARGIN, boxW - SAFE_MARGIN * 2, boxH - SAFE_MARGIN * 2);
    if (isFn(ctx.clip)) ctx.clip();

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
      var react = reactById ? reactById[sp.id] || null : null;
      var gm = sampleSplineGeometry(wps, sp, boxW, boxH, abSim, false, false, SAFE_INSET, react, 1);
      geoms.push(gm);
      if (outSnapshots) {
        outSnapshots.push({
          id: sp.id,
          x: Number(gm.sx[gm.segs].toFixed(2)),
          y: Number(gm.sy[gm.segs].toFixed(2)),
        });
      }
    }

    // 1. Pass 1: Under-composer abyssal tentacles + weathered calcified bone-coral rails & Chalice pilasters
    ctx.save?.();
    ctx.beginPath?.();
    ctx.rect?.(SAFE_MARGIN, SAFE_MARGIN, boxW - SAFE_MARGIN * 2, boxH - SAFE_MARGIN * 2);
    traceRoundedRect(ctx, fx + 3, fy + 3, Math.max(8, fw - 6), Math.max(8, fh - 6), 12);
    if (isFn(ctx.clip)) ctx.clip('evenodd');

    for (var g1 = 0; g1 < geoms.length; g1 += 1) {
      var gm1 = geoms[g1];
      for (var s1 = 0; s1 < gm1.spans.length; s1 += 1) {
        if (gm1.spans[s1].pass !== 1) continue;
        drawTentacleSpan(ctx, gm1, gm1.spans[s1].kStart, gm1.spans[s1].kEnd, 1, fx, fy, fw, fh, boxW, boxH, false, false, abyssalPat, 14, ABYSSAL_TENTACLE_PALETTE);
      }
    }

    // Deep abyssal contact shadow & weathered calcified pale-ivory bone-bronze rails
    ctx.strokeStyle = 'rgba(2, 10, 12, 0.84)';
    ctx.lineWidth = 7.8;
    ctx.beginPath?.();
    traceRoundedRect(ctx, fx - 1.2, fy - 1.2, fw + 2.4, fh + 2.4, 14.5);
    ctx.stroke?.();

    var boneG = isFn(ctx.createLinearGradient)
      ? ctx.createLinearGradient(fx, fy, fx + fw, fy + fh)
      : null;
    if (boneG) {
      boneG.addColorStop(0, fsObj.trimPrimary || '#d6ceba');
      boneG.addColorStop(0.35, fsObj.trimSecondary || '#8f846d');
      boneG.addColorStop(0.7, fsObj.trimHighlight || '#efe8d6');
      boneG.addColorStop(1, fsObj.trimDark || '#4a4338');
    }
    ctx.strokeStyle = boneG || '#d6ceba';
    ctx.lineWidth = 4.2;
    ctx.beginPath?.();
    traceRoundedRect(ctx, fx - 0.8, fy - 0.8, fw + 1.6, fh + 1.6, 14.5);
    ctx.stroke?.();
    if (coralPat) {
      ctx.save?.();
      ctx.globalAlpha = 0.36;
      ctx.strokeStyle = coralPat;
      ctx.lineWidth = 4.0;
      ctx.stroke?.();
      ctx.restore?.();
    }

    // Bioluminescent sea-teal under-seam glow & weathered Chalice frieze segments
    ctx.strokeStyle = 'rgba(45, 212, 191, ' + (0.30 + 0.34 * bioGlow).toFixed(2) + ')';
    ctx.lineWidth = 1.05;
    ctx.beginPath?.();
    traceRoundedRect(ctx, fx + 1.3, fy + 1.3, fw - 2.6, fh - 2.6, 13);
    ctx.stroke?.();

    ctx.strokeStyle = 'rgba(239, 232, 214, 0.42)';
    ctx.lineWidth = 0.75;
    for (var rx = fx + 36; rx < fx + fw - 36; rx += 26) {
      if (Math.abs(rx - midX) < 44) continue;
      ctx.fillStyle = '#52493b';
      ctx.beginPath?.();
      ctx.moveTo?.(rx - 4.5, fy - 1.5);
      ctx.lineTo?.(rx - 2.2, fy - 4.6);
      ctx.lineTo?.(rx + 2.2, fy - 4.6);
      ctx.lineTo?.(rx + 4.5, fy - 1.5);
      ctx.closePath?.();
      ctx.fill?.();
      ctx.stroke?.();
      if (Math.abs(rx - midX) > fw * 0.25) {
        ctx.beginPath?.();
        ctx.moveTo?.(rx - 3.6, fy + fh + 1.5);
        ctx.lineTo?.(rx, fy + fh + 4.2);
        ctx.lineTo?.(rx + 3.6, fy + fh + 1.5);
        ctx.closePath?.();
        ctx.fill?.();
        ctx.stroke?.();
      }
    }

    // Eroded Chalice-Dungeon stone & calcified bone side pilasters with carved Deep-Sea Caryll rune slits
    var pilTop = fy + 21;
    var pilBot = fy + fh - 21;
    if (pilBot > pilTop + 14) {
      for (var side = -1; side <= 1; side += 2) {
        var px = side < 0 ? fx - 14.5 : fx + fw + 2.5;
        var pw = 12;
        var pilG = isFn(ctx.createLinearGradient) ? ctx.createLinearGradient(px, pilTop, px + pw, pilBot) : null;
        if (pilG) {
          pilG.addColorStop(0, '#6e6554');
          pilG.addColorStop(0.5, '#3b352c');
          pilG.addColorStop(1, '#26211a');
        }
        ctx.fillStyle = pilG || '#3b352c';
        ctx.beginPath?.();
        ctx.moveTo?.(px + pw * 0.5, pilTop - 5);
        ctx.lineTo?.(px + pw, pilTop + 3);
        ctx.lineTo?.(px + pw - 0.8, midY);
        ctx.lineTo?.(px + pw, pilBot - 3);
        ctx.lineTo?.(px + pw * 0.5, pilBot + 5);
        ctx.lineTo?.(px, pilBot - 3);
        ctx.lineTo?.(px + 0.8, midY);
        ctx.lineTo?.(px, pilTop + 3);
        ctx.closePath?.();
        ctx.fill?.();
        if (coralPat) {
          ctx.save?.();
          ctx.globalAlpha = 0.45;
          ctx.fillStyle = coralPat;
          ctx.fill?.();
          ctx.restore?.();
        }
        ctx.strokeStyle = '#c4ba9e';
        ctx.lineWidth = 0.85;
        ctx.stroke?.();

        // Carved bioluminescent Deep Sea / Milkweed Caryll rune glyph
        var rcx = px + pw * 0.5;
        ctx.strokeStyle = 'rgba(45, 212, 191, ' + (0.50 + 0.40 * bioGlow).toFixed(2) + ')';
        ctx.lineWidth = 0.95;
        ctx.lineCap = 'round';
        ctx.beginPath?.();
        ctx.moveTo?.(rcx, pilTop + 6);
        ctx.lineTo?.(rcx, pilBot - 6);
        ctx.moveTo?.(rcx - 2.6, midY - 7);
        ctx.quadraticCurveTo?.(rcx, midY - 3, rcx + 2.6, midY - 7);
        ctx.moveTo?.(rcx - 2.8, midY + 1);
        ctx.lineTo?.(rcx + 2.8, midY + 1);
        ctx.moveTo?.(rcx - 2.2, midY + 6.5);
        ctx.quadraticCurveTo?.(rcx, midY + 3, rcx + 2.2, midY + 6.5);
        ctx.stroke?.();
      }
    }
    ctx.restore?.();

    // 2. Pass 2: Over-wrapping bruised-lavender & abyssal-teal Great One tentacles with sucker cups
    for (var g2 = 0; g2 < geoms.length; g2 += 1) {
      var gm2 = geoms[g2];
      for (var s2 = 0; s2 < gm2.spans.length; s2 += 1) {
        if (gm2.spans[s2].pass !== 2) continue;
        drawTentacleSpan(ctx, gm2, gm2.spans[s2].kStart, gm2.spans[s2].kEnd, 2, fx, fy, fw, fh, boxW, boxH, false, false, abyssalPat, 14, ABYSSAL_TENTACLE_PALETTE);
      }
    }

    // 3. Four Calcified Pitted Coral-Bone Corner Clasps with Recessed Micro-Insight Eye Clusters
    drawGreatOneCornerCrown(ctx, fx + 2, fy + 2, 1, 1, false, eyePulse, gazeX, gazeY, patterns);
    drawGreatOneCornerCrown(ctx, fx + fw - 2, fy + 2, -1, 1, false, eyePulse, gazeX, gazeY, patterns);
    drawGreatOneCornerCrown(ctx, fx + 2, fy + fh - 2, 1, -1, false, eyePulse, gazeX, gazeY, patterns);
    drawGreatOneCornerCrown(ctx, fx + fw - 2, fy + fh - 2, -1, -1, false, eyePulse, gazeX, gazeY, patterns);

    // 4. Top-Center Majestic Bifurcated Ebrietas Calcified Bone-Fan & Abyssal Eye Cluster (~82px wide at midX, fy - 4)
    ctx.save?.();
    ctx.beginPath?.();
    ctx.rect?.(SAFE_MARGIN, SAFE_MARGIN, boxW - SAFE_MARGIN * 2, boxH - SAFE_MARGIN * 2);
    traceRoundedRect(ctx, fx + 5, fy + 11.5, Math.max(8, fw - 10), Math.max(8, fh - 18), 10);
    if (isFn(ctx.clip)) ctx.clip('evenodd');
    ctx.translate?.(midX, fy - 4);

    // Undulating translucent bioluminescent sea-phantasm tendrils flanking bone fan
    for (var fSide = -1; fSide <= 1; fSide += 2) {
      ctx.save?.();
      ctx.scale?.(fSide, 1);
      var sway = Math.sin(sim.abyssalWavePhase + fSide) * 2.1;
      ctx.strokeStyle = 'rgba(45, 212, 191, ' + (0.56 + 0.34 * bioGlow).toFixed(2) + ')';
      ctx.lineWidth = 1.65;
      ctx.lineCap = 'round';
      ctx.beginPath?.();
      ctx.moveTo?.(14, 1);
      ctx.quadraticCurveTo?.(26, -6 + sway, 38, -2 + sway * 0.8);
      ctx.quadraticCurveTo?.(34, 4 + sway * 0.5, 25, 3);
      ctx.stroke?.();
      ctx.strokeStyle = 'rgba(192, 252, 244, ' + (0.36 + 0.25 * bioGlow).toFixed(2) + ')';
      ctx.lineWidth = 0.65;
      ctx.stroke?.();
      ctx.restore?.();
    }

    // Contact shadow behind Ebrietas bone-fan
    ctx.fillStyle = 'rgba(3, 10, 12, 0.84)';
    ctx.beginPath?.();
    ctx.ellipse?.(0, -1, 28, 14, 0, 0, Math.PI * 2);
    ctx.fill?.();

    // Sweeping bifurcated Ebrietas calcified coral-bone cranial fan (-41 .. +41 = 82px wide)
    for (var bSide = -1; bSide <= 1; bSide += 2) {
      ctx.save?.();
      ctx.scale?.(bSide, 1);
      var asym = bSide < 0 ? 1.0 : 0.94;
      drawTaperedBoneHorn(
        ctx,
        { x: 4, y: -3 },
        { x: 18, y: -19.5 * asym },
        { x: 40.5, y: -11.5 * asym },
        4.4,
        3.0,
        0.50,
        coralPat || bonePat,
        2,
        { x: 0.9, y: 1.4 }
      );
      drawTaperedBoneHorn(
        ctx,
        { x: 5, y: -1 },
        { x: 17, y: -13.0 * asym },
        { x: 35.5, y: -4.2 * asym },
        3.3,
        2.1,
        0.46,
        coralPat || bonePat,
        1,
        { x: 0.7, y: 1.1 }
      );
      drawTaperedBoneHorn(
        ctx,
        { x: 7, y: 1.5 },
        { x: 16, y: -6.5 * asym },
        { x: 28, y: 0.5 },
        2.4,
        1.5,
        0.42,
        coralPat || bonePat,
        1,
        { x: 0.6, y: 0.9 }
      );
      ctx.restore?.();
    }

    // Central carved calcified bone collar framing deeply sunken wet obsidian-teal abyssal cavity
    function traceEbrietasCore() {
      ctx.beginPath?.();
      ctx.moveTo?.(0, -14.2);
      ctx.quadraticCurveTo?.(12.2, -13.0, 16.0, -3.2);
      ctx.quadraticCurveTo?.(13.0, 7.2, 0, 11.4);
      ctx.quadraticCurveTo?.(-13.0, 7.2, -16.0, -3.2);
      ctx.quadraticCurveTo?.(-12.2, -13.0, 0, -14.2);
      ctx.closePath?.();
    }
    var crownG = isFn(ctx.createLinearGradient)
      ? ctx.createLinearGradient(-14, -14, 14, 12)
      : null;
    if (crownG) {
      crownG.addColorStop(0, '#efe8d6');
      crownG.addColorStop(0.5, '#a89c82');
      crownG.addColorStop(1, '#3d372c');
    }
    ctx.fillStyle = crownG || '#d6ceba';
    traceEbrietasCore();
    ctx.fill?.();
    if (coralPat) {
      ctx.save?.();
      ctx.globalAlpha = 0.48;
      ctx.fillStyle = coralPat;
      traceEbrietasCore();
      ctx.fill?.();
      ctx.restore?.();
    }
    ctx.strokeStyle = '#241f18';
    ctx.lineWidth = 0.95;
    traceEbrietasCore();
    ctx.stroke?.();

    // Deeply sunken irregular wet obsidian-teal cranial cavity + organic eye cluster
    ctx.fillStyle = '#051014';
    ctx.beginPath?.();
    ctx.moveTo?.(-1.5, -7.8);
    ctx.quadraticCurveTo?.(9.5, -7.5, 11.2, -1.2);
    ctx.quadraticCurveTo?.(9.2, 6.2, 0.5, 7.2);
    ctx.quadraticCurveTo?.(-9.4, 6.4, -11.2, -0.8);
    ctx.quadraticCurveTo?.(-9.6, -7.2, -1.5, -7.8);
    ctx.closePath?.();
    ctx.fill?.();
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.36)';
    ctx.lineWidth = 0.7;
    ctx.stroke?.();

    // Asymmetric cluster of 99-Insight amber-gold eyes nestled inside shadowed cavity folds
    drawInsightEye(
      ctx,
      -0.8,
      -0.4,
      5.0,
      3.5,
      '#b45309',
      '#fde68a',
      eyePulse,
      gazeX,
      gazeY,
      'rgba(36, 30, 22, 0.94)'
    );
    drawInsightEye(ctx, -7.2, -1.6, 2.0, 1.5, '#92400e', '#fbbf24', eyePulse, gazeX * 0.6, gazeY * 0.6, 'rgba(30, 24, 18, 0.92)');
    drawInsightEye(ctx, 6.4, -2.4, 1.85, 1.4, '#92400e', '#fbbf24', eyePulse, gazeX * 0.6, gazeY * 0.6, 'rgba(30, 24, 18, 0.92)');
    drawInsightEye(ctx, 5.2, 2.8, 2.15, 1.6, '#b45309', '#fcd34d', eyePulse, gazeX * 0.5, gazeY * 0.5, 'rgba(30, 24, 18, 0.92)');
    drawInsightEye(ctx, -4.4, 3.8, 1.55, 1.2, '#78350f', '#fbbf24', eyePulse, gazeX * 0.5, gazeY * 0.5, 'rgba(30, 24, 18, 0.92)');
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

    ctx.restore?.();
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
    var materialPatterns = null;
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
    var beastFurStrands = createBeastFurStrands(0x42454153);
    var beastDripEmitters = createBeastDripEmitters(0x44524950);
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
        materialPatterns = null;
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

        // Top-Center Recessed Dark Forged-Iron Caryll Hunter's Mark Crest (HD high-relief bevel + arterial ruby filigree)
        var crestY = fy - 1;
        var gCrest = createSvgNode(doc, 'g', {
          class: 'orca-bb-altar-crest',
          filter: 'url(#orca-bb-ao-shadow)',
        });
        gCrest.appendChild(
          createSvgNode(doc, 'path', {
            class: 'orca-bb-altar-spire',
            d:
              'M ' + (midX - 24) + ' ' + (crestY + 0.5) +
              ' L ' + (midX - 18) + ' ' + (crestY - 4.5) +
              ' L ' + (midX - 12) + ' ' + (crestY - 2.5) +
              ' L ' + (midX - 12) + ' ' + (crestY + 4.5) +
              ' L ' + (midX - 21) + ' ' + (crestY + 3.5) +
              ' Z ' +
              'M ' + (midX + 24) + ' ' + (crestY + 0.5) +
              ' L ' + (midX + 18) + ' ' + (crestY - 4.5) +
              ' L ' + (midX + 12) + ' ' + (crestY - 2.5) +
              ' L ' + (midX + 12) + ' ' + (crestY + 4.5) +
              ' L ' + (midX + 21) + ' ' + (crestY + 3.5) +
              ' Z',
            fill: 'url(#orca-bb-iron-grad)',
            stroke: 'url(#orca-bb-bronze-vert)',
          })
        );
        gCrest.appendChild(
          createSvgNode(doc, 'path', {
            class: 'orca-bb-altar-crest-plate',
            d:
              'M ' + midX + ' ' + (crestY - 15.5) +
              ' L ' + (midX + 13.5) + ' ' + (crestY - 7) +
              ' L ' + (midX + 16.8) + ' ' + (crestY + 1) +
              ' L ' + (midX + 9.5) + ' ' + (crestY + 9.5) +
              ' L ' + midX + ' ' + (crestY + 13.5) +
              ' L ' + (midX - 9.5) + ' ' + (crestY + 9.5) +
              ' L ' + (midX - 16.8) + ' ' + (crestY + 1) +
              ' L ' + (midX - 13.5) + ' ' + (crestY - 7) +
              ' Z',
            fill: 'url(#orca-bb-crest-plate-grad)',
            stroke: 'url(#orca-bb-bronze-vert)',
          })
        );
        gCrest.appendChild(
          createSvgNode(doc, 'path', {
            class: 'orca-bb-altar-crest-bezel',
            d:
              'M ' + midX + ' ' + (crestY - 11.8) +
              ' L ' + (midX + 10.6) + ' ' + (crestY - 5.2) +
              ' L ' + (midX + 12.6) + ' ' + (crestY + 0.6) +
              ' L ' + midX + ' ' + (crestY + 10.2) +
              ' L ' + (midX - 12.6) + ' ' + (crestY + 0.6) +
              ' L ' + (midX - 10.6) + ' ' + (crestY - 5.2) +
              ' Z',
            fill: '#0A080C',
            stroke: 'rgba(202, 212, 226, 0.30)',
          })
        );
        gCrest.appendChild(
          createSvgNode(doc, 'path', {
            class: 'orca-bb-altar-filigree',
            d:
              'M ' + (midX - 9.2) + ' ' + (crestY + 0.5) +
              ' Q ' + (midX - 6.8) + ' ' + (crestY - 3.6) + ', ' + (midX - 4.4) + ' ' + (crestY - 2.4) +
              ' M ' + (midX + 9.2) + ' ' + (crestY + 0.5) +
              ' Q ' + (midX + 6.8) + ' ' + (crestY - 3.6) + ', ' + (midX + 4.4) + ' ' + (crestY - 2.4) +
              ' M ' + (midX - 20) + ' ' + (crestY + 0.4) + ' L ' + (midX - 15) + ' ' + (crestY + 0.4) +
              ' M ' + (midX + 15) + ' ' + (crestY + 0.4) + ' L ' + (midX + 20) + ' ' + (crestY + 0.4),
            fill: 'none',
            stroke: '#8F1926',
          })
        );
        gCrest.appendChild(
          createSvgNode(doc, 'circle', {
            class: 'orca-bb-altar-gem',
            cx: midX - 19,
            cy: crestY + 0.4,
            r: 1.25,
          })
        );
        gCrest.appendChild(
          createSvgNode(doc, 'circle', {
            class: 'orca-bb-altar-gem',
            cx: midX + 19,
            cy: crestY + 0.4,
            r: 1.25,
          })
        );
        var runeD =
          'M ' + midX + ' ' + (crestY - 8.5) + ' L ' + midX + ' ' + (crestY + 7.0) +
          ' M ' + (midX - 5.8) + ' ' + (crestY - 6.2) + ' L ' + midX + ' ' + (crestY - 1.5) + ' L ' + (midX + 5.8) + ' ' + (crestY - 6.2) +
          ' M ' + (midX - 4.8) + ' ' + (crestY - 0.2) + ' L ' + (midX + 4.8) + ' ' + (crestY - 0.2) +
          ' M ' + (midX - 4.0) + ' ' + (crestY + 2.4) + ' L ' + midX + ' ' + (crestY + 6.6) + ' L ' + (midX + 4.0) + ' ' + (crestY + 2.4);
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

      var activeList = frameArch === 'great-ones-abyssal-frame' ? abyssalTentacles : tentacles;
      for (var ti = 0; ti < activeList.length; ti += 1) {
        var tSpec = activeList[ti];
        var cachedReact = tentacleReactCache[tSpec.id] || {
          strength: 0,
          uNearest: 0.7,
          dirSign: tSpec.side || 1,
        };
        var targetStrength = 0;
        var targetU = cachedReact.uNearest;
        var targetSign = cachedReact.dirSign;
        if (pointerFresh && fw > 0 && fh > 0) {
          var wps = frameArch === 'great-ones-abyssal-frame'
            ? getAbyssalWaypoints(tSpec, fx, fy, fw, fh)
            : getTentacleBlueprint(tSpec, fx, fy, fw, fh, sim.focusMix).waypoints;
          if (wps.length > 1) {
            var bestDist = 1e9;
            for (var wi = 1; wi < wps.length; wi += 1) {
              var wp = wps[wi];
              var dist = Math.hypot(localPtrX - wp.x, localPtrY - wp.y);
              if (dist < bestDist) {
                bestDist = dist;
                targetU = wi / (wps.length - 1);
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
      var gazeTargetX = 0;
      var gazeTargetY = 0;
      if (pointerFresh && fw > 0 && fh > 0) {
        gazeTargetX = clamp((localPtrX - (fx + fw * 0.5)) / Math.max(120, fw * 0.5), -1, 1);
        gazeTargetY = clamp((localPtrY - fy) / Math.max(80, fh), -1, 1);
      }
      pointerState.gazeX = (pointerState.gazeX || 0) + (gazeTargetX - (pointerState.gazeX || 0)) * kStrength;
      pointerState.gazeY = (pointerState.gazeY || 0) + (gazeTargetY - (pointerState.gazeY || 0)) * kStrength;

      var beastTargetStr = 0;
      if (pointerFresh && fw > 0 && fh > 0) {
        var nearLeft = Math.abs(localPtrX - fx);
        var nearRight = Math.abs(localPtrX - (fx + fw));
        var nearTop = Math.abs(localPtrY - fy);
        var nearBot = Math.abs(localPtrY - (fy + fh));
        var edgeDist = Math.min(nearLeft, nearRight, nearTop, nearBot);
        if (edgeDist < 68 && localPtrX >= fx - 60 && localPtrX <= fx + fw + 60 && localPtrY >= fy - 40 && localPtrY <= fy + fh + 40) {
          beastTargetStr = smoothstep(1 - edgeDist / 68);
        }
        pointerState.beastLocalX = pointerState.beastLocalX !== undefined
          ? pointerState.beastLocalX + (localPtrX - pointerState.beastLocalX) * kPos
          : localPtrX;
        pointerState.beastLocalY = pointerState.beastLocalY !== undefined
          ? pointerState.beastLocalY + (localPtrY - pointerState.beastLocalY) * kPos
          : localPtrY;
      }
      pointerState.beastStrength = (pointerState.beastStrength || 0) + (beastTargetStr - (pointerState.beastStrength || 0)) * kStrength;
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
        materialPatterns = buildMaterialPatterns(doc, ctx);
        skinPattern = materialPatterns ? materialPatterns.skinGrain : buildSkinGrainPattern(doc, ctx);
      }

      var dpr = clamp(Number(win?.devicePixelRatio || 1) || 1, 2, 3);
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
          var beastTips = [];
          var beastDrops = [];
          drawBeastsScourgeFrame(ctx, fx, fy, fw, fh, boxW, boxH, sim, fsObj, beastEmbers, beastParticles, materialPatterns, beastFurStrands, beastDripEmitters, pointerState, beastTips, beastDrops);
          lastMotionSnapshot = {
            tips: beastTips,
            rivulets: [],
            drops: beastDrops,
            particles: beastParticles,
            furnacePulsePhase: Number(sim.furnacePulsePhase.toFixed(4)),
            emberClock: Number(sim.emberClock.toFixed(4)),
            furSwayPhase: Number(sim.furSwayPhase.toFixed(4)),
            furBreezePhase: Number(sim.furBreezePhase.toFixed(4)),
            bloodDripClock: Number(sim.bloodDripClock.toFixed(4)),
          };
          frameCount += 1;
          ctx.restore?.();
          return;
        }

        if (frameArch === 'outer-gods-cosmos-frame') {
          var starParticles = [];
          drawOuterGodsCosmosFrame(ctx, fx, fy, fw, fh, boxW, boxH, sim, fsObj, cosmicStars, starParticles, materialPatterns, {
            x: pointerState.gazeX || 0,
            y: pointerState.gazeY || 0,
          });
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
          drawGreatOnesAbyssalFrame(ctx, fx, fy, fw, fh, boxW, boxH, sim, fsObj, materialPatterns, abyssalTentacles, abyssalSpores, abyssalSnaps, tentacleReactCache);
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
      animTime += dt;
      stepSim(dt * 0.001);
      drawCanvasFrame();
      if (rAF) {
        animRaf = rAF(stepAnim);
      }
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
      var dpr = clamp(Number(win?.devicePixelRatio || 1) || 1, 2, 3);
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
    var onVis = function (ev) {
      if (ev?.type === 'blur') windowBlurred = true;
      if (ev?.type === 'focus') windowBlurred = false;
      if (doc.hidden || windowBlurred) stopAnimLoop();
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
      win?.addEventListener?.('blur', onVis);
      win?.addEventListener?.('focus', onVis);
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
        bloodDropCount: !curVisible
          ? 0
          : frameArch === 'yharnam-blood-altar'
            ? bloodDrops.length
            : frameArch === 'beasts-scourge-frame'
              ? beastDripEmitters.length
              : 0,
        tentacleBloodDropCount: curVisible && frameArch === 'yharnam-blood-altar' ? tentacleBloodDrops.length : 0,
        rivuletCount: curVisible && frameArch === 'yharnam-blood-altar' ? tentacleRivulets.length : 0,
        furStrandCount: curVisible && frameArch === 'beasts-scourge-frame' ? beastFurStrands.length : 0,
        beastClawCount: curVisible && frameArch === 'beasts-scourge-frame' ? 32 : 0,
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
        win?.removeEventListener?.('blur', onVis);
        win?.removeEventListener?.('focus', onVis);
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
      materialPatterns = null;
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
    buildMaterialPatterns: buildMaterialPatterns,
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
    drawTaperedFurLock: drawTaperedFurLock,
    drawBeastFurCluster: drawBeastFurCluster,
    drawBeastTalon: drawBeastTalon,
    drawBeastDripCycle: drawBeastDripCycle,
    drawBeastRakeScars: drawBeastRakeScars,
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
