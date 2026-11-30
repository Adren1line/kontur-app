import { migrate } from '../../../app/migrate.js';
import { opInfo } from '../walls/walls.js';
import { S } from '../../../core/document.js';
import { P, add, dot, mul } from '../../../core/geom.js';

/**
 * blocks/building/openings/windows.js
 *
 * Window configurator model.
 */





/* window configurator */
export const WSYS = [
  { id: 'rehau_blitz', n: 'REHAU Blitz New', d: 60, ch: 3, gmax: 32 },
  { id: 'rehau_thermo', n: 'REHAU Thermo', d: 60, ch: 4, gmax: 32 },
  { id: 'rehau_grazio', n: 'REHAU Grazio', d: 70, ch: 5, gmax: 40 },
  { id: 'rehau_delight', n: 'REHAU Delight', d: 70, ch: 5, gmax: 40 },
  { id: 'rehau_brillant', n: 'REHAU Brillant', d: 70, ch: 5, gmax: 40 },
  { id: 'rehau_intelio', n: 'REHAU Intelio', d: 86, ch: 6, gmax: 52 },
  { id: 'veka_euroline', n: 'VEKA Euroline', d: 58, ch: 3, gmax: 32 },
  { id: 'veka_softline82', n: 'VEKA Softline 82', d: 82, ch: 7, gmax: 52 }
];
export const WGLASS = [
  { id: '4-16-4', n: '4-16-4 · однокамерный', t: 24 },
  { id: '4-10-4-10-4', n: '4-10-4-10-4 · двухкамерный', t: 32 },
  { id: '4-12-4-12-4', n: '4-12-4-12-4 · двухкамерный', t: 36 },
  { id: '4-14-4-14-4', n: '4-14-4-14-4 · двухкамерный', t: 40 },
  { id: '4i-14ar-4-14ar-4i', n: '4И-14Ar-4-14Ar-4И · энергосберегающий', t: 40 },
  { id: '4-18-4-18-4', n: '4-18-4-18-4 · двухкамерный', t: 48 }
];
export const WCOL = [
  ['#f4f5f3', 'Белый'],
  ['#b07a3c', 'Золотой дуб'],
  ['#6d4c33', 'Орех'],
  ['#5a4636', 'Мокко'],
  ['#383e42', 'Антрацит RAL 7016'],
  ['#cbd0cc', 'Светло-серый RAL 7035']
];
export const SASH_T = { fixed: 'Глухая', turn: 'Поворотная', tt: 'Поворотно-откидная', tilt: 'Откидная' };
export const WPRE = {
  single: { n: 'Одностворчатое, поворотно-откидное', cols: [{ r: 1, t: 'tt', hg: 'L', net: true }] },
  double: {
    n: 'Двустворчатое: глухая + П/О',
    cols: [
      { r: 1, t: 'fixed', hg: 'L', net: false },
      { r: 1, t: 'tt', hg: 'R', net: true }
    ]
  },
  double2: {
    n: 'Двустворчатое: поворотная + П/О',
    cols: [
      { r: 1, t: 'turn', hg: 'L', net: false },
      { r: 1, t: 'tt', hg: 'R', net: true }
    ]
  },
  triple: {
    n: 'Трёхстворчатое: П/О + глухая + П/О',
    cols: [
      { r: 1, t: 'tt', hg: 'L', net: true },
      { r: 1.2, t: 'fixed', hg: 'L', net: false },
      { r: 1, t: 'tt', hg: 'R', net: true }
    ]
  },
  fixed: { n: 'Глухое', cols: [{ r: 1, t: 'fixed', hg: 'L', net: false }] }
};
export const SILL_M = {
  pvc: ['ПВХ белый', '#f4f5f3'],
  stone: ['Искусственный камень', '#d9d4ca'],
  wood: ['Дерево (дуб)', '#b48a5c']
};
export const SLOPE_T = { sandwich: 'Сэндвич-панели', plaster: 'Штукатурные', none: 'Без откосов' };
export function defWinCfg(w) {
  const pre = w >= 2200 ? 'triple' : w >= 1100 ? 'double' : 'single';
  return {
    sys: 'rehau_grazio',
    glass: '4-16-4',
    preset: pre,
    cols: JSON.parse(JSON.stringify(WPRE[pre].cols)),
    transom: 0,
    transomT: 'fixed',
    colOut: '#f4f5f3',
    colIn: '#f4f5f3',
    handleCol: '#f4f5f3',
    sill: { on: true, mat: 'pvc', over: 50, side: 50, th: 20 },
    drip: { on: true, over: 40 },
    slopes: 'sandwich',
    inset: null,
    gap: 15,
    door: winDoorDefaults()
  };
}
/** Balcony door in a window (балконный блок): the door goes down to the floor, the window part keeps its sill. */
export function winDoorDefaults() {
  return { on: false, side: 'L', w: 800, ws: 850, t: 'tt', panel: 'glass', net: true, latch: true };
}
export const WDOOR_PANEL = { glass: 'Стеклопакет на всю высоту', half: 'С нижней сэндвич-панелью' };
/** Turns the balcony door on / off keeping the window part where it is: the opening grows down to the floor. */
export function winDoorToggle(e, on) {
  const c = e.cfg;
  const D = c.door || (c.door = winDoorDefaults());
  if (!!D.on === !!on) return;
  if (on) {
    D.ws = Math.max(300, +e.sill || 850);
    e.h = (+e.sill || 0) + +e.h;
    e.sill = 0;
    D.w = Math.min(+D.w || 800, Math.max(600, e.w - 400));
    D.on = true;
  } else {
    e.sill = +D.ws || 850;
    e.h = Math.max(300, +e.h - e.sill);
    D.on = false;
  }
}
/** Rectangles of the opening in wall-local x, z (two for a balcony block: the door part and the window part). */
export function winOpRects(o, s0, s1) {
  const z0 = +o.sill || 0,
    z1 = z0 + +o.h;
  const D = o.type === 'window' && o.cfg && o.cfg.door && o.cfg.door.on ? o.cfg.door : null;
  if (!D) return [{ x0: s0, x1: s1, z0, z1 }];
  const M = winModel(o);
  if (!M) return [{ x0: s0, x1: s1, z0, z1 }];
  const xs = v => s0 + v;
  return [
    { x0: xs(M.door.ox0), x1: xs(M.door.ox1), z0, z1 },
    { x0: xs(M.wx0), x1: xs(M.wx1), z0: z0 + M.ws, z1 }
  ];
}
const wsys = c => WSYS.find(s => s.id === c.sys) || WSYS[2];
const wglass = c => WGLASS.find(g => g.id === c.glass) || WGLASS[0];
export function winModel(e) {
  const I = opInfo(e);
  if (!I) return null;
  const c = e.cfg || defWinCfg(e.w);
  const T = I.w.th,
    W = e.w,
    H = e.h,
    sy = wsys(c),
    P_ = sy.d;
  const sd = e.flip ? -1 : 1,
    u = I.wi.u,
    nI = mul(I.wi.n, sd),
    O = add(I.w.a, mul(u, I.t - W / 2));
  const inset = c.inset != null ? c.inset : Math.max(0, Math.round(T / 3 - P_ / 2));
  const dOut = -T + Math.min(inset, Math.max(0, T - P_)),
    dIn = dOut + P_;
  const f = mul(nI, -1);
  const left = P(-f.y, f.x);
  const leftAtS1 = dot(left, u) > 0;
  const g = c.gap,
    fw = 62,
    mw = 82;
  // balcony block: the door part goes to the floor, the window part keeps its sill; frames join with a coupling profile
  const D = c.door && c.door.on ? c.door : null;
  let wx0 = 0,
    wx1 = W,
    door = null,
    ws = 0;
  if (D) {
    const dw = Math.max(600, Math.min(+D.w || 800, W - 400));
    ws = Math.max(300, Math.min(+D.ws || 850, H - 500));
    const high = (D.side === 'L') === leftAtS1;
    door = high ? { ox0: W - dw, ox1: W } : { ox0: 0, ox1: dw };
    if (high) wx1 = W - dw;
    else wx0 = dw;
    door.fx0 = door.ox0 > 0 ? door.ox0 : g;
    door.fx1 = door.ox1 < W ? door.ox1 : W - g;
    door.fz0 = e.sill;
    door.fz1 = e.sill + H - g;
  }
  const x0 = wx0 > 0 ? wx0 : g,
    x1 = wx1 < W ? wx1 : W - g,
    z0 = e.sill + ws + g,
    z1 = e.sill + H - g;
  const tr = c.transom > 0 ? Math.min(c.transom, (z1 - z0) * 0.6) : 0;
  const ix0 = x0 + fw,
    ix1 = x1 - fw,
    iz0 = z0 + fw,
    iz1 = z1 - fw;
  const mainTop = tr ? iz1 - tr - mw / 2 : iz1;
  const sum = c.cols.reduce((a, k) => a + (+k.r || 1), 0) || 1;
  const avail = ix1 - ix0 - mw * (c.cols.length - 1);
  const secs = [];
  let x = ix0;
  c.cols.forEach((k, i) => {
    const cw = (avail * (+k.r || 1)) / sum;
    secs.push({ x0: x, x1: x + cw, z0: iz0, z1: mainTop, t: k.t, hg: k.hg, net: k.net, i });
    x += cw + mw;
  });
  const mulls = secs.slice(0, -1).map(s => [s.x1, s.x1 + mw]);
  if (tr) secs.push({ x0: ix0, x1: ix1, z0: mainTop + mw, z1: iz1, t: c.transomT, hg: 'B', net: false, i: -1 });
  const frames = [{ x0, x1, z0, z1, part: 'win' }];
  if (door) {
    // door leaf: frame on three sides, a low threshold below
    door.sec = {
      x0: door.fx0 + fw,
      x1: door.fx1 - fw,
      z0: door.fz0 + 40,
      z1: door.fz1 - fw,
      t: D.t === 'turn' ? 'turn' : 'tt',
      hg: D.side === 'R' ? 'R' : 'L',
      net: !!D.net,
      i: 99,
      door: true,
      panel: D.panel
    };
    secs.push(door.sec);
    frames.push({ x0: door.fx0, x1: door.fx1, z0: door.fz0, z1: door.fz1, part: 'door' });
  }
  const Wp = (s, d) => add(add(O, mul(u, s)), mul(nI, T / 2 + d));
  return {
    I,
    c,
    T,
    W,
    H,
    sy,
    P: P_,
    dOut,
    dIn,
    inset,
    x0,
    x1,
    z0,
    z1,
    fw,
    mw,
    secs,
    mulls,
    tr,
    mainTop,
    iz1,
    leftAtS1,
    Wp,
    nI,
    u,
    O,
    gl: wglass(c),
    frames,
    door,
    ws,
    wx0,
    wx1
  };
}
export const hingeAtHigh = (M, s) => (s.hg === 'L' ? M.leftAtS1 : !M.leftAtS1);

migrate.step(() => {
  for (const e of S.ents)
    if (e.type === 'window' && !e.cfg) {
      e.cfg = defWinCfg(e.w);
    }
}, 31);

