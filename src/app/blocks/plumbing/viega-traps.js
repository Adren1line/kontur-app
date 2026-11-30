import { FIXK } from './fixtures.js';
import { sanInfoHTML } from './sanitary-lib.js';
import { sanPipe } from '../../core/loft.js';

/**
 * blocks/plumbing/viega-traps
 *
 * Viega traps for washing machines and dishwashers.
 */




/* ---- Viega traps for washing machines / dishwashers ---- */
const VTRAP = {
  636364: {
    n: 'Viega сифон встраиваемый для стиральной / посудомоечной машины',
    art: '636364',
    mount: 'in',
    dn: [50],
    note: 'Встраиваемая коробка с крышкой, шланг машины подключается к штуцеру, отвод DN50 в стене. Размеры коробки в модели ориентировочные — уточнить по паспорту Viega.',
    box: [170, 230, 85]
  },
  5636.1: {
    n: 'Viega сифон Модель 5636.1 (накладной, выход вниз)',
    art: '5636.1',
    mount: 'surf',
    dn: [40, 50],
    note: 'Накладной сифон для стиральной/посудомоечной машины, вертикальный выход DN40/50, штуцер шланга под 45°. Размеры корпуса в модели ориентировочные.'
  },
  102593: {
    n: 'Viega трубчатый сифон DN50 с настенным кронштейном',
    art: '102593',
    mount: 'tube',
    dn: [50],
    note: 'Накладной трубчатый сифон с горизонтальным выходом в стену и креплением к стене. Размеры в модели ориентировочные.'
  }
};
export const vtOf = e => VTRAP[e.cfg.v] || VTRAP['636364'];
function vtPorts(e) {
  const c = e.cfg,
    V = vtOf(e),
    d = V.dn.includes(+c.dn) ? +c.dn : V.dn[V.dn.length - 1];
  if (V.mount === 'surf') return [{ s: 'k', d, x: 0, y: 55, z: c.z - 260, n: `слив DN${d} вниз` }];
  return [{ s: 'k', d, x: 0, y: 0, z: V.mount === 'in' ? c.z - 60 : c.z - 150, n: `слив DN${d} в стену` }];
}
function vtBuild(mb, e) {
  const c = e.cfg,
    V = vtOf(e),
    z = c.z,
    PP = '#e9ecef',
    GR = '#9aa1a9';
  mb.smooth(true);
  if (V.mount === 'in') {
    const [b, h] = V.box;
    mb.tag('Крышка встраиваемого сифона Viega');
    mb.box(-b / 2, 0, z - h / 2, b / 2, 6, z + h / 2, '#f4f5f6');
    mb.tag('Штуцер для шланга');
    sanPipe(
      mb,
      [
        [0, 6, z + 20],
        [0, 40, z + 20],
        [0, 75, z + 55]
      ],
      11,
      PP,
      15,
      12
    );
    mb.tag('Шланг машины');
    sanPipe(
      mb,
      [
        [0, 75, z + 55],
        [0, 110, z + 90],
        [0, 140, z + 90]
      ],
      10,
      '#7d858f',
      30,
      10
    );
  } else if (V.mount === 'surf') {
    mb.tag('Корпус сифона Viega 5636.1');
    mb.cyl(0, 55, z - 200, z, 32, PP, 24);
    mb.cyl(0, 55, z, z + 12, 36, GR, 24);
    mb.tag('Штуцер шланга 45°');
    mb.tube([0, 55, z - 40], [0, 110, z + 15], 11, PP, 12);
    mb.tag('Выход вниз');
    mb.cyl(0, 55, z - 260, z - 200, c.dn == 40 ? 20 : 25, PP, 18);
    mb.tag('Хомут крепления');
    mb.box(-36, 0, z - 120, 36, 22, z - 100, GR);
  } else {
    mb.tag('Трубчатый сифон Viega 102593');
    const r = 25;
    sanPipe(
      mb,
      [
        [0, 80, z + 60],
        [0, 80, z - 230],
        [0, 160, z - 230],
        [0, 160, z - 150],
        [0, 0, z - 150]
      ],
      r,
      PP,
      50,
      16
    );
    mb.tag('Штуцер шланга');
    mb.tube([0, 80, z + 60], [0, 80, z + 110], 12, PP, 12);
    mb.tag('Настенный кронштейн');
    mb.box(-30, 0, z - 20, 30, 8, z + 40, GR);
    mb.box(-8, 0, z, 8, 80, z + 20, GR);
  }
  mb.smooth(false);
}
FIXK.vtrap = {
  n: 'Гидрозатвор Viega для техники',
  cat: 2,
  cfg: () => ({ v: '636364', z: 600, dn: 50, app: 'washer' }),
  ports: vtPorts,
  plan: e => {
    const V = vtOf(e);
    return V.mount === 'in'
      ? [
          {
            poly: [
              [-85, 0],
              [85, 0],
              [85, 8],
              [-85, 8]
            ]
          },
          { circ: [0, 40, 14] }
        ]
      : V.mount === 'surf'
        ? [{ circ: [0, 55, 34] }]
        : [
            {
              poly: [
                [-30, 0],
                [30, 0],
                [30, 190],
                [-30, 190]
              ]
            }
          ];
  },
  build: vtBuild,
  panel: e => {
    const V = vtOf(e);
    return [
      [
        'Модель',
        'cfg.v',
        's',
        Object.entries(VTRAP).map(([k, v]) => [
          k,
          `${v.art} · ${v.mount === 'in' ? 'встраиваемый' : v.mount === 'surf' ? 'накладной, выход вниз' : 'трубчатый, выход в стену'}`
        ])
      ],
      [
        'Для',
        'cfg.app',
        's',
        [
          ['washer', 'стиральной машины'],
          ['dish', 'посудомоечной машины'],
          ['both', 'двух приборов (по месту)']
        ]
      ],
      ...(V.dn.length > 1 ? [['Выход DN', 'cfg.dn', 's', V.dn.map(d => [d, 'DN' + d])]] : []),
      ['Высота штуцера от пола', 'cfg.z', 'n']
    ];
  },
  info: e => {
    const V = vtOf(e);
    return [
      'Гидрозатвор',
      V.art,
      sanInfoHTML(
        [
          ['Изделие', V.n],
          ['Артикул', 'Viega ' + V.art],
          [
            'Слив',
            vtPorts(e)
              .map(p => p.n)
              .join(', ')
          ]
        ],
        [],
        V.note
      )
    ];
  },
  spec: e => {
    const V = vtOf(e);
    return [['vt' + V.art, `${V.n}, арт. ${V.art}`, 1, 'шт']];
  }
};

