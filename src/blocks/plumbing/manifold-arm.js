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
const MFARM_2 = [
  'evalve',
  'meter',
  'pump',
  'flush',
  'filter',
  'check',
  'ball',
  'ballbf',
  'flag',
  'ballam',
  'balance',
  'tvalve',
  'tvbal',
  'mix3',
  'tmix',
  'reducer',
  'american',
  'nipple',
  'coupling',
  'reduce',
  'adapter',
  'flowm',
  'pipe'
];
/** Kinds that stand on a branch of the run with one port: a ready tee of the thread of the line carries the model (gauge, thermometer, air vent), a tee3 kind (drain) is the tee with the model on its branch. */
const MFARM_1 = ['gauge', 'air', 'thermo', 'drain', 'sgroup'];
/** Kinds that end the run with one model: the inlet is at the start of the part, the outlet looks aside (the safety valve). */
const MFARM_E = ['safety', 'cap', 'endgrp'];
/** Types of the records of the library that draw the kinds of the node (the record names the kind in meta.as; the records of mfarm in meta.kind). */
const MFARM_TYPES = ['mfarm', 'mfvlv', 'mfrdc', 'mfpmp', 'mftnk', 'mffit', 'mffil', 'mfmtr', 'mfend'];
/** The smallest and the largest stretch of a model to the thread of the line. */
const MFARM_SC = [0.6, 1.7];
/** Records of the models of one kind of armature (any type of the library that names the kind: meta.as, for mfarm also meta.kind). */
const armRecsOf = kind0 => {
  // the thermostatic valve with a preset is drawn by the model of the thermostatic valve
  const kind = kind0 === 'tvbal' ? 'tvalve' : kind0;
  return MFARM_TYPES.flatMap(t => libModelsOf('plumbing', t)).filter(
    r => r.meta && (r.meta.as === kind || (r.type === 'mfarm' && r.meta.kind === kind))
  );
};
/** The thread of a record (the thread of the whole part, else of its first port). */
const armThr = r => r.meta.thr || (r.meta.tp && r.meta.tp.a) || null;
/**
 * True when a kind of the node has a card of its own in the catalogue of the constructor: a model of the library (not of the chain-only type mfarm) names it, so the
 * generated position of the kind is not offered any more (the old projects keep the kind, its graphics is the model).
 */
export const mfArmCard = kind =>
  kind === 'vessel' || kind === 'tank'
    ? libModelsOf('plumbing', 'mftnk').some(r => r.meta && r.meta.vol)
    : armRecsOf(kind).some(r => r.type !== 'mfarm');

/** Part of the 3D key of the node: which armature models are loaded (the node is rebuilt when one arrives). */
export function mfArmKey() {
  return MFARM_TYPES.flatMap(t => libModelsOf('plumbing', t))
    .filter(r => r.meta && (r.meta.as || r.type === 'mfarm'))
    .map(r => (libModelReady(r.id) ? 1 : 0))
    .join('');
}
/**
 * The record of a kind for a line of the pipe radius r: the one with the thread nearest to the line (dnr — radius by thread); a record that is told for the hot or
 * the cold line only (meta.hot) is taken by hot. A reducer (r2 — the radius of its second thread) is taken by the pair of the threads of its ends, either way round
 * (flip — the record is turned end for end); a pair that is further than 4 mm from the wanted one has no model.
 */
function armPick(kind, r, dnr, hot, r2) {
  let best = null,
    bd = 1e9;
  for (const rec of armRecsOf(kind)) {
    if (rec.meta.hot != null && !!rec.meta.hot !== !!hot) continue;
    if (kind === 'reduce') {
      const ta = rec.meta.tp || {},
        ra = dnr[ta.a],
        rb = dnr[ta.b];
      if (!ra || !rb || !r2) continue;
      const d1 = Math.abs(ra - r) + Math.abs(rb - r2),
        d2 = Math.abs(rb - r) + Math.abs(ra - r2);
      const d = Math.min(d1, d2);
      if (d < bd && d <= 4) {
        bd = d;
        best = { rec, rm: r, flip: d2 < d1 };
      }
      continue;
    }
    const rm = dnr[armThr(rec)] || r;
    if (Math.abs(rm - r) < bd) {
      bd = Math.abs(rm - r);
      best = { rec, rm };
    }
  }
  return best;
}
/**
 * The model of an in-line part of a kind for a line of the pipe radius r: { rec, s (stretch), len (port to port, mm), flip } or null (r2 — the radius of the second thread of a reducer).
 * The record with the thread nearest to the line is taken, a model of another thread is stretched evenly to the radius of the line.
 * A branch kind (gauge, air vent, thermometer, drain) takes the length of the ready tee that carries its model; an elbow gives its arm.
 */
export function mfArmGeo(kind, r, dnr, hot, r2, mid) {
  // mo1: a pump of the chosen size (the property «Типоразмер»: the id of the record of the library) is drawn by its own model, as it is (not stretched to the line)
  if (kind === 'pump' && mid) {
    const rec = libModelsOf('plumbing', 'mfpmp').find(q => q.id === mid && q.meta && q.meta.kind === 'pump');
    if (rec && rec.meta.len > 0) return { rec, s: 1, len: rec.meta.len, flip: false };
  }
  const k2 = MFARM_2.includes(kind),
    k1 = MFARM_1.includes(kind) || MFARM_E.includes(kind);
  if (!k2 && !k1 && kind !== 'elbow' && kind !== 'tee') return null;
  const best = armPick(kind === 'tee' || kind === 'drain' || MFARM_1.includes(kind) ? 'tee' : kind, r, dnr, hot, r2);
  if (!best) return null;
  const m = best.rec.meta,
    len = kind === 'elbow' ? m.arm : m.len;
  if (!(len > 0)) return null;
  const s = m.fixed || kind === 'pipe' ? 1 : Math.max(MFARM_SC[0], Math.min(MFARM_SC[1], r / best.rm));
  return { rec: best.rec, s, len: Math.round(len * s * 10) / 10, flip: !!best.flip };
}
/** The distance of the branch end of the tee model of the line from the axis of the run (the arm of the branch), mm, or 0 without a model. */
export function mfTeeArm(r, dnr) {
  const G = mfArmGeo('tee', r, dnr);
  const c = G && G.rec.ports.find(q => q.id === 'c');
  if (!c) return 0;
  const a = G.rec.ports[0].p,
    b = G.rec.ports[1].p;
  const f = norm3([b[0] - a[0], b[1] - a[1], b[2] - a[2]]),
    v = [c.p[0] - a[0], c.p[1] - a[1], c.p[2] - a[2]],
    k = v[0] * f[0] + v[1] * f[1] + v[2] * f[2];
  return Math.round(Math.hypot(v[0] - f[0] * k, v[1] - f[1] * k, v[2] - f[2] * k) * G.s * 10) / 10;
}
/** The pumps of the library for the property «Типоразмер» of a pump: [{ id, sz (thread or bore · length from port to port), label }], by the length. */
export function mfPumpSizes() {
  return libModelsOf('plumbing', 'mfpmp')
    .filter(r => r.meta && r.meta.kind === 'pump' && r.meta.sz)
    .map(r => ({ id: r.id, sz: r.meta.sz, label: r.meta.var || r.name, len: r.meta.len }))
    .sort((a, b) => a.len - b.len);
}
/** The unit vector of a record port (the direction it looks out) in the frame of the model. */
const armDir = q => q.dir;
/**
 * The map of the model of a two-port part into the node: the flow of the model (from its port a to b) goes along d from A, its top (meta.top, else +z; +x when the flow
 * is along z) goes along up, the third axis across; s is the stretch of the model, sl the stretch along the flow only (a piece of pipe).
 */
function armMap2(rec, A, d, up, s, sl, flip) {
  const pa = rec.ports[flip ? 1 : 0].p,
    pb = rec.ports[flip ? 0 : 1].p;
  const f = norm3([pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]]);
  let t = rec.meta.top || [0, 0, 1];
  if (Math.abs(t[0] * f[0] + t[1] * f[1] + t[2] * f[2]) > 0.9) t = Math.abs(f[0]) > 0.9 ? [0, 0, 1] : [1, 0, 0];
  const k = t[0] * f[0] + t[1] * f[1] + t[2] * f[2];
  t = norm3([t[0] - f[0] * k, t[1] - f[1] * k, t[2] - f[2] * k]);
  const sl2 = cross3(t, f),
    Y = cross3(up, d),
    sf = sl || s;
  return (x, y, z) => {
    const a = x - pa[0],
      b = y - pa[1],
      c = z - pa[2];
    const qf = a * f[0] + b * f[1] + c * f[2],
      qs = a * sl2[0] + b * sl2[1] + c * sl2[2],
      qt = a * t[0] + b * t[1] + c * t[2];
    return [0, 1, 2].map(i => A[i] + d[i] * qf * sf + Y[i] * qs * s + up[i] * qt * s);
  };
}
/**
 * The map of a one-port model that stands on its port at P: the body goes along T (the way from the port), the face (local +y, or meta.face) to Fr, the third axis across.
 */
function armMap1(rec, P, T, Fr, s) {
  const q = rec.ports[0],
    pa = q.p;
  const t = norm3(armDir(q).map(v => -v));
  let y = rec.meta.face || [0, 1, 0];
  if (Math.abs(y[0] * t[0] + y[1] * t[1] + y[2] * t[2]) > 0.9) y = [1, 0, 0];
  const k = y[0] * t[0] + y[1] * t[1] + y[2] * t[2];
  y = norm3([y[0] - t[0] * k, y[1] - t[1] * k, y[2] - t[2] * k]);
  const x = cross3(y, t);
  const kk = Fr[0] * T[0] + Fr[1] * T[1] + Fr[2] * T[2];
  const F = norm3([Fr[0] - T[0] * kk, Fr[1] - T[1] * kk, Fr[2] - T[2] * kk]),
    S = cross3(F, T);
  return (u, v, w) => {
    const a = u - pa[0],
      b = v - pa[1],
      c = w - pa[2];
    const qx = a * x[0] + b * x[1] + c * x[2],
      qy = a * y[0] + b * y[1] + c * y[2],
      qt = a * t[0] + b * t[1] + c * t[2];
    return [0, 1, 2].map(i => P[i] + (S[i] * qx + F[i] * qy + T[i] * qt) * s);
  };
}
/**
 * Puts the model of the part of the item it of the chain (it.k.k, the start A, the direction d, the length, the radius, the top it.tp, the front it.br); returns
 * false when the kind has no model or it is not loaded (the plain stub is drawn then). up — the direction of the top of the part in the node frame; vert — the run
 * is vertical; hot — the line of the hot water (the colour of a piece of pipe). A one-port kind stands on the branch of a ready tee that is put on the run (the model
 * of the tee is the carrier), the tee kind and the drain are the tee with the model on the branch (towards front), the safety valve is one model that ends the run.
 */
export function mfPutArm(mb, it, up, front, vert, dnr, hot) {
  const kind = it.k.k;
  const A = it.A,
    d = it.d;
  const G2 = MFARM_2.includes(kind) ? mfArmGeo(kind, it.r, dnr, hot, dnr[it.k.dn2], it.k.mid) : null;
  if (G2) {
    const m = libModel(G2.rec.id);
    if (!m) return false;
    // a strainer hangs from the run: on a vertical run its top is turned away from the room, so that it hangs towards the room
    const Z = G2.rec.meta.hang && vert ? [-up[0], -up[1], -up[2]] : up;
    // a piece of pipe is stretched along the run to its length, the others keep their length (the layout is by the length of the model)
    const sl = kind === 'pipe' ? it.len / G2.rec.meta.len : 0;
    libModelPut(mb, m, ['body'], armMap2(G2.rec, A, d, Z, G2.s, sl, G2.flip));
    return true;
  }
  if (MFARM_E.includes(kind)) {
    const pk = armPick(kind, it.r, dnr, hot),
      rec = pk ? pk.rec : armRecsOf(kind)[0],
      m = rec && libModel(rec.id);
    if (!m) return false;
    // the inlet at the start of the part looking back along the run, the cap forward, the outlet down (the room side on a vertical run)
    const T = d,
      Fr = vert ? front : [-up[0], -up[1], -up[2]];
    libModelPut(mb, m, ['body'], armMap1(rec, A, T, [-Fr[0], -Fr[1], -Fr[2]], 1));
    return true;
  }
  if (kind === 'tee' || MFARM_1.includes(kind)) {
    const tee = mfArmGeo('tee', it.r, dnr, hot);
    const mt = tee && libModel(tee.rec.id);
    if (!mt) return false;
    // the tee: the branch goes towards the room for the tee kinds, towards the top for the gauge, the thermometer and the air vent
    // mo1: the thermometer of the library has the dial along the stem (a rear-entry one): its tee branch goes towards the room, so that the dial looks at the room and the stem is in the flow
    const br = kind === 'tee' || kind === 'drain' || kind === 'thermo' ? front : up;
    const tmap = armMap2({ ...tee.rec, meta: { ...tee.rec.meta, top: [0, 0, 1] } }, A, d, br, tee.s, 0);
    libModelPut(mb, mt, ['body'], tmap);
    if (kind === 'tee') return true;
    const rec = armRecsOf(kind)[0],
      m = rec && libModel(rec.id);
    if (!m) return true;
    const c = tee.rec.ports.find(q => q.id === 'c');
    const P = c ? tmap(...c.p) : mfA2(A, d, it.len / 2, br, tee.rec.meta.len / 2);
    libModelPut(mb, m, ['body'], armMap1(rec, P, br, kind === 'drain' || kind === 'thermo' ? up : front, 1));
    return true;
  }
  return false;
}
/**
 * Puts the model of an expansion vessel (the tank of the library with the volume nearest to the wanted one) into the builder: the body about its axis, the nipple on the
 * side nd, the body centred at C and stretched evenly to the height H of the vessel; false while there is no model or it is not loaded.
 */
export function mfPutVessel(mb, vol, C, H, nd) {
  let rec = null,
    bd = 1e9;
  for (const r of libModelsOf('plumbing', 'mftnk'))
    if (r.meta && r.meta.vol && Math.abs(r.meta.vol - vol) < bd) {
      bd = Math.abs(r.meta.vol - vol);
      rec = r;
    }
  const m = rec && libModel(rec.id);
  if (!m) return false;
  const q = rec.ports[0],
    t = norm3(q.dir.map(v => -v));
  const bb = m.bbox,
    lo = Array.isArray(bb[0]) ? bb[0] : bb.slice(0, 3),
    hi = Array.isArray(bb[0]) ? bb[1] : bb.slice(3, 6);
  const ext = [0, 1, 2].reduce((a, i) => a + Math.abs(t[i]) * (hi[i] - lo[i]), 0),
    qc = [0, 1, 2].reduce((a, i) => a + ((lo[i] + hi[i]) / 2 - q.p[i]) * t[i], 0);
  const s = ext > 1 ? H / ext : 1,
    T = [-nd[0], -nd[1], -nd[2]];
  const P = [0, 1, 2].map(i => C[i] - T[i] * qc * s);
  libModelPut(mb, m, ['body'], armMap1(rec, P, T, [0, 1, 0], s));
  return true;
}
/** The point at s along d and h along h from A. */
const mfA2 = (A, d, s, h, hh) => [0, 1, 2].map(i => A[i] + d[i] * s + h[i] * hh);
/**
 * Puts the model of a 90° elbow (the turn fitting) into the item it of the chain (the start A, the direction d, the direction after the turn d2, the arm it.len);
 * false while there is no model or it is not loaded. The port a of the model is at A looking back along the run, the port b looks out along d2.
 */
export function mfPutElbow(mb, it, dnr) {
  const G = mfArmGeo('elbow', it.r, dnr);
  const m = G && libModel(G.rec.id);
  if (!m) return false;
  const pa = G.rec.ports[0].p,
    x = norm3(G.rec.ports[0].dir.map(v => v)),
    z = norm3(G.rec.ports[1].dir),
    y = cross3(z, x);
  const d = it.d,
    d2 = it.d2,
    n = cross3(d, d2),
    s = G.s;
  // the local x (out of the port a) goes along −d, the local z (out of the port b) along d2
  libModelPut(mb, m, ['body'], (u, v, w) => {
    const a = u - pa[0],
      b = v - pa[1],
      c = w - pa[2];
    const qx = a * x[0] + b * x[1] + c * x[2],
      qy = a * y[0] + b * y[1] + c * y[2],
      qz = a * z[0] + b * z[1] + c * z[2];
    return [0, 1, 2].map(i => it.A[i] + (-d[i] * qx + n[i] * qy + d2[i] * qz) * s);
  });
  return true;
}
/**
 * Puts the tee that takes the flow into its branch (the turn part «Тройник с поворотом»): the ready tee of the thread of the line with its run along d from the start A and
 * its branch along d2, and on the end of the run the model of a plug (it.k.run = 'cap') or of a pressure gauge; false while the tee has no model or it is not loaded.
 * The branch arm of the tee is half of its run, so the part is as long as that arm (mfTeeArm) and the ports of the node are the ports of the tee.
 */
export function mfPutTeeTurn(mb, it, dnr, front) {
  const G = mfArmGeo('tee', it.r, dnr);
  const m = G && libModel(G.rec.id);
  if (!m) return false;
  const tmap = armMap2({ ...G.rec, meta: { ...G.rec.meta, top: [0, 0, 1] } }, it.A, it.d, it.d2, G.s, 0);
  libModelPut(mb, m, ['body'], tmap);
  const b = G.rec.ports.find(q => q.id === 'b');
  const P = b ? tmap(...b.p) : mfA2(it.A, it.d, G.len, it.d2, 0);
  const pk = it.k.run === 'cap' ? armPick('cap', it.r, dnr, false) : null;
  const rec = it.k.run === 'cap' ? pk && pk.rec : armRecsOf('gauge')[0],
    me = rec && libModel(rec.id);
  if (me) libModelPut(mb, me, ['body'], armMap1(rec, P, it.d, front || [0, 0, 1], 1));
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
