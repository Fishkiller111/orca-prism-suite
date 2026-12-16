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

  function validateSpritePackActor(pack, label = 'sprite-pack') {
    const errors = [];
    if (!pack || typeof pack !== 'object' || Array.isArray(pack)) {
      return { ok: false, errors: [`${label} config must be an object`] };
    }
    if (!pack.states || typeof pack.states !== 'object' || Array.isArray(pack.states)) {
      return { ok: false, errors: [`${label}.states must be an object`] };
    }
    const idle = normalizeSpriteState(pack.states.idle, pack);
    if (!idle) {
      errors.push(`${label}.states.idle must define non-empty frames[] or sheet`);
    }
    return { ok: errors.length === 0, errors };
  }

  function validateSpritePack(pack) {
    if (!pack || typeof pack !== 'object' || Array.isArray(pack)) {
      return { ok: false, errors: ['sprite-pack config must be an object'] };
    }
    const list = Array.isArray(pack.actors) ? pack.actors : Array.isArray(pack.species) ? pack.species : null;
    if (list) {
      if (list.length === 0 || list.length > 4) {
        return { ok: false, errors: ['sprite-pack actors/species must contain 1 to 4 entries'] };
      }
      const errors = [];
      for (let i = 0; i < list.length; i++) {
        const res = validateSpritePackActor(list[i], `sprite-pack.actors[${i}]`);
        if (!res.ok) errors.push(...res.errors);
      }
      return { ok: errors.length === 0, errors };
    }
    return validateSpritePackActor(pack, 'sprite-pack');
  }

  function resolveStageWidth(hostEl) {
    const rect = safe(() => hostEl?.getBoundingClientRect?.());
    if (rect && Number.isFinite(rect.width) && rect.width >= 120) return rect.width;
    const cw = Number(hostEl?.clientWidth || hostEl?.parentElement?.clientWidth || 0);
    if (Number.isFinite(cw) && cw >= 120) return cw;
    const pRect = safe(() => hostEl?.parentElement?.getBoundingClientRect?.());
    if (pRect && Number.isFinite(pRect.width) && pRect.width >= 120) return pRect.width;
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
      win: options.win,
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
   * Shared Custom Mascot Stage Engine (Tier L2 pixel-custom + Tier L3 sprite-pack)
   * Provides universal drag-and-drop, ballistic gravity, and multi-actor stacking.
   * ========================================================================== */
  function createCustomMascotStage(hostEl, mode, actorDefs, options = {}) {
    const doc = options.doc || hostEl?.ownerDocument || (typeof document !== 'undefined' ? document : null);
    const win = options.win || doc?.defaultView || (typeof window !== 'undefined' ? window : null);
    if (!doc || !hostEl || !Array.isArray(actorDefs) || !actorDefs.length) return null;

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
    const pendingRafs = new Set();
    const cleanups = [];
    const MASCOT_DRAG_ATTR = 'data-ag-cs-mascot-drag';

    const rAF =
      (win && isFn(win.requestAnimationFrame) && win.requestAnimationFrame.bind(win)) ||
      (typeof requestAnimationFrame === 'function'
        ? requestAnimationFrame
        : (fn) => {
            let tid = 0;
            tid = setTimeout(() => {
              pendingTimers.delete(tid);
              if (!disposed) fn(nowMs());
            }, 16);
            pendingTimers.add(tid);
            return tid;
          });
    const cAF =
      (win && isFn(win.cancelAnimationFrame) && win.cancelAnimationFrame.bind(win)) ||
      (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : null);

    function scheduleRaf(fn) {
      let id = 0;
      id = rAF((ts) => {
        pendingRafs.delete(id);
        fn(ts);
      });
      pendingRafs.add(id);
      return id;
    }

    function stageBounds() {
      const sw = resolveStageWidth(hostEl);
      const minX = 8;
      const maxX = Math.max(minX + 16, Math.round(sw - 104));
      const patrolMinX = actorDefs.length > 2
        ? minX
        : clamp(Math.round(sw - (actorDefs.length > 1 ? 300 : 240)), minX, maxX);
      return { sw, minX, maxX, patrolMinX };
    }

    const { sw: initSw, minX: initMinX, maxX: initMaxX } = stageBounds();
    const PAIR_SPACING = 88;
    const MULTI_ANCHORS_4 = [0.14, 0.30, 0.68, 0.85];
    const MULTI_ANCHORS_3 = [0.16, 0.50, 0.84];
    const actors = actorDefs.map((def, idx) => {
      const actorEl = doc.createElement('div');
      actorEl.className = 'orca-custom-mascot-actor';
      actorEl.setAttribute('data-orca-prism-owned', '1');
      actorEl.setAttribute('data-no-press-spring', '1');
      actorEl.setAttribute('data-mascot-id', def.id);
      actorEl.setAttribute('data-mascot-actor', def.id);
      actorEl.setAttribute('data-mascot-mode', mode);
      actorEl.setAttribute('data-mascot-state', 'idle');
      actorEl.setAttribute('role', 'button');
      actorEl.setAttribute('tabindex', '-1');
      actorEl.setAttribute('aria-label', def.name);
      if (actorEl.style) {
        actorEl.style.cursor = 'grab';
        actorEl.style.zIndex = '24';
      }

      const view = def.mountDom(actorEl, dpr);
      hostEl.appendChild(actorEl);

      let rawBaseX;
      if (typeof def.anchorFrac === 'number' && Number.isFinite(def.anchorFrac)) {
        rawBaseX = Math.round(initSw * def.anchorFrac - 48);
      } else if (actorDefs.length === 4) {
        rawBaseX = Math.round(initSw * (MULTI_ANCHORS_4[idx] ?? 0.5) - 48);
      } else if (actorDefs.length === 3) {
        rawBaseX = Math.round(initSw * (MULTI_ANCHORS_3[idx] ?? 0.5) - 48);
      } else {
        rawBaseX = Math.round(initSw - 118 - idx * PAIR_SPACING);
      }
      const baseX = clamp(rawBaseX, initMinX, initMaxX);
      const anchorFrac = typeof def.anchorFrac === 'number' && Number.isFinite(def.anchorFrac)
        ? def.anchorFrac
        : (actorDefs.length === 4 ? MULTI_ANCHORS_4[idx] : actorDefs.length === 3 ? MULTI_ANCHORS_3[idx] : null);
      return {
        id: def.id,
        name: def.name,
        spec: def.spec || null,
        anchorFrac,
        metrics: def.metrics || { topFromBottom: 42, bottomFromBottom: 6 },
        supportsBlink: Boolean(def.supportsBlink),
        el: actorEl,
        view,
        x: baseX,
        prevX: baseX,
        y: 0,
        vx: 0,
        vy: 0,
        rot: 0,
        balRot: 0,
        dir: anchorFrac !== null ? (anchorFrac < 0.5 ? 1 : -1) : (idx % 2 === 0 ? 1 : -1),
        dragging: false,
        ballisticActive: false,
        stackedOn: null,
        flightId: 0,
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
        lastFrameAt: nowMs(),
        lastRenderKey: '',
      };
    });

    const actorById = new Map(actors.map((a) => [a.id, a]));
    const getActor = (id) => (id ? actorById.get(id) || null : null);

    function findDirectRider(holderId) {
      for (const a of actors) {
        if (a.stackedOn === holderId) return a;
      }
      return null;
    }

    function walkStack(id) {
      let depth = 0;
      let cur = getActor(id);
      const seen = new Set();
      while (cur?.stackedOn && !seen.has(cur.id)) {
        seen.add(cur.id);
        const base = getActor(cur.stackedOn);
        if (!base) break;
        depth += 1;
        cur = base;
      }
      return { root: cur, depth };
    }

    function getStackDepth(id) {
      return walkStack(id).depth;
    }

    function getTowerRoot(id) {
      return walkStack(id).root;
    }

    function getTowerMembers(anyId) {
      const root = getTowerRoot(anyId);
      if (!root) return [];
      const chain = [root.id];
      const seen = new Set(chain);
      let curId = root.id;
      while (true) {
        const next = findDirectRider(curId);
        if (!next || seen.has(next.id)) break;
        seen.add(next.id);
        chain.push(next.id);
        curId = next.id;
      }
      return chain;
    }

    function getStackTop(anyId) {
      const chain = getTowerMembers(anyId);
      return chain.length ? getActor(chain[chain.length - 1]) : getActor(anyId);
    }

    function readMascotScale() {
      const raw = doc?.documentElement?.style?.getPropertyValue?.('--orca-mascot-scale') || '';
      const parsed = parseFloat(raw);
      return Number.isFinite(parsed) && parsed > 0.3 && parsed <= 1.25 ? parsed : 1;
    }

    function mountStepH(carrier, rider) {
      const s = readMascotScale();
      const cTop = (carrier?.metrics?.topFromBottom ?? 42) * s;
      const rBot = (rider?.metrics?.bottomFromBottom ?? 6) * s;
      return clamp(Math.round((cTop - 3) - rBot), 14, 56);
    }

    function syncRootDragAttr() {
      const htmlEl = doc?.documentElement;
      if (!htmlEl) return;
      const anyDragging = !disposed && actors.some((a) => a.dragging);
      safe(() => {
        if (anyDragging) htmlEl.setAttribute?.(MASCOT_DRAG_ATTR, '1');
        else htmlEl.removeAttribute?.(MASCOT_DRAG_ATTR);
      });
    }

    function syncActorDomAttrs(actor) {
      const carrier = actor.stackedOn ? getActor(actor.stackedOn) : null;
      const direct = Boolean(
        actor.dragging ||
        actor.ballisticActive ||
        (carrier && (carrier.dragging || carrier.ballisticActive))
      );
      const stacked = Boolean(actor.stackedOn);
      const depth = stacked ? getStackDepth(actor.id) : 0;

      if (actor.el.setAttribute && actor.el.removeAttribute) {
        if (actor.dragging) actor.el.setAttribute('data-dragging', '1');
        else actor.el.removeAttribute('data-dragging');
        if (direct) actor.el.setAttribute('data-direct', '1');
        else actor.el.removeAttribute('data-direct');
        if (stacked) {
          actor.el.setAttribute('data-stacked', '1');
          actor.el.setAttribute('data-stacked-on', actor.stackedOn);
        } else {
          actor.el.removeAttribute('data-stacked');
          actor.el.removeAttribute('data-stacked-on');
        }
      }
      if (actor.el.style) {
        actor.el.style.cursor = actor.dragging ? 'grabbing' : 'grab';
        actor.el.style.zIndex = actor.dragging ? '38' : stacked ? String(24 + depth * 2) : '24';
      }
    }

    function syncStack() {
      for (const root of actors) {
        if (root.stackedOn) continue;
        const chain = getTowerMembers(root.id);
        if (chain.length < 2) continue;
        let yCursor = root.y || 0;
        const carrierDelta = root.x - (root.prevX ?? root.x);
        const tilt = !reducedMotion ? clamp(-carrierDelta * 0.6, -7, 7) : 0;
        for (let i = 1; i < chain.length; i++) {
          const prev = getActor(chain[i - 1]);
          const rider = getActor(chain[i]);
          if (!prev || !rider || rider.dragging) break;
          yCursor -= mountStepH(prev, rider);
          rider.x = root.x;
          rider.y = yCursor;
          rider.dir = root.dir;
          rider.balRot = tilt;
        }
      }
    }

    function enforceGroundSeparation(lockedId = null) {
      const { minX, maxX } = stageBounds();
      const grounded = actors.filter(
        (a) => !a.stackedOn && !a.dragging && !a.ballisticActive && Math.abs(a.y) < 3
      );
      if (grounded.length < 2) return;
      if (grounded.length === 2) {
        const minSep = 74;
        const a0 = grounded[0];
        const a1 = grounded[1];
        const diff = a0.x - a1.x;
        if (Math.abs(diff) >= minSep) return;
        const need = minSep - Math.abs(diff);
        const sign = diff >= 0 ? 1 : -1;
        if (a0.id === lockedId) {
          a1.x = clamp(a0.x - sign * minSep, minX, maxX);
        } else if (a1.id === lockedId) {
          a0.x = clamp(a1.x + sign * minSep, minX, maxX);
        } else {
          const push = need / 2;
          if (sign >= 0) {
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
        syncStack();
        return;
      }

      // Multi-actor (>= 3) relaxation pass ensuring zero horizontal overlap within bounds
      const maxFitSep = Math.max(40, Math.floor((maxX - minX) / Math.max(1, grounded.length - 1)) - 2);
      const minSep = Math.min(72, maxFitSep);
      const orderIdx = new Map(actors.map((a, idx) => [a.id, idx]));
      grounded.sort((a, b) => (a.x - b.x) || ((orderIdx.get(a.id) ?? 0) - (orderIdx.get(b.id) ?? 0)));
      for (let pass = 0; pass < 4; pass += 1) {
        for (let i = 0; i < grounded.length - 1; i += 1) {
          const leftA = grounded[i];
          const rightA = grounded[i + 1];
          const gap = rightA.x - leftA.x;
          if (gap >= minSep) continue;
          const need = minSep - gap;
          if (leftA.id === lockedId) {
            rightA.x = clamp(leftA.x + minSep, minX, maxX);
          } else if (rightA.id === lockedId) {
            leftA.x = clamp(rightA.x - minSep, minX, maxX);
          } else {
            const half = need * 0.5;
            leftA.x = clamp(leftA.x - half, minX, maxX);
            rightA.x = clamp(rightA.x + half, minX, maxX);
          }
        }
      }
      syncStack();
    }

    function resolveActorState(actor, now) {
      if (now < actor.pokeUntil) return 'poke';
      if (streaming) return 'working';
      if (now < actor.typingUntil) return 'typing';
      if (now - lastActivityAt >= SLEEP_IDLE_MS) return 'sleep';
      if (!reducedMotion && now < actor.walkingUntil && !actor.stackedOn && !actor.dragging) return 'walk';
      if (actor.supportsBlink && !reducedMotion && now < actor.blinkUntil) return 'blink';
      return 'idle';
    }

    function drawActor(actor, now) {
      const st = resolveActorState(actor, now);
      actor.state = st;
      actor.el.setAttribute?.('data-mascot-state', st);
      actor.el.setAttribute?.('data-streaming', streaming ? '1' : '0');
      syncActorDomAttrs(actor);

      let hopY = 0;
      if (!actor.dragging && !actor.ballisticActive) {
        if (now < actor.pokeUntil) {
          hopY = -Math.round(Math.sin(((actor.pokeUntil - now) / 700) * Math.PI) * 11);
        } else if (now < actor.nodUntil) {
          hopY = 2;
        } else if (!reducedMotion && !actor.stackedOn && (st === 'idle' || st === 'working')) {
          hopY = actor.view?.idleBob ? actor.view.idleBob(now, tickCount) : (Math.floor(tickCount / 4) % 2 === 0 ? 0 : -1);
        }
      }

      if (actor.el.style) {
        const tx = Math.round(actor.x);
        const ty = Math.round((actor.y || 0) + hopY);
        const rot = actor.dragging || actor.ballisticActive ? actor.rot : actor.stackedOn ? actor.balRot : 0;
        const rotVal = Math.abs(rot) < 0.15 ? 0 : Math.round(rot * 10) / 10;
        actor.el.style.transform = rotVal
          ? `translate3d(${tx}px, ${ty}px, 0) rotate(${rotVal}deg)`
          : `translate3d(${tx}px, ${ty}px, 0)`;
      }

      const flip = actor.dir < 0;
      actor.view?.render?.(actor, st, now, tickCount, flip, rimLight, streaming, reducedMotion);
    }

    function drawAll(now = nowMs()) {
      for (const a of actors) drawActor(a, now);
    }

    function trySnapOntoTower(mover, now = nowMs(), allowGroundOverlap = false) {
      if (!mover || mover.dragging || actors.length < 2) return false;
      const moverChain = getTowerMembers(mover.id);
      const seenRoots = new Set(moverChain);
      for (const cand of actors) {
        const root = getTowerRoot(cand.id);
        if (!root || seenRoots.has(root.id)) continue;
        seenRoots.add(root.id);
        if (root.dragging || root.ballisticActive || (root.y || 0) < -4) continue;
        const baseChain = getTowerMembers(root.id);
        if (baseChain.length + moverChain.length > actors.length) continue;
        const top = getActor(baseChain[baseChain.length - 1]);
        if (!top || top === mover || top.dragging || top.ballisticActive) continue;
        const perchY = (top.y || 0) - mountStepH(top, mover);
        const minY = perchY - (allowGroundOverlap ? 40 : 28);
        const maxY = allowGroundOverlap ? (top.y || 0) + 10 : perchY + 20;
        if (Math.abs(mover.x - top.x) <= 44 && mover.y >= minY && mover.y <= maxY) {
          mover.stackedOn = top.id;
          mover.x = top.x;
          mover.y = perchY;
          mover.vx = 0;
          mover.vy = 0;
          mover.rot = 0;
          mover.balRot = 0;
          mover.ballisticActive = false;
          mover.walkingUntil = 0;
          mover.pokeUntil = now + 520;
          spawnSpark(doc, mover.el, '♥', pendingTimers);
          syncStack();
          drawAll(now);
          return true;
        }
      }
      return false;
    }

    function startBallistic(ent, vx0, vy0, bopts = {}) {
      if (!ent || disposed) return;
      const fid = (ent.flightId += 1);
      if (reducedMotion) {
        ent.ballisticActive = false;
        ent.vx = 0;
        ent.vy = 0;
        ent.rot = 0;
        if (bopts.noSnap || !trySnapOntoTower(ent, nowMs(), Boolean(bopts.allowGroundOverlap))) {
          ent.y = 0;
          enforceGroundSeparation();
          syncStack();
          drawAll();
        }
        return;
      }

      let vx = clamp(Number(vx0) || 0, -16, 16);
      let vy = clamp(Number(vy0) || 0, -16, 16);
      let bounces = 0;
      let prev = nowMs();
      ent.ballisticActive = true;
      ent.vx = vx;
      ent.vy = vy;
      syncActorDomAttrs(ent);

      const frame = (now) => {
        if (disposed || fid !== ent.flightId || ent.dragging) {
          if (disposed || ent.dragging) ent.ballisticActive = false;
          return;
        }
        const { minX, maxX } = stageBounds();
        const k = clamp((now - prev) / 16.6667, 0.5, 2.5);
        prev = now;
        vy += 0.45 * k;
        const drag = Math.pow(0.985, k);
        vx *= drag;
        vy *= drag;
        const maxLiftY = actors.length > 2 ? -250 : -180;
        ent.x += vx * k;
        ent.y = Math.max(maxLiftY, (ent.y || 0) + vy * k);
        if (ent.x < minX) {
          ent.x = minX;
          vx = -0.45 * vx;
        } else if (ent.x > maxX) {
          ent.x = maxX;
          vx = -0.45 * vx;
        }
        ent.vx = vx;
        ent.vy = vy;

        if (!bopts.noSnap && vy >= 0 && trySnapOntoTower(ent, now, false)) return;

        if (ent.y >= 0) {
          ent.y = 0;
          if (Math.abs(vy) > 2.4 && bounces < 2) {
            vy = -vy * 0.34;
            vx *= 0.8;
            bounces += 1;
          } else {
            ent.ballisticActive = false;
            ent.vx = 0;
            ent.vy = 0;
            ent.rot = 0;
            enforceGroundSeparation();
            syncStack();
            drawAll(now);
            return;
          }
        }
        ent.rot = clamp(-vx * 0.65, -14, 14);
        syncStack();
        drawActor(ent, now);
        scheduleRaf(frame);
      };
      scheduleRaf(frame);
    }

    function detachWithGravity(pulledId) {
      const pulled = getActor(pulledId);
      if (!pulled) return;
      const lowerHolderId = pulled.stackedOn || null;
      const upperRider = findDirectRider(pulledId);
      if (upperRider) {
        upperRider.stackedOn = lowerHolderId;
        if (!lowerHolderId) {
          upperRider.balRot = 0;
          startBallistic(upperRider, 0, 0, { noSnap: true });
        } else {
          syncStack();
        }
      }
      pulled.stackedOn = null;
      pulled.balRot = 0;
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

    function bindActorPointer(actor) {
      const DRAG_THRESHOLD = 5;
      let downX = 0;
      let downY = 0;
      let startX = 0;
      let startY = 0;
      let lastMoveX = 0;
      let lastMoveY = 0;
      let lastMoveT = 0;
      let moved = false;
      let activePtrId = null;
      let winBound = false;
      let suppressClickUntil = 0;
      const seenEvs = typeof WeakSet === 'function' ? new WeakSet() : null;

      function markSeen(ev) {
        if (!seenEvs || !ev || typeof ev !== 'object') return false;
        if (seenEvs.has(ev)) return true;
        seenEvs.add(ev);
        return false;
      }

      function matchesPtr(ev) {
        return activePtrId === null || ev?.pointerId === undefined || ev.pointerId === activePtrId;
      }

      function bindWinListeners() {
        if (winBound) return;
        if (win && isFn(win.addEventListener)) {
          winBound = true;
          win.addEventListener('pointermove', onMove, { capture: true });
          win.addEventListener('pointerup', onUp, { capture: true });
          win.addEventListener('pointercancel', onUp, { capture: true });
        }
      }

      function unbindWinListeners() {
        if (!winBound) return;
        winBound = false;
        if (win && isFn(win.removeEventListener)) {
          win.removeEventListener('pointermove', onMove, { capture: true });
          win.removeEventListener('pointerup', onUp, { capture: true });
          win.removeEventListener('pointercancel', onUp, { capture: true });
        }
      }

      const onDown = (ev) => {
        if (disposed || (ev?.button !== undefined && ev.button !== 0)) return;
        safe(() => ev?.preventDefault?.());
        safe(() => ev?.stopPropagation?.());
        activePtrId = ev?.pointerId !== undefined ? ev.pointerId : null;
        safe(() => {
          if (ev?.pointerId !== undefined) actor.el.setPointerCapture?.(ev.pointerId);
        });
        bindWinListeners();

        const now = nowMs();
        lastActivityAt = now;
        actor.flightId += 1;
        actor.ballisticActive = false;
        actor.walkingUntil = 0;
        downX = lastMoveX = Number(ev?.clientX ?? 0);
        downY = lastMoveY = Number(ev?.clientY ?? 0);
        startX = actor.x;
        startY = actor.y || 0;
        lastMoveT = now;
        moved = false;
      };

      const onMove = (ev) => {
        if (disposed || lastMoveT === 0 || !matchesPtr(ev) || markSeen(ev)) return;
        const cx = Number(ev?.clientX ?? lastMoveX);
        const cy = Number(ev?.clientY ?? lastMoveY);
        const dxTotal = cx - downX;
        const dyTotal = cy - downY;

        if (!moved && Math.hypot(dxTotal, dyTotal) > DRAG_THRESHOLD) {
          moved = true;
          actor.dragging = true;
          actor.ballisticActive = false;
          detachWithGravity(actor.id);
          syncRootDragAttr();
          syncActorDomAttrs(actor);
        }
        if (!moved) return;
        safe(() => ev?.stopPropagation?.());

        const now = nowMs();
        const dt = Math.max(4, now - lastMoveT);
        const vxInst = ((cx - lastMoveX) / dt) * 16;
        const vyInst = ((cy - lastMoveY) / dt) * 16;
        actor.vx = actor.vx * 0.4 + vxInst * 0.6;
        actor.vy = actor.vy * 0.4 + vyInst * 0.6;
        actor.rot = clamp(-actor.vx * 0.65, -14, 14);
        if (Math.abs(cx - lastMoveX) > 1.5) {
          actor.dir = cx >= lastMoveX ? 1 : -1;
        }
        lastMoveX = cx;
        lastMoveY = cy;
        lastMoveT = now;

        const { minX, maxX } = stageBounds();
        const maxLiftY = actors.length > 2 ? -250 : -180;
        actor.x = clamp(startX + dxTotal, minX, maxX);
        actor.y = clamp(startY + dyTotal, maxLiftY, 0);
        drawActor(actor, now);
      };

      const onUp = (ev) => {
        if (lastMoveT === 0 || !matchesPtr(ev) || markSeen(ev)) return;
        unbindWinListeners();
        const ptrId = ev?.pointerId;
        activePtrId = null;
        safe(() => {
          if (ptrId !== undefined && actor.el.hasPointerCapture?.(ptrId)) {
            actor.el.releasePointerCapture(ptrId);
          }
        });
        const prevMoveT = lastMoveT;
        lastMoveT = 0;

        if (disposed) return;
        const now = nowMs();
        if (moved) {
          moved = false;
          suppressClickUntil = now + 260;
          actor.dragging = false;
          syncRootDragAttr();
          if (now - prevMoveT > 40) {
            actor.vx = 0;
            actor.vy = 0;
          }
          if (Math.hypot(actor.vx, actor.vy) < 5.5 && trySnapOntoTower(actor, now, true)) {
            return;
          }
          startBallistic(actor, actor.vx * 0.78, actor.vy * 0.78, { allowGroundOverlap: reducedMotion });
          return;
        }

        suppressClickUntil = now + 260;
        triggerPoke(actor);
      };

      const onClick = (ev) => {
        safe(() => ev?.stopPropagation?.());
        if (nowMs() < suppressClickUntil) return;
        triggerPoke(actor);
      };

      const onDragStart = (ev) => {
        safe(() => ev?.preventDefault?.());
      };

      actor.el.addEventListener?.('pointerdown', onDown);
      actor.el.addEventListener?.('pointermove', onMove);
      actor.el.addEventListener?.('pointerup', onUp);
      actor.el.addEventListener?.('pointercancel', onUp);
      actor.el.addEventListener?.('click', onClick);
      actor.el.addEventListener?.('dragstart', onDragStart);

      cleanups.push(() => {
        unbindWinListeners();
        lastMoveT = 0;
        activePtrId = null;
        actor.el.removeEventListener?.('pointerdown', onDown);
        actor.el.removeEventListener?.('pointermove', onMove);
        actor.el.removeEventListener?.('pointerup', onUp);
        actor.el.removeEventListener?.('pointercancel', onUp);
        actor.el.removeEventListener?.('click', onClick);
        actor.el.removeEventListener?.('dragstart', onDragStart);
      });
    }

    for (const actor of actors) bindActorPointer(actor);

    function step() {
      if (disposed || doc.hidden) return;
      const now = nowMs();
      tickCount += 1;

      const { sw, minX, maxX, patrolMinX } = stageBounds();
      for (const a of actors) {
        a.prevX = a.x;
        if (a.dragging || a.ballisticActive || a.stackedOn) continue;
        if (!reducedMotion && !streaming && now >= a.pokeUntil && now - lastActivityAt < SLEEP_IDLE_MS) {
          if (a.supportsBlink && now >= a.nextBlinkAt) {
            a.blinkUntil = now + 220;
            a.nextBlinkAt = now + 2800 + Math.random() * 3200;
          }
          // When >= 3 actors have left/right flank anchors, keep autonomous patrol gently on their respective flank
          let zoneMin = patrolMinX;
          let zoneMax = maxX;
          if (actors.length > 2 && typeof a.anchorFrac === 'number') {
            if (a.anchorFrac < 0.5) {
              zoneMin = minX;
              zoneMax = clamp(Math.round(sw * 0.42 - 48), minX + 20, maxX);
            } else {
              zoneMin = clamp(Math.round(sw * 0.58 - 48), minX, maxX - 20);
              zoneMax = maxX;
            }
          }
          if (now >= a.nextWalkAt && now >= a.typingUntil) {
            a.walkingUntil = now + 1800 + Math.random() * 1400;
            a.nextWalkAt = a.walkingUntil + 5200 + Math.random() * 4800;
            if (a.x < zoneMin) a.dir = 1;
            else if (a.x <= zoneMin + 10) a.dir = 1;
            else if (a.x >= zoneMax - 10) a.dir = -1;
            else if (Math.random() < 0.45) a.dir = -a.dir;
          }
          if (now < a.walkingUntil) {
            a.x = clamp(a.x + a.dir * 3.4, minX, maxX);
            if (a.x <= minX || a.x <= zoneMin) a.dir = 1;
            else if (a.x >= maxX || a.x >= zoneMax) a.dir = -1;
          }
        } else {
          a.x = clamp(a.x, minX, maxX);
        }
      }

      enforceGroundSeparation();
      syncStack();
      drawAll(now);
    }

    const onVis = () => {
      if (!disposed && !doc.hidden) drawAll();
    };
    doc.addEventListener?.('visibilitychange', onVis);
    cleanups.push(() => doc.removeEventListener?.('visibilitychange', onVis));

    const onWinBlur = () => {
      if (disposed) return;
      let changed = false;
      for (const a of actors) {
        if (a.dragging) {
          a.dragging = false;
          changed = true;
          startBallistic(a, 0, 0, { noSnap: true });
        }
      }
      if (changed) syncRootDragAttr();
    };
    win?.addEventListener?.('blur', onWinBlur);
    cleanups.push(() => win?.removeEventListener?.('blur', onWinBlur));

    drawAll();
    const stepMs = mode === 'sprite-pack' ? 80 : 125;
    let timer = reducedMotion ? null : setInterval(step, stepMs);

    function syncTimer() {
      if (disposed) return;
      if (reducedMotion && timer !== null) {
        clearInterval(timer);
        timer = null;
      } else if (!reducedMotion && timer === null) {
        timer = setInterval(step, stepMs);
      }
    }

    function freezeMotion() {
      for (const a of actors) {
        a.flightId += 1;
        a.dragging = false;
        a.ballisticActive = false;
        a.vx = 0;
        a.vy = 0;
        a.rot = 0;
        a.balRot = 0;
        a.walkingUntil = 0;
        if (!a.stackedOn) a.y = 0;
      }
      syncRootDragAttr();
      enforceGroundSeparation();
      syncStack();
    }

    return {
      mode,
      setState(next = {}) {
        if (disposed) return;
        if (next.camp !== undefined) camp = String(next.camp || 'gemini');
        if (next.streaming !== undefined) {
          streaming = Boolean(next.streaming);
          if (streaming) lastActivityAt = nowMs();
        }
        if (next.reducedMotion !== undefined) {
          const nextRm = Boolean(next.reducedMotion);
          if (nextRm && !reducedMotion) freezeMotion();
          reducedMotion = nextRm;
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
        drawAll(now);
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
        const target = (id && getActor(id)) || actors[0];
        triggerPoke(target);
      },
      getDebugState() {
        const base = {
          mode,
          camp,
          streaming,
          reducedMotion,
          rimLight: { active: rimLight.active, strength: rimLight.strength },
          actors: actors.map((a) => ({
            id: a.id,
            name: a.name,
            x: Math.round(a.x),
            y: Math.round(a.y || 0),
            dir: a.dir,
            state: a.state,
            frameIdx: a.frameIdx,
            pokeCount: a.pokeCount,
            dragging: a.dragging,
            ballisticActive: a.ballisticActive,
            stackedOn: a.stackedOn,
          })),
        };
        if (mode === 'sprite-pack' && actorDefs[0]?.getDebugExtra) {
          Object.assign(base, actorDefs[0].getDebugExtra(actors[0]));
        }
        return base;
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
        if (cAF) {
          pendingRafs.forEach((id) => safe(() => cAF(id)));
        }
        pendingRafs.clear();
        for (const a of actors) {
          a.flightId += 1;
          a.dragging = false;
          a.ballisticActive = false;
        }
        syncRootDragAttr();
        while (cleanups.length) {
          const fn = cleanups.pop();
          safe(fn);
        }
        for (const a of actors) {
          safe(() => a.view?.dispose?.());
          safe(() => a.el?.remove?.());
        }
        hostEl.classList?.remove?.('orca-prism-custom-mascot-stage');
      },
    };
  }

  function computePixelMetrics(sp) {
    const idleRows = sp.frames?.idle?.[0] || [];
    const gridH = idleRows.length || 12;
    const spriteH = gridH * sp.px;
    const oy = Math.max(2, CANVAS_H - spriteH - 6);
    let topRow = gridH - 1;
    let bottomRow = 0;
    let found = false;
    for (let ry = 0; ry < idleRows.length; ry++) {
      const row = idleRows[ry];
      let hasPx = false;
      for (let rx = 0; rx < row.length; rx++) {
        const ch = row[rx];
        if (ch !== '.' && ch !== ' ' && sp.palette[ch]) {
          hasPx = true;
          break;
        }
      }
      if (hasPx) {
        if (!found) {
          topRow = ry;
          found = true;
        }
        bottomRow = ry;
      }
    }
    if (!found) {
      return { topFromBottom: 42, bottomFromBottom: 6 };
    }
    return {
      topFromBottom: Math.max(12, CANVAS_H - (oy + topRow * sp.px)),
      bottomFromBottom: Math.max(2, CANVAS_H - (oy + (bottomRow + 1) * sp.px)),
    };
  }

  /* ==========================================================================
   * Tier L2: pixel-custom (JSON pixel species rendered on high-DPI <canvas>)
   * ========================================================================== */
  function mountPixelCustom(hostEl, cfg, options) {
    const doc = options.doc || hostEl?.ownerDocument || (typeof document !== 'undefined' ? document : null);
    if (!doc || !hostEl) return null;

    const rawList = Array.isArray(cfg.species) ? cfg.species.slice(0, 2) : [];
    const actorDefs = [];
    for (let i = 0; i < rawList.length; i++) {
      const sp = rawList[i];
      if (!validateCustomSpecies(sp).ok) continue;
      const normFrames = {};
      for (const st of VALID_STATES) {
        const list = normalizePixelFrameList(sp.frames?.[st]);
        if (list.length) normFrames[st] = list;
      }
      const normSpec = {
        id: String(sp.id || `custom-${i + 1}`),
        name: String(sp.name || sp.id || `Mascot ${i + 1}`),
        px: clamp(Number(sp.px || 3) || 3, 1, 8),
        fps: clamp(Number(sp.fps || 4) || 4, 1, 20),
        palette: { ...sp.palette },
        frames: normFrames,
      };
      actorDefs.push({
        id: normSpec.id,
        name: normSpec.name,
        spec: normSpec,
        metrics: computePixelMetrics(normSpec),
        supportsBlink: true,
        mountDom(actorEl, dpr) {
          const canvas = doc.createElement('canvas');
          canvas.className = 'orca-custom-mascot-canvas';
          canvas.width = Math.round(CANVAS_W * dpr);
          canvas.height = Math.round(CANVAS_H * dpr);
          actorEl.appendChild(canvas);
          const ctx = isFn(canvas.getContext) ? canvas.getContext('2d') : null;
          return {
            render(actor, st, _now, tickCount, flip, rimLight, streaming, reducedMotion) {
              const frames = normSpec.frames[st] || normSpec.frames.idle;
              const stepDiv = Math.max(1, Math.round(8 / normSpec.fps));
              const fIdx = reducedMotion ? 0 : Math.floor(tickCount / stepDiv) % frames.length;
              actor.frameIdx = fIdx;
              const rows = frames[fIdx] || frames[0];

              const rimQ = rimLight.active && rimLight.strength > 0.02 ? Math.round(rimLight.strength * 5) : 0;
              const rKey = `${st}|${fIdx}|${flip ? 1 : 0}|${rimQ}|${streaming ? 1 : 0}|${canvas.width}`;
              if (actor.lastRenderKey === rKey) return;
              actor.lastRenderKey = rKey;
              if (!ctx) return;

              safe(() => {
                ctx.save?.();
                ctx.setTransform?.(1, 0, 0, 1, 0, 0);
                ctx.clearRect?.(0, 0, canvas.width, canvas.height);
                ctx.scale?.(dpr, dpr);

                const px = normSpec.px;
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
                    const col = normSpec.palette[ch];
                    if (!col) continue;
                    let run = 1;
                    while (rx + run < row.length && row[rx + run] === ch) run += 1;
                    ctx.fillStyle = col;
                    ctx.fillRect?.(ox + rx * px, oy + ry * px, run * px, px);
                    rx += run - 1;
                  }
                }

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
                  const glowRgb = normSpec.palette.P || normSpec.palette.g || normSpec.palette.p || '#f472b6';
                  g.addColorStop(0, glowRgb);
                  g.addColorStop(1, 'rgba(0,0,0,0)');
                  ctx.globalAlpha = clamp(strength * 0.32, 0.08, 0.36);
                  ctx.fillStyle = g;
                  ctx.fillRect?.(0, 0, CANVAS_W, CANVAS_H);
                  ctx.globalAlpha = 1;
                }

                ctx.restore?.();
              });
            },
            dispose() {
              canvas.width = 0;
              canvas.height = 0;
            },
          };
        },
      });
    }
    if (!actorDefs.length) return null;
    return createCustomMascotStage(hostEl, 'pixel-custom', actorDefs, options);
  }

  /* ==========================================================================
   * Tier L3: sprite-pack (external PNG/SVG/WebP/GIF frame arrays or sprite sheets)
   * ========================================================================== */
  function mountSpritePack(hostEl, cfg, options) {
    const doc = options.doc || hostEl?.ownerDocument || (typeof document !== 'undefined' ? document : null);
    if (!doc || !hostEl) return null;
    if (!validateSpritePack(cfg).ok) return null;

    const rawActors = Array.isArray(cfg.actors)
      ? cfg.actors.slice(0, 4)
      : Array.isArray(cfg.species)
      ? cfg.species.slice(0, 4)
      : [cfg];

    const actorDefs = [];
    for (let i = 0; i < rawActors.length; i++) {
      const item = rawActors[i];
      if (!validateSpritePackActor(item).ok) continue;
      const states = {};
      for (const st of VALID_STATES) {
        const norm = normalizeSpriteState(item.states?.[st], item);
        if (norm) states[st] = norm;
      }
      if (!states.idle) continue;
      const idleSpec = states.idle;
      const spriteH = idleSpec.kind === 'frames' ? idleSpec.height : idleSpec.displayHeight;
      const actorId = String(item.id || (rawActors.length > 1 ? `sprite-mascot-${i + 1}` : 'sprite-mascot'));
      const actorName = String(item.name || item.id || `Sprite Mascot ${i + 1}`);
      const bobMode = item.bobMode || (actorId === 'great-one' ? 'levitate' : actorId === 'dream-messenger' ? 'still' : 'gentle');
      const glowCfg = item.glow && typeof item.glow === 'object'
        ? item.glow
        : actorId === 'dream-messenger'
        ? { kind: 'lantern-flame', cxPct: 74.2, cyPct: 32.9 }
        : actorId === 'great-one'
        ? { kind: 'great-one-aura', cxPct: 49.0, cyPct: 18.5 }
        : null;

      actorDefs.push({
        id: actorId,
        name: actorName,
        anchorFrac: typeof item.anchorFrac === 'number' ? item.anchorFrac : undefined,
        metrics: {
          topFromBottom: 6 + Math.round(spriteH * 0.86),
          bottomFromBottom: 6 + Math.round(spriteH * 0.08),
        },
        supportsBlink: false,
        getDebugExtra(actor) {
          const curSpec = states[actor.state] || states.idle;
          return {
            format: curSpec.kind,
            availableStates: Object.keys(states),
          };
        },
        mountDom(actorEl) {
          const imgEl = doc.createElement('img');
          imgEl.className = 'orca-custom-mascot-sprite';
          imgEl.setAttribute('alt', '');
          imgEl.setAttribute('draggable', 'false');
          imgEl.draggable = false;

          const sheetEl = doc.createElement('div');
          sheetEl.className = 'orca-custom-mascot-sheet';
          sheetEl.setAttribute('aria-hidden', 'true');

          let glowEl = null;
          if (glowCfg && glowCfg.kind) {
            actorEl.setAttribute('data-has-glow', glowCfg.kind);
            glowEl = doc.createElement('span');
            glowEl.className = glowCfg.kind === 'lantern-flame'
              ? 'orca-bb-mascot-glow orca-bb-lantern-glow'
              : 'orca-bb-mascot-glow orca-bb-great-one-glow';
            glowEl.setAttribute('data-glow-kind', glowCfg.kind);
            glowEl.setAttribute('data-orca-prism-owned', '1');
            glowEl.setAttribute('aria-hidden', 'true');
            const coreEl = doc.createElement('span');
            coreEl.className = 'orca-bb-mascot-glow-core';
            coreEl.setAttribute('aria-hidden', 'true');
            glowEl.appendChild(coreEl);
            actorEl.appendChild(glowEl);
          }

          actorEl.appendChild(imgEl);
          actorEl.appendChild(sheetEl);

          return {
            idleBob(now) {
              if (bobMode === 'levitate') {
                return Math.round(Math.sin(now * 0.0028 + i * 1.1) * 3 - 4);
              }
              if (bobMode === 'still') {
                return 0;
              }
              return Math.round(Math.sin(now * 0.004 + i * 1.4) * 1.3);
            },
            render(actor, rawState, now, _tickCount, flip, rimLight, streaming, reducedMotion) {
              const spec = states[rawState] || states.idle;
              const effectiveState = states[rawState] ? rawState : 'idle';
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
              const flipTransform = flip ? 'scaleX(-1)' : 'scaleX(1)';
              const baseContactShadow = !spec.pixelated ? 'drop-shadow(0 4px 6px rgba(0, 0, 0, 0.75))' : '';
              const rimGlow = rimLight.active && rimLight.strength > 0.02
                ? `${baseContactShadow ? `${baseContactShadow} ` : ''}drop-shadow(0 0 ${Math.round(4 + rimLight.strength * 8)}px var(--op-accent-glow, rgba(102, 157, 246, 0.55)))`
                : '';

              if (glowEl && glowEl.style) {
                const rawScale = doc?.documentElement?.style?.getPropertyValue?.('--orca-mascot-scale') || '';
                const parsedScale = parseFloat(rawScale);
                const ms = Number.isFinite(parsedScale) && parsedScale > 0.3 && parsedScale <= 1.25 ? parsedScale : 1;
                const sw = (spec.kind === 'frames' ? spec.width : spec.displayWidth) * ms;
                const sh = (spec.kind === 'frames' ? spec.height : spec.displayHeight) * ms;
                const cxPct = Number(glowCfg.cxPct ?? 50);
                const cyPct = Number(glowCfg.cyPct ?? 50);
                const effCx = flip ? 100 - cxPct : cxPct;
                const gx = (96 - sw) * 0.5 + sw * (effCx / 100);
                const gy = (84 - 6 - sh) + sh * (cyPct / 100);
                glowEl.style.left = `${gx.toFixed(1)}px`;
                glowEl.style.top = `${gy.toFixed(1)}px`;
              }

              const key = `${effectiveState}|${spec.kind}|${fIdx}|${flip ? 1 : 0}|${rimGlow}`;
              if (actor.lastRenderKey === key) return;
              actor.lastRenderKey = key;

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
            },
            dispose() {},
          };
        },
      });
    }

    if (!actorDefs.length) return null;
    return createCustomMascotStage(hostEl, 'sprite-pack', actorDefs, options);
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
