/**
 * blocks/plumbing/viega-traps
 *
 * Viega traps for washing machines and dishwashers.
 */
import { S } from '../../core/document.js';
import { dot, sub } from '../../core/geom.js';
import { sanPipe } from '../../core/loft.js';
import { LP, devF, devS } from '../routing/index.js';
import { CHR, FIXK } from './fixtures.js';
import { sanInfoHTML, wallFaceCol, wallFinishZoneAt } from './sanitary-lib.js';
import { wvFace } from './wall-valve.js';

/* ---- Viega traps for washing machines / dishwashers ---- */
const VTRAP = {
  636364: {
    n: 'Viega сифон встраиваемый для стиральной / посудомоечной машины',
    art: '636364',
    mount: 'in',
    dn: [50],
    note: 'Корпус в стене за облицовкой, гильза через облицовку (20–60 мм) с розеткой и накидной гайкой, угловой штуцер шланга (ёлочка вниз), выпуск вниз Ø40 55 мм + раструб Ø50 55 мм. Размеры по чертежу производителя: корпус 70×125×50 мм, от оси шланга до низа корпуса 105 мм; артикул по чертежу не подтверждён.',
    // the niche in the wall relative to the axis of the sleeve: half-width, the lower and the upper edge, the depth from the structural face (body 70 × 50 + 5 mm of play; down to the foot of the socket)
    niche: { hw: 40, z0: -220, z1: 25, d: 55 }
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

/** The dimensions of the built-in trap (mm) by the drawing of the maker: body 70 × 125 × 50 (the axis of the hose connection 20 mm under its top, 105 mm over its foot), the outlet Ø40 × 55 and the socket Ø50 × 55, the sleeve 20–60. */
const VT = {
  W: 70,
  H: 125,
  D: 50,
  UP: 105,
  P1: { d: 40, l: 55 },
  P2: { d: 50, l: 55 },
  SL: [20, 60],
  SD: 33.3, // the thread 1″ of the sleeve (the drawing: «1»)
  RO: 70, // the rosette Ø70 (the drawing: «70⌀»)
  ELB: 35, // the axis of the hose elbow from the nut (the drawing: «35»)
  OUT: -10, // x of the axis of the socket (the drawing: the outlet is shifted to one side of the body)
  OY: -25 // y of the axis of the outlet: the middle of the depth of the body
};
/** The extra sizes that the drawing does not give (taken by its scale): the rosette 9 mm deep, 20 mm of the thread behind it, the nut Ø44 × 15, the barb 4 × 10 mm. */
const VX = { RT: 9, TH: 20, NR: 22, NL: 15, BARB: 4, BP: 10, BR: [7.5, 10.5], BC: 7 };
/** The record of the trap of the fixture e (VTRAP entry by cfg.v), without the niche fitted to the wall (see vtOf). */
const vtRec = e => VTRAP[e.cfg.v] || VTRAP['636364'];
/**
 * The record of the trap e. For a built-in one the depth of the niche (niche.d) is the actual one: the body 50 + 5 mm of play and the closing layer in front of it (deeper by the sinking of the body, see vtGeo),
 * at most the wall less 15 mm (a thinner wall gets the remark of the check «fix-vtrap» — vtThin); niche.skip is the closing layer inside the wall (the wall keeps its own material there, flush with the face, with
 * the hole of the half-width `hole` for the sleeve; the part of the finish that is outside the wall is the mesh «Заделка ниши»).
 */
export const vtOf = e => {
  const r = vtRec(e);
  if (r.mount !== 'in') return r;
  const w = e.host != null ? S.ents.find(x => x.id === e.host) : null,
    d = r.niche.d - vtGeo(e).dy;
  return {
    ...r,
    niche: { ...r.niche, d: w && w.th ? Math.min(d, w.th - 15) : d, skip: Math.max(0, -vtGeo(e).dy) },
    hole: VT.SD / 2 + 1.35
  };
};

/**
 * The geometry of the built-in trap e in its local frame (y = 0 is the structural face of the wall, z of the model is the axis of the hose connection): the finish in front of the wall fin (mm, 0 without a host),
 * the length of the sleeve L (the finish clamped to 20–60 mm, 40 mm when the finish is not known), whether the niche is closed by the program (open: no drawn finish; then the body is shifted by dy so that the closing layer L ends flush with the finished face), whether the finish is within the range of the sleeve (ok; true without a host; with a niche closed by the program only a finish over 60 mm is a fault), the y of the rosette yR (its back plane
 * stands on the finished face), of the nut yN and of the axis of the hose elbow yE, the z of the tip of the barb (zTip) and of the foot of the socket (zEnd) relative to the axis.
 */
export function vtGeo(e) {
  const c = e.cfg,
    host = e.host != null,
    fin = host ? Math.max(0, wvFace(e, (e.z || 0) + (+c.z || 0))) : 0,
    open = host && vtNicheOpen(e),
    L = fin > 0 || open ? Math.min(VT.SL[1], Math.max(VT.SL[0], fin)) : 40,
    // the body sinks (dy < 0) or stands off (dy > 0) so that the closing layer of the length of the sleeve ends flush with the finished face (only where the niche is closed by the program, not by a drawn finish)
    dy = open ? fin - L : 0,
    yR = fin > 0 ? fin : open ? 0 : L,
    yN = yR + VX.RT + VX.TH,
    yE = yN + VT.ELB,
    zTip = -14 - VX.BARB * VX.BP;
  return {
    fin,
    L,
    host,
    open,
    dy,
    ok: !host || (open ? fin <= VT.SL[1] : fin >= VT.SL[0] && fin <= VT.SL[1]),
    yR,
    yN,
    yE,
    zTip,
    zEnd: -VT.UP - VT.P1.l - VT.P2.l
  };
}
/**
 * The thickness of the wall (mm) that the built-in trap e needs when the wall is too thin for it, else 0: the niche (the body 50 + 5 mm of play, deeper by the sinking of the body where the program closes the niche)
 * and 15 mm of the wall behind it. A thinner wall gets the niche cut to leave 15 mm (vtOf) and the remark of the check «fix-vtrap».
 */
export function vtThin(e) {
  const w = e.host != null ? S.ents.find(x => x.id === e.host) : null,
    need = vtRec(e).niche.d - vtGeo(e).dy + 15;
  return w && w.th && w.th < need ? need : 0;
}
/**
 * The end of the hose [x, y, z] (the local frame of the machine e) that stands on the barb of the elbow of a built-in trap Viega next to the port q ({ x, z } in the local frame of e): the nearest trap
 * (not for a dishwasher-only trap at a washer) within 300 mm of the port; null when none. The hose leaves the barb downwards and covers its lower part (appliances.js).
 */
export function vtHoseFor(e, q) {
  const s = devS(e),
    f = devF(e);
  let best = null,
    bd = 300;
  for (const t of S.ents) {
    if (t.type !== 'fix' || t.kind !== 'vtrap' || t === e || !t.cfg) continue;
    if (vtOf(t).mount !== 'in' || (e.kind === 'washer' && t.cfg.app === 'dish')) continue;
    const g = vtGeo(t),
      W = LP(t, 0, g.yE),
      d = sub(W, e.p);
    const P = [dot(d, s), dot(d, f), (t.z || 0) + (+t.cfg.z || 0) + g.zTip + 24 - (e.z || 0)];
    const dd = Math.hypot(P[0] - q.x, P[2] - q.z);
    if (dd < bd && Math.abs(P[1]) < 300) {
      bd = dd;
      best = P;
    }
  }
  return best;
}
/** A ring (a torus with the axis y) of the radius R and the thickness r in the plane y at the height z: the thread of the sleeve, the rim of the rosette. */
function vtRing(mb, y, z, R, r, col) {
  const pts = [];
  for (let i = 0; i <= 26; i++) {
    const a = (i / 24) * Math.PI * 2;
    pts.push([R * Math.cos(a), y, z + R * Math.sin(a)]);
  }
  mb.sweep(pts, r, col, 6, undefined, false);
}
/**
 * The body of the trap: a convex profile in the plane x–z (the corners 10 mm, the lower one on the side of the elbow 25 mm, the other lower one square), extruded along y from y0 to y1 (a closed solid, flat shaded).
 */
function vtBody(mb, x0, x1, z0, z1, y0, y1, col) {
  const pr = [],
    arc = (cx, cz, r, a0, a1) => {
      for (let i = 0; i <= 6; i++) {
        const a = a0 + ((a1 - a0) * i) / 6;
        pr.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]);
      }
    },
    r = 10,
    R = 25,
    h = Math.PI / 2;
  pr.push([x0, z0]);
  arc(x0 + r, z1 - r, r, 2 * h, h);
  arc(x1 - r, z1 - r, r, h, 0);
  arc(x1 - R, z0 + R, R, 0, -h);
  const n = pr.length;
  for (let i = 1; i < n - 1; i++) {
    mb.tri3(col, [pr[0][0], y1, pr[0][1]], [pr[i][0], y1, pr[i][1]], [pr[i + 1][0], y1, pr[i + 1][1]]);
    mb.tri3(col, [pr[0][0], y0, pr[0][1]], [pr[i + 1][0], y0, pr[i + 1][1]], [pr[i][0], y0, pr[i][1]]);
  }
  for (let i = 0; i < n; i++) {
    const a = pr[i],
      b = pr[(i + 1) % n];
    mb.tri3(col, [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]]);
    mb.tri3(col, [a[0], y0, a[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]);
  }
}
/**
 * Does the niche of the trap e stand open in the face of the wall (no drawn finish layer covers it): a host wall with no finish zone over the whole mouth of the niche. A free trap and a wall with a drawn
 * finish zone need no closing piece.
 */
function vtNicheOpen(e) {
  if (e.host == null) return false;
  const c = e.cfg,
    N = vtRec(e).niche,
    z0 = (e.z || 0) + (+c.z || 0);
  for (const dx of [-N.hw, 0, N.hw])
    for (const dz of [N.z0, 0, N.z1]) if (!wallFinishZoneAt(e, z0 + dz, dx)) return true;
  return false;
}
/**
 * The closing piece of the niche («Заделка ниши»): the part of the closing layer that is in front of the structural face (the finish by thickness: from the face to the finished face G.yR, flush with it; the part in the wall is the wall's own layer, see vtOf), as wide and high as the niche, of the colour of the face, with a round hole for the sleeve (the
 * thread Ø1″ + 2.7 mm of play, a stepped circle round the sleeve: the steps are 1.5 mm, so the hole is up to 2 mm wider than the circle). The body stays behind it; only the sleeve, the rosette and the elbow come out. Not built where a drawn finish zone covers the niche.
 */
function vtPlug(mb, e, G) {
  const N = vtOf(e).niche,
    z = e.cfg.z,
    col = wallFaceCol(e) || '#ebe8e1',
    R = VT.SD / 2 + 1.35,
    n = 24,
    y1 = G.yR,
    y0 = 0;
  mb.smooth(false);
  mb.tag('Заделка ниши');
  // the niche runs from zLo (below the axis) to zHi (above it): the boxes are given low → high, or their faces look inside and render dark
  const zLo = z + Math.min(N.z0, N.z1),
    zHi = z + Math.max(N.z0, N.z1);
  mb.box(-N.hw, y0, zLo, N.hw, y1, z - R, col);
  mb.box(-N.hw, y0, z + R, N.hw, y1, zHi, col);
  for (let i = 0; i < n; i++) {
    const a = z - R + ((2 * R) / n) * i,
      b = a + (2 * R) / n,
      m = a < z && b > z ? R : Math.sqrt(Math.max(0, R * R - Math.min(Math.abs(a - z), Math.abs(b - z)) ** 2));
    mb.box(-N.hw, y0, a, -m, y1, b, col);
    mb.box(m, y0, a, N.hw, y1, b, col);
  }
  mb.smooth(true);
}
/** Draws the built-in trap Viega by the drawing of the maker (see VT): the body behind the wall, the sleeve through the finish, the rosette on the finished face, the nut and the elbow with the barb, the outlet down. */
function vtBuildIn(mb, e) {
  const c = e.cfg,
    z = c.z,
    G = vtGeo(e),
    PP = '#f1f3f5',
    GR = '#9aa1a9',
    zt = z + VT.H - VT.UP,
    zb = z - VT.UP;
  mb.smooth(false);
  mb.tag('Корпус сифона Viega');
  const dy = G.dy;
  vtBody(mb, -VT.W / 2, VT.W / 2, zb, zt, -VT.D + dy, dy, PP);
  mb.smooth(true);
  if (G.open && G.yR > 0.5) vtPlug(mb, e, G);
  mb.tag('Выпуск Ø40');
  mb.cyl(VT.OUT - 5, VT.OY + dy, zb - VT.P1.l, zb + 2, VT.P1.d / 2, PP, 28);
  mb.tag('Раструб Ø50');
  const zs = zb - VT.P1.l;
  mb.cyl(VT.OUT, VT.OY + dy, zs - VT.P2.l, zs, VT.P2.d / 2, PP, 32);
  mb.tag('Кромка раструба');
  mb.cyl(VT.OUT, VT.OY + dy, zs - 4, zs, VT.P2.d / 2 + 2, PP, 32);
  mb.tag('Шурупы крепления');
  for (const sx of [-25.5, 25.5]) {
    mb.tube([sx, -70 + dy, z], [sx, dy, z], 2, GR, 8);
    mb.tube([sx, dy, z], [sx, dy + 2.5, z], 4.5, GR, 10);
  }
  mb.tag('Гильза Ø1″');
  mb.tube([0, -4 + dy, z], [0, G.yN + VX.NL + 2, z], VT.SD / 2 - 1, PP, 20);
  mb.lod('n');
  mb.tag('Резьба гильзы');
  for (let y = 4 + dy; y < G.yN; y += 3.5) vtRing(mb, y, z, VT.SD / 2 - 0.6, 0.9, PP);
  mb.lod('');
  mb.tag('Розетка (нерж.)');
  mb.tube([0, G.yR, z], [0, G.yR + 2, z], VT.RO / 2, CHR, 40);
  mb.tube([0, G.yR + 2, z], [0, G.yR + 6, z], VT.RO / 2 - 12, CHR, 36);
  mb.tube([0, G.yR + 6, z], [0, G.yR + VX.RT, z], VT.RO / 2 - 18, CHR, 32);
  mb.lod('n');
  vtRing(mb, G.yR + 2, z, VT.RO / 2 - 0.5, 1, CHR);
  mb.lod('');
  mb.tag('Накидная гайка');
  mb.tube([0, G.yN, z], [0, G.yN + VX.NL, z], VX.NR, PP, 6);
  mb.lod('n');
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    mb.tube(
      [(VX.NR + 0.5) * Math.cos(a), G.yN + 1, z + (VX.NR + 0.5) * Math.sin(a)],
      [(VX.NR + 0.5) * Math.cos(a), G.yN + VX.NL - 1, z + (VX.NR + 0.5) * Math.sin(a)],
      1.1,
      PP,
      6
    );
  }
  mb.lod('');
  mb.tag('Угловой штуцер шланга');
  sanPipe(
    mb,
    [
      [0, G.yN + VX.NL - 2, z],
      [0, G.yE, z],
      [0, G.yE, z - 16]
    ],
    10.5,
    PP,
    9,
    18
  );
  mb.tag('Ёлочка штуцера');
  mb.cyl(0, G.yE, z + G.zTip, z - 14, VX.BC, PP, 18);
  mb.lod('n');
  for (let i = 0; i < VX.BARB; i++) {
    const t = z + G.zTip + i * VX.BP;
    mb.cyl(0, G.yE, t, t + VX.BP, VX.BR[0], PP, 18, undefined, VX.BR[1]);
  }
  mb.lod('');
  mb.smooth(false);
}
function vtPorts(e) {
  const c = e.cfg,
    V = vtOf(e),
    d = V.dn.includes(+c.dn) ? +c.dn : V.dn[V.dn.length - 1];
  if (V.mount === 'surf') return [{ s: 'k', d, x: 0, y: 55, z: c.z - 260, n: `слив DN${d} вниз` }];
  if (V.mount === 'in')
    return [{ s: 'k', d, x: VT.OUT, y: VT.OY + vtGeo(e).dy, z: c.z + vtGeo(e).zEnd, n: `слив DN${d} вниз (раструб)` }];
  return [{ s: 'k', d, x: 0, y: 0, z: c.z - 150, n: `слив DN${d} в стену` }];
}
function vtBuild(mb, e) {
  const c = e.cfg,
    V = vtOf(e),
    z = c.z,
    PP = '#e9ecef',
    GR = '#9aa1a9';
  mb.smooth(true);
  if (V.mount === 'in') {
    vtBuildIn(mb, e);
    return;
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
    if (V.mount === 'in') {
      const G = vtGeo(e);
      return [
        {
          poly: [
            [-VT.W / 2, G.yR],
            [VT.W / 2, G.yR],
            [VT.W / 2, G.yR + VX.RT],
            [-VT.W / 2, G.yR + VX.RT]
          ]
        },
        { circ: [0, G.yE, 12] }
      ];
    }
    return V.mount === 'surf'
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
  k3: e => (vtOf(e).mount === 'in' ? JSON.stringify(vtGeo(e)) : 0),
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
