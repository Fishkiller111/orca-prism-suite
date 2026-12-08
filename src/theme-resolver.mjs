/*
 * Orca Prism Suite — Multi-Theme Schema Validator, Catalog Discovery & Safe Asset Resolver
 * Pure Node ESM. Enforces dark smoked-obsidian invariant, strict path containment,
 * MIME/size limits, and active-content SVG sanitization before renderer injection.
 * Licensed under GPL-3.0-only (see LICENSE and NOTICE).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getThemesDir } from './config.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT_DIR = path.resolve(__dirname, '..');

export const THEME_ID_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/;
export const MAX_ASSET_BYTES = 512 * 1024;

const ALLOWED_EXT_MIME = Object.freeze({
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
});

const ALLOWED_DATA_MIME_RE = /^data:(image\/(?:png|svg\+xml|webp|gif))(;charset=[^;,]+)?(;base64)?,([\s\S]*)$/i;
const UNSAFE_SVG_PATTERNS = [
  /<\s*script\b/i,
  /javascript\s*:/i,
  /\bon[a-z]+\s*=/i,
  /<\s*foreignObject\b/i,
  /<\s*iframe\b/i,
  /<\s*embed\b/i,
  /<\s*object\b/i,
];

const BUILTIN_ORDER = ['obsidian', 'vampire', 'ember', 'sakura-noir', 'cyber-jade'];
const VALID_MASCOT_MODES = new Set(['pixel-rig', 'pixel-custom', 'sprite-pack', 'off']);

function isPlainObject(v) {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v));
}

function deepClone(obj) {
  if (obj === null || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(deepClone);
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    out[k] = deepClone(v);
  }
  return out;
}

function deepMerge(base, override) {
  if (!isPlainObject(override)) return deepClone(base);
  const out = isPlainObject(base) ? deepClone(base) : {};
  for (const [k, v] of Object.entries(override)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    if (v === undefined) continue;
    // Mascot object replaces cleanly if mode changes so L1/L2/L3 fields never leak across modes
    if (k === 'mascot' && isPlainObject(v)) {
      const baseMascot = isPlainObject(out.mascot) ? out.mascot : {};
      if (v.mode && baseMascot.mode && v.mode !== baseMascot.mode) {
        out.mascot = deepClone(v);
      } else {
        out.mascot = deepMerge(baseMascot, v);
      }
      continue;
    }
    if (isPlainObject(v) && isPlainObject(out[k])) {
      out[k] = deepMerge(out[k], v);
    } else {
      out[k] = deepClone(v);
    }
  }
  return out;
}

export function parseColorToRgb(color) {
  if (Array.isArray(color) && color.length >= 3) {
    const r = Number(color[0]);
    const g = Number(color[1]);
    const b = Number(color[2]);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
      return [
        Math.max(0, Math.min(255, Math.round(r))),
        Math.max(0, Math.min(255, Math.round(g))),
        Math.max(0, Math.min(255, Math.round(b))),
      ];
    }
    return null;
  }
  const s = String(color || '').trim();
  if (!s) return null;
  if (s[0] === '#') {
    const hex = s.slice(1);
    if (/^[0-9a-f]{3}$/i.test(hex)) {
      return [
        parseInt(hex[0] + hex[0], 16),
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16),
      ];
    }
    if (/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(hex)) {
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
      ];
    }
  }
  const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(s);
  if (m) {
    return [
      Math.max(0, Math.min(255, Math.round(Number(m[1])))),
      Math.max(0, Math.min(255, Math.round(Number(m[2])))),
      Math.max(0, Math.min(255, Math.round(Number(m[3])))),
    ];
  }
  return null;
}

function isSafeCssValue(val) {
  if (typeof val !== 'string') return false;
  const s = val.trim();
  if (!s || s.length > 160) return false;
  // Block CSS injection characters
  if (/[;{}<>]|url\s*\(|expression\s*\(|@import/i.test(s)) return false;
  return true;
}

export function assertSafeSvgContent(svgText, label = 'svg') {
  const text = String(svgText || '');
  if (!text.trim()) {
    throw new Error(`Empty SVG content rejected (${label})`);
  }
  if (!/<\s*svg\b/i.test(text)) {
    throw new Error(`Invalid SVG markup missing <svg> root (${label})`);
  }
  for (const pat of UNSAFE_SVG_PATTERNS) {
    if (pat.test(text)) {
      throw new Error(`Unsafe SVG content rejected (${label}): matched ${pat}`);
    }
  }
  return text;
}

export function validateThemeObject(raw) {
  const errors = [];
  const warnings = [];

  if (!isPlainObject(raw)) {
    return { ok: false, errors: ['Theme must be a JSON object'], warnings };
  }

  if (typeof raw.id !== 'string' || !THEME_ID_RE.test(raw.id)) {
    errors.push(`Invalid theme id "${String(raw.id ?? '')}" (must match ${THEME_ID_RE})`);
  }

  if (raw.mode !== undefined && raw.mode !== 'dark') {
    errors.push(`Unsupported theme mode "${String(raw.mode)}": all Orca Prism themes must be dark smoked-obsidian ("dark")`);
  }

  if (raw.name !== undefined && (typeof raw.name !== 'string' || !raw.name.trim())) {
    warnings.push('Theme "name" should be a non-empty string');
  } else if (raw.name === undefined) {
    warnings.push('Theme missing "name"; falling back to id');
  }

  if (raw.colors !== undefined) {
    if (!isPlainObject(raw.colors)) {
      errors.push('Theme "colors" must be an object');
    } else {
      for (const [k, v] of Object.entries(raw.colors)) {
        if (!isSafeCssValue(v)) {
          errors.push(`Unsafe or non-string color value for colors.${k}`);
        }
      }
    }
  }

  if (raw.spectrum !== undefined) {
    if (!isPlainObject(raw.spectrum)) {
      errors.push('Theme "spectrum" must be an object');
    } else {
      for (const field of ['stops', 'horizon']) {
        if (raw.spectrum[field] !== undefined) {
          const arr = raw.spectrum[field];
          if (!Array.isArray(arr) || arr.length !== 4 || arr.some((c) => !parseColorToRgb(c))) {
            errors.push(`spectrum.${field} must be an array of 4 valid colors`);
          }
        }
      }
      if (raw.spectrum.rimStops !== undefined) {
        const rs = raw.spectrum.rimStops;
        if (
          !Array.isArray(rs) ||
          rs.length < 2 ||
          rs.some((item) => !Array.isArray(item) || item.length !== 2 || !Number.isFinite(Number(item[0])) || !isSafeCssValue(item[1]))
        ) {
          errors.push('spectrum.rimStops must be an array of [offset, color] pairs');
        }
      }
    }
  }

  if (raw.vial !== undefined) {
    if (!isPlainObject(raw.vial)) {
      errors.push('Theme "vial" must be an object');
    } else if (raw.vial.stops !== undefined) {
      const vs = raw.vial.stops;
      if (!Array.isArray(vs) || vs.length !== 4 || vs.some((c) => !parseColorToRgb(c))) {
        errors.push('vial.stops must be an array of 4 valid colors');
      }
    }
  }

  if (raw.effort !== undefined) {
    if (!isPlainObject(raw.effort)) {
      errors.push('Theme "effort" must be an object');
    } else {
      if (raw.effort.barStops !== undefined) {
        const bs = raw.effort.barStops;
        if (!Array.isArray(bs) || bs.length < 3 || bs.some((c) => !parseColorToRgb(c))) {
          errors.push('effort.barStops must be an array of at least 3 valid colors');
        }
      }
      if (raw.effort.starColor !== undefined && !isSafeCssValue(raw.effort.starColor)) {
        errors.push('effort.starColor must be a safe CSS color string');
      }
    }
  }

  if (raw.mascot !== undefined) {
    if (!isPlainObject(raw.mascot)) {
      errors.push('Theme "mascot" must be an object');
    } else {
      const mode = raw.mascot.mode;
      if (mode !== undefined && !VALID_MASCOT_MODES.has(mode)) {
        errors.push(`Invalid mascot.mode "${String(mode)}"`);
      }
      if (mode === 'pixel-custom') {
        const list = Array.isArray(raw.mascot.species)
          ? raw.mascot.species
          : isPlainObject(raw.mascot.species)
            ? [raw.mascot.species]
            : [];
        if (list.length === 0 || list.length > 2) {
          errors.push('pixel-custom mascot requires 1 or 2 species definitions');
        } else {
          for (let i = 0; i < list.length; i += 1) {
            const sp = list[i];
            if (!isPlainObject(sp) || !isPlainObject(sp.palette) || !isPlainObject(sp.frames)) {
              errors.push(`pixel-custom species[${i}] requires palette and frames objects`);
              continue;
            }
            if (!Array.isArray(sp.frames.idle) || sp.frames.idle.length === 0) {
              errors.push(`pixel-custom species[${i}] requires non-empty frames.idle`);
            }
          }
        }
      } else if (mode === 'sprite-pack') {
        if (!isPlainObject(raw.mascot.states) || !isPlainObject(raw.mascot.states.idle)) {
          errors.push('sprite-pack mascot requires states.idle definition');
        } else {
          for (const [stName, stDef] of Object.entries(raw.mascot.states)) {
            if (!isPlainObject(stDef)) {
              errors.push(`sprite-pack states.${stName} must be an object`);
              continue;
            }
            const hasFrames = Array.isArray(stDef.frames) && stDef.frames.length > 0;
            const hasSheet = typeof stDef.sheet === 'string' && stDef.sheet.trim().length > 0;
            if (!hasFrames && !hasSheet) {
              errors.push(`sprite-pack states.${stName} must specify non-empty frames[] or sheet`);
            }
          }
        }
      }
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}

function readThemeJsonFile(filePath, source, baseDir) {
  let rawText;
  try {
    rawText = fs.readFileSync(filePath, 'utf8');
  } catch (err) {
    return { ok: false, file: filePath, error: `Failed to read theme file: ${err.message}` };
  }
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    return { ok: false, file: filePath, error: `Invalid JSON: ${err.message}` };
  }
  const validation = validateThemeObject(parsed);
  if (!validation.ok) {
    return { ok: false, file: filePath, error: validation.errors.join('; '), warnings: validation.warnings };
  }
  return {
    ok: true,
    theme: {
      ...parsed,
      mode: 'dark',
      name: parsed.name || parsed.id,
      __source: source,
      __baseDir: baseDir,
      __filePath: filePath,
    },
    warnings: validation.warnings,
  };
}

export function listBuiltInThemes(rootDir = DEFAULT_ROOT_DIR) {
  const builtInDir = path.join(rootDir, 'src', 'themes');
  if (!fs.existsSync(builtInDir)) return [];
  const entries = fs.readdirSync(builtInDir, { withFileTypes: true });
  const loaded = [];
  for (const ent of entries) {
    if (!ent.isFile() || !ent.name.endsWith('.json')) continue;
    const full = path.join(builtInDir, ent.name);
    const res = readThemeJsonFile(full, 'builtin', builtInDir);
    if (res.ok) loaded.push(res.theme);
  }
  loaded.sort((a, b) => {
    const ia = BUILTIN_ORDER.indexOf(a.id);
    const ib = BUILTIN_ORDER.indexOf(b.id);
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0) return -1;
    if (ib >= 0) return 1;
    return a.id.localeCompare(b.id);
  });
  return loaded;
}

export function loadThemesCatalog({ rootDir = DEFAULT_ROOT_DIR, themesDir = getThemesDir() } = {}) {
  const warnings = [];
  const byId = new Map();

  for (const t of listBuiltInThemes(rootDir)) {
    byId.set(t.id, t);
  }

  if (themesDir && fs.existsSync(themesDir)) {
    let entries = [];
    try {
      entries = fs.readdirSync(themesDir, { withFileTypes: true });
    } catch (err) {
      warnings.push({ file: themesDir, error: `Cannot read user themesDir: ${err.message}` });
    }

    // Sort deterministically: top-level <id>.json first, then <id>/theme.json
    const candidates = [];
    for (const ent of entries) {
      if (ent.name.startsWith('.')) continue;
      if (ent.isFile() && ent.name.endsWith('.json')) {
        candidates.push({
          filePath: path.join(themesDir, ent.name),
          baseDir: themesDir,
        });
      } else if (ent.isDirectory()) {
        const subTheme = path.join(themesDir, ent.name, 'theme.json');
        if (fs.existsSync(subTheme)) {
          candidates.push({
            filePath: subTheme,
            baseDir: path.join(themesDir, ent.name),
          });
        }
      }
    }
    candidates.sort((a, b) => a.filePath.localeCompare(b.filePath));

    for (const cand of candidates) {
      const res = readThemeJsonFile(cand.filePath, 'user', cand.baseDir);
      if (!res.ok) {
        warnings.push({ file: cand.filePath, error: res.error, warnings: res.warnings || [] });
        continue;
      }
      if (res.warnings && res.warnings.length > 0) {
        warnings.push({ file: cand.filePath, warnings: res.warnings });
      }
      byId.set(res.theme.id, res.theme);
    }
  }

  const themes = Array.from(byId.values());
  return { themes, byId, warnings };
}

function validateAndNormalizeDataUri(ref, label) {
  const m = ALLOWED_DATA_MIME_RE.exec(ref);
  if (!m) {
    throw new Error(`Unsupported or malformed data URI (${label})`);
  }
  const mime = m[1].toLowerCase();
  const isBase64 = Boolean(m[3]);
  const payload = m[4] || '';

  let buf;
  if (isBase64) {
    buf = Buffer.from(payload, 'base64');
  } else {
    try {
      buf = Buffer.from(decodeURIComponent(payload), 'utf8');
    } catch {
      buf = Buffer.from(payload, 'utf8');
    }
  }
  if (buf.length > MAX_ASSET_BYTES) {
    throw new Error(`Inline data URI exceeds ${MAX_ASSET_BYTES} bytes limit (${label}: ${buf.length} bytes)`);
  }
  if (mime === 'image/svg+xml') {
    const svgText = buf.toString('utf8');
    assertSafeSvgContent(svgText, label);
    return `data:image/svg+xml;base64,${Buffer.from(svgText, 'utf8').toString('base64')}`;
  }
  return `data:${mime};base64,${buf.toString('base64')}`;
}

function resolveSingleAssetRef(ref, baseDir, realBaseDir, label) {
  if (typeof ref !== 'string' || !ref.trim()) {
    throw new Error(`Empty asset reference (${label})`);
  }
  const trimmed = ref.trim();

  if (/^data:/i.test(trimmed)) {
    return validateAndNormalizeDataUri(trimmed, label);
  }

  if (/^(?:https?|file|javascript|blob):/i.test(trimmed)) {
    throw new Error(`Remote or non-local asset URL blocked (${label}): ${trimmed}`);
  }

  if (path.isAbsolute(trimmed)) {
    throw new Error(`Absolute asset path blocked (${label}): ${trimmed}`);
  }

  const normParts = trimmed.replace(/\\/g, '/').split('/');
  if (normParts.some((seg) => seg === '..')) {
    throw new Error(`Path traversal blocked (${label}): ${trimmed}`);
  }

  if (!baseDir || !realBaseDir) {
    throw new Error(`Cannot resolve relative asset without baseDir (${label}): ${trimmed}`);
  }

  const candidate = path.resolve(baseDir, trimmed);
  if (candidate !== realBaseDir && !candidate.startsWith(realBaseDir + path.sep)) {
    // Also check against unresolved path.resolve(baseDir) before realpath
    const absBase = path.resolve(baseDir);
    if (!candidate.startsWith(absBase + path.sep)) {
      throw new Error(`Path traversal blocked (${label}): ${trimmed}`);
    }
  }

  if (!fs.existsSync(candidate)) {
    throw new Error(`Asset file not found (${label}): ${trimmed}`);
  }

  const realCandidate = fs.realpathSync(candidate);
  if (realCandidate !== realBaseDir && !realCandidate.startsWith(realBaseDir + path.sep)) {
    throw new Error(`Symlink or path escape blocked (${label}): ${trimmed}`);
  }

  const ext = path.extname(realCandidate).toLowerCase();
  const mime = ALLOWED_EXT_MIME[ext];
  if (!mime) {
    throw new Error(`Unsupported asset extension "${ext}" (${label}); allowed: ${Object.keys(ALLOWED_EXT_MIME).join(', ')}`);
  }

  const st = fs.statSync(realCandidate);
  if (!st.isFile()) {
    throw new Error(`Asset path is not a regular file (${label}): ${trimmed}`);
  }
  if (st.size > MAX_ASSET_BYTES) {
    throw new Error(`Asset exceeds max size of ${MAX_ASSET_BYTES} bytes (${label}: ${st.size} bytes)`);
  }

  const rawBuf = fs.readFileSync(realCandidate);
  if (mime === 'image/svg+xml') {
    const svgText = rawBuf.toString('utf8');
    assertSafeSvgContent(svgText, `${label}:${trimmed}`);
  }

  return `data:${mime};base64,${rawBuf.toString('base64')}`;
}

export function resolveThemeAssets(theme, baseDir = null) {
  const cloned = deepClone(theme);
  const effectiveBaseDir = baseDir || cloned.__baseDir || null;
  const realBaseDir = effectiveBaseDir && fs.existsSync(effectiveBaseDir) ? fs.realpathSync(effectiveBaseDir) : null;

  if (cloned.mascot && cloned.mascot.mode === 'sprite-pack' && isPlainObject(cloned.mascot.states)) {
    for (const [stateName, stDef] of Object.entries(cloned.mascot.states)) {
      if (!isPlainObject(stDef)) continue;
      if (Array.isArray(stDef.frames)) {
        stDef.frames = stDef.frames.map((frameRef, idx) =>
          resolveSingleAssetRef(frameRef, effectiveBaseDir, realBaseDir, `${cloned.id}.mascot.states.${stateName}.frames[${idx}]`)
        );
      }
      if (typeof stDef.sheet === 'string' && stDef.sheet.trim()) {
        stDef.sheet = resolveSingleAssetRef(
          stDef.sheet,
          effectiveBaseDir,
          realBaseDir,
          `${cloned.id}.mascot.states.${stateName}.sheet`
        );
      }
    }
  }

  return cloned;
}

function stripInternalMeta(theme) {
  const out = deepClone(theme);
  delete out.__source;
  delete out.__baseDir;
  delete out.__filePath;
  return out;
}

function summarizeMascotLabel(mascot) {
  if (!mascot || typeof mascot !== 'object' || mascot.mode === 'off') return '已关闭';
  if (mascot.mode === 'pixel-custom') {
    const names = Array.isArray(mascot.species)
      ? mascot.species.map((s) => s?.name || s?.id).filter(Boolean).slice(0, 2)
      : [];
    return names.length ? names.join(' × ') : '自定义像素宠';
  }
  if (mascot.mode === 'sprite-pack') {
    return mascot.name || mascot.id || '贴图宠物';
  }
  const spec = String(mascot.spec || 'crab');
  if (spec === 'crab') return '像素蟹';
  if (spec === 'r:c1,d1' || /d1/.test(spec)) return '熔炉龙 × 像素蟹';
  return '像素萌宠';
}

function summarizeTheme(theme, source) {
  const mode = theme.mascot?.mode || 'pixel-rig';
  const mascotTier = mode === 'pixel-rig' ? 'L1' : mode === 'pixel-custom' ? 'L2' : mode === 'sprite-pack' ? 'L3' : 'OFF';
  return {
    id: theme.id,
    name: theme.name || theme.id,
    nameEn: theme.nameEn || theme.name || theme.id,
    description: theme.description || '',
    mode: 'dark',
    source: source || theme.__source || 'builtin',
    mascotMode: mode,
    mascotTier,
    mascotLabel: summarizeMascotLabel(theme.mascot),
    previewSwatches: Array.isArray(theme.previewSwatches)
      ? theme.previewSwatches.slice(0, 4)
      : Array.isArray(theme.spectrum?.stops)
        ? theme.spectrum.stops.slice(0, 4)
        : ['#4285F4', '#9B72CB', '#EA4335', '#FBBC04'],
  };
}

export function resolveActiveTheme(config = {}, opts = {}) {
  const rootDir = opts.rootDir || DEFAULT_ROOT_DIR;
  const themesDir = opts.themesDir !== undefined ? opts.themesDir : getThemesDir();
  const catalog = loadThemesCatalog({ rootDir, themesDir });
  const warnings = [...catalog.warnings];

  const baseObsidianRaw = catalog.byId.get('obsidian');
  if (!baseObsidianRaw) {
    throw new Error(`Built-in base theme "obsidian" missing in ${path.join(rootDir, 'src', 'themes')}`);
  }
  const baseObsidian = resolveThemeAssets(baseObsidianRaw, baseObsidianRaw.__baseDir);

  // Resolve all themes in catalog (merged onto obsidian base + resolved local assets)
  const resolvedThemesMap = {};
  const catalogSummaries = [];

  for (const rawTheme of catalog.themes) {
    try {
      const mergedItem = rawTheme.id === 'obsidian' ? deepClone(rawTheme) : deepMerge(baseObsidian, rawTheme);
      if (
        rawTheme.id !== 'obsidian' &&
        isPlainObject(rawTheme.mascot) &&
        rawTheme.mascot.mode &&
        rawTheme.mascot.mode !== baseObsidian.mascot?.mode
      ) {
        mergedItem.mascot = deepClone(rawTheme.mascot);
      }
      const withAssets = resolveThemeAssets(mergedItem, rawTheme.__baseDir);
      const clean = stripInternalMeta(withAssets);
      resolvedThemesMap[clean.id] = clean;
      catalogSummaries.push(summarizeTheme(clean, rawTheme.__source));
    } catch (err) {
      warnings.push({
        file: rawTheme.__filePath || rawTheme.id,
        themeId: rawTheme.id,
        error: `Skipped theme "${rawTheme.id}" due to asset error: ${err.message}`,
      });
    }
  }

  // Ensure obsidian is always available in map
  if (!resolvedThemesMap.obsidian) {
    resolvedThemesMap.obsidian = stripInternalMeta(baseObsidian);
  }

  // Determine active theme ID with legacy palette fallback
  let requestedId = typeof config.theme === 'string' && config.theme.trim() ? config.theme.trim() : '';
  if (!requestedId || requestedId === 'obsidian') {
    if (config.palette === 'warm' || config.palette === 'claude') {
      requestedId = 'ember';
    } else {
      requestedId = 'obsidian';
    }
  }

  let selectedBase = resolvedThemesMap[requestedId];
  if (!selectedBase) {
    warnings.push({ themeId: requestedId, error: `Unknown theme "${requestedId}"; falling back to "obsidian"` });
    selectedBase = resolvedThemesMap.obsidian;
  }

  // Merge user config.themeOverrides onto active theme
  let active = deepClone(selectedBase);
  if (isPlainObject(config.themeOverrides) && Object.keys(config.themeOverrides).length > 0) {
    const prevMascotMode = active.mascot?.mode;
    active = deepMerge(active, config.themeOverrides);
    if (
      isPlainObject(config.themeOverrides.mascot) &&
      config.themeOverrides.mascot.mode &&
      config.themeOverrides.mascot.mode !== prevMascotMode
    ) {
      active.mascot = deepClone(config.themeOverrides.mascot);
    }
    active.id = selectedBase.id;
    active.mode = 'dark';
    // Re-validate/resolve any overridden assets if baseDir provided
    try {
      active = stripInternalMeta(resolveThemeAssets(active, opts.overrideBaseDir || themesDir));
    } catch (err) {
      warnings.push({ themeId: active.id, error: `themeOverrides asset error ignored: ${err.message}` });
      active = deepClone(selectedBase);
    }
  }

  // Legacy config.mascot override when explicitly non-default
  const hasExplicitMascotOverride = isPlainObject(config.themeOverrides?.mascot);
  if (!hasExplicitMascotOverride && config.mascot !== undefined) {
    if (config.mascot === false || config.mascot === 'off') {
      active.mascot = { mode: 'off' };
    } else if (typeof config.mascot === 'string' && config.mascot !== 'crab' && active.mascot?.mode === 'pixel-rig') {
      active.mascot = { ...active.mascot, spec: config.mascot };
    }
  }

  // Legacy config.accentTone note preserved on resolved metadata for runtime shader override
  if (typeof config.accentTone === 'string' && config.accentTone !== 'follow' && config.accentTone !== 'default') {
    active.accentToneOverride = config.accentTone;
  }

  const themeHash = crypto
    .createHash('sha256')
    .update(JSON.stringify(active))
    .update(JSON.stringify(resolvedThemesMap))
    .digest('hex')
    .slice(0, 16);

  return {
    theme: active,
    catalogSummaries,
    resolvedThemesMap,
    themeHash,
    warnings,
  };
}

export function buildThemeCssVars(theme) {
  if (!isPlainObject(theme)) return '';
  const c = isPlainObject(theme.colors) ? theme.colors : {};
  const vialStops = Array.isArray(theme.vial?.stops) ? theme.vial.stops : [];
  const effortStops = Array.isArray(theme.effort?.barStops) ? theme.effort.barStops : [];

  const entries = [
    ['--op-bg-0', c.bg0],
    ['--op-bg-1', c.bg1],
    ['--op-bg-2', c.bg2],
    ['--op-bg-3', c.bg3],
    ['--op-bg-4', c.bg4],
    ['--op-glass', c.glass],
    ['--op-glass-hover', c.glassHover],
    ['--op-sidebar', c.sidebar],
    ['--op-panel', c.panel],
    ['--op-popover', c.popover],
    ['--op-popover-deep', c.popoverDeep],
    ['--op-well', c.well],
    ['--op-status-bg-0', c.statusBg0],
    ['--op-status-bg-1', c.statusBg1],
    ['--op-hairline', c.hairline],
    ['--op-hairline-strong', c.hairlineStrong],
    ['--op-text', c.text],
    ['--op-text-strong', c.textStrong],
    ['--op-text-muted', c.textMuted],
    ['--op-accent', c.accent],
    ['--op-accent-2', c.accent2],
    ['--op-accent-glow', c.accentGlow],
    ['--op-accent-border', c.accentBorder],
    ['--op-accent-soft', c.accentSoft],
    ['--op-backdrop-radial', c.backdropRadial],
    ['--op-tok-0', c.tok0],
    ['--op-tok-1', c.tok1],
    ['--op-tok-2', c.tok2],
    ['--op-vial-0', c.vial0 || vialStops[0]],
    ['--op-vial-1', c.vial1 || vialStops[1]],
    ['--op-vial-2', c.vial2 || vialStops[2]],
    ['--op-vial-3', c.vial3 || vialStops[3]],
    ['--op-effort-0', c.effort0 || effortStops[0]],
    ['--op-effort-1', c.effort1 || effortStops[1]],
    ['--op-effort-2', c.effort2 || effortStops[2]],
    ['--op-effort-3', c.effort3 || effortStops[3]],
    ['--op-effort-star', theme.effort?.starColor],
    ['--op-click-primary', c.clickPrimary || c.tok0 || c.accent],
    ['--op-click-secondary', c.clickSecondary || c.accent2],
    ['--ag-cs-accent', c.accent],
    ['--ag-cs-ripple-ink', c.rippleInk],
    ['--ag-cs-ripple-wave', c.rippleWave],
    ['--background', c.bg1],
    ['--app-canvas', c.bg1],
    ['--shell-frame', c.bg0],
    ['--sidebar', c.sidebar],
    ['--worktree-sidebar', c.sidebar],
    ['--color-worktree-sidebar', c.sidebar],
    ['--card', c.panel],
    ['--popover', c.popover],
    ['--dialog-surface', c.popover],
    ['--floating-surface', c.popover],
    ['--border', c.hairline],
    ['--floating-border', c.hairlineStrong],
    ['--foreground', c.text],
    ['--card-foreground', c.text],
    ['--popover-foreground', c.text],
    ['--muted-foreground', c.textMuted],
    ['--primary', c.accent],
    ['--ring', c.accentGlow],
    ['--chat-composer-surface', c.glass],
    ['--chat-composer-border', c.hairlineStrong],
    ['--chat-foreground', c.text],
    ['--chat-foreground-strong', c.textStrong],
  ];

  const lines = [];
  for (const [prop, val] of entries) {
    if (val !== undefined && val !== null && isSafeCssValue(String(val))) {
      lines.push(`  ${prop}: ${String(val).trim()};`);
    }
  }

  return `/* Orca Prism Active Theme Variables: ${theme.id || 'obsidian'} */\nhtml[data-orca-prism="on"] {\n${lines.join('\n')}\n}\n`;
}
