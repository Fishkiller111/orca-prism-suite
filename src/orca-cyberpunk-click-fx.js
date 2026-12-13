/*
 * Orca Prism Suite — Flagship Cyberpunk Edgerunners Sandevistan Glitch Click VFX Engine
 * On-demand High-DPI Canvas 2D physical particle, chromatic afterimage reticle,
 * holographic scan-slice & Netrunner data-shard renderer.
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
      return {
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
          { rgb: '0, 240, 255', dx: -1.2, dy: 0, delay: 0, rot: 0 },
          { rgb: '255, 31, 125', dx: 1.2, dy: 0, delay: 0, rot: Math.PI / 4 },
        ],
        slices: [],
        shards: [],
      };
    }

    function createPhysicalBurst(x, y, now) {
      clickSeq += 1;
      var duration = 610 + Math.random() * 40;
      var baseRot = (clickSeq % 2 === 0 ? 0.14 : -0.14) + (Math.random() - 0.5) * 0.16;

      // 4 Sandevistan chromatic afterimage reticle echoes weaving S1 (Yellow + Cyan) with counter-angled S2 (Neon Magenta + Warning Crimson)
      var echoes = [
        {
          rgb: '252, 238, 10', // S1 Blaze Yellow
          dx: -3.6 + (Math.random() - 0.5) * 1.4,
          dy: -2.2 + (Math.random() - 0.5) * 1.2,
          delay: 0,
          rot: baseRot,
        },
        {
          rgb: '0, 240, 255', // S1 Electric Cyan
          dx: -0.8 + (Math.random() - 0.5) * 0.8,
          dy: 0.6 + (Math.random() - 0.5) * 0.8,
          delay: 18,
          rot: baseRot + Math.PI / 4,
        },
        {
          rgb: '255, 31, 125', // S2 Intense Neon Magenta (counter-angled)
          dx: 3.4 + (Math.random() - 0.5) * 1.4,
          dy: -1.6 + (Math.random() - 0.5) * 1.2,
          delay: 34,
          rot: baseRot - Math.PI / 8,
        },
        {
          rgb: '255, 59, 48', // S2 Warning Crimson-Orange (counter-angled)
          dx: 4.0 + (Math.random() - 0.5) * 1.4,
          dy: 2.4 + (Math.random() - 0.5) * 1.2,
          delay: 52,
          rot: baseRot + (3 * Math.PI) / 8,
        },
      ];

      // 5-7 razor-thin (1-1.8px) horizontal holographic glitch scan-slices interlacing S1 & S2
      var slices = [];
      var sliceCount = 5 + (clickSeq % 3); // 5, 6, or 7
      var slicePalette = ['0, 240, 255', '255, 31, 125', '252, 238, 10', '255, 59, 48'];
      for (var s = 0; s < sliceCount; s += 1) {
        var frac = sliceCount > 1 ? s / (sliceCount - 1) - 0.5 : 0;
        slices.push({
          dx: (Math.random() - 0.5) * 28,
          dy: frac * 30 + (Math.random() - 0.5) * 5,
          w: 24 + Math.random() * 46,
          h: 1.0 + Math.random() * 0.8,
          life: 110 + Math.random() * 35,
          delay: s * 9,
          rgb: slicePalette[s % slicePalette.length],
        });
      }

      // 22-27 ballistic Netrunner micro data-shards & sparks across S1 (Yellow/Cyan) & S2 (Magenta/Crimson)
      var shards = [];
      var shardCount = 22 + (clickSeq % 6); // 22..27 shards
      var palette = ['252, 238, 10', '0, 240, 255', '255, 31, 125', '255, 59, 48'];
      for (var i = 0; i < shardCount; i += 1) {
        var ang = (i / shardCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.32;
        var speed = 2.1 + Math.random() * 4.5;
        var startDist = 3 + Math.random() * 6;
        var isRectShard = i % 3 !== 2;
        shards.push({
          x: x + Math.cos(ang) * startDist,
          y: y + Math.sin(ang) * startDist,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          drag: 0.885 - Math.random() * 0.025,
          len: isRectShard ? 3.8 + Math.random() * 5.2 : 1.5 + Math.random() * 1.4,
          thick: isRectShard ? 1.15 + Math.random() * 1.1 : 1.1 + Math.random() * 0.8,
          isRect: isRectShard,
          life: 360 + Math.random() * 230,
          rgb: palette[i % palette.length],
        });
      }

      return {
        x: x,
        y: y,
        startTime: now,
        elapsed: 0,
        duration: duration,
        reduced: false,
        reticleStartR: 6,
        reticleEndR: 33 + Math.random() * 6,
        ringStartR: 12,
        ringEndR: 49 + Math.random() * 8,
        ringAngle: baseRot,
        echoes: echoes,
        slices: slices,
        shards: shards,
      };
    }

    function drawCenterGlint(burst, t) {
      if (!ctx || t > 110) return;
      var u = clamp(t / 110, 0, 1);
      var a = (burst.reduced ? 0.55 : 0.92) * Math.pow(1 - u, 1.4);
      var r = lerp(2.5, 9.5, easeOutCubic(u));
      if (a <= 0.01) return;

      ctx.save();
      if (isFn(ctx.createRadialGradient)) {
        var g = ctx.createRadialGradient(burst.x, burst.y, 0, burst.x, burst.y, r);
        g.addColorStop(0, 'rgba(255, 255, 255, ' + a.toFixed(3) + ')');
        g.addColorStop(0.32, 'rgba(255, 59, 48, ' + (a * 0.88).toFixed(3) + ')'); // S2 Warning Crimson-Orange #FF3B30
        g.addColorStop(0.68, 'rgba(255, 31, 125, ' + (a * 0.44).toFixed(3) + ')'); // S2 Intense Neon Magenta #FF1F7D
        g.addColorStop(1, 'rgba(0, 240, 255, 0)');
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = 'rgba(255, 59, 48, ' + a.toFixed(3) + ')';
      }
      ctx.beginPath();
      ctx.arc(burst.x, burst.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawSandevistanReticle(burst, t) {
      if (!ctx || !burst.echoes || burst.echoes.length === 0) return;
      var retLife = burst.reduced ? 300 : 390;
      for (var i = 0; i < burst.echoes.length; i += 1) {
        var ec = burst.echoes[i];
        var lt = t - ec.delay;
        if (lt < 0 || lt > retLife) continue;
        var u = clamp(lt / retLife, 0, 1);
        var e = easeOutCubic(u);
        var r = lerp(burst.reticleStartR, burst.reticleEndR, e);
        var alpha = (u < 0.14 ? u / 0.14 : Math.pow(1 - (u - 0.14) / 0.86, 1.5)) * (i === 1 || i === 2 ? 0.90 : 0.74);
        if (alpha <= 0.01) continue;

        ctx.save();
        ctx.translate(burst.x + ec.dx * (1 + e * 0.65), burst.y + ec.dy * (1 + e * 0.65));
        ctx.rotate(ec.rot);
        traceChamferedOctagon(ctx, 0, 0, r, 0.36);
        ctx.strokeStyle = 'rgba(' + ec.rgb + ', ' + alpha.toFixed(3) + ')';
        ctx.lineWidth = i === 1 || i === 2 ? 1.5 : 1.15;
        ctx.stroke();

        // Crisp diamond corner ticks
        var tickIn = r * 0.72;
        var tickOut = r * 1.14;
        ctx.beginPath();
        ctx.moveTo(0, -tickOut); ctx.lineTo(0, -tickIn);
        ctx.moveTo(0, tickIn);  ctx.lineTo(0, tickOut);
        ctx.moveTo(-tickOut, 0); ctx.lineTo(-tickIn, 0);
        ctx.moveTo(tickIn, 0);  ctx.lineTo(tickOut, 0);
        ctx.lineWidth = 0.95;
        ctx.strokeStyle = 'rgba(' + ec.rgb + ', ' + (alpha * 0.78).toFixed(3) + ')';
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawCalibrationRing(burst, t) {
      if (!ctx) return;
      var ringLife = burst.reduced ? 320 : 460;
      if (t > ringLife) return;
      var u = clamp(t / ringLife, 0, 1);
      var r = lerp(burst.ringStartR, burst.ringEndR, easeOutCubic(u));
      var alpha = (u < 0.10 ? u / 0.10 : Math.pow(1 - (u - 0.10) / 0.90, 1.45)) * 0.74;
      if (alpha <= 0.01) return;

      ctx.save();
      ctx.lineWidth = 0.9;
      var arcSpans = [
        [0.12, 1.18, '0, 240, 255'],
        [1.58, 2.66, '255, 31, 125'],
        [3.24, 4.32, '252, 238, 10'],
        [4.74, 5.82, '255, 59, 48'],
      ];
      for (var i = 0; i < arcSpans.length; i += 1) {
        var sp = arcSpans[i];
        ctx.beginPath();
        ctx.arc(burst.x, burst.y, r, sp[0] + burst.ringAngle + u * 0.35, sp[1] + burst.ringAngle + u * 0.35);
        ctx.strokeStyle = 'rgba(' + sp[2] + ', ' + alpha.toFixed(3) + ')';
        ctx.stroke();
      }

      // Inner counter-rotating S2/S1 interlaced ring
      if (!burst.reduced) {
        var innerR = r * 0.62;
        ctx.lineWidth = 0.75;
        var innerArcs = [
          [0.4, 1.5, '255, 59, 48'],
          [2.1, 3.1, '0, 240, 255'],
          [3.6, 4.6, '255, 31, 125'],
          [5.1, 6.0, '252, 238, 10'],
        ];
        for (var j = 0; j < innerArcs.length; j += 1) {
          var isp = innerArcs[j];
          ctx.beginPath();
          ctx.arc(burst.x, burst.y, innerR, isp[0] - burst.ringAngle - u * 0.5, isp[1] - burst.ringAngle - u * 0.5);
          ctx.strokeStyle = 'rgba(' + isp[2] + ', ' + (alpha * 0.72).toFixed(3) + ')';
          ctx.stroke();
        }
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
        var a = (u < 0.2 ? 1 : 1 - (u - 0.2) / 0.8) * 0.82;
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
        // Crisp digital step-fade near tail
        var fade = u < 0.45 ? 1 : Math.pow(1 - (u - 0.45) / 0.55, 1.3);
        if (fade <= 0.02) continue;

        var spd = Math.hypot(sh.vx, sh.vy);
        var ang = spd > 0.01 ? Math.atan2(sh.vy, sh.vx) : 0;

        ctx.save();
        ctx.translate(sh.x, sh.y);
        ctx.rotate(ang);
        ctx.fillStyle = 'rgba(' + sh.rgb + ', ' + (0.92 * fade).toFixed(3) + ')';
        if (sh.isRect) {
          var drawLen = sh.len + spd * 0.85;
          ctx.fillRect(-drawLen * 0.5, -sh.thick * 0.5, drawLen, sh.thick);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, sh.thick, 0, Math.PI * 2);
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

        drawCalibrationRing(b, t);
        drawGlitchSlices(b, t);
        drawSandevistanReticle(b, t);
        drawDataShards(b, t, dtFrames);
        drawCenterGlint(b, t);

        remaining.push(b);
      }
      bursts = remaining;
    }

    function tick() {
      rafPending = false;
      rafId = 0;
      if (disposed || isDestroyed() || !canvas || !canvas.isConnected) {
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
      if (disposed || isDestroyed() || !canvas || !canvas.isConnected) return false;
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
        clickPalette = next.clickPalette && typeof next.clickPalette === 'object' ? { ...next.clickPalette } : null;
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
    createCyberpunkClickFxController: createCyberpunkClickFxController,
  };
});
