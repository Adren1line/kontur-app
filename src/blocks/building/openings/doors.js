/**
 * blocks/building/openings/doors.js
 *
 * Door configurator model (leaves, frames, hardware), entry doors.
 */
import { migrate } from '../../../app/migrate.js';
import { S } from '../../../core/document.js';
import { D2R } from '../../../core/env.js';
import { add, mul } from '../../../core/geom.js';
import { getProf } from '../walls/profiles.js';
import { computeType, typeOf } from '../walls/wall-types.js';
import { coreRangeT, opInfo } from '../walls/walls.js';
import { frameForHinges, hingeClear } from './hinge-mill.js';

/* door configurator */
export const HINGE_T = {
  card: 'Карточные накладные',
  butterfly: 'Бабочки (без врезки)',
  barrel: 'Ввертные',
  hidden: 'Скрытые 3D'
};
export const HANDLE_T = {
  rosette: 'На розетке',
  norose: 'Без розетки (скрытая)',
  knob: 'Кноб',
  plate: 'На планке',
  pull: 'Скоба',
  flush: 'Утопленная',
  none: 'Без ручки'
};
export const LOCK_T = {
  magnetic: 'Магнитная защёлка',
  latch: 'Механическая защёлка',
  wc: 'Сантехническая завёртка',
  cyl: 'Замок с цилиндром',
  none: 'Без замка'
};
export const STOP_T = { floor: 'Напольный', wall: 'Настенный', hidden: 'Скрытый (в полотне)', none: 'Без стопора' };
export const GLASS_T = { none: 'Глухое', center: 'Со стеклом по центру', full: 'Остеклённое' };
export const DCOL = [
  ['#e8e2d6', 'Белёный дуб'],
  ['#f7fbf5', 'Белая эмаль — RAL 9016'],
  ['#e3d9c6', 'Жемчужно-белая — RAL 1013'],
  ['#cfd3cd', 'Папирус — RAL 9018'],
  ['#b48a5c', 'Дуб натуральный'],
  ['#6e5238', 'Орех'],
  ['#474a50', 'Графит — RAL 7024'],
  ['#1c1c1c', 'Чёрная — RAL 9011']
];
export const MCOL = [
  ['#c9cdd1', 'Хром'],
  ['#a9adb0', 'Нержавеющая сталь, сатин'],
  ['#b7b2a6', 'Никель брашированный'],
  ['#1c1c1c', 'Чёрный матовый — RAL 9011'],
  ['#c2a35a', 'Латунь'],
  ['#8a6a43', 'Бронза'],
  ['#4a4c4f', 'Графит'],
  ['#f7fbf5', 'Белый — RAL 9016']
];
export function defDoorCfg(mode) {
  const c = {
    mode: 'normal',
    open: 0,
    flushSide: 'swing',
    leaf: {
      count: 1,
      split: 0.6,
      th: 40,
      color: '#e8e2d6',
      glass: 'none',
      gapFloor: 8,
      paint: false,
      style: 'flat',
      panels: 2,
      lines: 4,
      glassK: 'matte',
      grid: '1x1',
      edge: 'none'
    },
    frame: { prof: 'fr_std', color: '#e8e2d6', gap: 10 },
    ext: { on: true, prof: 'ext_10', color: '#e8e2d6' },
    casing: { a: true, b: true, prof: 'cas_flat', color: '#e8e2d6', join: '45' },
    hinges: { type: 'card', count: 2, top: 250, bottom: 250, color: '#a9adb0' },
    handle: { type: 'rosette', series: 'round', h: 1000, color: '#1c1c1c' },
    lock: { type: 'magnetic' },
    stop: { type: 'floor', color: '#a9adb0' },
    closer: { type: 'none', color: '#a9adb0' }
  };
  if (mode === 'hidden') applyDoorMode(c, 'hidden');
  return c;
}
export function applyDoorMode(c, m) {
  c.mode = m;
  if (!c.entry) c.entry = defEntry();
  if (m === 'entry') {
    c.frame.prof = 'fr_steel';
    c.frame.color = '#3a3f45';
    c.leaf.th = 80;
    c.leaf.color = '#3a3f45';
    c.leaf.paint = false;
    c.leaf.glass = 'none';
    c.leaf.count = c.leaf.count || 1;
    c.casing.a = false;
    c.casing.b = true;
    c.ext.on = true;
    c.hinges.type = 'barrel';
    c.hinges.count = 3;
    c.handle.type = 'plate';
    c.lock.type = 'cyl';
    c.stop.type = 'none';
    c.leaf.gapFloor = 20;
    c.flushSide = 'swing';
    return;
  }
  if (m === 'hidden') {
    c.frame.prof = 'fr_hid';
    c.frame.color = '#c3c8ce';
    c.casing.a = false;
    c.casing.b = false;
    c.ext.on = false;
    c.hinges.type = 'hidden';
    c.hinges.count = Math.max(c.hinges.count, 3);
    c.leaf.paint = true;
    c.leaf.glass = 'none';
    if (c.handle.type === 'plate') c.handle.type = 'rosette';
  } else {
    c.frame.prof = 'fr_std';
    c.frame.color = c.leaf.color;
    c.casing.a = true;
    c.casing.b = true;
    c.ext.on = true;
    if (c.hinges.type === 'hidden') c.hinges.type = 'card';
    c.hinges.count = Math.min(c.hinges.count, 3);
    c.leaf.paint = false;
    c.flushSide = 'swing';
  }
}
export function doorModel(e) {
  const I = opInfo(e);
  if (!I) return null;
  const c = e.cfg || defDoorCfg();
  const W = e.w,
    H = e.h;
  const sd = e.flip ? -1 : 1,
    u = I.wi.u,
    nA = mul(I.wi.n, sd),
    O = add(I.w.a, mul(u, I.t - W / 2));
  // the seat of the frame across a composite wall «основа + нарост» (ws2): 'face' — in the finished face of the wall
  // (the plane of the build-up), 'core' — in the base (masonry): the frame, the extension and the casings live in the
  // thickness of the base, the build-up in front of them is a reveal as deep as the build-up (no casing on that side)
  const seat = doorSeat(e, I.w);
  const T = I.w.th - seat.a - seat.b;
  const mir = c.mode === 'hidden' && c.flushSide === 'opposite';
  const Dm = d => (mir ? -T - d : d);
  // the jamb thickened under concealed hinges (hinge-mill.js): the plan, the 3D and the drawings take the same profile
  const fr = frameForHinges(getProf(c.frame.prof, 'frame'), c),
    B = fr.an.B || [0, 0],
    g = c.frame.gap || 0;
  const rel = (p, a) => [p[0] - a[0], p[1] - a[1]];
  const frPts = fr.pts.map(p => {
    const q = rel(p, B);
    return [q[0] + g, q[1]];
  });
  const L = rel(fr.an.L || [20, 0], B),
    Lx = L[0] + g,
    Ly = L[1];
  const E = rel(fr.an.E || fr.pts[fr.pts.length - 1], B),
    Ex = E[0] + g,
    Ey = E[1];
  const Cx = rel(fr.an.C || [0, 0], B)[0] + g;
  let ext = null,
    casA = null,
    casB = null,
    bx = Ex;
  if (c.ext.on) {
    const xp = getProf(c.ext.prof, 'ext'),
      F = xp.an.F || [0, 0],
      C2 = xp.an.C || [0, -100];
    const target = Ey + T,
      natural = F[1] - C2[1];
    if (target > 2) {
      const delta = target - natural,
        midY = (F[1] + C2[1]) / 2;
      ext = {
        prof: xp,
        width: target,
        pts: xp.pts.map(p => {
          let y = p[1];
          if (y <= midY) y -= delta;
          return [p[0] - F[0] + Ex, y - F[1] + Ey];
        })
      };
      bx = C2[0] - F[0] + Ex;
    }
  }
  if (c.casing.a && seat.a < 0.5) {
    const cp = getProf(c.casing.prof, 'casing'),
      Wn = cp.an.W || [0, 0];
    casA = { prof: cp, pts: cp.pts.map(p => [p[0] - Wn[0] + Cx, p[1] - Wn[1]]) };
  }
  if (c.casing.b && seat.b < 0.5) {
    const cp = getProf(c.casing.prof, 'casing'),
      Wn = cp.an.W || [0, 0];
    casB = { prof: cp, pts: cp.pts.map(p => [p[0] - Wn[0] + bx, -T - (p[1] - Wn[1])]) };
  }
  // concealed hinges: the leaf stands further from the jamb on their side (each leaf of a double door from its own jamb)
  const hc = hingeClear(c, frPts, Lx);
  const span = W - 2 * Lx - hc * (c.leaf.count === 2 ? 2 : 1),
    th = c.leaf.th,
    hS0 = !e.hand;
  const zb = c.leaf.gapFloor,
    zt = H - Lx;
  const d0 = Dm(Ly),
    d1 = Dm(Ly - th),
    dlo = Math.min(d0, d1),
    dhi = Math.max(d0, d1);
  const leaves = [];
  if (c.leaf.count === 2) {
    const wa = span * c.leaf.split - 1.5,
      wb = span - wa - 3;
    if (hS0) {
      leaves.push({ sa: Lx + hc, sb: Lx + hc + wa, hs: Lx + hc, dir: 1, act: true });
      leaves.push({ sa: W - Lx - hc - wb, sb: W - Lx - hc, hs: W - Lx - hc, dir: -1, act: false });
    } else {
      leaves.push({ sa: W - Lx - hc - wa, sb: W - Lx - hc, hs: W - Lx - hc, dir: -1, act: true });
      leaves.push({ sa: Lx + hc, sb: Lx + hc + wb, hs: Lx + hc, dir: 1, act: false });
    }
  } else if (hS0) leaves.push({ sa: Lx + hc, sb: W - Lx, hs: Lx + hc, dir: 1, act: true });
  else leaves.push({ sa: Lx, sb: W - Lx - hc, hs: W - Lx - hc, dir: -1, act: true });
  leaves.forEach(l => {
    l.w = l.sb - l.sa;
    l.dlo = dlo;
    l.dhi = dhi;
    l.dp = dhi;
  });
  const rb = frameRebate(frPts, Lx, Ly);
  if (rb && th > rb.depth - 0.5) leaves.forEach(l => leafStep(l, rb, { W, H, Lx, Ly, th, Dm }));
  // the plan section of every leaf (view2d draws it turned by leafRot)
  for (const l of leaves) l.outline = leafOutline(l);
  const Wp = (s, d) => add(add(O, mul(u, s)), mul(nA, I.w.th / 2 - seat.a + d));
  return {
    ...{ I, c, T, W, H, u, nA, O, Wp, Dm, frPts, ext, casA, casB, leaves, Lx, Ly, Cx, Ex, span, th, zb, zt, fr, mir },
    seat
  };
}
/**
 * Where the frame of a door sits across its wall: the depths of the build-ups in front of the frame (`a` — on the
 * side the door opens to) and behind it (`b`), mm. Zero on both sides unless the door is seated in the base
 * (`cfg.seat === 'core'`) of a composite wall «основа + нарост».
 * @param {object} e door
 * @param {object} w its wall
 * @returns {{a:number,b:number,comp:boolean}} comp — the wall is a composite one (the choice makes sense)
 */
function doorSeat(e, w) {
  const t = typeOf(w);
  const comp = !!(t && computeType(t).info.comp);
  if (!comp || !e.cfg || e.cfg.seat !== 'core') return { a: 0, b: 0, comp };
  const cr = coreRangeT(t, w.th);
  // a wedge wall / a levelling build-up: the depths of the build-ups at the place of the door (opInfo)
  const p = w.__seat ? Math.max(0, w.__seat.p) : Math.max(0, w.th / 2 - cr.y1),
    n = w.__seat ? Math.max(0, w.__seat.n) : Math.max(0, cr.y0 + w.th / 2);
  return e.flip ? { a: n, b: p, comp } : { a: p, b: n, comp };
}
/** Clearances of a stepped (entry) leaf in the rabbet of a steel frame, mm: the lip back to the stop face (the seal
 * contour is squeezed there) and the body of the leaf to the stop edge. Owner's rule 3–4 mm; the section:
 * «База знаний Контур/20 Монтаж и нормы/Входная стальная дверь — сечение притвора.md». */
export const ENTRY_GAP = { seal: 4, body: 4 };
/**
 * The rabbet of a frame from its section (frame points already shifted by the installation gap): the inner corner of
 * the stop — the vertex beyond the leaf anchor nearest the leaf face. depth = how deep the leaf may go into the rabbet.
 * @param {number[][]} frPts frame section [s, depth], depth 0 at the face, negative into the wall
 * @param {number} Lx leaf edge (s) @param {number} Ly leaf face (depth)
 * @returns {{x:number, y:number, depth:number}|null}
 */
function frameRebate(frPts, Lx, Ly) {
  let R = null;
  for (const p of frPts) {
    if (p[0] <= Lx + 0.5 || p[1] > Ly + 0.01) continue;
    if (!R || p[1] > R[1] + 0.01 || (Math.abs(p[1] - R[1]) <= 0.01 && p[0] < R[0])) R = p;
  }
  return R && Ly - R[1] > 1 ? { x: R[0], y: R[1], depth: Ly - R[1] } : null;
}
/**
 * A leaf thicker than the rabbet (steel entry leaf 80 in a rabbet 24): the lip (притвор) of the leaf lies in the rabbet,
 * the body stands in the clear opening between the stops. Sets `l.st` = { d0 face, d1 lip back, ba, bb body edges, zt
 * body top }: the body edges at the frame keep ENTRY_GAP.body to the stop edge, the free edge is pulled in so that its far
 * corner swings inside the arc of the stop corner (no clash at any angle 0–90°).
 * @param {object} l leaf of doorModel @param {{x:number,y:number,depth:number}} rb frameRebate
 * @param {{W:number,H:number,Lx:number,Ly:number,th:number,Dm:Function}} m
 */
function leafStep(l, rb, m) {
  const lip = Math.max(2, rb.depth - ENTRY_GAP.seal);
  // at the jamb: the usual edge of the leaf or the edge moved by the gap of concealed hinges (hingeClear)
  const atA = l.sa - m.Lx < 5,
    atB = m.W - m.Lx - l.sb < 5;
  let ba = atA ? rb.x + ENTRY_GAP.body : l.sa,
    bb = atB ? m.W - rb.x - ENTRY_GAP.body : l.sb;
  const dFar = m.Dm(m.Ly - m.th),
    dStop = m.Dm(rb.y);
  // the free edge at the frame: the far corner of the body must stay inside the arc of the stop corner
  const freeAtFrame = l.dir > 0 ? atB : atA;
  if (freeAtFrame) {
    const sStop = l.dir > 0 ? m.W - rb.x : rb.x;
    const rS = Math.hypot(sStop - l.hs, dStop - l.dp) - 1;
    const ds = Math.sqrt(Math.max(0, rS * rS - (dFar - l.dp) ** 2));
    if (l.dir > 0) bb = Math.min(bb, l.hs + ds);
    else ba = Math.max(ba, l.hs - ds);
  }
  l.st = { d0: m.Dm(m.Ly), d1: m.Dm(m.Ly - lip), ba, bb, zt: m.H - rb.x - ENTRY_GAP.body };
}
/**
 * Plan section of a leaf, closed outline [[s, d], …] in door coordinates: a rectangle, or the step of the lip.
 * @param {object} l leaf of doorModel @returns {number[][]}
 */
export function leafOutline(l) {
  const { sa, sb, dlo, dhi, st } = l;
  if (!st)
    return [
      [sa, dlo],
      [sb, dlo],
      [sb, dhi],
      [sa, dhi]
    ];
  const dF = st.d0 === dhi ? dlo : dhi;
  return [
    [sa, st.d0],
    [sb, st.d0],
    [sb, st.d1],
    [st.bb, st.d1],
    [st.bb, dF],
    [st.ba, dF],
    [st.ba, st.d1],
    [sa, st.d1]
  ];
}
/**
 * Width of the leaf at a depth: the whole leaf in the lip, the body behind it.
 * @param {object} l leaf of doorModel @param {number} d depth (door coordinates) @returns {number[]} [sa, sb]
 */
export function leafSpanAt(l, d) {
  const st = l.st;
  if (!st) return [l.sa, l.sb];
  const lo = Math.min(st.d0, st.d1),
    hi = Math.max(st.d0, st.d1);
  return d >= lo - 1e-6 && d <= hi + 1e-6 ? [l.sa, l.sb] : [st.ba, st.bb];
}
/**
 * The free edge of a leaf where the lock face plate stands (the body edge of a stepped leaf) and the middle depth of
 * the lock there.
 * @param {object} l leaf of doorModel @returns {{s:number, mid:number}}
 */
export function leafFree(l) {
  const st = l.st;
  if (!st) return { s: l.dir > 0 ? l.sb : l.sa, mid: (l.dlo + l.dhi) / 2 };
  const dF = st.d0 === l.dhi ? l.dlo : l.dhi;
  return { s: l.dir > 0 ? st.bb : st.ba, mid: (dF + st.d1) / 2 };
}
/**
 * A point (s, d) of a leaf turned by its angle a° round the hinge edge; in 3D a leaf on concealed hinges also goes by the
 * shift of their scissor (`l.hw.shiftAt(a)`, door-models.js doorHwPlan) — every part of the leaf, its hardware and its closer alike.
 */
export function leafRot(l, s, d, a) {
  const r = a * l.dir * D2R,
    ds = s - l.hs,
    dd = d - l.dp;
  const q = [l.hs + ds * Math.cos(r) - dd * Math.sin(r), l.dp + ds * Math.sin(r) + dd * Math.cos(r)];
  const k = l.hw && l.hw.shiftAt ? l.hw.shiftAt(a) : null;
  return k ? [q[0] + k[0], q[1] + k[1]] : q;
}
export const leafSize = e => {
  const M = doorModel(e);
  return M ? { w: M.span, h: M.zt - M.zb } : null;
};
export function setLeafSize(e, lw, lh) {
  const M = doorModel(e);
  if (!M) return;
  if (lw > 0) e.w = Math.round(lw + e.w - M.span);
  if (lh > 0) e.h = Math.round(lh + M.zb + M.Lx);
}

/* ---------- entry doors ---------- */
export const setTimeout0 = f => {
  try {
    f();
  } catch (err) {
    console.error(err);
  }
};
export function defEntry() {
  return {
    outFin: 'Порошковое напыление',
    inFin: 'МДФ-панель 10 мм',
    outCol: '#3a3f45',
    inCol: '#e8e2d6',
    insul: 'минвата',
    seal: 2,
    locks: 2,
    peep: true,
    thr: true
  };
}
export function entryLeaf(lm, mb, l, M, c) {
  const en = c.entry || defEntry();
  const { sa, sb, dlo, dhi } = l,
    z1 = M.zt,
    z0 = M.zb;
  // the panel on the body side of a stepped leaf covers the body only (it must not run into the stops of the frame)
  const st = l.st,
    oa = st && st.d0 === dhi ? st.ba : sa,
    ob = st && st.d0 === dhi ? st.bb : sb,
    oz = st && st.d0 === dhi ? st.zt : z1;
  lm.tag('Панель снаружи');
  lm.box(oa + 4, dlo - 6, z0 + 4, ob - 4, dlo, oz - 4, en.outCol);
  lm.tag('Панель изнутри');
  lm.box(sa + 4, dhi, z0 + 4, sb - 4, dhi + 10, z1 - 4, en.inCol);
  if (l.act) {
    const free = leafFree(l).s,
      hx = free - l.dir * 62,
      col = c.handle.color;
    // lock escutcheons with the cylinder face and the keyway; the main lock is the one on the handle plate
    lm.tag('Замки');
    const zs = en.locks > 1 ? [c.handle.h + 280] : [];
    for (const z of zs)
      for (const [df, sg] of [
        [dlo - 6, -1],
        [dhi + 10, 1]
      ]) {
        lm.sweep(
          [
            [hx, df, z],
            [hx, df + sg * 5, z]
          ],
          25,
          col,
          40
        );
        lm.sweep(
          [
            [hx, df + sg * 5, z],
            [hx, df + sg * 8, z]
          ],
          21,
          col,
          40
        );
        lm.sweep(
          [
            [hx, df + sg * 8, z],
            [hx, df + sg * 10.5, z]
          ],
          8.6,
          '#b8bcc0',
          24
        );
        lm.lod('n');
        lm.box(
          hx - 1.3,
          Math.min(df + sg * 10.5, df + sg * 10.9),
          z - 6.5,
          hx + 1.3,
          Math.max(df + sg * 10.5, df + sg * 10.9),
          z + 3,
          '#1c1d1f'
        );
        lm.lod('');
      }
    if (en.peep) {
      lm.tag('Глазок');
      const px = (sa + sb) / 2;
      lm.sweep(
        [
          [px, dlo - 6, 1500],
          [px, dlo - 10, 1500]
        ],
        13,
        col,
        28
      );
      lm.sweep(
        [
          [px, dhi + 10, 1500],
          [px, dhi + 15, 1500]
        ],
        15,
        col,
        28
      );
      lm.lod('n');
      lm.sweep(
        [
          [px, dlo - 10, 1500],
          [px, dlo - 10.6, 1500]
        ],
        6,
        '#3d5a6c',
        20
      );
      lm.sweep(
        [
          [px, dhi + 15, 1500],
          [px, dhi + 15.6, 1500]
        ],
        8,
        '#3d5a6c',
        20
      );
      lm.lod('');
    }
  }
}
export function entryFrame(mb, M, c) {
  const en = c.entry || defEntry();
  if (!en.thr) return;
  mb.tag('Порог');
  const d0 = M.Dm(0),
    d1 = M.Dm(-Math.min(M.T, 90));
  mb.box(0, Math.min(d0, d1), 0, M.W, Math.max(d0, d1), 18, '#5e6670');
}
export function frSteel() {
  return {
    id: 'fr_steel',
    kind: 'frame',
    name: 'Коробка стальная гнутая 2 мм, 90 мм',
    color: '#3a3f45',
    pts: [
      [0, 0],
      [27, 0],
      [27, -24],
      [52, -24],
      [52, -90],
      [0, -90]
    ],
    an: { B: [0, 0], L: [31, 0], E: [26, -90], C: [22, 0] }
  };
}

migrate.step(() => {
  for (const e of S.ents) if (e.type === 'door' && !e.cfg) e.cfg = defDoorCfg();
}, 30);
migrate.step(() => {
  for (const e of S.ents) if (e.type === 'door' && e.cfg && !e.cfg.entry) e.cfg.entry = defEntry();
}, 61);
