#!/usr/bin/env node
/**
 * Real Headless Chromium CDP + WebGL2 + DOM Smoke Test for Orca Prism Suite.
 * Spawns an isolated temporary Google Chrome process (--user-data-dir=mktemp)
 * opening a faithful Orca renderer DOM fixture at `.../out/renderer/index.html`.
 * Never touches /Applications/Orca.app or the live user profile.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  CdpSession,
  listEligibleOrcaPages,
  readDevToolsActivePort,
} from '../src/cdp-client.mjs';
import { runInjectOnce, runRemoveOnce, runStatusOnce } from '../src/daemon.mjs';

const CHROME_CANDIDATES = [
  process.env.ORCA_PRISM_TEST_CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
].filter(Boolean);

const SCREENSHOT_PATH = process.env.ORCA_PRISM_SMOKE_SCREENSHOT || '/tmp/orca-prism-smoke-preview.png';

function findChromeBinary() {
  for (const bin of CHROME_CANDIDATES) {
    if (fs.existsSync(bin)) return bin;
  }
  throw new Error('No Chrome/Chromium binary found for CDP smoke test.');
}

function buildOrcaFixtureHtml() {
  return `<!doctype html>
<html class="native-shell dark" data-native-chat-scheme="dark">
<head>
  <meta charset="UTF-8" />
  <title>Orca</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%; height: 100%; overflow: hidden;
      background: #111216; color: #f2f2f5;
      font-family: -apple-system, BlinkMacSystemFont, "Inter", "PingFang SC", sans-serif;
      font-size: 14px;
    }
    #root { width: 100%; height: 100%; display: flex; }
    .theme-background-video {
      position: fixed; inset: 0; z-index: -1; pointer-events: none;
    }
    .app-layout {
      display: grid; grid-template-columns: 260px 1fr 270px;
      width: 100%; height: 100%;
    }
    [data-app-left-column] {
      background: #14151a; border-right: 1px solid rgba(255,255,255,0.08);
      padding: 16px 12px; display: flex; flex-direction: column; gap: 10px;
    }
    .sidebar-title { font-size: 12px; color: #8a8a98; text-transform: uppercase; letter-spacing: 0.06em; padding: 4px 8px; }
    [data-worktree-card-surface] {
      padding: 10px 12px; border-radius: 10px; background: #1a1c22;
      border: 1px solid rgba(255,255,255,0.06); cursor: pointer;
    }
    .wt-name { font-weight: 600; font-size: 13px; color: #f2f2f5; }
    .wt-sub { font-size: 11px; color: #8a8a98; margin-top: 3px; }
    [data-shell-card] {
      display: flex; flex-direction: column; min-width: 0; height: 100%;
      background: #101116;
    }
    [data-tab-group-strip-id] {
      height: 42px; display: flex; align-items: center; gap: 10px; padding: 0 16px;
      background: #16171d; border-bottom: 1px solid rgba(255,255,255,0.08);
      font-size: 13px; color: #c4c4ce;
    }
    .tab-pill {
      padding: 5px 12px; border-radius: 8px; background: rgba(255,255,255,0.06);
      color: #f2f2f5; font-weight: 500;
    }
    [data-tab-group-body-id] {
      flex: 1; display: flex; flex-direction: column; min-height: 0;
      background: #101116; position: relative;
    }
    [data-native-chat-root] {
      flex: 1; display: flex; flex-direction: column; justify-content: space-between;
      padding: 36px 48px 28px; max-width: 860px; width: 100%; margin: 0 auto;
    }
    .chat-hero { display: flex; flex-direction: column; gap: 16px; }
    .chat-heading { font-size: 26px; font-weight: 600; letter-spacing: -0.02em; }
    .metrics-grid {
      display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px;
      background: rgba(20, 21, 27, 0.72); border: 1px solid rgba(218, 228, 255, 0.1);
      border-radius: 14px; padding: 16px;
    }
    .metric-card {
      padding: 12px 14px; border-radius: 10px; background: rgba(12, 13, 18, 0.68);
      border: 1px solid rgba(218, 228, 255, 0.08);
    }
    .metric-label { font-size: 11px; color: #8a8a98; }
    .metric-val { font-size: 20px; font-weight: 600; margin-top: 4px; }
    .assistant-reply {
      padding: 14px 16px; border-radius: 12px; line-height: 1.6; color: #d8d9e2;
      background: rgba(20, 21, 28, 0.56); border: 1px solid rgba(218, 228, 255, 0.08);
    }
    [data-native-chat-composer-scope] { position: relative; margin-top: auto; padding-top: 72px; }
    [data-native-chat-dock] { position: relative; }
    /* Explicitly replicate Orca's [contain:paint] clipping trap! */
    .native-chat-composer-card {
      contain: paint;
      overflow: hidden;
      border-radius: 14px;
      border: 1px solid rgba(255,255,255,0.12);
      background: #17181f;
      padding: 14px 16px 12px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    [data-composer-field] { position: relative; min-height: 44px; }
    [contenteditable="true"] {
      outline: none; min-height: 40px; line-height: 22px; font-size: 14px; color: #f2f2f5;
      padding: 4px 2px;
    }
    .composer-footer {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      font-size: 12px; color: #9a9ca9;
    }
    .composer-pill {
      padding: 4px 10px; border-radius: 999px; background: rgba(255,255,255,0.06);
      border: 1px solid rgba(255,255,255,0.09); color: #e2e4ee;
    }
    [data-right-sidebar-panel] {
      background: #131419; border-left: 1px solid rgba(255,255,255,0.08);
      padding: 16px 12px; display: flex; flex-direction: column; gap: 12px;
    }
    [data-right-sidebar-panel-card] {
      border-radius: 12px; padding: 14px; background: #191a21;
      border: 1px solid rgba(255,255,255,0.08);
    }
    [role="dialog"] {
      position: fixed; top: 20px; right: 290px; width: 220px; padding: 10px 12px;
      border-radius: 10px; border: 1px solid rgba(255,255,255,0.1);
      background: #1a1b22; font-size: 12px; color: #c8cad6; z-index: 5;
    }
  </style>
</head>
<body>
  <video class="theme-background-video" muted loop></video>
  <div id="root">
    <div class="app-layout">
      <aside data-app-left-column>
        <div class="sidebar-title">Workspaces</div>
        <div data-sidebar-content-shell>
          <div data-worktree-sidebar-container style="display:flex;flex-direction:column;gap:8px;">
            <div data-worktree-card-surface data-worktree-card-active="true" data-worktree-card-selected="true">
              <div class="wt-name">orca-prism-suite</div>
              <div class="wt-sub">Optical CDP Bridge • Active</div>
            </div>
            <div data-worktree-card-surface>
              <div class="wt-name">main</div>
              <div class="wt-sub">Idle • 12m ago</div>
            </div>
          </div>
        </div>
      </aside>

      <main data-shell-card>
        <div data-tab-group-strip-id="main">
          <div class="tab-pill">Native Chat — Orca Prism</div>
          <span>Terminal</span>
        </div>
        <div data-tab-group-body-id="main">
          <section data-native-chat-root>
            <div class="chat-hero">
              <div class="chat-heading">Orca Prism Optical Suite</div>
              <div class="metrics-grid">
                <div class="metric-card">
                  <div class="metric-label">Renderer</div>
                  <div class="metric-val">WebGL2</div>
                </div>
                <div class="metric-card">
                  <div class="metric-label">Rim Engine</div>
                  <div class="metric-val">300 Hz</div>
                </div>
                <div class="metric-card">
                  <div class="metric-label">Mode</div>
                  <div class="metric-val">Lossless CDP</div>
                </div>
              </div>
              <div class="assistant-reply" id="reply-box">
                Smoked Obsidian glassmorphism, WebGL2 ASCII matrix ripples, horizon aurora, and dual pixel mascots injected cleanly over CDP without modifying Orca.app.
              </div>
            </div>

            <div data-native-chat-composer-scope>
              <div data-native-chat-dock>
                <div class="native-chat-composer-card">
                  <div data-composer-field>
                    <div id="composer-editor" contenteditable="true" role="textbox">描述任务或提出问题...</div>
                  </div>
                  <div class="composer-footer">
                    <div style="display:flex;gap:8px;align-items:center;">
                      <span class="composer-pill">Gemini 4 Neon High</span>
                      <span class="composer-pill">Obsidian Prism</span>
                    </div>
                    <button id="stop-btn" type="button" class="composer-pill" data-native-chat-critical-action="stop">Streaming</button>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>

      <aside data-right-sidebar-panel>
        <div class="sidebar-title">Inspector</div>
        <div data-right-sidebar-panel-card>
          <div class="wt-name">Optical Telemetry</div>
          <div class="wt-sub" style="margin-top:6px;">Backdrop blur, prism rim, smooth caret, and stream feathering active.</div>
        </div>
      </aside>
    </div>
    <div role="dialog" aria-label="Optical Status">Obsidian Prism Bridge Ready</div>
  </div>
</body>
</html>`;
}

async function waitForPortFile(portFile, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const parsed = readDevToolsActivePort(portFile);
    if (parsed?.port) return parsed;
    await new Promise((r) => setTimeout(r, 120));
  }
  throw new Error(`Timed out waiting for ${portFile}`);
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  const chromeBin = findChromeBinary();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orca-prism-smoke-'));
  const profileDir = path.join(tmpDir, 'chrome-profile');
  const rendererDir = path.join(tmpDir, 'out', 'renderer');
  fs.mkdirSync(profileDir, { recursive: true });
  fs.mkdirSync(rendererDir, { recursive: true });

  const fixturePath = path.join(rendererDir, 'index.html');
  fs.writeFileSync(fixturePath, buildOrcaFixtureHtml(), 'utf8');
  const fixtureUrl = `file://${fixturePath}`;

  const chromeArgs = [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profileDir}`,
    '--window-size=1440,900',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    fixtureUrl,
  ];

  const chrome = spawn(chromeBin, chromeArgs, {
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let monitorSession = null;

  try {
    const portFile = path.join(profileDir, 'DevToolsActivePort');
    const portInfo = await waitForPortFile(portFile, 12000);
    console.log(`[smoke] Headless Chrome CDP listening on 127.0.0.1:${portInfo.port}`);

    // Wait for our Orca renderer page target to appear
    let pages = [];
    for (let i = 0; i < 30; i++) {
      pages = await listEligibleOrcaPages(portInfo.port);
      if (pages.length > 0) break;
      await sleep(150);
    }
    assert.equal(pages.length, 1, `Expected 1 eligible Orca page, got ${pages.length}`);
    const pageTarget = pages[0];
    console.log(`[smoke] Matched eligible Orca target: ${pageTarget.url}`);

    // Attach monitoring session for console errors & uncaught page exceptions
    monitorSession = await CdpSession.connect(pageTarget.webSocketDebuggerUrl, 4000);
    await monitorSession.send('Runtime.enable');
    await monitorSession.send('Page.enable');
    await monitorSession.send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 900,
      deviceScaleFactor: 2,
      mobile: false,
    });

    const pageErrors = [];
    const consoleErrors = [];
    monitorSession.on('Runtime.exceptionThrown', (params) => {
      pageErrors.push(params?.exceptionDetails?.exception?.description || params?.exceptionDetails?.text || 'exception');
    });
    monitorSession.on('Runtime.consoleAPICalled', (params) => {
      if (params?.type === 'error') {
        consoleErrors.push((params.args || []).map((a) => a.value || a.description || '').join(' '));
      }
    });

    // Inject Orca Prism via our real daemon/CDP pipeline
    const injectRes = await runInjectOnce({ portFile });
    assert.equal(injectRes.ok, true, `Inject failed: ${JSON.stringify(injectRes)}`);
    assert.equal(injectRes.targets.length, 1);
    console.log(`[smoke] Injected build ${injectRes.buildHash}`);

    await sleep(300);

    // Trigger realistic mouse movement across background + composer top edge, click ripple, and typing
    const composerBox = await monitorSession.evaluate(`(() => {
      const el = document.querySelector('.native-chat-composer-card');
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, width: r.width, height: r.height, right: r.right, bottom: r.bottom };
    })()`);

    for (let step = 0; step < 8; step++) {
      const mx = Math.round(composerBox.left + composerBox.width * (0.15 + step * 0.1));
      const my = Math.round(composerBox.top + 4);
      await monitorSession.send('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        x: mx,
        y: my,
      });
      await sleep(35);
    }

    // Click in open canvas area to emit a WebGL2 ASCII ripple wave
    await monitorSession.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x: 520,
      y: 260,
      button: 'left',
      clickCount: 1,
    });
    await monitorSession.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x: 520,
      y: 260,
      button: 'left',
      clickCount: 1,
    });

    // Move mouse back onto composer border so Prism Rim shines for screenshot
    await monitorSession.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: Math.round(composerBox.left + composerBox.width * 0.72),
      y: Math.round(composerBox.top + 6),
    });

    // Focus composer editor & type text + trigger stream fade mutation
    await monitorSession.evaluate(`(() => {
      const ed = document.getElementById('composer-editor');
      ed.focus();
      ed.textContent = 'Build Orca Prism optical bridge!';
      const range = document.createRange();
      range.selectNodeContents(ed);
      range.collapse(false);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      ed.dispatchEvent(new InputEvent('input', { bubbles: true, data: '!' }));
      const reply = document.getElementById('reply-box');
      reply.appendChild(document.createTextNode(' Streaming velvet fade verified.'));
    })()`);

    await sleep(450);

    // Inspect DOM, WebGL2 canvas, Prism Rim, Dual Mascots, Smooth Caret
    const report = await monitorSession.evaluate(`(() => {
      const html = document.documentElement;
      const backdrop = document.getElementById('orca-prism-backdrop');
      const rippleCv = backdrop?.querySelector('.orca-prism-ripple-canvas');
      const horizonCv = backdrop?.querySelector('.orca-prism-horizon-canvas');
      const composer = document.querySelector('.native-chat-composer-card');
      const composerCs = composer ? getComputedStyle(composer) : null;
      const composerRect = composer?.getBoundingClientRect();
      const rimCv = composer?.querySelector('.ag-cs-prism-rim-cv');
      const stage = composer?.querySelector('.ag-cs-crab.ag-cs-dual-stage');
      const actors = Array.from(stage?.querySelectorAll('.ag-v2-mascot-actor') || []).map((a) => {
        const r = a.getBoundingClientRect();
        return {
          width: r.width,
          height: r.height,
          top: r.top,
          bottom: r.bottom,
          left: r.left,
          right: r.right,
          aboveComposerTop: composerRect ? r.top < composerRect.top : false,
        };
      });
      const caret = document.querySelector('.ag-cs-smooth-caret');
      const video = document.querySelector('video.theme-background-video');
      const videoCs = video ? getComputedStyle(video) : null;
      return {
        dataOrcaPrism: html.getAttribute('data-orca-prism'),
        state: window.__orcaPrism?.state || null,
        backdropExists: Boolean(backdrop),
        rippleCanvas: rippleCv ? { width: rippleCv.width, height: rippleCv.height, cssW: rippleCv.getBoundingClientRect().width, cssH: rippleCv.getBoundingClientRect().height } : null,
        horizonCanvas: horizonCv ? { width: horizonCv.width, height: horizonCv.height } : null,
        composerPrismAttr: composer?.getAttribute('data-ag-cs-prism-box'),
        composerContain: composerCs?.contain,
        composerOverflow: composerCs?.overflow,
        composerRimExists: Boolean(rimCv),
        composerRimSize: rimCv ? { w: rimCv.width, h: rimCv.height } : null,
        mascotStageExists: Boolean(stage),
        actorCount: actors.length,
        actors,
        caretExists: Boolean(caret),
        caretVisible: caret?.getAttribute('data-ag-cs-caret-visible'),
        videoHidden: videoCs?.visibility === 'hidden' || videoCs?.opacity === '0',
      };
    })()`);

    console.log('[smoke] Runtime inspection:', JSON.stringify(report, null, 2));

    // Assertions
    assert.equal(pageErrors.length, 0, `Unexpected page errors: ${pageErrors.join('; ')}`);
    assert.equal(consoleErrors.length, 0, `Unexpected console errors: ${consoleErrors.join('; ')}`);
    assert.equal(report.dataOrcaPrism, 'on');
    assert.equal(report.backdropExists, true);
    assert.ok(report.rippleCanvas && report.rippleCanvas.width > 0 && report.rippleCanvas.height > 0, 'Ripple canvas must have non-zero backing size');
    assert.ok(report.horizonCanvas && report.horizonCanvas.width > 0 && report.horizonCanvas.height > 0, 'Horizon canvas must have non-zero backing size');
    assert.equal(report.composerPrismAttr, '1');
    assert.equal(report.composerRimExists, true, 'Prism rim canvas must be mounted on composer');
    assert.notEqual(report.composerContain, 'paint', 'Composer contain:paint must be overridden');
    assert.equal(report.composerOverflow, 'visible', 'Composer overflow must be visible');
    assert.equal(report.mascotStageExists, true, 'Dual mascot stage must exist');
    assert.equal(report.actorCount, 2, 'Both Crab and Cat mascot actors must be mounted');
    for (const actor of report.actors) {
      assert.ok(actor.width > 0 && actor.height > 0, `Mascot actor must have visible bounds: ${JSON.stringify(actor)}`);
      assert.equal(actor.aboveComposerTop, true, `Mascot actor must protrude unclipped above composer top border: ${JSON.stringify(actor)}`);
    }
    assert.equal(report.caretExists, true, 'Smooth caret element must exist');
    assert.equal(report.videoHidden, true, 'Overlapping video wallpaper should be hidden by default');

    // Capture rendered screenshot via CDP
    const shot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
    fs.writeFileSync(SCREENSHOT_PATH, Buffer.from(shot.data, 'base64'));
    console.log(`[smoke] Saved screenshot to ${SCREENSHOT_PATH}`);

    // Verify status command
    const statusRes = await runStatusOnce({ portFile });
    assert.equal(statusRes.cdpConnected, true);
    assert.equal(statusRes.targets[0]?.status?.active, true);

    // Trigger lossless remove and assert zero leftover artifacts
    const removeRes = await runRemoveOnce({ portFile });
    assert.equal(removeRes.ok, true);

    const afterRemove = await monitorSession.evaluate(`(() => ({
      dataOrcaPrism: document.documentElement.getAttribute('data-orca-prism'),
      dataAgStyle: document.documentElement.getAttribute('data-ag-cs-style'),
      hasGlobal: typeof window.__orcaPrism !== 'undefined',
      styleEl: Boolean(document.getElementById('orca-prism-style')),
      backdropEl: Boolean(document.getElementById('orca-prism-backdrop')),
      ownedCount: document.querySelectorAll('[data-orca-prism-owned="1"]').length,
      mascotCount: document.querySelectorAll('.ag-cs-dual-stage, .ag-cs-crab').length,
      rimCanvasCount: document.querySelectorAll('.ag-cs-prism-rim-cv').length,
      prismBoxAttrCount: document.querySelectorAll('[data-ag-cs-prism-box]').length,
      caretCount: document.querySelectorAll('.ag-cs-smooth-caret').length,
    }))()`);

    console.log('[smoke] Post-remove inspection:', JSON.stringify(afterRemove, null, 2));
    assert.equal(afterRemove.dataOrcaPrism, null);
    assert.equal(afterRemove.dataAgStyle, null);
    assert.equal(afterRemove.hasGlobal, false);
    assert.equal(afterRemove.styleEl, false);
    assert.equal(afterRemove.backdropEl, false);
    assert.equal(afterRemove.ownedCount, 0);
    assert.equal(afterRemove.mascotCount, 0);
    assert.equal(afterRemove.rimCanvasCount, 0);
    assert.equal(afterRemove.prismBoxAttrCount, 0);
    assert.equal(afterRemove.caretCount, 0);

    // Verify idempotent second remove
    const removeRes2 = await runRemoveOnce({ portFile });
    assert.equal(removeRes2.ok, true);

    assert.equal(pageErrors.length, 0, `Page errors during teardown: ${pageErrors.join('; ')}`);
    assert.equal(consoleErrors.length, 0, `Console errors during teardown: ${consoleErrors.join('; ')}`);

    console.log('[smoke] ALL CDP + WebGL2 + DOM + TEARDOWN ASSERTIONS PASSED!');
  } finally {
    try {
      monitorSession?.close();
    } catch {}
    if (chrome && chrome.exitCode === null) {
      chrome.kill('SIGTERM');
      await new Promise((resolve) => {
        const t = setTimeout(() => {
          try {
            chrome.kill('SIGKILL');
          } catch {}
          resolve();
        }, 2000);
        chrome.once('exit', () => {
          clearTimeout(t);
          resolve();
        });
      });
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('[smoke] FAILED:', err);
  process.exit(1);
});
