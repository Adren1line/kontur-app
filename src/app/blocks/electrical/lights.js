import { migrate } from '../../app/migrate.js';
import { DEV_OPTS } from '../commands/commands.js';
import { pendMesh, pendSuspension } from './pendants-3d.js';
import {
  PEND_BASES,
  PEND_KINDS,
  pendCmdOptions,
  pendDrop,
  pendIsNew,
  pendLamps,
  pendName,
  pendOnSet,
  pendPlan,
  pendRows,
  pendSpec,
} from './pendants.js';
import { photometryRows } from './photometry.js';
import { DEVK } from '../routing/engineering-data.js';
import { esc } from '../uikit/dom.js';
import { xGroups, xRows } from '../uikit/forms.js';
import { S } from '../../core/document.js';
import { TAU } from '../../core/env.js';
import { inPoly } from '../../core/geom.js';
import { sanLoft, sanStrip, seRing } from '../../core/loft.js';
import { MB, roundPath } from '../../core/mesh.js';
import { query } from '../../core/query.js';

/**
 * blocks/electrical/lights
 *
 * Light fittings: kinds, parameters, 3D models, light settings panel.
 */














/* replace module mechanisms in assembled blocks */
/* ---------- lights: kinds and models ---------- */
Object.assign(DEVK, {
  lspotS: { f: 'light', n: 'Спот накладной (цилиндр)', kw: 'Накладной спот', mount: 'ceil', pw: 9 },
  lspotG: { f: 'light', n: 'Светильник гипсовый (встраиваемый под шпаклёвку)', kw: 'Гипсовый', mount: 'ceil', pw: 7 },
  lspotH: { f: 'light', n: 'Спот скрытый для натяжного потолка (безрамочный)', kw: 'Скрытый', mount: 'ceil', pw: 7 },
  lchand: { f: 'light', n: 'Люстра', kw: 'Люстра', mount: 'ceil', pw: 60 },
  lpendL: { f: 'light', n: 'Подвес линейный над столом', kw: 'Линейный', mount: 'ceil', pw: 30 },
  lring: { f: 'light', n: 'Подвес кольцо', kw: 'Кольцо', mount: 'ceil', pw: 40 }
});
// the pendants of the new model: name and lamps in the specification, the outline on the plan, power follows the lamps
for (const kd of PEND_KINDS)
  Object.assign(DEVK[kd], {
    specName: e => pendName(e, DEVK[kd].n),
    spec: (e, put) => pendSpec(e, put),
    planX: pendPlan,
    onSet: pendOnSet
  });
// options of the command СВЕТИЛЬНИК: form, suspension, arrangement, number, length, bottom height
DEV_OPTS.light = {
  opts: pendCmdOptions(),
  finish(ent) {
    // a new pendant made by the command gets bulbs (E27) and the power of all of them; rings and linear bodies keep their LED power
    if (!pendIsNew(ent) || !(ent.kind === 'lpend' || ent.kind === 'lchand')) return;
    ent.lc.base = ent.lc.base || 'E27';
    ent.pw = Math.round(PEND_BASES[ent.lc.base] * pendLamps(ent) * 10) / 10 || ent.pw;
  }
};
/** Reflector / anti-glare tube finishes. */
const REFL = { black: '#1d1f22', white: '#e9ecee', gold: '#c2a35a', chrome: '#c9cdd1' };
export const LCD = {
  lspot: { dia: 85, cut: 75, cct: 3000, beam: 36, ring: 'round', col: '#f4f8f4', refl: 'black' },
  lspotS: { dia: 80, h: 110, cct: 3000, beam: 36, col: '#f4f8f4', refl: 'black' },
  lspotG: { dia: 110, cut: 120, cct: 3000, beam: 36, shape: 'round' },
  lspotH: { dia: 70, cut: 72, cct: 3000, beam: 36 },
  lchand: { style: 'globes', arms: 8, drop: 500, dia: 800, col: '#c2a35a', shade: '#f2efe6' },
  lpend: { shape: 'dome', drop: 700, dia: 350, n: 1, col: '#1c1c1c' },
  lpendL: { L: 1200, drop: 700, col: '#1c1c1c' },
  lring: { dia: 800, sec: 40, h: 50, drop: 700, col: '#1c1c1c', lit: 'down' },
  lsurf: { dia: 360, h: 60 },
  lwall: { sw: 'group', shape: 'updown', col: '#1c1c1c' }
};
/** Light options of a lamp with the defaults of its kind filled in, as a copy: reading never writes into the document (use lcEdit to change). */
export function lcOf(e) {
  const d = LCD[e.kind];
  if (!d) return {};
  return { ...d, ...(e.lc || {}) };
}
// a project is opened: lamps get their light options once (viewing no longer writes them)
migrate.step(() => {
  for (const e of S.ents) if (e.type === 'dev' && LCD[e.kind]) lcEdit(e);
}, 96);
/** The light options stored in the element (made complete, so that they can be changed in place): the only writer of e.lc. */
export function lcEdit(e) {
  const d = LCD[e.kind];
  if (!d) return {};
  if (!e.lc) e.lc = { ...d };
  for (const k in d) if (e.lc[k] == null) e.lc[k] = d[k];
  return e.lc;
}
export function ceilAt(p) {
  let z = S.ceil || 2700,
    best = null;
  for (const c of query('ceil'))
    if (c.pts && inPoly(p, c.pts)) {
      if (best == null || c.z < best) best = c.z;
    }
  return best ?? z;
}
export function ceilKindAt(p) {
  for (const c of query('ceil')) if (c.pts && inPoly(p, c.pts)) return c;
  return null;
}
/** Solid of revolution about a vertical axis: prof = [[radius, z], ...] from one end to the other. */
function lathe(mb, prof, cx, cy, col, N = 40, op) {
  sanLoft(
    mb,
    prof.map(([r, zz]) => seRing(cx, cy, Math.max(0.05, r), Math.max(0.05, r), 2, 2, zz, N)),
    col,
    false,
    false,
    op
  );
}
/** Sphere as a lathe (opal globes, joints). */
function globe(mb, cx, cy, cz, R, col, N = 40, op) {
  const P = [];
  for (let i = 0; i <= 16; i++) {
    const t = -Math.PI / 2 + (i / 16) * Math.PI;
    P.push([R * Math.cos(t), cz + R * Math.sin(t)]);
  }
  lathe(mb, P, cx, cy, col, N, op);
}
const OPAL = '#f6f3ec';
export function lightMesh(e, mb0) {
  let mb = mb0;
  const k = e.kind,
    c = lcOf(e),
    z = e.z || 0;
  const W = '#f4f4f2',
    Dk = '#2b2f35',
    CH = '#c7ccd2',
    lamp = '#fff6d8';
  mb.smooth(true);
  if (k === 'lspot') {
    const r = c.dia / 2,
      RC = REFL[c.refl] || REFL.black;
    mb.tag('Рамка спота');
    // lip: a thin flange with a rounded edge, flush to the ceiling
    sanLoft(
      mb,
      [
        seRing(0, 0, r, r, 2, 2, z, 56),
        seRing(0, 0, r, r, 2, 2, z - 1.6, 56),
        seRing(0, 0, r - 1.2, r - 1.2, 2, 2, z - 2.8, 56),
        seRing(0, 0, r - 7, r - 7, 2, 2, z - 2.8, 56),
        seRing(0, 0, r - 7.5, r - 7.5, 2, 2, z - 1, 56)
      ],
      c.col || W,
      false,
      false
    );
    mb.tag('Отражатель (антиблик)');
    sanLoft(
      mb,
      [
        seRing(0, 0, r - 7.5, r - 7.5, 2, 2, z - 1, 48),
        seRing(0, 0, r - 12, r - 12, 2, 2, z + 18, 48),
        seRing(0, 0, r - 17, r - 17, 2, 2, z + 36, 48)
      ],
      RC,
      false,
      false
    );
    mb.tag('Линза LED');
    mb.cyl(0, 0, z + 35, z + 37, r - 17, lamp, 40);
    mb.lod('n');
    mb.tag('Кольцо линзы');
    sanLoft(
      mb,
      [seRing(0, 0, r - 17, r - 17, 2, 2, z + 34.5, 40), seRing(0, 0, r - 21, r - 21, 2, 2, z + 34.5, 40)],
      RC,
      false,
      false
    );
    mb.lod('');
    mb.tag('Корпус-радиатор');
    mb.cyl(0, 0, z + 2, z + 72, r - 9, '#9aa1a9', 32);
    mb.lod('n');
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      mb.obox(
        [Math.cos(a) * (r - 9), Math.sin(a) * (r - 9), z + 40],
        [Math.cos(a) * (r - 2), Math.sin(a) * (r - 2), z + 40],
        2,
        56,
        '#a7adb3'
      );
    }
    mb.tag('Пружины крепления');
    for (const sg of [-1, 1])
      mb.sweep(
        roundPath(
          [
            [sg * (r - 9), 0, z + 30],
            [sg * (r - 3), 0, z + 30],
            [sg * (r - 3), 0, z + 8],
            [sg * (r + 18), 0, z + 4]
          ],
          4
        ).pts,
        1.2,
        CH,
        8
      );
    mb.tag('Драйвер');
    mb.rbox(r + 20, -20, z + 10, r + 110, 20, z + 40, 4, '#e4e6e9', 3);
    mb.tube([r - 2, 0, z + 60], [r + 20, 0, z + 25], 2.5, Dk, 8);
    mb.lod('');
  } else if (k === 'lspotS') {
    const r = c.dia / 2,
      h = +c.h || 110,
      RC = REFL[c.refl] || REFL.black;
    mb.tag('Основание');
    sanLoft(
      mb,
      [
        seRing(0, 0, r + 4, r + 4, 2, 2, z, 56),
        seRing(0, 0, r + 4, r + 4, 2, 2, z - 3, 56),
        seRing(0, 0, r + 3, r + 3, 2, 2, z - 4.2, 56),
        seRing(0, 0, r - 2, r - 2, 2, 2, z - 4.2, 56)
      ],
      c.col || W,
      false,
      false
    );
    mb.tag('Теневой шов');
    mb.cyl(0, 0, z - 6.5, z - 4.2, r - 2, '#3a3d41', 40);
    mb.tag('Корпус накладного спота');
    sanLoft(
      mb,
      [
        seRing(0, 0, r, r, 2, 2, z - 6.5, 56),
        seRing(0, 0, r, r, 2, 2, z - h + 3, 56),
        seRing(0, 0, r - 1, r - 1, 2, 2, z - h + 0.7, 56),
        seRing(0, 0, r - 3, r - 3, 2, 2, z - h, 56),
        seRing(0, 0, r - 4, r - 4, 2, 2, z - h + 1.5, 56)
      ],
      c.col || W,
      true,
      false
    );
    mb.tag('Антибликовая труба');
    sanLoft(
      mb,
      [seRing(0, 0, r - 4, r - 4, 2, 2, z - h + 1.5, 48), seRing(0, 0, r - 7, r - 7, 2, 2, z - h + 32, 48)],
      RC,
      false,
      false
    );
    mb.tag('Линза LED');
    mb.cyl(0, 0, z - h + 31, z - h + 33, r - 7, lamp, 40);
    mb.lod('n');
    mb.tag('Кольцо линзы');
    sanLoft(
      mb,
      [seRing(0, 0, r - 7, r - 7, 2, 2, z - h + 30.5, 40), seRing(0, 0, r - 12, r - 12, 2, 2, z - h + 30.5, 40)],
      RC,
      false,
      false
    );
    mb.lod('');
  } else if (k === 'lspotG') {
    const r = c.dia / 2,
      sq = c.shape === 'square',
      ex = sq ? 8 : 2,
      ra = r * 0.6,
      ri = ra * 0.56,
      N = 56;
    const R_ = (rad, zz, e2) => seRing(0, 0, rad, rad, e2 ?? ex, e2 ?? ex, zz, N);
    mb.tag('Гипсовый корпус (заподлицо, под шпаклёвку)');
    // the face flush with the ceiling, then a soft fillet into the trumpet-shaped funnel
    sanStrip(mb, R_(r, z), R_(ra + 5, z), '#f7f6f2');
    const funnel = [R_(ra + 5, z), R_(ra + 2.2, z + 0.8), R_(ra + 0.6, z + 2.6), R_(ra, z + 5)];
    for (let i = 1; i <= 6; i++) {
      const t = i / 6,
        ease = 1 - (1 - t) * (1 - t);
      funnel.push(R_(ra - (ra - ri) * ease, z + 5 + 40 * t, sq ? Math.max(2, ex - (ex - 2) * t) : 2));
    }
    sanLoft(mb, funnel, '#f3f2ed', false, false);
    mb.tag('Антибликовая труба');
    sanLoft(mb, [R_(ri, z + 45, 2), R_(ri - 1.5, z + 47, 2), R_(ri - 1.5, z + 68, 2)], '#1d1f22', false, false);
    mb.tag('Модуль LED (утоплен)');
    mb.cyl(0, 0, z + 66, z + 68, ri - 1.5, lamp, 40);
    mb.lod('n');
    mb.tag('Кольцо линзы');
    sanStrip(mb, R_(ri - 1.5, z + 65.6, 2), R_(ri - 6, z + 65.6, 2), '#2a2c30');
    mb.tag('Гипсовое тело над потолком');
    sanLoft(mb, [R_(r, z), R_(r, z + 62), R_(r - 6, z + 70), R_(ri + 12, z + 70)], '#e9e7e1', false, false);
    mb.tag('Радиатор модуля');
    mb.cyl(0, 0, z + 70, z + 100, ri + 6, '#9aa1a9', 32);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      mb.obox(
        [Math.cos(a) * (ri + 6), Math.sin(a) * (ri + 6), z + 88],
        [Math.cos(a) * (ri + 13), Math.sin(a) * (ri + 13), z + 88],
        2,
        24,
        '#a7adb3'
      );
    }
    mb.lod('');
  } else if (k === 'lspotH') {
    const r = c.dia / 2;
    mb.tag('Термокольцо скрытого монтажа');
    mb.cyl(0, 0, z, z + 8, r + 10, '#d6d3cc', 36);
    mb.tag('Модуль утоплен в отверстии полотна');
    sanLoft(
      mb,
      [seRing(0, 0, r - 1, r - 1, 2, 2, z, 40), seRing(0, 0, r - 1, r - 1, 2, 2, z + 30, 40)],
      '#1f2327',
      false,
      false
    );
    mb.cyl(0, 0, z + 28, z + 31, r - 6, lamp, 28);
    mb.tag('Корпус');
    mb.cyl(0, 0, z + 30, z + 90, r - 4, '#9aa1a9', 24);
  } else if (pendIsNew(e) && (k !== 'lchand' || c.style === 'sputnik' || c.style === 'spider')) {
    pendMesh(e, mb, z);
  } else if (k === 'lchand') {
    const st = c.style || 'globes',
      n = Math.max(3, c.arms | 0 || 6),
      drop = pendDrop(e, z),
      R = (+c.dia || 700) / 2,
      col = c.col,
      zc = z - drop;
    mb.tag('Чашка крепления');
    if (st === 'rings' || st === 'cluster') {
      const cr = st === 'cluster' ? Math.max(130, R * 0.6) : 70;
      lathe(
        mb,
        [
          [0.1, z - 24],
          [cr - 3, z - 24],
          [cr, z - 21],
          [cr, z]
        ],
        0,
        0,
        col,
        56
      );
    } else
      lathe(
        mb,
        [
          [0.1, z - 30],
          [50, z - 30],
          [56, z - 24],
          [60, z - 6],
          [60, z]
        ],
        0,
        0,
        col,
        48
      );
    if (st === 'globes') {
      // branching chandelier: a stem, a hub and straight thin arms with opal globes at two levels
      mb.tag('Штанга');
      if (pendIsNew(e) && c.susp)
        pendSuspension(mb, c.susp, [0, 0, z - 30], [0, 0, zc + 18], { scol: c.scol, col, maxLinks: 60 });
      else mb.cyl(0, 0, zc + 18, z - 30, 6, col, 20);
      mb.tag('Центральный узел');
      globe(mb, 0, 0, zc, 20, col, 32);
      const gR = Math.max(45, Math.min(90, R * 0.16));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + (i % 2 ? TAU / n / 2 : 0) * 0,
          up = i % 2 ? -0.32 : 0.42,
          rr = i % 2 ? R * 0.78 : R,
          ca = Math.cos(a),
          sa = Math.sin(a);
        const end = [ca * rr, sa * rr, zc + rr * up];
        mb.tag('Рожки');
        mb.tube([ca * 18, sa * 18, zc], end, 4, col, 14);
        mb.tag('Держатели плафонов');
        const ux = end[0] - ca * 14,
          uy = end[1] - sa * 14;
        mb.tube([ux, uy, end[2]], end, 9, col, 20);
        mb.lod('n');
        mb.tube([ux - ca * 3, uy - sa * 3, end[2]], [ux, uy, end[2]], 11, col, 20);
        mb.lod('');
        mb.tag('Плафоны (опал)');
        globe(mb, end[0] + ca * gR, end[1] + sa * gR, end[2], gR, OPAL, 40);
      }
    } else if (st === 'rings') {
      // three horizontal LED rings at staggered heights, each on three thin wires
      const rs = [R, R * 0.7, R * 0.42],
        hs = [0, 110, 220];
      rs.forEach((rr, j) => {
        const zt = zc + hs[j],
          w = 14,
          h = 26,
          zb = zt - h,
          N = 96,
          rg = (rad, zz) => seRing(0, 0, rad, rad, 2, 2, zz, N);
        mb.tag('Кольца');
        sanLoft(
          mb,
          [
            rg(rr + w - 3, zb),
            rg(rr + w, zb + 3),
            rg(rr + w, zt - 3),
            rg(rr + w - 3, zt),
            rg(rr - w + 3, zt),
            rg(rr - w, zt - 3),
            rg(rr - w, zb + 3),
            rg(rr - w + 3, zb),
            rg(rr + w - 3, zb)
          ],
          col,
          false,
          false
        );
        mb.tag('Рассеиватель (опал)');
        sanStrip(mb, rg(rr + w - 3, zb - 0.6), rg(rr - w + 3, zb - 0.6), lamp);
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * TAU + j * 0.7;
          mb.tag('Тросы');
          if (pendIsNew(e) && c.susp)
            pendSuspension(
              mb,
              c.susp,
              [Math.cos(a) * 30, Math.sin(a) * 30, z - 21],
              [Math.cos(a) * rr, Math.sin(a) * rr, zt],
              { scol: c.scol, col, maxLinks: 20 }
            );
          else
            mb.tube(
              [Math.cos(a) * rr, Math.sin(a) * rr, zt],
              [Math.cos(a) * 30, Math.sin(a) * 30, z - 21],
              0.8,
              '#9aa1a9',
              6
            );
        }
      });
    } else {
      // cluster: opal globes of three sizes at different heights under a round canopy
      const cnt = Math.max(3, n),
        cr = Math.max(130, R * 0.6) - 30;
      for (let i = 0; i < cnt; i++) {
        const a = i * 2.39996,
          rr = cr * Math.sqrt((i + 0.5) / cnt),
          x = Math.cos(a) * rr,
          y = Math.sin(a) * rr,
          gR = [55, 72, 45][i % 3],
          zg = zc + 240 - ((i * 173) % 480);
        mb.tag('Подвесы (кабель)');
        if (pendIsNew(e) && c.susp)
          pendSuspension(mb, c.susp, [x, y, z - 24], [x, y, zg + gR + 30], { scol: c.scol, col, maxLinks: 12 });
        else mb.cyl(x, y, zg + gR + 30, z - 24, 1.6, '#1d1f22', 8);
        mb.tag('Держатели плафонов');
        lathe(
          mb,
          [
            [2, zg + gR + 30],
            [8, zg + gR + 26],
            [12, zg + gR + 8],
            [12, zg + gR - 2]
          ],
          x,
          y,
          col,
          24
        );
        mb.tag('Плафоны (опал)');
        globe(mb, x, y, zg, gR, OPAL, 40);
      }
    }
  } else if (k === 'lpend') {
    const drop = +c.drop || 700,
      R = (+c.dia || 350) / 2,
      n = Math.max(1, c.n | 0);
    const pts = n === 1 ? [[0, 0]] : Array.from({ length: n }, (_, i) => [(i - (n - 1) / 2) * (R * 2 + 150), 0]);
    mb.tag('Чашка крепления');
    mb.cyl(0, 0, z - 30, z, Math.max(60, n > 1 ? (n * (R * 2 + 150)) / 2 : 60), c.col, 28);
    for (const [x, y] of pts) {
      mb.tag('Подвес (кабель)');
      mb.cyl(x, y, z - drop, z - 30, 2.5, Dk, 8);
      const zt = z - drop;
      mb.tag('Плафон');
      if (c.shape === 'sphere')
        sanLoft(
          mb,
          [
            seRing(x, y, 12, 12, 2, 2, zt, 28),
            seRing(x, y, R * 0.8, R * 0.8, 2, 2, zt - R * 0.4, 28),
            seRing(x, y, R, R, 2, 2, zt - R, 28),
            seRing(x, y, R * 0.8, R * 0.8, 2, 2, zt - R * 1.6, 28),
            seRing(x, y, 10, 10, 2, 2, zt - R * 2, 28)
          ],
          '#f6f3ea',
          true,
          true
        );
      else if (c.shape === 'cylinder')
        sanLoft(
          mb,
          [seRing(x, y, R * 0.6, R * 0.6, 2, 2, zt, 28), seRing(x, y, R * 0.6, R * 0.6, 2, 2, zt - R * 1.4, 28)],
          c.col,
          true,
          false
        );
      else
        sanLoft(
          mb,
          [
            seRing(x, y, 18, 18, 2, 2, zt, 32),
            seRing(x, y, R * 0.45, R * 0.45, 2, 2, zt - R * 0.25, 32),
            seRing(x, y, R * 0.85, R * 0.85, 2, 2, zt - R * 0.55, 32),
            seRing(x, y, R, R, 2, 2, zt - R * 0.7, 32)
          ],
          c.col,
          true,
          false
        );
      mb.tag('Лампа');
      mb.cyl(x, y, zt - R * 0.55, zt - R * 0.25, 25, lamp, 16);
    }
  } else if (k === 'lpendL') {
    const L = +c.L || 1200,
      drop = +c.drop || 700,
      ms = c.side === 'R' ? -1 : 1,
      off = ms * (L / 2 - 90),
      zb = z - drop - 70,
      zt = z - drop;
    // the insertion point is the feed: the hanger at one end with the power cable; the body runs to the other side
    const MB0 = mb;
    mb = MB((x, y, zz) => [x + off, y, zz]);
    mb.smooth(true);
    mb.tag('Чашки крепления');
    for (const sx of [-1, 1]) {
      const x = sx * (L / 2 - 90);
      sanLoft(
        mb,
        [
          seRing(x, 0, 32, 32, 2, 2, z, 40),
          seRing(x, 0, 32, 32, 2, 2, z - 10, 40),
          seRing(x, 0, 30.5, 30.5, 2, 2, z - 12, 40),
          seRing(x, 0, 4, 4, 2, 2, z - 12, 40)
        ],
        c.col,
        false,
        false
      );
      mb.tag('Тросы');
      mb.cyl(x, 0, zt + 18, z - 12, 0.9, '#9aa1a9', 8);
      mb.lod('n');
      mb.tag('Цанговые зажимы троса');
      mb.cyl(x, 0, zt, zt + 18, 4, CH, 16, undefined, 2.5);
      mb.cyl(x, 0, z - 22, z - 12, 3.5, CH, 16);
      mb.lod('');
    }
    mb.lod('n');
    mb.tag('Кабель питания');
    mb.cyl(-ms * (L / 2 - 90) + 14, 0, zt, z - 12, 2.2, Dk, 10);
    mb.lod('');
    mb.tag('Корпус линейного светильника');
    mb.rbox(-L / 2 + 3, -30, zb, L / 2 - 3, 30, zt, 4, c.col, 3);
    mb.tag('Торцевые заглушки');
    mb.rbox(-L / 2, -30.5, zb - 0.5, -L / 2 + 4, 30.5, zt + 0.5, 2, '#2f3236', 2);
    mb.rbox(L / 2 - 4, -30.5, zb - 0.5, L / 2, 30.5, zt + 0.5, 2, '#2f3236', 2);
    mb.tag('Рассеиватель (опал)');
    mb.box(-L / 2 + 6, -24, zb - 0.5, L / 2 - 6, 24, zb + 6, '#1f2124');
    mb.rbox(-L / 2 + 8, -21, zb + 1, L / 2 - 8, 21, zb + 8, 6, lamp, 3);
    for (const m of mb.meshes()) {
      MB0.tag(m.tag);
      MB0.lod(m.lod);
      MB0.smooth(!!m.smooth);
      MB0.raw(m.color, m.op, m.pos);
    }
    MB0.lod('');
    MB0.smooth(true);
    mb = MB0;
  } else if (k === 'lring') {
    const R = (+c.dia || 800) / 2,
      w = (+c.sec || 40) / 2,
      h = +c.h || 50,
      drop = +c.drop || 700,
      zt = z - drop,
      zb = zt - h,
      N = 96,
      rr = Math.min(4, w / 3);
    const ring = (rad, zz) => seRing(0, 0, rad, rad, 2, 2, zz, N);
    mb.tag('Кольцо');
    // rectangular section with rounded edges, closed round the ring
    sanLoft(
      mb,
      [
        ring(R + w - rr, zb),
        ring(R + w, zb + rr),
        ring(R + w, zt - rr),
        ring(R + w - rr, zt),
        ring(R - w + rr, zt),
        ring(R - w, zt - rr),
        ring(R - w, zb + rr),
        ring(R - w + rr, zb),
        ring(R + w - rr, zb)
      ],
      c.col,
      false,
      false
    );
    mb.tag('Рассеиватель (опал)');
    const lit = c.lit || 'down';
    if (lit === 'down' || lit === 'updown') sanStrip(mb, ring(R + w - 5, zb - 0.6), ring(R - w + 5, zb - 0.6), lamp);
    if (lit === 'updown') sanStrip(mb, ring(R + w - 5, zt + 0.6), ring(R - w + 5, zt + 0.6), lamp);
    if (lit === 'in') sanStrip(mb, ring(R - w - 0.6, zb + 6), ring(R - w - 0.6, zt - 6), lamp);
    if (lit === 'out') sanStrip(mb, ring(R + w + 0.6, zb + 6), ring(R + w + 0.6, zt - 6), lamp);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + TAU / 12,
        x = Math.cos(a) * R,
        y = Math.sin(a) * R;
      mb.tag('Тросы');
      mb.cyl(x, y, zt + 16, z - 8, 0.9, '#9aa1a9', 8);
      mb.tag('Чашки крепления');
      mb.cyl(x, y, z - 8, z, 18, c.col, 28, undefined, 18);
      mb.lod('n');
      mb.tag('Цанговые зажимы троса');
      mb.cyl(x, y, zt, zt + 16, 4, CH, 16, undefined, 2.5);
      mb.lod('');
    }
    // power runs up beside the first suspension wire into its canopy
    const a0 = TAU / 12,
      px = Math.cos(a0) * R + Math.cos(a0 + Math.PI / 2) * 12,
      py = Math.sin(a0) * R + Math.sin(a0 + Math.PI / 2) * 12;
    mb.tag('Кабель питания');
    mb.cyl(px, py, zt, z - 8, 2.2, Dk, 10);
    mb.tag('Чашка с вводом питания');
    mb.cyl(Math.cos(a0) * R, Math.sin(a0) * R, z - 14, z - 8, 30, c.col, 32, undefined, 30);
  } else if (k === 'lsurf') {
    const r = (+c.dia || 360) / 2;
    mb.tag('Светильник накладной');
    sanLoft(
      mb,
      [
        seRing(0, 0, r, r, 2, 2, z, 48),
        seRing(0, 0, r, r, 2, 2, z - (c.h || 60) + 15, 48),
        seRing(0, 0, r - 15, r - 15, 2, 2, z - (c.h || 60), 48)
      ],
      '#f6f3ea',
      false,
      true
    );
  } else if (k === 'lwall') {
    const st = { cyl: 'updown', cone: 'arm' }[c.shape] || c.shape || 'updown',
      col = c.col;
    if (st === 'updown') {
      // up-down cylinder on a short arm
      mb.tag('Основание бра');
      mb.rbox(-32, -10, z - 50, 32, 0, z + 50, 5, col, 3);
      mb.tag('Кронштейн');
      mb.rbox(-12, -60, z - 12, 12, -10, z + 12, 4, col, 3);
      mb.tag('Корпус бра');
      lathe(
        mb,
        [
          [30, z - 85],
          [42, z - 82],
          [44, z - 78],
          [44, z + 78],
          [42, z + 82],
          [30, z + 85]
        ],
        0,
        -104,
        col,
        48
      );
      mb.tag('Свет вверх и вниз');
      mb.cyl(0, -104, z - 82, z - 76, 30, lamp, 40);
      mb.cyl(0, -104, z + 76, z + 82, 30, lamp, 40);
    } else if (st === 'globe') {
      mb.tag('Основание бра');
      mb.sweep(
        [
          [0, 0, z],
          [0, -10, z]
        ],
        55,
        col,
        48
      );
      mb.sweep(
        [
          [0, -10, z],
          [0, -14, z]
        ],
        50,
        col,
        48
      );
      mb.tag('Кронштейн');
      mb.tube([0, -14, z], [0, -130, z], 6, col, 16);
      mb.tag('Держатель плафона');
      mb.sweep(
        [
          [0, -122, z + 6],
          [0, -122, z + 26]
        ],
        16,
        col,
        24
      );
      mb.tag('Плафон (опал)');
      globe(mb, 0, -122, z + 26 + 85, 85, OPAL, 48);
    } else if (st === 'arm') {
      // swing-arm reading light: wall plate, knuckle, two arm sections and a dome shade
      mb.tag('Основание бра');
      mb.rbox(-30, -14, z - 70, 30, 0, z + 70, 6, col, 3);
      mb.tag('Шарнир');
      mb.cyl(0, -34, z - 30, z + 30, 12, col, 24);
      mb.rbox(-8, -26, z - 8, 8, -14, z + 8, 3, col, 2);
      mb.tag('Рычаг');
      mb.tube([0, -34, z + 10], [180, -150, z + 10], 6, col, 16);
      mb.cyl(180, -150, z - 6, z + 26, 10, col, 24);
      mb.tube([180, -150, z + 18], [150, -330, z + 18], 5, col, 16);
      mb.tag('Плафон');
      const sx = 150,
        sy = -340,
        top = z + 30;
      lathe(
        mb,
        [
          [8, top],
          [30, top - 6],
          [70, top - 60],
          [90, top - 120],
          [88, top - 122],
          [68, top - 62],
          [28, top - 10],
          [6, top - 4]
        ],
        sx,
        sy,
        col,
        48
      );
      mb.tag('Лампа');
      mb.cyl(sx, sy, top - 100, top - 40, 22, lamp, 24);
      mb.lod('n');
      mb.tag('Выключатель на плафоне');
      mb.cyl(sx + 8, sy, top, top + 8, 5, '#2a2c30', 16);
      mb.lod('');
    } else {
      // linear wall bar with light up and down
      mb.tag('Основание бра');
      for (const x of [-150, 150]) mb.rbox(x - 12, -40, z - 12, x + 12, 0, z + 12, 4, col, 3);
      mb.tag('Корпус бра');
      mb.rbox(-240, -70, z - 22, 240, -40, z + 22, 6, col, 3);
      mb.tag('Рассеиватель (опал)');
      mb.box(-232, -66, z - 23, 232, -44, z - 21, lamp);
      mb.box(-232, -66, z + 21, 232, -44, z + 23, lamp);
    }
    if (c.sw === 'own') {
      mb.lod('n');
      mb.tag('Выключатель на корпусе');
      mb.rbox(36, -14, z - 46, 48, -6, z - 26, 2, '#2a2c30', 2);
      mb.lod('');
    }
  }
  mb.smooth(false);
}
// light options panel
export function devCfgPanel(e) {
  if (e.type !== 'dev' || !LCD[e.kind]) return '';
  const c = lcOf(e),
    k = e.kind;
  const R = [];
  if (/^lspot/.test(k)) {
    R.push(
      ['Диаметр, мм', 'lc.dia', 'n'],
      ['Мощность, Вт', 'pw', 'n'],
      [
        'Цветовая температура, К',
        'lc.cct',
        's',
        [
          [2700, '2700 К'],
          [3000, '3000 К'],
          [4000, '4000 К']
        ]
      ],
      [
        'Угол луча, °',
        'lc.beam',
        's',
        [
          [15, '15°'],
          [24, '24°'],
          [36, '36°'],
          [60, '60°']
        ]
      ]
    );
    if (k !== 'lspotS') R.push(['Отверстие (вырез), мм', 'lc.cut', 'n']);
    if (k === 'lspotG')
      R.push([
        'Форма',
        'lc.shape',
        's',
        [
          ['round', 'круглый'],
          ['square', 'квадратный']
        ]
      ]);
    if (k === 'lspotS') R.push(['Высота корпуса, мм', 'lc.h', 'n']);
    if (k === 'lspot' || k === 'lspotS')
      R.push(
        [
          'Отражатель',
          'lc.refl',
          's',
          [
            ['black', 'чёрный антиблик'],
            ['white', 'белый'],
            ['gold', 'золото'],
            ['chrome', 'хром']
          ]
        ],
        ['Цвет корпуса', 'lc.col', 'c']
      );
  }
  if (PEND_KINDS.includes(k)) R.push(...pendRows(e));
  if (false && k === 'lchand')
    R.push(
      [
        'Вид',
        'lc.style',
        's',
        [
          ['globes', 'ветви с опаловыми шарами'],
          ['rings', 'три светящихся кольца'],
          ['cluster', 'гроздь шаров на подвесах']
        ]
      ],
      [
        (c.style || 'globes') === 'rings' ? 'Рожков (не используется)' : c.style === 'cluster' ? 'Шаров' : 'Ветвей',
        'lc.arms',
        'n'
      ],
      ['Длина подвеса, мм', 'lc.drop', 'n'],
      ['Диаметр, мм', 'lc.dia', 'n'],
      ['Цвет металла', 'lc.col', 'c'],
      ['Мощность, Вт', 'pw', 'n']
    );
  if (k === 'lpend')
    R.push(
      [
        'Форма',
        'lc.shape',
        's',
        [
          ['dome', 'купол'],
          ['sphere', 'шар'],
          ['cylinder', 'цилиндр']
        ]
      ],
      ['Количество (каскад в ряд)', 'lc.n', 'n'],
      ['Длина подвеса, мм', 'lc.drop', 'n'],
      ['Диаметр, мм', 'lc.dia', 'n'],
      ['Цвет', 'lc.col', 'c'],
      ['Мощность, Вт', 'pw', 'n']
    );
  if (k === 'lring')
    R.push(
      ['Диаметр, мм', 'lc.dia', 'n'],
      ['Ширина сечения, мм', 'lc.sec', 'n'],
      ['Высота сечения, мм', 'lc.h', 'n'],
      ['Длина подвеса, мм', 'lc.drop', 'n'],
      [
        'Свет',
        'lc.lit',
        's',
        [
          ['down', 'вниз'],
          ['updown', 'вниз и вверх'],
          ['in', 'внутрь кольца'],
          ['out', 'наружу']
        ]
      ],
      ['Цвет', 'lc.col', 'c'],
      ['Мощность, Вт', 'pw', 'n']
    );
  if (k === 'lpendL')
    R.push(
      [
        'Вывод питания',
        'lc.side',
        's',
        [
          ['L', 'с одного конца (точка установки — у левого троса)'],
          ['R', 'с другого конца']
        ]
      ],
      ['Длина, мм', 'lc.L', 'n'],
      ['Длина подвеса, мм', 'lc.drop', 'n'],
      ['Цвет', 'lc.col', 'c'],
      ['Мощность, Вт', 'pw', 'n']
    );
  if (k === 'lwall')
    R.push(
      [
        'Включение',
        'lc.sw',
        's',
        [
          ['group', 'выключатель на стене (группа освещения)'],
          ['own', 'выключатель на самом бра (постоянное питание)']
        ]
      ],
      [
        'Вид',
        'lc.shape',
        's',
        [
          ['updown', 'цилиндр — свет вверх и вниз'],
          ['globe', 'опаловый шар на кронштейне'],
          ['arm', 'на поворотном рычаге (для чтения)'],
          ['linear', 'линейное, свет вверх и вниз']
        ]
      ],
      ['Цвет', 'lc.col', 'c'],
      ['Высота, мм', 'z', 'n'],
      ['Мощность, Вт', 'pw', 'n']
    );
  let note = '';
  const ck = ceilKindAt(e.p);
  if (DEVK[k].mount === 'ceil') {
    if (ck && ck.kind === 'stretch' && /^lspot$|lspotG/.test(k))
      note = 'На натяжном потолке: встраиваемый спот ставится на закладную платформу и термокольцо.';
    if (ck && ck.kind === 'stretch' && k === 'lspotH')
      note = 'Скрытый спот: закладная + специальное кольцо, полотно заводится внутрь — без видимой рамки.';
    if (ck && ck.kind === 'gkl' && k === 'lspotH')
      note = 'Скрытый спот рассчитан на натяжной потолок — для ГКЛ возьмите гипсовый или встраиваемый.';
    if (!ck && /lspot$|lspotG|lspotH/.test(k))
      note = 'Встраиваемому светильнику нужен подвесной/натяжной потолок — на этом месте потолок не задан.';
    if (
      ck &&
      ck.kind === 'stretch' &&
      (k === 'lchand' || k === 'lpend' || k === 'lpendL' || k === 'lring' || k === 'lsurf')
    )
      note =
        'Натяжной потолок: под люстру/подвес — закладная (брус/фанера) на подвесах до плиты, крюк или монтажная планка через неё.';
  }
  if (k === 'lwall' && c.sw === 'own')
    note =
      'Бра со своим выключателем: питание постоянное (как у розеточной группы или от группы освещения без клавиши) — выключатель на стене не нужен.';
  return xGroups(e, [
    [
      'Светильник',
      `${e.pw || 0} Вт`,
      xRows({ ...e, lc: c }, R) + (note ? `<dt></dt><dd class="info" style="text-align:left">${esc(note)}</dd>` : '')
    ],
    ['Фотометрия и светорасчёт', lcOf(e).ies ? 'IES' : '', photometryRows(e)]
  ]);
}

