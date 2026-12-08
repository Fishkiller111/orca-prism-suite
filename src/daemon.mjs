import fs from 'node:fs';
import path from 'node:path';
import {
  ensureDefaultConfigFile,
  getAppSupportDir,
  getConfigPath,
  getIconsDir,
  getLockPath,
  getLogPath,
  getOrcaDevToolsPortPath,
  getThemesDir,
  loadConfig,
  redactText,
  saveConfigPatch,
} from './config.mjs';
import { syncExportedThemeIcons, syncWrapperAppIcon } from './app-icon-sync.mjs';
import {
  buildApplyThemeScript,
  buildInjectBundle,
  buildRemoveScript,
  buildStatusScript,
} from './bundle-builder.mjs';
import { loadThemesCatalog, THEME_ID_RE } from './theme-resolver.mjs';
import {
  CdpSession,
  inspectTarget,
  injectIntoTarget,
  listEligibleOrcaPages,
  readDevToolsActivePort,
  removeFromTarget,
} from './cdp-client.mjs';

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === 'EPERM';
  }
}

export function acquireDaemonLock(lockPath = getLockPath()) {
  fs.mkdirSync(path.dirname(lockPath), { recursive: true });
  try {
    const fd = fs.openSync(lockPath, 'wx');
    fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }) + '\n', 'utf8');
    fs.closeSync(fd);
  } catch (err) {
    if (err?.code !== 'EEXIST') throw err;
    try {
      const existing = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
      if (isPidAlive(Number(existing?.pid))) {
        throw new Error(`Orca Prism daemon is already running (PID ${existing.pid})`);
      }
    } catch (parseErr) {
      if (parseErr?.message?.includes('already running')) throw parseErr;
    }
    fs.rmSync(lockPath, { force: true });
    const fd = fs.openSync(lockPath, 'wx');
    fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }) + '\n', 'utf8');
    fs.closeSync(fd);
  }

  return () => {
    try {
      if (fs.existsSync(lockPath)) {
        const cur = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
        if (Number(cur?.pid) === process.pid) {
          fs.rmSync(lockPath, { force: true });
        }
      }
    } catch {
      try {
        fs.rmSync(lockPath, { force: true });
      } catch {}
    }
  };
}

export function createLogger(logPath = getLogPath(), { silent = false } = {}) {
  fs.mkdirSync(path.dirname(logPath), { recursive: true });
  const write = (level, msg) => {
    const line = `[${new Date().toISOString()}] [${level}] ${redactText(msg)}\n`;
    try {
      // Simple size cap (~2MB) to prevent unbounded growth
      if (fs.existsSync(logPath) && fs.statSync(logPath).size > 2 * 1024 * 1024) {
        fs.writeFileSync(logPath, line, 'utf8');
      } else {
        fs.appendFileSync(logPath, line, 'utf8');
      }
    } catch {}
    if (!silent) {
      const stream = level === 'ERROR' ? process.stderr : process.stdout;
      stream.write(line);
    }
  };
  return {
    info: (m) => write('INFO', m),
    warn: (m) => write('WARN', m),
    error: (m) => write('ERROR', m),
  };
}

export function resolveCdpPort({ port, portFile } = {}) {
  if (port && Number.isInteger(Number(port)) && Number(port) > 0) {
    return { port: Number(port), source: 'cli-flag' };
  }
  const info = readDevToolsActivePort(portFile || getOrcaDevToolsPortPath());
  if (!info) return null;
  return { port: info.port, source: info.portFilePath };
}

export async function runInjectOnce(opts = {}) {
  const portInfo = resolveCdpPort(opts);
  if (!portInfo) {
    return { ok: false, reason: 'no-devtools-port', targets: [] };
  }
  const config = opts.config || loadConfig(opts.configPath || getConfigPath());
  const bundle = buildInjectBundle(config, {
    rootDir: opts.rootDir,
    themesDir: opts.themesDir,
    iconsDir: opts.iconsDir,
  });
  const pages = await listEligibleOrcaPages(portInfo.port, opts);
  const results = [];
  for (const page of pages) {
    try {
      const r = await injectIntoTarget(page, bundle.script, {
        persistOnReload: opts.persistOnReload !== false,
      });
      results.push({ ok: true, ...r });
    } catch (err) {
      results.push({
        ok: false,
        targetId: page.id,
        url: redactText(page.url || ''),
        error: redactText(err?.message || String(err)),
      });
    }
  }
  return {
    ok: results.every((r) => r.ok),
    port: portInfo.port,
    buildHash: bundle.hash,
    targets: results,
  };
}

export async function runRemoveOnce(opts = {}) {
  const portInfo = resolveCdpPort(opts);
  if (!portInfo) {
    return { ok: false, reason: 'no-devtools-port', targets: [] };
  }
  const removeScript = buildRemoveScript();
  const pages = await listEligibleOrcaPages(portInfo.port, opts);
  const results = [];
  for (const page of pages) {
    try {
      const r = await removeFromTarget(page, removeScript);
      results.push({ ok: true, ...r });
    } catch (err) {
      results.push({
        ok: false,
        targetId: page.id,
        url: redactText(page.url || ''),
        error: redactText(err?.message || String(err)),
      });
    }
  }
  return {
    ok: results.every((r) => r.ok),
    port: portInfo.port,
    targets: results,
  };
}

export async function runStatusOnce(opts = {}) {
  const portInfo = resolveCdpPort(opts);
  const configPath = opts.configPath || getConfigPath();
  const lockPath = opts.lockPath || getLockPath();
  let daemonPid = null;
  let daemonRunning = false;
  try {
    if (fs.existsSync(lockPath)) {
      const data = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
      daemonPid = Number(data?.pid) || null;
      daemonRunning = isPidAlive(daemonPid);
    }
  } catch {}

  if (!portInfo) {
    return {
      cdpConnected: false,
      port: null,
      daemonRunning,
      daemonPid: daemonRunning ? daemonPid : null,
      configPath,
      targets: [],
    };
  }

  const statusScript = buildStatusScript();
  let pages = [];
  try {
    pages = await listEligibleOrcaPages(portInfo.port, opts);
  } catch (err) {
    return {
      cdpConnected: false,
      port: portInfo.port,
      error: redactText(err?.message || String(err)),
      daemonRunning,
      daemonPid: daemonRunning ? daemonPid : null,
      configPath,
      targets: [],
    };
  }

  const targets = [];
  for (const page of pages) {
    try {
      targets.push(await inspectTarget(page, statusScript));
    } catch (err) {
      targets.push({
        targetId: page.id,
        url: redactText(page.url || ''),
        error: redactText(err?.message || String(err)),
      });
    }
  }

  return {
    cdpConnected: true,
    port: portInfo.port,
    daemonRunning,
    daemonPid: daemonRunning ? daemonPid : null,
    configPath,
    targets,
  };
}

export async function startWatchDaemon(opts = {}) {
  const appDir = getAppSupportDir();
  fs.mkdirSync(appDir, { recursive: true });
  const configPath = opts.configPath || getConfigPath();
  const themesDir = opts.themesDir !== undefined ? opts.themesDir : getThemesDir();
  const iconsDir = opts.iconsDir !== undefined ? opts.iconsDir : getIconsDir();
  ensureDefaultConfigFile(configPath);

  const releaseLock = acquireDaemonLock(opts.lockPath || getLockPath());
  const logger = createLogger(opts.logPath || getLogPath(), { silent: opts.silent === true });
  const pollIntervalMs = Math.max(500, Number(opts.pollIntervalMs) || 1500);

  let stopped = false;
  const buildCurrentBundle = () =>
    buildInjectBundle(loadConfig(configPath), { rootDir: opts.rootDir, themesDir, iconsDir });
  let currentBundle = buildCurrentBundle();
  let lastPort = null;
  // Map<targetId, { session: CdpSession, scriptId: string | null, buildHash: string, codeHash: string, themeHash: string, needsVerify: boolean, reloadEpoch: number, verifyPromise: Promise<void> | null, cleanupListeners: () => void }>
  const attached = new Map();

  let lastIconSyncKey = '';
  let iconSyncChain = Promise.resolve();
  function scheduleIconSync(bundle) {
    if (stopped || !bundle) return;
    const activeThemeId = bundle.theme?.id || 'obsidian';
    const syncKey = `${activeThemeId}::${bundle.themeHash}`;
    if (syncKey === lastIconSyncKey) return;
    lastIconSyncKey = syncKey;

    let activeIconPath = null;
    try {
      const exp = syncExportedThemeIcons({
        catalogEntries: bundle.catalogEntries || [],
        activeThemeId,
        iconsDir,
      });
      activeIconPath = exp.activeIconPath;
      logger.info(`Synced ${exp.exportedCount} theme icon(s) -> ${exp.iconsDir} (active=${activeThemeId})`);
    } catch (err) {
      logger.warn(`Theme icon export warning: ${err?.message || err}`);
    }

    if (activeIconPath) {
      iconSyncChain = iconSyncChain
        .then(async () => {
          if (stopped) return;
          const res = await syncWrapperAppIcon({
            iconPngPath: activeIconPath,
            appBundlePath: opts.appBundlePath,
          });
          if (res.updated) {
            logger.info(`Updated wrapper app icon (${activeThemeId}) -> ${res.icnsPath}`);
          }
        })
        .catch((err) => {
          logger.warn(`Wrapper app icon sync skipped: ${err?.message || err}`);
        });
    }
  }

  logger.info(
    `Orca Prism daemon started (PID ${process.pid}, build ${currentBundle.hash}, theme ${currentBundle.theme?.id || 'obsidian'})`
  );
  scheduleIconSync(currentBundle);

  const detachTarget = (targetId) => {
    const entry = attached.get(targetId);
    if (!entry) return;
    attached.delete(targetId);
    try {
      entry.cleanupListeners?.();
    } catch {}
    try {
      entry.session.close();
    } catch {}
  };

  const detachAll = () => {
    for (const id of [...attached.keys()]) detachTarget(id);
  };

  async function syncBundleAcrossAttached(bundle, excludeTargetId = null) {
    for (const [targetId, entry] of [...attached.entries()]) {
      if (stopped || !entry || entry.session.closed) continue;
      if (entry.buildHash === bundle.hash) continue;
      if (entry.codeHash === bundle.codeHash && entry.themeHash !== bundle.themeHash) {
        try {
          if (entry.scriptId) {
            await entry.session
              .send('Page.removeScriptToEvaluateOnNewDocument', { identifier: entry.scriptId }, 2000)
              .catch(() => {});
          }
          const added = await entry.session.send(
            'Page.addScriptToEvaluateOnNewDocument',
            { source: bundle.script },
            5000
          );
          entry.scriptId = added?.identifier || null;
          if (targetId !== excludeTargetId) {
            const applyRes = await entry.session.evaluate(buildApplyThemeScript(bundle.themePayload), {
              timeoutMs: 4000,
            });
            if (applyRes?.applied === true) {
              entry.themeHash = bundle.themeHash;
              entry.buildHash = bundle.hash;
              logger.info(`Hot-swapped theme on ${targetId} -> ${applyRes.activeThemeId} [${bundle.themeHash}]`);
              continue;
            }
          } else {
            entry.themeHash = bundle.themeHash;
            entry.buildHash = bundle.hash;
            continue;
          }
        } catch (err) {
          logger.warn(`Theme hot-swap fallback on ${targetId}: ${err?.message || err}`);
        }
      }
    }
  }

  function bindRuntimeBridge(pageId, session) {
    const onBindingCalled = async (params) => {
      if (stopped || params?.name !== '__orcaPrismBridge') return;
      let msg;
      try {
        msg = JSON.parse(String(params.payload || ''));
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'set-theme') {
        const themeId = typeof msg.themeId === 'string' ? msg.themeId.trim() : '';
        if (!THEME_ID_RE.test(themeId)) {
          logger.warn(`Ignored invalid set-theme ID from ${pageId}: ${themeId}`);
          return;
        }
        const catalog = loadThemesCatalog({ rootDir: opts.rootDir, themesDir });
        if (!catalog.byId.has(themeId)) {
          logger.warn(`Ignored unknown set-theme ID from ${pageId}: ${themeId}`);
          return;
        }
        try {
          saveConfigPatch({ theme: themeId, palette: themeId === 'ember' ? 'warm' : 'obsidian' }, configPath);
          const nextBundle = buildCurrentBundle();
          currentBundle = nextBundle;
          logger.info(`Persisted UI theme switch from ${pageId}: ${themeId} [${nextBundle.themeHash}]`);
          scheduleIconSync(nextBundle);
          await syncBundleAcrossAttached(nextBundle, pageId);
        } catch (err) {
          logger.error(`Failed to persist set-theme (${themeId}): ${err?.message || err}`);
        }
      }
    };
    session.on('Runtime.bindingCalled', onBindingCalled);
    return () => session.off?.('Runtime.bindingCalled', onBindingCalled);
  }

  async function verifyAndReinjectIfNeeded(pageId, entry, bundle = currentBundle) {
    if (stopped || !entry || entry.session.closed) return;
    if (attached.get(pageId) !== entry) return;
    if (entry.verifyPromise) return entry.verifyPromise;

    const run = (async () => {
      const startEpoch = entry.reloadEpoch || 0;
      try {
        const isActive = await entry.session.evaluate(
          `Boolean(window.__orcaPrism && document.documentElement?.getAttribute('data-orca-prism') === 'on')`,
          { timeoutMs: 3000 }
        );
        if (stopped || entry.session.closed || attached.get(pageId) !== entry) return;
        if (isActive && entry.buildHash === bundle.hash) {
          if (entry.reloadEpoch === startEpoch) {
            entry.needsVerify = false;
          }
          return;
        }
        if (entry.buildHash !== bundle.hash) {
          if (entry.scriptId) {
            await entry.session
              .send('Page.removeScriptToEvaluateOnNewDocument', { identifier: entry.scriptId }, 2000)
              .catch(() => {});
          }
          const added = await entry.session.send(
            'Page.addScriptToEvaluateOnNewDocument',
            { source: bundle.script },
            5000
          );
          entry.scriptId = added?.identifier || null;
        }
        const evalRes = await entry.session.evaluate(bundle.script, { timeoutMs: 6000 });
        if (stopped || entry.session.closed || attached.get(pageId) !== entry) return;
        entry.buildHash = bundle.hash;
        entry.codeHash = bundle.codeHash;
        entry.themeHash = bundle.themeHash;
        if (entry.reloadEpoch === startEpoch) {
          entry.needsVerify = false;
        }
        logger.info(`Re-injected ${pageId} after page reload -> ${evalRes?.status || 'ok'} [${bundle.hash}]`);
      } catch (err) {
        entry.needsVerify = true;
        if (!stopped && !entry.session.closed) {
          logger.warn(`Reload verification deferred for ${pageId}: ${err?.message || err}`);
        }
      } finally {
        if (entry.verifyPromise === run) {
          entry.verifyPromise = null;
        }
      }
    })();

    entry.verifyPromise = run;
    return run;
  }

  async function ensureTargetInjected(page, bundle) {
    const existing = attached.get(page.id);
    if (existing && !existing.session.closed && existing.buildHash === bundle.hash) {
      if (existing.needsVerify) {
        await verifyAndReinjectIfNeeded(page.id, existing, bundle);
      }
      return;
    }

    // Zero-flash theme hot-swap when codeHash matches and only themeHash changed
    if (existing && !existing.session.closed && existing.codeHash === bundle.codeHash && existing.themeHash !== bundle.themeHash) {
      try {
        if (existing.scriptId) {
          await existing.session
            .send('Page.removeScriptToEvaluateOnNewDocument', { identifier: existing.scriptId }, 2000)
            .catch(() => {});
        }
        const added = await existing.session.send(
          'Page.addScriptToEvaluateOnNewDocument',
          { source: bundle.script },
          5000
        );
        existing.scriptId = added?.identifier || null;
        const applyRes = await existing.session.evaluate(buildApplyThemeScript(bundle.themePayload), {
          timeoutMs: 4000,
        });
        if (applyRes?.applied === true) {
          existing.themeHash = bundle.themeHash;
          existing.buildHash = bundle.hash;
          logger.info(
            `Hot-swapped ${page.id} (${redactText(page.url)}) -> theme ${applyRes.activeThemeId} [${bundle.themeHash}]`
          );
          return;
        }
      } catch (err) {
        logger.warn(`Hot-swap failed for ${page.id}, falling back to full inject: ${err?.message || err}`);
      }
    }

    if (existing) {
      if (!existing.session.closed && existing.scriptId) {
        await existing.session
          .send('Page.removeScriptToEvaluateOnNewDocument', { identifier: existing.scriptId }, 2000)
          .catch(() => {});
      }
      detachTarget(page.id);
    }

    const session = await CdpSession.connect(page.webSocketDebuggerUrl, 3000);
    session.onClose = () => {
      if (attached.get(page.id)?.session === session) {
        attached.delete(page.id);
      }
    };

    try {
      await session.send('Page.enable', {}, 3000);
      await session.send('Runtime.enable', {}, 3000);
      await session.send('Runtime.addBinding', { name: '__orcaPrismBridge' }, 3000).catch(() => {});
      const cleanupBridge = bindRuntimeBridge(page.id, session);
      const onLoadEventFired = () => {
        if (stopped || session.closed) return;
        const cur = attached.get(page.id);
        if (!cur || cur.session !== session) return;
        cur.reloadEpoch = (cur.reloadEpoch || 0) + 1;
        cur.needsVerify = true;
        verifyAndReinjectIfNeeded(page.id, cur, currentBundle).catch(() => {});
      };
      const onContextsCleared = () => {
        if (stopped || session.closed) return;
        const cur = attached.get(page.id);
        if (!cur || cur.session !== session) return;
        cur.reloadEpoch = (cur.reloadEpoch || 0) + 1;
        cur.needsVerify = true;
      };
      session.on('Page.loadEventFired', onLoadEventFired);
      session.on('Runtime.executionContextsCleared', onContextsCleared);
      const cleanupListeners = () => {
        cleanupBridge?.();
        session.off?.('Page.loadEventFired', onLoadEventFired);
        session.off?.('Runtime.executionContextsCleared', onContextsCleared);
      };
      const added = await session.send(
        'Page.addScriptToEvaluateOnNewDocument',
        { source: bundle.script },
        5000
      );
      const scriptId = added?.identifier || null;
      const evalRes = await session.evaluate(bundle.script, { timeoutMs: 6000 });
      attached.set(page.id, {
        session,
        scriptId,
        buildHash: bundle.hash,
        codeHash: bundle.codeHash,
        themeHash: bundle.themeHash,
        needsVerify: false,
        reloadEpoch: 0,
        verifyPromise: null,
        cleanupListeners,
      });
      logger.info(
        `Injected ${page.id} (${redactText(page.url)}) -> ${evalRes?.status || 'ok'} [${bundle.hash}]`
      );
    } catch (err) {
      session.close();
      throw err;
    }
  }

  let configMtimeMs = 0;
  let lastThemesSig = '';
  function computeThemesDirSig() {
    if (!themesDir || !fs.existsSync(themesDir)) return '';
    try {
      const entries = fs.readdirSync(themesDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
      const parts = [];
      for (const ent of entries) {
        if (ent.name.startsWith('.')) continue;
        const full = path.join(themesDir, ent.name);
        try {
          const st = fs.statSync(full);
          parts.push(`${ent.name}:${st.mtimeMs}`);
          if (ent.isDirectory()) {
            const sub = path.join(full, 'theme.json');
            if (fs.existsSync(sub)) {
              parts.push(`${ent.name}/theme.json:${fs.statSync(sub).mtimeMs}`);
            }
          }
        } catch {}
      }
      return parts.join('|');
    } catch {
      return '';
    }
  }

  function maybeReloadConfig(force = false) {
    try {
      const cfgMtime = fs.existsSync(configPath) ? fs.statSync(configPath).mtimeMs : 0;
      const thSig = computeThemesDirSig();
      if (force || cfgMtime !== configMtimeMs || thSig !== lastThemesSig) {
        configMtimeMs = cfgMtime;
        lastThemesSig = thSig;
        const nextBundle = buildCurrentBundle();
        if (nextBundle.hash !== currentBundle.hash) {
          logger.info(
            `Config/theme changed; rebuilding bundle ${currentBundle.hash} -> ${nextBundle.hash} (theme=${nextBundle.theme?.id || 'obsidian'})`
          );
          currentBundle = nextBundle;
          scheduleIconSync(nextBundle);
          return true;
        }
      }
    } catch {}
    return false;
  }

  // Debounced fs.watch on config directory & themesDir for sub-200ms theme hot-swap
  const fsWatchers = [];
  let watchDebounce = null;
  const triggerWatchedReload = () => {
    if (stopped) return;
    if (watchDebounce) clearTimeout(watchDebounce);
    watchDebounce = setTimeout(async () => {
      watchDebounce = null;
      if (stopped) return;
      if (maybeReloadConfig(true)) {
        await tick();
      }
    }, 120);
    watchDebounce.unref?.();
  };
  for (const watchPath of [path.dirname(configPath), themesDir].filter(Boolean)) {
    try {
      if (fs.existsSync(watchPath)) {
        const w = fs.watch(watchPath, { persistent: false }, () => triggerWatchedReload());
        w.on?.('error', () => {});
        fsWatchers.push(w);
      }
    } catch {}
  }

  async function tick() {
    if (stopped) return;
    maybeReloadConfig();
    const portInfo = resolveCdpPort(opts);
    if (!portInfo) {
      if (lastPort !== null) {
        logger.info('Orca DevToolsActivePort unavailable; waiting for Orca with CDP enabled...');
        lastPort = null;
        detachAll();
      }
      return;
    }

    if (lastPort !== portInfo.port) {
      logger.info(`Detected Orca CDP on 127.0.0.1:${portInfo.port} (${portInfo.source})`);
      lastPort = portInfo.port;
      detachAll();
    }

    let pages;
    try {
      pages = await listEligibleOrcaPages(portInfo.port, opts);
    } catch {
      if (attached.size > 0) {
        logger.warn(`Lost connection to Orca CDP on port ${portInfo.port}; will reconnect`);
        detachAll();
      }
      return;
    }

    const liveIds = new Set(pages.map((p) => p.id));
    for (const id of [...attached.keys()]) {
      if (!liveIds.has(id)) detachTarget(id);
    }

    for (const page of pages) {
      if (stopped) break;
      try {
        await ensureTargetInjected(page, currentBundle);
      } catch (err) {
        logger.warn(`Failed to inject target ${page.id}: ${err?.message || err}`);
      }
    }
  }

  let timer = null;
  const scheduleNext = () => {
    if (stopped) return;
    timer = setTimeout(async () => {
      timer = null;
      await tick();
      scheduleNext();
    }, pollIntervalMs);
  };

  let onSig = null;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (onSig) {
      process.off('SIGINT', onSig);
      process.off('SIGTERM', onSig);
      onSig = null;
    }
    if (watchDebounce) {
      clearTimeout(watchDebounce);
      watchDebounce = null;
    }
    while (fsWatchers.length) {
      try {
        fsWatchers.pop().close();
      } catch {}
    }
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    detachAll();
    releaseLock();
    logger.info('Orca Prism daemon stopped cleanly');
  };

  onSig = () => {
    stop();
    process.exit(0);
  };
  process.on('SIGINT', onSig);
  process.on('SIGTERM', onSig);

  await tick();
  scheduleNext();

  return { stop };
}
