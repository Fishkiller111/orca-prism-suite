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
import zlib from 'node:zlib';

import {
  buildIconStateScript,
  buildInjectBundle,
  REPO_ROOT,
} from '../src/bundle-builder.mjs';
import {
  getOrcaCustomIconPath,
  syncExportedThemeIcons,
  writeOrcaCustomIcon,
} from '../src/app-icon-sync.mjs';
import { resolveActiveTheme } from '../src/theme-resolver.mjs';
import {
  CdpSession,
  listEligibleOrcaPages,
  readDevToolsActivePort,
} from '../src/cdp-client.mjs';
import { DEFAULT_CONFIG } from '../src/config.mjs';
import { runInjectOnce, runRemoveOnce, runStatusOnce } from '../src/daemon.mjs';

const CHROME_CANDIDATES = [
  process.env.ORCA_PRISM_TEST_CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
].filter(Boolean);

const SCREENSHOT_PREVIEW = process.env.ORCA_PRISM_SMOKE_SCREENSHOT || '/tmp/orca-prism-smoke-preview.png';
const SCREENSHOT_QUOTA_VIAL = process.env.ORCA_PRISM_SMOKE_QUOTA_VIAL || '/tmp/orca-prism-smoke-quota-vial.png';
const SCREENSHOT_TOK_POPOVER = process.env.ORCA_PRISM_SMOKE_TOK_POPOVER || '/tmp/orca-prism-smoke-tok-popover.png';
const SCREENSHOT_VIAL = process.env.ORCA_PRISM_SMOKE_VIAL || '/tmp/orca-prism-smoke-vial.png';
const SCREENSHOT_EFFORT = process.env.ORCA_PRISM_SMOKE_EFFORT || '/tmp/orca-prism-smoke-effort.png';
const SCREENSHOT_USAGE = process.env.ORCA_PRISM_SMOKE_USAGE || '/tmp/orca-prism-smoke-usage.png';
const SCREENSHOT_USAGE_MENU = process.env.ORCA_PRISM_SMOKE_USAGE_MENU || '/tmp/orca-prism-smoke-usage-menu.png';
const SCREENSHOT_SETTINGS_THEMES = process.env.ORCA_PRISM_SMOKE_SETTINGS_THEMES || '/tmp/orca-prism-smoke-settings-themes.png';
const SCREENSHOT_ICON_PICKER = process.env.ORCA_PRISM_SMOKE_ICON_PICKER || '/tmp/orca-prism-smoke-icon-picker.png';
const SCREENSHOT_VAMPIRE = process.env.ORCA_PRISM_SMOKE_VAMPIRE || '/tmp/orca-prism-smoke-vampire.png';
const SCREENSHOT_VAMPIRE_STACKED = process.env.ORCA_PRISM_SMOKE_VAMPIRE_STACKED || '/tmp/orca-prism-smoke-vampire-stacked.png';
const SCREENSHOT_CYBER_JADE = process.env.ORCA_PRISM_SMOKE_CYBER_JADE || '/tmp/orca-prism-smoke-cyber-jade.png';
const SCREENSHOT_FX_VAMPIRE = process.env.ORCA_PRISM_SMOKE_FX_VAMPIRE || '/tmp/orca-prism-smoke-fx-vampire.png';
const SCREENSHOT_FX_CYBER_JADE = process.env.ORCA_PRISM_SMOKE_FX_CYBER_JADE || '/tmp/orca-prism-smoke-fx-cyber-jade.png';
const SCREENSHOT_AURUM = process.env.ORCA_PRISM_SMOKE_AURUM || '/tmp/orca-prism-smoke-aurum-sovereign.png';
const SCREENSHOT_AURUM_STACKED = process.env.ORCA_PRISM_SMOKE_AURUM_STACKED || '/tmp/orca-prism-smoke-aurum-sovereign-stacked.png';
const SCREENSHOT_FX_AURUM = process.env.ORCA_PRISM_SMOKE_FX_AURUM || '/tmp/orca-prism-smoke-fx-aurum-sovereign.png';
const SCREENSHOT_CYBERPUNK = process.env.ORCA_PRISM_SMOKE_CYBERPUNK || '/tmp/orca-prism-smoke-cyberpunk-2077.png';
const SCREENSHOT_CYBERPUNK_STACKED = process.env.ORCA_PRISM_SMOKE_CYBERPUNK_STACKED || '/tmp/orca-prism-smoke-cyberpunk-2077-stacked.png';
const SCREENSHOT_FX_CYBERPUNK = process.env.ORCA_PRISM_SMOKE_FX_CYBERPUNK || '/tmp/orca-prism-smoke-fx-cyberpunk-2077.png';
const SCREENSHOT_BLOODBORNE = process.env.ORCA_PRISM_SMOKE_BLOODBORNE || '/tmp/orca-prism-smoke-bloodborne.png';
const SCREENSHOT_BLOODBORNE_STACKED = process.env.ORCA_PRISM_SMOKE_BLOODBORNE_STACKED || '/tmp/orca-prism-smoke-bloodborne-stacked.png';
const SCREENSHOT_FX_BLOODBORNE = process.env.ORCA_PRISM_SMOKE_FX_BLOODBORNE || '/tmp/orca-prism-smoke-fx-bloodborne.png';
const SCREENSHOT_WARHAMMER_CHAOS = process.env.ORCA_PRISM_SMOKE_WARHAMMER_CHAOS || '/tmp/orca-prism-smoke-warhammer-chaos.png';
const SCREENSHOT_WARHAMMER_CHAOS_STACKED = process.env.ORCA_PRISM_SMOKE_WARHAMMER_CHAOS_STACKED || '/tmp/orca-prism-smoke-warhammer-chaos-stacked.png';
const SCREENSHOT_FX_WARHAMMER_CHAOS = process.env.ORCA_PRISM_SMOKE_FX_WARHAMMER_CHAOS || '/tmp/orca-prism-smoke-fx-warhammer-chaos.png';
const SCREENSHOT_AGENT_PICKER_CYBERPUNK = process.env.ORCA_PRISM_SMOKE_AGENT_CYBERPUNK || '/tmp/agent-picker-cyberpunk-closeup.png';
const SCREENSHOT_AGENT_PICKER_BLOODBORNE = process.env.ORCA_PRISM_SMOKE_AGENT_BLOODBORNE || '/tmp/agent-picker-bloodborne-closeup.png';
const SCREENSHOT_SUBTHEME_SETTINGS = process.env.ORCA_PRISM_SMOKE_SUBTHEME_SETTINGS || '/tmp/subtheme-settings-ui.png';
const SCREENSHOT_SUBTHEME_COMPARE = process.env.ORCA_PRISM_SMOKE_SUBTHEME_COMPARE || '/tmp/subtheme-live-swap-compare.png';
const SCREENSHOT_WH_SETTINGS_6PILLS = process.env.ORCA_PRISM_SMOKE_WH_SETTINGS_6PILLS || '/tmp/wh40k-subthemes-settings-6pills.png';
const SCREENSHOT_WH_KHORNE = process.env.ORCA_PRISM_SMOKE_WH_KHORNE || '/tmp/wh40k-subtheme-khorne.png';
const SCREENSHOT_WH_NURGLE = process.env.ORCA_PRISM_SMOKE_WH_NURGLE || '/tmp/wh40k-subtheme-nurgle.png';
const SCREENSHOT_WH_TZEENTCH = process.env.ORCA_PRISM_SMOKE_WH_TZEENTCH || '/tmp/wh40k-subtheme-tzeentch.png';
const SCREENSHOT_WH_SLAANESH = process.env.ORCA_PRISM_SMOKE_WH_SLAANESH || '/tmp/wh40k-subtheme-slaanesh.png';
const SCREENSHOT_WH_IMPERIUM = process.env.ORCA_PRISM_SMOKE_WH_IMPERIUM || '/tmp/wh40k-subtheme-imperium.png';
const SCREENSHOT_WH_V2_COMPARE = process.env.ORCA_PRISM_SMOKE_WH_V2_COMPARE || '/tmp/wh40k-v2-frames-compare.png';
const SCREENSHOT_BB_SETTINGS_4PILLS = process.env.ORCA_PRISM_SMOKE_BB_SETTINGS_4PILLS || '/tmp/bb-subthemes-settings-4pills.png';
const SCREENSHOT_BB_YHARNAM = process.env.ORCA_PRISM_SMOKE_BB_YHARNAM || '/tmp/bb-subtheme-yharnam.png';
const SCREENSHOT_BB_BEASTS = process.env.ORCA_PRISM_SMOKE_BB_BEASTS || '/tmp/bb-subtheme-beasts.png';
const SCREENSHOT_BB_OUTER_GODS = process.env.ORCA_PRISM_SMOKE_BB_OUTER_GODS || '/tmp/bb-subtheme-outer-gods.png';
const SCREENSHOT_BB_GREAT_ONES = process.env.ORCA_PRISM_SMOKE_BB_GREAT_ONES || '/tmp/bb-subtheme-great-ones.png';
const SCREENSHOT_BB_COMPARE = process.env.ORCA_PRISM_SMOKE_BB_COMPARE || '/tmp/bb-subthemes-compare.png';
const SCREENSHOT_BB_TYPO_COMPARE = process.env.ORCA_PRISM_SMOKE_BB_TYPO_COMPARE || '/tmp/bb-subtheme-typography-compare.png';
const SCREENSHOT_WH_TYPO_COMPARE = process.env.ORCA_PRISM_SMOKE_WH_TYPO_COMPARE || '/tmp/wh40k-subtheme-typography-compare.png';
const SCREENSHOT_OPT_13IN_SCROLLED_TASKS = '/tmp/opt-clearance-13in-scrolled-up-tasks.png';
const SCREENSHOT_OPT_13IN_BOTTOM = '/tmp/opt-clearance-13in-scroll-bottom.png';
const SCREENSHOT_OPT_13IN_MIDSCROLL = '/tmp/opt-clearance-13in-midscroll-yield.png';
const SCREENSHOT_OPT_DESKTOP_COMPARE = '/tmp/opt-clearance-desktop-compare.png';

function findChromeBinary() {
  for (const bin of CHROME_CANDIDATES) {
    if (fs.existsSync(bin)) return bin;
  }
  throw new Error('No Chrome/Chromium binary found for CDP smoke test.');
}

function decodePngRgba(pngBuffer) {
  let offset = 8; // skip 8-byte PNG signature
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idatChunks = [];
  while (offset + 8 <= pngBuffer.length) {
    const len = pngBuffer.readUInt32BE(offset);
    const type = pngBuffer.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + len;
    if (type === 'IHDR') {
      width = pngBuffer.readUInt32BE(dataStart);
      height = pngBuffer.readUInt32BE(dataStart + 4);
      bitDepth = pngBuffer[dataStart + 8];
      colorType = pngBuffer[dataStart + 9];
    } else if (type === 'IDAT') {
      idatChunks.push(pngBuffer.subarray(dataStart, dataEnd));
    } else if (type === 'IEND') {
      break;
    }
    offset = dataEnd + 4;
  }
  assert.equal(bitDepth, 8, `Expected 8-bit PNG, got ${bitDepth}`);
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : 0;
  assert.ok(bpp > 0, `Unsupported PNG colorType ${colorType}`);
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const stride = width * bpp;
  const rgba = new Uint8Array(width * height * 4);
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  let inPos = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[inPos++];
    const rowStart = y * width * 4;
    const prevRowStart = (y - 1) * width * 4;
    for (let x = 0; x < stride; x++) {
      const val = raw[inPos++];
      const pxIdx = Math.floor(x / bpp);
      const ch = x % bpp;
      const a = x >= bpp ? rgba[rowStart + (pxIdx - 1) * 4 + ch] : 0;
      const b = y > 0 ? rgba[prevRowStart + pxIdx * 4 + ch] : 0;
      const c = y > 0 && x >= bpp ? rgba[prevRowStart + (pxIdx - 1) * 4 + ch] : 0;
      let recon = val;
      if (filter === 1) recon = (val + a) & 255;
      else if (filter === 2) recon = (val + b) & 255;
      else if (filter === 3) recon = (val + ((a + b) >> 1)) & 255;
      else if (filter === 4) recon = (val + paeth(a, b, c)) & 255;
      rgba[rowStart + pxIdx * 4 + ch] = recon;
    }
    if (bpp === 3) {
      for (let px = 0; px < width; px++) {
        rgba[rowStart + px * 4 + 3] = 255;
      }
    }
  }
  return { width, height, rgba };
}

function samplePngRegionRgb(pngObj, x0Frac, y0Frac, x1Frac, y1Frac) {
  const { width, height, rgba } = pngObj;
  const x0 = Math.max(0, Math.floor(width * x0Frac));
  const x1 = Math.min(width - 1, Math.floor(width * x1Frac));
  const y0 = Math.max(0, Math.floor(height * y0Frac));
  const y1 = Math.min(height - 1, Math.floor(height * y1Frac));
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;
  const stepX = Math.max(1, Math.floor((x1 - x0) / 60));
  const stepY = Math.max(1, Math.floor((y1 - y0) / 40));
  for (let y = y0; y <= y1; y += stepY) {
    for (let x = x0; x <= x1; x += stepX) {
      const idx = (y * width + x) * 4;
      sumR += rgba[idx];
      sumG += rgba[idx + 1];
      sumB += rgba[idx + 2];
      count += 1;
    }
  }
  return {
    r: sumR / Math.max(1, count),
    g: sumG / Math.max(1, count),
    b: sumB / Math.max(1, count),
    luma: (0.2126 * sumR + 0.7152 * sumG + 0.0722 * sumB) / Math.max(1, count),
    count,
  };
}

function measurePngLocalContrast(pngObj, x0Frac, y0Frac, x1Frac, y1Frac) {
  const { width, height, rgba } = pngObj;
  const x0 = Math.max(0, Math.floor(width * x0Frac));
  const x1 = Math.min(width - 3, Math.floor(width * x1Frac));
  const y0 = Math.max(0, Math.floor(height * y0Frac));
  const y1 = Math.min(height - 3, Math.floor(height * y1Frac));
  let maxLocalStep = 0;
  let contrastingEdges = 0;
  let minLuma = 255;
  let maxLuma = 0;
  let samples = 0;
  for (let y = y0; y <= y1; y += 2) {
    for (let x = x0; x <= x1; x += 2) {
      const i0 = (y * width + x) * 4;
      const iR = (y * width + (x + 2)) * 4;
      const iD = ((y + 2) * width + x) * 4;
      const l0 = 0.2126 * rgba[i0] + 0.7152 * rgba[i0 + 1] + 0.0722 * rgba[i0 + 2];
      const lR = 0.2126 * rgba[iR] + 0.7152 * rgba[iR + 1] + 0.0722 * rgba[iR + 2];
      const lD = 0.2126 * rgba[iD] + 0.7152 * rgba[iD + 1] + 0.0722 * rgba[iD + 2];
      const step = Math.max(Math.abs(l0 - lR), Math.abs(l0 - lD));
      if (step > maxLocalStep) maxLocalStep = step;
      if (step >= 2.0) contrastingEdges += 1;
      if (l0 < minLuma) minLuma = l0;
      if (l0 > maxLuma) maxLuma = l0;
      samples += 1;
    }
  }
  return { maxLocalStep, contrastingEdges, lumaRange: maxLuma - minLuma, samples };
}

function diffPngRegion(pngA, pngB, x0Frac, y0Frac, x1Frac, y1Frac) {
  const width = Math.min(pngA.width, pngB.width);
  const height = Math.min(pngA.height, pngB.height);
  const x0 = Math.max(0, Math.floor(width * x0Frac));
  const x1 = Math.min(width - 1, Math.floor(width * x1Frac));
  const y0 = Math.max(0, Math.floor(height * y0Frac));
  const y1 = Math.min(height - 1, Math.floor(height * y1Frac));
  let changedPixels = 0;
  let maxChannelDiff = 0;
  let sumDiff = 0;
  let samples = 0;
  for (let y = y0; y <= y1; y += 2) {
    for (let x = x0; x <= x1; x += 2) {
      const idx = (y * width + x) * 4;
      const dr = Math.abs(pngA.rgba[idx] - pngB.rgba[idx]);
      const dg = Math.abs(pngA.rgba[idx + 1] - pngB.rgba[idx + 1]);
      const db = Math.abs(pngA.rgba[idx + 2] - pngB.rgba[idx + 2]);
      const maxCh = Math.max(dr, dg, db);
      const total = dr + dg + db;
      if (maxCh > maxChannelDiff) maxChannelDiff = maxCh;
      if (total >= 5) changedPixels += 1;
      sumDiff += total;
      samples += 1;
    }
  }
  return { changedPixels, maxChannelDiff, meanDiff: sumDiff / Math.max(1, samples), samples };
}

function buildOrcaFixtureHtml() {
  return `<!doctype html>
<html lang="zh-CN" class="native-shell dark" data-native-chat-scheme="dark" data-plugin-app-theme="" style="--tab-bar: #0D0F14; --card: #12141A; --app-canvas: var(--tab-bar, var(--card)); --tab-active-base: var(--tab-bar, var(--card)); --background: #0B0B0E; --chat-pane: color-mix(in srgb, #F2F2F5 5%, #0B0B0E); --chat-canvas: color-mix(in srgb, #F2F2F5 5%, #0B0B0E); --chat-user-message: #171E2E;">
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
    #root { width: 100%; height: 100%; display: flex; flex-direction: column; }
    .theme-background-video {
      position: fixed; inset: 0; z-index: -1; pointer-events: none;
    }
    .app-layout {
      display: grid; grid-template-columns: 260px 1fr 270px;
      width: 100%; flex: 1; min-height: 0;
    }
    [data-app-left-column] {
      background: #14151a; border-right: 1px solid rgba(255,255,255,0.08);
      padding: 12px 12px; display: flex; flex-direction: column; gap: 9px;
    }
    .rail-strip {
      display: flex; align-items: center; gap: 6px; padding-bottom: 6px;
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
    .sidebar-title { font-size: 12px; color: #8a8a98; text-transform: uppercase; letter-spacing: 0.06em; padding: 4px 8px; }
    [data-worktree-card-surface] {
      padding: 10px 12px; border-radius: 10px; background: #1a1c22;
      border: 1px solid rgba(255,255,255,0.06); cursor: pointer;
    }
    .wt-name { font-weight: 600; font-size: 13px; color: #f2f2f5; }
    .wt-sub { font-size: 11px; color: #8a8a98; margin-top: 3px; }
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
      height: 42px; display: flex; align-items: center; gap: 10px; padding: 0 16px;
      background: #16171d; border-bottom: 1px solid rgba(255,255,255,0.08);
      font-size: 13px; color: #c4c4ce;
    }
    .tab-pill {
      padding: 5px 12px; border-radius: 8px; background: rgba(255,255,255,0.06);
      border: 1px solid rgba(255,255,255,0.08);
      color: #f2f2f5; font-weight: 500; font-size: 12.5px; cursor: pointer;
    }
    .right-tabs-row {
      display: flex; align-items: center; gap: 6px;
    }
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
    [data-shell-card] .tab-group-canvas {
      background-color: var(--tab-active-base);
    }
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
    [data-terminal-chat-pane] {
      flex: 1; display: flex; flex-direction: column; min-height: 0;
    }
    [data-terminal-chat-pane]:is([data-pane-zoomed], :not(.has-multiple-panes)) {
      background: #0B0B0E;
    }
    [data-terminal-chat-pane]:not([data-pane-zoomed]) .pane:has(> .native-chat-pane-shell) {
      flex: 1; display: flex; flex-direction: column; min-height: 0;
      background: #0B0B0E;
    }
    [data-terminal-chat-pane] .native-chat-pane-shell {
      flex: 1; display: flex; flex-direction: column; min-height: 0;
      background-color: #0B0B0E;
    }
    /* Native Orca transparency ONLY fires when [data-window-material] or [data-theme-background] is on :root */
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
      max-width: 72%;
      font-size: 13.5px;
      line-height: 1.5;
    }
    [data-native-chat-root] {
      flex: 1; display: flex; flex-direction: column; justify-content: space-between;
      padding: 28px 48px 28px; width: 100%; margin: 0 auto; min-height: 0;
    }
    .native-chat-inner-pane {
      flex: 1; display: flex; flex-direction: column; justify-content: space-between;
      max-width: 860px; width: 100%; margin: 0 auto; min-height: 0;
    }
    .chat-hero { display: flex; flex-direction: column; gap: 10px; }
    .chat-heading { font-size: 22px; font-weight: 600; letter-spacing: -0.02em; }
    .metrics-grid {
      display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px;
      background: rgba(20, 21, 27, 0.72); border: 1px solid rgba(218, 228, 255, 0.1);
      border-radius: 12px; padding: 10px 12px;
    }
    .metric-card {
      padding: 8px 10px; border-radius: 8px; background: rgba(12, 13, 18, 0.68);
      border: 1px solid rgba(218, 228, 255, 0.08);
    }
    .metric-label { font-size: 10.5px; color: #8a8a98; }
    .metric-val { font-size: 16px; font-weight: 600; margin-top: 2px; }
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
      background: transparent; border: none; font-size: 12.8px;
    }
    .native-chat-markdown h3 { font-size: 13.5px; font-weight: 600; margin: 0 0 4px; }
    .native-chat-markdown p { margin: 0 0 4px; }
    .native-chat-markdown :not(pre) > code.bg-accent {
      background-color: rgba(255, 255, 255, 0.09); border-radius: 4px;
      padding: 1px 5px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11.5px;
    }
    .native-chat-markdown a { color: #4493f8; text-decoration: underline; }
    .native-chat-markdown blockquote {
      margin: 4px 0; padding: 4px 10px; border-left: 2px solid rgba(255,255,255,0.18); font-size: 12px;
    }
    .native-chat-markdown ul { margin: 3px 0 0 18px; padding: 0; font-size: 12px; }
    .group\\/chat-card {
      background-color: rgba(0, 0, 0, 0);
      border: 1px solid rgba(255, 255, 255, 0.07);
      border-radius: 8px; padding: 7px 10px; font-size: 11.5px; color: #9a9ca9;
      display: flex; flex-direction: column; gap: 4px;
    }
    .chat-card-head { display: flex; align-items: center; justify-content: space-between; font-size: 11.5px; }
    .chat-card-row { display: flex; align-items: center; justify-content: space-between; font-family: ui-monospace, monospace; font-size: 11px; padding: 2px 4px; }
    [data-native-chat-code-block] {
      background-color: rgba(14, 16, 22, 0.55); border: 1px solid rgba(255, 255, 255, 0.07);
      border-radius: 8px; overflow: hidden; font-size: 11px;
    }
    [data-native-chat-code-block] .code-hdr {
      padding: 3px 9px; font-size: 10.5px; color: #8a8a98; border-bottom: 1px solid rgba(255,255,255,0.06);
    }
    pre[data-native-chat-code-content="true"] {
      margin: 0; padding: 6px 10px; font-family: ui-monospace, monospace; font-size: 11px; line-height: 1.4;
    }
    .text-chat-foreground-faint { color: #7e8394; font-size: 11px; }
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
      left: 340px; bottom: 132px; width: 324px;
      display: flex; flex-direction: column; gap: 0; padding: 0; overflow: hidden;
    }
    [cmdk-input-wrapper] {
      display: flex; align-items: center; gap: 8px; padding: 9px 12px;
      border-bottom: 1px solid rgba(255,255,255,0.08);
    }
    [cmdk-input] {
      width: 100%; border: none; outline: none; background: transparent;
      color: #f2f2f5; font-size: 13px;
    }
    [cmdk-list] {
      max-height: 196px; overflow-y: auto; padding: 6px; display: flex; flex-direction: column; gap: 2px;
    }
    .model-hdr { font-size: 11px; color: #8a8a98; padding: 4px 8px; }
    .model-opt {
      display: flex; align-items: center; justify-content: space-between;
      padding: 8px 10px; border-radius: 8px; cursor: pointer; font-size: 13px;
    }
    .model-opt-left { display: inline-flex; align-items: center; gap: 8px; }
    .model-opt-effort { font-size: 11.5px; color: #94a3b8; }
    .effort-shell-native {
      display: flex; height: 38px; flex-shrink: 0; flex-direction: column;
      justify-content: center; border-top: 1px solid rgba(255,255,255,0.08); padding: 0 10px;
    }
    .effort-clip {
      height: var(--option-rows-height, 30px); flex-shrink: 0; overflow: clip;
    }
    .flex { display: flex; }
    .flex-1 { flex: 1 1 0%; }
    .min-w-0 { min-width: 0; }
    .gap-2 { gap: 8px; }
    .gap-2\\.5 { gap: 10px; }
    .grid { display: grid; }
    .shrink-0 { flex-shrink: 0; }
    .relative { position: relative; }
    .invisible { visibility: hidden; }
    /* Real Orca App-CZD--eR2.js trap: display: contents makes effortRow.getBoundingClientRect() return 0x0! */
    .contents { display: contents; }
    .ctx-svg-btn {
      width: 26px; height: 26px; padding: 0; border-radius: 999px;
      background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.09);
      color: #5cc6fc; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
    }
    #effort-slider {
      position: relative; flex: 1 1 0%; min-width: 0; height: 20px;
      display: flex; align-items: center; cursor: pointer;
    }
    .native-slider-track {
      position: relative; display: block; width: 100%; height: 4px; border-radius: 999px;
      background: rgba(255,255,255,0.15);
    }
    [data-effort-thumb] {
      position: absolute; top: 50%; width: 12px; height: 12px; border-radius: 50%;
      background: #fff; transform: translate(-50%, -50%);
    }
    /* Faithful Orca Bottom Status Bar & Usage Component fixture */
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
    .bg-yellow-500 { background: #eab308; }
    .bg-red-500 { background: #ef4444; }
    button[data-usage-refresh] {
      width: 18px; height: 18px; display: inline-flex; align-items: center; justify-content: center;
      border: none; background: transparent; color: #8a8a98; cursor: pointer; border-radius: 4px;
    }
    .usage-measure-hidden {
      position: absolute; top: 0; left: 0; visibility: hidden; pointer-events: none;
      display: flex; align-items: center; gap: 6px; white-space: nowrap;
    }
    /* Faithful Radix DropdownMenuContent UsageRosterPanel */
    [data-slot="dropdown-menu-content"] {
      position: fixed; z-index: 60; width: 348px;
      right: 16px; bottom: 38px;
      border-radius: 12px; border: 1px solid rgba(255,255,255,0.12);
      background: #171820; color: #f2f2f5; padding: 8px 4px;
      box-shadow: 0 18px 42px rgba(0,0,0,0.65);
      display: flex; flex-direction: column; gap: 4px;
    }
    [data-slot="dropdown-menu-content"][data-state="closed"],
    [data-slot="dropdown-menu-sub-content"][data-state="closed"] {
      display: none !important;
    }
    /* Faithful Orca + New Tab Menu & Agent Launch Submenu (Item 168) */
    #tab-create-menu {
      position: fixed; z-index: 62; width: 312px;
      left: 286px; top: 44px; right: auto; bottom: auto;
      border-radius: 12px; border: 1px solid rgba(255,255,255,0.12);
      background: #171820; color: #f2f2f5; padding: 8px;
      box-shadow: 0 18px 42px rgba(0,0,0,0.65);
      display: flex; flex-direction: column; gap: 6px;
    }
    .nt-search-box {
      display: flex; align-items: center; gap: 8px;
      padding: 6px 10px; border-radius: 8px;
      border: 1px solid rgba(255,255,255,0.12);
      background: #101118;
    }
    .nt-search-box input {
      width: 100%; border: none; outline: none; background: transparent;
      color: #f2f2f5; font-size: 12.5px;
    }
    .nt-toolbar-row {
      display: flex; align-items: center; justify-content: space-between;
      padding: 2px 2px 4px; border-bottom: 1px solid rgba(255,255,255,0.08);
    }
    .nt-toolbar-left { display: flex; align-items: center; gap: 4px; }
    .nt-icon-btn {
      width: 28px; height: 26px; border-radius: 7px; border: 1px solid transparent;
      background: transparent; color: #b8bcc8; font-size: 13px;
      display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
    }
    .nt-agent-row {
      display: flex; align-items: center; justify-content: space-between;
      padding: 7px 10px; border-radius: 8px; cursor: pointer; font-size: 13px;
    }
    .nt-agent-left { display: inline-flex; align-items: center; gap: 8px; font-weight: 500; }
    .nt-agent-right { display: inline-flex; align-items: center; gap: 6px; font-size: 11.5px; color: #9a9ca9; }
    .nt-sep { height: 1px; background: rgba(255,255,255,0.08); margin: 2px 4px; }
    .nt-menu-item {
      display: flex; align-items: center; gap: 8px;
      padding: 6px 10px; border-radius: 8px; font-size: 12.5px; color: #d0d3df; cursor: pointer;
    }
    #agent-launch-submenu {
      position: fixed; z-index: 64; width: 416px;
      left: 604px; top: 124px;
      border-radius: 12px; border: 1px solid rgba(255,255,255,0.12);
      background: #14151c; color: #f2f2f5; padding: 10px;
      box-shadow: 0 20px 50px rgba(0,0,0,0.75);
      display: flex; flex-direction: column; gap: 6px;
    }
    .ap-search-wrap {
      display: flex; align-items: center; gap: 8px; padding: 7px 10px;
      border-radius: 9px; border: 1px solid rgba(255,255,255,0.12); background: #0e0f15;
    }
    .ap-search-wrap input {
      flex: 1; min-width: 0; border: none; outline: none; background: transparent;
      color: #f2f2f5; font-size: 13px;
    }
    .ap-refresh-btn {
      width: 24px; height: 24px; border-radius: 6px; border: 1px solid transparent;
      background: transparent; color: #9a9ca9; cursor: pointer;
      display: inline-flex; align-items: center; justify-content: center;
    }
    .ap-model-list { display: flex; flex-direction: column; gap: 2px; }
    .ap-model-item {
      display: flex; align-items: center; justify-content: space-between;
      padding: 7px 10px; border-radius: 8px; font-size: 13px; cursor: pointer;
      background: transparent; border: 1px solid transparent; color: #e2e4ee; text-align: left;
    }
    .ap-model-item[aria-selected="true"] { background: rgba(255,255,255,0.10); }
    .ap-check-svg { width: 15px; height: 15px; color: #669df6; flex-shrink: 0; }
    .ap-effort-row {
      display: flex; align-items: center; gap: 10px; padding: 4px 4px;
    }
    .ap-native-label { font-size: 13px; color: #e2e4ee; min-width: 38px; }
    #agent-effort-slider {
      position: relative; flex: 1 1 0%; min-width: 0; height: 22px;
      display: flex; align-items: center; cursor: pointer;
    }
    .ap-native-yellow-track {
      position: relative; display: block; width: 100%; height: 16px; border-radius: 999px;
      background: rgba(250, 204, 21, 0.25);
    }
    .ap-native-yellow-fill {
      position: absolute; left: 0; top: 0; bottom: 0; width: 66%; border-radius: 999px;
      background: #facc15;
    }
    .ap-native-dot {
      position: absolute; top: 50%; width: 3px; height: 3px; border-radius: 50%;
      background: rgba(0,0,0,0.55); transform: translate(-50%, -50%);
    }
    .ap-native-thumb-wrap { position: absolute; left: 66%; top: 50%; transform: translate(-50%, -50%); }
    .ap-native-thumb-wrap [data-effort-thumb] {
      display: block; width: 18px; height: 18px; border-radius: 50%;
      background: #14151c; border: 2px solid #facc15;
    }
    .ap-prompt-box {
      width: 100%; box-sizing: border-box; min-height: 46px; resize: none;
      padding: 8px 10px; border-radius: 9px; border: 1px solid rgba(255,255,255,0.12);
      background: #101118; color: #f2f2f5; font-size: 12.5px; font-family: inherit;
    }
    .ap-footer-grid {
      display: grid; grid-template-columns: 1fr 1fr; gap: 8px; padding-top: 2px;
    }
    .ap-btn {
      height: 34px; border-radius: 8px; padding: 0 12px; font-size: 13px; font-weight: 500;
      display: inline-flex; align-items: center; justify-content: space-between; cursor: pointer;
      border: 1px solid rgba(255,255,255,0.14); background: rgba(255,255,255,0.04); color: #eef1f7;
    }
    .ap-btn[data-variant="default"] {
      background: #facc15; color: #09090b; border-color: #facc15; font-weight: 600;
    }
    .ap-btn-left { display: inline-flex; align-items: center; gap: 6px; }
    .ap-btn-kbd { font-size: 11px; opacity: 0.72; }
    .ur-top {
      display: flex; align-items: center; justify-content: space-between;
      padding: 4px 10px 6px; font-size: 12px;
    }
    .ur-top-left { display: flex; align-items: center; gap: 6px; font-weight: 600; }
    .ur-sub { font-size: 11px; color: #8a8a98; font-weight: 400; }
    .ur-top-right { display: flex; align-items: center; gap: 6px; }
    .ur-tabs-wrap { padding: 0 10px 4px; }
    .ur-tabs { display: flex; gap: 2px; width: 100%; }
    .ur-tab-btn {
      flex: 1; padding: 4px 8px; border: none; border-radius: 6px;
      background: transparent; color: #9a9ca9; font-size: 11px; cursor: pointer;
    }
    .ur-tab-btn.bg-background { background: rgba(255,255,255,0.1); color: #f2f2f5; }
    .ur-card-item { cursor: pointer; }
    [data-usage-mode] { display: flex; flex-direction: column; gap: 6px; width: 100%; }
    .ur-card-hd { display: flex; align-items: center; gap: 10px; }
    .ur-card-title { display: inline-flex; align-items: center; gap: 6px; flex: 1; min-width: 0; font-size: 12.5px; font-weight: 600; }
    .size-5 { width: 20px; height: 20px; flex-shrink: 0; }
    .rounded-md { border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; background: rgba(255,255,255,0.06); }
    .ur-plan { font-size: 10.5px; color: #8a8a98; font-weight: 400; }
    [data-usage-reset] { font-size: 11px; color: #9a9ca9; font-family: ui-monospace, Menlo, monospace; }
    [data-usage-window] { display: flex; flex-direction: column; gap: 4px; }
    .ur-win-row { display: flex; align-items: center; justify-content: space-between; font-size: 11px; color: #b8bcc8; }
    .ur-win-bar { width: 100%; height: 6px; }
    .ur-signin-badge { font-size: 10.5px; padding: 1px 7px; border-radius: 999px; background: rgba(255,255,255,0.07); color: #9a9ca9; }
    .ur-footer-sep { height: 1px; background: rgba(255,255,255,0.08); margin: 4px 10px; }
    .ur-footer-item { padding: 7px 10px; font-size: 12px; color: #d0d3df; cursor: pointer; }
    /* Faithful Orca Settings → Appearance (外观) overlay fixture */
    #orca-settings-overlay {
      position: fixed; inset: 0; z-index: 45;
      display: none; grid-template-columns: 220px 1fr;
      background: rgba(11, 12, 17, 0.96);
      color: #f2f2f5;
    }
    #orca-settings-overlay[data-open="true"] { display: grid; }
    .settings-nav {
      border-right: 1px solid rgba(255,255,255,0.08);
      background: rgba(16, 17, 23, 0.9);
      padding: 24px 14px; display: flex; flex-direction: column; gap: 4px;
    }
    .settings-nav-title {
      font-size: 11px; font-weight: 600; color: #8a8a98; text-transform: uppercase;
      letter-spacing: 0.06em; padding: 0 10px 10px;
    }
    .settings-nav-item {
      padding: 8px 12px; border-radius: 8px; font-size: 13px; color: #a1a1aa;
    }
    .settings-nav-item.is-active {
      background: rgba(255,255,255,0.08); color: #fafafa; font-weight: 600;
    }
    .settings-main {
      padding: 28px 42px; overflow-y: auto; max-width: 920px; width: 100%;
    }
    .settings-sec-head { margin-bottom: 18px; }
    .settings-sec-head h2 { font-size: 20px; font-weight: 650; letter-spacing: -0.02em; color: #fafafa; }
    .settings-sec-head p { font-size: 12.5px; color: #9a9ca9; margin-top: 4px; }
    .flex-col { flex-direction: column; }
    .gap-8 { gap: 20px; }
    .settings-group {
      border-radius: 14px; border: 1px solid rgba(255,255,255,0.09);
      background: rgba(20, 22, 30, 0.74); padding: 16px 18px;
      display: flex; flex-direction: column; gap: 12px;
    }
    .settings-group-title { font-size: 13px; font-weight: 600; color: #e4e4e7; }
    .settings-row {
      display: flex; align-items: center; justify-content: space-between;
      font-size: 12.5px; color: #c4c4ce; padding: 6px 0;
      border-top: 1px solid rgba(255,255,255,0.06);
    }
    .settings-pill {
      padding: 3px 10px; border-radius: 999px; font-size: 11.5px;
      background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.1);
      color: #e4e4e7;
    }
    .size-24 { width: 96px; height: 96px; }
    .rounded-2xl { border-radius: 18px; }
    .object-contain { object-fit: contain; }
    .items-center { align-items: center; }
    .justify-center { justify-content: center; }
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
        <div class="sidebar-title" style="margin-top:4px;">Threads</div>
        <div style="display:flex;flex-direction:column;gap:5px;">
          <button type="button" class="bot-chat-item" data-bot-sidebar-chat="1" aria-current="true">Orca Prism Interactive FX</button>
          <button type="button" class="bot-chat-item" data-bot-sidebar-chat="2">Audit &amp; Telemetry</button>
        </div>
      </aside>

      <div data-app-page-column>
        <main class="app-shell-frame" data-shell-card>
          <div data-workspace-shell-content>
            <div data-tab-group-strip-id="main">
              <button type="button" class="tab-pill" data-testid="sortable-tab" data-active="true">Native Chat — Orca Prism</button>
              <button type="button" class="tab-pill" data-testid="sortable-tab" data-active="false">Terminal</button>
              <button id="tab-create-btn" type="button" data-contextual-tour-target="tab-create-menu" data-slot="dropdown-menu-trigger" data-state="closed" aria-label="New tab" style="background:transparent;border:none;color:#9a9ca9;padding:3px 7px;border-radius:6px;cursor:pointer;font-size:15px;">+</button>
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
                  <div data-native-chat-message-author="user">
                    <div class="bg-chat-user-surface rounded-xl border border-chat-user-border px-3.5 py-2.5 text-sm text-chat-foreground-strong select-text" data-native-chat-user-msg="1">
                      <div class="native-chat-markdown"><p>帮我检查 Agent Chat 透明背景、<strong>对话气泡</strong>与 <code class="bg-accent">group/chat-card</code> 的主题质感。</p></div>
                    </div>
                    <div data-native-chat-find-skip="true"><time class="text-chat-foreground-faint">19:04</time></div>
                  </div>
                  <div data-native-chat-message-author="agent" class="assistant-reply" data-native-chat-find-entry="1" id="reply-box">
                    <div data-native-chat-rail="true"><span data-native-chat-rail-tick="1"></span></div>
                    <div class="native-chat-markdown">
                      <h3>Smoked Glass Transcript &amp; Optical Typography</h3>
                      <p>Injected <strong>theme-native contrast</strong>, <em>faction-tuned</em> <code class="bg-accent">--chat-bold-foreground</code>, and <a href="#theme-docs">themed links</a> cleanly over CDP.</p>
                      <blockquote>Typography floats over the WebGL2 ASCII matrix without opaque curtains.</blockquote>
                      <ul><li><strong>Chat Cards</strong> — frosted glass depth with theme hairline bevels.</li></ul>
                    </div>
                    <div class="group/chat-card rounded-lg border border-chat-code-border p-2 text-xs text-chat-foreground-faint">
                      <div class="chat-card-head"><span>2 个已更改的文件 <span style="color:#34d399">+18</span> <span style="color:#fb7185">-10</span></span><span>›</span></div>
                      <div class="chat-card-row"><span>theme-resolver.mjs</span><span>src/ +12 -4</span></div>
                      <div class="chat-card-row"><span>orca-prism.css</span><span>src/ +6 -6</span></div>
                    </div>
                    <div data-native-chat-code-block="1">
                      <div class="code-hdr">css · chat-vars</div>
                      <pre data-native-chat-code-content="true">--chat-link: var(--orca-chat-link-color);</pre>
                    </div>
                    <div data-native-chat-message-tone="faint" class="text-chat-foreground-faint">工作了 2m 22s &gt;</div>
                  </div>
                </div>

                <div data-native-chat-composer-scope>
                  <div data-native-chat-dock>
                    <div class="native-chat-composer-card">
                      <div data-composer-field class="bg-chat-pane">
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
                      <button id="send-btn" type="button" class="composer-pill" data-slot="button" data-variant="default" aria-label="发送">发送</button>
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
          <div class="wt-sub" style="margin-top:6px;">Context vial, effort starfield, live TPS, and click ripples ready.</div>
        </div>
      </aside>
    </div>
    <footer data-orca-status-bar>
      <div class="status-left">
        <span>main • clean</span>
        <span>orca-prism-suite</span>
      </div>
      <div data-usage-area>
        <div data-usage-row>
          <button id="usage-trigger-btn" type="button" data-usage-trigger data-slot="dropdown-menu-trigger" data-state="closed" aria-label="使用量" aria-expanded="false">
            <span id="usage-unit-span">剩余</span>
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
              <span class="u-bar" data-usage-bar="true" data-usage-tone="plain"><span class="bg-emerald-500" style="width: 82%"></span></span>
              <span>82%</span>
              <span class="u-bar" data-usage-bar="true" data-usage-tone="plain"><span class="bg-emerald-500" style="width: 65%"></span></span>
              <span>65%</span>
            </span>
            <span class="inline-flex items-center u-chip" data-usage-chip-id="claude">
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none"><path d="M8 2V14M2 8H14M3.8 3.8L12.2 12.2M12.2 3.8L3.8 12.2" stroke="#f59e0b" stroke-width="1.4"/></svg>
              <span class="u-bar" data-usage-bar="true" data-usage-tone="plain"><span class="bg-emerald-500" style="width: 100%"></span></span>
              <span>100%</span>
            </span>
          </button>
          <button id="usage-refresh-btn" type="button" data-usage-refresh aria-label="刷新使用量">↻</button>
        </div>
        <div class="usage-measure-hidden" aria-hidden="true" inert>
          <span data-measure-unit>剩余</span>
          <span data-measure-chip="cursor" data-measure-level="0"><span class="inline-flex items-center u-chip"><svg width="12" height="12" viewBox="0 0 16 16" fill="none"><path d="M8 2L14 5.5V10.5L8 14L2 10.5V5.5L8 2Z" stroke="#a78bfa" stroke-width="1.5"/></svg><span>0%</span></span></span>
          <span data-measure-chip="codex" data-measure-level="1"><span class="inline-flex items-center u-chip"><svg width="12" height="12" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="5.5" stroke="#34d399" stroke-width="1.5"/></svg><span>4% 3d 19h</span></span></span>
          <span data-measure-chip="antigravity" data-measure-level="2"><span class="inline-flex items-center u-chip"><svg width="12" height="12" viewBox="0 0 16 16" fill="none"><polygon points="8,1.5 10,6 14.5,8 10,10 8,14.5 6,10 1.5,8 6,6" fill="#60a5fa"/></svg><span>82% 65%</span></span></span>
          <span data-measure-chip="claude" data-measure-level="2"><span class="inline-flex items-center u-chip"><svg width="12" height="12" viewBox="0 0 16 16" fill="none"><path d="M8 2V14M2 8H14M3.8 3.8L12.2 12.2M12.2 3.8L3.8 12.2" stroke="#f59e0b" stroke-width="1.4"/></svg><span>100%</span></span></span>
          <span data-measure-more>+1</span>
        </div>
      </div>
    </footer>
    <div role="dialog" aria-label="Optical Status">Obsidian Prism Bridge Ready</div>
  </div>

  <!-- Native Radix Usage Roster Dropdown Portal -->
  <div id="usage-menu" data-slot="dropdown-menu-content" data-state="closed" role="menu">
    <div class="ur-top">
      <div class="ur-top-left">
        <span>使用量</span>
        <span class="ur-sub">全部代理</span>
      </div>
      <div class="ur-top-right">
        <button id="usage-display-toggle" type="button" data-usage-display-toggle="remaining">剩余</button>
      </div>
    </div>
    <div class="ur-tabs-wrap">
      <div class="ur-tabs" id="usage-mode-tabs">
        <button type="button" class="ur-tab-btn bg-background" aria-pressed="true">详细</button>
        <button type="button" class="ur-tab-btn" aria-pressed="false">精简</button>
      </div>
    </div>

    <div class="ur-card-item" role="menuitem" id="usage-row-codex">
      <div data-usage-mode="verbose">
        <div class="ur-card-hd">
          <span class="size-5 rounded-md"><svg width="12" height="12" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="5.5" stroke="#34d399" stroke-width="1.5"/></svg></span>
          <span class="ur-card-title">
            <span>Codex</span>
            <span class="ur-plan">Pro</span>
          </span>
          <span data-usage-reset>3d 19h</span>
        </div>
        <div data-usage-window="weekly">
          <div class="ur-win-row"><span>周配额</span><span>剩余 4%</span></div>
          <div class="u-bar ur-win-bar" data-usage-bar="true" data-usage-tone="urgent"><span class="bg-red-500" style="width: 4%"></span></div>
        </div>
      </div>
    </div>

    <div class="ur-card-item" role="menuitem" id="usage-row-antigravity">
      <div data-usage-mode="verbose">
        <div class="ur-card-hd">
          <span class="size-5 rounded-md"><svg width="12" height="12" viewBox="0 0 16 16" fill="none"><polygon points="8,1.5 10,6 14.5,8 10,10 8,14.5 6,10 1.5,8 6,6" fill="#60a5fa"/></svg></span>
          <span class="ur-card-title">
            <span>Antigravity</span>
            <span class="ur-plan">Gemini · Claude/GPT</span>
          </span>
          <span data-usage-reset>1h 10m</span>
        </div>
        <div data-usage-window="5h">
          <div class="ur-win-row"><span>5h 配额</span><span>剩余 85%</span></div>
          <div class="u-bar ur-win-bar" data-usage-bar="true" data-usage-tone="plain"><span class="bg-emerald-500" style="width: 85%"></span></div>
        </div>
        <div data-usage-window="weekly">
          <div class="ur-win-row"><span>周配额</span><span>剩余 65%</span></div>
          <div class="u-bar ur-win-bar" data-usage-bar="true" data-usage-tone="plain"><span class="bg-emerald-500" style="width: 65%"></span></div>
        </div>
      </div>
    </div>

    <div class="ur-card-item" role="menuitem" id="usage-row-cursor">
      <div data-usage-mode="verbose">
        <div class="ur-card-hd">
          <span class="size-5 rounded-md"><svg width="12" height="12" viewBox="0 0 16 16" fill="none"><path d="M8 2L14 5.5V10.5L8 14L2 10.5V5.5L8 2Z" stroke="#a78bfa" stroke-width="1.5"/></svg></span>
          <span class="ur-card-title">
            <span>Cursor</span>
            <span class="ur-plan">Pro</span>
          </span>
          <span data-usage-reset>已耗尽</span>
        </div>
        <div data-usage-window="monthly">
          <div class="ur-win-row"><span>月配额</span><span>剩余 0%</span></div>
          <div class="u-bar ur-win-bar" data-usage-bar="true" data-usage-tone="urgent"><span class="bg-red-500" style="width: 0%"></span></div>
        </div>
      </div>
    </div>

    <div class="ur-card-item" role="menuitem" id="usage-row-claude">
      <div data-usage-mode="verbose">
        <div class="ur-card-hd">
          <span class="size-5 rounded-md"><svg width="12" height="12" viewBox="0 0 16 16" fill="none"><path d="M8 2V14M2 8H14" stroke="#f59e0b" stroke-width="1.4"/></svg></span>
          <span class="ur-card-title">
            <span>Claude</span>
          </span>
          <span class="ur-signin-badge">Sign in</span>
        </div>
      </div>
    </div>

    <div class="ur-footer-sep"></div>
    <div class="ur-footer-item" role="menuitem">查看用量明细与历史</div>
    <div class="ur-footer-item" role="menuitem">管理账号…</div>
  </div>

  <!-- Native Radix + New Tab Menu (Item 168) -->
  <div id="tab-create-menu" data-slot="dropdown-menu-content" data-state="closed" role="menu">
    <div class="nt-search-box">
      <input id="tab-menu-search" type="text" placeholder="搜索打开的标签页、历史记录、文件、URL 和代..." />
    </div>
    <div class="nt-toolbar-row">
      <div class="nt-toolbar-left">
        <button id="nt-btn-term" type="button" class="nt-icon-btn" aria-label="Terminal">⌘</button>
        <button id="nt-btn-web" type="button" class="nt-icon-btn" aria-label="Browser">🌐</button>
        <button id="nt-btn-file" type="button" class="nt-icon-btn" aria-label="File">📄</button>
        <button id="nt-btn-phone" type="button" class="nt-icon-btn" aria-label="Mobile">📱</button>
      </div>
      <button id="nt-btn-gear" type="button" class="nt-icon-btn" aria-label="Settings">⚙</button>
    </div>
    <div id="agent-launch-row" data-agent-launch-row="" data-state="open" data-highlighted="" class="nt-agent-row" role="menuitem" aria-expanded="true">
      <span class="nt-agent-left"><span style="color:#38bdf8;">▲</span><span>Antigravity</span></span>
      <span class="nt-agent-right"><span>⌘⌥T</span><span>›</span></span>
    </div>
    <div class="nt-sep" role="separator"></div>
    <div class="nt-menu-item" role="menuitem"><span>⚙</span><span>代理设置...</span></div>
  </div>

  <!-- Native Radix Agent Launch Model Submenu (Item 168) -->
  <div id="agent-launch-submenu" data-slot="dropdown-menu-sub-content" data-variant="picker" data-state="closed" role="menu" class="flex w-104 min-w-0 flex-col">
    <div class="ap-search-wrap">
      <span style="color:#8a8a98;font-size:13px;">⌕</span>
      <input id="agent-model-search" type="text" placeholder="搜索 Antigravity 模型..." />
      <button id="agent-model-refresh" type="button" class="ap-refresh-btn" aria-label="Refresh models">↻</button>
    </div>
    <div class="ap-model-list">
      <button type="button" class="ap-model-item" role="menuitem" data-model-name="Gemini 4 Neon" aria-selected="false"><span>Gemini 4 Neon</span></button>
      <button type="button" class="ap-model-item" role="menuitem" data-model-name="Gemini 4 Carbon" aria-selected="false"><span>Gemini 4 Carbon</span></button>
      <button type="button" class="ap-model-item" role="menuitem" data-model-name="Gemini 4 Hydrogen" aria-selected="true" data-selected="true">
        <span>Gemini 4 Hydrogen</span>
        <svg class="ap-check-svg lucide lucide-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
      </button>
      <button type="button" class="ap-model-item" role="menuitem" data-model-name="Orchestrator (Neon)" aria-selected="false"><span>Orchestrator (Neon)</span></button>
      <button type="button" class="ap-model-item" role="menuitem" data-model-name="Orchestrator (Carbon)" aria-selected="false"><span>Orchestrator (Carbon)</span></button>
      <button type="button" class="ap-model-item" role="menuitem" data-model-name="Claude Opus 5.5" aria-selected="false"><span>Claude Opus 5.5</span></button>
    </div>
    <div id="agent-effort-row" class="ap-effort-row">
      <span id="agent-effort-label" class="ap-native-label">High</span>
      <div id="agent-effort-slider" class="flex-1" role="slider" tabindex="0" aria-label="Reasoning effort" aria-orientation="horizontal" aria-valuemin="0" aria-valuemax="3" aria-valuenow="2" aria-valuetext="High" data-dragging="false">
        <span class="ap-native-yellow-track">
          <span class="ap-native-yellow-fill"></span>
          <span class="ap-native-dot" style="left:6%"></span>
          <span class="ap-native-dot" style="left:35%"></span>
          <span class="ap-native-dot" style="left:65%"></span>
          <span class="ap-native-dot" style="left:94%"></span>
          <span class="ap-native-thumb-wrap"><span data-effort-thumb=""></span></span>
        </span>
      </div>
    </div>
    <textarea id="agent-prompt-box" class="ap-prompt-box" placeholder="添加提示词（可选）：/ 选择技能，@ 选择文件"></textarea>
    <div class="ap-footer-grid">
      <button id="agent-launch-terminal-btn" type="button" class="ap-btn" data-slot="button" data-variant="outline">
        <span class="ap-btn-left"><span>▣</span><span>启动终端</span></span>
        <span class="ap-btn-kbd">⌘↵</span>
      </button>
      <button id="agent-launch-chat-btn" type="button" class="ap-btn" data-slot="button" data-variant="default" aria-label="启动聊天">
        <span class="ap-btn-left"><span>💬</span><span>启动聊天</span></span>
        <span class="ap-btn-kbd">↵</span>
      </button>
    </div>
  </div>

  <!-- Native Radix Context Popover Portal -->
  <div id="ctx-popover" data-slot="popover-content" data-state="closed">
    <div class="p-4">
      <div>上下文</div>
      <div role="progressbar" aria-valuenow="31" aria-valuemin="0" aria-valuemax="100">31%</div>
      <div>158k / 512k tokens</div>
    </div>
  </div>

  <!-- Native Radix Model & Effort Popover Portal (faithful real-Orca App-CZD--eR2.js cmdk + h-[38px] + display:contents + SKe structure) -->
  <div id="model-popover" data-slot="popover-content" data-state="closed">
    <div cmdk-root="">
      <div cmdk-input-wrapper="">
        <span style="color:#64748b;font-size:12px;">⌕</span>
        <input cmdk-input="" type="text" placeholder="搜索模型..." />
      </div>
      <div cmdk-list="">
        <div class="model-hdr">Antigravity</div>
        <div class="model-opt" cmdk-item="" role="option" data-model-name="Gemini 4 Neon" aria-selected="true">
          <span class="model-opt-left"><span>✦</span><span>Gemini 4 Neon</span><span class="model-opt-effort">High</span></span>
          <span>✓</span>
        </div>
        <div class="model-opt" cmdk-item="" role="option" data-model-name="Gemini 4 Hydrogen" aria-selected="false">
          <span class="model-opt-left"><span>✦</span><span>Gemini 4 Hydrogen</span><span class="model-opt-effort">XHigh</span></span>
          <span></span>
        </div>
        <div class="model-opt" cmdk-item="" role="option" data-model-name="Gemini 4 Carbon" aria-selected="false">
          <span class="model-opt-left"><span>✦</span><span>Gemini 4 Carbon</span><span class="model-opt-effort">Medium</span></span>
          <span></span>
        </div>
        <div class="model-hdr">Anthropic</div>
        <div class="model-opt" cmdk-item="" role="option" data-model-name="Claude Opus 5.5" aria-selected="false">
          <span class="model-opt-left"><span>✳</span><span>Claude Opus 5.5</span><span class="model-opt-effort">High</span></span>
          <span></span>
        </div>
        <div class="model-opt" cmdk-item="" role="option" data-model-name="Claude Sonnet 4.6" aria-selected="false">
          <span class="model-opt-left"><span>✳</span><span>Claude Sonnet 4.6</span><span class="model-opt-effort">Medium</span></span>
          <span></span>
        </div>
        <div class="model-hdr">OpenAI</div>
        <div class="model-opt" cmdk-item="" role="option" data-model-name="GPT-5.3 Codex" aria-selected="false">
          <span class="model-opt-left"><span>◎</span><span>GPT-5.3 Codex</span><span class="model-opt-effort">High</span></span>
          <span></span>
        </div>
      </div>
      <div id="effort-shell" class="effort-shell-native flex h-[38px] shrink-0 flex-col justify-center border-t border-border px-2.5">
        <div class="flex min-w-0 items-center">
          <div class="min-w-0 flex-1">
            <div id="effort-clip" class="effort-clip h-(--option-rows-height) shrink-0 overflow-clip">
              <div id="effort-resize-target">
                <div class="flex items-center gap-2.5">
                  <div data-option-id="effort" class="contents">
                    <div class="flex min-w-0 flex-1">
                      <div class="flex min-w-0 flex-1 items-center gap-2">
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
                  </div>
                  <div id="empty-chip-spacer" class="grid shrink-0"><div></div></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- Faithful Orca Settings → Appearance (外观) view container (dynamically mounts/unmounts section like React) -->
  <div id="orca-settings-overlay" data-open="false" aria-label="Orca Settings">
    <nav class="settings-nav">
      <div class="settings-nav-title">设置</div>
      <div class="settings-nav-item">通用</div>
      <div class="settings-nav-item is-active">外观</div>
      <div class="settings-nav-item">终端</div>
      <div class="settings-nav-item">插件</div>
    </nav>
    <div id="orca-settings-main" class="settings-main"></div>
  </div>

  <script>
    // Mock real Orca window.api.rateLimits IPC contract (fixed relative resets for clean verification)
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
            { label: 'Claude and GPT models · Five Hour', usedPercent: 22, windowMinutes: 300, resetsAt: new Date(now + 7200000).toISOString() },
            { label: 'Claude and GPT models · Weekly', usedPercent: 40, windowMinutes: 10080, resetsAt: new Date(now + 216000000).toISOString() },
          ],
          // Live Orca includes duplicate top-level session/weekly aliases alongside buckets
          session: { usedPercent: 15, windowMinutes: 300, resetsAt: new Date(now + 4200000).toISOString() },
          weekly: { usedPercent: 35, windowMinutes: 10080, resetsAt: new Date(now + 367200000).toISOString() },
        },
        antigravityAccounts: [{ email: 'active@example.com', usedPercent: 15 }],
        inactiveClaudeAccounts: [{ email: 'inactive@example.com', usedPercent: 0 }],
        inactiveCodexAccounts: [],
        cursor: {
          status: 'ok',
          monthly: { usedPercent: 100, windowMinutes: 43200 },
        },
        claude: {
          status: 'unavailable',
        },
      };
      var NATIVE_CLASSIC_ICON =
        'data:image/svg+xml;utf8,' +
        encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">' +
            '<rect width="96" height="96" rx="22" fill="#182032"/>' +
            '<circle cx="48" cy="48" r="24" fill="#60A5FA" opacity="0.9"/>' +
            '<circle cx="48" cy="48" r="11" fill="#0F172A"/>' +
          '</svg>'
        );
      window.__mockOrcaAppIcon = 'classic';
      window.__mockRemoveCustomCalls = 0;
      window.__mockReadCustomPreviewCalls = 0;
      window.__mockSettingsSetCalls = [];
      var settingsChangedListeners = [];
      function syncNativeAppIconDom() {
        var img = document.getElementById('native-app-icon-img');
        var rmBtn = document.getElementById('native-remove-icon-btn');
        if (img && window.__mockOrcaAppIcon !== 'custom') {
          img.setAttribute('src', NATIVE_CLASSIC_ICON);
        }
        if (rmBtn) {
          rmBtn.style.display = window.__mockOrcaAppIcon === 'custom' ? '' : 'none';
        }
      }
      function notifySettingsChanged() {
        syncNativeAppIconDom();
        var snap = { appIcon: window.__mockOrcaAppIcon };
        settingsChangedListeners.slice().forEach(function (fn) {
          try { fn(snap); } catch (e) {}
        });
      }
      window.api = {
        rateLimits: {
          get: function () { return Promise.resolve(payload); },
          onUpdate: function () { return function () {}; },
        },
        appIcon: {
          importCustom: function () {
            window.__mockImportCustomCalls = (window.__mockImportCustomCalls || 0) + 1;
            return Promise.resolve({ ok: true, path: '/tmp/mock-imported.png' });
          },
          removeCustom: function () {
            window.__mockRemoveCustomCalls = (window.__mockRemoveCustomCalls || 0) + 1;
            window.__mockCustomPngDataUrl = null;
            return Promise.resolve({ ok: true });
          },
          readCustomPreview: function () {
            window.__mockReadCustomPreviewCalls = (window.__mockReadCustomPreviewCalls || 0) + 1;
            return Promise.resolve({ ok: Boolean(window.__mockCustomPngDataUrl), dataUrl: window.__mockCustomPngDataUrl || null });
          },
        },
        settings: {
          get: function () {
            return Promise.resolve({ appIcon: window.__mockOrcaAppIcon });
          },
          set: function (patch) {
            window.__mockSettingsSetCalls = window.__mockSettingsSetCalls || [];
            window.__mockSettingsSetCalls.push(patch);
            if (patch && typeof patch.appIcon === 'string') {
              window.__mockOrcaAppIcon = patch.appIcon;
              notifySettingsChanged();
            }
            return Promise.resolve({ ok: true });
          },
          onChanged: function (cb) {
            if (typeof cb === 'function') settingsChangedListeners.push(cb);
            return function () {
              settingsChangedListeners = settingsChangedListeners.filter(function (fn) { return fn !== cb; });
            };
          },
        },
      };

      // Toggleable React-like Settings → Appearance mount/unmount helper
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
                  '<h2>外观</h2>' +
                  '<p>自定义深色界面风格、应用图标与终端视觉。</p>' +
                '</header>' +
                '<div class="flex flex-col gap-8">' +
                  '<div class="settings-group" data-settings-group-card="1" id="native-app-icon-card">' +
                    '<div class="settings-group-title">应用图标</div>' +
                    '<div class="flex flex-col items-center gap-3" id="native-app-icon-selector">' +
                      '<div class="flex items-center justify-center gap-2">' +
                        '<button type="button" id="native-prev-icon" class="native-icon-nav-btn" aria-label="上一个图标">‹</button>' +
                        '<img id="native-app-icon-img" alt="选中的应用图标" class="size-24 rounded-2xl object-contain" src="' + NATIVE_CLASSIC_ICON + '" />' +
                        '<button type="button" id="native-next-icon" class="native-icon-nav-btn" aria-label="下一个图标">›</button>' +
                      '</div>' +
                      '<div class="flex items-center gap-2">' +
                        '<button type="button" id="native-replace-icon-btn" class="native-icon-action-btn">替换自定义图标…</button>' +
                        '<button type="button" id="native-remove-icon-btn" class="native-icon-action-btn" style="display:none">移除自定义图标</button>' +
                      '</div>' +
                    '</div>' +
                  '</div>' +
                  '<div class="settings-group" data-settings-group-card="1">' +
                    '<div class="settings-group-title">界面</div>' +
                    '<div class="settings-row"><span>配色模式</span><span class="settings-pill">深色 (Dark)</span></div>' +
                    '<div class="settings-row"><span>窗口材质</span><span class="settings-pill">烟熏玻璃</span></div>' +
                  '</div>' +
                '</div>' +
              '</section>';
            var prevBtn = document.getElementById('native-prev-icon');
            var nextBtn = document.getElementById('native-next-icon');
            var rmBtn = document.getElementById('native-remove-icon-btn');
            if (prevBtn) {
              prevBtn.addEventListener('click', function () {
                window.__mockOrcaAppIcon = 'classic';
                notifySettingsChanged();
              });
            }
            if (nextBtn) {
              nextBtn.addEventListener('click', function () {
                window.__mockOrcaAppIcon = 'watercolor';
                notifySettingsChanged();
              });
            }
            if (rmBtn) {
              rmBtn.addEventListener('click', function () {
                window.__mockOrcaAppIcon = 'classic';
                window.__mockCustomPngDataUrl = null;
                notifySettingsChanged();
              });
            }
            syncNativeAppIconDom();
          }
        } else {
          overlay.setAttribute('data-open', 'false');
          main.innerHTML = '';
        }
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

      // Mirror Orca's native ResizeObserver driving --option-rows-height
      var effortClip = document.getElementById('effort-clip');
      var effortResizeTarget = document.getElementById('effort-resize-target');
      if (typeof ResizeObserver === 'function' && effortClip && effortResizeTarget) {
        new ResizeObserver(function () {
          var h = Math.round(effortResizeTarget.getBoundingClientRect().height);
          if (h > 0) effortClip.style.setProperty('--option-rows-height', h + 'px');
        }).observe(effortResizeTarget);
      }

      // Wire Usage Roster Dropdown toggle
      var usageTrigger = document.getElementById('usage-trigger-btn');
      var usageMenu = document.getElementById('usage-menu');
      usageTrigger.addEventListener('click', function () {
        var open = usageMenu.getAttribute('data-state') === 'open';
        usageMenu.setAttribute('data-state', open ? 'closed' : 'open');
        usageTrigger.setAttribute('data-state', open ? 'closed' : 'open');
        usageTrigger.setAttribute('aria-expanded', open ? 'false' : 'true');
        if (!open) {
          ctxPop.setAttribute('data-state', 'closed');
          ctxBtn.setAttribute('aria-expanded', 'false');
          modelPop.setAttribute('data-state', 'closed');
          modelBtn.setAttribute('aria-expanded', 'false');
        }
      });

      // Wire + New Tab Menu & Agent Launch Submenu toggle & interactions
      var tabCreateBtn = document.getElementById('tab-create-btn');
      var tabCreateMenu = document.getElementById('tab-create-menu');
      var agentSubmenu = document.getElementById('agent-launch-submenu');
      var agentSlider = document.getElementById('agent-effort-slider');

      window.__setAgentPickerOpen = function (open) {
        var st = open ? 'open' : 'closed';
        tabCreateMenu.setAttribute('data-state', st);
        agentSubmenu.setAttribute('data-state', st);
        tabCreateBtn.setAttribute('data-state', st);
        tabCreateBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (open) {
          ctxPop.setAttribute('data-state', 'closed');
          modelPop.setAttribute('data-state', 'closed');
          usageMenu.setAttribute('data-state', 'closed');
        }
      };

      tabCreateBtn.addEventListener('click', function () {
        var isOpen = tabCreateMenu.getAttribute('data-state') === 'open';
        window.__setAgentPickerOpen(!isOpen);
      });

      agentSlider.addEventListener('keydown', function (ev) {
        var cur = Number(agentSlider.getAttribute('aria-valuenow')) || 0;
        var next = cur;
        if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') next = Math.min(3, cur + 1);
        else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') next = Math.max(0, cur - 1);
        if (next !== cur) {
          ev.preventDefault();
          agentSlider.setAttribute('aria-valuenow', String(next));
          agentSlider.setAttribute('aria-valuetext', effLabels[next]);
          document.getElementById('agent-effort-label').textContent = effLabels[next];
        }
      });

      agentSubmenu.querySelectorAll('.ap-model-item').forEach(function (item) {
        item.addEventListener('click', function () {
          var existingChk = agentSubmenu.querySelector('.ap-check-svg');
          agentSubmenu.querySelectorAll('.ap-model-item').forEach(function (it) {
            it.setAttribute('aria-selected', 'false');
            it.removeAttribute('data-selected');
          });
          item.setAttribute('aria-selected', 'true');
          item.setAttribute('data-selected', 'true');
          if (existingChk) item.appendChild(existingChk);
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

    const smokeIconsDir = path.join(tmpDir, 'icons');
    const smokeThemesDir = path.join(tmpDir, 'themes');
    fs.mkdirSync(smokeThemesDir, { recursive: true });
    const smokeConfigPath = path.join(tmpDir, 'config.json');
    const smokeOrcaUserDir = path.join(tmpDir, 'orca-user-data');
    const smokeOrcaPortFile = path.join(smokeOrcaUserDir, 'DevToolsActivePort');
    const smokeResolvedThemes = resolveActiveTheme({ theme: 'obsidian' }, { rootDir: REPO_ROOT, themesDir: smokeThemesDir, iconsDir: smokeIconsDir });
    syncExportedThemeIcons({ catalogEntries: smokeResolvedThemes.catalogEntries, activeThemeId: 'obsidian', iconsDir: smokeIconsDir });

    // 0. Verify real-Orca opaque shell blockers exist BEFORE injection (without [data-window-material] / [data-theme-background])
    const preInjectBlockers = await monitorSession.evaluate(`(() => {
      const tgc = document.querySelector('.tab-group-canvas');
      const wsc = document.querySelector('[data-workspace-shell-content]');
      const wscBefore = wsc ? getComputedStyle(wsc, '::before') : null;
      const pane = document.querySelector('[data-terminal-chat-pane] .pane');
      const paneShell = document.querySelector('[data-terminal-chat-pane] .native-chat-pane-shell');
      return {
        hasPluginThemeAttr: document.documentElement.hasAttribute('data-plugin-app-theme'),
        hasWindowMaterial: document.documentElement.hasAttribute('data-window-material'),
        hasThemeBg: document.documentElement.hasAttribute('data-theme-background'),
        tabGroupCanvasBg: tgc ? getComputedStyle(tgc).backgroundColor : null,
        workspaceBeforeBg: wscBefore ? wscBefore.backgroundColor : null,
        paneBg: pane ? getComputedStyle(pane).backgroundColor : null,
        paneShellBg: paneShell ? getComputedStyle(paneShell).backgroundColor : null,
      };
    })()`);
    console.log('[smoke] Pre-inject Orca shell blocker check:', JSON.stringify(preInjectBlockers));
    assert.equal(preInjectBlockers.hasPluginThemeAttr, true);
    assert.equal(preInjectBlockers.hasWindowMaterial, false);
    assert.equal(preInjectBlockers.hasThemeBg, false);
    assert.equal(preInjectBlockers.tabGroupCanvasBg, 'rgb(13, 15, 20)', 'Unmodified .tab-group-canvas must reproduce opaque #0D0F14');
    assert.equal(preInjectBlockers.workspaceBeforeBg, 'rgb(11, 11, 14)', 'Unmodified [data-workspace-shell-content]::before must reproduce opaque #0B0B0E');

    // 1. Inject Orca Prism via real daemon/CDP pipeline (isolated from user's live config.json)
    const injectRes = await runInjectOnce({
      portFile,
      config: { ...DEFAULT_CONFIG, theme: 'obsidian' },
      themesDir: smokeThemesDir,
      iconsDir: smokeIconsDir,
    });
    assert.equal(injectRes.ok, true, `Inject failed: ${JSON.stringify(injectRes)}`);
    assert.equal(injectRes.targets.length, 1);
    console.log(`[smoke] Injected build ${injectRes.buildHash}`);
    await sleep(300);

    // 2. Verify ZERO fabricated TPS before any streaming turn, 5h quota progress bar, & unified native context button
    const preStream = await monitorSession.evaluate(`(() => {
      const ctxBtn = document.getElementById('ctx-btn');
      const quotaBtn = document.querySelector('#orca-prism-pulse-bar .orca-pb-quota');
      const qBar = quotaBtn?.querySelector('.orca-pb-qbar');
      const qFill = quotaBtn?.querySelector('.orca-pb-qfill');
      const qBarRect = qBar?.getBoundingClientRect?.();
      const qFillRect = qFill?.getBoundingClientRect?.();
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
        quotaHidden: quotaBtn?.hidden,
        quotaWindow: quotaBtn?.getAttribute('data-window'),
        quotaWarn: quotaBtn?.getAttribute('data-warn'),
        quotaLbl: quotaBtn?.querySelector('.orca-pb-qlbl')?.textContent || '',
        quotaPct: quotaBtn?.querySelector('.orca-pb-qpct')?.textContent || '',
        quotaTitle: quotaBtn?.title || '',
        qBarRect: qBarRect ? { width: Math.round(qBarRect.width), height: Math.round(qBarRect.height) } : null,
        qFillWidthStyle: qFill?.style?.width || '',
        qFillRectWidth: qFillRect ? Math.round(qFillRect.width) : 0,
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
    assert.equal(preStream.quotaHidden, false, 'Real mocked 5h quota capsule should be visible');
    assert.equal(preStream.quotaWindow, '5h', 'Composer footer must prefer 5h window over weekly');
    assert.equal(preStream.quotaLbl, '5h', 'Composer footer quota label must show 5h');
    assert.equal(preStream.quotaPct, '85%', 'Composer footer quota percentage must show live 5h 85% (not weekly 65%)');
    assert.equal(preStream.qFillWidthStyle, '85%', 'Progress fill inline width must match 85%');
    assert.ok(preStream.qBarRect && preStream.qBarRect.width >= 34 && preStream.qBarRect.height >= 4, `Expected non-zero .orca-pb-qbar rect, got ${JSON.stringify(preStream.qBarRect)}`);
    assert.ok(preStream.qFillRectWidth > 20, `Expected non-zero .orca-pb-qfill width, got ${preStream.qFillRectWidth}`);
    assert.ok(preStream.quotaTitle.includes('85%') && preStream.quotaTitle.includes('65%'), `Tooltip must show both 5h and weekly details: ${preStream.quotaTitle}`);
    assert.ok(preStream.modelEffortColor.length > 0, 'Composer effort badge should be tinted');

    // 2b. Verify clicking 5h quota capsule opens minimal dual horizontal Quota Water Vial Popover (#orca-prism-quota-vial-popover)
    await monitorSession.evaluate(`(() => {
      document.querySelector('#orca-prism-pulse-bar .orca-pb-quota')?.click();
    })()`);
    await sleep(380);

    const quotaVialReport = await monitorSession.evaluate(`(() => {
      const btn = document.querySelector('#orca-prism-pulse-bar .orca-pb-quota');
      const pop = document.getElementById('orca-prism-quota-vial-popover');
      const ctxPop = document.getElementById('ctx-popover');
      const tube5h = pop?.querySelector('[data-quota-tube="5h"]');
      const tubeWk = pop?.querySelector('[data-quota-tube="weekly"]');
      const cv5h = pop?.querySelector('canvas[data-qv-vial-canvas="5h"]');
      const cvWk = pop?.querySelector('canvas[data-qv-vial-canvas="weekly"]');
      const popRect = pop?.getBoundingClientRect?.();
      const btnRect = btn?.getBoundingClientRect?.();
      const rect5h = tube5h?.getBoundingClientRect?.();
      const rectWk = tubeWk?.getBoundingClientRect?.();
      const cv5hRect = cv5h?.getBoundingClientRect?.();
      const cvWkRect = cvWk?.getBoundingClientRect?.();
      const checkGl = (cv) => {
        if (!cv) return null;
        let glError = 0;
        const gl = cv.getContext('webgl2');
        if (gl) glError = gl.getError();
        return { w: cv.width, h: cv.height, glError };
      };
      return {
        exists: Boolean(pop),
        ctxPopState: ctxPop?.getAttribute('data-state'),
        btnOpenAttr: btn?.getAttribute('data-orca-pb-open'),
        btnExpanded: btn?.getAttribute('aria-expanded'),
        popRect: popRect ? { left: Math.round(popRect.left), top: Math.round(popRect.top), bottom: Math.round(popRect.bottom), width: Math.round(popRect.width), height: Math.round(popRect.height) } : null,
        btnRect: btnRect ? { left: Math.round(btnRect.left), top: Math.round(btnRect.top), bottom: Math.round(btnRect.bottom), width: Math.round(btnRect.width) } : null,
        tubeCount: pop?.querySelectorAll('[data-quota-tube]').length || 0,
        rect5h: rect5h ? { left: Math.round(rect5h.left), right: Math.round(rect5h.right), top: Math.round(rect5h.top), bottom: Math.round(rect5h.bottom), width: Math.round(rect5h.width) } : null,
        rectWk: rectWk ? { left: Math.round(rectWk.left), right: Math.round(rectWk.right), top: Math.round(rectWk.top), bottom: Math.round(rectWk.bottom), width: Math.round(rectWk.width) } : null,
        lbl5h: tube5h?.querySelector('.orca-qv-tube-lbl')?.textContent || '',
        pct5h: tube5h?.querySelector('.orca-qv-tube-pct')?.textContent || '',
        cd5h: tube5h?.querySelector('.orca-qv-tube-cd')?.textContent || '',
        lblWk: tubeWk?.querySelector('.orca-qv-tube-lbl')?.textContent || '',
        pctWk: tubeWk?.querySelector('.orca-qv-tube-pct')?.textContent || '',
        cdWk: tubeWk?.querySelector('.orca-qv-tube-cd')?.textContent || '',
        cv5h: checkGl(cv5h),
        cvWk: checkGl(cvWk),
        cv5hRect: cv5hRect ? { x: cv5hRect.left, y: cv5hRect.top, width: cv5hRect.width, height: cv5hRect.height } : null,
        cvWkRect: cvWkRect ? { x: cvWkRect.left, y: cvWkRect.top, width: cvWkRect.width, height: cvWkRect.height } : null,
        providerName: pop?.querySelector('.orca-qv-pname')?.textContent || '',
        paceText: pop?.querySelector('.orca-qv-pace')?.textContent || '',
        tabCount: pop?.querySelectorAll('.orca-qv-tab').length || 0,
        activeTabId: pop?.querySelector('.orca-qv-tab[aria-pressed="true"]')?.getAttribute('data-qgroup') || '',
        extraLegacyNodes: pop?.querySelectorAll('.orca-qv-card, .orca-qv-ptab, .orca-qv-wbtn, .orca-qv-refresh, .orca-qv-hero').length || 0,
        debugState: window.__orcaPrism?.state?.contextVial || null,
      };
    })()`);
    console.log('[smoke] Dual Quota water vial popover report:', JSON.stringify(quotaVialReport, null, 2));
    assert.equal(quotaVialReport.exists, true, '#orca-prism-quota-vial-popover must open on .orca-pb-quota click');
    assert.equal(quotaVialReport.ctxPopState, 'closed', 'Native context popover must remain closed when opening quota vial');
    assert.equal(quotaVialReport.btnOpenAttr, '1', 'Quota button must set data-orca-pb-open="1" while open');
    assert.equal(quotaVialReport.btnExpanded, 'true', 'Quota button must set aria-expanded="true" while open');
    assert.ok(quotaVialReport.popRect && quotaVialReport.popRect.width <= 310 && quotaVialReport.popRect.width >= 260, `Expected compact dual-vial width ~288, got ${JSON.stringify(quotaVialReport.popRect)}`);
    assert.ok(quotaVialReport.popRect.height >= 270 && quotaVialReport.popRect.height <= 360, `Expected dual-vial height ~280..350, got ${quotaVialReport.popRect.height}`);
    assert.ok(
      quotaVialReport.popRect.bottom <= quotaVialReport.btnRect.top + 2,
      `Quota popover bottom (${quotaVialReport.popRect.bottom}) must anchor cleanly above button top (${quotaVialReport.btnRect.top})`
    );
    assert.equal(quotaVialReport.tubeCount, 2, 'Must render exactly 2 side-by-side quota water vials');
    assert.ok(quotaVialReport.rect5h && quotaVialReport.rectWk, 'Both 5h and weekly tube rects must exist');
    assert.ok(quotaVialReport.rect5h.right <= quotaVialReport.rectWk.left + 2, '5h tube must be horizontally left of weekly tube');
    assert.ok(Math.abs(quotaVialReport.rect5h.top - quotaVialReport.rectWk.top) <= 2, '5h and weekly tubes must align vertically');
    assert.equal(quotaVialReport.providerName, 'Gemini');
    assert.equal(quotaVialReport.paceText, '充裕');
    assert.ok(quotaVialReport.tabCount >= 3, `Expected >=3 provider switcher tabs in quota popover, got ${quotaVialReport.tabCount}`);
    assert.equal(quotaVialReport.activeTabId, 'gemini');
    assert.equal(quotaVialReport.lbl5h, '5h窗口');
    assert.equal(quotaVialReport.pct5h, '85%');
    assert.ok(quotaVialReport.cd5h && quotaVialReport.cd5h !== '--');
    assert.equal(quotaVialReport.lblWk, '周额度');
    assert.equal(quotaVialReport.pctWk, '65%');
    assert.ok(quotaVialReport.cdWk && quotaVialReport.cdWk !== '--');
    assert.equal(quotaVialReport.extraLegacyNodes, 0, 'Quota popover must contain zero legacy card/refresh/hero elements');
    assert.ok(quotaVialReport.cv5h && quotaVialReport.cv5h.w > 0 && quotaVialReport.cv5h.h > 0, '5h vial canvas must mount');
    assert.equal(quotaVialReport.cv5h.glError, 0, '5h vial WebGL2 context must have zero GL errors');
    assert.ok(quotaVialReport.cvWk && quotaVialReport.cvWk.w > 0 && quotaVialReport.cvWk.h > 0, 'weekly vial canvas must mount');
    assert.equal(quotaVialReport.cvWk.glError, 0, 'weekly vial WebGL2 context must have zero GL errors');
    assert.equal(quotaVialReport.debugState?.quotaVialOpen, true);
    assert.equal(quotaVialReport.debugState?.quotaVialTubeCount, 2);
    assert.equal(quotaVialReport.debugState?.quotaVial5hMode, 'webgl2');
    assert.equal(quotaVialReport.debugState?.quotaVialWeeklyMode, 'webgl2');

    // Verify non-blank GPU-composited pixels on BOTH quota water vial canvases
    const q5hClipShot = await monitorSession.send('Page.captureScreenshot', {
      format: 'png',
      clip: { ...quotaVialReport.cv5hRect, scale: 1 },
    }, 8000);
    const qWkClipShot = await monitorSession.send('Page.captureScreenshot', {
      format: 'png',
      clip: { ...quotaVialReport.cvWkRect, scale: 1 },
    }, 8000);
    const q5hClipBuf = Buffer.from(q5hClipShot.data, 'base64');
    const qWkClipBuf = Buffer.from(qWkClipShot.data, 'base64');
    console.log(`[smoke] Clipped dual vial PNG sizes: 5h=${q5hClipBuf.length} bytes, weekly=${qWkClipBuf.length} bytes`);
    assert.ok(q5hClipBuf.length > 1400, `5h vial canvas should render rich non-blank graphics (got ${q5hClipBuf.length} bytes)`);
    assert.ok(qWkClipBuf.length > 1400, `Weekly vial canvas should render rich non-blank graphics (got ${qWkClipBuf.length} bytes)`);

    // Capture full screenshot of the opened Dual Horizontal Quota Water Vial Popover
    const quotaVialShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
    fs.writeFileSync(SCREENSHOT_QUOTA_VIAL, Buffer.from(quotaVialShot.data, 'base64'));
    fs.writeFileSync('/tmp/orca-quota-popover.png', Buffer.from(quotaVialShot.data, 'base64'));
    console.log(`[smoke] Saved dual quota vial screenshot to ${SCREENSHOT_QUOTA_VIAL} and /tmp/orca-quota-popover.png`);

    // Verify manual provider tab peek & automatic reset when composer model switches
    await monitorSession.evaluate(`(() => {
      document.querySelector('#orca-prism-quota-vial-popover .orca-qv-tab[data-qgroup="codex"]')?.click();
    })()`);
    await sleep(160);
    const peekCheck = await monitorSession.evaluate(`(() => ({
      pname: document.querySelector('#orca-prism-quota-vial-popover .orca-qv-pname')?.textContent || '',
      pct5h: document.querySelector('#orca-prism-quota-vial-popover [data-quota-tube="5h"] .orca-qv-tube-pct')?.textContent || '',
      pctWk: document.querySelector('#orca-prism-quota-vial-popover [data-quota-tube="weekly"] .orca-qv-tube-pct')?.textContent || '',
      pillPct: document.querySelector('#orca-prism-pulse-bar .orca-pb-qpct')?.textContent || '',
    }))()`);
    assert.equal(peekCheck.pname, 'Codex');
    assert.equal(peekCheck.pct5h, '--');
    assert.equal(peekCheck.pctWk, '4%');
    assert.equal(peekCheck.pillPct, '4%');

    // Switch composer model to Cursor -> manual peek resets & auto-syncs to Cursor
    await monitorSession.evaluate(`(() => {
      const span = document.getElementById('model-name-span');
      const btn = document.getElementById('model-btn');
      if (span) span.textContent = 'Composer 1';
      if (btn) btn.setAttribute('aria-label', 'Composer 1, Cursor');
    })()`);
    await sleep(160);
    const cursorSwitch = await monitorSession.evaluate(`(() => ({
      pname: document.querySelector('#orca-prism-quota-vial-popover .orca-qv-pname')?.textContent || '',
      pillProvider: document.querySelector('#orca-prism-pulse-bar .orca-pb-quota')?.getAttribute('data-provider') || '',
      pillPct: document.querySelector('#orca-prism-pulse-bar .orca-pb-qpct')?.textContent || '',
    }))()`);
    assert.equal(cursorSwitch.pname, 'Cursor');
    assert.equal(cursorSwitch.pillProvider, 'cursor');
    assert.equal(cursorSwitch.pillPct, '0%');

    // Switch composer model to GPT-6.3-Astra (Codex) -> auto-switches to Codex 4% weekly & captures auto-switch proof screenshot
    await monitorSession.evaluate(`(() => {
      const span = document.getElementById('model-name-span');
      const btn = document.getElementById('model-btn');
      if (span) span.textContent = 'GPT-6.3-Astra';
      if (btn) btn.setAttribute('aria-label', 'GPT-6.3-Astra High, Codex');
    })()`);
    await sleep(240);
    const codexSwitch = await monitorSession.evaluate(`(() => ({
      pname: document.querySelector('#orca-prism-quota-vial-popover .orca-qv-pname')?.textContent || '',
      pillProvider: document.querySelector('#orca-prism-pulse-bar .orca-pb-quota')?.getAttribute('data-provider') || '',
      pillLbl: document.querySelector('#orca-prism-pulse-bar .orca-pb-qlbl')?.textContent || '',
      pillPct: document.querySelector('#orca-prism-pulse-bar .orca-pb-qpct')?.textContent || '',
    }))()`);
    assert.equal(codexSwitch.pname, 'Codex');
    assert.equal(codexSwitch.pillProvider, 'codex');
    assert.equal(codexSwitch.pillLbl, '周');
    assert.equal(codexSwitch.pillPct, '4%');
    const autoSwitchShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
    fs.writeFileSync('/tmp/orca-quota-auto-switch.png', Buffer.from(autoSwitchShot.data, 'base64'));
    console.log('[smoke] Saved auto-switch screenshot to /tmp/orca-quota-auto-switch.png');

    // Switch composer model to unavailable native Claude Code -> honest '--' state, no Gemini fallback
    await monitorSession.evaluate(`(() => {
      const span = document.getElementById('model-name-span');
      const btn = document.getElementById('model-btn');
      if (span) span.textContent = 'Claude Opus 4.5';
      if (btn) btn.setAttribute('aria-label', 'Claude Opus 4.5, Claude Code');
    })()`);
    await sleep(160);
    const claudeUnavail = await monitorSession.evaluate(`(() => ({
      pname: document.querySelector('#orca-prism-quota-vial-popover .orca-qv-pname')?.textContent || '',
      pace: document.querySelector('#orca-prism-quota-vial-popover .orca-qv-pace')?.textContent || '',
      pillUnavail: document.querySelector('#orca-prism-pulse-bar .orca-pb-quota')?.getAttribute('data-unavailable') || '',
      pillPct: document.querySelector('#orca-prism-pulse-bar .orca-pb-qpct')?.textContent || '',
    }))()`);
    assert.equal(claudeUnavail.pname, 'Claude');
    assert.equal(claudeUnavail.pace, '未配置');
    assert.equal(claudeUnavail.pillUnavail, '1');
    assert.equal(claudeUnavail.pillPct, '--');

    // Restore Gemini 4 Neon before dismissing
    await monitorSession.evaluate(`(() => {
      const span = document.getElementById('model-name-span');
      const btn = document.getElementById('model-btn');
      if (span) span.textContent = 'Gemini 4 Neon';
      if (btn) btn.setAttribute('aria-label', 'Gemini 4 Neon High, Antigravity');
    })()`);
    await sleep(160);

    // Dismiss cleanly via Escape key
    await monitorSession.evaluate(`(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    })()`);
    await sleep(140);

    const afterQuotaEsc = await monitorSession.evaluate(`(() => ({
      exists: Boolean(document.getElementById('orca-prism-quota-vial-popover')),
      pbOpenCount: document.querySelectorAll('[data-orca-pb-open]').length,
      quotaVialOpen: window.__orcaPrism?.state?.contextVial?.quotaVialOpen,
    }))()`);
    assert.equal(afterQuotaEsc.exists, false, 'Escape must dismiss #orca-prism-quota-vial-popover');
    assert.equal(afterQuotaEsc.pbOpenCount, 0, 'Closing quota popover must clear data-orca-pb-open');
    assert.equal(afterQuotaEsc.quotaVialOpen, false);

    // 3. Simulate two real streaming turns to verify honest TPS, TTFT, curve samples, and turnHistory
    for (let turnIdx = 1; turnIdx <= 2; turnIdx++) {
      await monitorSession.evaluate(`(() => {
        const root = document.querySelector('[data-native-chat-root]');
        root.setAttribute('data-native-chat-working', 'true');
      })()`);
      await sleep(140);
      const chunks = turnIdx === 1 ? 3 : 5;
      for (let i = 0; i < chunks; i++) {
        await monitorSession.evaluate(`(() => {
          const reply = document.getElementById('reply-box');
          const repeat = ${turnIdx === 1 ? 1 : (i % 2 === 0 ? 2 : 1)};
          const seg = ' Real streaming delta chunk ${turnIdx}.${i + 1}: computing live token throughput, peak rate, oscilloscope samples, and TTFT without fabrication. ';
          reply.appendChild(document.createTextNode(seg.repeat(repeat)));
        })()`);
        await sleep(165);
      }
      await monitorSession.evaluate(`(() => {
        const root = document.querySelector('[data-native-chat-root]');
        root.setAttribute('data-native-chat-working', 'false');
      })()`);
      await sleep(180);
    }

    const postStream = await monitorSession.evaluate(`(() => ({
      tpsNum: document.querySelector('#orca-prism-pulse-bar .orca-pb-tps-num')?.textContent,
      tele: window.__orcaPrism?.state?.streamTelemetry || null,
    }))()`);
    console.log('[smoke] Post-stream telemetry:', JSON.stringify(postStream));
    assert.ok(Number(postStream.tpsNum) > 0, `Expected measured positive TPS, got: ${postStream.tpsNum}`);
    assert.ok(postStream.tele?.ttftSeconds > 0, `Expected positive TTFT, got: ${JSON.stringify(postStream.tele)}`);
    assert.ok(postStream.tele?.peakTps > 0, 'Expected positive peakTps');
    assert.ok(postStream.tele?.durationSeconds > 0, 'Expected positive durationSeconds');
    assert.ok(postStream.tele?.sampleCount >= 2, `Expected >= 2 retained curve samples, got ${postStream.tele?.sampleCount}`);
    assert.equal(postStream.tele?.turnHistoryCount, 2, 'Expected 2 completed turns in turnHistory');

    // 3b. Open Quota Vial first, then click .orca-pb-tok -> verify 3-way mutual exclusion & Token Speed Popover
    await monitorSession.evaluate(`(() => {
      document.querySelector('#orca-prism-pulse-bar .orca-pb-quota')?.click();
    })()`);
    await sleep(160);
    await monitorSession.evaluate(`(() => {
      document.querySelector('#orca-prism-pulse-bar .orca-pb-tok')?.click();
    })()`);
    await sleep(320);

    const tokReport = await monitorSession.evaluate(`(() => {
      const tokBtn = document.querySelector('#orca-prism-pulse-bar .orca-pb-tok');
      const quotaPop = document.getElementById('orca-prism-quota-vial-popover');
      const tokPop = document.getElementById('orca-prism-tok-popover');
      const cv = tokPop?.querySelector('.orca-tok-wave-canvas');
      const tokRect = tokPop?.getBoundingClientRect?.();
      const btnRect = tokBtn?.getBoundingClientRect?.();
      const cvRect = cv?.getBoundingClientRect?.();
      let paintedPixels = 0;
      if (cv && cv.width > 0 && cv.height > 0) {
        const ctx = cv.getContext('2d');
        const img = ctx.getImageData(0, 0, cv.width, cv.height).data;
        for (let i = 3; i < img.length; i += 4) {
          if (img[i] > 18) paintedPixels += 1;
        }
      }
      return {
        quotaPopClosed: !quotaPop,
        tokPopExists: Boolean(tokPop),
        tokBtnPart: tokBtn?.getAttribute('data-orca-pb-part'),
        tokBtnOpen: tokBtn?.getAttribute('data-orca-pb-open'),
        tokBtnExpanded: tokBtn?.getAttribute('aria-expanded'),
        tokRect: tokRect ? { left: Math.round(tokRect.left), top: Math.round(tokRect.top), bottom: Math.round(tokRect.bottom), width: Math.round(tokRect.width), height: Math.round(tokRect.height) } : null,
        btnRect: btnRect ? { left: Math.round(btnRect.left), top: Math.round(btnRect.top), bottom: Math.round(btnRect.bottom), width: Math.round(btnRect.width) } : null,
        cvW: cv?.width || 0,
        cvH: cv?.height || 0,
        cvRect: cvRect ? { x: cvRect.left, y: cvRect.top, width: cvRect.width, height: cvRect.height } : null,
        paintedPixels,
        heroVal: tokPop?.querySelector('.orca-tok-hero-val')?.textContent || '',
        tierText: tokPop?.querySelector('.orca-tok-tier')?.textContent || '',
        tierHidden: tokPop?.querySelector('.orca-tok-tier')?.hidden,
        ttftVal: tokPop?.querySelector('[data-metric="ttft"] .orca-tok-tile-val')?.textContent || '',
        peakVal: tokPop?.querySelector('[data-metric="peak"] .orca-tok-tile-val')?.textContent || '',
        tokensVal: tokPop?.querySelector('[data-metric="tokens"] .orca-tok-tile-val')?.textContent || '',
        durVal: tokPop?.querySelector('[data-metric="duration"] .orca-tok-tile-val')?.textContent || '',
        histRows: tokPop?.querySelectorAll('.orca-tok-hist-row').length || 0,
        debugState: window.__orcaPrism?.state?.contextVial || null,
      };
    })()`);
    console.log('[smoke] Token speed popover report:', JSON.stringify(tokReport, null, 2));
    assert.equal(tokReport.quotaPopClosed, true, 'Clicking .orca-pb-tok while quota vial is open must close quota vial (3-way exclusion)');
    assert.equal(tokReport.tokPopExists, true, '#orca-prism-tok-popover must open on .orca-pb-tok click');
    assert.equal(tokReport.tokBtnPart, 'tok');
    assert.equal(tokReport.tokBtnOpen, '1');
    assert.equal(tokReport.tokBtnExpanded, 'true');
    assert.ok(tokReport.tokRect && tokReport.tokRect.width >= 316 && tokReport.tokRect.width <= 348, `Expected tok popover width ~320..340, got ${JSON.stringify(tokReport.tokRect)}`);
    assert.ok(
      tokReport.tokRect.bottom <= tokReport.btnRect.top + 2,
      `Tok popover bottom (${tokReport.tokRect.bottom}) must anchor cleanly above .orca-pb-tok top (${tokReport.btnRect.top})`
    );
    assert.ok(tokReport.cvW > 0 && tokReport.cvH > 0, 'Oscilloscope canvas must have non-zero dimensions');
    assert.ok(tokReport.paintedPixels > 120, `Oscilloscope canvas must paint non-zero waveform pixels, got ${tokReport.paintedPixels}`);
    assert.ok(Number(tokReport.heroVal) > 0, `Hero readout must show positive tok/s, got ${tokReport.heroVal}`);
    assert.equal(tokReport.tierHidden, false, 'Speed tier chip must be visible when rate is measured');
    assert.ok(tokReport.tierText.length > 0);
    assert.notEqual(tokReport.ttftVal, '—');
    assert.notEqual(tokReport.peakVal, '—');
    assert.notEqual(tokReport.tokensVal, '—');
    assert.notEqual(tokReport.durVal, '—');
    assert.equal(tokReport.histRows, 2, 'Recent turns strip must display both completed turns');
    assert.equal(tokReport.debugState?.tokPopoverOpen, true);
    assert.equal(tokReport.debugState?.quotaVialOpen, false);

    // Save full screenshot of the opened Token Generation Speed Popover
    const tokShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
    fs.writeFileSync(SCREENSHOT_TOK_POPOVER, Buffer.from(tokShot.data, 'base64'));
    console.log(`[smoke] Saved token speed popover screenshot to ${SCREENSHOT_TOK_POPOVER}`);

    // Dismiss cleanly via Escape key
    await monitorSession.evaluate(`(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    })()`);
    await sleep(140);
    const afterTokEsc = await monitorSession.evaluate(`(() => ({
      exists: Boolean(document.getElementById('orca-prism-tok-popover')),
      pbOpenCount: document.querySelectorAll('[data-orca-pb-open]').length,
      tokPopoverOpen: window.__orcaPrism?.state?.contextVial?.tokPopoverOpen,
    }))()`);
    assert.equal(afterTokEsc.exists, false, 'Escape must dismiss #orca-prism-tok-popover');
    assert.equal(afterTokEsc.pbOpenCount, 0);
    assert.equal(afterTokEsc.tokPopoverOpen, false);

    // 4. Verify Backdrop Matrix Contrast, Hover Skimmer, Click Ripples, and Unoccluded Shell Layers
    const chatVoidLayout = await monitorSession.evaluate(`(() => {
      const reply = document.getElementById('reply-box')?.getBoundingClientRect();
      const comp = document.querySelector('.native-chat-composer-card')?.getBoundingClientRect();
      const inner = document.querySelector('.native-chat-inner-pane')?.getBoundingClientRect();
      const voidTop = Math.round((reply?.bottom || 380) + 12);
      const voidBottom = Math.round((comp?.top || 720) - 12);
      // Use center open void above composer so it is clear of both 2-actor right-aligned and 4-actor flank mascots
      const voidX = Math.round((inner?.left || 360) + (inner?.width || 700) * 0.50);
      const voidY = Math.round((voidTop + voidBottom) * 0.5);
      const boxW = 160;
      const boxH = Math.max(36, Math.min(64, voidBottom - voidTop - 8));
      const vw = window.innerWidth || 1440;
      const vh = window.innerHeight || 900;
      return {
        voidX,
        voidY,
        voidHeight: voidBottom - voidTop,
        frac: {
          x0: Math.max(0, (voidX - boxW / 2) / vw),
          y0: Math.max(0, (voidY - boxH / 2) / vh),
          x1: Math.min(1, (voidX + boxW / 2) / vw),
          y1: Math.min(1, (voidY + boxH / 2) / vh),
        },
      };
    })()`);
    assert.ok(chatVoidLayout.voidHeight >= 40, `Expected open chat void >= 40px, got ${chatVoidLayout.voidHeight}`);

    // Capture baseline open chat void BEFORE hover/click ripple
    const beforeRippleShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
    const beforeRipplePng = decodePngRgba(Buffer.from(beforeRippleShot.data, 'base64'));
    const obsidianGlyphContrast = measurePngLocalContrast(
      beforeRipplePng,
      chatVoidLayout.frac.x0,
      chatVoidLayout.frac.y0,
      chatVoidLayout.frac.x1,
      chatVoidLayout.frac.y1
    );
    console.log('[smoke] Obsidian WebGL2 ASCII matrix contrast in open chat void:', JSON.stringify(obsidianGlyphContrast));
    assert.ok(
      obsidianGlyphContrast.maxLocalStep >= 2.0 && obsidianGlyphContrast.contrastingEdges >= 6,
      `WebGL2 ASCII matrix glyphs must visibly shine through chat pane (got ${JSON.stringify(obsidianGlyphContrast)})`
    );

    // Sweep mouse across the chat void to excite WebGL2 pointerAura + waves.skimmer (no foreground click-ripple DOM element)
    await monitorSession.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: chatVoidLayout.voidX - 90,
      y: chatVoidLayout.voidY,
      button: 'none',
    });
    await sleep(25);
    await monitorSession.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: chatVoidLayout.voidX,
      y: chatVoidLayout.voidY,
      button: 'none',
    });
    await sleep(60);
    const afterHoverShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
    const afterHoverPng = decodePngRgba(Buffer.from(afterHoverShot.data, 'base64'));
    const obsidianHoverDiff = diffPngRegion(
      beforeRipplePng,
      afterHoverPng,
      chatVoidLayout.frac.x0,
      chatVoidLayout.frac.y0,
      chatVoidLayout.frac.x1,
      chatVoidLayout.frac.y1
    );
    console.log('[smoke] Obsidian hover WebGL2 backdrop delta:', JSON.stringify(obsidianHoverDiff));
    assert.ok(
      obsidianHoverDiff.changedPixels >= 10 && obsidianHoverDiff.maxChannelDiff >= 3,
      `Pointer hover must visibly modulate WebGL2 backdrop through chat pane (got ${JSON.stringify(obsidianHoverDiff)})`
    );

    // Click inside the open chat void to verify foreground optical ripple + WebGL2 wave shockwave
    await monitorSession.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x: chatVoidLayout.voidX,
      y: chatVoidLayout.voidY,
      button: 'left',
      clickCount: 1,
    });
    await monitorSession.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x: chatVoidLayout.voidX,
      y: chatVoidLayout.voidY,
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
    const previewBuf = Buffer.from(previewShot.data, 'base64');
    fs.writeFileSync(SCREENSHOT_PREVIEW, previewBuf);
    console.log(`[smoke] Saved preview screenshot to ${SCREENSHOT_PREVIEW}`);

    const obsidianPng = decodePngRgba(previewBuf);
    const obsidianClickDiff = diffPngRegion(
      beforeRipplePng,
      obsidianPng,
      chatVoidLayout.frac.x0,
      chatVoidLayout.frac.y0,
      chatVoidLayout.frac.x1,
      chatVoidLayout.frac.y1
    );
    console.log('[smoke] Obsidian click ripple pixel delta:', JSON.stringify(obsidianClickDiff));
    assert.ok(
      obsidianClickDiff.changedPixels >= 20 && obsidianClickDiff.maxChannelDiff >= 6,
      `Pointer click ripple must visibly change chat viewport pixels (got ${JSON.stringify(obsidianClickDiff)})`
    );

    // 4b. Verify real-Orca opaque blockers are transparent and ZERO elements covering chat void above #orca-prism-backdrop are opaque
    const obsidianBackdropReport = await monitorSession.evaluate(`((voidX, voidY) => {
      const selBg = (sel, pseudo) => {
        const el = document.querySelector(sel);
        return el ? getComputedStyle(el, pseudo).backgroundColor : null;
      };
      const root = document.querySelector('[data-native-chat-root]');
      const beforeCs = root ? getComputedStyle(root, '::before') : null;
      const wsc = document.querySelector('[data-workspace-shell-content]');
      const wscBefore = wsc ? getComputedStyle(wsc, '::before') : null;
      const stack = document.elementsFromPoint(voidX, voidY)
        .filter((el) => el !== document.documentElement && el !== document.body && el.id !== 'orca-prism-backdrop' && el.id !== 'orca-prism-click-ripples' && !el.closest('#orca-prism-click-ripples'))
        .map((el) => {
          const cs = getComputedStyle(el);
          return {
            tag: el.tagName.toLowerCase(),
            id: el.id || null,
            cls: typeof el.className === 'string' ? el.className : null,
            bgColor: cs.backgroundColor,
            bgImage: cs.backgroundImage,
          };
        });
      const opaqueInStack = stack.filter((s) => s.bgColor !== 'rgba(0, 0, 0, 0)' && s.bgColor !== 'transparent');
      return {
        pageColBg: selBg('[data-app-page-column]'),
        shellCardBg: selBg('.app-shell-frame[data-shell-card]'),
        workspaceContentBg: selBg('[data-workspace-shell-content]'),
        workspaceBeforeBg: wscBefore ? wscBefore.backgroundColor : null,
        workspaceBeforeBgImg: wscBefore ? wscBefore.backgroundImage : null,
        tabBodyBg: selBg('[data-tab-group-body-id]'),
        tabGroupCanvasBg: selBg('.tab-group-canvas'),
        surfaceIdBg: selBg('[data-workspace-surface-id]'),
        retainedHostBg: selBg('[data-retained-pane-host]'),
        paneCardBg: selBg('[data-pane-card]'),
        workbenchBg: selBg('[data-terminal-workbench-container]'),
        chatPaneWrapperBg: selBg('[data-terminal-chat-pane]'),
        paneBg: selBg('[data-terminal-chat-pane] .pane'),
        paneShellBg: selBg('[data-terminal-chat-pane] .native-chat-pane-shell'),
        rootBg: selBg('[data-native-chat-root]'),
        paneBgClass: selBg('[data-native-chat-root] .bg-chat-pane'),
        fieldBg: selBg('[data-composer-field]'),
        userBubbleBg: selBg('[data-native-chat-root] .bg-chat-user-surface'),
        beforeBgImage: beforeCs ? beforeCs.backgroundImage : null,
        beforePointerEvents: beforeCs ? beforeCs.pointerEvents : null,
        stackCount: stack.length,
        opaqueInStack,
      };
    })(${chatVoidLayout.voidX}, ${chatVoidLayout.voidY})`);
    console.log('[smoke] Obsidian chat backdrop transparency & gradient report:', JSON.stringify(obsidianBackdropReport, null, 2));
    assert.equal(obsidianBackdropReport.pageColBg, 'rgba(0, 0, 0, 0)', '[data-app-page-column] must be transparent');
    assert.equal(obsidianBackdropReport.shellCardBg, 'rgba(0, 0, 0, 0)', '.app-shell-frame[data-shell-card] must be transparent');
    assert.equal(obsidianBackdropReport.workspaceContentBg, 'rgba(0, 0, 0, 0)', '[data-workspace-shell-content] must be transparent');
    assert.equal(obsidianBackdropReport.workspaceBeforeBg, 'rgba(0, 0, 0, 0)', '[data-workspace-shell-content]::before must be transparent');
    assert.equal(obsidianBackdropReport.workspaceBeforeBgImg, 'none', '[data-workspace-shell-content]::before must have no background-image');
    assert.equal(obsidianBackdropReport.tabBodyBg, 'rgba(0, 0, 0, 0)', '[data-tab-group-body-id] must be transparent');
    assert.equal(obsidianBackdropReport.tabGroupCanvasBg, 'rgba(0, 0, 0, 0)', '.tab-group-canvas must be transparent');
    assert.equal(obsidianBackdropReport.surfaceIdBg, 'rgba(0, 0, 0, 0)', '[data-workspace-surface-id] must be transparent');
    assert.equal(obsidianBackdropReport.retainedHostBg, 'rgba(0, 0, 0, 0)', '[data-retained-pane-host] must be transparent');
    assert.equal(obsidianBackdropReport.paneCardBg, 'rgba(0, 0, 0, 0)', '[data-pane-card] must be transparent');
    assert.equal(obsidianBackdropReport.workbenchBg, 'rgba(0, 0, 0, 0)', '[data-terminal-workbench-container] must be transparent');
    assert.equal(obsidianBackdropReport.chatPaneWrapperBg, 'rgba(0, 0, 0, 0)', '[data-terminal-chat-pane] must be transparent');
    assert.equal(obsidianBackdropReport.paneBg, 'rgba(0, 0, 0, 0)', '[data-terminal-chat-pane] .pane must be transparent');
    assert.equal(obsidianBackdropReport.paneShellBg, 'rgba(0, 0, 0, 0)', '.native-chat-pane-shell must be transparent');
    assert.equal(obsidianBackdropReport.rootBg, 'rgba(0, 0, 0, 0)', '[data-native-chat-root] must be transparent');
    assert.equal(obsidianBackdropReport.paneBgClass, 'rgba(0, 0, 0, 0)', '.bg-chat-pane must be transparent');
    assert.equal(obsidianBackdropReport.fieldBg, 'rgba(0, 0, 0, 0)', '[data-composer-field] must be transparent');
    assert.ok(obsidianBackdropReport.stackCount >= 10, 'elementsFromPoint must inspect full shell ancestor chain');
    assert.deepEqual(obsidianBackdropReport.opaqueInStack, [], 'NO element covering chat void above #orca-prism-backdrop may be opaque');
    assert.ok(
      obsidianBackdropReport.beforeBgImage && obsidianBackdropReport.beforeBgImage.includes('radial-gradient') && obsidianBackdropReport.beforeBgImage.includes('linear-gradient'),
      `[data-native-chat-root]::before must have bottom-up radial+linear gradient, got ${obsidianBackdropReport.beforeBgImage}`
    );
    assert.equal(obsidianBackdropReport.beforePointerEvents, 'none');

    const obsidianChatStyles = await monitorSession.evaluate(`(() => {
      const htmlCs = getComputedStyle(document.documentElement);
      const userBubble = document.querySelector('[data-native-chat-message-author="user"] > div.bg-chat-user-surface');
      const card = document.querySelector('.group\\\\/chat-card');
      const codeBlk = document.querySelector('[data-native-chat-code-block]');
      const mdH3 = document.querySelector('.native-chat-markdown h3');
      const mdStrong = document.querySelector('.native-chat-markdown strong');
      const mdCode = document.querySelector('.native-chat-markdown :not(pre) > code');
      const mdLink = document.querySelector('.native-chat-markdown a');
      const mdQuote = document.querySelector('.native-chat-markdown blockquote');
      return {
        boldVar: htmlCs.getPropertyValue('--chat-bold-foreground').trim(),
        linkVar: htmlCs.getPropertyValue('--chat-link').trim(),
        linkHoverVar: htmlCs.getPropertyValue('--orca-chat-link-hover').trim(),
        inlineCodeFgVar: htmlCs.getPropertyValue('--orca-chat-inline-code-fg').trim(),
        inlineCodeFgVar: htmlCs.getPropertyValue('--chat-inline-code-foreground').trim(),
        userBubbleBg: userBubble ? getComputedStyle(userBubble).backgroundColor : '',
        cardBg: card ? getComputedStyle(card).backgroundColor : '',
        cardBorder: card ? getComputedStyle(card).borderColor : '',
        codeBg: codeBlk ? getComputedStyle(codeBlk).backgroundColor : '',
        h3Color: mdH3 ? getComputedStyle(mdH3).color : '',
        strongColor: mdStrong ? getComputedStyle(mdStrong).color : '',
        inlineCodeBg: mdCode ? getComputedStyle(mdCode).backgroundColor : '',
        linkColor: mdLink ? getComputedStyle(mdLink).color : '',
        quoteBorder: mdQuote ? getComputedStyle(mdQuote).borderLeftColor : '',
      };
    })()`);
    console.log('[smoke] Obsidian chat transcript styling:', JSON.stringify(obsidianChatStyles));
    assert.ok(obsidianChatStyles.boldVar.length > 0, '--chat-bold-foreground must be populated');
    assert.ok(obsidianChatStyles.inlineCodeFgVar.length > 0, '--chat-inline-code-foreground must be populated');
    assert.notEqual(obsidianChatStyles.cardBg, 'rgba(0, 0, 0, 0)', '.group/chat-card must NOT remain transparent');
    assert.notEqual(obsidianChatStyles.linkColor, 'rgb(68, 147, 248)', 'Markdown link must override native #4493f8 blue');

    // Sample dark upper margin of chat pane (top-right inside chat column, clear of headings) vs bottom glow band behind/above composer (pre-ripple)
    const obsidianTopSample = samplePngRegionRgb(beforeRipplePng, 0.62, 0.08, 0.76, 0.14);
    const obsidianBottomSample = samplePngRegionRgb(beforeRipplePng, 0.24, 0.66, 0.76, 0.78);
    console.log('[smoke] Obsidian PNG gradient sampling:', JSON.stringify({ top: obsidianTopSample, bottom: obsidianBottomSample }));
    assert.ok(
      obsidianBottomSample.b > obsidianBottomSample.r + 4,
      `Obsidian bottom composer glow must have cool cobalt-blue hue (B > R), got R=${obsidianBottomSample.r.toFixed(1)} B=${obsidianBottomSample.b.toFixed(1)}`
    );
    assert.ok(
      obsidianBottomSample.b > obsidianTopSample.b + 4 && obsidianBottomSample.luma > obsidianTopSample.luma + 1.5,
      `Obsidian bottom glow must be brighter/richer than dark top (bottom luma=${obsidianBottomSample.luma.toFixed(2)} B=${obsidianBottomSample.b.toFixed(2)} vs top luma=${obsidianTopSample.luma.toFixed(2)} B=${obsidianTopSample.b.toFixed(2)})`
    );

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
        quotaVisible: Boolean(pop?.querySelector('.orca-pv-qt')),
        quotaTabs: pop?.querySelectorAll('.orca-pv-qtab').length || 0,
        quotaRows: pop?.querySelectorAll('.orca-pv-qrow').length || 0,
        popText: pop?.textContent || '',
        railHeight: Math.round(pop?.querySelector('.orca-pv-rail')?.getBoundingClientRect?.().height || 0),
        mainHeight: Math.round(pop?.querySelector('.orca-pv-main')?.getBoundingClientRect?.().height || 0),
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
    assert.equal(vialReport.quotaVisible, false, 'Context Window popover must NOT render .orca-pv-qt quota section');
    assert.equal(vialReport.quotaTabs, 0, 'Context Window popover must have ZERO quota tabs');
    assert.equal(vialReport.quotaRows, 0, 'Context Window popover must have ZERO quota rows');
    assert.equal(/5h\s*配额|周配额|5h窗口|周额度|5h Quota|5h Win/.test(vialReport.popText), false, `Context Window popover must omit all quota text, got: ${vialReport.popText}`);
    assert.ok(vialReport.popText.includes('当前模型') && vialReport.popText.includes('剩余容量') && vialReport.popText.includes('吞吐速率'), 'Context Window popover must display pure context details');
    assert.ok(Math.abs(vialReport.railHeight - vialReport.mainHeight) <= 32, `Left rail (${vialReport.railHeight}px) and right column (${vialReport.mainHeight}px) must stay balanced without void`);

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
    fs.writeFileSync('/tmp/orca-context-popover-clean.png', Buffer.from(vialShot.data, 'base64'));
    console.log(`[smoke] Saved vial screenshot to ${SCREENSHOT_VIAL} and /tmp/orca-context-popover-clean.png`);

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
      const skeGrid = document.getElementById('ske-grid-label');
      const root = row?.querySelector('.ces-root');
      const valEl = row?.querySelector('.ces-ag-effort-value');
      const titleEl = row?.querySelector('.ces-ag-effort-title');
      const sliderRect = slider?.getBoundingClientRect?.();
      const skeRect = skeGrid?.getBoundingClientRect?.();
      return {
        modelPopAttr: pop?.getAttribute('data-orca-prism-model-popover'),
        effortShellAttr: shell?.getAttribute('data-orca-prism-effort-shell'),
        effortShellHeight: Math.round(shell?.getBoundingClientRect?.().height || 0),
        spacerHidden: document.getElementById('empty-chip-spacer')?.getAttribute('data-orca-prism-native-hidden'),
        skeGridHidden: skeGrid?.getAttribute('data-orca-prism-native-hidden'),
        skeGridDisplay: skeGrid ? getComputedStyle(skeGrid).display : '',
        skeGridWidth: Math.round(skeRect?.width || 0),
        effortRowHasContentsClass: Boolean(row?.classList?.contains('contents')),
        effortRowDisplay: row ? getComputedStyle(row).display : '',
        sliderWidth: Math.round(sliderRect?.width || 0),
        sliderHeight: Math.round(sliderRect?.height || 0),
        effortEnhanced: row?.getAttribute('data-orca-prism-effort-enhanced'),
        debugState: window.__orcaPrism?.state?.effortSlider || null,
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
    assert.equal(effortReport.debugState?.popoverEnhanced, true, 'effortSlider debugState.popoverEnhanced must be true');
    assert.equal(effortReport.debugState?.sliderMounted, true, 'effortSlider debugState.sliderMounted must be true');
    assert.equal(effortReport.effortRowHasContentsClass, true, 'Fixture must test real Orca class="contents"');
    assert.equal(effortReport.effortRowDisplay, 'flex', 'Enhanced effortRow must override display: contents to flex');
    assert.equal(effortReport.effortShellAttr, '1', 'h-[38px] switcher wrapper must get effort-shell attribute');
    assert.ok(effortReport.effortShellHeight >= 68, `Effort shell must expand cleanly beyond 38px, got ${effortReport.effortShellHeight}`);
    assert.equal(effortReport.spacerHidden, '1', 'Empty .grid.shrink-0 chip spacer must be hidden');
    assert.equal(effortReport.skeGridHidden, '1', 'Native SKe span.relative.grid wrapper must be hidden');
    assert.equal(effortReport.skeGridDisplay, 'none', 'Native SKe span.relative.grid computed display must be none');
    assert.equal(effortReport.skeGridWidth, 0, 'Hidden native SKe sizer must reserve 0px width');
    assert.ok(effortReport.sliderWidth >= 240, `Capsule slider must span full width, got ${effortReport.sliderWidth}`);
    assert.ok(effortReport.sliderHeight >= 28, `Capsule slider height must be >= 28px, got ${effortReport.sliderHeight}`);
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

    // Close model popover before inspecting Usage Component
    await monitorSession.evaluate(`(() => {
      document.getElementById('model-btn')?.click();
    })()`);
    await sleep(160);

    // 6b. Verify Phase 3 Usage Component (Status Bar Pills + Opened Roster Dropdown + Docked Starfield HUD)
    const usageStripReport = await monitorSession.evaluate(`(() => {
      const bar = document.querySelector('[data-orca-status-bar]');
      const trigger = document.querySelector('[data-usage-trigger]');
      const visibleChips = Array.from(trigger?.querySelectorAll('[data-orca-prism-usage-chip="1"]') || []);
      const chipMetrics = visibleChips.map((c) => {
        const r = c.getBoundingClientRect();
        return {
          provider: c.getAttribute('data-orca-prism-provider'),
          warn: c.getAttribute('data-orca-prism-usage-warn'),
          width: Math.round(r.width),
          height: Math.round(r.height),
        };
      });
      const moreChip = trigger?.querySelector('[data-orca-prism-usage-more="1"]');
      return {
        statusBarHeight: Math.round(bar?.getBoundingClientRect?.().height || 0),
        unitStyled: Boolean(trigger?.querySelector('[data-orca-prism-usage-unit="1"]')),
        refreshStyled: Boolean(document.querySelector('[data-usage-refresh][data-orca-prism-usage-refresh="1"]')),
        usageStyledChips: visibleChips.length,
        chipMetrics,
        collapsedMoreVisible: Boolean(moreChip && moreChip.getBoundingClientRect().width > 0),
      };
    })()`);
    console.log('[smoke] Usage status bar report:', JSON.stringify(usageStripReport, null, 2));
    assert.ok(usageStripReport.statusBarHeight >= 26, `Status bar should give breathing height >= 26px, got ${usageStripReport.statusBarHeight}`);
    assert.equal(usageStripReport.unitStyled, true, 'Usage unit pill must be stamped');
    assert.equal(usageStripReport.refreshStyled, true, 'Usage refresh button must be stamped');
    assert.ok(usageStripReport.usageStyledChips >= 3, `Expected >= 3 styled status bar chips, got ${usageStripReport.usageStyledChips}`);
    assert.equal(usageStripReport.collapsedMoreVisible, false, 'Desktop 1440px status bar must not falsely collapse into +N');
    for (const cm of usageStripReport.chipMetrics) {
      assert.ok(cm.height >= 16 && cm.height <= 24, `Chip ${cm.provider} height ${cm.height}px must stay between 16px and 24px`);
    }

    // Save overall screenshot showing bottom status bar frosted usage pills
    const usageBarShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
    fs.writeFileSync(SCREENSHOT_USAGE, Buffer.from(usageBarShot.data, 'base64'));
    console.log(`[smoke] Saved usage status bar screenshot to ${SCREENSHOT_USAGE}`);

    // Open Usage Roster Dropdown via native trigger click
    await monitorSession.evaluate(`(() => {
      document.getElementById('usage-trigger-btn')?.click();
    })()`);
    await sleep(320);

    const usageMenuReport = await monitorSession.evaluate(`(() => {
      const menu = document.getElementById('usage-menu');
      const hud = document.getElementById('orca-prism-usage-hud');
      const canvas = document.getElementById('orca-prism-usage-hud-canvas');
      const menuRect = menu?.getBoundingClientRect?.();
      const hudRect = hud?.getBoundingClientRect?.();
      const cards = Array.from(menu?.querySelectorAll('[data-orca-prism-usage-card="1"]') || []).map((c) => {
        const modeEl = c.querySelector('[data-usage-mode]');
        const iconBox = c.querySelector('.size-5.rounded-md');
        const titleBox = c.querySelector('.ur-card-title');
        return {
          id: c.id,
          provider: c.getAttribute('data-orca-prism-provider'),
          pace: modeEl?.getAttribute('data-orca-prism-pace') || null,
          paceLabel: modeEl?.getAttribute('data-orca-prism-pace-label') || null,
          iconBoxStamped: Boolean(iconBox?.hasAttribute('data-orca-prism-usage-card-title') || iconBox?.hasAttribute('data-orca-prism-pace')),
          titleBoxStamped: titleBox?.getAttribute('data-orca-prism-usage-card-title') === '1',
          titleBoxPace: titleBox?.getAttribute('data-orca-prism-pace') || null,
          textPreserved: Boolean((c.textContent || '').trim().length > 0),
        };
      });
      return {
        menuStamped: menu?.getAttribute('data-orca-prism-usage-menu'),
        tabsStamped: Boolean(menu?.querySelector('[data-orca-prism-usage-tabs="1"]')),
        toggleStamped: Boolean(menu?.querySelector('[data-orca-prism-usage-toggle="1"]')),
        footerItems: menu?.querySelectorAll('[data-orca-prism-usage-footer-item="1"]').length || 0,
        barsStamped: menu?.querySelectorAll('[data-orca-prism-usage-bar="1"]').length || 0,
        cards,
        hudExists: Boolean(hud),
        hudVisible: hud?.getAttribute('data-visible'),
        hudPointerEvents: hud ? getComputedStyle(hud).pointerEvents : null,
        hudStatus: hud?.getAttribute('data-status'),
        hudCriticalText: hud?.querySelector('.orca-uh-critical')?.textContent || '',
        hudPillCount: hud?.querySelectorAll('.orca-uh-pill').length || 0,
        menuRect: menuRect ? { top: Math.round(menuRect.top), bottom: Math.round(menuRect.bottom), width: Math.round(menuRect.width) } : null,
        hudRect: hudRect ? { left: Math.round(hudRect.left), top: Math.round(hudRect.top), bottom: Math.round(hudRect.bottom), width: Math.round(hudRect.width), height: Math.round(hudRect.height) } : null,
        canvasW: canvas?.width || 0,
        canvasH: canvas?.height || 0,
        usageState: window.__orcaPrism?.state?.usagePanel || null,
      };
    })()`);
    console.log('[smoke] Usage roster menu & HUD report:', JSON.stringify(usageMenuReport, null, 2));
    assert.equal(usageMenuReport.menuStamped, '1', 'Usage Roster dropdown must be stamped');
    assert.equal(usageMenuReport.tabsStamped, true, 'Detailed/Compact tabs must be stamped');
    assert.equal(usageMenuReport.toggleStamped, true, 'Display toggle must be stamped');
    assert.ok(usageMenuReport.footerItems >= 2, 'Footer action items must be stamped');
    assert.ok(usageMenuReport.barsStamped >= 3, 'Usage bars inside menu must be stamped');

    const codexCard = usageMenuReport.cards.find((c) => c.id === 'usage-row-codex');
    const agCard = usageMenuReport.cards.find((c) => c.id === 'usage-row-antigravity');
    const claudeCard = usageMenuReport.cards.find((c) => c.id === 'usage-row-claude');
    assert.equal(codexCard?.pace, 'exhaust', 'Codex 96% weekly used must forecast exhaust');
    assert.equal(agCard?.pace, 'ok', 'Antigravity dual-pool healthy quota must forecast ok');
    assert.equal(claudeCard?.pace, null, 'Unavailable Sign-in Claude row must NOT get fabricated pace badge');
    assert.ok(usageMenuReport.cards.every((c) => !c.iconBoxStamped), '20x20 square icon box must NEVER be stamped as title/pace target');
    assert.equal(codexCard?.titleBoxStamped, true, 'Codex title wrapper must receive card-title stamp');
    assert.equal(codexCard?.titleBoxPace, 'exhaust', 'Codex title wrapper must receive pace pill');
    assert.equal(agCard?.titleBoxStamped, true, 'Antigravity title wrapper must receive card-title stamp');
    assert.equal(agCard?.titleBoxPace, 'ok', 'Antigravity title wrapper must receive pace pill');
    assert.ok(usageMenuReport.cards.every((c) => c.textPreserved), 'Original React text content must remain intact');

    assert.equal(usageMenuReport.hudExists, true, 'Docked Starfield HUD must mount');
    assert.equal(usageMenuReport.hudVisible, '1', 'Docked Starfield HUD must be visible while menu is open');
    assert.equal(usageMenuReport.hudPointerEvents, 'none', 'Starfield HUD must use pointer-events: none to avoid Radix DismissableLayer conflicts');
    assert.equal(usageMenuReport.hudPillCount, 3, 'HUD must show exactly 3 active providers (skipping array metadata)');
    assert.ok(usageMenuReport.hudRect && usageMenuReport.menuRect, 'HUD and Menu rects must exist');
    assert.ok(
      usageMenuReport.hudRect.bottom <= usageMenuReport.menuRect.top + 2,
      `HUD bottom (${usageMenuReport.hudRect.bottom}) must dock cleanly above menu top (${usageMenuReport.menuRect.top})`
    );
    assert.ok(usageMenuReport.canvasW > 0 && usageMenuReport.canvasH > 0, 'HUD starfield canvas must be sized');

    // Verify non-blank starfield HUD canvas pixels via clipped CDP capture
    const hudClipShot = await monitorSession.send('Page.captureScreenshot', {
      format: 'png',
      clip: {
        x: usageMenuReport.hudRect.left,
        y: usageMenuReport.hudRect.top,
        width: usageMenuReport.hudRect.width,
        height: usageMenuReport.hudRect.height,
        scale: 1,
      },
    }, 8000);
    const hudClipBuf = Buffer.from(hudClipShot.data, 'base64');
    console.log(`[smoke] Clipped starfield HUD PNG size: ${hudClipBuf.length} bytes`);
    assert.ok(hudClipBuf.length > 1200, `HUD canvas must render rich non-blank graphics (got ${hudClipBuf.length} bytes)`);

    // Save screenshot showing opened Usage Roster Dropdown + Starfield HUD
    const usageMenuShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
    fs.writeFileSync(SCREENSHOT_USAGE_MENU, Buffer.from(usageMenuShot.data, 'base64'));
    console.log(`[smoke] Saved usage menu + HUD screenshot to ${SCREENSHOT_USAGE_MENU}`);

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
    const statusRes = await runStatusOnce({ portFile, configPath: smokeConfigPath });
    assert.equal(statusRes.cdpConnected, true);
    assert.equal(statusRes.targets[0]?.status?.active, true);

    // 7b. Composer Footer Cleanliness + Settings → Appearance Theme Switcher + REAL HUMAN CDP CLICK TEST
    // Close usage dropdown first so composer & popovers are crystal-clear in screenshots
    await monitorSession.evaluate(`(() => {
      document.getElementById('usage-trigger-btn')?.click();
    })()`);
    await new Promise((r) => setTimeout(r, 140));

    // Assert #orca-prism-pulse-bar has NO .orca-pb-theme button or #orca-prism-theme-popover
    const composerCleanCheck = await monitorSession.evaluate(`(() => ({
      hasThemeBtn: Boolean(document.querySelector('#orca-prism-pulse-bar .orca-pb-theme')),
      hasThemePopover: Boolean(document.getElementById('orca-prism-theme-popover')),
      hasQuotaBtn: Boolean(document.querySelector('#orca-prism-pulse-bar button.orca-pb-quota')),
      hasTokBtn: Boolean(document.querySelector('#orca-prism-pulse-bar button.orca-pb-tok')),
    }))()`);
    console.log('[smoke] Composer footer cleanliness:', JSON.stringify(composerCleanCheck));
    assert.equal(composerCleanCheck.hasThemeBtn, false, '#orca-prism-pulse-bar must NOT contain .orca-pb-theme');
    assert.equal(composerCleanCheck.hasThemePopover, false, '#orca-prism-theme-popover must NOT exist');
    assert.equal(composerCleanCheck.hasQuotaBtn, true);
    assert.equal(composerCleanCheck.hasTokBtn, true);

    // Register CDP Runtime.addBinding to verify UI theme & icon clicks fire __orcaPrismBridge
    const bridgeEvents = [];
    await monitorSession.send('Runtime.addBinding', { name: '__orcaPrismBridge' }, 3000);
    monitorSession.on('Runtime.bindingCalled', (params) => {
      if (params?.name === '__orcaPrismBridge') {
        try {
          const msg = JSON.parse(params.payload);
          bridgeEvents.push(msg);
          if (msg && msg.type === 'apply-orca-icon' && msg.themeId) {
            const pngPath = path.join(smokeIconsDir, `${msg.themeId}.png`);
            const writeRes = writeOrcaCustomIcon(pngPath, { portFile: smokeOrcaPortFile });
            let previewDataUrl = null;
            if (writeRes.ok) {
              previewDataUrl = `data:image/png;base64,${fs.readFileSync(pngPath).toString('base64')}`;
            }
            const resultPayload = {
              type: 'icon-apply-result',
              requestId: msg.requestId || '',
              ok: writeRes.ok,
              themeId: msg.themeId,
              previewDataUrl,
              error: writeRes.error || null,
              iconState: {
                activeIconThemeId: writeRes.ok ? msg.themeId : null,
                autoSyncOrcaIcon: true,
                customIconExists: writeRes.ok,
                lastAppliedAt: new Date().toISOString(),
                busy: false,
                error: writeRes.error || null,
              },
            };
            monitorSession
              .evaluate(
                `(function(){ window.__mockCustomPngDataUrl = ${JSON.stringify(previewDataUrl)}; return true; })()`
              )
              .then(() => monitorSession.evaluate(buildIconStateScript(resultPayload)))
              .catch(() => {});
          }
        } catch {}
      }
    });

    const preThemeTurns = await monitorSession.evaluate(`window.__orcaPrism?.state?.streamTelemetry?.turnHistory?.length || 0`);
    assert.ok(preThemeTurns >= 2, `expected recorded turnHistory before theme switch, got ${preThemeTurns}`);

    // Open Orca Settings → Appearance (外观) and verify #orca-prism-settings-themes mounts React-safely
    await monitorSession.evaluate(`window.__setSettingsOpen(true)`);
    await new Promise((r) => setTimeout(r, 220));

    const settingsMountReport = await monitorSession.evaluate(`(() => {
      const sec = document.querySelector('section[data-settings-section="appearance"]');
      const card = document.getElementById('orca-prism-settings-themes');
      const items = Array.from(card?.querySelectorAll('button.orca-st-card') || []).map((el) => {
        const img = el.querySelector('img.orca-st-icon');
        return {
          id: el.getAttribute('data-theme-id'),
          tier: el.getAttribute('data-tier'),
          flagshipBadge: el.querySelector('.orca-st-badge.is-flagship')?.textContent || null,
          active: el.getAttribute('data-active'),
          name: el.querySelector('.orca-st-name')?.textContent || '',
          hasIcon: Boolean(img),
          iconComplete: Boolean(img?.complete),
          iconNaturalWidth: Number(img?.naturalWidth || 0),
          iconNaturalHeight: Number(img?.naturalHeight || 0),
        };
      });
      const iconBtn = card?.querySelector('button.orca-st-icon-btn') || null;
      const updateBox = card?.querySelector('.orca-st-update') || null;
      const updateCheckBtn = card?.querySelector('button.orca-st-update-btn[data-orca-prism-update-check="1"]') || null;
      const updateInstallBtn = card?.querySelector('button.orca-st-update-install-btn[data-orca-prism-update-install="1"]') || null;
      const updateAutoBtn = card?.querySelector('button.orca-st-update-auto[data-orca-prism-update-auto="1"]') || null;
      const autoBridgeBtn = card?.querySelector('button.orca-st-auto-bridge[data-orca-prism-auto-bridge="1"]') || null;
      const versionPillText = card?.querySelector('.orca-st-version-pill')?.textContent || '';
      window.__smokeIconBtnBefore = iconBtn;
      window.__orcaPrism?.refresh?.();
      const iconBtnAfter = card?.querySelector('button.orca-st-icon-btn') || null;
      const updateCheckBtnAfter = card?.querySelector('button.orca-st-update-btn') || null;
      const updateInstallBtnAfter = card?.querySelector('button.orca-st-update-install-btn') || null;
      const updateAutoBtnAfter = card?.querySelector('button.orca-st-update-auto') || null;
      const autoBridgeBtnAfter = card?.querySelector('button.orca-st-auto-bridge') || null;
      return {
        sectionExists: Boolean(sec),
        cardMountedInSection: Boolean(sec && card && card.parentNode === sec),
        cardChildIndex: sec && card ? Array.from(sec.children).indexOf(card) : -1,
        sectionChildCount: sec ? sec.children.length : 0,
        itemCount: items.length,
        itemIds: items.map((i) => i.id),
        items,
        activeId: items.find((i) => i.active === '1')?.id || null,
        hasIconBtn: Boolean(iconBtn),
        iconBtnSameNodeAcrossSync: Boolean(iconBtn && iconBtnAfter && iconBtn === iconBtnAfter),
        hasUpdateBox: Boolean(updateBox),
        versionPillText,
        installBtnInitiallyHidden: Boolean(updateInstallBtn && updateInstallBtn.hidden === true),
        hasAutoBridgeBtn: Boolean(autoBridgeBtn),
        autoBridgeInitialEnabled: autoBridgeBtn?.getAttribute('data-enabled') || null,
        autoBridgeHasTooltip: Boolean(autoBridgeBtn?.getAttribute('title')),
        updateBtnsSameNodeAcrossSync: Boolean(
          updateCheckBtn &&
            updateCheckBtn === updateCheckBtnAfter &&
            updateInstallBtn &&
            updateInstallBtn === updateInstallBtnAfter &&
            updateAutoBtn &&
            updateAutoBtn === updateAutoBtnAfter &&
            autoBridgeBtn &&
            autoBridgeBtn === autoBridgeBtnAfter
        ),
        appVersion: window.__orcaPrism?.appVersion || null,
        stateSettingsThemes: window.__orcaPrism?.state?.settingsThemes || null,
        iconPickerMounted: Boolean(document.getElementById('orca-prism-icon-picker')),
        iconPickerInsideCard: Boolean(
          document.getElementById('native-app-icon-card') &&
          document.getElementById('orca-prism-icon-picker')?.parentElement === document.getElementById('native-app-icon-card')
        ),
        iconPickerTiles: Array.from(document.querySelectorAll('#orca-prism-icon-picker button.orca-ip-tile')).map((b) => ({
          id: b.getAttribute('data-theme-id'),
          active: b.getAttribute('data-active'),
        })),
      };
    })()`);
    console.log('[smoke] Settings → Appearance theme switcher report:', JSON.stringify(settingsMountReport, null, 2));
    assert.equal(settingsMountReport.sectionExists, true);
    assert.equal(settingsMountReport.cardMountedInSection, true, '#orca-prism-settings-themes must mount inside section[data-settings-section="appearance"]');
    assert.equal(settingsMountReport.cardChildIndex, 1, 'card must mount right after section header (index 1)');
    assert.equal(settingsMountReport.sectionChildCount, 3, 'React header + our card + React body div');
    assert.equal(settingsMountReport.iconPickerMounted, true, '#orca-prism-icon-picker must mount inside native App Icon card');
    assert.equal(settingsMountReport.iconPickerInsideCard, true, '#orca-prism-icon-picker must be appended directly inside #native-app-icon-card');
    assert.deepEqual(
      settingsMountReport.iconPickerTiles.map((t) => t.id),
      ['obsidian', 'vampire', 'ember', 'sakura-noir', 'cyber-jade', 'aurum-sovereign', 'cyberpunk-2077', 'bloodborne', 'warhammer-chaos']
    );
    assert.deepEqual(settingsMountReport.itemIds, ['obsidian', 'vampire', 'ember', 'sakura-noir', 'cyber-jade', 'aurum-sovereign', 'cyberpunk-2077', 'bloodborne', 'warhammer-chaos']);
    assert.equal(settingsMountReport.items.find((i) => i.id === 'bloodborne')?.tier, 'flagship');
    assert.equal(settingsMountReport.items.find((i) => i.id === 'bloodborne')?.flagshipBadge, '典藏');
    assert.equal(settingsMountReport.items.find((i) => i.id === 'cyberpunk-2077')?.tier, 'flagship');
    assert.equal(settingsMountReport.items.find((i) => i.id === 'cyberpunk-2077')?.flagshipBadge, '典藏');
    assert.equal(settingsMountReport.items.find((i) => i.id === 'warhammer-chaos')?.tier, 'flagship');
    assert.equal(settingsMountReport.items.find((i) => i.id === 'warhammer-chaos')?.flagshipBadge, '典藏');
    assert.equal(settingsMountReport.items.find((i) => i.id === 'obsidian')?.tier, 'standard');
    assert.equal(settingsMountReport.items.find((i) => i.id === 'obsidian')?.flagshipBadge, null);
    for (const item of settingsMountReport.items) {
      assert.equal(item.hasIcon, true, `${item.id} card must render <img class="orca-st-icon">`);
      assert.equal(item.iconComplete, true, `${item.id} card icon must finish loading`);
      assert.equal(item.iconNaturalWidth, 128, `${item.id} card icon naturalWidth must be 128`);
      assert.equal(item.iconNaturalHeight, 128, `${item.id} card icon naturalHeight must be 128`);
    }
    assert.equal(settingsMountReport.hasIconBtn, true, '.orca-st-icon-btn must render');
    assert.equal(settingsMountReport.iconBtnSameNodeAcrossSync, true, '.orca-st-icon-btn must stay identical across sync()');
    assert.equal(settingsMountReport.hasUpdateBox, true, '.orca-st-update must render inside #orca-prism-settings-themes');
    assert.match(settingsMountReport.versionPillText, /v\d+\.\d+\.\d+/);
    assert.equal(settingsMountReport.installBtnInitiallyHidden, true, 'install button must be hidden when no update is available');
    assert.equal(settingsMountReport.hasAutoBridgeBtn, true, 'auto-bridge toggle must render inside .orca-st-update-actions');
    assert.equal(settingsMountReport.autoBridgeInitialEnabled, '1', 'auto-bridge toggle must default to data-enabled="1"');
    assert.equal(settingsMountReport.autoBridgeHasTooltip, true, 'auto-bridge toggle must expose descriptive tooltip');
    assert.equal(settingsMountReport.updateBtnsSameNodeAcrossSync, true, 'update buttons must preserve DOM node identity across sync()');
    assert.equal(settingsMountReport.activeId, 'obsidian');
    assert.deepEqual(settingsMountReport.stateSettingsThemes, {
      mounted: true,
      cardCount: 9,
      activeThemeId: 'obsidian',
    });

    // Test Settings → Appearance Version & Updates live push + actions
    await monitorSession.evaluate(`window.__orcaPrism.setUpdateState({
      status: 'available',
      currentVersion: '1.1.0',
      latestVersion: '9.9.9',
      hasUpdate: true,
      notes: 'v9.9.9: Auto-update system with SHA-256 verification and atomic rollback.',
      releaseUrl: 'https://github.com/Fishkiller111/orca-prism-suite/releases/tag/v9.9.9',
      autoCheckUpdates: true,
    })`);
    await new Promise((r) => setTimeout(r, 80));

    const updateAvailableUi = await monitorSession.evaluate(`(() => {
      const box = document.querySelector('#orca-prism-settings-themes .orca-st-update');
      const installBtn = box?.querySelector('button.orca-st-update-install-btn');
      const statusText = box?.querySelector('.orca-st-update-status')?.textContent || '';
      const notesText = box?.querySelector('.orca-st-update-notes')?.textContent || '';
      const linkHref = box?.querySelector('.orca-st-update-link')?.getAttribute('href') || '';
      return {
        hasUpdateAttr: box?.getAttribute('data-has-update') || null,
        statusAttr: box?.getAttribute('data-update-status') || null,
        installVisible: Boolean(installBtn && !installBtn.hidden && installBtn.getAttribute('data-visible') === '1'),
        statusText,
        notesText,
        linkHref,
      };
    })()`);
    console.log('[smoke] Settings update available UI:', JSON.stringify(updateAvailableUi));
    assert.equal(updateAvailableUi.hasUpdateAttr, '1');
    assert.equal(updateAvailableUi.statusAttr, 'available');
    assert.equal(updateAvailableUi.installVisible, true);
    assert.ok(updateAvailableUi.statusText.includes('9.9.9'));
    assert.ok(updateAvailableUi.notesText.includes('SHA-256'));
    assert.equal(updateAvailableUi.linkHref, 'https://github.com/Fishkiller111/orca-prism-suite/releases/tag/v9.9.9');

    // Hover a Settings theme card via real CDP mouseMoved to verify/showcase Settings card hover FX too
    const hoverSettingsCardPos = await monitorSession.evaluate(`(() => {
      const card = document.querySelector('#orca-prism-settings-themes button.orca-st-card[data-theme-id="vampire"]');
      if (!card) return null;
      const r = card.getBoundingClientRect();
      return { x: Math.round(r.left + r.width * 0.65), y: Math.round(r.top + r.height * 0.4) };
    })()`);
    assert.ok(hoverSettingsCardPos, 'vampire Settings card rect must exist');
    await monitorSession.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: hoverSettingsCardPos.x,
      y: hoverSettingsCardPos.y,
      button: 'none',
    }, 3000);
    await new Promise((r) => setTimeout(r, 120));
    const settingsHoverCheck = await monitorSession.evaluate(`(() => {
      const card = document.querySelector('#orca-prism-settings-themes button.orca-st-card[data-theme-id="vampire"]');
      return {
        hoverAttr: card?.getAttribute('data-orca-fx-hover') || null,
        mx: card?.style?.getPropertyValue('--orca-mx') || '',
        my: card?.style?.getPropertyValue('--orca-my') || '',
      };
    })()`);
    assert.equal(settingsHoverCheck.hoverAttr, '1', 'hovering Settings theme card must stamp data-orca-fx-hover="1"');
    assert.match(settingsHoverCheck.mx, /%$/);
    assert.match(settingsHoverCheck.my, /%$/);

    // Save Settings → Appearance theme selector screenshot (showing active + hovered cards + update banner cleanly)
    const settingsShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
    fs.writeFileSync(SCREENSHOT_SETTINGS_THEMES, Buffer.from(settingsShot.data, 'base64'));
    console.log(`[smoke] Saved Settings → Appearance theme switcher screenshot to ${SCREENSHOT_SETTINGS_THEMES}`);

    // Item 173: Toggle Cursor & Claude hidden in Settings Quota Providers row, capture screenshots, verify live hiding & instant restore
    const quotaToggleReport = await monitorSession.evaluate(`(() => {
      const cursorPill = document.querySelector('#orca-prism-settings-themes button.orca-st-quota-pill[data-quota-provider="cursor"]');
      const claudePill = document.querySelector('#orca-prism-settings-themes button.orca-st-quota-pill[data-quota-provider="claude"]');
      const geminiPill = document.querySelector('#orca-prism-settings-themes button.orca-st-quota-pill[data-quota-provider="gemini"]');
      if (!cursorPill || !claudePill || !geminiPill) return { found: false };
      cursorPill.click();
      claudePill.click();
      window.__orcaPrism?.refresh?.();
      const cursorPillAfter = document.querySelector('#orca-prism-settings-themes button.orca-st-quota-pill[data-quota-provider="cursor"]');
      return {
        found: true,
        sameNode: cursorPill === cursorPillAfter,
        cursorVisible: cursorPill.getAttribute('data-visible'),
        cursorHidden: cursorPill.getAttribute('data-hidden'),
        claudeVisible: claudePill.getAttribute('data-visible'),
        geminiVisible: geminiPill.getAttribute('data-visible'),
        configHidden: window.__orcaPrism?.config?.hiddenQuotaProviders || [],
      };
    })()`);
    console.log('[smoke] Settings Quota Providers toggle report:', JSON.stringify(quotaToggleReport));
    assert.equal(quotaToggleReport.found, true, 'Settings Quota Providers toggle pills must render');
    assert.equal(quotaToggleReport.sameNode, true, 'Quota Provider pill node identity must survive refresh()');
    assert.equal(quotaToggleReport.cursorVisible, '0');
    assert.equal(quotaToggleReport.cursorHidden, '1');
    assert.equal(quotaToggleReport.claudeVisible, '0');
    assert.equal(quotaToggleReport.geminiVisible, '1');
    assert.deepEqual(quotaToggleReport.configHidden, ['cursor', 'claude']);
    assert.ok(
      bridgeEvents.some(
        (e) => e.type === 'set-hidden-quota-providers' && Array.isArray(e.hiddenQuotaProviders) && e.hiddenQuotaProviders.includes('cursor') && e.hiddenQuotaProviders.includes('claude')
      ),
      'toggling Quota Providers in Settings must emit set-hidden-quota-providers over __orcaPrismBridge'
    );

    const hiddenSettingsShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
    fs.writeFileSync('/tmp/orca-hidden-providers-settings.png', Buffer.from(hiddenSettingsShot.data, 'base64'));
    console.log('[smoke] Saved hidden providers Settings screenshot to /tmp/orca-hidden-providers-settings.png');

    // Close Settings; while still on Claude Opus 5.5, .orca-pb-quota must hide cleanly; then switch to Gemini 4 Neon and open Quota Popover
    await monitorSession.evaluate(`(() => {
      window.__setSettingsOpen(false);
    })()`);
    await new Promise((r) => setTimeout(r, 150));
    const hiddenClaudePill = await monitorSession.evaluate(`(() => ({
      modelName: document.getElementById('model-name-span')?.textContent || '',
      quotaHidden: document.querySelector('#orca-prism-pulse-bar .orca-pb-quota')?.hidden,
    }))()`);
    assert.equal(hiddenClaudePill.quotaHidden, true, '.orca-pb-quota must hide while active model is Claude and claude is hidden');

    await monitorSession.evaluate(`(() => {
      const span = document.getElementById('model-name-span');
      const btn = document.getElementById('model-btn');
      if (span) span.textContent = 'Gemini 4 Neon';
      if (btn) btn.setAttribute('aria-label', 'Gemini 4 Neon High, Antigravity');
      window.__orcaPrism?.refresh?.();
    })()`);
    await new Promise((r) => setTimeout(r, 120));
    await monitorSession.evaluate(`(() => {
      document.querySelector('#orca-prism-pulse-bar button.orca-pb-quota')?.click();
    })()`);
    await new Promise((r) => setTimeout(r, 260));

    const hiddenPopoverAndUsageReport = await monitorSession.evaluate(`(() => {
      const pop = document.getElementById('orca-prism-quota-vial-popover');
      const tabs = Array.from(pop?.querySelectorAll('.orca-qv-tab') || []).map((t) => t.getAttribute('data-qgroup'));
      const trigger = document.querySelector('[data-usage-trigger]');
      const chips = Array.from(trigger?.querySelectorAll('[data-orca-prism-usage-chip="1"]') || []).map((c) => ({
        provider: c.getAttribute('data-orca-prism-provider'),
        hiddenAttr: c.getAttribute('data-orca-usage-hidden'),
        display: getComputedStyle(c).display,
      }));
      return {
        popOpen: Boolean(pop),
        tabs,
        chips,
        criticalProvider: window.__orcaPrism?.state?.usagePanel?.criticalProvider || null,
        visibleQuotaGroups: window.__orcaPrism?.state?.contextVial?.visibleQuotaGroups || [],
        hiddenQuotaProviders: window.__orcaPrism?.state?.contextVial?.hiddenQuotaProviders || [],
      };
    })()`);
    console.log('[smoke] Hidden providers Popover & Usage bar report:', JSON.stringify(hiddenPopoverAndUsageReport, null, 2));
    assert.equal(hiddenPopoverAndUsageReport.popOpen, true);
    assert.deepEqual(hiddenPopoverAndUsageReport.tabs, ['gemini', 'codex']);
    assert.deepEqual(hiddenPopoverAndUsageReport.visibleQuotaGroups, ['gemini', 'codex']);
    assert.deepEqual(hiddenPopoverAndUsageReport.hiddenQuotaProviders, ['cursor', 'claude']);
    assert.equal(hiddenPopoverAndUsageReport.chips.find((c) => c.provider === 'cursor')?.hiddenAttr, '1');
    assert.equal(hiddenPopoverAndUsageReport.chips.find((c) => c.provider === 'cursor')?.display, 'none');
    assert.equal(hiddenPopoverAndUsageReport.chips.find((c) => c.provider === 'claude')?.hiddenAttr, '1');
    assert.equal(hiddenPopoverAndUsageReport.chips.find((c) => c.provider === 'claude')?.display, 'none');
    assert.equal(hiddenPopoverAndUsageReport.chips.find((c) => c.provider === 'codex')?.hiddenAttr, null);
    assert.notEqual(hiddenPopoverAndUsageReport.chips.find((c) => c.provider === 'codex')?.display, 'none');
    assert.equal(hiddenPopoverAndUsageReport.chips.find((c) => c.provider === 'antigravity')?.hiddenAttr, null);
    assert.equal(hiddenPopoverAndUsageReport.criticalProvider, 'codex', 'hidden cursor (0% exhaust) must be excluded from criticalProvider');

    const hiddenPopoverShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
    fs.writeFileSync('/tmp/orca-hidden-providers-popover.png', Buffer.from(hiddenPopoverShot.data, 'base64'));
    console.log('[smoke] Saved hidden providers Popover & Usage screenshot to /tmp/orca-hidden-providers-popover.png');

    // Switch composer model to Cursor (hidden) -> .orca-pb-quota hides cleanly and popover closes, then restore Gemini & clear hiddenQuotaProviders
    await monitorSession.evaluate(`(() => {
      const span = document.getElementById('model-name-span');
      const btn = document.getElementById('model-btn');
      if (span) span.textContent = 'Composer 1';
      if (btn) btn.setAttribute('aria-label', 'Composer 1, Cursor');
      window.__orcaPrism?.refresh?.();
    })()`);
    await new Promise((r) => setTimeout(r, 140));
    const hiddenActiveModelCheck = await monitorSession.evaluate(`(() => ({
      quotaHidden: document.querySelector('#orca-prism-pulse-bar .orca-pb-quota')?.hidden,
      popOpen: Boolean(document.getElementById('orca-prism-quota-vial-popover')),
    }))()`);
    assert.equal(hiddenActiveModelCheck.quotaHidden, true, '.orca-pb-quota must hide when active model is a hidden provider');
    assert.equal(hiddenActiveModelCheck.popOpen, false, 'quota popover must close when active model pill hides');

    // Restore Gemini 4 Neon, reopen Settings, click Cursor & Claude pills back on -> verify full instant restore
    await monitorSession.evaluate(`(() => {
      const span = document.getElementById('model-name-span');
      const btn = document.getElementById('model-btn');
      if (span) span.textContent = 'Gemini 4 Neon';
      if (btn) btn.setAttribute('aria-label', 'Gemini 4 Neon High, Antigravity');
      window.__setSettingsOpen(true);
    })()`);
    await new Promise((r) => setTimeout(r, 180));
    const restoreCheck = await monitorSession.evaluate(`(() => {
      document.querySelector('#orca-prism-settings-themes button.orca-st-quota-pill[data-quota-provider="cursor"]')?.click();
      document.querySelector('#orca-prism-settings-themes button.orca-st-quota-pill[data-quota-provider="claude"]')?.click();
      const trigger = document.querySelector('[data-usage-trigger]');
      const cursorChip = trigger?.querySelector('[data-orca-prism-usage-chip="1"][data-orca-prism-provider="cursor"]');
      return {
        configHidden: window.__orcaPrism?.config?.hiddenQuotaProviders || null,
        cursorChipHiddenAttr: cursorChip?.getAttribute('data-orca-usage-hidden') || null,
        cursorChipDisplay: cursorChip ? getComputedStyle(cursorChip).display : null,
        criticalProvider: window.__orcaPrism?.state?.usagePanel?.criticalProvider || null,
        quotaPillHidden: document.querySelector('#orca-prism-pulse-bar .orca-pb-quota')?.hidden,
      };
    })()`);
    assert.deepEqual(restoreCheck.configHidden, []);
    assert.equal(restoreCheck.cursorChipHiddenAttr, null);
    assert.notEqual(restoreCheck.cursorChipDisplay, 'none');
    assert.equal(restoreCheck.criticalProvider, 'cursor');
    assert.equal(restoreCheck.quotaPillHidden, false);

    // Click auto-check toggle, auto-bridge toggle, check-updates, and install-update buttons & verify bridge events
    const autoBridgeToggleRes = await monitorSession.evaluate(`(() => {
      document.querySelector('#orca-prism-settings-themes button.orca-st-update-auto')?.click();
      const bridgeBtn = document.querySelector('#orca-prism-settings-themes button.orca-st-auto-bridge');
      bridgeBtn?.click();
      const afterClickEnabled = bridgeBtn?.getAttribute('data-enabled') || null;
      document.querySelector('#orca-prism-settings-themes button.orca-st-update-btn')?.click();
      window.__orcaPrism.setUpdateState({
        status: 'available',
        currentVersion: '1.1.0',
        latestVersion: '9.9.9',
        hasUpdate: true,
        autoCheckUpdates: false,
      });
      document.querySelector('#orca-prism-settings-themes button.orca-st-update-install-btn')?.click();
      window.__orcaPrism.setAutoBridgeColdLaunch(true);
      const afterApiEnabled = bridgeBtn?.getAttribute('data-enabled') || null;
      return { afterClickEnabled, afterApiEnabled };
    })()`);
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(autoBridgeToggleRes.afterClickEnabled, '0', 'clicking auto-bridge toggle must flip data-enabled to 0');
    assert.equal(autoBridgeToggleRes.afterApiEnabled, '1', 'setAutoBridgeColdLaunch(true) must restore data-enabled to 1');
    assert.ok(
      bridgeEvents.some((e) => e.type === 'update-set-auto' && e.enabled === false),
      'clicking auto-check toggle must emit update-set-auto over __orcaPrismBridge'
    );
    assert.ok(
      bridgeEvents.some((e) => e.type === 'cold-launch-set' && e.enabled === false),
      'clicking auto-bridge toggle must emit cold-launch-set (false) over __orcaPrismBridge'
    );
    assert.ok(
      bridgeEvents.some((e) => e.type === 'cold-launch-set' && e.enabled === true),
      'setAutoBridgeColdLaunch(true) must emit cold-launch-set (true) over __orcaPrismBridge'
    );
    assert.ok(
      bridgeEvents.some((e) => e.type === 'update-check'),
      'clicking 检查更新 must emit update-check over __orcaPrismBridge'
    );
    assert.ok(
      bridgeEvents.some((e) => e.type === 'update-install'),
      'clicking 立即更新 must emit update-install over __orcaPrismBridge'
    );
    await monitorSession.evaluate(`window.__orcaPrism.setUpdateState({
      status: 'up-to-date',
      currentVersion: '1.1.0',
      latestVersion: '1.1.0',
      hasUpdate: false,
      autoCheckUpdates: true,
    })`);

    // Helper for REAL HUMAN CDP CLICK with 140ms hold + mid-click DOM mutations & sync()
    async function performHumanHoldClickOnThemeCard(themeId) {
      const targetInfo = await monitorSession.evaluate(`(() => {
        const btn = document.querySelector('#orca-prism-settings-themes button.orca-st-card[data-theme-id=${JSON.stringify(themeId)}]');
        if (!btn) return null;
        btn.scrollIntoView({ block: 'center', inline: 'center' });
        const r = btn.getBoundingClientRect();
        const cx = Math.round(r.left + r.width / 2);
        const cy = Math.round(r.top + r.height / 2);
        const hit = document.elementFromPoint(cx, cy);
        const hitCard = hit?.closest?.('button.orca-st-card[data-theme-id]') || null;
        window.__heldThemeBtnRef = btn;
        return {
          cx,
          cy,
          width: Math.round(r.width),
          height: Math.round(r.height),
          hitMatchesCard: hitCard === btn,
          hitTag: hit?.tagName || null,
          hitClass: hit?.className || null,
        };
      })()`);
      assert.ok(targetInfo && targetInfo.width > 40 && targetInfo.height > 30, `theme card ${themeId} must have visible layout box`);
      assert.equal(
        targetInfo.hitMatchesCard,
        true,
        `elementFromPoint(${targetInfo.cx}, ${targetInfo.cy}) must hit button.orca-st-card[data-theme-id="${themeId}"], got <${targetInfo.hitTag} class="${targetInfo.hitClass}">`
      );

      // 1. Real CDP mousePressed
      await monitorSession.send('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        x: targetInfo.cx,
        y: targetInfo.cy,
        button: 'none',
      }, 3000);
      await monitorSession.send('Input.dispatchMouseEvent', {
        type: 'mousePressed',
        x: targetInfo.cx,
        y: targetInfo.cy,
        button: 'left',
        buttons: 1,
        clickCount: 1,
      }, 3000);

      // 2. Hold for 140ms while triggering DOM mutations + 65ms sync() twice!
      await new Promise((r) => setTimeout(r, 70));
      await monitorSession.evaluate(`(() => {
        const poke = document.createElement('span');
        poke.setAttribute('data-smoke-mutation', '1');
        document.body.appendChild(poke);
        poke.remove();
        window.__orcaPrism?.refresh?.();
      })()`);
      await new Promise((r) => setTimeout(r, 75));

      // 3. Assert the button DOM node reference is STILL connected and strictly identical before mouseReleased!
      const refCheck = await monitorSession.evaluate(`(() => {
        const cur = document.querySelector('#orca-prism-settings-themes button.orca-st-card[data-theme-id=${JSON.stringify(themeId)}]');
        return {
          stillConnected: Boolean(window.__heldThemeBtnRef && window.__heldThemeBtnRef.isConnected),
          strictSameNode: Boolean(window.__heldThemeBtnRef && cur && window.__heldThemeBtnRef === cur),
        };
      })()`);
      assert.equal(refCheck.stillConnected, true, `card ${themeId} must remain connected during 140ms pointer hold`);
      assert.equal(refCheck.strictSameNode, true, `card ${themeId} DOM node MUST NOT be recreated during 140ms pointer hold + sync()`);

      // 4. Real CDP mouseReleased -> browser fires real trusted click event!
      await monitorSession.send('Input.dispatchMouseEvent', {
        type: 'mouseReleased',
        x: targetInfo.cx,
        y: targetInfo.cy,
        button: 'left',
        buttons: 0,
        clickCount: 1,
      }, 3000);
      await new Promise((r) => setTimeout(r, 260));
    }

    // CRITICAL HUMAN CLICK #1: Switch to 'vampire' via real CDP mousePressed (140ms hold) -> mouseReleased
    await performHumanHoldClickOnThemeCard('vampire');

    const afterVampClickInSettings = await monitorSession.evaluate(`(() => ({
      activeThemeId: window.__orcaPrism?.state?.activeThemeId || null,
      mascotMode: window.__orcaPrism?.state?.mascotMode || null,
      vampCardActive: document.querySelector('#orca-prism-settings-themes button.orca-st-card[data-theme-id="vampire"]')?.getAttribute('data-active') || null,
      activePillText: document.querySelector('#orca-prism-settings-themes .orca-st-active-pill')?.textContent || '',
    }))()`);
    console.log('[smoke] After real human click on vampire card:', JSON.stringify(afterVampClickInSettings));
    assert.equal(afterVampClickInSettings.activeThemeId, 'vampire', 'real human click on vampire card must switch activeThemeId to vampire');
    assert.equal(afterVampClickInSettings.mascotMode, 'pixel-custom');
    assert.equal(afterVampClickInSettings.vampCardActive, '1');
    assert.ok(afterVampClickInSettings.activePillText.includes('暗夜吸血鬼'));

    // Close Settings and open Dual Quota Vial Popover under vampire to showcase crimson vials + dual vampire mascots + uncluttered composer footer!
    await monitorSession.evaluate(`(() => {
      window.__setSettingsOpen(false);
    })()`);
    await new Promise((r) => setTimeout(r, 150));
    await monitorSession.evaluate(`(() => {
      document.querySelector('#orca-prism-pulse-bar button.orca-pb-quota')?.click();
    })()`);
    await new Promise((r) => setTimeout(r, 340));

    const vampireReport = await monitorSession.evaluate(`((voidX, voidY) => {
      const html = document.documentElement;
      const htmlCs = getComputedStyle(html);
      const accent = htmlCs.getPropertyValue('--op-accent').trim();
      const stage = document.querySelector('.orca-prism-custom-mascot-stage');
      const canvases = Array.from(stage?.querySelectorAll('canvas.orca-custom-mascot-canvas') || []);
      const actorMetrics = canvases.map((cv) => {
        const ctx = cv.getContext('2d');
        const data = ctx ? ctx.getImageData(0, 0, cv.width, cv.height).data : [];
        let nonZero = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i] > 10) nonZero += 1;
        const r = cv.parentElement?.getBoundingClientRect?.();
        return {
          id: cv.parentElement?.getAttribute('data-mascot-id'),
          nonZeroAlphaPixels: nonZero,
          left: r ? Math.round(r.left) : 0,
          right: r ? Math.round(r.right) : 0,
        };
      });
      const qPop = document.getElementById('orca-prism-quota-vial-popover');
      const cv5h = qPop?.querySelector('[data-quota-tube="5h"] canvas');
      const cvWk = qPop?.querySelector('[data-quota-tube="weekly"] canvas');
      const glErr = (cv) => {
        if (!cv) return -1;
        const gl = cv.getContext('webgl2');
        return gl ? gl.getError() : 0;
      };
      const selBg = (sel, pseudo) => {
        const el = document.querySelector(sel);
        return el ? getComputedStyle(el, pseudo).backgroundColor : null;
      };
      const stack = document.elementsFromPoint(voidX, voidY)
        .filter((el) => el !== document.documentElement && el !== document.body && el.id !== 'orca-prism-backdrop' && el.id !== 'orca-prism-click-ripples' && !el.closest('#orca-prism-click-ripples'))
        .map((el) => ({ tag: el.tagName.toLowerCase(), bgColor: getComputedStyle(el).backgroundColor }));
      const opaqueInStack = stack.filter((s) => s.bgColor !== 'rgba(0, 0, 0, 0)' && s.bgColor !== 'transparent');
      return {
        activeThemeId: window.__orcaPrism?.state?.activeThemeId || null,
        mascotMode: window.__orcaPrism?.state?.mascotMode || null,
        dataOrcaTheme: html.getAttribute('data-orca-prism-theme'),
        accent,
        htmlBackgroundVar: htmlCs.getPropertyValue('--background').trim(),
        htmlAppCanvasVar: htmlCs.getPropertyValue('--app-canvas').trim(),
        webgl2Ripple: Boolean(window.__orcaPrism?.state?.webgl2Ripple),
        turnHistoryCount: window.__orcaPrism?.state?.streamTelemetry?.turnHistory?.length || 0,
        hasThemeBtn: Boolean(document.querySelector('#orca-prism-pulse-bar .orca-pb-theme')),
        actorCount: actorMetrics.length,
        actorMetrics,
        quotaVialOpen: Boolean(qPop),
        vial5hGlError: glErr(cv5h),
        vialWkGlError: glErr(cvWk),
        userBubbleBg: selBg('[data-native-chat-root] .bg-chat-user-surface') || '',
        tabGroupCanvasBg: selBg('.tab-group-canvas'),
        workspaceBeforeBg: selBg('[data-workspace-shell-content]', '::before'),
        workbenchBg: selBg('[data-terminal-workbench-container]'),
        tabBodyBg: selBg('[data-tab-group-body-id]'),
        paneBg: selBg('[data-terminal-chat-pane] .pane'),
        paneShellBg: selBg('[data-terminal-chat-pane] .native-chat-pane-shell'),
        rootBg: selBg('[data-native-chat-root]'),
        paneBgClass: selBg('[data-native-chat-root] .bg-chat-pane'),
        fieldBg: selBg('[data-composer-field]'),
        opaqueInStack,
      };
    })(${chatVoidLayout.voidX}, ${chatVoidLayout.voidY})`);
    console.log('[smoke] Vampire theme hot-swap report:', JSON.stringify(vampireReport, null, 2));
    assert.equal(vampireReport.activeThemeId, 'vampire');
    assert.equal(vampireReport.dataOrcaTheme, 'vampire');
    assert.equal(vampireReport.mascotMode, 'pixel-custom');
    assert.equal(vampireReport.accent.toUpperCase(), '#E11D48');
    assert.equal(vampireReport.htmlBackgroundVar.toUpperCase(), '#0E080D', '--background must override html[style] for vampire theme');
    assert.equal(vampireReport.htmlAppCanvasVar.toUpperCase(), '#0E080D', '--app-canvas must override html[style] for vampire theme');
    assert.equal(vampireReport.webgl2Ripple, true, 'WebGL2 ripple must remain active after hot-swap');
    assert.equal(vampireReport.turnHistoryCount, preThemeTurns, 'streamTelemetry turnHistory must survive hot-swap with zero loss');
    assert.equal(vampireReport.hasThemeBtn, false, 'composer footer must remain clean with no .orca-pb-theme button');
    assert.equal(vampireReport.actorCount, 2, 'vampire theme must render both vampire-count and vampire-bat');
    assert.ok(vampireReport.actorMetrics[0].nonZeroAlphaPixels > 200, 'vampire-count canvas must have painted pixels');
    assert.ok(vampireReport.actorMetrics[1].nonZeroAlphaPixels > 200, 'vampire-bat canvas must have painted pixels');
    assert.equal(vampireReport.quotaVialOpen, true);
    assert.equal(vampireReport.vial5hGlError, 0);
    assert.equal(vampireReport.vialWkGlError, 0);
    assert.equal(vampireReport.tabGroupCanvasBg, 'rgba(0, 0, 0, 0)', 'vampire .tab-group-canvas must be transparent');
    assert.equal(vampireReport.workspaceBeforeBg, 'rgba(0, 0, 0, 0)', 'vampire [data-workspace-shell-content]::before must be transparent');
    assert.equal(vampireReport.workbenchBg, 'rgba(0, 0, 0, 0)');
    assert.equal(vampireReport.tabBodyBg, 'rgba(0, 0, 0, 0)');
    assert.equal(vampireReport.paneBg, 'rgba(0, 0, 0, 0)');
    assert.equal(vampireReport.paneShellBg, 'rgba(0, 0, 0, 0)');
    assert.equal(vampireReport.rootBg, 'rgba(0, 0, 0, 0)');
    assert.equal(vampireReport.paneBgClass, 'rgba(0, 0, 0, 0)');
    assert.equal(vampireReport.fieldBg, 'rgba(0, 0, 0, 0)');
    assert.deepEqual(vampireReport.opaqueInStack, [], 'vampire chat void must have zero opaque wrappers above #orca-prism-backdrop');
    {
      const bgStr = String(vampireReport.userBubbleBg || '');
      const rgbMatch = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(bgStr);
      const srgbMatch = /color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/i.exec(bgStr);
      assert.ok(rgbMatch || srgbMatch, `Expected valid RGB or srgb() for .bg-chat-user-surface, got ${bgStr}`);
      const r = rgbMatch ? Number(rgbMatch[1]) : Number(srgbMatch[1]) * 255;
      const g = rgbMatch ? Number(rgbMatch[2]) : Number(srgbMatch[2]) * 255;
      const b = rgbMatch ? Number(rgbMatch[3]) : Number(srgbMatch[3]) * 255;
      assert.ok(!(Math.round(r) === 23 && Math.round(g) === 30 && Math.round(b) === 46), 'User bubble must not stay stuck on Orca hardcoded blue #171E2E');
      assert.ok(r > b && r > g, `Under vampire theme, user bubble must shift to crimson/burgundy glass (R > B, R > G), got ${bgStr}`);
    }
    assert.ok(
      bridgeEvents.some((e) => e.type === 'set-theme' && e.themeId === 'vampire'),
      'clicking vampire in Settings must emit set-theme over __orcaPrismBridge'
    );

    const vampireShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
    const vampireBuf = Buffer.from(vampireShot.data, 'base64');
    fs.writeFileSync(SCREENSHOT_VAMPIRE, vampireBuf);
    console.log(`[smoke] Saved vampire theme screenshot to ${SCREENSHOT_VAMPIRE}`);

    const vampirePng = decodePngRgba(vampireBuf);
    // Sample top-right chat pane void vs bottom composer crimson core (below composer card, above status bar)
    const vampireTopSample = samplePngRegionRgb(vampirePng, 0.62, 0.08, 0.76, 0.14);
    const vampireBottomSample = samplePngRegionRgb(vampirePng, 0.22, 0.93, 0.78, 0.965);
    console.log('[smoke] Vampire PNG gradient sampling:', JSON.stringify({ top: vampireTopSample, bottom: vampireBottomSample }));
    assert.ok(
      vampireBottomSample.r > vampireBottomSample.b + 4 && vampireBottomSample.r > vampireBottomSample.g + 12,
      `Vampire bottom composer glow must have warm crimson hue (R > B & R > G), got R=${vampireBottomSample.r.toFixed(1)} G=${vampireBottomSample.g.toFixed(1)} B=${vampireBottomSample.b.toFixed(1)}`
    );
    assert.ok(
      vampireBottomSample.r > vampireTopSample.r + 15 && vampireBottomSample.luma > vampireTopSample.luma + 5,
      `Vampire bottom glow must fade upward from warm crimson bottom to darker top (bottom R=${vampireBottomSample.r.toFixed(2)} luma=${vampireBottomSample.luma.toFixed(2)} vs top R=${vampireTopSample.r.toFixed(2)} luma=${vampireTopSample.luma.toFixed(2)})`
    );

    // Close quota vial, verify Vampire WebGL2 ASCII matrix & ripple visibility in chat void, then re-open Settings -> cyber-jade
    await monitorSession.evaluate(`(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    })()`);
    await new Promise((r) => setTimeout(r, 140));

    const vampireBeforeShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
    const vampireBeforePng = decodePngRgba(Buffer.from(vampireBeforeShot.data, 'base64'));
    const vampireGlyphContrast = measurePngLocalContrast(
      vampireBeforePng,
      chatVoidLayout.frac.x0,
      chatVoidLayout.frac.y0,
      chatVoidLayout.frac.x1,
      chatVoidLayout.frac.y1
    );
    console.log('[smoke] Vampire WebGL2 ASCII matrix contrast in open chat void:', JSON.stringify(vampireGlyphContrast));
    assert.ok(
      vampireGlyphContrast.maxLocalStep >= 2.0 && vampireGlyphContrast.contrastingEdges >= 6,
      `Vampire WebGL2 ASCII matrix must shine through chat pane (got ${JSON.stringify(vampireGlyphContrast)})`
    );

    await monitorSession.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: chatVoidLayout.voidX - 80,
      y: chatVoidLayout.voidY,
      button: 'none',
    });
    await sleep(25);
    await monitorSession.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x: chatVoidLayout.voidX,
      y: chatVoidLayout.voidY,
      button: 'left',
      clickCount: 1,
    });
    await monitorSession.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x: chatVoidLayout.voidX,
      y: chatVoidLayout.voidY,
      button: 'left',
      clickCount: 1,
    });
    await sleep(90);
    const vampireWavesActive = await monitorSession.evaluate(`Boolean(window.__orcaPrism?.state?.wavesActive)`);
    assert.equal(vampireWavesActive, true, 'Vampire WebGL2 wave field must excite on chat pointer click');
    const vampireAfterShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
    const vampireAfterPng = decodePngRgba(Buffer.from(vampireAfterShot.data, 'base64'));
    const vampireRippleDiff = diffPngRegion(
      vampireBeforePng,
      vampireAfterPng,
      chatVoidLayout.frac.x0,
      chatVoidLayout.frac.y0,
      chatVoidLayout.frac.x1,
      chatVoidLayout.frac.y1
    );
    console.log('[smoke] Vampire chat void click ripple pixel delta:', JSON.stringify(vampireRippleDiff));
    assert.ok(
      vampireRippleDiff.changedPixels >= 20 && vampireRippleDiff.maxChannelDiff >= 6,
      `Vampire click ripple must visibly change chat viewport pixels (got ${JSON.stringify(vampireRippleDiff)})`
    );

    await monitorSession.evaluate(`(() => {
      window.__setSettingsOpen(true);
    })()`);
    await new Promise((r) => setTimeout(r, 220));

    await performHumanHoldClickOnThemeCard('cyber-jade');

    // Verify direct in-card icon picker tiles + .orca-st-icon-btn zero-dialog IPC flow (zero importCustom() calls!)
    await monitorSession.evaluate(`(() => {
      window.__mockImportCustomCalls = 0;
      window.__mockRemoveCustomCalls = 0;
      window.__mockSettingsSetCalls = [];
      const cardEl = document.getElementById('native-app-icon-card');
      cardEl?.scrollIntoView({ block: 'center' });
      document.querySelector('#orca-prism-icon-picker button.orca-ip-tile[data-theme-id="cyberpunk-2077"]')?.click();
    })()`);
    await new Promise((r) => setTimeout(r, 240));

    const customIconDiskPath = getOrcaCustomIconPath({ portFile: smokeOrcaPortFile });
    const afterTileClick = await monitorSession.evaluate(`(() => {
      const previewImg = document.getElementById('native-app-icon-img');
      const cyberTile = document.querySelector('#orca-prism-icon-picker button.orca-ip-tile[data-theme-id="cyberpunk-2077"]');
      return {
        importCustomCalls: Number(window.__mockImportCustomCalls || 0),
        removeCustomCalls: Number(window.__mockRemoveCustomCalls || 0),
        settingsSetCalls: window.__mockSettingsSetCalls || [],
        mockAppIcon: window.__mockOrcaAppIcon,
        cyberTileActive: cyberTile?.getAttribute('data-active') || null,
        previewSrc: previewImg?.getAttribute('src') || '',
        iconState: window.__orcaPrism?.getIconSyncState?.() || null,
      };
    })()`);
    console.log('[smoke] Direct in-card icon tile click report:', JSON.stringify({
      ...afterTileClick,
      previewSrcPrefix: afterTileClick.previewSrc.slice(0, 32),
    }));
    assert.equal(afterTileClick.importCustomCalls, 0, 'direct in-card tile click must NOT trigger native file picker dialog');
    assert.ok(afterTileClick.removeCustomCalls >= 1, 'direct apply must call removeCustom() first');
    assert.equal(afterTileClick.mockAppIcon, 'custom');
    assert.equal(afterTileClick.cyberTileActive, '1');
    assert.ok(afterTileClick.previewSrc.startsWith('data:image/png;base64,'));
    assert.equal(fs.existsSync(customIconDiskPath), true, 'isolated custom.png must exist on disk');
    assert.equal(
      fs.readFileSync(customIconDiskPath).equals(fs.readFileSync(path.join(smokeIconsDir, 'cyberpunk-2077.png'))),
      true
    );

    // Capture Settings Appearance screenshot showing native App Icon card + 8 Prism logo picker tiles
    const iconPickerLayout = await monitorSession.evaluate(`(() => {
      const grid = document.querySelector('#orca-prism-icon-picker .orca-ip-grid');
      const tiles = Array.from(grid?.querySelectorAll('button.orca-ip-tile') || []);
      const gr = grid?.getBoundingClientRect();
      return {
        scrollWidth: grid?.scrollWidth || 0,
        clientWidth: grid?.clientWidth || 0,
        tilesCount: tiles.length,
        clipped: tiles.some((t) => {
          const r = t.getBoundingClientRect();
          return !gr || r.left < gr.left - 1 || r.right > gr.right + 1;
        }),
      };
    })()`);
    assert.equal(iconPickerLayout.tilesCount, 9);
    assert.equal(iconPickerLayout.clipped, false, '9 logo picker tiles must fit cleanly without clipping');
    const iconPickerShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
    fs.writeFileSync(SCREENSHOT_ICON_PICKER, Buffer.from(iconPickerShot.data, 'base64'));
    console.log(`[smoke] Saved Settings App Icon Picker screenshot to ${SCREENSHOT_ICON_PICKER}`);

    // Clicking native '<' clears Prism active-logo highlight and restores native icon preview
    await monitorSession.evaluate(`document.getElementById('native-prev-icon')?.click()`);
    await new Promise((r) => setTimeout(r, 120));
    const afterPrevClick = await monitorSession.evaluate(`(() => ({
      mockAppIcon: window.__mockOrcaAppIcon,
      cyberTileActive: document.querySelector('#orca-prism-icon-picker button.orca-ip-tile[data-theme-id="cyberpunk-2077"]')?.getAttribute('data-active') || null,
      previewSrc: document.getElementById('native-app-icon-img')?.getAttribute('src') || '',
    }))()`);
    assert.equal(afterPrevClick.mockAppIcon, 'classic');
    assert.equal(afterPrevClick.cyberTileActive, '0', 'clicking native < must clear Prism active-logo highlight');
    assert.ok(afterPrevClick.previewSrc.startsWith('data:image/svg+xml'), 'clicking native < must restore native preview icon');

    // Verify upgraded .orca-st-icon-btn click ALSO runs zero-dialog apply (when settings.set + bridge exist)
    await monitorSession.evaluate(`(() => {
      window.__mockImportCustomCalls = 0;
      window.__mockRemoveCustomCalls = 0;
      window.__mockSettingsSetCalls = [];
      document.querySelector('#orca-prism-settings-themes button.orca-st-icon-btn')?.click();
    })()`);
    await new Promise((r) => setTimeout(r, 220));
    const iconBtnReport = await monitorSession.evaluate(`(() => ({
      importCustomCalls: Number(window.__mockImportCustomCalls || 0),
      removeCustomCalls: Number(window.__mockRemoveCustomCalls || 0),
      settingsSetCalls: window.__mockSettingsSetCalls || [],
      feedbackVisible: document.querySelector('#orca-prism-settings-themes .orca-st-icon-feedback')?.getAttribute('data-visible') || null,
      feedbackText: document.querySelector('#orca-prism-settings-themes .orca-st-icon-feedback')?.textContent || '',
      iconPathAttr: document.querySelector('#orca-prism-settings-themes button.orca-st-icon-btn')?.getAttribute('data-icon-path') || '',
      jadeTileActive: document.querySelector('#orca-prism-icon-picker button.orca-ip-tile[data-theme-id="cyber-jade"]')?.getAttribute('data-active') || null,
    }))()`);
    console.log('[smoke] Settings icon direct-apply button report:', JSON.stringify(iconBtnReport));
    assert.equal(iconBtnReport.importCustomCalls, 0, 'upgraded .orca-st-icon-btn must NOT open file picker when direct apply is available');
    assert.ok(iconBtnReport.removeCustomCalls >= 1);
    assert.deepEqual(iconBtnReport.settingsSetCalls, [{ appIcon: 'custom' }], 'direct apply from classic must call window.api.settings.set({ appIcon: "custom" })');
    assert.equal(iconBtnReport.feedbackVisible, '1');
    assert.equal(iconBtnReport.jadeTileActive, '1');
    assert.ok(iconBtnReport.iconPathAttr.endsWith('/icons/cyber-jade.png'), `expected exported cyber-jade.png path, got ${iconBtnReport.iconPathAttr}`);

    // Close Settings so the Jade Koi + teal smoked glass shine unobstructed
    await monitorSession.evaluate(`window.__setSettingsOpen(false)`);
    await new Promise((r) => setTimeout(r, 220));

    const jadeReport = await monitorSession.evaluate(`(() => {
      const html = document.documentElement;
      const img = document.querySelector('.orca-prism-custom-mascot-stage img.orca-custom-mascot-sprite');
      return {
        activeThemeId: window.__orcaPrism?.state?.activeThemeId || null,
        mascotMode: window.__orcaPrism?.state?.mascotMode || null,
        accent: getComputedStyle(html).getPropertyValue('--op-accent').trim(),
        turnHistoryCount: window.__orcaPrism?.state?.streamTelemetry?.turnHistory?.length || 0,
        imgExists: Boolean(img),
        imgComplete: Boolean(img?.complete),
        imgNaturalWidth: Number(img?.naturalWidth || 0),
        imgNaturalHeight: Number(img?.naturalHeight || 0),
        imgIsDataSvg: Boolean(img?.src?.startsWith('data:image/svg+xml;base64,')),
      };
    })()`);
    console.log('[smoke] Cyber-Jade hot-swap report:', JSON.stringify(jadeReport, null, 2));
    assert.equal(jadeReport.activeThemeId, 'cyber-jade');
    assert.equal(jadeReport.mascotMode, 'sprite-pack');
    assert.equal(jadeReport.accent.toUpperCase(), '#2DD4BF');
    assert.equal(jadeReport.turnHistoryCount, preThemeTurns, 'turnHistory must remain intact across multiple hot-swaps');
    assert.equal(jadeReport.imgExists, true);
    assert.equal(jadeReport.imgComplete, true);
    assert.ok(jadeReport.imgNaturalWidth > 0 && jadeReport.imgNaturalHeight > 0, 'Jade Koi SVG sprite must load cleanly');
    assert.equal(jadeReport.imgIsDataSvg, true);
    assert.ok(
      bridgeEvents.some((e) => e.type === 'set-theme' && e.themeId === 'cyber-jade'),
      'clicking cyber-jade in Settings must emit set-theme over __orcaPrismBridge'
    );

    const jadeShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
    fs.writeFileSync(SCREENSHOT_CYBER_JADE, Buffer.from(jadeShot.data, 'base64'));
    console.log(`[smoke] Saved cyber-jade theme screenshot to ${SCREENSHOT_CYBER_JADE}`);

    // Re-open Settings -> real human click on 'aurum-sovereign' -> verify black-gold palette, dual mascots, glow & ripple
    await monitorSession.evaluate(`window.__setSettingsOpen(true)`);
    await new Promise((r) => setTimeout(r, 220));
    await performHumanHoldClickOnThemeCard('aurum-sovereign');
    const afterAurumClickInSettings = await monitorSession.evaluate(`(() => ({
      activeThemeId: window.__orcaPrism?.state?.activeThemeId || null,
      mascotMode: window.__orcaPrism?.state?.mascotMode || null,
      interactionFx: window.__orcaPrism?.state?.interactionFx || null,
      aurumCardActive: document.querySelector('#orca-prism-settings-themes button.orca-st-card[data-theme-id="aurum-sovereign"]')?.getAttribute('data-active') || null,
      activePillText: document.querySelector('#orca-prism-settings-themes .orca-st-active-pill')?.textContent || '',
    }))()`);
    console.log('[smoke] After real human click on aurum-sovereign card:', JSON.stringify(afterAurumClickInSettings));
    assert.equal(afterAurumClickInSettings.activeThemeId, 'aurum-sovereign');
    assert.equal(afterAurumClickInSettings.mascotMode, 'pixel-custom');
    assert.equal(afterAurumClickInSettings.interactionFx, 'aurum-gild');
    assert.equal(afterAurumClickInSettings.aurumCardActive, '1');
    assert.ok(afterAurumClickInSettings.activePillText.includes('黑金纪元'));

    await monitorSession.evaluate(`window.__setSettingsOpen(false)`);
    await new Promise((r) => setTimeout(r, 240));

    const aurumReport = await monitorSession.evaluate(`((voidX, voidY) => {
      const html = document.documentElement;
      const htmlCs = getComputedStyle(html);
      const stage = document.querySelector('.orca-prism-custom-mascot-stage');
      const canvases = Array.from(stage?.querySelectorAll('canvas.orca-custom-mascot-canvas') || []);
      const actorMetrics = canvases.map((cv) => {
        const ctx = cv.getContext('2d');
        const data = ctx ? ctx.getImageData(0, 0, cv.width, cv.height).data : [];
        let nonZero = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i] > 10) nonZero += 1;
        return {
          id: cv.parentElement?.getAttribute('data-mascot-id'),
          nonZeroAlphaPixels: nonZero,
        };
      });
      const selBg = (sel) => {
        const el = document.querySelector(sel);
        return el ? getComputedStyle(el).backgroundColor : null;
      };
      const stack = document.elementsFromPoint(voidX, voidY)
        .filter((el) => el !== document.documentElement && el !== document.body && el.id !== 'orca-prism-backdrop' && el.id !== 'orca-prism-click-ripples' && !el.closest('#orca-prism-click-ripples'))
        .map((el) => ({ tag: el.tagName.toLowerCase(), bgColor: getComputedStyle(el).backgroundColor }));
      return {
        activeThemeId: window.__orcaPrism?.state?.activeThemeId || null,
        dataOrcaTheme: html.getAttribute('data-orca-prism-theme'),
        dataOrcaFx: html.getAttribute('data-orca-prism-fx'),
        mascotMode: window.__orcaPrism?.state?.mascotMode || null,
        accent: htmlCs.getPropertyValue('--op-accent').trim(),
        htmlBackgroundVar: htmlCs.getPropertyValue('--background').trim(),
        htmlAppCanvasVar: htmlCs.getPropertyValue('--app-canvas').trim(),
        webgl2Ripple: Boolean(window.__orcaPrism?.state?.webgl2Ripple),
        turnHistoryCount: window.__orcaPrism?.state?.streamTelemetry?.turnHistory?.length || 0,
        actorCount: actorMetrics.length,
        actorMetrics,
        userBubbleBg: selBg('[data-native-chat-root] .bg-chat-user-surface') || '',
        opaqueInStack: stack.filter((s) => s.bgColor !== 'rgba(0, 0, 0, 0)' && s.bgColor !== 'transparent'),
      };
    })(${chatVoidLayout.voidX}, ${chatVoidLayout.voidY})`);
    console.log('[smoke] Aurum Sovereign hot-swap report:', JSON.stringify(aurumReport, null, 2));
    assert.equal(aurumReport.activeThemeId, 'aurum-sovereign');
    assert.equal(aurumReport.dataOrcaTheme, 'aurum-sovereign');
    assert.equal(aurumReport.dataOrcaFx, 'aurum-gild');
    assert.equal(aurumReport.mascotMode, 'pixel-custom');
    assert.equal(aurumReport.accent.toUpperCase(), '#E8C468');
    assert.equal(aurumReport.htmlBackgroundVar.toUpperCase(), '#0A090D');
    assert.equal(aurumReport.htmlAppCanvasVar.toUpperCase(), '#0A090D');
    assert.equal(aurumReport.webgl2Ripple, true);
    assert.equal(aurumReport.turnHistoryCount, preThemeTurns);
    assert.equal(aurumReport.actorCount, 2, 'aurum-sovereign must render both aurum-tycoon and aurum-drone');
    assert.ok(aurumReport.actorMetrics[0].nonZeroAlphaPixels > 200, 'aurum-tycoon canvas must have painted pixels');
    assert.ok(aurumReport.actorMetrics[1].nonZeroAlphaPixels > 200, 'aurum-drone canvas must have painted pixels');
    assert.deepEqual(aurumReport.opaqueInStack, [], 'aurum-sovereign chat void must have zero opaque wrappers above backdrop');
    {
      const bgStr = String(aurumReport.userBubbleBg || '');
      const rgbMatch = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(bgStr);
      const srgbMatch = /color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/i.exec(bgStr);
      assert.ok(rgbMatch || srgbMatch, `Expected valid RGB or srgb() for .bg-chat-user-surface, got ${bgStr}`);
      const r = rgbMatch ? Number(rgbMatch[1]) : Number(srgbMatch[1]) * 255;
      const g = rgbMatch ? Number(rgbMatch[2]) : Number(srgbMatch[2]) * 255;
      const b = rgbMatch ? Number(rgbMatch[3]) : Number(srgbMatch[3]) * 255;
      assert.ok(!(Math.round(r) === 23 && Math.round(g) === 30 && Math.round(b) === 46), 'User bubble must not stay blue');
      assert.ok(r >= g && g > b, `Under aurum-sovereign, user bubble must shift to warm obsidian-gold (R >= G > B), got ${bgStr}`);
    }
    assert.ok(
      bridgeEvents.some((e) => e.type === 'set-theme' && e.themeId === 'aurum-sovereign'),
      'clicking aurum-sovereign in Settings must emit set-theme over __orcaPrismBridge'
    );

    const aurumBeforeShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
    const aurumBeforeBuf = Buffer.from(aurumBeforeShot.data, 'base64');
    fs.writeFileSync(SCREENSHOT_AURUM, aurumBeforeBuf);
    console.log(`[smoke] Saved aurum-sovereign theme screenshot to ${SCREENSHOT_AURUM}`);

    const aurumPng = decodePngRgba(aurumBeforeBuf);
    const aurumTopSample = samplePngRegionRgb(aurumPng, 0.62, 0.08, 0.76, 0.14);
    const aurumBottomSample = samplePngRegionRgb(aurumPng, 0.22, 0.93, 0.78, 0.965);
    console.log('[smoke] Aurum PNG gradient sampling:', JSON.stringify({ top: aurumTopSample, bottom: aurumBottomSample }));
    assert.ok(
      aurumBottomSample.r > aurumBottomSample.b + 10 && aurumBottomSample.g > aurumBottomSample.b + 6,
      `Aurum bottom composer glow must have champagne-gold hue (R,G > B), got R=${aurumBottomSample.r.toFixed(1)} G=${aurumBottomSample.g.toFixed(1)} B=${aurumBottomSample.b.toFixed(1)}`
    );
    assert.ok(
      aurumBottomSample.r > aurumTopSample.r + 12 && aurumBottomSample.luma > aurumTopSample.luma + 5,
      `Aurum bottom glow must fade upward into dark carbon void`
    );

    const aurumGlyphContrast = measurePngLocalContrast(
      aurumPng,
      chatVoidLayout.frac.x0,
      chatVoidLayout.frac.y0,
      chatVoidLayout.frac.x1,
      chatVoidLayout.frac.y1
    );
    console.log('[smoke] Aurum WebGL2 ASCII matrix contrast in open chat void:', JSON.stringify(aurumGlyphContrast));
    assert.ok(
      aurumGlyphContrast.maxLocalStep >= 2.0 && aurumGlyphContrast.contrastingEdges >= 6,
      `Aurum WebGL2 ASCII matrix must shine through chat pane (got ${JSON.stringify(aurumGlyphContrast)})`
    );

    await monitorSession.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: chatVoidLayout.voidX - 80,
      y: chatVoidLayout.voidY,
      button: 'none',
    });
    await sleep(25);
    await monitorSession.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x: chatVoidLayout.voidX,
      y: chatVoidLayout.voidY,
      button: 'left',
      clickCount: 1,
    });
    await monitorSession.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x: chatVoidLayout.voidX,
      y: chatVoidLayout.voidY,
      button: 'left',
      clickCount: 1,
    });
    await sleep(90);
    const aurumWavesActive = await monitorSession.evaluate(`Boolean(window.__orcaPrism?.state?.wavesActive)`);
    assert.equal(aurumWavesActive, true, 'Aurum WebGL2 wave field must excite on chat pointer click');
    const aurumAfterShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
    const aurumAfterPng = decodePngRgba(Buffer.from(aurumAfterShot.data, 'base64'));
    const aurumRippleDiff = diffPngRegion(
      aurumPng,
      aurumAfterPng,
      chatVoidLayout.frac.x0,
      chatVoidLayout.frac.y0,
      chatVoidLayout.frac.x1,
      chatVoidLayout.frac.y1
    );
    console.log('[smoke] Aurum chat void click ripple pixel delta:', JSON.stringify(aurumRippleDiff));
    assert.ok(
      aurumRippleDiff.changedPixels >= 20 && aurumRippleDiff.maxChannelDiff >= 6,
      `Aurum click ripple must visibly change chat viewport pixels (got ${JSON.stringify(aurumRippleDiff)})`
    );

    // Re-open Settings -> real human click on 'cyberpunk-2077' (Flagship APEX) -> verify Night City Tactical HUD, 4 L3 Edgerunners mascots, cyber-glitch FX & Sandevistan click VFX
    await monitorSession.evaluate(`window.__setSettingsOpen(true)`);
    await new Promise((r) => setTimeout(r, 220));
    await performHumanHoldClickOnThemeCard('cyberpunk-2077');
    const afterCyberpunkClickInSettings = await monitorSession.evaluate(`(() => ({
      activeThemeId: window.__orcaPrism?.state?.activeThemeId || null,
      mascotMode: window.__orcaPrism?.state?.mascotMode || null,
      interactionFx: window.__orcaPrism?.state?.interactionFx || null,
      clickEffect: window.__orcaPrism?.state?.clickEffect || null,
      composerFrame: window.__orcaPrism?.state?.composerFrame || null,
      cyberpunkCardActive: document.querySelector('#orca-prism-settings-themes button.orca-st-card[data-theme-id="cyberpunk-2077"]')?.getAttribute('data-active') || null,
      activePillText: document.querySelector('#orca-prism-settings-themes .orca-st-active-pill')?.textContent || '',
    }))()`);
    console.log('[smoke] After real human click on cyberpunk-2077 card:', JSON.stringify(afterCyberpunkClickInSettings));
    assert.equal(afterCyberpunkClickInSettings.activeThemeId, 'cyberpunk-2077');
    assert.equal(afterCyberpunkClickInSettings.mascotMode, 'sprite-pack');
    assert.equal(afterCyberpunkClickInSettings.interactionFx, 'cyber-glitch');
    assert.equal(afterCyberpunkClickInSettings.clickEffect, 'sandevistan-glitch');
    assert.equal(afterCyberpunkClickInSettings.composerFrame, 'nightcity-hud');
    assert.equal(afterCyberpunkClickInSettings.cyberpunkCardActive, '1');
    assert.ok(afterCyberpunkClickInSettings.activePillText.includes('赛博朋克 2077'));

    await monitorSession.evaluate(`window.__setSettingsOpen(false)`);
    await new Promise((r) => setTimeout(r, 260));

    const cyberpunkReport = await monitorSession.evaluate(`((voidX, voidY) => {
      const html = document.documentElement;
      const htmlCs = getComputedStyle(html);
      const comp = document.querySelector('.native-chat-composer-card');
      const compRect = comp?.getBoundingClientRect();
      const hud = document.getElementById('orca-prism-cyberpunk-hud');
      const hudRect = hud?.getBoundingClientRect();
      const hudCanvas = hud?.querySelector('canvas.orca-cp-hud-canvas');
      let hudNonZero = 0;
      let hudBorderNonZero = 0;
      let hudCenterInteriorPixels = 0;
      if (hudCanvas) {
        const ctx = hudCanvas.getContext('2d');
        const w = hudCanvas.width;
        const h = hudCanvas.height;
        const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
        const margin = Math.floor(17 * dpr);
        const fx = compRect && hudRect ? Math.round((compRect.left - hudRect.left) * dpr) : Math.round(48 * dpr);
        const fy = compRect && hudRect ? Math.round((compRect.top - hudRect.top) * dpr) : Math.round(30 * dpr);
        const fw = compRect ? Math.round(compRect.width * dpr) : 0;
        const fh = compRect ? Math.round(compRect.height * dpr) : 0;
        const data = ctx ? ctx.getImageData(0, 0, w, h).data : [];
        for (let y = 0; y < h; y += 1) {
          for (let x = 0; x < w; x += 1) {
            const a = data[(y * w + x) * 4 + 3];
            if (a > 6) {
              hudNonZero += 1;
              if (x < margin || x >= w - margin || y < margin || y >= h - margin) {
                hudBorderNonZero += 1;
              }
              if (
                fw > 0 && fh > 36 * dpr &&
                x >= fx + 18 * dpr && x <= fx + fw - 18 * dpr &&
                y >= fy + 14 * dpr && y <= fy + fh - 14 * dpr
              ) {
                hudCenterInteriorPixels += 1;
              }
            }
          }
        }
      }
      const stage = document.querySelector('.orca-prism-custom-mascot-stage');
      const sprites = Array.from(stage?.querySelectorAll('img.orca-custom-mascot-sprite') || []);
      const actorMetrics = sprites.map((img) => {
        const cs = getComputedStyle(img);
        const actor = img.parentElement;
        const ar = actor?.getBoundingClientRect();
        return {
          id: actor?.getAttribute('data-mascot-id'),
          complete: Boolean(img.complete),
          naturalWidth: img.naturalWidth || 0,
          naturalHeight: img.naturalHeight || 0,
          draggable: img.getAttribute('draggable'),
          imageRendering: cs.imageRendering,
          cx: ar ? Math.round(ar.left + ar.width * 0.5) : 0,
        };
      });
      const selBg = (sel) => {
        const el = document.querySelector(sel);
        return el ? getComputedStyle(el).backgroundColor : null;
      };
      const stack = document.elementsFromPoint(voidX, voidY)
        .filter((el) => el !== document.documentElement && el !== document.body && el.id !== 'orca-prism-backdrop' && el.id !== 'orca-prism-click-ripples' && !el.closest('#orca-prism-click-ripples') && el.id !== 'orca-prism-cyberpunk-hud' && !el.closest('#orca-prism-cyberpunk-hud'))
        .map((el) => ({ tag: el.tagName.toLowerCase(), bgColor: getComputedStyle(el).backgroundColor }));
      return {
        activeThemeId: window.__orcaPrism?.state?.activeThemeId || null,
        dataOrcaTheme: html.getAttribute('data-orca-prism-theme'),
        dataOrcaFx: html.getAttribute('data-orca-prism-fx'),
        dataClickFx: html.getAttribute('data-orca-prism-click-fx'),
        dataFrame: html.getAttribute('data-orca-prism-frame'),
        dataComposerFrame: html.getAttribute('data-orca-prism-composer-frame'),
        mascotMode: window.__orcaPrism?.state?.mascotMode || null,
        accent: htmlCs.getPropertyValue('--op-accent').trim(),
        accent2: htmlCs.getPropertyValue('--op-accent-2').trim(),
        htmlBackgroundVar: htmlCs.getPropertyValue('--background').trim(),
        htmlAppCanvasVar: htmlCs.getPropertyValue('--app-canvas').trim(),
        webgl2Ripple: Boolean(window.__orcaPrism?.state?.webgl2Ripple),
        turnHistoryCount: window.__orcaPrism?.state?.streamTelemetry?.turnHistory?.length || 0,
        actorCount: actorMetrics.length,
        actorMetrics,
        userBubbleBg: selBg('[data-native-chat-root] .bg-chat-user-surface') || '',
        opaqueInStack: stack.filter((s) => s.bgColor !== 'rgba(0, 0, 0, 0)' && s.bgColor !== 'transparent'),
        composerPrismAttr: comp?.getAttribute('data-ag-cs-prism-box') || null,
        composerRimCanvasCount: comp ? comp.querySelectorAll('.ag-cs-prism-rim-cv').length : -1,
        hudMounted: Boolean(hud),
        hudVisible: hud?.getAttribute('data-visible'),
        hudState: hud?.getAttribute('data-hud-state'),
        hudNonZeroPixels: hudNonZero,
        hudBorderNonZeroPixels: hudBorderNonZero,
        hudCenterInteriorPixels,
        hudDebug: window.__orcaPrism?.state?.cyberpunkHud || null,
        hudGlobal: window.__orcaCyberpunkHud?.getState?.() || null,
        clickFxMounted: Boolean(document.getElementById('orca-prism-cyberpunk-click-canvas')),
        clickFxGlobal: window.__orcaCyberpunkClickFx?.getState?.() || null,
        cpOrnVars: {
          bubbleTl: htmlCs.getPropertyValue('--orca-cp-bubble-orn-tl').trim(),
          bubbleBr: htmlCs.getPropertyValue('--orca-cp-bubble-orn-br').trim(),
          cardTl: htmlCs.getPropertyValue('--orca-cp-card-orn-tl').trim(),
          cardBr: htmlCs.getPropertyValue('--orca-cp-card-orn-br').trim(),
        },
        compRect: compRect ? { left: Math.round(compRect.left), top: Math.round(compRect.top), width: Math.round(compRect.width), height: Math.round(compRect.height) } : null,
      };
    })(${chatVoidLayout.voidX}, ${chatVoidLayout.voidY})`);
    console.log('[smoke] Cyberpunk 2077 Edgerunners Flagship report:', JSON.stringify(cyberpunkReport, null, 2));
    assert.equal(cyberpunkReport.activeThemeId, 'cyberpunk-2077');
    assert.equal(cyberpunkReport.dataOrcaTheme, 'cyberpunk-2077');
    assert.equal(cyberpunkReport.dataOrcaFx, 'cyber-glitch');
    assert.equal(cyberpunkReport.dataClickFx, 'sandevistan-glitch');
    assert.equal(cyberpunkReport.dataFrame, 'nightcity-hud');
    assert.equal(cyberpunkReport.dataComposerFrame, 'nightcity-hud');
    assert.equal(cyberpunkReport.mascotMode, 'sprite-pack');
    assert.equal(cyberpunkReport.accent.toUpperCase(), '#FCEE0A');
    assert.equal(cyberpunkReport.accent2.toUpperCase(), '#FF003C');
    assert.equal(cyberpunkReport.htmlBackgroundVar.toUpperCase(), '#0D0B16');
    assert.equal(cyberpunkReport.htmlAppCanvasVar.toUpperCase(), '#0D0B16');
    assert.equal(cyberpunkReport.webgl2Ripple, true);
    assert.equal(cyberpunkReport.turnHistoryCount, preThemeTurns);
    assert.equal(cyberpunkReport.actorCount, 4, 'cyberpunk-2077 default night-city must render all 4 L3 Night City companions');
    assert.deepEqual(
      cyberpunkReport.actorMetrics.map((m) => m.id),
      ['v-mercenary', 'johnny-silverhand', 'judy-alvarez', 'adam-smasher']
    );
    for (const m of cyberpunkReport.actorMetrics) {
      assert.equal(m.complete, true, `${m.id} must finish loading`);
      assert.ok(m.naturalWidth > 0 && m.naturalHeight > 0, `${m.id} PNG sprite must load cleanly`);
      assert.equal(m.imageRendering, 'auto', `${m.id} sprite must use image-rendering: auto`);
      assert.equal(m.draggable, 'false');
    }
    const cpCxs = [...cyberpunkReport.actorMetrics].map((m) => m.cx).sort((a, b) => a - b);
    for (let i = 0; i < cpCxs.length - 1; i += 1) {
      assert.ok(cpCxs[i + 1] - cpCxs[i] >= 60, `4 Night City mascots must not overlap: ${JSON.stringify(cpCxs)}`);
    }
    const cpCompCenterX = cyberpunkReport.compRect.left + cyberpunkReport.compRect.width * 0.5;
    const cpById = Object.fromEntries(cyberpunkReport.actorMetrics.map((m) => [m.id, m]));
    assert.ok(cpById['v-mercenary'].cx < cpCompCenterX - 60 && cpById['johnny-silverhand'].cx < cpCompCenterX - 60, 'left pair must avoid center HUD notch');
    assert.ok(cpById['judy-alvarez'].cx > cpCompCenterX + 60 && cpById['adam-smasher'].cx > cpCompCenterX + 60, 'right pair must avoid center HUD notch');
    assert.equal(cyberpunkReport.composerPrismAttr, null, 'nightcity-hud must suppress generic prism rim attribute on composer');
    assert.equal(cyberpunkReport.composerRimCanvasCount, 0, 'nightcity-hud must suppress generic prism rim canvas on composer');
    assert.equal(cyberpunkReport.hudMounted, true);
    assert.equal(cyberpunkReport.hudVisible, '1');
    assert.equal(cyberpunkReport.hudDebug?.bracketCount, 4);
    assert.equal(cyberpunkReport.hudDebug?.hudMode, 'nightcity-hud');
    assert.equal(cyberpunkReport.hudDebug?.chatOrnamentsReady, true);
    assert.equal(cyberpunkReport.hudGlobal?.chatOrnamentsReady, true);
    assert.ok(cyberpunkReport.hudNonZeroPixels > 120, 'Night City HUD canvas must paint chamfered corner brackets');
    assert.equal(cyberpunkReport.hudBorderNonZeroPixels, 0, 'Night City HUD canvas must have ZERO painted pixels in outer 17px border');
    assert.equal(cyberpunkReport.hudCenterInteriorPixels, 0, 'Night City HUD canvas must keep center typing interior clear');
    assert.equal(cyberpunkReport.clickFxMounted, true);
    assert.equal(cyberpunkReport.clickFxGlobal?.mounted, true);
    assert.equal(cyberpunkReport.clickFxGlobal?.renderMode, 'canvas-physics');
    assert.equal(cyberpunkReport.clickFxGlobal?.active, false, 'idle Sandevistan click FX must have active === false (0 idle CPU)');
    for (const [k, v] of Object.entries(cyberpunkReport.cpOrnVars)) {
      assert.ok(v.includes('data:image/png;base64,') && v.length > 300, `Cyberpunk chat ornament ${k} must contain real 2x PNG data URI`);
    }
    assert.deepEqual(cyberpunkReport.opaqueInStack, [], 'cyberpunk-2077 chat void must have zero opaque wrappers above backdrop');
    {
      const bgStr = String(cyberpunkReport.userBubbleBg || '');
      const rgbMatch = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(bgStr);
      const srgbMatch = /color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/i.exec(bgStr);
      assert.ok(rgbMatch || srgbMatch, `Expected valid RGB or srgb() for .bg-chat-user-surface, got ${bgStr}`);
      const r = rgbMatch ? Number(rgbMatch[1]) : Number(srgbMatch[1]) * 255;
      const g = rgbMatch ? Number(rgbMatch[2]) : Number(srgbMatch[2]) * 255;
      const b = rgbMatch ? Number(rgbMatch[3]) : Number(srgbMatch[3]) * 255;
      assert.ok(!(Math.round(r) === 23 && Math.round(g) === 30 && Math.round(b) === 46), 'User bubble must not stay native blue');
      assert.ok(b > g && r < 40 && b < 55, `Under cyberpunk-2077, user bubble must use Night City smoked cyberdeck tint (B > G), got ${bgStr}`);
    }
    assert.ok(
      bridgeEvents.some((e) => e.type === 'set-theme' && e.themeId === 'cyberpunk-2077'),
      'clicking cyberpunk-2077 in Settings must emit set-theme over __orcaPrismBridge'
    );

    const cyberpunkChatStyles = await monitorSession.evaluate(`(() => {
      const htmlCs = getComputedStyle(document.documentElement);
      const userBubble = document.querySelector('[data-native-chat-message-author="user"] > div.bg-chat-user-surface');
      const card = document.querySelector('.group\\\\/chat-card');
      const codeBlk = document.querySelector('[data-native-chat-code-block]');
      const mdH3 = document.querySelector('.native-chat-markdown h3');
      const mdStrong = document.querySelector('.native-chat-markdown strong');
      const mdCode = document.querySelector('.native-chat-markdown :not(pre) > code');
      const mdLink = document.querySelector('.native-chat-markdown a');
      return {
        boldVar: htmlCs.getPropertyValue('--chat-bold-foreground').trim(),
        linkVar: htmlCs.getPropertyValue('--chat-link').trim(),
        linkHoverVar: htmlCs.getPropertyValue('--orca-chat-link-hover').trim(),
        inlineCodeFgVar: htmlCs.getPropertyValue('--orca-chat-inline-code-fg').trim(),
        userBubbleOverflow: userBubble ? getComputedStyle(userBubble).overflow : '',
        userBubbleBeforeBg: userBubble ? getComputedStyle(userBubble, '::before').backgroundImage : '',
        userBubbleAfterBg: userBubble ? getComputedStyle(userBubble, '::after').backgroundImage : '',
        cardBg: card ? getComputedStyle(card).backgroundColor : '',
        cardBorder: card ? getComputedStyle(card).borderColor : '',
        cardOverflow: card ? getComputedStyle(card).overflow : '',
        cardBeforeBg: card ? getComputedStyle(card, '::before').backgroundImage : '',
        cardAfterBg: card ? getComputedStyle(card, '::after').backgroundImage : '',
        codeBg: codeBlk ? getComputedStyle(codeBlk).backgroundColor : '',
        codePreOverflowX: codeBlk?.querySelector('pre') ? getComputedStyle(codeBlk.querySelector('pre')).overflowX : '',
        h3Color: mdH3 ? getComputedStyle(mdH3).color : '',
        strongColor: mdStrong ? getComputedStyle(mdStrong).color : '',
        inlineCodeBg: mdCode ? getComputedStyle(mdCode).backgroundColor : '',
        linkColor: mdLink ? getComputedStyle(mdLink).color : '',
      };
    })()`);
    console.log('[smoke] Cyberpunk chat transcript styling:', JSON.stringify(cyberpunkChatStyles));
    assert.equal(cyberpunkChatStyles.boldVar.toUpperCase(), '#FFF59D');
    assert.equal(cyberpunkChatStyles.linkVar.toUpperCase(), '#00F0FF');
    assert.equal(cyberpunkChatStyles.linkHoverVar.toUpperCase(), '#FCEE0A');
    assert.equal(cyberpunkChatStyles.inlineCodeFgVar.toUpperCase(), '#7DF9FF');
    assert.equal(cyberpunkChatStyles.userBubbleOverflow, 'visible', 'cyberpunk-2077 user bubble must set overflow: visible');
    assert.ok(cyberpunkChatStyles.userBubbleBeforeBg.includes('data:image/png;base64,'));
    assert.ok(cyberpunkChatStyles.userBubbleAfterBg.includes('data:image/png;base64,'));
    assert.equal(cyberpunkChatStyles.cardOverflow, 'visible', 'cyberpunk-2077 .group/chat-card must set overflow: visible');
    assert.ok(cyberpunkChatStyles.cardBeforeBg.includes('data:image/png;base64,'));
    assert.ok(cyberpunkChatStyles.cardAfterBg.includes('data:image/png;base64,'));
    assert.notEqual(cyberpunkChatStyles.cardBg, 'rgba(0, 0, 0, 0)');
    assert.notEqual(cyberpunkChatStyles.h3Color, obsidianChatStyles.h3Color, 'cyberpunk h3 must differ from obsidian h3');
    assert.notEqual(cyberpunkChatStyles.strongColor, obsidianChatStyles.strongColor, 'cyberpunk strong must differ from obsidian strong');
    assert.notEqual(cyberpunkChatStyles.linkColor, obsidianChatStyles.linkColor, 'cyberpunk link must differ from obsidian link');
    assert.notEqual(cyberpunkChatStyles.inlineCodeBg, obsidianChatStyles.inlineCodeBg, 'cyberpunk inline code must differ from obsidian');

    const cyberpunkBeforeShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
    const cyberpunkBeforeBuf = Buffer.from(cyberpunkBeforeShot.data, 'base64');
    fs.writeFileSync(SCREENSHOT_CYBERPUNK, cyberpunkBeforeBuf);
    console.log(`[smoke] Saved cyberpunk-2077 theme screenshot to ${SCREENSHOT_CYBERPUNK}`);

    const cyberpunkPng = decodePngRgba(cyberpunkBeforeBuf);
    const cyberpunkTopSample = samplePngRegionRgb(cyberpunkPng, 0.62, 0.08, 0.76, 0.14);
    const cyberpunkBottomSample = samplePngRegionRgb(cyberpunkPng, 0.22, 0.93, 0.78, 0.965);
    const cyberpunkLeftBottomSample = samplePngRegionRgb(cyberpunkPng, 0.22, 0.90, 0.44, 0.965);
    const cyberpunkRightBottomSample = samplePngRegionRgb(cyberpunkPng, 0.58, 0.90, 0.80, 0.965);
    console.log('[smoke] Cyberpunk 2077 PNG gradient sampling:', JSON.stringify({
      top: cyberpunkTopSample,
      bottom: cyberpunkBottomSample,
      s1LeftBottom: cyberpunkLeftBottomSample,
      s2RightBottom: cyberpunkRightBottomSample,
    }));
    assert.ok(
      cyberpunkBottomSample.luma > cyberpunkTopSample.luma + 5 &&
        (cyberpunkBottomSample.b > cyberpunkTopSample.b + 8 ||
          cyberpunkBottomSample.g > cyberpunkTopSample.g + 8 ||
          cyberpunkBottomSample.r > cyberpunkTopSample.r + 8),
      `Cyberpunk bottom Night City glow must rise cleanly above dark wet-asphalt void`
    );
    assert.ok(
      cyberpunkRightBottomSample.r > cyberpunkTopSample.r + 10 &&
        cyberpunkRightBottomSample.r > cyberpunkRightBottomSample.g + 4,
      `Cyberpunk Night City lower-right must radiate Samurai Crimson warmth (R > G, got ${JSON.stringify(cyberpunkRightBottomSample)})`
    );

    const cyberpunkGlyphContrast = measurePngLocalContrast(
      cyberpunkPng,
      chatVoidLayout.frac.x0,
      chatVoidLayout.frac.y0,
      chatVoidLayout.frac.x1,
      chatVoidLayout.frac.y1
    );
    console.log('[smoke] Cyberpunk WebGL2 ASCII matrix contrast in open chat void:', JSON.stringify(cyberpunkGlyphContrast));
    assert.ok(
      cyberpunkGlyphContrast.maxLocalStep >= 2.0 && cyberpunkGlyphContrast.contrastingEdges >= 6,
      `Cyberpunk WebGL2 ASCII matrix must shine through chat pane (got ${JSON.stringify(cyberpunkGlyphContrast)})`
    );

    await monitorSession.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: chatVoidLayout.voidX - 80,
      y: chatVoidLayout.voidY,
      button: 'none',
    });
    await sleep(25);
    await monitorSession.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x: chatVoidLayout.voidX,
      y: chatVoidLayout.voidY,
      button: 'left',
      clickCount: 1,
    });
    await monitorSession.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x: chatVoidLayout.voidX,
      y: chatVoidLayout.voidY,
      button: 'left',
      clickCount: 1,
    });
    await sleep(75);
    const cyberpunkBurstState = await monitorSession.evaluate(`(() => ({
      wavesActive: Boolean(window.__orcaPrism?.state?.wavesActive),
      clickFx: window.__orcaCyberpunkClickFx?.getState?.() || null,
    }))()`);
    assert.equal(cyberpunkBurstState.wavesActive, true, 'Cyberpunk WebGL2 wave field must excite on chat pointer click');
    assert.equal(cyberpunkBurstState.clickFx?.active, true, 'Sandevistan click VFX must activate on click');
    assert.ok((cyberpunkBurstState.clickFx?.lastBurstParticles || 0) >= 24);
    const cyberpunkAfterShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
    const cyberpunkAfterPng = decodePngRgba(Buffer.from(cyberpunkAfterShot.data, 'base64'));
    const cyberpunkRippleDiff = diffPngRegion(
      cyberpunkPng,
      cyberpunkAfterPng,
      chatVoidLayout.frac.x0,
      chatVoidLayout.frac.y0,
      chatVoidLayout.frac.x1,
      chatVoidLayout.frac.y1
    );
    console.log('[smoke] Cyberpunk Sandevistan click VFX pixel delta:', JSON.stringify(cyberpunkRippleDiff));
    assert.ok(
      cyberpunkRippleDiff.changedPixels >= 20 && cyberpunkRippleDiff.maxChannelDiff >= 6,
      `Cyberpunk Sandevistan click VFX must visibly change chat viewport pixels (got ${JSON.stringify(cyberpunkRippleDiff)})`
    );
    await sleep(720);
    const cpIdleAfter = await monitorSession.evaluate(`window.__orcaCyberpunkClickFx?.getState?.() || null`);
    assert.equal(cpIdleAfter?.active, false, 'Sandevistan click VFX must return to 0 idle CPU once burst finishes');
    assert.equal(cpIdleAfter?.activeBurstCount, 0);

    // 4-Subtheme Cyberpunk 2077 Live Verification (Settings 4-pill strip, 4 frameArch silhouettes, 4 clickVariants, typography & contact sheets)
    const composeGridContactSheet = async (panels, cols, rows) => {
      const sheetEval = await monitorSession.send(
        'Runtime.evaluate',
        {
          expression: `(async (panels, cols, rows) => {
            const loadImg = (b64) => new Promise((resolve, reject) => {
              const img = new Image();
              img.onload = () => resolve(img);
              img.onerror = reject;
              img.src = 'data:image/png;base64,' + b64;
            });
            const imgs = await Promise.all(panels.map((p) => loadImg(p.b64)));
            const pad = 20;
            const labelH = 34;
            const pw = Math.max(...imgs.map((im) => im.width));
            const ph = Math.max(...imgs.map((im) => im.height));
            const cv = document.createElement('canvas');
            cv.width = cols * pw + (cols + 1) * pad;
            cv.height = rows * (ph + labelH) + (rows + 1) * pad;
            const ctx = cv.getContext('2d');
            ctx.fillStyle = '#07070B';
            ctx.fillRect(0, 0, cv.width, cv.height);
            ctx.font = 'bold 24px -apple-system, BlinkMacSystemFont, sans-serif';
            imgs.forEach((im, idx) => {
              const c = idx % cols;
              const r = Math.floor(idx / cols);
              const x = pad + c * (pw + pad);
              const y = pad + r * (ph + labelH + pad);
              ctx.fillStyle = '#F3EFE6';
              ctx.fillText(panels[idx].label, x + 6, y + 24);
              ctx.drawImage(im, x, y + labelH, pw, ph);
            });
            return cv.toDataURL('image/png');
          })(${JSON.stringify(panels)}, ${cols}, ${rows})`,
          returnByValue: true,
          awaitPromise: true,
        },
        12000
      );
      return String(sheetEval?.result?.value || '').replace(/^data:image\/png;base64,/, '');
    };

    await monitorSession.evaluate(`window.__setSettingsOpen(true)`);
    await sleep(220);
    const cpSettings4Layout = await monitorSession.evaluate(`(() => {
      const card = document.getElementById('orca-prism-settings-themes');
      const box = card?.querySelector('.orca-st-subtheme');
      if (box) box.scrollIntoView({ block: 'center', inline: 'nearest' });
      const pills = Array.from(box?.querySelectorAll('button.orca-st-subtheme-pill') || []);
      window.__cpPillBefore = pills[1] || null;
      window.__orcaPrism?.refresh?.();
      const pillsAfter = Array.from(box?.querySelectorAll('button.orca-st-subtheme-pill') || []);
      return {
        visible: Boolean(box && !box.hidden && box.getAttribute('data-visible') === '1'),
        motherTheme: box?.getAttribute('data-mother-theme') || null,
        pillIds: pills.map((p) => p.getAttribute('data-subtheme-id')),
        activeIds: pills.filter((p) => p.getAttribute('data-active') === '1').map((p) => p.getAttribute('data-subtheme-id')),
        sameNodesOnSync: pills.length === 4 && pills.every((p, idx) => p === pillsAfter[idx]),
        pill1Center: pills[1]
          ? { cx: Math.round(pills[1].getBoundingClientRect().left + pills[1].getBoundingClientRect().width / 2), cy: Math.round(pills[1].getBoundingClientRect().top + pills[1].getBoundingClientRect().height / 2) }
          : null,
      };
    })()`);
    console.log('[smoke] Cyberpunk 2077 Settings 4-pill strip report:', JSON.stringify(cpSettings4Layout));
    assert.equal(cpSettings4Layout.visible, true);
    assert.equal(cpSettings4Layout.motherTheme, 'cyberpunk-2077');
    assert.deepEqual(cpSettings4Layout.pillIds, ['night-city', 'edgerunners-1', 'edgerunners-2', 'phantom-liberty']);
    assert.deepEqual(cpSettings4Layout.activeIds, ['night-city']);
    assert.equal(cpSettings4Layout.sameNodesOnSync, true);
    await monitorSession.evaluate(`window.__setSettingsOpen(false)`);
    await sleep(220);

    const cpSubthemeSpecs = [
      {
        id: 'night-city',
        label: '1. Night City 2077 (Default) · RELIC // 2077 HUD · V / Johnny / Judy / Adam Smasher',
        frameArch: 'nightcity-base-hud',
        clickVariant: 'relic-malfunction',
        actors: ['v-mercenary', 'johnny-silverhand', 'judy-alvarez', 'adam-smasher'],
        closeupPath: '/tmp/cp2077-nightcity-closeup.png',
      },
      {
        id: 'edgerunners-1',
        label: '2. Edgerunners S1 · Sandevistan Spine HUD · David / Lucy / Rebecca / Maine',
        frameArch: 'edgerunners-s1-sandevistan',
        clickVariant: 'sandevistan-afterimage',
        actors: ['david-martinez', 'lucy-kushinada', 'rebecca', 'maine'],
        viaSettingsClick: true,
      },
      {
        id: 'edgerunners-2',
        label: '3. Edgerunners S2 · Broadcast REC Viewfinder · Weak / Talia / Drone / Netrunner',
        frameArch: 'edgerunners-s2-broadcast',
        clickVariant: 'broadcast-glitch-shutter',
        actors: ['weak-kingsley', 'talia-yang', 'holocam-drone', 'noir-netrunner'],
      },
      {
        id: 'phantom-liberty',
        label: '4. Phantom Liberty · FIA Blackwall Breach HUD · Songbird / Reed / Hansen / Chimera',
        frameArch: 'phantom-liberty-blackwall',
        clickVariant: 'blackwall-breach',
        actors: ['songbird', 'solomon-reed', 'kurt-hansen', 'chimera-mech'],
        closeupPath: '/tmp/cp2077-phantom-liberty-closeup.png',
      },
    ];

    const cpHudCanvasBefore = await monitorSession.evaluate(`(() => {
      window.__cpHudCanvas0 = document.getElementById('orca-prism-cyberpunk-hud')?.querySelector('canvas.orca-cp-hud-canvas') || null;
      return Boolean(window.__cpHudCanvas0);
    })()`);
    assert.equal(cpHudCanvasBefore, true);

    const cpSubReports = [];
    const cpFingerprints = {};
    const cp4Panels = [];

    for (const sp of cpSubthemeSpecs) {
      if (sp.viaSettingsClick) {
        await monitorSession.evaluate(`window.__setSettingsOpen(true)`);
        await sleep(220);
        const pillPt = await monitorSession.evaluate(`(() => {
          const box = document.querySelector('#orca-prism-settings-themes .orca-st-subtheme');
          if (box) box.scrollIntoView({ block: 'center', inline: 'nearest' });
          const btn = box?.querySelector('button.orca-st-subtheme-pill[data-subtheme-id="edgerunners-1"]') || null;
          window.__cpPillBefore = btn;
          if (!btn) return null;
          const r = btn.getBoundingClientRect();
          return { cx: Math.round(r.left + r.width / 2), cy: Math.round(r.top + r.height / 2) };
        })()`);
        assert.ok(pillPt, 'must locate edgerunners-1 pill inside Settings');
        const preCpBridgeLen = bridgeEvents.length;
        await monitorSession.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pillPt.cx, y: pillPt.cy, button: 'none' }, 3000);
        await monitorSession.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pillPt.cx, y: pillPt.cy, button: 'left', clickCount: 1 }, 3000);
        await sleep(80);
        const samePill = await monitorSession.evaluate(`window.__cpPillBefore === document.querySelector('#orca-prism-settings-themes button.orca-st-subtheme-pill[data-subtheme-id="edgerunners-1"]')`);
        assert.equal(samePill, true, 'cyberpunk subtheme pill must preserve DOM identity across pointer hold');
        await monitorSession.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pillPt.cx, y: pillPt.cy, button: 'left', clickCount: 1 }, 3000);
        await sleep(260);
        await monitorSession.evaluate(`delete window.__cpPillBefore;`);
        const cpBridgeEvs = bridgeEvents.slice(preCpBridgeLen).filter((e) => e && e.type === 'set-theme-subtheme');
        assert.ok(
          cpBridgeEvs.some((e) => e.themeId === 'cyberpunk-2077' && e.subthemeId === 'edgerunners-1'),
          'clicking edgerunners-1 pill must emit set-theme-subtheme over __orcaPrismBridge'
        );
        await monitorSession.evaluate(`window.__setSettingsOpen(false)`);
        await sleep(280);
      } else if (sp.id !== 'night-city') {
        await monitorSession.evaluate(`window.__orcaPrism?.applySubtheme?.(${JSON.stringify(sp.id)}, 'cyberpunk-2077')`);
        await sleep(280);
      }

      // Advance C1 continuous sim & inspect HUD, mascots, typography & fingerprint
      const rep = await monitorSession.evaluate(`(() => {
        window.__orcaCyberpunkHud?.advanceTime?.(50000);
        const beforeSnap = window.__orcaCyberpunkHud?.getState?.()?.motionSnapshot || null;
        window.__orcaCyberpunkHud?.setState?.({ streaming: true });
        window.__orcaCyberpunkHud?.advanceTime?.(16.7);
        const afterSnap = window.__orcaCyberpunkHud?.getState?.()?.motionSnapshot || null;
        window.__orcaCyberpunkHud?.setState?.({ streaming: false });

        const html = document.documentElement;
        const cs = getComputedStyle(html);
        const hud = document.getElementById('orca-prism-cyberpunk-hud');
        const hudCanvas = hud?.querySelector('canvas.orca-cp-hud-canvas');
        const comp = document.querySelector('.native-chat-composer-card');
        const cr = comp?.getBoundingClientRect();
        const hr = hud?.getBoundingClientRect();
        const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));

        let borderNonZero = 0;
        let interiorNonZero = 0;
        const fp = [];
        if (hudCanvas && cr && hr) {
          const ctx = hudCanvas.getContext('2d');
          const w = hudCanvas.width;
          const h = hudCanvas.height;
          const margin = Math.floor(17 * dpr);
          const fx = Math.round((cr.left - hr.left) * dpr);
          const fy = Math.round((cr.top - hr.top) * dpr);
          const fw = Math.round(cr.width * dpr);
          const fh = Math.round(cr.height * dpr);
          const data = ctx.getImageData(0, 0, w, h).data;
          for (let y = 0; y < h; y += 1) {
            for (let x = 0; x < w; x += 1) {
              const a = data[(y * w + x) * 4 + 3];
              if (a > 6) {
                if (x < margin || x >= w - margin || y < margin || y >= h - margin) borderNonZero += 1;
                if (x >= fx + 18 * dpr && x <= fx + fw - 18 * dpr && y >= fy + 14 * dpr && y <= fy + fh - 14 * dpr) interiorNonZero += 1;
              }
            }
          }
          for (let y = 0; y < h; y += 4) {
            for (let x = 0; x < w; x += 4) {
              const idx = (y * w + x) * 4;
              fp.push(data[idx], data[idx + 1], data[idx + 2], data[idx + 3]);
            }
          }
        }

        const stage = document.querySelector('.orca-prism-custom-mascot-stage');
        const mascots = Array.from(stage?.querySelectorAll('.orca-custom-mascot-actor') || []).map((el) => {
          const img = el.querySelector('img.orca-custom-mascot-sprite');
          const mr = el.getBoundingClientRect();
          return {
            id: el.getAttribute('data-mascot-id'),
            cx: Math.round(mr.left + mr.width * 0.5),
            loaded: Boolean(img && img.complete && img.naturalWidth > 0),
          };
        });

        const h3 = document.querySelector('.native-chat-markdown h3');
        const strong = document.querySelector('.native-chat-markdown strong');
        const inlineCode = document.querySelector('.native-chat-markdown :not(pre) > code');
        const link = document.querySelector('.native-chat-markdown a');
        const sendBtn = document.querySelector('.native-chat-composer-card button[data-variant="default"], button[data-slot="button"][data-variant="default"]');

        const chatPane = document.querySelector('[data-native-chat-root]')?.getBoundingClientRect();
        const clipX = Math.max(0, Math.round(cr.left) - 60);
        const clipY = Math.max(0, Math.round(cr.top) - 260);
        const clipW = Math.min(window.innerWidth - clipX, Math.round(cr.width) + 120);
        const clipH = Math.min(window.innerHeight - clipY, Math.round(cr.height) + 296);

        return {
          subthemeId: html.getAttribute('data-orca-prism-subtheme'),
          sameCanvas: hudCanvas === window.__cpHudCanvas0,
          frameArch: window.__orcaCyberpunkHud?.getState?.()?.frameArch || null,
          clickVariant: window.__orcaCyberpunkClickFx?.getState?.()?.clickVariant || null,
          borderNonZero,
          interiorNonZero,
          compCenterX: cr ? Math.round(cr.left + cr.width * 0.5) : 0,
          mascots,
          accent: cs.getPropertyValue('--op-accent').trim(),
          accent2: cs.getPropertyValue('--op-accent-2').trim(),
          h3Color: h3 ? getComputedStyle(h3).color : '',
          strongColor: strong ? getComputedStyle(strong).color : '',
          inlineCodeBg: inlineCode ? getComputedStyle(inlineCode).backgroundColor : '',
          inlineCodeFg: inlineCode ? getComputedStyle(inlineCode).color : '',
          linkColor: link ? getComputedStyle(link).color : '',
          btnBgImg: sendBtn ? getComputedStyle(sendBtn).backgroundImage : '',
          ornTl: cs.getPropertyValue('--orca-cp-bubble-orn-tl').trim(),
          beforeSnap,
          afterSnap,
          fp,
          clipBox: { x: clipX, y: clipY, width: clipW, height: clipH, scale: 2 },
          chatPaneWidth: chatPane ? Math.round(chatPane.width) : 0,
        };
      })()`);

      assert.equal(rep.subthemeId, sp.id);
      assert.equal(rep.sameCanvas, true, `${sp.id} must preserve HUD canvas across hot-swap for C1 continuity`);
      assert.equal(rep.frameArch, sp.frameArch);
      assert.equal(rep.clickVariant, sp.clickVariant);
      assert.equal(rep.borderNonZero, 0, `${sp.id} must have 0 outer 17px border pixels`);
      assert.equal(rep.interiorNonZero, 0, `${sp.id} must have 0 center interior pixels`);
      assert.deepEqual(rep.mascots.map((m) => m.id), sp.actors);
      for (const m of rep.mascots) {
        assert.equal(m.loaded, true, `${sp.id} mascot ${m.id} must load`);
        assert.ok(Math.abs(m.cx - rep.compCenterX) >= 45, `${sp.id} mascot ${m.id} must clear top-center crest`);
      }
      assert.ok(rep.ornTl.includes('data:image/png;base64,'));
      for (const pk of ['breathPhase', 'sweepPhase', 'glitchClock', 'spinePhase', 'tallyPhase', 'breachPhase']) {
        const dp = rep.afterSnap[pk] - rep.beforeSnap[pk];
        assert.ok(dp >= 0 && dp < 0.16, `${sp.id}.${pk} jumped across C1 step (${rep.beforeSnap[pk]} -> ${rep.afterSnap[pk]})`);
      }

      // Real click burst check per variant
      await monitorSession.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: chatVoidLayout.voidX, y: chatVoidLayout.voidY, button: 'left', clickCount: 1 }, 3000);
      await monitorSession.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: chatVoidLayout.voidX, y: chatVoidLayout.voidY, button: 'left', clickCount: 1 }, 3000);
      await sleep(75);
      const clickCheck = await monitorSession.evaluate(`window.__orcaCyberpunkClickFx?.getState?.() || null`);
      assert.equal(clickCheck?.active, true, `${sp.id} click burst must activate`);
      assert.equal(clickCheck?.clickVariant, sp.clickVariant);
      await sleep(720);

      cpFingerprints[sp.id] = rep.fp;
      cpSubReports.push({
        id: sp.id,
        frameArch: rep.frameArch,
        clickVariant: rep.clickVariant,
        accent: rep.accent,
        accent2: rep.accent2,
        h3Color: rep.h3Color,
        strongColor: rep.strongColor,
        inlineCodeBg: rep.inlineCodeBg,
        inlineCodeFg: rep.inlineCodeFg,
        linkColor: rep.linkColor,
        btnBgImg: rep.btnBgImg,
        ornTl: rep.ornTl,
      });

      const shot = await monitorSession.send('Page.captureScreenshot', { format: 'png', clip: rep.clipBox }, 8000);
      const buf = Buffer.from(shot.data, 'base64');
      if (sp.closeupPath) {
        fs.writeFileSync(sp.closeupPath, buf);
        console.log(`[smoke] Saved 2x close-up to ${sp.closeupPath}`);
      }
      cp4Panels.push({ label: sp.label, b64: shot.data });
    }

    await monitorSession.evaluate(`delete window.__cpHudCanvas0;`);
    console.log('[smoke] Cyberpunk 2077 4-subtheme matrix:', JSON.stringify(cpSubReports.map(({ ornTl, ...rest }) => rest), null, 2));

    // Verify all 4 subthemes are distinct in palette, typography, chat ornaments & HUD pixels
    assert.equal(new Set(cpSubReports.map((r) => r.accent + '|' + r.accent2)).size, 4, 'all 4 Cyberpunk subthemes must have distinct accent pairs');
    assert.equal(new Set(cpSubReports.map((r) => r.inlineCodeBg)).size, 4, 'all 4 Cyberpunk subthemes must have distinct inline code bg');
    assert.equal(new Set(cpSubReports.map((r) => r.inlineCodeFg)).size, 4, 'all 4 Cyberpunk subthemes must have distinct inline code fg');
    assert.equal(new Set(cpSubReports.map((r) => r.btnBgImg)).size, 4, 'all 4 Cyberpunk subthemes must have distinct primary button gradients');
    assert.equal(new Set(cpSubReports.map((r) => r.ornTl)).size, 4, 'all 4 Cyberpunk subthemes must render distinct 2x chat ornaments');

    for (let i = 0; i < cpSubthemeSpecs.length; i += 1) {
      for (let j = i + 1; j < cpSubthemeSpecs.length; j += 1) {
        const aId = cpSubthemeSpecs[i].id;
        const bId = cpSubthemeSpecs[j].id;
        const fpA = cpFingerprints[aId];
        const fpB = cpFingerprints[bId];
        const len = Math.min(fpA.length, fpB.length);
        let diffPx = 0;
        let activePx = 0;
        for (let k = 0; k < len; k += 4) {
          const aA = fpA[k + 3];
          const aB = fpB[k + 3];
          if (aA > 10 || aB > 10) {
            activePx += 1;
            if (Math.abs(aA - aB) > 16 || Math.abs(fpA[k] - fpB[k]) > 24 || Math.abs(fpA[k + 1] - fpB[k + 1]) > 24 || Math.abs(fpA[k + 2] - fpB[k + 2]) > 24) {
              diffPx += 1;
            }
          }
        }
        const diffFrac = activePx > 0 ? diffPx / activePx : 0;
        assert.ok(diffFrac >= 0.35, `HUD canvas silhouettes ${aId} vs ${bId} must differ clearly (diffFrac=${diffFrac.toFixed(3)})`);
      }
    }

    // Compose 2x2 4-panel comparison sheet (/tmp/cp2077-subthemes-4panel.png) & S1 vs S2 comparison (/tmp/cp2077-edgerunners-s1-s2-closeup.png)
    const cp4GridB64 = await composeGridContactSheet(cp4Panels, 2, 2);
    assert.ok(cp4GridB64.length > 2000);
    fs.writeFileSync('/tmp/cp2077-subthemes-4panel.png', Buffer.from(cp4GridB64, 'base64'));
    console.log('[smoke] Saved 4-panel Cyberpunk comparison sheet to /tmp/cp2077-subthemes-4panel.png');

    const cpS1S2B64 = await composeGridContactSheet([cp4Panels[1], cp4Panels[2]], 2, 1);
    assert.ok(cpS1S2B64.length > 2000);
    fs.writeFileSync('/tmp/cp2077-edgerunners-s1-s2-closeup.png', Buffer.from(cpS1S2B64, 'base64'));
    console.log('[smoke] Saved Edgerunners S1 vs S2 close-up comparison to /tmp/cp2077-edgerunners-s1-s2-closeup.png');

    // Restore night-city default cleanly
    await monitorSession.evaluate(`window.__orcaPrism?.applySubtheme?.('night-city', 'cyberpunk-2077')`);
    await sleep(180);

    // Re-open Settings -> real human click on 'bloodborne' (Flagship APEX) -> verify Yharnam Gothic Altar, rim suppression, blood-rune-slash click VFX, dual mascots & Paleblood mist
    await monitorSession.evaluate(`window.__setSettingsOpen(true)`);
    await new Promise((r) => setTimeout(r, 220));
    await performHumanHoldClickOnThemeCard('bloodborne');
    const afterBloodborneClickInSettings = await monitorSession.evaluate(`(() => ({
      activeThemeId: window.__orcaPrism?.state?.activeThemeId || null,
      mascotMode: window.__orcaPrism?.state?.mascotMode || null,
      interactionFx: window.__orcaPrism?.state?.interactionFx || null,
      clickEffect: window.__orcaPrism?.state?.clickEffect || null,
      composerFrame: window.__orcaPrism?.state?.composerFrame || null,
      bloodborneCardActive: document.querySelector('#orca-prism-settings-themes button.orca-st-card[data-theme-id="bloodborne"]')?.getAttribute('data-active') || null,
      activePillText: document.querySelector('#orca-prism-settings-themes .orca-st-active-pill')?.textContent || '',
    }))()`);
    console.log('[smoke] After real human click on bloodborne card:', JSON.stringify(afterBloodborneClickInSettings));
    assert.equal(afterBloodborneClickInSettings.activeThemeId, 'bloodborne');
    assert.equal(afterBloodborneClickInSettings.mascotMode, 'sprite-pack');
    assert.equal(afterBloodborneClickInSettings.interactionFx, 'paleblood-hunt');
    assert.equal(afterBloodborneClickInSettings.clickEffect, 'blood-rune-slash');
    assert.equal(afterBloodborneClickInSettings.composerFrame, 'yharnam-altar');
    assert.equal(afterBloodborneClickInSettings.bloodborneCardActive, '1');
    assert.ok(afterBloodborneClickInSettings.activePillText.includes('血源诅咒'));

    await monitorSession.evaluate(`window.__setSettingsOpen(false)`);
    await new Promise((r) => setTimeout(r, 260));

    const bloodborneReport = await monitorSession.evaluate(`((voidX, voidY) => {
      const html = document.documentElement;
      const htmlCs = getComputedStyle(html);
      const comp = document.querySelector('.native-chat-composer-card');
      const compRect = comp?.getBoundingClientRect();
      const altar = document.getElementById('orca-prism-composer-altar');
      const altarRect = altar?.getBoundingClientRect();
      const altarCanvas = altar?.querySelector('canvas.orca-bb-altar-canvas');
      let altarNonZero = 0;
      let altarBorderNonZero = 0;
      let altarCornerCoilingPixels = 0;
      let altarCenterInteriorPixels = 0;
      if (altarCanvas) {
        const ctx = altarCanvas.getContext('2d');
        const w = altarCanvas.width;
        const h = altarCanvas.height;
        const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 2), 3);
        const margin = Math.floor(17 * dpr);
        const fx = compRect && altarRect ? Math.round((compRect.left - altarRect.left) * dpr) : Math.round(78 * dpr);
        const fy = compRect && altarRect ? Math.round((compRect.top - altarRect.top) * dpr) : Math.round(50 * dpr);
        const fw = compRect ? Math.round(compRect.width * dpr) : 0;
        const fh = compRect ? Math.round(compRect.height * dpr) : 0;
        const data = ctx ? ctx.getImageData(0, 0, w, h).data : [];
        for (let y = 0; y < h; y += 1) {
          for (let x = 0; x < w; x += 1) {
            const a = data[(y * w + x) * 4 + 3];
            if (a > 6) {
              altarNonZero += 1;
              if (x < margin || x >= w - margin || y < margin || y >= h - margin) {
                altarBorderNonZero += 1;
              }
              if (
                fw > 0 && fh > 0 &&
                (
                  (x >= fx - 2 * dpr && x <= fx + 18 * dpr && y >= fy + fh - 14 * dpr && y <= fy + fh + 4 * dpr) ||
                  (x >= fx - 2 * dpr && x <= fx + 22 * dpr && y >= fy - 4 * dpr && y <= fy + 12 * dpr) ||
                  (x >= fx + fw - 18 * dpr && x <= fx + fw + 2 * dpr && y >= fy + fh - 14 * dpr && y <= fy + fh + 4 * dpr)
                )
              ) {
                altarCornerCoilingPixels += 1;
              }
              if (
                fw > 0 && fh > 36 * dpr &&
                x >= fx + fw * 0.25 && x <= fx + fw * 0.75 &&
                y >= fy + 16 * dpr && y <= fy + fh - 16 * dpr
              ) {
                altarCenterInteriorPixels += 1;
              }
            }
          }
        }
      }
      const stage = document.querySelector('.orca-prism-custom-mascot-stage');
      const sprites = Array.from(stage?.querySelectorAll('img.orca-custom-mascot-sprite') || []);
      const actorMetrics = sprites.map((img) => {
        const cs = getComputedStyle(img);
        const actor = img.parentElement;
        const ar = actor?.getBoundingClientRect();
        const lanternGlow = actor?.querySelector('.orca-bb-lantern-glow');
        const greatOneGlow = actor?.querySelector('.orca-bb-great-one-glow');
        return {
          id: actor?.getAttribute('data-mascot-id'),
          actorAttr: actor?.getAttribute('data-mascot-actor'),
          complete: Boolean(img.complete),
          naturalWidth: img.naturalWidth || 0,
          naturalHeight: img.naturalHeight || 0,
          draggable: img.getAttribute('draggable'),
          imageRendering: cs.imageRendering,
          filter: cs.filter,
          overflow: actor ? getComputedStyle(actor).overflow : '',
          cx: ar ? Math.round(ar.left + ar.width * 0.5) : 0,
          hasLanternGlow: Boolean(lanternGlow),
          lanternGlowBg: lanternGlow ? getComputedStyle(lanternGlow).backgroundImage : '',
          hasGreatOneGlow: Boolean(greatOneGlow),
        };
      });
      const selBg = (sel) => {
        const el = document.querySelector(sel);
        return el ? getComputedStyle(el).backgroundColor : null;
      };
      const stack = document.elementsFromPoint(voidX, voidY)
        .filter((el) => el !== document.documentElement && el !== document.body && el.id !== 'orca-prism-backdrop' && el.id !== 'orca-prism-click-ripples' && !el.closest('#orca-prism-click-ripples') && el.id !== 'orca-prism-composer-altar' && !el.closest('#orca-prism-composer-altar'))
        .map((el) => ({ tag: el.tagName.toLowerCase(), bgColor: getComputedStyle(el).backgroundColor }));
      return {
        activeThemeId: window.__orcaPrism?.state?.activeThemeId || null,
        dataOrcaTheme: html.getAttribute('data-orca-prism-theme'),
        dataOrcaFx: html.getAttribute('data-orca-prism-fx'),
        dataClickFx: html.getAttribute('data-orca-prism-click-fx'),
        dataComposerFrame: html.getAttribute('data-orca-prism-composer-frame'),
        mascotMode: window.__orcaPrism?.state?.mascotMode || null,
        accent: htmlCs.getPropertyValue('--op-accent').trim(),
        accent2: htmlCs.getPropertyValue('--op-accent-2').trim(),
        htmlBackgroundVar: htmlCs.getPropertyValue('--background').trim(),
        webgl2Ripple: Boolean(window.__orcaPrism?.state?.webgl2Ripple),
        turnHistoryCount: window.__orcaPrism?.state?.streamTelemetry?.turnHistory?.length || 0,
        actorCount: actorMetrics.length,
        actorMetrics,
        userBubbleBg: selBg('[data-native-chat-root] .bg-chat-user-surface') || '',
        opaqueInStack: stack.filter((s) => s.bgColor !== 'rgba(0, 0, 0, 0)' && s.bgColor !== 'transparent'),
        composerPrismAttr: comp?.getAttribute('data-ag-cs-prism-box') || null,
        composerRimCanvasCount: comp ? comp.querySelectorAll('.ag-cs-prism-rim-cv').length : -1,
        altarMounted: Boolean(altar),
        altarVisible: altar?.getAttribute('data-visible'),
        altarState: altar?.getAttribute('data-altar-state'),
        altarCorners: altar ? altar.querySelectorAll('.orca-bb-altar-corner').length : 0,
        altarRune: Boolean(altar?.querySelector('.orca-bb-altar-rune-glyph')),
        altarNonZeroPixels: altarNonZero,
        altarBorderNonZeroPixels: altarBorderNonZero,
        altarCornerCoilingPixels,
        altarCenterInteriorPixels,
        altarDebug: window.__orcaPrism?.state?.composerAltar || null,
        chatOrnamentsReady: Boolean(window.__orcaComposerAltar?.getState?.()?.chatOrnamentsReady),
        bbOrnVars: {
          bubbleTl: htmlCs.getPropertyValue('--orca-bb-bubble-orn-tl').trim(),
          bubbleBr: htmlCs.getPropertyValue('--orca-bb-bubble-orn-br').trim(),
          cardTl: htmlCs.getPropertyValue('--orca-bb-card-orn-tl').trim(),
          cardBr: htmlCs.getPropertyValue('--orca-bb-card-orn-br').trim(),
        },
        compRect: compRect ? { left: Math.round(compRect.left), top: Math.round(compRect.top), width: Math.round(compRect.width), height: Math.round(compRect.height) } : null,
      };
    })(${chatVoidLayout.voidX}, ${chatVoidLayout.voidY})`);
    console.log('[smoke] Bloodborne Flagship report:', JSON.stringify(bloodborneReport, null, 2));
    assert.equal(bloodborneReport.activeThemeId, 'bloodborne');
    assert.equal(bloodborneReport.dataOrcaTheme, 'bloodborne');
    assert.equal(bloodborneReport.dataOrcaFx, 'paleblood-hunt');
    assert.equal(bloodborneReport.dataClickFx, 'blood-rune-slash');
    assert.equal(bloodborneReport.dataComposerFrame, 'yharnam-altar');
    assert.equal(bloodborneReport.mascotMode, 'sprite-pack');
    assert.equal(bloodborneReport.accent.toUpperCase(), '#B81D2B');
    assert.equal(bloodborneReport.accent2.toUpperCase(), '#C4A470');
    assert.equal(bloodborneReport.htmlBackgroundVar.toUpperCase(), '#0C0B10');
    assert.equal(bloodborneReport.webgl2Ripple, true);
    assert.equal(bloodborneReport.turnHistoryCount, preThemeTurns);
    assert.equal(bloodborneReport.actorCount, 4, 'bloodborne must render all 4 L3 companions (plain-doll, great-one, dream-messenger, yharnam-hunter)');
    assert.deepEqual(
      bloodborneReport.actorMetrics.map((m) => m.id),
      ['plain-doll', 'great-one', 'dream-messenger', 'yharnam-hunter']
    );
    for (const m of bloodborneReport.actorMetrics) {
      assert.equal(m.complete, true, `${m.id} must finish loading`);
      assert.ok(m.naturalWidth > 0 && m.naturalHeight > 0, `${m.id} PNG sprite must load cleanly`);
      assert.equal(m.imageRendering, 'auto', `${m.id} painted sprite must use smooth image-rendering: auto`);
      assert.equal(m.draggable, 'false');
      assert.ok(m.filter.includes('drop-shadow'), `${m.id} sprite must render grounded contact drop-shadow`);
      assert.equal(m.overflow, 'visible', `${m.id} actor container must allow unclipped glow overflow`);
    }
    const bbCxs = [...bloodborneReport.actorMetrics].map((m) => m.cx).sort((a, b) => a - b);
    for (let i = 0; i < bbCxs.length - 1; i += 1) {
      assert.ok(bbCxs[i + 1] - bbCxs[i] >= 60, `4 Bloodborne mascots must not overlap: ${JSON.stringify(bbCxs)}`);
    }
    const compCenterX = bloodborneReport.compRect.left + bloodborneReport.compRect.width * 0.5;
    const bbById = Object.fromEntries(bloodborneReport.actorMetrics.map((m) => [m.id, m]));
    assert.ok(bbById['plain-doll'].cx < compCenterX - 60 && bbById['great-one'].cx < compCenterX - 60, 'left pair must avoid center Hunter Mark crest');
    assert.ok(bbById['dream-messenger'].cx > compCenterX + 60 && bbById['yharnam-hunter'].cx > compCenterX + 60, 'right pair must avoid center Hunter Mark crest');
    assert.equal(bbById['dream-messenger'].hasLanternGlow, true, 'dream-messenger must mount optical lantern glow layer');
    assert.ok(bbById['dream-messenger'].lanternGlowBg.includes('radial-gradient'), 'dream-messenger lantern glow must render multi-stop radial-gradient bloom');
    assert.equal(bbById['great-one'].hasGreatOneGlow, true, 'great-one must mount cosmic paleblood-violet aura glint');
    assert.equal(bloodborneReport.chatOrnamentsReady, true, 'window.__orcaComposerAltar.getState().chatOrnamentsReady must be true');
    for (const [k, v] of Object.entries(bloodborneReport.bbOrnVars)) {
      assert.ok(v.includes('data:image/png;base64,') && v.length > 500, `Bloodborne chat ornament ${k} must contain real 2x PNG data URI`);
    }
    assert.deepEqual(bloodborneReport.opaqueInStack, [], 'bloodborne chat void must have zero opaque wrappers above backdrop');
    assert.equal(bloodborneReport.composerPrismAttr, null, 'bloodborne must suppress generic prism rim attribute on composer');
    assert.equal(bloodborneReport.composerRimCanvasCount, 0, 'bloodborne must suppress generic prism rim canvas on composer');
    assert.equal(bloodborneReport.altarMounted, true, 'bloodborne must mount #orca-prism-composer-altar');
    assert.equal(bloodborneReport.altarVisible, '1');
    assert.equal(bloodborneReport.altarCorners, 4);
    assert.equal(bloodborneReport.altarRune, true);
    assert.ok(bloodborneReport.altarNonZeroPixels > 120, 'Yharnam altar perimeter canvas must paint volumetric Eldritch tentacles');
    assert.equal(bloodborneReport.altarBorderNonZeroPixels, 0, 'Yharnam altar canvas must have ZERO painted pixels in outer 17px border (zero fog/tentacle clipping)');
    assert.ok(bloodborneReport.altarCornerCoilingPixels > 40, 'Yharnam altar canvas must paint over-rim coiling tentacles & blood along composer corners');
    assert.equal(bloodborneReport.altarCenterInteriorPixels, 0, 'Yharnam altar canvas must keep center typing interior completely clear');
    assert.ok((bloodborneReport.altarDebug?.tentacleCount || 0) >= 4, 'Yharnam altar must render >= 4 Eldritch Great One tentacles');
    assert.equal(bloodborneReport.altarDebug?.tentacleCount, 6);
    assert.equal(bloodborneReport.altarDebug?.coilingMode, 'wrapped');
    assert.equal(bloodborneReport.altarDebug?.animating, true, 'Yharnam altar must actively animate in rest state');
    assert.ok((bloodborneReport.altarDebug?.bloodDropCount || 0) >= 4, 'Yharnam altar must expose >= 4 arterial blood drops');
    assert.ok((bloodborneReport.altarDebug?.rivuletCount || 0) >= 12, 'Yharnam altar must expose creeping oxblood rivulets');
    assert.equal(bloodborneReport.altarDebug?.rect?.width, bloodborneReport.compRect?.width);

    const bloodborneChatStyles = await monitorSession.evaluate(`(() => {
      const html = document.documentElement;
      const htmlCs = getComputedStyle(html);
      const userBubble = document.querySelector('[data-native-chat-message-author="user"] > div.bg-chat-user-surface');
      const card = document.querySelector('.group\\\\/chat-card');
      const codeBlk = document.querySelector('[data-native-chat-code-block]');
      const mdH3 = document.querySelector('.native-chat-markdown h3');
      const mdStrong = document.querySelector('.native-chat-markdown strong');
      const mdCode = document.querySelector('.native-chat-markdown :not(pre) > code');
      const mdLink = document.querySelector('.native-chat-markdown a');
      const mdQuote = document.querySelector('.native-chat-markdown blockquote');
      const chatCanvas = document.getElementById('orca-prism-blood-chat-canvas');
      const chatState = window.__orcaBloodChatTentacles?.getState?.() || null;
      let chatNonZeroPixels = 0;
      let chatInteriorPixels = 0;
      let chatOutsideClipPixels = 0;
      if (chatCanvas && chatState?.clipRect) {
        const ctx = chatCanvas.getContext('2d');
        const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 2), 3);
        const w = chatCanvas.width;
        const h = chatCanvas.height;
        const data = ctx ? ctx.getImageData(0, 0, w, h).data : [];
        const clip = chatState.clipRect;
        const boxes = [userBubble, card, codeBlk].filter(Boolean).map((el) => el.getBoundingClientRect());
        for (let y = 0; y < h; y += 2) {
          const ly = y / dpr;
          for (let x = 0; x < w; x += 2) {
            const a = data[(y * w + x) * 4 + 3];
            if (a <= 6) continue;
            chatNonZeroPixels += 1;
            const lx = x / dpr;
            if (lx < clip.left - 1 || lx > clip.right + 1 || ly < clip.top - 1 || ly > clip.bottom + 1) {
              chatOutsideClipPixels += 1;
            }
            for (const b of boxes) {
              if (lx >= b.left + 12 && lx <= b.right - 12 && ly >= b.top + 10 && ly <= b.bottom - 10) {
                chatInteriorPixels += 1;
              }
            }
          }
        }
      }
      return {
        boldVar: htmlCs.getPropertyValue('--chat-bold-foreground').trim(),
        linkVar: htmlCs.getPropertyValue('--chat-link').trim(),
        linkHoverVar: htmlCs.getPropertyValue('--orca-chat-link-hover').trim(),
        inlineCodeFgVar: htmlCs.getPropertyValue('--chat-inline-code-foreground').trim(),
        liveChatAttr: html.getAttribute('data-orca-bb-live-chat-tentacles'),
        chatCanvasMounted: Boolean(chatCanvas),
        chatCanvasZ: chatCanvas ? getComputedStyle(chatCanvas).zIndex : '',
        chatState,
        chatNonZeroPixels,
        chatInteriorPixels,
        chatOutsideClipPixels,
        userBubbleBg: userBubble ? getComputedStyle(userBubble).backgroundColor : '',
        userBubbleBorder: userBubble ? getComputedStyle(userBubble).borderColor : '',
        userBubbleOverflow: userBubble ? getComputedStyle(userBubble).overflow : '',
        userBubbleBeforeContent: userBubble ? getComputedStyle(userBubble, '::before').content : '',
        userBubbleAfterContent: userBubble ? getComputedStyle(userBubble, '::after').content : '',
        cardBg: card ? getComputedStyle(card).backgroundColor : '',
        cardBorder: card ? getComputedStyle(card).borderColor : '',
        cardOverflow: card ? getComputedStyle(card).overflow : '',
        cardBeforeContent: card ? getComputedStyle(card, '::before').content : '',
        cardAfterContent: card ? getComputedStyle(card, '::after').content : '',
        codeBg: codeBlk ? getComputedStyle(codeBlk).backgroundColor : '',
        codePreOverflowX: codeBlk?.querySelector('pre') ? getComputedStyle(codeBlk.querySelector('pre')).overflowX : '',
        h3Color: mdH3 ? getComputedStyle(mdH3).color : '',
        strongColor: mdStrong ? getComputedStyle(mdStrong).color : '',
        inlineCodeBg: mdCode ? getComputedStyle(mdCode).backgroundColor : '',
        linkColor: mdLink ? getComputedStyle(mdLink).color : '',
        quoteBorder: mdQuote ? getComputedStyle(mdQuote).borderLeftColor : '',
      };
    })()`);
    console.log('[smoke] Bloodborne chat transcript styling:', JSON.stringify(bloodborneChatStyles));
    assert.equal(bloodborneChatStyles.boldVar.toUpperCase(), '#F4D6A4');
    assert.equal(bloodborneChatStyles.linkVar.toUpperCase(), '#E28D80');
    assert.equal(bloodborneChatStyles.inlineCodeFgVar.toUpperCase(), '#F2C8BC');
    assert.equal(bloodborneChatStyles.liveChatAttr, '1', 'bloodborne must stamp data-orca-bb-live-chat-tentacles="1" when live tentacles are active');
    assert.equal(bloodborneChatStyles.chatCanvasMounted, true, 'bloodborne must mount #orca-prism-blood-chat-canvas');
    assert.equal(bloodborneChatStyles.chatCanvasZ, '2', '#orca-prism-blood-chat-canvas must sit above #root (z:1) and below altar (z:3) and popovers');
    assert.equal(bloodborneChatStyles.chatState?.visible, true);
    assert.equal(bloodborneChatStyles.chatState?.animating, true);
    assert.equal(bloodborneChatStyles.chatState?.trackedTargets, 3, 'bloodborne chat tentacles must track user bubble, chat-card, and code-block');
    assert.ok((bloodborneChatStyles.chatState?.tentacleCount || 0) >= 6);
    assert.ok((bloodborneChatStyles.chatState?.rivuletCount || 0) >= 6);
    assert.ok((bloodborneChatStyles.chatState?.bloodDropCount || 0) >= 6);
    assert.ok(bloodborneChatStyles.chatNonZeroPixels > 120, `blood chat canvas must render visible perimeter tentacles & blood (got ${bloodborneChatStyles.chatNonZeroPixels})`);
    assert.equal(bloodborneChatStyles.chatInteriorPixels, 0, 'blood chat tentacles must NEVER obscure text inside user bubbles, chat cards, or code blocks');
    assert.equal(bloodborneChatStyles.chatOutsideClipPixels, 0, 'blood chat tentacles must clip strictly inside chat scroll viewport');
    assert.equal(bloodborneChatStyles.userBubbleOverflow, 'visible', 'bloodborne user bubble must set overflow: visible');
    assert.equal(bloodborneChatStyles.userBubbleBeforeContent, 'none', 'static ::before ghost tentacle must be suppressed when live tentacles are active');
    assert.equal(bloodborneChatStyles.userBubbleAfterContent, 'none', 'static ::after ghost tentacle must be suppressed when live tentacles are active');
    assert.equal(bloodborneChatStyles.cardOverflow, 'visible', 'bloodborne .group/chat-card must set overflow: visible');
    assert.equal(bloodborneChatStyles.cardBeforeContent, 'none', 'static ::before ghost tentacle on chat card must be suppressed');
    assert.equal(bloodborneChatStyles.cardAfterContent, 'none', 'static ::after ghost tentacle on chat card must be suppressed');
    assert.notEqual(bloodborneChatStyles.cardBg, 'rgba(0, 0, 0, 0)', 'bloodborne .group/chat-card must NOT be transparent');
    assert.notEqual(bloodborneChatStyles.h3Color, cyberpunkChatStyles.h3Color, 'bloodborne h3 must differ from cyberpunk h3');
    assert.notEqual(bloodborneChatStyles.strongColor, cyberpunkChatStyles.strongColor, 'bloodborne strong must differ from cyberpunk strong');
    assert.notEqual(bloodborneChatStyles.linkColor, cyberpunkChatStyles.linkColor, 'bloodborne link must differ from cyberpunk link');
    assert.notEqual(bloodborneChatStyles.linkColor, 'rgb(68, 147, 248)', 'bloodborne link must NOT be default blue');
    assert.notEqual(bloodborneChatStyles.inlineCodeBg, cyberpunkChatStyles.inlineCodeBg, 'bloodborne inline code pill must differ from cyberpunk');

    // Exercise Altar focus & streaming state transitions
    await monitorSession.evaluate(`(() => {
      document.getElementById('composer-editor')?.focus();
    })()`);
    await sleep(60);
    assert.equal(
      await monitorSession.evaluate(`document.getElementById('orca-prism-composer-altar')?.getAttribute('data-altar-state')`),
      'focus',
      'Focusing composer must ignite Yharnam altar to focus state'
    );
    await monitorSession.evaluate(`(() => {
      document.querySelector('[data-native-chat-root]')?.setAttribute('data-native-chat-working', 'true');
      window.__orcaPrism?.refresh?.();
    })()`);
    await sleep(60);
    assert.equal(
      await monitorSession.evaluate(`document.getElementById('orca-prism-composer-altar')?.getAttribute('data-altar-state')`),
      'streaming',
      'Streaming turn must trigger Hunter Blood-Echo Rally altar state'
    );
    await monitorSession.evaluate(`(() => {
      document.querySelector('[data-native-chat-root]')?.setAttribute('data-native-chat-working', 'false');
      document.getElementById('composer-editor')?.blur();
      window.__orcaPrism?.refresh?.();
    })()`);
    await sleep(100);

    const bloodborneBeforeShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
    const bloodborneBeforeBuf = Buffer.from(bloodborneBeforeShot.data, 'base64');
    fs.writeFileSync(SCREENSHOT_BLOODBORNE, bloodborneBeforeBuf);
    fs.writeFileSync('/tmp/bloodborne-live-full.png', bloodborneBeforeBuf);
    console.log(`[smoke] Saved bloodborne flagship theme screenshot to ${SCREENSHOT_BLOODBORNE} and /tmp/bloodborne-live-full.png`);

    // Multi-frame Chromium motion verification & 2x close-ups (t=0 vs t=+700ms) for BOTH composer altar & chat dialog tentacles
    const liveClips = await monitorSession.evaluate(`(() => {
      const altar = document.getElementById('orca-prism-composer-altar');
      const ar = altar?.getBoundingClientRect();
      const userBubble = document.querySelector('[data-native-chat-message-author="user"] > div.bg-chat-user-surface');
      const card = document.querySelector('.group\\\\/chat-card');
      const codeBlk = document.querySelector('[data-native-chat-code-block]');
      const rects = [userBubble, card, codeBlk].filter(Boolean).map((el) => el.getBoundingClientRect());
      let chatClip = null;
      if (rects.length > 0) {
        const minX = Math.max(0, Math.floor(Math.min(...rects.map((r) => r.left)) - 28));
        const minY = Math.max(0, Math.floor(Math.min(...rects.map((r) => r.top)) - 22));
        const maxX = Math.min(window.innerWidth, Math.ceil(Math.max(...rects.map((r) => r.right)) + 28));
        const maxY = Math.min(window.innerHeight, Math.ceil(Math.max(...rects.map((r) => r.bottom)) + 26));
        chatClip = { x: minX, y: minY, width: Math.max(100, maxX - minX), height: Math.max(80, maxY - minY), scale: 2 };
      }
      const compY = ar ? Math.max(0, Math.floor(ar.top)) : 0;
      const composerClip = ar ? {
        x: Math.max(0, Math.floor(ar.left)),
        y: compY,
        width: Math.min(window.innerWidth - Math.max(0, Math.floor(ar.left)), Math.ceil(ar.width)),
        height: Math.min(window.innerHeight - compY, Math.ceil(ar.height)),
        scale: 2,
      } : null;

      function snapCanvasAlpha(canvas, rx, ry, rw, rh) {
        if (!canvas) return null;
        const ctx = canvas.getContext('2d');
        const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 2), 3);
        const sx = Math.max(0, Math.floor(rx * dpr));
        const sy = Math.max(0, Math.floor(ry * dpr));
        const sw = Math.min(canvas.width - sx, Math.ceil(rw * dpr));
        const sh = Math.min(canvas.height - sy, Math.ceil(rh * dpr));
        if (!ctx || sw <= 0 || sh <= 0) return [];
        const data = ctx.getImageData(sx, sy, sw, sh).data;
        const out = [];
        for (let i = 0; i < data.length; i += 16) {
          out.push(data[i], data[i + 1], data[i + 2], data[i + 3]);
        }
        return out;
      }

      window.__bbMotionProbe0 = {
        altarFrames: window.__orcaComposerAltar?.getState?.()?.frameCount || 0,
        chatFrames: window.__orcaBloodChatTentacles?.getState?.()?.frameCount || 0,
        altarPixels: snapCanvasAlpha(altar?.querySelector('canvas.orca-bb-altar-canvas'), 0, 0, ar?.width || 0, ar?.height || 0),
        chatPixels: chatClip ? snapCanvasAlpha(document.getElementById('orca-prism-blood-chat-canvas'), chatClip.x, chatClip.y, chatClip.width, chatClip.height) : [],
      };
      return { composerClip, chatClip };
    })()`);
    assert.ok(liveClips.composerClip && liveClips.chatClip, 'must resolve 2x composer & chat dialog clip rects');

    const compShot0 = await monitorSession.send('Page.captureScreenshot', { format: 'png', clip: liveClips.composerClip }, 8000);
    const compBuf0 = Buffer.from(compShot0.data, 'base64');
    fs.writeFileSync('/tmp/bloodborne-live-composer-t0.png', compBuf0);

    const chatShot0 = await monitorSession.send('Page.captureScreenshot', { format: 'png', clip: liveClips.chatClip }, 8000);
    const chatBuf0 = Buffer.from(chatShot0.data, 'base64');
    fs.writeFileSync('/tmp/bloodborne-live-chat-t0.png', chatBuf0);

    await sleep(700);

    const compShot1 = await monitorSession.send('Page.captureScreenshot', { format: 'png', clip: liveClips.composerClip }, 8000);
    const compBuf1 = Buffer.from(compShot1.data, 'base64');
    fs.writeFileSync('/tmp/bloodborne-live-composer-t1.png', compBuf1);

    const chatShot1 = await monitorSession.send('Page.captureScreenshot', { format: 'png', clip: liveClips.chatClip }, 8000);
    const chatBuf1 = Buffer.from(chatShot1.data, 'base64');
    fs.writeFileSync('/tmp/bloodborne-live-chat-t1.png', chatBuf1);

    const motionDeltaReport = await monitorSession.evaluate(`(() => {
      const altar = document.getElementById('orca-prism-composer-altar');
      const ar = altar?.getBoundingClientRect();
      const altarCanvas = altar?.querySelector('canvas.orca-bb-altar-canvas');
      const chatCanvas = document.getElementById('orca-prism-blood-chat-canvas');
      const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 2), 3);

      let altarBorderNonZeroT1 = 0;
      if (altarCanvas) {
        const ctx = altarCanvas.getContext('2d');
        const w = altarCanvas.width;
        const h = altarCanvas.height;
        const margin = Math.floor(17 * dpr);
        const data = ctx ? ctx.getImageData(0, 0, w, h).data : [];
        for (let y = 0; y < h; y += 1) {
          for (let x = 0; x < w; x += 1) {
            if (x < margin || x >= w - margin || y < margin || y >= h - margin) {
              if (data[(y * w + x) * 4 + 3] > 6) altarBorderNonZeroT1 += 1;
            }
          }
        }
      }

      function snapCanvasAlpha(canvas, rx, ry, rw, rh) {
        if (!canvas) return [];
        const ctx = canvas.getContext('2d');
        const sx = Math.max(0, Math.floor(rx * dpr));
        const sy = Math.max(0, Math.floor(ry * dpr));
        const sw = Math.min(canvas.width - sx, Math.ceil(rw * dpr));
        const sh = Math.min(canvas.height - sy, Math.ceil(rh * dpr));
        if (!ctx || sw <= 0 || sh <= 0) return [];
        const data = ctx.getImageData(sx, sy, sw, sh).data;
        const out = [];
        for (let i = 0; i < data.length; i += 16) {
          out.push(data[i], data[i + 1], data[i + 2], data[i + 3]);
        }
        return out;
      }

      function diffArr(a, b) {
        const n = Math.min(a.length, b.length);
        let diffSamples = 0;
        let maxDiff = 0;
        for (let i = 0; i < n; i += 4) {
          const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]), Math.abs(a[i + 3] - b[i + 3]));
          if (d > maxDiff) maxDiff = d;
          if (d >= 6) diffSamples += 1;
        }
        return { diffSamples, maxDiff };
      }

      const p0 = window.__bbMotionProbe0 || { altarPixels: [], chatPixels: [], altarFrames: 0, chatFrames: 0 };
      const altarPx1 = snapCanvasAlpha(altarCanvas, 0, 0, ar?.width || 0, ar?.height || 0);
      const chatState = window.__orcaBloodChatTentacles?.getState?.() || null;
      const clip = chatState?.clipRect || { left: 0, top: 0, width: 400, height: 400 };
      const chatPx1 = snapCanvasAlpha(chatCanvas, clip.left, clip.top, clip.width, clip.height);
      delete window.__bbMotionProbe0;

      return {
        altarFrames0: p0.altarFrames,
        altarFrames1: window.__orcaComposerAltar?.getState?.()?.frameCount || 0,
        chatFrames0: p0.chatFrames,
        chatFrames1: chatState?.frameCount || 0,
        altarBorderNonZeroT1,
        altarCanvasDelta: diffArr(p0.altarPixels, altarPx1),
        chatCanvasDelta: diffArr(p0.chatPixels, chatPx1),
      };
    })()`);

    const compPng0 = decodePngRgba(compBuf0);
    const compPng1 = decodePngRgba(compBuf1);
    const chatPng0 = decodePngRgba(chatBuf0);
    const chatPng1 = decodePngRgba(chatBuf1);
    const compScreenshotDelta = diffPngRegion(compPng0, compPng1, 0.05, 0.05, 0.95, 0.95);
    const chatScreenshotDelta = diffPngRegion(chatPng0, chatPng1, 0.02, 0.02, 0.98, 0.98);
    console.log('[smoke] Bloodborne multi-frame motion proof:', JSON.stringify({
      motionDeltaReport,
      compScreenshotDelta,
      chatScreenshotDelta,
    }));

    assert.equal(motionDeltaReport.altarBorderNonZeroT1, 0, 'Composer altar outer 17px border must stay 0 pixels across animation frames');
    assert.ok(motionDeltaReport.altarFrames1 > motionDeltaReport.altarFrames0 + 10, 'Composer altar frameCount must advance over 700ms');
    assert.ok(motionDeltaReport.chatFrames1 > motionDeltaReport.chatFrames0 + 10, 'Chat dialog tentacles frameCount must advance over 700ms');
    assert.ok(motionDeltaReport.altarCanvasDelta.diffSamples >= 40 && motionDeltaReport.altarCanvasDelta.maxDiff >= 12, 'Composer altar canvas pixels must visibly animate between t=0 and t=+700ms');
    assert.ok(motionDeltaReport.chatCanvasDelta.diffSamples >= 40 && motionDeltaReport.chatCanvasDelta.maxDiff >= 12, 'Chat dialog tentacles canvas pixels must visibly animate between t=0 and t=+700ms');
    assert.ok(compScreenshotDelta.changedPixels >= 40 && compScreenshotDelta.maxChannelDiff >= 8, `Composer 2x PNG screenshots must show visible multi-frame motion (got ${JSON.stringify(compScreenshotDelta)})`);
    assert.ok(chatScreenshotDelta.changedPixels >= 40 && chatScreenshotDelta.maxChannelDiff >= 8, `Chat dialog 2x PNG screenshots must show visible multi-frame motion (got ${JSON.stringify(chatScreenshotDelta)})`);

    const bloodbornePng = decodePngRgba(bloodborneBeforeBuf);
    const bloodborneGlyphContrast = measurePngLocalContrast(
      bloodbornePng,
      chatVoidLayout.frac.x0,
      chatVoidLayout.frac.y0,
      chatVoidLayout.frac.x1,
      chatVoidLayout.frac.y1
    );
    console.log('[smoke] Bloodborne WebGL2 ASCII matrix contrast in open chat void:', JSON.stringify(bloodborneGlyphContrast));
    assert.ok(
      bloodborneGlyphContrast.maxLocalStep >= 2.0 && bloodborneGlyphContrast.contrastingEdges >= 6,
      `Bloodborne WebGL2 ASCII matrix must shine through chat pane (got ${JSON.stringify(bloodborneGlyphContrast)})`
    );

    // Real pointer click -> verify photorealistic High-DPI Canvas 2D physical Bloodborne click VFX (#orca-prism-blood-click-canvas)
    const preClickState = await monitorSession.evaluate(`(() => ({
      canvasEl: Boolean(document.getElementById('orca-prism-blood-click-canvas')),
      fxState: window.__orcaBloodClickFx?.getState?.() || null,
      runtimeFxState: window.__orcaPrismRuntime?.getState?.()?.bloodClickFx || null,
    }))()`);
    assert.equal(preClickState.canvasEl, true, 'bloodborne must mount #orca-prism-blood-click-canvas');
    assert.equal(preClickState.fxState?.mounted, true);
    assert.equal(preClickState.fxState?.active, false, 'blood click VFX must have zero idle CPU before any click');
    assert.equal(preClickState.fxState?.renderMode, 'canvas-physics');
    assert.deepEqual(preClickState.runtimeFxState, preClickState.fxState);

    await monitorSession.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: chatVoidLayout.voidX - 60,
      y: chatVoidLayout.voidY,
      button: 'none',
    });
    await sleep(25);
    await monitorSession.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x: chatVoidLayout.voidX,
      y: chatVoidLayout.voidY,
      button: 'left',
      clickCount: 1,
    });
    await monitorSession.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x: chatVoidLayout.voidX,
      y: chatVoidLayout.voidY,
      button: 'left',
      clickCount: 1,
    });
    await sleep(80);
    const bbStrikeReport = await monitorSession.evaluate(`((cx, cy) => {
      const overlay = document.getElementById('orca-prism-click-ripples');
      const canvas = document.getElementById('orca-prism-blood-click-canvas');
      const dpr = Math.min(2.5, Math.max(1, window.devicePixelRatio || 1));
      let nonZeroCanvasPixels = 0;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        const boxHalf = Math.round(96 * dpr);
        const sx = Math.max(0, Math.round(cx * dpr) - boxHalf);
        const sy = Math.max(0, Math.round(cy * dpr) - boxHalf);
        const sw = Math.min(canvas.width - sx, boxHalf * 2);
        const sh = Math.min(canvas.height - sy, boxHalf * 2);
        if (ctx && sw > 0 && sh > 0) {
          const data = ctx.getImageData(sx, sy, sw, sh).data;
          for (let i = 3; i < data.length; i += 4) {
            if (data[i] > 4) nonZeroCanvasPixels += 1;
          }
        }
      }
      return {
        wavesActive: Boolean(window.__orcaPrism?.state?.wavesActive),
        genericRipples: overlay ? overlay.querySelectorAll('.orca-click-ripple').length : -1,
        legacyBbStrikes: document.querySelectorAll('.orca-bb-strike').length,
        canvasMounted: Boolean(canvas),
        nonZeroCanvasPixels,
        fxState: window.__orcaBloodClickFx?.getState?.() || null,
        runtimeFxState: window.__orcaPrismRuntime?.getState?.()?.bloodClickFx || null,
      };
    })(${chatVoidLayout.voidX}, ${chatVoidLayout.voidY})`);
    console.log('[smoke] Bloodborne click strike report:', JSON.stringify(bbStrikeReport));
    assert.equal(bbStrikeReport.wavesActive, true, 'Bloodborne WebGL2 wave field must excite on click');
    assert.equal(bbStrikeReport.genericRipples, 0, 'Bloodborne must replace generic neon click circle');
    assert.equal(bbStrikeReport.legacyBbStrikes, 0, 'Legacy cartoon DOM .orca-bb-strike must not exist');
    assert.equal(bbStrikeReport.canvasMounted, true);
    assert.equal(bbStrikeReport.fxState?.mounted, true);
    assert.equal(bbStrikeReport.fxState?.active, true);
    assert.equal(bbStrikeReport.fxState?.renderMode, 'canvas-physics');
    assert.ok((bbStrikeReport.fxState?.activeBurstCount || 0) >= 1, 'Bloodborne click must spawn canvas physics burst');
    assert.ok((bbStrikeReport.fxState?.totalClicks || 0) >= 1);
    assert.ok((bbStrikeReport.fxState?.lastBurstParticles || 0) >= 35, 'Bloodborne click must spawn >= 35 physical particles');
    assert.deepEqual(bbStrikeReport.runtimeFxState, bbStrikeReport.fxState);
    assert.ok(bbStrikeReport.nonZeroCanvasPixels >= 40, `Bloodborne canvas must render visible pixels around click point (got ${bbStrikeReport.nonZeroCanvasPixels})`);

    const bloodborneAfterShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
    const bloodborneAfterPng = decodePngRgba(Buffer.from(bloodborneAfterShot.data, 'base64'));
    const bloodborneRippleDiff = diffPngRegion(
      bloodbornePng,
      bloodborneAfterPng,
      chatVoidLayout.frac.x0,
      chatVoidLayout.frac.y0,
      chatVoidLayout.frac.x1,
      chatVoidLayout.frac.y1
    );
    console.log('[smoke] Bloodborne click strike pixel delta:', JSON.stringify(bloodborneRippleDiff));
    assert.ok(
      bloodborneRippleDiff.changedPixels >= 20 && bloodborneRippleDiff.maxChannelDiff >= 6,
      `Bloodborne click strike must visibly change chat viewport pixels (got ${JSON.stringify(bloodborneRippleDiff)})`
    );

    // Wait for bursts to finish (~800ms) and assert zero idle CPU (active=false, canvas cleared)
    await sleep(820);
    const bbIdleReport = await monitorSession.evaluate(`((cx, cy) => {
      const canvas = document.getElementById('orca-prism-blood-click-canvas');
      const dpr = Math.min(2.5, Math.max(1, window.devicePixelRatio || 1));
      let nonZeroCanvasPixels = 0;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        const boxHalf = Math.round(96 * dpr);
        const sx = Math.max(0, Math.round(cx * dpr) - boxHalf);
        const sy = Math.max(0, Math.round(cy * dpr) - boxHalf);
        const sw = Math.min(canvas.width - sx, boxHalf * 2);
        const sh = Math.min(canvas.height - sy, boxHalf * 2);
        if (ctx && sw > 0 && sh > 0) {
          const data = ctx.getImageData(sx, sy, sw, sh).data;
          for (let i = 3; i < data.length; i += 4) {
            if (data[i] > 4) nonZeroCanvasPixels += 1;
          }
        }
      }
      return {
        fxState: window.__orcaBloodClickFx?.getState?.() || null,
        nonZeroCanvasPixels,
      };
    })(${chatVoidLayout.voidX}, ${chatVoidLayout.voidY})`);
    assert.equal(bbIdleReport.fxState?.active, false, 'blood click engine must auto-stop rAF once bursts complete');
    assert.equal(bbIdleReport.fxState?.activeBurstCount, 0);
    assert.equal(bbIdleReport.nonZeroCanvasPixels, 0, 'blood click canvas must clear cleanly when idle');

    // Bloodborne click & state-transition continuity check (real CDP clicks inside composer, on chat bubble, and outside + identical updateConfig)
    const clickTargets = await monitorSession.evaluate(`(() => {
      const altarCanvas = document.querySelector('#orca-prism-composer-altar canvas.orca-bb-altar-canvas');
      const chatCanvas = document.getElementById('orca-prism-blood-chat-canvas');
      window.__bbContRefs = { altarCanvas, chatCanvas };
      const ed = document.getElementById('composer-editor') || document.querySelector('.native-chat-composer-card [contenteditable="true"]');
      const bub = document.querySelector('[data-native-chat-message-author="user"] > div.bg-chat-user-surface');
      const er = ed?.getBoundingClientRect();
      const br = bub?.getBoundingClientRect();
      return {
        hasRefs: Boolean(altarCanvas && chatCanvas),
        editorPt: er ? { x: Math.round(er.left + er.width * 0.5), y: Math.round(er.top + er.height * 0.5) } : null,
        bubblePt: br ? { x: Math.round(br.left + br.width * 0.5), y: Math.round(br.top + br.height * 0.5) } : null,
      };
    })()`);
    assert.equal(clickTargets.hasRefs, true, 'must hold canvas refs before click continuity checks');
    assert.ok(clickTargets.editorPt && clickTargets.bubblePt, 'must resolve composer editor and user bubble click coordinates');

    // Ensure composer starts blurred (rest) before first click
    await monitorSession.evaluate(`(() => {
      document.getElementById('composer-editor')?.blur();
      window.__orcaPrism?.refresh?.();
    })()`);
    await sleep(60);

    const continuityMetrics = [];
    async function runCdpClickContinuity(label, pt, expectedAltarState, opts = {}) {
      if (opts.captureBeforeShot) {
        const beforePng = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
        fs.writeFileSync(opts.captureBeforeShot, Buffer.from(beforePng.data, 'base64'));
      }
      const before = await monitorSession.evaluate(`(() => ({
        altarState: window.__orcaComposerAltar?.getState?.() || null,
        chatState: window.__orcaBloodChatTentacles?.getState?.() || null,
      }))()`);
      if (opts.alsoUpdateConfig) {
        await monitorSession.evaluate(`(() => {
          window.__orcaPrism?.updateConfig?.({ ...window.__orcaPrism.config });
        })()`);
      }
      await monitorSession.send('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        x: pt.x,
        y: pt.y,
        button: 'none',
      });
      await monitorSession.send('Input.dispatchMouseEvent', {
        type: 'mousePressed',
        x: pt.x,
        y: pt.y,
        button: 'left',
        clickCount: 1,
      });
      await monitorSession.send('Input.dispatchMouseEvent', {
        type: 'mouseReleased',
        x: pt.x,
        y: pt.y,
        button: 'left',
        clickCount: 1,
      });
      await sleep(45);
      const after = await monitorSession.evaluate(`(() => {
        const refs = window.__bbContRefs || {};
        const curAltarCanvas = document.querySelector('#orca-prism-composer-altar canvas.orca-bb-altar-canvas');
        const curChatCanvas = document.getElementById('orca-prism-blood-chat-canvas');
        return {
          altarAttr: document.getElementById('orca-prism-composer-altar')?.getAttribute('data-altar-state') || null,
          altarCanvasSame: Boolean(refs.altarCanvas && curAltarCanvas === refs.altarCanvas),
          chatCanvasSame: Boolean(refs.chatCanvas && curChatCanvas === refs.chatCanvas),
          altarState: window.__orcaComposerAltar?.getState?.() || null,
          chatState: window.__orcaBloodChatTentacles?.getState?.() || null,
        };
      })()`);
      if (opts.captureAfterShot) {
        const afterPng = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
        fs.writeFileSync(opts.captureAfterShot, Buffer.from(afterPng.data, 'base64'));
      }

      assert.equal(after.altarCanvasSame, true, `${label}: composer altar canvas DOM identity must remain identical (===)`);
      assert.equal(after.chatCanvasSame, true, `${label}: blood chat canvas DOM identity must remain identical (===)`);
      if (expectedAltarState) {
        assert.equal(after.altarAttr, expectedAltarState, `${label}: expected data-altar-state=${expectedAltarState}`);
      }
      assert.ok(
        (after.altarState?.frameCount || 0) > (before.altarState?.frameCount || 0),
        `${label}: altar frameCount must strictly advance (${before.altarState?.frameCount} -> ${after.altarState?.frameCount})`
      );
      assert.ok(
        (after.chatState?.frameCount || 0) > (before.chatState?.frameCount || 0),
        `${label}: chat frameCount must strictly advance (${before.chatState?.frameCount} -> ${after.chatState?.frameCount})`
      );

      let maxTipDelta = 0;
      let maxRivDelta = 0;
      let maxDropDelta = 0;
      for (const [scope, bSnap, aSnap] of [
        ['altar', before.altarState?.motionSnapshot, after.altarState?.motionSnapshot],
        ['chat', before.chatState?.motionSnapshot, after.chatState?.motionSnapshot],
      ]) {
        assert.ok(bSnap && aSnap, `${label} (${scope}): motionSnapshot must exist`);
        for (const t0 of bSnap.tips) {
          const t1 = aSnap.tips.find((x) => x.id === t0.id);
          assert.ok(t1, `${label} (${scope}): missing tip ${t0.id}`);
          const d = Math.hypot(t1.x - t0.x, t1.y - t0.y);
          if (d > maxTipDelta) maxTipDelta = d;
          assert.ok(d < 4.5, `${label} (${scope}): tip ${t0.id} jumped ${d.toFixed(3)}px >= 4.5px`);
        }
        for (const r0 of bSnap.rivulets) {
          const r1 = aSnap.rivulets.find((x) => x.id === r0.id);
          if (!r1) continue;
          const du = (r1.u - r0.u + 1) % 1;
          if (du > maxRivDelta) maxRivDelta = du;
          assert.ok(du >= 0 && du < 0.08, `${label} (${scope}): rivulet ${r0.id} phase jumped (${r0.u} -> ${r1.u})`);
        }
        for (const d0 of bSnap.drops) {
          const d1 = aSnap.drops.find((x) => x.id === d0.id);
          assert.ok(d1, `${label} (${scope}): missing drop ${d0.id}`);
          const dp = (d1.p - d0.p + 1) % 1;
          if (dp > maxDropDelta) maxDropDelta = dp;
          assert.ok(dp >= 0 && dp < 0.08, `${label} (${scope}): drop ${d0.id} phase jumped (${d0.p} -> ${d1.p})`);
        }
      }
      continuityMetrics.push({
        label,
        altarFrames: [before.altarState.frameCount, after.altarState.frameCount],
        chatFrames: [before.chatState.frameCount, after.chatState.frameCount],
        maxTipDeltaPx: Number(maxTipDelta.toFixed(3)),
        maxRivDelta: Number(maxRivDelta.toFixed(4)),
        maxDropDelta: Number(maxDropDelta.toFixed(4)),
      });
    }

    await runCdpClickContinuity('click-inside-composer', clickTargets.editorPt, 'focus', {
      captureBeforeShot: '/tmp/bloodborne-click-continuity-before.png',
      captureAfterShot: '/tmp/bloodborne-click-continuity-after.png',
    });
    await runCdpClickContinuity('click-chat-bubble', clickTargets.bubblePt, 'rest');
    await runCdpClickContinuity(
      'click-outside-composer+updateConfig',
      { x: Math.round(chatVoidLayout.voidX), y: Math.round(chatVoidLayout.voidY) },
      'rest',
      { alsoUpdateConfig: true }
    );
    await monitorSession.evaluate(`delete window.__bbContRefs`);
    console.log('[smoke] Bloodborne click continuity report:', JSON.stringify(continuityMetrics));

    // Wait for click burst spawned during continuity test to settle cleanly before drag tests
    await sleep(820);

    // 7a-bis-2. Flagship Bloodborne 4 Sub-Themes (Yharnam Paleblood, Scourge of Beasts, Outer Gods & Great Ones)
    await monitorSession.evaluate(`(() => {
      const reply = document.getElementById('reply-box');
      if (reply) {
        window.__bbSavedReplyNodes = [];
        for (const n of [...reply.childNodes]) {
          if (n.nodeType === 3) {
            window.__bbSavedReplyNodes.push(n);
            n.remove();
          }
        }
      }
      const scope = document.querySelector('[data-native-chat-composer-scope]');
      if (scope) {
        window.__bbSavedScopePad = scope.style.paddingBottom || '';
        scope.style.paddingBottom = '26px';
      }
    })()`);
    await sleep(160);

    const bbMotherVarsBefore = await monitorSession.evaluate(`(() => {
      const cs = getComputedStyle(document.documentElement);
      return {
        bg0: cs.getPropertyValue('--op-bg-0').trim(),
        bg1: cs.getPropertyValue('--op-bg-1').trim(),
        bg2: cs.getPropertyValue('--op-bg-2').trim(),
        text: cs.getPropertyValue('--op-text').trim(),
        activeSubthemeId: window.__orcaPrism?.activeSubthemeId || null,
      };
    })()`);
    assert.equal(bbMotherVarsBefore.activeSubthemeId, 'yharnam-paleblood');

    await monitorSession.evaluate(`window.__setSettingsOpen(true)`);
    await sleep(240);

    const bbSettings4Layout = await monitorSession.evaluate(`(() => {
      const card = document.getElementById('orca-prism-settings-themes');
      const box = card?.querySelector('.orca-st-subtheme');
      if (box) box.scrollIntoView({ block: 'center', inline: 'nearest' });
      const cardRect = card?.getBoundingClientRect?.() || null;
      const boxRect = box?.getBoundingClientRect?.() || null;
      const pills = Array.from(box?.querySelectorAll('button.orca-st-subtheme-pill') || []);
      window.__bbPillBefore0 = pills[0] || null;
      window.__bbPillBefore1 = pills[1] || null;
      window.__orcaPrism?.refresh?.();
      const pillsAfter = Array.from(box?.querySelectorAll('button.orca-st-subtheme-pill') || []);
      return {
        visible: Boolean(box && !box.hidden && box.getAttribute('data-visible') === '1'),
        motherTheme: box?.getAttribute('data-mother-theme') || null,
        pillIds: pills.map((p) => p.getAttribute('data-subtheme-id')),
        activeIds: pills.filter((p) => p.getAttribute('data-active') === '1').map((p) => p.getAttribute('data-subtheme-id')),
        sameNodesOnSync: pills.length === 4 && pills.every((p, idx) => p === pillsAfter[idx]),
        noClipInCard: Boolean(
          cardRect &&
          boxRect &&
          boxRect.width > 120 &&
          boxRect.height > 40 &&
          boxRect.left >= cardRect.left - 1 &&
          boxRect.right <= cardRect.right + 1 &&
          pills.every((p) => {
            const pr = p.getBoundingClientRect();
            return pr.width > 40 && pr.left >= boxRect.left - 1 && pr.right <= boxRect.right + 1 && pr.bottom <= boxRect.bottom + 1;
          })
        ),
        pill1Center: pills[1]
          ? {
              cx: Math.round(pills[1].getBoundingClientRect().left + pills[1].getBoundingClientRect().width / 2),
              cy: Math.round(pills[1].getBoundingClientRect().top + pills[1].getBoundingClientRect().height / 2),
            }
          : null,
      };
    })()`);
    console.log('[smoke] Bloodborne Settings 4-pill strip report:', JSON.stringify(bbSettings4Layout));
    assert.equal(bbSettings4Layout.visible, true, '.orca-st-subtheme strip must render for bloodborne');
    assert.equal(bbSettings4Layout.motherTheme, 'bloodborne');
    assert.deepEqual(bbSettings4Layout.pillIds, ['yharnam-paleblood', 'beasts-scourge', 'outer-gods', 'great-ones']);
    assert.deepEqual(bbSettings4Layout.activeIds, ['yharnam-paleblood']);
    assert.equal(bbSettings4Layout.sameNodesOnSync, true, 'all 4 bloodborne subtheme pills must preserve DOM identity across sync()');
    assert.equal(bbSettings4Layout.noClipInCard, true, 'all 4 bloodborne subtheme pills must not clip inside settings card');

    const bbSettingsShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
    fs.writeFileSync(SCREENSHOT_BB_SETTINGS_4PILLS, Buffer.from(bbSettingsShot.data, 'base64'));
    console.log(`[smoke] Saved Bloodborne Settings 4-pill switcher screenshot to ${SCREENSHOT_BB_SETTINGS_4PILLS}`);

    const getBbAltarFingerprintAndOcclusion = async () => monitorSession.evaluate(`(() => {
      const altar = document.getElementById('orca-prism-composer-altar');
      const altarCanvas = altar?.querySelector('canvas.orca-bb-altar-canvas');
      const comp = document.querySelector('.native-chat-composer-card');
      const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 2), 3);
      if (!altarCanvas || !comp) return null;
      const ctx = altarCanvas.getContext('2d');
      const w = altarCanvas.width;
      const h = altarCanvas.height;
      const data = ctx ? ctx.getImageData(0, 0, w, h).data : [];
      const cr = comp.getBoundingClientRect();
      const ar = altar?.getBoundingClientRect();
      const padX = ar ? Math.round(cr.left - ar.left) : 78;
      const padTop = ar ? Math.round(cr.top - ar.top) : 50;
      const innerX0 = Math.floor((padX + cr.width * 0.22) * dpr);
      const innerY0 = Math.floor((padTop + 14) * dpr);
      const innerX1 = Math.ceil((padX + cr.width * 0.78) * dpr);
      const innerY1 = Math.ceil((padTop + cr.height - 14) * dpr);
      let altarInnerOcclusionNonZero = 0;
      for (let y = innerY0; y < innerY1; y += 2) {
        for (let x = innerX0; x < innerX1; x += 2) {
          if (data[(y * w + x) * 4 + 3] > 8) altarInnerOcclusionNonZero += 1;
        }
      }
      // Measure max painted bottom center overhang (within middle 50% of composer width) below composer bottom
      const midX0 = Math.floor((padX + cr.width * 0.25) * dpr);
      const midX1 = Math.ceil((padX + cr.width * 0.75) * dpr);
      const compTopY = Math.round(padTop * dpr);
      const compBotY = Math.round((padTop + cr.height) * dpr);
      let maxBottomCenterOverhangPx = 0;
      for (let y = compBotY; y < h; y += 1) {
        let rowHas = false;
        for (let x = midX0; x <= midX1; x += 2) {
          if (data[(y * w + x) * 4 + 3] > 10) {
            rowHas = true;
            break;
          }
        }
        if (rowHas) {
          maxBottomCenterOverhangPx = Math.max(maxBottomCenterOverhangPx, (y - compBotY) / dpr);
        }
      }
      // Ergonomic clearance + 360° visual density metrics (top center pill, bottom status zones, top/bottom mid-span coverage)
      const topPillX0 = Math.floor((padX + cr.width * 0.42) * dpr);
      const topPillX1 = Math.ceil((padX + cr.width * 0.58) * dpr);
      let maxTopCenterRisePx = 0;
      for (let y = 0; y < compTopY; y += 1) {
        for (let x = topPillX0; x <= topPillX1; x += 2) {
          if (data[(y * w + x) * 4 + 3] > 10) {
            maxTopCenterRisePx = Math.max(maxTopCenterRisePx, (compTopY - y) / dpr);
            break;
          }
        }
      }
      function measureMaxBottomOverhangInSpan(u0, u1) {
        const sx0 = Math.floor((padX + cr.width * u0) * dpr);
        const sx1 = Math.ceil((padX + cr.width * u1) * dpr);
        let maxOver = 0;
        for (let y = compBotY; y < h; y += 1) {
          for (let x = sx0; x <= sx1; x += 2) {
            if (data[(y * w + x) * 4 + 3] > 10) {
              maxOver = Math.max(maxOver, (y - compBotY) / dpr);
              break;
            }
          }
        }
        return maxOver;
      }
      const maxBottomLeftStatusOverhangPx = measureMaxBottomOverhangInSpan(0.02, 0.31);
      const maxBottomRightStatusOverhangPx = measureMaxBottomOverhangInSpan(0.75, 0.98);
      function measureRailMidDensity(yStartPx, yEndPx) {
        const y0 = Math.max(0, Math.floor((yStartPx) * dpr));
        const y1 = Math.min(h - 1, Math.ceil((yEndPx) * dpr));
        let colsTotal = 0;
        let colsPainted = 0;
        let sumThicknessPx = 0;
        for (let x = midX0; x <= midX1; x += Math.max(1, Math.round(dpr * 2))) {
          colsTotal += 1;
          let paintedRows = 0;
          for (let y = y0; y <= y1; y += 1) {
            if (data[(y * w + x) * 4 + 3] > 12) paintedRows += 1;
          }
          if (paintedRows > 0) colsPainted += 1;
          sumThicknessPx += paintedRows / dpr;
        }
        return {
          colCoverage: colsTotal > 0 ? colsPainted / colsTotal : 0,
          avgThicknessPx: colsTotal > 0 ? sumThicknessPx / colsTotal : 0,
        };
      }
      const topMidDensity = measureRailMidDensity(padTop - 20, padTop + 3);
      const bottomMidDensity = measureRailMidDensity(padTop + cr.height - 3, padTop + cr.height + 22);
      const stride = 4;
      const fp = [];
      for (let y = 0; y < h; y += stride) {
        for (let x = 0; x < w; x += stride) {
          const i = (y * w + x) * 4;
          fp.push(data[i], data[i + 1], data[i + 2], data[i + 3]);
        }
      }
      const clipX = Math.max(0, Math.round(cr.left) - 82);
      const clipY = Math.max(0, Math.round(cr.top) - 210);
      const clipBox = {
        x: clipX,
        y: clipY,
        width: Math.min(window.innerWidth - clipX, Math.round(cr.width) + 164),
        height: Math.min(window.innerHeight - clipY, Math.round(cr.height) + 252),
        scale: 2,
      };
      return {
        altarInnerOcclusionNonZero,
        maxBottomCenterOverhangPx,
        maxTopCenterRisePx,
        maxBottomLeftStatusOverhangPx,
        maxBottomRightStatusOverhangPx,
        topMidDensity,
        bottomMidDensity,
        compW: Math.round(cr.width),
        compH: Math.round(cr.height),
        relLeft: Math.round(cr.left) - clipX,
        relTop: Math.round(cr.top) - clipY,
        padX,
        padTop,
        w,
        h,
        fp,
        clipBox,
      };
    })()`);

    const inspectActiveBbSubtheme = async () => monitorSession.evaluate(`(() => {
      const html = document.documentElement;
      const cs = getComputedStyle(html);
      const altar = document.getElementById('orca-prism-composer-altar');
      const altarCanvas = altar?.querySelector('canvas.orca-bb-altar-canvas');
      const chatCanvas = document.getElementById('orca-prism-blood-chat-canvas');
      const comp = document.querySelector('.native-chat-composer-card');
      const compRect = comp?.getBoundingClientRect?.() || null;
      const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 2), 3);
      let altarOuterBorderNonZero = 0;
      if (altarCanvas) {
        const ctx = altarCanvas.getContext('2d');
        const w = altarCanvas.width;
        const h = altarCanvas.height;
        const margin = Math.floor(17 * dpr);
        const data = ctx ? ctx.getImageData(0, 0, w, h).data : [];
        for (let y = 0; y < h; y += 1) {
          for (let x = 0; x < w; x += 1) {
            if (x < margin || x >= w - margin || y < margin || y >= h - margin) {
              if (data[(y * w + x) * 4 + 3] > 6) altarOuterBorderNonZero += 1;
            }
          }
        }
      }
      const altarState = window.__orcaComposerAltar?.getState?.() || null;
      const chatState = window.__orcaBloodChatTentacles?.getState?.() || null;
      let chatOutOfClipNonZero = 0;
      let chatInteriorOcclusionNonZero = 0;
      if (chatCanvas && chatState?.clipRect) {
        const ctx = chatCanvas.getContext('2d');
        const w = chatCanvas.width;
        const h = chatCanvas.height;
        const data = ctx ? ctx.getImageData(0, 0, w, h).data : [];
        const c = chatState.clipRect;
        const cx0 = Math.floor(c.left * dpr);
        const cy0 = Math.floor(c.top * dpr);
        const cx1 = Math.ceil((c.left + c.width) * dpr);
        const cy1 = Math.ceil((c.top + c.height) * dpr);
        for (let y = 0; y < h; y += 2) {
          for (let x = 0; x < w; x += 2) {
            if (x < cx0 - 2 || x > cx1 + 2 || y < cy0 - 2 || y > cy1 + 2) {
              if (data[(y * w + x) * 4 + 3] > 8) chatOutOfClipNonZero += 1;
            }
          }
        }
        const targets = [
          ...document.querySelectorAll('[data-native-chat-message-author="user"] > div.bg-chat-user-surface'),
          ...document.querySelectorAll('.group\\\\/chat-card'),
          ...document.querySelectorAll('[data-native-chat-code-block]'),
        ];
        for (const t of targets) {
          const r = t.getBoundingClientRect();
          if (r.width < 60 || r.height < 40) continue;
          const ix0 = Math.max(0, Math.floor((r.left + 14) * dpr));
          const iy0 = Math.max(0, Math.floor((r.top + 14) * dpr));
          const ix1 = Math.min(w, Math.floor((r.right - 14) * dpr));
          const iy1 = Math.min(h, Math.floor((r.bottom - 14) * dpr));
          for (let y = iy0; y < iy1; y += 2) {
            for (let x = ix0; x < ix1; x += 2) {
              if (data[(y * w + x) * 4 + 3] > 8) chatInteriorOcclusionNonZero += 1;
            }
          }
        }
      }
      const stage = document.querySelector('.orca-prism-custom-mascot-stage');
      const mascots = Array.from(stage?.querySelectorAll('.orca-custom-mascot-actor') || []).map((el) => {
        const img = el.querySelector('img.orca-custom-mascot-sprite');
        const mr = el.getBoundingClientRect();
        return {
          id: el.getAttribute('data-mascot-id'),
          w: Math.round(mr.width),
          h: Math.round(mr.height),
          cx: Math.round(mr.left + mr.width * 0.5),
          imgLoaded: Boolean(img && img.complete && img.naturalWidth > 0),
        };
      });
      const clickState = window.__orcaBloodClickFx?.getState?.() || null;
      return {
        theme: window.__orcaPrism?.state?.activeThemeId || null,
        activeSubthemeId: window.__orcaPrism?.activeSubthemeId || null,
        rootSubAttr: html.getAttribute('data-orca-prism-subtheme'),
        rootSubBtnAttr: html.getAttribute('data-orca-sub-btn'),
        subBtnBorderVar: cs.getPropertyValue('--orca-sub-btn-border').trim(),
        bg0: cs.getPropertyValue('--op-bg-0').trim(),
        bg1: cs.getPropertyValue('--op-bg-1').trim(),
        bg2: cs.getPropertyValue('--op-bg-2').trim(),
        text: cs.getPropertyValue('--op-text').trim(),
        frameArch: altarState?.frameArch || null,
        chatFrameArch: chatState?.frameArch || null,
        clickVariant: clickState?.clickVariant || null,
        altarFurStrandCount: altarState?.furStrandCount || 0,
        altarBeastClawCount: altarState?.beastClawCount || 0,
        altarBloodDropCount: altarState?.bloodDropCount || 0,
        chatBloodDropCount: chatState?.bloodDropCount || 0,
        altarOuterBorderNonZero,
        chatOutOfClipNonZero,
        chatInteriorOcclusionNonZero,
        compCenterX: compRect ? Math.round(compRect.left + compRect.width * 0.5) : null,
        mascots,
      };
    })()`);

    // Close settings and capture default yharnam-paleblood first, then click beasts-scourge inside settings, then outer-gods & great-ones
    await monitorSession.evaluate(`window.__setSettingsOpen(false)`);
    await sleep(320);

    const captureSubthemeTypoReportAndShot = async (subId, label, outPath, reportsMap, closeupsMap) => {
      const probe = await monitorSession.evaluate(`(() => {
        const html = document.documentElement;
        const cs = getComputedStyle(html);
        const h3 = document.querySelector('#reply-box .native-chat-markdown h3');
        const strong = document.querySelector('#reply-box .native-chat-markdown strong');
        const em = document.querySelector('#reply-box .native-chat-markdown em');
        const body = document.querySelector('#reply-box .native-chat-markdown');
        const muted = document.querySelector('#reply-box [data-native-chat-message-tone="faint"]');
        const link = document.querySelector('#reply-box .native-chat-markdown a');
        const inlineCode = document.querySelector('#reply-box .native-chat-markdown code.bg-accent');
        const quote = document.querySelector('#reply-box .native-chat-markdown blockquote');
        const bubble = document.querySelector('[data-native-chat-message-author="user"] > div.bg-chat-user-surface');
        const cardHead = document.querySelector('#reply-box .group\\\\/chat-card .chat-card-head');
        const codeHdr = document.querySelector('[data-native-chat-code-block="1"] .code-hdr');
        const activeTab = document.querySelector('[data-testid="sortable-tab"][data-active="true"]');
        const activeWt = document.querySelector('[data-worktree-card-surface][data-worktree-card-active="true"] .wt-name');
        const activeThread = document.querySelector('[data-bot-sidebar-chat="1"][aria-current="true"]');
        const effortSpan = document.getElementById('model-effort-span');
        const editor = document.getElementById('composer-editor');
        const smoothCaret = document.querySelector('.ag-cs-smooth-caret');
        const mainCol = document.querySelector('[data-app-page-column]');
        const comp = document.querySelector('.native-chat-composer-card');
        const mainRect = mainCol?.getBoundingClientRect();
        const compRect = comp?.getBoundingClientRect();
        return {
          rootSubTextAttr: html.getAttribute('data-orca-sub-text'),
          rootSubGradientAttr: html.getAttribute('data-orca-sub-gradient'),
          headingColor: h3 ? getComputedStyle(h3).color : '',
          headingBgImage: h3 ? getComputedStyle(h3).backgroundImage : '',
          headingBgClip: h3 ? (getComputedStyle(h3).webkitBackgroundClip || getComputedStyle(h3).backgroundClip) : '',
          boldColor: strong ? getComputedStyle(strong).color : '',
          italicColor: em ? getComputedStyle(em).color : '',
          bodyColor: body ? getComputedStyle(body).color : '',
          mutedColor: muted ? getComputedStyle(muted).color : '',
          linkColor: link ? getComputedStyle(link).color : '',
          inlineCodeColor: inlineCode ? getComputedStyle(inlineCode).color : '',
          inlineCodeBg: inlineCode ? getComputedStyle(inlineCode).backgroundColor : '',
          inlineCodeBorder: inlineCode ? getComputedStyle(inlineCode).borderLeftColor : '',
          blockquoteBorder: quote ? getComputedStyle(quote).borderLeftColor : '',
          userBubbleBg: bubble ? getComputedStyle(bubble).backgroundColor : '',
          userBubbleBorder: bubble ? getComputedStyle(bubble).borderLeftColor : '',
          cardHeadColor: cardHead ? getComputedStyle(cardHead).color : '',
          codeHeaderColor: codeHdr ? getComputedStyle(codeHdr).color : '',
          activeTabColor: activeTab ? getComputedStyle(activeTab).color : '',
          activeWorktreeColor: activeWt ? getComputedStyle(activeWt).color : '',
          activeThreadColor: activeThread ? getComputedStyle(activeThread).color : '',
          effortBadgeColor: effortSpan ? getComputedStyle(effortSpan).color : '',
          editorTextColor: editor ? getComputedStyle(editor).color : '',
          smoothCaretBg: smoothCaret ? getComputedStyle(smoothCaret).backgroundColor : '',
          subCaretVar: cs.getPropertyValue('--orca-sub-caret').trim(),
          subPlaceholderVar: cs.getPropertyValue('--orca-sub-placeholder').trim(),
          subSelectionBgVar: cs.getPropertyValue('--orca-sub-selection-bg').trim(),
          subAccentVar: cs.getPropertyValue('--orca-sub-text-accent').trim(),
          subBadgeVar: cs.getPropertyValue('--orca-sub-badge-text').trim(),
          subGradientGlobalVar: cs.getPropertyValue('--orca-sub-gradient-global').trim(),
          quotaFillBg: (() => { const q = document.querySelector('#orca-prism-pulse-bar .orca-pb-qfill'); return q ? getComputedStyle(q).backgroundImage : ''; })(),
          clip: mainRect && compRect ? {
            x: 0,
            y: 0,
            width: Math.min(window.innerWidth, Math.round(mainRect.right)),
            height: Math.min(window.innerHeight, Math.round(compRect.bottom + 28)),
            scale: 1,
          } : null,
        };
      })()`);
      assert.ok(probe.clip, `${subId} typography clip rect must exist`);
      const typoShot = await monitorSession.send('Page.captureScreenshot', { format: 'png', clip: probe.clip }, 8000);
      fs.writeFileSync(outPath, Buffer.from(typoShot.data, 'base64'));
      reportsMap[subId] = probe;
      closeupsMap[subId] = { label, b64: typoShot.data };
      console.log(`[smoke] Saved typography close-up (${subId}) to ${outPath}`);
      return probe;
    };

    const bbSubthemeSpecs = [
      {
        id: 'yharnam-paleblood',
        frameArch: 'yharnam-blood-altar',
        clickVariant: 'yharnam-blood-rune',
        hasButtonPalette: false,
        btnBorder: '',
        actors: ['plain-doll', 'great-one', 'dream-messenger', 'yharnam-hunter'],
        closeupPath: SCREENSHOT_BB_YHARNAM,
        hdPath: '/tmp/bb-hd-yharnam.png',
        label: 'Yharnam Paleblood  |  yharnam-blood-altar',
        typoPath: '/tmp/bb-typo-yharnam.png',
        typoLabel: 'Yharnam Paleblood  |  Aged Ivory & Oxblood',
      },
      {
        id: 'beasts-scourge',
        viaSettingsClick: true,
        frameArch: 'beasts-scourge-frame',
        clickVariant: 'beast-claw-slash',
        hasButtonPalette: true,
        btnBorder: 'rgba(217, 56, 30, 0.56)',
        actors: ['cleric-beast', 'vicar-amelia', 'blood-starved-beast'],
        closeupPath: SCREENSHOT_BB_BEASTS,
        hdPath: '/tmp/bb-hd-beasts.png',
        label: 'Scourge of Beasts  |  beasts-scourge-frame',
        typoPath: '/tmp/bb-typo-beasts.png',
        typoLabel: 'Scourge of Beasts  |  Ember & Charred Oxblood',
      },
      {
        id: 'outer-gods',
        frameArch: 'outer-gods-cosmos-frame',
        clickVariant: 'astral-call-beyond',
        hasButtonPalette: true,
        btnBorder: 'rgba(129, 140, 248, 0.54)',
        actors: ['moon-presence', 'amygdala', 'celestial-emissary'],
        closeupPath: SCREENSHOT_BB_OUTER_GODS,
        hdPath: '/tmp/bb-hd-outer-gods.png',
        label: 'Outer Gods  |  outer-gods-cosmos-frame',
        typoPath: '/tmp/bb-typo-outer-gods.png',
        typoLabel: 'Outer Gods  |  Paleblood Silver & Cosmic Indigo',
      },
      {
        id: 'great-ones',
        frameArch: 'great-ones-abyssal-frame',
        clickVariant: 'augur-abyssal-surge',
        hasButtonPalette: true,
        btnBorder: 'rgba(45, 212, 191, 0.54)',
        actors: ['ebrietas', 'rom-spider', 'orphan-kos'],
        closeupPath: SCREENSHOT_BB_GREAT_ONES,
        hdPath: '/tmp/bb-hd-great-ones.png',
        label: 'Great Ones  |  great-ones-abyssal-frame',
        typoPath: '/tmp/bb-typo-great-ones.png',
        typoLabel: 'Great Ones  |  Abyssal Teal & Insight Gold',
      },
    ];

    const bbCloseups = {};
    const bbFingerprints = {};
    const bbTypoCloseups = {};
    const bbTypoReports = {};
    for (const sp of bbSubthemeSpecs) {
      if (sp.viaSettingsClick) {
        await monitorSession.evaluate(`window.__setSettingsOpen(true)`);
        await sleep(220);
        const pillPt = await monitorSession.evaluate(`(() => {
          const box = document.querySelector('#orca-prism-settings-themes .orca-st-subtheme');
          if (box) box.scrollIntoView({ block: 'center', inline: 'nearest' });
          const btn = box?.querySelector('button.orca-st-subtheme-pill[data-subtheme-id="beasts-scourge"]') || null;
          window.__bbPillBefore1 = btn;
          if (!btn) return null;
          const r = btn.getBoundingClientRect();
          return { cx: Math.round(r.left + r.width / 2), cy: Math.round(r.top + r.height / 2) };
        })()`);
        assert.ok(pillPt, 'must locate beasts-scourge pill inside Settings');
        const preBbBridgeLen = bridgeEvents.length;
        await monitorSession.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pillPt.cx, y: pillPt.cy, button: 'none' }, 3000);
        await monitorSession.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pillPt.cx, y: pillPt.cy, button: 'left', clickCount: 1 }, 3000);
        await sleep(90);
        const bbPillSame = await monitorSession.evaluate(`window.__bbPillBefore1 === document.querySelector('#orca-prism-settings-themes button.orca-st-subtheme-pill[data-subtheme-id="beasts-scourge"]')`);
        assert.equal(bbPillSame, true, 'bloodborne subtheme pill must survive pointer hold');
        await monitorSession.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pillPt.cx, y: pillPt.cy, button: 'left', clickCount: 1 }, 3000);
        await sleep(260);
        await monitorSession.evaluate(`delete window.__bbPillBefore0; delete window.__bbPillBefore1;`);
        const bbBridgeEvs = bridgeEvents.slice(preBbBridgeLen).filter((e) => e && e.type === 'set-theme-subtheme');
        assert.ok(
          bbBridgeEvs.some((e) => e.themeId === 'bloodborne' && e.subthemeId === 'beasts-scourge'),
          'clicking beasts-scourge pill must emit set-theme-subtheme over __orcaPrismBridge'
        );
        await monitorSession.evaluate(`window.__setSettingsOpen(false)`);
        await sleep(340);
      } else if (sp.id !== 'yharnam-paleblood') {
        await monitorSession.evaluate(`window.__orcaPrism?.applySubtheme?.(${JSON.stringify(sp.id)})`);
        await sleep(340);
      }

      await monitorSession.evaluate(`window.__orcaComposerAltar?.advanceTime?.(480)`);
      const rep = await inspectActiveBbSubtheme();
      console.log(`[smoke] Bloodborne ${sp.id} live report:`, JSON.stringify(rep));
      assert.equal(rep.theme, 'bloodborne');
      assert.equal(rep.activeSubthemeId, sp.id);
      assert.equal(rep.rootSubAttr, sp.id);
      assert.equal(rep.frameArch, sp.frameArch);
      assert.equal(rep.chatFrameArch, sp.frameArch);
      assert.equal(rep.clickVariant, sp.clickVariant);
      assert.equal(rep.rootSubBtnAttr, sp.hasButtonPalette ? '1' : null);
      if (sp.hasButtonPalette) {
        assert.equal(rep.subBtnBorderVar, sp.btnBorder);
      }
      assert.equal(rep.altarOuterBorderNonZero, 0, `${sp.id} must have 0 outer 17px border pixels`);
      assert.equal(rep.chatOutOfClipNonZero, 0, `${sp.id} chat ornaments must stay strictly inside clipRect`);
      assert.equal(rep.chatInteriorOcclusionNonZero, 0, `${sp.id} chat ornaments must never obscure bubble/card/code text`);
      assert.deepEqual(rep.mascots.map((m) => m.id), sp.actors);
      for (const m of rep.mascots) {
        assert.equal(m.imgLoaded, true, `${sp.id} mascot ${m.id} must finish loading`);
        assert.ok(m.w >= 24 && m.h >= 30, `${sp.id} mascot ${m.id} must have non-zero size`);
        assert.ok(Math.abs(m.cx - rep.compCenterX) >= 34, `${sp.id} mascot ${m.id} must keep top-center crest clear`);
      }
      assert.equal(rep.bg0, bbMotherVarsBefore.bg0);
      assert.equal(rep.bg1, bbMotherVarsBefore.bg1);
      assert.equal(rep.bg2, bbMotherVarsBefore.bg2);
      assert.equal(rep.text, bbMotherVarsBefore.text);

      // Fire real click burst & verify click VFX activates and clears cleanly
      await monitorSession.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: chatVoidLayout.voidX, y: chatVoidLayout.voidY, button: 'left', clickCount: 1 }, 3000);
      await monitorSession.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: chatVoidLayout.voidX, y: chatVoidLayout.voidY, button: 'left', clickCount: 1 }, 3000);
      await sleep(75);
      const bbSubClickActive = await monitorSession.evaluate(`window.__orcaBloodClickFx?.getState?.()?.active`);
      assert.equal(bbSubClickActive, true, `${sp.id} click burst must activate`);
      await sleep(740);

      const fpInfo = await getBbAltarFingerprintAndOcclusion();
      assert.ok(fpInfo);
      assert.ok(
        fpInfo.w >= (fpInfo.compW + fpInfo.padX * 2) * 2,
        `${sp.id} altar canvas must render at >= 2x supersampled resolution (w=${fpInfo.w}, logical=${fpInfo.compW + fpInfo.padX * 2})`
      );
      assert.equal(fpInfo.altarInnerOcclusionNonZero, 0, `${sp.id} must have 0 composer interior occlusion pixels`);
      const maxBottomLimit = sp.id === 'beasts-scourge' ? 22.5 : sp.id === 'yharnam-paleblood' ? 16 : 10;
      assert.ok(
        fpInfo.maxBottomCenterOverhangPx <= maxBottomLimit,
        `${sp.id} bottom center overhang (${fpInfo.maxBottomCenterOverhangPx}px) must stay <= ${maxBottomLimit}px`
      );
      bbFingerprints[sp.id] = fpInfo.fp;
      const closeupShot = await monitorSession.send('Page.captureScreenshot', { format: 'png', clip: fpInfo.clipBox }, 8000);
      const closeupBuf = Buffer.from(closeupShot.data, 'base64');
      fs.writeFileSync(sp.closeupPath, closeupBuf);
      if (sp.hdPath) fs.writeFileSync(sp.hdPath, closeupBuf);
      bbCloseups[sp.id] = {
        label: sp.label,
        b64: closeupShot.data,
        clipBox: fpInfo.clipBox,
        compW: fpInfo.compW,
        compH: fpInfo.compH,
        relLeft: fpInfo.relLeft,
        relTop: fpInfo.relTop,
      };
      console.log(`[smoke] Saved Bloodborne 2x close-up to ${sp.closeupPath} & ${sp.hdPath}`);
      await captureSubthemeTypoReportAndShot(sp.id, sp.typoLabel, sp.typoPath, bbTypoReports, bbTypoCloseups);

      if (sp.id === 'beasts-scourge') {
        assert.ok(rep.altarFurStrandCount >= 380, `beasts-scourge must expose >= 380 fur strands, got ${rep.altarFurStrandCount}`);
        assert.ok(rep.altarBeastClawCount >= 28, `beasts-scourge must expose >= 28 beast claws, got ${rep.altarBeastClawCount}`);
        assert.ok(rep.altarBloodDropCount >= 18, `beasts-scourge must expose >= 18 blood drip emitters, got ${rep.altarBloodDropCount}`);
        assert.ok(rep.chatBloodDropCount >= 2, `beasts-scourge chat cards must expose >= 2 blood drip emitters, got ${rep.chatBloodDropCount}`);
        assert.ok(
          fpInfo.maxTopCenterRisePx <= 14.5,
          `beasts-scourge top-center rise (${fpInfo.maxTopCenterRisePx}px) must stay <= 14.5px to clear floating pill`
        );
        assert.ok(
          fpInfo.maxBottomLeftStatusOverhangPx <= 10.0,
          `beasts-scourge bottom-left status zone overhang (${fpInfo.maxBottomLeftStatusOverhangPx}px) must stay <= 10px`
        );
        assert.ok(
          fpInfo.maxBottomRightStatusOverhangPx <= 10.0,
          `beasts-scourge bottom-right status zone overhang (${fpInfo.maxBottomRightStatusOverhangPx}px) must stay <= 10px`
        );
        assert.ok(
          fpInfo.topMidDensity.colCoverage >= 0.90 && fpInfo.topMidDensity.avgThicknessPx >= 7.5,
          `beasts-scourge top rail mid-span must have rich lush coverage (${JSON.stringify(fpInfo.topMidDensity)})`
        );
        assert.ok(
          fpInfo.bottomMidDensity.colCoverage >= 0.90 && fpInfo.bottomMidDensity.avgThicknessPx >= 7.5,
          `beasts-scourge bottom rail mid-span must have rich lush coverage (${JSON.stringify(fpInfo.bottomMidDensity)})`
        );

        // Feral C1 click/focus/updateConfig continuity verification at t >= 50s + 3-frame motion proof + 2.5x balanced rails comparison
        const feralGeo = await monitorSession.evaluate(`(() => {
          const comp = document.querySelector('.native-chat-composer-card');
          const chatCard = document.querySelector('.group\\\\/chat-card') || document.querySelector('[data-native-chat-message-author="user"] > div.bg-chat-user-surface');
          const ed = document.getElementById('composer-editor');
          const cr = comp?.getBoundingClientRect();
          const chR = chatCard?.getBoundingClientRect();
          const edR = ed?.getBoundingClientRect();
          const fullTop = chR ? Math.max(0, Math.round(chR.top) - 24) : Math.max(0, Math.round(cr.top) - 190);
          return {
            compLeft: Math.round(cr.left),
            compTop: Math.round(cr.top),
            compW: Math.round(cr.width),
            compH: Math.round(cr.height),
            chatCardRect: chR ? { left: Math.round(chR.left), top: Math.round(chR.top), width: Math.round(chR.width), height: Math.round(chR.height) } : null,
            edPt: edR ? { x: Math.round(edR.left + 20), y: Math.round(edR.top + 12) } : { x: Math.round(cr.left + 40), y: Math.round(cr.top + 24) },
            fullClip: {
              x: Math.max(0, Math.round(cr.left) - 84),
              y: fullTop,
              width: Math.min(window.innerWidth - Math.max(0, Math.round(cr.left) - 84), Math.round(cr.width) + 168),
              height: Math.min(window.innerHeight - fullTop, Math.round(cr.bottom + 44) - fullTop),
              scale: 2,
            },
            balancedFullClip: {
              x: Math.max(0, Math.round(cr.left) - 68),
              y: Math.max(0, Math.round(cr.top) - 96),
              width: Math.min(window.innerWidth - Math.max(0, Math.round(cr.left) - 68), Math.round(cr.width) + 136),
              height: Math.min(window.innerHeight - Math.max(0, Math.round(cr.top) - 96), Math.round(cr.height) + 138),
              scale: 2,
            },
          };
        })()`);
        const fullShot = await monitorSession.send('Page.captureScreenshot', { format: 'png', clip: feralGeo.fullClip }, 8000);
        fs.writeFileSync('/tmp/bb-beasts-feral-full.png', Buffer.from(fullShot.data, 'base64'));
        const balancedFullShot = await monitorSession.send('Page.captureScreenshot', { format: 'png', clip: feralGeo.balancedFullClip }, 8000);
        fs.writeFileSync('/tmp/bb-beasts-balanced-full.png', Buffer.from(balancedFullShot.data, 'base64'));
        console.log('[smoke] Saved /tmp/bb-beasts-feral-full.png & /tmp/bb-beasts-balanced-full.png');

        // 3 time-separated frames (t = 0.0s, +1.8s, +3.6s) + C1 continuity check across real click at t >= 50s
        await monitorSession.evaluate(`window.__orcaComposerAltar?.advanceTime?.(50000); window.__orcaBloodChatTentacles?.advanceTime?.(50000);`);
        const c1Before = await monitorSession.evaluate(`window.__orcaComposerAltar?.getState?.()?.motionSnapshot || null`);
        await monitorSession.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: feralGeo.edPt.x, y: feralGeo.edPt.y, button: 'left', clickCount: 1 }, 3000);
        await monitorSession.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: feralGeo.edPt.x, y: feralGeo.edPt.y, button: 'left', clickCount: 1 }, 3000);
        await monitorSession.evaluate(`window.__orcaPrism?.updateConfig?.({ theme: 'bloodborne', themeSubthemes: { ...(window.__orcaPrism?.config?.themeSubthemes || {}), bloodborne: 'beasts-scourge' } }); window.__orcaComposerAltar?.advanceTime?.(16.7);`);
        const c1After = await monitorSession.evaluate(`window.__orcaComposerAltar?.getState?.()?.motionSnapshot || null`);
        assert.ok(c1Before && c1After, 'beasts-scourge motionSnapshot must exist across click continuity');
        for (const t0 of c1Before.tips || []) {
          const t1 = (c1After.tips || []).find((x) => x.id === t0.id);
          assert.ok(t1, `beasts-scourge missing fur tip ${t0.id}`);
          assert.ok(Math.hypot(t1.x - t0.x, t1.y - t0.y) < 3.0, `beasts-scourge fur tip ${t0.id} jumped`);
        }
        for (const d0 of c1Before.drops || []) {
          const d1 = (c1After.drops || []).find((x) => x.id === d0.id);
          assert.ok(d1, `beasts-scourge missing blood drip ${d0.id}`);
          const dp = (d1.p - d0.p + 1) % 1;
          assert.ok(dp >= 0 && dp < 0.08, `beasts-scourge blood drip ${d0.id} phase jumped`);
        }
        for (const pk of ['furSwayPhase', 'furBreezePhase', 'bloodDripClock', 'furnacePulsePhase', 'emberClock']) {
          const dPhase = c1After[pk] - c1Before[pk];
          assert.ok(dPhase >= 0 && dPhase < 0.75, `beasts-scourge ${pk} jumped on click (${c1Before[pk]} -> ${c1After[pk]})`);
        }

        const motionFrames = [];
        for (const [label, stepMs] of [['t = 0.0s', 0], ['t = +1.8s', 1800], ['t = +3.6s', 1800]]) {
          if (stepMs > 0) {
            await monitorSession.evaluate(`window.__orcaComposerAltar?.advanceTime?.(${stepMs}); window.__orcaBloodChatTentacles?.advanceTime?.(${stepMs});`);
          }
          const frameCheck = await inspectActiveBbSubtheme();
          assert.equal(frameCheck.altarOuterBorderNonZero, 0, `beasts-scourge ${label} must keep outer17pxPainted === 0`);
          const shot = await monitorSession.send('Page.captureScreenshot', { format: 'png', clip: fpInfo.clipBox }, 8000);
          motionFrames.push({ label, b64: shot.data });
        }

        // Compose 2.5x feral detail crops + 2.5x 4-rail balance sheet + 3-frame motion sheets
        const feralSheets = await monitorSession.send(
          'Runtime.evaluate',
          {
            expression: `(async (fullB64, balancedB64, motionFrames, geo, clipBox) => {
              const loadImg = (b64) => new Promise((resolve, reject) => {
                const img = new Image();
                img.onload = () => resolve(img);
                img.onerror = reject;
                img.src = 'data:image/png;base64,' + b64;
              });
              const fullIm = await loadImg(fullB64);
              const balIm = await loadImg(balancedB64);
              const fScaleX = fullIm.width / Math.max(1, geo.fullClip.width);
              const fScaleY = fullIm.height / Math.max(1, geo.fullClip.height);
              const cLeft = (geo.compLeft - geo.fullClip.x) * fScaleX;
              const cTop = (geo.compTop - geo.fullClip.y) * fScaleY;
              const cW = geo.compW * fScaleX;
              const cH = geo.compH * fScaleY;
              const chR = geo.chatCardRect;
              const chatCrop = chR
                ? { sx: (chR.left - geo.fullClip.x - 30) * fScaleX, sy: (chR.top - geo.fullClip.y - 24) * fScaleY, sw: 140 * fScaleX, sh: 110 * fScaleY }
                : { sx: cLeft + cW - 72 * fScaleX, sy: cTop - 22 * fScaleY, sw: 118 * fScaleX, sh: (geo.compH + 44) * fScaleY };

              const cropDefs = [
                { title: 'Top-Left Corner: Claws & Blood Fur (2.8x)', sx: cLeft - 42 * fScaleX, sy: cTop - 32 * fScaleY, sw: 96 * fScaleX, sh: 82 * fScaleY },
                { title: 'Left Flank: Swaying Fur & Drip Lanes (2.5x)', sx: cLeft - 48 * fScaleX, sy: cTop - 10 * fScaleY, sw: 92 * fScaleX, sh: (geo.compH + 48) * fScaleY },
                { title: 'Top-Center Low-Profile Fang Clasp (2.8x)', sx: cLeft + cW * 0.5 - 56 * fScaleX, sy: cTop - 30 * fScaleY, sw: 112 * fScaleX, sh: 64 * fScaleY },
                { title: 'Right Flank & Chat Card Claws/Fur (2.5x)', ...chatCrop },
              ];
              const pad = 18, labelH = 32, cw = 420, ch = 310;
              const cv1 = document.createElement('canvas');
              cv1.width = 2 * cw + 3 * pad;
              cv1.height = 2 * (ch + labelH) + 3 * pad;
              const x1 = cv1.getContext('2d');
              x1.fillStyle = '#07070B';
              x1.fillRect(0, 0, cv1.width, cv1.height);
              x1.font = 'bold 18px -apple-system, BlinkMacSystemFont, sans-serif';
              cropDefs.forEach((c, idx) => {
                const col = idx % 2, row = Math.floor(idx / 2);
                const dx = pad + col * (cw + pad), dy = pad + row * (ch + labelH + pad);
                x1.fillStyle = '#F3EFE6';
                x1.fillText(c.title, dx + 4, dy + 22);
                x1.fillStyle = '#0B0B11';
                x1.fillRect(dx, dy + labelH, cw, ch);
                const sx = Math.max(0, Math.min(fullIm.width - 10, c.sx));
                const sy = Math.max(0, Math.min(fullIm.height - 10, c.sy));
                const sw = Math.min(fullIm.width - sx, c.sw);
                const sh = Math.min(fullIm.height - sy, c.sh);
                const fit = Math.min(cw / sw, ch / sh);
                const dw = sw * fit, dh = sh * fit;
                x1.drawImage(fullIm, sx, sy, sw, sh, dx + (cw - dw) * 0.5, dy + labelH + (ch - dh) * 0.5, dw, dh);
              });

              // 2.5x 4-panel rail balance close-up: Top Rail Mid-Section, Bottom Rail Mid-Section, Left Flank, Right Flank
              const bScaleX = balIm.width / Math.max(1, geo.balancedFullClip.width);
              const bScaleY = balIm.height / Math.max(1, geo.balancedFullClip.height);
              const bLeft = (geo.compLeft - geo.balancedFullClip.x) * bScaleX;
              const bTop = (geo.compTop - geo.balancedFullClip.y) * bScaleY;
              const bW = geo.compW * bScaleX;
              const bH = geo.compH * bScaleY;
              const railDefs = [
                { title: 'Top Rail Mid-Section (2.5x): Fur + Claws + Clear Center', sx: bLeft + bW * 0.24, sy: bTop - 36 * bScaleY, sw: bW * 0.52, sh: 58 * bScaleY },
                { title: 'Bottom Rail Mid-Section (2.5x): Fur + Claws + Blood Drips', sx: bLeft + bW * 0.24, sy: bTop + bH - 20 * bScaleY, sw: bW * 0.52, sh: 58 * bScaleY },
                { title: 'Left Flank & Corners (2.5x)', sx: bLeft - 44 * bScaleX, sy: bTop - 20 * bScaleY, sw: 88 * bScaleX, sh: bH + 46 * bScaleY },
                { title: 'Right Flank & Corners (2.5x)', sx: bLeft + bW - 44 * bScaleX, sy: bTop - 20 * bScaleY, sw: 88 * bScaleX, sh: bH + 46 * bScaleY },
              ];
              const rw = 520, rh = 240;
              const cvBal = document.createElement('canvas');
              cvBal.width = 2 * rw + 3 * pad;
              cvBal.height = 2 * (rh + labelH) + 3 * pad;
              const xBal = cvBal.getContext('2d');
              xBal.fillStyle = '#07070B';
              xBal.fillRect(0, 0, cvBal.width, cvBal.height);
              xBal.font = 'bold 17px -apple-system, BlinkMacSystemFont, sans-serif';
              railDefs.forEach((c, idx) => {
                const col = idx % 2, row = Math.floor(idx / 2);
                const dx = pad + col * (rw + pad), dy = pad + row * (rh + labelH + pad);
                xBal.fillStyle = '#F3EFE6';
                xBal.fillText(c.title, dx + 4, dy + 22);
                xBal.fillStyle = '#0B0B11';
                xBal.fillRect(dx, dy + labelH, rw, rh);
                const sx = Math.max(0, Math.min(balIm.width - 10, c.sx));
                const sy = Math.max(0, Math.min(balIm.height - 10, c.sy));
                const sw = Math.min(balIm.width - sx, c.sw);
                const sh = Math.min(balIm.height - sy, c.sh);
                const fit = Math.min(rw / sw, rh / sh);
                const dw = sw * fit, dh = sh * fit;
                xBal.drawImage(balIm, sx, sy, sw, sh, dx + (rw - dw) * 0.5, dy + labelH + (rh - dh) * 0.5, dw, dh);
              });

              const mImgs = await Promise.all(motionFrames.map((m) => loadImg(m.b64)));
              const mScaleX = mImgs[0].width / Math.max(1, clipBox.width);
              const mScaleY = mImgs[0].height / Math.max(1, clipBox.height);
              const mcLeft = (geo.compLeft - clipBox.x) * mScaleX;
              const mcTop = (geo.compTop - clipBox.y) * mScaleY;
              const mw = 320, mh = 420;
              const cv2 = document.createElement('canvas');
              cv2.width = 3 * mw + 4 * pad;
              cv2.height = mh + labelH + 2 * pad;
              const x2 = cv2.getContext('2d');
              x2.fillStyle = '#07070B';
              x2.fillRect(0, 0, cv2.width, cv2.height);
              x2.font = 'bold 19px -apple-system, BlinkMacSystemFont, sans-serif';
              mImgs.forEach((im, idx) => {
                const dx = pad + idx * (mw + pad), dy = pad;
                x2.fillStyle = '#F3EFE6';
                x2.fillText('Left Flank Motion ' + motionFrames[idx].label, dx + 4, dy + 22);
                x2.fillStyle = '#0B0B11';
                x2.fillRect(dx, dy + labelH, mw, mh);
                const sx = Math.max(0, mcLeft - 52 * mScaleX);
                const sy = Math.max(0, mcTop - 22 * mScaleY);
                const sw = Math.min(im.width - sx, 98 * mScaleX);
                const sh = Math.min(im.height - sy, (geo.compH + 56) * mScaleY);
                const fit = Math.min(mw / sw, mh / sh);
                const dw = sw * fit, dh = sh * fit;
                x2.drawImage(im, sx, sy, sw, sh, dx + (mw - dw) * 0.5, dy + labelH + (mh - dh) * 0.5, dw, dh);
              });

              // Bottom-center fur + claws + dripping blood 3-frame motion zoom sheet
              const bmw = 440, bmh = 210;
              const cv3 = document.createElement('canvas');
              cv3.width = 3 * bmw + 4 * pad;
              cv3.height = bmh + labelH + 2 * pad;
              const x3 = cv3.getContext('2d');
              x3.fillStyle = '#07070B';
              x3.fillRect(0, 0, cv3.width, cv3.height);
              x3.font = 'bold 18px -apple-system, BlinkMacSystemFont, sans-serif';
              mImgs.forEach((im, idx) => {
                const dx = pad + idx * (bmw + pad), dy = pad;
                x3.fillStyle = '#F3EFE6';
                x3.fillText('Bottom-Center Fur/Claws/Drips ' + motionFrames[idx].label, dx + 4, dy + 22);
                x3.fillStyle = '#0B0B11';
                x3.fillRect(dx, dy + labelH, bmw, bmh);
                const sx = Math.max(0, mcLeft + geo.compW * 0.30 * mScaleX);
                const sy = Math.max(0, mcTop + (geo.compH - 18) * mScaleY);
                const sw = Math.min(im.width - sx, geo.compW * 0.40 * mScaleX);
                const sh = Math.min(im.height - sy, 58 * mScaleY);
                const fit = Math.min(bmw / sw, bmh / sh);
                const dw = sw * fit, dh = sh * fit;
                x3.drawImage(im, sx, sy, sw, sh, dx + (bmw - dw) * 0.5, dy + labelH + (bmh - dh) * 0.5, dw, dh);
              });
              return {
                cropsUrl: cv1.toDataURL('image/png'),
                railsUrl: cvBal.toDataURL('image/png'),
                motionUrl: cv2.toDataURL('image/png'),
                botMotionUrl: cv3.toDataURL('image/png'),
              };
            })(${JSON.stringify(fullShot.data)}, ${JSON.stringify(balancedFullShot.data)}, ${JSON.stringify(motionFrames)}, ${JSON.stringify(feralGeo)}, ${JSON.stringify(fpInfo.clipBox)})`,
            returnByValue: true,
            awaitPromise: true,
          },
          12000
        );
        const fRes = feralSheets?.result?.value || {};
        fs.writeFileSync('/tmp/bb-beasts-feral-crops.png', Buffer.from(String(fRes.cropsUrl || '').replace(/^data:image\/png;base64,/, ''), 'base64'));
        fs.writeFileSync('/tmp/bb-beasts-balanced-rails-2.5x.png', Buffer.from(String(fRes.railsUrl || '').replace(/^data:image\/png;base64,/, ''), 'base64'));
        fs.writeFileSync('/tmp/bb-beasts-feral-motion-3frames.png', Buffer.from(String(fRes.motionUrl || '').replace(/^data:image\/png;base64,/, ''), 'base64'));
        fs.writeFileSync('/tmp/bb-beasts-balanced-motion-3frames.png', Buffer.from(String(fRes.botMotionUrl || '').replace(/^data:image\/png;base64,/, ''), 'base64'));
        console.log('[smoke] Saved /tmp/bb-beasts-feral-crops.png, /tmp/bb-beasts-balanced-rails-2.5x.png, /tmp/bb-beasts-feral-motion-3frames.png & /tmp/bb-beasts-balanced-motion-3frames.png');
      }
    }

    // Verify unmistakable architectural pixel & alpha-silhouette differentiation across all 4 Bloodborne sub-themes (6 pairs)
    const bbFpIds = ['yharnam-paleblood', 'beasts-scourge', 'outer-gods', 'great-ones'];
    for (let i = 0; i < bbFpIds.length; i += 1) {
      for (let j = i + 1; j < bbFpIds.length; j += 1) {
        const a = bbFingerprints[bbFpIds[i]];
        const b = bbFingerprints[bbFpIds[j]];
        assert.equal(a.length, b.length, `Bloodborne altar fingerprint size mismatch ${bbFpIds[i]} vs ${bbFpIds[j]}`);
        let alphaDiff = 0;
        let colorDiff = 0;
        for (let k = 0; k < a.length; k += 4) {
          if (Math.abs(a[k + 3] - b[k + 3]) > 24) alphaDiff += 1;
          if (Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2]) > 48) {
            colorDiff += 1;
          }
        }
        assert.ok(
          alphaDiff >= 120 && colorDiff >= 250,
          `Bloodborne sub-themes ${bbFpIds[i]} vs ${bbFpIds[j]} must have genuinely distinct frame silhouettes (alphaDiff=${alphaDiff}, colorDiff=${colorDiff})`
        );
      }
    }

    // Compose 2x2 comparison sheet (/tmp/bb-subthemes-compare.png)
    const bb4Panels = bbFpIds.map((id) => bbCloseups[id]);
    const bbCompareEval = await monitorSession.send(
      'Runtime.evaluate',
      {
        expression: `(async (panels) => {
          const loadImg = (b64) => new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = 'data:image/png;base64,' + b64;
          });
          const imgs = await Promise.all(panels.map((p) => loadImg(p.b64)));
          const pad = 20;
          const labelH = 34;
          const cols = 2;
          const rows = 2;
          const pw = Math.max(...imgs.map((im) => im.width));
          const ph = Math.max(...imgs.map((im) => im.height));
          const cv = document.createElement('canvas');
          cv.width = cols * pw + (cols + 1) * pad;
          cv.height = rows * (ph + labelH) + (rows + 1) * pad;
          const ctx = cv.getContext('2d');
          ctx.fillStyle = '#07070B';
          ctx.fillRect(0, 0, cv.width, cv.height);
          ctx.font = 'bold 24px -apple-system, BlinkMacSystemFont, sans-serif';
          imgs.forEach((im, idx) => {
            const c = idx % cols;
            const r = Math.floor(idx / cols);
            const x = pad + c * (pw + pad);
            const y = pad + r * (ph + labelH + pad);
            ctx.fillStyle = '#F3EFE6';
            ctx.fillText(panels[idx].label, x + 6, y + 24);
            ctx.drawImage(im, x, y + labelH, pw, ph);
          });
          return cv.toDataURL('image/png');
        })(${JSON.stringify(bb4Panels)})`,
        returnByValue: true,
        awaitPromise: true,
      },
      12000
    );
    const bbCompareB64 = String(bbCompareEval?.result?.value || '').replace(/^data:image\/png;base64,/, '');
    assert.ok(bbCompareB64.length > 2000, 'must compose Bloodborne 2x2 comparison contact sheet');
    const bbCompareBuf = Buffer.from(bbCompareB64, 'base64');
    fs.writeFileSync(SCREENSHOT_BB_COMPARE, bbCompareBuf);
    fs.writeFileSync('/tmp/bb-hd-compare-4.png', bbCompareBuf);
    console.log(`[smoke] Saved Bloodborne 2x2 comparison contact sheet to ${SCREENSHOT_BB_COMPARE} & /tmp/bb-hd-compare-4.png`);

    // Compose zoomed 2.5x detail crop contact sheet (/tmp/bb-hd-details-crops.png): Center Crest + Top-Left Corner + Right Flank for all 4 sub-themes
    const bbDetailPanels = bbFpIds.map((id) => ({
      id,
      label: bbCloseups[id].label,
      b64: bbCloseups[id].b64,
      clipBox: bbCloseups[id].clipBox,
      compW: bbCloseups[id].compW,
      compH: bbCloseups[id].compH,
      relLeft: bbCloseups[id].relLeft,
      relTop: bbCloseups[id].relTop,
    }));
    const bbDetailEval = await monitorSession.send(
      'Runtime.evaluate',
      {
        expression: `(async (panels) => {
          const loadImg = (b64) => new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = 'data:image/png;base64,' + b64;
          });
          const imgs = await Promise.all(panels.map((p) => loadImg(p.b64)));
          const pad = 16;
          const labelW = 240;
          const cellW = 320;
          const cellH = 220;
          const headerH = 38;
          const cv = document.createElement('canvas');
          cv.width = labelW + 3 * (cellW + pad) + pad;
          cv.height = headerH + imgs.length * (cellH + pad) + pad;
          const ctx = cv.getContext('2d');
          ctx.fillStyle = '#07070B';
          ctx.fillRect(0, 0, cv.width, cv.height);
          ctx.font = 'bold 18px -apple-system, BlinkMacSystemFont, sans-serif';
          ctx.fillStyle = '#E6D6BC';
          const colTitles = ['Center Crest (2.5x+)', 'Top-Left Corner (2.5x+)', 'Right Flank & Pilaster/Chain (2.5x+)'];
          colTitles.forEach((t, ci) => ctx.fillText(t, labelW + ci * (cellW + pad) + 8, 26));
          imgs.forEach((im, ri) => {
            const p = panels[ri];
            const scaleX = im.width / Math.max(1, p.clipBox.width);
            const scaleY = im.height / Math.max(1, p.clipBox.height);
            const y = headerH + ri * (cellH + pad);
            ctx.fillStyle = '#F3EFE6';
            ctx.font = 'bold 16px -apple-system, BlinkMacSystemFont, sans-serif';
            ctx.fillText(p.id, 14, y + cellH * 0.5);
            const compTop = p.relTop * scaleY;
            const compLeft = p.relLeft * scaleX;
            const compW = p.compW * scaleX;
            const compH = p.compH * scaleY;
            const crops = [
              { sx: compLeft + compW * 0.5 - 58 * scaleX, sy: compTop - 32 * scaleY, sw: 116 * scaleX, sh: 64 * scaleY },
              { sx: compLeft - 36 * scaleX, sy: compTop - 28 * scaleY, sw: 88 * scaleX, sh: 72 * scaleY },
              { sx: compLeft + compW - 22 * scaleX, sy: compTop - 16 * scaleY, sw: 76 * scaleX, sh: compH + 32 * scaleY },
            ];
            crops.forEach((c, ci) => {
              const dx = labelW + ci * (cellW + pad);
              ctx.fillStyle = '#0B0B11';
              ctx.fillRect(dx, y, cellW, cellH);
              ctx.strokeStyle = 'rgba(200, 185, 160, 0.28)';
              ctx.strokeRect(dx - 1, y - 1, cellW + 2, cellH + 2);
              const sx = Math.max(0, Math.min(im.width - 10, c.sx));
              const sy = Math.max(0, Math.min(im.height - 10, c.sy));
              const sw = Math.min(im.width - sx, c.sw);
              const sh = Math.min(im.height - sy, c.sh);
              const fit = Math.min(cellW / sw, cellH / sh);
              const dw = sw * fit;
              const dh = sh * fit;
              ctx.drawImage(im, sx, sy, sw, sh, dx + (cellW - dw) * 0.5, y + (cellH - dh) * 0.5, dw, dh);
            });
          });
          return cv.toDataURL('image/png');
        })(${JSON.stringify(bbDetailPanels)})`,
        returnByValue: true,
        awaitPromise: true,
      },
      12000
    );
    const bbDetailB64 = String(bbDetailEval?.result?.value || '').replace(/^data:image\/png;base64,/, '');
    assert.ok(bbDetailB64.length > 2000, 'must compose Bloodborne detail crops contact sheet');
    fs.writeFileSync('/tmp/bb-hd-details-crops.png', Buffer.from(bbDetailB64, 'base64'));
    console.log('[smoke] Saved Bloodborne 2.5x detail crops contact sheet to /tmp/bb-hd-details-crops.png');

    // Verify all 4 Bloodborne sub-themes apply unmistakable computed typography & UI accent text colors
    const bbTypoMatrix = bbFpIds.map((id) => ({ id, ...bbTypoReports[id] }));
    console.log('[smoke] Bloodborne 4-subtheme computed typography matrix:', JSON.stringify(bbTypoMatrix.map((t) => ({
      id: t.id,
      heading: t.headingColor,
      bold: t.boldColor,
      link: t.linkColor,
      inlineCode: t.inlineCodeColor,
      inlineCodeBg: t.inlineCodeBg,
      quoteBorder: t.blockquoteBorder,
      userBubbleBorder: t.userBubbleBorder,
      activeTab: t.activeTabColor,
      activeNav: t.activeWorktreeColor,
      effortBadge: t.effortBadgeColor,
      caretVar: t.subCaretVar,
    })), null, 2));
    for (const t of bbTypoMatrix) {
      assert.equal(t.rootSubTextAttr, '1', `${t.id} must set data-orca-sub-text="1"`);
      assert.ok(t.subCaretVar && t.subPlaceholderVar && t.subAccentVar && t.subBadgeVar, `${t.id} must emit --orca-sub-* vars`);
    }
    assert.equal(new Set(bbTypoMatrix.map((t) => t.headingColor)).size, 4, 'all 4 Bloodborne sub-themes must have distinct computed heading color');
    assert.equal(new Set(bbTypoMatrix.map((t) => t.boldColor)).size, 4, 'all 4 Bloodborne sub-themes must have distinct computed bold color');
    assert.equal(new Set(bbTypoMatrix.map((t) => t.linkColor)).size, 4, 'all 4 Bloodborne sub-themes must have distinct computed link color');
    assert.equal(new Set(bbTypoMatrix.map((t) => t.inlineCodeColor)).size, 4, 'all 4 Bloodborne sub-themes must have distinct computed inline code text color');
    assert.equal(new Set(bbTypoMatrix.map((t) => t.inlineCodeBg)).size, 4, 'all 4 Bloodborne sub-themes must have distinct computed inline code bg');
    assert.equal(new Set(bbTypoMatrix.map((t) => t.blockquoteBorder)).size, 4, 'all 4 Bloodborne sub-themes must have distinct computed blockquote border color');
    assert.equal(new Set(bbTypoMatrix.map((t) => t.activeTabColor)).size, 4, 'all 4 Bloodborne sub-themes must have distinct active tab color');
    assert.equal(new Set(bbTypoMatrix.map((t) => t.subCaretVar)).size, 4, 'all 4 Bloodborne sub-themes must have distinct composer caret color');
    assert.equal(new Set(bbTypoMatrix.map((t) => t.effortBadgeColor)).size, 4, 'all 4 Bloodborne sub-themes must have distinct effort badge color');

    const bbTypo4Panels = bbFpIds.map((id) => bbTypoCloseups[id]);
    const bbTypoCompare4B64 = await composeGridContactSheet(bbTypo4Panels, 2, 2);
    assert.ok(bbTypoCompare4B64.length > 2000, 'must compose Bloodborne 4-panel typography comparison contact sheet');
    fs.writeFileSync(SCREENSHOT_BB_TYPO_COMPARE, Buffer.from(bbTypoCompare4B64, 'base64'));
    console.log(`[smoke] Saved Bloodborne 4-panel typography comparison contact sheet to ${SCREENSHOT_BB_TYPO_COMPARE}`);

    // Restore default yharnam-paleblood & reply-box nodes before warhammer-chaos section
    await monitorSession.evaluate(`(() => {
      window.__orcaPrism?.applySubtheme?.('yharnam-paleblood');
      const reply = document.getElementById('reply-box');
      if (reply && Array.isArray(window.__bbSavedReplyNodes)) {
        for (const n of window.__bbSavedReplyNodes) reply.appendChild(n);
      }
      delete window.__bbSavedReplyNodes;
      const scope = document.querySelector('[data-native-chat-composer-scope]');
      if (scope && window.__bbSavedScopePad !== undefined) {
        scope.style.paddingBottom = window.__bbSavedScopePad;
      }
      delete window.__bbSavedScopePad;
    })()`);
    await sleep(450);
    await monitorSession.evaluate(`(() => {
      const link = document.querySelector('#reply-box .native-chat-markdown a');
      if (link) {
        link.getAnimations?.().forEach((anim) => anim.finish());
      }
      return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    })()`);
    const bbRestored = await monitorSession.evaluate(`(() => {
      const html = document.documentElement;
      const h3 = document.querySelector('#reply-box .native-chat-markdown h3');
      const link = document.querySelector('#reply-box .native-chat-markdown a');
      return {
        activeSub: window.__orcaPrism?.activeSubthemeId || null,
        linkVar: getComputedStyle(html).getPropertyValue('--orca-chat-link-color').trim(),
        headingColor: h3 ? getComputedStyle(h3).color : '',
        linkColor: link ? getComputedStyle(link).color : '',
      };
    })()`);
    console.log('[smoke] Bloodborne restored yharnam-paleblood check:', JSON.stringify(bbRestored));
    assert.equal(bbRestored.headingColor, bbTypoReports['yharnam-paleblood'].headingColor, 'restoring yharnam-paleblood must restore baseline heading color');
    assert.equal(bbRestored.linkColor, bbTypoReports['yharnam-paleblood'].linkColor, 'restoring yharnam-paleblood must restore baseline link color');

    // 7a-ter. Flagship warhammer-chaos (Chaos Warp Altar + Chat Dialog Warp + Click VFX + Zero Border/Occlusion + Continuity)
    // Trim extra raw text nodes appended to #reply-box by the earlier streaming probe so the composer sits cleanly inside viewport with bottom breathing room; restore right after 7a-quater
    await monitorSession.evaluate(`(() => {
      const reply = document.getElementById('reply-box');
      if (reply) {
        window.__whSavedReplyNodes = [];
        for (const n of [...reply.childNodes]) {
          if (n.nodeType === 3) {
            window.__whSavedReplyNodes.push(n);
            n.remove();
          }
        }
      }
      const scope = document.querySelector('[data-native-chat-composer-scope]');
      if (scope) {
        scope.style.paddingBottom = '26px';
      }
    })()`);
    await monitorSession.evaluate(`window.__setSettingsOpen(true)`);
    await sleep(220);
    await performHumanHoldClickOnThemeCard('warhammer-chaos');
    const afterWhClickInSettings = await monitorSession.evaluate(`(() => ({
      activeThemeId: window.__orcaPrism?.state?.activeThemeId || null,
      mascotMode: window.__orcaPrism?.state?.mascotMode || null,
      interactionFx: window.__orcaPrism?.state?.interactionFx || null,
      clickEffect: window.__orcaPrism?.state?.clickEffect || null,
      composerFrame: window.__orcaPrism?.state?.composerFrame || null,
      whCardActive: document.querySelector('#orca-prism-settings-themes button.orca-st-card[data-theme-id="warhammer-chaos"]')?.getAttribute('data-active') || null,
    }))()`);
    assert.equal(afterWhClickInSettings.activeThemeId, 'warhammer-chaos');
    assert.equal(afterWhClickInSettings.mascotMode, 'sprite-pack');
    assert.equal(afterWhClickInSettings.interactionFx, 'chaos-warp-forge');
    assert.equal(afterWhClickInSettings.clickEffect, 'chaos-warp-rift');
    assert.equal(afterWhClickInSettings.composerFrame, 'chaos-warp-altar');
    assert.equal(afterWhClickInSettings.whCardActive, '1');
    await monitorSession.evaluate(`window.__setSettingsOpen(false)`);
    await sleep(320);

    const whReport = await monitorSession.evaluate(`(() => {
      const html = document.documentElement;
      const altar = document.getElementById('orca-prism-chaos-altar');
      const altarCanvas = altar?.querySelector('canvas.orca-wh-altar-canvas');
      const chatCanvas = document.getElementById('orca-prism-chaos-chat-canvas');
      const comp = document.querySelector('.native-chat-composer-card');
      const editor = document.getElementById('composer-editor');
      const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 2), 3);

      let altarOuterBorderNonZero = 0;
      if (altarCanvas) {
        const ctx = altarCanvas.getContext('2d');
        const w = altarCanvas.width;
        const h = altarCanvas.height;
        const margin = Math.floor(17 * dpr);
        const data = ctx ? ctx.getImageData(0, 0, w, h).data : [];
        for (let y = 0; y < h; y += 1) {
          for (let x = 0; x < w; x += 1) {
            if (x < margin || x >= w - margin || y < margin || y >= h - margin) {
              if (data[(y * w + x) * 4 + 3] > 6) altarOuterBorderNonZero += 1;
            }
          }
        }
      }

      const altarState = window.__orcaChaosWarpAltar?.getState?.() || null;
      const chatState = altarState?.chatWarp || null;
      let chatOutOfClipNonZero = 0;
      let chatInteriorOcclusionNonZero = 0;
      if (chatCanvas && chatState?.clipRect) {
        const ctx = chatCanvas.getContext('2d');
        const w = chatCanvas.width;
        const h = chatCanvas.height;
        const data = ctx ? ctx.getImageData(0, 0, w, h).data : [];
        const c = chatState.clipRect;
        const cx0 = Math.floor(c.left * dpr);
        const cy0 = Math.floor(c.top * dpr);
        const cx1 = Math.ceil((c.left + c.width) * dpr);
        const cy1 = Math.ceil((c.top + c.height) * dpr);
        for (let y = 0; y < h; y += 2) {
          for (let x = 0; x < w; x += 2) {
            if (x < cx0 - 2 || x > cx1 + 2 || y < cy0 - 2 || y > cy1 + 2) {
              if (data[(y * w + x) * 4 + 3] > 8) chatOutOfClipNonZero += 1;
            }
          }
        }
        const targets = [
          ...document.querySelectorAll('[data-native-chat-message-author="user"] > div.bg-chat-user-surface'),
          ...document.querySelectorAll('.group\\\\/chat-card'),
          ...document.querySelectorAll('[data-native-chat-code-block]'),
        ];
        for (const t of targets) {
          const r = t.getBoundingClientRect();
          if (r.width < 60 || r.height < 40) continue;
          const ix0 = Math.max(0, Math.floor((r.left + 14) * dpr));
          const iy0 = Math.max(0, Math.floor((r.top + 14) * dpr));
          const ix1 = Math.min(w, Math.floor((r.right - 14) * dpr));
          const iy1 = Math.min(h, Math.floor((r.bottom - 14) * dpr));
          for (let y = iy0; y < iy1; y += 2) {
            for (let x = ix0; x < ix1; x += 2) {
              if (data[(y * w + x) * 4 + 3] > 8) chatInteriorOcclusionNonZero += 1;
            }
          }
        }
      }

      const stage = document.querySelector('.orca-prism-custom-mascot-stage');
      const mascots = Array.from(stage?.querySelectorAll('.orca-custom-mascot-actor') || []).map((el) => ({
        id: el.getAttribute('data-mascot-id'),
        left: Math.round(el.getBoundingClientRect().left),
        top: Math.round(el.getBoundingClientRect().top),
      }));

      return {
        theme: html.getAttribute('data-orca-prism-theme'),
        fx: html.getAttribute('data-orca-prism-fx'),
        clickFx: html.getAttribute('data-orca-prism-click-fx'),
        composerFrame: html.getAttribute('data-orca-prism-composer-frame'),
        genericComposerPrismAttr: comp?.getAttribute('data-ag-cs-prism-box') || null,
        altarMounted: Boolean(altar && altarCanvas),
        chatMounted: Boolean(chatCanvas),
        altarOuterBorderNonZero,
        chatOutOfClipNonZero,
        chatInteriorOcclusionNonZero,
        altarState,
        clickState: window.__orcaChaosClickFx?.getState?.() || null,
        mascots,
        editorCenter: editor ? { x: Math.round(editor.getBoundingClientRect().left + 80), y: Math.round(editor.getBoundingClientRect().top + 18) } : null,
      };
    })()`);

    console.log('[smoke] Warhammer Chaos Daemons live report:', JSON.stringify({
      theme: whReport.theme,
      fx: whReport.fx,
      clickFx: whReport.clickFx,
      composerFrame: whReport.composerFrame,
      genericComposerPrismAttr: whReport.genericComposerPrismAttr,
      altarOuterBorderNonZero: whReport.altarOuterBorderNonZero,
      chatOutOfClipNonZero: whReport.chatOutOfClipNonZero,
      chatInteriorOcclusionNonZero: whReport.chatInteriorOcclusionNonZero,
      mascots: whReport.mascots.map((m) => m.id),
      cornerCount: whReport.altarState?.cornerCount,
      wispCount: whReport.altarState?.wispCount,
      emberCount: whReport.altarState?.emberCount,
      trackedTargets: whReport.altarState?.chatWarp?.trackedTargets,
    }));

    assert.equal(whReport.theme, 'warhammer-chaos');
    assert.equal(whReport.fx, 'chaos-warp-forge');
    assert.equal(whReport.clickFx, 'chaos-warp-rift');
    assert.equal(whReport.composerFrame, 'chaos-warp-altar');
    assert.equal(whReport.genericComposerPrismAttr, null, 'Chaos Warp Altar must suppress generic composer prism rim');
    assert.equal(whReport.altarMounted, true);
    assert.equal(whReport.chatMounted, true);
    assert.equal(whReport.altarOuterBorderNonZero, 0, '#orca-prism-chaos-altar outer 17px border must have 0 painted pixels');
    assert.equal(whReport.chatOutOfClipNonZero, 0, '#orca-prism-chaos-chat-canvas must have 0 out-of-clip pixels');
    assert.equal(whReport.chatInteriorOcclusionNonZero, 0, '#orca-prism-chaos-chat-canvas must have 0 interior text occlusion pixels');
    assert.equal(whReport.altarState?.frameArch, 'chaos-undivided-altar');
    assert.equal(whReport.altarState?.cornerCount, 4);
    assert.equal(whReport.altarState?.wispCount, 8);
    assert.equal(whReport.altarState?.emberCount, 14);
    assert.ok((whReport.altarState?.chatWarp?.trackedTargets || 0) >= 2);
    assert.deepEqual(
      whReport.mascots.map((m) => m.id),
      ['khorne-bloodletter', 'nurgle-nurgling', 'tzeentch-horror', 'slaanesh-daemonette']
    );

    const whFullShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
    const whFullBuf = Buffer.from(whFullShot.data, 'base64');
    fs.writeFileSync(SCREENSHOT_WARHAMMER_CHAOS, whFullBuf);
    fs.writeFileSync('/tmp/wh40k-4gods-full.png', whFullBuf);
    console.log(`[smoke] Saved warhammer-chaos flagship screenshot to ${SCREENSHOT_WARHAMMER_CHAOS} & /tmp/wh40k-4gods-full.png`);

    // Verify Four-Gods corner RGB chromatic signatures on chaos-daemons altar canvas (TL Khorne Red, BL Nurgle Green, TR Tzeentch Cyan, BR Slaanesh Magenta)
    const cornerChroma = await monitorSession.evaluate(`(() => {
      const altar = document.getElementById('orca-prism-chaos-altar');
      const canvas = altar?.querySelector('canvas.orca-wh-altar-canvas');
      const comp = document.querySelector('.native-chat-composer-card');
      if (!canvas || !comp) return null;
      const ctx = canvas.getContext('2d');
      const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 2), 3);
      const ar = altar.getBoundingClientRect();
      const cr = comp.getBoundingClientRect();
      const padX = Math.round(cr.left - ar.left);
      const padTop = Math.round(cr.top - ar.top);
      const fx = padX;
      const fy = padTop;
      const fw = Math.round(cr.width);
      const fh = Math.round(cr.height);
      const w = canvas.width;
      const data = ctx.getImageData(0, 0, w, canvas.height).data;
      const sampleRegion = (cx, cy, halfR) => {
        const x0 = Math.max(0, Math.floor((cx - halfR) * dpr));
        const y0 = Math.max(0, Math.floor((cy - halfR) * dpr));
        const x1 = Math.min(w - 1, Math.ceil((cx + halfR) * dpr));
        const y1 = Math.min(canvas.height - 1, Math.ceil((cy + halfR) * dpr));
        let redCount = 0, greenCount = 0, cyanCount = 0, magentaCount = 0, painted = 0;
        for (let y = y0; y <= y1; y += 1) {
          for (let x = x0; x <= x1; x += 1) {
            const idx = (y * w + x) * 4;
            const r = data[idx], g = data[idx + 1], b = data[idx + 2], a = data[idx + 3];
            if (a < 80) continue;
            painted += 1;
            if (r > g + 35 && r > b + 45) redCount += 1;
            if (g > r + 14 && g > b + 20) greenCount += 1;
            if (b > r + 35 && g > r + 20) cyanCount += 1;
            if (r > g + 25 && b > g + 20) magentaCount += 1;
          }
        }
        return { painted, redCount, greenCount, cyanCount, magentaCount };
      };
      return {
        tl: sampleRegion(fx - 2, fy + 2, 24),
        bl: sampleRegion(fx - 2, fy + fh - 2, 24),
        tr: sampleRegion(fx + fw + 2, fy + 2, 24),
        br: sampleRegion(fx + fw + 2, fy + fh - 2, 24),
      };
    })()`);
    console.log('[smoke] Four-Gods corner chroma signatures:', JSON.stringify(cornerChroma));
    assert.ok(cornerChroma && cornerChroma.tl.redCount >= 25, `TL Khorne corner must have distinct crimson pixels (got ${cornerChroma?.tl?.redCount})`);
    assert.ok(cornerChroma.bl.greenCount >= 25, `BL Nurgle corner must have distinct blight-emerald/verdigris pixels (got ${cornerChroma?.bl?.greenCount})`);
    assert.ok(cornerChroma.tr.cyanCount >= 25, `TR Tzeentch corner must have distinct arcane-cyan pixels (got ${cornerChroma?.tr?.cyanCount})`);
    assert.ok(cornerChroma.br.magentaCount >= 25, `BR Slaanesh corner must have distinct orchid-magenta/amethyst pixels (got ${cornerChroma?.br?.magentaCount})`);

    const getWhAltarFingerprintAndOcclusion = async () => monitorSession.evaluate(`(() => {
      const altar = document.getElementById('orca-prism-chaos-altar');
      const altarCanvas = altar?.querySelector('canvas.orca-wh-altar-canvas');
      const comp = document.querySelector('.native-chat-composer-card');
      const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 2), 3);
      if (!altarCanvas || !comp) return null;
      const ctx = altarCanvas.getContext('2d');
      const w = altarCanvas.width;
      const h = altarCanvas.height;
      const data = ctx ? ctx.getImageData(0, 0, w, h).data : [];
      const cr = comp.getBoundingClientRect();
      const ar = altar?.getBoundingClientRect();
      const padX = ar ? Math.round(cr.left - ar.left) : 78;
      const padTop = ar ? Math.round(cr.top - ar.top) : 52;
      const innerX0 = Math.floor((padX + cr.width * 0.22) * dpr);
      const innerY0 = Math.floor((padTop + 14) * dpr);
      const innerX1 = Math.ceil((padX + cr.width * 0.78) * dpr);
      const innerY1 = Math.ceil((padTop + cr.height - 14) * dpr);
      let altarInnerOcclusionNonZero = 0;
      for (let y = innerY0; y < innerY1; y += 2) {
        for (let x = innerX0; x < innerX1; x += 2) {
          if (data[(y * w + x) * 4 + 3] > 8) altarInnerOcclusionNonZero += 1;
        }
      }
      // Measure max painted bottom center overhang (within middle 50% of composer width) below composer bottom
      const midX0 = Math.floor((padX + cr.width * 0.25) * dpr);
      const midX1 = Math.ceil((padX + cr.width * 0.75) * dpr);
      const compBotY = Math.round((padTop + cr.height) * dpr);
      let maxBottomCenterOverhangPx = 0;
      for (let y = compBotY; y < h; y += 1) {
        let rowHas = false;
        for (let x = midX0; x <= midX1; x += 2) {
          if (data[(y * w + x) * 4 + 3] > 10) {
            rowHas = true;
            break;
          }
        }
        if (rowHas) {
          maxBottomCenterOverhangPx = Math.max(maxBottomCenterOverhangPx, (y - compBotY) / dpr);
        }
      }
      // 4px-strided structural fingerprint for architectural differentiation across sub-themes
      const stride = 4;
      const fp = [];
      for (let y = 0; y < h; y += stride) {
        for (let x = 0; x < w; x += stride) {
          const i = (y * w + x) * 4;
          fp.push(data[i], data[i + 1], data[i + 2], data[i + 3]);
        }
      }
      const clipX = Math.max(0, Math.round(cr.left) - 82);
      const clipY = Math.max(0, Math.round(cr.top) - 210);
      const clipBox = {
        x: clipX,
        y: clipY,
        width: Math.min(window.innerWidth - clipX, Math.round(cr.width) + 164),
        height: Math.min(window.innerHeight - clipY, Math.round(cr.height) + 252),
        scale: 2,
      };
      return {
        altarInnerOcclusionNonZero,
        maxBottomCenterOverhangPx,
        compW: Math.round(cr.width),
        compH: Math.round(cr.height),
        relLeft: Math.round(cr.left) - clipX,
        relTop: Math.round(cr.top) - clipY,
        padX,
        padTop,
        w,
        h,
        fp,
        clipBox,
      };
    })()`);

    const whCloseups = {};
    const whFingerprints = {};
    const whTypoCloseups = {};
    const whTypoReports = {};

    const chaosFpInfo = await getWhAltarFingerprintAndOcclusion();
    assert.ok(chaosFpInfo);
    assert.ok(
      chaosFpInfo.w >= (chaosFpInfo.compW + chaosFpInfo.padX * 2) * 2,
      `chaos-daemons altar canvas must render at >= 2x supersampled resolution (w=${chaosFpInfo.w})`
    );
    assert.equal(chaosFpInfo.altarInnerOcclusionNonZero, 0, 'chaos-daemons must have 0 composer interior occlusion pixels');
    assert.ok(
      chaosFpInfo.maxBottomCenterOverhangPx <= 10,
      `chaos-daemons bottom center overhang (${chaosFpInfo.maxBottomCenterOverhangPx}px) must stay <= 10px`
    );
    whFingerprints['chaos-daemons'] = chaosFpInfo.fp;
    const chaosCloseupShot = await monitorSession.send('Page.captureScreenshot', { format: 'png', clip: chaosFpInfo.clipBox }, 8000);
    const chaosCloseupBuf = Buffer.from(chaosCloseupShot.data, 'base64');
    fs.writeFileSync('/tmp/wh40k-v2-frame-chaos.png', chaosCloseupBuf);
    fs.writeFileSync('/tmp/wh40k-hd-chaos.png', chaosCloseupBuf);
    whCloseups['chaos-daemons'] = {
      id: 'chaos-daemons',
      label: 'Chaos Undivided  |  chaos-undivided-altar',
      b64: chaosCloseupShot.data,
      clipBox: chaosFpInfo.clipBox,
      compW: chaosFpInfo.compW,
      compH: chaosFpInfo.compH,
      relLeft: chaosFpInfo.relLeft,
      relTop: chaosFpInfo.relTop,
    };
    console.log('[smoke] Saved 2x close-up to /tmp/wh40k-v2-frame-chaos.png & /tmp/wh40k-hd-chaos.png');
    await captureSubthemeTypoReportAndShot('chaos-daemons', 'Chaos Undivided  |  Four-Gods Gradient', '/tmp/wh40k-typo-chaos.png', whTypoReports, whTypoCloseups);

    // Compose 2.8x zoomed 5-panel close-up sheet (/tmp/wh40k-4gods-corners-2.8x.png) for Four-Gods Corners + Center Star
    const fourGodsZoomEval = await monitorSession.send(
      'Runtime.evaluate',
      {
        expression: `(async (panel) => {
          const loadImg = (b64) => new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = 'data:image/png;base64,' + b64;
          });
          const im = await loadImg(panel.b64);
          const scaleX = im.width / Math.max(1, panel.clipBox.width);
          const scaleY = im.height / Math.max(1, panel.clipBox.height);
          const compLeft = panel.relLeft * scaleX;
          const compTop = panel.relTop * scaleY;
          const compW = panel.compW * scaleX;
          const compH = panel.compH * scaleY;
          const regions = [
            { title: 'TL · Khorne (Axe, Skull, Chains & Blood)', sx: compLeft - 36 * scaleX, sy: compTop - 28 * scaleY, sw: 94 * scaleX, sh: 72 * scaleY },
            { title: 'TR · Tzeentch (24-Tick Astrolabe & Cyan Prism)', sx: compLeft + compW - 58 * scaleX, sy: compTop - 28 * scaleY, sw: 94 * scaleX, sh: 72 * scaleY },
            { title: 'BL · Nurgle (Verdigris, Blight-Vine & Pustules)', sx: compLeft - 36 * scaleX, sy: compTop + compH - 44 * scaleY, sw: 94 * scaleX, sh: 72 * scaleY },
            { title: 'BR · Slaanesh (Rose-Gold Thorn & Amethyst Gem)', sx: compLeft + compW - 58 * scaleX, sy: compTop + compH - 44 * scaleY, sw: 94 * scaleX, sh: 72 * scaleY },
            { title: 'Top-Center · 4-Quadrant 8-Pointed Chaos Star (78px)', sx: compLeft + compW * 0.5 - 64 * scaleX, sy: compTop - 34 * scaleY, sw: 128 * scaleX, sh: 58 * scaleY },
          ];
          const pad = 18;
          const headerH = 34;
          const cellW = 540;
          const cellH = 390;
          const cv = document.createElement('canvas');
          cv.width = cellW * 2 + pad * 3;
          cv.height = (cellH + headerH) * 3 + pad * 4;
          const ctx = cv.getContext('2d');
          ctx.fillStyle = '#070408';
          ctx.fillRect(0, 0, cv.width, cv.height);
          ctx.font = 'bold 18px -apple-system, BlinkMacSystemFont, sans-serif';
          regions.forEach((rg, idx) => {
            const isCenter = idx === 4;
            const col = isCenter ? 0 : (idx % 2);
            const row = isCenter ? 2 : Math.floor(idx / 2);
            const targetW = isCenter ? (cellW * 2 + pad) : cellW;
            const dx = pad + col * (cellW + pad);
            const dy = pad + row * (cellH + headerH + pad);
            ctx.fillStyle = '#F3D08A';
            ctx.fillText(rg.title, dx + 6, dy + 22);
            ctx.fillStyle = '#0D0812';
            ctx.fillRect(dx, dy + headerH, targetW, cellH);
            ctx.strokeStyle = 'rgba(201, 150, 74, 0.42)';
            ctx.strokeRect(dx - 1, dy + headerH - 1, targetW + 2, cellH + 2);
            const sx = Math.max(0, Math.min(im.width - 10, rg.sx));
            const sy = Math.max(0, Math.min(im.height - 10, rg.sy));
            const sw = Math.min(im.width - sx, rg.sw);
            const sh = Math.min(im.height - sy, rg.sh);
            const fit = Math.min((targetW - 12) / sw, (cellH - 12) / sh);
            const dw = sw * fit;
            const dh = sh * fit;
            ctx.drawImage(im, sx, sy, sw, sh, dx + (targetW - dw) * 0.5, dy + headerH + (cellH - dh) * 0.5, dw, dh);
          });
          return cv.toDataURL('image/png');
        })(${JSON.stringify(whCloseups['chaos-daemons'])})`,
        returnByValue: true,
        awaitPromise: true,
      },
      12000
    );
    const fourGodsZoomB64 = String(fourGodsZoomEval?.result?.value || '').replace(/^data:image\/png;base64,/, '');
    assert.ok(fourGodsZoomB64.length > 2000, 'must compose 2.8x zoomed 5-panel Four-Gods corners sheet');
    fs.writeFileSync('/tmp/wh40k-4gods-corners-2.8x.png', Buffer.from(fourGodsZoomB64, 'base64'));
    console.log('[smoke] Saved 2.8x zoomed 5-panel Four-Gods corners close-up to /tmp/wh40k-4gods-corners-2.8x.png');

    // Multi-frame motion + click continuity check for Warhammer Chaos
    const whBeforeT0 = await monitorSession.evaluate(`(() => {
      window.__whAltarRef = document.querySelector('#orca-prism-chaos-altar canvas.orca-wh-altar-canvas');
      window.__whChatRef = document.getElementById('orca-prism-chaos-chat-canvas');
      return window.__orcaChaosWarpAltar?.getState?.() || null;
    })()`);
    await sleep(800);
    const whAfterT1 = await monitorSession.evaluate(`window.__orcaChaosWarpAltar?.getState?.() || null`);
    assert.ok(
      whAfterT1.frameCount > whBeforeT0.frameCount + 8,
      `Warhammer altar frameCount must advance continuously (${whBeforeT0.frameCount} -> ${whAfterT1.frameCount})`
    );
    assert.ok(
      whAfterT1.chatWarp.frameCount > whBeforeT0.chatWarp.frameCount + 8,
      `Warhammer chat warp frameCount must advance continuously (${whBeforeT0.chatWarp.frameCount} -> ${whAfterT1.chatWarp.frameCount})`
    );

    // Strict C1 continuity at t >= 50s on chaos-daemons
    const wh50sCheck = await monitorSession.evaluate(`(() => {
      window.__orcaChaosWarpAltar?.advanceTime?.(50000);
      const a0 = window.__orcaChaosWarpAltar?.getState?.() || null;
      window.__orcaChaosWarpAltar?.advanceTime?.(16);
      const a1 = window.__orcaChaosWarpAltar?.getState?.() || null;
      return { a0, a1 };
    })()`);
    assert.ok(wh50sCheck?.a0?.motionSnapshot && wh50sCheck?.a1?.motionSnapshot);
    for (const w0 of wh50sCheck.a0.motionSnapshot.wisps) {
      const w1 = wh50sCheck.a1.motionSnapshot.wisps.find((x) => x.id === w0.id);
      assert.ok(Number.isFinite(w1.x) && Number.isFinite(w1.y));
      assert.ok(Math.hypot(w1.x - w0.x, w1.y - w0.y) < 3.5, `chaos-daemons wisp ${w0.id} must remain C1 continuous at t>=50s`);
    }
    const whWispDelta = Math.max(
      ...whBeforeT0.motionSnapshot.wisps.map((w0) => {
        const w1 = whAfterT1.motionSnapshot.wisps.find((x) => x.id === w0.id);
        return Math.hypot(w1.x - w0.x, w1.y - w0.y);
      })
    );
    assert.ok(whWispDelta > 0.3, `Warhammer Chaos wisps must visibly animate over time (delta=${whWispDelta.toFixed(3)})`);

    // Click inside composer -> C1 continuity (same canvas DOM node identity + no phase jump)
    if (whReport.editorCenter) {
      const preClickWh = await monitorSession.evaluate(`window.__orcaChaosWarpAltar?.getState?.() || null`);
      await monitorSession.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: whReport.editorCenter.x, y: whReport.editorCenter.y, button: 'none' });
      await monitorSession.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: whReport.editorCenter.x, y: whReport.editorCenter.y, button: 'left', clickCount: 1 });
      await monitorSession.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: whReport.editorCenter.x, y: whReport.editorCenter.y, button: 'left', clickCount: 1 });
      await sleep(45);
      const postClickWh = await monitorSession.evaluate(`(() => ({
        sameAltar: document.querySelector('#orca-prism-chaos-altar canvas.orca-wh-altar-canvas') === window.__whAltarRef,
        sameChat: document.getElementById('orca-prism-chaos-chat-canvas') === window.__whChatRef,
        state: window.__orcaChaosWarpAltar?.getState?.() || null,
      }))()`);
      assert.equal(postClickWh.sameAltar, true, 'warhammer-chaos composer altar canvas must NOT remount on click');
      assert.equal(postClickWh.sameChat, true, 'warhammer-chaos chat warp canvas must NOT remount on click');
      for (const w0 of preClickWh.motionSnapshot.wisps) {
        const w1 = postClickWh.state.motionSnapshot.wisps.find((x) => x.id === w0.id);
        const d = Math.hypot(w1.x - w0.x, w1.y - w0.y);
        assert.ok(d < 4.5, `warhammer-chaos wisp ${w0.id} jumped ${d.toFixed(3)}px >= 4.5px on click`);
      }
      await sleep(850);
    }
    await monitorSession.evaluate(`delete window.__whAltarRef; delete window.__whChatRef;`);

    // Verify Warhammer 8-pointed Chaos Star click VFX spawns and auto-clears to zero idle CPU
    await monitorSession.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: chatVoidLayout.voidX, y: chatVoidLayout.voidY, button: 'left', clickCount: 1 });
    await monitorSession.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: chatVoidLayout.voidX, y: chatVoidLayout.voidY, button: 'left', clickCount: 1 });
    await sleep(65);
    const whClickActive = await monitorSession.evaluate(`((cx, cy) => {
      const c = document.getElementById('orca-prism-chaos-click-canvas');
      const dpr = Math.min(2.5, Math.max(1, window.devicePixelRatio || 1));
      let nonZero = 0;
      if (c) {
        const ctx = c.getContext('2d');
        const half = Math.round(96 * dpr);
        const sx = Math.max(0, Math.round(cx * dpr) - half);
        const sy = Math.max(0, Math.round(cy * dpr) - half);
        const sw = Math.min(c.width - sx, half * 2);
        const sh = Math.min(c.height - sy, half * 2);
        if (ctx && sw > 0 && sh > 0) {
          const data = ctx.getImageData(sx, sy, sw, sh).data;
          for (let i = 3; i < data.length; i += 4) if (data[i] > 4) nonZero += 1;
        }
      }
      return {
        st: window.__orcaChaosClickFx?.getState?.() || null,
        nonZero,
      };
    })(${chatVoidLayout.voidX}, ${chatVoidLayout.voidY})`);
    assert.equal(whClickActive.st?.mounted, true);
    assert.equal(whClickActive.st?.active, true);
    assert.ok((whClickActive.st?.activeBurstCount || 0) >= 1);
    assert.ok(whClickActive.nonZero >= 35, `chaos-warp-rift click VFX must render visible pixels (got ${whClickActive.nonZero})`);
    await sleep(920);
    assert.equal(await monitorSession.evaluate(`window.__orcaChaosClickFx?.getState?.()?.active`), false);

    // 7a-quater. Flagship 6 Sub-Themes Live Hot-Swap + Settings Switcher Strip (warhammer-chaos: chaos-daemons + khorne + nurgle + tzeentch + slaanesh + imperium-astartes)
    const motherVarsBeforeSubSwap = await monitorSession.evaluate(`(() => {
      const cs = getComputedStyle(document.documentElement);
      return {
        bg0: cs.getPropertyValue('--op-bg-0').trim(),
        bg1: cs.getPropertyValue('--op-bg-1').trim(),
        bg2: cs.getPropertyValue('--op-bg-2').trim(),
        text: cs.getPropertyValue('--op-text').trim(),
        activeSubthemeId: window.__orcaPrism?.activeSubthemeId || null,
      };
    })()`);
    assert.equal(motherVarsBeforeSubSwap.activeSubthemeId, 'chaos-daemons');

    await monitorSession.evaluate(`window.__setSettingsOpen(true)`);
    await sleep(240);

    const subSettingsLayout = await monitorSession.evaluate(`(() => {
      const card = document.getElementById('orca-prism-settings-themes');
      const box = card?.querySelector('.orca-st-subtheme');
      if (box) box.scrollIntoView({ block: 'center', inline: 'nearest' });
      const cardRect = card?.getBoundingClientRect?.() || null;
      const boxRect = box?.getBoundingClientRect?.() || null;
      const pills = Array.from(box?.querySelectorAll('button.orca-st-subtheme-pill') || []);
      window.__subPillBefore0 = pills[0] || null;
      window.__subPillBefore1 = pills[1] || null;
      window.__orcaPrism?.refresh?.();
      const pillsAfter = Array.from(box?.querySelectorAll('button.orca-st-subtheme-pill') || []);
      return {
        visible: Boolean(box && !box.hidden && box.getAttribute('data-visible') === '1'),
        pillIds: pills.map((p) => p.getAttribute('data-subtheme-id')),
        activeIds: pills.filter((p) => p.getAttribute('data-active') === '1').map((p) => p.getAttribute('data-subtheme-id')),
        sameNodesOnSync: pills.length === 6 && pills.every((p, idx) => p === pillsAfter[idx]),
        noClipInCard: Boolean(
          cardRect &&
          boxRect &&
          boxRect.width > 120 &&
          boxRect.height > 40 &&
          boxRect.left >= cardRect.left - 1 &&
          boxRect.right <= cardRect.right + 1 &&
          pills.every((p) => {
            const pr = p.getBoundingClientRect();
            return pr.width > 40 && pr.left >= boxRect.left - 1 && pr.right <= boxRect.right + 1 && pr.bottom <= boxRect.bottom + 1;
          })
        ),
        pill1Center: pills[1]
          ? {
              cx: Math.round(pills[1].getBoundingClientRect().left + pills[1].getBoundingClientRect().width / 2),
              cy: Math.round(pills[1].getBoundingClientRect().top + pills[1].getBoundingClientRect().height / 2),
            }
          : null,
      };
    })()`);
    console.log('[smoke] Settings Sub-Theme 6-pill strip report:', JSON.stringify(subSettingsLayout));
    assert.equal(subSettingsLayout.visible, true, '.orca-st-subtheme strip must render for warhammer-chaos');
    assert.deepEqual(
      subSettingsLayout.pillIds,
      ['chaos-daemons', 'khorne', 'nurgle', 'tzeentch', 'slaanesh', 'imperium-astartes']
    );
    assert.deepEqual(subSettingsLayout.activeIds, ['chaos-daemons']);
    assert.equal(subSettingsLayout.sameNodesOnSync, true, 'all 6 subtheme pills must preserve DOM identity across sync()');
    assert.equal(subSettingsLayout.noClipInCard, true, '.orca-st-subtheme and all 6 pills must not clip inside settings card');

    const subSettingsShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
    const subSettingsBuf = Buffer.from(subSettingsShot.data, 'base64');
    fs.writeFileSync(SCREENSHOT_SUBTHEME_SETTINGS, subSettingsBuf);
    fs.writeFileSync(SCREENSHOT_WH_SETTINGS_6PILLS, subSettingsBuf);
    console.log(`[smoke] Saved Settings 6-pill Sub-Theme switcher screenshot to ${SCREENSHOT_WH_SETTINGS_6PILLS}`);

    // Real CDP click on khorne pill inside Settings
    const preSubBridgeLen = bridgeEvents.length;
    await monitorSession.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: subSettingsLayout.pill1Center.cx, y: subSettingsLayout.pill1Center.cy, button: 'none' }, 3000);
    await monitorSession.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: subSettingsLayout.pill1Center.cx, y: subSettingsLayout.pill1Center.cy, button: 'left', clickCount: 1 }, 3000);
    await sleep(110);
    const pillHeldSame = await monitorSession.evaluate(`window.__subPillBefore1 === document.querySelector('#orca-prism-settings-themes button.orca-st-subtheme-pill[data-subtheme-id="khorne"]') && document.querySelector('#orca-prism-settings-themes button.orca-st-subtheme-pill[data-subtheme-id="khorne"]')?.isConnected`);
    assert.equal(pillHeldSame, true, 'subtheme pill DOM node must survive pointer hold');
    await monitorSession.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: subSettingsLayout.pill1Center.cx, y: subSettingsLayout.pill1Center.cy, button: 'left', clickCount: 1 }, 3000);
    await sleep(280);
    await monitorSession.evaluate(`delete window.__subPillBefore0; delete window.__subPillBefore1;`);

    const subBridgeEvents = bridgeEvents.slice(preSubBridgeLen).filter((e) => e && e.type === 'set-theme-subtheme');
    assert.ok(
      subBridgeEvents.some((e) => e.themeId === 'warhammer-chaos' && e.subthemeId === 'khorne'),
      'clicking khorne pill must emit set-theme-subtheme over __orcaPrismBridge'
    );

    await monitorSession.evaluate(`window.__setSettingsOpen(false)`);
    await sleep(320);

    const inspectActiveWhSubtheme = async () => monitorSession.evaluate(`(() => {
      const html = document.documentElement;
      const cs = getComputedStyle(html);
      const altar = document.getElementById('orca-prism-chaos-altar');
      const altarCanvas = altar?.querySelector('canvas.orca-wh-altar-canvas');
      const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 2), 3);
      let altarOuterBorderNonZero = 0;
      if (altarCanvas) {
        const ctx = altarCanvas.getContext('2d');
        const w = altarCanvas.width;
        const h = altarCanvas.height;
        const margin = Math.floor(17 * dpr);
        const data = ctx ? ctx.getImageData(0, 0, w, h).data : [];
        for (let y = 0; y < h; y += 1) {
          for (let x = 0; x < w; x += 1) {
            if (x < margin || x >= w - margin || y < margin || y >= h - margin) {
              if (data[(y * w + x) * 4 + 3] > 6) altarOuterBorderNonZero += 1;
            }
          }
        }
      }
      const stage = document.querySelector('.orca-prism-custom-mascot-stage');
      const mascots = Array.from(stage?.querySelectorAll('.orca-custom-mascot-actor') || []).map((el) => {
        const img = el.querySelector('img.orca-custom-mascot-sprite');
        return {
          id: el.getAttribute('data-mascot-id'),
          w: Math.round(el.getBoundingClientRect().width),
          h: Math.round(el.getBoundingClientRect().height),
          imgLoaded: Boolean(img && img.complete && img.naturalWidth > 0),
        };
      });
      const altarState = window.__orcaChaosWarpAltar?.getState?.() || null;
      const clickState = window.__orcaChaosClickFx?.getState?.() || null;
      return {
        theme: window.__orcaPrism?.state?.activeThemeId || null,
        activeSubthemeId: window.__orcaPrism?.activeSubthemeId || null,
        rootSubAttr: html.getAttribute('data-orca-prism-subtheme'),
        rootSubBtnAttr: html.getAttribute('data-orca-sub-btn'),
        subBtnBorderVar: cs.getPropertyValue('--orca-sub-btn-border').trim(),
        bg0: cs.getPropertyValue('--op-bg-0').trim(),
        bg1: cs.getPropertyValue('--op-bg-1').trim(),
        bg2: cs.getPropertyValue('--op-bg-2').trim(),
        text: cs.getPropertyValue('--op-text').trim(),
        frameStyle: altarState?.frameStyle || null,
        frameArch: altarState?.frameArch || null,
        paletteSummary: altarState?.paletteSummary || null,
        clickSigil: clickState?.paletteResolved?.sigil || null,
        altarOuterBorderNonZero,
        mascots,
      };
    })()`);

    const subthemeSmokeSpecs = [
      {
        id: 'khorne',
        alreadyApplied: true,
        frameArch: 'khorne-brass-chains',
        sigil: 'khorne',
        cornerMotif: 'khorne-serrated',
        btnBorder: 'rgba(217, 152, 60, 0.56)',
        actors: ['khorne-bloodletter', 'khorne-fleshhound', 'khorne-bloodthirster'],
        screenshot: SCREENSHOT_WH_KHORNE,
        closeupPath: '/tmp/wh40k-v2-frame-khorne.png',
        hdPath: '/tmp/wh40k-hd-khorne.png',
        typoPath: '/tmp/wh40k-typo-khorne.png',
        typoLabel: 'Khorne  |  Arterial Crimson & Brass',
        label: 'Khorne  |  khorne-brass-chains',
      },
      {
        id: 'nurgle',
        frameArch: 'nurgle-blight-vines',
        sigil: 'nurgle',
        cornerMotif: 'nurgle-patina',
        btnBorder: 'rgba(156, 133, 70, 0.56)',
        actors: ['nurgle-nurgling', 'nurgle-plaguebearer', 'nurgle-great-unclean'],
        screenshot: SCREENSHOT_WH_NURGLE,
        closeupPath: '/tmp/wh40k-v2-frame-nurgle.png',
        hdPath: '/tmp/wh40k-hd-nurgle.png',
        typoPath: '/tmp/wh40k-typo-nurgle.png',
        typoLabel: 'Nurgle  |  Patina Lime & Verdigris',
        label: 'Nurgle  |  nurgle-blight-vines',
      },
      {
        id: 'tzeentch',
        frameArch: 'tzeentch-astrolabe',
        sigil: 'tzeentch',
        cornerMotif: 'tzeentch-filigree',
        btnBorder: 'rgba(234, 179, 8, 0.52)',
        actors: ['tzeentch-horror', 'tzeentch-flamer', 'tzeentch-lord-of-change'],
        screenshot: SCREENSHOT_WH_TZEENTCH,
        closeupPath: '/tmp/wh40k-v2-frame-tzeentch.png',
        hdPath: '/tmp/wh40k-hd-tzeentch.png',
        typoPath: '/tmp/wh40k-typo-tzeentch.png',
        typoLabel: 'Tzeentch  |  Arcane Cyan & Egyptian Gold',
        label: 'Tzeentch  |  tzeentch-astrolabe',
      },
      {
        id: 'slaanesh',
        frameArch: 'slaanesh-baroque-gems',
        sigil: 'slaanesh',
        cornerMotif: 'slaanesh-blade',
        btnBorder: 'rgba(226, 168, 188, 0.56)',
        actors: ['slaanesh-daemonette', 'slaanesh-fiend', 'slaanesh-keeper'],
        screenshot: SCREENSHOT_WH_SLAANESH,
        closeupPath: '/tmp/wh40k-v2-frame-slaanesh.png',
        hdPath: '/tmp/wh40k-hd-slaanesh.png',
        typoPath: '/tmp/wh40k-typo-slaanesh.png',
        typoLabel: 'Slaanesh  |  Rose-Gold & Amethyst',
        label: 'Slaanesh  |  slaanesh-baroque-gems',
      },
      {
        id: 'imperium-astartes',
        frameArch: 'imperium-ceramite-seals',
        sigil: 'aquila',
        cornerMotif: 'astartes-bastion',
        btnBorder: 'rgba(236, 193, 100, 0.58)',
        actors: ['astartes-intercessor', 'astartes-terminator', 'astartes-servo-skull', 'astartes-dreadnought'],
        screenshot: SCREENSHOT_WH_IMPERIUM,
        closeupPath: '/tmp/wh40k-v2-frame-imperium.png',
        hdPath: '/tmp/wh40k-hd-imperium.png',
        typoPath: '/tmp/wh40k-typo-imperium.png',
        typoLabel: 'Space Marines  |  Cathedral Gold & Cobalt',
        label: 'Space Marines  |  imperium-ceramite-seals',
      },
    ];

    let khorneFullShot = null;
    let impFullShot = null;
    for (const sp of subthemeSmokeSpecs) {
      if (!sp.alreadyApplied) {
        await monitorSession.evaluate(`window.__orcaPrism?.applySubtheme?.(${JSON.stringify(sp.id)})`);
        await sleep(340);
      }
      // Advance simulation slightly & verify click burst renders faction sigil
      await monitorSession.evaluate(`window.__orcaChaosWarpAltar?.advanceTime?.(480)`);
      const rep = await inspectActiveWhSubtheme();
      console.log(`[smoke] ${sp.id} live report:`, JSON.stringify(rep));
      assert.equal(rep.theme, 'warhammer-chaos');
      assert.equal(rep.activeSubthemeId, sp.id);
      assert.equal(rep.rootSubAttr, sp.id);
      assert.equal(rep.rootSubBtnAttr, '1');
      assert.equal(rep.subBtnBorderVar, sp.btnBorder);
      assert.equal(rep.frameArch, sp.frameArch);
      assert.equal(rep.frameStyle?.frameArch, sp.frameArch);
      assert.equal(rep.paletteSummary?.frameArch, sp.frameArch);
      assert.equal(rep.paletteSummary?.sigil, sp.sigil);
      assert.equal(rep.paletteSummary?.cornerMotif, sp.cornerMotif);
      assert.equal(rep.clickSigil, sp.sigil);
      assert.equal(rep.altarOuterBorderNonZero, 0, `${sp.id} must preserve 0 outer 17px border pixels`);
      assert.deepEqual(rep.mascots.map((m) => m.id), sp.actors);
      for (const m of rep.mascots) {
        assert.equal(m.imgLoaded, true, `${sp.id} mascot ${m.id} must finish loading`);
        assert.ok(m.w >= 30 && m.h >= 30, `${sp.id} mascot ${m.id} must have non-zero size`);
      }
      // Mother layout & dark surface hierarchy INVARIANT
      assert.equal(rep.bg0, motherVarsBeforeSubSwap.bg0);
      assert.equal(rep.bg1, motherVarsBeforeSubSwap.bg1);
      assert.equal(rep.bg2, motherVarsBeforeSubSwap.bg2);
      assert.equal(rep.text, motherVarsBeforeSubSwap.text);

      // Fire real click burst & check non-zero canvas pixels, then let clear cleanly before screenshot
      await monitorSession.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: chatVoidLayout.voidX, y: chatVoidLayout.voidY, button: 'left', clickCount: 1 }, 3000);
      await monitorSession.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: chatVoidLayout.voidX, y: chatVoidLayout.voidY, button: 'left', clickCount: 1 }, 3000);
      await sleep(80);
      const subClickActive = await monitorSession.evaluate(`window.__orcaChaosClickFx?.getState?.()?.active`);
      assert.equal(subClickActive, true, `${sp.id} click burst must activate`);
      await sleep(720);

      const shot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
      fs.writeFileSync(sp.screenshot, Buffer.from(shot.data, 'base64'));
      console.log(`[smoke] Saved ${sp.id} screenshot to ${sp.screenshot}`);
      if (sp.id === 'khorne') {
        khorneFullShot = shot;
      } else if (sp.id === 'imperium-astartes') {
        impFullShot = shot;
      }

      const fpInfo = await getWhAltarFingerprintAndOcclusion();
      assert.ok(fpInfo);
      assert.ok(
        fpInfo.w >= (fpInfo.compW + fpInfo.padX * 2) * 2,
        `${sp.id} altar canvas must render at >= 2x supersampled resolution (w=${fpInfo.w})`
      );
      assert.equal(fpInfo.altarInnerOcclusionNonZero, 0, `${sp.id} must have 0 composer interior occlusion pixels`);
      assert.ok(
        fpInfo.maxBottomCenterOverhangPx <= 10,
        `${sp.id} bottom center overhang (${fpInfo.maxBottomCenterOverhangPx}px) must stay <= 10px`
      );
      whFingerprints[sp.id] = fpInfo.fp;
      const closeupShot = await monitorSession.send('Page.captureScreenshot', { format: 'png', clip: fpInfo.clipBox }, 8000);
      const closeupBuf = Buffer.from(closeupShot.data, 'base64');
      fs.writeFileSync(sp.closeupPath, closeupBuf);
      if (sp.hdPath) fs.writeFileSync(sp.hdPath, closeupBuf);
      whCloseups[sp.id] = {
        id: sp.id,
        label: sp.label,
        b64: closeupShot.data,
        clipBox: fpInfo.clipBox,
        compW: fpInfo.compW,
        compH: fpInfo.compH,
        relLeft: fpInfo.relLeft,
        relTop: fpInfo.relTop,
      };
      console.log(`[smoke] Saved 2x close-up to ${sp.closeupPath} & ${sp.hdPath}`);
      await captureSubthemeTypoReportAndShot(sp.id, sp.typoLabel, sp.typoPath, whTypoReports, whTypoCloseups);
    }

    // Verify unmistakable architectural/geometric pixel & alpha-silhouette differentiation across ALL 6 sub-themes (15 pairs)
    const fpIds = ['chaos-daemons', 'khorne', 'nurgle', 'tzeentch', 'slaanesh', 'imperium-astartes'];
    for (let i = 0; i < fpIds.length; i += 1) {
      for (let j = i + 1; j < fpIds.length; j += 1) {
        const a = whFingerprints[fpIds[i]];
        const b = whFingerprints[fpIds[j]];
        assert.equal(a.length, b.length, `altar fingerprint size mismatch ${fpIds[i]} vs ${fpIds[j]}`);
        let alphaDiff = 0;
        let colorDiff = 0;
        for (let k = 0; k < a.length; k += 4) {
          if (Math.abs(a[k + 3] - b[k + 3]) > 24) alphaDiff += 1;
          if (Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2]) > 48) {
            colorDiff += 1;
          }
        }
        assert.ok(
          alphaDiff >= 120 && colorDiff >= 250,
          `Sub-themes ${fpIds[i]} vs ${fpIds[j]} must have genuinely distinct frame silhouettes (alphaDiff=${alphaDiff}, colorDiff=${colorDiff})`
        );
      }
    }

    // Compose 6-panel stacked contact sheet (/tmp/wh40k-v2-frames-compare.png)
    const wh6Panels = fpIds.map((id) => whCloseups[id]);
    const whCompare6Eval = await monitorSession.send(
      'Runtime.evaluate',
      {
        expression: `(async (panels) => {
          const loadImg = (b64) => new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = 'data:image/png;base64,' + b64;
          });
          const imgs = await Promise.all(panels.map((p) => loadImg(p.b64)));
          const pad = 20;
          const labelH = 34;
          const cols = 2;
          const rows = 3;
          const pw = Math.max(...imgs.map((im) => im.width));
          const ph = Math.max(...imgs.map((im) => im.height));
          const cv = document.createElement('canvas');
          cv.width = cols * pw + (cols + 1) * pad;
          cv.height = rows * (ph + labelH) + (rows + 1) * pad;
          const ctx = cv.getContext('2d');
          ctx.fillStyle = '#07070B';
          ctx.fillRect(0, 0, cv.width, cv.height);
          ctx.font = 'bold 24px -apple-system, BlinkMacSystemFont, sans-serif';
          imgs.forEach((im, idx) => {
            const c = idx % cols;
            const r = Math.floor(idx / cols);
            const x = pad + c * (pw + pad);
            const y = pad + r * (ph + labelH + pad);
            ctx.fillStyle = '#F3EFE6';
            ctx.fillText(panels[idx].label, x + 6, y + 24);
            ctx.drawImage(im, x, y + labelH, pw, ph);
          });
          return cv.toDataURL('image/png');
        })(${JSON.stringify(wh6Panels)})`,
        returnByValue: true,
        awaitPromise: true,
      },
      12000
    );
    const whCompare6B64 = String(whCompare6Eval?.result?.value || '').replace(/^data:image\/png;base64,/, '');
    assert.ok(whCompare6B64.length > 2000, 'must compose 6-panel v2 comparison contact sheet');
    const whCompare6Buf = Buffer.from(whCompare6B64, 'base64');
    fs.writeFileSync(SCREENSHOT_WH_V2_COMPARE, whCompare6Buf);
    fs.writeFileSync('/tmp/wh40k-hd-compare-6.png', whCompare6Buf);
    console.log(`[smoke] Saved 6-panel v2 comparison contact sheet to ${SCREENSHOT_WH_V2_COMPARE} & /tmp/wh40k-hd-compare-6.png`);

    // Compose zoomed 2.5x+ detail crop contact sheet (/tmp/wh40k-hd-details-crops.png): Center Crest + Top-Left Corner + Right Flank for all 6 sub-themes
    const whDetailPanels = fpIds.map((id) => ({
      id,
      label: whCloseups[id].label,
      b64: whCloseups[id].b64,
      clipBox: whCloseups[id].clipBox,
      compW: whCloseups[id].compW,
      compH: whCloseups[id].compH,
      relLeft: whCloseups[id].relLeft,
      relTop: whCloseups[id].relTop,
    }));
    const whDetailEval = await monitorSession.send(
      'Runtime.evaluate',
      {
        expression: `(async (panels) => {
          const loadImg = (b64) => new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = 'data:image/png;base64,' + b64;
          });
          const imgs = await Promise.all(panels.map((p) => loadImg(p.b64)));
          const pad = 16;
          const labelW = 240;
          const cellW = 320;
          const cellH = 220;
          const headerH = 38;
          const cv = document.createElement('canvas');
          cv.width = labelW + 3 * (cellW + pad) + pad;
          cv.height = headerH + imgs.length * (cellH + pad) + pad;
          const ctx = cv.getContext('2d');
          ctx.fillStyle = '#07070B';
          ctx.fillRect(0, 0, cv.width, cv.height);
          ctx.font = 'bold 18px -apple-system, BlinkMacSystemFont, sans-serif';
          ctx.fillStyle = '#E6D6BC';
          const colTitles = ['Center Crest (2.5x+)', 'Top-Left Corner (2.5x+)', 'Right Flank & Pilaster/Chain (2.5x+)'];
          colTitles.forEach((t, ci) => ctx.fillText(t, labelW + ci * (cellW + pad) + 8, 26));
          imgs.forEach((im, ri) => {
            const p = panels[ri];
            const scaleX = im.width / Math.max(1, p.clipBox.width);
            const scaleY = im.height / Math.max(1, p.clipBox.height);
            const y = headerH + ri * (cellH + pad);
            ctx.fillStyle = '#F3EFE6';
            ctx.font = 'bold 16px -apple-system, BlinkMacSystemFont, sans-serif';
            ctx.fillText(p.id, 14, y + cellH * 0.5);
            const compTop = p.relTop * scaleY;
            const compLeft = p.relLeft * scaleX;
            const compW = p.compW * scaleX;
            const compH = p.compH * scaleY;
            const crops = [
              { sx: compLeft + compW * 0.5 - 58 * scaleX, sy: compTop - 32 * scaleY, sw: 116 * scaleX, sh: 64 * scaleY },
              { sx: compLeft - 36 * scaleX, sy: compTop - 28 * scaleY, sw: 88 * scaleX, sh: 72 * scaleY },
              { sx: compLeft + compW - 22 * scaleX, sy: compTop - 16 * scaleY, sw: 76 * scaleX, sh: compH + 32 * scaleY },
            ];
            crops.forEach((c, ci) => {
              const dx = labelW + ci * (cellW + pad);
              ctx.fillStyle = '#0B0B11';
              ctx.fillRect(dx, y, cellW, cellH);
              ctx.strokeStyle = 'rgba(200, 185, 160, 0.28)';
              ctx.strokeRect(dx - 1, y - 1, cellW + 2, cellH + 2);
              const sx = Math.max(0, Math.min(im.width - 10, c.sx));
              const sy = Math.max(0, Math.min(im.height - 10, c.sy));
              const sw = Math.min(im.width - sx, c.sw);
              const sh = Math.min(im.height - sy, c.sh);
              const fit = Math.min(cellW / sw, cellH / sh);
              const dw = sw * fit;
              const dh = sh * fit;
              ctx.drawImage(im, sx, sy, sw, sh, dx + (cellW - dw) * 0.5, y + (cellH - dh) * 0.5, dw, dh);
            });
          });
          return cv.toDataURL('image/png');
        })(${JSON.stringify(whDetailPanels)})`,
        returnByValue: true,
        awaitPromise: true,
      },
      12000
    );
    const whDetailB64 = String(whDetailEval?.result?.value || '').replace(/^data:image\/png;base64,/, '');
    assert.ok(whDetailB64.length > 2000, 'must compose Warhammer detail crops contact sheet');
    fs.writeFileSync('/tmp/wh40k-hd-details-crops.png', Buffer.from(whDetailB64, 'base64'));
    console.log('[smoke] Saved Warhammer 40K 2.5x detail crops contact sheet to /tmp/wh40k-hd-details-crops.png');

    // Verify all 6 Warhammer 40K sub-themes apply genuinely distinct computed typography & UI accent colors
    const typoMatrix = fpIds.map((id) => ({ id, ...whTypoReports[id] }));
    console.log('[smoke] Warhammer 40K 6-subtheme computed typography matrix:', JSON.stringify(typoMatrix.map((t) => ({
      id: t.id,
      heading: t.headingColor,
      bold: t.boldColor,
      link: t.linkColor,
      inlineCode: t.inlineCodeColor,
      inlineCodeBg: t.inlineCodeBg,
      quoteBorder: t.blockquoteBorder,
      userBubbleBorder: t.userBubbleBorder,
      activeTab: t.activeTabColor,
      activeNav: t.activeWorktreeColor,
      effortBadge: t.effortBadgeColor,
      caretVar: t.subCaretVar,
    })), null, 2));
    for (const t of typoMatrix) {
      assert.equal(t.rootSubTextAttr, '1', `${t.id} must set data-orca-sub-text="1"`);
      assert.ok(t.subCaretVar && t.subPlaceholderVar && t.subAccentVar && t.subBadgeVar, `${t.id} must emit --orca-sub-* vars`);
    }
    assert.equal(new Set(typoMatrix.map((t) => t.headingColor)).size, 6, 'all 6 sub-themes must have distinct computed heading color');
    assert.equal(new Set(typoMatrix.map((t) => t.boldColor)).size, 6, 'all 6 sub-themes must have distinct computed bold color');
    assert.equal(new Set(typoMatrix.map((t) => t.linkColor)).size, 6, 'all 6 sub-themes must have distinct computed link color');
    assert.equal(new Set(typoMatrix.map((t) => t.inlineCodeColor)).size, 6, 'all 6 sub-themes must have distinct computed inline code text color');
    assert.equal(new Set(typoMatrix.map((t) => t.inlineCodeBg)).size, 6, 'all 6 sub-themes must have distinct computed inline code bg');
    assert.equal(new Set(typoMatrix.map((t) => t.blockquoteBorder)).size, 6, 'all 6 sub-themes must have distinct computed blockquote border color');
    assert.equal(new Set(typoMatrix.map((t) => t.activeTabColor)).size, 6, 'all 6 sub-themes must have distinct active tab color');
    assert.equal(new Set(typoMatrix.map((t) => t.subCaretVar)).size, 6, 'all 6 sub-themes must have distinct composer caret color');
    assert.equal(new Set(typoMatrix.map((t) => t.effortBadgeColor)).size, 6, 'all 6 sub-themes must have distinct effort badge color');

    // Verify Four-Gods gradient applies cleanly ONLY on chaos-daemons and disappears with ZERO color bleed on all mono-factions
    const chaosTypo = whTypoReports['chaos-daemons'];
    assert.equal(chaosTypo.rootSubGradientAttr, '1', 'chaos-daemons must set data-orca-sub-gradient="1"');
    assert.ok(chaosTypo.subGradientGlobalVar.includes('#DC2626') && chaosTypo.subGradientGlobalVar.includes('#EC4899'), 'chaos-daemons must emit 4-Gods --orca-sub-gradient-global');
    assert.equal(chaosTypo.headingBgClip, 'text', 'chaos-daemons headings must clip 4-Gods gradient to text');
    assert.ok(chaosTypo.headingBgImage.includes('rgb(255, 123, 123)') && chaosTypo.headingBgImage.includes('rgb(94, 231, 255)'), 'chaos-daemons headings must render 4-Gods gradient text');
    assert.ok(chaosTypo.quotaFillBg.includes('rgb(220, 38, 38)') && chaosTypo.quotaFillBg.includes('rgb(236, 72, 153)'), 'chaos-daemons quota bar must render 4-Gods gradient');
    for (const monoId of ['khorne', 'nurgle', 'tzeentch', 'slaanesh', 'imperium-astartes']) {
      const mRep = whTypoReports[monoId];
      assert.equal(mRep.rootSubGradientAttr, null, `${monoId} must NOT set data-orca-sub-gradient`);
      assert.equal(mRep.subGradientGlobalVar, '', `${monoId} must NOT emit --orca-sub-gradient-global`);
      assert.notEqual(mRep.headingBgClip, 'text', `${monoId} headings must NOT use 4-Gods text-clip gradient`);
      assert.notEqual(mRep.headingColor, 'rgba(0, 0, 0, 0)', `${monoId} headings must keep solid faction color`);
      assert.equal(mRep.headingBgImage.includes('rgb(94, 231, 255)'), false, `${monoId} headings must NOT carry 4-Gods cyan gradient bleed`);
      assert.equal(mRep.quotaFillBg.includes('rgb(236, 72, 153)') && mRep.quotaFillBg.includes('rgb(25, 214, 255)'), false, `${monoId} quota bar must NOT carry 4-Gods gradient bleed`);
    }

    // Compose 6-panel Warhammer 40K typography & chat transcript comparison sheet (/tmp/wh40k-subtheme-typography-compare.png)
    const whTypo6Panels = fpIds.map((id) => whTypoCloseups[id]);
    const whTypoCompare6B64 = await composeGridContactSheet(whTypo6Panels, 2, 3);
    assert.ok(whTypoCompare6B64.length > 2000, 'must compose 6-panel typography comparison contact sheet');
    fs.writeFileSync(SCREENSHOT_WH_TYPO_COMPARE, Buffer.from(whTypoCompare6B64, 'base64'));
    console.log(`[smoke] Saved 6-panel typography comparison contact sheet to ${SCREENSHOT_WH_TYPO_COMPARE}`);

    // Compose crisp side-by-side comparison PNG (chaos-daemons vs imperium-astartes)
    const compareEval = await monitorSession.send(
      'Runtime.evaluate',
      {
        expression: `(async (leftB64, rightB64) => {
          const loadImg = (b64) => new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = 'data:image/png;base64,' + b64;
          });
          const [leftImg, rightImg] = await Promise.all([loadImg(leftB64), loadImg(rightB64)]);
          const pad = 20;
          const headerH = 44;
          const panelW = leftImg.width;
          const panelH = leftImg.height;
          const cv = document.createElement('canvas');
          cv.width = panelW * 2 + pad * 3;
          cv.height = panelH + headerH + pad * 2;
          const ctx = cv.getContext('2d');
          ctx.fillStyle = '#09090D';
          ctx.fillRect(0, 0, cv.width, cv.height);
          ctx.fillStyle = '#F3EFE6';
          ctx.font = 'bold 20px -apple-system, BlinkMacSystemFont, sans-serif';
          ctx.fillText('Mother: warhammer-chaos  |  Sub-Theme: chaos-daemons (4 Daemons + Chaos Star)', pad, pad + 26);
          ctx.fillStyle = '#ECC164';
          ctx.fillText('Mother: warhammer-chaos  |  Sub-Theme: imperium-astartes (4 Space Marines + Imperial Aquila)', pad * 2 + panelW, pad + 26);
          ctx.drawImage(leftImg, pad, pad + headerH, panelW, panelH);
          ctx.drawImage(rightImg, pad * 2 + panelW, pad + headerH, panelW, panelH);
          return cv.toDataURL('image/png');
        })(${JSON.stringify(whFullShot.data)}, ${JSON.stringify(impFullShot.data)})`,
        returnByValue: true,
        awaitPromise: true,
      },
      12000
    );
    const compareDataUrl = compareEval?.result?.value || '';
    const compareBase64 = String(compareDataUrl || '').replace(/^data:image\/png;base64,/, '');
    assert.ok(compareBase64.length > 1000, 'must compose side-by-side comparison PNG');
    fs.writeFileSync(SCREENSHOT_SUBTHEME_COMPARE, Buffer.from(compareBase64, 'base64'));
    console.log(`[smoke] Saved sub-theme live swap comparison screenshot to ${SCREENSHOT_SUBTHEME_COMPARE}`);

    // Compose 3-panel isolation comparison sheet (/tmp/wh40k-4gods-isolation-check.png): chaos-daemons vs khorne vs imperium-astartes
    const isoEval = await monitorSession.send(
      'Runtime.evaluate',
      {
        expression: `(async (b0, b1, b2) => {
          const loadImg = (b64) => new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = 'data:image/png;base64,' + b64;
          });
          const [im0, im1, im2] = await Promise.all([loadImg(b0), loadImg(b1), loadImg(b2)]);
          const pad = 18;
          const headerH = 40;
          const pw = im0.width;
          const ph = im0.height;
          const cv = document.createElement('canvas');
          cv.width = pw * 3 + pad * 4;
          cv.height = ph + headerH + pad * 2;
          const ctx = cv.getContext('2d');
          ctx.fillStyle = '#07070B';
          ctx.fillRect(0, 0, cv.width, cv.height);
          ctx.font = 'bold 20px -apple-system, BlinkMacSystemFont, sans-serif';
          const items = [
            { im: im0, title: 'chaos-daemons (Four-Gods Corners + Global 4-Gods Gradient)', col: '#5EE7FF' },
            { im: im1, title: 'khorne (Pure Crimson-Brass, Zero Bleed)', col: '#FF7B7B' },
            { im: im2, title: 'imperium-astartes (Pure Cobalt-Gold, Zero Bleed)', col: '#ECC164' },
          ];
          items.forEach((it, idx) => {
            const x = pad + idx * (pw + pad);
            ctx.fillStyle = it.col;
            ctx.fillText(it.title, x + 6, pad + 26);
            ctx.drawImage(it.im, x, pad + headerH, pw, ph);
          });
          return cv.toDataURL('image/png');
        })(${JSON.stringify(whFullShot.data)}, ${JSON.stringify(khorneFullShot.data)}, ${JSON.stringify(impFullShot.data)})`,
        returnByValue: true,
        awaitPromise: true,
      },
      12000
    );
    const isoB64 = String(isoEval?.result?.value || '').replace(/^data:image\/png;base64,/, '');
    assert.ok(isoB64.length > 2000, 'must compose 3-panel isolation comparison sheet');
    fs.writeFileSync('/tmp/wh40k-4gods-isolation-check.png', Buffer.from(isoB64, 'base64'));
    console.log('[smoke] Saved 3-panel isolation comparison screenshot to /tmp/wh40k-4gods-isolation-check.png');

    // Restore default chaos-daemons sub-theme & original #reply-box layout before downstream tests
    await monitorSession.evaluate(`(() => {
      const reply = document.getElementById('reply-box');
      if (reply && Array.isArray(window.__whSavedReplyNodes)) {
        for (const n of window.__whSavedReplyNodes) reply.appendChild(n);
        delete window.__whSavedReplyNodes;
      }
      const scope = document.querySelector('[data-native-chat-composer-scope]');
      if (scope) scope.style.paddingBottom = '';
      window.__orcaPrism?.applySubtheme?.('chaos-daemons');
    })()`);
    await sleep(220);
    const restoredSub = await monitorSession.evaluate(`window.__orcaPrism?.activeSubthemeId || null`);
    assert.equal(restoredSub, 'chaos-daemons');
    const restoredHeadingColor = await monitorSession.evaluate(`getComputedStyle(document.querySelector('#reply-box .native-chat-markdown h3')).color`);
    assert.equal(restoredHeadingColor, whTypoReports['chaos-daemons'].headingColor, 'restoring chaos-daemons must restore Chaos Undivided heading color');
    const restoredHeadingBg = await monitorSession.evaluate(`getComputedStyle(document.querySelector('#reply-box .native-chat-markdown h3')).backgroundImage`);
    assert.equal(restoredHeadingBg, whTypoReports['chaos-daemons'].headingBgImage, 'restoring chaos-daemons must restore Four-Gods heading gradient');

    // 7a-quinquies. Regression test: Chaos Undivided heading inline code, links, kbd/samp & fenced Shiki code block visibility (Item 196)
    await monitorSession.evaluate(`(() => {
      window.getSelection?.()?.removeAllRanges?.();
      const md = document.querySelector('#reply-box .native-chat-markdown');
      if (!md) return;
      const box = document.createElement('div');
      box.id = 'chaos-code-visibility-audit';
      box.style.marginTop = '10px';
      box.innerHTML = [
        '<h3 id="audit-h3-main">2. <code class="bg-accent">/etc/geekee/api.env</code> (仅 API 进程读取，参考 <a href="#api-env">api.env.example</a>)</h3>',
        '<h3 id="audit-h3-nested"><a href="#link-code"><code>linked-code-in-h3</code></a> · <strong><code>bold-code-in-h3</code></strong> · <kbd>Cmd+K</kbd> · <samp>OK</samp></h3>',
        '<table><thead><tr><th>变量名</th><th>必填</th><th>说明</th></tr></thead><tbody>',
        '<tr><td><code class="bg-accent">HTTP_ADDR</code> / <code class="bg-accent">METRICS_ADDR</code></td><td>是</td><td>默认 <code class="bg-accent">127.0.0.1:8080</code></td></tr>',
        '<tr><td><code class="bg-accent">JWT_SECRET</code></td><td>是</td><td>≥32 位独立随机密钥 (<code class="bg-accent">openssl rand -hex 32</code>)</td></tr>',
        '</tbody></table>',
        '<div data-native-chat-code-block="1" id="chaos-fenced-code-audit" style="margin-top:8px"><div class="code-hdr">ts · shiki-tokens</div><pre data-native-chat-code-content="true"><code><span class="shiki-kw" style="color:#93c5fd">const</span> x = 42; <span class="shiki-ret" style="color:#f472b6">return</span> x;</code></pre></div>',
        '<pre id="chaos-plain-pre-audit" style="margin-top:8px"><code>plain fenced pre block</code></pre>',
      ].join('');
      md.appendChild(box);
      const savedScrolls = [];
      let cur = box.parentElement;
      while (cur) {
        savedScrolls.push([cur, cur.scrollTop, cur.scrollLeft]);
        cur = cur.parentElement;
      }
      window.__auditSavedScrolls = { winX: window.scrollX, winY: window.scrollY, els: savedScrolls };
      box.scrollIntoView({ block: 'center', behavior: 'instant' });
    })()`);
    await sleep(180);

    const parseRgbaString = (raw) => {
      const m = String(raw || '').match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)/i);
      if (!m) return null;
      return {
        r: Number(m[1]),
        g: Number(m[2]),
        b: Number(m[3]),
        a: m[4] === undefined ? 1 : Number(m[4]),
      };
    };
    const relativeLuminance = ({ r, g, b }) => {
      const lin = (c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    };
    const contrastRatio = (fg, bg) => {
      const l1 = relativeLuminance(fg);
      const l2 = relativeLuminance(bg);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };

    const probeCodeVisibility = async () => monitorSession.evaluate(`(() => {
      const pick = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return {
          color: cs.color,
          fill: cs.webkitTextFillColor,
          bgColor: cs.backgroundColor,
          bgClip: cs.backgroundClip,
          webkitBgClip: cs.webkitBackgroundClip,
          rect: { x: r.left, y: r.top, w: r.width, h: r.height },
        };
      };
      return {
        theme: document.documentElement.getAttribute('data-orca-prism-theme'),
        sub: document.documentElement.getAttribute('data-orca-prism-subtheme'),
        h3: pick('#audit-h3-main'),
        h3Code: pick('#audit-h3-main code'),
        h3Link: pick('#audit-h3-main a'),
        h3LinkCode: pick('#audit-h3-nested a code'),
        h3StrongCode: pick('#audit-h3-nested strong code'),
        h3Kbd: pick('#audit-h3-nested kbd'),
        h3Samp: pick('#audit-h3-nested samp'),
        tdCode: pick('#chaos-code-visibility-audit td code'),
        fencedWrap: pick('#chaos-fenced-code-audit'),
        fencedCode: pick('#chaos-fenced-code-audit pre code'),
        fencedSpanKw: pick('#chaos-fenced-code-audit pre code span.shiki-kw'),
        fencedSpanRet: pick('#chaos-fenced-code-audit pre code span.shiki-ret'),
        plainPre: pick('#chaos-plain-pre-audit'),
        plainPreCode: pick('#chaos-plain-pre-audit code'),
        boxRect: (() => {
          const r = document.getElementById('chaos-code-visibility-audit')?.getBoundingClientRect();
          return r ? { x: Math.max(0, Math.floor(r.left - 16)), y: Math.max(0, Math.floor(r.top - 12)), width: Math.min(window.innerWidth, Math.ceil(r.width + 32)), height: Math.min(window.innerHeight, Math.ceil(r.height + 24)), scale: 1 } : null;
        })(),
      };
    })()`);

    const chaosVis = await probeCodeVisibility();
    assert.equal(chaosVis.theme, 'warhammer-chaos');
    assert.equal(chaosVis.sub, 'chaos-daemons');
    assert.equal(chaosVis.h3.bgClip, 'text', 'chaos-daemons h3 heading text must keep gradient background-clip: text');
    for (const [label, node] of [
      ['h3Code', chaosVis.h3Code],
      ['h3Link', chaosVis.h3Link],
      ['h3LinkCode', chaosVis.h3LinkCode],
      ['h3StrongCode', chaosVis.h3StrongCode],
      ['h3Kbd', chaosVis.h3Kbd],
      ['h3Samp', chaosVis.h3Samp],
      ['tdCode', chaosVis.tdCode],
      ['fencedCode', chaosVis.fencedCode],
      ['fencedSpanKw', chaosVis.fencedSpanKw],
      ['fencedSpanRet', chaosVis.fencedSpanRet],
      ['plainPreCode', chaosVis.plainPreCode],
    ]) {
      assert.ok(node, `${label} must exist in audit fixture`);
      const fillRgba = parseRgbaString(node.fill);
      const colorRgba = parseRgbaString(node.color);
      assert.ok(fillRgba && fillRgba.a > 0.85, `${label} webkitTextFillColor must be opaque, got ${node.fill}`);
      assert.ok(colorRgba && colorRgba.a > 0.85, `${label} color must be opaque, got ${node.color}`);
      assert.ok(relativeLuminance(fillRgba) > 0.25, `${label} must have bright legible luminance, got ${node.fill}`);
    }
    assert.ok(
      contrastRatio(parseRgbaString(chaosVis.h3Code.fill), { r: 24, g: 18, b: 36, a: 1 }) >= 7,
      'chaos-daemons h3 inline code must achieve >= 7:1 contrast against pill background'
    );
    assert.notEqual(chaosVis.h3Code.bgClip, 'text', 'h3 code pill must not use background-clip: text');
    assert.notEqual(chaosVis.h3Code.webkitBgClip, 'text', 'h3 code pill must not use -webkit-background-clip: text');
    assert.equal(chaosVis.fencedSpanKw.fill, 'rgb(147, 197, 253)', 'Shiki span #93c5fd color must survive -webkit-text-fill-color reset');
    assert.equal(chaosVis.fencedSpanRet.fill, 'rgb(244, 114, 182)', 'Shiki span #f472b6 color must survive -webkit-text-fill-color reset');
    assert.ok(
      contrastRatio(parseRgbaString(chaosVis.fencedCode.fill), { r: 10, g: 7, b: 16, a: 1 }) >= 7,
      'chaos-daemons fenced code text must achieve >= 7:1 contrast against code block background'
    );
    assert.ok(
      contrastRatio(parseRgbaString(chaosVis.plainPreCode.fill), parseRgbaString(chaosVis.plainPre.bgColor)) >= 7,
      'chaos-daemons standalone pre code text must achieve >= 7:1 contrast'
    );

    assert.ok(chaosVis.boxRect && chaosVis.boxRect.width > 100 && chaosVis.boxRect.height > 80, 'audit box clip rect must be visible');
    const chaosCodeShot = await monitorSession.send('Page.captureScreenshot', { format: 'png', clip: chaosVis.boxRect }, 8000);
    const chaosCodePng = Buffer.from(chaosCodeShot.data, 'base64');
    fs.writeFileSync('/tmp/fix-chaos-code-visibility.png', chaosCodePng);
    console.log('[smoke] Saved Chaos Undivided code visibility verification screenshot to /tmp/fix-chaos-code-visibility.png');

    // Pixel-level verification: confirm h3 code pill actually renders bright glyph pixels even when unselected
    const decodedAuditPng = decodePngRgba(chaosCodePng);
    const scaleX = decodedAuditPng.width / chaosVis.boxRect.width;
    const scaleY = decodedAuditPng.height / chaosVis.boxRect.height;
    const pillX0 = Math.max(0, Math.floor((chaosVis.h3Code.rect.x - chaosVis.boxRect.x + 4) * scaleX));
    const pillX1 = Math.min(decodedAuditPng.width - 1, Math.ceil((chaosVis.h3Code.rect.x - chaosVis.boxRect.x + chaosVis.h3Code.rect.w - 4) * scaleX));
    const pillY0 = Math.max(0, Math.floor((chaosVis.h3Code.rect.y - chaosVis.boxRect.y + 3) * scaleY));
    const pillY1 = Math.min(decodedAuditPng.height - 1, Math.ceil((chaosVis.h3Code.rect.y - chaosVis.boxRect.y + chaosVis.h3Code.rect.h - 3) * scaleY));
    let brightGlyphPixels = 0;
    for (let y = pillY0; y <= pillY1; y++) {
      for (let x = pillX0; x <= pillX1; x++) {
        const idx = (y * decodedAuditPng.width + x) * 4;
        const luma = (0.2126 * decodedAuditPng.rgba[idx] + 0.7152 * decodedAuditPng.rgba[idx + 1] + 0.0722 * decodedAuditPng.rgba[idx + 2]) / 255;
        if (luma > 0.50) brightGlyphPixels += 1;
      }
    }
    assert.ok(brightGlyphPixels >= 20, `h3 code pill must paint legible unselected text pixels inside bounding box (got ${brightGlyphPixels})`);

    // Cross-theme code visibility regression sweep (all 6 Warhammer subthemes, all 4 Bloodborne subthemes, cyberpunk-2077, obsidian)
    const sweepMatrix = [
      ...['chaos-daemons', 'khorne', 'nurgle', 'tzeentch', 'slaanesh', 'imperium-astartes'].map((sub) => ({ theme: 'warhammer-chaos', sub })),
      ...['yharnam-paleblood', 'beasts-scourge', 'outer-gods', 'great-ones'].map((sub) => ({ theme: 'bloodborne', sub })),
      ...['night-city', 'edgerunners-1', 'edgerunners-2', 'phantom-liberty'].map((sub) => ({ theme: 'cyberpunk-2077', sub })),
      { theme: 'obsidian', sub: null },
    ];
    for (const target of sweepMatrix) {
      await monitorSession.evaluate(`(() => {
        window.__orcaPrism?.applyTheme?.(${JSON.stringify(target.theme)});
        if (${JSON.stringify(target.sub)}) window.__orcaPrism?.applySubtheme?.(${JSON.stringify(target.sub)});
      })()`);
      await sleep(80);
      const vis = await probeCodeVisibility();
      for (const [k, node] of [['h3Code', vis.h3Code], ['h3LinkCode', vis.h3LinkCode], ['tdCode', vis.tdCode], ['fencedCode', vis.fencedCode], ['fencedSpanKw', vis.fencedSpanKw], ['plainPreCode', vis.plainPreCode]]) {
        const fillRgba = parseRgbaString(node?.fill);
        const colorRgba = parseRgbaString(node?.color);
        assert.ok(fillRgba && fillRgba.a > 0.85, `${target.theme}:${target.sub || '-'} ${k} fill must stay opaque, got ${node?.fill}`);
        assert.ok(colorRgba && colorRgba.a > 0.85, `${target.theme}:${target.sub || '-'} ${k} color must stay opaque, got ${node?.color}`);
      }
      assert.equal(vis.fencedSpanKw.fill, 'rgb(147, 197, 253)', `${target.theme}:${target.sub || '-'} must preserve Shiki span color`);
    }

    // Cleanup audit fixture and restore scroll offsets, cyberpunk-2077:night-city, bloodborne:yharnam-paleblood & warhammer-chaos:chaos-daemons
    await monitorSession.evaluate(`(() => {
      document.getElementById('chaos-code-visibility-audit')?.remove();
      if (window.__auditSavedScrolls) {
        for (const [el, top, left] of window.__auditSavedScrolls.els) {
          el.scrollTop = top;
          el.scrollLeft = left;
        }
        window.scrollTo(window.__auditSavedScrolls.winX, window.__auditSavedScrolls.winY);
        delete window.__auditSavedScrolls;
      }
      window.__orcaPrism?.applyTheme?.('cyberpunk-2077');
      window.__orcaPrism?.applySubtheme?.('night-city');
      window.__orcaPrism?.applyTheme?.('bloodborne');
      window.__orcaPrism?.applySubtheme?.('yharnam-paleblood');
      window.__orcaPrism?.applyTheme?.('warhammer-chaos');
      window.__orcaPrism?.applySubtheme?.('chaos-daemons');
    })()`);
    await sleep(160);

    // 7a-bis. Real CDP Mouse Drag-and-Drop & Piggyback Stacking across ALL non-obsidian themes!
    async function performRealMouseDrag(fromX, fromY, toX, toY, steps = 8) {
      await monitorSession.send('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        x: Math.round(fromX),
        y: Math.round(fromY),
        button: 'none',
        buttons: 0,
      }, 3000);
      await sleep(25);
      await monitorSession.send('Input.dispatchMouseEvent', {
        type: 'mousePressed',
        x: Math.round(fromX),
        y: Math.round(fromY),
        button: 'left',
        buttons: 1,
        clickCount: 1,
      }, 3000);
      await sleep(30);
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        await monitorSession.send('Input.dispatchMouseEvent', {
          type: 'mouseMoved',
          x: Math.round(fromX + (toX - fromX) * t),
          y: Math.round(fromY + (toY - fromY) * t),
          button: 'left',
          buttons: 1,
        }, 3000);
        await sleep(16);
      }
      await sleep(75);
      await monitorSession.send('Input.dispatchMouseEvent', {
        type: 'mouseReleased',
        x: Math.round(toX),
        y: Math.round(toY),
        button: 'left',
        buttons: 0,
        clickCount: 1,
      }, 3000);
      await sleep(240);
    }

    async function readMascotDomActors() {
      return monitorSession.evaluate(`(() => {
        const list = Array.from(document.querySelectorAll('.ag-v2-mascot-actor, .orca-custom-mascot-actor'));
        return {
          debug: window.__orcaPrism?.state?.mascotDebug || null,
          rootDragAttr: document.documentElement.getAttribute('data-ag-cs-mascot-drag'),
          actors: list.map((el) => {
            const r = el.getBoundingClientRect();
            const img = el.querySelector('img.orca-custom-mascot-sprite');
            return {
              id: el.getAttribute('data-mascot-id'),
              mode: el.getAttribute('data-mascot-mode') || 'pixel-rig',
              stacked: el.getAttribute('data-stacked'),
              stackedOn: el.getAttribute('data-stacked-on'),
              dragging: el.getAttribute('data-dragging'),
              cursor: getComputedStyle(el).cursor,
              imgDraggable: img ? img.getAttribute('draggable') : null,
              left: Math.round(r.left),
              top: Math.round(r.top),
              bottom: Math.round(r.bottom),
              cx: Math.round(r.left + r.width / 2),
              cy: Math.round(r.top + r.height / 2),
            };
          }),
        };
      })()`);
    }

    // (1) cyber-jade (L3 sprite-pack): real drag left without image-drag hijack
    await monitorSession.evaluate(`window.__orcaPrism.applyTheme('cyber-jade')`);
    await sleep(220);
    {
      const beforeJade = await readMascotDomActors();
      assert.equal(beforeJade.actors.length, 1);
      const koi = beforeJade.actors[0];
      assert.equal(koi.cursor, 'grab', 'cyber-jade actor must have cursor: grab');
      assert.equal(koi.imgDraggable, 'false', 'cyber-jade <img> must set draggable="false"');
      await performRealMouseDrag(koi.cx, koi.cy + 14, koi.cx - 120, koi.cy + 14);
      const afterJade = await readMascotDomActors();
      const koiAfter = afterJade.actors[0];
      console.log('[smoke] Cyber-Jade real drag result:', JSON.stringify({ beforeX: koi.cx, afterX: koiAfter.cx, dbg: afterJade.debug?.actors?.[0] }));
      assert.ok(koiAfter.cx <= koi.cx - 80, `cyber-jade must drag left cleanly (before=${koi.cx}, after=${koiAfter.cx})`);
      assert.equal(koiAfter.dragging, null);
      assert.equal(afterJade.rootDragAttr, null);
      assert.equal(afterJade.debug?.actors?.[0]?.y, 0, 'cyber-jade must land cleanly on composer rail');
    }

    // (2) sakura-noir (L2 single pixel-custom): real drag left
    await monitorSession.evaluate(`window.__orcaPrism.applyTheme('sakura-noir')`);
    await sleep(220);
    {
      const beforeSakura = await readMascotDomActors();
      assert.equal(beforeSakura.actors.length, 1);
      const fox = beforeSakura.actors[0];
      assert.equal(fox.id, 'sakura-fox');
      assert.equal(fox.cursor, 'grab', 'sakura-noir actor must have cursor: grab');
      await performRealMouseDrag(fox.cx, fox.cy + 14, fox.cx - 120, fox.cy + 14);
      const afterSakura = await readMascotDomActors();
      const foxAfter = afterSakura.actors[0];
      console.log('[smoke] Sakura-Noir real drag result:', JSON.stringify({ beforeX: fox.cx, afterX: foxAfter.cx, dbg: afterSakura.debug?.actors?.[0] }));
      assert.ok(foxAfter.cx <= fox.cx - 80, `sakura-fox must drag left cleanly (before=${fox.cx}, after=${foxAfter.cx})`);
      assert.equal(foxAfter.dragging, null);
      assert.equal(afterSakura.debug?.actors?.[0]?.y, 0, 'sakura-fox must land cleanly on composer rail');
    }

    // (3) ember (L2 dual pixel-custom: ember-dragon + ember-volcano): fiery orange-red volcanic palette, backdrop glow, real drag & piggyback stack + unstack
    await monitorSession.evaluate(`window.__orcaPrism.applyTheme('ember')`);
    await sleep(280);
    {
      const emberReport = await monitorSession.evaluate(`((voidX, voidY) => {
        const html = document.documentElement;
        const htmlCs = getComputedStyle(html);
        const stage = document.querySelector('.orca-prism-custom-mascot-stage');
        const canvases = Array.from(stage?.querySelectorAll('canvas.orca-custom-mascot-canvas') || []);
        const actorMetrics = canvases.map((cv) => {
          const ctx = cv.getContext('2d');
          const data = ctx ? ctx.getImageData(0, 0, cv.width, cv.height).data : [];
          let nonZero = 0;
          for (let i = 3; i < data.length; i += 4) if (data[i] > 10) nonZero += 1;
          return {
            id: cv.parentElement?.getAttribute('data-mascot-id'),
            nonZeroAlphaPixels: nonZero,
          };
        });
        const stack = document.elementsFromPoint(voidX, voidY)
          .filter((el) => el !== document.documentElement && el !== document.body && el.id !== 'orca-prism-backdrop' && el.id !== 'orca-prism-click-ripples' && !el.closest('#orca-prism-click-ripples'))
          .map((el) => ({ tag: el.tagName.toLowerCase(), bgColor: getComputedStyle(el).backgroundColor }));
        return {
          activeThemeId: window.__orcaPrism?.state?.activeThemeId || null,
          dataOrcaTheme: html.getAttribute('data-orca-prism-theme'),
          dataOrcaFx: html.getAttribute('data-orca-prism-fx'),
          mascotMode: window.__orcaPrism?.state?.mascotMode || null,
          accent: htmlCs.getPropertyValue('--op-accent').trim(),
          htmlBackgroundVar: htmlCs.getPropertyValue('--background').trim(),
          actorCount: actorMetrics.length,
          actorMetrics,
          opaqueInStack: stack.filter((s) => s.bgColor !== 'rgba(0, 0, 0, 0)' && s.bgColor !== 'transparent'),
        };
      })(${chatVoidLayout.voidX}, ${chatVoidLayout.voidY})`);
      console.log('[smoke] Ember Volcanic Dragon report:', JSON.stringify(emberReport, null, 2));
      assert.equal(emberReport.activeThemeId, 'ember');
      assert.equal(emberReport.dataOrcaTheme, 'ember');
      assert.equal(emberReport.dataOrcaFx, 'forge-ember');
      assert.equal(emberReport.mascotMode, 'pixel-custom');
      assert.equal(emberReport.accent.toUpperCase(), '#FF541C');
      assert.equal(emberReport.htmlBackgroundVar.toUpperCase(), '#120706');
      assert.equal(emberReport.actorCount, 2, 'ember must render both ember-dragon and ember-volcano');
      assert.ok(emberReport.actorMetrics[0].nonZeroAlphaPixels > 200, 'ember-dragon canvas must have painted pixels');
      assert.ok(emberReport.actorMetrics[1].nonZeroAlphaPixels > 200, 'ember-volcano canvas must have painted pixels');
      assert.deepEqual(emberReport.opaqueInStack, [], 'ember chat void must have zero opaque wrappers above backdrop');

      const emberShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
      const emberPng = decodePngRgba(Buffer.from(emberShot.data, 'base64'));
      const emberTopSample = samplePngRegionRgb(emberPng, 0.62, 0.08, 0.76, 0.14);
      const emberBottomSample = samplePngRegionRgb(emberPng, 0.22, 0.93, 0.78, 0.965);
      console.log('[smoke] Ember Volcanic PNG gradient sampling:', JSON.stringify({ top: emberTopSample, bottom: emberBottomSample }));
      assert.ok(
        emberBottomSample.r > emberBottomSample.g + 16 && emberBottomSample.r > emberBottomSample.b + 28,
        `Ember bottom caldera glow must have blazing volcanic orange-red hue (R > G > B), got R=${emberBottomSample.r.toFixed(1)} G=${emberBottomSample.g.toFixed(1)} B=${emberBottomSample.b.toFixed(1)}`
      );
      assert.ok(
        emberBottomSample.r > emberTopSample.r + 14 && emberBottomSample.luma > emberTopSample.luma + 5,
        'Ember bottom volcanic glow must fade upward into dark basalt void'
      );

      const beforeEmber = await readMascotDomActors();
      const dragon = beforeEmber.actors.find((a) => a.id === 'ember-dragon');
      const volcano = beforeEmber.actors.find((a) => a.id === 'ember-volcano');
      assert.ok(dragon && volcano, 'ember must mount both ember-dragon and ember-volcano');
      assert.equal(dragon.cursor, 'grab');
      assert.equal(volcano.cursor, 'grab');

      await performRealMouseDrag(dragon.cx, dragon.cy + 14, volcano.cx, volcano.cy - 12);
      const stackedEmber = await readMascotDomActors();
      const dragonStacked = stackedEmber.actors.find((a) => a.id === 'ember-dragon');
      const volcanoStacked = stackedEmber.actors.find((a) => a.id === 'ember-volcano');
      const dragonDbg = stackedEmber.debug?.actors?.find((a) => a.id === 'ember-dragon');
      console.log('[smoke] Ember real drag+stack result:', JSON.stringify({ dragonStacked, volcanoStacked, dragonDbg }));
      assert.equal(dragonStacked?.stacked, '1', 'ember-dragon must get data-stacked="1"');
      assert.equal(dragonStacked?.stackedOn, 'ember-volcano');
      assert.equal(dragonDbg?.stackedOn, 'ember-volcano', 'ember-dragon must stack onto ember-volcano via real CDP drag');
      assert.ok(dragonStacked.top < volcanoStacked.top - 15, 'ember-dragon must perch visibly above ember-volcano');
      assert.ok(Math.abs(dragonStacked.cx - volcanoStacked.cx) <= 8, 'ember-dragon must align horizontally over ember-volcano');

      await performRealMouseDrag(dragonStacked.cx, dragonStacked.cy + 14, volcanoStacked.cx - 120, volcanoStacked.cy + 14);
      const unstackedEmber = await readMascotDomActors();
      const dragonUnstacked = unstackedEmber.actors.find((a) => a.id === 'ember-dragon');
      const volcanoUnstacked = unstackedEmber.actors.find((a) => a.id === 'ember-volcano');
      const dragonUnstackedDbg = unstackedEmber.debug?.actors?.find((a) => a.id === 'ember-dragon');
      assert.equal(dragonUnstacked?.stacked, null, 'ember-dragon must clear data-stacked after dragging off');
      assert.equal(dragonUnstackedDbg?.stackedOn, null, 'ember-dragon must unstack cleanly when dragged off');
      assert.ok(Math.abs(dragonUnstacked.bottom - volcanoUnstacked.bottom) <= 6, 'unstacked ember-dragon must return to composer rail');
    }

    // (4) vampire (L2 dual pixel-custom: vampire-count + vampire-bat): real drag & piggyback stack + screenshot + unstack
    await monitorSession.evaluate(`window.__orcaPrism.applyTheme('vampire')`);
    await sleep(260);
    {
      const beforeVamp = await readMascotDomActors();
      const count = beforeVamp.actors.find((a) => a.id === 'vampire-count');
      const bat = beforeVamp.actors.find((a) => a.id === 'vampire-bat');
      assert.ok(count && bat, 'vampire must mount both vampire-count and vampire-bat');
      assert.equal(count.cursor, 'grab');
      assert.equal(bat.cursor, 'grab');

      await performRealMouseDrag(bat.cx, bat.cy + 14, count.cx, count.cy - 12);
      const stackedVamp = await readMascotDomActors();
      const batStacked = stackedVamp.actors.find((a) => a.id === 'vampire-bat');
      const countStacked = stackedVamp.actors.find((a) => a.id === 'vampire-count');
      const batDbg = stackedVamp.debug?.actors?.find((a) => a.id === 'vampire-bat');
      console.log('[smoke] Vampire real drag+stack result:', JSON.stringify({ batStacked, countStacked, batDbg }));
      assert.equal(batStacked?.stacked, '1', 'vampire-bat must get data-stacked="1"');
      assert.equal(batStacked?.stackedOn, 'vampire-count');
      assert.equal(batDbg?.stackedOn, 'vampire-count');
      assert.ok(batStacked.top < countStacked.top - 15, `vampire-bat must perch above vampire-count (bat.top=${batStacked.top}, count.top=${countStacked.top})`);
      assert.ok(Math.abs(batStacked.cx - countStacked.cx) <= 8, 'vampire-bat must align horizontally over vampire-count');

      const vampStackedShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
      fs.writeFileSync(SCREENSHOT_VAMPIRE_STACKED, Buffer.from(vampStackedShot.data, 'base64'));
      console.log(`[smoke] Saved vampire stacked screenshot to ${SCREENSHOT_VAMPIRE_STACKED}`);

      await performRealMouseDrag(batStacked.cx, batStacked.cy + 14, countStacked.cx - 125, countStacked.cy + 14);
      const unstackedVamp = await readMascotDomActors();
      const batUnstacked = unstackedVamp.actors.find((a) => a.id === 'vampire-bat');
      const countUnstacked = unstackedVamp.actors.find((a) => a.id === 'vampire-count');
      const batUnstackedDbg = unstackedVamp.debug?.actors?.find((a) => a.id === 'vampire-bat');
      console.log('[smoke] Vampire unstack result:', JSON.stringify({ batUnstacked, countUnstacked, batUnstackedDbg }));
      assert.equal(batUnstacked?.stacked, null, 'vampire-bat must clear data-stacked after dragging off');
      assert.equal(batUnstackedDbg?.stackedOn, null);
      assert.ok(Math.abs(batUnstacked.bottom - countUnstacked.bottom) <= 6, 'unstacked bat must return to composer rail');
    }

    // (5) aurum-sovereign (L2 dual pixel-custom: aurum-tycoon + aurum-drone): real drag & piggyback stack + screenshot + unstack
    await monitorSession.evaluate(`window.__orcaPrism.applyTheme('aurum-sovereign')`);
    await sleep(260);
    {
      const beforeAurum = await readMascotDomActors();
      const tycoon = beforeAurum.actors.find((a) => a.id === 'aurum-tycoon');
      const drone = beforeAurum.actors.find((a) => a.id === 'aurum-drone');
      assert.ok(tycoon && drone, 'aurum-sovereign must mount both aurum-tycoon and aurum-drone');
      assert.equal(tycoon.cursor, 'grab');
      assert.equal(drone.cursor, 'grab');

      await performRealMouseDrag(drone.cx, drone.cy + 14, tycoon.cx, tycoon.cy - 12);
      const stackedAurum = await readMascotDomActors();
      const droneStacked = stackedAurum.actors.find((a) => a.id === 'aurum-drone');
      const tycoonStacked = stackedAurum.actors.find((a) => a.id === 'aurum-tycoon');
      const droneDbg = stackedAurum.debug?.actors?.find((a) => a.id === 'aurum-drone');
      console.log('[smoke] Aurum Sovereign real drag+stack result:', JSON.stringify({ droneStacked, tycoonStacked, droneDbg }));
      assert.equal(droneStacked?.stacked, '1', 'aurum-drone must get data-stacked="1"');
      assert.equal(droneStacked?.stackedOn, 'aurum-tycoon');
      assert.equal(droneDbg?.stackedOn, 'aurum-tycoon');
      assert.ok(droneStacked.top < tycoonStacked.top - 15, `aurum-drone must perch above aurum-tycoon (drone.top=${droneStacked.top}, tycoon.top=${tycoonStacked.top})`);
      assert.ok(Math.abs(droneStacked.cx - tycoonStacked.cx) <= 8, 'aurum-drone must align horizontally over aurum-tycoon');

      const aurumStackedShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
      fs.writeFileSync(SCREENSHOT_AURUM_STACKED, Buffer.from(aurumStackedShot.data, 'base64'));
      console.log(`[smoke] Saved aurum-sovereign stacked screenshot to ${SCREENSHOT_AURUM_STACKED}`);

      await performRealMouseDrag(droneStacked.cx, droneStacked.cy + 14, tycoonStacked.cx - 125, tycoonStacked.cy + 14);
      const unstackedAurum = await readMascotDomActors();
      const droneUnstacked = unstackedAurum.actors.find((a) => a.id === 'aurum-drone');
      const tycoonUnstacked = unstackedAurum.actors.find((a) => a.id === 'aurum-tycoon');
      const droneUnstackedDbg = unstackedAurum.debug?.actors?.find((a) => a.id === 'aurum-drone');
      assert.equal(droneUnstacked?.stacked, null, 'aurum-drone must clear data-stacked after dragging off');
      assert.equal(droneUnstackedDbg?.stackedOn, null);
      assert.ok(Math.abs(droneUnstacked.bottom - tycoonUnstacked.bottom) <= 6, 'unstacked aurum-drone must return to composer rail');
    }

    // (6) cyberpunk-2077 (4-actor L3 sprite-pack: v-mercenary, johnny-silverhand, judy-alvarez, adam-smasher): real drag & 4-actor piggyback stack + screenshot + unstack
    await monitorSession.evaluate(`window.__orcaPrism.applyTheme('cyberpunk-2077:night-city')`);
    await sleep(260);
    {
      const beforeCyber = await readMascotDomActors();
      const vMerc = beforeCyber.actors.find((a) => a.id === 'v-mercenary');
      const johnny = beforeCyber.actors.find((a) => a.id === 'johnny-silverhand');
      const judy = beforeCyber.actors.find((a) => a.id === 'judy-alvarez');
      const smasher = beforeCyber.actors.find((a) => a.id === 'adam-smasher');
      assert.ok(vMerc && johnny && judy && smasher, 'cyberpunk-2077 default night-city must mount all 4 L3 Night City companions');
      for (const a of [vMerc, johnny, judy, smasher]) {
        assert.equal(a.mode, 'sprite-pack');
        assert.equal(a.imgDraggable, 'false');
        assert.equal(a.cursor, 'grab');
      }

      await performRealMouseDrag(johnny.cx, johnny.cy + 14, vMerc.cx, vMerc.cy - 12);
      const afterPair1 = await readMascotDomActors();
      const johnnyOnV = afterPair1.actors.find((a) => a.id === 'johnny-silverhand');
      const vBase = afterPair1.actors.find((a) => a.id === 'v-mercenary');
      assert.equal(johnnyOnV?.stacked, '1');
      assert.equal(johnnyOnV?.stackedOn, 'v-mercenary');
      assert.ok(johnnyOnV.top < vBase.top - 15);

      await performRealMouseDrag(judy.cx, judy.cy + 14, johnnyOnV.cx, johnnyOnV.cy - 10);
      const after3 = await readMascotDomActors();
      const judyOnJohnny = after3.actors.find((a) => a.id === 'judy-alvarez');
      assert.equal(judyOnJohnny?.stackedOn, 'johnny-silverhand');

      await performRealMouseDrag(smasher.cx, smasher.cy + 14, judyOnJohnny.cx, judyOnJohnny.cy - 10);
      const stackedCyber = await readMascotDomActors();
      const vStacked = stackedCyber.actors.find((a) => a.id === 'v-mercenary');
      const johnnyStacked = stackedCyber.actors.find((a) => a.id === 'johnny-silverhand');
      const judyStacked = stackedCyber.actors.find((a) => a.id === 'judy-alvarez');
      const smasherStacked = stackedCyber.actors.find((a) => a.id === 'adam-smasher');
      console.log('[smoke] Cyberpunk 2077 4-actor stack result:', JSON.stringify({ vStacked, johnnyStacked, judyStacked, smasherStacked }));
      assert.equal(johnnyStacked?.stackedOn, 'v-mercenary');
      assert.equal(judyStacked?.stackedOn, 'johnny-silverhand');
      assert.equal(smasherStacked?.stackedOn, 'judy-alvarez');
      assert.ok(smasherStacked.top < judyStacked.top && judyStacked.top < johnnyStacked.top && johnnyStacked.top < vStacked.top);

      const cyberStackedShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
      fs.writeFileSync(SCREENSHOT_CYBERPUNK_STACKED, Buffer.from(cyberStackedShot.data, 'base64'));
      console.log(`[smoke] Saved cyberpunk-2077 stacked screenshot to ${SCREENSHOT_CYBERPUNK_STACKED}`);

      await performRealMouseDrag(smasherStacked.cx, smasherStacked.cy + 14, vStacked.cx + 260, vStacked.cy + 14);
      await performRealMouseDrag(judyStacked.cx, judyStacked.cy + 14, vStacked.cx + 185, vStacked.cy + 14);
      await performRealMouseDrag(johnnyStacked.cx, johnnyStacked.cy + 14, vStacked.cx + 95, vStacked.cy + 14);
      const unstackedCyber = await readMascotDomActors();
      for (const id of ['johnny-silverhand', 'judy-alvarez', 'adam-smasher']) {
        const a = unstackedCyber.actors.find((x) => x.id === id);
        const dbg = unstackedCyber.debug?.actors?.find((x) => x.id === id);
        assert.equal(a?.stacked, null, `${id} must clear data-stacked after dragging off`);
        assert.equal(dbg?.stackedOn, null);
      }
    }

    // (7) bloodborne (4-actor L3 sprite-pack: plain-doll, great-one, dream-messenger, yharnam-hunter): real drag & 4-actor piggyback stack + screenshot + unstack
    await monitorSession.evaluate(`window.__orcaPrism.applyTheme('bloodborne')`);
    await sleep(260);
    {
      const beforeBb = await readMascotDomActors();
      const doll = beforeBb.actors.find((a) => a.id === 'plain-doll');
      const greatOne = beforeBb.actors.find((a) => a.id === 'great-one');
      const hunter = beforeBb.actors.find((a) => a.id === 'yharnam-hunter');
      const messenger = beforeBb.actors.find((a) => a.id === 'dream-messenger');
      assert.ok(doll && greatOne && hunter && messenger, 'bloodborne must mount all 4 L3 companions');
      for (const a of [doll, greatOne, messenger, hunter]) {
        assert.equal(a.mode, 'sprite-pack');
        assert.equal(a.imgDraggable, 'false');
        assert.equal(a.cursor, 'grab');
      }

      // Stack dream-messenger on yharnam-hunter, great-one on dream-messenger, then plain-doll on great-one!
      await performRealMouseDrag(messenger.cx, messenger.cy + 14, hunter.cx, hunter.cy - 12);
      const afterPair1 = await readMascotDomActors();
      const msgOnHunter = afterPair1.actors.find((a) => a.id === 'dream-messenger');
      const hunterBase = afterPair1.actors.find((a) => a.id === 'yharnam-hunter');
      assert.equal(msgOnHunter?.stacked, '1', 'dream-messenger must get data-stacked="1"');
      assert.equal(msgOnHunter?.stackedOn, 'yharnam-hunter');
      assert.ok(msgOnHunter.top < hunterBase.top - 15, 'dream-messenger must perch above yharnam-hunter');

      await performRealMouseDrag(greatOne.cx, greatOne.cy + 14, msgOnHunter.cx, msgOnHunter.cy - 10);
      const after3 = await readMascotDomActors();
      const greatOneOnMsg = after3.actors.find((a) => a.id === 'great-one');
      assert.equal(greatOneOnMsg?.stackedOn, 'dream-messenger', 'great-one must stack on dream-messenger (3-tier tower)');

      await performRealMouseDrag(doll.cx, doll.cy + 14, greatOneOnMsg.cx, greatOneOnMsg.cy - 10);
      const stackedBb = await readMascotDomActors();
      const dollStacked = stackedBb.actors.find((a) => a.id === 'plain-doll');
      const greatOneStacked = stackedBb.actors.find((a) => a.id === 'great-one');
      const messengerStacked = stackedBb.actors.find((a) => a.id === 'dream-messenger');
      const hunterStacked = stackedBb.actors.find((a) => a.id === 'yharnam-hunter');
      console.log('[smoke] Bloodborne 4-actor stack result:', JSON.stringify({ dollStacked, greatOneStacked, messengerStacked, hunterStacked }));
      assert.equal(messengerStacked?.stackedOn, 'yharnam-hunter');
      assert.equal(greatOneStacked?.stackedOn, 'dream-messenger');
      assert.equal(dollStacked?.stackedOn, 'great-one', 'plain-doll must stack on great-one (4-tier tower)');
      assert.ok(dollStacked.top < greatOneStacked.top && greatOneStacked.top < messengerStacked.top && messengerStacked.top < hunterStacked.top);
      assert.ok(Math.abs(messengerStacked.cx - hunterStacked.cx) <= 8, 'tower actors must align horizontally');

      const bbStackedShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
      fs.writeFileSync(SCREENSHOT_BLOODBORNE_STACKED, Buffer.from(bbStackedShot.data, 'base64'));
      console.log(`[smoke] Saved bloodborne stacked screenshot to ${SCREENSHOT_BLOODBORNE_STACKED}`);

      await performRealMouseDrag(dollStacked.cx, dollStacked.cy + 14, hunterStacked.cx - 260, hunterStacked.cy + 14);
      await performRealMouseDrag(greatOneStacked.cx, greatOneStacked.cy + 14, hunterStacked.cx - 170, hunterStacked.cy + 14);
      await performRealMouseDrag(messengerStacked.cx, messengerStacked.cy + 14, hunterStacked.cx - 95, hunterStacked.cy + 14);
      const unstackedBb = await readMascotDomActors();
      for (const id of ['plain-doll', 'great-one', 'dream-messenger']) {
        const a = unstackedBb.actors.find((x) => x.id === id);
        const dbg = unstackedBb.debug?.actors?.find((x) => x.id === id);
        assert.equal(a?.stacked, null, `${id} must clear data-stacked after dragging off`);
        assert.equal(dbg?.stackedOn, null);
      }
    }

    // (8) warhammer-chaos (4-actor L3 sprite-pack: khorne-bloodletter, nurgle-nurgling, tzeentch-horror, slaanesh-daemonette): real drag & 4-actor piggyback stack + screenshot + unstack
    await monitorSession.evaluate(`window.__orcaPrism.applyTheme('warhammer-chaos')`);
    await sleep(260);
    {
      const beforeWh = await readMascotDomActors();
      const blood = beforeWh.actors.find((a) => a.id === 'khorne-bloodletter');
      const nurgle = beforeWh.actors.find((a) => a.id === 'nurgle-nurgling');
      const horror = beforeWh.actors.find((a) => a.id === 'tzeentch-horror');
      const daemon = beforeWh.actors.find((a) => a.id === 'slaanesh-daemonette');
      assert.ok(blood && nurgle && horror && daemon, 'warhammer-chaos must mount all 4 Chaos Daemons L3 mascots');
      for (const a of [blood, nurgle, horror, daemon]) {
        assert.equal(a.mode, 'sprite-pack');
        assert.equal(a.imgDraggable, 'false');
        assert.equal(a.cursor, 'grab');
      }

      // Stack nurgle on blood -> horror on nurgle -> daemon on horror
      await performRealMouseDrag(nurgle.cx, nurgle.cy + 14, blood.cx, blood.cy - 12);
      const afterPair1 = await readMascotDomActors();
      const nurgleOnBlood = afterPair1.actors.find((a) => a.id === 'nurgle-nurgling');
      const bloodBase = afterPair1.actors.find((a) => a.id === 'khorne-bloodletter');
      assert.equal(nurgleOnBlood?.stacked, '1');
      assert.equal(nurgleOnBlood?.stackedOn, 'khorne-bloodletter');
      assert.ok(nurgleOnBlood.top < bloodBase.top - 12);

      await performRealMouseDrag(horror.cx, horror.cy + 14, nurgleOnBlood.cx, nurgleOnBlood.cy - 10);
      const after3 = await readMascotDomActors();
      const horrorOnNurgle = after3.actors.find((a) => a.id === 'tzeentch-horror');
      assert.equal(horrorOnNurgle?.stackedOn, 'nurgle-nurgling');

      await performRealMouseDrag(daemon.cx, daemon.cy + 14, horrorOnNurgle.cx, horrorOnNurgle.cy - 10);
      const stackedWh = await readMascotDomActors();
      const bloodS = stackedWh.actors.find((a) => a.id === 'khorne-bloodletter');
      const nurgleS = stackedWh.actors.find((a) => a.id === 'nurgle-nurgling');
      const horrorS = stackedWh.actors.find((a) => a.id === 'tzeentch-horror');
      const daemonS = stackedWh.actors.find((a) => a.id === 'slaanesh-daemonette');
      console.log('[smoke] Warhammer Chaos 4-actor stack result:', JSON.stringify({ bloodS, nurgleS, horrorS, daemonS }));
      assert.equal(nurgleS?.stackedOn, 'khorne-bloodletter');
      assert.equal(horrorS?.stackedOn, 'nurgle-nurgling');
      assert.equal(daemonS?.stackedOn, 'tzeentch-horror');
      assert.ok(daemonS.top < horrorS.top && horrorS.top < nurgleS.top && nurgleS.top < bloodS.top);

      const whStackedShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
      fs.writeFileSync(SCREENSHOT_WARHAMMER_CHAOS_STACKED, Buffer.from(whStackedShot.data, 'base64'));
      console.log(`[smoke] Saved warhammer-chaos stacked screenshot to ${SCREENSHOT_WARHAMMER_CHAOS_STACKED}`);

      await performRealMouseDrag(daemonS.cx, daemonS.cy + 14, bloodS.cx + 260, bloodS.cy + 14);
      await performRealMouseDrag(horrorS.cx, horrorS.cy + 14, bloodS.cx + 170, bloodS.cy + 14);
      await performRealMouseDrag(nurgleS.cx, nurgleS.cy + 14, bloodS.cx + 95, bloodS.cy + 14);
      const unstackedWh = await readMascotDomActors();
      for (const id of ['nurgle-nurgling', 'tzeentch-horror', 'slaanesh-daemonette']) {
        const a = unstackedWh.actors.find((x) => x.id === id);
        assert.equal(a?.stacked, null, `${id} must clear data-stacked after dragging off`);
      }
    }

    // 7b. Item 138: Theme-Signature Button Hover & Selected/Active Optical FX across all 9 themes
    const fxThemesSpec = [
      { id: 'obsidian', fx: 'prism-refraction', selectedAnim: 'orca-fx-prism-breathe' },
      { id: 'vampire', fx: 'blood-moon', selectedAnim: 'orca-fx-blood-heartbeat' },
      { id: 'ember', fx: 'forge-ember', selectedAnim: 'orca-fx-ember-smolder' },
      { id: 'sakura-noir', fx: 'sakura-shimmer', selectedAnim: 'orca-fx-sakura-glow' },
      { id: 'cyber-jade', fx: 'cyber-scan', selectedAnim: 'orca-fx-jade-sonar' },
      { id: 'aurum-sovereign', fx: 'aurum-gild', selectedAnim: 'orca-fx-aurum-vault' },
      { id: 'cyberpunk-2077', fx: 'cyber-glitch', selectedAnim: 'orca-fx-cyber-glitch-lock' },
      { id: 'bloodborne', fx: 'paleblood-hunt', selectedAnim: 'orca-fx-paleblood-oath' },
      { id: 'warhammer-chaos', fx: 'chaos-warp-forge', selectedAnim: 'orca-fx-chaos-warp-oath' },
    ];
    const fxSnapshots = [];

    for (const spec of fxThemesSpec) {
      await monitorSession.evaluate(`window.__orcaPrism.applyTheme(${JSON.stringify(spec.id)})`);
      await new Promise((r) => setTimeout(r, 120));

      const preHover = await monitorSession.evaluate(`(() => {
        const html = document.documentElement;
        const railHover = document.querySelector('button[data-app-rail-item="git"]');
        const tabHover = document.querySelector('[data-testid="sortable-tab"][data-active="false"]');
        const sendBtn = document.getElementById('send-btn');
        const railRect = railHover?.getBoundingClientRect();
        const tabRect = tabHover?.getBoundingClientRect();
        const sendRect = sendBtn?.getBoundingClientRect();
        return {
          fxAttr: html.getAttribute('data-orca-prism-fx'),
          stateFx: window.__orcaPrism?.state?.interactionFx || null,
          buttonFxActive: Boolean(window.__orcaPrism?.state?.buttonFxActive),
          railRect: railRect ? { x: Math.round(railRect.left + railRect.width * 0.6), y: Math.round(railRect.top + railRect.height * 0.4), w: railRect.width, h: railRect.height } : null,
          tabRect: tabRect ? { x: Math.round(tabRect.left + tabRect.width * 0.72), y: Math.round(tabRect.top + tabRect.height * 0.45), w: tabRect.width, h: tabRect.height } : null,
          sendRect: sendRect ? { x: Math.round(sendRect.left + sendRect.width * 0.5), y: Math.round(sendRect.top + sendRect.height * 0.5), w: sendRect.width, h: sendRect.height } : null,
        };
      })()`);

      assert.equal(preHover.fxAttr, spec.fx, `html[data-orca-prism-fx] must switch to ${spec.fx}`);
      assert.equal(preHover.stateFx, spec.fx);
      assert.equal(preHover.buttonFxActive, true);
      assert.ok(preHover.railRect && preHover.tabRect && preHover.sendRect);

      // Hover excluded controls first: must NOT receive data-orca-fx-hover
      const excludedCoords = await monitorSession.evaluate(`(() => {
        const h1 = document.querySelector('[data-app-rail-hide-handle]')?.getBoundingClientRect();
        const h2 = document.querySelector('[data-sidebar-section-fold]')?.getBoundingClientRect();
        return [
          h1 ? { sel: '[data-app-rail-hide-handle]', x: Math.round(h1.left + h1.width / 2), y: Math.round(h1.top + h1.height / 2) } : null,
          h2 ? { sel: '[data-sidebar-section-fold]', x: Math.round(h2.left + h2.width / 2), y: Math.round(h2.top + h2.height / 2) } : null,
        ].filter(Boolean);
      })()`);
      for (const exc of excludedCoords) {
        await monitorSession.send('Input.dispatchMouseEvent', {
          type: 'mouseMoved',
          x: exc.x,
          y: exc.y,
          button: 'none',
        }, 3000);
        await new Promise((r) => setTimeout(r, 60));
        const hasAttr = await monitorSession.evaluate(`document.querySelector(${JSON.stringify(exc.sel)})?.getAttribute('data-orca-fx-hover')`);
        assert.equal(hasAttr, null, `excluded utility ${exc.sel} must never receive data-orca-fx-hover`);
      }

      // Hover #ctx-btn via real CDP mouseMoved and verify its native "31%" ::after badge stays 100% intact!
      const ctxPos = await monitorSession.evaluate(`(() => {
        const r = document.getElementById('ctx-btn')?.getBoundingClientRect();
        return r ? { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) } : null;
      })()`);
      assert.ok(ctxPos);
      await monitorSession.send('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        x: ctxPos.x,
        y: ctxPos.y,
        button: 'none',
      }, 3000);
      await new Promise((r) => setTimeout(r, 60));
      const ctxAfterContent = await monitorSession.evaluate(`getComputedStyle(document.getElementById('ctx-btn'), '::after').content`);
      assert.ok(ctxAfterContent.includes('31%'), `ctxBtn ::after "31%" must stay intact on hover under ${spec.id}, got ${ctxAfterContent}`);

      // Hover top [data-testid="sortable-tab"][data-active="false"] via real CDP mouseMoved
      await monitorSession.send('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        x: preHover.tabRect.x,
        y: preHover.tabRect.y,
        button: 'none',
      }, 3000);
      await new Promise((r) => setTimeout(r, 90));

      const fxProbe = await monitorSession.evaluate(`(() => {
        const tabHover = document.querySelector('[data-testid="sortable-tab"][data-active="false"]');
        const tabSelected = document.querySelector('[data-testid="sortable-tab"][data-active="true"]');
        const railSelected = document.querySelector('button[data-app-rail-item="chat"]');
        const botSelected = document.querySelector('[data-bot-sidebar-chat="1"]');
        const wtSelected = document.querySelector('[data-worktree-card-surface][data-worktree-card-active="true"]');
        const tabHoverRect = tabHover.getBoundingClientRect();
        const csHover = getComputedStyle(tabHover);
        const csSelected = getComputedStyle(tabSelected);
        const csRailSel = getComputedStyle(railSelected);
        const csBotSel = getComputedStyle(botSelected);
        const csWtSel = getComputedStyle(wtSelected);
        return {
          themeId: document.documentElement.getAttribute('data-orca-prism-theme'),
          fxMode: document.documentElement.getAttribute('data-orca-prism-fx'),
          hoverAttr: tabHover.getAttribute('data-orca-fx-hover'),
          mx: tabHover.style.getPropertyValue('--orca-mx'),
          my: tabHover.style.getPropertyValue('--orca-my'),
          widthAfter: tabHoverRect.width,
          heightAfter: tabHoverRect.height,
          hoverBg: csHover.backgroundImage,
          hoverShadow: csHover.boxShadow,
          selectedBg: csSelected.backgroundImage,
          selectedShadow: csSelected.boxShadow,
          selectedAnim: csSelected.animationName,
          railSelectedAnim: csRailSel.animationName,
          botSelectedAnim: csBotSel.animationName,
          wtSelectedAnim: csWtSel.animationName,
        };
      })()`);

      console.log(`[smoke] FX Probe (${spec.id} / ${spec.fx}):`, JSON.stringify({
        hoverAttr: fxProbe.hoverAttr,
        mx: fxProbe.mx,
        my: fxProbe.my,
        selectedAnim: fxProbe.selectedAnim,
        railSelectedAnim: fxProbe.railSelectedAnim,
      }));
      assert.equal(fxProbe.hoverAttr, '1', `hovered tab must have data-orca-fx-hover="1" under ${spec.id}`);
      assert.match(fxProbe.mx, /%$/);
      assert.match(fxProbe.my, /%$/);
      assert.ok(
        Math.abs(fxProbe.widthAfter - preHover.tabRect.w) < 0.5 &&
          Math.abs(fxProbe.heightAfter - preHover.tabRect.h) < 0.5,
        `Zero layout shift failed under ${spec.id}: before=${preHover.tabRect.w}x${preHover.tabRect.h}, after=${fxProbe.widthAfter}x${fxProbe.heightAfter}`
      );
      assert.ok(fxProbe.hoverBg.includes('radial-gradient'), `hovered backgroundImage must render radial-gradient spotlight under ${spec.id}`);
      assert.equal(fxProbe.selectedAnim, spec.selectedAnim, `${spec.id} selected tab must use ${spec.selectedAnim}`);
      assert.equal(fxProbe.railSelectedAnim, spec.selectedAnim, `${spec.id} selected rail must use ${spec.selectedAnim}`);
      assert.equal(fxProbe.botSelectedAnim, spec.selectedAnim, `${spec.id} selected bot chat must use ${spec.selectedAnim}`);
      assert.equal(fxProbe.wtSelectedAnim, spec.selectedAnim, `${spec.id} selected worktree card must use ${spec.selectedAnim}`);

      if (spec.id === 'ember') {
        assert.ok(
          fxProbe.hoverShadow.includes('255, 84, 28') || fxProbe.hoverBg.includes('255, 84, 28'),
          `forge-ember hover FX must use blazing orange-red optics, got shadow=${fxProbe.hoverShadow}`
        );
      } else if (spec.id === 'cyberpunk-2077') {
        assert.ok(
          fxProbe.hoverShadow.includes('0, 240, 255') || fxProbe.hoverBg.includes('252, 238, 10'),
          `cyber-glitch hover FX must use high-voltage cyan/yellow optics, got shadow=${fxProbe.hoverShadow}`
        );
      }

      fxSnapshots.push(fxProbe);

      // Capture dedicated FX showcase screenshots for Vampire & Cyber-Jade (while hovering non-active tab/worktree)
      if (spec.id === 'vampire') {
        const fxVampShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
        fs.writeFileSync(SCREENSHOT_FX_VAMPIRE, Buffer.from(fxVampShot.data, 'base64'));
        console.log(`[smoke] Saved FX showcase screenshot to ${SCREENSHOT_FX_VAMPIRE}`);
      } else if (spec.id === 'cyber-jade') {
        const fxJadeShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
        fs.writeFileSync(SCREENSHOT_FX_CYBER_JADE, Buffer.from(fxJadeShot.data, 'base64'));
        console.log(`[smoke] Saved FX showcase screenshot to ${SCREENSHOT_FX_CYBER_JADE}`);
      } else if (spec.id === 'aurum-sovereign') {
        const fxAurumShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
        fs.writeFileSync(SCREENSHOT_FX_AURUM, Buffer.from(fxAurumShot.data, 'base64'));
        console.log(`[smoke] Saved FX showcase screenshot to ${SCREENSHOT_FX_AURUM}`);
      } else if (spec.id === 'cyberpunk-2077') {
        const fxCyberShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
        fs.writeFileSync(SCREENSHOT_FX_CYBERPUNK, Buffer.from(fxCyberShot.data, 'base64'));
        console.log(`[smoke] Saved FX showcase screenshot to ${SCREENSHOT_FX_CYBERPUNK}`);
      } else if (spec.id === 'bloodborne') {
        assert.ok(
          fxProbe.hoverShadow.includes('196, 164, 112') || fxProbe.hoverBg.includes('200, 211, 230'),
          `paleblood-hunt hover FX must use tarnished brass & Paleblood silver optics, got shadow=${fxProbe.hoverShadow}`
        );
        const fxBbShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
        fs.writeFileSync(SCREENSHOT_FX_BLOODBORNE, Buffer.from(fxBbShot.data, 'base64'));
        console.log(`[smoke] Saved FX showcase screenshot to ${SCREENSHOT_FX_BLOODBORNE}`);
      } else if (spec.id === 'warhammer-chaos') {
        assert.ok(
          fxProbe.hoverShadow.includes('201, 150, 74') ||
            fxProbe.hoverShadow.includes('192, 38, 211') ||
            fxProbe.hoverShadow.includes('248, 216, 138') ||
            fxProbe.hoverShadow.includes('236, 72, 153') ||
            fxProbe.hoverBg.includes('201, 150, 74'),
          `chaos-warp-forge hover FX must use Chaos brass & Four-Gods warp optics, got shadow=${fxProbe.hoverShadow}`
        );
        const fxWhShot = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
        fs.writeFileSync(SCREENSHOT_FX_WARHAMMER_CHAOS, Buffer.from(fxWhShot.data, 'base64'));
        console.log(`[smoke] Saved FX showcase screenshot to ${SCREENSHOT_FX_WARHAMMER_CHAOS}`);
      }
    }

    // Verify switching away from bloodborne tears down Yharnam Gothic Altar & restores generic composer prism rim
    await monitorSession.evaluate(`window.__orcaPrism.applyTheme('obsidian')`);
    await sleep(120);
    const afterSwitchAwayFromBb = await monitorSession.evaluate(`(() => {
      const htmlCs = getComputedStyle(document.documentElement);
      return {
        altarEl: Boolean(document.getElementById('orca-prism-composer-altar')),
        bloodChatCanvasEl: Boolean(document.getElementById('orca-prism-blood-chat-canvas')),
        bloodCanvasEl: Boolean(document.getElementById('orca-prism-blood-click-canvas')),
        liveChatAttr: document.documentElement.getAttribute('data-orca-bb-live-chat-tentacles'),
        subTextAttr: document.documentElement.getAttribute('data-orca-sub-text'),
        subTextAccent: htmlCs.getPropertyValue('--orca-sub-text-accent').trim(),
        subCaret: htmlCs.getPropertyValue('--orca-sub-caret').trim(),
        hasBloodGlobal: typeof window.__orcaBloodClickFx !== 'undefined',
        hasBloodChatGlobal: typeof window.__orcaBloodChatTentacles !== 'undefined',
        hasAltarGlobal: typeof window.__orcaComposerAltar !== 'undefined',
        bloodClickFx: window.__orcaPrismRuntime?.getState?.()?.bloodClickFx ?? null,
        bloodChatTentacles: window.__orcaPrismRuntime?.getState?.()?.bloodChatTentacles ?? null,
        composerAltar: window.__orcaPrism?.state?.composerAltar ?? null,
        composerPrismAttr: document.querySelector('.native-chat-composer-card')?.getAttribute('data-ag-cs-prism-box') || null,
        bbBubbleTl: htmlCs.getPropertyValue('--orca-bb-bubble-orn-tl').trim(),
        bbBubbleBr: htmlCs.getPropertyValue('--orca-bb-bubble-orn-br').trim(),
        bbCardTl: htmlCs.getPropertyValue('--orca-bb-card-orn-tl').trim(),
        bbCardBr: htmlCs.getPropertyValue('--orca-bb-card-orn-br').trim(),
      };
    })()`);
    assert.equal(afterSwitchAwayFromBb.altarEl, false, 'switching away from bloodborne must tear down #orca-prism-composer-altar');
    assert.equal(afterSwitchAwayFromBb.bloodChatCanvasEl, false, 'switching away from bloodborne must tear down #orca-prism-blood-chat-canvas');
    assert.equal(afterSwitchAwayFromBb.bloodCanvasEl, false, 'switching away from bloodborne must tear down #orca-prism-blood-click-canvas');
    assert.equal(afterSwitchAwayFromBb.liveChatAttr, null, 'switching away from bloodborne must clear data-orca-bb-live-chat-tentacles');
    assert.equal(afterSwitchAwayFromBb.subTextAttr, null, 'switching to obsidian must clear data-orca-sub-text');
    assert.equal(afterSwitchAwayFromBb.subTextAccent, '', 'switching to obsidian must clear --orca-sub-text-accent');
    assert.equal(afterSwitchAwayFromBb.subCaret, '', 'switching to obsidian must clear --orca-sub-caret');
    assert.equal(afterSwitchAwayFromBb.hasBloodGlobal, false, 'switching away from bloodborne must delete window.__orcaBloodClickFx');
    assert.equal(afterSwitchAwayFromBb.hasBloodChatGlobal, false, 'switching away from bloodborne must delete window.__orcaBloodChatTentacles');
    assert.equal(afterSwitchAwayFromBb.hasAltarGlobal, false, 'switching away from bloodborne must delete window.__orcaComposerAltar');
    assert.equal(afterSwitchAwayFromBb.bloodClickFx, null, 'switching away from bloodborne must clear bloodClickFx telemetry');
    assert.equal(afterSwitchAwayFromBb.bloodChatTentacles, null, 'switching away from bloodborne must clear bloodChatTentacles telemetry');
    assert.equal(afterSwitchAwayFromBb.composerAltar, null, 'switching away from bloodborne must clear composerAltar telemetry');
    assert.equal(afterSwitchAwayFromBb.composerPrismAttr, '1', 'switching back to obsidian must restore composer prism rim');
    assert.equal(afterSwitchAwayFromBb.bbBubbleTl, '', 'switching away from bloodborne must clear --orca-bb-bubble-orn-tl');
    assert.equal(afterSwitchAwayFromBb.bbBubbleBr, '', 'switching away from bloodborne must clear --orca-bb-bubble-orn-br');
    assert.equal(afterSwitchAwayFromBb.bbCardTl, '', 'switching away from bloodborne must clear --orca-bb-card-orn-tl');
    assert.equal(afterSwitchAwayFromBb.bbCardBr, '', 'switching away from bloodborne must clear --orca-bb-card-orn-br');

    // Verify all 9 themes produce genuinely distinct computed shadows, backgrounds, and animations
    assert.equal(new Set(fxSnapshots.map((s) => s.hoverShadow)).size, 9, 'all 9 themes must have distinct hover boxShadow');
    assert.equal(new Set(fxSnapshots.map((s) => s.selectedShadow)).size, 9, 'all 9 themes must have distinct selected boxShadow');
    assert.equal(new Set(fxSnapshots.map((s) => s.selectedAnim)).size, 9, 'all 9 themes must have distinct selected animationName');

    // Verify usage pace ::after badges remain 100% intact and aria-expanded="true" alone does not glow
    const paceAndExpandedCheck = await monitorSession.evaluate(`(() => {
      document.getElementById('usage-trigger-btn')?.click();
      const paceEls = Array.from(document.querySelectorAll('[data-orca-prism-pace]')).map((el) => ({
        pace: el.getAttribute('data-orca-prism-pace'),
        label: el.getAttribute('data-orca-prism-pace-label'),
        afterContent: getComputedStyle(el, '::after').content,
      }));
      const modelBtn = document.getElementById('model-btn');
      modelBtn?.setAttribute('aria-expanded', 'true');
      const modelAnim = modelBtn ? getComputedStyle(modelBtn).animationName : null;
      modelBtn?.setAttribute('aria-expanded', 'false');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      return { paceEls, modelAnim };
    })()`);
    assert.ok(paceAndExpandedCheck.paceEls.some((p) => p.afterContent && p.afterContent !== 'none' && p.afterContent !== '""'), 'usage pace ::after badges must remain intact');
    assert.equal(paceAndExpandedCheck.modelAnim, 'none', 'aria-expanded="true" alone must not trigger active keyframe glow');

    // Verify performance mode disables looping keyframes while keeping static hover & selected highlights
    await monitorSession.evaluate(`(() => {
      document.documentElement.setAttribute('data-ag-cs-perf-mode', 'performance');
    })()`);
    await new Promise((r) => setTimeout(r, 60));
    const perfCheck = await monitorSession.evaluate(`(() => {
      const tabSel = document.querySelector('[data-testid="sortable-tab"][data-active="true"]');
      const cs = getComputedStyle(tabSel);
      return {
        animName: cs.animationName,
        boxShadow: cs.boxShadow,
        bgImage: cs.backgroundImage,
      };
    })()`);
    assert.equal(perfCheck.animName, 'none', 'performance mode must disable looping keyframes');
    assert.notEqual(perfCheck.boxShadow, 'none', 'performance mode must keep static selected boxShadow');
    assert.notEqual(perfCheck.bgImage, 'none', 'performance mode must keep static selected backgroundImage');
    await monitorSession.evaluate(`(() => {
      document.documentElement.setAttribute('data-ag-cs-perf-mode', 'balanced');
    })()`);

    // 7b. Verify + New Tab Menu & Agent Launch Submenu (Item 168) across Obsidian, Cyberpunk 2077 & Bloodborne + 2x Close-Ups
    await monitorSession.evaluate(`(() => {
      window.__orcaPrism.applyTheme('obsidian');
      window.__setAgentPickerOpen(true);
    })()`);
    await sleep(320);

    const agentSubObsidian = await monitorSession.evaluate(`(() => {
      const menu = document.getElementById('tab-create-menu');
      const sub = document.getElementById('agent-launch-submenu');
      const row = document.getElementById('agent-effort-row');
      const sl = document.getElementById('agent-effort-slider');
      const overlay = sl?.querySelector('.orca-ces-overlay');
      const valEl = row?.querySelector('.ces-ag-effort-value');
      return {
        menuHasModelAttr: menu?.hasAttribute('data-orca-prism-model-popover'),
        subModelAttr: sub?.getAttribute('data-orca-prism-model-popover'),
        rowEnhanced: row?.getAttribute('data-orca-prism-effort-enhanced'),
        slEnhanced: sl?.hasAttribute('data-orca-prism-effort-enhanced'),
        subNotShell: !sub?.hasAttribute('data-orca-prism-effort-shell'),
        subNotWrap: !sub?.hasAttribute('data-orca-prism-effort-wrap'),
        overlayPointerEvents: overlay ? getComputedStyle(overlay).pointerEvents : '',
        theme: overlay?.getAttribute('data-theme'),
        starCount: sl?.querySelectorAll('.ces-star').length || 0,
        valText: valEl?.textContent || '',
        slRect: sl ? { w: Math.round(sl.getBoundingClientRect().width), h: Math.round(sl.getBoundingClientRect().height) } : null,
      };
    })()`);
    console.log('[smoke] Agent Launch Submenu (Obsidian):', JSON.stringify(agentSubObsidian));
    assert.equal(agentSubObsidian.menuHasModelAttr, false, 'outer + New Tab Menu must not get model-popover attr');
    assert.equal(agentSubObsidian.subModelAttr, '1', 'Agent Launch Submenu must be enhanced');
    assert.equal(agentSubObsidian.rowEnhanced, '1', 'submenu effortRow must be enhanced');
    assert.equal(agentSubObsidian.slEnhanced, false, 'slider itself must not become effortRow');
    assert.equal(agentSubObsidian.subNotShell, true);
    assert.equal(agentSubObsidian.subNotWrap, true);
    assert.equal(agentSubObsidian.overlayPointerEvents, 'none', 'Radix safety: .orca-ces-overlay must keep pointer-events: none');
    assert.equal(agentSubObsidian.theme, 'codex', 'Gemini 4 Hydrogen must render starry codex mode');
    assert.equal(agentSubObsidian.starCount, 22);
    assert.equal(agentSubObsidian.valText, 'High');
    assert.ok(agentSubObsidian.slRect && agentSubObsidian.slRect.w >= 300 && agentSubObsidian.slRect.h >= 28, `Unexpected submenu slider rect: ${JSON.stringify(agentSubObsidian.slRect)}`);

    // Verify ArrowRight -> XHigh, ArrowLeft -> High, and Claude Opus 5.5 -> Claude mode inside submenu
    await monitorSession.evaluate(`(() => {
      const sl = document.getElementById('agent-effort-slider');
      sl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    })()`);
    await sleep(160);
    const agentAfterKey = await monitorSession.evaluate(`({
      valText: document.querySelector('#agent-effort-row .ces-ag-effort-value')?.textContent || '',
      isMax: document.getElementById('agent-effort-row')?.getAttribute('data-ces-max'),
    })`);
    assert.equal(agentAfterKey.valText, 'XHigh');
    assert.equal(agentAfterKey.isMax, 'true');

    await monitorSession.evaluate(`(() => {
      const sl = document.getElementById('agent-effort-slider');
      sl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
      document.querySelector('#agent-launch-submenu .ap-model-item[data-model-name="Claude Opus 5.5"]')?.click();
    })()`);
    await sleep(200);
    const agentClaude = await monitorSession.evaluate(`({
      theme: document.querySelector('#agent-effort-slider .orca-ces-overlay')?.getAttribute('data-theme'),
      valText: document.querySelector('#agent-effort-row .ces-ag-effort-value')?.textContent || '',
    })`);
    assert.equal(agentClaude.theme, 'claude', 'clicking Claude Opus 5.5 inside submenu must switch effort slider to claude mode');
    assert.equal(agentClaude.valText, 'High');

    // Restore Gemini 4 Hydrogen (High) for themed Cyberpunk & Bloodborne visual captures
    await monitorSession.evaluate(`(() => {
      document.querySelector('#agent-launch-submenu .ap-model-item[data-model-name="Gemini 4 Hydrogen"]')?.click();
    })()`);
    await sleep(180);

    const agentPickerThemes = [
      { id: 'cyberpunk-2077', shotPath: SCREENSHOT_AGENT_PICKER_CYBERPUNK, expectedCheckRgb: 'rgb(252, 238, 10)', expectedChatFg: 'rgb(8, 7, 15)' },
      { id: 'bloodborne', shotPath: SCREENSHOT_AGENT_PICKER_BLOODBORNE, expectedCheckRgb: 'rgb(196, 164, 112)', expectedChatFg: 'rgb(255, 249, 240)' },
    ];

    for (const pt of agentPickerThemes) {
      await monitorSession.evaluate(`window.__orcaPrism.applyTheme(${JSON.stringify(pt.id)})`);
      await sleep(320);

      const probe = await monitorSession.evaluate(`(() => {
        const menu = document.getElementById('tab-create-menu');
        const sub = document.getElementById('agent-launch-submenu');
        const selRow = sub?.querySelector('.ap-model-item[aria-selected="true"]');
        const chk = selRow?.querySelector('.ap-check-svg');
        const searchWrap = sub?.querySelector('.ap-search-wrap');
        const promptBox = document.getElementById('agent-prompt-box');
        const termBtn = document.getElementById('agent-launch-terminal-btn');
        const chatBtn = document.getElementById('agent-launch-chat-btn');
        const valEl = document.querySelector('#agent-effort-row .ces-ag-effort-value');
        const mr = menu?.getBoundingClientRect();
        const sr = sub?.getBoundingClientRect();
        return {
          themeId: document.documentElement.getAttribute('data-orca-prism-theme'),
          menuShadow: menu ? getComputedStyle(menu).boxShadow : '',
          menuBackdrop: menu ? getComputedStyle(menu).backdropFilter : '',
          subShadow: sub ? getComputedStyle(sub).boxShadow : '',
          subBgImage: sub ? getComputedStyle(sub).backgroundImage : '',
          selRowBg: selRow ? getComputedStyle(selRow).backgroundColor : '',
          selRowBorder: selRow ? getComputedStyle(selRow).borderColor : '',
          chkColor: chk ? getComputedStyle(chk).color : '',
          searchBg: searchWrap ? getComputedStyle(searchWrap).backgroundColor : '',
          searchInnerBorder: getComputedStyle(document.getElementById('agent-model-search')).borderTopWidth,
          promptBg: promptBox ? getComputedStyle(promptBox).backgroundColor : '',
          termColor: termBtn ? getComputedStyle(termBtn).color : '',
          chatBgImage: chatBtn ? getComputedStyle(chatBtn).backgroundImage : '',
          chatColor: chatBtn ? getComputedStyle(chatBtn).color : '',
          effortValColor: valEl ? getComputedStyle(valEl).color : '',
          clip: mr && sr ? {
            x: Math.max(0, Math.floor(Math.min(mr.left, sr.left) - 24)),
            y: Math.max(0, Math.floor(Math.min(mr.top, sr.top) - 28)),
            width: Math.ceil(Math.max(mr.right, sr.right) - Math.min(mr.left, sr.left) + 48),
            height: Math.ceil(Math.max(mr.bottom, sr.bottom) - Math.min(mr.top, sr.top) + 48),
          } : null,
        };
      })()`);
      console.log(`[smoke] Agent Picker (${pt.id}):`, JSON.stringify({
        chkColor: probe.chkColor,
        chatColor: probe.chatColor,
        effortValColor: probe.effortValColor,
        selRowBg: probe.selRowBg,
        menuBackdrop: probe.menuBackdrop,
      }));

      assert.equal(probe.themeId, pt.id);
      assert.ok(probe.menuBackdrop.includes('blur('), `${pt.id} menu must have frosted backdropFilter, got ${probe.menuBackdrop}`);
      assert.ok(probe.subBgImage.includes('radial-gradient'), `${pt.id} submenu must have themed gradient glass wash`);
      assert.equal(probe.chkColor, pt.expectedCheckRgb, `${pt.id} checkmark SVG must match theme color`);
      assert.equal(probe.searchInnerBorder, '0px', `${pt.id} inner search input must not render nested double border`);
      assert.equal(probe.chatColor, pt.expectedChatFg, `${pt.id} Launch Chat button text must have WCAG AA+ theme foreground`);
      assert.ok(probe.chatBgImage.includes('linear-gradient'), `${pt.id} Launch Chat button must have themed gradient`);

      if (pt.id === 'cyberpunk-2077') {
        const hasYellow = probe.subShadow.includes('252, 238, 10') || probe.subShadow.includes('0.988235 0.933333 0.039215');
        const hasCrimson = probe.subShadow.includes('255, 0, 60') || probe.subShadow.includes('1 0 0.235294');
        assert.ok(hasYellow && hasCrimson, `cyberpunk night-city submenu must render Cyber Yellow x Samurai Crimson border glow, got ${probe.subShadow}`);
      } else if (pt.id === 'bloodborne') {
        assert.ok(probe.subShadow.includes('196, 164, 112') || probe.subShadow.includes('230, 203, 160'), 'bloodborne submenu must render oxidized bronze rim bevel');
      }

      assert.ok(probe.clip && probe.clip.width > 500 && probe.clip.height > 400);
      const closeupShot = await monitorSession.send('Page.captureScreenshot', {
        format: 'png',
        clip: { ...probe.clip, scale: 2 },
      }, 8000);
      fs.writeFileSync(pt.shotPath, Buffer.from(closeupShot.data, 'base64'));
      console.log(`[smoke] Saved 2x Agent Picker close-up to ${pt.shotPath}`);
    }

    // Close + New Tab Menu & Submenu and verify clean effort slider unmount
    await monitorSession.evaluate(`window.__setAgentPickerOpen(false)`);
    await sleep(160);
    const afterClosePicker = await monitorSession.evaluate(`({
      enhancedCount: document.querySelectorAll('[data-orca-prism-effort-enhanced]').length,
      overlayCount: document.querySelectorAll('.orca-ces-overlay').length,
      modelPopAttrCount: document.querySelectorAll('[data-orca-prism-model-popover]').length,
    })`);
    assert.equal(afterClosePicker.enhancedCount, 0);
    assert.equal(afterClosePicker.overlayCount, 0);
    assert.equal(afterClosePicker.modelPopAttrCount, 0);

    // 7z. Item 203: Optimal Full-Height Reading + Scrollable Clearance + Smart Mascot Auto-Yield (13" MacBook 1280x760 & Desktop 1440x960)
    await monitorSession.evaluate(`(() => {
      const style = document.createElement('style');
      style.id = 'item199-orca-layout-style';
      style.textContent = \`
        html, body, #root { height: 100vh !important; max-height: 100vh !important; overflow: hidden !important; }
        .app-layout { grid-template-rows: minmax(0, 1fr) !important; flex: 1 1 0% !important; min-height: 0 !important; height: calc(100vh - 28px) !important; max-height: calc(100vh - 28px) !important; overflow: hidden !important; }
        [data-app-page-column], .app-shell-frame, [data-workspace-shell-content], [data-tab-group-body-id], .tab-group-canvas, [data-workspace-surface-id], [data-retained-pane-host], [data-pane-card], [data-terminal-workbench-container], [data-terminal-chat-pane], .pane, .native-chat-pane-shell { min-height: 0 !important; overflow: hidden !important; }
        .native-chat-pane-shell { display: flex !important; flex-direction: column !important; flex: 1 1 0% !important; height: 100% !important; min-height: 0 !important; }
        [data-native-chat-root] { display: flex !important; flex-direction: column !important; flex: 1 1 0% !important; height: 100% !important; min-height: 0 !important; padding: 0 !important; overflow: hidden !important; isolation: isolate !important; }
        .item199-chat-pane { position: relative; display: flex; flex: 1 1 0%; flex-direction: column; min-height: 0; overflow: hidden; --native-chat-worker-chip-room: 0px; --native-chat-worker-jump-lift: 12px; }
        .item199-scroll-wrap { position: relative; flex: 1 1 0%; min-height: 0; overflow: hidden; }
        [data-native-chat-scroll] { position: relative; height: 100%; overflow-x: hidden; overflow-y: auto; box-sizing: border-box; }
        .native-chat-transcript-inset { padding: 24px 36px calc(32px + var(--native-chat-worker-chip-room, 0px)); box-sizing: border-box; }
        [data-native-chat-transcript-column] { max-width: 736px; margin: 0 auto; display: flex; flex-direction: column; gap: 14px; }
        [data-native-chat-jump-latest] { position: absolute; left: 50%; bottom: 12px; transform: translateX(-50%); width: 32px; height: 32px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.18); background: rgba(24, 24, 34, 0.92); color: #e2e8f0; display: flex; align-items: center; justify-content: center; font-size: 14px; z-index: 25; box-shadow: 0 4px 14px rgba(0,0,0,0.65); }
        [data-native-chat-jump-latest][data-shown="false"] { display: none; }
        [data-native-chat-worker-dock] { position: relative; height: 0; flex-shrink: 0; z-index: 20; max-width: 768px; width: 100%; margin: 0 auto; }
        [data-worker-dock-float] { position: relative; height: 0; pointer-events: none; }
        .item199-pill-pos { position: absolute; left: 0; right: 0; bottom: 0; display: flex; justify-content: center; pointer-events: none; }
        [data-worker-dock-chip] { pointer-events: auto; position: relative; z-index: 30; display: inline-flex; align-items: center; gap: 10px; height: 28px; padding: 0 14px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.14); background: rgba(18, 19, 25, 0.94); color: #e2e8f0; font-size: 12px; box-shadow: 0 6px 20px rgba(0,0,0,0.65); }
        [data-native-chat-dock] { flex-shrink: 0; display: flex; flex-direction: column; }
        [data-native-chat-composer-tray-stack] { flex-shrink: 0; }
        [data-native-chat-composer-tray-stack][data-closed="1"] { display: none; }
        [data-native-chat-composer-tray-gutter].native-chat-composer-gutter { padding: 8px 16px 0; box-sizing: border-box; }
        [data-composer-tray-row] { display: flex; align-items: center; justify-content: space-between; height: 44px; padding: 0 16px; border-radius: 12px; border: 1px solid rgba(255,255,255,0.12); background: rgba(24, 24, 34, 0.92); color: #d8dee9; font-size: 13px; box-sizing: border-box; }
        [data-native-chat-composer-scope] { position: static !important; margin-top: 0 !important; padding-top: 0 !important; }
        [data-composer-field] .native-chat-composer-gutter { padding: 8px 16px 16px; box-sizing: border-box; }
        .item199-composer-inner { position: relative; width: 100%; max-width: 736px; margin: 0 auto; }
        #root-isolation-mirror { position: relative; z-index: 1; isolation: isolate; }
      \`;
      document.head.appendChild(style);

      const chatRoot = document.querySelector('[data-native-chat-root]');
      const composerCard = document.querySelector('.native-chat-composer-card');
      const shell = document.querySelector('.app-shell-frame') || document.querySelector('main');
      if (shell) {
        shell.style.position = 'relative';
        shell.style.zIndex = '1';
        shell.style.isolation = 'isolate';
      }
      chatRoot.setAttribute('data-native-chat-working', 'true');
      chatRoot.innerHTML = '';

      const pane = document.createElement('div');
      pane.className = 'item199-chat-pane bg-chat-pane';

      const scrollWrap = document.createElement('div');
      scrollWrap.className = 'item199-scroll-wrap';
      const scroller = document.createElement('div');
      scroller.setAttribute('data-native-chat-scroll', 'true');
      const inset = document.createElement('div');
      inset.className = 'native-chat-transcript-inset';
      const col = document.createElement('div');
      col.setAttribute('data-native-chat-transcript-column', 'true');

      for (let i = 1; i <= 6; i++) {
        const uWrap = document.createElement('div');
        uWrap.setAttribute('data-native-chat-message-author', 'user');
        const uBub = document.createElement('div');
        uBub.className = 'bg-chat-user-surface rounded-xl border px-3.5 py-2.5 text-sm';
        uBub.innerHTML = '<div class="native-chat-markdown"><p>第 ' + i + ' 轮检查：验证 13 寸 MacBook 满屏对话阅读、无巨型空白带与智能萌宠避让。</p></div>';
        uWrap.appendChild(uBub);
        col.appendChild(uWrap);

        const aWrap = document.createElement('div');
        aWrap.setAttribute('data-native-chat-message-author', 'agent');
        aWrap.className = 'assistant-reply';
        aWrap.innerHTML = '<div class="native-chat-markdown"><p>已完成第 ' + i + ' 轮布局与智能避让验证：回滚历史时消息填满视口，滚至底部时卡片与萌宠零遮挡（参考 <a href="#theme-docs">themed links</a>）。</p></div>';
        col.appendChild(aWrap);

        if (i === 4) {
          const histCard = document.createElement('div');
          histCard.id = 'item203-history-files-card';
          histCard.className = 'group/chat-card rounded-lg border border-chat-code-border p-2 text-xs text-chat-foreground-faint';
          histCard.innerHTML = \`
            <div class="chat-card-head"><span>4 个已更改的文件 <span style="color:#34d399">+152</span> <span style="color:#fb7185">-46</span></span><span>›</span></div>
            <div class="chat-card-row"><span>index.js</span><span>miniprogram/pages/hot/ +31 -3 · JS ›</span></div>
            <div class="chat-card-row"><span>index.wxml</span><span>miniprogram/pages/hot/ +57 -21 · WXML ›</span></div>
            <div class="chat-card-row"><span>index.wxss</span><span>miniprogram/pages/hot/ +40 -21 · WXSS ›</span></div>
            <div class="chat-card-row"><span>hot-plan-plaza.test.mjs</span><span>miniprogram/tests/ +24 -1 · MJS ›</span></div>
          \`;
          col.appendChild(histCard);
        }
      }

      const finalCard = document.createElement('div');
      finalCard.id = 'item199-final-changed-card';
      finalCard.className = 'group/chat-card rounded-lg border border-chat-code-border p-2 text-xs text-chat-foreground-faint';
      finalCard.innerHTML = \`
        <div class="chat-card-head"><span>3 个已更改的文件 <span style="color:#34d399">+93</span> <span style="color:#fb7185">-2</span></span><span>›</span></div>
        <div class="chat-card-row"><span>miniprogram-naming-and-compliance.md</span><span>docs/01-product/ +88 · MD ›</span></div>
        <div class="chat-card-row"><span>README.md</span><span>docs/ +3 -2 · MD ›</span></div>
        <div class="chat-card-row"><span>deployment-config-checklist.md</span><span>docs/03-tech/ +2 · MD ›</span></div>
      \`;
      col.appendChild(finalCard);

      inset.appendChild(col);
      scroller.appendChild(inset);
      scrollWrap.appendChild(scroller);

      const jumpBtn = document.createElement('button');
      jumpBtn.id = 'item203-jump-latest';
      jumpBtn.setAttribute('data-native-chat-jump-latest', '');
      jumpBtn.setAttribute('data-shown', 'false');
      jumpBtn.textContent = '↓';
      scrollWrap.appendChild(jumpBtn);

      pane.appendChild(scrollWrap);

      const workerSlot = document.createElement('div');
      workerSlot.setAttribute('data-native-chat-worker-chip-slot', '');
      workerSlot.style.display = 'contents';
      const workerDock = document.createElement('div');
      workerDock.setAttribute('data-native-chat-worker-dock', '');
      const bgTasks = document.createElement('div');
      bgTasks.setAttribute('data-native-chat-background-tasks', 'true');
      bgTasks.setAttribute('data-worker-dock-float', '');
      const pillPos = document.createElement('div');
      pillPos.className = 'item199-pill-pos';
      const pill = document.createElement('div');
      pill.id = 'item199-status-pill';
      pill.setAttribute('data-worker-dock-chip', '');
      pill.style.display = 'none';
      pill.innerHTML = '<span>×</span><span style="letter-spacing:2px;opacity:.55">••••••••••</span><span>正在完成...</span><span style="opacity:.7">0.07</span><span>◌</span>';
      pillPos.appendChild(pill);
      bgTasks.appendChild(pillPos);
      workerDock.appendChild(bgTasks);
      workerSlot.appendChild(workerDock);
      pane.appendChild(workerSlot);

      const dock = document.createElement('div');
      dock.setAttribute('data-native-chat-dock', 'true');

      // Exact live Orca tray stack (任务 5/5 >) with its own .native-chat-composer-gutter!
      const trayStack = document.createElement('div');
      trayStack.id = 'item203-tray-stack';
      trayStack.setAttribute('data-native-chat-composer-tray-stack', '');
      trayStack.setAttribute('data-closed', '1');
      const trayGutter = document.createElement('div');
      trayGutter.id = 'item203-tray-gutter';
      trayGutter.className = 'native-chat-composer-gutter pt-2';
      trayGutter.setAttribute('data-native-chat-composer-tray-gutter', '');
      const trayCol = document.createElement('div');
      trayCol.className = 'item199-composer-inner';
      trayCol.setAttribute('data-native-chat-composer-tray-column', '');
      const trayRow = document.createElement('div');
      trayRow.id = 'item203-tasks-bar';
      trayRow.setAttribute('data-composer-tray-row', '');
      trayRow.innerHTML = '<span>☰ &nbsp;任务</span><span style="opacity:0.75">5/5 &nbsp;›</span>';
      trayCol.appendChild(trayRow);
      trayGutter.appendChild(trayCol);
      trayStack.appendChild(trayGutter);
      dock.appendChild(trayStack);

      const scope = document.createElement('div');
      scope.setAttribute('data-native-chat-composer-scope', 'agent-session:item203');
      const field = document.createElement('div');
      field.setAttribute('data-composer-field', '');
      field.className = 'bg-chat-pane';
      const gutter = document.createElement('div');
      gutter.id = 'item203-composer-gutter';
      gutter.className = 'native-chat-composer-gutter pt-2 pb-4';
      const inner = document.createElement('div');
      inner.className = 'item199-composer-inner';
      inner.appendChild(composerCard);
      gutter.appendChild(inner);
      field.appendChild(gutter);
      scope.appendChild(field);
      dock.appendChild(scope);

      chatRoot.appendChild(pane);
      chatRoot.appendChild(dock);
      window.__orcaPrism?.refresh?.();
    })()`);
    await sleep(220);

    const optThemes = [
      { theme: 'bloodborne', subtheme: 'beasts-scourge', canvasId: 'orca-prism-blood-chat-canvas', expectedTop: 18 },
      { theme: 'warhammer-chaos', subtheme: 'chaos-daemons', canvasId: 'orca-prism-chaos-chat-canvas', expectedTop: 20 },
      { theme: 'cyberpunk-2077', subtheme: 'night-city', canvasId: null, expectedTop: 14 },
      { theme: 'obsidian', subtheme: null, canvasId: null, expectedTop: 10 },
    ];

    const setViewport = async (width, height) => {
      await monitorSession.send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: 2,
        mobile: false,
      });
      await monitorSession.evaluate(`window.dispatchEvent(new Event('resize')); window.__orcaPrism?.refresh?.();`);
      await sleep(180);
    };

    const readLayoutSnapshot = () => monitorSession.evaluate(`(() => {
      const scroller = document.querySelector('[data-native-chat-scroll]');
      const sr = scroller.getBoundingClientRect();
      const card = document.getElementById('item199-final-changed-card');
      const cr = card.getBoundingClientRect();
      const comp = document.querySelector('.native-chat-composer-card').getBoundingClientRect();
      const compGutter = document.getElementById('item203-composer-gutter');
      const trayGutter = document.getElementById('item203-tray-gutter');
      const trayStack = document.getElementById('item203-tray-stack');
      const tasksBar = document.getElementById('item203-tasks-bar');
      const trayOpen = trayStack.getAttribute('data-closed') !== '1';
      const tasksRect = trayOpen ? tasksBar.getBoundingClientRect() : null;
      const frameOverhang = parseFloat(document.documentElement.style.getPropertyValue('--orca-composer-frame-top-overhang') || '0');
      const mascotOverhang = parseFloat(document.documentElement.style.getPropertyValue('--orca-composer-safe-top-overhang') || '0');
      const mascotEls = Array.from(document.querySelectorAll('.orca-custom-mascot-actor, .ag-v2-mascot-actor'));
      const mascots = mascotEls.map((el) => {
        const sp = el.querySelector('.orca-custom-mascot-sprite, .orca-custom-mascot-sheet');
        const hasSprite = Boolean(sp && sp.style.display !== 'none' && sp.getBoundingClientRect().height > 0);
        const r = hasSprite ? sp.getBoundingClientRect() : el.getBoundingClientRect();
        const visualTop = hasSprite ? r.top : Math.max(r.top, r.bottom - Math.min(r.height, mascotOverhang + 4));
        const cs = getComputedStyle(el);
        return {
          id: el.getAttribute('data-mascot-id') || el.className,
          top: Math.round(visualTop),
          bottom: Math.round(r.bottom),
          yielded: el.getAttribute('data-orca-mascot-yield') === '1',
          opacity: parseFloat(cs.opacity),
          pointerEvents: cs.pointerEvents,
        };
      });
      return {
        viewport: { w: window.innerWidth, h: window.innerHeight },
        clearanceVar: document.documentElement.style.getPropertyValue('--orca-composer-top-clearance'),
        botPadVar: document.documentElement.style.getPropertyValue('--orca-transcript-bottom-pad'),
        scaleVar: document.documentElement.style.getPropertyValue('--orca-mascot-scale'),
        compGutterPt: Math.round(parseFloat(getComputedStyle(compGutter).paddingTop)),
        trayGutterPt: Math.round(parseFloat(getComputedStyle(trayGutter).paddingTop)),
        scrollBottom: Math.round(sr.bottom),
        compTop: Math.round(comp.top),
        compBottom: Math.round(comp.bottom),
        gapScrollToComp: Math.round(comp.top - sr.bottom),
        gapScrollToTasks: tasksRect ? Math.round(tasksRect.top - sr.bottom) : null,
        gapTasksToComp: tasksRect ? Math.round(comp.top - tasksRect.bottom) : null,
        cardTop: Math.round(cr.top),
        cardBottom: Math.round(cr.bottom),
        crestTop: Math.round(comp.top - frameOverhang),
        mascots,
        autoYield: window.__orcaPrism?.state?.mascotAutoYield || null,
      };
    })()`);

    const waitForMascotOpacity = async (wantYielded, timeoutMs = 1000) => {
      const deadline = Date.now() + timeoutMs;
      let snap = await readLayoutSnapshot();
      while (Date.now() < deadline) {
        const settled = snap.mascots.length > 0 && (
          wantYielded
            ? snap.mascots.some((m) => m.yielded) && snap.mascots.filter((m) => m.yielded).every((m) => m.opacity <= 0.22)
            : snap.mascots.every((m) => !m.yielded && m.opacity >= 0.98)
        );
        if (settled) return snap;
        await sleep(60);
        snap = await readLayoutSnapshot();
      }
      return snap;
    };

    // --- PART A: 13" MacBook Viewport (1280x760) ---
    await setViewport(1280, 760);

    for (const tc of optThemes) {
      await monitorSession.evaluate(`(() => {
        window.__orcaPrism.applyTheme(${JSON.stringify(tc.theme)});
        if (${JSON.stringify(tc.subtheme)}) {
          window.__orcaPrism.applySubtheme(${JSON.stringify(tc.subtheme)}, ${JSON.stringify(tc.theme)});
        }
      })()`);
      await sleep(320);

      // Scenario 1: 13" MacBook Scrolled Up WITH `任务 5/5 >` bar open + `(↓)` jump button visible
      await monitorSession.evaluate(`(() => {
        const trayStack = document.getElementById('item203-tray-stack');
        const jumpBtn = document.getElementById('item203-jump-latest');
        const scroller = document.querySelector('[data-native-chat-scroll]');
        trayStack.setAttribute('data-closed', '0');
        jumpBtn.setAttribute('data-shown', 'true');
        const histCard = document.getElementById('item203-history-files-card');
        if (histCard) {
          const sr = scroller.getBoundingClientRect();
          const hr = histCard.getBoundingClientRect();
          scroller.scrollTop = Math.max(0, scroller.scrollTop + (hr.bottom - sr.bottom) + 18);
        }
        scroller.dispatchEvent(new Event('scroll'));
        window.__orcaPrism?.refresh?.();
      })()`);
      const scen1 = await waitForMascotOpacity(true);
      console.log(`[smoke][Item 203 13in Scen1 Tasks+ScrollUp] ${tc.theme}:${tc.subtheme || 'default'}:`, JSON.stringify(scen1));
      assert.ok(scen1.compBottom <= scen1.viewport.h, `13" composer bottom (${scen1.compBottom}) must fit inside ${scen1.viewport.h}px viewport`);
      assert.equal(scen1.scaleVar, '0.8', `13" MacBook scale must be 0.8 for ${tc.theme}`);
      assert.equal(scen1.compGutterPt, tc.expectedTop, `${tc.theme} composer gutter padding-top must be ${tc.expectedTop}px`);
      assert.equal(scen1.trayGutterPt, 8, `${tc.theme} tray gutter padding-top must stay native 8px (NEVER 86px!)`);
      assert.ok(scen1.gapScrollToTasks <= 16, `${tc.theme} gap above 任务 5/5 (${scen1.gapScrollToTasks}px) must be <= 16px`);
      assert.ok(scen1.gapTasksToComp <= 22, `${tc.theme} gap below 任务 5/5 (${scen1.gapTasksToComp}px) must be <= 22px`);
      assert.ok(scen1.mascots.length > 0, `${tc.theme} must mount mascots`);
      for (const m of scen1.mascots) {
        assert.equal(m.yielded, true, `${tc.theme} mascot ${m.id} under 任务 5/5 must yield`);
        assert.ok(m.opacity <= 0.22, `${tc.theme} yielded mascot ${m.id} opacity (${m.opacity}) must be <= 0.22`);
        assert.equal(m.pointerEvents, 'none', `${tc.theme} yielded mascot ${m.id} must pass through clicks`);
      }

      if (tc.canvasId) {
        const scen1Px = await monitorSession.evaluate(`(() => {
          const cv = document.getElementById(${JSON.stringify(tc.canvasId)});
          if (!cv) return { mounted: false };
          const ctx = cv.getContext('2d');
          const dpr = cv.width / Math.max(1, parseFloat(cv.style.width || window.innerWidth));
          const countAlpha = (r) => {
            const x = Math.max(0, Math.floor(r.left * dpr));
            const y = Math.max(0, Math.floor(r.top * dpr));
            const w = Math.max(0, Math.min(cv.width - x, Math.ceil(r.width * dpr)));
            const h = Math.max(0, Math.min(cv.height - y, Math.ceil(r.height * dpr)));
            if (w <= 0 || h <= 0) return 0;
            const d = ctx.getImageData(x, y, w, h).data;
            let n = 0;
            for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n += 1;
            return n;
          };
          const tasksR = document.getElementById('item203-tasks-bar').getBoundingClientRect();
          const jumpR = document.getElementById('item203-jump-latest').getBoundingClientRect();
          return { mounted: true, tasksAlphaPx: countAlpha(tasksR), jumpAlphaPx: countAlpha(jumpR) };
        })()`);
        assert.equal(scen1Px.mounted, true);
        assert.equal(scen1Px.tasksAlphaPx, 0, `${tc.theme} chat canvas painted ${scen1Px.tasksAlphaPx}px over 任务 5/5 bar!`);
        assert.equal(scen1Px.jumpAlphaPx, 0, `${tc.theme} chat canvas painted ${scen1Px.jumpAlphaPx}px over (↓) jump button!`);
      }

      if (tc.theme === 'bloodborne') {
        const shot1 = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
        fs.writeFileSync(SCREENSHOT_OPT_13IN_SCROLLED_TASKS, Buffer.from(shot1.data, 'base64'));
        console.log(`[smoke] Saved ${SCREENSHOT_OPT_13IN_SCROLLED_TASKS}`);
      }

      // Scenario 2: 13" MacBook Scrolled to Bottom (NO `任务 5/5` bar)
      await monitorSession.evaluate(`(() => {
        const trayStack = document.getElementById('item203-tray-stack');
        const jumpBtn = document.getElementById('item203-jump-latest');
        const scroller = document.querySelector('[data-native-chat-scroll]');
        trayStack.setAttribute('data-closed', '1');
        jumpBtn.setAttribute('data-shown', 'false');
        scroller.scrollTop = scroller.scrollHeight;
        scroller.dispatchEvent(new Event('scroll'));
        window.__orcaPrism?.refresh?.();
      })()`);
      const scen2 = await waitForMascotOpacity(false);
      console.log(`[smoke][Item 203 13in Scen2 Bottom] ${tc.theme}:${tc.subtheme || 'default'}:`, JSON.stringify(scen2));
      assert.ok(scen2.gapScrollToComp <= 22, `${tc.theme} dead gap (${scen2.gapScrollToComp}px) must be <= 22px`);
      assert.ok(scen2.cardBottom <= scen2.crestTop, `${tc.theme} bottom card (${scen2.cardBottom}) must clear composer bezel (${scen2.crestTop})`);
      for (const m of scen2.mascots) {
        assert.ok(scen2.cardBottom <= m.top, `${tc.theme} bottom card (${scen2.cardBottom}) must sit strictly above mascot ${m.id} (${m.top})`);
        assert.equal(m.yielded, false, `${tc.theme} mascot ${m.id} must be awake at bottom`);
        assert.ok(m.opacity >= 0.98, `${tc.theme} awake mascot ${m.id} opacity (${m.opacity}) must be >= 0.98`);
        assert.notEqual(m.pointerEvents, 'none', `${tc.theme} awake mascot ${m.id} must be interactive`);
      }

      if (tc.theme === 'bloodborne') {
        const shot2 = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
        fs.writeFileSync(SCREENSHOT_OPT_13IN_BOTTOM, Buffer.from(shot2.data, 'base64'));
        console.log(`[smoke] Saved ${SCREENSHOT_OPT_13IN_BOTTOM}`);
      }

      // Scenario 3: 13" Mid-scroll WITHOUT `任务 5/5` bar — changed-files card passes right behind mascots -> auto-yield, then wake!
      const c1Before = tc.canvasId ? await monitorSession.evaluate(`(() => {
        const st = ${tc.canvasId === 'orca-prism-chaos-chat-canvas'
          ? 'window.__orcaPrism?.state?.chaosWarpAltar?.chatWarp || null'
          : 'window.__orcaPrism?.state?.bloodChatTentacles || null'};
        return st ? { frameCount: st.frameCount || 0 } : null;
      })()`) : null;

      await monitorSession.evaluate(`(() => {
        const scroller = document.querySelector('[data-native-chat-scroll]');
        const card = document.getElementById('item203-history-files-card') || document.getElementById('item199-final-changed-card');
        const sr = scroller.getBoundingClientRect();
        const cr = card.getBoundingClientRect();
        // Scroll up so the mid-history changed-files card sits right behind the mascot lane
        scroller.scrollTop = Math.max(0, scroller.scrollTop + (cr.bottom - (sr.bottom - 4)));
        scroller.dispatchEvent(new Event('scroll'));
        window.__orcaPrism?.refresh?.();
      })()`);
      const scen3Yield = await waitForMascotOpacity(true);
      console.log(`[smoke][Item 203 13in Scen3 MidScroll-Yield] ${tc.theme}:${tc.subtheme || 'default'}:`, JSON.stringify(scen3Yield));
      const yieldedCount3 = scen3Yield.mascots.filter((m) => m.yielded).length;
      assert.ok(yieldedCount3 >= 1, `${tc.theme} mid-scroll card behind mascots must auto-yield overlapping mascot(s)`);
      for (const m of scen3Yield.mascots.filter((x) => x.yielded)) {
        assert.ok(m.opacity <= 0.22, `${tc.theme} mid-scroll yielded mascot ${m.id} opacity (${m.opacity}) must be <= 0.22`);
        assert.equal(m.pointerEvents, 'none', `${tc.theme} mid-scroll yielded mascot ${m.id} must have pointer-events: none`);
      }

      if (tc.theme === 'warhammer-chaos') {
        const shot3 = await monitorSession.send('Page.captureScreenshot', { format: 'png' }, 8000);
        fs.writeFileSync(SCREENSHOT_OPT_13IN_MIDSCROLL, Buffer.from(shot3.data, 'base64'));
        console.log(`[smoke] Saved ${SCREENSHOT_OPT_13IN_MIDSCROLL}`);
      }

      // Scroll back to bottom -> mascots immediately wake & C1 frame counter never resets!
      await monitorSession.evaluate(`(() => {
        const scroller = document.querySelector('[data-native-chat-scroll]');
        scroller.scrollTop = scroller.scrollHeight;
        scroller.dispatchEvent(new Event('scroll'));
        window.__orcaPrism?.refresh?.();
      })()`);
      const scen3Wake = await waitForMascotOpacity(false);
      for (const m of scen3Wake.mascots) {
        assert.equal(m.yielded, false, `${tc.theme} mascot ${m.id} must wake immediately on scroll back to bottom`);
        assert.ok(m.opacity >= 0.98, `${tc.theme} woke mascot ${m.id} opacity (${m.opacity}) must return >= 0.98`);
      }
      if (tc.canvasId && c1Before) {
        const c1After = await monitorSession.evaluate(`(() => {
          const st = ${tc.canvasId === 'orca-prism-chaos-chat-canvas'
            ? 'window.__orcaPrism?.state?.chaosWarpAltar?.chatWarp || null'
            : 'window.__orcaPrism?.state?.bloodChatTentacles || null'};
          return st ? { frameCount: st.frameCount || 0 } : null;
        })()`);
        assert.ok(c1After && c1After.frameCount >= c1Before.frameCount, `${tc.theme} C1 continuity preserved across yield/wake (no canvas reset)`);
      }
    }

    // --- PART B: Desktop Viewport (1440x960) & 3-Theme Desktop Comparison Composite ---
    await setViewport(1440, 960);
    const desktopPanelDataUrls = [];

    for (const tc of optThemes) {
      await monitorSession.evaluate(`(() => {
        window.__orcaPrism.applyTheme(${JSON.stringify(tc.theme)});
        if (${JSON.stringify(tc.subtheme)}) {
          window.__orcaPrism.applySubtheme(${JSON.stringify(tc.subtheme)}, ${JSON.stringify(tc.theme)});
        }
        const scroller = document.querySelector('[data-native-chat-scroll]');
        scroller.scrollTop = scroller.scrollHeight;
        scroller.dispatchEvent(new Event('scroll'));
        window.__orcaPrism?.refresh?.();
      })()`);
      const desk = await waitForMascotOpacity(false);
      console.log(`[smoke][Item 203 Desktop Bottom] ${tc.theme}:${tc.subtheme || 'default'}:`, JSON.stringify(desk));
      assert.equal(desk.scaleVar, '1', `Desktop (1440x960) mascot scale must be 1 for ${tc.theme}`);
      assert.ok(desk.gapScrollToComp <= 22, `Desktop ${tc.theme} dead gap (${desk.gapScrollToComp}px) must be <= 22px`);
      assert.ok(desk.cardBottom <= desk.crestTop, `Desktop ${tc.theme} bottom card must clear bezel`);
      for (const m of desk.mascots) {
        assert.ok(desk.cardBottom <= m.top, `Desktop ${tc.theme} bottom card (${desk.cardBottom}) must clear full-size mascot ${m.id} (${m.top})`);
        assert.equal(m.yielded, false, `Desktop ${tc.theme} mascot ${m.id} must be awake at bottom`);
        assert.ok(m.opacity >= 0.98);
      }

      if (tc.theme !== 'obsidian') {
        const clipRegion = await monitorSession.evaluate(`(() => {
          const root = document.querySelector('[data-native-chat-root]').getBoundingClientRect();
          const comp = document.querySelector('.native-chat-composer-card').getBoundingClientRect();
          const y = Math.max(0, Math.round(comp.top - 300));
          const h = Math.min(Math.round((window.innerHeight || 960) - y), Math.round(comp.bottom - y + 40));
          return { x: Math.round(root.left), y, width: Math.round(root.width), height: h };
        })()`);
        const shot = await monitorSession.send('Page.captureScreenshot', {
          format: 'png',
          clip: { ...clipRegion, scale: 1 },
        }, 8000);
        desktopPanelDataUrls.push({
          label: `${tc.theme}:${tc.subtheme}`,
          dataUrl: `data:image/png;base64,${shot.data}`,
        });
      }
    }

    // Stitch 3-theme Desktop comparison composite PNG
    const desktopCompositeB64 = await monitorSession.evaluate(`(async () => {
      const panels = ${JSON.stringify(desktopPanelDataUrls)};
      const imgs = await Promise.all(panels.map((p) => new Promise((res, rej) => {
        const im = new Image();
        im.onload = () => res({ label: p.label, im });
        im.onerror = rej;
        im.src = p.dataUrl;
      })));
      const pad = 12;
      const w = Math.max(...imgs.map((x) => x.im.width)) + pad * 2;
      const totalH = imgs.reduce((s, x) => s + x.im.height + 28, pad);
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = totalH;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#090a0f';
      ctx.fillRect(0, 0, w, totalH);
      let y = pad;
      for (const { label, im } of imgs) {
        ctx.fillStyle = '#cbd5e1';
        ctx.font = 'bold 13px monospace';
        ctx.fillText(label + ' (Desktop 1440x960 — scrolled to bottom)', pad, y + 14);
        y += 22;
        ctx.drawImage(im, pad, y);
        y += im.height + 6;
      }
      return cv.toDataURL('image/png').replace(/^data:image\\/png;base64,/, '');
    })()`, { awaitPromise: true, timeoutMs: 10000 });
    fs.writeFileSync(SCREENSHOT_OPT_DESKTOP_COMPARE, Buffer.from(desktopCompositeB64, 'base64'));
    console.log(`[smoke] Saved ${SCREENSHOT_OPT_DESKTOP_COMPARE}`);

    // Clear viewport override before teardown verification
    await monitorSession.send('Emulation.clearDeviceMetricsOverride');
    await sleep(120);

    // Re-open Settings right before remove() to verify zero-residue teardown even while #orca-prism-settings-themes is mounted
    await monitorSession.evaluate(`window.__setSettingsOpen(true)`);
    await new Promise((r) => setTimeout(r, 180));

    // 8. Trigger lossless remove while Settings & widgets exist & assert ZERO residue!
    const removeRes = await runRemoveOnce({ portFile });
    assert.equal(removeRes.ok, true);

    const afterRemove = await monitorSession.evaluate(`(() => ({
      dataOrcaPrism: document.documentElement.getAttribute('data-orca-prism'),
      dataOrcaTheme: document.documentElement.getAttribute('data-orca-theme'),
      dataOrcaPrismTheme: document.documentElement.getAttribute('data-orca-prism-theme'),
      dataOrcaSubText: document.documentElement.getAttribute('data-orca-sub-text'),
      subTextAccentVar: getComputedStyle(document.documentElement).getPropertyValue('--orca-sub-text-accent').trim(),
      subCaretVar: getComputedStyle(document.documentElement).getPropertyValue('--orca-sub-caret').trim(),
      dataOrcaFx: document.documentElement.getAttribute('data-orca-prism-fx'),
      dataClickFx: document.documentElement.getAttribute('data-orca-prism-click-fx'),
      dataFrame: document.documentElement.getAttribute('data-orca-prism-frame'),
      dataComposerFrame: document.documentElement.getAttribute('data-orca-prism-composer-frame'),
      dataLiveChatTentacles: document.documentElement.getAttribute('data-orca-bb-live-chat-tentacles'),
      dataAgStyle: document.documentElement.getAttribute('data-ag-cs-style'),
      fxHoverCount: document.querySelectorAll('[data-orca-fx-hover]').length,
      fxVarCount: Array.from(document.querySelectorAll('*')).filter((n) => n.style && (n.style.getPropertyValue('--orca-mx') || n.style.getPropertyValue('--orca-my'))).length,
      hasGlobal: typeof window.__orcaPrism !== 'undefined',
      hasRuntimeGlobal: typeof window.__orcaPrismRuntime !== 'undefined',
      hasBloodGlobal: typeof window.__orcaBloodClickFx !== 'undefined',
      hasBloodChatGlobal: typeof window.__orcaBloodChatTentacles !== 'undefined',
      hasAltarGlobal: typeof window.__orcaComposerAltar !== 'undefined',
      hasCyberpunkClickGlobal: typeof window.__orcaCyberpunkClickFx !== 'undefined',
      hasCyberpunkHudGlobal: typeof window.__orcaCyberpunkHud !== 'undefined',
      hasChaosClickGlobal: typeof window.__orcaChaosClickFx !== 'undefined',
      hasChaosAltarGlobal: typeof window.__orcaChaosWarpAltar !== 'undefined',
      chaosClickCanvasEl: Boolean(document.getElementById('orca-prism-chaos-click-canvas')),
      chaosChatCanvasEl: Boolean(document.getElementById('orca-prism-chaos-chat-canvas')),
      chaosAltarEl: Boolean(document.getElementById('orca-prism-chaos-altar')),
      bbGlowCount: document.querySelectorAll('.orca-bb-mascot-glow').length,
      bbOrnTl: getComputedStyle(document.documentElement).getPropertyValue('--orca-bb-bubble-orn-tl').trim(),
      bbOrnBr: getComputedStyle(document.documentElement).getPropertyValue('--orca-bb-bubble-orn-br').trim(),
      bbCardOrnTl: getComputedStyle(document.documentElement).getPropertyValue('--orca-bb-card-orn-tl').trim(),
      bbCardOrnBr: getComputedStyle(document.documentElement).getPropertyValue('--orca-bb-card-orn-br').trim(),
      cpOrnTl: getComputedStyle(document.documentElement).getPropertyValue('--orca-cp-bubble-orn-tl').trim(),
      cpOrnBr: getComputedStyle(document.documentElement).getPropertyValue('--orca-cp-bubble-orn-br').trim(),
      cpCardOrnTl: getComputedStyle(document.documentElement).getPropertyValue('--orca-cp-card-orn-tl').trim(),
      cpCardOrnBr: getComputedStyle(document.documentElement).getPropertyValue('--orca-cp-card-orn-br').trim(),
      styleEl: Boolean(document.getElementById('orca-prism-style')),
      themeVarsEl: Boolean(document.getElementById('orca-prism-theme-vars')),
      backdropEl: Boolean(document.getElementById('orca-prism-backdrop')),
      clickRippleEl: Boolean(document.getElementById('orca-prism-click-ripples')),
      bloodClickCanvasEl: Boolean(document.getElementById('orca-prism-blood-click-canvas')),
      bloodChatCanvasEl: Boolean(document.getElementById('orca-prism-blood-chat-canvas')),
      bloodChatAttrCount: document.querySelectorAll('[data-orca-prism-blood-chat]').length,
      cyberpunkClickCanvasEl: Boolean(document.getElementById('orca-prism-cyberpunk-click-canvas')),
      bbStrikeCount: document.querySelectorAll('.orca-bb-strike').length,
      bbTentacleCount: document.querySelectorAll('.orca-bb-tentacle').length,
      composerAltarEl: Boolean(document.getElementById('orca-prism-composer-altar')),
      composerAltarAttrCount: document.querySelectorAll('[data-orca-prism-composer-altar]').length,
      cyberpunkHudEl: Boolean(document.getElementById('orca-prism-cyberpunk-hud')),
      cyberpunkHudAttrCount: document.querySelectorAll('[data-orca-prism-cyberpunk-hud]').length,
      pulseBarEl: Boolean(document.getElementById('orca-prism-pulse-bar')),
      quotaVialEl: Boolean(document.getElementById('orca-prism-quota-vial-popover')),
      tokPopoverEl: Boolean(document.getElementById('orca-prism-tok-popover')),
      settingsThemesEl: Boolean(document.getElementById('orca-prism-settings-themes')),
      settingsThemesAttrCount: document.querySelectorAll('[data-orca-prism-settings-themes], [data-orca-prism-update-check], [data-orca-prism-update-install], [data-orca-prism-update-auto], [data-orca-prism-auto-bridge]').length,
      iconPickerEl: Boolean(document.getElementById('orca-prism-icon-picker')),
      iconPickerAttrCount: document.querySelectorAll('[data-orca-prism-icon-picker], [data-orca-prism-icon-tile], [data-orca-prism-icon-auto], [data-orca-prism-icon-preview-override], [data-orca-prism-icon-orig-src]').length,
      pbOpenCount: document.querySelectorAll('[data-orca-pb-open]').length,
      ownedCount: document.querySelectorAll('[data-orca-prism-owned="1"]').length,
      nativeHiddenCount: document.querySelectorAll('[data-orca-prism-native-hidden]').length,
      ctxPopoverAttrCount: document.querySelectorAll('[data-orca-prism-context-popover]').length,
      modelPopoverAttrCount: document.querySelectorAll('[data-orca-prism-model-popover]').length,
      ctxStyledAttrCount: document.querySelectorAll('[data-orca-prism-ctx-styled], [data-orca-ctx-warn], [data-orca-ctx-empty]').length,
      effortAttrCount: document.querySelectorAll('[data-orca-prism-effort-enhanced], [data-orca-prism-effort-shell], [data-orca-prism-effort-wrap]').length,
      tintedCount: document.querySelectorAll('[data-orca-prism-effort-tinted]').length,
      mascotCount: document.querySelectorAll('.ag-cs-dual-stage, .ag-cs-crab, .orca-prism-custom-mascot-stage').length,
      rimCanvasCount: document.querySelectorAll('.ag-cs-prism-rim-cv').length,
      prismBoxAttrCount: document.querySelectorAll('[data-ag-cs-prism-box]').length,
      caretCount: document.querySelectorAll('.ag-cs-smooth-caret').length,
      usageHudEl: Boolean(document.getElementById('orca-prism-usage-hud')),
      usageAttrCount: document.querySelectorAll('[data-orca-prism-usage-area], [data-orca-prism-usage-trigger], [data-orca-prism-usage-unit], [data-orca-prism-usage-chip], [data-orca-prism-usage-more], [data-orca-prism-usage-refresh], [data-orca-prism-usage-bar], [data-orca-prism-usage-fill], [data-orca-prism-usage-warn], [data-orca-prism-usage-menu], [data-orca-prism-usage-sub], [data-orca-prism-usage-tooltip], [data-orca-prism-usage-dialog], [data-orca-prism-usage-card], [data-orca-prism-usage-card-head], [data-orca-prism-usage-card-title], [data-orca-prism-usage-tabs], [data-orca-prism-usage-tab], [data-orca-prism-usage-tab-active], [data-orca-prism-usage-toggle], [data-orca-prism-usage-footer-item], [data-orca-prism-pace], [data-orca-prism-pace-label], [data-orca-prism-provider], [data-orca-prism-status-bar], [data-orca-usage-hidden]').length,
      modelEffortRestoredColor: document.getElementById('model-effort-span')?.style?.color || '',
      restoredTabGroupCanvasBg: (() => {
        const el = document.querySelector('.tab-group-canvas');
        return el ? getComputedStyle(el).backgroundColor : null;
      })(),
      restoredWorkspaceBeforeBg: (() => {
        const el = document.querySelector('[data-workspace-shell-content]');
        return el ? getComputedStyle(el, '::before').backgroundColor : null;
      })(),
      restoredChatCardBg: (() => {
        const el = document.querySelector('.group\\\\/chat-card');
        return el ? getComputedStyle(el).backgroundColor : null;
      })(),
      restoredLinkColor: (() => {
        const el = document.querySelector('.native-chat-markdown a');
        return el ? getComputedStyle(el).color : null;
      })(),
      restoredBoldVar: getComputedStyle(document.documentElement).getPropertyValue('--chat-bold-foreground').trim(),
      dataComposerClearance: document.documentElement.getAttribute('data-orca-composer-clearance'),
      clearanceTopVar: document.documentElement.style.getPropertyValue('--orca-composer-top-clearance'),
      clearanceBotVar: document.documentElement.style.getPropertyValue('--orca-transcript-bottom-pad'),
      clearanceOverhangVar: document.documentElement.style.getPropertyValue('--orca-composer-safe-top-overhang'),
      clearanceFrameOverhangVar: document.documentElement.style.getPropertyValue('--orca-composer-frame-top-overhang'),
      mascotScaleVar: document.documentElement.style.getPropertyValue('--orca-mascot-scale'),
      yieldAttrCount: document.querySelectorAll('[data-orca-mascot-yield]').length,
      restoredGutterPt: (() => {
        const g = document.getElementById('item203-composer-gutter') || document.querySelector('.native-chat-composer-gutter');
        return g ? Math.round(parseFloat(getComputedStyle(g).paddingTop)) : null;
      })(),
    }))()`);

    console.log('[smoke] Post-remove inspection:', JSON.stringify(afterRemove, null, 2));
    assert.equal(afterRemove.dataOrcaPrism, null);
    assert.equal(afterRemove.dataOrcaTheme, null);
    assert.equal(afterRemove.dataOrcaPrismTheme, null);
    assert.equal(afterRemove.dataOrcaSubText, null, 'data-orca-sub-text must be removed on destroy');
    assert.equal(afterRemove.subTextAccentVar, '', '--orca-sub-text-accent must be cleared on destroy');
    assert.equal(afterRemove.subCaretVar, '', '--orca-sub-caret must be cleared on destroy');
    assert.equal(afterRemove.dataOrcaFx, null, 'data-orca-prism-fx must be removed on destroy');
    assert.equal(afterRemove.dataClickFx, null, 'data-orca-prism-click-fx must be removed on destroy');
    assert.equal(afterRemove.dataFrame, null, 'data-orca-prism-frame must be removed on destroy');
    assert.equal(afterRemove.dataComposerFrame, null, 'data-orca-prism-composer-frame must be removed on destroy');
    assert.equal(afterRemove.dataLiveChatTentacles, null, 'data-orca-bb-live-chat-tentacles must be removed on destroy');
    assert.equal(afterRemove.fxHoverCount, 0, 'data-orca-fx-hover must be stripped on destroy');
    assert.equal(afterRemove.fxVarCount, 0, '--orca-mx / --orca-my inline vars must be stripped on destroy');
    assert.equal(afterRemove.dataAgStyle, null);
    assert.equal(afterRemove.hasGlobal, false);
    assert.equal(afterRemove.hasRuntimeGlobal, false, 'window.__orcaPrismRuntime must be deleted on destroy');
    assert.equal(afterRemove.hasBloodGlobal, false, 'window.__orcaBloodClickFx must be deleted on destroy');
    assert.equal(afterRemove.hasBloodChatGlobal, false, 'window.__orcaBloodChatTentacles must be deleted on destroy');
    assert.equal(afterRemove.hasAltarGlobal, false, 'window.__orcaComposerAltar must be deleted on destroy');
    assert.equal(afterRemove.hasCyberpunkClickGlobal, false, 'window.__orcaCyberpunkClickFx must be deleted on destroy');
    assert.equal(afterRemove.hasCyberpunkHudGlobal, false, 'window.__orcaCyberpunkHud must be deleted on destroy');
    assert.equal(afterRemove.hasChaosClickGlobal, false, 'window.__orcaChaosClickFx must be deleted on destroy');
    assert.equal(afterRemove.hasChaosAltarGlobal, false, 'window.__orcaChaosWarpAltar must be deleted on destroy');
    assert.equal(afterRemove.chaosClickCanvasEl, false, '#orca-prism-chaos-click-canvas must be removed on destroy');
    assert.equal(afterRemove.chaosChatCanvasEl, false, '#orca-prism-chaos-chat-canvas must be removed on destroy');
    assert.equal(afterRemove.chaosAltarEl, false, '#orca-prism-chaos-altar must be removed on destroy');
    assert.equal(afterRemove.bbGlowCount, 0, '.orca-bb-mascot-glow must be removed on destroy');
    assert.equal(afterRemove.bbOrnTl, '', '--orca-bb-bubble-orn-tl must be removed on destroy');
    assert.equal(afterRemove.bbOrnBr, '', '--orca-bb-bubble-orn-br must be removed on destroy');
    assert.equal(afterRemove.bbCardOrnTl, '', '--orca-bb-card-orn-tl must be removed on destroy');
    assert.equal(afterRemove.bbCardOrnBr, '', '--orca-bb-card-orn-br must be removed on destroy');
    assert.equal(afterRemove.cpOrnTl, '', '--orca-cp-bubble-orn-tl must be removed on destroy');
    assert.equal(afterRemove.cpOrnBr, '', '--orca-cp-bubble-orn-br must be removed on destroy');
    assert.equal(afterRemove.cpCardOrnTl, '', '--orca-cp-card-orn-tl must be removed on destroy');
    assert.equal(afterRemove.cpCardOrnBr, '', '--orca-cp-card-orn-br must be removed on destroy');
    assert.equal(afterRemove.cyberpunkClickCanvasEl, false);
    assert.equal(afterRemove.cyberpunkHudEl, false);
    assert.equal(afterRemove.cyberpunkHudAttrCount, 0);
    assert.equal(afterRemove.styleEl, false);
    assert.equal(afterRemove.themeVarsEl, false, '#orca-prism-theme-vars must be removed on destroy');
    assert.equal(afterRemove.backdropEl, false);
    assert.equal(afterRemove.clickRippleEl, false);
    assert.equal(afterRemove.bloodClickCanvasEl, false, '#orca-prism-blood-click-canvas must be removed on destroy');
    assert.equal(afterRemove.bloodChatCanvasEl, false, '#orca-prism-blood-chat-canvas must be removed on destroy');
    assert.equal(afterRemove.bloodChatAttrCount, 0, '[data-orca-prism-blood-chat] must be removed on destroy');
    assert.equal(afterRemove.bbStrikeCount, 0, '.orca-bb-strike must be removed on destroy');
    assert.equal(afterRemove.bbTentacleCount, 0, '.orca-bb-tentacle must be removed on destroy');
    assert.equal(afterRemove.composerAltarEl, false, '#orca-prism-composer-altar must be removed on destroy');
    assert.equal(afterRemove.composerAltarAttrCount, 0, '[data-orca-prism-composer-altar] must be removed on destroy');
    assert.equal(afterRemove.pulseBarEl, false);
    assert.equal(afterRemove.quotaVialEl, false, '#orca-prism-quota-vial-popover must be removed on destroy');
    assert.equal(afterRemove.tokPopoverEl, false, '#orca-prism-tok-popover must be removed on destroy');
    assert.equal(afterRemove.settingsThemesEl, false, '#orca-prism-settings-themes must be removed on destroy');
    assert.equal(afterRemove.settingsThemesAttrCount, 0, 'data-orca-prism-settings-themes must be stripped on destroy');
    assert.equal(afterRemove.iconPickerEl, false, '#orca-prism-icon-picker must be removed on destroy');
    assert.equal(afterRemove.iconPickerAttrCount, 0, 'all data-orca-prism-icon-* attrs must be stripped on destroy');
    assert.equal(afterRemove.pbOpenCount, 0, 'data-orca-pb-open must be stripped on destroy');
    assert.equal(afterRemove.ownedCount, 0);
    assert.equal(afterRemove.nativeHiddenCount, 0);
    assert.equal(afterRemove.ctxPopoverAttrCount, 0);
    assert.equal(afterRemove.modelPopoverAttrCount, 0);
    assert.equal(afterRemove.ctxStyledAttrCount, 0);
    assert.equal(afterRemove.effortAttrCount, 0);
    assert.equal(afterRemove.tintedCount, 0);
    assert.equal(afterRemove.mascotCount, 0);
    assert.equal(afterRemove.rimCanvasCount, 0);
    assert.equal(afterRemove.prismBoxAttrCount, 0);
    assert.equal(afterRemove.caretCount, 0);
    assert.equal(afterRemove.usageHudEl, false, 'Usage HUD portal must be removed on destroy');
    assert.equal(afterRemove.usageAttrCount, 0, 'All usage & pace data attributes must be stripped on destroy');
    assert.equal(afterRemove.modelEffortRestoredColor, '');
    assert.equal(afterRemove.restoredTabGroupCanvasBg, 'rgb(13, 15, 20)', 'Teardown must cleanly restore opaque .tab-group-canvas');
    assert.equal(afterRemove.restoredWorkspaceBeforeBg, 'rgb(11, 11, 14)', 'Teardown must cleanly restore opaque [data-workspace-shell-content]::before');
    assert.equal(afterRemove.restoredChatCardBg, 'rgba(0, 0, 0, 0)', 'Teardown must cleanly restore native transparent .group/chat-card');
    assert.equal(afterRemove.restoredLinkColor, 'rgb(68, 147, 248)', 'Teardown must cleanly restore native #4493f8 link color');
    assert.equal(afterRemove.restoredBoldVar, '', 'Teardown must clear --chat-bold-foreground');
    assert.equal(afterRemove.dataComposerClearance, null, 'Teardown must remove data-orca-composer-clearance');
    assert.equal(afterRemove.clearanceTopVar, '', 'Teardown must clear --orca-composer-top-clearance');
    assert.equal(afterRemove.clearanceBotVar, '', 'Teardown must clear --orca-transcript-bottom-pad');
    assert.equal(afterRemove.clearanceOverhangVar, '', 'Teardown must clear --orca-composer-safe-top-overhang');
    assert.equal(afterRemove.clearanceFrameOverhangVar, '', 'Teardown must clear --orca-composer-frame-top-overhang');
    assert.equal(afterRemove.mascotScaleVar, '', 'Teardown must clear --orca-mascot-scale');
    assert.equal(afterRemove.yieldAttrCount, 0, 'Teardown must strip all data-orca-mascot-yield attributes');
    assert.equal(afterRemove.restoredGutterPt, 8, 'Teardown must restore native .native-chat-composer-gutter padding-top (8px)');

    // Verify idempotent second remove
    const removeRes2 = await runRemoveOnce({ portFile });
    assert.equal(removeRes2.ok, true);

    assert.equal(pageErrors.length, 0, `Page errors: ${pageErrors.join('; ')}`);
    assert.equal(consoleErrors.length, 0, `Console errors: ${consoleErrors.join('; ')}`);

    console.log('[smoke] ALL PHASE 2 & 3 CDP + WEBGL2 + VIAL + EFFORT + USAGE + TELEMETRY + RIPPLE + TEARDOWN ASSERTIONS PASSED!');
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
    fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 4, retryDelay: 80 });
  }
}

main().catch((err) => {
  console.error('[smoke] FAILED:', err);
  process.exit(1);
});
