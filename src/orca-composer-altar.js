/*
 * Orca Prism Suite — Flagship Yharnam Gothic Altar Composer Surround (Bloodborne)
 * Dedicated, lightweight, React-safe, pointer-events:none overlay anchored around
 * the Agent composer via ResizeObserver + throttled rAF. Renders a photorealistic
 * dark hammered wrought-iron & aged oxidized cathedral-bronze gothic frame with a
 * recessed Caryll Hunter's Mark crest, two-pass 3D coiling Eldritch Great One
 * tentacles tightly wrapped over & under the frame, and viscous dripping arterial blood.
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
  var TENTACLE_SPINE_SAMPLES = 44;
  var BLOOD_DROP_COUNT = 5;
  var COILING_MODE = 'wrapped';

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
    var claspPlate =
      'M ' + (cx - sx * 3.5) + ' ' + (cy + sy * 21) +
      ' L ' + (cx - sx * 4.5) + ' ' + (cy + sy * 5) +
      ' L ' + (cx - sx * 2.5) + ' ' + (cy - sy * 11) +
      ' L ' + (cx + sx * 3.5) + ' ' + (cy - sy * 3.5) +
      ' L ' + (cx + sx * 25) + ' ' + (cy - sy * 3.5) +
      ' L ' + (cx + sx * 21) + ' ' + (cy + sy * 1.5) +
      ' L ' + (cx + sx * 4) + ' ' + (cy + sy * 1.5) +
      ' L ' + (cx + sx * 1.5) + ' ' + (cy + sy * 4.5) +
      ' L ' + (cx + sx * 1.5) + ' ' + (cy + sy * 18) +
      ' Z';

    var bevelEdge =
      'M ' + (cx - sx * 3.8) + ' ' + (cy + sy * 19) +
      ' L ' + (cx - sx * 4.2) + ' ' + (cy + sy * 4.5) +
      ' L ' + (cx - sx * 2.5) + ' ' + (cy - sy * 10) +
      ' L ' + (cx + sx * 3.2) + ' ' + (cy - sy * 3.2) +
      ' L ' + (cx + sx * 24) + ' ' + (cy - sy * 3.2);

    var filigree =
      'M ' + (cx + sx * 24) + ' ' + (cy - sy * 1.2) +
      ' C ' + (cx + sx * 30) + ' ' + (cy - sy * 3.5) + ', ' + (cx + sx * 35) + ' ' + (cy - sy * 2.5) + ', ' + (cx + sx * 39) + ' ' + (cy - sy * 0.5) +
      ' M ' + (cx - sx * 1.2) + ' ' + (cy + sy * 21) +
      ' C ' + (cx - sx * 3.5) + ' ' + (cy + sy * 26) + ', ' + (cx - sx * 2.2) + ' ' + (cy + sy * 30) + ', ' + (cx + sx * 0.8) + ' ' + (cy + sy * 28.5) +
      ' M ' + (cx + sx * 3.5) + ' ' + (cy + sy * 4.5) +
      ' C ' + (cx + sx * 8.5) + ' ' + (cy + sy * 2.5) + ', ' + (cx + sx * 11.5) + ' ' + (cy + sy * 6.5) + ', ' + (cx + sx * 7.5) + ' ' + (cy + sy * 9.5);

    return { claspPlate: claspPlate, bevelEdge: bevelEdge, filigree: filigree };
  }

  function createCinders() {
    var list = [];
    var phi = 0.6180339887498949;
    for (var i = 0; i < 6; i += 1) {
      list.push({
        t: (i * phi) % 1,
        speed: 0.032 + ((i * 5) % 7) * 0.005,
        drift: 2.8 + (i % 3) * 0.9,
        phase: (i * 1.91) % (Math.PI * 2),
        size: 0.85 + (i % 3) * 0.25,
        warm: i % 2 === 0,
      });
    }
    return list;
  }

  function createBloodDrops() {
    // 5 staggered viscous arterial blood droplets along bottom iron rail & coil grip undersides
    return [
      { id: 'D1', xFrac: 0.055, xOff: 0, cycleSec: 5.8, phase: 0.38, maxFall: 14.0, maxRadius: 2.75 },
      { id: 'D2', xFrac: 0.31, xOff: 0, cycleSec: 6.4, phase: 0.64, maxFall: 15.5, maxRadius: 2.95 },
      { id: 'D3', xFrac: 0.495, xOff: 0, cycleSec: 7.2, phase: 0.49, maxFall: 14.5, maxRadius: 2.55 },
      { id: 'D4', xFrac: 0.63, xOff: 0, cycleSec: 6.0, phase: 0.78, maxFall: 15.0, maxRadius: 2.85 },
      { id: 'D5', xFrac: 0.945, xOff: 0, cycleSec: 5.6, phase: 0.54, maxFall: 13.5, maxRadius: 2.7 },
    ];
  }

  function createTentacles() {
    return [
      { id: 'L1', side: -1, role: 'main-left', baseRadius: 6.5, tipRadius: 0.55, phase: 0.35, bloodSheen: 0.42 },
      { id: 'L2', side: -1, role: 'vine-left', baseRadius: 4.3, tipRadius: 0.45, phase: 2.15, bloodSheen: 0.34 },
      { id: 'L3', side: -1, role: 'bottom-grip-left', baseRadius: 3.9, tipRadius: 0.45, phase: 4.05, bloodSheen: 0.38 },
      { id: 'R1', side: 1, role: 'main-right', baseRadius: 6.3, tipRadius: 0.55, phase: 1.25, bloodSheen: 0.42 },
      { id: 'R2', side: 1, role: 'vine-right', baseRadius: 4.2, tipRadius: 0.45, phase: 3.35, bloodSheen: 0.34 },
      { id: 'R3', side: 1, role: 'bottom-grip-right', baseRadius: 3.8, tipRadius: 0.45, phase: 5.15, bloodSheen: 0.38 },
    ];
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

  function evalCatmullRom(p0, p1, p2, p3, t) {
    var t2 = t * t;
    var t3 = t2 * t;
    return 0.5 * (
      2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3
    );
  }

  function getTentacleBlueprint(t, fx, fy, fw, fh, isFocus) {
    var tight = isFocus ? 0.9 : 0;
    var topRailCrawlL = Math.min(138, fw * 0.185);
    var topRailCrawlR = Math.min(126, fw * 0.168);

    if (t.id === 'L1') {
      // Left Main Constrictor Coil: under bottom-left -> OVER bottom-left corner -> behind left edge -> OVER top-left corner & top rail
      return {
        waypoints: [
          { x: fx + 46, y: fy + fh - 3, z: -1, amp: 0.08 },
          { x: fx + 18, y: fy + fh + 9.5, z: -0.6, amp: 0.45 },
          { x: fx - 11.5, y: fy + fh + 6.5, z: 0.0, amp: 0.32 },
          { x: fx + 3.5 + tight * 0.4, y: fy + fh - 4.5 - tight * 0.3, z: 1.0, amp: 0.12 },
          { x: fx - 12.5, y: fy + fh * 0.68, z: 0.0, amp: 0.32 },
          { x: fx - 20.5, y: fy + fh * 0.44, z: -0.7, amp: 0.78 },
          { x: fx - 5.5, y: fy + fh * 0.20, z: -0.9, amp: 0.24 },
          { x: fx - 12.0, y: fy - 4.5, z: 0.0, amp: 0.35 },
          { x: fx + 8.5, y: fy + 3.0 + tight * 0.3, z: 1.0, amp: 0.12 },
          { x: fx + topRailCrawlL * 0.72, y: fy + 2.2 + tight * 0.25, z: 1.0, amp: 0.25 },
          { x: fx + topRailCrawlL, y: fy + 7.2, z: 1.0, amp: 0.85 },
        ],
        spans: [
          { pass: 1, u0: 0.0, u1: 0.20 },
          { pass: 2, u0: 0.20, u1: 0.40 },
          { pass: 1, u0: 0.40, u1: 0.70 },
          { pass: 2, u0: 0.70, u1: 1.0 },
        ],
      };
    }

    if (t.id === 'L2') {
      // Left Secondary Vine Tendril: spirals around L1, grips OVER mid-left iron rail, curls out below
      return {
        waypoints: [
          { x: fx + 4, y: fy + fh * 0.17, z: -1, amp: 0.08 },
          { x: fx - 16.5, y: fy + fh * 0.28, z: -0.45, amp: 0.55 },
          { x: fx - 27.0, y: fy + fh * 0.47, z: 0.0, amp: 0.78 },
          { x: fx + 2.2 + tight * 0.35, y: fy + fh * 0.54, z: 1.0, amp: 0.14 },
          { x: fx - 17.5, y: fy + fh * 0.71, z: 0.0, amp: 0.52 },
          { x: fx - 28.5, y: fy + fh * 0.89, z: -0.2, amp: 0.85 },
          { x: fx - 19.0, y: fy + fh + 11.5, z: -0.3, amp: 1.0 },
        ],
        spans: [
          { pass: 1, u0: 0.0, u1: 0.34 },
          { pass: 2, u0: 0.34, u1: 0.67 },
          { pass: 1, u0: 0.67, u1: 1.0 },
        ],
      };
    }

    if (t.id === 'L3') {
      // Lower-Left Bottom-Rail Grip: emerges under lower-left, latches OVER small 4-7px stretch of bottom seam
      return {
        waypoints: [
          { x: fx + fw * 0.22, y: fy + fh - 3.5, z: -1, amp: 0.08 },
          { x: fx + fw * 0.26, y: fy + fh + 11.0, z: 0.0, amp: 0.42 },
          { x: fx + fw * 0.305, y: fy + fh - 3.2 - tight * 0.3, z: 1.0, amp: 0.14 },
          { x: fx + fw * 0.345, y: fy + fh + 9.0, z: 0.0, amp: 0.52 },
          { x: fx + fw * 0.295, y: fy + fh + 15.5, z: -0.2, amp: 0.95 },
        ],
        spans: [
          { pass: 1, u0: 0.0, u1: 0.25 },
          { pass: 2, u0: 0.25, u1: 0.75 },
          { pass: 1, u0: 0.75, u1: 1.0 },
        ],
      };
    }

    if (t.id === 'R1') {
      // Right Main Constrictor Coil: under top-right -> OVER top-right rail & corner -> behind right edge -> OVER bottom-right corner -> curled underside
      return {
        waypoints: [
          { x: fx + fw - topRailCrawlR * 0.74, y: fy + 4.0, z: -1, amp: 0.08 },
          { x: fx + fw - topRailCrawlR, y: fy - 8.5, z: 0.0, amp: 0.42 },
          { x: fx + fw - topRailCrawlR * 0.64, y: fy + 2.2 + tight * 0.25, z: 1.0, amp: 0.16 },
          { x: fx + fw - 6.5, y: fy + 3.8 + tight * 0.3, z: 1.0, amp: 0.12 },
          { x: fx + fw + 13.0, y: fy - 3.5, z: 0.0, amp: 0.32 },
          { x: fx + fw + 21.0, y: fy + fh * 0.39, z: -0.65, amp: 0.76 },
          { x: fx + fw + 6.0, y: fy + fh * 0.68, z: -0.85, amp: 0.24 },
          { x: fx + fw + 12.5, y: fy + fh - 2.0, z: 0.0, amp: 0.34 },
          { x: fx + fw - 4.0 - tight * 0.4, y: fy + fh - 4.5 - tight * 0.3, z: 1.0, amp: 0.12 },
          { x: fx + fw - 17.0, y: fy + fh + 10.0, z: 0.0, amp: 0.48 },
          { x: fx + fw - 29.0, y: fy + fh + 12.5, z: -0.25, amp: 0.92 },
        ],
        spans: [
          { pass: 1, u0: 0.0, u1: 0.10 },
          { pass: 2, u0: 0.10, u1: 0.40 },
          { pass: 1, u0: 0.40, u1: 0.70 },
          { pass: 2, u0: 0.70, u1: 0.90 },
          { pass: 1, u0: 0.90, u1: 1.0 },
        ],
      };
    }

    if (t.id === 'R2') {
      // Right Secondary Vine Tendril: weaves behind bottom-right clasp, grips mid-right rim, curls out upward
      return {
        waypoints: [
          { x: fx + fw - 26, y: fy + fh - 3.0, z: -1, amp: 0.08 },
          { x: fx + fw + 14.5, y: fy + fh + 8.0, z: 0.0, amp: 0.45 },
          { x: fx + fw + 26.5, y: fy + fh * 0.72, z: -0.35, amp: 0.76 },
          { x: fx + fw - 2.2 - tight * 0.35, y: fy + fh * 0.56, z: 1.0, amp: 0.14 },
          { x: fx + fw + 21.5, y: fy + fh * 0.33, z: 0.0, amp: 0.58 },
          { x: fx + fw + 30.0, y: fy + fh * 0.14, z: -0.25, amp: 0.95 },
        ],
        spans: [
          { pass: 1, u0: 0.0, u1: 0.40 },
          { pass: 2, u0: 0.40, u1: 0.80 },
          { pass: 1, u0: 0.80, u1: 1.0 },
        ],
      };
    }

    // R3: Lower-Right Bottom-Rail Grip
    return {
      waypoints: [
        { x: fx + fw * 0.72, y: fy + fh - 3.5, z: -1, amp: 0.08 },
        { x: fx + fw * 0.675, y: fy + fh + 11.0, z: 0.0, amp: 0.42 },
        { x: fx + fw * 0.63, y: fy + fh - 3.2 - tight * 0.3, z: 1.0, amp: 0.14 },
        { x: fx + fw * 0.585, y: fy + fh + 9.5, z: 0.0, amp: 0.55 },
        { x: fx + fw * 0.625, y: fy + fh + 16.0, z: -0.2, amp: 0.95 },
      ],
      spans: [
        { pass: 1, u0: 0.0, u1: 0.25 },
        { pass: 2, u0: 0.25, u1: 0.75 },
        { pass: 1, u0: 0.75, u1: 1.0 },
      ],
    };
  }

  function sampleTentacleGeometry(spec, fx, fy, fw, fh, boxW, boxH, tSec, isFocus, isStream) {
    var bp = getTentacleBlueprint(spec, fx, fy, fw, fh, isFocus);
    var wps = bp.waypoints;
    var wpCount = wps.length;
    var segs = TENTACLE_SPINE_SAMPLES;

    var minSafeX = SAFE_INSET + 2;
    var maxSafeX = Math.max(minSafeX + 4, boxW - SAFE_INSET - 2);
    var minSafeY = SAFE_INSET + 2;
    var maxSafeY = Math.max(minSafeY + 4, boxH - SAFE_INSET - 2);

    var waveSpeed = isStream ? 2.45 : isFocus ? 1.25 : 0.78;
    var waveAmp = isStream ? 2.85 : isFocus ? 1.35 : 1.15;
    var pulseSpeed = isStream ? 3.2 : isFocus ? 1.85 : 1.15;

    var rawX = [];
    var rawY = [];
    var rawZ = [];
    var rawAmp = [];

    for (var k = 0; k <= segs; k += 1) {
      var u = k / segs;
      var fIdx = u * (wpCount - 1);
      var i1 = Math.min(wpCount - 1, Math.floor(fIdx));
      var frac = fIdx - i1;
      var i0 = Math.max(0, i1 - 1);
      var i2 = Math.min(wpCount - 1, i1 + 1);
      var i3 = Math.min(wpCount - 1, i1 + 2);

      var cx = evalCatmullRom(wps[i0].x, wps[i1].x, wps[i2].x, wps[i3].x, frac);
      var cy = evalCatmullRom(wps[i0].y, wps[i1].y, wps[i2].y, wps[i3].y, frac);
      var cz = lerp(wps[i1].z, wps[i2].z, frac);
      var cAmp = lerp(wps[i1].amp, wps[i2].amp, frac);

      rawX.push(cx);
      rawY.push(cy);
      rawZ.push(cz);
      rawAmp.push(cAmp);
    }

    var sx = [];
    var sy = [];
    for (var m = 0; m <= segs; m += 1) {
      var uM = m / segs;
      var p0 = m === 0 ? 0 : m - 1;
      var p1 = m === segs ? segs : m + 1;
      var tx = rawX[p1] - rawX[p0];
      var ty = rawY[p1] - rawY[p0];
      var d = Math.hypot(tx, ty) || 1;
      var nx = -ty / d;
      var ny = tx / d;

      var primarySway = Math.sin(tSec * waveSpeed - uM * 6.4 + spec.phase) * waveAmp * rawAmp[m];
      var microWrithe = Math.cos(tSec * (waveSpeed * 1.65) - uM * 9.5 + spec.phase * 1.4) * (isStream ? 1.05 : 0.35) * rawAmp[m];
      var px = clampInsideCanvas(rawX[m] + nx * (primarySway + microWrithe), minSafeX, maxSafeX);
      var py = clampInsideCanvas(rawY[m] + ny * (primarySway + microWrithe), minSafeY, maxSafeY);
      sx.push(px);
      sy.push(py);
    }

    var lx = [];
    var ly = [];
    var rx = [];
    var ry = [];
    var specX = [];
    var specY = [];
    var shEdgeX = [];
    var shEdgeY = [];
    var nxArr = [];
    var nyArr = [];
    var radii = [];

    for (var s = 0; s <= segs; s += 1) {
      var uS = s / segs;
      var q0 = s === 0 ? 0 : s - 1;
      var q1 = s === segs ? segs : s + 1;
      var stx = sx[q1] - sx[q0];
      var sty = sy[q1] - sy[q0];
      var sd = Math.hypot(stx, sty) || 1;
      var snx = -sty / sd;
      var sny = stx / sd;
      nxArr.push(snx);
      nyArr.push(sny);

      // Peristaltic muscular squeeze + smooth organic taper from sinewy root to fine curled whip tip
      var peristaltic = 1 + (isStream ? 0.11 : 0.065) * Math.sin(tSec * pulseSpeed - uS * 8.2 + spec.phase);
      var baseTaper = lerp(spec.baseRadius, spec.tipRadius, Math.pow(uS, 1.15));
      var w = clamp(baseTaper * peristaltic, 0.35, spec.baseRadius * 1.14);
      radii.push(w);

      var lpx = clampInsideCanvas(sx[s] + snx * w, SAFE_INSET, boxW - SAFE_INSET);
      var lpy = clampInsideCanvas(sy[s] + sny * w, SAFE_INSET, boxH - SAFE_INSET);
      var rpx = clampInsideCanvas(sx[s] - snx * w, SAFE_INSET, boxW - SAFE_INSET);
      var rpy = clampInsideCanvas(sy[s] - sny * w, SAFE_INSET, boxH - SAFE_INSET);
      lx.push(lpx);
      ly.push(lpy);
      rx.push(rpx);
      ry.push(rpy);

      // Cold-moonlit wet specular ridge offset toward top-left light source; shadowed belly opposite
      var lightBias = snx * -0.55 + sny * -0.85;
      var specSideX = lightBias >= 0 ? lpx : rpx;
      var specSideY = lightBias >= 0 ? lpy : rpy;
      var shadSideX = lightBias >= 0 ? rpx : lpx;
      var shadSideY = lightBias >= 0 ? rpy : lpy;
      specX.push(sx[s] * 0.56 + specSideX * 0.44);
      specY.push(sy[s] * 0.56 + specSideY * 0.44);
      shEdgeX.push(shadSideX);
      shEdgeY.push(shadSideY);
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
      specX: specX,
      specY: specY,
      shEdgeX: shEdgeX,
      shEdgeY: shEdgeY,
      nxArr: nxArr,
      nyArr: nyArr,
      radii: radii,
      zArr: rawZ,
      spans: bp.spans,
    };
  }

  function drawTentacleSpan(ctx, geom, kStart, kEnd, passNum, fx, fy, fw, fh, boxW, boxH, isFocus, isStream) {
    if (kEnd <= kStart) return;
    var segs = geom.segs;
    var sx = geom.sx;
    var sy = geom.sy;
    var lx = geom.lx;
    var ly = geom.ly;
    var rx = geom.rx;
    var ry = geom.ry;
    var specX = geom.specX;
    var specY = geom.specY;
    var spec = geom.spec;
    var isTipSpan = kEnd >= segs;

    // 1. Cast Contact Shadow:
    //    - Pass 1: grounded deep drop shadow outside composer
    //    - Pass 2: tight cast contact shadow directly on the iron frame & outer bezel underneath the over-wrapping coil!
    ctx.save?.();
    if (passNum === 2 && isFn(ctx.clip)) {
      ctx.beginPath?.();
      traceRoundedRect(ctx, fx - 4, fy - 4, fw + 8, fh + 8, 16);
      ctx.clip?.();
    }
    var shOffX = passNum === 2 ? 1.5 : (spec.side < 0 ? 1.4 : -1.4);
    var shOffY = passNum === 2 ? 2.5 : 3.0;
    var shScale = passNum === 2 ? 1.24 : 1.08;
    ctx.fillStyle = passNum === 2 ? 'rgba(2, 1, 5, 0.76)' : 'rgba(2, 1, 4, 0.54)';
    ctx.beginPath?.();
    for (var s0 = kStart; s0 <= kEnd; s0 += 1) {
      var slx = clampInsideCanvas(sx[s0] + (lx[s0] - sx[s0]) * shScale + shOffX, SAFE_INSET, boxW - SAFE_INSET);
      var sly = clampInsideCanvas(sy[s0] + (ly[s0] - sy[s0]) * shScale + shOffY, SAFE_INSET, boxH - SAFE_INSET);
      if (s0 === kStart) ctx.moveTo?.(slx, sly);
      else ctx.lineTo?.(slx, sly);
    }
    if (isTipSpan) {
      ctx.lineTo?.(
        clampInsideCanvas(sx[segs] + shOffX, SAFE_INSET, boxW - SAFE_INSET),
        clampInsideCanvas(sy[segs] + shOffY, SAFE_INSET, boxH - SAFE_INSET)
      );
    }
    for (var s1 = kEnd; s1 >= kStart; s1 -= 1) {
      var srx = clampInsideCanvas(sx[s1] + (rx[s1] - sx[s1]) * shScale + shOffX, SAFE_INSET, boxW - SAFE_INSET);
      var sry = clampInsideCanvas(sy[s1] + (ry[s1] - sy[s1]) * shScale + shOffY, SAFE_INSET, boxH - SAFE_INSET);
      ctx.lineTo?.(srx, sry);
    }
    ctx.closePath?.();
    ctx.fill?.();
    ctx.restore?.();

    // 2. Volumetric Wet Obsidian-Bruise Flesh Body (#060408 -> #1B0D14 -> #2E121B)
    if (isFn(ctx.createLinearGradient)) {
      var bg = ctx.createLinearGradient(sx[kStart], sy[kStart], sx[kEnd], sy[kEnd]);
      bg.addColorStop(0, passNum === 1 ? 'rgba(6, 4, 8, 0.98)' : 'rgba(14, 7, 12, 0.98)');
      bg.addColorStop(0.5, isStream ? 'rgba(34, 13, 21, 0.97)' : 'rgba(27, 13, 20, 0.96)');
      bg.addColorStop(0.88, isStream ? 'rgba(52, 16, 26, 0.93)' : 'rgba(44, 17, 26, 0.91)');
      bg.addColorStop(1, isTipSpan ? 'rgba(24, 9, 15, 0.42)' : 'rgba(16, 8, 13, 0.97)');
      ctx.fillStyle = bg;
    } else {
      ctx.fillStyle = 'rgba(27, 13, 20, 0.96)';
    }

    ctx.beginPath?.();
    ctx.moveTo?.(lx[kStart], ly[kStart]);
    for (var a = kStart + 1; a <= kEnd; a += 1) {
      ctx.lineTo?.(lx[a], ly[a]);
    }
    if (isTipSpan) {
      ctx.lineTo?.(sx[segs], sy[segs]);
    }
    for (var b = kEnd; b >= kStart; b -= 1) {
      ctx.lineTo?.(rx[b], ry[b]);
    }
    ctx.closePath?.();
    ctx.fill?.();

    // 3. Underside Core Shadow & Translucent Glossy Arterial-Blood Sheen along inner constriction curve
    var innerX = geom.shEdgeX;
    var innerY = geom.shEdgeY;

    ctx.strokeStyle = 'rgba(3, 2, 5, 0.80)';
    ctx.lineWidth = 1.35;
    ctx.lineCap = 'round';
    ctx.beginPath?.();
    ctx.moveTo?.(innerX[kStart], innerY[kStart]);
    for (var c = kStart + 1; c <= kEnd; c += 1) {
      ctx.lineTo?.(innerX[c], innerY[c]);
    }
    ctx.stroke?.();

    // Translucent glossy arterial-blood sheen coating the inner constriction belly
    var bloodAlpha = (isStream ? 0.56 : isFocus ? 0.44 : 0.32) * (passNum === 2 ? 1.15 : 0.85);
    ctx.strokeStyle = 'rgba(136, 12, 24, ' + clamp(bloodAlpha, 0.15, 0.65).toFixed(2) + ')';
    ctx.lineWidth = passNum === 2 ? 1.45 : 1.1;
    ctx.beginPath?.();
    ctx.moveTo?.(sx[kStart] * 0.52 + innerX[kStart] * 0.48, sy[kStart] * 0.52 + innerY[kStart] * 0.48);
    for (var mIdx = kStart + 1; mIdx <= kEnd; mIdx += 1) {
      ctx.lineTo?.(sx[mIdx] * 0.52 + innerX[mIdx] * 0.48, sy[mIdx] * 0.52 + innerY[mIdx] * 0.48);
    }
    ctx.stroke?.();

    // 4. Single-Side Cold-Moonlit Wet Specular Highlight Ridge (NO cartoon border outline!)
    var specAlpha = (isStream ? 0.38 : isFocus ? 0.33 : 0.28) * (passNum === 2 ? 1.08 : 0.86);
    if (isFn(ctx.createLinearGradient)) {
      var sg = ctx.createLinearGradient(specX[kStart], specY[kStart], specX[kEnd], specY[kEnd]);
      sg.addColorStop(0, 'rgba(195, 200, 214, ' + (specAlpha * 0.45).toFixed(2) + ')');
      sg.addColorStop(0.45, 'rgba(195, 200, 214, ' + clamp(specAlpha, 0.1, 0.44).toFixed(2) + ')');
      sg.addColorStop(1, isTipSpan ? 'rgba(195, 200, 214, 0)' : 'rgba(195, 200, 214, ' + (specAlpha * 0.52).toFixed(2) + ')');
      ctx.strokeStyle = sg;
    } else {
      ctx.strokeStyle = 'rgba(195, 200, 214, 0.28)';
    }
    ctx.lineWidth = 0.85;
    ctx.beginPath?.();
    ctx.moveTo?.(specX[kStart], specY[kStart]);
    for (var spIdx = kStart + 1; spIdx <= kEnd; spIdx += 1) {
      ctx.lineTo?.(specX[spIdx], specY[spIdx]);
    }
    ctx.stroke?.();

    // Fine wet blood specular catchlight along over-wrapping constriction curves
    if (passNum === 2 && kEnd - kStart >= 4) {
      ctx.strokeStyle = 'rgba(255, 198, 204, ' + (isStream ? '0.24' : '0.16') + ')';
      ctx.lineWidth = 0.55;
      ctx.beginPath?.();
      ctx.moveTo?.(sx[kStart + 1] * 0.65 + innerX[kStart + 1] * 0.35, sy[kStart + 1] * 0.65 + innerY[kStart + 1] * 0.35);
      for (var bgIdx = kStart + 2; bgIdx <= kEnd - 1; bgIdx += 1) {
        ctx.lineTo?.(sx[bgIdx] * 0.65 + innerX[bgIdx] * 0.35, sy[bgIdx] * 0.65 + innerY[bgIdx] * 0.35);
      }
      ctx.stroke?.();
    }

    // 5. Shaded Dark Concave Organic Sucker-Pits along inner curve
    var pitFirst = Math.max(2, kStart + 1);
    var pitLast = Math.min(segs - 3, kEnd - 1);
    for (var nIdx = pitFirst; nIdx <= pitLast; nIdx += 3) {
      var uN = nIdx / segs;
      var pitX = sx[nIdx] * 0.46 + innerX[nIdx] * 0.54;
      var pitY = sy[nIdx] * 0.46 + innerY[nIdx] * 0.54;
      var pitR = clamp((1 - uN) * 1.85, 0.55, 1.55);

      ctx.fillStyle = 'rgba(46, 15, 24, 0.78)';
      ctx.beginPath?.();
      ctx.arc?.(pitX, pitY, pitR * 1.15, 0, Math.PI * 2);
      ctx.fill?.();

      ctx.fillStyle = 'rgba(3, 2, 5, 0.92)';
      ctx.beginPath?.();
      ctx.arc?.(pitX, pitY, pitR * 0.76, 0, Math.PI * 2);
      ctx.fill?.();

      ctx.fillStyle = isStream ? 'rgba(210, 146, 158, 0.46)' : 'rgba(186, 174, 192, 0.34)';
      ctx.beginPath?.();
      ctx.arc?.(pitX - pitR * 0.28, pitY - pitR * 0.28, Math.min(0.78, pitR * 0.42), 0, Math.PI * 2);
      ctx.fill?.();
    }
  }

  function paintBloodStainAndRivulet(ctx, cx, cy, w, h, rivDx, rivDy, intensity, boxW, boxH) {
    var x0 = clampInsideCanvas(cx - w * 0.5, SAFE_INSET, boxW - SAFE_INSET);
    var x1 = clampInsideCanvas(cx + w * 0.5, SAFE_INSET, boxW - SAFE_INSET);
    var yTop = clampInsideCanvas(cy - h * 0.42, SAFE_INSET, boxH - SAFE_INSET);
    var yBot = clampInsideCanvas(cy + h * 0.58, SAFE_INSET, boxH - SAFE_INSET);
    var midX = (x0 + x1) * 0.5;
    var midY = (yTop + yBot) * 0.5;

    // Layer 1: Congealed dark arterial clot (#380308)
    ctx.fillStyle = 'rgba(56, 3, 8, ' + clamp(0.86 * intensity, 0.2, 0.94).toFixed(2) + ')';
    ctx.beginPath?.();
    ctx.moveTo?.(x0, midY);
    ctx.quadraticCurveTo?.(midX - w * 0.24, yTop, midX, yTop);
    ctx.quadraticCurveTo?.(midX + w * 0.26, yTop, x1, midY);
    ctx.quadraticCurveTo?.(midX + w * 0.22, yBot, midX, yBot);
    ctx.quadraticCurveTo?.(midX - w * 0.22, yBot, x0, midY);
    ctx.closePath?.();
    ctx.fill?.();

    // Layer 2: Glossy arterial crimson heart (#780A15 -> #AD1422)
    ctx.fillStyle = 'rgba(120, 10, 21, ' + clamp(0.78 * intensity, 0.2, 0.88).toFixed(2) + ')';
    ctx.beginPath?.();
    ctx.moveTo?.(lerp(x0, midX, 0.26), midY);
    ctx.quadraticCurveTo?.(midX, lerp(yTop, midY, 0.25), lerp(x1, midX, 0.26), midY);
    ctx.quadraticCurveTo?.(midX, lerp(yBot, midY, 0.22), lerp(x0, midX, 0.26), midY);
    ctx.closePath?.();
    ctx.fill?.();

    // Optional viscous rivulet seeping down along iron bezel seam
    if (Math.abs(rivDy) > 0.5 || Math.abs(rivDx) > 0.5) {
      var rxEnd = clampInsideCanvas(midX + rivDx, SAFE_INSET, boxW - SAFE_INSET);
      var ryEnd = clampInsideCanvas(midY + rivDy, SAFE_INSET, boxH - SAFE_INSET);
      ctx.strokeStyle = 'rgba(116, 9, 20, ' + clamp(0.82 * intensity, 0.2, 0.9).toFixed(2) + ')';
      ctx.lineWidth = 1.65;
      ctx.lineCap = 'round';
      ctx.beginPath?.();
      ctx.moveTo?.(midX, midY);
      ctx.quadraticCurveTo?.(
        clampInsideCanvas(midX + rivDx * 0.35, SAFE_INSET, boxW - SAFE_INSET),
        clampInsideCanvas(midY + rivDy * 0.55, SAFE_INSET, boxH - SAFE_INSET),
        rxEnd,
        ryEnd
      );
      ctx.stroke?.();

      ctx.fillStyle = 'rgba(173, 20, 34, ' + clamp(0.75 * intensity, 0.2, 0.86).toFixed(2) + ')';
      ctx.beginPath?.();
      ctx.arc?.(rxEnd, ryEnd, 1.15, 0, Math.PI * 2);
      ctx.fill?.();
    }

    // Layer 3: Razor-thin wet liquid specular glint (rgba(255, 204, 208, 0.30))
    ctx.strokeStyle = 'rgba(255, 204, 208, ' + clamp(0.32 * intensity, 0.14, 0.42).toFixed(2) + ')';
    ctx.lineWidth = 0.72;
    ctx.lineCap = 'round';
    ctx.beginPath?.();
    ctx.moveTo?.(lerp(x0, midX, 0.34), lerp(midY, yTop, 0.48));
    ctx.quadraticCurveTo?.(midX, lerp(midY, yTop, 0.62), lerp(midX, x1, 0.22), lerp(midY, yTop, 0.42));
    ctx.stroke?.();
  }

  function drawBloodSeepage(ctx, fx, fy, fw, fh, boxW, boxH, tSec, isFocus, isStream) {
    var pulse = isStream ? 1.14 + 0.12 * Math.sin(tSec * 3.1) : isFocus ? 1.06 : 0.96;
    var midX = fx + fw * 0.5;

    // 1. Weeping arterial seepage flanking the lower edges of the recessed Caryll Hunter's Mark crest (keeps rune sharp!)
    paintBloodStainAndRivulet(ctx, midX - 6.5, fy + 6.8, 13, 4.4, -1.6, 5.0, pulse * 1.05, boxW, boxH);
    paintBloodStainAndRivulet(ctx, midX + 6.2, fy + 7.2, 12, 4.2, 1.4, 4.6, pulse * 1.02, boxW, boxH);

    // 2. Corner constriction grip stains (L1 bottom-left, L1 top-left, R1 top-right, R1 bottom-right)
    paintBloodStainAndRivulet(ctx, fx + 5.5, fy + fh - 3.0, 18, 7.2, -2.5, 7.5, pulse * 1.05, boxW, boxH);
    paintBloodStainAndRivulet(ctx, fx + 10.5, fy + 2.6, 20, 5.8, 3.2, 4.4, pulse, boxW, boxH);
    paintBloodStainAndRivulet(ctx, fx + fw - 9.5, fy + 2.8, 19, 5.8, -2.2, 4.8, pulse, boxW, boxH);
    paintBloodStainAndRivulet(ctx, fx + fw - 5.5, fy + fh - 3.0, 18, 7.0, 2.2, 7.2, pulse * 1.05, boxW, boxH);

    // 3. Mid-rail vine & bottom-rail grip seepage seams
    paintBloodStainAndRivulet(ctx, fx + 1.2, fy + fh * 0.54, 8.2, 13, -1.8, 5.5, pulse * 0.92, boxW, boxH);
    paintBloodStainAndRivulet(ctx, fx + fw - 1.2, fy + fh * 0.56, 8.2, 13, 1.8, 5.5, pulse * 0.92, boxW, boxH);
    paintBloodStainAndRivulet(ctx, fx + fw * 0.305, fy + fh - 1.2, 18, 5.6, -1.2, 5.2, pulse, boxW, boxH);
    paintBloodStainAndRivulet(ctx, fx + fw * 0.63, fy + fh - 1.2, 18, 5.6, 1.4, 5.2, pulse, boxW, boxH);
  }

  function drawBloodDrops(ctx, drops, fx, fy, fw, fh, boxW, boxH, tSec, isFocus, isStream) {
    var speedMul = isStream ? 1.38 : isFocus ? 1.12 : 1.0;
    var anchorY = fy + fh + 1.2;
    var maxAllowedY = Math.min(boxH - SAFE_INSET - 1.5, fy + fh + 19.5);

    for (var i = 0; i < drops.length; i += 1) {
      var d = drops[i];
      var x = clampInsideCanvas(fx + fw * d.xFrac + d.xOff, SAFE_INSET + 3, boxW - SAFE_INSET - 3);
      var p = (d.phase + (tSec * speedMul) / d.cycleSec) % 1;

      if (p < 0.56) {
        // Phase A: Swelling viscous teardrop bulb clinging beneath iron rail
        var swellT = p / 0.56;
        var r = lerp(0.95, d.maxRadius, Math.pow(swellT, 0.72));
        var hangY = clampInsideCanvas(anchorY + lerp(0.8, 3.4, swellT), SAFE_INSET, maxAllowedY);

        // Meniscus base clinging to bottom iron bezel
        ctx.fillStyle = 'rgba(56, 3, 8, 0.92)';
        ctx.beginPath?.();
        ctx.moveTo?.(x - r * 1.15, anchorY);
        ctx.quadraticCurveTo?.(x - r * 0.55, hangY - r * 0.3, x, hangY + r);
        ctx.quadraticCurveTo?.(x + r * 0.55, hangY - r * 0.3, x + r * 1.15, anchorY);
        ctx.closePath?.();
        ctx.fill?.();

        // Arterial bulb core
        ctx.fillStyle = 'rgba(156, 15, 28, 0.94)';
        ctx.beginPath?.();
        ctx.arc?.(x, hangY, r * 0.88, 0, Math.PI * 2);
        ctx.fill?.();

        // Wet specular highlight
        ctx.fillStyle = 'rgba(255, 212, 216, 0.44)';
        ctx.beginPath?.();
        ctx.arc?.(x - r * 0.28, hangY - r * 0.24, Math.max(0.5, r * 0.28), 0, Math.PI * 2);
        ctx.fill?.();
      } else if (p < 0.70) {
        // Phase B: Viscous meniscus neck stretching before pinch-off
        var stretchT = (p - 0.56) / 0.14;
        var dropY = clampInsideCanvas(anchorY + lerp(3.4, 8.2, stretchT), SAFE_INSET, maxAllowedY);
        var bulbR = lerp(d.maxRadius, d.maxRadius * 0.92, stretchT);
        var neckMidX = x;
        var neckMidY = lerp(anchorY, dropY, 0.45);
        var neckHalf = lerp(bulbR * 0.48, 0.38, stretchT);

        // Dark crimson meniscus thread + bulb
        ctx.fillStyle = 'rgba(72, 5, 12, 0.95)';
        ctx.beginPath?.();
        ctx.moveTo?.(x - bulbR * 0.95, anchorY);
        ctx.quadraticCurveTo?.(neckMidX - neckHalf, neckMidY, x - bulbR * 0.85, dropY);
        ctx.quadraticCurveTo?.(x, dropY + bulbR * 1.38, x + bulbR * 0.85, dropY);
        ctx.quadraticCurveTo?.(neckMidX + neckHalf, neckMidY, x + bulbR * 0.95, anchorY);
        ctx.closePath?.();
        ctx.fill?.();

        ctx.fillStyle = 'rgba(182, 20, 36, 0.94)';
        ctx.beginPath?.();
        ctx.arc?.(x, dropY + bulbR * 0.12, bulbR * 0.76, 0, Math.PI * 2);
        ctx.fill?.();

        ctx.fillStyle = 'rgba(255, 212, 216, 0.46)';
        ctx.beginPath?.();
        ctx.arc?.(x - bulbR * 0.26, dropY - bulbR * 0.12, Math.max(0.5, bulbR * 0.27), 0, Math.PI * 2);
        ctx.fill?.();
      } else {
        // Phase C: Detached teardrop falling under gravity & fading cleanly inside SAFE_MARGIN
        var fallT = (p - 0.70) / 0.30;
        var grav = fallT * fallT;
        var availFall = Math.max(4, Math.min(d.maxFall, maxAllowedY - (anchorY + 8.0)));
        var fyDrop = clampInsideCanvas(anchorY + 8.0 + availFall * grav, SAFE_INSET, maxAllowedY);
        var fadeAlpha = fallT < 0.55 ? 1 : clamp(1 - (fallT - 0.55) / 0.45, 0, 1);
        var rFall = d.maxRadius * 0.92;
        var tailH = rFall * (1.75 + fallT * 0.95);
        var apexY = clampInsideCanvas(fyDrop - tailH, SAFE_INSET, maxAllowedY);

        // Small residual bead left on iron rail
        var resAlpha = clamp(0.88 * (1 - fallT * 0.7), 0.18, 0.88);
        ctx.fillStyle = 'rgba(128, 11, 22, ' + resAlpha.toFixed(2) + ')';
        ctx.beginPath?.();
        ctx.arc?.(x, anchorY + 0.6, 1.05, 0, Math.PI * 2);
        ctx.fill?.();

        if (fadeAlpha > 0.03) {
          // Outer dark arterial teardrop silhouette
          ctx.fillStyle = 'rgba(68, 4, 11, ' + (0.95 * fadeAlpha).toFixed(2) + ')';
          ctx.beginPath?.();
          ctx.moveTo?.(x, apexY);
          ctx.quadraticCurveTo?.(x + rFall * 1.14, fyDrop - rFall * 0.1, x, clampInsideCanvas(fyDrop + rFall * 1.08, SAFE_INSET, maxAllowedY));
          ctx.quadraticCurveTo?.(x - rFall * 1.14, fyDrop - rFall * 0.1, x, apexY);
          ctx.closePath?.();
          ctx.fill?.();

          // Crimson wet interior
          ctx.fillStyle = 'rgba(188, 22, 38, ' + (0.90 * fadeAlpha).toFixed(2) + ')';
          ctx.beginPath?.();
          ctx.arc?.(x, fyDrop + rFall * 0.12, rFall * 0.68, 0, Math.PI * 2);
          ctx.fill?.();

          // Wet liquid glint
          ctx.fillStyle = 'rgba(255, 212, 216, ' + (0.46 * fadeAlpha).toFixed(2) + ')';
          ctx.beginPath?.();
          ctx.arc?.(x - rFall * 0.22, fyDrop - rFall * 0.06, Math.max(0.45, rFall * 0.26), 0, Math.PI * 2);
          ctx.fill?.();
        }
      }
    }
  }

  function drawWrappedTentaclesPass(ctx, geoms, passNum, fx, fy, fw, fh, boxW, boxH, isFocus, isStream) {
    for (var i = 0; i < geoms.length; i += 1) {
      var g = geoms[i];
      for (var s = 0; s < g.spans.length; s += 1) {
        var sp = g.spans[s];
        if (sp.pass !== passNum) continue;
        var k0 = clamp(Math.round(sp.u0 * g.segs), 0, g.segs);
        var k1 = clamp(Math.round(sp.u1 * g.segs), 0, g.segs);
        drawTentacleSpan(ctx, g, k0, k1, passNum, fx, fy, fw, fh, boxW, boxH, isFocus, isStream);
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

    if (!doc || !isFn(doc.createElement)) {
      var emptyState = function () {
        return {
          mounted: false,
          visible: false,
          state: 'rest',
          streaming: false,
          tentacleCount: 0,
          coilingMode: COILING_MODE,
          bloodDropCount: 0,
          composerFound: false,
          rect: null,
          canvasSize: { width: 0, height: 0 },
        };
      };
      return {
        sync: function () {},
        setState: function () {},
        getState: emptyState,
        getDebugState: emptyState,
        dispose: function () {},
      };
    }

    var disposed = false;
    var streaming = Boolean(opts.streaming);
    var reducedMotion = Boolean(opts.reducedMotion || isMotionReduced());
    var windowBlurred = false;
    var altarState = 'rest';

    var rootEl = null;
    var canvasEl = null;
    var ctx = null;
    var svgEl = null;
    var anchorEl = null;
    var ro = null;

    var layoutRaf = 0;
    var animRaf = 0;
    var lastRectSig = '';
    var lastFrameAt = 0;
    var animTime = 0;
    var curRect = { left: 0, top: 0, width: 0, height: 0 };
    var curVisible = false;
    var cinders = createCinders();
    var tentacles = createTentacles();
    var bloodDrops = createBloodDrops();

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

        // SVG sits beneath Canvas so Pass 1 (evenodd clipped behind frame) & Pass 2 (over-wrapping coils + blood) weave 3D depth cleanly!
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

        // Metallic gradients & realistic dark cast ambient-occlusion shadow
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
            dy: '3',
            stdDeviation: '3.5',
            'flood-color': '#020104',
            'flood-opacity': '0.84',
          })
        );
        defs.appendChild(aoFilter);

        var ironGrad = createSvgNode(doc, 'linearGradient', {
          id: 'orca-bb-iron-grad',
          x1: '0%',
          y1: '0%',
          x2: '100%',
          y2: '100%',
        });
        ironGrad.appendChild(createSvgNode(doc, 'stop', { offset: '0%', 'stop-color': '#2B2629' }));
        ironGrad.appendChild(createSvgNode(doc, 'stop', { offset: '32%', 'stop-color': '#18151A' }));
        ironGrad.appendChild(createSvgNode(doc, 'stop', { offset: '66%', 'stop-color': '#2F2827' }));
        ironGrad.appendChild(createSvgNode(doc, 'stop', { offset: '100%', 'stop-color': '#121014' }));
        defs.appendChild(ironGrad);

        var bronzeGrad = createSvgNode(doc, 'linearGradient', {
          id: 'orca-bb-bronze-grad',
          x1: '0%',
          y1: '0%',
          x2: '100%',
          y2: '0%',
        });
        bronzeGrad.appendChild(createSvgNode(doc, 'stop', { offset: '0%', 'stop-color': '#241F1E' }));
        bronzeGrad.appendChild(createSvgNode(doc, 'stop', { offset: '22%', 'stop-color': '#6E5A42' }));
        bronzeGrad.appendChild(createSvgNode(doc, 'stop', { offset: '50%', 'stop-color': '#88704F' }));
        bronzeGrad.appendChild(createSvgNode(doc, 'stop', { offset: '78%', 'stop-color': '#463D36' }));
        bronzeGrad.appendChild(createSvgNode(doc, 'stop', { offset: '100%', 'stop-color': '#18151A' }));
        defs.appendChild(bronzeGrad);

        var bronzeVert = createSvgNode(doc, 'linearGradient', {
          id: 'orca-bb-bronze-vert',
          x1: '0%',
          y1: '0%',
          x2: '0%',
          y2: '100%',
        });
        bronzeVert.appendChild(createSvgNode(doc, 'stop', { offset: '0%', 'stop-color': '#88704F' }));
        bronzeVert.appendChild(createSvgNode(doc, 'stop', { offset: '45%', 'stop-color': '#463D36' }));
        bronzeVert.appendChild(createSvgNode(doc, 'stop', { offset: '100%', 'stop-color': '#18151A' }));
        defs.appendChild(bronzeVert);

        var silverBevel = createSvgNode(doc, 'linearGradient', {
          id: 'orca-bb-silver-bevel',
          x1: '0%',
          y1: '0%',
          x2: '100%',
          y2: '0%',
        });
        silverBevel.appendChild(createSvgNode(doc, 'stop', { offset: '0%', 'stop-color': '#9DA6B5', 'stop-opacity': '0.14' }));
        silverBevel.appendChild(createSvgNode(doc, 'stop', { offset: '50%', 'stop-color': '#D2DAE6', 'stop-opacity': '0.38' }));
        silverBevel.appendChild(createSvgNode(doc, 'stop', { offset: '100%', 'stop-color': '#9DA6B5', 'stop-opacity': '0.14' }));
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

        // Outer hammered wrought-iron chassis + inner aged oxidized cathedral-bronze rail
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

        // Crisp 1px cold-moonlit top bevel specular highlights & recessed dark iron grooves
        var crestSpan = 24;
        var topBevelLeft = createSvgNode(doc, 'path', {
          class: 'orca-bb-altar-bevel',
          d: 'M ' + (fx + 26) + ' ' + (fy - 2.3) + ' L ' + (midX - crestSpan) + ' ' + (fy - 2.3),
          fill: 'none',
          stroke: 'url(#orca-bb-silver-bevel)',
        });
        var topBevelRight = createSvgNode(doc, 'path', {
          class: 'orca-bb-altar-bevel',
          d: 'M ' + (midX + crestSpan) + ' ' + (fy - 2.3) + ' L ' + (fx + fw - 26) + ' ' + (fy - 2.3),
          fill: 'none',
          stroke: 'url(#orca-bb-silver-bevel)',
        });
        var topRailLeft = createSvgNode(doc, 'path', {
          class: 'orca-bb-altar-engraving',
          d: 'M ' + (fx + 40) + ' ' + (fy - 4.5) + ' L ' + (midX - crestSpan - 2) + ' ' + (fy - 4.5),
          fill: 'none',
        });
        var topRailRight = createSvgNode(doc, 'path', {
          class: 'orca-bb-altar-engraving',
          d: 'M ' + (midX + crestSpan + 2) + ' ' + (fy - 4.5) + ' L ' + (fx + fw - 40) + ' ' + (fy - 4.5),
          fill: 'none',
        });
        var botRail = createSvgNode(doc, 'path', {
          class: 'orca-bb-altar-engraving',
          d: 'M ' + (fx + 40) + ' ' + (fy + fh + 4) + ' L ' + (fx + fw - 40) + ' ' + (fy + fh + 4),
          fill: 'none',
        });
        svgEl.appendChild(topBevelLeft);
        svgEl.appendChild(topBevelRight);
        svgEl.appendChild(topRailLeft);
        svgEl.appendChild(topRailRight);
        svgEl.appendChild(botRail);

        // 4 Sculpted Forged-Iron Gothic Corner Clasps with aged bronze bevel & moonlit specular highlight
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
              cx: cd.cx - cd.sx * 0.5,
              cy: cd.cy - cd.sy * 0.5,
              r: 1.75,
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

    function drawCanvasFrame() {
      if (!ctx || !canvasEl || !curVisible) return;
      var boxW = curRect.width + PAD_X * 2;
      var boxH = curRect.height + PAD_TOP + PAD_BOTTOM;
      if (boxW <= 0 || boxH <= 0 || canvasEl.width <= 0 || canvasEl.height <= 0) return;

      var dpr = clamp(Number(win?.devicePixelRatio || 1) || 1, 1, 2);
      var isStream = altarState === 'streaming';
      var isFocus = altarState === 'focus';
      var tSec = animTime * 0.001;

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

        // Precompute continuous 3D coiling spines & normals for all 6 Eldritch tentacles
        var tentacleGeoms = [];
        for (var ti = 0; ti < tentacles.length; ti += 1) {
          tentacleGeoms.push(sampleTentacleGeometry(tentacles[ti], fx, fy, fw, fh, boxW, boxH, tSec, isFocus, isStream));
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

        // Subtle deep ambient-occlusion + dried-blood chiaroscuro behind flanks & crest (strictly inside SAFE_MARGIN)
        if (isFn(ctx.createRadialGradient)) {
          var flankR = Math.min(PAD_X - SAFE_MARGIN - 2, 48);
          var shadowAlpha = isStream ? 0.28 : isFocus ? 0.18 : 0.12;
          var leftG = ctx.createRadialGradient(fx, midY, 2, fx, midY, flankR);
          leftG.addColorStop(0, 'rgba(72, 8, 15, ' + shadowAlpha + ')');
          leftG.addColorStop(0.55, 'rgba(6, 4, 8, ' + (shadowAlpha * 0.65).toFixed(3) + ')');
          leftG.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = leftG;
          ctx.beginPath?.();
          ctx.arc?.(fx, midY, flankR, 0, Math.PI * 2);
          ctx.fill?.();

          var rightG = ctx.createRadialGradient(fx + fw, midY, 2, fx + fw, midY, flankR);
          rightG.addColorStop(0, 'rgba(72, 8, 15, ' + shadowAlpha + ')');
          rightG.addColorStop(0.55, 'rgba(6, 4, 8, ' + (shadowAlpha * 0.65).toFixed(3) + ')');
          rightG.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = rightG;
          ctx.beginPath?.();
          ctx.arc?.(fx + fw, midY, flankR, 0, Math.PI * 2);
          ctx.fill?.();

          if (isFocus || isStream) {
            var crestGlowR = Math.min(18, PAD_TOP - SAFE_MARGIN - 1);
            var pulse = 0.72 + 0.28 * Math.sin(tSec * (isStream ? 4.4 : 2.1));
            var cg = ctx.createRadialGradient(midX, fy - 1, 1, midX, fy - 1, crestGlowR);
            cg.addColorStop(0, 'rgba(168, 22, 34, ' + ((isStream ? 0.36 : 0.22) * pulse).toFixed(3) + ')');
            cg.addColorStop(0.6, 'rgba(110, 14, 24, ' + ((isStream ? 0.15 : 0.08) * pulse).toFixed(3) + ')');
            cg.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = cg;
            ctx.beginPath?.();
            ctx.arc?.(midX, fy - 1, crestGlowR, 0, Math.PI * 2);
            ctx.fill?.();
          }
        }

        // Draw UNDER-COMPOSER segments of all 6 coiling tentacles
        drawWrappedTentaclesPass(ctx, tentacleGeoms, 1, fx, fy, fw, fh, boxW, boxH, isFocus, isStream);
        ctx.restore?.();

        // =========================================================================
        // PASS 2 (OVER-RIM COILING & ARTERIAL BLOOD LAYER): hugs 0-13px iron rim
        // =========================================================================
        // 1. Viscous dark arterial blood pooling & seepage along bezel seams & crest underside
        drawBloodSeepage(ctx, fx, fy, fw, fh, boxW, boxH, tSec, isFocus, isStream);

        // 2. Foreground over-wrapping coil arcs + cast contact shadows directly on the iron bezel
        drawWrappedTentaclesPass(ctx, tentacleGeoms, 2, fx, fy, fw, fh, boxW, boxH, isFocus, isStream);

        // 3. Slow gravity hanging & dripping arterial blood droplets along bottom rail
        drawBloodDrops(ctx, bloodDrops, fx, fy, fw, fh, boxW, boxH, tSec, isFocus, isStream);

        // 4. Ultra-fine dark-crimson blood-ash motes during focus / streaming (NO white clouds/sparkles)
        if (isStream || isFocus) {
          var emberCount = isStream ? cinders.length : 3;
          var speedMul = isStream ? 1.55 : 0.85;
          var perim = (fw + fh) * 2;
          var safeMinX = SAFE_MARGIN + 4;
          var safeMaxX = Math.max(safeMinX + 4, boxW - SAFE_MARGIN - 4);
          var safeMinY = SAFE_MARGIN + 4;
          var safeMaxY = Math.max(safeMinY + 4, boxH - SAFE_MARGIN - 4);

          for (var i = 0; i < emberCount; i += 1) {
            var p = cinders[i];
            var pt = (p.t + tSec * p.speed * speedMul) % 1;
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
            var sway = Math.sin(tSec * 1.9 + p.phase) * p.drift;
            var rise = -Math.abs(Math.sin(tSec * 1.5 + p.phase)) * (isStream ? 5 : 2.5);
            var ex = clampInsideCanvas(px + sway * 0.4, safeMinX, safeMaxX);
            var ey = clampInsideCanvas(py + rise, safeMinY, safeMaxY);
            var pAlpha = (0.35 + 0.40 * Math.sin(tSec * 2.8 + p.phase)) * (isStream ? 0.78 : 0.44);
            var colRgb = p.warm ? '173, 20, 34' : '120, 10, 21';

            ctx.fillStyle = 'rgba(' + colRgb + ', ' + clamp(pAlpha, 0.08, 0.74).toFixed(3) + ')';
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

    function stepAnim(ts) {
      animRaf = 0;
      if (disposed || isDestroyed() || !curVisible || doc.hidden || windowBlurred) return;
      var now = typeof ts === 'number' && Number.isFinite(ts) ? ts : nowMs();
      var rm = reducedMotion || isMotionReduced();
      var dt = rm ? 0 : clamp(now - (lastFrameAt || now), 0, 50);
      lastFrameAt = now;
      animTime += dt;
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
          buildSvgGeometry(boxW, boxH);
        }
        updateStateAttr();
      });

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

    function sync(next) {
      if (disposed || isDestroyed()) return;
      if (next && typeof next === 'object') {
        if (next.streaming !== undefined) streaming = Boolean(next.streaming);
        if (next.reducedMotion !== undefined) reducedMotion = Boolean(next.reducedMotion);
      }
      applyLayout();
    }

    function setState(next) {
      if (disposed || isDestroyed()) return;
      if (next && typeof next === 'object') {
        if (next.streaming !== undefined) streaming = Boolean(next.streaming);
        if (next.reducedMotion !== undefined) reducedMotion = Boolean(next.reducedMotion);
      }
      updateStateAttr();
      ensureAnimRunning();
    }

    function getDebugState() {
      return {
        mounted: Boolean(rootEl && rootEl.isConnected),
        visible: curVisible,
        state: altarState,
        streaming: streaming,
        tentacleCount: curVisible ? tentacles.length : 0,
        coilingMode: COILING_MODE,
        bloodDropCount: curVisible ? bloodDrops.length : 0,
        composerFound: Boolean(anchorEl && anchorEl.isConnected),
        rect: curVisible ? { ...curRect } : null,
        canvasSize: canvasEl ? { width: canvasEl.width || 0, height: canvasEl.height || 0 } : { width: 0, height: 0 },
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
        var stale = doc.getElementById?.(ALTAR_ID);
        if (stale) safe(function () { stale.remove?.(); });
      });
      rootEl = null;
      canvasEl = null;
      ctx = null;
      svgEl = null;
      anchorEl = null;
      curVisible = false;
    }

    return {
      sync: sync,
      setState: setState,
      getState: getDebugState,
      getDebugState: getDebugState,
      dispose: dispose,
    };
  }

  return Object.freeze({
    ALTAR_ID: ALTAR_ID,
    PAD_X: PAD_X,
    PAD_TOP: PAD_TOP,
    PAD_BOTTOM: PAD_BOTTOM,
    SAFE_MARGIN: SAFE_MARGIN,
    COILING_MODE: COILING_MODE,
    createComposerAltarController: createComposerAltarController,
  });
});
