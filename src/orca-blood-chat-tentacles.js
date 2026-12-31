/*
 * Orca Prism Suite — Living Bloodborne Chat Dialog Tentacles & Flowing Oxblood
 * Single viewport-clipped High-DPI shared overlay canvas (#orca-prism-blood-chat-canvas)
 * rendering living, animated bruised-plum Eldritch tentacles, creeping Beer-Lambert
 * oxblood rivulets, and viscous capillary blood droplets gripping the outer perimeter
 * of visible user message bubbles, changed-files cards, and code blocks.
 * 100% React-safe (zero DOM mutations inside [data-native-chat-root]).
 * Mounted ONLY when activeTheme.composerFrame === "yharnam-altar" (Bloodborne).
 * Licensed under GPL-3.0-only (see LICENSE and NOTICE).
 */
(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module && typeof module.exports === 'object') {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.__orcaPrismBloodChatTentacles = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (G) {
  'use strict';

  var CANVAS_ID = 'orca-prism-blood-chat-canvas';
  var LIVE_ATTR = 'data-orca-bb-live-chat-tentacles';
  var MAX_TARGETS = 8;

  var TARGET_DEFS = [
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

  function getPrimitives(opts) {
    return (
      (opts && opts.primitives) ||
      G.__orcaPrismComposerAltar?.BLOOD_PRIMITIVES ||
      (typeof window !== 'undefined' && window.__orcaPrismComposerAltar?.BLOOD_PRIMITIVES) ||
      null
    );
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

  function getViewportSize(doc, win) {
    var vw = Number(win?.innerWidth) || Number(doc?.documentElement?.clientWidth) || 1280;
    var vh = Number(win?.innerHeight) || Number(doc?.documentElement?.clientHeight) || 800;
    return {
      width: Math.max(1, Math.round(vw)),
      height: Math.max(1, Math.round(vh)),
    };
  }

  function findScrollContainer(doc, win, sampleEl) {
    if (!doc) return null;
    var explicit = doc.querySelector?.('[data-native-chat-scroll]');
    if (explicit && isElementVisible(explicit)) return explicit;

    var cur = sampleEl ? sampleEl.parentElement : null;
    var getCS = win && isFn(win.getComputedStyle) ? win.getComputedStyle.bind(win) : null;
    while (cur && cur !== doc.documentElement && cur !== doc.body) {
      if (getCS) {
        var cs = safe(function () { return getCS(cur); });
        var oy = cs ? cs.overflowY : '';
        if ((oy === 'auto' || oy === 'scroll') && isElementVisible(cur)) {
          return cur;
        }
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

  function computeClipRect(doc, win, sampleEl) {
    var vp = getViewportSize(doc, win);
    var left = 0;
    var top = 0;
    var right = vp.width;
    var bottom = vp.height;

    var scrollEl = findScrollContainer(doc, win, sampleEl);
    if (scrollEl) {
      var sr = normalizeRect(scrollEl.getBoundingClientRect?.());
      if (sr && sr.width >= 40 && sr.height >= 40) {
        left = Math.max(left, sr.left);
        top = Math.max(top, sr.top);
        right = Math.min(right, sr.right);
        bottom = Math.min(bottom, sr.bottom);
      }
    }

    // Never bleed above the top tab strip
    var tabStrip = doc.querySelector?.('[data-tab-group-strip-id]');
    if (tabStrip && isElementVisible(tabStrip)) {
      var tr = normalizeRect(tabStrip.getBoundingClientRect?.());
      if (tr && tr.bottom > top && tr.bottom < bottom - 40) {
        top = Math.max(top, tr.bottom + 1);
      }
    }

    // Never float over the composer dock, composer top bezel, awake mascots, task bars, floating pills, or bottom status bar
    var dockEl = doc.querySelector?.('[data-native-chat-dock]');
    if (dockEl && isElementVisible(dockEl)) {
      var dr = normalizeRect(dockEl.getBoundingClientRect?.());
      if (dr && dr.top > top + 40) {
        bottom = Math.min(bottom, dr.top - 2);
      }
    }

    var frameOverhangPx = 18;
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

    var mascotNodes = safe(function () {
      return doc.querySelectorAll?.('.orca-custom-mascot-actor, .ag-v2-mascot-actor');
    }) || [];
    for (var mi = 0; mi < mascotNodes.length; mi += 1) {
      var mEl = mascotNodes[mi];
      if (!mEl || mEl.getAttribute?.('data-dragging') === '1') continue;
      // Do not prematurely clip chat cards at yielded (auto-ghosted) mascots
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

    var w = Math.max(0, Math.round(right - left));
    var h = Math.max(0, Math.round(bottom - top));
    return {
      left: Math.round(left),
      top: Math.round(top),
      right: Math.round(right),
      bottom: Math.round(bottom),
      width: w,
      height: h,
    };
  }

  function collectVisibleTargets(doc, win) {
    var scope = doc.querySelector?.('[data-native-chat-root]') || doc;
    if (!scope || !isFn(scope.querySelectorAll)) {
      return { targets: [], clipRect: computeClipRect(doc, win, null) };
    }

    var raw = [];
    var seen = new Set();
    for (var d = 0; d < TARGET_DEFS.length; d += 1) {
      var def = TARGET_DEFS[d];
      var nodes = safe(function () { return scope.querySelectorAll(def.selector); }) || [];
      for (var i = 0; i < nodes.length; i += 1) {
        var el = nodes[i];
        if (!el || seen.has(el) || !isElementVisible(el)) continue;
        seen.add(el);
        raw.push({ el: el, def: def, rect: normalizeRect(el.getBoundingClientRect()) });
      }
    }

    var clipRect = computeClipRect(doc, win, raw[0]?.el || null);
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

    if (visible.length > MAX_TARGETS) {
      // Keep the most visible & recent targets (closest to lower/active chat viewport), ensuring kind variety
      visible.sort(function (a, b) {
        var scoreA = a.visRatio * 1000 + a.rect.top * 0.25;
        var scoreB = b.visRatio * 1000 + b.rect.top * 0.25;
        return scoreB - scoreA;
      });
      visible.length = MAX_TARGETS;
    }

    return { targets: visible, clipRect: clipRect };
  }

  function buildDialogTentacles(target, seed) {
    var r = target.rect;
    var x = r.left;
    var y = r.top;
    var w = r.width;
    var h = r.height;
    var isBubble = target.kind === 'user-bubble';
    var v1 = (seed.variant % 3) * 1.4 - 1.4;
    var v2 = ((seed.variant + 1) % 3) * 3.0;
    var rootInsetY = Math.min(22, Math.max(10, h * 0.42));
    var reachTop = Math.min(72, Math.max(44, w * 0.24));
    var reachBot = Math.min(74, Math.max(46, w * 0.25));

    // Tentacle 1: Top-Left Perimeter & Corner Coil (strictly on outer bezel/rim, zero text intrusion)
    var tlWaypoints = [
      { x: x + 11, y: y + rootInsetY, z: -1, amp: 0.04 },
      { x: x - 6.8 - v1 * 0.4, y: y + rootInsetY * 0.52, z: 0.0, amp: 0.28 },
      { x: x + 3.2, y: y + 1.2, z: 1.0, amp: 0.12 },
      { x: x + reachTop * 0.34, y: y - 6.2 - v1 * 0.35, z: 0.0, amp: 0.44 },
      { x: x + reachTop * 0.68, y: y - 8.8 - seed.flipBias * 1.2, z: 0.4, amp: 0.68 },
      { x: x + reachTop + v2, y: y - 4.8 + seed.flipBias * 1.6, z: 0.2, amp: 0.94 },
    ];

    // Tentacle 2: Bottom-Right Perimeter & Corner Coil (safe from top-right copy buttons)
    var brRootY = Math.max(y + 6, y + h - rootInsetY);
    var brWaypoints = [
      { x: x + w - 11, y: brRootY, z: -1, amp: 0.04 },
      { x: x + w + 6.8 + v1 * 0.4, y: y + h - rootInsetY * 0.48, z: 0.0, amp: 0.28 },
      { x: x + w - 3.6, y: y + h - 1.2, z: 1.0, amp: 0.12 },
      { x: x + w - reachBot * 0.35, y: y + h + 6.4 + v1 * 0.35, z: 0.0, amp: 0.44 },
      { x: x + w - reachBot * 0.68, y: y + h + 9.0 + seed.flipBias * 1.1, z: 0.4, amp: 0.70 },
      { x: x + w - reachBot - v2, y: y + h + 5.2 - seed.flipBias * 1.5, z: 0.2, amp: 0.96 },
    ];

    var list = [
      {
        spec: {
          id: 'DLG_' + seed.id + '_TL',
          side: -1,
          role: 'dialog-tl',
          baseRadius: isBubble ? 3.7 : 3.05,
          tipRadius: 0.44,
          phase: seed.phase,
          hasSuckers: true,
        },
        waypoints: tlWaypoints,
        rivulets: [
          {
            tentacleId: 'DLG_' + seed.id + '_TL',
            phase: seed.rivPhase,
            speed: 0.082 * seed.speedMod,
            length: 0.22,
            sideBias: 0.35,
            widthScale: 0.88,
          },
          {
            tentacleId: 'DLG_' + seed.id + '_TL',
            phase: (seed.rivPhase + 0.48) % 1,
            speed: 0.096 * seed.speedMod,
            length: 0.16,
            sideBias: -0.26,
            widthScale: 0.74,
          },
        ],
        drops: [
          { uAnchor: 0.22, cycleSec: 5.2 / seed.speedMod, phase: seed.dropPhase, fallDist: 15.0, maxRadius: 1.85 },
        ],
      },
      {
        spec: {
          id: 'DLG_' + seed.id + '_BR',
          side: 1,
          role: 'dialog-br',
          baseRadius: isBubble ? 3.65 : 3.0,
          tipRadius: 0.44,
          phase: seed.phase + 1.85,
          hasSuckers: true,
        },
        waypoints: brWaypoints,
        rivulets: [
          {
            tentacleId: 'DLG_' + seed.id + '_BR',
            phase: (seed.rivPhase + 0.31) % 1,
            speed: 0.086 * seed.speedMod,
            length: 0.22,
            sideBias: -0.34,
            widthScale: 0.88,
          },
          {
            tentacleId: 'DLG_' + seed.id + '_BR',
            phase: (seed.rivPhase + 0.76) % 1,
            speed: 0.098 * seed.speedMod,
            length: 0.16,
            sideBias: 0.28,
            widthScale: 0.72,
          },
        ],
        drops: [
          { uAnchor: 0.72, cycleSec: 4.8 / seed.speedMod, phase: (seed.dropPhase + 0.42) % 1, fallDist: 17.5, maxRadius: 2.05 },
        ],
      },
    ];

    // Tentacle 3: Asymmetric outer left-lower flank tendril on wider cards/bubbles
    if (w >= 240 && h >= 48) {
      var flankWaypoints = [
        { x: x + 9.5, y: y + h * 0.64, z: -1, amp: 0.05 },
        { x: x - 7.6, y: y + h * 0.76, z: 0.0, amp: 0.32 },
        { x: x - 9.4, y: y + h * 0.92, z: -0.3, amp: 0.56 },
        { x: x + 6.5, y: y + h + 7.2, z: 0.3, amp: 0.88 },
      ];
      list.push({
        spec: {
          id: 'DLG_' + seed.id + '_FL',
          side: -1,
          role: 'dialog-flank',
          baseRadius: isBubble ? 2.65 : 2.35,
          tipRadius: 0.42,
          phase: seed.phase + 3.45,
          hasSuckers: false,
        },
        waypoints: flankWaypoints,
        rivulets: [
          {
            tentacleId: 'DLG_' + seed.id + '_FL',
            phase: (seed.rivPhase + 0.61) % 1,
            speed: 0.092 * seed.speedMod,
            length: 0.20,
            sideBias: 0.32,
            widthScale: 0.76,
          },
        ],
        drops: [
          { uAnchor: 0.56, cycleSec: 5.5 / seed.speedMod, phase: (seed.dropPhase + 0.71) % 1, fallDist: 14.0, maxRadius: 1.72 },
        ],
      });
    }

    return list;
  }

  function createBloodChatTentaclesController(options) {
    var opts = options || {};
    var doc = opts.doc || (typeof document !== 'undefined' ? document : null);
    var win = opts.win || (typeof window !== 'undefined' ? window : G);
    var isMotionReduced = isFn(opts.isMotionReduced) ? opts.isMotionReduced : function () { return false; };
    var isDestroyed = isFn(opts.isDestroyed) ? opts.isDestroyed : function () { return false; };
    var runGuardedMut = isFn(opts.runGuardedMut) ? opts.runGuardedMut : function (fn) { return fn(); };
    var onStateChange = isFn(opts.onStateChange) ? opts.onStateChange : null;
    var P = getPrimitives(opts);

    if (!doc || !isFn(doc.createElement) || !P) {
      var empty = function () {
        return {
          mounted: false,
          visible: false,
          animating: false,
          trackedTargets: 0,
          tentacleCount: 0,
          rivuletCount: 0,
          bloodDropCount: 0,
          frameCount: 0,
          targetFps: 60,
          clipRect: null,
          canvasSize: { width: 0, height: 0 },
          motionSnapshot: null,
        };
      };
      return {
        sync: function () {},
        setState: function () {},
        advanceTime: function () {},
        getState: empty,
        getDebugState: empty,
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
    var frameArch = isFn(P.resolveBloodFrameArch) ? P.resolveBloodFrameArch(frameStyle, frameVariant) : 'yharnam-blood-altar';

    var canvasEl = null;
    var ctx = null;
    var skinPattern = null;
    var materialPatterns = null;
    var skinPatternAttempted = false;
    var ro = null;
    var seedMap = typeof WeakMap === 'function' ? new WeakMap() : new Map();
    var seedCounter = 0;

    var animRaf = 0;
    var layoutRaf = 0;
    var lastFrameAt = 0;
    var animTime = 0;
    var frameCount = 0;
    var sim = P.createBloodSimState(false, streaming);
    var curVisible = false;
    var curClipRect = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
    var curCanvasSig = '';
    var trackedTargetsCount = 0;
    var curTentacleCount = 0;
    var curRivuletCount = 0;
    var curBloodDropCount = 0;
    var lastMotionSnapshot = { tips: [], rivulets: [], drops: [] };

    var rAF =
      (win && isFn(win.requestAnimationFrame) && win.requestAnimationFrame.bind(win)) ||
      (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null);
    var cAF =
      (win && isFn(win.cancelAnimationFrame) && win.cancelAnimationFrame.bind(win)) ||
      (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : null);

    function getElementSeed(el, kind, rect) {
      var existing = seedMap.get(el);
      if (existing) return existing;
      seedCounter += 1;
      var mix = (seedCounter * 2654435761) ^ Math.round((rect?.width || 100) * 17) ^ (kind.length * 997);
      var rand = P.createMulberry32(mix >>> 0);
      var seed = {
        id: seedCounter,
        phase: rand() * Math.PI * 2,
        variant: Math.floor(rand() * 3),
        flipBias: rand() > 0.5 ? 1 : -1,
        speedMod: 0.88 + rand() * 0.28,
        dropPhase: rand(),
        rivPhase: rand(),
      };
      seedMap.set(el, seed);
      return seed;
    }

    function setLiveAttr(active) {
      var html = doc.documentElement;
      if (!html || !isFn(html.setAttribute)) return;
      runGuardedMut(function () {
        if (active) {
          if (html.getAttribute?.(LIVE_ATTR) !== '1') html.setAttribute(LIVE_ATTR, '1');
        } else {
          if (html.hasAttribute?.(LIVE_ATTR)) html.removeAttribute(LIVE_ATTR);
        }
      });
    }

    function ensureCanvas() {
      if (canvasEl && canvasEl.isConnected) return;
      runGuardedMut(function () {
        var existing = doc.getElementById?.(CANVAS_ID);
        if (existing) existing.remove?.();

        canvasEl = doc.createElement('canvas');
        canvasEl.id = CANVAS_ID;
        canvasEl.className = 'orca-bb-blood-chat-canvas';
        canvasEl.setAttribute('aria-hidden', 'true');
        canvasEl.setAttribute('data-orca-prism-owned', '1');
        canvasEl.setAttribute('data-orca-prism-blood-chat', '1');
        if (canvasEl.style) {
          canvasEl.style.position = 'fixed';
          canvasEl.style.inset = '0';
          canvasEl.style.pointerEvents = 'none';
          canvasEl.style.userSelect = 'none';
          canvasEl.style.zIndex = '2';
        }
        ctx = isFn(canvasEl.getContext) ? canvasEl.getContext('2d') : null;
        skinPattern = null;
        materialPatterns = null;
        skinPatternAttempted = false;

        var mountTarget = doc.body || doc.documentElement;
        mountTarget?.appendChild?.(canvasEl);
      });
    }

    function syncBackingSize() {
      if (!canvasEl) return null;
      var vp = getViewportSize(doc, win);
      var dpr = clamp(Number(win?.devicePixelRatio || 1) || 1, 2, 3);
      var sig = vp.width + 'x' + vp.height + '@' + dpr;
      if (sig !== curCanvasSig) {
        curCanvasSig = sig;
        runGuardedMut(function () {
          canvasEl.width = Math.round(vp.width * dpr);
          canvasEl.height = Math.round(vp.height * dpr);
          if (canvasEl.style) {
            canvasEl.style.width = vp.width + 'px';
            canvasEl.style.height = vp.height + 'px';
          }
        });
      }
      return { vw: vp.width, vh: vp.height, dpr: dpr };
    }

    function clearCanvas() {
      if (!ctx || !canvasEl || canvasEl.width <= 0 || canvasEl.height <= 0) return;
      safe(function () {
        ctx.save?.();
        ctx.setTransform?.(1, 0, 0, 1, 0, 0);
        ctx.clearRect?.(0, 0, canvasEl.width, canvasEl.height);
        ctx.restore?.();
      });
    }

    function drawFrame() {
      if (disposed || isDestroyed()) return;
      ensureCanvas();
      var size = syncBackingSize();
      if (!size || !ctx || canvasEl.width <= 0 || canvasEl.height <= 0) return;

      var rm = reducedMotion || isMotionReduced();
      if (rm || isOccluded(doc)) {
        curVisible = false;
        trackedTargetsCount = 0;
        curTentacleCount = 0;
        curRivuletCount = 0;
        curBloodDropCount = 0;
        setLiveAttr(false);
        clearCanvas();
        if (canvasEl.style) canvasEl.style.display = 'none';
        return;
      }

      if (canvasEl.style && canvasEl.style.display === 'none') {
        canvasEl.style.display = 'block';
      }

      var collected = collectVisibleTargets(doc, win);
      curClipRect = collected.clipRect;
      var targets = collected.targets;
      trackedTargetsCount = targets.length;

      if (targets.length === 0 || curClipRect.width <= 12 || curClipRect.height <= 12) {
        curVisible = false;
        curTentacleCount = 0;
        curRivuletCount = 0;
        curBloodDropCount = 0;
        setLiveAttr(true);
        clearCanvas();
        return;
      }

      curVisible = true;
      setLiveAttr(true);

      if (!skinPatternAttempted) {
        skinPatternAttempted = true;
        materialPatterns = isFn(P.buildMaterialPatterns) ? P.buildMaterialPatterns(doc, ctx) : null;
        skinPattern = materialPatterns ? materialPatterns.skinGrain : P.buildSkinGrainPattern(doc, ctx);
      }

      var isStream = streaming;
      if (!sim.initialized && sim.tSec === 0) {
        P.stepBloodSimState(sim, 0, false, isStream);
      }
      var vw = size.vw;
      var vh = size.vh;
      var dpr = size.dpr;
      var clip = curClipRect;

      var tipPositions = [];
      var rivuletPositions = [];
      var dropPositions = [];
      var totalTentacles = 0;
      var totalRivulets = 0;
      var totalDrops = 0;

      safe(function () {
        ctx.save?.();
        ctx.setTransform?.(1, 0, 0, 1, 0, 0);
        ctx.clearRect?.(0, 0, canvasEl.width, canvasEl.height);
        ctx.scale?.(dpr, dpr);

        // Strict scroll-viewport clipping: NEVER bleed above tab strip, into sidebars, or onto composer
        if (isFn(ctx.clip)) {
          ctx.beginPath?.();
          ctx.rect?.(clip.left, clip.top, clip.width, clip.height);
          ctx.clip?.();
        }

        for (var ti = 0; ti < targets.length; ti += 1) {
          var target = targets[ti];
          var r = target.rect;
          var seed = getElementSeed(target.el, target.kind, r);

          if (frameArch === 'beasts-scourge-frame') {
            var emberMix = 0.5 + 0.5 * Math.sin(sim.furnacePulsePhase + seed.phase);
            var furSw = (sim.furSwayPhase || 0) + seed.phase;
            var sc = target.slim ? 0.68 : 0.92;
            // Torn beast-iron perimeter + swaying matted fur tufts + claw-rake gouges strictly outside interior
            ctx.save?.();
            if (isFn(ctx.clip)) {
              ctx.beginPath?.();
              ctx.rect?.(clip.left, clip.top, clip.width, clip.height);
              P.traceRoundedRect(ctx, r.left + 1.5, r.top + 1.5, Math.max(4, r.width - 3), Math.max(4, r.height - 3), target.radius);
              ctx.clip('evenodd');
            }
            if (isFn(P.drawBeastFurCluster)) {
              P.drawBeastFurCluster(ctx, r.left - 1, r.top + 6, target.slim ? 10 : 14, 9, Math.PI * 1.08, 1.45, 9 * sc, 18 * sc, furSw, Math.round(seed.phase * 100) + 11, 0.96);
              P.drawBeastFurCluster(ctx, r.left + r.width + 1, r.top + r.height - 6, target.slim ? 10 : 14, 9, 0.08, 1.45, 9 * sc, 18 * sc, furSw + 0.8, Math.round(seed.phase * 100) + 29, 0.96);
              if (r.height >= 38) {
                P.drawBeastFurCluster(ctx, r.left - 1, r.top + r.height * 0.52, 8, 11, Math.PI * 0.92, 1.0, 8 * sc, 15 * sc, furSw + 1.5, Math.round(seed.phase * 100) + 47, 0.92);
                P.drawBeastFurCluster(ctx, r.left + r.width + 1, r.top + r.height * 0.44, 8, 11, 0.12, 1.0, 8 * sc, 15 * sc, furSw + 2.1, Math.round(seed.phase * 100) + 61, 0.92);
              }
            }
            ctx.strokeStyle = '#18100f';
            ctx.lineWidth = 2.8;
            ctx.beginPath?.();
            P.traceRoundedRect(ctx, r.left - 0.6, r.top - 0.6, r.width + 1.2, r.height + 1.2, target.radius + 0.6);
            ctx.stroke?.();
            ctx.strokeStyle = 'rgba(156, 22, 16, ' + (0.26 + 0.24 * emberMix).toFixed(2) + ')';
            ctx.lineWidth = 0.95;
            ctx.beginPath?.();
            P.traceRoundedRect(ctx, r.left - 0.2, r.top - 0.2, r.width + 0.4, r.height + 0.4, target.radius + 0.2);
            ctx.stroke?.();
            if (isFn(P.drawBeastRakeScars) && r.width >= 90) {
              P.drawBeastRakeScars(ctx, r.left + r.width - 28, r.top - 0.4, -0.36, 0.68, 0.82);
            }
            ctx.restore?.();

            // Sculpted blood-stained beast claws gripping TL & BR corners (bevel-only clip so text is 100% untouched)
            ctx.save?.();
            if (isFn(ctx.clip)) {
              ctx.beginPath?.();
              ctx.rect?.(clip.left, clip.top, clip.width, clip.height);
              P.traceRoundedRect(ctx, r.left + 2.5, r.top + 2.5, Math.max(4, r.width - 5), Math.max(4, r.height - 5), Math.max(2, target.radius - 1));
              ctx.clip('evenodd');
            }
            if (isFn(P.drawBeastCornerClasp)) {
              P.drawBeastCornerClasp(ctx, r.left + 1.2, r.top + 1.2, 1, 1, target.slim, emberMix, 0, materialPatterns, furSw);
              P.drawBeastCornerClasp(ctx, r.left + r.width - 1.2, r.top + r.height - 1.2, -1, -1, target.slim, emberMix, 0, materialPatterns, furSw + 0.9);
            }
            ctx.restore?.();

            // 1-2 slow-swelling & gently detaching Beer-Lambert arterial blood droplets on outer corner claw tips
            var dripClock = sim.bloodDripClock !== undefined ? sim.bloodDripClock : sim.tSec * 0.9;
            if (isFn(P.drawBeastDripCycle)) {
              var hasLeftSpace = r.left - 14 * sc >= clip.left + 4;
              var tlDropX = hasLeftSpace
                ? r.left + 1.2 - 19.0 * sc
                : clamp(r.left + 8 * sc, clip.left + 4, clip.right - 4);
              var tlDropY = hasLeftSpace
                ? clamp(r.top + 1.2 + 15.0 * sc, clip.top + 4, clip.bottom - 6)
                : clamp(r.top + 1.2, clip.top + 4, clip.bottom - 6);
              var tlMaxFall = hasLeftSpace ? Math.min(26, Math.max(6, clip.bottom - tlDropY - 4)) : 10;
              var tlProg = (seed.dropPhase + dripClock * 0.145) % 1;
              var tlSnap = { id: target.kind + '_' + ti + '_tl', x: 0, y: 0, p: 0 };
              P.drawBeastDripCycle(ctx, tlDropX, tlDropY, target.slim ? 2.1 : 2.6, tlMaxFall, tlProg, vw, vh, 4, tlSnap);
              dropPositions.push(tlSnap);
              totalDrops += 1;

              var hasRightSpace = r.left + r.width + 14 * sc <= clip.right - 4;
              var brDropX = hasRightSpace
                ? r.left + r.width - 1.2 + 19.0 * sc
                : clamp(r.left + r.width - 10 * sc, clip.left + 4, clip.right - 4);
              var rawBrDropY = hasRightSpace ? r.top + r.height - 1.2 - 15.0 * sc : r.top + r.height + 1.2;
              var brProg = (seed.dropPhase + 0.44 + dripClock * 0.165) % 1;
              var brSnap = { id: target.kind + '_' + ti + '_br', x: 0, y: 0, p: 0 };
              if (rawBrDropY >= clip.top + 2 && rawBrDropY <= clip.bottom - 4) {
                var brDropY = rawBrDropY;
                var brMaxFall = Math.min(22, Math.max(6, clip.bottom - brDropY - 4));
                P.drawBeastDripCycle(ctx, brDropX, brDropY, target.slim ? 2.0 : 2.5, brMaxFall, brProg, vw, vh, 4, brSnap);
              }
              dropPositions.push(brSnap);
              totalDrops += 1;
            }
            // Restrained outer ash sparks
            for (var ei = 0; ei < 2; ei += 1) {
              var ep = (seed.rivPhase + sim.emberClock * 0.22 + ei * 0.48) % 1;
              var ex = clamp(ei === 0 ? r.left - 4 + Math.sin(sim.tSec + ei) * 2.0 : r.left + r.width + 4 + Math.cos(sim.tSec + ei) * 2.0, clip.left + 3, clip.right - 3);
              var rawEy = (ei === 0 ? r.top + 12 : r.top + r.height - 4) - ep * 12;
              if (rawEy >= clip.top + 2 && rawEy <= clip.bottom - 2) {
                var ea = Math.sin(clamp(ep, 0, 1) * Math.PI) * 0.56;
                ctx.fillStyle = ei % 2 === 0 ? 'rgba(249, 115, 22, ' + ea.toFixed(2) + ')' : 'rgba(217, 56, 30, ' + ea.toFixed(2) + ')';
                ctx.beginPath?.();
                ctx.arc?.(ex, rawEy, 0.9, 0, Math.PI * 2);
                ctx.fill?.();
              }
            }
            continue;
          }

          if (frameArch === 'outer-gods-cosmos-frame') {
            var dilMix = 0.5 + 0.5 * Math.sin(sim.eyeDilationPhase + seed.phase);
            var gzX = Math.cos(sim.gazeDriftPhase + seed.phase) * 0.7;
            var gzY = Math.sin(sim.gazeDriftPhase * 0.8 + seed.phase) * 0.45;
            ctx.save?.();
            if (isFn(ctx.clip)) {
              ctx.beginPath?.();
              ctx.rect?.(clip.left, clip.top, clip.width, clip.height);
              P.traceRoundedRect(ctx, r.left + 1.5, r.top + 1.5, Math.max(4, r.width - 3), Math.max(4, r.height - 3), target.radius);
              ctx.clip('evenodd');
            }
            ctx.strokeStyle = '#111024';
            ctx.lineWidth = 2.4;
            ctx.beginPath?.();
            P.traceRoundedRect(ctx, r.left - 0.6, r.top - 0.6, r.width + 1.2, r.height + 1.2, target.radius + 0.6);
            ctx.stroke?.();
            ctx.strokeStyle = 'rgba(203, 213, 225, ' + (0.36 + 0.24 * dilMix).toFixed(2) + ')';
            ctx.lineWidth = 1.0;
            ctx.beginPath?.();
            P.traceRoundedRect(ctx, r.left - 1.2, r.top - 1.2, r.width + 2.4, r.height + 2.4, target.radius + 1.0);
            ctx.stroke?.();
            ctx.restore?.();

            if (isFn(P.drawOuterGodCornerRing)) {
              P.drawOuterGodCornerRing(ctx, r.left - 0.5, r.top - 0.5, 1, 1, true, sim.orbitPhase + seed.phase, dilMix, gzX, gzY, materialPatterns);
              P.drawOuterGodCornerRing(ctx, r.left + r.width + 0.5, r.top + r.height + 0.5, -1, -1, true, sim.orbitPhase + seed.phase + 1.2, dilMix, gzX, gzY, materialPatterns);
            }
            if (isFn(P.drawStarSparkle)) {
              for (var si2 = 0; si2 < 3; si2 += 1) {
                var spP = (seed.rivPhase + sim.starlightClock * 0.16 + si2 * 0.34) % 1;
                var sx2 = clamp(si2 === 0 ? r.left + 14 + spP * 28 : r.left + r.width - 14 - spP * 28, clip.left + 4, clip.right - 4);
                var rawSy2 = si2 === 0 ? r.top - 4 : r.top + r.height + 4;
                if (rawSy2 >= clip.top + 2 && rawSy2 <= clip.bottom - 2) {
                  var sa2 = Math.sin(spP * Math.PI) * 0.85;
                  P.drawStarSparkle(ctx, sx2, rawSy2, 1.85, sim.orbitPhase + si2, si2 % 2 === 0 ? '#67e8f9' : '#e2e8f0', sa2);
                }
              }
            }
            continue;
          }

          if (frameArch === 'great-ones-abyssal-frame') {
            var goEyePulse = 0.5 + 0.5 * Math.sin(sim.eyeDilationPhase + seed.phase);
            var goGzX = Math.cos(sim.gazeDriftPhase + seed.phase) * 0.55;
            var goGzY = Math.sin(sim.gazeDriftPhase * 0.8 + seed.phase) * 0.35;
            var abChatSkin = materialPatterns ? materialPatterns.abyssalSkin : skinPattern;
            var abChatSim = {
              tSec: sim.tSec,
              focusMix: sim.focusMix,
              streamMix: sim.streamMix,
              wavePhase: sim.abyssalWavePhase,
              pulsePhase: sim.pulsePhase,
              glintPhase: sim.glintPhase,
              cupPhase: sim.cupPhase,
              twitchPhase: sim.twitchPhase,
            };
            var goSpecs = buildDialogTentacles(target, seed).slice(0, 2);
            var goGeoms = [];
            for (var gsi = 0; gsi < goSpecs.length; gsi += 1) {
              var gItem = goSpecs[gsi];
              var gGeom = P.sampleSplineGeometry(gItem.waypoints, gItem.spec, vw, vh, abChatSim, false, isStream, 1, null, 1);
              goGeoms.push({ geom: gGeom, item: gItem });
              totalTentacles += 1;
              tipPositions.push({ id: gItem.spec.id, x: Number(gGeom.sx[gGeom.segs].toFixed(2)), y: Number(gGeom.sy[gGeom.segs].toFixed(2)) });
            }
            ctx.save?.();
            if (isFn(ctx.clip)) {
              ctx.beginPath?.();
              ctx.rect?.(clip.left, clip.top, clip.width, clip.height);
              P.traceRoundedRect(ctx, r.left + 1.5, r.top + 1.5, Math.max(4, r.width - 3), Math.max(4, r.height - 3), target.radius);
              ctx.clip('evenodd');
            }
            ctx.strokeStyle = 'rgba(180, 170, 146, 0.55)';
            ctx.lineWidth = 2.0;
            ctx.beginPath?.();
            P.traceRoundedRect(ctx, r.left - 0.6, r.top - 0.6, r.width + 1.2, r.height + 1.2, target.radius + 0.6);
            ctx.stroke?.();
            ctx.strokeStyle = 'rgba(45, 212, 191, ' + (0.30 + 0.25 * goEyePulse).toFixed(2) + ')';
            ctx.lineWidth = 0.95;
            ctx.beginPath?.();
            P.traceRoundedRect(ctx, r.left + 0.2, r.top + 0.2, r.width - 0.4, r.height - 0.4, target.radius);
            ctx.stroke?.();
            for (var gg1 = 0; gg1 < goGeoms.length; gg1 += 1) {
              var gmGo1 = goGeoms[gg1].geom;
              for (var spGo1 = 0; spGo1 < gmGo1.spans.length; spGo1 += 1) {
                if (gmGo1.spans[spGo1].pass !== 1) continue;
                P.drawTentacleSpan(ctx, gmGo1, gmGo1.spans[spGo1].kStart, gmGo1.spans[spGo1].kEnd, 1, r.left, r.top, r.width, r.height, vw, vh, false, isStream, abChatSkin, target.radius, P.ABYSSAL_TENTACLE_PALETTE);
              }
            }
            ctx.restore?.();

            if (isFn(P.drawGreatOneCornerCrown)) {
              P.drawGreatOneCornerCrown(ctx, r.left - 0.5, r.top - 0.5, 1, 1, true, goEyePulse, goGzX, goGzY, materialPatterns);
              P.drawGreatOneCornerCrown(ctx, r.left + r.width + 0.5, r.top + r.height + 0.5, -1, -1, true, goEyePulse, goGzX, goGzY, materialPatterns);
            }
            for (var gg2 = 0; gg2 < goGeoms.length; gg2 += 1) {
              var gmGo2 = goGeoms[gg2].geom;
              for (var spGo2 = 0; spGo2 < gmGo2.spans.length; spGo2 += 1) {
                if (gmGo2.spans[spGo2].pass !== 2) continue;
                P.drawTentacleSpan(ctx, gmGo2, gmGo2.spans[spGo2].kStart, gmGo2.spans[spGo2].kEnd, 2, r.left, r.top, r.width, r.height, vw, vh, false, isStream, abChatSkin, target.radius, P.ABYSSAL_TENTACLE_PALETTE);
              }
            }
            // Bioluminescent phantasm spores
            for (var spi = 0; spi < 3; spi += 1) {
              var spProg = (seed.dropPhase + sim.sporeClock * 0.18 + spi * 0.33) % 1;
              var spX = clamp(spi === 0 ? r.left + 12 + spProg * 26 : r.left + r.width - 12 - spProg * 26, clip.left + 3, clip.right - 3);
              var rawSpY = spi === 0 ? r.top - 5 : r.top + r.height + 5;
              if (rawSpY >= clip.top + 2 && rawSpY <= clip.bottom - 2) {
                var spA = Math.sin(spProg * Math.PI) * 0.85;
                ctx.fillStyle = spi % 2 === 0 ? 'rgba(45, 212, 191, ' + spA.toFixed(2) + ')' : 'rgba(245, 196, 81, ' + spA.toFixed(2) + ')';
                ctx.beginPath?.();
                ctx.arc?.(spX, rawSpY, 1.25, 0, Math.PI * 2);
                ctx.fill?.();
              }
            }
            continue;
          }

          var specs = buildDialogTentacles(target, seed);
          var geoms = [];

          for (var si = 0; si < specs.length; si += 1) {
            var item = specs[si];
            var geom = P.sampleSplineGeometry(
              item.waypoints,
              item.spec,
              vw,
              vh,
              sim,
              false,
              isStream,
              1,
              null,
              1
            );
            geoms.push({ geom: geom, item: item });
            totalTentacles += 1;
            totalRivulets += item.rivulets.length;
            totalDrops += item.drops.length;
            tipPositions.push({
              id: item.spec.id,
              x: Number(geom.sx[geom.segs].toFixed(2)),
              y: Number(geom.sy[geom.segs].toFixed(2)),
            });
          }

          // Pass 1: Tentacle roots tucked behind dialog card via evenodd exclusion clip
          ctx.save?.();
          if (isFn(ctx.clip)) {
            ctx.beginPath?.();
            ctx.rect?.(clip.left, clip.top, clip.width, clip.height);
            P.traceRoundedRect(ctx, r.left + 1.5, r.top + 1.5, Math.max(4, r.width - 3), Math.max(4, r.height - 3), target.radius);
            ctx.clip('evenodd');
          }
          for (var g1 = 0; g1 < geoms.length; g1 += 1) {
            var gm1 = geoms[g1].geom;
            for (var sp1 = 0; sp1 < gm1.spans.length; sp1 += 1) {
              if (gm1.spans[sp1].pass !== 1) continue;
              P.drawTentacleSpan(
                ctx,
                gm1,
                gm1.spans[sp1].kStart,
                gm1.spans[sp1].kEnd,
                1,
                r.left,
                r.top,
                r.width,
                r.height,
                vw,
                vh,
                false,
                isStream,
                skinPattern,
                target.radius
              );
            }
            P.drawTentacleBloodRivulets(ctx, gm1, geoms[g1].item.rivulets, 1, vw, vh, sim, false, isStream, rivuletPositions);
          }
          ctx.restore?.();

          // Forged-iron & oxidized bronze corner clasps + corner arterial oxblood seepage
          P.drawCornerClasp(ctx, r.left + 1.5, r.top + 1.5, 1, 1, target.slim);
          P.drawCornerClasp(ctx, r.left + r.width - 1.5, r.top + r.height - 1.5, -1, -1, target.slim);

          P.paintOxbloodSeepagePatch(ctx, r.left + 8, r.top + 1.2, 10.5, 3.4, [0.85, 1.15, 0.84, 1.12, 0.90, 1.06], 0.92, vw, vh, 1);
          P.paintOxbloodSeepagePatch(ctx, r.left + r.width - 8, r.top + r.height - 1.2, 10.5, 3.4, [1.08, 0.84, 1.14, 0.90, 1.06, 0.85], 0.94, vw, vh, 1);

          // Pass 2: Over-rim corner clasps, curling tips & creeping surface oxblood rivulets
          for (var g2 = 0; g2 < geoms.length; g2 += 1) {
            var gm2 = geoms[g2].geom;
            for (var sp2 = 0; sp2 < gm2.spans.length; sp2 += 1) {
              if (gm2.spans[sp2].pass !== 2) continue;
              P.drawTentacleSpan(
                ctx,
                gm2,
                gm2.spans[sp2].kStart,
                gm2.spans[sp2].kEnd,
                2,
                r.left,
                r.top,
                r.width,
                r.height,
                vw,
                vh,
                false,
                isStream,
                skinPattern,
                target.radius
              );
            }
            P.drawTentacleBloodRivulets(ctx, gm2, geoms[g2].item.rivulets, 2, vw, vh, sim, false, isStream, rivuletPositions);

            // Living swelling meniscus beads (2.5px-6.5px) & falling droplets (12px-22px) on underside bends
            var itemDrops = geoms[g2].item.drops;
            for (var di = 0; di < itemDrops.length; di += 1) {
              var dr = itemDrops[di];
              var kD = clamp(Math.round(dr.uAnchor * gm2.segs), 2, gm2.segs - 3);
              var ax = clamp(gm2.sx[kD], clip.left + 3, clip.right - 3);
              var rawAy = gm2.sy[kD] + gm2.radii[kD] * 0.72;
              var p = (dr.phase + sim.dialogDropClock / dr.cycleSec) % 1;
              var swell = p < 0.64 ? smoothstep(p / 0.64) : lerp(1.0, 0.22, smoothstep((p - 0.64) / 0.36));
              var sag = lerp(2.5, 6.2, swell);
              var trackY = clamp(rawAy + sag, clip.top + 3, clip.bottom - 2);
              if (rawAy >= clip.top + 2 && rawAy <= clip.bottom - 5) {
                var ay = rawAy;
                var tipY = clamp(ay + sag, ay + 2.0, clip.bottom - 2);
                var bulbR = lerp(dr.maxRadius * 0.56, dr.maxRadius, swell);
                var bulbY = tipY - bulbR * 0.90;
                var waistY = lerp(ay, bulbY, 0.45);
                P.drawMeniscusBloodDrop(ctx, ax, ay, tipY, lerp(2.3, 1.8, swell), lerp(bulbR * 0.85, bulbR * 0.42, swell), waistY, bulbR, bulbY);

                trackY = tipY;
                if (p >= 0.62 && p < 0.96) {
                  var fallFrac = (p - 0.62) / 0.34;
                  var maxLocalFall = Math.min(dr.fallDist, Math.max(2, clip.bottom - 3 - tipY));
                  var det = P.drawDetachedOxbloodDroplet(ctx, ax, tipY - 0.3, maxLocalFall, fallFrac, dr.maxRadius * 0.72, vw, vh, 1);
                  if (det) trackY = det.y;
                }
              }
              dropPositions.push({
                id: gm2.spec.id + ':D' + di,
                x: Number(ax.toFixed(2)),
                y: Number(trackY.toFixed(2)),
                p: Number(p.toFixed(3)),
              });
            }
          }
        }

        // Strictly protect every target's readable text interior (>= 11px inset) from stray droplets/curls
        if (targets.length > 0 && typeof ctx.globalCompositeOperation === 'string' && isFn(ctx.fill)) {
          ctx.save?.();
          ctx.globalCompositeOperation = 'destination-out';
          ctx.fillStyle = '#000000';
          for (var ci = 0; ci < targets.length; ci += 1) {
            var cr = targets[ci].rect;
            if (cr.width >= 44 && cr.height >= 36) {
              ctx.beginPath?.();
              P.traceRoundedRect(
                ctx,
                cr.left + 11,
                cr.top + 11,
                Math.max(4, cr.width - 22),
                Math.max(4, cr.height - 22),
                Math.max(2, targets[ci].radius - 4)
              );
              ctx.closePath?.();
              ctx.fill?.();
            }
          }
          ctx.restore?.();
        }

        ctx.restore?.();
      });

      curTentacleCount = totalTentacles;
      curRivuletCount = totalRivulets;
      curBloodDropCount = totalDrops;
      lastMotionSnapshot = {
        tips: tipPositions,
        rivulets: rivuletPositions,
        drops: dropPositions,
      };
      frameCount += 1;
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
      var fps = P.resolveTargetFps(performanceMode, motionLevel);
      return Boolean(!disposed && !isDestroyed() && !doc.hidden && !windowBlurred && !rm && fps > 0 && !isOccluded(doc));
    }

    function stepAnim(ts) {
      animRaf = 0;
      if (disposed || isDestroyed() || doc.hidden || windowBlurred) return;
      var rm = reducedMotion || isMotionReduced();
      var fps = P.resolveTargetFps(performanceMode, motionLevel);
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
      animTime += dt;
      P.stepBloodSimState(sim, dt * 0.001, false, streaming);
      drawFrame();
      if (rAF) {
        animRaf = rAF(stepAnim);
      }
    }

    function ensureAnimRunning() {
      if (disposed || isDestroyed() || doc.hidden || windowBlurred) {
        stopAnimLoop();
        return;
      }
      var rm = reducedMotion || isMotionReduced();
      var fps = P.resolveTargetFps(performanceMode, motionLevel);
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
      var chatRoot = doc.querySelector?.('[data-native-chat-root]') || doc.body;
      if (chatRoot) safe(function () { ro.observe(chatRoot); });
    } else if (typeof ResizeObserver === 'function') {
      ro = new ResizeObserver(function () {
        scheduleLayout();
      });
      var chatRoot2 = doc.querySelector?.('[data-native-chat-root]') || doc.body;
      if (chatRoot2) safe(function () { ro.observe(chatRoot2); });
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

    function sync(next) {
      if (disposed || isDestroyed()) return;
      if (next && typeof next === 'object') {
        if (next.streaming !== undefined) streaming = Boolean(next.streaming);
        if (next.reducedMotion !== undefined) reducedMotion = Boolean(next.reducedMotion);
        if (typeof next.performanceMode === 'string') performanceMode = next.performanceMode;
        if (typeof next.motionLevel === 'string') motionLevel = next.motionLevel;
        if (next.frameStyle !== undefined || next.composerFrameVariant !== undefined) {
          frameStyle = next.frameStyle && typeof next.frameStyle === 'object' ? { ...next.frameStyle } : null;
          frameVariant = typeof next.composerFrameVariant === 'string' ? next.composerFrameVariant : null;
          frameArch = isFn(P.resolveBloodFrameArch) ? P.resolveBloodFrameArch(frameStyle, frameVariant) : 'yharnam-blood-altar';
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
          frameStyle = next.frameStyle && typeof next.frameStyle === 'object' ? { ...next.frameStyle } : null;
          frameVariant = typeof next.composerFrameVariant === 'string' ? next.composerFrameVariant : null;
          frameArch = isFn(P.resolveBloodFrameArch) ? P.resolveBloodFrameArch(frameStyle, frameVariant) : 'yharnam-blood-altar';
        }
      }
      drawFrame();
      ensureAnimRunning();
    }

    function advanceTime(dtMs) {
      if (disposed || isDestroyed()) return;
      var dt = Number(dtMs);
      if (Number.isFinite(dt) && dt > 0) {
        animTime += dt;
        P.stepBloodSimState(sim, dt * 0.001, false, streaming);
      } else {
        P.stepBloodSimState(sim, 0, false, streaming);
      }
      drawFrame();
    }

    function getDebugState() {
      return {
        mounted: Boolean(canvasEl && canvasEl.isConnected),
        visible: curVisible,
        animating: isAnimActive(),
        trackedTargets: trackedTargetsCount,
        tentacleCount: curTentacleCount,
        rivuletCount: curRivuletCount,
        bloodDropCount: curBloodDropCount,
        frameCount: frameCount,
        targetFps: P.resolveTargetFps(performanceMode, motionLevel),
        frameArch: frameArch,
        frameVariant: frameVariant,
        frameStyle: frameStyle ? { ...frameStyle, frameArch: frameStyle.frameArch || frameArch } : { frameArch: frameArch },
        clipRect: curVisible || curClipRect.width > 0 ? { ...curClipRect } : null,
        canvasSize: canvasEl ? { width: canvasEl.width || 0, height: canvasEl.height || 0 } : { width: 0, height: 0 },
        motionSnapshot: curVisible ? lastMotionSnapshot : null,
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
        safe(function () { ro.disconnect(); });
        ro = null;
      }
      if (win && isFn(win.removeEventListener)) {
        win.removeEventListener('resize', onResize);
        win.removeEventListener('scroll', onScroll, { capture: true });
      }
      if (doc && isFn(doc.removeEventListener)) {
        doc.removeEventListener('visibilitychange', onVis);
        win?.removeEventListener?.('blur', onVis);
        win?.removeEventListener?.('focus', onVis);
      }
      setLiveAttr(false);
      runGuardedMut(function () {
        if (canvasEl) safe(function () { canvasEl.remove?.(); });
        var stale = doc.getElementById?.(CANVAS_ID);
        if (stale) safe(function () { stale.remove?.(); });
      });
      canvasEl = null;
      ctx = null;
      skinPattern = null;
      materialPatterns = null;
      curVisible = false;
      trackedTargetsCount = 0;
      curTentacleCount = 0;
      curRivuletCount = 0;
      curBloodDropCount = 0;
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

  return Object.freeze({
    CANVAS_ID: CANVAS_ID,
    LIVE_ATTR: LIVE_ATTR,
    MAX_TARGETS: MAX_TARGETS,
    TARGET_DEFS: TARGET_DEFS,
    createBloodChatTentaclesController: createBloodChatTentaclesController,
  });
});
