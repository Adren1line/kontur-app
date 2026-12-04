/**
 * blocks/plumbing/manifold-arm
 *
 * Models of the armature of the collector node (type mfarm of the model library): the leak-protection electric ball valve and the controller and sensor Neptun,
 * and the parts of the inlet chain (check valve, strainers, water meter, pump, pressure gauge, air vent, safety valve). A model replaces the procedural graphics of
 * the part; the layout, ports, checks and the bill of materials stay in manifold.js and do not depend on the model being loaded: the length of an in-line part comes
 * from the record of the database (meta.len), not from the geometry.
 */
import { libModel, libModelPut, libModelReady, libModelsOf } from '../catalog/index.js';
import { cross3, norm3 } from './mixers.js';

/** Kinds that sit in the run with two ports (the model is as long as the part, its flow along the run). */
const MFARM_2 = ['evalve', 'meter', 'pump', 'flush', 'filter', 'check'];
/** Kinds that stand on a branch of the run with one port (a plain pipe piece carries the model). */
const MFARM_1 = ['gauge', 'air', 'safety'];
/** The smallest and the largest stretch of a model to the thread of the line. */
const MFARM_SC = [0.6, 1.7];
/** Records of the models of one kind of armature. */
const armRecsOf = kind => libModelsOf('plumbing', 'mfarm').filter(r => r.meta && r.meta.kind === kind);

/** Part of the 3D key of the node: which armature models are loaded (the node is rebuilt when one arrives). */
export function mfArmKey() {
  return libModelsOf('plumbing', 'mfarm')
    .map(r => (libModelReady(r.id) ? 1 : 0))
    .join('');
}
/**
 * The model of an in-line part of a kind for a line of the pipe radius r: { rec, s (stretch), len (port to port, mm) } or null.
 * The record with the thread nearest to the line is taken (dnr — radius by thread), a model of another thread is stretched evenly to the radius of the line.
 */
export function mfArmGeo(kind, r, dnr) {
  if (!MFARM_2.includes(kind)) return null;
  let best = null,
    bd = 1e9;
  for (const rec of armRecsOf(kind)) {
    const rm = dnr[rec.meta.thr] || r;
    if (Math.abs(rm - r) < bd) {
      bd = Math.abs(rm - r);
      best = { rec, rm };
    }
  }
  if (!best || !(best.rec.meta.len > 0)) return null;
  const s = best.rec.meta.fixed ? 1 : Math.max(MFARM_SC[0], Math.min(MFARM_SC[1], r / best.rm));
  return { rec: best.rec, s, len: Math.round(best.rec.meta.len * s * 10) / 10 };
}
/** The record of the model of a one-port kind (pressure gauge, air vent, safety valve) or null. */
function armOne(kind) {
  return MFARM_1.includes(kind) ? armRecsOf(kind)[0] || null : null;
}
/**
 * Puts the model of the part of the item it of the chain (it.k.k, the start A, the direction d, the length, the radius, the top it.tp, the front it.br); returns
 * false when the kind has no model or it is not loaded (the plain stub is drawn then). carrier() draws the piece of the run that carries a one-port part.
 * up — the direction of the top of the part in the node frame; vert — the run is vertical.
 */
export function mfPutArm(mb, it, up, front, vert, dnr, carrier) {
  const kind = it.k.k;
  const A = it.A,
    d = it.d;
  const G2 = mfArmGeo(kind, it.r, dnr);
  if (G2) {
    const m = libModel(G2.rec.id);
    if (!m) return false;
    // a strainer hangs from the run: on a vertical run its top is turned away from the room, so that it hangs towards the room
    const Z = G2.rec.meta.hang && vert ? [-up[0], -up[1], -up[2]] : up,
      X = d,
      Y = cross3(Z, X),
      s = G2.s;
    libModelPut(mb, m, ['body'], (x, y, z) => [0, 1, 2].map(i => A[i] + (X[i] * x + Y[i] * y + Z[i] * z) * s));
    return true;
  }
  const rec = armOne(kind);
  if (!rec) return false;
  const m = libModel(rec.id);
  if (!m) return false;
  // one port at the middle of the piece, the stem along the top, the face (or the outlet) to the room, a vertical run — along it
  const Z = up,
    R = vert ? d : front;
  const k = R[0] * Z[0] + R[1] * Z[1] + R[2] * Z[2];
  const Y = norm3([R[0] - Z[0] * k, R[1] - Z[1] * k, R[2] - Z[2] * k]),
    X = cross3(Y, Z),
    P = [0, 1, 2].map(i => A[i] + d[i] * (it.len / 2));
  carrier();
  libModelPut(mb, m, ['body'], (x, y, z) => [0, 1, 2].map(i => P[i] + X[i] * x + Y[i] * y + Z[i] * z));
  return true;
}
/** Record of the leak-protection controller (the module of Neptun Base): { rec, w, h, d } or null. */
function mfCtrlRec() {
  const rec = libModelsOf('plumbing', 'mfarm').find(r => r.meta && r.meta.kind === 'ctrl');
  return rec ? { rec, w: rec.meta.w, h: rec.meta.h, d: rec.meta.d } : null;
}
/** Size of the controller of a kind ck for the layout (width, height, depth, mm): the model of the leak module, the plain box sizes otherwise. */
export function mfCtrlSize(ck) {
  const c = ck === 'leak' ? mfCtrlRec() : null;
  return c ? [c.w, c.h, c.d] : [ck === 'leak' ? 170 : ck === 'wc' ? 260 : 300, ck === 'leak' ? 120 : 90, 55];
}
/**
 * Puts the leak module on the wall: the model with the back plane on y = wy, the middle of the back at C[0], the box of the module centred at C[2]; false while
 * it is not loaded.
 */
export function mfPutCtrl(mb, it) {
  const c = mfCtrlRec(),
    m = c && libModel(c.rec.id);
  if (!m) return false;
  libModelPut(mb, m, ['body'], (x, y, z) => [it.C[0] + x, it.wy + y, it.C[2] - it.H / 2 + z]);
  return true;
}
/** Record of the leak sensor (lies on the floor) or null. */
function armSensRec() {
  return libModelsOf('plumbing', 'mfarm').find(r => r.meta && r.meta.kind === 'leaksens') || null;
}
/** Place of the leak sensor of a node with the leak module: { p (the middle of the bottom on the floor), w, d } — under the node, in front of the wall; null without a record. */
function mfSensAt(g) {
  const r = armSensRec();
  if (!r) return null;
  return { p: [(g.xMin + g.xMax) / 2, 70 + r.meta.d / 2, 0], w: r.meta.w, d: r.meta.d };
}
/** Puts the leak sensor on the floor (false while not loaded). */
export function mfPutSens(mb, g) {
  const a = mfSensAt(g),
    r = armSensRec(),
    m = a && libModel(r.id);
  if (!m) return false;
  libModelPut(mb, m, ['body'], (x, y, z) => [a.p[0] + x, a.p[1] + y, a.p[2] + z]);
  return true;
}
