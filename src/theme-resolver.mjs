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
import { getIconsDir, getThemesDir } from './config.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT_DIR = path.resolve(__dirname, '..');

export const THEME_ID_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/;
export const SUBTHEME_ID_RE = /^[a-z0-9][a-z0-9-]{0,47}$/;
export const FRAME_VARIANT_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/;
const FORBIDDEN_PROTO_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const ALLOWED_ACCENT_OVERRIDE_KEYS = new Set([
  'accent',
  'accent2',
  'accentGlow',
  'accentBorder',
  'accentSoft',
  'rim',
  'glow',
]);
const ALLOWED_BUTTON_PALETTE_KEYS = new Set([
  'bg',
  'hoverBg',
  'activeBg',
  'border',
  'hoverBorder',
  'activeBorder',
  'glow',
  'sheen',
  'text',
  'accent',
  'primaryBg',
  'primaryFg',
  'primaryBorder',
  'primaryShadow',
]);
const ALLOWED_CLICK_PALETTE_KEYS = new Set([
  'sigil',
  'emblem',
  'variant',
  'clickVariant',
  'primary',
  'secondary',
  'tertiary',
  'core',
  'ash',
  'ray',
  'rayTip',
  'arc',
  'spark',
  'colors',
]);
const ALLOWED_TEXT_PALETTE_KEYS = new Set([
  'accent',
  'accentBright',
  'caret',
  'selectionBg',
  'selectionText',
  'placeholder',
  'activeTabText',
  'activeNavText',
  'badgeText',
]);
const ALLOWED_GRADIENT_PALETTE_KEYS = new Set([
  'globalGradient',
  'textGradient',
  'borderGradient',
  'subtleBorderGradient',
  'quotaGradient',
  'effortGradient',
  'quadrantTL',
  'quadrantBL',
  'quadrantTR',
  'quadrantBR',
  'hoverWash',
  'beamBg',
]);
const ALLOWED_BACKDROP_PALETTE_KEYS = new Set([
  'spectrumStops',
  'horizonStops',
  'rippleInk',
  'rippleWave',
  'backdropRadial',
]);
const ALLOWED_CHAT_KEYS = new Set([
  'foreground',
  'foregroundStrong',
  'foregroundFaint',
  'boldForeground',
  'italicForeground',
  'link',
  'linkHover',
  'heading',
  'headingAccent',
  'userBg',
  'userBorder',
  'userBorderHover',
  'userTopRim',
  'userGlow',
  'userSpine',
  'cardBg',
  'cardBgHover',
  'cardBorder',
  'cardBorderHover',
  'cardTopRim',
  'codeBg',
  'codeBorder',
  'codeHeaderBg',
  'codeForeground',
  'inlineCodeBg',
  'inlineCodeBorder',
  'inlineCodeForeground',
  'blockquoteBg',
  'blockquoteBorder',
  'marker',
  'rail',
  'railActive',
  'tableHeaderBg',
  'tableBorder',
  'selectionBg',
  'selectionFg',
  'sheet',
  'focusRing',
  'textShadow',
]);
const DISALLOWED_SUBTHEME_MUTATION_KEYS = ['surfaces', 'colors', 'layout', 'spectrum', 'vial', 'effort'];
export const MAX_ASSET_BYTES = 512 * 1024;
export const MAX_APP_ICON_BYTES = 1024 * 1024;
export const MAX_APP_ICON_THUMB_BYTES = 256 * 1024;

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

const BUILTIN_ORDER = [
  'obsidian',
  'vampire',
  'ember',
  'sakura-noir',
  'cyber-jade',
  'aurum-sovereign',
  'cyberpunk-2077',
  'bloodborne',
  'warhammer-chaos',
];
const VALID_MASCOT_MODES = new Set(['pixel-rig', 'pixel-custom', 'sprite-pack', 'off']);
export const VALID_INTERACTION_FX = Object.freeze([
  'prism-refraction',
  'blood-moon',
  'forge-ember',
  'sakura-shimmer',
  'cyber-scan',
  'aurum-gild',
  'cyber-glitch',
  'paleblood-hunt',
  'chaos-warp-forge',
]);
export const DEFAULT_INTERACTION_FX = 'prism-refraction';
const VALID_INTERACTION_FX_SET = new Set(VALID_INTERACTION_FX);

export const VALID_TIERS = Object.freeze(['standard', 'flagship']);
export const DEFAULT_TIER = 'standard';
const VALID_TIER_SET = new Set(VALID_TIERS);

export const VALID_CLICK_EFFECTS = Object.freeze([
  'default',
  'blood-rune-slash',
  'sandevistan-glitch',
  'chaos-warp-rift',
]);
export const DEFAULT_CLICK_EFFECT = 'default';
const VALID_CLICK_EFFECT_SET = new Set(VALID_CLICK_EFFECTS);

export const VALID_COMPOSER_FRAMES = Object.freeze([
  'default',
  'yharnam-altar',
  'nightcity-hud',
  'chaos-warp-altar',
]);
export const DEFAULT_COMPOSER_FRAME = 'default';
const VALID_COMPOSER_FRAME_SET = new Set(VALID_COMPOSER_FRAMES);

export function normalizeInteractionFx(val, fallback = DEFAULT_INTERACTION_FX) {
  if (typeof val === 'string' && VALID_INTERACTION_FX_SET.has(val)) {
    return val;
  }
  return VALID_INTERACTION_FX_SET.has(fallback) ? fallback : DEFAULT_INTERACTION_FX;
}

export function normalizeTier(val, fallback = DEFAULT_TIER) {
  if (typeof val === 'string' && VALID_TIER_SET.has(val)) {
    return val;
  }
  return VALID_TIER_SET.has(fallback) ? fallback : DEFAULT_TIER;
}

export function normalizeClickEffect(val, fallback = DEFAULT_CLICK_EFFECT) {
  if (typeof val === 'string' && VALID_CLICK_EFFECT_SET.has(val)) {
    return val;
  }
  return VALID_CLICK_EFFECT_SET.has(fallback) ? fallback : DEFAULT_CLICK_EFFECT;
}

export function normalizeComposerFrame(val, fallback = DEFAULT_COMPOSER_FRAME) {
  if (typeof val === 'string' && VALID_COMPOSER_FRAME_SET.has(val)) {
    return val;
  }
  return VALID_COMPOSER_FRAME_SET.has(fallback) ? fallback : DEFAULT_COMPOSER_FRAME;
}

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
  if (!s || s.length > 320) return false;
  // Block CSS injection characters
  if (/[;{}<>]|url\s*\(|expression\s*\(|@import/i.test(s)) return false;
  return true;
}

function validateMascotObject(mascot, errors, prefix = 'Theme "mascot"') {
  if (!isPlainObject(mascot)) {
    errors.push(`${prefix} must be an object`);
    return;
  }
  const mode = mascot.mode;
  if (mode !== undefined && !VALID_MASCOT_MODES.has(mode)) {
    errors.push(`Invalid mascot.mode "${String(mode)}"`);
  }
  if (mode === 'pixel-custom') {
    const list = Array.isArray(mascot.species)
      ? mascot.species
      : isPlainObject(mascot.species)
        ? [mascot.species]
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
    const validateSpriteStates = (statesObj, stPrefix) => {
      if (!isPlainObject(statesObj) || !isPlainObject(statesObj.idle)) {
        errors.push(`${stPrefix} requires states.idle definition`);
        return;
      }
      for (const [stName, stDef] of Object.entries(statesObj)) {
        if (!isPlainObject(stDef)) {
          errors.push(`${stPrefix}.states.${stName} must be an object`);
          continue;
        }
        const hasFrames = Array.isArray(stDef.frames) && stDef.frames.length > 0;
        const hasSheet = typeof stDef.sheet === 'string' && stDef.sheet.trim().length > 0;
        if (!hasFrames && !hasSheet) {
          errors.push(`${stPrefix}.states.${stName} must specify non-empty frames[] or sheet`);
        }
      }
    };
    const spriteActors = Array.isArray(mascot.actors)
      ? mascot.actors
      : Array.isArray(mascot.species)
        ? mascot.species
        : null;
    if (spriteActors) {
      if (spriteActors.length === 0 || spriteActors.length > 4) {
        errors.push('sprite-pack actors/species requires 1 to 4 definitions');
      } else {
        for (let i = 0; i < spriteActors.length; i += 1) {
          const actorDef = spriteActors[i];
          if (!isPlainObject(actorDef)) {
            errors.push(`sprite-pack actors[${i}] must be an object`);
            continue;
          }
          validateSpriteStates(actorDef.states, `sprite-pack actors[${i}]`);
        }
      }
    } else {
      validateSpriteStates(mascot.states, 'sprite-pack');
    }
  }
}

export function validateSubthemeObject(raw, opts = {}) {
  const errors = [];
  const warnings = [];
  const label = opts.label || 'Sub-theme';

  if (!isPlainObject(raw)) {
    return { ok: false, errors: [`${label} must be a JSON object`], warnings };
  }

  if (typeof raw.id !== 'string' || !SUBTHEME_ID_RE.test(raw.id) || FORBIDDEN_PROTO_KEYS.has(raw.id)) {
    errors.push(`Invalid subtheme id "${String(raw.id ?? '')}" (must match ${SUBTHEME_ID_RE})`);
  }

  const effectiveParent =
    typeof raw.parentTheme === 'string' && raw.parentTheme.trim()
      ? raw.parentTheme.trim()
      : typeof opts.expectedParentTheme === 'string' && opts.expectedParentTheme.trim()
        ? opts.expectedParentTheme.trim()
        : '';

  if (opts.requireParentTheme && !effectiveParent) {
    errors.push(`${label} missing required "parentTheme"`);
  } else if (raw.parentTheme !== undefined) {
    if (
      typeof raw.parentTheme !== 'string' ||
      !THEME_ID_RE.test(raw.parentTheme) ||
      FORBIDDEN_PROTO_KEYS.has(raw.parentTheme)
    ) {
      errors.push(`Invalid parentTheme "${String(raw.parentTheme)}" (must match ${THEME_ID_RE})`);
    } else if (opts.expectedParentTheme && raw.parentTheme !== opts.expectedParentTheme) {
      errors.push(
        `Subtheme "${raw.id || '?'}" parentTheme "${raw.parentTheme}" does not match expected "${opts.expectedParentTheme}"`
      );
    }
  }

  if (raw.mode !== undefined && raw.mode !== 'dark') {
    errors.push(`Unsupported subtheme mode "${String(raw.mode)}": must be "dark"`);
  }

  for (const forbidden of DISALLOWED_SUBTHEME_MUTATION_KEYS) {
    if (raw[forbidden] !== undefined) {
      errors.push(
        `Sub-theme cannot mutate mother layout/surface field "${forbidden}"; use bounded "accentOverrides", "chat", "textPalette", "frameStyle", "buttonPalette", "clickPalette", or "mascot"`
      );
    }
  }

  if (raw.interactionFx !== undefined) {
    if (typeof raw.interactionFx !== 'string' || !VALID_INTERACTION_FX_SET.has(raw.interactionFx)) {
      errors.push(
        `Invalid subtheme interactionFx "${String(raw.interactionFx)}"; allowed: ${VALID_INTERACTION_FX.join(', ')}`
      );
    }
  }

  if (raw.clickEffect !== undefined) {
    if (typeof raw.clickEffect !== 'string' || !VALID_CLICK_EFFECT_SET.has(raw.clickEffect)) {
      errors.push(
        `Invalid subtheme clickEffect "${String(raw.clickEffect)}"; allowed: ${VALID_CLICK_EFFECTS.join(', ')}`
      );
    }
  }

  if (raw.composerFrame !== undefined) {
    if (typeof raw.composerFrame !== 'string' || !VALID_COMPOSER_FRAME_SET.has(raw.composerFrame)) {
      errors.push(
        `Invalid subtheme composerFrame "${String(raw.composerFrame)}"; allowed: ${VALID_COMPOSER_FRAMES.join(', ')}`
      );
    }
  }

  if (raw.composerFrameVariant !== undefined) {
    if (typeof raw.composerFrameVariant !== 'string' || !FRAME_VARIANT_RE.test(raw.composerFrameVariant)) {
      errors.push(`Invalid subtheme composerFrameVariant "${String(raw.composerFrameVariant)}"`);
    }
  }

  for (const iconField of ['icon', 'iconThumb', 'appIcon', 'appIconThumb']) {
    if (raw[iconField] !== undefined && (typeof raw[iconField] !== 'string' || !raw[iconField].trim())) {
      errors.push(`Subtheme "${iconField}" must be a non-empty string path or data URI`);
    }
  }

  if (raw.swatches !== undefined) {
    if (!Array.isArray(raw.swatches) || raw.swatches.length === 0 || raw.swatches.length > 5) {
      errors.push('Subtheme "swatches" must be an array of 1 to 5 colors');
    } else if (raw.swatches.some((c) => !isSafeCssValue(c))) {
      errors.push('Subtheme "swatches" contains invalid CSS color value');
    }
  }

  if (raw.frameStyle !== undefined) {
    if (!isPlainObject(raw.frameStyle)) {
      errors.push('Subtheme "frameStyle" must be an object');
    } else {
      for (const [k, v] of Object.entries(raw.frameStyle)) {
        if (FORBIDDEN_PROTO_KEYS.has(k)) continue;
        if (Array.isArray(v)) {
          if (v.length === 0 || v.length > 8 || v.some((item) => !isSafeCssValue(item))) {
            errors.push(`Invalid array value for frameStyle.${k}`);
          }
        } else if (isPlainObject(v)) {
          for (const [sk, sv] of Object.entries(v)) {
            if (FORBIDDEN_PROTO_KEYS.has(sk)) continue;
            if (!isSafeCssValue(sv)) {
              errors.push(`Unsafe or non-string value for frameStyle.${k}.${sk}`);
            }
          }
        } else if (!isSafeCssValue(v)) {
          errors.push(`Unsafe or non-string value for frameStyle.${k}`);
        }
      }
    }
  }

  if (raw.buttonPalette !== undefined) {
    if (!isPlainObject(raw.buttonPalette)) {
      errors.push('Subtheme "buttonPalette" must be an object');
    } else {
      for (const [k, v] of Object.entries(raw.buttonPalette)) {
        if (FORBIDDEN_PROTO_KEYS.has(k)) continue;
        if (!ALLOWED_BUTTON_PALETTE_KEYS.has(k)) {
          errors.push(
            `Unsupported buttonPalette key "${k}"; allowed: ${Array.from(ALLOWED_BUTTON_PALETTE_KEYS).join(', ')}`
          );
          continue;
        }
        if (!isSafeCssValue(v)) {
          errors.push(`Unsafe or non-string value for buttonPalette.${k}`);
        }
      }
    }
  }

  if (raw.clickPalette !== undefined) {
    if (!isPlainObject(raw.clickPalette)) {
      errors.push('Subtheme "clickPalette" must be an object');
    } else {
      for (const [k, v] of Object.entries(raw.clickPalette)) {
        if (FORBIDDEN_PROTO_KEYS.has(k)) continue;
        if (!ALLOWED_CLICK_PALETTE_KEYS.has(k)) {
          errors.push(
            `Unsupported clickPalette key "${k}"; allowed: ${Array.from(ALLOWED_CLICK_PALETTE_KEYS).join(', ')}`
          );
          continue;
        }
        if (k === 'colors') {
          if (!Array.isArray(v) || v.length === 0 || v.length > 6 || v.some((c) => !isSafeCssValue(c))) {
            errors.push('clickPalette.colors must be an array of 1 to 6 safe colors');
          }
        } else if (!isSafeCssValue(v)) {
          errors.push(`Unsafe or non-string value for clickPalette.${k}`);
        }
      }
    }
  }

  if (raw.accentOverrides !== undefined) {
    if (!isPlainObject(raw.accentOverrides)) {
      errors.push('Subtheme "accentOverrides" must be an object');
    } else {
      for (const [k, v] of Object.entries(raw.accentOverrides)) {
        if (FORBIDDEN_PROTO_KEYS.has(k)) continue;
        if (!ALLOWED_ACCENT_OVERRIDE_KEYS.has(k)) {
          errors.push(
            `Disallowed accentOverrides key "${k}" (mother surfaces/layout immutable); allowed: ${Array.from(ALLOWED_ACCENT_OVERRIDE_KEYS).join(', ')}`
          );
          continue;
        }
        if (!isSafeCssValue(v)) {
          errors.push(`Unsafe or non-string value for accentOverrides.${k}`);
        }
      }
    }
  }

  if (raw.chat !== undefined) {
    if (!isPlainObject(raw.chat)) {
      errors.push('Subtheme "chat" must be an object');
    } else {
      for (const [k, v] of Object.entries(raw.chat)) {
        if (FORBIDDEN_PROTO_KEYS.has(k)) continue;
        if (!ALLOWED_CHAT_KEYS.has(k)) {
          errors.push(
            `Unsupported subtheme chat key "${k}"; allowed: ${Array.from(ALLOWED_CHAT_KEYS).join(', ')}`
          );
          continue;
        }
        if (!isSafeCssValue(v)) {
          errors.push(`Unsafe or non-string value for chat.${k}`);
        }
      }
    }
  }

  if (raw.textPalette !== undefined) {
    if (!isPlainObject(raw.textPalette)) {
      errors.push('Subtheme "textPalette" must be an object');
    } else {
      for (const [k, v] of Object.entries(raw.textPalette)) {
        if (FORBIDDEN_PROTO_KEYS.has(k)) continue;
        if (!ALLOWED_TEXT_PALETTE_KEYS.has(k)) {
          errors.push(
            `Unsupported textPalette key "${k}"; allowed: ${Array.from(ALLOWED_TEXT_PALETTE_KEYS).join(', ')}`
          );
          continue;
        }
        if (!isSafeCssValue(v)) {
          errors.push(`Unsafe or non-string value for textPalette.${k}`);
        }
      }
    }
  }

  if (raw.gradientPalette !== undefined) {
    if (!isPlainObject(raw.gradientPalette)) {
      errors.push('Subtheme "gradientPalette" must be an object');
    } else {
      for (const [k, v] of Object.entries(raw.gradientPalette)) {
        if (FORBIDDEN_PROTO_KEYS.has(k)) continue;
        if (!ALLOWED_GRADIENT_PALETTE_KEYS.has(k)) {
          errors.push(
            `Unsupported gradientPalette key "${k}"; allowed: ${Array.from(ALLOWED_GRADIENT_PALETTE_KEYS).join(', ')}`
          );
          continue;
        }
        if (!isSafeCssValue(v)) {
          errors.push(`Unsafe or non-string value for gradientPalette.${k}`);
        }
      }
    }
  }

  if (raw.backdropPalette !== undefined) {
    if (!isPlainObject(raw.backdropPalette)) {
      errors.push('Subtheme "backdropPalette" must be an object');
    } else {
      for (const [k, v] of Object.entries(raw.backdropPalette)) {
        if (FORBIDDEN_PROTO_KEYS.has(k)) continue;
        if (!ALLOWED_BACKDROP_PALETTE_KEYS.has(k)) {
          errors.push(
            `Unsupported backdropPalette key "${k}"; allowed: ${Array.from(ALLOWED_BACKDROP_PALETTE_KEYS).join(', ')}`
          );
          continue;
        }
        if (k === 'spectrumStops' || k === 'horizonStops') {
          if (!Array.isArray(v) || v.length !== 4 || v.some((c) => !parseColorToRgb(c))) {
            errors.push(`backdropPalette.${k} must be an array of 4 valid colors`);
          }
        } else if (!isSafeCssValue(v)) {
          errors.push(`Unsafe or non-string value for backdropPalette.${k}`);
        }
      }
    }
  }

  if (raw.mascot !== undefined) {
    validateMascotObject(raw.mascot, errors, 'Subtheme "mascot"');
  }

  return { ok: errors.length === 0, errors, warnings };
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

  if (raw.interactionFx !== undefined) {
    if (typeof raw.interactionFx !== 'string' || !VALID_INTERACTION_FX_SET.has(raw.interactionFx)) {
      errors.push(
        `Invalid interactionFx "${String(raw.interactionFx)}"; allowed: ${VALID_INTERACTION_FX.join(', ')}`
      );
    }
  }

  if (raw.tier !== undefined) {
    if (typeof raw.tier !== 'string' || !VALID_TIER_SET.has(raw.tier)) {
      errors.push(`Invalid tier "${String(raw.tier)}"; allowed: ${VALID_TIERS.join(', ')}`);
    }
  }

  if (raw.clickEffect !== undefined) {
    if (typeof raw.clickEffect !== 'string' || !VALID_CLICK_EFFECT_SET.has(raw.clickEffect)) {
      errors.push(
        `Invalid clickEffect "${String(raw.clickEffect)}"; allowed: ${VALID_CLICK_EFFECTS.join(', ')}`
      );
    }
  }

  if (raw.composerFrame !== undefined) {
    if (typeof raw.composerFrame !== 'string' || !VALID_COMPOSER_FRAME_SET.has(raw.composerFrame)) {
      errors.push(
        `Invalid composerFrame "${String(raw.composerFrame)}"; allowed: ${VALID_COMPOSER_FRAMES.join(', ')}`
      );
    }
  }

  if (raw.name !== undefined && (typeof raw.name !== 'string' || !raw.name.trim())) {
    warnings.push('Theme "name" should be a non-empty string');
  } else if (raw.name === undefined) {
    warnings.push('Theme missing "name"; falling back to id');
  }

  for (const iconField of ['appIcon', 'appIconThumb']) {
    if (raw[iconField] !== undefined && (typeof raw[iconField] !== 'string' || !raw[iconField].trim())) {
      errors.push(`Theme "${iconField}" must be a non-empty string path or data URI`);
    }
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

  if (raw.chat !== undefined) {
    if (!isPlainObject(raw.chat)) {
      errors.push('Theme "chat" must be an object');
    } else {
      for (const [k, v] of Object.entries(raw.chat)) {
        if (!isSafeCssValue(v)) {
          errors.push(`Unsafe or non-string value for chat.${k}`);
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
    validateMascotObject(raw.mascot, errors, 'Theme "mascot"');
  }

  if (raw.defaultSubtheme !== undefined) {
    if (typeof raw.defaultSubtheme !== 'string' || !SUBTHEME_ID_RE.test(raw.defaultSubtheme)) {
      errors.push(`Invalid defaultSubtheme "${String(raw.defaultSubtheme)}" (must match ${SUBTHEME_ID_RE})`);
    }
  }

  if (raw.subthemes !== undefined) {
    if (!Array.isArray(raw.subthemes)) {
      errors.push('Theme "subthemes" must be an array');
    } else {
      const seenSubIds = new Set();
      for (let i = 0; i < raw.subthemes.length; i += 1) {
        const subRaw = raw.subthemes[i];
        const subRes = validateSubthemeObject(subRaw, {
          requireParentTheme: false,
          expectedParentTheme: typeof raw.id === 'string' ? raw.id : undefined,
          label: `subthemes[${i}]`,
        });
        errors.push(...subRes.errors);
        warnings.push(...subRes.warnings);
        if (subRaw && typeof subRaw.id === 'string') {
          if (seenSubIds.has(subRaw.id)) {
            errors.push(`Duplicate subtheme id "${subRaw.id}" in theme "${raw.id || '?'}"`);
          }
          seenSubIds.add(subRaw.id);
        }
      }
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}

function readJsonSafe(filePath) {
  let rawText;
  try {
    rawText = fs.readFileSync(filePath, 'utf8');
  } catch (err) {
    return { ok: false, error: `Failed to read theme file: ${err.message}` };
  }
  try {
    return { ok: true, parsed: JSON.parse(rawText) };
  } catch (err) {
    return { ok: false, error: `Invalid JSON: ${err.message}` };
  }
}

function readSubthemeJsonFile(filePath, source, baseDir, expectedParentTheme = null) {
  const r = readJsonSafe(filePath);
  if (!r.ok) {
    return { ok: false, file: filePath, error: r.error };
  }
  const validation = validateSubthemeObject(r.parsed, {
    requireParentTheme: !expectedParentTheme,
    expectedParentTheme: expectedParentTheme || undefined,
    label: `Subtheme "${r.parsed?.id || path.basename(filePath)}"`,
  });
  if (!validation.ok) {
    return { ok: false, file: filePath, error: validation.errors.join('; '), warnings: validation.warnings };
  }
  const parentTheme =
    typeof r.parsed.parentTheme === 'string' && r.parsed.parentTheme.trim()
      ? r.parsed.parentTheme.trim()
      : expectedParentTheme;
  return {
    ok: true,
    subtheme: {
      ...deepClone(r.parsed),
      parentTheme,
      name: r.parsed.name || r.parsed.id,
      __source: source,
      __baseDir: baseDir,
      __filePath: filePath,
    },
    warnings: validation.warnings,
  };
}

function readThemeJsonFile(filePath, source, baseDir) {
  const r = readJsonSafe(filePath);
  if (!r.ok) {
    return { ok: false, file: filePath, error: r.error };
  }
  const parsed = r.parsed;
  const validation = validateThemeObject(parsed);
  if (!validation.ok) {
    return { ok: false, file: filePath, error: validation.errors.join('; '), warnings: validation.warnings };
  }
  return {
    ok: true,
    theme: {
      ...parsed,
      mode: 'dark',
      tier: normalizeTier(parsed.tier),
      interactionFx: normalizeInteractionFx(parsed.interactionFx),
      clickEffect: normalizeClickEffect(parsed.clickEffect),
      composerFrame: normalizeComposerFrame(parsed.composerFrame),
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

function normalizeInlineSubthemes(motherTheme) {
  const out = [];
  const seen = new Set();
  if (!Array.isArray(motherTheme.subthemes)) return out;
  for (const rawSub of motherTheme.subthemes) {
    if (!isPlainObject(rawSub) || typeof rawSub.id !== 'string') continue;
    if (seen.has(rawSub.id)) continue;
    seen.add(rawSub.id);
    out.push({
      ...deepClone(rawSub),
      parentTheme: motherTheme.id,
      name: rawSub.name || rawSub.id,
      __source: motherTheme.__source || 'builtin',
      __baseDir: motherTheme.__baseDir || null,
      __filePath: motherTheme.__filePath || null,
    });
  }
  return out;
}

export function loadThemesCatalog({ rootDir = DEFAULT_ROOT_DIR, themesDir = getThemesDir() } = {}) {
  const warnings = [];
  const byId = new Map();

  for (const t of listBuiltInThemes(rootDir)) {
    byId.set(t.id, t);
  }

  const externalSubthemeCandidates = [];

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
        if (ent.name === 'subthemes') {
          const subthemesRoot = path.join(themesDir, 'subthemes');
          let motherDirs = [];
          try {
            motherDirs = fs.readdirSync(subthemesRoot, { withFileTypes: true });
          } catch {}
          for (const mEnt of motherDirs) {
            if (mEnt.name.startsWith('.') || !mEnt.isDirectory()) continue;
            if (!THEME_ID_RE.test(mEnt.name)) continue;
            const motherSubDir = path.join(subthemesRoot, mEnt.name);
            let subEntries = [];
            try {
              subEntries = fs.readdirSync(motherSubDir, { withFileTypes: true });
            } catch {}
            for (const sEnt of subEntries) {
              if (sEnt.name.startsWith('.')) continue;
              if (sEnt.isFile() && sEnt.name.endsWith('.json')) {
                externalSubthemeCandidates.push({
                  filePath: path.join(motherSubDir, sEnt.name),
                  baseDir: motherSubDir,
                  expectedParentTheme: mEnt.name,
                });
              } else if (sEnt.isDirectory()) {
                const nestedSub = path.join(motherSubDir, sEnt.name, 'subtheme.json');
                if (fs.existsSync(nestedSub)) {
                  externalSubthemeCandidates.push({
                    filePath: nestedSub,
                    baseDir: path.join(motherSubDir, sEnt.name),
                    expectedParentTheme: mEnt.name,
                  });
                }
              }
            }
          }
          continue;
        }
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
      const peek = readJsonSafe(cand.filePath);
      if (!peek.ok) {
        warnings.push({ file: cand.filePath, error: peek.error });
        continue;
      }
      if (isPlainObject(peek.parsed) && peek.parsed.parentTheme !== undefined) {
        externalSubthemeCandidates.push({
          filePath: cand.filePath,
          baseDir: cand.baseDir,
          expectedParentTheme: null,
        });
        continue;
      }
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

  // Attach inline subthemes + discovered drop-in external subthemes to their mother themes
  const subthemesByMother = new Map();
  for (const mother of byId.values()) {
    subthemesByMother.set(mother.id, normalizeInlineSubthemes(mother));
  }

  externalSubthemeCandidates.sort((a, b) => a.filePath.localeCompare(b.filePath));
  for (const cand of externalSubthemeCandidates) {
    const res = readSubthemeJsonFile(cand.filePath, 'user', cand.baseDir, cand.expectedParentTheme);
    if (!res.ok) {
      warnings.push({ file: cand.filePath, error: res.error, warnings: res.warnings || [] });
      continue;
    }
    if (res.warnings && res.warnings.length > 0) {
      warnings.push({ file: cand.filePath, warnings: res.warnings });
    }
    const sub = res.subtheme;
    const mother = byId.get(sub.parentTheme);
    if (!mother) {
      warnings.push({
        file: cand.filePath,
        subthemeId: sub.id,
        error: `Subtheme "${sub.id}" references unknown parentTheme "${sub.parentTheme}"`,
      });
      continue;
    }
    const list = subthemesByMother.get(mother.id) || [];
    const existingIdx = list.findIndex((item) => item.id === sub.id);
    if (existingIdx >= 0) {
      list[existingIdx] = sub;
    } else {
      list.push(sub);
    }
    subthemesByMother.set(mother.id, list);
  }

  for (const mother of byId.values()) {
    const list = subthemesByMother.get(mother.id) || [];
    if (list.length > 0) {
      mother.subthemes = list;
      if (!mother.defaultSubtheme) {
        mother.defaultSubtheme = list[0].id;
      }
    } else if (mother.subthemes !== undefined) {
      mother.subthemes = [];
    }
  }

  const themes = Array.from(byId.values());
  return { themes, byId, warnings };
}

function validateAndNormalizeDataUri(ref, label, maxBytes = MAX_ASSET_BYTES) {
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
  if (buf.length > maxBytes) {
    throw new Error(`Inline data URI exceeds ${maxBytes} bytes limit (${label}: ${buf.length} bytes)`);
  }
  if (mime === 'image/svg+xml') {
    const svgText = buf.toString('utf8');
    assertSafeSvgContent(svgText, label);
    return {
      dataUri: `data:image/svg+xml;base64,${Buffer.from(svgText, 'utf8').toString('base64')}`,
      byteLength: buf.length,
      filePath: null,
      mime,
    };
  }
  return {
    dataUri: `data:${mime};base64,${buf.toString('base64')}`,
    byteLength: buf.length,
    filePath: null,
    mime,
  };
}

function resolveSingleAssetDetailed(ref, baseDir, realBaseDir, label, opts = {}) {
  const maxBytes = opts.maxBytes ?? MAX_ASSET_BYTES;
  const readBytes = opts.readBytes !== false;
  if (typeof ref !== 'string' || !ref.trim()) {
    throw new Error(`Empty asset reference (${label})`);
  }
  const trimmed = ref.trim();

  if (/^data:/i.test(trimmed)) {
    return validateAndNormalizeDataUri(trimmed, label, maxBytes);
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
  if (st.size > maxBytes) {
    throw new Error(`Asset exceeds max size of ${maxBytes} bytes (${label}: ${st.size} bytes)`);
  }

  let dataUri = null;
  if (mime === 'image/svg+xml') {
    const rawBuf = fs.readFileSync(realCandidate);
    const svgText = rawBuf.toString('utf8');
    assertSafeSvgContent(svgText, `${label}:${trimmed}`);
    if (readBytes) {
      dataUri = `data:${mime};base64,${rawBuf.toString('base64')}`;
    }
  } else if (readBytes) {
    const rawBuf = fs.readFileSync(realCandidate);
    dataUri = `data:${mime};base64,${rawBuf.toString('base64')}`;
  }

  return {
    dataUri,
    byteLength: st.size,
    filePath: realCandidate,
    mime,
  };
}

function resolveSingleAssetRef(ref, baseDir, realBaseDir, label) {
  return resolveSingleAssetDetailed(ref, baseDir, realBaseDir, label).dataUri;
}

export function resolveThemeAssets(theme, baseDir = null) {
  const cloned = deepClone(theme);
  const effectiveBaseDir = baseDir || cloned.__baseDir || null;
  const realBaseDir = effectiveBaseDir && fs.existsSync(effectiveBaseDir) ? fs.realpathSync(effectiveBaseDir) : null;

  if (cloned.mascot && cloned.mascot.mode === 'sprite-pack') {
    const resolveSpriteStates = (statesObj, labelPrefix) => {
      if (!isPlainObject(statesObj)) return;
      for (const [stateName, stDef] of Object.entries(statesObj)) {
        if (!isPlainObject(stDef)) continue;
        if (Array.isArray(stDef.frames)) {
          stDef.frames = stDef.frames.map((frameRef, idx) =>
            resolveSingleAssetRef(frameRef, effectiveBaseDir, realBaseDir, `${labelPrefix}.${stateName}.frames[${idx}]`)
          );
        }
        if (typeof stDef.sheet === 'string' && stDef.sheet.trim()) {
          stDef.sheet = resolveSingleAssetRef(
            stDef.sheet,
            effectiveBaseDir,
            realBaseDir,
            `${labelPrefix}.${stateName}.sheet`
          );
        }
      }
    };
    resolveSpriteStates(cloned.mascot.states, `${cloned.id}.mascot.states`);
    const spriteActors = Array.isArray(cloned.mascot.actors)
      ? cloned.mascot.actors
      : Array.isArray(cloned.mascot.species)
      ? cloned.mascot.species
      : null;
    if (spriteActors) {
      spriteActors.forEach((actorDef, idx) => {
        if (isPlainObject(actorDef)) {
          resolveSpriteStates(actorDef.states, `${cloned.id}.mascot.actors[${idx}].states`);
        }
      });
    }
  }

  let appIconRes = null;
  if (typeof cloned.appIcon === 'string' && cloned.appIcon.trim()) {
    appIconRes = resolveSingleAssetDetailed(
      cloned.appIcon,
      effectiveBaseDir,
      realBaseDir,
      `${cloned.id}.appIcon`,
      { maxBytes: MAX_APP_ICON_BYTES, readBytes: false }
    );
    cloned.appIconPath = appIconRes.filePath;
    // Keep appIcon inline ONLY if no appIconThumb exists and size <= 256KB (or data URI)
    if (!cloned.appIconThumb && (!appIconRes.filePath || appIconRes.byteLength <= 256 * 1024)) {
      if (!appIconRes.dataUri && appIconRes.filePath) {
        const buf = fs.readFileSync(appIconRes.filePath);
        appIconRes.dataUri = `data:${appIconRes.mime};base64,${buf.toString('base64')}`;
      }
      cloned.appIcon = appIconRes.dataUri;
    } else {
      delete cloned.appIcon;
    }
  } else {
    delete cloned.appIcon;
    cloned.appIconPath = null;
  }

  if (typeof cloned.appIconThumb === 'string' && cloned.appIconThumb.trim()) {
    const thumbRes = resolveSingleAssetDetailed(
      cloned.appIconThumb,
      effectiveBaseDir,
      realBaseDir,
      `${cloned.id}.appIconThumb`,
      { maxBytes: MAX_APP_ICON_THUMB_BYTES, readBytes: true }
    );
    cloned.appIconPreview = thumbRes.dataUri;
    delete cloned.appIconThumb;
  } else {
    delete cloned.appIconThumb;
    if (appIconRes && appIconRes.byteLength <= MAX_ASSET_BYTES) {
      if (!appIconRes.dataUri && appIconRes.filePath) {
        const buf = fs.readFileSync(appIconRes.filePath);
        appIconRes.dataUri = `data:${appIconRes.mime};base64,${buf.toString('base64')}`;
      }
      cloned.appIconPreview = appIconRes.dataUri || null;
    } else {
      cloned.appIconPreview = null;
    }
  }

  return cloned;
}

function stripInternalMeta(theme) {
  const out = deepClone(theme);
  delete out.__source;
  delete out.__baseDir;
  delete out.__filePath;
  delete out.appIconPath;
  delete out.appIconPreview;
  delete out.appIcon;
  delete out.appIconThumb;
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
    const list = Array.isArray(mascot.actors) ? mascot.actors : Array.isArray(mascot.species) ? mascot.species : null;
    if (list && list.length) {
      const names = list.map((a) => a?.name || a?.id).filter(Boolean).slice(0, 4);
      if (names.length) return names.join(' × ');
    }
    return mascot.name || mascot.id || '贴图宠物';
  }
  const spec = String(mascot.spec || 'crab');
  if (spec === 'crab') return '像素蟹';
  if (spec === 'r:c1,d1' || /d1/.test(spec)) return '熔炉龙 × 像素蟹';
  return '像素萌宠';
}

function inferSubthemeOverrides(sub, mother = null) {
  if (Array.isArray(sub.overrides) && sub.overrides.length > 0) {
    return sub.overrides.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim());
  }
  const out = [];
  if (sub.mascot) out.push('mascot');
  if (
    sub.composerFrame ||
    sub.composerFrameVariant ||
    sub.frameStyle ||
    (mother && sub.composerFrame && sub.composerFrame !== mother.composerFrame)
  ) {
    out.push('frame');
  }
  if (
    sub.interactionFx ||
    sub.buttonPalette ||
    (mother && sub.interactionFx && sub.interactionFx !== mother.interactionFx)
  ) {
    out.push('buttons');
  }
  if (sub.clickEffect || sub.clickPalette) {
    out.push('click');
  }
  if (sub.chat || sub.textPalette) {
    out.push('typography');
  }
  return out.length > 0 ? out : ['mascot', 'frame', 'buttons'];
}

export function resolveSubthemeAssets(subtheme, baseDir = null) {
  const cloned = deepClone(subtheme);
  if (typeof cloned.icon === 'string' && cloned.icon.trim() && !cloned.appIcon) {
    cloned.appIcon = cloned.icon.trim();
  }
  if (typeof cloned.iconThumb === 'string' && cloned.iconThumb.trim() && !cloned.appIconThumb) {
    cloned.appIconThumb = cloned.iconThumb.trim();
  }
  const resolved = resolveThemeAssets(cloned, baseDir || cloned.__baseDir || null);
  delete resolved.icon;
  delete resolved.iconThumb;
  return resolved;
}

export function validateSubthemeFile(filePath, opts = {}) {
  const absPath = path.resolve(String(filePath || ''));
  const errors = [];
  const warnings = [];
  let parsed = null;
  try {
    const raw = fs.readFileSync(absPath, 'utf8');
    parsed = JSON.parse(raw);
  } catch (err) {
    return {
      ok: false,
      file: absPath,
      subthemeId: null,
      parentTheme: null,
      errors: [`Failed to read/parse JSON: ${err?.message || err}`],
      warnings,
    };
  }

  const v = validateSubthemeObject(parsed, {
    requireParentTheme: opts.requireParentTheme ?? false,
    expectedParentTheme: opts.expectedParentTheme,
    label: absPath,
  });
  errors.push(...v.errors);
  warnings.push(...v.warnings);

  if (v.ok) {
    try {
      resolveSubthemeAssets(parsed, path.dirname(absPath));
    } catch (err) {
      errors.push(`Asset validation failed: ${err?.message || err}`);
    }
  }

  return {
    ok: errors.length === 0,
    file: absPath,
    subthemeId: parsed?.id || null,
    parentTheme: parsed?.parentTheme || opts.expectedParentTheme || null,
    subtheme: errors.length === 0 ? parsed : null,
    errors,
    warnings,
  };
}

function summarizeSubtheme(sub, mother = null) {
  const swatches =
    Array.isArray(sub.swatches) && sub.swatches.length > 0
      ? sub.swatches.slice(0, 5)
      : Array.isArray(mother?.previewSwatches)
        ? mother.previewSwatches.slice(0, 4)
        : ['#4285F4', '#9B72CB', '#EA4335', '#FBBC04'];
  const mascot = sub.mascot || mother?.mascot || null;
  const mode = mascot?.mode || 'pixel-rig';
  const mascotTier = mode === 'pixel-rig' ? 'L1' : mode === 'pixel-custom' ? 'L2' : mode === 'sprite-pack' ? 'L3' : 'OFF';
  return {
    id: sub.id,
    parentTheme: sub.parentTheme || mother?.id || null,
    name: sub.name || sub.id,
    nameEn: sub.nameEn || sub.name || sub.id,
    badge: sub.badge || '',
    badgeEn: sub.badgeEn || sub.badge || '',
    description: sub.description || '',
    descriptionEn: sub.descriptionEn || sub.description || '',
    swatches,
    overrides: inferSubthemeOverrides(sub, mother),
    source: sub.__source || 'builtin',
    mascotMode: mode,
    mascotTier,
    mascotLabel: summarizeMascotLabel(mascot),
    composerFrame: normalizeComposerFrame(sub.composerFrame, mother?.composerFrame),
    composerFrameVariant: sub.composerFrameVariant || null,
    interactionFx: normalizeInteractionFx(sub.interactionFx, mother?.interactionFx),
    clickEffect: normalizeClickEffect(sub.clickEffect, mother?.clickEffect),
    hasCustomIcon: Boolean(sub.appIconPath || sub.appIconPreview || sub.appIcon),
  };
}

function stripSubthemeInternalMeta(sub) {
  const out = deepClone(sub);
  delete out.__source;
  delete out.__baseDir;
  delete out.__filePath;
  delete out.icon;
  delete out.iconThumb;
  return out;
}

function applySubthemeToMother(motherResolved, subResolved, subSummaries = []) {
  const out = deepClone(motherResolved);
  out.subthemes = deepClone(subSummaries);
  if (!subResolved) {
    out.activeSubthemeId = null;
    out.activeSubthemeName = null;
    out.activeSubthemeNameEn = null;
    out.activeSubthemeBadge = null;
    out.activeSubthemeBadgeEn = null;
    return {
      theme: out,
      appIconPath: motherResolved.appIconPath || null,
      appIconPreview: motherResolved.appIconPreview || null,
    };
  }

  if (isPlainObject(subResolved.mascot)) {
    const prevMode = out.mascot?.mode;
    if (subResolved.mascot.mode && prevMode && subResolved.mascot.mode !== prevMode) {
      out.mascot = deepClone(subResolved.mascot);
    } else {
      out.mascot = deepMerge(out.mascot, subResolved.mascot);
      if (Array.isArray(subResolved.mascot.actors)) {
        out.mascot.actors = deepClone(subResolved.mascot.actors);
      }
      if (Array.isArray(subResolved.mascot.species)) {
        out.mascot.species = deepClone(subResolved.mascot.species);
      }
    }
  }

  if (subResolved.composerFrame !== undefined) {
    out.composerFrame = normalizeComposerFrame(subResolved.composerFrame, out.composerFrame);
  }
  if (subResolved.composerFrameVariant !== undefined) {
    out.composerFrameVariant = subResolved.composerFrameVariant;
  } else {
    out.composerFrameVariant = subResolved.id;
  }
  if (isPlainObject(subResolved.frameStyle)) {
    out.frameStyle = deepClone(subResolved.frameStyle);
  }
  if (subResolved.interactionFx !== undefined) {
    out.interactionFx = normalizeInteractionFx(subResolved.interactionFx, out.interactionFx);
  }
  if (isPlainObject(subResolved.buttonPalette)) {
    out.buttonPalette = deepClone(subResolved.buttonPalette);
  }
  if (subResolved.clickEffect !== undefined) {
    out.clickEffect = normalizeClickEffect(subResolved.clickEffect, out.clickEffect);
  }
  if (isPlainObject(subResolved.clickPalette)) {
    out.clickPalette = deepClone(subResolved.clickPalette);
  }

  if (isPlainObject(subResolved.accentOverrides)) {
    if (!isPlainObject(out.colors)) out.colors = {};
    for (const [k, v] of Object.entries(subResolved.accentOverrides)) {
      if (!ALLOWED_ACCENT_OVERRIDE_KEYS.has(k) || !isSafeCssValue(v)) continue;
      if (k === 'glow') {
        out.colors.accentGlow = v.trim();
        out.colors.glow = v.trim();
      } else {
        out.colors[k] = v.trim();
      }
    }
  }

  if (isPlainObject(subResolved.chat)) {
    const baseChat = isPlainObject(out.chat) ? deepClone(out.chat) : {};
    for (const [k, v] of Object.entries(subResolved.chat)) {
      if (FORBIDDEN_PROTO_KEYS.has(k) || !ALLOWED_CHAT_KEYS.has(k) || !isSafeCssValue(v)) continue;
      baseChat[k] = v.trim();
    }
    out.chat = baseChat;
  }

  if (isPlainObject(subResolved.textPalette)) {
    const nextTp = {};
    for (const [k, v] of Object.entries(subResolved.textPalette)) {
      if (FORBIDDEN_PROTO_KEYS.has(k) || !ALLOWED_TEXT_PALETTE_KEYS.has(k) || !isSafeCssValue(v)) continue;
      nextTp[k] = v.trim();
    }
    if (Object.keys(nextTp).length > 0) {
      out.textPalette = nextTp;
      if (!isPlainObject(out.chat)) out.chat = {};
      if (nextTp.selectionBg && (!isPlainObject(subResolved.chat) || subResolved.chat.selectionBg === undefined)) {
        out.chat.selectionBg = nextTp.selectionBg;
      }
      if (nextTp.selectionText && (!isPlainObject(subResolved.chat) || subResolved.chat.selectionFg === undefined)) {
        out.chat.selectionFg = nextTp.selectionText;
      }
    }
  }

  if (isPlainObject(subResolved.gradientPalette)) {
    const nextGp = {};
    for (const [k, v] of Object.entries(subResolved.gradientPalette)) {
      if (FORBIDDEN_PROTO_KEYS.has(k) || !ALLOWED_GRADIENT_PALETTE_KEYS.has(k) || !isSafeCssValue(v)) continue;
      nextGp[k] = v.trim();
    }
    if (Object.keys(nextGp).length > 0) {
      out.gradientPalette = nextGp;
    }
  }

  if (isPlainObject(subResolved.backdropPalette)) {
    const nextBp = {};
    for (const [k, v] of Object.entries(subResolved.backdropPalette)) {
      if (FORBIDDEN_PROTO_KEYS.has(k) || !ALLOWED_BACKDROP_PALETTE_KEYS.has(k)) continue;
      if (k === 'spectrumStops' || k === 'horizonStops') {
        if (Array.isArray(v) && v.length === 4 && v.every((c) => Boolean(parseColorToRgb(c)))) {
          nextBp[k] = v.map((c) => String(c).trim());
        }
      } else if (isSafeCssValue(v)) {
        nextBp[k] = v.trim();
      }
    }
    if (Object.keys(nextBp).length > 0) {
      out.backdropPalette = nextBp;
    }
  }

  let appIconPath = motherResolved.appIconPath || null;
  let appIconPreview = motherResolved.appIconPreview || null;
  if (subResolved.appIconPath || subResolved.appIconPreview || subResolved.appIcon) {
    if (subResolved.appIconPath) appIconPath = subResolved.appIconPath;
    if (subResolved.appIconPreview) appIconPreview = subResolved.appIconPreview;
    if (subResolved.appIcon) out.appIcon = subResolved.appIcon;
    out.appIconPath = appIconPath;
    out.appIconPreview = appIconPreview;
  }

  out.activeSubthemeId = subResolved.id;
  out.activeSubthemeName = subResolved.name || subResolved.id;
  out.activeSubthemeNameEn = subResolved.nameEn || subResolved.name || subResolved.id;
  out.activeSubthemeBadge = subResolved.badge || '';
  out.activeSubthemeBadgeEn = subResolved.badgeEn || subResolved.badge || '';

  return { theme: out, appIconPath, appIconPreview };
}

function summarizeTheme(theme, source, opts = {}) {
  const mode = theme.mascot?.mode || 'pixel-rig';
  const mascotTier = mode === 'pixel-rig' ? 'L1' : mode === 'pixel-custom' ? 'L2' : mode === 'sprite-pack' ? 'L3' : 'OFF';
  const iconsDir = opts.iconsDir || null;
  const appIconPath = opts.appIconPath || theme.appIconPath || null;
  const appIconPreview = opts.appIconPreview ?? theme.appIconPreview ?? null;
  const exportedIconPath =
    iconsDir && appIconPath && path.extname(appIconPath).toLowerCase() === '.png'
      ? path.join(iconsDir, `${theme.id}.png`)
      : null;
  const subthemes = Array.isArray(theme.subthemes) ? deepClone(theme.subthemes) : [];
  return {
    id: theme.id,
    name: theme.name || theme.id,
    nameEn: theme.nameEn || theme.name || theme.id,
    description: theme.description || '',
    mode: 'dark',
    tier: normalizeTier(theme.tier),
    interactionFx: normalizeInteractionFx(theme.interactionFx),
    clickEffect: normalizeClickEffect(theme.clickEffect),
    composerFrame: normalizeComposerFrame(theme.composerFrame),
    source: source || theme.__source || 'builtin',
    mascotMode: mode,
    mascotTier,
    mascotLabel: summarizeMascotLabel(theme.mascot),
    appIconPreview,
    exportedIconPath,
    defaultSubtheme: theme.defaultSubtheme || (subthemes[0]?.id || null),
    activeSubthemeId: theme.activeSubthemeId || null,
    activeSubthemeName: theme.activeSubthemeName || null,
    activeSubthemeNameEn: theme.activeSubthemeNameEn || null,
    activeSubthemeBadge: theme.activeSubthemeBadge || null,
    activeSubthemeBadgeEn: theme.activeSubthemeBadgeEn || null,
    subthemes,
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
  const iconsDir = opts.iconsDir !== undefined ? opts.iconsDir : getIconsDir();
  const catalog = loadThemesCatalog({ rootDir, themesDir });
  const warnings = [...catalog.warnings];

  const baseObsidianRaw = catalog.byId.get('obsidian');
  if (!baseObsidianRaw) {
    throw new Error(`Built-in base theme "obsidian" missing in ${path.join(rootDir, 'src', 'themes')}`);
  }
  const baseObsidianForMerge = deepClone(baseObsidianRaw);
  delete baseObsidianForMerge.appIcon;
  delete baseObsidianForMerge.appIconThumb;
  delete baseObsidianForMerge.chat;
  const baseObsidian = resolveThemeAssets(baseObsidianForMerge, baseObsidianRaw.__baseDir);
  const baseObsidianFull = resolveThemeAssets(baseObsidianRaw, baseObsidianRaw.__baseDir);

  // Determine requested active theme ID early so explicit opts.subtheme applies only to it
  let requestedId = typeof config.theme === 'string' && config.theme.trim() ? config.theme.trim() : '';
  if (!requestedId || requestedId === 'obsidian') {
    if (config.palette === 'warm' || config.palette === 'claude') {
      requestedId = 'ember';
    } else {
      requestedId = 'obsidian';
    }
  }

  const themeSubthemesMap = isPlainObject(opts.themeSubthemes)
    ? opts.themeSubthemes
    : isPlainObject(config.themeSubthemes)
      ? config.themeSubthemes
      : {};

  // Resolve all themes in catalog (merged onto obsidian base + resolved local assets + active subtheme)
  const resolvedThemesMap = {};
  const motherThemesMap = {};
  const subthemesByMother = {};
  const catalogSummaries = [];
  const catalogEntries = [];

  for (const rawTheme of catalog.themes) {
    try {
      const rawSubthemes = Array.isArray(rawTheme.subthemes) ? rawTheme.subthemes : [];
      const rawMotherClone = deepClone(rawTheme);
      delete rawMotherClone.subthemes;
      const mergedItem = rawTheme.id === 'obsidian' ? rawMotherClone : deepMerge(baseObsidian, rawMotherClone);
      if (rawTheme.id !== 'obsidian') {
        if (rawTheme.appIcon === undefined) delete mergedItem.appIcon;
        if (rawTheme.appIconThumb === undefined) delete mergedItem.appIconThumb;
      }
      if (
        rawTheme.id !== 'obsidian' &&
        isPlainObject(rawTheme.mascot) &&
        rawTheme.mascot.mode &&
        rawTheme.mascot.mode !== baseObsidian.mascot?.mode
      ) {
        mergedItem.mascot = deepClone(rawTheme.mascot);
      }

      const withAssets = resolveThemeAssets(mergedItem, rawTheme.__baseDir);
      const motherClean = stripInternalMeta(withAssets);
      motherClean.tier = normalizeTier(motherClean.tier);
      motherClean.interactionFx = normalizeInteractionFx(motherClean.interactionFx);
      motherClean.clickEffect = normalizeClickEffect(motherClean.clickEffect);
      motherClean.composerFrame = normalizeComposerFrame(motherClean.composerFrame);
      motherClean.chat = deriveChatPalette(motherClean);
      motherClean.defaultSubtheme = rawTheme.defaultSubtheme || (rawSubthemes[0]?.id || null);

      const resolvedSubDeltas = [];
      const subSummaries = [];
      for (const rawSub of rawSubthemes) {
        try {
          const subWithAssets = resolveSubthemeAssets(rawSub, rawSub.__baseDir || rawTheme.__baseDir);
          const summary = summarizeSubtheme(subWithAssets, motherClean);
          subSummaries.push(summary);
          const cleanDelta = stripSubthemeInternalMeta(subWithAssets);
          cleanDelta.source = rawSub.__source || 'builtin';
          cleanDelta.swatches = summary.swatches;
          cleanDelta.overrides = summary.overrides;
          resolvedSubDeltas.push(cleanDelta);
        } catch (subErr) {
          warnings.push({
            file: rawSub.__filePath || `${rawTheme.id}:${rawSub.id}`,
            themeId: rawTheme.id,
            subthemeId: rawSub.id,
            error: `Skipped subtheme "${rawSub.id}" under "${rawTheme.id}" due to error: ${subErr.message}`,
          });
        }
      }

      if (resolvedSubDeltas.length > 0) {
        motherThemesMap[motherClean.id] = deepClone(motherClean);
        motherThemesMap[motherClean.id].subthemes = deepClone(subSummaries);
        if (withAssets.appIconPreview) {
          motherThemesMap[motherClean.id].appIconPreview = withAssets.appIconPreview;
        }
        subthemesByMother[motherClean.id] = resolvedSubDeltas;
      }

      const explicitSub =
        rawTheme.id === requestedId && typeof opts.subtheme === 'string' && opts.subtheme.trim()
          ? opts.subtheme.trim()
          : '';
      const mappedSub =
        typeof themeSubthemesMap[rawTheme.id] === 'string' && themeSubthemesMap[rawTheme.id].trim()
          ? themeSubthemesMap[rawTheme.id].trim()
          : '';
      const defaultSubId = motherClean.defaultSubtheme || resolvedSubDeltas[0]?.id || null;
      const desiredSubId = explicitSub || mappedSub || defaultSubId;

      let chosenSub = resolvedSubDeltas.find((s) => s.id === desiredSubId) || null;
      if (!chosenSub && desiredSubId && resolvedSubDeltas.length > 0) {
        warnings.push({
          themeId: rawTheme.id,
          subthemeId: desiredSubId,
          error: `Unknown subtheme "${desiredSubId}" under "${rawTheme.id}"; falling back to "${defaultSubId}"`,
        });
        chosenSub = resolvedSubDeltas.find((s) => s.id === defaultSubId) || resolvedSubDeltas[0];
      }

      const applied = applySubthemeToMother(
        {
          ...motherClean,
          appIconPath: withAssets.appIconPath || null,
          appIconPreview: withAssets.appIconPreview || null,
        },
        chosenSub,
        subSummaries
      );
      const clean = stripInternalMeta(applied.theme);
      clean.defaultSubtheme = motherClean.defaultSubtheme;
      clean.tier = normalizeTier(clean.tier);
      clean.interactionFx = normalizeInteractionFx(clean.interactionFx);
      clean.clickEffect = normalizeClickEffect(clean.clickEffect);
      clean.composerFrame = normalizeComposerFrame(clean.composerFrame);
      clean.chat = deriveChatPalette(clean);
      resolvedThemesMap[clean.id] = clean;

      const summary = summarizeTheme(clean, rawTheme.__source, {
        iconsDir,
        appIconPath: applied.appIconPath,
        appIconPreview: applied.appIconPreview,
      });
      catalogSummaries.push(summary);
      catalogEntries.push({
        id: clean.id,
        name: clean.name,
        source: rawTheme.__source,
        appIconPath: applied.appIconPath || null,
        appIconPreview: applied.appIconPreview || null,
        exportedIconPath: summary.exportedIconPath,
        activeSubthemeId: clean.activeSubthemeId || null,
      });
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
    resolvedThemesMap.obsidian = stripInternalMeta(baseObsidianFull);
    resolvedThemesMap.obsidian.tier = normalizeTier(resolvedThemesMap.obsidian.tier);
    resolvedThemesMap.obsidian.interactionFx = normalizeInteractionFx(resolvedThemesMap.obsidian.interactionFx);
    resolvedThemesMap.obsidian.clickEffect = normalizeClickEffect(resolvedThemesMap.obsidian.clickEffect);
    resolvedThemesMap.obsidian.composerFrame = normalizeComposerFrame(resolvedThemesMap.obsidian.composerFrame);
    resolvedThemesMap.obsidian.activeSubthemeId = null;
    resolvedThemesMap.obsidian.activeSubthemeName = null;
    resolvedThemesMap.obsidian.activeSubthemeNameEn = null;
    resolvedThemesMap.obsidian.activeSubthemeBadge = null;
    resolvedThemesMap.obsidian.activeSubthemeBadgeEn = null;
    resolvedThemesMap.obsidian.subthemes = [];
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
    if (
      config.themeOverrides.interactionFx !== undefined &&
      !VALID_INTERACTION_FX_SET.has(config.themeOverrides.interactionFx)
    ) {
      warnings.push({
        themeId: active.id,
        error: `Invalid themeOverrides.interactionFx "${String(config.themeOverrides.interactionFx)}" ignored; falling back to "${normalizeInteractionFx(selectedBase.interactionFx)}"`,
      });
      active.interactionFx = normalizeInteractionFx(selectedBase.interactionFx);
    } else {
      active.interactionFx = normalizeInteractionFx(active.interactionFx, selectedBase.interactionFx);
    }
    if (config.themeOverrides.tier !== undefined && !VALID_TIER_SET.has(config.themeOverrides.tier)) {
      warnings.push({
        themeId: active.id,
        error: `Invalid themeOverrides.tier "${String(config.themeOverrides.tier)}" ignored; falling back to "${normalizeTier(selectedBase.tier)}"`,
      });
      active.tier = normalizeTier(selectedBase.tier);
    } else {
      active.tier = normalizeTier(active.tier, selectedBase.tier);
    }
    if (
      config.themeOverrides.clickEffect !== undefined &&
      !VALID_CLICK_EFFECT_SET.has(config.themeOverrides.clickEffect)
    ) {
      warnings.push({
        themeId: active.id,
        error: `Invalid themeOverrides.clickEffect "${String(config.themeOverrides.clickEffect)}" ignored; falling back to "${normalizeClickEffect(selectedBase.clickEffect)}"`,
      });
      active.clickEffect = normalizeClickEffect(selectedBase.clickEffect);
    } else {
      active.clickEffect = normalizeClickEffect(active.clickEffect, selectedBase.clickEffect);
    }
    if (
      config.themeOverrides.composerFrame !== undefined &&
      !VALID_COMPOSER_FRAME_SET.has(config.themeOverrides.composerFrame)
    ) {
      warnings.push({
        themeId: active.id,
        error: `Invalid themeOverrides.composerFrame "${String(config.themeOverrides.composerFrame)}" ignored; falling back to "${normalizeComposerFrame(selectedBase.composerFrame)}"`,
      });
      active.composerFrame = normalizeComposerFrame(selectedBase.composerFrame);
    } else {
      active.composerFrame = normalizeComposerFrame(active.composerFrame, selectedBase.composerFrame);
    }
    // Re-validate/resolve any overridden assets if baseDir provided
    try {
      active = stripInternalMeta(resolveThemeAssets(active, opts.overrideBaseDir || themesDir));
    } catch (err) {
      warnings.push({ themeId: active.id, error: `themeOverrides asset error ignored: ${err.message}` });
      active = deepClone(selectedBase);
    }
  }

  active.tier = normalizeTier(active.tier, selectedBase.tier);
  active.interactionFx = normalizeInteractionFx(active.interactionFx, selectedBase.interactionFx);
  active.clickEffect = normalizeClickEffect(active.clickEffect, selectedBase.clickEffect);
  active.composerFrame = normalizeComposerFrame(active.composerFrame, selectedBase.composerFrame);
  active.chat = deriveChatPalette(active);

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
    .update(JSON.stringify(subthemesByMother))
    .update(JSON.stringify(catalogSummaries))
    .digest('hex')
    .slice(0, 16);

  return {
    theme: active,
    catalogSummaries,
    catalogEntries,
    resolvedThemesMap,
    motherThemesMap,
    subthemesByMother,
    themeHash,
    warnings,
  };
}

export function resolveTheme(themeId, options = {}) {
  const res = resolveActiveTheme(
    {
      theme: typeof themeId === 'string' && themeId.trim() ? themeId.trim() : 'obsidian',
      themeSubthemes: isPlainObject(options.themeSubthemes) ? options.themeSubthemes : {},
    },
    options
  );
  return res.theme;
}

export function listThemes(options = {}) {
  const res = resolveActiveTheme(
    {
      theme: options.activeThemeId || 'obsidian',
      themeSubthemes: isPlainObject(options.themeSubthemes) ? options.themeSubthemes : {},
    },
    options
  );
  return res.catalogSummaries;
}

export function deriveChatPalette(theme) {
  const t = isPlainObject(theme) ? theme : {};
  const c = isPlainObject(t.colors) ? t.colors : {};
  const raw = isPlainObject(t.chat) ? t.chat : {};

  const accent = isSafeCssValue(c.accent) ? c.accent.trim() : '#669DF6';
  const accent2 = isSafeCssValue(c.accent2) ? c.accent2.trim() : '#9B72CB';
  const tok0 = isSafeCssValue(c.tok0) ? c.tok0.trim() : accent;
  const tok1 = isSafeCssValue(c.tok1) ? c.tok1.trim() : accent2;
  const text = isSafeCssValue(c.text) ? c.text.trim() : '#F2F2F5';
  const textStrong = isSafeCssValue(c.textStrong) ? c.textStrong.trim() : '#F8FAFC';
  const textMuted = isSafeCssValue(c.textMuted) ? c.textMuted.trim() : '#8A8A98';
  const glass = isSafeCssValue(c.glass) ? c.glass.trim() : 'rgba(18, 19, 24, 0.78)';
  const panel = isSafeCssValue(c.panel) ? c.panel.trim() : 'rgba(20, 21, 26, 0.72)';
  const well = isSafeCssValue(c.well) ? c.well.trim() : 'rgba(7, 9, 14, 0.92)';
  const popover = isSafeCssValue(c.popover) ? c.popover.trim() : 'rgba(16, 18, 26, 0.94)';
  const bg3 = isSafeCssValue(c.bg3) ? c.bg3.trim() : '#141418';
  const bg4 = isSafeCssValue(c.bg4) ? c.bg4.trim() : '#1C1C22';
  const hairlineStrong = isSafeCssValue(c.hairlineStrong) ? c.hairlineStrong.trim() : 'rgba(218, 228, 255, 0.14)';

  const derived = {
    foreground: text,
    foregroundStrong: textStrong,
    foregroundFaint: textMuted,
    boldForeground: `color-mix(in srgb, ${tok0} 58%, ${textStrong} 42%)`,
    italicForeground: `color-mix(in srgb, ${text} 84%, ${accent} 16%)`,
    link: `color-mix(in srgb, ${accent} 78%, ${textStrong} 22%)`,
    linkHover: `color-mix(in srgb, ${accent} 52%, ${textStrong} 48%)`,
    heading: `color-mix(in srgb, ${accent} 34%, ${textStrong} 66%)`,
    headingAccent: `color-mix(in srgb, ${accent} 52%, transparent)`,
    userBg: `color-mix(in srgb, ${glass} 84%, ${accent} 16%)`,
    userBorder: `color-mix(in srgb, ${accent} 30%, ${hairlineStrong})`,
    userBorderHover: `color-mix(in srgb, ${accent} 54%, ${textStrong} 16%)`,
    userTopRim: `color-mix(in srgb, ${accent} 42%, rgba(255, 255, 255, 0.24))`,
    userGlow: `color-mix(in srgb, ${accent} 30%, transparent)`,
    userSpine: accent,
    cardBg: `color-mix(in srgb, ${panel} 90%, ${bg3} 10%)`,
    cardBgHover: `color-mix(in srgb, ${glass} 86%, ${accent} 14%)`,
    cardBorder: `color-mix(in srgb, ${accent} 24%, ${hairlineStrong})`,
    cardBorderHover: `color-mix(in srgb, ${accent} 46%, ${hairlineStrong})`,
    cardTopRim: `color-mix(in srgb, ${accent} 26%, rgba(255, 255, 255, 0.14))`,
    codeBg: well,
    codeBorder: `color-mix(in srgb, ${accent} 22%, ${hairlineStrong})`,
    codeHeaderBg: `color-mix(in srgb, ${bg4} 84%, ${accent} 16%)`,
    codeForeground: text,
    inlineCodeBg: `color-mix(in srgb, ${accent} 20%, ${well})`,
    inlineCodeBorder: `color-mix(in srgb, ${accent} 34%, ${hairlineStrong})`,
    inlineCodeForeground: `color-mix(in srgb, ${tok0} 52%, ${textStrong} 48%)`,
    blockquoteBg: `color-mix(in srgb, ${accent} 12%, transparent)`,
    blockquoteBorder: accent,
    marker: tok1,
    rail: `color-mix(in srgb, ${accent} 28%, ${hairlineStrong})`,
    railActive: accent,
    tableHeaderBg: `color-mix(in srgb, ${bg4} 78%, ${accent} 22%)`,
    tableBorder: `color-mix(in srgb, ${accent} 22%, ${hairlineStrong})`,
    selectionBg: `color-mix(in srgb, ${accent} 34%, transparent)`,
    selectionFg: textStrong,
    sheet: popover,
    focusRing: isSafeCssValue(c.accentGlow) ? c.accentGlow.trim() : `color-mix(in srgb, ${accent} 48%, transparent)`,
    textShadow: '0 1px 2px rgba(0, 0, 0, 0.72)',
  };

  const out = {};
  for (const [k, fallbackVal] of Object.entries(derived)) {
    const candidate = raw[k];
    out[k] = typeof candidate === 'string' && isSafeCssValue(candidate) ? candidate.trim() : fallbackVal;
  }
  return out;
}

export function buildThemeCssVars(theme) {
  if (!isPlainObject(theme)) return '';
  const c = isPlainObject(theme.colors) ? theme.colors : {};
  const chat = deriveChatPalette(theme);
  const vialStops = Array.isArray(theme.vial?.stops) ? theme.vial.stops : [];
  const effortStops = Array.isArray(theme.effort?.barStops) ? theme.effort.barStops : [];
  const bpSub = isPlainObject(theme.backdropPalette) ? theme.backdropPalette : null;
  const effBackdropRadial = bpSub && isSafeCssValue(bpSub.backdropRadial) ? bpSub.backdropRadial.trim() : c.backdropRadial;
  const effRippleInk = bpSub && isSafeCssValue(bpSub.rippleInk) ? bpSub.rippleInk.trim() : c.rippleInk;
  const effRippleWave = bpSub && isSafeCssValue(bpSub.rippleWave) ? bpSub.rippleWave.trim() : c.rippleWave;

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
    ['--op-rim', c.rim],
    ['--op-glow', c.glow || c.accentGlow],
    ['--op-backdrop-radial', effBackdropRadial],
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
    ['--ag-cs-ripple-ink', effRippleInk],
    ['--ag-cs-ripple-wave', effRippleWave],
    ['--orca-chat-fg', chat.foreground],
    ['--orca-chat-fg-strong', chat.foregroundStrong],
    ['--orca-chat-fg-faint', chat.foregroundFaint],
    ['--orca-chat-bold-color', chat.boldForeground],
    ['--orca-chat-italic', chat.italicForeground],
    ['--orca-chat-link-color', chat.link],
    ['--orca-chat-link-hover', chat.linkHover],
    ['--orca-chat-heading-color', chat.heading],
    ['--orca-chat-heading-accent', chat.headingAccent],
    ['--orca-chat-user-bg', chat.userBg],
    ['--orca-chat-user-border', chat.userBorder],
    ['--orca-chat-user-border-hover', chat.userBorderHover],
    ['--orca-chat-user-rim', chat.userTopRim],
    ['--orca-chat-user-glow', chat.userGlow],
    ['--orca-chat-user-spine', chat.userSpine],
    ['--orca-chat-card-bg', chat.cardBg],
    ['--orca-chat-card-bg-hover', chat.cardBgHover],
    ['--orca-chat-card-border', chat.cardBorder],
    ['--orca-chat-card-border-hover', chat.cardBorderHover],
    ['--orca-chat-card-rim', chat.cardTopRim],
    ['--orca-chat-code-bg', chat.codeBg],
    ['--orca-chat-code-border', chat.codeBorder],
    ['--orca-chat-code-header-bg', chat.codeHeaderBg],
    ['--orca-chat-code-fg', chat.codeForeground],
    ['--orca-chat-inline-code-bg', chat.inlineCodeBg],
    ['--orca-chat-inline-code-border', chat.inlineCodeBorder],
    ['--orca-chat-inline-code-fg', chat.inlineCodeForeground],
    ['--orca-chat-blockquote-bg', chat.blockquoteBg],
    ['--orca-chat-blockquote-border', chat.blockquoteBorder],
    ['--orca-chat-marker', chat.marker],
    ['--orca-chat-rail', chat.rail],
    ['--orca-chat-rail-active', chat.railActive],
    ['--orca-chat-table-header-bg', chat.tableHeaderBg],
    ['--orca-chat-table-border', chat.tableBorder],
    ['--orca-chat-selection-bg', chat.selectionBg],
    ['--orca-chat-selection-fg', chat.selectionFg],
    ['--orca-chat-text-shadow', chat.textShadow],
  ];

  const orcaOverrideEntries = [
    ['--background', c.bg1],
    ['--app-canvas', c.bg1],
    ['--shell-frame', c.bg0],
    ['--sidebar', c.sidebar],
    ['--worktree-sidebar', c.sidebar],
    ['--color-worktree-sidebar', c.sidebar],
    ['--activity-bar-surface', c.sidebar],
    ['--card', c.panel],
    ['--popover', c.popover],
    ['--dialog-surface', c.popover],
    ['--floating-surface', c.popover],
    ['--secondary', c.bg4],
    ['--muted', c.bg3],
    ['--border', c.hairline],
    ['--floating-border', c.hairlineStrong],
    ['--sidebar-border', c.hairline],
    ['--worktree-sidebar-border', c.hairline],
    ['--foreground', c.text],
    ['--card-foreground', c.text],
    ['--popover-foreground', c.text],
    ['--muted-foreground', c.textMuted],
    ['--primary', c.accent],
    ['--ring', c.accentGlow],
    ['--chat-canvas', 'transparent'],
    ['--chat-pane', 'transparent'],
    ['--chat-composer-surface', c.glass],
    ['--chat-composer-border', c.hairlineStrong],
    ['--chat-user-surface', chat.userBg],
    ['--chat-user-border', chat.userBorder],
    ['--chat-foreground', chat.foreground],
    ['--chat-foreground-strong', chat.foregroundStrong],
    ['--chat-foreground-faint', chat.foregroundFaint],
    ['--chat-muted', chat.foregroundFaint],
    ['--chat-bold-foreground', chat.boldForeground],
    ['--chat-strong', chat.boldForeground],
    ['--chat-italic', chat.italicForeground],
    ['--chat-heading', chat.heading],
    ['--chat-link', chat.link],
    ['--chat-code-surface', chat.codeBg],
    ['--chat-code-bg', chat.inlineCodeBg],
    ['--chat-code-border', chat.codeBorder],
    ['--chat-code-foreground', chat.codeForeground],
    ['--chat-code-text', chat.inlineCodeForeground],
    ['--chat-inline-code-surface', chat.inlineCodeBg],
    ['--chat-inline-code-border-color', chat.inlineCodeBorder],
    ['--chat-inline-code-foreground', chat.inlineCodeForeground],
    ['--chat-quote-bg', chat.blockquoteBg],
    ['--chat-quote-border', chat.blockquoteBorder],
    ['--chat-selection-surface', chat.selectionBg],
    ['--chat-selection-foreground', chat.selectionFg],
    ['--chat-sheet', chat.sheet],
    ['--chat-focus-ring', chat.focusRing],
  ];

  if (isPlainObject(theme.buttonPalette)) {
    const bp = theme.buttonPalette;
    const asGrad = (val) => {
      const s = String(val || '').trim();
      return /gradient\s*\(/i.test(s) ? s : `linear-gradient(180deg, ${s}, ${s})`;
    };
    const asShadow = (glowVal, fallbackSpread) => {
      const s = String(glowVal || '').trim();
      return /^-?\d/.test(s) ? s : `${fallbackSpread} ${s}`;
    };
    const subBtnEntries = [
      ['--orca-sub-btn-bg', bp.bg],
      ['--orca-sub-btn-hover-bg', bp.hoverBg],
      ['--orca-sub-btn-hover-bg-grad', bp.hoverBg ? asGrad(bp.hoverBg) : undefined],
      ['--orca-sub-btn-active-bg', bp.activeBg],
      ['--orca-sub-btn-active-bg-grad', bp.activeBg ? asGrad(bp.activeBg) : undefined],
      ['--orca-sub-btn-border', bp.border],
      ['--orca-sub-btn-hover-border', bp.hoverBorder],
      ['--orca-sub-btn-active-border', bp.activeBorder],
      ['--orca-sub-btn-glow', bp.glow],
      [
        '--orca-sub-btn-hover-shadow',
        bp.glow
          ? `inset 0 0 0 1px ${bp.hoverBorder || bp.border || bp.glow}, ${asShadow(bp.glow, '0 0 18px -4px')}`
          : undefined,
      ],
      [
        '--orca-sub-btn-active-shadow',
        bp.glow
          ? `inset 0 0 0 1px ${bp.activeBorder || bp.hoverBorder || bp.glow}, ${asShadow(bp.glow, '0 0 20px -3px')}`
          : undefined,
      ],
      ['--orca-sub-btn-sheen', bp.sheen],
      ['--orca-sub-btn-text', bp.text],
      ['--orca-sub-btn-accent', bp.accent],
      ['--orca-sub-btn-primary-bg', bp.primaryBg],
      ['--orca-sub-btn-primary-fg', bp.primaryFg],
      ['--orca-sub-btn-primary-border', bp.primaryBorder],
      ['--orca-sub-btn-primary-shadow', bp.primaryShadow],
    ];
    for (const [prop, val] of subBtnEntries) {
      if (val !== undefined && val !== null && isSafeCssValue(String(val))) {
        entries.push([prop, String(val).trim()]);
      }
    }
  }

  if (isPlainObject(theme.textPalette)) {
    const tp = theme.textPalette;
    const subTextEntries = [
      ['--orca-sub-text-accent', tp.accent],
      ['--orca-sub-text-accent-bright', tp.accentBright],
      ['--orca-sub-caret', tp.caret],
      ['--orca-sub-selection-bg', tp.selectionBg],
      ['--orca-sub-selection-text', tp.selectionText],
      ['--orca-sub-placeholder', tp.placeholder],
      ['--orca-sub-active-tab-text', tp.activeTabText],
      ['--orca-sub-active-nav-text', tp.activeNavText],
      ['--orca-sub-badge-text', tp.badgeText],
    ];
    for (const [prop, val] of subTextEntries) {
      if (val !== undefined && val !== null && isSafeCssValue(String(val))) {
        entries.push([prop, String(val).trim()]);
      }
    }
  }

  if (isPlainObject(theme.gradientPalette)) {
    const gp = theme.gradientPalette;
    const subGradEntries = [
      ['--orca-sub-gradient-global', gp.globalGradient],
      ['--orca-sub-gradient-text', gp.textGradient],
      ['--orca-sub-gradient-border', gp.borderGradient],
      ['--orca-sub-gradient-subtle-border', gp.subtleBorderGradient],
      ['--orca-sub-gradient-quota', gp.quotaGradient],
      ['--orca-sub-gradient-effort', gp.effortGradient],
      ['--orca-sub-quadrant-tl', gp.quadrantTL],
      ['--orca-sub-quadrant-bl', gp.quadrantBL],
      ['--orca-sub-quadrant-tr', gp.quadrantTR],
      ['--orca-sub-quadrant-br', gp.quadrantBR],
      ['--orca-sub-gradient-hover-wash', gp.hoverWash],
      ['--orca-sub-gradient-beam', gp.beamBg],
    ];
    for (const [prop, val] of subGradEntries) {
      if (val !== undefined && val !== null && isSafeCssValue(String(val))) {
        entries.push([prop, String(val).trim()]);
      }
    }
  }

  const lines = [];
  for (const [prop, val] of entries) {
    if (val !== undefined && val !== null && isSafeCssValue(String(val))) {
      lines.push(`  ${prop}: ${String(val).trim()};`);
    }
  }
  for (const [prop, val] of orcaOverrideEntries) {
    if (val !== undefined && val !== null && isSafeCssValue(String(val))) {
      lines.push(`  ${prop}: ${String(val).trim()} !important;`);
    }
  }

  return `/* Orca Prism Active Theme Variables: ${theme.id || 'obsidian'} */\nhtml[data-orca-prism="on"] {\n${lines.join('\n')}\n}\n`;
}
