/*
 * Orca Prism Suite — Flagship Warhammer 40K · Chaos Daemons Warp-Rift Click VFX Engine
 * On-demand High-DPI Canvas 2D physical particle, 8-pointed Chaos Star starburst,
 * and crackling Warp-Lightning arc renderer.
 * Mounted ONLY when activeTheme.clickEffect === "chaos-warp-rift".
 * Zero idle CPU: starts requestAnimationFrame strictly on click burst and
 * clears canvas / cancels rAF immediately once all active bursts complete.
 * Licensed under GPL-3.0-only (see LICENSE and NOTICE).
 */
(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module && typeof module.exports === 'object') {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.__orcaPrismChaosClickFx = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (G) {
  'use strict';

  var CANVAS_ID = 'orca-prism-chaos-click-canvas';
  var RENDER_MODE = 'canvas-physics';
  var MAX_CONCURRENT_BURSTS = 6;
  var MAX_TOTAL_PARTICLES = 240;

  function isFn(v) {
    return typeof v === 'function';
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeOutCubic(t) {
    var x = clamp(t, 0, 1);
    var inv = 1 - x;
    return 1 - inv * inv * inv;
  }

  function nowMs() {
    return typeof performance !== 'undefined' && isFn(performance.now) ? performance.now() : Date.now();
  }

  function safe(fn) {
    try {
      return fn();
    } catch {
      return undefined;
    }
  }

  function parseColorToRgbTriplet(val, fallback) {
    if (typeof val !== 'string' || !val.trim()) return fallback;
    var s = val.trim();
    if (/^\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}$/.test(s)) return s.replace(/\s+/g, ' ');
    if (s[0] === '#') {
      var h = s.slice(1);
      if (/^[0-9a-f]{3}$/i.test(h)) {
        return parseInt(h[0] + h[0], 16) + ', ' + parseInt(h[1] + h[1], 16) + ', ' + parseInt(h[2] + h[2], 16);
      }
      if (/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(h)) {
        return parseInt(h.slice(0, 2), 16) + ', ' + parseInt(h.slice(2, 4), 16) + ', ' + parseInt(h.slice(4, 6), 16);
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

  function resolveClickPalette(raw) {
    var cp = raw && typeof raw === 'object' ? raw : {};
    var arr = Array.isArray(cp.colors) ? cp.colors : [];
    var sigilRaw = typeof cp.sigil === 'string' && cp.sigil.trim()
      ? cp.sigil.trim()
      : typeof cp.emblem === 'string' && cp.emblem.trim()
        ? cp.emblem.trim()
        : 'chaos-star';
    var sigil = sigilRaw === '8-pointed-star' ? 'chaos-star' : sigilRaw;
    var primary = parseColorToRgbTriplet(cp.primary || cp.ray || arr[0], '230, 179, 92');
    var secondary = parseColorToRgbTriplet(cp.secondary || cp.arc || arr[1], '232, 121, 249');
    var tertiary = parseColorToRgbTriplet(cp.tertiary || cp.spark || arr[2], '220, 38, 38');
    var ash = parseColorToRgbTriplet(cp.ash, '74, 21, 75');
    var core = parseColorToRgbTriplet(cp.core, '255, 232, 255');
    var tip = parseColorToRgbTriplet(cp.rayTip || cp.primary || arr[0], '246, 215, 148');
    var colors = arr
      .map(function (c) { return parseColorToRgbTriplet(c, null); })
      .filter(Boolean);
    return {
      sigil: sigil,
      primary: primary,
      secondary: secondary,
      tertiary: tertiary,
      ash: ash,
      core: core,
      tip: tip,
      colors: colors,
    };
  }

  function createChaosClickFxController(options) {
    var opts = options || {};
    var doc = opts.doc || (typeof document !== 'undefined' ? document : null);
    var win = opts.win || (typeof window !== 'undefined' ? window : G);
    var isMotionReduced = isFn(opts.isMotionReduced)
      ? opts.isMotionReduced
      : function () { return Boolean(opts.reducedMotion); };
    var isDestroyed = isFn(opts.isDestroyed)
      ? opts.isDestroyed
      : function () { return false; };
    var runGuardedMut = isFn(opts.runGuardedMut)
      ? opts.runGuardedMut
      : function (fn) { return fn(); };
    var onBurstSpawn = isFn(opts.onBurstSpawn) ? opts.onBurstSpawn : null;
    var onStateChange = isFn(opts.onStateChange) ? opts.onStateChange : null;

    var disposed = false;
    var canvas = null;
    var ctx = null;
    var viewportW = 1280;
    var viewportH = 800;
    var dpr = 1;
    var rafPending = false;
    var rafId = 0;
    var lastFrameAt = 0;
    var clickSeq = 0;
    var totalClicks = 0;
    var lastBurstParticles = 0;
    var bursts = [];
    var rawClickPalette = opts.clickPalette && typeof opts.clickPalette === 'object' ? opts.clickPalette : null;
    var palette = resolveClickPalette(rawClickPalette);

    function syncCanvasBacking() {
      if (!canvas || !doc) return;
      var rawW = Number(win?.innerWidth) || Number(doc.documentElement?.clientWidth) || 1280;
      var rawH = Number(win?.innerHeight) || Number(doc.documentElement?.clientHeight) || 800;
      viewportW = Math.max(1, Math.round(rawW));
      viewportH = Math.max(1, Math.round(rawH));
      dpr = clamp(Number(win?.devicePixelRatio) || 1, 1, 2.5);

      var backingW = Math.max(1, Math.round(viewportW * dpr));
      var backingH = Math.max(1, Math.round(viewportH * dpr));
      if (canvas.width !== backingW) canvas.width = backingW;
      if (canvas.height !== backingH) canvas.height = backingH;
      if (canvas.style) {
        canvas.style.width = viewportW + 'px';
        canvas.style.height = viewportH + 'px';
      }
      if (ctx && isFn(ctx.setTransform)) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    }

    function mountCanvas() {
      if (!doc || !isFn(doc.createElement)) return;
      var existing = isFn(doc.getElementById) ? doc.getElementById(CANVAS_ID) : null;
      if (existing) existing.remove?.();

      runGuardedMut(function () {
        canvas = doc.createElement('canvas');
        canvas.id = CANVAS_ID;
        canvas.setAttribute('data-orca-prism-owned', '1');
        canvas.setAttribute('aria-hidden', 'true');
        if (canvas.style) {
          canvas.style.position = 'fixed';
          canvas.style.left = '0';
          canvas.style.top = '0';
          canvas.style.inset = '0';
          canvas.style.pointerEvents = 'none';
          canvas.style.zIndex = '2147483640';
          canvas.style.display = 'block';
        }
        ctx = isFn(canvas.getContext) ? canvas.getContext('2d') : null;
        syncCanvasBacking();
        (doc.body || doc.documentElement)?.appendChild?.(canvas);
      });
    }

    function cancelLoop() {
      if (rafPending && isFn(win?.cancelAnimationFrame)) {
        safe(function () { win.cancelAnimationFrame(rafId); });
      }
      rafPending = false;
      rafId = 0;
      lastFrameAt = 0;
    }

    function scheduleLoop() {
      if (disposed || isDestroyed() || rafPending) return;
      if (!isFn(win?.requestAnimationFrame)) return;
      rafPending = true;
      rafId = win.requestAnimationFrame(tick);
    }

    function countBurstParticles(burst) {
      if (!burst) return 0;
      return (burst.sparks?.length || 0) + (burst.arcs?.length || 0) + (burst.starPoints || 0);
    }

    function totalActiveParticles() {
      var total = 0;
      for (var i = 0; i < bursts.length; i += 1) {
        total += countBurstParticles(bursts[i]);
      }
      return total;
    }

    function enforceCaps(incomingCount) {
      while (bursts.length >= MAX_CONCURRENT_BURSTS) {
        bursts.shift();
      }
      while (bursts.length > 0 && totalActiveParticles() + incomingCount > MAX_TOTAL_PARTICLES) {
        var oldest = bursts[0];
        if (oldest.sparks && oldest.sparks.length > 6) {
          oldest.sparks.splice(0, Math.min(oldest.sparks.length - 4, 12));
          oldest.elapsed = Math.max(oldest.elapsed, oldest.duration * 0.65);
        } else {
          bursts.shift();
        }
      }
    }

    function createReducedMotionBurst(x, y, now) {
      return {
        x: x,
        y: y,
        startTime: now,
        elapsed: 0,
        duration: 300,
        reduced: true,
        starRot: 0,
        starStartR: 8,
        starEndR: 18,
        starLife: 290,
        starPoints: 8,
        arcs: [],
        sparks: [],
      };
    }

    function createPhysicalBurst(x, y, now) {
      clickSeq += 1;
      var duration = 600 + Math.random() * 50;
      var starRot = (clickSeq % 2 === 0 ? 0.08 : -0.08) + (Math.random() - 0.5) * 0.14;

      // 2-3 jagged crackling Warp-Lightning arcs snapping radially outward
      var arcCount = palette.colors && palette.colors.length >= 4 ? 4 : 2 + (clickSeq % 2);
      var arcs = [];
      var baseArcAng = Math.random() * Math.PI * 2;
      var arcPal = palette.colors && palette.colors.length >= 4
        ? palette.colors
        : [palette.secondary, palette.tertiary, palette.primary];
      for (var a = 0; a < arcCount; a += 1) {
        var ang = baseArcAng + (a / arcCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.48;
        var reach = 28 + Math.random() * 18;
        var segs = 5;
        var pts = [{ x: 0, y: 0 }];
        var ux = Math.cos(ang);
        var uy = Math.sin(ang);
        var px = -uy;
        var py = ux;
        for (var s = 1; s < segs; s += 1) {
          var u = s / segs;
          var jit = (Math.random() - 0.5) * 11.5 * Math.sin(u * Math.PI);
          pts.push({
            x: ux * reach * u + px * jit,
            y: uy * reach * u + py * jit,
          });
        }
        pts.push({ x: ux * reach, y: uy * reach });
        arcs.push({
          pts: pts,
          rgb: arcPal[a % arcPal.length],
          life: 210 + Math.random() * 70,
          delay: a * 18,
        });
      }

      // 20-24 ballistic molten Chaos-brass sparks & dark warp-ash embers
      var sparks = [];
      var sparkCount = 20 + (clickSeq % 5);
      var hasFourGods = Boolean(palette.colors && palette.colors.length >= 4);
      for (var i = 0; i < sparkCount; i += 1) {
        var sAng = (i / sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.36;
        var isAsh = i % 5 === 4;
        var isMagenta = i % 4 === 1;
        var isCrimson = i % 4 === 2;
        var spd = isAsh ? 1.2 + Math.random() * 2.1 : 2.3 + Math.random() * 4.4;
        var startR = 3 + Math.random() * 5;
        var sparkRgb = isAsh
          ? palette.ash
          : hasFourGods
            ? (i % 5 === 0 ? palette.primary : palette.colors[i % palette.colors.length])
            : (isMagenta ? palette.secondary : isCrimson ? palette.tertiary : palette.primary);
        sparks.push({
          x: x + Math.cos(sAng) * startR,
          y: y + Math.sin(sAng) * startR,
          vx: Math.cos(sAng) * spd,
          vy: Math.sin(sAng) * spd - (isAsh ? 0.35 : 0.15),
          drag: isAsh ? 0.915 : 0.885 - Math.random() * 0.02,
          gravity: isAsh ? -0.025 : 0.045,
          r: isAsh ? 1.5 + Math.random() * 1.2 : 1.0 + Math.random() * 1.15,
          streak: !isAsh,
          rgb: sparkRgb,
          life: isAsh ? 440 + Math.random() * 180 : 350 + Math.random() * 210,
        });
      }

      return {
        x: x,
        y: y,
        startTime: now,
        elapsed: 0,
        duration: duration,
        reduced: false,
        starRot: starRot,
        starStartR: 6,
        starEndR: 25 + Math.random() * 5,
        starLife: 320,
        starPoints: 8,
        arcs: arcs,
        sparks: sparks,
      };
    }

    function drawChaosStarBurst(burst, t) {
      if (!ctx || t > burst.starLife) return;
      var u = clamp(t / burst.starLife, 0, 1);
      var e = easeOutCubic(u);
      var alpha = u < 0.14 ? u / 0.14 : Math.pow(1 - (u - 0.14) / 0.86, 1.55);
      if (alpha <= 0.01) return;

      var outerR = lerp(burst.starStartR, burst.starEndR, e);
      var innerRingR = outerR * 0.38;

      ctx.save();
      ctx.translate(burst.x, burst.y);
      ctx.rotate(burst.starRot + e * 0.12);

      // Warp core bloom
      if (isFn(ctx.createRadialGradient)) {
        var cg = ctx.createRadialGradient(0, 0, 0, 0, 0, outerR * 0.88);
        cg.addColorStop(0, 'rgba(' + palette.core + ', ' + (alpha * 0.88).toFixed(3) + ')');
        cg.addColorStop(0.32, 'rgba(' + palette.secondary + ', ' + (alpha * 0.62).toFixed(3) + ')');
        cg.addColorStop(0.72, 'rgba(' + palette.tertiary + ', ' + (alpha * 0.28).toFixed(3) + ')');
        cg.addColorStop(1, 'rgba(11, 7, 12, 0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(0, 0, outerR * 0.88, 0, Math.PI * 2);
        ctx.fill();
      }

      // Faction signature burst geometry
      if (palette.sigil === 'khorne') {
        // Molten crimson-brass horned Mark of Khorne & heavy cleave cross-arcs
        var ks = outerR / 15;
        ctx.beginPath();
        ctx.moveTo(-11 * ks, -9 * ks);
        ctx.lineTo(-7.5 * ks, -11 * ks);
        ctx.lineTo(-4.2 * ks, -5 * ks);
        ctx.lineTo(4.2 * ks, -5 * ks);
        ctx.lineTo(7.5 * ks, -11 * ks);
        ctx.lineTo(11 * ks, -9 * ks);
        ctx.lineTo(6.5 * ks, -1.5 * ks);
        ctx.lineTo(9.5 * ks, 2.5 * ks);
        ctx.lineTo(4.5 * ks, 4 * ks);
        ctx.lineTo(5.8 * ks, 9.5 * ks);
        ctx.lineTo(0, 11.5 * ks);
        ctx.lineTo(-5.8 * ks, 9.5 * ks);
        ctx.lineTo(-4.5 * ks, 4 * ks);
        ctx.lineTo(-9.5 * ks, 2.5 * ks);
        ctx.lineTo(-6.5 * ks, -1.5 * ks);
        ctx.closePath();
        ctx.lineWidth = 1.65;
        ctx.strokeStyle = 'rgba(' + palette.primary + ', ' + (alpha * 0.95).toFixed(3) + ')';
        ctx.stroke();

        // Diagonal crimson axe cleave shockwave
        ctx.beginPath();
        ctx.arc(0, 0, outerR * 0.95, -0.75, 0.75);
        ctx.strokeStyle = 'rgba(' + palette.tertiary + ', ' + (alpha * 0.85).toFixed(3) + ')';
        ctx.lineWidth = 1.9;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, outerR * 0.95, Math.PI - 0.75, Math.PI + 0.75);
        ctx.stroke();
      } else if (palette.sigil === 'nurgle') {
        // Verdigris-bronze interlocking tri-ring trefoil + spore ring burst
        var nr = outerR * 0.34;
        var nOff = outerR * 0.38;
        var nCenters = [
          { x: 0, y: -nOff * 0.95 },
          { x: -nOff * 0.88, y: nOff * 0.65 },
          { x: nOff * 0.88, y: nOff * 0.65 },
        ];
        for (var ni = 0; ni < 3; ni += 1) {
          ctx.beginPath();
          ctx.arc(nCenters[ni].x, nCenters[ni].y, nr, 0, Math.PI * 2);
          ctx.lineWidth = 1.75;
          ctx.strokeStyle = 'rgba(' + palette.primary + ', ' + (alpha * 0.92).toFixed(3) + ')';
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(nCenters[ni].x, nCenters[ni].y, nr * 0.36, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(' + palette.secondary + ', ' + (alpha * 0.82).toFixed(3) + ')';
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(0, 0, outerR * 0.92, 0, Math.PI * 2);
        ctx.lineWidth = 1.05;
        ctx.setLineDash([3.5, 3.5]);
        ctx.strokeStyle = 'rgba(' + palette.tertiary + ', ' + (alpha * 0.72).toFixed(3) + ')';
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (palette.sigil === 'tzeentch') {
        // Geometric cyan-gold arcane eye, diamond rune & crescent
        var ts = outerR / 15;
        ctx.beginPath();
        ctx.moveTo(0, -13 * ts);
        ctx.lineTo(11 * ts, 0);
        ctx.lineTo(0, 13 * ts);
        ctx.lineTo(-11 * ts, 0);
        ctx.closePath();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = 'rgba(' + palette.primary + ', ' + (alpha * 0.92).toFixed(3) + ')';
        ctx.stroke();

        // Eye slit & almond frame
        ctx.beginPath();
        ctx.moveTo(-9 * ts, 0);
        ctx.quadraticCurveTo(0, -6.5 * ts, 9 * ts, 0);
        ctx.quadraticCurveTo(0, 6.5 * ts, -9 * ts, 0);
        ctx.closePath();
        ctx.lineWidth = 1.45;
        ctx.strokeStyle = 'rgba(' + palette.secondary + ', ' + (alpha * 0.95).toFixed(3) + ')';
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(0, -4.5 * ts);
        ctx.lineTo(1.3 * ts, 0);
        ctx.lineTo(0, 4.5 * ts);
        ctx.lineTo(-1.3 * ts, 0);
        ctx.closePath();
        ctx.fillStyle = 'rgba(' + palette.core + ', ' + (alpha * 0.95).toFixed(3) + ')';
        ctx.fill();
      } else if (palette.sigil === 'slaanesh') {
        // Opalescent amethyst-rose crescent-and-spear + razor silver arcs
        var ss = outerR / 15;
        ctx.beginPath();
        ctx.moveTo(0, -14 * ss);
        ctx.lineTo(0, 13 * ss);
        ctx.moveTo(-6 * ss, 7 * ss);
        ctx.lineTo(6 * ss, 7 * ss);
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = 'rgba(' + palette.primary + ', ' + (alpha * 0.95).toFixed(3) + ')';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, -5.5 * ss, 3.6 * ss, 0, Math.PI * 2);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(-12.5 * ss, -4 * ss);
        ctx.quadraticCurveTo(0, 7 * ss, 12.5 * ss, -4 * ss);
        ctx.lineWidth = 1.85;
        ctx.strokeStyle = 'rgba(' + palette.secondary + ', ' + (alpha * 0.95).toFixed(3) + ')';
        ctx.stroke();
      } else if (palette.sigil === 'aquila') {
        // Heroic Auramite Gold & Ultramarine Azure Aquila + Bolter Starburst
        var aq = outerR / 16;
        for (var side = -1; side <= 1; side += 2) {
          ctx.beginPath();
          ctx.moveTo(side * 2.2 * aq, -1.5 * aq);
          ctx.lineTo(side * 15.5 * aq, -5.8 * aq);
          ctx.lineTo(side * 13.0 * aq, 0.5 * aq);
          ctx.lineTo(side * 10.5 * aq, 3.5 * aq);
          ctx.lineTo(side * 3.5 * aq, 3.2 * aq);
          ctx.closePath();
          ctx.fillStyle = 'rgba(' + palette.primary + ', ' + (alpha * 0.78).toFixed(3) + ')';
          ctx.fill();
          ctx.lineWidth = 1.15;
          ctx.strokeStyle = 'rgba(' + palette.tip + ', ' + (alpha * 0.96).toFixed(3) + ')';
          ctx.stroke();
        }
        // Central heroic 4-point bolter starburst
        for (var bk = 0; bk < 4; bk += 1) {
          var bang = (bk * Math.PI) / 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(bang) * outerR * 0.92, Math.sin(bang) * outerR * 0.92);
          ctx.lineWidth = 1.45;
          ctx.strokeStyle = 'rgba(' + palette.secondary + ', ' + (alpha * 0.92).toFixed(3) + ')';
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(0, 0, innerRingR * 0.85, 0, Math.PI * 2);
        ctx.lineWidth = 1.35;
        ctx.strokeStyle = 'rgba(' + palette.primary + ', ' + (alpha * 0.94).toFixed(3) + ')';
        ctx.stroke();
      } else {
        // Razor-etched 8-pointed Chaos Star rays + barbed arrow heads (alternating Four-Gods rays when 4+ palette.colors provided!)
        var rayPal = palette.colors && palette.colors.length >= 4 ? palette.colors : null;
        for (var k = 0; k < 8; k += 1) {
          var ang = (k * Math.PI) / 4;
          var ux = Math.cos(ang);
          var uy = Math.sin(ang);
          var px = -uy;
          var py = ux;
          var isCard = k % 2 === 0;
          var rayR = isCard ? outerR : outerR * 0.78;
          var arrowLen = isCard ? 5.2 : 4.0;
          var barbW = isCard ? 2.8 : 2.1;
          var rayRgb = rayPal ? rayPal[k % 4] : palette.primary;
          var tipRgb = rayPal ? rayPal[k % 4] : palette.tip;

          var sx = ux * (innerRingR * 0.85);
          var sy = uy * (innerRingR * 0.85);
          var tx = ux * rayR;
          var ty = uy * rayR;

          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(tx - ux * 2.5, ty - uy * 2.5);
          ctx.lineWidth = isCard ? 1.65 : 1.25;
          ctx.strokeStyle = 'rgba(' + rayRgb + ', ' + (alpha * 0.96).toFixed(3) + ')';
          ctx.stroke();

          // Barbed tip
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(tx - ux * arrowLen + px * barbW, ty - uy * arrowLen + py * barbW);
          ctx.lineTo(tx - ux * (arrowLen * 0.65), ty - uy * (arrowLen * 0.65));
          ctx.lineTo(tx - ux * arrowLen - px * barbW, ty - uy * arrowLen - py * barbW);
          ctx.closePath();
          ctx.fillStyle = 'rgba(' + tipRgb + ', ' + (alpha * 0.98).toFixed(3) + ')';
          ctx.fill();
        }

        // Inner burnished gold Chaos ring
        ctx.beginPath();
        ctx.arc(0, 0, innerRingR, 0, Math.PI * 2);
        ctx.lineWidth = 1.35;
        ctx.strokeStyle = 'rgba(' + palette.primary + ', ' + (alpha * 0.94).toFixed(3) + ')';
        ctx.stroke();
      }

      ctx.restore();
    }

    function drawWarpArcs(burst, t) {
      if (!ctx || !burst.arcs || burst.arcs.length === 0) return;
      for (var i = 0; i < burst.arcs.length; i += 1) {
        var arc = burst.arcs[i];
        var lt = t - arc.delay;
        if (lt < 0 || lt > arc.life) continue;
        var u = clamp(lt / arc.life, 0, 1);
        var alpha = u < 0.12 ? u / 0.12 : Math.pow(1 - (u - 0.12) / 0.88, 1.45);
        if (alpha <= 0.02) continue;

        ctx.save();
        ctx.translate(burst.x, burst.y);
        ctx.beginPath();
        ctx.moveTo(arc.pts[0].x, arc.pts[0].y);
        for (var j = 1; j < arc.pts.length; j += 1) {
          ctx.lineTo(arc.pts[j].x, arc.pts[j].y);
        }
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = 'rgba(' + arc.rgb + ', ' + (alpha * 0.44).toFixed(3) + ')';
        ctx.stroke();

        ctx.lineWidth = 1.05;
        ctx.strokeStyle = 'rgba(' + palette.core + ', ' + (alpha * 0.94).toFixed(3) + ')';
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawSparksAndEmbers(burst, t, dtFrames) {
      if (!ctx || !burst.sparks || burst.sparks.length === 0) return;
      for (var i = 0; i < burst.sparks.length; i += 1) {
        var sp = burst.sparks[i];
        if (t > sp.life) continue;
        if (dtFrames > 0) {
          var drag = Math.pow(sp.drag, dtFrames);
          sp.vx *= drag;
          sp.vy = sp.vy * drag + sp.gravity * dtFrames;
          sp.x += sp.vx * dtFrames;
          sp.y += sp.vy * dtFrames;
        }
        var u = clamp(t / sp.life, 0, 1);
        var fade = u < 0.35 ? 1 : Math.pow(1 - (u - 0.35) / 0.65, 1.4);
        if (fade <= 0.02) continue;

        ctx.save();
        if (sp.streak) {
          var spd = Math.hypot(sp.vx, sp.vy);
          var ang = spd > 0.01 ? Math.atan2(sp.vy, sp.vx) : 0;
          var len = 2.4 + spd * 1.1;
          ctx.translate(sp.x, sp.y);
          ctx.rotate(ang);
          ctx.beginPath();
          ctx.moveTo(-len * 0.5, 0);
          ctx.lineTo(len * 0.5, 0);
          ctx.lineCap = 'round';
          ctx.lineWidth = sp.r * 1.15;
          ctx.strokeStyle = 'rgba(' + sp.rgb + ', ' + (fade * 0.92).toFixed(3) + ')';
          ctx.stroke();
        } else {
          ctx.fillStyle = 'rgba(' + sp.rgb + ', ' + (fade * 0.85).toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    function renderFrame(now, advancePhysics) {
      if (!ctx || !canvas) return;
      ctx.clearRect(0, 0, viewportW, viewportH);

      var dtFrames = 0;
      if (advancePhysics && lastFrameAt > 0) {
        dtFrames = clamp((now - lastFrameAt) / 16.6667, 0.05, 3.0);
      }
      lastFrameAt = now;

      var remaining = [];
      for (var i = 0; i < bursts.length; i += 1) {
        var b = bursts[i];
        var t = advancePhysics ? (now - b.startTime) : b.elapsed;
        b.elapsed = t;
        if (t >= b.duration) continue;

        drawWarpArcs(b, t);
        drawSparksAndEmbers(b, t, dtFrames);
        drawChaosStarBurst(b, t);

        remaining.push(b);
      }
      bursts = remaining;
    }

    function tick() {
      rafPending = false;
      rafId = 0;
      if (disposed || isDestroyed() || !ctx || !canvas || !canvas.isConnected) {
        bursts = [];
        if (ctx) ctx.clearRect(0, 0, viewportW, viewportH);
        return;
      }
      var now = nowMs();
      renderFrame(now, true);

      if (bursts.length > 0) {
        scheduleLoop();
      } else {
        lastFrameAt = 0;
        if (ctx) ctx.clearRect(0, 0, viewportW, viewportH);
        if (onStateChange) safe(onStateChange);
      }
    }

    function spawnAt(x, y) {
      if (disposed || isDestroyed() || !ctx || !canvas || !canvas.isConnected) return false;
      if (!Number.isFinite(x) || !Number.isFinite(y)) return false;

      var now = nowMs();
      var reduced = Boolean(isMotionReduced());
      var burst = reduced ? createReducedMotionBurst(x, y, now) : createPhysicalBurst(x, y, now);
      var incomingCount = countBurstParticles(burst);
      enforceCaps(incomingCount);

      bursts.push(burst);
      totalClicks += 1;
      lastBurstParticles = incomingCount;

      if (onBurstSpawn) safe(function () { onBurstSpawn(x, y, burst); });

      renderFrame(now, false);
      scheduleLoop();
      if (onStateChange) safe(onStateChange);
      return true;
    }

    function onResize() {
      if (disposed || isDestroyed()) return;
      syncCanvasBacking();
      if (bursts.length > 0) {
        renderFrame(nowMs(), false);
      }
    }

    function onPointerDown(ev) {
      if (disposed || isDestroyed() || !ev || ev.button !== 0 || doc?.hidden) return;
      if (ev.target?.closest?.('.ag-v2-mascot-actor, .orca-custom-mascot-actor, .ag-v2-mini-crab-canvas')) return;
      var x = Number(ev.clientX);
      var y = Number(ev.clientY);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      spawnAt(x, y);
    }

    mountCanvas();
    if (win && isFn(win.addEventListener)) {
      win.addEventListener('resize', onResize, { passive: true });
      win.addEventListener('pointerdown', onPointerDown, { passive: true, capture: true });
    }

    function sync(next) {
      if (disposed || isDestroyed()) return;
      if (next && typeof next === 'object' && next.clickPalette !== undefined) {
        rawClickPalette = next.clickPalette && typeof next.clickPalette === 'object' ? next.clickPalette : null;
        palette = resolveClickPalette(rawClickPalette);
      }
      syncCanvasBacking();
    }

    function getState() {
      return {
        mounted: !disposed && Boolean(canvas && canvas.isConnected),
        active: !disposed && (rafPending || bursts.length > 0),
        renderMode: RENDER_MODE,
        activeBurstCount: bursts.length,
        totalClicks: totalClicks,
        lastBurstParticles: lastBurstParticles,
        clickPalette: rawClickPalette ? { ...rawClickPalette } : null,
        paletteResolved: { ...palette },
      };
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      cancelLoop();
      bursts = [];
      if (win && isFn(win.removeEventListener)) {
        win.removeEventListener('resize', onResize);
        win.removeEventListener('pointerdown', onPointerDown, { capture: true });
      }
      if (ctx) {
        safe(function () { ctx.clearRect(0, 0, viewportW, viewportH); });
      }
      if (canvas) {
        safe(function () { canvas.remove(); });
      }
      canvas = null;
      ctx = null;
      if (G && G.__orcaChaosClickFx === ctl) {
        safe(function () { delete G.__orcaChaosClickFx; });
      }
      if (win && win !== G && win.__orcaChaosClickFx === ctl) {
        safe(function () { delete win.__orcaChaosClickFx; });
      }
      if (onStateChange) safe(onStateChange);
    }

    var ctl = {
      getState: getState,
      getDebugState: getState,
      trigger: spawnAt,
      sync: sync,
      dispose: dispose,
    };

    if (G && typeof G === 'object') {
      G.__orcaChaosClickFx = ctl;
    }
    if (win && typeof win === 'object' && win !== G) {
      win.__orcaChaosClickFx = ctl;
    }

    return ctl;
  }

  return {
    CANVAS_ID: CANVAS_ID,
    RENDER_MODE: RENDER_MODE,
    MAX_CONCURRENT_BURSTS: MAX_CONCURRENT_BURSTS,
    MAX_TOTAL_PARTICLES: MAX_TOTAL_PARTICLES,
    createChaosClickFxController: createChaosClickFxController,
  };
});
