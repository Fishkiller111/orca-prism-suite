import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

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
