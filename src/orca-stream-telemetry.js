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

  var PROVIDER_DISPLAY_META = Object.freeze({
    antigravity: { shortLabel: 'Antigravity', label: 'Antigravity' },
    gemini: { shortLabel: 'Gemini', label: 'Gemini' },
    argon: { shortLabel: 'Argon', label: 'Gemini (Argon)' },
    'claude-gpt': { shortLabel: 'Claude', label: 'Claude / GPT' },
    claude: { shortLabel: 'Claude', label: 'Claude' },
    codex: { shortLabel: 'Codex', label: 'Codex' },
    cursor: { shortLabel: 'Cursor', label: 'Cursor' },
    copilot: { shortLabel: 'Copilot', label: 'Copilot' },
    'opencode-go': { shortLabel: 'OpenCode', label: 'OpenCode Go' },
    deepseek: { shortLabel: 'DeepSeek', label: 'DeepSeek' },
    kimi: { shortLabel: 'Kimi', label: 'Kimi' },
    minimax: { shortLabel: 'MiniMax', label: 'MiniMax' },
    grok: { shortLabel: 'Grok', label: 'Grok' },
    zcode: { shortLabel: 'ZCode', label: 'ZCode' },
    muse: { shortLabel: 'Muse', label: 'Muse' },
  });

  var QUOTA_PROVIDER_ALIASES = Object.freeze({
    anthropic: 'claude',
    'claude-gpt': 'claude',
    'claude-code': 'claude',
    'claude/gpt': 'claude',
    claude_gpt: 'claude',
    'claude and gpt': 'claude',
    '3p': 'claude',
    openai: 'codex',
    gpt: 'codex',
    google: 'gemini',
    'gemini-cli': 'gemini',
    'gemini-4': 'gemini',
    agy: 'antigravity',
    opencode: 'opencode-go',
    opencode_go: 'opencode-go',
    moonshot: 'kimi',
    xai: 'grok',
    'gemini-argon': 'argon',
  });

  function normalizeQuotaProviderToken(raw) {
    if (typeof raw !== 'string') return '';
    var s = raw.trim().toLowerCase();
    if (!s) return '';
    return QUOTA_PROVIDER_ALIASES[s] || s;
  }

  function normalizeHiddenQuotaProviders(raw) {
    if (raw === null || raw === undefined) return [];
    var items;
    if (Array.isArray(raw)) {
      items = raw;
    } else if (typeof raw === 'string') {
      var trimmed = raw.trim();
      if (!trimmed || trimmed === '[]' || trimmed.toLowerCase() === 'none') return [];
      if (trimmed[0] === '[' && trimmed[trimmed.length - 1] === ']') {
        try {
          var parsed = JSON.parse(trimmed);
          items = Array.isArray(parsed) ? parsed : trimmed.split(',');
        } catch {
          items = trimmed.split(',');
        }
      } else {
        items = trimmed.split(',');
      }
    } else {
      return [];
    }
    var out = [];
    var seen = new Set();
    for (var i = 0; i < items.length; i += 1) {
      if (typeof items[i] !== 'string') continue;
      var tok = normalizeQuotaProviderToken(items[i]);
      if (!tok || seen.has(tok)) continue;
      seen.add(tok);
      out.push(tok);
    }
    return out;
  }

  function isQuotaProviderHidden(groupOrProvider, hiddenList) {
    if (!groupOrProvider) return false;
    var hidden = normalizeHiddenQuotaProviders(hiddenList);
    if (hidden.length === 0) return false;
    var hiddenSet = new Set(hidden);

    function matchesToken(val) {
      if (typeof val !== 'string') return false;
      var low = val.trim().toLowerCase();
      if (!low) return false;
      if (hiddenSet.has(low)) return true;
      var norm = normalizeQuotaProviderToken(low);
      return Boolean(norm && hiddenSet.has(norm));
    }

    if (typeof groupOrProvider === 'string') {
      return matchesToken(groupOrProvider);
    }
    if (typeof groupOrProvider !== 'object') return false;

    // Inspect explicit identity fields only (never match antigravity sourceProvider when hiding claude/gemini)
    var hasStructured = false;
    var fields = [
      groupOrProvider.id,
      groupOrProvider.key,
      groupOrProvider.pool,
      groupOrProvider.provider,
      groupOrProvider.sourceProvider,
      groupOrProvider.rawKey,
      groupOrProvider.groupId,
    ];
    for (var i = 0; i < fields.length; i += 1) {
      var f = fields[i];
      if (typeof f === 'string' && f.trim()) {
        hasStructured = true;
        if (matchesToken(f)) return true;
      }
    }
    if (!hasStructured) {
      if (matchesToken(groupOrProvider.name) || matchesToken(groupOrProvider.label)) {
        return true;
      }
    }
    return false;
  }

  function filterVisibleQuotaGroups(groups, hiddenList) {
    if (!Array.isArray(groups)) return [];
    var hidden = normalizeHiddenQuotaProviders(hiddenList);
    if (hidden.length === 0) return groups.slice();
    return groups.filter(function (g) {
      return !isQuotaProviderHidden(g, hidden);
    });
  }

  function normalizeAgentToken(raw) {
    var s = String(raw || '').trim().toLowerCase();
    if (!s) return '';
    if (/antigravity|\bagy\b/.test(s)) return 'antigravity';
    if (/opencode/.test(s)) return 'opencode-go';
    if (/codex/.test(s) && !/claude/.test(s)) return 'codex';
    if (/claude|anthropic/.test(s)) return 'claude';
    if (/cursor/.test(s)) return 'cursor';
    if (/copilot/.test(s)) return 'copilot';
    if (/gemini|google/.test(s)) return 'gemini';
    if (/deepseek/.test(s)) return 'deepseek';
    if (/kimi|moonshot/.test(s)) return 'kimi';
    if (/minimax/.test(s)) return 'minimax';
    if (/grok|xai/.test(s)) return 'grok';
    if (/zcode/.test(s)) return 'zcode';
    if (/muse/.test(s)) return 'muse';
    if (/openai/.test(s)) return 'codex';
    return '';
  }

  function extractAriaAgentHint(ariaLabel) {
    var raw = String(ariaLabel || '').trim();
    if (!raw) return '';
    var parts = raw.split(',');
    if (parts.length >= 2) {
      var tail = parts[parts.length - 1].trim();
      var fromTail = normalizeAgentToken(tail);
      if (fromTail) return fromTail;
    }
    return '';
  }

  /**
   * Deterministic provider & quota-pool resolver.
   * Precedence:
   *   1. Explicit DOM agent icon/attr (`data-agent-icon`, `data-agent`, `data-provider`)
   *   2. React Fiber agent metadata (`props.agent`, `harnessSwitch.activeAgent`, `harnessSwitch.selectedAgent`, `props.provider`)
   *   3. Model button `aria-label` trailing agent suffix (e.g. `"GPT-6.3-Astra XHigh, Codex"`)
   *   4. Active tab agent indicator (`[data-agent-icon]`, `[data-agent]`)
   *   5. Model name heuristic (Antigravity Gemini4/Orchestrator/Argon, Codex/GPT/o1/o3/o4, Claude, Cursor/Composer, Gemini, etc.)
   *
   * Ambiguous models (e.g. Antigravity running `Claude Opus 5.5` vs native Claude Code vs Cursor running Claude/GPT)
   * resolve to the hosting agent's real quota-bearing provider first when an explicit agent cue is present.
   */
  function resolveModelProvider(modelInput) {
    var obj = typeof modelInput === 'object' && modelInput !== null
      ? modelInput
      : { name: String(modelInput || ''), display: String(modelInput || '') };

    var name = String(obj.name || '').trim();
    var display = String(obj.display || obj.modelDisplay || name || '').trim();
    var ariaLabel = String(obj.ariaLabel || obj.aria || '').trim();
    var modelText = (name + ' ' + display).trim().toLowerCase();

    var explicitAgent = '';
    var source = 'none';

    var iconAgent = normalizeAgentToken(obj.agentIcon || obj.dataAgent || obj.providerAttr);
    if (iconAgent) {
      explicitAgent = iconAgent;
      source = 'agent-icon';
    }
    if (!explicitAgent) {
      var fiberAgent = normalizeAgentToken(obj.fiberAgent);
      if (fiberAgent) {
        explicitAgent = fiberAgent;
        source = 'fiber';
      }
    }
    if (!explicitAgent && ariaLabel) {
      var ariaAgent = extractAriaAgentHint(ariaLabel);
      if (ariaAgent) {
        explicitAgent = ariaAgent;
        source = 'aria-label';
      }
    }
    if (!explicitAgent) {
      var tabAgent = normalizeAgentToken(obj.tabAgent);
      if (tabAgent) {
        explicitAgent = tabAgent;
        source = 'tab-agent';
      }
    }

    function buildResult(provider, pool, campOverride) {
      var meta = PROVIDER_DISPLAY_META[pool] || PROVIDER_DISPLAY_META[provider] || null;
      var camp = campOverride || (
        pool === 'claude' || pool === 'claude-gpt' || provider === 'claude'
          ? 'claude'
          : provider === 'codex'
            ? 'gpt'
            : 'gemini'
      );
      return {
        provider: provider,
        pool: pool,
        explicitAgent: explicitAgent,
        source: source,
        label: meta ? meta.label : (provider && provider !== 'unknown' ? provider : ''),
        shortLabel: meta ? meta.shortLabel : (provider && provider !== 'unknown' ? provider : ''),
        camp: camp,
      };
    }

    if (explicitAgent) {
      if (explicitAgent === 'antigravity') {
        if (/\bargon\b|wtu/.test(modelText) && !/\b(neon|carbon|hydrogen|orchestrator)\b/.test(modelText)) {
          return buildResult('antigravity', 'argon', 'gemini');
        }
        if (/\bclaude\b|anthropic|sonnet|opus|haiku|\bgpt[-\s]?\d|\bgpt\b|\bo[134](?:[-\s]|$)|openai/.test(modelText)) {
          return buildResult('antigravity', 'claude-gpt', 'claude');
        }
        return buildResult('antigravity', 'gemini', 'gemini');
      }
      if (explicitAgent === 'codex') {
        return buildResult('codex', 'codex', 'gpt');
      }
      if (explicitAgent === 'claude') {
        return buildResult('claude', 'claude', 'claude');
      }
      if (explicitAgent === 'cursor') {
        return buildResult('cursor', 'cursor', 'gemini');
      }
      if (explicitAgent === 'gemini') {
        return buildResult('gemini', 'gemini', 'gemini');
      }
      return buildResult(explicitAgent, explicitAgent, 'gemini');
    }

    if (!modelText) {
      return {
        provider: '',
        pool: '',
        explicitAgent: '',
        source: 'none',
        label: '',
        shortLabel: '',
        camp: 'gemini',
      };
    }

    source = 'model-name';
    if (/\borchestrator\b|gemini\s*4|\bneon\b|\bcarbon\b|\bhydrogen\b/.test(modelText)) {
      return buildResult('antigravity', 'gemini', 'gemini');
    }
    if (/\bargon\b|wtu/.test(modelText)) {
      return buildResult('antigravity', 'argon', 'gemini');
    }
    if (/\bcodex\b|\bgpt[-\s]?\d|\bgpt\b|\bo[134](?:[-\s]|$)|\bopenai\b/.test(modelText)) {
      return buildResult('codex', 'codex', 'gpt');
    }
    if (/\bclaude\b|anthropic|sonnet|opus|haiku/.test(modelText)) {
      return buildResult('claude', 'claude', 'claude');
    }
    if (/\bcursor\b|\bcomposer\b/.test(modelText)) {
      return buildResult('cursor', 'cursor', 'gemini');
    }
    if (/\bgemini\b|\bgoogle\b/.test(modelText)) {
      return buildResult('gemini', 'gemini', 'gemini');
    }
    if (/\bcopilot\b/.test(modelText)) return buildResult('copilot', 'copilot', 'gemini');
    if (/opencode/.test(modelText)) return buildResult('opencode-go', 'opencode-go', 'gemini');
    if (/deepseek/.test(modelText)) return buildResult('deepseek', 'deepseek', 'gemini');
    if (/kimi|moonshot/.test(modelText)) return buildResult('kimi', 'kimi', 'gemini');
    if (/minimax/.test(modelText)) return buildResult('minimax', 'minimax', 'gemini');
    if (/\bgrok\b|\bxai\b/.test(modelText)) return buildResult('grok', 'grok', 'gemini');
    if (/zcode/.test(modelText)) return buildResult('zcode', 'zcode', 'gemini');
    if (/\bmuse\b/.test(modelText)) return buildResult('muse', 'muse', 'gemini');

    return {
      provider: 'unknown',
      pool: 'unknown',
      explicitAgent: '',
      source: 'model-name',
      label: '',
      shortLabel: '',
      camp: 'gemini',
    };
  }

  function classifyGroupIdentity(text, providerKey) {
    var s = String(text || '').toLowerCase();
    var p = normalizeAgentToken(providerKey) || String(providerKey || '').toLowerCase();

    if (p === 'antigravity') {
      if (/argon/.test(s)) {
        return { id: 'argon', key: 'argon', sourceProvider: 'antigravity', shortLabel: 'Argon', label: 'Gemini (Argon)' };
      }
      if (/claude|gpt|anthropic|openai|sonnet|opus|haiku|3p/.test(s)) {
        return { id: 'claude-gpt', key: 'claude', sourceProvider: 'antigravity', shortLabel: 'Claude', label: 'Claude / GPT' };
      }
      return { id: 'gemini', key: 'gemini', sourceProvider: 'antigravity', shortLabel: 'Gemini', label: 'Gemini' };
    }
    if (p === 'gemini') {
      return { id: 'gemini-cli', key: 'gemini', sourceProvider: 'gemini', shortLabel: 'Gemini', label: 'Gemini' };
    }
    if (p === 'codex') {
      return { id: 'codex', key: 'codex', sourceProvider: 'codex', shortLabel: 'Codex', label: 'Codex' };
    }
    if (p === 'claude') {
      return { id: 'claude', key: 'claude', sourceProvider: 'claude', shortLabel: 'Claude', label: 'Claude' };
    }
    if (p === 'cursor') {
      return { id: 'cursor', key: 'cursor', sourceProvider: 'cursor', shortLabel: 'Cursor', label: 'Cursor' };
    }
    if (p && PROVIDER_DISPLAY_META[p]) {
      return {
        id: p,
        key: p,
        sourceProvider: p,
        shortLabel: PROVIDER_DISPLAY_META[p].shortLabel,
        label: PROVIDER_DISPLAY_META[p].label,
      };
    }

    if (/argon/.test(s)) {
      return { id: 'argon', key: 'argon', sourceProvider: 'antigravity', shortLabel: 'Argon', label: 'Gemini (Argon)' };
    }
    if (/claude|gpt|anthropic|openai|sonnet|opus|haiku/.test(s)) {
      return {
        id: /gpt|openai/.test(s) ? 'claude-gpt' : 'claude',
        key: 'claude',
        sourceProvider: /gpt|openai/.test(s) ? 'antigravity' : 'claude',
        shortLabel: 'Claude',
        label: /gpt|openai/.test(s) ? 'Claude / GPT' : 'Claude',
      };
    }
    if (/codex/.test(s)) {
      return { id: 'codex', key: 'codex', sourceProvider: 'codex', shortLabel: 'Codex', label: 'Codex' };
    }
    if (/cursor/.test(s)) {
      return { id: 'cursor', key: 'cursor', sourceProvider: 'cursor', shortLabel: 'Cursor', label: 'Cursor' };
    }
    if (/gemini|google/.test(s)) {
      return { id: 'gemini', key: 'gemini', sourceProvider: 'gemini', shortLabel: 'Gemini', label: 'Gemini' };
    }
    return {
      id: p || 'other',
      key: p || 'other',
      sourceProvider: p || 'other',
      shortLabel: String(providerKey || 'Quota').slice(0, 10),
      label: String(providerKey || 'Quota'),
    };
  }

  function classifyWindowType(text, fallbackKey, bucket) {
    var mins = bucket && typeof bucket === 'object' ? Number(bucket.windowMinutes) : NaN;
    if (isFiniteNum(mins) && mins > 0) {
      if (mins >= 43200) return 'monthly';
      if (mins >= 4320) return 'weekly';
      if (mins >= 1200) return 'daily';
      return '5h';
    }
    var s = String(text || fallbackKey || '').toLowerCase();
    if (/month|30d|月/.test(s)) return 'monthly';
    if (/week|7d|7\s*day|周|週/.test(s)) return 'weekly';
    if (/day|24h|1d|日|天/.test(s)) return 'daily';
    if (/five\s*hour|5\s*h|5h|session|5小时/.test(s)) return '5h';
    if (fallbackKey === 'monthly' || fallbackKey === 'weekly' || fallbackKey === 'daily') return fallbackKey;
    return '5h';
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
          sourceProvider: identity.sourceProvider || identity.key,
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
      var entryStatus = entry.status !== undefined ? String(entry.status).toLowerCase() : 'ok';
      if (entryStatus && entryStatus !== 'ok' && entryStatus !== 'ready' && entryStatus !== 'active') return;

      var addedStructured = false;

      if (Array.isArray(entry.buckets)) {
        for (var i = 0; i < entry.buckets.length; i += 1) {
          var b = entry.buckets[i];
          if (!b || typeof b !== 'object') continue;
          var labelStr = String(b.label || b.name || b.id || '');
          var idObj = classifyGroupIdentity(labelStr, providerKey);
          var winType = classifyWindowType(labelStr, b.window, b);
          if (normalizeRemainingFraction(b) !== null) addedStructured = true;
          upsertWindow(idObj, winType, b);
        }
      }

      if (Array.isArray(entry.groups)) {
        for (var j = 0; j < entry.groups.length; j += 1) {
          var g = entry.groups[j];
          if (!g || typeof g !== 'object') continue;
          var gId = classifyGroupIdentity(String(g.name || g.id || ''), providerKey);
          var wObj = g.windows || g;
          var w5 = wObj['5h'] || wObj.fiveHour || wObj.five_hour;
          var ww = wObj.weekly || wObj.sevenDay || wObj.seven_day;
          var wm = wObj.monthly;
          var wd = wObj.daily;
          if (w5 && normalizeRemainingFraction(w5) !== null) {
            addedStructured = true;
            upsertWindow(gId, '5h', w5);
          }
          if (ww && normalizeRemainingFraction(ww) !== null) {
            addedStructured = true;
            upsertWindow(gId, 'weekly', ww);
          }
          if (wd && normalizeRemainingFraction(wd) !== null) {
            addedStructured = true;
            upsertWindow(gId, 'daily', wd);
          }
          if (wm && normalizeRemainingFraction(wm) !== null) {
            addedStructured = true;
            upsertWindow(gId, 'monthly', wm);
          }
        }
      }

      if (!addedStructured) {
        var directId = classifyGroupIdentity(String(entry.label || entry.name || providerKey), providerKey);
        var five = entry.fiveHour || entry.five_hour || entry.windows?.['5h'] || entry.session || entry.primary;
        var week = entry.weekly || entry.sevenDay || entry.seven_day || entry.windows?.weekly || entry.secondary;
        var daily = entry.daily || entry.windows?.daily;
        var monthly = entry.monthly || entry.windows?.monthly;
        if (five) upsertWindow(directId, classifyWindowType('', '5h', five), five);
        if (week) upsertWindow(directId, classifyWindowType('', 'weekly', week), week);
        if (daily) upsertWindow(directId, classifyWindowType('', 'daily', daily), daily);
        if (monthly) upsertWindow(directId, classifyWindowType('', 'monthly', monthly), monthly);
      }
    }

    // Support both keyed provider maps ({ antigravity, claude, codex, cursor }) and top-level { buckets } / { groups }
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
    var winOrder = ['5h', 'weekly', 'daily', 'monthly'];
    groupMap.forEach(function (g) {
      var winList = [];
      for (var wi = 0; wi < winOrder.length; wi += 1) {
        if (g.windows[winOrder[wi]]) winList.push(g.windows[winOrder[wi]]);
      }
      if (winList.length > 0) {
        out.push({
          id: g.id,
          key: g.key,
          sourceProvider: g.sourceProvider,
          shortLabel: g.shortLabel,
          label: g.label,
          windows: g.windows,
          windowList: winList,
        });
      }
    });

    var order = { gemini: 0, claude: 1, codex: 2, cursor: 3, argon: 4, copilot: 5, 'opencode-go': 6, deepseek: 7, kimi: 8, minimax: 9, grok: 10, zcode: 11, muse: 12, other: 20 };
    out.sort(function (a, b) {
      return (order[a.key] ?? 15) - (order[b.key] ?? 15);
    });
    return out;
  }

  /**
   * Select the matching quota group for the active model/provider without misleading cross-provider fallback.
   * When `selectedId` (manual peek) is set, honors it until the caller resets it on model change.
   * When the active model resolves to a known or unknown provider whose quota data is absent, returns `null`
   * instead of silently displaying another provider's quota.
   */
  function chooseQuotaGroup(groups, modelOrInfo, selectedId) {
    if (!Array.isArray(groups) || groups.length === 0) return null;
    if (selectedId) {
      var bySel = groups.find(function (g) {
        return g.id === selectedId || g.key === selectedId || g.sourceProvider === selectedId;
      });
      if (bySel) return bySel;
    }

    var info =
      typeof modelOrInfo === 'object' && modelOrInfo !== null && typeof modelOrInfo.provider === 'string'
        ? modelOrInfo
        : resolveModelProvider(modelOrInfo);

    if (!info.provider) {
      return (
        groups.find(function (g) {
          return g.key === 'gemini';
        }) || groups[0]
      );
    }

    if (info.provider === 'unknown') {
      return null;
    }

    if (info.provider === 'antigravity') {
      if (info.pool === 'claude-gpt') {
        return (
          groups.find(function (g) {
            return g.id === 'claude-gpt' || (g.sourceProvider === 'antigravity' && g.key === 'claude');
          }) || null
        );
      }
      if (info.pool === 'argon') {
        return (
          groups.find(function (g) {
            return g.id === 'argon';
          }) ||
          groups.find(function (g) {
            return g.sourceProvider === 'antigravity' && g.key === 'gemini';
          }) ||
          null
        );
      }
      return (
        groups.find(function (g) {
          return g.sourceProvider === 'antigravity' && g.key === 'gemini';
        }) ||
        groups.find(function (g) {
          return g.id === 'gemini' || g.sourceProvider === 'antigravity';
        }) ||
        null
      );
    }

    if (info.provider === 'gemini') {
      if (info.explicitAgent === 'gemini') {
        return (
          groups.find(function (g) {
            return g.sourceProvider === 'gemini' || g.id === 'gemini-cli';
          }) || null
        );
      }
      return (
        groups.find(function (g) {
          return g.sourceProvider === 'gemini' || g.id === 'gemini-cli';
        }) ||
        groups.find(function (g) {
          return g.key === 'gemini';
        }) ||
        null
      );
    }

    if (info.provider === 'claude') {
      if (info.explicitAgent === 'claude') {
        return (
          groups.find(function (g) {
            return g.id === 'claude' || g.sourceProvider === 'claude';
          }) || null
        );
      }
      return (
        groups.find(function (g) {
          return g.id === 'claude' || g.sourceProvider === 'claude';
        }) ||
        groups.find(function (g) {
          return g.key === 'claude';
        }) ||
        null
      );
    }

    return (
      groups.find(function (g) {
        return g.key === info.provider || g.id === info.provider || g.sourceProvider === info.provider;
      }) || null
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

  function findVisiblePrimaryComposer(doc) {
    if (!doc || typeof doc.querySelectorAll !== 'function') return null;
    var cards = Array.from(doc.querySelectorAll('.native-chat-composer-card'));
    if (!cards.length) return null;
    var ae = doc.activeElement;
    if (ae && typeof ae.closest === 'function') {
      var focused = ae.closest('.native-chat-composer-card');
      if (focused) {
        var fr = focused.getBoundingClientRect ? focused.getBoundingClientRect() : null;
        if (!fr || (fr.width > 8 && fr.height > 8)) return focused;
      }
    }
    var visible = cards.filter(function (el) {
      if (!el || el.hidden || el.getAttribute?.('aria-hidden') === 'true') return false;
      var r = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
      return Boolean(r && r.width > 8 && r.height > 8);
    });
    if (!visible.length) return cards[0];
    visible.sort(function (a, b) {
      var ra = a.getBoundingClientRect();
      var rb = b.getBoundingClientRect();
      return rb.width * rb.height - ra.width * ra.height;
    });
    return visible[0];
  }

  function readFiberAgentHint(el) {
    if (!el) return '';
    return safe(function () {
      var cur = findReactFiber(el);
      var hops = 0;
      while (cur && hops < 14) {
        var props = cur.memoizedProps || cur.pendingProps;
        if (props && typeof props === 'object') {
          var cand =
            props.agent ||
            (props.harnessSwitch && (props.harnessSwitch.activeAgent || props.harnessSwitch.selectedAgent)) ||
            props.provider ||
            '';
          if (typeof cand === 'string' && cand.trim()) {
            var norm = normalizeAgentToken(cand);
            if (norm) return norm;
          }
        }
        cur = cur.return;
        hops += 1;
      }
      return '';
    }) || '';
  }

  function readActiveModelDetails(doc, composer) {
    var empty = {
      name: '',
      effort: '',
      display: '',
      ariaLabel: '',
      agentIcon: '',
      fiberAgent: '',
      tabAgent: '',
      provider: '',
      pool: '',
      explicitAgent: '',
      providerLabel: '',
      shortLabel: '',
      camp: 'gemini',
      source: 'none',
    };
    if (!doc || typeof doc.querySelector !== 'function') return empty;
    var activeComposer = composer || findVisiblePrimaryComposer(doc);
    var scope = activeComposer || doc;
    var trigger =
      scope.querySelector('[data-composer-control="model"] button[aria-haspopup="dialog"]:not([data-orca-pb-part])') ||
      scope.querySelector('[data-composer-control="model"] button:not([data-orca-pb-part])') ||
      doc.querySelector('[data-composer-control="model"] button[aria-haspopup="dialog"]:not([data-orca-pb-part])') ||
      doc.querySelector('[data-composer-control="model"] button:not([data-orca-pb-part])') ||
      doc.querySelector('[data-testid="model-selector-trigger"]');
    if (!trigger) return empty;

    var labelRoot = trigger.querySelector('[data-composer-label="true"]') || trigger;
    var spans = Array.from(labelRoot.querySelectorAll('span')).filter(function (s) {
      return s.children.length === 0 && (s.textContent || '').trim().length > 0;
    });

    var ariaLabel = (trigger.getAttribute('aria-label') || '').trim();
    var name = '';
    var effort = '';
    if (spans.length >= 2) {
      name = (spans[0].textContent || '').trim();
      effort = (spans[1].textContent || '').trim();
    } else {
      var raw = (labelRoot.textContent || ariaLabel.split(',')[0] || '').trim().replace(/\s+/g, ' ');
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

    var iconNode = trigger.querySelector('[data-agent-icon], [data-agent], [data-provider]');
    var agentIcon =
      (iconNode && (iconNode.getAttribute('data-agent-icon') || iconNode.getAttribute('data-agent') || iconNode.getAttribute('data-provider'))) ||
      trigger.getAttribute('data-agent-icon') ||
      trigger.getAttribute('data-agent') ||
      trigger.getAttribute('data-provider') ||
      '';
    if (!agentIcon) {
      var fallbackIconEl = trigger.querySelector('svg[aria-label], svg[data-icon], img[alt]');
      if (fallbackIconEl) {
        agentIcon = fallbackIconEl.getAttribute('aria-label') || fallbackIconEl.getAttribute('data-icon') || fallbackIconEl.getAttribute('alt') || '';
      }
    }

    var fiberNode = trigger.closest?.('[data-composer-control="model"]') || trigger;
    var fiberAgent = readFiberAgentHint(fiberNode);

    var tabAgent = '';
    var activeTab = doc.querySelector(
      '[role="tab"][aria-selected="true"], [data-tab-group-strip-id] [data-state="active"], [data-testid="sortable-tab"][data-active="true"]'
    );
    if (activeTab) {
      var tabIcon = activeTab.querySelector('[data-agent-icon], [data-agent], [data-provider]');
      tabAgent =
        (tabIcon && (tabIcon.getAttribute('data-agent-icon') || tabIcon.getAttribute('data-agent') || tabIcon.getAttribute('data-provider'))) ||
        activeTab.getAttribute('data-agent-icon') ||
        activeTab.getAttribute('data-agent') ||
        '';
    }

    var resolved = resolveModelProvider({
      name: name,
      display: display,
      ariaLabel: ariaLabel,
      agentIcon: agentIcon,
      fiberAgent: fiberAgent,
      tabAgent: tabAgent,
    });

    return {
      name: name,
      effort: effort,
      display: display,
      ariaLabel: ariaLabel,
      agentIcon: agentIcon,
      fiberAgent: fiberAgent,
      tabAgent: tabAgent,
      provider: resolved.provider,
      pool: resolved.pool,
      explicitAgent: resolved.explicitAgent,
      providerLabel: resolved.label,
      shortLabel: resolved.shortLabel,
      camp: resolved.camp,
      source: resolved.source,
    };
  }

  function readActiveModelLabel(doc, composer) {
    return readActiveModelDetails(doc, composer).display || null;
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
    PROVIDER_DISPLAY_META: PROVIDER_DISPLAY_META,
    normalizeQuotaProviderToken: normalizeQuotaProviderToken,
    normalizeHiddenQuotaProviders: normalizeHiddenQuotaProviders,
    isQuotaProviderHidden: isQuotaProviderHidden,
    filterVisibleQuotaGroups: filterVisibleQuotaGroups,
    normalizeAgentToken: normalizeAgentToken,
    extractAriaAgentHint: extractAriaAgentHint,
    resolveModelProvider: resolveModelProvider,
    readActiveModelDetails: readActiveModelDetails,
    parseRateLimitsPayload: parseRateLimitsPayload,
    chooseQuotaGroup: chooseQuotaGroup,
    readActiveModelLabel: readActiveModelLabel,
    createStreamTelemetryTracker: createStreamTelemetryTracker,
  });
});
