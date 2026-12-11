import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getOrcaDevToolsPortPath, getOrcaUserDataCandidates, redactText } from './config.mjs';

const ORCA_RENDERER_PAGE_RE = /^file:\/\/.*\/out\/renderer\/(?:index|space|popout)\.html(?:[?#]|$)/i;

const EXCLUDED_PROTOCOL_PREFIXES = [
  'devtools://',
  'orca-plugin-frame://',
  'http://',
  'https://',
  'data:',
  'about:',
  'chrome:',
  'chrome-extension:',
  'edge:',
  'blob:',
  'plugin:',
];

/**
 * Strict CDP target filter for Orca renderer pages.
 * Allows only `type === 'page'` pointing to `file://.../out/renderer/(index|space|popout).html`.
 * Excludes DevTools, plugin frames, HTTP(S) embedded web previews, and non-page targets.
 *
 * `opts.allowLocalTestUrls` is strictly for isolated test harnesses (never enabled by CLI/daemon).
 */
export function isEligibleOrcaTarget(target, opts = {}) {
  if (!target || target.type !== 'page' || !target.webSocketDebuggerUrl) return false;
  const url = String(target.url || '').trim();
  if (!url) return false;
  const lowUrl = url.toLowerCase();

  if (opts.allowLocalTestUrls === true) {
    if (/^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?\/.*orca-prism-test/i.test(lowUrl)) {
      return true;
    }
    if (lowUrl.startsWith('file://') && /orca-prism-test/i.test(lowUrl)) {
      return true;
    }
  }

  for (const prefix of EXCLUDED_PROTOCOL_PREFIXES) {
    if (lowUrl.startsWith(prefix)) return false;
  }

  return ORCA_RENDERER_PAGE_RE.test(url);
}

export function findDefaultPortFile(opts = {}) {
  const env = opts.env || process.env;
  const platform = opts.platform || process.platform;
  const p = platform === 'win32' ? path.win32 : platform === process.platform ? path : path.posix;
  if (typeof opts.portFile === 'string' && opts.portFile.trim()) {
    return p.resolve(opts.portFile.trim());
  }
  const explicit =
    (typeof env?.ORCA_DEVTOOLS_PORT_FILE === 'string' && env.ORCA_DEVTOOLS_PORT_FILE.trim()) ||
    (typeof env?.ORCA_PORT_FILE === 'string' && env.ORCA_PORT_FILE.trim()) ||
    '';
  if (explicit) {
    return p.resolve(explicit);
  }
  const candidates = getOrcaUserDataCandidates({
    platform,
    env,
    homeDir: opts.homeDir || os.homedir(),
  });
  const existsFn = typeof opts.existsSync === 'function' ? opts.existsSync : fs.existsSync;
  for (const cand of candidates) {
    try {
      if (existsFn(cand)) return cand;
    } catch {}
  }
  return candidates[0] || getOrcaDevToolsPortPath(opts);
}

export function getDefaultPortFile(opts = {}) {
  return findDefaultPortFile(opts);
}

export function getDefaultOrcaPortFile(opts = {}) {
  return findDefaultPortFile(opts);
}

export function readDevToolsActivePort(portFilePath = findDefaultPortFile()) {
  try {
    if (!fs.existsSync(portFilePath)) return null;
    const raw = fs.readFileSync(portFilePath, 'utf8').trim();
    if (!raw) return null;
    const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const port = Number(lines[0]);
    if (!Number.isInteger(port) || port <= 0 || port > 65535) return null;
    const browserPath = lines[1] || '';
    return {
      port,
      browserPath,
      browserWsUrl: browserPath ? `ws://127.0.0.1:${port}${browserPath.startsWith('/') ? '' : '/'}${browserPath}` : null,
      portFilePath,
    };
  } catch {
    return null;
  }
}

export async function listAllTargets(port, timeoutMs = 2000) {
  const res = await fetch(`http://127.0.0.1:${port}/json/list`, {
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`CDP /json/list HTTP ${res.status}`);
  const targets = await res.json();
  return Array.isArray(targets) ? targets : [];
}

export async function listEligibleOrcaPages(port, opts = {}) {
  const targets = await listAllTargets(port, opts.timeoutMs || 2000);
  return targets.filter((t) => isEligibleOrcaTarget(t, opts));
}

export async function getBrowserVersion(port, timeoutMs = 1500) {
  const res = await fetch(`http://127.0.0.1:${port}/json/version`, {
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`CDP /json/version HTTP ${res.status}`);
  return res.json();
}

export class CdpSession {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.closed = false;
    this.onClose = null;

    ws.addEventListener('message', (evt) => {
      let msg;
      try {
        msg = JSON.parse(typeof evt.data === 'string' ? evt.data : String(evt.data));
      } catch {
        return;
      }
      if (msg.method) {
        for (const cb of this.listeners.get(msg.method) || []) {
          try {
            cb(msg.params);
          } catch {}
        }
        return;
      }
      const p = msg.id ? this.pending.get(msg.id) : null;
      if (!p) return;
      this.pending.delete(msg.id);
      clearTimeout(p.timer);
      if (msg.error) {
        p.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      } else {
        p.resolve(msg.result);
      }
    });

    const markClosed = (reason) => {
      if (this.closed) return;
      this.closed = true;
      for (const p of this.pending.values()) {
        clearTimeout(p.timer);
        p.reject(new Error(reason || 'CDP connection closed'));
      }
      this.pending.clear();
      this.listeners.clear();
      if (typeof this.onClose === 'function') {
        try {
          this.onClose();
        } catch {}
      }
    };

    ws.addEventListener('close', () => markClosed('CDP connection closed'));
    ws.addEventListener('error', () => markClosed('CDP socket error'));
  }

  static connect(wsUrl, timeoutMs = 3000) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      const timer = setTimeout(() => {
        try {
          ws.close();
        } catch {}
        reject(new Error(`CDP connect timeout (${redactText(wsUrl)})`));
      }, timeoutMs);
      timer.unref?.();

      ws.addEventListener(
        'open',
        () => {
          clearTimeout(timer);
          resolve(new CdpSession(ws));
        },
        { once: true }
      );
      ws.addEventListener(
        'error',
        () => {
          clearTimeout(timer);
          reject(new Error(`CDP connect failed (${redactText(wsUrl)})`));
        },
        { once: true }
      );
    });
  }

  send(method, params = {}, timeoutMs = 5000) {
    if (this.closed) return Promise.reject(new Error('CDP connection closed'));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP ${method} timeout`));
      }, timeoutMs);
      timer.unref?.();
      this.pending.set(id, { resolve, reject, timer });
      try {
        this.ws.send(JSON.stringify({ id, method, params }));
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(err);
      }
    });
  }

  on(method, callback) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(callback);
  }

  off(method, callback) {
    const list = this.listeners.get(method);
    if (!list) return;
    const next = list.filter((cb) => cb !== callback);
    if (next.length > 0) this.listeners.set(method, next);
    else this.listeners.delete(method);
  }

  async evaluate(expression, { awaitPromise = false, timeoutMs = 5000 } = {}) {
    const res = await this.send(
      'Runtime.evaluate',
      {
        expression,
        returnByValue: true,
        awaitPromise,
      },
      timeoutMs
    );
    if (res?.exceptionDetails) {
      throw new Error(
        res.exceptionDetails.exception?.description ||
          res.exceptionDetails.text ||
          'CDP Runtime.evaluate exception'
      );
    }
    return res?.result?.value;
  }

  close() {
    if (!this.closed) {
      try {
        this.ws.close();
      } catch {}
    }
  }
}

export async function injectIntoTarget(target, bundleScript, { persistOnReload = true, timeoutMs = 6000 } = {}) {
  const session = await CdpSession.connect(target.webSocketDebuggerUrl, 3000);
  try {
    await session.send('Page.enable', {}, 3000);
    await session.send('Runtime.enable', {}, 3000);
    let scriptIdentifier = null;
    if (persistOnReload) {
      const added = await session.send(
        'Page.addScriptToEvaluateOnNewDocument',
        { source: bundleScript },
        timeoutMs
      );
      scriptIdentifier = added?.identifier || null;
    }
    const result = await session.evaluate(bundleScript, { timeoutMs });
    return {
      targetId: target.id,
      title: target.title || '',
      url: redactText(target.url || ''),
      scriptIdentifier,
      result,
    };
  } finally {
    session.close();
  }
}

export async function removeFromTarget(target, removeScript, scriptIdentifier = null, timeoutMs = 5000) {
  const session = await CdpSession.connect(target.webSocketDebuggerUrl, 3000);
  try {
    await session.send('Page.enable', {}, 3000);
    if (scriptIdentifier) {
      await session
        .send('Page.removeScriptToEvaluateOnNewDocument', { identifier: scriptIdentifier }, 2000)
        .catch(() => {});
    }
    const result = await session.evaluate(removeScript, { timeoutMs });
    return {
      targetId: target.id,
      title: target.title || '',
      url: redactText(target.url || ''),
      result,
    };
  } finally {
    session.close();
  }
}

export async function inspectTarget(target, statusScript, timeoutMs = 4000) {
  const session = await CdpSession.connect(target.webSocketDebuggerUrl, 3000);
  try {
    const status = await session.evaluate(statusScript, { timeoutMs });
    return {
      targetId: target.id,
      title: target.title || '',
      url: redactText(target.url || ''),
      status,
    };
  } finally {
    session.close();
  }
}
