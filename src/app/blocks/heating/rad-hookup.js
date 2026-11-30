import { libModel, libModelInfo, libModelPut, libModelReady } from '../catalog/model-lib.js';

/**
 * blocks/heating/rad-hookup
 *
 * Hook-up fittings of a radiator from the models of TECE (section «heating», type «radconn» of the model library): the schemes of
 * the connection (side valves, bottom unit, mounting tubes, copper kits, «from the wall» assembly, bypass), the layout of the
 * fittings by the connection ports of their models (each part is mated with the previous one: the ports coincide, the directions
 * are opposite), the connection points T1 / T2 of the radiator, the 3D build from the models and the specification rows.
 * Everything is computed in the local frame of the radiator (x along the wall, y into the room, z up) from the records of the
 * database (no geometry needed); the geometry is loaded only for the 3D build, until then the caller draws the factory valves.
 */


/** Schemes of the hook-up: arm — valves / unit, inl — direction of the inlet of the fitting (h: toward the wall, v: down), run — what is between the fitting and the pipe. */
export const HOOKS = {
  vw: { conn: ['side', 'diag'], arm: 'valves', inl: 'h', run: 'direct', n: 'Вентили, подвод из стены' },
  vf: { conn: ['side', 'diag'], arm: 'valves', inl: 'v', run: 'direct', n: 'Вентили, подвод из пола' },
  vt: { conn: ['side'], arm: 'valves', inl: 'v', run: 'end', n: 'Вентили + монтажные трубки конечные (из пола)' },
  vp: { conn: ['side'], arm: 'valves', inl: 'v', run: 'thru', n: 'Вентили + монтажные трубки проходные (из пола)' },
  bvf: { conn: ['bottom'], arm: 'valves', inl: 'v', run: 'direct', n: 'Два вентиля проходных, подвод из пола' },
  bvw: { conn: ['bottom'], arm: 'valves', inl: 'h', run: 'direct', n: 'Два вентиля угловых, подвод из стены' },
  bu: { conn: ['bottom'], arm: 'unit', inl: 'v', run: 'direct', n: 'Узел проходной 8740435, подвод из пола' },
  bw: { conn: ['bottom'], arm: 'unit', inl: 'h', run: 'direct', n: 'Узел угловой 8740436, подвод из стены' },
  bc: { conn: ['bottom'], arm: 'unit', inl: 'v', run: 'cu', n: 'Узел проходной + патрубки медные 730025' },
  bcv: {
    conn: ['bottom'],
    arm: 'unit',
    inl: 'v',
    run: 'cuv',
    n: 'Узел проходной + патрубки 730010 с напорным вентилем'
  },
  bh: { conn: ['bottom'], arm: 'unit', inl: 'h', run: 'hair', n: 'Узел угловой + узел «Из стены» 714907' }
};
const HK_WALL = [0, -1, 0],
  HK_ROOM = [0, 1, 0],
  HK_DOWN = [0, 0, -1],
  HK_UP = [0, 0, 1];
/** Vector minus. */
const hkNeg = a => a.map(x => -x);
/** Dot product of 3-vectors. */
const hkDot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Difference of 3-vectors. */
const hkSub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** Sum of 3-vectors. */
const hkAdd3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/** 3-vector times a number. */
const hkMul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
/** Cross product of 3-vectors. */
const hkCross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Unit vector (a zero vector stays zero). */
const hkUnit3 = a => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** Right-handed orthonormal basis: the first axis is a, the second lies in the plane of a and b (any perpendicular when b is parallel to a or missing). */
function hkBasis(a, b) {
  const e1 = hkUnit3(a);
  let t = b ? hkSub3(b, hkMul3(e1, hkDot3(b, e1))) : [0, 0, 0];
  if (Math.hypot(...t) < 1e-6) {
    t = Math.abs(e1[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    t = hkSub3(t, hkMul3(e1, hkDot3(t, e1)));
  }
  const e2 = hkUnit3(t);
  return [e1, e2, hkCross3(e1, e2)];
}
/** Rotation (3 rows) taking the model vector m1 exactly to w1 and m2 as close as possible to w2. */
function hkRot(m1, w1, m2, w2) {
  const E = hkBasis(m1, m2),
    F = hkBasis(w1, w2);
  return [0, 1, 2].map(r => [0, 1, 2].map(c => F[0][r] * E[0][c] + F[1][r] * E[1][c] + F[2][r] * E[2][c]));
}
/** Matrix (3 rows) times a vector. */
const hkRot3 = (R, v) => [hkDot3(R[0], v), hkDot3(R[1], v), hkDot3(R[2], v)];
/** The part placed by its port: { art, id, R, t, port(id) → { p, dir } in the frame of the radiator }. */
function hkFit(art, pid, tp, td, m2, w2) {
  const info = libModelInfo('tece-' + art);
  const q = info && info.ports.find(x => x.id === pid);
  if (!q) throw new Error(`rad-hookup: no port ${pid} in tece-${art}`);
  const R = hkRot(q.dir, hkNeg(td), m2, w2);
  const t = hkSub3(tp, hkRot3(R, q.p));
  return {
    art,
    id: 'tece-' + art,
    R,
    t,
    port: id => {
      const o = info.ports.find(x => x.id === id);
      return { p: hkAdd3(hkRot3(R, o.p), t), dir: hkRot3(R, o.dir) };
    }
  };
}
/** Places a pair of ports (50 mm apart) of a part on two targets, trying both orders; returns the part. */
function hkFitPair(art, ids, tg, m2, w2) {
  let best = null;
  for (const o of [ids, [ids[1], ids[0]]]) {
    const a = hkFit(art, o[0], tg[0].p, tg[0].dir, m2, w2);
    const err = Math.hypot(...hkSub3(a.port(o[1]).p, tg[1].p));
    if (!best || err < best.err) best = { a, err };
  }
  return best.a;
}
/** The sockets of the radiator: [supply, return] → { p, dir } (dir — out of the radiator). */
function hkSockets(M, conn) {
  const W = M.W,
    z0 = M.z0,
    y = 40 + M.D / 2;
  if (conn === 'bottom')
    return [
      { p: [W / 2 - 50, y, z0], dir: HK_DOWN },
      { p: [W / 2 - 100, y, z0], dir: HK_DOWN }
    ];
  const zt = z0 + M.H - 50;
  return [
    { p: [W / 2, y, zt], dir: [1, 0, 0] },
    { p: [-W / 2, y, conn === 'diag' ? z0 + 50 : zt], dir: [-1, 0, 0] }
  ];
}
/** The scheme in force: the chosen one when it suits the connection of the radiator, otherwise the default one for it. */
export function hkScheme(c) {
  const conn = c.conn || 'side';
  const k = HOOKS[c.hk] && HOOKS[c.hk].conn.includes(conn) ? c.hk : conn === 'bottom' ? 'bu' : 'vw';
  return { k, ...HOOKS[k], conn };
}
/** Options of the scheme select for a connection: [[key, label]]. */
export function hkOptions(conn) {
  return Object.entries(HOOKS)
    .filter(([, h]) => h.conn.includes(conn))
    .map(([k, h]) => [k, h.n]);
}
/** Articles of the mounting tubes by the pipe Ø (end tubes exist for 16 and 20 only). */
const HK_TUBE = {
  end: { 16: '714016', 20: '714020', 25: '714020' },
  thru: { 16: '715016', 20: '715020', 25: '715222' }
};
/** Whether the scheme takes the Ø of the pipe (mounting tubes). */
export const hkTubes = c => ['end', 'thru'].includes(hkScheme(c).run);
const layMemo = new WeakMap();
/**
 * Layout of the hook-up of a radiator M (radModel): { h, parts: [placed part], T: [{ line: 0|1, p, dir, n, thru }], ok } in the local frame.
 * T are the connection points of the pipes (line 0 — T1, supply; line 1 — T2, return); a layout is kept per the configuration.
 */
export function hkLayout(e, M) {
  const c = M.c,
    key = JSON.stringify([e.kind, c, M.z0, M.W, M.H, M.D]);
  const m = layMemo.get(e);
  if (m && m.key === key) return m.v;
  const v = hkLayout0(M);
  layMemo.set(e, { key, v });
  return v;
}
/** The uncached layout (see hkLayout). */
function hkLayout0(M) {
  const c = M.c,
    h = hkScheme(c),
    S = hkSockets(M, h.conn),
    parts = [],
    T = [];
  const inDir = h.inl === 'h' ? HK_WALL : HK_DOWN;
  const dp = [16, 20, 25].includes(+c.dp) ? +c.dp : 16;
  const add = p => (parts.push(p), p);
  const tport = (line, q, n, thru) => T.push({ line, p: q.p, dir: q.dir, n, thru: !!thru });
  /** End piece 15 × ¾″ EK on a male ¾″ port, then the run to the pipe; returns the port of the pipe. */
  const endPiece = q => add(hkFit('8740439', 'eu', q.p, q.dir)).port('pipe');
  if (h.arm === 'valves') {
    const axis = d => d.findIndex(x => Math.abs(x) > 0.5);
    for (const line of [0, 1]) {
      const sk = S[line];
      const angle = axis(sk.dir) !== axis(inDir);
      const thermo = line === 0 && c.valve !== 'none';
      const art = angle ? (thermo ? '8740432' : '8740434') : thermo ? '8740431' : '8740433';
      const valve = add(
        angle ? hkFit(art, 'out', sk.p, sk.dir, [0, 0, -1], inDir) : hkFit(art, 'out', sk.p, sk.dir, [1, 0, 0], HK_ROOM)
      );
      if (thermo && c.valve === 'thermo') {
        const hp = valve.port('head');
        add(hkFit('8740430', 'seat', hp.p, hp.dir, [0, -1, 0], Math.abs(hp.dir[2]) > 0.5 ? HK_ROOM : HK_UP));
      }
      const vin = valve.port('in');
      const nip = add(hkFit('8740440', 'r', vin.p, vin.dir));
      const pe = endPiece(nip.port('eu'));
      if (h.run === 'direct') tport(line, pe, line ? 'Т2 (обратка), Cu Ø15' : 'Т1 (подача), Cu Ø15');
      else {
        const tube = add(hkFit(HK_TUBE[h.run][dp], 'cu', pe.p, pe.dir, [0, -1, 0], HK_WALL));
        if (h.run === 'end')
          tport(line, tube.port('pex'), `${line ? 'Т2 (обратка)' : 'Т1 (подача)'}, PEX Ø${dp === 25 ? 20 : dp}`);
        else {
          tport(line, tube.port('pexA'), `${line ? 'Т2 (обратка)' : 'Т1 (подача)'}, вход, PEX Ø${dp}`);
          tport(line, tube.port('pexB'), `${line ? 'Т2 (обратка)' : 'Т1 (подача)'}, выход (транзит), PEX Ø${dp}`, true);
        }
      }
    }
  } else {
    const node = add(hkFitPair(h.inl === 'h' ? '8740436' : '8740435', ['rA', 'rB'], S, [0, -1, 0], HK_ROOM));
    const pp = [node.port('pA'), node.port('pB')];
    const nm = line => (line ? 'Т2 (обратка)' : 'Т1 (подача)');
    // the node was fitted by its radiator side: supply is the port that lands on the supply socket
    const sup = Math.hypot(...hkSub3(node.port('rA').p, S[0].p)) < 2 ? 0 : 1;
    const lines = sup === 0 ? [0, 1] : [1, 0]; // line of pA, line of pB
    if (h.run === 'cuv') {
      const kit = add(
        hkFitPair('730010', ['eA', 'eB'], [pp[lines.indexOf(0)], pp[lines.indexOf(1)]], [0, 0, 1], HK_WALL)
      );
      tport(
        0,
        kit.port(Math.hypot(...hkSub3(kit.port('eA').p, pp[lines.indexOf(0)].p)) < 2 ? 'vA' : 'vB'),
        nm(0) + ', Cu Ø15'
      );
      tport(
        1,
        kit.port(Math.hypot(...hkSub3(kit.port('eA').p, pp[lines.indexOf(0)].p)) < 2 ? 'vB' : 'vA'),
        nm(1) + ', Cu Ø15'
      );
    } else {
      const pe = [0, 1].map(line => endPiece(pp[lines.indexOf(line)]));
      if (h.run === 'direct') pe.forEach((q, line) => tport(line, q, nm(line) + ', Cu Ø15'));
      else if (h.run === 'cu') {
        const kit = add(hkFitPair('730025', ['stubA', 'stubB'], pe, [0, 0, 1], HK_WALL));
        const a = Math.hypot(...hkSub3(kit.port('stubA').p, pe[0].p)) < 2;
        tport(0, kit.port(a ? 'riserA' : 'riserB'), nm(0) + ', Cu Ø15');
        tport(1, kit.port(a ? 'riserB' : 'riserA'), nm(1) + ', Cu Ø15');
      } else {
        const hp = add(hkFitPair('714907', ['eA', 'eB'], pe, [0, 0, 1], HK_UP));
        const a = Math.hypot(...hkSub3(hp.port('eA').p, pe[0].p)) < 2;
        // the pipes go into the wall: the connection points are where the pair crosses the face of the wall (y = 0)
        [0, 1].forEach(line => {
          const q = hp.port(line === 0 ? (a ? 'eA' : 'eB') : a ? 'eB' : 'eA');
          tport(line, { p: [q.p[0], 0, q.p[2]], dir: HK_WALL }, nm(line) + ', PEX Ø16 в стене');
        });
      }
    }
  }
  if (c.byp && h.arm === 'unit') {
    const tg = [0, 1].map(l => T.find(t => t.line === l && !t.thru));
    const art = h.run === 'hair' ? '714905' : '714901';
    const horiz = Math.abs(tg[0].dir[1]) > 0.5;
    add(hkFitPair(art, ['pA', 'pB'], tg, [1, 0, 0], horiz ? HK_UP : HK_ROOM));
  }
  return { h, parts, T };
}
/** Whether the models of the hook-up are in the library (database records exist for all parts). */
export function hkAvailable(e, M) {
  try {
    return hkLayout(e, M).parts.every(p => libModelInfo(p.id));
  } catch (err) {
    console.warn('rad-hookup', err);
    return false;
  }
}
/** Keys of readiness of the models of the hook-up (for the 3D key: the radiator is rebuilt when a model arrives). */
export function hkReady(e, M) {
  try {
    return hkLayout(e, M)
      .parts.map(p => (libModelReady(p.id) ? 1 : 0))
      .join('');
  } catch (err) {
    return '';
  }
}
/** Puts the models of the hook-up into the mesh builder (local frame of the radiator); false while a model is not loaded (the factory valves are drawn). */
export function hkBuild(e, M, mb) {
  let L;
  try {
    L = hkLayout(e, M);
  } catch (err) {
    console.warn('rad-hookup', err);
    return false;
  }
  const ms = L.parts.map(p => libModel(p.id));
  if (!L.parts.length || ms.some(m => !m)) return false;
  L.parts.forEach((p, i) => {
    const m = ms[i];
    libModelPut(mb, m, Object.keys(m.parts), (x, y, z) => hkAdd3(hkRot3(p.R, [x, y, z]), p.t));
  });
  return true;
}
/** Rows of the specification of the hook-up: [{ art, name, q }] (article and name of TECE). */
export function hkRows(e, M) {
  const out = new Map();
  for (const p of hkLayout(e, M).parts) {
    const i = libModelInfo(p.id);
    if (!i) continue;
    const r = out.get(p.art) || { art: p.art, name: `TECE ${i.art} ${i.name}`, q: 0 };
    r.q++;
    out.set(p.art, r);
  }
  return [...out.values()];
}

