/**
 * blocks/plumbing/fixtures
 *
 * Plumbing fixtures registry FIXK and the fixture element type.
 */
import { S, view } from '../../core/document.js';
import { closedSegs } from '../../core/entity-geometry.js';
import { TAU, ctx } from '../../core/env.js';
import { convexHull, dist, fmt, inPoly } from '../../core/geom.js';
import { sanLoft, seRing } from '../../core/loft.js';
import { MB } from '../../core/mesh.js';
import { angleId, profileId, profileReady, profileRowPut } from '../../core/profile.js';
import { slabCut } from '../../core/solids.js';
import { NV, XT } from '../../core/xt.js';
import { libModel, libModelDef, libModelPut, libModelReady, skinPut } from '../catalog/index.js';
import { placeOnWall } from '../commands/index.js';
import { LP, xfLocal } from '../routing/index.js';
import { cR, esc, xGroups } from '../uikit/index.js';
import { pathPoly, w2s } from '../view2d/index.js';
import { meshGroup } from '../view3d/index.js';
import { mfCabOf } from './manifold.js';
import { fixModelKey } from './mixers.js';
import { fitFixKey, fitFixRows, fitFloorTop } from './pipe-fit.js';
import { PSYS, portsOf } from './pipes.js';
import { PLUMB_CATS, plumbCat, plumbFamily } from './plumb-cat.js';
import {
  PCHR,
  PDARK,
  angleValve,
  basinSiphonId,
  bottleTrap,
  deckMixer,
  gofra,
  handShowerSet,
  plathe,
  rainHead,
  showerPanel,
  wallMixer
} from './plumb-parts.js';
import { floorOf, instGeo, instOf, panOf } from './sanitary-lib.js';

/** Back edge of the kitchen sink from the wall (mm): the flange of the sink model starts here. */
const KS_Y0 = 60;
/** The axis of the kitchen mixer lies this far behind the back edge of the sink flange (mm). */
const KS_MIX = 30;
/** The database record of the kitchen sink (type 'ksink'), or null. */
const ksRec = () => libModelDef('plumbing', 'ksink');
/** Footprint { w, d } of the kitchen sink (mm): the flange of the library model, the settings of the item only while the record is missing. */
function ksSize(e) {
  const r = ksRec();
  return r && r.meta ? { w: r.meta.w, d: r.meta.d } : { w: (e && e.cfg.w) || 540, d: (e && e.cfg.d) || 440 };
}
/* ---------- plumbing fixtures with connection ports ---------- */
export const CER = '#f3f4f6',
  CHR = '#c7ccd2',
  STEELF = '#7b838c';
/** Extra groups of the fixture panel (functions e → [title, text, html] or null) and handlers of the panel buttons (e, action, el, button → true when handled): registered by files of the block. */
export const FIX_INFO = [];
export const FIX_ACT = [];
/**
 * The direction of a water port by fixture kind (docs/MODELS.md, «Вывод воды со стены»): kind → (port, fixture) → local unit vector or null. It is the way a pipe leaves the port,
 * away from the fixture: a port on the wall face (y = 0) of an appliance that stands at the wall — into the wall (0, −1, 0); the inlets at the bottom of a heater — down. The pipe that comes
 * to such a port at 90° gets an elbow (pipe-fit.js, fitPortElbow); a port with an explicit `dir` in K.ports keeps it.
 */
const wallDir = q => (Math.abs(q.y) < 1 ? [0, -1, 0] : null);
export const FIX_PORT_DIR = {
  wcfloor: wallDir,
  sink: wallDir,
  ksink: wallDir,
  mixhid: wallDir,
  bath: wallDir,
  washer: wallDir,
  towel: wallDir,
  mixer: wallDir,
  shsys: wallDir,
  hyg: wallDir,
  boiler: () => [0, 0, -1],
  wheater: () => [0, 0, -1]
};
export const FIXK = {
  wcinst: {
    n: 'Инсталляция + унитаз подвесной',
    cat: 1,
    cfg: () => ({
      frameH: 1120,
      frameD: 150,
      clad: 25,
      bowl: true,
      bowlL: 530,
      bowlW: 360,
      seat: 420,
      btn: 'Хром матовый',
      btnCol: '#c7ccd2'
    }),
    ports: e => [
      { s: 'k', d: 110, x: 0, y: 90, z: 230, n: 'выпуск Ø110' },
      { s: 'hvs', d: 16, x: -150, y: 80, z: 1000, n: 'подвод к бачку ½″' }
    ],
    plan: e => {
      const c = e.cfg,
        y0 = c.frameD + c.clad;
      return [
        {
          poly: [
            [-250, 0],
            [250, 0],
            [250, c.frameD],
            [-250, c.frameD]
          ],
          dash: true
        },
        ...(c.bowl
          ? [
              { ell: [0, y0 + c.bowlL / 2 + 10, c.bowlW / 2, c.bowlL / 2] },
              {
                poly: [
                  [-c.bowlW / 2 + 20, y0],
                  [c.bowlW / 2 - 20, y0]
                ]
              }
            ]
          : [])
      ];
    },
    build(mb, e) {
      const c = e.cfg,
        y0 = c.frameD + c.clad;
      mb.tag('Рама инсталляции');
      for (const x of [-230, 230]) mb.box(x - 20, 10, 0, x + 20, 50, c.frameH, STEELF);
      mb.box(-230, 10, c.frameH - 40, 230, 50, c.frameH, STEELF);
      mb.box(-230, 10, 180, 230, 50, 220, STEELF);
      for (const x of [-230, 230]) mb.box(x - 40, 0, 0, x + 40, c.frameD, 20, STEELF);
      mb.tag('Бачок скрытого монтажа');
      mb.box(-200, 50, 600, 200, 140, 1100, '#d7dbe0');
      mb.tag('Отвод Ø90/110');
      mb.tube([0, 90, 230], [0, y0, 230], 55, '#e9ecef', 16);
      mb.tag('Клавиша смыва');
      mb.box(-123, y0, 930, 123, y0 + 8, 1090, c.btnCol);
      if (c.bowl) {
        mb.tag('Унитаз подвесной');
        mb.box(-c.bowlW / 2 + 20, y0, c.seat - 170, c.bowlW / 2 - 20, y0 + 120, c.seat, CER);
        mb.cyl(0, y0 + c.bowlL / 2 + 40, c.seat - 160, c.seat, c.bowlW / 2, CER, 26, 1, c.bowlW / 2 - 10);
        mb.tag('Сиденье');
        mb.cyl(0, y0 + c.bowlL / 2 + 40, c.seat, c.seat + 18, c.bowlW / 2 - 4, '#ffffff', 26);
      }
    },
    panel: e => [
      ['Высота рамы', 'cfg.frameH', 'n'],
      ['Глубина рамы', 'cfg.frameD', 'n'],
      ['Облицовка перед рамой', 'cfg.clad', 'n'],
      ['Унитаз', 'cfg.bowl', 'b'],
      ['Длина чаши', 'cfg.bowlL', 'n'],
      ['Высота сиденья', 'cfg.seat', 'n'],
      ['Клавиша', 'cfg.btn', 't'],
      ['Цвет клавиши', 'cfg.btnCol', 'c']
    ],
    spec: e => [
      ['wci' + e.cfg.frameH, `Инсталляция для подвесного унитаза, H ${e.cfg.frameH}`],
      ['btn' + e.cfg.btn, `Клавиша смыва (${e.cfg.btn})`],
      ...(e.cfg.bowl ? [['wcb' + e.cfg.bowlL, `Унитаз подвесной, L ${e.cfg.bowlL}, с сиденьем`]] : [])
    ]
  },
  wcfloor: {
    n: 'Унитаз напольный (компакт)',
    cat: 3,
    cfg: () => ({ w: 360, d: 650, h: 780 }),
    ports: e => [
      { s: 'k', d: 110, x: 0, y: 180, z: 180, n: 'выпуск' },
      { s: 'hvs', d: 16, x: -160, y: 40, z: 200, n: 'подвод ½″' }
    ],
    plan: e => [
      {
        poly: [
          [-e.cfg.w / 2, 0],
          [e.cfg.w / 2, 0],
          [e.cfg.w / 2, 180],
          [-e.cfg.w / 2, 180]
        ]
      },
      { ell: [0, 180 + (e.cfg.d - 180) / 2, e.cfg.w / 2 - 10, (e.cfg.d - 180) / 2] }
    ],
    build(mb, e) {
      const c = e.cfg;
      mb.tag('Бачок');
      mb.box(-c.w / 2, 10, 400, c.w / 2, 180, c.h, CER);
      mb.tag('Унитаз');
      mb.cyl(0, 180 + (c.d - 180) / 2, 0, 400, c.w / 2 - 30, CER, 24, 1, c.w / 2 - 10);
      mb.box(-c.w / 2 + 40, 60, 0, c.w / 2 - 40, 200, 400, CER);
    },
    panel: e => [
      ['Ширина', 'cfg.w', 'n'],
      ['Глубина', 'cfg.d', 'n']
    ],
    spec: e => [['wcf', 'Унитаз-компакт напольный']]
  },
  sink: {
    n: 'Раковина',
    cat: 3,
    cfg: () => ({ w: 600, d: 460, h: 850, type: 'cab', mixer: 'deck', cabCol: '#e9ecef' }),
    ports: e => [
      { s: 'hvs', d: 16, x: -60, y: 0, z: 550, n: 'ХВС ½″' },
      { s: 'gvs', d: 16, x: 60, y: 0, z: 550, n: 'ГВС ½″' },
      { s: 'k', d: 50, x: 0, y: 0, z: 450, n: 'канализация Ø50' }
    ],
    plan: e => [
      {
        poly: [
          [-e.cfg.w / 2, 0],
          [e.cfg.w / 2, 0],
          [e.cfg.w / 2, e.cfg.d],
          [-e.cfg.w / 2, e.cfg.d]
        ]
      },
      { ell: [0, e.cfg.d * 0.55, e.cfg.w * 0.36, e.cfg.d * 0.33] }
    ],
    k3: e => {
      const ty = e.cfg.type;
      return libModelReady(basinSiphonId(ty === 'cab' ? 'closed' : 'open'));
    },
    build(mb, e) {
      const c = e.cfg,
        w = c.w,
        d = c.d,
        h = c.h,
        ty = c.type;
      const by = d * 0.52,
        a = w * 0.36,
        b = d * 0.33;
      mb.smooth(true);
      if (ty === 'cab') {
        // vanity: carcass on a recessed plinth, two drawers with a handle groove
        // carcass of 16 mm boards, hollow inside: the bowl and the trap go into it
        const T = 16,
          x0 = -w / 2 + 10,
          x1 = w / 2 - 10,
          yb = 12,
          yf = d - 26,
          zb = 250,
          zt = h - 17;
        mb.tag('Тумба: боковины');
        mb.box(x0, yb, zb, x0 + T, yf, zt, c.cabCol);
        mb.box(x1 - T, yb, zb, x1, yf, zt, c.cabCol);
        mb.tag('Тумба: дно');
        mb.box(x0 + T, yb, zb, x1 - T, yf, zb + T, c.cabCol);
        mb.tag('Тумба: задняя стенка');
        mb.box(x0 + T, yb, zb + T, x1 - T, yb + 4, zt, c.cabCol);
        mb.tag('Тумба: царги');
        mb.box(x0 + T, yf - 30, zt - T, x1 - T, yf, zt, c.cabCol);
        mb.box(x0 + T, yb, zt - T, x1 - T, yb + 30, zt, c.cabCol);
        const zs = [250, (250 + h - 17) / 2, h - 17];
        for (let i = 0; i < 2; i++) {
          const z0 = zs[i] + (i ? 1.5 : 0),
            z1 = zs[i + 1] - (i ? 0 : 1.5);
          mb.tag('Фасады ящиков');
          mb.rbox(-w / 2 + 10, d - 26, z0, w / 2 - 10, d - 8, z1, 2, c.cabCol, 2);
          mb.lod('n');
          mb.tag('Паз-ручка');
          const zg = Math.min(z1, h - 64);
          mb.box(-w / 2 + 14, d - 9.5, zg - 16, w / 2 - 14, d - 7.8, zg, '#3a3d41');
          mb.lod('');
        }
      }
      if (ty === 'top') {
        // countertop with a vessel basin
        mb.tag('Столешница');
        mb.rbox(-w / 2, 0, h - 30, w / 2, d, h, 3, c.topCol || '#b48a5c', 2);
        const R = Math.min(a, b) * 1.15;
        mb.tag('Раковина накладная');
        plathe(
          mb,
          [
            [0.1, h],
            [R * 0.55, h],
            [R * 0.9, h + 40],
            [R, h + 105],
            [R - 3, h + 120],
            [R - 9, h + 118],
            [R - 11, h + 104],
            [R * 0.86, h + 60],
            [R * 0.5, h + 22],
            [18, h + 14]
          ],
          0,
          by,
          CER,
          56
        );
        mb.tag('Донный клапан');
        plathe(
          mb,
          [
            [0.1, h + 14.5],
            [18, h + 14.5],
            [19, h + 16],
            [17, h + 17],
            [0.1, h + 17]
          ],
          0,
          by,
          PCHR,
          32
        );
      } else {
        mb.tag('Раковина');
        // ceramic top with the bowl opening, a front and side skirt, the bowl down to the drain
        const R2 = 22,
          outer = [];
        const corner = (cx, cy, a0) => {
          for (let i = 0; i <= 6; i++) {
            const t = a0 + (i / 6) * (Math.PI / 2);
            outer.push([cx + Math.cos(t) * R2, cy + Math.sin(t) * R2]);
          }
        };
        outer.push([-w / 2, 0], [w / 2, 0]);
        corner(w / 2 - R2, d - R2, 0);
        corner(-w / 2 + R2, d - R2, Math.PI / 2);
        const ringB = (aa, bb, z) => seRing(0, by, aa, bb, 3, 3, z, 48);
        const hole = ringB(a, b, 0).map(p => [p[0], p[1]]);
        slabCut(mb, outer, [hole], h - 16, h, CER);
        mb.rbox(-w / 2, d - 16, h - 60, w / 2, d, h, 6, CER, 3);
        mb.rbox(-w / 2, 0, h - 60, -w / 2 + 16, d, h, 6, CER, 3);
        mb.rbox(w / 2 - 16, 0, h - 60, w / 2, d, h, 6, CER, 3);
        sanLoft(
          mb,
          [
            ringB(a, b, h),
            ringB(a * 0.98, b * 0.97, h - 25),
            ringB(a * 0.9, b * 0.85, h - 70),
            ringB(a * 0.66, b * 0.6, h - 115),
            ringB(a * 0.32, b * 0.3, h - 135),
            ringB(20, 20, h - 138)
          ],
          CER,
          false,
          false
        );
        mb.tag('Донный клапан');
        plathe(
          mb,
          [
            [0.1, h - 137.5],
            [20, h - 137.5],
            [21, h - 136],
            [19, h - 135],
            [0.1, h - 135]
          ],
          0,
          by,
          PCHR,
          32
        );
        mb.lod('n');
        mb.tag('Перелив');
        mb.box(-16, by - b * 0.97 - 1, h - 46, 16, by - b * 0.97 + 1.2, h - 38, '#2a2c30');
        mb.lod('');
      }
      if (!c.mixModel || !FIXK.sink.mixHook || !FIXK.sink.mixHook(mb, e)) {
        if (c.mixer === 'deck') {
          deckMixer(mb, 0, ty === 'top' ? 40 : 52, h, PCHR, ty === 'top' ? 300 : 160);
          for (const sx of [-1, 1])
            angleValve(mb, sx * 60, 550, sx * 8, ty === 'top' ? 40 : 52, h - (ty === 'top' ? 30 : 16), sx);
        } else wallMixer(mb, 0, h + 200);
      }
      bottleTrap(mb, 0, by, ty === 'top' ? h - 30 : h - 138, 450, ty === 'cab' ? 'closed' : 'open');
      mb.smooth(false);
    },
    panel: e => [
      ['Ширина', 'cfg.w', 'n'],
      ['Глубина', 'cfg.d', 'n'],
      ['Высота борта', 'cfg.h', 'n'],
      [
        'Монтаж',
        'cfg.type',
        's',
        [
          ['cab', 'на тумбе'],
          ['wall', 'подвесная'],
          ['top', 'на столешнице']
        ]
      ],
      [
        'Смеситель',
        'cfg.mixer',
        's',
        [
          ['deck', 'на раковине'],
          ['wall', 'настенный (встраиваемый)']
        ]
      ],
      ['Цвет тумбы', 'cfg.cabCol', 'c']
    ],
    spec: e => [
      ['sk' + e.cfg.w, `Раковина ${e.cfg.w} мм${e.cfg.type === 'cab' ? ' с тумбой' : ''}`],
      [
        'mx' + e.cfg.mixer,
        e.cfg.mixer === 'deck'
          ? 'Смеситель для раковины'
          : 'Смеситель для раковины встраиваемый (скрытая + внешняя часть)'
      ],
      ['sf50', 'Сифон для раковины']
    ]
  },
  ksink: {
    n: 'Мойка кухонная',
    cat: 3,
    cfg: () => ({ w: ksSize().w, d: ksSize().d, h: 870 }),
    ports: e => [
      { s: 'hvs', d: 16, x: -80, y: 0, z: 450, n: 'ХВС' },
      { s: 'gvs', d: 16, x: 80, y: 0, z: 450, n: 'ГВС' },
      { s: 'k', d: 50, x: 0, y: 0, z: 350, n: 'канализация Ø50' }
    ],
    plan: e => {
      const { w, d } = ksSize(e);
      return [
        {
          poly: [
            [-w / 2, KS_Y0],
            [w / 2, KS_Y0],
            [w / 2, d + KS_Y0],
            [-w / 2, d + KS_Y0]
          ]
        }
      ];
    },
    k3: e => [libModelReady((ksRec() || {}).id), libModelReady((libModelDef('plumbing', 'kmix') || {}).id)],
    build(mb, e) {
      const h = e.cfg.h,
        y0 = KS_Y0,
        rec = ksRec(),
        top = h + 1.5, // the flange of the sink lies 1.5 mm over the worktop
        dy = rec && rec.meta ? rec.meta.drainY : 200, // the drain of the model, from the back edge
        cy = y0 + dy,
        sm = rec ? libModel(rec.id) : null,
        mm = libModelDef('plumbing', 'kmix'),
        mx = mm ? libModel(mm.id) : null,
        my = y0 - KS_MIX; // the axis of the mixer stands behind the back edge of the flange
      mb.smooth(true);
      // the sink and the mixer are manufacturer models (Omoikiri): nothing is drawn until they are loaded
      if (sm) libModelPut(mb, sm, ['body'], (x, y, z) => [x, y0 + y, top + z]);
      if (mx) libModelPut(mb, mx, ['body'], (x, y, z) => [x, my + y, top + z]);
      for (const sx of [-1, 1]) angleValve(mb, sx * 80, 450, sx * 8, my, h - 10, sx);
      mb.tag('Сифон');
      const zt = top - (rec && rec.meta ? rec.meta.depth : 200) - 12; // under the bottom of the bowl
      mb.tube([0, cy, zt], [0, cy, zt - 90], 20, '#e9ebee', 24);
      plathe(
        mb,
        [
          [0.1, zt - 230],
          [34, zt - 230],
          [40, zt - 222],
          [40, zt - 110],
          [32, zt - 90],
          [20, zt - 86]
        ],
        0,
        cy,
        '#e9ebee',
        40
      );
      mb.tag('Гофра сифона');
      gofra(
        mb,
        [
          [0, cy, zt - 150],
          [0, cy - 70, zt - 150],
          [0, 70, 350],
          [0, 0, 350]
        ],
        20,
        '#e3e5e8',
        60
      );
      mb.smooth(false);
    },
    panel: e => [['Высота столешницы', 'cfg.h', 'n']],
    spec: e => [
      ['ks' + ksSize(e).w, `Мойка кухонная ${ksSize(e).w} мм`],
      ['kmx', 'Смеситель кухонный'],
      ['ksf', 'Сифон для мойки']
    ]
  },
  mixhid: {
    n: 'Смеситель скрытого монтажа (душевая система)',
    cat: 3,
    cfg: () => ({ z: 1100, thermo: true, trop: 'ceil', tropD: 300, hand: true, spout: false }),
    ports: e => [
      { s: 'hvs', d: 16, x: -75, y: 0, z: e.cfg.z - 20, n: 'ХВС ½″' },
      { s: 'gvs', d: 16, x: 75, y: 0, z: e.cfg.z - 20, n: 'ГВС ½″' }
    ],
    plan: e => [
      {
        poly: [
          [-90, -60],
          [90, -60],
          [90, 0],
          [-90, 0]
        ],
        dash: true
      },
      ...(e.cfg.trop !== 'none' ? [{ circ: [0, 450, e.cfg.tropD / 2], dash: true }] : [])
    ],
    build(mb, e) {
      const c = e.cfg;
      mb.smooth(true);
      mb.tag('Скрытая часть (корпус)');
      mb.box(-70, -90, c.z - 110, 70, -12, c.z + 110, '#9aa1a9');
      showerPanel(mb, c.z, c.thermo);
      const sq = c.tropSq === true;
      if (c.trop === 'ceil') {
        const zc = S.ceil;
        mb.tag('Потолочный кронштейн');
        plathe(
          mb,
          [
            [0.1, zc],
            [38, zc],
            [38, zc - 5],
            [34, zc - 8],
            [11, zc - 9]
          ],
          0,
          450,
          PCHR,
          40
        );
        mb.cyl(0, 450, zc - 200, zc - 8, 10, PCHR, 20);
        rainHead(mb, 0, 450, zc - 200, c.tropD, sq);
      } else if (c.trop === 'wall') {
        mb.tag('Настенный кронштейн');
        mb.sweep(
          [
            [0, 0, 2060],
            [0, 8, 2060]
          ],
          32,
          PCHR,
          40
        );
        mb.rbox(-14, 6, 2052, 14, 460, 2070, 6, PCHR, 3);
        rainHead(mb, 0, 450, 2052, c.tropD, sq);
      }
      if (c.hand) handShowerSet(mb, 130, c.z - 30, c.z + 330);
      if (c.spout) {
        mb.tag('Излив');
        mb.sweep(
          [
            [0, 0, c.z - 285],
            [0, 8, c.z - 285]
          ],
          30,
          PCHR,
          40
        );
        mb.rbox(-16, 6, c.z - 296, 16, 175, c.z - 274, 8, PCHR, 3);
        mb.lod('n');
        mb.box(-11, 160, c.z - 296.6, 11, 170, c.z - 296, PDARK);
        mb.lod('');
      }
      mb.smooth(false);
    },
    panel: e => [
      ['Высота панели', 'cfg.z', 'n'],
      ['Термостат', 'cfg.thermo', 'b'],
      [
        'Верхний душ',
        'cfg.trop',
        's',
        [
          ['ceil', 'потолочный'],
          ['wall', 'настенный кронштейн'],
          ['none', 'нет']
        ]
      ],
      ['Диаметр лейки', 'cfg.tropD', 'n'],
      ['Квадратная лейка', 'cfg.tropSq', 'b'],
      ['Ручной душ', 'cfg.hand', 'b'],
      ['Излив (для ванны)', 'cfg.spout', 'b']
    ],
    spec: e => [
      ['mh0', 'Смеситель встраиваемый — скрытая часть (корпус)'],
      ['mh1' + e.cfg.thermo, e.cfg.thermo ? 'Внешняя часть с термостатом' : 'Внешняя часть однорычажная'],
      ...(e.cfg.trop !== 'none'
        ? [
            [
              'mht' + e.cfg.tropD + e.cfg.trop,
              `Верхний душ Ø${e.cfg.tropD}, ${e.cfg.trop === 'ceil' ? 'потолочный' : 'на кронштейне'}`
            ]
          ]
        : []),
      ...(e.cfg.hand ? [['mhh', 'Ручной душ со шлангом и шланговым подключением']] : []),
      ...(e.cfg.spout ? [['mhs', 'Излив настенный']] : [])
    ]
  },
  shower: {
    n: 'Душевая зона',
    cat: 3,
    cfg: () => ({
      w: 900,
      d: 900,
      base: 'channel',
      glass: 'corner',
      glassH: 2000,
      glassTh: 8,
      drainX: 0,
      drainY: 120,
      screed: 0
    }),
    ports: e => [
      {
        s: 'k',
        d: 50,
        x: e.cfg.base === 'channel' ? 0 : e.cfg.drainX,
        y: e.cfg.base === 'channel' ? 80 : e.cfg.drainY,
        z: -40,
        n: 'трап/лоток Ø50'
      }
    ],
    plan: e => {
      const c = e.cfg,
        w = c.w,
        d = c.d;
      const r = [
        {
          poly: [
            [-w / 2, 0],
            [w / 2, 0],
            [w / 2, d],
            [-w / 2, d]
          ]
        }
      ];
      if (c.base === 'channel')
        r.push({
          poly: [
            [-w / 2 + 80, 60],
            [w / 2 - 80, 60],
            [w / 2 - 80, 100],
            [-w / 2 + 80, 100]
          ]
        });
      else if (c.base === 'drain')
        r.push({
          poly: [
            [c.drainX - 75, c.drainY - 75],
            [c.drainX + 75, c.drainY - 75],
            [c.drainX + 75, c.drainY + 75],
            [c.drainX - 75, c.drainY + 75]
          ]
        });
      else
        r.push({
          poly: [
            [-w / 2 + 30, 30],
            [w / 2 - 30, 30],
            [w / 2 - 30, d - 30],
            [-w / 2 + 30, d - 30]
          ]
        });
      if (c.glass === 'corner')
        r.push({
          poly: [
            [w / 2, 0],
            [w / 2, d],
            [-w / 2, d]
          ],
          thick: true
        });
      else if (c.glass !== 'none')
        r.push({
          poly: [
            [-w / 2, d],
            [w / 2, d]
          ],
          thick: true
        });
      return r;
    },
    build(mb, e) {
      const c = e.cfg,
        w = c.w,
        d = c.d;
      if (c.base === 'tray') {
        mb.tag('Поддон');
        mb.box(-w / 2, 0, 0, w / 2, d, 40, CER);
      } else {
        mb.tag('Пол с уклоном к трапу (плитка)');
        mb.box(-w / 2, 0, -5, w / 2, d, 0, '#d9d6cf');
        mb.tag(c.base === 'channel' ? 'Лоток душевой' : 'Трап точечный');
        if (c.base === 'channel') mb.box(-w / 2 + 80, 60, -2, w / 2 - 80, 100, 1, '#9aa1a9');
        else mb.box(c.drainX - 75, c.drainY - 75, -2, c.drainX + 75, c.drainY + 75, 1, '#9aa1a9');
      }
      if (c.glass !== 'none') {
        mb.tag(c.glass === 'door' ? 'Стеклянная дверь' : 'Стеклянное ограждение');
        const z0 = c.base === 'tray' ? 40 : 0;
        if (c.glass === 'corner') {
          mb.box(w / 2 - c.glassTh, 0, z0, w / 2, d, c.glassH, '#9fd3ee', 0.35);
          mb.box(-w / 2, d - c.glassTh, z0, w / 2, d, c.glassH, '#9fd3ee', 0.35);
        } else mb.box(-w / 2, d - c.glassTh, z0, w / 2, d, c.glassH, '#9fd3ee', 0.35);
        mb.tag('Профиль/фурнитура стекла');
        mb.box(-w / 2, d - c.glassTh - 5, c.glassH - 20, w / 2, d + 5, c.glassH, CHR);
      }
    },
    panel: e => [
      ['Ширина', 'cfg.w', 'n'],
      ['Глубина', 'cfg.d', 'n'],
      [
        'Основание',
        'cfg.base',
        's',
        [
          ['channel', 'лоток (душевой канал)'],
          ['drain', 'трап точечный'],
          ['tray', 'поддон']
        ]
      ],
      ...(e.cfg.base === 'drain'
        ? [
            ['Трап X', 'cfg.drainX', 'n'],
            ['Трап Y', 'cfg.drainY', 'n']
          ]
        : []),
      [
        'Ограждение',
        'cfg.glass',
        's',
        [
          ['corner', 'угловое'],
          ['fixed', 'фронтальное стекло'],
          ['door', 'дверь распашная'],
          ['none', 'нет']
        ]
      ],
      ['Высота стекла', 'cfg.glassH', 'n'],
      [
        'Толщина стекла',
        'cfg.glassTh',
        's',
        [
          [6, '6'],
          [8, '8'],
          [10, '10']
        ]
      ],
      ['Стяжка здесь, мм (0 — как в проекте)', 'cfg.screed', 'n']
    ],
    spec: e => {
      const c = e.cfg;
      const r = [];
      if (c.base === 'tray') r.push(['shT' + c.w + 'x' + c.d, `Поддон душевой ${c.w}×${c.d}`]);
      else if (c.base === 'channel') r.push(['shC' + (c.w - 160), `Лоток душевой L ${c.w - 160} мм с сифоном`]);
      else r.push(['shD', 'Трап душевой 150×150 с гидрозатвором']);
      if (c.glass !== 'none')
        r.push([
          'shG' + c.glass + c.glassTh,
          `Стеклянное ограждение ${c.glassTh} мм: ${c.glass === 'corner' ? 'угловое' : c.glass === 'door' ? 'с дверью' : 'фронтальное'}`
        ]);
      if (c.base !== 'tray')
        r.push([
          'shW',
          'Гидроизоляция душевой зоны (обмазочная + лента), м²',
          (c.w * c.d + 2 * (c.w + c.d) * 200) / 1e6,
          'м²'
        ]);
      return r;
    }
  },
  bath: {
    n: 'Ванна',
    cat: 3,
    cfg: () => ({ w: 1700, d: 750, h: 580, type: 'acryl', mixer: 'wall', screen: true }),
    ports: e => {
      const c = e.cfg;
      const mx =
        c.mixer === 'wall'
          ? { x: 0, y: 0, z: c.h + 200 }
          : c.mixer === 'board'
            ? { x: -c.w / 2 + 120, y: c.d / 2, z: c.h }
            : { x: -c.w / 2 - 150, y: c.d / 2, z: 0 };
      return [
        { s: 'k', d: 50, x: -c.w / 2 + 150, y: c.d / 2, z: 40, n: 'слив-перелив Ø50' },
        { s: 'hvs', d: 16, ...mx, x: mx.x - 60, n: 'ХВС' },
        { s: 'gvs', d: 16, ...mx, x: mx.x + 60, n: 'ГВС' }
      ];
    },
    plan: e => {
      const c = e.cfg;
      return [
        {
          poly: [
            [-c.w / 2, 0],
            [c.w / 2, 0],
            [c.w / 2, c.d],
            [-c.w / 2, c.d]
          ]
        },
        { ell: [60, c.d / 2, c.w / 2 - 130, c.d / 2 - 70] }
      ];
    },
    build(mb, e) {
      const c = e.cfg;
      mb.tag('Ванна');
      if (c.type === 'free') {
        mb.cyl(0, c.d / 2, 0, c.h, c.d / 2, CER, 30, 1, c.d / 2);
        mb.box(-c.w / 2 + c.d / 2, 0, 0, c.w / 2 - c.d / 2, c.d, c.h, CER);
      } else {
        mb.box(-c.w / 2, 0, c.h - 60, c.w / 2, c.d, c.h, CER);
        mb.box(-c.w / 2 + 40, 40, 100, c.w / 2 - 40, c.d - 40, c.h - 60, '#e2e5e9');
      }
      if (c.screen && c.type !== 'free') {
        mb.tag('Экран');
        mb.box(-c.w / 2, c.d - 10, 0, c.w / 2, c.d, c.h - 60, '#eceef1');
      }
      mb.tag('Смеситель');
      if (c.mixer === 'wall') {
        mb.box(-90, 0, c.h + 170, 90, 20, c.h + 230, CHR);
        mb.box(-12, 0, c.h + 180, 12, 180, c.h + 200, CHR);
      } else if (c.mixer === 'board') {
        mb.cyl(-c.w / 2 + 120, c.d / 2, c.h, c.h + 160, 16, CHR, 12);
      } else {
        mb.cyl(-c.w / 2 - 150, c.d / 2, 0, c.h + 250, 22, CHR, 14);
      }
      mb.tag('Сифон (слив-перелив)');
      mb.tube([-c.w / 2 + 150, c.d / 2, 100], [-c.w / 2 + 150, c.d / 2, 40], 22, CHR, 10);
    },
    panel: e => [
      ['Длина', 'cfg.w', 'n'],
      ['Ширина', 'cfg.d', 'n'],
      ['Высота борта', 'cfg.h', 'n'],
      [
        'Тип',
        'cfg.type',
        's',
        [
          ['acryl', 'акриловая встроенная'],
          ['steel', 'стальная'],
          ['free', 'отдельностоящая']
        ]
      ],
      [
        'Смеситель',
        'cfg.mixer',
        's',
        [
          ['wall', 'на стене'],
          ['board', 'на борту'],
          ['floor', 'напольный']
        ]
      ],
      ['Экран', 'cfg.screen', 'b']
    ],
    spec: e => [
      [
        'bt' + e.cfg.type + e.cfg.w,
        `Ванна ${e.cfg.type === 'acryl' ? 'акриловая' : e.cfg.type === 'steel' ? 'стальная' : 'отдельностоящая'} ${e.cfg.w}×${e.cfg.d}`
      ],
      [
        'bm' + e.cfg.mixer,
        `Смеситель для ванны ${e.cfg.mixer === 'wall' ? 'настенный' : e.cfg.mixer === 'board' ? 'на борт' : 'напольный'}`
      ],
      ['bsf', 'Слив-перелив'],
      ...(e.cfg.screen && e.cfg.type !== 'free' ? [['bsc' + e.cfg.w, `Экран под ванну ${e.cfg.w}`]] : [])
    ]
  },
  washer: {
    n: 'Стиральная машина',
    cat: 3,
    cfg: () => ({ w: 600, d: 600, h: 850 }),
    ports: e => [
      { s: 'hvs', d: 16, x: 220, y: 0, z: 600, n: 'кран ¾″' },
      { s: 'k', d: 50, x: -180, y: 0, z: 600, n: 'слив Ø50' }
    ],
    plan: e => [
      {
        poly: [
          [-300, 20],
          [300, 20],
          [300, 620],
          [-300, 620]
        ]
      },
      { circ: [0, 320, 190] }
    ],
    build(mb, e) {
      mb.tag('Стиральная машина');
      mb.box(-300, 20, 0, 300, 620, 850, '#f2f3f4');
      mb.tag('Люк');
      mb.box(-180, 620, 240, 180, 640, 600, '#9aa1a9');
    },
    panel: e => [],
    spec: e => [['wsh', 'Подключение стиральной машины (кран ¾″, сифон с отводом)']]
  },
  boiler: {
    n: 'Водонагреватель накопительный',
    cat: 4,
    cfg: () => ({ vol: 80, D: 450, H: 800, z: 1300 }),
    ports: e => [
      {
        s: 'hvs',
        d: 20,
        x: -60,
        y: e.cfg.D / 2,
        z: e.cfg.z,
        dir: [0, 0, -1],
        thr: '3/4',
        n: 'вход ХВС (через предохр. клапан)'
      },
      { s: 'gvs', d: 20, x: 60, y: e.cfg.D / 2, z: e.cfg.z, n: 'выход ГВС' }
    ],
    plan: e => [{ circ: [0, e.cfg.D / 2, e.cfg.D / 2] }],
    build(mb, e) {
      const c = e.cfg;
      mb.tag('Водонагреватель');
      mb.cyl(0, c.D / 2, c.z, c.z + c.H, c.D / 2, '#eef0f2', 28);
    },
    panel: e => [
      ['Объём, л', 'cfg.vol', 'n'],
      ['Диаметр', 'cfg.D', 'n'],
      ['Высота корпуса', 'cfg.H', 'n'],
      ['Низ корпуса', 'cfg.z', 'n']
    ],
    spec: e => [
      ['blr' + e.cfg.vol, `Водонагреватель ${e.cfg.vol} л`],
      ['blrv', 'Группа безопасности (клапан, кран, тройник)']
    ]
  },
  towel: {
    n: 'Полотенцесушитель',
    cat: 3,
    cfg: () => ({ kind: 'water', w: 500, h: 800, z: 900 }),
    ports: e =>
      e.cfg.kind === 'water'
        ? [
            { s: 'gvs', d: 20, x: -e.cfg.w / 2 + 40, y: 0, z: e.cfg.z + e.cfg.h - 60, n: 'подача' },
            { s: 'gvc', d: 20, x: -e.cfg.w / 2 + 40, y: 0, z: e.cfg.z + 60, n: 'обратка' }
          ]
        : [],
    plan: e => [
      {
        poly: [
          [-e.cfg.w / 2, 0],
          [e.cfg.w / 2, 0],
          [e.cfg.w / 2, 80],
          [-e.cfg.w / 2, 80]
        ]
      }
    ],
    build(mb, e) {
      const c = e.cfg;
      mb.tag('Полотенцесушитель');
      for (const x of [-c.w / 2 + 20, c.w / 2 - 20]) mb.cyl(x, 80, c.z, c.z + c.h, 14, CHR, 12);
      for (let z = c.z + 40; z < c.z + c.h; z += 110)
        mb.tube([-c.w / 2 + 20, 80, z], [c.w / 2 - 20, 80, z], 10, CHR, 8);
    },
    panel: e => [
      [
        'Тип',
        'cfg.kind',
        's',
        [
          ['water', 'водяной'],
          ['el', 'электрический']
        ]
      ],
      ['Ширина', 'cfg.w', 'n'],
      ['Высота', 'cfg.h', 'n'],
      ['Низ', 'cfg.z', 'n']
    ],
    spec: e => [
      [
        'tw' + e.cfg.kind + e.cfg.w,
        `Полотенцесушитель ${e.cfg.kind === 'water' ? 'водяной' : 'электрический'} ${e.cfg.w}×${e.cfg.h}`
      ]
    ]
  },
  riserK: {
    n: 'Стояк канализации Ø110',
    cat: 2,
    cfg: () => ({ y: 80, top: 3000 }),
    ports: e => [{ s: 'k', d: 110, x: 0, y: e.cfg.y, z: 300, n: 'тройник на стояке' }],
    plan: e => [{ circ: [0, e.cfg.y, 55] }, { circ: [0, e.cfg.y, 90], dash: true }],
    build(mb, e) {
      mb.tag('Стояк К1 Ø110');
      mb.cyl(0, e.cfg.y, 0, e.cfg.top, 55, '#9a8a78', 18);
    },
    panel: e => [
      ['От стены до оси', 'cfg.y', 'n'],
      ['Высота (до перекрытия)', 'cfg.top', 'n']
    ],
    spec: e => []
  },
  riserW: {
    n: 'Стояки ХВС/ГВС (узел ввода)',
    cat: 1,
    cfg: () => ({ y: 80 }),
    src: true,
    ports: e => [
      { s: 'hvs', d: 25, x: -50, y: e.cfg.y, z: 300, n: 'ввод ХВС' },
      { s: 'gvs', d: 25, x: 50, y: e.cfg.y, z: 300, n: 'ввод ГВС' }
    ],
    plan: e => [{ circ: [-50, e.cfg.y, 25] }, { circ: [50, e.cfg.y, 25] }],
    build(mb, e) {
      mb.tag('Стояк ХВС');
      mb.cyl(-50, e.cfg.y, 0, 3000, 20, PSYS.hvs.col, 12);
      mb.tag('Стояк ГВС');
      mb.cyl(50, e.cfg.y, 0, 3000, 20, PSYS.gvs.col, 12);
    },
    panel: e => [['От стены до оси', 'cfg.y', 'n']],
    spec: e => []
  }
};

export function fixScreed(f) {
  return f.cfg && f.cfg.screed > 0 ? f.cfg.screed : S.x.screed || 0;
}
export function fixHull(e) {
  const K = FIXK[e.kind];
  if (!K) return [];
  const pts = [];
  for (const s of K.plan(e)) {
    if (s.poly) s.poly.forEach(([x, y]) => pts.push(LP(e, x, y)));
    if (s.ell) {
      const [cx, cy, rx, ry] = s.ell;
      for (let i = 0; i < 12; i++)
        pts.push(LP(e, cx + Math.cos((i / 12) * TAU) * rx, cy + Math.sin((i / 12) * TAU) * ry));
    }
    if (s.circ) {
      const [cx, cy, r] = s.circ;
      for (let i = 0; i < 12; i++)
        pts.push(LP(e, cx + Math.cos((i / 12) * TAU) * r, cy + Math.sin((i / 12) * TAU) * r));
    }
  }
  return pts.length > 2 ? convexHull(pts) : pts;
}
/** The name of the main row of a fixture in the specification, by its kind (the rows of its mixer, siphon, hoses are not the fixture). */
const FIX_MAIN_ROW = {
  sink: /^Раковина/,
  bath: /^Ванна/,
  shower: /^Поддон/,
  washer: /^Стиральная машина/,
  boiler: /^Водонагреватель/,
  wheater: /^Водонагреватель/,
  towel: /^Полотенцесушитель/,
  wcinst: /^Инсталляция/,
  manifold: /^Коллектор/
};
XT.fix = {
  layer: 'Сантехника',
  /** The property «Чистовой пол под элементом» of the kinds that stand on the floor with a footprint (FIXK[kind].floorFin: a bath, a shower tray). */
  floorFin: e => {
    const K = FIXK[e.kind];
    return K && K.floorFin ? K.floorFin(e) : null;
  },
  floorFinFoot: true,
  /** Miniature of a row: the appliance itself for its own row (the sink for «Раковина …», not for its mixer or siphon); a riser or an outlet is only a part of a node (no picture). */
  specThumb: (e, row) => !!FIX_MAIN_ROW[e.kind] && FIX_MAIN_ROW[e.kind].test(row.name || ''),
  /** Whether a fixture has its own cabinet (a manifold node of either format): the service hatch is then not required. */
  hasCabinet: e => e.kind === 'manifold' && !!mfCabOf(e),
  prims: e => closedSegs(fixHull(e)),
  dist: (e, p) => {
    const h = fixHull(e);
    return h.length > 2 && inPoly(p, h) ? -0.4 : null;
  },
  keys: e => [{ p: e.p, k: 'ins' }, ...portsOf(e).map(q => ({ p: q.p, k: 'end' }))],
  sample: e => fixHull(e),
  map: (n, e, f, dA) => {
    n.p = f(e.p);
    n.rot = (e.rot || 0) + dA;
    const K = FIXK[e.kind];
    if (K && K.map) K.map(n, e, f, dA);
  },
  grips: (e, set) => [
    ...((FIXK[e.kind] || {}).grips ? FIXK[e.kind].grips(e, set) : []),
    {
      p: e.p,
      apply: set((n, p) => {
        const pl = placeOnWall(p, 'wall');
        if (pl.host && dist(pl.p, p) < 400) {
          n.p = pl.p;
          n.rot = pl.rot;
          n.host = pl.host;
        } else n.p = p;
      })
    }
  ],
  draw(e, color, o, ghost, col) {
    const K = FIXK[e.kind];
    if (!K) return;
    ctx.lineWidth = o.hover ? 2.2 : 1.3;
    for (const s of K.plan(e)) {
      ctx.setLineDash(s.dash ? [5, 3] : []);
      ctx.lineWidth = s.thick ? 2.6 : o.hover ? 2.2 : 1.3;
      if (s.poly) {
        pathPoly(
          s.poly.map(([x, y]) => LP(e, x, y)),
          s.poly.length > 2 && !s.thick && !s.open
        );
        ctx.stroke();
      }
      if (s.ell) {
        const [cx, cy, rx, ry] = s.ell;
        pathPoly(
          Array.from({ length: 32 }, (_, i) =>
            LP(e, cx + Math.cos((i / 32) * TAU) * rx, cy + Math.sin((i / 32) * TAU) * ry)
          )
        );
        ctx.stroke();
      }
      if (s.circ) {
        const [cx, cy, r] = s.circ;
        pathPoly(
          Array.from({ length: 32 }, (_, i) =>
            LP(e, cx + Math.cos((i / 32) * TAU) * r, cy + Math.sin((i / 32) * TAU) * r)
          )
        );
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    if (K.draw2) K.draw2(e, o, ghost);
    if (!ghost && (NV.on || o.sel || o.hover || view.k > 0.12))
      for (const q of portsOf(e)) {
        const s = w2s(q.p);
        ctx.fillStyle = (PSYS[q.s] || PSYS.hvs).col;
        ctx.beginPath();
        ctx.arc(s.x, s.y, NV.on ? 4.5 : 3.2, 0, TAU);
        ctx.fill();
      }
  },
  /** The bodies the studs of the framed walls are fitted to (the risers): FIXK[kind].frameBodies(e) → the format of XT.pipe.frameBodies. */
  frameBodies: e => {
    const K = FIXK[e.kind];
    return K && K.frameBodies ? K.frameBodies(e) : [];
  },
  /** The bodies a pipe laid by a sketch goes round: FIXK[kind].routeBodies(e) (fix-route-bodies.js), otherwise null — the hull and the height of the kind are taken. */
  routeBodies: e => {
    const K = FIXK[e.kind];
    return K && K.routeBodies ? K.routeBodies(e) : null;
  },
  /** The hole in the slabs that the fixture makes itself (risers): FIXK[kind].slabHole(e, level) → { polys, z0, z1 } | null. */
  slabHole: (e, lv) => {
    const K = FIXK[e.kind];
    return K && K.slabHole ? K.slabHole(e, lv) : null;
  },
  k3: e => [
    S.ceil,
    e.kind === 'wcinst'
      ? JSON.stringify([
          instOf(e),
          panOf(e),
          libModelReady(instOf(e).model),
          libModelReady((instOf(e).plate || {}).model),
          instGeo(e).base,
          profileReady(profileId()),
          profileReady(angleId())
        ])
      : e.kind === 'wcfloor'
        ? JSON.stringify(floorOf(e))
        : fixModelKey(e),
    FIXK[e.kind] && FIXK[e.kind].k3 ? FIXK[e.kind].k3(e) : 0,
    fitFixKey(e)
  ],
  build3(e) {
    const K = FIXK[e.kind];
    if (!K) return null;
    const mb = MB(xfLocal(e, e.z || 0));
    // the user's own model of this fixture kind stands in the same place, the connections stay
    mb.fixTop = fitFloorTop; // TECE connector at the top of a floor outlet (pipe-fit.js)
    if (!skinPut(mb, 'fix.' + e.kind, null, K.n)) K.build(mb, e);
    return meshGroup(mb.meshes(), { edges: true });
  },
  group: e => (FIXK[e.kind] || {}).n || 'Прибор',
  panel(e) {
    const K = FIXK[e.kind];
    if (!K) return '';
    const ports = portsOf(e);
    return xGroups(e, [
      [
        'Прибор',
        K.n,
        [
          // the type changes only inside the family of the kind (a riser does not turn into a frame)
          ...(plumbFamily(e.kind).length > 1
            ? [['Тип', 'kind', 's', plumbFamily(e.kind).map(k => [k, FIXK[k].n])]]
            : []),
          ['Поворот, °', 'rotd', 'n'],
          ['Отметка', 'z', 'n'],
          ...K.panel(e)
        ]
      ],
      ...(K.info && K.info(e) ? [K.info(e)] : []),
      ...FIX_INFO.map(f => f(e)).filter(Boolean),
      ['Категория', PLUMB_CATS[plumbCat(e)].n, cR('Категория', `${PLUMB_CATS[plumbCat(e)].n} (тип ${plumbCat(e)})`)],
      [
        'Подключения',
        `${ports.length} шт`,
        ports
          .map(q =>
            cR(
              `<span class="chip" style="--c:${(PSYS[q.s] || {}).col}">${(PSYS[q.s] || {}).n}</span> ${esc(q.n)}`,
              `Ø${q.d} · +${fmt(q.z)}`
            )
          )
          .join('') || cR('Нет', '—')
      ]
    ]);
  },
  /** The kinds a fixture of the kind may be switched to (its family): read by the command of the fixture. */
  family: plumbFamily,
  onSet(e, p, v) {
    if (p === 'kind') {
      e.cfg = FIXK[v].cfg();
    }
    const K = FIXK[e.kind];
    if (K && K.onSet && p !== 'kind') K.onSet(e, p, v);
  },
  /** Buttons in the fixture panel (data-xa) are handled by the fixture kind: FIXK[kind].action(e, action, el, button). */
  action(e, a, el, b) {
    const K = FIXK[e.kind];
    for (const f of FIX_ACT) if (f(e, a, el, b)) return true;
    if (K && K.action) return K.action(e, a, el, b);
  },
  spec(e, put) {
    const K = FIXK[e.kind];
    if (!K) return;
    for (const row of fitFixRows(e, K.spec(e))) profileRowPut(put, PLUMB_CATS[plumbCat(e)].sec, row, e.id);
  }
};
