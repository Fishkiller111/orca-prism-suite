#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import {
  DEFAULT_CONFIG,
  getAppSupportDir,
  getConfigPath,
  getIconsDir,
  getThemesDir,
  loadConfig,
  normalizeHiddenQuotaProviders,
  saveConfigPatch,
} from '../src/config.mjs';
import { syncExportedThemeIcons } from '../src/app-icon-sync.mjs';
import { runInjectOnce, runRemoveOnce, runStatusOnce, startWatchDaemon } from '../src/daemon.mjs';
import {
  loadThemesCatalog,
  resolveActiveTheme,
  resolveThemeAssets,
  SUBTHEME_ID_RE,
  THEME_ID_RE,
  validateSubthemeFile,
  validateThemeObject,
} from '../src/theme-resolver.mjs';
import { applyUpdate, checkForUpdates, getInstalledAppVersion, validateFeedUrl } from '../src/updater.mjs';
import { runWindowsLaunch } from '../src/win-launcher.mjs';

function parseArgs(argv) {
  const args = argv.slice(2);
  const positionals = [];
  const flags = {
    port: null,
    portFile: null,
    configPath: null,
    themesDir: null,
    iconsDir: null,
    subtheme: null,
    json: false,
    help: false,
    versionFlag: false,
    pollIntervalMs: null,
    check: false,
    yes: false,
    force: false,
    feed: null,
    noRestart: false,
    appDir: null,
    embeddedRuntime: null,
    orcaExe: null,
    daemonOnly: false,
  };

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '-h' || a === '--help' || (a === 'help' && positionals.length === 0)) {
      flags.help = true;
    } else if (a === '-v' || a === '--version') {
      flags.versionFlag = true;
    } else if (a === '--json') {
      flags.json = true;
    } else if (a === '--check') {
      flags.check = true;
    } else if (a === '-y' || a === '--yes') {
      flags.yes = true;
    } else if (a === '--force') {
      flags.force = true;
    } else if (a === '--no-restart') {
      flags.noRestart = true;
    } else if (a === '--daemon-only') {
      flags.daemonOnly = true;
    } else if (a === '--app-dir' && args[i + 1]) {
      flags.appDir = args[++i];
    } else if (a === '--embedded-runtime' && args[i + 1]) {
      flags.embeddedRuntime = args[++i];
    } else if (a === '--orca-exe' && args[i + 1]) {
      flags.orcaExe = args[++i];
    } else if (a === '--feed' && args[i + 1]) {
      flags.feed = args[++i];
    } else if (a === '--watch') {
      positionals.unshift('watch');
    } else if (a === '--port' && args[i + 1]) {
      flags.port = Number(args[++i]);
    } else if (a === '--port-file' && args[i + 1]) {
      flags.portFile = args[++i];
    } else if (a === '--config' && args[i + 1]) {
      flags.configPath = args[++i];
    } else if (a === '--themes-dir' && args[i + 1]) {
      flags.themesDir = args[++i];
    } else if (a === '--icons-dir' && args[i + 1]) {
      flags.iconsDir = args[++i];
    } else if (a === '--subtheme' && args[i + 1]) {
      flags.subtheme = args[++i];
    } else if (a === '--poll-ms' && args[i + 1]) {
      flags.pollIntervalMs = Number(args[++i]);
    } else if (!a.startsWith('-')) {
      positionals.push(a);
    }
  }
  const command = flags.versionFlag && positionals.length === 0 ? 'version' : positionals[0] || 'status';
  return { command, positionals: positionals.slice(1), flags };
}

function printHelp() {
  process.stdout.write(`Orca Prism Suite — Lossless CDP Optical UI Injector for Orca

Usage:
  orca-prism <command> [options]

Commands:
  inject                 Inject Obsidian Prism optical UI & motion suite into running Orca pages
  remove                 Cleanly remove Orca Prism from all running Orca pages (lossless restore)
  status                 Show CDP bridge, daemon, version, update summary, and per-window status
  watch                  Run persistent background daemon watching DevToolsActivePort & new windows
  version                Print installed Orca Prism app & runtime version
  update                 Check for or install Orca Prism updates from GitHub Releases / custom feed
  theme list             List all built-in, custom, and flagship sub-themes
  theme set <id[:sub]>   Set active theme (and optional flagship sub-theme) in config.json
  theme validate <file>  Validate a custom theme or sub-theme JSON file, assets, and SVG safety
  theme icon             Print (and sync) the active theme's exported PNG app icon path
  config get [key]       Show merged configuration or a single config key (e.g. hiddenQuotaProviders)
  config set <key> <val> Set a config key in config.json (e.g. hiddenQuotaProviders cursor,claude or "")
  config reset <key>     Reset a config key back to its default value

Update Options:
  --check                Check for updates without downloading or installing
  --yes, -y              Apply available update without interactive confirmation
  --force                Re-install latest release even if current version is up to date
  --feed <url>           Override update manifest URL (HTTPS or localhost HTTP only)
  --no-restart           Do not restart LaunchAgent daemon after installing update

Options:
  --port <num>           Override CDP port (default: auto-read Orca DevToolsActivePort)
  --port-file <path>     Override path to DevToolsActivePort file
  --config <path>        Override config.json path (default: ${getConfigPath()})
  --themes-dir <path>    Override user custom themes directory (default: ${getThemesDir()})
  --icons-dir <path>     Override exported app icons directory (default: ${getIconsDir()})
  --subtheme <id>        Target flagship sub-theme ID for \`theme set\`
  --poll-ms <ms>         Poll interval in watch mode (default: 1500)
  --json                 Output machine-readable JSON
  -v, --version          Show version
  -h, --help             Show this help message
`);
}

function resolveEffectiveIconsDir(flags, configPath) {
  if (flags.iconsDir !== null) return path.resolve(flags.iconsDir);
  if (flags.configPath) return path.join(path.dirname(path.resolve(configPath)), 'icons');
  return getIconsDir();
}

function runThemeCommand(subArgs, flags) {
  const sub = subArgs[0] || 'list';
  const configPath = flags.configPath || getConfigPath();
  const themesDir = flags.themesDir !== null ? flags.themesDir : getThemesDir();
  const iconsDir = resolveEffectiveIconsDir(flags, configPath);

  if (sub === 'list') {
    const cfg = loadConfig(configPath);
    const resolved = resolveActiveTheme(cfg, { themesDir, iconsDir });
    const activeId = resolved.theme.id;
    const activeSubId = resolved.theme.activeSubthemeId || null;
    const items = resolved.catalogSummaries.map((t) => ({
      ...t,
      active: t.id === activeId,
    }));
    if (flags.json) {
      process.stdout.write(
        JSON.stringify(
          {
            activeThemeId: activeId,
            activeSubthemeId: activeSubId,
            themesDir,
            themes: items,
            warnings: resolved.warnings,
          },
          null,
          2
        ) + '\n'
      );
      return;
    }
    process.stdout.write(`Active theme: ${activeId}${activeSubId ? `:${activeSubId}` : ''}\n`);
    for (const item of items) {
      const mark = item.active ? '*' : ' ';
      const tier = item.mascotTier || 'L1';
      const src = item.source === 'user' ? 'user' : 'built-in';
      process.stdout.write(
        `  ${mark} ${item.id.padEnd(14)} ${item.name} [${tier} · ${item.mascotMode}] (${src})\n`
      );
      if (Array.isArray(item.subthemes) && item.subthemes.length > 0) {
        const selectedForMother = item.active
          ? activeSubId
          : item.activeSubthemeId || cfg.themeSubthemes?.[item.id] || null;
        for (const subItem of item.subthemes) {
          const subMark = item.active && subItem.id === activeSubId ? '*' : subItem.id === selectedForMother ? '+' : '-';
          const subBadge = subItem.badge ? ` (${subItem.badge})` : '';
          const subSrc = subItem.source === 'user' ? 'user' : 'built-in';
          process.stdout.write(
            `      ${subMark} ${subItem.id.padEnd(18)} ${subItem.name}${subBadge} [${subSrc}]\n`
          );
        }
      }
    }
    if (resolved.warnings.length) {
      process.stdout.write(`Warnings (${resolved.warnings.length}):\n`);
      for (const w of resolved.warnings) {
        process.stdout.write(`  - ${w.file || w.themeId || 'theme'}: ${w.error || (w.warnings || []).join('; ')}\n`);
      }
    }
    return;
  }

  if (sub === 'set') {
    const rawTarget = String(subArgs[1] || '').trim();
    const colonIdx = rawTarget.indexOf(':');
    const targetId = colonIdx >= 0 ? rawTarget.slice(0, colonIdx).trim() : rawTarget;
    const colonSubId = colonIdx >= 0 ? rawTarget.slice(colonIdx + 1).trim() : '';
    const requestedSubId = String(flags.subtheme || colonSubId || '').trim() || null;

    if (!targetId || !THEME_ID_RE.test(targetId)) {
      const msg = `Invalid theme ID: "${targetId}". Must match ${THEME_ID_RE}`;
      if (flags.json) {
        process.stdout.write(JSON.stringify({ ok: false, error: msg }, null, 2) + '\n');
      } else {
        process.stderr.write(`${msg}\n`);
      }
      process.exitCode = 1;
      return;
    }
    const catalog = loadThemesCatalog({ themesDir });
    if (!catalog.byId.has(targetId)) {
      const available = Array.from(catalog.byId.keys()).join(', ');
      const msg = `Unknown theme "${targetId}". Available themes: ${available}`;
      if (flags.json) {
        process.stdout.write(JSON.stringify({ ok: false, error: msg, available: Array.from(catalog.byId.keys()) }, null, 2) + '\n');
      } else {
        process.stderr.write(`${msg}\n`);
      }
      process.exitCode = 1;
      return;
    }

    const motherThemeObj = catalog.byId.get(targetId);
    const motherSubs = Array.isArray(motherThemeObj?.subthemes) ? motherThemeObj.subthemes : [];
    if (requestedSubId) {
      if (!SUBTHEME_ID_RE.test(requestedSubId)) {
        const msg = `Invalid sub-theme ID: "${requestedSubId}". Must match ${SUBTHEME_ID_RE}`;
        if (flags.json) {
          process.stdout.write(JSON.stringify({ ok: false, error: msg }, null, 2) + '\n');
        } else {
          process.stderr.write(`${msg}\n`);
        }
        process.exitCode = 1;
        return;
      }
      const match = motherSubs.find((s) => s.id === requestedSubId);
      if (!match) {
        const availableSubs = motherSubs.map((s) => s.id);
        const msg =
          availableSubs.length > 0
            ? `Unknown sub-theme "${requestedSubId}" for theme "${targetId}". Available sub-themes: ${availableSubs.join(', ')}`
            : `Theme "${targetId}" does not define any sub-themes.`;
        if (flags.json) {
          process.stdout.write(
            JSON.stringify({ ok: false, error: msg, theme: targetId, availableSubthemes: availableSubs }, null, 2) + '\n'
          );
        } else {
          process.stderr.write(`${msg}\n`);
        }
        process.exitCode = 1;
        return;
      }
    }

    const patchPayload = {
      theme: targetId,
      palette: targetId === 'ember' ? 'warm' : 'obsidian',
      ...(requestedSubId ? { themeSubthemes: { [targetId]: requestedSubId } } : {}),
    };
    const updated = saveConfigPatch(patchPayload, configPath);
    const chosen = catalog.byId.get(targetId);
    const resolved = resolveActiveTheme(updated, { themesDir, iconsDir });
    const activeSubId = resolved.theme.activeSubthemeId || null;
    const iconSync = syncExportedThemeIcons({
      catalogEntries: resolved.catalogEntries,
      activeThemeId: targetId,
      iconsDir,
    });
    const iconPath = iconSync.activeIconPath || null;
    if (flags.json) {
      process.stdout.write(
        JSON.stringify(
          {
            ok: true,
            theme: targetId,
            subtheme: activeSubId,
            name: chosen?.name || targetId,
            subthemeName: resolved.theme.activeSubthemeName || null,
            configPath,
            iconsDir: iconSync.iconsDir,
            iconPath,
            config: updated,
          },
          null,
          2
        ) + '\n'
      );
    } else {
      const subSuffix = activeSubId ? ` [sub-theme: ${activeSubId}]` : '';
      process.stdout.write(`Theme set to "${targetId}" (${chosen?.name || targetId})${subSuffix} in ${configPath}\n`);
      if (iconPath) {
        process.stdout.write(`Icon PNG: ${iconPath}\n`);
      }
    }
    return;
  }

  if (sub === 'icon') {
    const cfg = loadConfig(configPath);
    const resolved = resolveActiveTheme(cfg, { themesDir, iconsDir });
    const activeId = resolved.theme.id;
    const iconSync = syncExportedThemeIcons({
      catalogEntries: resolved.catalogEntries,
      activeThemeId: activeId,
      iconsDir,
    });
    const iconPath = iconSync.activeIconPath || null;
    const currentIconPath = iconPath ? path.join(iconSync.iconsDir, 'current.png') : null;
    if (flags.json) {
      process.stdout.write(
        JSON.stringify(
          {
            ok: Boolean(iconPath),
            theme: activeId,
            iconPath,
            currentIconPath,
            iconsDir: iconSync.iconsDir,
          },
          null,
          2
        ) + '\n'
      );
    } else if (iconPath) {
      process.stdout.write(`${iconPath}\n`);
    } else {
      process.stderr.write(`Active theme "${activeId}" has no exported PNG icon.\n`);
      process.exitCode = 1;
    }
    return;
  }

  if (sub === 'validate') {
    const fileArg = subArgs[1];
    if (!fileArg) {
      const msg = 'Usage: orca-prism theme validate <file> [--json]';
      if (flags.json) process.stdout.write(JSON.stringify({ ok: false, errors: [msg], warnings: [] }, null, 2) + '\n');
      else process.stderr.write(`${msg}\n`);
      process.exitCode = 1;
      return;
    }
    const absPath = path.resolve(fileArg);
    const errors = [];
    const warnings = [];
    let parsed = null;
    try {
      const raw = fs.readFileSync(absPath, 'utf8');
      parsed = JSON.parse(raw);
    } catch (err) {
      errors.push(`Failed to read/parse JSON: ${err?.message || err}`);
    }
    const parentGrandDir = path.basename(path.dirname(path.dirname(absPath)));
    const isSubthemeJson = Boolean(
      parsed &&
        typeof parsed === 'object' &&
        !Array.isArray(parsed) &&
        (parsed.parentTheme !== undefined ||
          parentGrandDir === 'subthemes' ||
          ((parsed.frameStyle !== undefined ||
            parsed.buttonPalette !== undefined ||
            parsed.clickPalette !== undefined ||
            parsed.accentOverrides !== undefined) &&
            !parsed.surfaces))
    );
    if (isSubthemeJson) {
      const res = validateSubthemeFile(absPath);
      const ok = res.ok;
      if (flags.json) {
        process.stdout.write(
          JSON.stringify(
            {
              ok,
              type: 'subtheme',
              file: absPath,
              subthemeId: res.subthemeId,
              parentTheme: res.parentTheme,
              errors: res.errors,
              warnings: res.warnings,
            },
            null,
            2
          ) + '\n'
        );
      } else if (ok) {
        process.stdout.write(
          `VALID: ${absPath} (subtheme=${res.subthemeId}, parent=${res.parentTheme || 'any'})\n`
        );
        for (const w of res.warnings) process.stdout.write(`  warn: ${w}\n`);
      } else {
        process.stderr.write(`INVALID: ${absPath}\n`);
        for (const e of res.errors) process.stderr.write(`  error: ${e}\n`);
        for (const w of res.warnings) process.stderr.write(`  warn: ${w}\n`);
      }
      if (!ok) process.exitCode = 1;
      return;
    }
    if (parsed !== null) {
      const v = validateThemeObject(parsed);
      errors.push(...v.errors);
      warnings.push(...v.warnings);
      if (v.ok) {
        try {
          resolveThemeAssets(parsed, path.dirname(absPath));
        } catch (err) {
          errors.push(`Asset validation failed: ${err?.message || err}`);
        }
      }
    }
    const ok = errors.length === 0;
    if (flags.json) {
      process.stdout.write(
        JSON.stringify({ ok, type: 'theme', file: absPath, themeId: parsed?.id || null, errors, warnings }, null, 2) + '\n'
      );
    } else if (ok) {
      process.stdout.write(`VALID: ${absPath} (id=${parsed.id}, mode=${parsed.mode})\n`);
      for (const w of warnings) process.stdout.write(`  warn: ${w}\n`);
    } else {
      process.stderr.write(`INVALID: ${absPath}\n`);
      for (const e of errors) process.stderr.write(`  error: ${e}\n`);
      for (const w of warnings) process.stderr.write(`  warn: ${w}\n`);
    }
    if (!ok) process.exitCode = 1;
    return;
  }

  process.stderr.write(`Unknown theme subcommand: ${sub}\n\n`);
  printHelp();
  process.exitCode = 2;
}

const CONFIG_BOOLEAN_KEYS = new Set([
  'homeRipple',
  'prismRim',
  'convAura',
  'smoothCaret',
  'streamFade',
  'glassmorphism',
  'hideVideoWallpaper',
  'contextVial',
  'effortSlider',
  'streamTelemetry',
  'clickRipple',
  'usageComponent',
  'autoCheckUpdates',
  'includePrereleases',
  'autoBridgeColdLaunch',
  'autoSyncOrcaIcon',
]);

function parseCliBoolean(raw) {
  const low = String(raw ?? '').trim().toLowerCase();
  if (low === 'true' || low === '1' || low === 'on' || low === 'yes') return true;
  if (low === 'false' || low === '0' || low === 'off' || low === 'no') return false;
  return null;
}

function runConfigCommand(subArgs, flags) {
  const sub = subArgs[0] || 'get';
  const configPath = flags.configPath || getConfigPath();

  if (sub === 'get') {
    const key = subArgs[1] ? String(subArgs[1]).trim() : '';
    const cfg = loadConfig(configPath);
    if (!key) {
      if (flags.json) {
        process.stdout.write(JSON.stringify({ ok: true, configPath, config: cfg }, null, 2) + '\n');
      } else {
        process.stdout.write(JSON.stringify(cfg, null, 2) + '\n');
      }
      return;
    }
    if (!Object.prototype.hasOwnProperty.call(DEFAULT_CONFIG, key)) {
      const msg = `Unknown config key: "${key}"`;
      if (flags.json) process.stdout.write(JSON.stringify({ ok: false, error: msg }, null, 2) + '\n');
      else process.stderr.write(`${msg}\n`);
      process.exitCode = 1;
      return;
    }
    const value = cfg[key];
    if (flags.json) {
      process.stdout.write(JSON.stringify({ ok: true, key, value, configPath }, null, 2) + '\n');
    } else if (Array.isArray(value)) {
      process.stdout.write(`${value.join(',')}\n`);
    } else if (value && typeof value === 'object') {
      process.stdout.write(JSON.stringify(value, null, 2) + '\n');
    } else {
      process.stdout.write(`${String(value)}\n`);
    }
    return;
  }

  if (sub === 'set') {
    const key = subArgs[1] ? String(subArgs[1]).trim() : '';
    const hasValue = subArgs.length >= 3;
    if (!key || !hasValue) {
      const msg = 'Usage: orca-prism config set <key> <value> [--json]';
      if (flags.json) process.stdout.write(JSON.stringify({ ok: false, error: msg }, null, 2) + '\n');
      else process.stderr.write(`${msg}\n`);
      process.exitCode = 1;
      return;
    }
    if (!Object.prototype.hasOwnProperty.call(DEFAULT_CONFIG, key)) {
      const msg = `Unknown config key: "${key}"`;
      if (flags.json) process.stdout.write(JSON.stringify({ ok: false, error: msg }, null, 2) + '\n');
      else process.stderr.write(`${msg}\n`);
      process.exitCode = 1;
      return;
    }

    const rawValues = subArgs.slice(2);
    const rawJoined = rawValues.length > 1 ? rawValues.join(',') : String(rawValues[0] ?? '');
    let patchValue;

    if (key === 'hiddenQuotaProviders') {
      patchValue = normalizeHiddenQuotaProviders(rawJoined);
    } else if (CONFIG_BOOLEAN_KEYS.has(key)) {
      const b = parseCliBoolean(rawJoined);
      if (b === null) {
        const msg = `Invalid boolean value for "${key}": "${rawJoined}"`;
        if (flags.json) process.stdout.write(JSON.stringify({ ok: false, error: msg }, null, 2) + '\n');
        else process.stderr.write(`${msg}\n`);
        process.exitCode = 1;
        return;
      }
      patchValue = b;
    } else if (key === 'ambientIntensity' || key === 'updateCheckIntervalHours' || key === 'coldLaunchWindowSeconds') {
      const n = Number(rawJoined);
      if (!Number.isFinite(n)) {
        const msg = `Invalid numeric value for "${key}": "${rawJoined}"`;
        if (flags.json) process.stdout.write(JSON.stringify({ ok: false, error: msg }, null, 2) + '\n');
        else process.stderr.write(`${msg}\n`);
        process.exitCode = 1;
        return;
      }
      patchValue = n;
    } else if (key === 'themeOverrides' || key === 'themeSubthemes') {
      try {
        const parsed = JSON.parse(rawJoined);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('Must be a JSON object');
        }
        patchValue = parsed;
      } catch (err) {
        const msg = `Invalid JSON object for "${key}": ${err?.message || err}`;
        if (flags.json) process.stdout.write(JSON.stringify({ ok: false, error: msg }, null, 2) + '\n');
        else process.stderr.write(`${msg}\n`);
        process.exitCode = 1;
        return;
      }
    } else {
      patchValue = rawJoined.trim();
    }

    const updated = saveConfigPatch({ [key]: patchValue }, configPath);
    const finalVal = updated[key];
    if (flags.json) {
      process.stdout.write(
        JSON.stringify({ ok: true, key, value: finalVal, configPath, config: updated }, null, 2) + '\n'
      );
    } else {
      const displayVal = Array.isArray(finalVal) ? (finalVal.length ? finalVal.join(', ') : '(none)') : JSON.stringify(finalVal);
      process.stdout.write(`Set ${key} = ${displayVal} in ${configPath}\n`);
    }
    return;
  }

  if (sub === 'reset') {
    const key = subArgs[1] ? String(subArgs[1]).trim() : '';
    if (!key || !Object.prototype.hasOwnProperty.call(DEFAULT_CONFIG, key)) {
      const msg = key ? `Unknown config key: "${key}"` : 'Usage: orca-prism config reset <key> [--json]';
      if (flags.json) process.stdout.write(JSON.stringify({ ok: false, error: msg }, null, 2) + '\n');
      else process.stderr.write(`${msg}\n`);
      process.exitCode = 1;
      return;
    }
    const defVal = Array.isArray(DEFAULT_CONFIG[key])
      ? [...DEFAULT_CONFIG[key]]
      : DEFAULT_CONFIG[key] && typeof DEFAULT_CONFIG[key] === 'object'
        ? { ...DEFAULT_CONFIG[key] }
        : DEFAULT_CONFIG[key];
    const updated = saveConfigPatch(
      { [key]: defVal },
      configPath,
      key === 'themeSubthemes' ? { replaceThemeSubthemes: true } : {}
    );
    if (flags.json) {
      process.stdout.write(
        JSON.stringify({ ok: true, key, value: updated[key], configPath, config: updated }, null, 2) + '\n'
      );
    } else {
      process.stdout.write(`Reset ${key} to default in ${configPath}\n`);
    }
    return;
  }

  process.stderr.write(`Unknown config subcommand: ${sub}\n\n`);
  printHelp();
  process.exitCode = 2;
}

async function main() {
  const { command, positionals, flags } = parseArgs(process.argv);
  if (flags.help) {
    printHelp();
    return;
  }

  if (command === 'theme' || command === 'themes') {
    runThemeCommand(positionals, flags);
    return;
  }

  if (command === 'config') {
    runConfigCommand(positionals, flags);
    return;
  }

  if (command === 'icon') {
    runThemeCommand(['icon', ...positionals], flags);
    return;
  }

  const commonOpts = {
    port: flags.port,
    portFile: flags.portFile,
    configPath: flags.configPath,
    themesDir: flags.themesDir !== null ? flags.themesDir : undefined,
    iconsDir: flags.iconsDir !== null ? flags.iconsDir : undefined,
    pollIntervalMs: flags.pollIntervalMs,
  };

  if (command === 'inject') {
    const res = await runInjectOnce(commonOpts);
    if (flags.json) {
      process.stdout.write(JSON.stringify(res, null, 2) + '\n');
    } else if (!res.ok && res.reason === 'no-devtools-port') {
      process.stderr.write(
        'Orca CDP port not found. Launch Orca via Orca Prism.app (with --remote-debugging-port=0).\n'
      );
      process.exitCode = 1;
    } else {
      process.stdout.write(
        `Orca Prism injected on port ${res.port} (build ${res.buildHash}): ${res.targets.length} page(s)\n`
      );
      for (const t of res.targets) {
        process.stdout.write(
          `  - [${t.ok ? 'OK' : 'ERR'}] ${t.title || t.targetId} (${t.url})${t.error ? `: ${t.error}` : ''}\n`
        );
      }
      if (!res.ok) process.exitCode = 1;
    }
    return;
  }

  if (command === 'remove') {
    const res = await runRemoveOnce(commonOpts);
    if (flags.json) {
      process.stdout.write(JSON.stringify(res, null, 2) + '\n');
    } else if (!res.ok && res.reason === 'no-devtools-port') {
      process.stdout.write('No active Orca CDP port found; nothing to remove.\n');
    } else {
      process.stdout.write(`Orca Prism removed on port ${res.port}: ${res.targets.length} page(s)\n`);
      for (const t of res.targets) {
        process.stdout.write(`  - [${t.ok ? 'OK' : 'ERR'}] ${t.title || t.targetId}\n`);
      }
    }
    return;
  }

  if (command === 'version') {
    const appSupportDir = flags.configPath ? path.dirname(path.resolve(flags.configPath)) : getAppSupportDir();
    const appVersion = getInstalledAppVersion(appSupportDir);
    const runtimeVersion = '2.0.0';
    if (flags.json) {
      process.stdout.write(
        JSON.stringify({ appVersion, runtimeVersion, nodeVersion: process.version }, null, 2) + '\n'
      );
    } else {
      process.stdout.write(`Orca Prism v${appVersion} (runtime ${runtimeVersion})\n`);
    }
    return;
  }

  if (command === 'update') {
    const configPath = flags.configPath || getConfigPath();
    const appSupportDir = flags.configPath ? path.dirname(path.resolve(configPath)) : getAppSupportDir();
    const cfg = loadConfig(configPath);
    if (flags.feed) {
      cfg.updateFeedUrl = validateFeedUrl(flags.feed);
    }
    const currentVersion = getInstalledAppVersion(appSupportDir);
    const checkRes = await checkForUpdates({
      config: cfg,
      configPath,
      appSupportDir,
      currentVersion,
    });
    if (!checkRes.ok) {
      if (flags.json) {
        process.stdout.write(JSON.stringify(checkRes, null, 2) + '\n');
      } else {
        process.stderr.write(`Update check failed: ${checkRes.error}\n`);
      }
      process.exitCode = 1;
      return;
    }
    if (flags.check) {
      if (flags.json) {
        process.stdout.write(JSON.stringify(checkRes, null, 2) + '\n');
      } else {
        process.stdout.write(`Current: v${checkRes.currentVersion}\n`);
        process.stdout.write(`Latest:  v${checkRes.latestVersion || checkRes.currentVersion}\n`);
        process.stdout.write(
          checkRes.hasUpdate ? `Status:  Update available!\n` : `Status:  Up to date.\n`
        );
        if (checkRes.releaseUrl) process.stdout.write(`Release: ${checkRes.releaseUrl}\n`);
        if (checkRes.notes) process.stdout.write(`\n${checkRes.notes.trim()}\n`);
      }
      return;
    }

    if (!checkRes.hasUpdate && !flags.force) {
      if (flags.json) {
        process.stdout.write(
          JSON.stringify(
            { ok: true, updated: false, reason: 'up-to-date', currentVersion: checkRes.currentVersion, latestVersion: checkRes.latestVersion },
            null,
            2
          ) + '\n'
        );
      } else {
        process.stdout.write(`Orca Prism v${checkRes.currentVersion} is already up to date.\n`);
      }
      return;
    }

    if (!flags.yes) {
      if (!process.stdin.isTTY) {
        const msg = 'Update available. Pass --yes to apply non-interactively.';
        if (flags.json) {
          process.stdout.write(JSON.stringify({ ok: false, error: msg, check: checkRes }, null, 2) + '\n');
        } else {
          process.stderr.write(`${msg}\n`);
        }
        process.exitCode = 1;
        return;
      }
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      const ans = await rl.question(`Install Orca Prism v${checkRes.latestVersion}? [y/N] `);
      rl.close();
      if (!/^y(es)?$/i.test(String(ans || '').trim())) {
        process.stdout.write('Update cancelled.\n');
        return;
      }
    }

    const applyRes = await applyUpdate({
      config: cfg,
      configPath,
      appSupportDir,
      currentVersion,
      checkResult: checkRes,
      force: flags.force,
      noRestart: flags.noRestart,
      onProgress: (st) => {
        if (!flags.json) {
          const pct = st.progress?.percent !== null && st.progress?.percent !== undefined ? ` ${st.progress.percent}%` : '';
          process.stderr.write(`==> ${st.status}${pct}\n`);
        }
      },
    });
    if (flags.json) {
      process.stdout.write(JSON.stringify(applyRes, null, 2) + '\n');
    } else {
      process.stdout.write(
        `Updated Orca Prism: v${applyRes.previousVersion} -> v${applyRes.currentVersion}\n`
      );
      if (applyRes.backupDir) {
        process.stdout.write(`Backup: ${applyRes.backupDir}\n`);
      }
    }
    return;
  }

  if (command === 'status') {
    const res = await runStatusOnce(commonOpts);
    if (flags.json) {
      process.stdout.write(JSON.stringify(res, null, 2) + '\n');
    } else {
      process.stdout.write(`App Version: v${res.appVersion}\n`);
      process.stdout.write(`Daemon: ${res.daemonRunning ? `running (PID ${res.daemonPid})` : 'stopped'}\n`);
      process.stdout.write(`CDP Bridge: ${res.cdpConnected ? `connected (127.0.0.1:${res.port})` : 'disconnected'}\n`);
      process.stdout.write(
        `Auto-bridge: ${res.autoBridgeColdLaunch !== false ? `enabled (${res.coldLaunchWindowSeconds ?? 15}s window)` : 'disabled'}\n`
      );
      process.stdout.write(`Config: ${res.configPath}\n`);
      if (res.update) {
        const up = res.update;
        const summary = up.hasUpdate
          ? `update available (v${up.latestVersion})`
          : up.status === 'error'
            ? `error (${up.error || 'unknown'})`
            : `${up.status}${up.latestVersion ? ` (latest v${up.latestVersion})` : ''}`;
        process.stdout.write(`Updates: ${summary}\n`);
      }
      if (res.targets.length) {
        process.stdout.write(`Orca Pages (${res.targets.length}):\n`);
        for (const t of res.targets) {
          const st = t.status;
          process.stdout.write(
            `  - ${t.title || t.targetId}: ${st?.active ? `active (v${st.version}, app v${st.appVersion || res.appVersion}, ${st.buildHash})` : 'inactive'}\n`
          );
        }
      }
    }
    return;
  }

  if (command === 'watch') {
    await startWatchDaemon(commonOpts);
    return;
  }

  if (command === 'win-launch') {
    const res = await runWindowsLaunch({
      appDir: flags.appDir,
      embeddedRuntimeDir: flags.embeddedRuntime,
      orcaExeOverride: flags.orcaExe,
      daemonOnly: flags.daemonOnly,
      configPath: flags.configPath,
      themesDir: flags.themesDir !== null ? flags.themesDir : undefined,
      iconsDir: flags.iconsDir !== null ? flags.iconsDir : undefined,
    });
    if (flags.json) {
      process.stdout.write(JSON.stringify(res, null, 2) + '\n');
    }
    return;
  }

  process.stderr.write(`Unknown command: ${command}\n\n`);
  printHelp();
  process.exitCode = 2;
}

main().catch((err) => {
  process.stderr.write(`orca-prism error: ${err?.message || err}\n`);
  process.exit(1);
});
