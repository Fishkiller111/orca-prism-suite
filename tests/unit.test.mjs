import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

function loadUmdModule(relPath) {
  const fullPath = path.join(REPO_ROOT, relPath);
  const code = fs.readFileSync(fullPath, 'utf8');
  const mod = { exports: {} };
  const ctx = {
    module: mod,
    exports: mod.exports,
    console,
    Date,
    Math,
    Number,
    String,
    Array,
    Object,
    Map,
    Set,
    WeakMap,
    Float32Array,
    Uint8Array,
    Promise,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
  };
  ctx.globalThis = ctx;
  ctx.window = ctx;
  vm.runInNewContext(code, ctx, { filename: relPath });
  return mod.exports;
}

import {
  buildInjectBundle,
  buildRemoveScript,
  buildStatusScript,
  REPO_ROOT,
} from '../src/bundle-builder.mjs';
import { isEligibleOrcaTarget, readDevToolsActivePort } from '../src/cdp-client.mjs';
import {
  DEFAULT_CONFIG,
  ensureDefaultConfigFile,
  loadConfig,
  mergeConfig,
  redactText,
} from '../src/config.mjs';
import { acquireDaemonLock } from '../src/daemon.mjs';

const vialCore = loadUmdModule('vendor/obsidian-prism/vial-core.js');
const effortVisuals = loadUmdModule('vendor/obsidian-prism/effort-visuals.js');
const usageForecast = loadUmdModule('vendor/obsidian-prism/usage-forecast.js');
const usagePanel = loadUmdModule('src/orca-usage-panel.js');
const streamTelemetry = loadUmdModule('src/orca-stream-telemetry.js');

test('isEligibleOrcaTarget accepts only Orca renderer index/space/popout pages', () => {
  const ws = 'ws://127.0.0.1:9222/devtools/page/ABC';

  assert.equal(
    isEligibleOrcaTarget({
      type: 'page',
      url: 'file:///Applications/Orca.app/Contents/Resources/app.asar.unpacked/out/renderer/index.html',
      webSocketDebuggerUrl: ws,
    }),
    true
  );
  assert.equal(
    isEligibleOrcaTarget({
      type: 'page',
      url: 'file:///Applications/Orca.app/Contents/Resources/app.asar.unpacked/out/renderer/space.html?id=1',
      webSocketDebuggerUrl: ws,
    }),
    true
  );
  assert.equal(
    isEligibleOrcaTarget({
      type: 'page',
      url: 'file:///Applications/Orca.app/Contents/Resources/app.asar.unpacked/out/renderer/popout.html#dashboard',
      webSocketDebuggerUrl: ws,
    }),
    true
  );

  // Excluded targets
  const rejected = [
    { type: 'page', url: 'devtools://devtools/bundled/inspector.html', webSocketDebuggerUrl: ws },
    { type: 'page', url: 'orca-plugin-frame://plugin-1/index.html', webSocketDebuggerUrl: ws },
    { type: 'page', url: 'https://example.com/out/renderer/index.html', webSocketDebuggerUrl: ws },
    { type: 'page', url: 'http://127.0.0.1:3000/out/renderer/index.html', webSocketDebuggerUrl: ws },
    { type: 'page', url: 'file:///Applications/Orca.app/Contents/Resources/app.asar.unpacked/out/renderer/web-index.html', webSocketDebuggerUrl: ws },
    { type: 'page', url: 'about:blank', webSocketDebuggerUrl: ws },
    { type: 'iframe', url: 'file:///Applications/Orca.app/Contents/Resources/app.asar.unpacked/out/renderer/index.html', webSocketDebuggerUrl: ws },
    { type: 'service_worker', url: 'file:///Applications/Orca.app/Contents/Resources/app.asar.unpacked/out/renderer/index.html', webSocketDebuggerUrl: ws },
    { type: 'page', url: 'file:///Applications/Orca.app/Contents/Resources/app.asar.unpacked/out/renderer/index.html', webSocketDebuggerUrl: '' },
    null,
  ];

  for (const target of rejected) {
    assert.equal(isEligibleOrcaTarget(target), false, `expected rejected: ${JSON.stringify(target)}`);
  }
});

test('buildInjectBundle compiles valid JS syntax and reflects config changes in hash', () => {
  const b1 = buildInjectBundle();
  const b2 = buildInjectBundle();
  const b3 = buildInjectBundle({ palette: 'warm', mascot: 'off' });

  assert.equal(b1.hash, b2.hash);
  assert.notEqual(b1.hash, b3.hash);
  assert.ok(b1.script.length > 100_000, 'bundle should include vendored engines + CSS + runtime');

  // Verify JavaScript syntax validity via vm.Script
  assert.doesNotThrow(() => new vm.Script(b1.script));
  assert.doesNotThrow(() => new vm.Script(b3.script));
  assert.doesNotThrow(() => new vm.Script(buildRemoveScript()));
  assert.doesNotThrow(() => new vm.Script(buildStatusScript()));
});

test('config defaults, merging, file persistence, and sensitive URL redaction', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orca-prism-cfg-'));
  try {
    const cfgPath = path.join(tmpDir, 'config.json');
    assert.equal(ensureDefaultConfigFile(cfgPath), true);
    assert.equal(ensureDefaultConfigFile(cfgPath), false);

    const loaded = loadConfig(cfgPath);
    assert.deepEqual(loaded, DEFAULT_CONFIG);

    fs.writeFileSync(cfgPath, JSON.stringify({ palette: 'warm', mascot: 'quad' }), 'utf8');
    const custom = loadConfig(cfgPath);
    assert.equal(custom.palette, 'warm');
    assert.equal(custom.mascot, 'quad');
    assert.equal(custom.homeRipple, true);

    assert.equal(mergeConfig({ glassmorphism: false }).glassmorphism, false);
    assert.equal(
      redactText('https://user:pass@example.com/a?token=secret123&x=1&key=abc'),
      'https://***@example.com/a?token=<REDACTED>&x=1&key=<REDACTED>'
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('readDevToolsActivePort parses Electron DevToolsActivePort format', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orca-prism-port-'));
  try {
    const pf = path.join(tmpDir, 'DevToolsActivePort');
    assert.equal(readDevToolsActivePort(pf), null);

    fs.writeFileSync(pf, '54321\n/devtools/browser/abc-123\n', 'utf8');
    const parsed = readDevToolsActivePort(pf);
    assert.equal(parsed.port, 54321);
    assert.equal(parsed.browserWsUrl, 'ws://127.0.0.1:54321/devtools/browser/abc-123');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('acquireDaemonLock prevents concurrent locks and releases cleanly', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orca-prism-lock-'));
  try {
    const lockPath = path.join(tmpDir, 'daemon.lock');
    const release = acquireDaemonLock(lockPath);
    assert.equal(fs.existsSync(lockPath), true);
    assert.throws(() => acquireDaemonLock(lockPath), /already running/);
    release();
    assert.equal(fs.existsSync(lockPath), false);

    // Stale lock with dead PID is recovered automatically
    fs.writeFileSync(lockPath, JSON.stringify({ pid: 99999999 }), 'utf8');
    const release2 = acquireDaemonLock(lockPath);
    assert.equal(fs.existsSync(lockPath), true);
    release2();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('isolated install.sh and uninstall.sh create valid app bundle, icns, and plist without touching real home', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orca-prism-install-'));
  try {
    const appSupport = path.join(tmpDir, 'support');
    const appsDir = path.join(tmpDir, 'Applications');
    const launchAgents = path.join(tmpDir, 'LaunchAgents');
    const env = {
      ...process.env,
      ORCA_PRISM_APP_SUPPORT: appSupport,
      ORCA_PRISM_APP_DIR: appsDir,
      ORCA_PRISM_LAUNCH_AGENTS_DIR: launchAgents,
    };

    execFileSync('bash', [path.join(REPO_ROOT, 'scripts', 'install.sh'), '--no-launchctl'], {
      env,
      stdio: 'pipe',
    });

    const appBundle = path.join(appsDir, 'Orca Prism.app');
    const plistPath = path.join(launchAgents, 'io.fishkiller.orca-prism.plist');
    const configPath = path.join(appSupport, 'config.json');

    assert.equal(fs.existsSync(path.join(appBundle, 'Contents', 'MacOS', 'launch')), true);
    assert.equal(fs.existsSync(path.join(appBundle, 'Contents', 'Info.plist')), true);
    assert.equal(fs.existsSync(path.join(appBundle, 'Contents', 'Resources', 'AppIcon.icns')), true);
    assert.equal(fs.existsSync(plistPath), true);
    assert.equal(fs.existsSync(configPath), true);

    // Verify plutil -lint passes on generated plists
    execFileSync('plutil', ['-lint', plistPath], { stdio: 'pipe' });
    execFileSync('plutil', ['-lint', path.join(appBundle, 'Contents', 'Info.plist')], { stdio: 'pipe' });

    // Verify re-running install preserves custom user config
    fs.writeFileSync(configPath, JSON.stringify({ palette: 'warm' }), 'utf8');
    execFileSync('bash', [path.join(REPO_ROOT, 'scripts', 'install.sh'), '--no-launchctl'], {
      env,
      stdio: 'pipe',
    });
    assert.equal(JSON.parse(fs.readFileSync(configPath, 'utf8')).palette, 'warm');

    // Verify clean uninstall
    execFileSync('bash', [path.join(REPO_ROOT, 'scripts', 'uninstall.sh'), '--no-launchctl'], {
      env,
      stdio: 'pipe',
    });
    assert.equal(fs.existsSync(appBundle), false);
    assert.equal(fs.existsSync(plistPath), false);
    assert.equal(fs.existsSync(appSupport), false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('vial-core exports physics engine and scales tick labels accurately for 512k and 1M', () => {
  assert.equal(typeof vialCore.createWaterVialPhysics, 'function');
  assert.equal(typeof vialCore.mountPhysicalWaterVial, 'function');
  assert.equal(vialCore.WAVE_NODES, 24);

  // Dynamic tick scaling for 512k and 1M context windows
  assert.equal(vialCore.formatTickTokens(512000 * 0.25), '128k');
  assert.equal(vialCore.formatTickTokens(512000 * 0.5), '256k');
  assert.equal(vialCore.formatTickTokens(512000 * 0.75), '384k');
  assert.equal(vialCore.formatTickTokens(1000000 * 0.25), '250k');
  assert.equal(vialCore.formatTickTokens(1000000 * 0.5), '500k');
  assert.equal(vialCore.formatTickTokens(1000000 * 0.75), '750k');
  assert.equal(vialCore.formatTickTokens(1000000), '1M');

  const phys = vialCore.createWaterVialPhysics({ fill: 0.31, streaming: false });
  const initSnap = phys.getSnapshot();
  assert.ok(Math.abs(initSnap.fill - 0.31) < 1e-4);
  phys.injectSlosh(1.8);
  phys.step(0.016);
  const activeSnap = phys.getSnapshot();
  assert.ok(activeSnap.waveEnergy > 0, 'slosh impulse should excite shallow-water wave energy');
});

test('effort-visuals provides 22 deterministic stars, gradients, value colors, and Claude detection', () => {
  assert.equal(effortVisuals.PARTICLES.length, 22);
  assert.equal(effortVisuals.PARTICLE_COUNT, 22);
  for (let i = 0; i < 22; i++) {
    const p = effortVisuals.PARTICLES[i];
    assert.equal(p.id, i);
    assert.ok(p.y >= 8 && p.y <= 92);
    assert.ok(p.brightness >= 0.5 && p.brightness <= 1);
    const dur = effortVisuals.starDurationFor(p, 1.5);
    assert.ok(Number.isFinite(dur) && dur > 0);
    const delay = effortVisuals.starDelayFor(p, dur);
    assert.ok(Number.isFinite(delay) && delay <= 0);
  }

  assert.equal(effortVisuals.isClaudeModel('Claude Opus 5.5'), true);
  assert.equal(effortVisuals.isClaudeModel('Claude Sonnet 4.5'), true);
  assert.equal(effortVisuals.isClaudeModel('Gemini 4 Neon'), false);

  const bgGemini = effortVisuals.fillBackgroundFor(0.75, 0, 0.5, false, 'follow');
  assert.ok(bgGemini.includes('linear-gradient'), `expected gradient: ${bgGemini}`);
  const bgClaude = effortVisuals.fillBackgroundFor(0.75, 0, 0.5, true, 'follow');
  assert.ok(bgClaude.includes('rgba(142, 118, 192'), `expected claude purple wash: ${bgClaude}`);

  assert.equal(effortVisuals.valueColorFor('XHigh', 3, 4, true, false, false, 'follow'), '#8b5cf6');
  assert.equal(effortVisuals.valueColorFor('Max', 3, 4, true, false, true, 'follow'), '#c4b5fd');
  assert.equal(effortVisuals.valueColorFor('Off', 0, 4, false, true, false, 'follow'), '');
});

test('stream-telemetry parses CN/EN context aria-labels, React fiber fallback, and formats rates honestly', () => {
  const cn = streamTelemetry.parseContextAriaLabel('上下文 398.1k/1M token，已用 38%');
  assert.equal(cn.usedTokens, 398100);
  assert.equal(cn.windowTokens, 1000000);
  assert.equal(cn.percentage, 38);

  const en = streamTelemetry.parseContextAriaLabel('Context 158k of 512k tokens, 31% used');
  assert.equal(en.usedTokens, 158000);
  assert.equal(en.windowTokens, 512000);
  assert.equal(en.percentage, 31);

  // React fiber takes precedence over DOM attributes when present
  const fakeBtn = {
    __reactFiber$test: {
      memoizedProps: {
        usage: {
          usedTokens: 158000,
          windowTokens: 512000,
          percentage: 31,
          estimated: false,
          rows: [
            { name: 'System Prompt', tokens: 18000, deferred: false },
            { name: 'Messages', tokens: 110000, deferred: false },
            { name: 'Tool Results', tokens: 30000, deferred: false },
            { name: 'MCP Schemas', tokens: 12000, deferred: true },
          ],
        },
      },
      return: null,
    },
    getAttribute(attr) {
      if (attr === 'data-native-chat-context-usage') return '31';
      if (attr === 'aria-label') return '上下文 158k/512k token，已用 31%';
      return null;
    },
  };

  const read = streamTelemetry.readContextUsageFromButton(fakeBtn);
  assert.equal(read.source, 'fiber');
  assert.equal(read.usedTokens, 158000);
  assert.equal(read.windowTokens, 512000);
  assert.equal(read.rows.length, 4);

  const layers = streamTelemetry.computeLayerRatios(0.31, 512000, read.rows);
  assert.equal(layers.fromRows, true);
  assert.ok(layers.ratios[0] > 0 && layers.ratios[1] > layers.ratios[2]);

  // Honest dash fallback for unmeasured telemetry
  assert.equal(streamTelemetry.formatTps(null), '—');
  assert.equal(streamTelemetry.formatTps(0), '—');
  assert.equal(streamTelemetry.formatTps(121.84), '121.8 tok/s');
  assert.equal(streamTelemetry.formatTtft(null), '—');
  assert.equal(streamTelemetry.formatTtft(7.664), '7.66s');
  assert.equal(streamTelemetry.formatTokensCompact(398100), '398k');
  assert.equal(streamTelemetry.formatTokensCompact(1000000), '1M');
});

test('parseRateLimitsPayload normalizes real Antigravity, Claude, and Codex payloads and omits error buckets', () => {
  const now = Date.parse('2026-12-08T12:00:00Z');
  const payload = {
    antigravity: {
      status: 'ok',
      buckets: [
        {
          label: 'Gemini Models · Five Hour',
          usedPercent: 15,
          resetsAt: '2026-12-08T13:10:00Z',
        },
        {
          label: 'Gemini Models · Weekly',
          usedPercent: 35,
          resetsAt: '2026-12-12T18:00:00Z',
        },
        {
          label: 'Claude and GPT models · Five Hour',
          usedPercent: 20,
          resetsAt: '2026-12-08T15:00:00Z',
        },
        {
          label: 'Claude and GPT models · Weekly',
          usedPercent: 40,
          resetsAt: '2026-12-13T12:00:00Z',
        },
      ],
    },
    codex: {
      status: 'ok',
      weekly: { usedPercent: 25, resetsAt: '2026-12-11T12:00:00Z' },
    },
    claude: {
      status: 'unauthorized',
      buckets: [{ label: 'Claude · Weekly', usedPercent: 10 }],
    },
  };

  const groups = streamTelemetry.parseRateLimitsPayload(payload, now);
  assert.equal(groups.length, 3, 'should include Gemini, Claude/GPT, and Codex while excluding unauthorized provider');
  const gemini = groups.find((g) => g.key === 'gemini');
  assert.ok(gemini);
  assert.ok(Math.abs(gemini.windows['5h'].remaining - 0.85) < 1e-6);
  assert.ok(Math.abs(gemini.windows.weekly.remaining - 0.65) < 1e-6);
  assert.equal(streamTelemetry.formatDurationCompact(gemini.windows['5h'].resetInMs), '1h10m');
  assert.equal(streamTelemetry.formatDurationCompact(gemini.windows.weekly.resetInMs), '4d6h');

  const pickedClaude = streamTelemetry.chooseQuotaGroup(groups, 'Claude Opus 5.5');
  assert.equal(pickedClaude.key, 'claude');

  const emptyGroups = streamTelemetry.parseRateLimitsPayload({ antigravity: { status: 'error' } }, now);
  assert.equal(emptyGroups.length, 0);
});

test('usage-forecast computes honest idle, ok, tight, exhaust, and missing/expired reset forecasts', () => {
  const now = Date.parse('2026-12-08T12:00:00Z');
  const HOUR = 3600_000;
  const DAY = 86400_000;

  // 1. idle (zero consumption)
  const idleFc = usageForecast.quotaForecast(
    { usedPercent: 0, windowMinutes: 300, resetsAt: new Date(now + 4 * HOUR).toISOString() },
    '5h',
    now
  );
  assert.equal(idleFc.status, 'idle');
  assert.equal(idleFc.remaining, 1);
  assert.equal(idleFc.willExhaust, false);

  // 2. ok (sustainable pace: 50% of 5h elapsed, 30% used -> pace ~0.6)
  const okFc = usageForecast.quotaForecast(
    { usedPercent: 30, windowMinutes: 300, resetsAt: new Date(now + 2.5 * HOUR).toISOString() },
    '5h',
    now
  );
  assert.equal(okFc.status, 'ok');
  assert.equal(okFc.willExhaust, false);
  assert.ok(okFc.endRemaining > 0.3);

  // 3. tight (pace > 1.18 without depleting before reset: 30% of 7d elapsed -> ~2.1d elapsed, 38% used -> pace ~1.27, projected endRem > 0? Wait: 38/30 = 1.26x would deplete! Use 20% elapsed? No, if pace > 1.0 linearly it hits 0 unless elapsed < minElapsedFloor or used < 0.06 -> wait: let's check!)
  // With 5h window: minElapsedFloor = 15m (0.25h). If elapsed = 10m (0.167h -> ideal = 0.0333), used = 5.5% (0.055):
  // pace = 0.055 / 0.0333 = 1.65 > 1.18, used >= 0.05, used < 0.06 so willExhaust = false -> 'tight'!
  const tightFc = usageForecast.quotaForecast(
    { usedPercent: 5.5, windowMinutes: 300, resetsAt: new Date(now + (300 - 10) * 60_000).toISOString() },
    '5h',
    now
  );
  assert.equal(tightFc.status, 'tight');
  assert.equal(tightFc.willExhaust, false);
  assert.ok(tightFc.paceRatio > 1.18);

  // 4. exhaust (96% weekly used with 3d 19h remaining)
  const exhFc = usageForecast.quotaForecast(
    { usedPercent: 96, windowMinutes: 10080, resetsAt: new Date(now + 3 * DAY + 19 * HOUR).toISOString() },
    'weekly',
    now
  );
  assert.equal(exhFc.status, 'exhaust');
  assert.equal(exhFc.willExhaust, true);
  assert.ok(exhFc.exhaustInMs !== null && exhFc.exhaustInMs < 3 * DAY);

  // 5. missing reset timestamp edge cases
  const missingZero = usageForecast.quotaForecast({ usedPercent: 100 }, 'weekly', now);
  assert.equal(missingZero.status, 'exhaust');
  assert.equal(missingZero.resetAtMs, null);

  const missingPartial = usageForecast.quotaForecast({ usedPercent: 40 }, '5h', now);
  assert.equal(missingPartial.status, 'ok');
  assert.equal(missingPartial.resetInMs, 0);

  // 6. expired reset timestamp edge case
  const expiredFc = usageForecast.quotaForecast(
    { usedPercent: 50, resetsAt: new Date(now - 60_000).toISOString() },
    '5h',
    now
  );
  assert.equal(expiredFc.status, 'ok');
  assert.equal(expiredFc.resetInMs, 0);
  assert.equal(expiredFc.willExhaust, false);

  // 7. quotaGroupKind, duration formatting, and pickCriticalWindow
  assert.equal(usageForecast.quotaGroupKind({ name: 'Codex Weekly' }), 'codex');
  assert.equal(usageForecast.quotaGroupKind({ label: 'Claude and GPT models' }), 'claude');
  assert.equal(usageForecast.quotaGroupKind({ label: 'Gemini (Argon)' }), 'gemini-argon');
  assert.equal(usageForecast.formatDurationCompact(3 * DAY + 19 * HOUR), '3d 19h');
  assert.equal(usageForecast.formatDuration(3 * DAY + 19 * HOUR, 'zh-CN'), '3天19小时');
  assert.equal(usageForecast.formatDuration(0, 'en'), 'Refreshing');

  const multiPayload = {
    codex: {
      status: 'ok',
      weekly: { usedPercent: 96, windowMinutes: 10080, resetsAt: new Date(now + 3 * DAY + 19 * HOUR).toISOString() },
    },
    antigravity: {
      status: 'ok',
      buckets: [
        { label: 'Gemini Models · Five Hour', usedPercent: 18, windowMinutes: 300, resetsAt: new Date(now + 2 * HOUR).toISOString() },
        { label: 'Gemini Models · Weekly', usedPercent: 35, windowMinutes: 10080, resetsAt: new Date(now + 4 * DAY).toISOString() },
      ],
    },
    claude: {
      status: 'unauthorized',
      weekly: { usedPercent: 100 },
    },
  };
  const snaps = usageForecast.extractProviderSnapshots(multiPayload, now);
  assert.equal(snaps.length, 2, 'unauthorized provider must be omitted');
  const crit = usageForecast.pickCriticalWindow(snaps, now);
  assert.equal(crit.provider, 'codex');
  assert.equal(crit.status, 'exhaust');
  assert.equal(Math.round(crit.remaining * 100), 4);
});

test('usageComponent config default, bundle wiring, and remove script cleanup', () => {
  assert.equal(DEFAULT_CONFIG.usageComponent, true);

  const bundle = buildInjectBundle();
  assert.ok(bundle.script.includes('vendor/obsidian-prism/usage-forecast.js'), 'bundle must include usage-forecast.js');
  assert.ok(bundle.script.includes('src/orca-usage-panel.js'), 'bundle must include orca-usage-panel.js');
  assert.ok(bundle.script.includes('__ORCA_PRISM_USAGE_FORECAST__'), 'bundle must expose forecast helper');
  assert.ok(bundle.script.includes('__orcaPrismUsagePanel'), 'bundle must expose usage panel module');

  const removeScript = buildRemoveScript();
  assert.ok(removeScript.includes('orca-prism-usage-'), 'remove script must remove #orca-prism-usage-* portals');
  assert.ok(removeScript.includes('data-orca-prism-usage-chip'), 'remove script must strip usage chip attrs');
  assert.ok(removeScript.includes('data-orca-prism-usage-menu'), 'remove script must strip usage menu attrs');
  assert.ok(removeScript.includes('data-orca-prism-pace'), 'remove script must strip pace attrs');
});

test('real-Orca compatibility: array skip, Antigravity buckets+session dedup, and dual-pool provider key', () => {
  const now = Date.parse('2026-12-08T12:00:00Z');
  const HOUR = 3600_000;
  const DAY = 86400_000;

  // 1. Dual-pool Antigravity status bar chip must classify as 'antigravity', NOT 'claude'
  assert.equal(
    usagePanel.inferProviderKey('Gemini82% 5h·65% 周Claude/GPT100% 5h·100% 周'),
    'antigravity'
  );
  assert.equal(
    usagePanel.inferProviderKey('Gemini 82% · Claude and GPT models 100%'),
    'antigravity'
  );
  assert.equal(
    usageForecast.normalizeProviderKey('Gemini82% 5h·65% 周Claude/GPT100% 5h·100% 周'),
    'antigravity'
  );
  // Standalone Claude still classifies as 'claude'
  assert.equal(usagePanel.inferProviderKey('Claude Pro'), 'claude');

  // 2. Live rateLimits payload with array metadata & duplicate top-level session/weekly aliases
  const livePayload = {
    antigravity: {
      status: 'ok',
      buckets: [
        { label: 'Gemini Models · Five Hour', usedPercent: 18, windowMinutes: 300, resetsAt: new Date(now + 2 * HOUR).toISOString() },
        { label: 'Gemini Models · Weekly', usedPercent: 35, windowMinutes: 10080, resetsAt: new Date(now + 4 * DAY).toISOString() },
        { label: 'Claude and GPT models · Five Hour', usedPercent: 0, windowMinutes: 300, resetsAt: new Date(now + 4 * HOUR).toISOString() },
        { label: 'Claude and GPT models · Weekly', usedPercent: 0, windowMinutes: 10080, resetsAt: new Date(now + 6 * DAY).toISOString() },
      ],
      // Duplicate top-level aliases present in live Orca payloads
      session: { usedPercent: 18, windowMinutes: 300, resetsAt: new Date(now + 2 * HOUR).toISOString() },
      weekly: { usedPercent: 35, windowMinutes: 10080, resetsAt: new Date(now + 4 * DAY).toISOString() },
    },
    antigravityAccounts: [
      { email: 'user@example.com', usedPercent: 18 },
    ],
    inactiveClaudeAccounts: [
      { email: 'inactive@example.com', usedPercent: 0 },
    ],
    inactiveCodexAccounts: [],
  };

  const snaps = usageForecast.extractProviderSnapshots(livePayload, now);
  assert.equal(snaps.length, 1, 'array metadata fields must be skipped');
  assert.equal(snaps[0].provider, 'antigravity');
  assert.equal(snaps[0].windows.length, 4, 'Antigravity top-level session/weekly aliases must not duplicate 4 buckets');
});
