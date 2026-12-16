#!/usr/bin/env node
/**
 * Reproducible Docs Screenshot Capture Script for Orca Prism Suite.
 * Spawns an isolated temporary Headless Chrome process with a clean Orca Agent Chat
 * DOM fixture, injects the real buildInjectBundle() payload over CDP, drives real
 * WebGL2 shaders, streaming telemetry, pointer drags, and Settings UI, and writes
 * optimized PNG assets to docs/assets/themes/ and docs/assets/details/.
 *
 * Never modifies /Applications/Orca.app, /Applications/Orca Prism.app, or $HOME.
 */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildInjectBundle } from '../src/bundle-builder.mjs';
import {
  CdpSession,
  listEligibleOrcaPages,
  readDevToolsActivePort,
} from '../src/cdp-client.mjs';
import { DEFAULT_CONFIG } from '../src/config.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const DOCS_ASSETS_DIR = path.join(REPO_ROOT, 'docs', 'assets');
const THEMES_OUT_DIR = path.join(DOCS_ASSETS_DIR, 'themes');
const DETAILS_OUT_DIR = path.join(DOCS_ASSETS_DIR, 'details');

const VIEWPORT = {
  width: 1280,
  height: 760,
  deviceScaleFactor: 1,
};

const CHROME_CANDIDATES = [
  process.env.ORCA_PRISM_TEST_CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
].filter(Boolean);

function findChromeBinary() {
  for (const bin of CHROME_CANDIDATES) {
    if (fs.existsSync(bin)) return bin;
  }
  throw new Error('No Chrome/Chromium binary found for docs screenshot capture.');
}

function hasFfmpeg() {
  try {
    execFileSync('which', ['ffmpeg'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

const FFMPEG_AVAILABLE = hasFfmpeg();

function saveOptimizedPng(outPath, pngBuffer) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  if (!FFMPEG_AVAILABLE) {
    fs.writeFileSync(outPath, pngBuffer);
    return;
  }
  const rawTmp = `${outPath}.raw.png`;
  try {
    fs.writeFileSync(rawTmp, pngBuffer);
    execFileSync(
      'ffmpeg',
      ['-y', '-loglevel', 'error', '-i', rawTmp, '-compression_level', '9', '-pred', 'mixed', outPath],
      { stdio: 'pipe' }
    );
    if (!fs.existsSync(outPath) || fs.statSync(outPath).size === 0) {
      fs.writeFileSync(outPath, pngBuffer);
    }
  } finally {
    if (fs.existsSync(rawTmp)) fs.unlinkSync(rawTmp);
  }
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForPortFile(portFile, timeoutMs = 12000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const parsed = readDevToolsActivePort(portFile);
    if (parsed?.port) return parsed;
    await sleep(120);
  }
  throw new Error(`Timed out waiting for ${portFile}`);
}

function buildShowcaseFixtureHtml() {
  return `<!doctype html>
<html lang="en" class="native-shell dark" data-native-chat-scheme="dark" data-plugin-app-theme="" style="--tab-bar: #0D0F14; --card: #12141A; --app-canvas: var(--tab-bar, var(--card)); --tab-active-base: var(--tab-bar, var(--card)); --background: #0B0B0E; --chat-pane: color-mix(in srgb, #F2F2F5 5%, #0B0B0E); --chat-canvas: color-mix(in srgb, #F2F2F5 5%, #0B0B0E); --chat-user-message: #171E2E;">
<head>
  <meta charset="UTF-8" />
  <title>Orca</title>
  <script>
    try {
      Object.defineProperty(navigator, 'language', { get: function () { return 'en-US'; }, configurable: true });
      Object.defineProperty(navigator, 'languages', { get: function () { return ['en-US', 'en']; }, configurable: true });
    } catch {}
  </script>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%; height: 100%; overflow: hidden;
      background: #111216; color: #f2f2f5;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", "Segoe UI", sans-serif;
      font-size: 13.5px;
      -webkit-font-smoothing: antialiased;
    }
    #root { width: 100%; height: 100%; display: flex; flex-direction: column; }
    .theme-background-video {
      position: fixed; inset: 0; z-index: -1; pointer-events: none;
    }
    .app-layout {
      display: grid; grid-template-columns: 236px 1fr 244px;
      width: 100%; flex: 1; min-height: 0;
    }
    [data-app-left-column] {
      background: #14151a; border-right: 1px solid rgba(255,255,255,0.08);
      padding: 12px 11px; display: flex; flex-direction: column; gap: 8px;
    }
    .rail-strip {
      display: flex; align-items: center; gap: 6px; padding-bottom: 8px;
      border-bottom: 1px solid rgba(255,255,255,0.06);
    }
    .rail-btn {
      width: 28px; height: 28px; border-radius: 7px; border: 1px solid transparent;
      background: transparent; color: #b4b8c8; font-size: 13px; cursor: pointer;
      display: inline-flex; align-items: center; justify-content: center;
    }
    .bot-chat-item {
      width: 100%; text-align: left; padding: 7px 10px; border-radius: 8px;
      border: 1px solid rgba(255,255,255,0.05); background: rgba(255,255,255,0.025);
      color: #d8dae5; font-size: 12px; cursor: pointer;
    }
    .sidebar-head-row {
      display: flex; align-items: center; justify-content: space-between; gap: 6px;
    }
    .sidebar-title {
      font-size: 11px; color: #8a8a98; text-transform: uppercase;
      letter-spacing: 0.06em; padding: 3px 6px; font-weight: 600;
    }
    [data-worktree-card-surface] {
      padding: 9px 11px; border-radius: 10px; background: #1a1c22;
      border: 1px solid rgba(255,255,255,0.06); cursor: pointer;
    }
    .wt-name { font-weight: 600; font-size: 12.5px; color: #f2f2f5; }
    .wt-sub { font-size: 11px; color: #8a8a98; margin-top: 2px; }
    [data-app-page-column] {
      display: flex; flex-direction: column; min-width: 0; height: 100%;
      background: #0D0F14;
    }
    [data-shell-card],
    .app-shell-frame[data-shell-card] {
      display: flex; flex-direction: column; min-width: 0; height: 100%;
      background: #101116;
    }
    [data-workspace-shell-content] {
      position: relative; flex: 1; display: flex; flex-direction: column; min-height: 0;
    }
    [data-shell-card] [data-workspace-shell-content]::before {
      content: ""; position: absolute; inset: 0; z-index: -1;
      background-color: var(--background);
    }
    [data-tab-group-strip-id] {
      height: 40px; display: flex; align-items: center; gap: 8px; padding: 0 14px;
      background: #16171d; border-bottom: 1px solid rgba(255,255,255,0.08);
      font-size: 12.5px; color: #c4c4ce;
    }
    .tab-pill {
      padding: 5px 12px; border-radius: 8px; background: rgba(255,255,255,0.05);
      border: 1px solid rgba(255,255,255,0.08);
      color: #f2f2f5; font-weight: 500; font-size: 12px; cursor: pointer;
    }
    .right-tabs-row { display: flex; align-items: center; gap: 6px; }
    .right-sidebar-header-tab {
      padding: 4px 10px; border-radius: 7px; border: 1px solid rgba(255,255,255,0.07);
      background: rgba(255,255,255,0.03); color: #cbd5e1; font-size: 11.5px; cursor: pointer;
    }
    [data-tab-group-body-id] {
      flex: 1; display: flex; flex-direction: column; min-height: 0;
      background: #101116; position: relative;
    }
    .tab-group-canvas {
      flex: 1; display: flex; flex-direction: column; min-height: 0;
      background-color: var(--app-canvas);
    }
    [data-shell-card] .tab-group-canvas { background-color: var(--tab-active-base); }
    [data-workspace-surface-id],
    [data-retained-pane-host],
    [data-pane-card] {
      flex: 1; display: flex; flex-direction: column; min-height: 0;
      background: #0D0F14;
    }
    [data-terminal-workbench-container] {
      flex: 1; display: flex; flex-direction: column; min-height: 0;
      background: #101116; position: relative;
    }
    [data-terminal-chat-pane] { flex: 1; display: flex; flex-direction: column; min-height: 0; }
    [data-terminal-chat-pane]:is([data-pane-zoomed], :not(.has-multiple-panes)) { background: #0B0B0E; }
    [data-terminal-chat-pane]:not([data-pane-zoomed]) .pane:has(> .native-chat-pane-shell) {
      flex: 1; display: flex; flex-direction: column; min-height: 0; background: #0B0B0E;
    }
    [data-terminal-chat-pane] .native-chat-pane-shell {
      flex: 1; display: flex; flex-direction: column; min-height: 0; background-color: #0B0B0E;
    }
    :root:is([data-window-material], [data-theme-background]) .app-shell-frame[data-shell-card] { background-color: rgba(0, 0, 0, 0); }
    :root:is([data-window-material], [data-theme-background]) [data-shell-card] [data-workspace-shell-content]::before { background-color: rgba(0, 0, 0, 0); }
    :root:is([data-window-material], [data-theme-background]) .tab-group-canvas { background-color: rgba(0, 0, 0, 0); }
    :root:is([data-theme-background], [data-window-material]) [data-terminal-chat-pane] .native-chat-pane-shell { background-color: rgba(0, 0, 0, 0); }
    :root:is([data-theme-background], [data-window-material]) [data-terminal-chat-pane]:not([data-pane-zoomed]) .pane:has(> .native-chat-pane-shell) { background: 0px 0px; }
    :root:is([data-theme-background], [data-window-material]) [data-terminal-chat-pane]:is([data-pane-zoomed], :not(.has-multiple-panes)) { background: 0px 0px; }
    .bg-chat-pane { background-color: var(--chat-pane); }
    .bg-chat-canvas { background-color: var(--chat-canvas); }
    .bg-chat-user-surface {
      background-color: var(--chat-user-message);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 12px;
      padding: 10px 14px;
      color: #f2f2f5;
      align-self: flex-end;
      max-width: 78%;
      font-size: 13px;
      line-height: 1.48;
    }
    [data-native-chat-root] {
      flex: 1; display: flex; flex-direction: column; justify-content: space-between;
      padding: 20px 32px 22px; width: 100%; margin: 0 auto; min-height: 0;
    }
    .native-chat-inner-pane {
      flex: 1; display: flex; flex-direction: column; justify-content: space-between;
      max-width: 740px; width: 100%; margin: 0 auto; min-height: 0;
    }
    .chat-hero { display: flex; flex-direction: column; gap: 9px; }
    .chat-head-row {
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
    }
    .chat-heading { font-size: 18px; font-weight: 650; letter-spacing: -0.02em; }
    .chat-chip-row { display: flex; align-items: center; gap: 6px; }
    .chat-chip {
      font-size: 10.5px; padding: 3px 8px; border-radius: 999px;
      background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.09);
      color: #b8bccb; font-weight: 500;
    }
    [data-native-chat-message-author="user"] {
      display: flex; flex-direction: column; align-items: flex-end; gap: 3px;
    }
    [data-native-chat-message-author="agent"] {
      position: relative; padding-left: 14px; display: flex; flex-direction: column; gap: 8px;
    }
    [data-native-chat-rail="true"] {
      position: absolute; left: 2px; top: 4px; bottom: 4px; width: 2px;
      background: rgba(255, 255, 255, 0.10); border-radius: 2px;
    }
    [data-native-chat-rail-tick] {
      position: absolute; left: -2px; top: 8px; width: 6px; height: 6px;
      border-radius: 999px; border: 1px solid rgba(255, 255, 255, 0.25); background: #14151b;
    }
    .assistant-reply {
      padding: 0; border-radius: 10px; line-height: 1.5; color: #d8d9e2;
      background: transparent; border: none;
      font-size: 12.6px;
      display: flex; flex-direction: column; gap: 5px;
    }
    .native-chat-markdown h3 { font-size: 13.5px; font-weight: 650; margin: 0 0 2px; }
    .native-chat-markdown p { margin: 0; }
    .native-chat-markdown :not(pre) > code,
    code.inline-code {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11.2px; padding: 1px 5px; border-radius: 5px;
      background: rgba(255,255,255,0.07); border: 1px solid rgba(255,255,255,0.08);
    }
    .native-chat-markdown a { color: #4493f8; text-decoration: underline; }
    .native-chat-markdown blockquote {
      margin: 2px 0; padding: 4px 10px; border-left: 2px solid rgba(255,255,255,0.18); font-size: 11.8px;
    }
    .group\\/chat-card {
      background-color: rgba(0, 0, 0, 0);
      border: 1px solid rgba(255, 255, 255, 0.07);
      border-radius: 9px; padding: 8px 11px; font-size: 11.5px; color: #9ea3b4;
      display: flex; flex-direction: column; gap: 4px;
    }
    .chat-card-head { display: flex; align-items: center; justify-content: space-between; font-size: 11.5px; font-weight: 500; }
    .chat-card-row { display: flex; align-items: center; justify-content: space-between; font-family: ui-monospace, monospace; font-size: 11px; padding: 2px 4px; }
    .text-chat-foreground-faint { color: #7e8394; font-size: 11px; }
    [data-native-chat-composer-scope] { position: relative; margin-top: auto; padding-top: 66px; }
    [data-native-chat-dock] { position: relative; }
    .native-chat-composer-card {
      contain: paint;
      overflow: hidden;
      border-radius: 14px;
      border: 1px solid rgba(255,255,255,0.12);
      background: #17181f;
      padding: 12px 15px 10px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    [data-composer-field] { position: relative; min-height: 38px; }
    [contenteditable="true"] {
      outline: none; min-height: 34px; line-height: 20px; font-size: 13.5px; color: #b7bac8;
      padding: 3px 2px;
    }
    .group\\/toolbar {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      font-size: 12px; color: #9a9ca9;
    }
    .toolbar-side { display: flex; align-items: center; gap: 8px; }
    .composer-pill {
      padding: 4px 10px; border-radius: 999px; background: rgba(255,255,255,0.06);
      border: 1px solid rgba(255,255,255,0.09); color: #e2e4ee; font-size: 12px;
      display: inline-flex; align-items: center; gap: 6px; cursor: pointer;
    }
    [data-right-sidebar-panel] {
      background: #131419; border-left: 1px solid rgba(255,255,255,0.08);
      padding: 12px 11px; display: flex; flex-direction: column; gap: 10px;
    }
    [data-right-sidebar-panel-card] {
      border-radius: 11px; padding: 12px; background: #191a21;
      border: 1px solid rgba(255,255,255,0.08);
      display: flex; flex-direction: column; gap: 6px;
    }
    .diff-row {
      display: flex; align-items: center; justify-content: space-between;
      font-size: 11px; color: #b4b8c7; font-family: ui-monospace, Menlo, monospace;
      padding: 3px 0; border-top: 1px solid rgba(255,255,255,0.05);
    }
    .diff-add { color: #34d399; }
    /* Native Radix Popover portals */
    [data-slot="popover-content"] {
      position: fixed; z-index: 60;
      border-radius: 12px; border: 1px solid rgba(255,255,255,0.12);
      background: #171820; color: #f2f2f5; padding: 12px;
      box-shadow: 0 18px 42px rgba(0,0,0,0.65);
    }
    [data-slot="popover-content"][data-state="closed"] { display: none !important; }
    #ctx-popover { left: 340px; bottom: 132px; width: 280px; }
    #model-popover {
      left: 340px; bottom: 132px; width: 320px;
      display: flex; flex-direction: column; gap: 0; padding: 0; overflow: hidden;
    }
    .ctx-svg-btn {
      width: 26px; height: 26px; padding: 0; border-radius: 999px;
      background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.09);
      color: #5cc6fc; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
    }
    [data-orca-status-bar] {
      height: 24px; min-height: 24px; display: flex; align-items: center; justify-content: space-between;
      padding: 0 10px; background: #14151b; border-top: 1px solid rgba(255,255,255,0.08);
      font-size: 11px; color: #9a9ca9; flex-shrink: 0; overflow: clip;
    }
    .status-left { display: flex; align-items: center; gap: 10px; }
    [data-usage-area] { position: relative; display: flex; align-items: center; min-width: 0; }
    [data-usage-row] { display: flex; align-items: center; gap: 6px; }
    button[data-usage-trigger] {
      display: inline-flex; align-items: center; gap: 6px; background: transparent; border: none;
      color: #d6d8e4; font-size: 11px; cursor: pointer; padding: 1px 4px;
    }
    .inline-flex { display: inline-flex; }
    .items-center { align-items: center; }
    .u-chip { display: inline-flex; align-items: center; gap: 4px; }
    .u-bar {
      display: inline-block; width: 28px; height: 4px; border-radius: 999px;
      background: rgba(255,255,255,0.12); overflow: hidden;
    }
    .u-bar > span { display: block; height: 100%; border-radius: 999px; }
    .bg-emerald-500 { background: #10b981; }
    .bg-red-500 { background: #ef4444; }
    button[data-usage-refresh] {
      width: 18px; height: 18px; display: inline-flex; align-items: center; justify-content: center;
      border: none; background: transparent; color: #8a8a98; cursor: pointer; border-radius: 4px;
    }
    /* Settings -> Appearance overlay */
    #orca-settings-overlay {
      position: fixed; inset: 0; z-index: 45;
      display: none; grid-template-columns: 204px 1fr;
      background: rgba(11, 12, 17, 0.96);
      color: #f2f2f5;
    }
    #orca-settings-overlay[data-open="true"] { display: grid; }
    .settings-nav {
      border-right: 1px solid rgba(255,255,255,0.08);
      background: rgba(16, 17, 23, 0.9);
      padding: 20px 12px; display: flex; flex-direction: column; gap: 4px;
    }
    .settings-nav-title {
      font-size: 11px; font-weight: 600; color: #8a8a98; text-transform: uppercase;
      letter-spacing: 0.06em; padding: 0 10px 8px;
    }
    .settings-nav-item {
      padding: 7px 11px; border-radius: 8px; font-size: 12.5px; color: #a1a1aa;
    }
    .settings-nav-item.is-active {
      background: rgba(255,255,255,0.08); color: #fafafa; font-weight: 600;
    }
    .settings-main {
      padding: 20px 32px; overflow-y: auto; max-width: 960px; width: 100%;
    }
    .settings-sec-head { margin-bottom: 12px; }
    .settings-sec-head h2 { font-size: 18px; font-weight: 650; letter-spacing: -0.02em; color: #fafafa; }
    .settings-sec-head p { font-size: 12px; color: #9a9ca9; margin-top: 3px; }
    .flex { display: flex; }
    .flex-col { flex-direction: column; }
    .gap-8 { gap: 14px; }
    .settings-group {
      border-radius: 13px; border: 1px solid rgba(255,255,255,0.09);
      background: rgba(20, 22, 30, 0.74); padding: 12px 16px;
      display: flex; flex-direction: column; gap: 8px;
    }
    .settings-group-title { font-size: 12.5px; font-weight: 600; color: #e4e4e7; }
    .settings-row {
      display: flex; align-items: center; justify-content: space-between;
      font-size: 12px; color: #c4c4ce; padding: 5px 0 0;
      border-top: 1px solid rgba(255,255,255,0.06);
    }
    .settings-pill {
      padding: 2px 9px; border-radius: 999px; font-size: 11px;
      background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.1);
      color: #e4e4e7;
    }
    .size-24 { width: 96px; height: 96px; }
    .rounded-2xl { border-radius: 18px; }
    .object-contain { object-fit: contain; }
    .items-center { align-items: center; }
    .justify-center { justify-content: center; }
    .gap-2 { gap: 8px; }
    .gap-3 { gap: 12px; }
    .native-icon-nav-btn {
      width: 30px; height: 30px; border-radius: 999px;
      border: 1px solid rgba(255,255,255,0.12); background: rgba(255,255,255,0.05);
      color: #e4e4e7; font-size: 16px; cursor: pointer;
      display: inline-flex; align-items: center; justify-content: center;
    }
    .native-icon-action-btn {
      padding: 5px 12px; border-radius: 999px;
      border: 1px solid rgba(255,255,255,0.12); background: rgba(255,255,255,0.05);
      color: #e4e4e7; font-size: 11.5px; cursor: pointer;
    }
  </style>
</head>
<body>
  <video class="theme-background-video" muted loop></video>
  <div id="root">
    <div class="app-layout">
      <aside data-app-left-column>
        <div class="rail-strip">
          <button type="button" class="rail-btn" data-app-rail-item="chat" aria-current="page" title="Chats">💬</button>
          <button type="button" class="rail-btn" data-app-rail-item="git" title="Changes">⎇</button>
          <button type="button" class="rail-btn" data-app-rail-item="hide" data-app-rail-hide-handle="1" title="Collapse">‹</button>
        </div>
        <div class="sidebar-head-row">
          <div class="sidebar-title">Workspaces</div>
          <button type="button" data-variant="ghost" data-sidebar-section-fold="1" style="background:transparent;border:none;color:#8a8a98;font-size:11px;cursor:pointer;">▾</button>
        </div>
        <div data-sidebar-content-shell>
          <div data-worktree-sidebar-container style="display:flex;flex-direction:column;gap:7px;">
            <div data-worktree-card-surface data-worktree-card-active="true" data-worktree-card-selected="true">
              <div class="wt-name">orca-prism-suite</div>
              <div class="wt-sub">feat/webgl2-aurora • 3 files</div>
            </div>
            <div data-worktree-card-surface>
              <div class="wt-name">prism-shaders</div>
              <div class="wt-sub">shader-pass • clean</div>
            </div>
            <div data-worktree-card-surface>
              <div class="wt-name">main</div>
              <div class="wt-sub">v1.7.1 • 14m ago</div>
            </div>
          </div>
        </div>
        <div class="sidebar-title" style="margin-top:4px;">Threads</div>
        <div style="display:flex;flex-direction:column;gap:5px;">
          <button type="button" class="bot-chat-item" data-bot-sidebar-chat="1" aria-current="true">Optical Shader Pipeline</button>
          <button type="button" class="bot-chat-item" data-bot-sidebar-chat="2">Quota Vial Physics</button>
          <button type="button" class="bot-chat-item" data-bot-sidebar-chat="3">Windows Win32 Launcher</button>
        </div>
      </aside>

      <div data-app-page-column>
        <main class="app-shell-frame" data-shell-card>
          <div data-workspace-shell-content>
            <div data-tab-group-strip-id="main">
              <button type="button" class="tab-pill" data-testid="sortable-tab" data-active="true">Agent Chat — orca-prism-suite</button>
              <button type="button" class="tab-pill" data-testid="sortable-tab" data-active="false">Terminal — zsh</button>
              <button type="button" class="tab-pill" data-testid="sortable-tab" data-active="false">Diff (+142 / -18)</button>
            </div>
            <div data-tab-group-body-id="main">
              <div class="tab-group-canvas">
                <div data-workspace-surface-id="ws-1" data-rendered-active-worktree-id="wt-1">
                  <div data-retained-pane-host>
                    <div data-pane-card>
                      <div data-terminal-workbench-container>
                        <div data-terminal-chat-pane>
                          <div class="pane">
                            <div class="native-chat-pane-shell">
                              <section class="native-chat-appearance bg-chat-canvas" data-native-chat-root data-native-chat-working="false">
                                <div class="native-chat-inner-pane bg-chat-pane">
                                  <div class="chat-hero">
                                    <div class="chat-head-row">
                                      <div class="chat-heading">Optical Shader Pipeline</div>
                                      <div class="chat-chip-row">
                                        <span class="chat-chip">WebGL2</span>
                                        <span class="chat-chip">300 Hz Rim</span>
                                        <span class="chat-chip">Lossless CDP</span>
                                      </div>
                                    </div>
                                    <div data-native-chat-message-author="user">
                                      <div class="bg-chat-user-surface rounded-xl border border-chat-user-border px-3.5 py-2.5 text-sm text-chat-foreground-strong select-text" data-native-chat-user-msg="1">
                                        <div class="native-chat-markdown"><p>Theme the conversation history bubbles, <strong>changed-file cards</strong>, and <code class="bg-accent">--chat-*</code> typography across all 9 presets.</p></div>
                                      </div>
                                      <div data-native-chat-find-skip="true"><time class="text-chat-foreground-faint">19:04</time></div>
                                    </div>
                                    <div data-native-chat-message-author="agent" class="assistant-reply" data-native-chat-find-entry="1" id="reply-box">
                                      <div data-native-chat-rail="true"><span data-native-chat-rail-tick="1"></span></div>
                                      <div class="native-chat-markdown">
                                        <h3>Transcript Surface &amp; Optical Hierarchy</h3>
                                        <p>Injected <strong>theme-native contrast</strong>, <code class="bg-accent">buildThemeCssVars()</code> overrides, and <a href="#theme-spec">cohesive links</a> over CDP.</p>
                                        <blockquote>Frosted glass cards &amp; crisp prose sit naturally over the live WebGL2 ASCII matrix.</blockquote>
                                      </div>
                                      <div class="group/chat-card rounded-lg border border-chat-code-border p-2 text-xs text-chat-foreground-faint">
                                        <div class="chat-card-head"><span>2 Changed Files <span style="color:#34d399">+18</span> <span style="color:#fb7185">-10</span></span><span>›</span></div>
                                        <div class="chat-card-row"><span>theme-resolver.mjs</span><span>src/ +12 -4 · MJS</span></div>
                                        <div class="chat-card-row"><span>orca-prism.css</span><span>src/ +6 -6 · CSS</span></div>
                                      </div>
                                      <div data-native-chat-message-tone="faint" class="text-chat-foreground-faint">Worked for 2m 22s ›</div>
                                    </div>
                                  </div>

                                  <div data-native-chat-composer-scope>
                                    <div data-native-chat-dock>
                                      <div class="native-chat-composer-card">
                                        <div data-composer-field class="bg-chat-pane">
                                          <div id="composer-editor" data-native-chat-prompt-editor="true" contenteditable="true" role="textbox">Ask anything, @ to mention files, / for commands...</div>
                                        </div>
                                        <div class="group/toolbar">
                                          <div class="toolbar-side">
                                            <div data-composer-control="model">
                                              <button id="model-btn" type="button" class="composer-pill" aria-haspopup="dialog" aria-expanded="false">
                                                <span data-composer-label="true">
                                                  <span id="model-name-span">Gemini 4 Hydrogen</span>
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
                                                aria-label="Context 158k / 512k tokens (31%)"
                                              ><svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6" stroke="rgba(148,163,184,0.28)" stroke-width="2.2"/><circle cx="8" cy="8" r="6" stroke="#5cc6fc" stroke-width="2.2" stroke-dasharray="11.7 37.7" transform="rotate(-90 8 8)"/></svg></button>
                                            </div>
                                            <button id="send-btn" type="button" class="composer-pill" data-slot="button" data-variant="default" aria-label="Send">Send</button>
                                          </div>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </section>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>

      <aside data-right-sidebar-panel>
        <div class="right-tabs-row">
          <button type="button" class="right-sidebar-header-tab" role="tab" aria-selected="true">Inspector</button>
          <button type="button" class="right-sidebar-header-tab" data-activity-item-id="diff" role="tab" aria-selected="false">Diff</button>
        </div>
        <div data-right-sidebar-panel-card>
          <div class="wt-name">Optical Telemetry</div>
          <div class="wt-sub" style="line-height:1.45;">WebGL2 aurora, ASCII ripples, 300Hz rim, liquid vials &amp; live TPS bridge active.</div>
        </div>
        <div data-right-sidebar-panel-card>
          <div class="wt-name" style="margin-bottom:4px;">Modified Files</div>
          <div class="diff-row"><span>orca-context-vial.js</span><span class="diff-add">+84</span></div>
          <div class="diff-row"><span>orca-button-fx.js</span><span class="diff-add">+38</span></div>
          <div class="diff-row"><span>orca-mascot-adapter.js</span><span class="diff-add">+20</span></div>
        </div>
      </aside>
    </div>

    <footer data-orca-status-bar>
      <div class="status-left">
        <span>orca-prism-suite • feat/webgl2-aurora</span>
        <span>v1.7.1</span>
      </div>
      <div data-usage-area>
        <div data-usage-row>
          <button id="usage-trigger-btn" type="button" data-usage-trigger data-slot="dropdown-menu-trigger" data-state="closed" aria-label="Usage" aria-expanded="false">
            <span id="usage-unit-span">Remaining</span>
            <span class="inline-flex items-center u-chip" data-usage-chip-id="cursor">
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none"><path d="M8 2L14 5.5V10.5L8 14L2 10.5V5.5L8 2Z" stroke="#a78bfa" stroke-width="1.5"/></svg>
              <span class="u-bar" data-usage-bar="true" data-usage-tone="urgent"><span class="bg-red-500" style="width: 0%"></span></span>
              <span>0%</span>
            </span>
            <span class="inline-flex items-center u-chip" data-usage-chip-id="codex">
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="5.5" stroke="#34d399" stroke-width="1.5"/></svg>
              <span class="u-bar" data-usage-bar="true" data-usage-tone="urgent"><span class="bg-red-500" style="width: 4%"></span></span>
              <span>4% 3d 19h</span>
            </span>
            <span class="inline-flex items-center u-chip" data-usage-chip-id="antigravity">
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none"><polygon points="8,1.5 10,6 14.5,8 10,10 8,14.5 6,10 1.5,8 6,6" fill="#60a5fa"/></svg>
              <span class="u-bar" data-usage-bar="true" data-usage-tone="plain"><span class="bg-emerald-500" style="width: 85%"></span></span>
              <span>85%</span>
              <span class="u-bar" data-usage-bar="true" data-usage-tone="plain"><span class="bg-emerald-500" style="width: 65%"></span></span>
              <span>65%</span>
            </span>
            <span class="inline-flex items-center u-chip" data-usage-chip-id="claude">
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none"><path d="M8 2V14M2 8H14M3.8 3.8L12.2 12.2M12.2 3.8L3.8 12.2" stroke="#f59e0b" stroke-width="1.4"/></svg>
              <span class="u-bar" data-usage-bar="true" data-usage-tone="plain"><span class="bg-emerald-500" style="width: 100%"></span></span>
              <span>100%</span>
            </span>
          </button>
          <button id="usage-refresh-btn" type="button" data-usage-refresh aria-label="Refresh usage">↻</button>
        </div>
      </div>
    </footer>
  </div>

  <!-- Settings -> Appearance overlay -->
  <div id="orca-settings-overlay" data-open="false" aria-label="Orca Settings">
    <nav class="settings-nav">
      <div class="settings-nav-title">Settings</div>
      <div class="settings-nav-item">General</div>
      <div class="settings-nav-item is-active">Appearance</div>
      <div class="settings-nav-item">Terminal</div>
      <div class="settings-nav-item">Extensions</div>
    </nav>
    <div id="orca-settings-main" class="settings-main"></div>
  </div>

  <script>
    (function () {
      var now = Date.now();
      var HOUR = 3600000;
      var DAY = 86400000;
      var payload = {
        codex: {
          status: 'ok',
          weekly: { usedPercent: 96, windowMinutes: 10080, resetsAt: new Date(now + 3 * DAY + 19 * HOUR).toISOString() },
        },
        antigravity: {
          status: 'ok',
          buckets: [
            { label: 'Gemini Models · Five Hour', usedPercent: 15, windowMinutes: 300, resetsAt: new Date(now + 4200000).toISOString() },
            { label: 'Gemini Models · Weekly', usedPercent: 35, windowMinutes: 10080, resetsAt: new Date(now + 367200000).toISOString() },
          ],
          session: { usedPercent: 15, windowMinutes: 300, resetsAt: new Date(now + 4200000).toISOString() },
          weekly: { usedPercent: 35, windowMinutes: 10080, resetsAt: new Date(now + 367200000).toISOString() },
        },
        cursor: { status: 'ok', monthly: { usedPercent: 100, windowMinutes: 43200 } },
        claude: { status: 'unavailable' },
      };
      window.__mockAppIcon = 'custom';
      window.api = {
        rateLimits: {
          get: function () { return Promise.resolve(payload); },
          onUpdate: function () { return function () {}; },
        },
        appIcon: {
          importCustom: function () { return Promise.resolve({ ok: true }); },
          removeCustom: function () { return Promise.resolve({ ok: true }); },
          readCustomPreview: function () { return Promise.resolve({ ok: true, dataUrl: '' }); },
        },
        settings: {
          get: function () { return Promise.resolve({ appIcon: window.__mockAppIcon }); },
          set: function (patch) {
            if (patch && patch.appIcon) window.__mockAppIcon = patch.appIcon;
            return Promise.resolve({ ok: true });
          },
          onChanged: function () { return function () {}; },
        },
      };

      window.__setSettingsOpen = function (open) {
        var overlay = document.getElementById('orca-settings-overlay');
        var main = document.getElementById('orca-settings-main');
        if (!overlay || !main) return;
        if (open) {
          overlay.setAttribute('data-open', 'true');
          if (!document.getElementById('appearance')) {
            main.innerHTML =
              '<section id="appearance" data-settings-section="appearance">' +
                '<header class="settings-sec-head">' +
                  '<h2>Appearance</h2>' +
                  '<p>Customize dark surface optics, window material, and theme identity.</p>' +
                '</header>' +
                '<div class="flex flex-col gap-8">' +
                  '<div class="settings-group" data-settings-group-card="1" id="native-app-icon-card">' +
                    '<div class="settings-group-title">App Icon</div>' +
                    '<div class="flex flex-col items-center gap-3">' +
                      '<div class="flex items-center justify-center gap-2">' +
                        '<button type="button" class="native-icon-nav-btn" aria-label="Previous icon">‹</button>' +
                        '<img id="native-app-icon-img" alt="Selected app icon" class="size-24 rounded-2xl object-contain" src="" />' +
                        '<button type="button" class="native-icon-nav-btn" aria-label="Next icon">›</button>' +
                      '</div>' +
                      '<div class="flex items-center gap-2">' +
                        '<button type="button" class="native-icon-action-btn">Replace custom icon…</button>' +
                        '<button type="button" class="native-icon-action-btn">Remove custom icon</button>' +
                      '</div>' +
                    '</div>' +
                  '</div>' +
                  '<div class="settings-group" data-settings-group-card="1">' +
                    '<div class="settings-group-title">Interface</div>' +
                    '<div class="settings-row"><span>Color Scheme</span><span class="settings-pill">Dark (Smoked Obsidian)</span></div>' +
                    '<div class="settings-row"><span>Window Material</span><span class="settings-pill">Smoked Glass</span></div>' +
                  '</div>' +
                '</div>' +
              '</section>';
          }
        } else {
          overlay.setAttribute('data-open', 'false');
          main.innerHTML = '';
        }
      };
    })();
  </script>
</body>
</html>`;
}

async function performMouseMoveAndClick(session, x, y) {
  await session.send('Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    x: Math.round(x - 60),
    y: Math.round(y),
    button: 'none',
    buttons: 0,
  }, 3000);
  await sleep(25);
  await session.send('Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    x: Math.round(x),
    y: Math.round(y),
    button: 'none',
    buttons: 0,
  }, 3000);
  await sleep(25);
  await session.send('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    x: Math.round(x),
    y: Math.round(y),
    button: 'left',
    buttons: 1,
    clickCount: 1,
  }, 3000);
  await session.send('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x: Math.round(x),
    y: Math.round(y),
    button: 'left',
    buttons: 0,
    clickCount: 1,
  }, 3000);
}

async function performRealMouseDrag(session, fromX, fromY, toX, toY, steps = 10) {
  await session.send('Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    x: Math.round(fromX),
    y: Math.round(fromY),
    button: 'none',
    buttons: 0,
  }, 3000);
  await sleep(30);
  await session.send('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    x: Math.round(fromX),
    y: Math.round(fromY),
    button: 'left',
    buttons: 1,
    clickCount: 1,
  }, 3000);
  await sleep(35);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    await session.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: Math.round(fromX + (toX - fromX) * t),
      y: Math.round(fromY + (toY - fromY) * t),
      button: 'left',
      buttons: 1,
    }, 3000);
    await sleep(16);
  }
  await sleep(75);
  await session.send('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x: Math.round(toX),
    y: Math.round(toY),
    button: 'left',
    buttons: 0,
    clickCount: 1,
  }, 3000);
  await sleep(240);
}

async function exciteBackdropWave(session) {
  const voidPos = await session.evaluate(`(() => {
    const reply = document.getElementById('reply-box');
    const dock = document.querySelector('[data-native-chat-dock]');
    const r1 = reply?.getBoundingClientRect();
    const r2 = dock?.getBoundingClientRect();
    if (!r1 || !r2) return { x: 640, y: 400 };
    return {
      x: Math.round((r1.left + r1.right) * 0.52),
      y: Math.round((r1.bottom + r2.top) * 0.45),
    };
  })()`);
  await performMouseMoveAndClick(session, voidPos.x, voidPos.y);
  await sleep(95);
}

async function simulateRealisticStreamingTurns(session) {
  const turn1Chunks = [
    { text: ' Streaming token delta: initializing WebGL2 ripple field, ', delay: 130 },
    { text: 'calibrating 300Hz prism rim dispersion across smoked-obsidian glass, ', delay: 115 },
    { text: 'and locking dual pixel mascot anchor rails.', delay: 145 },
  ];
  const turn2Chunks = [
    { text: ' Syncing dual 5h and weekly quota water vials ', delay: 140 },
    { text: 'with live WebGL2 meniscus damping physics, ', delay: 105 },
    { text: 'sampling real-time token throughput telemetry ', delay: 160 },
    { text: 'across the oscilloscope curve, ', delay: 95 },
    { text: 'updating peak TPS & TTFT readouts ', delay: 135 },
    { text: 'and committing verified session history cleanly.', delay: 110 },
  ];
  const turns = [turn1Chunks, turn2Chunks];
  for (let turnIdx = 0; turnIdx < turns.length; turnIdx++) {
    await session.evaluate(`(() => {
      const root = document.querySelector('[data-native-chat-root]');
      root.setAttribute('data-native-chat-working', 'true');
    })()`);
    await sleep(110);
    for (const chunk of turns[turnIdx]) {
      await session.evaluate(`(() => {
        const reply = document.getElementById('reply-box');
        if (!reply) return;
        let streamSpan = document.getElementById('stream-live-span');
        if (!streamSpan) {
          streamSpan = document.createElement('span');
          streamSpan.id = 'stream-live-span';
          streamSpan.style.display = 'none';
          reply.appendChild(streamSpan);
        }
        streamSpan.appendChild(document.createTextNode(${JSON.stringify(chunk.text.repeat(2))}));
      })()`);
      await sleep(chunk.delay);
    }
    await session.evaluate(`(() => {
      const root = document.querySelector('[data-native-chat-root]');
      root.setAttribute('data-native-chat-working', 'false');
    })()`);
    await sleep(150);
  }
  const tele = await session.evaluate(`window.__orcaPrism?.state?.streamTelemetry || null`);
  assert.ok(tele && tele.turnHistoryCount === 2 && tele.peakTps > 0, `Expected real telemetry after streaming, got ${JSON.stringify(tele)}`);
}

async function captureClippedPng(session, outPath, clip) {
  const params = { format: 'png' };
  if (clip) {
    params.clip = {
      x: Math.max(0, Math.round(clip.x)),
      y: Math.max(0, Math.round(clip.y)),
      width: Math.max(100, Math.round(clip.width)),
      height: Math.max(100, Math.round(clip.height)),
      scale: Number.isFinite(clip.scale) && clip.scale > 0 ? clip.scale : 1,
    };
  }
  const res = await session.send('Page.captureScreenshot', params, 10000);
  const buf = Buffer.from(res.data, 'base64');
  saveOptimizedPng(outPath, buf);
  const sizeKb = (fs.statSync(outPath).size / 1024).toFixed(1);
  console.log(`[docs-shot] Saved ${path.isAbsolute(outPath) && !outPath.startsWith(REPO_ROOT) ? outPath : path.relative(REPO_ROOT, outPath)} (${sizeKb} KB)`);
}

async function main() {
  const chromeBin = findChromeBinary();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orca-prism-docs-shots-'));
  const profileDir = path.join(tmpDir, 'chrome-profile');
  const rendererDir = path.join(tmpDir, 'out', 'renderer');
  const iconsDir = path.join(tmpDir, 'icons');
  fs.mkdirSync(profileDir, { recursive: true });
  fs.mkdirSync(rendererDir, { recursive: true });

  const fixturePath = path.join(rendererDir, 'index.html');
  fs.writeFileSync(fixturePath, buildShowcaseFixtureHtml(), 'utf8');
  const fixtureUrl = `file://${fixturePath}`;

  const chrome = spawn(
    chromeBin,
    [
      '--headless=new',
      '--lang=en-US',
      '--remote-debugging-port=0',
      `--user-data-dir=${profileDir}`,
      `--window-size=${VIEWPORT.width},${VIEWPORT.height}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      fixtureUrl,
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );

  let session = null;

  try {
    const portFile = path.join(profileDir, 'DevToolsActivePort');
    const portInfo = await waitForPortFile(portFile, 12000);
    let pages = [];
    for (let i = 0; i < 30; i++) {
      pages = await listEligibleOrcaPages(portInfo.port);
      if (pages.length > 0) break;
      await sleep(120);
    }
    assert.equal(pages.length, 1, `Expected 1 eligible page, got ${pages.length}`);

    session = await CdpSession.connect(pages[0].webSocketDebuggerUrl, 5000);
    await session.send('Runtime.enable');
    await session.send('Page.enable');
    await session.send('Runtime.addBinding', { name: '__orcaPrismBridge' }).catch(() => {});
    await session.send('Emulation.setDeviceMetricsOverride', {
      width: VIEWPORT.width,
      height: VIEWPORT.height,
      deviceScaleFactor: VIEWPORT.deviceScaleFactor,
      mobile: false,
    });

    const bundle = buildInjectBundle(
      {
        ...DEFAULT_CONFIG,
        theme: 'obsidian',
        autoCheckUpdates: true,
      },
      {
        rootDir: REPO_ROOT,
        iconsDir,
        appVersion: '1.7.1',
        updateState: {
          schemaVersion: 1,
          status: 'up-to-date',
          currentVersion: '1.7.1',
          latestVersion: '1.7.1',
          hasUpdate: false,
          notes: '',
          releaseUrl: 'https://github.com/Fishkiller111/orca-prism-suite/releases/tag/v1.7.1',
          publishedAt: null,
          asset: null,
          checkedAt: new Date().toISOString(),
          lastUpdatedAt: null,
          progress: null,
          error: null,
          autoCheckUpdates: true,
        },
      }
    );

    const injectEval = await session.evaluate(bundle.script);
    assert.ok(injectEval, 'Bundle injection must succeed');
    await sleep(350);

    // Populate real streaming telemetry so pulse bar shows measured tok/s across all theme screenshots
    await simulateRealisticStreamingTurns(session);

    // 1. Capture all 9 built-in themes + 2x close-ups for flagship themes
    const themeOrder = ['obsidian', 'vampire', 'ember', 'sakura-noir', 'cyber-jade', 'aurum-sovereign', 'cyberpunk-2077', 'bloodborne', 'warhammer-chaos'];
    for (const themeId of themeOrder) {
      await session.evaluate(`window.__orcaPrism.applyTheme(${JSON.stringify(themeId)})`);
      await sleep(themeId === 'bloodborne' || themeId === 'cyberpunk-2077' || themeId === 'warhammer-chaos' ? 420 : 320);
      await exciteBackdropWave(session);
      await captureClippedPng(session, path.join(THEMES_OUT_DIR, `${themeId}.png`));
      if (themeId === 'bloodborne' || themeId === 'cyberpunk-2077') {
        const closeupClip = await session.evaluate(`(() => {
          const hero = document.querySelector('.chat-hero')?.getBoundingClientRect();
          if (!hero) return null;
          return {
            x: Math.max(0, hero.left - 18),
            y: Math.max(0, hero.top - 10),
            width: Math.min(window.innerWidth, hero.width + 36),
            height: Math.min(window.innerHeight, hero.height + 24),
            scale: 2,
          };
        })()`);
        if (closeupClip) {
          const outName = themeId === 'bloodborne' ? 'bloodborne-chat-history-closeup.png' : 'cyberpunk-chat-history-closeup.png';
          await captureClippedPng(session, path.join('/tmp', outName), closeupClip);
        }
      }
      if (themeId === 'cyberpunk-2077') {
        const cpCloseups = await session.evaluate(`(() => {
          const bubble = document.querySelector('[data-native-chat-message-author="user"] > div.bg-chat-user-surface')?.getBoundingClientRect();
          const card = document.querySelector('.group\\\\/chat-card')?.getBoundingClientRect();
          const comp = document.querySelector('.native-chat-composer-card')?.getBoundingClientRect();
          const david = document.querySelector('.orca-custom-mascot-actor[data-mascot-id="david-martinez"]')?.getBoundingClientRect();
          const lucy = document.querySelector('.orca-custom-mascot-actor[data-mascot-id="lucy-kushinada"]')?.getBoundingClientRect();
          const weak = document.querySelector('.orca-custom-mascot-actor[data-mascot-id="weak-kingsley"]')?.getBoundingClientRect();
          const talia = document.querySelector('.orca-custom-mascot-actor[data-mascot-id="talia-yang"]')?.getBoundingClientRect();
          const unionRect = (a, b, padX = 24, padTop = 28, padBot = 20) => {
            if (!a && !b) return null;
            const r1 = a || b;
            const r2 = b || a;
            const x = Math.max(0, Math.min(r1.left, r2.left) - padX);
            const y = Math.max(0, Math.min(r1.top, r2.top) - padTop);
            const right = Math.min(window.innerWidth, Math.max(r1.right, r2.right) + padX);
            const bottom = Math.min(window.innerHeight, Math.max(r1.bottom, r2.bottom) + padBot);
            return { x, y, width: right - x, height: bottom - y, scale: 2 };
          };
          const hudChatBottom = comp ? { left: comp.left, right: comp.right, top: comp.top, bottom: comp.bottom } : card;
          return {
            s1Mascots: unionRect(david, lucy, 28, 22, 26),
            s2Mascots: unionRect(weak, talia, 28, 22, 26),
            hudChat: unionRect(bubble, hudChatBottom, 24, 18, 22),
            interlaceHud: comp ? {
              x: Math.max(0, comp.left - 44),
              y: Math.max(0, comp.top - 96),
              width: Math.min(window.innerWidth - Math.max(0, comp.left - 44), comp.width + 88),
              height: Math.min(window.innerHeight - Math.max(0, comp.top - 96), comp.height + 150),
              scale: 2,
            } : null,
          };
        })()`);
        if (cpCloseups.s1Mascots) {
          await captureClippedPng(session, '/tmp/cyberpunk-s1-mascots-closeup.png', cpCloseups.s1Mascots);
        }
        if (cpCloseups.s2Mascots) {
          await captureClippedPng(session, '/tmp/cyberpunk-s2-mascots-closeup.png', cpCloseups.s2Mascots);
        }
        if (cpCloseups.hudChat) {
          await captureClippedPng(session, '/tmp/cyberpunk-hud-chat-closeup.png', cpCloseups.hudChat);
        }
        if (cpCloseups.interlaceHud) {
          await captureClippedPng(session, '/tmp/cyberpunk-interlace-hud-closeup.png', cpCloseups.interlaceHud);
        }
      }
      if (themeId === 'bloodborne') {
        const bbCloseups = await session.evaluate(`(() => {
          const bubble = document.querySelector('[data-native-chat-message-author="user"] > div.bg-chat-user-surface')?.getBoundingClientRect();
          const card = document.querySelector('.group\\\\/chat-card')?.getBoundingClientRect();
          const doll = document.querySelector('.orca-custom-mascot-actor[data-mascot-id="plain-doll"]')?.getBoundingClientRect();
          const greatOne = document.querySelector('.orca-custom-mascot-actor[data-mascot-id="great-one"]')?.getBoundingClientRect();
          const messenger = document.querySelector('.orca-custom-mascot-actor[data-mascot-id="dream-messenger"]')?.getBoundingClientRect();
          const hunter = document.querySelector('.orca-custom-mascot-actor[data-mascot-id="yharnam-hunter"]')?.getBoundingClientRect();
          const unionRect = (a, b, padX = 24, padTop = 28, padBot = 20) => {
            if (!a && !b) return null;
            const r1 = a || b;
            const r2 = b || a;
            const x = Math.max(0, Math.min(r1.left, r2.left) - padX);
            const y = Math.max(0, Math.min(r1.top, r2.top) - padTop);
            const right = Math.min(window.innerWidth, Math.max(r1.right, r2.right) + padX);
            const bottom = Math.min(window.innerHeight, Math.max(r1.bottom, r2.bottom) + padBot);
            return { x, y, width: right - x, height: bottom - y, scale: 2 };
          };
          return {
            chatTentacles: unionRect(bubble, card, 22, 18, 20),
            lanternGlow: unionRect(messenger, hunter, 26, 36, 18),
            greatOneCloseup: unionRect(doll, greatOne, 26, 26, 18),
          };
        })()`);
        if (bbCloseups.chatTentacles) {
          await captureClippedPng(session, '/tmp/bloodborne-chat-tentacles-closeup.png', bbCloseups.chatTentacles);
        }
        if (bbCloseups.lanternGlow) {
          await captureClippedPng(session, '/tmp/bloodborne-lantern-glow-closeup.png', bbCloseups.lanternGlow);
        }
        if (bbCloseups.greatOneCloseup) {
          await captureClippedPng(session, '/tmp/bloodborne-great-one-closeup.png', bbCloseups.greatOneCloseup);
        }
      }
    }

    // 2. Detail 1: Draggable & Stackable Mascots (Vampire Bat stacked on Vampire Count)
    await session.evaluate(`window.__orcaPrism.applyTheme('vampire')`);
    await sleep(300);
    const vampActors = await session.evaluate(`(() => {
      return Array.from(document.querySelectorAll('.orca-custom-mascot-actor')).map((el) => {
        const r = el.getBoundingClientRect();
        return {
          id: el.getAttribute('data-mascot-id'),
          cx: Math.round(r.left + r.width / 2),
          cy: Math.round(r.top + r.height / 2),
          left: r.left,
          right: r.right,
          top: r.top,
          bottom: r.bottom,
        };
      });
    })()`);
    const count = vampActors.find((a) => a.id === 'vampire-count');
    const bat = vampActors.find((a) => a.id === 'vampire-bat');
    assert.ok(count && bat, 'Both vampire-count and vampire-bat must be mounted');
    await performRealMouseDrag(session, bat.cx, bat.cy + 12, count.cx, count.cy - 12);
    await sleep(220);

    const stackCheck = await session.evaluate(`(() => {
      const batEl = document.querySelector('.orca-custom-mascot-actor[data-mascot-id="vampire-bat"]');
      const dock = document.querySelector('[data-native-chat-dock]')?.getBoundingClientRect();
      if (!dock) return { stacked: batEl?.getAttribute('data-stacked'), clip: null };
      const x = Math.max(0, dock.left - 24);
      const y = Math.max(0, dock.top - 160);
      const width = Math.min(window.innerWidth - x, dock.width + 48);
      const height = Math.min(window.innerHeight - y, dock.height + 180);
      return {
        stacked: batEl?.getAttribute('data-stacked'),
        stackedOn: batEl?.getAttribute('data-stacked-on'),
        clip: { x, y, width, height },
      };
    })()`);
    assert.equal(stackCheck.stacked, '1', 'vampire-bat must be stacked on vampire-count');
    await exciteBackdropWave(session);
    await captureClippedPng(session, path.join(DETAILS_OUT_DIR, 'mascot-stack.png'), stackCheck.clip);

    // 3. Detail 2: WebGL2 Liquid Quota Water Vials (Obsidian)
    await session.evaluate(`window.__orcaPrism.applyTheme('obsidian')`);
    await sleep(260);
    await session.evaluate(`document.querySelector('#orca-prism-pulse-bar .orca-pb-quota')?.click()`);
    await sleep(420);
    const vialClip = await session.evaluate(`(() => {
      const pop = document.getElementById('orca-prism-quota-vial-popover')?.getBoundingClientRect();
      const dock = document.querySelector('[data-native-chat-dock]')?.getBoundingClientRect();
      if (!pop || !dock) return null;
      const x = Math.max(0, dock.left - 22);
      const y = Math.max(0, pop.top - 24);
      const right = Math.min(window.innerWidth, dock.right + 22);
      const bottom = Math.min(window.innerHeight, dock.bottom + 20);
      return { x, y, width: right - x, height: bottom - y };
    })()`);
    await captureClippedPng(session, path.join(DETAILS_OUT_DIR, 'quota-vials.png'), vialClip);
    await session.evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
    await sleep(160);

    // 4. Detail 3: Live Token Generation Telemetry Popover (Obsidian)
    await session.evaluate(`document.querySelector('#orca-prism-pulse-bar .orca-pb-tok')?.click()`);
    await sleep(360);
    const tokClip = await session.evaluate(`(() => {
      const pop = document.getElementById('orca-prism-tok-popover')?.getBoundingClientRect();
      const dock = document.querySelector('[data-native-chat-dock]')?.getBoundingClientRect();
      if (!pop || !dock) return null;
      const x = Math.max(0, dock.left - 22);
      const y = Math.max(0, pop.top - 22);
      const right = Math.min(window.innerWidth, dock.right + 22);
      const bottom = Math.min(window.innerHeight, dock.bottom + 20);
      return { x, y, width: right - x, height: bottom - y };
    })()`);
    await captureClippedPng(session, path.join(DETAILS_OUT_DIR, 'token-telemetry.png'), tokClip);
    await session.evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
    await sleep(160);

    // 5. Detail 4: Settings -> Appearance Hub + Direct In-Card Icon Picker (showcasing Warhammer 40K 6-pill sub-theme bar)
    await session.evaluate(`window.__orcaPrism.applyTheme('warhammer-chaos:chaos-daemons')`);
    await sleep(340);
    await session.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: 8,
      y: 8,
      button: 'none',
      buttons: 0,
    }, 3000);
    await session.evaluate(`window.__setSettingsOpen(true)`);
    await sleep(320);
    const warhammerPngDataUrl = `data:image/png;base64,${fs.readFileSync(
      path.join(REPO_ROOT, 'src', 'themes', 'assets', 'icons', 'warhammer-chaos.png')
    ).toString('base64')}`;
    await session.evaluate(`(async () => {
      const img = document.getElementById('native-app-icon-img');
      if (img) {
        img.setAttribute('src', ${JSON.stringify(warhammerPngDataUrl)});
        try { await img.decode(); } catch {}
      }
      window.__orcaPrism?.setIconSyncState?.({
        activeIconThemeId: 'warhammer-chaos',
        autoSyncOrcaIcon: true,
        customIconExists: true,
        orcaAppIcon: 'custom',
        busy: false,
        error: null,
      });
    })()`, { awaitPromise: true });
    await sleep(160);
    const settingsNeededHeight = await session.evaluate(`(() => {
      const card = document.getElementById('orca-prism-settings-themes')?.getBoundingClientRect();
      return card ? Math.ceil(card.bottom + 28) : ${VIEWPORT.height};
    })()`);
    const expandedSettingsHeight = Math.max(VIEWPORT.height, settingsNeededHeight);
    if (expandedSettingsHeight > VIEWPORT.height) {
      await session.send('Emulation.setDeviceMetricsOverride', {
        width: VIEWPORT.width,
        height: expandedSettingsHeight,
        deviceScaleFactor: VIEWPORT.deviceScaleFactor,
        mobile: false,
      });
      await sleep(140);
    }
    const settingsClip = await session.evaluate(`(() => {
      const nav = document.querySelector('.settings-nav')?.getBoundingClientRect();
      const card = document.getElementById('orca-prism-settings-themes')?.getBoundingClientRect();
      if (!nav || !card) return null;
      const x = 0;
      const y = 0;
      const right = Math.min(window.innerWidth, card.right + 36);
      const bottom = Math.min(window.innerHeight, card.bottom + 24);
      return { x, y, width: right - x, height: bottom - y };
    })()`);
    await captureClippedPng(session, path.join(DETAILS_OUT_DIR, 'settings-appearance.png'), settingsClip);
    if (expandedSettingsHeight > VIEWPORT.height) {
      await session.send('Emulation.setDeviceMetricsOverride', {
        width: VIEWPORT.width,
        height: VIEWPORT.height,
        deviceScaleFactor: VIEWPORT.deviceScaleFactor,
        mobile: false,
      });
      await sleep(120);
    }

    // Scroll to App Icon card & capture icon-picker.png
    const iconPickerClip = await session.evaluate(`(() => {
      const iconCard = document.getElementById('native-app-icon-card');
      iconCard?.scrollIntoView({ block: 'center' });
      const r = iconCard?.getBoundingClientRect();
      if (!r) return null;
      const x = Math.max(0, r.left - 24);
      const y = Math.max(0, r.top - 20);
      const right = Math.min(window.innerWidth, r.right + 24);
      const bottom = Math.min(window.innerHeight, r.bottom + 20);
      return { x, y, width: right - x, height: bottom - y };
    })()`);
    await sleep(120);
    await captureClippedPng(session, path.join(DETAILS_OUT_DIR, 'icon-picker.png'), iconPickerClip);
    await session.evaluate(`window.__setSettingsOpen(false)`);
    await sleep(220);

    // 6. Detail 5: Theme-Signature Button Hover/Active FX & Interactive Click Ripple
    await session.evaluate(`window.__orcaPrism.applyTheme('vampire')`);
    await sleep(260);
    const fxTargets = await session.evaluate(`(() => {
      const tabHover = document.querySelector('[data-testid="sortable-tab"][data-active="false"]')?.getBoundingClientRect();
      const reply = document.getElementById('reply-box')?.getBoundingClientRect();
      const dock = document.querySelector('[data-native-chat-dock]')?.getBoundingClientRect();
      const leftCol = document.querySelector('[data-app-left-column]')?.getBoundingClientRect();
      const pageCol = document.querySelector('[data-app-page-column]')?.getBoundingClientRect();
      return {
        tabHover: tabHover ? { x: tabHover.left + tabHover.width * 0.65, y: tabHover.top + tabHover.height * 0.48 } : null,
        rippleTarget: reply && dock ? { x: (reply.left + reply.right) * 0.5, y: (reply.bottom + dock.top) * 0.42 } : null,
        clip: leftCol && pageCol ? {
          x: 0,
          y: 0,
          width: Math.min(window.innerWidth, pageCol.right),
          height: Math.min(window.innerHeight, 530),
        } : null,
      };
    })()`);
    assert.ok(fxTargets.tabHover && fxTargets.rippleTarget);

    // Trigger real pointer click ripple in the open chat backdrop, then immediately hover the inactive tab and capture mid-ripple
    await session.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: Math.round(fxTargets.rippleTarget.x),
      y: Math.round(fxTargets.rippleTarget.y),
      button: 'none',
      buttons: 0,
    }, 3000);
    await session.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x: Math.round(fxTargets.rippleTarget.x),
      y: Math.round(fxTargets.rippleTarget.y),
      button: 'left',
      buttons: 1,
      clickCount: 1,
    }, 3000);
    await session.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x: Math.round(fxTargets.rippleTarget.x),
      y: Math.round(fxTargets.rippleTarget.y),
      button: 'left',
      buttons: 0,
      clickCount: 1,
    }, 3000);
    await session.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: Math.round(fxTargets.tabHover.x),
      y: Math.round(fxTargets.tabHover.y),
      button: 'none',
      buttons: 0,
    }, 3000);
    await sleep(20);

    const fxHoverActive = await session.evaluate(`document.querySelector('[data-testid="sortable-tab"][data-active="false"]')?.getAttribute('data-orca-fx-hover')`);
    assert.equal(fxHoverActive, '1', 'Hovered tab must show data-orca-fx-hover="1"');
    await captureClippedPng(session, path.join(DETAILS_OUT_DIR, 'button-fx.png'), fxTargets.clip);

    // 7. Detail 6: Flagship Bloodborne Click Strike (blood-rune-slash) + Caryll Rune + Yharnam Gothic Altar Composer Frame
    await session.evaluate(`window.__orcaPrism.applyTheme('bloodborne')`);
    await sleep(360);
    await exciteBackdropWave(session);
    const bbTargets = await session.evaluate(`(() => {
      const tabHover = document.querySelector('[data-testid="sortable-tab"][data-active="false"]')?.getBoundingClientRect();
      const reply = document.getElementById('reply-box')?.getBoundingClientRect();
      const dock = document.querySelector('[data-native-chat-dock]')?.getBoundingClientRect();
      const pageCol = document.querySelector('[data-app-page-column]')?.getBoundingClientRect();
      return {
        tabHover: tabHover ? { x: tabHover.left + tabHover.width * 0.62, y: tabHover.top + tabHover.height * 0.48 } : null,
        strikeTarget: reply && dock ? { x: (reply.left + reply.right) * 0.5, y: (reply.bottom + dock.top) * 0.44 } : null,
        clip: pageCol ? {
          x: Math.max(0, Math.round(pageCol.left) - 16),
          y: 0,
          width: Math.min(window.innerWidth - Math.max(0, Math.round(pageCol.left) - 16), Math.round(pageCol.width) + 32),
          height: window.innerHeight - 24,
        } : null,
      };
    })()`);
    assert.ok(bbTargets.tabHover && bbTargets.strikeTarget);
    // Let the initial backdrop-excitation strike dissipate before capturing the crisp hero click strike
    await sleep(720);
    await session.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: Math.round(bbTargets.strikeTarget.x),
      y: Math.round(bbTargets.strikeTarget.y),
      button: 'none',
      buttons: 0,
    }, 3000);
    await session.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x: Math.round(bbTargets.strikeTarget.x),
      y: Math.round(bbTargets.strikeTarget.y),
      button: 'left',
      buttons: 1,
      clickCount: 1,
    }, 3000);
    await session.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x: Math.round(bbTargets.strikeTarget.x),
      y: Math.round(bbTargets.strikeTarget.y),
      button: 'left',
      buttons: 0,
      clickCount: 1,
    }, 3000);
    await session.evaluate(`document.getElementById('composer-editor')?.focus()`);
    await session.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: Math.round(bbTargets.tabHover.x),
      y: Math.round(bbTargets.tabHover.y),
      button: 'none',
      buttons: 0,
    }, 3000);
    await sleep(95);
    const bbStrikeActive = await session.evaluate(`(() => {
      const fx = window.__orcaBloodClickFx?.getState?.();
      return Boolean(
        document.getElementById('orca-prism-blood-click-canvas') &&
        fx?.mounted === true &&
        fx?.active === true &&
        fx?.renderMode === 'canvas-physics' &&
        (fx?.activeBurstCount || 0) >= 1 &&
        (fx?.lastBurstParticles || 0) >= 35 &&
        document.getElementById('orca-prism-composer-altar')?.getAttribute('data-altar-state') === 'focus' &&
        (window.__orcaPrism?.state?.composerAltar?.tentacleCount || 0) >= 4
      );
    })()`);
    assert.equal(bbStrikeActive, true, 'Bloodborne Canvas 2D physical click impact + focused Yharnam altar must be active for screenshot');
    await captureClippedPng(session, path.join(DETAILS_OUT_DIR, 'bloodborne-fx.png'), bbTargets.clip);
    await session.evaluate(`document.getElementById('composer-editor')?.blur()`);

    // 8. Detail 7: Flagship Cyberpunk 2077 · Edgerunners Night City HUD + 4 Companions + Sandevistan Glitch Click VFX
    await session.evaluate(`window.__orcaPrism.applyTheme('cyberpunk-2077')`);
    await sleep(380);
    await exciteBackdropWave(session);
    const cpTargets = await session.evaluate(`(() => {
      const tabHover = document.querySelector('[data-testid="sortable-tab"][data-active="false"]')?.getBoundingClientRect();
      const reply = document.getElementById('reply-box')?.getBoundingClientRect();
      const dock = document.querySelector('[data-native-chat-dock]')?.getBoundingClientRect();
      const pageCol = document.querySelector('[data-app-page-column]')?.getBoundingClientRect();
      return {
        tabHover: tabHover ? { x: tabHover.left + tabHover.width * 0.62, y: tabHover.top + tabHover.height * 0.48 } : null,
        strikeTarget: reply && dock ? { x: (reply.left + reply.right) * 0.5, y: (reply.bottom + dock.top) * 0.44 } : null,
        clip: pageCol ? {
          x: Math.max(0, Math.round(pageCol.left) - 16),
          y: 0,
          width: Math.min(window.innerWidth - Math.max(0, Math.round(pageCol.left) - 16), Math.round(pageCol.width) + 32),
          height: window.innerHeight - 24,
        } : null,
      };
    })()`);
    assert.ok(cpTargets.tabHover && cpTargets.strikeTarget);
    await sleep(680);
    await session.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: Math.round(cpTargets.strikeTarget.x),
      y: Math.round(cpTargets.strikeTarget.y),
      button: 'none',
      buttons: 0,
    }, 3000);
    await session.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x: Math.round(cpTargets.strikeTarget.x),
      y: Math.round(cpTargets.strikeTarget.y),
      button: 'left',
      buttons: 1,
      clickCount: 1,
    }, 3000);
    await session.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x: Math.round(cpTargets.strikeTarget.x),
      y: Math.round(cpTargets.strikeTarget.y),
      button: 'left',
      buttons: 0,
      clickCount: 1,
    }, 3000);
    await session.evaluate(`document.getElementById('composer-editor')?.focus()`);
    await session.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: Math.round(cpTargets.tabHover.x),
      y: Math.round(cpTargets.tabHover.y),
      button: 'none',
      buttons: 0,
    }, 3000);
    await sleep(85);
    const cpStrikeActive = await session.evaluate(`(() => {
      const fx = window.__orcaCyberpunkClickFx?.getState?.();
      const hud = window.__orcaCyberpunkHud?.getState?.();
      return Boolean(
        document.getElementById('orca-prism-cyberpunk-click-canvas') &&
        fx?.mounted === true &&
        fx?.active === true &&
        fx?.renderMode === 'canvas-physics' &&
        (fx?.activeBurstCount || 0) >= 1 &&
        (fx?.lastBurstParticles || 0) >= 24 &&
        hud?.mounted === true &&
        hud?.state === 'focus' &&
        hud?.bracketCount === 4
      );
    })()`);
    assert.equal(cpStrikeActive, true, 'Cyberpunk Sandevistan Canvas 2D click VFX + focused Night City HUD must be active for screenshot');
    await captureClippedPng(session, path.join(DETAILS_OUT_DIR, 'cyberpunk-fx.png'), cpTargets.clip);

    // Wait for prior burst to clear, then dispatch a fresh click & capture 2x close-up right at ~85ms peak
    await sleep(660);
    await session.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x: Math.round(cpTargets.strikeTarget.x),
      y: Math.round(cpTargets.strikeTarget.y),
      button: 'left',
      buttons: 1,
      clickCount: 1,
    }, 3000);
    await session.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x: Math.round(cpTargets.strikeTarget.x),
      y: Math.round(cpTargets.strikeTarget.y),
      button: 'left',
      buttons: 0,
      clickCount: 1,
    }, 3000);
    await sleep(85);
    await captureClippedPng(session, '/tmp/cyberpunk-click-closeup.png', {
      x: Math.max(0, Math.round(cpTargets.strikeTarget.x) - 115),
      y: Math.max(0, Math.round(cpTargets.strikeTarget.y) - 90),
      width: 230,
      height: 180,
      scale: 2,
    });
    const interlaceChatClip = await session.evaluate(`(() => {
      const bubble = document.querySelector('[data-native-chat-message-author="user"] > div.bg-chat-user-surface')?.getBoundingClientRect();
      const card = document.querySelector('.group\\\\/chat-card')?.getBoundingClientRect();
      const chatRoot = document.querySelector('[data-native-chat-root]')?.getBoundingClientRect();
      if (!bubble || !card) return null;
      const x = Math.max(0, Math.round((chatRoot?.left ?? bubble.left) + 10));
      const y = Math.max(0, Math.round(bubble.top - 18));
      const right = Math.min(window.innerWidth, Math.round((chatRoot?.right ?? card.right) - 10));
      const bottom = Math.min(window.innerHeight, Math.max(Math.round(card.bottom + 148), ${Math.round(cpTargets.strikeTarget.y) + 82}));
      return { x, y, width: Math.max(240, right - x), height: Math.max(220, bottom - y), scale: 2 };
    })()`);
    if (interlaceChatClip) {
      await captureClippedPng(session, '/tmp/cyberpunk-interlace-chat-closeup.png', interlaceChatClip);
    }
    await session.evaluate(`document.getElementById('composer-editor')?.blur()`);

    // 9. Detail 8: Flagship Warhammer 40K · Chaos Daemons Warp Altar + 4 Chaos Daemon Mascots + 8-Pointed Chaos Star Click VFX
    await session.evaluate(`window.__orcaPrism.applyTheme('warhammer-chaos')`);
    await sleep(380);
    await exciteBackdropWave(session);
    const whTargets = await session.evaluate(`(() => {
      const tabHover = document.querySelector('[data-testid="sortable-tab"][data-active="false"]')?.getBoundingClientRect();
      const reply = document.getElementById('reply-box')?.getBoundingClientRect();
      const dock = document.querySelector('[data-native-chat-dock]')?.getBoundingClientRect();
      const pageCol = document.querySelector('[data-app-page-column]')?.getBoundingClientRect();
      const comp = document.querySelector('.native-chat-composer-card')?.getBoundingClientRect();
      return {
        tabHover: tabHover ? { x: tabHover.left + tabHover.width * 0.62, y: tabHover.top + tabHover.height * 0.48 } : null,
        strikeTarget: reply && dock ? { x: (reply.left + reply.right) * 0.5, y: (reply.bottom + dock.top) * 0.44 } : null,
        clip: pageCol ? {
          x: Math.max(0, Math.round(pageCol.left) - 16),
          y: 0,
          width: Math.min(window.innerWidth - Math.max(0, Math.round(pageCol.left) - 16), Math.round(pageCol.width) + 32),
          height: window.innerHeight - 24,
        } : null,
        altarCloseup: comp ? {
          x: Math.max(0, Math.round(comp.left) - 48),
          y: Math.max(0, Math.round(comp.top) - 96),
          width: Math.min(window.innerWidth - Math.max(0, Math.round(comp.left) - 48), Math.round(comp.width) + 96),
          height: Math.min(window.innerHeight - Math.max(0, Math.round(comp.top) - 96), Math.round(comp.height) + 140),
          scale: 2,
        } : null,
      };
    })()`);
    assert.ok(whTargets.tabHover && whTargets.strikeTarget);
    await sleep(680);
    await session.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: Math.round(whTargets.strikeTarget.x),
      y: Math.round(whTargets.strikeTarget.y),
      button: 'none',
      buttons: 0,
    }, 3000);
    await session.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x: Math.round(whTargets.strikeTarget.x),
      y: Math.round(whTargets.strikeTarget.y),
      button: 'left',
      buttons: 1,
      clickCount: 1,
    }, 3000);
    await session.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x: Math.round(whTargets.strikeTarget.x),
      y: Math.round(whTargets.strikeTarget.y),
      button: 'left',
      buttons: 0,
      clickCount: 1,
    }, 3000);
    await session.evaluate(`document.getElementById('composer-editor')?.focus()`);
    await session.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: Math.round(whTargets.tabHover.x),
      y: Math.round(whTargets.tabHover.y),
      button: 'none',
      buttons: 0,
    }, 3000);
    await sleep(85);
    const whStrikeActive = await session.evaluate(`(() => {
      const fx = window.__orcaChaosClickFx?.getState?.();
      const altar = window.__orcaChaosWarpAltar?.getState?.();
      return Boolean(
        document.getElementById('orca-prism-chaos-click-canvas') &&
        fx?.mounted === true &&
        fx?.active === true &&
        fx?.renderMode === 'canvas-physics' &&
        (fx?.activeBurstCount || 0) >= 1 &&
        (fx?.lastBurstParticles || 0) >= 24 &&
        altar?.mounted === true &&
        altar?.state === 'focus' &&
        altar?.cornerCount === 4
      );
    })()`);
    assert.equal(whStrikeActive, true, 'Warhammer Chaos Warp-Rift Canvas 2D click VFX + focused Chaos Warp Altar must be active for screenshot');
    await captureClippedPng(session, path.join(DETAILS_OUT_DIR, 'warhammer-fx.png'), whTargets.clip);

    if (whTargets.altarCloseup) {
      await captureClippedPng(session, '/tmp/warhammer-chaos-altar-closeup.png', whTargets.altarCloseup);
    }

    await sleep(660);
    await session.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x: Math.round(whTargets.strikeTarget.x),
      y: Math.round(whTargets.strikeTarget.y),
      button: 'left',
      buttons: 1,
      clickCount: 1,
    }, 3000);
    await session.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x: Math.round(whTargets.strikeTarget.x),
      y: Math.round(whTargets.strikeTarget.y),
      button: 'left',
      buttons: 0,
      clickCount: 1,
    }, 3000);
    await sleep(85);
    await captureClippedPng(session, '/tmp/warhammer-chaos-click-closeup.png', {
      x: Math.max(0, Math.round(whTargets.strikeTarget.x) - 115),
      y: Math.max(0, Math.round(whTargets.strikeTarget.y) - 90),
      width: 230,
      height: 180,
      scale: 2,
    });
    await session.evaluate(`document.getElementById('composer-editor')?.blur()`);

    // 10. Detail 9, 10 & 11: APEX Flagship Sub-Theme Galleries (Warhammer 40K 2x3 + Bloodborne 2x2 + Cyberpunk 2077 2x2)
    async function captureSubthemeGallery({
      motherId,
      panels,
      rows,
      title,
      subtitle,
      tagText = 'ORCA PRISM v1.7.1 · APEX',
      glowColors = ['rgba(201, 150, 74, 0.16)', 'rgba(192, 38, 211, 0.08)'],
      pillColors = {
        fill: 'rgba(201, 150, 74, 0.16)',
        stroke: 'rgba(201, 150, 74, 0.55)',
        text: '#FDE68A',
      },
      outFilename,
    }) {
      const subthemeShots = [];
      for (const panel of panels) {
        await session.evaluate(`window.__orcaPrism.applyTheme(${JSON.stringify(motherId + ':' + panel.id)})`);
        await session.evaluate(`document.getElementById('composer-editor')?.focus()`);
        await sleep(520);
        await exciteBackdropWave(session);
        await sleep(460);

        const frameClip = await session.evaluate(`(() => {
          const comp = document.querySelector('.native-chat-composer-card')?.getBoundingClientRect();
          if (!comp) return null;
          const padX = 48;
          const padTop = 98;
          const padBot = 50;
          const x = Math.max(0, Math.round(comp.left) - padX);
          const y = Math.max(0, Math.round(comp.top) - padTop);
          const width = Math.min(window.innerWidth - x, Math.round(comp.width) + padX * 2);
          const height = Math.min(window.innerHeight - y, Math.round(comp.height) + padTop + padBot);
          return { x, y, width, height, scale: 2 };
        })()`);
        assert.ok(frameClip, `Missing composer clip for ${motherId} subtheme ${panel.id}`);
        const res = await session.send('Page.captureScreenshot', {
          format: 'png',
          clip: frameClip,
        }, 10000);
        subthemeShots.push({
          ...panel,
          dataUrl: `data:image/png;base64,${res.data}`,
        });
      }
      await session.evaluate(`document.getElementById('composer-editor')?.blur()`);

      const galleryDataUrl = await session.evaluate(`(async () => {
        const panels = ${JSON.stringify(subthemeShots)};
        const loaded = await Promise.all(panels.map((p) => new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve({ ...p, img });
          img.onerror = reject;
          img.src = p.dataUrl;
        })));

        const W = 1600;
        const COLS = 2;
        const ROWS = ${rows};
        const PAD_X = 28;
        const PAD_TOP = 84;
        const PAD_BOT = 28;
        const GAP_X = 22;
        const GAP_Y = 20;
        const CARD_W = Math.floor((W - PAD_X * 2 - GAP_X * (COLS - 1)) / COLS);
        const HEADER_H = 54;
        const IMG_PAD_X = 12;
        const IMG_PAD_BOT = 12;
        const refImg = loaded[0].img;
        const IMG_W = CARD_W - IMG_PAD_X * 2;
        const IMG_H = Math.round(IMG_W * (refImg.height / refImg.width));
        const CARD_H = HEADER_H + IMG_H + IMG_PAD_BOT;
        const H = PAD_TOP + ROWS * CARD_H + (ROWS - 1) * GAP_Y + PAD_BOT;

        const canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext('2d', { alpha: false });
        const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Inter", "Segoe UI", sans-serif';

        function rr(x, y, w, h, r) {
          const rad = Math.min(r, w / 2, h / 2);
          ctx.beginPath();
          ctx.moveTo(x + rad, y);
          ctx.lineTo(x + w - rad, y);
          ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
          ctx.lineTo(x + w, y + h - rad);
          ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
          ctx.lineTo(x + rad, y + h);
          ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
          ctx.lineTo(x, y + rad);
          ctx.quadraticCurveTo(x, y, x + rad, y);
          ctx.closePath();
        }

        // Deep obsidian gallery backdrop
        const bg = ctx.createLinearGradient(0, 0, W, H);
        bg.addColorStop(0, '#07080D');
        bg.addColorStop(0.5, '#0B0A12');
        bg.addColorStop(1, '#07080D');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        // Subtle header glow
        const topGlow = ctx.createRadialGradient(W * 0.5, 0, 20, W * 0.5, 0, 560);
        topGlow.addColorStop(0, ${JSON.stringify(glowColors[0])});
        topGlow.addColorStop(0.55, ${JSON.stringify(glowColors[1])});
        topGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = topGlow;
        ctx.fillRect(0, 0, W, 220);

        // Gallery Title & Subtitle
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.font = '700 22px ' + FONT;
        ctx.fillStyle = '#F8FAFC';
        ctx.fillText(${JSON.stringify(title)}, PAD_X, 31);

        ctx.font = '500 13px ' + FONT;
        ctx.fillStyle = '#9BA3B8';
        ctx.fillText(${JSON.stringify(subtitle)}, PAD_X, 56);

        // Top right v1.7.1 APEX pill
        const tagText = ${JSON.stringify(tagText)};
        ctx.font = '700 11px ' + FONT;
        const tagW = ctx.measureText(tagText).width + 24;
        const tagX = W - PAD_X - tagW;
        const tagY = 20;
        rr(tagX, tagY, tagW, 26, 13);
        ctx.fillStyle = ${JSON.stringify(pillColors.fill)};
        ctx.fill();
        ctx.strokeStyle = ${JSON.stringify(pillColors.stroke)};
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = ${JSON.stringify(pillColors.text)};
        ctx.textAlign = 'center';
        ctx.fillText(tagText, tagX + tagW / 2, tagY + 13.5);

        loaded.forEach((p, idx) => {
          const col = idx % COLS;
          const row = Math.floor(idx / COLS);
          const cx = PAD_X + col * (CARD_W + GAP_X);
          const cy = PAD_TOP + row * (CARD_H + GAP_Y);

          // Card container
          ctx.save();
          rr(cx, cy, CARD_W, CARD_H, 14);
          const cardGrad = ctx.createLinearGradient(cx, cy, cx, cy + CARD_H);
          cardGrad.addColorStop(0, 'rgba(18, 20, 30, 0.96)');
          cardGrad.addColorStop(1, 'rgba(10, 11, 18, 0.98)');
          ctx.fillStyle = cardGrad;
          ctx.fill();

          const brdGrad = ctx.createLinearGradient(cx, cy, cx + CARD_W, cy + CARD_H);
          brdGrad.addColorStop(0, p.swatches[0] + '88');
          brdGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.12)');
          brdGrad.addColorStop(1, p.swatches[1] + '77');
          ctx.strokeStyle = brdGrad;
          ctx.lineWidth = 1.25;
          ctx.stroke();

          // Swatch dots
          let dotX = cx + 18;
          const headY = cy + 20;
          p.swatches.forEach((hex) => {
            ctx.fillStyle = hex;
            ctx.beginPath();
            ctx.arc(dotX, headY, 4.2, 0, Math.PI * 2);
            ctx.fill();
            dotX += 12;
          });

          // Sub-theme / Faction Title
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.font = '700 13.5px ' + FONT;
          ctx.fillStyle = '#F8FAFC';
          ctx.fillText(p.title, dotX + 4, headY + 0.5);

          // Badge pill on top-right of card
          ctx.font = '700 9.5px ' + FONT;
          const bText = p.badge;
          const bW = ctx.measureText(bText).width + 16;
          const bX = cx + CARD_W - 14 - bW;
          const bY = headY - 9.5;
          rr(bX, bY, bW, 19, 9.5);
          ctx.fillStyle = p.swatches[0] + '26';
          ctx.fill();
          ctx.strokeStyle = p.swatches[0] + '88';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = '#F8FAFC';
          ctx.textAlign = 'center';
          ctx.fillText(bText, bX + bW / 2, headY + 0.5);

          // Caption line
          ctx.textAlign = 'left';
          ctx.font = '500 11px ' + FONT;
          ctx.fillStyle = '#9BA3B8';
          ctx.fillText(p.caption, cx + 14, cy + 40);

          // Cropped live UI screenshot inside card
          const ix = cx + IMG_PAD_X;
          const iy = cy + HEADER_H;
          rr(ix, iy, IMG_W, IMG_H, 10);
          ctx.save();
          ctx.clip();
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(p.img, ix, iy, IMG_W, IMG_H);
          ctx.restore();

          rr(ix + 0.5, iy + 0.5, IMG_W - 1, IMG_H - 1, 10);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.restore();
        });

        return canvas.toDataURL('image/png');
      })()`, { awaitPromise: true });

      const galleryBuf = Buffer.from(galleryDataUrl.slice('data:image/png;base64,'.length), 'base64');
      const subthemesOutPath = path.join(DETAILS_OUT_DIR, outFilename);
      saveOptimizedPng(subthemesOutPath, galleryBuf);
      const subSizeKb = (fs.statSync(subthemesOutPath).size / 1024).toFixed(1);
      console.log(`[docs-shot] Saved ${path.relative(REPO_ROOT, subthemesOutPath)} (${subSizeKb} KB)`);
    }

    const WARHAMMER_SUBTHEME_PANELS = [
      {
        id: 'chaos-daemons',
        title: 'CHAOS UNDIVIDED',
        badge: 'FOUR GODS',
        swatches: ['#C9964A', '#C026D3', '#C81E2B'],
        caption: 'Four-Gods Corners & 8-Pointed Chaos Star · Bloodletter × Nurgling × Pink Horror × Daemonette',
      },
      {
        id: 'khorne',
        title: 'KHORNE',
        badge: 'BLOOD GOD',
        swatches: ['#D9983C', '#DC2626', '#FCD34D'],
        caption: 'Serrated Brass Axes, 3D Iron Chains & Skull Studs · Bloodletter × Flesh Hound × Bloodthirster',
      },
      {
        id: 'nurgle',
        title: 'NURGLE',
        badge: 'PLAGUE GARDEN',
        swatches: ['#4B7F67', '#9C8546', '#A3E635'],
        caption: 'Corroded Verdigris Bronze & C² Blight-Vines · Nurgling × Plaguebearer × Great Unclean One',
      },
      {
        id: 'tzeentch',
        title: 'TZEENTCH',
        badge: 'CHANGER OF WAYS',
        swatches: ['#EAB308', '#38BDF8', '#A855F7'],
        caption: 'Rotating Gold Astrolabes & Crystal Pillars · Pink Horror × Flamer × Lord of Change',
      },
      {
        id: 'slaanesh',
        title: 'SLAANESH',
        badge: 'DARK PRINCE',
        swatches: ['#E2A8BC', '#D946EF', '#FCE7F3'],
        caption: 'Baroque Rose-Gold Scrollwork & Amethyst Gems · Daemonette × Fiend × Keeper of Secrets',
      },
      {
        id: 'imperium-astartes',
        title: 'IMPERIUM · SPACE MARINES',
        badge: 'FOR THE EMPEROR',
        swatches: ['#1E3A8A', '#ECC164', '#8B151E'],
        caption: 'Cobalt Ceramite, Double-Headed Aquila & Purity Seals · Intercessor × Terminator × Servo-Skull × Dreadnought',
      },
    ];

    await captureSubthemeGallery({
      motherId: 'warhammer-chaos',
      panels: WARHAMMER_SUBTHEME_PANELS,
      rows: 3,
      title: 'Warhammer 40K — 6 Faction Sub-Themes & Bespoke Sculpted Frames',
      subtitle: 'Hot-swappable under warhammer-chaos:<subId> · Swaps sculpted frame architecture, mascots, typography, button FX & click VFX',
      outFilename: 'warhammer-subthemes.png',
    });

    const BLOODBORNE_SUBTHEME_PANELS = [
      {
        id: 'yharnam-paleblood',
        title: 'YHARNAM PALEBLOOD',
        badge: "HUNTER'S DREAM",
        swatches: ['#B81D2B', '#C4A470', '#C8D3E6'],
        caption: "Wrought-Iron Collar, C² Tentacles & Oxblood · Plain Doll × Great One × Messenger × Hunter",
      },
      {
        id: 'beasts-scourge',
        title: 'SCOURGE OF BEASTS',
        badge: 'BLOOD MOON',
        swatches: ['#D9381E', '#F97316', '#8A1219'],
        caption: '360° Wolf Fur, Blood Talons & Arterial Drips · Cleric Beast × Vicar Amelia × Blood-Starved Beast',
      },
      {
        id: 'outer-gods',
        title: 'OUTER GODS',
        badge: 'ASTRAL VEIL',
        swatches: ['#818CF8', '#C084FC', '#67E8F9'],
        caption: 'Astral Clocktower Astrolabes & Insight Eyes · Moon Presence × Amygdala × Celestial Emissary',
      },
      {
        id: 'great-ones',
        title: 'GREAT ONES',
        badge: 'ABYSSAL DREAM',
        swatches: ['#2DD4BF', '#A78BFA', '#F5C451'],
        caption: 'Pearlescent Abyssal Tentacles & Coral-Bone Crowns · Ebrietas × Rom × Orphan of Kos',
      },
    ];

    await captureSubthemeGallery({
      motherId: 'bloodborne',
      panels: BLOODBORNE_SUBTHEME_PANELS,
      rows: 2,
      title: 'Bloodborne — 4 Flagship Sub-Themes & Ultra-HD 2× Sculpted Frames',
      subtitle: 'Hot-swappable under bloodborne:<subId> · Swaps sculpted frame architecture, mascots, typography, button FX & click VFX',
      glowColors: ['rgba(184, 29, 43, 0.18)', 'rgba(196, 164, 112, 0.09)'],
      pillColors: {
        fill: 'rgba(184, 29, 43, 0.18)',
        stroke: 'rgba(196, 164, 112, 0.58)',
        text: '#F4D6A4',
      },
      outFilename: 'bloodborne-subthemes.png',
    });

    const CYBERPUNK_SUBTHEME_PANELS = [
      {
        id: 'night-city',
        title: 'NIGHT CITY 2077',
        badge: 'BASE GAME · DEFAULT',
        swatches: ['#FCEE0A', '#FF003C', '#00F0FF'],
        caption: 'Relic // 2077 Biochip HUD & Relic Glitch VFX · V × Johnny Silverhand × Judy × Adam Smasher',
      },
      {
        id: 'edgerunners-1',
        title: 'EDGERUNNERS S1',
        badge: 'SANDEVISTAN',
        swatches: ['#FCEE0A', '#00F0FF', '#39FF14'],
        caption: 'Spinal Afterimage HUD & Sandevistan VFX · David × Lucy × Rebecca × Maine',
      },
      {
        id: 'edgerunners-2',
        title: 'EDGERUNNERS S2',
        badge: 'NIGHT CITY LIVE',
        swatches: ['#FF1F7D', '#FF3B30', '#A855F7'],
        caption: '● REC Pirate-Broadcast Viewfinder & Shutter VFX · Weak × Talia × Holocam × Netrunner',
      },
      {
        id: 'phantom-liberty',
        title: 'PHANTOM LIBERTY',
        badge: 'DOGTOWN · BLACKWALL',
        swatches: ['#FF1744', '#F59E0B', '#94A3B8'],
        caption: 'FIA Armored Blackwall HUD & Breach VFX · Songbird × Solomon Reed × Kurt Hansen × Chimera',
      },
    ];

    await captureSubthemeGallery({
      motherId: 'cyberpunk-2077',
      panels: CYBERPUNK_SUBTHEME_PANELS,
      rows: 2,
      title: 'Cyberpunk 2077 — 4 Flagship Sub-Themes & Bespoke Night City HUD Frames',
      subtitle: 'Hot-swappable under cyberpunk-2077:<subId> · Swaps HUD frame architecture, mascots, typography, button FX & click VFX',
      glowColors: ['rgba(252, 238, 10, 0.15)', 'rgba(0, 240, 255, 0.10)'],
      pillColors: {
        fill: 'rgba(252, 238, 10, 0.15)',
        stroke: 'rgba(0, 240, 255, 0.58)',
        text: '#FCEE0A',
      },
      outFilename: 'cyberpunk-subthemes.png',
    });

    console.log('[docs-shot] All 20 screenshots + close-ups captured cleanly.');
  } catch (err) {
    console.error('[docs-shot] Error during capture:', err);
    throw err;
  } finally {
    if (session) {
      try {
        session.close();
      } catch {}
    }
    try {
      chrome.kill('SIGTERM');
    } catch {}
    await sleep(150);
    try {
      chrome.kill('SIGKILL');
    } catch {}
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

export {
  buildShowcaseFixtureHtml,
  exciteBackdropWave,
  findChromeBinary,
  simulateRealisticStreamingTurns,
  sleep,
  waitForPortFile,
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error('[docs-shot] FAILED:', err);
    process.exit(1);
  });
}
