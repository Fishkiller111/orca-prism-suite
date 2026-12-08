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
    performance: globalThis.performance,
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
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
const contextVial = loadUmdModule('src/orca-context-vial.js');
const effortSlider = loadUmdModule('src/orca-effort-slider.js');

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
  assert.ok(removeScript.includes('orca-prism-quota-vial-popover'), 'remove script must remove #orca-prism-quota-vial-popover portal');
  assert.ok(removeScript.includes('data-orca-pb-open'), 'remove script must strip data-orca-pb-open attr');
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

/* Lightweight fake DOM harness for unit testing orca-context-vial & orca-effort-slider without jsdom */
function createFakeDom() {
  class FakeClassList {
    constructor(el) {
      this._el = el;
    }
    _tokens() {
      return String(this._el._attrs.get('class') || '')
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    }
    _write(arr) {
      this._el._attrs.set('class', [...new Set(arr)].join(' '));
    }
    add(...names) {
      this._write([...this._tokens(), ...names]);
    }
    remove(...names) {
      const drop = new Set(names);
      this._write(this._tokens().filter((t) => !drop.has(t)));
    }
    contains(name) {
      return this._tokens().includes(name);
    }
    toggle(name, force) {
      const has = this.contains(name);
      const next = force === undefined ? !has : Boolean(force);
      if (next) this.add(name);
      else this.remove(name);
      return next;
    }
  }

  class FakeStyle {
    constructor() {
      this._props = new Map();
    }
    setProperty(k, v) {
      this._props.set(k, String(v));
    }
    getPropertyValue(k) {
      return this._props.get(k) || '';
    }
    get width() { return this._props.get('width') || ''; }
    set width(v) { this._props.set('width', String(v)); }
    get height() { return this._props.get('height') || ''; }
    set height(v) { this._props.set('height', String(v)); }
    get color() { return this._props.get('color') || ''; }
    set color(v) { this._props.set('color', String(v)); }
    get fontWeight() { return this._props.get('fontWeight') || ''; }
    set fontWeight(v) { this._props.set('fontWeight', String(v)); }
    get top() { return this._props.get('top') || ''; }
    set top(v) { this._props.set('top', String(v)); }
    get left() { return this._props.get('left') || ''; }
    set left(v) { this._props.set('left', String(v)); }
    get visibility() { return this._props.get('visibility') || ''; }
    set visibility(v) { this._props.set('visibility', String(v)); }
    get animationDuration() { return this._props.get('animationDuration') || ''; }
    set animationDuration(v) { this._props.set('animationDuration', String(v)); }
    get animationDelay() { return this._props.get('animationDelay') || ''; }
    set animationDelay(v) { this._props.set('animationDelay', String(v)); }
  }

  function matchSingleSelector(el, sel) {
    const s = sel.trim();
    if (!s || !el) return false;
    // Handle simple descendant combinator "A B"
    const parts = s.split(/\s+/);
    if (parts.length > 1) {
      const leaf = parts[parts.length - 1];
      if (!matchCompound(el, leaf)) return false;
      let cur = el.parentElement;
      for (let i = parts.length - 2; i >= 0; i--) {
        let matched = false;
        while (cur) {
          if (matchCompound(cur, parts[i])) {
            matched = true;
            cur = cur.parentElement;
            break;
          }
          cur = cur.parentElement;
        }
        if (!matched) return false;
      }
      return true;
    }
    return matchCompound(el, s);
  }

  function matchCompound(el, compound) {
    let rest = compound;
    // Strip :not(...) simple clauses
    const nots = [];
    rest = rest.replace(/:not\(([^)]+)\)/g, (_, inner) => {
      nots.push(inner.trim());
      return '';
    });
    for (const n of nots) {
      if (matchSingleSelector(el, n)) return false;
    }
    // Tag prefix
    const tagMatch = /^([a-zA-Z0-9_-]+)/.exec(rest);
    if (tagMatch) {
      if (el.tagName.toLowerCase() !== tagMatch[1].toLowerCase()) return false;
      rest = rest.slice(tagMatch[0].length);
    }
    // IDs, classes, attrs
    const tokenRe = /#([a-zA-Z0-9_-]+)|\.([a-zA-Z0-9_\\/-]+)|\[([^\]=*~^$|]+)(?:(\*?=)"([^"]*)")?\]/g;
    let m;
    while ((m = tokenRe.exec(rest)) !== null) {
      if (m[1]) {
        if (el.id !== m[1]) return false;
      } else if (m[2]) {
        const cls = m[2].replace(/\\\//g, '/');
        if (!el.classList.contains(cls)) return false;
      } else if (m[3]) {
        const attr = m[3];
        const op = m[4];
        const val = m[5];
        if (!el.hasAttribute(attr)) return false;
        const actual = el.getAttribute(attr);
        if (op === '=' && actual !== val) return false;
        if (op === '*=' && !String(actual || '').includes(val)) return false;
      }
    }
    return true;
  }

  function matchesSelectorList(el, selectorList) {
    return String(selectorList)
      .split(',')
      .some((sel) => matchSingleSelector(el, sel));
  }

  class FakeElement {
    constructor(tagName, ownerDocument) {
      this.tagName = String(tagName || 'div').toUpperCase();
      this.ownerDocument = ownerDocument;
      this.parentNode = null;
      this.children = [];
      this._attrs = new Map();
      this._text = '';
      this.hidden = false;
      this.title = '';
      this.style = new FakeStyle();
      this.classList = new FakeClassList(this);
      this._rect = { left: 0, top: 0, width: 120, height: 28 };
      this._listeners = new Map();
    }
    get parentElement() { return this.parentNode; }
    get isConnected() {
      let cur = this;
      while (cur) {
        if (cur === this.ownerDocument.documentElement) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    get id() { return this._attrs.get('id') || ''; }
    set id(v) { this._attrs.set('id', String(v)); }
    get className() { return this._attrs.get('class') || ''; }
    set className(v) { this._attrs.set('class', String(v)); }
    get firstChild() { return this.children[0] || null; }
    get lastElementChild() { return this.children[this.children.length - 1] || null; }
    get textContent() {
      if (this.children.length === 0) return this._text;
      return this._text + this.children.map((c) => c.textContent).join('');
    }
    set textContent(v) {
      this.children = [];
      this._text = String(v ?? '');
    }
    setAttribute(k, v) { this._attrs.set(k, String(v)); }
    getAttribute(k) { return this._attrs.has(k) ? this._attrs.get(k) : null; }
    hasAttribute(k) { return this._attrs.has(k); }
    removeAttribute(k) { this._attrs.delete(k); }
    appendChild(child) {
      if (child.parentNode) child.remove();
      child.parentNode = this;
      this.children.push(child);
      return child;
    }
    insertBefore(child, ref) {
      if (child.parentNode) child.remove();
      child.parentNode = this;
      const idx = ref ? this.children.indexOf(ref) : -1;
      if (idx === -1) this.children.push(child);
      else this.children.splice(idx, 0, child);
      return child;
    }
    remove() {
      if (!this.parentNode) return;
      const idx = this.parentNode.children.indexOf(this);
      if (idx >= 0) this.parentNode.children.splice(idx, 1);
      this.parentNode = null;
    }
    contains(other) {
      let cur = other;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    getBoundingClientRect() { return { ...this._rect }; }
    addEventListener(type, fn) {
      if (!this._listeners.has(type)) this._listeners.set(type, []);
      this._listeners.get(type).push(fn);
    }
    removeEventListener(type, fn) {
      const arr = this._listeners.get(type);
      if (!arr) return;
      const idx = arr.indexOf(fn);
      if (idx >= 0) arr.splice(idx, 1);
    }
    dispatchEvent(ev) {
      const event = {
        preventDefault() {},
        stopPropagation() {},
        target: this,
        currentTarget: this,
        ...(ev || {}),
      };
      const arr = [...(this._listeners.get(event.type) || [])];
      for (const fn of arr) fn(event);
      return true;
    }
    click() {
      this.dispatchEvent({ type: 'click', target: this });
    }
    closest(sel) {
      let cur = this;
      while (cur) {
        if (matchesSelectorList(cur, sel)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
    querySelectorAll(sel) {
      const out = [];
      const walk = (node) => {
        for (const ch of node.children) {
          if (matchesSelectorList(ch, sel)) out.push(ch);
          walk(ch);
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    }
  }

  const docListeners = new Map();
  const doc = {
    hidden: false,
    activeElement: null,
    createElement(tag) { return new FakeElement(tag, doc); },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const arr = docListeners.get(type);
      if (!arr) return;
      const idx = arr.indexOf(fn);
      if (idx >= 0) arr.splice(idx, 1);
    },
    dispatchEvent(ev) {
      const event = {
        preventDefault() {},
        stopPropagation() {},
        target: doc.body,
        ...(ev || {}),
      };
      const arr = [...(docListeners.get(event.type) || [])];
      for (const fn of arr) fn(event);
      return true;
    },
  };
  doc.documentElement = new FakeElement('html', doc);
  doc.documentElement.setAttribute('lang', 'zh-CN');
  doc.body = new FakeElement('body', doc);
  doc.documentElement.appendChild(doc.body);
  doc.querySelector = (s) => doc.documentElement.querySelector(s);
  doc.querySelectorAll = (s) => doc.documentElement.querySelectorAll(s);
  doc.getElementById = (id) => doc.documentElement.querySelector('#' + id);
  return doc;
}

test('orca-context-vial footer prefers 5h quota with progress bar and falls back to weekly only when 5h is absent', async () => {
  const doc = createFakeDom();
  const composer = doc.createElement('div');
  composer.className = 'native-chat-composer-card';
  composer._rect = { left: 0, top: 0, width: 640, height: 120 };

  const toolbar = doc.createElement('div');
  toolbar.className = 'group/toolbar';
  const leftSide = doc.createElement('div');
  const modelCtrl = doc.createElement('div');
  modelCtrl.setAttribute('data-composer-control', 'model');
  const modelBtn = doc.createElement('button');
  modelBtn.setAttribute('aria-haspopup', 'dialog');
  const modelLbl = doc.createElement('span');
  modelLbl.setAttribute('data-composer-label', 'true');
  const modelName = doc.createElement('span');
  modelName.textContent = 'Gemini 4 Neon';
  const modelEffort = doc.createElement('span');
  modelEffort.textContent = 'High';
  modelLbl.appendChild(modelName);
  modelLbl.appendChild(modelEffort);
  modelBtn.appendChild(modelLbl);
  modelCtrl.appendChild(modelBtn);
  leftSide.appendChild(modelCtrl);

  const rightSide = doc.createElement('div');
  const ctxCtrl = doc.createElement('div');
  ctxCtrl.setAttribute('data-composer-control', 'context');
  const ctxBtn = doc.createElement('button');
  ctxBtn.setAttribute('data-native-chat-context-usage', '31');
  ctxBtn.setAttribute('aria-label', '上下文 158k/512k token，已用 31%');
  ctxBtn._rect = { left: 0, top: 0, width: 28, height: 24 };
  ctxCtrl.appendChild(ctxBtn);
  rightSide.appendChild(ctxCtrl);

  toolbar.appendChild(leftSide);
  toolbar.appendChild(rightSide);
  composer.appendChild(toolbar);
  doc.body.appendChild(composer);

  const now = Date.now();
  let updateCb = null;
  const initialPayload = {
    antigravity: {
      status: 'ok',
      buckets: [
        { label: 'Gemini Models · Five Hour', usedPercent: 19, resetsAt: new Date(now + 4200_000).toISOString() },
        { label: 'Gemini Models · Weekly', usedPercent: 37, resetsAt: new Date(now + 4 * 86400_000).toISOString() },
      ],
    },
    codex: {
      status: 'ok',
      weekly: { usedPercent: 92, resetsAt: new Date(now + 2 * 86400_000).toISOString() },
    },
  };

  const win = {
    navigator: { language: 'zh-CN' },
    api: {
      rateLimits: {
        get: () => Promise.resolve(initialPayload),
        onUpdate: (cb) => {
          updateCb = cb;
          return () => {};
        },
      },
    },
  };

  const ctl = contextVial.createContextVialController({
    doc,
    win,
    telemetryApi: streamTelemetry,
    vialCore,
    getTelemetry: () => ({}),
    getConfig: () => ({}),
  });

  // Wait for Promise.resolve(rateLimits.get()) microtask
  await new Promise((r) => setTimeout(r, 10));

  const quotaBtn = doc.querySelector('#orca-prism-pulse-bar .orca-pb-quota');
  assert.ok(quotaBtn, 'quota capsule button should be mounted');
  assert.equal(quotaBtn.hidden, false);
  assert.equal(quotaBtn.getAttribute('data-window'), '5h', 'should prefer 5h window when available');
  assert.equal(quotaBtn.getAttribute('data-warn'), '0');

  const lbl = quotaBtn.querySelector('.orca-pb-qlbl');
  const bar = quotaBtn.querySelector('.orca-pb-qbar');
  const fill = quotaBtn.querySelector('.orca-pb-qfill');
  const pct = quotaBtn.querySelector('.orca-pb-qpct');
  assert.ok(lbl && bar && fill && pct, 'quota capsule must contain label, bar, fill, and pct elements');
  assert.equal(lbl.textContent, '5h');
  assert.equal(fill.style.width, '81%');
  assert.equal(pct.textContent, '81%');
  assert.ok(quotaBtn.title.includes('81%') && quotaBtn.title.includes('63%'), `tooltip should include both 5h and weekly: ${quotaBtn.title}`);

  // Switch active model to Codex (weekly-only provider) -> must fall back to weekly
  modelName.textContent = 'GPT-5.3 Codex';
  ctl.sync();
  assert.equal(quotaBtn.hidden, false);
  assert.equal(quotaBtn.getAttribute('data-window'), 'weekly', 'should fall back to weekly when 5h is unavailable');
  assert.equal(quotaBtn.getAttribute('data-warn'), '2', '8% remaining must trigger warn=2');
  assert.equal(lbl.textContent, '周');
  assert.equal(fill.style.width, '8%');
  assert.equal(pct.textContent, '8%');

  // Empty/error payload -> must hide without fabricating percentages
  updateCb({ antigravity: { status: 'error' } });
  assert.equal(quotaBtn.hidden, true);

  ctl.dispose();
  assert.equal(doc.querySelector('#orca-prism-pulse-bar'), null);
});

test('orca-effort-slider mounts on real-Orca display:contents (0x0 rect) effortRow when inner role="slider" is visible', () => {
  const doc = createFakeDom();
  const popover = doc.createElement('div');
  popover.setAttribute('data-slot', 'popover-content');
  popover.setAttribute('data-state', 'open');
  popover._rect = { left: 100, top: 100, width: 320, height: 340 };

  const shell = doc.createElement('div');
  shell.className = 'flex h-[38px] shrink-0 flex-col justify-center border-t px-2.5';
  shell._rect = { left: 100, top: 400, width: 320, height: 38 };

  const rowParent = doc.createElement('div');
  rowParent.className = 'flex items-center gap-2.5';
  rowParent._rect = { left: 110, top: 404, width: 300, height: 30 };

  // Replicate real Orca's `<div data-option-id="effort" class="contents">` -> 0x0 bounding rect!
  const effortRow = doc.createElement('div');
  effortRow.setAttribute('data-option-id', 'effort');
  effortRow.className = 'contents';
  effortRow._rect = { left: 0, top: 0, width: 0, height: 0 };

  const innerWrap = doc.createElement('div');
  innerWrap.className = 'flex min-w-0 flex-1 items-center gap-2';
  innerWrap._rect = { left: 110, top: 404, width: 300, height: 30 };

  const skeLabel = doc.createElement('span');
  skeLabel.className = 'relative grid shrink-0';
  const invisSpan = doc.createElement('span');
  invisSpan.className = 'invisible';
  invisSpan.textContent = 'Extra high';
  const visSpan = doc.createElement('span');
  visSpan.textContent = 'XHigh';
  skeLabel.appendChild(invisSpan);
  skeLabel.appendChild(visSpan);

  const slider = doc.createElement('div');
  slider.setAttribute('role', 'slider');
  slider.setAttribute('aria-valuemin', '0');
  slider.setAttribute('aria-valuemax', '3');
  slider.setAttribute('aria-valuenow', '3');
  slider.setAttribute('aria-valuetext', 'XHigh');
  slider._rect = { left: 170, top: 408, width: 220, height: 20 };

  innerWrap.appendChild(skeLabel);
  innerWrap.appendChild(slider);
  effortRow.appendChild(innerWrap);

  const emptySpacer = doc.createElement('div');
  emptySpacer.className = 'grid shrink-0';
  emptySpacer.appendChild(doc.createElement('div'));

  rowParent.appendChild(effortRow);
  rowParent.appendChild(emptySpacer);
  shell.appendChild(rowParent);
  popover.appendChild(shell);
  doc.body.appendChild(popover);

  const ctl = effortSlider.createEffortSliderController({
    doc,
    win: { navigator: { language: 'zh-CN' }, devicePixelRatio: 2 },
    effortVisuals,
    getConfig: () => ({ accentTone: 'follow' }),
    isDarkTheme: () => true,
    isMotionReduced: () => true,
  });

  const dbg = ctl.getDebugState();
  assert.equal(dbg.popoverEnhanced, true, 'must detect open popover despite display:contents 0x0 effortRow');
  assert.equal(dbg.sliderMounted, true, 'must mount cosmic starfield capsule inside role="slider"');
  assert.equal(dbg.starCount, 22);
  assert.equal(dbg.valueText, 'XHigh');
  assert.equal(dbg.isMax, true);
  assert.equal(effortRow.getAttribute('data-orca-prism-effort-enhanced'), '1');
  assert.equal(shell.getAttribute('data-orca-prism-effort-shell'), '1');
  assert.equal(rowParent.getAttribute('data-orca-prism-effort-wrap'), '1');
  assert.equal(skeLabel.getAttribute('data-orca-prism-native-hidden'), '1');
  assert.equal(emptySpacer.getAttribute('data-orca-prism-native-hidden'), '1');

  // Verify varied star sizes exist (1.5px..3.2px)
  const dots = slider.querySelectorAll('.ces-star__dot');
  assert.equal(dots.length, 22);
  const distinctSizes = new Set(dots.map((d) => d.style.getPropertyValue('--ces-size')));
  assert.ok(distinctSizes.size > 10, `stars must have varied sizes, got ${distinctSizes.size} distinct sizes`);

  // Verify clean teardown restores every attribute & removes owned nodes
  ctl.dispose();
  assert.equal(popover.hasAttribute('data-orca-prism-model-popover'), false);
  assert.equal(effortRow.hasAttribute('data-orca-prism-effort-enhanced'), false);
  assert.equal(shell.hasAttribute('data-orca-prism-effort-shell'), false);
  assert.equal(rowParent.hasAttribute('data-orca-prism-effort-wrap'), false);
  assert.equal(skeLabel.hasAttribute('data-orca-prism-native-hidden'), false);
  assert.equal(slider.querySelector('.ces-root'), null);
});

test('clicking .orca-pb-quota opens standalone Quota Water Vial Popover with 5h/weekly cards, provider switch, Escape & dispose cleanup', async () => {
  const doc = createFakeDom();
  const composer = doc.createElement('div');
  composer.className = 'native-chat-composer-card';
  composer._rect = { left: 200, top: 680, width: 640, height: 120 };

  const toolbar = doc.createElement('div');
  toolbar.className = 'group/toolbar';
  const leftSide = doc.createElement('div');
  const modelCtrl = doc.createElement('div');
  modelCtrl.setAttribute('data-composer-control', 'model');
  const modelBtn = doc.createElement('button');
  modelBtn.setAttribute('aria-haspopup', 'dialog');
  const modelLbl = doc.createElement('span');
  modelLbl.setAttribute('data-composer-label', 'true');
  const modelName = doc.createElement('span');
  modelName.textContent = 'Gemini 4 Neon';
  const modelEffort = doc.createElement('span');
  modelEffort.textContent = 'High';
  modelLbl.appendChild(modelName);
  modelLbl.appendChild(modelEffort);
  modelBtn.appendChild(modelLbl);
  modelCtrl.appendChild(modelBtn);
  leftSide.appendChild(modelCtrl);

  const rightSide = doc.createElement('div');
  const ctxCtrl = doc.createElement('div');
  ctxCtrl.setAttribute('data-composer-control', 'context');
  const ctxBtn = doc.createElement('button');
  ctxBtn.setAttribute('data-native-chat-context-usage', '31');
  ctxBtn.setAttribute('aria-label', '上下文 158k/512k token，已用 31%');
  ctxBtn._rect = { left: 740, top: 760, width: 28, height: 24 };
  let nativeCtxClicked = 0;
  ctxBtn.addEventListener('click', () => { nativeCtxClicked += 1; });
  ctxCtrl.appendChild(ctxBtn);
  rightSide.appendChild(ctxCtrl);

  toolbar.appendChild(leftSide);
  toolbar.appendChild(rightSide);
  composer.appendChild(toolbar);
  doc.body.appendChild(composer);

  const now = Date.now();
  const HOUR = 3600_000;
  const DAY = 86400_000;
  const payload = {
    antigravity: {
      status: 'ok',
      buckets: [
        { label: 'Gemini Models · Five Hour', usedPercent: 20, windowMinutes: 300, resetsAt: new Date(now + 2 * HOUR).toISOString() },
        { label: 'Gemini Models · Weekly', usedPercent: 37, windowMinutes: 10080, resetsAt: new Date(now + 4 * DAY).toISOString() },
      ],
    },
    codex: {
      status: 'ok',
      weekly: { usedPercent: 96, windowMinutes: 10080, resetsAt: new Date(now + 3 * DAY + 19 * HOUR).toISOString() },
    },
  };

  let mountBoxesCalls = 0;
  let impulseCalls = 0;
  let vialDisposed = 0;
  const stubVialCore = {
    mountPhysicalWaterVial(_canvas, opts) {
      return {
        step() {},
        wake() {},
        impulse() { impulseCalls += 1; },
        isSettled() { return true; },
        getDebugState() { return { rendererMode: 'webgl2', fill: opts.getState().fill }; },
        dispose() { vialDisposed += 1; },
      };
    },
  };

  const winListeners = new Map();
  const win = {
    innerWidth: 1440,
    innerHeight: 900,
    navigator: { language: 'zh-CN' },
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const arr = winListeners.get(type);
      if (!arr) return;
      const idx = arr.indexOf(fn);
      if (idx >= 0) arr.splice(idx, 1);
    },
    api: {
      rateLimits: {
        get: () => Promise.resolve(payload),
        onUpdate: () => () => {},
      },
    },
  };

  const ctl = contextVial.createContextVialController({
    doc,
    win,
    telemetryApi: streamTelemetry,
    vialCore: stubVialCore,
    forecastApi: usageForecast,
    prismRim: { mountNewBoxes() { mountBoxesCalls += 1; } },
    getTelemetry: () => ({}),
    getConfig: () => ({ prismRim: true }),
  });

  await new Promise((r) => setTimeout(r, 15));

  const quotaBtn = doc.querySelector('#orca-prism-pulse-bar .orca-pb-quota');
  assert.ok(quotaBtn);
  quotaBtn._rect = { left: 660, top: 760, width: 88, height: 22, bottom: 782 };

  // 1. Click quota capsule -> opens #orca-prism-quota-vial-popover directly WITHOUT clicking native ctxBtn
  quotaBtn.click();
  assert.equal(nativeCtxClicked, 0, 'clicking .orca-pb-quota must NOT click [data-native-chat-context-usage]');
  assert.equal(quotaBtn.getAttribute('data-orca-pb-open'), '1');
  assert.equal(quotaBtn.getAttribute('aria-expanded'), 'true');
  assert.ok(mountBoxesCalls >= 1, 'prismRim.mountNewBoxes should be invoked for open quota popover');

  const pop = doc.getElementById('orca-prism-quota-vial-popover');
  assert.ok(pop, 'standalone #orca-prism-quota-vial-popover must mount on document.body');
  assert.equal(pop.getAttribute('data-orca-prism-owned'), '1');

  const dbg1 = ctl.getDebugState();
  assert.equal(dbg1.quotaVialOpen, true);
  assert.equal(dbg1.quotaVialMode, 'webgl2');
  assert.equal(dbg1.quotaVialWindow, '5h');

  // Verify both 5h (80%) and weekly (63%) cards render with exact percentages
  const card5h = pop.querySelector('.orca-qv-card[data-window="5h"]');
  const cardWk = pop.querySelector('.orca-qv-card[data-window="weekly"]');
  assert.ok(card5h && cardWk, 'both 5h and weekly cards must render for Gemini');
  assert.equal(card5h.getAttribute('data-active'), '1');
  assert.equal(cardWk.getAttribute('data-active'), '0');
  assert.ok(card5h.textContent.includes('80%'), `5h card must show 80%, got ${card5h.textContent}`);
  assert.ok(cardWk.textContent.includes('63%'), `weekly card must show 63%, got ${cardWk.textContent}`);
  assert.equal(pop.querySelector('.orca-qv-well-pct').textContent, '80%');
  assert.equal(pop.querySelector('.orca-qv-win-tag').textContent, '5H');

  // 2. Switch active vial window from 5h -> weekly via card click
  const prevImpulse = impulseCalls;
  cardWk.click();
  assert.equal(ctl.getDebugState().quotaVialWindow, 'weekly');
  assert.equal(pop.querySelector('.orca-qv-well-pct').textContent, '63%');
  assert.equal(pop.querySelector('.orca-qv-win-tag').textContent, '周');
  assert.ok(impulseCalls > prevImpulse, 'switching window must impulse/slosh the water vial');

  // 3. Switch provider Gemini -> Codex (weekly-only 4% remaining, exhaust forecast)
  const codexTab = pop.querySelector('.orca-qv-ptab[data-qgroup="codex"]');
  assert.ok(codexTab, 'provider switcher must include Codex tab');
  codexTab.click();
  assert.equal(pop.querySelector('.orca-qv-well-pct').textContent, '4%');
  assert.equal(pop.querySelector('.orca-qv-card[data-window="5h"]'), null, 'Codex has no 5h window');
  const codexWk = pop.querySelector('.orca-qv-card[data-window="weekly"]');
  assert.ok(codexWk && codexWk.textContent.includes('4%'));
  assert.equal(codexWk.querySelector('.orca-qv-pace').getAttribute('data-pace'), 'exhaust');
  assert.ok(pop.querySelector('.orca-qv-empty-note'), 'weekly-only provider should show honest no-5h note');

  // Switch back to Gemini
  const geminiTab = pop.querySelector('.orca-qv-ptab[data-qgroup="gemini"]');
  assert.ok(geminiTab);
  geminiTab.click();
  assert.ok(pop.querySelector('.orca-qv-card[data-window="5h"]'));

  // 4. Dismiss via Escape key
  doc.dispatchEvent({ type: 'keydown', key: 'Escape' });
  assert.equal(doc.getElementById('orca-prism-quota-vial-popover'), null, 'Escape must close quota popover');
  assert.equal(ctl.getDebugState().quotaVialOpen, false);
  assert.equal(quotaBtn.hasAttribute('data-orca-pb-open'), false);
  assert.equal(quotaBtn.getAttribute('aria-expanded'), 'false');
  assert.ok(vialDisposed >= 1, 'closing must dispose water vial resources');

  // 5. Re-open and dismiss via re-clicking quotaBtn
  quotaBtn.click();
  assert.ok(doc.getElementById('orca-prism-quota-vial-popover'));
  quotaBtn.click();
  assert.equal(doc.getElementById('orca-prism-quota-vial-popover'), null, 're-clicking quotaBtn must toggle closed');

  // 6. Open again and verify dispose() removes everything cleanly
  quotaBtn.click();
  assert.ok(doc.getElementById('orca-prism-quota-vial-popover'));
  ctl.dispose();
  assert.equal(doc.getElementById('orca-prism-quota-vial-popover'), null);
  assert.equal(doc.querySelector('#orca-prism-pulse-bar'), null);
});
