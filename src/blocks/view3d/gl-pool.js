/**
 * view3d/gl-pool.js
 *
 * Registry of the WebGL renderers of the page. Every context costs video and system memory (on iOS Safari a tab that
 * holds several is thrown out and reloaded), so the auxiliary renderers (object window, panel, wall pie, sheets,
 * thumbnails) are created through this pool and given back when their canvas is no longer shown: the pool releases
 * the context (forceContextLoss) and tells the owner, who builds a new one on the next use. The main 3D view is
 * registered as `keep`. The pool also fixes the pixel ratio policy of the phone and handles a lost context.
 */
import { HAS3 } from '../../core/env.js';

/** @typedef {{kind:string, keep:boolean, idle:number, t:number, onRelease:(Function|null), onLost:(Function|null), onRestored:(Function|null), lost:boolean}} GlRec */

/** @type {Map<object, GlRec>} renderer → record */
const POOL = new Map();
let sweepT = null;
/** Mutable state of this module that other modules read or change. */
const glState = {
  /** how many contexts were lost by the browser (a counter for the tests and the diagnostics) */
  lostCount: 0,
  /** how many auxiliary renderers the pool has released */
  released: 0,
  /** pixel ratio ceiling of the main view set by the size of the scene (null = the device rule only) */
  fit: null
};

/** True on a phone (<html data-form="phone"). */
function glPhone() {
  const de = typeof document !== 'undefined' ? document.documentElement : null;
  return !!(de && de.dataset && de.dataset.form === 'phone');
}

/**
 * The pixel ratio for a renderer: the device ratio under a ceiling. A phone never goes above 1.5 for the main view
 * and 1 for the auxiliary ones (small previews), a computer keeps `cap` (2 by default).
 * @param {number} [cap] ceiling on a computer
 * @param {boolean} [aux] an auxiliary (small) view
 * @returns {number}
 */
export function glRatio(cap = 2, aux = false) {
  const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
  if (!glPhone()) return Math.min(cap, dpr);
  return Math.min(aux ? 1 : 1.5, cap, dpr);
}

/**
 * Pixel ratio of the main view for the size of the scene: a big scene on a phone gets a lower ratio (the canvas
 * buffers and the fill rate shrink by the square of it). A computer is not touched.
 * @param {number} triangles triangles drawn in a frame (renderer.info.render.triangles) or the estimate of the scene
 * @returns {number} the ceiling for the main view (a number) or 0 when the device rule applies
 */
export function glSceneRatio(triangles) {
  if (!glPhone()) return 0;
  if (triangles > 1500000) return 1;
  if (triangles > 600000) return 1.25;
  return 0;
}

/**
 * Registers an existing renderer in the pool and hangs the context-loss handlers on its canvas.
 * @param {object} r THREE.WebGLRenderer
 * @param {string} kind a name for the diagnostics ('main', 'object', 'panel', 'pie', 'sheet', 'thumb', 'ar')
 * @param {{keep?:boolean, idle?:number, onRelease?:Function, onLost?:Function, onRestored?:Function}} [o] keep — never
 *   released by the sweep; idle — ms hidden before the release (8000); onRelease(r) — the owner forgets the renderer;
 *   onLost / onRestored — the owner's reaction to the browser dropping and returning the context
 * @returns {object} the same renderer
 */
export function glRegister(r, kind, o = {}) {
  if (!r) return r;
  const rec = {
    kind,
    keep: !!o.keep,
    idle: o.idle || 8000,
    t: Date.now(),
    onRelease: o.onRelease || null,
    onLost: o.onLost || null,
    onRestored: o.onRestored || null,
    lost: false
  };
  POOL.set(r, rec);
  try {
    r.domElement.addEventListener('webglcontextlost', ev => {
      ev.preventDefault();
      // a context the pool itself gave back is not a loss
      if (!POOL.has(r)) return;
      rec.lost = true;
      glState.lostCount++;
      if (rec.onLost) rec.onLost(r);
    });
    r.domElement.addEventListener('webglcontextrestored', () => {
      rec.lost = false;
      if (rec.onRestored) rec.onRestored(r);
    });
  } catch (_) {
    /* a canvas without events (tests) */
  }
  if (!rec.keep && sweepT == null && typeof setInterval === 'function') {
    sweepT = setInterval(glSweep, 3000);
    if (sweepT && sweepT.unref) sweepT.unref();
  }
  return r;
}

/**
 * Creates an auxiliary renderer through the pool. Returns null when the browser refuses a context.
 * @param {string} kind name for the diagnostics
 * @param {object} params THREE.WebGLRenderer parameters
 * @param {object} [o] see glRegister; `ratio` — the pixel ratio ceiling on a computer (2), `aux` — a small preview
 * @returns {object|null} THREE.WebGLRenderer
 */
export function glCreate(kind, params, o = {}) {
  if (!HAS3()) return null;
  let r = null;
  try {
    r = new THREE.WebGLRenderer(params);
  } catch (err) {
    try {
      r = new THREE.WebGLRenderer({ ...params, antialias: false });
    } catch (err2) {
      return null;
    }
  }
  r.setPixelRatio(glRatio(o.ratio || 2, o.aux !== false));
  return glRegister(r, kind, o);
}

/**
 * Marks a renderer as in use now (for the ones whose canvas is never shown: sheets, thumbnails).
 * @param {object} r renderer
 */
export function glTouch(r) {
  const rec = POOL.get(r);
  if (rec) rec.t = Date.now();
}

/**
 * Releases a renderer: frees its buffers, drops the context, removes the canvas and tells the owner.
 * @param {object} r renderer
 */
export function glRelease(r) {
  const rec = POOL.get(r);
  if (!rec) return;
  POOL.delete(r);
  try {
    r.dispose();
    if (typeof r.forceContextLoss === 'function') r.forceContextLoss();
    const el = r.domElement;
    if (el && el.parentNode) el.parentNode.removeChild(el);
  } catch (_) {
    /* already gone */
  }
  glState.released++;
  if (rec.onRelease) rec.onRelease(r);
}

/** True when the canvas of a renderer is on screen (in the page, not under a hidden window). */
function shown(r) {
  const el = r.domElement;
  try {
    return !!(el && el.isConnected && el.getClientRects().length > 0);
  } catch (_) {
    return true;
  }
}

/**
 * One pass of the pool: an auxiliary renderer that has not been on screen or in use for its idle time is released.
 * @param {number} [now] time, ms (for the tests)
 * @returns {number} how many renderers were released
 */
export function glSweep(now = Date.now()) {
  let n = 0;
  for (const [r, rec] of [...POOL]) {
    if (rec.keep) continue;
    if (shown(r)) {
      rec.t = now;
      continue;
    }
    if (now - rec.t >= rec.idle) {
      glRelease(r);
      n++;
    }
  }
  return n;
}

/**
 * The live contexts of the pool, for the diagnostics and the tests.
 * @returns {{live:number, kinds:Object<string,number>, lostCount:number, released:number}}
 */
export function glStats() {
  const kinds = {};
  for (const [, rec] of POOL) kinds[rec.kind] = (kinds[rec.kind] || 0) + 1;
  return { live: POOL.size, kinds, lostCount: glState.lostCount, released: glState.released };
}
