/**
 * blocks/plumbing/drains
 *
 * Floor drains (Viega, MCH, point drains) and pipes in the screed.
 */
import { S } from '../../core/document.js';
import { inPoly, polyCentroid } from '../../core/geom.js';
import { CUTK, distToPoly, floorAt, floorChecks, floorZoneAt, lvMark, wallInfo } from '../building/index.js';
import { defineTools, mkFix } from '../commands/index.js';
import { LP } from '../routing/index.js';
import { cR, esc } from '../uikit/index.js';
import {
  DRT,
  tdBuild,
  tdCut,
  tdFacts,
  tdIs,
  tdKey,
  tdLegDepth,
  tdLegsBuild,
  tdPanel,
  tdPlan,
  tdPort,
  tdSet,
  tdSpec
} from './drain-tece.js';
import { vdBuild, vdInfo, vdIs, vdKey, vdStack } from './drain-vario.js';
import { FIXK } from './fixtures.js';
import { insTh } from './pipe-network.js';
import { pipeZ, pkind } from './pipes.js';

/* ---------- drains (трапы): Viega Advantix Vario / Cleviva, MCH CH, квадратные точечные ---------- */
var DRN = {
  vario: {
    n: 'Viega Advantix Vario (щелевой, резка 300–1200)',
    sh: 'Advantix Vario',
    ln: true,
    Ls: [300, 1200],
    H: { std: 95, low: 70 },
    q: '0,4–0,8 л/с',
    dn: 50,
    vis: 30,
    body: 98,
    seal: 50
  },
  cleviva: {
    n: 'Viega Advantix Cleviva (щелевой, 800/1000/1200, резка от 300)',
    sh: 'Advantix Cleviva',
    ln: true,
    Ls: [300, 1200],
    H: { std: 95, low: 70 },
    q: '0,5–0,7 л/с (ремонтный 0,4–0,55)',
    dn: 50,
    vis: 36,
    body: 110,
    seal: 50
  },
  mch: {
    n: 'MCH CH (щелевой, решётка M или панель под плитку KN)',
    sh: 'MCH CH',
    ln: true,
    Ls: [450, 1050],
    step: 100,
    H: { std: 87 },
    q: '≈0,63 л/с (38 л/мин)',
    dn: 40,
    vis: 70,
    body: 124,
    extra: 65,
    seal: 'комбинированный'
  },
  sq: {
    n: 'Трап точечный квадратный (100/150/200)',
    sh: 'Трап',
    ln: false,
    H: { h: 72, v: 90 },
    q: '0,5–0,8 л/с',
    dn: 50
  }
};
Object.assign(DRN, DRT);
/** True for a point drain (a square grate): the generator one and TECEdrainpoint S. */
const drSq = c => c.model === 'sq' || c.model === 'tdpt';
function drainLegGap(e) {
  try {
    const F = floorAt(e.p);
    const H = tdIs(e.cfg) ? tdLegDepth(e.cfg, drainY(e)) : drainH(e);
    const z = F.ffl;
    const zb = z - H + (tdIs(e.cfg) ? 0 : e.cfg.model === 'sq' ? 30 : 25);
    return zb - F.slabTop;
  } catch (err) {
    return 0;
  }
}
/** The adjustable feet under a drain of the other makers (4 at the corners); the TECE sets stand on the supports of the manufacturer from the models (drain-tece.js: tdLegsBuild). */
function drainLegs(mb, e, x0, x1, y0, y1, zb) {
  const F = floorAt(e.p);
  const zs = F.slabTop - (e.z || 0);
  if (zb - zs < 3) return;
  mb.tag('Монтажные ножки (регулируемые)');
  mb.smooth(true);
  const pts = [
    [x0 + 15, y0 + 15],
    [x1 - 15, y0 + 15],
    [x0 + 15, y1 - 15],
    [x1 - 15, y1 - 15]
  ];
  for (const [x, y] of pts) {
    mb.cyl(x, y, zs, zs + 3, 22, '#7d848c', 16);
    mb.cyl(x, y, zs + 3, zb, 5, '#9aa1a9', 10);
  }
  mb.smooth(false);
}
export function drainH(e) {
  const c = e.cfg,
    M = DRN[c.model] || DRN.sq;
  if (tdIs(c)) return tdSet(c).H;
  if (c.model === 'sq') return c.out === 'v' ? M.H.v : M.H.h;
  return c.low && M.H.low ? M.H.low : M.H.std;
}
/** The figures of the manufacturer of a TECE drain (mounting height, travel of the supports, slope, flow) or null for the others. */
export function drainFacts(e) {
  return tdIs(e.cfg) ? tdFacts(e.cfg) : null;
}
export function drainName(e) {
  const c = e.cfg,
    M = DRN[c.model] || DRN.sq;
  if (tdIs(c)) return drSq(c) ? `${M.sh} ${tdSet(c).size}×${tdSet(c).size}` : `${M.sh} ${tdSet(c).L}`;
  return c.model === 'sq' ? `${M.sh} ${c.size}×${c.size}` : `${M.sh} L=${c.L}`;
}
export function drainY(e) {
  const c = e.cfg,
    M = DRN[c.model] || DRN.sq;
  if (drSq(c)) return 0;
  if (tdIs(c)) {
    if (c.place === 'wall') return M.tece === 'dp' ? 48 : (M.body || 100) / 2 + 2; // dp: 48 mm axis to wall (TG 2020 1-17)
    return (M.body || 100) / 2 + 15;
  }
  return c.place === 'wall' ? 20 : (M.body || 100) / 2 + 15;
}
/** The top of the slab under the drain (the feet stand on it) in the axes of the fixture. */
function drainPlate(e) {
  try {
    return floorAt(e.p).slabTop - (e.z || 0);
  } catch (err) {
    return 0;
  }
}
function drainZ(e) {
  try {
    const F = floorAt(e.p);
    return F.ffl - (e.z || 0);
  } catch (err) {
    return 0;
  }
}
FIXK.fdrain = {
  n: 'Трап (линейный / точечный)',
  cat: 2,
  cfg: () => ({
    model: 'vario',
    L: 800,
    size: 150,
    place: 'floor',
    out: 'h',
    grate: 'tile',
    low: false,
    sd: 0,
    seal: 'yes'
  }),
  onSet(e, p) {
    // a TECE model takes the nearest length of its row (the old values 300–1200 of the generator drains are not all on sale)
    if (/model$/.test(p) && tdIs(e.cfg)) e.cfg.L = tdSet(e.cfg).L || e.cfg.L;
  },
  ports: e => {
    const c = e.cfg,
      H = drainH(e),
      z = drainZ(e);
    const y = drainY(e);
    const M = DRN[c.model] || DRN.sq;
    if (tdIs(c)) {
      const P = tdPort(c, y);
      return P ? [{ s: 'k', d: P.d, x: P.x, y: P.y, z: z + P.dz, dir: P.dir, n: P.n }] : [];
    }
    return [
      {
        s: 'k',
        d: M.dn,
        x: 0,
        y: c.model === 'sq' ? 0 : y,
        z: z - H + (c.out === 'v' && c.model === 'sq' ? -20 : 40),
        n: `${drainName(e)} DN${M.dn}${c.out === 'v' && c.model === 'sq' ? ' вертикальный' : ''}`
      }
    ];
  },
  plan: e => {
    const c = e.cfg,
      M = DRN[c.model] || DRN.sq;
    if (tdIs(c)) return tdPlan(c, drainY(e));
    if (c.model === 'sq') {
      const a = c.size / 2,
        b = a + 25;
      return [
        {
          poly: [
            [-b, -b],
            [b, -b],
            [b, b],
            [-b, b]
          ],
          dash: true
        },
        {
          poly: [
            [-a, -a],
            [a, -a],
            [a, a],
            [-a, a]
          ]
        },
        {
          poly: [
            [-a * 0.6, -a * 0.2],
            [a * 0.6, -a * 0.2]
          ],
          open: true
        },
        {
          poly: [
            [-a * 0.6, a * 0.2],
            [a * 0.6, a * 0.2]
          ],
          open: true
        }
      ];
    }
    const L = c.L + (M.extra || 0),
      y = drainY(e),
      bw = M.body || 100,
      v = M.vis || 30;
    return [
      {
        poly: [
          [-L / 2, y - bw / 2],
          [L / 2, y - bw / 2],
          [L / 2, y + bw / 2],
          [-L / 2, y + bw / 2]
        ],
        dash: true
      },
      {
        poly: [
          [-c.L / 2, y - v / 2],
          [c.L / 2, y - v / 2],
          [c.L / 2, y + v / 2],
          [-c.L / 2, y + v / 2]
        ]
      },
      {
        poly: [
          [-c.L / 2 + 10, y],
          [c.L / 2 - 10, y]
        ],
        open: true
      }
    ];
  },
  k3: e =>
    tdIs(e.cfg)
      ? [drainZ(e), tdKey(e.cfg), drainPlate(e)]
      : vdIs(e.cfg)
        ? [drainZ(e), vdKey(), drainPlate(e)]
        : drainZ(e),
  build(mb, e) {
    let c = e.cfg,
      H = drainH(e);
    const z = drainZ(e),
      y = drainY(e);
    if (vdIs(c)) {
      // the Viega Advantix Vario from the models of the manufacturer (drain-vario.js): no stand-in graphics
      vdBuild(mb, c.L, y, z, drainPlate(e));
      return;
    }
    if (tdIs(c)) {
      const S = tdSet(c);
      if (tdBuild(mb, c, y, z)) {
        tdLegsBuild(mb, c, y, z, drainPlate(e));
        return;
      }
      // the models are not loaded yet: the plain graphics of the same size
      c = { ...c, model: drSq(c) ? 'sq' : 'vario', L: S.L, size: S.size, grate: 'tile', out: 'h' };
      H = S.stack;
    }
    const M = DRN[c.model] || DRN.sq;
    const ST = '#c7ccd2',
      PL = '#5d646c';
    if (c.model === 'sq') {
      const a = c.size / 2;
      mb.tag('Корпус трапа (ПП)');
      mb.box(-a - 25, -a - 25, z - H + 30, a + 25, a + 25, z - 12, PL);
      mb.tag('Фланец гидроизоляции');
      mb.box(-a - 60, -a - 60, z - 30, a + 60, a + 60, z - 28, '#7d8ea1');
      mb.tag(c.grate === 'tile' ? 'Решётка под плитку' : 'Решётка нерж.');
      mb.box(-a, -a, z - 10, a, a, z, c.grate === 'tile' ? '#e9e6df' : ST);
      if (c.grate !== 'tile') {
        mb.tag('Прорези решётки');
        for (let q = -a + 15; q < a - 10; q += 14) mb.box(-a + 12, q, z - 0.2, a - 12, q + 5, z + 0.4, '#2b2f35');
      } else {
        mb.tag('Рамка решётки');
        mb.box(-a, -a, z - 10, a, -a + 6, z + 0.3, ST);
        mb.box(-a, a - 6, z - 10, a, a, z + 0.3, ST);
        mb.box(-a, -a, z - 10, -a + 6, a, z + 0.3, ST);
        mb.box(a - 6, -a, z - 10, a, a, z + 0.3, ST);
      }
      if (!tdIs(e.cfg)) drainLegs(mb, e, -a - 25, a + 25, -a - 25, a + 25, z - H + 30); // TECE: no stand-in legs while the models load
      mb.tag('Сифон и выпуск');
      if (c.out === 'v') mb.cyl(0, 0, z - H - 60, z - H + 30, 25, PL, 20);
      else mb.tube([0, 0, z - H + 40], [0, a + 90, z - H + 40], 25, PL, 20);
      return;
    }
    const L = c.L + (M.extra || 0),
      bw = M.body || 100,
      v = M.vis || 30;
    mb.tag(`Корпус лотка ${M.sh}`);
    mb.box(-L / 2, y - bw / 2, z - H + 25, L / 2, y + bw / 2, z - 14, PL);
    mb.tag('Гидроизоляционная манжета');
    mb.box(-L / 2 - 60, y - bw / 2 - 60, z - 30, L / 2 + 60, y + bw / 2 + 60, z - 28, '#7d8ea1');
    mb.tag(c.grate === 'tile' ? 'Профиль под плитку (нерж.)' : 'Решётка нерж.');
    mb.box(-c.L / 2, y - v / 2, z - 10, c.L / 2, y + v / 2, z, c.grate === 'tile' ? '#e9e6df' : ST);
    mb.box(-c.L / 2, y - v / 2 - 2, z - 10, c.L / 2, y - v / 2 + 2, z + 0.3, ST);
    mb.box(-c.L / 2, y + v / 2 - 2, z - 10, c.L / 2, y + v / 2 + 2, z + 0.3, ST);
    mb.tag('Щель стока');
    mb.box(-c.L / 2 + 8, y - 3, z - 8, c.L / 2 - 8, y + 3, z + 0.4, '#2b2f35');
    if (!tdIs(e.cfg)) drainLegs(mb, e, -L / 2, L / 2, y - bw / 2, y + bw / 2, z - H + 25);
    mb.tag('Сифон и выпуск');
    mb.cyl(0, y, z - H - 10, z - H + 30, 40, PL, 20);
    mb.tube([0, y, z - H + 40], [0, y + bw / 2 + 90, z - H + 40], M.dn / 2, PL, 20);
  },
  panel: e => {
    const c = e.cfg,
      M = DRN[c.model] || DRN.sq;
    const H = drainH(e);
    if (tdIs(c)) {
      const S = tdSet(c);
      let F = null;
      try {
        F = floorAt(e.p);
      } catch (err) {
        F = null;
      }
      const avail = F ? F.ffl - F.slabTop : 0;
      const FA = tdFacts(c),
        top = FA.Hmax || 0;
      return [
        ['Модель', 'cfg.model', 's', Object.entries(DRN).map(([k, v]) => [k, v.n])],
        ...tdPanel(c),
        ...(M.ln
          ? [
              [
                'Положение',
                'cfg.place',
                's',
                [
                  ['floor', 'в полу (у стены/по центру)'],
                  ['wall', 'пристенный (край у стены)']
                ]
              ]
            ]
          : []),
        [
          'Состав',
          S.sif ? `${S.unit ? S.unit.art : '—'} · сифон ${S.sif.art} · опоры ${S.leg ? S.leg.art : '—'}` : '—',
          'r'
        ],
        ['Присоединение', `DN${S.dn} (сифон ${S.sif ? S.sif.art : '—'})`, 'r'],
        ['Монтажная высота', `не менее ${H} мм от плиты до решётки${top ? `, не более ${top} мм` : ''}`, 'r'],
        ['Опоры', FA.feet, 'r'],
        ['Гидрозатвор', `${FA.seal} мм`, 'r'],
        ...(F && avail > top && top
          ? [['Диапазон опор', `пол ${Math.round(avail)} мм выше диапазона опор (до ${top} мм)`, 'r']]
          : []),
        ['Пропускная способность', FA.q, 'r'],
        ['Отметка решётки', lvMark(drainZ(e)) + ' (всегда по верху покрытия)', 'r'],
        [
          'Корпус над плитой',
          drainLegGap(e) >= 0
            ? `${Math.round(drainLegGap(e))} мм — на монтажных опорах`
            : `не помещается: не хватает ${Math.round(-drainLegGap(e))} мм`,
          'r'
        ]
      ];
    }
    return [
      ['Модель', 'cfg.model', 's', Object.entries(DRN).map(([k, v]) => [k, v.n])],
      ...(M.ln
        ? [
            ['Длина, мм', 'cfg.L', 'n'],
            [
              'Положение',
              'cfg.place',
              's',
              [
                ['floor', 'в полу (у стены/по центру)'],
                ['wall', 'пристенный (щель у стены)']
              ]
            ],
            ...(M.H.low ? [['Низкий (ремонтный) корпус', 'cfg.low', 'b']] : [])
          ]
        : [
            [
              'Размер',
              'cfg.size',
              's',
              [
                [100, '100×100'],
                [150, '150×150'],
                [200, '200×200']
              ]
            ],
            [
              'Выпуск',
              'cfg.out',
              's',
              [
                ['h', 'горизонтальный (в стяжке)'],
                ['v', 'вертикальный (через плиту)']
              ]
            ]
          ]),
      [
        'Решётка',
        'cfg.grate',
        's',
        [
          ['tile', 'под плитку'],
          ['steel', 'нержавеющая']
        ]
      ],
      ['Монтажная высота', `${H} мм от плиты до решётки`, 'r'],
      ...(vdIs(c) && vdInfo()
        ? [
            [
              'Набор по модели Viega',
              `${vdStack()} мм от стопы опор до верха профиля (в программе заложено ${H} мм)`,
              'r'
            ]
          ]
        : []),
      ['Пропускная способность', M.q, 'r'],
      ['Гидрозатвор', typeof M.seal === 'number' ? M.seal + ' мм' : String(M.seal || '50 мм'), 'r'],
      ['Отметка решётки', lvMark(drainZ(e)) + ' (всегда по верху покрытия)', 'r'],
      [
        'Корпус над плитой',
        drainLegGap(e) >= 0
          ? `${Math.round(drainLegGap(e))} мм — на монтажных ножках`
          : `не помещается: не хватает ${Math.round(-drainLegGap(e))} мм`,
        'r'
      ]
    ];
  },
  info: e => {
    const z = floorZoneAt(e.p);
    if (!z)
      return [
        'Пол',
        `нет зоны пола`,
        `<dt></dt><dd class="warn" style="text-align:left">Трап вне зоны пола — уклон не построится. Создайте «Пол» в помещении.</dd>`
      ];
    const ch = floorChecks(z).filter(([l, m]) => /Трап/.test(m));
    return [
      'Пол',
      `${z.name || 'зона'} · уклон ${(z.slope || {}).i ?? 1.5}%`,
      ch.map(([l, m]) => `<dt></dt><dd class="${l}" style="text-align:left">${esc(m)}</dd>`).join('') ||
        cR('Высота под корпус', '✓')
    ];
  },
  spec: e => {
    const c = e.cfg,
      M = DRN[c.model] || DRN.sq;
    if (tdIs(c)) return tdSpec(c);
    const r = [
      [
        'dr' + c.model + (c.model === 'sq' ? c.size + c.out : c.L) + (c.low ? 'l' : ''),
        M.ln
          ? `Трап линейный ${M.sh}, L=${c.L} мм${c.low ? ' (низкий корпус)' : ''}`
          : `Трап точечный ${c.size}×${c.size}, выпуск ${c.out === 'v' ? 'вертикальный' : 'горизонтальный'} DN${M.dn}`
      ],
      [
        'drg' + c.model + c.grate + (c.L || c.size),
        c.grate === 'tile' ? `Вставка/решётка под плитку для ${drainName(e)}` : `Решётка нерж. для ${drainName(e)}`
      ],
      ['drh', 'Манжета гидроизоляции для трапа'],
      ...(drainLegGap(e) > 3 ? [['drleg', 'Монтажные ножки трапа регулируемые (комплект 4 шт)']] : [])
    ];
    return r;
  }
};
/* pipes and conduits in the screed */
export function pipeScreedZ(e, p) {
  const F = floorAt(p);
  return F.slabTop + e.d / 2 + insTh(e) + 1;
}
/**
 * A point of a pipe inside a wall (chase) or a plasterboard box / lining (r — outer radius of the pipe as a margin):
 * there the pipe is chased or boxed in and its level is set on site, the screed thickness does not matter.
 */
export function pipeInWallZone(p, r = 0) {
  for (const o of S.ents) {
    let poly = null;
    if (o.type === 'wall') {
      const I = wallInfo(o);
      poly = I && I.poly;
    } else if (o.type === 'gbody') poly = o.pts;
    if (!poly || poly.length < 3) continue;
    if (inPoly(p, poly) || (r > 0 && distToPoly(p, poly) <= r)) return o;
  }
  return null;
}
export function screedIssues(add_) {
  for (const e of S.ents) {
    if (e.type === 'floorz') {
      for (const [l, m] of floorChecks(e)) if (l !== 'info') add_(e, l, m, polyCentroid(e.pts));
    }
    if (e.type === 'pipe' && e.lay === 'screed') {
      const zs = pipeZ(e);
      const od = e.d + 2 * insTh(e);
      for (let i = 0; i < e.pts.length; i++) {
        const F = floorAt(e.pts[i]);
        const need = od + 15;
        if (F.scr < need && !pipeInWallZone(e.pts[i], od / 2 + 10)) {
          add_(
            e,
            'bad',
            `Труба Ø${e.d}${insTh(e) ? ' в изоляции ' + insTh(e) : ''} в стяжке ${Math.round(F.scr)} мм: нужно ≥ ${need} мм (на 10–15 мм больше диаметра, СП 29.13330). Поднимите пол или ведите трубу в штробе/по стене.`,
            e.pts[i]
          );
          break;
        }
        if (pkind(e) === 'sewer' && zs[i] - e.d / 2 < F.slabTop - 1) {
          add_(
            e,
            'bad',
            `Канализация с уклоном уходит в плиту на ${Math.round(F.slabTop - (zs[i] - e.d / 2))} мм — поднимите пол, начало трассы или уменьшите длину.`,
            e.pts[i]
          );
          break;
        }
      }
    }
  }
}
function mkDrain() {
  return mkFix('fdrain');
}

/* ---------- tools ---------- */
defineTools({
  drain: {
    command: { t: 'ТРАП', m: mkDrain, a: ['drain', 'трап', 'лоток'] },
    title: 'Трап (Viega, MCH, TECE, точечный) · ТРАП',
    icon: '<rect x="2.5" y="7.5" width="15" height="5" rx="1"/><path d="M5 10h10"/><path d="M10 12.5V17"/>',
    help: 'Трап: поставьте у стены или в полу; модель и длина — в свойствах. Наборы TECE (канал TECEdrainline, профиль TECEdrainprofile, решётка TECEdrainpoint S) включают основу, сифон и опоры: подключение канализации — у сифона. Уклон пола к нему строит зона «Пол».'
  }
});

/* the grate of a floor drain replaces the covering: its outline cuts the floor layers */
CUTK['fix:fdrain'] = (e, where) => {
  if (where !== 'floor' || !e.p) return null;
  const c = e.cfg || {},
    M = DRN[c.model] || DRN.sq;
  if (tdIs(c)) {
    const [hx, hy, yc] = tdCut(c, drainY(e));
    return [LP(e, -hx, yc - hy), LP(e, hx, yc - hy), LP(e, hx, yc + hy), LP(e, -hx, yc + hy)];
  }
  if (c.model === 'sq') {
    const h = (+c.size || 150) / 2;
    return [LP(e, -h, -h), LP(e, h, -h), LP(e, h, h), LP(e, -h, h)];
  }
  const y = drainY(e),
    b = (M.body || 100) / 2;
  return [LP(e, -c.L / 2, y - b), LP(e, c.L / 2, y - b), LP(e, c.L / 2, y + b), LP(e, -c.L / 2, y + b)];
};
