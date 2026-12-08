import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mergeConfig } from './config.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, '..');

export const VENDOR_MODULES = Object.freeze([
  'vendor/obsidian-prism/runtime/reduced-motion-guard.js',
  'vendor/obsidian-prism/runtime/dom-bus.js',
  'vendor/obsidian-prism/runtime/ripple-worker.js',
  'vendor/obsidian-prism/ripple-core.js',
  'vendor/obsidian-prism/conv-aura.js',
  'vendor/obsidian-prism/prism-rim-canvas.js',
  'vendor/obsidian-prism/smooth-caret.js',
  'vendor/obsidian-prism/motion-engine.js',
  'vendor/obsidian-prism/dual-mascot-rig.js',
]);

export function readSourceFiles(rootDir = REPO_ROOT) {
  const vendorSources = VENDOR_MODULES.map((relPath) => ({
    relPath,
    code: fs.readFileSync(path.join(rootDir, relPath), 'utf8'),
  }));
  const css = fs.readFileSync(path.join(rootDir, 'src', 'orca-prism.css'), 'utf8');
  const runtime = fs.readFileSync(path.join(rootDir, 'src', 'orca-prism-runtime.js'), 'utf8');
  return { vendorSources, css, runtime };
}

export function buildInjectBundle(userConfig = {}, opts = {}) {
  const rootDir = opts.rootDir || REPO_ROOT;
  const config = mergeConfig(userConfig);
  const { vendorSources, css, runtime } = readSourceFiles(rootDir);

  const hash = crypto
    .createHash('sha256')
    .update(JSON.stringify(config))
    .update(css)
    .update(runtime)
    .update(vendorSources.map((v) => v.code).join('\n'))
    .digest('hex')
    .slice(0, 16);

  const parts = [
    '/* Orca Prism Suite — Self-Contained CDP Optical Bundle */',
    `/* Build Hash: ${hash} */`,
    '(function (globalRoot) {',
    '  "use strict";',
    '  if (typeof window === "undefined" || typeof document === "undefined") return { skipped: "no-dom" };',
    `  const __ORCA_PRISM_BUILD_HASH__ = ${JSON.stringify(hash)};`,
    `  const __ORCA_PRISM_CONFIG__ = ${JSON.stringify(config)};`,
    `  const __ORCA_PRISM_CSS__ = ${JSON.stringify(css)};`,
    '  function __orcaPrismRun() {',
    '    if (window.__orcaPrism && window.__orcaPrism.__buildHash === __ORCA_PRISM_BUILD_HASH__ && document.documentElement?.getAttribute("data-orca-prism") === "on") {',
    '      window.__orcaPrism.refresh?.();',
    '      return { status: "already-active", buildHash: __ORCA_PRISM_BUILD_HASH__, state: window.__orcaPrism.state };',
    '    }',
    '    // Ensure CommonJS module/exports from host Electron preloads do not hijack UMD vendor globals',
    '    (function (module, exports, define) {',
  ];

  for (const mod of vendorSources) {
    parts.push(`      /* --- ${mod.relPath} --- */`);
    parts.push(mod.code);
  }

  parts.push('      /* --- src/orca-prism-runtime.js --- */');
  parts.push(runtime);
  parts.push('    })(undefined, undefined, undefined);');
  parts.push('    if (typeof window.__orcaPrismMount !== "function") {');
  parts.push('      throw new Error("Orca Prism mount function missing after bundle evaluation");');
  parts.push('    }');
  parts.push('    const api = window.__orcaPrismMount(__ORCA_PRISM_CONFIG__, __ORCA_PRISM_CSS__);');
  parts.push('    if (api) api.__buildHash = __ORCA_PRISM_BUILD_HASH__;')
  parts.push('    return { status: "injected", buildHash: __ORCA_PRISM_BUILD_HASH__, state: api?.state || null };');
  parts.push('  }');
  parts.push('  if (document.readyState === "loading") {');
  parts.push('    document.addEventListener("DOMContentLoaded", () => { try { __orcaPrismRun(); } catch {} }, { once: true });');
  parts.push('    return { status: "deferred", buildHash: __ORCA_PRISM_BUILD_HASH__ };');
  parts.push('  }');
  parts.push('  return __orcaPrismRun();');
  parts.push('})(typeof globalThis !== "undefined" ? globalThis : window);');

  return {
    hash,
    config,
    script: parts.join('\n'),
  };
}

export function buildRemoveScript() {
  return `(function () {
  "use strict";
  if (typeof window === "undefined" || typeof document === "undefined") return { removed: false, reason: "no-dom" };
  let hadInstance = false;
  if (window.__orcaPrism && typeof window.__orcaPrism.destroy === "function") {
    hadInstance = true;
    window.__orcaPrism.destroy();
  }
  const style = document.getElementById("orca-prism-style");
  if (style) style.remove();
  const backdrop = document.getElementById("orca-prism-backdrop");
  if (backdrop) backdrop.remove();
  document.querySelectorAll('[data-orca-prism-owned="1"]').forEach((n) => n.remove());
  document.documentElement?.removeAttribute("data-orca-prism");
  return { removed: true, hadInstance };
})();`;
}

export function buildStatusScript() {
  return `(function () {
  "use strict";
  if (typeof window === "undefined" || typeof document === "undefined") return { active: false };
  const api = window.__orcaPrism || null;
  const active = Boolean(api && document.documentElement?.getAttribute("data-orca-prism") === "on");
  return {
    active,
    version: api?.version || null,
    buildHash: api?.__buildHash || null,
    config: api?.config || null,
    state: api?.state || null,
  };
})();`;
}
