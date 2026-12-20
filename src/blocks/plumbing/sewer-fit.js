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
import { query } from '../../core/query.js';
import { asmCutLens } from '../assembly/index.js';
import { libModel, libModelPut, libModelReady, libModelsOf } from '../catalog/index.js';
import { hexA, pathPoly, w2s } from '../view2d/index.js';
import { clampTop, drawClampRod } from './clamp-fix.js';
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
/** Maximum spacing of the clamps of POLO-KAL NG by DN: [horizontal, vertical], mm (technical manual of Poloplast, 7.2.1, p. 47). */
const PK_STEP = {
  32: [500, 1500],
  40: [600, 1500],
  50: [750, 1500],
  75: [1100, 2000],
  90: [1350, 2000],
  110: [1650, 2000]
};
/** Spacing of the clamps of a POLO-KAL NG pipe (horizontal / vertical run), or null for the other series. */
export const sfitClampStep = (e, vertical) =>
  sfitSer(e) === 'polokal' && PK_STEP[e.d] ? PK_STEP[e.d][vertical ? 1 : 0] : null;
/** Clamp of the pipe e: 'm8' (default), 'm10' or 'hs' (sound-absorbing, DN90 / DN110 only; the other DN take M8). */
const sfitClipKind = e => (e && (e.sclip === 'm10' || e.sclip === 'hs') ? e.sclip : 'm8');
/** Fixing of the clamp: 'rod' (a threaded rod into the nut of the clamp, default) or 'plate' (the support plate RBT with the noise insulator at every clamp). */
const sfitFix = e => (e && e.sfix === 'plate' ? 'plate' : 'rod');
/** The connecting clamps ASV on the socket joints of the pipe: on for sasv = '1' in the series POLO-KAL NG. */
const sfitAsvOn = e => sfitSer(e) === 'polokal' && e.sasv === '1';
/** The record of the clamp POLO-CLIP for the pipe e by its choice (M8 / M10 / HS) and DN, or null (DN32, DN75, the other series). */
export function sfitClipRec(e) {
  if (sfitSer(e) !== 'polokal') return null;
  const k = sfitClipKind(e);
  const thr = k === 'hs' && e.d >= 90 ? 'HS' : k === 'm10' ? 'M10' : 'M8';
  return pkFind('clip', mt => mt.thr === thr && !!(mt.rings && mt.rings[e.d]));
}
/** The record of the connecting clamp ASV for the pipe e, or null. */
export const sfitAsvRec = e => (sfitSer(e) === 'polokal' ? pkFind('asv', mt => mt.d === e.d) : null);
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
/** The name of a pipe row of the specification: «Труба ПП канализационная DN50×1000»; POLO-KAL NG with a record: «Poloplast POLO-KAL NG 02023 Труба DN50 × 1000 с раструбом PKEM». */
export const sfitPipeName = (e, stock) => {
  const m = sfitSer(e) === 'polokal' ? pkPipeRec(e.d, stock) : null;
  return m ? pkRow(m) : `Труба ${sfTag(e)} канализационная DN${e.d}×${stock}`;
};
/** The name of a cut row: «Обрезка из трубы ПП DN50×250»; POLO-KAL NG with a record: «Обрезка из трубы Poloplast POLO-KAL NG 02021 Труба DN50 × 250 с раструбом PKEM». */
export const sfitCutName = (e, stock) => {
  const m = sfitSer(e) === 'polokal' ? pkPipeRec(e.d, stock) : null;
  return m ? `Обрезка из трубы ${pkRow(m)}` : `Обрезка из трубы ${sfTag(e)} DN${e.d}×${stock}`;
};
/** The name of an elbow row: «Отвод ПП DN50 45°»; POLO-KAL NG with a record: «Poloplast POLO-KAL NG 02122 Отвод DN50 45° PKB». */
export const sfitElbowName = (e, a, d) => {
  const m = sfitSer(e) === 'polokal' ? pkElbowRec(d || e.d, a) : null;
  return m ? pkRow(m) : `Отвод ${sfTag(e)} DN${d || e.d} ${sfNum(a)}°`;
};

/**
 * Pieces of a run of length L: whole stock pipes and one cut one. one — only the longest length is used; stock — the lengths (default SEW_LEN).
 * Returns { pieces: [{ L, stock, cut, at }], joints: [position] }.
 */
function sfitPieces(L, one, stock) {
  const all = stock || SEW_LEN;
  // the rule of the cut is the common one of the core of an assembly (the same pieces in the auto route and in «line → pieces»)
  return asmCutLens(L, one ? [all[0]] : all);
}

/** The least plain part of a piece of a pipe with a socket, mm: a run that leaves less holds no pipe (sfitRunPieces). */
const SF_PIECE_MIN = 5;
/**
 * Pieces of a run of POLO-KAL NG pipes of length L between the places where the two ends stop (the fitting stops of the pipe), with the sockets PKEM: every piece has a socket on one end;
 * the sockets look against the flow (the socket at the start of the run, the spigot of the neighbour goes into it), the run is turned over (the sockets at the downstream ends of the pieces)
 * where the start of the run needs a spigot (the fitting has a socket there) or the end needs a socket. n0 / n1 — what the start / the end of the run needs ({ need, stop } or null).
 * The pitch of the pieces is L + ext − stop of the socket of the pipe (the spigot of the next piece stands on the bottom of the socket), so the run is filled to its ends.
 * A piece: { L (the length of the pipe, mm), stock, cut, at (the start of its socket along the run), mouth (the mouth of the socket), bj (the junction of the socket and the pipe),
 * sd (the direction from the pipe to the mouth along the run: -1 or 1), ext, nosock (the socket would stand on a socket of a fitting: not drawn) }.
 * A run shorter than the socket of a pipe has no pieces (direct: the fittings of its ends are joined to one another).
 * Without records for the DN (DN32 / DN75 and other series) it is sfitPieces as before. Returns { pieces, joints, rev, mdl, direct? }.
 */
export function sfitRunPieces(e, L, one, n0, n1, lens) {
  const sk = sfitSer(e) === 'polokal' ? pkSockRec(e.d) : null;
  const stocks = sk ? lens.filter(x => pkPipeRec(e.d, x)) : [];
  if (!sk || !stocks.length) return { ...sfitPieces(L, one, lens), rev: false, mdl: false };
  const ext = sk.meta.ext,
    dl = ext - pkPort(sk, 'b').stop;
  const R = sfitPieces(
    Math.max(0, L - ext + dl),
    one,
    stocks.map(x => x + dl)
  );
  // a run shorter than the socket of a pipe holds no pipe (a piece of 1 mm would be a socket alone): the fittings of its two ends stand on one
  // another — the spigot of the one in the socket of the other
  if (L < ext + SF_PIECE_MIN) return { pieces: [], joints: [], rev: false, mdl: true, direct: true };
  let pcs = R.pieces.map(p => ({ L: Math.max(1, p.L - dl), stock: p.stock - dl, cut: p.cut }));
  if (!pcs.length && L > 5) pcs = [{ L: Math.max(1, L - ext), stock: stocks[stocks.length - 1], cut: true }];
  // the cut that is left after the whole pipes is shorter than a socket (1500 + 2 mm): it would be a socket alone standing in the socket before it —
  // the last whole pipe and the rest become one pipe cut from a longer stock, or two equal cut pipes where no stock is long enough
  if (pcs.length >= 2 && pcs[pcs.length - 1].L < ext + SF_PIECE_MIN) {
    const b = pcs.pop(),
      a = pcs.pop();
    const tot = a.L + b.L + dl;
    const st = stocks.filter(x => x >= tot).sort((p, q) => p - q)[0];
    if (st) pcs.push({ L: tot, stock: st, cut: tot < st - 0.5 });
    else {
      const h = (a.L + b.L) / 2;
      pcs.push({ L: h, stock: a.stock, cut: true }, { L: h, stock: a.stock, cut: true });
    }
  }
  const h0 = n0 && !n0.soft ? n0 : null,
    h1 = n1 && !n1.soft ? n1 : null;
  const rev = !!(h0 && h0.need === 'spig') || (!(h0 && h0.need === 'sock') && !!(h1 && h1.need === 'sock'));
  let x = 0;
  const pieces = pcs
    .map(p => {
      const m = x;
      x += p.L + dl;
      const mouth = rev ? L - m : m,
        bj = rev ? L - m - ext : m + ext;
      const nosock = m < 1 && !!(rev ? h1 && h1.need === 'spig' : h0 && h0.need === 'spig');
      return { L: p.L, stock: p.stock, cut: p.cut, at: rev ? bj : mouth, mouth, bj, sd: rev ? 1 : -1, ext, nosock };
    })
    .sort((a, b) => a.at - b.at);
  const joints = pieces.map(p => p.mouth).filter(m => m > 1 && m < L - 1);
  return { pieces, joints, rev, mdl: true };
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
export const pkRow = m => `Poloplast POLO-KAL NG ${m.art} ${m.name}`;
/** The record of a kind (meta.fit) whose meta passes the test (or null). */
export const pkFind = (fit, test) =>
  libModelsOf('plumbing', 'sfit', 'Poloplast').find(m => m.meta && m.meta.fit === fit && test(m.meta)) || null;
/** The port of a record by id, with the stop of the pipe from meta.pipe. */
export const pkPort = (m, id) => ({ ...m.ports.find(p => p.id === id), ...(m.meta.pipe || []).find(p => p.id === id) });
/** The record of the pipe PKEM of DN d and the stock length (the socket and the name of the row). */
const pkPipeRec = (d, stock) => pkFind('pipe', mt => mt.dn.b === d && mt.len === stock);
/** The record of the socket of the pipes of DN d: the shortest PKEM (the socket is the same in all the lengths). */
export const pkSockRec = d =>
  libModelsOf('plumbing', 'sfit', 'Poloplast')
    .filter(m => m.meta && m.meta.fit === 'pipe' && m.meta.dn.b === d)
    .sort((a, b) => a.meta.len - b.meta.len)[0] || null;
/** The record of the elbow PKB of DN d and the angle a. */
export const pkElbowRec = (d, a) => pkFind('elbow', mt => mt.dn.a === d && mt.dn.b === d && mt.ang === a);
/**
 * The end of a pipe at the port id of the record m: { mm (the cut, see pkTrim), need, stop }. need = 'sock' — the pipe takes a socket here (the fitting has a spigot),
 * 'spig' — the pipe ends with a spigot (the fitting has a socket); stop — the depth of the stop of the port.
 */
function pkLeg(m, id) {
  const p = pkPort(m, id);
  return { mm: pkTrim(m, id), need: p.kind === 'sock' ? 'spig' : 'sock', stop: p.stop };
}
/** Cross product of two 3D vectors. */
const v3x = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Second world vector for a model without a second axis: up, or X for a vertical axis (the model one is X). */
const pkSide = w => (Math.abs(w[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]);
/**
 * Cut of a pipe at the port id of the record m, mm: the distance along the pipe from the vertex (the model point c, or meta.cBy[id]) to the
 * place where the pipe stops (the tip of the port moved inward by the stop).
 */
export function pkTrim(m, id) {
  const p = pkPort(m, id),
    c = (m.meta.cBy && m.meta.cBy[id]) || m.meta.c;
  const end = [0, 1, 2].map(k => p.p[k] - p.dir[k] * p.stop);
  return Math.max(0, Math.round(V3d(V3s(end, c), p.dir) * 10) / 10);
}
/** Placement of a model: the model point c goes to P, the model vectors (a1, a2) to the world vectors (w1, w2); `c` is the model point of the vertex. */
export function pkJob(m, id, P, a1, a2, w1, w2) {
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
  return { ...job, id, trims: [pkTrim(m, id)], nd: [pkLeg(m, id)] };
}
/** The long socket (compensation) of the library for the pipe e of DN d at the point c of the run with the flow direction u, or null. */
function pkComp(d, c, u) {
  const m = pkFind('comp', mt => mt.dn.a === d && mt.dn.b === d);
  if (!m) return null;
  const w1 = [-u[0], -u[1], -u[2]];
  const job = pkJob(m, 'b', c, pkPort(m, 'b').dir, [1, 0, 0], w1, pkSide(w1));
  return { ...job, h: Math.max(pkTrim(m, 'a'), pkTrim(m, 'b')), nd: [pkLeg(m, 'a'), pkLeg(m, 'b')] };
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
  return { ...job, trims: [pkTrim(m, 'a'), pkTrim(m, 'b'), pkTrim(m, 'c')], nd: ['a', 'b', 'c'].map(i => pkLeg(m, i)) };
}
/** The offset of the branch c of the parallel tee from the axis of its run (mm) or null: the window of the search of the third end. */
function pkTeePOff(x, y, z) {
  const m = pkFind('tee45p', mt => mt.dn.a === x && mt.dn.b === y && mt.dn.c === z);
  if (!m) return null;
  const pb = pkPort(m, 'b'),
    pc = pkPort(m, 'c');
  const o = V3s(pc.p, pb.p);
  return Math.sqrt(Math.max(0, V3d(o, o) - V3d(o, pb.dir) ** 2));
}
/**
 * Corner cross (a run and two branches at 87.5° / 90° to it and to each other): the legs run t (upstream, socket) and a (downstream, spigot), the branch x (the wider)
 * and the branch y (DN50); the record of the hand (the mirror image) is chosen by the order of the branches. Null when there is no record.
 */
export function pkCross(t, a, x, y, c) {
  const find = (x, y) => {
    const h = Math.sign(V3d(v3x(t.dir, x.dir), y.dir)) || 1;
    const m = pkFind(
      'cross',
      mt =>
        (mt.span || 90) === 90 &&
        mt.hand === h &&
        mt.dn.t === t.d &&
        mt.dn.a === a.d &&
        mt.dn.x === x.d &&
        mt.dn.y === y.d
    );
    return m && { m, x, y };
  };
  // a record has one hand; at equal DN of the branches the mirror hand is the same part with the branches swapped
  const f = find(x, y) || (x.d === y.d ? find(y, x) : null);
  if (!f) return null;
  const job = pkJob(f.m, 't', c, pkPort(f.m, 't').dir, pkPort(f.m, 'x').dir, t.dir, f.x.dir);
  return {
    ...job,
    swap: f.x !== x,
    trims: ['t', 'a', f.x === x ? 'x' : 'y', f.x === x ? 'y' : 'x'].map(i => pkTrim(f.m, i)),
    nd: ['t', 'a', f.x === x ? 'x' : 'y', f.x === x ? 'y' : 'x'].map(i => pkLeg(f.m, i))
  };
}
/**
 * Cross 87.5° of the run with two opposite branches (PKEA ×180°): t — the run leg at the acute angle to the branches; the legs are { dir, d }. Null when there is no record.
 * Returns { m, xf, ti, ai, nd: [t, a, x, y legs of the record], order } where order = the indexes of the world legs by the ports t, a, x, y.
 */
function pkCross180(legs, p1, p2, c) {
  const x = legs[p2[0]],
    y = legs[p2[1]];
  const up = i => (legs[i].i > 0 ? 2 : 0) + legs[i].dir[2];
  const ang = i => sfAngOf(legs[i].dir, x.dir);
  const d = ang(p1[0]) - ang(p1[1]);
  const [ti, ai] = Math.abs(d) > 0.5 ? (d < 0 ? p1 : [p1[1], p1[0]]) : up(p1[0]) >= up(p1[1]) ? p1 : [p1[1], p1[0]];
  const t = legs[ti],
    a = legs[ai];
  const m = pkFind(
    'cross',
    mt => mt.span === 180 && mt.dn.t === t.d && mt.dn.a === a.d && mt.dn.x === x.d && mt.dn.y === y.d
  );
  if (!m) return null;
  const job = pkJob(m, 't', c, pkPort(m, 't').dir, pkPort(m, 'x').dir, t.dir, x.dir);
  const order = [ti, ai, p2[0], p2[1]];
  return { ...job, order, nd: ['t', 'a', 'x', 'y'].map(i => pkLeg(m, i)) };
}
/**
 * The direction the branch of a fitting is laid along when its run axis is t (unit) and its branch makes the angle A (degrees, of the model) with t:
 * the one of the cone of such directions nearest to the branch leg br (unit) that falls as the leg falls — the fitting is turned about its run so that
 * the branch keeps the slope of its leg (the run and the branch of a leg that falls by another slope than the run cannot both be exact: the few
 * tenths of a degree left are in the plan, where they move no height).
 * @param {number[]} t  the run axis (unit), as the model's first vector is laid
 * @param {number[]} br  the branch leg (unit)
 * @param {number} A  the angle between t and the branch of the model, degrees
 * @returns {number[]} unit vector — the second world vector for fitXf
 */
function pkAim(t, br, A) {
  const k = V3d(br, t);
  const w = [br[0] - t[0] * k, br[1] - t[1] * k, br[2] - t[2] * k];
  if (V3l(w) < 1e-9) return br;
  const n1 = V3n(w),
    n2 = v3x(t, n1);
  const ca = Math.cos(A * D2R),
    sa = Math.sin(A * D2R);
  const dirOf = f => {
    const m = [0, 1, 2].map(q => n1[q] * Math.cos(f) + n2[q] * Math.sin(f));
    return V3n([0, 1, 2].map(q => t[q] * ca + m[q] * sa));
  };
  const slope = v => v[2] / (Math.hypot(v[0], v[1]) || 1e-9);
  // a vertical branch or run: the cone has no slope to match
  if (Math.hypot(br[0], br[1]) < 0.3 || Math.hypot(t[0], t[1]) < 0.3) return br;
  const want = slope(br),
    g = f => slope(dirOf(f)) - want;
  let lo = -0.35,
    hi = 0.35;
  if (g(lo) * g(hi) > 0) return br;
  for (let it = 0; it < 50; it++) {
    const mid = (lo + hi) / 2;
    if (g(lo) * g(mid) <= 0) hi = mid;
    else lo = mid;
  }
  // of the two roots the one near the branch leg (φ about 0)
  return dirOf((lo + hi) / 2);
}
/**
 * Tee PKEA at the meeting of the run (the legs i, j) and the branch k at the angle ang: t — the run leg at the acute angle to the branch (the branch comes with the flow),
 * a — the other one. Null when the library has no tee for these DN and this angle.
 */
function pkTee(legs, i, j, k, c, ang) {
  const br = legs[k];
  // t is the run leg at the acute angle to the branch; at about 90° (a tie) it is the upstream one
  const up = x => (legs[x].host ? (legs[x].up ? 2 : 0) : legs[x].i > 0 ? 2 : 0) + legs[x].dir[2] * 0.3;
  const da = sfAngOf(br.dir, legs[i].dir) - sfAngOf(br.dir, legs[j].dir);
  const [ti, ai] = Math.abs(da) > 1 ? (da < 0 ? [i, j] : [j, i]) : up(i) >= up(j) ? [i, j] : [j, i];
  const t = legs[ti],
    a = legs[ai];
  const m = pkFind('tee', mt => mt.ang === ang && mt.dn.a === a.d && mt.dn.t === t.d && mt.dn.b === br.d);
  if (!m) return null;
  const mt = pkPort(m, 't').dir,
    mb = pkPort(m, 'b').dir;
  const A = Math.acos(Math.max(-1, Math.min(1, V3d(V3n(mt), V3n(mb))))) / D2R;
  const job = pkJob(m, 't', c, mt, mb, t.dir, pkAim(t.dir, br.dir, A));
  return { ...job, ti, ai, k, nd: { t: pkLeg(m, 't'), a: pkLeg(m, 'a'), b: pkLeg(m, 'b') } };
}
/**
 * The world direction of the offset of the small end of an eccentric reducer (the model +Z) at the point c of the pipe with the unit direction u: on a horizontal pipe down
 * (mode '' / 'bot': the bottoms of the two pipes are one line) or up (mode 'top': the tops); on a vertical pipe to the nearest wall, else along +X (mode 'top': away from it).
 * The vector is brought to the plane normal to u.
 */
function pkEccDir(c, u, mode) {
  const vert = Math.abs(u[2]) >= 0.7;
  let w = vert ? sfClampUp(c, u) : [0, 0, mode === 'top' ? 1 : -1];
  if (vert && mode === 'top') w = V3m([0, 0, 0], w, -1);
  const v = V3s(w, V3m([0, 0, 0], u, V3d(w, u)));
  return V3l(v) < 1e-6 ? [1, 0, 0] : V3n(v);
}
/**
 * Reducer PKR / PKRK for the legs big and sm at the point c (the short one is taken first, then the long one) or null (mode 'axis' of the pipe, property `sred`: the parametric one).
 * The models are eccentric as the maker made them: the axis of the small end is offset by meta.ecc towards +Z of the model, the flat side. The model stands with +Z to the bottom (pkEccDir),
 * the vertex c is on the axis of the big end; lift is the vector the small pipe (and all that is connected beyond it) moves by to stand on the axis of the port b.
 */
function pkReducer(big, sm, c) {
  const mode = big.e.sred === 'top' ? 'top' : big.e.sred === 'axis' ? 'axis' : '';
  if (mode === 'axis') return null;
  const m =
    pkFind('reducer', mt => mt.short && mt.dn.a === big.d && mt.dn.b === sm.d) ||
    pkFind('reducer', mt => !mt.short && mt.dn.a === big.d && mt.dn.b === sm.d);
  if (!m) return null;
  const w2 = pkEccDir(c, big.dir, mode);
  const job = pkJob(m, 'a', c, pkPort(m, 'a').dir, m.meta.eccDir || [0, 0, 1], big.dir, w2);
  return { ...job, nd: [pkLeg(m, 'a'), pkLeg(m, 'b')], lift: V3m([0, 0, 0], w2, m.meta.ecc || 0) };
}
/** Coupling PKD of DN d between the legs l0 and l1 at the point c, or null. */
function pkCoupling(d, l0, l1, c) {
  const m = pkFind('coupling', mt => mt.dn.a === d && mt.dn.b === d);
  if (!m) return null;
  const job = pkJob(m, 'b', c, pkPort(m, 'b').dir, [1, 0, 0], l1.dir, pkSide(l1.dir));
  return { ...job, nd: [pkLeg(m, 'a'), pkLeg(m, 'b')] };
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
 * Planar frame: the incoming axis is +x, the corner point q is the origin. Returns { occ (what the bend takes of each leg, the larger one, mm), occI, occO (of the incoming and of the outgoing leg),
 * parts: [{ k: 'e', E (entry), V (corner), X (exit), wi, wo (unit directions), ang, m? (the record of the elbow) } | { k: 'i', A, B, direct? }], mdl, kin, kout }.
 * Of the series POLO-KAL NG (e is the pipe) with the elbows PKB in the library the elbows are the models: the socket b is the entry, the spigot a the exit, the legs are asymmetric,
 * the elbows follow one another directly (the spigot of the first one stands in the socket of the next) — the inserts are not used. kin / kout: what the pipe needs at the entry / exit.
 */
export function sfitChain(d, els, t, ins, e) {
  const sum = els.reduce((a, b) => a + b, 0) || 1;
  const as = els.map(a => (a * t) / sum);
  const recs = e && sfitSer(e) === 'polokal' ? els.map(a => pkElbowRec(d, a)) : null;
  const mdl = !!recs && recs.every(Boolean);
  // the elbows of the models turn by their own angles, and the chain is turned so that its exit looks exactly along the outgoing leg: the piece
  // after it then lies on the leg with the slope of the leg (87,5° under a drop: the entry leans off the vertical by the few degrees instead)
  let th = mdl ? t - sum : 0;
  let pos = [0, 0];
  const parts = [];
  for (let i = 0; i < els.length; i++) {
    const rc = mdl ? recs[i] : null;
    const z = elbowZ({ t: 'sock' }, d, els[i]);
    const zi = rc ? pkTrim(rc, 'b') : z,
      zo = rc ? pkTrim(rc, 'a') : z;
    const wi = [Math.cos(th * D2R), Math.sin(th * D2R)];
    th += rc ? els[i] : as[i];
    const wo = [Math.cos(th * D2R), Math.sin(th * D2R)];
    const V = [pos[0] + wi[0] * zi, pos[1] + wi[1] * zi];
    const X = [V[0] + wo[0] * zo, V[1] + wo[1] * zo];
    parts.push({ k: 'e', E: pos, V, X, wi, wo, ang: rc ? els[i] : as[i], ...(rc ? { m: rc } : {}) });
    pos = X;
    if (i < els.length - 1 && (rc || ins > 0)) {
      const gap = rc ? pkPort(rc, 'a').stop : ins;
      const B = [X[0] + wo[0] * gap, X[1] + wo[1] * gap];
      parts.push({ k: 'i', A: X, B, ...(rc ? { direct: true } : {}) });
      pos = B;
    }
  }
  const sn = Math.sin(t * D2R),
    cs = Math.cos(t * D2R);
  if (Math.abs(sn) < 1e-3) return { occ: 0, occI: 0, occO: 0, parts: [] };
  const b = pos[1] / sn,
    a = pos[0] - b * cs;
  const sh = q => [q[0] - a, q[1]];
  for (const p of parts) for (const k of ['E', 'V', 'X', 'A', 'B']) if (p[k]) p[k] = sh(p[k]);
  const occ = Math.max(a, b);
  return {
    occ,
    occI: mdl ? a : occ,
    occO: mdl ? b : occ,
    parts,
    mdl,
    ...(mdl ? { kin: { need: 'spig', stop: pkPort(recs[0], 'b').stop }, kout: { need: 'sock', stop: 0 } } : {})
  };
}
/**
 * The least length of a straight leg of the route of the sewer pipe e, mm between its two corner points: the leg holds the fittings of its two ends and
 * a piece of a pipe between them (the auto route keeps its legs not shorter: sewer-gen.js). a — the start of the leg, b — its end; an end is 'turn'
 * (an elbow 45°), 'drop' (the elbow 87,5° under a vertical piece), { tee: DN of the line joined } (the branch of a tee 45°) or null (a port, a free
 * end). POLO-KAL NG: the piece is a socket and the spigot that stands in the next socket up to its stop; the other series ask for no piece.
 */
export function sfitLegMin(e, a, b) {
  const polo = sfitSer(e) === 'polokal';
  const sk = polo ? pkSockRec(e.d) : null;
  const occ = (x, out) => {
    if (!x) return 0;
    if (x.tee) {
      const m = polo ? pkFind('tee', mt => mt.dn.a === x.tee && mt.dn.b === e.d && mt.ang === 45) : null;
      return m ? pkTrim(m, 'b') : sfitTeeDims(x.tee, e.d, 45).Lb;
    }
    const ch = sfitChain(e.d, [x === 'drop' ? 87.5 : 45], x === 'drop' ? 90 : 45, 0, e);
    return out ? ch.occO : ch.occI;
  };
  return occ(a, true) + occ(b, false) + (sk ? sk.meta.ext + pkPort(sk, 'b').stop : 0);
}
/**
 * The room a tee 45° for a branch of DN db takes on a straight leg of the sewer pipe e, mm from the two corner points of the leg to the point of the
 * tee: { up (from the start of the leg, against the flow), down (to its end) } — the bend of the corner, the arm of the tee and a piece of a pipe
 * between them (POLO-KAL NG; the other series ask for no piece). The auto route joins a line not nearer to its corners (sewer-gen.js).
 */
export function sfitTeeRoom(e, db) {
  const polo = sfitSer(e) === 'polokal';
  const sk = polo ? pkSockRec(e.d) : null;
  const piece = sk ? sk.meta.ext + pkPort(sk, 'b').stop : 0;
  const m = polo ? pkFind('tee', mt => mt.dn.a === e.d && mt.dn.b === db && mt.ang === 45) : null;
  const T = sfitTeeDims(e.d, db, 45);
  const ch = sfitChain(e.d, [45], 45, 0, e);
  return { up: ch.occO + (m ? pkTrim(m, 't') : T.Lh) + piece, down: (m ? pkTrim(m, 'a') : T.Lh) + piece + ch.occI };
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
      if (p.m) {
        // the elbow PKB of the manufacturer: the socket b to the entry, the spigot a to the exit (the model is not loaded yet: the parametric elbow below)
        const mod = libModel(p.m.id);
        if (mod) {
          const xf = fitXf(Vv, p.m.meta.c, pkPort(p.m, 'b').dir, pkPort(p.m, 'a').dir, V3s(E, Vv), V3s(X, Vv));
          libModelPut(mb, mod, ['body'], xf);
          continue;
        }
      }
      mb.tag(`Отвод ${Math.round(p.ang)}°`);
      mb.sweep(sfCurve(E, Vv, X, 10), r + 2, col, 18);
      sfCollar(mb, E, V3n(V3s(Vv, E)), d);
      sfCollar(mb, X, V3n(V3s(Vv, X)), d);
    } else if (!p.direct) {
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
  return m || { own: [], trims: new Map(), ends: new Map(), splits: [], touch: [] };
}
/** Cut of the pipe end i (0 or last) at its fitting, mm. */
export const sfitTrim = (e, i) => sfitInfo(e).trims.get(i) || 0;
/** What the pipe end i needs at its fitting of POLO-KAL NG: { need: 'sock' | 'spig', stop } or null (no model fitting: a free end, a port, the old series). */
export const sfitEndNeed = (e, i) => sfitInfo(e).ends.get(i) || null;
/** Splits of the run of the segment k: [{ t (from the start of the segment), h, lo, hi (what the fitting takes on the lower / on the upper side), nLo, nHi (the needs of the two run ends) }] sorted by t. */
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
    if (!byPipe.has(e.id)) byPipe.set(e.id, { own: [], trims: new Map(), ends: new Map(), splits: [], touch: [] });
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
        // the offset of the third end: that of the record of the library (±25 mm); without a record the old window
        const ro = pkTeePOff(x.e.d, y.e.d, z.e.d);
        if (Math.abs(al) > 25 || (ro === null ? off < 90 || off > 145 : Math.abs(off - ro) > 25)) continue;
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
          trims: legs.map((l, k) => ({ e: l.e, i: l.i, mm: pk.trims[k], need: pk.nd[k].need, stop: pk.nd[k].stop })),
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
        legs.push({ e: host.e, i: -1, d: host.e.d, dir: [-host.u[0], -host.u[1], -host.u[2]], host: true, up: true });
      }
      const site = sfitClassify(legs, [host ? host.p.x : p.x, host ? host.p.y : p.y, host ? host.z : z]);
      if (host) site.host = { e: host.e, k: host.k, t: host.t };
      sfitRegister(site, slot, sites);
    } catch (err) {
      console.error('sewer-fit site', err);
    }
  }
  // the branch ports of the sewer riser of POLO-KAL NG (riser-sewer.js): the pipe ends with its spigot in the socket of the tee / cross / elbow of the riser, which stands exactly at the port
  for (const x of ends) {
    const rk = x.port && x.port.rk;
    if (!rk || sfitSer(x.e) !== 'polokal') continue;
    const sl = slot(x.e);
    const ei = x.i === 0 ? 0 : x.e.pts.length - 1;
    sl.trims.set(ei, rk.mm || 0);
    sl.ends.set(ei, { need: rk.need, stop: rk.stop });
  }
  // the 87.5° elbow at the outlet of a fixture takes its part of the pipe end
  for (const x of ends) {
    if (!x.port || !x.port.fix || x.port.rk || Math.abs(x.port.z - x.z) <= 2) continue;
    const m = slot(x.e).trims;
    const ch = sfitChain(x.e.d, [87.5], 90, 0, x.e);
    const ei = x.i === 0 ? 0 : x.e.pts.length - 1;
    // the pipe starts after the spigot of the elbow (it takes a socket) and ends in its socket (it ends with a spigot)
    m.set(ei, Math.round(x.i === 0 ? ch.occO : ch.occI));
    if (ch.mdl) slot(x.e).ends.set(ei, x.i === 0 ? ch.kout : ch.kin);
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
            ...(pk ? { mdl: pk, lo: pk.nd[0].mm, hi: pk.nd[1].mm, nLo: pk.nd[0], nHi: pk.nd[1] } : {})
          };
          sfitRegister(site, slot, sites);
        }
      }
    } catch (err) {
      console.error('sewer-fit comp', err);
    }
  }
  sfitLifts(sites, slot);
  return { sites, byPipe };
}
/**
 * The lifts of the pipes behind the eccentric reducers: the pipes joined by the sites (not by the reducers with a lift) are one rigid group; a reducer moves the group of its small pipe
 * by the offset of the port b against the group of its big pipe. Writes slot(e).lift = [x, y, z] and slot(e).liftBy (the reducer sites the lift comes from).
 */
function sfitLifts(sites, slot) {
  const red = sites.filter(s => s.lift && s.smE && s.ownE);
  if (!red.length) return;
  const par = new Map();
  const find = a => {
    if (!par.has(a)) par.set(a, a);
    while (par.get(a) !== a) {
      par.set(a, par.get(par.get(a)));
      a = par.get(a);
    }
    return a;
  };
  for (const s of sites) {
    if (red.includes(s)) continue;
    const ids = s.legs.map(l => l.e.id);
    for (const id of ids) par.set(find(id), find(ids[0]));
  }
  const lift = new Map(),
    by = new Map();
  const todo = red.filter(s => find(s.ownE.id) !== find(s.smE.id));
  const targets = new Set(todo.map(s => find(s.smE.id)));
  for (const s of todo) {
    const g = find(s.ownE.id);
    if (targets.has(g)) continue;
    lift.set(g, [0, 0, 0]);
    by.set(g, []);
  }
  for (let moved = true; moved; ) {
    moved = false;
    for (const s of todo) {
      const a = find(s.ownE.id),
        b = find(s.smE.id);
      if (!lift.has(a) || lift.has(b)) continue;
      lift.set(b, V3m(lift.get(a), s.lift, 1));
      by.set(b, [...by.get(a), s]);
      moved = true;
    }
  }
  for (const [id, sl] of sfSlotsOf(slot, sites)) {
    const g = find(id);
    if (lift.has(g) && by.get(g).length) Object.assign(sl, { lift: lift.get(g), liftBy: by.get(g) });
  }
}
/** The slots of all the pipes that the sites touch: [[id, slot]]. */
function sfSlotsOf(slot, sites) {
  const ids = new Map();
  for (const s of sites) for (const l of s.legs) ids.set(l.e.id, l.e);
  return [...ids].map(([id, e]) => [id, slot(e)]);
}
/**
 * The vector the 3D of the sewer pipe e is moved by, mm: behind an eccentric reducer POLO-KAL NG the pipe, its fittings, sockets, clamps and everything joined beyond it stand on the
 * axis of the small port of the reducer (the bottoms of the two pipes are one line). [0, 0, 0] where no reducer lifts it or its model file is not loaded.
 */
export function sfitLift(e) {
  const I = sfitInfo(e);
  return I.lift && I.liftBy.every(s => libModelReady(s.mdl.m.id)) ? I.lift : [0, 0, 0];
}

/** Puts a site into the tables: owner, trims of the ends, splits of the host. */
function sfitRegister(site, slot, sites) {
  sites.push(site);
  const ids = new Set(site.legs.map(l => l.e));
  const own = site.legs.filter(l => !l.host && l.i >= 0).map(l => l.e);
  const ownerPipe =
    site.ownE && own.includes(site.ownE)
      ? site.ownE
      : own.length
        ? own.reduce((a, b) => (b.id < a.id ? b : a))
        : site.legs[0].e;
  site.owner = ownerPipe.id;
  slot(ownerPipe).own.push(site);
  for (const e of ids) slot(e).touch.push(site);
  for (const t of site.trims) {
    const e = t.e;
    const i = t.i === 0 ? 0 : e.pts.length - 1;
    const m = slot(e).trims;
    m.set(i, Math.max(m.get(i) || 0, t.mm));
    if (t.need) slot(e).ends.set(i, { need: t.need, stop: t.stop, ...(t.soft ? { soft: true } : {}) });
  }
  if (site.host && site.h) {
    slot(site.host.e).splits.push({
      k: site.host.k,
      t: site.host.t,
      h: site.h,
      lo: site.lo ?? site.h,
      hi: site.hi ?? site.h,
      nLo: site.nLo || null,
      nHi: site.nHi || null,
      site
    });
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
  const endTrim = (l, mm, nd) => {
    if (!l.host && l.i >= 0)
      site.trims.push({
        e: l.e,
        i: l.i,
        mm,
        ...(nd ? { need: nd.need, stop: nd.stop, ...(nd.soft ? { soft: true } : {}) } : {})
      });
  };
  const polo = legs.every(l => sfitSer(l.e) === 'polokal');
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
      // a plug / collector does not decide how the last piece of the run is turned (soft); an inspection tee does
      endTrim(l, pk.trims[0], l.e.endfit === 'rev' ? pk.nd[0] : { ...pk.nd[0], soft: true });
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
        // PKD of the library: the two pipes end with spigots in its sockets
        const pk = polo ? pkCoupling(a.d, a, b, c) : null;
        if (pk) {
          site.mdl = pk;
          site.rows = [pkRow(pk.m)];
          endTrim(a, pk.nd[0].mm, pk.nd[0]);
          endTrim(b, pk.nd[1].mm, pk.nd[1]);
        }
      } else {
        site.kind = 'reducer';
        site.rows = [`Переход ${tg} DN${Math.max(a.d, b.d)}×${Math.min(a.d, b.d)}`];
        // PKR / PKRK: the spigot a is the big end (the pipe takes a socket on it), the socket b the small end
        const [big, sm] = a.d > b.d ? [a, b] : [b, a];
        const pk = polo ? pkReducer(big, sm, c) : null;
        if (pk) {
          site.mdl = pk;
          site.rows = [pkRow(pk.m)];
          // the model stands on the axis of the big pipe (its owner); the small pipe is lifted by the offset of the port b (sfitLifts)
          site.ownE = big.e;
          site.lift = pk.lift;
          site.smE = sm.e;
          endTrim(big, pk.nd[0].mm, pk.nd[0]);
          endTrim(sm, pk.nd[1].mm, pk.nd[1]);
        }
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
    site.ch = sfitChain(d, dc.c, turn, site.ins, a.e);
    // the first leg is the entry of the chain, the second the exit (the legs of the elbows PKB are asymmetric)
    endTrim(a, Math.round(site.ch.occI), site.ch.kin);
    endTrim(b, Math.round(site.ch.occO), site.ch.kout);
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
    else if (polo && Math.abs(a - 67.5) <= SF_TOL) site.ang = 67.5;
    else if (a >= 87.5 - SF_TOL) site.ang = 87.5;
    else {
      site.bad = `Нет тройника на ${Math.round(a)}° — стандартные тройники 45° и 87,5°`;
      site.ang = a;
    }
    const dm = sfitTeeDims(dr, br.d, site.ang);
    site.dims = dm;
    site.rows = [`Тройник ${tg} DN${dn(dr, br.d)} ${sfNum(site.ang)}°`];
    if (ra.d !== rb.d) site.rows.push(`Переход ${tg} DN${Math.max(ra.d, rb.d)}×${Math.min(ra.d, rb.d)}`);
    // PKEA of the library by DN of the run and of the branch and by the angle (a model: its own cuts of the three legs)
    const pk = polo && !site.bad ? pkTee(legs, i, j, k, c, site.ang) : null;
    if (pk) {
      site.mdl = pk;
      site.rows = [pkRow(pk.m)];
      const tr = {};
      tr[pk.ti] = pk.nd.t;
      tr[pk.ai] = pk.nd.a;
      tr[k] = pk.nd.b;
      site.dims = {
        Lh: Math.round(Math.max(pk.nd.t.mm, pk.nd.a.mm)),
        Lb: Math.round(pk.nd.b.mm)
      };
      for (const x of [i, j, k]) endTrim(legs[x], tr[x].mm, tr[x]);
      if (ra.host && rb.host) {
        // the run is the host pipe: the legs are the host's lower (the last of the legs) and upper side
        const lo = n - 1,
          hi = n - 2;
        site.lo = tr[lo].mm;
        site.hi = tr[hi].mm;
        site.nLo = tr[lo];
        site.nHi = tr[hi];
        site.h = Math.max(site.lo, site.hi);
      }
    } else {
      endTrim(ra, dm.Lh);
      endTrim(rb, dm.Lh);
      endTrim(br, dm.Lb);
      if (ra.host) site.h = dm.Lh;
    }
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
        // PKEA ×180° (the run and two opposite branches at 87.5°) of the library, without a host run
        const pk =
          polo && !site.bad && site.ang === 87.5 && legs.every(l => !l.host) ? pkCross180(legs, p1, p2, c) : null;
        if (pk) {
          site.mdl = pk;
          site.rows = [pkRow(pk.m)];
          site.dims = {
            Lh: Math.round(Math.max(pk.nd[0].mm, pk.nd[1].mm)),
            Lb: Math.round(Math.max(pk.nd[2].mm, pk.nd[3].mm))
          };
          pk.order.forEach((x, q) => endTrim(legs[x], pk.nd[q].mm, pk.nd[q]));
          return site;
        }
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
      for (const [i, mm, nd] of cc.trims) endTrim(legs[i], mm, nd);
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
    trims: idx.map((i, k) => [i, pk.trims[k], pk.nd[k]])
  };
}
/** Names of the elbow rows at the vertical stubs of the ends at the ports of fixtures (87.5° at the outlet). */
function sfStubRows(e) {
  const out = [];
  const zs = pipeZ(e);
  for (const en of pipeEnds(e)) {
    const q = portAt(en.p, 30, 'k');
    // only where the elbow is really put (sfitCorners): not at the tee of a riser — the pipe comes to it without an elbow
    if (q && q.fix && !q.rk && Math.abs(q.z - zs[en.i]) > 2) out.push({ key: 'sfst87', name: sfitElbowName(e, 87.5) });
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
    [...I.ends].map(([k, v]) => k + v.need + v.stop).join(',') +
    '|' +
    sfitLift(e).map(v => Math.round(v * 10)) +
    '|' +
    e.sturn +
    e.sser +
    e.sred +
    e.slen +
    e.endfit +
    e.comp +
    pkReady(e)
  );
}

/** Key of the readiness of the model files the pipe e may draw (sockets, elbows of its bends, clamps, plates, connecting clamps) and of its fixing options. */
function pkReady(e) {
  if (sfitSer(e) !== 'polokal') return '';
  const f = r => (r ? (libModelReady(r.id) ? 1 : 2) : 0);
  const asv = sfitAsvOn(e);
  return [
    '|',
    f(pkSockRec(e.d)),
    f(sfitClipRec(e)),
    e.sclip,
    e.sfix,
    asv ? f(sfitAsvRec(e)) : 0,
    sfitFix(e) === 'plate' ? f(pkFind('plate', () => true)) + f(pkFind('iso', () => true)) : 0,
    sfitCorners(e)
      .flatMap(c => c.ch.parts.filter(p => p.m).map(p => f(p.m)))
      .join('')
  ].join(',');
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
      if (nr.d < 40) rg.push([nr.s - sp.lo, nr.s + sp.hi]);
    }
    for (const c of cn) {
      const nr = sfNearS(path, c.q);
      if (nr.d < 40) rg.push([nr.s - c.ch.occI, nr.s + c.ch.occO]);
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
    if (!q || !q.fix || q.rk || Math.abs(q.z - zs[en.i]) <= 2) continue;
    const L = sfEndLeg(e, zs, en.i);
    const up = q.z > zs[en.i] ? 1 : -1;
    const dn = [0, 0, up];
    const u = en.i === 0 ? [0, 0, -up] : V3n([-L.dir[0], -L.dir[1], -L.dir[2]]);
    const v = en.i === 0 ? L.dir : dn;
    const t = sfAngOf(u, v);
    if (t < 20) continue;
    out.push({ q: L.p, u, v, ch: sfitChain(e.d, [87.5], t, 0, e), stub: true });
  }
  return out;
}
/**
 * The pipe e of the series POLO-KAL NG as separate parts for an assembly (plumbing/asm-sewer-mep.js: «open the auto route in the MEP mode»), in the level:
 * the fittings the pipe owns and the elbows of its bends — { rec (the id of the record), xf (model point → level point) }; the pieces of its runs and the
 * inserts between the elbows of a bend — { run: { a (the plain end), z (the unit direction from it to the socket), len, sock (the pipe has its socket),
 * stock, cut } }. The same places the 3D of the pipe draws them at (sfDrawBend, sfitDrawSite3, sfitDrawSockets).
 */
export function sfitAsmParts(e) {
  const out = [];
  if (!sfitOn(e) || sfitSer(e) !== 'polokal') return out;
  for (const c of sfitCorners(e)) {
    const k = V3d(c.u, c.v);
    const side = [c.v[0] - c.u[0] * k, c.v[1] - c.u[1] * k, c.v[2] - c.u[2] * k];
    if (V3l(side) < 1e-6) continue;
    const n = V3n(side);
    for (const p of c.ch.parts) {
      if (p.k === 'e' && p.m) {
        const E = sfW(c.q, c.u, n, p.E),
          Vv = sfW(c.q, c.u, n, p.V),
          X = sfW(c.q, c.u, n, p.X);
        out.push({
          rec: p.m.id,
          xf: fitXf(Vv, p.m.meta.c, pkPort(p.m, 'b').dir, pkPort(p.m, 'a').dir, V3s(E, Vv), V3s(X, Vv))
        });
      } else if (p.k !== 'e' && !p.direct && p.A && p.B) {
        const A = sfW(c.q, c.u, n, p.A),
          B = sfW(c.q, c.u, n, p.B);
        const len = V3l(V3s(B, A));
        if (len > 1) out.push({ run: { a: A, z: V3n(V3s(B, A)), len, sock: false, stock: 0, cut: true } });
      }
    }
  }
  for (const s of sfitInfo(e).own) if (s.mdl && s.mdl.m) out.push({ rec: s.mdl.m.id, xf: s.mdl.xf });
  for (const run of pipeModules(e).runs) {
    if (run.L < 1) continue;
    for (const pc of run.pieces) {
      const sd = pc.sd < 0 ? -1 : 1;
      const z = sd < 0 ? v3neg(run.u3) : run.u3;
      const J = V3m(run.a3, run.u3, pc.ext ? pc.bj : sd > 0 ? pc.at + pc.L : pc.at);
      // a piece whose socket is not made (its end goes into a socket of a fitting) is a plain tube up to the place of the mouth
      const more = pc.ext && pc.nosock ? pc.ext : 0;
      out.push({
        run: {
          a: V3m(J, z, -pc.L),
          z,
          len: pc.L + more,
          sock: !!pc.ext && !pc.nosock,
          stock: pc.stock || 0,
          cut: !!pc.cut,
          spec: pc.L
        }
      });
    }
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

/* ---------- POLO-KAL NG: sockets of the pipes, clamps, connecting clamps ASV ---------- */

/** The opposite 3D vector. */
const v3neg = v => [-v[0], -v[1], -v[2]];
/**
 * Draws the sockets PKEM at the pieces of the pipe e (the models of the library; the pipe itself is the swept tube). Returns false when the pipe has no record or the file is not loaded:
 * the caller then draws the parametric sockets.
 */
export function sfitDrawSockets(e, mb, M) {
  const sk = sfitSer(e) === 'polokal' ? pkSockRec(e.d) : null;
  if (!sk) return false;
  const mod = libModel(sk.id);
  if (!mod) return false;
  for (const run of M.runs) {
    if (run.L < 1) continue;
    for (const pc of run.pieces) {
      if (!pc.ext || pc.nosock) continue;
      // the model: z along the socket from the pipe to the mouth, the junction at its origin
      const z = pc.sd < 0 ? v3neg(run.u3) : run.u3;
      libModelPut(mb, mod, ['body'], fitXf(V3m(run.a3, run.u3, pc.bj), sk.meta.c, [0, 0, 1], [1, 0, 0], z, pkSide(z)));
    }
  }
  return true;
}
/** The unit direction «up» of a clamp on the pipe at the point p with the direction u: up for a horizontal pipe, to the nearest wall for a vertical one. */
function sfClampUp(p, u) {
  if (Math.abs(u[2]) < 0.7) return [0, 0, 1];
  let best = null;
  for (const w of query('wall', x => visible(x))) {
    const q = segPt(w.a, w.b, P(p[0], p[1])),
      d = dist(q, P(p[0], p[1]));
    if (!best || d < best.d) best = { d, v: [q.x - p[0], q.y - p[1], 0] };
  }
  return best && V3l(best.v) > 1 ? V3n(best.v) : [1, 0, 0];
}
/**
 * Draws the clamps POLO-CLIP at the points CL of the pipe e (near(PATHS, c) gives the point of the 3D path and its direction). The nut socket of a clamp looks to the surface it is fixed to
 * (fx[i].dir, from pipeClampFix; without fx — up, or to the nearest wall on a vertical pipe), the rod goes from the socket to the surface (drawClampRod). With sfix = 'plate' the support
 * plate RBT with the noise insulator stands on the surface under the rod. Returns false when there is no record for the DN or the file is not loaded (the caller draws the old clamps).
 * upv — the unit direction of the socket for all clamps (the sewer riser: to its wall).
 */
export function sfitDrawClamps(e, mb, PATHS, CL, near, upv, fx) {
  const rec = sfitClipRec(e);
  if (!rec) return false;
  const mod = libModel(rec.id);
  if (!mod) return false;
  const ring = rec.meta.rings[e.d];
  const plate = sfitFix(e) === 'plate' ? pkFind('plate', () => true) : null,
    iso = plate ? pkFind('iso', () => true) : null;
  const pm = plate && libModel(plate.id),
    im = iso && libModel(iso.id);
  const top = clampTop(e.d, { ser: 'polokal', clip: e.sclip });
  CL.forEach((c0, i) => {
    const at = near(PATHS, c0);
    if (!at) return;
    const it = fx && fx[i];
    const up = it ? it.dir : upv || sfClampUp(at.p, at.u);
    libModelPut(mb, mod, ['d' + e.d], fitXf(at.p, ring.c, [0, 0, 1], rec.meta.up, at.u, up));
    const upN = V3n(V3s(up, V3m([0, 0, 0], at.u, V3d(up, at.u))));
    if (it) drawClampRod(mb, at.p, { ...it, dir: upN }, top);
    if (pm && it && (it.kind === 'wall' || it.kind === 'ceil')) {
      // the stack lies on the surface as on the clamp before: the plate, over it the insulator (6 mm of it stands over the plate), its top face is on the surface
      const side = V3n(v3x(at.u, upN)),
        up6 = im ? (iso.meta || {}).up || 6 : 0;
      const t0 = V3m(at.p, upN, it.t - up6 - plate.meta.h);
      libModelPut(mb, pm, ['body'], fitXf(t0, [0, 0, 0], [0, 0, 1], [0, 1, 0], upN, side));
      if (im)
        libModelPut(mb, im, ['body'], fitXf(V3m(t0, upN, plate.meta.h), [0, 0, 0], [0, 0, 1], [1, 0, 0], upN, at.u));
    }
  });
  return true;
}
/**
 * The sockets of the pipe e that are joints (the places for the connecting clamps ASV): [{ c (the point on the axis of the pipe at the middle of the clamp), u (the axis) }]. The clamp
 * stands on the socket at its mouth: on the sockets of the pieces (where they take a spigot of a neighbour or of a fitting), on the sockets of the fittings at the ends of the runs
 * and between the elbows of a bend.
 */
function sfitAsvJoints(e, M) {
  const rec = sfitAsvOn(e) ? sfitAsvRec(e) : null;
  if (!rec || !sfitOn(e)) return [];
  const w = rec.meta.w;
  const out = [];
  for (const run of (M || pipeModules(e)).runs) {
    if (run.L < 1) continue;
    const { a3, b3, u3, nd0, nd1 } = run;
    for (const pc of run.pieces) {
      if (!pc.ext || pc.nosock) continue;
      // a socket at an end of the run without a fitting is a free socket: no joint
      if (pc.mouth < 1 && !(nd0 && !nd0.soft && nd0.need === 'sock')) continue;
      if (pc.mouth > run.L - 1 && !(nd1 && !nd1.soft && nd1.need === 'sock')) continue;
      out.push({ c: V3m(a3, u3, pc.mouth - pc.sd * (w / 2)), u: u3 });
    }
    // the spigot of the pipe in a socket of a fitting: the clamp on that socket, behind its mouth
    if (nd0 && nd0.need === 'spig') out.push({ c: V3m(a3, u3, nd0.stop - w / 2), u: u3 });
    if (nd1 && nd1.need === 'spig') out.push({ c: V3m(b3, u3, -nd1.stop + w / 2), u: u3 });
  }
  for (const c of M ? [] : sfitCorners(e)) {
    const parts = c.ch.parts.filter(p => p.k === 'e' && p.m);
    if (parts.length < 2) continue;
    const side = V3s(c.v, V3m([0, 0, 0], c.u, V3d(c.u, c.v)));
    if (V3l(side) < 1e-6) continue;
    const n = V3n(side);
    for (let i = 1; i < parts.length; i++) {
      // the socket b of the next elbow: the mouth is back from the stop point E by the stop, the clamp is ahead of the mouth
      const E = sfW(c.q, c.u, n, parts[i].E),
        X = sfW(c.q, c.u, n, parts[i - 1].X);
      const dir = V3n(V3s(E, X));
      const stop = pkPort(parts[i].m, 'b').stop;
      out.push({ c: V3m(E, dir, -stop + w / 2), u: dir });
    }
  }
  return out;
}
/**
 * Draws the connecting clamps ASV on the socket joints of the pipe e (the property «защита от расстыковки»). Returns false when there is nothing to draw or no loaded file.
 * M — the runs of a pipe that is not in the document (the sewer riser), the default is pipeModules(e).
 */
export function sfitDrawAsv(e, mb, M) {
  const rec = sfitAsvOn(e) ? sfitAsvRec(e) : null;
  if (!rec) return false;
  const mod = libModel(rec.id);
  if (!mod) return false;
  for (const j of sfitAsvJoints(e, M))
    libModelPut(mb, mod, ['body'], fitXf(j.c, rec.meta.c, [0, 0, 1], [1, 0, 0], j.u, pkSide(j.u)));
  return true;
}
/**
 * The specification rows of the fixing of the pipe e in the series POLO-KAL NG: the clamps by the article (n — how many clamps the pipe has), with sfix = 'plate' the support plates and
 * the noise insulators (one of each per clamp), the connecting clamps ASV (the joints). [{ key, name, q }]; empty where the library has no record for the DN.
 * M — the runs of a pipe that is not in the document (the sewer riser), the default is pipeModules(e).
 */
export function sfitFixRows(e, n, M) {
  if (!sfitOn(e)) return [];
  const out = [];
  const rec = sfitClipRec(e);
  if (rec && n) {
    out.push({ key: 'pkclip' + rec.art, name: pkRow(rec), q: n });
    if (sfitFix(e) === 'plate') {
      const pl = pkFind('plate', () => true),
        is = pkFind('iso', () => true);
      if (pl) out.push({ key: 'pkplate' + pl.art, name: pkRow(pl), q: n });
      if (is) out.push({ key: 'pkiso' + is.art, name: pkRow(is), q: n });
    }
  }
  const asv = sfitAsvOn(e) ? sfitAsvRec(e) : null;
  if (asv) {
    const q = sfitAsvJoints(e, M).length;
    if (q) out.push({ key: 'pkasv' + asv.art, name: pkRow(asv), q });
  }
  return out;
}
/** Does the pipe e use the clamps of the series (a record for its DN): then the old row «Хомут с резиновым уплотнением» is not written. */
export const sfitHasClip = e => !!sfitClipRec(e);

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
 * of the others (a simple greedy packing, the longest piece first). Returns [{ key, name, q }] per material and DN. extra — [{ e, runs }] of the pipes that are not in the document (the sewer risers).
 */
export function sfitPurchase(ents, extra) {
  const groups = new Map();
  const add = (e, runs) => {
    // POLO-KAL NG: the stock is the same for every material label, so the offcuts of all its pipes (and of the risers) are shared
    const pk = sfitSer(e) === 'polokal';
    const gk = (pk ? 'pk' : e.mat) + '|' + e.d;
    const g = groups.get(gk) || { e, pk, whole: new Map(), cuts: [] };
    groups.set(gk, g);
    for (const run of runs)
      for (const pc of run.pieces) {
        if (pc.cut) g.cuts.push({ L: pc.L, stock: pc.stock });
        else g.whole.set(pc.stock, (g.whole.get(pc.stock) || 0) + 1);
      }
  };
  for (const e of ents) if (sfitOn(e)) add(e, pipeModules(e).runs);
  for (const x of extra || []) add(x.e, x.runs);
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
        key: 'sfbuy' + (g.pk ? 'pk' : g.e.mat) + g.e.d + '_' + stock,
        name: `К закупке: ${sfitPipeName(g.e, stock)} (с учётом раскроя обрезков)`,
        q
      });
  }
  return out;
}
