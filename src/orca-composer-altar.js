/*
 * Orca Prism Suite — Flagship Yharnam Gothic Altar Composer Surround (Bloodborne)
 * Dedicated, lightweight, React-safe, pointer-events:none overlay anchored around
 * the Agent composer via ResizeObserver + throttled rAF. Renders a photorealistic
 * dark hammered wrought-iron & aged oxidized cathedral-bronze gothic frame with a
 * recessed Caryll Hunter's Mark crest and 6 volumetric wet-flesh Eldritch tentacles.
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
  var PAD_BOTTOM = 34;
  var SAFE_MARGIN = 18;
  var TENTACLE_COUNT = 6;
  var TENTACLE_SEGMENTS = 20;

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
    for (var i = 0; i < 16; i += 1) {
      list.push({
        t: (i * phi) % 1,
        speed: 0.035 + ((i * 7) % 9) * 0.006,
        drift: 3.5 + ((i * 5) % 7) * 1.1,
        phase: (i * 1.91) % (Math.PI * 2),
        size: 0.9 + (i % 3) * 0.45,
        warm: i % 3 === 0,
      });
    }
    return list;
  }

  function createTentacles() {
    return [
      { id: 'L1', side: -1, anchorYFrac: 0.16, baseAngle: -Math.PI * 0.84, curlDir: 1, length: 42, baseRadius: 6.8, phase: 0.35 },
      { id: 'L2', side: -1, anchorYFrac: 0.52, baseAngle: Math.PI * 0.96, curlDir: -1, length: 38, baseRadius: 5.5, phase: 2.25 },
      { id: 'L3', side: -1, anchorYFrac: 0.84, baseAngle: Math.PI * 0.78, curlDir: -1, length: 43, baseRadius: 6.4, phase: 4.15 },
      { id: 'R1', side: 1, anchorYFrac: 0.18, baseAngle: -Math.PI * 0.16, curlDir: -1, length: 41, baseRadius: 6.5, phase: 1.3 },
      { id: 'R2', side: 1, anchorYFrac: 0.48, baseAngle: 0.05, curlDir: 1, length: 39, baseRadius: 5.7, phase: 3.45 },
      { id: 'R3', side: 1, anchorYFrac: 0.83, baseAngle: Math.PI * 0.22, curlDir: 1, length: 44, baseRadius: 6.6, phase: 5.15 },
    ];
  }

  function clampInsideCanvas(val, lo, hi) {
    return val < lo ? lo : val > hi ? hi : val;
  }

  function drawEldritchTentacles(ctx, tentacles, fx, fy, fw, fh, boxW, boxH, tSec, isFocus, isStream) {
    var segs = TENTACLE_SEGMENTS;
    var reachScale = isStream ? 1.07 : isFocus ? 0.90 : 0.96;
    var waveSpeed = isStream ? 2.65 : isFocus ? 1.35 : 0.85;
    var waveAmp = isStream ? 0.32 : isFocus ? 0.17 : 0.14;
    var curlBase = isStream ? 1.12 : isFocus ? 1.48 : 1.02;

    var minSafeX = SAFE_MARGIN + 3;
    var maxSafeX = Math.max(minSafeX + 4, boxW - SAFE_MARGIN - 3);
    var minSafeY = SAFE_MARGIN + 3;
    var maxSafeY = Math.max(minSafeY + 4, boxH - SAFE_MARGIN - 3);

    for (var idx = 0; idx < tentacles.length; idx += 1) {
      var t = tentacles[idx];
      var rootX = t.side < 0 ? fx + 3.5 : fx + fw - 3.5;
      var rootY = fy + clamp(fh * t.anchorYFrac, 12, Math.max(12, fh - 12));
      var totalLen = t.length * reachScale;
      var segLen = totalLen / segs;

      var sx = [rootX];
      var sy = [rootY];
      var cx = rootX;
      var cy = rootY;

      for (var s = 1; s <= segs; s += 1) {
        var u = s / segs;
        var wave = Math.sin(tSec * waveSpeed - u * 4.0 + t.phase) * waveAmp * (0.22 + 0.78 * u);
        var secondaryWave =
          Math.cos(tSec * (waveSpeed * 1.55) - u * 6.2 + t.phase * 1.4) * (isStream ? 0.13 : 0.045) * u;
        var curl = t.curlDir * curlBase * Math.pow(u, 1.52);
        var focusCoil = isFocus ? t.curlDir * 0.32 * Math.pow(u, 1.35) : 0;
        var ang = t.baseAngle + curl + focusCoil + wave + secondaryWave;
        cx += Math.cos(ang) * segLen;
        cy += Math.sin(ang) * segLen;

        // Keep tentacles strictly outside composer card AND strictly inside the 18px safety margin
        if (t.side < 0 && cx > fx + 1) cx = fx + 1;
        if (t.side > 0 && cx < fx + fw - 1) cx = fx + fw - 1;
        cx = clampInsideCanvas(cx, minSafeX, maxSafeX);
        cy = clampInsideCanvas(cy, minSafeY, maxSafeY);

        sx.push(cx);
        sy.push(cy);
      }

      var lx = [];
      var ly = [];
      var rx = [];
      var ry = [];
      var specX = [];
      var specY = [];
      var nxArr = [];
      var nyArr = [];

      for (var k = 0; k <= segs; k += 1) {
        var uK = k / segs;
        var p0 = k === 0 ? 0 : k - 1;
        var p1 = k === segs ? segs : k + 1;
        var tx = sx[p1] - sx[p0];
        var ty = sy[p1] - sy[p0];
        var d = Math.hypot(tx, ty) || 1;
        var nx = -ty / d;
        var ny = tx / d;
        nxArr.push(nx);
        nyArr.push(ny);

        // Organic fleshy taper: thick sinewy root narrowing smoothly to a fine whip tip
        var swell = 1 + 0.08 * Math.sin(uK * Math.PI * 2.5);
        var w = clamp((t.baseRadius * Math.pow(1 - uK, 1.18) * 0.92 + 0.35 * (1 - uK)) * swell, 0.25, t.baseRadius * 1.08);
        var lpx = clampInsideCanvas(sx[k] + nx * w, minSafeX - 1, maxSafeX + 1);
        var lpy = clampInsideCanvas(sy[k] + ny * w, minSafeY - 1, maxSafeY + 1);
        var rpx = clampInsideCanvas(sx[k] - nx * w, minSafeX - 1, maxSafeX + 1);
        var rpy = clampInsideCanvas(sy[k] - ny * w, minSafeY - 1, maxSafeY + 1);
        lx.push(lpx);
        ly.push(lpy);
        rx.push(rpx);
        ry.push(rpy);
      }

      // Determine upper-lit side vs shadowed underside
      var moonIsLeft = nyArr[2] < 0;
      var rimX = moonIsLeft ? lx : rx;
      var rimY = moonIsLeft ? ly : ry;
      var innerX = moonIsLeft ? rx : lx;
      var innerY = moonIsLeft ? ry : ly;

      // Specular ridge sits ~42% from spine toward lit edge (conveys 3D cylindrical wet flesh)
      for (var sp = 0; sp <= segs; sp += 1) {
        specX.push(sx[sp] * 0.56 + rimX[sp] * 0.44);
        specY.push(sy[sp] * 0.56 + rimY[sp] * 0.44);
      }

      // Pass 1: Soft dark cast shadow underneath grounding tentacles to dark UI
      ctx.fillStyle = 'rgba(2, 1, 4, 0.55)';
      ctx.beginPath?.();
      var shOffX = t.side < 0 ? 1.5 : -1.5;
      var shOffY = 3.2;
      ctx.moveTo?.(clampInsideCanvas(lx[0] + shOffX, minSafeX, maxSafeX), clampInsideCanvas(ly[0] + shOffY, minSafeY, maxSafeY));
      for (var a0 = 1; a0 <= segs; a0 += 1) {
        ctx.lineTo?.(clampInsideCanvas(lx[a0] + shOffX, minSafeX, maxSafeX), clampInsideCanvas(ly[a0] + shOffY, minSafeY, maxSafeY));
      }
      ctx.lineTo?.(clampInsideCanvas(sx[segs] + shOffX, minSafeX, maxSafeX), clampInsideCanvas(sy[segs] + shOffY, minSafeY, maxSafeY));
      for (var b0 = segs; b0 >= 0; b0 -= 1) {
        ctx.lineTo?.(clampInsideCanvas(rx[b0] + shOffX, minSafeX, maxSafeX), clampInsideCanvas(ry[b0] + shOffY, minSafeY, maxSafeY));
      }
      ctx.closePath?.();
      ctx.fill?.();

      // Pass 2: Tapered asymmetric organic wet obsidian-bruise flesh body (#070509 -> #1A0F16 -> #2C141B)
      if (isFn(ctx.createLinearGradient)) {
        var bg = ctx.createLinearGradient(sx[0], sy[0], sx[segs], sy[segs]);
        bg.addColorStop(0, 'rgba(7, 5, 9, 0.97)');
        bg.addColorStop(0.45, 'rgba(26, 15, 22, 0.95)');
        bg.addColorStop(0.82, isStream ? 'rgba(48, 21, 29, 0.88)' : 'rgba(44, 20, 27, 0.84)');
        bg.addColorStop(1, 'rgba(18, 8, 12, 0.14)');
        ctx.fillStyle = bg;
      } else {
        ctx.fillStyle = 'rgba(26, 15, 22, 0.95)';
      }

      ctx.beginPath?.();
      ctx.moveTo?.(lx[0], ly[0]);
      for (var a = 1; a <= segs; a += 1) {
        ctx.lineTo?.(lx[a], ly[a]);
      }
      ctx.lineTo?.(sx[segs], sy[segs]);
      for (var b = segs; b >= 0; b -= 1) {
        ctx.lineTo?.(rx[b], ry[b]);
      }
      ctx.closePath?.();
      ctx.fill?.();

      // Underside core shadow along inner curve for 3D cylindrical falloff
      ctx.strokeStyle = 'rgba(3, 2, 5, 0.76)';
      ctx.lineWidth = 1.4;
      ctx.beginPath?.();
      ctx.moveTo?.(innerX[0], innerY[0]);
      for (var c = 1; c <= segs - 1; c += 1) {
        ctx.lineTo?.(innerX[c], innerY[c]);
      }
      ctx.stroke?.();

      // Subtle deep bruised-crimson anatomical muscle streak along mid-belly
      ctx.strokeStyle = isStream ? 'rgba(104, 22, 34, 0.36)' : 'rgba(78, 18, 28, 0.24)';
      ctx.lineWidth = 1.25;
      ctx.beginPath?.();
      ctx.moveTo?.(sx[1] * 0.54 + innerX[1] * 0.46, sy[1] * 0.54 + innerY[1] * 0.46);
      for (var mIdx = 2; mIdx <= segs - 3; mIdx += 1) {
        ctx.lineTo?.(sx[mIdx] * 0.54 + innerX[mIdx] * 0.46, sy[mIdx] * 0.54 + innerY[mIdx] * 0.46);
      }
      ctx.stroke?.();

      // Pass 3: Razor-thin single-side cold-moonlit wet specular highlight ridge (NO cartoon border stroke!)
      var specAlpha = isStream ? 0.36 : isFocus ? 0.32 : 0.28;
      if (isFn(ctx.createLinearGradient)) {
        var sg = ctx.createLinearGradient(specX[1], specY[1], specX[segs - 1], specY[segs - 1]);
        sg.addColorStop(0, 'rgba(196, 204, 220, 0.06)');
        sg.addColorStop(0.28, 'rgba(196, 204, 220, ' + specAlpha.toFixed(2) + ')');
        sg.addColorStop(0.76, 'rgba(196, 204, 220, ' + (specAlpha * 0.72).toFixed(2) + ')');
        sg.addColorStop(1, 'rgba(196, 204, 220, 0)');
        ctx.strokeStyle = sg;
      } else {
        ctx.strokeStyle = 'rgba(196, 204, 220, 0.30)';
      }
      ctx.lineWidth = 0.85;
      ctx.lineCap = 'round';
      ctx.beginPath?.();
      ctx.moveTo?.(specX[1], specY[1]);
      for (var spIdx = 2; spIdx <= segs - 1; spIdx += 1) {
        ctx.lineTo?.(specX[spIdx], specY[spIdx]);
      }
      ctx.stroke?.();

      // Pass 4: Subtle shaded dark concave organic sucker-pits along the inner curve
      for (var nIdx = 3; nIdx <= segs - 4; nIdx += 2) {
        var uN = nIdx / segs;
        var pitX = sx[nIdx] * 0.48 + innerX[nIdx] * 0.52;
        var pitY = sy[nIdx] * 0.48 + innerY[nIdx] * 0.52;
        var pitR = clamp((1 - uN) * 1.95, 0.55, 1.65);

        // Dark bruised flesh collar
        ctx.fillStyle = 'rgba(42, 16, 24, 0.72)';
        ctx.beginPath?.();
        ctx.arc?.(pitX, pitY, pitR * 1.15, 0, Math.PI * 2);
        ctx.fill?.();

        // Deep concave shadow dimple
        ctx.fillStyle = 'rgba(3, 2, 5, 0.90)';
        ctx.beginPath?.();
        ctx.arc?.(pitX, pitY, pitR * 0.78, 0, Math.PI * 2);
        ctx.fill?.();

        // Tiny 0.8px damp crimson-silver specular glint on pit rim
        ctx.fillStyle = isStream ? 'rgba(192, 138, 152, 0.46)' : 'rgba(182, 174, 192, 0.34)';
        ctx.beginPath?.();
        ctx.arc?.(pitX - pitR * 0.28, pitY - pitR * 0.28, Math.min(0.8, pitR * 0.42), 0, Math.PI * 2);
        ctx.fill?.();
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
        return { mounted: false, visible: false, state: 'rest', streaming: false, tentacleCount: 0, composerFound: false, rect: null, canvasSize: { width: 0, height: 0 } };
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

        canvasEl = doc.createElement('canvas');
        canvasEl.className = 'orca-bb-altar-canvas';
        canvasEl.setAttribute('aria-hidden', 'true');
        ctx = isFn(canvasEl.getContext) ? canvasEl.getContext('2d') : null;

        svgEl = createSvgNode(doc, 'svg', {
          class: 'orca-bb-altar-svg',
          'aria-hidden': 'true',
          preserveAspectRatio: 'none',
        });

        rootEl.appendChild(canvasEl);
        rootEl.appendChild(svgEl);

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
        // Dark sculpted iron gothic shield plate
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
        // Inner recessed dark groove & moonlit bevel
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
        // Recessed shadow groove behind Caryll Hunter's Mark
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

    function drawCanvasFrame(ts) {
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

        // 1. Subtle deep ambient-occlusion + dried-blood chiaroscuro shadow well inside SAFE_MARGIN (alpha -> 0 before edge!)
        if (isFn(ctx.createRadialGradient)) {
          var midX = fx + fw * 0.5;
          var midY = fy + fh * 0.5;
          var rxMax = Math.max(40, fw * 0.5 + (PAD_X - SAFE_MARGIN - 2));
          var shadowAlpha = isStream ? 0.24 : isFocus ? 0.16 : 0.10;
          var leftG = ctx.createRadialGradient(fx, midY, 2, fx, midY, PAD_X - SAFE_MARGIN - 2);
          leftG.addColorStop(0, 'rgba(72, 10, 18, ' + shadowAlpha + ')');
          leftG.addColorStop(0.55, 'rgba(6, 4, 8, ' + (shadowAlpha * 0.65).toFixed(3) + ')');
          leftG.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = leftG;
          ctx.beginPath?.();
          ctx.arc?.(fx, midY, PAD_X - SAFE_MARGIN - 2, 0, Math.PI * 2);
          ctx.fill?.();

          var rightG = ctx.createRadialGradient(fx + fw, midY, 2, fx + fw, midY, PAD_X - SAFE_MARGIN - 2);
          rightG.addColorStop(0, 'rgba(72, 10, 18, ' + shadowAlpha + ')');
          rightG.addColorStop(0.55, 'rgba(6, 4, 8, ' + (shadowAlpha * 0.65).toFixed(3) + ')');
          rightG.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = rightG;
          ctx.beginPath?.();
          ctx.arc?.(fx + fw, midY, PAD_X - SAFE_MARGIN - 2, 0, Math.PI * 2);
          ctx.fill?.();

          // Soft smoldering crimson ember glow strictly centered behind the forged crest (radius <= PAD_TOP - SAFE_MARGIN = 20)
          if (isFocus || isStream) {
            var crestGlowR = Math.min(18, PAD_TOP - SAFE_MARGIN - 1);
            var pulse = 0.72 + 0.28 * Math.sin(tSec * (isStream ? 4.4 : 2.1));
            var cg = ctx.createRadialGradient(midX, fy - 1, 1, midX, fy - 1, crestGlowR);
            cg.addColorStop(0, 'rgba(168, 22, 34, ' + ((isStream ? 0.34 : 0.20) * pulse).toFixed(3) + ')');
            cg.addColorStop(0.6, 'rgba(110, 14, 24, ' + ((isStream ? 0.14 : 0.08) * pulse).toFixed(3) + ')');
            cg.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = cg;
            ctx.beginPath?.();
            ctx.arc?.(midX, fy - 1, crestGlowR, 0, Math.PI * 2);
            ctx.fill?.();
          }
          void rxMax;
        }

        // 2. 6 Volumetric Wet-Flesh Eldritch Tentacles (strictly clamped inside SAFE_MARGIN)
        drawEldritchTentacles(ctx, tentacles, fx, fy, fw, fh, boxW, boxH, tSec, isFocus, isStream);

        // 3. Sparse tiny dark-crimson embers (1-2px dim cinders on streaming/focus; ZERO fairy sparkles, ZERO edge clip)
        if (isStream || isFocus) {
          var emberCount = isStream ? cinders.length : 5;
          var speedMul = isStream ? 1.65 : 0.85;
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
            var pAlpha = (0.35 + 0.42 * Math.sin(tSec * 2.8 + p.phase)) * (isStream ? 0.82 : 0.46);
            var colRgb = p.warm ? '184, 26, 42' : '138, 17, 30';

            ctx.fillStyle = 'rgba(' + colRgb + ', ' + clamp(pAlpha, 0.08, 0.78).toFixed(3) + ')';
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
      drawCanvasFrame(now);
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
        drawCanvasFrame(nowMs());
        return;
      }
      if (!animRaf && rAF) {
        lastFrameAt = nowMs();
        animRaf = rAF(stepAnim);
      } else if (!rAF) {
        drawCanvasFrame(nowMs());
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
    createComposerAltarController: createComposerAltarController,
  });
});
