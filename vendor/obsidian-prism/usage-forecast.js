/*
 * Vendored & adapted linear quota pace & depletion forecast engine from
 * RMvdesi/obsidian-prism (`native-plugin/usage-core.js`).
 *
 * Upstream Credits:
 * - Obsidian Prism — https://github.com/RMvdesi/obsidian-prism
 *   Copyright (C) 2026 RMvdesi (GPL-3.0-only)
 * - ATtacK030130/antigrative-dashboard (v0.9.1)
 *   Copyright (c) 2026 AG Pulse contributors (MIT License, GPL-3.0 compatible)
 *
 * Modification (2026-12-08): Extracted `quotaForecast`, `quotaGroupKind`,
 * `quotaRemaining`, duration formatting, and multi-provider `pickCriticalWindow`
 * into a standalone zero-side-effect UMD module (`__ORCA_PRISM_USAGE_FORECAST__`)
 * supporting Orca `window.api.rateLimits.get()` fields (`usedPercent`,
 * `windowMinutes`, `resetsAt`, `status`, `buckets`) with zero fabricated metrics.
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module && typeof module.exports === 'object') {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.__ORCA_PRISM_USAGE_FORECAST__ = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  var fin = Number.isFinite;
  var isArr = Array.isArray;
  var M = Math;
  var mx = M.max;
  var mn = M.min;
  var fl = M.floor;
  var rd = M.round;

  var FIVE_HOUR_MS = 18e6; // 5 * 3600 * 1000
  var DAY_MS = 864e5;
  var WEEK_MS = 6048e5; // 7 * 86400 * 1000
  var MONTH_MS = 2592e6; // 30 * 86400 * 1000
  var WARMUP_MS = 18e4; // 3 minutes

  var STATUS_RANK = Object.freeze({
    idle: 0,
    ok: 1,
    tight: 2,
    exhaust: 3,
  });

  var PROVIDER_NAMES = Object.freeze({
    claude: 'Claude',
    codex: 'Codex',
    gemini: 'Gemini',
    'gemini-argon': 'Gemini (Argon)',
    antigravity: 'Antigravity',
    cursor: 'Cursor',
    copilot: 'Copilot',
    grok: 'Grok',
    deepseek: 'DeepSeek',
    minimax: 'MiniMax',
    kimi: 'Kimi',
    'opencode-go': 'OpenCode Go',
    zcode: 'ZCode',
    muse: 'Muse',
    other: 'Quota',
  });

  function isObj(v) {
    return Boolean(v && typeof v === 'object' && !isArr(v));
  }

  function numOr(v) {
    return typeof v === 'bigint' ? Number(v) : v;
  }

  function toNum(v) {
    if (typeof v === 'number' || typeof v === 'bigint' || typeof v === 'string') {
      var n = Number(v);
      return fin(n) ? n : 0;
    }
    return 0;
  }

  function isZhLang(lang) {
    if (lang === true) return true;
    var s = String(lang || '').trim().toLowerCase();
    return /^(?:zh|yue)(?:$|[-_])/.test(s);
  }

  function tsToMs(ts) {
    if (!ts) return 0;
    if (typeof ts === 'number') {
      if (!fin(ts) || ts <= 0) return 0;
      return ts > 1e11 ? ts : ts * 1000;
    }
    if (typeof ts === 'string' || typeof ts === 'bigint') {
      var parsed = typeof ts === 'string' ? Date.parse(ts) : NaN;
      if (fin(parsed) && parsed > 0) return parsed;
      var n = toNum(ts);
      return n > 0 ? (n > 1e11 ? n : n * 1000) : 0;
    }
    if (isObj(ts)) {
      var sec = toNum(ts.seconds);
      if (sec > 0) return sec * 1000 + fl(toNum(ts.nanos) / 1e6);
    }
    return 0;
  }

  function normalizeProviderKey(raw) {
    var s = String(raw || '').trim().toLowerCase();
    if (!s) return 'other';
    if (/argon|wtu/.test(s)) return 'gemini-argon';
    if (/opencode/.test(s)) return 'opencode-go';
    if (/antigravity/.test(s)) return 'antigravity';
    if (/gemini/.test(s) && /claude\s*\/\s*gpt|claude and gpt/.test(s)) return 'antigravity';
    if (/cursor/.test(s)) return 'cursor';
    if (/copilot/.test(s)) return 'copilot';
    if (/deepseek/.test(s)) return 'deepseek';
    if (/minimax/.test(s)) return 'minimax';
    if (/kimi|moonshot/.test(s)) return 'kimi';
    if (/grok|xai/.test(s)) return 'grok';
    if (/zcode/.test(s)) return 'zcode';
    if (/muse/.test(s)) return 'muse';
    if (/codex/.test(s) && !/claude/.test(s)) return 'codex';
    if (/claude|anthropic|sonnet|opus|haiku/.test(s)) return 'claude';
    if (/gemini|google/.test(s)) return 'gemini';
    if (/\bgpt\b|openai/.test(s)) return 'codex';
    return 'other';
  }

  function quotaGroupKind(group) {
    if (typeof group === 'string') return normalizeProviderKey(group);
    if (!isObj(group)) return 'other';
    var joined = [
      group.provider,
      group.id,
      group.groupId,
      group.name,
      group.label,
      group.displayName,
      group.windows && group.windows['5h'] && group.windows['5h'].id,
      group.windows && group.windows.weekly && group.windows.weekly.id,
      group.fiveHour && group.fiveHour.id,
      group.weekly && group.weekly.id,
    ]
      .filter(Boolean)
      .join(' ');
    var primary = normalizeProviderKey(joined);
    if (primary !== 'other') return primary;
    if (group.description) {
      var desc = normalizeProviderKey(group.description);
      if (desc !== 'other') return desc;
    }
    return 'other';
  }

  function providerDisplayName(providerKey) {
    var k = normalizeProviderKey(providerKey);
    return PROVIDER_NAMES[k] || String(providerKey || 'Quota');
  }

  function quotaRemaining(bucket) {
    if (!isObj(bucket) || bucket.available === false || bucket.disabled === true) return null;
    if (bucket.expired === true) return 1;

    var rawRem = bucket.remaining !== undefined ? bucket.remaining : bucket.remainingFraction;
    if (rawRem !== undefined && rawRem !== null && rawRem !== '') {
      var r = numOr(rawRem);
      var rn = typeof r === 'number' ? r : typeof r === 'string' && r.trim() ? Number(r) : NaN;
      if (fin(rn)) {
        return mx(0, mn(1, rn > 1 ? rn / 100 : rn));
      }
    }

    if (bucket.remainingPercent !== undefined && bucket.remainingPercent !== null && bucket.remainingPercent !== '') {
      var rp = Number(numOr(bucket.remainingPercent));
      if (fin(rp)) return mx(0, mn(1, rp / 100));
    }

    var rawUsed = bucket.usedPercent !== undefined ? bucket.usedPercent : bucket.utilization;
    if (rawUsed !== undefined && rawUsed !== null && rawUsed !== '') {
      var u = Number(numOr(rawUsed));
      if (fin(u)) {
        var frac = bucket.usedPercent !== undefined || u > 1 ? u / 100 : u;
        return mx(0, mn(1, 1 - frac));
      }
    }

    return null;
  }

  function inferWindowKey(bucket, fallbackKey) {
    var mins = isObj(bucket) ? Number(numOr(bucket.windowMinutes)) : NaN;
    if (fin(mins) && mins > 0) {
      if (mins >= 43200) return 'monthly';
      if (mins >= 4320) return 'weekly';
      if (mins >= 1200) return 'daily';
      return '5h';
    }
    var txt = String((isObj(bucket) ? (bucket.window || bucket.label || bucket.name || bucket.id) : '') || fallbackKey || '').toLowerCase();
    if (/month|30d|月/.test(txt)) return 'monthly';
    if (/week|7d|7\s*day|周|週/.test(txt)) return 'weekly';
    if (/day|24h|1d|日|天/.test(txt)) return 'daily';
    if (/5h|5\s*h|five\s*hour|session|5小时/.test(txt)) return '5h';
    return fallbackKey === 'weekly' || fallbackKey === 'daily' || fallbackKey === 'monthly' ? fallbackKey : '5h';
  }

  function resolveWindowSpanMs(bucket, windowKey) {
    var mins = isObj(bucket) ? Number(numOr(bucket.windowMinutes)) : NaN;
    if (fin(mins) && mins > 0) return mins * 60000;
    var wk = inferWindowKey(bucket, windowKey);
    if (wk === 'monthly') return MONTH_MS;
    if (wk === 'weekly') return WEEK_MS;
    if (wk === 'daily') return DAY_MS;
    return FIVE_HOUR_MS;
  }

  function formatDurationCompact(ms) {
    var v = Number(numOr(ms));
    if (!fin(v) || v <= 0) return '';
    var totalSec = mx(1, rd(v / 1000));
    var d = fl(totalSec / 86400);
    var h = fl((totalSec % 86400) / 3600);
    var m = fl((totalSec % 3600) / 60);
    if (d > 0) return d + 'd ' + h + 'h';
    if (h > 0) return h + 'h ' + m + 'm';
    return mx(1, m) + 'm';
  }

  function formatDuration(ms, lang) {
    var zh = isZhLang(lang);
    var v = Number(numOr(ms));
    if (!fin(v) || v <= 0) return zh ? '即将刷新' : 'Refreshing';
    var totalSec = mx(1, rd(v / 1000));
    var d = fl(totalSec / 86400);
    var h = fl((totalSec % 86400) / 3600);
    var m = fl((totalSec % 3600) / 60);
    if (zh) {
      if (d > 0) return d + '天' + h + '小时';
      if (h > 0) return h + '小时' + m + '分';
      return mx(1, m) + '分钟';
    }
    if (d > 0) return d + 'd ' + h + 'h';
    if (h > 0) return h + 'h ' + m + 'm';
    return mx(1, m) + 'm';
  }

  function paceLabel(status, lang) {
    var zh = isZhLang(lang);
    if (zh) {
      if (status === 'exhaust') return '将耗尽';
      if (status === 'tight') return '偏紧';
      if (status === 'ok') return '充裕';
      return '空闲';
    }
    if (status === 'exhaust') return 'Depleting';
    if (status === 'tight') return 'Tight';
    if (status === 'ok') return 'Healthy';
    return 'Idle';
  }

  function paceLongLabel(status, lang) {
    var zh = isZhLang(lang);
    if (zh) {
      if (status === 'exhaust') return '预计耗尽';
      if (status === 'tight') return '配速偏紧';
      if (status === 'ok') return '配额充裕';
      return '零消耗';
    }
    if (status === 'exhaust') return 'Depleting early';
    if (status === 'tight') return 'Burning fast';
    if (status === 'ok') return 'On track';
    return 'Standby';
  }

  function quotaForecast(bucket, windowKey, nowMs) {
    var rem = quotaRemaining(bucket);
    if (rem === null) return null;

    var now = fin(Number(numOr(nowMs))) ? Number(numOr(nowMs)) : Date.now();
    var wk = inferWindowKey(bucket, windowKey);
    var spanMs = resolveWindowSpanMs(bucket, wk);

    var rawReset = bucket.resetsAt !== undefined
      ? bucket.resetsAt
      : bucket.resetAt !== undefined
        ? bucket.resetAt
        : bucket.resetTime !== undefined
          ? bucket.resetTime
          : bucket.resets_at;

    var resetMs = NaN;
    if (rawReset !== undefined && rawReset !== null && rawReset !== '') {
      var parsed = tsToMs(rawReset);
      if (parsed > 0) resetMs = parsed;
    } else if (fin(Number(numOr(bucket.resetInMs))) && Number(numOr(bucket.resetInMs)) > 0) {
      resetMs = now + Number(numOr(bucket.resetInMs));
    }

    var used = mx(0, 1 - rem);
    var usedPercent = rd(used * 100);

    function makeResult(endRemaining, forecastDrop, willExhaust, exhaustInMs, paceRatio, status, resetAtMs, resetInMs) {
      return {
        window: wk,
        remaining: rem,
        usedPercent: usedPercent,
        endRemaining: endRemaining,
        forecastDrop: forecastDrop,
        willExhaust: willExhaust,
        exhaustInMs: exhaustInMs,
        paceRatio: paceRatio,
        status: status,
        resetAtMs: resetAtMs,
        resetInMs: resetInMs,
      };
    }

    // Missing or expired reset timestamp
    if (!fin(resetMs) || resetMs <= now) {
      var hasReset = fin(resetMs);
      // If reset timestamp is missing and bucket is already exhausted (0% remaining), mark exhaust honestly
      if (!hasReset && rem <= 0.005) {
        return makeResult(0, 0, true, 0, 0, 'exhaust', null, 0);
      }
      return makeResult(rem, 0, false, null, 0, rem < 1 ? 'ok' : 'idle', hasReset ? resetMs : null, 0);
    }

    var leftMs = mx(0, mn(spanMs, resetMs - now));
    var elapsedMs = mx(0, spanMs - leftMs);

    // Zero / near-zero usage or window just started (< 3 min warmup)
    if (used < 0.005 || elapsedMs < WARMUP_MS) {
      if (rem <= 0.005) {
        return makeResult(0, 0, true, 0, 0, 'exhaust', resetMs, leftMs);
      }
      return makeResult(rem, 0, false, null, 0, 'idle', resetMs, leftMs);
    }

    var minElapsedFloor = spanMs >= DAY_MS ? 72e5 : 9e5; // 2h for weekly/daily, 15m for 5h
    var burn = used / mx(elapsedMs, minElapsedFloor);
    var endRem = mx(0, mn(rem, rem - burn * leftMs));
    var ideal = spanMs > 0 ? elapsedMs / spanMs : 0;
    var pace = ideal > 0.02 ? used / ideal : used / 0.02;
    var toZero = burn > 0 ? rem / burn : Infinity;
    var willExhaust = rem <= 0.01 || (toZero < leftMs * 0.95 && used >= 0.06);
    var status = willExhaust
      ? 'exhaust'
      : pace > 1.18 && used >= 0.05
        ? 'tight'
        : used < 0.01
          ? 'idle'
          : 'ok';

    return makeResult(
      endRem,
      mx(0, rem - endRem),
      willExhaust,
      fin(toZero) && willExhaust ? mx(0, rd(toZero)) : null,
      Number(pace.toFixed(2)),
      status,
      resetMs,
      leftMs
    );
  }

  function extractProviderSnapshots(rawRateLimits, nowMs) {
    if (!isObj(rawRateLimits)) return [];
    var now = fin(Number(numOr(nowMs))) ? Number(numOr(nowMs)) : Date.now();
    var out = [];

    function pushWindow(windows, seenKeys, bucket, fallbackKey, fallbackLabel) {
      if (!isObj(bucket)) return;
      var rem = quotaRemaining(bucket);
      if (rem === null) return;
      var wk = inferWindowKey(bucket, fallbackKey);
      var forecast = quotaForecast(bucket, wk, now);
      if (!forecast) return;
      var rawLbl = String(bucket.label || bucket.name || fallbackLabel || wk).trim();
      var winMins = fin(Number(numOr(bucket.windowMinutes))) ? Number(numOr(bucket.windowMinutes)) : null;
      var dedupKey = [rawLbl.toLowerCase(), wk, winMins || '', forecast.usedPercent, forecast.resetAtMs || ''].join('|');
      if (seenKeys.has(dedupKey)) return;
      seenKeys.add(dedupKey);
      windows.push({
        key: wk,
        label: rawLbl,
        remaining: forecast.remaining,
        usedPercent: forecast.usedPercent,
        windowMinutes: winMins,
        resetsAt: bucket.resetsAt || bucket.resetAt || bucket.resetTime || null,
        resetInMs: forecast.resetInMs,
        forecast: forecast,
      });
    }

    function ingestProvider(rawKey, entry) {
      if (!isObj(entry)) return;
      var providerKey = normalizeProviderKey(rawKey);
      var entryStatus = entry.status !== undefined ? String(entry.status).toLowerCase() : 'ok';
      if (entryStatus && entryStatus !== 'ok' && entryStatus !== 'ready' && entryStatus !== 'active') {
        return;
      }

      var windows = [];
      var seenKeys = new Set();
      if (isArr(entry.buckets)) {
        for (var i = 0; i < entry.buckets.length; i += 1) {
          pushWindow(windows, seenKeys, entry.buckets[i], '', '');
        }
      }
      if (isArr(entry.groups)) {
        for (var j = 0; j < entry.groups.length; j += 1) {
          var g = entry.groups[j];
          if (!isObj(g)) continue;
          var gw = isObj(g.windows) ? g.windows : g;
          if (gw['5h'] || gw.fiveHour || gw.five_hour) {
            pushWindow(windows, seenKeys, gw['5h'] || gw.fiveHour || gw.five_hour, '5h', g.name || g.label || '5h');
          }
          if (gw.weekly || gw.sevenDay || gw.seven_day) {
            pushWindow(windows, seenKeys, gw.weekly || gw.sevenDay || gw.seven_day, 'weekly', g.name || g.label || 'Weekly');
          }
        }
      }
      if (isObj(entry.windows)) {
        var wKeys = Object.keys(entry.windows);
        for (var wkIdx = 0; wkIdx < wKeys.length; wkIdx += 1) {
          var k = wKeys[wkIdx];
          pushWindow(windows, seenKeys, entry.windows[k], k, k);
        }
      } else if (isArr(entry.windows)) {
        for (var wa = 0; wa < entry.windows.length; wa += 1) {
          pushWindow(windows, seenKeys, entry.windows[wa], '', '');
        }
      }

      // Only fall back to top-level alias windows if structured buckets/groups/windows yielded none
      if (windows.length === 0) {
        if (entry.fiveHour || entry.five_hour || entry.session) {
          pushWindow(windows, seenKeys, entry.fiveHour || entry.five_hour || entry.session, '5h', '5h');
        }
        if (entry.weekly || entry.sevenDay || entry.seven_day) {
          pushWindow(windows, seenKeys, entry.weekly || entry.sevenDay || entry.seven_day, 'weekly', 'Weekly');
        }
        if (entry.daily) {
          pushWindow(windows, seenKeys, entry.daily, 'daily', 'Daily');
        }
        if (entry.monthly) {
          pushWindow(windows, seenKeys, entry.monthly, 'monthly', 'Monthly');
        }
        if (entry.primary) {
          pushWindow(windows, seenKeys, entry.primary, '5h', 'Primary');
        }
        if (entry.secondary) {
          pushWindow(windows, seenKeys, entry.secondary, 'weekly', 'Secondary');
        }
        if (windows.length === 0 && quotaRemaining(entry) !== null) {
          pushWindow(windows, seenKeys, entry, entry.window || 'weekly', entry.label || providerDisplayName(providerKey));
        }
      }

      if (windows.length === 0) return;

      var worstForecast = null;
      var lowestWin = null;
      for (var w = 0; w < windows.length; w += 1) {
        var cur = windows[w];
        if (!lowestWin || cur.remaining < lowestWin.remaining) {
          lowestWin = cur;
        }
        if (
          !worstForecast ||
          (STATUS_RANK[cur.forecast.status] || 0) > (STATUS_RANK[worstForecast.status] || 0) ||
          ((STATUS_RANK[cur.forecast.status] || 0) === (STATUS_RANK[worstForecast.status] || 0) &&
            cur.remaining < worstForecast.remaining)
        ) {
          worstForecast = cur.forecast;
        }
      }

      out.push({
        provider: providerKey,
        rawKey: String(rawKey || providerKey),
        label: providerDisplayName(providerKey),
        windows: windows,
        lowestRemaining: lowestWin ? lowestWin.remaining : 1,
        criticalWindow: lowestWin,
        worstForecast: worstForecast,
        status: worstForecast ? worstForecast.status : 'idle',
      });
    }

    if (isArr(rawRateLimits.buckets) || isArr(rawRateLimits.groups)) {
      ingestProvider(rawRateLimits.provider || 'antigravity', rawRateLimits);
    } else {
      var keys = Object.keys(rawRateLimits);
      for (var p = 0; p < keys.length; p += 1) {
        var pk = keys[p];
        if (pk === 'status' || pk === 'updatedAt' || pk === 'timestamp') continue;
        ingestProvider(pk, rawRateLimits[pk]);
      }
    }

    return out;
  }

  function pickCriticalWindow(input, nowMs) {
    if (!input) return null;
    var candidates = [];

    if (isArr(input)) {
      for (var i = 0; i < input.length; i += 1) {
        var item = input[i];
        if (!isObj(item)) continue;
        if (isArr(item.windows)) {
          for (var j = 0; j < item.windows.length; j += 1) {
            var w = item.windows[j];
            if (!isObj(w) || !w.forecast) continue;
            candidates.push({
              provider: item.provider || normalizeProviderKey(item.rawKey || item.label),
              label: item.label || providerDisplayName(item.provider),
              windowKey: w.key || w.forecast.window,
              windowLabel: w.label || w.key || w.forecast.window,
              remaining: w.remaining,
              usedPercent: w.usedPercent,
              resetInMs: w.resetInMs || 0,
              forecast: w.forecast,
              status: w.forecast.status,
            });
          }
        } else if (item.forecast && typeof item.remaining === 'number') {
          candidates.push(item);
        } else {
          var fc = quotaForecast(item, item.window || '5h', nowMs);
          if (fc) {
            var pk = normalizeProviderKey(item.provider || item.label || item.name);
            candidates.push({
              provider: pk,
              label: providerDisplayName(pk),
              windowKey: fc.window,
              windowLabel: item.label || fc.window,
              remaining: fc.remaining,
              usedPercent: fc.usedPercent,
              resetInMs: fc.resetInMs,
              forecast: fc,
              status: fc.status,
            });
          }
        }
      }
    } else if (isObj(input)) {
      return pickCriticalWindow(extractProviderSnapshots(input, nowMs), nowMs);
    }

    if (candidates.length === 0) return null;

    candidates.sort(function (a, b) {
      // Primary: lowest remaining percentage
      if (a.remaining !== b.remaining) return a.remaining - b.remaining;
      // Secondary: highest forecast severity (exhaust > tight > ok > idle)
      var ra = STATUS_RANK[a.status] || 0;
      var rb = STATUS_RANK[b.status] || 0;
      if (ra !== rb) return rb - ra;
      // Tertiary: prefer windows with a known upcoming reset time
      var aHasReset = a.resetInMs > 0 ? 1 : 0;
      var bHasReset = b.resetInMs > 0 ? 1 : 0;
      if (aHasReset !== bHasReset) return bHasReset - aHasReset;
      return (a.resetInMs || Infinity) - (b.resetInMs || Infinity);
    });

    return candidates[0];
  }

  return Object.freeze({
    STATUS_RANK: STATUS_RANK,
    tsToMs: tsToMs,
    normalizeProviderKey: normalizeProviderKey,
    providerDisplayName: providerDisplayName,
    quotaGroupKind: quotaGroupKind,
    quotaRemaining: quotaRemaining,
    inferWindowKey: inferWindowKey,
    resolveWindowSpanMs: resolveWindowSpanMs,
    quotaForecast: quotaForecast,
    formatDuration: formatDuration,
    formatDurationCompact: formatDurationCompact,
    paceLabel: paceLabel,
    paceLongLabel: paceLongLabel,
    extractProviderSnapshots: extractProviderSnapshots,
    pickCriticalWindow: pickCriticalWindow,
  });
});
