import { levelsState } from '../slabs/levels.js';
import { structBox } from './structure.js';
import { opInfo } from '../walls/walls.js';
import { S, visible } from '../../../core/document.js';
import { guardChange } from '../../../core/history.js';
import { XT } from '../../../core/xt.js';

/**
 * blocks/building/structure/struct-clash.js
 *
 * Collisions of load-bearing structure (columns, beams) with openings (doors, windows, shaped openings),
 * ventilation shafts and other columns. A column cannot stand in a window and a beam cannot cross a door head:
 * edits that create such a clash are rolled back (structGuard, called by changed()), the placement commands
 * refuse the point, and clashes found in older projects are reported by the model checks.
 */







const TOL = 2; // mm: touching is fine, penetration is not

/** Plan footprint and height range of an element that a structural member must not intersect, or null. */
function obstacleBox(e) {
  if (e.type === 'door' || e.type === 'window' || e.type === 'opening') {
    const I = opInfo(e);
    if (!I) return null;
    const s = +e.sill || 0;
    // a door also needs its frame head above the leaf (+30 mm); window / opening sizes are rough openings
    return { poly: I.rect, z0: s, z1: s + +e.h + (e.type === 'door' ? 30 : 0) };
  }
  if (e.type === 'vshaft' && XT.vshaft.sample) return { poly: XT.vshaft.sample(e), z0: -1e6, z1: 1e6 };
  if (e.type === 'col' || e.type === 'beam') return structBox(e);
  return null;
}
const KIND = {
  door: 'дверью',
  window: 'окном',
  opening: 'проёмом',
  vshaft: 'вентшахтой',
  col: 'колонной',
  beam: 'ригелем'
};
/** SAT overlap of two convex polygons (P points); returns the penetration depth, mm. */
function overlap(A, B) {
  let best = Infinity;
  for (const poly of [A, B])
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i],
        b = poly[(i + 1) % poly.length];
      let nx = -(b.y - a.y),
        ny = b.x - a.x;
      const l = Math.hypot(nx, ny);
      if (l < 1e-9) continue;
      nx /= l;
      ny /= l;
      const pr = q => q.map(p => p.x * nx + p.y * ny);
      const pa = pr(A),
        pb = pr(B);
      const o = Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb));
      if (o <= 0) return 0;
      best = Math.min(best, o);
    }
  return best;
}
/** Clash of structural element s with element o: null or a message. */
function clashOf(s, o) {
  if (s === o || s.id === o.id) return null;
  if (s.type === 'beam' && (o.type === 'col' || o.type === 'beam')) return null; // beams rest on columns and on each other
  if (s.type === 'col' && o.type === 'beam') return null;
  const A = structBox(s),
    B = obstacleBox(o);
  if (!A || !B) return null;
  if (Math.min(A.z1, B.z1) - Math.max(A.z0, B.z0) <= TOL) return null;
  if (overlap(A.poly, B.poly) <= TOL) return null;
  return `${s.type === 'col' ? 'Колонна' : 'Ригель'} №${s.id} пересекается с ${KIND[o.type] || o.type} №${o.id}`;
}
/** All clashes on the current level: [{ a, b, key, msg }]. */
function structClashes(ents = S.ents) {
  const out = [];
  const st = ents.filter(e => (e.type === 'col' || e.type === 'beam') && visible(e));
  if (!st.length) return out;
  const obs = ents.filter(e => KIND[e.type] && visible(e));
  for (const s of st)
    for (const o of obs) {
      if ((o.type === 'col' || o.type === 'beam') && o.id < s.id && (o.type === s.type || o.type === 'col')) continue; // each pair once
      const msg = clashOf(s, o);
      if (msg) out.push({ a: s, b: o, key: s.id + ':' + o.id, msg });
    }
  return out;
}
/** Placement check for commands: the first clash of a not yet added element with the model, or null. */
export function clashOfNew(e) {
  const t = { ...e, id: -1 };
  for (const o of S.ents) {
    if (!KIND[o.type] || !visible(o)) continue;
    const m = clashOf(t, o);
    if (m) return m.replace('№-1 ', '');
  }
  return null;
}
/** Doors, windows and openings being placed: clash with existing structure, or null. */
function openingClash(o) {
  const t = { ...o, id: -1 };
  for (const s of S.ents)
    if ((s.type === 'col' || s.type === 'beam') && visible(s) && clashOf(s, t))
      return clashOf(s, t).replace(' №-1', '');
  return null;
}

const G = { keys: new Set(), sig: new Map(), gen: -1, top: null };
const sigOf = e => JSON.stringify(e);
/**
 * Called by changed() before the change is accepted. Returns a message when the change created a new clash
 * involving an element that was modified by this change (so older clashes and level switches do not block);
 * the caller then rolls the change back.
 */
function structGuard(undoTop) {
  const cur = structClashes();
  const keys = new Set(cur.map(c => c.key));
  const fresh = levelsState.LVGEN !== G.gen || undoTop === G.top;
  let msg = null;
  if (!fresh)
    for (const c of cur) {
      if (G.keys.has(c.key)) continue;
      const host = e => e.host && S.ents.find(w => w.id === e.host);
      const touched = [c.a, c.b].some(
        e => G.sig.get(e.id) !== sigOf(e) || (host(e) && G.sig.get(e.host) !== sigOf(host(e)))
      );
      if (touched) {
        msg = c.msg + ' — так не бывает, изменение отменено.';
        break;
      }
    }
  if (msg) return msg;
  G.keys = keys;
  G.sig = new Map(S.ents.filter(e => KIND[e.type] || e.type === 'wall').map(e => [e.id, sigOf(e)]));
  G.gen = levelsState.LVGEN;
  G.top = undoTop;
  return null;
}
/** Model check: clashes left in the project (older files). */
export function structClashIssues(add_) {
  for (const c of structClashes()) add_(c.a, 'bad', c.msg + '. Сместите элемент.', c.a.p || c.a.a);
}

guardChange(structGuard);

