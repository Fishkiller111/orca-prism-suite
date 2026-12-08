/*
 * Vendored & adapted visual engine from RMvdesi/obsidian-prism
 * (native-plugin/vendor/effort-slider/upstream-client.js)
 *
 * Upstream Credits:
 * - Obsidian Prism — https://github.com/RMvdesi/obsidian-prism
 *   Copyright (C) 2026 RMvdesi (GPL-3.0-only)
 * - antigravity-Codex-Claude-effort-slider — https://github.com/LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider
 *   Copyright (c) 2026 月上寒 (LLYSH-HANNARI) (MIT License, GPL-3.0 compatible)
 *
 * Modification (2026-12-08): Extracted the pure starfield particle math, color/gradient
 * resolvers, continuous braking motion physics, and Claude pixel-matrix dither renderer
 * into a zero-side-effect UMD module (`__agEffortVisuals`) for Orca Prism Suite.
 * Modification (2026-12-09): Added optional `customStops` theme color override parameter to
 * `fillColorFor`, `fillBackgroundFor`, and `valueColorFor` while preserving default behavior.
 */
(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module && typeof module.exports === 'object') {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.__agEffortVisuals = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (globalRoot) {
  'use strict';

  var _F = Object.freeze;
  var KNOB_RADIUS = 15;
  var ENERGY_START = 0;
  var ENERGY_END = 0.5;
  var CLAUDE_CELL = 30 / 6;
  var CLAUDE_SWEEP_MS = 1600;

  var MOTION = _F({ maxSpeed: 3.2, accel: 28, decel: 18, snapEps: 0.0015, velEps: 0.01 });
  var MOTION_REDUCED = _F({ maxSpeed: 1e6, accel: 1e9, decel: 1e9, snapEps: 1e-4, velEps: 1e6 });
  var MOTION_FAST = _F({ maxSpeed: 18, accel: 260, decel: 180, snapEps: 0.002, velEps: 0.04 });

  var PARTICLE_COUNT = 22;
  var _SF_MEAN = 1.5;
  var _SF_SPR = 0.08;
  var STARFIELD_MIN = 0.5;
  var GOLDEN_RATIO = 0.6180339887498949;
  var MAX_SPEED_FACTOR = 2;

  function clamp01(v) {
    var n = Number(v);
    return !Number.isFinite(n) || n <= 0 ? 0 : n >= 1 ? 1 : n;
  }

  function clampAbs(v, l) {
    var m = Math.max(0, Number(l) || 0);
    var n = Number(v) || 0;
    return n > m ? m : n < -m ? -m : n;
  }

  function isClaudeModel(name) {
    return typeof name === 'string' && /\bclaude\b|sonnet|opus|haiku/i.test(name);
  }

  function isOffLevel(text) {
    if (text === null || text === undefined) return false;
    if (typeof text === 'object') return isOffLevel(text.id || text.name || text.effort || text.label || '');
    return /^(?:off|none|disabled|0|关闭|關閉|关|關|不推理|无|無)$/.test(String(text).trim().toLowerCase());
  }

  function resolvePrismAccentTone(doc, win) {
    try {
      var d = doc || (win && win.document) || (typeof document !== 'undefined' ? document : null);
      var r = d && d.documentElement;
      var ac = (r && r.getAttribute && r.getAttribute('data-ag-cs-accent')) || '';
      return ac === 'mono' || ac === 'amber' || ac === 'iris' || ac === 'cobalt' ? ac : 'follow';
    } catch {
      return 'follow';
    }
  }

  function knobOffsetOf(pct, radiusPx) {
    var p = clamp01(pct);
    var r = typeof radiusPx === 'number' && Number.isFinite(radiusPx) ? radiusPx : KNOB_RADIUS;
    return 'calc(' + r + 'px + (100% - ' + r * 2 + 'px) * ' + p + ')';
  }

  function motionSettled(state, params) {
    if (!state) return true;
    var cfg = params || MOTION;
    var dist = Math.abs((Number(state.target) || 0) - (Number(state.x) || 0));
    var vel = Math.abs(Number(state.v) || 0);
    return dist <= cfg.snapEps && vel <= cfg.velEps;
  }

  function motionStep(state, dtSeconds, params) {
    if (!state) return;
    var cfg = params || MOTION;
    var dt = Number(dtSeconds);
    if (!Number.isFinite(dt) || dt <= 0) return;
    if (dt > 0.05) dt = 0.05;
    var target = clamp01(state.target);
    var x = clamp01(state.x);
    var v = Number(state.v) || 0;
    var diff = target - x;
    var dist = Math.abs(diff);
    if (dist <= cfg.snapEps && Math.abs(v) <= cfg.velEps) {
      state.x = target;
      state.v = state.a = 0;
      return;
    }
    var dir = diff >= 0 ? 1 : -1;
    var a = v * dir >= 0 && (v * v) / (2 * cfg.decel) >= dist ? -dir * cfg.decel : dir * cfg.accel;
    var nextV = clampAbs(v + a * dt, cfg.maxSpeed);
    var nextX = x + nextV * dt;
    if ((target - x) * (target - nextX) <= 0 && Math.abs(nextV) <= cfg.maxSpeed) {
      state.x = target;
      state.v = state.a = 0;
      return;
    }
    state.a = a;
    if (nextX <= 0) {
      state.v = Math.max(0, nextV);
      state.x = 0;
    } else if (nextX >= 1) {
      state.v = Math.min(0, nextV);
      state.x = 1;
    } else {
      state.v = nextV;
      state.x = nextX;
    }
  }

  function starHash01(index, salt) {
    var value = ((index + 1) * (salt || 1) * 2654435761) % 4294967296;
    return ((value >>> 8) % 1000) / 1000;
  }

  var PARTICLES = (function () {
    var count = PARTICLE_COUNT;
    var out = [];
    var byPhase = [];
    for (var i = 0; i < count; i += 1) {
      var b = STARFIELD_MIN + (1 - STARFIELD_MIN) * starHash01(i, 61);
      var sz = 1.5 + 1.7 * starHash01(i, 79);
      var halo = 3.5 + 4.5 * starHash01(i, 83);
      out.push({
        id: i,
        y: 0,
        phase: ((i + 1) * GOLDEN_RATIO) % 1,
        threshold: i / count,
        brightness: Math.round(b * 1000) / 1000,
        size: Math.round(sz * 100) / 100,
        halo: Math.round(halo * 10) / 10,
      });
      byPhase.push(i);
    }
    byPhase.sort(function (a, b) {
      return out[a].phase - out[b].phase;
    });
    var slots = [10, 21, 1, 8, 19, 6, 17, 4, 15, 2, 13, 20, 0, 11, 18, 9, 16, 7, 14, 5, 12, 3];
    for (var r = 0; r < count; r += 1) {
      out[byPhase[r]].y = Math.round((8 + (slots[r] / (count - 1)) * 84) * 100) / 100;
    }
    for (var j = 0; j < count; j += 1) _F(out[j]);
    return _F(out);
  })();

  function energyForPct(pct, startOverride) {
    var p = clamp01(pct);
    var start = typeof startOverride === 'number' && Number.isFinite(startOverride) ? clamp01(startOverride) : ENERGY_START;
    if (p <= start || start >= 1) return 0;
    return clamp01((p - start) / (1 - start));
  }

  function speedFor(pct, startOverride) {
    var e = energyForPct(pct, startOverride);
    return Math.min(MAX_SPEED_FACTOR, Math.max(0.35, 2 * e));
  }

  function claudeIntensityFor(pct, startOverride) {
    var e = energyForPct(pct, startOverride);
    if (e <= 0) return 0;
    return Math.round(Math.pow(e, 1.5) * 1000) / 1000;
  }

  function claudeSpeedFor(pct, startOverride) {
    return speedFor(pct, startOverride) / MAX_SPEED_FACTOR;
  }

  function starDurationFor(starOrIndex, speedFactor) {
    var idx = typeof starOrIndex === 'number' ? starOrIndex : starOrIndex && typeof starOrIndex.id === 'number' ? starOrIndex.id : 0;
    var speed = Math.min(
      MAX_SPEED_FACTOR,
      Math.max(0.35, typeof speedFactor === 'number' && Number.isFinite(speedFactor) ? speedFactor : MAX_SPEED_FACTOR)
    );
    return ((_SF_MEAN * MAX_SPEED_FACTOR) / speed) * (1 - _SF_SPR + 2 * _SF_SPR * starHash01(idx, 29));
  }

  function starDelayFor(starOrIndex, duration) {
    var idx = typeof starOrIndex === 'number' ? starOrIndex : starOrIndex && typeof starOrIndex.id === 'number' ? starOrIndex.id : 0;
    var p = PARTICLES[idx];
    var ph = p && typeof p.phase === 'number' ? p.phase : 0;
    var dur = typeof duration === 'number' && duration > 0 ? duration : starDurationFor(idx, MAX_SPEED_FACTOR);
    return -((ph + starHash01(idx, 53) * 0.03) % 1) * dur;
  }

  function starLayerOpacityFor(energyOrPct, startOverride) {
    var e = typeof startOverride === 'number' ? energyForPct(energyOrPct, startOverride) : clamp01(energyOrPct);
    return e <= 0 ? 0 : Math.round((0.6 + 0.4 * e) * 1000) / 1000;
  }

  function parseHexRgb(hex) {
    var n = parseInt(String(hex || '').replace(/^#/, ''), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function mixHex(hexA, hexB, t) {
    var k = clamp01(t);
    var a = parseHexRgb(hexA);
    var b = parseHexRgb(hexB);
    var m = function (i) {
      return Math.round(a[i] + (b[i] - a[i]) * k);
    };
    return '#' + ((1 << 24) | (m(0) << 16) | (m(1) << 8) | m(2)).toString(16).slice(1);
  }

  var TONE_PAL = {
    mono: ['#71717a', '#a1a1aa', '#d4d4d8', ''],
    amber: ['#b45309', '#d97706', '#f59e0b', '#f59e0b'],
    iris: ['#6d28d9', '#8b5cf6', '#a855f7', '#a78bfa'],
    cobalt: ['#1d4ed8', '#2563eb', '#0284c7', '#38bdf8'],
  };

  function normalizeEffortStops(raw) {
    if (!Array.isArray(raw) || raw.length < 3) return null;
    for (var i = 0; i < 3; i += 1) {
      if (typeof raw[i] !== 'string' || !/^#[0-9a-f]{6}$/i.test(raw[i].trim())) return null;
    }
    var hi = typeof raw[3] === 'string' && /^#[0-9a-f]{6}$/i.test(raw[3].trim()) ? raw[3].trim() : raw[1].trim();
    return [raw[0].trim(), raw[1].trim(), raw[2].trim(), hi];
  }

  function fillColorFor(pct, startOverride, endOverride, isClaude, accentOverride, customStops) {
    var p = clamp01(pct);
    var start = typeof startOverride === 'number' && Number.isFinite(startOverride) ? startOverride : ENERGY_START;
    var end = typeof endOverride === 'number' && Number.isFinite(endOverride) ? endOverride : ENERGY_END;
    var tone = accentOverride || resolvePrismAccentTone(null, null);
    var cs = !isClaude && (tone === 'follow' || tone === 'default') ? normalizeEffortStops(customStops) : null;
    var tp =
      tone === 'mono' || (!isClaude && TONE_PAL[tone])
        ? TONE_PAL[tone]
        : cs
          ? cs
          : isClaude
            ? ['#71717a', '#a78bfa', '#704ea2']
            : ['#4d93f8', '#9333ea', '#4c1d95'];
    if (p <= start + 1e-6) return tp[0];
    if (p <= end + 1e-6) return mixHex(tp[0], tp[1], (p - start) / Math.max(1e-6, end - start));
    return mixHex(tp[1], tp[2], (p - end) / Math.max(1e-6, 1 - end));
  }

  function fillBackgroundFor(pct, startOverride, endOverride, isClaude, accentOverride, customStops) {
    var p = clamp01(pct);
    var start = typeof startOverride === 'number' && Number.isFinite(startOverride) ? startOverride : ENERGY_START;
    var end = typeof endOverride === 'number' && Number.isFinite(endOverride) ? endOverride : ENERGY_END;
    var tone = accentOverride || resolvePrismAccentTone(null, null);
    var lg = 'linear-gradient(90deg,';
    if (tone === 'mono') {
      return p <= 0.05
        ? 'rgba(161, 161, 170, 0.22)'
        : lg + ' rgba(113, 113, 122, 0.45) 0%, ' + fillColorFor(p, start, end, false, 'mono') + ' 100%)';
    }
    if (isClaude) {
      return p <= 0.05
        ? 'rgba(142, 118, 192, 0.15)'
        : lg + ' rgba(142, 118, 192, 0.25) 0%, ' + fillColorFor(p, start, end, true, 'follow') + ' 100%)';
    }
    if (TONE_PAL[tone]) {
      return lg + ' ' + TONE_PAL[tone][0] + ' 0%, ' + fillColorFor(p, start, end, false, tone) + ' 100%)';
    }
    var cs = normalizeEffortStops(customStops);
    var c0 = cs ? cs[0] : '#4d93f8';
    var c1 = cs ? cs[1] : '#9333ea';
    if (p <= start + 1e-6) return c0;
    var ec = fillColorFor(p, start, end, false, 'follow', cs);
    var sb = start > 0 ? Math.round((start / p) * 100) : 0;
    var pre = lg + ' ' + c0 + ' 0%,' + (sb > 0 ? ' ' + c0 + ' ' + sb + '%,' : '');
    return p <= end + 1e-6
      ? pre + ' ' + ec + ' 100%)'
      : pre + ' ' + c1 + ' ' + Math.round((end / p) * 100) + '%, ' + ec + ' 100%)';
  }

  function valueColorFor(label, index, count, isMax, hasOffFirst, isClaude, accentOverride, customStops) {
    if (isOffLevel(label)) return '';
    var n = Number(count) || 0;
    if (n <= 1) return '';
    var tone = accentOverride || resolvePrismAccentTone(null, null);
    if (tone === 'mono') return '';
    var tp = !isClaude && TONE_PAL[tone];
    var cs = !isClaude && !tp ? normalizeEffortStops(customStops) : null;
    var lo = isClaude ? '#94a3b8' : tp ? tp[1] : cs ? cs[0] : '#4d93f8';
    var hi = isClaude ? '#c4b5fd' : tp ? tp[3] : cs ? cs[3] : '#8b5cf6';
    if (isMax || index === n - 1) return hi;
    var idx = typeof index === 'number' && index >= 0 ? index : 0;
    var first = hasOffFirst ? 1 : 0;
    if (!tp && idx <= first) return lo;
    if (isClaude && n === 3 && idx === 1) return '#a78bfa';
    return mixHex(lo, hi, clamp01((idx - first) / Math.max(1, n - 1 - first)));
  }

  /* ── Claude Pixel Matrix Dither Engine ─────────────────────────────────── */
  function hash01(a, b, c) {
    var h = (a | 0) * 374761393 + (b | 0) * 668265263 + (c | 0) * 1274126177;
    h = (h ^ (h >>> 13)) * 1274126177;
    h = h ^ (h >>> 16);
    return ((h >>> 0) % 100000) / 100000;
  }

  function ditherAlphaAt(x, w, col, row) {
    var t = clamp01(x / Math.max(1, w));
    var ramp = 0.92 + 0.08 * t;
    var jitter = 0.25 + 0.75 * hash01(col, row, 7);
    return clamp01(ramp * jitter);
  }

  var _DRW = [];
  for (var _r = 0; _r < 6; _r += 1) {
    var _w1 = 3 + ((hash01(0, _r, 47) * 5) | 0);
    var _s1 = (5 + 10 * hash01(0, _r, 43)) / 6.2831853;
    var _w2 = 2 + ((hash01(0, _r, 61) * 4) | 0);
    _DRW.push([_w1, _s1, hash01(0, _r, 53), _w2, _s1 * (_w2 / _w1), hash01(0, _r, 71)]);
  }

  var _ditherLightLut = null;
  function _getLightLut() {
    if (_ditherLightLut) return _ditherLightLut;
    var lut = [];
    var cl = function (v, a, b) {
      return v < a ? a : v > b ? b : (v + 0.5) | 0;
    };
    for (var i = 0; i < 256; i += 1) {
      var tv = (i >> 5) / 7;
      var ov = -40 + (((i >> 2) & 7) / 7) * 96;
      var pv = (i & 3) / 3;
      lut.push(
        'rgb(' +
          cl(187 - 32 * tv + ov + 12 * pv, 124, 240) +
          ',' +
          cl(184 - 46 * tv + (ov < 0 ? ov : ov * 1.05) + 12 * pv, 100, 232) +
          ',' +
          cl(206 + 4 * tv + (ov < 0 ? ov : ov * 0.65) + 8 * pv, 180, 252) +
          ')'
      );
    }
    return (_ditherLightLut = lut);
  }

  function valueNoise(col, row, timeSec, speed, seed) {
    var tt = timeSec * speed + hash01(col, row, seed) * 17;
    var step = Math.floor(tt);
    var f = tt - step;
    var e = f * f * (3 - 2 * f);
    var a = hash01(col, row, (step % 997) + seed * 11);
    var b = hash01(col, row, ((step + 1) % 997) + seed * 11);
    return a + (b - a) * e;
  }

  var mergeCache = null;
  var mergeCacheKey = '';
  function getMergeMap(cols, rows) {
    var key = cols + 'x' + rows;
    if (mergeCache && mergeCacheKey === key) return mergeCache;
    var map = new Uint8Array(cols * rows);
    for (var r = 0; r < rows; r += 1) {
      for (var c = 0; c < cols; c += 1) {
        var i = r * cols + c;
        if (map[i]) continue;
        var h = hash01(c, r, 91);
        if (h < 0.02 && c + 1 < cols && r + 1 < rows && !map[i + 1] && !map[i + cols] && !map[i + cols + 1]) {
          map[i] = 1;
          map[i + 1] = 2;
          map[i + cols] = 2;
          map[i + cols + 1] = 2;
        } else if (h < 0.06 && c + 1 < cols && !map[i + 1]) {
          map[i] = 3;
          map[i + 1] = 2;
        } else if (h < 0.08 && r + 1 < rows && !map[i + cols]) {
          map[i] = 4;
          map[i + cols] = 2;
        }
      }
    }
    mergeCache = map;
    mergeCacheKey = key;
    return map;
  }

  function surfaceIsDark(win, doc) {
    try {
      var d = doc || (typeof document !== 'undefined' ? document : null);
      var w = win || (typeof window !== 'undefined' ? window : globalRoot);
      var r = d && d.documentElement;
      if (!d || !d.body || !w) return true;
      var pt = r && r.getAttribute ? r.getAttribute('data-ag-cs-theme') : '';
      if (pt === 'dark' || pt === 'light') return pt === 'dark';
      if ((r && r.classList.contains('dark')) || d.body.classList.contains('dark')) return true;
      var ps = ((w.getComputedStyle && w.getComputedStyle(d.body).backgroundColor) || '').match(/[\d.]+/g);
      return (
        !ps ||
        ps.length < 3 ||
        (ps.length > 3 && +ps[3] < 0.5) ||
        (0.2126 * ps[0] + 0.7152 * ps[1] + 0.0722 * ps[2]) / 255 < 0.5
      );
    } catch {
      return true;
    }
  }

  var _ditherWashCache = typeof WeakMap === 'function' ? new WeakMap() : null;
  function paintDither(ctx, w, h, dark, progress, timeSec, intensity) {
    if (!ctx) return;
    var _mx = Math.max;
    var _mn = Math.min;
    var _pw = Math.pow;
    var strength = typeof intensity === 'number' ? clamp01(intensity) : 1;
    ctx.clearRect(0, 0, w, h);
    if (strength <= 0 || w <= 0) return;
    var keepRatio = strength >= 1 ? 1 : 0.25 + 0.75 * strength;
    var alphaMul = 0.45 + 0.55 * strength;
    var wash = null;
    var wKey = progress >= 1 ? w + '|' + (dark ? 1 : 0) : '';
    if (wKey && _ditherWashCache) {
      var _wc = _ditherWashCache.get(ctx);
      if (_wc && _wc.k === wKey) wash = _wc.g;
    }
    if (!wash) {
      var k = 1 - progress;
      var s1 = _mx(0, _mn(1, k - 0.08));
      var s2 = _mx(s1, _mn(1, k + 0.18));
      wash = ctx.createLinearGradient(0, 0, w, 0);
      var stops = dark
        ? [
            [0, 'rgba(112,78,162,0)'],
            [s1, 'rgba(112,78,162,0)'],
            [s2, 'rgba(118,84,169,0.3)'],
            [1, 'rgba(116,84,170,0.75)'],
          ]
        : [
            [0, 'rgba(142,118,192,0)'],
            [s1, 'rgba(142,118,192,0)'],
            [s2, 'rgba(142,118,192,0.45)'],
            [1, 'rgba(142,118,192,1)'],
          ];
      for (var si = 0; si < 4; si += 1) wash.addColorStop(stops[si][0], stops[si][1]);
      if (wKey && _ditherWashCache) _ditherWashCache.set(ctx, { k: wKey, g: wash });
    }
    ctx.globalAlpha = strength;
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, w, h);
    var purple = dark ? 'rgb(208,192,246)' : 'rgb(150,130,205)';
    var cell = h / 6 > 0 ? h / 6 : CLAUDE_CELL;
    var cols = Math.ceil(w / cell);
    var rows = 6;
    var front = 1 - progress;
    var lmap = !dark ? getMergeMap(cols, rows) : null;
    var lightLut = !dark ? _getLightLut() : null;
    var size = cell * 0.72;
    for (var col = 0; col < cols; col += 1) {
      var x = col * cell;
      var t = clamp01(x / _mx(1, w));
      var fade = clamp01((t - 0.02) / 0.48);
      for (var row = 0; row < rows; row += 1) {
        if (keepRatio < 1 && hash01(col, row, 101) > keepRatio) continue;
        var base = ditherAlphaAt(x, w, col, row) * alphaMul;
        if (base < 0.05) continue;
        var edgeJit = (hash01(col, row, 31) - 0.5) * 0.05;
        if (t < front + edgeJit) continue;
        var appear = (0.35 + 0.65 * clamp01((t - front - edgeJit) / 0.04)) * (dark ? 1 : alphaMul);
        var rw = _DRW[row];
        var u1 = (t * rw[0] + timeSec * rw[1] + rw[2]) % 1;
        if (u1 < 0) u1 += 1;
        var u2 = (t * rw[3] + timeSec * rw[4] + rw[5]) % 1;
        if (u2 < 0) u2 += 1;
        var p1 = _pw(1 - u1, 2.6 + 3.4 * hash01(col, row, 17));
        var p2 = _pw(1 - u2, 3.4);
        var pulse = _mx(p1, p2 * (0.55 + 0.45 * hash01(col, row, 19))) * 0.85;
        var wAmt = clamp01(pulse * (0.35 + 0.65 * t)) * (0.55 + 0.45 * hash01(col, row, 71));
        if (progress < 0.999) {
          wAmt = _mx(wAmt, clamp01(1 - (t - front) / 0.16) * (0.55 + 0.45 * hash01(col, row, 73)));
        }
        if (!dark) {
          var lt = clamp01((t - 0.05) / 0.2);
          if (lt <= 0) continue;
          var mv = lmap[row * cols + col];
          if (mv === 2 || hash01(col, row, 95) < 0.03) continue;
          var y2 = row * cell;
          var off = (hash01(col, row, 93) - 0.42) * (22 + 66 * t);
          if (off > 0) off *= 1.1;
          var lw = cell * (mv === 3 || mv === 1 ? 2 : 1) * 0.88;
          var lh = cell * (mv === 4 || mv === 1 ? 2 : 1) * 0.88;
          var flicker = valueNoise(col, row, timeSec, 0.9, 83);
          var density = clamp01((t - 0.12) / 0.35);
          var presence = density > 0.9 ? 1 : clamp01((0.2 + 0.8 * density - flicker) / 0.2);
          if (presence <= 0.01) continue;
          var lAlpha = clamp01(lt * appear * presence * (0.7 + 0.3 * (1 - flicker)) * (0.85 + 0.15 * hash01(col, row, 29)));
          ctx.globalAlpha = lAlpha;
          ctx.fillStyle =
            lightLut[
              (_mn(7, (t * 7.99) | 0) << 5) |
                (_mx(0, _mn(7, (((off + 40) / 96) * 7.99) | 0)) << 2) |
                _mn(3, (pulse * 3.99) | 0)
            ];
          ctx.fillRect(x + 0.5, y2 + 0.5, lw, lh);
          if (wAmt > 0.03) {
            ctx.globalAlpha = _mn(1, (lAlpha / alphaMul) * (0.12 + 0.88 * wAmt));
            ctx.fillStyle = 'rgb(247,243,255)';
            var ins = lw * 0.14;
            ctx.fillRect(x + 0.5 + ins, y2 + 0.5 + ins, lw - ins * 2, lh - ins * 2);
          }
          continue;
        }
        var flick = valueNoise(col, row, timeSec, 1.5, 5);
        var gap = 0.6 + 0.4 * clamp01((flick - (1 - fade) * 0.5) / 0.3);
        var vis = clamp01((t - 0.2) / 0.18);
        var baseAlpha = 0.04 + 0.96 * vis + 0.06 * clamp01((flick - 0.5) / 0.5) * (1 - vis);
        var gridAlpha = clamp01(base * baseAlpha * gap * appear * 1.15 * (0.9 + 0.1 * hash01(col, row, 29)));
        if (gridAlpha < 0.008) continue;
        var y = row * cell;
        ctx.globalAlpha = _mn(1, gridAlpha * 0.55);
        ctx.fillStyle = purple;
        ctx.fillRect(x + 0.5, y + 0.5, size, size);
        if (wAmt > 0.03) {
          ctx.globalAlpha = _mn(1, (gridAlpha / alphaMul) * (0.1 + 0.72 * wAmt));
          ctx.fillStyle = 'rgb(220, 204, 255)';
          ctx.fillRect(x + 0.5, y + 0.5, size, size);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  return _F({
    KNOB_RADIUS: KNOB_RADIUS,
    PARTICLE_COUNT: PARTICLE_COUNT,
    PARTICLES: PARTICLES,
    CLAUDE_CELL: CLAUDE_CELL,
    CLAUDE_SWEEP_MS: CLAUDE_SWEEP_MS,
    MOTION: MOTION,
    MOTION_FAST: MOTION_FAST,
    MOTION_REDUCED: MOTION_REDUCED,
    clamp01: clamp01,
    isClaudeModel: isClaudeModel,
    isOffLevel: isOffLevel,
    knobOffsetOf: knobOffsetOf,
    motionSettled: motionSettled,
    motionStep: motionStep,
    starHash01: starHash01,
    energyForPct: energyForPct,
    speedFor: speedFor,
    claudeIntensityFor: claudeIntensityFor,
    claudeSpeedFor: claudeSpeedFor,
    starDurationFor: starDurationFor,
    starDelayFor: starDelayFor,
    starLayerOpacityFor: starLayerOpacityFor,
    fillColorFor: fillColorFor,
    fillBackgroundFor: fillBackgroundFor,
    valueColorFor: valueColorFor,
    paintDither: paintDither,
    surfaceIsDark: surfaceIsDark,
  });
});
