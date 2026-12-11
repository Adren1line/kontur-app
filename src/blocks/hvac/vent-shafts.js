/**
 * blocks/hvac/vent-shafts
 *
 * Ventilation shafts: precast blocks, brick and modular shafts, ducts in boxes.
 */
import { S, ensureLayer, view } from '../../core/document.js';
import { closedSegs } from '../../core/entity-geometry.js';
import { C, D2R, ctx } from '../../core/env.js';
import { dist, inPoly } from '../../core/geom.js';
import { addEnt, changed, pushUndo } from '../../core/history.js';
import { MB } from '../../core/mesh.js';
import { XT } from '../../core/xt.js';
import { lvCur } from '../building/index.js';
import { defineTools, placeOnWall } from '../commands/index.js';
import { LP, xfLocal } from '../routing/index.js';
import { xGroups, xRows } from '../uikit/index.js';
import { drawEnt, hexA, pathPoly, w2s } from '../view2d/index.js';
import { meshGroup } from '../view3d/index.js';
import { ventLinkAction, ventLinkPanel, ventLinksOf } from './vent-links.js';

/* вентканалы и шахты: ж/б вентблок МКД со спутниками, кирпичный (частный дом), модульный блочный, стальной/ПВХ в коробе
   local: x along the face, y from the wall (0) into the room (D), z up */
var VSK = {
  mkd: {
    n: 'Ж/б вентблок МКД (сборный канал + спутники)',
    col: '#b9b4ab',
    tw: 60,
    ch: [
      { w: 400, h: 270, role: 'collector' },
      { w: 140, h: 270, role: 'sat' },
      { w: 140, h: 270, role: 'sat' }
    ]
  },
  brick: {
    n: 'Кирпичный вентканал (частный дом, ½ кирпича)',
    col: '#b5651d',
    tw: 120,
    ch: [
      { w: 140, h: 140, role: 'single' },
      { w: 140, h: 140, role: 'single' }
    ]
  },
  modular: {
    n: 'Модульный блочный вентканал (керамзитобетон)',
    col: '#a9a397',
    tw: 50,
    ch: [
      { w: 150, h: 150, role: 'single' },
      { w: 150, h: 150, role: 'single' }
    ]
  },
  galv: {
    n: 'Шахта из оцинкованной стали (гнутые листы)',
    col: '#c9ced4',
    tw: 1,
    twi: 1,
    ch: [
      { w: 250, h: 300, role: 'collector' },
      { w: 150, h: 300, role: 'sat' }
    ]
  },
  monolith: {
    n: 'Монолитная ж/б шахта (МКД, монолит-каркас)',
    col: '#a7aaae',
    tw: 160,
    ch: [{ w: 600, h: 400, role: 'single' }]
  },
  pgp: {
    n: 'Шахта из пазогребневых плит ПГП 80',
    col: '#e3e0d8',
    tw: 80,
    ch: [{ w: 500, h: 400, role: 'single' }]
  },
  gklshaft: {
    n: 'Шахтная стена Кнауф (ГКЛО на каркасе, EI 45–90)',
    col: '#eceae4',
    tw: 75,
    ch: [{ w: 600, h: 400, role: 'single' }]
  },
  steel: { n: 'Стальной канал в коробе ГКЛ', col: '#d6d3cc', tw: 60, ch: [{ w: 160, h: 160, role: 'round' }] },
  pvc: { n: 'Пластиковый канал ПВХ в коробе ГКЛ', col: '#d6d3cc', tw: 60, ch: [{ w: 200, h: 100, role: 'flat' }] }
};
/* galvanised sheet shafts */
const GV_T = ['auto', '0.5', '0.7', '0.8', '0.9', '1.2'];
const GV_JOIN = {
  rail: 'Шинное соединение (рейка 20/30 + уголки)',
  falc: 'Фальцевое соединение секций',
  angle: 'Фланцы из уголка 25×25'
};
const GV_INS = {
  none: 'Без изоляции',
  fire: 'Огнезащита базальтовая рулонная 30 мм с фольгой (EI 30–60)',
  mw: 'Минвата 50 мм с фольгой (тепло-/звукоизоляция)'
};
const GV_INS_T = { none: 0, fire: 30, mw: 50 };
const GV_SEC = 1250; // section height = sheet width, mm
/** Sheet thickness of a galvanised shaft, mm: by the larger channel side (СП 60.13330, прил. К); ≥ 0,8 for fire-rated. */
function gvSheet(e) {
  if (e.sheet && e.sheet !== 'auto') return +e.sheet;
  const L = vsLayout(e);
  return gvSheetBySide(Math.max(L.W, L.D), e.ins === 'fire');
}
/** Sheet thickness, mm, of a galvanised channel by its larger side (a shaft and a rigid duct alike); ≥ 0,8 when fire-rated. */
export function gvSheetBySide(side, fire) {
  const t = side <= 250 ? 0.5 : side <= 1000 ? 0.7 : side <= 2000 ? 0.9 : 1.2;
  return fire ? Math.max(t, 0.8) : t;
}
/**
 * Rows of the joints between sections of a galvanised channel with the perimeter P_ (m) and the given number of
 * joints, as in a shaft: the bus joint (rail 20 + corner pieces + clips), the angle flanges, or the seam; plus the
 * sealant. [{ k, name, u, q }] — the shaft and the rigid rectangular duct count them the same way.
 */
export function gvJointRows(P_, joints, join) {
  const rows = [];
  const R = x => Math.round(x * 10) / 10;
  if (join === 'rail' || !join) {
    rows.push({
      k: 'gvrail',
      name: 'Шина (рейка) соединительная 20 мм для воздуховодов',
      u: 'м',
      q: R(2 * P_ * joints)
    });
    rows.push({ k: 'gvcorn', name: 'Уголок для шины 20 мм с болтом М8', u: 'шт', q: 8 * joints });
    rows.push({
      k: 'gvclip',
      name: 'Скоба (клипса) для шинного соединения',
      u: 'шт',
      q: Math.ceil((P_ / 0.3) * joints)
    });
  } else if (join === 'angle') {
    rows.push({ k: 'gvang', name: 'Уголок 25×25×3 (фланцы секций), ГОСТ 8509', u: 'м', q: R(2 * P_ * joints) });
    rows.push({ k: 'gvbolt', name: 'Болт М6×20 с гайкой (фланцы)', u: 'шт', q: Math.ceil((P_ / 0.15) * joints) });
  }
  return rows;
}
var VSROLE = {
  collector: 'сборный канал',
  sat: 'спутник (поэтажный)',
  single: 'отдельный канал',
  round: 'круглый канал',
  flat: 'плоский канал'
};
export function vsDefaults(k) {
  const K = VSK[k] || VSK.brick;
  return {
    kind: k,
    tw: K.tw,
    ch: K.ch.map((c, i) => ({
      ...c,
      inlet: true,
      z: (S.ceil || 2700) - 350,
      gs: c.w >= 200 ? '200x200' : '150x150',
      room: i === 0 ? 'кухня' : 'санузел',
      fan: false
    })),
    top: 0,
    ...(k === 'galv' ? { sheet: 'auto', join: 'rail', ins: 'fire', box: 'none' } : {})
  };
}
function vsLayout(e) {
  const K = VSK[e.kind] || VSK.brick;
  // galvanised shaft: shell = sheet + insulation, partitions = one bent sheet
  const tw = e.kind === 'galv' ? 1 + (GV_INS_T[e.ins] || 0) : e.tw || 60,
    twi = e.kind === 'galv' ? 1 : (K.twi ?? tw);
  let x = tw;
  const cells = [];
  let D = 0;
  e.ch.forEach((c, i) => {
    cells.push({ ...c, x0: x, x1: x + c.w });
    x += c.w + (i === e.ch.length - 1 ? tw : twi);
    D = Math.max(D, c.h);
  });
  return { W: x, D: D + 2 * tw, tw, twi, cells };
}
/**
 * The axis of channel i of a shaft in the plan and its section: { x, y, shape, d, w, hh } (a round steel channel — Ø, the
 * others — the width along the face × the depth), or null.
 */
export function vshaftChannel(e, i) {
  const c = e.ch && e.ch[i];
  if (!c) return null;
  const L = vsLayout(e);
  const cc = L.cells[i];
  const q = LP(e, (cc.x0 + cc.x1) / 2 - L.W / 2, L.tw + cc.h / 2);
  return c.role === 'round'
    ? { x: q.x, y: q.y, shape: 'round', d: c.w, w: c.w, hh: c.w }
    : { x: q.x, y: q.y, shape: 'rect', d: Math.round(Math.sqrt(c.w * c.h)), w: c.w, hh: c.h };
}
/** The plan outline of a shaft (4 points, the body with the walls) at its place and turn: the cut and the picking of XT.vshaft. */
function vsPoly(e) {
  const L = vsLayout(e);
  return [
    [-L.W / 2, 0],
    [L.W / 2, 0],
    [L.W / 2, L.D],
    [-L.W / 2, L.D]
  ].map(([x, y]) => LP(e, x, y));
}
XT.vshaft = {
  layer: 'Вентиляция',
  /** Hook XT.vshaft.cut: the outline the shaft cuts out of the floor / ceiling finish (the same for both: `where` is not used). */
  cut: e => vsPoly(e),
  prims: e => closedSegs(vsPoly(e)),
  dist: (e, p) => (inPoly(p, vsPoly(e)) ? -0.3 : null),
  inside: (e, p) => inPoly(p, vsPoly(e)),
  keys: e => [{ p: e.p, k: 'ins' }, ...vsPoly(e).map(p => ({ p, k: 'end' }))],
  sample: e => vsPoly(e),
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
    const L = vsLayout(e),
      K = VSK[e.kind] || VSK.brick;
    const c = ghost ? C.ghost : o.sel ? C.sel : col;
    ctx.save();
    const P_ = vsPoly(e);
    pathPoly(P_);
    if (!ghost) {
      ctx.fillStyle = hexA(K.col, 0.35);
      ctx.fill();
    }
    ctx.strokeStyle = c;
    ctx.lineWidth = o.hover ? 2.4 : 1.6;
    ctx.stroke();
    L.cells.forEach((cc, i) => {
      const q = [
        [cc.x0 - L.W / 2, L.tw],
        [cc.x1 - L.W / 2, L.tw],
        [cc.x1 - L.W / 2, L.tw + cc.h],
        [cc.x0 - L.W / 2, L.tw + cc.h]
      ].map(([x, y]) => LP(e, x, y));
      pathPoly(q);
      ctx.fillStyle = C.canvas;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.stroke();
      pathPoly([q[0], q[2]], false);
      ctx.stroke();
      if (cc.role === 'sat') {
        pathPoly([q[1], q[3]], false);
        ctx.stroke();
      }
      if (cc.inlet) {
        const g = [LP(e, (cc.x0 + cc.x1) / 2 - L.W / 2 - 60, L.D), LP(e, (cc.x0 + cc.x1) / 2 - L.W / 2 + 60, L.D)];
        ctx.lineWidth = 3;
        pathPoly(g, false);
        ctx.stroke();
      }
      if (!ghost && view.k > 0.06) {
        const s = w2s(LP(e, (cc.x0 + cc.x1) / 2 - L.W / 2, L.tw + cc.h / 2));
        ctx.fillStyle = c;
        ctx.font = '9.5px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`ВК${i + 1}`, s.x, s.y);
      }
    });
    if (!ghost && view.k > 0.05) {
      const s = w2s(LP(e, 0, L.D + 90));
      ctx.fillStyle = c;
      ctx.font = '10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${K.n.split(' (')[0]} ${L.W}×${L.D}`, s.x, s.y);
    }
    ctx.restore();
  },
  /**
   * The hole the shaft makes in the slabs it crosses (flag e.slabHole): its outline plus the gap e.holeGap (mm per side,
   * 20 by default) — { polys, z0, z1 } from the floor of its level `lv`, or null.
   */
  slabHole(e, lv) {
    if (!e.slabHole) return null;
    const g = e.holeGap >= 0 && e.holeGap !== '' && e.holeGap != null ? +e.holeGap : 20;
    const L = vsLayout(e);
    const poly = [
      [-L.W / 2 - g, -g],
      [L.W / 2 + g, -g],
      [L.W / 2 + g, L.D + g],
      [-L.W / 2 - g, L.D + g]
    ].map(([x, y]) => LP(e, x, y));
    return { polys: [poly], z0: lv.top - (lv.slab || 200), z1: e.top || lv.h || 3000 };
  },
  k3: e => [lvCur().h, lvCur().top, lvCur().slab],
  build3(e) {
    const L = vsLayout(e),
      K = VSK[e.kind] || VSK.brick;
    const mb = MB(xfLocal(e, 0));
    const z0 = lvCur().top - (lvCur().slab || 200),
      z1 = e.top || lvCur().h || 3000;
    const W = L.W,
      D = L.D;
    const xs = [0, W],
      ys = [0, D];
    for (const c of L.cells) {
      xs.push(c.x0, c.x1);
      ys.push(L.tw, L.tw + c.h);
    }
    const X = [...new Set(xs)].sort((a, b) => a - b),
      Y = [...new Set(ys)].sort((a, b) => a - b);
    if (e.kind === 'galv') {
      buildGalv(mb, e, L, z0, z1, false);
      inlets3(mb, e, L);
      return meshGroup(mb.meshes(), { edges: true });
    }
    mb.tag(K.n);
    for (let i = 0; i + 1 < X.length; i++)
      for (let j = 0; j + 1 < Y.length; j++) {
        const xm = (X[i] + X[i + 1]) / 2,
          ym = (Y[j] + Y[j + 1]) / 2;
        if (L.cells.some(c => xm > c.x0 && xm < c.x1 && ym > L.tw && ym < L.tw + c.h)) continue;
        mb.box(X[i] - W / 2, Y[j], z0, X[i + 1] - W / 2, Y[j + 1], z1, K.col);
      }
    if (e.kind === 'brick') {
      mb.tag('Кладка (швы)');
      for (let z = z0 + 75; z < z1; z += 75) mb.box(-W / 2 - 0.5, D - 0.5, z - 5, W / 2 + 0.5, D + 0.6, z, '#d8cfc4');
    }
    if (e.kind === 'steel' || e.kind === 'pvc') {
      mb.tag(e.kind === 'steel' ? 'Канал стальной' : 'Канал ПВХ');
      for (const c of L.cells) {
        if (c.role === 'round') {
          mb.smooth(true);
          mb.cyl((c.x0 + c.x1) / 2 - W / 2, L.tw + c.h / 2, z0, z1, c.w / 2, '#c7ccd2', 24);
          mb.smooth(false);
        } else mb.box(c.x0 - W / 2 + 2, L.tw + 2, z0, c.x1 - W / 2 - 2, L.tw + c.h - 2, z1, '#eef0f2');
      }
    }
    inlets3(mb, e, L);
    return meshGroup(mb.meshes(), { edges: true });
  },
  parts3(e) {
    if (e.kind !== 'galv') return XT.vshaft.build3(e);
    const L = vsLayout(e);
    const mb = MB(xfLocal(e, 0));
    buildGalv(mb, e, L, lvCur().top - (lvCur().slab || 200), e.top || lvCur().h || 3000, true);
    return meshGroup(mb.meshes(), { edges: true });
  },
  group: e => `Вентканал ${(VSK[e.kind] || {}).n || ''}`,
  panel(e) {
    const L = vsLayout(e);
    const rows = e.ch
      .map((c, i) => {
        const P_ = `ch.${i}.`;
        return [
          [
            '',
            `<b>ВК${i + 1}</b> · ${VSROLE[c.role] || ''} · ≈${Math.round(((c.w * c.h) / 1e6) * 3600 * (c.role === 'sat' || c.role === 'collector' ? 0.8 : 1.0))} м³/ч при 1 м/с`,
            'r'
          ],
          ['Сечение: ширина', P_ + 'w', 'n'],
          ['Сечение: глубина', P_ + 'h', 'n'],
          ['Назначение', P_ + 'role', 's', Object.entries(VSROLE)],
          ['Помещение', P_ + 'room', 't'],
          ['Решётка в помещении', P_ + 'inlet', 'b'],
          ...(c.inlet
            ? [
                ['Ось решётки, мм', P_ + 'z', 'n'],
                [
                  'Размер решётки',
                  P_ + 'gs',
                  's',
                  [
                    ['100x100', '100×100'],
                    ['150x150', '150×150'],
                    ['200x200', '200×200'],
                    ['250x150', '250×150'],
                    ['300x150', '300×150']
                  ]
                ],
                ['Вентилятор с обратным клапаном', P_ + 'fan', 'b']
              ]
            : [])
        ];
      })
      .flat();
    return xGroups(e, [
      [
        'Вентканал',
        `${L.W}×${L.D}`,
        [
          ['Тип', 'kind', 's', Object.entries(VSK).map(([k, v]) => [k, v.n])],
          ...(e.kind === 'galv'
            ? [
                [
                  'Лист оцинкованный, мм',
                  'sheet',
                  's',
                  GV_T.map(t => [
                    t,
                    t === 'auto' ? `авто (${gvSheet({ ...e, sheet: 'auto' })} мм)` : t.replace('.', ',')
                  ])
                ],
                ['Соединение секций', 'join', 's', Object.entries(GV_JOIN)],
                ['Изоляция / огнезащита', 'ins', 's', Object.entries(GV_INS)],
                [
                  'Облицовка',
                  'box',
                  's',
                  [
                    ['none', 'Без короба (открыто)'],
                    ['gkl', 'Короб ГКЛ 12,5 на профиле']
                  ]
                ],
                [
                  'Секции',
                  `${Math.ceil(((e.top || lvCur().h || 3000) + (lvCur().slab || 200)) / GV_SEC)} × ${GV_SEC} мм (ширина листа)`,
                  'r'
                ]
              ]
            : [['Толщина стенок, мм', 'tw', 'n']]),
          ['Поворот, °', 'rotd', 'n'],
          ['Верх (0 — до потолка этажа)', 'top', 'n'],
          ['Отверстие в плите (шахта делает само)', 'slabHole', 'b'],
          ...(e.slabHole ? [['Зазор отверстия, мм на сторону', 'holeGap', 'n']] : [])
        ]
      ],
      [
        'Каналы',
        `${e.ch.length}`,
        xRows(e, rows) +
          `<dt></dt><dd><button class="btn" data-xa="vsadd">+ Канал</button> <button class="btn" data-xa="vsdel">− последний</button></dd>`
      ],
      ['Связь с этажами', `${ventLinksOf(lvCur().id, e.id).length}`, ventLinkPanel(e, lvCur().id)],
      ['Нормы', '', `<dt></dt><dd class="info">${VSNORM[e.kind] || VSNORM.def}</dd>`]
    ]);
  },
  onSet(e, p, v) {
    if (p === 'rotd') e.rot = v * D2R;
    if (p === 'kind') {
      const d = vsDefaults(v);
      e.tw = d.tw;
      e.ch = d.ch;
      for (const k of ['sheet', 'join', 'ins', 'box']) if (d[k] != null && e[k] == null) e[k] = d[k];
    }
  },
  action(e, a) {
    if (ventLinkAction(e, a)) return;
    pushUndo();
    if (a === 'vsadd') {
      const l = e.ch[e.ch.length - 1] || { w: 140, h: 140, role: 'single' };
      e.ch.push({ ...l, inlet: false });
    }
    if (a === 'vsdel' && e.ch.length > 1) e.ch.pop();
    changed();
  },
  fields: e => [],
  spec(e, put) {
    const L = vsLayout(e),
      K = VSK[e.kind],
      H = (e.top || lvCur().h || 3000) / 1000;
    const S_ = 'Вентиляция: каналы и шахты';
    const solid = ((L.W * L.D - e.ch.reduce((a, c) => a + c.w * c.h, 0)) / 1e6) * H;
    if (e.box === 'gkl')
      put(S_, 'vsbox', { name: 'Короб ГКЛ 12,5 на профиле ПН/ПП вокруг шахты', u: 'м²' }, r => {
        r.q = Math.round((r.q + ((2 * (L.W + L.D) + 320) * H) / 1000) * 10) / 10;
        r.ids.push(e.id);
      });
    if (e.kind === 'brick') {
      put(S_, 'vsbr', { name: 'Кирпич керамический полнотелый (вентканалы), шт', u: 'шт' }, r => {
        r.q += Math.ceil(solid * 394);
        r.ids.push(e.id);
      });
      put(S_, 'vsbm', { name: 'Раствор кладочный, м³', u: 'м³' }, r => {
        r.q = Math.round((r.q + solid * 0.24) * 100) / 100;
        r.ids.push(e.id);
      });
    } else if (e.kind === 'modular')
      put(
        S_,
        'vsmb' + e.ch.length,
        { name: `Блок вентканала модульный ${e.ch.length}-канальный, h=330 мм`, u: 'шт' },
        r => {
          r.q += Math.ceil((H * 1000) / 330);
          r.ids.push(e.id);
        }
      );
    else if (e.kind === 'galv') galvSpec(e, L, H, put, S_);
    else if (e.kind === 'monolith') {
      put(S_, 'vsmc', { name: 'Бетон B25 W6 — стенки монолитной шахты', u: 'м³' }, r => {
        r.q = Math.round((r.q + solid) * 100) / 100;
        r.ids.push(e.id);
      });
      put(S_, 'vsmr', { name: 'Арматура А500С (≈ 90 кг/м³) — стенки шахты', u: 'кг' }, r => {
        r.q += Math.round(solid * 90);
        r.ids.push(e.id);
      });
    } else if (e.kind === 'pgp') {
      const A = (2 * (L.W + L.D) * H * 1000 + (e.ch.length - 1) * (L.D - 2 * L.tw) * H * 1000) / 1e6;
      put(S_, 'vspg', { name: 'Плита пазогребневая гипсовая 667×500×80 (влагостойкая)', u: 'шт' }, r => {
        r.q += Math.ceil((A / 0.3335) * 1.05);
        r.ids.push(e.id);
      });
      put(S_, 'vspgk', { name: 'Клей монтажный гипсовый для ПГП, 30 кг', u: 'меш' }, r => {
        r.q += Math.ceil(A / 10);
        r.ids.push(e.id);
      });
    } else if (e.kind === 'gklshaft') {
      const A = (2 * (L.W + L.D) * H * 1000) / 1e6;
      put(S_, 'vsgk', { name: 'Шахтная стена Кнауф: ГКЛО 12,5 в 2 слоя (с одной стороны)', u: 'м²' }, r => {
        r.q = Math.round((r.q + A * 2 * 1.1) * 10) / 10;
        r.ids.push(e.id);
      });
      put(S_, 'vsgp', { name: 'Профиль ПС 50/50 / ПН 50/40 (каркас шахтной стены)', u: 'м' }, r => {
        r.q = Math.round((r.q + ((2 * (L.W + L.D)) / 600) * H + (4 * (L.W + L.D)) / 1000) * 10) / 10;
        r.ids.push(e.id);
      });
    } else if (e.kind === 'steel' || e.kind === 'pvc')
      put(
        S_,
        'vsd' + e.kind,
        { name: e.kind === 'steel' ? 'Воздуховод оцинкованный (канал), м' : 'Канал ПВХ, м', u: 'м' },
        r => {
          r.q = Math.round((r.q + H * e.ch.length) * 10) / 10;
          r.ids.push(e.id);
        }
      );
    for (const c of e.ch)
      if (c.inlet) {
        put(S_, 'vsg' + c.gs, { name: `Решётка вентиляционная ${c.gs.replace('x', '×')}`, u: 'шт' }, r => {
          r.q++;
          r.ids.push(e.id);
        });
        if (c.fan)
          put(S_, 'vsf', { name: 'Вентилятор осевой с обратным клапаном Ø100/125', u: 'шт' }, r => {
            r.q++;
            r.ids.push(e.id);
          });
      }
  }
};
function mkVShaft() {
  let kind = mkVShaft.k || 'galv';
  const mk = p => {
    const pl = placeOnWall(p, 'wall');
    const near = pl.host && dist(pl.p, p) < 400;
    return {
      type: 'vshaft',
      ...vsDefaults(kind),
      slabHole: true,
      p: near ? pl.p : p,
      rot: near ? pl.rot : 0,
      host: near ? pl.host : null
    };
  };
  return {
    name: 'vshaft',
    base: () => null,
    prompt: () =>
      `Вентканал (${VSK[kind].n}): точка у стены [Оцинковка/МКД/Монолит/ПГП/Кнауф/Кирпич/Модульный/Сталь/ПВХ]:`,
    onInput(s) {
      const m = {
        оцинковка: 'galv',
        оц: 'galv',
        мкд: 'mkd',
        монолит: 'monolith',
        пгп: 'pgp',
        кнауф: 'gklshaft',
        кирпич: 'brick',
        модульный: 'modular',
        сталь: 'steel',
        пвх: 'pvc'
      };
      const k = m[s.trim().toLowerCase()];
      if (k) {
        kind = mkVShaft.k = k;
        return true;
      }
      return false;
    },
    onPoint(p) {
      addEnt({ ...mk(p), layer: ensureLayer('Вентиляция') });
      return 'end';
    },
    preview(cur) {
      drawEnt(mk(cur), 'ghost');
    }
  };
}

/* ---------- tools ---------- */
defineTools({
  vshaft: {
    command: { t: 'ВЕНТКАНАЛ', m: mkVShaft, a: ['vshaft', 'вентканал', 'шахта', 'вентблок'] },
    title: 'Вентканал / шахта · ВЕНТКАНАЛ',
    icon: '<rect x="4" y="2.5" width="12" height="15"/><rect x="6" y="4.5" width="3.4" height="11"/><rect x="10.6" y="4.5" width="3.4" height="11"/>',
    help: 'Вентканал / шахта: точка у стены. Тип — в строке команды: оцинковка (по умолчанию), МКД, монолит, ПГП, Кнауф, кирпич, модульный, сталь, ПВХ. Каналы, решётки и вентиляторы — в свойствах.'
  }
});

const VSNORM = {
  mkd: 'Вентблок МКД — общедомовое имущество: нельзя расширять, разбирать, подключать механическую вытяжку в сборный канал без обратного клапана; кухонную вытяжку — только в свой спутник/отдельный канал.',
  galv: 'Оцинкованная шахта: сталь по ГОСТ 14918, толщина листа по большей стороне (СП 60.13330, прил. К), для транзитных участков с нормируемым пределом огнестойкости — класс плотности В, лист ≥ 0,8 мм и огнезащита до EI 30 (EI 150 для дымоудаления). Секции по 1250 мм, крепление к стене не реже чем через 2 м, проход через перекрытие — с заделкой негорючим материалом.',
  monolith:
    'Монолитная шахта: стенки 160–200 мм, бетон B25; каналы внутри — отдельными воздуховодами со спутниками, ревизия у основания.',
  pgp: 'Шахта из ПГП 80: влагостойкие плиты, перевязка швов, крепление к перекрытию эластичными прокладками; предел огнестойкости EI 45 при толщине 80 мм.',
  gklshaft:
    'Шахтная стена Кнауф: обшивка ГКЛО с одной стороны (изнутри шахты не обшить), EI 45–90 по составу; профили ПС/ПН 50.',
  def: 'Отдельный канал на каждое помещение (кухня, санузел, котельная); над кровлей — по СП 7.13130 / СП 60.13330, оголовок с зонтом.'
};
/**
 * The bus-rail joint of two rectangular sections, one drawing for rectangular ducts and shaft sections: two thin
 * L-section flanges (1.5 mm, 20 mm out from the wall up to a 1000 mm side, 30 mm above) pressed together with a
 * 3.5 mm dark gasket between them; corner plates (3 mm, the side of the flange) with a bolt Ø8 and a nut; C-clips
 * (90 mm, every 300 mm, not closer than 100 mm to a corner) on the sides. c — the centre, u — the axis (unit), sx — the
 * direction of the width W (unit), H — the height; o: { col, tag, rail, fit }. The flanges, the gasket and the corner
 * plates are always drawn, the fixings and the folded feet — only near the camera.
 */
export function busJoint3(mb, c, u, sx, W, H, o = {}) {
  const R = o.rail ?? (Math.max(W, H) <= 1000 ? 20 : 30),
    fit = o.fit !== false && R >= 20,
    t = R >= 20 ? 1.5 : 1,
    g = R >= 20 ? 3.5 : 2,
    col = o.col || '#aeb4bb';
  const up = [u[1] * sx[2] - u[2] * sx[1], u[2] * sx[0] - u[0] * sx[2], u[0] * sx[1] - u[1] * sx[0]];
  const P = (a, s, v) => [
    c[0] + u[0] * a + sx[0] * s + up[0] * v,
    c[1] + u[1] * a + sx[1] * s + up[1] * v,
    c[2] + u[2] * a + sx[2] * s + up[2] * v
  ];
  // a slab by its axial, width and height ranges
  const slab = (a0, a1, s0, s1, v0, v1, cc) =>
    mb.obox(
      P(a0, (s0 + s1) / 2, (v0 + v1) / 2),
      P(a1, (s0 + s1) / 2, (v0 + v1) / 2),
      s1 - s0,
      v1 - v0,
      cc,
      undefined,
      sx
    );
  // a rectangular ring around the duct wall, out by `out` mm, from a0 to a1 along the axis
  const frame = (a0, a1, out, cc, inner = 0) => {
    const hw = W / 2 + out,
      hh = H / 2 + out,
      iw = W / 2 + inner,
      ih = H / 2 + inner;
    slab(a0, a1, -hw, hw, ih, hh, cc);
    slab(a0, a1, -hw, hw, -hh, -ih, cc);
    slab(a0, a1, -hw, -iw, -ih, ih, cc);
    slab(a0, a1, iw, hw, -ih, ih, cc);
  };
  const A1 = g / 2 + t,
    hw = W / 2 + R,
    hh = H / 2 + R;
  mb.tag(o.tag || `Шина соединительная ${R} мм`);
  frame(-A1, -g / 2, R, col);
  frame(g / 2, A1, R, col);
  mb.tag('Уплотнитель шинного соединения');
  frame(-g / 2, g / 2, R, '#23272c');
  if (fit) {
    mb.tag('Уголки шинного соединения');
    for (const sa of [-1, 1])
      for (const sb of [-1, 1])
        for (const sd of [-1, 1])
          slab(
            sd < 0 ? -A1 - 3 : A1,
            sd < 0 ? -A1 : A1 + 3,
            sa < 0 ? -hw : hw - R,
            sa < 0 ? -hw + R : hw,
            sb < 0 ? -hh : hh - R,
            sb < 0 ? -hh + R : hh,
            '#7d848c'
          );
  }
  mb.lod('n');
  // the feet of the flanges folded along the wall
  mb.tag(o.tag || `Шина соединительная ${R} мм`);
  for (const [a0, a1] of [
    [-A1 - 14, -A1],
    [A1, A1 + 14]
  ]) {
    slab(a0, a1, -W / 2 - t, W / 2 + t, H / 2, H / 2 + t, col);
    slab(a0, a1, -W / 2 - t, W / 2 + t, -H / 2 - t, -H / 2, col);
    slab(a0, a1, -W / 2 - t, -W / 2, -H / 2, H / 2, col);
    slab(a0, a1, W / 2, W / 2 + t, -H / 2, H / 2, col);
  }
  if (fit) {
    mb.tag('Болты и гайки шинного соединения');
    for (const sa of [-1, 1])
      for (const sb of [-1, 1]) {
        const s = sa * (hw - R / 2),
          v = sb * (hh - R / 2);
        mb.tube(P(-A1 - 6, s, v), P(A1 + 10.5, s, v), 4, '#3c4046', 8);
        mb.tube(P(A1 + 3, s, v), P(A1 + 8.5, s, v), 6.8, '#5b6168', 6);
      }
    mb.tag('Клипсы шинного соединения');
    // the clips of one side: centres along the side, ≥ 100 mm from the corners, a step of ≤ 300 mm
    const centres = side => {
      const range = side - 290;
      if (range < 0) return [];
      const n = range > 0 ? Math.ceil(range / 300) + 1 : 1;
      return Array.from({ length: n }, (_, i) => (n === 1 ? 0 : -range / 2 + (range * i) / (n - 1)));
    };
    const cw = A1 + 1.5,
      L2 = 45;
    const clip = (sc, b, alongW) => {
      // alongW: a clip on the top / bottom side (runs along the width), else on a left / right side
      const out = alongW ? hh : hw;
      const [o0, o1] = b > 0 ? [out - 9, out + 1.5] : [-out - 1.5, -out + 9];
      const [k0, k1] = b > 0 ? [out, out + 1.5] : [-out - 1.5, -out];
      const sl = (a0, a1, q0, q1) =>
        alongW ? slab(a0, a1, sc - L2, sc + L2, q0, q1, '#d5dade') : slab(a0, a1, q0, q1, sc - L2, sc + L2, '#d5dade');
      sl(-cw, cw, k0, k1);
      sl(-cw, -A1, o0, o1);
      sl(A1, cw, o0, o1);
    };
    for (const b of [-1, 1]) {
      for (const sc of centres(2 * hw)) clip(sc, b, true);
      for (const sc of centres(2 * hh)) clip(sc, b, false);
    }
  }
  mb.lod('');
}
/** 3D of a galvanised shaft: shell of bent sheets, partitions, section joints, brackets, insulation, GKL box. */
function buildGalv(mb, e, L, z0, z1, parts) {
  const W = L.W,
    D = L.D,
    ti = GV_INS_T[e.ins] || 0;
  const x0 = -W / 2 + ti,
    x1 = W / 2 - ti,
    y0 = ti,
    y1 = D - ti; // sheet shell
  const zinc = '#c9ced4',
    seam = '#aeb4bb';
  if (e.box === 'gkl' && !parts) {
    mb.tag('Короб ГКЛ 12,5 на профиле');
    mb.box(-W / 2 - 40, 0, z0, W / 2 + 40, D + 40, z1, '#f1f0ea');
    return;
  }
  if (ti && !parts) {
    mb.tag(GV_INS[e.ins]);
    mb.box(-W / 2, 0, z0, W / 2, D, z1, e.ins === 'fire' ? '#dcdcd6' : '#e8d9a8');
    for (let z = z0 + GV_SEC; z < z1; z += GV_SEC)
      mb.box(-W / 2 - 0.5, -0.5, z - 25, W / 2 + 0.5, D + 0.5, z + 25, '#cfd2d4');
  } else {
    const t = 1.5; // visual sheet thickness
    mb.tag(`Лист оцинкованный ${gvSheet(e)} мм (гнутые элементы)`);
    mb.box(x0, y0, z0, x1, y0 + t, z1, zinc);
    mb.box(x0, y1 - t, z0, x1, y1, z1, zinc);
    mb.box(x0, y0, z0, x0 + t, y1, z1, zinc);
    mb.box(x1 - t, y0, z0, x1, y1, z1, zinc);
    mb.tag('Перегородки между каналами (лист с отбортовкой)');
    L.cells.slice(0, -1).forEach(c => mb.box(c.x1 - W / 2, y0, z0, c.x1 - W / 2 + t, y1, z1, zinc));
    mb.tag('Угловые фальцы');
    for (const [x, y] of [
      [x0, y0],
      [x1, y0],
      [x0, y1],
      [x1, y1]
    ])
      mb.box(x - 6, y - 6, z0, x + 6, y + 6, z1, seam);
    const cx = (x0 + x1) / 2,
      cy = (y0 + y1) / 2;
    for (let z = z0 + GV_SEC; z < z1; z += GV_SEC)
      busJoint3(mb, [cx, cy, z], [0, 0, 1], [1, 0, 0], x1 - x0, y1 - y0, {
        col: seam,
        tag: GV_JOIN[e.join] || GV_JOIN.rail,
        rail: e.join === 'falc' ? 6 : undefined,
        fit: e.join !== 'falc'
      });
    if (parts && ti) {
      mb.tag(GV_INS[e.ins]);
      mb.box(-W / 2, 0, z0, W / 2, D, z1, '#dcdcd6', 0.25);
    }
  }
  mb.tag('Кронштейн крепления к стене');
  for (let z = z0 + 600; z < z1; z += 2000)
    for (const sx of [-1, 1])
      mb.box(sx * (W / 2) - (sx > 0 ? 0 : 40), 0, z, sx * (W / 2) + (sx > 0 ? 40 : 0), 60, z + 40, '#8b939c');
  mb.tag('Узел прохода через перекрытие (огнезащитная заделка)');
  mb.box(-W / 2 - 30, -0.5, z0 - 2, W / 2 + 30, D + 30, z0 + 40, '#b9473f');
}
function inlets3(mb, e, L) {
  const W = L.W,
    D = L.D;
  for (const c of L.cells) {
    if (!c.inlet) continue;
    const [gw, gh] = String(c.gs || '150x150')
      .split('x')
      .map(Number);
    const cx = (c.x0 + c.x1) / 2 - W / 2;
    mb.tag(`Решётка вентиляционная ${gw}×${gh}`);
    mb.box(cx - gw / 2 - 15, D, c.z - gh / 2 - 15, cx + gw / 2 + 15, D + 6, c.z + gh / 2 + 15, '#eef0f2');
    for (let z = c.z - gh / 2 + 10; z < c.z + gh / 2 - 5; z += 18)
      mb.box(cx - gw / 2, D + 6, z, cx + gw / 2, D + 10, z + 6, '#d6d9dd');
    if (c.fan) {
      mb.tag('Вентилятор с обратным клапаном');
      mb.smooth(true);
      mb.tube([cx, D + 10, c.z], [cx, D + 40, c.z], gw / 2 - 5, '#f6f7f8', 24);
      mb.smooth(false);
    }
    mb.tag('Канал (проём в стенке)');
    mb.box(
      cx - Math.min(gw, c.w) / 2,
      L.tw + c.h,
      c.z - gh / 2,
      cx + Math.min(gw, c.w) / 2,
      D - 0.5,
      c.z + gh / 2,
      '#2b2f35'
    );
  }
}
/** Specification of a galvanised sheet shaft. */
function galvSpec(e, L, H, put, S_) {
  const t = gvSheet(e);
  const P_ = (2 * (L.W + L.D)) / 1000,
    Hm = H + (lvCur().slab || 200) / 1000;
  const parts = ((e.ch.length - 1) * (L.D - 2 * L.tw)) / 1000;
  const sec = Math.ceil((Hm * 1000) / GV_SEC),
    joints = Math.max(0, sec - 1);
  put(
    S_,
    'gvs' + t,
    {
      name: `Сталь тонколистовая оцинкованная t=${String(t).replace('.', ',')} мм, ГОСТ 14918 (гнутые листы шахты, +12 % на фальцы)`,
      u: 'м²'
    },
    r => {
      r.q = Math.round((r.q + (P_ + parts) * Hm * 1.12) * 10) / 10;
      r.ids.push(e.id);
    }
  );
  put(
    S_,
    'gvsec',
    { name: `Секция шахты ${Math.round(L.W)}×${Math.round(L.D)} мм, h=${GV_SEC} (изготовление)`, u: 'шт' },
    r => {
      r.q += sec;
      r.ids.push(e.id);
    }
  );
  for (const r of gvJointRows(P_, joints, e.join))
    put(S_, r.k, { name: r.name, u: r.u }, x => {
      x.q = r.u === 'м' ? Math.round((x.q + r.q) * 10) / 10 : x.q + r.q;
      x.ids.push(e.id);
    });
  put(S_, 'gvriv', { name: 'Заклёпка вытяжная 4×10 / саморез с буром (фальцы, перегородки)', u: 'шт' }, r => {
    r.q += Math.ceil(((4 + 2 * (e.ch.length - 1)) * Hm * 1000) / 150);
    r.ids.push(e.id);
  });
  put(S_, 'gvseal', { name: 'Герметик для воздуховодов (фальцы и стыки), 310 мл', u: 'шт' }, r => {
    r.q += Math.ceil((4 * Hm + P_ * joints) / 12); // ≈ 12 m of seam per cartridge
    r.ids.push(e.id);
  });
  put(S_, 'gvbr', { name: 'Кронштейн крепления шахты к стене (оцинк.) с анкером', u: 'шт' }, r => {
    r.q += 2 * Math.max(1, Math.ceil(Hm / 2));
    r.ids.push(e.id);
  });
  put(S_, 'gvslab', { name: 'Узел прохода через перекрытие: огнезащитная заделка (пена/мастика EI)', u: 'шт' }, r => {
    r.q++;
    r.ids.push(e.id);
  });
  if (e.ins && e.ins !== 'none')
    put(S_, 'gvins' + e.ins, { name: GV_INS[e.ins], u: 'м²' }, r => {
      r.q = Math.round((r.q + (P_ + (8 * (GV_INS_T[e.ins] || 0)) / 1000) * Hm * 1.1) * 10) / 10;
      r.ids.push(e.id);
    });
}
