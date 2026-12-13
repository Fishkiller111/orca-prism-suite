#!/usr/bin/env node
/**
 * Reproducible Animated GIF Hero Banner Generator for Orca Prism Suite.
 *
 * Captures 100% real rendered UI frames across all 9 built-in themes (including
 * living multi-frame sequences for Warhammer 40K · Chaos Daemons, Bloodborne &
 * Cyberpunk 2077) from Headless Chrome via CDP, composites them inside a
 * museum-grade obsidian gallery stage with diagonal (~24 deg) Prismatic Optical
 * Beam Sweeps and a synchronized bottom Theme Spectrum Dock, and encodes
 * docs/assets/banner.gif via two-pass FFmpeg palette optimization (strictly
 * <= 4.5 MB, infinite loop).
 *
 * Never modifies /Applications/Orca.app, /Applications/Orca Prism.app, or $HOME.
 */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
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
import { loadThemesCatalog } from '../src/theme-resolver.mjs';
import {
  buildShowcaseFixtureHtml,
  exciteBackdropWave,
  findChromeBinary,
  simulateRealisticStreamingTurns,
  sleep,
  waitForPortFile,
} from './capture-docs-screenshots.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const OUT_GIF_PATH = path.join(REPO_ROOT, 'docs', 'assets', 'banner.gif');
const HARD_MAX_BYTES = 4.5 * 1024 * 1024;

// Banner geometry (1200x640 wide cinematic)
const BANNER_W = 1200;
const BANNER_H = 640;

// Chrome UI capture viewport (1280x688 @ 2x -> 2560x1376 retina source)
const CAPTURE_VIEWPORT = {
  width: 1280,
  height: 688,
  deviceScaleFactor: 2,
};

// Curated high-contrast theme choreography (all durations are exact 0.04s multiples for uniform 25fps GIF timing)
const THEME_CHOREOGRAPHY = [
  {
    id: 'warhammer-chaos',
    dockLabel: 'Chaos 40K',
    displayTitle: 'Warhammer 40K · Chaos Daemons',
    tier: 'flagship',
    liveFrames: 4,
    liveIntervalMs: 240,
    settleMs: 720,
    dwellSec: 1.52,
    haloPrimary: '#C9964A',
    haloSecondary: '#C026D3',
    haloTertiary: '#C81E2B',
    swatches: ['#C9964A', '#C026D3'],
    sweepFrames: 8,
  },
  {
    id: 'bloodborne',
    dockLabel: 'Bloodborne',
    displayTitle: 'Yharnam Paleblood',
    tier: 'flagship',
    liveFrames: 4,
    liveIntervalMs: 240,
    settleMs: 700,
    dwellSec: 1.44,
    haloPrimary: '#B81D2B',
    haloSecondary: '#C4A470',
    swatches: ['#B81D2B', '#C4A470'],
    sweepFrames: 8,
  },
  {
    id: 'cyberpunk-2077',
    dockLabel: 'Cyberpunk 2077',
    displayTitle: 'Cyberpunk 2077 · Edgerunners',
    tier: 'flagship',
    liveFrames: 2,
    liveIntervalMs: 260,
    settleMs: 650,
    dwellSec: 1.24,
    haloPrimary: '#FF1F7D',
    haloSecondary: '#00F0FF',
    haloTertiary: '#FCEE0A',
    swatches: ['#FCEE0A', '#FF1F7D'],
    sweepFrames: 8,
  },
  {
    id: 'cyber-jade',
    dockLabel: 'Cyber Jade',
    displayTitle: 'Cyber Jade',
    tier: 'standard',
    liveFrames: 1,
    settleMs: 360,
    dwellSec: 0.88,
    haloPrimary: '#2DD4BF',
    haloSecondary: '#38BDF8',
    swatches: ['#2DD4BF', '#38BDF8'],
    sweepFrames: 7,
  },
  {
    id: 'ember',
    dockLabel: 'Ember',
    displayTitle: 'Ember Caldera',
    tier: 'standard',
    liveFrames: 1,
    settleMs: 360,
    dwellSec: 0.88,
    haloPrimary: '#FF541C',
    haloSecondary: '#DC2626',
    swatches: ['#FF541C', '#DC2626'],
    sweepFrames: 7,
  },
  {
    id: 'aurum-sovereign',
    dockLabel: 'Aurum',
    displayTitle: 'Aurum Sovereign',
    tier: 'standard',
    liveFrames: 1,
    settleMs: 360,
    dwellSec: 0.88,
    haloPrimary: '#E8C468',
    haloSecondary: '#B89038',
    swatches: ['#E8C468', '#F8E4A8'],
    sweepFrames: 7,
  },
  {
    id: 'sakura-noir',
    dockLabel: 'Sakura',
    displayTitle: 'Sakura Noir',
    tier: 'standard',
    liveFrames: 1,
    settleMs: 360,
    dwellSec: 0.88,
    haloPrimary: '#F472B6',
    haloSecondary: '#C084FC',
    swatches: ['#F472B6', '#C084FC'],
    sweepFrames: 7,
  },
  {
    id: 'obsidian',
    dockLabel: 'Obsidian',
    displayTitle: 'Obsidian Prism',
    tier: 'standard',
    liveFrames: 1,
    settleMs: 360,
    dwellSec: 0.88,
    haloPrimary: '#669DF6',
    haloSecondary: '#9B72CB',
    swatches: ['#669DF6', '#9B72CB'],
    sweepFrames: 7,
  },
  {
    id: 'vampire',
    dockLabel: 'Vampire',
    displayTitle: 'Crimson Nocturne',
    tier: 'standard',
    liveFrames: 1,
    settleMs: 360,
    dwellSec: 0.88,
    haloPrimary: '#E11D48',
    haloSecondary: '#9333EA',
    swatches: ['#E11D48', '#9333EA'],
    sweepFrames: 8,
  },
];

function ensureFfmpeg() {
  try {
    execFileSync('which', ['ffmpeg'], { stdio: 'ignore' });
  } catch {
    throw new Error('ffmpeg is required to encode docs/assets/banner.gif.');
  }
}

function buildCompositorHtml(themesMeta, assetsBaseUrl) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Orca Prism Banner Compositor</title>
  <style>
    html, body { margin: 0; padding: 0; background: #05060a; overflow: hidden; }
    canvas { display: block; width: ${BANNER_W}px; height: ${BANNER_H}px; }
  </style>
</head>
<body>
  <canvas id="stage" width="${BANNER_W}" height="${BANNER_H}"></canvas>
  <script>
    (function () {
      const W = ${BANNER_W};
      const H = ${BANNER_H};
      const WIN_W = 964;
      const WIN_H = 518;
      const WIN_X = Math.round((W - WIN_W) / 2);
      const WIN_Y = 58;
      const WIN_R = 14;
      const BEAM_ANGLE_DEG = 24;
      const SKEW = WIN_H * Math.tan((BEAM_ANGLE_DEG * Math.PI) / 180);

      const THEMES = ${JSON.stringify(themesMeta)};
      const BASE_URL = ${JSON.stringify(assetsBaseUrl)};
      const canvas = document.getElementById('stage');
      const ctx = canvas.getContext('2d', { alpha: false });
      const loadedImages = new Map();

      const FONT_UI = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Inter", "Segoe UI", sans-serif';

      function clamp(v, lo, hi) {
        return v < lo ? lo : v > hi ? hi : v;
      }

      function easeInOutCubic(t) {
        t = clamp(t, 0, 1);
        return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      }

      function hexToRgb(hex) {
        const clean = String(hex || '#669DF6').replace('#', '');
        const full = clean.length === 3
          ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
          : clean.slice(0, 6);
        const n = parseInt(full, 16);
        return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
      }

      function lerpRgb(c1, c2, t) {
        return {
          r: Math.round(c1.r + (c2.r - c1.r) * t),
          g: Math.round(c1.g + (c2.g - c1.g) * t),
          b: Math.round(c1.b + (c2.b - c1.b) * t),
        };
      }

      function rgba(c, a) {
        return 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + clamp(a, 0, 1).toFixed(4) + ')';
      }

      function roundedRectPath(c, x, y, w, h, r) {
        const rad = Math.min(r, w / 2, h / 2);
        c.beginPath();
        c.moveTo(x + rad, y);
        c.lineTo(x + w - rad, y);
        c.quadraticCurveTo(x + w, y, x + w, y + rad);
        c.lineTo(x + w, y + h - rad);
        c.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
        c.lineTo(x + rad, y + h);
        c.quadraticCurveTo(x, y + h, x, y + h - rad);
        c.lineTo(x, y + rad);
        c.quadraticCurveTo(x, y, x + rad, y);
        c.closePath();
      }

      window.__loadAllShots = async function (fileList) {
        await Promise.all(fileList.map((fname) => new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => {
            loadedImages.set(fname, img);
            resolve();
          };
          img.onerror = (e) => reject(new Error('Failed to load ' + fname));
          img.src = BASE_URL + '/' + fname;
        })));
        return loadedImages.size;
      };

      const backdropCache = new Map();
      function getThemeBackdropCanvas(theme) {
        if (backdropCache.has(theme.id)) return backdropCache.get(theme.id);
        const off = document.createElement('canvas');
        off.width = W;
        off.height = H;
        const oc = off.getContext('2d', { alpha: false });

        oc.fillStyle = '#05060A';
        oc.fillRect(0, 0, W, H);

        const baseGrad = oc.createRadialGradient(W * 0.5, WIN_Y + WIN_H * 0.45, 40, W * 0.5, WIN_Y + WIN_H * 0.45, W * 0.62);
        baseGrad.addColorStop(0, 'rgba(20, 24, 38, 0.36)');
        baseGrad.addColorStop(0.55, 'rgba(10, 12, 20, 0.22)');
        baseGrad.addColorStop(1, 'rgba(5, 6, 10, 0)');
        oc.fillStyle = baseGrad;
        oc.fillRect(0, 0, W, H);

        const pRgb = hexToRgb(theme.haloPrimary);
        const sRgb = hexToRgb(theme.haloSecondary);
        const tRgb = hexToRgb(theme.haloTertiary || theme.haloPrimary);

        const leftHalo = oc.createRadialGradient(
          WIN_X + WIN_W * 0.24, WIN_Y + WIN_H * 0.48, 24,
          WIN_X + WIN_W * 0.24, WIN_Y + WIN_H * 0.48, 430
        );
        leftHalo.addColorStop(0, rgba(pRgb, 0.30));
        leftHalo.addColorStop(0.45, rgba(pRgb, 0.11));
        leftHalo.addColorStop(1, rgba(pRgb, 0));
        oc.fillStyle = leftHalo;
        oc.fillRect(0, 0, W, H);

        const rightHalo = oc.createRadialGradient(
          WIN_X + WIN_W * 0.78, WIN_Y + WIN_H * 0.56, 20,
          WIN_X + WIN_W * 0.78, WIN_Y + WIN_H * 0.56, 420
        );
        rightHalo.addColorStop(0, rgba(sRgb, 0.26));
        rightHalo.addColorStop(0.48, rgba(tRgb, 0.09));
        rightHalo.addColorStop(1, rgba(sRgb, 0));
        oc.fillStyle = rightHalo;
        oc.fillRect(0, 0, W, H);

        const floorGlow = oc.createRadialGradient(
          W * 0.5, WIN_Y + WIN_H + 14, 16,
          W * 0.5, WIN_Y + WIN_H + 14, 470
        );
        floorGlow.addColorStop(0, rgba(lerpRgb(pRgb, sRgb, 0.5), 0.18));
        floorGlow.addColorStop(0.6, rgba(sRgb, 0.05));
        floorGlow.addColorStop(1, 'rgba(5, 6, 10, 0)');
        oc.fillStyle = floorGlow;
        oc.fillRect(0, WIN_Y + WIN_H - 90, W, 160);

        oc.strokeStyle = 'rgba(255, 255, 255, 0.05)';
        oc.lineWidth = 1;
        oc.strokeRect(0.5, 0.5, W - 1, H - 1);

        backdropCache.set(theme.id, off);
        return off;
      }

      function drawBackdropAndHalo(fromTheme, toTheme, sweepT) {
        const fromBg = getThemeBackdropCanvas(fromTheme);
        if (sweepT === null || sweepT === undefined || fromTheme.id === toTheme.id) {
          ctx.drawImage(fromBg, 0, 0);
          return;
        }
        const t = easeInOutCubic(sweepT);
        const toBg = getThemeBackdropCanvas(toTheme);

        // Right of beam: bit-identical outgoing backdrop; Left of beam: bit-identical incoming backdrop;
        // Feathered across a narrow diagonal band so 85%+ of pixels stay static for lossless GIF delta!
        ctx.drawImage(fromBg, 0, 0);

        const margin = 64;
        const xTopWin = (WIN_X - margin) + t * (WIN_W + SKEW + margin * 2);
        const slope = SKEW / WIN_H;
        const xAt0 = xTopWin + WIN_Y * slope;
        const xAtH = xTopWin - (H - WIN_Y) * slope;

        const featherBands = [
          { offset: -36, alpha: 1.0 },
          { offset: -20, alpha: 0.72 },
          { offset: -4, alpha: 0.48 },
          { offset: 12, alpha: 0.28 },
          { offset: 28, alpha: 0.12 },
        ];
        // Draw widest alpha band first, then overwrite interior cleanly at alpha 1.0
        for (let b = featherBands.length - 1; b >= 0; b--) {
          const band = featherBands[b];
          ctx.save();
          ctx.globalAlpha = band.alpha;
          ctx.beginPath();
          ctx.moveTo(-10, 0);
          ctx.lineTo(xAt0 + band.offset, 0);
          ctx.lineTo(xAtH + band.offset, H);
          ctx.lineTo(-10, H);
          ctx.closePath();
          ctx.clip();
          ctx.drawImage(toBg, 0, 0);
          ctx.restore();
        }
      }

      function drawPrismLogo(cx, cy, size) {
        const h = size * 0.86;
        const w = size;
        // Incoming white ray
        const inGrad = ctx.createLinearGradient(cx - 17, cy + 1, cx - w * 0.22, cy + 1);
        inGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
        inGrad.addColorStop(1, 'rgba(248, 250, 252, 0.92)');
        ctx.strokeStyle = inGrad;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx - 17, cy + 1.5);
        ctx.lineTo(cx - w * 0.22, cy + 1.5);
        ctx.stroke();

        // Outgoing spectral micro-rays
        const rays = [
          { dy: -4.2, color: '#669DF6' },
          { dy: 0.2, color: '#F472B6' },
          { dy: 4.6, color: '#2DD4BF' },
        ];
        for (const r of rays) {
          const og = ctx.createLinearGradient(cx + w * 0.20, cy + 1.5, cx + 18, cy + 1.5 + r.dy);
          og.addColorStop(0, r.color);
          og.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.strokeStyle = og;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(cx + w * 0.18, cy + 1.5);
          ctx.lineTo(cx + 18, cy + 1.5 + r.dy);
          ctx.stroke();
        }

        // Translucent prism triangle
        ctx.beginPath();
        ctx.moveTo(cx, cy - h * 0.56);
        ctx.lineTo(cx + w * 0.52, cy + h * 0.46);
        ctx.lineTo(cx - w * 0.52, cy + h * 0.46);
        ctx.closePath();
        const triFill = ctx.createLinearGradient(cx - w * 0.5, cy - h * 0.5, cx + w * 0.5, cy + h * 0.5);
        triFill.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
        triFill.addColorStop(0.5, 'rgba(148, 163, 184, 0.10)');
        triFill.addColorStop(1, 'rgba(255, 255, 255, 0.16)');
        ctx.fillStyle = triFill;
        ctx.fill();
        ctx.strokeStyle = 'rgba(248, 250, 252, 0.78)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      function measureThemeBadge(theme) {
        const isApex = theme.tier === 'flagship';
        ctx.font = '600 11.5px ' + FONT_UI;
        const nameW = ctx.measureText(theme.displayTitle).width;
        const apexText = 'APEX FLAGSHIP';
        ctx.font = '700 9.2px ' + FONT_UI;
        const apexW = isApex ? ctx.measureText(apexText).width + 14 : 0;
        const padL = 11;
        const padR = 12;
        const dotGap = 15;
        const badgeGap = isApex ? 8 : 0;
        return {
          isApex,
          nameW,
          apexText,
          apexW,
          padL,
          dotGap,
          badgeGap,
          pillW: Math.round(padL + dotGap + nameW + badgeGap + apexW + padR),
        };
      }

      function drawTopThemeBadge(fromTheme, toTheme, rightEdge, yCenter, blendT) {
        const swapPoint = 0.48;
        const showIncoming = blendT >= swapPoint;
        const activeTheme = showIncoming ? toTheme : fromTheme;
        // Smooth morph of pill width & border colors, while fading inner content cleanly through 0 at swapPoint
        const mFrom = measureThemeBadge(fromTheme);
        const mTo = measureThemeBadge(toTheme);
        const morphT = clamp((blendT - 0.25) / 0.46, 0, 1);
        const pillW = Math.round(mFrom.pillW + (mTo.pillW - mFrom.pillW) * morphT);
        const pillH = 26;
        const pillX = rightEdge - pillW;
        const pillY = yCenter - pillH / 2;

        const pRgb = lerpRgb(hexToRgb(fromTheme.haloPrimary), hexToRgb(toTheme.haloPrimary), blendT);
        const sRgb = lerpRgb(hexToRgb(fromTheme.haloSecondary), hexToRgb(toTheme.haloSecondary), blendT);

        // Single unified pill container (zero ghost overlap)
        ctx.save();
        roundedRectPath(ctx, pillX, pillY, pillW, pillH, 13);
        const bgGrad = ctx.createLinearGradient(pillX, pillY, pillX + pillW, pillY + pillH);
        bgGrad.addColorStop(0, 'rgba(16, 18, 28, 0.94)');
        bgGrad.addColorStop(1, 'rgba(10, 11, 18, 0.96)');
        ctx.fillStyle = bgGrad;
        ctx.fill();

        const brdGrad = ctx.createLinearGradient(pillX, pillY, pillX + pillW, pillY);
        brdGrad.addColorStop(0, rgba(pRgb, 0.68));
        brdGrad.addColorStop(1, rgba(sRgb, 0.58));
        ctx.strokeStyle = brdGrad;
        ctx.lineWidth = 1;
        ctx.stroke();

        // Inner label opacity dips to 0 around swapPoint so two titles never collide
        let contentAlpha = 1;
        if (fromTheme.id !== toTheme.id && blendT > 0.01 && blendT < 0.99) {
          if (blendT < swapPoint) {
            contentAlpha = clamp(1 - (blendT - 0.36) / (swapPoint - 0.36), 0, 1);
          } else {
            contentAlpha = clamp((blendT - swapPoint) / (0.60 - swapPoint), 0, 1);
          }
        }

        const m = showIncoming ? mTo : mFrom;
        const contentX = rightEdge - m.pillW;
        ctx.globalAlpha = contentAlpha;

        // Glowing swatch dot
        const dotX = pillX + m.padL + 4;
        const dotY = yCenter;
        const aRgb = hexToRgb(activeTheme.haloPrimary);
        const aSecRgb = hexToRgb(activeTheme.haloSecondary);
        const dotGlow = ctx.createRadialGradient(dotX, dotY, 0.5, dotX, dotY, 7.5);
        dotGlow.addColorStop(0, rgba(aRgb, 0.85));
        dotGlow.addColorStop(1, rgba(aRgb, 0));
        ctx.fillStyle = dotGlow;
        ctx.beginPath();
        ctx.arc(dotX, dotY, 7.5, 0, Math.PI * 2);
        ctx.fill();

        const dotGrad = ctx.createLinearGradient(dotX - 4, dotY - 4, dotX + 4, dotY + 4);
        dotGrad.addColorStop(0, activeTheme.swatches[0]);
        dotGrad.addColorStop(1, activeTheme.swatches[1] || activeTheme.swatches[0]);
        ctx.fillStyle = dotGrad;
        ctx.beginPath();
        ctx.arc(dotX, dotY, 3.8, 0, Math.PI * 2);
        ctx.fill();

        // Theme title
        ctx.font = '600 11.5px ' + FONT_UI;
        ctx.fillStyle = '#F8FAFC';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const nameX = contentX + m.padL + m.dotGap;
        ctx.fillText(activeTheme.displayTitle, nameX, yCenter + 0.5);

        // APEX badge
        if (m.isApex) {
          const ax = nameX + m.nameW + m.badgeGap;
          const ay = yCenter - 8.5;
          const ah = 17;
          roundedRectPath(ctx, ax, ay, m.apexW, ah, 8.5);
          const ag = ctx.createLinearGradient(ax, ay, ax + m.apexW, ay + ah);
          ag.addColorStop(0, rgba(aRgb, 0.26));
          ag.addColorStop(1, rgba(aSecRgb, 0.24));
          ctx.fillStyle = ag;
          ctx.fill();
          ctx.strokeStyle = rgba(aSecRgb, 0.72);
          ctx.lineWidth = 0.9;
          ctx.stroke();

          ctx.font = '700 9px ' + FONT_UI;
          ctx.fillStyle = '#FFFDF7';
          ctx.textAlign = 'center';
          ctx.fillText(m.apexText, ax + m.apexW / 2, yCenter + 0.5);
        }
        ctx.restore();
      }

      function drawHeader(fromTheme, toTheme, blendT) {
        const yCenter = 31;
        const leftX = WIN_X;
        const rightX = WIN_X + WIN_W;

        // Prism emblem + Wordmark
        drawPrismLogo(leftX + 14, yCenter, 19);

        ctx.save();
        ctx.font = '700 13px ' + FONT_UI;
        ctx.fillStyle = '#F8FAFC';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const title = 'ORCA PRISM SUITE';
        let curX = leftX + 40;
        for (let i = 0; i < title.length; i++) {
          const ch = title[i];
          ctx.fillText(ch, curX, yCenter + 0.5);
          curX += ctx.measureText(ch).width + (ch === ' ' ? 1.5 : 1.7);
        }

        // Subtle pill: 9 THEMES · 3 APEX · LOSSLESS CDP
        const subText = '9 THEMES · 3 APEX · LOSSLESS CDP';
        ctx.font = '600 9.5px ' + FONT_UI;
        const subW = ctx.measureText(subText).width + 18;
        const subX = curX + 12;
        const subY = yCenter - 10;
        roundedRectPath(ctx, subX, subY, subW, 20, 10);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#9BA3B8';
        ctx.textAlign = 'center';
        ctx.fillText(subText, subX + subW / 2, yCenter + 0.5);
        ctx.restore();

        drawTopThemeBadge(fromTheme, toTheme, rightX, yCenter, blendT);
      }

      function drawWindowBezelAndContent(fromImg, toImg, fromTheme, toTheme, sweepT) {
        const isSweeping = sweepT !== null && sweepT !== undefined;
        const t = isSweeping ? easeInOutCubic(sweepT) : 0;
        const pRgb = lerpRgb(hexToRgb(fromTheme.haloPrimary), hexToRgb(toTheme.haloPrimary), isSweeping ? t : 0);
        const sRgb = lerpRgb(hexToRgb(fromTheme.haloSecondary), hexToRgb(toTheme.haloSecondary), isSweeping ? t : 0);

        // Ambient floating shadow
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.82)';
        ctx.shadowBlur = 34;
        ctx.shadowOffsetY = 14;
        roundedRectPath(ctx, WIN_X, WIN_Y, WIN_W, WIN_H, WIN_R);
        ctx.fillStyle = '#07080D';
        ctx.fill();
        ctx.restore();

        // Clipped UI content
        ctx.save();
        roundedRectPath(ctx, WIN_X, WIN_Y, WIN_W, WIN_H, WIN_R);
        ctx.clip();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        if (!isSweeping) {
          ctx.drawImage(fromImg, WIN_X, WIN_Y, WIN_W, WIN_H);
        } else {
          // Right side: outgoing theme
          ctx.drawImage(fromImg, WIN_X, WIN_Y, WIN_W, WIN_H);

          // Beam line geometry: x(u) = xTop - u * SKEW, u = (y - WIN_Y) / WIN_H
          const margin = 64;
          const xTop = (WIN_X - margin) + t * (WIN_W + SKEW + margin * 2);
          const xBot = xTop - SKEW;

          // Left of beam: incoming theme revealed pixel-for-pixel
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(WIN_X - 4, WIN_Y - 4);
          ctx.lineTo(xTop, WIN_Y - 4);
          ctx.lineTo(xBot, WIN_Y + WIN_H + 4);
          ctx.lineTo(WIN_X - 4, WIN_Y + WIN_H + 4);
          ctx.closePath();
          ctx.clip();
          ctx.drawImage(toImg, WIN_X, WIN_Y, WIN_W, WIN_H);
          ctx.restore();

          // Diagonal Prismatic Optical Light Blade along (xTop, WIN_Y) -> (xBot, WIN_Y + WIN_H)
          const midX = (xTop + xBot) * 0.5;
          const midY = WIN_Y + WIN_H * 0.5;
          const dx = xBot - xTop; // -SKEW
          const dy = WIN_H;
          const len = Math.hypot(dx, dy);
          // Unit normal pointing right (into outgoing side)
          const nx = dy / len;
          const ny = -dx / len;

          const env = Math.sin(Math.PI * clamp(t, 0, 1));
          const bladeAlpha = clamp(0.45 + 0.55 * env, 0, 1);

          const inPrimary = hexToRgb(toTheme.haloPrimary);
          const inSecondary = hexToRgb(toTheme.haloSecondary);
          const outPrimary = hexToRgb(fromTheme.haloPrimary);

          // Wide optical dispersion bloom (54px half-width)
          const halfSpan = 54;
          const g = ctx.createLinearGradient(
            midX - nx * halfSpan, midY - ny * halfSpan,
            midX + nx * halfSpan, midY + ny * halfSpan
          );
          g.addColorStop(0.00, 'rgba(0,0,0,0)');
          g.addColorStop(0.24, rgba(inSecondary, 0.18 * bladeAlpha));
          g.addColorStop(0.38, rgba(inPrimary, 0.42 * bladeAlpha));
          g.addColorStop(0.455, rgba({ r: 165, g: 243, b: 252 }, 0.58 * bladeAlpha));
          g.addColorStop(0.492, rgba({ r: 255, g: 255, b: 255 }, 0.96 * bladeAlpha));
          g.addColorStop(0.508, rgba({ r: 255, g: 255, b: 255 }, 0.96 * bladeAlpha));
          g.addColorStop(0.545, rgba({ r: 253, g: 224, b: 135 }, 0.44 * bladeAlpha));
          g.addColorStop(0.62, rgba(outPrimary, 0.24 * bladeAlpha));
          g.addColorStop(1.00, 'rgba(0,0,0,0)');

          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(xTop - nx * halfSpan, WIN_Y - ny * halfSpan - 20);
          ctx.lineTo(xTop + nx * halfSpan, WIN_Y + ny * halfSpan - 20);
          ctx.lineTo(xBot + nx * halfSpan, WIN_Y + WIN_H + ny * halfSpan + 20);
          ctx.lineTo(xBot - nx * halfSpan, WIN_Y + WIN_H - ny * halfSpan + 20);
          ctx.closePath();
          ctx.fill();

          // Razor-sharp optical core filament
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = rgba({ r: 255, g: 255, b: 255 }, 0.88 * bladeAlpha);
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.moveTo(xTop, WIN_Y - 2);
          ctx.lineTo(xBot, WIN_Y + WIN_H + 2);
          ctx.stroke();
          ctx.restore();
        }

        // Subtle inner top specular glass rim inside clip
        const innerRim = ctx.createLinearGradient(WIN_X, WIN_Y, WIN_X, WIN_Y + 40);
        innerRim.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
        innerRim.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = innerRim;
        ctx.fillRect(WIN_X, WIN_Y, WIN_W, 2);

        ctx.restore();

        // Crisp 1px window glass bezel border
        ctx.save();
        roundedRectPath(ctx, WIN_X + 0.5, WIN_Y + 0.5, WIN_W - 1, WIN_H - 1, WIN_R);
        const bezelGrad = ctx.createLinearGradient(WIN_X, WIN_Y, WIN_X + WIN_W, WIN_Y + WIN_H);
        bezelGrad.addColorStop(0, rgba(pRgb, 0.42));
        bezelGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.16)');
        bezelGrad.addColorStop(1, rgba(sRgb, 0.36));
        ctx.strokeStyle = bezelGrad;
        ctx.lineWidth = 1.1;
        ctx.stroke();

        // Subtle optical glint on bezel intersections during sweep
        if (isSweeping) {
          const margin = 64;
          const xTop = (WIN_X - margin) + t * (WIN_W + SKEW + margin * 2);
          const xBot = xTop - SKEW;
          const glintSpots = [
            { gx: xTop, gy: WIN_Y },
            { gx: xBot, gy: WIN_Y + WIN_H },
          ];
          for (const sp of glintSpots) {
            if (sp.gx >= WIN_X - 8 && sp.gx <= WIN_X + WIN_W + 8) {
              const gg = ctx.createRadialGradient(sp.gx, sp.gy, 0, sp.gx, sp.gy, 20);
              gg.addColorStop(0, 'rgba(255, 255, 255, 0.68)');
              gg.addColorStop(0.35, rgba(hexToRgb(toTheme.haloPrimary), 0.38));
              gg.addColorStop(1, 'rgba(255, 255, 255, 0)');
              ctx.globalCompositeOperation = 'screen';
              ctx.fillStyle = gg;
              ctx.beginPath();
              ctx.arc(sp.gx, sp.gy, 20, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
        ctx.restore();
      }

      function drawDockHighlightPill(dockX, dockY, dockH, padX, slotW, floatIdx, pillC1, pillC2, alpha) {
        if (alpha <= 0.01) return;
        const hlX = dockX + padX + floatIdx * slotW + 2;
        const hlY = dockY + 3.5;
        const hlW = slotW - 4;
        const hlH = dockH - 7;

        ctx.save();
        ctx.globalAlpha = alpha;
        roundedRectPath(ctx, hlX, hlY, hlW, hlH, 13.5);
        const hlFill = ctx.createLinearGradient(hlX, hlY, hlX + hlW, hlY + hlH);
        hlFill.addColorStop(0, rgba(pillC1, 0.24));
        hlFill.addColorStop(1, rgba(pillC2, 0.20));
        ctx.fillStyle = hlFill;
        ctx.fill();

        const hlStroke = ctx.createLinearGradient(hlX, hlY, hlX + hlW, hlY);
        hlStroke.addColorStop(0, rgba(pillC1, 0.78));
        hlStroke.addColorStop(1, rgba(pillC2, 0.68));
        ctx.strokeStyle = hlStroke;
        ctx.lineWidth = 1.0;
        ctx.stroke();
        ctx.restore();
      }

      function drawSpectrumDock(fromIdx, toIdx, blendT) {
        const dockW = 964;
        const dockH = 34;
        const dockX = Math.round((W - dockW) / 2);
        const dockY = 592;
        const count = THEMES.length;
        const padX = 6;
        const slotW = (dockW - padX * 2) / count;
        const isWrap = fromIdx === count - 1 && toIdx === 0 && blendT > 0;

        // Dock outer glow + frosted obsidian pill
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
        ctx.shadowBlur = 16;
        ctx.shadowOffsetY = 4;
        roundedRectPath(ctx, dockX, dockY, dockW, dockH, 17);
        ctx.fillStyle = 'rgba(12, 14, 22, 0.90)';
        ctx.fill();
        ctx.restore();

        roundedRectPath(ctx, dockX + 0.5, dockY + 0.5, dockW - 1, dockH - 1, 16.5);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
        ctx.lineWidth = 1;
        ctx.stroke();

        const activeFloatIdx = isWrap ? fromIdx : fromIdx + (toIdx - fromIdx) * blendT;

        if (isWrap) {
          const outT = THEMES[fromIdx];
          const inT = THEMES[toIdx];
          const outAlpha = clamp(1 - blendT / 0.45, 0, 1);
          const inAlpha = clamp((blendT - 0.45) / 0.55, 0, 1);
          drawDockHighlightPill(
            dockX, dockY, dockH, padX, slotW, fromIdx,
            hexToRgb(outT.haloPrimary), hexToRgb(outT.haloSecondary), outAlpha
          );
          drawDockHighlightPill(
            dockX, dockY, dockH, padX, slotW, toIdx,
            hexToRgb(inT.haloPrimary), hexToRgb(inT.haloSecondary), inAlpha
          );
        } else {
          const i0 = clamp(Math.floor(activeFloatIdx), 0, count - 1);
          const i1 = clamp(Math.ceil(activeFloatIdx), 0, count - 1);
          const frac = clamp(activeFloatIdx - i0, 0, 1);
          const t0 = THEMES[i0];
          const t1 = THEMES[i1];
          const pillC1 = lerpRgb(hexToRgb(t0.haloPrimary), hexToRgb(t1.haloPrimary), frac);
          const pillC2 = lerpRgb(hexToRgb(t0.haloSecondary), hexToRgb(t1.haloSecondary), frac);
          drawDockHighlightPill(dockX, dockY, dockH, padX, slotW, activeFloatIdx, pillC1, pillC2, 1);
        }

        // Draw all 9 theme swatches & labels
        for (let i = 0; i < count; i++) {
          const th = THEMES[i];
          const sx = dockX + padX + i * slotW;
          const cy = dockY + dockH / 2;
          let act = 0;
          if (isWrap) {
            if (i === fromIdx) act = clamp(1 - blendT / 0.45, 0, 1);
            else if (i === toIdx) act = clamp((blendT - 0.45) / 0.55, 0, 1);
          } else {
            act = clamp(1 - Math.abs(activeFloatIdx - i), 0, 1);
          }

          ctx.save();
          ctx.font = (act > 0.5 ? '600' : '500') + ' 10.2px ' + FONT_UI;
          const labelW = ctx.measureText(th.dockLabel).width;
          const dotSize = 6.5;
          const gap = 5.5;
          const totalW = dotSize + gap + labelW;
          const startX = sx + (slotW - totalW) / 2;
          const dotCx = startX + dotSize / 2;

          if (act > 0.08) {
            const dg = ctx.createRadialGradient(dotCx, cy, 0.5, dotCx, cy, 7.5);
            dg.addColorStop(0, rgba(hexToRgb(th.haloPrimary), 0.75 * act));
            dg.addColorStop(1, rgba(hexToRgb(th.haloPrimary), 0));
            ctx.fillStyle = dg;
            ctx.beginPath();
            ctx.arc(dotCx, cy, 7.5, 0, Math.PI * 2);
            ctx.fill();
          }

          const swatchGrad = ctx.createLinearGradient(dotCx - 3.5, cy - 3.5, dotCx + 3.5, cy + 3.5);
          swatchGrad.addColorStop(0, th.swatches[0]);
          swatchGrad.addColorStop(1, th.swatches[1] || th.swatches[0]);
          ctx.fillStyle = swatchGrad;
          ctx.globalAlpha = 0.65 + 0.35 * act;
          ctx.beginPath();
          ctx.arc(dotCx, cy, 3.3, 0, Math.PI * 2);
          ctx.fill();

          const textRgb = lerpRgb({ r: 138, g: 146, b: 168 }, { r: 248, g: 250, b: 252 }, act);
          ctx.fillStyle = rgba(textRgb, 1);
          ctx.globalAlpha = 1;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(th.dockLabel, startX + dotSize + gap, cy + 0.5);
          ctx.restore();
        }
      }

      window.__renderBannerFrame = function (spec) {
        const fromTheme = THEMES[spec.fromIdx];
        const toTheme = THEMES[spec.toIdx];
        const fromImg = loadedImages.get(spec.fromShot);
        const toImg = spec.toShot ? loadedImages.get(spec.toShot) : fromImg;
        if (!fromImg || !toImg) {
          throw new Error('Missing image for frame: ' + JSON.stringify(spec));
        }

        const isSweeping = spec.sweepT !== null && spec.sweepT !== undefined;
        const blendT = isSweeping ? easeInOutCubic(spec.sweepT) : 0;

        drawBackdropAndHalo(fromTheme, toTheme, spec.sweepT);
        drawHeader(fromTheme, toTheme, blendT);
        drawWindowBezelAndContent(fromImg, toImg, fromTheme, toTheme, spec.sweepT);

        drawSpectrumDock(spec.fromIdx, spec.toIdx, isSweeping ? blendT : 0);

        return canvas.toDataURL('image/png');
      };
    })();
  </script>
</body>
</html>`;
}

async function captureRetinaPng(session, outPath) {
  const res = await session.send('Page.captureScreenshot', { format: 'png' }, 15000);
  fs.writeFileSync(outPath, Buffer.from(res.data, 'base64'));
}

async function main() {
  ensureFfmpeg();
  const chromeBin = findChromeBinary();
  const catalog = loadThemesCatalog();
  assert.ok(catalog.themes.length === 9, `Expected 9 built-in themes, got ${catalog.themes.length}`);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orca-prism-banner-gif-'));
  const profileDir = path.join(tmpDir, 'chrome-profile');
  const rendererDir = path.join(tmpDir, 'out', 'renderer');
  const iconsDir = path.join(tmpDir, 'icons');
  const shotsDir = path.join(tmpDir, 'shots');
  const framesDir = path.join(tmpDir, 'frames');
  fs.mkdirSync(profileDir, { recursive: true });
  fs.mkdirSync(rendererDir, { recursive: true });
  fs.mkdirSync(shotsDir, { recursive: true });
  fs.mkdirSync(framesDir, { recursive: true });

  const fixturePath = path.join(rendererDir, 'index.html');
  fs.writeFileSync(fixturePath, buildShowcaseFixtureHtml(), 'utf8');
  const fixtureUrl = `file://${fixturePath}`;

  console.log('[banner-gif] Launching isolated Headless Chrome...');
  const chrome = spawn(
    chromeBin,
    [
      '--headless=new',
      '--lang=en-US',
      '--remote-debugging-port=0',
      `--user-data-dir=${profileDir}`,
      `--window-size=${CAPTURE_VIEWPORT.width},${CAPTURE_VIEWPORT.height}`,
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
      width: CAPTURE_VIEWPORT.width,
      height: CAPTURE_VIEWPORT.height,
      deviceScaleFactor: CAPTURE_VIEWPORT.deviceScaleFactor,
      mobile: false,
    });

    const bundle = buildInjectBundle(
      {
        ...DEFAULT_CONFIG,
        theme: 'warhammer-chaos',
        autoCheckUpdates: true,
      },
      {
        rootDir: REPO_ROOT,
        iconsDir,
        appVersion: '1.4.0',
        updateState: {
          schemaVersion: 1,
          status: 'up-to-date',
          currentVersion: '1.4.0',
          latestVersion: '1.4.0',
          hasUpdate: false,
          notes: '',
          releaseUrl: 'https://github.com/Fishkiller111/orca-prism-suite/releases/tag/v1.4.0',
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
    await sleep(360);

    // Populate real streaming telemetry so pulse bar shows measured tok/s
    await simulateRealisticStreamingTurns(session);

    // Phase 1: Capture real rendered theme UI frames (including multi-frame live motion for flagships)
    const themeShots = new Map();
    const allShotFiles = [];

    for (const item of THEME_CHOREOGRAPHY) {
      await session.evaluate(`window.__orcaPrism.applyTheme(${JSON.stringify(item.id)})`);
      await sleep(item.settleMs);
      await exciteBackdropWave(session);
      // Let any click strike dissipate slightly on flagships so UI stays ultra-clean while ASCII matrix glows
      if (item.tier === 'flagship') {
        await sleep(520);
      } else {
        await sleep(80);
      }

      const files = [];
      for (let f = 0; f < item.liveFrames; f++) {
        const fname = `${item.id}_${String(f).padStart(2, '0')}.png`;
        await captureRetinaPng(session, path.join(shotsDir, fname));
        files.push(fname);
        allShotFiles.push(fname);
        if (f + 1 < item.liveFrames) {
          await sleep(item.liveIntervalMs);
        }
      }
      themeShots.set(item.id, files);
      console.log(`[banner-gif] Captured ${files.length} retina frame(s) for ${item.id}`);
    }

    // Phase 2: Switch to 1200x640 Canvas 2D compositor (same-origin localhost HTTP avoids file:// canvas taint)
    const compositorHtml = buildCompositorHtml(THEME_CHOREOGRAPHY, '/shots');
    const server = http.createServer((req, res) => {
      const reqPath = (req.url || '/').split('?')[0];
      if (reqPath === '/' || reqPath === '/compositor.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(compositorHtml);
        return;
      }
      if (reqPath.startsWith('/shots/')) {
        const fname = path.basename(reqPath.slice('/shots/'.length));
        const fpath = path.join(shotsDir, fname);
        if (fs.existsSync(fpath)) {
          res.writeHead(200, { 'Content-Type': 'image/png' });
          fs.createReadStream(fpath).pipe(res);
          return;
        }
      }
      res.writeHead(404);
      res.end('Not found');
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const serverAddr = server.address();
    const compositorUrl = `http://127.0.0.1:${serverAddr.port}/compositor.html`;

    try {
      await session.send('Emulation.setDeviceMetricsOverride', {
        width: BANNER_W,
        height: BANNER_H,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await session.send('Page.navigate', { url: compositorUrl });
      await sleep(350);

      const loadedCount = await session.evaluate(`window.__loadAllShots(${JSON.stringify(allShotFiles)})`, {
        awaitPromise: true,
      });
      assert.equal(loadedCount, allShotFiles.length, 'All captured shots must load in compositor');

      // Build exact frame timeline with variable durations
      const timeline = [];
      for (let idx = 0; idx < THEME_CHOREOGRAPHY.length; idx++) {
        const curr = THEME_CHOREOGRAPHY[idx];
        const nextIdx = (idx + 1) % THEME_CHOREOGRAPHY.length;
        const next = THEME_CHOREOGRAPHY[nextIdx];
        const currShots = themeShots.get(curr.id);
        const nextShots = themeShots.get(next.id);

        if (curr.liveFrames > 1) {
          // Exact 0.04s multiples for 25fps GIF grid alignment
          const round04 = (sec) => Math.max(0.08, Math.round(sec / 0.04) * 0.04);
          const midCount = curr.liveFrames - 2;
          const firstHold = idx === 0 ? 0.36 : 0.44;
          const lastHold = idx === 0 ? 0.28 : (midCount > 0 ? 0.44 : 0.80);
          const midDur = midCount > 0 ? round04((curr.dwellSec - firstHold - lastHold) / midCount) : 0.24;
          for (let f = 0; f < curr.liveFrames; f++) {
            const dur = f === 0 ? firstHold : f === curr.liveFrames - 1 ? lastHold : midDur;
            timeline.push({
              fromIdx: idx,
              toIdx: idx,
              fromShot: currShots[f],
              toShot: null,
              sweepT: null,
              duration: dur,
            });
          }
        } else {
          timeline.push({
            fromIdx: idx,
            toIdx: idx,
            fromShot: currShots[0],
            toShot: null,
            sweepT: null,
            duration: curr.dwellSec,
          });
        }

        // Diagonal Prismatic Optical Beam Sweep (25 fps = exact 0.04s per frame)
        const sweepCount = curr.sweepFrames;
        const fromExitShot = currShots[currShots.length - 1];
        const toEntryShot = nextShots[0];
        for (let s = 1; s <= sweepCount; s++) {
          const sweepT = s / (sweepCount + 1);
          timeline.push({
            fromIdx: idx,
            toIdx: nextIdx,
            fromShot: fromExitShot,
            toShot: toEntryShot,
            sweepT,
            duration: 0.04,
          });
        }
      }

      console.log(`[banner-gif] Compositing ${timeline.length} timeline frames at ${BANNER_W}x${BANNER_H}...`);
      const concatLines = ['ffconcat version 1.0'];
      for (let i = 0; i < timeline.length; i++) {
        const spec = timeline[i];
        const dataUrl = await session.evaluate(`window.__renderBannerFrame(${JSON.stringify(spec)})`);
        const b64 = dataUrl.slice('data:image/png;base64,'.length);
        const frameName = `frame_${String(i).padStart(4, '0')}.png`;
        fs.writeFileSync(path.join(framesDir, frameName), Buffer.from(b64, 'base64'));
        concatLines.push(`file '${frameName}'`);
        if (i + 1 < timeline.length) {
          concatLines.push(`duration ${spec.duration.toFixed(2)}`);
        }
      }

      const concatPath = path.join(framesDir, 'concat.txt');
      fs.writeFileSync(concatPath, `${concatLines.join('\n')}\n`, 'utf8');

      // Phase 3: Two-pass FFmpeg palettegen + paletteuse (benchmark bayer_scale=2 vs sierra2_4a)
      const palettePath = path.join(tmpDir, 'palette.png');
      execFileSync(
        'ffmpeg',
        [
          '-y',
          '-loglevel',
          'error',
          '-f',
          'concat',
          '-safe',
          '0',
          '-i',
          concatPath,
          '-vf',
          'palettegen=stats_mode=diff:max_colors=256',
          palettePath,
        ],
        { stdio: 'inherit' }
      );

      const candidateBayer = path.join(tmpDir, 'banner-bayer2.gif');
      execFileSync(
        'ffmpeg',
        [
          '-y',
          '-loglevel',
          'error',
          '-f',
          'concat',
          '-safe',
          '0',
          '-i',
          concatPath,
          '-i',
          palettePath,
          '-lavfi',
          'paletteuse=dither=bayer:bayer_scale=2:diff_mode=rectangle',
          '-vsync',
          'vfr',
          '-loop',
          '0',
          candidateBayer,
        ],
        { stdio: 'inherit' }
      );

      const candidateBayer3 = path.join(tmpDir, 'banner-bayer3.gif');
      execFileSync(
        'ffmpeg',
        [
          '-y',
          '-loglevel',
          'error',
          '-f',
          'concat',
          '-safe',
          '0',
          '-i',
          concatPath,
          '-i',
          palettePath,
          '-lavfi',
          'paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle',
          '-vsync',
          'vfr',
          '-loop',
          '0',
          candidateBayer3,
        ],
        { stdio: 'inherit' }
      );

      const b2Size = fs.statSync(candidateBayer).size;
      const b3Size = fs.statSync(candidateBayer3).size;
      console.log(`[banner-gif] Candidate sizes -> bayer_scale=2: ${(b2Size / 1048576).toFixed(2)} MB, bayer_scale=3: ${(b3Size / 1048576).toFixed(2)} MB`);

      const preferredMaxBytes = 4.25 * 1024 * 1024;
      const chosen = b2Size <= preferredMaxBytes ? candidateBayer : (b3Size <= HARD_MAX_BYTES ? candidateBayer3 : candidateBayer);
      fs.mkdirSync(path.dirname(OUT_GIF_PATH), { recursive: true });
      fs.copyFileSync(chosen, OUT_GIF_PATH);
    } finally {
      server.close();
    }

    const bytes = fs.statSync(OUT_GIF_PATH).size;
    const mb = (bytes / (1024 * 1024)).toFixed(2);
    console.log(`[banner-gif] Encoded ${path.relative(REPO_ROOT, OUT_GIF_PATH)}: ${mb} MB (${bytes} bytes)`);
    assert.ok(bytes > 100_000, 'GIF must not be trivially empty');
    assert.ok(bytes <= HARD_MAX_BYTES, `GIF exceeds 4.5 MB cap: ${mb} MB`);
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

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error('[banner-gif] FAILED:', err);
    process.exit(1);
  });
}
