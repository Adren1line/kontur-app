/**
 * blocks/furniture/cabinets
 *
 * Case furniture: parts of an LDSP carcass with sizes and edging, hardware, 3D.
 */
import { migrate } from '../../app/migrate.js';
import { S, ensureLayer, view } from '../../core/document.js';
import { closedSegs } from '../../core/entity-geometry.js';
import { C, D2R, TAU, ctx } from '../../core/env.js';
import { add, ang, dist, inPoly, mul, polar, sub } from '../../core/geom.js';
import { addEnt, changed } from '../../core/history.js';
import { MB } from '../../core/mesh.js';
import { XT } from '../../core/xt.js';
import { heldZ, spanTop } from '../building/slabs/z-limit.js';
import { defineTools, placeOnWall } from '../commands/index.js';
import { LP, devF, xfLocal } from '../routing/index.js';
import { cR, esc, log, xGroups, xRows } from '../uikit/index.js';
import { captionBox, drawEnt, pathPoly, w2s } from '../view2d/index.js';
import { meshGroup } from '../view3d/index.js';
import { dr3Box, dr3Cut, dr3FrontBores, dr3Handle, dr3HandleSpots, dr3Screws } from './drill-3d.js';
import { drBores, drRows, drillUnit } from './drilling.js';
import { openFurnDraw } from './furniture-drawings.js';
import {
  HW_BOX_UP,
  HW_DMP,
  HW_DOPEN,
  HW_RUN_UP,
  HW_TIP,
  HW_TIPPOS,
  hwBoxFrontNote,
  hwCupPockets,
  hwDoorDamperRows,
  hwDoorMotion,
  hwDrawerExtra,
  hwDrawerLabel,
  hwDrawerOpen,
  hwDrawerOpenRows,
  hwHingeBlocks,
  hwHingePick,
  hwHingeStripAt,
  hwHingeZs,
  hwLegsPut,
  hwPutDamper,
  hwPutHinges,
  hwPutRunners,
  hwPutServoBase,
  hwPutServoDrive,
  hwPutTipBm,
  hwPutTipOn,
  hwReady,
  hwRodPut,
  hwRunnerModel,
  hwServoWatts,
  hwTipBmPick,
  hwTipOnAdapterRow,
  hwTipOnOn,
  hwTipOnPose,
  hwTipPos
} from './hw-models.js';
import { oa3Action, oa3Attach, oa3Btns } from './open-anim-3d.js';
import { oaRotZ, oaShift, oaStep, oaTravel } from './open-anim.js';
import { partsMesh } from './parts-editor.js';
import { openSheetEditor, sheetChecks, sheetHardware, sheetParts, sheetPreset } from './sheet-furniture.js';
import { SF_FIX, sfFix, sfPut, sfRows, sfThickNote } from './shelf-ecc.js';

/* корпусная мебель: корпус из ЛДСП (боковины, крыша/дно, перегородки, полки, задняя стенка, цоколь), фасады, ящики;
   деталировка с размерами и кромкой — основа для будущего раскроя; фурнитура Blum (CLIP top, TIP-ON, LEGRABOX/TANDEMBOX) и Häfele
   local: x вдоль ширины (0…w), y от стены (0) к фасаду (d), z вверх */
export var CBK = {
  wardrobe: 'Шкаф распашной',
  shelf: 'Стеллаж открытый',
  commode: 'Комод с ящиками',
  tvst: 'Тумба ТВ',
  bedside: 'Тумба прикроватная',
  custom: 'Свой корпус',
  sheet: 'Своё изделие из листов (детали, фурнитура)'
};
var CBFILL = { shelves: 'полки', drawers: 'ящики', rod: 'штанга + полка', open: 'открытые полки' };
var CBH = { push: 'без ручек (Blum TIP-ON)', bar: 'ручка-скоба', gola: 'профиль Gola', knob: 'кнопка' };
export var BLUM_DR = {
  legrabox: 'Blum LEGRABOX pure',
  tandembox: 'Blum TANDEMBOX antaro',
  merivobox: 'Blum MERIVOBOX'
};
export function cbDefaults(k) {
  const D =
    {
      wardrobe: { w: 1200, h: 2300, d: 600, sec: 2, fills: ['rod', 'shelves'], nf: [0, 5], doors: true, plinth: 80 },
      shelf: { w: 900, h: 2000, d: 350, sec: 2, fills: ['open', 'open'], nf: [5, 5], doors: false, plinth: 0 },
      commode: { w: 900, h: 850, d: 450, sec: 1, fills: ['drawers'], nf: [4], doors: false, plinth: 60 },
      tvst: {
        w: 1800,
        h: 450,
        d: 420,
        sec: 3,
        fills: ['drawers', 'open', 'drawers'],
        nf: [2, 1, 2],
        doors: false,
        plinth: 0,
        legs: true
      },
      bedside: { w: 450, h: 450, d: 400, sec: 1, fills: ['drawers'], nf: [2], doors: false, plinth: 0, legs: true },
      custom: { w: 800, h: 1600, d: 450, sec: 1, fills: ['shelves'], nf: [3], doors: true, plinth: 80 },
      sheet: {
        w: 1600,
        h: 450,
        d: 400,
        sec: 1,
        fills: ['open'],
        nf: [0],
        doors: false,
        plinth: 0,
        own: true,
        hinge: 'clip110'
      }
    }[k] || {};
  return { kind: k, t: 16, col: '#efece6', fcol: '#d8c3a5', back: 'hdf', handle: 'push', drawer: 'legrabox', ...D };
}
export const BLUM_NL = d => {
  const nl = [270, 300, 350, 400, 450, 500, 550, 600, 650];
  return nl.filter(x => x <= d - 20).pop() || 270;
};
/** Hinges by the door height (Blum chart): up to 900 — 2, 1600 — 3, 2000 — 4, 2400 — 5. */
export function hingeCount(h) {
  return h <= 900 ? 2 : h <= 1600 ? 3 : h <= 2000 ? 4 : h <= 2400 ? 5 : 6;
}
/** Hinges of a door h × w: by height and by mass (≈ 6 kg on a pair, then +1 per 4 kg) — the larger. */
export function hingesFor(h, w, kgm2 = 13) {
  const m = ((h * w) / 1e6) * kgm2;
  return Math.max(hingeCount(h), m > 6 ? 2 + Math.ceil((m - 6) / 4) : 2);
}
// parts: every part also carries its box in local coordinates for 3D (so the model is exactly the деталировка)
export function cabParts(c) {
  if (c.own) {
    if (!Array.isArray(c.parts)) c.parts = sheetPreset('tv', c);
    return sheetParts(c);
  }
  const t = +c.t || 16,
    w = +c.w,
    h = +c.h,
    d = +c.d,
    pl = +c.plinth || 0,
    lg = c.legs ? 100 : 0;
  const P_ = [];
  const add_ = (name, L, W, box, edge, mat, qty = 1, grp = 'Корпус', hinge) =>
    P_.push({
      name,
      L: Math.round(L),
      W: Math.round(W),
      t: mat === 'hdf' ? 3 : mat === 'front' ? 18 : t,
      mat: mat || 'ldsp',
      edge: edge || '',
      box,
      qty,
      grp,
      hinge
    });
  const z0 = pl + lg;
  const inH = h - z0 - 2 * t;
  const sec = Math.max(1, c.sec | 0);
  const inW = w - 2 * t - (sec - 1) * t;
  const sw = inW / sec;
  const front = c.doors || (c.fills || []).includes('drawers');
  const dIn = d - (c.back === 'hdf' ? 0 : 0) - (front ? 0 : 0);
  add_('Боковина', h - lg, d, [0, 0, lg, t, d, h], 'Д1 2 мм');
  add_('Боковина', h - lg, d, [w - t, 0, lg, w, d, h], 'Д1 2 мм');
  add_('Крыша', w - 2 * t, d, [t, 0, h - t, w - t, d, h], 'Д1 2 мм');
  add_('Дно', w - 2 * t, d, [t, 0, z0, w - t, d, z0 + t], 'Д1 2 мм');
  if (pl) {
    add_('Цоколь', w - 2 * t, pl, [t, d - 60 - t, lg, w - t, d - 60, z0], 'Д1 0,4 мм');
    add_('Цоколь задний (царга)', w - 2 * t, pl, [t, 40, lg, w - t, 40 + t, z0], '');
  }
  for (let i = 1; i < sec; i++) {
    const x = t + i * sw + (i - 1) * t;
    add_('Перегородка', inH, d - (c.doors ? 2 : 0), [x, 0, z0 + t, x + t, d - (c.doors ? 2 : 0), h - t], 'Д1 2 мм');
  }
  if (c.back !== 'none') add_('Задняя стенка ХДФ 3 мм', h - z0 - 4, w - 4, [2, -3, z0 + 2, w - 2, 0, h - 2], '', 'hdf');
  const fills = c.fills || [],
    nf = c.nf || [];
  const fr = [];
  for (let s = 0; s < sec; s++) {
    const x0 = t + s * (sw + t),
      x1 = x0 + sw;
    const f = fills[s] || 'shelves',
      n = Math.max(0, nf[s] | 0);
    if (f === 'shelves' || f === 'open') {
      for (let i = 1; i <= n; i++) {
        const z = z0 + t + (inH * i) / (n + 1) - t / 2;
        add_(
          'Полка',
          sw - 2,
          d - (c.doors ? 22 : 20),
          [x0 + 1, 0, z, x1 - 1, d - (c.doors ? 22 : 20), z + t],
          'Д1 2 мм'
        );
      }
    }
    if (f === 'rod') {
      const z = h - t - 380;
      add_('Полка над штангой', sw - 2, d - 22, [x0 + 1, 0, z, x1 - 1, d - 22, z + t], 'Д1 2 мм');
      fr.push({ kind: 'rod', x0, x1, z: z - 70, d });
    }
    if (f === 'drawers' && n) {
      const H_ = (h - z0 - 2) / n;
      for (let i = 0; i < n; i++) {
        const fz0 = z0 + 1 + i * H_,
          fz1 = fz0 + H_ - 3;
        const NL = BLUM_NL(d - (c.doors ? 0 : 0));
        const LW = sw;
        const bh = Math.min(186, Math.max(90, H_ - 60), H_ - 22);
        add_(
          'Дно ящика ЛДСП 16 (размер по формуле Blum, уточнить)',
          NL - 10,
          LW - (c.drawer === 'legrabox' ? 35 : c.drawer === 'tandembox' ? 75 : 42),
          [x0 + 20, d - NL - 2, fz0 + HW_BOX_UP, x1 - 20, d - 12, fz0 + HW_BOX_UP + 16],
          '',
          null,
          1,
          'Ящики'
        );
        add_(
          'Задняя стенка ящика ЛДСП 16',
          LW - (c.drawer === 'legrabox' ? 38 : 87),
          bh - 30,
          [x0 + 25, d - NL - 2, fz0 + HW_BOX_UP + 16, x1 - 25, d - NL + 14, fz0 + HW_BOX_UP + bh - 14],
          '',
          null,
          1,
          'Ящики'
        );
        fr.push({
          kind: 'drawer',
          x0: sec > 1 ? x0 - t / 2 + 1.5 : 1.5,
          x1: sec > 1 ? x1 + t / 2 - 1.5 : w - 1.5,
          z0: fz0,
          z1: fz1,
          NL,
          bh,
          sec: s
        });
      }
    }
  }
  if (c.doors) {
    const n = Math.max(1, sec);
    const fwd = (w - 3 * (n - 1) - 3) / n;
    for (let i = 0; i < n; i++) {
      if ((fills[i] || '') === 'drawers') continue;
      const x0 = 1.5 + i * (fwd + 3);
      fr.push({ kind: 'door', x0, x1: x0 + fwd, z0: z0 + 1.5, z1: h - 1.5, hinge: i % 2 ? 'R' : 'L' });
    }
  }
  for (const f of fr) {
    if (f.kind === 'rod') continue;
    add_(
      f.kind === 'door' ? 'Фасад распашной (МДФ/ЛДСП 18)' : 'Фасад ящика',
      f.z1 - f.z0,
      f.x1 - f.x0,
      [f.x0, d, f.z0, f.x1, d + 18, f.z1],
      'по периметру 2 мм',
      'front',
      1,
      'Фасады',
      f.hinge
    );
  }
  return { parts: P_, fronts: fr, t, sw, sec, z0, inH };
}
/** Hinge model of a door of a corpus (cab): the overlay over the panel on the hinge side (outer wall t, a divider t / 2), or null. */
function cabHingePick(c, R, f) {
  const xi = cabHingeX(c, R, f);
  return hwHingePick(f.hinge === 'L' ? xi - f.x0 : f.x1 - xi);
}
/** x of the inner face of the panel on the hinge side of a door: the outer wall (t) or the divider between the sections (centre at the gap, thickness t). */
function cabHingeX(c, R, f) {
  const t = R.t;
  if (f.hinge === 'L') return f.x0 < 5 ? t : f.x0 - 1.5 + t / 2;
  return f.x1 > c.w - 5 ? c.w - t : f.x1 + 1.5 - t / 2;
}
/**
 * The door damper (cfg.dmp) and the TIP-ON pusher (handle «push») of a door of a corpus, from the Blum models: the damper on the hinge panel, the
 * pusher on the opposite panel, the catch plate on the back of the door (everything is in the one mesh of the corpus).
 */
function cabDoorExtras(c, mb, R, f, hp, gid) {
  const xi = cabHingeX(c, R, f),
    L = f.z1 - f.z0;
  const zs = hwHingeZs(L, hingesFor(L, f.x1 - f.x0), hwHingeBlocks(R.parts, null, f.hinge, xi, c.d, f.z0));
  if (c.dmp)
    hwPutDamper(mb, c.dmp, hp, f.hinge, xi, c.d, f.z0, zs, hwHingeBlocks(R.parts, null, f.hinge, xi, c.d, f.z0));
  const tip = hwTipOnOn(c) ? cabTipOn(c, R, f, 0) : null;
  if (tip) {
    // the housing and the adapter stay on the carcass, the catch plate rides with the door (its group), the plunger is pressed in (built apart in the animation)
    for (const sp of tip.spots) {
      hwPutTipOn(mb, mb, tip.ts, tip.txi, c.d, sp.z, 0, 'housing', sp.hz);
      if (gid) mb.grp(gid);
      hwPutTipOn(mb, mb, tip.ts, tip.txi, c.d, sp.z, 0, 'plate', sp.hz);
      if (gid) mb.grp('');
      if (!gid) hwPutTipOn(mb, mb, tip.ts, tip.txi, c.d, sp.z, 0, 'plunger', sp.hz);
    }
  }
}
/**
 * The TIP-ON pusher of a door of a corpus: the panel it stands on (opposite to the hinges), x of its inner face, the heights, and the pose by the
 * progress of the opening (hwTipOnPose; null without a model) for the full angle `ang`.
 */
function cabTipOn(c, R, f, ang) {
  const L = f.z1 - f.z0,
    ts = f.hinge === 'L' ? 'R' : 'L',
    txi = cabHingeX(c, R, { ...f, hinge: ts }),
    xh = cabHingeX(c, R, f),
    pos = hwTipPos(c);
  const mk = (px, spots) => ({ ts, txi, px, spots, pose: ang ? hwTipOnPose(Math.abs(px - xh), ang, L) : null });
  if (pos !== 'side') {
    const pn = R.parts.find(p => p.name === (pos === 'top' ? 'Крыша' : 'Дно'));
    if (pn && pn.box) {
      const e0 = f.x1 - f.x0 < 400 ? 70 : 100,
        x = f.hinge === 'L' ? f.x1 - e0 : f.x0 + e0;
      return mk(x, [{ z: 0, hz: { zi: pos === 'top' ? pn.box[2] : pn.box[5], dir: pos === 'top' ? -1 : 1, x } }]);
    }
  }
  const blocks = hwHingeBlocks(R.parts, null, ts, txi, c.d, f.z0);
  for (const g of R.fronts) {
    if (g === f || g.kind !== 'door' || (g.hinge !== 'L' && g.hinge !== 'R')) continue;
    if (Math.abs(cabHingeX(c, R, g) - txi) > 40) continue;
    const gl = g.z1 - g.z0;
    const gz = hwHingeZs(
      gl,
      hingesFor(gl, g.x1 - g.x0),
      hwHingeBlocks(R.parts, null, g.hinge, cabHingeX(c, R, g), c.d, g.z0)
    );
    for (const zz of gz) blocks.push(hwHingeStripAt(g.z0 + zz - f.z0));
  }
  return mk(
    txi,
    hwHingeZs(L, L > 1800 ? 2 : 1, blocks).map(zz => ({ z: f.z0 + zz, hz: null }))
  );
}
/**
 * TIP-ON BLUMOTION (a set on both panels of the section) or SERVO-DRIVE (the drive on the back wall, the profile and the power supply once per
 * section) of a drawer of a corpus (cfg.dopen, by default by the handle).
 */
function cabDrawerExtras(c, mb, R, f, servoDone) {
  const o = hwDrawerExtra(c),
    s = f.sec | 0,
    x0 = R.t + s * (R.sw + R.t),
    x1 = x0 + R.sw;
  if (o === 'tipbm') {
    const rec = hwTipBmPick(f.NL);
    if (rec) for (const sd of ['L', 'R']) hwPutTipBm(mb, rec, sd, sd === 'L' ? x0 : x1, 12, f.z0 + 30);
  }
  if (o === 'servo') {
    const xc = (x0 + x1) / 2;
    hwPutServoDrive(mb, xc, 12, f.z0 + 50);
    if (!servoDone.has(s)) {
      servoDone.add(s);
      const ds = R.fronts.filter(q => q.kind === 'drawer' && q.sec === f.sec);
      const zLo = Math.min(...ds.map(q => q.z0)) + 30,
        zHi = Math.max(...ds.map(q => q.z1));
      hwPutServoBase(
        mb,
        xc,
        12,
        zLo,
        Math.min(1170, zHi - zLo),
        Math.max(zLo, zHi - 330),
        Math.min(200, Math.max(0, (x1 - x0) / 2 - 90))
      );
    }
  }
}
/**
 * The drilling of a cabinet module (the same holes for the drawings, the 3D and the bill): the holes are written to the parts of `R`, the drilled copies go to the 3D.
 * @param {object} c config of the module
 * @param {{ parts: object[] }} R parts of cabParts
 * @returns {{ N: object, join: string, W: object[] }} `W` — copies of the parts with `box` and `holes` (`_src` — the part of `R`)
 */
export function cabDrill(c, R) {
  const join = c.join === 'minifix' ? 'minifix' : 'conf';
  const W = R.parts.filter(p => p.box).map(p => ({ ...p, _src: p }));
  const N = drillUnit({ parts: W }, { join, shelfFix: c.shelfFix, handle: c.handle });
  for (const w of W) w._src.holes = w.holes || [];
  return { N, join, W };
}
/** Bill of the hardware of a module: the fasteners and the shelf supports are counted from the drilling (cabDrill), the rest from the geometry. */
export function cabHardware(c, R) {
  const D = cabDrill(c, R);
  if (c.own) return sheetHardware(c, R, D);
  const out = [];
  const add_ = (n, q, u = 'шт') => {
    if (q) out.push([n, q, u]);
  };
  const doors = R.fronts.filter(f => f.kind === 'door'),
    drw = R.fronts.filter(f => f.kind === 'drawer'),
    rods = R.fronts.filter(f => f.kind === 'rod');
  const hc = doors.reduce((a, f) => a + hingesFor(f.z1 - f.z0, f.x1 - f.x0), 0);
  const hname =
    c.handle === 'push'
      ? 'Петля Blum CLIP top 110° без пружины (под TIP-ON) + ответная планка'
      : 'Петля Blum CLIP top BLUMOTION 110° + ответная планка';
  add_(hname, hc);
  for (const f of doors) for (const [n, q] of hwDoorDamperRows(c, hingesFor(f.z1 - f.z0, f.x1 - f.x0))) add_(n, q);
  if (c.handle === 'push') {
    add_('Толкатель Blum TIP-ON для дверей', doors.length);
    if (hwTipOnOn(c)) for (const f of doors) add_(hwTipOnAdapterRow(f.z1 - f.z0 > 1500), 1);
  }
  for (const f of drw)
    add_(
      `${BLUM_DR[c.drawer] || 'Blum LEGRABOX'}, NL ${f.NL} мм, ${
        c.dopen ? hwDrawerLabel(c) : 'BLUMOTION' + (c.handle === 'push' ? ' / TIP-ON BLUMOTION' : '')
      } — комплект`,
      1
    );
  for (const [n, q] of hwDrawerOpenRows(
    c,
    drw.map(f => ({ NL: f.NL, sec: f.sec }))
  ))
    add_(n, q);
  // the supports under the loose shelves: the pin holes of the drilling
  const pins = D.N.pin;
  if (sfFix(c) && sfRows(c.shelfFix, 1, pins).length) for (const [n, q] of sfRows(c.shelfFix, 1, pins)) add_(n, q);
  else add_('Полкодержатель Häfele Ø5', pins);
  for (const r of rods) add_(`Штанга Häfele овальная 30×15, L=${Math.round(r.x1 - r.x0)} + 2 держателя`, 1);
  if (c.legs || c.kitchen) add_('Опора регулируемая Häfele 100–150 мм', c.kitchen ? (c.w >= 600 ? 4 : 4) : 4);
  if (c.handle === 'bar' || c.handle === 'knob')
    add_(c.handle === 'bar' ? 'Ручка-скоба Häfele (м/о 128/160)' : 'Ручка-кнопка Häfele', doors.length + drw.length);
  add_('Гвозди/саморезы для ХДФ', Math.ceil(((c.w + c.h) * 2) / 150));
  // the connectors, the screws of the plates and the runners, the screws of the handles: the holes of the drilling
  return out.concat(drRows([], D.N, D.join));
}
/**
 * The meshes of a corpus into `mb`. With `A` ({ anim, xf, moves, extra }) the doors and drawer fronts are built closed in groups of their own
 * (mesh.grp = 'c' + the index of the front) and A.moves gets their motions (open-anim.js); `A.xf` is the frame of `mb`, the meshes that
 * stay on the carcass (plates, arms) go to A.extra.
 */
function cabBuild(c, mb, R, A) {
  const col = c.col,
    fcol = c.fcol;
  if (c.own) {
    // the drilling in 3D: the panels and the fronts of the item are cut by the same holes as its drawings and its bill (cabDrill), the confirmats stand in the bores
    const own = drBores(cabDrill(c, R).W, [0, 0, 0], { cups: true }),
      byBox = new Map(),
      key = b => b.map(v => Math.round(v * 10)).join(',');
    for (const [w, list] of own) byBox.set(key(w.box), list);
    partsMesh(mb, c.parts, c, (x0, y0, z0, x1, y1, z1, cc, op) => {
      const list = byBox.get(key([x0, y0, z0, x1, y1, z1]));
      if (list) dr3Box(mb, [x0, y0, z0, x1, y1, z1], cc, list);
      else mb.box(x0, y0, z0, x1, y1, z1, cc, op);
    });
    dr3Screws(mb, own, col);
    // the handles on the axes of the handle holes (the part of a front that has them)
    for (const [w, list] of own) {
      const sp = dr3HandleSpots(list);
      if (sp.length) dr3Handle(mb, sp, w.box[4], c.hcol);
    }
    if (c.legs) hwLegsPut(mb, [0, 0, c.w, c.d], -100, 0);
    return;
  }
  // the drilling in 3D (drill-3d.js): the holes of the parts are cut into the panels, the confirmats stand in them
  const { W: drW } = cabDrill(c, R),
    drB = new Map();
  for (const [w, list] of drBores(drW, [0, 0, 0])) drB.set(w._src, list);
  for (const p of R.parts) {
    if (p.grp === 'Фасады') continue;
    mb.tag(p.name);
    const b = p.box;
    // the bottom and the back wall of a drawer go out with its front (the group of the front)
    if (A && p.grp === 'Ящики') {
      const fi = R.fronts.findIndex(
        q =>
          q.kind === 'drawer' &&
          b[2] >= q.z0 - 1 &&
          b[2] <= q.z1 &&
          (b[0] + b[3]) / 2 >= q.x0 &&
          (b[0] + b[3]) / 2 <= q.x1
      );
      if (fi >= 0) mb.grp('c' + fi);
    }
    dr3Box(mb, b, p.mat === 'hdf' ? '#d8d0c2' : p.grp === 'Ящики' ? '#e7e2da' : col, drB.get(p));
    if (A) mb.grp('');
    // eccentric supports of the shelves (cfg.shelfFix, shelf-ecc.js)
    if (
      sfFix(c) &&
      /^Полка( над штангой)?$/.test(p.name) &&
      drW.some(w => w._src === p && (w.holes || []).some(h => h.k === 'cam'))
    )
      sfPut(mb, b, c.shelfFix); // only where the drilling has the hole
  }
  dr3Screws(mb, drB, col);
  const servoDone = new Set();
  for (const f of R.fronts) {
    if (f.kind === 'rod') {
      if (hwRodPut(mb, f.x0, f.x1, f.d / 2, f.z)) continue;
      mb.tag('Штанга');
      mb.smooth(true);
      mb.tube([f.x0 + 10, f.d / 2, f.z], [f.x1 - 10, f.d / 2, f.z], 12, '#c7ccd2', 16);
      mb.smooth(false);
      continue;
    }
    mb.tag(f.kind === 'door' ? 'Фасады распашные' : 'Фасады ящиков');
    const gid = A ? 'c' + R.fronts.indexOf(f) : '';
    if (gid) mb.grp(gid);
    // the cups of the hinges sit in round pockets of the door (as in casework.js)
    const hp0 = f.kind === 'door' ? cabHingePick(c, R, f) : null;
    if (hp0) {
      const zs0 = hwHingeZs(
        f.z1 - f.z0,
        hingesFor(f.z1 - f.z0, f.x1 - f.x0),
        hwHingeBlocks(R.parts, null, f.hinge, cabHingeX(c, R, f), c.d, f.z0)
      );
      mb.pockets(hwCupPockets(hp0, f.hinge, cabHingeX(c, R, f), c.d, f.z0, zs0));
    }
    // the holes of the handle and the INSERTA holes of the drilling (the cups are the pockets above)
    const fb = dr3FrontBores(drB, f),
      hs = dr3HandleSpots(fb);
    dr3Cut(mb, fb);
    mb.box(f.x0, c.d, f.z0, f.x1, c.d + 18, f.z1, fcol);
    dr3Cut(mb, null);
    mb.pockets(null);
    const mv = gid ? { gid, kind: f.kind, base: A.xf } : null;
    if (f.kind === 'door') {
      const hp = cabHingePick(c, R, f);
      const xi = cabHingeX(c, R, f);
      const zs = hp
        ? hwHingeZs(
            f.z1 - f.z0,
            hingesFor(f.z1 - f.z0, f.x1 - f.x0),
            hwHingeBlocks(R.parts, null, f.hinge, xi, c.d, f.z0)
          )
        : null;
      const ang = ((+c.hingeAng || 110) > 100 ? 95 : 90) * (Math.PI / 180);
      // TIP-ON (cfg.tip, handle «push»): the plunger pushes the door out first (hwTipOnPose), then the door turns on; the plunger is built apart (group of the links)
      const tip = hwTipOnOn(c) ? cabTipOn(c, R, f, ang) : null;
      const pose = u => (tip && tip.pose ? tip.pose(u) : { a: ang * u, e: 0 });
      if (hp && A) {
        // the cup rides with the door, the plate and the arm stay on the panel, the links are rebuilt by the angle
        const mbP = MB(A.xf);
        hwPutHinges(mb, mbP, hp, f.hinge, xi, c.d, f.z0, zs, 0, 'rest');
        A.extra.push(...mbP.meshes());
      } else if (hp) hwPutHinges(mb, mb, hp, f.hinge, xi, c.d, f.z0, zs);
      if (mv) {
        const mot = hp && A && hwDoorMotion(hp, f.hinge, xi, c.d, ang);
        const sg = f.hinge === 'L' ? 1 : -1;
        if (mot) mv.local = u => hwDoorMotion(hp, f.hinge, xi, c.d, pose(u).a);
        else mv.local = u => oaRotZ(f.hinge === 'L' ? f.x0 : f.x1, c.d + 18, pose(u).a * sg);
        if (mot || (tip && tip.pose)) {
          const build = u => {
            const lb = MB(A.xf),
              q = pose(u);
            lb.grp(gid + 'L');
            if (mot) hwPutHinges(lb, lb, hp, f.hinge, xi, c.d, f.z0, zs, q.a, 'links');
            if (tip && tip.pose)
              for (const sp of tip.spots) hwPutTipOn(lb, lb, tip.ts, tip.txi, c.d, sp.z, q.e, 'plunger', sp.hz);
            return lb.meshes();
          };
          mv.links = {
            grp: gid + 'L',
            step: u => {
              const q = pose(u);
              return oaStep(ang, q.a / ang) * 1000 + Math.round(q.e * 12);
            },
            build
          };
          A.extra.push(...build(0));
        }
      }
      if (gid) mb.grp('');
      cabDoorExtras(c, mb, R, f, hp, gid);
      if (gid) mb.grp(gid);
    }
    if (f.kind === 'drawer') {
      if (gid) mb.grp('');
      cabDrawerExtras(c, mb, R, f, servoDone);
      if (gid) mb.grp(gid);
      // the Blum runners from the model (fh6): the rail on the panels, the middle rail half the way, the carriage with the drawer
      const rn = hwRunnerModel();
      if (rn) {
        const sx0 = R.t + (f.sec | 0) * (R.sw + R.t);
        hwPutRunners(mb, mb, mb, rn, {
          xa: sx0,
          xb: sx0 + R.sw,
          y0: c.d - 10,
          z0: f.z0 + HW_RUN_UP,
          nl: f.NL || 450,
          grps: { cab: '', mid: gid ? gid + 'M' : '', drw: gid },
          keep: { C: gid, M: gid, D: gid }
        });
      }
      if (mv) {
        const tr = oaTravel(f.NL || 450);
        mv.local = u => oaShift(0, tr * u, 0);
        mv.sub = [{ grp: gid + 'M', local: u => oaShift(0, tr * 0.5 * u, 0) }];
      }
    }
    if (mv) A.moves.push(mv);
    mb.hw(true);
    if (c.handle === 'bar') {
      mb.tag('Ручки');
      const zc = f.kind === 'door' ? Math.min(f.z1 - 120, f.z0 + (f.z1 - f.z0) * 0.5) : f.z1 - 50;
      const xc = f.kind === 'door' ? (f.hinge === 'L' ? f.x1 - 50 : f.x0 + 50) : (f.x0 + f.x1) / 2;
      mb.smooth(true);
      // on the axes of the handle holes of the drilling
      if (hs.length === 2)
        mb.tube([hs[0][0], c.d + 18 + 30, hs[0][1]], [hs[1][0], c.d + 18 + 30, hs[1][1]], 6, '#9aa1a9', 12);
      else if (f.kind === 'door') mb.tube([xc, c.d + 18 + 30, zc - 80], [xc, c.d + 18 + 30, zc + 80], 6, '#9aa1a9', 12);
      else mb.tube([xc - 80, c.d + 18 + 30, zc], [xc + 80, c.d + 18 + 30, zc], 6, '#9aa1a9', 12);
      mb.smooth(false);
    }
    if (c.handle === 'knob') {
      mb.tag('Ручки');
      const xc =
          hs.length === 1
            ? hs[0][0]
            : f.kind === 'door'
              ? f.hinge === 'L'
                ? f.x1 - 50
                : f.x0 + 50
              : (f.x0 + f.x1) / 2,
        zc = hs.length === 1 ? hs[0][1] : f.kind === 'door' ? (f.z0 + f.z1) / 2 : f.z1 - 50;
      mb.smooth(true);
      mb.tube([xc, c.d + 18, zc], [xc, c.d + 18 + 28, zc], 14, '#9aa1a9', 16);
      mb.smooth(false);
    }
    if (c.handle === 'gola') {
      mb.tag('Профиль Gola');
      mb.box(f.x0, c.d - 30, f.z1 - 2, f.x1, c.d + 2, f.z1 + 30, '#3d4248');
    }
    mb.hw(false);
    mb.grp('');
  }
  // the legs are the model of the adjustable kitchen leg (hw-models.js, hwLegsPut): the sole on the floor, the plate under the bottom
  if (c.legs) hwLegsPut(mb, [0, 0, c.w, c.d], 0, 100);
}
function cabPoly(e) {
  const c = e.cfg;
  return [
    [0, 0],
    [c.w, 0],
    [c.w, c.d + 18],
    [0, c.d + 18]
  ].map(([x, y]) => LP(e, x - c.w / 2, y));
}
/**
 * The checks of a cabinet module: the thickness of the plate for eccentric shelf supports (sfThickNote) and the drawer fronts against the TANDEMBOX box (hwBoxFrontNote, one function for casework, cab and kitchen).
 * @param {object} e cab
 * @param {object} [R=cabParts(e.cfg)]
 * @returns {Array<[string,string]>} [level, message]
 */
function cabChecks(e, R = cabParts(e.cfg)) {
  const out = [];
  const c = e.cfg;
  if (c.own) return sheetChecks(c, R);
  // the eccentric shelf supports are made for certain plate thicknesses (sfThickNote, shelf-ecc.js — the same rule as the casework)
  if (sfFix(c) && R.parts.some(p => /^Полка( над штангой)?$/.test(p.name))) {
    const nt = sfThickNote(c.shelfFix, +c.t || 16);
    if (nt) out.push(['warn', nt]);
  }
  for (const f of R.fronts)
    if (f.kind === 'drawer') {
      const tb = hwBoxFrontNote(e.cfg.drawer, f.z1 - f.z0, BLUM_NL(e.cfg.d));
      if (tb && !out.some(o => o[1] === tb)) out.push(['warn', tb]);
    }
  return out;
}
function cabPanelForm(e) {
  const c = e.cfg;
  const R = cabParts(c);
  const secRows = [];
  for (let s = 0; s < Math.max(1, c.sec | 0); s++) {
    secRows.push(
      [`Секция ${s + 1}: наполнение`, `cfg.fills.${s}`, 's', Object.entries(CBFILL)],
      [`Секция ${s + 1}: количество`, `cfg.nf.${s}`, 'n']
    );
  }
  const det = R.parts.reduce((m, p) => {
    const k = p.name + '|' + p.L + '|' + p.W + '|' + p.t + '|' + p.edge;
    m.set(k, { ...p, qty: (m.get(k) ? m.get(k).qty : 0) + p.qty });
    return m;
  }, new Map());
  return xGroups(e, [
    [
      'Корпус',
      CBK[c.kind],
      [
        ['Тип', 'cfg.kind', 's', Object.entries(CBK)],
        ['Ширина', 'cfg.w', 'n'],
        ['Высота', 'cfg.h', 'n'],
        ['Глубина (корпус)', 'cfg.d', 'n'],
        [
          'ЛДСП',
          'cfg.t',
          's',
          [
            [16, '16 мм'],
            [18, '18 мм']
          ]
        ],
        ['Цвет корпуса', 'cfg.col', 'c'],
        [
          'Задняя стенка',
          'cfg.back',
          's',
          [
            ['hdf', 'ХДФ 3 мм'],
            ['none', 'нет']
          ]
        ],
        ['Цоколь, мм', 'cfg.plinth', 'n'],
        ['На опорах', 'cfg.legs', 'b'],
        ...(R.parts.some(p => /^Полка( над штангой)?$/.test(p.name))
          ? [['Крепление полок', 'cfg.shelfFix', 's', Object.entries(SF_FIX)]]
          : []),
        ['Поворот, °', 'rotd', 'n']
      ]
    ],
    ['Секции и наполнение', `${c.sec} шт`, xRows(e, [['Секций', 'cfg.sec', 'n'], ...secRows])],
    [
      'Фасады и фурнитура',
      CBH[c.handle],
      xRows(e, [
        ['Двери', 'cfg.doors', 'b'],
        ['Цвет фасадов', 'cfg.fcol', 'c'],
        ['Открывание', 'cfg.handle', 's', Object.entries(CBH)],
        ['Доводчик двери', 'cfg.dmp', 's', Object.entries(HW_DMP)],
        ['Толкатель TIP-ON (при «без ручек»)', 'cfg.tip', 's', Object.entries(HW_TIP)],
        ['TIP-ON: место', 'cfg.tipPos', 's', Object.entries(HW_TIPPOS)],
        ['Ящики', 'cfg.drawer', 's', Object.entries(BLUM_DR)],
        ['Открывание ящика', 'cfg.dopen', 's', Object.entries(HW_DOPEN)]
      ]) +
        cabHardware(c, R)
          .map(([n, q, u]) => cR(esc(n), q + ' ' + u))
          .join('')
    ],
    [
      'Проверки',
      '',
      cabChecks(e, R)
        .map(([l, m]) => `<dt></dt><dd class="${esc(l)}">${esc(m)}</dd>`)
        .join('') || cR('Фасады ящиков', '✓')
    ],
    [
      'Деталировка (для раскроя)',
      `${R.parts.reduce((a, p) => a + p.qty, 0)} дет.`,
      `<table class="mtbl pgfull"><thead><tr><th>Деталь</th><th>Д×Ш</th><th>т</th><th>Кромка</th><th>шт</th></tr></thead><tbody>${[...det.values()].map(p => `<tr><td>${esc(p.name)}</td><td>${esc(p.L)}×${esc(p.W)}</td><td>${esc(p.t)}</td><td>${esc(p.edge || '—')}</td><td>${esc(p.qty)}</td></tr>`).join('')}</tbody></table>`
    ]
  ]);
}
function cabOwnForm(e) {
  const c = e.cfg;
  const R = cabParts(c);
  const hw = cabHardware(c, R);
  return xGroups(e, [
    [
      'Изделие из листов',
      `${c.w}×${c.h}×${c.d}`,
      [
        ['Тип', 'cfg.kind', 's', Object.entries(CBK)],
        ['Ширина (габарит заготовки)', 'cfg.w', 'n'],
        ['Высота', 'cfg.h', 'n'],
        ['Глубина корпуса', 'cfg.d', 'n'],
        ['Толщина корпуса, мм', 'cfg.t', 'n'],
        ['Цвет корпуса', 'cfg.col', 'c'],
        ['Цвет фасадов', 'cfg.fcol', 'c'],
        ['Открывание', 'cfg.handle', 's', Object.entries(CBH)],
        ['На опорах', 'cfg.legs', 'b'],
        ['Низ от пола (навесное), мм', 'z', 'n'],
        ['Поворот, °', 'rotd', 'n']
      ]
    ],
    [
      'Детали и фурнитура',
      `${R.parts.length} дет. · ${hw.length} поз.`,
      R.parts
        .slice(0, 40)
        .map(p => cR(esc(p.name), `${p.L}×${p.W}×${p.t} ${p.nocut ? '' : '· ' + esc(p.edge || '')}`))
        .join('') + hw.map(([n, q, u]) => cR(esc(n), q + ' ' + u)).join('')
    ]
  ]);
}
/** The bottom of a cabinet (`z`, mm from the floor) held under the finished ceiling: a wall cabinet is never drawn above it. */
const cabZ = e => heldZ(e, 'z', +e.z || 0);
/**
 * The caption of a cabinet on the plan: text, screen point, font, align, baseline. The draw and labelBox use it (one truth).
 * @param {object} e cab
 */
function cabCaption(e) {
  const c = e.cfg;
  return {
    t: `${CBK[c.kind] || 'Корпус'} ${c.w}×${c.h}×${c.d}`,
    s: w2s(LP(e, 0, c.d / 2)),
    font: '10px "IBM Plex Mono", monospace',
    align: 'center',
    base: 'alphabetic'
  };
}
XT.cab = {
  /** `z` (a wall cabinet) and `cfg.h`: the top of the cabinet not above the underside of the finished ceiling (the slab where there is no ceiling). */
  zLim: (e, k) => {
    if (!e.p || !e.cfg) return null;
    const fin = spanTop(e.p, { fin: true, host: e.host });
    if (k === 'z') return { lo: 0, hi: Math.max(0, fin - (+e.cfg.h || 0)), why: 'чистового потолка', whyLo: 'пола' };
    if (k === 'cfg.h') return { hi: Math.max(0, fin - (+e.z || 0)), why: 'чистового потолка' };
    return null;
  },
  layer: 'Мебель',
  prims: e => closedSegs(cabPoly(e)),
  dist: (e, p) => (inPoly(p, cabPoly(e)) ? -0.3 : null),
  inside: (e, p) => inPoly(p, cabPoly(e)),
  elecLoad: e =>
    !e.cfg.own && hwDrawerOpen(e.cfg) === 'servo' && cabParts(e.cfg).fronts.some(f => f.kind === 'drawer')
      ? { W: hwServoWatts(), V: 230, name: 'SERVO-DRIVE (блок питания Blum)' }
      : null,
  surf: e => [{ poly: cabPoly(e), top: cabZ(e) + (+e.cfg.h || 0) }],
  keys: e => [{ p: e.p, k: 'ins' }, ...cabPoly(e).map(p => ({ p, k: 'end' }))],
  sample: e => cabPoly(e),
  map: (n, e, f, dA) => {
    n.p = f(e.p);
    n.rot = (e.rot || 0) + (dA || 0);
  },
  grips: (e, set) => [
    {
      p: e.p,
      apply: set((n, p) => {
        const pl = placeOnWall(p, 'wall');
        if (pl.host && dist(pl.p, p) < 300) {
          n.p = pl.p;
          n.rot = pl.rot;
          n.host = pl.host;
        } else n.p = p;
      })
    }
  ],
  draw(e, color, o, ghost, col) {
    const c = e.cfg;
    const P_ = cabPoly(e);
    const cc = ghost ? C.ghost : o.sel ? C.sel : col;
    ctx.save();
    ctx.strokeStyle = cc;
    ctx.lineWidth = o.hover ? 2 : 1.3;
    pathPoly(P_);
    ctx.stroke();
    pathPoly([P_[0], P_[2]], false);
    ctx.globalAlpha = 0.4;
    ctx.stroke();
    ctx.globalAlpha = 1;
    if (c.doors && !ghost) {
      const R = cabParts(c);
      ctx.setLineDash([3, 3]);
      ctx.globalAlpha = 0.5;
      for (const f of R.fronts.filter(f => f.kind === 'door')) {
        const hx = f.hinge === 'L' ? f.x0 : f.x1,
          ox = f.hinge === 'L' ? f.x1 : f.x0;
        const hp = LP(e, hx - c.w / 2, c.d + 18),
          cl = LP(e, ox - c.w / 2, c.d + 18);
        const r = dist(hp, cl);
        const op = add(hp, mul(devF(e), r));
        const a0 = ang(sub(cl, hp));
        let da = ang(sub(op, hp)) - a0;
        if (da > Math.PI) da -= TAU;
        if (da < -Math.PI) da += TAU;
        const pts = [];
        for (let i = 0; i <= 12; i++) pts.push(polar(hp, a0 + (da * i) / 12, r));
        pathPoly([hp, op], false);
        ctx.stroke();
        pathPoly(pts, false);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
    if (!ghost && view.k > 0.05) {
      const k = cabCaption(e);
      ctx.fillStyle = cc;
      ctx.font = k.font;
      ctx.textAlign = k.align;
      ctx.textBaseline = k.base;
      ctx.fillText(k.t, k.s.x, k.s.y);
    }
    ctx.restore();
  },
  /** screen box of the caption «<вид> <ш>×<в>×<г>» on the plan (the lighting callouts keep off it); none when the plan does not draw it */
  labelBox: e => {
    if (!(view.k > 0.05) || !e.cfg) return null;
    const k = cabCaption(e);
    return captionBox(k.t, k.s, k.font, k.align, k.base);
  },
  k3: e => [hwReady(), cabZ(e)],
  build3(e) {
    const c = e.cfg;
    const R = cabParts(c);
    const xf0 = xfLocal(e, cabZ(e));
    const xf = (x, y, z) => xf0(x - c.w / 2, y, z);
    const mb = MB(xf),
      A = { anim: true, xf, moves: [], extra: [] };
    cabBuild(c, mb, R, A);
    return oa3Attach(e, meshGroup([...mb.meshes(), ...A.extra], { edges: true }), A.moves, false);
  },
  parts3(e) {
    return XT.cab.build3(e);
  },
  group: e => `${CBK[e.cfg.kind] || 'Корпус'} ${e.cfg.w}×${e.cfg.h}×${e.cfg.d}`,
  panel(e) {
    if (e.cfg.own)
      return (
        cabOwnForm(e) +
        `<div class="btnrow"><button class="btn pri" data-xa="sheeted">Детали и фурнитура…</button><button class="btn" data-xa="cabdraw">Чертёж, деталировка и раскрой (A3)</button></div>`
      );
    return (
      cabPanelForm(e) +
      `<div class="btnrow">${oa3Btns()}</div><div class="btnrow"><button class="btn pri" data-xa="cabdraw">Чертёж, деталировка и раскрой (A3)</button></div>`
    );
  },
  action(e, a) {
    if (oa3Action(e, a)) return;
    if (a === 'cabdraw') openFurnDraw('cab', e.id);
    if (a === 'sheeted') openSheetEditor(e, () => changed());
  },
  onSet(e, p, v) {
    if (p === 'rotd') e.rot = v * D2R;
    if (p === 'cfg.kind') {
      const d = cbDefaults(v);
      Object.assign(e.cfg, d);
      if (!d.own) e.cfg.own = false;
      else e.cfg.parts = sheetPreset('tv', e.cfg);
    }
    if (p === 'cfg.sec') {
      const n = Math.max(1, Math.min(6, v | 0));
      e.cfg.sec = n;
      e.cfg.fills = Array.from({ length: n }, (_, i) => e.cfg.fills[i] || 'shelves');
      e.cfg.nf = Array.from({ length: n }, (_, i) => e.cfg.nf[i] ?? 3);
    }
  },
  fields: e => [],
  spec(e, put) {
    const c = e.cfg,
      R = cabParts(c);
    const S_ = 'Корпусная мебель';
    const area = m => R.parts.filter(p => p.mat === m).reduce((a, p) => a + p.L * p.W * p.qty, 0) / 1e6;
    put(S_, 'cbl' + c.t + c.col, { name: `ЛДСП ${c.t} мм (${c.col}), м² деталей`, u: 'м²' }, r => {
      r.q = Math.round((r.q + area('ldsp')) * 100) / 100;
      r.ids.push(e.id);
    });
    put(S_, 'cbh', { name: 'ХДФ 3 мм, м²', u: 'м²' }, r => {
      r.q = Math.round((r.q + area('hdf')) * 100) / 100;
      r.ids.push(e.id);
    });
    if (area('front'))
      put(S_, 'cbf' + c.fcol, { name: `Фасады МДФ/ЛДСП 18 (${c.fcol}), м²`, u: 'м²' }, r => {
        r.q = Math.round((r.q + area('front')) * 100) / 100;
        r.ids.push(e.id);
      });
    const edge =
      R.parts.reduce(
        (a, p) => a + (/2 мм/.test(p.edge) ? (/периметру/.test(p.edge) ? 2 * (p.L + p.W) : p.L) : 0) * p.qty,
        0
      ) / 1000;
    put(S_, 'cbe2', { name: 'Кромка ПВХ 2 мм, м', u: 'м' }, r => {
      r.q = Math.round((r.q + edge * 1.1) * 10) / 10;
      r.ids.push(e.id);
    });
    for (const [n, q, u] of cabHardware(c, R))
      put('Фурнитура Blum / Häfele', n, { name: n, u }, r => {
        r.q += q;
        r.ids.push(e.id);
      });
  }
};
function mkCab() {
  let kind = mkCab.k || 'wardrobe',
    ask = false;
  // a set height per kind of furniture (remembered), else the default of the kind
  mkCab.hs = mkCab.hs || {};
  const Hk = () => mkCab.hs[kind] || cbDefaults(kind).h;
  const mk = p => {
    const pl = placeOnWall(p, 'wall');
    const near = pl.host && dist(pl.p, p) < 400;
    return {
      type: 'cab',
      p: near ? pl.p : p,
      rot: near ? pl.rot : 0,
      host: near ? pl.host : null,
      z: 0,
      cfg: { ...cbDefaults(kind), h: Hk() }
    };
  };
  return {
    name: 'cab',
    base: () => null,
    prompt: () =>
      ask
        ? `Высота (${CBK[kind]}), мм <${Hk()}>:`
        : `Корпусная мебель (${CBK[kind]}, высота ${Hk()} мм): точка у стены [Высота/Шкаф/Стеллаж/Комод/Тумба ТВ/Прикроватная]:`,
    bar: () => [
      ...Object.entries(CBK)
        .filter(([k]) => k !== 'custom')
        .map(([k, n]) => ({ n, on: kind === k, a: () => (kind = mkCab.k = k) })),
      { n: `Высота ${Hk()} ✎`, on: ask, a: () => (ask = true), t: 'Ввести высоту, мм' }
    ],
    hasValue: () => ask,
    onValue(v) {
      if (v > 100) {
        mkCab.hs[kind] = Math.round(v);
        log(`${CBK[kind]}: высота ${Math.round(v)} мм`);
      }
      ask = false;
    },
    onInput(s) {
      if (/^(высота|в|h)$/i.test(s.trim())) {
        ask = true;
        return true;
      }
      const k = {
        шкаф: 'wardrobe',
        стеллаж: 'shelf',
        комод: 'commode',
        'тумба тв': 'tvst',
        тумба: 'tvst',
        прикроватная: 'bedside'
      }[s.trim().toLowerCase()];
      if (k) {
        kind = mkCab.k = k;
        return true;
      }
      return false;
    },
    onPoint(p) {
      if (ask) return;
      addEnt({ ...mk(p), layer: ensureLayer('Мебель') });
      return 'end';
    },
    onEnter() {
      if (ask) {
        ask = false;
        return;
      }
      return 'end';
    },
    preview(cur) {
      drawEnt(mk(cur), 'ghost');
    }
  };
}

/* ---------- tools ---------- */
defineTools({
  cab: {
    command: { t: 'КОРПУСНАЯ МЕБЕЛЬ', m: mkCab, a: ['cab', 'шкаф', 'корпус'] },
    title: 'Шкаф или стеллаж: точка у стены · ШКАФ',
    icon: '<rect x="3.5" y="2.5" width="13" height="15"/><path d="M10 2.5v15"/><path d="M8.3 10h.01M11.7 10h.01"/>',
    help: 'Корпусная мебель: точка у стены; секции, наполнение, фасады и деталировка — в свойствах.'
  }
});

/* v39.11: furniture keeps the height it was given; the old automatic filler strip to the ceiling is dropped */
migrate.step(() => {
  for (const e of S.ents)
    if (e.type === 'casework' && e.cfg && !e.cfg.hv) {
      const c = e.cfg;
      if (!(+c.H > 0)) c.H = Math.round((S.ceil || 2700) - (+c.gTop || 0));
      if (c.topFill === 'strip') c.topFill = 'none';
      c.hv = 1;
    }
}, 60);
