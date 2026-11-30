import { ASSETS } from './assets.js';

/**
 * core/skins.js
 *
 * User models in place of the built-in graphics of factory items ("свои модели изделий"). A module declares a slot —
 * a part it draws itself (a socket mechanism, a frame, a mixer, a glass hinge…): the local frame of the part, its
 * envelope, how a model is seated in it and the connection anchors of the factory part. The user assigns a catalogue
 * model (made in the converter, with its anchors) to a slot; the module then draws that model in the same frame, and
 * everything else — the frame choice, the block layout, the wires and pipes, the specification — stays factory.
 *
 * Seating: a model whose anchor kinds match the anchors of the slot is seated by them (the model anchor comes to the
 * factory connection point); otherwise by its bounding box, as the slot says (centre / back face / bottom).
 * The assignment is local: it is kept in this browser, next to the model library.
 */


/** id → { id, grp, n, env: [w, d, h], align: { x, y, z }, anchors: [{ k, n, p: [x, y, z] }], hint, axis } */
export const SKIN_SLOTS = new Map();
/** lazy — declares the slots that depend on the project (user mixer models) when one is first asked for. */
export const skinsState = { map: {}, ver: 0, name: 'Своя серия', lazy: null };
const skinSlotOf = id => SKIN_SLOTS.get(id) || (skinsState.lazy && skinsState.lazy(id)) || null;
const SKIN_LS = 'kontur.skins';
const skinCache = new Map();

/** Declares a slot. align: x 'c'|'min'|'max', y 'c'|'back'|'front', z 'c'|'b'|'t' — which face of the model box sits at the origin. */
export function skinSlot(id, def) {
  SKIN_SLOTS.set(id, {
    id,
    env: [100, 100, 100],
    align: { x: 'c', y: 'back', z: 'c' },
    anchors: [],
    axis: 'y',
    ...def
  });
}
export function skinsLoad() {
  try {
    const o = JSON.parse(localStorage.getItem(SKIN_LS) || 'null');
    if (o && o.map) {
      skinsState.map = o.map;
      skinsState.name = o.name || skinsState.name;
    }
  } catch (_) {
    /* no storage: nothing assigned */
  }
  skinsState.ver++;
}
function skinsSave() {
  try {
    localStorage.setItem(SKIN_LS, JSON.stringify({ map: skinsState.map, name: skinsState.name }));
  } catch (_) {
    /* private mode: lives until the page closes */
  }
}
/** The assignment of a slot with its model present, or null. */
export function skinGet(id) {
  const s = skinsState.map[id];
  return s && s.asset && ASSETS.has(s.asset) ? s : null;
}
/** Assigns (entry: { asset, rot, flip, scale, dx, dy, dz, tint, by }) or clears (null) a slot. */
export function skinSet(id, entry) {
  if (entry && entry.asset) skinsState.map[id] = { rot: 0, scale: 1, dx: 0, dy: 0, dz: 0, ...entry };
  else delete skinsState.map[id];
  skinsState.ver++;
  skinCache.clear();
  skinsSave();
}
export function skinsName(n) {
  if (n != null) {
    skinsState.name = String(n).trim() || 'Своя серия';
    skinsState.ver++;
    skinsSave();
  }
  return skinsState.name;
}
/** Slots that have a model assigned: [[id, entry]]. */
const skinsUsed = () => Object.keys(skinsState.map).filter(id => skinGet(id));

/** The transform of a model into the frame of its slot: p → [x, y, z]. */
function skinXf(slot, s, a) {
  const ax = slot.axis === 'z' ? 'z' : 'y';
  const r = ((s.rot || 0) * Math.PI) / 180,
    c = Math.cos(r),
    sn = Math.sin(r);
  const k = +s.scale > 0 ? +s.scale : 1;
  const fl = s.flip ? -1 : 1;
  // rotation about the mounting axis (the wall normal or the vertical), a mirror, the scale
  const lin =
    ax === 'y'
      ? (x, y, z) => [(x * fl * c + z * sn) * k, y * k, (-x * fl * sn + z * c) * k]
      : (x, y, z) => [(x * fl * c - y * sn) * k, (x * fl * sn + y * c) * k, z * k];
  // seat: by the anchors when the kinds match, else by the box
  let off = null;
  const want = slot.anchors || [];
  if (s.by !== 'bbox' && want.length && a.ports && a.ports.length) {
    const pairs = [];
    const used = new Set();
    for (const w of want) {
      const i = a.ports.findIndex((q, j) => !used.has(j) && q.k === w.k);
      if (i >= 0) {
        used.add(i);
        pairs.push([w.p, lin(a.ports[i].x || 0, a.ports[i].y || 0, a.ports[i].z || 0)]);
      }
    }
    if (pairs.length) {
      off = [0, 0, 0];
      for (const [w, q] of pairs) for (let i = 0; i < 3; i++) off[i] += (w[i] - q[i]) / pairs.length;
    }
  }
  if (!off) {
    const mn = [Infinity, Infinity, Infinity],
      mx = [-Infinity, -Infinity, -Infinity];
    const b = a.bbox || { min: [0, 0, 0], max: [0, 0, 0] };
    for (const X of [b.min[0], b.max[0]])
      for (const Y of [b.min[1], b.max[1]])
        for (const Z of [b.min[2], b.max[2]]) {
          const q = lin(X, Y, Z);
          for (let i = 0; i < 3; i++) {
            mn[i] = Math.min(mn[i], q[i]);
            mx[i] = Math.max(mx[i], q[i]);
          }
        }
    const al = slot.align || {};
    const pick = (i, m) =>
      m === 'c' ? (mn[i] + mx[i]) / 2 : m === 'min' || m === 'front' || m === 'b' ? mn[i] : mx[i];
    off = [-pick(0, al.x || 'c'), -pick(1, al.y || 'back'), -pick(2, al.z || 'c')];
  }
  const d = [+s.dx || 0, +s.dy || 0, +s.dz || 0];
  return (x, y, z) => {
    const q = lin(x, y, z);
    return [q[0] + off[0] + d[0], q[1] + off[1] + d[1], q[2] + off[2] + d[2]];
  };
}
const skinLum = c => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
function skinHex(h) {
  const n = parseInt(String(h).replace('#', ''), 16) || 0;
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
/**
 * Meshes of the model of a slot in the slot frame: [{ pos, color, op }], or null when nothing is assigned.
 * col — the colour of the factory part (mechanism, frame, metal finish): used when the assignment asks to tint.
 */
function skinMeshes(id, col) {
  const s = skinGet(id),
    slot = skinSlotOf(id);
  if (!s || !slot) return null;
  const key = id + '|' + (s.tint && col ? col : '');
  if (skinCache.has(key)) return skinCache.get(key);
  const a = ASSETS.get(s.asset);
  const xf = skinXf(slot, s, a);
  const tint = s.tint && col ? (Array.isArray(col) ? col : skinHex(col)) : null;
  let top = 0;
  if (tint) for (const m of a.meshes) top = Math.max(top, skinLum(m.color || [0.8, 0.8, 0.8]));
  const out = a.meshes.map(m => {
    const p = m.pos,
      pos = new Float32Array(p.length);
    for (let i = 0; i < p.length; i += 3) {
      const q = xf(p[i], p[i + 1], p[i + 2]);
      pos[i] = q[0];
      pos[i + 1] = q[1];
      pos[i + 2] = q[2];
    }
    if (s.flip)
      // a mirror turns the triangles inside out
      for (let i = 0; i < pos.length; i += 9)
        for (let j = 0; j < 3; j++) {
          const t = pos[i + 3 + j];
          pos[i + 3 + j] = pos[i + 6 + j];
          pos[i + 6 + j] = t;
        }
    let color = m.color || [0.8, 0.8, 0.8];
    if (tint) {
      // keep the light-and-dark of the model, take the hue of the factory part
      const f = 0.55 + 0.45 * (top > 0 ? skinLum(color) / top : 1);
      color = [tint[0] * f, tint[1] * f, tint[2] * f];
    }
    return { pos, color, op: m.op ?? 1 };
  });
  skinCache.set(key, out);
  return out;
}
/**
 * Draws the model of a slot into a mesh builder: map(x, y, z) takes slot coordinates to the coordinates of the
 * builder. Returns false when the slot has no model (the caller then draws the factory part).
 */
export function skinPut(mb, id, map, tag, col) {
  const ms = skinMeshes(id, col);
  if (!ms) return false;
  if (tag != null) mb.tag(tag);
  // through the builder, triangle by triangle: its own transform (the frame of the element) applies
  for (const m of ms) {
    const p = m.pos;
    const at = i => (map ? map(p[i], p[i + 1], p[i + 2]) : [p[i], p[i + 1], p[i + 2]]);
    for (let i = 0; i + 8 < p.length; i += 9) mb.tri3(m.color, at(i), at(i + 3), at(i + 6), m.op);
  }
  return true;
}
/**
 * Anchors of the model of a slot, in the slot frame: [{ k, n, d, p: [x, y, z] }]; kind — only these kinds.
 * The factory part takes its connection points from here when the model has them.
 */
export function skinAnchors(id, kind) {
  const s = skinGet(id),
    slot = skinSlotOf(id);
  if (!s || !slot) return [];
  const a = ASSETS.get(s.asset);
  if (!a.ports || !a.ports.length) return [];
  const xf = skinXf(slot, s, a);
  return a.ports
    .filter(q => !kind || q.k === kind)
    .map(q => ({ k: q.k, n: q.n || '', d: q.d || 0, p: xf(q.x || 0, q.y || 0, q.z || 0) }));
}
/** The size of the seated model against the envelope of the slot: { size: [w, d, h], fit } — fit is the scale that would fill the envelope. */
export function skinFit(id, entry) {
  const slot = skinSlotOf(id),
    a = entry && ASSETS.get(entry.asset);
  if (!slot || !a || !a.bbox) return null;
  const xf = skinXf(slot, { ...entry, scale: 1, dx: 0, dy: 0, dz: 0, by: 'bbox' }, a);
  const mn = [Infinity, Infinity, Infinity],
    mx = [-Infinity, -Infinity, -Infinity];
  for (const X of [a.bbox.min[0], a.bbox.max[0]])
    for (const Y of [a.bbox.min[1], a.bbox.max[1]])
      for (const Z of [a.bbox.min[2], a.bbox.max[2]]) {
        const q = xf(X, Y, Z);
        for (let i = 0; i < 3; i++) {
          mn[i] = Math.min(mn[i], q[i]);
          mx[i] = Math.max(mx[i], q[i]);
        }
      }
  const size = [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]];
  // the face of the part decides: width and height for a wall item, the footprint for a floor item
  const ia = slot.axis === 'z' ? [0, 1] : [0, 2];
  const fit = Math.min(...ia.map(i => (size[i] > 0.01 ? slot.env[i] / size[i] : 1)));
  return { size, fit };
}

