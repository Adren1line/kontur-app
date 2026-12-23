/**
 * blocks/plumbing/asm-water-route
 *
 * The description of the water series — TECEflex (PE-Xc) and PPR — for the solver of the sketched routes («Собрать» of the MEP mode: blocks/assembly/asm-route.js, the
 * pressure lines — asm-route-press.js): the elbows, the bends, the tees, the reducers, the fittings that join a pipe to an outlet, the diameters by the flow, the distances, the holders. The
 * solver knows nothing of the series but this record (typedef RouteSeries, RoutePress); the sewer has its own one (asm-sewer-route.js), what stands in the way is gathered there.
 *
 * The numbers: the fittings — the models of the library; the bend of PE-Xc — 5·D (BEND_K, the catalogue of TECE, «Минимальный радиус изгиба»); the diameter — the flows, the peak flow and the
 * limit of the speed the program checks the pipes by (pipe-network.js waterDn); the distances of the pipes and from a wall — the holders (pipe-holders.js); the insulation — that of
 * the auto route (water-gen.js WG_INS); the step of the holders — the table CLAMP of the program. WTR_GAP has no number of the maker (MISSING-wa1.md).
 */
import { query } from '../../core/query.js';
import { asmRecOf, asmW, routePart } from '../assembly/index.js';
import {
  FIXK,
  WG_INS,
  clampStep,
  holderPitch,
  holderTop,
  pkrEnv,
  waterDn,
  waterFlow,
  wtrClampAt,
  wtrIsClamp
} from './index.js';

/** The free piece of a pipe between the ends of two fittings, mm: TECEflex — the diameter of the pipe (the room of the pressing tool), PPR — the beads of the two welds. Conditional (MISSING-wa1.md). */
const WTR_GAP = { teceflex: d => d, ppr: () => 10 };
/** The threads of the ports of the elements that have no thread in their data: ½″. */
const WTR_THR0 = '1/2';
/** What joins a pipe to a thread, by the kind of the thread and of the direction of the port: the kinds of the fittings of the series, the first ones first. */
const WTR_JOIN = {
  teceflex: {
    thrf: ['thrm', 'elbowm'],
    thrm: ['thrf', 'elbowf', 'walle'],
    nut: ['thrm', 'elbowm'],
    euro: ['thrm'],
    wall: ['walle', 'elbowf'],
    free: ['thrf', 'elbowf'],
    mf: ['euro']
  },
  ppr: {
    thrf: [],
    thrm: ['pelbowf', 'pwalle'],
    nut: [],
    euro: [],
    wall: ['pwalle', 'pelbowf'],
    free: ['pelbowf'],
    mf: ['pelbowf']
  }
};
/** The words of the pressure lines for the pieces of a sketch that cannot be assembled by their form (routeTree). */
const WTR_WORDS = {
  two: (a, b) => `Линия соединяет два источника: «${a}» и «${b}»`,
  lone: 'доведите её до вывода воды',
  none: 'Линия не присоединена ни к одному выводу',
  nosink: 'доведите её до вывода воды и до источника (коллектор, ввод, стояк)',
  loop: 'Линия замкнута в кольцо: у воды должен быть один путь'
};
/** The six directions for the free pipe port of an elbow on a thread that looks along `dir`: down, up and to the sides. */
function wtrTurns(dir) {
  if (Math.abs(dir[2]) > 0.9)
    return [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0]
    ];
  const l = Math.hypot(dir[0], dir[1]);
  return [
    [0, 0, -1],
    [0, 0, 1],
    [-dir[1] / l, dir[0] / l, 0],
    [dir[1] / l, -dir[0] / l, 0]
  ];
}

/**
 * The description of the series sk ('teceflex' | 'ppr') in the medium med for the solver. S_ — the record of the series (asm-water.js WTR_SER), Y — a function that gives its record of
 * asmSystem, recs — the records of its fittings, ds — the diameters of its pipes, bendR(d) — the least radius of a bend (0 — the pipe is not bent), mate — the id of the system of the other
 * medium of a pair (null — none).
 */
export function wtrRoute(sk, med, { S_, Y, recs, ds, bendR, mate }) {
  const fits = (kind, ok) => recs().filter(m => m.meta.fit === kind && ok(m.meta.d || []));
  const it = m => ({ kind: 'lib', prm: { rec: m.id }, name: m.name });
  const hk = sk === 'ppr' ? 'ppr' : 'pex';
  const kinds =
    sk === 'ppr'
      ? { el: 'pelbow', el45: 'pelbow45', tee: 'ptee', red: 'preducer' }
      : { el: 'elbow', el45: '', tee: 'tee', red: 'reducer' };
  const elb = (k, d) => fits(k, q => q[0] === d && q[1] === d)[0];
  /** The diameters a line may have: those the series has an elbow of. */
  const dns = () => ds().filter(d => elb(kinds.el, d));
  const stop = d => {
    const m = elb(kinds.el, d);
    return m ? Y().kit.ports(Y().kit.make('lib', { prm: { rec: m.id } }))[0].stop : 0;
  };
  const memo = new Map();
  const mem = (k, f) => {
    if (!memo.has(k)) memo.set(k, f());
    return memo.get(k);
  };
  const over = () => WG_INS[med] ?? WG_INS.gvs;
  const D = {
    gravity: false,
    tol: 0.5,
    smin: () => 0,
    smax: 0,
    dl: () => 0,
    words: WTR_WORDS,
    mate,
    /** May the turns be bends of the pipe: the choice «уголок / изгиб» makes sense. */
    turns: sk === 'teceflex',
    lmin: d => mem('l' + d, () => 2 * stop(d) + WTR_GAP[sk](d)),
    over,
    studs: d => d <= 20,
    gap: d => Math.max(holderTop(hk, d), d / 2 + over()),
    pitch: (d, e) =>
      Math.max(
        holderPitch({ mat: S_.mat, d }, { mat: S_.mat, d: e }, 1),
        (d + e) / 2 + over() + (WG_INS[med === 'hvs' ? 'gvs' : 'hvs'] || 0) + 1
      ),
    dns: () => mem('dns', dns),
    dnOf: pd => D.dns().find(d => d >= pd) || null,
    size: (flows, dmin) => waterDn(S_.mat, flows, dmin, D.dns()),
    elbows: d =>
      [
        [90, kinds.el],
        [45, kinds.el45]
      ]
        .map(([ang, k]) => ({ ang, m: k && elb(k, d) }))
        .filter(x => x.m)
        .map(x => ({ ang: x.ang, item: it(x.m) })),
    bend(d, ang) {
      const R = bendR(d);
      if (!R || ang < 0.5 || ang > 150) return null;
      return { item: { kind: 'bend', prm: { d, R, ang } }, leg: R * Math.tan((ang * Math.PI) / 360) };
    },
    /** The tees of the line d with the branch b: the one that gives the diameter thru after it first, then the one that keeps d. */
    tees: (d, b, thru = d) =>
      [...new Set([thru, d])]
        .flatMap(t => fits(kinds.tee, q => q[0] === d && q[1] === b && q[2] === t).slice(0, 1))
        .map(m => ({ ang: 90, level: true, item: it(m) })),
    reducers: (a, b) => (a === b ? [] : D.red(a, b) ? [D.red(a, b).item] : null),
    red: (a, b) =>
      mem(`r${a}-${b}`, () => {
        const m = fits(kinds.red, q => (q[0] === a && q[1] === b) || (q[0] === b && q[1] === a))[0];
        if (!m) return null;
        const ps = Y().kit.ports(Y().kit.make('lib', { prm: { rec: m.id } })),
          p = ps.find(q => q.pd === a),
          q = ps.find(x => x.pd === b);
        return { item: it(m), inn: p.id, out: q.id, len: Math.hypot(...[0, 1, 2].map(k => p.p[k] - q.p[k])) };
      }),
    ends: (port, d) => wtrEnds(sk, Y(), D, port, d, fits, it),
    source: wtrSource,
    flow: wtrPortFlow,
    port: wtrPort,
    nameOf: e => e.name || (FIXK[e.kind] || {}).n || 'Прибор',
    env: skip => wtrEnv(skip),
    finish: a => wtrHold(sk, Y(), a)
  };
  return D;
}
/** What stands in the way on the open level (asm-sewer-route.js pkrEnv), the pipes of the assemblies with their insulation. */
function wtrEnv(skip) {
  const env = pkrEnv(skip),
    ins = new Map();
  for (const a of query('asm')) {
    const m = Math.max(0, ...(a.parts || []).map(p => +p.prm.ins || 0));
    if (m) ins.set(a.id, m);
  }
  for (const c of env.caps) c.r += ins.get(c.id) || 0;
  return env;
}
/** How sure the port x of an element is a source of the medium med: 3 — an inlet of the flat, a boiler (the hot water), 2 — an outlet of a manifold, 1 — a free end of an assembly fed by one of them, 0 — an outlet to a fixture. */
function wtrSource(x, e, med, byId, seen = new Set()) {
  if (!e || seen.has(e.id)) return 0;
  seen.add(e.id);
  if (e.type === 'fix') {
    const K = FIXK[e.kind] || {};
    if (K.src || ((e.kind === 'boiler' || e.kind === 'wheater') && med === 'gvs')) return 3;
    return e.kind === 'manifold' && !/^ввод/i.test(x.raw.n || '') ? 2 : 0;
  }
  if (e.type !== 'asm' || e.view) return e.type === 'asm' ? 3 : 0;
  // an assembly: what it is docked with
  return (e.ext || []).some(q => {
    const o = byId(q.to.ent);
    return o && wtrSource({ raw: { n: wtrPortName(o, q.to.port) } }, o, med, byId, seen) > 0;
  })
    ? 1
    : 0;
}
/** The name of the port `name` of the element e by its rule of names («hvs» — the inlet of a manifold, it has no number). */
const wtrPortName = (e, name) => (e.kind === 'manifold' && !/\d$/.test(name) ? 'ввод' : name);
/** The flow of the outlet x of the element e, l/s (pipe-network.js waterFlow). */
const wtrPortFlow = (x, e) => waterFlow(e);
/** The port x of the sketch (mepm-sketch.js skPorts) with where the pipe really ends: an outlet of a wall has its elbow already — the pipe goes into it. */
function wtrPort(x) {
  // a free port of another assembly says itself what it is
  if (x.raw.inst && x.raw.conn) return { ...x, conn: x.raw.conn, dir: x.raw.dir };
  const q = x.raw.elb;
  return q ? { ...x, conn: q.conn, pd: q.d, dir: q.dir, seat: x.raw.seat } : x;
}
/**
 * How a pipe Ø d of the series joins the port q ({ p, d (outward), dn, ent, port, raw: { conn, thr, kind } }): { list: [{ id, p, d, dn, c, parts, ext, own }] } — the place and the direction
 * the pipe starts at after the fitting, the fitting itself and its docking — or { err, hint }.
 */
function wtrEnds(sk, Y, D, q, d, fits, it) {
  const { conn, thr = WTR_THR0, kind } = q.raw,
    mine = sk === 'ppr' ? ['weld', 'pprp'] : ['press', 'pex', 'pexc'];
  const N = `«${q.n || 'Вывод'}»`;
  if (conn === mine[0]) return { list: [{ id: '', p: q.p, d: q.d, dn: q.dn, c: 0 }] };
  if (['weld', 'press', 'pprp', 'pex', 'pexc'].includes(conn) && !mine.includes(conn))
    return {
      err: `${N}: вывод под трубу ${sk === 'ppr' ? 'PE-Xc' : 'PPR'}, серия эскиза — ${Y.n}`,
      hint: 'выберите в свойствах вывода трубу этой серии или рисуйте эскиз в другой системе'
    };
  const base = `f_${q.ent}_${q.port}`;
  const put = (m, inn, out, to, n, c) => {
    const pt = routePart(Y.kit, it(m), base, inn, q.p, q.d, out, to),
      o = Y.kit.ports(pt).find(x => x.id === out);
    return {
      id: `${m.id}:${n}`,
      p: o.p,
      d: o.d,
      dn: o.pd,
      c,
      parts: [pt],
      ext: [{ part: pt.id, port: inn, to: { ent: q.ent, port: q.port } }],
      own: { part: pt.id, port: out }
    };
  };
  if (mine.includes(conn)) {
    const j = Y.joinOf(q.dn),
      m = j && asmRecOf({ k: 'lib', prm: j.prm });
    return m ? { list: [put(m, 'a', 'b', [0, 0, 1], 0, 0)] } : { err: `${N}: нет муфты Ø${q.dn}`, hint: '' };
  }
  const way = conn !== 'fixw' ? conn : kind === 'manifold' ? 'mf' : Math.abs(q.d[2]) < 0.5 ? 'wall' : 'free';
  const names = WTR_JOIN[sk][way] || [],
    list = [];
  names.forEach((f, fi) => {
    const all = fits(f, ds => ds[0]).filter(m => way === 'mf' || conn === 'fixw' || !m.meta.thr || m.meta.thr === thr);
    // the fitting of the diameter of the line, otherwise the nearest one: a reducer stands in the line then
    const m =
      all.filter(x => x.meta.d[0] === d).sort((a, b) => (b.meta.thr === thr) - (a.meta.thr === thr))[0] ||
      all.slice().sort((a, b) => Math.abs(a.meta.d[0] - d) - Math.abs(b.meta.d[0] - d))[0];
    if (!m) return;
    const c = fi * 60 + (m.meta.d[0] === d ? 0 : 200);
    if (/^(elbow|pelbow|walle|pwalle)/.test(f))
      wtrTurns(q.d).forEach((to, n) => list.push(put(m, 'b', 'a', to, n, c + (n ? 8 : 0))));
    else list.push(put(m, 'b', 'a', [0, 0, 1], 0, c));
  });
  if (list.length) return { list };
  return {
    err: `${N}: в серии ${Y.n} нет фитинга под этот вывод (резьба ${thr}″)`,
    hint: 'поставьте на вывод переходник или уголок вручную и ведите линию от него'
  };
}
/** The least distance from a holder to a fitting, mm: half of the comb (the holder stands on the pipe, not on a fitting). */
const WTR_HOLD_OFF = 40;
/** Under this height over the floor a level pipe stands on it, mm (the rule of asm-water-mep.js wtrClampSeat). */
const WTR_LOW = 300;
/**
 * The holders of the assembly a made by a sketch: on every straight piece of a pipe by the step of the program (pipe-network.js clampStep), where a wall, a slab or the floor holds
 * them; a pipe inside a wall has none. The holders set by hand stay, those put here before are put again. Returns how many stand.
 */
function wtrHold(sk, Y, a) {
  a.parts = a.parts.filter(p => !(wtrIsClamp(p) && p.prm.auto));
  const W = asmW(a),
    o0 = W.inv([0, 0, 0]),
    down = W.inv([0, 0, -1]).map((v, i) => v - o0[i]);
  let n = 0;
  for (const pt of a.parts.slice()) {
    if (pt.k !== 'run' || pt.prm.len < 2 * WTR_HOLD_OFF + 40) continue;
    if (a.parts.some(p => wtrIsClamp(p) && p.prm.host === pt.id)) continue;
    const up = Math.abs(W.vec(pt.r[2])[2]) > 0.7,
      step = clampStep({ type: 'pipe', mat: Y.mat, d: pt.prm.d, sys: Y.med }, up),
      L = pt.prm.len - 2 * WTR_HOLD_OFF,
      k = Math.max(1, Math.ceil(L / step));
    for (let i = 0; i < k; i++) {
      const s = WTR_HOLD_OFF + (L * (i + 0.5)) / k,
        z = W.pt([0, 1, 2].map(q => pt.p[q] + pt.r[2][q] * s))[2];
      // a level pipe low over the floor stands on the floor, however near a wall is
      const o = !up && z > 0 && z < WTR_LOW ? { dir: down } : {};
      const r = wtrClampAt(sk, Y.kit, a, pt.id, s, o);
      // a far wall holds nothing: no long rods
      if (!r.part || !['wall', 'ceil', 'slab'].includes(r.part.prm.kind) || !r.part.prm.direct) continue;
      r.part.id = `c_${pt.id}_${i}`;
      r.part.prm.auto = 1;
      a.parts.push(r.part);
      n++;
    }
  }
  return n;
}
