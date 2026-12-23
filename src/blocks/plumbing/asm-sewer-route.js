/**
 * blocks/plumbing/asm-sewer-route
 *
 * The description of the series POLO-KAL NG for the solver of the sketched routes (blocks/assembly/asm-route.js: «Собрать» of the MEP mode): which angles its
 * elbows and tees have, its reducers, the least piece of a pipe, the slopes, the play of a socket, the distance of a pipe from the wall it is fixed to — all by
 * the DN — and what stands in the way on the level. The solver knows nothing of the series but this record; a series of another system gives its own one.
 *
 * The numbers: the angles, the legs and the stops are those of the models of the library; the least slope is sewSlopeMin (1/D, СП 30.13330.2020, 19.1); the
 * least piece is the rule of the auto route (sewer-fit.js sfitLegMin: the socket of the pipe and its plain end that stands in the next socket up to the
 * stop); the distance from a wall — sewClampGap (the clamp of the series). PKR_TOL has no number of the
 * maker (MISSING-sk1.md).
 */
import { S, documentState, visible } from '../../core/document.js';
import { query } from '../../core/query.js';
import { TN, XT } from '../../core/xt.js';
import { asmPortsW } from '../assembly/index.js';
import {
  FRAME_GAP,
  gklWall,
  isFramedType,
  lvCur,
  stayStuds,
  typeOf,
  wallInfo,
  wallsFootprint
} from '../building/index.js';
import { libModelsOf } from '../catalog/index.js';
import { rsBuild, rsIs } from './asm-riser.js';
import { sewSlopeMin } from './asm-sewer-sim.js';
import { sewClampGap } from './clamp-fix.js';
import { FIXK } from './fixtures.js';
import { portsOf } from './pipes.js';
import { rkTeeShift } from './riser-sewer.js';
import { pkPort, pkSockRec, sfitLens } from './sewer-fit.js';
import { sewObstacles } from './sewer-gen.js';

/**
 * The largest slope of a level pipe of a sewer (a fraction): СНиП 2.04.01-85*, 18.3 — «наибольший уклон трубопроводов не должен превышать 0,15 (за исключением ответвлений от
 * приборов длиной до 1,5 м)». The exception is not used: a short branch falls by a vertical piece. СП 30.13330.2020 has no such clause (MISSING-sk1.md).
 */
const PKR_SLOPE_MAX = 0.15;
/**
 * How far a pipe may turn in one socket, degrees. Conditional: Poloplast gives no number in the documents of the knowledge base (MISSING-sk1.md); it is a
 * half of what the auto route allows a fitting to differ from the turn of the line (SF_TOL = 3° in sewer-fit.js: 1,5° in each of its two joints).
 */
const PKR_TOL = 1.5;

/** The records of a fitting kind of the series as [{ m, dn }]. */
const pkrRecs = fit =>
  libModelsOf('plumbing', 'sfit', 'Poloplast').filter(m => m.meta && m.meta.fit === fit && m.ports);
/** The part of the assembly for a record. */
const pkrItem = m => ({ kind: 'lib', prm: { rec: m.id }, name: m.name });
/** Has the series pipes of DN d. */
const pkrHas = d => !!pkSockRec(d) && sfitLens({ sser: 'polokal', d }, []).length > 0;
/** The DNs of the series that have pipes, the smallest first. */
const pkrDns = () => [...new Set(pkrRecs('pipe').map(m => m.meta.dn.b))].filter(pkrHas).sort((a, b) => a - b);

/** The description of the series for the solver (typedef RouteSeries in assembly/asm-route.js). */
export const PK_ROUTE = {
  gravity: true,
  smax: PKR_SLOPE_MAX,
  tol: PKR_TOL,
  smin: d => sewSlopeMin(d),
  /** The least seat-to-seat length of a piece of a pipe of DN d and how much of it is over the pipe itself. */
  lmin: d => pkSockRec(d).meta.ext + pkPort(pkSockRec(d), 'b').stop,
  dl: d => pkSockRec(d).meta.ext - pkPort(pkSockRec(d), 'b').stop,
  gap: d => sewClampGap(d, { ser: 'polokal' }),
  /** The DN of the line of an outlet of the diameter pd: the pipe of this DN, or null when the series has none. */
  dnOf: pd => (pkrHas(pd) ? pd : null),
  dns: pkrDns,
  elbows: d =>
    pkrRecs('elbow')
      .filter(m => m.meta.dn.a === d && m.meta.dn.b === d)
      .sort((a, b) => a.meta.ang - b.meta.ang)
      .map(m => ({ ang: m.meta.ang, item: pkrItem(m) })),
  /** The tees of the line DN d for a branch of DN b, 45° first; level: may stand on a level line with its branch to a side. */
  tees: (d, b) =>
    pkrRecs('tee')
      .filter(m => m.meta.dn.a === d && m.meta.dn.b === b)
      .sort((x, y) => x.meta.ang - y.meta.ang)
      .map(m => ({ ang: m.meta.ang, level: m.meta.ang < 80, item: pkrItem(m) })),
  /** The reducers that bring a pipe of DN d into a socket of DN big, from the socket on ([] — the same DN, null — the series has no way). */
  reducers(big, d) {
    if (big === d) return [];
    const one = (a, b) => {
      const m = pkrRecs('reducer')
        .filter(x => x.meta.dn.a === a && x.meta.dn.b === b)
        .sort((x, y) => x.meta.c[0] - y.meta.c[0])[0];
      return m ? pkrItem(m) : null;
    };
    const m1 = one(big, d);
    if (m1) return [m1];
    for (const k of pkrDns()) {
      if (k <= d || k >= big) continue;
      const p = one(big, k),
        q = one(k, d);
      if (p && q) return [p, q];
    }
    return null;
  },
  /**
   * The outlet w of the fixture e that gets a larger pipe than its own diameter: { dn, side (true — the outlet has this diameter too: its stepped end, port.d2; otherwise a
   * reducer stands right behind it) } or null. A bath DN40 runs full with all the fixtures on, its branch is DN50 (the decision of the owner of 2026-12-23).
   */
  wider: (e, w) => (e && e.kind === 'bath' && +w.d === 40 && pkrHas(50) ? { dn: 50, side: +w.d2 === 50 } : null),
  /** The name of a fixture for the messages. */
  nameOf: e => e.name || (FIXK[e.kind] || {}).n || 'Прибор',
  env: pkrEnv,
  taps: pkrTaps,
  tapSet: pkrTapSet
};

/** The plan polygon as [[x, y], …]. */
const pkrPoly = pts => pts.map(p => (p.x != null ? [p.x, p.y] : [p[0], p[1]]));
/**
 * What the solver goes round on the open level: { walls: [{ id, n (the name), a, u, nn (the unit vectors along and across), L, y0, y1 (the faces across), z0, z1, framed, cav
 * ([lo, hi] the cavity), studs ([x]), stay ([[x0, x1, z0, z1]] — the studs that do not give way to a pipe), keep (the gap to a stud) }], prisms: [{ id, n, poly, z0, z1, soft }], caps: [{ id, n, a, b, r }], slab (the top of the slab under the floor and its underside) }.
 * skip — the ids of the elements that are not in the way (the assembly being built again).
 */
export function pkrEnv(skip = new Set()) {
  const env = { walls: [], prisms: [], caps: [], slab: null };
  const nameOf = e => {
    if (e.type === 'fix' && FIXK[e.kind]) return FIXK[e.kind].n;
    const X = XT[e.type];
    try {
      return (X && X.name && X.name(e)) || e.name || (e.type === 'inst' ? 'Мебель' : TN[e.type]) || e.type;
    } catch (err) {
      return e.type;
    }
  };
  for (const w of query('wall')) {
    if (!visible(w) || !w.a || !w.b) continue;
    const I = wallInfo(w);
    if (!I || I.arc) continue;
    const framed = isFramedType(typeOf(w));
    const rec = {
      id: w.id,
      n: 'Стена',
      a: [w.a.x, w.a.y],
      u: [I.u.x, I.u.y],
      nn: [I.n.x, I.n.y],
      L: I.L,
      y0: -w.th / 2,
      y1: w.th / 2,
      z0: +w.z || 0,
      z1: (+w.z || 0) + (+w.h || 0),
      framed,
      ops: (I.ops || []).map(o => [o.s0, o.s1, +o.o.sill || 0, (+o.o.sill || 0) + (+o.o.h || 0)])
    };
    if (framed)
      try {
        const G = gklWall(w);
        rec.studs = (G.studs || []).filter(s => s.kind !== 'short').map(s => s.x);
        // those that never give way to a pipe: [x0, x1, z0, z1] (the heights of the level)
        rec.stay = stayStuds(w).map(s => [s.x0, s.x1, rec.z0 + s.z0, rec.z0 + s.z1]);
        rec.keep = FRAME_GAP.keep;
        const fr = (G.sec || []).filter(l => l.frame);
        if (fr.length) rec.cav = [Math.min(...fr.map(l => l.y0)), Math.max(...fr.map(l => l.y1))];
      } catch (err) {
        rec.studs = [];
      }
    env.walls.push(rec);
  }
  // the types that say what they really take of the room (routeBodies) and the routes (frameBodies)
  const told = new Set();
  for (const e of S.ents) {
    if (skip.has(e.id) || !visible(e)) continue;
    const X = XT[e.type];
    if (!X) continue;
    for (const k of ['routeBodies', 'frameBodies']) {
      let bs = null;
      try {
        bs = X[k] ? X[k](e) : null;
      } catch (err) {
        bs = null;
      }
      if (!bs || (!bs.length && k === 'frameBodies')) continue;
      told.add(e.id);
      for (const b of bs)
        if (b.poly)
          env.prisms.push({ id: e.id, n: b.n || nameOf(e), poly: b.poly, z0: b.z0, z1: b.z1, soft: !!b.soft });
        else if (b.a) env.caps.push({ id: e.id, n: b.label || nameOf(e), a: b.a, b: b.b, r: b.r });
    }
  }
  // the others: the hull and the height; one without a size of its own is only avoided
  for (const o of sewObstacles()) {
    const e = o.e;
    if (o.cls === 'wall' || skip.has(e.id) || told.has(e.id)) continue;
    const h = (e.cfg && (+e.cfg.h || +e.cfg.H)) || +e.h || 0;
    let z0 = +e.z || 0,
      z1 = z0 + (h > 0 ? h : o.cls === 'soft' || e.type === 'fix' ? PKR_OBST_H : 5000);
    // what hangs on a wall at its own height (a collector node): by the heights of its connections
    if (e.type === 'fix' && e.cfg && +e.cfg.z > 0) {
      const zs = [+e.cfg.z, ...portsOf(e).map(q => +q.z || 0)];
      z0 = Math.min(...zs) - 60;
      z1 = Math.max(...zs) + 60;
    }
    env.prisms.push({
      id: e.id,
      n: nameOf(e),
      poly: pkrBehind(o),
      z0,
      z1,
      soft: o.cls === 'soft' || (e.type === 'fix' && !(h > 0) && !(+e.cfg.z > 0))
    });
  }
  for (const e of query('beam')) {
    if (!visible(e)) continue;
    env.prisms.push({ id: e.id, n: nameOf(e), poly: pkrPoly(XT.beam.poly(e)), z0: e.zt - e.h, z1: e.zt, soft: false });
  }
  env.hull = pkrHull(env.walls);
  const lv = lvCur();
  env.slab = { z1: lv.top == null ? -80 : +lv.top, z0: (lv.top == null ? -80 : +lv.top) - (+lv.slab || 200) };
  return env;
}
const HULL = { key: '', poly: null };
/** The outline of the building on the open level by the outer faces of its walls ([[x, y], …] or null: the walls do not close); kept while the walls stay. */
function pkrHull(walls) {
  const key = JSON.stringify([lvCur().id, walls.map(w => [w.a, w.u, w.L, w.y0])]);
  if (HULL.key !== key) {
    const f = wallsFootprint();
    Object.assign(HULL, { key, poly: f ? pkrPoly(f) : null });
  }
  return HULL.poly;
}
/** The height of what has no size of its own in the properties, mm: the rule of the check «труба под прибором» (sewer-gen.js pipeFloorHits). */
const PKR_OBST_H = 400;
/** The polygon of an obstacle without the free gap behind it (a washer stands off the wall: sewObstacles gives back = { p, f, gap }). */
function pkrBehind(o) {
  const poly = pkrPoly(o.poly);
  if (!o.back) return poly;
  const { p, f, gap } = o.back,
    k = q => (q[0] - p.x) * f.x + (q[1] - p.y) * f.y - gap;
  const out = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length],
      ka = k(a),
      kb = k(b);
    if (ka >= 0) out.push(a);
    if (ka >= 0 !== kb >= 0) out.push([0, 1].map(j => a[j] + ((b[j] - a[j]) * ka) / (ka - kb)));
  });
  return out.length > 2 ? out : poly;
}
const TAPS = { ver: -1, m: new Map() };
/** The step of the search of the free places on a riser, mm (as the auto route looks for them: sewer-gen.js). */
const PKR_TAP_STEP = 10;
/** How far from the places where a tee does not fit its place is checked by laying the riser out, mm: over a piece of a pipe DN110 (sewer-fit.js sfitLegMin) the parts are not pushed. */
const PKR_TAP_NEAR = 140;
/** The sides a tee of a riser may look to (riser-sewer.js RK_DIR) with their prices: from the wall first. */
const PKR_SIDES = { front: 0, left: 8, right: 8, back: 24, frontleft: 30, frontright: 30, backleft: 34, backright: 34 };
/** The settings of the tee of a riser for a branch DN d: the least DN of the tee that takes it (through a reducer where it is not the same). */
const pkrTapDn = d => [50, 110].find(x => x >= d && (x === d || PK_ROUTE.reducers(x, d)));
/** The branches of the riser e that nothing is docked with (but the assembly skip — the one made again): the ids of its tees. */
function pkrFreeTees(e, skip) {
  const used = new Set();
  for (const a of query('asm', x => x.id !== skip))
    for (const x of a.ext || []) if (x.to && x.to.ent === e.id) used.add(x.to.port);
  return (e.cfg.tees || [])
    .filter(t => t.id != null && !used.has(`T${t.id}e:b`) && !used.has(`T${t.id}:b`))
    .map(t => t.id);
}
/**
 * The heights [[lo, hi], …] of the seat of one more tee DN dn on the riser e with the tees `old`, mm: where it fits and every part of the riser stands
 * as it is meant to (beside another fitting the parts are pushed home, asm-riser.js rsBuild), and the places of its branch by the sides at the height 0: { ts, sides }.
 * by — a tee of the riser set by hand: its own angle (by.a) is the only side, its angle 87,5° and its height (by.hz) stay.
 */
function pkrTapFit(e, old, dn, zTop, by = null) {
  // a copy of the riser without its clamps: what its branches stand at with one more tee
  const seats = tees => {
    const c = JSON.parse(JSON.stringify(e));
    Object.assign(c.cfg, { tees: tees.map(t => ({ ...t })), clamps: 0 });
    return rsBuild(c).ok ? asmPortsW(c).filter(x => /^T/.test(x.part) && x.port.conn === 'sock' && x.id === 'b') : null;
  };
  const tee = (z, dir) => ({
    z,
    dn,
    ang: by && by.ang == 90 ? 90 : 45,
    dir,
    ...(by && by.a != null ? { a: by.a } : {}),
    id: 9999
  });
  const mine = ps => ps && ps.find(x => /^T9999e?$/.test(x.part) && x.free);
  const S0 = seats(old),
    ts = [],
    sides = [];
  if (!S0) return { ts, sides };
  const lo = (lvCur().top || 0) + dn / 2 + 10,
    hi = Math.min(+e.cfg.top || 2700, zTop == null ? 1e9 : zTop + 200) - 200;
  const zs = [],
    shut = [];
  if (by && by.hz) ts.push([+by.z, +by.z]);
  else
    for (let z = Math.ceil(lo); z <= hi; z += PKR_TAP_STEP)
      (rkTeeShift(e, [...old, tee(z, 'front')]) > 0 ? shut : zs).push(z);
  for (const z of zs) {
    // right beside another fitting the parts of the riser are pushed home: the tee and the others have to stay where they are meant to be
    if (shut.some(q => Math.abs(q - z) <= PKR_TAP_NEAR)) {
      const A = seats([...old, tee(z, 'front')]),
        q = mine(A);
      if (
        !q ||
        Math.abs(q.p[2] - z) > 0.3 ||
        !S0.every(o => A.some(x => x.part === o.part && Math.abs(x.p[2] - o.p[2]) < 0.3))
      )
        continue;
    }
    const l = ts[ts.length - 1];
    if (l && z - l[1] <= PKR_TAP_STEP + 0.01) l[1] = z;
    else ts.push([z, z]);
  }
  // where a branch stands on every side does not depend on the other tees: kept with the places
  const key = ['side', e.id, dn, by ? [by.a, by.ang] : ''].join('|');
  if (!TAPS.m.has(key)) {
    const list = [];
    for (const dir of by && by.a != null ? [by.dir] : Object.keys(PKR_SIDES)) {
      const q = mine(seats([tee(1400, dir)]));
      if (q) list.push({ dir, p: [q.p[0], q.p[1], 0], d: q.d.slice(), off: q.p[2] - 1400 });
    }
    TAPS.m.set(key, list);
  }
  sides.push(...TAPS.m.get(key));
  return { ts, sides };
}
/**
 * The tees the axis of the riser ent offers to a line of DN d: [{ id, p (the seat of the branch at the height 0), d, dn, u, t, ts: [[lo, hi]] (the heights of
 * the seat), t0, ent, n, c, tap: { dir, dn, off (the seat over the height of the tee in cfg.tees), move } }] for every side of the riser. A free branch of the riser (nothing
 * is docked with it) may be moved to the height needed (move — the id of its tee), otherwise a tee is added. z0 — the height drawn; taken — the
 * taps chosen for the other lines of the sketch before ([{ ent, tap, z }]), skip — the assembly being made again (its branches count as free), zTop — higher
 * places are not needed (the highest outlet of the sketch).
 */
function pkrTaps(ent, d, z0, taken = [], skip = null, zTop = null) {
  const e = S.ents.find(x => x.id === ent);
  const dn = pkrTapDn(d);
  if (!rsIs(e) || !dn) return [];
  if (TAPS.ver !== documentState.docVer) Object.assign(TAPS, { ver: documentState.docVer, m: new Map() });
  const mine = taken.filter(x => x.ent === ent);
  const key = JSON.stringify([ent, dn, mine, skip, zTop]);
  if (!TAPS.m.has(key)) {
    const gone = new Set(mine.map(x => x.tap.move).filter(x => x != null));
    const more = mine.map((x, i) => ({ z: x.z - x.tap.off, dn: x.tap.dn, ang: 45, dir: x.tap.dir, id: 9000 + i }));
    const own = (e.cfg.tees || []).filter(t => !gone.has(t.id));
    const out = [];
    // a tee turned or set at its height by hand is taken as it stands, and first by the lines of the assembly that is on it
    const hand = own.filter(t => t.a != null || t.hz),
      its = new Set(pkrFreeTees(e, null)),
      free = pkrFreeTees(e, skip),
      held = hand.some(t => free.includes(t.id) && !its.has(t.id));
    for (const move of [...free.filter(id => !gone.has(id)), null]) {
      const by = move == null ? null : hand.find(t => t.id === move);
      if (by && by.dn !== dn) continue;
      const F = pkrTapFit(e, [...own.filter(t => t.id !== move), ...more], dn, zTop, by);
      if (!F.ts.length) continue;
      const far = by ? (its.has(move) ? 25 : 0) : held ? 150 : 0;
      for (const s of F.sides)
        out.push({
          id: (by && by.a != null ? 'a' + by.a : s.dir) + (move == null ? '' : ':' + move),
          p: s.p,
          d: s.d,
          dn,
          u: [0, 0, 1],
          ts: F.ts.map(t => [t[0] + s.off, t[1] + s.off]),
          ent,
          n: e.name || 'Стояк',
          c: (by && by.a != null ? 0 : PKR_SIDES[s.dir]) + (move == null ? 25 : 0) + far,
          tap: {
            dir: s.dir,
            dn,
            off: s.off,
            ...(move == null ? {} : { move }),
            ...(by && by.a != null ? { a: by.a } : {})
          }
        });
    }
    TAPS.m.set(key, out);
  }
  return TAPS.m.get(key).map(t => ({ ...t, t: t.ts[0], t0: z0 }));
}
/** Sets the tee of pkrTaps on the riser ent (cfg.tees) with its seat at the height z and lays the riser out again; returns the port «part:port» of its branch or null. */
function pkrTapSet(ent, tap, z) {
  const e = S.ents.find(x => x.id === ent);
  if (!rsIs(e)) return null;
  if (!e.cfg.tees) e.cfg.tees = [];
  let T = tap.move != null ? e.cfg.tees.find(t => t.id === tap.move) : null;
  if (!T) e.cfg.tees.push((T = {}));
  const hand = T.a != null || T.hz;
  Object.assign(T, {
    z: Math.round((z - tap.off) * 1000) / 1000,
    dn: tap.dn,
    ang: hand && T.ang == 90 ? 90 : 45,
    dir: tap.dir
  });
  rsBuild(e);
  const q = asmPortsW(e).find(
    x => (x.part === 'T' + T.id || x.part === 'T' + T.id + 'e') && x.free && x.port.conn === 'sock'
  );
  return q ? q.part + ':' + q.id : null;
}
