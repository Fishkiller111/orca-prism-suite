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
        fiveQuota: '5h 配额',
        weekQuota: '周配额',
        throughput: '吞吐速率',
        fiveShort: '5h',
        weekShort: '周',
        fiveWin: '5h窗口',
        weekWin: '周额度',
        paceOk: '充裕',
        paceTight: '余量偏紧',
        paceLow: '额度偏低',
        paceIdle: '空闲',
        paceTightShort: '偏紧',
        paceExhaust: '将耗尽',
        quotaTitle: '配额监控',
        quotaDialogLabel: '配额试管',
        fiveCardTitle: '5h 窗口',
        weekCardTitle: '周额度',
        fiveTag: '5H',
        weekTag: '周',
        refreshTitle: '刷新配额',
        resetSuffix: ' 后重置',
        noResetTime: '无重置时间',
        forecastLowBurn: '低消耗',
        forecastOnTrack: '预计重置仍充裕',
        forecastTight: '当前消耗偏快',
        forecastDepletesIn: '预计约 {dur} 后耗尽',
        forecastExhausted: '已耗尽',
        forecastNearlyOut: '已接近耗尽',
        noFiveWindow: '当前提供商暂未返回 5h 窗口数据',
        noWeeklyWindow: '当前提供商暂未返回周额度数据',
        noQuotaData: '暂未获取到实时配额数据',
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
      fiveQuota: '5h Quota',
      weekQuota: 'Weekly',
      throughput: 'Throughput',
      fiveShort: '5h',
      weekShort: 'Wk',
      fiveWin: '5h Win',
      weekWin: 'Weekly',
      paceOk: 'Healthy',
      paceTight: 'Running Low',
      paceLow: 'Low Quota',
      paceIdle: 'Idle',
      paceTightShort: 'Tight',
      paceExhaust: 'Depleting',
      quotaTitle: 'Quota Monitor',
      quotaDialogLabel: 'Quota Water Vial',
      fiveCardTitle: '5h Window',
      weekCardTitle: 'Weekly Quota',
      fiveTag: '5H',
      weekTag: 'WK',
      refreshTitle: 'Refresh quotas',
      resetPrefix: 'Resets in ',
      noResetTime: 'No reset time',
      forecastLowBurn: 'Low burn',
      forecastOnTrack: 'On track until reset',
      forecastTight: 'Burning fast',
      forecastDepletesIn: 'Depletes in ~{dur}',
      forecastExhausted: 'Exhausted',
      forecastNearlyOut: 'Nearly depleted',
      noFiveWindow: 'No 5h window reported for this provider',
      noWeeklyWindow: 'No weekly window reported for this provider',
      noQuotaData: 'No live quota data available',
      slices: ['System & Rules', 'Messages', 'Tool Output'],
      deferred: 'deferred',
      inserted: '✓ Inserted',
      copied: '✓ Copied',
      compactTitle: 'Insert /compact',
    };
  }

  function readActiveModelInfo(doc) {
    if (!doc) return { name: '', effort: '', display: '', camp: 'gemini' };
    var trigger =
      doc.querySelector('[data-composer-control="model"] button[aria-haspopup="dialog"]:not([data-orca-pb-part])') ||
      doc.querySelector('[data-composer-control="model"] button:not([data-orca-pb-part])') ||
      doc.querySelector('[data-testid="model-selector-trigger"]');
    if (!trigger) return { name: '', effort: '', display: '', camp: 'gemini' };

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

    return { name: name, effort: effort, display: display, camp: camp };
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
    var getConfig = typeof opts.getConfig === 'function' ? opts.getConfig : function () { return {}; };
    var isDarkTheme = typeof opts.isDarkTheme === 'function' ? opts.isDarkTheme : function () { return true; };
    var isMotionReduced = typeof opts.isMotionReduced === 'function' ? opts.isMotionReduced : function () { return false; };
    var runGuardedMut = typeof opts.runGuardedMut === 'function' ? opts.runGuardedMut : function (fn) { return fn(); };

    if (!doc || !telemetryApi) {
      return {
        sync: function () {},
        onTokenBurst: function () {},
        getDebugState: function () { return { mounted: false }; },
        dispose: function () {},
      };
    }

    var destroyed = false;
    var savedMode = safe(function () { return win.localStorage?.getItem?.(STORAGE_KEY); });
    var mode = savedMode === 'bar' ? 'bar' : 'vial';
    var selectedQuotaGroupId = '';
    var quotaGroups = [];
    var quotaUnsubscribers = [];
    var quotaPollTimer = 0;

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

    // Dedicated standalone Quota Water Vial Portal refs (#orca-prism-quota-vial-popover)
    var quotaPopoverEl = null;
    var quotaVialInst = null;
    var quotaVialCanvasEl = null;
    var quotaVialRafId = 0;
    var quotaVialLastFrameAt = 0;
    var quotaPopoverCleanups = [];
    var quotaSelectedWindow = '5h';
    var quotaActiveWindow = null;
    var quotaUi = {};
    var quotaDragging = false;
    var quotaDraggedCustom = false;
    var quotaDragLastX = 0;
    var quotaDragLastY = 0;
    var quotaPosLeft = 0;
    var quotaPosTop = 0;
    var quotaRefreshing = false;
    var quotaRefreshTimer = 0;
    var quotaLastFill = -1;
    var quotaVialState = {
      fill: 0.5,
      critical: false,
      warn: false,
      camp: 'gemini',
      ratios: [0.11, 0.28, 0.11],
    };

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
      modelDisplay: '',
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

    function readLiveState() {
      var composer = findPrimaryComposer();
      var ctxBtn = findContextButton(composer);
      var usage = telemetryApi.readContextUsageFromButton(ctxBtn);
      var tele = getTelemetry() || {};
      var model = readActiveModelInfo(doc);

      var pct = usage.percentage;
      var usedFrac = pct !== null ? clamp(pct / 100, 0, 1) : 0;
      var layerInfo = telemetryApi.computeLayerRatios(usedFrac, usage.windowTokens, usage.rows);

      state.percentage = pct;
      state.usedFraction = usedFrac;
      state.usedTokens = usage.usedTokens;
      state.windowTokens = usage.windowTokens;
      state.estimated = usage.estimated;
      state.rows = usage.rows || [];
      state.ratios = layerInfo.ratios;
      state.ratiosFromRows = layerInfo.fromRows;
      state.modelDisplay = model.display;
      state.camp = model.camp;
      state.critical = usedFrac >= 0.85;
      state.streaming = Boolean(tele.streaming);
      state.tps = tele.tps ?? null;
      state.latestTps = tele.latestTps ?? null;
      state.ttftSeconds = tele.ttftSeconds ?? null;

      return { composer: composer, ctxBtn: ctxBtn };
    }

    /* ── Real IPC Rate-Limits Integration ───────────────────────────────── */
    function ingestRateLimits(raw) {
      if (destroyed) return;
      var parsed = telemetryApi.parseRateLimitsPayload(raw, Date.now());
      quotaGroups = parsed;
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
    }

    /* ── 1. Footer Telemetry Strip (#orca-prism-pulse-bar) ──────────────── */
    function toggleNativeContextPopover() {
      closeQuotaVialPopover();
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

    function unmountFooter() {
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
        quotaBtn.addEventListener('click', function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          toggleQuotaVialPopover();
        });

        var sep1 = el('span', 'orca-pb-dot', '·', { 'aria-hidden': 'true' });
        sep1.hidden = true;

        // Live / latest tok/s pill
        var tpsPill = el('button', 'orca-pb-tps', null, {
          type: 'button',
          'data-orca-pb-part': 'tps',
          title: 'Token Output Rate',
        });
        var tpsNum = el('strong', 'orca-pb-tps-num', '—');
        var tpsUnit = el('span', 'orca-pb-tps-unit', ' tok/s');
        tpsPill.appendChild(tpsNum);
        tpsPill.appendChild(tpsUnit);
        tpsPill.addEventListener('click', function (ev) {
          ev.stopPropagation();
          toggleNativeContextPopover();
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

    function renderFooter() {
      if (destroyed || !pulseBarEl || !pulseBarEl.isConnected) return;
      var zh = isZhLocale(doc, win);
      var str = getStrings(zh);

      // 1. Real 5h quota capsule with progress bar (falls back to weekly ONLY when 5h is unavailable)
      var activeGroup = telemetryApi.chooseQuotaGroup(quotaGroups, state.modelDisplay, selectedQuotaGroupId);
      var fiveWin = activeGroup && activeGroup.windows && activeGroup.windows['5h'];
      var weeklyWin = activeGroup && activeGroup.windows && activeGroup.windows.weekly;
      var hasFive = Boolean(fiveWin && typeof fiveWin.remaining === 'number' && Number.isFinite(fiveWin.remaining));
      var hasWeekly = Boolean(weeklyWin && typeof weeklyWin.remaining === 'number' && Number.isFinite(weeklyWin.remaining));
      var primaryWin = hasFive ? fiveWin : hasWeekly ? weeklyWin : null;
      var primaryType = hasFive ? '5h' : hasWeekly ? 'weekly' : '';

      if (primaryWin) {
        var qPct = Math.round(clamp(primaryWin.remaining * 100, 0, 100));
        var qWarn = qPct <= 15 ? '2' : qPct <= 35 ? '1' : '0';
        pulseQuotaEl.hidden = false;
        pulseSep1El.hidden = false;
        pulseQuotaLblEl.textContent = primaryType === '5h' ? str.fiveShort : str.weekShort;
        pulseQuotaFillEl.style.width = qPct + '%';
        pulseQuotaPctEl.textContent = qPct + '%';
        pulseQuotaEl.setAttribute('data-window', primaryType);
        pulseQuotaEl.setAttribute('data-warn', qWarn);

        var tipParts = [];
        if (activeGroup && activeGroup.label) tipParts.push(activeGroup.label);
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
        pulseQuotaEl.title = tipParts.join(' · ');
      } else {
        pulseQuotaEl.hidden = true;
        pulseSep1El.hidden = true;
        pulseQuotaEl.removeAttribute('data-window');
        pulseQuotaEl.removeAttribute('data-warn');
        pulseQuotaEl.title = '';
      }

      // 2. Live / latest tok/s readout (zero fabrication)
      var rateVal = state.streaming && state.tps !== null ? state.tps : state.latestTps;
      if (typeof rateVal === 'number' && Number.isFinite(rateVal) && rateVal > 0) {
        pulseTpsNumEl.textContent = rateVal.toFixed(1);
        pulseTpsEl.setAttribute('data-live', state.streaming ? '1' : '0');
        pulseTpsEl.setAttribute('data-has-rate', '1');
      } else {
        pulseTpsNumEl.textContent = telemetryApi.EM_DASH;
        pulseTpsEl.setAttribute('data-live', state.streaming ? '1' : '0');
        pulseTpsEl.setAttribute('data-has-rate', '0');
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
          nativeCtxBtn.setAttribute('data-orca-prism-ctx-styled', '1');
          nativeCtxBtn.setAttribute('data-orca-ctx-warn', warnLevel);
          if (hasEmptyText) nativeCtxBtn.setAttribute('data-orca-ctx-empty', '1');
          else nativeCtxBtn.removeAttribute('data-orca-ctx-empty');
        });
        pulseCtxBtnEl.hidden = true;
        if (pulseSep2El) pulseSep2El.hidden = true;
      } else {
        clearStyledNativeCtxBtn();
        pulseCtxBtnEl.hidden = false;
        if (pulseSep2El) pulseSep2El.hidden = false;
        if (roundedPct !== null) {
          var ringColor = warnLevel === '2' ? '#f87171' : warnLevel === '1' ? '#f59e0b' : '#5cc6fc';
          pulsePctEl.textContent = roundedPct + '%';
          pulseRingEl.style.setProperty('--orca-ring-deg', (roundedPct * 3.6).toFixed(1) + 'deg');
          pulseRingEl.style.setProperty('--orca-ring-color', ringColor);
          pulseCtxBtnEl.setAttribute('data-warn', warnLevel);
        } else {
          pulsePctEl.textContent = telemetryApi.EM_DASH;
          pulseRingEl.style.setProperty('--orca-ring-deg', '0deg');
          pulseRingEl.style.setProperty('--orca-ring-color', '#5cc6fc');
          pulseCtxBtnEl.setAttribute('data-warn', '0');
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

    function insertCompactCommand() {
      var zh = isZhLocale(doc, win);
      var str = getStrings(zh);
      var editor =
        doc.querySelector('[data-native-chat-prompt-editor="true"]') ||
        doc.querySelector('.native-chat-composer-card [contenteditable="true"]') ||
        doc.querySelector('textarea');
      var inserted = false;
      if (editor) {
        safe(function () {
          editor.focus?.();
          if (editor.tagName === 'TEXTAREA' || editor.tagName === 'INPUT') {
            editor.value = '/compact';
            editor.dispatchEvent(new Event('input', { bubbles: true }));
            inserted = true;
          } else if (doc.execCommand && doc.execCommand('insertText', false, '/compact')) {
            inserted = true;
          } else {
            editor.textContent = '/compact';
            editor.dispatchEvent(new InputEvent('input', { bubbles: true, data: '/compact' }));
            inserted = true;
          }
        });
      }
      safe(function () { win.navigator?.clipboard?.writeText?.('/compact'); });
      if (ui.compactBtn) {
        if (compactResetTimer) clearTimeout(compactResetTimer);
        ui.compactBtn.textContent = inserted ? str.inserted : str.copied;
        compactResetTimer = setTimeout(function () {
          compactResetTimer = 0;
          if (ui.compactBtn && !destroyed) ui.compactBtn.textContent = '/compact';
        }, 1400);
      }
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
        win.addEventListener('pointermove', onWinMove, true);
        win.addEventListener('pointerup', onWinUp, true);
        win.addEventListener('pointercancel', onWinUp, true);
        popoverCleanups.push(function () {
          head.removeEventListener('pointerdown', onHeadDown);
          popoverEl.removeEventListener('pointerenter', onPopoverEnter);
          win.removeEventListener('pointermove', onWinMove, true);
          win.removeEventListener('pointerup', onWinUp, true);
          win.removeEventListener('pointercancel', onWinUp, true);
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

        // Metrics key/value rows
        var metricsList = el('div', 'orca-pv-metrics');

        // Real Quota Section (hidden unless real rateLimits exist)
        var quotaSec = el('section', 'orca-pv-qt');
        quotaSec.hidden = true;
        var quotaHead = el('div', 'orca-pv-qh');
        var quotaTitleWrap = el('div', 'orca-pv-qtitle');
        var quotaTitle = el('span', 'orca-pv-qname', '');
        var quotaPace = el('span', 'orca-pv-pace', '');
        quotaTitleWrap.appendChild(quotaTitle);
        quotaTitleWrap.appendChild(quotaPace);
        var quotaTabs = el('div', 'orca-pv-qtabs');
        quotaHead.appendChild(quotaTitleWrap);
        quotaHead.appendChild(quotaTabs);
        var quotaRows = el('div', 'orca-pv-qrows');
        quotaSec.appendChild(quotaHead);
        quotaSec.appendChild(quotaRows);

        main.appendChild(head);
        main.appendChild(heroMain);
        main.appendChild(heroSub);
        main.appendChild(barWrap);
        main.appendChild(metricsList);
        main.appendChild(quotaSec);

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
          quotaSec: quotaSec,
          quotaTitle: quotaTitle,
          quotaPace: quotaPace,
          quotaTabs: quotaTabs,
          quotaRows: quotaRows,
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
        ui.teleLeft.textContent = str.slices[hoveredSlice] + ' · ' + tokPart + '(' + slicePct + ')' + estTag;
      } else {
        var rate = state.streaming && state.tps !== null ? state.tps : state.latestTps;
        ui.teleLeft.textContent =
          'TTFT ' + telemetryApi.formatTtft(state.ttftSeconds) + ' · TPS ' + telemetryApi.formatTps(rate);
      }

      if (state.usedTokens !== null && state.windowTokens !== null) {
        ui.teleRight.textContent =
          telemetryApi.formatTokensCompact(state.usedTokens) + ' / ' + telemetryApi.formatTokensCompact(state.windowTokens);
      } else if (state.percentage !== null) {
        ui.teleRight.textContent = Math.round(state.percentage) + '%';
      } else {
        ui.teleRight.textContent = telemetryApi.EM_DASH;
      }
    }

    function renderQuotaSection(str) {
      if (!ui.quotaSec) return;
      if (!quotaGroups.length) {
        ui.quotaSec.hidden = true;
        return;
      }
      ui.quotaSec.hidden = false;

      var activeGroup = telemetryApi.chooseQuotaGroup(quotaGroups, state.modelDisplay, selectedQuotaGroupId);
      if (!activeGroup) {
        ui.quotaSec.hidden = true;
        return;
      }

      ui.quotaTitle.textContent = activeGroup.label;

      // Determine pace badge from minimum remaining across active windows
      var minRem = 1;
      for (var i = 0; i < activeGroup.windowList.length; i += 1) {
        minRem = Math.min(minRem, activeGroup.windowList[i].remaining);
      }
      var paceKey = minRem <= 0.15 ? 'low' : minRem <= 0.35 ? 'tight' : 'ok';
      ui.quotaPace.setAttribute('data-pace', paceKey);
      ui.quotaPace.textContent = paceKey === 'low' ? str.paceLow : paceKey === 'tight' ? str.paceTight : str.paceOk;

      // Group switcher tabs when multiple real groups exist
      ui.quotaTabs.textContent = '';
      if (quotaGroups.length > 1) {
        ui.quotaTabs.hidden = false;
        for (var j = 0; j < quotaGroups.length; j += 1) {
          (function (grp) {
            var tab = el('button', 'orca-pv-qtab', grp.shortLabel, {
              type: 'button',
              'data-qgroup': grp.id,
              'aria-pressed': String(grp.id === activeGroup.id),
            });
            tab.addEventListener('click', function (ev) {
              ev.preventDefault();
              ev.stopPropagation();
              selectedQuotaGroupId = grp.id;
              renderFooter();
              renderPopoverContent();
            });
            ui.quotaTabs.appendChild(tab);
          })(quotaGroups[j]);
        }
      } else {
        ui.quotaTabs.hidden = true;
      }

      // Quota progress rows
      ui.quotaRows.textContent = '';
      for (var k = 0; k < activeGroup.windowList.length; k += 1) {
        var w = activeGroup.windowList[k];
        var remPct = Math.round(clamp(w.remaining * 100, 0, 100));
        var warn = w.remaining <= 0.15 ? '2' : w.remaining <= 0.35 ? '1' : '0';
        var row = el('div', 'orca-pv-qrow', null, { 'data-window': w.window, 'data-warn': warn });
        var lbl = el('span', 'orca-pv-qlbl', w.window === 'weekly' ? str.weekWin : str.fiveWin);
        var bar = el('div', 'orca-pv-qbar');
        var fill = el('i', 'orca-pv-qfill');
        fill.style.width = remPct + '%';
        bar.appendChild(fill);
        var countdown = telemetryApi.formatDurationCompact(w.resetInMs);
        var valTxt = remPct + '%' + (countdown ? ' · ' + countdown : '');
        var val = el('span', 'orca-pv-qval', valTxt);
        row.appendChild(lbl);
        row.appendChild(bar);
        row.appendChild(val);
        ui.quotaRows.appendChild(row);
      }
    }

    function renderMetricsList(str) {
      if (!ui.metricsList) return;
      ui.metricsList.textContent = '';

      function addRow(label, value, muted) {
        var row = el('div', 'orca-pv-mrow' + (muted ? ' is-deferred' : ''));
        row.appendChild(el('span', 'orca-pv-mlbl', label));
        row.appendChild(el('strong', 'orca-pv-mval', value));
        ui.metricsList.appendChild(row);
      }

      if (state.modelDisplay) {
        addRow(str.model, state.modelDisplay, false);
      }

      var activeGroup = telemetryApi.chooseQuotaGroup(quotaGroups, state.modelDisplay, selectedQuotaGroupId);
      if (activeGroup && activeGroup.windows) {
        if (activeGroup.windows['5h']) {
          var w5 = activeGroup.windows['5h'];
          var cd5 = telemetryApi.formatDurationCompact(w5.resetInMs);
          addRow(str.fiveQuota, Math.round(w5.remaining * 100) + '%' + (cd5 ? ' · ' + cd5 : ''), false);
        }
        if (activeGroup.windows.weekly) {
          var ww = activeGroup.windows.weekly;
          var cdw = telemetryApi.formatDurationCompact(ww.resetInMs);
          addRow(str.weekQuota, Math.round(ww.remaining * 100) + '%' + (cdw ? ' · ' + cdw : ''), false);
        }
      }

      var rate = state.streaming && state.tps !== null ? state.tps : state.latestTps;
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
    }

    function renderPopoverContent() {
      if (destroyed || !activePopoverEl || !popoverShellEl) return;
      var zh = isZhLocale(doc, win);
      var str = getStrings(zh);

      activePopoverEl.setAttribute('data-pv-mode', mode);
      activePopoverEl.setAttribute('data-pv-critical', state.critical ? '1' : '0');
      popoverShellEl.setAttribute('data-pv-mode', mode);

      ui.rail.hidden = mode !== 'vial';
      ui.titleEl.textContent = str.title;
      ui.toggleLbl.textContent = mode === 'vial' ? str.vial : str.bar;
      ui.toggleBtn.setAttribute('aria-pressed', String(mode === 'vial'));
      ui.toggleBtn.setAttribute('data-mode', mode);

      var pct = state.percentage !== null ? Math.round(clamp(state.percentage, 0, 100)) : null;
      var remPct = pct !== null ? Math.max(0, 100 - pct) : null;
      var warn = state.critical ? '1' : '0';

      ui.wellPct.textContent = pct !== null ? pct + '%' : telemetryApi.EM_DASH;
      ui.wellPct.setAttribute('data-warn', warn);

      var rate = state.streaming && state.tps !== null ? state.tps : state.latestTps;
      ui.wellRate.textContent = rate !== null ? telemetryApi.formatTps(rate) : str.idle;

      ui.compactBtn.hidden = state.usedFraction < 0.8;
      ui.compactBtn.title = str.compactTitle;

      if (pct !== null) {
        ui.heroMain.textContent = pct + '% ' + str.used + ' · ' + remPct + '% ' + str.left;
      } else {
        ui.heroMain.textContent = telemetryApi.EM_DASH;
      }

      if (state.usedTokens !== null && state.windowTokens !== null) {
        ui.heroSub.textContent =
          telemetryApi.formatTokensCompact(state.usedTokens).toUpperCase() +
          ' / ' +
          telemetryApi.formatTokensCompact(state.windowTokens).toUpperCase() +
          ' tok' +
          (state.estimated ? ' · ' + str.estimated : '');
      } else {
        ui.heroSub.textContent = state.estimated ? str.estimated : telemetryApi.EM_DASH;
      }

      // Segment bar colors & widths
      var colors = state.critical ? ['#c75714', '#f59e0b', '#ffdb47'] : ['#1b49b2', '#3186ff', '#5cc6fc'];
      for (var i = 0; i < 3; i += 1) {
        var frac = state.ratios[i] || 0;
        var seg = ui.segs[i];
        seg.style.width = (frac * 100).toFixed(2) + '%';
        seg.style.setProperty('--sc', colors[i]);
        seg.setAttribute('data-active', frac > 0.002 ? '1' : '0');
        seg.setAttribute('data-hover', hoveredSlice === i ? '1' : '0');
      }

      updateTelemetryRow();
      renderMetricsList(str);
      renderQuotaSection(str);

      if (mode === 'vial') {
        ensureVialMounted();
        wakeVial(false);
      }
    }

    /* ── 3. Standalone Quota Water Vial Portal (#orca-prism-quota-vial-popover) ─ */
    function computeWindowForecast(winData, winType) {
      if (!winData || typeof winData.remaining !== 'number' || !Number.isFinite(winData.remaining)) {
        return null;
      }
      if (forecastApi && typeof forecastApi.quotaForecast === 'function') {
        return forecastApi.quotaForecast(winData, winType, Date.now());
      }
      var rem = clamp(winData.remaining, 0, 1);
      var usedPct = Math.round((1 - rem) * 100);
      var status = rem <= 0.15 ? 'exhaust' : rem <= 0.35 ? 'tight' : rem >= 0.995 ? 'idle' : 'ok';
      var resetAtMs = winData.resetsAt ? Date.parse(String(winData.resetsAt)) : NaN;
      return {
        window: winType,
        remaining: rem,
        usedPercent: usedPct,
        endRemaining: rem,
        forecastDrop: 0,
        willExhaust: rem <= 0.01,
        exhaustInMs: rem <= 0.01 ? 0 : null,
        paceRatio: 0,
        status: status,
        resetAtMs: Number.isFinite(resetAtMs) ? resetAtMs : null,
        resetInMs: winData.resetInMs || 0,
      };
    }

    function getQuotaPaceText(status, zh, str) {
      if (forecastApi && typeof forecastApi.paceLabel === 'function') {
        return forecastApi.paceLabel(status, zh ? 'zh-CN' : 'en');
      }
      if (status === 'exhaust') return str.paceExhaust;
      if (status === 'tight') return str.paceTightShort;
      if (status === 'ok') return str.paceOk;
      return str.paceIdle;
    }

    function formatQuotaCountdown(ms) {
      if (forecastApi && typeof forecastApi.formatDurationCompact === 'function') {
        return forecastApi.formatDurationCompact(ms);
      }
      return telemetryApi.formatDurationCompact(ms);
    }

    function formatQuotaForecastDetail(fc, zh, str) {
      if (!fc) return '';
      var hasReset = fc.resetAtMs !== null && Number.isFinite(fc.resetAtMs) && fc.resetInMs > 0;
      if (!hasReset) {
        if (fc.status === 'exhaust' && fc.remaining <= 0.005) return str.forecastExhausted;
        return str.noResetTime;
      }
      if (fc.status === 'idle') return str.forecastLowBurn;
      if (fc.willExhaust) {
        if (fc.exhaustInMs !== null && fc.exhaustInMs > 0) {
          var dur = formatQuotaCountdown(fc.exhaustInMs);
          if (dur) return str.forecastDepletesIn.replace('{dur}', dur);
        }
        return fc.remaining <= 0.005 ? str.forecastExhausted : str.forecastNearlyOut;
      }
      if (fc.status === 'tight') return str.forecastTight;
      return str.forecastOnTrack;
    }

    function resolveQuotaSelection() {
      var group = telemetryApi.chooseQuotaGroup(quotaGroups, state.modelDisplay, selectedQuotaGroupId);
      if (!group || !group.windows) {
        return { group: null, winKey: null, winData: null, hasFive: false, hasWeekly: false };
      }
      var fiveWin = group.windows['5h'] || null;
      var weekWin = group.windows.weekly || null;
      var hasFive = Boolean(fiveWin && typeof fiveWin.remaining === 'number' && Number.isFinite(fiveWin.remaining));
      var hasWeekly = Boolean(weekWin && typeof weekWin.remaining === 'number' && Number.isFinite(weekWin.remaining));

      var winKey = null;
      if (quotaSelectedWindow === 'weekly' && hasWeekly) {
        winKey = 'weekly';
      } else if (quotaSelectedWindow === '5h' && hasFive) {
        winKey = '5h';
      } else if (hasFive) {
        winKey = '5h';
      } else if (hasWeekly) {
        winKey = 'weekly';
      }

      return {
        group: group,
        winKey: winKey,
        winData: winKey ? group.windows[winKey] : null,
        hasFive: hasFive,
        hasWeekly: hasWeekly,
      };
    }

    function stopQuotaVialLoop() {
      if (quotaVialRafId) {
        cancelAnimationFrame(quotaVialRafId);
        quotaVialRafId = 0;
      }
      quotaVialLastFrameAt = 0;
    }

    function disposeQuotaVial() {
      stopQuotaVialLoop();
      if (quotaVialInst) {
        safe(function () { quotaVialInst.dispose?.(); });
        quotaVialInst = null;
      }
      quotaVialCanvasEl = null;
    }

    function stepQuotaVialLoop(ts) {
      quotaVialRafId = 0;
      if (destroyed || !quotaVialInst || !quotaPopoverEl || !quotaPopoverEl.isConnected || doc.hidden) {
        quotaVialLastFrameAt = 0;
        return;
      }
      var dt = quotaVialLastFrameAt > 0 ? clamp((ts - quotaVialLastFrameAt) / 1000, 0.004, 0.05) : 0.016;
      quotaVialLastFrameAt = ts;
      safe(function () { quotaVialInst.step(dt); });
      if (!quotaVialInst.isSettled?.()) {
        quotaVialRafId = requestAnimationFrame(stepQuotaVialLoop);
      } else {
        quotaVialLastFrameAt = 0;
      }
    }

    function wakeQuotaVial(forceWake) {
      if (destroyed || !quotaVialInst || !quotaPopoverEl || !quotaPopoverEl.isConnected || doc.hidden) {
        stopQuotaVialLoop();
        return;
      }
      if (forceWake) safe(function () { quotaVialInst.wake?.(); });
      if (!quotaVialRafId && (forceWake || !quotaVialInst.isSettled?.())) {
        quotaVialRafId = requestAnimationFrame(stepQuotaVialLoop);
      }
    }

    function ensureQuotaVialMounted() {
      if (destroyed || !quotaPopoverEl || !quotaPopoverEl.isConnected || !quotaUi.vialSlot) {
        disposeQuotaVial();
        return;
      }
      if (quotaVialInst && quotaVialCanvasEl && quotaVialCanvasEl.isConnected) {
        wakeQuotaVial(false);
        return;
      }
      disposeQuotaVial();
      if (!vialCore || typeof vialCore.mountPhysicalWaterVial !== 'function') return;

      var cv = el('canvas', 'orca-qv-cv', null, {
        'data-qv-vial-canvas': '1',
        width: '96',
        height: '220',
      });
      quotaUi.vialSlot.textContent = '';
      quotaUi.vialSlot.appendChild(cv);
      quotaVialCanvasEl = cv;

      quotaVialInst = vialCore.mountPhysicalWaterVial(cv, {
        isDark: isDarkTheme(),
        streaming: false,
        fill: clamp(quotaVialState.fill, 0.06, 0.95),
        maxTokens: 100,
        reduceMotion: isMotionReduced(),
        onWake: function () { wakeQuotaVial(false); },
        getState: function () {
          var liveCfg = getConfig() || {};
          var effTone = quotaVialState.warn && !quotaVialState.critical ? 'amber' : (liveCfg.accentTone || 'follow');
          return {
            isDark: isDarkTheme(),
            lightPreset: 'crystal',
            accentTone: effTone,
            palette: liveCfg.palette || 'obsidian',
            camp: quotaVialState.camp === 'claude' ? 'claude' : 'gemini',
            critical: quotaVialState.critical,
            fill: clamp(quotaVialState.fill, 0.06, 0.95),
            maxTokens: 100,
            hoveredSlice: -1,
            streaming: false,
            ratios: quotaVialState.ratios,
          };
        },
      });
      safe(function () { quotaVialInst.step(0.016); });
      wakeQuotaVial(true);
    }

    function positionQuotaPopover() {
      if (destroyed || !quotaPopoverEl || !quotaPopoverEl.isConnected) return;
      var vw = Number(win.innerWidth) || 1280;
      var vh = Number(win.innerHeight) || 800;
      var popRect = quotaPopoverEl.getBoundingClientRect?.() || { width: 408, height: 312 };
      var popW = popRect.width > 40 ? popRect.width : Math.min(408, vw - 24);
      var popH = popRect.height > 40 ? popRect.height : 312;

      if (quotaDraggedCustom) {
        quotaPosLeft = clamp(quotaPosLeft, 8, Math.max(8, vw - popW - 8));
        quotaPosTop = clamp(quotaPosTop, 8, Math.max(8, vh - popH - 8));
        quotaPopoverEl.style.left = Math.round(quotaPosLeft) + 'px';
        quotaPopoverEl.style.top = Math.round(quotaPosTop) + 'px';
        return;
      }

      var anchor = pulseQuotaEl && pulseQuotaEl.isConnected ? pulseQuotaEl : pulseBarEl;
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
      quotaPosLeft = left;
      quotaPosTop = top;
      quotaPopoverEl.style.left = Math.round(left) + 'px';
      quotaPopoverEl.style.top = Math.round(top) + 'px';
    }

    function triggerManualQuotaRefresh() {
      if (destroyed) return;
      quotaRefreshing = true;
      if (quotaUi.refreshBtn) {
        quotaUi.refreshBtn.setAttribute('data-refreshing', '1');
      }
      if (quotaRefreshTimer) {
        clearTimeout(quotaRefreshTimer);
        quotaRefreshTimer = 0;
      }
      var rl = win.api && win.api.rateLimits;
      var finish = function () {
        if (destroyed) return;
        quotaRefreshing = false;
        if (quotaUi.refreshBtn) {
          quotaUi.refreshBtn.removeAttribute('data-refreshing');
        }
      };
      var p = rl && typeof rl.refresh === 'function' ? safe(function () { return rl.refresh(); }) : null;
      refreshRateLimits();
      if (p && typeof p.then === 'function') {
        Promise.resolve(p).then(
          function (payload) {
            if (!destroyed && payload && typeof payload === 'object') ingestRateLimits(payload);
            else refreshRateLimits();
            quotaRefreshTimer = setTimeout(function () {
              quotaRefreshTimer = 0;
              finish();
            }, 260);
          },
          function () {
            refreshRateLimits();
            quotaRefreshTimer = setTimeout(function () {
              quotaRefreshTimer = 0;
              finish();
            }, 260);
          }
        );
      } else {
        quotaRefreshTimer = setTimeout(function () {
          quotaRefreshTimer = 0;
          finish();
        }, 520);
      }
    }

    function selectQuotaWindowFocus(nextWin) {
      if (nextWin !== '5h' && nextWin !== 'weekly') return;
      var prev = quotaActiveWindow;
      quotaSelectedWindow = nextWin;
      renderQuotaPopoverContent(prev !== nextWin);
      notifyStateChange();
    }

    function renderQuotaPopoverContent(forceSlosh) {
      if (destroyed || !quotaPopoverEl || !quotaPopoverEl.isConnected) return;
      var zh = isZhLocale(doc, win);
      var str = getStrings(zh);
      var sel = resolveQuotaSelection();
      var group = sel.group;
      var activeKey = sel.winKey;
      var activeWin = sel.winData;
      quotaActiveWindow = activeKey;

      quotaPopoverEl.setAttribute('aria-label', str.quotaDialogLabel);
      if (activeKey) quotaPopoverEl.setAttribute('data-qv-window', activeKey);
      else quotaPopoverEl.removeAttribute('data-qv-window');

      quotaUi.titleEl.textContent = str.quotaTitle;
      quotaUi.refreshBtn.title = str.refreshTitle;
      quotaUi.refreshBtn.setAttribute('aria-label', str.refreshTitle);

      // Focus window pill switcher (5h | 周)
      quotaUi.winBtn5h.textContent = str.fiveShort;
      quotaUi.winBtnWk.textContent = str.weekShort;
      quotaUi.winBtn5h.hidden = !sel.hasFive;
      quotaUi.winBtnWk.hidden = !sel.hasWeekly;
      quotaUi.winBtn5h.disabled = !sel.hasFive;
      quotaUi.winBtnWk.disabled = !sel.hasWeekly;
      quotaUi.winBtn5h.setAttribute('aria-pressed', String(activeKey === '5h'));
      quotaUi.winBtnWk.setAttribute('aria-pressed', String(activeKey === 'weekly'));
      quotaUi.winSwitch.hidden = !(sel.hasFive || sel.hasWeekly);

      // Provider switcher pills (shown when multiple real providers exist)
      quotaUi.providersEl.textContent = '';
      if (quotaGroups.length > 1 && group) {
        quotaUi.providersEl.hidden = false;
        for (var i = 0; i < quotaGroups.length; i += 1) {
          (function (grp) {
            var pBtn = el('button', 'orca-qv-ptab', grp.shortLabel, {
              type: 'button',
              'data-qgroup': grp.id,
              'aria-pressed': String(grp.id === group.id),
            });
            pBtn.addEventListener('click', function (ev) {
              ev.preventDefault();
              ev.stopPropagation();
              if (selectedQuotaGroupId === grp.id) return;
              selectedQuotaGroupId = grp.id;
              renderFooter();
              if (activePopoverEl && popoverShellEl) renderPopoverContent();
              renderQuotaPopoverContent(true);
              notifyStateChange();
            });
            quotaUi.providersEl.appendChild(pBtn);
          })(quotaGroups[i]);
        }
      } else {
        quotaUi.providersEl.hidden = true;
      }

      // Compute forecasts honestly via forecastApi
      var fiveWin = sel.hasFive ? group.windows['5h'] : null;
      var weekWin = sel.hasWeekly ? group.windows.weekly : null;
      var fiveFc = fiveWin ? computeWindowForecast(fiveWin, '5h') : null;
      var weekFc = weekWin ? computeWindowForecast(weekWin, 'weekly') : null;
      var activeFc = activeKey === 'weekly' ? weekFc : activeKey === '5h' ? fiveFc : null;

      // Update left rail & WebGL2 physical water vial state
      if (activeWin && activeFc) {
        var rem = clamp(activeWin.remaining, 0, 1);
        var remPct = Math.round(rem * 100);
        var warnLvl = remPct <= 15 ? '2' : remPct <= 35 ? '1' : '0';
        var paceStatus = activeFc.status || 'ok';
        var paceTxt = getQuotaPaceText(paceStatus, zh, str);
        var cdTxt = formatQuotaCountdown(activeFc.resetInMs || activeWin.resetInMs);

        quotaUi.wellTag.textContent = activeKey === 'weekly' ? str.weekTag : str.fiveTag;
        quotaUi.wellPct.textContent = remPct + '%';
        quotaUi.wellPct.setAttribute('data-warn', warnLvl);
        quotaUi.wellCd.textContent = cdTxt || telemetryApi.EM_DASH;
        quotaUi.wellPace.textContent = paceTxt;
        quotaUi.wellPace.setAttribute('data-pace', paceStatus);
        quotaUi.wellPace.hidden = false;

        quotaUi.headerPace.textContent = paceTxt;
        quotaUi.headerPace.setAttribute('data-pace', paceStatus);
        quotaUi.headerPace.hidden = false;

        quotaPopoverEl.setAttribute('data-qv-critical', warnLvl === '2' ? '1' : '0');

        var fillChanged = quotaLastFill >= 0 && Math.abs(quotaLastFill - rem) > 0.005;
        quotaLastFill = rem;
        quotaVialState.fill = rem;
        quotaVialState.critical = rem <= 0.15;
        quotaVialState.warn = rem <= 0.35;
        quotaVialState.camp = group && group.key === 'claude' ? 'claude' : 'gemini';
        quotaVialState.ratios = [rem * 0.22, rem * 0.56, rem * 0.22];

        ensureQuotaVialMounted();
        if (quotaVialInst && (forceSlosh || fillChanged)) {
          safe(function () { quotaVialInst.impulse(0.28); });
          wakeQuotaVial(true);
        } else {
          wakeQuotaVial(false);
        }
      } else {
        quotaUi.wellTag.textContent = str.fiveTag;
        quotaUi.wellPct.textContent = telemetryApi.EM_DASH;
        quotaUi.wellPct.setAttribute('data-warn', '0');
        quotaUi.wellCd.textContent = telemetryApi.EM_DASH;
        quotaUi.wellPace.hidden = true;
        quotaUi.headerPace.hidden = true;
        quotaPopoverEl.setAttribute('data-qv-critical', '0');

        quotaVialState.fill = 0.06;
        quotaVialState.critical = false;
        quotaVialState.warn = false;
        quotaVialState.camp = 'gemini';
        quotaVialState.ratios = [0.02, 0.02, 0.02];
        ensureQuotaVialMounted();
      }

      // Hero headline & sub-line
      if (fiveWin && weekWin) {
        var p5 = Math.round(clamp(fiveWin.remaining * 100, 0, 100));
        var pw = Math.round(clamp(weekWin.remaining * 100, 0, 100));
        quotaUi.heroMain.textContent = zh
          ? str.fiveShort + ' ' + str.left + ' ' + p5 + '% · ' + str.weekShort + ' ' + str.left + ' ' + pw + '%'
          : str.fiveShort + ' ' + p5 + '% ' + str.left + ' · ' + str.weekShort + ' ' + pw + '% ' + str.left;
      } else if (fiveWin) {
        var p5Only = Math.round(clamp(fiveWin.remaining * 100, 0, 100));
        var u5Only = Math.max(0, 100 - p5Only);
        quotaUi.heroMain.textContent = zh
          ? str.fiveShort + ' ' + str.left + ' ' + p5Only + '% · ' + str.used + ' ' + u5Only + '%'
          : str.fiveShort + ' ' + p5Only + '% ' + str.left + ' · ' + u5Only + '% ' + str.used;
      } else if (weekWin) {
        var pwOnly = Math.round(clamp(weekWin.remaining * 100, 0, 100));
        var uwOnly = Math.max(0, 100 - pwOnly);
        quotaUi.heroMain.textContent = zh
          ? str.weekShort + ' ' + str.left + ' ' + pwOnly + '% · ' + str.used + ' ' + uwOnly + '%'
          : str.weekShort + ' ' + pwOnly + '% ' + str.left + ' · ' + uwOnly + '% ' + str.used;
      } else {
        quotaUi.heroMain.textContent = str.noQuotaData;
      }

      var subParts = [];
      if (state.modelDisplay) subParts.push(state.modelDisplay);
      if (group && group.label) subParts.push(group.label);
      quotaUi.heroSub.textContent = subParts.length ? subParts.join(' · ') : telemetryApi.EM_DASH;

      // Render interactive 5h & Weekly detail cards
      quotaUi.cardsEl.textContent = '';

      function appendWindowCard(winKey, winData, fc) {
        var remPctCard = Math.round(clamp(winData.remaining * 100, 0, 100));
        var usedPctCard = Math.max(0, 100 - remPctCard);
        var cardWarn = remPctCard <= 15 ? '2' : remPctCard <= 35 ? '1' : '0';
        var isFocused = activeKey === winKey;
        var cardPace = fc ? fc.status || 'ok' : 'ok';
        var cardPaceTxt = getQuotaPaceText(cardPace, zh, str);
        var cdCard = formatQuotaCountdown((fc && fc.resetInMs) || winData.resetInMs);
        var resetLabel = cdCard
          ? zh
            ? cdCard + str.resetSuffix
            : str.resetPrefix + cdCard
          : '';

        var card = el('button', 'orca-qv-card', null, {
          type: 'button',
          'data-window': winKey,
          'data-active': isFocused ? '1' : '0',
          'data-warn': cardWarn,
          'aria-pressed': String(isFocused),
        });

        var topRow = el('div', 'orca-qv-card-top');
        var leftGroup = el('div', 'orca-qv-card-lead');
        var nameEl = el('span', 'orca-qv-card-name', winKey === 'weekly' ? str.weekCardTitle : str.fiveCardTitle);
        var paceEl = el('span', 'orca-qv-pace', cardPaceTxt, { 'data-pace': cardPace });
        leftGroup.appendChild(nameEl);
        leftGroup.appendChild(paceEl);
        var resetEl = el('span', 'orca-qv-card-reset', resetLabel || telemetryApi.EM_DASH);
        topRow.appendChild(leftGroup);
        topRow.appendChild(resetEl);

        var trackEl = el('div', 'orca-qv-bar', null, { 'data-warn': cardWarn, 'aria-hidden': 'true' });
        var fillEl = el('span', 'orca-qv-fill');
        fillEl.style.width = remPctCard + '%';
        trackEl.appendChild(fillEl);

        var botRow = el('div', 'orca-qv-card-bot');
        var statsTxt = remPctCard + '% ' + str.left + ' · ' + usedPctCard + '% ' + str.used;
        var statsEl = el('span', 'orca-qv-card-stats', statsTxt);
        var detailEl = el('span', 'orca-qv-card-detail', formatQuotaForecastDetail(fc, zh, str));
        botRow.appendChild(statsEl);
        botRow.appendChild(detailEl);

        card.appendChild(topRow);
        card.appendChild(trackEl);
        card.appendChild(botRow);

        card.addEventListener('click', function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          selectQuotaWindowFocus(winKey);
        });
        quotaUi.cardsEl.appendChild(card);
      }

      if (fiveWin) appendWindowCard('5h', fiveWin, fiveFc);
      if (weekWin) appendWindowCard('weekly', weekWin, weekFc);

      if (group && !fiveWin && weekWin) {
        quotaUi.cardsEl.appendChild(el('div', 'orca-qv-empty-note', str.noFiveWindow));
      } else if (group && fiveWin && !weekWin) {
        quotaUi.cardsEl.appendChild(el('div', 'orca-qv-empty-note', str.noWeeklyWindow));
      } else if (!group) {
        quotaUi.cardsEl.appendChild(el('div', 'orca-qv-empty-note', str.noQuotaData));
      }

      positionQuotaPopover();
    }

    function closeQuotaVialPopover() {
      disposeQuotaVial();
      if (quotaRefreshTimer) {
        clearTimeout(quotaRefreshTimer);
        quotaRefreshTimer = 0;
      }
      quotaRefreshing = false;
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
      if (pulseQuotaEl) {
        safe(function () {
          pulseQuotaEl.removeAttribute('data-orca-pb-open');
          pulseQuotaEl.setAttribute('aria-expanded', 'false');
        });
      }
      quotaActiveWindow = null;
      quotaUi = {};
      quotaDragging = false;
      quotaDraggedCustom = false;
      quotaLastFill = -1;
      notifyStateChange();
    }

    function openQuotaVialPopover() {
      if (destroyed || !doc.body) return;

      // Ensure mutual exclusion with Context Vial popover
      var openCtx = activePopoverEl || findOpenContextPopover();
      if (openCtx) {
        var ctxBtn = findContextButton(findPrimaryComposer());
        if (ctxBtn && ctxBtn.getAttribute('aria-expanded') === 'true' && typeof ctxBtn.click === 'function') {
          ctxBtn.click();
        }
        unmountPopover();
      }

      if (quotaPopoverEl && quotaPopoverEl.isConnected) {
        renderQuotaPopoverContent(false);
        return;
      }

      closeQuotaVialPopover();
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

        var shell = el('div', 'orca-qv-shell');

        // Left Rail (112px WebGL2 Physical Quota Water Vial)
        var rail = el('aside', 'orca-qv-rail');
        var well = el('div', 'orca-qv-well');
        var wellHead = el('div', 'orca-qv-well-hd');
        var wellTag = el('span', 'orca-qv-win-tag', str.fiveTag);
        var wellPct = el('strong', 'orca-qv-well-pct', telemetryApi.EM_DASH, { 'data-warn': '0' });
        wellHead.appendChild(wellTag);
        wellHead.appendChild(wellPct);

        var vialSlot = el('div', 'orca-qv-slot');
        var wellFt = el('div', 'orca-qv-well-ft');
        var wellCd = el('span', 'orca-qv-well-cd', telemetryApi.EM_DASH);
        var wellPace = el('span', 'orca-qv-well-pace', '', { 'data-pace': 'ok' });
        wellPace.hidden = true;
        wellFt.appendChild(wellCd);
        wellFt.appendChild(wellPace);

        well.appendChild(wellHead);
        well.appendChild(vialSlot);
        well.appendChild(wellFt);
        rail.appendChild(well);

        // Right Main Panel
        var main = el('div', 'orca-qv-main');
        var head = el('div', 'orca-qv-head');
        var headLeft = el('div', 'orca-qv-head-l');
        var titleEl = el('div', 'orca-qv-title', str.quotaTitle);
        var headerPace = el('span', 'orca-qv-pace', '', { 'data-pace': 'ok' });
        headerPace.hidden = true;
        headLeft.appendChild(titleEl);
        headLeft.appendChild(headerPace);

        var acts = el('div', 'orca-qv-acts');
        var winSwitch = el('div', 'orca-qv-win-switch', null, { role: 'group' });
        var winBtn5h = el('button', 'orca-qv-wbtn', str.fiveShort, {
          type: 'button',
          'data-qv-tab': '5h',
          'aria-pressed': 'true',
        });
        var winBtnWk = el('button', 'orca-qv-wbtn', str.weekShort, {
          type: 'button',
          'data-qv-tab': 'weekly',
          'aria-pressed': 'false',
        });
        winBtn5h.addEventListener('click', function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          selectQuotaWindowFocus('5h');
        });
        winBtnWk.addEventListener('click', function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          selectQuotaWindowFocus('weekly');
        });
        winSwitch.appendChild(winBtn5h);
        winSwitch.appendChild(winBtnWk);

        var refreshBtn = el('button', 'orca-qv-refresh', '↻', {
          type: 'button',
          'data-qv-refresh': '1',
          title: str.refreshTitle,
          'aria-label': str.refreshTitle,
        });
        refreshBtn.addEventListener('click', function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          triggerManualQuotaRefresh();
        });

        acts.appendChild(winSwitch);
        acts.appendChild(refreshBtn);
        head.appendChild(headLeft);
        head.appendChild(acts);

        var providersEl = el('div', 'orca-qv-providers');
        providersEl.hidden = true;

        var heroWrap = el('div', 'orca-qv-hero-wrap');
        var heroMain = el('div', 'orca-qv-hero', telemetryApi.EM_DASH);
        var heroSub = el('div', 'orca-qv-sub', telemetryApi.EM_DASH);
        heroWrap.appendChild(heroMain);
        heroWrap.appendChild(heroSub);

        var cardsEl = el('div', 'orca-qv-cards');

        main.appendChild(head);
        main.appendChild(providersEl);
        main.appendChild(heroWrap);
        main.appendChild(cardsEl);

        shell.appendChild(rail);
        shell.appendChild(main);
        portal.appendChild(shell);

        // Stop pointerdown from leaking out to Radix DismissableLayer
        var onPortalPointerDown = function (ev) {
          ev.stopPropagation();
        };
        portal.addEventListener('pointerdown', onPortalPointerDown);

        var onPortalEnter = function () {
          if (quotaVialInst) {
            safe(function () { quotaVialInst.impulse(0.14); });
            wakeQuotaVial(true);
          }
        };
        portal.addEventListener('pointerenter', onPortalEnter);

        // Draggable header moves portal & sloshes vial horizontally
        var onHeaderDown = function (ev) {
          if (ev.target && ev.target.closest && ev.target.closest('button')) return;
          quotaDragging = true;
          quotaDragLastX = Number(ev.clientX) || 0;
          quotaDragLastY = Number(ev.clientY) || 0;
          var r = portal.getBoundingClientRect?.();
          if (r && (r.width > 0 || r.height > 0)) {
            quotaPosLeft = r.left;
            quotaPosTop = r.top;
          }
          head.setAttribute('data-dragging', '1');
          wakeQuotaVial(true);
        };
        var onWinMove = function (ev) {
          if (!quotaDragging || !quotaPopoverEl || !quotaPopoverEl.isConnected) return;
          var x = Number(ev.clientX) || 0;
          var y = Number(ev.clientY) || 0;
          var dx = x - quotaDragLastX;
          var dy = y - quotaDragLastY;
          quotaDragLastX = x;
          quotaDragLastY = y;
          if (Math.abs(dx) >= 1 || Math.abs(dy) >= 1) {
            quotaDraggedCustom = true;
            var vw = Number(win.innerWidth) || 1280;
            var vh = Number(win.innerHeight) || 800;
            var pr = portal.getBoundingClientRect?.() || { width: 408, height: 312 };
            var popW = pr.width > 40 ? pr.width : 408;
            var popH = pr.height > 40 ? pr.height : 312;
            quotaPosLeft = clamp(quotaPosLeft + dx, 8, Math.max(8, vw - popW - 8));
            quotaPosTop = clamp(quotaPosTop + dy, 8, Math.max(8, vh - popH - 8));
            portal.style.left = Math.round(quotaPosLeft) + 'px';
            portal.style.top = Math.round(quotaPosTop) + 'px';
            if (quotaVialInst && Math.abs(dx) >= 1) {
              safe(function () { quotaVialInst.impulse(clamp(dx * 0.16, -3.2, 3.2)); });
              wakeQuotaVial(false);
            }
          }
        };
        var onWinUp = function () {
          if (!quotaDragging) return;
          quotaDragging = false;
          head.removeAttribute('data-dragging');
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

        head.addEventListener('pointerdown', onHeaderDown);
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
        quotaPopoverEl = portal;
        quotaUi = {
          rail: rail,
          wellTag: wellTag,
          wellPct: wellPct,
          vialSlot: vialSlot,
          wellCd: wellCd,
          wellPace: wellPace,
          titleEl: titleEl,
          headerPace: headerPace,
          winSwitch: winSwitch,
          winBtn5h: winBtn5h,
          winBtnWk: winBtnWk,
          refreshBtn: refreshBtn,
          providersEl: providersEl,
          heroMain: heroMain,
          heroSub: heroSub,
          cardsEl: cardsEl,
        };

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

    function dispose() {
      if (destroyed) return;
      destroyed = true;
      if (quotaPollTimer) {
        clearInterval(quotaPollTimer);
        quotaPollTimer = 0;
      }
      while (quotaUnsubscribers.length) {
        safe(quotaUnsubscribers.pop());
      }
      unmountPopover();
      closeQuotaVialPopover();
      unmountFooter();
    }

    subscribeRateLimits();
    sync();

    return {
      sync: sync,
      onTokenBurst: onTokenBurst,
      setMode: setMode,
      refreshRateLimits: refreshRateLimits,
      openQuotaVialPopover: openQuotaVialPopover,
      closeQuotaVialPopover: closeQuotaVialPopover,
      toggleQuotaVialPopover: toggleQuotaVialPopover,
      getDebugState: function () {
        return {
          mode: mode,
          footerMounted: Boolean(pulseBarEl && pulseBarEl.isConnected),
          nativeCtxStyled: Boolean(styledNativeCtxBtn && styledNativeCtxBtn.isConnected),
          popoverOpen: Boolean(activePopoverEl && activePopoverEl.isConnected),
          vialMounted: Boolean(vialInst && vialCanvasEl && vialCanvasEl.isConnected),
          vialMode: vialInst?.getDebugState?.()?.rendererMode || null,
          quotaVialOpen: Boolean(quotaPopoverEl && quotaPopoverEl.isConnected),
          quotaVialMode: quotaVialInst?.getDebugState?.()?.rendererMode || null,
          quotaVialWindow: quotaPopoverEl && quotaPopoverEl.isConnected ? quotaActiveWindow : null,
          quotaGroups: quotaGroups.length,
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
    readActiveModelInfo: readActiveModelInfo,
    createContextVialController: createContextVialController,
  });
});
