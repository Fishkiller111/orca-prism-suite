/*
 * Orca Prism Suite — Settings → Appearance Theme & Mascot Switcher
 * Mounts cleanly inside Orca's <section id="appearance" data-settings-section="appearance">
 * using React-safe insertion and click-safe in-place DOM reconciliation.
 * Licensed under GPL-3.0-only (see LICENSE and NOTICE).
 */
(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module && typeof module.exports === 'object') {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.__orcaPrismSettingsThemes = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (G) {
  'use strict';

  var SETTINGS_THEMES_ID = 'orca-prism-settings-themes';
  var DEFAULT_SWATCHES = ['#4285F4', '#9B72CB', '#EA4335', '#FBBC04'];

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
    var htmlLang = doc?.documentElement?.getAttribute?.('lang') || '';
    var navLang = win?.navigator?.language || '';
    if (/^zh/i.test(htmlLang) || /^zh/i.test(navLang)) return true;
    var ctxBtn = doc?.querySelector?.('button[data-native-chat-context-usage]');
    var aria = ctxBtn?.getAttribute?.('aria-label') || '';
    if (/[\u4e00-\u9fff]/.test(aria)) return true;
    return false;
  }

  function getStrings(zh) {
    if (zh) {
      return {
        regionLabel: 'Orca Prism 主题与萌宠',
        title: 'Orca Prism 主题与萌宠',
        desc: '切换全深色配色与输入栏萌宠形象，布局与动效不变，自动同步至 config.json',
        activePrefix: '当前：',
        countSuffix: ' 套',
        activeBadge: '当前',
        userBadge: '自定义',
        gridLabel: '可用主题列表',
        hint: '自定义主题目录：~/Library/Application Support/orca-prism/themes/（支持 L1/L2/L3 与 PNG/SVG 宠物）',
        importIconBtn: '设为 Orca 图标...',
        importIconCopiedPrefix: '已复制路径 ',
        importIconCopiedSuffix: '，在弹窗按 ⌘⇧G 粘贴选择即可',
        importIconApplied: '已导入并应用当前主题 Orca 图标',
        importIconMissing: '当前主题未配置可导出的 PNG 应用图标',
      };
    }
    return {
      regionLabel: 'Orca Prism Themes & Mascots',
      title: 'Orca Prism Themes & Mascots',
      desc: 'Switch dark color themes and composer mascots without changing layout or motion; syncs automatically to config.json',
      activePrefix: 'Active: ',
      countSuffix: ' themes',
      activeBadge: 'Active',
      userBadge: 'Custom',
      gridLabel: 'Available themes',
      hint: 'Custom themes dir: ~/Library/Application Support/orca-prism/themes/ (supports L1/L2/L3 & PNG/SVG mascots)',
      importIconBtn: 'Set as Orca Icon...',
      importIconCopiedPrefix: 'Copied path ',
      importIconCopiedSuffix: ' — press ⌘⇧G in the dialog to paste',
      importIconApplied: 'Custom Orca Dock icon imported and applied',
      importIconMissing: 'Active theme does not define an exportable PNG app icon',
    };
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

  function normalizeSwatches(raw) {
    var list = Array.isArray(raw) && raw.length > 0 ? raw.slice(0, 4) : DEFAULT_SWATCHES.slice();
    while (list.length < 4) {
      list.push(list[list.length - 1] || DEFAULT_SWATCHES[list.length % DEFAULT_SWATCHES.length]);
    }
    return list;
  }

  function computeCatalogSignature(list, zh) {
    var prefix = zh ? 'zh::' : 'en::';
    var parts = [];
    for (var i = 0; i < list.length; i += 1) {
      var item = list[i] || {};
      var sw = normalizeSwatches(item.previewSwatches).join(',');
      var iconSig = item.appIconPreview
        ? String(item.appIconPreview.length) + ':' + item.appIconPreview.slice(-24)
        : '';
      parts.push(
        [
          item.id || '',
          item.name || '',
          item.nameEn || '',
          item.mascotLabel || '',
          item.mascotMode || '',
          item.mascotTier || '',
          item.source || '',
          iconSig,
          item.exportedIconPath || '',
          sw,
        ].join('|')
      );
    }
    return prefix + parts.join('||');
  }

  function createSettingsThemesController(options) {
    var opts = options || {};
    var doc = opts.doc || (typeof document !== 'undefined' ? document : null);
    var win = opts.win || (typeof window !== 'undefined' ? window : G);
    var getThemeCatalog =
      typeof opts.getThemeCatalog === 'function'
        ? opts.getThemeCatalog
        : function () {
            return { activeThemeId: 'obsidian', catalog: [] };
          };
    var onSelectTheme = typeof opts.onSelectTheme === 'function' ? opts.onSelectTheme : null;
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
        getDebugState: function () {
          return { mounted: false, cardCount: 0, activeThemeId: 'obsidian' };
        },
        dispose: function () {},
      };
    }

    var destroyed = false;
    var hostSectionEl = null;
    var cardEl = null;
    var titleEl = null;
    var descEl = null;
    var activePillEl = null;
    var countPillEl = null;
    var gridEl = null;
    var hintEl = null;
    var iconBtnEl = null;
    var feedbackEl = null;
    var gridClickHandler = null;
    var iconBtnClickHandler = null;
    var feedbackTimer = 0;

    var lastCatalogSig = '';
    var lastActiveThemeId = 'obsidian';
    var cardRefsById = Object.create(null);
    var cardCount = 0;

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

    function clearFeedbackTimer() {
      if (feedbackTimer) {
        clearTimeout(feedbackTimer);
        feedbackTimer = 0;
      }
    }

    function setFeedback(text) {
      clearFeedbackTimer();
      if (!feedbackEl) return;
      var msg = String(text || '');
      runGuardedMut(function () {
        setTextIfChanged(feedbackEl, msg);
        setAttrIfChanged(feedbackEl, 'data-visible', msg ? '1' : '0');
      });
      if (msg) {
        feedbackTimer = setTimeout(function () {
          feedbackTimer = 0;
          if (destroyed || !feedbackEl) return;
          runGuardedMut(function () {
            setTextIfChanged(feedbackEl, '');
            setAttrIfChanged(feedbackEl, 'data-visible', '0');
          });
        }, 7000);
        if (feedbackTimer && typeof feedbackTimer.unref === 'function') {
          feedbackTimer.unref();
        }
      }
    }

    function unmountCard(removeFromDom) {
      var wasMounted = Boolean(cardEl);
      clearFeedbackTimer();
      if (gridEl && gridClickHandler) {
        safe(function () {
          gridEl.removeEventListener('click', gridClickHandler);
        });
      }
      if (iconBtnEl && iconBtnClickHandler) {
        safe(function () {
          iconBtnEl.removeEventListener('click', iconBtnClickHandler);
        });
      }
      gridClickHandler = null;
      iconBtnClickHandler = null;
      if (removeFromDom && cardEl) {
        runGuardedMut(function () {
          safe(function () {
            cardEl.remove();
          });
        });
      }
      hostSectionEl = null;
      cardEl = null;
      titleEl = null;
      descEl = null;
      activePillEl = null;
      countPillEl = null;
      gridEl = null;
      hintEl = null;
      iconBtnEl = null;
      feedbackEl = null;
      lastCatalogSig = '';
      cardRefsById = Object.create(null);
      cardCount = 0;
      if (wasMounted) notifyStateChange();
    }

    function buildCardNode(item, isActive, zh, str) {
      var sw = normalizeSwatches(item.previewSwatches);
      var btn = el('button', 'orca-st-card', null, {
        type: 'button',
        'data-theme-id': item.id,
        'data-active': isActive ? '1' : '0',
        'aria-pressed': String(isActive),
      });

      var topRow = el('span', 'orca-st-card-top');
      var preview = el('span', 'orca-st-preview', null, { 'aria-hidden': 'true' });

      var strip = el('span', 'orca-st-strip');
      strip.style.background =
        'linear-gradient(90deg, ' + sw[0] + ' 0%, ' + sw[1] + ' 34%, ' + sw[2] + ' 68%, ' + sw[3] + ' 100%)';

      var dots = el('span', 'orca-st-dots');
      for (var d = 0; d < 4; d += 1) {
        var dot = el('i', 'orca-st-dot');
        dot.style.background = sw[d];
        dots.appendChild(dot);
      }

      preview.appendChild(strip);
      preview.appendChild(dots);

      var statusEl = el('span', 'orca-st-status', null, {
        'aria-hidden': 'true',
        'data-active': isActive ? '1' : '0',
      });
      var statusLbl = el('span', 'orca-st-status-lbl', isActive ? str.activeBadge : '');
      var statusCheck = el('span', 'orca-st-status-check', isActive ? '✓' : '');
      statusEl.appendChild(statusLbl);
      statusEl.appendChild(statusCheck);

      topRow.appendChild(preview);
      topRow.appendChild(statusEl);

      var mainRow = el('span', 'orca-st-card-main');
      if (item.appIconPreview) {
        var iconEl = el('img', 'orca-st-icon', null, {
          alt: '',
          src: item.appIconPreview,
          width: '40',
          height: '40',
          decoding: 'async',
          draggable: 'false',
        });
        mainRow.appendChild(iconEl);
      }

      var infoCol = el('span', 'orca-st-card-info');
      var displayName = zh ? item.name || item.id : item.nameEn || item.name || item.id;
      var nameEl = el('span', 'orca-st-name', displayName);

      var metaRow = el('span', 'orca-st-meta');
      var mascotText = item.mascotLabel || item.mascotMode || 'pixel-rig';
      var mascotEl = el('span', 'orca-st-mascot', mascotText, { title: mascotText });
      var badgesEl = el('span', 'orca-st-badges');
      if (item.mascotTier) {
        badgesEl.appendChild(el('span', 'orca-st-badge', item.mascotTier, { 'data-tier': item.mascotTier }));
      }
      if (item.source === 'user') {
        badgesEl.appendChild(el('span', 'orca-st-badge is-user', str.userBadge));
      }
      metaRow.appendChild(mascotEl);
      metaRow.appendChild(badgesEl);

      infoCol.appendChild(nameEl);
      infoCol.appendChild(metaRow);
      mainRow.appendChild(infoCol);

      btn.appendChild(topRow);
      btn.appendChild(mainRow);

      return {
        id: item.id,
        btn: btn,
        statusEl: statusEl,
        statusLbl: statusLbl,
        statusCheck: statusCheck,
      };
    }

    function findActiveCatalogItem(list, activeId) {
      for (var i = 0; i < list.length; i += 1) {
        if (list[i] && list[i].id === activeId) {
          return list[i];
        }
      }
      return null;
    }

    function updateHeaderAndActiveState(list, activeId, zh, str) {
      lastActiveThemeId = activeId;
      var activeItem = findActiveCatalogItem(list, activeId);
      var activeName = activeItem
        ? zh
          ? activeItem.name || activeItem.id
          : activeItem.nameEn || activeItem.name || activeItem.id
        : activeId;
      var activeIconPath = activeItem && activeItem.exportedIconPath ? activeItem.exportedIconPath : '';

      setAttrIfChanged(cardEl, 'aria-label', str.regionLabel);
      setAttrIfChanged(cardEl, 'data-active-theme', activeId);
      setTextIfChanged(titleEl, str.title);
      setTextIfChanged(descEl, str.desc);
      setTextIfChanged(activePillEl, str.activePrefix + activeName);
      setTextIfChanged(countPillEl, String(list.length) + str.countSuffix);
      setAttrIfChanged(gridEl, 'aria-label', str.gridLabel);
      setTextIfChanged(hintEl, str.hint);
      if (iconBtnEl) {
        setTextIfChanged(iconBtnEl, str.importIconBtn);
        setAttrIfChanged(iconBtnEl, 'data-icon-path', activeIconPath);
        if (activeIconPath) {
          setAttrIfChanged(iconBtnEl, 'title', activeIconPath);
        } else if (iconBtnEl.hasAttribute?.('title')) {
          iconBtnEl.removeAttribute('title');
        }
      }

      // Update every card IN PLACE — zero DOM removal or node recreation!
      for (var key in cardRefsById) {
        var ref = cardRefsById[key];
        if (!ref || !ref.btn) continue;
        var isAct = key === activeId;
        setAttrIfChanged(ref.btn, 'data-active', isAct ? '1' : '0');
        setAttrIfChanged(ref.btn, 'aria-pressed', String(isAct));
        setAttrIfChanged(ref.statusEl, 'data-active', isAct ? '1' : '0');
        setTextIfChanged(ref.statusLbl, isAct ? str.activeBadge : '');
        setTextIfChanged(ref.statusCheck, isAct ? '✓' : '');
      }
    }

    function reconcileContent(fallbackActiveId) {
      if (destroyed || !cardEl || !cardEl.isConnected || !gridEl) return;
      var info = safe(getThemeCatalog) || { activeThemeId: 'obsidian', catalog: [] };
      var list = Array.isArray(info.catalog) ? info.catalog : [];
      var activeId = info.activeThemeId || fallbackActiveId || 'obsidian';
      var zh = isZhLocale(doc, win, hostSectionEl);
      var str = getStrings(zh);
      var nextSig = computeCatalogSignature(list, zh);

      if (nextSig !== lastCatalogSig) {
        lastCatalogSig = nextSig;
        runGuardedMut(function () {
          gridEl.textContent = '';
          cardRefsById = Object.create(null);
          cardCount = 0;
          for (var i = 0; i < list.length; i += 1) {
            var item = list[i];
            if (!item || !item.id) continue;
            var rec = buildCardNode(item, item.id === activeId, zh, str);
            cardRefsById[item.id] = rec;
            cardCount += 1;
            gridEl.appendChild(rec.btn);
          }
          updateHeaderAndActiveState(list, activeId, zh, str);
        });
      } else {
        // Catalog structure unchanged: strictly in-place attribute/text updates ONLY
        runGuardedMut(function () {
          updateHeaderAndActiveState(list, activeId, zh, str);
        });
      }
    }

    function mountIntoSection(section) {
      if (destroyed || !section) return;
      if (cardEl && cardEl.isConnected && hostSectionEl === section && cardEl.parentNode === section) {
        reconcileContent();
        return;
      }

      // Clean up any stale card from a prior Settings mount or duplicate id
      unmountCard(true);
      var stale = doc.getElementById?.(SETTINGS_THEMES_ID);
      if (stale && stale.parentNode) {
        runGuardedMut(function () {
          safe(function () {
            stale.remove();
          });
        });
      }

      var zh = isZhLocale(doc, win, section);
      var str = getStrings(zh);

      runGuardedMut(function () {
        var rootCard = el('div', 'orca-st-section', null, {
          id: SETTINGS_THEMES_ID,
          'data-orca-prism-owned': '1',
          'data-orca-prism-settings-themes': '1',
          role: 'region',
          'aria-label': str.regionLabel,
        });

        var head = el('div', 'orca-st-head');
        var headCopy = el('div', 'orca-st-head-copy');
        var title = el('h3', 'orca-st-title', str.title);
        var desc = el('p', 'orca-st-desc', str.desc);
        headCopy.appendChild(title);
        headCopy.appendChild(desc);

        var headPills = el('div', 'orca-st-head-pills');
        var activePill = el('span', 'orca-st-active-pill', '');
        var countPill = el('span', 'orca-st-count-pill', '');
        headPills.appendChild(activePill);
        headPills.appendChild(countPill);

        head.appendChild(headCopy);
        head.appendChild(headPills);

        var grid = el('div', 'orca-st-grid', null, {
          role: 'group',
          'aria-label': str.gridLabel,
        });

        var footer = el('div', 'orca-st-footer');
        var footerRow = el('div', 'orca-st-footer-row');
        var hint = el('div', 'orca-st-hint', str.hint);
        var iconBtn = el('button', 'orca-st-icon-btn', str.importIconBtn, {
          type: 'button',
          'data-icon-path': '',
        });
        var feedback = el('div', 'orca-st-icon-feedback', '', {
          role: 'status',
          'aria-live': 'polite',
          'data-visible': '0',
        });

        footerRow.appendChild(hint);
        footerRow.appendChild(iconBtn);
        footer.appendChild(footerRow);
        footer.appendChild(feedback);

        rootCard.appendChild(head);
        rootCard.appendChild(grid);
        rootCard.appendChild(footer);

        // Single event-delegated click handler on .orca-st-grid
        gridClickHandler = function (ev) {
          if (destroyed) return;
          var target = ev && ev.target;
          var btn =
            target && typeof target.closest === 'function'
              ? target.closest('button.orca-st-card[data-theme-id]')
              : null;
          if (!btn || !grid.contains(btn)) return;
          ev.preventDefault?.();
          ev.stopPropagation?.();
          var themeId = btn.getAttribute('data-theme-id');
          if (!themeId) return;
          if (onSelectTheme) {
            safe(function () {
              onSelectTheme(themeId);
            });
          }
          reconcileContent(themeId);
          notifyStateChange();
        };
        grid.addEventListener('click', gridClickHandler);

        iconBtnClickHandler = function (ev) {
          if (destroyed) return;
          ev.preventDefault?.();
          ev.stopPropagation?.();
          var zhNow = isZhLocale(doc, win, hostSectionEl);
          var strNow = getStrings(zhNow);
          var info = safe(getThemeCatalog) || { activeThemeId: lastActiveThemeId, catalog: [] };
          var list = Array.isArray(info.catalog) ? info.catalog : [];
          var actId = info.activeThemeId || lastActiveThemeId || 'obsidian';
          var actItem = findActiveCatalogItem(list, actId);
          var iconPath =
            (actItem && actItem.exportedIconPath) || iconBtn.getAttribute?.('data-icon-path') || '';

          if (!iconPath) {
            setFeedback(strNow.importIconMissing);
            return;
          }

          setFeedback(strNow.importIconCopiedPrefix + iconPath + strNow.importIconCopiedSuffix);

          Promise.resolve()
            .then(function () {
              var writeText = win && win.navigator && win.navigator.clipboard && win.navigator.clipboard.writeText;
              if (typeof writeText === 'function') {
                return Promise.resolve(writeText.call(win.navigator.clipboard, iconPath)).catch(function () {});
              }
            })
            .then(function () {
              var importCustom = win && win.api && win.api.appIcon && win.api.appIcon.importCustom;
              if (typeof importCustom !== 'function') return null;
              return importCustom();
            })
            .then(function (res) {
              if (!res || !res.ok || destroyed) return null;
              var settingsSet = win && win.api && win.api.settings && win.api.settings.set;
              if (typeof settingsSet === 'function') {
                return Promise.resolve(settingsSet({ appIcon: 'custom' })).then(function () {
                  if (!destroyed) setFeedback(strNow.importIconApplied);
                });
              }
              if (!destroyed) setFeedback(strNow.importIconApplied);
              return null;
            })
            .catch(function () {});
        };
        iconBtn.addEventListener('click', iconBtnClickHandler);

        // React-safe mount right after section's first child (section header)
        var refNode = section.children && section.children.length > 1 ? section.children[1] : null;
        section.insertBefore(rootCard, refNode);

        hostSectionEl = section;
        cardEl = rootCard;
        titleEl = title;
        descEl = desc;
        activePillEl = activePill;
        countPillEl = countPill;
        gridEl = grid;
        hintEl = hint;
        iconBtnEl = iconBtn;
        feedbackEl = feedback;
      });

      reconcileContent();
      notifyStateChange();
    }

    function sync() {
      if (destroyed) return;
      var section = findAppearanceSection(doc);
      if (!section) {
        if (cardEl || hostSectionEl) {
          unmountCard(true);
        }
        return;
      }
      mountIntoSection(section);
    }

    function refreshTheme() {
      if (destroyed) return;
      var section = findAppearanceSection(doc);
      if (!section) {
        if (cardEl || hostSectionEl) {
          unmountCard(true);
        }
        return;
      }
      if (!cardEl || !cardEl.isConnected || hostSectionEl !== section || cardEl.parentNode !== section) {
        mountIntoSection(section);
      } else {
        reconcileContent();
        notifyStateChange();
      }
    }

    function getDebugState() {
      var info = safe(getThemeCatalog) || { activeThemeId: lastActiveThemeId, catalog: [] };
      var mounted = Boolean(cardEl && cardEl.isConnected);
      return {
        mounted: mounted,
        cardCount: mounted ? cardCount : 0,
        activeThemeId: info.activeThemeId || lastActiveThemeId || 'obsidian',
      };
    }

    function dispose() {
      if (destroyed) return;
      destroyed = true;
      unmountCard(true);
    }

    sync();

    return {
      sync: sync,
      refreshTheme: refreshTheme,
      getDebugState: getDebugState,
      dispose: dispose,
    };
  }

  return Object.freeze({
    SETTINGS_THEMES_ID: SETTINGS_THEMES_ID,
    findAppearanceSection: findAppearanceSection,
    createSettingsThemesController: createSettingsThemesController,
  });
});
