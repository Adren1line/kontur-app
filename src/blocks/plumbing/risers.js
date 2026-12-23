/**
 * blocks/plumbing/risers
 *
 * Risers with inlet nodes (tees, angle taps) and sewer risers.
 */
import { TAU } from '../../core/env.js';
import { changed, pushUndo } from '../../core/history.js';
import { roundPath } from '../../core/mesh.js';
import { CUTK, lvCur } from '../building/index.js';
import { defineTools, mkFix } from '../commands/index.js';
import { LP } from '../routing/index.js';
import { FIXK } from './fixtures.js';
import { GOFS_COL, gofDepth, gofPitch, gofSpec } from './gofra-data.js';
import { PSYS } from './pipes.js';
import { gofraTube } from './plumb-parts.js';
import { rkBuild, rkKey, rkPorts, rkSer, rkSpec, rkTees } from './riser-sewer.js';

/* стояки: узлы ввода (тройник / угловая врезка / седёлка) с регулировкой по высоте, кран, фильтр, редуктор, счётчик, обратный клапан, электрокран;
   канализационный стояк: тройники 90°/45° по высоте, ревизия
   local: x along the wall, y from the wall, z up from the floor */
var RTAP = {
  tee: 'тройник на стояке',
  angle: 'угловая врезка (тройник + отвод вниз/вверх)',
  saddle: 'врезка хомутом (седёлка)'
};
var RCH = [
  ['ball', 'Кран шаровой', 70],
  ['filter', 'Фильтр сетчатый косой', 80],
  ['reducer', 'Регулятор давления с манометром', 95],
  ['meter', 'Счётчик воды', 110],
  ['check', 'Обратный клапан', 60],
  ['evalve', 'Кран с электроприводом (защита от протечек)', 110]
];
export function riserNodeDef(sys, x) {
  return {
    sys,
    x,
    tap: 'tee',
    z: 600,
    dir: 'right',
    drop: 0,
    ball: true,
    filter: true,
    reducer: false,
    meter: true,
    check: true,
    evalve: false,
    d: 20
  };
}
function riserNodes(e) {
  const c = e.cfg;
  if (!c.nodes) c.nodes = [riserNodeDef('hvs', -(c.gap || 100) / 2), riserNodeDef('gvs', (c.gap || 100) / 2)];
  return c.nodes;
}
const RDIR = { right: [1, 0], left: [-1, 0], front: [0, 1] };
function riserNodePath(e, nd) {
  const c = e.cfg;
  const d = RDIR[nd.dir] || RDIR.right;
  const r0 = (c.dn || 32) / 2;
  const o = [nd.x, c.y];
  const z = nd.z;
  const pts = [
    [o[0], o[1], z],
    [o[0] + d[0] * (r0 + 60), o[1] + d[1] * (r0 + 60), z]
  ];
  let p = pts[1];
  if (nd.tap === 'angle' && nd.drop) {
    pts.push([p[0], p[1], z + nd.drop]);
    p = pts[2];
  }
  const items = [];
  let s = 0;
  const base = [p[0], p[1], p[2]];
  for (const [k, n, L] of RCH) {
    if (!nd[k]) continue;
    items.push({ k, n, L, a: s });
    s += L + 12;
  }
  const end = [base[0] + d[0] * (s + 40), base[1] + d[1] * (s + 40), base[2]];
  pts.push(end);
  return { pts, items, base, d, end };
}
function riserWBuild(mb, e) {
  const c = e.cfg,
    top = c.top || lvCur().h || 3000;
  const r0 = (c.dn || 32) / 2;
  mb.smooth(true);
  for (const nd of riserNodes(e)) {
    const col = (PSYS[nd.sys] || PSYS.hvs).col;
    mb.tag(`Стояк ${PSYS[nd.sys] ? PSYS[nd.sys].n : ''} Ø${c.dn || 32}`);
    const z0 = lvCur().top - (lvCur().slab || 200);
    if (c.mat === 'stainless') {
      // the corrugated stainless riser: the same crests as the pipe of this material (gofra-data.js, plumb-parts.js)
      const gs = gofSpec(c.dn || 32);
      gofraTube(
        mb,
        [
          [nd.x, c.y, z0],
          [nd.x, c.y, top]
        ],
        gs.od / 2,
        gofDepth(gs),
        gofPitch(gs),
        GOFS_COL
      );
    } else mb.cyl(nd.x, c.y, z0, top, r0, c.mat === 'ppr' ? '#e9ecef' : '#9aa1a9', 20);
    const R = riserNodePath(e, nd);
    mb.tag(nd.tap === 'saddle' ? 'Врезка хомутом (седёлка)' : 'Тройник на стояке');
    if (nd.tap === 'saddle') mb.cyl(nd.x, c.y, nd.z - 40, nd.z + 40, r0 + 6, '#7d848c', 20);
    else mb.cyl(nd.x, c.y, nd.z - 35, nd.z + 35, r0 + 4, '#c9a640', 20);
    mb.tag('Отвод / патрубок');
    mb.sweep(roundPath(R.pts, 25).pts, nd.d / 2 + 2, '#c9a640', 16);
    const P_ = a => [R.base[0] + R.d[0] * a, R.base[1] + R.d[1] * a, R.base[2]];
    const ax = [R.d[0], R.d[1], 0],
      up = [0, 0, 1],
      sd = [-R.d[1], R.d[0], 0];
    const rb = nd.d / 2 + 9;
    for (const it of R.items) {
      const A = P_(it.a),
        B = P_(it.a + it.L),
        M = P_(it.a + it.L / 2);
      mb.tag(it.n);
      if (it.k === 'ball') {
        mb.tube(A, B, rb, '#c9a640', 20);
        mb.tube(M, [M[0], M[1], M[2] + rb + 12], 5, '#c9a640', 10);
        mb.tag('Рычаг крана');
        mb.box(
          M[0] - 6 + sd[0] * 0,
          M[1] - 6,
          M[2] + rb + 10,
          M[0] + 6 + ax[0] * 90,
          M[1] + 6 + ax[1] * 90,
          M[2] + rb + 20,
          nd.sys === 'gvs' ? '#d64545' : '#2f6db5'
        );
      } else if (it.k === 'filter') {
        mb.tube(A, B, rb, '#c9a640', 20);
        mb.tube(M, [M[0] + ax[0] * 25, M[1] + ax[1] * 25, M[2] - 70], rb * 0.75, '#c9a640', 18);
      } else if (it.k === 'meter') {
        mb.tube(A, B, rb, '#c9a640', 20);
        mb.tag('Счётный механизм');
        mb.cyl(M[0], M[1], M[2] + rb - 2, M[2] + rb + 28, 34, '#eef0f2', 28);
        mb.cyl(M[0], M[1], M[2] + rb + 28, M[2] + rb + 31, 30, nd.sys === 'gvs' ? '#d64545' : '#2f6db5', 28);
        mb.tag('Пломба');
        mb.box(
          M[0] + sd[0] * 30 - 4,
          M[1] + sd[1] * 30 - 4,
          M[2] - 6,
          M[0] + sd[0] * 30 + 4,
          M[1] + sd[1] * 30 + 4,
          M[2] + 6,
          '#c94b4b'
        );
      } else if (it.k === 'check') {
        mb.tube(A, B, rb - 1, '#c9a640', 20);
      } else if (it.k === 'reducer') {
        mb.tube(A, B, rb + 3, '#c9a640', 20);
        mb.cyl(M[0], M[1], M[2] + rb, M[2] + rb + 40, 10, '#c9a640', 12);
        mb.tag('Манометр');
        mb.tube(
          [M[0], M[1], M[2] + rb + 40],
          [M[0] + sd[0] * 12, M[1] + sd[1] * 12, M[2] + rb + 40],
          28,
          '#eef0f2',
          24
        );
      } else if (it.k === 'evalve') {
        mb.tube(A, B, rb, '#c7ccd2', 20);
        mb.tag('Электропривод');
        mb.box(M[0] - 30, M[1] - 30, M[2] + rb, M[0] + 30, M[1] + 30, M[2] + rb + 60, '#eef0f2');
      }
    }
  }
  mb.smooth(false);
}
function riserWPorts(e) {
  return riserNodes(e).map(nd => {
    const R = riserNodePath(e, nd);
    return {
      s: nd.sys,
      d: nd.d || 20,
      x: R.end[0],
      y: R.end[1],
      z: R.end[2],
      n: `выход узла ввода ${PSYS[nd.sys] ? PSYS[nd.sys].n : ''}${nd.meter ? ' (после счётчика)' : ''}`
    };
  });
}
/* отверстие в плите, которое стояк делает сам (cfg.slabHole; зазор cfg.holeGap, мм на сторону, по умолчанию 20 — как у проходки связи этажей) */
const HOLE_GAP = 20;
/** Panel rows of a riser: the «Отверстие в плите» flag and, when it is on, the gap. */
const holeRows = e => [
  ['Отверстие в плите (стояк делает само)', 'cfg.slabHole', 'b'],
  ...(e.cfg.slabHole ? [['Зазор отверстия, мм на сторону', 'cfg.holeGap', 'n']] : [])
];
/**
 * The hole a riser makes in the slabs it crosses: { polys, z0, z1 } (z from the floor of its level `lv`), or null when
 * the flag cfg.slabHole is off. Sewer riser — a circle Ø(110 + 2 gaps); water risers — a circle each, or one rectangle
 * over both when their sleeves are closer than 100 mm.
 */
function riserHole(e, lv) {
  const c = e.cfg;
  if (!c || !c.slabHole) return null;
  const g = c.holeGap >= 0 && c.holeGap !== '' && c.holeGap != null ? +c.holeGap : HOLE_GAP;
  const sz = d => Math.ceil((d + 2 * g) / 10) * 10;
  const ring = (x, y, d) =>
    Array.from({ length: 32 }, (_, i) =>
      LP(e, x + Math.cos((i / 32) * TAU) * (d / 2), y + Math.sin((i / 32) * TAU) * (d / 2))
    );
  let polys;
  if (e.kind === 'riserK') polys = [ring(0, c.y, sz(110))];
  else {
    const ds = sz(c.dn || 32),
      xs = (c.nodes || [{ x: -(c.gap || 100) / 2 }, { x: (c.gap || 100) / 2 }]).map(n => n.x);
    const x0 = Math.min(...xs),
      x1 = Math.max(...xs);
    polys =
      x1 - x0 < ds + 100
        ? [
            [
              [x0 - ds / 2, c.y - ds / 2],
              [x1 + ds / 2, c.y - ds / 2],
              [x1 + ds / 2, c.y + ds / 2],
              [x0 - ds / 2, c.y + ds / 2]
            ].map(([x, y]) => LP(e, x, y))
          ]
        : xs.map(x => ring(x, c.y, ds));
  }
  const z = +e.z || 0;
  return { polys, z0: z + lv.top - (lv.slab || 200), z1: z + (c.top || lv.h || 3000) };
}
for (const k of ['riserK', 'riserW'])
  CUTK['fix:' + k] = (e, where) => {
    const h = where === 'floor' ? riserHole(e, lvCur()) : null;
    return h ? h.polys.flat() : null;
  };
/** The vertical bodies of a riser for the frames of the walls (XT.fix.frameBodies): the axes [x, …] in the axes of the riser, the radius, the medium. */
function riserBodies(e, xs, r, sewer) {
  const lv = lvCur(),
    z0 = lv.top - (lv.slab || 200),
    z1 = e.cfg.top || lv.h || 3000;
  return xs.map(([x, n]) => {
    const p = LP(e, x, e.cfg.y);
    return {
      a: [p.x, p.y, z0],
      b: [p.x, p.y, z1],
      r,
      d: Math.round(2 * r),
      sewer,
      thru: false,
      label: `Стояк ${n} Ø${Math.round(2 * r)}`
    };
  });
}
FIXK.riserW = {
  cat: 1,
  n: 'Стояки ХВС/ГВС с узлами ввода',
  src: true,
  cfg: () => ({ y: 80, gap: 100, dn: 32, mat: 'steel', top: 0, nodes: null }),
  /** Added to the config of a NEW riser (a project saved earlier has none of it): the riser makes the hole in the slab itself. */
  cfgNew: () => ({ slabHole: true }),
  /** The risers themselves (their nodes stand in the room). */
  frameBodies: e =>
    riserBodies(
      e,
      riserNodes(e).map(nd => [nd.x, (PSYS[nd.sys] || PSYS.hvs).n]),
      (e.cfg.dn || 32) / 2,
      false
    ),
  slabHole: riserHole,
  ports: e => riserWPorts(e),
  plan: e => {
    const c = e.cfg,
      r0 = (c.dn || 32) / 2;
    const out = [];
    for (const nd of riserNodes(e)) {
      out.push({ circ: [nd.x, c.y, r0] });
      const R = riserNodePath(e, nd);
      out.push({ poly: R.pts.map(p => [p[0], p[1]]), open: true, thick: true });
      for (const it of R.items) {
        const a = [R.base[0] + R.d[0] * it.a, R.base[1] + R.d[1] * it.a],
          b = [R.base[0] + R.d[0] * (it.a + it.L), R.base[1] + R.d[1] * (it.a + it.L)];
        const sx = -R.d[1] * 14,
          sy = R.d[0] * 14;
        out.push({
          poly: [
            [a[0] + sx, a[1] + sy],
            [b[0] + sx, b[1] + sy],
            [b[0] - sx, b[1] - sy],
            [a[0] - sx, a[1] - sy]
          ]
        });
      }
    }
    return out;
  },
  k3: e => lvCur().h,
  build(mb, e) {
    riserWBuild(mb, e);
  },
  panel: e => {
    const c = e.cfg;
    const rows = [
      ['От стены до оси', 'cfg.y', 'n'],
      ['Расстояние между стояками', 'cfg.gap', 'n'],
      ...holeRows(e),
      [
        'Диаметр стояка',
        'cfg.dn',
        's',
        [
          [25, 'Ø25'],
          [32, 'Ø32'],
          [40, 'Ø40'],
          [50, 'Ø50']
        ]
      ],
      [
        'Материал',
        'cfg.mat',
        's',
        [
          ['steel', 'сталь оцинкованная'],
          ['ppr', 'PPR'],
          ['stainless', 'нержавеющая гофра']
        ]
      ]
    ];
    riserNodes(e).forEach((nd, i) => {
      const P_ = `cfg.nodes.${i}.`;
      rows.push(
        ['', `<b>Узел ввода ${PSYS[nd.sys] ? PSYS[nd.sys].n : ''}</b>`, 'r'],
        ['Врезка', P_ + 'tap', 's', Object.entries(RTAP)],
        ['Высота врезки, мм', P_ + 'z', 'n'],
        ...(nd.tap === 'angle' ? [['Опуск/подъём после отвода, мм (− вниз)', P_ + 'drop', 'n']] : []),
        [
          'Направление',
          P_ + 'dir',
          's',
          [
            ['right', 'вправо вдоль стены'],
            ['left', 'влево вдоль стены'],
            ['front', 'от стены']
          ]
        ],
        [
          'Ду выхода',
          P_ + 'd',
          's',
          [
            [16, 'Ø16 (½″)'],
            [20, 'Ø20 (½″)'],
            [25, 'Ø25 (¾″)']
          ]
        ],
        ...RCH.map(([k, n]) => [n, P_ + k, 'b'])
      );
    });
    return rows;
  },
  spec: e => {
    const r = [];
    for (const nd of riserNodes(e)) {
      const sn = PSYS[nd.sys] ? PSYS[nd.sys].n : '';
      r.push([
        `rwt${nd.tap}${e.cfg.dn}`,
        nd.tap === 'saddle'
          ? `Врезка хомутом (седёлка) Ø${e.cfg.dn}×½″`
          : `Тройник на стояке Ø${e.cfg.dn}×${nd.d === 25 ? '¾″' : '½″'}${nd.tap === 'angle' ? ' + отвод 90°' : ''}`
      ]);
      for (const [k, n] of RCH)
        if (nd[k])
          r.push([
            `rw${k}${nd.sys}`,
            k === 'meter'
              ? `Счётчик воды ${sn} Ду15, с импульсным выходом (поверка)`
              : `${n} ${nd.d === 25 ? '¾″' : '½″'}`
          ]);
      if (nd.meter) r.push(['rwseal', 'Опломбировка счётчиков (заявка в УК)']);
    }
    return r;
  }
};
// sewer riser: tees by height (90° / 45°), cleanout
const riserKTees = rkTees;
FIXK.riserK = {
  cat: 2,
  /** «+ тройник» / «− тройник» buttons of the sewer riser panel */
  action(e, a) {
    if (a === 'rkadd') {
      pushUndo();
      const T = riserKTees(e);
      const l = T[T.length - 1];
      T.push({ z: (l ? l.z : 300) + 400, dn: 50, ang: 45, dir: 'front' });
      changed();
      return;
    }
    if (a === 'rkdel') {
      pushUndo();
      const T = riserKTees(e);
      if (T.length > 1) T.pop();
      changed();
      return;
    }
  },
  n: 'Стояк канализации Ø110 (тройники, ревизия)',
  cfg: () => ({ y: 80, top: 0, rev: 1000, tees: null }),
  /** Added to the config of a NEW riser (a project saved earlier has none of it): the riser makes the hole in the slab itself. */
  // a new sewer riser stands 90 mm off the wall: the clamp POLO-CLIP DN110 with its socket needs 90 mm (sewClampGap); old risers keep their 80
  cfgNew: () => ({ slabHole: true, y: 90, sser: 'polokal' }),
  /** The riser itself, Ø110. */
  frameBodies: e => riserBodies(e, [[0, 'К1']], 55, true),
  slabHole: riserHole,
  /** The series POLO-KAL NG: the series options of the riser go away with it (they are options of that series only). */
  onSet(e, p) {
    if (p === 'cfg.sser' && rkSer(e) !== 'polokal') {
      delete e.cfg.sclip;
      delete e.cfg.sfix;
      delete e.cfg.sasv;
    }
  },
  ports: e =>
    rkSer(e) === 'polokal'
      ? rkPorts(e, riserKTees(e))
      : riserKTees(e).map((t, i) => {
          const d = RDIR[t.dir] || RDIR.front;
          return {
            s: 'k',
            d: t.dn,
            x: d[0] * 90,
            y: e.cfg.y + d[1] * 90,
            z: t.z,
            n: `тройник ${t.ang}° Ø110×${t.dn} на +${t.z}`
          };
        }),
  plan: e => {
    const out = [{ circ: [0, e.cfg.y, 55] }, { circ: [0, e.cfg.y, 90], dash: true }];
    for (const t of riserKTees(e)) {
      const d = RDIR[t.dir] || RDIR.front;
      out.push({
        poly: [
          [0, e.cfg.y],
          [d[0] * 110, e.cfg.y + d[1] * 110]
        ],
        open: true,
        thick: true
      });
    }
    return out;
  },
  k3: e => [lvCur().h, rkKey(e, riserKTees(e))],
  build(mb, e) {
    if (rkBuild(mb, e, riserKTees(e))) return;
    const c = e.cfg,
      top = c.top || lvCur().h || 3000;
    mb.smooth(true);
    mb.tag('Стояк К1 Ø110');
    mb.cyl(0, c.y, -(lvCur().slab || 200) + lvCur().top, top, 55, '#9a8a78', 24);
    for (const t of riserKTees(e)) {
      const d = RDIR[t.dir] || RDIR.front;
      mb.tag(`Тройник ${t.ang}° Ø110×${t.dn}`);
      mb.cyl(0, c.y, t.z - 110, t.z + 110, 59, '#8a7b6a', 24);
      const L = 130;
      const dz = t.ang == 45 ? L * 0.7 : 0;
      mb.sweep(
        [
          [0, c.y, t.z - dz * 0.6],
          [d[0] * L, c.y + d[1] * L, t.z + dz * 0.4]
        ],
        t.dn / 2 + 3,
        '#8a7b6a',
        20
      );
    }
    if (c.rev) {
      mb.tag('Ревизия Ø110');
      mb.cyl(0, c.y, c.rev - 80, c.rev + 80, 60, '#8a7b6a', 24);
      mb.tube([0, c.y + 55, c.rev], [0, c.y + 80, c.rev], 40, '#6f6252', 20);
    }
    mb.smooth(false);
  },
  panel: e => {
    const rows = [
      ['От стены до оси', 'cfg.y', 'n'],
      ...holeRows(e),
      ['Ревизия на высоте (0 — нет)', 'cfg.rev', 'n'],
      [
        'Серия',
        'cfg.sser',
        's',
        [
          // the parametric series stays only where an old project has it
          ...(rkSer(e) === 'polokal' ? [] : [['pp', 'ПП (параметрические детали, старые проекты)']]),
          ['polokal', 'Poloplast POLO-KAL NG (модели)']
        ]
      ],
      [
        'Хомуты',
        'cfg.sclon',
        's',
        [
          ['', 'да'],
          ['0', 'нет (не рисуются и не считаются)']
        ]
      ],
      [
        'Крепление',
        'cfg.sat',
        's',
        [
          ['', 'к стене (авто)'],
          ['none', 'нет']
        ]
      ],
      ...(rkSer(e) === 'polokal'
        ? [
            [
              'Хомут',
              'cfg.sclip',
              's',
              [
                ['m8', 'POLO-CLIP, резьба M8'],
                ['m10', 'POLO-CLIP, резьба M10'],
                ['hs', 'POLO-CLIP HS шумопоглощающий']
              ]
            ],
            [
              'Крепление хомута',
              'cfg.sfix',
              's',
              [
                ['rod', 'шпилька'],
                ['plate', 'опорная пластина RBT с шумоизолирующим элементом']
              ]
            ],
            [
              'Защита от расстыковки',
              'cfg.sasv',
              's',
              [
                ['', 'нет'],
                ['1', 'соединительные хомуты ASV на раструбах']
              ]
            ]
          ]
        : [])
    ];
    riserKTees(e).forEach((t, i) => {
      const P_ = `cfg.tees.${i}.`;
      rows.push(
        ['', `<b>Тройник ${i + 1}</b>`, 'r'],
        ['Высота оси, мм', P_ + 'z', 'n'],
        ['Угол', 'ang', 'r'],
        [
          'Угол',
          P_ + 'ang',
          's',
          [
            [45, '45° (косой)'],
            [90, '90°']
          ]
        ],
        [
          'Отвод Ø',
          P_ + 'dn',
          's',
          [
            [50, 'Ø50'],
            [110, 'Ø110']
          ]
        ],
        [
          'Направление',
          P_ + 'dir',
          's',
          [
            ['front', 'от стены'],
            ['left', 'влево'],
            ['right', 'вправо']
          ]
        ]
      );
    });
    return rows.filter(r => r[1] !== 'ang');
  },
  info: e => [
    'Тройники',
    `${riserKTees(e).length}`,
    `<dt></dt><dd><button class="btn" data-xa="rkadd">+ Тройник</button> <button class="btn" data-xa="rkdel">− последний</button></dd>`
  ],
  spec: e => {
    const pk = rkSpec(e, riserKTees(e));
    if (pk) return pk;
    const r = riserKTees(e).map(t => [`rkt${t.ang}${t.dn}`, `Тройник ${t.ang}° Ø110×${t.dn}`]);
    if (e.cfg.rev) r.push(['rkrev', 'Ревизия Ø110']);
    r.push(
      ['rkcl', 'Хомут стояка с резиновым уплотнением'],
      ['rkfire', 'Противопожарная муфта Ø110 (на проходе перекрытия)']
    );
    return r;
  }
};

/* ---------- tools: the rough-in group of the palette ---------- */
defineTools({
  manifold: {
    command: {
      t: 'КОЛЛЕКТОРНЫЙУЗЕЛ',
      m: () => mkFix('manifold'),
      a: ['manifold', 'коллекторныйузел']
    },
    title: 'Коллекторный узел: гребёнки, краны, шкаф · КОЛЛЕКТОРНЫЙУЗЕЛ',
    icon: '<path d="M3 6h14M3 12h14"/><path d="M6 6v4M10 6v4M14 6v4M6 12v4M10 12v4M14 12v4"/>',
    help: 'Коллекторный узел: точка у стены. Состав узла — «Коллектор…» в свойствах.'
  },
  wout: {
    command: { t: 'ВЫВОДВОДЫ', m: () => mkFix('wout'), a: ['wout', 'выводводы', 'водорозетка', 'водорозетки'] },
    title: 'Вывод воды со стены: водорозетки на планке или в модуле, выпуск канализации · ВЫВОДВОДЫ',
    icon: '<rect x="3" y="7" width="14" height="6" rx="1"/><circle cx="7" cy="10" r="1.6"/><circle cx="13" cy="10" r="1.6"/>',
    help: 'Вывод воды со стены: точка у стены. Назначение, исполнение и подводка — в свойствах. [ИзПола] — выводы из пола.'
  },
  vtrap: {
    command: { t: 'ГИДРОЗАТВОР', m: () => mkFix('vtrap'), a: ['vtrap', 'гидрозатвор'] },
    title: 'Гидрозатвор встраиваемый для стиральной и посудомоечной машины · ГИДРОЗАТВОР',
    icon: '<rect x="5" y="4" width="10" height="12" rx="1.5"/><path d="M8 8h4M10 8v5"/><circle cx="10" cy="13" r="1.2"/>',
    help: 'Гидрозатвор: точка у стены. Модель, высота и назначение — в свойствах.'
  },
  wcfloor: {
    command: { t: 'УНИТАЗ', m: () => mkFix('wcfloor'), a: ['wcfloor', 'унитаз'] },
    title: 'Унитаз напольный · УНИТАЗ',
    icon: '<rect x="6" y="2.5" width="8" height="4" rx="1"/><path d="M6.5 8.5h7a0 0 0 0 1 0 0v2a3.5 5 0 0 1-7 0z"/><path d="M8.5 16v1.5h3V16"/>',
    help: 'Унитаз напольный: точка у стены. Подвесной ставится инструментом «Инсталляция».'
  },
  sink: {
    command: { t: 'РАКОВИНА', m: () => mkFix('sink'), a: ['sink', 'раковина', 'умывальник'] },
    title: 'Раковина (в т. ч. с тумбой); [Мойка] — кухонная мойка · РАКОВИНА',
    icon: '<path d="M3 9h14v1.5a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5z"/><path d="M10 9V5.5a1.8 1.8 0 0 1 3.5 0"/>',
    help: 'Раковина: точка у стены. Форма, размер и тумба — в свойствах. [Мойка] — кухонная мойка.'
  },
  bath: {
    command: { t: 'ВАННА', m: () => mkFix('bath'), a: ['bath', 'ванна'] },
    title: 'Ванна; [Душ] — душевая зона, поддон · ВАННА',
    icon: '<path d="M2.5 9.5h15v2a4 4 0 0 1-4 4h-7a4 4 0 0 1-4-4z"/><path d="M5 9.5V5a1.6 1.6 0 0 1 3.2 0"/><path d="M6 15.5l-.8 2M14 15.5l.8 2"/>',
    help: 'Ванна: точка у стены. Размер, экран и слив — в свойствах. [Душ] — душевая зона или поддон.'
  },
  mixer: {
    command: { t: 'СМЕСИТЕЛЬ', m: () => mkFix('mixer'), a: ['mixer', 'смеситель', 'кран'] },
    title: 'Смеситель; [СкрытыйДуш], [ДушеваяСистема], [Гигиенический] · СМЕСИТЕЛЬ',
    icon: '<path d="M6 16v-6a4 4 0 0 1 8 0v1.5"/><path d="M4.5 16h4"/><path d="M12.5 11.5h3"/><path d="M6 6.5L4.5 4.5"/>',
    help: 'Смеситель: точка у стены или у прибора. Модель — в свойствах. Опции: скрытый душ, душевая система, гигиенический душ.'
  },
  riserw: {
    command: { t: 'СТОЯКВОДЫ', m: () => mkFix('riserW'), a: ['riserw', 'стояквод', 'стояквв', 'стоякводы'] },
    title: 'Стояки ХВС/ГВС с узлами ввода · СТОЯКВОДЫ',
    icon: '<path d="M7 2v16M13 2v16"/><path d="M7 7h-3M13 12h3"/>',
    help: 'Стояки ХВС/ГВС: точка у стены. Узлы ввода — тройник, угловая врезка или седёлка, кран, фильтр, редуктор, счётчик — в свойствах.'
  },
  inst: {
    command: { t: 'ИНСТАЛЛЯЦИЯ', m: () => mkFix('wcinst'), a: ['inst', 'инсталляция', 'каркас'] },
    title: 'Инсталляция для подвесного унитаза: рама, бачок, клавиша · ИНСТАЛЛЯЦИЯ',
    icon: '<rect x="4" y="2.5" width="12" height="15" rx="1"/><path d="M7 5h6v5H7z"/><path d="M8 13h4"/>',
    help: 'Инсталляция: точка у стены. Высота рамы, клавиша и унитаз — в свойствах.'
  }
});
