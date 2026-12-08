import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const DEFAULT_CONFIG = Object.freeze({
  theme: 'obsidian',
  themeOverrides: Object.freeze({}),
  palette: 'obsidian',
  motionLevel: 'ultra',
  performanceMode: 'balanced',
  ambientIntensity: 1,
  accentTone: 'follow',
  homeRipple: true,
  prismRim: true,
  convAura: true,
  mascot: 'crab',
  smoothCaret: true,
  streamFade: true,
  glassmorphism: true,
  hideVideoWallpaper: true,
  contextVial: true,
  effortSlider: true,
  streamTelemetry: true,
  clickRipple: true,
  usageComponent: true,
});

export function getAppSupportDir(homeDir = os.homedir()) {
  return process.env.ORCA_PRISM_HOME
    ? path.resolve(process.env.ORCA_PRISM_HOME)
    : path.join(homeDir, 'Library', 'Application Support', 'orca-prism');
}

export function getThemesDir(homeDir = os.homedir()) {
  return process.env.ORCA_PRISM_THEMES_DIR
    ? path.resolve(process.env.ORCA_PRISM_THEMES_DIR)
    : path.join(getAppSupportDir(homeDir), 'themes');
}

export function getIconsDir(homeDir = os.homedir()) {
  return process.env.ORCA_PRISM_ICONS_DIR
    ? path.resolve(process.env.ORCA_PRISM_ICONS_DIR)
    : path.join(getAppSupportDir(homeDir), 'icons');
}

export function getConfigPath(homeDir = os.homedir()) {
  return process.env.ORCA_PRISM_CONFIG
    ? path.resolve(process.env.ORCA_PRISM_CONFIG)
    : path.join(getAppSupportDir(homeDir), 'config.json');
}

export function getLogPath(homeDir = os.homedir()) {
  return path.join(getAppSupportDir(homeDir), 'daemon.log');
}

export function getLockPath(homeDir = os.homedir()) {
  return path.join(getAppSupportDir(homeDir), 'daemon.lock');
}

export function getOrcaDevToolsPortPath(homeDir = os.homedir()) {
  return process.env.ORCA_DEVTOOLS_PORT_FILE
    ? path.resolve(process.env.ORCA_DEVTOOLS_PORT_FILE)
    : path.join(homeDir, 'Library', 'Application Support', 'orca', 'DevToolsActivePort');
}

export function mergeConfig(userConfig = {}) {
  const src = userConfig && typeof userConfig === 'object' ? userConfig : {};
  const themeOverrides =
    src.themeOverrides && typeof src.themeOverrides === 'object' && !Array.isArray(src.themeOverrides)
      ? { ...src.themeOverrides }
      : {};
  return {
    ...DEFAULT_CONFIG,
    ...src,
    themeOverrides,
  };
}

export function loadConfig(configPath = getConfigPath()) {
  try {
    if (!fs.existsSync(configPath)) {
      return { ...DEFAULT_CONFIG };
    }
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw);
    return mergeConfig(parsed);
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function ensureDefaultConfigFile(configPath = getConfigPath()) {
  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  if (!fs.existsSync(configPath)) {
    fs.writeFileSync(configPath, JSON.stringify(DEFAULT_CONFIG, null, 2) + '\n', 'utf8');
    return true;
  }
  return false;
}

export function saveConfigPatch(patch = {}, configPath = getConfigPath()) {
  const dir = path.dirname(configPath);
  fs.mkdirSync(dir, { recursive: true });
  let existing = {};
  try {
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        existing = parsed;
      }
    }
  } catch {
    existing = {};
  }
  const nextRaw = { ...existing, ...(patch && typeof patch === 'object' ? patch : {}) };
  const merged = mergeConfig(nextRaw);
  const tmpPath = path.join(dir, `.config.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`);
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(nextRaw, null, 2) + '\n', 'utf8');
    fs.renameSync(tmpPath, configPath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.rmSync(tmpPath, { force: true });
    } catch {}
    throw err;
  }
  return merged;
}

const SENSITIVE_QUERY_RE = /([?&](?:token|auth|signature|key|secret|password)=)[^&\s#"']+/gi;
const SENSITIVE_AUTH_RE = /(https?:\/\/)[^/\s:@]+:[^/\s@]+@/gi;

export function redactText(input) {
  if (input === null || input === undefined) return '';
  return String(input)
    .replace(SENSITIVE_AUTH_RE, '$1***@')
    .replace(SENSITIVE_QUERY_RE, '$1<REDACTED>');
}
