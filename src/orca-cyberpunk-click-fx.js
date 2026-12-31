/*
 * Orca Prism Suite — Flagship Cyberpunk 2077 4-Variant Canvas 2D Physical Click VFX Engine
 * On-demand High-DPI Canvas 2D renderer supporting 4 distinct sub-theme burst signatures:
 *   1. relic-malfunction       (night-city: Relic biochip hex-lock flash + Cyber Yellow/Crimson glitch shards)
 *   2. sandevistan-afterimage  (edgerunners-1: 3-ghost offset Sandevistan afterimage rings + Trigger speed streaks)
 *   3. broadcast-glitch-shutter(edgerunners-2: Camcorder 90° shutter crosshairs + RGB chromatic scan-slices)
 *   4. blackwall-breach        (phantom-liberty: Blackwall jagged firewall shatter polygons + ruby data-cubes + FIA diamond lock)
 *
 * Mounted ONLY when activeTheme.clickEffect === "sandevistan-glitch".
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
    root.__orcaPrismCyberpunkClickFx = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (G) {
  'use strict';

  var CANVAS_ID = 'orca-prism-cyberpunk-click-canvas';
  var RENDER_MODE = 'canvas-physics';
  var MAX_CONCURRENT_BURSTS = 6;
  var MAX_TOTAL_PARTICLES = 240;

  var VARIANT_PALETTES = {
    'relic-malfunction': {
      core: '255, 245, 157',
      echoes: ['252, 238, 10', '255, 0, 60', '0, 240, 255'],
      slices: ['252, 238, 10', '255, 0, 60', '0, 240, 255'],
      shards: ['252, 238, 10', '255, 0, 60', '0, 240, 255', '255, 245, 157'],
    },
    'sandevistan-afterimage': {
      core: '224, 255, 255',
      echoes: ['252, 238, 10', '0, 240, 255', '57, 255, 20'],
      slices: ['0, 240, 255', '252, 238, 10', '57, 255, 20'],
      shards: ['252, 238, 10', '0, 240, 255', '57, 255, 20', '224, 255, 255'],
    },
    'broadcast-glitch-shutter': {
      core: '255, 208, 230',
      echoes: ['255, 31, 125', '255, 59, 48', '168, 85, 247'],
      slices: ['255, 31, 125', '168, 85, 247', '255, 59, 48'],
      shards: ['255, 31, 125', '255, 59, 48', '168, 85, 247', '255, 208, 230'],
    },
    'blackwall-breach': {
      core: '253, 230, 138',
      echoes: ['255, 23, 68', '245, 158, 11', '148, 163, 184'],
      slices: ['255, 23, 68', '245, 158, 11', '148, 163, 184'],
      shards: ['255, 23, 68', '245, 158, 11', '148, 163, 184', '253, 230, 138'],
    },
  };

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

  function resolveClickVariant(clickPalette, explicitVariant) {
    var raw =
      (typeof explicitVariant === 'string' && explicitVariant.trim()) ||
      (clickPalette && typeof clickPalette.clickVariant === 'string' && clickPalette.clickVariant.trim()) ||
      (clickPalette && typeof clickPalette.variant === 'string' && clickPalette.variant.trim()) ||
      'relic-malfunction';
    if (VARIANT_PALETTES[raw]) return raw;
    if (raw === 'edgerunners-1') return 'sandevistan-afterimage';
    if (raw === 'edgerunners-2') return 'broadcast-glitch-shutter';
    if (raw === 'phantom-liberty') return 'blackwall-breach';
    return 'relic-malfunction';
  }

  function traceHexagon(ctx, cx, cy, r) {
    ctx.beginPath();
    for (var i = 0; i < 6; i += 1) {
      var a = (i * Math.PI) / 3 - Math.PI / 6;
      var px = cx + Math.cos(a) * r;
      var py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function traceDiamond(ctx, cx, cy, r) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
  }

  function traceChamferedOctagon(ctx, cx, cy, r, cutFrac) {
    var k = r * (1 - (cutFrac || 0.36));
    ctx.beginPath();
    ctx.moveTo(cx - k, cy - r);
    ctx.lineTo(cx + k, cy - r);
    ctx.lineTo(cx + r, cy - k);
    ctx.lineTo(cx + r, cy + k);
    ctx.lineTo(cx + k, cy + r);
    ctx.lineTo(cx - k, cy + r);
    ctx.lineTo(cx - r, cy + k);
    ctx.lineTo(cx - r, cy - k);
    ctx.closePath();
  }

  function createCyberpunkClickFxController(options) {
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
    var clickPalette = opts.clickPalette && typeof opts.clickPalette === 'object' ? { ...opts.clickPalette } : null;
    var clickVariant = resolveClickVariant(clickPalette, opts.clickVariant);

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
        canvas.setAttribute('data-click-variant', clickVariant);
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
      return (burst.shards?.length || 0) + (burst.slices?.length || 0) + (burst.echoes?.length || 0);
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
        if (oldest.shards && oldest.shards.length > 6) {
          oldest.shards.splice(0, Math.min(oldest.shards.length - 4, 12));
          oldest.elapsed = Math.max(oldest.elapsed, oldest.duration * 0.65);
        } else {
          bursts.shift();
        }
      }
    }

    function createReducedMotionBurst(x, y, now) {
      var pal = VARIANT_PALETTES[clickVariant] || VARIANT_PALETTES['relic-malfunction'];
      return {
        variant: clickVariant,
        palette: pal,
        x: x,
        y: y,
        startTime: now,
        elapsed: 0,
        duration: 340,
        reduced: true,
        reticleStartR: 8,
        reticleEndR: 22,
        ringStartR: 16,
        ringEndR: 32,
        ringAngle: 0.25,
        echoes: [
          { rgb: pal.echoes[0], dx: -1.2, dy: 0, delay: 0, rot: 0 },
          { rgb: pal.echoes[1], dx: 1.2, dy: 0, delay: 0, rot: Math.PI / 4 },
        ],
        slices: [],
        shards: [],
      };
    }

    function createPhysicalBurst(x, y, now) {
      clickSeq += 1;
      var variant = clickVariant;
      var pal = VARIANT_PALETTES[variant] || VARIANT_PALETTES['relic-malfunction'];
      var duration = 610 + Math.random() * 40;
      var baseRot = (clickSeq % 2 === 0 ? 0.14 : -0.14) + (Math.random() - 0.5) * 0.16;

      var echoes;
      if (variant === 'sandevistan-afterimage') {
        // 3 ghost afterimages trailing along a speed vector (Yellow -> Cyan -> Lime)
        var driftAng = baseRot + (clickSeq % 2 === 0 ? 0.25 : -0.35);
        echoes = [
          { rgb: pal.echoes[0], dx: Math.cos(driftAng) * -8, dy: Math.sin(driftAng) * -8, delay: 0, rot: baseRot },
          { rgb: pal.echoes[1], dx: Math.cos(driftAng) * -1, dy: Math.sin(driftAng) * -1, delay: 24, rot: baseRot + 0.18 },
          { rgb: pal.echoes[2], dx: Math.cos(driftAng) * 7, dy: Math.sin(driftAng) * 7, delay: 48, rot: baseRot + 0.36 },
        ];
      } else if (variant === 'broadcast-glitch-shutter') {
        // 3 tight optical shutter echoes
        echoes = [
          { rgb: pal.echoes[0], dx: -2.0, dy: 0, delay: 0, rot: 0 },
          { rgb: pal.echoes[1], dx: 2.2, dy: 0, delay: 20, rot: 0 },
          { rgb: pal.echoes[2], dx: 0, dy: 1.5, delay: 40, rot: 0 },
        ];
      } else if (variant === 'blackwall-breach') {
        // 3 jagged Blackwall containment lock layers
        echoes = [
          { rgb: pal.echoes[0], dx: -2.4, dy: -1.6, delay: 0, rot: baseRot },
          { rgb: pal.echoes[1], dx: 0, dy: 0, delay: 22, rot: baseRot + Math.PI / 4 },
          { rgb: pal.echoes[2], dx: 2.4, dy: 1.6, delay: 44, rot: baseRot - Math.PI / 6 },
        ];
      } else {
        // relic-malfunction: Relic biochip offset hex lock
        echoes = [
          { rgb: pal.echoes[0], dx: -2.8, dy: -1.5, delay: 0, rot: baseRot },
          { rgb: pal.echoes[1], dx: 2.8, dy: 1.4, delay: 24, rot: baseRot + 0.22 },
          { rgb: pal.echoes[2], dx: 0.4, dy: -1.8, delay: 44, rot: baseRot - 0.18 },
        ];
      }

      var slices = [];
      var sliceCount = variant === 'broadcast-glitch-shutter' ? 8 : 5 + (clickSeq % 3);
      for (var s = 0; s < sliceCount; s += 1) {
        var frac = sliceCount > 1 ? s / (sliceCount - 1) - 0.5 : 0;
        slices.push({
          dx: (Math.random() - 0.5) * (variant === 'broadcast-glitch-shutter' ? 38 : 28),
          dy: frac * 34 + (Math.random() - 0.5) * 5,
          w: (variant === 'broadcast-glitch-shutter' ? 34 : 24) + Math.random() * 48,
          h: 1.0 + Math.random() * 1.1,
          life: 115 + Math.random() * 40,
          delay: s * 8,
          rgb: pal.slices[s % pal.slices.length],
        });
      }

      var shards = [];
      var shardCount = 22 + (clickSeq % 5);
      for (var i = 0; i < shardCount; i += 1) {
        var ang = (i / shardCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.30;
        var speed = (variant === 'sandevistan-afterimage' ? 2.6 : 2.1) + Math.random() * 4.5;
        var startDist = 3 + Math.random() * 6;
        var shapeKind = 'rect';
        if (variant === 'blackwall-breach') shapeKind = i % 2 === 0 ? 'cube' : 'triangle';
        else if (variant === 'sandevistan-afterimage') shapeKind = i % 4 === 3 ? 'dot' : 'streak';
        else if (variant === 'broadcast-glitch-shutter') shapeKind = i % 3 === 2 ? 'cube' : 'rect';
        else shapeKind = i % 3 === 2 ? 'dot' : 'rect';

        shards.push({
          x: x + Math.cos(ang) * startDist,
          y: y + Math.sin(ang) * startDist,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          drag: 0.885 - Math.random() * 0.025,
          len: shapeKind === 'streak' ? 6.5 + Math.random() * 6.5 : 3.8 + Math.random() * 4.8,
          thick: shapeKind === 'cube' ? 2.6 + Math.random() * 2.2 : 1.2 + Math.random() * 1.2,
          shapeKind: shapeKind,
          life: 360 + Math.random() * 230,
          rgb: pal.shards[i % pal.shards.length],
        });
      }

      return {
        variant: variant,
        palette: pal,
        x: x,
        y: y,
        startTime: now,
        elapsed: 0,
        duration: duration,
        reduced: false,
        reticleStartR: 6,
        reticleEndR: 34 + Math.random() * 6,
        ringStartR: 12,
        ringEndR: 48 + Math.random() * 8,
        ringAngle: baseRot,
        echoes: echoes,
        slices: slices,
        shards: shards,
      };
    }

    function drawCenterGlint(burst, t) {
      if (!ctx || t > 110) return;
      var pal = burst.palette;
      var u = clamp(t / 110, 0, 1);
      var a = (burst.reduced ? 0.55 : 0.92) * Math.pow(1 - u, 1.4);
      var r = lerp(2.5, 9.5, easeOutCubic(u));
      if (a <= 0.01) return;

      ctx.save();
      if (isFn(ctx.createRadialGradient)) {
        var g = ctx.createRadialGradient(burst.x, burst.y, 0, burst.x, burst.y, r);
        g.addColorStop(0, 'rgba(' + pal.core + ', ' + a.toFixed(3) + ')');
        g.addColorStop(0.4, 'rgba(' + pal.echoes[0] + ', ' + (a * 0.86).toFixed(3) + ')');
        g.addColorStop(0.76, 'rgba(' + pal.echoes[1] + ', ' + (a * 0.44).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(' + pal.echoes[2] + ', 0)');
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = 'rgba(' + pal.echoes[0] + ', ' + a.toFixed(3) + ')';
      }
      ctx.beginPath();
      ctx.arc(burst.x, burst.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawVariantReticle(burst, t) {
      if (!ctx || !burst.echoes || burst.echoes.length === 0) return;
      var retLife = burst.reduced ? 300 : 390;
      var variant = burst.variant;

      for (var i = 0; i < burst.echoes.length; i += 1) {
        var ec = burst.echoes[i];
        var lt = t - ec.delay;
        if (lt < 0 || lt > retLife) continue;
        var u = clamp(lt / retLife, 0, 1);
        var e = easeOutCubic(u);
        var r = lerp(burst.reticleStartR, burst.reticleEndR, e);
        var alpha = (u < 0.14 ? u / 0.14 : Math.pow(1 - (u - 0.14) / 0.86, 1.5)) * (i === 0 ? 0.90 : 0.74);
        if (alpha <= 0.01) continue;

        ctx.save();
        ctx.translate(burst.x + ec.dx * (1 + e * 0.65), burst.y + ec.dy * (1 + e * 0.65));
        ctx.rotate(ec.rot);
        ctx.strokeStyle = 'rgba(' + ec.rgb + ', ' + alpha.toFixed(3) + ')';
        ctx.lineWidth = i === 0 ? 1.65 : 1.25;

        if (variant === 'relic-malfunction') {
          traceHexagon(ctx, 0, 0, r);
          ctx.stroke();
          var tIn = r * 0.72;
          var tOut = r * 1.15;
          ctx.beginPath();
          ctx.moveTo(0, -tOut); ctx.lineTo(0, -tIn);
          ctx.moveTo(0, tIn); ctx.lineTo(0, tOut);
          ctx.moveTo(-tOut, 0); ctx.lineTo(-tIn, 0);
          ctx.moveTo(tIn, 0); ctx.lineTo(tOut, 0);
          ctx.stroke();
        } else if (variant === 'sandevistan-afterimage') {
          traceChamferedOctagon(ctx, 0, 0, r, 0.36);
          ctx.stroke();
        } else if (variant === 'broadcast-glitch-shutter') {
          // 4 snapping 90-degree viewfinder L-brackets!
          var arm = r * 0.42;
          ctx.beginPath();
          ctx.moveTo(-r, -r + arm); ctx.lineTo(-r, -r); ctx.lineTo(-r + arm, -r);
          ctx.moveTo(r - arm, -r); ctx.lineTo(r, -r); ctx.lineTo(r, -r + arm);
          ctx.moveTo(r, r - arm); ctx.lineTo(r, r); ctx.lineTo(r - arm, r);
          ctx.moveTo(-r + arm, r); ctx.lineTo(-r, r); ctx.lineTo(-r, r - arm);
          ctx.stroke();
        } else {
          // blackwall-breach: FIA tactical diamond + spiked vertices
          traceDiamond(ctx, 0, 0, r);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(-r * 1.18, 0); ctx.lineTo(-r * 0.85, 0);
          ctx.moveTo(r * 0.85, 0); ctx.lineTo(r * 1.18, 0);
          ctx.moveTo(0, -r * 1.18); ctx.lineTo(0, -r * 0.85);
          ctx.moveTo(0, r * 0.85); ctx.lineTo(0, r * 1.18);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    function drawCalibrationRing(burst, t) {
      if (!ctx) return;
      var pal = burst.palette;
      var ringLife = burst.reduced ? 320 : 460;
      if (t > ringLife) return;
      var u = clamp(t / ringLife, 0, 1);
      var r = lerp(burst.ringStartR, burst.ringEndR, easeOutCubic(u));
      var alpha = (u < 0.10 ? u / 0.10 : Math.pow(1 - (u - 0.10) / 0.90, 1.45)) * 0.72;
      if (alpha <= 0.01) return;

      ctx.save();
      ctx.lineWidth = 0.95;
      var arcSpans = [
        [0.12, 1.25, pal.echoes[0]],
        [1.68, 2.78, pal.echoes[1]],
        [3.24, 4.34, pal.echoes[2]],
        [4.78, 5.88, pal.echoes[0]],
      ];
      for (var i = 0; i < arcSpans.length; i += 1) {
        var sp = arcSpans[i];
        ctx.beginPath();
        ctx.arc(burst.x, burst.y, r, sp[0] + burst.ringAngle + u * 0.35, sp[1] + burst.ringAngle + u * 0.35);
        ctx.strokeStyle = 'rgba(' + sp[2] + ', ' + alpha.toFixed(3) + ')';
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawGlitchSlices(burst, t) {
      if (!ctx || !burst.slices || burst.slices.length === 0) return;
      for (var i = 0; i < burst.slices.length; i += 1) {
        var sl = burst.slices[i];
        var lt = t - sl.delay;
        if (lt < 0 || lt > sl.life) continue;
        var u = clamp(lt / sl.life, 0, 1);
        var a = (u < 0.2 ? 1 : 1 - (u - 0.2) / 0.8) * 0.84;
        if (a <= 0.02) continue;
        var x = burst.x + sl.dx - sl.w * 0.5;
        var y = burst.y + sl.dy - sl.h * 0.5;
        ctx.fillStyle = 'rgba(' + sl.rgb + ', ' + a.toFixed(3) + ')';
        ctx.fillRect(x, y, sl.w, sl.h);
      }
    }

    function drawDataShards(burst, t, dtFrames) {
      if (!ctx || !burst.shards || burst.shards.length === 0) return;
      for (var i = 0; i < burst.shards.length; i += 1) {
        var sh = burst.shards[i];
        if (t > sh.life) continue;
        if (dtFrames > 0) {
          var drag = Math.pow(sh.drag, dtFrames);
          sh.vx *= drag;
          sh.vy *= drag;
          sh.x += sh.vx * dtFrames;
          sh.y += sh.vy * dtFrames;
        }
        var u = clamp(t / sh.life, 0, 1);
        var fade = u < 0.45 ? 1 : Math.pow(1 - (u - 0.45) / 0.55, 1.3);
        if (fade <= 0.02) continue;

        var spd = Math.hypot(sh.vx, sh.vy);
        var ang = spd > 0.01 ? Math.atan2(sh.vy, sh.vx) : 0;

        ctx.save();
        ctx.translate(sh.x, sh.y);
        ctx.rotate(ang);
        ctx.fillStyle = 'rgba(' + sh.rgb + ', ' + (0.92 * fade).toFixed(3) + ')';
        if (sh.shapeKind === 'cube') {
          ctx.fillRect(-sh.thick * 0.5, -sh.thick * 0.5, sh.thick, sh.thick);
        } else if (sh.shapeKind === 'triangle') {
          ctx.beginPath();
          ctx.moveTo(sh.len * 0.6, 0);
          ctx.lineTo(-sh.len * 0.4, -sh.thick);
          ctx.lineTo(-sh.len * 0.4, sh.thick);
          ctx.closePath();
          ctx.fill();
        } else if (sh.shapeKind === 'dot') {
          ctx.beginPath();
          ctx.arc(0, 0, sh.thick, 0, Math.PI * 2);
          ctx.fill();
        } else {
          var drawLen = sh.len + spd * 0.9;
          ctx.fillRect(-drawLen * 0.5, -sh.thick * 0.5, drawLen, sh.thick);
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

        drawCalibrationRing(b, t);
        drawGlitchSlices(b, t);
        drawVariantReticle(b, t);
        drawDataShards(b, t, dtFrames);
        drawCenterGlint(b, t);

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
      if (next && typeof next === 'object') {
        if (next.clickPalette !== undefined) {
          clickPalette = next.clickPalette && typeof next.clickPalette === 'object' ? { ...next.clickPalette } : null;
        }
        if (next.clickPalette !== undefined || next.clickVariant !== undefined) {
          clickVariant = resolveClickVariant(clickPalette, next.clickVariant);
          if (canvas) {
            runGuardedMut(function () {
              canvas.setAttribute?.('data-click-variant', clickVariant);
            });
          }
        }
      }
      syncCanvasBacking();
    }

    function getState() {
      return {
        mounted: !disposed && Boolean(canvas && canvas.isConnected),
        active: !disposed && (rafPending || bursts.length > 0),
        renderMode: RENDER_MODE,
        clickVariant: clickVariant,
        activeBurstCount: bursts.length,
        totalClicks: totalClicks,
        lastBurstParticles: lastBurstParticles,
        clickPalette: clickPalette ? { ...clickPalette } : null,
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
      if (G && G.__orcaCyberpunkClickFx === ctl) {
        safe(function () { delete G.__orcaCyberpunkClickFx; });
      }
      if (win && win !== G && win.__orcaCyberpunkClickFx === ctl) {
        safe(function () { delete win.__orcaCyberpunkClickFx; });
      }
      if (onStateChange) safe(onStateChange);
    }

    var ctl = {
      getState: getState,
      trigger: spawnAt,
      sync: sync,
      dispose: dispose,
    };

    if (G && typeof G === 'object') {
      G.__orcaCyberpunkClickFx = ctl;
    }
    if (win && typeof win === 'object' && win !== G) {
      win.__orcaCyberpunkClickFx = ctl;
    }

    return ctl;
  }

  return {
    CANVAS_ID: CANVAS_ID,
    RENDER_MODE: RENDER_MODE,
    MAX_CONCURRENT_BURSTS: MAX_CONCURRENT_BURSTS,
    MAX_TOTAL_PARTICLES: MAX_TOTAL_PARTICLES,
    resolveClickVariant: resolveClickVariant,
    createCyberpunkClickFxController: createCyberpunkClickFxController,
  };
});
