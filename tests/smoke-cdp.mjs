#!/usr/bin/env node
/**
 * Real Headless Chromium CDP + WebGL2 + DOM Smoke Test for Orca Prism Suite (Phase 2).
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

const SCREENSHOT_PREVIEW = process.env.ORCA_PRISM_SMOKE_SCREENSHOT || '/tmp/orca-prism-smoke-preview.png';
const SCREENSHOT_VIAL = process.env.ORCA_PRISM_SMOKE_VIAL || '/tmp/orca-prism-smoke-vial.png';
const SCREENSHOT_EFFORT = process.env.ORCA_PRISM_SMOKE_EFFORT || '/tmp/orca-prism-smoke-effort.png';

function findChromeBinary() {
  for (const bin of CHROME_CANDIDATES) {
    if (fs.existsSync(bin)) return bin;
  }
  throw new Error('No Chrome/Chromium binary found for CDP smoke test.');
}

function buildOrcaFixtureHtml() {
  return `<!doctype html>
<html lang="zh-CN" class="native-shell dark" data-native-chat-scheme="dark">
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
    .group\\/toolbar {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      font-size: 12px; color: #9a9ca9;
    }
    .toolbar-side { display: flex; align-items: center; gap: 8px; }
    .composer-pill {
      padding: 5px 10px; border-radius: 999px; background: rgba(255,255,255,0.06);
      border: 1px solid rgba(255,255,255,0.09); color: #e2e4ee; font-size: 12px;
      display: inline-flex; align-items: center; gap: 6px; cursor: pointer;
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
    /* Native Radix Popover portals */
    [data-slot="popover-content"] {
      position: fixed; z-index: 60;
      border-radius: 12px; border: 1px solid rgba(255,255,255,0.12);
      background: #171820; color: #f2f2f5; padding: 12px;
      box-shadow: 0 18px 42px rgba(0,0,0,0.65);
    }
    [data-slot="popover-content"][data-state="closed"] {
      display: none !important;
    }
    #ctx-popover {
      left: 340px; bottom: 132px; width: 280px;
    }
    #model-popover {
      left: 340px; bottom: 132px; width: 320px;
      display: flex; flex-direction: column; gap: 4px; padding: 10px;
    }
    .model-hdr { font-size: 11px; color: #8a8a98; padding: 4px 8px; }
    .model-opt {
      display: flex; align-items: center; justify-content: space-between;
      padding: 8px 10px; border-radius: 8px; cursor: pointer; font-size: 13px;
    }
    .model-opt-left { display: inline-flex; align-items: center; gap: 8px; }
    .model-divider { height: 1px; background: rgba(255,255,255,0.08); margin: 6px 4px; }
    .effort-shell-native { height: 38px; overflow: hidden; display: flex; align-items: center; }
    .effort-flex-row { display: flex; align-items: center; width: 100%; gap: 8px; }
    .grid { display: grid; }
    .shrink-0 { flex-shrink: 0; }
    .relative { position: relative; }
    .invisible { visibility: hidden; }
    .ske-wrap { display: flex; align-items: center; gap: 10px; width: 100%; }
    [data-option-id="effort"] {
      display: flex; align-items: center; gap: 10px; padding: 6px 8px; flex: 1; min-width: 0;
    }
    .ctx-svg-btn {
      width: 26px; height: 26px; padding: 0; border-radius: 999px;
      background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.09);
      color: #5cc6fc; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
    }
    .native-slider-track {
      position: relative; width: 100%; height: 4px; border-radius: 999px;
      background: rgba(255,255,255,0.15);
    }
    [data-effort-thumb] {
      position: absolute; top: 50%; width: 12px; height: 12px; border-radius: 50%;
      background: #fff; transform: translate(-50%, -50%);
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
              <div class="wt-sub">Optical CDP Bridge • Phase 2</div>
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
          <section data-native-chat-root data-native-chat-working="false">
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
              <div class="assistant-reply" data-native-chat-find-entry="1" id="reply-box">
                Smoked Obsidian glassmorphism, WebGL2 ASCII matrix ripples, horizon aurora, and dual pixel mascots injected cleanly over CDP without modifying Orca.app.
              </div>
            </div>

            <div data-native-chat-composer-scope>
              <div data-native-chat-dock>
                <div class="native-chat-composer-card">
                  <div data-composer-field>
                    <div id="composer-editor" data-native-chat-prompt-editor="true" contenteditable="true" role="textbox">描述任务或提出问题...</div>
                  </div>
                  <div class="group/toolbar">
                    <div class="toolbar-side">
                      <div data-composer-control="model">
                        <button id="model-btn" type="button" class="composer-pill" aria-haspopup="dialog" aria-expanded="false">
                          <span data-composer-label="true">
                            <span id="model-name-span">Gemini 4 Neon</span>
                            <span id="model-effort-span">High</span>
                          </span>
                        </button>
                      </div>
                    </div>
                    <div class="toolbar-side">
                      <div data-composer-control="context">
                        <button
                          id="ctx-btn"
                          type="button"
                          class="ctx-svg-btn"
                          data-native-chat-context-usage="31"
                          data-native-chat-context-usage-estimated="false"
                          aria-expanded="false"
                          aria-label="上下文 158k/512k token，已用 31%"
                        ><svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6" stroke="rgba(148,163,184,0.28)" stroke-width="2.2"/><circle cx="8" cy="8" r="6" stroke="#5cc6fc" stroke-width="2.2" stroke-dasharray="11.7 37.7" transform="rotate(-90 8 8)"/></svg></button>
                      </div>
                      <button id="send-btn" type="button" class="composer-pill" aria-label="发送">发送</button>
                    </div>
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
          <div class="wt-sub" style="margin-top:6px;">Context vial, effort starfield, live TPS, and click ripples ready.</div>
        </div>
      </aside>
    </div>
    <div role="dialog" aria-label="Optical Status">Obsidian Prism Bridge Ready</div>
  </div>

  <!-- Native Radix Context Popover Portal -->
  <div id="ctx-popover" data-slot="popover-content" data-state="closed">
    <div class="p-4">
      <div>上下文</div>
      <div role="progressbar" aria-valuenow="31" aria-valuemin="0" aria-valuemax="100">31%</div>
      <div>158k / 512k tokens</div>
    </div>
  </div>

  <!-- Native Radix Model & Effort Popover Portal (faithful real-Orca cmdk + h-[38px] + SKe structure) -->
  <div id="model-popover" data-slot="popover-content" data-state="closed">
    <div cmdk-root="">
      <div class="model-hdr">模型</div>
      <div class="model-opt" cmdk-item="" role="option" data-model-name="Gemini 4 Neon" aria-selected="true">
        <span class="model-opt-left"><span>✦</span><span>Gemini 4 Neon</span><span>High</span></span>
        <span>✓</span>
      </div>
      <div class="model-opt" cmdk-item="" role="option" data-model-name="Gemini 4 Carbon" aria-selected="false">
        <span class="model-opt-left"><span>✦</span><span>Gemini 4 Carbon</span><span>Medium</span></span>
        <span></span>
      </div>
      <div class="model-opt" cmdk-item="" role="option" data-model-name="Claude Opus 5.5" aria-selected="false">
        <span class="model-opt-left"><span>✳</span><span>Claude Opus 5.5</span><span>Medium</span></span>
        <span></span>
      </div>
      <div class="model-divider"></div>
      <div id="effort-shell" class="effort-shell-native h-[38px]">
        <div class="effort-flex-row">
          <div data-option-id="effort">
            <div class="ske-wrap">
              <span id="ske-grid-label" aria-hidden="true" class="relative grid shrink-0">
                <span class="invisible">Extra high</span>
                <span id="native-effort-val">High</span>
              </span>
              <div id="effort-slider" role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="3" aria-valuenow="2" aria-valuetext="High" data-dragging="false">
                <span class="native-slider-track">
                  <span data-effort-stop="0" data-on="true"></span>
                  <span data-effort-stop="1" data-on="true"></span>
                  <span data-effort-stop="2" data-on="true"></span>
                  <span data-effort-stop="3" data-on="false"></span>
                  <span data-effort-thumb="true"></span>
                </span>
              </div>
            </div>
          </div>
          <div id="empty-chip-spacer" class="grid shrink-0"><div></div></div>
        </div>
      </div>
    </div>
  </div>

  <script>
    // Mock real Orca window.api.rateLimits IPC contract (fixed relative resets for clean verification)
    (function () {
      var now = Date.now();
      var payload = {
        antigravity: {
          status: 'ok',
          buckets: [
            { label: 'Gemini Models · Five Hour', usedPercent: 15, resetsAt: new Date(now + 4200000).toISOString() },
            { label: 'Gemini Models · Weekly', usedPercent: 35, resetsAt: new Date(now + 367200000).toISOString() },
            { label: 'Claude and GPT models · Five Hour', usedPercent: 22, resetsAt: new Date(now + 7200000).toISOString() },
            { label: 'Claude and GPT models · Weekly', usedPercent: 40, resetsAt: new Date(now + 432000000).toISOString() },
          ],
        },
      };
      window.api = {
        rateLimits: {
          get: function () { return Promise.resolve(payload); },
          onUpdate: function () { return function () {}; },
        },
      };

      // Wire native Radix-like toggle behavior for Context & Model popovers
      var ctxBtn = document.getElementById('ctx-btn');
      var ctxPop = document.getElementById('ctx-popover');
      var modelBtn = document.getElementById('model-btn');
      var modelPop = document.getElementById('model-popover');
      var slider = document.getElementById('effort-slider');
      var effLabels = ['Low', 'Medium', 'High', 'XHigh'];

      function setSliderVal(next) {
        var v = Math.max(0, Math.min(3, Math.round(next)));
        slider.setAttribute('aria-valuenow', String(v));
        slider.setAttribute('aria-valuetext', effLabels[v]);
        document.getElementById('native-effort-val').textContent = effLabels[v];
        document.getElementById('model-effort-span').textContent = effLabels[v];
        var stops = slider.querySelectorAll('[data-effort-stop]');
        stops.forEach(function (s, idx) { s.setAttribute('data-on', idx <= v ? 'true' : 'false'); });
      }

      ctxBtn.addEventListener('click', function () {
        var open = ctxPop.getAttribute('data-state') === 'open';
        ctxPop.setAttribute('data-state', open ? 'closed' : 'open');
        ctxBtn.setAttribute('aria-expanded', open ? 'false' : 'true');
        if (!open) {
          modelPop.setAttribute('data-state', 'closed');
          modelBtn.setAttribute('aria-expanded', 'false');
        }
      });

      modelBtn.addEventListener('click', function () {
        var open = modelPop.getAttribute('data-state') === 'open';
        modelPop.setAttribute('data-state', open ? 'closed' : 'open');
        modelBtn.setAttribute('aria-expanded', open ? 'false' : 'true');
        if (!open) {
          ctxPop.setAttribute('data-state', 'closed');
          ctxBtn.setAttribute('aria-expanded', 'false');
        }
      });

      slider.addEventListener('pointerdown', function (ev) {
        var r = slider.getBoundingClientRect();
        if (r.width > 0) {
          var pct = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width));
          setSliderVal(pct * 3);
        }
      });

      slider.addEventListener('keydown', function (ev) {
        var cur = Number(slider.getAttribute('aria-valuenow')) || 0;
        if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') {
          ev.preventDefault();
          setSliderVal(cur + 1);
        } else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') {
          ev.preventDefault();
          setSliderVal(cur - 1);
        }
      });

      modelPop.querySelectorAll('.model-opt').forEach(function (opt) {
        opt.addEventListener('click', function () {
          modelPop.querySelectorAll('.model-opt').forEach(function (o) { o.setAttribute('aria-selected', 'false'); });
          opt.setAttribute('aria-selected', 'true');
          document.getElementById('model-name-span').textContent = opt.getAttribute('data-model-name');
        });
      });
    })();
  </script>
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

    let pages = [];
    for (let i = 0; i < 30; i++) {
      pages = await listEligibleOrcaPages(portInfo.port);
      if (pages.length > 0) break;
      await sleep(150);
    }
    assert.equal(pages.length, 1, `Expected 1 eligible Orca page, got ${pages.length}`);
    const pageTarget = pages[0];
    console.log(`[smoke] Matched eligible Orca target: ${pageTarget.url}`);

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

    // 1. Inject Orca Prism via real daemon/CDP pipeline
    const injectRes = await runInjectOnce({ portFile });
    assert.equal(injectRes.ok, true, `Inject failed: ${JSON.stringify(injectRes)}`);
    assert.equal(injectRes.targets.length, 1);
    console.log(`[smoke] Injected build ${injectRes.buildHash}`);
    await sleep(300);

    // 2. Verify ZERO fabricated TPS before any streaming turn & unified native context button (no duplicate ring)
    const preStream = await monitorSession.evaluate(`(() => {
      const ctxBtn = document.getElementById('ctx-btn');
      return {
        pulseBar: Boolean(document.getElementById('orca-prism-pulse-bar')),
        tpsNum: document.querySelector('#orca-prism-pulse-bar .orca-pb-tps-num')?.textContent,
        pulseCtxHidden: document.querySelector('#orca-prism-pulse-bar .orca-pb-ctx')?.hidden,
        pulseCtxDisplay: (() => {
          const el = document.querySelector('#orca-prism-pulse-bar .orca-pb-ctx');
          return el ? getComputedStyle(el).display : 'none';
        })(),
        nativeCtxStyled: ctxBtn?.getAttribute('data-orca-prism-ctx-styled'),
        nativeCtxEmpty: ctxBtn?.getAttribute('data-orca-ctx-empty'),
        nativeCtxAfter: ctxBtn ? getComputedStyle(ctxBtn, '::after').content : '',
        quotaText: document.querySelector('#orca-prism-pulse-bar .orca-pb-quota')?.textContent,
        quotaHidden: document.querySelector('#orca-prism-pulse-bar .orca-pb-quota')?.hidden,
        modelEffortColor: document.getElementById('model-effort-span')?.style?.color || '',
      };
    })()`);
    console.log('[smoke] Pre-stream state:', JSON.stringify(preStream));
    assert.equal(preStream.pulseBar, true, 'Footer telemetry strip must mount');
    assert.equal(preStream.tpsNum, '—', 'TPS must show em-dash before any streaming turn (no fabricated rate)');
    assert.equal(preStream.pulseCtxHidden, true, 'Duplicate pulseBar context ring must stay hidden when native ctxBtn is visible');
    assert.equal(preStream.pulseCtxDisplay, 'none', 'Duplicate pulseBar context ring computed display must be none');
    assert.equal(preStream.nativeCtxStyled, '1', 'Native Orca context button must be styled inline');
    assert.equal(preStream.nativeCtxEmpty, '1', 'Native SVG-only context button must get empty-text flag for ::after %');
    assert.ok(preStream.nativeCtxAfter.includes('31%'), `Native ctxBtn ::after should display 31%, got ${preStream.nativeCtxAfter}`);
    assert.equal(preStream.quotaHidden, false, 'Real mocked weekly quota pill should be visible');
    assert.equal(preStream.quotaText, '周 65%');
    assert.ok(preStream.modelEffortColor.length > 0, 'Composer effort badge should be tinted');

    // 3. Simulate real streaming turn to verify honest TPS & TTFT measurement
    await monitorSession.evaluate(`(() => {
      const root = document.querySelector('[data-native-chat-root]');
      root.setAttribute('data-native-chat-working', 'true');
    })()`);
    await sleep(120);
    for (let i = 0; i < 4; i++) {
      await monitorSession.evaluate(`(() => {
        const reply = document.getElementById('reply-box');
        reply.appendChild(document.createTextNode(' Real streaming delta chunk ${i + 1}: computing live token throughput and TTFT without fabrication. '));
      })()`);
      await sleep(130);
    }
    await monitorSession.evaluate(`(() => {
      const root = document.querySelector('[data-native-chat-root]');
      root.setAttribute('data-native-chat-working', 'false');
    })()`);
    await sleep(180);

    const postStream = await monitorSession.evaluate(`(() => ({
      tpsNum: document.querySelector('#orca-prism-pulse-bar .orca-pb-tps-num')?.textContent,
      tele: window.__orcaPrism?.state?.streamTelemetry || null,
    }))()`);
    console.log('[smoke] Post-stream telemetry:', JSON.stringify(postStream));
    assert.ok(Number(postStream.tpsNum) > 0, `Expected measured positive TPS, got: ${postStream.tpsNum}`);
    assert.ok(postStream.tele?.ttftSeconds > 0, `Expected positive TTFT, got: ${JSON.stringify(postStream.tele)}`);

    // 4. Verify Click Ripples (Foreground Optical Ripple + Background WebGL2 Wave Excitation)
    await monitorSession.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x: 560,
      y: 340,
      button: 'left',
      clickCount: 1,
    });
    await monitorSession.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x: 560,
      y: 340,
      button: 'left',
      clickCount: 1,
    });
    await sleep(90);

    const rippleCheck = await monitorSession.evaluate(`(() => ({
      overlayExists: Boolean(document.getElementById('orca-prism-click-ripples')),
      activeRippleCount: document.querySelectorAll('#orca-prism-click-ripples .orca-click-ripple').length,
      wavesActive: window.__orcaPrism?.state?.wavesActive,
      lastClickRippleAt: window.__orcaPrism?.state?.lastClickRippleAt,
    }))()`);
    console.log('[smoke] Click ripple check:', JSON.stringify(rippleCheck));
    assert.equal(rippleCheck.overlayExists, true);
    assert.ok(rippleCheck.activeRippleCount >= 1, 'Foreground optical click ripple ring must spawn on pointerdown');
    assert.equal(rippleCheck.wavesActive, true, 'WebGL2 wave field must be excited on pointerdown');

    // Capture preview screenshot while click ripple is visibly blooming
    const previewShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
    fs.writeFileSync(SCREENSHOT_PREVIEW, Buffer.from(previewShot.data, 'base64'));
    console.log(`[smoke] Saved preview screenshot to ${SCREENSHOT_PREVIEW}`);

    // 5. Verify Context Window Water Vial Popover + Quota + Vial<->Bar Toggle (clicked via native #ctx-btn)
    await monitorSession.evaluate(`(() => {
      document.getElementById('ctx-btn')?.click();
    })()`);
    await sleep(360);

    const vialReport = await monitorSession.evaluate(`(() => {
      const pop = document.getElementById('ctx-popover');
      const cv = pop?.querySelector('canvas[data-pv-vial-canvas="1"]');
      const rect = cv?.getBoundingClientRect?.();
      let glError = 0;
      if (cv) {
        const gl = cv.getContext('webgl2');
        if (gl) glError = gl.getError();
      }
      return {
        enhanced: pop?.getAttribute('data-orca-prism-context-popover'),
        mode: pop?.getAttribute('data-pv-mode'),
        width: pop?.getBoundingClientRect?.().width,
        vialCanvas: cv ? { w: cv.width, h: cv.height, rect: rect ? { x: rect.left, y: rect.top, width: rect.width, height: rect.height } : null, glError } : null,
        segCount: pop?.querySelectorAll('.orca-pv-seg').length || 0,
        quotaVisible: pop?.querySelector('.orca-pv-qt') ? !pop.querySelector('.orca-pv-qt').hidden : false,
        quotaTabs: pop?.querySelectorAll('.orca-pv-qtab').length || 0,
        quotaRows: pop?.querySelectorAll('.orca-pv-qrow').length || 0,
        heroText: pop?.querySelector('.orca-pv-hero')?.textContent || '',
        teleText: pop?.querySelector('.orca-pv-tl-l')?.textContent || '',
        vialState: window.__orcaPrism?.state?.contextVial || null,
      };
    })()`);
    console.log('[smoke] Context vial popover report:', JSON.stringify(vialReport, null, 2));
    assert.equal(vialReport.enhanced, '1');
    assert.equal(vialReport.mode, 'vial');
    assert.ok(vialReport.width >= 380, `Expected ~396px vial popover width, got ${vialReport.width}`);
    assert.ok(vialReport.vialCanvas && vialReport.vialCanvas.w > 0 && vialReport.vialCanvas.h > 0, 'Vial canvas must mount');
    assert.equal(vialReport.vialCanvas.glError, 0, 'Vial WebGL2 context must have zero GL errors');
    assert.equal(vialReport.segCount, 3, 'Breakdown bar must have 3 segments');
    assert.equal(vialReport.quotaVisible, true, 'Real quota section must render');
    assert.equal(vialReport.quotaTabs, 2, 'Gemini & Claude quota switcher tabs must render');
    assert.equal(vialReport.quotaRows, 2, '5h & weekly quota bars must render');

    // Verify real GPU-composited pixels on the vial canvas via clipped CDP capture
    const vialClipShot = await monitorSession.send('Page.captureScreenshot', {
      format: 'png',
      clip: { ...vialReport.vialCanvas.rect, scale: 1 },
    }, 8000);
    const vialClipBuf = Buffer.from(vialClipShot.data, 'base64');
    console.log(`[smoke] Clipped vial canvas PNG size: ${vialClipBuf.length} bytes`);
    assert.ok(vialClipBuf.length > 1500, `Vial canvas should render rich non-blank graphics (got ${vialClipBuf.length} bytes)`);

    // Save Context Vial screenshot
    const vialShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
    fs.writeFileSync(SCREENSHOT_VIAL, Buffer.from(vialShot.data, 'base64'));
    console.log(`[smoke] Saved vial screenshot to ${SCREENSHOT_VIAL}`);

    // Verify Vial <-> Bar toggle
    await monitorSession.evaluate(`(() => {
      document.querySelector('#ctx-popover [data-pv-toggle="1"]')?.click();
    })()`);
    await sleep(140);
    const barModeCheck = await monitorSession.evaluate(`(() => ({
      mode: document.getElementById('ctx-popover')?.getAttribute('data-pv-mode'),
      width: document.getElementById('ctx-popover')?.getBoundingClientRect?.().width,
      railHidden: document.querySelector('#ctx-popover .orca-pv-rail')?.hidden,
    }))()`);
    assert.equal(barModeCheck.mode, 'bar');
    assert.equal(barModeCheck.railHidden, true);
    assert.ok(barModeCheck.width <= 312, `Expected ~304px bar width, got ${barModeCheck.width}`);

    // Toggle back to vial and close context popover
    await monitorSession.evaluate(`(() => {
      document.querySelector('#ctx-popover [data-pv-toggle="1"]')?.click();
      document.getElementById('ctx-btn')?.click();
    })()`);
    await sleep(160);

    // 6. Verify Model Selector & Reasoning Effort Starfield / Claude Dither Slider
    await monitorSession.evaluate(`(() => {
      document.getElementById('model-btn')?.click();
    })()`);
    await sleep(300);

    const effortReport = await monitorSession.evaluate(`(() => {
      const pop = document.getElementById('model-popover');
      const shell = document.getElementById('effort-shell');
      const row = pop?.querySelector('[data-option-id="effort"]');
      const slider = document.getElementById('effort-slider');
      const root = row?.querySelector('.ces-root');
      const valEl = row?.querySelector('.ces-ag-effort-value');
      const titleEl = row?.querySelector('.ces-ag-effort-title');
      return {
        modelPopAttr: pop?.getAttribute('data-orca-prism-model-popover'),
        effortShellAttr: shell?.getAttribute('data-orca-prism-effort-shell'),
        effortShellHeight: shell?.getBoundingClientRect?.().height || 0,
        spacerHidden: document.getElementById('empty-chip-spacer')?.getAttribute('data-orca-prism-native-hidden'),
        skeGridHidden: document.getElementById('ske-grid-label')?.getAttribute('data-orca-prism-native-hidden'),
        sliderWidth: slider?.getBoundingClientRect?.().width || 0,
        effortEnhanced: row?.getAttribute('data-orca-prism-effort-enhanced'),
        theme: root?.getAttribute('data-theme'),
        energy: root?.getAttribute('data-energy'),
        starCount: row?.querySelectorAll('.ces-star').length || 0,
        hasEnergyBar: Boolean(row?.querySelector('.ces-energy')),
        hasKnob: Boolean(row?.querySelector('.ces-knob')),
        tickCount: row?.querySelectorAll('.ces-tick').length || 0,
        titleText: titleEl?.textContent || '',
        valText: valEl?.textContent || '',
        valColor: valEl?.style?.color || '',
      };
    })()`);
    console.log('[smoke] Effort slider report:', JSON.stringify(effortReport, null, 2));
    assert.equal(effortReport.modelPopAttr, '1');
    assert.equal(effortReport.effortShellAttr, '1', 'h-[38px] switcher wrapper must get effort-shell attribute');
    assert.ok(effortReport.effortShellHeight >= 54, `Effort shell must expand beyond 38px, got ${effortReport.effortShellHeight}`);
    assert.equal(effortReport.spacerHidden, '1', 'Empty .grid.shrink-0 chip spacer must be hidden');
    assert.equal(effortReport.skeGridHidden, '1', 'Native SKe span.relative.grid wrapper must be hidden');
    assert.ok(effortReport.sliderWidth >= 240, `Capsule slider must span full width, got ${effortReport.sliderWidth}`);
    assert.equal(effortReport.effortEnhanced, '1');
    assert.equal(effortReport.theme, 'codex');
    assert.equal(effortReport.energy, '1');
    assert.equal(effortReport.starCount, 22, 'Must render all 22 deterministic starfield particles');
    assert.equal(effortReport.hasEnergyBar, true);
    assert.equal(effortReport.hasKnob, true);
    assert.equal(effortReport.tickCount, 4);
    assert.equal(effortReport.titleText, '推理等级');
    assert.equal(effortReport.valText, 'High');
    assert.ok(effortReport.valColor.length > 0);

    // Save Effort Starfield Slider screenshot
    const effortShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
    fs.writeFileSync(SCREENSHOT_EFFORT, Buffer.from(effortShot.data, 'base64'));
    console.log(`[smoke] Saved effort slider screenshot to ${SCREENSHOT_EFFORT}`);

    // Test keyboard navigation on native slider -> High (2) -> XHigh (3)
    await monitorSession.evaluate(`(() => {
      const sl = document.getElementById('effort-slider');
      sl.focus();
      sl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    })()`);
    await sleep(160);
    const afterKey = await monitorSession.evaluate(`(() => ({
      ariaValNow: document.getElementById('effort-slider')?.getAttribute('aria-valuenow'),
      triggerEffort: document.getElementById('model-effort-span')?.textContent,
      glowValText: document.querySelector('[data-option-id="effort"] .ces-ag-effort-value')?.textContent,
      isMax: document.querySelector('[data-option-id="effort"]')?.getAttribute('data-ces-max'),
    }))()`);
    console.log('[smoke] After ArrowRight on effort slider:', JSON.stringify(afterKey));
    assert.equal(afterKey.ariaValNow, '3');
    assert.equal(afterKey.triggerEffort, 'XHigh');
    assert.equal(afterKey.glowValText, 'XHigh');
    assert.equal(afterKey.isMax, 'true');

    // Test Claude model switch triggers Claude pixel-matrix dither canvas
    await monitorSession.evaluate(`(() => {
      const claudeOpt = document.querySelector('.model-opt[data-model-name="Claude Opus 5.5"]');
      claudeOpt?.click();
      window.__orcaPrism?.refresh?.();
    })()`);
    await sleep(220);
    const claudeCheck = await monitorSession.evaluate(`(() => {
      const root = document.querySelector('[data-option-id="effort"] .ces-root');
      const cv = root?.querySelector('.ces-claude-canvas');
      return {
        theme: root?.getAttribute('data-theme'),
        canvasDisplay: cv ? getComputedStyle(cv).display : 'none',
        canvasW: cv?.width || 0,
        canvasH: cv?.height || 0,
      };
    })()`);
    console.log('[smoke] Claude dither slider check:', JSON.stringify(claudeCheck));
    assert.equal(claudeCheck.theme, 'claude');
    assert.equal(claudeCheck.canvasDisplay, 'block', 'Claude dither canvas must become visible for Claude models');
    assert.ok(claudeCheck.canvasW > 0 && claudeCheck.canvasH > 0);

    // 7. Verify core Phase 1 invariants remain intact (composer unclipping, mascots, prism rim, video hidden)
    const baseReport = await monitorSession.evaluate(`(() => {
      const composer = document.querySelector('.native-chat-composer-card');
      const composerCs = getComputedStyle(composer);
      const composerRect = composer.getBoundingClientRect();
      const stage = composer.querySelector('.ag-cs-crab.ag-cs-dual-stage');
      const actors = Array.from(stage?.querySelectorAll('.ag-v2-mascot-actor') || []).map((a) => ({
        aboveComposerTop: a.getBoundingClientRect().top < composerRect.top,
      }));
      return {
        backdropExists: Boolean(document.getElementById('orca-prism-backdrop')),
        composerContain: composerCs.contain,
        composerOverflow: composerCs.overflow,
        composerRimExists: Boolean(composer.querySelector('.ag-cs-prism-rim-cv')),
        actorCount: actors.length,
        allAbove: actors.every((a) => a.aboveComposerTop),
      };
    })()`);
    assert.equal(baseReport.backdropExists, true);
    assert.notEqual(baseReport.composerContain, 'paint');
    assert.equal(baseReport.composerOverflow, 'visible');
    assert.equal(baseReport.composerRimExists, true);
    assert.equal(baseReport.actorCount, 2);
    assert.equal(baseReport.allAbove, true);

    // Verify status command
    const statusRes = await runStatusOnce({ portFile });
    assert.equal(statusRes.cdpConnected, true);
    assert.equal(statusRes.targets[0]?.status?.active, true);

    // 8. Trigger lossless remove while popovers exist & assert ZERO residue!
    const removeRes = await runRemoveOnce({ portFile });
    assert.equal(removeRes.ok, true);

    const afterRemove = await monitorSession.evaluate(`(() => ({
      dataOrcaPrism: document.documentElement.getAttribute('data-orca-prism'),
      dataAgStyle: document.documentElement.getAttribute('data-ag-cs-style'),
      hasGlobal: typeof window.__orcaPrism !== 'undefined',
      styleEl: Boolean(document.getElementById('orca-prism-style')),
      backdropEl: Boolean(document.getElementById('orca-prism-backdrop')),
      clickRippleEl: Boolean(document.getElementById('orca-prism-click-ripples')),
      pulseBarEl: Boolean(document.getElementById('orca-prism-pulse-bar')),
      ownedCount: document.querySelectorAll('[data-orca-prism-owned="1"]').length,
      nativeHiddenCount: document.querySelectorAll('[data-orca-prism-native-hidden]').length,
      ctxPopoverAttrCount: document.querySelectorAll('[data-orca-prism-context-popover]').length,
      ctxStyledAttrCount: document.querySelectorAll('[data-orca-prism-ctx-styled], [data-orca-ctx-warn], [data-orca-ctx-empty]').length,
      effortAttrCount: document.querySelectorAll('[data-orca-prism-effort-enhanced], [data-orca-prism-effort-shell], [data-orca-prism-effort-wrap]').length,
      tintedCount: document.querySelectorAll('[data-orca-prism-effort-tinted]').length,
      mascotCount: document.querySelectorAll('.ag-cs-dual-stage, .ag-cs-crab').length,
      rimCanvasCount: document.querySelectorAll('.ag-cs-prism-rim-cv').length,
      prismBoxAttrCount: document.querySelectorAll('[data-ag-cs-prism-box]').length,
      caretCount: document.querySelectorAll('.ag-cs-smooth-caret').length,
      modelEffortRestoredColor: document.getElementById('model-effort-span')?.style?.color || '',
    }))()`);

    console.log('[smoke] Post-remove inspection:', JSON.stringify(afterRemove, null, 2));
    assert.equal(afterRemove.dataOrcaPrism, null);
    assert.equal(afterRemove.dataAgStyle, null);
    assert.equal(afterRemove.hasGlobal, false);
    assert.equal(afterRemove.styleEl, false);
    assert.equal(afterRemove.backdropEl, false);
    assert.equal(afterRemove.clickRippleEl, false);
    assert.equal(afterRemove.pulseBarEl, false);
    assert.equal(afterRemove.ownedCount, 0);
    assert.equal(afterRemove.nativeHiddenCount, 0);
    assert.equal(afterRemove.ctxPopoverAttrCount, 0);
    assert.equal(afterRemove.ctxStyledAttrCount, 0);
    assert.equal(afterRemove.effortAttrCount, 0);
    assert.equal(afterRemove.tintedCount, 0);
    assert.equal(afterRemove.mascotCount, 0);
    assert.equal(afterRemove.rimCanvasCount, 0);
    assert.equal(afterRemove.prismBoxAttrCount, 0);
    assert.equal(afterRemove.caretCount, 0);
    assert.equal(afterRemove.modelEffortRestoredColor, '');

    // Verify idempotent second remove
    const removeRes2 = await runRemoveOnce({ portFile });
    assert.equal(removeRes2.ok, true);

    assert.equal(pageErrors.length, 0, `Page errors: ${pageErrors.join('; ')}`);
    assert.equal(consoleErrors.length, 0, `Console errors: ${consoleErrors.join('; ')}`);

    console.log('[smoke] ALL PHASE 2 CDP + WEBGL2 + VIAL + EFFORT + TELEMETRY + RIPPLE + TEARDOWN ASSERTIONS PASSED!');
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
