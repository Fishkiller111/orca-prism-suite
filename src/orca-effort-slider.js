/*
 * Orca Prism Suite — Reasoning Effort Starfield & Claude Dither Capsule Slider
 * Integrates vendored Obsidian Prism effort-visuals engine onto Orca's native
 * `[data-option-id="effort"]` Radix slider and model selector without breaking React handlers.
 * Licensed under GPL-3.0-only (see LICENSE and NOTICE).
 */
(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module && typeof module.exports === 'object') {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.__orcaPrismEffortSlider = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (G) {
  'use strict';

  var EFFORT_RANK = {
    off: 0,
    minimal: 0,
    low: 0,
    medium: 1,
    high: 2,
    xhigh: 3,
    extra: 3,
    max: 3,
  };

  var EFFORT_WORD_RE = /^(off|minimal|low|medium|high|xhigh|extra(?:\s*high)?|max|关闭|极低|低|中|中等|高|极高|超高|最高)$/i;
  var MODEL_KEYWORD_RE = /gemini|claude|sonnet|opus|haiku|gpt|codex|orchestrator|deepseek|grok|\bo[134]\b/i;

  function isZhLocale(doc, win, popoverEl) {
    var htmlLang = doc?.documentElement?.getAttribute?.('lang') || '';
    var navLang = win?.navigator?.language || '';
    var ctxAria = doc?.querySelector?.('button[data-native-chat-context-usage]')?.getAttribute?.('aria-label') || '';
    var popTxt = popoverEl ? String(popoverEl.textContent || '') : '';
    if (/[\u4e00-\u9fff]/.test(ctxAria) || /[\u4e00-\u9fff]/.test(popTxt)) return true;
    return /^zh/i.test(htmlLang) || /^zh/i.test(navLang);
  }

  function normEffortKey(raw) {
    var s = String(raw || '').trim().toLowerCase();
    if (s === '关闭') return 'off';
    if (s === '极低') return 'minimal';
    if (s === '低') return 'low';
    if (s === '中' || s === '中等') return 'medium';
    if (s === '高') return 'high';
    if (s === '极高' || s === '超高' || s === 'extra high' || s === 'extrahigh') return 'xhigh';
    if (s === '最高') return 'max';
    return s;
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
    var r = el.getBoundingClientRect?.();
    return Boolean(r && r.width > 4 && r.height > 4);
  }

  function isSliderVisible(el, win) {
    if (!el || !el.isConnected) return false;
    if (el.hidden || el.getAttribute?.('aria-hidden') === 'true') return false;
    if (win && typeof win.getComputedStyle === 'function') {
      var cs = safe(function () { return win.getComputedStyle(el); });
      if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return false;
    }
    var r = el.getBoundingClientRect?.();
    return Boolean(r && r.width > 4 && r.height >= 1);
  }

  function createEffortSliderController(options) {
    var opts = options || {};
    var doc = opts.doc || (typeof document !== 'undefined' ? document : null);
    var win = opts.win || (typeof window !== 'undefined' ? window : G);
    var visuals = opts.effortVisuals || G.__agEffortVisuals || null;
    var getConfig = typeof opts.getConfig === 'function' ? opts.getConfig : function () { return {}; };
    var getTheme = typeof opts.getTheme === 'function' ? opts.getTheme : function () { return null; };
    var cachedTheme = null;
    var isDarkTheme = typeof opts.isDarkTheme === 'function' ? opts.isDarkTheme : function () { return true; };
    var isMotionReduced = typeof opts.isMotionReduced === 'function' ? opts.isMotionReduced : function () { return false; };
    var runGuardedMut = typeof opts.runGuardedMut === 'function' ? opts.runGuardedMut : function (fn) { return fn(); };

    if (!doc || !visuals) {
      return {
        sync: function () {},
        refreshTheme: function () {},
        getDebugState: function () { return { mounted: false }; },
        dispose: function () {},
      };
    }

    var destroyed = false;

    // Tinted inline-style backup for lossless restore
    var tintedEls = new Set();
    var origStyles = new WeakMap();

    // Active enhanced effort slider state
    var activePopoverEl = null;
    var activeEffortShellEl = null;
    var activeEffortWrapEl = null;
    var activeEffortRowEl = null;
    var activeSliderEl = null;
    var headEl = null;
    var valueEl = null;
    var cesRootEl = null;
    var claudeCanvasEl = null;
    var claudeCtx = null;
    var starNodes = [];
    var tickNodes = [];
    var hiddenNativeEls = [];
    var sliderObserver = null;
    var glowTimer = 0;
    var rafId = 0;
    var lastFrameAt = 0;
    var claudeSweepStart = 0;
    var lastValNow = null;
    var lastIsClaude = false;

    var phys = { x: 0, v: 0, a: 0, target: 0 };

    function tintElement(el, color) {
      if (!el || !el.style) return;
      if (!origStyles.has(el)) {
        origStyles.set(el, {
          color: el.style.color || '',
          fontWeight: el.style.fontWeight || '',
        });
      }
      if (color) {
        if (el.style.color !== color) el.style.color = color;
        el.style.fontWeight = '600';
        el.setAttribute('data-orca-prism-effort-tinted', '1');
        tintedEls.add(el);
      } else {
        restoreTintedElement(el);
      }
    }

    function restoreTintedElement(el) {
      if (!el) return;
      var orig = origStyles.get(el);
      if (orig && el.style) {
        el.style.color = orig.color;
        el.style.fontWeight = orig.fontWeight;
      }
      el.removeAttribute?.('data-orca-prism-effort-tinted');
      tintedEls.delete(el);
    }

    function restoreAllTints() {
      for (var el of [...tintedEls]) {
        restoreTintedElement(el);
      }
      tintedEls.clear();
    }

    function getActiveAccentTone() {
      var cfg = getConfig() || {};
      return cfg.accentTone || 'follow';
    }

    function getThemeEffortOverrides() {
      var th = cachedTheme || safe(getTheme) || null;
      if (!th || !th.effort || th.effort.useThemeColors !== true) return null;
      return {
        barStops: Array.isArray(th.effort.barStops) ? th.effort.barStops : null,
        starColor: typeof th.effort.starColor === 'string' ? th.effort.starColor : null,
      };
    }

    function readActiveModelName(popoverEl) {
      // 1. Check active/checked model item inside open popover first (must match a real model keyword)
      if (popoverEl) {
        var selectedItems = popoverEl.querySelectorAll(
          '[cmdk-item][aria-selected="true"], [cmdk-item][data-selected="true"], [aria-selected="true"], [aria-checked="true"], [data-selected="true"], [data-state="checked"]'
        );
        for (var i = 0; i < selectedItems.length; i += 1) {
          var sel = selectedItems[i];
          if (sel.closest('[data-option-id="effort"], [data-orca-prism-effort-enhanced="1"]')) continue;
          var t = (sel.textContent || '').trim();
          if (t && MODEL_KEYWORD_RE.test(t)) return t;
        }
      }
      // 2. Fall back to composer model trigger button
      var trigger =
        doc.querySelector('[data-composer-control="model"] button[aria-haspopup="dialog"]') ||
        doc.querySelector('[data-composer-control="model"] button');
      return (trigger?.textContent || trigger?.getAttribute?.('aria-label') || '').trim();
    }

    function computeEffortTint(rawText, contextModelName) {
      var trimmed = String(rawText || '').trim();
      if (!EFFORT_WORD_RE.test(trimmed)) return '';
      var key = normEffortKey(trimmed);
      if (visuals.isOffLevel(key)) return '';
      var rank = EFFORT_RANK[key] !== undefined ? EFFORT_RANK[key] : 2;
      var isMax = key === 'xhigh' || key === 'extra' || key === 'max';
      var isClaude = visuals.isClaudeModel(contextModelName || '');
      var thEff = getThemeEffortOverrides();
      return visuals.valueColorFor(trimmed, rank, 4, isMax, false, isClaude, getActiveAccentTone(), thEff?.barStops || null);
    }

    function syncEffortTinting() {
      if (destroyed) return;
      var seen = new Set();

      // 1. Composer model trigger button(s)
      var triggers = doc.querySelectorAll('[data-composer-control="model"] button');
      for (var i = 0; i < triggers.length; i += 1) {
        var btn = triggers[i];
        var modelTxt = (btn.textContent || '').trim();
        var spans = btn.querySelectorAll('span');
        for (var j = 0; j < spans.length; j += 1) {
          var sp = spans[j];
          if (sp.children.length > 0) continue;
          var txt = (sp.textContent || '').trim();
          if (EFFORT_WORD_RE.test(txt)) {
            var color = computeEffortTint(txt, modelTxt);
            if (color) {
              tintElement(sp, color);
              seen.add(sp);
            }
          }
        }
      }

      // 2. Open model selector popover items (including real Orca cmdk items & buttons)
      if (activePopoverEl && activePopoverEl.isConnected) {
        var items = activePopoverEl.querySelectorAll('[role="option"], [role="menuitem"], [cmdk-item], button, [data-option-id]');
        for (var m = 0; m < items.length; m += 1) {
          var item = items[m];
          if (
            item.getAttribute('data-option-id') === 'effort' ||
            item.closest('[data-option-id="effort"], [data-orca-prism-effort-enhanced="1"]')
          ) continue;
          if (item.closest('[data-orca-prism-owned="1"]')) continue;
          var itemTxt = (item.textContent || '').trim();
          var itemSpans = item.querySelectorAll('span');
          for (var n = 0; n < itemSpans.length; n += 1) {
            var isp = itemSpans[n];
            if (isp.children.length > 0) continue;
            var itxt = (isp.textContent || '').trim();
            if (EFFORT_WORD_RE.test(itxt)) {
              var c = computeEffortTint(itxt, itemTxt);
              if (c) {
                tintElement(isp, c);
                seen.add(isp);
              }
            }
          }
        }
      }

      // Clean up disconnected or stale tinted spans
      for (var oldEl of [...tintedEls]) {
        if (!oldEl.isConnected || !seen.has(oldEl)) {
          restoreTintedElement(oldEl);
        }
      }
    }

    function stopRaf() {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lastFrameAt = 0;
    }

    function readSliderMetrics(sliderEl) {
      var min = Number(sliderEl.getAttribute('aria-valuemin'));
      var max = Number(sliderEl.getAttribute('aria-valuemax'));
      var val = Number(sliderEl.getAttribute('aria-valuenow'));
      if (!Number.isFinite(min)) min = 0;
      if (!Number.isFinite(max) || max <= min) max = 3;
      if (!Number.isFinite(val)) val = min;
      val = Math.max(min, Math.min(max, val));

      var pct = visuals.clamp01((val - min) / Math.max(1, max - min));
      var stops = sliderEl.querySelectorAll('[data-effort-stop]');
      var stopCount = stops && stops.length >= 2 ? stops.length : Math.round(max - min + 1);

      // Prefer the visible non-.invisible short label inside Orca's SKe span.relative.grid (e.g. "XHigh")
      var valueText = '';
      if (activeEffortRowEl) {
        var gridLabels = activeEffortRowEl.querySelectorAll('span.relative.grid');
        for (var g = 0; g < gridLabels.length; g += 1) {
          var gl = gridLabels[g];
          if (sliderEl.contains(gl) || gl.contains(sliderEl)) continue;
          var kids = gl.querySelectorAll('span');
          for (var k = 0; k < kids.length; k += 1) {
            if (kids[k].classList.contains('invisible')) continue;
            var kt = (kids[k].textContent || '').trim();
            if (kt) {
              valueText = kt;
              break;
            }
          }
          if (valueText) break;
        }
      }

      if (!valueText) {
        valueText = (sliderEl.getAttribute('aria-valuetext') || '').trim();
      }
      if (!valueText) {
        // Fallback to native sibling text label inside effort row
        var siblingLabel = activeEffortRowEl?.querySelector(
          'span:not([data-effort-stop]):not([data-effort-thumb]):not([data-orca-prism-owned] *)'
        );
        if (siblingLabel && EFFORT_WORD_RE.test((siblingLabel.textContent || '').trim())) {
          valueText = siblingLabel.textContent.trim();
        } else {
          var fallbackLabels = ['Low', 'Medium', 'High', 'XHigh'];
          valueText = fallbackLabels[Math.min(fallbackLabels.length - 1, Math.round(val - min))] || String(val);
        }
      }

      var index = Math.round(val - min);
      var isMax = val >= max;
      var dragging = sliderEl.getAttribute('data-dragging') === 'true' || sliderEl.getAttribute('data-dragging') === '1';
      return {
        min: min,
        max: max,
        val: val,
        pct: pct,
        index: index,
        stopCount: Math.max(2, stopCount),
        valueText: valueText,
        isMax: isMax,
        dragging: dragging,
      };
    }

    function applySliderVisuals(displayPct, metrics, isClaude, timeSec) {
      if (!cesRootEl || !activeEffortRowEl) return;
      var pct = visuals.clamp01(displayPct);
      var energy = visuals.energyForPct(pct, 0);
      var accent = getActiveAccentTone();
      var thEff = getThemeEffortOverrides();
      var fillOffset = visuals.knobOffsetOf(pct, visuals.KNOB_RADIUS);
      var fillBg = visuals.fillBackgroundFor(pct, 0, 0.5, isClaude, accent, thEff?.barStops || null);
      var starOp = visuals.starLayerOpacityFor(energy);

      cesRootEl.setAttribute('data-theme', isClaude ? 'claude' : 'codex');
      cesRootEl.setAttribute('data-energy', energy > 0.01 ? '1' : '0');
      cesRootEl.setAttribute('data-ces-dragging', metrics.dragging ? '1' : '0');

      cesRootEl.style.setProperty('--ces-fill', fillOffset);
      cesRootEl.style.setProperty('--ces-fill-bg', fillBg);
      cesRootEl.style.setProperty('--ces-energy', energy.toFixed(3));
      cesRootEl.style.setProperty('--ces-star-opacity', starOp.toFixed(3));
      if (thEff && thEff.starColor) {
        cesRootEl.style.setProperty('--ces-star-color', thEff.starColor);
      } else {
        cesRootEl.style.removeProperty?.('--ces-star-color');
      }

      activeEffortRowEl.setAttribute('data-ces-max', metrics.isMax && !visuals.isOffLevel(metrics.valueText) ? 'true' : 'false');

      // Update star animation durations smoothly according to energy speed
      var speed = visuals.speedFor(pct, 0);
      var reduced = isMotionReduced();
      for (var i = 0; i < starNodes.length; i += 1) {
        var st = starNodes[i];
        var p = visuals.PARTICLES[i];
        var vis = pct >= p.threshold * 0.85 && energy > 0.01;
        st.style.visibility = vis ? 'visible' : 'hidden';
        if (!reduced) {
          var dur = visuals.starDurationFor(p, speed);
          st.style.animationDuration = dur.toFixed(3) + 's';
        }
      }

      // Update stop ticks
      for (var t = 0; t < tickNodes.length; t += 1) {
        var tick = tickNodes[t];
        var stopPct = tickNodes.length > 1 ? t / (tickNodes.length - 1) : 0;
        var reached = pct >= stopPct - 0.01;
        tick.classList.toggle('is-on', reached);
        tick.classList.toggle('is-dim', !reached);
      }

      // Paint Claude pixel-matrix dither canvas when Claude model is active
      if (isClaude && claudeCanvasEl && claudeCtx && energy > 0.01) {
        var rect = cesRootEl.getBoundingClientRect();
        var trackW = rect && rect.width > 20 ? rect.width : 240;
        var trackH = 30;
        var fillPx = Math.max(visuals.KNOB_RADIUS, Math.round(visuals.KNOB_RADIUS + (trackW - visuals.KNOB_RADIUS * 2) * pct));
        var dpr = Math.min(win.devicePixelRatio || 1, 2);
        var targetW = Math.max(1, Math.round(fillPx * dpr));
        var targetH = Math.max(1, Math.round(trackH * dpr));
        if (claudeCanvasEl.width !== targetW || claudeCanvasEl.height !== targetH) {
          claudeCanvasEl.width = targetW;
          claudeCanvasEl.height = targetH;
        }
        claudeCanvasEl.style.width = fillPx + 'px';
        claudeCanvasEl.style.height = trackH + 'px';
        claudeCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        var sweepProg = reduced ? 1 : Math.min(1, Math.max(0.2, (performance.now() - claudeSweepStart) / visuals.CLAUDE_SWEEP_MS));
        var intensity = visuals.claudeIntensityFor(pct, 0);
        var speedMul = visuals.claudeSpeedFor(pct, 0);
        visuals.paintDither(claudeCtx, fillPx, trackH, isDarkTheme(), sweepProg, timeSec * speedMul, intensity);
      }
    }

    function updateValueLabel(metrics, isClaude, changed) {
      if (!valueEl) return;
      var thEff = getThemeEffortOverrides();
      var color = visuals.valueColorFor(
        metrics.valueText,
        metrics.index,
        metrics.stopCount,
        metrics.isMax,
        false,
        isClaude,
        getActiveAccentTone(),
        thEff?.barStops || null
      );
      valueEl.textContent = metrics.valueText;
      valueEl.style.color = color || '';
      valueEl.style.setProperty('--ces-glow-color', color || 'rgba(168,85,247,.75)');

      if (changed && !isMotionReduced()) {
        valueEl.classList.remove('is-glowing', 'ces-text-rise');
        // Force reflow so rapid clicks re-trigger bloom cleanly
        void valueEl.offsetWidth;
        valueEl.classList.add('is-glowing', 'ces-text-rise');
        if (glowTimer) clearTimeout(glowTimer);
        glowTimer = setTimeout(function () {
          glowTimer = 0;
          valueEl?.classList?.remove('is-glowing', 'ces-text-rise');
        }, 420);
      }
    }

    function stepLoop(ts) {
      rafId = 0;
      if (destroyed || !activeSliderEl || !activeSliderEl.isConnected || !cesRootEl || doc.hidden) {
        lastFrameAt = 0;
        return;
      }

      var dt = lastFrameAt > 0 ? Math.min(0.05, Math.max(0.004, (ts - lastFrameAt) / 1000)) : 0.016;
      lastFrameAt = ts;

      var metrics = readSliderMetrics(activeSliderEl);
      var modelName = readActiveModelName(activePopoverEl);
      var isClaude = visuals.isClaudeModel(modelName);
      if (isClaude !== lastIsClaude) {
        lastIsClaude = isClaude;
        claudeSweepStart = performance.now();
      }

      phys.target = metrics.pct;
      var motionCfg = isMotionReduced() ? visuals.MOTION_REDUCED : visuals.MOTION_FAST;
      visuals.motionStep(phys, dt, motionCfg);

      applySliderVisuals(phys.x, metrics, isClaude, ts / 1000);

      var needContinue = !visuals.motionSettled(phys, motionCfg) || (isClaude && !isMotionReduced() && metrics.pct > 0.01);
      if (needContinue) {
        rafId = requestAnimationFrame(stepLoop);
      } else {
        lastFrameAt = 0;
      }
    }

    function scheduleFrame() {
      if (destroyed || !activeSliderEl || !cesRootEl || doc.hidden) return;
      if (!rafId) rafId = requestAnimationFrame(stepLoop);
    }

    function syncActiveSlider(isInitial) {
      if (destroyed || !activeSliderEl || !cesRootEl) return;
      var metrics = readSliderMetrics(activeSliderEl);
      var modelName = readActiveModelName(activePopoverEl);
      var isClaude = visuals.isClaudeModel(modelName);
      var changed = !isInitial && lastValNow !== null && lastValNow !== metrics.val;
      lastValNow = metrics.val;

      if (isInitial || isMotionReduced()) {
        phys.x = metrics.pct;
        phys.target = metrics.pct;
        phys.v = 0;
        phys.a = 0;
      } else {
        phys.target = metrics.pct;
      }

      if (isClaude && (!lastIsClaude || changed || isInitial)) {
        claudeSweepStart = performance.now();
      }
      lastIsClaude = isClaude;

      updateValueLabel(metrics, isClaude, changed);
      applySliderVisuals(phys.x, metrics, isClaude, performance.now() / 1000);
      if (changed) {
        syncEffortTinting();
        if (typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(function () {
            if (!destroyed) syncEffortTinting();
          });
        }
      }
      scheduleFrame();
    }

    function unmountEffortSlider() {
      stopRaf();
      if (glowTimer) {
        clearTimeout(glowTimer);
        glowTimer = 0;
      }
      if (sliderObserver) {
        safe(function () { sliderObserver.disconnect(); });
        sliderObserver = null;
      }
      if (headEl) {
        headEl.remove();
        headEl = null;
      }
      if (cesRootEl) {
        cesRootEl.remove();
        cesRootEl = null;
      }
      for (var i = 0; i < hiddenNativeEls.length; i += 1) {
        safe(function () { hiddenNativeEls[i].removeAttribute?.('data-orca-prism-native-hidden'); });
      }
      hiddenNativeEls = [];
      if (activeEffortRowEl) {
        safe(function () {
          activeEffortRowEl.removeAttribute('data-orca-prism-effort-enhanced');
          activeEffortRowEl.removeAttribute('data-ces-max');
          activeEffortRowEl.classList.remove('ces-ag-effort-row');
        });
        activeEffortRowEl = null;
      }
      if (activeEffortWrapEl) {
        safe(function () {
          activeEffortWrapEl.removeAttribute('data-orca-prism-effort-wrap');
        });
        activeEffortWrapEl = null;
      }
      if (activeEffortShellEl) {
        safe(function () {
          activeEffortShellEl.removeAttribute('data-orca-prism-effort-shell');
        });
        activeEffortShellEl = null;
      }
      if (activePopoverEl) {
        safe(function () {
          activePopoverEl.removeAttribute('data-orca-prism-model-popover');
        });
        activePopoverEl = null;
      }
      activeSliderEl = null;
      valueEl = null;
      claudeCanvasEl = null;
      claudeCtx = null;
      starNodes = [];
      tickNodes = [];
      lastValNow = null;
      lastIsClaude = false;
    }

    function mountEffortSlider(popoverEl, effortRowEl, sliderEl) {
      if (destroyed || !popoverEl || !effortRowEl || !sliderEl) return;
      if (activeSliderEl === sliderEl && cesRootEl && cesRootEl.isConnected) {
        syncActiveSlider(false);
        return;
      }

      unmountEffortSlider();

      runGuardedMut(function () {
        activePopoverEl = popoverEl;
        activeEffortRowEl = effortRowEl;
        activeSliderEl = sliderEl;

        popoverEl.setAttribute('data-orca-prism-model-popover', '1');
        effortRowEl.setAttribute('data-orca-prism-effort-enhanced', '1');
        effortRowEl.classList.add('ces-ag-effort-row');

        // Expand real Orca switcher fixed-height h-[38px] container cleanly
        var shellEl = effortRowEl.closest('[class*="h-[38px]"]');
        if (!shellEl || !popoverEl.contains(shellEl) || shellEl === popoverEl) {
          var borderShell = effortRowEl.closest('[class*="border-t"]');
          if (borderShell && borderShell !== popoverEl && popoverEl.contains(borderShell)) {
            shellEl = borderShell;
          }
        }
        if (shellEl && shellEl !== popoverEl && popoverEl.contains(shellEl)) {
          shellEl.setAttribute('data-orca-prism-effort-shell', '1');
          activeEffortShellEl = shellEl;
        }

        // Handle sibling .grid.shrink-0 Fast/Ultracode chip spacer inside effortRowEl.parentElement
        var rowParent = effortRowEl.parentElement;
        if (rowParent && rowParent !== popoverEl && popoverEl.contains(rowParent)) {
          var siblings = Array.from(rowParent.children);
          for (var sb = 0; sb < siblings.length; sb += 1) {
            var sib = siblings[sb];
            if (sib === effortRowEl) continue;
            if (sib.classList && sib.classList.contains('grid') && sib.classList.contains('shrink-0')) {
              var chipHost = sib.lastElementChild || sib;
              var hasChips = Boolean(chipHost && chipHost.children && chipHost.children.length > 0 && (chipHost.textContent || '').trim().length > 0);
              if (!hasChips) {
                sib.setAttribute('data-orca-prism-native-hidden', '1');
                hiddenNativeEls.push(sib);
              }
            }
          }
          rowParent.setAttribute('data-orca-prism-effort-wrap', '1');
          activeEffortWrapEl = rowParent;
        }

        // Hide Orca's entire SKe `span.relative.grid` sizer+label wrapper so it doesn't reserve ~70px beside the slider
        var gridWrappers = Array.from(effortRowEl.querySelectorAll('span.relative.grid'));
        for (var gw = 0; gw < gridWrappers.length; gw += 1) {
          var gEl = gridWrappers[gw];
          if (gEl === sliderEl || sliderEl.contains(gEl) || gEl.contains(sliderEl)) continue;
          gEl.setAttribute('data-orca-prism-native-hidden', '1');
          hiddenNativeEls.push(gEl);
        }

        // Extract title text from native effort row before hiding duplicate text labels
        var titleText = isZhLocale(doc, win, popoverEl) ? '推理等级' : 'Reasoning effort';
        var nativeCandidates = Array.from(effortRowEl.querySelectorAll('span, div, label'));
        for (var i = 0; i < nativeCandidates.length; i += 1) {
          var cand = nativeCandidates[i];
          if (cand === sliderEl || sliderEl.contains(cand) || cand.contains(sliderEl)) continue;
          if (cand.closest('[data-orca-prism-native-hidden="1"]')) continue;
          if (cand.children.length > 0) continue;
          var txt = (cand.textContent || '').trim();
          if (!txt) continue;
          if (/推理|effort|thinking|reasoning/i.test(txt)) {
            titleText = txt;
            cand.setAttribute('data-orca-prism-native-hidden', '1');
            hiddenNativeEls.push(cand);
          } else if (EFFORT_WORD_RE.test(txt)) {
            cand.setAttribute('data-orca-prism-native-hidden', '1');
            hiddenNativeEls.push(cand);
          }
        }

        // Build Obsidian Prism header row above native slider
        var head = doc.createElement('div');
        head.className = 'ces-ag-effort-head';
        head.setAttribute('data-orca-prism-owned', '1');

        var titleSpan = doc.createElement('span');
        titleSpan.className = 'ces-ag-effort-title';
        titleSpan.textContent = titleText;

        var valSpan = doc.createElement('span');
        valSpan.className = 'ces-ag-effort-value';
        valSpan.textContent = '';

        head.appendChild(titleSpan);
        head.appendChild(valSpan);
        effortRowEl.insertBefore(head, effortRowEl.firstChild);

        // Build starfield + Claude dither capsule overlay inside native div[role="slider"]
        var rootEl = doc.createElement('div');
        rootEl.className = 'ces-root orca-ces-overlay';
        rootEl.setAttribute('data-orca-prism-owned', '1');
        rootEl.setAttribute('aria-hidden', 'true');

        var track = doc.createElement('div');
        track.className = 'ces-track';

        var fill = doc.createElement('div');
        fill.className = 'ces-fill';

        var energy = doc.createElement('div');
        energy.className = 'ces-energy';
        var sweep = doc.createElement('div');
        sweep.className = 'ces-energy__sweep';
        energy.appendChild(sweep);

        var stars = doc.createElement('div');
        stars.className = 'ces-stars';
        var builtStars = [];
        for (var s = 0; s < visuals.PARTICLES.length; s += 1) {
          var p = visuals.PARTICLES[s];
          var starEl = doc.createElement('span');
          starEl.className = 'ces-star';
          starEl.style.top = p.y + '%';
          var dur = visuals.starDurationFor(p, 2);
          var delay = visuals.starDelayFor(p, dur);
          starEl.style.animationDuration = dur.toFixed(3) + 's';
          starEl.style.animationDelay = delay.toFixed(3) + 's';

          var sizePx = typeof p.size === 'number' ? p.size : 1.5 + 1.7 * visuals.starHash01(s, 79);
          var haloPx = typeof p.halo === 'number' ? p.halo : 3.5 + 4.5 * visuals.starHash01(s, 83);
          var dotEl = doc.createElement('span');
          dotEl.className = sizePx >= 2.65 ? 'ces-star__dot is-bright' : 'ces-star__dot';
          dotEl.style.setProperty('--ces-b', String(p.brightness));
          dotEl.style.setProperty('--ces-size', sizePx.toFixed(2) + 'px');
          dotEl.style.setProperty('--ces-halo', haloPx.toFixed(1) + 'px');
          dotEl.style.setProperty('--ces-twinkle-dur', (1.4 + 1.8 * visuals.starHash01(s, 97)).toFixed(2) + 's');
          dotEl.style.setProperty('--ces-twinkle-delay', (-visuals.starHash01(s, 103) * 2.6).toFixed(2) + 's');
          starEl.appendChild(dotEl);
          stars.appendChild(starEl);
          builtStars.push(starEl);
        }

        // Claude Pixel-Matrix Dither Canvas
        var cCanvas = doc.createElement('canvas');
        cCanvas.className = 'ces-claude-canvas';
        cCanvas.width = 240;
        cCanvas.height = 30;
        var cCtx = safe(function () { return cCanvas.getContext('2d'); }) || null;

        // Tick dots aligned to native stops
        var metrics = readSliderMetrics(sliderEl);
        var ticksWrap = doc.createElement('div');
        ticksWrap.className = 'ces-ticks';
        var builtTicks = [];
        for (var k = 0; k < metrics.stopCount; k += 1) {
          var tick = doc.createElement('span');
          tick.className = 'ces-tick';
          var spct = metrics.stopCount > 1 ? k / (metrics.stopCount - 1) : 0;
          tick.style.left = visuals.knobOffsetOf(spct, visuals.KNOB_RADIUS);
          ticksWrap.appendChild(tick);
          builtTicks.push(tick);
        }

        // Circular white thumb (with Claude inner notch)
        var knob = doc.createElement('div');
        knob.className = 'ces-knob';
        var notch = doc.createElement('span');
        notch.className = 'ces-knob-notch';
        knob.appendChild(notch);

        track.appendChild(fill);
        track.appendChild(energy);
        track.appendChild(stars);
        track.appendChild(cCanvas);
        track.appendChild(ticksWrap);
        track.appendChild(knob);
        rootEl.appendChild(track);
        sliderEl.appendChild(rootEl);

        headEl = head;
        valueEl = valSpan;
        cesRootEl = rootEl;
        claudeCanvasEl = cCanvas;
        claudeCtx = cCtx;
        starNodes = builtStars;
        tickNodes = builtTicks;
      });

      // Observe React slider attribute updates (pointer drag, click, keyboard arrows)
      if (typeof MutationObserver === 'function') {
        sliderObserver = new MutationObserver(function () {
          if (destroyed) return;
          syncActiveSlider(false);
          syncEffortTinting();
        });
        sliderObserver.observe(sliderEl, {
          attributes: true,
          attributeFilter: ['aria-valuenow', 'aria-valuetext', 'aria-valuemin', 'aria-valuemax', 'data-dragging'],
        });
      }

      syncActiveSlider(true);
      syncEffortTinting();
    }

    function findOpenEffortPopover() {
      var candidates = [];
      var seen = new Set();
      var primaryPopovers = doc.querySelectorAll('[data-slot="popover-content"][data-state="open"]');
      for (var i = 0; i < primaryPopovers.length; i += 1) {
        seen.add(primaryPopovers[i]);
        candidates.push(primaryPopovers[i]);
      }
      var dialogPopovers = doc.querySelectorAll('[role="dialog"][data-state="open"]');
      for (var d = 0; d < dialogPopovers.length; d += 1) {
        var dp = dialogPopovers[d];
        if (seen.has(dp)) continue;
        if (!dp.querySelector('[cmdk-root], [role="slider"]')) continue;
        seen.add(dp);
        candidates.push(dp);
      }

      var sliderSelectors = [
        '[data-option-id="effort"] [role="slider"]',
        '[data-option-id] [role="slider"]',
        '[role="slider"]',
      ];

      for (var c = 0; c < candidates.length; c += 1) {
        var p = candidates[c];
        if (p.getAttribute('data-orca-prism-context-popover') === '1') continue;
        if (!isElementVisible(p)) continue;

        var slider = null;
        for (var s = 0; s < sliderSelectors.length; s += 1) {
          var matches = p.querySelectorAll(sliderSelectors[s]);
          for (var m = 0; m < matches.length; m += 1) {
            var cand = matches[m];
            // Check visibility on [role="slider"] itself — NEVER on a `display: contents` wrapper (0x0 rect)!
            if (!isSliderVisible(cand, win)) continue;
            if (cand.getAttribute('aria-disabled') === 'true' || cand.hasAttribute('disabled')) continue;
            var min = Number(cand.getAttribute('aria-valuemin'));
            var max = Number(cand.getAttribute('aria-valuemax'));
            if (Number.isFinite(min) && Number.isFinite(max) && max <= min) continue;
            slider = cand;
            break;
          }
          if (slider) break;
        }

        if (!slider) continue;

        var effortRow =
          slider.closest('[data-option-id]') ||
          slider.closest('.flex-1') ||
          slider.parentElement;
        if (!effortRow || !p.contains(effortRow)) continue;

        return { popover: p, effortRow: effortRow, slider: slider };
      }
      return null;
    }

    function sync() {
      if (destroyed) return;
      var found = findOpenEffortPopover();
      if (found) {
        mountEffortSlider(found.popover, found.effortRow, found.slider);
      } else if (activeSliderEl) {
        unmountEffortSlider();
      }
      syncEffortTinting();
    }

    function dispose() {
      if (destroyed) return;
      destroyed = true;
      unmountEffortSlider();
      restoreAllTints();
    }

    sync();

    return {
      sync: sync,
      refreshTheme: function (nextTheme) {
        if (destroyed) return;
        if (nextTheme !== undefined) cachedTheme = nextTheme;
        if (activeSliderEl && cesRootEl) syncActiveSlider(false);
        syncEffortTinting();
      },
      getDebugState: function () {
        return {
          popoverEnhanced: Boolean(activePopoverEl && activePopoverEl.isConnected),
          sliderMounted: Boolean(cesRootEl && cesRootEl.isConnected),
          starCount: starNodes.length,
          theme: cesRootEl?.getAttribute?.('data-theme') || null,
          isMax: activeEffortRowEl?.getAttribute?.('data-ces-max') === 'true',
          valueText: valueEl?.textContent || null,
          tintedCount: tintedEls.size,
        };
      },
      dispose: dispose,
    };
  }

  return Object.freeze({
    EFFORT_RANK: EFFORT_RANK,
    createEffortSliderController: createEffortSliderController,
  });
});
