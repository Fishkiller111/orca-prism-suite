/*
 * Orca Prism Suite — Photorealistic Dark-Fantasy Bloodborne Click VFX Engine
 * On-demand High-DPI Canvas 2D physical particle & blade-impact renderer.
 * Mounted ONLY when activeTheme.clickEffect === "blood-rune-slash".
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
    root.__orcaPrismBloodClickFx = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (G) {
  'use strict';

  var CANVAS_ID = 'orca-prism-blood-click-canvas';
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

  function evalQuadBezier(p0x, p0y, pcx, pcy, p1x, p1y, t) {
    var inv = 1 - t;
    var a = inv * inv;
    var b = 2 * inv * t;
    var c = t * t;
    return {
      x: a * p0x + b * pcx + c * p1x,
      y: a * p0y + b * pcy + c * p1y,
      tx: 2 * inv * (pcx - p0x) + 2 * t * (p1x - pcx),
      ty: 2 * inv * (pcy - p0y) + 2 * t * (p1y - pcy),
    };
  }

  function drawTaperedRibbon(ctx, samples) {
    if (!samples || samples.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(samples[0].lx, samples[0].ly);
    for (var i = 1; i < samples.length; i += 1) {
      ctx.lineTo(samples[i].lx, samples[i].ly);
    }
    for (var j = samples.length - 1; j >= 0; j -= 1) {
      ctx.lineTo(samples[j].rx, samples[j].ry);
    }
    ctx.closePath();
    ctx.fill();
  }

  function createBloodClickFxController(options) {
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
    function resolveClickVariant(cp, cv) {
      var raw =
        (typeof cv === 'string' && cv.trim()) ||
        (cp && typeof cp.clickVariant === 'string' && cp.clickVariant.trim()) ||
        (cp && typeof cp.variant === 'string' && cp.variant.trim()) ||
        (cp && typeof cp.sigil === 'string' && cp.sigil.trim()) ||
        '';
      if (raw === 'beast-claw-slash' || raw === 'beasts-scourge') return 'beast-claw-slash';
      if (raw === 'astral-call-beyond' || raw === 'outer-gods') return 'astral-call-beyond';
      if (raw === 'augur-abyssal-surge' || raw === 'great-ones') return 'augur-abyssal-surge';
      return 'yharnam-blood-rune';
    }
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
      return (burst.droplets?.length || 0) + (burst.sparks?.length || 0) + (burst.mists?.length || 0) + (burst.wisps?.length || 0);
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
        if (oldest.droplets && oldest.droplets.length > 8) {
          oldest.droplets.splice(0, Math.min(oldest.droplets.length - 4, 14));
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
        duration: 380,
        reduced: true,
        variant: clickVariant,
        slashAngle: -0.56,
        halfLen: 20,
        sagitta: 3,
        peakHalfWidth: 0.7,
        flashRadius: 5.5,
        ringMaxRadius: 30,
        runeScaleStart: 0.96,
        runeScaleEnd: 1.02,
        runeTilt: 0,
        mists: [
          {
            x: x,
            y: y,
            vx: 0,
            vy: 0,
            r: 12,
            targetR: 26,
            alpha: 0.28,
            life: 360,
          },
        ],
        droplets: [],
        sparks: [],
        wisps: [],
      };
    }

    function createPhysicalBurst(x, y, now) {
      clickSeq += 1;
      var sign = clickSeq % 2 === 1 ? -1 : 1;
      var slashAngle = sign * (0.50 + Math.random() * 0.16) + (Math.random() - 0.5) * 0.08;
      var cosA = Math.cos(slashAngle);
      var sinA = Math.sin(slashAngle);

      var halfLen = 36 + Math.random() * 10; // 72-92px crisp blade arc span
      var sagitta = (5.5 + Math.random() * 3.0) * (sign < 0 ? 1 : -1);
      var peakHalfWidth = 0.70 + Math.random() * 0.28; // 1.40-1.96px peak core width
      var duration = 690 + Math.random() * 70;

      // 4 directional dark-oxblood aerosol mist puffs
      var mists = [];
      for (var m = 0; m < 4; m += 1) {
        var forwardBias = m < 3 ? 1 : -1;
        var baseAng = forwardBias > 0 ? slashAngle : slashAngle + Math.PI;
        var ang = baseAng + (Math.random() - 0.5) * 0.96;
        var spd = forwardBias > 0 ? 1.05 + Math.random() * 1.25 : 0.50 + Math.random() * 0.70;
        var offsetDist = (Math.random() - 0.22) * 16;
        mists.push({
          x: x + cosA * offsetDist + (Math.random() - 0.5) * 7,
          y: y + sinA * offsetDist + (Math.random() - 0.5) * 7,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: 6.5 + Math.random() * 4.0,
          targetR: 23 + Math.random() * 15,
          alpha: 0.32 + Math.random() * 0.10,
          life: 460 + Math.random() * 180,
        });
      }

      // 27 multi-scale ballistic droplets (16 micro-spray specks + 11 medium droplets; 6 get wet specular glint)
      var droplets = [];
      var dropletTotal = 27;
      for (var d = 0; d < dropletTotal; d += 1) {
        var isMedium = d < 11;
        var hasSpecular = d < 6;
        var isForward = d < 20; // ~74% directional forward spray along cut cone
        var coneSpread = (Math.random() + Math.random() - 1) * (isForward ? 0.52 : 0.78);
        var dirAng = (isForward ? slashAngle : slashAngle + Math.PI) + coneSpread;
        var speed = isForward
          ? (isMedium ? 1.85 + Math.random() * 2.75 : 2.40 + Math.random() * 3.85)
          : (0.85 + Math.random() * 1.65);
        var along = (Math.random() - 0.30) * 24;
        var perpJitter = (Math.random() - 0.5) * 6;
        var radius = isMedium ? (1.50 + Math.random() * 1.32) : (0.68 + Math.random() * 0.72);
        droplets.push({
          x: x + cosA * along - sinA * perpJitter,
          y: y + sinA * along + cosA * perpJitter,
          vx: Math.cos(dirAng) * speed,
          vy: Math.sin(dirAng) * speed - Math.random() * 0.42,
          r: radius,
          drag: isMedium ? 0.922 - Math.random() * 0.012 : 0.896 - Math.random() * 0.014,
          life: isMedium ? 560 + Math.random() * 175 : 440 + Math.random() * 200,
          hasSpecular: hasSpecular,
          tint: Math.random(),
        });
      }

      // 5-6 cold-iron / pale-ember friction sparks spraying tangentially along the cut
      var sparks = [];
      var sparkCount = 5 + (clickSeq % 2);
      for (var s = 0; s < sparkCount; s += 1) {
        var spAng = slashAngle + (Math.random() - 0.5) * 0.72;
        var spSpeed = 2.8 + Math.random() * 3.4;
        var spAlong = (Math.random() - 0.38) * 16;
        sparks.push({
          x: x + cosA * spAlong,
          y: y + sinA * spAlong,
          vx: Math.cos(spAng) * spSpeed,
          vy: Math.sin(spAng) * spSpeed,
          drag: 0.905,
          width: 1.0 + Math.random() * 0.45,
          life: 155 + Math.random() * 90,
        });
      }

      // 3-4 ethereal abyssal Great One obsidian-plum ink wisps (total particles <= 40/burst so 6 bursts <= 240)
      var wisps = [];
      var wispCount = sparkCount === 5 ? 4 : 3;
      var baseWispAngles = wispCount === 4
        ? [slashAngle + 1.95, slashAngle - 2.05, slashAngle + 0.88, slashAngle - 0.95]
        : [slashAngle + 2.08, slashAngle - 1.98, slashAngle + 0.72];
      for (var w = 0; w < wispCount; w += 1) {
        wisps.push({
          angle: baseWispAngles[w] + (Math.random() - 0.5) * 0.32,
          length: 38 + Math.random() * 24,
          maxHalfWidth: 1.28 + Math.random() * 0.38,
          curlAmp: (6.0 + Math.random() * 6.5) * (w % 2 === 0 ? 1 : -1),
          freq: 1.25 + Math.random() * 0.55,
          phase: Math.random() * Math.PI * 2,
          originDist: 3 + Math.random() * 4,
          life: 450 + Math.random() * 70,
        });
      }

      return {
        x: x,
        y: y,
        startTime: now,
        elapsed: 0,
        duration: duration,
        reduced: false,
        variant: clickVariant,
        slashAngle: slashAngle,
        halfLen: halfLen,
        sagitta: sagitta,
        peakHalfWidth: peakHalfWidth,
        flashRadius: 4.8 + Math.random() * 2.0,
        ringMaxRadius: 44 + Math.random() * 10,
        runeScaleStart: 0.92,
        runeScaleEnd: 1.06,
        runeTilt: (Math.random() - 0.5) * 0.08,
        mists: mists,
        droplets: droplets,
        sparks: sparks,
        wisps: wisps,
      };
    }

    function drawShockwaveRing(burst, t) {
      if (t > 320 || !ctx) return;
      var u = clamp(t / 320, 0, 1);
      var ease = easeOutCubic(u);
      var radius = 6 + ease * burst.ringMaxRadius;
      var alpha = (burst.reduced ? 0.14 : 0.20) * Math.pow(1 - u, 1.55);
      if (alpha <= 0.005) return;

      ctx.save();
      ctx.beginPath();
      ctx.arc(burst.x, burst.y, radius, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(182, 164, 168, ' + alpha.toFixed(3) + ')';
      ctx.lineWidth = 0.75;
      ctx.stroke();
      ctx.restore();
    }

    function drawCaryllWhisper(burst, t) {
      if (!ctx || t < 20 || t > 420) return;
      var u = clamp((t - 20) / 400, 0, 1);
      var env = u < 0.22
        ? easeOutCubic(u / 0.22)
        : Math.pow(1 - (u - 0.22) / 0.78, 1.35);
      var peakAlpha = burst.reduced ? 0.16 : 0.27;
      var alpha = peakAlpha * env;
      if (alpha <= 0.008) return;

      var scale = lerp(burst.runeScaleStart, burst.runeScaleEnd, easeOutCubic(u));
      var rot = burst.runeTilt + u * 0.035;

      // Ghostly broken hairline Hunter's Mark (~26px tall, NO circle badge)
      var segments = [
        { x0: 0, y0: -13.0, x1: 0, y1: -1.8, mod: 0.95 },
        { x0: 0, y0: 0.8, x1: 0, y1: 12.6, mod: 0.88 },
        { x0: -7.5, y0: -9.8, x1: 0, y1: -3.5, mod: 0.82 },
        { x0: 7.5, y0: -9.8, x1: 0, y1: -3.5, mod: 0.90 },
        { x0: -6.4, y0: -0.6, x1: 6.4, y1: -0.6, mod: 0.78 },
        { x0: -4.8, y0: 5.2, x1: 0, y1: 11.8, mod: 0.86 },
        { x0: 4.8, y0: 5.2, x1: 0, y1: 11.8, mod: 0.80 },
      ];

      ctx.save();
      ctx.translate(burst.x, burst.y);
      ctx.rotate(rot);
      ctx.scale(scale, scale);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Dark-oxblood bleed hairline + faint tarnished-silver etch
      for (var i = 0; i < segments.length; i += 1) {
        var seg = segments[i];
        var segAlpha = alpha * seg.mod * (0.86 + 0.14 * Math.sin(u * 12 + i * 1.9));
        ctx.beginPath();
        ctx.moveTo(seg.x0, seg.y0);
        ctx.lineTo(seg.x1, seg.y1);
        ctx.strokeStyle = 'rgba(86, 10, 20, ' + segAlpha.toFixed(3) + ')';
        ctx.lineWidth = 1.15;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(seg.x0, seg.y0);
        ctx.lineTo(seg.x1, seg.y1);
        ctx.strokeStyle = 'rgba(204, 192, 186, ' + (segAlpha * 0.72).toFixed(3) + ')';
        ctx.lineWidth = 0.72;
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawIchorWisps(burst, t) {
      if (!ctx || !burst.wisps || burst.wisps.length === 0) return;
      for (var w = 0; w < burst.wisps.length; w += 1) {
        var wisp = burst.wisps[w];
        if (t > wisp.life) continue;
        var u = clamp(t / wisp.life, 0, 1);
        var fadeIn = u < 0.14 ? easeOutCubic(u / 0.14) : 1;
        var fadeOut = u < 0.34 ? 1 : Math.pow(1 - (u - 0.34) / 0.66, 1.45);
        var alpha = fadeIn * fadeOut;
        if (alpha <= 0.01) continue;

        var headFrac = clamp(u / 0.30, 0.10, 1);
        var tailStart = u > 0.44 ? ((u - 0.44) / 0.56) * 0.42 : 0;
        if (headFrac <= tailStart + 0.05) continue;

        var dirX = Math.cos(wisp.angle);
        var dirY = Math.sin(wisp.angle);
        var perpX = -dirY;
        var perpY = dirX;
        var ox = burst.x + dirX * wisp.originDist;
        var oy = burst.y + dirY * wisp.originDist;

        var steps = 15;
        var spine = [];
        var featherPoly = [];
        var corePoly = [];
        for (var i = 0; i <= steps; i += 1) {
          var frac = i / steps;
          var s = lerp(tailStart, headFrac, frac);
          var d = s * wisp.length;
          var lat = Math.sin(s * Math.PI * wisp.freq + wisp.phase + u * 2.1) * wisp.curlAmp * s * (0.68 + 0.52 * u);
          var px = ox + dirX * d + perpX * lat;
          var py = oy + dirY * d + perpY * lat;
          spine.push({ x: px, y: py, s: s, frac: frac });
        }

        for (var k = 0; k < spine.length; k += 1) {
          var cur = spine[k];
          var prev = spine[Math.max(0, k - 1)];
          var next = spine[Math.min(spine.length - 1, k + 1)];
          var tx = next.x - prev.x;
          var ty = next.y - prev.y;
          var tLen = Math.hypot(tx, ty) || 1;
          var nx = -ty / tLen;
          var ny = tx / tLen;

          var tipTaper = Math.pow(1 - cur.frac, 1.30);
          var rootTaper = cur.frac < 0.16 ? cur.frac / 0.16 : 1;
          var hw = wisp.maxHalfWidth * tipTaper * rootTaper * (0.98 - 0.24 * u);
          var fhw = hw * 2.45;
          var shw = hw * 3.1;

          corePoly.push({
            lx: cur.x + nx * hw,
            ly: cur.y + ny * hw,
            rx: cur.x - nx * hw,
            ry: cur.y - ny * hw,
          });
          featherPoly.push({
            lx: cur.x + nx * fhw,
            ly: cur.y + ny * fhw,
            rx: cur.x - nx * fhw,
            ry: cur.y - ny * fhw,
          });
        }

        // 1. Soft dark shadow occlusion & smoky plum ink dispersion (NO sharp wireframe center line!)
        ctx.save();
        ctx.fillStyle = 'rgba(6, 3, 9, ' + (0.42 * alpha).toFixed(3) + ')';
        drawTaperedRibbon(ctx, featherPoly);

        ctx.fillStyle = 'rgba(42, 24, 48, ' + (0.28 * alpha).toFixed(3) + ')';
        drawTaperedRibbon(ctx, featherPoly);

        // 2. Volumetric obsidian-plum ink filament core
        var endPt = spine[spine.length - 1];
        var grad = ctx.createLinearGradient(ox, oy, endPt.x, endPt.y);
        grad.addColorStop(0, 'rgba(20, 11, 24, ' + (0.90 * alpha).toFixed(3) + ')');
        grad.addColorStop(0.45, 'rgba(46, 28, 52, ' + (0.80 * alpha).toFixed(3) + ')');
        grad.addColorStop(0.78, 'rgba(58, 34, 62, ' + (0.52 * alpha).toFixed(3) + ')');
        grad.addColorStop(1, 'rgba(42, 28, 45, 0)');
        ctx.fillStyle = grad;
        drawTaperedRibbon(ctx, corePoly);

        // 3. Subtle dorsal-edge violet-silver moisture edge (along outer flank, NOT down center!)
        ctx.beginPath();
        for (var r = 1; r < corePoly.length - 3; r += 1) {
          var edgePt = corePoly[r];
          if (r === 1) ctx.moveTo(edgePt.lx, edgePt.ly);
          else ctx.lineTo(edgePt.lx, edgePt.ly);
        }
        ctx.strokeStyle = 'rgba(164, 146, 172, ' + (0.16 * alpha).toFixed(3) + ')';
        ctx.lineWidth = 0.45;
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawAerosolMist(burst, t, dtFrames) {
      if (!ctx || !burst.mists || burst.mists.length === 0) return;

      // Grounded dark impact shadow stain underneath mist so oxblood & glints read cleanly over ASCII matrix
      if (t <= 420) {
        var uShadow = clamp(t / 420, 0, 1);
        var shadowAlpha = (burst.reduced ? 0.24 : 0.42) * Math.pow(1 - uShadow, 1.3);
        var shadowR = 28 + easeOutCubic(uShadow) * 14;
        if (shadowAlpha > 0.01) {
          ctx.save();
          var sg = ctx.createRadialGradient(burst.x, burst.y, 0, burst.x, burst.y, shadowR);
          sg.addColorStop(0, 'rgba(5, 2, 4, ' + shadowAlpha.toFixed(3) + ')');
          sg.addColorStop(0.6, 'rgba(12, 3, 6, ' + (shadowAlpha * 0.45).toFixed(3) + ')');
          sg.addColorStop(1, 'rgba(5, 2, 4, 0)');
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.arc(burst.x, burst.y, shadowR, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      for (var i = 0; i < burst.mists.length; i += 1) {
        var m = burst.mists[i];
        if (t > m.life) continue;
        if (dtFrames > 0) {
          var drag = Math.pow(0.86, dtFrames);
          m.vx *= drag;
          m.vy *= drag;
          m.x += m.vx * dtFrames;
          m.y += m.vy * dtFrames;
          m.r += (m.targetR - m.r) * (1 - Math.pow(0.88, dtFrames));
        }
        var u = clamp(t / m.life, 0, 1);
        var fadeIn = u < 0.12 ? easeOutCubic(u / 0.12) : 1;
        var fadeOut = u < 0.25 ? 1 : Math.pow(1 - (u - 0.25) / 0.75, 1.35);
        var a = m.alpha * fadeIn * fadeOut;
        if (a <= 0.006 || m.r <= 0.5) continue;

        ctx.save();
        var grad = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r);
        grad.addColorStop(0, 'rgba(38, 3, 8, ' + (a * 0.92).toFixed(3) + ')');
        grad.addColorStop(0.42, 'rgba(74, 8, 16, ' + (a * 0.84).toFixed(3) + ')');
        grad.addColorStop(0.76, 'rgba(54, 6, 12, ' + (a * 0.34).toFixed(3) + ')');
        grad.addColorStop(1, 'rgba(18, 2, 4, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    function drawBallisticDroplets(burst, t, dtFrames) {
      if (!ctx || !burst.droplets || burst.droplets.length === 0) return;
      for (var i = 0; i < burst.droplets.length; i += 1) {
        var d = burst.droplets[i];
        if (t > d.life) continue;
        if (dtFrames > 0) {
          var drag = Math.pow(d.drag, dtFrames);
          d.vx *= drag;
          d.vy *= drag;
          d.vy += 0.045 * dtFrames;
          d.x += d.vx * dtFrames;
          d.y += d.vy * dtFrames;
        }
        var u = clamp(t / d.life, 0, 1);
        var fadeIn = u < 0.04 ? u / 0.04 : 1;
        var fadeOut = u < 0.52 ? 1 : Math.pow(1 - (u - 0.52) / 0.48, 1.45);
        var a = fadeIn * fadeOut;
        if (a <= 0.01) continue;

        var spd = Math.hypot(d.vx, d.vy);
        var ang = spd > 0.02 ? Math.atan2(d.vy, d.vx) : 0;
        var motionPhase = t < 135 ? (1 - t / 135) : 0;
        var stretch = 1 + Math.min(3.2, spd * (0.42 + 0.38 * motionPhase));

        var tailLen = d.r * (1.2 + stretch * 1.45);
        var headR = d.r * (stretch > 1.8 ? 0.88 : 1.0);
        var sideW = headR * 0.96;

        ctx.save();
        ctx.translate(d.x, d.y);
        ctx.rotate(ang);

        // Beer-Lambert outer dark arterial wine body (#42060e -> #610a16)
        ctx.beginPath();
        ctx.moveTo(headR, 0);
        ctx.bezierCurveTo(headR * 0.8, sideW, -tailLen * 0.25, sideW * 0.72, -tailLen, 0);
        ctx.bezierCurveTo(-tailLen * 0.25, -sideW * 0.72, headR * 0.8, -sideW, headR, 0);
        ctx.closePath();

        ctx.fillStyle = d.tint > 0.45
          ? 'rgba(97, 10, 22, ' + (0.86 * a).toFixed(3) + ')'
          : 'rgba(66, 6, 14, ' + (0.90 * a).toFixed(3) + ')';
        ctx.fill();

        // Near-black coagulated oxblood core (#120204 -> #260308)
        if (d.r >= 1.05) {
          ctx.beginPath();
          ctx.arc(-headR * 0.10, 0, headR * 0.66, 0, Math.PI * 2);
          ctx.fillStyle = d.r >= 1.7
            ? 'rgba(18, 2, 4, ' + (0.88 * a).toFixed(3) + ')'
            : 'rgba(38, 3, 8, ' + (0.82 * a).toFixed(3) + ')';
          ctx.fill();
        }

        // Wet specular glint ONLY on the 4-6 largest droplets
        if (d.hasSpecular) {
          ctx.rotate(-ang); // world-space top-left moonlight glint
          ctx.beginPath();
          ctx.arc(-headR * 0.28, -headR * 0.30, Math.max(0.42, headR * 0.26), 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(228, 206, 210, ' + (0.36 * a).toFixed(3) + ')';
          ctx.fill();
        }
        ctx.restore();
      }
    }

    function drawColdSteelSlashAndSparks(burst, t, dtFrames) {
      if (!ctx) return;

      // 1. Razor-thin cold-steel blade flick (0-180ms)
      if (!burst.reduced && t <= 180) {
        var u = clamp(t / 180, 0, 1);
        var sEnd = clamp(u / 0.26, 0.18, 1);
        var sStart = u < 0.30 ? 0 : Math.pow((u - 0.30) / 0.70, 1.28);
        var slashAlpha = u < 0.22 ? 1 : Math.pow(1 - (u - 0.22) / 0.78, 1.30);

        if (sEnd > sStart + 0.03 && slashAlpha > 0.01) {
          var steps = 18;
          var corePoly = [];
          var haloPoly = [];
          var p0x = -burst.halfLen;
          var p0y = burst.sagitta * 0.35;
          var pcx = 0;
          var pcy = -burst.sagitta;
          var p1x = burst.halfLen;
          var p1y = burst.sagitta * 0.18;

          var firstPt = null;
          var lastPt = null;
          for (var i = 0; i <= steps; i += 1) {
            var localT = i / steps;
            var s = lerp(sStart, sEnd, localT);
            var ev = evalQuadBezier(p0x, p0y, pcx, pcy, p1x, p1y, s);
            var tLen = Math.hypot(ev.tx, ev.ty) || 1;
            var nx = -ev.ty / tLen;
            var ny = ev.tx / tLen;

            // Smooth needle-point taper at both tips (0px at ends, 1.2-2.0px peak core width)
            var taper = Math.pow(Math.sin(localT * Math.PI), 1.18);
            var hw = burst.peakHalfWidth * taper;
            var hhw = hw * 1.95;

            if (i === 0) firstPt = ev;
            if (i === steps) lastPt = ev;

            corePoly.push({ lx: ev.x + nx * hw, ly: ev.y + ny * hw, rx: ev.x - nx * hw, ry: ev.y - ny * hw });
            haloPoly.push({ lx: ev.x + nx * hhw, ly: ev.y + ny * hhw, rx: ev.x - nx * hhw, ry: ev.y - ny * hhw });
          }

          ctx.save();
          ctx.translate(burst.x, burst.y);
          ctx.rotate(burst.slashAngle);

          // Cold metallic halo
          ctx.fillStyle = 'rgba(152, 138, 136, ' + (0.28 * slashAlpha).toFixed(3) + ')';
          drawTaperedRibbon(ctx, haloPoly);

          // Moonlight-kissed forged silver core
          if (firstPt && lastPt) {
            var bladeGrad = ctx.createLinearGradient(firstPt.x, firstPt.y, lastPt.x, lastPt.y);
            bladeGrad.addColorStop(0, 'rgba(152, 138, 136, 0)');
            bladeGrad.addColorStop(0.32, 'rgba(218, 208, 202, ' + (0.62 * slashAlpha).toFixed(3) + ')');
            bladeGrad.addColorStop(0.68, 'rgba(232, 224, 218, ' + (0.78 * slashAlpha).toFixed(3) + ')');
            bladeGrad.addColorStop(1, 'rgba(232, 224, 218, 0)');
            ctx.fillStyle = bladeGrad;
          } else {
            ctx.fillStyle = 'rgba(232, 224, 218, ' + (0.72 * slashAlpha).toFixed(3) + ')';
          }
          drawTaperedRibbon(ctx, corePoly);
          ctx.restore();
        }
      }

      // 2. Tiny pinpoint contact flash (0-95ms)
      if (t <= 95) {
        var uF = clamp(t / 95, 0, 1);
        var fa = (burst.reduced ? 0.36 : 0.62) * Math.pow(1 - uF, 1.5);
        var fr = burst.flashRadius * (0.72 + 0.42 * easeOutCubic(uF));
        if (fa > 0.01) {
          ctx.save();
          var fg = ctx.createRadialGradient(burst.x, burst.y, 0, burst.x, burst.y, fr);
          fg.addColorStop(0, 'rgba(240, 232, 224, ' + fa.toFixed(3) + ')');
          fg.addColorStop(0.45, 'rgba(176, 154, 146, ' + (fa * 0.34).toFixed(3) + ')');
          fg.addColorStop(1, 'rgba(152, 138, 136, 0)');
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.arc(burst.x, burst.y, fr, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // 3. Ballistic cold-iron / pale-ember micro-sparks
      if (burst.sparks && burst.sparks.length > 0) {
        for (var s = 0; s < burst.sparks.length; s += 1) {
          var sp = burst.sparks[s];
          if (t > sp.life) continue;
          if (dtFrames > 0) {
            var sDrag = Math.pow(sp.drag, dtFrames);
            sp.vx *= sDrag;
            sp.vy *= sDrag;
            sp.vy += 0.026 * dtFrames;
            sp.x += sp.vx * dtFrames;
            sp.y += sp.vy * dtFrames;
          }
          var uS = clamp(t / sp.life, 0, 1);
          var sa = Math.pow(1 - uS, 1.35);
          if (sa <= 0.015) continue;

          var spd = Math.hypot(sp.vx, sp.vy);
          var ang = spd > 0.01 ? Math.atan2(sp.vy, sp.vx) : 0;
          var streakLen = 1.6 + spd * 1.75;
          var x0 = sp.x - Math.cos(ang) * streakLen;
          var y0 = sp.y - Math.sin(ang) * streakLen;

          var color;
          if (uS < 0.35) {
            color = 'rgba(230, 213, 188, ' + (0.86 * sa).toFixed(3) + ')'; // champagne-silver
          } else if (uS < 0.72) {
            color = 'rgba(138, 75, 42, ' + (0.82 * sa).toFixed(3) + ')'; // cooling ember
          } else {
            color = 'rgba(72, 54, 48, ' + (0.68 * sa).toFixed(3) + ')'; // ash
          }

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(sp.x, sp.y);
          ctx.strokeStyle = color;
          ctx.lineWidth = sp.width;
          ctx.lineCap = 'round';
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    function drawBeastClawBurst(burst, t, dtFrames) {
      if (!ctx) return;
      // Triple curved arterial claw-slash arcs (0-210ms)
      if (!burst.reduced && t <= 210) {
        var u = clamp(t / 210, 0, 1);
        var sEnd = clamp(u / 0.28, 0.20, 1);
        var sStart = u < 0.30 ? 0 : Math.pow((u - 0.30) / 0.70, 1.25);
        var slashAlpha = u < 0.25 ? 1 : Math.pow(1 - (u - 0.25) / 0.75, 1.35);
        if (sEnd > sStart + 0.03 && slashAlpha > 0.01) {
          var offsets = [-7.5, 0, 7.5];
          ctx.save();
          ctx.translate(burst.x, burst.y);
          ctx.rotate(burst.slashAngle);
          for (var ci = 0; ci < offsets.length; ci += 1) {
            var oy = offsets[ci];
            var lenScale = ci === 1 ? 1.06 : 0.86;
            var p0x = -burst.halfLen * lenScale;
            var p0y = oy + burst.sagitta * 0.42;
            var pcx = 0;
            var pcy = oy - burst.sagitta * 1.15;
            var p1x = burst.halfLen * lenScale;
            var p1y = oy + burst.sagitta * 0.22;
            var steps = 16;
            var poly = [];
            for (var i = 0; i <= steps; i += 1) {
              var lt = i / steps;
              var ev = evalQuadBezier(p0x, p0y, pcx, pcy, p1x, p1y, lerp(sStart, sEnd, lt));
              var tLen = Math.hypot(ev.tx, ev.ty) || 1;
              var nx = -ev.ty / tLen;
              var ny = ev.tx / tLen;
              var hw = (ci === 1 ? 1.45 : 1.05) * Math.pow(Math.sin(lt * Math.PI), 1.15);
              poly.push({ lx: ev.x + nx * hw, ly: ev.y + ny * hw, rx: ev.x - nx * hw, ry: ev.y - ny * hw });
            }
            ctx.fillStyle = 'rgba(138, 18, 25, ' + (0.68 * slashAlpha).toFixed(3) + ')';
            drawTaperedRibbon(ctx, poly);
            ctx.fillStyle = 'rgba(249, 115, 22, ' + (0.78 * slashAlpha).toFixed(3) + ')';
            drawTaperedRibbon(ctx, poly.map(function (pt) {
              return { lx: lerp(pt.lx, pt.rx, 0.28), ly: lerp(pt.ly, pt.ry, 0.28), rx: lerp(pt.rx, pt.lx, 0.28), ry: lerp(pt.ry, pt.ly, 0.28) };
            }));
          }
          ctx.restore();
        }
      }
      // Hot Old Yharnam ember spark burst
      if (burst.sparks && burst.sparks.length > 0) {
        for (var s = 0; s < burst.sparks.length; s += 1) {
          var sp = burst.sparks[s];
          if (t > sp.life) continue;
          if (dtFrames > 0) {
            var sDrag = Math.pow(sp.drag, dtFrames);
            sp.vx *= sDrag;
            sp.vy = sp.vy * sDrag - 0.03 * dtFrames; // embers lift slightly
            sp.x += sp.vx * dtFrames;
            sp.y += sp.vy * dtFrames;
          }
          var uS = clamp(t / sp.life, 0, 1);
          var sa = Math.pow(1 - uS, 1.3);
          ctx.save();
          ctx.strokeStyle = uS < 0.45 ? 'rgba(255, 231, 199, ' + sa.toFixed(3) + ')' : 'rgba(249, 115, 22, ' + (sa * 0.9).toFixed(3) + ')';
          ctx.lineWidth = sp.width * 1.25;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(sp.x - sp.vx * 1.4, sp.y - sp.vy * 1.4);
          ctx.lineTo(sp.x, sp.y);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    function drawAstralCallBeyondBurst(burst, t, dtFrames) {
      if (!ctx) return;
      // 1. Lunar-silver eclipse shockwave ring
      if (t <= 420) {
        var u = clamp(t / 420, 0, 1);
        var r = 6 + easeOutCubic(u) * (burst.ringMaxRadius + 8);
        var alpha = (burst.reduced ? 0.35 : 0.72) * Math.pow(1 - u, 1.4);
        ctx.save();
        ctx.strokeStyle = 'rgba(226, 232, 240, ' + alpha.toFixed(3) + ')';
        ctx.lineWidth = 1.45;
        ctx.beginPath();
        ctx.arc(burst.x, burst.y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(129, 140, 248, ' + (alpha * 0.85).toFixed(3) + ')';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(burst.x, burst.y, r * 0.68, u * 1.4, u * 1.4 + Math.PI * 1.45);
        ctx.stroke();
        ctx.restore();
      }
      // 2. Central 4-point starlight flash + radiating "A Call Beyond" cyan-violet needles
      var uStar = clamp(t / 340, 0, 1);
      var sa = (1 - uStar);
      if (sa > 0.02) {
        ctx.save();
        ctx.translate(burst.x, burst.y);
        ctx.rotate(uStar * 0.65);
        var sr = (burst.reduced ? 8 : 14) * (1 - uStar * 0.4);
        ctx.fillStyle = 'rgba(248, 250, 252, ' + (0.85 * sa).toFixed(3) + ')';
        ctx.beginPath();
        ctx.moveTo(0, -sr); ctx.quadraticCurveTo(2, -2, sr, 0);
        ctx.quadraticCurveTo(2, 2, 0, sr); ctx.quadraticCurveTo(-2, 2, -sr, 0);
        ctx.quadraticCurveTo(-2, -2, 0, -sr);
        ctx.fill();
        var rayCount = burst.reduced ? 4 : 8;
        for (var ri = 0; ri < rayCount; ri += 1) {
          var ang = (ri / rayCount) * Math.PI * 2 + burst.slashAngle * 0.4;
          var r0 = 5 + easeOutCubic(uStar) * 14;
          var r1 = r0 + (ri % 2 === 0 ? 22 : 14) * (1 - uStar * 0.3);
          ctx.strokeStyle = ri % 2 === 0
            ? 'rgba(103, 232, 249, ' + (0.85 * sa).toFixed(3) + ')'
            : 'rgba(192, 132, 252, ' + (0.78 * sa).toFixed(3) + ')';
          ctx.lineWidth = ri % 2 === 0 ? 1.5 : 1.1;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
          ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
          ctx.stroke();
        }
        ctx.restore();
      }
      // 3. Stardust motes (using droplets trajectories)
      if (burst.droplets && burst.droplets.length > 0) {
        for (var d = 0; d < burst.droplets.length; d += 1) {
          var m = burst.droplets[d];
          if (t > m.life) continue;
          if (dtFrames > 0) {
            m.vx *= Math.pow(0.92, dtFrames);
            m.vy *= Math.pow(0.92, dtFrames);
            m.x += m.vx * dtFrames;
            m.y += m.vy * dtFrames;
          }
          var ma = Math.pow(1 - clamp(t / m.life, 0, 1), 1.35);
          ctx.fillStyle = d % 3 === 0
            ? 'rgba(103, 232, 249, ' + (0.85 * ma).toFixed(3) + ')'
            : d % 3 === 1
              ? 'rgba(192, 132, 252, ' + (0.78 * ma).toFixed(3) + ')'
              : 'rgba(226, 232, 240, ' + (0.82 * ma).toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(m.x, m.y, Math.max(0.75, m.r * 0.72), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    function drawAugurAbyssalBurst(burst, t, dtFrames) {
      if (!ctx) return;
      // 1. Golden 99-Insight concentric rune ripples
      if (t <= 440) {
        var u = clamp(t / 440, 0, 1);
        var rad = 6 + easeOutCubic(u) * (burst.ringMaxRadius + 6);
        var alpha = (burst.reduced ? 0.35 : 0.72) * Math.pow(1 - u, 1.35);
        ctx.save();
        ctx.strokeStyle = 'rgba(245, 196, 81, ' + alpha.toFixed(3) + ')';
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        ctx.arc(burst.x, burst.y, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(45, 212, 191, ' + (alpha * 0.85).toFixed(3) + ')';
        ctx.lineWidth = 1.05;
        ctx.beginPath();
        ctx.arc(burst.x, burst.y, rad * 0.62, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      // 2. Swirling pearlescent abyssal-teal & lavender eldritch tendrils
      if (burst.wisps && burst.wisps.length > 0) {
        for (var w = 0; w < burst.wisps.length; w += 1) {
          var wisp = burst.wisps[w];
          if (t > wisp.life) continue;
          var uw = clamp(t / wisp.life, 0, 1);
          var wa = (uw < 0.16 ? easeOutCubic(uw / 0.16) : Math.pow(1 - (uw - 0.16) / 0.84, 1.3));
          var dirX = Math.cos(wisp.angle);
          var dirY = Math.sin(wisp.angle);
          var perpX = -dirY;
          var perpY = dirX;
          ctx.save();
          ctx.beginPath();
          for (var i = 0; i <= 14; i += 1) {
            var frac = i / 14;
            var d = frac * wisp.length * (0.28 + 0.72 * easeOutCubic(uw));
            var lat = Math.sin(frac * Math.PI * wisp.freq + wisp.phase + uw * 3.0) * wisp.curlAmp * frac;
            var px = burst.x + dirX * d + perpX * lat;
            var py = burst.y + dirY * d + perpY * lat;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.strokeStyle = w % 2 === 0
            ? 'rgba(45, 212, 191, ' + (0.84 * wa).toFixed(3) + ')'
            : 'rgba(167, 139, 250, ' + (0.78 * wa).toFixed(3) + ')';
          ctx.lineWidth = 2.1 * (1 - uw * 0.4);
          ctx.lineCap = 'round';
          ctx.stroke();
          ctx.restore();
        }
      }
      // 3. Bioluminescent Phantasm spores
      if (burst.droplets && burst.droplets.length > 0) {
        for (var di = 0; di < burst.droplets.length; di += 1) {
          var dr = burst.droplets[di];
          if (t > dr.life) continue;
          if (dtFrames > 0) {
            dr.vx *= Math.pow(0.91, dtFrames);
            dr.vy *= Math.pow(0.91, dtFrames);
            dr.x += dr.vx * dtFrames;
            dr.y += dr.vy * dtFrames;
          }
          var da = Math.pow(1 - clamp(t / dr.life, 0, 1), 1.3);
          ctx.fillStyle = di % 2 === 0
            ? 'rgba(45, 212, 191, ' + (0.85 * da).toFixed(3) + ')'
            : 'rgba(245, 196, 81, ' + (0.82 * da).toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(dr.x, dr.y, Math.max(0.8, dr.r * 0.78), 0, Math.PI * 2);
          ctx.fill();
        }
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

        if (b.variant === 'beast-claw-slash') {
          drawShockwaveRing(b, t);
          drawAerosolMist(b, t, dtFrames);
          drawBallisticDroplets(b, t, dtFrames);
          drawBeastClawBurst(b, t, dtFrames);
        } else if (b.variant === 'astral-call-beyond') {
          drawAstralCallBeyondBurst(b, t, dtFrames);
        } else if (b.variant === 'augur-abyssal-surge') {
          drawAugurAbyssalBurst(b, t, dtFrames);
        } else {
          drawShockwaveRing(b, t);
          drawAerosolMist(b, t, dtFrames);
          drawCaryllWhisper(b, t);
          drawIchorWisps(b, t);
          drawBallisticDroplets(b, t, dtFrames);
          drawColdSteelSlashAndSparks(b, t, dtFrames);
        }

        remaining.push(b);
      }
      bursts = remaining;
    }

    function tick(rafTimestamp) {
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

      // Render frame immediately for zero-latency impact, then drive physics via rAF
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
        if (next.clickVariant !== undefined || next.clickPalette !== undefined) {
          clickVariant = resolveClickVariant(clickPalette, next.clickVariant);
        }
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
        clickVariant: clickVariant,
        clickPalette: clickPalette ? { ...clickPalette } : null,
        paletteResolved: {
          variant: clickVariant,
          sigil: (clickPalette && clickPalette.sigil) || clickVariant,
        },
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
      if (G && G.__orcaBloodClickFx === ctl) {
        safe(function () { delete G.__orcaBloodClickFx; });
      }
      if (win && win !== G && win.__orcaBloodClickFx === ctl) {
        safe(function () { delete win.__orcaBloodClickFx; });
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
      G.__orcaBloodClickFx = ctl;
    }
    if (win && typeof win === 'object' && win !== G) {
      win.__orcaBloodClickFx = ctl;
    }

    return ctl;
  }

  return {
    CANVAS_ID: CANVAS_ID,
    RENDER_MODE: RENDER_MODE,
    MAX_CONCURRENT_BURSTS: MAX_CONCURRENT_BURSTS,
    MAX_TOTAL_PARTICLES: MAX_TOTAL_PARTICLES,
    createBloodClickFxController: createBloodClickFxController,
  };
});
