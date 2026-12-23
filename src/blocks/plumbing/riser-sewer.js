/**
 * blocks/plumbing/riser-sewer
 *
 * The sewer riser Ø110 (fixture kind riserK) of the series Poloplast POLO-KAL NG: the riser is assembled of the real parts of the library — the pipes PKEM with sockets cut to the height
 * between the fittings (the sockets look up, against the flow), the tees PKEA 87,5° / 45° (the 45° tee with the elbow PKB that turns the branch to the horizontal), the cross ×180° or the corner
 * cross for two branches at one height, the inspection tee PKRE, the clamps POLO-CLIP by the vertical step of the manual (p. 47), the plates RBT and the connecting clamps ASV.
 * The layout (the places, the stops, the cuts, the clamps, the ports of the branches) does not depend on the load of the model files; where the library has no record the part is parametric.
 * The series «pp» (the default and the old projects) is not touched: the riser is built by risers.js as before. The riser is local: x along the wall, y from the wall, z up from the floor.
 */
import { lvCur } from '../building/index.js';
import { libModel, libModelPut, libModelReady } from '../catalog/index.js';
import { DIRECT_MAX, clampCfg, clampMode, clampRodRows, clampTop, clampsOn, rodLen, sewClampGap } from './clamp-fix.js';
import { fitXf } from './pipe-fit.js';
import { clampStep, sockClampTs } from './pipe-network.js';
import { V3d, V3m, V3n, V3s } from './pipes.js';
import {
  pkCross,
  pkElbowRec,
  pkFind,
  pkJob,
  pkPort,
  pkRow,
  pkSockRec,
  pkTrim,
  sfitAsvRec,
  sfitClipRec,
  sfitCols,
  sfitCutName,
  sfitDrawAsv,
  sfitDrawClamps,
  sfitDrawSockets,
  sfitFixRows,
  sfitLens,
  sfitPipeName,
  sfitRunPieces
} from './sewer-fit.js';

/** DN of the riser. */
const RK_D = 110;
/** Directions of the branches in the plan of the riser (local: x along the wall, y from the wall). */
const RK_DIR = {
  right: [1, 0],
  left: [-1, 0],
  front: [0, 1],
  back: [0, -1],
  frontleft: [-Math.SQRT1_2, Math.SQRT1_2],
  frontright: [Math.SQRT1_2, Math.SQRT1_2],
  backleft: [-Math.SQRT1_2, -Math.SQRT1_2],
  backright: [Math.SQRT1_2, -Math.SQRT1_2]
};
/**
 * The direction [x, y] of the branch t of a riser in its axes: by its own angle t.a (degrees round the axis of the riser seen from above, 0 — from the wall,
 * counterclockwise: «влево» is 90) when it was turned by hand, else by its side t.dir (one of the eight of RK_DIR).
 */
export function rkDirXY(t) {
  if (t.a == null || !isFinite(+t.a)) return RK_DIR[t.dir] || RK_DIR.front;
  const r = (+t.a * Math.PI) / 180;
  return [-Math.sin(r), Math.cos(r)];
}
/** The angle of a branch in the degrees of rkDirXY, −180 < a ≤ 180: its own one, or that of its side. */
export function rkAngOf(t) {
  const d = rkDirXY(t);
  const a = Math.round(((Math.atan2(-d[0], d[1]) * 180) / Math.PI) * 100) / 100;
  return a <= -180 ? a + 360 : a + 0;
}
/** The side of RK_DIR nearest to the angle a (degrees of rkDirXY). */
export function rkSideOf(a) {
  const d = rkDirXY({ a });
  return Object.keys(RK_DIR).reduce((m, k) =>
    RK_DIR[k][0] * d[0] + RK_DIR[k][1] * d[1] > RK_DIR[m][0] * d[0] + RK_DIR[m][1] * d[1] + 1e-9 ? k : m
  );
}
/** Two branches stand in one fitting (a cross) when their heights differ by no more than this, mm. */
const RK_PAIR = 10;
/** The unit vector to the wall (the nut of the clamps looks at the wall: the wall is at y = 0 of the riser). */
const RK_WALL = [0, -1, 0];
/** A number with a decimal comma for the names: 87.5 → «87,5». */
const rkNum = a => String(a).replace('.', ',');

/** The branches of the sewer riser e (cfg.tees: height of the axis of the pipe, DN of the branch, angle 45 / 90, direction); the default one is made on the first call. */
export function rkTees(e) {
  const c = e.cfg;
  if (!c.tees) c.tees = [{ z: 300, dn: 110, ang: 45, dir: 'front' }];
  return c.tees;
}
/** Is the riser e of the series POLO-KAL NG: cfg.sser = 'polokal' (the default and the old projects are 'pp'). */
export const rkSer = e => (e && e.cfg && e.cfg.sser === 'polokal' ? 'polokal' : 'pp');

/** A point of a pipe in the plan. */
const P2 = (x, y) => ({ x, y });
/**
 * The riser as a pipe of the sewer for the functions of sewer-fit.js (the sockets, the clamps, the ASV, the names of the rows): a vertical pipe DN110 of its series and fixing options.
 * It is not in the document: the layout of its runs is rkLayout(e).
 */
function rkPipe(e) {
  const c = e.cfg || {};
  return {
    id: 'rk' + e.id,
    type: 'pipe',
    sys: 'k',
    mat: 'ПП малошумный',
    d: RK_D,
    pts: [P2(0, c.y || 0), P2(0, c.y || 0)],
    sser: 'polokal',
    ...(c.sclip ? { sclip: c.sclip } : {}),
    ...(c.sfix ? { sfix: c.sfix } : {}),
    ...(c.sasv ? { sasv: c.sasv } : {}),
    ...(c.sat ? { sat: c.sat } : {}),
    ...(c.sclon ? { sclon: c.sclon } : {})
  };
}
/** The world point of the model point of a port at its stop (where the pipe stands in a socket / the spigot of the neighbour): the tip moved inward by the stop. */
const rkStopPt = (xf, p) => xf(...[0, 1, 2].map(k => p.p[k] - p.dir[k] * p.stop));
/** The world direction of a port of a placed model. */
const rkDirOf = (xf, p) => V3n(V3s(xf(...[0, 1, 2].map(k => p.p[k] + p.dir[k])), xf(...p.p)));
/** Distance of the point q from the axis of the riser A along the direction d of a branch, mm. */
const rkOut = (A, q, d) => (q[0] - A[0]) * d[0] + (q[1] - A[1]) * d[1];

/**
 * The tee (87,5° or 45° with the elbow) of the branch T = { ang, dn, dir, z } with the center at the height zc. The 87,5° tee: the pipe of the branch ends at the bottom of the socket b
 * (the port of the riser); the 45° tee: the elbow PKB 45° stands on the socket b and turns the branch to the horizontal, the pipe ends at the bottom of the socket of the elbow.
 * Returns the fit { kind, zc, zU, zD (the places where the pipe above ends / the pipe below starts), nU, nD (what the pipes need there), parts: [{ m, xf }], rows, ports: [{ i, out, z, stop }] };
 * without a record of the library (or of the elbow) the fit is parametric: parts is empty, the port is at 90 mm, the pipes are not tied to it.
 */
function rkTee(e, T, zc) {
  const y = e.cfg.y,
    d = rkDirXY(T),
    dir = [d[0], d[1], 0],
    A = [0, y, zc];
  const ang = T.ang == 45 ? 45 : 87.5;
  const m = pkFind('tee', mt => mt.ang === ang && mt.dn.a === RK_D && mt.dn.t === RK_D && mt.dn.b === T.dn);
  const el = ang === 45 ? pkElbowRec(T.dn, 45) : null;
  const nm = `Тройник POLO-KAL NG DN${RK_D}×${T.dn} ${rkNum(ang)}°`;
  if (!m || (ang === 45 && !el))
    return {
      kind: 'tee',
      zc,
      zU: zc + 110,
      zD: zc - 110,
      nU: null,
      nD: null,
      parts: [],
      par: { ang, T, dir },
      rows: [
        { key: 'rkt' + ang + T.dn, name: nm },
        ...(ang === 45 ? [{ key: 'rke45' + T.dn, name: `Отвод POLO-KAL NG DN${T.dn} 45°` }] : [])
      ],
      ports: [{ i: T.i, out: 90, z: zc, stop: 0, free: true }]
    };
  const pt = pkPort(m, 't'),
    pa = pkPort(m, 'a'),
    pb = pkPort(m, 'b');
  const job = pkJob(m, 't', A, pt.dir, pb.dir, [0, 0, 1], dir);
  const parts = [{ m, xf: job.xf }];
  const rows = [{ key: 'rkf' + m.art, name: pkRow(m) }];
  let end = rkStopPt(job.xf, pb),
    stop = pb.stop;
  if (el) {
    // the elbow: its spigot a stands in the socket b of the tee (the tip at the bottom of the socket), the socket b of the elbow looks along the branch
    const ea = pkPort(el, 'a'),
      eb = pkPort(el, 'b');
    const ec = (el.meta.cBy && el.meta.cBy.a) || el.meta.c;
    const bd = rkDirOf(job.xf, pb);
    const dist = V3d(V3s(ea.p, ec), ea.dir);
    const V = V3m(end, bd, dist);
    const ej = pkJob(el, 'a', V, ea.dir, eb.dir, [-bd[0], -bd[1], -bd[2]], dir);
    parts.push({ m: el, xf: ej.xf });
    rows.push({ key: 'rkf' + el.art, name: pkRow(el) });
    end = rkStopPt(ej.xf, eb);
    stop = eb.stop;
  }
  return {
    kind: 'tee',
    zc,
    zU: zc + pkTrim(m, 't'),
    zD: zc - pkTrim(m, 'a'),
    nU: { need: 'spig', stop: pt.stop },
    nD: { need: 'sock', stop: pa.stop },
    parts,
    rows,
    ports: [{ i: T.i, out: rkOut(A, end, d), z: end[2], stop }]
  };
}

/**
 * The cross of two branches T1, T2 (87,5°, at one height) with the center at zc: the cross ×180° for two opposite branches DN110, the corner cross for two branches at 90° to each other (by
 * the DN and the hand of the library); null where the library has no such record.
 */
function rkCrossFit(e, T1, T2, zc) {
  const y = e.cfg.y,
    A = [0, y, zc];
  const d1 = rkDirXY(T1),
    d2 = rkDirXY(T2);
  const dot = d1[0] * d2[0] + d1[1] * d2[1];
  let m = null,
    xf = null,
    ids = null;
  if (dot < -0.99999) {
    if (T1.dn !== RK_D || T2.dn !== RK_D) return null;
    m = pkFind(
      'cross',
      mt => mt.span === 180 && mt.dn.t === RK_D && mt.dn.a === RK_D && mt.dn.x === RK_D && mt.dn.y === RK_D
    );
    if (!m) return null;
    xf = pkJob(m, 't', A, pkPort(m, 't').dir, pkPort(m, 'x').dir, [0, 0, 1], [d1[0], d1[1], 0]).xf;
    ids = ['x', 'y'];
  } else if (Math.abs(dot) < 0.005) {
    // the wider branch first (the record has x ≥ y)
    const sw = T2.dn > T1.dn;
    const [X, Y] = sw ? [T2, T1] : [T1, T2];
    const dx = rkDirXY(X),
      dy = rkDirXY(Y);
    const c = pkCross(
      { dir: [0, 0, 1], d: RK_D },
      { dir: [0, 0, -1], d: RK_D },
      { dir: [dx[0], dx[1], 0], d: X.dn },
      { dir: [dy[0], dy[1], 0], d: Y.dn },
      A
    );
    if (!c) return null;
    m = c.m;
    xf = c.xf;
    // the ports of the record by the branches: x → X (y when swapped)
    const px = c.swap ? 'y' : 'x',
      py = c.swap ? 'x' : 'y';
    ids = sw ? [py, px] : [px, py];
  } else return null;
  const pt = pkPort(m, 't'),
    pa = pkPort(m, 'a');
  const ports = [T1, T2].map((T, k) => {
    const pp = pkPort(m, ids[k]),
      d = k ? d2 : d1;
    const end = rkStopPt(xf, pp);
    return { i: T.i, out: rkOut(A, end, d), z: end[2], stop: pp.stop };
  });
  return {
    kind: 'cross',
    zc,
    zU: zc + pkTrim(m, 't'),
    zD: zc - pkTrim(m, 'a'),
    nU: { need: 'spig', stop: pt.stop },
    nD: { need: 'sock', stop: pa.stop },
    parts: [{ m, xf }],
    rows: [{ key: 'rkf' + m.art, name: pkRow(m) }],
    ports
  };
}

/** The inspection tee PKRE of the riser with the middle of its body at zm (the cleanout looks from the wall), or the parametric one without a record. */
function rkRevFit(e, zm) {
  const y = e.cfg.y;
  const m = pkFind('rev', mt => mt.dn.a === RK_D && mt.dn.b === RK_D);
  if (!m)
    return {
      kind: 'rev',
      zc: zm,
      zU: zm + 80,
      zD: zm - 80,
      nU: null,
      nD: null,
      parts: [],
      par: { y },
      rows: [{ key: 'rkrev', name: 'Ревизия POLO-KAL NG DN110' }],
      ports: []
    };
  const pa = pkPort(m, 'a'),
    pb = pkPort(m, 'b');
  const zo = zm - pb.p[2] / 2;
  // the cleanout looks from the wall, or where the riser was turned to (cfg.revA, degrees of rkDirXY)
  const d = rkDirXY({ a: +e.cfg.revA || 0 });
  const xf = fitXf([0, y, zo], [0, 0, 0], [0, 0, 1], [1, 0, 0], [0, 0, 1], [d[0], d[1], 0]);
  return {
    kind: 'rev',
    zc: zm,
    zU: zo + pb.p[2] - pb.stop,
    zD: zo + pa.stop,
    nU: { need: 'spig', stop: pb.stop },
    nD: { need: 'sock', stop: pa.stop },
    parts: [{ m, xf }],
    rows: [{ key: 'rkf' + m.art, name: pkRow(m) }],
    ports: []
  };
}

/**
 * The fittings of the riser from the top to the bottom: the tees (each branch of cfg.tees is a tee; two 87,5° branches at one height are a cross where the library has it), the inspection
 * tee at cfg.rev. The heights of the branches are the axes of the pipes that come to the ports; a fitting that does not fit under the one above is moved down (shift, mm, the message of the check).
 * Returns [{ kind, zc, zU, zD, nU, nD, parts, rows, ports, shift? }].
 */
function rkFits(e, tees) {
  const T = tees.map((t, i) => ({ ...t, i, ang: t.ang == 45 ? 45 : 90, z: +t.z || 0 })).sort((a, b) => b.z - a.z);
  const list = [];
  const used = new Set();
  for (const a of T) {
    if (used.has(a)) continue;
    used.add(a);
    // the nominal center: the port of the branch lies at the height of its pipe
    const mk0 = zc => rkTee(e, a, zc);
    let make = mk0;
    let zc0 = a.z - mk0(0).ports[0].z;
    const b = a.ang === 90 ? T.find(x => !used.has(x) && x.ang === 90 && Math.abs(x.z - a.z) <= RK_PAIR) : null;
    if (b && rkCrossFit(e, a, b, 0)) {
      used.add(b);
      make = zc => rkCrossFit(e, a, b, zc);
      zc0 = a.z - make(0).ports[0].z;
    }
    list.push({ make, zc0 });
  }
  list.sort((p, q) => q.zc0 - p.zc0);
  const out = [];
  let prev = Infinity;
  // two fittings one under the other: either a piece of a pipe between them at least as long as its socket, or the spigot of the upper one set
  // straight into the socket of the lower one (the tip of the spigot at the bottom of the socket: the lower one stands by the stop of the spigot
  // lower than the place where a pipe would start) — the riser assembly of asm-riser.js is made of the parts at these places, its ports meet
  const gap = rkRunMin();
  let prevStop = 0;
  for (const it of list) {
    let f = it.make(it.zc0);
    const room = prev - f.zU;
    if (room < gap) {
      const direct = room <= prevStop;
      const sh = direct ? prevStop - room : gap - room;
      f = it.make(it.zc0 - sh);
      // set straight into the one above without overlapping it the fitting keeps its place for the checks (the old riser stood so)
      if (!direct || room < -0.01) f.shift = Math.round(sh);
    }
    prev = f.zD;
    prevStop = f.nD ? +f.nD.stop || 0 : 0;
    out.push(f);
  }
  // the inspection tee gives way to the branches (their heights are the heights of the pipes): it stands at cfg.rev, or in the nearest free place of the riser
  const rv = +(e.cfg || {}).rev;
  if (rv > 0) {
    const f0 = rkRevFit(e, rv);
    const clash = (u, d) => out.some(f => u > f.zD - gap && d < f.zU + gap);
    let zm = rv;
    if (clash(f0.zU, f0.zD)) {
      const hu = f0.zU - rv,
        hd = rv - f0.zD;
      const cand = out
        .flatMap(f => [f.zU + gap + hd, f.zD - gap - hu])
        .filter(z => !clash(z + hu, z - hd))
        .sort((p, q) => Math.abs(p - rv) - Math.abs(q - rv));
      zm = cand.length ? cand[0] : rv;
    }
    const f = rkRevFit(e, zm);
    if (zm !== rv) f.shift = Math.round(Math.abs(rv - zm));
    out.push(f);
    out.sort((p, q) => q.zc - p.zc);
  }
  return out;
}

/** The shortest piece of a pipe PKEM DN110 between two fittings of the riser, mm: the length of its socket and the least plain part (sewer-fit.js). */
function rkRunMin() {
  const m = pkSockRec(RK_D);
  return m && m.meta ? (+m.meta.ext || 0) + 5 : 0;
}
/**
 * By how much the fittings of the branches `tees` of the riser e of POLO-KAL NG do not fit under one another, mm (the largest shift of rkFits; 0 — every
 * branch stands at its height, and for the series pp, whose riser has no layout). The auto route asks it before it adds a branch (sewer-gen.js).
 */
export function rkTeeShift(e, tees) {
  if (rkSer(e) !== 'polokal') return 0;
  return Math.max(0, ...rkFits(e, tees).map(f => (f.kind === 'rev' ? 0 : f.shift || 0)));
}
/**
 * The ports of the sewer branches of the riser of POLO-KAL NG, in the order of cfg.tees: { s, d, x, y, z, n, rk } — the point is the tip of the pipe in the socket of the part
 * (the pipe of the branch ends there), rk = { mm, need, stop } is what the pipe needs at its end (sewer-fit.js: the spigot, the stop of the socket; no cut).
 */
export function rkPorts(e, tees) {
  const fits = rkFits(e, tees);
  const out = new Array(tees.length);
  for (const f of fits)
    for (const p of f.ports) {
      const t = tees[p.i],
        d = rkDirXY(t);
      out[p.i] = {
        s: 'k',
        d: t.dn,
        x: d[0] * p.out,
        y: e.cfg.y + d[1] * p.out,
        z: p.z,
        n: `тройник ${rkNum(t.ang == 45 ? 45 : 87.5)}° Ø110×${t.dn} на +${Math.round(p.z)}`,
        ...(p.free ? {} : { rk: { mm: 0, need: 'spig', stop: p.stop } })
      };
    }
  return out;
}

/**
 * The base and the top of the riser in the local frame: the base under the slab (cfg.zb when it is set — the riser assembly of asm-riser.js keeps its own
 * ends, it may stand on a level that is not open), the top at cfg.top (the height of the level by default), mm.
 */
function rkSpan(e) {
  const c = e.cfg;
  return { zb: c.zb != null ? +c.zb : -(lvCur().slab || 200) + lvCur().top, zt: c.top || lvCur().h || 3000 };
}

/**
 * The layout of the riser of POLO-KAL NG: { vp (the pipe of the riser), fits, runs, M ({ runs } as pipeModules gives them), clamps (points), shifts (moved fittings), over (messages) }.
 * The runs are the straight pipes between the fittings from the top down (u3 down, the sockets up): { a3, b3, u3, L, pieces, nd0, nd1, vertical }. Null for the series pp.
 */
export function rkLayout(e, tees) {
  if (rkSer(e) !== 'polokal') return null;
  const vp = rkPipe(e);
  const { zb, zt } = rkSpan(e);
  const fits = rkFits(e, tees);
  const y = e.cfg.y;
  const runs = [];
  const seq = [];
  let z0 = zt,
    n0 = null;
  for (const f of fits) {
    seq.push([z0, f.zU, n0, f.nU]);
    z0 = f.zD;
    n0 = f.nD;
  }
  seq.push([z0, zb, n0, null]);
  const over = [];
  for (const [za, zz, na, nz] of seq) {
    const L = Math.max(0, za - zz);
    if (za - zz < -1) over.push(Math.round(zz - za));
    const R = sfitRunPieces(vp, L, false, na, nz, sfitLens(vp, []));
    runs.push({
      a3: [0, y, za],
      b3: [0, y, za - L],
      u3: [0, 0, -1],
      L,
      pieces: R.pieces,
      joints: R.joints,
      rev: R.rev,
      nd0: na,
      nd1: nz,
      vertical: true
    });
  }
  const step = clampStep(vp, true);
  const clamps = [];
  for (const r of runs) {
    if (r.L < 80) continue;
    const ts = sockClampTs(r, step);
    if (ts) for (const t of ts) clamps.push(V3m(r.a3, r.u3, t));
    else {
      const n = Math.max(1, Math.ceil(r.L / step));
      for (let i = 0; i <= n; i++) clamps.push(V3m(r.a3, r.u3, Math.min(r.L - 40, Math.max(40, (i * r.L) / n))));
    }
  }
  // the clamps look to the wall (cfg.y — the axis to the wall face), the rod goes to it; far from the wall (the rod over the longest one) — the clamp without a rod
  const topK = clampTop(RK_D, { ser: 'polokal', clip: vp.sclip }),
    tw = e.cfg.y || 0,
    rodW = Math.max(0, tw - topK);
  const clampFx =
    clampsOn(vp) && clampMode(vp) !== 'none'
      ? clamps.map(p => ({
          p,
          u: [0, 0, -1],
          dir: RK_WALL,
          t: tw,
          rod: rodW,
          kind: rodLen(rodW) > clampCfg().maxRod ? 'far' : 'wall',
          direct: rodW < DIRECT_MAX,
          thr: vp.sclip === 'm10' ? 'M10' : 'M8'
        }))
      : [];
  return {
    vp,
    fits,
    runs,
    M: { runs },
    clamps: clampFx.map(c => c.p),
    clampFx,
    shifts: fits.filter(f => f.shift).map(f => f.shift),
    over
  };
}

/** The pieces of the pipes of the risers of POLO-KAL NG among the entities ents: [{ e (the pipe of the riser), runs }] for the purchase list of the pipes (sfitPurchase). */
export function rkPurchase(ents) {
  const out = [];
  for (const e of ents) {
    if (e.type !== 'fix' || e.kind !== 'riserK') continue;
    const L = rkLayout(e, rkTees(e));
    if (L) out.push({ e: L.vp, runs: L.runs });
  }
  return out;
}

/**
 * The specification rows of the riser of POLO-KAL NG [key, name, q]: the pipes by the stock length (whole and cut, with the articles), the fittings by the articles, the clamps POLO-CLIP
 * (the plates, the insulators, the ASV by the options), the fire collar of the slab. Null for the series pp.
 */
export function rkSpec(e, tees) {
  const L = rkLayout(e, tees);
  if (!L) return null;
  const rows = new Map();
  const add = (k, n, q) => {
    const r = rows.get(k) || [k, n, 0];
    r[2] += q;
    rows.set(k, r);
  };
  for (const run of L.runs)
    for (const pc of run.pieces) {
      if (pc.cut) add('rkpcc' + pc.stock, sfitCutName(L.vp, pc.stock), 1);
      else add('rkpc' + pc.stock, sfitPipeName(L.vp, pc.stock), 1);
    }
  for (const f of L.fits) for (const r of f.rows) add(r.key, r.name, 1);
  const fx = sfitFixRows(L.vp, L.clamps.length, L.M);
  if (fx.length) for (const r of fx) add(r.key, r.name, r.q);
  else if (L.clamps.length) add('rkcl', 'Хомут стояка с резиновым уплотнением', L.clamps.length);
  for (const r of clampRodRows(L.clampFx)) add(r.key, r.name, r.q);
  add('rkfire', 'Противопожарная муфта Ø110 (на проходе перекрытия)', 1);
  return [...rows.values()];
}

/** The messages of the checks of the riser of POLO-KAL NG: the fittings that do not fit under one another (moved down). Empty for the series pp. */
export function rkChecks(e, tees) {
  const L = rkLayout(e, tees);
  if (!L) return [];
  const out = [];
  for (const f of L.fits)
    if (f.shift)
      out.push(
        f.kind === 'rev'
          ? `Ревизия стояка не помещается на заданной высоте (занято врезкой): сдвинута на ${f.shift} мм.`
          : `Детали стояка (${f.rows.map(r => r.name).join(', ')}) не помещаются на заданной высоте: смещены вниз на ${f.shift} мм — разнесите врезки по высоте или поставьте одну крестовину.`
      );
  if (clampCfg().gap && !(L.vp.sclon === '0') && clampMode(L.vp) !== 'none') {
    const need = sewClampGap(RK_D, { ser: 'polokal', clip: L.vp.sclip }),
      y = e.cfg.y || 0;
    if (y < need - 0.5)
      out.push(`Стояк К1 Ø${RK_D} в ${Math.round(y)} мм от стены: хомут не помещается, нужно не меньше ${need} мм.`);
  }
  if (L.clampFx.some(c => c.kind === 'far') && clampCfg().on)
    out.push('Стояк К1: далеко до опоры (шпилька длиннее допустимой) — нужна траверса или кронштейн.');
  if (L.over.length) out.push('Детали стояка выходят за его верх или низ — измените высоты врезок и ревизии.');
  return out;
}

/** The key of the 3D cache of the riser: the series, the options and which model files of its parts are loaded. */
export function rkKey(e, tees) {
  const L = rkLayout(e, tees);
  if (!L) return 0;
  const f = r => (r ? (libModelReady(r.id) ? 1 : 2) : 0);
  return [
    L.fits.map(x => x.parts.map(p => f(p.m)).join('') + ':' + Math.round(x.zc) + (x.shift || '')).join(';'),
    f(pkSockRec(RK_D)),
    f(sfitClipRec(L.vp)),
    f(sfitAsvRec(L.vp)),
    f(pkFind('plate', () => true)),
    f(pkFind('iso', () => true))
  ].join('|');
}

/** The parametric tee / cross / inspection tee (no record of the library or the file is not loaded yet): the cylinder on the riser and the stubs of the branches. */
function rkDrawParam(mb, e, f, col, tees) {
  const y = e.cfg.y;
  mb.tag(f.rows[0].name);
  if (f.kind === 'rev') {
    mb.cyl(0, y, f.zc - 80, f.zc + 80, 60, col, 24);
    mb.tube([0, y + 55, f.zc], [0, y + 80, f.zc], 40, col, 20);
    return;
  }
  mb.cyl(0, y, f.zc - 110, f.zc + 110, 59, col, 24);
  for (const p of f.ports) {
    const t = tees[p.i],
      d = rkDirXY(t);
    const dz = t.ang == 45 ? 130 * 0.7 : 0;
    mb.sweep(
      [
        [0, y, f.zc - dz * 0.6],
        [d[0] * 130, y + d[1] * 130, f.zc + dz * 0.4]
      ],
      t.dn / 2 + 3,
      col,
      20
    );
  }
}

/**
 * Builds the riser of POLO-KAL NG into the mesh builder mb (local frame): the pipes with the sockets PKEM, the fittings (the models where the files are loaded, otherwise the parametric
 * parts), the clamps POLO-CLIP with the plates, the connecting clamps ASV. Returns false for the series pp (the caller builds the old riser).
 */
export function rkBuild(mb, e, tees) {
  const L = rkLayout(e, tees);
  if (!L) return false;
  const cols = sfitCols(L.vp);
  mb.smooth(true);
  mb.tag('Стояк К1 Ø110 POLO-KAL NG');
  for (const r of L.runs) if (r.L >= 1) mb.cyl(0, e.cfg.y, r.b3[2], r.a3[2], RK_D / 2, cols.pipe, 24);
  const sock = sfitDrawSockets(L.vp, mb, L.M);
  if (!sock) {
    mb.tag('Раструбы');
    for (const r of L.runs)
      for (const pc of r.pieces)
        if (pc.ext && !pc.nosock) {
          const zt = r.a3[2] - pc.mouth;
          mb.cyl(0, e.cfg.y, zt - RK_D * 0.6, zt, RK_D / 2 + 4, cols.sock, 24);
        }
  }
  for (const f of L.fits) {
    const mods = f.parts.map(p => libModel(p.m.id));
    if (f.parts.length && mods.every(Boolean)) f.parts.forEach((p, k) => libModelPut(mb, mods[k], ['body'], p.xf));
    else rkDrawParam(mb, e, f, cols.fit, tees);
  }
  if (L.clamps.length) {
    const near = (_, c0) => ({ p: c0, u: [0, 0, -1] });
    if (!sfitDrawClamps(L.vp, mb, null, L.clamps, near, RK_WALL, L.clampFx)) {
      mb.tag('Хомуты стояка');
      for (const c of L.clamps) mb.tube(V3m(c, [0, 0, 1], -7), V3m(c, [0, 0, 1], 7), RK_D / 2 + 3.5, '#7d848c', 14);
    }
  }
  sfitDrawAsv(L.vp, mb, L.M);
  mb.smooth(false);
  return true;
}
