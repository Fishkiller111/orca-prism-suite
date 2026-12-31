/*
 * Orca Prism Suite — Context Window Water Vial, Frosted Popover & Footer Telemetry Strip
 * Visual layout & water vial physics adapted from RMvdesi/obsidian-prism (GPL-3.0-only).
 * Zero fabricated telemetry: displays real Orca DOM/Fiber context usage, measured streaming
 * TPS/TTFT, and live `window.api.rateLimits` quotas only when available.
 */
(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module && typeof module.exports === 'object') {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.__orcaPrismContextVial = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (G) {
  'use strict';

  var STORAGE_KEY = 'orcaPrism.vialMode';
  var PULSE_BAR_ID = 'orca-prism-pulse-bar';
  var QUOTA_POPOVER_ID = 'orca-prism-quota-vial-popover';
  var TOK_POPOVER_ID = 'orca-prism-tok-popover';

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

  function isZhLocale(doc, win) {
    var htmlLang = doc?.documentElement?.getAttribute?.('lang') || '';
    var navLang = win?.navigator?.language || '';
    var ctxBtn = doc?.querySelector?.('button[data-native-chat-context-usage]');
    var aria = ctxBtn?.getAttribute?.('aria-label') || '';
    if (/[\u4e00-\u9fff]/.test(aria)) return true;
    if (/^zh/i.test(htmlLang) || /^zh/i.test(navLang)) return true;
    return false;
  }

  function getStrings(zh) {
    if (zh) {
      return {
        title: '上下文窗口',
        vial: '实体试管',
        bar: '极简长条',
        used: '已用',
        left: '剩余',
        estimated: '估算',
        idle: '待命',
        model: '当前模型',
        remainingCap: '剩余容量',
        contextLimit: '上下文上限',
        throughput: '吞吐速率',
        fiveQuota: '5h 配额',
        weekQuota: '周配额',
        fiveShort: '5h',
        weekShort: '周',
        dayShort: '日',
        monthShort: '月',
        fiveWin: '5h窗口',
        weekWin: '周额度',
        dayWin: '日额度',
        monthWin: '月额度',
        paceOk: '充裕',
        paceTight: '偏紧',
        paceLow: '将耗尽',
        paceIdle: '空闲',
        paceTightShort: '偏紧',
        paceExhaust: '将耗尽',
        paceUnconfigured: '未配置',
        quotaShort: '配额',
        quotaUnavailable: '暂无可用配额',
        quotaTitle: '配额监控',
        quotaDialogLabel: '配额试管',
        fiveTubeLabel: '5h窗口',
        weekTubeLabel: '周额度',
        dayTubeLabel: '日额度',
        monthTubeLabel: '月额度',
        tokDialogLabel: 'Token 生成速率',
        tokTitle: '生成速率',
        tokStreaming: '生成中',
        tokWaiting: '等待首个样本',
        tokRecent: '最近一轮',
        tokIdle: '待机',
        tokExact: '精确',
        tokEst: '估算',
        tokTierUltra: '极速',
        tokTierFast: '流畅',
        tokTierSteady: '平稳',
        tokTierSlow: '偏慢',
        tokWaveEmpty: '等待流式输出采样',
        tokPeakPrefix: '峰值 ',
        tokMetricTtft: '首字延迟',
        tokMetricPeak: '本轮峰值',
        tokMetricOut: '输出 Token',
        tokMetricDur: '生成耗时',
        tokHistoryTitle: '最近轮次',
        tokClear: '清空',
        tokHistoryEmpty: '完成一轮对话后将展示历史速率对比',
        tokTurnFallback: '轮次 #',
        slices: ['系统与规则', '对话消息', '工具输出'],
        deferred: '延迟',
        inserted: '✓ 已填入',
        copied: '✓ 已复制',
        compactTitle: '填入 /compact',
      };
    }
    return {
      title: 'Context Window',
      vial: 'Water Vial',
      bar: 'Compact Bar',
      used: 'used',
      left: 'left',
      estimated: 'est.',
      idle: 'Idle',
      model: 'Model',
      remainingCap: 'Remaining',
      contextLimit: 'Context Limit',
      throughput: 'Throughput',
      fiveQuota: '5h Quota',
      weekQuota: 'Weekly',
      fiveShort: '5h',
      weekShort: 'Wk',
      dayShort: '1d',
      monthShort: 'Mo',
      fiveWin: '5h Win',
      weekWin: 'Weekly',
      dayWin: 'Daily',
      monthWin: 'Monthly',
      paceOk: 'Healthy',
      paceTight: 'Tight',
      paceLow: 'Depleting',
      paceIdle: 'Idle',
      paceTightShort: 'Tight',
      paceExhaust: 'Depleting',
      paceUnconfigured: 'Unconfigured',
      quotaShort: 'Quota',
      quotaUnavailable: 'Quota unavailable',
      quotaTitle: 'Quota Monitor',
      quotaDialogLabel: 'Quota Water Vials',
      fiveTubeLabel: '5h Win',
      weekTubeLabel: 'Weekly',
      dayTubeLabel: 'Daily',
      monthTubeLabel: 'Monthly',
      tokDialogLabel: 'Token Generation Speed',
      tokTitle: 'Generation Speed',
      tokStreaming: 'Streaming',
      tokWaiting: 'Waiting for sample',
      tokRecent: 'Last Turn',
      tokIdle: 'Idle',
      tokExact: 'Exact',
      tokEst: 'Est.',
      tokTierUltra: 'Blazing',
      tokTierFast: 'Fast',
      tokTierSteady: 'Steady',
      tokTierSlow: 'Slow',
      tokWaveEmpty: 'Awaiting stream samples',
      tokPeakPrefix: 'Peak ',
      tokMetricTtft: 'TTFT',
      tokMetricPeak: 'Peak Rate',
      tokMetricOut: 'Output Tokens',
      tokMetricDur: 'Duration',
      tokHistoryTitle: 'Recent Turns',
      tokClear: 'Clear',
      tokHistoryEmpty: 'History appears after a completed turn',
      tokTurnFallback: 'Turn #',
      slices: ['System & Rules', 'Messages', 'Tool Output'],
      deferred: 'deferred',
      inserted: '✓ Inserted',
      copied: '✓ Copied',
      compactTitle: 'Insert /compact',
    };
  }

  function readActiveModelInfo(doc, composer) {
    if (G.__orcaPrismStreamTelemetry && typeof G.__orcaPrismStreamTelemetry.readActiveModelDetails === 'function') {
      return G.__orcaPrismStreamTelemetry.readActiveModelDetails(doc, composer);
    }
    if (!doc) return { name: '', effort: '', display: '', provider: '', pool: '', explicitAgent: '', providerLabel: '', camp: 'gemini' };
    var scope = composer || doc;
    var trigger =
      scope.querySelector('[data-composer-control="model"] button[aria-haspopup="dialog"]:not([data-orca-pb-part])') ||
      scope.querySelector('[data-composer-control="model"] button:not([data-orca-pb-part])') ||
      doc.querySelector('[data-composer-control="model"] button[aria-haspopup="dialog"]:not([data-orca-pb-part])') ||
      doc.querySelector('[data-composer-control="model"] button:not([data-orca-pb-part])') ||
      doc.querySelector('[data-testid="model-selector-trigger"]');
    if (!trigger) return { name: '', effort: '', display: '', provider: '', pool: '', explicitAgent: '', providerLabel: '', camp: 'gemini' };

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
    var lower = (name + ' ' + display).toLowerCase();
    var camp = /\bclaude\b|sonnet|opus|haiku/.test(lower)
      ? 'claude'
      : /\bgpt\b|codex|openai/.test(lower)
        ? 'gpt'
        : 'gemini';

    return { name: name, effort: effort, display: display, provider: '', pool: '', explicitAgent: '', providerLabel: '', camp: camp };
  }

  function isElementVisible(el) {
    if (!el || !el.isConnected) return false;
    if (el.hidden || el.getAttribute?.('aria-hidden') === 'true') return false;
    var r = el.getBoundingClientRect?.();
    return Boolean(r && r.width > 8 && r.height > 8);
  }

  function createContextVialController(options) {
    var opts = options || {};
    var doc = opts.doc || (typeof document !== 'undefined' ? document : null);
    var win = opts.win || (typeof window !== 'undefined' ? window : G);
    var telemetryApi = opts.telemetryApi || G.__orcaPrismStreamTelemetry || null;
    var vialCore = opts.vialCore || G.__agVialCore || null;
    var forecastApi = opts.forecastApi || G.__ORCA_PRISM_USAGE_FORECAST__ || null;
    var prismRim = opts.prismRim || null;
    var onStateChange = typeof opts.onStateChange === 'function' ? opts.onStateChange : null;
    var getTelemetry = typeof opts.getTelemetry === 'function' ? opts.getTelemetry : function () { return {}; };
    var clearTelemetryHistory = typeof opts.clearTelemetryHistory === 'function' ? opts.clearTelemetryHistory : null;
    var localConfig = opts.config && typeof opts.config === 'object' ? { ...opts.config } : {};
    var getConfig = typeof opts.getConfig === 'function' ? opts.getConfig : function () { return localConfig; };
    var getTheme = typeof opts.getTheme === 'function' ? opts.getTheme : function () { return null; };
    var cachedTheme = null;
    var isDarkTheme = typeof opts.isDarkTheme === 'function' ? opts.isDarkTheme : function () { return true; };
    var isMotionReduced = typeof opts.isMotionReduced === 'function' ? opts.isMotionReduced : function () { return false; };
    var runGuardedMut = typeof opts.runGuardedMut === 'function' ? opts.runGuardedMut : function (fn) { return fn(); };

    if (!doc || !telemetryApi) {
      return {
        sync: function () {},
        refreshTheme: function () {},
        onTokenBurst: function () {},
        getDebugState: function () { return { mounted: false }; },
        dispose: function () {},
      };
    }

    function readActiveTheme() {
      return cachedTheme || safe(getTheme) || null;
    }

    function parseHexToRgbTuple(hex, fallback) {
      var s = String(hex || '').trim();
      if (s[0] === '#') {
        var h = s.slice(1);
        if (h.length === 3) {
          return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)];
        }
        if (h.length >= 6) {
          return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
        }
      }
      var m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(s);
      if (m) return [Math.round(Number(m[1])), Math.round(Number(m[2])), Math.round(Number(m[3]))];
      return fallback;
    }

    function rgbaOf(hex, alpha, fallbackRgb) {
      var rgb = parseHexToRgbTuple(hex, fallbackRgb);
      return 'rgba(' + rgb[0] + ', ' + rgb[1] + ', ' + rgb[2] + ', ' + alpha + ')';
    }

    function getThemeVialStops() {
      var th = readActiveTheme();
      if (!th || !th.vial || !Array.isArray(th.vial.stops) || th.vial.stops.length !== 4) return null;
      if (th.id === 'obsidian' && (!getConfig()?.themeOverrides || Object.keys(getConfig().themeOverrides || {}).length === 0)) {
        return null;
      }
      return th.vial.stops;
    }

    var destroyed = false;
    var savedMode = safe(function () { return win.localStorage?.getItem?.(STORAGE_KEY); });
    var mode = savedMode === 'bar' ? 'bar' : 'vial';
    var selectedQuotaGroupId = '';
    var manualPeekModelKey = '';
    var lastModelSyncKey = '';
    var allQuotaGroups = [];
    var quotaUnsubscribers = [];
    var quotaPollTimer = 0;
    var modelSelectSyncTimer = 0;

    // Footer strip refs
    var pulseBarEl = null;
    var pulseHostEl = null;
    var pulseQuotaEl = null;
    var pulseQuotaLblEl = null;
    var pulseQuotaBarEl = null;
    var pulseQuotaFillEl = null;
    var pulseQuotaPctEl = null;
    var pulseSep1El = null;
    var pulseTpsEl = null;
    var pulseTpsNumEl = null;
    var pulseSep2El = null;
    var pulseRingEl = null;
    var pulsePctEl = null;
    var pulseCtxBtnEl = null;
    var styledNativeCtxBtn = null;

    // Popover refs
    var activePopoverEl = null;
    var popoverShellEl = null;
    var hiddenNativeNodes = [];
    var vialInst = null;
    var vialCanvasEl = null;
    var vialRafId = 0;
    var vialLastFrameAt = 0;
    var hoveredSlice = -1;
    var draggingHeading = false;
    var dragLastX = 0;
    var compactResetTimer = 0;
    var popoverCleanups = [];

    // DOM elements inside context popover
    var ui = {};

    // Dedicated standalone Dual Quota Water Vial Portal refs (#orca-prism-quota-vial-popover)
    var quotaPopoverEl = null;
    var quotaUi = {};
    var quotaPopTabsSig = '';
    var quotaVialRafId = 0;
    var quotaVialLastFrameAt = 0;
    var quotaPopoverCleanups = [];
    var quotaOpenedByHover = false;
    var quotaHoverOpenTimer = 0;
    var quotaHoverCloseTimer = 0;
    var quotaDragging = false;
    var quotaPointerDown = false;
    var quotaDraggedCustom = false;
    var quotaDragStartX = 0;
    var quotaDragStartY = 0;
    var quotaDragLastX = 0;
    var quotaDragLastY = 0;
    var quotaPosLeft = 0;
    var quotaPosTop = 0;

    function createQuotaTubeRec(key) {
      return {
        key: key,
        colEl: null,
        lblEl: null,
        pctEl: null,
        slotEl: null,
        cdEl: null,
        canvasEl: null,
        inst: null,
        lastFill: -1,
        vialState: {
          fill: 0,
          empty: true,
          accentTone: 'cobalt',
          critical: false,
          camp: 'gemini',
          ratios: [0, 0, 0],
        },
      };
    }
    var quotaTubes = {
      '5h': createQuotaTubeRec('5h'),
      weekly: createQuotaTubeRec('weekly'),
    };

    // Dedicated standalone Token Generation Speed Popover refs (#orca-prism-tok-popover)
    var tokPopoverEl = null;
    var tokPopoverCleanups = [];
    var tokUi = {};
    var tokWaveRafId = 0;
    var tokWavePhase = 0;
    var tokLastHistSig = '';
    var tokDragging = false;
    var tokPointerDown = false;
    var tokDraggedCustom = false;
    var tokDragStartX = 0;
    var tokDragStartY = 0;
    var tokDragLastX = 0;
    var tokDragLastY = 0;
    var tokPosLeft = 0;
    var tokPosTop = 0;

    function notifyStateChange() {
      if (onStateChange && !destroyed) {
        safe(onStateChange);
      }
    }

    // Current snapshot state for vial-core getState()
    var state = {
      percentage: null,
      usedFraction: 0,
      usedTokens: null,
      windowTokens: null,
      estimated: false,
      rows: [],
      ratios: [0, 0, 0],
      ratiosFromRows: false,
      modelName: '',
      modelDisplay: '',
      modelAriaLabel: '',
      agentIcon: '',
      fiberAgent: '',
      tabAgent: '',
      provider: '',
      pool: '',
      explicitAgent: '',
      providerLabel: '',
      providerSource: 'none',
      camp: 'gemini',
      critical: false,
      streaming: false,
      tps: null,
      latestTps: null,
      ttftSeconds: null,
    };

    function el(tag, className, text, attrs) {
      var node = doc.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined && text !== null) node.textContent = String(text);
      if (attrs) {
        for (var k in attrs) {
          if (attrs[k] !== undefined && attrs[k] !== null) {
            node.setAttribute(k, String(attrs[k]));
          }
        }
      }
      return node;
    }

    function findPrimaryComposer() {
      var cards = Array.from(doc.querySelectorAll('.native-chat-composer-card'));
      if (!cards.length) return null;
      var ae = doc.activeElement;
      if (ae) {
        var focused = ae.closest?.('.native-chat-composer-card');
        if (focused && isElementVisible(focused)) return focused;
      }
      var visible = cards.filter(isElementVisible);
      if (!visible.length) return cards[0];
      visible.sort(function (a, b) {
        var ra = a.getBoundingClientRect();
        var rb = b.getBoundingClientRect();
        return rb.width * rb.height - ra.width * ra.height;
      });
      return visible[0];
    }

    function findContextButton(composer) {
      var scope = composer || doc;
      return (
        scope.querySelector('button[data-native-chat-context-usage]') ||
        doc.querySelector('button[data-native-chat-context-usage]')
      );
    }

    function getModelLookup() {
      return {
        name: state.modelName,
        display: state.modelDisplay,
        ariaLabel: state.modelAriaLabel,
        agentIcon: state.agentIcon,
        fiberAgent: state.fiberAgent,
        tabAgent: state.tabAgent,
        provider: state.provider,
        pool: state.pool,
        explicitAgent: state.explicitAgent,
      };
    }

    function readLiveState() {
      var composer = findPrimaryComposer();
      var ctxBtn = findContextButton(composer);
      var usage = telemetryApi.readContextUsageFromButton(ctxBtn);
      var tele = getTelemetry() || {};
      var model =
        typeof telemetryApi.readActiveModelDetails === 'function'
          ? telemetryApi.readActiveModelDetails(doc, composer)
          : readActiveModelInfo(doc, composer);

      var pct = usage.percentage;
      var usedFrac = pct !== null ? clamp(pct / 100, 0, 1) : 0;
      var layerInfo = telemetryApi.computeLayerRatios(usedFrac, usage.windowTokens, usage.rows);

      var nextModelSyncKey = [model.provider || '', model.pool || '', model.display || ''].join('|');
      if (nextModelSyncKey !== '||') {
        if (selectedQuotaGroupId && ((manualPeekModelKey && nextModelSyncKey !== manualPeekModelKey) || (lastModelSyncKey && nextModelSyncKey !== lastModelSyncKey))) {
          selectedQuotaGroupId = '';
          manualPeekModelKey = '';
        }
        lastModelSyncKey = nextModelSyncKey;
      }

      state.percentage = pct;
      state.usedFraction = usedFrac;
      state.usedTokens = usage.usedTokens;
      state.windowTokens = usage.windowTokens;
      state.estimated = usage.estimated;
      state.rows = usage.rows || [];
      state.ratios = layerInfo.ratios;
      state.ratiosFromRows = layerInfo.fromRows;
      state.modelName = model.name || '';
      state.modelDisplay = model.display || '';
      state.modelAriaLabel = model.ariaLabel || '';
      state.agentIcon = model.agentIcon || '';
      state.fiberAgent = model.fiberAgent || '';
      state.tabAgent = model.tabAgent || '';
      state.provider = model.provider || '';
      state.pool = model.pool || '';
      state.explicitAgent = model.explicitAgent || '';
      state.providerLabel = model.providerLabel || '';
      state.providerSource = model.source || 'none';
      state.camp = model.camp || 'gemini';
      state.critical = usedFrac >= 0.85;
      state.streaming = Boolean(tele.streaming);
      state.tps = tele.tps ?? null;
      state.latestTps = tele.latestTps ?? null;
      state.ttftSeconds = tele.ttftSeconds ?? null;

      return { composer: composer, ctxBtn: ctxBtn };
    }

    /* ── Real IPC Rate-Limits Integration ───────────────────────────────── */
    function getHiddenQuotaProviders() {
      var cfg = safe(getConfig) || localConfig || {};
      if (typeof telemetryApi.normalizeHiddenQuotaProviders === 'function') {
        return telemetryApi.normalizeHiddenQuotaProviders(cfg.hiddenQuotaProviders);
      }
      return Array.isArray(cfg.hiddenQuotaProviders) ? cfg.hiddenQuotaProviders : [];
    }

    function getVisibleQuotaGroups(hiddenOverride) {
      var hidden = hiddenOverride || getHiddenQuotaProviders();
      if (typeof telemetryApi.filterVisibleQuotaGroups === 'function') {
        return telemetryApi.filterVisibleQuotaGroups(allQuotaGroups, hidden);
      }
      return allQuotaGroups.slice();
    }

    function pruneSelectedQuotaGroup(visibleGroups, hiddenProviders) {
      if (!selectedQuotaGroupId) return;
      var isHidden =
        typeof telemetryApi.isQuotaProviderHidden === 'function' &&
        telemetryApi.isQuotaProviderHidden(selectedQuotaGroupId, hiddenProviders);
      var existsInVisible = visibleGroups.some(function (g) {
        return g.id === selectedQuotaGroupId || g.key === selectedQuotaGroupId || g.sourceProvider === selectedQuotaGroupId;
      });
      if (isHidden || (allQuotaGroups.length > 0 && !existsInVisible)) {
        selectedQuotaGroupId = '';
        manualPeekModelKey = '';
      }
    }

    function ingestRateLimits(raw) {
      if (destroyed) return;
      var parsed = telemetryApi.parseRateLimitsPayload(raw, Date.now());
      allQuotaGroups = parsed;
      renderFooter();
      if (activePopoverEl && popoverShellEl) renderPopoverContent();
      if (quotaPopoverEl && quotaPopoverEl.isConnected) renderQuotaPopoverContent(false);
      notifyStateChange();
    }

    function refreshRateLimits() {
      if (destroyed) return;
      var rl = win.api && win.api.rateLimits;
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
      var rl = win.api && win.api.rateLimits;
      if (!rl) return;
      if (typeof rl.onUpdate === 'function') {
        var unsub1 = safe(function () { return rl.onUpdate(ingestRateLimits); });
        if (typeof unsub1 === 'function') quotaUnsubscribers.push(unsub1);
      }
      if (typeof rl.onUsageUpdate === 'function') {
        var unsub2 = safe(function () { return rl.onUsageUpdate(ingestRateLimits); });
        if (typeof unsub2 === 'function') quotaUnsubscribers.push(unsub2);
      }
      refreshRateLimits();
      quotaPollTimer = setInterval(function () {
        if (!destroyed && !doc.hidden) refreshRateLimits();
      }, 60000);
      quotaPollTimer.unref?.();
    }

    function closeNativeContextPopoverIfOpen() {
      var openCtx = activePopoverEl || findOpenContextPopover();
      if (openCtx) {
        var ctxBtn = findContextButton(findPrimaryComposer());
        if (ctxBtn && ctxBtn.getAttribute('aria-expanded') === 'true' && typeof ctxBtn.click === 'function') {
          ctxBtn.click();
        }
        unmountPopover();
      }
    }

    /* ── 1. Footer Telemetry Strip (#orca-prism-pulse-bar) ──────────────── */
    function toggleNativeContextPopover() {
      closeQuotaVialPopover();
      closeTokPopover();
      var composer = findPrimaryComposer();
      var btn = findContextButton(composer);
      if (btn && typeof btn.click === 'function') {
        btn.click();
      }
      refreshRateLimits();
    }

    function clearStyledNativeCtxBtn() {
      if (styledNativeCtxBtn) {
        safe(function () {
          styledNativeCtxBtn.removeAttribute('data-orca-prism-ctx-styled');
          styledNativeCtxBtn.removeAttribute('data-orca-ctx-warn');
          styledNativeCtxBtn.removeAttribute('data-orca-ctx-empty');
        });
        styledNativeCtxBtn = null;
      }
    }

    function clearQuotaHoverTimers() {
      if (quotaHoverOpenTimer) {
        clearTimeout(quotaHoverOpenTimer);
        quotaHoverOpenTimer = 0;
      }
      if (quotaHoverCloseTimer) {
        clearTimeout(quotaHoverCloseTimer);
        quotaHoverCloseTimer = 0;
      }
    }

    function scheduleQuotaHoverClose() {
      if (!quotaOpenedByHover || !quotaPopoverEl || !quotaPopoverEl.isConnected) return;
      if (quotaHoverCloseTimer) clearTimeout(quotaHoverCloseTimer);
      quotaHoverCloseTimer = setTimeout(function () {
        quotaHoverCloseTimer = 0;
        if (!destroyed && quotaOpenedByHover) {
          closeQuotaVialPopover();
        }
      }, 260);
    }

    function unmountFooter() {
      clearQuotaHoverTimers();
      clearStyledNativeCtxBtn();
      if (pulseBarEl) {
        pulseBarEl.remove();
        pulseBarEl = null;
      }
      pulseHostEl = null;
      pulseQuotaEl = null;
      pulseQuotaLblEl = null;
      pulseQuotaBarEl = null;
      pulseQuotaFillEl = null;
      pulseQuotaPctEl = null;
      pulseSep1El = null;
      pulseTpsEl = null;
      pulseTpsNumEl = null;
      pulseSep2El = null;
      pulseRingEl = null;
      pulsePctEl = null;
      pulseCtxBtnEl = null;
    }

    function ensureFooterMounted(composer, ctxBtn) {
      if (destroyed || !composer) {
        unmountFooter();
        return;
      }

      // Find the right-side toolbar group inside the composer card
      var targetHost =
        (ctxBtn && ctxBtn.closest('[data-composer-control="context"]')?.parentElement) ||
        composer.querySelector('.group\\/toolbar > div:last-child') ||
        composer.querySelector('.composer-footer > div:last-child') ||
        composer.querySelector('.composer-footer');

      if (!targetHost) return;
      if (pulseBarEl && pulseBarEl.isConnected && pulseHostEl === targetHost) return;

      unmountFooter();
      runGuardedMut(function () {
        var bar = el('div', 'orca-prism-pulse-bar', null, {
          id: PULSE_BAR_ID,
          'data-orca-prism-owned': '1',
          role: 'group',
          'aria-label': 'Prism Telemetry',
        });

        // Optional 5h (or weekly fallback) quota capsule with progress bar (hidden unless real quota exists)
        var quotaBtn = el('button', 'orca-pb-quota', null, {
          type: 'button',
          'data-orca-pb-part': 'quota',
          'aria-haspopup': 'dialog',
          'aria-expanded': 'false',
        });
        var quotaLbl = el('span', 'orca-pb-qlbl', '5h');
        var quotaBar = el('span', 'orca-pb-qbar', null, { 'aria-hidden': 'true' });
        var quotaFill = el('span', 'orca-pb-qfill');
        quotaBar.appendChild(quotaFill);
        var quotaPct = el('strong', 'orca-pb-qpct', '');
        quotaBtn.appendChild(quotaLbl);
        quotaBtn.appendChild(quotaBar);
        quotaBtn.appendChild(quotaPct);
        quotaBtn.hidden = true;
        quotaBtn.addEventListener('pointerdown', function (ev) {
          ev.stopPropagation();
        });
        quotaBtn.addEventListener('mousedown', function (ev) {
          ev.stopPropagation();
          ev.preventDefault();
        });
        quotaBtn.addEventListener('pointerenter', function () {
          if (destroyed) return;
          if (quotaHoverCloseTimer) {
            clearTimeout(quotaHoverCloseTimer);
            quotaHoverCloseTimer = 0;
          }
          if (quotaPopoverEl && quotaPopoverEl.isConnected) return;
          if (quotaHoverOpenTimer) clearTimeout(quotaHoverOpenTimer);
          quotaHoverOpenTimer = setTimeout(function () {
            quotaHoverOpenTimer = 0;
            if (!destroyed && pulseQuotaEl && pulseQuotaEl.isConnected && !pulseQuotaEl.hidden && (!quotaPopoverEl || !quotaPopoverEl.isConnected)) {
              openQuotaVialPopover({ fromHover: true });
            }
          }, 240);
        });
        quotaBtn.addEventListener('pointerleave', function () {
          if (quotaHoverOpenTimer) {
            clearTimeout(quotaHoverOpenTimer);
            quotaHoverOpenTimer = 0;
          }
          scheduleQuotaHoverClose();
        });
        quotaBtn.addEventListener('click', function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          clearQuotaHoverTimers();
          if (quotaPopoverEl && quotaPopoverEl.isConnected && quotaOpenedByHover) {
            quotaOpenedByHover = false;
            return;
          }
          toggleQuotaVialPopover();
        });

        var sep1 = el('span', 'orca-pb-dot', '·', { 'aria-hidden': 'true' });
        sep1.hidden = true;

        // Live / latest tok/s interactive button (.orca-pb-tok)
        var tpsPill = el('button', 'orca-pb-tok orca-pb-tps', null, {
          type: 'button',
          'data-orca-pb-part': 'tok',
          'aria-haspopup': 'dialog',
          'aria-expanded': 'false',
          title: 'Token Output Rate',
        });
        var tpsNum = el('strong', 'orca-pb-tps-num', '—');
        var tpsUnit = el('span', 'orca-pb-tps-unit', ' tok/s');
        tpsPill.appendChild(tpsNum);
        tpsPill.appendChild(tpsUnit);
        tpsPill.addEventListener('pointerdown', function (ev) {
          ev.stopPropagation();
        });
        tpsPill.addEventListener('mousedown', function (ev) {
          ev.stopPropagation();
          ev.preventDefault();
        });
        tpsPill.addEventListener('click', function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          toggleTokPopover();
        });

        var sep2 = el('span', 'orca-pb-dot', '·', { 'aria-hidden': 'true' });

        // Context ring + percentage trigger
        var ctxTrigger = el('button', 'orca-pb-ctx', null, {
          type: 'button',
          'data-orca-pb-part': 'context',
          title: 'Context Window',
        });
        var ring = el('span', 'orca-pb-ring', null, { 'aria-hidden': 'true' });
        var pctText = el('strong', 'orca-pb-pct', '—');
        ctxTrigger.appendChild(ring);
        ctxTrigger.appendChild(pctText);
        ctxTrigger.addEventListener('click', function (ev) {
          ev.stopPropagation();
          toggleNativeContextPopover();
        });

        bar.appendChild(quotaBtn);
        bar.appendChild(sep1);
        bar.appendChild(tpsPill);
        bar.appendChild(sep2);
        bar.appendChild(ctxTrigger);

        // Insert right before the context control or at the start of the right toolbar group
        var ctxControl = targetHost.querySelector('[data-composer-control="context"]');
        if (ctxControl && ctxControl.parentNode === targetHost) {
          targetHost.insertBefore(bar, ctxControl);
        } else if (targetHost.firstChild) {
          targetHost.insertBefore(bar, targetHost.firstChild);
        } else {
          targetHost.appendChild(bar);
        }

        pulseBarEl = bar;
        pulseHostEl = targetHost;
        pulseQuotaEl = quotaBtn;
        pulseQuotaLblEl = quotaLbl;
        pulseQuotaBarEl = quotaBar;
        pulseQuotaFillEl = quotaFill;
        pulseQuotaPctEl = quotaPct;
        pulseSep1El = sep1;
        pulseTpsEl = tpsPill;
        pulseTpsNumEl = tpsNum;
        pulseSep2El = sep2;
        pulseRingEl = ring;
        pulsePctEl = pctText;
        pulseCtxBtnEl = ctxTrigger;
      });
    }

    function setText(node, text) {
      if (node.textContent !== text) node.textContent = text;
    }

    function setAttr(node, name, value) {
      if (node.getAttribute(name) !== String(value)) node.setAttribute(name, value);
    }

    function renderFooter() {
      if (destroyed || !pulseBarEl || !pulseBarEl.isConnected) return;
      var zh = isZhLocale(doc, win);
      var str = getStrings(zh);

      // 1. Real 5h quota capsule with progress bar (falls back to weekly/monthly/daily ONLY within the active provider)
      var hiddenProviders = getHiddenQuotaProviders();
      var visibleGroups = getVisibleQuotaGroups(hiddenProviders);
      pruneSelectedQuotaGroup(visibleGroups, hiddenProviders);

      var modelLookup = getModelLookup();
      var isActiveModelHidden = Boolean(
        (modelLookup.provider || modelLookup.pool) &&
          typeof telemetryApi.isQuotaProviderHidden === 'function' &&
          telemetryApi.isQuotaProviderHidden(modelLookup, hiddenProviders)
      );
      var activeGroup =
        !selectedQuotaGroupId && isActiveModelHidden
          ? null
          : telemetryApi.chooseQuotaGroup(visibleGroups, modelLookup, selectedQuotaGroupId);
      var fiveWin = activeGroup && activeGroup.windows && activeGroup.windows['5h'];
      var weeklyWin = activeGroup && activeGroup.windows && activeGroup.windows.weekly;
      var monthlyWin = activeGroup && activeGroup.windows && activeGroup.windows.monthly;
      var dailyWin = activeGroup && activeGroup.windows && activeGroup.windows.daily;
      var hasFive = Boolean(fiveWin && typeof fiveWin.remaining === 'number' && Number.isFinite(fiveWin.remaining));
      var hasWeekly = Boolean(weeklyWin && typeof weeklyWin.remaining === 'number' && Number.isFinite(weeklyWin.remaining));
      var hasMonthly = Boolean(monthlyWin && typeof monthlyWin.remaining === 'number' && Number.isFinite(monthlyWin.remaining));
      var hasDaily = Boolean(dailyWin && typeof dailyWin.remaining === 'number' && Number.isFinite(dailyWin.remaining));
      var primaryWin = hasFive ? fiveWin : hasWeekly ? weeklyWin : hasMonthly ? monthlyWin : hasDaily ? dailyWin : null;
      var primaryType = hasFive ? '5h' : hasWeekly ? 'weekly' : hasMonthly ? 'monthly' : hasDaily ? 'daily' : '';

      if (visibleGroups.length === 0 || (isActiveModelHidden && !selectedQuotaGroupId)) {
        if (pulseQuotaEl.hidden !== true) pulseQuotaEl.hidden = true;
        if (pulseSep1El.hidden !== true) pulseSep1El.hidden = true;
        pulseQuotaEl.removeAttribute('data-unavailable');
        pulseQuotaEl.removeAttribute('data-provider');
        pulseQuotaEl.removeAttribute('data-qgroup');
        pulseQuotaEl.removeAttribute('data-window');
        pulseQuotaEl.removeAttribute('data-warn');
        pulseQuotaEl.title = '';
        pulseQuotaEl.removeAttribute('aria-label');
        if (quotaPopoverEl && quotaPopoverEl.isConnected) {
          closeQuotaVialPopover();
        }
      } else if (primaryWin && activeGroup) {
        var qPct = Math.round(clamp(primaryWin.remaining * 100, 0, 100));
        var qWarn = qPct <= 15 ? '2' : qPct <= 35 ? '1' : '0';
        if (pulseQuotaEl.hidden !== false) pulseQuotaEl.hidden = false;
        if (pulseSep1El.hidden !== false) pulseSep1El.hidden = false;
        pulseQuotaEl.removeAttribute('data-unavailable');
        setAttr(pulseQuotaEl, 'data-provider', activeGroup.sourceProvider || activeGroup.key || '');
        setAttr(pulseQuotaEl, 'data-qgroup', activeGroup.id);
        setText(pulseQuotaLblEl, primaryType === '5h'
            ? str.fiveShort
            : primaryType === 'weekly'
              ? str.weekShort
              : primaryType === 'monthly'
                ? str.monthShort
                : str.dayShort);
        pulseQuotaFillEl.style.width = qPct + '%';
        setText(pulseQuotaPctEl, qPct + '%');
        setAttr(pulseQuotaEl, 'data-window', primaryType);
        setAttr(pulseQuotaEl, 'data-warn', qWarn);

        var tipParts = [];
        if (activeGroup.label) tipParts.push(activeGroup.label);
        if (hasFive) {
          var p5 = Math.round(clamp(fiveWin.remaining * 100, 0, 100));
          var cd5 = telemetryApi.formatDurationCompact(fiveWin.resetInMs);
          tipParts.push(str.fiveQuota + ' ' + p5 + '%' + (cd5 ? ' · ' + cd5 : ''));
        }
        if (hasWeekly) {
          var pw = Math.round(clamp(weeklyWin.remaining * 100, 0, 100));
          var cdw = telemetryApi.formatDurationCompact(weeklyWin.resetInMs);
          tipParts.push(str.weekQuota + ' ' + pw + '%' + (cdw ? ' · ' + cdw : ''));
        }
        if (!hasWeekly && hasMonthly) {
          var pm = Math.round(clamp(monthlyWin.remaining * 100, 0, 100));
          var cdm = telemetryApi.formatDurationCompact(monthlyWin.resetInMs);
          tipParts.push(str.monthWin + ' ' + pm + '%' + (cdm ? ' · ' + cdm : ''));
        }
        if (!hasWeekly && !hasMonthly && hasDaily) {
          var pd = Math.round(clamp(dailyWin.remaining * 100, 0, 100));
          var cdd = telemetryApi.formatDurationCompact(dailyWin.resetInMs);
          tipParts.push(str.dayWin + ' ' + pd + '%' + (cdd ? ' · ' + cdd : ''));
        }
        var tipStr = tipParts.join(' · ');
        pulseQuotaEl.title = tipStr;
        setAttr(pulseQuotaEl, 'aria-label', tipStr);
      } else if (visibleGroups.length > 0 && state.provider) {
        // Honest unconfigured/unavailable state for the active model's provider — never fall back to another provider's quota
        var provLabel = state.providerLabel || (state.provider !== 'unknown' ? state.provider : str.quotaShort);
        var unavailStr = provLabel + ' · ' + str.quotaUnavailable;
        if (pulseQuotaEl.hidden !== false) pulseQuotaEl.hidden = false;
        if (pulseSep1El.hidden !== false) pulseSep1El.hidden = false;
        setAttr(pulseQuotaEl, 'data-unavailable', '1');
        setAttr(pulseQuotaEl, 'data-provider', state.provider);
        pulseQuotaEl.removeAttribute('data-qgroup');
        pulseQuotaEl.removeAttribute('data-window');
        setAttr(pulseQuotaEl, 'data-warn', '0');
        setText(pulseQuotaLblEl, provLabel);
        pulseQuotaFillEl.style.width = '0%';
        setText(pulseQuotaPctEl, '--');
        pulseQuotaEl.title = unavailStr;
        setAttr(pulseQuotaEl, 'aria-label', unavailStr);
      } else {
        if (pulseQuotaEl.hidden !== true) pulseQuotaEl.hidden = true;
        if (pulseSep1El.hidden !== true) pulseSep1El.hidden = true;
        pulseQuotaEl.removeAttribute('data-unavailable');
        pulseQuotaEl.removeAttribute('data-provider');
        pulseQuotaEl.removeAttribute('data-qgroup');
        pulseQuotaEl.removeAttribute('data-window');
        pulseQuotaEl.removeAttribute('data-warn');
        pulseQuotaEl.title = '';
        pulseQuotaEl.removeAttribute('aria-label');
      }

      // 2. Live / latest tok/s readout (zero fabrication)
      var rateVal = state.streaming ? state.tps : state.latestTps;
      if (typeof rateVal === 'number' && Number.isFinite(rateVal) && rateVal > 0) {
        setText(pulseTpsNumEl, rateVal.toFixed(1));
        setAttr(pulseTpsEl, 'data-live', state.streaming ? '1' : '0');
        setAttr(pulseTpsEl, 'data-has-rate', '1');
      } else {
        setText(pulseTpsNumEl, telemetryApi.EM_DASH);
        setAttr(pulseTpsEl, 'data-live', '0');
        setAttr(pulseTpsEl, 'data-has-rate', '0');
      }

      // 3. Context ring + percentage: style native Orca button directly when visible to avoid duplicate rings
      var composer = findPrimaryComposer();
      var nativeCtxBtn = findContextButton(composer);
      var hasVisibleNativeCtx = Boolean(nativeCtxBtn && isElementVisible(nativeCtxBtn));

      var roundedPct = state.percentage !== null ? Math.round(clamp(state.percentage, 0, 100)) : null;
      var warnLevel = roundedPct !== null ? (roundedPct >= 90 ? '2' : roundedPct >= 80 ? '1' : '0') : '0';

      if (hasVisibleNativeCtx) {
        if (styledNativeCtxBtn && styledNativeCtxBtn !== nativeCtxBtn) {
          clearStyledNativeCtxBtn();
        }
        styledNativeCtxBtn = nativeCtxBtn;
        var hasEmptyText = (nativeCtxBtn.textContent || '').trim() === '';
        runGuardedMut(function () {
          setAttr(nativeCtxBtn, 'data-orca-prism-ctx-styled', '1');
          setAttr(nativeCtxBtn, 'data-orca-ctx-warn', warnLevel);
          if (hasEmptyText) setAttr(nativeCtxBtn, 'data-orca-ctx-empty', '1');
          else nativeCtxBtn.removeAttribute('data-orca-ctx-empty');
        });
        if (pulseCtxBtnEl.hidden !== true) pulseCtxBtnEl.hidden = true;
        if (pulseSep2El && !pulseSep2El.hidden) pulseSep2El.hidden = true;
      } else {
        clearStyledNativeCtxBtn();
        if (pulseCtxBtnEl.hidden !== false) pulseCtxBtnEl.hidden = false;
        if (pulseSep2El && pulseSep2El.hidden) pulseSep2El.hidden = false;
        var thRing = readActiveTheme()?.colors?.tok0 || '#5cc6fc';
        if (roundedPct !== null) {
          var ringColor = warnLevel === '2' ? '#f87171' : warnLevel === '1' ? '#f59e0b' : thRing;
          setText(pulsePctEl, roundedPct + '%');
          pulseRingEl.style.setProperty('--orca-ring-deg', (roundedPct * 3.6).toFixed(1) + 'deg');
          pulseRingEl.style.setProperty('--orca-ring-color', ringColor);
          setAttr(pulseCtxBtnEl, 'data-warn', warnLevel);
        } else {
          setText(pulsePctEl, telemetryApi.EM_DASH);
          pulseRingEl.style.setProperty('--orca-ring-deg', '0deg');
          pulseRingEl.style.setProperty('--orca-ring-color', thRing);
          setAttr(pulseCtxBtnEl, 'data-warn', '0');
        }
      }
    }

    /* ── 2. Enhanced Context Popover & Physical Water Vial ──────────────── */
    function stopVialLoop() {
      if (vialRafId) {
        cancelAnimationFrame(vialRafId);
        vialRafId = 0;
      }
      vialLastFrameAt = 0;
    }

    function disposeVial() {
      stopVialLoop();
      if (vialInst) {
        safe(function () { vialInst.dispose?.(); });
        vialInst = null;
      }
      vialCanvasEl = null;
    }

    function stepVialLoop(ts) {
      vialRafId = 0;
      if (destroyed || !vialInst || !activePopoverEl || !activePopoverEl.isConnected || mode !== 'vial' || doc.hidden) {
        vialLastFrameAt = 0;
        return;
      }
      var dt = vialLastFrameAt > 0 ? clamp((ts - vialLastFrameAt) / 1000, 0.004, 0.05) : 0.016;
      vialLastFrameAt = ts;
      safe(function () { vialInst.step(dt); });
      if (!vialInst.isSettled?.()) {
        vialRafId = requestAnimationFrame(stepVialLoop);
      } else {
        vialLastFrameAt = 0;
      }
    }

    function wakeVial(forceWake) {
      if (destroyed || !vialInst || mode !== 'vial' || !activePopoverEl || doc.hidden) {
        stopVialLoop();
        return;
      }
      if (forceWake) safe(function () { vialInst.wake?.(); });
      if (!vialRafId && (forceWake || !vialInst.isSettled?.())) {
        vialRafId = requestAnimationFrame(stepVialLoop);
      }
    }

    function ensureVialMounted() {
      if (destroyed || mode !== 'vial' || !ui.vialSlot) {
        disposeVial();
        return;
      }
      if (vialInst && vialCanvasEl && vialCanvasEl.isConnected) {
        wakeVial(false);
        return;
      }
      disposeVial();
      if (!vialCore || typeof vialCore.mountPhysicalWaterVial !== 'function') return;

      var cv = el('canvas', 'orca-pv-cv', null, {
        'data-pv-vial-canvas': '1',
        width: '96',
        height: '220',
      });
      ui.vialSlot.textContent = '';
      ui.vialSlot.appendChild(cv);
      vialCanvasEl = cv;

      var cfg = getConfig() || {};
      vialInst = vialCore.mountPhysicalWaterVial(cv, {
        isDark: isDarkTheme(),
        streaming: state.streaming,
        fill: clamp(state.usedFraction || 0.08, 0.06, 0.95),
        maxTokens: state.windowTokens || 512000,
        reduceMotion: isMotionReduced(),
        onWake: function () { wakeVial(false); },
        getState: function () {
          var liveCfg = getConfig() || {};
          return {
            isDark: isDarkTheme(),
            lightPreset: 'crystal',
            accentTone: liveCfg.accentTone || 'follow',
            palette: liveCfg.palette || 'obsidian',
            customStops: getThemeVialStops(),
            camp: state.camp === 'claude' ? 'claude' : 'gemini',
            critical: state.critical,
            fill: clamp(state.usedFraction || 0.06, 0.06, 0.95),
            maxTokens: state.windowTokens || 512000,
            hoveredSlice: hoveredSlice,
            streaming: state.streaming,
            ratios: state.ratios,
          };
        },
      });
      // Kick initial physics frame so canvas renders crisp pixels immediately
      safe(function () { vialInst.step(0.016); });
      wakeVial(true);
    }

    function findEmptyPrompt() {
      var cards = Array.from(doc.querySelectorAll('.native-chat-composer-card')).filter(isElementVisible);
      var expanded = cards.filter(function (card) {
        return findContextButton(card)?.getAttribute('aria-expanded') === 'true';
      });
      var card = expanded.length === 1 ? expanded[0] : cards.length === 1 ? cards[0] : null;
      if (!card || card.closest?.('[hidden], [aria-hidden="true"], [inert]')) return null;
      var editors = Array.from(card.querySelectorAll(
        '[data-native-chat-prompt-editor="true"], [contenteditable="true"], textarea'
      )).filter(function (editor) {
        return isElementVisible(editor) && !editor.disabled && !editor.readOnly &&
          !editor.closest?.('[hidden], [aria-hidden="true"], [inert]') &&
          win.getComputedStyle?.(editor)?.visibility !== 'hidden';
      });
      if (editors.length !== 1) return null;
      var editor = editors[0];
      if ((editor.value ?? editor.textContent) || editor.querySelector?.('img, [contenteditable="false"]')) return null;
      return editor;
    }

    async function insertCompactCommand() {
      var btn = ui.compactBtn;
      if (!btn || btn.disabled) return;
      var zh = isZhLocale(doc, win);
      var str = getStrings(zh);
      if (compactResetTimer) clearTimeout(compactResetTimer);
      if (btn.getAttribute('data-copy') === '1') {
        btn.disabled = true;
        try {
          await win.navigator.clipboard.writeText('/compact');
          btn.textContent = str.copied;
        } catch {
          btn.textContent = zh ? '复制失败' : 'Copy failed';
        } finally {
          btn.disabled = false;
          btn.removeAttribute('data-copy');
        }
      } else {
        var editor = findEmptyPrompt();
        var inserted = false;
        if (editor) {
          safe(function () {
            editor.focus();
            if (doc.activeElement !== editor || findEmptyPrompt() !== editor) return;
            if (editor.tagName === 'TEXTAREA' || editor.tagName === 'INPUT') {
              editor.value = '/compact';
              editor.dispatchEvent(new Event('input', { bubbles: true }));
              inserted = true;
            } else if (editor.isContentEditable) {
              inserted = Boolean(doc.execCommand?.('insertText', false, '/compact'));
            }
          });
        }
        if (!inserted) {
          btn.setAttribute('data-copy', '1');
          btn.textContent = zh ? '复制 /compact' : 'Copy /compact';
          btn.title = btn.textContent;
          return;
        }
        btn.textContent = str.inserted;
      }
      if (destroyed || ui.compactBtn !== btn) return;
      compactResetTimer = setTimeout(function () {
        compactResetTimer = 0;
        if (ui.compactBtn === btn && !destroyed) btn.textContent = '/compact';
      }, 1400);
    }

    function setMode(nextMode) {
      mode = nextMode === 'bar' ? 'bar' : 'vial';
      safe(function () { win.localStorage?.setItem?.(STORAGE_KEY, mode); });
      if (activePopoverEl) {
        activePopoverEl.setAttribute('data-pv-mode', mode);
      }
      if (popoverShellEl) {
        popoverShellEl.setAttribute('data-pv-mode', mode);
      }
      renderPopoverContent();
      if (mode === 'vial') {
        ensureVialMounted();
      } else {
        disposeVial();
      }
    }

    function unmountPopover() {
      disposeVial();
      if (compactResetTimer) {
        clearTimeout(compactResetTimer);
        compactResetTimer = 0;
      }
      while (popoverCleanups.length) {
        safe(popoverCleanups.pop());
      }
      if (popoverShellEl) {
        popoverShellEl.remove();
        popoverShellEl = null;
      }
      for (var i = 0; i < hiddenNativeNodes.length; i += 1) {
        var n = hiddenNativeNodes[i];
        safe(function () { n.removeAttribute?.('data-orca-prism-native-hidden'); });
      }
      hiddenNativeNodes = [];
      if (activePopoverEl) {
        safe(function () {
          activePopoverEl.removeAttribute('data-orca-prism-context-popover');
          activePopoverEl.removeAttribute('data-pv-mode');
          activePopoverEl.removeAttribute('data-pv-critical');
        });
        activePopoverEl = null;
      }
      ui = {};
      hoveredSlice = -1;
      draggingHeading = false;
    }

    function findOpenContextPopover() {
      var popovers = doc.querySelectorAll('[data-slot="popover-content"][data-state="open"]');
      if (!popovers || popovers.length === 0) return null;

      var ctxBtn = findContextButton(findPrimaryComposer());
      var btnExpanded = ctxBtn && ctxBtn.getAttribute('aria-expanded') === 'true';

      for (var i = 0; i < popovers.length; i += 1) {
        var p = popovers[i];
        if (!isElementVisible(p)) continue;
        // Never hijack model/effort selector, cmdk, or menu popovers
        if (p.querySelector('[data-option-id="effort"], [role="slider"], [role="listbox"], [cmdk-root], [role="menu"], [role="menuitem"]')) continue;
        if (p.getAttribute('data-orca-prism-context-popover') === '1') return p;
        if (p.hasAttribute('data-native-chat-context-popover')) return p;

        var hasProgress = Boolean(p.querySelector('[role="progressbar"]'));
        var txt = (p.textContent || '').toLowerCase();
        var looksLikeContext = /上下文|context\s*window|context\b|token/.test(txt);
        if ((btnExpanded && (hasProgress || looksLikeContext)) || (hasProgress && looksLikeContext)) {
          return p;
        }
      }
      return null;
    }

    function mountPopover(popoverEl) {
      if (destroyed || !popoverEl) return;
      if (activePopoverEl === popoverEl && popoverShellEl && popoverShellEl.isConnected) {
        renderPopoverContent();
        return;
      }

      unmountPopover();
      closeQuotaVialPopover();
      closeTokPopover();
      refreshRateLimits();

      runGuardedMut(function () {
        activePopoverEl = popoverEl;
        popoverEl.setAttribute('data-orca-prism-context-popover', '1');
        popoverEl.setAttribute('data-pv-mode', mode);
        popoverEl.setAttribute('data-pv-critical', state.critical ? '1' : '0');

        // Hide native children without removing them (lossless & React-safe)
        var children = Array.from(popoverEl.children);
        for (var i = 0; i < children.length; i += 1) {
          var ch = children[i];
          if (ch.getAttribute('data-orca-prism-owned') === '1') continue;
          ch.setAttribute('data-orca-prism-native-hidden', '1');
          hiddenNativeNodes.push(ch);
        }

        var shell = el('div', 'orca-pv-shell', null, {
          'data-orca-prism-owned': '1',
          'data-pv-mode': mode,
        });

        // Left Rail (Physical Water Vial)
        var rail = el('aside', 'orca-pv-rail');
        var well = el('div', 'orca-pv-well');
        var wellHead = el('div', 'orca-pv-well-hd');
        var ctxTag = el('span', 'orca-pv-ctx-tag', 'CTX');
        var wellPct = el('strong', 'orca-pv-well-pct', '—');
        wellHead.appendChild(ctxTag);
        wellHead.appendChild(wellPct);

        var vialSlot = el('div', 'orca-pv-slot');
        var wellRate = el('div', 'orca-pv-well-rate', '—');
        well.appendChild(wellHead);
        well.appendChild(vialSlot);
        well.appendChild(wellRate);
        rail.appendChild(well);

        // Right Main Column
        var main = el('div', 'orca-pv-main');
        var head = el('div', 'orca-pv-head');
        var titleEl = el('div', 'orca-pv-title', '上下文窗口');
        var acts = el('div', 'orca-pv-acts');
        var compactBtn = el('button', 'orca-pv-compact', '/compact', { type: 'button' });
        compactBtn.hidden = true;
        compactBtn.addEventListener('click', function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          insertCompactCommand();
        });

        var toggleBtn = el('button', 'orca-pv-toggle', null, {
          type: 'button',
          'data-pv-toggle': '1',
          'aria-pressed': String(mode === 'vial'),
        });
        var toggleDot = el('span', 'orca-pv-toggle-dot', null, { 'aria-hidden': 'true' });
        var toggleLbl = el('span', 'orca-pv-toggle-lbl', '');
        toggleBtn.appendChild(toggleDot);
        toggleBtn.appendChild(toggleLbl);
        toggleBtn.addEventListener('click', function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          setMode(mode === 'vial' ? 'bar' : 'vial');
        });

        acts.appendChild(compactBtn);
        acts.appendChild(toggleBtn);
        head.appendChild(titleEl);
        head.appendChild(acts);

        // Drag-to-slosh on heading
        var onHeadDown = function (ev) {
          if (mode !== 'vial' || ev.target.closest('button')) return;
          draggingHeading = true;
          dragLastX = Number(ev.clientX) || 0;
          head.setAttribute('data-dragging', '1');
          wakeVial(true);
        };
        var onWinMove = function (ev) {
          if (!draggingHeading || !vialInst) return;
          var x = Number(ev.clientX) || 0;
          var dx = x - dragLastX;
          dragLastX = x;
          if (Math.abs(dx) >= 1) {
            safe(function () { vialInst.impulse(clamp(dx * 0.16, -3.2, 3.2)); });
            wakeVial(false);
          }
        };
        var onWinUp = function () {
          if (!draggingHeading) return;
          draggingHeading = false;
          head.removeAttribute('data-dragging');
        };
        var onPopoverEnter = function () {
          if (vialInst && mode === 'vial') {
            safe(function () { vialInst.impulse(0.14); });
            wakeVial(true);
          }
        };

        head.addEventListener('pointerdown', onHeadDown);
        popoverEl.addEventListener('pointerenter', onPopoverEnter);
        win.addEventListener?.('pointermove', onWinMove, true);
        win.addEventListener?.('pointerup', onWinUp, true);
        win.addEventListener?.('pointercancel', onWinUp, true);
        popoverCleanups.push(function () {
          head.removeEventListener('pointerdown', onHeadDown);
          popoverEl.removeEventListener('pointerenter', onPopoverEnter);
          win.removeEventListener?.('pointermove', onWinMove, true);
          win.removeEventListener?.('pointerup', onWinUp, true);
          win.removeEventListener?.('pointercancel', onWinUp, true);
        });

        // Hero usage lines
        var heroMain = el('div', 'orca-pv-hero', '—');
        var heroSub = el('div', 'orca-pv-sub', '—');

        // 3-Segment Breakdown Bar
        var barWrap = el('div', 'orca-pv-bw');
        var track = el('div', 'orca-pv-trk');
        var segs = [0, 1, 2].map(function (idx) {
          var s = el('span', 'orca-pv-seg', null, { 'data-layer-slice': String(idx) });
          s.addEventListener('pointerenter', function () {
            hoveredSlice = idx;
            updateTelemetryRow();
            segs.forEach(function (item, k) { item.setAttribute('data-hover', k === idx ? '1' : '0'); });
            if (vialInst) {
              safe(function () { vialInst.wake?.(); });
              wakeVial(true);
            }
          });
          s.addEventListener('pointerleave', function () {
            if (hoveredSlice === idx) {
              hoveredSlice = -1;
              updateTelemetryRow();
              segs.forEach(function (item) { item.setAttribute('data-hover', '0'); });
              if (vialInst) wakeVial(true);
            }
          });
          track.appendChild(s);
          return s;
        });
        var threshold = el('i', 'orca-pv-th', null, { 'aria-hidden': 'true' });
        track.appendChild(threshold);

        var teleRow = el('div', 'orca-pv-tl');
        var teleLeft = el('span', 'orca-pv-tl-l', '—');
        var teleRight = el('span', 'orca-pv-tl-r', '—');
        teleRow.appendChild(teleLeft);
        teleRow.appendChild(teleRight);
        barWrap.appendChild(track);
        barWrap.appendChild(teleRow);

        // Metrics key/value rows (strictly context/session telemetry — zero provider quota data)
        var metricsList = el('div', 'orca-pv-metrics');

        main.appendChild(head);
        main.appendChild(heroMain);
        main.appendChild(heroSub);
        main.appendChild(barWrap);
        main.appendChild(metricsList);

        shell.appendChild(rail);
        shell.appendChild(main);
        popoverEl.appendChild(shell);

        popoverShellEl = shell;
        ui = {
          rail: rail,
          wellPct: wellPct,
          vialSlot: vialSlot,
          wellRate: wellRate,
          titleEl: titleEl,
          compactBtn: compactBtn,
          toggleBtn: toggleBtn,
          toggleLbl: toggleLbl,
          heroMain: heroMain,
          heroSub: heroSub,
          segs: segs,
          teleLeft: teleLeft,
          teleRight: teleRight,
          metricsList: metricsList,
        };
      });

      renderPopoverContent();
      ensureVialMounted();
    }

    function updateTelemetryRow() {
      if (!ui.teleLeft || !ui.teleRight) return;
      var zh = isZhLocale(doc, win);
      var str = getStrings(zh);
      var maxTok = state.windowTokens;

      if (hoveredSlice >= 0 && hoveredSlice <= 2) {
        var r = state.ratios[hoveredSlice] || 0;
        var slicePct = (r * 100).toFixed(1) + '%';
        var tokPart = maxTok ? '~' + telemetryApi.formatTokensCompact(Math.round(r * maxTok)) + ' ' : '';
        var estTag = !state.ratiosFromRows || state.estimated ? ' · ' + str.estimated : '';
        setText(ui.teleLeft, str.slices[hoveredSlice] + ' · ' + tokPart + '(' + slicePct + ')' + estTag);
      } else {
        var rate = state.streaming ? state.tps : state.latestTps;
        setText(ui.teleLeft, 'TTFT ' + telemetryApi.formatTtft(state.ttftSeconds) + ' · TPS ' + telemetryApi.formatTps(rate));
      }

      if (state.usedTokens !== null && state.windowTokens !== null) {
        setText(ui.teleRight, telemetryApi.formatTokensCompact(state.usedTokens) + ' / ' + telemetryApi.formatTokensCompact(state.windowTokens));
      } else if (state.percentage !== null) {
        setText(ui.teleRight, Math.round(state.percentage) + '%');
      } else {
        setText(ui.teleRight, telemetryApi.EM_DASH);
      }
    }

    function renderMetricsList(str) {
      if (!ui.metricsList) return;
      var rows = [];

      function addRow(label, value, muted) {
        rows.push({ label: label, value: value, muted: muted });
      }

      if (state.modelDisplay) {
        addRow(str.model, state.modelDisplay, false);
      }

      if (state.windowTokens !== null && state.windowTokens > 0) {
        var remTok =
          state.usedTokens !== null
            ? Math.max(0, state.windowTokens - state.usedTokens)
            : state.percentage !== null
              ? Math.max(0, Math.round(state.windowTokens * (1 - clamp(state.percentage, 0, 100) / 100)))
              : null;
        if (remTok !== null) {
          addRow(str.remainingCap, telemetryApi.formatTokensCompact(remTok).toUpperCase() + ' tok', false);
        }
        addRow(str.contextLimit, telemetryApi.formatTokensCompact(state.windowTokens).toUpperCase() + ' tok', false);
      }

      var rate = state.streaming ? state.tps : state.latestTps;
      var rateDisplay =
        telemetryApi.formatTps(rate) +
        (state.ttftSeconds !== null ? ' · TTFT ' + telemetryApi.formatTtft(state.ttftSeconds) : '');
      addRow(str.throughput, rateDisplay, false);

      // Render real Orca category rows when provided
      if (state.rows && state.rows.length > 0) {
        var activeRows = state.rows.filter(function (r) { return !r.deferred && r.tokens > 0; });
        var deferredRows = state.rows.filter(function (r) { return r.deferred && r.tokens > 0; });
        for (var i = 0; i < activeRows.length; i += 1) {
          addRow(activeRows[i].name, telemetryApi.formatTokensCompact(activeRows[i].tokens), false);
        }
        for (var j = 0; j < deferredRows.length; j += 1) {
          addRow(
            deferredRows[j].name + ' (' + str.deferred + ')',
            telemetryApi.formatTokensCompact(deferredRows[j].tokens),
            true
          );
        }
      }
      var signature = JSON.stringify(rows);
      if (ui.metricsSignature === signature) return;
      ui.metricsSignature = signature;
      ui.metricsList.textContent = '';
      rows.forEach(function (item) {
        var row = el('div', 'orca-pv-mrow' + (item.muted ? ' is-deferred' : ''));
        row.appendChild(el('span', 'orca-pv-mlbl', item.label));
        row.appendChild(el('strong', 'orca-pv-mval', item.value));
        ui.metricsList.appendChild(row);
      });
    }

    function renderPopoverContent() {
      if (destroyed || !activePopoverEl || !popoverShellEl) return;
      var zh = isZhLocale(doc, win);
      var str = getStrings(zh);

      setAttr(activePopoverEl, 'data-pv-mode', mode);
      setAttr(activePopoverEl, 'data-pv-critical', state.critical ? '1' : '0');
      setAttr(popoverShellEl, 'data-pv-mode', mode);

      ui.rail.hidden = mode !== 'vial';
      setText(ui.titleEl, str.title);
      setText(ui.toggleLbl, mode === 'vial' ? str.vial : str.bar);
      setAttr(ui.toggleBtn, 'aria-pressed', String(mode === 'vial'));
      setAttr(ui.toggleBtn, 'data-mode', mode);

      var pct = state.percentage !== null ? Math.round(clamp(state.percentage, 0, 100)) : null;
      var remPct = pct !== null ? Math.max(0, 100 - pct) : null;
      var warn = state.critical ? '1' : '0';

      setText(ui.wellPct, pct !== null ? pct + '%' : telemetryApi.EM_DASH);
      setAttr(ui.wellPct, 'data-warn', warn);

      var rate = state.streaming ? state.tps : state.latestTps;
      setText(ui.wellRate, rate !== null ? telemetryApi.formatTps(rate) : str.idle);

      ui.compactBtn.hidden = state.usedFraction < 0.8;
      if (ui.compactBtn.getAttribute('data-copy') !== '1') ui.compactBtn.title = str.compactTitle;

      if (pct !== null) {
        setText(ui.heroMain, pct + '% ' + str.used + ' · ' + remPct + '% ' + str.left);
      } else {
        setText(ui.heroMain, telemetryApi.EM_DASH);
      }

      if (state.usedTokens !== null && state.windowTokens !== null) {
        setText(ui.heroSub, telemetryApi.formatTokensCompact(state.usedTokens).toUpperCase() +
          ' / ' +
          telemetryApi.formatTokensCompact(state.windowTokens).toUpperCase() +
          ' tok' +
          (state.estimated ? ' · ' + str.estimated : ''));
      } else {
        setText(ui.heroSub, state.estimated ? str.estimated : telemetryApi.EM_DASH);
      }

      // Segment bar colors & widths
      var thStops = getThemeVialStops();
      var colors = state.critical
        ? ['#c75714', '#f59e0b', '#ffdb47']
        : thStops
          ? [thStops[1], thStops[2], thStops[3]]
          : ['#1b49b2', '#3186ff', '#5cc6fc'];
      for (var i = 0; i < 3; i += 1) {
        var frac = state.ratios[i] || 0;
        var seg = ui.segs[i];
        seg.style.width = (frac * 100).toFixed(2) + '%';
        seg.style.setProperty('--sc', colors[i]);
        setAttr(seg, 'data-active', frac > 0.002 ? '1' : '0');
        setAttr(seg, 'data-hover', hoveredSlice === i ? '1' : '0');
      }

      updateTelemetryRow();
      renderMetricsList(str);

      if (mode === 'vial') {
        ensureVialMounted();
        wakeVial(false);
      }
    }

    /* ── 3. Standalone Dual Horizontal Quota Water Vials (#orca-prism-quota-vial-popover) ─ */
    function formatQuotaCountdown(ms) {
      if (forecastApi && typeof forecastApi.formatDurationCompact === 'function') {
        return forecastApi.formatDurationCompact(ms);
      }
      return telemetryApi.formatDurationCompact(ms);
    }

    function stopQuotaVialsLoop() {
      if (quotaVialRafId) {
        cancelAnimationFrame(quotaVialRafId);
        quotaVialRafId = 0;
      }
      quotaVialLastFrameAt = 0;
    }

    function disposeQuotaVials() {
      stopQuotaVialsLoop();
      var keys = ['5h', 'weekly'];
      for (var i = 0; i < keys.length; i += 1) {
        var rec = quotaTubes[keys[i]];
        if (rec.inst) {
          safe(function () { rec.inst.dispose?.(); });
          rec.inst = null;
        }
        if (rec.canvasEl) {
          safe(function () { rec.canvasEl.width = 0; rec.canvasEl.height = 0; });
          rec.canvasEl = null;
        }
        rec.colEl = null;
        rec.lblEl = null;
        rec.pctEl = null;
        rec.slotEl = null;
        rec.cdEl = null;
        rec.lastFill = -1;
      }
    }

    function stepQuotaVialsLoop(ts) {
      quotaVialRafId = 0;
      if (destroyed || !quotaPopoverEl || !quotaPopoverEl.isConnected || doc.hidden) {
        quotaVialLastFrameAt = 0;
        return;
      }
      var dt = quotaVialLastFrameAt > 0 ? clamp((ts - quotaVialLastFrameAt) / 1000, 0.004, 0.05) : 0.016;
      quotaVialLastFrameAt = ts;
      var anyActive = false;
      var keys = ['5h', 'weekly'];
      for (var i = 0; i < keys.length; i += 1) {
        var inst = quotaTubes[keys[i]].inst;
        if (!inst) continue;
        safe(function () { inst.step(dt); });
        if (!inst.isSettled?.()) anyActive = true;
      }
      if (anyActive) {
        quotaVialRafId = requestAnimationFrame(stepQuotaVialsLoop);
      } else {
        quotaVialLastFrameAt = 0;
      }
    }

    function wakeQuotaVials(forceWake) {
      if (destroyed || !quotaPopoverEl || !quotaPopoverEl.isConnected || doc.hidden) {
        stopQuotaVialsLoop();
        return;
      }
      var needsLoop = false;
      var keys = ['5h', 'weekly'];
      for (var i = 0; i < keys.length; i += 1) {
        var inst = quotaTubes[keys[i]].inst;
        if (!inst) continue;
        if (forceWake) safe(function () { inst.wake?.(); });
        if (forceWake || !inst.isSettled?.()) needsLoop = true;
      }
      if (!quotaVialRafId && needsLoop) {
        quotaVialRafId = requestAnimationFrame(stepQuotaVialsLoop);
      }
    }

    function ensureQuotaTubeMounted(rec) {
      if (destroyed || !quotaPopoverEl || !quotaPopoverEl.isConnected || !rec || !rec.slotEl) {
        return;
      }
      if (rec.inst && rec.canvasEl && rec.canvasEl.isConnected) {
        return;
      }
      if (rec.inst) {
        safe(function () { rec.inst.dispose?.(); });
        rec.inst = null;
      }
      if (!vialCore || typeof vialCore.mountPhysicalWaterVial !== 'function') return;

      var cv = el('canvas', 'orca-qv-cv', null, {
        'data-qv-vial-canvas': rec.key,
        width: '96',
        height: '220',
      });
      rec.slotEl.textContent = '';
      rec.slotEl.appendChild(cv);
      rec.canvasEl = cv;

      rec.inst = vialCore.mountPhysicalWaterVial(cv, {
        isDark: isDarkTheme(),
        streaming: false,
        fill: rec.vialState.empty ? 0.06 : clamp(rec.vialState.fill, 0.06, 0.95),
        maxTokens: 100,
        reduceMotion: isMotionReduced(),
        onWake: function () { wakeQuotaVials(false); },
        getState: function () {
          var liveCfg = getConfig() || {};
          return {
            isDark: isDarkTheme(),
            lightPreset: 'crystal',
            accentTone: rec.vialState.accentTone,
            palette: liveCfg.palette || 'obsidian',
            customStops: rec.vialState.accentTone === 'cobalt' ? getThemeVialStops() : null,
            camp: rec.vialState.camp === 'claude' ? 'claude' : 'gemini',
            critical: false,
            empty: rec.vialState.empty,
            fill: rec.vialState.empty ? 0.06 : clamp(rec.vialState.fill, 0.06, 0.95),
            maxTokens: 100,
            hoveredSlice: -1,
            streaming: false,
            ratios: rec.vialState.ratios,
          };
        },
      });
      safe(function () { rec.inst.step(0.016); });
    }

    function positionAnchoredPortal(portalEl, anchorEl, defaultW, defaultH, customState) {
      if (destroyed || !portalEl || !portalEl.isConnected) return;
      var vw = Number(win.innerWidth) || 1280;
      var vh = Number(win.innerHeight) || 800;
      var popRect = portalEl.getBoundingClientRect?.() || { width: defaultW, height: defaultH };
      var popW = popRect.width > 40 ? popRect.width : Math.min(defaultW, vw - 24);
      var popH = popRect.height > 40 ? popRect.height : defaultH;

      if (customState.dragged) {
        customState.left = clamp(customState.left, 8, Math.max(8, vw - popW - 8));
        customState.top = clamp(customState.top, 8, Math.max(8, vh - popH - 8));
        portalEl.style.left = Math.round(customState.left) + 'px';
        portalEl.style.top = Math.round(customState.top) + 'px';
        return;
      }

      var anchor = anchorEl && anchorEl.isConnected ? anchorEl : pulseBarEl;
      var ar = anchor?.getBoundingClientRect?.();
      var left;
      var top;
      if (ar && (ar.width > 0 || ar.height > 0)) {
        left = ar.left + ar.width / 2 - popW / 2;
        left = clamp(left, 8, Math.max(8, vw - popW - 8));
        top = ar.top - popH - 8;
        if (top < 8) {
          var belowTop = ar.bottom + 8;
          if (belowTop + popH <= vh - 8) {
            top = belowTop;
          } else {
            top = clamp(top, 8, Math.max(8, vh - popH - 8));
          }
        }
      } else {
        left = clamp(vw - popW - 24, 8, Math.max(8, vw - popW - 8));
        top = clamp(vh - popH - 96, 8, Math.max(8, vh - popH - 8));
      }
      customState.left = left;
      customState.top = top;
      portalEl.style.left = Math.round(left) + 'px';
      portalEl.style.top = Math.round(top) + 'px';
    }

    function positionQuotaPopover() {
      var pos = { dragged: quotaDraggedCustom, left: quotaPosLeft, top: quotaPosTop };
      positionAnchoredPortal(quotaPopoverEl, pulseQuotaEl, 288, 316, pos);
      quotaPosLeft = pos.left;
      quotaPosTop = pos.top;
    }

    function updateQuotaTube(rec, labelText, winData, groupCamp, forceSlosh) {
      if (!rec || !rec.colEl) return;
      rec.lblEl.textContent = labelText;

      var hasWin = Boolean(winData && typeof winData.remaining === 'number' && Number.isFinite(winData.remaining));
      if (hasWin) {
        var rem = clamp(winData.remaining, 0, 1);
        var remPct = Math.round(rem * 100);
        var isCrit = remPct <= 15;
        var isWarn = !isCrit && remPct <= 30;
        var warnLvl = isCrit ? '2' : isWarn ? '1' : '0';
        var cdTxt = formatQuotaCountdown(winData.resetInMs);

        rec.pctEl.textContent = remPct + '%';
        rec.pctEl.setAttribute('data-warn', warnLvl);
        rec.colEl.setAttribute('data-warn', warnLvl);
        rec.colEl.setAttribute('data-empty', rem <= 0.005 ? '1' : '0');
        rec.cdEl.textContent = cdTxt || '--';

        var fillChanged = rec.lastFill >= 0 && Math.abs(rec.lastFill - rem) > 0.005;
        rec.lastFill = rem;
        rec.vialState.fill = rem;
        rec.vialState.empty = rem <= 0.005;
        rec.vialState.accentTone = isCrit ? 'crimson' : isWarn ? 'amber' : 'cobalt';
        rec.vialState.critical = false;
        rec.vialState.camp = groupCamp === 'claude' ? 'claude' : 'gemini';
        rec.vialState.ratios = [rem * 0.22, rem * 0.56, rem * 0.22];

        ensureQuotaTubeMounted(rec);
        if (rec.inst && !rec.vialState.empty && (forceSlosh || fillChanged)) {
          safe(function () { rec.inst.impulse(0.24); });
        }
      } else {
        rec.pctEl.textContent = '--';
        rec.pctEl.setAttribute('data-warn', '0');
        rec.colEl.setAttribute('data-warn', '0');
        rec.colEl.setAttribute('data-empty', '1');
        rec.cdEl.textContent = '--';

        rec.lastFill = -1;
        rec.vialState.fill = 0;
        rec.vialState.empty = true;
        rec.vialState.accentTone = 'cobalt';
        rec.vialState.critical = false;
        rec.vialState.camp = 'gemini';
        rec.vialState.ratios = [0, 0, 0];

        ensureQuotaTubeMounted(rec);
      }
    }

    function resolveQuotaPaceInfo(activeGroup, str) {
      if (!activeGroup || !Array.isArray(activeGroup.windowList) || activeGroup.windowList.length === 0) {
        return { key: 'unavailable', text: str.paceUnconfigured };
      }
      var worstRank = -1;
      var minRem = 1;
      var rankMap = { idle: 0, ok: 1, tight: 2, exhaust: 3 };
      var now = Date.now();
      for (var i = 0; i < activeGroup.windowList.length; i += 1) {
        var w = activeGroup.windowList[i];
        minRem = Math.min(minRem, w.remaining);
        if (forecastApi && typeof forecastApi.quotaForecast === 'function') {
          var fc = forecastApi.quotaForecast(w, w.window, now);
          if (fc && fc.status) {
            var r = rankMap[fc.status] ?? 1;
            if (r > worstRank) worstRank = r;
          }
        }
      }
      if (minRem <= 0.15 || worstRank === 3) {
        return { key: 'low', text: str.paceLow };
      }
      if (minRem <= 0.35 || worstRank === 2) {
        return { key: 'tight', text: str.paceTight };
      }
      if (worstRank === 0 && minRem >= 0.995) {
        return { key: 'idle', text: str.paceIdle };
      }
      return { key: 'ok', text: str.paceOk };
    }

    function renderQuotaPopoverContent(forceSlosh) {
      if (destroyed || !quotaPopoverEl || !quotaPopoverEl.isConnected) return;
      var zh = isZhLocale(doc, win);
      var str = getStrings(zh);

      var hiddenProviders = getHiddenQuotaProviders();
      var visibleGroups = getVisibleQuotaGroups(hiddenProviders);
      pruneSelectedQuotaGroup(visibleGroups, hiddenProviders);

      if (allQuotaGroups.length > 0 && visibleGroups.length === 0) {
        closeQuotaVialPopover();
        return;
      }

      quotaPopoverEl.setAttribute('aria-label', str.quotaDialogLabel);

      var activeGroup = telemetryApi.chooseQuotaGroup(visibleGroups, getModelLookup(), selectedQuotaGroupId);
      var activeProviderAttr =
        (activeGroup && (activeGroup.sourceProvider || activeGroup.key)) || state.provider || 'unknown';
      quotaPopoverEl.setAttribute('data-provider', activeProviderAttr);

      // Header: Provider name + pace/status badge + optional manual switcher tabs
      if (quotaUi.pnameEl && quotaUi.paceEl) {
        var provTitle =
          (activeGroup && activeGroup.label) ||
          state.providerLabel ||
          (state.provider && state.provider !== 'unknown' ? state.provider : str.quotaTitle);
        var paceInfo = resolveQuotaPaceInfo(activeGroup, str);
        quotaUi.pnameEl.textContent = provTitle;
        quotaUi.paceEl.setAttribute('data-pace', paceInfo.key);
        quotaUi.paceEl.textContent = paceInfo.text;
      }

      if (quotaUi.tabsEl) {
        if (visibleGroups.length > 1) {
          quotaUi.tabsEl.hidden = false;
          var nextTabsSig = visibleGroups.map(function (g) { return g.id + ':' + g.shortLabel; }).join('|');
          if (nextTabsSig !== quotaPopTabsSig) {
            quotaPopTabsSig = nextTabsSig;
            quotaUi.tabsEl.textContent = '';
            for (var j = 0; j < visibleGroups.length; j += 1) {
              (function (grp) {
                var isSelected = Boolean(activeGroup && grp.id === activeGroup.id);
                var tab = el('button', 'orca-qv-tab', grp.shortLabel, {
                  type: 'button',
                  'data-qgroup': grp.id,
                  'aria-pressed': String(isSelected),
                });
                tab.addEventListener('click', function (ev) {
                  ev.preventDefault();
                  ev.stopPropagation();
                  quotaOpenedByHover = false;
                  selectedQuotaGroupId = grp.id;
                  manualPeekModelKey = lastModelSyncKey;
                  renderFooter();
                  renderQuotaPopoverContent(true);
                  notifyStateChange();
                });
                quotaUi.tabsEl.appendChild(tab);
              })(visibleGroups[j]);
            }
          } else {
            var existingTabs = quotaUi.tabsEl.querySelectorAll('button.orca-qv-tab[data-qgroup]');
            for (var t = 0; t < existingTabs.length; t += 1) {
              var tEl = existingTabs[t];
              var isSel = Boolean(activeGroup && tEl.getAttribute('data-qgroup') === activeGroup.id);
              var pressedStr = String(isSel);
              if (tEl.getAttribute('aria-pressed') !== pressedStr) {
                tEl.setAttribute('aria-pressed', pressedStr);
              }
            }
          }
        } else {
          quotaUi.tabsEl.hidden = true;
          if (quotaPopTabsSig) {
            quotaPopTabsSig = '';
            quotaUi.tabsEl.textContent = '';
          }
        }
      }

      var fiveWin = activeGroup && activeGroup.windows ? activeGroup.windows['5h'] || null : null;
      var weekWin = activeGroup && activeGroup.windows ? activeGroup.windows.weekly || null : null;
      var monthWin = activeGroup && activeGroup.windows ? activeGroup.windows.monthly || null : null;
      var dayWin = activeGroup && activeGroup.windows ? activeGroup.windows.daily || null : null;
      var secWin = weekWin || monthWin || dayWin || null;
      var secLabel = weekWin
        ? str.weekTubeLabel
        : monthWin
          ? str.monthTubeLabel
          : dayWin
            ? str.dayTubeLabel
            : str.weekTubeLabel;
      var camp = activeGroup && activeGroup.key === 'claude' ? 'claude' : 'gemini';

      updateQuotaTube(quotaTubes['5h'], str.fiveTubeLabel, fiveWin, camp, forceSlosh);
      updateQuotaTube(quotaTubes.weekly, secLabel, secWin, camp, forceSlosh);

      var anyCritical =
        quotaTubes['5h'].colEl?.getAttribute('data-warn') === '2' ||
        quotaTubes.weekly.colEl?.getAttribute('data-warn') === '2';
      quotaPopoverEl.setAttribute('data-qv-critical', anyCritical ? '1' : '0');

      wakeQuotaVials(Boolean(forceSlosh));
      positionQuotaPopover();
    }

    function closeQuotaVialPopover() {
      clearQuotaHoverTimers();
      quotaOpenedByHover = false;
      disposeQuotaVials();
      while (quotaPopoverCleanups.length) {
        safe(quotaPopoverCleanups.pop());
      }
      if (quotaPopoverEl) {
        safe(function () {
          quotaPopoverEl.removeAttribute('data-ag-cs-prism-box');
          quotaPopoverEl.remove();
        });
        quotaPopoverEl = null;
      }
      quotaUi = {};
      quotaPopTabsSig = '';
      if (pulseQuotaEl) {
        safe(function () {
          pulseQuotaEl.removeAttribute('data-orca-pb-open');
          pulseQuotaEl.setAttribute('aria-expanded', 'false');
        });
      }
      quotaDragging = false;
      quotaPointerDown = false;
      quotaDraggedCustom = false;
      notifyStateChange();
    }

    function openQuotaVialPopover(openOpts) {
      if (destroyed || !doc.body) return;
      var visibleGroups = getVisibleQuotaGroups();
      if (allQuotaGroups.length > 0 && visibleGroups.length === 0) {
        closeQuotaVialPopover();
        return;
      }
      var fromHover = Boolean(openOpts && openOpts.fromHover);

      // 3-way mutual exclusion: close Token Speed & Context Window Popovers
      closeTokPopover();
      closeNativeContextPopoverIfOpen();

      if (quotaPopoverEl && quotaPopoverEl.isConnected) {
        if (!fromHover) quotaOpenedByHover = false;
        renderQuotaPopoverContent(false);
        return;
      }

      closeQuotaVialPopover();
      quotaOpenedByHover = fromHover;
      refreshRateLimits();

      var zh = isZhLocale(doc, win);
      var str = getStrings(zh);

      runGuardedMut(function () {
        var portal = el('div', 'orca-qv-popover', null, {
          id: QUOTA_POPOVER_ID,
          'data-orca-prism-owned': '1',
          role: 'dialog',
          'aria-label': str.quotaDialogLabel,
        });

        var head = el('div', 'orca-qv-head');
        var headRow = el('div', 'orca-qv-head-row');
        var titleWrap = el('div', 'orca-qv-title-wrap');
        var pnameEl = el('span', 'orca-qv-pname', str.quotaTitle);
        var paceEl = el('span', 'orca-qv-pace', str.paceOk, { 'data-pace': 'ok' });
        titleWrap.appendChild(pnameEl);
        titleWrap.appendChild(paceEl);
        headRow.appendChild(titleWrap);

        var tabsEl = el('div', 'orca-qv-tabs', null, { role: 'tablist' });
        tabsEl.hidden = true;

        head.appendChild(headRow);
        head.appendChild(tabsEl);

        var shell = el('div', 'orca-qv-shell');

        function buildTubeColumn(key, initialLabel) {
          var rec = quotaTubes[key];
          var col = el('div', 'orca-qv-tube', null, {
            'data-quota-tube': key,
            'data-warn': '0',
            'data-empty': '1',
          });
          var hd = el('div', 'orca-qv-tube-hd');
          var lbl = el('span', 'orca-qv-tube-lbl', initialLabel);
          var pct = el('strong', 'orca-qv-tube-pct', '--', { 'data-warn': '0' });
          hd.appendChild(lbl);
          hd.appendChild(pct);

          var slot = el('div', 'orca-qv-tube-slot');
          var cd = el('div', 'orca-qv-tube-cd', '--');

          col.appendChild(hd);
          col.appendChild(slot);
          col.appendChild(cd);

          rec.colEl = col;
          rec.lblEl = lbl;
          rec.pctEl = pct;
          rec.slotEl = slot;
          rec.cdEl = cd;
          return col;
        }

        var leftTube = buildTubeColumn('5h', str.fiveTubeLabel);
        var divider = el('div', 'orca-qv-divider', null, { 'aria-hidden': 'true' });
        var rightTube = buildTubeColumn('weekly', str.weekTubeLabel);

        shell.appendChild(leftTube);
        shell.appendChild(divider);
        shell.appendChild(rightTube);
        portal.appendChild(head);
        portal.appendChild(shell);

        quotaUi = {
          head: head,
          pnameEl: pnameEl,
          paceEl: paceEl,
          tabsEl: tabsEl,
        };

        // Stop pointerdown from leaking out to Radix DismissableLayer
        var onPortalPointerDown = function (ev) {
          ev.stopPropagation();
        };
        portal.addEventListener('pointerdown', onPortalPointerDown);

        var onPortalEnter = function () {
          if (quotaHoverCloseTimer) {
            clearTimeout(quotaHoverCloseTimer);
            quotaHoverCloseTimer = 0;
          }
          var keys = ['5h', 'weekly'];
          var woke = false;
          for (var i = 0; i < keys.length; i += 1) {
            var r = quotaTubes[keys[i]];
            if (r.inst && !r.vialState.empty) {
              safe(function () { r.inst.impulse(0.12); });
              woke = true;
            }
          }
          if (woke) wakeQuotaVials(true);
        };
        var onPortalLeave = function () {
          scheduleQuotaHoverClose();
        };
        portal.addEventListener('pointerenter', onPortalEnter);
        portal.addEventListener('pointerleave', onPortalLeave);

        // Draggable header/shell with >= 4px movement threshold; sloshes both vials horizontally
        var onShellDown = function (ev) {
          if ((ev.button !== undefined && ev.button !== 0) || ev.target?.closest?.('button')) return;
          quotaOpenedByHover = false;
          quotaPointerDown = true;
          quotaDragging = false;
          quotaDragStartX = Number(ev.clientX) || 0;
          quotaDragStartY = Number(ev.clientY) || 0;
          quotaDragLastX = quotaDragStartX;
          quotaDragLastY = quotaDragStartY;
          var r = portal.getBoundingClientRect?.();
          if (r && (r.width > 0 || r.height > 0)) {
            quotaPosLeft = r.left;
            quotaPosTop = r.top;
          }
        };
        var onWinMove = function (ev) {
          if (!quotaPointerDown || !quotaPopoverEl || !quotaPopoverEl.isConnected) return;
          var x = Number(ev.clientX) || 0;
          var y = Number(ev.clientY) || 0;
          if (!quotaDragging) {
            if (Math.hypot(x - quotaDragStartX, y - quotaDragStartY) < 4) return;
            quotaDragging = true;
            shell.setAttribute('data-dragging', '1');
            wakeQuotaVials(true);
          }
          var dx = x - quotaDragLastX;
          var dy = y - quotaDragLastY;
          quotaDragLastX = x;
          quotaDragLastY = y;
          if (Math.abs(dx) >= 1 || Math.abs(dy) >= 1) {
            quotaDraggedCustom = true;
            var vw = Number(win.innerWidth) || 1280;
            var vh = Number(win.innerHeight) || 800;
            var pr = portal.getBoundingClientRect?.() || { width: 288, height: 316 };
            var popW = pr.width > 40 ? pr.width : 288;
            var popH = pr.height > 40 ? pr.height : 316;
            quotaPosLeft = clamp(quotaPosLeft + dx, 8, Math.max(8, vw - popW - 8));
            quotaPosTop = clamp(quotaPosTop + dy, 8, Math.max(8, vh - popH - 8));
            portal.style.left = Math.round(quotaPosLeft) + 'px';
            portal.style.top = Math.round(quotaPosTop) + 'px';
            if (Math.abs(dx) >= 1) {
              var imp = clamp(dx * 0.16, -3.2, 3.2);
              if (quotaTubes['5h'].inst && !quotaTubes['5h'].vialState.empty) {
                safe(function () { quotaTubes['5h'].inst.impulse(imp); });
              }
              if (quotaTubes.weekly.inst && !quotaTubes.weekly.vialState.empty) {
                safe(function () { quotaTubes.weekly.inst.impulse(imp); });
              }
              wakeQuotaVials(false);
            }
          }
        };
        var onWinUp = function () {
          if (!quotaPointerDown && !quotaDragging) return;
          quotaPointerDown = false;
          quotaDragging = false;
          shell.removeAttribute('data-dragging');
        };
        var onOutsidePointerDown = function (ev) {
          if (!quotaPopoverEl || !quotaPopoverEl.isConnected) return;
          var target = ev && ev.target;
          if (target && (quotaPopoverEl.contains(target) || (pulseQuotaEl && pulseQuotaEl.contains(target)))) {
            return;
          }
          closeQuotaVialPopover();
        };
        var onEscapeKeyDown = function (ev) {
          if (!quotaPopoverEl || !quotaPopoverEl.isConnected) return;
          if (ev && ev.key === 'Escape') {
            ev.preventDefault?.();
            ev.stopPropagation?.();
            closeQuotaVialPopover();
          }
        };
        var onViewportChange = function () {
          positionQuotaPopover();
        };

        head.addEventListener('pointerdown', onShellDown);
        shell.addEventListener('pointerdown', onShellDown);
        win.addEventListener?.('pointermove', onWinMove, true);
        win.addEventListener?.('pointerup', onWinUp, true);
        win.addEventListener?.('pointercancel', onWinUp, true);
        win.addEventListener?.('resize', onViewportChange, { passive: true });
        win.addEventListener?.('scroll', onViewportChange, { passive: true, capture: true });
        doc.addEventListener?.('pointerdown', onOutsidePointerDown, true);
        doc.addEventListener?.('keydown', onEscapeKeyDown, true);

        quotaPopoverCleanups.push(function () {
          portal.removeEventListener('pointerdown', onPortalPointerDown);
          portal.removeEventListener('pointerenter', onPortalEnter);
          portal.removeEventListener('pointerleave', onPortalLeave);
          head.removeEventListener('pointerdown', onShellDown);
          shell.removeEventListener('pointerdown', onShellDown);
          win.removeEventListener?.('pointermove', onWinMove, true);
          win.removeEventListener?.('pointerup', onWinUp, true);
          win.removeEventListener?.('pointercancel', onWinUp, true);
          win.removeEventListener?.('resize', onViewportChange);
          win.removeEventListener?.('scroll', onViewportChange, { capture: true });
          doc.removeEventListener?.('pointerdown', onOutsidePointerDown, true);
          doc.removeEventListener?.('keydown', onEscapeKeyDown, true);
        });

        doc.body.appendChild(portal);
        quotaPopoverEl = portal;

        if (pulseQuotaEl) {
          pulseQuotaEl.setAttribute('data-orca-pb-open', '1');
          pulseQuotaEl.setAttribute('aria-expanded', 'true');
        }

        var cfg = getConfig() || {};
        if (cfg.prismRim !== false) {
          portal.setAttribute('data-ag-cs-prism-box', '1');
          safe(function () { prismRim?.mountNewBoxes?.(); });
        }
      });

      renderQuotaPopoverContent(false);
      notifyStateChange();
    }

    function toggleQuotaVialPopover() {
      if (destroyed) return;
      if (quotaPopoverEl && quotaPopoverEl.isConnected) {
        closeQuotaVialPopover();
      } else {
        openQuotaVialPopover();
      }
    }

    /* ── 4. Standalone Token Generation Speed Popover (#orca-prism-tok-popover) ─ */
    function stopTokWaveLoop() {
      if (tokWaveRafId) {
        cancelAnimationFrame(tokWaveRafId);
        tokWaveRafId = 0;
      }
    }

    function positionTokPopover() {
      var pos = { dragged: tokDraggedCustom, left: tokPosLeft, top: tokPosTop };
      positionAnchoredPortal(tokPopoverEl, pulseTpsEl, 332, 336, pos);
      tokPosLeft = pos.left;
      tokPosTop = pos.top;
    }

    function formatTokDuration(sec) {
      if (typeof sec !== 'number' || !Number.isFinite(sec) || sec <= 0) return telemetryApi.EM_DASH;
      return (sec < 10 ? sec.toFixed(1) : String(Math.round(sec))) + 's';
    }

    function resolveSpeedTier(rateVal, str) {
      if (typeof rateVal !== 'number' || !Number.isFinite(rateVal) || rateVal <= 0) return null;
      if (rateVal >= 80) return { key: 'ultra', label: str.tokTierUltra };
      if (rateVal >= 35) return { key: 'fast', label: str.tokTierFast };
      if (rateVal >= 15) return { key: 'steady', label: str.tokTierSteady };
      return { key: 'slow', label: str.tokTierSlow };
    }

    function drawTokWaveform(canvas, tele, str) {
      if (!canvas || typeof canvas.getContext !== 'function') return;
      var ctx = safe(function () { return canvas.getContext('2d'); });
      if (!ctx) return;

      var rect = canvas.getBoundingClientRect?.();
      var cssW = rect && rect.width >= 120 ? Math.round(rect.width) : 296;
      var cssH = rect && rect.height >= 40 ? Math.round(rect.height) : 76;
      var dpr = Math.min(Number(win.devicePixelRatio) || 1, 2);
      var targetW = Math.round(cssW * dpr);
      var targetH = Math.round(cssH * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      var padL = 8;
      var padR = 8;
      var padT = 15;
      var padB = 9;
      var plotW = Math.max(20, cssW - padL - padR);
      var plotH = Math.max(16, cssH - padT - padB);

      // Subtle cosmic gridlines
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.11)';
      ctx.lineWidth = 1;
      for (var g = 0; g < 3; g += 1) {
        var gy = Math.round(padT + plotH * (0.25 * (g + 1))) + 0.5;
        ctx.beginPath();
        ctx.moveTo(padL, gy);
        ctx.lineTo(cssW - padR, gy);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.05)';
      for (var vg = 1; vg <= 3; vg += 1) {
        var vx = Math.round(padL + plotW * (vg / 4)) + 0.5;
        ctx.beginPath();
        ctx.moveTo(vx, padT);
        ctx.lineTo(vx, cssH - padB);
        ctx.stroke();
      }

      var rawSamples = Array.isArray(tele.samples) ? tele.samples : [];
      var validSamples = rawSamples.filter(function (s) {
        return s && typeof s.tps === 'number' && Number.isFinite(s.tps) && s.tps > 0;
      });

      var thCols = readActiveTheme()?.colors || {};
      var tok0 = thCols.tok0 || '#38bdf8';
      var tok1 = thCols.tok1 || '#818cf8';
      var tok2 = thCols.tok2 || '#c084fc';
      var tokTextStrong = thCols.textStrong || '#f8fafc';

      if (validSamples.length === 0) {
        // Honest calm cosmic baseline
        var midY = Math.round(padT + plotH * 0.52) + 0.5;
        var baseGrad = ctx.createLinearGradient(padL, 0, cssW - padR, 0);
        baseGrad.addColorStop(0, rgbaOf(tok0, 0.04, [56, 189, 248]));
        baseGrad.addColorStop(0.5, rgbaOf(tok1, 0.24, [129, 140, 248]));
        baseGrad.addColorStop(1, rgbaOf(tok2, 0.04, [192, 132, 252]));
        ctx.strokeStyle = baseGrad;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(padL, midY);
        ctx.lineTo(cssW - padR, midY);
        ctx.stroke();

        ctx.font = '500 10.5px -apple-system, BlinkMacSystemFont, "Inter", "PingFang SC", sans-serif';
        ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(str.tokWaveEmpty, cssW / 2, padT + plotH * 0.5);
        ctx.restore();
        return;
      }

      var maxSampleTps = 0;
      for (var i = 0; i < validSamples.length; i += 1) {
        if (validSamples[i].tps > maxSampleTps) maxSampleTps = validSamples[i].tps;
      }
      var peakVal = Math.max(
        maxSampleTps,
        typeof tele.peakTps === 'number' && Number.isFinite(tele.peakTps) ? tele.peakTps : 0,
        typeof tele.tps === 'number' && Number.isFinite(tele.tps) ? tele.tps : 0
      );
      var yMax = Math.max(20, peakVal * 1.18);
      var toY = function (v) {
        return padT + plotH - clamp(v / yMax, 0, 1) * plotH;
      };

      // Dashed peak reference line + subtle peak label
      var peakY = Math.round(toY(peakVal)) + 0.5;
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = rgbaOf(tok2, 0.36, [192, 132, 252]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, peakY);
      ctx.lineTo(cssW - padR, peakY);
      ctx.stroke();
      ctx.restore();

      ctx.font = '600 9.5px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgbaOf(tok2, 0.88, [216, 180, 254]);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      var peakLabelY = Math.max(11, peakY - 2);
      ctx.fillText(str.tokPeakPrefix + peakVal.toFixed(1), cssW - padR, peakLabelY);

      // Build screen-space points
      var pts = [];
      if (validSamples.length === 1) {
        var ySingle = toY(validSamples[0].tps);
        pts.push({ x: padL, y: ySingle });
        pts.push({ x: padL + plotW, y: ySingle });
      } else {
        var t0 = validSamples[0].t;
        var tSpan = validSamples[validSamples.length - 1].t - t0;
        for (var j = 0; j < validSamples.length; j += 1) {
          var u = tSpan > 20 ? clamp((validSamples[j].t - t0) / tSpan, 0, 1) : j / (validSamples.length - 1);
          pts.push({
            x: padL + u * plotW,
            y: toY(validSamples[j].tps),
          });
        }
      }

      var traceSmoothCurve = function () {
        ctx.moveTo(pts[0].x, pts[0].y);
        if (pts.length === 2) {
          ctx.lineTo(pts[1].x, pts[1].y);
          return;
        }
        for (var k = 1; k < pts.length - 1; k += 1) {
          var xc = (pts[k].x + pts[k + 1].x) * 0.5;
          var yc = (pts[k].y + pts[k + 1].y) * 0.5;
          ctx.quadraticCurveTo(pts[k].x, pts[k].y, xc, yc);
        }
        ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
      };

      // Translucent area fill beneath curve
      var areaGrad = ctx.createLinearGradient(0, padT, 0, cssH - padB);
      areaGrad.addColorStop(0, rgbaOf(tok0, 0.30, [56, 189, 248]));
      areaGrad.addColorStop(0.55, rgbaOf(tok1, 0.14, [129, 140, 248]));
      areaGrad.addColorStop(1, rgbaOf(tok2, 0.01, [192, 132, 252]));
      ctx.beginPath();
      traceSmoothCurve();
      ctx.lineTo(pts[pts.length - 1].x, cssH - padB);
      ctx.lineTo(pts[0].x, cssH - padB);
      ctx.closePath();
      ctx.fillStyle = areaGrad;
      ctx.fill();

      // Bioluminescent horizontal gradient stroke (theme spectrum)
      var lineGrad = ctx.createLinearGradient(padL, 0, cssW - padR, 0);
      lineGrad.addColorStop(0, tok0);
      lineGrad.addColorStop(0.54, tok1);
      lineGrad.addColorStop(1, tok2);

      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.strokeStyle = lineGrad;
      ctx.lineWidth = 5.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      traceSmoothCurve();
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = lineGrad;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      traceSmoothCurve();
      ctx.stroke();

      // Head point (pulsing when streaming & motion enabled, crisp static dot when idle)
      var headPt = pts[pts.length - 1];
      if (tele.streaming && !isMotionReduced()) {
        var pulse = 0.5 + 0.5 * Math.sin(tokWavePhase);
        ctx.beginPath();
        ctx.arc(headPt.x, headPt.y, 5.2 + pulse * 4.2, 0, Math.PI * 2);
        ctx.fillStyle = rgbaOf(tok0, (0.34 - pulse * 0.18).toFixed(3), [56, 189, 248]);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(headPt.x, headPt.y, 4.8, 0, Math.PI * 2);
      ctx.fillStyle = rgbaOf(tok1, 0.28, [129, 140, 248]);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(headPt.x, headPt.y, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = tokTextStrong;
      ctx.fill();
      ctx.strokeStyle = tok0;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.restore();
    }

    function stepTokWaveLoop() {
      tokWaveRafId = 0;
      if (destroyed || !tokPopoverEl || !tokPopoverEl.isConnected || doc.hidden) return;
      var tele = getTelemetry() || {};
      if (!tele.streaming || isMotionReduced()) return;
      tokWavePhase += 0.14;
      var zh = isZhLocale(doc, win);
      drawTokWaveform(tokUi.waveCanvas, tele, getStrings(zh));
      tokWaveRafId = requestAnimationFrame(stepTokWaveLoop);
    }

    function syncTokWaveLoop(isStreaming) {
      if (destroyed || !tokPopoverEl || !tokPopoverEl.isConnected || doc.hidden || !isStreaming || isMotionReduced()) {
        stopTokWaveLoop();
        return;
      }
      if (!tokWaveRafId) {
        tokWaveRafId = requestAnimationFrame(stepTokWaveLoop);
      }
    }

    function renderTokHistory(history, zh, str) {
      if (!tokUi.histList || !tokUi.clearBtn) return;
      var rows = Array.isArray(history) ? history.slice(0, 5) : [];
      tokUi.clearBtn.hidden = rows.length === 0;

      var sig =
        (zh ? 'zh:' : 'en:') +
        rows
          .map(function (r) {
            return [r.id, r.avgTps, r.ttftSeconds, r.outputTokens, r.exactTokens ? 1 : 0, r.model || ''].join('|');
          })
          .join(';');
      if (sig === tokLastHistSig) return;
      tokLastHistSig = sig;

      tokUi.histList.textContent = '';
      if (rows.length === 0) {
        tokUi.histList.appendChild(el('div', 'orca-tok-hist-empty', str.tokHistoryEmpty));
        return;
      }

      var maxTps = 10;
      for (var i = 0; i < rows.length; i += 1) {
        if (typeof rows[i].avgTps === 'number' && rows[i].avgTps > maxTps) {
          maxTps = rows[i].avgTps;
        }
      }

      for (var j = 0; j < rows.length; j += 1) {
        var item = rows[j];
        var rowEl = el('div', 'orca-tok-hist-row', null, { 'data-turn-id': String(item.id || j + 1) });
        var modelLabel = item.model ? String(item.model) : str.tokTurnFallback + String(item.id || j + 1);
        var modelEl = el('span', 'orca-tok-hist-model', modelLabel, { title: modelLabel });

        var barWrap = el('div', 'orca-tok-hist-bar', null, { 'aria-hidden': 'true' });
        var barFill = el('span', 'orca-tok-hist-fill');
        var pctW = clamp((Number(item.avgTps || 0) / maxTps) * 100, 8, 100);
        barFill.style.width = pctW.toFixed(1) + '%';
        barWrap.appendChild(barFill);

        var rightWrap = el('div', 'orca-tok-hist-right');
        var rateTxt = typeof item.avgTps === 'number' && item.avgTps > 0 ? item.avgTps.toFixed(1) + ' tok/s' : telemetryApi.EM_DASH;
        var rateEl = el('strong', 'orca-tok-hist-rate', rateTxt);
        var metaParts = [];
        if (typeof item.ttftSeconds === 'number' && item.ttftSeconds > 0) {
          metaParts.push(telemetryApi.formatTtft(item.ttftSeconds));
        }
        if (typeof item.outputTokens === 'number' && item.outputTokens > 0) {
          metaParts.push((item.exactTokens ? '' : '~') + telemetryApi.formatTokensCompact(item.outputTokens));
        }
        var metaEl = el('span', 'orca-tok-hist-meta', metaParts.join(' · ') || telemetryApi.EM_DASH);
        rightWrap.appendChild(rateEl);
        rightWrap.appendChild(metaEl);

        rowEl.appendChild(modelEl);
        rowEl.appendChild(barWrap);
        rowEl.appendChild(rightWrap);
        tokUi.histList.appendChild(rowEl);
      }
    }

    function renderTokPopoverContent() {
      if (destroyed || !tokPopoverEl || !tokPopoverEl.isConnected) return;
      var zh = isZhLocale(doc, win);
      var str = getStrings(zh);
      var tele = getTelemetry() || {};

      tokPopoverEl.setAttribute('aria-label', str.tokDialogLabel);
      tokUi.titleEl.textContent = str.tokTitle;

      var rateVal = tele.streaming ? tele.tps : tele.latestTps;
      var hasRate = typeof rateVal === 'number' && Number.isFinite(rateVal) && rateVal > 0;
      var statusKey = tele.streaming ? 'streaming' : hasRate ? 'recent' : 'idle';
      var statusTxt = statusKey === 'streaming' ? (hasRate ? str.tokStreaming : str.tokWaiting) : statusKey === 'recent' ? str.tokRecent : str.tokIdle;

      tokPopoverEl.setAttribute('data-tok-state', statusKey);
      tokUi.statusEl.setAttribute('data-state', statusKey);
      tokUi.statusTextEl.textContent = statusTxt;

      // Precision badge
      var hasData = hasRate || (typeof tele.measuredTokens === 'number' && tele.measuredTokens > 0);
      if (hasData) {
        tokUi.precEl.hidden = false;
        tokUi.precEl.textContent = tele.exactTokens ? str.tokExact : str.tokEst;
        tokUi.precEl.setAttribute('data-exact', tele.exactTokens ? '1' : '0');
      } else {
        tokUi.precEl.hidden = true;
      }

      // Model subtitle
      var modelTxt = tele.activeModel || state.modelDisplay || '';
      if (modelTxt) {
        tokUi.modelEl.hidden = false;
        tokUi.modelEl.textContent = modelTxt;
      } else {
        tokUi.modelEl.hidden = true;
      }

      // Hero speed readout & tier chip
      tokUi.heroValEl.textContent = hasRate ? rateVal.toFixed(1) : telemetryApi.EM_DASH;
      var tier = resolveSpeedTier(rateVal, str);
      if (tier) {
        tokUi.tierEl.hidden = false;
        tokUi.tierEl.textContent = tier.label;
        tokUi.tierEl.setAttribute('data-tier', tier.key);
      } else {
        tokUi.tierEl.hidden = true;
        tokUi.tierEl.removeAttribute('data-tier');
      }

      // 2x2 metric tiles
      tokUi.tileTtftLbl.textContent = str.tokMetricTtft;
      tokUi.tilePeakLbl.textContent = str.tokMetricPeak;
      tokUi.tileOutLbl.textContent = str.tokMetricOut;
      tokUi.tileDurLbl.textContent = str.tokMetricDur;

      tokUi.tileTtftVal.textContent = telemetryApi.formatTtft(tele.ttftSeconds);
      tokUi.tilePeakVal.textContent = telemetryApi.formatTps(tele.peakTps);
      var outTok = typeof tele.measuredTokens === 'number' && Number.isFinite(tele.measuredTokens) && tele.measuredTokens > 0
        ? (tele.exactTokens ? '' : '~') + telemetryApi.formatTokensCompact(tele.measuredTokens)
        : telemetryApi.EM_DASH;
      tokUi.tileOutVal.textContent = outTok;
      tokUi.tileDurVal.textContent = formatTokDuration(tele.durationSeconds);

      // Recent turns list
      tokUi.histTitleEl.textContent = str.tokHistoryTitle;
      tokUi.clearBtn.textContent = str.tokClear;
      renderTokHistory(tele.turnHistory, zh, str);

      // Paint Canvas 2D waveform & sync animation loop
      drawTokWaveform(tokUi.waveCanvas, tele, str);
      syncTokWaveLoop(Boolean(tele.streaming));
      positionTokPopover();
    }

    function closeTokPopover() {
      stopTokWaveLoop();
      while (tokPopoverCleanups.length) {
        safe(tokPopoverCleanups.pop());
      }
      if (tokPopoverEl) {
        safe(function () {
          tokPopoverEl.removeAttribute('data-ag-cs-prism-box');
          tokPopoverEl.remove();
        });
        tokPopoverEl = null;
      }
      if (pulseTpsEl) {
        safe(function () {
          pulseTpsEl.removeAttribute('data-orca-pb-open');
          pulseTpsEl.setAttribute('aria-expanded', 'false');
        });
      }
      tokUi = {};
      tokLastHistSig = '';
      tokDragging = false;
      tokPointerDown = false;
      tokDraggedCustom = false;
      notifyStateChange();
    }

    function openTokPopover() {
      if (destroyed || !doc.body) return;

      // 3-way mutual exclusion: close Quota Vial & Context Window Popovers
      closeQuotaVialPopover();
      closeNativeContextPopoverIfOpen();

      if (tokPopoverEl && tokPopoverEl.isConnected) {
        renderTokPopoverContent();
        return;
      }

      closeTokPopover();

      var zh = isZhLocale(doc, win);
      var str = getStrings(zh);

      runGuardedMut(function () {
        var portal = el('div', 'orca-tok-popover', null, {
          id: TOK_POPOVER_ID,
          'data-orca-prism-owned': '1',
          role: 'dialog',
          'aria-label': str.tokDialogLabel,
          'data-tok-state': 'idle',
        });

        var shell = el('div', 'orca-tok-shell');

        // 1. Draggable Header
        var head = el('div', 'orca-tok-head');
        var headTop = el('div', 'orca-tok-head-top');
        var headLeft = el('div', 'orca-tok-head-l');
        var titleEl = el('span', 'orca-tok-title', str.tokTitle);
        var statusEl = el('span', 'orca-tok-status', null, { 'data-state': 'idle' });
        var statusDot = el('i', 'orca-tok-status-dot', null, { 'aria-hidden': 'true' });
        var statusTextEl = el('span', 'orca-tok-status-txt', str.tokIdle);
        statusEl.appendChild(statusDot);
        statusEl.appendChild(statusTextEl);
        headLeft.appendChild(titleEl);
        headLeft.appendChild(statusEl);

        var precEl = el('span', 'orca-tok-prec', str.tokEst);
        precEl.hidden = true;
        headTop.appendChild(headLeft);
        headTop.appendChild(precEl);

        var modelEl = el('div', 'orca-tok-model', '');
        modelEl.hidden = true;

        head.appendChild(headTop);
        head.appendChild(modelEl);

        // 2. Hero Speed Readout + Canvas 2D Bioluminescent Oscilloscope
        var heroSec = el('div', 'orca-tok-hero-sec');
        var heroRow = el('div', 'orca-tok-hero-row');
        var heroMetric = el('div', 'orca-tok-hero-metric');
        var heroValEl = el('strong', 'orca-tok-hero-val', telemetryApi.EM_DASH);
        var heroUnitEl = el('span', 'orca-tok-hero-unit', 'tok/s');
        heroMetric.appendChild(heroValEl);
        heroMetric.appendChild(heroUnitEl);
        var tierEl = el('span', 'orca-tok-tier', '');
        tierEl.hidden = true;
        heroRow.appendChild(heroMetric);
        heroRow.appendChild(tierEl);

        var waveWrap = el('div', 'orca-tok-wave-wrap');
        var waveCanvas = el('canvas', 'orca-tok-wave-canvas', null, {
          width: '296',
          height: '76',
        });
        waveWrap.appendChild(waveCanvas);
        heroSec.appendChild(heroRow);
        heroSec.appendChild(waveWrap);

        // 3. 2x2 Telemetry Metric Tiles
        var grid = el('div', 'orca-tok-grid');
        function buildTile(metricKey, labelText) {
          var tile = el('div', 'orca-tok-tile', null, { 'data-metric': metricKey });
          var lbl = el('span', 'orca-tok-tile-lbl', labelText);
          var val = el('strong', 'orca-tok-tile-val', telemetryApi.EM_DASH);
          tile.appendChild(lbl);
          tile.appendChild(val);
          grid.appendChild(tile);
          return { lbl: lbl, val: val };
        }
        var tTtft = buildTile('ttft', str.tokMetricTtft);
        var tPeak = buildTile('peak', str.tokMetricPeak);
        var tOut = buildTile('tokens', str.tokMetricOut);
        var tDur = buildTile('duration', str.tokMetricDur);

        // 4. Recent Turns Strip
        var histSec = el('div', 'orca-tok-hist');
        var histHd = el('div', 'orca-tok-hist-hd');
        var histTitleEl = el('span', 'orca-tok-hist-title', str.tokHistoryTitle);
        var clearBtn = el('button', 'orca-tok-clear', str.tokClear, {
          type: 'button',
          'data-tok-clear': '1',
        });
        clearBtn.hidden = true;
        clearBtn.addEventListener('click', function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          if (clearTelemetryHistory) {
            safe(clearTelemetryHistory);
          }
          tokLastHistSig = '';
          renderTokPopoverContent();
          notifyStateChange();
        });
        histHd.appendChild(histTitleEl);
        histHd.appendChild(clearBtn);

        var histList = el('div', 'orca-tok-hist-list');
        histSec.appendChild(histHd);
        histSec.appendChild(histList);

        shell.appendChild(head);
        shell.appendChild(heroSec);
        shell.appendChild(grid);
        shell.appendChild(histSec);
        portal.appendChild(shell);

        var onPortalPointerDown = function (ev) {
          ev.stopPropagation();
        };
        portal.addEventListener('pointerdown', onPortalPointerDown);

        var onHeaderDown = function (ev) {
          if ((ev.button !== undefined && ev.button !== 0) || ev.target?.closest?.('button')) return;
          tokPointerDown = true;
          tokDragging = false;
          tokDragStartX = Number(ev.clientX) || 0;
          tokDragStartY = Number(ev.clientY) || 0;
          tokDragLastX = tokDragStartX;
          tokDragLastY = tokDragStartY;
          var r = portal.getBoundingClientRect?.();
          if (r && (r.width > 0 || r.height > 0)) {
            tokPosLeft = r.left;
            tokPosTop = r.top;
          }
        };
        var onWinMove = function (ev) {
          if (!tokPointerDown || !tokPopoverEl || !tokPopoverEl.isConnected) return;
          var x = Number(ev.clientX) || 0;
          var y = Number(ev.clientY) || 0;
          if (!tokDragging) {
            if (Math.hypot(x - tokDragStartX, y - tokDragStartY) < 4) return;
            tokDragging = true;
            head.setAttribute('data-dragging', '1');
          }
          var dx = x - tokDragLastX;
          var dy = y - tokDragLastY;
          tokDragLastX = x;
          tokDragLastY = y;
          if (Math.abs(dx) >= 1 || Math.abs(dy) >= 1) {
            tokDraggedCustom = true;
            var vw = Number(win.innerWidth) || 1280;
            var vh = Number(win.innerHeight) || 800;
            var pr = portal.getBoundingClientRect?.() || { width: 332, height: 336 };
            var popW = pr.width > 40 ? pr.width : 332;
            var popH = pr.height > 40 ? pr.height : 336;
            tokPosLeft = clamp(tokPosLeft + dx, 8, Math.max(8, vw - popW - 8));
            tokPosTop = clamp(tokPosTop + dy, 8, Math.max(8, vh - popH - 8));
            portal.style.left = Math.round(tokPosLeft) + 'px';
            portal.style.top = Math.round(tokPosTop) + 'px';
          }
        };
        var onWinUp = function () {
          if (!tokPointerDown && !tokDragging) return;
          tokPointerDown = false;
          tokDragging = false;
          head.removeAttribute('data-dragging');
        };
        var onOutsidePointerDown = function (ev) {
          if (!tokPopoverEl || !tokPopoverEl.isConnected) return;
          var target = ev && ev.target;
          if (target && (tokPopoverEl.contains(target) || (pulseTpsEl && pulseTpsEl.contains(target)))) {
            return;
          }
          closeTokPopover();
        };
        var onEscapeKeyDown = function (ev) {
          if (!tokPopoverEl || !tokPopoverEl.isConnected) return;
          if (ev && ev.key === 'Escape') {
            ev.preventDefault?.();
            ev.stopPropagation?.();
            closeTokPopover();
          }
        };
        var onViewportChange = function () {
          positionTokPopover();
        };

        head.addEventListener('pointerdown', onHeaderDown);
        win.addEventListener?.('pointermove', onWinMove, true);
        win.addEventListener?.('pointerup', onWinUp, true);
        win.addEventListener?.('pointercancel', onWinUp, true);
        win.addEventListener?.('resize', onViewportChange, { passive: true });
        win.addEventListener?.('scroll', onViewportChange, { passive: true, capture: true });
        doc.addEventListener?.('pointerdown', onOutsidePointerDown, true);
        doc.addEventListener?.('keydown', onEscapeKeyDown, true);

        tokPopoverCleanups.push(function () {
          portal.removeEventListener('pointerdown', onPortalPointerDown);
          head.removeEventListener('pointerdown', onHeaderDown);
          win.removeEventListener?.('pointermove', onWinMove, true);
          win.removeEventListener?.('pointerup', onWinUp, true);
          win.removeEventListener?.('pointercancel', onWinUp, true);
          win.removeEventListener?.('resize', onViewportChange);
          win.removeEventListener?.('scroll', onViewportChange, { capture: true });
          doc.removeEventListener?.('pointerdown', onOutsidePointerDown, true);
          doc.removeEventListener?.('keydown', onEscapeKeyDown, true);
        });

        doc.body.appendChild(portal);
        tokPopoverEl = portal;
        tokUi = {
          titleEl: titleEl,
          statusEl: statusEl,
          statusTextEl: statusTextEl,
          precEl: precEl,
          modelEl: modelEl,
          heroValEl: heroValEl,
          tierEl: tierEl,
          waveCanvas: waveCanvas,
          tileTtftLbl: tTtft.lbl,
          tileTtftVal: tTtft.val,
          tilePeakLbl: tPeak.lbl,
          tilePeakVal: tPeak.val,
          tileOutLbl: tOut.lbl,
          tileOutVal: tOut.val,
          tileDurLbl: tDur.lbl,
          tileDurVal: tDur.val,
          histTitleEl: histTitleEl,
          clearBtn: clearBtn,
          histList: histList,
        };

        if (pulseTpsEl) {
          pulseTpsEl.setAttribute('data-orca-pb-open', '1');
          pulseTpsEl.setAttribute('aria-expanded', 'true');
        }

        var cfg = getConfig() || {};
        if (cfg.prismRim !== false) {
          portal.setAttribute('data-ag-cs-prism-box', '1');
          safe(function () { prismRim?.mountNewBoxes?.(); });
        }
      });

      renderTokPopoverContent();
      notifyStateChange();
    }

    function toggleTokPopover() {
      if (destroyed) return;
      if (tokPopoverEl && tokPopoverEl.isConnected) {
        closeTokPopover();
      } else {
        openTokPopover();
      }
    }

    function sync() {
      if (destroyed) return;
      var res = readLiveState();
      ensureFooterMounted(res.composer, res.ctxBtn);
      renderFooter();

      var openPopover = findOpenContextPopover();
      if (openPopover) {
        mountPopover(openPopover);
      } else if (activePopoverEl) {
        unmountPopover();
      }

      if (quotaPopoverEl && quotaPopoverEl.isConnected) {
        renderQuotaPopoverContent(false);
      }
      if (tokPopoverEl && tokPopoverEl.isConnected) {
        renderTokPopoverContent();
      }
    }

    function onTokenBurst(tokenGain) {
      if (destroyed) return;
      sync();
      if (vialInst && mode === 'vial' && activePopoverEl) {
        var impulse = clamp(0.14 + tokenGain * 0.015, 0.14, 0.65);
        safe(function () { vialInst.impulse(impulse); });
        wakeVial(true);
      }
    }

    function onDocumentSelectionClick(ev) {
      if (destroyed) return;
      var target = ev && ev.target;
      if (!target || typeof target.closest !== 'function') return;
      if (target.closest('[data-orca-prism-owned="1"]')) return;
      // Clicking a model option or tab resets any manual quota peek and triggers prompt re-sync
      var clickedPickerOption = target.closest('[role="option"], [cmdk-item], [data-slot="popover-content"] [role="menuitem"]');
      var clickedTab = target.closest('[role="tab"], [data-testid="sortable-tab"]');
      if (clickedPickerOption || clickedTab) {
        selectedQuotaGroupId = '';
        manualPeekModelKey = '';
        if (modelSelectSyncTimer) clearTimeout(modelSelectSyncTimer);
        modelSelectSyncTimer = setTimeout(function () {
          modelSelectSyncTimer = 0;
          if (!destroyed) sync();
        }, 35);
      }
    }

    function dispose() {
      if (destroyed) return;
      destroyed = true;
      clearQuotaHoverTimers();
      if (modelSelectSyncTimer) {
        clearTimeout(modelSelectSyncTimer);
        modelSelectSyncTimer = 0;
      }
      safe(function () {
        doc.removeEventListener?.('click', onDocumentSelectionClick, true);
      });
      if (quotaPollTimer) {
        clearInterval(quotaPollTimer);
        quotaPollTimer = 0;
      }
      while (quotaUnsubscribers.length) {
        safe(quotaUnsubscribers.pop());
      }
      unmountPopover();
      closeQuotaVialPopover();
      closeTokPopover();
      unmountFooter();
    }

    safe(function () {
      doc.addEventListener?.('click', onDocumentSelectionClick, true);
    });
    subscribeRateLimits();
    sync();

    return {
      sync: sync,
      updateConfig: function (nextConfig) {
        if (destroyed) return;
        if (nextConfig && typeof nextConfig === 'object') {
          localConfig = { ...localConfig, ...nextConfig };
        }
        sync();
        notifyStateChange();
      },
      refreshTheme: function (nextTheme) {
        if (destroyed) return;
        if (nextTheme !== undefined) cachedTheme = nextTheme;
        renderFooter();
        if (activePopoverEl && popoverShellEl) {
          renderPopoverContent();
          wakeVial(true);
        }
        if (quotaPopoverEl && quotaPopoverEl.isConnected) {
          renderQuotaPopoverContent(false);
          wakeQuotaVials(true);
        }
        if (tokPopoverEl && tokPopoverEl.isConnected) {
          renderTokPopoverContent();
        }
      },
      onTokenBurst: onTokenBurst,
      setMode: setMode,
      refreshRateLimits: refreshRateLimits,
      openQuotaVialPopover: openQuotaVialPopover,
      closeQuotaVialPopover: closeQuotaVialPopover,
      toggleQuotaVialPopover: toggleQuotaVialPopover,
      openTokPopover: openTokPopover,
      closeTokPopover: closeTokPopover,
      toggleTokPopover: toggleTokPopover,
      getDebugState: function () {
        var mode5h = quotaTubes['5h'].inst?.getDebugState?.()?.rendererMode || null;
        var modeWk = quotaTubes.weekly.inst?.getDebugState?.()?.rendererMode || null;
        var qOpen = Boolean(quotaPopoverEl && quotaPopoverEl.isConnected);
        var hiddenProviders = getHiddenQuotaProviders();
        var visibleGroups = getVisibleQuotaGroups(hiddenProviders);
        return {
          mode: mode,
          footerMounted: Boolean(pulseBarEl && pulseBarEl.isConnected),
          nativeCtxStyled: Boolean(styledNativeCtxBtn && styledNativeCtxBtn.isConnected),
          popoverOpen: Boolean(activePopoverEl && activePopoverEl.isConnected),
          vialMounted: Boolean(vialInst && vialCanvasEl && vialCanvasEl.isConnected),
          vialMode: vialInst?.getDebugState?.()?.rendererMode || null,
          quotaVialOpen: qOpen,
          quotaVialMode: mode5h || modeWk || null,
          quotaVial5hMode: mode5h,
          quotaVialWeeklyMode: modeWk,
          quotaVialTubeCount: qOpen ? quotaPopoverEl.querySelectorAll('[data-quota-tube]').length : 0,
          tokPopoverOpen: Boolean(tokPopoverEl && tokPopoverEl.isConnected),
          quotaGroups: visibleGroups.length,
          totalQuotaGroups: allQuotaGroups.length,
          visibleQuotaGroups: visibleGroups.map(function (g) { return g.id; }),
          availableQuotaKeys: allQuotaGroups.map(function (g) { return g.key || g.id; }),
          hiddenQuotaProviders: hiddenProviders,
          activeProvider: state.provider || null,
          activePool: state.pool || null,
          selectedQuotaGroupId: selectedQuotaGroupId || null,
          percentage: state.percentage,
          usedTokens: state.usedTokens,
          windowTokens: state.windowTokens,
          tps: state.tps,
          latestTps: state.latestTps,
          ttftSeconds: state.ttftSeconds,
        };
      },
      dispose: dispose,
    };
  }

  return Object.freeze({
    STORAGE_KEY: STORAGE_KEY,
    PULSE_BAR_ID: PULSE_BAR_ID,
    QUOTA_POPOVER_ID: QUOTA_POPOVER_ID,
    TOK_POPOVER_ID: TOK_POPOVER_ID,
    readActiveModelInfo: readActiveModelInfo,
    createContextVialController: createContextVialController,
  });
});
