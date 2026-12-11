/*
 * Orca Prism Suite — Flagship Yharnam Gothic Altar Composer Surround (Bloodborne)
 * Dedicated, lightweight, React-safe, pointer-events:none overlay anchored around
 * the Agent composer via ResizeObserver + throttled rAF. Renders an ornate Victorian
 * wrought-iron & tarnished-brass gothic filigree SVG frame with Caryll Rune crest
 * and a live perimeter atmospheric fog + Blood-Echo ember canvas.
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
  var PAD_X = 58;
  var PAD_TOP = 32;
  var PAD_BOTTOM = 28;
  var TENTACLE_COUNT = 6;
  var TENTACLE_SEGMENTS = 18;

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
    // sx, sy are +1 or -1 for corner orientation:
    // top-left (-1, -1)? Wait: corner is at (cx, cy), inward arm goes (+sx, +sy)
    // Let sx = +1 for left corners (arms extend right), -1 for right corners (arms extend left)
    // sy = +1 for top corners (arms extend down), -1 for bottom corners (arms extend up)
    var spire =
      'M ' + (cx - sx * 2) + ' ' + (cy - sy * 14) +
      ' L ' + (cx + sx * 3.5) + ' ' + (cy - sy * 3) +
      ' L ' + (cx + sx * 1) + ' ' + (cy + sy * 1.5) +
      ' L ' + (cx - sx * 5.5) + ' ' + (cy + sy * 2.5) +
      ' Z';
    var scroll =
      'M ' + (cx - sx * 1.5) + ' ' + (cy + sy * 28) +
      ' C ' + (cx - sx * 6) + ' ' + (cy + sy * 16) + ', ' + (cx - sx * 4.5) + ' ' + (cy + sy * 4) + ', ' + (cx + sx * 5) + ' ' + (cy - sy * 1.5) +
      ' C ' + (cx + sx * 15) + ' ' + (cy - sy * 5.5) + ', ' + (cx + sx * 28) + ' ' + (cy - sy * 4) + ', ' + (cx + sx * 40) + ' ' + (cy - sy * 1.5) +
      ' M ' + (cx + sx * 7) + ' ' + (cy + sy * 5) +
      ' C ' + (cx + sx * 12) + ' ' + (cy + sy * 2) + ', ' + (cx + sx * 16) + ' ' + (cy + sy * 6.5) + ', ' + (cx + sx * 11) + ' ' + (cy + sy * 10) +
      ' C ' + (cx + sx * 6.5) + ' ' + (cy + sy * 13) + ', ' + (cx + sx * 3) + ' ' + (cy + sy * 9) + ', ' + (cx + sx * 7) + ' ' + (cy + sy * 5);
    var trefoil =
      'M ' + (cx + sx * 42) + ' ' + (cy - sy * 1.5) +
      ' C ' + (cx + sx * 46) + ' ' + (cy - sy * 5) + ', ' + (cx + sx * 51) + ' ' + (cy - sy * 2) + ', ' + (cx + sx * 48) + ' ' + (cy + sy * 1.5) +
      ' M ' + (cx - sx * 1.5) + ' ' + (cy + sy * 30) +
      ' C ' + (cx - sx * 5.5) + ' ' + (cy + sy * 33) + ', ' + (cx - sx * 3) + ' ' + (cy + sy * 38) + ', ' + (cx + sx * 1) + ' ' + (cy + sy * 35);
    return { spire: spire, scroll: scroll, trefoil: trefoil };
  }

  function createParticles() {
    var list = [];
    var phi = 0.6180339887498949;
    for (var i = 0; i < 32; i += 1) {
      var kind = i % 3 === 0 ? 'insight' : i % 3 === 1 ? 'crimson' : 'brass';
      list.push({
        t: (i * phi) % 1,
        speed: 0.045 + ((i * 7) % 11) * 0.008,
        drift: 4 + ((i * 5) % 9) * 1.4,
        phase: (i * 1.73) % (Math.PI * 2),
        size: kind === 'crimson' ? 1.5 + (i % 3) * 0.55 : 1.15 + (i % 2) * 0.55,
        kind: kind,
      });
    }
    return list;
  }

  function createFogWisps() {
    var wisps = [];
    for (var i = 0; i < 10; i += 1) {
      wisps.push({
        lane: i < 6 ? 'bottom' : i < 8 ? 'left' : 'right',
        offset: (i * 0.173) % 1,
        speed: 0.032 + (i % 4) * 0.011,
        phase: i * 1.1,
        rx: 46 + (i % 4) * 18,
        ry: 10 + (i % 3) * 4,
      });
    }
    return wisps;
  }

  function createTentacles() {
    return [
      { id: 'L1', side: -1, anchorYFrac: 0.14, baseAngle: -Math.PI * 0.83, curlDir: 1, length: 46, baseRadius: 6.2, phase: 0.2 },
      { id: 'L2', side: -1, anchorYFrac: 0.50, baseAngle: Math.PI * 0.96, curlDir: -1, length: 42, baseRadius: 5.4, phase: 2.15 },
      { id: 'L3', side: -1, anchorYFrac: 0.86, baseAngle: Math.PI * 0.77, curlDir: -1, length: 45, baseRadius: 6.0, phase: 4.1 },
      { id: 'R1', side: 1, anchorYFrac: 0.14, baseAngle: -Math.PI * 0.17, curlDir: -1, length: 46, baseRadius: 6.2, phase: 1.25 },
      { id: 'R2', side: 1, anchorYFrac: 0.50, baseAngle: 0.04, curlDir: 1, length: 42, baseRadius: 5.4, phase: 3.35 },
      { id: 'R3', side: 1, anchorYFrac: 0.86, baseAngle: Math.PI * 0.23, curlDir: 1, length: 45, baseRadius: 6.0, phase: 5.2 },
    ];
  }

  function drawEldritchTentacles(ctx, tentacles, fx, fy, fw, fh, tSec, isFocus, isStream) {
    var segs = TENTACLE_SEGMENTS;
    var reachScale = isStream ? 1.12 : isFocus ? 0.88 : 0.98;
    var waveSpeed = isStream ? 3.55 : isFocus ? 1.95 : 1.25;
    var waveAmp = isStream ? 0.44 : isFocus ? 0.24 : 0.20;
    var curlBase = isStream ? 1.08 : isFocus ? 1.54 : 0.96;
    var rimAlpha = isStream ? 0.94 : isFocus ? 0.84 : 0.72;
    var veinAlpha = isStream ? 0.90 : isFocus ? 0.78 : 0.56;

    for (var idx = 0; idx < tentacles.length; idx += 1) {
      var t = tentacles[idx];
      var rootX = t.side < 0 ? fx + 2.5 : fx + fw - 2.5;
      var rootY = fy + clamp(fh * t.anchorYFrac, 10, Math.max(10, fh - 10));
      var totalLen = t.length * reachScale;
      var segLen = totalLen / segs;

      var sx = [rootX];
      var sy = [rootY];
      var cx = rootX;
      var cy = rootY;

      for (var s = 1; s <= segs; s += 1) {
        var u = s / segs;
        var wave = Math.sin(tSec * waveSpeed - u * 4.2 + t.phase) * waveAmp * (0.25 + 0.75 * u);
        var secondaryWave = Math.cos(tSec * (waveSpeed * 1.65) - u * 6.5 + t.phase * 1.4) * (isStream ? 0.16 : 0.06) * u;
        var curl = t.curlDir * curlBase * Math.pow(u, 1.55);
        var focusRimHug = isFocus ? t.curlDir * 0.34 * Math.pow(u, 1.35) : 0;
        var ang = t.baseAngle + curl + focusRimHug + wave + secondaryWave;
        cx += Math.cos(ang) * segLen;
        cy += Math.sin(ang) * segLen;
        // Guarantee tentacles remain strictly outside the composer textarea/controls
        if (t.side < 0 && cx > fx + 1) cx = fx + 1;
        if (t.side > 0 && cx < fx + fw - 1) cx = fx + fw - 1;
        sx.push(cx);
        sy.push(cy);
      }

      var lx = [];
      var ly = [];
      var rx = [];
      var ry = [];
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
        var w = t.baseRadius * (Math.pow(1 - uK, 1.3) * 0.86 + 0.14 * (1 - uK)) + 0.65 * (1 - uK * 0.45);
        lx.push(sx[k] + nx * w);
        ly.push(sy[k] + ny * w);
        rx.push(sx[k] - nx * w);
        ry.push(sy[k] - ny * w);
      }

      // Abyssal indigo-obsidian tapered body fill
      if (isFn(ctx.createLinearGradient)) {
        var bg = ctx.createLinearGradient(sx[0], sy[0], sx[segs], sy[segs]);
        bg.addColorStop(0, 'rgba(17, 13, 29, 0.92)');
        bg.addColorStop(0.58, 'rgba(38, 26, 62, 0.84)');
        bg.addColorStop(1, isStream ? 'rgba(84, 54, 134, 0.78)' : 'rgba(56, 38, 92, 0.74)');
        ctx.fillStyle = bg;
      } else {
        ctx.fillStyle = 'rgba(17, 13, 29, 0.92)';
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

      // Determine moonlit upper edge vs shadowed inner edge
      var moonIsLeft = nyArr[2] < 0;
      var rimX = moonIsLeft ? lx : rx;
      var rimY = moonIsLeft ? ly : ry;
      var innerX = moonIsLeft ? rx : lx;
      var innerY = moonIsLeft ? ry : ly;

      // Shadowed underside contour
      ctx.strokeStyle = 'rgba(8, 6, 14, 0.76)';
      ctx.lineWidth = 1.0;
      ctx.beginPath?.();
      ctx.moveTo?.(innerX[0], innerY[0]);
      for (var c = 1; c <= segs; c += 1) {
        ctx.lineTo?.(innerX[c], innerY[c]);
      }
      ctx.stroke?.();

      // Paleblood Insight silver-lavender edge rim
      ctx.strokeStyle = 'rgba(182, 166, 232, ' + rimAlpha.toFixed(3) + ')';
      ctx.lineWidth = isStream ? 1.55 : isFocus ? 1.35 : 1.15;
      ctx.beginPath?.();
      ctx.moveTo?.(rimX[0], rimY[0]);
      for (var rIdx = 1; rIdx <= segs; rIdx += 1) {
        ctx.lineTo?.(rimX[rIdx], rimY[rIdx]);
      }
      ctx.stroke?.();

      // Paleblood moon-silver outer tip sheen
      ctx.strokeStyle = 'rgba(208, 220, 242, ' + (rimAlpha * 0.82).toFixed(3) + ')';
      ctx.lineWidth = 0.85;
      ctx.beginPath?.();
      var sheenStart = Math.floor(segs * 0.35);
      ctx.moveTo?.(rimX[sheenStart], rimY[sheenStart]);
      for (var sh = sheenStart + 1; sh <= segs; sh += 1) {
        ctx.lineTo?.(rimX[sh], rimY[sh]);
      }
      ctx.stroke?.();

      // Bioluminescent arterial-crimson / eldritch-violet inner Insight vein
      ctx.strokeStyle = isStream
        ? 'rgba(214, 40, 57, ' + veinAlpha.toFixed(3) + ')'
        : isFocus
          ? 'rgba(214, 40, 57, ' + veinAlpha.toFixed(3) + ')'
          : 'rgba(158, 143, 204, ' + veinAlpha.toFixed(3) + ')';
      ctx.lineWidth = isStream ? 1.2 : 0.95;
      ctx.beginPath?.();
      ctx.moveTo?.((sx[1] + innerX[1]) * 0.5, (sy[1] + innerY[1]) * 0.5);
      for (var v = 2; v <= segs - 2; v += 1) {
        ctx.lineTo?.((sx[v] + innerX[v]) * 0.5, (sy[v] + innerY[v]) * 0.5);
      }
      ctx.stroke?.();

      // Row of bioluminescent suckers/nodes along the inner curve
      for (var nIdx = 3; nIdx <= segs - 3; nIdx += 2) {
        var uN = nIdx / segs;
        var nodeX = sx[nIdx] * 0.58 + innerX[nIdx] * 0.42;
        var nodeY = sy[nIdx] * 0.58 + innerY[nIdx] * 0.42;
        var nodeR = clamp((1 - uN) * 2.15, 0.65, 1.85);
        var isCrimsonNode = (nIdx + idx) % 4 === 1;
        ctx.fillStyle = isCrimsonNode
          ? 'rgba(214, 40, 57, ' + (isStream ? 0.88 : isFocus ? 0.78 : 0.56) + ')'
          : 'rgba(158, 143, 204, ' + (isStream ? 0.84 : isFocus ? 0.74 : 0.54) + ')';
        ctx.beginPath?.();
        ctx.arc?.(nodeX, nodeY, nodeR, 0, Math.PI * 2);
        ctx.fill?.();

        if (isFocus || isStream) {
          ctx.fillStyle = 'rgba(220, 228, 242, ' + (isStream ? 0.78 : 0.52) + ')';
          ctx.beginPath?.();
          ctx.arc?.(nodeX, nodeY, nodeR * 0.42, 0, Math.PI * 2);
          ctx.fill?.();
        }
      }

      // Drifting Insight star-motes & Augur of Ebrietas arcane sparks off tips
      var tipX = sx[segs];
      var tipY = sy[segs];
      var moteCount = isStream ? 5 : isFocus ? 3 : 2;
      for (var m = 0; m < moteCount; m += 1) {
        var mCycle = (tSec * (isStream ? 1.55 : 0.62) + idx * 0.27 + m * 0.34) % 1;
        var mDist = 3 + mCycle * (isStream ? 20 : 12);
        var mAng = t.baseAngle + (m - (moteCount - 1) * 0.5) * 0.46 + Math.sin(tSec * 2.4 + m + t.phase) * 0.25;
        var mx = tipX + Math.cos(mAng) * mDist;
        var my = tipY + Math.sin(mAng) * mDist - mCycle * 5;
        var mAlpha = Math.sin(mCycle * Math.PI) * (isStream ? 0.92 : isFocus ? 0.74 : 0.56);
        var isCrimsonSpark = isStream && m % 2 === 1;
        var sparkCol = isCrimsonSpark ? '214, 40, 57' : m % 2 === 0 ? '208, 220, 242' : '182, 166, 232';
        var sparkR = (isStream ? 1.7 : 1.2) * (1 - mCycle * 0.45);
        ctx.fillStyle = 'rgba(' + sparkCol + ', ' + clamp(mAlpha * 0.4, 0, 0.5).toFixed(3) + ')';
        ctx.beginPath?.();
        ctx.arc?.(mx, my, sparkR * 2.3, 0, Math.PI * 2);
        ctx.fill?.();
        ctx.fillStyle = 'rgba(' + sparkCol + ', ' + clamp(mAlpha, 0, 0.96).toFixed(3) + ')';
        ctx.beginPath?.();
        ctx.arc?.(mx, my, sparkR, 0, Math.PI * 2);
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
    var particles = createParticles();
    var fogWisps = createFogWisps();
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

        // Outer wrought-iron & inner tarnished-brass double cathedral rails
        var outerFrame = createSvgNode(doc, 'rect', {
          class: 'orca-bb-altar-iron-rail',
          x: fx - 1.5,
          y: fy - 1.5,
          width: fw + 3,
          height: fh + 3,
          rx: 15,
          ry: 15,
          fill: 'none',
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
        });
        svgEl.appendChild(outerFrame);
        svgEl.appendChild(innerFrame);

        // Engraved top & bottom secondary cathedral hairlines flanking the central crest
        var crestSpan = 26;
        var topRailLeft = createSvgNode(doc, 'path', {
          class: 'orca-bb-altar-engraving',
          d: 'M ' + (fx + 44) + ' ' + (fy - 4) + ' L ' + (midX - crestSpan) + ' ' + (fy - 4),
          fill: 'none',
        });
        var topRailRight = createSvgNode(doc, 'path', {
          class: 'orca-bb-altar-engraving',
          d: 'M ' + (midX + crestSpan) + ' ' + (fy - 4) + ' L ' + (fx + fw - 44) + ' ' + (fy - 4),
          fill: 'none',
        });
        var botRail = createSvgNode(doc, 'path', {
          class: 'orca-bb-altar-engraving',
          d: 'M ' + (fx + 44) + ' ' + (fy + fh + 4) + ' L ' + (fx + fw - 44) + ' ' + (fy + fh + 4),
          fill: 'none',
        });
        svgEl.appendChild(topRailLeft);
        svgEl.appendChild(topRailRight);
        svgEl.appendChild(botRail);

        // 4 Gothic spire / trefoil corner brackets
        var corners = [
          { cx: fx + 2, cy: fy + 2, sx: 1, sy: 1 },
          { cx: fx + fw - 2, cy: fy + 2, sx: -1, sy: 1 },
          { cx: fx + 2, cy: fy + fh - 2, sx: 1, sy: -1 },
          { cx: fx + fw - 2, cy: fy + fh - 2, sx: -1, sy: -1 },
        ];
        for (var c = 0; c < corners.length; c += 1) {
          var cd = corners[c];
          var gCorner = createSvgNode(doc, 'g', { class: 'orca-bb-altar-corner' });
          var paths = makeCornerPath(cd.cx, cd.cy, cd.sx, cd.sy);
          gCorner.appendChild(createSvgNode(doc, 'path', { class: 'orca-bb-altar-spire', d: paths.spire }));
          gCorner.appendChild(createSvgNode(doc, 'path', { class: 'orca-bb-altar-filigree', d: paths.scroll, fill: 'none' }));
          gCorner.appendChild(createSvgNode(doc, 'path', { class: 'orca-bb-altar-filigree', d: paths.trefoil, fill: 'none' }));
          gCorner.appendChild(
            createSvgNode(doc, 'circle', {
              class: 'orca-bb-altar-gem',
              cx: cd.cx + cd.sx * 1.5,
              cy: cd.cy - cd.sy * 0.5,
              r: 2.1,
            })
          );
          svgEl.appendChild(gCorner);
        }

        // Top-Center Hunter's Caryll Rune Medallion Crest (sleek diamond lancet bezel)
        var crestY = fy - 1;
        var gCrest = createSvgNode(doc, 'g', { class: 'orca-bb-altar-crest' });
        gCrest.appendChild(
          createSvgNode(doc, 'ellipse', {
            class: 'orca-bb-altar-crest-aura',
            cx: midX,
            cy: crestY,
            rx: 26,
            ry: 12,
          })
        );
        gCrest.appendChild(
          createSvgNode(doc, 'path', {
            class: 'orca-bb-altar-crest-plate',
            d:
              'M ' + midX + ' ' + (crestY - 14) +
              ' L ' + (midX + 16) + ' ' + crestY +
              ' L ' + midX + ' ' + (crestY + 11) +
              ' L ' + (midX - 16) + ' ' + crestY +
              ' Z',
          })
        );
        gCrest.appendChild(
          createSvgNode(doc, 'path', {
            class: 'orca-bb-altar-crest-bezel',
            d:
              'M ' + midX + ' ' + (crestY - 11.5) +
              ' L ' + (midX + 12.5) + ' ' + crestY +
              ' L ' + midX + ' ' + (crestY + 8.5) +
              ' L ' + (midX - 12.5) + ' ' + crestY +
              ' Z',
            fill: 'none',
          })
        );
        // Caryll Hunter's Mark Rune inside medallion
        gCrest.appendChild(
          createSvgNode(doc, 'path', {
            class: 'orca-bb-altar-rune-glyph',
            d:
              'M ' + midX + ' ' + (crestY - 8.5) + ' L ' + midX + ' ' + (crestY + 6.5) +
              ' M ' + (midX - 6) + ' ' + (crestY - 6.5) + ' L ' + midX + ' ' + (crestY - 2) + ' L ' + (midX + 6) + ' ' + (crestY - 6.5) +
              ' M ' + (midX - 5) + ' ' + (crestY - 0.5) + ' L ' + (midX + 5) + ' ' + (crestY - 0.5) +
              ' M ' + (midX - 4.2) + ' ' + (crestY + 2) + ' L ' + midX + ' ' + (crestY + 6.2) + ' L ' + (midX + 4.2) + ' ' + (crestY + 2),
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

        // 1. Perimeter gothic aura shadow-bloom along flanks & base
        if (isFn(ctx.createLinearGradient)) {
          var baseGrad = ctx.createLinearGradient(0, fy + fh - 10, 0, boxH);
          var crimsonAlpha = isStream ? 0.34 : isFocus ? 0.22 : 0.11;
          var silverAlpha = isStream ? 0.18 : 0.14;
          baseGrad.addColorStop(0, 'rgba(184, 29, 43, ' + crimsonAlpha + ')');
          baseGrad.addColorStop(0.55, 'rgba(200, 211, 230, ' + silverAlpha + ')');
          baseGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = baseGrad;
          ctx.fillRect?.(fx - 12, fy + fh - 4, fw + 24, PAD_BOTTOM + 4);
        }

        // 2. Drifting Yharnam silver cathedral fog wisps curling along flanks & base
        if (isFn(ctx.createRadialGradient)) {
          for (var w = 0; w < fogWisps.length; w += 1) {
            var fwisp = fogWisps[w];
            var u = (fwisp.offset + tSec * fwisp.speed * (isStream ? 1.4 : 1)) % 1;
            var wx = fx + fw * 0.5;
            var wy = fy + fh + 6;
            if (fwisp.lane === 'bottom') {
              wx = fx - 6 + (fw + 12) * u;
              wy = fy + fh + 4 + Math.sin(tSec * 0.9 + fwisp.phase) * 4;
            } else if (fwisp.lane === 'left') {
              wx = fx - 8 + Math.sin(tSec * 0.8 + fwisp.phase) * 5;
              wy = fy + fh * (1 - u);
            } else {
              wx = fx + fw + 8 + Math.cos(tSec * 0.8 + fwisp.phase) * 5;
              wy = fy + fh * (1 - u);
            }
            var edgeFade = Math.sin(u * Math.PI);
            var alpha = edgeFade * (isStream ? 0.20 : isFocus ? 0.16 : 0.13);
            var rad = fwisp.rx;
            var fg = ctx.createRadialGradient(wx, wy, 1, wx, wy, rad);
            var tint = w % 2 === 0 ? '200, 211, 230' : '158, 143, 204';
            fg.addColorStop(0, 'rgba(' + tint + ', ' + alpha.toFixed(3) + ')');
            fg.addColorStop(0.6, 'rgba(' + tint + ', ' + (alpha * 0.35).toFixed(3) + ')');
            fg.addColorStop(1, 'rgba(' + tint + ', 0)');
            ctx.fillStyle = fg;
            ctx.beginPath?.();
            ctx.ellipse?.(wx, wy, fwisp.rx, fwisp.ry, 0, 0, Math.PI * 2);
            ctx.fill?.();
          }
        }

        // 2b. Writhing Eldritch Great One Tentacles curling out from behind the gothic brackets
        drawEldritchTentacles(ctx, tentacles, fx, fy, fw, fh, tSec, isFocus, isStream);

        // 3. Orbiting & rising Blood-Echo embers + Pale Insight sparks around perimeter
        var activeCount = isStream ? particles.length : isFocus ? 22 : 14;
        var speedMul = isStream ? 2.15 : isFocus ? 1.35 : 0.72;
        var perim = (fw + fh) * 2;
        for (var i = 0; i < activeCount; i += 1) {
          var p = particles[i];
          var pt = (p.t + tSec * p.speed * speedMul) % 1;
          var dist = pt * perim;
          var px = fx;
          var py = fy;
          if (dist < fw) {
            px = fx + dist;
            py = fy - 2;
          } else if (dist < fw + fh) {
            px = fx + fw + 2;
            py = fy + (dist - fw);
          } else if (dist < fw * 2 + fh) {
            px = fx + fw - (dist - (fw + fh));
            py = fy + fh + 2;
          } else {
            px = fx - 2;
            py = fy + fh - (dist - (fw * 2 + fh));
          }
          var sway = Math.sin(tSec * 2.1 + p.phase) * p.drift;
          var rise = isStream ? -Math.abs(Math.cos(tSec * 2.4 + p.phase)) * 6 : -Math.abs(Math.sin(tSec * 1.3 + p.phase)) * 3;
          var ex = px + sway * 0.45;
          var ey = py + rise;

          var pAlpha = (0.48 + 0.45 * Math.sin(tSec * 3.2 + p.phase)) * (isStream ? 1 : isFocus ? 0.85 : 0.62);
          var colRgb =
            p.kind === 'crimson'
              ? isStream || isFocus
                ? '214, 40, 57'
                : '184, 29, 43'
              : p.kind === 'brass'
                ? '196, 164, 112'
                : '200, 211, 230';

          ctx.fillStyle = 'rgba(' + colRgb + ', ' + clamp(pAlpha * 0.32, 0.06, 0.45).toFixed(3) + ')';
          ctx.beginPath?.();
          ctx.arc?.(ex, ey, p.size * (isStream ? 2.5 : 1.9), 0, Math.PI * 2);
          ctx.fill?.();

          ctx.fillStyle = 'rgba(' + colRgb + ', ' + clamp(pAlpha, 0.2, 0.96).toFixed(3) + ')';
          ctx.beginPath?.();
          ctx.arc?.(ex, ey, p.size, 0, Math.PI * 2);
          ctx.fill?.();
        }

        // 4. Crest Blood-Echo Rally beacon flare when focused or streaming
        if ((isFocus || isStream) && isFn(ctx.createRadialGradient)) {
          var crestX = fx + fw / 2;
          var crestY = fy - 1;
          var pulse = 0.68 + 0.32 * Math.sin(tSec * (isStream ? 5.2 : 2.6));
          var flareR = isStream ? 36 : 24;
          var cg = ctx.createRadialGradient(crestX, crestY, 1, crestX, crestY, flareR);
          cg.addColorStop(0, 'rgba(214, 40, 57, ' + ((isStream ? 0.48 : 0.28) * pulse).toFixed(3) + ')');
          cg.addColorStop(0.5, 'rgba(196, 164, 112, ' + ((isStream ? 0.26 : 0.14) * pulse).toFixed(3) + ')');
          cg.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = cg;
          ctx.beginPath?.();
          ctx.arc?.(crestX, crestY, flareR, 0, Math.PI * 2);
          ctx.fill?.();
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
