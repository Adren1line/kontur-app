/**
 * blocks/plumbing/pipes
 *
 * Pipes: systems, materials, catalogue fittings, the pipe element type.
 */
import { migrate } from '../../app/migrate.js';
import { S, documentState, ensureLayer, ovDraw, overlayVis, view, visible } from '../../core/document.js';
import { $, C, D2R, TAU, cin, ctx } from '../../core/env.js';
import { P, add, ang, clamp, cross, dist, dot, fmt, fmtNum, len, mid, mul, nrm, segPt, sub } from '../../core/geom.js';
import { MB, roundPath } from '../../core/mesh.js';
import { XT } from '../../core/xt.js';
import { hideMenus, placePop } from '../../ui/toolbar.js';
import { byId, floorAt, lvCur, slabUnder } from '../building/index.js';
import { hex2rgb, skinAnchors, skinGet, skinsState } from '../catalog/index.js';
import { defineTools, mkPipe, pipeLen3, startCmd } from '../commands/index.js';
import { LP, allInstPorts, plen, portHooks, rgbHex } from '../routing/index.js';
import { cR, esc, escNum, log, xGroups } from '../uikit/index.js';
import { blend, captionBox, captionBoxRot, hexA, pathPoly, seg, snapHooks, w2s } from '../view2d/index.js';
import { meshGroup } from '../view3d/index.js';
import { sewSlopeMin } from './asm-sewer-sim.js';
import { clampCfg, clampRodRows, clampToggle, clampTop, drawClampRod } from './clamp-fix.js';
import { addCrossoverHumps, crossOf, crossoverFittings, drawPipeCrossings } from './crossings.js';
import { pipeInWallZone, pipeScreedZ } from './drains.js';
import { FIXK, FIX_PORT_DIR } from './fixtures.js';
import { GOFS_COL, GOF_MAT, gofDepth, gofPitch, gofRmin, gofSpec } from './gofra-data.js';
import { BEND_K, bendKey, bendPlan, bendRmin } from './pipe-bend.js';
import { drawModuleClips, pipeModuleClips } from './pipe-bundles.js';
import {
  fitBendAt,
  fitEligible,
  fitEndJob,
  fitGof,
  fitKey,
  fitNoElbowRec,
  fitOwnedRows,
  fitPlan,
  fitPortStub,
  fitPprEnd,
  fitReady,
  fitStubKey,
  fitTurnJob
} from './pipe-fit.js';
import { pipeFrameBodies } from './pipe-frame.js';
import { drawHolders, holderClampCount, holderKey, holderKind, holderRows, holderTakesClamp } from './pipe-holders.js';
import { pwBuild3, pwDraw, pwKey, pwPath, pwRows, pwSpec } from './pipe-inwall.js';
import {
  VMAX,
  clampStep,
  insTh,
  pipeClampFix,
  pipeClamps,
  pipeCol,
  pipeHyd,
  pipeReal,
  pipeTeesOf,
  sewerChecks
} from './pipe-network.js';
import { pipeWallPasses } from './pipe-wall-pass.js';
import { gofraTube } from './plumb-parts.js';
import {
  PK_DIAMS,
  sfitChain,
  sfitCols,
  sfitCutName,
  sfitCutPaths,
  sfitDraw3,
  sfitDrawAsv,
  sfitDrawClamps,
  sfitDrawPlan,
  sfitDrawSockets,
  sfitElbowName,
  sfitEndNeed,
  sfitFixRows,
  sfitHasClip,
  sfitInsDef,
  sfitKey,
  sfitLens,
  sfitLift,
  sfitOn,
  sfitPipeName,
  sfitRows,
  sfitRunPieces,
  sfitSer,
  sfitSplits,
  sfitTrim
} from './sewer-fit.js';

/* ---------- water supply, sewage, heating pipes ---------- */
export const PSYS = {
  hvs: { n: 'В1', full: 'Холодная вода (ХВС)', col: '#4a8ef0', g: 'hvs', kind: 'water' },
  gvs: { n: 'Т3', full: 'Горячая вода (ГВС)', col: '#e8584f', g: 'gvs', kind: 'water' },
  gvc: { n: 'Т4', full: 'Циркуляция ГВС', col: '#e89a4f', g: 'gvs', kind: 'water' },
  k: { n: 'К1', full: 'Канализация бытовая', col: '#a08060', g: 'k', kind: 'sewer' },
  ot: { n: 'Т1', full: 'Отопление, подача', col: '#d36ac9', g: 'ot', kind: 'heat' },
  otr: { n: 'Т2', full: 'Отопление, обратка', col: '#8f6ad3', g: 'ot', kind: 'heat' },
  chs: { n: 'Т11', full: 'Холодоснабжение, подача', col: '#2fb4d8', g: 'ch', kind: 'heat' },
  chr: { n: 'Т21', full: 'Холодоснабжение, обратка', col: '#2a7fa6', g: 'ch', kind: 'heat' }
};
export const PMAT = {
  water: ['PE-Xc (PEX) сшитый полиэтилен', 'PPR PN20 армированный', 'Металлопластик PE-Al-PE', 'Нержавеющая гофра'],
  sewer: ['ПП серый (внутренняя)', 'ПП малошумный', 'ПВХ'],
  heat: ['PE-Xc (PEX) сшитый полиэтилен', 'PPR PN25 со стекловолокном', 'Металлопластик PE-Al-PE', 'Медь']
};
/** The old name of the PE-Xc pipe material (older projects store it): the projects are read with the new name. */
const MAT_PEX_OLD = 'PEX-a сшитый полиэтилен';
migrate.step(() => {
  for (const e of S.ents) if (e.mat === MAT_PEX_OLD) e.mat = 'PE-Xc (PEX) сшитый полиэтилен';
}, 55);
export const PD = { water: [16, 20, 25, 32, 40], sewer: [32, 40, 50, 75, 110], heat: [16, 20, 25, 32] };
export const pkind = e => (PSYS[e.sys] || PSYS.hvs).kind;
export function pipeZ(e) {
  if (e.lay === 'screed' && pkind(e) !== 'sewer' && typeof floorAt === 'function')
    return e.pts.map(p => pipeScreedZ(e, p));
  const zs = [e.pts[0] && e.pts[0].z != null ? e.pts[0].z : e.z];
  for (let i = 1; i < e.pts.length; i++) {
    const p = e.pts[i];
    zs.push(p.z != null ? p.z : zs[i - 1] - (pkind(e) === 'sewer' ? (e.slope || 0) * dist(e.pts[i - 1], p) : 0));
  }
  return zs;
}
/* The plan asks for the connection points of every fixture in every frame (pipe ends, joints): a manifold node lays
   out its whole assembly for that (15 ms a frame on the test house). The points are kept per fixture until the
   document changes or the fixture itself does (a drag changes it without a document change). Callers get copies. */
const portsMemo = new WeakMap();
/**
 * The suppliers of the connection points of the elements that are not fixtures, in the format of the fixtures (portsOf): the view of an assembly →
 * fn(e) → [{ s, d, p, z, n, fix: e, rk? }]. The sewer riser assembly (asm-riser.js, view 'riser') gives the branches of its tees: the auto route, the
 * snaps of the pipe command and the end of a pipe at the riser read them as they read the ports of a fixture.
 */
export const portsBy = new Map();
/** Does the element give connection points in the format of the fixtures: a fixture or an assembly with a supplier of its view (portsBy). */
const hasFixPorts = f => !!f && (f.type === 'fix' || (!!f.parts && portsBy.has(f.view)));
export function portsOf(f) {
  const key = documentState.docVer + '|' + skinsState.ver + '|' + JSON.stringify(f);
  const m = portsMemo.get(f);
  if (m && m.key === key) return m.ps.map(q => ({ ...q }));
  const ps = portsOf0(f);
  portsMemo.set(f, { key, ps });
  return ps.map(q => ({ ...q }));
}
function portsOf0(f) {
  if (f.parts && f.view) {
    const fn = portsBy.get(f.view);
    return fn ? fn(f) : [];
  }
  const K = FIXK[f.kind];
  if (!K) return [];
  // a user model of the fixture brings its own connection anchors: the pipes go to them
  const own = skinGet('fix.' + f.kind) ? skinAnchors('fix.' + f.kind) : null;
  return K.ports(f).map(q => {
    if (own) {
      const kk = q.s === 'ot' ? 'heat' : q.s;
      const a = own.find(o => !o.used && o.k === kk);
      if (a) {
        a.used = true;
        q = { ...q, x: a.p[0], y: a.p[1], z: a.p[2] };
      }
    }
    const p = LP(f, q.x, q.y);
    const dirOf = FIX_PORT_DIR[f.kind];
    const dir = q.dir || (dirOf && (PSYS[q.s] || {}).kind === 'water' ? dirOf(q, f) : null);
    // dir (a unit vector in the axes of the fixture) → the direction of the outlet in the plan: dirW
    const o = dir && LP(f, 0, 0),
      w = dir && LP(f, dir[0], dir[1]);
    // elb — the fitting the outlet has already (a wall elbow): where the pipe ends in it (seat, the level) and the direction it comes from
    const L = q.elb,
      s = L && LP(f, L.x, L.y),
      z0 = L && LP(f, 0, 0),
      w0 = L && LP(f, L.dir[0], L.dir[1]);
    const elb = L
      ? { elb: { ...L, dir: [w0.x - z0.x, w0.y - z0.y, L.dir[2]] }, seat: [s.x, s.y, (f.z || 0) + L.z] }
      : null;
    return {
      ...q,
      p,
      z: (f.z || 0) + q.z,
      fix: f,
      ...elb,
      ...(dir ? { dir, dirW: [w.x - o.x, w.y - o.y, dir[2]] } : {})
    };
  });
}
/** Snap source for the plan: connection points of fixtures and catalogue anchors near w (radius R). */
snapHooks.ports = (w, R) => {
  const out = [];
  for (const f of S.ents) {
    if (!hasFixPorts(f) || !visible(f) || dist(f.p, w) > R + 3000) continue;
    for (const q of portsOf(f)) if (dist(q.p, w) <= R) out.push(q);
  }
  for (const q of allInstPorts()) if (dist(q.p, w) <= R) out.push(q);
  return out;
};
// the ports of a fixture by its record, with stable names (routing entPorts): a docking of an assembly keeps the id of the fixture and the name of the port
portHooks.ent.push(f => (f.type === 'fix' ? portsOf(f) : null));
/**
 * The port nearest to the point p in the plan within tol (mm; g — the group of the system), or null. Ports at the same place in the plan (the outlets of a
 * manifold column, a stack of ports of one fixture) are told apart by the height: the nearest in z wins, so that the result does not depend on the order of the ports.
 */
export function portAt(p, tol, g) {
  tol = tol || Math.max(40, 8 / view.k);
  let best = null,
    bd = tol,
    bz = Infinity;
  const take = q => {
    const d = dist(q.p, p);
    const dz = typeof p.z === 'number' && typeof q.z === 'number' ? Math.abs(p.z - q.z) : 0;
    if (d < bd - 0.5 || (d < bd + 0.5 && dz < bz)) {
      bd = Math.min(bd, d);
      bz = dz;
      best = q;
    }
  };
  for (const f of S.ents) {
    if (!hasFixPorts(f) || !visible(f)) continue;
    for (const q of portsOf(f)) {
      if (g && (PSYS[q.s] || {}).g !== g) continue;
      take(q);
    }
  }
  // anchors of catalogue elements made in the converter (water, drain, heating)
  for (const q of allInstPorts()) {
    if (!q.s || (g && (PSYS[q.s] || {}).g !== g)) continue;
    take(q);
  }
  return best;
}
export function pipeEnds(e) {
  return [
    { p: e.pts[0], i: 0 },
    { p: e.pts[e.pts.length - 1], i: e.pts.length - 1 }
  ];
}
/* ---- real pipe modules: elbows from catalogue angles, stock lengths, sockets, bends ---- */
// Fitting dimensions are approximate (center-to-end); verify with the chosen manufacturer's catalogue.
export const PLIB = {
  'ПП серый (внутренняя)': {
    t: 'sock',
    n: 'раструбная ПП',
    ang: [15, 30, 45, 67.5, 87.5],
    len: [3000, 2000, 1500, 1000, 750, 500, 250, 150]
  },
  'ПП малошумный': {
    t: 'sock',
    n: 'раструбная малошумная',
    ang: [15, 30, 45, 67.5, 87.5],
    len: [2000, 1500, 1000, 750, 500, 250, 150]
  },
  ПВХ: { t: 'sock', n: 'раструбная ПВХ', ang: [15, 30, 45, 67.5, 87.5], len: [3000, 2000, 1000, 500] },
  'PPR PN20 армированный': { t: 'weld', n: 'сварка PPR', ang: [45, 90], stick: 4000 },
  'PPR PN25 со стекловолокном': { t: 'weld', n: 'сварка PPR', ang: [45, 90], stick: 4000 },
  Медь: { t: 'weld', n: 'пайка', ang: [45, 90], stick: 5000 },
  'PE-Xc (PEX) сшитый полиэтилен': { t: 'flex', n: 'гибкая, надвижные фитинги', ang: [90], R: 6 },
  'Металлопластик PE-Al-PE': { t: 'flex', n: 'гибкая, пресс-фитинги', ang: [90], R: 5 },
  'Нержавеющая гофра': { t: 'flex', n: 'гофра, резьбовые фитинги с накидными гайками', ang: [90], R: 3, auto: true }
};
export const plib = e =>
  PLIB[e.mat] || (pkind(e) === 'sewer' ? PLIB['ПП серый (внутренняя)'] : PLIB['PPR PN20 армированный']);
/** Center-to-end size of an elbow of angle a, mm. */
export function elbowZ(lib, d, a) {
  return lib.t === 'sock' ? Math.round(d * (0.25 + (0.5 * a) / 87.5) + 10) : Math.round(d * (0.55 + (0.7 * a) / 90));
}
/** Length of the run occupied by a set of elbows c (angles) of DN d, mm. */
function elbowOcc(lib, d, c) {
  const zz = c.map(a => elbowZ(lib, d, a));
  return Math.max(...zz) + (c.length - 1) * Math.max(...zz) * 0.6;
}
const angCache = new Map();
function angCombos(lib) {
  const k = lib.ang.join(',');
  if (angCache.has(k)) return angCache.get(k);
  const out = [[]];
  const A = lib.ang;
  for (const a of A) out.push([a]);
  for (let i = 0; i < A.length; i++) for (let j = i; j < A.length; j++) out.push([A[j], A[i]]);
  for (let i = 0; i < A.length; i++)
    for (let j = i; j < A.length; j++) for (let m = j; m < A.length; m++) out.push([A[m], A[j], A[i]]);
  const r = out.map(c => ({ c, s: c.reduce((x, y) => x + y, 0) })).filter(x => x.s <= 180);
  angCache.set(k, r);
  return r;
}
export function decompose(lib, deg) {
  let best = null;
  for (const x of angCombos(lib)) {
    const err = Math.abs(x.s - deg);
    if (!best || err < best.err - 0.01 || (Math.abs(err - best.err) <= 0.01 && x.c.length < best.c.length))
      best = { c: x.c, s: x.s, err };
  }
  return best;
}
export function snapTurn(lib, deg) {
  if (lib.t === 'flex') return deg;
  let b = 0,
    be = Infinity;
  for (const x of angCombos(lib)) {
    if (x.c.length > 2) continue;
    const e = Math.abs(x.s - deg);
    if (e < be) {
      be = e;
      b = x.s;
    }
  }
  return b;
}
export const sAng = (u, v) => Math.atan2(cross(u, v), dot(u, v));
export const V3s = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  V3l = v => Math.hypot(v[0], v[1], v[2]),
  V3n = v => {
    const l = V3l(v) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  },
  V3d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  V3m = (a, u, t) => [a[0] + u[0] * t, a[1] + u[1] * t, a[2] + u[2] * t];
/** Length of the pipe along its axis, mm: the polyline less what the arcs of the «auto» turns save (R·(2·tan(θ/2) − θ) each). */
function pipeBendLen(e) {
  return pipeLen3(e) - pipeBendSave(e);
}
/** What the arcs of the «auto» turns of the pipe save against the sharp corners, mm. */
export function pipeBendSave(e) {
  return pipeModules(e).verts.reduce((s, v) => s + (v.save || 0), 0);
}
export function pipeModules(e) {
  const lib = plib(e),
    d = e.d,
    zs = pipeZ(e),
    n = e.pts.length;
  const Q = e.pts.map((p, i) => [p.x, p.y, zs[i]]);
  const verts = [],
    runs = [];
  const occ = new Array(n).fill(0); // what the vertex takes of the outgoing segment
  const occI = new Array(n).fill(0); // … of the incoming segment (the elbows PKB are asymmetric)
  const kin = new Array(n).fill(null),
    kout = new Array(n).fill(null); // what the pipe needs at the vertex: { need, stop } of a bend of models
  for (let i = 1; i < n - 1; i++) {
    const s1 = V3s(Q[i], Q[i - 1]),
      s2 = V3s(Q[i + 1], Q[i]);
    if (V3l(s1) < 1 || V3l(s2) < 1) continue;
    const u = V3n(s1),
      v = V3n(s2);
    const t = Math.acos(clamp(V3d(u, v), -1, 1)) / D2R;
    if (t < 2) continue;
    const vi = Math.abs(u[2]) > 0.9 || Math.abs(v[2]) > 0.9;
    const base = { i, q: Q[i], p: P(Q[i][0], Q[i][1]), u, v, deg: t, vert: vi };
    if (lib.t === 'flex') {
      const pv = bendPlan(e) && bendPlan(e).get(i); // «auto» turns: the radius (or the elbow) comes from the bend plan
      const tj = fitTurnJob(e, i, Q[i]); // a TECE elbow stands here: the pipe turns sharply, the elbow is drawn by the model
      const fb = tj ? null : fitBendAt(e, i); // a clip of the bend (fixator, guide) stands here: the pipe goes through its channel, the arc has the radius of the model
      if (fb) {
        const th = Math.tan((t * D2R) / 2);
        occ[i] = occI[i] = fb.R * th;
        verts.push({
          ...base,
          flex: true,
          arc: true,
          R: fb.R,
          occ: fb.R * th,
          clip: fb.m.id,
          save: fb.R * (2 * th - t * D2R)
        });
        continue;
      }
      if (pv) {
        // an elbow that cannot stand (no room, no record): the pipe bends with the minimal radius, as far as the legs allow
        const R = pv.elbow ? Math.min(pv.rmin, Math.min(V3l(s1), V3l(s2)) / pv.th) : pv.R;
        const z = tj ? 0 : R * pv.th;
        occ[i] = occI[i] = z;
        verts.push({
          ...base,
          flex: true,
          arc: true,
          R,
          occ: z,
          rmin: pv.rmin,
          save: tj ? 0 : R * (2 * pv.th - pv.t),
          tight: !tj && R < pv.rmin - 0.5 && !(pv.elbow && fitNoElbowRec(e)),
          ...(tj ? { elbow: tj } : {})
        });
        continue;
      }
      const R = e.mat === GOF_MAT ? bendRmin(e) : lib.R * d;
      const z = tj ? 0 : R * Math.tan((t * D2R) / 2);
      occ[i] = occI[i] = z;
      verts.push({ ...base, flex: true, R, occ: z, ...(tj ? { elbow: tj } : {}) });
    } else {
      let dc = decompose(lib, t);
      const sew = pkind(e) === 'sewer';
      let ok90 = false;
      let insV = sew ? sfitInsDef(d, dc.c) : 0;
      // a right-angle turn is made of two 45° bends with a short insert (smoother flow, less clogging); a single
      // 87.5° bend only where there is no room for them — the last resort, flagged in the checks
      let f90 = false;
      if (Math.abs(t - 90) < 3 && lib.ang.includes(45) && lib.ang.includes(87.5)) {
        const z45 = elbowZ(lib, d, 45);
        // sewer: the real bend (two elbows with a short insert, or tight when the leg is short); the old estimate otherwise
        const insN = sew ? sfitInsDef(d, [45, 45]) : 0;
        const chN = sew ? sfitChain(d, [45, 45], t, insN, e) : null;
        const chT = sew ? sfitChain(d, [45, 45], t, 0, e) : null;
        const need = sew ? chT.occ : z45 * 1.6;
        const room = Math.min(V3l(s1), V3l(s2)) - 20;
        // sewer: 87.5° is chosen by the pipe («Повороты»), at a vertical leg and at the outlet of a fixture (a short leg)
        const atPort =
          sew &&
          room < need &&
          ((i === 1 && !!(portAt(e.pts[0], 30, 'k') || {}).fix) ||
            (i === n - 2 && !!(portAt(e.pts[n - 1], 30, 'k') || {}).fix));
        if (sew && (e.sturn === 'x87' || vi || atPort)) {
          dc = { c: [87.5], s: 87.5, err: Math.abs(t - 87.5) };
          ok90 = true;
        } else if (need <= room) {
          dc = { c: [45, 45], s: 90, err: Math.abs(t - 90) };
          if (sew) insV = chN.occ <= room ? insN : 0;
        } else {
          dc = { c: [87.5], s: 87.5, err: Math.abs(t - 87.5) };
          f90 = true;
        }
      }
      const ch = sew ? sfitChain(d, dc.c, t, insV, e) : null;
      const z = sew ? ch.occ : elbowOcc(lib, d, dc.c);
      occ[i] = sew ? ch.occO : z;
      occI[i] = sew ? ch.occI : z;
      if (sew && ch.mdl) {
        kin[i] = ch.kin;
        kout[i] = ch.kout;
      }
      verts.push({
        ...base,
        ...(sew ? { ch, ins: insV, occI: ch.occI, occO: ch.occO } : {}),
        els: dc.c,
        err: dc.err,
        bad: dc.err > (sew || f90 || vi ? 3 : 1.5),
        f90,
        ok90,
        occ: z,
        // PPR: an elbow of the models stands here (pipe-fit.js): the corner of the path stays sharp, the model is drawn
        ...(lib.t === 'weld' && fitTurnJob(e, i, Q[i]) ? { elbow: fitTurnJob(e, i, Q[i]) } : {})
      });
    }
  }
  const sewStd = sfitOn(e);
  if (sewStd) {
    occ[0] = occI[0] = sfitTrim(e, 0);
    occ[n - 1] = occI[n - 1] = sfitTrim(e, n - 1);
    kout[0] = sfitEndNeed(e, 0);
    kin[n - 1] = sfitEndNeed(e, n - 1);
  }
  for (let k = 0; k < n - 1; k++) {
    const a = Q[k],
      b = Q[k + 1],
      L = V3l(V3s(b, a));
    if (L < 1) {
      continue;
    }
    const u = V3n(V3s(b, a));
    const pf = Math.hypot(u[0], u[1]);
    // the run of a segment is split at the tees / compensation sleeves of a sewer pipe (the pipe is cut there)
    // [from, to, what the start needs, what the end needs] (the needs: the sockets of POLO-KAL NG, see sfitRunPieces)
    let ranges = [[occ[k], L - occI[k + 1], kout[k], kin[k + 1]]];
    if (sewStd)
      for (const sp of sfitSplits(e, k)) {
        const nr = [];
        for (const [r0, r1, n0, n1] of ranges) {
          if (sp.t > r0 && sp.t < r1) {
            nr.push([r0, sp.t - sp.lo, n0, sp.nLo], [sp.t + sp.hi, r1, sp.nHi, n1]);
          } else nr.push([r0, r1, n0, n1]);
        }
        ranges = nr;
      }
    for (const [r0, r1, n0, n1] of ranges) {
      if (sewStd && ranges.length > 1 && r1 - r0 < 1) continue;
      const A = V3m(a, u, r0),
        B = V3m(a, u, r1);
      const Lr = r1 - r0;
      const run = {
        k,
        a3: A,
        b3: B,
        u3: u,
        a: P(A[0], A[1]),
        b: P(B[0], B[1]),
        u: pf > 0.05 ? P(u[0] / pf, u[1] / pf) : P(1, 0),
        pf,
        vertical: pf < 0.1,
        L: Math.max(0, Lr),
        short: Lr < -0.01,
        pieces: [],
        joints: [],
        nd0: n0 || null,
        nd1: n1 || null
      };
      if (lib.t === 'sock') {
        if (sewStd) {
          const R = sfitRunPieces(e, run.L, e.slen === 'one', n0, n1, sfitLens(e, lib.len));
          run.pieces = R.pieces;
          run.joints = R.joints;
          run.rev = !!R.rev;
        } else {
          let rest = run.L,
            pos = 0;
          const mx = lib.len[0];
          while (rest > 5) {
            let l;
            if (rest <= mx + 5) {
              l = lib.len
                .slice()
                .reverse()
                .find(x => x >= rest - 5);
            } else l = lib.len.find(x => x <= rest + 5);
            const use = Math.min(l, rest);
            run.pieces.push({ L: use, stock: l, cut: use < l - 5, at: pos });
            pos += use;
            rest -= use;
            if (rest > 5) run.joints.push(pos);
          }
        }
      } else if (lib.t === 'weld') {
        let pos = 0;
        while (run.L - pos > lib.stick) {
          pos += lib.stick;
          run.joints.push(pos);
        }
        run.pieces.push({ L: run.L });
      } else run.pieces.push({ L: run.L });
      runs.push(run);
    }
  }
  return { lib, verts, runs };
}
function pipeFittingsBase(e) {
  const out = [];
  const k = pkind(e);
  const M = pipeModules(e);
  const lib = M.lib;
  const isW = lib.t === 'weld';
  for (const v of M.verts) {
    if (v.flex) continue;
    for (const a of v.els)
      out.push({
        key: 'b' + a,
        name:
          k === 'sewer' ? sfitElbowName(e, a) : `${isW ? 'Угольник' : 'Отвод'} ${String(a).replace('.', ',')}° Ø${e.d}`
      });
  }
  if (isW) for (const r of M.runs) for (const _ of r.joints) out.push({ key: 'm' + e.d, name: `Муфта Ø${e.d}` });
  for (const en of pipeEnds(e)) {
    if (fitEndJob(e, en.i)) continue; // a TECE fitting of the library stands here (counted by its owner below)
    const q = portAt(en.p, 30);
    if (q && !q.fix) {
      // a port of the equipment of another block (a fan coil, an air handling unit): the connection of the hose to its thread
      out.push({
        key: 'eqc' + q.s + q.d,
        name: `Подключение к оборудованию Ø${q.d || e.d}: гибкая подводка с накидной гайкой`
      });
      continue;
    }
    if (q) {
      const src = FIXK[q.fix.kind] && FIXK[q.fix.kind].src;
      if (q.fix.kind === 'manifold') {
        out.push({ key: 'mfc' + e.d, name: `Подключение к коллектору (евроконус / фитинг) Ø${e.d}` });
        continue;
      }
      // a cut drain bend of an installation frame is a plain end: it goes into the socket of the pipe, no collar is bought
      if (k === 'sewer' && q.spig && q.d === e.d) continue;
      out.push(
        src
          ? {
              key: 'src' + q.s + q.d,
              name:
                k === 'sewer'
                  ? `Врезка в стояк (тройник) Ø${q.d}×${e.d}`
                  : `Подключение к стояку: кран отсечной ${q.d > 20 ? '1″' : '¾″'}`
            }
          : {
              key: 'conn' + q.s + q.d + (fitPortStub(e, en.i) ? 'ppr' + e.d : ''),
              name:
                k === 'sewer'
                  ? q.d === e.d
                    ? `Манжета ПП DN${e.d} (выпуск прибора)`
                    : `Переход ПП DN${e.d}×${q.d} (выпуск прибора)`
                  : fitPortStub(e, en.i)
                    ? `Угольник PPR Ø${e.d} с внутренней резьбой ${fitPortStub(e, en.i).thr === '3/4' ? '¾″' : '½″'}`
                    : `Водорозетка / угольник настенный под ${q.d <= 16 ? '½″' : '¾″'}`
            }
      );
      continue;
    }
    if (k === 'sewer') continue; // joints of the sewer pipes: the sites of sewer-fit.js (below)
    for (const o of S.ents) {
      if (o === e || o.type !== 'pipe' || (PSYS[o.sys] || {}).g !== (PSYS[e.sys] || {}).g) continue;
      let hit = false;
      for (const en2 of pipeEnds(o)) {
        if (dist(en2.p, en.p) < 20) {
          hit = true;
          if (e.id < o.id) {
            const u1 = nrm(sub(e.pts[en.i === 0 ? 1 : en.i - 1], en.p)),
              u2 = nrm(sub(o.pts[en2.i === 0 ? 1 : en2.i - 1], en2.p));
            const turn = 180 - Math.acos(clamp(dot(u1, u2), -1, 1)) / D2R;
            if (o.d !== e.d)
              out.push({
                key: 'r' + Math.max(o.d, e.d) + 'x' + Math.min(o.d, e.d),
                name:
                  k === 'sewer'
                    ? `Переход эксцентрический Ø${Math.max(o.d, e.d)}→Ø${Math.min(o.d, e.d)}`
                    : `Муфта переходная Ø${Math.max(o.d, e.d)}→Ø${Math.min(o.d, e.d)}`
              });
            else if (turn < 2)
              out.push({
                key: k === 'sewer' ? 'cs' + e.d : 'm' + e.d,
                name: k === 'sewer' ? `Муфта надвижная (ремонтная) Ø${e.d}` : `Муфта Ø${e.d}`
              });
            if (turn >= 2 && lib.t !== 'flex') {
              const dc = decompose(lib, turn);
              for (const a of dc.c)
                out.push({
                  key: 'b' + a,
                  name: `${lib.t === 'weld' ? 'Угольник' : 'Отвод'} ${String(a).replace('.', ',')}° Ø${Math.min(o.d, e.d)}`
                });
            }
          }
        }
      }
      if (hit) break;
      for (let i = 0; i < o.pts.length - 1; i++) {
        const s = segPt(o.pts[i], o.pts[i + 1], en.p);
        if (dist(s, en.p) < 20 && dist(s, o.pts[i]) > 20 && dist(s, o.pts[i + 1]) > 20) {
          out.push({
            key: 't' + o.d + 'x' + e.d,
            name:
              k === 'sewer'
                ? `Тройник ${o.d === e.d ? '' : '(переходной) '}Ø${o.d}×${e.d}×45°`
                : `Тройник Ø${o.d}×${e.d}` + (o.d !== e.d ? ' (переходной)' : '')
          });
          hit = true;
          break;
        }
      }
      if (hit) break;
    }
  }
  out.push(...fitOwnedRows(e));
  out.push(...sfitRows(e));
  return out;
}
function pipeDrawModules(e, col, o, ghost) {
  const M = pipeModules(e);
  const sy = PSYS[e.sys] || PSYS.hvs;
  const k = view.k;
  const W = Math.max(o.hover ? 2.6 : 1.6, e.d * k);
  const dark = ghost ? C.ghost : blend(col, C.canvas, 0.55);
  ctx.lineCap = 'butt';
  ctx.strokeStyle = col;
  ctx.lineWidth = W;
  if (e.z < 150 && sy.kind !== 'sewer') ctx.setLineDash([7, 4]);
  for (const r of M.runs) {
    if (r.L < 1 || r.vertical) continue;
    seg(r.a, r.b);
  }
  ctx.setLineDash([]);
  if (!ghost) sfitDrawPlan(e, col, dark);
  for (const r of M.runs) {
    if (!r.vertical) continue;
    const s = w2s(r.a);
    const rr = Math.max(4, e.d * k * 0.6);
    ctx.fillStyle = ghost ? C.ghost : hexA(col, 0.35);
    ctx.beginPath();
    ctx.arc(s.x, s.y, rr, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    if (!ghost) {
      const up = r.u3[2] > 0;
      ctx.fillStyle = col;
      ctx.font = `9.5px "IBM Plex Mono", monospace`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${up ? '↑' : '↓'} ${fmt(r.a3[2])}→${fmt(r.b3[2])}`, s.x + rr + 4, s.y);
    }
  }
  for (const v of M.verts) {
    const A3 = V3m(v.q, v.u, -(v.occI ?? v.occ)),
      B3 = V3m(v.q, v.v, v.occO ?? v.occ);
    const a = w2s(P(A3[0], A3[1])),
      c = w2s(v.p),
      b = w2s(P(B3[0], B3[1]));
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    if (v.arc && !v.vert && v.occ > 0.5) ctx.arcTo(c.x, c.y, b.x, b.y, (v.occ / Math.tan((v.deg * D2R) / 2)) * k);
    else ctx.quadraticCurveTo(c.x, c.y, b.x, b.y);
    ctx.strokeStyle = v.flex ? col : v.bad ? '#ef5f5f' : dark;
    ctx.lineWidth = W * (v.flex ? 1 : 1.18);
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.lineCap = 'butt';
    if (!ghost && k * v.occ > 10) {
      ctx.fillStyle = v.bad ? '#ef5f5f' : col;
      ctx.font = `9.5px "IBM Plex Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const lbl = v.flex ? `R${Math.round(v.R)}` : v.els.map(x => String(x).replace('.', ',')).join('+') + '°';
      const dv = P(v.v[0] - v.u[0], v.v[1] - v.u[1]);
      const off =
        len(dv) > 0.05
          ? add(v.p, mul(nrm(dv), -Math.max(e.d, 16 / k)))
          : add(v.p, P(Math.max(e.d, 16 / k), Math.max(e.d, 16 / k)));
      const s = w2s(off);
      ctx.fillText(lbl, s.x, s.y);
    }
  }
  if (!ghost) {
    ctx.strokeStyle = C.canvas;
    ctx.lineWidth = 0.9;
    for (const r of M.runs) {
      if (r.vertical) continue;
      const nn = P(-r.u.y, r.u.x);
      const h = Math.max(e.d / 2, 3 / k) * 1.15;
      for (const j of r.joints) {
        const q = add(r.a, mul(r.u, j * r.pf));
        seg(add(q, mul(nn, h)), sub(q, mul(nn, h)));
      }
      if (M.lib.t === 'sock' && W > 3) {
        ctx.strokeStyle = col;
        ctx.lineWidth = 1;
        for (const pc of r.pieces) {
          const q = add(r.a, mul(r.u, pc.at * r.pf));
          const hs = e.d / 2 + 4;
          pathPoly([
            add(q, mul(nn, hs)),
            add(add(q, mul(r.u, e.d * 0.6)), mul(nn, hs)),
            sub(add(q, mul(r.u, e.d * 0.6)), mul(nn, hs)),
            sub(q, mul(nn, hs))
          ]);
          ctx.stroke();
        }
        ctx.strokeStyle = C.canvas;
      }
    }
  }
  return M;
}
/**
 * The straight stub of a pipe end that stands at a port with its own direction (a radiator, a catalogue element, a fan coil: D — the unit vector out of the port): the pipe must
 * enter the port along its axis, so the path gets the port point and a piece along D before the first turn. Returns the points from the port inwards (they stand instead of the
 * end vertex), or null when the pipe already comes along the axis. B — the next vertex inside the pipe; low — the end vertex of a pipe that stands at another height than the port
 * (a vertical piece up to the port is drawn there): the stub is then joined with it by a horizontal and a vertical piece. A pipe that comes against the direction of the port gets a sideways jog.
 */
function pipePortApproach(Q, D, B, d, low) {
  const L = Math.max(60, 4 * d);
  const vert = Math.abs(D[2]) > 0.99;
  const side = vert ? [1, 0, 0] : V3n([-D[1], D[0], 0]);
  if (low) {
    // the end vertex stands at the plan point of the port at another height
    const flat = [Q[0], Q[1], low[2]];
    if (vert) {
      if (V3d(V3s(low, Q), D) > 0) return V3l(V3s(flat, low)) > 0.05 ? [Q, flat] : [Q];
      const S = V3m(Q, D, L),
        S2 = V3m(S, side, L);
      return [Q, S, S2, [S2[0], S2[1], low[2]]];
    }
    const S = V3m(Q, D, L);
    return [Q, S, [S[0], S[1], low[2]]];
  }
  const w = V3s(B, Q),
    len = V3l(w);
  if (len < 1) return null;
  const c = V3d(w, D) / len;
  if (len * Math.sqrt(Math.max(0, 1 - c * c)) < 0.05 && c > 0) return [Q];
  const Ls = len < 2 * L ? Math.max(15, 0.4 * len) : L;
  const S = V3m(Q, D, Ls);
  if (c < -0.5) return [Q, S, V3m(S, side, L)];
  // a pipe drawn across the axis of the port: the stub along the axis, then the run parallel to the drawn line and a short step back at its next point (no slanted piece)
  if (Math.abs(c) < 0.1) return [Q, S, V3m(B, D, Ls)];
  return [Q, S];
}
/**
 * The nearest point of the swept paths of a pipe to the point c: { p (the point), u (unit direction of the piece there) }, or null for no path.
 * @param {number[][][]} paths the 3D paths (pipe pieces between the fittings)
 * @param {number[]} c the point [x, y, z]
 * @returns {{p: number[], u: number[]}|null}
 */
function pipeNearestOnPaths(paths, c) {
  let best = null;
  for (const P of paths || [])
    for (let i = 0; i + 1 < P.length; i++) {
      const a = P[i],
        w = V3s(P[i + 1], a),
        L = V3l(w);
      if (L < 1e-6) continue;
      const u = [w[0] / L, w[1] / L, w[2] / L],
        t = Math.max(0, Math.min(L, V3d(V3s(c, a), u))),
        p = V3m(a, u, t),
        d = V3l(V3s(c, p));
      if (!best || d < best.d) best = { d, p, u };
    }
  return best && { p: best.p, u: best.u };
}
function pipePath3Base(e, M, zs) {
  const Q = e.pts.map((p, i) => [p.x, p.y, zs[i]]);
  const r = e.d / 2;
  const g = (PSYS[e.sys] || {}).g;
  let head = [],
    tail = [],
    dropH = 0,
    dropT = 0;
  const n = Q.length;
  for (const en of pipeEnds(e)) {
    const q = portAt(en.p, 30, g);
    if (!q) continue;
    const z = zs[en.i];
    // a vertical pipe has both ends over the port: only the end that is not already at the port height rises to it from the other end's side
    const own = e.pts.some((v, k) => k !== en.i && dist(v, e.pts[en.i]) < 2 && Math.abs(zs[k] - q.z) <= 2);
    const lifted = Math.abs(q.z - z) > 2 && !own;
    // a port with its own direction (an instance of the catalogue, a radiator, a fan coil): the last piece goes along its axis
    let seq = null;
    if (q.port && q.inst && Array.isArray(q.dir) && Math.hypot(q.dir[0], q.dir[1], q.dir[2]) > 0.5 && n > 1) {
      const QP = [q.p.x, q.p.y, q.z],
        D = V3n(q.dir);
      seq = pipePortApproach(QP, D, Q[en.i === 0 ? 1 : n - 2], e.d, lifted ? Q[en.i] : null);
    }
    if (seq && seq.length < 2 && lifted === false && V3l(V3s(seq[0], Q[en.i])) < 0.05) seq = null;
    const put = seq || (lifted ? [[e.pts[en.i].x, e.pts[en.i].y, q.z]] : null);
    if (!put) continue;
    const drop = seq && !lifted ? 1 : 0;
    if (en.i === 0) {
      head = put;
      dropH = drop;
    } else {
      tail = put.slice().reverse();
      dropT = drop;
    }
  }
  const raw = [...head, ...Q.slice(dropH, n - dropT), ...tail],
    off = head.length - dropH;
  // sewer: the corners are separate elbow parts (sewer-fit.js), the pipe runs straight to them
  if (sfitOn(e)) return { pts: raw, bends: [] };
  const VV = new Map(M.verts.map(v => [v.i + off, v]));
  const RP = roundPath(
    raw,
    (i, deg, l1, l2) => {
      const v = VV.get(i);
      // PPR: the elbow of the models (loaded) takes the corner, otherwise the old clearance
      if (v && v.elbow && !v.flex) return fitReady(v.elbow) ? 0 : v.occ;
      // the elbow model is not loaded yet: the pipe keeps its bend
      if (v && v.elbow && !fitReady(v.elbow))
        return Math.min(v.R * Math.tan((deg * Math.PI) / 360), l1 * 0.5, l2 * 0.5);
      return v ? v.occ : Math.min(r * 2.2 * Math.tan((deg * Math.PI) / 360), l1 * 0.5, l2 * 0.5);
    },
    i => !!(VV.get(i) && VV.get(i).arc)
  );
  return { pts: RP.pts, bends: RP.bends.map(b => ({ ...b, v: VV.get(b.i) })) };
}
function drawPipePlan(e, color, o, ghost, col0) {
  const sy = PSYS[e.sys] || PSYS.hvs;
  const col = ghost ? C.ghost : o.sel ? C.sel : sy.col;
  ctx.fillStyle = col;
  if (e.pts.length < 2) return;
  pipeDrawModules(e, col, o, ghost);
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  if (ghost) return;
  pwDraw(e, col);
  let bi = 0,
    bl = 0;
  for (let i = 0; i < e.pts.length - 1; i++) {
    const l = dist(e.pts[i], e.pts[i + 1]);
    if (l > bl) {
      bl = l;
      bi = i;
    }
  }
  if (bl * view.k > 90)
    ovDraw('pipe', () => {
      const a = e.pts[bi],
        b = e.pts[bi + 1],
        m = w2s(mid(a, b));
      let an = -ang(sub(b, a));
      const flip = an > Math.PI / 2 || an < -Math.PI / 2;
      if (an > Math.PI / 2) an -= Math.PI;
      if (an < -Math.PI / 2) an += Math.PI;
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(an);
      ctx.font = `10.5px "IBM Plex Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(
        `${sy.n} Ø${e.d}${sy.kind === 'sewer' ? ` i=${(e.slope || 0).toFixed(3).replace('.', ',')}` : ''} · ${fmtNum((plen(e.pts) - pipeBendSave(e)) / 1000, 1)} м`,
        0,
        -Math.max(3, (e.d * view.k) / 2 + 2)
      );
      if (sy.kind === 'sewer') {
        const d = flip ? -1 : 1;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(d * -14, Math.max(8, (e.d * view.k) / 2 + 8));
        ctx.lineTo(d * 14, Math.max(8, (e.d * view.k) / 2 + 8));
        ctx.lineTo(d * 8, Math.max(8, (e.d * view.k) / 2 + 8) - 4);
        ctx.stroke();
      }
      ctx.restore();
    });
  for (const en of pipeEnds(e)) {
    const q = portAt(en.p, 30);
    if (q) {
      const s = w2s(en.p);
      ctx.beginPath();
      ctx.arc(s.x, s.y, 3, 0, TAU);
      ctx.fill();
    }
  }
}
/**
 * The room of the axis of a pipe over its start point: between the top of the slab of the floor under it and the underside of the slab over it, the
 * outer radius (with the insulation) kept clear. A pipe laid «в стяжке» (by the slab), a vertical run (a riser through the slab) and a pipe without
 * points have none.
 * @param {object} e pipe
 * @returns {{lo:number,hi:number}|null} the lowest / highest axis height, mm
 */
export function pipeZRoom(e) {
  if (!e.pts || e.pts.length < 2 || e.lay === 'screed') return null;
  if (dist(e.pts[0], e.pts[1]) < 5) return null;
  const r = e.d / 2 + insTh(e);
  return { lo: lvCur().top + r, hi: slabUnder([e.pts[0]]) - r };
}
/**
 * The screen boxes of the captions of a pipe on the plan: the line label (system, Ø, length, slope), the heights at the risers and the
 * radii / angles at the bends. The same texts and points as drawPipePlan draws; the LED callouts keep off them.
 * @param {object} e pipe
 * @returns {{x0:number,y0:number,x1:number,y1:number}[]}
 */
function pipeLabelBoxes(e) {
  if (!e.pts || e.pts.length < 2) return [];
  const out = [],
    k = view.k,
    M = pipeModules(e),
    sy = PSYS[e.sys] || PSYS.hvs,
    F = '9.5px "IBM Plex Mono", monospace';
  for (const r of M.runs) {
    if (!r.vertical) continue;
    const s = w2s(r.a),
      rr = Math.max(4, e.d * k * 0.6);
    out.push(
      captionBox(
        `${r.u3[2] > 0 ? '↑' : '↓'} ${fmt(r.a3[2])}→${fmt(r.b3[2])}`,
        { x: s.x + rr + 4, y: s.y },
        F,
        'left',
        'middle'
      )
    );
  }
  for (const v of M.verts) {
    if (!(k * v.occ > 10)) continue;
    const lbl = v.flex ? `R${Math.round(v.R)}` : v.els.map(x => String(x).replace('.', ',')).join('+') + '°';
    const dv = P(v.v[0] - v.u[0], v.v[1] - v.u[1]);
    const d = Math.max(e.d, 16 / k);
    out.push(
      captionBox(lbl, w2s(len(dv) > 0.05 ? add(v.p, mul(nrm(dv), -d)) : add(v.p, P(d, d))), F, 'center', 'middle')
    );
  }
  let bi = 0,
    bl = 0;
  for (let i = 0; i < e.pts.length - 1; i++) {
    const l = dist(e.pts[i], e.pts[i + 1]);
    if (l > bl) {
      bl = l;
      bi = i;
    }
  }
  if (bl * k > 90 && overlayVis('pipe') !== 'off') {
    const a = e.pts[bi],
      b = e.pts[bi + 1];
    let an = -ang(sub(b, a));
    if (an > Math.PI / 2) an -= Math.PI;
    if (an < -Math.PI / 2) an += Math.PI;
    out.push(
      captionBoxRot(
        `${sy.n} Ø${e.d}${sy.kind === 'sewer' ? ` i=${(e.slope || 0).toFixed(3).replace('.', ',')}` : ''} · ${fmtNum((plen(e.pts) - pipeBendSave(e)) / 1000, 1)} м`,
        w2s(mid(a, b)),
        '10.5px "IBM Plex Mono", monospace',
        an,
        'center',
        'bottom',
        -Math.max(3, (e.d * k) / 2 + 2)
      )
    );
  }
  return out;
}
XT.pipe = {
  /** «Отметка оси в начале» (`z`): the axis with the insulation between the slab of the floor and the underside of the slab over it. A sloping run is not cut: only the typed mark is held. */
  zLim: (e, k) => {
    const R = k === 'z' ? pipeZRoom(e) : null;
    return R
      ? { lo: R.lo, hi: R.hi, why: 'низа плиты (с учётом диаметра и изоляции)', whyLo: 'верха плиты пола' }
      : null;
  },
  /** «Копирование свойств»: pipes of one family of systems (water, sewer, heating) — cold water into hot water yes, water into sewer no. */
  like: (a, b) => (PSYS[a.sys] || PSYS.hvs).kind === (PSYS[b.sys] || PSYS.hvs).kind,
  net: e => (PSYS[e.sys] || PSYS.hvs).g,
  layer: 'Водоснабжение',
  /** The holes the pipe makes in the walls it passes: a round channel along the axis of the run (pipe-wall-pass.js). */
  wallPass: pipeWallPasses,
  /** The bodies of the pipe the studs of the framed walls are fitted to (pipe-frame.js). */
  frameBodies: pipeFrameBodies,
  prims: e => {
    const r = [];
    for (let i = 0; i < e.pts.length - 1; i++) r.push({ t: 's', a: e.pts[i], b: e.pts[i + 1] });
    return r;
  },
  dist: (e, p) => {
    let m = Infinity;
    for (let i = 0; i < e.pts.length - 1; i++) m = Math.min(m, dist(segPt(e.pts[i], e.pts[i + 1], p), p));
    return Math.max(0, m - e.d / 2);
  },
  keys: e => {
    const r = e.pts.map(p => ({ p, k: 'end' }));
    for (let i = 0; i < e.pts.length - 1; i++) r.push({ p: mid(e.pts[i], e.pts[i + 1]), k: 'mid' });
    return r;
  },
  sample: e => e.pts,
  map: (n, e, f) => {
    n.pts = e.pts.map(p => {
      const q = f(p);
      if (p.z != null) q.z = p.z;
      return q;
    });
  },
  grips: (e, set) =>
    e.pts.map((v, i) => ({
      p: v,
      apply: set((n, p) => {
        const z = n.pts[i].z;
        n.pts[i] = P(p.x, p.y);
        if (z != null) n.pts[i].z = z;
      })
    })),
  /** the screen boxes of the captions of the pipe (see pipeLabelBoxes) */
  labelBox: e => pipeLabelBoxes(e),
  draw(e, color, o, ghost, col0) {
    drawPipePlan(e, color, o, ghost, col0);
    if (!ghost) drawPipeCrossings(e, o);
  },
  k3: e => [
    pipeZ(e),
    pipeEnds(e).map(en => {
      const q = portAt(en.p, 30);
      // the port of an instance with a direction: the last piece of the pipe follows it (pipePortApproach)
      return q
        ? q.port && q.inst && q.dir
          ? [q.z, Math.round(q.p.x), Math.round(q.p.y), ...q.dir.map(v => Math.round(v * 100))]
          : q.z
        : null;
    }),
    S.x && S.x.pipeLook,
    fitKey(e),
    bendKey(e),
    fitStubKey(e),
    sfitKey(e),
    pwKey(e),
    holderKey(e),
    pipeTeesOf(e).map(t => [t.branch, Math.round(t.p.x), Math.round(t.p.y)]),
    crossOf(e).map(c => [Math.round(c.p.x), Math.round(c.p.y), Math.round(c.dz)])
  ],
  build3(e) {
    const sy = PSYS[e.sys] || PSYS.hvs;
    const zs = pipeZ(e);
    const sew = sfitOn(e);
    // behind an eccentric reducer POLO-KAL NG the whole pipe stands on the axis of its port (sfitLift)
    const lf = sew ? sfitLift(e) : [0, 0, 0];
    const mb = lf[0] || lf[1] || lf[2] ? MB((x, y, z) => [x + lf[0], y + lf[1], z + lf[2]]) : MB();
    const r = e.d / 2;
    // the corrugated stainless pipe is drawn as steel with its crests (the system is shown by the marking bands), the others by the colour of the system
    const GS = e.mat === GOF_MAT && !sew ? gofSpec(e.d) : null;
    const col = sew ? sfitCols(e).pipe : GS ? GOFS_COL : pipeCol(e, sy);
    const fcol = sew
      ? sfitCols(e).sock
      : pipeReal()
        ? rgbHex(hex2rgb(col).map(c => c * 0.86))
        : rgbHex(hex2rgb(col).map(c => c * 0.7));
    const M = pipeModules(e);
    const PP = pipePath3(e, M, zs),
      flex = M.lib.t === 'flex';
    // TECE fittings of the library replace the procedural ones where the files are loaded (pipe-fit.js)
    const FP = fitPlan(e, PP.pts, M);
    mb.tag(`Труба Ø${e.d} (${M.lib.n})`);
    const PATHS = sfitCutPaths(e, FP.paths);
    if (GS) for (const path of PATHS) gofraTube(mb, path, GS.od / 2, gofDepth(GS), gofPitch(GS), col);
    else for (const path of PATHS) mb.sweep(path, r, col, 14);
    // a PPR elbow with the thread where the pipe comes to a port at 90° (no TECE model for it)
    for (const i of [0, 1]) {
      const st = fitPortStub(e, i);
      if (!st || fitPprEnd(e, i)) continue; // the model of the threaded elbow stands there (pipe-fit.js), the parametric one is only the fallback
      const T = st.toFix,
        P0 = st.P;
      mb.tag(`Угольник PPR Ø${e.d} × ${st.thr === '3/4' ? '¾' : '½'}″`);
      mb.tube(P0, V3m(P0, T, r + 4), r + 2.5, fcol, 14);
      mb.tube(V3m(P0, T, r + 4), V3m(P0, T, r + 22), 11, '#c8a24a', 12);
    }
    // POLO-KAL NG: the sockets PKEM of the library at the pieces (the parametric bands until the file is loaded)
    const sockMdl = sew && sfitDrawSockets(e, mb, M);
    for (const run of M.runs) {
      if (run.L < 1) continue;
      const A = run.a3,
        u = run.u3;
      if (M.lib.t === 'sock' && !sockMdl) {
        mb.tag('Раструбы');
        for (const pc of run.pieces)
          mb.tube(V3m(A, u, pc.at), V3m(A, u, Math.min(run.L, pc.at + e.d * 0.6)), r + 4, fcol, 14);
      }
      if (M.lib.t === 'weld' && run.joints.length) {
        mb.tag('Муфты');
        for (const j of run.joints) {
          if (FP.joint(V3m(A, u, j))) continue; // the coupling of the models (pipe-fit.js)
          const a0 = Math.max(0, j - e.d),
            a1 = Math.min(run.L, j + e.d);
          mb.tube(V3m(A, u, a0), V3m(A, u, a1), r + 3, fcol, 18);
          mb.lod('n');
          mb.tube(V3m(A, u, a0), V3m(A, u, a0 + 3), r + 4, fcol, 18);
          mb.tube(V3m(A, u, a1 - 3), V3m(A, u, a1), r + 4, fcol, 18);
          mb.lod('');
        }
      }
    }
    if (!flex)
      for (const b of PP.bends) {
        const seg = PP.pts.slice(b.a, b.b + 1);
        if (seg.length < 2 || (b.v && b.v.elbow && fitReady(b.v.elbow))) continue;
        const p0 = seg[0],
          p1 = seg[1],
          q0 = seg[seg.length - 1],
          q1 = seg[seg.length - 2];
        const ext = Math.min(e.d * 0.45, 25);
        const d0 = V3n(V3s(p0, p1)),
          d1 = V3n(V3s(q0, q1));
        mb.tag(b.v && b.v.els ? `Отводы ${b.v.els.join('+')}°` : `Отвод ${Math.round(b.deg)}°`);
        mb.sweep([V3m(p0, d0, ext), ...seg, V3m(q0, d1, ext)], r + 2, fcol, 18);
        mb.lod('n');
        mb.tube(V3m(p0, d0, ext), V3m(p0, d0, ext - 3), r + 3.2, fcol, 18);
        mb.tube(V3m(q0, d1, ext), V3m(q0, d1, ext - 3), r + 3.2, fcol, 18);
        mb.lod('');
      }
    {
      const th = insTh(e);
      if (th > 0) {
        mb.tag(`Теплоизоляция ${th} мм`);
        for (const path of PATHS) mb.sweep(path, (GS ? GS.od / 2 : r) + th, '#9aa1a9', 16, 0.35, true);
      }
    }
    if (pipeReal() || GS) {
      mb.tag(`Маркировка ${sy.n}`);
      for (const run of M.runs) {
        if (run.L < 300) continue;
        for (let t = 150; t < run.L - 60; t += 1000)
          mb.tube(
            V3m(run.a3, run.u3, t),
            V3m(run.a3, run.u3, Math.min(run.L, t + 40)),
            (GS ? GS.od / 2 : r) + 0.8,
            sy.col,
            14
          );
      }
    }
    {
      const FX = pipeClampFix(e),
        CL = FX.map(c => c.p);
      // POLO-KAL NG: the clamps POLO-CLIP (and the plates) of the library where the file is loaded
      if (CL.length && !(sew && sfitDrawClamps(e, mb, PATHS, CL, pipeNearestOnPaths, undefined, FX))) {
        mb.tag(pkind(e) === 'sewer' ? 'Хомуты с резиновым уплотнением' : 'Клипсы / хомуты крепления');
        const top = clampTop(e.d, { ser: sfitSer(e) });
        CL.forEach((c0, i) => {
          // the clamp sits on the real 3D path of the pipe (it may leave the drawn line at a port: pipePortApproach, fitAlignPaths)
          const at = pipeNearestOnPaths(PATHS, c0);
          if (!at) return;
          const it = FX[i];
          if (it && holderTakesClamp(e, it)) return; // a PPR clip / a PEX comb section stands there (drawHolders)
          mb.tube(V3m(at.p, at.u, -7), V3m(at.p, at.u, 7), r + 3.5, '#7d848c', 14);
          if (it && (it.kind === 'wall' || it.kind === 'ceil')) {
            // the lug with the nut socket looks to the surface; the rod goes on from it
            const dn = V3n(V3s(it.dir, V3m([0, 0, 0], at.u, V3d(it.dir, at.u))));
            mb.tube(V3m(at.p, dn, r), V3m(at.p, dn, top), 7, '#7d848c', 8);
            drawClampRod(mb, at.p, { ...it, dir: dn }, top);
          }
        });
      }
    }
    drawModuleClips(mb, e);
    drawHolders(mb, e, c0 => pipeNearestOnPaths(PATHS, c0));
    FP.put(mb, fcol);
    sfitDraw3(e, mb, sfitCols(e).fit);
    if (sew) sfitDrawAsv(e, mb);
    for (const t of pipeTeesOf(e)) {
      const o = byId(t.host);
      if (!o || FP.tee(t) || sfitOn(e)) continue;
      const zo = pipeZ(o);
      const a = o.pts[t.i],
        b = o.pts[t.i + 1];
      const L = dist(a, b) || 1,
        f = dist(a, t.p) / L;
      const z = zo[t.i] + (zo[t.i + 1] - zo[t.i]) * f;
      const u = V3n([b.x - a.x, b.y - a.y, zo[t.i + 1] - zo[t.i]]);
      const ro = o.d / 2;
      const c = [t.p.x, t.p.y, z];
      mb.tag(pkind(o) === 'sewer' ? `Тройник Ø${o.d}×${e.d} (45°)` : `Тройник Ø${o.d}×${e.d}`);
      const tc = rgbHex(hex2rgb(pipeCol(o, PSYS[o.sys] || sy)).map(x => x * 0.8)),
        tr = ro + (pkind(o) === 'sewer' ? 4 : 3);
      mb.tube(V3m(c, u, -o.d * 0.9), V3m(c, u, o.d * 0.9), tr, tc, 20);
      // the branch outlet of the tee towards the branch pipe, with socket bands
      {
        const z0b = zs[0],
          zLb = zs[zs.length - 1];
        const near0 = dist(e.pts[0], t.p) <= dist(e.pts[e.pts.length - 1], t.p);
        const q0 = near0 ? e.pts[0] : e.pts[e.pts.length - 1],
          q1 = near0 ? e.pts[1] : e.pts[e.pts.length - 2];
        const bz0 = near0 ? z0b : zLb,
          bz1 = near0 ? zs[1] : zs[zs.length - 2];
        const bd = V3n([q1.x - q0.x, q1.y - q0.y, bz1 - bz0]);
        const L_ = ro + e.d * 0.8;
        mb.tube(c, V3m(c, bd, L_), r + 3, tc, 20);
        mb.lod('n');
        mb.tube(V3m(c, bd, L_ - 4), V3m(c, bd, L_), r + 4.2, tc, 20);
        mb.tube(V3m(c, u, -o.d * 0.9), V3m(c, u, -o.d * 0.9 + 4), tr + 1.2, tc, 20);
        mb.tube(V3m(c, u, o.d * 0.9 - 4), V3m(c, u, o.d * 0.9), tr + 1.2, tc, 20);
        mb.lod('');
      }
    }
    pwBuild3(e, mb);
    return meshGroup(mb.meshes(), {});
  },
  /** The pipe as a solid for the IFC export: a disk of the pipe radius swept along its 3D path (fittings, clamps, insulation and markings are left to the 3D model). */
  ifcSolids: e => {
    const PP = pipePath3(e, pipeModules(e), pipeZ(e));
    return PP && PP.pts && PP.pts.length > 1
      ? [{ k: 'disk', pts: PP.pts, r: e.d / 2, col: pipeCol(e, PSYS[e.sys] || PSYS.hvs) }]
      : null;
  },
  group: e => `${(PSYS[e.sys] || {}).full} · Ø${e.d} · ${e.mat}`,
  panel(e) {
    if (e.ins === true) e.ins = 9;
    else if (e.ins === false) e.ins = 0;
    const k = pkind(e);
    const fit = pipeFittings(e);
    const zs = pipeZ(e);
    const M = pipeModules(e);
    const cnt = new Map();
    fit.forEach(f => cnt.set(f.name, (cnt.get(f.name) || 0) + 1));
    const pieces = new Map();
    for (const r of M.runs)
      for (const p of r.pieces) {
        const key =
          M.lib.t === 'sock'
            ? `Труба L=${p.stock}${p.cut ? ' (резка до ' + Math.round(p.L) + ')' : ''}`
            : `Участок ${Math.round(p.L)} мм`;
        pieces.set(key, (pieces.get(key) || 0) + 1);
      }
    const bad = M.verts.filter(v => v.bad),
      short = M.runs.filter(r => r.short);
    return (
      xGroups(e, [
        [
          'Трубопровод',
          `${PSYS[e.sys].n} Ø${e.d}`,
          [
            ['Система', 'sys', 's', Object.entries(PSYS).map(([a, b]) => [a, `${b.n} · ${b.full}`])],
            ['Материал', 'mat', 's', PMAT[k].map(m => [m, m])],
            [
              'Диаметр, мм',
              'd',
              's',
              (k === 'sewer' && (sfitSer(e) === 'polokal' || e.d === 90) ? PK_DIAMS : PD[k]).map(d => [d, 'Ø' + d])
            ],
            [
              'Прокладка',
              'lay',
              's',
              [
                ['', 'по отметке (над полом, по стене)'],
                ['screed', 'в стяжке, по плите']
              ]
            ],
            ...(e.lay === 'screed' && pkind(e) !== 'sewer'
              ? [['Ось трубы', `плита ${fmt(lvCur().top)} + ${fmt(e.d / 2 + insTh(e))} мм`, 'r']]
              : [['Отметка оси в начале', 'z', 'n']]),
            ...pwRows(e),
            ...(e.lay === 'screed' && e.pts.some(p => pipeInWallZone(p, e.d / 2 + insTh(e) + 10))
              ? [['В стене / ГКЛ', 'штроба или короб — толщина стяжки здесь не проверяется, уровень по месту', 'r']]
              : []),
            ...(k === 'sewer' ? [['Уклон (доля, 0,02 = 2 см/м)', 'slope', 'n', '0.001']] : []),
            ...(k === 'sewer'
              ? [
                  [
                    'Серия',
                    'sser',
                    's',
                    [
                      // the parametric series stays only where an old project has it
                      ...(e.sser === 'polokal' ? [] : [['pp', 'ПП (параметрические детали, старые проекты)']]),
                      ['polokal', 'Poloplast POLO-KAL NG (модели)']
                    ]
                  ],
                  [
                    'Повороты',
                    'sturn',
                    's',
                    [
                      ['x45', '2×45°'],
                      ['x87', '87,5°']
                    ]
                  ],
                  [
                    'Длины труб',
                    'slen',
                    's',
                    [
                      ['std', 'стандартные'],
                      ['one', 'одна длина (3000)']
                    ]
                  ],
                  [
                    'Свободный конец',
                    'endfit',
                    's',
                    [
                      ['cap', 'заглушка'],
                      ['rev', 'ревизия'],
                      ...(sfitSer(e) === 'polokal' ? [['cond', 'конденсатосборник ½″']] : [])
                    ]
                  ],
                  [
                    'Компенсационный патрубок',
                    'comp',
                    's',
                    [
                      ['', 'нет'],
                      ['1', 'на длинном участке']
                    ]
                  ],
                  [
                    'Хомуты',
                    'sclon',
                    's',
                    [
                      ['', 'да'],
                      ['0', 'нет (не рисуются и не считаются)']
                    ]
                  ],
                  [
                    'Крепление',
                    'sat',
                    's',
                    [
                      ['', 'авто: к ближайшей стене или потолку (на полу — без хомутов)'],
                      ['wall', 'к стене'],
                      ['ceil', 'к потолку (плите)'],
                      ['none', 'нет']
                    ]
                  ],
                  ...(sfitSer(e) === 'polokal'
                    ? [
                        [
                          'Переход на меньший DN',
                          'sred',
                          's',
                          [
                            ['', 'эксцентричный, низ ровный'],
                            ['top', 'эксцентричный, верх ровный'],
                            ['axis', 'соосный (параметрический)']
                          ]
                        ],
                        [
                          'Хомут',
                          'sclip',
                          's',
                          [
                            ['m8', 'POLO-CLIP, резьба M8'],
                            ['m10', 'POLO-CLIP, резьба M10'],
                            ...(e.d >= 90 ? [['hs', 'POLO-CLIP HS шумопоглощающий']] : [])
                          ]
                        ],
                        [
                          'Крепление хомута',
                          'sfix',
                          's',
                          [
                            ['rod', 'шпилька'],
                            ['plate', 'опорная пластина RBT с шумоизолирующим элементом']
                          ]
                        ],
                        [
                          'Защита от расстыковки',
                          'sasv',
                          's',
                          [
                            ['', 'нет'],
                            ['1', 'соединительные хомуты ASV на раструбах']
                          ]
                        ]
                      ]
                    : [])
                ]
              : []),
            ...(k !== 'sewer'
              ? [
                  [
                    'Теплоизоляция, мм',
                    'ins',
                    's',
                    [
                      [0, 'нет'],
                      [6, '6 мм'],
                      [9, '9 мм'],
                      [13, '13 мм']
                    ]
                  ]
                ]
              : []),
            ['Соединение', M.lib.n, 'r'],
            ...(fitEligible(e) || fitGof(e) || (plib(e).t === 'flex' && BEND_K[e.mat] && k !== 'sewer')
              ? [
                  [
                    'Повороты',
                    `<select data-x="turns">${[
                      ['auto', 'авто (изгиб, иначе уголок)'],
                      ['elbow', 'уголок'],
                      ['bend', 'изгиб']
                    ]
                      .map(
                        ([a, b]) => `<option value="${a}" ${(e.turns || 'elbow') === a ? 'selected' : ''}>${b}</option>`
                      )
                      .join('')}</select>`,
                    'r'
                  ],
                  ...(e.turns === 'auto'
                    ? [
                        [
                          'Гибка',
                          'bendTool',
                          's',
                          [
                            e.mat === GOF_MAT
                              ? ['hand', `неотожжённая — R${gofRmin(gofSpec(e.d), 'hand')} мм`]
                              : ['tool', `с оснасткой — ${BEND_K[e.mat].tool}·D`],
                            e.mat === GOF_MAT
                              ? ['tool', `отожжённая — R${gofRmin(gofSpec(e.d), 'tool')} мм`]
                              : ['hand', `вручную — ${BEND_K[e.mat].hand}·D`]
                          ]
                        ],
                        ['Радиус не больше, мм (0 — без предела)', 'bendMax', 'n', '10']
                      ]
                    : [])
                ]
              : []),
            ['Длина', fmtNum(pipeBendLen(e) / 1000, 2) + ' м', 'r'],
            ['Отметка в конце', fmt(zs[zs.length - 1]), 'r']
          ]
        ],
        [
          'Модули (авто)',
          `${fit.length} фит.`,
          [...pieces].map(([n, c]) => cR(esc(n), c)).join('') +
            [...cnt].map(([n, c]) => cR(esc(n), c)).join('') +
            (bad.length
              ? `<dt></dt><dd class="bad">Угол ${bad.map(v => Math.round(v.deg) + '°').join(', ')} не собирается из стандартных отводов</dd>`
              : '') +
            (short.length ? `<dt></dt><dd class="bad">Участок короче, чем нужно под фитинги — сдвиньте точку</dd>` : '')
        ],
        ...(() => {
          const H = pipeHyd(e),
            SC = sewerChecks(e),
            CL = pipeClamps(e);
          const rows = [];
          if (H)
            rows.push(
              cR('Приборов после участка', H.n),
              cR('ΣV / расчётный Q', `${H.sum.toFixed(2).replace('.', ',')} / ${H.Q.toFixed(2).replace('.', ',')} л/с`),
              cR(
                'Внутр. Ø / скорость',
                `${H.di} мм · <span class="${H.v > VMAX ? 'bad' : ''}">${H.v.toFixed(2).replace('.', ',')} м/с</span>`
              ),
              ...(H.need ? [`<dt></dt><dd class="bad">Скорость выше ${VMAX} м/с — нужен Ø${H.need}</dd>`] : []),
              ...(!H.src && H.n
                ? [
                    `<dt></dt><dd class="warn">Участок не связан с вводом (стояк / коллектор) — направление потока условное</dd>`
                  ]
                : [])
            );
          if (pkind(e) === 'sewer') {
            const mn = sewSlopeMin(e.d) || 0;
            rows.push(
              cR(
                'Мин. уклон (1/D)',
                String(Math.round(mn * 10000) / 10000).replace('.', ',') +
                  ((e.slope || 0) + 1e-9 < mn ? ' <span class="bad">— меньше нормы</span>' : ' ✓')
              )
            );
            for (const c of SC) rows.push(`<dt></dt><dd class="${esc(c.lvl)}">${esc(c.msg)}</dd>`);
          }
          rows.push(
            cR(
              'Крепления',
              CL.length ? `${CL.length} шт · шаг ≤ ${clampStep(e, false)} мм` : 'в стяжке/штробе — не считаются'
            )
          );
          if (pkind(e) === 'sewer')
            rows.push(
              cR(
                'Хомуты (все трубы)',
                `<button class="btn" data-clamps="1">${clampCfg().on ? 'выключить' : 'включить'}</button>`
              )
            );
          rows.push(
            cR(
              'Вид в 3D',
              `<button class="btn" data-pipelook="1">${pipeReal() ? 'по системам' : 'реальные материалы'}</button>`
            )
          );
          return [
            [
              'Расчёт',
              H
                ? `${H.v.toFixed(1).replace('.', ',')} м/с`
                : pkind(e) === 'sewer'
                  ? SC.length
                    ? 'есть замечания'
                    : 'ок'
                  : '',
              rows.join('')
            ]
          ];
        })()
      ]) +
      `<p class="hint">Углы при рисовании подстраиваются под отводы выбранного материала (${esc(
        M.lib.t === 'flex'
          ? e.turns === 'auto'
            ? 'повороты — дугой радиуса не меньше ' + bendRmin(e) / e.d + '×D, где не помещается — уголок TECE'
            : (fitEligible(e) && e.turns !== 'bend'
                ? 'повороты 90° — уголки TECE, прочие — гиб'
                : 'гибкая труба — гиб') +
              ' с радиусом не меньше ' +
              M.lib.R +
              '×D'
          : 'доступно: ' + M.lib.ang.map(a => String(a).replace('.', ',') + '°').join(', ')
      )}). Размеры фитингов ориентировочные.</p>`
    );
  },
  onSet(e, p, v) {
    if (p === 'sys') {
      const k = pkind(e);
      if (!PMAT[k].includes(e.mat)) e.mat = PMAT[k][0];
      if (!PD[k].includes(e.d)) e.d = k === 'sewer' ? 50 : 20;
      if (k === 'sewer' && !e.slope) e.slope = sewSlopeMin(e.d);
      e.layer = ensureLayer(k === 'sewer' ? 'Канализация' : k === 'heat' ? 'Отопление' : 'Водоснабжение');
    }
    // «Отметка оси в начале»: the points carry their own heights (pipeZ reads the first one), so the typed mark moves the start and the points
    // that lay at its level (a flat run goes up or down whole; a rise or a slope elsewhere stays)
    if (p === 'z' && e.pts.length && e.pts[0].z != null && isFinite(+v)) {
      const z0 = e.pts[0].z;
      for (const q of e.pts) if (q.z != null && Math.abs(q.z - z0) < 0.5) q.z = +v;
      e.z = +v;
    }
    if (p === 'd') e.d = +v;
    // DN90 exists only in the series POLO-KAL NG: back to the standard series the pipe takes the nearest DN of the common ruler
    if (p === 'sser' && v !== 'polokal' && e.d === 90) e.d = 110;
    if (p === 'sser' && v !== 'polokal' && e.endfit === 'cond') e.endfit = 'cap';
    // the clamps, the fixing and the connecting clamps are options of the series POLO-KAL NG only
    if (p === 'sser' && v !== 'polokal') {
      delete e.sclip;
      delete e.sfix;
      delete e.sasv;
      delete e.sred;
    }
    // the sound-absorbing clamp HS exists for DN90 / DN110 only
    if (p === 'd' && +v < 90 && e.sclip === 'hs') e.sclip = 'm8';
  },
  spec(e, put) {
    const k = pkind(e),
      sy = PSYS[e.sys];
    const L =
      pipeBendLen(e) +
      pipeEnds(e).reduce((s, en) => {
        const q = portAt(en.p, 30);
        return s + (q ? Math.abs(q.z - pipeZ(e)[en.i]) : 0);
      }, 0);
    const S_ = k === 'sewer' ? 'Канализация' : k === 'heat' ? 'Отопление' : 'Водоснабжение';
    const M = pipeModules(e);
    if (k !== 'sewer')
      put(S_, 'p' + e.sys + e.mat + e.d, { name: `Труба ${e.mat} Ø${e.d} · ${sy.n}`, u: 'м' }, r => {
        r.q += L / 1000;
        r.ids.push(e.id);
      });
    if (M.lib.t === 'sock') {
      for (const run of M.runs)
        for (const pc of run.pieces)
          put(
            S_,
            (pc.cut ? 'pcc' : 'pc') + e.mat + e.d + '_' + pc.stock,
            { name: pc.cut ? sfitCutName(e, pc.stock) : sfitPipeName(e, pc.stock), u: 'шт' },
            r => {
              r.q++;
              r.ids.push(e.id);
            }
          );
    } else if (M.lib.t === 'weld')
      put(
        S_,
        'pc' + e.mat + e.d,
        { name: `Труба ${e.mat} Ø${e.d} — палок по ${M.lib.stick / 1000} м (запас 5 %)`, u: 'шт' },
        r => {
          r.L = (r.L || 0) + L;
          r.q = Math.ceil((r.L * 1.05) / M.lib.stick);
          r.ids.push(e.id);
        }
      );
    else
      put(S_, 'pc' + e.mat + e.d, { name: `Труба ${e.mat} Ø${e.d} — бухта, с запасом 10 %`, u: 'м' }, r => {
        r.L = (r.L || 0) + L;
        r.q = (r.L * 1.1) / 1000;
        r.ids.push(e.id);
      });
    if (insTh(e) > 0 && k !== 'sewer')
      put(S_, 'pi' + e.d + '_' + insTh(e), { name: `Теплоизоляция ${insTh(e)} мм для Ø${e.d}`, u: 'м' }, r => {
        r.q += L / 1000;
        r.ids.push(e.id);
      });
    for (const f of pipeFittings(e))
      put(
        S_,
        'f' + f.key + e.d + e.mat,
        { name: k === 'sewer' ? f.name : `${f.name} (${e.mat.split(' ')[0]})`, u: 'шт' },
        r => {
          r.q++;
          r.ids.push(e.id);
        }
      );
    {
      const nm = holderKind(e) ? 0 : pipeModuleClips(e).mods.length;
      for (const f of holderRows(e))
        put(S_, f.key, { name: f.name, u: 'шт' }, r => {
          r.q += f.q;
          r.ids.push(e.id);
        });
      if (nm)
        put(S_, 'clm' + e.d, { name: `Клипса модульная (сцепляемая) Ø${e.d}`, u: 'шт' }, r => {
          r.q += nm;
          r.ids.push(e.id);
        });
      const n = pipeClamps(e).length;
      for (const f of sfitFixRows(e, n))
        put(S_, f.key, { name: f.name, u: 'шт' }, r => {
          r.q += f.q;
          r.ids.push(e.id);
        });
      // the rods and the anchors of the clamps of a sewer pipe (by the fixing: to the ceiling / to a wall)
      if (k === 'sewer')
        for (const f of clampRodRows(pipeClampFix(e)))
          put(S_, f.key, { name: f.name, u: f.u }, r => {
            r.q += f.q;
            r.ids.push(e.id);
          });
      const nGen = n - holderClampCount(e);
      if (nGen > 0 && !sfitHasClip(e))
        put(
          S_,
          'cl' + k + e.d,
          {
            name: k === 'sewer' ? `Хомут с резиновым уплотнением Ø${e.d}` : `Клипса / хомут крепления Ø${e.d}`,
            u: 'шт'
          },
          r => {
            r.q += nGen;
            r.ids.push(e.id);
          }
        );
    }
    pwSpec(e, put, S_);
  }
};

/* ---------- pipe system picker: choose what you draw before drawing ---------- */
function pipePicker() {
  const m = $('#pipemenu');
  const cur = { sys: mkPipe.sys || 'hvs', mat: mkPipe.mat, d: mkPipe.d, z: mkPipe.z ?? 300, slope: mkPipe.sl ?? null }; // the slope typed by the user; untouched — 1/D of the diameter (sewSlopeMin)
  const per = pipePicker.per || (pipePicker.per = {});
  const K = s => PSYS[s].kind;
  const fix = () => {
    const k = K(cur.sys);
    const r = per[cur.sys] || {};
    if (!PMAT[k].includes(cur.mat)) cur.mat = r.mat || PMAT[k][0];
    if (!PD[k].includes(cur.d)) cur.d = r.d || (k === 'sewer' ? 50 : k === 'heat' ? 20 : 20);
    if (r.z != null && cur._s !== cur.sys) cur.z = r.z;
    if (cur._s !== cur.sys && k === 'sewer') cur.z = r.z ?? 0;
    cur._s = cur.sys;
  };
  const go = () => {
    fix();
    per[cur.sys] = { mat: cur.mat, d: cur.d, z: cur.z };
    m.hidden = true;
    startCmd(
      'pipe',
      mkPipe({ sys: cur.sys, mat: cur.mat, d: cur.d, z: cur.z, slope: K(cur.sys) === 'sewer' ? cur.slope : null })
    );
    cin.focus({ preventScroll: true });
  };
  const draw = () => {
    fix();
    const k = K(cur.sys),
      lib = PLIB[cur.mat] || {};
    m.innerHTML = `<div class="mh">Чем рисовать</div><div class="pgrid">${Object.entries(PSYS)
      .map(
        ([id, v]) =>
          `<button class="psys ${id === cur.sys ? 'on' : ''}" data-ps="${id}" style="--c:${esc(v.col)}"><b>${esc(v.n)}</b><span>${esc(v.full)}</span></button>`
      )
      .join('')}</div>
    <div class="pform"><label>Материал<select id="ppMat">${PMAT[k].map(x => `<option ${x === cur.mat ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label>Диаметр<select id="ppD">${PD[k].map(x => `<option value="${x}" ${x === cur.d ? 'selected' : ''}>Ø${x}</option>`).join('')}</select></label>
    <label>Отметка оси, мм<input type="number" id="ppZ" value="${fmt(cur.z)}"></label>${k === 'sewer' ? `<label>Уклон (доля)<input type="number" step="0.005" id="ppI" value="${escNum(cur.slope ?? Math.round(sewSlopeMin(cur.d) * 10000) / 10000)}"></label>` : ''}</div>
    <div class="hint">${lib.t === 'flex' ? `Гибкая труба: ${K(cur.sys) === 'water' && /PEX|Металлопластик/.test(cur.mat) ? (/^PE-(Xc|MDXc)/.test(cur.mat) ? 'повороты — дугой радиуса не меньше 5×D (где не помещается — уголок TECE; режим «Повороты» — в свойствах трубы)' : 'повороты 90° — уголками TECE (в свойствах трубы можно выбрать изгиб), прочие') : 'повороты'}${/^PE-(Xc|MDXc)/.test(cur.mat) ? '' : ` — гибом, радиус ≥ ${lib.R}×D`}` : `Повороты из отводов: ${(lib.ang || []).map(a => String(a).replace('.', ',') + '°').join(', ')}`}. Начинать удобно от точки подключения прибора своей системы.</div>
    <div class="btnrow"><button class="btn pri" id="ppGo">Рисовать ${PSYS[cur.sys].n} Ø${cur.d}</button><button class="btn" id="ppX">Отмена</button></div>`;
    m.querySelectorAll('[data-ps]').forEach(b => {
      b.onclick = () => {
        cur.sys = b.dataset.ps;
        draw();
      };
      b.ondblclick = go;
    });
    $('#ppMat').onchange = e => {
      cur.mat = e.target.value;
      draw();
    };
    $('#ppD').onchange = e => {
      cur.d = +e.target.value;
      draw();
    };
    $('#ppZ').onchange = e => {
      cur.z = parseFloat(e.target.value) || 0;
    };
    const ii = $('#ppI');
    if (ii)
      ii.onchange = e => {
        cur.slope = parseFloat(String(e.target.value).replace(',', '.')) || 0;
      };
    $('#ppGo').onclick = go;
    $('#ppX').onclick = () => {
      m.hidden = true;
      cin.focus({ preventScroll: true });
    };
  };
  draw();
  const tb_ = document.querySelector('.tool[data-c=pipe]');
  hideMenus();
  if (tb_) {
    const r = tb_.getBoundingClientRect();
    placePop(m, r.right + 8, r.top - 40);
  } else placePop(m, window.innerWidth / 2 - 170, 120);
  m.onkeydown = e => {
    if (e.key === 'Enter' && e.target.tagName !== 'SELECT') {
      e.preventDefault();
      e.stopPropagation();
      go();
    }
    if (e.key === 'Escape') {
      m.hidden = true;
      cin.focus();
    }
  };
  setTimeout(() => {
    const b = $('#ppGo');
    if (b) b.focus();
  }, 20);
}

/** 3D axis of a pipe: rounded bends from catalogue fittings + crossover humps over other pipes. */
function pipePath3(e, M, zs) {
  return addCrossoverHumps(e, pwPath(e, pipePath3Base(e, M, zs)));
}

/**
 * The 3D axis of the pipe exactly as the model draws it: the points of `pipePath3` (the arcs of the turns with the radii of the bend plan,
 * the stubs and lifts at the ports, the humps over other pipes, the wall pieces). The flow effect (view3d/flow-fx) follows this line.
 * @param {object} e the pipe
 * @returns {number[][]} points [x, y, z], mm (at least two), or [] for a pipe without points
 */
export function pipeAxis3(e) {
  if (!e || !e.pts || e.pts.length < 2) return [];
  const PP = pipePath3(e, pipeModules(e), pipeZ(e));
  // behind an eccentric reducer of a sewer pipe the whole pipe is drawn shifted onto the axis of its port (as in build3)
  const lf = sfitOn(e) ? sfitLift(e) : [0, 0, 0];
  return PP && PP.pts ? PP.pts.map(p => [p[0] + lf[0], p[1] + lf[1], p[2] + lf[2]]) : [];
}

/** All fittings of a pipe run: elbows, couplings, tees, connections and crossovers. */
function pipeFittings(e) {
  return [...pipeFittingsBase(e), ...crossoverFittings(e)];
}

/* ---------- tools ---------- */
defineTools({
  clamps: {
    command: {
      t: 'ХОМУТЫ',
      m: () => {
        log(`Хомуты канализации: ${clampToggle() ? 'включены' : 'выключены (не рисуются и не считаются)'}`);
        return null;
      },
      a: ['clamps', 'хомуты', 'хомут']
    },
    title: 'Хомуты канализации: показывать и считать / выключить (при замерах) · ХОМУТЫ',
    icon: '<circle cx="10" cy="12" r="4.5"/><path d="M10 7.5V2M7.5 2h5"/><path d="M5.5 12h9" class="t"/>'
  },
  pipe: {
    command: {
      t: 'ТРУБА',
      m: () => {
        pipePicker();
        return null;
      },
      a: ['pipe', 'тр', 'труба', 'трубопровод']
    },
    title: 'Трубопровод ХВС/ГВС/К · ТРУБА',
    icon: '<path d="M2 7h9a3 3 0 0 1 3 3v8"/><path d="M2 11h7a1 1 0 0 1 1 1v6"/><path d="M5 5v8"/>'
  }
});
