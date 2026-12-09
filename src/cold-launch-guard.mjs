/*
 * Orca Prism Suite — Lossless Cross-Platform Cold-Launch Auto-Bridge Watchdog
 * Pure Node ESM (zero external npm deps). Detects newly cold-launched unbridged
 * main Orca.app / Orca.exe processes within a strict uptime window, requests a
 * gentle quit (NEVER force-kill), and relaunches Orca with --remote-debugging-port=0.
 * Never interrupts active/long-running Orca sessions and never modifies host binaries.
 * Licensed under GPL-3.0-only (see LICENSE and NOTICE).
 */
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { normalizeColdLaunchWindowSeconds } from './config.mjs';

const execFileAsync = promisify(execFile);

export const DEFAULT_COLD_LAUNCH_WINDOW_SECONDS = 15;
export const MIN_COLD_LAUNCH_WINDOW_SECONDS = 3;
export const MAX_COLD_LAUNCH_WINDOW_SECONDS = 60;
export const DEFAULT_CHECK_INTERVAL_MS = 1500;
export const DEFAULT_COOLDOWN_MS = 20000;
export const GENTLE_QUIT_TIMEOUT_MS = 3500;
export const GENTLE_QUIT_POLL_MS = 100;
export const MAX_CONSECUTIVE_FAILURES = 2;

const BACKOFF_MULTIPLIERS = [1, 3, 15]; // 20s -> 60s -> 300s
const REMOTE_DEBUG_FLAG_RE = /--remote-debugging-port(?:=|\s+\d)/i;
const MAC_MAIN_EXE_RE = /Orca\.app\/Contents\/MacOS\/Orca$/;
const MAC_BUNDLE_EXTRACT_RE = /^(.*?Orca\.app)\/Contents\/MacOS\/Orca$/;
const WIN_MAIN_EXE_RE = /(?:^|[/\\])orca\.exe$/i;
const WIN_PRISM_EXE_RE = /(?:^|[/\\])orca\s*prism\.exe$/i;

function cleanEnvWithoutElectronRunAsNode(env = process.env) {
  const next = { ...env };
  delete next.ELECTRON_RUN_AS_NODE;
  return next;
}

function defaultIsPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === 'EPERM';
  }
}

function defaultSleep(ms) {
  return new Promise((resolve) => {
    const t = setTimeout(resolve, Math.max(0, Number(ms) || 0));
    t.unref?.();
  });
}

function hasExcludedCommandToken(command, platform) {
  const cmd = String(command || '');
  const low = cmd.toLowerCase();
  if (!low) return true;
  if (
    low.includes('--type=') ||
    low.includes('orca-prism.mjs') ||
    low.includes('electron_run_as_node') ||
    low.includes('daemon.mjs')
  ) {
    return true;
  }
  if (platform === 'darwin') {
    if (
      low.includes('orca prism.app') ||
      low.includes('orca helper') ||
      low.includes('orca agents') ||
      low.includes('orca-sidecar') ||
      low.includes('orca menu bar') ||
      low.includes('chrome_crashpad_handler')
    ) {
      return true;
    }
  } else if (platform === 'win32') {
    if (/\bwin-launch\b/i.test(cmd) || /\bdaemon(?:\.mjs)?\b/i.test(cmd)) {
      return true;
    }
  }
  return false;
}

export function parseMacElapsedTime(raw) {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 ? raw : null;
  }
  const s = String(raw || '').trim();
  if (!s) return null;
  if (/^\d+$/.test(s)) {
    const secs = Number(s);
    return Number.isFinite(secs) && secs >= 0 ? secs : null;
  }
  const m = /^(?:(\d+)-)?(?:(\d+):)?(\d+):(\d+)$/.exec(s);
  if (!m) return null;
  const days = m[1] ? Number(m[1]) : 0;
  const hours = m[2] ? Number(m[2]) : 0;
  const mins = Number(m[3]);
  const secs = Number(m[4]);
  if (![days, hours, mins, secs].every((n) => Number.isFinite(n) && n >= 0)) {
    return null;
  }
  return days * 86400 + hours * 3600 + mins * 60 + secs;
}

function extractMacExecutablePath(command) {
  const cmd = String(command || '').trim();
  if (!cmd) return '';
  if (cmd.startsWith('"')) {
    const closeIdx = cmd.indexOf('"', 1);
    if (closeIdx > 1) return cmd.slice(1, closeIdx);
  }
  const mainMatch = /^(.*?Orca\.app\/Contents\/MacOS\/Orca)(?=\s|$)/.exec(cmd);
  if (mainMatch) return mainMatch[1];
  const spaceIdx = cmd.search(/\s/);
  return spaceIdx === -1 ? cmd : cmd.slice(0, spaceIdx);
}

export function parseMacPsOutput(stdout) {
  if (typeof stdout !== 'string' || !stdout.trim()) return [];
  const results = [];
  const lines = stdout.split(/\r?\n/);

  for (const line of lines) {
    if (!line || !line.trim()) continue;
    const m = /^\s*(\d+)\s+(\S+)\s+(.+?)\s*$/.exec(line);
    if (!m) continue;
    const pid = Number(m[1]);
    const elapsedSeconds = parseMacElapsedTime(m[2]);
    const command = m[3].trim();
    if (!Number.isInteger(pid) || pid <= 0 || elapsedSeconds === null || !command) continue;

    const executablePath = extractMacExecutablePath(command);
    const bundleMatch = MAC_BUNDLE_EXTRACT_RE.exec(executablePath);
    const appBundlePath = bundleMatch ? bundleMatch[1] : null;
    const excluded = hasExcludedCommandToken(command, 'darwin');
    const isMainOrca = Boolean(!excluded && MAC_MAIN_EXE_RE.test(executablePath) && appBundlePath);
    const hasRemoteDebugPort = REMOTE_DEBUG_FLAG_RE.test(command);

    results.push({
      pid,
      elapsedSeconds,
      command,
      executablePath,
      isMainOrca,
      hasRemoteDebugPort,
      appBundlePath,
    });
  }

  return results;
}

export function parseWinCreationDate(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  const s = String(raw).trim();
  if (!s) return null;
  const dotnetMatch = /^\/Date\((-?\d+)(?:[+-]\d{4})?\)\/$/i.exec(s);
  if (dotnetMatch) {
    const ms = Number(dotnetMatch[1]);
    return Number.isFinite(ms) ? ms : null;
  }
  const parsed = Date.parse(s);
  return Number.isFinite(parsed) ? parsed : null;
}

function extractWinExecutablePath(rawExe, command) {
  const exe = typeof rawExe === 'string' ? rawExe.trim().replace(/^"+|"+$/g, '') : '';
  if (exe) return exe;
  const cmd = String(command || '').trim();
  if (!cmd) return '';
  if (cmd.startsWith('"')) {
    const closeIdx = cmd.indexOf('"', 1);
    if (closeIdx > 1) return cmd.slice(1, closeIdx);
  }
  const exeMatch = /^(.+?\.exe)(?=\s|$)/i.exec(cmd);
  if (exeMatch) return exeMatch[1];
  const spaceIdx = cmd.search(/\s/);
  return spaceIdx === -1 ? cmd : cmd.slice(0, spaceIdx);
}

export function parseWinProcessListJson(stdout, nowMs = Date.now(), opts = {}) {
  if (typeof stdout !== 'string' || !stdout.trim()) return [];
  const ownPid = Number.isInteger(opts?.ownPid) ? opts.ownPid : process.pid;
  const ownPpid = Number.isInteger(opts?.ownPpid) ? opts.ownPpid : process.ppid;

  let parsed;
  try {
    parsed = JSON.parse(stdout.trim());
  } catch {
    return [];
  }
  if (!parsed) return [];
  const rows = Array.isArray(parsed) ? parsed : [parsed];
  const results = [];

  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const pid = Number(row.ProcessId ?? row.pid);
    if (!Number.isInteger(pid) || pid <= 0) continue;

    const command = typeof row.CommandLine === 'string' ? row.CommandLine.trim() : '';
    const executablePath = extractWinExecutablePath(row.ExecutablePath, command);
    const createdMs = parseWinCreationDate(row.CreationDate);
    const elapsedSeconds =
      createdMs !== null ? Math.max(0, Math.round(((nowMs - createdMs) / 1000) * 1000) / 1000) : null;

    const exeMatchesMain =
      Boolean(executablePath) &&
      WIN_MAIN_EXE_RE.test(executablePath) &&
      !WIN_PRISM_EXE_RE.test(executablePath);
    const excluded =
      pid === ownPid ||
      pid === ownPpid ||
      !command ||
      hasExcludedCommandToken(command, 'win32');
    const isMainOrca = Boolean(exeMatchesMain && !excluded);
    const hasRemoteDebugPort = REMOTE_DEBUG_FLAG_RE.test(command);

    results.push({
      pid,
      elapsedSeconds,
      command,
      executablePath,
      isMainOrca,
      hasRemoteDebugPort,
      appBundlePath: null,
    });
  }

  return results;
}

export function classifyOrcaProcesses(
  processes,
  { windowSeconds = DEFAULT_COLD_LAUNCH_WINDOW_SECONDS, ownPid = process.pid, ownPpid = process.ppid } = {}
) {
  const effectiveWindow = normalizeColdLaunchWindowSeconds(windowSeconds);
  const bridgedMain = [];
  const coldUnbridgedMain = [];
  const longRunningUnbridgedMain = [];

  if (!Array.isArray(processes)) {
    return { bridgedMain, coldUnbridgedMain, longRunningUnbridgedMain };
  }

  for (const proc of processes) {
    if (!proc || typeof proc !== 'object' || !proc.isMainOrca) continue;
    const pid = Number(proc.pid);
    if (!Number.isInteger(pid) || pid <= 0) continue;
    if (pid === ownPid || pid === ownPpid) continue;

    const cmd = String(proc.command || '');
    if (
      cmd &&
      (hasExcludedCommandToken(cmd, 'darwin') || hasExcludedCommandToken(cmd, 'win32'))
    ) {
      continue;
    }

    if (proc.hasRemoteDebugPort) {
      bridgedMain.push(proc);
      continue;
    }

    const elapsed = proc.elapsedSeconds;
    if (typeof elapsed === 'number' && Number.isFinite(elapsed) && elapsed >= 0 && elapsed <= effectiveWindow) {
      coldUnbridgedMain.push(proc);
    } else {
      longRunningUnbridgedMain.push(proc);
    }
  }

  return { bridgedMain, coldUnbridgedMain, longRunningUnbridgedMain };
}

function createDefaultAdapters({ platform, isPidAlive, sleep, nowFn, ownPid, ownPpid }) {
  if (platform === 'darwin') {
    return {
      listProcesses: async () => {
        const { stdout } = await execFileAsync('ps', ['-axo', 'pid=,etime=,command='], {
          timeout: 5000,
          maxBuffer: 4 * 1024 * 1024,
        });
        return parseMacPsOutput(stdout);
      },
      requestGentleQuit: async (proc) => {
        if (!proc || !Number.isInteger(proc.pid) || proc.pid <= 0) return false;
        if (!isPidAlive(proc.pid)) return true;
        try {
          process.kill(proc.pid, 'SIGTERM');
        } catch (err) {
          if (err?.code === 'ESRCH') return true;
          return false;
        }
        const deadline = nowFn() + GENTLE_QUIT_TIMEOUT_MS;
        while (nowFn() < deadline) {
          if (!isPidAlive(proc.pid)) return true;
          await sleep(GENTLE_QUIT_POLL_MS);
        }
        return !isPidAlive(proc.pid);
      },
      launchBridgedOrca: async (proc) => {
        await sleep(250);
        const appPath = proc?.appBundlePath || '/Applications/Orca.app';
        await execFileAsync('/usr/bin/open', ['-na', appPath, '--args', '--remote-debugging-port=0'], {
          timeout: 10000,
          env: cleanEnvWithoutElectronRunAsNode(process.env),
        });
      },
    };
  }

  if (platform === 'win32') {
    return {
      listProcesses: async () => {
        const psCmd =
          "Get-CimInstance Win32_Process -Filter \"Name='Orca.exe'\" | Select-Object ProcessId,ExecutablePath,CommandLine,CreationDate | ConvertTo-Json -Compress";
        const { stdout } = await execFileAsync(
          'powershell.exe',
          ['-NoProfile', '-NonInteractive', '-Command', psCmd],
          {
            timeout: 5000,
            windowsHide: true,
            maxBuffer: 4 * 1024 * 1024,
          }
        );
        return parseWinProcessListJson(stdout, nowFn(), { ownPid, ownPpid });
      },
      requestGentleQuit: async (proc) => {
        if (!proc || !Number.isInteger(proc.pid) || proc.pid <= 0) return false;
        if (!isPidAlive(proc.pid)) return true;
        let closeSent = false;
        try {
          const psQuit = `$p = Get-Process -Id ${proc.pid} -ErrorAction SilentlyContinue; if ($p) { if ($p.MainWindowHandle -ne [IntPtr]::Zero) { $null = $p.CloseMainWindow(); Write-Output '1' } else { Write-Output '0' } } else { Write-Output 'gone' }`;
          const { stdout } = await execFileAsync(
            'powershell.exe',
            ['-NoProfile', '-NonInteractive', '-Command', psQuit],
            {
              timeout: 3000,
              windowsHide: true,
            }
          );
          const trimmed = String(stdout || '').trim();
          if (trimmed === 'gone') return true;
          closeSent = trimmed === '1';
        } catch {}

        if (!closeSent) {
          try {
            await execFileAsync('taskkill.exe', ['/PID', String(proc.pid)], {
              timeout: 3000,
              windowsHide: true,
            });
          } catch {}
        }

        const deadline = nowFn() + GENTLE_QUIT_TIMEOUT_MS;
        let fallbackTried = !closeSent;
        while (nowFn() < deadline) {
          if (!isPidAlive(proc.pid)) return true;
          if (!fallbackTried && deadline - nowFn() < GENTLE_QUIT_TIMEOUT_MS - 800) {
            fallbackTried = true;
            try {
              await execFileAsync('taskkill.exe', ['/PID', String(proc.pid)], {
                timeout: 3000,
                windowsHide: true,
              });
            } catch {}
          }
          await sleep(GENTLE_QUIT_POLL_MS);
        }
        return !isPidAlive(proc.pid);
      },
      launchBridgedOrca: async (proc) => {
        if (!proc?.executablePath) {
          throw new Error('Missing Orca.exe executablePath for bridged relaunch');
        }
        await sleep(300);
        const child = spawn(proc.executablePath, ['--remote-debugging-port=0'], {
          env: cleanEnvWithoutElectronRunAsNode(process.env),
          windowsHide: false,
          detached: true,
          stdio: 'ignore',
        });
        child.unref?.();
      },
    };
  }

  return {
    listProcesses: async () => [],
    requestGentleQuit: async () => false,
    launchBridgedOrca: async () => {},
  };
}

function rememberPid(set, pid, maxEntries = 500) {
  set.add(pid);
  if (set.size > maxEntries) {
    const first = set.values().next().value;
    if (first !== undefined) set.delete(first);
  }
}

export function createColdLaunchGuard({
  platform = process.platform,
  logger = null,
  listProcesses = null,
  isPidAlive = null,
  requestGentleQuit = null,
  launchBridgedOrca = null,
  sleep = null,
  nowFn = null,
  checkIntervalMs = DEFAULT_CHECK_INTERVAL_MS,
  cooldownMs = DEFAULT_COOLDOWN_MS,
  maxConsecutiveFailures = MAX_CONSECUTIVE_FAILURES,
  ownPid = process.pid,
  ownPpid = process.ppid,
} = {}) {
  const effectiveNow = typeof nowFn === 'function' ? nowFn : () => Date.now();
  const effectiveSleep = typeof sleep === 'function' ? sleep : defaultSleep;
  const effectiveIsPidAlive = typeof isPidAlive === 'function' ? isPidAlive : defaultIsPidAlive;
  const effectiveCheckIntervalMs = Number.isFinite(Number(checkIntervalMs))
    ? Math.max(0, Number(checkIntervalMs))
    : DEFAULT_CHECK_INTERVAL_MS;
  const effectiveBaseCooldownMs = Number.isFinite(Number(cooldownMs))
    ? Math.max(0, Number(cooldownMs))
    : DEFAULT_COOLDOWN_MS;
  const effectiveMaxFailures = Number.isFinite(Number(maxConsecutiveFailures))
    ? Math.max(1, Math.round(Number(maxConsecutiveFailures)))
    : MAX_CONSECUTIVE_FAILURES;

  const defaults = createDefaultAdapters({
    platform,
    isPidAlive: effectiveIsPidAlive,
    sleep: effectiveSleep,
    nowFn: effectiveNow,
    ownPid,
    ownPpid,
  });

  const listFn = typeof listProcesses === 'function' ? listProcesses : defaults.listProcesses;
  const quitFn = typeof requestGentleQuit === 'function' ? requestGentleQuit : defaults.requestGentleQuit;
  const launchFn = typeof launchBridgedOrca === 'function' ? launchBridgedOrca : defaults.launchBridgedOrca;

  const attemptedPids = new Set();
  const skippedLongRunningPids = new Set();
  let inFlight = false;
  let lastCheckAt = 0;
  let lastAttemptAt = 0;
  let cooldownUntil = 0;
  let consecutiveFailures = 0;
  let halted = false;
  let relaunchCount = 0;
  let lastAction = 'idle';
  let lastReason = null;
  let lastRelaunchAt = null;
  let lastError = null;

  function resetBackoff() {
    consecutiveFailures = 0;
    cooldownUntil = 0;
    halted = false;
    lastError = null;
  }

  function recordFailure(reason) {
    consecutiveFailures += 1;
    lastError = String(reason || 'unknown-failure');
    const mult = BACKOFF_MULTIPLIERS[Math.min(consecutiveFailures - 1, BACKOFF_MULTIPLIERS.length - 1)];
    const delayMs = effectiveBaseCooldownMs * mult;
    cooldownUntil = effectiveNow() + delayMs;
    if (consecutiveFailures >= effectiveMaxFailures) {
      halted = true;
    }
    return delayMs;
  }

  function noteBridgedSuccess() {
    resetBackoff();
  }

  async function tick({
    enabled = true,
    hasActiveCdp = false,
    isUpdating = false,
    windowSeconds = DEFAULT_COLD_LAUNCH_WINDOW_SECONDS,
  } = {}) {
    if (hasActiveCdp) {
      resetBackoff();
      lastAction = 'noop';
      lastReason = 'cdp-active';
      return { action: 'noop', reason: 'cdp-active' };
    }

    if (!enabled) {
      lastAction = 'noop';
      lastReason = 'disabled';
      return { action: 'noop', reason: 'disabled' };
    }

    if (isUpdating) {
      lastAction = 'noop';
      lastReason = 'updating';
      return { action: 'noop', reason: 'updating' };
    }

    if (inFlight) {
      return { action: 'noop', reason: 'in-flight' };
    }

    if (halted || consecutiveFailures >= effectiveMaxFailures) {
      halted = true;
      lastAction = 'noop';
      lastReason = 'circuit-open';
      return { action: 'noop', reason: 'circuit-open' };
    }

    const now = effectiveNow();
    if (cooldownUntil > 0 && now < cooldownUntil) {
      lastAction = 'noop';
      lastReason = 'cooldown';
      return { action: 'noop', reason: 'cooldown', cooldownRemainingMs: cooldownUntil - now };
    }

    if (lastCheckAt > 0 && effectiveCheckIntervalMs > 0 && now - lastCheckAt < effectiveCheckIntervalMs) {
      return { action: 'noop', reason: 'throttled' };
    }

    inFlight = true;
    lastCheckAt = now;

    try {
      let processes;
      try {
        processes = await listFn();
      } catch (err) {
        const msg = err?.message || String(err);
        lastError = msg;
        lastAction = 'noop';
        lastReason = 'list-error';
        logger?.warn?.(`Cold-launch watchdog process scan failed: ${msg}`);
        return { action: 'noop', reason: 'list-error', error: msg };
      }

      const effectiveWindow = normalizeColdLaunchWindowSeconds(windowSeconds);
      const classified = classifyOrcaProcesses(processes, {
        windowSeconds: effectiveWindow,
        ownPid,
        ownPpid,
      });

      if (classified.bridgedMain.length > 0) {
        resetBackoff();
        lastAction = 'noop';
        lastReason = 'bridged-present';
        return {
          action: 'noop',
          reason: 'bridged-present',
          bridgedPids: classified.bridgedMain.map((p) => p.pid),
        };
      }

      for (const proc of classified.longRunningUnbridgedMain) {
        if (!skippedLongRunningPids.has(proc.pid)) {
          rememberPid(skippedLongRunningPids, proc.pid);
          const uptimeStr = proc.elapsedSeconds === null ? 'unknown' : `${proc.elapsedSeconds}s`;
          logger?.info?.(
            `Cold-launch watchdog skipped long-running Orca (PID ${proc.pid}, uptime ${uptimeStr} > ${effectiveWindow}s)`
          );
        }
      }

      const candidate = classified.coldUnbridgedMain.find((p) => !attemptedPids.has(p.pid));
      if (!candidate) {
        if (classified.longRunningUnbridgedMain.length > 0) {
          lastAction = 'noop';
          lastReason = 'long-running-only';
          return { action: 'noop', reason: 'long-running-only' };
        }
        if (classified.coldUnbridgedMain.length > 0) {
          lastAction = 'noop';
          lastReason = 'already-attempted';
          return { action: 'noop', reason: 'already-attempted' };
        }
        lastAction = 'noop';
        lastReason = 'no-orca-process';
        return { action: 'noop', reason: 'no-orca-process' };
      }

      rememberPid(attemptedPids, candidate.pid);
      lastAttemptAt = effectiveNow();
      logger?.info?.(
        `Cold-launch watchdog detected unbridged Orca (PID ${candidate.pid}, uptime ${candidate.elapsedSeconds}s <= ${effectiveWindow}s); requesting gentle restart with CDP...`
      );

      let quitOk = false;
      try {
        quitOk = Boolean(await quitFn(candidate));
      } catch (err) {
        quitOk = false;
        lastError = err?.message || String(err);
      }

      if (!quitOk) {
        const delayMs = recordFailure('gentle-quit-timeout');
        lastAction = 'quit-aborted';
        lastReason = 'gentle-quit-timeout';
        logger?.warn?.(
          `Cold-launch watchdog aborted restart for PID ${candidate.pid}: gentle quit timed out (never force-killing; backoff ${Math.round(delayMs / 1000)}s, failures ${consecutiveFailures}/${effectiveMaxFailures})`
        );
        return {
          action: 'quit-aborted',
          reason: 'gentle-quit-timeout',
          pid: candidate.pid,
          consecutiveFailures,
          halted,
        };
      }

      try {
        await launchFn(candidate);
      } catch (err) {
        const msg = err?.message || String(err);
        const delayMs = recordFailure(msg);
        lastAction = 'error';
        lastReason = 'launch-failed';
        logger?.warn?.(
          `Cold-launch watchdog failed to relaunch bridged Orca for PID ${candidate.pid}: ${msg} (backoff ${Math.round(delayMs / 1000)}s, failures ${consecutiveFailures}/${effectiveMaxFailures})`
        );
        return {
          action: 'error',
          reason: 'launch-failed',
          pid: candidate.pid,
          error: msg,
          consecutiveFailures,
          halted,
        };
      }

      relaunchCount += 1;
      lastRelaunchAt = effectiveNow();
      cooldownUntil = lastRelaunchAt + effectiveBaseCooldownMs;
      lastError = null;
      lastAction = 'relaunched';
      lastReason = 'cold-launch-bridged';
      logger?.info?.(
        `Cold-launch watchdog relaunched bridged Orca (replaced PID ${candidate.pid}, total relaunches ${relaunchCount})`
      );
      return {
        action: 'relaunched',
        reason: 'cold-launch-bridged',
        pid: candidate.pid,
        relaunchCount,
      };
    } finally {
      inFlight = false;
    }
  }

  function getState() {
    return {
      platform,
      halted,
      consecutiveFailures,
      cooldownUntil: cooldownUntil || null,
      relaunchCount,
      attemptedPidsCount: attemptedPids.size,
      skippedLongRunningCount: skippedLongRunningPids.size,
      lastCheckAt: lastCheckAt || null,
      lastAttemptAt: lastAttemptAt || null,
      lastRelaunchAt: lastRelaunchAt || null,
      lastAction,
      lastReason,
      lastError,
    };
  }

  return {
    tick,
    noteBridgedSuccess,
    getState,
  };
}
