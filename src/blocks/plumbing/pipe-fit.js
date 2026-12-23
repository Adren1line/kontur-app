/**
 * blocks/plumbing/pipe-fit
 *
 * TECE press fittings on water pipes made of PE-Xc (PEX) / metal-plastic (16, 20, 25): the model of the manufacturer (type «fit» of the
 * model library) replaces the procedural graphics of a tee, a coupling, a reducer, a 90° elbow, a wall elbow, a eurocone connection and
 * of the clip of a 90° bend, and every pipe port gets its press sleeve. The choice is by kind and diameters from the records of the
 * database (model.json «meta»), so a new size is added by data only. The sites (which fitting stands where) are found once per
 * document version; the pipe cuts its ends and its run at the fittings in build3 (pipes.js) and the specification names the
 * articles. Without the loaded files the pipe keeps its factory graphics (no trims, no models).
 *
 * PPR pipes (polypropylene, water and heating) get the same machinery with the models of the owner's pack (kinds pelbow, pelbow45, ptee,
 * pcoupling, preducer, pelbowf, pwalle; no brand, no article): the choice is by kind and diameters, a diameter that has no model takes the
 * nearest model of the kind scaled uniformly (pprPick: ports and stops scale together, the scale is `job.k`), the colour of the PPR parts comes from
 * the system of the pipe, the brass parts keep theirs. The specification rows of PPR stay generic (pipes.js): these jobs only draw and trim.
 */
import { S, documentState, visible } from '../../core/document.js';
import { dist, dot, sub } from '../../core/geom.js';
import { byId, wallInfo } from '../building/index.js';
import { libModel, libModelPut, libModelsOf } from '../catalog/index.js';
import { LP } from '../routing/index.js';
import { crossOf } from './crossings.js';
import { FIXK } from './fixtures.js';
import { GOFS_BRASS, GOF_MAT, GOF_THR_D, gofNut, gofSpec } from './gofra-data.js';
import { BEND_K, bendPlan, bendPolyDist, bendWalls } from './pipe-bend.js';
import { pwDir, pwRuns } from './pipe-inwall.js';
import { pipeTeesOf } from './pipe-network.js';
import { PSYS, pipeZ, pkind, plib, portAt } from './pipes.js';

/** Press-sleeve article by pipe material family. */
const FIT_SLEEVE = { 'PE-Xc (PEX) сшитый полиэтилен': 'xc', 'Металлопластик PE-Al-PE': 'ml' };
const fv = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
};
/** Unit vector of a. */
const fvN = a => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** Cross product a × b. */
const fvX = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** a + b·t. */
const fvAdd = (a, b, t) => [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t];

/** Records of the fittings of the library grouped by kind (meta.fit); cached by the number of records. */
let fitIdx = null;
/** Records of the fittings grouped by kind {fit: [records]}. */
function fitIndex() {
  const all = libModelsOf('plumbing', 'fit');
  if (fitIdx && fitIdx.n === all.length) return fitIdx.by;
  const by = {};
  for (const m of all) if (m.meta && m.meta.fit) (by[m.meta.fit] = by[m.meta.fit] || []).push(m);
  fitIdx = { n: all.length, by };
  return by;
}
/** Record of a fitting by kind and a test of its meta (or null). */
export const fitFind = (kind, test) => (fitIndex()[kind] || []).find(test) || null;
/** The sleeve record for a pipe of material mat and diameter d (or null). */
export const fitSleeve = (mat, d) => fitFind('sleeve', m => m.meta.mat === FIT_SLEEVE[mat] && m.meta.d[0] === d);
/** Pipe port data (ports of the record merged with meta.pipe: stop). */
const fitPipePort = (m, id) => (m.meta.pipe || []).find(p => p.id === id);
/** Port of a fitting record by id (a, b, c, open). */
export const fitPort = (m, id) => m.ports.find(p => p.id === id);

/** Can this pipe carry the TECE fittings: a water pipe of PE-Xc (PEX) / metal-plastic, 16, 20 or 25. */
export function fitEligible(e) {
  return (
    e.type === 'pipe' &&
    e.pts &&
    e.pts.length > 1 &&
    pkind(e) === 'water' &&
    plib(e).t === 'flex' &&
    !!FIT_SLEEVE[e.mat] &&
    (e.d === 16 || e.d === 20 || e.d === 25)
  );
}
/** A PPR (polypropylene) water or heating pipe: it gets the fittings of the PPR models (see the head of the file). */
function fitPpr(e) {
  return (
    e.type === 'pipe' &&
    !!e.pts &&
    e.pts.length > 1 &&
    /^PPR/.test(e.mat || '') &&
    (pkind(e) === 'water' || pkind(e) === 'heat') &&
    e.d >= 16 &&
    e.d <= 63
  );
}
/** The pipes that the sites are built for: TECE (PE-Xc / metal-plastic) and PPR. */
const fitAny = e => fitEligible(e) || fitPpr(e) || fitGof(e);
/** Family of the pipe for the sites: 'p' PPR, 'g' corrugated stainless, 't' TECE; only pipes of one family are joined by one fitting. */
const fitFam = e => (fitPpr(e) ? 'p' : fitGof(e) ? 'g' : 't');
/**
 * A corrugated stainless water pipe of a size that has a row in the catalogue (Ø16 / 20 / 25 / 32): it gets the threaded brass fittings of the collector set
 * (type mffit, not the TECE press fittings) and the union nuts. See `gofra-data.js`, the part «Gofra» below.
 */
export function fitGof(e) {
  return (
    e.type === 'pipe' && !!e.pts && e.pts.length > 1 && e.mat === GOF_MAT && pkind(e) === 'water' && gofSpec(e.d).fit
  );
}
/** Largest deviation between the ratios target / bore over the ports that a scaled model may have (the ports must still fit the pipes). */
const PPR_MAXERR = Math.log(1.3);
/** Limits of the logarithm of the uniform scale of a model (×0,7 … ×2). */
const PPR_KMIN = Math.log(0.7),
  PPR_KMAX = Math.log(2);
/**
 * The PPR model for a kind and the diameters of the pipes at its ports: { m, k } — the record and the uniform scale (1 when the diameters are in the model),
 * or null. The scale brings the bores of the ports (meta.bore) to the diameters; of several models the one whose ports fit best wins (a reducer of another ratio is
 * scaled and its ports are a little off), then the one with the scale nearest to 1.
 */
function pprPick(kind, targets) {
  let best = null;
  for (const m of fitIndex()[kind] || []) {
    const bore = m.meta.bore;
    if (!bore || bore.length !== targets.length) continue;
    const lr = targets.map((t, i) => Math.log(t / bore[i]));
    const lk = lr.reduce((x, y) => x + y, 0) / lr.length;
    const err = Math.max(...lr.map(x => Math.abs(x - lk)));
    if (err > PPR_MAXERR) continue;
    if (lk < PPR_KMIN || lk > PPR_KMAX) continue; // a model is not stretched beyond a reasonable size
    const score = err * 3 + Math.abs(lk);
    if (!best || score < best.score) best = { m, k: Math.exp(lk), score };
  }
  return best && { m: best.m, k: best.k };
}
/** Stop of the port id of a record (distance from the point c to the end of the pipe along the axis), scaled by k. */
const fitStopK = (m, id, k) => fitPipePort(m, id).stop * (k || 1);
/** fitXf with a uniform scale k about the point c of the model. */
function fitXfK(P, c, a1, a2, w1, w2, k) {
  const f = fitXf(P, c, a1, a2, w1, w2);
  return !k || k === 1 ? f : (x, y, z) => f(c[0] + (x - c[0]) * k, c[1] + (y - c[1]) * k, c[2] + (z - c[2]) * k);
}
/** Orthonormal basis from two vectors (the second is made perpendicular to the first). */
function fitBasis(a, b) {
  const x = fvN(a);
  let w = fv.sub(b, [x[0] * fv.dot(b, x), x[1] * fv.dot(b, x), x[2] * fv.dot(b, x)]);
  if (Math.hypot(...w) < 1e-6) w = Math.abs(x[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const y = fvN(fv.sub(w, [x[0] * fv.dot(w, x), x[1] * fv.dot(w, x), x[2] * fv.dot(w, x)]));
  return [x, y, fvX(x, y)];
}
/** Map of the model point to the world: the model vectors (a1, a2) go to the world vectors (w1, w2), the model point c to P. */
export function fitXf(P, c, a1, a2, w1, w2) {
  const E = fitBasis(a1, a2),
    F = fitBasis(w1, w2);
  return (x, y, z) => {
    const q = [x - c[0], y - c[1], z - c[2]];
    const s = [fv.dot(q, E[0]), fv.dot(q, E[1]), fv.dot(q, E[2])];
    return [
      P[0] + s[0] * F[0][0] + s[1] * F[1][0] + s[2] * F[2][0],
      P[1] + s[0] * F[0][1] + s[1] * F[1][1] + s[2] * F[2][1],
      P[2] + s[0] * F[0][2] + s[1] * F[1][2] + s[2] * F[2][2]
    ];
  };
}
/** The second world vector of a roll-free axis: up, or X for a vertical axis; the model one: Y, or Z for the Y axis. */
const fitSide = a => (Math.abs(a[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]);
/** The second model vector for the axis a (see fitSide). */
const fitSideM = a => (Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1]);

/** End data of a pipe: { e, i, p (3D point), dir (unit vector from the end into the pipe) } for both ends. */
function fitEnds(e) {
  const zs = pipeZ(e),
    n = e.pts.length;
  return [0, n - 1].map(i => {
    const p = [e.pts[i].x, e.pts[i].y, zs[i]],
      j = i === 0 ? 1 : n - 2;
    const q = [e.pts[j].x, e.pts[j].y, zs[j]];
    return { e, i, p, dir: fvN(fv.sub(q, p)), len: Math.hypot(...fv.sub(q, p)), d: e.d };
  });
}
/**
 * The end of a pipe that is over a fixture port in the plan but not at its height (the pipe was clicked on the port from a screed run: the end keeps the height of the run,
 * pipePath3Base draws a vertical piece up to the port): the end moved to the port height, the pipe comes to it vertically ({ ...en, p, dir, len }), or null when the port has
 * no direction or the end is not the top (bottom) of its own vertical chain (a vertical pipe whose other end already stands at the port).
 */
function fitLiftEnd(en, q) {
  if (!q || !q.dir || typeof q.z !== 'number') return null;
  const e = en.e,
    n = e.pts.length,
    st = en.i === 0 ? 1 : -1,
    dz = q.z - en.p[2],
    zs = pipeZ(e);
  let hi = zs[en.i],
    lo = zs[en.i];
  for (let k = en.i + st; k >= 0 && k < n && dist(e.pts[k], e.pts[en.i]) < 2; k += st) {
    hi = Math.max(hi, zs[k]);
    lo = Math.min(lo, zs[k]);
  }
  if (dz > 0 ? zs[en.i] < hi - 1 : zs[en.i] > lo + 1) return null;
  return { ...en, p: [en.p[0], en.p[1], q.z], dir: [0, 0, dz > 0 ? -1 : 1], len: Math.abs(dz) };
}
/**
 * The end of the pipe at the port q with the height of the port: { en, q } (the end lifted by fitLiftEnd when the pipe is at the port in the plan only) or null when the pipe
 * is not at the port (the plan or the height, 80 mm).
 */
function fitPortSite(en, q) {
  if (!q) return null;
  if (typeof q.z !== 'number' || Math.abs(q.z - en.p[2]) <= 80) return { en, q };
  const up = fitLiftEnd(en, q);
  return up ? { en: up, q } : null;
}
/** The plan point of an end of the pipe at the port q: the point of the pipe (not of the port), with the height z. */
const fitPlanPt = (e, i, z) => ({ x: e.pts[i].x, y: e.pts[i].y, z });
/** The text of the specification row of a fitting record. */
export const fitRow = m => ({ key: 'tece' + m.art, name: `TECE ${m.art} ${m.name}` });

let fitMemo = { ver: -1, S: null };
/**
 * Sites of the fittings of the whole document (cached by the document version): Map pipe id → { jobs (what the pipe is part of),
 * endJob [job|null, job|null], own (the jobs the pipe draws and counts) }. A job: { kind, m (record), owner, P (the point), xf
 * (the map of the model), sleeves: [{ m, P, dir }], trims: [{ id, i, t }], cuts: [{ id, P, a, c }], rows }.
 */
export function fitSites() {
  if (fitMemo.S && fitMemo.ver === documentState.docVer) return fitMemo.S;
  const S_ = new Map();
  const site = id => {
    if (!S_.has(id)) S_.set(id, { jobs: [], endJob: [null, null], own: [], turn: {}, bend: {} });
    return S_.get(id);
  };
  const list = S.ents.filter(e => e.type === 'pipe' && visible(e) && fitAny(e));
  fitMemo = { ver: documentState.docVer, S: S_ };
  // free ends: not at a fixture port
  const ends = [];
  const portEnds = [];
  for (const e of list) {
    const g = (PSYS[e.sys] || {}).g;
    for (const en0 of fitEnds(e)) {
      // the plan is not enough: a vertical pipe has both ends over the port, the fitting stands at the end at its height; a pipe that comes to the port
      // in the plan at another height is drawn with a vertical piece up to the port (the fitting stands at its top, fitLiftEnd)
      const site_ = fitPortSite(en0, portAt(fitPlanPt(e, en0.i, en0.p[2]), 30, g));
      en0.g = g;
      if (site_) {
        site_.en.g = g;
        portEnds.push(site_);
      } else ends.push(en0);
    }
  }
  const add = job => {
    job.owner = job.owner || job.trims[0].id;
    if (job.m.meta.mat === 'ppr') job.rows = []; // the specification of PPR is counted by pipes.js (generic rows), the models only draw
    // the press sleeves stand on the axes of the ports of the fitting (the pipe ends are brought onto them), not on the drawn pipe line
    if (job.xf && job.m && job.m.meta && job.m.meta.c && job.sleeves && job.sleeves.length) {
      const jp = fitJobPorts(job);
      job.sleeves = job.sleeves.map(sl => {
        if (!sl) return sl;
        const q = jp
          .filter(x => Math.hypot(...fv.sub(sl.P, x.Q)) < 60)
          .sort((a, b) => Math.hypot(...fv.sub(sl.P, a.Q)) - Math.hypot(...fv.sub(sl.P, b.Q)))[0];
        return q ? { ...sl, P: q.Q, dir: q.D } : sl;
      });
    }
    site(job.owner).own.push(job);
    const ids = new Set([...job.trims.map(t => t.id), ...job.cuts.map(c => c.id), job.owner]);
    for (const id of ids) site(id).jobs.push(job);
    for (const t of job.trims) site(t.id).endJob[t.i === 0 ? 0 : 1] = job;
    if (job.turnI != null) site(job.owner).turn[job.turnI] = job;
  };
  const sleeveFor = (e, P, dir, stop) => {
    if (fitPpr(e) || fitGof(e)) return { m: null, P: fvAdd(P, dir, stop), dir }; // PPR is welded, the corrugated pipe has union nuts: no press sleeve
    const m = fitSleeve(e.mat, e.d);
    return m ? { m, P: fvAdd(P, dir, stop), dir } : null;
  };
  // --- junctions of two or three pipe ends
  const used = new Set();
  for (const a of ends) {
    if (used.has(a)) continue;
    const grp = [a];
    for (const b of ends)
      if (
        b !== a &&
        !used.has(b) &&
        b.e !== a.e &&
        b.g === a.g &&
        fitFam(b.e) === fitFam(a.e) &&
        dist({ x: a.p[0], y: a.p[1] }, { x: b.p[0], y: b.p[1] }) < 20 &&
        Math.abs(a.p[2] - b.p[2]) < 40
      )
        grp.push(b);
    if (grp.length < 2 || grp.length > 3 || new Set(grp.map(x => x.e)).size !== grp.length) continue;
    const P = grp.reduce((s, x) => fvAdd(s, x.p, 1 / grp.length), [0, 0, 0]);
    let job = null;
    if (grp.length === 2) job = fitJoint(grp[0], grp[1], P, sleeveFor);
    else job = fitTee3(grp, P, sleeveFor);
    if (!job) continue;
    grp.forEach(x => used.add(x));
    add(job);
  }
  // --- tees on the run of a pipe
  for (const h of list) {
    for (const t of pipeTeesOf(h)) {
      const b = byId(t.branch);
      if (!b || !fitAny(b) || fitFam(b) !== fitFam(h)) continue;
      const en = ends
        .filter(x => x.e === b && !used.has(x))
        .sort((x, y) => dist({ x: x.p[0], y: x.p[1] }, t.p) - dist({ x: y.p[0], y: y.p[1] }, t.p))[0];
      if (!en || dist({ x: en.p[0], y: en.p[1] }, t.p) > 25) continue;
      const job = fitTeeRun(h, t, en, sleeveFor);
      if (job) add(job);
    }
  }
  // --- ends at fixture ports: wall elbow, eurocone connector
  for (const { en, q } of portEnds) {
    const job = fitPpr(en.e)
      ? pprPortEnd(en, q, sleeveFor)
      : fitGof(en.e)
        ? gofPortEnd(en, q)
        : fitPortEnd(en, q, sleeveFor);
    if (job) add(job);
  }
  // --- 90° turns of a pipe: the elbow of the library instead of the bend (pipe property «turns», default the elbow)
  for (const e of list)
    for (const job of fitPpr(e)
      ? pprTurns(e, sleeveFor, S_.get(e.id))
      : fitGof(e)
        ? gofTurns(e, S_.get(e.id))
        : fitTurns(e, sleeveFor, S_.get(e.id)))
      add(job);
  // --- 90° bends of the pipe near the floor: the clip of the bend (only where no elbow stands)
  for (const e of list)
    if (fitEligible(e))
      for (const job of fitBends(e, S_.get(e.id) ? S_.get(e.id).turn : {})) {
        add(job);
        site(e.id).bend[job.i] = job;
      }
  return S_;
}
/** A job of two pipe ends at one point: coupling, reducer or elbow. */
function fitJoint(a, b, P, sleeveFor) {
  if (fitPpr(a.e)) return pprJoint(a, b, P);
  if (fitGof(a.e)) return gofJoint(a, b, P);
  const ang = (Math.acos(Math.max(-1, Math.min(1, fv.dot(a.dir, b.dir)))) * 180) / Math.PI;
  const straight = ang > 176,
    elbow = Math.abs(ang - 90) <= 4;
  if (!straight && !elbow) return null;
  let m, swap;
  if (straight) {
    m =
      fitFind('coupling', x => x.meta.d[0] === a.d && x.meta.d[1] === b.d) ||
      fitFind('reducer', x => x.meta.d[0] === a.d && x.meta.d[1] === b.d);
    swap = false;
    if (!m) {
      m =
        fitFind('coupling', x => x.meta.d[0] === b.d && x.meta.d[1] === a.d) ||
        fitFind('reducer', x => x.meta.d[0] === b.d && x.meta.d[1] === a.d);
      swap = true;
    }
  } else {
    m = a.d === b.d ? fitFind('elbow', x => x.meta.d[0] === a.d && x.meta.d[1] === b.d) : null;
    swap = false;
  }
  if (!m) return null;
  const [pa, pb] = swap ? [b, a] : [a, b];
  const ia = fitPipePort(m, 'a'),
    ib = fitPipePort(m, 'b');
  const sl = [sleeveFor(pa.e, P, pa.dir, ia.stop), sleeveFor(pb.e, P, pb.dir, ib.stop)];
  if (sl.some(x => !x)) return null;
  const da = fitPort(m, 'a').dir,
    db = fitPort(m, 'b').dir;
  const xf = straight
    ? fitXf(P, m.meta.c, da, fitSideM(da), pa.dir, fitSide(pa.dir))
    : fitXf(P, m.meta.c, da, db, pa.dir, pb.dir);
  return {
    kind: straight ? 'joint' : 'elbow',
    m,
    P,
    xf,
    sleeves: sl,
    trims: [pa, pb].map((x, k) => ({ id: x.e.id, i: x.i, t: [ia, ib][k].stop - fv.dot(fv.sub(x.p, P), x.dir) })),
    cuts: [],
    rows: [fitRow(m), ...sl.map(s => fitRow(s.m))]
  };
}
/** A job of three pipe ends at one point: a tee (two collinear ends and a branch at 90°). */
function fitTee3(grp, P, sleeveFor) {
  for (let i = 0; i < 3; i++)
    for (let j = i + 1; j < 3; j++) {
      const k = 3 - i - j,
        r1 = grp[i],
        r2 = grp[j],
        br = grp[k];
      if (fv.dot(r1.dir, r2.dir) > -Math.cos((4 * Math.PI) / 180)) continue;
      if (Math.abs(fv.dot(br.dir, r1.dir)) > 0.07) continue;
      if (fitGof(r1.e)) {
        const job = r1.d === r2.d ? gofTee(P, r1, r2, br, [r1, r2, br], [], undefined) : null;
        if (!job) continue;
        return job;
      }
      if (fitPpr(r1.e)) {
        // PPR: the run has one diameter (a tee of the models has equal run sockets), the branch may be smaller
        const pk = r1.d === r2.d ? pprPick('ptee', [r1.d, br.d, r2.d]) : null;
        if (!pk) continue;
        return fitTeeJob(
          pk.m,
          P,
          r1,
          r2,
          br,
          sleeveFor,
          [r1, r2, br].map(x => ({ id: x.e.id, i: x.i, en: x })),
          [],
          undefined,
          pk.k
        );
      }
      const pick = (x, y) => fitFind('tee', m => m.meta.d[0] === x.d && m.meta.d[2] === y.d && m.meta.d[1] === br.d);
      const swap = !pick(r1, r2);
      const [ra, rc] = swap ? [r2, r1] : [r1, r2];
      const m = pick(ra, rc);
      if (!m) continue;
      return fitTeeJob(
        m,
        P,
        ra,
        rc,
        br,
        sleeveFor,
        [ra, rc, br].map(x => ({ id: x.e.id, i: x.i, en: x })),
        []
      );
    }
  return null;
}
/** The tee job for given ends (run a, run c, branch) and what to trim / cut. */
function fitTeeJob(m, P, ra, rc, br, sleeveFor, trims, cuts, owner, k) {
  const st = id => fitStopK(m, id, k);
  const sl = [
    sleeveFor(ra.e, P, ra.dir, st('a')),
    sleeveFor(br.e, P, br.dir, st('b')),
    sleeveFor(rc.e, P, rc.dir, st('c'))
  ];
  if (sl.some(x => !x)) return null;
  const xf = fitXfK(P, m.meta.c, fitPort(m, 'a').dir, fitPort(m, 'b').dir, ra.dir, br.dir, k);
  const stopOf = { [ra.e.id + ':' + ra.i]: st('a'), [rc.e.id + ':' + rc.i]: st('c'), [br.e.id + ':' + br.i]: st('b') };
  return {
    kind: 'tee',
    m,
    k: k || 1,
    P,
    xf,
    sleeves: sl,
    owner,
    trims: trims
      .filter(t => t.en)
      .map(t => ({ id: t.id, i: t.i, t: stopOf[t.id + ':' + t.i] - fv.dot(fv.sub(t.en.p, P), t.en.dir) })),
    cuts,
    rows: [fitRow(m), ...sl.filter(s => s.m).map(s => fitRow(s.m))]
  };
}
/** A tee on the run of the pipe h where the pipe b ends (t — the tee of the network). */
function fitTeeRun(h, t, bEnd, sleeveFor) {
  if (!bEnd) return null;
  const zs = pipeZ(h),
    a = h.pts[t.i],
    c = h.pts[t.i + 1];
  const L = dist(a, c) || 1,
    f = dist(a, t.p) / L;
  const z = zs[t.i] + (zs[t.i + 1] - zs[t.i]) * f;
  const P = [t.p.x, t.p.y, z];
  if (Math.abs(bEnd.p[2] - z) > 12) return null;
  const u = fvN([c.x - a.x, c.y - a.y, zs[t.i + 1] - zs[t.i]]);
  const bd = bEnd.dir;
  if (Math.abs(fv.dot(u, bd)) > 0.07) return null;
  if (fitGof(h)) {
    const ra_ = { e: h, i: -1, d: h.d, dir: [-u[0], -u[1], -u[2]], p: P },
      rc_ = { e: h, i: -2, d: h.d, dir: u, p: P };
    const br_ = { e: bEnd.e, i: bEnd.i, d: bEnd.d, dir: bd, p: bEnd.p };
    const job_ = gofTee(P, ra_, rc_, br_, [br_], [{ id: h.id, P }], h.id);
    if (job_) job_.trims = job_.trims.filter(x => x.id === bEnd.e.id);
    return job_;
  }
  const pk = fitPpr(h)
    ? pprPick('ptee', [h.d, bEnd.d, h.d])
    : { m: fitFind('tee', x => x.meta.d[0] === h.d && x.meta.d[2] === h.d && x.meta.d[1] === bEnd.d), k: 1 };
  if (!pk || !pk.m) return null;
  const m = pk.m;
  const ra = { e: h, i: -1, d: h.d, dir: [-u[0], -u[1], -u[2]], p: P },
    rc = { e: h, i: -2, d: h.d, dir: u, p: P };
  const br = { e: bEnd.e, i: bEnd.i, d: bEnd.d, dir: bd, p: bEnd.p };
  const job = fitTeeJob(
    m,
    P,
    ra,
    rc,
    br,
    sleeveFor,
    [{ id: bEnd.e.id, i: bEnd.i, en: bEnd }],
    [{ id: h.id, P, a: fitStopK(m, 'a', pk.k), c: fitStopK(m, 'c', pk.k) }],
    h.id,
    pk.k
  );
  if (job) {
    job.owner = h.id;
    job.trims = job.trims.filter(x => x.id === bEnd.e.id);
  }
  return job;
}
/** A pipe end at a port of a fixture: the wall elbow (wall port) or the eurocone connector (manifold). */
function fitPortEnd(en, q, sleeveFor) {
  const f = q.fix;
  if (!f) return null;
  const K = FIXK[f.kind] || {};
  const P = en.p;
  if (f.kind === 'manifold') {
    const m = fitFind('euro', x => x.meta.d[0] === en.d && !x.meta.nickel);
    if (!m) return null;
    const sl = sleeveFor(en.e, P, en.dir, 0);
    if (!sl) return null;
    const a = fitPort(m, 'a').dir;
    return {
      kind: 'euro',
      m,
      P,
      xf: fitXf(P, m.meta.c, a, fitSideM(a), en.dir, fitSide(en.dir)),
      sleeves: [sl],
      trims: [{ id: en.e.id, i: en.i, t: 0 }],
      cuts: [],
      rows: [fitRow(m), fitRow(sl.m)]
    };
  }
  // a port with its own direction (K.ports: dir — the way a pipe leaves the port, away from the fixture): the pipe that comes at 90° to it gets a threaded elbow
  const qd = q.dir && !K.fitOwn ? fitPortDir(f, q.dir) : null;
  if (qd) return fitPortElbow(en, q, qd, sleeveFor);
  if (K.src || !f.host) return null;
  const w = byId(f.host);
  if (!w || !w.th || !w.a) return null; // the host of a wall fixture is a wall (it has thickness and an axis)
  const wi = wallInfo(w);
  const off = dot(sub({ x: P[0], y: P[1] }, w.a), wi.n);
  // a riser that goes inside the wall: the elbow and its sleeve stand where the pipe ends in the wall (pipe-inwall.js)
  const run = pwRuns(en.e).find(x => x.i === en.i && x.inWall);
  const Pw = run
    ? [P[0] + run.host.n.x * (run.ax + run.host.off), P[1] + run.host.n.y * (run.ax + run.host.off), P[2]]
    : P;
  if (Math.abs(off) < w.th / 2 - 5 || Math.abs(off) > w.th / 2 + 40) return null;
  const room = [wi.n.x * Math.sign(off), wi.n.y * Math.sign(off), 0];
  if (Math.abs(fv.dot(en.dir, room)) > 0.2) return null;
  // a module that draws its own elbows (K.fitOwn): the pipe only gets its sleeve, and only when it comes from below
  const own = !!K.fitOwn;
  if (own && ((en.d !== 16 && en.d !== 20) || en.dir[2] > -0.95)) return null;
  const thr = own || !/¾/.test(q.n || '') ? '1/2' : '3/4';
  const m =
    fitFind('walle', x => x.meta.d[0] === en.d && x.meta.thr === thr) || fitFind('walle', x => x.meta.d[0] === en.d);
  if (!m) return null;
  const ia = fitPipePort(m, 'a');
  // the elbow of a kit may stand turned in its plate: the end of the pipe enters it along its axis
  const dir = (run && pwDir(run)) || en.dir;
  const sl = sleeveFor(en.e, Pw, dir, ia.stop);
  if (!sl) return null;
  return {
    kind: own ? 'wallown' : 'wall',
    m,
    P: Pw,
    xf: fitXf(Pw, m.meta.c, fitPort(m, 'a').dir, fitPort(m, 'b').dir, dir, room),
    sleeves: [sl],
    trims: [{ id: en.e.id, i: en.i, t: ia.stop }],
    cuts: [],
    rows: own ? [fitRow(sl.m)] : [fitRow(m), fitRow(sl.m)]
  };
}
/** World unit vector of the local direction dir ([dx, dy, dz] in the frame of the fixture f; the plan part is turned like the points of the fixture). */
function fitPortDir(f, dir) {
  const o = LP(f, 0, 0),
    t = LP(f, dir[0], dir[1]);
  return fvN([t.x - o.x, t.y - o.y, dir[2] || 0]);
}
/** The 3D point of the end of the pipe where the riser runs in the wall (pwRuns: the end is shifted into the wall by the depth of the axis), else the end itself. */
function fitInWallEnd(en) {
  const r = pwRuns(en.e).find(x => x.inWall && x.i === en.i);
  if (!r) return en.p;
  const k = r.ax + r.host.off;
  return [en.p[0] + r.host.n.x * k, en.p[1] + r.host.n.y * k, en.p[2]];
}
/**
 * A pipe end at a port of a fixture whose direction differs by ~90° from the direction of the pipe (the inlet of a cistern at the side, a pipe from below):
 * the TECE wall elbow with the thread ½″ / ¾″ stands on the end, its thread looks at the fixture, the pipe is cut at the stop; the press sleeve and the
 * elbow are counted by the pipe. A straight approach (the pipe goes the way the port looks) and other angles give no elbow.
 */
function fitPortElbow(en, q, qd, sleeveFor) {
  if (Math.abs(fv.dot(en.dir, qd)) > 0.2) return null;
  const thr = q.thr || (/¾/.test(q.n || '') ? '3/4' : '1/2');
  // the wall elbow (with the lugs) only where the port is on a wall (a riser to it runs in / along the wall); a port of a cistern, a boiler, a module in the room gets the threaded elbow with
  // a female thread (elbowf 768016 / 768020 / 768025: the inlets are male threads), without fixing
  const onWall = pwRuns(en.e).some(r => r.i === en.i);
  const pick = k =>
    fitFind(k, x => x.meta.d[0] === en.d && x.meta.thr === thr) || fitFind(k, x => x.meta.d[0] === en.d);
  const m = (onWall ? pick('walle') : pick('elbowf') || pick('walle')) || pick('walle');
  if (!m) return null;
  const ia = fitPipePort(m, 'a');
  // a riser in the wall (pipe-inwall.js) ends inside the wall: the elbow stands at the real end of the pipe, its thread (the end piece to the port) looks at the fixture
  const P = fitInWallEnd(en);
  const sl = sleeveFor(en.e, P, en.dir, ia.stop);
  if (!sl) return null;
  const toFix = [-qd[0], -qd[1], -qd[2]];
  return {
    kind: m.meta.fit === 'walle' ? 'wall' : 'thrd',
    m,
    P,
    xf: fitXf(P, m.meta.c, fitPort(m, 'a').dir, fitPort(m, 'b').dir, en.dir, toFix),
    sleeves: [sl],
    trims: [{ id: en.e.id, i: en.i, t: ia.stop }],
    cuts: [],
    rows: [fitRow(m), fitRow(sl.m)]
  };
}
/**
 * A pipe that has no TECE fittings (PPR, a steel pipe, Ø32 …) and comes at 90° to the direction of a fixture port: { P (the end), toFix (unit vector to the fixture), thr ('1/2' / '3/4'), d }
 * or null. The generator draws a parametric PPR elbow with the inner thread there, the specification names it.
 */
export function fitPortStub(e, i) {
  if (fitEligible(e) || fitGof(e) || pkind(e) !== 'water' || !e.pts || e.pts.length < 2) return null;
  const k = i === 0 ? 0 : 1;
  let en = fitEnds(e)[k];
  const q = portAt(fitPlanPt(e, en.i, en.p[2]), 30, (PSYS[e.sys] || {}).g);
  if (!q || !q.fix || !q.dir) return null;
  const st = fitPortSite(en, q);
  if (!st) return null;
  en = st.en;
  const K = FIXK[q.fix.kind] || {};
  if (K.fitOwn || K.src || q.fix.kind === 'manifold') return null;
  const qd = fitPortDir(q.fix, q.dir);
  if (Math.abs(fv.dot(en.dir, qd)) > 0.2) return null;
  return {
    P: fitInWallEnd(en),
    toFix: [-qd[0], -qd[1], -qd[2]],
    thr: q.thr || (/¾/.test(q.n || '') ? '3/4' : '1/2'),
    d: e.d
  };
}
/**
 * Remarks about the ends of a pipe at the cistern inlet of an installation (the port with a direction, kind wcinst) that got no angle fitting: [{ msg, p }].
 * The pipe goes along the inlet (straight) or at a slant, or the library has no wall elbow for the size; a pipe that only stands under the inlet in the plan is lifted
 * to it (fitLiftEnd) and gets the elbow, so there is no remark.
 */
export function fitPortIssues(e) {
  const out = [];
  if (!e.pts || e.pts.length < 2 || pkind(e) !== 'water') return out;
  const g = (PSYS[e.sys] || {}).g;
  if (fitGof(e)) out.push(...gofThreadIssues(e));
  for (const en0 of fitEnds(e)) {
    const q = portAt(fitPlanPt(e, en0.i, en0.p[2]), 30, g);
    if (!q || !q.fix || q.fix.kind !== 'wcinst' || !q.dir) continue;
    const st = fitPortSite(en0, q);
    if (!st) continue;
    const dot_ = fv.dot(st.en.dir, fitPortDir(q.fix, q.dir));
    const has = fitEligible(e) || fitGof(e) ? !!fitEndJob(e, en0.i) : !!fitPortStub(e, en0.i === 0 ? 0 : 1);
    if (has) continue;
    let why = '';
    if (Math.abs(dot_) > 0.94)
      why = 'труба идёт вдоль входа (прямо) — подведите её к входу под 90° (снизу или сбоку), и встанет угловой фитинг';
    else if (Math.abs(dot_) > 0.2)
      why = `труба подходит к входу под углом ${Math.round((Math.acos(Math.min(1, Math.abs(dot_))) * 180) / Math.PI)}°, а не под 90°`;
    else if (fitEligible(e) && (fitIndex().walle || []).length + (fitIndex().elbowf || []).length)
      why = `в библиотеке нет уголка TECE для Ø${e.d} (${e.mat}) — возьмите Ø16–25 или PPR с угольником`;
    if (why) out.push({ msg: `Подвод к бачку без углового фитинга — ${why}.`, p: e.pts[en0.i] });
  }
  return out;
}
/** Part of the 3D key of a pipe: the PPR elbows at its ends (see fitPortStub). */
export const fitStubKey = e =>
  [0, 1].map(i => {
    const s = fitPortStub(e, i);
    return s ? [s.thr, ...s.P.map(Math.round)] : 0;
  });
/**
 * The elbows at the 90° turns inside a pipe (any plane): TECE 767016 / 020 / 025 with a press sleeve at both ends; the pipe is cut
 * at the stops (a cut of the path at the corner). Off when the pipe has turns === 'bend' (the bend and the clips stay), and at a
 * turn whose legs are too short for the stops (it stays a bend). Jobs carry turnI (the vertex number).
 */
function fitTurns(e, sleeveFor, site0) {
  const out = [];
  if (e.turns === 'bend') return out;
  const plan = e.turns === 'auto' ? bendPlan(e) : null; // «auto»: an elbow only where the bend plan puts one
  if (e.turns === 'auto' && !plan) return out;
  const m = fitFind('elbow', x => x.meta.d[0] === e.d && x.meta.d[1] === e.d);
  if (!m) return out;
  const ia = fitPipePort(m, 'a'),
    ib = fitPipePort(m, 'b');
  const zs = pipeZ(e),
    n = e.pts.length;
  const Q = e.pts.map((p, i) => [p.x, p.y, zs[i]]);
  const used = new Array(n).fill(0); // length of the segment i → i+1 taken by the stops
  // the fittings at the ends of the pipe (a wall elbow, a euro-cone, a coupling) also take their stops from the first and the last leg
  if (site0)
    [0, 1].forEach(k => {
      const j = site0.endJob[k];
      const t = j && j.trims.find(x => x.id === e.id && (x.i === 0) === (k === 0));
      if (t) used[k === 0 ? 0 : n - 2] += Math.max(0, t.t);
    });
  for (let i = 1; i < n - 1; i++) {
    const du = fv.sub(Q[i - 1], Q[i]),
      dv = fv.sub(Q[i + 1], Q[i]);
    const l1 = Math.hypot(...du),
      l2 = Math.hypot(...dv);
    if (l1 < 1 || l2 < 1) continue;
    if (plan && !(plan.get(i) && plan.get(i).elbow)) continue;
    const u = fvN(du),
      v = fvN(dv);
    if (Math.abs(fv.dot(u, v)) > 0.07) continue;
    if (used[i - 1] + ia.stop > l1 - 5 || used[i] + ib.stop > l2 - 5) continue;
    const sl = [sleeveFor(e, Q[i], u, ia.stop), sleeveFor(e, Q[i], v, ib.stop)];
    if (sl.some(x => !x)) continue;
    used[i - 1] += ia.stop;
    used[i] += ib.stop;
    out.push({
      kind: 'elbow',
      m,
      P: Q[i],
      owner: e.id,
      turnI: i,
      xf: fitXf(Q[i], m.meta.c, fitPort(m, 'a').dir, fitPort(m, 'b').dir, u, v),
      sleeves: sl,
      trims: [],
      cuts: [{ id: e.id, P: Q[i], a: ia.stop, c: ib.stop }],
      rows: [fitRow(m), ...sl.map(x => fitRow(x.m))]
    });
  }
  return out;
}
/** True when the library has no elbow record for the pipe (models not available): an elbow planned there is not a defect of the route. */
export function fitNoElbowRec(e) {
  if (fitGof(e)) return !gofPick('elbow', [gofSpec(e.d).thr, gofSpec(e.d).thr]);
  return !fitFind('elbow', x => x.meta.d[0] === e.d && x.meta.d[1] === e.d);
}
/** The elbow job at the vertex i of the pipe (or null): the pipe turns there without a bend; checked against the current point q. */
export function fitTurnJob(e, i, q) {
  if (!fitAny(e) || (e.turns === 'bend' && !fitPpr(e))) return null; // a PPR pipe cannot be bent: the turn property does not apply
  if (e.turns === 'auto' && !fitPpr(e)) {
    const pl = bendPlan(e),
      pv = pl && pl.get(i);
    if (!pv || !pv.elbow) return null;
  }
  const s = fitSites().get(e.id);
  const j = s && s.turn[i];
  return j && Math.hypot(j.P[0] - q[0], j.P[1] - q[1], j.P[2] - q[2]) < 1 ? j : null;
}
/** Largest deviation of the right angle between the legs of a clip (cosine, ≈ 0.6°) and of a leg from the plumb / the level (sine, 0.5°): the pipe must lie in the channel within 1 mm. */
const FIT_BEND_COS = 0.01,
  FIT_BEND_SIN = 0.0087;
/** Margin (mm) kept at a free pipe end beyond the tangent point of a clip, and between the body of a clip and the surface of another pipe. */
const FIT_BEND_END = 20,
  FIT_BEND_GAP = 1;
/**
 * The axis of the channel of a clip of a bend (fixator, guide corner) in the world: the straight stretch of the leg A, the quarter circle of the radius `meta.bend.R`, the
 * straight stretch of the leg B (the data of the model: `corner`, `legA`, `legB`, `R`, `lenA`, `lenB`), carried by the map of the job `xf`. The pipe that goes through the clip has this axis.
 * @param {{m: {meta: {bend: object}}, xf: function}} j a job of kind 'bend' (see fitBends)
 * @param {number} [k] arc segments (default 12)
 * @returns {number[][]} points [x, y, z], mm, from the end of the leg A to the end of the leg B
 */
function fitBendAxis(j, k = 12) {
  const b = j.m.meta.bend,
    c = b.corner,
    R = b.R,
    A = b.legA,
    B = b.legB;
  const at = (u, t) => [c[0] + u[0] * t, c[1] + u[1] * t, c[2] + u[2] * t];
  const C = [c[0] + (A[0] + B[0]) * R, c[1] + (A[1] + B[1]) * R, c[2] + (A[2] + B[2]) * R];
  const pts = [at(A, R + b.lenA), at(A, R)];
  for (let i = 1; i < k; i++) {
    const f = (Math.PI / 2) * (i / k);
    pts.push([0, 1, 2].map(q => C[q] - B[q] * R * Math.cos(f) - A[q] * R * Math.sin(f)));
  }
  pts.push(at(B, R), at(B, R + b.lenB));
  return pts.map(p => j.xf(...p));
}
/**
 * The clips of the 90° bends of a pipe where the pipe runs through them (TECE fixator 77910010 / 11 for PEX-a Ø16 / 20, guide corner 718005 for the multilayer Ø16): a vertical piece
 * turns into a horizontal one, within 300 mm of the floor. The pipe goes ALONG the clip: its axis there is the channel of the model (the arc of the radius `meta.bend.R`, see
 * pipeModules, which takes the radius from this job), so a clip is placed only where the pipe can follow it, and nowhere else:
 *  - the legs are at right angles (±0.6°), one is vertical (±0.5°: a sloping descent has no clip), the other is level (±0.5°);
 *  - no elbow stands at the turn (`turned`), the pipe is not set to bend by hand (`bendTool` 'hand'), the radius of the model is not below 5·D (BEND_K, the tool) and, with the turns mode
 *    «auto», not above the radius the bend plan allows for this turn;
 *  - both legs are long enough for the arc (R from the corner) and the neighbour turn / a free end (20 mm);
 *  - the body of the clip (the tube of the model around the channel) keeps clear of the walls and of the other pipes.
 * @param {object} e the pipe
 * @param {Object<number, object>} turned vertex → the elbow job (those vertices are skipped)
 * @returns {object[]} jobs { kind: 'bend', i (vertex), R, ... }
 */
function fitBends(e, turned) {
  const out = [];
  if (e.d !== 16 && e.d !== 20) return out;
  if (e.bendTool === 'hand') return out;
  const m =
    e.mat === 'PE-Xc (PEX) сшитый полиэтилен'
      ? fitFind('fixator', x => x.meta.d[0] === e.d)
      : e.d === 16
        ? fitFind('guide', () => true)
        : null;
  if (!m || !m.meta.bend || !(m.meta.bend.R > 0) || !BEND_K[e.mat]) return out;
  const b = m.meta.bend,
    n = e.pts.length;
  if (b.R < BEND_K[e.mat].tool * e.d - 0.01) return out; // the radius of the clip is below the minimum of the pipe
  const zs = pipeZ(e);
  const pl = e.turns === 'auto' ? bendPlan(e) : null;
  const P3 = i => [e.pts[i].x, e.pts[i].y, zs[i]];
  /** What a neighbour vertex j takes of the leg towards the vertex i: the arc / elbow of its own turn, or a free end margin. */
  const take = j => {
    if (j === 0 || j === n - 1) return FIT_BEND_END;
    if (turned[j]) return 30;
    const p = P3(j),
      a = fv.sub(P3(j - 1), p),
      c = fv.sub(P3(j + 1), p);
    if (Math.hypot(...a) < 1 || Math.hypot(...c) < 1) return 0;
    const th = Math.tan((Math.PI - Math.acos(Math.max(-1, Math.min(1, fv.dot(fvN(a), fvN(c)))))) / 2);
    const pv = pl && pl.get(j);
    const g = pv ? (pv.elbow ? pv.rmin : pv.R) * pv.th : plib(e).R * e.d * th;
    const plumb = x => Math.abs(x[2]) / Math.hypot(...x) > 0.999;
    return Math.max(g, th > 0.9 && th < 1.1 && plumb(a) !== plumb(c) ? b.R : 0); // a vertical ↔ level 90° turn may carry a clip of its own: it takes its radius
  };
  const walls = bendWalls();
  const others = [];
  for (const o of S.ents) {
    if (o === e || o.type !== 'pipe' || !visible(o) || !o.pts || o.pts.length < 2) continue;
    const zo = pipeZ(o);
    for (let k = 0; k + 1 < o.pts.length; k++)
      others.push({
        a: [o.pts[k].x, o.pts[k].y, zo[k]],
        b: [o.pts[k + 1].x, o.pts[k + 1].y, zo[k + 1]],
        r: o.d / 2
      });
  }
  for (let i = 1; i < n - 1; i++) {
    if (turned[i]) continue;
    const Q = P3(i),
      A = P3(i - 1),
      B = P3(i + 1);
    const u = fvN(fv.sub(A, Q)),
      v = fvN(fv.sub(B, Q)); // from the corner along both legs
    if (Math.abs(fv.dot(u, v)) > FIT_BEND_COS) continue;
    const vu = Math.abs(u[2]) > 1 - FIT_BEND_SIN ** 2 / 2 && Math.abs(v[2]) < FIT_BEND_SIN,
      vv = Math.abs(v[2]) > 1 - FIT_BEND_SIN ** 2 / 2 && Math.abs(u[2]) < FIT_BEND_SIN;
    if (vu === vv || Q[2] > 300 || Math.min(A[2], B[2], Q[2]) < -500) continue;
    const pv = pl && pl.get(i);
    if (pv && (pv.elbow || pv.R < b.R - 0.5)) continue; // the plan has an elbow there, or the arc of the clip does not fit the neighbours
    const lu = Math.hypot(...fv.sub(A, Q)),
      lv = Math.hypot(...fv.sub(B, Q));
    if (lu < b.R + take(i - 1) + FIT_BEND_GAP || lv < b.R + take(i + 1) + FIT_BEND_GAP) continue;
    const [vert, hor] = vu ? [u, v] : [v, u];
    const wA = b.aVert ? vert : hor,
      wB = b.aVert ? hor : vert;
    const job = {
      kind: 'bend',
      m,
      i,
      R: b.R,
      P: Q,
      owner: e.id,
      xf: fitXf(Q, m.meta.c, b.legA, b.legB, wA, wB),
      sleeves: [],
      trims: [],
      cuts: [],
      rows: [fitRow(m)]
    };
    // the body of the clip keeps clear of the walls and of the other pipes
    const ax = fitBendAxis(job),
      bw = b.w || 12.5;
    let free = true;
    for (const p of ax) {
      for (const W of walls) {
        if (p[0] < W.bb[0] - bw || p[0] > W.bb[2] + bw || p[1] < W.bb[1] - bw || p[1] > W.bb[3] + bw) continue;
        if (bendPolyDist(p[0], p[1], W) < bw) free = false;
      }
      for (const o of others) {
        const d = fv.sub(o.b, o.a),
          L2 = fv.dot(d, d) || 1;
        const t = Math.max(0, Math.min(1, fv.dot(fv.sub(p, o.a), d) / L2));
        const q = [o.a[0] + d[0] * t, o.a[1] + d[1] * t, o.a[2] + d[2] * t];
        if (Math.hypot(...fv.sub(p, q)) < bw + o.r + FIT_BEND_GAP) free = false;
      }
      if (!free) break;
    }
    if (free) out.push(job);
  }
  return out;
}
/**
 * The clip of a bend that stands at the vertex i of the pipe (or null): the pipe goes through it along its channel, so the arc of this turn has the radius of the clip.
 * @param {object} e the pipe
 * @param {number} i the vertex
 * @returns {{kind: string, R: number, m: object, xf: function}|null} the job of the site (see fitBends)
 */
export function fitBendAt(e, i) {
  if (!fitAny(e) || !fitEligible(e)) return null;
  const s = fitSites().get(e.id);
  return (s && s.bend[i]) || null;
}

/** The job of the site that starts at the pipe end i (or null): the pipe does not count the generic fitting there. */
export function fitEndJob(e, i) {
  if (!fitEligible(e) && !fitGof(e)) return null;
  const s = fitSites().get(e.id);
  return s ? s.endJob[i === 0 ? 0 : 1] : null;
}
/** Specification rows { key, name } of the jobs that the pipe owns (every fitting is counted once, by its owner). */
export function fitOwnedRows(e) {
  if (!fitEligible(e) && !fitGof(e)) return [];
  const s = fitSites().get(e.id);
  return s ? s.own.flatMap(j => j.rows) : [];
}
/** Number of the jobs on the pipe and their loaded states: part of the 3D key of the pipe. */
export function fitKey(e) {
  if (!fitAny(e)) return null;
  const s = fitSites().get(e.id);
  const jk = fitPpr(e) ? pprJointPick(e) : null;
  const jobs = s
    ? s.jobs.map(j => [
        j.m.id,
        fitReady(j),
        Math.round((j.k || 1) * 1000),
        Math.round(j.P[0]),
        Math.round(j.P[1]),
        Math.round(j.P[2])
      ])
    : null;
  const x45 = jk && crossOf(e).some(c => c.e45) ? pprPick('pelbow45', [e.d, e.d]) : null;
  return jk
    ? [jobs, jk.m.id, fitReady({ m: jk.m, sleeves: [] }), x45 && [x45.m.id, fitReady({ m: x45.m, sleeves: [] })]]
    : jobs;
}
/** All models of the job are loaded (the request of loading is started for the missing ones). */
export function fitReady(j) {
  let ok = true;
  for (const id of [...(j.m.virtual ? [] : [j.m.id]), ...j.sleeves.filter(s => s.m).map(s => s.m.id)])
    if (!libModel(id)) ok = false;
  return ok;
}
/** Names of the models that a pipe of the site uses (for tests and the card). */
function fitModelsOf(e) {
  const s = fitAny(e) && fitSites().get(e.id);
  return s ? s.jobs.map(j => j.m.id) : [];
}
/** Cuts a polyline (3D points) at the ends and at the cuts: returns the list of the remaining polylines. */
export function fitCutPath(pts, t0, t1, cuts) {
  const Ls = [0];
  for (let i = 1; i < pts.length; i++) Ls.push(Ls[i - 1] + Math.hypot(...fv.sub(pts[i], pts[i - 1])));
  const L = Ls[Ls.length - 1];
  const at = s => {
    s = Math.max(0, Math.min(L, s));
    let i = 1;
    while (i < pts.length - 1 && Ls[i] < s) i++;
    const f = (s - Ls[i - 1]) / (Ls[i] - Ls[i - 1] || 1);
    return fvAdd(pts[i - 1], fv.sub(pts[i], pts[i - 1]), f);
  };
  const gaps = cuts
    .map(c => {
      let best = Infinity,
        s = 0;
      for (let i = 1; i < pts.length; i++) {
        const d = fv.sub(pts[i], pts[i - 1]),
          l2 = fv.dot(d, d) || 1;
        const t = Math.max(0, Math.min(1, fv.dot(fv.sub(c.P, pts[i - 1]), d) / l2));
        const q = fvAdd(pts[i - 1], d, t),
          dd = Math.hypot(...fv.sub(q, c.P));
        if (dd < best) {
          best = dd;
          s = Ls[i - 1] + t * Math.sqrt(l2);
        }
      }
      return [s - c.a, s + c.c];
    })
    .sort((a, b) => a[0] - b[0]);
  const keep = [];
  let cur = Math.max(0, t0);
  const end = L - Math.max(0, t1);
  for (const [g0, g1] of gaps) {
    if (g0 - cur > 0.5) keep.push([cur, Math.min(g0, end)]);
    cur = Math.max(cur, g1);
  }
  if (end - cur > 0.5) keep.push([cur, end]);
  return keep
    .filter(([a, b]) => b - a > 0.5)
    .map(([a, b]) => [at(a), ...pts.filter((p, i) => Ls[i] > a + 0.01 && Ls[i] < b - 0.01), at(b)]);
}
/**
 * The pipe ports of a job in the world: [{ id, Q (the point where the end of the pipe stands: the stop of the port on its axis), D (unit vector out of the fitting into the pipe) }].
 * The axis of a port is the model axis carried by the map of the job (xf), so it is the line the pipe has to come along.
 */
function fitJobPorts(j) {
  const c = j.xf(...j.m.meta.c);
  return j.m.ports
    .filter(p => fitPipePort(j.m, p.id))
    .map(p => {
      const a = j.xf(...p.p),
        b = j.xf(p.p[0] + p.dir[0], p.p[1] + p.dir[1], p.p[2] + p.dir[2]);
      const D = fvN(fv.sub(b, a)),
        t = fv.dot(fv.sub(c, a), D);
      return { id: p.id, Q: fvAdd(fvAdd(a, D, t), D, fitStopK(j.m, p.id, j.k)), D };
    });
}
/**
 * The end of a swept path (points from the end inwards) brought onto the axis of the port: the end stands at Q, the first piece runs along D, and the path returns to its own
 * course by a smooth blend (a few tens of mm, as long as the path allows), so that a pipe drawn a few mm or degrees off the axis of the fitting still enters it straight.
 */
function fitBlendEnd(pts, Q, D) {
  const n = pts.length,
    Ls = [0];
  for (let i = 1; i < n; i++) Ls.push(Ls[i - 1] + Math.hypot(...fv.sub(pts[i], pts[i - 1])));
  const L = Ls[n - 1];
  const d0 = fvN(fv.sub(pts[1], pts[0]));
  if (Math.hypot(...fv.sub(pts[0], Q)) < 0.01 && fv.dot(d0, D) > 0.999999) return pts;
  const W = Math.min(L * 0.6, 160),
    s1 = Math.min(25, W * 0.3);
  if (W < 4) return pts;
  const at = s => {
    let i = 1;
    while (i < n - 1 && Ls[i] < s) i++;
    const f = (s - Ls[i - 1]) / (Ls[i] - Ls[i - 1] || 1);
    return fvAdd(pts[i - 1], fv.sub(pts[i], pts[i - 1]), f);
  };
  const ss = new Set([0, s1, W]);
  for (let s = s1; s < W; s += 12) ss.add(s);
  for (let i = 1; i < n; i++) if (Ls[i] > s1 + 0.5 && Ls[i] < W - 0.5) ss.add(Ls[i]);
  const out = [...ss]
    .sort((a, b) => a - b)
    .map(s => {
      const o = at(s),
        t = Math.max(0, Math.min(1, (s - s1) / (W - s1))),
        w = t * t * (3 - 2 * t),
        q = fvAdd(Q, D, s);
      return [q[0] + (o[0] - q[0]) * w, q[1] + (o[1] - q[1]) * w, q[2] + (o[2] - q[2]) * w];
    });
  return [...out, ...pts.filter((p, i) => Ls[i] > W + 0.01)];
}
/** The swept paths of a pipe with their ends brought onto the axes of the ports of the jobs (see fitBlendEnd). */
export function fitAlignPaths(paths, jobs) {
  const ports = jobs.flatMap(fitJobPorts);
  const ends = [];
  paths.forEach((p, k) => {
    ends.push({ k, head: true, E: p[0] }, { k, head: false, E: p[p.length - 1] });
  });
  const pairs = [];
  ends.forEach((en, i) =>
    ports.forEach((q, j) => {
      const d = Math.hypot(...fv.sub(en.E, q.Q));
      if (d < 60) pairs.push({ d, i, j });
    })
  );
  pairs.sort((a, b) => a.d - b.d);
  const uE = new Set(),
    uP = new Set(),
    out = paths.map(p => p);
  for (const { i, j } of pairs) {
    if (uE.has(i) || uP.has(j)) continue;
    uE.add(i);
    uP.add(j);
    const en = ends[i],
      q = ports[j],
      p = out[en.k];
    if (p.length < 2) continue;
    out[en.k] = en.head ? fitBlendEnd(p, q.Q, q.D) : fitBlendEnd(p.slice().reverse(), q.Q, q.D).reverse();
  }
  return out;
}
/**
 * Plan of the 3D of a pipe: { paths (the polylines to sweep instead of the whole path), put(mb) (places the models), tee(t) (true when
 * the tee of the network is made by a model) }. Jobs whose files are not loaded are left out together with their trims.
 */
export function fitPlan(e, pts, M) {
  const none = { paths: [pts], put: () => {}, tee: () => false, joint: () => false };
  if (!fitAny(e)) return none;
  const s = fitSites().get(e.id);
  // PPR: the couplings at the joints of the stock lengths (4 m) of the run, from the modules of the pipe M
  const stick = fitPpr(e) && M ? pprStickJobs(e, M) : [];
  const cross = fitPpr(e) ? pprCrossJobs(e, pts) : [];
  if ((!s || !s.jobs.length) && !stick.length && !cross.length) return none;
  const jobs = [...(s ? s.jobs : []), ...stick, ...cross].filter(fitReady);
  if (!jobs.length) return none;
  let t0 = 0,
    t1 = 0;
  const cuts = [];
  for (const j of jobs) {
    for (const t of j.trims) if (t.id === e.id) t.i === 0 ? (t0 = Math.max(t0, t.t)) : (t1 = Math.max(t1, t.t));
    for (const c of j.cuts) if (c.id === e.id) cuts.push(c);
  }
  const paths = fitAlignPaths(fitCutPath(pts, t0, t1, cuts), jobs);
  return {
    paths,
    joint: P => jobs.some(j => j.stick && j.owner === e.id && Math.hypot(...fv.sub(j.P, P)) < 1),
    tee: t =>
      jobs.some(
        j => j.kind === 'tee' && j.owner === e.id && j.cuts.some(c => dist({ x: c.P[0], y: c.P[1] }, t.p) < 25)
      ),
    put(mb, col) {
      mb.det(true); // fittings are small details: only near the camera, cell by cell (core/mesh.js det)
      for (const j of jobs) {
        if (j.owner !== e.id) continue;
        if (j.nuts) gofPutNuts(mb, j);
        if (j.kind !== 'wallown' && !j.m.virtual)
          libModelPut(
            mb,
            j.m.meta.mat === 'ppr' ? pprPaint(libModel(j.m.id), col) : libModel(j.m.id),
            ['body'],
            j.xf,
            false,
            j.m.meta.mat === 'gof' ? GOFS_BRASS : undefined
          );
        const jp = fitJobPorts(j);
        for (const sl of j.sleeves) {
          if (!sl.m) continue;
          const m = libModel(sl.m.id);
          // the sleeve stands on the axis of the port (the pipe is brought onto it), not on the line of the drawn pipe
          const q = jp
            .filter(x => Math.hypot(...fv.sub(sl.P, x.Q)) < 60)
            .sort((a, b) => Math.hypot(...fv.sub(sl.P, a.Q)) - Math.hypot(...fv.sub(sl.P, b.Q)))[0];
          const P_ = q ? q.Q : sl.P,
            d_ = q ? q.D : sl.dir;
          if (m) libModelPut(mb, m, ['body'], fitXf(P_, [0, 0, 0], [0, 0, 1], [1, 0, 0], d_, fitSide(d_)));
        }
      }
      mb.det(false);
    }
  };
}
/** Wall elbow of a module with two outlets (TECEprofil module): the mounting plate and the elbows, true when drawn. */
export function fitModuleOutlets(mb, xs, y, z) {
  const me = fitFind('walle', x => x.meta.d[0] === 16 && x.meta.thr === '1/2'),
    mp = fitFind('plate2', () => true);
  if (!me || !mp) return false;
  const E = libModel(me.id),
    Pl = libModel(mp.id);
  if (!E || !Pl) return false;
  libModelPut(mb, Pl, ['body'], (a, b, c) => [a, b + y - 15, c + z - 20]);
  for (const x of xs)
    libModelPut(
      mb,
      E,
      ['body'],
      fitXf([x, y, z], me.meta.c, fitPort(me, 'a').dir, fitPort(me, 'b').dir, [0, 0, -1], [0, 1, 0])
    );
  return true;
}
/** Specification rows [key, name, q, u] of the module outlets (one plate, two elbows). */
export function fitModuleRows() {
  const me = fitFind('walle', x => x.meta.d[0] === 16 && x.meta.thr === '1/2'),
    mp = fitFind('plate2', () => true);
  if (!me || !mp) return [];
  return [
    [fitRow(mp).key, fitRow(mp).name, 1, 'шт'],
    [fitRow(me).key, fitRow(me).name, 2, 'шт']
  ];
}
/** Readiness of the models of the module outlets (part of the 3D key of the module). */
export const fitModuleKey = () =>
  [fitFind('walle', x => x.meta.d[0] === 16 && x.meta.thr === '1/2'), fitFind('plate2', () => true)].map(
    m => !!m && !!libModel(m.id)
  );
/** The record of the connector at the top of a floor water outlet: 'f' female thread, 'm' nipple, 'n' union nut (or null). */
function fitTopRec(dw, top) {
  const kind = { f: 'thrf', m: 'thrm', n: 'nut' }[top] || 'thrf';
  const thr = kind === 'nut' && dw === 20 ? '3/4' : '1/2';
  return fitFind(kind, x => x.meta.d[0] === dw && x.meta.thr === thr);
}
/**
 * The top of a floor water outlet (the pipe in the screed goes up to z): the straight TECE connector with the thread, standing on the
 * pipe with its press sleeve; mb.fixTop of a floor outlet calls it. Returns true when the models are loaded and drawn.
 */
export function fitFloorTop(mb, x, zTop, dw, top) {
  const m = fitTopRec(dw, top),
    sm = fitSleeve('PE-Xc (PEX) сшитый полиэтилен', dw);
  if (!m || !sm) return false;
  const M = libModel(m.id),
    SM = libModel(sm.id);
  if (!M || !SM) return false;
  const a = fitPort(m, 'a').dir,
    len = m.bbox[3] - m.meta.c[0];
  const P = [x, 0, zTop - len];
  libModelPut(mb, M, ['body'], fitXf(P, m.meta.c, a, fitSideM(a), [0, 0, -1], [1, 0, 0]));
  libModelPut(mb, SM, ['body'], fitXf(P, [0, 0, 0], [0, 0, 1], [1, 0, 0], [0, 0, -1], [1, 0, 0]));
  return true;
}
/** Specification rows of the top connectors of a floor outlet: [key, name, q, u] for count legs of diameter dw. */
function fitFloorRows(dw, top, count) {
  const m = fitTopRec(dw, top),
    sm = fitSleeve('PE-Xc (PEX) сшитый полиэтилен', dw);
  if (!m || !sm) return null;
  return [
    [fitRow(m).key, fitRow(m).name, count, 'шт'],
    [fitRow(sm).key, fitRow(sm).name, count, 'шт']
  ];
}
/** Readiness of the models of the floor outlet top (part of the 3D key). */
const fitFloorKey = (dw, top) => {
  const m = fitTopRec(dw, top),
    sm = fitSleeve('PE-Xc (PEX) сшитый полиэтилен', dw);
  return [!!m && !!libModel(m.id), !!sm && !!libModel(sm.id)];
};
/** Specification rows of a fixture where the TECE connectors of the library replace the generic ones (floor outlets); rows unchanged otherwise. */
export function fitFixRows(e, rows) {
  if (e.kind !== 'floorout') return rows;
  const c = e.cfg || {},
    dw = +c.dw || 16,
    n = (c.hvs !== false ? 1 : 0) + (c.gvs !== false ? 1 : 0);
  const add = n ? fitFloorRows(dw, c.top || 'f', n) : null;
  return add ? [...rows.filter(r => !/^flw/.test(r[0])), ...add] : rows;
}
/** Part of the 3D key of a fixture: the loaded state of its library connectors. */
export function fitFixKey(e) {
  if (e.kind !== 'floorout') return 0;
  const c = e.cfg || {};
  return fitFloorKey(+c.dw || 16, c.top || 'f');
}

/* ---------- PPR pipes: elbows, tees, couplings, reducers, the threaded elbow of the models of the owner's pack ---------- */
/** The model with the PPR parts painted in the colour col (the brass parts keep their own): the tag «PPR» of the materials in model.json. */
export function pprPaint(m, col) {
  return col
    ? { ...m, parts: { ...m.parts, body: (m.parts.body || []).map(c => (c.tag === 'PPR' ? { ...c, col } : c)) } }
    : m;
}
/** A job of the PPR models: the scaled map, stops and trims of the ends (t — what is cut off the pipe end so that it stands at the stop). */
function pprJob(kind, pk, P, xf, ends, extra) {
  return { kind, m: pk.m, k: pk.k, P, xf, sleeves: [], rows: [], cuts: [], ...extra, trims: ends };
}
/**
 * A job of two PPR pipe ends at one point: a coupling (equal diameters), a reducer (the nearest model, scaled), an elbow 90° or 45°
 * (the angle between the pipes 90° or 135°, equal diameters). Other angles and different diameters at an angle have no model.
 */
function pprJoint(a, b, P) {
  const ang = (Math.acos(Math.max(-1, Math.min(1, fv.dot(a.dir, b.dir)))) * 180) / Math.PI;
  const straight = ang > 176,
    e90 = Math.abs(ang - 90) <= 4,
    e45 = Math.abs(ang - 135) <= 4;
  if (!straight && !e90 && !e45) return null;
  let pk,
    pa = a,
    pb = b;
  if (straight) {
    if (a.d === b.d) pk = pprPick('pcoupling', [a.d, b.d]);
    else {
      [pa, pb] = a.d > b.d ? [a, b] : [b, a];
      pk = pprPick('preducer', [pa.d, pb.d]);
    }
  } else if (a.d === b.d) pk = pprPick(e90 ? 'pelbow' : 'pelbow45', [a.d, b.d]);
  if (!pk) return null;
  const m = pk.m,
    da = fitPort(m, 'a').dir,
    db = fitPort(m, 'b').dir;
  const xf = straight
    ? fitXfK(P, m.meta.c, da, fitSideM(da), pa.dir, fitSide(pa.dir), pk.k)
    : fitXfK(P, m.meta.c, da, db, pa.dir, pb.dir, pk.k);
  const ends = [pa, pb].map((x, i) => ({
    id: x.e.id,
    i: x.i,
    t: fitStopK(m, ['a', 'b'][i], pk.k) - fv.dot(fv.sub(x.p, P), x.dir)
  }));
  return pprJob(straight ? 'joint' : 'elbow', pk, P, xf, ends, { cuts: [] });
}
/** The coupling model for the joints of the stock lengths of a PPR pipe: { m, k } or null. */
function pprJointPick(e) {
  return pprPick('pcoupling', [e.d, e.d]);
}
/** The couplings at the joints of the stock lengths (every 4 m of a run) of a PPR pipe: jobs that cut the pipe at the point (cuts), drawn by the pipe itself. */
function pprStickJobs(e, M) {
  const pk = pprJointPick(e),
    out = [];
  if (!pk) return out;
  const m = pk.m,
    st = fitStopK(m, 'a', pk.k),
    da = fitPort(m, 'a').dir;
  for (const run of M.runs)
    for (const j of run.joints || []) {
      const P = fvAdd(run.a3, run.u3, j),
        w = [-run.u3[0], -run.u3[1], -run.u3[2]];
      out.push(
        pprJob('joint', pk, P, fitXfK(P, m.meta.c, da, fitSideM(da), w, fitSide(w), pk.k), [], {
          owner: e.id,
          stick: true,
          cuts: [{ id: e.id, P, a: st, c: st }]
        })
      );
    }
  return out;
}
/**
 * A PPR pipe end at a fixture port (water): the elbow with the inner thread ½″ when the pipe comes at 90° to the direction of the port (the same
 * test as fitPortStub; the thread looks at the fixture), the wall outlet (water outlet) at a port on a wall; the pipe is cut at the stop of the socket.
 */
function pprPortEnd(en, q, sleeveFor) {
  if (pkind(en.e) !== 'water') return null;
  const f = q.fix;
  if (!f) return null;
  const K = FIXK[f.kind] || {};
  if (f.kind === 'manifold' || K.fitOwn || K.src) return null;
  const qd = q.dir ? fitPortDir(f, q.dir) : null;
  if (qd) {
    if (Math.abs(fv.dot(en.dir, qd)) > 0.2) return null;
    const onWall = pwRuns(en.e).some(r => r.i === en.i);
    const pk = (!onWall && pprPick('pelbowf', [en.d])) || pprPick('pwalle', [en.d]);
    if (!pk) return null;
    const m = pk.m,
      P = fitInWallEnd(en),
      toFix = [-qd[0], -qd[1], -qd[2]];
    return pprJob('thrd', pk, P, fitXfK(P, m.meta.c, fitPort(m, 'a').dir, fitPort(m, 'b').dir, en.dir, toFix, pk.k), [
      { id: en.e.id, i: en.i, t: fitStopK(m, 'a', pk.k) }
    ]);
  }
  if (!f.host) return null;
  const w = byId(f.host);
  if (!w || !w.th || !w.a) return null;
  const wi = wallInfo(w),
    P0 = en.p;
  const off = dot(sub({ x: P0[0], y: P0[1] }, w.a), wi.n);
  const run = pwRuns(en.e).find(x => x.i === en.i && x.inWall);
  const Pw = run
    ? [P0[0] + run.host.n.x * (run.ax + run.host.off), P0[1] + run.host.n.y * (run.ax + run.host.off), P0[2]]
    : P0;
  if (Math.abs(off) < w.th / 2 - 5 || Math.abs(off) > w.th / 2 + 40) return null;
  const room = [wi.n.x * Math.sign(off), wi.n.y * Math.sign(off), 0];
  if (Math.abs(fv.dot(en.dir, room)) > 0.2) return null;
  const pk = pprPick('pwalle', [en.d]);
  if (!pk) return null;
  const m = pk.m;
  return pprJob('wall', pk, Pw, fitXfK(Pw, m.meta.c, fitPort(m, 'a').dir, fitPort(m, 'b').dir, en.dir, room, pk.k), [
    { id: en.e.id, i: en.i, t: fitStopK(m, 'a', pk.k) }
  ]);
}
/**
 * The elbows at the turns of a PPR pipe: 90° (pelbow) and 45° (pelbow45), any plane; the pipe is cut at the stops (a cut of the path at the corner).
 * A PPR pipe is not bent: the turn property does not apply, a turn of another angle or without room for the stops stays without a model. Jobs carry turnI.
 */
function pprTurns(e, sleeveFor, site0) {
  const out = [];
  const zs = pipeZ(e),
    n = e.pts.length;
  const Q = e.pts.map((p, i) => [p.x, p.y, zs[i]]);
  const used = new Array(n).fill(0);
  if (site0)
    [0, 1].forEach(k => {
      const j = site0.endJob[k];
      const t = j && j.trims.find(x => x.id === e.id && (x.i === 0) === (k === 0));
      if (t) used[k === 0 ? 0 : n - 2] += Math.max(0, t.t);
    });
  for (let i = 1; i < n - 1; i++) {
    const du = fv.sub(Q[i - 1], Q[i]),
      dv = fv.sub(Q[i + 1], Q[i]);
    const l1 = Math.hypot(...du),
      l2 = Math.hypot(...dv);
    if (l1 < 1 || l2 < 1) continue;
    const u = fvN(du),
      v = fvN(dv),
      c = fv.dot(u, v);
    const kind = Math.abs(c) <= 0.07 ? 'pelbow' : Math.abs(c + Math.SQRT1_2) <= 0.07 ? 'pelbow45' : null;
    if (!kind) continue;
    const pk = pprPick(kind, [e.d, e.d]);
    if (!pk) continue;
    const ia = fitStopK(pk.m, 'a', pk.k),
      ib = fitStopK(pk.m, 'b', pk.k);
    if (used[i - 1] + ia > l1 - 5 || used[i] + ib > l2 - 5) continue;
    used[i - 1] += ia;
    used[i] += ib;
    out.push({
      ...pprJob(
        'elbow',
        pk,
        Q[i],
        fitXfK(Q[i], pk.m.meta.c, fitPort(pk.m, 'a').dir, fitPort(pk.m, 'b').dir, u, v, pk.k),
        []
      ),
      owner: e.id,
      turnI: i,
      cuts: [{ id: e.id, P: Q[i], a: ia, c: ib }]
    });
  }
  return out;
}
/**
 * Legs of the PPR 45° elbow for a pipe Ø d (or null: no record): a, b — from the corner to the ends of the pipes at its two ports (the stops),
 * ea, eb — to the mouths of the sockets (stop + seating depth: what the body of the elbow takes along each axis).
 */
export function pprElbow45Legs(d) {
  const pk = pprPick('pelbow45', [d, d]);
  if (!pk) return null;
  const leg = id => {
    const q = fitPipePort(pk.m, id);
    return [q.stop * pk.k, (q.stop + (q.depth || 0)) * pk.k];
  };
  const [a, ea] = leg('a'),
    [b, eb] = leg('b');
  return { a, b, ea, eb };
}
/**
 * The 45° elbows of the crossovers of a welded (PPR) pipe over other pipes (crossings.js, e45): four elbows at the corners of the hump
 * found in the 3D path pts; the pipe is cut at the stops. A crossover whose corners are not in the path (no room in the segment) gets none.
 */
function pprCrossJobs(e, pts) {
  const out = [];
  const cs = crossOf(e).filter(c => c.e45);
  if (!cs.length) return out;
  const pk = pprPick('pelbow45', [e.d, e.d]);
  if (!pk) return out;
  const ia = fitStopK(pk.m, 'a', pk.k),
    ib = fitStopK(pk.m, 'b', pk.k);
  for (const c of cs) {
    const A = e.pts[c.i],
      B = e.pts[c.i + 1],
      L = dist(A, B) || 1,
      ux = (B.x - A.x) / L,
      uy = (B.y - A.y) / L;
    const idx = [-c.Lh / 2, -c.top / 2, c.top / 2, c.Lh / 2].map(ds =>
      pts.findIndex(q => Math.hypot(q[0] - (c.p.x + ux * ds), q[1] - (c.p.y + uy * ds)) < 0.5)
    );
    if (idx.some(k => k < 1 || k > pts.length - 2)) continue;
    for (const k of idx) {
      const Q = pts[k],
        u = fvN(fv.sub(pts[k - 1], Q)),
        v = fvN(fv.sub(pts[k + 1], Q));
      out.push({
        ...pprJob(
          'elbow',
          pk,
          Q,
          fitXfK(Q, pk.m.meta.c, fitPort(pk.m, 'a').dir, fitPort(pk.m, 'b').dir, u, v, pk.k),
          []
        ),
        owner: e.id,
        cross: true,
        cuts: [{ id: e.id, P: Q, a: ia, c: ib }]
      });
    }
  }
  return out;
}
/** The job of a PPR model at the end i of the pipe whose models are loaded (or null): the pipe does not draw its own thread elbow there. */
export function fitPprEnd(e, i) {
  if (!fitPpr(e)) return null;
  const s = fitSites().get(e.id),
    j = s && s.endJob[i === 0 ? 0 : 1];
  return j && fitReady(j) ? j : null;
}

/* ---------- Corrugated stainless pipe: the threaded brass fittings of the collector set (type mffit) and the union nuts ---------- */
/** The size of the thread of a pipe port of a fixture (inches, as in `GOF_THR_D`): ¾ when the port is named so or its bore is above 16, else ½. */
function gofPortThr(q) {
  return /¾|3\/4/.test(q.n || '') ? '3/4' : q.d && q.d > 16 ? '3/4' : '1/2';
}
/** The thread name of an mffit record port («1/2″», «1 1/4″») without the sign of inches. */
const gofTp = t => String(t || '').replace('″', '');
/** Records of the threaded fittings of the collector set by the kind (meta.as: tee, elbow, coupling, reduce). */
const gofRecs = kind =>
  libModelsOf('plumbing', 'mffit').filter(r => r.meta && (r.meta.as || r.meta.kind) === kind && r.meta.tp);
/** Uniform scale limits of a threaded fitting taken for a thread it has no record for (×0,7 … ×1,45): the same idea as the PPR models. */
const GOF_KMIN = Math.log(0.7),
  GOF_KMAX = Math.log(1.45);
/**
 * The threaded fitting of a kind for the threads of the pipe ends (want — thread names of the ports in order: a tee [run, run, branch], two-port kinds [end1, end2]):
 * { rec, k (uniform scale, 1 when the record has the threads), ids (the record port id for every wanted port) } or null. The record with exactly these threads wins;
 * else the one whose ports scale together to the threads (nearest to 1, bores of the thread G as the measure).
 */
function gofPick(kind, want) {
  let best = null;
  const D = want.map(t => GOF_THR_D[t]);
  if (D.some(x => !x)) return null;
  for (const rec of gofRecs(kind)) {
    const tp = rec.meta.tp;
    const ids = kind === 'tee' ? ['a', 'b', 'c'] : ['a', 'b'];
    if (ids.length !== want.length) continue;
    // orders of the record ports for the wanted ports: a tee — the run ends in either order, the branch is c; a two-port kind — either way round
    const orders =
      kind === 'tee'
        ? [
            ['a', 'b', 'c'],
            ['b', 'a', 'c']
          ]
        : [
            ['a', 'b'],
            ['b', 'a']
          ];
    for (const o of orders) {
      const Dr = o.map(id => GOF_THR_D[gofTp(tp[id])]);
      if (Dr.some(x => !x)) continue;
      const lr = want.map((_, i) => Math.log(D[i] / Dr[i]));
      const lk = lr.reduce((x, y) => x + y, 0) / lr.length;
      const err = Math.max(...lr.map(x => Math.abs(x - lk)));
      if (err > 1e-6 || lk < GOF_KMIN || lk > GOF_KMAX) continue; // all ports must scale together (equal ratio)
      const score = Math.abs(lk);
      if (!best || score < best.score - 1e-9) best = { rec, k: Math.exp(lk), ids: o, score };
    }
  }
  return best && { rec: best.rec, k: best.k, ids: best.ids };
}
/** Cache of the records adapted to the job machinery: key → record. */
const gofMemo = new Map();
/** The point where the axes of two ports of a record meet (the centre of an elbow). */
function gofCross(p1, d1, p2, d2) {
  const w = [p1[0] - p2[0], p1[1] - p2[1], p1[2] - p2[2]];
  const a = fv.dot(d1, d1),
    b = fv.dot(d1, d2),
    c = fv.dot(d2, d2),
    d = fv.dot(d1, w),
    e = fv.dot(d2, w);
  const den = a * c - b * b;
  const t = Math.abs(den) < 1e-9 ? 0 : (b * e - c * d) / den;
  return fvAdd(p1, d1, t);
}
/**
 * The mffit record in the form of the job machinery (like the PPR records): meta.c — the centre (the junction of the axes), meta.pipe[id].stop — where the end of the
 * pipe stands (from the centre along the axis of the port: the mouth of the thread + the union nut − 2 mm of the pipe inside it), divided by the scale k because the
 * machinery scales the stops; the nut is of the thread of the PIPE (nuts: port id → { G, af, ln }), not of the fitting.
 */
function gofRec(pk, nuts) {
  const key =
    pk.rec.id +
    '|' +
    pk.k.toFixed(4) +
    '|' +
    Object.entries(nuts)
      .map(([i, n]) => i + n.ln)
      .join(',');
  if (gofMemo.has(key)) return gofMemo.get(key);
  const r = pk.rec,
    P = id => r.ports.find(q => q.id === id);
  let c;
  if ((r.meta.as || r.meta.kind) === 'tee') {
    const a = P('a').p,
      b = P('b').p;
    c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  } else if ((r.meta.as || r.meta.kind) === 'elbow') c = gofCross(P('a').p, P('a').dir, P('b').p, P('b').dir);
  else {
    const a = P('a').p,
      b = P('b').p;
    c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  }
  const pipe = r.ports
    .filter(q => nuts[q.id])
    .map(q => {
      const mouth = fv.dot(fv.sub(q.p, c), q.dir);
      return { id: q.id, stop: (mouth * pk.k + nuts[q.id].ln - 2) / pk.k, depth: nuts[q.id].ln, mouth };
    });
  const m = { id: r.id, name: r.name, meta: { ...r.meta, c, pipe, mat: 'gof' }, ports: r.ports, brand: r.brand };
  gofMemo.set(key, m);
  return m;
}
/** Specification rows of a job: the fitting (by the name of the record, no brand when it has none) and the union nuts. */
function gofRows(m, thrs) {
  const rows = [{ key: 'gof' + m.id, name: m.name }];
  for (const t of thrs) rows.push(gofNutRow(t));
  return rows;
}
/** The specification row of the union nut for a thread (the DN of the pipe it goes with: the catalogue pairs ½″ with DN 15, ¾″ with 20, 1″ with 25, 1¼″ with 32). */
function gofNutRow(thr) {
  const sign = { '1/2': '½', '3/4': '¾', 1: '1', '1 1/4': '1¼' }[thr] || thr;
  const dn = { '1/2': 15, '3/4': 20, 1: 25, '1 1/4': 32 }[thr];
  return { key: 'gofnut' + thr, name: `Гайка накидная G${sign}″ с прокладкой (гофрированная труба DN${dn})` };
}
/** The job of a threaded fitting for a set of pipe ends: a record adapted by gofRec, the map, the trims. ends — [{ x: end, id: record port id }]. */
function gofJob(kind, pk, P, xf, ends, extra) {
  const nuts = {};
  for (const { x, id } of ends) nuts[id] = gofNut(gofSpec(x.d).thr);
  const m = gofRec(pk, nuts);
  const ids = ends.map(en => en.id);
  return {
    kind,
    m,
    k: pk.k,
    P,
    xf: xf(m),
    sleeves: [],
    nuts,
    cuts: [],
    ...extra,
    trims: ends
      .filter(en => en.x.i >= 0)
      .map(en => ({
        id: en.x.e.id,
        i: en.x.i,
        t: fitStopK(m, en.id, pk.k) - fv.dot(fv.sub(en.x.p, P), en.x.dir)
      })),
    rows: gofRows(
      m,
      ids.map(i => gofSpec(ends.find(en => en.id === i).x.d).thr)
    )
  };
}
/** Draws the union nuts of a job: a hexagon over the end of the pipe at every pipe port, a ring of the gasket at its outer end (small details only near). */
function gofPutNuts(mb, j) {
  const BR = GOFS_BRASS,
    BR2 = '#b08a36';
  const nut = (A, D, nu, rp) => {
    const rc = nu.af / Math.sqrt(3);
    mb.tag(`Гайка накидная G${nu.G.toFixed(1)} (гофра)`);
    mb.tube(A, fvAdd(A, D, nu.ln), rc, BR, 6);
    mb.tube(fvAdd(A, D, nu.ln), fvAdd(A, D, nu.ln + 2), rp + 1.2, BR2, 14);
    mb.lod('n');
    mb.tube(A, fvAdd(A, D, 1.2), rc * 0.94, BR2, 6);
    mb.lod('');
  };
  if (j.nutAt) {
    nut(j.nutAt.P, j.nutAt.D, j.nutAt.nut, j.nutAt.rp);
    return;
  }
  for (const q of fitJobPorts(j)) {
    const nu = j.nuts[q.id];
    if (!nu) continue;
    nut(fvAdd(q.Q, q.D, -(nu.ln - 2)), q.D, nu, gofSpec(j.rp || 20).od / 2);
  }
}
/** A job of two pipe ends at one point: a coupling or a reducer (straight), an elbow 90° (equal threads). Other angles: no fitting (the pipe bends there). */
function gofJoint(a, b, P) {
  const ang = (Math.acos(Math.max(-1, Math.min(1, fv.dot(a.dir, b.dir)))) * 180) / Math.PI;
  const straight = ang > 176,
    e90 = Math.abs(ang - 90) <= 4;
  if (!straight && !e90) return null;
  const sa = gofSpec(a.d),
    sb = gofSpec(b.d);
  if (!sa.fit || !sb.fit) return null;
  let pk;
  if (straight) pk = gofPick(a.d === b.d ? 'coupling' : 'reduce', [sa.thr, sb.thr]);
  else if (a.d === b.d) pk = gofPick('elbow', [sa.thr, sb.thr]);
  if (!pk) return null;
  const ends = [
    { x: a, id: pk.ids[0] },
    { x: b, id: pk.ids[1] }
  ];
  const xf = m => {
    const da = fitPort(m, pk.ids[0]).dir,
      db = fitPort(m, pk.ids[1]).dir;
    return straight
      ? fitXfK(P, m.meta.c, da, fitSideM(da), a.dir, fitSide(a.dir), pk.k)
      : fitXfK(P, m.meta.c, da, db, a.dir, b.dir, pk.k);
  };
  return { ...gofJob(straight ? 'joint' : 'elbow', pk, P, xf, ends, {}), rp: a.d };
}
/** A tee of three pipe ends (run ra, rc, branch br; the ends that are trimmed: trims; cuts of the run pipe: cuts; owner of the job). */
function gofTee(P, ra, rc, br, trims, cuts, owner) {
  const sr = gofSpec(ra.d),
    sb = gofSpec(br.d);
  if (!sr.fit || !sb.fit || ra.d !== rc.d) return null;
  const pk = gofPick('tee', [sr.thr, sr.thr, sb.thr]);
  if (!pk) return null;
  const ends = [
    { x: ra, id: pk.ids[0] },
    { x: rc, id: pk.ids[1] },
    { x: br, id: 'c' }
  ];
  const xf = m => fitXfK(P, m.meta.c, fitPort(m, pk.ids[0]).dir, fitPort(m, 'c').dir, ra.dir, br.dir, pk.k);
  const job = gofJob('tee', pk, P, xf, ends, { owner, rp: ra.d });
  // a tee on the run of a pipe: the run is cut at the stops of its two ports; the trims are of the branch end only
  if (cuts.length) {
    job.cuts = cuts.map(c => ({
      id: c.id,
      P: c.P,
      a: fitStopK(job.m, pk.ids[0], pk.k),
      c: fitStopK(job.m, pk.ids[1], pk.k)
    }));
    job.trims = job.trims.filter(t => t.id === br.e.id);
  }
  return job;
}
/**
 * A pipe end at a port of a fixture: the union nut screwed on the thread of the port (no model of a fitting): the pipe ends at the nut. The thread of the port is taken
 * from its name / bore (¾ or ½); a pipe whose nut has another thread gets the job too (it is drawn) and the checks report the mismatch (`gofThreadIssues`).
 */
function gofPortEnd(en, q) {
  const f = q.fix;
  if (!f || pkind(en.e) !== 'water') return null;
  const K = FIXK[f.kind] || {};
  if (K.fitOwn || K.src) return null;
  const sp = gofSpec(en.e.d),
    nu = gofNut(sp.thr);
  const m = { id: 'gof-nut', name: '', meta: { c: [0, 0, 0], pipe: [], mat: 'gof' }, ports: [], virtual: true };
  return {
    kind: 'nutp',
    m,
    k: 1,
    P: en.p,
    xf: (x, y, z) => [x, y, z],
    sleeves: [],
    cuts: [],
    nuts: {},
    nutAt: { P: en.p, D: en.dir, nut: nu, rp: sp.od / 2 },
    port: gofPortThr(q),
    thr: sp.thr,
    trims: [{ id: en.e.id, i: en.i, t: nu.ln - 2 }],
    rows: [gofNutRow(sp.thr)]
  };
}
/** Remarks of the checks about the ends of a corrugated pipe at fixture ports whose thread is not the thread of the union nut (an adapter is needed). */
function gofThreadIssues(e) {
  const out = [];
  const s = fitSites().get(e.id);
  if (!s) return out;
  for (const j of s.jobs)
    if (j.kind === 'nutp' && j.port !== j.thr && j.trims.some(t => t.id === e.id))
      out.push({
        msg: `Гофрированная труба Ø${e.d}: накидная гайка G${j.thr}″, а резьба порта G${j.port}″ — нужен переходник.`,
        p: e.pts[j.trims[0].i]
      });
  return out;
}
/**
 * The elbows at the turns of a corrugated pipe: 90° elbows of the collector set (threaded, with nuts), by the property «Повороты»: «уголок» — at every 90° turn,
 * «авто» — only where the bend plan puts an elbow (an arc does not fit), «изгиб» — never. The pipe is cut at the stops.
 */
function gofTurns(e, site0) {
  const out = [];
  if (e.turns === 'bend') return out;
  const plan = e.turns === 'auto' ? bendPlan(e) : null;
  if (e.turns === 'auto' && !plan) return out;
  const sp = gofSpec(e.d);
  const pk = gofPick('elbow', [sp.thr, sp.thr]);
  if (!pk) return out;
  const zs = pipeZ(e),
    n = e.pts.length;
  const Q = e.pts.map((p, i) => [p.x, p.y, zs[i]]);
  const used = new Array(n).fill(0);
  if (site0)
    [0, 1].forEach(k => {
      const j = site0.endJob[k];
      const t = j && j.trims.find(x => x.id === e.id && (x.i === 0) === (k === 0));
      if (t) used[k === 0 ? 0 : n - 2] += Math.max(0, t.t);
    });
  for (let i = 1; i < n - 1; i++) {
    const du = fv.sub(Q[i - 1], Q[i]),
      dv = fv.sub(Q[i + 1], Q[i]);
    const l1 = Math.hypot(...du),
      l2 = Math.hypot(...dv);
    if (l1 < 1 || l2 < 1) continue;
    if (plan && !(plan.get(i) && plan.get(i).elbow)) continue;
    const u = fvN(du),
      v = fvN(dv);
    if (Math.abs(fv.dot(u, v)) > 0.07) continue;
    const ends = [
      { x: { e, i: -1, d: e.d, dir: u, p: Q[i] }, id: pk.ids[0] },
      { x: { e, i: -1, d: e.d, dir: v, p: Q[i] }, id: pk.ids[1] }
    ];
    const job = gofJob(
      'elbow',
      pk,
      Q[i],
      m => fitXfK(Q[i], m.meta.c, fitPort(m, pk.ids[0]).dir, fitPort(m, pk.ids[1]).dir, u, v, pk.k),
      ends,
      { owner: e.id, turnI: i, rp: e.d }
    );
    const ia = fitStopK(job.m, pk.ids[0], pk.k),
      ib = fitStopK(job.m, pk.ids[1], pk.k);
    if (used[i - 1] + ia > l1 - 5 || used[i] + ib > l2 - 5) continue;
    used[i - 1] += ia;
    used[i] += ib;
    job.cuts = [{ id: e.id, P: Q[i], a: ia, c: ib }];
    out.push(job);
  }
  return out;
}
