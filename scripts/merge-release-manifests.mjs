#!/usr/bin/env node
/*
 * Orca Prism Suite — Unified Dual-Platform Release Manifest Merger
 * Scans dist/ for macOS and Windows release artifacts, computes & verifies
 * SHA-256 digests and byte sizes, and emits latest.json + SHA256SUMS.txt.
 * Licensed under GPL-3.0-only (see LICENSE and NOTICE).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_UPDATE_REPO, UPDATE_REPO_RE } from '../src/config.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

export const RELEASE_ASSET_SPECS = Object.freeze([
  { key: 'macosAppZip', filename: 'Orca-Prism-macOS-app.zip' },
  { key: 'runtimeTarball', filename: 'orca-prism-runtime.tar.gz' },
  { key: 'macosDmg', filename: 'Orca-Prism-macOS.dmg' },
  { key: 'windowsZip', filename: 'Orca-Prism-Windows.zip' },
  { key: 'windowsInstaller', filename: 'Orca-Prism-Windows-Setup.exe' },
]);

function sha256FileHex(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex').toLowerCase();
}

export function buildUnifiedManifest({
  version,
  repo = DEFAULT_UPDATE_REPO,
  notes = '',
  distDir,
  publishedAt = null,
} = {}) {
  const pkgVer = (() => {
    try {
      return JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8')).version;
    } catch {
      return '1.3.2';
    }
  })();

  const cleanVersion = String(version || pkgVer || '').trim().replace(/^v/i, '');
  if (!cleanVersion) {
    throw new Error('Could not determine release version');
  }
  const cleanRepo = String(repo || DEFAULT_UPDATE_REPO).trim();
  if (!UPDATE_REPO_RE.test(cleanRepo)) {
    throw new Error(`Invalid repository slug: ${cleanRepo}`);
  }
  const resolvedDist = path.resolve(distDir || path.join(REPO_ROOT, 'dist'));
  if (!fs.existsSync(resolvedDist) || !fs.statSync(resolvedDist).isDirectory()) {
    throw new Error(`dist directory not found: ${resolvedDist}`);
  }

  // Cross-verify against windows-manifest.json if present
  let winPartialAssets = null;
  const winManifestPath = path.join(resolvedDist, 'windows-manifest.json');
  if (fs.existsSync(winManifestPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(winManifestPath, 'utf8'));
      if (parsed?.assets && typeof parsed.assets === 'object') {
        winPartialAssets = parsed.assets;
      }
    } catch {}
  }

  const tag = `v${cleanVersion}`;
  const baseDownload = `https://github.com/${cleanRepo}/releases/download/${tag}`;
  const releaseUrl = `https://github.com/${cleanRepo}/releases/tag/${tag}`;
  const assets = {};
  const checksumLines = [];

  for (const spec of RELEASE_ASSET_SPECS) {
    const filePath = path.join(resolvedDist, spec.filename);
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) continue;
    const sha256 = sha256FileHex(filePath);
    const size = fs.statSync(filePath).size;

    const partial = winPartialAssets?.[spec.key];
    if (partial?.sha256 && partial.sha256.toLowerCase() !== sha256) {
      throw new Error(
        `SHA-256 mismatch vs windows-manifest.json for ${spec.filename}: expected ${partial.sha256}, got ${sha256}`
      );
    }

    assets[spec.key] = {
      name: spec.filename,
      url: `${baseDownload}/${spec.filename}`,
      sha256,
      size,
    };
    checksumLines.push(`${sha256}  ${spec.filename}`);
  }

  if (Object.keys(assets).length === 0) {
    throw new Error(`No release assets found in ${resolvedDist}`);
  }

  const manifest = {
    schemaVersion: 1,
    version: cleanVersion,
    tag,
    publishedAt: publishedAt || new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    notes: notes ? String(notes) : `Orca Prism Suite ${tag}`,
    releaseUrl,
    assets,
  };

  const sumsText = checksumLines.join('\n') + '\n';
  return { manifest, sumsText, distDir: resolvedDist };
}

export function writeUnifiedReleaseMetadata(opts = {}) {
  const { manifest, sumsText, distDir } = buildUnifiedManifest(opts);
  const outManifest = path.resolve(opts.outManifest || path.join(distDir, 'latest.json'));
  const outSums = path.resolve(opts.outSums || path.join(distDir, 'SHA256SUMS.txt'));
  fs.mkdirSync(path.dirname(outManifest), { recursive: true });
  fs.mkdirSync(path.dirname(outSums), { recursive: true });
  fs.writeFileSync(outManifest, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  fs.writeFileSync(outSums, sumsText, 'utf8');
  return { manifest, sumsText, outManifest, outSums };
}

function parseCliArgs(argv) {
  const args = argv.slice(2);
  const opts = {
    version: '',
    repo: DEFAULT_UPDATE_REPO,
    notes: '',
    notesFile: '',
    distDir: path.join(REPO_ROOT, 'dist'),
    outManifest: '',
    outSums: '',
    publishedAt: '',
  };
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--version' && args[i + 1]) opts.version = args[++i];
    else if (a === '--repo' && args[i + 1]) opts.repo = args[++i];
    else if (a === '--notes' && args[i + 1]) opts.notes = args[++i];
    else if (a === '--notes-file' && args[i + 1]) opts.notesFile = args[++i];
    else if (a === '--dist-dir' && args[i + 1]) opts.distDir = args[++i];
    else if (a === '--out-manifest' && args[i + 1]) opts.outManifest = args[++i];
    else if (a === '--out-sums' && args[i + 1]) opts.outSums = args[++i];
    else if (a === '--published-at' && args[i + 1]) opts.publishedAt = args[++i];
  }
  if (opts.notesFile) {
    opts.notes = fs.readFileSync(path.resolve(opts.notesFile), 'utf8');
  }
  return opts;
}

const isEntrypoint =
  typeof process.argv[1] === 'string' && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  const opts = parseCliArgs(process.argv);
  const res = writeUnifiedReleaseMetadata(opts);
  process.stdout.write(`Merged release manifest (${res.manifest.tag}):\n`);
  process.stdout.write(`  - ${res.outManifest}\n`);
  process.stdout.write(`  - ${res.outSums}\n`);
  process.stdout.write(`  - assets: ${Object.keys(res.manifest.assets).join(', ')}\n`);
}
