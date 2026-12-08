/*
 * Orca Prism Suite — Unified 3-Tier Mascot Adapter
 * Supports:
 *   L1: pixel-rig   (vendored dual-mascot-rig.js with per-instance paletteOverrides & habitat)
 *   L2: pixel-custom (JSON pixel-grid species rendered on high-DPI <canvas>)
 *   L3: sprite-pack (external PNG/SVG/WebP/GIF frame arrays or horizontal sprite sheets)
 * Licensed under GPL-3.0-only (see LICENSE and NOTICE).
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.__orcaPrismMascotAdapter = api;
    if (typeof window !== 'undefined' && window && window !== root) {
      window.__orcaPrismMascotAdapter = api;
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function (G) {
  'use strict';

  const isFn = (v) => typeof v === 'function';
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const nowMs = () => (typeof performance !== 'undefined' && isFn(performance.now) ? performance.now() : Date.now());
  const safe = (fn) => {
    try {
      return fn();
    } catch {
      return undefined;
    }
  };

  const VALID_STATES = ['idle', 'blink', 'walk', 'typing', 'working', 'sleep', 'poke'];
  const CANVAS_W = 96;
  const CANVAS_H = 84;
  const SLEEP_IDLE_MS = 45000;

  function normalizePixelFrameList(rawList) {
    if (!Array.isArray(rawList) || rawList.length === 0) return [];
    // Single frame passed as string[]
    if (typeof rawList[0] === 'string') {
      const rows = rawList.filter((r) => typeof r === 'string');
      return rows.length ? [rows] : [];
    }
    const frames = [];
    for (const item of rawList) {
      if (Array.isArray(item)) {
        const rows = item.filter((r) => typeof r === 'string');
        if (rows.length) frames.push(rows);
      } else if (item && typeof item === 'object' && Array.isArray(item.rows)) {
        const rows = item.rows.filter((r) => typeof r === 'string');
        if (rows.length) frames.push(rows);
      }
    }
    return frames;
  }

  function validateCustomSpecies(species) {
    const errors = [];
    if (!species || typeof species !== 'object' || Array.isArray(species)) {
      return { ok: false, errors: ['species must be an object'] };
    }
    if (!species.palette || typeof species.palette !== 'object' || Array.isArray(species.palette)) {
      errors.push('species.palette must be an object');
    }
    const frames = species.frames && typeof species.frames === 'object' ? species.frames : null;
    if (!frames) {
      errors.push('species.frames must be an object');
    } else {
      const idle = normalizePixelFrameList(frames.idle);
      if (idle.length === 0) {
        errors.push('species.frames.idle must contain at least one frame');
      }
    }
    return { ok: errors.length === 0, errors };
  }

  function normalizeSpriteState(raw, defaults = {}) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const fps = clamp(Number(raw.fps || defaults.fps || 4) || 4, 0.5, 30);
    const pixelated = raw.pixelated !== undefined ? Boolean(raw.pixelated) : Boolean(defaults.pixelated);
    if (Array.isArray(raw.frames) && raw.frames.length > 0) {
      const frames = raw.frames.filter((f) => typeof f === 'string' && f.trim().length > 0);
      if (!frames.length) return null;
      const width = clamp(Number(raw.width || defaults.width || 56) || 56, 16, 128);
      const height = clamp(Number(raw.height || defaults.height || 44) || 44, 16, 96);
      return {
        kind: 'frames',
        frames,
        fps,
        width,
        height,
        pixelated,
      };
    }
    if (typeof raw.sheet === 'string' && raw.sheet.trim().length > 0) {
      const frameCount = Math.max(1, Math.floor(Number(raw.frameCount || 1)));
      const frameWidth = clamp(Number(raw.frameWidth || raw.width || defaults.width || 48) || 48, 8, 512);
      const frameHeight = clamp(Number(raw.frameHeight || raw.height || defaults.height || 48) || 48, 8, 512);
      const displayWidth = clamp(Number(raw.displayWidth || raw.width || defaults.width || frameWidth) || frameWidth, 16, 128);
      const displayHeight = clamp(Number(raw.displayHeight || raw.height || defaults.height || frameHeight) || frameHeight, 16, 96);
      return {
        kind: 'sheet',
        sheet: raw.sheet.trim(),
        frameCount,
        frameWidth,
        frameHeight,
        displayWidth,
        displayHeight,
        fps,
        pixelated,
      };
    }
    return null;
  }

  function validateSpritePack(pack) {
    const errors = [];
    if (!pack || typeof pack !== 'object' || Array.isArray(pack)) {
      return { ok: false, errors: ['sprite-pack config must be an object'] };
    }
    if (!pack.states || typeof pack.states !== 'object' || Array.isArray(pack.states)) {
      return { ok: false, errors: ['sprite-pack.states must be an object'] };
    }
    const idle = normalizeSpriteState(pack.states.idle, pack);
    if (!idle) {
      errors.push('sprite-pack.states.idle must define non-empty frames[] or sheet');
    }
    return { ok: errors.length === 0, errors };
  }

  function resolveStageWidth(hostEl) {
    const rect = safe(() => hostEl?.getBoundingClientRect?.());
    if (rect && Number.isFinite(rect.width) && rect.width >= 120) return rect.width;
    const cw = Number(hostEl?.clientWidth || hostEl?.parentElement?.clientWidth || 0);
    if (Number.isFinite(cw) && cw >= 120) return cw;
    return 460;
  }

  function spawnSpark(doc, actorEl, symbol, pendingTimers) {
    if (!doc || !actorEl) return;
    const spark = doc.createElement('span');
    spark.className = 'orca-custom-mascot-spark';
    spark.setAttribute('aria-hidden', 'true');
    spark.setAttribute('data-orca-prism-owned', '1');
    spark.textContent = symbol || '✦';
    actorEl.appendChild(spark);
    const tid = setTimeout(() => {
      pendingTimers.delete(tid);
      safe(() => spark.remove?.());
    }, 700);
    pendingTimers.add(tid);
  }

  function readReducedMotion(win, explicit) {
    if (explicit !== undefined && explicit !== null) return Boolean(explicit);
    try {
      return Boolean(win?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
    } catch {
      return false;
    }
  }

  /* ==========================================================================
   * Tier L1: pixel-rig (wraps vendored dual-mascot-rig.js)
   * ========================================================================== */
  function mountPixelRig(hostEl, cfg, options) {
    const dualRig = options.dualRig || G?.__agDualMascotRig || null;
    if (!dualRig || !isFn(dualRig.mountDualMascotStage)) return null;

    const spec = cfg.spec || options.mascot || 'crab';
    if (spec === 'off') return null;

    const rig = dualRig.mountDualMascotStage(hostEl, {
      mascot: spec,
      camp: options.camp || 'gemini',
      streaming: Boolean(options.streaming),
      reducedMotion: Boolean(options.reducedMotion),
      paletteOverrides: cfg.paletteOverrides || options.paletteOverrides || null,
      habitat: cfg.habitat || options.habitat || 'auto',
    });
    if (!rig) return null;

    let disposed = false;
    return {
      mode: 'pixel-rig',
      rig,
      setState(next = {}) {
        if (disposed) return;
        const mapped = { ...next };
        if (mapped.spec !== undefined && mapped.mascot === undefined) {
          mapped.mascot = mapped.spec;
        }
        rig.setState?.(mapped);
      },
      onUserType(text = '') {
        if (disposed) return;
        rig.onUserType?.(text);
      },
      setRimLight(info = null) {
        if (disposed) return;
        rig.setRimLight?.(info);
      },
      poke(id) {
        if (disposed) return;
        rig.poke?.(id);
      },
      getDebugState() {
        const snap = safe(() => rig.getDebugState?.()) || {};
        return {
          mode: 'pixel-rig',
          ...snap,
        };
      },
      destroy() {
        this.dispose();
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        safe(() => rig.dispose?.());
      },
    };
  }

  /* ==========================================================================
   * Tier L2: pixel-custom (JSON pixel species rendered on high-DPI <canvas>)
   * ========================================================================== */
  function mountPixelCustom(hostEl, cfg, options) {
    const doc = options.doc || hostEl?.ownerDocument || (typeof document !== 'undefined' ? document : null);
    const win = options.win || doc?.defaultView || (typeof window !== 'undefined' ? window : null);
    if (!doc || !hostEl) return null;

    const rawList = Array.isArray(cfg.species) ? cfg.species.slice(0, 2) : [];
    const validSpecies = [];
    for (let i = 0; i < rawList.length; i++) {
      const sp = rawList[i];
      if (!validateCustomSpecies(sp).ok) continue;
      const normFrames = {};
      for (const st of VALID_STATES) {
        const list = normalizePixelFrameList(sp.frames?.[st]);
        if (list.length) normFrames[st] = list;
      }
      validSpecies.push({
        id: String(sp.id || `custom-${i + 1}`),
        name: String(sp.name || sp.id || `Mascot ${i + 1}`),
        px: clamp(Number(sp.px || 3) || 3, 1, 8),
        fps: clamp(Number(sp.fps || 4) || 4, 1, 20),
        palette: { ...sp.palette },
        frames: normFrames,
      });
    }
    if (!validSpecies.length) return null;

    hostEl.classList?.add?.('orca-prism-custom-mascot-stage');

    const dpr = clamp(Number(win?.devicePixelRatio || 1) || 1, 1, 2);
    let streaming = Boolean(options.streaming);
    let reducedMotion = readReducedMotion(win, options.reducedMotion);
    let camp = String(options.camp || 'gemini');
    let rimLight = { active: false, strength: 0, localX: -9999, toneKey: 'default', dark: true };
    let lastActivityAt = nowMs();
    let disposed = false;
    let tickCount = 0;
    const pendingTimers = new Set();
    const cleanups = [];

    const stageW = resolveStageWidth(hostEl);
    const PAIR_SPACING = 88;
    const actors = validSpecies.map((sp, idx) => {
      const actorEl = doc.createElement('div');
      actorEl.className = 'orca-custom-mascot-actor';
      actorEl.setAttribute('data-orca-prism-owned', '1');
      actorEl.setAttribute('data-mascot-id', sp.id);
      actorEl.setAttribute('data-mascot-mode', 'pixel-custom');
      actorEl.setAttribute('data-mascot-state', 'idle');
      actorEl.setAttribute('role', 'button');
      actorEl.setAttribute('tabindex', '-1');
      actorEl.setAttribute('aria-label', sp.name);

      const canvas = doc.createElement('canvas');
      canvas.className = 'orca-custom-mascot-canvas';
      canvas.width = Math.round(CANVAS_W * dpr);
      canvas.height = Math.round(CANVAS_H * dpr);
      actorEl.appendChild(canvas);
      hostEl.appendChild(actorEl);

      // Side-by-side placement near the right rim with generous non-overlapping gap
      const baseX = Math.max(12, Math.round(stageW - 118 - idx * PAIR_SPACING));
      const actor = {
        id: sp.id,
        name: sp.name,
        spec: sp,
        el: actorEl,
        canvas,
        ctx: isFn(canvas.getContext) ? canvas.getContext('2d') : null,
        x: baseX,
        dir: idx % 2 === 0 ? 1 : -1,
        walkingUntil: 0,
        nextWalkAt: nowMs() + 4500 + idx * 2400,
        typingUntil: 0,
        pokeUntil: 0,
        blinkUntil: 0,
        nextBlinkAt: nowMs() + 2600 + idx * 1400,
        nodUntil: 0,
        pokeCount: 0,
        state: 'idle',
        frameIdx: 0,
        lastRenderKey: '',
      };

      const onClick = (ev) => {
        safe(() => ev?.stopPropagation?.());
        triggerPoke(actor);
      };
      actorEl.addEventListener?.('click', onClick);
      cleanups.push(() => actorEl.removeEventListener?.('click', onClick));
      return actor;
    });

    function resolveActorState(actor, now) {
      if (now < actor.pokeUntil) return 'poke';
      if (streaming) return 'working';
      if (now < actor.typingUntil) return 'typing';
      if (now - lastActivityAt >= SLEEP_IDLE_MS) return 'sleep';
      if (!reducedMotion && now < actor.walkingUntil) return 'walk';
      if (!reducedMotion && now < actor.blinkUntil) return 'blink';
      return 'idle';
    }

    function drawActor(actor, now) {
      const sp = actor.spec;
      const st = resolveActorState(actor, now);
      actor.state = st;
      actor.el.setAttribute?.('data-mascot-state', st);
      actor.el.setAttribute?.('data-streaming', streaming ? '1' : '0');

      const frames = sp.frames[st] || sp.frames.idle;
      const stepDiv = Math.max(1, Math.round(8 / sp.fps));
      const fIdx = reducedMotion ? 0 : Math.floor(tickCount / stepDiv) % frames.length;
      actor.frameIdx = fIdx;
      const rows = frames[fIdx] || frames[0];

      const hopY = now < actor.pokeUntil
        ? -Math.round(Math.sin(((actor.pokeUntil - now) / 700) * Math.PI) * 11)
        : now < actor.nodUntil
        ? 2
        : !reducedMotion && (st === 'idle' || st === 'working')
        ? (Math.floor(tickCount / 4) % 2 === 0 ? 0 : -1)
        : 0;

      if (actor.el.style) {
        actor.el.style.transform = `translate3d(${Math.round(actor.x)}px, ${hopY}px, 0)`;
      }

      const flip = actor.dir < 0;
      const rimQ = rimLight.active && rimLight.strength > 0.02 ? Math.round(rimLight.strength * 5) : 0;
      const rKey = `${st}|${fIdx}|${flip ? 1 : 0}|${rimQ}|${streaming ? 1 : 0}|${actor.canvas.width}`;
      if (actor.lastRenderKey === rKey) return;
      actor.lastRenderKey = rKey;

      const ctx = actor.ctx;
      if (!ctx) return;

      safe(() => {
        ctx.save?.();
        ctx.setTransform?.(1, 0, 0, 1, 0, 0);
        ctx.clearRect?.(0, 0, actor.canvas.width, actor.canvas.height);
        ctx.scale?.(dpr, dpr);

        const px = sp.px;
        const gridH = rows.length;
        const gridW = rows.reduce((m, r) => Math.max(m, r.length), 0);
        const spriteW = gridW * px;
        const spriteH = gridH * px;
        const ox = Math.floor((CANVAS_W - spriteW) / 2);
        const oy = Math.max(2, CANVAS_H - spriteH - 6);

        if (flip) {
          ctx.translate?.(CANVAS_W, 0);
          ctx.scale?.(-1, 1);
        }

        for (let ry = 0; ry < gridH; ry++) {
          const row = rows[ry];
          for (let rx = 0; rx < row.length; rx++) {
            const ch = row[rx];
            if (ch === '.' || ch === ' ') continue;
            const col = sp.palette[ch];
            if (!col) continue;
            let run = 1;
            while (rx + run < row.length && row[rx + run] === ch) run += 1;
            ctx.fillStyle = col;
            ctx.fillRect?.(ox + rx * px, oy + ry * px, run * px, px);
            rx += run - 1;
          }
        }

        // Subtle rim-light or streaming glow overlay clipped to painted sprite pixels
        if ((rimQ > 0 || streaming) && isFn(ctx.createRadialGradient)) {
          ctx.globalCompositeOperation = 'source-atop';
          const strength = Math.max(rimQ / 5, streaming ? 0.45 : 0);
          const g = ctx.createRadialGradient(
            CANVAS_W / 2,
            oy + spriteH,
            2,
            CANVAS_W / 2,
            oy + spriteH * 0.5,
            Math.max(spriteW, spriteH) * 0.85
          );
          const glowRgb = sp.palette.P || sp.palette.g || sp.palette.p || '#f472b6';
          g.addColorStop(0, glowRgb);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.globalAlpha = clamp(strength * 0.32, 0.08, 0.36);
          ctx.fillStyle = g;
          ctx.fillRect?.(0, 0, CANVAS_W, CANVAS_H);
          ctx.globalAlpha = 1;
        }

        ctx.restore?.();
      });
    }

    function step() {
      if (disposed || doc.hidden) return;
      const now = nowMs();
      tickCount += 1;

      const sw = resolveStageWidth(hostEl);
      const minX = Math.max(12, Math.round(sw - (actors.length > 1 ? 300 : 240)));
      const maxX = Math.max(minX + 16, Math.round(sw - 106));

      for (const a of actors) {
        if (!reducedMotion && !streaming && now >= a.pokeUntil && now - lastActivityAt < SLEEP_IDLE_MS) {
          if (now >= a.nextBlinkAt) {
            a.blinkUntil = now + 220;
            a.nextBlinkAt = now + 2800 + Math.random() * 3200;
          }
          if (now >= a.nextWalkAt && now >= a.typingUntil) {
            a.walkingUntil = now + 1800 + Math.random() * 1400;
            a.nextWalkAt = a.walkingUntil + 5200 + Math.random() * 4800;
            if (a.x <= minX + 10) a.dir = 1;
            else if (a.x >= maxX - 10) a.dir = -1;
            else if (Math.random() < 0.45) a.dir = -a.dir;
          }
          if (now < a.walkingUntil) {
            a.x = clamp(a.x + a.dir * 3.5, minX, maxX);
            if (a.x <= minX) a.dir = 1;
            else if (a.x >= maxX) a.dir = -1;
          }
        } else {
          a.x = clamp(a.x, minX, maxX);
        }
      }

      // Enforce clean side-by-side separation when 2 custom pixel species share the stage
      if (actors.length === 2) {
        const minSep = 74;
        const a0 = actors[0];
        const a1 = actors[1];
        const diff = a0.x - a1.x;
        if (Math.abs(diff) < minSep) {
          const push = (minSep - Math.abs(diff)) / 2;
          if (diff >= 0) {
            a0.x = clamp(a0.x + push, minX + minSep, maxX);
            a1.x = clamp(a1.x - push, minX, maxX - minSep);
            a0.dir = 1;
            a1.dir = -1;
          } else {
            a0.x = clamp(a0.x - push, minX, maxX - minSep);
            a1.x = clamp(a1.x + push, minX + minSep, maxX);
            a0.dir = -1;
            a1.dir = 1;
          }
        }
      }

      for (const a of actors) drawActor(a, now);
    }

    function triggerPoke(actor) {
      if (disposed || !actor) return;
      const now = nowMs();
      lastActivityAt = now;
      actor.pokeUntil = now + 700;
      actor.pokeCount += 1;
      spawnSpark(doc, actor.el, actor.pokeCount % 2 === 0 ? '♥' : '✦', pendingTimers);
      drawActor(actor, now);
    }

    const onVis = () => {
      if (!disposed && !doc.hidden) drawAll();
    };
    doc.addEventListener?.('visibilitychange', onVis);
    cleanups.push(() => doc.removeEventListener?.('visibilitychange', onVis));

    function drawAll() {
      const now = nowMs();
      for (const a of actors) drawActor(a, now);
    }

    drawAll();
    let timer = reducedMotion ? null : setInterval(step, 125);

    function syncTimer() {
      if (disposed) return;
      if (reducedMotion && timer !== null) {
        clearInterval(timer);
        timer = null;
      } else if (!reducedMotion && timer === null) {
        timer = setInterval(step, 125);
      }
    }

    return {
      mode: 'pixel-custom',
      setState(next = {}) {
        if (disposed) return;
        if (next.camp !== undefined) camp = String(next.camp || 'gemini');
        if (next.streaming !== undefined) {
          streaming = Boolean(next.streaming);
          if (streaming) lastActivityAt = nowMs();
        }
        if (next.reducedMotion !== undefined) {
          reducedMotion = Boolean(next.reducedMotion);
          syncTimer();
        }
        drawAll();
      },
      onUserType() {
        if (disposed) return;
        const now = nowMs();
        lastActivityAt = now;
        for (const a of actors) {
          a.typingUntil = now + 1100;
          a.nodUntil = now + 160;
        }
        drawAll();
      },
      setRimLight(info = null) {
        if (disposed) return;
        const active = Boolean(info?.active && Number(info.strength) > 0.015);
        rimLight = {
          active,
          strength: active ? clamp(Number(info.strength) || 0, 0, 1) : 0,
          localX: active ? Number(info.localX) || 0 : -9999,
          toneKey: info?.toneKey || 'default',
          dark: info?.dark !== false,
        };
        drawAll();
      },
      poke(id) {
        if (disposed) return;
        const target = (id && actors.find((a) => a.id === id)) || actors[0];
        triggerPoke(target);
      },
      getDebugState() {
        return {
          mode: 'pixel-custom',
          camp,
          streaming,
          reducedMotion,
          rimLight: { active: rimLight.active, strength: rimLight.strength },
          actors: actors.map((a) => ({
            id: a.id,
            name: a.name,
            x: Math.round(a.x),
            dir: a.dir,
            state: a.state,
            frameIdx: a.frameIdx,
            pokeCount: a.pokeCount,
          })),
        };
      },
      destroy() {
        this.dispose();
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        if (timer !== null) {
          clearInterval(timer);
          timer = null;
        }
        pendingTimers.forEach((t) => clearTimeout(t));
        pendingTimers.clear();
        while (cleanups.length) {
          const fn = cleanups.pop();
          safe(fn);
        }
        for (const a of actors) {
          if (a.canvas) {
            a.canvas.width = 0;
            a.canvas.height = 0;
          }
          safe(() => a.el?.remove?.());
        }
        hostEl.classList?.remove?.('orca-prism-custom-mascot-stage');
      },
    };
  }

  /* ==========================================================================
   * Tier L3: sprite-pack (external PNG/SVG/WebP/GIF frame arrays or sprite sheets)
   * ========================================================================== */
  function mountSpritePack(hostEl, cfg, options) {
    const doc = options.doc || hostEl?.ownerDocument || (typeof document !== 'undefined' ? document : null);
    const win = options.win || doc?.defaultView || (typeof window !== 'undefined' ? window : null);
    if (!doc || !hostEl) return null;
    if (!validateSpritePack(cfg).ok) return null;

    const states = {};
    for (const st of VALID_STATES) {
      const norm = normalizeSpriteState(cfg.states?.[st], cfg);
      if (norm) states[st] = norm;
    }
    if (!states.idle) return null;

    hostEl.classList?.add?.('orca-prism-custom-mascot-stage');

    const actorId = String(cfg.id || 'sprite-mascot');
    const actorName = String(cfg.name || 'Sprite Mascot');
    let streaming = Boolean(options.streaming);
    let reducedMotion = readReducedMotion(win, options.reducedMotion);
    let camp = String(options.camp || 'gemini');
    let rimLight = { active: false, strength: 0 };
    let lastActivityAt = nowMs();
    let disposed = false;
    const pendingTimers = new Set();
    const cleanups = [];

    const stageW = resolveStageWidth(hostEl);
    const actorEl = doc.createElement('div');
    actorEl.className = 'orca-custom-mascot-actor';
    actorEl.setAttribute('data-orca-prism-owned', '1');
    actorEl.setAttribute('data-mascot-id', actorId);
    actorEl.setAttribute('data-mascot-mode', 'sprite-pack');
    actorEl.setAttribute('data-mascot-state', 'idle');
    actorEl.setAttribute('role', 'button');
    actorEl.setAttribute('tabindex', '-1');
    actorEl.setAttribute('aria-label', actorName);

    const imgEl = doc.createElement('img');
    imgEl.className = 'orca-custom-mascot-sprite';
    imgEl.setAttribute('alt', '');
    imgEl.setAttribute('draggable', 'false');

    const sheetEl = doc.createElement('div');
    sheetEl.className = 'orca-custom-mascot-sheet';
    sheetEl.setAttribute('aria-hidden', 'true');

    actorEl.appendChild(imgEl);
    actorEl.appendChild(sheetEl);
    hostEl.appendChild(actorEl);

    const actor = {
      id: actorId,
      name: actorName,
      x: Math.max(12, Math.round(stageW - 122)),
      dir: 1,
      walkingUntil: 0,
      nextWalkAt: nowMs() + 4800,
      typingUntil: 0,
      pokeUntil: 0,
      nodUntil: 0,
      pokeCount: 0,
      state: 'idle',
      frameIdx: 0,
      lastFrameAt: nowMs(),
      lastKey: '',
    };

    function resolveState(now) {
      if (now < actor.pokeUntil) return 'poke';
      if (streaming) return 'working';
      if (now < actor.typingUntil) return 'typing';
      if (now - lastActivityAt >= SLEEP_IDLE_MS) return 'sleep';
      if (!reducedMotion && now < actor.walkingUntil) return 'walk';
      return 'idle';
    }

    function render(now) {
      const rawState = resolveState(now);
      const spec = states[rawState] || states.idle;
      const effectiveState = states[rawState] ? rawState : 'idle';
      actor.state = rawState;
      actorEl.setAttribute?.('data-mascot-state', rawState);
      actorEl.setAttribute?.('data-streaming', streaming ? '1' : '0');

      const totalFrames = spec.kind === 'frames' ? spec.frames.length : spec.frameCount;
      const frameIntervalMs = 1000 / Math.max(0.5, spec.fps);
      if (reducedMotion) {
        actor.frameIdx = 0;
      } else if (now - actor.lastFrameAt >= frameIntervalMs) {
        const steps = Math.max(1, Math.floor((now - actor.lastFrameAt) / frameIntervalMs));
        actor.frameIdx = (actor.frameIdx + steps) % Math.max(1, totalFrames);
        actor.lastFrameAt = now;
      }
      const fIdx = actor.frameIdx % Math.max(1, totalFrames);

      const hopY = now < actor.pokeUntil
        ? -Math.round(Math.sin(((actor.pokeUntil - now) / 700) * Math.PI) * 11)
        : now < actor.nodUntil
        ? 2
        : !reducedMotion && (rawState === 'idle' || rawState === 'working')
        ? Math.round(Math.sin(now * 0.004) * 1.5)
        : 0;

      if (actorEl.style) {
        actorEl.style.transform = `translate3d(${Math.round(actor.x)}px, ${hopY}px, 0)`;
      }

      const flip = actor.dir < 0;
      const flipTransform = flip ? 'scaleX(-1)' : 'scaleX(1)';
      const rimGlow = rimLight.active && rimLight.strength > 0.02
        ? `drop-shadow(0 0 ${Math.round(4 + rimLight.strength * 8)}px var(--op-accent-glow, rgba(102, 157, 246, 0.55)))`
        : '';

      const key = `${effectiveState}|${spec.kind}|${fIdx}|${flip ? 1 : 0}|${rimGlow}`;
      if (actor.lastKey === key) return;
      actor.lastKey = key;

      if (spec.kind === 'frames') {
        if (sheetEl.style) sheetEl.style.display = 'none';
        if (imgEl.style) {
          imgEl.style.display = 'block';
          imgEl.style.width = `${spec.width}px`;
          imgEl.style.height = `${spec.height}px`;
          imgEl.style.imageRendering = spec.pixelated ? 'pixelated' : 'auto';
          imgEl.style.transform = flipTransform;
          if (rimGlow) imgEl.style.filter = rimGlow;
          else if (!streaming) imgEl.style.filter = '';
        }
        const nextSrc = spec.frames[fIdx] || spec.frames[0];
        if (imgEl.getAttribute?.('src') !== nextSrc) {
          imgEl.setAttribute?.('src', nextSrc);
          imgEl.src = nextSrc;
        }
      } else {
        if (imgEl.style) imgEl.style.display = 'none';
        if (sheetEl.style) {
          sheetEl.style.display = 'block';
          sheetEl.style.width = `${spec.displayWidth}px`;
          sheetEl.style.height = `${spec.displayHeight}px`;
          sheetEl.style.backgroundImage = `url("${spec.sheet.replace(/"/g, '%22')}")`;
          sheetEl.style.backgroundSize = `${spec.displayWidth * spec.frameCount}px ${spec.displayHeight}px`;
          sheetEl.style.backgroundPosition = `-${fIdx * spec.displayWidth}px 0px`;
          sheetEl.style.imageRendering = spec.pixelated ? 'pixelated' : 'auto';
          sheetEl.style.transform = flipTransform;
          if (rimGlow) sheetEl.style.filter = rimGlow;
          else if (!streaming) sheetEl.style.filter = '';
        }
      }
    }

    function step() {
      if (disposed || doc.hidden) return;
      const now = nowMs();
      const sw = resolveStageWidth(hostEl);
      const minX = Math.max(12, Math.round(sw - 260));
      const maxX = Math.max(minX + 16, Math.round(sw - 108));

      if (!reducedMotion && !streaming && now >= actor.pokeUntil && now - lastActivityAt < SLEEP_IDLE_MS) {
        if (now >= actor.nextWalkAt && now >= actor.typingUntil) {
          actor.walkingUntil = now + 2000 + Math.random() * 1400;
          actor.nextWalkAt = actor.walkingUntil + 5500 + Math.random() * 4500;
          if (actor.x <= minX + 10) actor.dir = 1;
          else if (actor.x >= maxX - 10) actor.dir = -1;
          else if (Math.random() < 0.45) actor.dir = -actor.dir;
        }
        if (now < actor.walkingUntil) {
          actor.x = clamp(actor.x + actor.dir * 3.2, minX, maxX);
          if (actor.x <= minX) actor.dir = 1;
          else if (actor.x >= maxX) actor.dir = -1;
        }
      } else {
        actor.x = clamp(actor.x, minX, maxX);
      }
      render(now);
    }

    function triggerPoke() {
      if (disposed) return;
      const now = nowMs();
      lastActivityAt = now;
      actor.pokeUntil = now + 700;
      actor.pokeCount += 1;
      spawnSpark(doc, actorEl, actor.pokeCount % 2 === 0 ? '♥' : '✦', pendingTimers);
      render(now);
    }

    const onClick = (ev) => {
      safe(() => ev?.stopPropagation?.());
      triggerPoke();
    };
    actorEl.addEventListener?.('click', onClick);
    cleanups.push(() => actorEl.removeEventListener?.('click', onClick));

    const onVis = () => {
      if (!disposed && !doc.hidden) render(nowMs());
    };
    doc.addEventListener?.('visibilitychange', onVis);
    cleanups.push(() => doc.removeEventListener?.('visibilitychange', onVis));

    render(nowMs());
    let timer = reducedMotion ? null : setInterval(step, 80);

    function syncTimer() {
      if (disposed) return;
      if (reducedMotion && timer !== null) {
        clearInterval(timer);
        timer = null;
      } else if (!reducedMotion && timer === null) {
        timer = setInterval(step, 80);
      }
    }

    return {
      mode: 'sprite-pack',
      setState(next = {}) {
        if (disposed) return;
        if (next.camp !== undefined) camp = String(next.camp || 'gemini');
        if (next.streaming !== undefined) {
          streaming = Boolean(next.streaming);
          if (streaming) lastActivityAt = nowMs();
        }
        if (next.reducedMotion !== undefined) {
          reducedMotion = Boolean(next.reducedMotion);
          syncTimer();
        }
        render(nowMs());
      },
      onUserType() {
        if (disposed) return;
        const now = nowMs();
        lastActivityAt = now;
        actor.typingUntil = now + 1100;
        actor.nodUntil = now + 160;
        render(now);
      },
      setRimLight(info = null) {
        if (disposed) return;
        const active = Boolean(info?.active && Number(info.strength) > 0.015);
        rimLight = {
          active,
          strength: active ? clamp(Number(info.strength) || 0, 0, 1) : 0,
        };
        render(nowMs());
      },
      poke() {
        triggerPoke();
      },
      getDebugState() {
        const curSpec = states[actor.state] || states.idle;
        return {
          mode: 'sprite-pack',
          camp,
          streaming,
          reducedMotion,
          format: curSpec.kind,
          availableStates: Object.keys(states),
          rimLight: { ...rimLight },
          actors: [
            {
              id: actor.id,
              name: actor.name,
              x: Math.round(actor.x),
              dir: actor.dir,
              state: actor.state,
              frameIdx: actor.frameIdx,
              pokeCount: actor.pokeCount,
            },
          ],
        };
      },
      destroy() {
        this.dispose();
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        if (timer !== null) {
          clearInterval(timer);
          timer = null;
        }
        pendingTimers.forEach((t) => clearTimeout(t));
        pendingTimers.clear();
        while (cleanups.length) {
          const fn = cleanups.pop();
          safe(fn);
        }
        safe(() => actorEl.remove?.());
        hostEl.classList?.remove?.('orca-prism-custom-mascot-stage');
      },
    };
  }

  /* ==========================================================================
   * Unified Entrypoint
   * ========================================================================== */
  function mountMascotStage(hostEl, mascotConfig, options = {}) {
    if (!hostEl) return null;
    if (!mascotConfig || mascotConfig === 'off') return null;

    let cfg = mascotConfig;
    if (typeof cfg === 'string') {
      cfg = { mode: 'pixel-rig', spec: cfg };
    }
    if (typeof cfg !== 'object' || Array.isArray(cfg)) return null;

    const mode = String(cfg.mode || 'pixel-rig');
    if (mode === 'off') return null;
    if (mode === 'pixel-custom') {
      return mountPixelCustom(hostEl, cfg, options);
    }
    if (mode === 'sprite-pack') {
      return mountSpritePack(hostEl, cfg, options);
    }
    return mountPixelRig(hostEl, cfg, options);
  }

  return {
    mountMascotStage,
    validateCustomSpecies,
    validateSpritePack,
    normalizePixelFrameList,
    normalizeSpriteState,
  };
});
