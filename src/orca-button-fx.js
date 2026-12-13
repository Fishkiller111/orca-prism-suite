/*
 * Orca Prism Suite — Lightweight Delegated Cursor-Tracking Button Sheen Controller
 * Tracks pointer coordinates on eligible interactive controls via a single passive rAF,
 * stamping data-orca-fx-hover="1" and --orca-mx / --orca-my with zero DOM insertions
 * and zero MutationObserver overhead.
 * Licensed under GPL-3.0-only (see LICENSE and NOTICE).
 */
(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module && typeof module.exports === 'object') {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.__orcaPrismButtonFx = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (G) {
  'use strict';

  var INTERACTIVE_SELECTORS = [
    'button[data-app-rail-item]',
    '[data-worktree-card-surface]',
    '[data-bot-sidebar-chat]',
    '[data-testid="sortable-tab"]',
    'button[data-activity-item-id]',
    '.right-sidebar-header-tab',
    'button[data-variant]',
    'button[data-slot="button"]',
    '.sidebar-toggle',
    '[data-settings-sidebar] button',
    '[data-composer-control] button',
    '[data-slot="dropdown-menu-content"] button:not([role="menuitem"]):not([role="option"])',
    '[data-slot="dropdown-menu-sub-content"] button:not([role="menuitem"]):not([role="option"])',
    '[data-variant="picker"] button:not([role="menuitem"]):not([role="option"])',
    '[data-slot="popover-content"] button:not([role="menuitem"]):not([role="option"])',
    '[role="tab"]',
    '[role="radio"]',
    'button.orca-pb-quota',
    'button.orca-pb-tok',
    'button.orca-st-card',
    'button.orca-st-subtheme-pill',
    'button.orca-st-icon-btn',
    'button.orca-st-update-btn',
    'button.orca-st-update-install-btn',
    'button.orca-st-update-auto',
    'button.orca-st-auto-bridge',
    'button.orca-ip-tile',
    'button.orca-ip-auto',
    '[data-orca-prism-usage-chip]',
    '[data-orca-prism-usage-tab]',
    '[data-orca-prism-usage-toggle]',
    '[data-orca-prism-usage-refresh]',
  ];

  var INTERACTIVE_SELECTOR = INTERACTIVE_SELECTORS.join(', ');

  var UTILITY_EXCLUDED_SELECTOR = [
    '[data-app-rail-hide-handle]',
    '[data-sidebar-section-fold]',
    '[data-native-chat-rail-tick]',
  ].join(', ');

  var ANCESTOR_EXCLUDED_SELECTOR = '[aria-disabled="true"], [data-orca-prism-native-hidden="1"]';

  function isFn(v) {
    return typeof v === 'function';
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function toElement(node) {
    if (!node) return null;
    if (node.nodeType === 3) return node.parentElement || node.parentNode || null;
    if (node.nodeType !== undefined && node.nodeType !== 1) return null;
    return node;
  }

  function isExcludedElement(el, rawEl) {
    if (!el || (el.nodeType !== undefined && el.nodeType !== 1)) return true;
    if (el.disabled === true) return true;
    if (
      el.hasAttribute?.('data-app-rail-hide-handle') ||
      el.hasAttribute?.('data-sidebar-section-fold') ||
      el.hasAttribute?.('data-native-chat-rail-tick') ||
      el.hasAttribute?.('disabled') ||
      el.getAttribute?.('aria-disabled') === 'true' ||
      el.getAttribute?.('data-orca-prism-native-hidden') === '1'
    ) {
      return true;
    }
    if (isFn(el.matches)) {
      try {
        if (el.matches(':disabled')) return true;
      } catch {}
    }
    if (isFn(el.closest)) {
      if (el.closest(ANCESTOR_EXCLUDED_SELECTOR) || el.closest(UTILITY_EXCLUDED_SELECTOR)) {
        return true;
      }
    }
    if (rawEl && rawEl !== el && isFn(rawEl.closest)) {
      var hit = rawEl.closest(UTILITY_EXCLUDED_SELECTOR);
      if (hit && (!isFn(el.contains) || el.contains(hit))) {
        return true;
      }
    }
    return false;
  }

  function resolveInteractiveTarget(rawNode) {
    var rawEl = toElement(rawNode);
    if (!rawEl || !isFn(rawEl.closest)) return null;
    var candidate = rawEl.closest(INTERACTIVE_SELECTOR);
    if (!candidate) return null;
    if (isExcludedElement(candidate, rawEl)) return null;
    return candidate;
  }

  function removeVar(style, name) {
    if (!style) return;
    if (isFn(style.removeProperty)) {
      style.removeProperty(name);
    } else if (style._props && isFn(style._props.delete)) {
      style._props.delete(name);
    }
  }

  function setVar(style, name, val) {
    if (!style) return;
    if (isFn(style.setProperty)) {
      style.setProperty(name, val);
    } else if (style._props && isFn(style._props.set)) {
      style._props.set(name, val);
    }
  }

  function createButtonFxController(options) {
    var opts = options || {};
    var doc = opts.doc || (typeof document !== 'undefined' ? document : null);
    var win = opts.win || (typeof window !== 'undefined' ? window : G);
    var isMotionReduced = isFn(opts.isMotionReduced) ? opts.isMotionReduced : function () { return false; };
    var isDestroyed = isFn(opts.isDestroyed) ? opts.isDestroyed : function () { return false; };
    var runGuardedMut = isFn(opts.runGuardedMut) ? opts.runGuardedMut : function (fn) { return fn(); };

    var disposed = false;
    var activeButtonPalette = opts.buttonPalette && typeof opts.buttonPalette === 'object' ? { ...opts.buttonPalette } : null;
    var hoveredEl = null;
    var rafPending = false;
    var rafId = 0;
    var pendingX = 0;
    var pendingY = 0;
    var lastMx = '';
    var lastMy = '';

    function cancelPendingRaf() {
      if (rafPending && isFn(win?.cancelAnimationFrame)) {
        try {
          win.cancelAnimationFrame(rafId);
        } catch {}
      }
      rafPending = false;
      rafId = 0;
    }

    function clearHovered() {
      cancelPendingRaf();
      if (!hoveredEl) return;
      var el = hoveredEl;
      hoveredEl = null;
      lastMx = '';
      lastMy = '';
      runGuardedMut(function () {
        if (el.getAttribute?.('data-orca-fx-hover') !== null) {
          el.removeAttribute?.('data-orca-fx-hover');
        }
        removeVar(el.style, '--orca-mx');
        removeVar(el.style, '--orca-my');
      });
    }

    function flushCoords() {
      rafPending = false;
      rafId = 0;
      if (disposed || isDestroyed()) {
        clearHovered();
        return;
      }
      if (!hoveredEl || !hoveredEl.isConnected || isMotionReduced()) {
        if (!hoveredEl || !hoveredEl.isConnected) clearHovered();
        return;
      }
      var el = hoveredEl;
      var rect = el.getBoundingClientRect?.();
      if (!rect || !(rect.width > 0) || !(rect.height > 0)) return;
      var xPct = clamp(((pendingX - rect.left) / rect.width) * 100, 0, 100);
      var yPct = clamp(((pendingY - rect.top) / rect.height) * 100, 0, 100);
      var mx = xPct.toFixed(1) + '%';
      var my = yPct.toFixed(1) + '%';
      if (mx !== lastMx || my !== lastMy) {
        lastMx = mx;
        lastMy = my;
        runGuardedMut(function () {
          setVar(el.style, '--orca-mx', mx);
          setVar(el.style, '--orca-my', my);
        });
      }
    }

    function scheduleCoords(clientX, clientY) {
      if (disposed || isDestroyed() || !hoveredEl || isMotionReduced()) return;
      if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return;
      pendingX = clientX;
      pendingY = clientY;
      if (rafPending) return;
      if (isFn(win?.requestAnimationFrame)) {
        rafPending = true;
        rafId = win.requestAnimationFrame(flushCoords);
      }
    }

    function activateTarget(target, clientX, clientY) {
      if (target !== hoveredEl) {
        clearHovered();
        hoveredEl = target;
        runGuardedMut(function () {
          if (target.getAttribute?.('data-orca-fx-hover') !== '1') {
            target.setAttribute?.('data-orca-fx-hover', '1');
          }
        });
      }
      if (!isMotionReduced() && Number.isFinite(clientX) && Number.isFinite(clientY)) {
        scheduleCoords(clientX, clientY);
      }
    }

    function onPointerOver(ev) {
      if (disposed || isDestroyed() || !ev) return;
      var target = resolveInteractiveTarget(ev.target);
      if (!target) {
        if (hoveredEl) clearHovered();
        return;
      }
      activateTarget(target, Number(ev.clientX), Number(ev.clientY));
    }

    function onPointerMove(ev) {
      if (disposed || isDestroyed() || !ev) return;
      var target = resolveInteractiveTarget(ev.target);
      if (!target) {
        if (hoveredEl) clearHovered();
        return;
      }
      if (isMotionReduced()) {
        if (target !== hoveredEl) {
          activateTarget(target, NaN, NaN);
        } else if (hoveredEl && (!hoveredEl.isConnected || isExcludedElement(hoveredEl, toElement(ev.target)))) {
          clearHovered();
        }
        return;
      }
      activateTarget(target, Number(ev.clientX), Number(ev.clientY));
    }

    function onPointerOut(ev) {
      if (disposed || !hoveredEl || !ev) return;
      var rel = ev.relatedTarget;
      if (rel) {
        var nextTarget = resolveInteractiveTarget(rel);
        if (nextTarget === hoveredEl) return;
        if (!nextTarget) {
          clearHovered();
          return;
        }
        // Moving directly into another interactive control; pointerover will activate it cleanly
        clearHovered();
        return;
      }
      clearHovered();
    }

    function onPointerCancel() {
      clearHovered();
    }

    function onWindowBlur() {
      clearHovered();
    }

    function onVisibilityChange() {
      if (doc?.hidden) clearHovered();
    }

    if (doc && isFn(doc.addEventListener)) {
      doc.addEventListener('pointerover', onPointerOver, { passive: true, capture: true });
      doc.addEventListener('pointermove', onPointerMove, { passive: true, capture: true });
      doc.addEventListener('pointerout', onPointerOut, { passive: true, capture: true });
      doc.addEventListener('pointercancel', onPointerCancel, { passive: true, capture: true });
      doc.addEventListener('visibilitychange', onVisibilityChange, { passive: true });
    }
    if (win && isFn(win.addEventListener)) {
      win.addEventListener('blur', onWindowBlur, { passive: true });
    }

    function syncTheme(nextPalette) {
      if (disposed) return;
      activeButtonPalette = nextPalette && typeof nextPalette === 'object' ? { ...nextPalette } : null;
    }

    function getDebugState() {
      return {
        active: !disposed,
        hovered: Boolean(hoveredEl && hoveredEl.isConnected),
      };
    }

    function getPaletteState() {
      return {
        subthemeButtonPaletteActive: Boolean(activeButtonPalette && Object.keys(activeButtonPalette).length > 0),
        buttonPalette: activeButtonPalette ? { ...activeButtonPalette } : null,
      };
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      clearHovered();
      if (doc && isFn(doc.removeEventListener)) {
        doc.removeEventListener('pointerover', onPointerOver, { capture: true });
        doc.removeEventListener('pointermove', onPointerMove, { capture: true });
        doc.removeEventListener('pointerout', onPointerOut, { capture: true });
        doc.removeEventListener('pointercancel', onPointerCancel, { capture: true });
        doc.removeEventListener('visibilitychange', onVisibilityChange);
      }
      if (win && isFn(win.removeEventListener)) {
        win.removeEventListener('blur', onWindowBlur);
      }
      if (doc && isFn(doc.querySelectorAll)) {
        runGuardedMut(function () {
          doc.querySelectorAll('[data-orca-fx-hover]').forEach(function (n) {
            n.removeAttribute?.('data-orca-fx-hover');
            removeVar(n.style, '--orca-mx');
            removeVar(n.style, '--orca-my');
          });
        });
      }
    }

    return {
      syncTheme: syncTheme,
      getDebugState: getDebugState,
      getPaletteState: getPaletteState,
      dispose: dispose,
    };
  }

  return {
    createButtonFxController: createButtonFxController,
    INTERACTIVE_SELECTOR: INTERACTIVE_SELECTOR,
  };
});
