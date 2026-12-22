/**
 * blocks/building/openings/curtain-walls.js
 *
 * Aluminium glazing (витражи): stick curtain walls (стоечно-ригельные: стойки, ригели, прижимная планка,
 * декоративная крышка) and frame systems (рамные витражи, тёплые и холодные). The glazing is a window element
 * (type 'window', cfg.kind 'alu') hosted in a wall opening; its grid of fields is set by column widths and row
 * heights. Each field is glass, an opaque spandrel panel, an inserted sash (tilt-and-turn, side-hung, top-hung)
 * or a door (single or double leaf; doors stand in the bottom row). From the grid come the 3D model, the plan
 * symbol, profile lengths, glass units by size, gaskets, connectors, brackets and anchors, door and sash hardware,
 * mounting tapes and the checks (mullion depth for the span, glass size and mass, safety glass near the floor,
 * door sizes).
 *
 * Model coordinates are those of windows.js: s along the wall from the opening start, d across the wall
 * (−T street face … 0 room face), z from the floor of the level.
 */
import { ctx } from '../../../core/env.js';
import { P, add, ang, cross, dot, fmt, fmtNum, mul, sub } from '../../../core/geom.js';
import { MB } from '../../../core/mesh.js';
import { defineTools } from '../../commands/index.js';
import { cGrp, esc, openGroups } from '../../uikit/index.js';
import { fillPoly, hexA, seg, strokePrims } from '../../view2d/index.js';
import { meshGroup } from '../../view3d/index.js';
import { opInfo } from '../walls/walls.js';
import { MUNT_KIND, muntDefaults, muntLayout, muntLen, muntMesh, platePoly } from './glazing-bars.js';
import {
  archLenOf,
  archOf,
  areaXZ,
  boxXZ,
  clipBox,
  insetXZ,
  isRectOutline,
  opOutline,
  perimXZ,
  rectXZ,
  topAtXZ,
  winTopTxt
} from './opening-outline.js';
import { profileRing } from './window-parts.js';
import { defWinCfg } from './windows.js';

/* ---------- catalogues (typical published values; check against the system catalogue before ordering) ---------- */
export const ALU_SYS = {
  alt_f50: {
    n: 'Alutech ALT F50 — стоечно-ригельная, тёплая',
    kind: 'stick',
    face: 50,
    depths: [65, 85, 105, 125, 150, 175, 200, 250],
    gmax: 56,
    door: 'дверь ALT W62 в витраж',
    sash: 'вставная створка ALT W72'
  },
  tp_50300: {
    n: 'Татпроф ТП-50300 — стоечно-ригельная, тёплая',
    kind: 'stick',
    face: 50,
    depths: [60, 80, 100, 120, 150, 180, 220],
    gmax: 50,
    door: 'дверь ТП-62 в витраж',
    sash: 'вставная створка ТП-62'
  },
  schuco_fws50: {
    n: 'Schüco FWS 50 — стоечно-ригельная, тёплая',
    kind: 'stick',
    face: 50,
    depths: [50, 65, 85, 105, 125, 150, 185, 200, 250],
    gmax: 60,
    door: 'дверь Schüco ADS 70 в витраж',
    sash: 'вставная створка Schüco AWS 70'
  },
  alt_w72: {
    n: 'Alutech ALT W72 — рамный витраж, тёплый',
    kind: 'frame',
    face: 62,
    imp: 82,
    d: 72,
    depths: [72],
    gmax: 58,
    door: 'дверь ALT W72',
    sash: 'створка ALT W72'
  },
  alt_c48: {
    n: 'Alutech ALT C48 — рамный, холодный (лоджии, перегородки)',
    kind: 'frame',
    face: 52,
    imp: 72,
    d: 48,
    depths: [48],
    gmax: 32,
    cold: true,
    door: 'дверь ALT C48',
    sash: 'створка ALT C48'
  }
};
/** Allowed mullion span by depth, m (ориентировочно: шаг стоек ~1,2 м, ветровая нагрузка ~0,6 кПа). */
const ALU_SPAN = {
  48: 2.4,
  50: 2.4,
  60: 2.7,
  65: 2.8,
  72: 3.0,
  80: 3.2,
  85: 3.3,
  100: 3.7,
  105: 3.8,
  120: 4.2,
  125: 4.3,
  150: 5.0,
  175: 5.6,
  180: 5.7,
  185: 5.8,
  200: 6.2,
  220: 6.7,
  250: 7.4
};
const ALU_GLASS = [
  { id: '6t-16ar-6ti', n: '6зак-16Ar-6Изак, однокамерный, оба стекла закалённые', t: 28, kg: 30, safe: 2 },
  { id: '6t-16ar-6i', n: '6зак-16Ar-6И, однокамерный, внутреннее не закалённое', t: 28, kg: 30, safe: 1 },
  { id: '442-16ar-6ti', n: '44.2-16Ar-6Изак, триплекс + закалённое', t: 31, kg: 37, safe: 2 },
  { id: '6t-14ar-4-14ar-6ti', n: '6зак-14Ar-4-14Ar-6Изак, двухкамерный', t: 44, kg: 40, safe: 2 },
  { id: '4-16-4', n: '4-16-4, однокамерный (холодные системы)', t: 24, kg: 20, safe: 0 },
  { id: '6t', n: 'Закалённое 6 мм (холодное остекление)', t: 6, kg: 15, safe: 2 }
];
const ALU_CELL = {
  glass: 'Глухое остекление',
  spandrel: 'Непрозрачная вставка (сэндвич / спандрел)',
  tt: 'Створка поворотно-откидная',
  turn: 'Створка поворотная',
  top: 'Створка верхнеподвесная (наружу)',
  door: 'Дверь одностворчатая',
  door2: 'Дверь двустворчатая'
};
const ALU_RAL = [
  ['#383e42', 'Антрацит RAL 7016'],
  ['#1e1e1e', 'Чёрный RAL 9005'],
  ['#f4f5f3', 'Белый RAL 9016'],
  ['#c8cbcc', 'Серебро RAL 9006'],
  ['#7a6a55', 'Бронза (анодирование)'],
  ['#4b4e52', 'Графит RAL 7024']
];
export function aluDefaults(w, h) {
  const nc = Math.max(1, Math.round(w / 1250)),
    door = w >= 1800 && h >= 2200;
  const cells = {};
  for (let i = 0; i < nc; i++) cells[i + ',0'] = { t: 'glass', hg: 'L', open: 'out' };
  if (door) cells[Math.floor(nc / 2) + ',0'] = { t: 'door', hg: 'L', open: 'out' };
  return {
    sys: 'alt_f50',
    depth: 0, // 0 — by the span
    glass: '6t-16ar-6ti',
    cols: Array(nc).fill(0).join(', '),
    rows: door ? '2200, 0' : h > 2400 ? '0, 600' : '0',
    cells,
    colOut: '#383e42',
    colIn: '#383e42',
    spCol: '#4b4e52',
    gap: 15,
    inset: null,
    sill: false,
    drip: true,
    closer: true,
    handle: 'bar',
    hcol: '#c8cbcc'
  };
}
/** Window config of a new aluminium glazing; top — the shape of an arched one (its grid gets a transom on the springing line). */
export function winAluCfg(w, h, top) {
  const cfg = { ...defWinCfg(w), kind: 'alu', alu: aluDefaults(w, h) };
  if (top) aluArchFit({ w, h, shape: top, cfg });
  return cfg;
}
const aluList = (s, total, n0) => {
  const v = String(s ?? '')
    .split(/[;,\s]+/)
    .filter(Boolean)
    .map(x => Math.max(0, parseFloat(x) || 0));
  const a = v.length ? v : Array(n0 || 1).fill(0);
  const fixed = a.reduce((q, x) => q + x, 0),
    nA = a.filter(x => !x).length;
  const auto = nA ? Math.max(100, (total - fixed) / nA) : 0;
  const r = a.map(x => x || auto);
  if (!nA) r[r.length - 1] += total - fixed; // the last field takes the rest
  return r;
};
function aluCell(A, i, j) {
  return (A.cells && A.cells[i + ',' + j]) || { t: 'glass', hg: 'L', open: 'out' };
}
/** Geometry of an aluminium glazing in the model coordinates of windows.js. */
function aluModel(e) {
  const I = opInfo(e);
  if (!I) return null;
  const c = e.cfg,
    A = c.alu || (c.alu = aluDefaults(e.w, e.h));
  const sy = ALU_SYS[A.sys] || ALU_SYS.alt_f50;
  const gl = ALU_GLASS.find(g => g.id === A.glass) || ALU_GLASS[0];
  const T = I.w.th,
    W = e.w,
    H = e.h,
    zb = +e.sill || 0;
  const sd = e.flip ? -1 : 1,
    u = I.wi.u,
    nI = mul(I.wi.n, sd),
    O = add(I.w.a, mul(u, I.t - W / 2));
  const f = mul(nI, -1);
  const leftAtS1 = dot(P(-f.y, f.x), u) > 0;
  const g = +A.gap || 15;
  const stick = sy.kind === 'stick';
  const face = sy.face,
    imp = stick ? sy.face : sy.imp;
  // grid axes: outer profiles flush with the mounting gap
  const ax0 = g + face / 2,
    ax1 = W - g - face / 2,
    az0 = zb + g + face / 2,
    az1 = zb + H - g - face / 2;
  const cw = aluList(A.cols, ax1 - ax0, 1),
    rh = aluList(A.rows, az1 - az0, 1);
  const xs = [ax0],
    zs = [az0];
  for (const v of cw) xs.push(xs[xs.length - 1] + v);
  for (const v of rh) zs.push(zs[zs.length - 1] + v);
  xs[xs.length - 1] = ax1;
  zs[zs.length - 1] = az1;
  const nc = cw.length,
    nr = rh.length;
  // mullion depth by the span between supports (whole height of the glazing)
  const spanM = (H - 2 * g) / 1000;
  const autoD = sy.depths.find(d => (ALU_SPAN[d] || 0) >= spanM) || sy.depths[sy.depths.length - 1];
  const Dm = stick ? (+A.depth > 0 ? +A.depth : autoD) : sy.d;
  const Dt = stick ? Math.max(sy.depths[0], Dm >= 105 ? Dm - 20 : Dm) : sy.d;
  // across the wall: cap — pressure plate — glass — mullion (stick); frame systems: glass in the middle of the frame
  const tot = stick ? 35 + gl.t + 2 + Dm : sy.d;
  const inset = A.inset != null ? +A.inset : Math.max(0, Math.round(T / 3 - tot / 2));
  const dOut = -T + Math.min(inset, Math.max(0, T - tot));
  const dG0 = stick ? dOut + 35 : dOut + (sy.d - gl.t) / 2,
    dG1 = dG0 + gl.t;
  const dM0 = stick ? dG1 + 2 : dOut,
    dIn = stick ? dM0 + Dm : dOut + sy.d;
  const cells = [];
  for (let i = 0; i < nc; i++)
    for (let j = 0; j < nr; j++) {
      const k = aluCell(A, i, j);
      let t = k.t in ALU_CELL ? k.t : 'glass';
      if ((t === 'door' || t === 'door2') && j > 0) t = 'glass';
      const hl = i === 0 ? face / 2 : imp / 2,
        hr = i === nc - 1 ? face / 2 : imp / 2;
      const x0 = xs[i] + hl,
        x1 = xs[i + 1] - hr;
      const door = t === 'door' || t === 'door2';
      const z0 = door ? zb + 12 : zs[j] + (j === 0 ? face / 2 : imp / 2),
        z1 = zs[j + 1] - (j === nr - 1 ? face / 2 : imp / 2);
      cells.push({ i, j, t, x0, x1, z0, z1, hg: k.hg === 'R' ? 'R' : 'L', open: k.open === 'in' ? 'in' : 'out', door });
    }
  // an arched top: the outer profile is bent along the arch, the fields are cut by it; only glass and panels take a shape that is not a rectangle
  const arch = isRectOutline(e) ? null : aluArch(e, g, face);
  if (arch)
    for (const k of cells) {
      const poly = clipBox(arch.inn, { x0: k.x0, x1: k.x1, z0: k.z0, z1: k.z1 });
      if (!poly.length) k.off = true;
      else if (areaXZ(poly) < (k.x1 - k.x0) * (k.z1 - k.z0) - 100) {
        if (k.t !== 'glass' && k.t !== 'spandrel') ((k.was = k.t), (k.t = 'glass'), (k.door = false));
        Object.assign(k, boxXZ(poly), { poly });
      }
    }
  // profile pieces: mullions full height (stick) / outer frame + imposts (frame systems); transoms between mullions
  const mulls = xs.map((x, i) => ({ x, i, w: i === 0 || i === nc ? face : imp, z0: zb + g, z1: zb + H - g }));
  const trans = [];
  for (let j = 0; j <= nr; j++)
    for (let i = 0; i < nc; i++) {
      if (j === 0 && cells.find(q => q.i === i && q.j === 0).door) continue;
      const hl = mulls[i].w / 2,
        hr = mulls[i + 1].w / 2;
      trans.push({ z: zs[j], j, i, x0: xs[i] + hl, x1: xs[i + 1] - hr, w: j === 0 || j === nr ? face : imp });
    }
  if (arch) {
    // straight pieces up to the arch; the piece `bow` stands for the bent profile (drawn as one ring with the side mullions)
    mulls.forEach((m, i) => {
      m.ring = i === 0 || i === nc;
      m.z1 = m.ring ? arch.zs : topAtXZ(arch.inn, m.x);
    });
    for (let i = trans.length - 1; i >= 0; i--) {
      const t = trans[i];
      const q =
        t.j === nr ? [] : clipBox(arch.inn, { x0: t.x0, x1: t.x1, z0: t.z - (t.j ? t.w / 2 : 0), z1: t.z + t.w / 2 });
      if (t.j > 0 && !q.length) trans.splice(i, 1);
      else if (t.j > 0) Object.assign(t, { x0: boxXZ(q).x0, x1: boxXZ(q).x1 });
    }
  }
  const Wp = (s, d) => add(add(O, mul(u, s)), mul(nI, T / 2 + d));
  return {
    arch,
    I,
    c,
    A,
    sy,
    gl,
    T,
    W,
    H,
    zb,
    g,
    stick,
    face,
    imp,
    xs,
    zs,
    nc,
    nr,
    cells,
    mulls,
    trans,
    Dm,
    Dt,
    autoD,
    spanM,
    inset,
    dOut,
    dG0,
    dG1,
    dM0,
    dIn,
    leftAtS1,
    Wp,
    nI,
    u,
    O
  };
}
/** The arch of a curtain wall in the coordinates of its model: outlines of the opening, of the frame outside and inside, the springing line. */
function aluArch(e, g, face) {
  const hole = opOutline(e).map(([x, z]) => [x + e.w / 2, z]);
  const A = archOf(e);
  return {
    ...A,
    hole,
    out: insetXZ(hole, g),
    inn: insetXZ(hole, g + face),
    zs: (+e.sill || 0) + A.straight,
    cx: e.w / 2
  };
}
/** The rows of the grid with a transom on the springing line of the arch, as text («1510, 0»); '0' — no height under it. */
export function aluArchRows(e) {
  const A = archOf(e),
    al = (e.cfg && e.cfg.alu) || {};
  if (!A) return '';
  const r = Math.round(A.straight - (+al.gap || 15) - (ALU_SYS[al.sys] || ALU_SYS.alt_f50).face / 2);
  return r > 400 ? `${r}, 0` : '0';
}
/**
 * The grid of a curtain wall that got an arched top: a transom on the springing line instead of the default rows (rows typed by the user are kept); the
 * default door that no longer fits its row becomes glass.
 * @param {object} e window element with cfg.alu and an arched top
 * @param {string} [was] the rows made for the arch before the change (aluArchRows): they follow it
 */
export function aluArchFit(e, was) {
  const A = archOf(e),
    al = e.cfg && e.cfg.alu;
  if (!A || !al) return;
  const D = aluDefaults(e.w, e.h);
  if (al.rows !== D.rows && al.rows !== '0' && al.rows !== was) return;
  const r = parseFloat(aluArchRows(e)) || 0;
  al.rows = aluArchRows(e);
  if (JSON.stringify(al.cells) === JSON.stringify(D.cells) && r < 2000) al.cells = {};
}
const aluHingeHigh = (M, k) => (k.hg === 'L' ? M.leftAtS1 : !M.leftAtS1);
/** Door closer size by leaf width (EN 1154). */
const aluCloser = w => (w <= 950 ? 'EN 3' : w <= 1100 ? 'EN 4' : w <= 1250 ? 'EN 5' : 'EN 6');
/** Leaves of a door cell: [{ x0, x1, hg }] (a double door splits in the middle, hinges outside). */
function aluLeaves(M, k) {
  const fr = M.stick ? 50 : 0; // door frame inside a stick system
  const x0 = k.x0 + fr,
    x1 = k.x1 - fr;
  if (k.t === 'door2') {
    const xm = (x0 + x1) / 2;
    return [
      { x0, x1: xm, hg: M.leftAtS1 ? 'R' : 'L', hi: false },
      { x0: xm, x1, hg: M.leftAtS1 ? 'L' : 'R', hi: true }
    ];
  }
  return [{ x0, x1, hg: k.hg, hi: aluHingeHigh(M, k) }];
}

/* ---------- 3D ---------- */
export function buildAlu3(e) {
  const M = aluModel(e);
  if (!M) return null;
  const A = M.A,
    z0 = M.I.w.z || 0;
  const P3 = (s, d, z) => {
    const p = M.Wp(s, d);
    return [p.x, p.y, z + z0];
  };
  const mb = MB(P3);
  const cO = A.colOut,
    cI = A.colIn;
  const GC = M.gl.safe === 2 ? '#9fcbe2' : '#a9d6ef';
  const lines = [];
  // mullions and transoms (room side), pressure plates with caps (street side)
  mb.tag(M.stick ? 'Стойки' : 'Рама и импосты');
  // a straight profile of an arched curtain wall ends in the bent one
  const zf = M.zb + M.g,
    zi = M.arch && Math.min(...M.arch.inn.map(p => p[1]));
  // down to the bottom of the frame: there are the lower transoms
  const body = M.arch && M.arch.inn.map(([x, z]) => [x, z < zi + 0.5 ? zf : z]);
  const bar = (x0, d0, z0_, x1, d1, z1, col) => {
    if (!M.arch) return mb.box(x0, d0, z0_, x1, d1, z1, col);
    const q = clipBox(body, { x0, x1, z0: z0_, z1: z1 + (x1 - x0 < z1 - z0_ ? 1e4 : 0) });
    if (q.length) platePoly(mb, q, d0, d1, col);
  };
  if (M.arch) {
    const F = M.arch,
      zb = Math.min(...F.out.map(p => p[1]));
    // the ring of the outer profile without its bottom: there — the lower transoms and the doors
    const po = F.out.map(([x, z]) => [x, z < zb + 0.5 ? zb - M.face : z]);
    const ringOf = (d0, d1, col) =>
      profileRing(
        mb,
        0,
        0,
        0,
        0,
        [
          [0, d0],
          [M.face, d0],
          [M.face, d1],
          [0, d1]
        ],
        col,
        po,
        (p, q) => p[1] < zb && q[1] < zb
      );
    ringOf(M.dM0, M.dIn, cI);
    if (!M.stick) ringOf(M.dOut, M.dM0 + 2, cO);
    else {
      mb.tag('Прижимная планка и декоративная крышка');
      ringOf(M.dOut, M.dG0 - 2, cO);
      mb.tag('Стойки');
    }
  }
  const inner = M.arch ? M.mulls.filter(m => !m.ring) : M.mulls;
  for (const m of inner) {
    bar(m.x - m.w / 2, M.dM0, m.z0, m.x + m.w / 2, M.dIn, m.z1, cI);
    if (!M.stick) bar(m.x - m.w / 2, M.dOut, m.z0, m.x + m.w / 2, M.dM0 + 2, m.z1, cO);
  }
  mb.tag(M.stick ? 'Ригели' : 'Рама и импосты');
  for (const t of M.trans) {
    bar(t.x0, M.dM0, t.z - t.w / 2, t.x1, M.stick ? M.dM0 + M.Dt : M.dIn, t.z + t.w / 2, cI);
    if (!M.stick) bar(t.x0, M.dOut, t.z - t.w / 2, t.x1, M.dM0 + 2, t.z + t.w / 2, cO);
  }
  if (M.stick) {
    mb.tag('Прижимная планка и декоративная крышка');
    for (const m of inner) bar(m.x - m.w / 2, M.dOut, m.z0, m.x + m.w / 2, M.dG0 - 2, m.z1, cO);
    for (const t of M.trans) bar(t.x0, M.dOut + 4, t.z - t.w / 2, t.x1, M.dG0 - 2, t.z + t.w / 2, cO);
  }
  const ring = (a0, a1, b0, b1, w_, da, db, col, bot) => {
    mb.box(a0, da, b0, a1, db, b0 + (bot || w_), col);
    mb.box(a0, da, b1 - w_, a1, db, b1, col);
    mb.box(a0, da, b0 + (bot || w_), a0 + w_, db, b1 - w_, col);
    mb.box(a1 - w_, da, b0 + (bot || w_), a1, db, b1 - w_, col);
  };
  const glass = (x0, x1, za, zb_) => {
    mb.tag('Стеклопакеты');
    mb.box(x0, M.dG0, za, x1, M.dG1, zb_, GC, 0.3);
  };
  const handle = (x, z, dz, dir) => {
    mb.tag('Ручки');
    mb.box(x - 15, M.dIn, z - 40, x + 15, M.dIn + 10, z + 40, A.hcol);
    mb.box(x - 11, M.dIn + 10, z - 120 * dir, x + 11, M.dIn + 26, z, A.hcol);
    void dz;
  };
  for (const k of M.cells) {
    const bite = 12;
    if (k.off) continue;
    if (k.t === 'glass') {
      const m = M.c.munt;
      const bars =
        m && m.on ? muntLayout(k.poly || rectXZ(k.x0, k.x1, k.z0, k.z1), { ...muntDefaults(), ...m }, M.arch) : [];
      muntMesh(mb, bars, m, M.dG0, M.dG1, cO, cI);
    }
    if (k.poly) {
      mb.tag(k.t === 'spandrel' ? 'Непрозрачные вставки' : 'Стеклопакеты');
      const q = insetXZ(k.poly, -bite);
      if (k.t === 'spandrel') platePoly(mb, q, M.dG0, M.dG1, A.spCol);
      else platePoly(mb, q, M.dG0, M.dG1, GC, 0.3);
      continue;
    }
    if (k.t === 'glass') glass(k.x0 - bite, k.x1 + bite, k.z0 - bite, k.z1 + bite);
    else if (k.t === 'spandrel') {
      mb.tag('Непрозрачные вставки');
      mb.box(k.x0 - bite, M.dG0, k.z0 - bite, k.x1 + bite, M.dG1, k.z1 + bite, A.spCol);
    } else if (k.t === 'tt' || k.t === 'turn' || k.t === 'top') {
      // inserted sash: frame + sash ~75 mm visible
      const sw = 75;
      mb.tag('Вставные створки');
      ring(k.x0, k.x1, k.z0, k.z1, sw, M.dG0 - 6, M.dG1 + 40, cI);
      glass(k.x0 + sw, k.x1 - sw, k.z0 + sw, k.z1 - sw);
      const gx0 = k.x0 + sw,
        gx1 = k.x1 - sw,
        gz0 = k.z0 + sw,
        gz1 = k.z1 - sw,
        dl = M.dG1 + 41;
      const hi = aluHingeHigh(M, k);
      if (k.t === 'top') {
        handle((k.x0 + k.x1) / 2, k.z0 + sw / 2, 0, -1);
        lines.push([gx0, dl, gz0, (gx0 + gx1) / 2, dl, gz1], [gx1, dl, gz0, (gx0 + gx1) / 2, dl, gz1]);
      } else {
        handle(hi ? k.x0 + sw / 2 : k.x1 - sw / 2, (k.z0 + k.z1) / 2, 0, 1);
        const hs = hi ? gx1 : gx0,
          fs = hi ? gx0 : gx1;
        lines.push([fs, dl, gz1, hs, dl, (gz0 + gz1) / 2], [fs, dl, gz0, hs, dl, (gz0 + gz1) / 2]);
        if (k.t === 'tt')
          lines.push([gx0, dl, gz1, (gx0 + gx1) / 2, dl, gz0], [gx1, dl, gz1, (gx0 + gx1) / 2, dl, gz0]);
      }
    } else if (k.door) {
      const fr = M.stick ? 50 : 0;
      const d0 = M.dG0 - 8,
        d1 = M.stick ? M.dG1 + 54 : M.dIn;
      mb.tag('Дверь: коробка и порог');
      if (fr) {
        mb.box(k.x0, d0, k.z0, k.x0 + fr, d1, k.z1, cI);
        mb.box(k.x1 - fr, d0, k.z0, k.x1, d1, k.z1, cI);
        mb.box(k.x0 + fr, d0, k.z1 - fr, k.x1 - fr, d1, k.z1, cI);
      }
      mb.box(k.x0, d0, M.zb, k.x1, d1, M.zb + 20, '#9ea4aa');
      for (const L of aluLeaves(M, k)) {
        const top = k.z1 - fr;
        mb.tag('Дверные полотна');
        ring(L.x0 + 2, L.x1 - 2, k.z0 + 8, top - 2, 100, d0 + 4, d1 - 4, cI, 160);
        glass(L.x0 + 102, L.x1 - 102, k.z0 + 168, top - 102);
        // handles: pull bar outside + inside, closer on top (room side), hinges
        const hx = L.hi ? L.x0 + 60 : L.x1 - 60;
        mb.tag('Ручки');
        if (A.handle === 'bar') {
          mb.box(hx - 14, M.dIn + 30, M.zb + 700, hx + 14, M.dIn + 60, M.zb + 1500, A.hcol);
          mb.box(hx - 14, d0 - 60, M.zb + 700, hx + 14, d0 - 30, M.zb + 1500, A.hcol);
          for (const zz of [M.zb + 760, M.zb + 1440]) {
            mb.box(hx - 8, d1 - 4, zz - 8, hx + 8, M.dIn + 30, zz + 8, A.hcol);
            mb.box(hx - 8, d0 - 30, zz - 8, hx + 8, d0 + 4, zz + 8, A.hcol);
          }
        } else {
          mb.box(hx - 16, d1 - 4, M.zb + 1010, hx + 16, d1 + 10, M.zb + 1090, A.hcol);
          mb.box(hx - 16, d1 + 10, M.zb + 1030, L.hi ? hx + 130 : hx - 130, d1 + 26, M.zb + 1060, A.hcol);
        }
        if (A.closer) {
          mb.tag('Доводчик');
          const cx = L.hi ? L.x1 - 260 : L.x0 + 260;
          mb.box(cx - 140, d1, top - 120, cx + 140, d1 + 50, top - 50, '#b9bec4');
        }
        mb.tag('Петли');
        const hgX = L.hi ? L.x1 - 6 : L.x0 + 6;
        for (const zz of [k.z0 + 250, (k.z0 + top) / 2, top - 250])
          mb.box(hgX - 10, d1 - 2, zz - 55, hgX + 10, d1 + 14, zz + 55, '#9ea4aa');
        const dl = d1 + 1,
          gx0 = L.x0 + 102,
          gx1 = L.x1 - 102,
          gz0 = k.z0 + 168,
          gz1 = top - 102;
        const hs = L.hi ? gx1 : gx0,
          fs = L.hi ? gx0 : gx1;
        lines.push([fs, dl, gz1, hs, dl, (gz0 + gz1) / 2], [fs, dl, gz0, hs, dl, (gz0 + gz1) / 2]);
      }
    }
  }
  if (A.sill && M.zb > 100) {
    mb.tag('Подоконник');
    mb.box(-30, M.dIn, M.zb - 20, M.W + 30, 50, M.zb, '#e9e6e0');
  }
  if (A.drip && M.zb > 0) {
    mb.tag('Отлив');
    mb.box(-20, -M.T - 40, M.zb - 2, M.W + 20, M.dOut, M.zb, cO);
  }
  const g = meshGroup(mb.meshes(), { edges: true });
  if (lines.length && typeof THREE !== 'undefined' && THREE.BufferGeometry) {
    const arr = [];
    for (const L of lines) arr.push(...P3(L[0], L[1], L[2]), ...P3(L[3], L[4], L[5]));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    const ls = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x3a3f45 }));
    ls.userData.edge = true;
    if (g && g.add) g.add(ls);
  }
  return g;
}

/* ---------- plan ---------- */
export function drawAluPlan(o, col, ghost) {
  const M = aluModel(o);
  if (!M) return;
  const Wp = M.Wp;
  const R = (s0, s1, d0, d1) => [Wp(s0, d0), Wp(s1, d0), Wp(s1, d1), Wp(s0, d1)];
  const fcol = ghost ? null : hexA(M.A.colIn, 0.95);
  for (const m of M.mulls) {
    fillPoly(R(m.x - m.w / 2, m.x + m.w / 2, M.dM0, M.dIn), fcol, col, 1);
    if (M.stick) fillPoly(R(m.x - m.w / 2, m.x + m.w / 2, M.dOut, M.dG0 - 2), fcol, col, 0.8);
  }
  // fields at the cut height (≈ 1 m above the floor)
  const zc = M.zb + Math.min(1000, M.H / 2);
  for (const k of M.cells) {
    if (k.off || !(zc >= k.z0 - 40 && zc <= k.z1 + 40)) continue;
    if (k.t === 'spandrel') {
      fillPoly(R(k.x0, k.x1, M.dG0, M.dG1), ghost ? null : hexA(M.A.spCol, 0.6), col, 0.8);
      continue;
    }
    seg(Wp(k.x0, M.dG0), Wp(k.x1, M.dG0));
    seg(Wp(k.x0, M.dG1), Wp(k.x1, M.dG1));
    const swing = (x0, x1, hi, out, dd) => {
      const hs = hi ? x1 : x0,
        fs = hi ? x0 : x1,
        w_ = Math.abs(x1 - x0);
      const pv = Wp(hs, dd),
        a = Wp(fs, dd);
      const b = add(pv, mul(M.nI, out ? -w_ : w_));
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 0.7;
      seg(pv, b);
      const a1 = ang(sub(a, pv)),
        a2 = ang(sub(b, pv)),
        ccw = cross(sub(a, pv), sub(b, pv)) > 0;
      strokePrims([{ t: 'a', c: pv, r: w_, a0: ccw ? a1 : a2, a1: ccw ? a2 : a1 }]);
      ctx.restore();
    };
    if (k.door)
      for (const L of aluLeaves(M, k)) swing(L.x0, L.x1, L.hi, k.open === 'out', k.open === 'out' ? M.dOut : M.dIn);
    else if (k.t === 'tt' || k.t === 'turn') swing(k.x0, k.x1, aluHingeHigh(M, k), false, M.dIn);
  }
}

/* ---------- specification ---------- */
const aluKgm = d => Math.round((1.15 + d * 0.0135) * 100) / 100;
export function aluSpec(e, put, opens, wkit) {
  const M = aluModel(e);
  if (!M) return;
  const A = M.A,
    id = e.id,
    sy = M.sy;
  const P_ = (b, k, name, q, u) => {
    if (!q) return;
    put(b, k, { name, u }, r => {
      r.q = Math.round((r.q + q) * 100) / 100;
      r.ids.push(id);
    });
  };
  P_(
    opens,
    'alu' + id,
    `Витраж ${sy.n.split(' — ')[0]} ${M.arch ? 'арочный ' : ''}${fmt(M.W - 2 * M.g)}×${fmt(M.H - 2 * M.g)}, ${M.arch ? winTopTxt(e) + ', ' : ''}${M.nc}×${M.nr} полей (№${id})`,
    1,
    'шт'
  );
  const kit = wkit;
  const Lm = M.mulls.reduce((a, m) => a + (m.z1 - m.z0), 0) / 1000,
    Lt = M.trans.reduce((a, t) => a + (t.x1 - t.x0), 0) / 1000;
  // the bent profile: along the outer edge of the frame
  const Lb = M.arch ? archLenOf(M.arch.out, M.arch.zs) / 1000 : 0;
  P_(
    kit,
    'bow' + A.sys + M.arch?.rTxt,
    `Профиль ${sy.n.split(' — ')[0]} гнутый по арке ${M.arch?.rTxt} (по раме), м`,
    Lb,
    'м'
  );
  if (M.stick) {
    P_(kit, 'm' + A.sys + M.Dm, `Стойка ${sy.n.split(' — ')[0]} 50×${M.Dm}, м (≈ ${aluKgm(M.Dm)} кг/м)`, Lm, 'м');
    P_(kit, 't' + A.sys + M.Dt, `Ригель ${sy.n.split(' — ')[0]} 50×${M.Dt}, м (≈ ${aluKgm(M.Dt)} кг/м)`, Lt, 'м');
    P_(kit, 'pp' + A.sys, 'Прижимной профиль (прижимная планка), м', Lm + Lt + Lb, 'м');
    P_(kit, 'cap' + A.sys, `Декоративная крышка, цвет снаружи, м`, Lm + Lt + Lb, 'м');
    P_(kit, 'iso' + A.sys, 'Термоизолятор (термовставка) под прижимную планку, м', Lm + Lt + Lb, 'м');
    P_(kit, 'con' + A.sys, 'Соединитель ригель — стойка (Т-образный) с крепежом', M.trans.length * 2, 'шт');
    P_(kit, 'scr', 'Саморез крепления прижимной планки (шаг 250 мм)', Math.ceil(((Lm + Lt + Lb) * 1000) / 250), 'шт');
  } else {
    P_(
      kit,
      'fr' + A.sys,
      `Профиль рамы ${sy.n.split(' — ')[0]}, м`,
      M.arch ? (2 * (M.arch.zs - M.zb) + M.W) / 1000 : (2 * (M.W + M.H)) / 1000,
      'м'
    );
    P_(
      kit,
      'imp' + A.sys,
      `Импост ${sy.n.split(' — ')[0]}, м`,
      M.arch
        ? (M.mulls.filter(m => !m.ring).reduce((a, m) => a + m.z1 - m.z0, 0) +
            M.trans.filter(t => t.j > 0).reduce((a, t) => a + t.x1 - t.x0, 0)) /
            1000
        : Math.max(0, Lm - (2 * (M.H - 2 * M.g)) / 1000) + Math.max(0, Lt - (2 * (M.W - 2 * M.g)) / 1000),
      'м'
    );
    P_(kit, 'imc' + A.sys, 'Импостное соединение (механическое) с крепежом', M.trans.length * 2, 'шт');
    P_(kit, 'cor' + A.sys, 'Уголок закладной для рамы (обжим) + клей', 4, 'шт');
  }
  // glass units by size, spandrels
  let gArea = 0,
    gKg = 0,
    nGl = 0,
    sArea = 0,
    gasket = 0;
  for (const k of M.cells) {
    if (k.off) continue;
    const bite = 12;
    if (k.poly) {
      // a field cut by the arch: the unit is made by a template, the size — of its bounding box
      const q = insetXZ(k.poly, -bite),
        b = boxXZ(q),
        a = areaXZ(q) / 1e6;
      gasket += perimXZ(q) / 1000;
      if (k.t === 'spandrel') {
        sArea += a;
        continue;
      }
      const sz = `${Math.round(b.x1 - b.x0)}×${Math.round(b.z1 - b.z0)}`;
      P_(
        kit,
        'gua' + A.glass + sz,
        `Стеклопакет ${M.gl.n.split(',')[0]} по шаблону (под арку), габарит ${sz} мм`,
        1,
        'шт'
      );
      gArea += a;
      gKg += a * M.gl.kg;
      nGl++;
      continue;
    }
    let w = k.x1 - k.x0 + 2 * bite,
      h = k.z1 - k.z0 + 2 * bite;
    if (k.t === 'tt' || k.t === 'turn' || k.t === 'top') {
      w = k.x1 - k.x0 - 2 * 75 + 2 * 14;
      h = k.z1 - k.z0 - 2 * 75 + 2 * 14;
    }
    if (k.door) {
      for (const L of aluLeaves(M, k)) {
        const lw = L.x1 - L.x0 - 204 + 28,
          lh = k.z1 - k.z0 - (M.stick ? 50 : 0) - 270 + 28;
        P_(
          kit,
          'gu' + A.glass + Math.round(lw) + 'x' + Math.round(lh) + 'd',
          `Стеклопакет ${M.gl.n.split(',')[0]} ${Math.round(lw)}×${Math.round(lh)} мм (дверь)`,
          1,
          'шт'
        );
        gArea += (lw * lh) / 1e6;
        gKg += ((lw * lh) / 1e6) * M.gl.kg;
        nGl++;
        gasket += (2 * (lw + lh)) / 1000;
      }
      continue;
    }
    if (k.t === 'spandrel') {
      sArea += (w * h) / 1e6;
      gasket += (2 * (w + h)) / 1000;
      continue;
    }
    P_(
      kit,
      'gu' + A.glass + Math.round(w) + 'x' + Math.round(h),
      `Стеклопакет ${M.gl.n.split(',')[0]} ${Math.round(w)}×${Math.round(h)} мм`,
      1,
      'шт'
    );
    gArea += (w * h) / 1e6;
    gKg += ((w * h) / 1e6) * M.gl.kg;
    nGl++;
    gasket += (2 * (w + h)) / 1000;
  }
  P_(
    kit,
    'gA' + A.glass,
    `Стеклопакеты ${M.gl.n.split(',')[0]}: площадь, м² (≈ ${Math.round(gKg)} кг в витраже №${id})`,
    gArea,
    'м²'
  );
  P_(kit, 'sp', 'Непрозрачная вставка: сэндвич-панель 32 мм / спандрельное стекло, м²', sArea, 'м²');
  P_(kit, 'gk', 'Уплотнитель EPDM наружный + внутренний, м', gasket * 2, 'м');
  const mu = c => (c.munt && c.munt.on ? { ...muntDefaults(), ...c.munt } : null);
  const mc = mu(M.c);
  if (mc)
    P_(
      kit,
      'munt' + mc.kind + mc.w,
      `Раскладка ${mc.w} мм, ${MUNT_KIND[mc.kind].toLowerCase()}, м`,
      M.cells
        .filter(k => !k.off && k.t === 'glass')
        .reduce((a, k) => a + muntLen(muntLayout(k.poly || rectXZ(k.x0, k.x1, k.z0, k.z1), mc, M.arch)), 0),
      'м'
    );
  P_(kit, 'gb', 'Подкладки под стеклопакет: опорные (2) + дистанционные (4)', nGl * 6, 'шт');
  // sashes and doors
  for (const k of M.cells) {
    const w = Math.round(k.x1 - k.x0),
      h = Math.round(k.z1 - k.z0);
    if (k.t === 'tt' || k.t === 'turn')
      P_(
        kit,
        'sash' + k.t + w + 'x' + h,
        `${sy.sash}, ${k.t === 'tt' ? 'поворотно-откидная' : 'поворотная'} ${w}×${h} + фурнитура (петли, ножницы, запоры, ручка)`,
        1,
        'шт'
      );
    if (k.t === 'top')
      P_(
        kit,
        'sasht' + w + 'x' + h,
        `${sy.sash}, верхнеподвесная наружу ${w}×${h} + петли скрытые, ограничитель-ножницы, ручка`,
        1,
        'шт'
      );
    if (k.door) {
      const Ls = aluLeaves(M, k);
      P_(
        kit,
        'door' + k.t + w + 'x' + h,
        `${sy.door}: ${k.t === 'door2' ? 'двустворчатая' : 'одностворчатая'} ${w}×${h}, открывание ${k.open === 'out' ? 'наружу' : 'внутрь'}`,
        1,
        'шт'
      );
      for (const L of Ls) {
        const lw = L.x1 - L.x0,
          mass = ((lw * h) / 1e6) * M.gl.kg + ((2 * (lw + h)) / 1000) * 2.4;
        P_(
          kit,
          'dh' + (h > 2300 || mass > 100 ? 4 : 3),
          'Петля дверная накладная роликовая, алюминиевые системы',
          h > 2300 || mass > 100 ? 4 : 3,
          'шт'
        );
        if (A.closer) P_(kit, 'dc' + aluCloser(lw), `Доводчик дверной ${aluCloser(lw)} со скользящей тягой`, 1, 'шт');
        P_(kit, 'dl', 'Ограничитель открывания двери', 1, 'шт');
      }
      P_(kit, 'dk', 'Замок дверной с защёлкой (бэксет 30–35) + ответная планка', 1, 'шт');
      P_(kit, 'dcy', 'Цилиндр ключ / вертушок', 1, 'шт');
      if (k.t === 'door2') P_(kit, 'dsh', 'Шпингалеты торцевые для пассивной створки', 2, 'шт');
      P_(
        kit,
        'dhd' + A.handle,
        A.handle === 'bar' ? 'Ручка-скоба двусторонняя 800 мм (пара)' : 'Нажимной гарнитур дверной (пара ручек)',
        Ls.length === 2 && A.handle === 'bar' ? 2 : 1,
        'шт'
      );
      P_(kit, 'dth', 'Порог алюминиевый с терморазрывом, м', w / 1000, 'м');
      P_(kit, 'das', 'Автоматический выпадающий порог (уплотнитель)', Ls.length, 'шт');
    }
  }
  // mounting
  const per = M.arch ? perimXZ(M.arch.hole) / 1000 : (2 * (M.W + M.H)) / 1000;
  const nM = M.mulls.length;
  if (M.stick) {
    P_(kit, 'br', 'Кронштейн крепления стойки к основанию (неподвижный / подвижный)', nM * 2, 'шт');
    P_(kit, 'an', 'Анкерный болт / клиновой анкер М10 для кронштейнов', nM * 4, 'шт');
  } else P_(kit, 'fa', 'Анкерная пластина / рамный дюбель (шаг ≤ 700 мм)', Math.ceil((per * 1000) / 700) + 4, 'шт');
  P_(wkit, 'psul', 'Лента ПСУЛ (предварительно сжатая) для монтажного шва, м', per, 'м');
  P_(wkit, 'vap', 'Пароизоляционная лента внутренняя, м', per, 'м');
  P_(wkit, 'wnd', 'Диффузионная (гидро-ветрозащитная) лента наружная, м', per, 'м');
  P_(wkit, 'foam', 'Пена монтажная (баллон на ~4 м шва)', Math.ceil(per / 4), 'шт');
  if (A.drip && M.zb > 0) P_(wkit, 'dripA', 'Отлив витража, окрашенный в цвет профиля, м', (M.W + 40) / 1000, 'м');
}

/* ---------- checks ---------- */
export function aluChecks(e) {
  const M = aluModel(e);
  if (!M) return [];
  const out = [];
  const W = (l, m) => out.push([l, m]);
  if (M.stick && (ALU_SPAN[M.Dm] || 0) < M.spanM)
    W(
      'bad',
      `Стойка ${M.Dm} мм не держит пролёт ${M.spanM.toFixed(2).replace('.', ',')} м — нужна глубина ≥ ${M.autoD} мм (ориентировочно, проверить расчётом на ветер).`
    );
  if (!M.stick && M.spanM > (ALU_SPAN[M.sy.d] || 2.6))
    W(
      'warn',
      `Рамный витраж высотой ${M.spanM.toFixed(2).replace('.', ',')} м — у рамной системы мала жёсткость, возьмите стоечно-ригельную или усиление импостов.`
    );
  if (M.gl.t > M.sy.gmax) W('bad', `Стеклопакет ${M.gl.t} мм толще, чем принимает система (до ${M.sy.gmax} мм).`);
  if (M.sy.cold && M.gl.t > 24) W('info', 'Холодная система: тёплые стеклопакеты в ней не дают теплового эффекта.');
  for (const k of M.cells) {
    if (k.off) continue;
    const w = k.x1 - k.x0,
      h = k.z1 - k.z0,
      A = k.poly ? areaXZ(k.poly) / 1e6 : (w * h) / 1e6;
    const nm = `Поле ${k.i + 1}×${k.j + 1}`;
    if (k.was)
      W(
        'warn',
        `${nm}: заходит на арку — створка и дверь бывают только в прямоугольном поле, построено глухое остекление. Поставьте ригель на пяте арки.`
      );
    if (k.t === 'glass' || k.t === 'spandrel') {
      if (k.t === 'glass' && (A > 7 || A * M.gl.kg > 250))
        W(
          'warn',
          `${nm}: стеклопакет ${Math.round(w)}×${Math.round(h)} (${fmtNum(A, 1)} м², ≈ ${Math.round(A * M.gl.kg)} кг) — крупноформат: монтаж вакуумными присосками, проверьте предельный размер у производителя.`
        );
      if (Math.max(w, h) > 6000)
        W('bad', `${nm}: сторона ${Math.round(Math.max(w, h))} мм больше максимального формата стекла (6000).`);
    }
    if ((k.t === 'tt' || k.t === 'turn') && (w > 1400 || h > 2400 || w < 400))
      W('warn', `${nm}: створка ${Math.round(w)}×${Math.round(h)} — обычно до 1400×2400 по фурнитуре.`);
    if (k.t === 'top' && (w > 2000 || h > 1600))
      W('warn', `${nm}: верхнеподвесная створка ${Math.round(w)}×${Math.round(h)} — обычно до 2000×1600.`);
    if (k.door) {
      for (const L of aluLeaves(M, k)) {
        const lw = L.x1 - L.x0;
        if (lw < 700)
          W(
            'warn',
            `${nm}: дверное полотно ${Math.round(lw)} мм — уже 700 неудобно проходить (для путей эвакуации ≥ 800).`
          );
        if (lw > 1200)
          W(
            'warn',
            `${nm}: дверное полотно ${Math.round(lw)} мм шире 1200 — тяжело для петель, сделайте двустворчатую.`
          );
      }
      if (h > 2600)
        W(
          'warn',
          `${nm}: дверь высотой ${Math.round(h)} мм — выше 2600 нужен усиленный профиль и 4 петли; лучше фрамуга над дверью.`
        );
    }
    // glazing low above the floor: safety glass on the room side
    const low = k.door || (k.t !== 'spandrel' && k.z0 < M.zb + 800);
    if (low && M.gl.safe < 2)
      W(
        'warn',
        `${nm}: остекление ниже 0,8 м от пола / в двери — нужно безопасное стекло с обеих сторон (закалённое или триплекс).`
      );
  }
  if (M.zb === 0 && !M.cells.some(k => k.door) && M.H > 2200)
    W('info', 'Витраж в пол без двери — проверьте, нужен ли выход (терраса, балкон).');
  return out;
}

/* ---------- panel ---------- */
export function aluPanel(e) {
  const M = aluModel(e);
  if (!M) return '';
  const A = M.A;
  const cS_ = (path, opts, v) =>
    `<select data-c="${path}">${opts.map(([a, b]) => `<option value="${a}" ${String(a) === String(v) ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>`;
  const row = (l, v) => `<dt>${l}</dt><dd>${v}</dd>`;
  if (!aluPanel.once) {
    aluPanel.once = true;
    for (const g of ['Система витража', 'Сетка полей', 'Заполнение полей', 'Проверки витража']) openGroups.add(g);
  }
  const grp = (t, s, body) => cGrp(t, s, body);
  const num = (p, v) => `<input type="number" data-c="${p}" data-ct="n" value="${v}">`;
  const txt = (p, v) => `<input type="text" data-c="${p}" value="${esc(String(v))}">`;
  const chk = (p, v) => `<input type="checkbox" data-c="${p}" data-ct="b" ${v ? 'checked' : ''}>`;
  const colSel = (p, v) => cS_(p, ALU_RAL, v);
  let h = grp(
    'Система витража',
    M.sy.n.split(' — ')[0],
    row(
      'Профильная система',
      cS_(
        'alu.sys',
        Object.entries(ALU_SYS).map(([k, v]) => [k, v.n]),
        A.sys
      )
    ) +
      (M.stick
        ? row(
            'Глубина стойки',
            cS_(
              'alu.depth',
              [
                [0, `авто по пролёту (${M.autoD} мм)`],
                ...M.sy.depths.map(d => [d, `${d} мм · до ${String(ALU_SPAN[d] || '?').replace('.', ',')} м`])
              ],
              +A.depth || 0
            )
          ) + row('Ригель', `50×${M.Dt} мм`)
        : row('Рама / импост', `${M.sy.face} / ${M.sy.imp} мм, глубина ${M.sy.d}`)) +
      row(
        'Стеклопакет',
        cS_(
          'alu.glass',
          ALU_GLASS.map(g => [g.id, `${g.n} · ${g.t} мм`]),
          A.glass
        )
      ) +
      row('Монтажный зазор', num('alu.gap', A.gap)) +
      row(
        'Монтажная глубина от улицы',
        `<input type="number" data-c="alu.inset" data-ct="n" value="${Math.round(M.inset)}">`
      )
  );
  h += grp(
    'Сетка полей',
    `${M.nc}×${M.nr}`,
    row('Ширины колонн, мм (0 — авто)', txt('alu.cols', A.cols)) +
      row('Высоты рядов снизу, мм (0 — авто)', txt('alu.rows', A.rows)) +
      `<dt></dt><dd class="hint">Через запятую, по осям профилей. Сейчас: колонны ${M.xs
        .slice(1)
        .map((x, i) => Math.round(x - M.xs[i]))
        .join(' · ')}; ряды ${M.zs
        .slice(1)
        .map((z, i) => Math.round(z - M.zs[i]))
        .join(' · ')}. Двери — только в нижнем ряду.</dd>`
  );
  // field grid, top row first
  let grid = `<div class="cwgrid" style="--nc:${M.nc}">`;
  for (let j = M.nr - 1; j >= 0; j--)
    for (let i = 0; i < M.nc; i++) {
      const k = aluCell(A, i, j);
      const p = `alu.cells.${i},${j}`;
      if (!A.cells[i + ',' + j]) A.cells[i + ',' + j] = { t: 'glass', hg: 'L', open: 'out' };
      const opts = Object.entries(ALU_CELL).filter(([t]) => j === 0 || !t.startsWith('door'));
      const op = k.t === 'door' || k.t === 'door2' || k.t === 'tt' || k.t === 'turn';
      grid += `<div class="cwcell">${cS_(p + '.t', opts, k.t)}${
        op
          ? (k.t !== 'door2'
              ? cS_(
                  p + '.hg',
                  [
                    ['L', 'петли слева'],
                    ['R', 'петли справа']
                  ],
                  k.hg
                )
              : '') +
            (k.t.startsWith('door')
              ? cS_(
                  p + '.open',
                  [
                    ['out', 'наружу'],
                    ['in', 'внутрь']
                  ],
                  k.open
                )
              : '')
          : ''
      }</div>`;
    }
  grid += '</div>';
  h += grp('Заполнение полей', 'верхний ряд сверху', grid);
  h += grp(
    'Цвет и фурнитура',
    '',
    row('Профиль снаружи', colSel('alu.colOut', A.colOut)) +
      row('Профиль внутри', colSel('alu.colIn', A.colIn)) +
      row('Непрозрачные вставки', colSel('alu.spCol', A.spCol)) +
      row(
        'Ручки дверей',
        cS_(
          'alu.handle',
          [
            ['bar', 'ручка-скоба'],
            ['lever', 'нажимной гарнитур']
          ],
          A.handle
        )
      ) +
      row('Цвет ручек', colSel('alu.hcol', A.hcol)) +
      row('Доводчики', chk('alu.closer', A.closer)) +
      row('Отлив', chk('alu.drip', A.drip)) +
      row('Подоконник', chk('alu.sill', A.sill)) +
      row('Улица с другой стороны', `<input type="checkbox" data-f2="flip" ${e.flip ? 'checked' : ''}>`)
  );
  const ck = aluChecks(e);
  h += grp(
    'Проверки витража',
    ck.length ? ck.length + '' : '✓',
    ck.map(([l, m]) => `<dt></dt><dd class="${l}">${esc(m)}</dd>`).join('') || row('Пролёт, стекло, двери', '✓')
  );
  return h;
}

defineTools({
  vitrage: {
    title: 'Витраж алюминиевый · ВИТРАЖ',
    icon: '<path d="M2.5 3h15v14h-15z"/><path d="M7.5 3v14M12.5 3v14M2.5 11h15"/><path d="M9 17v-5.5h2V17" opacity=".7"/>',
    help: 'Витраж: щелчок на стене — проём в пол на ширину [Ширина]; в свойствах — система, сетка полей, двери, створки, стеклопакет.'
  },
  winarch: {
    title: 'Окно арочное · ОКНОАРКА',
    icon: '<path d="M4 17.5V10a6 6 0 0 1 12 0v7.5z"/><path d="M4 10h12M10 10v7.5M10 10L5.8 5.8M10 10l4.2-4.2"/>',
    help: 'Окно с арочным верхом: щелчок на стене. Форма (полуциркульная, лучковая, трёхцентровая, эллиптическая, стрельчатая), стрела, импост на пяте и раскладка — в свойствах.'
  },
  vitrarch: {
    title: 'Витраж арочный · ВИТРАЖАРКА',
    icon: '<path d="M2.5 17.5V10a7.5 7.5 0 0 1 15 0v7.5z"/><path d="M2.5 10h15M7.5 3v14.5M12.5 3v14.5"/>',
    help: 'Алюминиевый витраж с арочным верхом: щелчок на стене. Форма и стрела, сетка полей и раскладка — в свойствах.'
  }
});
