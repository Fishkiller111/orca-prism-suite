/*
 * Orca Prism Suite — Theme App Icon Exporter & Wrapper .icns Sync
 * Pure Node ESM (zero external npm deps). Exports per-theme PNGs into
 * ~/Library/Application Support/orca-prism/icons/ and updates Orca Prism.app's
 * AppIcon.icns via macOS sips + iconutil without blocking or throwing.
 * Licensed under GPL-3.0-only (see LICENSE and NOTICE).
 */
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { getIconsDir } from './config.mjs';

const execFileAsync = promisify(execFile);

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

export function syncExportedThemeIcons({ catalogEntries = [], activeThemeId = 'obsidian', iconsDir = getIconsDir() } = {}) {
  const targetDir = path.resolve(iconsDir || getIconsDir());
  fs.mkdirSync(targetDir, { recursive: true });

  let exportedCount = 0;
  const exportedById = new Map();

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
    } catch {}
  }

  const activeSourcePath = exportedById.get(activeThemeId) || null;
  let activeIconPath = activeSourcePath;
  if (activeSourcePath && fs.existsSync(activeSourcePath)) {
    const currentDest = path.join(targetDir, 'current.png');
    try {
      atomicCopyFileIfChanged(activeSourcePath, currentDest, { compareBytesOnSameSize: true });
    } catch {}
  } else {
    activeIconPath = null;
  }

  return {
    iconsDir: targetDir,
    exportedCount,
    activeIconPath,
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
