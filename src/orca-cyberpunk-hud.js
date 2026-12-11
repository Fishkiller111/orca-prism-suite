/*
 * Orca Prism Suite — Flagship Night City Tactical HUD Composer Frame & Chat Ornaments
 * Dedicated, lightweight, React-safe, pointer-events:none overlay anchored around
 * the Agent composer via ResizeObserver + throttled rAF. Renders a high-DPI 2-pass
 * Canvas Militech / Edgerunners 1x2 tactical HUD chassis with 45-degree chamfered
 * gunmetal armored corner brackets (Blaze Yellow TL/BR, Electric Cyan TR/BL, Neon
 * Magenta micro-reticles), compact low-profile top-center telemetry notch, and 3
 * living states (idle, focus, streaming Sandevistan Overdrive).
 * Pre-renders 2x High-DPI chat bubble & file card corner ornament PNGs once on mount.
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

  // Draw a 45-degree chamfered corner bracket plate + primary neon edge + magenta micro-reticle
  function drawCornerBracket(ctx, cx, cy, sx, sy, opts) {
    var armH = opts.armH;
    var armV = opts.armV;
    var out = opts.out;
    var thick = opts.thick;
    var ch = opts.chamfer;
    var isYellow = opts.primary === 'yellow';
    var primaryRgb = isYellow ? '252, 238, 10' : '0, 240, 255';
    var secondaryRgb = isYellow ? '0, 240, 255' : '252, 238, 10';
    var intensity = opts.intensity;

    var ox = cx - sx * out;
    var oy = cy - sy * out;
    var ix = cx + sx * thick;
    var iy = cy + sy * thick;

    // 1. Dark brushed gunmetal armored chamfer flange
    ctx.save?.();
    ctx.beginPath?.();
    ctx.moveTo?.(ox, oy + sy * ch);
    ctx.lineTo?.(ox + sx * ch, oy);
    ctx.lineTo?.(ox + sx * armH, oy);
    ctx.lineTo?.(ox + sx * (armH - 4), iy);
    ctx.lineTo?.(ix + sx * 3.5, iy);
    ctx.lineTo?.(ix, iy + sy * 3.5);
    ctx.lineTo?.(ix, oy + sy * (armV - 4));
    ctx.lineTo?.(ox, oy + sy * armV);
    ctx.closePath?.();

    if (isFn(ctx.createLinearGradient)) {
      var mg = ctx.createLinearGradient(ox, oy, ox + sx * armH * 0.7, oy + sy * armV * 0.7);
      mg.addColorStop(0, '#241E38');
      mg.addColorStop(0.5, '#141022');
      mg.addColorStop(1, '#090710');
      ctx.fillStyle = mg;
    } else {
      ctx.fillStyle = '#141022';
    }
    ctx.fill?.();

    ctx.lineWidth = 0.85;
    ctx.strokeStyle = 'rgba(130, 152, 198, ' + (0.28 + intensity * 0.18).toFixed(3) + ')';
    ctx.stroke?.();

    // 2. Razor-sharp primary neon chamfered edge (Blaze Yellow TL/BR, Electric Cyan TR/BL)
    ctx.beginPath?.();
    ctx.moveTo?.(ox, oy + sy * (armV - 4.5));
    ctx.lineTo?.(ox, oy + sy * ch);
    ctx.lineTo?.(ox + sx * ch, oy);
    ctx.lineTo?.(ox + sx * (armH - 5), oy);
    ctx.lineWidth = 2.0 + intensity * 0.45;
    ctx.lineCap = 'square';
    ctx.lineJoin = 'miter';
    ctx.strokeStyle = 'rgba(' + primaryRgb + ', ' + (0.72 + intensity * 0.26).toFixed(3) + ')';
    ctx.stroke?.();

    // Subtle crisp inner highlight wire
    ctx.beginPath?.();
    ctx.moveTo?.(ox + sx * (ch + 2), oy + sy * 1.4);
    ctx.lineTo?.(ox + sx * (armH - 12), oy + sy * 1.4);
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = 'rgba(255, 255, 255, ' + (0.28 + intensity * 0.30).toFixed(3) + ')';
    ctx.stroke?.();

    // 3. Tactical corner notch & Neon Magenta (#FF2A85) micro-reticle
    var notchX = ox + sx * (armH + 4.5);
    var notchY = oy + sy * 0.6;
    ctx.beginPath?.();
    ctx.moveTo?.(notchX, notchY);
    ctx.lineTo?.(notchX + sx * 5.5, notchY);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(255, 42, 133, ' + (0.68 + intensity * 0.30).toFixed(3) + ')';
    ctx.stroke?.();

    // Micro-reticle crosshair outside the 45-deg chamfer
    var rx = ox - sx * 3.8;
    var ry = oy - sy * 3.8;
    ctx.beginPath?.();
    ctx.moveTo?.(rx - sx * 2.2, ry);
    ctx.lineTo?.(rx + sx * 2.2, ry);
    ctx.moveTo?.(rx, ry - sy * 2.2);
    ctx.lineTo?.(rx, ry + sy * 2.2);
    ctx.lineWidth = 1.05;
    ctx.strokeStyle = 'rgba(255, 42, 133, ' + (0.62 + intensity * 0.34).toFixed(3) + ')';
    ctx.stroke?.();

    // Secondary vertical flank calibration tick
    ctx.beginPath?.();
    ctx.moveTo?.(ox + sx * 0.8, oy + sy * (armV + 3.5));
    ctx.lineTo?.(ox + sx * 0.8, oy + sy * (armV + 7.5));
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = 'rgba(' + secondaryRgb + ', ' + (0.48 + intensity * 0.36).toFixed(3) + ')';
    ctx.stroke?.();

    ctx.restore?.();
  }

  // Pre-render 2x High-DPI transparent PNG corner ornaments for user bubbles & changed-files cards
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

      drawCornerBracket(c, cfg.cornerX, cfg.cornerY, cfg.sx, cfg.sy, {
        armH: cfg.armH,
        armV: cfg.armV,
        out: cfg.out,
        thick: cfg.thick,
        chamfer: cfg.chamfer,
        primary: cfg.primary,
        intensity: 0.72,
      });

      // Tiny HUD telemetry dash segments extending cleanly along horizontal rail
      var sx = cfg.sx;
      var sy = cfg.sy;
      var dashStartX = cfg.cornerX + sx * (cfg.armH + 8);
      var dashY = cfg.cornerY - sy * (cfg.out - 0.5);
      c.lineWidth = 1.1;
      for (var i = 0; i < 3; i += 1) {
        var dx = dashStartX + sx * (i * 5.5);
        if (dx < 3 || dx > cfg.w - 3) break;
        c.beginPath?.();
        c.moveTo?.(dx, dashY);
        c.lineTo?.(dx + sx * 3.0, dashY);
        c.strokeStyle =
          i === 0
            ? 'rgba(0, 240, 255, 0.72)'
            : i === 1
              ? 'rgba(252, 238, 10, 0.72)'
              : 'rgba(255, 42, 133, 0.70)';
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

  function buildChatOrnamentDataUris(doc) {
    if (!doc || !isFn(doc.createElement)) return null;
    // User Bubble Top-Left (84x42 @ 2x, protrudes 8px outside top/left corner)
    var bubbleTl = renderCornerOrnamentDataUri(doc, {
      w: 84,
      h: 42,
      cornerX: 8,
      cornerY: 8,
      sx: 1,
      sy: 1,
      armH: 34,
      armV: 21,
      out: 2.2,
      thick: 2.2,
      chamfer: 8.0,
      primary: 'yellow',
    });

    // User Bubble Bottom-Right (84x42 @ 2x, protrudes 8px outside bottom/right corner)
    var bubbleBr = renderCornerOrnamentDataUri(doc, {
      w: 84,
      h: 42,
      cornerX: 76,
      cornerY: 34,
      sx: -1,
      sy: -1,
      armH: 34,
      armV: 21,
      out: 2.2,
      thick: 2.2,
      chamfer: 8.0,
      primary: 'cyan',
    });

    // Changed-Files Card Top-Left (68x36 @ 2x, protrudes 6px outside top/left corner)
    var cardTl = renderCornerOrnamentDataUri(doc, {
      w: 68,
      h: 36,
      cornerX: 6,
      cornerY: 6,
      sx: 1,
      sy: 1,
      armH: 26,
      armV: 17,
      out: 1.8,
      thick: 1.9,
      chamfer: 6.5,
      primary: 'yellow',
    });

    // Changed-Files Card Bottom-Right (68x36 @ 2x, protrudes 6px outside bottom/right corner)
    var cardBr = renderCornerOrnamentDataUri(doc, {
      w: 68,
      h: 36,
      cornerX: 62,
      cornerY: 30,
      sx: -1,
      sy: -1,
      armH: 26,
      armV: 17,
      out: 1.8,
      thick: 1.9,
      chamfer: 6.5,
      primary: 'cyan',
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
          chatOrnamentsReady: false,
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
    var hudState = 'idle';

    var rootEl = null;
    var canvasEl = null;
    var ctx = null;
    var anchorEl = null;
    var ro = null;

    var layoutRaf = 0;
    var animRaf = 0;
    var lastRectSig = '';
    var lastFrameAt = 0;
    var animTime = 0;
    var curRect = { left: 0, top: 0, width: 0, height: 0 };
    var curVisible = false;
    var chatOrnamentsReady = false;
    var chatOrnamentSprites = buildChatOrnamentDataUris(doc);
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

    function drawCanvasFrame() {
      if (!ctx || !canvasEl || !curVisible) return;
      var boxW = curRect.width + PAD_X * 2;
      var boxH = curRect.height + PAD_TOP + PAD_BOTTOM;
      if (boxW <= 0 || boxH <= 0 || canvasEl.width <= 0 || canvasEl.height <= 0) return;

      var dpr = clamp(Number(win?.devicePixelRatio || 1) || 1, 1, 2);
      var isStream = hudState === 'streaming';
      var isFocus = hudState === 'focus';
      var tSec = animTime * 0.001;
      var intensity = isStream ? 1.0 : isFocus ? 0.86 : 0.42;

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
        // PASS 1 (UNDER-COMPOSER LAYER): strictly inside SAFE_INSET, excluded from
        // composer interior via evenodd clip (zero white fog, zero border bleed)
        // =========================================================================
        ctx.save?.();
        ctx.beginPath?.();
        ctx.rect?.(SAFE_INSET, SAFE_INSET, boxW - SAFE_INSET * 2, boxH - SAFE_INSET * 2);
        traceRoundedRect(ctx, fx - 1, fy - 1, fw + 2, fh + 2, 13.5);
        if (isFn(ctx.clip)) {
          ctx.clip('evenodd');
        }

        // Brushed dark gunmetal outer chassis bezel + side telemetry mounting rails
        ctx.beginPath?.();
        traceRoundedRect(ctx, fx - 2.6, fy - 2.6, fw + 5.2, fh + 5.2, 14.5);
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = 'rgba(13, 10, 23, 0.92)';
        ctx.stroke?.();

        ctx.beginPath?.();
        traceRoundedRect(ctx, fx - 3.6, fy - 3.6, fw + 7.2, fh + 7.2, 15.0);
        ctx.lineWidth = 0.85;
        ctx.strokeStyle = isStream
          ? 'rgba(0, 240, 255, 0.46)'
          : isFocus
            ? 'rgba(252, 238, 10, 0.34)'
            : 'rgba(0, 240, 255, 0.22)';
        ctx.stroke?.();

        // Compact exterior side telemetry rails (left & right flanks, clear of composer)
        var flankTop = fy + 24;
        var flankBot = fy + fh - 24;
        if (flankBot > flankTop + 8) {
          ctx.lineWidth = 1.4;
          ctx.strokeStyle = 'rgba(0, 240, 255, ' + (0.24 + intensity * 0.28).toFixed(3) + ')';
          ctx.beginPath?.();
          ctx.moveTo?.(fx - 5.5, flankTop);
          ctx.lineTo?.(fx - 5.5, flankBot);
          ctx.stroke?.();

          ctx.strokeStyle = 'rgba(252, 238, 10, ' + (0.24 + intensity * 0.28).toFixed(3) + ')';
          ctx.beginPath?.();
          ctx.moveTo?.(fx + fw + 5.5, flankTop);
          ctx.lineTo?.(fx + fw + 5.5, flankBot);
          ctx.stroke?.();
        }
        ctx.restore?.();

        // =========================================================================
        // PASS 2 (OVER-RIM PRECISION TACTICAL CHASSIS): clipped strictly inside
        // SAFE_INSET and outside center typing interior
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

        // 1. Living outer rail pulse & calibration ticks
        var breath = 0.5 + 0.5 * Math.sin(tSec * (isStream ? 5.2 : 2.1));
        var notchHalfW = 26;
        var topRailY = fy - 1.5;
        var botRailY = fy + fh + 1.5;

        // Top & bottom thin calibration rails (leaving 50% X notch cleanly framed)
        ctx.lineWidth = 1.0;
        ctx.strokeStyle = 'rgba(0, 240, 255, ' + (0.26 + breath * 0.14 + (isFocus ? 0.18 : 0)).toFixed(3) + ')';
        ctx.beginPath?.();
        ctx.moveTo?.(fx + 38, topRailY);
        ctx.lineTo?.(midX - notchHalfW - 4, topRailY);
        ctx.moveTo?.(midX + notchHalfW + 4, topRailY);
        ctx.lineTo?.(fx + fw - 38, topRailY);
        ctx.stroke?.();

        ctx.strokeStyle = 'rgba(252, 238, 10, ' + (0.24 + breath * 0.14 + (isFocus ? 0.18 : 0)).toFixed(3) + ')';
        ctx.beginPath?.();
        ctx.moveTo?.(fx + 38, botRailY);
        ctx.lineTo?.(fx + fw - 38, botRailY);
        ctx.stroke?.();

        // Subtle idle/focus rail scan glint OR SANDEVISTAN OVERDRIVE chromatic wave pulses along outer chassis edges
        if (isStream) {
          var wavePos = (tSec * 0.72) % 1;
          var segSpan = Math.max(46, fw * 0.22);
          var sweepX = fx + 12 + wavePos * Math.max(20, fw - 24);
          var xA = clamp(sweepX - segSpan * 0.5, fx + 8, fx + fw - 8);
          var xB = clamp(sweepX + segSpan * 0.5, fx + 8, fx + fw - 8);
          if (xB > xA + 4 && isFn(ctx.createLinearGradient)) {
            var tg = ctx.createLinearGradient(xA, topRailY, xB, topRailY);
            tg.addColorStop(0, 'rgba(255, 42, 133, 0)');
            tg.addColorStop(0.28, 'rgba(255, 42, 133, 0.92)');
            tg.addColorStop(0.54, 'rgba(0, 240, 255, 0.96)');
            tg.addColorStop(0.78, 'rgba(252, 238, 10, 0.96)');
            tg.addColorStop(1, 'rgba(252, 238, 10, 0)');
            ctx.lineWidth = 2.2;
            ctx.strokeStyle = tg;
            ctx.beginPath?.();
            ctx.moveTo?.(xA, topRailY);
            ctx.lineTo?.(xB, topRailY);
            ctx.stroke?.();
          }

          var botPos = 1 - ((tSec * 0.72 + 0.5) % 1);
          var botSweepX = fx + 12 + botPos * Math.max(20, fw - 24);
          var bxA = clamp(botSweepX - segSpan * 0.5, fx + 8, fx + fw - 8);
          var bxB = clamp(botSweepX + segSpan * 0.5, fx + 8, fx + fw - 8);
          if (bxB > bxA + 4 && isFn(ctx.createLinearGradient)) {
            var bg = ctx.createLinearGradient(bxA, botRailY, bxB, botRailY);
            bg.addColorStop(0, 'rgba(252, 238, 10, 0)');
            bg.addColorStop(0.28, 'rgba(252, 238, 10, 0.94)');
            bg.addColorStop(0.55, 'rgba(0, 240, 255, 0.96)');
            bg.addColorStop(0.80, 'rgba(255, 42, 133, 0.90)');
            bg.addColorStop(1, 'rgba(255, 42, 133, 0)');
            ctx.lineWidth = 2.2;
            ctx.strokeStyle = bg;
            ctx.beginPath?.();
            ctx.moveTo?.(bxA, botRailY);
            ctx.lineTo?.(bxB, botRailY);
            ctx.stroke?.();
          }
        } else {
          // Gentle rail scan glint + subtle breathing calibration ticks
          var glintX = fx + 44 + ((tSec * 0.16) % 1) * Math.max(20, fw - 88);
          var tickCount = 6;
          for (var ti = 0; ti < tickCount; ti += 1) {
            var tx = lerp(fx + 52, fx + fw - 52, ti / (tickCount - 1));
            if (Math.abs(tx - midX) < notchHalfW + 8) continue;
            var nearGlint = Math.max(0, 1 - Math.abs(tx - glintX) / 48);
            var ta = 0.24 + 0.16 * breath + nearGlint * 0.42 + (isFocus ? 0.20 : 0);
            ctx.beginPath?.();
            ctx.moveTo?.(tx, topRailY - 2.2);
            ctx.lineTo?.(tx, topRailY + 0.4);
            ctx.lineWidth = 1.05;
            ctx.strokeStyle = ti % 2 === 0
              ? 'rgba(0, 240, 255, ' + clamp(ta, 0, 0.95).toFixed(3) + ')'
              : 'rgba(252, 238, 10, ' + clamp(ta, 0, 0.95).toFixed(3) + ')';
            ctx.stroke?.();
          }
        }

        // 2. Compact low-profile top-center cybernetic HUD notch (50% X) with micro LED telemetry bar
        // Stays tightly centered within +/-26px of midX so all 4 Edgerunners mascots flank cleanly with zero overlap
        var notchTop = fy - 6.0;
        var notchBot = fy + 1.6;
        ctx.beginPath?.();
        ctx.moveTo?.(midX - notchHalfW, notchBot);
        ctx.lineTo?.(midX - notchHalfW + 5, notchTop);
        ctx.lineTo?.(midX + notchHalfW - 5, notchTop);
        ctx.lineTo?.(midX + notchHalfW, notchBot);
        ctx.closePath?.();
        ctx.fillStyle = '#0D0A17';
        ctx.fill?.();
        ctx.lineWidth = 1.1;
        ctx.strokeStyle = isStream
          ? 'rgba(255, 42, 133, 0.88)'
          : isFocus
            ? 'rgba(252, 238, 10, 0.82)'
            : 'rgba(0, 240, 255, 0.56)';
        ctx.stroke?.();

        // Micro 3-LED telemetry bar inside top-center HUD notch (Yellow / Cyan / Magenta)
        var ledColors = [
          [252, 238, 10],
          [0, 240, 255],
          [255, 42, 133],
        ];
        var activeLed = isStream ? Math.floor(tSec * 7.5) % 3 : -1;
        for (var li = 0; li < 3; li += 1) {
          var lx = midX - 11 + li * 8;
          var ly = notchTop + 2.6;
          var lAlpha = isStream
            ? (li === activeLed ? 0.98 : 0.58)
            : isFocus
              ? 0.86
              : 0.42 + 0.22 * breath;
          ctx.fillStyle =
            'rgba(' + ledColors[li][0] + ', ' + ledColors[li][1] + ', ' + ledColors[li][2] + ', ' + lAlpha.toFixed(3) + ')';
          ctx.beginPath?.();
          ctx.moveTo?.(lx, ly);
          ctx.lineTo?.(lx + 6, ly);
          ctx.lineTo?.(lx + 5.2, ly + 2.2);
          ctx.lineTo?.(lx - 0.8, ly + 2.2);
          ctx.closePath?.();
          ctx.fill?.();
        }

        // 3. Four 45-degree chamfered Militech/Edgerunners armored corner brackets
        // Blaze Yellow (#FCEE0A) on TL & BR; Electric Cyan (#00F0FF) on TR & BL; Neon Magenta micro-reticles
        var bracketCfg = {
          armH: 30,
          armV: 19,
          out: 2.2,
          thick: 2.0,
          chamfer: 8.2,
          intensity: intensity,
        };
        drawCornerBracket(ctx, fx, fy, 1, 1, { ...bracketCfg, primary: 'yellow' });
        drawCornerBracket(ctx, fx + fw, fy, -1, 1, { ...bracketCfg, primary: 'cyan' });
        drawCornerBracket(ctx, fx, fy + fh, 1, -1, { ...bracketCfg, primary: 'cyan' });
        drawCornerBracket(ctx, fx + fw, fy + fh, -1, -1, { ...bracketCfg, primary: 'yellow' });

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
      var nextState = streaming ? 'streaming' : focused ? 'focus' : 'idle';
      if (nextState !== hudState) {
        hudState = nextState;
      }
      setAttrIfChanged(rootEl, 'data-hud-state', hudState);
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
        state: hudState,
        streaming: streaming,
        bracketCount: curVisible ? BRACKET_COUNT : 0,
        hudMode: HUD_MODE,
        chatOrnamentsReady: chatOrnamentsReady,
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
    HUD_ID: HUD_ID,
    HUD_MODE: HUD_MODE,
    PAD_X: PAD_X,
    PAD_TOP: PAD_TOP,
    PAD_BOTTOM: PAD_BOTTOM,
    SAFE_MARGIN: SAFE_MARGIN,
    BRACKET_COUNT: BRACKET_COUNT,
    CHAT_ORNAMENT_PROPS: CHAT_ORNAMENT_PROPS,
    buildChatOrnamentDataUris: buildChatOrnamentDataUris,
    clearChatOrnamentVars: clearChatOrnamentVars,
    createCyberpunkHudController: createCyberpunkHudController,
  });
});
