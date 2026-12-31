/*
 * Orca Prism Suite — Secure Version Detection & Auto-Updater
 * Pure Node ESM (zero external npm deps). Supports public GitHub Releases
 * (latest.json + API fallback), custom updateFeedUrl, macOS system proxy
 * fallback via scutil/curl, strict SHA-256 & path-traversal checks, atomic
 * backup/swap, and automatic rollback.
 * Licensed under GPL-3.0-only (see LICENSE and NOTICE).
 */
import { execFile, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { syncExportedThemeIcons, syncWindowsShortcutIcons, syncWrapperAppIcon } from './app-icon-sync.mjs';
import {
  getAppSupportDir,
  getConfigPath,
  getIconsDir,
  getThemesDir,
  getUpdateStatePath,
  loadConfig,
  mergeConfig,
  normalizeUpdateRepo,
  redactText,
} from './config.mjs';
import { resolveActiveTheme } from './theme-resolver.mjs';
import { discoverOrcaExe, resolveWindowsNodeRuntime } from './win-launcher.mjs';

const execFileAsync = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, '..');

const SEMVER_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;
const SHA256_RE = /^[a-f0-9]{64}$/i;
const LAUNCH_AGENT_LABEL = 'io.fishkiller.orca-prism';
const RUNTIME_ITEMS = ['bin', 'src', 'vendor', 'package.json', 'LICENSE', 'NOTICE'];

export function parseSemver(version) {
  if (typeof version !== 'string') return null;
  const trimmed = version.trim();
  const m = SEMVER_RE.exec(trimmed);
  if (!m) return null;
  return {
    major: Number(m[1]),
    minor: Number(m[2]),
    patch: Number(m[3]),
    prerelease: m[4] ? m[4].split('.') : [],
    raw: trimmed,
  };
}

function compareIdentifiers(a, b) {
  const aNum = /^\d+$/.test(a);
  const bNum = /^\d+$/.test(b);
  if (aNum && bNum) {
    const na = Number(a);
    const nb = Number(b);
    return na === nb ? 0 : na < nb ? -1 : 1;
  }
  if (aNum) return -1;
  if (bNum) return 1;
  return a === b ? 0 : a < b ? -1 : 1;
}

export function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa) throw new Error(`Invalid semver: "${a}"`);
  if (!pb) throw new Error(`Invalid semver: "${b}"`);

  if (pa.major !== pb.major) return pa.major < pb.major ? -1 : 1;
  if (pa.minor !== pb.minor) return pa.minor < pb.minor ? -1 : 1;
  if (pa.patch !== pb.patch) return pa.patch < pb.patch ? -1 : 1;

  const aPre = pa.prerelease;
  const bPre = pb.prerelease;
  if (aPre.length === 0 && bPre.length === 0) return 0;
  if (aPre.length === 0) return 1;
  if (bPre.length === 0) return -1;

  const len = Math.max(aPre.length, bPre.length);
  for (let i = 0; i < len; i += 1) {
    if (i >= aPre.length) return -1;
    if (i >= bPre.length) return 1;
    const cmp = compareIdentifiers(aPre[i], bPre[i]);
    if (cmp !== 0) return cmp;
  }
  return 0;
}

export function isNewerVersion(latest, current) {
  try {
    return compareSemver(latest, current) > 0;
  } catch {
    return false;
  }
}

export function getRepoAppVersion(rootDir = REPO_ROOT) {
  try {
    const pkgPath = path.join(rootDir, 'package.json');
    const parsed = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    if (typeof parsed?.version === 'string' && parsed.version.trim()) {
      return parsed.version.trim();
    }
  } catch {}
  return '1.0.0';
}

export function getInstalledAppVersion(appSupportDir = null) {
  if (appSupportDir) {
    try {
      const pkgPath = path.join(appSupportDir, 'package.json');
      if (fs.existsSync(pkgPath)) {
        const parsed = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
        if (typeof parsed?.version === 'string' && parsed.version.trim()) {
          return parsed.version.trim();
        }
      }
    } catch {}
  }
  return getRepoAppVersion(REPO_ROOT);
}

function resolveStateFilePath(appSupportDir = null) {
  if (appSupportDir) {
    return path.join(path.resolve(appSupportDir), 'update-state.json');
  }
  return getUpdateStatePath();
}

export function createDefaultUpdateState({ currentVersion, autoCheckUpdates = true } = {}) {
  return {
    schemaVersion: 1,
    status: 'idle',
    currentVersion: currentVersion || getInstalledAppVersion(),
    latestVersion: null,
    hasUpdate: false,
    notes: '',
    releaseUrl: '',
    publishedAt: null,
    asset: null,
    checkedAt: null,
    lastUpdatedAt: null,
    backupDir: null,
    progress: null,
    error: null,
    autoCheckUpdates: autoCheckUpdates !== false,
  };
}

export function normalizeUpdateState(raw, defaults = {}) {
  const base = createDefaultUpdateState(defaults);
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const validStatuses = new Set([
    'idle',
    'checking',
    'up-to-date',
    'available',
    'downloading',
    'verifying',
    'installing',
    'restarting',
    'updated',
    'error',
  ]);
  return {
    schemaVersion: 1,
    status: validStatuses.has(src.status) ? src.status : base.status,
    currentVersion:
      typeof src.currentVersion === 'string' && src.currentVersion.trim()
        ? src.currentVersion.trim()
        : base.currentVersion,
    latestVersion:
      typeof src.latestVersion === 'string' && src.latestVersion.trim()
        ? src.latestVersion.trim()
        : null,
    hasUpdate: src.hasUpdate === true,
    notes: typeof src.notes === 'string' ? src.notes : '',
    releaseUrl: typeof src.releaseUrl === 'string' ? src.releaseUrl : '',
    publishedAt: typeof src.publishedAt === 'string' ? src.publishedAt : null,
    asset: src.asset && typeof src.asset === 'object' ? { ...src.asset } : null,
    checkedAt: typeof src.checkedAt === 'string' ? src.checkedAt : null,
    lastUpdatedAt: typeof src.lastUpdatedAt === 'string' ? src.lastUpdatedAt : null,
    backupDir: typeof src.backupDir === 'string' ? src.backupDir : null,
    progress: src.progress && typeof src.progress === 'object' ? { ...src.progress } : null,
    error: src.error ? redactText(String(src.error)) : null,
    autoCheckUpdates:
      src.autoCheckUpdates !== undefined ? src.autoCheckUpdates !== false : base.autoCheckUpdates,
  };
}

export function readUpdateState(appSupportDir = null, defaults = {}) {
  const filePath = resolveStateFilePath(appSupportDir);
  const fallbackVer = defaults.currentVersion || getInstalledAppVersion(appSupportDir);
  try {
    if (!fs.existsSync(filePath)) {
      return createDefaultUpdateState({ ...defaults, currentVersion: fallbackVer });
    }
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return normalizeUpdateState(parsed, { ...defaults, currentVersion: fallbackVer });
  } catch {
    return createDefaultUpdateState({ ...defaults, currentVersion: fallbackVer });
  }
}

export function writeUpdateState(appSupportDir = null, state = {}) {
  const filePath = resolveStateFilePath(appSupportDir);
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const normalized = normalizeUpdateState(state, {
    currentVersion: state.currentVersion || getInstalledAppVersion(appSupportDir),
    autoCheckUpdates: state.autoCheckUpdates,
  });
  const tmpPath = path.join(
    dir,
    `.update-state.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`
  );
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(normalized, null, 2) + '\n', 'utf8');
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.rmSync(tmpPath, { force: true });
    } catch {}
    throw err;
  }
  return normalized;
}

export function isLoopbackHostname(hostname) {
  const h = String(hostname || '').toLowerCase();
  return h === '127.0.0.1' || h === 'localhost' || h === '::1' || h === '[::1]';
}

export function validateFeedUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw new Error('Update URL must be a non-empty string');
  }
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error(`Invalid update URL: ${redactText(rawUrl)}`);
  }
  const proto = parsed.protocol.toLowerCase();
  if (proto === 'https:') {
    return parsed.toString();
  }
  if (proto === 'http:' && isLoopbackHostname(parsed.hostname)) {
    return parsed.toString();
  }
  throw new Error(`Rejected insecure or unsupported URL scheme "${proto}" (only HTTPS or localhost HTTP allowed)`);
}

export function resolveFeedUrls(config = {}) {
  const cfg = mergeConfig(config);
  if (cfg.updateFeedUrl) {
    return [{ url: validateFeedUrl(cfg.updateFeedUrl), kind: 'custom' }];
  }
  const repo = normalizeUpdateRepo(cfg.updateRepo);
  const primary = `https://github.com/${repo}/releases/latest/download/latest.json`;
  const fallback = cfg.includePrereleases
    ? `https://api.github.com/repos/${repo}/releases?per_page=10`
    : `https://api.github.com/repos/${repo}/releases/latest`;
  return [
    { url: primary, kind: 'latest-json' },
    { url: fallback, kind: 'github-api' },
  ];
}

function hostMatchesException(hostname, pattern) {
  const h = String(hostname || '').toLowerCase();
  const p = String(pattern || '').trim().toLowerCase();
  if (!p) return false;
  if (p === '<local>' && !h.includes('.')) return true;
  if (p.startsWith('*.')) {
    const suffix = p.slice(1);
    return h.endsWith(suffix) || h === p.slice(2);
  }
  if (p.endsWith('*') && p.length > 1) {
    return h.startsWith(p.slice(0, -1));
  }
  return h === p || h === p.replace(/\/.*$/, '');
}

export function parseScutilProxyOutput(text, targetUrl) {
  if (typeof text !== 'string' || !text.trim()) return null;
  let parsedUrl;
  try {
    parsedUrl = new URL(targetUrl);
  } catch {
    return null;
  }
  if (isLoopbackHostname(parsedUrl.hostname)) return null;

  const kv = new Map();
  const exceptions = [];
  let inExceptions = false;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^ExceptionsList\s*:\s*<array>\s*\{$/i.test(line)) {
      inExceptions = true;
      continue;
    }
    if (inExceptions) {
      if (line === '}') {
        inExceptions = false;
        continue;
      }
      const em = /^\d+\s*:\s*(.+)$/.exec(line);
      if (em) exceptions.push(em[1].trim());
      continue;
    }
    const m = /^([A-Za-z0-9_]+)\s*:\s*(.+)$/.exec(line);
    if (m) {
      kv.set(m[1], m[2].trim());
    }
  }

  for (const pat of exceptions) {
    if (hostMatchesException(parsedUrl.hostname, pat)) {
      return null;
    }
  }

  const isHttps = parsedUrl.protocol === 'https:';
  if (isHttps && kv.get('HTTPSEnable') === '1' && kv.get('HTTPSProxy') && kv.get('HTTPSPort')) {
    return `http://${kv.get('HTTPSProxy')}:${kv.get('HTTPSPort')}`;
  }
  if (kv.get('HTTPEnable') === '1' && kv.get('HTTPProxy') && kv.get('HTTPPort')) {
    return `http://${kv.get('HTTPProxy')}:${kv.get('HTTPPort')}`;
  }
  if (kv.get('SOCKSEnable') === '1' && kv.get('SOCKSProxy') && kv.get('SOCKSPort')) {
    return `socks5h://${kv.get('SOCKSProxy')}:${kv.get('SOCKSPort')}`;
  }
  return null;
}

export async function detectMacOsSystemProxy(targetUrl) {
  if (process.platform !== 'darwin') return null;
  try {
    const { stdout } = await execFileAsync('/usr/sbin/scutil', ['--proxy'], { timeout: 2000 });
    return parseScutilProxyOutput(stdout, targetUrl);
  } catch {
    return null;
  }
}

function normalizeProxyEntry(rawVal, defaultScheme = 'http') {
  if (typeof rawVal !== 'string') return null;
  const trimmed = rawVal.trim().replace(/^"+|"+$/g, '');
  if (!trimmed) return null;
  if (/^[a-z0-9+.-]+:\/\//i.test(trimmed)) {
    return trimmed;
  }
  const scheme = defaultScheme === 'socks' ? 'socks5h' : defaultScheme;
  return `${scheme}://${trimmed}`;
}

export function parseWindowsRegProxyOutput(text, targetUrl) {
  if (typeof text !== 'string' || !text.trim()) return null;
  let parsedUrl;
  try {
    parsedUrl = new URL(targetUrl);
  } catch {
    return null;
  }
  if (isLoopbackHostname(parsedUrl.hostname)) return null;

  let proxyEnable = '';
  let proxyServer = '';
  let proxyOverride = '';
  for (const rawLine of text.split(/\r?\n/)) {
    const m = /^\s*(ProxyEnable|ProxyServer|ProxyOverride)\s+REG_[A-Z_]+\s+(.+?)\s*$/i.exec(rawLine);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = m[2].trim();
    if (key === 'proxyenable') proxyEnable = val.toLowerCase();
    else if (key === 'proxyserver') proxyServer = val;
    else if (key === 'proxyoverride') proxyOverride = val;
  }

  if (proxyEnable !== '0x1' && proxyEnable !== '1') {
    return null;
  }
  if (!proxyServer) return null;

  if (proxyOverride) {
    for (const pat of proxyOverride.split(';')) {
      if (hostMatchesException(parsedUrl.hostname, pat)) {
        return null;
      }
    }
  }

  if (proxyServer.includes('=')) {
    const byProto = new Map();
    for (const seg of proxyServer.split(';')) {
      const eqIdx = seg.indexOf('=');
      if (eqIdx <= 0) continue;
      const proto = seg.slice(0, eqIdx).trim().toLowerCase();
      const addr = seg.slice(eqIdx + 1).trim();
      if (proto && addr) byProto.set(proto, addr);
    }
    const isHttps = parsedUrl.protocol === 'https:';
    if (isHttps && byProto.has('https')) {
      return normalizeProxyEntry(byProto.get('https'), 'http');
    }
    if (byProto.has('http')) {
      return normalizeProxyEntry(byProto.get('http'), 'http');
    }
    if (byProto.has('socks')) {
      return normalizeProxyEntry(byProto.get('socks'), 'socks');
    }
    return null;
  }

  return normalizeProxyEntry(proxyServer, 'http');
}

export async function detectWindowsSystemProxy(targetUrl) {
  if (process.platform !== 'win32') return null;
  try {
    const { stdout } = await execFileAsync(
      'reg.exe',
      ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'],
      { timeout: 2500, windowsHide: true }
    );
    return parseWindowsRegProxyOutput(stdout, targetUrl);
  } catch {
    return null;
  }
}

export async function detectSystemProxyUrl(targetUrl) {
  if (process.platform === 'darwin') return detectMacOsSystemProxy(targetUrl);
  if (process.platform === 'win32') return detectWindowsSystemProxy(targetUrl);
  return null;
}

function hasEnvProxy() {
  return Boolean(
    process.env.HTTPS_PROXY ||
      process.env.https_proxy ||
      process.env.HTTP_PROXY ||
      process.env.http_proxy ||
      process.env.ALL_PROXY ||
      process.env.all_proxy
  );
}

async function fetchViaCurl(url, { timeoutMs = 15000, headers = {}, destPath = null, onProgress = null } = {}) {
  const safeUrl = validateFeedUrl(url);
  const parsed = new URL(safeUrl);
  const protoFlag = parsed.protocol === 'http:' ? '=http,https' : '=https';
  const maxTimeSec = Math.max(5, Math.ceil(timeoutMs / 1000));
  const args = [
    '--fail',
    '--silent',
    '--show-error',
    '--location',
    '--max-redirs',
    '5',
    '--connect-timeout',
    String(Math.min(15, maxTimeSec)),
    '--max-time',
    String(maxTimeSec),
    '--proto',
    protoFlag,
  ];
  for (const [k, v] of Object.entries(headers || {})) {
    if (v !== undefined && v !== null) {
      args.push('-H', `${k}: ${String(v)}`);
    }
  }
  if (!hasEnvProxy()) {
    const sysProxy = await detectSystemProxyUrl(safeUrl);
    if (sysProxy) {
      args.push('--proxy', sysProxy);
    }
  }
  if (destPath) {
    args.push('--output', destPath);
  }
  args.push(safeUrl);
  const curlBin = process.platform === 'win32' ? 'curl.exe' : '/usr/bin/curl';

  if (destPath && typeof onProgress === 'function') {
    return new Promise((resolve, reject) => {
      const child = spawn(curlBin, args, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
      let stderr = '';
      child.stderr.on('data', (chunk) => {
        if (stderr.length < 4096) stderr += chunk.toString('utf8');
      });
      const poll = setInterval(() => {
        try {
          if (fs.existsSync(destPath)) {
            const st = fs.statSync(destPath);
            onProgress({ bytesDownloaded: st.size, totalBytes: null, percent: null });
          }
        } catch {}
      }, 250);
      poll.unref?.();
      child.once('error', (err) => {
        clearInterval(poll);
        reject(err);
      });
      child.once('close', (code) => {
        clearInterval(poll);
        if (code === 0) {
          resolve({ status: 200, ok: true });
        } else {
          const msg = stderr.trim() || `curl exited with code ${code}`;
          const err = new Error(redactText(msg));
          if (/22|404/.test(msg)) err.httpStatus = 404;
          reject(err);
        }
      });
    });
  }

  try {
    const { stdout } = await execFileAsync(curlBin, args, {
      timeout: timeoutMs + 2000,
      maxBuffer: 8 * 1024 * 1024,
      encoding: 'buffer',
      windowsHide: true,
    });
    return { status: 200, ok: true, buffer: stdout };
  } catch (err) {
    const stderr = err?.stderr ? Buffer.from(err.stderr).toString('utf8').trim() : err?.message || String(err);
    const wrapped = new Error(redactText(stderr));
    const statusMatch = /requested URL returned error:\s*(\d{3})/i.exec(stderr);
    if (statusMatch) wrapped.httpStatus = Number(statusMatch[1]);
    throw wrapped;
  }
}

export async function httpGetText(url, { timeoutMs = 15000, headers = {}, fetchImpl = null } = {}) {
  const safeUrl = validateFeedUrl(url);
  const reqHeaders = {
    Accept: 'application/json, text/plain;q=0.9, */*;q=0.1',
    'User-Agent': 'orca-prism-updater/1.1',
    ...headers,
  };

  if (typeof fetchImpl === 'function') {
    const res = await fetchImpl(safeUrl, {
      method: 'GET',
      headers: reqHeaders,
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status} fetching ${redactText(safeUrl)}`);
      err.httpStatus = res.status;
      throw err;
    }
    return await res.text();
  }

  const parsed = new URL(safeUrl);
  const supportsCurl = process.platform === 'darwin' || process.platform === 'win32';
  const useCurlFirst =
    supportsCurl && !isLoopbackHostname(parsed.hostname) && hasEnvProxy();

  if (!useCurlFirst && typeof fetch === 'function') {
    try {
      const res = await fetch(safeUrl, {
        method: 'GET',
        headers: reqHeaders,
        redirect: 'follow',
        signal: AbortSignal.timeout(Math.min(timeoutMs, 10000)),
      });
      if (res.url) validateFeedUrl(res.url);
      if (!res.ok) {
        const err = new Error(`HTTP ${res.status} fetching ${redactText(safeUrl)}`);
        err.httpStatus = res.status;
        throw err;
      }
      return await res.text();
    } catch (err) {
      if (err?.httpStatus && err.httpStatus >= 400 && err.httpStatus < 500) {
        throw err;
      }
      if (!supportsCurl || isLoopbackHostname(parsed.hostname)) {
        throw err;
      }
    }
  }

  const curlRes = await fetchViaCurl(safeUrl, { timeoutMs, headers: reqHeaders });
  return curlRes.buffer.toString('utf8');
}

export async function downloadAssetToFile(
  url,
  destPath,
  { timeoutMs = 120000, fetchImpl = null, onProgress = null } = {}
) {
  const safeUrl = validateFeedUrl(url);
  const reqHeaders = { 'User-Agent': 'orca-prism-updater/1.1' };

  const writeViaFetch = async () => {
    const res = await fetchImpl(safeUrl, {
      method: 'GET',
      headers: reqHeaders,
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.url) validateFeedUrl(res.url);
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status} downloading ${redactText(safeUrl)}`);
      err.httpStatus = res.status;
      throw err;
    }
    const contentLengthHeader = res.headers?.get?.('content-length');
    const totalBytes = contentLengthHeader ? Number(contentLengthHeader) : null;
    if (res.body && typeof res.body.getReader === 'function') {
      const reader = res.body.getReader();
      const ws = fs.createWriteStream(destPath);
      let bytesDownloaded = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.byteLength > 0) {
            bytesDownloaded += value.byteLength;
            await new Promise((resolve, reject) => {
              ws.write(Buffer.from(value), (e) => (e ? reject(e) : resolve()));
            });
            if (typeof onProgress === 'function') {
              const percent =
                totalBytes && Number.isFinite(totalBytes) && totalBytes > 0
                  ? Math.min(100, Math.round((bytesDownloaded / totalBytes) * 100))
                  : null;
              onProgress({ bytesDownloaded, totalBytes, percent });
            }
          }
        }
        await new Promise((resolve, reject) => ws.end((e) => (e ? reject(e) : resolve())));
      } catch (err) {
        ws.destroy();
        throw err;
      }
    } else {
      const buf = Buffer.from(await res.arrayBuffer());
      fs.writeFileSync(destPath, buf);
      if (typeof onProgress === 'function') {
        onProgress({ bytesDownloaded: buf.length, totalBytes: buf.length, percent: 100 });
      }
    }
  };

  if (typeof fetchImpl === 'function') {
    await writeViaFetch();
    return;
  }

  const parsed = new URL(safeUrl);
  const supportsCurl = process.platform === 'darwin' || process.platform === 'win32';
  const useCurlFirst =
    supportsCurl && !isLoopbackHostname(parsed.hostname) && hasEnvProxy();

  if (!useCurlFirst && typeof fetch === 'function') {
    try {
      const res = await fetch(safeUrl, {
        method: 'GET',
        headers: reqHeaders,
        redirect: 'follow',
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.url) validateFeedUrl(res.url);
      if (!res.ok) {
        const err = new Error(`HTTP ${res.status} downloading ${redactText(safeUrl)}`);
        err.httpStatus = res.status;
        throw err;
      }
      const totalBytes = Number(res.headers?.get?.('content-length') || 0) || null;
      const reader = res.body?.getReader?.();
      if (reader) {
        const ws = fs.createWriteStream(destPath);
        let bytesDownloaded = 0;
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value && value.byteLength > 0) {
              bytesDownloaded += value.byteLength;
              await new Promise((resolve, reject) => {
                ws.write(Buffer.from(value), (e) => (e ? reject(e) : resolve()));
              });
              if (typeof onProgress === 'function') {
                onProgress({
                  bytesDownloaded,
                  totalBytes,
                  percent: totalBytes ? Math.min(100, Math.round((bytesDownloaded / totalBytes) * 100)) : null,
                });
              }
            }
          }
          await new Promise((resolve, reject) => ws.end((e) => (e ? reject(e) : resolve())));
        } catch (err) {
          ws.destroy();
          throw err;
        }
        return;
      }
      const buf = Buffer.from(await res.arrayBuffer());
      fs.writeFileSync(destPath, buf);
      return;
    } catch (err) {
      if (err?.httpStatus && err.httpStatus >= 400 && err.httpStatus < 500) {
        throw err;
      }
      if (!supportsCurl || isLoopbackHostname(parsed.hostname)) {
        throw err;
      }
    }
  }

  await fetchViaCurl(safeUrl, { timeoutMs, headers: reqHeaders, destPath, onProgress });
}

export function parseSha256SumsText(text) {
  const map = new Map();
  if (typeof text !== 'string') return map;
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([a-f0-9]{64})\s+\*?(.+?)\s*$/i.exec(line);
    if (m) {
      const hex = m[1].toLowerCase();
      const name = path.basename(m[2].trim());
      map.set(name, hex);
    }
  }
  return map;
}

function normalizeAssetEntry(raw, kind, github = false) {
  if (!raw || typeof raw !== 'object') return null;
  const browserUrl = typeof raw.browser_download_url === 'string' ? raw.browser_download_url.trim() : '';
  const urlField = typeof raw.url === 'string' ? raw.url.trim() : '';
  const rawUrl = github ? browserUrl || urlField : urlField || browserUrl;
  if (!rawUrl) return null;
  const url = validateFeedUrl(rawUrl);
  const shaRaw = typeof raw.sha256 === 'string' ? raw.sha256.trim() : '';
  const digestMatch = typeof raw.digest === 'string' ? /^sha256:([a-f0-9]{64})$/i.exec(raw.digest.trim()) : null;
  const shaHex = SHA256_RE.test(shaRaw)
    ? shaRaw.toLowerCase()
    : digestMatch
      ? digestMatch[1].toLowerCase()
      : null;
  return {
    kind,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : path.basename(new URL(url).pathname),
    url,
    sha256: shaHex,
    size: Number.isFinite(Number(raw.size)) && Number(raw.size) > 0 ? Number(raw.size) : null,
  };
}

function matchesRelease(release, includePrereleases) {
  if (!release || release.draft || typeof release.tag_name !== 'string') return false;
  const version = parseSemver(release.tag_name.trim().replace(/^v/i, ''));
  return Boolean(version && (includePrereleases || (!release.prerelease && !version.prerelease.length)));
}

export function parseManifestPayload(payload, { includePrereleases = false, shaMap = null } = {}) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Empty or invalid update manifest payload');
  }

  // Case 1: latest.json schema
  if (typeof payload.version === 'string' && payload.assets && !Array.isArray(payload.assets)) {
    const ver = payload.version.trim().replace(/^v/i, '');
    if (!parseSemver(ver)) {
      throw new Error(`Invalid manifest version: "${payload.version}"`);
    }
    if (!includePrereleases && (payload.prerelease || parseSemver(ver).prerelease.length)) {
      throw new Error('No matching stable release found');
    }
    const assetsObj = payload.assets || {};
    const macosAppZip = normalizeAssetEntry(assetsObj.macosAppZip, 'macosAppZip');
    const runtimeTarball = normalizeAssetEntry(assetsObj.runtimeTarball, 'runtimeTarball');
    const macosDmg = normalizeAssetEntry(assetsObj.macosDmg, 'macosDmg');
    const windowsZip = normalizeAssetEntry(assetsObj.windowsZip, 'windowsZip');
    const windowsInstaller = normalizeAssetEntry(assetsObj.windowsInstaller, 'windowsInstaller');
    let releaseUrl = '';
    if (typeof payload.releaseUrl === 'string' && payload.releaseUrl.trim()) {
      try {
        releaseUrl = validateFeedUrl(payload.releaseUrl.trim());
      } catch {
        releaseUrl = '';
      }
    }
    return {
      schemaVersion: Number(payload.schemaVersion) || 1,
      version: ver,
      tag: typeof payload.tag === 'string' ? payload.tag : `v${ver}`,
      publishedAt: typeof payload.publishedAt === 'string' ? payload.publishedAt : null,
      notes: typeof payload.notes === 'string' ? payload.notes : '',
      releaseUrl,
      assets: {
        macosAppZip,
        runtimeTarball,
        macosDmg,
        windowsZip,
        windowsInstaller,
      },
    };
  }

  // Case 2: GitHub Releases API (single release or array of releases)
  let release = payload;
  if (Array.isArray(payload)) {
    release = payload.find((r) => matchesRelease(r, includePrereleases));
    if (!release) {
      throw new Error('No matching GitHub release found');
    }
  }
  if (typeof release.tag_name !== 'string' || !release.tag_name.trim()) {
    throw new Error('GitHub release payload missing tag_name');
  }
  const ver = release.tag_name.trim().replace(/^v/i, '');
  if (!parseSemver(ver)) {
    throw new Error(`Invalid release tag version: "${release.tag_name}"`);
  }

  if (!matchesRelease(release, includePrereleases)) throw new Error('No matching GitHub release found');
  const assetsList = Array.isArray(release.assets) ? release.assets : [];
  const lookupSha = (assetName, entry) => {
    if (entry?.sha256) return entry.sha256;
    if (shaMap && assetName && shaMap.has(assetName)) return shaMap.get(assetName);
    return null;
  };

  let macosAppZip = null;
  let runtimeTarball = null;
  let macosDmg = null;
  let windowsZip = null;
  let windowsInstaller = null;
  for (const rawAsset of assetsList) {
    if (!rawAsset || typeof rawAsset !== 'object') continue;
    const name = String(rawAsset.name || '');
    const lower = name.toLowerCase();
    if (!windowsInstaller && lower.endsWith('.exe') && (lower.includes('win') || lower.includes('setup') || lower.includes('orca-prism'))) {
      windowsInstaller = normalizeAssetEntry(rawAsset, 'windowsInstaller', true);
      if (windowsInstaller) windowsInstaller.sha256 = lookupSha(windowsInstaller.name, windowsInstaller);
    } else if (!windowsZip && lower.endsWith('.zip') && (lower.includes('win') || lower.includes('windows'))) {
      windowsZip = normalizeAssetEntry(rawAsset, 'windowsZip', true);
      if (windowsZip) windowsZip.sha256 = lookupSha(windowsZip.name, windowsZip);
    } else if (!macosAppZip && lower.endsWith('.zip') && !lower.includes('win') && (lower.includes('macos') || lower.includes('darwin') || lower.includes('app') || lower.includes('orca-prism'))) {
      macosAppZip = normalizeAssetEntry(rawAsset, 'macosAppZip', true);
      if (macosAppZip) macosAppZip.sha256 = lookupSha(macosAppZip.name, macosAppZip);
    } else if (!runtimeTarball && (lower.endsWith('.tar.gz') || lower.endsWith('.tgz')) && lower.includes('runtime')) {
      runtimeTarball = normalizeAssetEntry(rawAsset, 'runtimeTarball', true);
      if (runtimeTarball) runtimeTarball.sha256 = lookupSha(runtimeTarball.name, runtimeTarball);
    } else if (!macosDmg && lower.endsWith('.dmg')) {
      macosDmg = normalizeAssetEntry(rawAsset, 'macosDmg', true);
      if (macosDmg) macosDmg.sha256 = lookupSha(macosDmg.name, macosDmg);
    }
  }

  let releaseUrl = '';
  if (typeof release.html_url === 'string' && release.html_url.trim()) {
    try {
      releaseUrl = validateFeedUrl(release.html_url.trim());
    } catch {
      releaseUrl = '';
    }
  }

  return {
    schemaVersion: 1,
    version: ver,
    tag: release.tag_name.trim(),
    publishedAt: typeof release.published_at === 'string' ? release.published_at : null,
    notes: typeof release.body === 'string' ? release.body : '',
    releaseUrl,
    assets: {
      macosAppZip,
      runtimeTarball,
      macosDmg,
      windowsZip,
      windowsInstaller,
    },
  };
}

export function selectPreferredAsset(manifest, platform = process.platform) {
  if (!manifest || !manifest.assets) return null;
  if (platform === 'darwin') {
    return manifest.assets.macosAppZip || manifest.assets.runtimeTarball || null;
  }
  if (platform === 'win32') {
    return manifest.assets.windowsZip || manifest.assets.runtimeTarball || null;
  }
  return manifest.assets.runtimeTarball || manifest.assets.macosAppZip || null;
}

export async function fetchManifest(config = {}, options = {}) {
  const cfg = mergeConfig(config);
  const feeds = resolveFeedUrls(cfg);
  const timeoutMs = Number(options.timeoutMs) || 15000;
  let lastErr = null;

  for (let i = 0; i < feeds.length; i += 1) {
    const feed = feeds[i];
    try {
      const rawText = await httpGetText(feed.url, { timeoutMs, fetchImpl: options.fetchImpl });
      const parsedJson = JSON.parse(rawText);

      // If GitHub API release has SHA256SUMS.txt asset and assets lack inline sha256, fetch SHA256SUMS.txt
      let shaMap = null;
      const candidateRelease = Array.isArray(parsedJson)
        ? parsedJson.find((r) => matchesRelease(r, cfg.includePrereleases))
        : parsedJson;
      if (matchesRelease(candidateRelease, cfg.includePrereleases) && Array.isArray(candidateRelease.assets)) {
        const sumsAsset = candidateRelease.assets.find(
          (a) => a && typeof a.name === 'string' && a.name.toLowerCase() === 'sha256sums.txt'
        );
        if (sumsAsset && typeof sumsAsset.browser_download_url === 'string') {
          try {
            const sumsText = await httpGetText(sumsAsset.browser_download_url, {
              timeoutMs,
              fetchImpl: options.fetchImpl,
            });
            shaMap = parseSha256SumsText(sumsText);
          } catch {}
        }
      }

      const manifest = parseManifestPayload(parsedJson, {
        includePrereleases: cfg.includePrereleases,
        shaMap,
      });
      return {
        manifest,
        feedUrl: feed.url,
        feedKind: feed.kind,
      };
    } catch (err) {
      lastErr = err;
      const isNotFound = err?.httpStatus === 404 || /\b404\b/.test(String(err?.message || ''));
      if (i < feeds.length - 1 && (feed.kind === 'latest-json' || isNotFound)) {
        continue;
      }
      if (i === feeds.length - 1) {
        throw err;
      }
    }
  }
  throw lastErr || new Error('Failed to fetch update manifest');
}

export async function checkForUpdates({
  config = null,
  configPath = null,
  appSupportDir = null,
  currentVersion = null,
  fetchImpl = null,
  timeoutMs = 15000,
  onStateChange = null,
  persist = true,
} = {}) {
  const effectiveSupportDir = appSupportDir ? path.resolve(appSupportDir) : null;
  const cfg = config ? mergeConfig(config) : loadConfig(configPath || getConfigPath());
  const curVer = currentVersion || getInstalledAppVersion(effectiveSupportDir);
  const prevState = persist ? readUpdateState(effectiveSupportDir, { currentVersion: curVer, autoCheckUpdates: cfg.autoCheckUpdates }) : createDefaultUpdateState({ currentVersion: curVer, autoCheckUpdates: cfg.autoCheckUpdates });

  const checkingState = normalizeUpdateState(
    {
      ...prevState,
      status: 'checking',
      currentVersion: curVer,
      autoCheckUpdates: cfg.autoCheckUpdates,
      error: null,
      progress: null,
    },
    { currentVersion: curVer, autoCheckUpdates: cfg.autoCheckUpdates }
  );
  if (persist) writeUpdateState(effectiveSupportDir, checkingState);
  onStateChange?.(checkingState);

  const checkedAt = new Date().toISOString();
  try {
    const { manifest } = await fetchManifest(cfg, { fetchImpl, timeoutMs });
    const hasUpdate = isNewerVersion(manifest.version, curVer);
    const asset = selectPreferredAsset(manifest);
    const nextState = normalizeUpdateState(
      {
        ...prevState,
        status: hasUpdate ? 'available' : 'up-to-date',
        currentVersion: curVer,
        latestVersion: manifest.version,
        hasUpdate,
        notes: manifest.notes || '',
        releaseUrl: manifest.releaseUrl || '',
        publishedAt: manifest.publishedAt || null,
        asset,
        checkedAt,
        progress: null,
        error: null,
        autoCheckUpdates: cfg.autoCheckUpdates,
      },
      { currentVersion: curVer, autoCheckUpdates: cfg.autoCheckUpdates }
    );
    if (persist) writeUpdateState(effectiveSupportDir, nextState);
    onStateChange?.(nextState);
    return {
      ...nextState,
      ok: true,
      manifest,
    };
  } catch (err) {
    const errMsg = redactText(err?.message || String(err));
    const errState = normalizeUpdateState(
      {
        ...prevState,
        status: 'error',
        currentVersion: curVer,
        checkedAt,
        progress: null,
        error: errMsg,
        autoCheckUpdates: cfg.autoCheckUpdates,
      },
      { currentVersion: curVer, autoCheckUpdates: cfg.autoCheckUpdates }
    );
    if (persist) writeUpdateState(effectiveSupportDir, errState);
    onStateChange?.(errState);
    return {
      ...errState,
      ok: false,
      manifest: null,
    };
  }
}

export function validateArchiveEntryPaths(entries) {
  for (const rawEntry of entries) {
    const entry = String(rawEntry || '');
    if (!entry) continue;
    if (entry.includes('\0') || entry.includes('\\')) {
      throw new Error(`Unsafe archive entry rejected: ${entry}`);
    }
    if (entry.startsWith('/')) {
      throw new Error(`Absolute archive path rejected: ${entry}`);
    }
    const segments = entry.split('/').filter(Boolean);
    if (segments.includes('..')) {
      throw new Error(`Path traversal archive entry rejected: ${entry}`);
    }
  }
}

function assertNoSymlinkEscapes(rootDir) {
  const realRoot = fs.realpathSync(rootDir);
  const stack = [rootDir];
  while (stack.length > 0) {
    const dir = stack.pop();
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const ent of entries) {
      const full = path.join(dir, ent.name);
      const lst = fs.lstatSync(full);
      if (lst.isSymbolicLink()) {
        const linkTarget = fs.readlinkSync(full);
        if (path.isAbsolute(linkTarget)) {
          throw new Error(`Absolute symlink rejected in archive: ${full} -> ${linkTarget}`);
        }
        const resolved = path.resolve(path.dirname(full), linkTarget);
        if (resolved !== realRoot && !resolved.startsWith(realRoot + path.sep)) {
          throw new Error(`Symlink escape rejected in archive: ${full} -> ${linkTarget}`);
        }
      } else if (lst.isDirectory()) {
        stack.push(full);
      }
    }
  }
}

async function listZipEntries(archivePath) {
  if (process.platform === 'win32') {
    const psZip = path.resolve(archivePath).replace(/'/g, "''");
    const psScript = `
Add-Type -AssemblyName System.IO.Compression.FileSystem
$z = [System.IO.Compression.ZipFile]::OpenRead('${psZip}')
try {
  foreach ($e in $z.Entries) { Write-Output $e.FullName }
} finally {
  $z.Dispose()
}
`.trim();
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psScript],
      { timeout: 30000, maxBuffer: 16 * 1024 * 1024, windowsHide: true }
    );
    return stdout.split(/\r?\n/).filter(Boolean);
  }
  const { stdout } = await execFileAsync('unzip', ['-Z1', archivePath], {
    timeout: 30000,
    maxBuffer: 16 * 1024 * 1024,
  });
  return stdout.split(/\r?\n/).filter(Boolean);
}

async function extractZipArchive(archivePath, extractDir) {
  if (process.platform === 'win32') {
    const psZip = path.resolve(archivePath).replace(/'/g, "''");
    const psDst = path.resolve(extractDir).replace(/'/g, "''");
    const psScript = `
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::ExtractToDirectory('${psZip}', '${psDst}')
`.trim();
    await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psScript],
      { timeout: 60000, windowsHide: true }
    );
    return;
  }
  if (process.platform === 'darwin') {
    await execFileAsync('ditto', ['-x', '-k', archivePath, extractDir], { timeout: 60000 });
    return;
  }
  await execFileAsync('unzip', ['-q', archivePath, '-d', extractDir], { timeout: 60000 });
}

export function detectExtractedWindowsAppLayout(extractDir) {
  const candidates = [extractDir];
  const subDirs = [];
  try {
    for (const ent of fs.readdirSync(extractDir, { withFileTypes: true })) {
      if (ent.isDirectory() && !ent.name.startsWith('.')) {
        const sub = path.join(extractDir, ent.name);
        candidates.push(sub);
        subDirs.push(sub);
      }
    }
    if (subDirs.length === 1) {
      for (const ent of fs.readdirSync(subDirs[0], { withFileTypes: true })) {
        if (ent.isDirectory() && !ent.name.startsWith('.')) {
          candidates.push(path.join(subDirs[0], ent.name));
        }
      }
    }
  } catch {}
  for (const cand of candidates) {
    const exePath = path.join(cand, 'OrcaPrism.exe');
    const rtDir = path.join(cand, 'runtime');
    if (
      fs.existsSync(exePath) &&
      fs.statSync(exePath).isFile() &&
      fs.existsSync(path.join(rtDir, 'bin', 'orca-prism.mjs')) &&
      fs.existsSync(path.join(rtDir, 'src', 'daemon.mjs')) &&
      fs.existsSync(path.join(rtDir, 'package.json'))
    ) {
      return { extractedWinAppDir: cand, runtimeDir: rtDir };
    }
  }
  return null;
}

async function inspectAndExtractArchive(archivePath, extractDir, assetName) {
  fs.mkdirSync(extractDir, { recursive: true });
  const lower = String(assetName || archivePath).toLowerCase();
  if (lower.endsWith('.zip')) {
    const entries = await listZipEntries(archivePath);
    if (entries.length === 0) {
      throw new Error('Zip archive is empty');
    }
    validateArchiveEntryPaths(entries);
    await extractZipArchive(archivePath, extractDir);
    assertNoSymlinkEscapes(extractDir);
    if (process.platform === 'darwin') {
      await execFileAsync('xattr', ['-crs', extractDir], { timeout: 15000 }).catch(() => {});
    }

    let extractedApp = null;
    const directApp = path.join(extractDir, 'Orca Prism.app');
    if (fs.existsSync(directApp) && fs.statSync(directApp).isDirectory()) {
      extractedApp = directApp;
    } else if (fs.existsSync(path.join(extractDir, 'Contents', 'MacOS', 'launch'))) {
      extractedApp = extractDir;
    } else {
      for (const ent of fs.readdirSync(extractDir, { withFileTypes: true })) {
        if (ent.isDirectory() && ent.name.endsWith('.app') && ent.name !== 'Orca.app') {
          extractedApp = path.join(extractDir, ent.name);
          break;
        }
      }
    }

    if (extractedApp) {
      const launchBin = path.join(extractedApp, 'Contents', 'MacOS', 'launch');
      const runtimeDir = path.join(extractedApp, 'Contents', 'Resources', 'runtime');
      if (!fs.existsSync(launchBin) || !fs.existsSync(path.join(runtimeDir, 'bin', 'orca-prism.mjs'))) {
        throw new Error('Extracted Orca Prism.app is missing required runtime files');
      }
      if (!fs.existsSync(path.join(runtimeDir, 'src', 'daemon.mjs')) || !fs.existsSync(path.join(runtimeDir, 'package.json'))) {
        throw new Error('Extracted Orca Prism.app runtime is incomplete');
      }
      if (process.platform === 'darwin') {
        await execFileAsync('codesign', ['--verify', '--deep', '--strict', extractedApp], { timeout: 20000 });
      }
      return { kind: 'app-zip', extractedApp, extractedWinAppDir: null, runtimeDir };
    }

    const winLayout = detectExtractedWindowsAppLayout(extractDir);
    if (winLayout) {
      return {
        kind: 'win-zip',
        extractedApp: null,
        extractedWinAppDir: winLayout.extractedWinAppDir,
        runtimeDir: winLayout.runtimeDir,
      };
    }

    let topEntries = [];
    try {
      topEntries = fs.readdirSync(extractDir);
    } catch {}
    throw new Error(
      `Extracted zip does not contain Orca Prism.app or Windows OrcaPrism.exe runtime (top-level: ${topEntries.join(', ') || 'empty'})`
    );
  }

  if (lower.endsWith('.tar.gz') || lower.endsWith('.tgz')) {
    const { stdout } = await execFileAsync('tar', ['-tzf', archivePath], {
      timeout: 30000,
      maxBuffer: 16 * 1024 * 1024,
    });
    const entries = stdout.split(/\r?\n/).filter(Boolean);
    if (entries.length === 0) {
      throw new Error('Tarball archive is empty');
    }
    validateArchiveEntryPaths(entries);
    await execFileAsync('tar', ['-xzf', archivePath, '-C', extractDir], { timeout: 60000 });
    assertNoSymlinkEscapes(extractDir);

    let runtimeDir = extractDir;
    if (!fs.existsSync(path.join(runtimeDir, 'bin', 'orca-prism.mjs'))) {
      const subDirs = fs
        .readdirSync(extractDir, { withFileTypes: true })
        .filter((d) => d.isDirectory() && !d.name.startsWith('.'));
      if (subDirs.length === 1) {
        const cand = path.join(extractDir, subDirs[0].name);
        if (fs.existsSync(path.join(cand, 'bin', 'orca-prism.mjs'))) {
          runtimeDir = cand;
        }
      }
    }
    if (
      !fs.existsSync(path.join(runtimeDir, 'bin', 'orca-prism.mjs')) ||
      !fs.existsSync(path.join(runtimeDir, 'src', 'daemon.mjs')) ||
      !fs.existsSync(path.join(runtimeDir, 'vendor')) ||
      !fs.existsSync(path.join(runtimeDir, 'package.json'))
    ) {
      throw new Error('Extracted runtime tarball is missing required runtime files');
    }
    return { kind: 'runtime-tarball', extractedApp: null, runtimeDir };
  }

  throw new Error(`Unsupported update archive format: ${assetName || archivePath}`);
}

function isHostOrcaBundle(bundlePath) {
  const base = path.basename(path.resolve(bundlePath)).toLowerCase();
  return base === 'orca.app';
}

function isHostOrcaWindowsDir(dirPath) {
  try {
    const abs = path.resolve(dirPath);
    if (!fs.existsSync(abs)) return false;
    for (const ent of fs.readdirSync(abs)) {
      if (ent.toLowerCase() === 'orca.exe') return true;
    }
  } catch {}
  return false;
}

export function resolveTargetWindowsAppDirs(explicitWinAppDirs = undefined, { env = process.env, homeDir = os.homedir() } = {}) {
  if (Array.isArray(explicitWinAppDirs)) {
    const out = [];
    const seen = new Set();
    for (const p of explicitWinAppDirs) {
      if (typeof p !== 'string' || !p.trim()) continue;
      const abs = path.resolve(p.trim());
      if (isHostOrcaWindowsDir(abs)) {
        throw new Error(`Refusing to modify host Orca.exe directory: ${abs}`);
      }
      if (!seen.has(abs) && fs.existsSync(abs)) {
        seen.add(abs);
        out.push(abs);
      }
    }
    return out;
  }

  const localAppData =
    (typeof env?.LOCALAPPDATA === 'string' && env.LOCALAPPDATA.trim()) ||
    path.join(homeDir, 'AppData', 'Local');
  const candidates = [
    env?.ORCA_PRISM_WIN_APP_DIR,
    path.join(localAppData, 'Orca Prism'),
  ].filter((p) => typeof p === 'string' && p.trim());

  const seenReal = new Set();
  const resolved = [];
  for (const cand of candidates) {
    const abs = path.resolve(cand.trim());
    if (isHostOrcaWindowsDir(abs)) continue;
    if (!fs.existsSync(abs) || !isWritableDir(abs)) continue;
    let real = abs;
    try {
      real = fs.realpathSync(abs);
    } catch {}
    if (seenReal.has(real)) continue;
    seenReal.add(real);
    resolved.push(abs);
  }
  return resolved;
}

function isWritableDir(dirPath) {
  try {
    if (!fs.existsSync(dirPath) || !fs.statSync(dirPath).isDirectory()) return false;
    fs.accessSync(dirPath, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

export function resolveTargetAppBundles(explicitAppBundlePaths = undefined, { env = process.env, homeDir = os.homedir() } = {}) {
  if (Array.isArray(explicitAppBundlePaths)) {
    const out = [];
    const seen = new Set();
    for (const p of explicitAppBundlePaths) {
      if (typeof p !== 'string' || !p.trim()) continue;
      const abs = path.resolve(p.trim());
      if (isHostOrcaBundle(abs)) {
        throw new Error(`Refusing to modify host Orca.app: ${abs}`);
      }
      if (!seen.has(abs) && fs.existsSync(abs)) {
        seen.add(abs);
        out.push(abs);
      }
    }
    return out;
  }

  const candidates = [
    env?.ORCA_PRISM_APP_BUNDLE,
    '/Applications/Orca Prism.app',
    path.join(homeDir, 'Applications', 'Orca Prism.app'),
  ].filter((p) => typeof p === 'string' && p.trim());

  const seenReal = new Set();
  const resolved = [];
  for (const cand of candidates) {
    const abs = path.resolve(cand.trim());
    if (isHostOrcaBundle(abs)) continue;
    if (!fs.existsSync(abs) || !isWritableDir(abs) || !isWritableDir(path.dirname(abs))) continue;
    let real = abs;
    try {
      real = fs.realpathSync(abs);
    } catch {}
    if (seenReal.has(real)) continue;
    seenReal.add(real);
    resolved.push(abs);
  }
  return resolved;
}

function copyTree(src, dest) {
  fs.cpSync(src, dest, { recursive: true, verbatimSymlinks: true });
}

function swapItemAtomic(srcPath, destPath) {
  const parent = path.dirname(destPath);
  const base = path.basename(destPath);
  const staging = path.join(parent, `.staging.${base}.${process.pid}.${Date.now()}`);
  const oldTmp = path.join(parent, `.old.${base}.${process.pid}.${Date.now()}`);
  fs.rmSync(staging, { recursive: true, force: true });
  fs.rmSync(oldTmp, { recursive: true, force: true });

  copyTree(srcPath, staging);
  const hadOld = fs.existsSync(destPath);
  if (hadOld) {
    fs.renameSync(destPath, oldTmp);
  }
  try {
    fs.renameSync(staging, destPath);
  } catch (err) {
    if (hadOld && fs.existsSync(oldTmp) && !fs.existsSync(destPath)) {
      try {
        fs.renameSync(oldTmp, destPath);
      } catch {}
    }
    fs.rmSync(staging, { recursive: true, force: true });
    throw err;
  }
  if (hadOld && fs.existsSync(oldTmp)) {
    fs.rmSync(oldTmp, { recursive: true, force: true });
  }
}

function sanitizeVersionTag(ver) {
  return String(ver || 'unknown').replace(/[^A-Za-z0-9._-]/g, '_');
}

function pruneOldBackups(backupsRoot, keepCount = 3) {
  try {
    if (!fs.existsSync(backupsRoot)) return;
    const dirs = fs
      .readdirSync(backupsRoot, { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name.startsWith('pre-update-'))
      .map((d) => {
        const full = path.join(backupsRoot, d.name);
        let mtime = 0;
        try {
          mtime = fs.statSync(full).mtimeMs;
        } catch {}
        return { name: d.name, full, mtime };
      })
      .sort((a, b) => b.mtime - a.mtime);

    for (let i = keepCount; i < dirs.length; i += 1) {
      fs.rmSync(dirs[i].full, { recursive: true, force: true });
    }
  } catch {}
}

export function triggerDetachedDaemonRestart(opts = {}) {
  if (process.env.ORCA_PRISM_NO_LAUNCHCTL === '1' || process.env.ORCA_PRISM_NO_RESTART === '1') {
    return false;
  }
  if (process.platform === 'darwin') {
    const uid = typeof process.getuid === 'function' ? process.getuid() : '';
    const service = `gui/${uid}/${LAUNCH_AGENT_LABEL}`;
    const cmd = `sleep 0.45; /bin/launchctl kickstart -k "${service}" >/dev/null 2>&1 || true`;
    try {
      const child = spawn('/bin/sh', ['-c', cmd], {
        detached: true,
        stdio: 'ignore',
      });
      child.unref();
      return true;
    } catch {
      return false;
    }
  }
  if (process.platform === 'win32') {
    const appSupportDir = path.resolve(opts.appSupportDir || getAppSupportDir({ platform: 'win32' }));
    const configPath = path.resolve(opts.configPath || path.join(appSupportDir, 'config.json'));
    const lockPath = path.join(appSupportDir, 'daemon.lock');
    const cliEntry = path.join(appSupportDir, 'bin', 'orca-prism.mjs');
    if (!fs.existsSync(cliEntry)) return false;

    let runtime = null;
    try {
      const cfg = loadConfig(configPath);
      const orcaExePath = discoverOrcaExe({ config: cfg, platform: 'win32' });
      runtime = resolveWindowsNodeRuntime({ orcaExePath });
    } catch {}
    if (!runtime) return false;

    const stopWatch = String.raw`
$ErrorActionPreference = "Stop"
$LockFile = $env:PRISM_LOCK_FILE
$CliEntry = $env:PRISM_CLI_ENTRY
function Test-PrismWatch($ProcessInfo, [string]$CliEntry) {
  if ($ProcessInfo.Name -notin @("node.exe", "Orca.exe")) { return $false }
  $cli = [regex]::Escape([IO.Path]::GetFullPath($CliEntry))
  $arg = if ($CliEntry -match '\s') { '"' + $cli + '"' } else { '(?:"' + $cli + '"|' + $cli + ')' }
  $pattern = '^\s*(?:"[^"]+"|[^"\s]+)\s+' + $arg + '\s+(?:"watch"|watch)(?:\s|$)'
  return ([string]$ProcessInfo.CommandLine -match $pattern)
}
$LockData = Get-Content -Raw -LiteralPath $LockFile | ConvertFrom-Json
$DaemonPid = [int]$LockData.pid
if ($DaemonPid -le 0 -or $DaemonPid -eq $PID) { throw "Invalid Orca Prism daemon PID" }
$target = Get-Process -Id $DaemonPid -ErrorAction SilentlyContinue
if ($target) {
  # Pin the process handle before checking its command line to avoid PID reuse.
  $null = $target.Handle
  $info = Get-CimInstance Win32_Process -Filter "ProcessId=$DaemonPid" -ErrorAction Stop
  if (-not (Test-PrismWatch $info $CliEntry) -or $target.HasExited -or
      $target.StartTime.ToUniversalTime() -gt ([DateTimeOffset]::Parse($LockData.startedAt)).UtcDateTime) {
    throw "Cannot verify Orca Prism watch process $DaemonPid"
  }
  $target.Kill()
  if (-not $target.WaitForExit(2500)) { throw "Orca Prism watch did not exit" }
}
`;
    const helperCode = `
const fs = require('fs');
const { spawn, execFileSync } = require('child_process');
const lockPath = process.argv[1];
const rtBin = process.argv[2];
const cliEntry = process.argv[3];
const cfgPath = process.argv[4];
const appSupportDir = process.argv[5];
const useElectron = process.argv[6] === '1';

setTimeout(() => {
  try {
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ${JSON.stringify(stopWatch)}], {
      env: { ...process.env, PRISM_LOCK_FILE: lockPath, PRISM_CLI_ENTRY: cliEntry },
      windowsHide: true,
      timeout: 10000,
      stdio: 'pipe',
    });
  } catch {
    fs.appendFileSync(require('path').join(appSupportDir, 'daemon.log'),
      'Restart aborted: cannot verify or stop the locked Orca Prism watch process.\\n');
    return;
  }
  const childEnv = { ...process.env, ORCA_PRISM_APP_SUPPORT: appSupportDir, ORCA_PRISM_HOME: appSupportDir };
  if (useElectron) childEnv.ELECTRON_RUN_AS_NODE = '1';
  else delete childEnv.ELECTRON_RUN_AS_NODE;
  const child = spawn(rtBin, [cliEntry, 'watch', '--config', cfgPath], {
    env: childEnv,
    detached: true,
    windowsHide: true,
    stdio: 'ignore',
  });
  child.unref();
}, 400);
`;
    try {
      const childEnv = { ...process.env };
      if (runtime.usingElectronFallback) childEnv.ELECTRON_RUN_AS_NODE = '1';
      else delete childEnv.ELECTRON_RUN_AS_NODE;
      const child = spawn(
        runtime.command,
        [
          '-e',
          helperCode,
          lockPath,
          runtime.command,
          cliEntry,
          configPath,
          appSupportDir,
          runtime.usingElectronFallback ? '1' : '0',
        ],
        {
          env: childEnv,
          detached: true,
          windowsHide: true,
          stdio: 'ignore',
        }
      );
      child.unref();
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export async function applyUpdate({
  config = null,
  configPath = null,
  appSupportDir = null,
  appBundlePaths = undefined,
  winAppDirs = undefined,
  currentVersion = null,
  checkResult = null,
  force = false,
  noRestart = false,
  restartDaemon = null,
  onProgress = null,
  fetchImpl = null,
  timeoutMs = 120000,
  shortcutPaths = undefined,
  failHookForTest = null,
} = {}) {
  const effectiveSupportDir = path.resolve(appSupportDir || getAppSupportDir());
  const effectiveConfigPath = configPath || path.join(effectiveSupportDir, 'config.json');
  const cfg = config
    ? mergeConfig(config)
    : loadConfig(fs.existsSync(effectiveConfigPath) ? effectiveConfigPath : getConfigPath());
  const curVer = currentVersion || getInstalledAppVersion(effectiveSupportDir);

  let state = readUpdateState(effectiveSupportDir, {
    currentVersion: curVer,
    autoCheckUpdates: cfg.autoCheckUpdates,
  });

  const emitState = (patch) => {
    state = writeUpdateState(effectiveSupportDir, {
      ...state,
      ...patch,
      currentVersion: patch.currentVersion || state.currentVersion || curVer,
      autoCheckUpdates: cfg.autoCheckUpdates,
    });
    onProgress?.(state);
    return state;
  };

  let resolvedCheck = checkResult;
  if (!resolvedCheck || !resolvedCheck.manifest) {
    const chk = await checkForUpdates({
      config: cfg,
      configPath: effectiveConfigPath,
      appSupportDir: effectiveSupportDir,
      currentVersion: curVer,
      fetchImpl,
      timeoutMs: Math.min(timeoutMs, 20000),
      onStateChange: (st) => {
        state = st;
        onProgress?.(st);
      },
    });
    if (!chk.ok) {
      throw new Error(chk.error || 'Update check failed');
    }
    resolvedCheck = chk;
  }

  const targetVersion = resolvedCheck.latestVersion || resolvedCheck.manifest?.version;
  const hasUpdate = Boolean(resolvedCheck.hasUpdate || (targetVersion && isNewerVersion(targetVersion, curVer)));
  if (!hasUpdate && !force) {
    emitState({ status: 'up-to-date', hasUpdate: false, error: null, progress: null });
    return {
      ok: true,
      updated: false,
      reason: 'up-to-date',
      currentVersion: curVer,
      latestVersion: targetVersion || curVer,
      state,
    };
  }

  const asset =
    (resolvedCheck.manifest && selectPreferredAsset(resolvedCheck.manifest)) ||
    resolvedCheck.asset ||
    null;

  if (!asset || !asset.url) {
    const msg = 'No compatible release asset found in manifest';
    emitState({ status: 'error', error: msg, progress: null });
    throw new Error(msg);
  }
  validateFeedUrl(asset.url);
  if (!asset.sha256 || !SHA256_RE.test(asset.sha256)) {
    const msg = `Release asset "${asset.name}" is missing a valid SHA-256 digest`;
    emitState({ status: 'error', error: msg, progress: null });
    throw new Error(msg);
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orca-prism-update-'));
  let backupDir = null;
  const backedUpBundles = [];
  const backedUpRuntimeItems = [];

  try {
    const archivePath = path.join(tmpDir, path.basename(asset.name || 'update-archive.zip'));

    emitState({
      status: 'downloading',
      latestVersion: targetVersion || state.latestVersion,
      hasUpdate: true,
      asset,
      error: null,
      progress: {
        phase: 'downloading',
        bytesDownloaded: 0,
        totalBytes: asset.size || null,
        percent: 0,
      },
    });

    let lastProgressAt = 0;
    await downloadAssetToFile(asset.url, archivePath, {
      timeoutMs,
      fetchImpl,
      onProgress: (p) => {
        const now = Date.now();
        if (now - lastProgressAt < 180 && p.percent !== 100) return;
        lastProgressAt = now;
        emitState({
          status: 'downloading',
          progress: {
            phase: 'downloading',
            bytesDownloaded: p.bytesDownloaded || 0,
            totalBytes: p.totalBytes || asset.size || null,
            percent: p.percent,
          },
        });
      },
    });

    emitState({
      status: 'verifying',
      progress: { phase: 'verifying', percent: 100 },
    });

    const actualSha = await new Promise((resolve, reject) => {
      const hash = crypto.createHash('sha256');
      const rs = fs.createReadStream(archivePath);
      rs.on('data', (chunk) => hash.update(chunk));
      rs.on('error', reject);
      rs.on('end', () => resolve(hash.digest('hex').toLowerCase()));
    });

    if (actualSha !== asset.sha256.toLowerCase()) {
      throw new Error(
        `SHA-256 checksum mismatch for ${asset.name}: expected ${asset.sha256.toLowerCase()}, got ${actualSha}`
      );
    }

    const extractDir = path.join(tmpDir, 'extracted');
    const extracted = await inspectAndExtractArchive(archivePath, extractDir, asset.name);

    // Determine target wrapper .app bundles / Windows install dirs (never host Orca)
    const targetBundles = extracted.extractedApp ? resolveTargetAppBundles(appBundlePaths) : [];
    const targetWinDirs = extracted.extractedWinAppDir ? resolveTargetWindowsAppDirs(winAppDirs) : [];
    const backedUpWinDirs = [];
    const swappedWinItems = [];

    emitState({
      status: 'installing',
      progress: { phase: 'installing', percent: null },
    });

    // Create backup snapshot BEFORE mutating any installed runtime or app bundle
    const ts = new Date().toISOString().replace(/[:.]/g, '-');
    backupDir = path.join(effectiveSupportDir, 'backups', `pre-update-${sanitizeVersionTag(curVer)}-${ts}`);
    const backupRuntimeDir = path.join(backupDir, 'runtime');
    const backupAppsDir = path.join(backupDir, 'apps');
    fs.mkdirSync(backupRuntimeDir, { recursive: true });
    fs.mkdirSync(backupAppsDir, { recursive: true });

    for (const item of [...RUNTIME_ITEMS, '.runtime-version']) {
      const existingPath = path.join(effectiveSupportDir, item);
      if (fs.existsSync(existingPath)) {
        copyTree(existingPath, path.join(backupRuntimeDir, item));
        backedUpRuntimeItems.push(item);
      }
    }

    for (let i = 0; i < targetBundles.length; i += 1) {
      const bundlePath = targetBundles[i];
      if (fs.existsSync(bundlePath)) {
        const snapPath = path.join(backupAppsDir, `${i}-${path.basename(bundlePath)}`);
        if (process.platform === 'darwin') {
          await execFileAsync('ditto', [bundlePath, snapPath], { timeout: 60000 });
        } else {
          copyTree(bundlePath, snapPath);
        }
        backedUpBundles.push({ targetPath: bundlePath, snapPath });
      }
    }

    for (let i = 0; i < targetWinDirs.length; i += 1) {
      const winDir = targetWinDirs[i];
      if (fs.existsSync(winDir)) {
        const snapPath = path.join(backupAppsDir, `win-${i}-${path.basename(winDir)}`);
        copyTree(winDir, snapPath);
        backedUpWinDirs.push({ targetPath: winDir, snapPath });
      }
    }

    // Perform staged swap with automatic rollback on any failure
    try {
      if (typeof failHookForTest === 'function') {
        await failHookForTest('before-swap', { backupDir, effectiveSupportDir, targetBundles, targetWinDirs });
      }

      fs.mkdirSync(effectiveSupportDir, { recursive: true });
      for (const item of RUNTIME_ITEMS) {
        const srcItem = path.join(extracted.runtimeDir, item);
        const destItem = path.join(effectiveSupportDir, item);
        if (fs.existsSync(srcItem)) {
          swapItemAtomic(srcItem, destItem);
        }
      }
      const cliEntry = path.join(effectiveSupportDir, 'bin', 'orca-prism.mjs');
      if (fs.existsSync(cliEntry) && process.platform !== 'win32') {
        try {
          fs.chmodSync(cliEntry, 0o755);
        } catch {}
      }
      const verFile = path.join(extracted.runtimeDir, 'VERSION');
      if (fs.existsSync(verFile)) {
        swapItemAtomic(verFile, path.join(effectiveSupportDir, '.runtime-version'));
      }

      if (typeof failHookForTest === 'function') {
        await failHookForTest('after-runtime-swap', { backupDir, effectiveSupportDir, targetBundles, targetWinDirs });
      }

      if (extracted.extractedApp && targetBundles.length > 0) {
        for (const bundlePath of targetBundles) {
          if (isHostOrcaBundle(bundlePath)) {
            throw new Error(`Refusing to modify host Orca.app: ${bundlePath}`);
          }
          const parentDir = path.dirname(bundlePath);
          const stagingApp = path.join(parentDir, `.OrcaPrism.staging.${process.pid}.${Date.now()}.app`);
          const oldApp = path.join(parentDir, `.OrcaPrism.old.${process.pid}.${Date.now()}.app`);
          fs.rmSync(stagingApp, { recursive: true, force: true });
          fs.rmSync(oldApp, { recursive: true, force: true });

          if (process.platform === 'darwin') {
            await execFileAsync('ditto', [extracted.extractedApp, stagingApp], { timeout: 60000 });
            await execFileAsync('xattr', ['-crs', stagingApp], { timeout: 15000 }).catch(() => {});
          } else {
            copyTree(extracted.extractedApp, stagingApp);
          }

          const hadPrev = fs.existsSync(bundlePath);
          if (hadPrev) {
            fs.renameSync(bundlePath, oldApp);
          }
          try {
            fs.renameSync(stagingApp, bundlePath);
          } catch (renameErr) {
            if (hadPrev && fs.existsSync(oldApp) && !fs.existsSync(bundlePath)) {
              try {
                fs.renameSync(oldApp, bundlePath);
              } catch {}
            }
            fs.rmSync(stagingApp, { recursive: true, force: true });
            throw renameErr;
          }
          if (hadPrev && fs.existsSync(oldApp)) {
            fs.rmSync(oldApp, { recursive: true, force: true });
          }
          if (process.platform === 'darwin') {
            await execFileAsync('xattr', ['-crs', bundlePath], { timeout: 15000 }).catch(() => {});
          }
        }
      }

      if (extracted.extractedWinAppDir && targetWinDirs.length > 0) {
        const winAppItems = [
          'OrcaPrism.exe',
          'runtime',
          'install-win.ps1',
          'uninstall-win.ps1',
          'install.bat',
          'uninstall.bat',
          'README-Windows.txt',
        ];
        for (const winDir of targetWinDirs) {
          if (isHostOrcaWindowsDir(winDir)) {
            throw new Error(`Refusing to modify host Orca.exe directory: ${winDir}`);
          }
          fs.mkdirSync(winDir, { recursive: true });
          for (const item of winAppItems) {
            const srcItem = path.join(extracted.extractedWinAppDir, item);
            if (fs.existsSync(srcItem)) {
              const dest = path.join(winDir, item);
              const existed = fs.existsSync(dest);
              swapItemAtomic(srcItem, dest);
              swappedWinItems.push({ winDir, item, dest, existed });
            }
          }
        }
      }

      if (typeof failHookForTest === 'function') {
        await failHookForTest('after-app-swap', { backupDir, effectiveSupportDir, targetBundles, targetWinDirs });
      }
    } catch (swapErr) {
      // Automatic rollback from backup snapshot
      const rollbackErrors = [];
      for (const item of [...RUNTIME_ITEMS, '.runtime-version']) {
        const destItem = path.join(effectiveSupportDir, item);
        const snapItem = path.join(backupRuntimeDir, item);
        try {
          if (backedUpRuntimeItems.includes(item) && fs.existsSync(snapItem)) {
            swapItemAtomic(snapItem, destItem);
          } else if (!backedUpRuntimeItems.includes(item) && fs.existsSync(destItem)) {
            fs.rmSync(destItem, { recursive: true, force: true });
          }
        } catch (rbErr) {
          rollbackErrors.push(`${item}: ${rbErr?.message || rbErr}`);
        }
      }
      for (const b of backedUpBundles) {
        try {
          if (fs.existsSync(b.snapPath)) {
            const parentDir = path.dirname(b.targetPath);
            const tmpRestore = path.join(parentDir, `.OrcaPrism.restore.${process.pid}.${Date.now()}.app`);
            fs.rmSync(tmpRestore, { recursive: true, force: true });
            if (process.platform === 'darwin') {
              await execFileAsync('ditto', [b.snapPath, tmpRestore], { timeout: 60000 });
            } else {
              copyTree(b.snapPath, tmpRestore);
            }
            if (fs.existsSync(b.targetPath)) {
              fs.rmSync(b.targetPath, { recursive: true, force: true });
            }
            fs.renameSync(tmpRestore, b.targetPath);
          }
        } catch (rbErr) {
          rollbackErrors.push(`${path.basename(b.targetPath)}: ${rbErr?.message || rbErr}`);
        }
      }
      for (const { winDir, item, dest, existed } of swappedWinItems.reverse()) {
        try {
          if (!existed) {
            fs.rmSync(dest, { recursive: true, force: true });
          } else {
            const backup = backedUpWinDirs.find((w) => w.targetPath === winDir);
            if (!backup) throw new Error('Missing Windows backup');
            swapItemAtomic(path.join(backup.snapPath, item), dest);
          }
        } catch (rbErr) {
          rollbackErrors.push(`${item}: ${rbErr?.message || rbErr}`);
        }
      }

      const baseMsg = redactText(swapErr?.message || String(swapErr));
      const fullErrMsg =
        rollbackErrors.length > 0
          ? `${baseMsg} (rollback partial errors: ${rollbackErrors.join('; ')})`
          : `${baseMsg} (rolled back to v${curVer})`;
      emitState({
        status: 'error',
        currentVersion: curVer,
        backupDir,
        progress: null,
        error: fullErrMsg,
      });
      throw new Error(fullErrMsg);
    }

    // Re-export theme icons & sync wrapper app icon without breaking codesign
    try {
      const iconsDir = path.join(effectiveSupportDir, 'icons');
      const themesDir = path.join(effectiveSupportDir, 'themes');
      const resolved = resolveActiveTheme(cfg, {
        rootDir: effectiveSupportDir,
        themesDir: fs.existsSync(themesDir) ? themesDir : getThemesDir(),
        iconsDir,
      });
      const iconSync = syncExportedThemeIcons({
        catalogEntries: resolved.catalogEntries,
        activeThemeId: resolved.theme.id,
        iconsDir,
        exportIco: process.platform === 'win32',
      });
      if (process.platform === 'win32' && (iconSync.activeIcoPath || iconSync.activeIconPath)) {
        await syncWindowsShortcutIcons({
          shortcutPaths,
          iconIcoPath: iconSync.activeIcoPath,
          iconPngPath: iconSync.activeIconPath,
          appSupportDir: effectiveSupportDir,
        }).catch(() => {});
      } else if (iconSync.activeIconPath) {
        for (const bundlePath of targetBundles) {
          await syncWrapperAppIcon({
            iconPngPath: iconSync.activeIconPath,
            appBundlePath: bundlePath,
          });
        }
      }
    } catch {}

    pruneOldBackups(path.join(effectiveSupportDir, 'backups'), 3);

    const installedNewVersion = getInstalledAppVersion(effectiveSupportDir) || targetVersion || curVer;
    const finalStatus = noRestart ? 'updated' : 'restarting';
    const finalState = emitState({
      status: finalStatus,
      currentVersion: installedNewVersion,
      latestVersion: installedNewVersion,
      hasUpdate: false,
      lastUpdatedAt: new Date().toISOString(),
      backupDir,
      progress: null,
      error: null,
    });

    if (!noRestart) {
      if (typeof restartDaemon === 'function') {
        await restartDaemon();
      } else {
        triggerDetachedDaemonRestart({
          appSupportDir: effectiveSupportDir,
          configPath: effectiveConfigPath,
        });
      }
    }

    return {
      ok: true,
      updated: true,
      previousVersion: curVer,
      currentVersion: installedNewVersion,
      backupDir,
      updatedAppBundles: targetBundles,
      updatedWinDirs: targetWinDirs,
      state: finalState,
    };
  } catch (err) {
    if (state.status !== 'error') {
      emitState({
        status: 'error',
        currentVersion: curVer,
        backupDir,
        progress: null,
        error: redactText(err?.message || String(err)),
      });
    }
    throw err;
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {}
  }
}
