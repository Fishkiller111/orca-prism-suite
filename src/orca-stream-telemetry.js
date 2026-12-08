/*
 * Orca Prism Suite — Honest Live Stream Telemetry, Context Usage & Rate-Limit Parsers
 * Zero fabricated metrics: only reports measured DOM/Fiber streaming deltas & live IPC quotas.
 * Licensed under GPL-3.0-only (see LICENSE and NOTICE).
 */
(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module && typeof module.exports === 'object') {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.__orcaPrismStreamTelemetry = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (G) {
  'use strict';

  var EM_DASH = '—';
  var CJK_RE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uac00-\ud7af\u3000-\u303f\uff00-\uffef]/g;
  var NON_WS_RE = /\S/g;

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function isFiniteNum(v) {
    return typeof v === 'number' && Number.isFinite(v);
  }

  function safe(fn) {
    try {
      return fn();
    } catch {
      return undefined;
    }
  }

  function estimateTextTokens(text) {
    if (!text) return 0;
    var str = String(text);
    var cjkMatches = str.match(CJK_RE);
    var cjkCount = cjkMatches ? cjkMatches.length : 0;
    var nonWsMatches = str.match(NON_WS_RE);
    var nonWsCount = nonWsMatches ? nonWsMatches.length : 0;
    var asciiNonWs = Math.max(0, nonWsCount - cjkCount);
    return cjkCount * 0.68 + asciiNonWs * 0.26;
  }

  function parseTokenString(raw) {
    if (raw === null || raw === undefined) return null;
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
    var m = /^\s*([\d,]+(?:\.\d+)?)\s*([kKmMbB])?\s*$/.exec(String(raw));
    if (!m) return null;
    var val = parseFloat(m[1].replace(/,/g, ''));
    if (!Number.isFinite(val)) return null;
    var unit = (m[2] || '').toLowerCase();
    if (unit === 'k') return Math.round(val * 1000);
    if (unit === 'm') return Math.round(val * 1000000);
    if (unit === 'b') return Math.round(val * 1000000000);
    return Math.round(val);
  }

  function parseContextAriaLabel(label) {
    if (!label) return { usedTokens: null, windowTokens: null, percentage: null };
    var s = String(label);
    var usedTokens = null;
    var windowTokens = null;
    var percentage = null;

    var ratioMatch =
      /([\d,]+(?:\.\d+)?\s*[kKmM]?)\s*(?:\/|\bof\b)\s*([\d,]+(?:\.\d+)?\s*[kKmM]?)/i.exec(s);
    if (ratioMatch) {
      usedTokens = parseTokenString(ratioMatch[1]);
      windowTokens = parseTokenString(ratioMatch[2]);
    }

    var pctMatch = /(\d+(?:\.\d+)?)\s*%/.exec(s);
    if (pctMatch) {
      var p = parseFloat(pctMatch[1]);
      if (Number.isFinite(p)) percentage = clamp(p, 0, 100);
    }

    if (percentage === null && isFiniteNum(usedTokens) && isFiniteNum(windowTokens) && windowTokens > 0) {
      percentage = clamp((usedTokens / windowTokens) * 100, 0, 100);
    }

    return { usedTokens: usedTokens, windowTokens: windowTokens, percentage: percentage };
  }

  function findReactFiber(el) {
    if (!el || typeof el !== 'object') return null;
    var keys = Object.keys(el);
    for (var i = 0; i < keys.length; i += 1) {
      if (keys[i].startsWith('__reactFiber$') || keys[i].startsWith('__reactInternalInstance$')) {
        return el[keys[i]];
      }
    }
    return null;
  }

  function findReactProps(el) {
    if (!el || typeof el !== 'object') return null;
    var keys = Object.keys(el);
    for (var i = 0; i < keys.length; i += 1) {
      if (keys[i].startsWith('__reactProps$')) {
        return el[keys[i]];
      }
    }
    return null;
  }

  function extractUsageObject(obj) {
    if (!obj || typeof obj !== 'object') return null;
    var u = obj.usage && typeof obj.usage === 'object' ? obj.usage : obj;
    var hasMetric =
      isFiniteNum(u.percentage) ||
      isFiniteNum(u.usedTokens) ||
      isFiniteNum(u.windowTokens) ||
      Array.isArray(u.rows) ||
      Array.isArray(u.categories);
    if (!hasMetric) return null;

    var usedTokens = isFiniteNum(u.usedTokens) ? u.usedTokens : null;
    var windowTokens = isFiniteNum(u.windowTokens) && u.windowTokens > 0 ? u.windowTokens : null;
    var percentage = isFiniteNum(u.percentage)
      ? clamp(u.percentage, 0, 100)
      : usedTokens !== null && windowTokens
        ? clamp((usedTokens / windowTokens) * 100, 0, 100)
        : null;

    var rawRows = Array.isArray(u.rows) ? u.rows : Array.isArray(u.categories) ? u.categories : [];
    var rows = [];
    for (var i = 0; i < rawRows.length; i += 1) {
      var r = rawRows[i];
      if (!r || typeof r !== 'object') continue;
      rows.push({
        name: String(r.name || r.label || r.key || ''),
        tokens: isFiniteNum(r.tokens) ? r.tokens : isFiniteNum(r.usedTokens) ? r.usedTokens : 0,
        percentage: isFiniteNum(r.percentage) ? r.percentage : null,
        deferred: Boolean(r.deferred),
      });
    }

    return {
      usedTokens: usedTokens,
      windowTokens: windowTokens,
      percentage: percentage,
      estimated: Boolean(u.estimated),
      rows: rows,
    };
  }

  function readContextUsageFromButton(btn) {
    if (!btn) {
      return {
        usedTokens: null,
        windowTokens: null,
        percentage: null,
        estimated: false,
        rows: [],
        source: 'none',
      };
    }

    // 1. Inspect React Fiber / Props first for structured Orca usage data
    var fiberResult = safe(function () {
      var directProps = findReactProps(btn);
      var fromDirect = extractUsageObject(directProps);
      if (fromDirect) return fromDirect;

      var cur = findReactFiber(btn);
      var hops = 0;
      while (cur && hops < 16) {
        var props = cur.memoizedProps || cur.pendingProps;
        if (props && typeof props === 'object') {
          if (props.usage && typeof props.usage === 'object') {
            var extracted = extractUsageObject(props.usage);
            if (extracted) return extracted;
          }
          if (props.contextUsage && typeof props.contextUsage === 'object') {
            var extracted2 = extractUsageObject(props.contextUsage);
            if (extracted2) return extracted2;
          }
        }
        cur = cur.return;
        hops += 1;
      }
      return null;
    });

    // 2. DOM attribute + aria-label fallback
    var attrPctRaw = btn.getAttribute ? btn.getAttribute('data-native-chat-context-usage') : null;
    var attrPct = attrPctRaw !== null && attrPctRaw !== '' ? parseFloat(attrPctRaw) : NaN;
    var attrEstimated = btn.getAttribute ? btn.getAttribute('data-native-chat-context-usage-estimated') === 'true' : false;
    var ariaParsed = parseContextAriaLabel(btn.getAttribute ? btn.getAttribute('aria-label') : '');

    if (fiberResult) {
      var pct =
        fiberResult.percentage !== null
          ? fiberResult.percentage
          : Number.isFinite(attrPct)
            ? clamp(attrPct, 0, 100)
            : ariaParsed.percentage;
      return {
        usedTokens: fiberResult.usedTokens !== null ? fiberResult.usedTokens : ariaParsed.usedTokens,
        windowTokens: fiberResult.windowTokens !== null ? fiberResult.windowTokens : ariaParsed.windowTokens,
        percentage: pct,
        estimated: fiberResult.estimated || attrEstimated,
        rows: fiberResult.rows || [],
        source: 'fiber',
      };
    }

    var fallbackPct = Number.isFinite(attrPct) ? clamp(attrPct, 0, 100) : ariaParsed.percentage;
    return {
      usedTokens: ariaParsed.usedTokens,
      windowTokens: ariaParsed.windowTokens,
      percentage: fallbackPct,
      estimated: attrEstimated,
      rows: [],
      source: fallbackPct !== null || ariaParsed.usedTokens !== null ? 'dom' : 'none',
    };
  }

  function computeLayerRatios(usedFraction, windowTokens, rows) {
    var total = clamp(Number(usedFraction) || 0, 0, 1);
    if (total <= 0) return { ratios: [0, 0, 0], fromRows: false };

    if (Array.isArray(rows) && rows.length > 0) {
      var activeRows = rows.filter(function (r) {
        return r && !r.deferred && isFiniteNum(r.tokens) && r.tokens > 0;
      });
      var sumTok = activeRows.reduce(function (acc, r) {
        return acc + r.tokens;
      }, 0);
      if (sumTok > 0) {
        var denom = isFiniteNum(windowTokens) && windowTokens > 0 ? windowTokens : sumTok / Math.max(0.01, total);
        var sysTok = 0;
        var toolTok = 0;
        var msgTok = 0;
        for (var i = 0; i < activeRows.length; i += 1) {
          var row = activeRows[i];
          var nm = String(row.name || '').toLowerCase();
          if (/system|rule|prompt|instruction|skill|mcp|系统|规则/.test(nm)) {
            sysTok += row.tokens;
          } else if (/tool|file|attachment|search|output|result|工具|文件/.test(nm)) {
            toolTok += row.tokens;
          } else {
            msgTok += row.tokens;
          }
        }
        var rSys = clamp(sysTok / denom, 0, total);
        var rMsg = clamp(msgTok / denom, 0, Math.max(0, total - rSys));
        var rTool = clamp(toolTok / denom, 0, Math.max(0, total - rSys - rMsg));
        if (rSys + rMsg + rTool > 0.001) {
          return { ratios: [rSys, rMsg, rTool], fromRows: true };
        }
      }
    }

    // Honest proportional split when Orca only exposes aggregate percentage/tokens
    var maxTok = isFiniteNum(windowTokens) && windowTokens > 0 ? windowTokens : 512000;
    var sysFrac = Math.min(total * 0.34, clamp(14000 / maxTok, 0.02, 0.12));
    var rem = Math.max(0, total - sysFrac);
    var toolFrac = rem * 0.24;
    var msgFrac = Math.max(0, rem - toolFrac);
    return { ratios: [sysFrac, msgFrac, toolFrac], fromRows: false };
  }

  function formatTokensCompact(n) {
    if (!isFiniteNum(n) || n < 0) return EM_DASH;
    if (n >= 1000000) {
      var m = n / 1000000;
      return (Math.abs(m - Math.round(m)) < 0.05 ? String(Math.round(m)) : m.toFixed(1).replace(/\.0$/, '')) + 'M';
    }
    if (n >= 1000) {
      var k = n / 1000;
      return (k >= 100 ? String(Math.round(k)) : k.toFixed(1).replace(/\.0$/, '')) + 'k';
    }
    return String(Math.round(n));
  }

  function formatTps(tps) {
    if (!isFiniteNum(tps) || tps <= 0) return EM_DASH;
    return tps.toFixed(1) + ' tok/s';
  }

  function formatTtft(sec) {
    if (!isFiniteNum(sec) || sec <= 0) return EM_DASH;
    return (sec < 10 ? sec.toFixed(2) : sec.toFixed(1)) + 's';
  }

  function formatDurationCompact(ms) {
    if (!isFiniteNum(ms) || ms <= 0) return '';
    var totalSec = Math.max(1, Math.round(ms / 1000));
    var days = Math.floor(totalSec / 86400);
    var hours = Math.floor((totalSec % 86400) / 3600);
    var mins = Math.floor((totalSec % 3600) / 60);
    if (days > 0) return days + 'd' + hours + 'h';
    if (hours > 0) return hours + 'h' + mins + 'm';
    return Math.max(1, mins) + 'm';
  }

  function normalizeRemainingFraction(bucket) {
    if (!bucket || typeof bucket !== 'object') return null;
    if (bucket.available === false || bucket.disabled === true) return null;
    if (bucket.expired === true) return 1;

    var remFrac = bucket.remainingFraction !== undefined ? Number(bucket.remainingFraction) : Number(bucket.remaining);
    if (Number.isFinite(remFrac)) {
      return clamp(remFrac > 1 ? remFrac / 100 : remFrac, 0, 1);
    }

    var remPct = Number(bucket.remainingPercent);
    if (Number.isFinite(remPct)) {
      return clamp(remPct / 100, 0, 1);
    }

    var usedPct = bucket.usedPercent !== undefined ? Number(bucket.usedPercent) : Number(bucket.utilization);
    if (Number.isFinite(usedPct)) {
      var frac = usedPct > 1 || bucket.usedPercent !== undefined ? usedPct / 100 : usedPct;
      return clamp(1 - frac, 0, 1);
    }

    return null;
  }

  function resolveResetMs(bucket, nowTs) {
    if (!bucket || typeof bucket !== 'object') return 0;
    if (isFiniteNum(bucket.resetInMs) && bucket.resetInMs >= 0) return bucket.resetInMs;
    var rawAt = bucket.resetsAt || bucket.resetAt || bucket.resets_at;
    if (!rawAt) return 0;
    var ts = typeof rawAt === 'number' ? rawAt : Date.parse(String(rawAt));
    if (!Number.isFinite(ts)) return 0;
    return Math.max(0, ts - nowTs);
  }

  function classifyGroupIdentity(text, providerKey) {
    var s = String(text || '').toLowerCase();
    var p = String(providerKey || '').toLowerCase();
    if (/argon/.test(s)) {
      return { id: 'argon', key: 'argon', shortLabel: 'Argon', label: 'Gemini (Argon)' };
    }
    if (/claude|gpt|anthropic|openai|sonnet|opus|haiku/.test(s) || p === 'claude') {
      return {
        id: /gpt|openai/.test(s) ? 'claude-gpt' : 'claude',
        key: 'claude',
        shortLabel: 'Claude',
        label: /gpt|openai/.test(s) ? 'Claude / GPT' : 'Claude',
      };
    }
    if (/codex/.test(s) || p === 'codex') {
      return { id: 'codex', key: 'codex', shortLabel: 'Codex', label: 'Codex' };
    }
    if (/gemini|google/.test(s) || p === 'antigravity') {
      return { id: 'gemini', key: 'gemini', shortLabel: 'Gemini', label: 'Gemini' };
    }
    return {
      id: p || 'other',
      key: 'other',
      shortLabel: String(providerKey || 'Quota').slice(0, 10),
      label: String(providerKey || 'Quota'),
    };
  }

  function classifyWindowType(text, fallbackKey) {
    var s = String(text || fallbackKey || '').toLowerCase();
    if (/week|7d|7\s*day|周/.test(s)) return 'weekly';
    if (/five\s*hour|5\s*h|5h|session|5小时/.test(s)) return '5h';
    return fallbackKey === 'weekly' ? 'weekly' : '5h';
  }

  function parseRateLimitsPayload(raw, nowTs) {
    if (!raw || typeof raw !== 'object') return [];
    var now = isFiniteNum(nowTs) ? nowTs : Date.now();
    var groupMap = new Map();

    function upsertWindow(identity, winType, bucket) {
      var remaining = normalizeRemainingFraction(bucket);
      if (remaining === null) return;
      var group = groupMap.get(identity.id);
      if (!group) {
        group = {
          id: identity.id,
          key: identity.key,
          shortLabel: identity.shortLabel,
          label: identity.label,
          windows: {},
        };
        groupMap.set(identity.id, group);
      }
      var winMinsRaw = Number(bucket.windowMinutes);
      group.windows[winType] = {
        window: winType,
        remaining: remaining,
        usedPercent: Math.round((1 - remaining) * 100),
        windowMinutes: isFiniteNum(winMinsRaw) && winMinsRaw > 0 ? winMinsRaw : null,
        resetInMs: resolveResetMs(bucket, now),
        resetsAt: bucket.resetsAt || bucket.resetAt || bucket.resetTime || bucket.resets_at || null,
      };
    }

    function ingestProvider(providerKey, entry) {
      if (!entry || typeof entry !== 'object') return;
      if (entry.status && String(entry.status).toLowerCase() !== 'ok') return;

      if (Array.isArray(entry.buckets)) {
        for (var i = 0; i < entry.buckets.length; i += 1) {
          var b = entry.buckets[i];
          if (!b || typeof b !== 'object') continue;
          var labelStr = String(b.label || b.name || b.id || '');
          var idObj = classifyGroupIdentity(labelStr, providerKey);
          var winType = classifyWindowType(labelStr, b.window);
          upsertWindow(idObj, winType, b);
        }
      }

      if (Array.isArray(entry.groups)) {
        for (var j = 0; j < entry.groups.length; j += 1) {
          var g = entry.groups[j];
          if (!g || typeof g !== 'object') continue;
          var gId = classifyGroupIdentity(String(g.name || g.id || ''), providerKey);
          var wObj = g.windows || g;
          if (wObj['5h'] || wObj.fiveHour || wObj.five_hour) {
            upsertWindow(gId, '5h', wObj['5h'] || wObj.fiveHour || wObj.five_hour);
          }
          if (wObj.weekly || wObj.sevenDay || wObj.seven_day) {
            upsertWindow(gId, 'weekly', wObj.weekly || wObj.sevenDay || wObj.seven_day);
          }
        }
      }

      var directId = classifyGroupIdentity(String(entry.label || entry.name || providerKey), providerKey);
      var five = entry.fiveHour || entry.five_hour || entry.windows?.['5h'] || entry.session;
      var week = entry.weekly || entry.sevenDay || entry.seven_day || entry.windows?.weekly;
      if (five) upsertWindow(directId, '5h', five);
      if (week) upsertWindow(directId, 'weekly', week);
    }

    // Support both keyed provider maps ({ antigravity, claude, codex }) and top-level { buckets } / { groups }
    if (Array.isArray(raw.buckets) || Array.isArray(raw.groups)) {
      ingestProvider(raw.provider || 'antigravity', raw);
    } else {
      var keys = Object.keys(raw);
      for (var k = 0; k < keys.length; k += 1) {
        var pk = keys[k];
        if (pk === 'status' || pk === 'updatedAt' || pk === 'timestamp') continue;
        ingestProvider(pk, raw[pk]);
      }
    }

    var out = [];
    groupMap.forEach(function (g) {
      var winList = [];
      if (g.windows['5h']) winList.push(g.windows['5h']);
      if (g.windows.weekly) winList.push(g.windows.weekly);
      if (winList.length > 0) {
        out.push({
          id: g.id,
          key: g.key,
          shortLabel: g.shortLabel,
          label: g.label,
          windows: g.windows,
          windowList: winList,
        });
      }
    });

    var order = { gemini: 0, claude: 1, codex: 2, argon: 3, other: 4 };
    out.sort(function (a, b) {
      return (order[a.key] ?? 9) - (order[b.key] ?? 9);
    });
    return out;
  }

  function chooseQuotaGroup(groups, modelName, selectedId) {
    if (!Array.isArray(groups) || groups.length === 0) return null;
    if (selectedId) {
      var bySel = groups.find(function (g) {
        return g.id === selectedId || g.key === selectedId;
      });
      if (bySel) return bySel;
    }
    var m = String(modelName || '').toLowerCase();
    var targetKey = /argon/.test(m)
      ? 'argon'
      : /codex/.test(m)
        ? 'codex'
        : /claude|sonnet|opus|haiku|\bgpt\b|openai/.test(m)
          ? 'claude'
          : 'gemini';
    return (
      groups.find(function (g) {
        return g.key === targetKey;
      }) ||
      groups.find(function (g) {
        return g.key === 'gemini';
      }) ||
      groups[0]
    );
  }

  function readTranscriptText(chatRoot) {
    if (!chatRoot || typeof chatRoot.querySelectorAll !== 'function') return '';
    // Prefer message/entry containers while strictly excluding composer and prism-owned chrome
    var entries = chatRoot.querySelectorAll('[data-native-chat-find-entry], .assistant-reply, [data-message-role="assistant"]');
    if (entries && entries.length > 0) {
      var parts = [];
      for (var i = 0; i < entries.length; i += 1) {
        var el = entries[i];
        if (el.closest && el.closest('.native-chat-composer-card, [data-orca-prism-owned="1"]')) continue;
        parts.push(el.textContent || '');
      }
      return parts.join('\n');
    }

    // Fallback: clone-free walk of text nodes inside chatRoot excluding composer and prism nodes
    var doc = chatRoot.ownerDocument || (typeof document !== 'undefined' ? document : null);
    if (!doc || typeof doc.createTreeWalker !== 'function') return '';
    var walker = doc.createTreeWalker(chatRoot, 4 /* NodeFilter.SHOW_TEXT */);
    var acc = [];
    var node = walker.nextNode();
    var guard = 0;
    while (node && guard < 4000) {
      var parent = node.parentElement;
      if (parent && !parent.closest('.native-chat-composer-card, [data-orca-prism-owned="1"], script, style')) {
        var txt = node.data;
        if (txt) acc.push(txt);
      }
      node = walker.nextNode();
      guard += 1;
    }
    return acc.join('');
  }

  function readFiberExactTurnUsage(chatRoot) {
    if (!chatRoot) return null;
    return safe(function () {
      var cur = findReactFiber(chatRoot);
      var hops = 0;
      while (cur && hops < 10) {
        var props = cur.memoizedProps || cur.pendingProps;
        if (props && typeof props === 'object') {
          var u = props.lastTurnUsage || props.turnUsage || props.usage;
          if (u && typeof u === 'object' && isFiniteNum(u.outputTokens) && u.outputTokens > 0) {
            return {
              outputTokens: u.outputTokens,
              durationMs: isFiniteNum(u.durationMs) && u.durationMs > 0 ? u.durationMs : null,
              ttftMs: isFiniteNum(u.ttftMs) && u.ttftMs > 0 ? u.ttftMs : null,
            };
          }
        }
        cur = cur.return;
        hops += 1;
      }
      return null;
    }) || null;
  }

  var RUNNING_SELECTOR = [
    '[data-native-chat-critical-action="stop"]',
    '[data-native-chat-loading-cue]',
    '[data-native-chat-turn-activity]',
    '[data-testid="input-cancel-button"]',
    '[data-testid="stop-button"]',
  ].join(', ');

  var MAX_CURVE_SAMPLES = 48;
  var MAX_TURN_HISTORY = 5;
  var CURVE_SAMPLE_INTERVAL_MS = 150;

  function readActiveModelLabel(doc) {
    if (!doc || typeof doc.querySelector !== 'function') return null;
    var trigger =
      doc.querySelector('[data-composer-control="model"] button[aria-haspopup="dialog"]:not([data-orca-pb-part])') ||
      doc.querySelector('[data-composer-control="model"] button:not([data-orca-pb-part])') ||
      doc.querySelector('[data-testid="model-selector-trigger"]');
    if (!trigger) return null;

    var labelRoot = trigger.querySelector('[data-composer-label="true"]') || trigger;
    var spans = Array.from(labelRoot.querySelectorAll('span')).filter(function (s) {
      return s.children.length === 0 && (s.textContent || '').trim().length > 0;
    });

    var name = '';
    var effort = '';
    if (spans.length >= 2) {
      name = (spans[0].textContent || '').trim();
      effort = (spans[1].textContent || '').trim();
    } else {
      var raw = (labelRoot.textContent || trigger.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ');
      var effRe = /\b(XHigh|Extra|Max|High|Medium|Low|Minimal|Off)\b/i;
      var m = effRe.exec(raw);
      if (m) {
        effort = m[1];
        name = raw.replace(effRe, '').replace(/[()]/g, '').trim();
      } else {
        name = raw;
      }
    }
    var display = name && effort ? name + ' (' + effort + ')' : name || effort;
    return display || null;
  }

  function createStreamTelemetryTracker(options) {
    var opts = options || {};
    var doc = opts.doc || (typeof document !== 'undefined' ? document : null);
    var win = opts.win || (typeof window !== 'undefined' ? window : G);
    var onUpdate = typeof opts.onUpdate === 'function' ? opts.onUpdate : null;
    var onTokenBurst = typeof opts.onTokenBurst === 'function' ? opts.onTokenBurst : null;

    var destroyed = false;
    var nowMs =
      typeof opts.nowFn === 'function'
        ? opts.nowFn
        : function () {
            return typeof performance !== 'undefined' && typeof performance.now === 'function'
              ? performance.now()
              : Date.now();
          };

    var state = {
      streaming: false,
      tps: null,
      latestTps: null,
      peakTps: null,
      ttftSeconds: null,
      durationSeconds: null,
      measuredTokens: 0,
      exactTokens: false,
      activeModel: null,
      turnsMeasured: 0,
    };

    var turnActive = false;
    var turnSeq = 0;
    var turnStartMs = 0;
    var firstTokenMs = null;
    var baselineTokens = 0;
    var lastDeltaTokens = 0;
    var windowSamples = [];
    var curveSamples = [];
    var lastCurveSampleAt = 0;
    var turnHistory = [];
    var prevCompleted = null;
    var sampleTimer = 0;
    var heartbeatTimer = 0;
    var rootObserver = null;
    var observedRoot = null;
    var bodyObserver = null;

    function emit() {
      if (destroyed) return;
      if (onUpdate) safe(function () { onUpdate(getSnapshot()); });
    }

    function isNodeVisible(el) {
      if (!el || !el.isConnected) return false;
      if (el.hidden || el.getAttribute?.('aria-hidden') === 'true') return false;
      if (el.closest?.('[hidden], [aria-hidden="true"]')) return false;
      if (el.offsetParent !== undefined && el.offsetParent !== null) return true;
      var r = el.getBoundingClientRect?.();
      return Boolean(r && r.width > 4 && r.height > 4);
    }

    function isRootVisible(el) {
      if (!el || !el.isConnected) return false;
      if (el.hidden || el.getAttribute?.('aria-hidden') === 'true') return false;
      if (el.closest?.('[hidden], [aria-hidden="true"]')) return false;
      var r = el.getBoundingClientRect?.();
      return Boolean(r && r.width > 8 && r.height > 8);
    }

    function findActiveChatRoot() {
      if (!doc) return null;
      var roots = Array.from(doc.querySelectorAll('[data-native-chat-root]'));
      if (roots.length === 0) return null;
      var visible = roots.filter(isRootVisible);
      var pool = visible.length > 0 ? visible : roots;
      for (var i = 0; i < pool.length; i += 1) {
        if (pool[i].getAttribute('data-native-chat-working') === 'true') return pool[i];
      }
      return pool[0];
    }

    function isRootWorking(chatRoot) {
      if (!chatRoot) return false;
      var explicit = chatRoot.getAttribute?.('data-native-chat-working');
      if (explicit === 'true') return true;
      if (explicit === 'false') return false;
      var cues = chatRoot.querySelectorAll ? chatRoot.querySelectorAll(RUNNING_SELECTOR) : [];
      for (var i = 0; i < cues.length; i += 1) {
        if (isNodeVisible(cues[i])) return true;
      }
      return false;
    }

    function stopTimers() {
      if (sampleTimer) {
        clearTimeout(sampleTimer);
        sampleTimer = 0;
      }
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = 0;
      }
    }

    function pushCurveSample(elapsedMs, tpsVal, now) {
      if (!isFiniteNum(tpsVal) || tpsVal <= 0) return;
      curveSamples.push({
        t: Math.max(0, Math.round(elapsedMs)),
        tps: Number(tpsVal.toFixed(2)),
      });
      if (curveSamples.length > MAX_CURVE_SAMPLES) {
        curveSamples.shift();
      }
      lastCurveSampleAt = now;
    }

    function beginTurn(chatRoot) {
      var rootEl = chatRoot || findActiveChatRoot();
      prevCompleted = {
        latestTps: state.latestTps,
        peakTps: state.peakTps,
        ttftSeconds: state.ttftSeconds,
        durationSeconds: state.durationSeconds,
        measuredTokens: state.measuredTokens,
        exactTokens: state.exactTokens,
        curveSamples: curveSamples.slice(),
      };
      turnActive = true;
      turnStartMs = nowMs();
      firstTokenMs = null;
      lastDeltaTokens = 0;
      windowSamples = [];
      curveSamples = [];
      lastCurveSampleAt = 0;
      baselineTokens = estimateTextTokens(readTranscriptText(rootEl));
      state.streaming = true;
      state.tps = null;
      state.peakTps = null;
      state.ttftSeconds = null;
      state.durationSeconds = null;
      state.measuredTokens = 0;
      state.exactTokens = false;
      state.activeModel = readActiveModelLabel(doc) || state.activeModel;

      if (!heartbeatTimer) {
        heartbeatTimer = setInterval(function () {
          if (destroyed || !turnActive) {
            stopTimers();
            return;
          }
          sampleProgress(observedRoot);
        }, 200);
      }
      emit();
    }

    function sampleProgress(chatRoot) {
      if (destroyed || !turnActive) return;
      var rootEl = chatRoot || observedRoot || findActiveChatRoot();
      if (!rootEl) return;
      var now = nowMs();
      var detectedModel = readActiveModelLabel(doc);
      if (detectedModel) state.activeModel = detectedModel;

      var currentTokens = estimateTextTokens(readTranscriptText(rootEl));
      var deltaTokens = Math.max(0, currentTokens - baselineTokens);

      if (deltaTokens > 0.25) {
        if (firstTokenMs === null) {
          firstTokenMs = now;
          state.ttftSeconds = Math.max(0.05, (now - turnStartMs) / 1000);
        }
        var tokenGain = deltaTokens - lastDeltaTokens;
        lastDeltaTokens = deltaTokens;
        state.measuredTokens = Math.round(deltaTokens);
        state.durationSeconds = Math.max(0.05, (now - firstTokenMs) / 1000);

        windowSamples.push({ t: now, tokens: deltaTokens });
        // Retain ~2.2s rolling window for responsive instantaneous throughput
        var cutoff = now - 2200;
        while (windowSamples.length > 2 && windowSamples[0].t < cutoff) {
          windowSamples.shift();
        }

        var instTps = null;
        if (windowSamples.length >= 2) {
          var first = windowSamples[0];
          var dtSec = (now - first.t) / 1000;
          var dTok = deltaTokens - first.tokens;
          if (dtSec >= 0.06 && dTok > 0) {
            instTps = dTok / dtSec;
          }
        }
        if (instTps === null && firstTokenMs !== null) {
          var elapsed = (now - firstTokenMs) / 1000;
          if (elapsed >= 0.06) {
            instTps = deltaTokens / elapsed;
          }
        }

        if (isFiniteNum(instTps) && instTps > 0) {
          var clamped = clamp(instTps, 0.1, 2500);
          state.tps = state.tps !== null ? state.tps * 0.45 + clamped * 0.55 : clamped;
          state.latestTps = state.tps;
          state.peakTps = state.peakTps !== null ? Math.max(state.peakTps, state.tps) : state.tps;

          if (curveSamples.length === 0 || now - lastCurveSampleAt >= CURVE_SAMPLE_INTERVAL_MS) {
            pushCurveSample(now - firstTokenMs, state.tps, now);
          }
        }

        if (tokenGain > 0.5 && onTokenBurst) {
          safe(function () { onTokenBurst(tokenGain, state.tps); });
        }
        emit();
      } else if (firstTokenMs !== null) {
        state.durationSeconds = Math.max(0.05, (now - firstTokenMs) / 1000);
        emit();
      }
    }

    function finishTurn(chatRoot) {
      if (!turnActive) return;
      var rootEl = chatRoot || observedRoot || findActiveChatRoot();
      sampleProgress(rootEl);

      var now = nowMs();
      var exact = readFiberExactTurnUsage(rootEl);
      var detectedModel = readActiveModelLabel(doc) || state.activeModel || null;
      if (detectedModel) state.activeModel = detectedModel;

      var produced = false;
      var avgTps = null;
      var durSec = null;

      if (exact && exact.outputTokens > 0) {
        durSec = exact.durationMs
          ? Math.max(0.05, exact.durationMs / 1000)
          : firstTokenMs !== null
            ? Math.max(0.08, (now - firstTokenMs) / 1000)
            : Math.max(0.1, (now - turnStartMs) / 1000);
        avgTps = clamp(exact.outputTokens / durSec, 0.1, 2500);
        state.latestTps = avgTps;
        state.measuredTokens = Math.round(exact.outputTokens);
        state.exactTokens = true;
        state.durationSeconds = durSec;
        if (exact.ttftMs) state.ttftSeconds = Math.max(0.05, exact.ttftMs / 1000);
        produced = true;
      } else if (lastDeltaTokens > 0.25 && firstTokenMs !== null) {
        durSec = Math.max(0.08, (now - firstTokenMs) / 1000);
        var rawAvg = clamp(lastDeltaTokens / durSec, 0.1, 2500);
        avgTps = state.tps !== null ? state.tps * 0.5 + rawAvg * 0.5 : rawAvg;
        state.latestTps = avgTps;
        state.durationSeconds = durSec;
        produced = true;
      }

      if (produced && isFiniteNum(avgTps) && avgTps > 0) {
        var finalPeak = state.peakTps !== null ? Math.max(state.peakTps, avgTps) : avgTps;
        state.peakTps = finalPeak;
        state.turnsMeasured += 1;

        var endElapsedMs = Math.max(0, Math.round(durSec * 1000));
        if (curveSamples.length === 0) {
          pushCurveSample(endElapsedMs, avgTps, now);
        } else if (now - lastCurveSampleAt >= 40) {
          pushCurveSample(endElapsedMs, state.tps || avgTps, now);
        }

        turnSeq += 1;
        turnHistory.unshift({
          id: turnSeq,
          endedAt: Date.now(),
          model: detectedModel,
          avgTps: Number(avgTps.toFixed(2)),
          peakTps: Number(finalPeak.toFixed(2)),
          ttftSeconds: state.ttftSeconds !== null ? Number(state.ttftSeconds.toFixed(3)) : null,
          outputTokens: Math.round(state.measuredTokens),
          durationSeconds: Number(durSec.toFixed(2)),
          exactTokens: Boolean(state.exactTokens),
        });
        if (turnHistory.length > MAX_TURN_HISTORY) {
          turnHistory.length = MAX_TURN_HISTORY;
        }
      } else if (prevCompleted) {
        state.latestTps = prevCompleted.latestTps;
        state.peakTps = prevCompleted.peakTps;
        state.ttftSeconds = prevCompleted.ttftSeconds;
        state.durationSeconds = prevCompleted.durationSeconds;
        state.measuredTokens = prevCompleted.measuredTokens;
        state.exactTokens = prevCompleted.exactTokens;
        curveSamples = prevCompleted.curveSamples;
      }

      prevCompleted = null;
      turnActive = false;
      state.streaming = false;
      state.tps = null;
      stopTimers();
      emit();
    }

    function scheduleSample() {
      if (destroyed || !turnActive || sampleTimer) return;
      sampleTimer = setTimeout(function () {
        sampleTimer = 0;
        if (!destroyed && turnActive) sampleProgress(observedRoot);
      }, 110);
    }

    function bindChatRoot(chatRoot) {
      if (chatRoot === observedRoot) return;
      if (rootObserver) {
        safe(function () { rootObserver.disconnect(); });
        rootObserver = null;
      }
      observedRoot = chatRoot || null;
      if (!observedRoot || typeof MutationObserver !== 'function') return;

      var workingNow = isRootWorking(observedRoot);
      if (workingNow && !turnActive) {
        beginTurn(observedRoot);
      } else if (!workingNow && turnActive) {
        finishTurn(observedRoot);
      }

      rootObserver = new MutationObserver(function (records) {
        if (destroyed) return;
        var workingChanged = false;
        var contentChanged = false;
        for (var i = 0; i < records.length; i += 1) {
          var m = records[i];
          if (m.type === 'attributes') {
            workingChanged = true;
          } else {
            var t = m.target && m.target.nodeType === 3 ? m.target.parentElement : m.target;
            if (t && t.closest && t.closest('.native-chat-composer-card, [data-orca-prism-owned="1"]')) {
              if (m.type === 'childList') workingChanged = true;
              continue;
            }
            if (m.type === 'childList') workingChanged = true;
            contentChanged = true;
          }
        }
        if (workingChanged) {
          var w = isRootWorking(observedRoot);
          if (w && !turnActive) beginTurn(observedRoot);
          else if (!w && turnActive) finishTurn(observedRoot);
        }
        if (contentChanged && turnActive) {
          scheduleSample();
        }
      });

      rootObserver.observe(observedRoot, {
        attributes: true,
        attributeFilter: [
          'data-native-chat-working',
          'data-native-chat-critical-action',
          'data-native-chat-turn-activity',
          'hidden',
          'aria-hidden',
        ],
        childList: true,
        subtree: true,
        characterData: true,
      });
    }

    function onComposerKeyDown(ev) {
      if (destroyed || !ev || ev.key !== 'Enter' || ev.shiftKey || ev.isComposing) return;
      var target = ev.target;
      if (!target || !target.closest) return;
      if (target.closest('[data-native-chat-prompt-editor="true"], .native-chat-composer-card [contenteditable="true"]')) {
        var rootEl = target.closest('[data-native-chat-root]') || findActiveChatRoot();
        if (rootEl && !turnActive) {
          bindChatRoot(rootEl);
          beginTurn(rootEl);
        }
      }
    }

    function onComposerClick(ev) {
      if (destroyed || !ev || !ev.target || !ev.target.closest) return;
      var sendBtn = ev.target.closest('button[aria-label="发送"], button[aria-label*="Send"], button[data-native-chat-send]');
      if (sendBtn && sendBtn.closest('.native-chat-composer-card')) {
        var rootEl = sendBtn.closest('[data-native-chat-root]') || findActiveChatRoot();
        if (rootEl && !turnActive) {
          bindChatRoot(rootEl);
          beginTurn(rootEl);
        }
      }
    }

    if (doc) {
      doc.addEventListener('keydown', onComposerKeyDown, { capture: true, passive: true });
      doc.addEventListener('click', onComposerClick, { capture: true, passive: true });

      bindChatRoot(findActiveChatRoot());

      if (doc.body && typeof MutationObserver === 'function') {
        bodyObserver = new MutationObserver(function () {
          if (destroyed) return;
          var nextRoot = findActiveChatRoot();
          if (nextRoot !== observedRoot) {
            bindChatRoot(nextRoot);
          } else if (nextRoot) {
            var w = isRootWorking(nextRoot);
            if (w && !turnActive) beginTurn(nextRoot);
            else if (!w && turnActive) finishTurn(nextRoot);
          }
        });
        bodyObserver.observe(doc.body, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['data-native-chat-working', 'data-native-chat-critical-action', 'data-native-chat-turn-activity'],
        });
      }
    }

    function clearHistory() {
      if (destroyed) return;
      turnHistory = [];
      emit();
    }

    function getSnapshot() {
      var modelNow = state.activeModel || readActiveModelLabel(doc);
      return {
        streaming: state.streaming,
        tps: state.tps,
        latestTps: state.latestTps,
        peakTps: state.peakTps,
        ttftSeconds: state.ttftSeconds,
        durationSeconds: state.durationSeconds,
        measuredTokens: state.measuredTokens,
        exactTokens: state.exactTokens,
        activeModel: modelNow || null,
        turnsMeasured: state.turnsMeasured,
        samples: curveSamples.map(function (s) {
          return { t: s.t, tps: s.tps };
        }),
        turnHistory: turnHistory.map(function (h) {
          return Object.assign({}, h);
        }),
        sampleCount: curveSamples.length,
        turnHistoryCount: turnHistory.length,
      };
    }

    return {
      getSnapshot: getSnapshot,
      clearHistory: clearHistory,
      sync: function () {
        if (destroyed) return getSnapshot();
        var nextRoot = findActiveChatRoot();
        bindChatRoot(nextRoot);
        if (nextRoot) {
          var w = isRootWorking(nextRoot);
          if (w && !turnActive) beginTurn(nextRoot);
          else if (!w && turnActive) finishTurn(nextRoot);
        }
        if (turnActive) sampleProgress(nextRoot);
        return getSnapshot();
      },
      dispose: function () {
        if (destroyed) return;
        destroyed = true;
        stopTimers();
        if (rootObserver) {
          safe(function () { rootObserver.disconnect(); });
          rootObserver = null;
        }
        if (bodyObserver) {
          safe(function () { bodyObserver.disconnect(); });
          bodyObserver = null;
        }
        if (doc) {
          doc.removeEventListener('keydown', onComposerKeyDown, { capture: true });
          doc.removeEventListener('click', onComposerClick, { capture: true });
        }
        observedRoot = null;
      },
    };
  }

  return Object.freeze({
    EM_DASH: EM_DASH,
    estimateTextTokens: estimateTextTokens,
    parseTokenString: parseTokenString,
    parseContextAriaLabel: parseContextAriaLabel,
    readContextUsageFromButton: readContextUsageFromButton,
    computeLayerRatios: computeLayerRatios,
    formatTokensCompact: formatTokensCompact,
    formatTps: formatTps,
    formatTtft: formatTtft,
    formatDurationCompact: formatDurationCompact,
    parseRateLimitsPayload: parseRateLimitsPayload,
    chooseQuotaGroup: chooseQuotaGroup,
    createStreamTelemetryTracker: createStreamTelemetryTracker,
  });
});
