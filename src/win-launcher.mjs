/*
 * Orca Prism Suite — Windows Launch Orchestrator & Zero-Node Fallback
 * Pure Node ESM (zero external npm deps). Handles runtime sync (preserving
 * config.json and themes/), Orca.exe discovery, ELECTRON_RUN_AS_NODE=1 fallback,
 * Run-key autostart, hidden daemon spawn, and safe Orca.exe launch/activation.
 * Licensed under GPL-3.0-only (see LICENSE and NOTICE).
 */
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { syncExportedThemeIcons, syncWindowsShortcutIcons } from './app-icon-sync.mjs';
import {
  ensureDefaultConfigFile,
  getAppSupportDir,
  getConfigPath,
  getIconsDir,
  getLockPath,
  getThemesDir,
  loadConfig,
  saveConfigPatch,
} from './config.mjs';
import { resolveActiveTheme } from './theme-resolver.mjs';

const RUN_REG_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const RUN_REG_VALUE = 'OrcaPrismDaemon';

function joinPathFor(base, ...parts) {
  const isWinStyle = /^[A-Za-z]:[\\/]/.test(String(base || '')) || String(base || '').includes('\\');
  const p = isWinStyle ? path.win32 : path.posix;
  return p.join(base, ...parts);
}

function cleanEnvWithoutElectronRunAsNode(env = process.env) {
  const next = { ...env };
  delete next.ELECTRON_RUN_AS_NODE;
  return next;
}

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === 'EPERM';
  }
}

function parseAppVersionNums(dirName) {
  const m = /^app-(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:\.(\d+))?/i.exec(String(dirName || ''));
  if (!m) return null;
  return [Number(m[1] || 0), Number(m[2] || 0), Number(m[3] || 0), Number(m[4] || 0)];
}

function compareAppDirsDesc(a, b) {
  const va = parseAppVersionNums(a);
  const vb = parseAppVersionNums(b);
  if (va && vb) {
    for (let i = 0; i < 4; i += 1) {
      if (va[i] !== vb[i]) return vb[i] - va[i];
    }
  } else if (va) {
    return -1;
  } else if (vb) {
    return 1;
  }
  return String(b).localeCompare(String(a));
}

export function parseUninstallRegistryForOrca(regOutput) {
  if (typeof regOutput !== 'string' || !regOutput.trim()) return [];
  const blocks = regOutput.split(/\r?\n\r?\n+/);
  const found = [];

  for (const block of blocks) {
    const lines = block.split(/\r?\n/);
    let displayName = '';
    let installLocation = '';
    let displayIcon = '';
    for (const rawLine of lines) {
      const m = /^\s*(DisplayName|InstallLocation|DisplayIcon)\s+REG_[A-Z_]+\s+(.+?)\s*$/i.exec(rawLine);
      if (!m) continue;
      const key = m[1].toLowerCase();
      const val = m[2].trim();
      if (key === 'displayname') displayName = val;
      else if (key === 'installlocation') installLocation = val;
      else if (key === 'displayicon') displayIcon = val;
    }

    if (!displayName || /orca\s*prism/i.test(displayName)) continue;
    if (!/^orca(\s|$|-|_)/i.test(displayName.trim())) continue;

    if (installLocation) {
      const cleanedLoc = installLocation.replace(/^"+|"+$/g, '').trim();
      if (cleanedLoc) {
        found.push(joinPathFor(cleanedLoc, 'Orca.exe'));
      }
    }
    if (displayIcon) {
      const cleanedIcon = displayIcon.replace(/,\s*-?\d+\s*$/, '').replace(/^"+|"+$/g, '').trim();
      if (cleanedIcon && /orca\.exe$/i.test(cleanedIcon)) {
        found.push(cleanedIcon);
      }
    }
  }
  return [...new Set(found)];
}

export function discoverOrcaExe({
  env = process.env,
  config = {},
  platform = process.platform,
  existsSync = fs.existsSync,
  readdirSync = fs.readdirSync,
  regQuery = null,
} = {}) {
  const checked = [];
  const tryFile = (cand) => {
    if (typeof cand !== 'string' || !cand.trim()) return null;
    const trimmed = cand.trim().replace(/^"+|"+$/g, '');
    if (!trimmed) return null;
    // Never resolve to our own wrapper executable
    if (/orcaprism\.exe$/i.test(trimmed)) return null;
    checked.push(trimmed);
    try {
      if (existsSync(trimmed)) return trimmed;
    } catch {}
    return null;
  };

  // 1. Explicit env overrides
  for (const rawEnv of [env?.ORCA_APP_EXE, env?.ORCA_PRISM_TARGET_APP]) {
    if (typeof rawEnv === 'string' && rawEnv.trim()) {
      const direct = tryFile(rawEnv);
      if (direct && /\.exe$/i.test(direct)) return direct;
      const inside = tryFile(joinPathFor(rawEnv.trim(), 'Orca.exe'));
      if (inside) return inside;
    }
  }

  // 2. Saved config.orcaExePath
  if (typeof config?.orcaExePath === 'string' && config.orcaExePath.trim()) {
    const fromCfg = tryFile(config.orcaExePath);
    if (fromCfg) return fromCfg;
  }

  // 3. Standard Windows install directories
  const userProfile = (typeof env?.USERPROFILE === 'string' && env.USERPROFILE.trim()) || '';
  const localAppData =
    (typeof env?.LOCALAPPDATA === 'string' && env.LOCALAPPDATA.trim()) ||
    (userProfile ? joinPathFor(userProfile, 'AppData', 'Local') : '');
  const programFiles = (typeof env?.PROGRAMFILES === 'string' && env.PROGRAMFILES.trim()) || 'C:\\Program Files';
  const programFilesX86 =
    (typeof env?.['PROGRAMFILES(X86)'] === 'string' && env['PROGRAMFILES(X86)'].trim()) || 'C:\\Program Files (x86)';

  const directCandidates = [];
  if (localAppData) {
    directCandidates.push(joinPathFor(localAppData, 'Programs', 'Orca', 'Orca.exe'));
    directCandidates.push(joinPathFor(localAppData, 'Orca', 'Orca.exe'));
  }
  directCandidates.push(joinPathFor(programFiles, 'Orca', 'Orca.exe'));
  directCandidates.push(joinPathFor(programFilesX86, 'Orca', 'Orca.exe'));

  for (const cand of directCandidates) {
    const hit = tryFile(cand);
    if (hit) return hit;
  }

  // 4. Squirrel app-* folders under %LOCALAPPDATA%\Orca\app-*
  if (localAppData) {
    const squirrelRoot = joinPathFor(localAppData, 'Orca');
    try {
      if (existsSync(squirrelRoot)) {
        const entries = readdirSync(squirrelRoot, { withFileTypes: true });
        const appDirs = entries
          .filter((e) => (typeof e === 'string' ? /^app-/i.test(e) : e.isDirectory?.() && /^app-/i.test(e.name)))
          .map((e) => (typeof e === 'string' ? e : e.name))
          .sort(compareAppDirsDesc);
        for (const dirName of appDirs) {
          const hit = tryFile(joinPathFor(squirrelRoot, dirName, 'Orca.exe'));
          if (hit) return hit;
        }
      }
    } catch {}
  }

  // 5. Windows Registry Uninstall keys
  const queryFn =
    typeof regQuery === 'function'
      ? regQuery
      : platform === 'win32'
        ? (regKey) =>
            execFileSync('reg.exe', ['query', regKey, '/s'], {
              encoding: 'utf8',
              timeout: 4000,
              windowsHide: true,
              stdio: ['ignore', 'pipe', 'ignore'],
            })
        : null;

  if (queryFn) {
    const uninstallKeys = [
      'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
      'HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
      'HKLM\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    ];
    for (const regKey of uninstallKeys) {
      try {
        const out = queryFn(regKey);
        const regCandidates = parseUninstallRegistryForOrca(out);
        for (const cand of regCandidates) {
          const hit = tryFile(cand);
          if (hit) return hit;
        }
      } catch {}
    }
  }

  return null;
}

function defaultCheckWindowsJsRuntime(binPath, useElectronAsNode, env = process.env) {
  if (!binPath || !fs.existsSync(binPath)) return false;
  try {
    const runEnv = useElectronAsNode
      ? { ...cleanEnvWithoutElectronRunAsNode(env), ELECTRON_RUN_AS_NODE: '1' }
      : cleanEnvWithoutElectronRunAsNode(env);
    execFileSync(binPath, ['-e', 'process.exit(typeof WebSocket==="function"&&typeof fetch==="function"?0:1)'], {
      env: runEnv,
      timeout: 5000,
      windowsHide: true,
      stdio: 'ignore',
    });
    return true;
  } catch {
    return false;
  }
}

function defaultWhichWindowsNode(env = process.env, existsSync = fs.existsSync) {
  const candidates = [];
  if (process.platform === 'win32') {
    try {
      const out = execFileSync('where.exe', ['node.exe'], {
        encoding: 'utf8',
        timeout: 3000,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'ignore'],
      });
      for (const line of String(out || '').split(/\r?\n/)) {
        const trimmed = line.trim();
        if (trimmed) candidates.push(trimmed);
      }
    } catch {}
  }

  const programFiles = (typeof env?.PROGRAMFILES === 'string' && env.PROGRAMFILES.trim()) || 'C:\\Program Files';
  const localAppData = (typeof env?.LOCALAPPDATA === 'string' && env.LOCALAPPDATA.trim()) || '';
  const nvmSymlink = (typeof env?.NVM_SYMLINK === 'string' && env.NVM_SYMLINK.trim()) || '';
  const voltaHome = (typeof env?.VOLTA_HOME === 'string' && env.VOLTA_HOME.trim()) || '';
  const fnmPath = (typeof env?.FNM_MULTISHELL_PATH === 'string' && env.FNM_MULTISHELL_PATH.trim()) || '';

  const fallbackDirs = [
    joinPathFor(programFiles, 'nodejs', 'node.exe'),
    localAppData ? joinPathFor(localAppData, 'Programs', 'nodejs', 'node.exe') : '',
    nvmSymlink ? joinPathFor(nvmSymlink, 'node.exe') : '',
    voltaHome ? joinPathFor(voltaHome, 'node.exe') : '',
    fnmPath ? joinPathFor(fnmPath, 'node.exe') : '',
  ].filter(Boolean);

  for (const p of fallbackDirs) {
    if (!candidates.includes(p)) {
      try {
        if (existsSync(p)) candidates.push(p);
      } catch {}
    }
  }
  return candidates;
}

export function resolveWindowsNodeRuntime({
  orcaExePath = null,
  env = process.env,
  existsSync = fs.existsSync,
  whichNode = null,
  checkRuntime = null,
} = {}) {
  const checkFn =
    typeof checkRuntime === 'function'
      ? checkRuntime
      : (bin, useElectron) => defaultCheckWindowsJsRuntime(bin, useElectron, env);

  if (env?.ORCA_PRISM_SKIP_SYSTEM_NODE !== '1') {
    const explicitNode = typeof env?.ORCA_PRISM_NODE_BIN === 'string' ? env.ORCA_PRISM_NODE_BIN.trim() : '';
    if (explicitNode && existsSync(explicitNode) && checkFn(explicitNode, false)) {
      return {
        command: explicitNode,
        envPatch: {},
        usingElectronFallback: false,
      };
    }

    const foundNodes =
      typeof whichNode === 'function'
        ? (() => {
            const r = whichNode();
            return Array.isArray(r) ? r : r ? [r] : [];
          })()
        : defaultWhichWindowsNode(env, existsSync);

    for (const nodeCand of foundNodes) {
      if (nodeCand && existsSync(nodeCand) && checkFn(nodeCand, false)) {
        return {
          command: nodeCand,
          envPatch: {},
          usingElectronFallback: false,
        };
      }
    }
  }

  if (orcaExePath && existsSync(orcaExePath) && checkFn(orcaExePath, true)) {
    return {
      command: orcaExePath,
      envPatch: { ELECTRON_RUN_AS_NODE: '1' },
      usingElectronFallback: true,
    };
  }

  return null;
}

function copyTreeClean(src, dest) {
  fs.rmSync(dest, { recursive: true, force: true });
  fs.cpSync(src, dest, { recursive: true, verbatimSymlinks: true });
}

export function syncEmbeddedRuntimeWin({
  embeddedRuntimeDir,
  appSupportDir = getAppSupportDir({ platform: 'win32' }),
  configPath = null,
  themesDir = null,
  iconsDir = null,
} = {}) {
  const srcRoot = path.resolve(embeddedRuntimeDir);
  const destRoot = path.resolve(appSupportDir);
  const effectiveConfigPath = configPath ? path.resolve(configPath) : path.join(destRoot, 'config.json');
  const effectiveThemesDir = themesDir ? path.resolve(themesDir) : path.join(destRoot, 'themes');
  const effectiveIconsDir = iconsDir ? path.resolve(iconsDir) : path.join(destRoot, 'icons');

  if (!fs.existsSync(path.join(srcRoot, 'bin', 'orca-prism.mjs')) || !fs.existsSync(path.join(srcRoot, 'src'))) {
    throw new Error(`Incomplete embedded runtime directory: ${srcRoot}`);
  }

  let embeddedVersion = '';
  const verSrc = path.join(srcRoot, 'VERSION');
  if (fs.existsSync(verSrc)) {
    embeddedVersion = fs.readFileSync(verSrc, 'utf8').trim();
  }

  let installedVersion = '';
  const verDest = path.join(destRoot, '.runtime-version');
  if (fs.existsSync(verDest)) {
    installedVersion = fs.readFileSync(verDest, 'utf8').trim();
  }

  const needsSync =
    !embeddedVersion ||
    embeddedVersion !== installedVersion ||
    !fs.existsSync(path.join(destRoot, 'bin', 'orca-prism.mjs')) ||
    !fs.existsSync(path.join(destRoot, 'src', 'daemon.mjs')) ||
    !fs.existsSync(path.join(destRoot, 'vendor')) ||
    !fs.existsSync(path.join(destRoot, 'package.json')) ||
    !fs.existsSync(path.join(effectiveIconsDir, 'current.png'));

  fs.mkdirSync(destRoot, { recursive: true });
  fs.mkdirSync(effectiveThemesDir, { recursive: true });
  fs.mkdirSync(effectiveIconsDir, { recursive: true });

  if (needsSync) {
    for (const dirItem of ['bin', 'src', 'vendor']) {
      const s = path.join(srcRoot, dirItem);
      if (fs.existsSync(s)) {
        copyTreeClean(s, path.join(destRoot, dirItem));
      }
    }
    for (const fileItem of ['package.json', 'LICENSE', 'NOTICE']) {
      const s = path.join(srcRoot, fileItem);
      if (fs.existsSync(s)) {
        fs.copyFileSync(s, path.join(destRoot, fileItem));
      }
    }
    if (embeddedVersion) {
      fs.writeFileSync(verDest, `${embeddedVersion}\n`, 'utf8');
    }
  }

  // Preserve existing user config.json & themes/ 100%; write defaults only on cold boot
  ensureDefaultConfigFile(effectiveConfigPath);
  const cfg = loadConfig(effectiveConfigPath);
  const resolved = resolveActiveTheme(cfg, {
    rootDir: destRoot,
    themesDir: effectiveThemesDir,
    iconsDir: effectiveIconsDir,
  });
  const iconSync = syncExportedThemeIcons({
    catalogEntries: resolved.catalogEntries,
    activeThemeId: resolved.theme.id,
    iconsDir: effectiveIconsDir,
    exportIco: true,
  });

  return {
    synced: needsSync,
    embeddedVersion,
    installedVersion,
    appSupportDir: destRoot,
    configPath: effectiveConfigPath,
    themesDir: effectiveThemesDir,
    iconsDir: effectiveIconsDir,
    activeThemeId: resolved.theme.id,
    activeIconPath: iconSync.activeIconPath,
    activeIcoPath: iconSync.activeIcoPath,
  };
}

export function buildWindowsAutostartCommand({ appDir = null, appSupportDir, runtimeCommand, usingElectronFallback = false } = {}) {
  const exePath = appDir ? path.join(path.resolve(appDir), 'OrcaPrism.exe') : '';
  if (exePath && fs.existsSync(exePath)) {
    return `"${exePath}" --daemon-only`;
  }
  const cliPath = path.join(path.resolve(appSupportDir), 'bin', 'orca-prism.mjs');
  if (usingElectronFallback) {
    return `cmd.exe /c "set ELECTRON_RUN_AS_NODE=1&& "${runtimeCommand}" "${cliPath}" watch"`;
  }
  return `"${runtimeCommand}" "${cliPath}" watch`;
}

export function registerWindowsAutostart({
  appDir = null,
  commandValue,
  env = process.env,
  platform = process.platform,
  execFileSyncImpl = execFileSync,
} = {}) {
  if (appDir && ['.prism-installed', 'unins000.dat'].some((name) => fs.existsSync(path.join(appDir, name)))) {
    return { ok: true, skipped: true, reason: 'installer-managed' };
  }
  if (env?.ORCA_PRISM_NO_AUTOSTART === '1') {
    return { ok: true, skipped: true, reason: 'disabled-by-env' };
  }
  if (platform !== 'win32' && execFileSyncImpl === execFileSync) {
    return { ok: false, skipped: true, reason: 'not-win32' };
  }
  execFileSyncImpl(
    'reg.exe',
    ['add', RUN_REG_KEY, '/v', RUN_REG_VALUE, '/t', 'REG_SZ', '/d', commandValue, '/f'],
    { timeout: 5000, windowsHide: true, stdio: 'ignore' }
  );
  return { ok: true, skipped: false, key: RUN_REG_KEY, valueName: RUN_REG_VALUE, command: commandValue };
}

function isDaemonRunningFromLock(lockPath) {
  try {
    if (!fs.existsSync(lockPath)) return false;
    const data = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
    return isPidAlive(Number(data?.pid));
  } catch {
    return false;
  }
}

function queryRunningOrcaProcessState(orcaExePath) {
  if (process.platform !== 'win32') return { state: 'none', pid: 0 };
  const psScript = `
$target = '${String(orcaExePath || '').replace(/'/g, "''").toLowerCase()}'
$procs = Get-CimInstance Win32_Process -Filter "Name='Orca.exe'" -ErrorAction SilentlyContinue
$cdpPid = 0
$barePid = 0
foreach ($p in $procs) {
  $cmd = [string]$p.CommandLine
  $low = $cmd.ToLowerInvariant()
  if ($low.Contains('--type=') -or $low.Contains('electron_run_as_node') -or $low.Contains('orca-prism') -or $low.Contains('daemon.mjs')) { continue }
  $exe = ([string]$p.ExecutablePath).ToLowerInvariant()
  if ($target -and $exe -and ($exe -ne $target)) { continue }
  if ($low.Contains('--remote-debugging-port')) {
    if ($cdpPid -eq 0) { $cdpPid = [int]$p.ProcessId }
  } else {
    if ($barePid -eq 0) { $barePid = [int]$p.ProcessId }
  }
}
if ($cdpPid -gt 0) { Write-Output "cdp $cdpPid" }
elseif ($barePid -gt 0) { Write-Output "bare $barePid" }
else { Write-Output "none 0" }
`.trim();
  try {
    const out = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], {
      encoding: 'utf8',
      timeout: 5000,
      windowsHide: true,
    }).trim();
    const [state = 'none', pidStr = '0'] = out.split(/\s+/);
    return { state, pid: Number(pidStr) || 0 };
  } catch {
    return { state: 'none', pid: 0 };
  }
}

function activateWindowsOrcaWindow(pid) {
  if (process.platform !== 'win32') return;
  const psScript = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class OrcaWinActivate {
  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
}
"@
$p = Get-Process -Id ${Number(pid) || 0} -ErrorAction SilentlyContinue
if ($p -and $p.MainWindowHandle -ne [IntPtr]::Zero) {
  [OrcaWinActivate]::ShowWindowAsync($p.MainWindowHandle, 9) | Out-Null
  [OrcaWinActivate]::SetForegroundWindow($p.MainWindowHandle) | Out-Null
}
`.trim();
  try {
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], {
      timeout: 4000,
      windowsHide: true,
      stdio: 'ignore',
    });
  } catch {}
}

export async function runWindowsLaunch(opts = {}) {
  const env = opts.env || process.env;
  const appSupportDir = path.resolve(opts.appSupportDir || getAppSupportDir({ platform: 'win32', env }));
  const configPath = path.resolve(opts.configPath || path.join(appSupportDir, 'config.json'));
  const themesDir = path.resolve(opts.themesDir || path.join(appSupportDir, 'themes'));
  const iconsDir = path.resolve(opts.iconsDir || path.join(appSupportDir, 'icons'));
  const lockPath = path.resolve(opts.lockPath || getLockPath({ platform: 'win32', env, homeDir: os.homedir() }));
  const appDir = opts.appDir ? path.resolve(opts.appDir) : null;
  const spawnFn = typeof opts.spawnImpl === 'function' ? opts.spawnImpl : spawn;

  if (typeof opts.orcaExeOverride === 'string' && opts.orcaExeOverride.trim()) {
    saveConfigPatch({ orcaExePath: opts.orcaExeOverride.trim() }, configPath);
  }

  let syncResult = null;
  if (opts.embeddedRuntimeDir && fs.existsSync(opts.embeddedRuntimeDir)) {
    syncResult = syncEmbeddedRuntimeWin({
      embeddedRuntimeDir: opts.embeddedRuntimeDir,
      appSupportDir,
      configPath,
      themesDir,
      iconsDir,
    });
  } else {
    ensureDefaultConfigFile(configPath);
  }

  const cfg = loadConfig(configPath);
  const orcaExePath =
    (typeof opts.orcaExeOverride === 'string' && opts.orcaExeOverride.trim()) ||
    discoverOrcaExe({
      env,
      config: cfg,
      platform: opts.platform || process.platform,
      existsSync: opts.existsSync,
      readdirSync: opts.readdirSync,
      regQuery: opts.regQuery,
    });

  const daemonOnly = Boolean(opts.daemonOnly || env?.ORCA_PRISM_BOOTSTRAP_ONLY === '1');
  if (!orcaExePath && !daemonOnly) {
    const err = new Error('Orca.exe was not found. Please install Orca or select Orca.exe.');
    err.code = 'ORCA_NOT_FOUND';
    throw err;
  }

  const runtime = resolveWindowsNodeRuntime({
    orcaExePath,
    env,
    existsSync: opts.existsSync,
    whichNode: opts.whichNode,
    checkRuntime: opts.checkRuntime,
  });
  if (!runtime) {
    if (!orcaExePath) {
      const err = new Error('Orca.exe was not found. Please install Orca or select Orca.exe.');
      err.code = 'ORCA_NOT_FOUND';
      throw err;
    }
    throw new Error('No compatible Node.js (>= 22) runtime was found, and Orca.exe ELECTRON_RUN_AS_NODE=1 fallback failed.');
  }

  const resolvedTheme = resolveActiveTheme(cfg, {
    rootDir: appSupportDir,
    themesDir,
    iconsDir,
  });
  const iconSync = syncExportedThemeIcons({
    catalogEntries: resolvedTheme.catalogEntries,
    activeThemeId: resolvedTheme.theme.id,
    iconsDir,
    exportIco: true,
  });
  if ((iconSync.activeIcoPath || iconSync.activeIconPath) && process.platform === 'win32') {
    await syncWindowsShortcutIcons({
      iconIcoPath: iconSync.activeIcoPath,
      iconPngPath: iconSync.activeIconPath,
      shortcutPaths: opts.shortcutPaths,
      appSupportDir,
      env,
    }).catch(() => {});
  }

  const autostartCmd = buildWindowsAutostartCommand({
    appDir,
    appSupportDir,
    runtimeCommand: runtime.command,
    usingElectronFallback: runtime.usingElectronFallback,
  });
  registerWindowsAutostart({
    appDir,
    commandValue: autostartCmd,
    env,
    platform: opts.platform || process.platform,
    execFileSyncImpl: opts.execFileSyncImpl,
  });

  // Start hidden daemon if not already running
  let daemonSpawned = false;
  if (!isDaemonRunningFromLock(lockPath)) {
    const cliEntry = path.join(appSupportDir, 'bin', 'orca-prism.mjs');
    const daemonEnv = {
      ...cleanEnvWithoutElectronRunAsNode(env),
      ...runtime.envPatch,
      ORCA_PRISM_APP_SUPPORT: appSupportDir,
      ORCA_PRISM_HOME: appSupportDir,
    };
    const child = spawnFn(runtime.command, [cliEntry, 'watch', '--config', configPath], {
      env: daemonEnv,
      detached: true,
      windowsHide: true,
      stdio: 'ignore',
    });
    child.unref?.();
    daemonSpawned = true;
  }

  if (daemonOnly) {
    return {
      ok: true,
      daemonOnly: true,
      daemonSpawned,
      usingElectronFallback: runtime.usingElectronFallback,
      runtimeCommand: runtime.command,
      orcaExePath,
      syncResult,
    };
  }

  // Launch or activate GUI Orca.exe WITHOUT ELECTRON_RUN_AS_NODE
  let orcaLaunched = false;
  if (env?.ORCA_PRISM_NO_ACTIVATE !== '1') {
    const hostState =
      typeof opts.queryHostState === 'function'
        ? opts.queryHostState(orcaExePath)
        : queryRunningOrcaProcessState(orcaExePath);

    if (hostState.state === 'cdp') {
      if (hostState.pid > 0) activateWindowsOrcaWindow(hostState.pid);
    } else if (hostState.state === 'bare') {
      // Never kill host Orca.exe automatically; just bring it forward if running without CDP
      if (hostState.pid > 0) activateWindowsOrcaWindow(hostState.pid);
    } else {
      const guiEnv = cleanEnvWithoutElectronRunAsNode(env);
      const guiChild = spawnFn(orcaExePath, ['--remote-debugging-port=0'], {
        env: guiEnv,
        detached: true,
        stdio: 'ignore',
      });
      guiChild.unref?.();
      orcaLaunched = true;
    }
  }

  return {
    ok: true,
    daemonOnly: false,
    daemonSpawned,
    orcaLaunched,
    usingElectronFallback: runtime.usingElectronFallback,
    runtimeCommand: runtime.command,
    orcaExePath,
    syncResult,
  };
}
