/**
 * blocks/plumbing/sewer-fit
 *
 * Standard fittings of the inner sewer (grey PP, socket joints, GOST 32414 / EN 1451; DN32 … DN110): the places where sewer pipes meet (couplings,
 * reducers, elbows by the standard angles, tees 45° / 87.5°, crosses, caps, inspection tees), the cuts of the pipes at the sockets, the stock
 * lengths of the pipes, the specification rows, the checks («no elbow for N°», a 87.5° tee on a horizontal run) and the procedural geometry of the
 * fittings (plan outline and 3D, grey, no manufacturer models). The sites are found once per document version; the pipe cuts its ends and its run at
 * the sites in pipeModules / build3 (pipes.js).
 */
import { S, documentState, view, visible } from '../../core/document.js';
import { D2R, ctx } from '../../core/env.js';
import { P, dist, segPt } from '../../core/geom.js';
import { libModel, libModelPut, libModelReady, libModelsOf } from '../catalog/index.js';
import { hexA, pathPoly, w2s } from '../view2d/index.js';
import { fitXf } from './pipe-fit.js';
import {
  V3d,
  V3l,
  V3m,
  V3n,
  V3s,
  decompose,
  elbowZ,
  pipeEnds,
  pipeModules,
  pipeZ,
  pkind,
  plib,
  portAt
} from './pipes.js';

/** Colors of the sewer parts: the pipe (PP grey, about RAL 7037), the fittings, the sockets (a little darker). */
const SF_COL = '#8f9396',
  SF_FIT = '#868a8d',
  SF_SOCK = '#6e7275';
/** Colors of the POLO-KAL NG series (RAL 7035 light grey by the manual of Poloplast, p. 19): the pipe, the fittings, the sockets. */
const PK_COL = '#d3d6d6',
  PK_FIT = '#cdd0d0',
  PK_SOCK = '#b9bcbd';
/** Diameters of the POLO-KAL NG series (DN90 exists only there; the common ruler PD.sewer is not changed). */
export const PK_DIAMS = [32, 40, 50, 75, 90, 110];
/** Stock lengths of the POLO-KAL NG pipes by DN, mm (Sortimentsliste 03-2024, p. 11–12; База знаний Контур/10 Производители/Poloplast). */
const PK_LEN = {
  32: [2000, 1500, 1000, 500, 250, 150],
  40: [3000, 2000, 1500, 1000, 750, 500, 250, 150],
  50: [3000, 2000, 1500, 1000, 750, 500, 250, 150],
  75: [4000, 3000, 2000, 1500, 1000, 750, 500, 250, 150],
  90: [4000, 3000, 2000, 1500, 1000, 750, 500, 250, 150],
  110: [4000, 3000, 2000, 1500, 1000, 750, 500, 250, 150]
};
/** Series of a sewer pipe: 'pp' (the standard parametric parts, the default and the old projects) or 'polokal' (Poloplast POLO-KAL NG: models where the library has them). */
export const sfitSer = e => (e && e.sser === 'polokal' ? 'polokal' : 'pp');
/** Colors of the pipe, the fittings and the sockets of the series of the pipe e. */
export const sfitCols = e =>
  sfitSer(e) === 'polokal'
    ? { pipe: PK_COL, fit: PK_FIT, sock: PK_SOCK }
    : { pipe: SF_COL, fit: SF_FIT, sock: SF_SOCK };
/** Stock lengths of the pipe e: of the series (POLO-KAL NG) or the given ones. */
export const sfitLens = (e, lens) => (sfitSer(e) === 'polokal' && PK_LEN[e.d]) || lens;
let SOCKC = SF_SOCK,
  PIPEC = SF_COL;

/** Stock lengths of the sewer pipes, mm (a socket on one end). */
const SEW_LEN = [3000, 2000, 1500, 1000, 750, 500, 250, 150];
/** Standard angles of the elbows, degrees. */
const SEW_ANG = [15, 30, 45, 67.5, 87.5];
/** Tolerance of an angle to a standard one, degrees. */
const SF_TOL = 3;
/** Number with a decimal comma for names: 87.5 → «87,5». */
const sfNum = a => String(a).replace('.', ',');
/** Is e a sewer pipe handled by the standard fittings. */
export const sfitOn = e => !!e && e.type === 'pipe' && !!e.pts && e.pts.length > 1 && pkind(e) === 'sewer';
/** Material tag for the names: ПП / ПП малошумный / ПВХ. */
const sfTag = e =>
  sfitSer(e) === 'polokal'
    ? 'POLO-KAL NG'
    : e.mat === 'ПВХ'
      ? 'ПВХ'
      : e.mat === 'ПП малошумный'
        ? 'ПП малошумный'
        : 'ПП';
/** Turn mode of a sewer pipe: 'x45' (two 45° bends, the default) or 'x87' (one 87.5° bend). */
const sfitTurnMode = e => (e.sturn === 'x87' ? 'x87' : 'x45');
/** Length mode of a sewer pipe: 'std' (the stock lengths) or 'one' (one length, 3000, cut to size). */
const sfitLenMode = e => (e.slen === 'one' ? 'one' : 'std');
/** The name of a pipe row of the specification: «Труба ПП канализационная DN50×1000». */
export const sfitPipeName = (e, stock) => `Труба ${sfTag(e)} канализационная DN${e.d}×${stock}`;
/** The name of a cut row: «Обрезка из трубы ПП DN50×250». */
export const sfitCutName = (e, stock) => `Обрезка из трубы ${sfTag(e)} DN${e.d}×${stock}`;
/** The name of an elbow row: «Отвод ПП DN50 45°». */
export const sfitElbowName = (e, a, d) => `Отвод ${sfTag(e)} DN${d || e.d} ${sfNum(a)}°`;

/**
 * Pieces of a run of length L: whole stock pipes and one cut one. one — only the longest length is used; stock — the lengths (default SEW_LEN).
 * Returns { pieces: [{ L, stock, cut, at }], joints: [position] }.
 */
export function sfitPieces(L, one, stock) {
  const all = stock || SEW_LEN;
  const lens = one ? [all[0]] : all;
  const pieces = [],
    joints = [];
  let rest = L,
    pos = 0;
  const mx = lens[0];
  while (rest > 5) {
    let l;
    if (rest <= mx + 5) {
      // one cut pipe when the waste is small, otherwise whole pipes first
      const one1 = lens
        .slice()
        .reverse()
        .find(x => x >= rest - 5);
      l = one1 && one1 - rest <= 250 ? one1 : lens.find(x => x <= rest + 5) || one1;
    } else l = lens.find(x => x <= rest + 5);
    const use = Math.min(l, rest);
    pieces.push({ L: use, stock: l, cut: use < l - 5, at: pos });
    pos += use;
    rest -= use;
    if (rest > 5) joints.push(pos);
  }
  return { pieces, joints };
}

/** Half-length of a tee along the run and the length of its branch from the center (mm) for the run DN dh, branch DN db, angle a. */
function sfitTeeDims(dh, db, a) {
  const s = Math.sin(a * D2R),
    c = Math.cos(a * D2R);
  const Lb = (dh / 2 + 6) / s + db * 0.5;
  const Lh = Math.max(dh * 0.8 + 20, Lb * c + db * 0.45 + 10);
  return { Lh: Math.round(Lh), Lb: Math.round(Lb) };
}
/** Length of the inspection tee body at the free end (the pipe is trimmed by it). */
const sfRevLen = d => Math.round(d * 1.1 + 30);
/** Length of the reducer. */
const sfRedLen = (d1, d2) => Math.round(Math.abs(d1 - d2) * 1.2 + 40);
/** Length of the compensation sleeve. */
const SF_COMP_L = 300;

/* ---------- POLO-KAL NG: models of the manufacturer (type «sfit» of the library, tools/gen-polokal.js) ---------- */

/** Specification row of a model record: «Poloplast POLO-KAL NG 02347 Ревизия DN90 PKRE» (does not depend on the load of the file). */
const pkRow = m => `Poloplast POLO-KAL NG ${m.art} ${m.name}`;
/** The record of a kind (meta.fit) whose meta passes the test (or null). */
const pkFind = (fit, test) =>
  libModelsOf('plumbing', 'sfit', 'Poloplast').find(m => m.meta && m.meta.fit === fit && test(m.meta)) || null;
/** The port of a record by id, with the stop of the pipe from meta.pipe. */
const pkPort = (m, id) => ({ ...m.ports.find(p => p.id === id), ...(m.meta.pipe || []).find(p => p.id === id) });
/** Cross product of two 3D vectors. */
const v3x = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Second world vector for a model without a second axis: up, or X for a vertical axis (the model one is X). */
const pkSide = w => (Math.abs(w[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]);
/**
 * Cut of a pipe at the port id of the record m, mm: the distance along the pipe from the vertex (the model point c, or meta.cBy[id]) to the
 * place where the pipe stops (the tip of the port moved inward by the stop).
 */
function pkTrim(m, id) {
  const p = pkPort(m, id),
    c = (m.meta.cBy && m.meta.cBy[id]) || m.meta.c;
  const end = [0, 1, 2].map(k => p.p[k] - p.dir[k] * p.stop);
  return Math.max(0, Math.round(V3d(V3s(end, c), p.dir) * 10) / 10);
}
/** Placement of a model: the model point c goes to P, the model vectors (a1, a2) to the world vectors (w1, w2); `c` is the model point of the vertex. */
function pkJob(m, id, P, a1, a2, w1, w2) {
  const c = (m.meta.cBy && m.meta.cBy[id]) || m.meta.c;
  return { m, xf: fitXf(P, c, a1, a2, w1, w2) };
}
/**
 * The model of a free end of the pipe (leg l, the point c): a plug, a condensate collector or an inspection tee of the library with the DN of the pipe,
 * or null. The inspection tee takes the pipe in its socket at the end of the pipe (the open spigot ends the line) and on its spigot at the start of it.
 */
function pkEnd(l, c, fit) {
  const m = pkFind(fit, mt => mt.dn.a === l.d);
  if (!m) return null;
  const id = fit === 'rev' && l.i === 0 ? 'a' : fit === 'rev' ? 'b' : 'a';
  const job = pkJob(m, id, c, pkPort(m, id).dir, [1, 0, 0], l.dir, pkSide(l.dir));
  return { ...job, id, trims: [pkTrim(m, id)] };
}
/** The long socket (compensation) of the library for the pipe e of DN d at the point c of the run with the flow direction u, or null. */
function pkComp(d, c, u) {
  const m = pkFind('comp', mt => mt.dn.a === d && mt.dn.b === d);
  if (!m) return null;
  const w1 = [-u[0], -u[1], -u[2]];
  const job = pkJob(m, 'b', c, pkPort(m, 'b').dir, [1, 0, 0], w1, pkSide(w1));
  return { ...job, h: Math.max(pkTrim(m, 'a'), pkTrim(m, 'b')) };
}
/**
 * Parallel-inlet tee (45°): the spigot a goes into the pipe A, the two sockets b (straight) and c (the branch, parallel, off the axis) take the pipes B and C.
 * x, y, z are the legs { dir } with the world points P (the vertex of A), o (the vector from the vertex of B to the vertex of C). Null when the library has no such record.
 */
function pkTeeP(x, y, z, P, o) {
  const m = pkFind('tee45p', mt => mt.dn.a === x.d && mt.dn.b === y.d && mt.dn.c === z.d);
  if (!m) return null;
  const pb = pkPort(m, 'b'),
    pc = pkPort(m, 'c');
  const job = pkJob(m, 'b', P, pb.dir, [pc.p[0] - pb.p[0], pc.p[1] - pb.p[1], pc.p[2] - pb.p[2]], y.dir, o);
  return { ...job, trims: [pkTrim(m, 'a'), pkTrim(m, 'b'), pkTrim(m, 'c')] };
}
/**
 * Corner cross (a run and two branches at 87.5° / 90° to it and to each other): the legs run t (upstream, socket) and a (downstream, spigot), the branch x (the wider)
 * and the branch y (DN50); the record of the hand (the mirror image) is chosen by the order of the branches. Null when there is no record.
 */
function pkCross(t, a, x, y, c) {
  const h = Math.sign(V3d(v3x(t.dir, x.dir), y.dir)) || 1;
  const m = pkFind(
    'cross',
    mt => mt.hand === h && mt.dn.t === t.d && mt.dn.a === a.d && mt.dn.x === x.d && mt.dn.y === y.d
  );
  if (!m) return null;
  const job = pkJob(m, 't', c, pkPort(m, 't').dir, pkPort(m, 'x').dir, t.dir, x.dir);
  return { ...job, trims: [pkTrim(m, 't'), pkTrim(m, 'a'), pkTrim(m, 'x'), pkTrim(m, 'y')] };
}

/** The unit direction in 3D of the leg from the end i of the pipe e into the pipe, and the point. */
function sfEndLeg(e, zs, i) {
  const n = e.pts.length;
  const a = i === 0 ? 0 : n - 1;
  const A = [e.pts[a].x, e.pts[a].y, zs[a]];
  for (let k = 1; k < n; k++) {
    const j = i === 0 ? k : n - 1 - k;
    const B = [e.pts[j].x, e.pts[j].y, zs[j]];
    if (V3l(V3s(B, A)) > 1) return { p: A, dir: V3n(V3s(B, A)) };
  }
  return { p: A, dir: [1, 0, 0] };
}
/** Angle between two unit vectors, degrees. */
const sfAngOf = (u, v) => (Math.acos(Math.max(-1, Math.min(1, V3d(u, v)))) * 180) / Math.PI;

/** Default length of the insert between two elbows of a bend, mm (a short one). */
export const sfitInsDef = (d, els) => Math.round(0.4 * Math.min(...els.map(a => elbowZ({ t: 'sock' }, d, a))));
/**
 * Geometry of a bend made of the elbows els (degrees) that turns the pipe by t degrees, with inserts ins mm between the elbows.
 * Planar frame: the incoming axis is +x, the corner point q is the origin. Returns { occ (what the bend takes of each leg, mm),
 * parts: [{ k: 'e', E (entry), V (corner), X (exit), wi, wo (unit directions), ang } | { k: 'i', A, B }] }.
 */
export function sfitChain(d, els, t, ins) {
  const sum = els.reduce((a, b) => a + b, 0) || 1;
  const as = els.map(a => (a * t) / sum);
  let th = 0;
  let pos = [0, 0];
  const parts = [];
  for (let i = 0; i < els.length; i++) {
    const z = elbowZ({ t: 'sock' }, d, els[i]);
    const wi = [Math.cos(th * D2R), Math.sin(th * D2R)];
    th += as[i];
    const wo = [Math.cos(th * D2R), Math.sin(th * D2R)];
    const V = [pos[0] + wi[0] * z, pos[1] + wi[1] * z];
    const X = [V[0] + wo[0] * z, V[1] + wo[1] * z];
    parts.push({ k: 'e', E: pos, V, X, wi, wo, ang: as[i] });
    pos = X;
    if (i < els.length - 1 && ins > 0) {
      const B = [X[0] + wo[0] * ins, X[1] + wo[1] * ins];
      parts.push({ k: 'i', A: X, B });
      pos = B;
    }
  }
  const sn = Math.sin(t * D2R),
    cs = Math.cos(t * D2R);
  if (Math.abs(sn) < 1e-3) return { occ: 0, parts: [] };
  const b = pos[1] / sn,
    a = pos[0] - b * cs;
  const sh = q => [q[0] - a, q[1]];
  for (const p of parts) for (const k of ['E', 'V', 'X', 'A', 'B']) if (p[k]) p[k] = sh(p[k]);
  return { occ: Math.max(a, b), parts };
}
/** World point of a chain point c (planar frame) for the corner q, incoming unit direction u and the unit side n. */
const sfW = (q, u, n, c) => [
  q[0] + u[0] * c[0] + n[0] * c[1],
  q[1] + u[1] * c[0] + n[1] * c[1],
  q[2] + u[2] * c[0] + n[2] * c[1]
];
/** Draws a bend (chain) at the corner q: u — the incoming direction, v — the outgoing one; each elbow is a part with sockets. */
function sfDrawBend(mb, ch, q, u, v, d, col) {
  const k = V3d(u, v);
  const side = [v[0] - u[0] * k, v[1] - u[1] * k, v[2] - u[2] * k];
  if (V3l(side) < 1e-6) return;
  const n = V3n(side);
  const r = d / 2;
  for (const p of ch.parts) {
    if (p.k === 'e') {
      const E = sfW(q, u, n, p.E),
        Vv = sfW(q, u, n, p.V),
        X = sfW(q, u, n, p.X);
      mb.tag(`Отвод ${Math.round(p.ang)}°`);
      mb.sweep(sfCurve(E, Vv, X, 10), r + 2, col, 18);
      sfCollar(mb, E, V3n(V3s(Vv, E)), d);
      sfCollar(mb, X, V3n(V3s(Vv, X)), d);
    } else {
      mb.tag('Вставка');
      mb.tube(sfW(q, u, n, p.A), sfW(q, u, n, p.B), r, PIPEC, 18);
    }
  }
}
let CACHE = null;
/** All sites of the document (cached by the document version): { sites, byPipe: Map id → { own, trims: Map end → mm, splits: [{ k, t, h, site }], touch } }. */
function sfitSites() {
  if (CACHE && CACHE.v === documentState.docVer) return CACHE.r;
  let r;
  try {
    r = sfitBuild();
  } catch (err) {
    console.error('sewer-fit', err);
    r = { sites: [], byPipe: new Map() };
  }
  CACHE = { v: documentState.docVer, r };
  return r;
}
/** The data of one pipe: { own, trims, splits, touch }. */
function sfitInfo(e) {
  const m = sfitSites().byPipe.get(e.id);
  return m || { own: [], trims: new Map(), splits: [], touch: [] };
}
/** Cut of the pipe end i (0 or last) at its fitting, mm. */
export const sfitTrim = (e, i) => sfitInfo(e).trims.get(i) || 0;
/** Splits of the run of the segment k: [{ t (from the start of the segment), h }] sorted by t. */
export const sfitSplits = (e, k) =>
  sfitInfo(e)
    .splits.filter(s => s.k === k)
    .sort((a, b) => a.t - b.t);

/** Builds all sites (see sfitSites). */
function sfitBuild() {
  const pipes = S.ents.filter(e => sfitOn(e) && visible(e));
  const byPipe = new Map();
  const sites = [];
  const slot = e => {
    if (!byPipe.has(e.id)) byPipe.set(e.id, { own: [], trims: new Map(), splits: [], touch: [] });
    return byPipe.get(e.id);
  };
  const Z = new Map(pipes.map(e => [e.id, pipeZ(e)]));
  // free ends (not at a port of a fixture or of the equipment)
  const ends = [];
  for (const e of pipes)
    for (const en of pipeEnds(e)) {
      const L = sfEndLeg(e, Z.get(e.id), en.i);
      ends.push({ e, i: en.i, p: en.p, z: L.p[2], dir: L.dir, port: portAt(en.p, 30, 'k') });
    }
  let free = ends.filter(x => !x.port);
  // parallel-inlet tees of POLO-KAL NG: a lone end, a coaxial end opposite to it and a third one beside them, all three pointing the same way
  const taken = new Set();
  for (const x of free) {
    if (taken.has(x) || sfitSer(x.e) !== 'polokal') continue;
    try {
      const px = [x.p.x, x.p.y, x.z];
      const neg = v => [-v[0], -v[1], -v[2]];
      const y = free.find(
        q =>
          q !== x &&
          !taken.has(q) &&
          q.e !== x.e &&
          sfitSer(q.e) === 'polokal' &&
          dist(q.p, x.p) < 20 &&
          Math.abs(q.z - x.z) < 100 &&
          sfAngOf(q.dir, neg(x.dir)) < SF_TOL
      );
      if (!y) continue;
      for (const z of free) {
        if (
          z === x ||
          z === y ||
          taken.has(z) ||
          z.e === x.e ||
          z.e === y.e ||
          sfitSer(z.e) !== 'polokal' ||
          sfAngOf(z.dir, y.dir) >= SF_TOL
        )
          continue;
        const o = V3s([z.p.x, z.p.y, z.z], px);
        const al = V3d(o, y.dir),
          off = Math.sqrt(Math.max(0, V3d(o, o) - al * al));
        if (Math.abs(al) > 25 || off < 90 || off > 145) continue;
        const o2 = V3n(V3s(o, V3m([0, 0, 0], y.dir, al)));
        const legs = [x, y, z].map(q => ({ e: q.e, i: q.i, d: q.e.d, dir: q.dir }));
        const pk = pkTeeP(legs[0], legs[1], legs[2], px, o2);
        if (!pk) continue;
        const site = {
          kind: 'teep',
          c: px,
          legs,
          d: x.e.d,
          rows: [pkRow(pk.m)],
          trims: legs.map((l, k) => ({ e: l.e, i: l.i, mm: pk.trims[k] })),
          bad: null,
          h: 0,
          mdl: pk,
          legTrim: legs.map((l, k) => [k, pk.trims[k]]),
          legP: [px, px, [z.p.x, z.p.y, z.z]]
        };
        sfitRegister(site, slot, sites);
        taken.add(x).add(y).add(z);
        break;
      }
    } catch (err) {
      console.error('sewer-fit teep', err);
    }
  }
  free = free.filter(q => !taken.has(q));
  // clusters of ends within 20 mm in the plan
  const cl = [];
  for (const x of free) {
    let c = cl.find(c => c.some(y => y.e !== x.e && dist(y.p, x.p) < 20 && Math.abs(y.z - x.z) < 100));
    if (c) c.push(x);
    else cl.push([x]);
  }
  for (const c of cl) {
    try {
      const p = P(c.reduce((s, x) => s + x.p.x, 0) / c.length, c.reduce((s, x) => s + x.p.y, 0) / c.length);
      const z = c.reduce((s, x) => s + x.z, 0) / c.length;
      const legs = c.map(x => ({ e: x.e, i: x.i, d: x.e.d, dir: x.dir }));
      let host = null;
      for (const o of pipes) {
        if (c.some(x => x.e === o)) continue;
        for (let i = 0; i < o.pts.length - 1 && !host; i++) {
          const s = segPt(o.pts[i], o.pts[i + 1], p);
          if (dist(s, p) < 20 && dist(s, o.pts[i]) > 20 && dist(s, o.pts[i + 1]) > 20) {
            const zo = Z.get(o.id);
            const L2 = dist(o.pts[i], o.pts[i + 1]) || 1,
              f = dist(o.pts[i], s) / L2;
            const zh = zo[i] + (zo[i + 1] - zo[i]) * f;
            if (Math.abs(zh - z) > 120) continue;
            const A = [o.pts[i].x, o.pts[i].y, zo[i]],
              B = [o.pts[i + 1].x, o.pts[i + 1].y, zo[i + 1]];
            const u = V3n(V3s(B, A));
            const seg3 = V3l(V3s(B, A));
            host = { e: o, k: i, t: seg3 * f, u, z: zh, p: s };
          }
        }
        if (host) break;
      }
      if (host) {
        legs.push({ e: host.e, i: -1, d: host.e.d, dir: host.u, host: true });
        legs.push({ e: host.e, i: -1, d: host.e.d, dir: [-host.u[0], -host.u[1], -host.u[2]], host: true });
      }
      const site = sfitClassify(legs, [host ? host.p.x : p.x, host ? host.p.y : p.y, host ? host.z : z]);
      if (host) site.host = { e: host.e, k: host.k, t: host.t };
      sfitRegister(site, slot, sites);
    } catch (err) {
      console.error('sewer-fit site', err);
    }
  }
  // the 87.5° elbow at the outlet of a fixture takes its part of the pipe end
  for (const x of ends) {
    if (!x.port || !x.port.fix || Math.abs(x.port.z - x.z) <= 2) continue;
    const m = slot(x.e).trims;
    m.set(x.i === 0 ? 0 : x.e.pts.length - 1, Math.round(sfitChain(x.e.d, [87.5], 90, 0).occ));
  }
  // free ends alone: cap or inspection tee; pipes with a compensation sleeve
  for (const e of pipes) {
    try {
      if (e.comp) {
        const zs = Z.get(e.id);
        let bk = -1,
          bl = 0;
        for (let k = 0; k < e.pts.length - 1; k++) {
          const l = dist(e.pts[k], e.pts[k + 1]);
          if (l > bl) {
            bl = l;
            bk = k;
          }
        }
        if (bk >= 0 && bl > 700) {
          const A = [e.pts[bk].x, e.pts[bk].y, zs[bk]],
            B = [e.pts[bk + 1].x, e.pts[bk + 1].y, zs[bk + 1]];
          const u = V3n(V3s(B, A)),
            L3 = V3l(V3s(B, A));
          const c = V3m(A, u, L3 / 2);
          const pk = sfitSer(e) === 'polokal' ? pkComp(e.d, c, u) : null;
          const site = {
            kind: 'comp',
            c,
            legs: [{ e, i: -1, d: e.d, dir: u }],
            owner: e.id,
            d: e.d,
            rows: [pk ? pkRow(pk.m) : `Патрубок компенсационный ${sfTag(e)} DN${e.d}`],
            trims: [],
            host: { e, k: bk, t: L3 / 2 },
            h: pk ? pk.h : SF_COMP_L / 2,
            ...(pk ? { mdl: pk } : {})
          };
          sfitRegister(site, slot, sites);
        }
      }
    } catch (err) {
      console.error('sewer-fit comp', err);
    }
  }
  return { sites, byPipe };
}

/** Puts a site into the tables: owner, trims of the ends, splits of the host. */
function sfitRegister(site, slot, sites) {
  sites.push(site);
  const ids = new Set(site.legs.map(l => l.e));
  const own = site.legs.filter(l => !l.host && l.i >= 0).map(l => l.e);
  const ownerPipe = own.length ? own.reduce((a, b) => (b.id < a.id ? b : a)) : site.legs[0].e;
  site.owner = ownerPipe.id;
  slot(ownerPipe).own.push(site);
  for (const e of ids) slot(e).touch.push(site);
  for (const t of site.trims) {
    const e = t.e;
    const i = t.i === 0 ? 0 : e.pts.length - 1;
    const m = slot(e).trims;
    m.set(i, Math.max(m.get(i) || 0, t.mm));
  }
  if (site.host && site.h) {
    slot(site.host.e).splits.push({ k: site.host.k, t: site.host.t, h: site.h, site });
  }
}

/**
 * Classifies the meeting of legs (the unit directions from the point into each pipe) at the point c: returns the site
 * { kind, c, legs, d, rows (spec names), trims [{ e, i, mm }], h (half of the gap in the host run), bad (message) }.
 */
function sfitClassify(legs, c) {
  const n = legs.length;
  const e0 = legs[0].e;
  const site = { kind: 'bad', c, legs, rows: [], trims: [], d: Math.max(...legs.map(l => l.d)), bad: null, h: 0 };
  const tg = sfTag(e0);
  const endTrim = (l, mm) => {
    if (!l.host && l.i >= 0) site.trims.push({ e: l.e, i: l.i, mm });
  };
  if (n === 1) {
    const l = legs[0];
    const pk =
      sfitSer(l.e) === 'polokal' && !l.host
        ? pkEnd(l, c, l.e.endfit === 'rev' ? 'rev' : l.e.endfit === 'cond' ? 'cond' : 'cap')
        : null;
    if (l.e.endfit === 'rev') {
      site.kind = 'rev';
      site.rows = [`Ревизия DN${l.d}`];
      endTrim(l, sfRevLen(l.d));
    } else {
      site.kind = 'cap';
      site.rows = [`Заглушка DN${l.d}`];
    }
    if (pk) {
      // a model of POLO-KAL NG: its row and its cut of the pipe (the specification does not wait for the file)
      site.mdl = pk;
      site.rows = [pkRow(pk.m)];
      site.trims = [];
      endTrim(l, pk.trims[0]);
    }
    return site;
  }
  const lines = (a, b) => sfAngOf(legs[a].dir, legs[b].dir);
  if (n === 2) {
    const a = legs[0],
      b = legs[1];
    const turn = 180 - lines(0, 1);
    if (turn < 2) {
      if (a.d === b.d) {
        site.kind = 'coupling';
        site.rows = [`Муфта ${tg} DN${a.d} двухраструбная`];
      } else {
        site.kind = 'reducer';
        site.rows = [`Переход ${tg} DN${Math.max(a.d, b.d)}×${Math.min(a.d, b.d)}`];
      }
      return site;
    }
    const d = Math.min(a.d, b.d);
    const lib = plib(a.e);
    const dc = decompose(lib, turn);
    site.kind = 'elbow';
    site.ang = turn;
    site.els = dc.c;
    site.d = d;
    if (dc.err > SF_TOL) {
      site.bad = `Нет отвода на ${Math.round(turn)}° — ближайший ${sfNum(dc.s)}° (стандартные: ${SEW_ANG.map(sfNum).join(', ')}°)`;
    }
    site.rows = dc.c.map(x => sfitElbowName(a.e, x, d));
    if (a.d !== b.d) site.rows.push(`Переход ${tg} DN${Math.max(a.d, b.d)}×${Math.min(a.d, b.d)}`);
    site.ins = sfitInsDef(d, dc.c);
    site.ch = sfitChain(d, dc.c, turn, site.ins);
    for (const l of legs) endTrim(l, Math.round(site.ch.occ));
    return site;
  }
  // two collinear legs: the run
  const pairs = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (180 - lines(i, j) < SF_TOL) pairs.push([i, j]);
  const dn = (a, b) => (a === b ? `${a}` : `${a}×${b}`);
  if (n === 3) {
    if (!pairs.length) {
      site.bad = 'Нет тройника для стыка трёх труб под такими углами';
      return site;
    }
    // the run: the pair, the branch: the third leg
    const [i, j] = pairs[0];
    const k = [0, 1, 2].find(x => x !== i && x !== j);
    const br = legs[k],
      ra = legs[i],
      rb = legs[j];
    const al = sfAngOf(br.dir, ra.dir);
    const a = Math.min(al, 180 - al);
    const dr = Math.max(ra.d, rb.d);
    site.kind = 'tee';
    site.run = [i, j];
    site.br = k;
    site.d = dr;
    if (Math.abs(a - 45) <= SF_TOL) site.ang = 45;
    else if (a >= 87.5 - SF_TOL) site.ang = 87.5;
    else {
      site.bad = `Нет тройника на ${Math.round(a)}° — стандартные тройники 45° и 87,5°`;
      site.ang = a;
    }
    const dm = sfitTeeDims(dr, br.d, site.ang);
    site.dims = dm;
    site.rows = [`Тройник ${tg} DN${dn(dr, br.d)} ${sfNum(site.ang)}°`];
    if (ra.d !== rb.d) site.rows.push(`Переход ${tg} DN${Math.max(ra.d, rb.d)}×${Math.min(ra.d, rb.d)}`);
    endTrim(ra, dm.Lh);
    endTrim(rb, dm.Lh);
    endTrim(br, dm.Lb);
    if (ra.host) site.h = dm.Lh;
    site.hostRun = !!ra.host;
    return site;
  }
  if (n === 4) {
    if (pairs.length >= 2) {
      const [p1, p2] = [pairs[0], pairs.find(p => !p.includes(pairs[0][0]) && !p.includes(pairs[0][1]))];
      if (p2) {
        const a = sfAngOf(legs[p1[0]].dir, legs[p2[0]].dir);
        const al = Math.min(a, 180 - a);
        const dr = Math.max(legs[p1[0]].d, legs[p1[1]].d);
        const db = Math.max(legs[p2[0]].d, legs[p2[1]].d);
        site.kind = 'cross';
        site.run = p1;
        site.br2 = p2;
        site.d = dr;
        if (Math.abs(al - 45) <= SF_TOL) site.ang = 45;
        else if (al >= 87.5 - SF_TOL) site.ang = 87.5;
        else {
          site.bad = `Нет крестовины на ${Math.round(al)}° — стандартные крестовины 45° (угловые) и 87,5°`;
          site.ang = al;
        }
        const dm = sfitTeeDims(dr, db, site.ang);
        site.dims = dm;
        site.rows = [`Крестовина ${site.ang === 45 ? 'угловая ' : ''}${tg} DN${dn(dr, db)} ${sfNum(site.ang)}°`];
        for (const x of p1) endTrim(legs[x], dm.Lh);
        for (const x of p2) endTrim(legs[x], dm.Lb);
        if (legs[p1[0]].host) site.h = dm.Lh;
        return site;
      }
    }
    const cc =
      pairs.length === 1 && legs.every(l => !l.host) && legs.every(l => sfitSer(l.e) === 'polokal')
        ? sfitCornerCross(legs, pairs[0], c, lines)
        : null;
    if (cc) {
      Object.assign(site, cc.site);
      for (const [i, mm] of cc.trims) endTrim(legs[i], mm);
      return site;
    }
    site.bad = 'Нет крестовины для стыка четырёх труб под такими углами';
    return site;
  }
  site.bad = `Стык ${n} труб: стандартного фитинга нет`;
  return site;
}

/**
 * Corner cross of POLO-KAL NG at the meeting of four legs: a run (the collinear pair) and two branches at 87.5° / 90° to it and to each other.
 * Returns { site (fields), trims: [[leg index, mm]] } or null.
 */
function sfitCornerCross(legs, pair, c, lines) {
  const rest = [0, 1, 2, 3].filter(i => !pair.includes(i));
  const ang = (i, j) => lines(i, j);
  const ok =
    rest.every(k => pair.every(r => Math.abs(ang(k, r) - 90) <= 5.5)) && Math.abs(ang(rest[0], rest[1]) - 90) <= 4;
  if (!ok) return null;
  // the run: the upstream leg (the pipe flows into the site) has the socket, otherwise the higher one
  const up = i => (legs[i].i > 0 ? 2 : 0) + legs[i].dir[2];
  const [ti, ai] = up(pair[0]) >= up(pair[1]) ? pair : [pair[1], pair[0]];
  const [xi, yi] = legs[rest[0]].d >= legs[rest[1]].d ? rest : [rest[1], rest[0]];
  const pk = pkCross(legs[ti], legs[ai], legs[xi], legs[yi], c);
  if (!pk) return null;
  const idx = [ti, ai, xi, yi];
  const dn = legs.map(l => l.d);
  return {
    site: {
      kind: 'ccross',
      mdl: pk,
      d: Math.max(...dn),
      rows: [pkRow(pk.m)],
      legTrim: idx.map((i, k) => [i, pk.trims[k]]),
      legP: legs.map(() => c)
    },
    trims: idx.map((i, k) => [i, pk.trims[k]])
  };
}
/** Names of the elbow rows at the vertical stubs of the ends at the ports of fixtures (87.5° at the outlet). */
function sfStubRows(e) {
  const out = [];
  const zs = pipeZ(e);
  for (const en of pipeEnds(e)) {
    const q = portAt(en.p, 30, 'k');
    if (q && q.fix && Math.abs(q.z - zs[en.i]) > 2) out.push({ key: 'sfst87', name: sfitElbowName(e, 87.5) });
  }
  return out;
}
/** Specification rows { key, name } of the sites the pipe owns (every fitting is counted once, by its owner) and of the elbows at the outlets. */
export function sfitRows(e) {
  if (!sfitOn(e)) return [];
  const out = [];
  for (const s of sfitInfo(e).own) for (const nm of s.rows) out.push({ key: 'sf:' + nm, name: nm });
  out.push(...sfStubRows(e));
  return out;
}
/** Key of the 3D / plan cache part: the sites that touch the pipe, their kinds and places. */
export function sfitKey(e) {
  if (!sfitOn(e)) return '';
  const I = sfitInfo(e);
  return (
    I.touch
      .map(s =>
        [
          s.kind,
          s.owner,
          ...s.c.map(Math.round),
          s.ang || 0,
          s.rows.length,
          s.mdl ? (libModelReady(s.mdl.m.id) ? 1 : 2) : 0
        ].join(',')
      )
      .join(';') +
    '|' +
    [...I.trims].join(',') +
    '|' +
    e.sturn +
    e.sser +
    e.slen +
    e.endfit +
    e.comp
  );
}

/** Checks of a sewer pipe by its sites: [{ lvl, msg, p }] (every site is reported by its owner). */
export function sfitChecks(e) {
  if (!sfitOn(e)) return [];
  const out = [];
  for (const s of sfitInfo(e).own) {
    const p = P(s.c[0], s.c[1]);
    if (s.bad) out.push({ lvl: 'warn', msg: s.bad, p });
    if ((s.kind === 'tee' || s.kind === 'cross') && s.ang === 87.5) {
      const run = s.legs[s.run[0]];
      // a branch joining a horizontal run at 87.5° (a riser run is vertical: fine)
      if (Math.abs(run.dir[2]) < 0.35)
        out.push({
          lvl: 'warn',
          msg: `${s.kind === 'tee' ? 'Тройник' : 'Крестовина'} 87,5° на горизонтальной линии — на горизонтали ставят 45° по ходу стока.`,
          p
        });
    }
  }
  return out;
}

/* ---------- cuts of the 3D path ---------- */

/** Cuts a polyline (3D points) by the arc-length ranges [[s0, s1]] to remove: returns the remaining polylines. */
function sfCutPoly(pts, rg) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + V3l(V3s(pts[i], pts[i - 1])));
  const Lt = cum[cum.length - 1];
  const at = s => {
    for (let i = 1; i < pts.length; i++)
      if (s <= cum[i] || i === pts.length - 1) {
        const l = cum[i] - cum[i - 1] || 1;
        return V3m(pts[i - 1], V3n(V3s(pts[i], pts[i - 1])), Math.max(0, Math.min(l, s - cum[i - 1])));
      }
    return pts[0];
  };
  const R = rg
    .map(([a, b]) => [Math.max(0, a), Math.min(Lt, b)])
    .filter(([a, b]) => b > a)
    .sort((x, y) => x[0] - y[0]);
  const keep = [];
  let s = 0;
  for (const [a, b] of R) {
    if (a > s) keep.push([s, a]);
    s = Math.max(s, b);
  }
  if (s < Lt) keep.push([s, Lt]);
  return keep
    .filter(([a, b]) => b - a > 0.5)
    .map(([a, b]) => {
      const out = [at(a)];
      for (let i = 1; i < pts.length - 1; i++) if (cum[i] > a + 0.01 && cum[i] < b - 0.01) out.push(pts[i]);
      out.push(at(b));
      return out;
    });
}
/** Arc length of the point of the polyline nearest to c, with the distance to it. */
function sfNearS(pts, c) {
  let best = { s: 0, d: Infinity },
    acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1],
      ab = V3s(pts[i], a),
      l = V3l(ab) || 1;
    const t = Math.max(0, Math.min(l, V3d(V3s(c, a), ab) / l));
    const q = V3m(a, ab, t / l);
    const d = V3l(V3s(c, q));
    if (d < best.d) best = { s: acc + t, d };
    acc += l;
  }
  return best;
}
/** The 3D paths of a sewer pipe cut at its fittings: the ends (sockets of the fittings) and the runs at the tees. */
export function sfitCutPaths(e, paths) {
  if (!sfitOn(e)) return paths;
  const I = sfitInfo(e);
  const cn = sfitCorners(e);
  if (!I.trims.size && !I.splits.length && !cn.length) return paths;
  const out = [];
  const n = e.pts.length;
  const zs = pipeZ(e);
  const E0 = [e.pts[0].x, e.pts[0].y, zs[0]],
    E1 = [e.pts[n - 1].x, e.pts[n - 1].y, zs[n - 1]];
  for (const path of paths) {
    const rg = [];
    const Lt = path.reduce((s, p, i) => (i ? s + V3l(V3s(p, path[i - 1])) : 0), 0);
    if (I.trims.get(0) && V3l(V3s(path[0], E0)) < 30) rg.push([0, I.trims.get(0)]);
    if (I.trims.get(n - 1) && V3l(V3s(path[path.length - 1], E1)) < 30) rg.push([Lt - I.trims.get(n - 1), Lt]);
    for (const sp of I.splits) {
      const nr = sfNearS(path, sp.site.c);
      if (nr.d < 40) rg.push([nr.s - sp.h, nr.s + sp.h]);
    }
    for (const c of cn) {
      const nr = sfNearS(path, c.q);
      if (nr.d < 40) rg.push([nr.s - c.ch.occ, nr.s + c.ch.occ]);
    }
    out.push(...sfCutPoly(path, rg));
  }
  return out;
}

/* ---------- 3D geometry ---------- */

/** A socket collar: the hub of a fitting at its end point a, the body goes toward the unit vector t. */
function sfCollar(mb, a, t, d) {
  const col = SOCKC;
  const l = Math.max(22, d * 0.6);
  mb.tube(a, V3m(a, t, l), d / 2 + 4, col, 20);
  mb.lod('n');
  mb.tube(a, V3m(a, t, 3), d / 2 + 5, col, 20);
  mb.lod('');
}
/** Quadratic curve through A, c, B: points. */
function sfCurve(A, c, B, m) {
  const out = [];
  for (let i = 0; i <= m; i++) {
    const t = i / m,
      a = (1 - t) * (1 - t),
      b = 2 * t * (1 - t),
      g = t * t;
    out.push([a * A[0] + b * c[0] + g * B[0], a * A[1] + b * c[1] + g * B[1], a * A[2] + b * c[2] + g * B[2]]);
  }
  return out;
}
/**
 * Bends of the pipe e that are separate parts: the turns inside the pipe and the 87.5° elbows at the outlets of fixtures:
 * [{ q (corner), u (incoming direction), v (outgoing), ch (chain), stub (true at a port) }].
 */
function sfitCorners(e) {
  const out = [];
  if (!sfitOn(e)) return out;
  for (const v of pipeModules(e).verts) if (v.els && v.ch) out.push({ q: v.q, u: v.u, v: v.v, ch: v.ch, stub: false });
  const zs = pipeZ(e),
    n = e.pts.length;
  for (const en of pipeEnds(e)) {
    const q = portAt(en.p, 30, 'k');
    if (!q || !q.fix || Math.abs(q.z - zs[en.i]) <= 2) continue;
    const L = sfEndLeg(e, zs, en.i);
    const up = q.z > zs[en.i] ? 1 : -1;
    const dn = [0, 0, up];
    const u = en.i === 0 ? [0, 0, -up] : V3n([-L.dir[0], -L.dir[1], -L.dir[2]]);
    const v = en.i === 0 ? L.dir : dn;
    const t = sfAngOf(u, v);
    if (t < 20) continue;
    out.push({ q: L.p, u, v, ch: sfitChain(e.d, [87.5], t, 0), stub: true });
  }
  return out;
}
/** Draws the fittings owned by the pipe e into the mesh builder mb (fcol — the color of the fittings). */
export function sfitDraw3(e, mb, fcol) {
  if (!sfitOn(e)) return;
  SOCKC = sfitCols(e).sock;
  PIPEC = sfitCols(e).pipe;
  try {
    for (const c of sfitCorners(e)) {
      try {
        sfDrawBend(mb, c.ch, c.q, c.u, c.v, e.d, fcol);
      } catch (err) {
        console.error('sewer-fit bend', err);
      }
    }
    for (const s of sfitInfo(e).own) {
      try {
        sfitDrawSite3(mb, s, fcol);
      } catch (err) {
        console.error('sewer-fit 3D', err);
      }
    }
  } finally {
    SOCKC = SF_SOCK;
    PIPEC = SF_COL;
  }
}
/** Draws one site. */
function sfitDrawSite3(mb, s, col) {
  const c = s.c,
    L = s.legs;
  if (s.mdl) {
    // the model of the manufacturer where its file is loaded; otherwise the parametric part (and nothing for the kinds that have none)
    const mod = libModel(s.mdl.m.id);
    if (mod) return void libModelPut(mb, mod, ['body'], s.mdl.xf);
  }
  const neg = v => [-v[0], -v[1], -v[2]];
  if (s.kind === 'tee' || s.kind === 'cross') {
    const dm = s.dims;
    const ra = L[s.run[0]],
      rb = L[s.run[1]];
    const dr = s.d;
    mb.tag(`${s.rows[0]}`);
    const A = V3m(c, ra.dir, dm.Lh),
      B = V3m(c, rb.dir, dm.Lh);
    mb.tube(A, B, dr / 2 + 2, col, 20);
    sfCollar(mb, A, neg(ra.dir), dr);
    sfCollar(mb, B, neg(rb.dir), dr);
    const brs = s.kind === 'tee' ? [L[s.br]] : s.br2.map(i => L[i]);
    for (const b of brs) {
      const E = V3m(c, b.dir, dm.Lb);
      mb.tube(c, E, b.d / 2 + 2, col, 20);
      sfCollar(mb, E, neg(b.dir), b.d);
    }
    return;
  }
  if (s.kind === 'elbow') {
    sfDrawBend(mb, s.ch, c, neg(L[0].dir), L[1].dir, s.d, col);
    return;
  }
  if (s.kind === 'reducer') {
    const big = L[0].d >= L[1].d ? L[0] : L[1],
      sm = big === L[0] ? L[1] : L[0];
    const h = sfRedLen(big.d, sm.d) / 2;
    mb.tag(s.rows[0]);
    const A = V3m(c, big.dir, h),
      B = V3m(c, sm.dir, h);
    mb.sweep([A, B], [big.d / 2 + 2, sm.d / 2 + 2], col, 20);
    sfCollar(mb, A, neg(big.dir), big.d);
    sfCollar(mb, B, neg(sm.dir), sm.d);
    return;
  }
  if (s.kind === 'coupling') {
    const d = L[0].d,
      h = Math.max(22, d * 0.6);
    mb.tag(s.rows[0]);
    mb.tube(V3m(c, L[0].dir, h), V3m(c, L[1].dir, h), d / 2 + 4, col, 20);
    mb.lod('n');
    mb.tube(V3m(c, L[0].dir, h), V3m(c, L[0].dir, h - 4), d / 2 + 5.2, col, 20);
    mb.tube(V3m(c, L[1].dir, h), V3m(c, L[1].dir, h - 4), d / 2 + 5.2, col, 20);
    mb.lod('');
    return;
  }
  if (s.kind === 'cap' || s.kind === 'rev') {
    const l = L[0],
      d = l.d,
      r = d / 2;
    const out = neg(l.dir);
    if (s.kind === 'cap') {
      mb.tag(s.rows[0]);
      const b = V3m(c, l.dir, d * 0.6);
      mb.tube(b, V3m(c, out, 10), r + 4.5, col, 20);
      mb.sweep([V3m(c, out, 10), V3m(c, out, 14)], [r + 4.5, 1], col, 20);
      return;
    }
    const T = sfRevLen(d);
    mb.tag(s.rows[0]);
    const b = V3m(c, l.dir, T);
    mb.tube(b, c, r + 3, col, 20);
    sfCollar(mb, b, out, d);
    mb.sweep([V3m(c, out, 0), V3m(c, out, 4)], [r + 3, 1], col, 20);
    const side = Math.abs(l.dir[2]) < 0.7 ? [0, 0, 1] : [1, 0, 0];
    const m = V3m(c, l.dir, T * 0.45);
    const top = V3m(m, side, r * 0.55 + r * 0.5);
    mb.tube(m, top, r * 0.6, col, 18);
    mb.tube(V3m(top, side, -4), V3m(top, side, 3), r * 0.6 + 3, '#8d9299', 18);
    return;
  }
  if (s.kind === 'comp') {
    const l = L[0],
      d = l.d,
      h = SF_COMP_L / 2;
    mb.tag(s.rows[0]);
    mb.tube(V3m(c, l.dir, -h), V3m(c, l.dir, h), d / 2 + 5, col, 20);
    mb.tube(V3m(c, l.dir, -h * 0.5), V3m(c, l.dir, -h * 0.5 + 8), d / 2 + 7, col, 20);
    mb.tube(V3m(c, l.dir, h * 0.5 - 8), V3m(c, l.dir, h * 0.5), d / 2 + 7, col, 20);
  }
}

/* ---------- plan outline ---------- */

/** Draws the fittings owned by the pipe e on the plan as outlines (col — the color of the system, dark — the outline). */
export function sfitDrawPlan(e, col, dark) {
  if (!sfitOn(e)) return;
  const k = view.k;
  ctx.save();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = dark;
  ctx.fillStyle = hexA(col, 0.3);
  const rect = (c, u, n, l0, l1, w) => {
    pathPoly([
      P(c.x + u.x * l0 + n.x * w, c.y + u.y * l0 + n.y * w),
      P(c.x + u.x * l1 + n.x * w, c.y + u.y * l1 + n.y * w),
      P(c.x + u.x * l1 - n.x * w, c.y + u.y * l1 - n.y * w),
      P(c.x + u.x * l0 - n.x * w, c.y + u.y * l0 - n.y * w)
    ]);
    ctx.fill();
    ctx.stroke();
  };
  /** Unit vector of a leg in the plan (null for a vertical one). */
  const pl = v => {
    const l = Math.hypot(v[0], v[1]);
    return l < 0.2 ? null : P(v[0] / l, v[1] / l);
  };
  for (const s of sfitInfo(e).own) {
    try {
      const c = P(s.c[0], s.c[1]);
      const L = s.legs;
      if (s.kind === 'tee' || s.kind === 'cross') {
        const dm = s.dims;
        const u = pl(L[s.run[0]].dir);
        const dr = s.d;
        if (u) {
          const n = P(-u.y, u.x);
          // the run is drawn from the leg ends (both legs are collinear in 3D, its plan is a segment)
          rect(c, u, n, -dm.Lh, dm.Lh, dr / 2 + 4);
        }
        const brs = s.kind === 'tee' ? [L[s.br]] : s.br2.map(i => L[i]);
        for (const b of brs) {
          const ub = pl(b.dir);
          if (ub)
            rect(c, ub, P(-ub.y, ub.x), 0, dm.Lb * Math.min(1, Math.hypot(b.dir[0], b.dir[1]) + 0.01), b.d / 2 + 4);
          else {
            const sc = w2s(c);
            ctx.beginPath();
            ctx.arc(sc.x, sc.y, Math.max(3, (b.d / 2 + 4) * k), 0, 7);
            ctx.fill();
            ctx.stroke();
          }
        }
      } else if (s.kind === 'elbow') {
        const occ = s.ch.occ;
        const a = P(c.x + L[0].dir[0] * occ, c.y + L[0].dir[1] * occ),
          b = P(c.x + L[1].dir[0] * occ, c.y + L[1].dir[1] * occ);
        const A = w2s(a),
          B = w2s(b),
          C = w2s(c);
        ctx.beginPath();
        ctx.moveTo(A.x, A.y);
        ctx.quadraticCurveTo(C.x, C.y, B.x, B.y);
        ctx.lineWidth = Math.max(2, (s.d + 8) * k);
        ctx.strokeStyle = hexA(dark, 0.55);
        ctx.stroke();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = dark;
      } else if (s.kind === 'reducer') {
        const big = L[0].d >= L[1].d ? L[0] : L[1],
          sm = big === L[0] ? L[1] : L[0];
        const u = pl(big.dir);
        if (u) {
          const n = P(-u.y, u.x),
            h = sfRedLen(big.d, sm.d) / 2;
          const w1 = big.d / 2 + 3,
            w2 = sm.d / 2 + 3;
          pathPoly([
            P(c.x + u.x * h + n.x * w1, c.y + u.y * h + n.y * w1),
            P(c.x - u.x * h + n.x * w2, c.y - u.y * h + n.y * w2),
            P(c.x - u.x * h - n.x * w2, c.y - u.y * h - n.y * w2),
            P(c.x + u.x * h - n.x * w1, c.y + u.y * h - n.y * w1)
          ]);
          ctx.fill();
          ctx.stroke();
        }
      } else if (s.kind === 'coupling' || s.kind === 'comp') {
        const u = pl(L[0].dir);
        if (u)
          rect(
            c,
            u,
            P(-u.y, u.x),
            s.kind === 'comp' ? -SF_COMP_L / 2 : -L[0].d * 0.5,
            s.kind === 'comp' ? SF_COMP_L / 2 : L[0].d * 0.5,
            L[0].d / 2 + 5
          );
      } else if (s.kind === 'teep' || s.kind === 'ccross') {
        for (const [i, mm] of s.legTrim) {
          const u = pl(L[i].dir);
          if (u) rect(P(s.legP[i][0], s.legP[i][1]), u, P(-u.y, u.x), 0, mm, L[i].d / 2 + 4);
        }
      } else if (s.kind === 'cap' || s.kind === 'rev') {
        const l = L[0];
        const u = pl(l.dir);
        if (!u) continue;
        const n = P(-u.y, u.x);
        if (s.kind === 'cap') rect(c, u, n, -8, l.d * 0.6, l.d / 2 + 4);
        else {
          const T = sfRevLen(l.d);
          rect(c, u, n, 0, T, l.d / 2 + 4);
          const m = P(c.x + u.x * T * 0.5, c.y + u.y * T * 0.5);
          const sc = w2s(m);
          const rr = Math.max(2.5, (l.d / 2) * 0.6 * k);
          ctx.beginPath();
          ctx.arc(sc.x, sc.y, rr, 0, 7);
          ctx.moveTo(sc.x - rr, sc.y - rr);
          ctx.lineTo(sc.x + rr, sc.y + rr);
          ctx.moveTo(sc.x - rr, sc.y + rr);
          ctx.lineTo(sc.x + rr, sc.y - rr);
          ctx.stroke();
        }
      }
    } catch (err) {
      console.error('sewer-fit plan', err);
    }
  }
  ctx.restore();
}

/**
 * The purchase list of the sewer pipes: how many whole stock pipes of every length to buy when the cut pieces are taken from the offcuts
 * of the others (a simple greedy packing, the longest piece first). Returns [{ key, name, q }] per material and DN.
 */
export function sfitPurchase(ents) {
  const groups = new Map();
  for (const e of ents) {
    if (!sfitOn(e)) continue;
    const g = groups.get(e.mat + '|' + e.d) || { e, whole: new Map(), cuts: [] };
    groups.set(e.mat + '|' + e.d, g);
    for (const run of pipeModules(e).runs)
      for (const pc of run.pieces) {
        if (pc.cut) g.cuts.push({ L: pc.L, stock: pc.stock });
        else g.whole.set(pc.stock, (g.whole.get(pc.stock) || 0) + 1);
      }
  }
  const out = [];
  for (const g of groups.values()) {
    const buy = new Map(g.whole);
    const open = [];
    for (const c of g.cuts.sort((a, b) => b.L - a.L)) {
      const o = open.find(x => x.rem >= c.L - 0.5);
      if (o) o.rem -= c.L;
      else {
        open.push({ rem: c.stock - c.L });
        buy.set(c.stock, (buy.get(c.stock) || 0) + 1);
      }
    }
    for (const [stock, q] of [...buy].sort((a, b) => b[0] - a[0]))
      out.push({
        key: 'sfbuy' + g.e.mat + g.e.d + '_' + stock,
        name: `К закупке: ${sfitPipeName(g.e, stock)} (с учётом раскроя обрезков)`,
        q
      });
  }
  return out;
}
