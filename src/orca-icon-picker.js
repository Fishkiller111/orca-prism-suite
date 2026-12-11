/*
 * Orca Prism Suite — Direct In-Card App Icon Picker (Settings → Appearance)
 * Mounts React-safely inside Orca's native AppIconSelector card for zero-dialog
 * one-click theme logo switching, auto-sync toggle, and native control tracking.
 * Licensed under GPL-3.0-only (see LICENSE and NOTICE).
 */
(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module && typeof module.exports === 'object') {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.__orcaPrismIconPicker = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (G) {
  'use strict';

  var ICON_PICKER_ID = 'orca-prism-icon-picker';

  function safe(fn) {
    try {
      return fn();
    } catch {
      return undefined;
    }
  }

  function findAppearanceSection(doc) {
    if (!doc || typeof doc.querySelector !== 'function') return null;
    return (
      doc.querySelector('section[data-settings-section="appearance"]') ||
      doc.querySelector('#appearance[data-settings-section]') ||
      null
    );
  }

  function isZhLocale(doc, win, section) {
    var headerText = section?.children?.[0]?.textContent || '';
    if (/[\u4e00-\u9fff]/.test(headerText)) return true;
    var secText = section?.textContent || '';
    if (/替换自定义图标|移除自定义图标|上一个图标|下一个图标|应用图标/.test(secText)) return true;
    var htmlLang = doc?.documentElement?.getAttribute?.('lang') || '';
    var navLang = win?.navigator?.language || '';
    if (/^zh/i.test(htmlLang) || /^zh/i.test(navLang)) return true;
    var ctxBtn = doc?.querySelector?.('button[data-native-chat-context-usage]');
    var aria = ctxBtn?.getAttribute?.('aria-label') || '';
    if (/[\u4e00-\u9fff]/.test(aria)) return true;
    return false;
  }

  function setTextIfChanged(node, text) {
    if (!node) return;
    var next = String(text ?? '');
    if (node.textContent !== next) {
      node.textContent = next;
    }
  }

  function setAttrIfChanged(node, key, val) {
    if (!node || typeof node.setAttribute !== 'function') return;
    var next = String(val);
    if (node.getAttribute?.(key) !== next) {
      node.setAttribute(key, next);
    }
  }

  function hasClass(el, cls) {
    if (!el) return false;
    if (el.classList && typeof el.classList.contains === 'function') {
      if (el.classList.contains(cls)) return true;
    }
    var cn = String(el.className || '');
    return (' ' + cn + ' ').indexOf(' ' + cls + ' ') >= 0;
  }

  function matchesNativeSelectorBox(box, previewImg) {
    if (!box || !previewImg) return false;
    var btns = box.querySelectorAll ? Array.from(box.querySelectorAll('button')) : [];
    var hasNavBtn = false;
    var hasCustomBtn = false;
    for (var i = 0; i < btns.length; i += 1) {
      var b = btns[i];
      if (!b || b.closest?.('[data-orca-prism-owned="1"]')) continue;
      var aria = String(b.getAttribute?.('aria-label') || '');
      var txt = String(b.textContent || '').trim();
      if (/previous\s*icon|next\s*icon|上一个图标|下一个图标/i.test(aria)) {
        hasNavBtn = true;
      }
      if (/replace\s*custom\s*icon|remove\s*custom\s*icon|custom|替换自定义图标|移除自定义图标|自定义/i.test(txt)) {
        hasCustomBtn = true;
      }
    }
    if (hasNavBtn && hasCustomBtn) return true;
    if (hasNavBtn || hasCustomBtn) return true;
    return hasClass(box, 'flex-col') && hasClass(box, 'items-center');
  }

  function findNativeAppIconSelector(section) {
    if (!section || typeof section.querySelectorAll !== 'function') return null;
    var imgs = Array.from(section.querySelectorAll('img'));
    for (var i = 0; i < imgs.length; i += 1) {
      var img = imgs[i];
      if (!img || img.closest?.('[data-orca-prism-owned="1"]')) continue;
      var isPreviewImg =
        (hasClass(img, 'size-24') && hasClass(img, 'rounded-2xl')) ||
        /selected\s*app\s*icon|选中的应用图标/i.test(String(img.getAttribute?.('alt') || ''));
      if (!isPreviewImg) continue;

      var selectorBox = null;
      var cur = img.parentElement;
      for (var depth = 0; depth < 5 && cur && cur !== section; depth += 1) {
        if (hasClass(cur, 'flex-col') && hasClass(cur, 'items-center') && matchesNativeSelectorBox(cur, img)) {
          selectorBox = cur;
          break;
        }
        cur = cur.parentElement;
      }
      if (!selectorBox) {
        cur = img.parentElement;
        for (var d2 = 0; d2 < 4 && cur && cur !== section; d2 += 1) {
          if (matchesNativeSelectorBox(cur, img) && cur.querySelectorAll('button').length >= 2) {
            selectorBox = cur;
            break;
          }
          cur = cur.parentElement;
        }
      }
      if (!selectorBox) continue;

      var parent = selectorBox.parentElement;
      var outerCard = parent && parent !== section ? parent : section;
      return {
        section: section,
        outerCard: outerCard,
        selectorBox: selectorBox,
        previewImg: img,
      };
    }
    return null;
  }

  function getStrings(zh) {
    if (zh) {
      return {
        regionLabel: 'Orca Prism 主题图标选择器',
        title: 'Orca Prism 主题图标',
        autoLabel: '跟随主题自动切换',
        autoTitle: '切换 Orca Prism 主题时自动同步 Orca 应用与 Dock 图标',
        gridLabel: '可选 Orca 主题图标',
        idleHint: '点击即刻应用 · 免文件弹窗',
        busyText: '正在应用图标…',
        appliedPrefix: '已应用 · ',
        errorPrefix: '应用失败：',
      };
    }
    return {
      regionLabel: 'Orca Prism Theme Logos',
      title: 'Orca Prism Theme Logos',
      autoLabel: 'Auto-sync with theme',
      autoTitle: 'Automatically update Orca app & Dock icon when switching Prism themes',
      gridLabel: 'Available Orca theme logos',
      idleHint: '1-click apply · Zero dialog',
      busyText: 'Applying icon…',
      appliedPrefix: 'Applied · ',
      errorPrefix: 'Apply failed: ',
    };
  }

  function computePickerSignature(list, zh) {
    var prefix = zh ? 'zh::' : 'en::';
    var parts = [];
    for (var i = 0; i < list.length; i += 1) {
      var item = list[i] || {};
      var iconSig = item.appIconPreview
        ? String(item.appIconPreview.length) + ':' + item.appIconPreview.slice(-24)
        : '';
      parts.push(
        [
          item.id || '',
          item.name || '',
          item.nameEn || '',
          item.source || '',
          iconSig,
          item.exportedIconPath || '',
        ].join('|')
      );
    }
    return prefix + parts.join('||');
  }

  function createIconPickerController(options) {
    var opts = options || {};
    var doc = opts.doc || (typeof document !== 'undefined' ? document : null);
    var win = opts.win || (typeof window !== 'undefined' ? window : G);
    var getThemeCatalog =
      typeof opts.getThemeCatalog === 'function'
        ? opts.getThemeCatalog
        : function () {
            return { activeThemeId: 'obsidian', catalog: [] };
          };
    var getIconState =
      typeof opts.getIconState === 'function'
        ? opts.getIconState
        : function () {
            return { activeIconThemeId: null, autoSyncOrcaIcon: true, customIconExists: false, busy: false, error: null };
          };
    var onSelectIcon = typeof opts.onSelectIcon === 'function' ? opts.onSelectIcon : null;
    var onToggleAutoSync = typeof opts.onToggleAutoSync === 'function' ? opts.onToggleAutoSync : null;
    var onNativeAppIconChanged =
      typeof opts.onNativeAppIconChanged === 'function' ? opts.onNativeAppIconChanged : null;
    var onStateChange = typeof opts.onStateChange === 'function' ? opts.onStateChange : null;
    var runGuardedMut =
      typeof opts.runGuardedMut === 'function'
        ? opts.runGuardedMut
        : function (fn) {
            return fn();
          };

    if (!doc) {
      return {
        sync: function () {},
        refreshTheme: function () {},
        refreshIconState: function () {},
        applyPreviewOverride: function () {},
        clearPreviewOverride: function () {},
        isNativeCustomActive: function () {
          return false;
        },
        getDebugState: function () {
          return { mounted: false, tileCount: 0, activeIconThemeId: null };
        },
        dispose: function () {},
      };
    }

    var destroyed = false;
    var hostSectionEl = null;
    var outerCardEl = null;
    var selectorBoxEl = null;
    var previewImgEl = null;
    var pickerEl = null;
    var titleEl = null;
    var statusEl = null;
    var autoBtnEl = null;
    var gridEl = null;

    var gridClickHandler = null;
    var autoClickHandler = null;
    var selectorClickHandler = null;
    var settingsUnsub = null;

    var lastPickerSig = '';
    var tileRefsById = Object.create(null);
    var tileCount = 0;

    // Tracks native Orca appIcon setting ('classic' | 'watercolor' | 'blue' | 'custom' | null)
    var nativeAppIcon = null;
    var overriddenImgEl = null;
    var origPreviewSrc = null;
    var overriddenPreviewSrc = null;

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

    function notifyStateChange() {
      if (onStateChange && !destroyed) {
        safe(onStateChange);
      }
    }

    function clearPreviewOverride() {
      var img = overriddenImgEl || previewImgEl;
      if (img) {
        runGuardedMut(function () {
          if (img.getAttribute?.('data-orca-prism-icon-preview-override') === '1') {
            var curSrc = img.getAttribute?.('src') || '';
            if (overriddenPreviewSrc && curSrc === overriddenPreviewSrc && origPreviewSrc !== null) {
              if (origPreviewSrc) {
                img.setAttribute('src', origPreviewSrc);
              } else {
                img.removeAttribute('src');
              }
            }
            img.removeAttribute('data-orca-prism-icon-preview-override');
          }
          if (img.hasAttribute?.('data-orca-prism-icon-orig-src')) {
            img.removeAttribute('data-orca-prism-icon-orig-src');
          }
        });
      }
      overriddenImgEl = null;
      origPreviewSrc = null;
      overriddenPreviewSrc = null;
    }

    function applyPreviewOverride(dataUrl) {
      if (destroyed || !dataUrl || typeof dataUrl !== 'string') return false;
      var img = previewImgEl;
      if (!img || !img.isConnected) {
        var found = findNativeAppIconSelector(findAppearanceSection(doc));
        if (found && found.previewImg) {
          img = found.previewImg;
          previewImgEl = img;
        }
      }
      if (!img || !img.isConnected) return false;
      runGuardedMut(function () {
        if (img.getAttribute?.('data-orca-prism-icon-preview-override') !== '1') {
          origPreviewSrc = img.getAttribute?.('src') || '';
          img.setAttribute('data-orca-prism-icon-orig-src', origPreviewSrc);
          img.setAttribute('data-orca-prism-icon-preview-override', '1');
        }
        overriddenImgEl = img;
        overriddenPreviewSrc = dataUrl;
        img.setAttribute('src', dataUrl);
      });
      nativeAppIcon = 'custom';
      return true;
    }

    function isNativeCustomActive() {
      if (nativeAppIcon === 'custom') return true;
      if (nativeAppIcon && nativeAppIcon !== 'custom') return false;
      if (!selectorBoxEl) return false;
      var btns = selectorBoxEl.querySelectorAll ? Array.from(selectorBoxEl.querySelectorAll('button')) : [];
      for (var i = 0; i < btns.length; i += 1) {
        var txt = String(btns[i]?.textContent || '').trim();
        if (/remove\s*custom\s*icon|移除自定义图标/i.test(txt)) return true;
      }
      return false;
    }

    function pollNativeSettingsAppIcon() {
      var getSettings = win && win.api && win.api.settings && win.api.settings.get;
      if (typeof getSettings !== 'function') return;
      Promise.resolve(getSettings())
        .then(function (settings) {
          if (destroyed || !settings || typeof settings.appIcon !== 'string') return;
          if (settings.appIcon !== nativeAppIcon) {
            nativeAppIcon = settings.appIcon;
            if (nativeAppIcon !== 'custom') {
              clearPreviewOverride();
            }
            if (onNativeAppIconChanged) {
              safe(function () {
                onNativeAppIconChanged(nativeAppIcon);
              });
            }
            reconcileContent();
            notifyStateChange();
          }
        })
        .catch(function () {});
    }

    function unmountPicker(removeFromDom) {
      var wasMounted = Boolean(pickerEl);
      clearPreviewOverride();
      if (gridEl && gridClickHandler) {
        safe(function () {
          gridEl.removeEventListener('click', gridClickHandler);
        });
      }
      if (autoBtnEl && autoClickHandler) {
        safe(function () {
          autoBtnEl.removeEventListener('click', autoClickHandler);
        });
      }
      if (selectorBoxEl && selectorClickHandler) {
        safe(function () {
          selectorBoxEl.removeEventListener('click', selectorClickHandler);
        });
      }
      if (settingsUnsub) {
        safe(settingsUnsub);
        settingsUnsub = null;
      }
      gridClickHandler = null;
      autoClickHandler = null;
      selectorClickHandler = null;

      if (removeFromDom && pickerEl) {
        runGuardedMut(function () {
          safe(function () {
            pickerEl.remove();
          });
        });
      }

      hostSectionEl = null;
      outerCardEl = null;
      selectorBoxEl = null;
      previewImgEl = null;
      pickerEl = null;
      titleEl = null;
      statusEl = null;
      autoBtnEl = null;
      gridEl = null;
      lastPickerSig = '';
      tileRefsById = Object.create(null);
      tileCount = 0;
      if (wasMounted) notifyStateChange();
    }

    function filterIconItems(catalog) {
      var out = [];
      for (var i = 0; i < catalog.length; i += 1) {
        var item = catalog[i];
        if (!item || !item.id) continue;
        if (item.appIconPreview || item.exportedIconPath) {
          out.push(item);
        }
      }
      return out;
    }

    function buildTileNode(item, isActive, zh) {
      var displayName = zh ? item.name || item.id : item.nameEn || item.name || item.id;
      var btn = el('button', 'orca-ip-tile', null, {
        type: 'button',
        'data-orca-prism-icon-tile': '1',
        'data-theme-id': item.id,
        'data-active': isActive ? '1' : '0',
        'aria-pressed': String(isActive),
        title: displayName,
      });

      var thumbWrap = el('span', 'orca-ip-thumb-wrap');
      if (item.appIconPreview) {
        var thumb = el('img', 'orca-ip-thumb', null, {
          alt: '',
          src: item.appIconPreview,
          width: '44',
          height: '44',
          decoding: 'async',
          draggable: 'false',
        });
        thumbWrap.appendChild(thumb);
      } else {
        var sw = Array.isArray(item.previewSwatches) && item.previewSwatches.length >= 2
          ? item.previewSwatches
          : ['#4285F4', '#9B72CB'];
        var fallback = el('span', 'orca-ip-thumb-fallback', null, { 'aria-hidden': 'true' });
        fallback.style.background = 'linear-gradient(135deg, ' + sw[0] + ' 0%, ' + sw[1] + ' 100%)';
        thumbWrap.appendChild(fallback);
      }

      var check = el('span', 'orca-ip-check', '✓', { 'aria-hidden': 'true' });
      thumbWrap.appendChild(check);

      var label = el('span', 'orca-ip-label', displayName);

      btn.appendChild(thumbWrap);
      btn.appendChild(label);

      return {
        id: item.id,
        btn: btn,
        labelEl: label,
        item: item,
      };
    }

    function resolveEffectiveActiveIconId(iconState) {
      if (!iconState || !iconState.activeIconThemeId) return null;
      if (nativeAppIcon && nativeAppIcon !== 'custom') return null;
      if (iconState.customIconExists === false && nativeAppIcon !== 'custom') return null;
      return iconState.activeIconThemeId;
    }

    function updateInPlace(list, zh, str, overrideIconState) {
      var st = overrideIconState || safe(getIconState) || {};
      var effectiveActiveId = resolveEffectiveActiveIconId(st);
      var autoOn = st.autoSyncOrcaIcon !== false;
      var busy = Boolean(st.busy);
      var errMsg = typeof st.error === 'string' && st.error ? st.error : '';

      var activeItem = null;
      for (var i = 0; i < list.length; i += 1) {
        if (list[i] && list[i].id === effectiveActiveId) {
          activeItem = list[i];
          break;
        }
      }

      setAttrIfChanged(pickerEl, 'aria-label', str.regionLabel);
      setAttrIfChanged(pickerEl, 'data-busy', busy ? '1' : '0');
      setTextIfChanged(titleEl, str.title);

      if (statusEl) {
        var statusMode = 'idle';
        var statusText = str.idleHint;
        if (busy) {
          statusMode = 'busy';
          statusText = str.busyText;
        } else if (errMsg) {
          statusMode = 'error';
          statusText = str.errorPrefix + errMsg;
        } else if (effectiveActiveId && activeItem) {
          statusMode = 'applied';
          var actName = zh ? activeItem.name || activeItem.id : activeItem.nameEn || activeItem.name || activeItem.id;
          statusText = str.appliedPrefix + actName;
        }
        setAttrIfChanged(statusEl, 'data-status', statusMode);
        setTextIfChanged(statusEl, statusText);
      }

      if (autoBtnEl) {
        var flag = autoOn ? '1' : '0';
        setAttrIfChanged(autoBtnEl, 'aria-checked', autoOn ? 'true' : 'false');
        setAttrIfChanged(autoBtnEl, 'data-active', flag);
        setAttrIfChanged(autoBtnEl, 'data-enabled', flag);
        setAttrIfChanged(autoBtnEl, 'title', str.autoTitle);
        var lbl = autoBtnEl.querySelector?.('.orca-ip-auto-lbl');
        if (lbl) setTextIfChanged(lbl, str.autoLabel);
      }

      setAttrIfChanged(gridEl, 'aria-label', str.gridLabel);

      for (var id in tileRefsById) {
        var ref = tileRefsById[id];
        if (!ref || !ref.btn) continue;
        var isAct = Boolean(effectiveActiveId && id === effectiveActiveId);
        setAttrIfChanged(ref.btn, 'data-active', isAct ? '1' : '0');
        setAttrIfChanged(ref.btn, 'aria-pressed', String(isAct));
      }
    }

    function reconcileContent(overrideIconState) {
      if (destroyed || !pickerEl || !pickerEl.isConnected || !gridEl) return;
      var info = safe(getThemeCatalog) || { activeThemeId: 'obsidian', catalog: [] };
      var rawCatalog = Array.isArray(info.catalog) ? info.catalog : [];
      var list = filterIconItems(rawCatalog);
      var zh = isZhLocale(doc, win, hostSectionEl);
      var str = getStrings(zh);
      var nextSig = computePickerSignature(list, zh);

      if (nextSig !== lastPickerSig) {
        lastPickerSig = nextSig;
        var st = overrideIconState || safe(getIconState) || {};
        var effectiveActiveId = resolveEffectiveActiveIconId(st);
        runGuardedMut(function () {
          gridEl.textContent = '';
          tileRefsById = Object.create(null);
          tileCount = 0;
          for (var i = 0; i < list.length; i += 1) {
            var item = list[i];
            var rec = buildTileNode(item, Boolean(effectiveActiveId && item.id === effectiveActiveId), zh);
            tileRefsById[item.id] = rec;
            tileCount += 1;
            gridEl.appendChild(rec.btn);
          }
          updateInPlace(list, zh, str, st);
        });
      } else {
        runGuardedMut(function () {
          updateInPlace(list, zh, str, overrideIconState);
        });
      }
    }

    function mountIntoTarget(target) {
      if (destroyed || !target) return;
      if (
        pickerEl &&
        pickerEl.isConnected &&
        hostSectionEl === target.section &&
        outerCardEl === target.outerCard &&
        selectorBoxEl === target.selectorBox
      ) {
        previewImgEl = target.previewImg;
        reconcileContent();
        return;
      }

      unmountPicker(true);
      var stale = doc.getElementById?.(ICON_PICKER_ID);
      if (stale && stale.parentNode) {
        runGuardedMut(function () {
          safe(function () {
            stale.remove();
          });
        });
      }

      var zh = isZhLocale(doc, win, target.section);
      var str = getStrings(zh);

      runGuardedMut(function () {
        var rootEl = el('div', 'orca-ip-root', null, {
          id: ICON_PICKER_ID,
          'data-orca-prism-owned': '1',
          'data-orca-prism-icon-picker': '1',
          role: 'region',
          'aria-label': str.regionLabel,
        });

        var head = el('div', 'orca-ip-head');
        var headLeft = el('div', 'orca-ip-head-left');
        var title = el('span', 'orca-ip-title', str.title);
        var status = el('span', 'orca-ip-status', str.idleHint, {
          'data-status': 'idle',
          role: 'status',
          'aria-live': 'polite',
        });
        headLeft.appendChild(title);
        headLeft.appendChild(status);

        var autoBtn = el('button', 'orca-ip-auto', null, {
          type: 'button',
          role: 'switch',
          'aria-checked': 'true',
          'data-active': '1',
          'data-enabled': '1',
          'data-orca-prism-icon-auto': '1',
          title: str.autoTitle,
        });
        autoBtn.appendChild(el('span', 'orca-ip-auto-dot', null, { 'aria-hidden': 'true' }));
        autoBtn.appendChild(el('span', 'orca-ip-auto-lbl', str.autoLabel));

        head.appendChild(headLeft);
        head.appendChild(autoBtn);

        var grid = el('div', 'orca-ip-grid', null, {
          role: 'group',
          'aria-label': str.gridLabel,
        });

        rootEl.appendChild(head);
        rootEl.appendChild(grid);

        gridClickHandler = function (ev) {
          if (destroyed) return;
          var t = ev && ev.target;
          var btn =
            t && typeof t.closest === 'function'
              ? t.closest('button.orca-ip-tile[data-theme-id]')
              : null;
          if (!btn || !grid.contains(btn)) return;
          ev.preventDefault?.();
          ev.stopPropagation?.();
          var themeId = btn.getAttribute('data-theme-id');
          if (!themeId) return;
          if (onSelectIcon) {
            safe(function () {
              onSelectIcon(themeId);
            });
          }
          notifyStateChange();
        };
        grid.addEventListener('click', gridClickHandler);

        autoClickHandler = function (ev) {
          if (destroyed) return;
          ev.preventDefault?.();
          ev.stopPropagation?.();
          var cur = safe(getIconState) || {};
          var nextEnabled = !(cur.autoSyncOrcaIcon !== false);
          if (onToggleAutoSync) {
            safe(function () {
              onToggleAutoSync(nextEnabled);
            });
          }
          refreshIconState({ ...cur, autoSyncOrcaIcon: nextEnabled });
          notifyStateChange();
        };
        autoBtn.addEventListener('click', autoClickHandler);

        selectorClickHandler = function (ev) {
          if (destroyed) return;
          var t = ev && ev.target;
          var btn = t && typeof t.closest === 'function' ? t.closest('button') : null;
          if (!btn || !target.selectorBox.contains(btn)) return;
          var aria = String(btn.getAttribute?.('aria-label') || '');
          var txt = String(btn.textContent || '').trim();
          var isRemove = /remove\s*custom\s*icon|移除自定义图标/i.test(txt);
          var isStep =
            /previous\s*icon|next\s*icon|上一个图标|下一个图标/i.test(aria) ||
            (target.previewImg &&
              (btn.nextElementSibling === target.previewImg || btn.previousElementSibling === target.previewImg));
          if (!isRemove && !isStep) return;

          clearPreviewOverride();
          if (isRemove) {
            nativeAppIcon = 'classic';
            if (onNativeAppIconChanged) {
              safe(function () {
                onNativeAppIconChanged('classic', { removedCustom: true });
              });
            }
            reconcileContent({ ...(safe(getIconState) || {}), activeIconThemeId: null, customIconExists: false });
            notifyStateChange();
          } else {
            // Defer slightly so Orca's click handler persists the new appIcon before we read settings.get()
            var hasGet = typeof (win && win.api && win.api.settings && win.api.settings.get) === 'function';
            if (!hasGet) {
              nativeAppIcon = 'classic';
              if (onNativeAppIconChanged) {
                safe(function () {
                  onNativeAppIconChanged('classic', { stepped: true });
                });
              }
              reconcileContent();
              notifyStateChange();
            } else {
              setTimeout(function () {
                if (!destroyed) pollNativeSettingsAppIcon();
              }, 20);
            }
          }
        };
        target.selectorBox.addEventListener('click', selectorClickHandler);

        var onChangedFn = win && win.api && win.api.settings && win.api.settings.onChanged;
        if (typeof onChangedFn === 'function') {
          var unsub = safe(function () {
            return onChangedFn(function (nextSettings) {
              if (destroyed || !nextSettings || typeof nextSettings.appIcon !== 'string') return;
              nativeAppIcon = nextSettings.appIcon;
              if (nativeAppIcon !== 'custom') {
                clearPreviewOverride();
              }
              if (onNativeAppIconChanged) {
                safe(function () {
                  onNativeAppIconChanged(nativeAppIcon);
                });
              }
              reconcileContent();
              notifyStateChange();
            });
          });
          if (typeof unsub === 'function') {
            settingsUnsub = unsub;
          }
        }

        // React-safe mount right after native .flex.flex-col.items-center.gap-3 inside the outer card
        var insertRef = target.selectorBox.nextSibling || null;
        target.outerCard.insertBefore(rootEl, insertRef);

        hostSectionEl = target.section;
        outerCardEl = target.outerCard;
        selectorBoxEl = target.selectorBox;
        previewImgEl = target.previewImg;
        pickerEl = rootEl;
        titleEl = title;
        statusEl = status;
        autoBtnEl = autoBtn;
        gridEl = grid;
      });

      reconcileContent();
      pollNativeSettingsAppIcon();
      notifyStateChange();
    }

    function sync() {
      if (destroyed) return;
      var section = findAppearanceSection(doc);
      var target = section ? findNativeAppIconSelector(section) : null;
      if (!target) {
        if (pickerEl || hostSectionEl) {
          unmountPicker(true);
        }
        return;
      }
      mountIntoTarget(target);
    }

    function refreshTheme() {
      if (destroyed) return;
      sync();
    }

    function refreshIconState(overrideState) {
      if (destroyed) return;
      if (overrideState && overrideState.orcaAppIcon) {
        nativeAppIcon = overrideState.orcaAppIcon;
      }
      if (!pickerEl || !pickerEl.isConnected) {
        sync();
        return;
      }
      reconcileContent(overrideState);
    }

    function getDebugState() {
      var st = safe(getIconState) || {};
      var mounted = Boolean(pickerEl && pickerEl.isConnected);
      return {
        mounted: mounted,
        tileCount: mounted ? tileCount : 0,
        activeIconThemeId: resolveEffectiveActiveIconId(st),
        autoSyncOrcaIcon: st.autoSyncOrcaIcon !== false,
        nativeAppIcon: nativeAppIcon,
        previewOverridden: Boolean(overriddenImgEl && overriddenImgEl.getAttribute?.('data-orca-prism-icon-preview-override') === '1'),
      };
    }

    function dispose() {
      if (destroyed) return;
      destroyed = true;
      unmountPicker(true);
    }

    sync();

    return {
      sync: sync,
      refreshTheme: refreshTheme,
      refreshIconState: refreshIconState,
      applyPreviewOverride: applyPreviewOverride,
      clearPreviewOverride: clearPreviewOverride,
      isNativeCustomActive: isNativeCustomActive,
      getDebugState: getDebugState,
      dispose: dispose,
    };
  }

  return Object.freeze({
    ICON_PICKER_ID: ICON_PICKER_ID,
    findAppearanceSection: findAppearanceSection,
    findNativeAppIconSelector: findNativeAppIconSelector,
    createIconPickerController: createIconPickerController,
  });
});
