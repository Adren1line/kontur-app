/**
 * blocks/plumbing/pipe-inwall
 *
 * Water pipes that rise from the floor to a connection point on a wall (a wall outlet, a washing machine tap, a fixture port at the wall) go INSIDE the wall by default:
 * the pipe property «Прокладка у стены» (`wl`: '' / 'in' — in the wall, 'open' — on the surface; a project without it counts as «in the wall»).
 * - A solid wall (aerated concrete, brick, blocks, RC, tongue-and-groove slabs): a chase of the pipe in its corrugation / insulation (width = outer Ø + 12, depth = outer Ø + 12 from the finished face),
 *   a niche under the mounting bar of a bar outlet; the pipe axis sits at the bottom of the chase. The checks: a chase in a load-bearing / RC wall (warning), deeper than half
 *   of a partition (error).
 * - A framed wall (plasterboard on a frame): the pipe runs in the cavity behind the sheets; a cross-piece (profile PN 28/27 by default, or a timber / plywood) is set between the studs at the height of the
 *   outlets, and every outlet gets a cut in the board.
 *   A TECE plate of a new outlet (`cfg.bar`) has a sheet of plywood between the studs with a window for the deep part of the plate (mtpPly); the property of the pipe `wlb` overrides the outlet.
 * - An outlet on a TECE mounting plate (woutSeat): the axis of the pipe, the niche and the window of the cross-piece follow the sizes of the plate (mount-plates.js).
 * The module only reads the walls of the building block and the ports of the fixtures; the pipe data are not changed (the 3D path of the riser is shifted into the wall by pwPath, the plan,
 * the specification and the checks read the runs from pwRuns). Hooks of the pipe type (pipes.js): pipePath3 → pwPath, build3 → pwBuild3, draw → pwDraw, spec → pwSpec, panel → pwRows, k3 → pwKey.
 */
import { documentState, visible } from '../../core/document.js';
import { ctx } from '../../core/env.js';
import { dist, dot, segPt, sub } from '../../core/geom.js';
import { query } from '../../core/query.js';
import { computeType, coreOf, gklWall, isKnauf, isRC, typeOf, wallInfo } from '../building/index.js';
import { devS } from '../routing/index.js';
import { w2s } from '../view2d/index.js';
import { mtpNiche, mtpPly } from './mount-plates.js';
import { insTh } from './pipe-network.js';
import { PSYS, pipeEnds, pipeZ, portAt, portsOf } from './pipes.js';
import { gofra } from './plumb-parts.js';
import { WV_ELB } from './wall-valve.js';
import { WOUT_BAR, woutSeat } from './water-outlet.js';

const PW_MAT_N = { aer: 'газобетон', brick: 'кирпич', block: 'блоки', conc: 'монолит ЖБ', pgp: 'ПГП' };
const PW_BAR_N = {
  pn: 'Профиль ПН 28/27 (закладная под водорозетки)',
  wood: 'Брус 50×50 (закладная под водорозетки)',
  ply: 'Фанера 18 мм, полоса 150 мм (закладная под водорозетки)'
};
export const PW_FADE = 200; // the length along the pipe over which the shift into the wall fades out, mm
const PW_HOLE = 50; // the cut in the board for a wall outlet, mm
/** How the plywood sheet is held (conditional: MISSING-mp2.md): a steel angle L × L × t as high as the sheet at each end, `scr` screws in each of its legs; in a stud that is open to the bay — a wooden block (across × along the wall) between the flanges, screwed to the web. */
const PW_PLY = { ang: 25, t: 2, scr: 3, blk: [40, 50] };
const PW_INSIDE = 8; // a port deeper than this under the face of the wall counts as inside the wall, mm
/** Rounds a size up to a multiple of 5 mm (the chase is called 40×40, not 36×36). */
const pwUp5 = v => Math.ceil(v / 5 - 1e-9) * 5;
const pwMemo = new WeakMap();

/** Name of the material of a solid wall for the specification: «газобетон», «кирпич»…; a wall of another kind — «стена». */
const pwMat = cls => PW_MAT_N[cls] || 'стена';

/** Layers of the wall w on the side sd (+1 / −1): { fin (plaster / finish), sheets (boards behind it), } — the depth from the finished face to the first thing that is not a finish or a board. */
export function pwSide(w, sd) {
  let y = w.th / 2;
  const ct = computeType(typeOf(w));
  const L = ct.layers.map(l => {
    const r = { ...l, y1: y, y0: y - l.th };
    y -= l.th;
    return r;
  });
  const side = sd > 0 ? L : L.slice().reverse();
  let fin = 0,
    sheets = 0;
  for (const l of side) {
    if (l.cls === 'plas') fin += l.th;
    else break;
  }
  for (const l of side.slice()) {
    if (l.cls === 'plas') continue;
    if (l.cls === 'gkl') sheets += l.th;
    else break;
  }
  return { fin, sheets };
}

/** The wall whose face the point E (a port in the plan) lies on (within 45 mm), with the side and the direction into the wall: { w, sd, u, n (into the wall), t (along the wall), off (how far the port stands off the finished face) } or null. */
export function pwHost(E, walls) {
  let best = null,
    bd = 45,
    bo = 0;
  for (const w of walls) {
    const wi = wallInfo(w);
    if (!wi) continue;
    const q = segPt(w.a, w.b, E);
    const dd = Math.abs(dist(q, E) - w.th / 2);
    const t = dot(sub(E, w.a), wi.u);
    // a port inside the body of the wall (the inlet of an installation in the frame cavity) is already in the wall: nothing to move
    if (dist(q, E) < w.th / 2 - PW_INSIDE) continue;
    if (dd < bd && t > -w.th && t < wi.L + w.th) {
      bd = dd;
      bo = dist(q, E) - w.th / 2;
      best = { w, wi, t };
    }
  }
  if (!best) return null;
  const sd = dot(sub(E, best.w.a), best.wi.n) >= 0 ? 1 : -1;
  return {
    w: best.w,
    sd,
    u: best.wi.u,
    n: { x: -sd * best.wi.n.x, y: -sd * best.wi.n.y },
    t: best.t,
    off: Math.max(0, bo)
  };
}

/** The runs of a pipe e that go up to a wall port: [{ i (end index), E (the port in the plan), zlo, zTop, host, q (the port), inWall, frame, mat, od, W, D, ax (axis depth), hole }] (memo by the pipe data). */
export function pwRuns(e) {
  if (e.type !== 'pipe' || !e.pts || e.pts.length < 2) return [];
  const key = documentState.docVer + '|' + JSON.stringify([e.pts, e.d, e.sys, e.wl, e.ins, e.z, e.lay]);
  const m = pwMemo.get(e);
  if (m && m.key === key) return m.runs;
  const runs = [];
  const sy = PSYS[e.sys];
  if (sy && sy.kind === 'water') {
    const zs = pipeZ(e);
    let walls = null;
    for (const en of pipeEnds(e)) {
      const q = portAt(en.p, 30, sy.g);
      if (!q || !q.fix || q.fix.kind === 'manifold') continue;
      // the bottom of the riser: the explicit vertical piece at the end (same plan point) or the end itself
      let zlo = zs[en.i],
        zhi = zs[en.i],
        k = en.i;
      const st = en.i === 0 ? 1 : -1;
      while (k + st >= 0 && k + st < e.pts.length && dist(e.pts[k + st], en.p) < 2) {
        k += st;
        zlo = Math.min(zlo, zs[k]);
        zhi = Math.max(zhi, zs[k]);
      }
      // a vertical pipe has both ends over the port: only its upper end is the top of the riser (the lower one would move the whole pipe into the wall twice)
      if (zhi > zs[en.i] + 1) continue;
      const zTop = Math.max(q.z, zs[en.i]);
      if (zTop - zlo < 150) continue;
      walls = walls || query('wall').filter(visible);
      const host = pwHost(en.p, walls);
      if (!host) continue;
      const frame = isKnauf(host.w);
      const ins = insTh(e);
      const od = e.d + 2 * (ins > 0 ? ins : 4);
      const D = od + 12,
        W = od + 12;
      let ax = D - od / 2;
      if (frame) {
        const s = pwSide(host.w, host.sd);
        ax = s.fin + s.sheets + od / 2 + 10;
      }
      const seat = woutSeat(q.fix); // the TECE mounting plate of the outlet: the elbow stands where the plate holds it
      if (seat && seat.elb) host.off = seat.port; // the port is the mouth of the thread: a little under or over the finished face
      // an outlet of the wall (bar / bare): the pipe enters the elbow that is sunk by its length behind the finished face (wall-valve.js)
      if (q.fix.kind === 'wout' && (q.fix.cfg || {}).mode !== 'mod')
        ax = Math.max((seat ? (seat.elb ? seat.port : seat.fin) - seat.axis : WV_ELB) - host.off, od / 2 + 2);
      runs.push({
        i: en.i,
        E: en.p,
        zlo,
        zTop,
        host,
        q,
        inWall: e.wl !== 'open',
        frame,
        mat: frame ? 'ГКЛ' : pwMat(coreOf(host.w).cls),
        od,
        W: pwUp5(W),
        D: pwUp5(seat ? Math.max(D, ax + od / 2) : D),
        ax,
        seat,
        hole: PW_HOLE
      });
    }
  }
  pwMemo.set(e, { key, runs });
  return runs;
}

/** Whether the pipe has a riser to a wall port (the property «Прокладка у стены» makes sense for it). */
const pwHas = e => pwRuns(e).length > 0;

/** The backing of the run r of the pipe e: the property of the pipe, then the outlet (`cfg.bar`), then the profile. 'sheet' — the plywood sheet of a new outlet on a TECE plate. */
function pwBarKind(e, r) {
  const own = r.seat && r.seat.bar,
    k = e.wlb || own || 'pn';
  return k === 'ply' && own ? 'sheet' : k;
}
/** The key of the 3D build of a pipe for the cache: the in-wall runs and the property. */
export const pwKey = e =>
  pwRuns(e)
    .filter(r => r.inWall)
    .map(r => [
      r.i,
      Math.round(r.ax),
      r.frame,
      r.zlo,
      r.zTop,
      e.wl || '',
      e.wlb || '',
      ...(r.seat
        ? [
            r.seat.art,
            Math.round(r.seat.y0),
            Math.round(r.seat.dx),
            ...(r.seat.elb ? [pwBarKind(e, r), r.seat.port] : [])
          ]
        : [])
    ]);

/** The rows of the pipe panel: «Прокладка у стены» (and «Закладная» in a framed wall) — empty when the pipe has no riser to a wall port. */
export function pwRows(e) {
  const R = pwRuns(e);
  if (!R.length) return [];
  return [
    [
      'Прокладка у стены',
      'wl',
      's',
      [
        ['', 'в стене (штроба / каркас ГКЛ)'],
        ['open', 'открыто, по поверхности']
      ]
    ],
    ...(R.some(r => r.frame && r.inWall)
      ? [
          [
            'Закладная под водорозетки',
            'wlb',
            's',
            [
              ...(R.some(r => r.seat && r.seat.bar)
                ? [
                    ['', `по выводу: ${WOUT_BAR[(R.find(r => r.seat && r.seat.bar) || {}).seat.bar] || ''}`],
                    ['pn', 'профиль ПН 28/27']
                  ]
                : [['', 'профиль ПН 28/27']]),
              ['wood', 'брус 50×50'],
              ['ply', 'фанера 18 мм']
            ]
          ]
        ]
      : [])
  ];
}

/** The points of a riser under an elbow the kit holds turned (720565: 8° outwards): along the axis of the elbow and the sound element, then back to the vertical; [] for a plain elbow or a short riser. */
function pwLean(r) {
  const st = r.seat;
  if (!st || !st.tilt || r.zTop - r.zlo < 420) return [];
  const f = r.q.fix,
    A = pwPt(r, r.host.t, r.ax),
    s = devS(f),
    side = dot(sub(r.E, f.p), s) >= 0 ? 1 : -1;
  const L = 150,
    a = (st.tilt * Math.PI) / 180,
    k = side * L * Math.sin(a),
    z = r.zTop - L * Math.cos(a);
  return [
    [A.x + s.x * k, A.y + s.y * k, z],
    [A.x, A.y, z - 200]
  ];
}
/** The direction in which the pipe of the run r leaves a turned elbow of a kit ([x, y, z], down and outwards), or null for a plain one. */
export function pwDir(r) {
  const L = pwLean(r);
  if (!L.length) return null;
  const A = pwPt(r, r.host.t, r.ax),
    d = [L[0][0] - A.x, L[0][1] - A.y, L[0][2] - r.zTop],
    n = Math.hypot(...d);
  return d.map(v => v / n);
}
/** The upper end of the corrugated sleeve of the run r with the axis A: under the elbow (a plate: under its barb or under the sound element; the turned elbow of a kit — along the pipe). */
function pwSleeveTop(r, A) {
  if (!r.seat) return [[A[0], A[1], r.zTop - r.od / 2]];
  const lean = pwLean(r);
  if (lean.length) return lean.reverse();
  const u = r.seat.under;
  return [[A[0], A[1], Math.max(r.zlo + 10, r.zTop - (u === 'foam' ? 139 : u === 'cover' ? 96 : 45))]];
}
/** The span [x0, x1] of the local frame of the outlet of the run r as places along its wall, sorted. */
function pwSpan(r, x0, x1) {
  const f = r.q.fix,
    s = devS(f),
    k = dot(s, r.host.u) >= 0 ? 1 : -1,
    t = dot(sub(f.p, r.host.w.a), r.host.u);
  return [t + k * x0, t + k * x1].sort((a, b) => a - b);
}

/** The 3D path of a pipe with the risers moved into the walls: the points near the port are shifted by the depth of the axis (fading along the pipe), the pipe ends inside the wall. */
export function pwPath(e, PP) {
  const R = pwRuns(e).filter(r => r.inWall);
  if (!R.length || !PP || !PP.pts || !PP.pts.length) return PP;
  let pts = PP.pts.map(p => p.slice()),
    bends = PP.bends;
  for (const r of R) {
    const first = r.i === 0,
      st = first ? 1 : -1;
    for (let k = first ? 0 : pts.length - 1; k >= 0 && k < pts.length; k += st) {
      const q = pts[k];
      const h = Math.hypot(q[0] - r.E.x, q[1] - r.E.y);
      if (h >= PW_FADE && k !== (first ? 0 : pts.length - 1)) break;
      const s = h < 1.5 ? 1 : Math.max(0, 1 - h / PW_FADE);
      q[0] += r.host.n.x * (r.ax + r.host.off) * s;
      q[1] += r.host.n.y * (r.ax + r.host.off) * s;
    }
    const lean = pwLean(r);
    if (lean.length) {
      // the pipe follows the turned elbow of the kit, then comes back to the riser
      const seg = first ? lean : lean.slice().reverse();
      pts = first ? [pts[0], ...seg, ...pts.slice(1)] : [...pts.slice(0, -1), ...seg, pts[pts.length - 1]];
      if (first && bends) bends = bends.map(b => ({ ...b, a: b.a + seg.length, b: b.b + seg.length }));
    }
  }
  return { ...PP, pts, bends };
}

/** The water ports of the fixture f at one wall (to size a niche / a cross-piece): the along-wall positions of its ports. */
function pwGroup(r) {
  const f = r.q.fix;
  const ts = portsOf(f)
    .filter(q => PSYS[q.s] && PSYS[q.s].kind === 'water' && Math.abs(q.z - r.zTop) < 400)
    .map(q => dot(sub(q.p, r.host.w.a), r.host.u));
  return { f, t0: Math.min(...ts, r.host.t), t1: Math.max(...ts, r.host.t) };
}

/** The studs of a framed wall around the span [t0, t1] at the height z: { a, b, da, db } — the web planes of the stud on the left and on the right and the sides their flanges go to (null at the end of the wall). */
function pwStuds(w, t0, t1, z) {
  const G = gklWall(w);
  if (!G || !G.studs) return null;
  const xs = G.studs.filter(s => s.kind !== 'short' && s.z0 <= z && s.z1 >= z).sort((a, b) => a.x - b.x);
  const a = xs.filter(s => s.x <= t0 - 25).pop(),
    b = xs.find(s => s.x >= t1 + 25);
  return a == null || b == null ? null : { a: a.x, b: b.x, da: a.dir || -1, db: b.dir || 1 };
}

/** The cross-piece of a framed wall for a run: { a, b (positions along the wall), z, len } or null when no studs are found around it. */
function pwBar(r) {
  const g = pwGroup(r);
  const S_ = pwStuds(r.host.w, g.t0, g.t1, r.zTop);
  if (!S_) return null;
  return { ...S_, z: r.zTop, len: S_.b - S_.a, fix: g.f };
}

/** The plan point at the position t along the wall and the depth from the finished face of the port side. */
const pwPt = (r, t, depth) => ({
  x: r.E.x + r.host.u.x * (t - r.host.t) + r.host.n.x * (depth + r.host.off),
  y: r.E.y + r.host.u.y * (t - r.host.t) + r.host.n.y * (depth + r.host.off)
});

/** The sizes of a niche in words: «240×50×62 мм» (rounded up to 5 mm). */
const pwNicheN = N => `${pwUp5(N.x1 - N.x0)}×${pwUp5(N.z1 - N.z0)}×${pwUp5(N.dep)} мм`;
/**
 * The ends of the plywood sheet of the cross-piece b: { t0, t1 (the clear bay: from the web of a stud or from the edges of the flanges of one that is open to it), open: [the open studs: { x (the web), dir }] }.
 */
function pwSheetEnds(b) {
  const FL = 50; // the flange of a stud ПС, mm (frame-parts.js: ПС 50×50 … 100×50)
  return {
    t0: b.a + (b.da > 0 ? FL : 0),
    t1: b.b - (b.db < 0 ? FL : 0),
    open: [...(b.da > 0 ? [{ x: b.a, dir: 1 }] : []), ...(b.db < 0 ? [{ x: b.b, dir: -1 }] : [])]
  };
}
/**
 * The sheet of plywood between two studs under a TECE plate: mtpPly with the windows and the slots of the pipes, one piece (the strips are its parts between the edges of the openings), and what holds
 * it: an angle at each end (one leg on the back of the sheet, the other on the web of the stud), in a stud open to the bay — on a block between its flanges.
 */
function pwSheet(mb, r, b) {
  const Q = mtpPly(r.seat, r.seat.xs, r.od);
  const H = Q.holes.map(h => [...pwSpan(r, h[0], h[2]), h[1], h[3]]); // [t0, t1, z0, z1]
  const N = pwSheetEnds(b);
  const xs = [...new Set([N.t0, N.t1, ...H.flatMap(h => [h[0], h[1]]).filter(x => x > N.t0 && x < N.t1)])].sort(
    (x, y) => x - y
  );
  const cols = [];
  for (let i = 1; i < xs.length; i++) {
    const m = (xs[i - 1] + xs[i]) / 2;
    let free = [[Q.z0, Q.z0 + Q.h]];
    for (const h of H)
      if (m > h[0] && m < h[1])
        free = free
          .flatMap(([z0, z1]) => [
            [z0, Math.min(z1, h[2])],
            [Math.max(z0, h[3]), z1]
          ])
          .filter(z => z[1] - z[0] > 0.5);
    const key = JSON.stringify(free),
      l = cols[cols.length - 1];
    if (l && l.key === key) l.t1 = xs[i];
    else cols.push({ t0: xs[i - 1], t1: xs[i], free, key });
  }
  mb.tag(
    `Закладная: фанера ${Q.th} мм, лист ${Math.round(N.t1 - N.t0)}×${Q.h} между стойками (окно под пластину TECE ${r.seat.art})`
  );
  const dep = Q.th / 2 - Q.y;
  for (const c of cols)
    for (const [z0, z1] of c.free) {
      const o0 = pwPt(r, c.t0, dep),
        o1 = pwPt(r, c.t1, dep);
      mb.obox(
        [o0.x, o0.y, b.z + (z0 + z1) / 2],
        [o1.x, o1.y, b.z + (z0 + z1) / 2],
        z1 - z0,
        Q.th,
        '#d8b98a',
        1,
        [0, 0, 1]
      );
    }
  // the fixing: along the wall [ta, tb], the depth [d0, d1] from the face of the wall, the height of the sheet
  const part = (ta, tb, d0, d1, col) => {
    const o0 = pwPt(r, ta, (d0 + d1) / 2),
      o1 = pwPt(r, tb, (d0 + d1) / 2),
      z = b.z + Q.z0 + Q.h / 2;
    mb.obox([o0.x, o0.y, z], [o1.x, o1.y, z], Q.h, d1 - d0, col, 1, [0, 0, 1]);
  };
  const back = Q.th - Q.y,
    W = r.seat.W,
    leg = Math.min(PW_PLY.ang, W.skin + W.cav - back - 1);
  mb.tag(`Уголок ${PW_PLY.ang}×${PW_PLY.ang}×${PW_PLY.t}, ${Q.h} мм (крепление фанерной закладной к стойке)`);
  for (const [t, k] of [
    [N.t0, 1],
    [N.t1, -1]
  ]) {
    part(...[t, t + k * PW_PLY.ang].sort((x, y) => x - y), back, back + PW_PLY.t, '#b7bcc2');
    if (leg > PW_PLY.t) part(...[t, t + k * PW_PLY.t].sort((x, y) => x - y), back + PW_PLY.t, back + leg, '#b7bcc2');
  }
  mb.tag(`Брусок ${PW_PLY.blk.join('×')}, ${Q.h} мм (в открытой стойке, под уголок закладной)`);
  for (const o of N.open) {
    const d0 = Math.max(W.skin + 1, Math.min(back + leg - PW_PLY.blk[0], W.skin + W.cav - PW_PLY.blk[0] - 1));
    part(...[o.x + o.dir, o.x + o.dir * PW_PLY.blk[1]].sort((x, y) => x - y), d0, d0 + PW_PLY.blk[0], '#c99a5b');
  }
}
/** The cross-piece of a framed wall under the shelves of a TECE plate: flush with the studs, with a window for the deep part of the plate; the kit 720550 is fixed by its middle — an upright from the floor. */
function pwSeatBar(e, mb, r, b) {
  const st = r.seat,
    kind = pwBarKind(e, r);
  if (kind === 'sheet') {
    pwSheet(mb, r, b);
    return;
  }
  const s = pwSide(r.host.w, r.host.sd),
    dep = st.elb ? 14 - (st.front - st.P.t) : s.fin + s.sheets + st.rec + 14;
  const put = (a, c, z, h, up) => {
    const o0 = pwPt(r, a, dep),
      o1 = pwPt(r, c, dep);
    mb.obox(
      [o0.x, o0.y, up ? 0 : z],
      [o1.x, o1.y, z],
      h,
      kind === 'ply' ? 18 : 27,
      kind !== 'pn' ? '#c99a5b' : '#b7bcc2',
      1,
      up ? [r.host.u.x, r.host.u.y, 0] : [0, 0, 1]
    );
  };
  mb.tag(
    `Закладная: ${kind === 'wood' ? 'брус' : kind === 'ply' ? 'фанера' : 'профиль ПН 28/27'} (окно под пластину TECE ${st.art})`
  );
  const h = kind === 'wood' ? 50 : kind === 'ply' ? 150 : 28;
  const zc = b.z + (st.P.z[0] + st.P.z[1]) / 2;
  if (st.P.seat === 'mid') {
    const [t0, t1] = pwSpan(r, st.wings[0][0], st.wings[0][1]);
    put((t0 + t1) / 2, (t0 + t1) / 2, b.z + 150, Math.min(t1 - t0 - 4, h), true);
    return;
  }
  const [t0, t1] = pwSpan(r, st.mid[0] - 2, st.mid[1] + 2);
  if (t0 > b.a) put(b.a, t0, zc, h);
  if (t1 < b.b) put(t1, b.b, zc, h);
}
/** The length of the cross-piece of the run r, m: stud to stud (cut out at the plate); the upright of the kit 720550 — from the floor to 150 mm over the axes. */
const pwBarLen = (r, b) => (r.seat && r.seat.P.seat === 'mid' ? (r.zTop + 150) / 1000 : b ? b.len / 1000 : 0.6);

/** 3D of the in-wall parts of a pipe: the end piece to the port, the sleeve of the riser, the chase (a translucent void) and the niche of a solid wall; the cross-piece and the cuts in the boards of a framed wall. */
export function pwBuild3(e, mb) {
  const sy = PSYS[e.sys] || PSYS.hvs,
    r0 = e.d / 2;
  const first = new Set();
  for (const r of pwRuns(e).filter(x => x.inWall)) {
    const n = r.host.n,
      u = r.host.u;
    const of = r.host.off;
    const A = [r.E.x + n.x * (r.ax + of), r.E.y + n.y * (r.ax + of), r.zTop];
    mb.tag(`Подводка в стене Ø${e.d}`);
    // on a TECE plate the way from the axis to the face is the elbow with its thread (and the extension): no pipe there
    if (!r.seat) mb.sweep([A, [r.E.x, r.E.y, r.zTop]], r0, sy.col, 14);
    if (insTh(e) <= 0) {
      mb.tag(`Гофра-кожух Ø${Math.round(r.od)} (труба в стене)`);
      gofra(mb, [[A[0], A[1], r.zlo], ...pwSleeveTop(r, A)], r.od / 2, sy.col, 30);
    }
    if (!r.frame) {
      mb.tag(`Штроба ${r.W}×${r.D} (${r.mat})`);
      const c = r.D / 2 + 0.5 + of;
      mb.obox(
        [r.E.x + n.x * c, r.E.y + n.y * c, r.zlo - 6],
        [r.E.x + n.x * c, r.E.y + n.y * c, r.zTop + r.W / 2],
        r.W,
        r.D - 1,
        '#6a6258',
        0.3,
        [u.x, u.y, 0]
      );
      // the niche under the mounting bar of a bar outlet: once per fixture
      const f = r.q.fix;
      if (r.seat && !first.has(f.id)) {
        // the niche by the sizes of the TECE plate (its deep part and the depth L4)
        first.add(f.id);
        const N = mtpNiche(r.seat),
          [t0, t1] = pwSpan(r, N.x0, N.x1),
          o = pwPt(r, (t0 + t1) / 2, N.dep / 2 + 0.5);
        mb.tag(`Ниша под пластину TECE ${r.seat.art}: ${pwNicheN(N)}`);
        mb.obox([o.x, o.y, r.zTop + N.z0], [o.x, o.y, r.zTop + N.z1], t1 - t0, N.dep - 1, '#6a6258', 0.3, [
          u.x,
          u.y,
          0
        ]);
      } else if (f.kind === 'wout' && f.cfg && f.cfg.mode === 'bar' && !first.has(f.id)) {
        first.add(f.id);
        const g = pwGroup(r),
          wN = g.t1 - g.t0 + 150,
          dN = Math.max(r.D, 60),
          c0 = (g.t0 + g.t1) / 2;
        const o = pwPt(r, c0, dN / 2 + 0.5);
        mb.tag(`Ниша под планку ${Math.round(wN)}×120×${dN}`);
        mb.obox([o.x, o.y, r.zTop - 10], [o.x, o.y, r.zTop + 10], wN, dN - 1, '#6a6258', 0.3, [u.x, u.y, 0]);
      }
    } else {
      mb.tag(`Вырез в ГКЛ Ø${r.hole}`);
      mb.sweep(
        [
          [r.E.x + n.x * (of - 0.5), r.E.y + n.y * (of - 0.5), r.zTop],
          [r.E.x + n.x * (of - 0.9), r.E.y + n.y * (of - 0.9), r.zTop]
        ],
        r.hole / 2,
        '#2c2a27',
        20,
        1,
        true
      );
      const f = r.q.fix;
      if (!first.has(f.id)) {
        first.add(f.id);
        const b = pwBar(r);
        if (b) {
          if (r.seat) {
            pwSeatBar(e, mb, r, b);
            continue;
          }
          const s = pwSide(r.host.w, r.host.sd);
          const dep = s.fin + s.sheets + 14;
          const bt = e.wlb === 'wood' ? 50 : e.wlb === 'ply' ? 18 : 28;
          const o0 = pwPt(r, b.a, dep),
            o1 = pwPt(r, b.b, dep);
          mb.tag(
            e.wlb === 'wood' ? 'Закладная: брус' : e.wlb === 'ply' ? 'Закладная: фанера' : 'Закладная: профиль ПН 28/27'
          );
          mb.obox(
            [o0.x, o0.y, b.z],
            [o1.x, o1.y, b.z],
            e.wlb === 'ply' ? 150 : bt,
            e.wlb === 'ply' ? 18 : 27,
            e.wlb ? '#c99a5b' : '#b7bcc2',
            1,
            [0, 0, 1]
          );
          if (f.kind === 'wout') {
            const g = pwGroup(r),
              pa = pwPt(r, g.t0 - 40, s.fin + s.sheets + 1.5),
              pb = pwPt(r, g.t1 + 40, s.fin + s.sheets + 1.5);
            mb.tag('Монтажная планка водорозеток');
            mb.obox([pa.x, pa.y, b.z], [pb.x, pb.y, b.z], 38, 3, '#aeb4ba', 1, [0, 0, 1]);
          }
        }
      }
    }
  }
}

/** Plan of the in-wall parts: dashed chase (or the cut of a board) inside the body of the wall at its face, thin dashed line of the pipe from the floor run to it. */
export function pwDraw(e, col) {
  const R = pwRuns(e).filter(r => r.inWall);
  if (!R.length) return;
  ctx.save();
  ctx.strokeStyle = col;
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 2]);
  const k = Math.abs(w2s({ x: 1, y: 0 }).x - w2s({ x: 0, y: 0 }).x) || 0.1;
  for (const r of R) {
    const n = r.host.n,
      u = r.host.u;
    const at = (t, d) =>
      w2s({ x: r.E.x + u.x * t + n.x * (d + r.host.off), y: r.E.y + u.y * t + n.y * (d + r.host.off) });
    const D = r.frame ? r.ax + r.od / 2 + 4 : r.D;
    const W = Math.max(r.frame ? r.od + 8 : r.W, 3 / k),
      Dd = Math.max(D, 3 / k);
    ctx.beginPath();
    for (const [i, p] of [at(-W / 2, 0), at(W / 2, 0), at(W / 2, Dd), at(-W / 2, Dd)].entries()) {
      if (i) ctx.lineTo(p.x, p.y);
      else ctx.moveTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.stroke();
    if (r.frame) {
      // the cut in the board: a line across the opening at the face
      const a = at(-r.hole / 2, 0),
        b = at(r.hole / 2, 0);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** The specification of the plywood sheet of an outlet: its area (m², the blank with the cut-outs) and the screws that hold it at two studs; once per outlet, whatever pipes come to it. */
function pwSheetSpec(e, put, S_, r, b) {
  const Q = mtpPly(r.seat, r.seat.xs, r.od),
    N = b ? pwSheetEnds(b) : null,
    open = N ? N.open.length : 1, // an ordinary bay has the web of one stud and the open side of the other
    f = r.q.fix;
  const row = (key, name, u, q) =>
    put(S_, key, { name, u }, x => {
      x.fx = x.fx || new Set();
      if (!x.fx.has(f.id)) {
        x.fx.add(f.id);
        x.q = Math.round((x.q + q) * 1000) / 1000;
      }
      x.ids.push(e.id);
    });
  row(
    'pwbsheet' + Q.th,
    `Фанера ФСФ ${Q.th} мм (закладная под пластину TECE, лист между стойками высотой ${Q.h} мм)`,
    'м²',
    ((N ? N.t1 - N.t0 : 550) * Q.h) / 1e6
  );
  row(
    'pwbang',
    `Уголок стальной ${PW_PLY.ang}×${PW_PLY.ang}×${PW_PLY.t}, ${Q.h} мм (крепление фанерной закладной к стойкам)`,
    'шт',
    2
  );
  if (open)
    row('pwbblk', `Брусок ${PW_PLY.blk.join('×')}, ${Q.h} мм (в открытую стойку под фанерную закладную)`, 'шт', open);
  row(
    'pwbscr',
    'Саморез для крепления фанерной закладной: уголки к фанере и к стойкам, брусок к стойке (вид уточнить)',
    'шт',
    PW_PLY.scr * (4 + open)
  );
}
/** Specification rows of the in-wall parts of a pipe: chase and its filling (m), a niche (pcs) for a solid wall; a cross-piece (m) and the cuts in the board (pcs) for a framed one. */
export function pwSpec(e, put, S_) {
  const seen = new Set();
  for (const r of pwRuns(e).filter(x => x.inWall)) {
    const len = (r.zTop - r.zlo) / 1000;
    if (!r.frame) {
      put(S_, 'pwc' + r.mat + r.W + r.D, { name: `Штробление стены (${r.mat}) ${r.W}×${r.D} мм`, u: 'м' }, x => {
        x.q = Math.round((x.q + len) * 100) / 100;
        x.ids.push(e.id);
      });
      put(S_, 'pwf' + r.mat + r.W + r.D, { name: `Заделка штробы (${r.mat}) ${r.W}×${r.D} мм`, u: 'м' }, x => {
        x.q = Math.round((x.q + len) * 100) / 100;
        x.ids.push(e.id);
      });
      const f = r.q.fix;
      if (f.kind === 'wout' && f.cfg && f.cfg.mode === 'bar' && !seen.has('n' + f.id)) {
        seen.add('n' + f.id);
        const N = r.seat && pwNicheN(mtpNiche(r.seat));
        const [key, name] = N
          ? ['pwn' + N, `Ниша в стене (${r.mat}) под монтажную пластину TECE, ${N}`]
          : ['pwn', 'Ниша в стене под монтажную планку водорозеток'];
        put(S_, key, { name, u: 'шт' }, x => {
          x.fx = x.fx || new Set();
          x.fx.add(f.id);
          x.q = x.fx.size;
          x.ids.push(e.id);
        });
      }
    } else {
      put(S_, 'pwh', { name: 'Вырез в ГКЛ под водорозетку', u: 'шт' }, x => {
        x.q++;
        x.ids.push(e.id);
      });
      const f = r.q.fix;
      if (!seen.has('b' + f.id)) {
        seen.add('b' + f.id);
        const b = pwBar(r);
        const L = pwBarLen(r, b),
          kind = pwBarKind(e, r);
        if (kind === 'sheet') {
          pwSheetSpec(e, put, S_, r, b);
          continue;
        }
        put(S_, 'pwb' + kind, { name: PW_BAR_N[kind] || PW_BAR_N.pn, u: 'м' }, x => {
          x.fx = x.fx || new Set();
          if (!x.fx.has(f.id)) {
            x.fx.add(f.id);
            x.q = Math.round((x.q + L) * 100) / 100;
          }
          x.ids.push(e.id);
        });
      }
    }
  }
}

/** Issues of the in-wall parts of a pipe: [{ lvl, msg, p }] — a chase in a load-bearing / RC wall (warning), a chase deeper than half of the wall (error). */
export function pwIssues(e) {
  const out = [];
  for (const r of pwRuns(e)) {
    if (!r.inWall || r.frame) continue;
    const w = r.host.w;
    if (r.D > w.th / 2)
      out.push({
        lvl: 'bad',
        msg: `Штроба ${r.W}×${r.D} мм глубже половины толщины стены (${Math.round(w.th)} мм): труба в перегородке — ведите её открыто, в коробе или по другой стене.`,
        p: r.E
      });
    else if (w.bearing || isRC(w))
      out.push({
        lvl: 'warn',
        msg: `Штроба ${r.W}×${r.D} мм в ${isRC(w) ? 'монолитной' : 'несущей'} стене: вертикальные штробы допустимы только по согласованию с конструктором (перерезание арматуры).`,
        p: r.E
      });
  }
  return out;
}
