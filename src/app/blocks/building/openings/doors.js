import { migrate } from '../../../app/migrate.js';
import { getProf } from '../walls/profiles.js';
import { opInfo } from '../walls/walls.js';
import { S } from '../../../core/document.js';
import { D2R } from '../../../core/env.js';
import { add, mul } from '../../../core/geom.js';

/**
 * blocks/building/openings/doors.js
 *
 * Door configurator model (leaves, frames, hardware), entry doors.
 */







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
  const T = I.w.th,
    W = e.w,
    H = e.h;
  const sd = e.flip ? -1 : 1,
    u = I.wi.u,
    nA = mul(I.wi.n, sd),
    O = add(I.w.a, mul(u, I.t - W / 2));
  const mir = c.mode === 'hidden' && c.flushSide === 'opposite';
  const Dm = d => (mir ? -T - d : d);
  const fr = getProf(c.frame.prof, 'frame'),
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
  if (c.casing.a) {
    const cp = getProf(c.casing.prof, 'casing'),
      Wn = cp.an.W || [0, 0];
    casA = { prof: cp, pts: cp.pts.map(p => [p[0] - Wn[0] + Cx, p[1] - Wn[1]]) };
  }
  if (c.casing.b) {
    const cp = getProf(c.casing.prof, 'casing'),
      Wn = cp.an.W || [0, 0];
    casB = { prof: cp, pts: cp.pts.map(p => [p[0] - Wn[0] + bx, -T - (p[1] - Wn[1])]) };
  }
  const span = W - 2 * Lx,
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
      leaves.push({ sa: Lx, sb: Lx + wa, hs: Lx, dir: 1, act: true });
      leaves.push({ sa: W - Lx - wb, sb: W - Lx, hs: W - Lx, dir: -1, act: false });
    } else {
      leaves.push({ sa: W - Lx - wa, sb: W - Lx, hs: W - Lx, dir: -1, act: true });
      leaves.push({ sa: Lx, sb: Lx + wb, hs: Lx, dir: 1, act: false });
    }
  } else leaves.push({ sa: Lx, sb: W - Lx, hs: hS0 ? Lx : W - Lx, dir: hS0 ? 1 : -1, act: true });
  leaves.forEach(l => {
    l.w = l.sb - l.sa;
    l.dlo = dlo;
    l.dhi = dhi;
    l.dp = dhi;
  });
  const Wp = (s, d) => add(add(O, mul(u, s)), mul(nA, T / 2 + d));
  return { I, c, T, W, H, u, nA, O, Wp, Dm, frPts, ext, casA, casB, leaves, Lx, Ly, Cx, Ex, span, th, zb, zt, fr, mir };
}
export function leafRot(l, s, d, a) {
  const r = a * l.dir * D2R,
    ds = s - l.hs,
    dd = d - l.dp;
  return [l.hs + ds * Math.cos(r) - dd * Math.sin(r), l.dp + ds * Math.sin(r) + dd * Math.cos(r)];
}
export const leafSize = e => {
  const M = doorModel(e);
  return M ? { w: M.span, h: M.zt - M.zb } : null;
};
export function setLeafSize(e, lw, lh) {
  const M = doorModel(e);
  if (!M) return;
  if (lw > 0) e.w = Math.round(lw + 2 * M.Lx);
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
  lm.tag('Панель снаружи');
  lm.box(sa + 4, dlo - 6, z0 + 4, sb - 4, dlo, z1 - 4, en.outCol);
  lm.tag('Панель изнутри');
  lm.box(sa + 4, dhi, z0 + 4, sb - 4, dhi + 10, z1 - 4, en.inCol);
  if (l.act) {
    const free = l.dir > 0 ? sb : sa,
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
      [30, 0],
      [30, -24],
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

