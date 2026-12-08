import fs from 'node:fs';
import path from 'node:path';
import {
  ensureDefaultConfigFile,
  getAppSupportDir,
  getConfigPath,
  getLockPath,
  getLogPath,
  getOrcaDevToolsPortPath,
  loadConfig,
  redactText,
} from './config.mjs';
import { buildInjectBundle, buildRemoveScript, buildStatusScript } from './bundle-builder.mjs';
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
  const bundle = buildInjectBundle(config);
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
  ensureDefaultConfigFile(configPath);

  const releaseLock = acquireDaemonLock(opts.lockPath || getLockPath());
  const logger = createLogger(opts.logPath || getLogPath(), { silent: opts.silent === true });
  const pollIntervalMs = Math.max(500, Number(opts.pollIntervalMs) || 1500);

  let stopped = false;
  let currentBundle = buildInjectBundle(loadConfig(configPath));
  let lastPort = null;
  // Map<targetId, { session: CdpSession, scriptId: string | null, buildHash: string }>
  const attached = new Map();

  logger.info(`Orca Prism daemon started (PID ${process.pid}, build ${currentBundle.hash})`);

  const detachTarget = (targetId) => {
    const entry = attached.get(targetId);
    if (!entry) return;
    attached.delete(targetId);
    try {
      entry.session.close();
    } catch {}
  };

  const detachAll = () => {
    for (const id of [...attached.keys()]) detachTarget(id);
  };

  async function ensureTargetInjected(page, bundle) {
    const existing = attached.get(page.id);
    if (existing && !existing.session.closed && existing.buildHash === bundle.hash) {
      return;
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
      const added = await session.send(
        'Page.addScriptToEvaluateOnNewDocument',
        { source: bundle.script },
        5000
      );
      const scriptId = added?.identifier || null;
      const evalRes = await session.evaluate(bundle.script, { timeoutMs: 6000 });
      attached.set(page.id, { session, scriptId, buildHash: bundle.hash });
      logger.info(
        `Injected ${page.id} (${redactText(page.url)}) -> ${evalRes?.status || 'ok'} [${bundle.hash}]`
      );
    } catch (err) {
      session.close();
      throw err;
    }
  }

  let configMtimeMs = 0;
  function maybeReloadConfig() {
    try {
      const st = fs.statSync(configPath);
      if (st.mtimeMs !== configMtimeMs) {
        configMtimeMs = st.mtimeMs;
        const nextBundle = buildInjectBundle(loadConfig(configPath));
        if (nextBundle.hash !== currentBundle.hash) {
          logger.info(`Config changed; rebuilding bundle ${currentBundle.hash} -> ${nextBundle.hash}`);
          currentBundle = nextBundle;
        }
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

  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    detachAll();
    releaseLock();
    logger.info('Orca Prism daemon stopped cleanly');
  };

  const onSig = () => {
    stop();
    process.exit(0);
  };
  process.on('SIGINT', onSig);
  process.on('SIGTERM', onSig);

  await tick();
  scheduleNext();

  return { stop };
}
