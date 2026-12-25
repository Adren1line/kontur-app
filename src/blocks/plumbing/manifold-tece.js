/**
 * blocks/plumbing/manifold-tece
 *
 * TECE manufacturer models of the collector node (types mfcab, mfgrp, mfspl, mfend of the model library): the wall cabinet chosen by the width of the node,
 * the angle connection group on the inlet, the loop splitter and the euro-cone ends on the outlets. Only the choice of a record and the placement of its
 * geometry live here; the layout, ports, checks and the bill of materials of the node stay in manifold.js and do not depend on the model being loaded.
 */
import { libModel, libModelPut, libModelReady, libModelsOf } from '../catalog/index.js';
import { cross3, norm3 } from './mixers.js';

const TECE = [
  ['plumbing', 'mfcab'],
  ['plumbing', 'mfgrp'],
  ['plumbing', 'mfspl'],
  ['plumbing', 'mfend'],
  ['plumbing', 'mfcomb'],
  ['plumbing', 'mfball'],
  ['plumbing', 'mfair']
];
/**
 * Types of the models of the owner's archive that are items of the catalogue of the constructor (parts with their own ports, any brand): the collector blocks,
 * the valves, the filters, the gauges and reducers, the meters, the pumps, the tanks, the fittings, the brackets.
 */
const MFX_TYPES = ['mfcol', 'mfvlv', 'mffil', 'mfrdc', 'mfmtr', 'mfpmp', 'mftnk', 'mffit', 'mfbrk'];
/** Overlap of a union nut over the nipple in front of it, mm. */
const OV = 9;
/** Thread length of a splitter leg that the nut of the end covers, mm. */
const THS = 5;
/** Records of the TECE models of one type of the collector family. */
const recs = type => (MFX_TYPES.includes(type) ? libModelsOf('plumbing', type) : libModelsOf('plumbing', type, 'TECE'));
/** True for the supply side (hot water, heating supply). */
export const hotSys = s => s === 'gvs' || s === 'gvc' || s === 'ot';

/** 3D key part of a collector node: which TECE models are loaded (the node is rebuilt when one arrives). */
export function mfModelsKey() {
  return [...TECE.map(x => x[1]), ...MFX_TYPES].flatMap(t => recs(t).map(r => (libModelReady(r.id) ? 1 : 0))).join('');
}
/** The cabinet of the series that holds a node of this inner width (the smallest), or the largest one; null without records. */
function mfCabPick(nodeW) {
  const rs = recs('mfcab')
    .filter(r => r.meta)
    .sort((a, b) => a.meta.w - b.meta.w);
  return rs.find(r => r.meta.w - 40 >= nodeW) || rs[rs.length - 1] || null;
}
/**
 * Cabinet for the layout g of a node: { rec, box, nw, nh, dn, fits }. The cabinet encloses the collector bars with their outlets (the inlet chain with
 * pumps, filters and meters stays outside, as in a real installation): box — x0, x1, z0, z1 of that part, nw / nh / dn — its width, height and depth
 * (mm) as the cabinet needs them, fits — whether it fits the chosen cabinet. art — the article of the cabinet chosen by hand (the one by the width otherwise).
 */
export function mfCabFit(g, art) {
  let x0 = 1e9,
    x1 = -1e9,
    z0 = 1e9,
    z1 = -1e9,
    dn = 0;
  const grow = (p, rx, rz) => {
    x0 = Math.min(x0, p[0] - rx);
    x1 = Math.max(x1, p[0] + rx);
    z0 = Math.min(z0, p[2] - rz);
    z1 = Math.max(z1, p[2] + rz);
  };
  for (const it of g.items) {
    if (it.kind === 'bar') {
      grow(it.S, 40, it.r + 45);
      grow(it.F, 40, it.r + 45);
      dn = Math.max(dn, it.y + it.r + 6);
    } else if (it.kind === 'out') {
      grow(it.E, it.r + 10, 10);
      if (it.E2) grow(it.E2, it.r + 10, 10);
    }
  }
  if (x0 > x1) return null;
  const nw = x1 - x0,
    nh = z1 - z0;
  const rec = (art && recs('mfcab').find(r => r.art === art)) || mfCabPick(nw);
  if (!rec) return null;
  const m = rec.meta;
  return { rec, box: [x0, x1, z0, z1], nw, nh, dn, fits: nw <= m.w - 40 && nh <= m.h - 30 && dn <= m.d };
}
/** Puts the cabinet model around the node (the back on the wall y = 0, the middle on the bars, the bars in the middle of the height); false while it is not loaded. */
export function mfPutCab(mb, g, c) {
  const f = mfCabFit(g);
  const m = f && libModel(f.rec.id);
  if (!m) return false;
  const cx = (f.box[0] + f.box[1]) / 2,
    z0 = (f.box[2] + f.box[3]) / 2 - f.rec.meta.h / 2;
  libModelPut(mb, m, c.door === 'closed' ? ['body', 'door'] : ['body'], (x, y, z) => [cx + x, y, z0 + z]);
  return true;
}
/** The record of a connection group by the article in the component (k.v), the default one otherwise. */
export function mfGrpRec(k) {
  const rs = recs('mfgrp');
  return rs.find(r => r.art === k.v) || rs.find(r => r.def) || rs[0] || null;
}
/** Geometry of the valve of a group for a line of the system sys: { rec, side, inP, len (nut axis → thread end), armZ (arm axis above the nut base) } or null. */
export function mfGrpGeo(k, sys) {
  const rec = mfGrpRec(k);
  if (!rec) return null;
  const side = hotSys(sys) ? 'sup' : 'ret';
  const pi = rec.ports.find(p => p.id === side + 'In'),
    po = rec.ports.find(p => p.id === side + 'Out');
  return pi && po ? { rec, side, inP: pi.p, len: po.p[0] - pi.p[0], armZ: po.p[2] - pi.p[2] } : null;
}
/** Puts the angle valve of the group into the item of a chain (A — the corner: the arm axis; d — along the bar; up — from the pipe to the handle); false while not loaded. */
export function mfPutGrp(mb, it) {
  const G = mfGrpGeo(it.k, it.sys);
  const m = G && libModel(G.rec.id);
  if (!m) return false;
  const ex = it.d,
    ez = it.up || (Math.abs(ex[2]) > 0.9 ? [0, -1, 0] : [0, 0, 1]);
  const ey = cross3(ez, ex),
    A = it.A;
  libModelPut(mb, m, [G.side], (x, y, z) => {
    const a = x - G.inP[0],
      b = y - G.inP[1],
      c = z - G.inP[2] - G.armZ;
    return [0, 1, 2].map(i => A[i] + ex[i] * a + ey[i] * b + ez[i] * c);
  });
  return true;
}
/** The euro-cone end for an outlet of a collector line (outlet thread 3/4″, pipe Ø16 / Ø20; ob.pt = 'm' — multilayer, otherwise PE-Xc), or null. */
export function mfCovRec(L, ob) {
  if (L.out !== '3/4″') return null;
  const pt = ob.pt === 'm' ? 'ml' : 'x';
  return recs('mfend').find(r => r.meta && r.meta.d === +ob.d && r.meta.pipe === pt) || null;
}
/** The loop splitter record or null. */
export function mfSplRec() {
  const rs = recs('mfspl');
  return rs.find(r => r.def) || rs[0] || null;
}
/** The way from the end of the chain of an outlet to the far end of the ends of a splitter: -nut overlap + the splitter + the end (mm), 0 without models. */
export function mfSplReach(cv) {
  const s = mfSplRec();
  return s && cv ? -OV + (s.bbox[5] - THS) + cv.bbox[5] : 0;
}
/** Spread of the two legs of the splitter (distance between the axes, mm). */
export function mfSplPitch() {
  const s = mfSplRec();
  return s && s.meta ? s.meta.pitch : 38.8;
}
/**
 * Draws the end of an outlet with models: the euro-cone end (item.cv) or the splitter with two ends (item.sp) at the end of the chain (item.top, direction item.od),
 * the pipe from the end to the point(s) E / E2. Returns false while a needed model is not loaded (the procedural stub is drawn then).
 */
export function mfPutEnds(mb, it, col) {
  const cvr = it.cv,
    cov = cvr && libModel(cvr.id);
  const spr = it.sp && mfSplRec(),
    spl = spr && libModel(spr.id);
  if (!cov || (it.sp && !spl)) return false;
  const Z = it.od,
    X = it.sd || norm3(cross3(Z, [0, 1, 0]));
  const Y = cross3(Z, X);
  const at = (O, a, b, c) => [0, 1, 2].map(i => O[i] + X[i] * a + Y[i] * b + Z[i] * c);
  const O = at(it.top, 0, 0, -OV);
  const put = (m, P) => libModelPut(mb, m, ['body'], (x, y, z) => at(P, x, y, z));
  const rp = (it.dpipe || 16) / 2;
  mb.smooth(true);
  const ends = it.sp ? [-1, 1] : [0];
  if (it.sp) {
    put(spl, O);
    mb.tag('Труба выхода');
  }
  for (const j of ends) {
    const P = it.sp ? at(O, (j * mfSplPitch()) / 2, 0, spr.bbox[5] - THS) : O;
    mb.det(true); // the end piece is a small detail: only near the camera (core/mesh.js det)
    put(cov, P);
    mb.det(false);
    mb.tag('Труба выхода');
    const a = at(P, 0, 0, cov.bbox[5] - 2);
    mb.tube(a, j > 0 ? it.E2 : it.E, rp, col, 16);
  }
  mb.smooth(false);
  return true;
}
/** The records of the TECE models of a type of the collector family (mfcab, mfgrp, mfspl, mfend, mfcomb, mfball, mfair), for the catalogue of the constructor. */
export function mfTeceRecs(type) {
  return recs(type);
}
/** The cabinet part of a node: the model with the back on the wall at p (the middle of the width, the bottom of the body), or a translucent box while it is not loaded. */
export function mfPutCabPart(mb, it, ids) {
  const rec = it.rec;
  mb.tag(ids && it.addr ? `Шкаф коллекторный@${it.addr}` : 'Шкаф коллекторный');
  const m = rec && libModel(rec.id);
  if (!m) {
    const w = rec ? rec.meta.w : it.fb ? it.fb.w : 500,
      h = rec ? rec.meta.h : it.fb ? it.fb.h : 618,
      d = rec ? rec.meta.d : it.fb ? it.fb.d : 125;
    mb.box(it.p[0] - w / 2, 0, it.p[2], it.p[0] + w / 2, d, it.p[2] + h, '#d7dbe0', 0.16);
    return false;
  }
  libModelPut(mb, m, it.door === 'closed' ? ['body', 'door'] : ['body'], (x, y, z) => [
    it.p[0] + x,
    it.p[1] + y,
    it.p[2] + z
  ]);
  return true;
}
/** A TECE model of a free part (splitter, end): the model with its +z along it.d, x along it.br; a plain stub while it is not loaded (ids — tag the meshes with the address of the item). */
export function mfPutRec(mb, it, ids) {
  const rec = it.rec;
  if (!rec) return false;
  const Z = it.d,
    X = it.br,
    Y = cross3(Z, X);
  mb.tag(ids ? `${rec.name}@${it.addr}` : rec.name);
  const m = libModel(rec.id);
  if (m) {
    mb.det(true); // a free part (an end, a splitter) is a small detail: only near the camera (core/mesh.js det)
    libModelPut(mb, m, ['body'], (x, y, z) => [0, 1, 2].map(i => it.p[i] + X[i] * x + Y[i] * y + Z[i] * z));
    mb.det(false);
    return true;
  }
  const L = rec.bbox ? rec.bbox[5] : 30;
  mb.smooth(true);
  mb.tube(
    it.p,
    [0, 1, 2].map(i => it.p[i] + Z[i] * L),
    11,
    '#c9a640',
    16
  );
  mb.smooth(false);
  return false;
}
/** Geometry of the loop splitter for the free assembly: { rec, len (the nut mouth → the thread of a leg), leg (from the mouth to the leg thread, the nut of an end covers it), pitch }; defaults without records. */
export function mfSplGeo() {
  const rec = mfSplRec();
  return { rec, len: rec ? rec.bbox[5] : 56.75, leg: rec ? rec.bbox[5] - THS : 51.75, pitch: mfSplPitch() };
}
/** Length of a euro-cone end model (the nut mouth → the pipe side), mm; 21.55 without a record. */
export function mfEndLen(rec) {
  return rec && rec.bbox ? rec.bbox[5] : 21.55;
}

/**
 * A TECE model that has its own ports (a collector pair of bars, a ball valve, the air vent): the model is placed by the frame of the part — local x, y, z of the
 * model go along it.r[0], it.r[1], it.r[2] from it.p; the meshes get the address of the item when ids is set. A plain stub (tubes along the bars, short pieces at
 * the ports) while the geometry is not loaded.
 */
export function mfPutMod(mb, it, ids) {
  const rec = it.rec;
  if (!rec) return false;
  const [X, Y, Z] = it.r;
  const at = (x, y, z) => [0, 1, 2].map(i => it.p[i] + X[i] * x + Y[i] * y + Z[i] * z);
  const W = Object.assign(Object.create(mb), { tag: t => mb.tag(ids && it.addr ? `${t || rec.name}@${it.addr}` : t) });
  const m = libModel(rec.id);
  if (m) {
    libModelPut(W, m, ['body'], at);
    return true;
  }
  W.tag(rec.name);
  mb.smooth(true);
  const P = Object.fromEntries(rec.ports.map(q => [q.id, q.p]));
  for (const q of rec.ports) {
    const e = q.id.length === 2 && /[SF]$/.test(q.id) ? null : q;
    if (e)
      mb.tube(at(...q.p), at(q.p[0] + q.dir[0] * 20, q.p[1] + q.dir[1] * 20, q.p[2] + q.dir[2] * 20), 9, '#c9a640', 12);
  }
  for (const [a, b] of [
    ['sS', 'sF'],
    ['rS', 'rF'],
    ['S', 'F'],
    ['a', 'b']
  ])
    if (P[a] && P[b]) mb.tube(at(...P[a]), at(...P[b]), 17, '#c9a640', 16);
  mb.smooth(false);
  mb.tag('');
  return false;
}
