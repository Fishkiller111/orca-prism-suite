/*
 * Orca Prism Suite — Theme App Icon Exporter, Pure-JS .ico Builder & Wrapper Icon Sync
 * Pure Node ESM (zero external npm deps). Exports per-theme PNGs (and 256x256 .ico on Windows)
 * into the app support icons directory, updates Orca Prism.app's AppIcon.icns on macOS,
 * and updates Windows .lnk shortcut icons via WScript.Shell + SHChangeNotify.
 * Licensed under GPL-3.0-only (see LICENSE and NOTICE).
 */
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import zlib from 'node:zlib';
import { getDefaultOrcaPortFile } from './cdp-client.mjs';
import { getAppSupportDir, getIconsDir } from './config.mjs';

const execFileAsync = promisify(execFile);
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

export function readPngDimensions(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input || []);
  if (buf.length < 33 || !buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error('Invalid PNG signature');
  }
  const ihdrLen = buf.readUInt32BE(8);
  const ihdrType = buf.toString('ascii', 12, 16);
  if (ihdrType !== 'IHDR' || ihdrLen < 13) {
    throw new Error('Invalid PNG IHDR chunk');
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const bitDepth = buf[24];
  const colorType = buf[25];
  const compression = buf[26];
  const filter = buf[27];
  const interlace = buf[28];
  if (width <= 0 || height <= 0) {
    throw new Error(`Invalid PNG dimensions: ${width}x${height}`);
  }
  return { width, height, bitDepth, colorType, compression, filter, interlace };
}

function resizePngToMax256PureJs(pngBuffer, targetSize = 256) {
  const meta = readPngDimensions(pngBuffer);
  if (meta.width <= targetSize && meta.height <= targetSize) {
    return pngBuffer;
  }
  if (meta.bitDepth !== 8 || (meta.colorType !== 6 && meta.colorType !== 2) || meta.interlace !== 0) {
    throw new Error(`Unsupported PNG format for pure-JS resize (bitDepth=${meta.bitDepth}, colorType=${meta.colorType}, interlace=${meta.interlace})`);
  }

  let offset = 8;
  const idatChunks = [];
  while (offset + 8 <= pngBuffer.length) {
    const len = pngBuffer.readUInt32BE(offset);
    const type = pngBuffer.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + len;
    if (dataEnd + 4 > pngBuffer.length) break;
    if (type === 'IDAT') {
      idatChunks.push(pngBuffer.subarray(dataStart, dataEnd));
    } else if (type === 'IEND') {
      break;
    }
    offset = dataEnd + 4;
  }

  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const bpp = meta.colorType === 6 ? 4 : 3;
  const srcStride = meta.width * bpp;
  const srcRgba = new Uint8Array(meta.width * meta.height * 4);
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };

  let inPos = 0;
  for (let y = 0; y < meta.height; y += 1) {
    const filter = raw[inPos++];
    const rowStart = y * meta.width * 4;
    const prevRowStart = (y - 1) * meta.width * 4;
    for (let x = 0; x < srcStride; x += 1) {
      const val = raw[inPos++];
      const pxIdx = Math.floor(x / bpp);
      const ch = x % bpp;
      const a = x >= bpp ? srcRgba[rowStart + (pxIdx - 1) * 4 + ch] : 0;
      const b = y > 0 ? srcRgba[prevRowStart + pxIdx * 4 + ch] : 0;
      const c = y > 0 && x >= bpp ? srcRgba[prevRowStart + (pxIdx - 1) * 4 + ch] : 0;
      let recon = val;
      if (filter === 1) recon = (val + a) & 255;
      else if (filter === 2) recon = (val + b) & 255;
      else if (filter === 3) recon = (val + ((a + b) >> 1)) & 255;
      else if (filter === 4) recon = (val + paeth(a, b, c)) & 255;
      srcRgba[rowStart + pxIdx * 4 + ch] = recon;
    }
    if (bpp === 3) {
      for (let px = 0; px < meta.width; px += 1) {
        srcRgba[rowStart + px * 4 + 3] = 255;
      }
    }
  }

  const scale = Math.min(targetSize / meta.width, targetSize / meta.height);
  const dstW = Math.max(1, Math.min(targetSize, Math.round(meta.width * scale)));
  const dstH = Math.max(1, Math.min(targetSize, Math.round(meta.height * scale)));
  const dstRowBytes = 1 + dstW * 4;
  const dstRaw = Buffer.alloc(dstH * dstRowBytes);

  // Area/bilinear downsample
  for (let dy = 0; dy < dstH; dy += 1) {
    const sy0 = (dy * meta.height) / dstH;
    const sy1 = ((dy + 1) * meta.height) / dstH;
    const iy0 = Math.floor(sy0);
    const iy1 = Math.min(meta.height - 1, Math.ceil(sy1) - 1);
    const outRow = dy * dstRowBytes;
    dstRaw[outRow] = 0; // filter None

    for (let dx = 0; dx < dstW; dx += 1) {
      const sx0 = (dx * meta.width) / dstW;
      const sx1 = ((dx + 1) * meta.width) / dstW;
      const ix0 = Math.floor(sx0);
      const ix1 = Math.min(meta.width - 1, Math.ceil(sx1) - 1);

      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let weightSum = 0;
      for (let sy = iy0; sy <= iy1; sy += 1) {
        const wy = Math.min(sy + 1, sy1) - Math.max(sy, sy0);
        if (wy <= 0) continue;
        for (let sx = ix0; sx <= ix1; sx += 1) {
          const wx = Math.min(sx + 1, sx1) - Math.max(sx, sx0);
          const w = wx * wy;
          if (w <= 0) continue;
          const idx = (sy * meta.width + sx) * 4;
          r += srcRgba[idx] * w;
          g += srcRgba[idx + 1] * w;
          b += srcRgba[idx + 2] * w;
          a += srcRgba[idx + 3] * w;
          weightSum += w;
        }
      }
      const inv = weightSum > 0 ? 1 / weightSum : 1;
      const dstIdx = outRow + 1 + dx * 4;
      dstRaw[dstIdx] = Math.min(255, Math.max(0, Math.round(r * inv)));
      dstRaw[dstIdx + 1] = Math.min(255, Math.max(0, Math.round(g * inv)));
      dstRaw[dstIdx + 2] = Math.min(255, Math.max(0, Math.round(b * inv)));
      dstRaw[dstIdx + 3] = Math.min(255, Math.max(0, Math.round(a * inv)));
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(dstW, 0);
  ihdr.writeUInt32BE(dstH, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(dstRaw, { level: 6 });
  return Buffer.concat([
    PNG_SIGNATURE,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', compressed),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}

export function encodePngToIcoBuffer(pngInput) {
  const pngBuffer = Buffer.isBuffer(pngInput) ? pngInput : Buffer.from(pngInput || []);
  const { width, height } = readPngDimensions(pngBuffer);
  if (width > 256 || height > 256) {
    throw new Error(`PNG dimensions ${width}x${height} exceed ICO maximum 256x256`);
  }

  const header = Buffer.alloc(22);
  // ICONDIR (6 bytes)
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Type = 1 (ICO)
  header.writeUInt16LE(1, 4); // Count = 1
  // ICONDIRENTRY (16 bytes)
  header[6] = width === 256 ? 0 : width;
  header[7] = height === 256 ? 0 : height;
  header[8] = 0; // ColorCount
  header[9] = 0; // Reserved
  header.writeUInt16LE(1, 10); // Planes
  header.writeUInt16LE(32, 12); // BitCount
  header.writeUInt32LE(pngBuffer.length, 14); // BytesInRes
  header.writeUInt32LE(22, 18); // ImageOffset

  return Buffer.concat([header, pngBuffer]);
}

export async function ensurePngMax256Buffer(pngInput, { srcPath = null } = {}) {
  const pngBuffer = Buffer.isBuffer(pngInput) ? pngInput : Buffer.from(pngInput || []);
  const { width, height } = readPngDimensions(pngBuffer);
  if (width <= 256 && height <= 256) {
    return pngBuffer;
  }
  try {
    return resizePngToMax256PureJs(pngBuffer, 256);
  } catch (pureErr) {
    if (process.platform === 'darwin' && srcPath && fs.existsSync(srcPath)) {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orca-prism-png256-'));
      try {
        const outPng = path.join(tmpDir, 'icon256.png');
        await execFileAsync('sips', ['-z', '256', '256', srcPath, '--out', outPng], { timeout: 10000 });
        return fs.readFileSync(outPng);
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    }
    if (process.platform === 'win32' && srcPath && fs.existsSync(srcPath)) {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orca-prism-png256-'));
      try {
        const outPng = path.join(tmpDir, 'icon256.png');
        const psSrc = path.resolve(srcPath).replace(/'/g, "''");
        const psOut = outPng.replace(/'/g, "''");
        const ps = [
          'Add-Type -AssemblyName System.Drawing',
          `$src = [System.Drawing.Image]::FromFile('${psSrc}')`,
          '$bmp = New-Object System.Drawing.Bitmap(256, 256)',
          '$g = [System.Drawing.Graphics]::FromImage($bmp)',
          '$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic',
          '$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality',
          '$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality',
          '$g.DrawImage($src, 0, 0, 256, 256)',
          `$bmp.Save('${psOut}', [System.Drawing.Imaging.ImageFormat]::Png)`,
          '$g.Dispose(); $bmp.Dispose(); $src.Dispose()',
        ].join('; ');
        await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', ps], {
          timeout: 15000,
          windowsHide: true,
        });
        return fs.readFileSync(outPng);
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    }
    throw pureErr;
  }
}

export async function buildIcoFromPngBuffer(pngInput, { srcPath = null } = {}) {
  const png256 = await ensurePngMax256Buffer(pngInput, { srcPath });
  return encodePngToIcoBuffer(png256);
}

function writeBufferAtomicIfChanged(destPath, buf) {
  if (fs.existsSync(destPath)) {
    try {
      const existing = fs.readFileSync(destPath);
      if (existing.equals(buf)) return false;
    } catch {}
  }
  const dir = path.dirname(destPath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = path.join(
    dir,
    `.${path.basename(destPath)}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`
  );
  try {
    fs.writeFileSync(tmpPath, buf);
    fs.renameSync(tmpPath, destPath);
    return true;
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.rmSync(tmpPath, { force: true });
    } catch {}
    throw err;
  }
}

export async function convertPngToIcoFile(pngPath, icoPath) {
  const pngBuf = fs.readFileSync(pngPath);
  const icoBuf = await buildIcoFromPngBuffer(pngBuf, { srcPath: pngPath });
  const updated = writeBufferAtomicIfChanged(icoPath, icoBuf);
  return { ok: true, updated, icoPath, size: icoBuf.length };
}

export function convertPngToIcoFileSync(pngPath, icoPath) {
  const pngBuf = fs.readFileSync(pngPath);
  const { width, height } = readPngDimensions(pngBuf);
  const png256 = width <= 256 && height <= 256 ? pngBuf : resizePngToMax256PureJs(pngBuf, 256);
  const icoBuf = encodePngToIcoBuffer(png256);
  const updated = writeBufferAtomicIfChanged(icoPath, icoBuf);
  return { ok: true, updated, icoPath, size: icoBuf.length };
}

function filesMatchByteExact(aPath, bPath) {
  try {
    const aBuf = fs.readFileSync(aPath);
    const bBuf = fs.readFileSync(bPath);
    return aBuf.equals(bBuf);
  } catch {
    return false;
  }
}

function atomicCopyFileIfChanged(srcPath, destPath, { compareBytesOnSameSize = false } = {}) {
  const srcStat = fs.statSync(srcPath);
  if (!srcStat.isFile()) return false;

  if (fs.existsSync(destPath)) {
    try {
      const destStat = fs.statSync(destPath);
      if (destStat.isFile() && destStat.size === srcStat.size) {
        if (compareBytesOnSameSize) {
          if (filesMatchByteExact(srcPath, destPath)) return false;
        } else if (Math.abs(destStat.mtimeMs - srcStat.mtimeMs) < 2) {
          return false;
        }
      }
    } catch {}
  }

  const dir = path.dirname(destPath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = path.join(
    dir,
    `.${path.basename(destPath)}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`
  );
  try {
    fs.copyFileSync(srcPath, tmpPath);
    try {
      fs.utimesSync(tmpPath, srcStat.atime, srcStat.mtime);
    } catch {}
    fs.renameSync(tmpPath, destPath);
    return true;
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.rmSync(tmpPath, { force: true });
    } catch {}
    throw err;
  }
}

export function syncExportedThemeIcons({
  catalogEntries = [],
  activeThemeId = 'obsidian',
  iconsDir = getIconsDir(),
  exportIco = process.platform === 'win32',
} = {}) {
  const targetDir = path.resolve(iconsDir || getIconsDir());
  fs.mkdirSync(targetDir, { recursive: true });

  let exportedCount = 0;
  const exportedById = new Map();
  const exportedIcoById = new Map();

  for (const entry of Array.isArray(catalogEntries) ? catalogEntries : []) {
    if (!entry || !entry.id || !entry.appIconPath) continue;
    const srcPath = entry.appIconPath;
    if (path.extname(srcPath).toLowerCase() !== '.png') continue;
    try {
      if (!fs.existsSync(srcPath) || !fs.statSync(srcPath).isFile()) continue;
      const destPath = path.join(targetDir, `${entry.id}.png`);
      atomicCopyFileIfChanged(srcPath, destPath);
      exportedById.set(entry.id, destPath);
      exportedCount += 1;
      if (exportIco) {
        try {
          const icoDest = path.join(targetDir, `${entry.id}.ico`);
          convertPngToIcoFileSync(destPath, icoDest);
          exportedIcoById.set(entry.id, icoDest);
        } catch {}
      }
    } catch {}
  }

  const activeSourcePath = exportedById.get(activeThemeId) || null;
  let activeIconPath = activeSourcePath;
  let activeIcoPath = exportedIcoById.get(activeThemeId) || null;
  if (activeSourcePath && fs.existsSync(activeSourcePath)) {
    const currentDest = path.join(targetDir, 'current.png');
    try {
      atomicCopyFileIfChanged(activeSourcePath, currentDest, { compareBytesOnSameSize: true });
    } catch {}
    if (exportIco) {
      try {
        if (!activeIcoPath || !fs.existsSync(activeIcoPath)) {
          activeIcoPath = path.join(targetDir, `${activeThemeId}.ico`);
          convertPngToIcoFileSync(activeSourcePath, activeIcoPath);
        }
        const currentIcoDest = path.join(targetDir, 'current.ico');
        atomicCopyFileIfChanged(activeIcoPath, currentIcoDest, { compareBytesOnSameSize: true });
      } catch {}
    }
  } else {
    activeIconPath = null;
    activeIcoPath = null;
  }

  return {
    iconsDir: targetDir,
    exportedCount,
    activeIconPath,
    activeIcoPath,
  };
}

function isDirWritable(dirPath) {
  try {
    if (!fs.existsSync(dirPath) || !fs.statSync(dirPath).isDirectory()) return false;
    fs.accessSync(dirPath, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

export function getDefaultWrapperBundlePath({
  env = process.env,
  homeDir = os.homedir(),
  systemApplicationsDir = '/Applications',
} = {}) {
  const explicitBundle = typeof env?.ORCA_PRISM_APP_BUNDLE === 'string' ? env.ORCA_PRISM_APP_BUNDLE.trim() : '';
  if (explicitBundle) {
    const resolvedBundle = path.resolve(explicitBundle);
    if (isDirWritable(path.join(resolvedBundle, 'Contents', 'Resources'))) {
      return resolvedBundle;
    }
  }

  const explicitDir = typeof env?.ORCA_PRISM_APP_DIR === 'string' ? env.ORCA_PRISM_APP_DIR.trim() : '';
  if (explicitDir) {
    return path.join(path.resolve(explicitDir), 'Orca Prism.app');
  }

  const systemBundle = path.join(systemApplicationsDir, 'Orca Prism.app');
  if (isDirWritable(path.join(systemBundle, 'Contents', 'Resources'))) {
    return systemBundle;
  }

  return path.join(homeDir, 'Applications', 'Orca Prism.app');
}

function writeFileAtomic(destPath, content, encoding = 'utf8') {
  const dir = path.dirname(destPath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = path.join(
    dir,
    `.${path.basename(destPath)}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`
  );
  try {
    fs.writeFileSync(tmpPath, content, encoding);
    fs.renameSync(tmpPath, destPath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.rmSync(tmpPath, { force: true });
    } catch {}
    throw err;
  }
}

export async function syncWrapperAppIcon({ iconPngPath, appBundlePath } = {}) {
  const targetBundle = appBundlePath ? path.resolve(appBundlePath) : getDefaultWrapperBundlePath();
  const resourcesDir = path.join(targetBundle, 'Contents', 'Resources');
  const icnsPath = path.join(resourcesDir, 'AppIcon.icns');
  const shaFilePath = path.join(resourcesDir, 'AppIcon.sha256');

  try {
    if (process.platform !== 'darwin') {
      return { ok: false, updated: false, icnsPath, reason: 'not-darwin' };
    }
    if (!iconPngPath || typeof iconPngPath !== 'string' || path.extname(iconPngPath).toLowerCase() !== '.png') {
      return { ok: false, updated: false, icnsPath, reason: 'invalid-png-path' };
    }
    if (!fs.existsSync(iconPngPath) || !fs.statSync(iconPngPath).isFile()) {
      return { ok: false, updated: false, icnsPath, reason: 'png-not-found' };
    }
    if (!fs.existsSync(resourcesDir) || !fs.statSync(resourcesDir).isDirectory()) {
      return { ok: false, updated: false, icnsPath, reason: 'app-bundle-not-found' };
    }

    const pngHash = crypto.createHash('sha256').update(fs.readFileSync(iconPngPath)).digest('hex');
    const statePath = path.join(path.dirname(path.resolve(iconPngPath)), '.wrapper-icon-state.json');

    let icnsStat = null;
    try {
      const st = fs.statSync(icnsPath);
      if (st.isFile() && st.size > 0) icnsStat = st;
    } catch {}

    let bundleSha = '';
    try {
      bundleSha = fs.readFileSync(shaFilePath, 'utf8').trim();
    } catch {}

    let stateMap = {};
    try {
      const parsed = JSON.parse(fs.readFileSync(statePath, 'utf8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        stateMap = parsed;
      }
    } catch {}
    const stateEntry = stateMap[targetBundle];

    const shaMatches = Boolean(bundleSha && bundleSha === pngHash);
    const stateMatches = Boolean(
      !bundleSha &&
      stateEntry &&
      stateEntry.pngHash === pngHash &&
      icnsStat &&
      stateEntry.icnsSize === icnsStat.size &&
      Math.abs(icnsStat.mtimeMs - Number(stateEntry.icnsMtimeMs)) < 2000
    );

    if (icnsStat && (shaMatches || stateMatches)) {
      return {
        ok: true,
        updated: false,
        skipped: true,
        reason: 'up-to-date',
        appBundlePath: targetBundle,
        icnsPath,
      };
    }

    try {
      await execFileAsync('which', ['sips'], { timeout: 3000 });
      await execFileAsync('which', ['iconutil'], { timeout: 3000 });
    } catch {
      return { ok: false, updated: false, icnsPath, reason: 'sips-or-iconutil-missing' };
    }

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orca-prism-icns-'));
    const tmpResourcesIcns = path.join(
      resourcesDir,
      `.AppIcon.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.icns.tmp`
    );
    try {
      const iconsetDir = path.join(tmpDir, 'AppIcon.iconset');
      fs.mkdirSync(iconsetDir, { recursive: true });

      const sizes = [16, 32, 128, 256, 512];
      for (const sz of sizes) {
        await execFileAsync('sips', ['-z', String(sz), String(sz), iconPngPath, '--out', path.join(iconsetDir, `icon_${sz}x${sz}.png`)], {
          timeout: 10000,
        });
        const sz2 = sz * 2;
        await execFileAsync(
          'sips',
          ['-z', String(sz2), String(sz2), iconPngPath, '--out', path.join(iconsetDir, `icon_${sz}x${sz}@2x.png`)],
          { timeout: 10000 }
        );
      }

      const builtIcns = path.join(tmpDir, 'AppIcon.icns');
      await execFileAsync('iconutil', ['-c', 'icns', iconsetDir, '-o', builtIcns], { timeout: 15000 });

      fs.copyFileSync(builtIcns, tmpResourcesIcns);
      fs.renameSync(tmpResourcesIcns, icnsPath);
      writeFileAtomic(shaFilePath, `${pngHash}\n`, 'utf8');

      if (fs.existsSync(path.join(targetBundle, 'Contents', '_CodeSignature'))) {
        try {
          await execFileAsync('codesign', ['--force', '--deep', '--sign', '-', targetBundle], {
            timeout: 10000,
          });
        } catch {}
      }

      try {
        const now = new Date();
        fs.utimesSync(targetBundle, now, now);
      } catch {}

      try {
        const nextIcnsStat = fs.statSync(icnsPath);
        stateMap[targetBundle] = {
          pngHash,
          icnsSize: nextIcnsStat.size,
          icnsMtimeMs: nextIcnsStat.mtimeMs,
        };
        writeFileAtomic(statePath, `${JSON.stringify(stateMap, null, 2)}\n`, 'utf8');
      } catch {}

      return { ok: true, updated: true, skipped: false, appBundlePath: targetBundle, icnsPath, reason: 'updated' };
    } finally {
      try {
        if (fs.existsSync(tmpResourcesIcns)) fs.rmSync(tmpResourcesIcns, { force: true });
      } catch {}
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {}
    }
  } catch (err) {
    return {
      ok: false,
      updated: false,
      icnsPath,
      reason: err?.message || String(err),
    };
  }
}

export function getDefaultWindowsShortcutPaths({
  env = process.env,
  homeDir = os.homedir(),
  desktopDir = null,
} = {}) {
  const p = path.win32;
  const userProfile =
    (typeof env?.USERPROFILE === 'string' && env.USERPROFILE.trim()) ||
    homeDir;
  const desktop = desktopDir || p.join(userProfile, 'Desktop');
  const appData =
    (typeof env?.APPDATA === 'string' && env.APPDATA.trim()) ||
    p.join(userProfile, 'AppData', 'Roaming');
  const programsDir = p.join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs');

  const out = [
    p.join(desktop, 'Orca Prism.lnk'),
    p.join(programsDir, 'Orca Prism.lnk'),
    p.join(programsDir, 'Orca Prism', 'Orca Prism.lnk'),
  ];
  return [...new Set(out)];
}

export async function syncWindowsShortcutIcons({
  iconIcoPath = null,
  iconPngPath = null,
  shortcutPaths = null,
  appSupportDir = null,
  env = process.env,
  homeDir = os.homedir(),
  execFileImpl = null,
} = {}) {
  const execFn = typeof execFileImpl === 'function' ? execFileImpl : execFileAsync;
  try {
    if (process.platform !== 'win32' && typeof execFileImpl !== 'function') {
      return { ok: false, updated: false, reason: 'not-win32', updatedShortcuts: [] };
    }

    let resolvedIcoPath = typeof iconIcoPath === 'string' && iconIcoPath.trim() ? path.resolve(iconIcoPath.trim()) : '';
    if ((!resolvedIcoPath || !fs.existsSync(resolvedIcoPath)) && typeof iconPngPath === 'string' && iconPngPath.trim()) {
      const resolvedPng = path.resolve(iconPngPath.trim());
      if (fs.existsSync(resolvedPng) && fs.statSync(resolvedPng).isFile()) {
        if (!resolvedIcoPath) {
          resolvedIcoPath = path.join(path.dirname(resolvedPng), `${path.basename(resolvedPng, path.extname(resolvedPng))}.ico`);
        }
        await convertPngToIcoFile(resolvedPng, resolvedIcoPath);
      }
    }

    if (!resolvedIcoPath || !fs.existsSync(resolvedIcoPath) || !fs.statSync(resolvedIcoPath).isFile()) {
      return { ok: false, updated: false, reason: 'ico-not-found', icoPath: resolvedIcoPath || null, updatedShortcuts: [] };
    }

    const icoHash = crypto.createHash('sha256').update(fs.readFileSync(resolvedIcoPath)).digest('hex');
    const supportRoot = appSupportDir ? path.resolve(appSupportDir) : getAppSupportDir({ env, homeDir });
    const iconsStateDir = path.dirname(resolvedIcoPath);
    const statePath = path.join(fs.existsSync(iconsStateDir) ? iconsStateDir : supportRoot, '.wrapper-icon-state.json');

    let candidates;
    if (Array.isArray(shortcutPaths)) {
      candidates = shortcutPaths.filter((s) => typeof s === 'string' && s.trim()).map((s) => s.trim());
    } else {
      let desktopDir = null;
      if (process.platform === 'win32' && typeof execFileImpl !== 'function') {
        try {
          const { stdout } = await execFn(
            'powershell.exe',
            ['-NoProfile', '-NonInteractive', '-Command', '[Environment]::GetFolderPath("Desktop")'],
            { timeout: 5000, windowsHide: true }
          );
          const trimmed = String(stdout || '').trim();
          if (trimmed) desktopDir = trimmed;
        } catch {}
      }
      candidates = getDefaultWindowsShortcutPaths({ env, homeDir, desktopDir });
    }

    const existingShortcuts = candidates.filter((lnk) => {
      try {
        return fs.existsSync(lnk) && fs.statSync(lnk).isFile();
      } catch {
        return false;
      }
    });

    if (existingShortcuts.length === 0) {
      return {
        ok: true,
        updated: false,
        skipped: true,
        reason: 'no-shortcuts-found',
        icoPath: resolvedIcoPath,
        updatedShortcuts: [],
      };
    }

    let stateMap = {};
    try {
      const parsed = JSON.parse(fs.readFileSync(statePath, 'utf8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        stateMap = parsed;
      }
    } catch {}

    const stateKey = `win-shortcuts::${existingShortcuts.join('|')}`;
    const prevEntry = stateMap[stateKey];
    if (prevEntry && prevEntry.icoHash === icoHash && prevEntry.icoPath === resolvedIcoPath) {
      return {
        ok: true,
        updated: false,
        skipped: true,
        reason: 'up-to-date',
        icoPath: resolvedIcoPath,
        updatedShortcuts: [],
      };
    }

    const psIco = resolvedIcoPath.replace(/'/g, "''");
    const psPathsJson = JSON.stringify(existingShortcuts).replace(/'/g, "''");
    const psScript = `
$ErrorActionPreference = 'Stop'
$ico = '${psIco}'
$paths = @('${psPathsJson}' | ConvertFrom-Json)
$shell = New-Object -ComObject WScript.Shell
$changed = $false
$updated = @()
foreach ($lnk in $paths) {
  if (-not (Test-Path -LiteralPath $lnk)) { continue }
  $sc = $shell.CreateShortcut($lnk)
  $targetBase = [System.IO.Path]::GetFileName([string]$sc.TargetPath).ToLowerInvariant()
  if ($targetBase -eq 'orca.exe') { continue }
  $desired = "$ico,0"
  if ([string]$sc.IconLocation -ne $desired) {
    $sc.IconLocation = $desired
    $sc.Save()
    $changed = $true
    $updated += $lnk
  }
}
if ($changed) {
  Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class OrcaPrismShellNotify {
  [DllImport("shell32.dll")]
  public static extern void SHChangeNotify(int wEventId, int uFlags, IntPtr dwItem1, IntPtr dwItem2);
}
"@
  [OrcaPrismShellNotify]::SHChangeNotify(0x08000000, 0x0000, [IntPtr]::Zero, [IntPtr]::Zero)
}
Write-Output ($updated -join [Environment]::NewLine)
`.trim();

    const { stdout } = await execFn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psScript],
      { timeout: 15000, windowsHide: true }
    );
    const updatedShortcuts = String(stdout || '')
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      stateMap[stateKey] = {
        icoHash,
        icoPath: resolvedIcoPath,
        updatedAt: new Date().toISOString(),
      };
      writeFileAtomic(statePath, `${JSON.stringify(stateMap, null, 2)}\n`, 'utf8');
    } catch {}

    return {
      ok: true,
      updated: updatedShortcuts.length > 0,
      skipped: updatedShortcuts.length === 0,
      reason: updatedShortcuts.length > 0 ? 'updated' : 'up-to-date',
      icoPath: resolvedIcoPath,
      updatedShortcuts,
    };
  } catch (err) {
    return {
      ok: false,
      updated: false,
      reason: err?.message || String(err),
      updatedShortcuts: [],
    };
  }
}

export function getOrcaCustomIconPath(opts = {}) {
  const platform = opts.platform || process.platform;
  const p = platform === 'win32' ? path.win32 : platform === process.platform ? path : path.posix;
  if (typeof opts.customIconPath === 'string' && opts.customIconPath.trim()) {
    return p.resolve(opts.customIconPath.trim());
  }
  if (typeof opts.orcaUserDataDir === 'string' && opts.orcaUserDataDir.trim()) {
    return p.join(p.resolve(opts.orcaUserDataDir.trim()), 'app-icon', 'custom.png');
  }
  const portFile = getDefaultOrcaPortFile(opts);
  return p.join(p.dirname(portFile), 'app-icon', 'custom.png');
}

export function writeOrcaCustomIcon(sourcePngPath, opts = {}) {
  const customIconPath = getOrcaCustomIconPath(opts);
  try {
    if (typeof sourcePngPath !== 'string' || !sourcePngPath.trim()) {
      return { ok: false, customIconPath, error: 'Missing source PNG path' };
    }
    const resolvedSrc = path.resolve(sourcePngPath.trim());
    if (!fs.existsSync(resolvedSrc)) {
      return { ok: false, customIconPath, error: `Source icon PNG not found: ${resolvedSrc}` };
    }
    const st = fs.statSync(resolvedSrc);
    if (!st.isFile() || st.size === 0) {
      return { ok: false, customIconPath, error: `Source icon is not a non-empty regular file: ${resolvedSrc}` };
    }
    const buf = fs.readFileSync(resolvedSrc);
    const meta = readPngDimensions(buf);
    if (meta.width !== meta.height) {
      return {
        ok: false,
        customIconPath,
        error: `App icon PNG must be square (got ${meta.width}x${meta.height})`,
      };
    }

    const dir = path.dirname(customIconPath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = path.join(
      dir,
      `.custom.png.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`
    );
    try {
      fs.writeFileSync(tmpPath, buf);
      fs.renameSync(tmpPath, customIconPath);
    } catch (err) {
      try {
        if (fs.existsSync(tmpPath)) fs.rmSync(tmpPath, { force: true });
      } catch {}
      throw err;
    }

    const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
    return {
      ok: true,
      customIconPath,
      sha256,
      width: meta.width,
      height: meta.height,
      byteLength: buf.length,
    };
  } catch (err) {
    return {
      ok: false,
      customIconPath,
      error: err?.message || String(err),
    };
  }
}

export function detectActiveOrcaIconThemeId({
  iconsDir = getIconsDir(),
  themes = [],
  catalogEntries = [],
  customIconPath = null,
  ...opts
} = {}) {
  const targetCustomPath = customIconPath ? path.resolve(customIconPath) : getOrcaCustomIconPath(opts);
  let customSha256 = null;
  try {
    if (!fs.existsSync(targetCustomPath) || !fs.statSync(targetCustomPath).isFile()) {
      return null;
    }
    customSha256 = crypto.createHash('sha256').update(fs.readFileSync(targetCustomPath)).digest('hex');
  } catch {
    return null;
  }

  const seenPaths = new Set();
  const candidates = [];
  const pushCandidate = (id, filePath) => {
    if (!id || typeof filePath !== 'string' || !filePath.trim()) return;
    const abs = path.resolve(filePath.trim());
    const key = `${id}::${abs}`;
    if (seenPaths.has(key)) return;
    seenPaths.add(key);
    candidates.push({ id, filePath: abs });
  };

  const lists = [
    ...(Array.isArray(catalogEntries) ? catalogEntries : []),
    ...(Array.isArray(themes) ? themes : []),
  ];
  for (const entry of lists) {
    if (!entry || typeof entry !== 'object' || !entry.id) continue;
    if (entry.exportedIconPath) pushCandidate(entry.id, entry.exportedIconPath);
    if (iconsDir) pushCandidate(entry.id, path.join(iconsDir, `${entry.id}.png`));
    if (entry.appIconPath) pushCandidate(entry.id, entry.appIconPath);
    if (entry.appIconAbsPath) pushCandidate(entry.id, entry.appIconAbsPath);
  }

  if (candidates.length === 0 && iconsDir && fs.existsSync(iconsDir)) {
    try {
      const files = fs.readdirSync(iconsDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
      for (const ent of files) {
        if (!ent.isFile() || !ent.name.endsWith('.png')) continue;
        if (ent.name === 'current.png' || ent.name.endsWith('-thumb.png')) continue;
        const id = ent.name.slice(0, -4);
        pushCandidate(id, path.join(iconsDir, ent.name));
      }
    } catch {}
  }

  for (const cand of candidates) {
    try {
      if (!fs.existsSync(cand.filePath) || !fs.statSync(cand.filePath).isFile()) continue;
      const hash = crypto.createHash('sha256').update(fs.readFileSync(cand.filePath)).digest('hex');
      if (hash === customSha256) {
        return cand.id;
      }
    } catch {}
  }

  return null;
}

export function getOrcaCustomIconState({
  iconsDir = getIconsDir(),
  themes = [],
  catalogEntries = [],
  customIconPath = null,
  ...opts
} = {}) {
  const resolvedCustomPath = customIconPath ? path.resolve(customIconPath) : getOrcaCustomIconPath(opts);
  let customIconExists = false;
  let customIconSha256 = null;
  try {
    if (fs.existsSync(resolvedCustomPath) && fs.statSync(resolvedCustomPath).isFile()) {
      const buf = fs.readFileSync(resolvedCustomPath);
      if (buf.length > 0) {
        customIconExists = true;
        customIconSha256 = crypto.createHash('sha256').update(buf).digest('hex');
      }
    }
  } catch {}

  const activeIconThemeId = customIconExists
    ? detectActiveOrcaIconThemeId({ iconsDir, themes, catalogEntries, customIconPath: resolvedCustomPath, ...opts })
    : null;

  return {
    customIconPath: resolvedCustomPath,
    customIconExists,
    customIconSha256,
    activeIconThemeId,
  };
}
