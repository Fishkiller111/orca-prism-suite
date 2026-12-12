/*
 * Orca Prism Suite — Usage Component Enhancement & Docked Starfield Telemetry HUD
 * Upgrades Orca's bottom status bar usage strip, opened Usage Roster dropdown,
 * submenus, tooltips, and account usage dialogs with smoked-obsidian glassmorphism,
 * bioluminescent quota bars, and honest linear pace forecasting.
 *
 * Strictly React-safe: NEVER inserts, removes, or reorders child DOM nodes inside
 * React-managed containers; uses attribute stamping + CSS pseudo-elements and a
 * single unmanaged document.body fixed portal (#orca-prism-usage-hud).
 *
 * Licensed under GPL-3.0-only (see LICENSE and NOTICE).
 */
(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module && typeof module.exports === 'object') {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.__orcaPrismUsagePanel = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (G) {
  'use strict';

  var HUD_ID = 'orca-prism-usage-hud';
  var HUD_CANVAS_ID = 'orca-prism-usage-hud-canvas';

  var ALL_STAMPED_ATTRS = Object.freeze([
    'data-orca-prism-status-bar',
    'data-orca-prism-usage-area',
    'data-orca-prism-usage-trigger',
    'data-orca-prism-usage-unit',
    'data-orca-prism-usage-chip',
    'data-orca-prism-usage-more',
    'data-orca-prism-usage-refresh',
    'data-orca-prism-provider',
    'data-orca-prism-usage-warn',
    'data-orca-prism-usage-bar',
    'data-orca-prism-usage-fill',
    'data-orca-prism-usage-menu',
    'data-orca-prism-usage-sub',
    'data-orca-prism-usage-tooltip',
    'data-orca-prism-usage-dialog',
    'data-orca-prism-usage-card',
    'data-orca-prism-usage-card-head',
    'data-orca-prism-usage-card-title',
    'data-orca-prism-usage-tabs',
    'data-orca-prism-usage-tab',
    'data-orca-prism-usage-tab-active',
    'data-orca-prism-usage-toggle',
    'data-orca-prism-usage-footer-item',
    'data-orca-prism-pace',
    'data-orca-prism-pace-label',
    'data-orca-usage-hidden',
  ]);

  var UNIT_TEXT_RE = /^(?:剩余|已用|remaining|used|left)$/i;
  var MORE_TEXT_RE = /^\+\d+$/;
  var UNAVAIL_TEXT_RE = /not\s*checked|sign\s*in|unauthenticated|unauthorized|unavailable|未检查|未登录|登录|不可用|连接失败/i;
  var TAB_WORD_RE = /^(?:detailed|compact|详细|精简)$/i;
  var USAGE_DIALOG_HEADING_RE = /usage\s*details|account\s*usage|codex\s*usage|claude\s*usage|rate\s*limit|使用量|用量明细|配额/i;

  var KNOWN_PROVIDERS = [
    'opencode-go',
    'antigravity',
    'deepseek',
    'minimax',
    'copilot',
    'claude',
    'gemini',
    'cursor',
    'codex',
    'grok',
    'kimi',
    'zcode',
    'muse',
  ];

  // Deterministic 28-star table for the HUD cosmic backdrop (golden-ratio distribution)
  var HUD_STARS = (function () {
    var list = [];
    var phi = 0.6180339887498949;
    for (var i = 0; i < 28; i += 1) {
      var x = (i * phi + 0.13) % 1;
      var y = ((i * 0.3717 + 0.19) % 0.84) + 0.08;
      var r = 0.65 + ((i * 7) % 5) * 0.22;
      var phase = (i * 1.31) % (Math.PI * 2);
      var speed = 0.008 + ((i * 3) % 7) * 0.0025;
      var bright = 0.45 + ((i * 5) % 6) * 0.1;
      list.push({ x: x, y: y, r: r, phase: phase, speed: speed, bright: bright });
    }
    return list;
  })();

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function safe(fn) {
    try {
      return fn();
    } catch {
      return undefined;
    }
  }

  function isElementVisible(el) {
    if (!el || !el.isConnected) return false;
    if (el.hidden || el.getAttribute?.('aria-hidden') === 'true') return false;
    if (el.hasAttribute?.('inert')) return false;
    var st = el.style;
    if (st && (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0')) return false;
    if (el.closest?.('[hidden], [aria-hidden="true"], [inert]')) return false;
    var r = el.getBoundingClientRect?.();
    return Boolean(r && r.width >= 4 && r.height >= 4);
  }

  function isZhLocale(doc, win, contextEl) {
    var ctxTxt = contextEl ? String(contextEl.textContent || '') : '';
    if (/剩余|已用|使用量|详细|精简|用量明细/.test(ctxTxt)) return true;
    var trigger = doc?.querySelector?.('[data-usage-trigger]');
    var trigTxt = (trigger?.getAttribute?.('aria-label') || '') + ' ' + (trigger?.textContent || '');
    if (/[\u4e00-\u9fff]/.test(trigTxt)) return true;
    var htmlLang = doc?.documentElement?.getAttribute?.('lang') || '';
    var navLang = win?.navigator?.language || '';
    return /^zh/i.test(htmlLang) || /^zh/i.test(navLang);
  }

  function inferProviderKey(raw) {
    var s = String(raw || '').trim().toLowerCase();
    if (!s) return '';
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
    if (/gemini|google|argon/.test(s)) return 'gemini';
    if (/\bgpt\b|openai/.test(s)) return 'codex';
    for (var i = 0; i < KNOWN_PROVIDERS.length; i += 1) {
      if (s.indexOf(KNOWN_PROVIDERS[i]) !== -1) return KNOWN_PROVIDERS[i];
    }
    return '';
  }

  function inferProviderFromElement(el) {
    if (!el || typeof el.getAttribute !== 'function') return '';
    var direct =
      el.getAttribute('data-measure-chip') ||
      el.getAttribute('data-usage-chip-id') ||
      el.getAttribute('data-usage-provider') ||
      el.getAttribute('data-provider') ||
      el.getAttribute('aria-label') ||
      el.getAttribute('title') ||
      '';
    var hit = inferProviderKey(direct);
    if (hit) return hit;

    var labeled = el.querySelector?.('[title], [aria-label], [data-usage-chip-id], [data-provider]');
    if (labeled) {
      var lblHint =
        labeled.getAttribute('data-usage-chip-id') ||
        labeled.getAttribute('data-provider') ||
        labeled.getAttribute('title') ||
        labeled.getAttribute('aria-label') ||
        '';
      hit = inferProviderKey(lblHint);
      if (hit) return hit;
    }

    var img = el.querySelector?.('img[alt], img[src], svg[aria-label], svg[data-icon], [data-provider]');
    if (img) {
      var imgHint =
        img.getAttribute('data-provider') ||
        img.getAttribute('alt') ||
        img.getAttribute('aria-label') ||
        img.getAttribute('data-icon') ||
        img.getAttribute('src') ||
        '';
      hit = inferProviderKey(imgHint);
      if (hit) return hit;
    }

    var text = (el.textContent || '').trim();
    if (text) {
      hit = inferProviderKey(text);
      if (hit) return hit;
    }

    return '';
  }

  function collectHintText(el) {
    if (!el || typeof el.getAttribute !== 'function') return '';
    var innerTitleEl = el.querySelector?.('[title]');
    var innerAriaEl = el.querySelector?.('[aria-label]');
    return [
      el.getAttribute('data-measure-chip'),
      el.getAttribute('data-usage-chip-id'),
      el.getAttribute('data-usage-provider'),
      el.getAttribute('data-provider'),
      el.getAttribute('title'),
      el.getAttribute('aria-label'),
      innerTitleEl?.getAttribute?.('title'),
      innerAriaEl?.getAttribute?.('aria-label'),
      el.textContent,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
  }

  function resolveUsageIdentity(el, fallbackProv) {
    var prov = inferProviderFromElement(el) || String(fallbackProv || '').trim().toLowerCase();
    var hintText = collectHintText(el);
    if (!prov && !hintText) return null;
    if (prov === 'antigravity' || /antigravity/.test(hintText)) {
      var hasGemini = /gemini/.test(hintText);
      var hasClaudeGpt = /claude|gpt|3p/.test(hintText);
      var hasArgon = /argon/.test(hintText);
      if (hasArgon && !hasGemini && !hasClaudeGpt) {
        return { id: 'argon', key: 'argon', sourceProvider: 'antigravity', stampProvider: 'antigravity' };
      }
      if (hasGemini && !hasClaudeGpt) {
        return { id: 'gemini', key: 'gemini', sourceProvider: 'antigravity', stampProvider: 'antigravity' };
      }
      if (hasClaudeGpt && !hasGemini) {
        return { id: 'claude-gpt', key: 'claude', sourceProvider: 'antigravity', stampProvider: 'antigravity' };
      }
      return { id: 'antigravity', key: 'antigravity', sourceProvider: 'antigravity', stampProvider: 'antigravity' };
    }
    if (!prov) return null;
    return { id: prov, key: prov, sourceProvider: prov, stampProvider: prov };
  }

  function svgSignature(el) {
    var svg = el?.querySelector?.('svg');
    if (!svg) return '';
    var paths = svg.querySelectorAll('path, circle, rect, polygon, polyline');
    var parts = [];
    for (var i = 0; i < paths.length && i < 4; i += 1) {
      var n = paths[i];
      parts.push(
        n.tagName.toLowerCase() +
          ':' +
          (n.getAttribute('d') || n.getAttribute('points') || n.getAttribute('cx') || n.getAttribute('x') || '').slice(0, 32)
      );
    }
    return parts.join('|');
  }

  function parseBarWidthPercent(barEl) {
    if (!barEl) return null;
    var fill = barEl.firstElementChild;
    if (!fill) return null;
    var inlineW = fill.style?.width || '';
    var m = /([\d.]+)\s*%/.exec(inlineW);
    if (m) {
      var v = parseFloat(m[1]);
      if (Number.isFinite(v)) return clamp(v, 0, 100);
    }
    var styleAttr = fill.getAttribute?.('style') || '';
    var m2 = /width\s*:\s*([\d.]+)\s*%/i.exec(styleAttr);
    if (m2) {
      var v2 = parseFloat(m2[1]);
      if (Number.isFinite(v2)) return clamp(v2, 0, 100);
    }
    return null;
  }

  function inferBarWarnLevel(barEl, isRemainingMode) {
    if (!barEl) return '0';
    var tone = String(barEl.getAttribute?.('data-usage-tone') || '').toLowerCase();
    if (tone === 'urgent' || tone === 'danger' || tone === 'critical' || tone === 'error') return '2';
    if (tone === 'warning' || tone === 'warn') return '1';

    var fill = barEl.firstElementChild;
    var cls = String(fill?.className || '');
    if (/bg-red-|text-red-|bg-rose-|destructive/.test(cls)) return '2';
    if (/bg-yellow-|bg-amber-|text-amber-|text-yellow-/.test(cls)) return '1';

    var pct = parseBarWidthPercent(barEl);
    if (pct !== null) {
      var usedPct = isRemainingMode ? 100 - pct : pct;
      if (usedPct >= 90) return '2';
      if (usedPct >= 80) return '1';
    }
    return '0';
  }

  function detectRemainingMode(containerEl, fallbackRemaining) {
    if (!containerEl) return fallbackRemaining !== false;
    var toggle = containerEl.querySelector?.('[data-usage-display-toggle]');
    if (toggle) {
      var modeAttr = String(toggle.getAttribute('data-usage-display-toggle') || '').toLowerCase();
      var txt = (toggle.textContent || '').trim().toLowerCase();
      // In Orca, button[data-usage-display-toggle="used"|"remaining"] reflects the current display mode
      if (modeAttr === 'used') return false;
      if (modeAttr === 'remaining' || modeAttr === 'left') return true;
      if (/已用|\bused\b/.test(txt) && !/剩余|left|remaining/.test(txt)) return false;
      if (/剩余|left|remaining/.test(txt)) return true;
    }
    var unitEl = containerEl.querySelector?.('[data-orca-prism-usage-unit="1"], [data-measure-unit]');
    if (unitEl) {
      var ut = (unitEl.textContent || '').trim().toLowerCase();
      if (/已用|\bused\b/.test(ut)) return false;
      if (/剩余|remaining|left/.test(ut)) return true;
    }
    return fallbackRemaining !== false;
  }

  function formatWindowShortLabel(winKey, zh) {
    if (winKey === 'weekly') return zh ? '周配额' : 'Weekly';
    if (winKey === 'daily') return zh ? '日配额' : 'Daily';
    if (winKey === 'monthly') return zh ? '月配额' : 'Monthly';
    return zh ? '5h 配额' : '5h';
  }

  function mountUsagePanel(options) {
    var opts = options || {};
    var doc = opts.doc || (typeof document !== 'undefined' ? document : null);
    var win = opts.win || (typeof window !== 'undefined' ? window : G);
    var prismRim = opts.prismRim || null;
    var forecastApi = opts.forecastApi || G.__ORCA_PRISM_USAGE_FORECAST__ || null;
    var telemetryApi = opts.telemetryApi || G.__orcaPrismStreamTelemetry || null;
    var config = opts.config && typeof opts.config === 'object' ? { ...opts.config } : {};
    var getConfig = typeof opts.getConfig === 'function' ? opts.getConfig : function () { return config; };
    var getTheme = typeof opts.getTheme === 'function' ? opts.getTheme : function () { return null; };
    var cachedTheme = null;
    var isDarkTheme = typeof opts.isDarkTheme === 'function' ? opts.isDarkTheme : function () { return true; };
    var isMotionReduced = typeof opts.isMotionReduced === 'function' ? opts.isMotionReduced : function () { return false; };
    var runGuardedMut = typeof opts.runGuardedMut === 'function' ? opts.runGuardedMut : function (fn) { return fn(); };

    if (!doc) {
      return {
        destroy: function () {},
        updateConfig: function () {},
        refresh: function () {},
        refreshTheme: function () {},
        sync: function () {},
        getState: function () { return { mounted: false }; },
      };
    }

    function colorWithAlpha(raw, alpha, fallbackRgb) {
      var s = String(raw || '').trim();
      var rgb = fallbackRgb;
      if (s[0] === '#') {
        var h = s.slice(1);
        if (h.length === 3) rgb = [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)];
        else if (h.length >= 6) rgb = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
      } else {
        var m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(s);
        if (m) rgb = [Math.round(Number(m[1])), Math.round(Number(m[2])), Math.round(Number(m[3]))];
      }
      return 'rgba(' + rgb[0] + ', ' + rgb[1] + ', ' + rgb[2] + ', ' + alpha + ')';
    }

    var destroyed = false;
    var rawRateLimits = null;
    var providerSnapshots = [];
    var criticalWindow = null;
    var unsubscribers = [];
    var pollTimer = 0;
    var syncTimer = 0;
    var areaObserver = null;
    var bodyObserver = null;
    var observedArea = null;

    var stampedNodes = new Set();
    var activeMenuEl = null;

    // HUD Portal state
    var hudEl = null;
    var hudCanvasEl = null;
    var hudCtx = null;
    var hudTopLeadEl = null;
    var hudTitleEl = null;
    var hudCritEl = null;
    var hudStatusPillEl = null;
    var hudPillsEl = null;
    var hudRafId = 0;
    var hudLastDrawAt = 0;
    var hudVisible = false;
    var hudStatus = 'idle';

    var state = {
      mounted: true,
      usageAreaFound: false,
      styledChips: 0,
      hiddenChips: 0,
      styledBars: 0,
      menuOpen: false,
      hudVisible: false,
      providerCount: 0,
      criticalProvider: null,
      criticalRemainingPct: null,
      criticalStatus: null,
      hiddenQuotaProviders: [],
    };

    var FALLBACK_ALIASES = {
      anthropic: 'claude',
      'claude-gpt': 'claude',
      'claude-code': 'claude',
      'claude/gpt': 'claude',
      openai: 'codex',
      gpt: 'codex',
      google: 'gemini',
      'gemini-cli': 'gemini',
      agy: 'antigravity',
    };

    function normalizeHiddenList(raw) {
      if (telemetryApi && typeof telemetryApi.normalizeHiddenQuotaProviders === 'function') {
        return telemetryApi.normalizeHiddenQuotaProviders(raw);
      }
      if (!Array.isArray(raw)) return [];
      var out = [];
      var seen = new Set();
      for (var i = 0; i < raw.length; i += 1) {
        if (typeof raw[i] !== 'string') continue;
        var s = raw[i].trim().toLowerCase();
        if (!s) continue;
        var norm = FALLBACK_ALIASES[s] || s;
        if (!seen.has(norm)) {
          seen.add(norm);
          out.push(norm);
        }
      }
      return out;
    }

    function getHiddenQuotaProviders() {
      var cfg = safe(getConfig) || config || {};
      return normalizeHiddenList(cfg.hiddenQuotaProviders);
    }

    function isProviderHidden(identityOrKey, hiddenProviders) {
      var hidden = hiddenProviders || getHiddenQuotaProviders();
      if (!identityOrKey || hidden.length === 0) return false;
      if (telemetryApi && typeof telemetryApi.isQuotaProviderHidden === 'function') {
        return telemetryApi.isQuotaProviderHidden(identityOrKey, hidden);
      }
      var hiddenSet = new Set(hidden);
      if (typeof identityOrKey === 'string') {
        var low = identityOrKey.trim().toLowerCase();
        return Boolean(low && (hiddenSet.has(low) || hiddenSet.has(FALLBACK_ALIASES[low] || low)));
      }
      var fields = [
        identityOrKey.id,
        identityOrKey.key,
        identityOrKey.pool,
        identityOrKey.provider,
        identityOrKey.sourceProvider,
        identityOrKey.rawKey,
      ];
      for (var i = 0; i < fields.length; i += 1) {
        var f = fields[i];
        if (typeof f === 'string' && f.trim()) {
          var l = f.trim().toLowerCase();
          if (hiddenSet.has(l) || hiddenSet.has(FALLBACK_ALIASES[l] || l)) return true;
        }
      }
      return false;
    }

    function filterProviderSnapshots(snapshots, hiddenProviders) {
      if (!Array.isArray(snapshots) || snapshots.length === 0) return [];
      if (!hiddenProviders || hiddenProviders.length === 0) return snapshots.slice();
      var rank = (forecastApi && forecastApi.STATUS_RANK) || { idle: 0, ok: 1, tight: 2, exhaust: 3 };
      var out = [];
      for (var i = 0; i < snapshots.length; i += 1) {
        var snap = snapshots[i];
        if (!snap) continue;
        if (
          isProviderHidden(
            { id: snap.provider, key: snap.provider, provider: snap.provider, rawKey: snap.rawKey },
            hiddenProviders
          )
        ) {
          continue;
        }
        if (snap.provider === 'antigravity' && Array.isArray(snap.windows) && snap.windows.length > 0) {
          var visWins = snap.windows.filter(function (w) {
            var lbl = String(w && (w.label || w.key) || '').toLowerCase();
            var winIdentity;
            if (/argon/.test(lbl)) {
              winIdentity = { id: 'argon', key: 'argon', sourceProvider: 'antigravity' };
            } else if (/claude|gpt|3p/.test(lbl) && !/gemini/.test(lbl)) {
              winIdentity = { id: 'claude-gpt', key: 'claude', sourceProvider: 'antigravity' };
            } else if (/gemini/.test(lbl)) {
              winIdentity = { id: 'gemini', key: 'gemini', sourceProvider: 'antigravity' };
            } else {
              winIdentity = { id: 'antigravity', key: 'antigravity', sourceProvider: 'antigravity' };
            }
            return !isProviderHidden(winIdentity, hiddenProviders);
          });
          if (visWins.length === 0) continue;
          if (visWins.length !== snap.windows.length) {
            var lowest = null;
            var worst = null;
            for (var wi = 0; wi < visWins.length; wi += 1) {
              var cur = visWins[wi];
              if (!lowest || cur.remaining < lowest.remaining) lowest = cur;
              if (
                !worst ||
                (rank[cur.forecast.status] || 0) > (rank[worst.status] || 0) ||
                ((rank[cur.forecast.status] || 0) === (rank[worst.status] || 0) &&
                  cur.remaining < worst.remaining)
              ) {
                worst = cur.forecast;
              }
            }
            out.push({
              ...snap,
              windows: visWins,
              lowestRemaining: lowest ? lowest.remaining : 1,
              criticalWindow: lowest,
              worstForecast: worst,
              status: worst ? worst.status : 'idle',
            });
            continue;
          }
        }
        out.push(snap);
      }
      return out;
    }

    function recomputeForecastState() {
      var hiddenProviders = getHiddenQuotaProviders();
      state.hiddenQuotaProviders = hiddenProviders.slice();
      if (forecastApi && rawRateLimits) {
        var now = Date.now();
        var allSnaps = forecastApi.extractProviderSnapshots(rawRateLimits, now);
        providerSnapshots = filterProviderSnapshots(allSnaps, hiddenProviders);
        criticalWindow = forecastApi.pickCriticalWindow(providerSnapshots, now);
      } else {
        providerSnapshots = [];
        criticalWindow = null;
      }
      state.providerCount = providerSnapshots.length;
      state.criticalProvider = criticalWindow ? criticalWindow.provider : null;
      state.criticalRemainingPct = criticalWindow ? Math.round(criticalWindow.remaining * 100) : null;
      state.criticalStatus = criticalWindow ? criticalWindow.status : null;
    }

    function setStamp(el, attr, val) {
      if (!el || !el.setAttribute) return;
      if (val === null || val === undefined || val === '') {
        if (el.hasAttribute(attr)) el.removeAttribute(attr);
        return;
      }
      var str = String(val);
      if (el.getAttribute(attr) !== str) {
        el.setAttribute(attr, str);
      }
      stampedNodes.add(el);
    }

    function clearStampsOn(el, attrs) {
      if (!el || !el.removeAttribute) return;
      for (var i = 0; i < attrs.length; i += 1) {
        if (el.hasAttribute(attrs[i])) el.removeAttribute(attrs[i]);
      }
    }

    function clearAllStamps() {
      runGuardedMut(function () {
        for (var el of [...stampedNodes]) {
          clearStampsOn(el, ALL_STAMPED_ATTRS);
        }
        stampedNodes.clear();
        for (var i = 0; i < ALL_STAMPED_ATTRS.length; i += 1) {
          var attr = ALL_STAMPED_ATTRS[i];
          doc.querySelectorAll('[' + attr + ']').forEach(function (node) {
            node.removeAttribute(attr);
          });
        }
      });
    }

    /* ── Rate-Limits Live IPC Subscription ──────────────────────────────── */
    function ingestRateLimits(payload) {
      if (destroyed) return;
      rawRateLimits = payload && typeof payload === 'object' ? payload : null;
      recomputeForecastState();
      sync();
    }

    function fetchRateLimits() {
      if (destroyed) return;
      var rl = win && win.api && win.api.rateLimits;
      if (!rl || typeof rl.get !== 'function') return;
      safe(function () {
        Promise.resolve(rl.get()).then(
          function (payload) {
            if (!destroyed && payload) ingestRateLimits(payload);
          },
          function () {}
        );
      });
    }

    function subscribeRateLimits() {
      var rl = win && win.api && win.api.rateLimits;
      if (!rl) return;
      if (typeof rl.onUpdate === 'function') {
        var u1 = safe(function () { return rl.onUpdate(ingestRateLimits); });
        if (typeof u1 === 'function') unsubscribers.push(u1);
      }
      if (typeof rl.onUsageUpdate === 'function') {
        var u2 = safe(function () { return rl.onUsageUpdate(ingestRateLimits); });
        if (typeof u2 === 'function') unsubscribers.push(u2);
      }
      fetchRateLimits();
      pollTimer = setInterval(function () {
        if (!destroyed && !doc.hidden) fetchRateLimits();
      }, 60000);
      pollTimer.unref?.();
    }

    function isPureIconWrapper(el) {
      if (!el || el.nodeType !== 1) return false;
      var txt = (el.textContent || '').trim();
      if (txt.length > 0) return false;
      var cls = String(el.className || '');
      if (/\bsize-5\b|\brounded-md\b/.test(cls) && el.querySelector('svg, img')) return true;
      return Boolean(el.querySelector('svg, img'));
    }

    function pickCardTitleTarget(headEl) {
      if (!headEl || headEl.nodeType !== 1) return null;
      var kids = Array.from(headEl.children);
      for (var i = 0; i < kids.length; i += 1) {
        var ch = kids[i];
        if (!ch || ch.nodeType !== 1) continue;
        if (ch.hasAttribute('data-usage-reset') || ch.hasAttribute('data-usage-refresh')) continue;
        if (ch.tagName === 'BUTTON' || ch.getAttribute('role') === 'button') continue;
        if (isPureIconWrapper(ch)) continue;
        var txt = (ch.textContent || '').trim();
        if (!txt) continue;
        if (i === kids.length - 1 && kids.length >= 2 && (ch.querySelector('[data-usage-reset]') || UNAVAIL_TEXT_RE.test(txt))) {
          continue;
        }
        var hasInnerBtn = Boolean(ch.querySelector('button, [role="button"], [data-usage-refresh]'));
        if (hasInnerBtn) {
          var innerKids = Array.from(ch.children);
          for (var j = 0; j < innerKids.length; j += 1) {
            var ik = innerKids[j];
            if (ik.tagName === 'BUTTON' || ik.getAttribute('role') === 'button' || ik.hasAttribute('data-usage-refresh')) {
              break;
            }
            if (isPureIconWrapper(ik)) continue;
            if ((ik.textContent || '').trim().length > 0) return ik;
          }
        }
        return ch;
      }
      return headEl;
    }

    function isUsageFocusedDialog(dlg) {
      if (!dlg) return false;
      if (dlg.querySelector('[data-usage-display-toggle], [data-usage-mode]')) return true;
      var r = dlg.getBoundingClientRect?.();
      if (r && r.width > 0 && r.width <= 680) return true;
      var headings = dlg.querySelectorAll('h1, h2, h3, [data-slot="dialog-title"], [role="heading"]');
      for (var i = 0; i < headings.length; i += 1) {
        if (USAGE_DIALOG_HEADING_RE.test((headings[i].textContent || '').trim())) return true;
      }
      return false;
    }

    function findSnapshotForProvider(providerKey, rowText) {
      if (!providerSnapshots.length) return null;
      var k = String(providerKey || '').toLowerCase();
      var txt = String(rowText || '').toLowerCase();

      // 1. Sub-pool match inside Antigravity (or full combined pool when row lists both Gemini and Claude/GPT)
      var ag = providerSnapshots.find(function (s) {
        return s.provider === 'antigravity' || s.rawKey.toLowerCase() === 'antigravity';
      });
      if (ag && ag.windows && ag.windows.length > 0) {
        var hasGeminiTxt = /gemini/.test(txt);
        var hasClaudeGptTxt = /claude\s*\/\s*gpt|claude and gpt|\bclaude\b/.test(txt);
        if (k === 'antigravity' && hasGeminiTxt && hasClaudeGptTxt) {
          return ag;
        }
        if (k === 'gemini' || (k === 'antigravity' && hasGeminiTxt && !hasClaudeGptTxt)) {
          var gemWins = ag.windows.filter(function (w) { return /gemini/i.test(w.label); });
          if (gemWins.length > 0) return buildSubSnapshot('gemini', 'Gemini', gemWins);
        }
        if ((k === 'claude' && /gpt|antigravity/.test(txt)) || (!hasGeminiTxt && /claude\s*\/\s*gpt|claude and gpt/.test(txt))) {
          var clWins = ag.windows.filter(function (w) { return /claude|gpt/i.test(w.label); });
          if (clWins.length > 0) return buildSubSnapshot('claude', 'Claude / GPT', clWins);
        }
      }

      // 2. Direct provider match
      for (var i = 0; i < providerSnapshots.length; i += 1) {
        var snap = providerSnapshots[i];
        if (snap.provider === k || snap.rawKey.toLowerCase() === k) {
          return snap;
        }
      }

      if (ag && (k === 'gemini' || /gemini|antigravity/.test(txt))) {
        return ag;
      }

      return null;
    }

    function buildSubSnapshot(providerKey, label, windows) {
      var rank = (forecastApi && forecastApi.STATUS_RANK) || { idle: 0, ok: 1, tight: 2, exhaust: 3 };
      var worst = null;
      var lowest = null;
      for (var i = 0; i < windows.length; i += 1) {
        var w = windows[i];
        if (!lowest || w.remaining < lowest.remaining) lowest = w;
        if (
          !worst ||
          (rank[w.forecast.status] || 0) > (rank[worst.status] || 0) ||
          ((rank[w.forecast.status] || 0) === (rank[worst.status] || 0) && w.remaining < worst.remaining)
        ) {
          worst = w.forecast;
        }
      }
      return {
        provider: providerKey,
        rawKey: providerKey,
        label: label,
        windows: windows,
        lowestRemaining: lowest ? lowest.remaining : 1,
        criticalWindow: lowest,
        worstForecast: worst,
        status: worst ? worst.status : 'idle',
      };
    }

    /* ── Bar & Chip Stamping Helpers ────────────────────────────────────── */
    function stampUsageBar(barEl, providerKey, isRemainingMode) {
      if (!barEl) return '0';
      var warn = inferBarWarnLevel(barEl, isRemainingMode);
      setStamp(barEl, 'data-orca-prism-usage-bar', '1');
      setStamp(barEl, 'data-orca-prism-usage-warn', warn);
      if (providerKey) setStamp(barEl, 'data-orca-prism-provider', providerKey);
      var fill = barEl.firstElementChild;
      if (fill && fill.nodeType === 1) {
        setStamp(fill, 'data-orca-prism-usage-fill', '1');
      }
      state.styledBars += 1;
      return warn;
    }

    /* ── 1. Status Bar Usage Strip Decoration ───────────────────────────── */
    function decorateStatusBar() {
      var area = doc.querySelector('[data-usage-area]');
      state.usageAreaFound = Boolean(area);
      state.styledChips = 0;
      state.hiddenChips = 0;
      var hiddenProviders = getHiddenQuotaProviders();
      state.hiddenQuotaProviders = hiddenProviders.slice();
      if (!area) return;

      var statusBar = area.closest('[data-orca-status-bar]');
      if (statusBar) setStamp(statusBar, 'data-orca-prism-status-bar', '1');
      setStamp(area, 'data-orca-prism-usage-area', '1');

      // Sync measure nodes so Orca's ResizeObserver computes accurate pill widths!
      var measureProviders = [];
      var measureProviderSet = new Set();
      var svgToProvider = new Map();

      var measureUnit = area.querySelector('[data-measure-unit]');
      if (measureUnit) {
        var unitTarget = measureUnit.querySelector('span') || measureUnit;
        setStamp(unitTarget, 'data-orca-prism-usage-unit', '1');
      }
      var measureMore = area.querySelector('[data-measure-more]');
      if (measureMore) {
        var moreTarget = measureMore.querySelector('span') || measureMore;
        setStamp(moreTarget, 'data-orca-prism-usage-more', '1');
      }

      var measureChips = area.querySelectorAll('[data-measure-chip]');
      for (var m = 0; m < measureChips.length; m += 1) {
        var mc = measureChips[m];
        var rawProv = mc.getAttribute('data-measure-chip') || '';
        var prov = inferProviderKey(rawProv) || rawProv.toLowerCase();
        if (prov && !measureProviderSet.has(prov)) {
          measureProviderSet.add(prov);
          measureProviders.push(prov);
        }
        var sig = svgSignature(mc);
        if (sig && prov && !svgToProvider.has(sig)) {
          svgToProvider.set(sig, prov);
        }
        var mcIdentity = resolveUsageIdentity(mc, prov);
        var mcHidden = Boolean(mcIdentity && isProviderHidden(mcIdentity, hiddenProviders));
        setStamp(mc, 'data-orca-usage-hidden', mcHidden ? '1' : null);
        var chipBox = mc.firstElementChild && mc.firstElementChild.tagName === 'SPAN' ? mc.firstElementChild : mc;
        if (chipBox !== mc) setStamp(chipBox, 'data-orca-usage-hidden', null);
        setStamp(chipBox, 'data-orca-prism-usage-chip', '1');
        if (prov) setStamp(chipBox, 'data-orca-prism-provider', prov);
      }

      var refreshBtn = area.querySelector('[data-usage-refresh]');
      if (refreshBtn) setStamp(refreshBtn, 'data-orca-prism-usage-refresh', '1');

      var trigger = area.querySelector('button[data-usage-trigger], [data-usage-trigger]');
      if (!trigger) return;
      setStamp(trigger, 'data-orca-prism-usage-trigger', '1');

      var isRemainingMode = true;
      var unitStamped = false;
      var unitEl = null;
      var chipIdx = 0;
      var totalChips = 0;
      var visibleChips = 0;
      var triggerNodes = [];

      // Inspect direct children of trigger first (standard Orca structure)
      var directChildren = Array.from(trigger.children);
      for (var i = 0; i < directChildren.length; i += 1) {
        var child = directChildren[i];
        if (!child || child.nodeType !== 1) continue;
        if (child.classList?.contains('sr-only')) continue;

        var txt = (child.textContent || '').trim();
        var hasIcon = Boolean(child.querySelector('svg, img'));
        var hasBar = Boolean(child.querySelector('[data-usage-bar]'));

        // Overflow +N badge
        if (!hasIcon && !hasBar && (child.classList?.contains('inline-grid') || MORE_TEXT_RE.test(txt))) {
          setStamp(child, 'data-orca-prism-usage-more', '1');
          continue;
        }

        // Unit label ("剩余" / "已用" / "Remaining" / "Used")
        if (!unitStamped && !hasIcon && !hasBar && txt && UNIT_TEXT_RE.test(txt)) {
          setStamp(child, 'data-orca-prism-usage-unit', '1');
          unitEl = child;
          isRemainingMode = !/已用|used/i.test(txt);
          unitStamped = true;
          continue;
        }

        // Standalone separator node if present in non-flex layouts
        if (!hasIcon && !hasBar && (child.hasAttribute('data-usage-sep') || /^[·•|,/\-\s]+$/.test(txt))) {
          triggerNodes.push({ kind: 'sep', el: child, hidden: false });
          continue;
        }

        // Provider chip
        if (hasIcon || hasBar || /%|--|…|\.\.\./.test(txt)) {
          var chipProv = inferProviderFromElement(child);
          if (!chipProv) {
            var cSig = svgSignature(child);
            if (cSig && svgToProvider.has(cSig)) chipProv = svgToProvider.get(cSig);
          }
          if (!chipProv && chipIdx < measureProviders.length) {
            chipProv = measureProviders[chipIdx];
          }
          chipIdx += 1;

          var chipIdentity = resolveUsageIdentity(child, chipProv);
          var stampProv = (chipIdentity && chipIdentity.stampProvider) || chipProv;
          var chipHidden = Boolean(chipIdentity && isProviderHidden(chipIdentity, hiddenProviders));

          setStamp(child, 'data-orca-prism-usage-chip', '1');
          if (stampProv) setStamp(child, 'data-orca-prism-provider', stampProv);
          setStamp(child, 'data-orca-usage-hidden', chipHidden ? '1' : null);

          totalChips += 1;
          triggerNodes.push({ kind: 'chip', el: child, hidden: chipHidden });

          if (chipHidden) {
            state.hiddenChips += 1;
            continue;
          }

          var bars = child.querySelectorAll('[data-usage-bar="true"], [data-usage-bar]');
          var maxWarn = 0;
          for (var b = 0; b < bars.length; b += 1) {
            var bw = Number(stampUsageBar(bars[b], stampProv, isRemainingMode)) || 0;
            if (bw > maxWarn) maxWarn = bw;
          }
          // Fallback warn check if chip has no bars (e.g. "0%" text)
          if (bars.length === 0) {
            var pctM = /(\d+(?:\.\d+)?)\s*%/.exec(txt);
            if (pctM) {
              var pVal = parseFloat(pctM[1]);
              if (Number.isFinite(pVal)) {
                var usedVal = isRemainingMode ? 100 - pVal : pVal;
                if (usedVal >= 90) maxWarn = 2;
                else if (usedVal >= 80) maxWarn = 1;
              }
            }
          }

          setStamp(child, 'data-orca-prism-usage-warn', String(maxWarn));
          visibleChips += 1;
          state.styledChips += 1;
        }
      }

      // Collapse any leading, trailing, or consecutive separator nodes when adjacent chips are hidden
      var seenVisibleChip = false;
      for (var t = 0; t < triggerNodes.length; t += 1) {
        var tn = triggerNodes[t];
        if (tn.kind === 'chip') {
          if (!tn.hidden) seenVisibleChip = true;
          continue;
        }
        var hasVisibleAfter = false;
        for (var u = t + 1; u < triggerNodes.length; u += 1) {
          if (triggerNodes[u].kind === 'chip' && !triggerNodes[u].hidden) {
            hasVisibleAfter = true;
            break;
          }
        }
        var sepHidden = !seenVisibleChip || !hasVisibleAfter;
        setStamp(tn.el, 'data-orca-usage-hidden', sepHidden ? '1' : null);
      }

      if (unitEl) {
        setStamp(unitEl, 'data-orca-usage-hidden', totalChips > 0 && visibleChips === 0 ? '1' : null);
      }

      // Bind area observer if not already attached to this exact area
      if (observedArea !== area && typeof MutationObserver === 'function') {
        if (areaObserver) {
          safe(function () { areaObserver.disconnect(); });
          areaObserver = null;
        }
        observedArea = area;
        areaObserver = new MutationObserver(function () {
          if (!destroyed) scheduleSync();
        });
        areaObserver.observe(area, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['data-state', 'data-usage-tone', 'style', 'class'],
        });
      }
    }

    /* ── 2. Usage Roster Dropdown, Submenus, Tooltips & Dialogs ─────────── */
    function isUsageRosterMenu(el) {
      if (!el || !isElementVisible(el)) return false;
      // Strict exclusion of Model Picker, Effort Slider, and Command Menu
      if (el.querySelector('[role="listbox"], [cmdk-root], [data-option-id="effort"], [role="slider"]')) {
        return false;
      }
      if (el.querySelector('[data-usage-display-toggle], [data-usage-mode]')) return true;
      if (el.querySelector('[data-usage-bar]') && el.querySelector('[data-usage-window]')) return true;
      return false;
    }

    function decorateSegmentedTabs(menuEl) {
      var btns = Array.from(menuEl.querySelectorAll('button, [role="tab"], [role="radio"]'));
      var tabContainers = new Set();
      for (var i = 0; i < btns.length; i += 1) {
        var b = btns[i];
        if (b.hasAttribute('data-usage-display-toggle') || b.hasAttribute('data-usage-refresh')) continue;
        var t = (b.textContent || '').trim();
        if (TAB_WORD_RE.test(t) && b.parentElement && menuEl.contains(b.parentElement)) {
          tabContainers.add(b.parentElement);
        }
      }

      tabContainers.forEach(function (container) {
        var kids = Array.from(container.children).filter(function (c) {
          return c.tagName === 'BUTTON' || c.getAttribute('role') === 'tab' || c.getAttribute('role') === 'radio';
        });
        if (kids.length < 2) return;
        setStamp(container, 'data-orca-prism-usage-tabs', '1');
        for (var j = 0; j < kids.length; j += 1) {
          var k = kids[j];
          setStamp(k, 'data-orca-prism-usage-tab', '1');
          var cls = String(k.className || '');
          var isActive =
            k.getAttribute('aria-pressed') === 'true' ||
            k.getAttribute('aria-selected') === 'true' ||
            k.getAttribute('data-state') === 'active' ||
            k.getAttribute('data-state') === 'on' ||
            k.getAttribute('data-active') === 'true' ||
            /bg-background|bg-card|shadow-xs|shadow-sm|text-foreground/.test(cls);
          setStamp(k, 'data-orca-prism-usage-tab-active', isActive ? '1' : '0');
        }
      });
    }

    function decorateUsageMenu(menuEl) {
      var zh = isZhLocale(doc, win, menuEl);
      var isRemainingMode = detectRemainingMode(menuEl, true);

      setStamp(menuEl, 'data-orca-prism-usage-menu', '1');

      // Display toggle button (Used / Left)
      var toggle = menuEl.querySelector('[data-usage-display-toggle]');
      if (toggle) setStamp(toggle, 'data-orca-prism-usage-toggle', '1');

      // Detailed / Compact segmented control
      decorateSegmentedTabs(menuEl);

      // Provider cards
      var hiddenProviders = getHiddenQuotaProviders();
      var modeNodes = Array.from(menuEl.querySelectorAll('[data-usage-mode]'));
      var cardMenuItems = new Set();

      for (var i = 0; i < modeNodes.length; i += 1) {
        var modeEl = modeNodes[i];
        var cardEl = modeEl.closest('[role="menuitem"]') || modeEl;
        cardMenuItems.add(cardEl);

        var rowText = (modeEl.textContent || '').trim();
        var prov = inferProviderFromElement(modeEl) || inferProviderFromElement(cardEl);
        var cardIdentity = resolveUsageIdentity(modeEl, prov) || resolveUsageIdentity(cardEl, prov);
        var cardHidden = Boolean(cardIdentity && isProviderHidden(cardIdentity, hiddenProviders));

        setStamp(cardEl, 'data-orca-prism-usage-card', '1');
        if (prov) {
          setStamp(cardEl, 'data-orca-prism-provider', prov);
          setStamp(modeEl, 'data-orca-prism-provider', prov);
        }
        setStamp(cardEl, 'data-orca-usage-hidden', cardHidden ? '1' : null);

        if (cardHidden) {
          clearStampsOn(modeEl, ['data-orca-prism-pace', 'data-orca-prism-pace-label']);
          continue;
        }

        if (prov === 'antigravity') {
          var subWindows = modeEl.querySelectorAll('[data-usage-window]');
          for (var sw = 0; sw < subWindows.length; sw += 1) {
            var swEl = subWindows[sw];
            var swTxt = (swEl.textContent || '').toLowerCase();
            var swId = null;
            if (/claude|gpt|3p/.test(swTxt) && !/gemini/.test(swTxt)) {
              swId = { id: 'claude-gpt', key: 'claude', sourceProvider: 'antigravity' };
            } else if (/gemini/.test(swTxt) && !/claude|gpt|3p/.test(swTxt)) {
              swId = { id: 'gemini', key: 'gemini', sourceProvider: 'antigravity' };
            }
            setStamp(swEl, 'data-orca-usage-hidden', swId && isProviderHidden(swId, hiddenProviders) ? '1' : null);
          }
        }

        // Decorate bars inside this provider card
        var bars = modeEl.querySelectorAll('[data-usage-bar="true"], [data-usage-bar]');
        var maxWarn = 0;
        for (var b = 0; b < bars.length; b += 1) {
          var bw = Number(stampUsageBar(bars[b], prov, isRemainingMode)) || 0;
          if (bw > maxWarn) maxWarn = bw;
        }
        setStamp(cardEl, 'data-orca-prism-usage-warn', String(maxWarn));

        // Stamp header & title targets so CSS renders inline pace badge cleanly beside title (skipping icon box!)
        var headEl = modeEl.firstElementChild;
        var titleTarget = null;
        if (headEl && !headEl.hasAttribute('data-usage-window')) {
          setStamp(headEl, 'data-orca-prism-usage-card-head', '1');
          titleTarget = pickCardTitleTarget(headEl);
          if (titleTarget) setStamp(titleTarget, 'data-orca-prism-usage-card-title', '1');
        }

        // Honest real-data pace forecast ONLY from live window.api.rateLimits snapshot
        var isUnavailableRow = bars.length === 0 && UNAVAIL_TEXT_RE.test(rowText);
        var snap = !isUnavailableRow ? findSnapshotForProvider(prov, rowText) : null;
        if (snap && snap.worstForecast && forecastApi) {
          var paceStatus = snap.worstForecast.status;
          var lbl = forecastApi.paceLabel(paceStatus, zh ? 'zh-CN' : 'en');
          setStamp(modeEl, 'data-orca-prism-pace', paceStatus);
          setStamp(modeEl, 'data-orca-prism-pace-label', lbl);
          if (titleTarget) {
            setStamp(titleTarget, 'data-orca-prism-pace', paceStatus);
            setStamp(titleTarget, 'data-orca-prism-pace-label', lbl);
          }
        } else {
          clearStampsOn(modeEl, ['data-orca-prism-pace', 'data-orca-prism-pace-label']);
          if (titleTarget) clearStampsOn(titleTarget, ['data-orca-prism-pace', 'data-orca-prism-pace-label']);
        }
      }

      // Footer action items (e.g. "Usage details & history", "Manage Accounts…")
      var allMenuItems = menuEl.querySelectorAll('[role="menuitem"]');
      for (var m = 0; m < allMenuItems.length; m += 1) {
        var mi = allMenuItems[m];
        if (cardMenuItems.has(mi)) continue;
        if (mi.querySelector('[data-usage-mode], [data-usage-display-toggle], [data-usage-refresh]')) continue;
        if (mi.hasAttribute('data-usage-refresh')) continue;
        var miTxt = (mi.textContent || '').trim();
        if (miTxt.length >= 2) {
          setStamp(mi, 'data-orca-prism-usage-footer-item', '1');
        }
      }
    }

    function decorateSecondaryUsageSurfaces() {
      var hiddenProviders = getHiddenQuotaProviders();
      // 1. Submenus
      var subs = doc.querySelectorAll('[data-slot="dropdown-menu-sub-content"][data-state="open"]');
      for (var i = 0; i < subs.length; i += 1) {
        var sub = subs[i];
        if (!isElementVisible(sub)) continue;
        if (!sub.querySelector('[data-usage-bar], [data-usage-display-toggle], [data-usage-mode]')) continue;
        setStamp(sub, 'data-orca-prism-usage-sub', '1');
        var remMode = detectRemainingMode(sub, true);
        var subProv = inferProviderFromElement(sub);
        sub.querySelectorAll('[role="menuitem"], [data-usage-mode]').forEach(function (row) {
          var rowId = resolveUsageIdentity(row, subProv);
          setStamp(row, 'data-orca-usage-hidden', rowId && isProviderHidden(rowId, hiddenProviders) ? '1' : null);
        });
        sub.querySelectorAll('[data-usage-bar="true"], [data-usage-bar]').forEach(function (bar) {
          var rowProv = inferProviderFromElement(bar.closest('[role="menuitem"], [data-usage-mode], [data-usage-window]')) || subProv;
          stampUsageBar(bar, rowProv, remMode);
        });
      }

      // 2. Tooltips containing usage bars
      var tips = doc.querySelectorAll('[data-slot="tooltip-content"]');
      for (var t = 0; t < tips.length; t += 1) {
        var tip = tips[t];
        if (!isElementVisible(tip)) continue;
        if (!tip.querySelector('[data-usage-bar]')) continue;
        setStamp(tip, 'data-orca-prism-usage-tooltip', '1');
        var tipProv = inferProviderFromElement(tip);
        tip.querySelectorAll('[data-usage-bar="true"], [data-usage-bar]').forEach(function (bar) {
          stampUsageBar(bar, tipProv, true);
        });
      }

      // 3. Compact usage-focused dialogs (always style usage bars inside any visible dialog/pane)
      var dialogs = doc.querySelectorAll('[data-slot="dialog-content"], [role="dialog"]');
      for (var d = 0; d < dialogs.length; d += 1) {
        var dlg = dialogs[d];
        if (!isElementVisible(dlg)) continue;
        if (!dlg.querySelector('[data-usage-bar]')) continue;
        if (isUsageFocusedDialog(dlg)) {
          setStamp(dlg, 'data-orca-prism-usage-dialog', '1');
        } else {
          clearStampsOn(dlg, ['data-orca-prism-usage-dialog']);
        }
        var dlgRem = detectRemainingMode(dlg, true);
        dlg.querySelectorAll('[data-usage-mode]').forEach(function (row) {
          var rowId = resolveUsageIdentity(row, inferProviderFromElement(row));
          setStamp(row, 'data-orca-usage-hidden', rowId && isProviderHidden(rowId, hiddenProviders) ? '1' : null);
        });
        dlg.querySelectorAll('[data-usage-bar="true"], [data-usage-bar]').forEach(function (bar) {
          var rowProv = inferProviderFromElement(bar.closest('[data-usage-mode], [data-usage-window], section, article, div'));
          stampUsageBar(bar, rowProv, dlgRem);
        });
      }
    }

    /* ── 3. Docked Obsidian Prism Starfield HUD Portal ──────────────────── */
    function stopHudRaf() {
      if (hudRafId) {
        cancelAnimationFrame(hudRafId);
        hudRafId = 0;
      }
      hudLastDrawAt = 0;
    }

    function drawHudCanvas(nowTs) {
      if (!hudCanvasEl || !hudCtx || !hudEl || !hudVisible) return;
      var rect = hudEl.getBoundingClientRect();
      var w = Math.max(180, Math.round(rect.width || 320));
      var h = Math.max(48, Math.round(rect.height || 66));
      var dpr = Math.min(win.devicePixelRatio || 1, 2);
      var pw = Math.round(w * dpr);
      var ph = Math.round(h * dpr);

      if (hudCanvasEl.width !== pw || hudCanvasEl.height !== ph) {
        hudCanvasEl.width = pw;
        hudCanvasEl.height = ph;
      }

      var ctx = hudCtx;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      var dark = isDarkTheme();
      var t = isMotionReduced() ? 0 : (nowTs || 0) * 0.001;
      var thCols = (cachedTheme || safe(getTheme) || {}).colors || {};

      // Deep smoked-obsidian cosmic backdrop gradient
      var baseGrad = ctx.createLinearGradient(0, 0, w, h);
      if (dark) {
        baseGrad.addColorStop(0, thCols.hudBg0 || 'rgba(10, 12, 20, 0.96)');
        baseGrad.addColorStop(0.55, thCols.hudBg1 || 'rgba(13, 16, 26, 0.94)');
        baseGrad.addColorStop(1, thCols.hudBg2 || 'rgba(9, 11, 18, 0.97)');
      } else {
        baseGrad.addColorStop(0, 'rgba(241, 245, 252, 0.96)');
        baseGrad.addColorStop(1, 'rgba(229, 236, 248, 0.96)');
      }
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, w, h);

      // Status-aware aurora nebula clouds
      var c1, c2, c3;
      if (hudStatus === 'exhaust') {
        c1 = 'rgba(244, 63, 94, 0.24)';
        c2 = 'rgba(168, 85, 247, 0.20)';
        c3 = 'rgba(251, 113, 133, 0.14)';
      } else if (hudStatus === 'tight') {
        c1 = 'rgba(245, 158, 11, 0.23)';
        c2 = 'rgba(234, 88, 12, 0.16)';
        c3 = 'rgba(99, 102, 241, 0.14)';
      } else {
        c1 = thCols.hudCloud0 || 'rgba(56, 189, 248, 0.22)';
        c2 = thCols.hudCloud1 || 'rgba(99, 102, 241, 0.20)';
        c3 = thCols.hudCloud2 || 'rgba(168, 85, 247, 0.16)';
      }

      var drift1 = Math.sin(t * 0.55) * w * 0.08;
      var drift2 = Math.cos(t * 0.42) * w * 0.09;

      var g1 = ctx.createRadialGradient(w * 0.18 + drift1, h * 0.18, 2, w * 0.18 + drift1, h * 0.18, w * 0.46);
      g1.addColorStop(0, c1);
      g1.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, w, h);

      var g2 = ctx.createRadialGradient(w * 0.78 + drift2, h * 0.82, 2, w * 0.78 + drift2, h * 0.82, w * 0.5);
      g2.addColorStop(0, c2);
      g2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, w, h);

      // Subtle horizon aurora ribbon across the top edge
      var ribbon = ctx.createLinearGradient(0, 0, w, 0);
      ribbon.addColorStop(0, colorWithAlpha(c1, 0, [56, 189, 248]));
      ribbon.addColorStop(0.25, c1);
      ribbon.addColorStop(0.6, c2);
      ribbon.addColorStop(0.85, c3);
      ribbon.addColorStop(1, colorWithAlpha(c3, 0, [168, 85, 247]));
      ctx.fillStyle = ribbon;
      ctx.fillRect(0, 0, w, 2.5);

      // Twinkling cosmic starfield particles (inspired by effort-visuals.js)
      for (var i = 0; i < HUD_STARS.length; i += 1) {
        var st = HUD_STARS[i];
        var sx = ((st.x + t * st.speed) % 1) * w;
        var sy = st.y * h;
        var twinkle = 0.55 + 0.45 * Math.sin(t * 2.1 + st.phase);
        var alpha = clamp(st.bright * twinkle * (dark ? 0.85 : 0.42), 0.08, 0.95);

        ctx.beginPath();
        ctx.arc(sx, sy, st.r, 0, Math.PI * 2);
        ctx.fillStyle = dark
          ? colorWithAlpha(thCols.hudStar, alpha.toFixed(3), [232, 242, 255])
          : 'rgba(79, 70, 229, ' + alpha.toFixed(3) + ')';
        ctx.fill();

        if (st.r > 1.15 && twinkle > 0.78) {
          ctx.beginPath();
          ctx.arc(sx, sy, st.r * 2.3, 0, Math.PI * 2);
          ctx.fillStyle = hudStatus === 'exhaust'
            ? 'rgba(251, 113, 133, ' + (alpha * 0.28).toFixed(3) + ')'
            : hudStatus === 'tight'
              ? 'rgba(251, 191, 36, ' + (alpha * 0.28).toFixed(3) + ')'
              : colorWithAlpha(thCols.hudStarHalo, (alpha * 0.28).toFixed(3), [125, 211, 252]);
          ctx.fill();
        }
      }
    }

    function stepHudLoop(ts) {
      hudRafId = 0;
      if (destroyed || !hudVisible || !activeMenuEl || !activeMenuEl.isConnected || doc.hidden) {
        hudLastDrawAt = 0;
        return;
      }
      if (hudLastDrawAt === 0 || ts - hudLastDrawAt >= 33) {
        hudLastDrawAt = ts;
        positionHud(activeMenuEl);
        drawHudCanvas(ts);
      }
      if (!isMotionReduced()) {
        hudRafId = requestAnimationFrame(stepHudLoop);
      }
    }

    function ensureHudMounted() {
      if (hudEl && hudEl.isConnected) return hudEl;
      runGuardedMut(function () {
        var existing = doc.getElementById(HUD_ID);
        if (existing) existing.remove();

        var el = doc.createElement('div');
        el.id = HUD_ID;
        el.className = 'orca-prism-usage-hud';
        el.setAttribute('data-orca-prism-owned', '1');
        el.setAttribute('role', 'status');
        el.setAttribute('aria-live', 'polite');

        var cv = doc.createElement('canvas');
        cv.id = HUD_CANVAS_ID;
        cv.className = 'orca-uh-canvas';
        cv.setAttribute('aria-hidden', 'true');
        cv.width = 320;
        cv.height = 68;

        var content = doc.createElement('div');
        content.className = 'orca-uh-content';

        var top = doc.createElement('div');
        top.className = 'orca-uh-top';

        var lead = doc.createElement('div');
        lead.className = 'orca-uh-lead';

        var spark = doc.createElement('span');
        spark.className = 'orca-uh-spark';
        spark.setAttribute('aria-hidden', 'true');
        spark.textContent = '✦';

        var title = doc.createElement('span');
        title.className = 'orca-uh-title';

        var sep = doc.createElement('span');
        sep.className = 'orca-uh-sep';
        sep.setAttribute('aria-hidden', 'true');
        sep.textContent = '·';

        var crit = doc.createElement('span');
        crit.className = 'orca-uh-critical';

        lead.appendChild(spark);
        lead.appendChild(title);
        lead.appendChild(sep);
        lead.appendChild(crit);

        var statusPill = doc.createElement('span');
        statusPill.className = 'orca-uh-status-pill';

        top.appendChild(lead);
        top.appendChild(statusPill);

        var pills = doc.createElement('div');
        pills.className = 'orca-uh-pills';

        content.appendChild(top);
        content.appendChild(pills);
        el.appendChild(cv);
        el.appendChild(content);

        (doc.body || doc.documentElement).appendChild(el);

        hudEl = el;
        hudCanvasEl = cv;
        hudCtx = safe(function () { return cv.getContext('2d'); }) || null;
        hudTopLeadEl = lead;
        hudTitleEl = title;
        hudCritEl = crit;
        hudStatusPillEl = statusPill;
        hudPillsEl = pills;
      });
      return hudEl;
    }

    function renderHudContent(menuEl) {
      if (!hudEl || !hudEl.isConnected) return;
      var zh = isZhLocale(doc, win, menuEl);

      // Compute fresh forecast snapshot from real rateLimits (filtered by hiddenQuotaProviders)
      recomputeForecastState();

      var overallStatus = criticalWindow ? criticalWindow.status : 'idle';
      hudStatus = overallStatus;
      hudEl.setAttribute('data-status', overallStatus);

      if (criticalWindow && forecastApi) {
        var remPct = Math.round(clamp(criticalWindow.remaining * 100, 0, 100));
        var isHealthy = overallStatus === 'ok' || overallStatus === 'idle';
        var winShort = formatWindowShortLabel(criticalWindow.windowKey, zh);
        var eta = criticalWindow.resetInMs > 0 ? forecastApi.formatDurationCompact(criticalWindow.resetInMs) : '';

        hudTitleEl.textContent = isHealthy
          ? (zh ? '配额健康' : 'Quota Healthy')
          : (zh ? '最紧配额' : 'Bottleneck');

        var detailParts = [criticalWindow.label, winShort, remPct + '%'];
        if (eta) detailParts.push('· ' + eta);
        hudCritEl.textContent = detailParts.join(' ');

        hudStatusPillEl.textContent = forecastApi.paceLabel(overallStatus, zh ? 'zh-CN' : 'en');
        hudStatusPillEl.setAttribute('data-pace', overallStatus);
        hudStatusPillEl.hidden = false;
      } else {
        hudTitleEl.textContent = zh ? '配额遥测' : 'Quota Telemetry';
        hudCritEl.textContent = zh ? '等待实时配额数据' : 'Waiting for live quotas';
        hudStatusPillEl.textContent = zh ? '空闲' : 'Idle';
        hudStatusPillEl.setAttribute('data-pace', 'idle');
        hudStatusPillEl.hidden = false;
      }

      // Render active provider mini-pills (real metered providers only)
      runGuardedMut(function () {
        hudPillsEl.textContent = '';
        if (providerSnapshots.length === 0) {
          hudPillsEl.hidden = true;
          return;
        }
        hudPillsEl.hidden = false;

        // Sort tightest remaining first so critical providers are immediately visible
        var ordered = providerSnapshots.slice().sort(function (a, b) {
          return a.lowestRemaining - b.lowestRemaining;
        });

        for (var i = 0; i < ordered.length && i < 6; i += 1) {
          var snap = ordered[i];
          var remP = Math.round(clamp(snap.lowestRemaining * 100, 0, 100));
          var pStatus = snap.status || 'idle';
          var pLabel = forecastApi ? forecastApi.paceLabel(pStatus, zh ? 'zh-CN' : 'en') : pStatus;

          var pill = doc.createElement('span');
          pill.className = 'orca-uh-pill';
          pill.setAttribute('data-provider', snap.provider);
          pill.setAttribute('data-pace', pStatus);

          var dot = doc.createElement('span');
          dot.className = 'orca-uh-dot';
          dot.setAttribute('aria-hidden', 'true');

          var name = doc.createElement('span');
          name.className = 'orca-uh-pname';
          name.textContent = snap.label;

          var pct = doc.createElement('span');
          pct.className = 'orca-uh-ppct';
          pct.textContent = remP + '%';

          var pace = doc.createElement('span');
          pace.className = 'orca-uh-ppace';
          pace.textContent = pLabel;

          pill.appendChild(dot);
          pill.appendChild(name);
          pill.appendChild(pct);
          pill.appendChild(pace);
          hudPillsEl.appendChild(pill);
        }
      });
    }

    function positionHud(menuEl) {
      if (!hudEl || !hudEl.isConnected || !menuEl || !menuEl.isConnected) return;
      var mr = menuEl.getBoundingClientRect();
      if (!mr || mr.width < 40 || mr.height < 20) return;

      var vw = win.innerWidth || doc.documentElement.clientWidth || 1280;
      var vh = win.innerHeight || doc.documentElement.clientHeight || 800;

      var targetW = Math.round(clamp(mr.width, 280, Math.max(280, vw - 16)));
      hudEl.style.width = targetW + 'px';

      var hudH = Math.round(hudEl.offsetHeight || hudEl.getBoundingClientRect().height || 66);
      var left = Math.round(clamp(mr.left, 8, Math.max(8, vw - targetW - 8)));
      var topAbove = Math.round(mr.top - hudH - 6);

      if (topAbove >= 8) {
        hudEl.style.top = topAbove + 'px';
        hudEl.setAttribute('data-dock', 'top');
        hudEl.removeAttribute('data-compact');
      } else if (mr.bottom + 6 + hudH <= vh - 8) {
        hudEl.style.top = Math.round(mr.bottom + 6) + 'px';
        hudEl.setAttribute('data-dock', 'bottom');
        hudEl.removeAttribute('data-compact');
      } else {
        hudEl.style.top = '8px';
        hudEl.setAttribute('data-dock', 'top');
        hudEl.setAttribute('data-compact', '1');
      }
      hudEl.style.left = left + 'px';
    }

    function showHudForMenu(menuEl) {
      var el = ensureHudMounted();
      if (!el) return;
      hudVisible = true;
      state.hudVisible = true;
      el.setAttribute('data-visible', '1');
      el.hidden = false;

      // Register our unmanaged HUD portal with prismRim for 300Hz specular rim glow (React-safe!)
      if (prismRim && getConfig()?.prismRim !== false) {
        el.setAttribute('data-ag-cs-prism-box', '1');
        safe(function () { prismRim.mountNewBoxes?.(); });
      }

      renderHudContent(menuEl);
      positionHud(menuEl);
      drawHudCanvas(performance.now());

      if (!isMotionReduced() && !hudRafId) {
        hudRafId = requestAnimationFrame(stepHudLoop);
      }
    }

    function hideHud() {
      stopHudRaf();
      hudVisible = false;
      state.hudVisible = false;
      if (hudEl) {
        hudEl.setAttribute('data-visible', '0');
        hudEl.hidden = true;
        hudEl.removeAttribute('data-ag-cs-prism-box');
      }
    }

    function removeHud() {
      hideHud();
      if (hudEl) {
        hudEl.remove();
        hudEl = null;
      }
      hudCanvasEl = null;
      hudCtx = null;
      hudTopLeadEl = null;
      hudTitleEl = null;
      hudCritEl = null;
      hudStatusPillEl = null;
      hudPillsEl = null;
    }

    /* ── Master Sync ────────────────────────────────────────────────────── */
    function findOpenUsageMenu() {
      var menus = doc.querySelectorAll('[data-slot="dropdown-menu-content"][data-state="open"]');
      for (var i = 0; i < menus.length; i += 1) {
        if (isUsageRosterMenu(menus[i])) return menus[i];
      }
      return null;
    }

    function sync() {
      if (destroyed) return;
      state.styledBars = 0;

      runGuardedMut(function () {
        decorateStatusBar();

        var openMenu = findOpenUsageMenu();
        if (openMenu) {
          var newlyOpened = openMenu !== activeMenuEl;
          activeMenuEl = openMenu;
          state.menuOpen = true;
          decorateUsageMenu(openMenu);
          if (newlyOpened) fetchRateLimits();
          showHudForMenu(openMenu);
        } else {
          if (activeMenuEl) {
            clearStampsOn(activeMenuEl, ['data-orca-prism-usage-menu']);
            activeMenuEl = null;
          }
          state.menuOpen = false;
          hideHud();
        }

        decorateSecondaryUsageSurfaces();
      });
    }

    function scheduleSync() {
      if (destroyed || syncTimer) return;
      syncTimer = setTimeout(function () {
        syncTimer = 0;
        if (!destroyed) sync();
      }, 45);
    }

    /* ── Listeners & Observers ──────────────────────────────────────────── */
    var onResizeOrScroll = function () {
      if (!destroyed && hudVisible && activeMenuEl && activeMenuEl.isConnected) {
        positionHud(activeMenuEl);
        drawHudCanvas(performance.now());
      }
    };

    var onKeyDown = function (ev) {
      if (destroyed || !ev) return;
      if (ev.key === 'Escape' && hudVisible) {
        scheduleSync();
      }
    };

    var onVisChange = function () {
      if (destroyed) return;
      if (doc.hidden) {
        stopHudRaf();
      } else if (hudVisible && activeMenuEl && activeMenuEl.isConnected && !isMotionReduced() && !hudRafId) {
        hudRafId = requestAnimationFrame(stepHudLoop);
      }
    };

    win.addEventListener('resize', onResizeOrScroll, { passive: true });
    win.addEventListener('scroll', onResizeOrScroll, { passive: true, capture: true });
    doc.addEventListener('keydown', onKeyDown, { passive: true, capture: true });
    doc.addEventListener('visibilitychange', onVisChange);

    if (typeof MutationObserver === 'function' && doc.body) {
      bodyObserver = new MutationObserver(function (records) {
        if (destroyed) return;
        for (var i = 0; i < records.length; i += 1) {
          var m = records[i];
          var target = m.target;
          if (target && target.nodeType === 1) {
            if (target.id === HUD_ID || target.closest?.('#' + HUD_ID)) continue;
            if (target.getAttribute?.('data-orca-prism-owned') === '1') continue;
          }
          if (m.type === 'childList') {
            var relevant = false;
            for (var a = 0; a < m.addedNodes.length; a += 1) {
              var an = m.addedNodes[a];
              if (an.nodeType === 1 && an.getAttribute?.('data-orca-prism-owned') !== '1') {
                if (
                  an.matches?.('[data-slot="dropdown-menu-content"], [data-slot="dropdown-menu-sub-content"], [data-slot="tooltip-content"], [data-slot="dialog-content"], [role="dialog"], [data-usage-area], [data-usage-mode], [data-usage-bar]') ||
                  an.querySelector?.('[data-slot="dropdown-menu-content"], [data-slot="dropdown-menu-sub-content"], [data-slot="tooltip-content"], [data-usage-area], [data-usage-mode], [data-usage-bar]')
                ) {
                  relevant = true;
                  break;
                }
              }
            }
            if (!relevant && m.removedNodes.length > 0 && activeMenuEl && !activeMenuEl.isConnected) {
              relevant = true;
            }
            if (relevant) {
              scheduleSync();
              return;
            }
          } else if (m.type === 'attributes') {
            if (
              target.matches?.('[data-slot="dropdown-menu-content"], [data-slot="dropdown-menu-sub-content"], [data-usage-trigger], [data-usage-display-toggle], [data-usage-mode], [data-usage-bar]')
            ) {
              scheduleSync();
              return;
            }
          }
        }
      });

      bodyObserver.observe(doc.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-state', 'data-usage-display-toggle', 'data-usage-mode', 'data-usage-tone', 'aria-expanded'],
      });
    }

    subscribeRateLimits();
    sync();

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      state.mounted = false;

      if (syncTimer) {
        clearTimeout(syncTimer);
        syncTimer = 0;
      }
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = 0;
      }
      while (unsubscribers.length) {
        safe(unsubscribers.pop());
      }
      if (areaObserver) {
        safe(function () { areaObserver.disconnect(); });
        areaObserver = null;
      }
      observedArea = null;
      if (bodyObserver) {
        safe(function () { bodyObserver.disconnect(); });
        bodyObserver = null;
      }

      win.removeEventListener('resize', onResizeOrScroll);
      win.removeEventListener('scroll', onResizeOrScroll, { capture: true });
      doc.removeEventListener('keydown', onKeyDown, { capture: true });
      doc.removeEventListener('visibilitychange', onVisChange);

      removeHud();
      clearAllStamps();
      activeMenuEl = null;
    }

    return {
      destroy: destroy,
      dispose: destroy,
      updateConfig: function (nextConfig) {
        if (destroyed) return;
        if (nextConfig && typeof nextConfig === 'object') {
          config = { ...config, ...nextConfig };
        }
        recomputeForecastState();
        sync();
      },
      refresh: function () {
        if (destroyed) return;
        fetchRateLimits();
        sync();
      },
      refreshTheme: function (nextTheme) {
        if (destroyed) return;
        if (nextTheme !== undefined) cachedTheme = nextTheme;
        if (hudVisible && hudCanvasEl && hudCtx) {
          drawHudCanvas(typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
        }
      },
      sync: sync,
      getState: function () {
        return { ...state, hiddenQuotaProviders: (state.hiddenQuotaProviders || []).slice() };
      },
    };
  }

  return Object.freeze({
    HUD_ID: HUD_ID,
    HUD_CANVAS_ID: HUD_CANVAS_ID,
    ALL_STAMPED_ATTRS: ALL_STAMPED_ATTRS,
    inferProviderKey: inferProviderKey,
    parseBarWidthPercent: parseBarWidthPercent,
    inferBarWarnLevel: inferBarWarnLevel,
    mountUsagePanel: mountUsagePanel,
  });
});
