/**
 * blocks/plumbing/drain-tece
 *
 * TECE shower drains in the floor drain fixture (FIXK.fdrain): the sets TECEdrainline (channel 700–1500 + the tile base plate II + a siphon + supports),
 * TECEdrainprofile (profile 800–1200, satin / gloss + a siphon + supports + the hair grate) and TECEdrainpoint S (the grate 100 / 150 or the tile base + a siphon +
 * supports). The set is chosen from the records of the model library (types drch, drbase, drprof, drhair, drsif, drleg, drpt, drptb; the numbers are in their meta,
 * so nothing depends on a model being loaded), the models are put into the 3D, the plan outline, the sewer port of the siphon, the mounting height and the bill of
 * materials come from the same set. The fixture itself (ports, panel, build) is in drains.js.
 */
import { libModel, libModelPut, libModelReady, libModelsOf } from '../catalog/index.js';

/** The TECE models of the drain fixture: the lengths, the sewer DN and the texts of the panel. */
export const DRT = {
  tdl: {
    n: 'TECEdrainline (канал 700–1500, основа plate II)',
    sh: 'TECEdrainline',
    ln: true,
    tece: 'dl',
    Ls: [700, 800, 900, 1200, 1500],
    dn: 50,
    vis: 65,
    body: 150
  },
  tdp: {
    n: 'TECEdrainprofile (профиль 800–1200, сифон боковой)',
    sh: 'TECEdrainprofile',
    ln: true,
    tece: 'dp',
    Ls: [800, 900, 1000, 1200],
    dn: 50,
    vis: 55.4,
    body: 91
  },
  tdpt: {
    n: 'TECEdrainpoint S (точечный 100 / 150)',
    sh: 'TECEdrainpoint S',
    ln: false,
    tece: 'pt',
    dn: 50
  }
};

/**
 * The figures of the manufacturer, one table (sources: the technical guides of TECE; page numbers in brackets).
 * dl: TG 2020 EN TECEdrainline https://www.tece.com/sites/default/files/media-documents/main/2023-08/TG_2020%20EN%20TECEdrainline.pdf (2-24, 2-25, 2-28, 2-29),
 *     TG 2018 GB (8-25, 8-63), sheet 650000 (cdn.shopify.com .../TECEdrainline_650000.pdf);
 * dp: TG 2020 EN TECEdrainprofile https://www.tece.com/sites/default/files/media-documents/main/2023-08/TG_2020%20EN%20TECEdrainprofile.pdf (1-14, 1-15, 1-17, 1-20), sheets 673001 / 673002 / 674000;
 * pt: TG 2020 EN TECEdrainpoint S https://www.tece.com/sites/default/files/media-documents/main/2024-08/TG_2020%20EN%20TECEdrainpoint%20S.pdf (3-9, 3-15, 3-18, 3-21, 3-22).
 * By the article of the siphon: minH — the least height from the bottom of the siphon to the top of the channel / screed (null — not given by the manufacturer),
 * feet — the article of the supports, fMin / fMax — their travel (from the foot to the finished floor; for the point drain to the top of the universal flange),
 * nFeet — feet in the kit, q — the flow l/s at 10 / 20 mm of water over the grate, seal — the water seal, mm.
 */
const TD_DOC = {
  650000: { line: 'dl', minH: 95, feet: '660003', fMin: 92, fMax: 139, nFeet: 4, q: [0.7, 0.8], seal: 25, dn: 50 },
  650001: { line: 'dl', minH: 120, feet: '660003', fMin: 92, fMax: 139, nFeet: 4, q: [0.8, 0.9], seal: 50, dn: 50 },
  673001: { line: 'dp', minH: 65, feet: '674000', fMin: 65, fMax: 164, nFeet: 3, q: [0.46, 0.53], seal: 30, dn: 40 },
  673002: { line: 'dp', minH: 95, feet: '674000', fMin: 95, fMax: 194, nFeet: 3, q: [0.6, 0.8], seal: 50, dn: 50 },
  3601400: {
    line: 'pt',
    minH: null,
    feet: '3690007',
    fMin: 64,
    fMax: 165,
    nFeet: 4,
    q: [0.52, 1.12],
    seal: 30,
    dn: 50,
    flange: true
  },
  3601500: {
    line: 'pt',
    minH: null,
    feet: '3690007',
    fMin: 64,
    fMax: 165,
    nFeet: 4,
    q: [0.52, 1.35],
    seal: 50,
    dn: 50,
    flange: true
  }
};
/** The siphon of the line: [standard, low] articles. */
const TD_SIF = { dl: ['650001', '650000'], dp: ['673002', '673001'], pt: ['3601500', '3601400'] };
/** The slope of the floor to the drain, %: the least (TG 2020: dl 2-9, dp 1-8, pt 3-9) and the most (dp 1-9 "1–2 %", pt RU p.11 barrier-free 2 %). */
const TD_SLOPE = { dl: [1, null], dp: [1, 2], pt: [1, 2] };
/** The centre-to-wall distance of the profile set against the wall for the wall structure up to 18 mm, mm (TG 2020 EN TECEdrainprofile 1-17). */
const DP_WALL = 48;
/** The Seal System articles that are not models: the sealing tape of the channel (TG 2020 TECEdrainline 2-29) and the sleeve of the point drain (TECEdrainpoint S 3-21). */
const TD_SEAL = {
  dl: ['660019', 'Лента гидроизоляции Seal System TECEdrainline, 100 мм, рулон 3,9 м'],
  pt: ['3690004', 'Манжета гидроизоляции Seal System TECEdrainpoint S 480×480 мм']
};
/** The turns of the siphon outlet in the panel (quarter turns anticlockwise in the plan). */
const TD_SIDES = [
  [0, 'как в модели'],
  [0.5, 'повернуть на 45°'],
  [1, 'повернуть на 90°'],
  [1.5, 'повернуть на 135°'],
  [2, 'повернуть на 180°'],
  [2.5, 'повернуть на 225°'],
  [3, 'повернуть на 270°'],
  [3.5, 'повернуть на 315°']
];
/** The TECE model records of one library type (a list; empty while the library is not loaded). */
const tdRecs = type => libModelsOf('plumbing', type, 'TECE');
/** The record of a type by a predicate (or null). */
const rec = (type, f) => tdRecs(type).find(f) || null;
/** The value of a list that is the nearest to v. */
const nearest = (list, v) => list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a), list[0]);
const tdMemo = new Map();

/** True for a TECE model of the drain fixture (cfg.model). */
export const tdIs = c => !!DRT[c && c.model];
/**
 * The set of a TECE drain by its cfg: { M, line, L, size, unit, base, tile, sif, leg, hair, stack (the height of the stack: the top of the grate over the
 * bottom of the siphon), H (the mounting height: the larger of the stack and the minimum of the manufacturer), Hmax (the travel of the supports), doc (TD_DOC), kits (kits of 4 supports), dn, rows (spec) }.
 */
export function tdSet(c) {
  const M = DRT[c.model];
  const key = [c.model, c.L, c.size, c.grate, c.low, c.fin, c.hair, c.base, c.seal].join('|');
  if (tdMemo.has(key)) return tdMemo.get(key);
  const line = M.tece,
    low = !!c.low;
  const L = M.Ls ? nearest(M.Ls, +c.L || M.Ls[2]) : 0;
  const size = c.size === 150 || c.size === '150' ? 150 : 100;
  const tileC = c.grate === 'tile';
  const S = { M, line, L, size, unit: null, base: null, tile: null, hair: null };
  if (line === 'dl') {
    S.unit = rec('drch', r => r.meta.L === L);
    S.base = c.base === false ? null : rec('drbase', r => r.meta.L === L);
  } else if (line === 'dp') {
    S.unit = rec('drprof', r => r.meta.L === L && r.meta.fin === (c.fin === 'gloss' ? 'gloss' : 'satin'));
    S.hair = c.hair ? rec('drhair', () => true) : null;
  } else {
    S.unit = rec('drpt', r => r.meta.size === size && r.meta.cover === (size === 150 && tileC ? 'tile' : 'grate'));
    S.tile = size === 100 && tileC ? rec('drptb', () => true) : null;
  }
  S.sif = rec('drsif', r => r.meta.line === line && r.meta.low === low);
  const art = TD_SIF[line][low ? 1 : 0],
    D = TD_DOC[art];
  S.doc = D;
  S.art = art;
  S.leg = rec('drleg', r => r.art === D.feet);
  S.stack = S.unit && S.sif ? Math.round((S.sif.meta.seat - S.unit.meta.seat) * 10) / 10 : 0;
  // the mounting height: the larger of the stack of the models and the minimum of the manufacturer (the feet of the point drain are measured to the flange: not compared)
  S.H = Math.round(Math.max(S.stack, D.minH || 0));
  S.Hmax = D.flange ? null : D.fMax;
  S.kits = 1;
  S.seal = c.seal !== 'no' && TD_SEAL[line] ? TD_SEAL[line] : null;
  S.dn = D.dn;
  tdMemo.set(key, S);
  return S;
}
/** The turn of the siphon in radians. */
const rotOf = c => sdOf(c) * (Math.PI / 2);
/** The turn of the siphon in quarter turns: the channel — every 45° (the drain turns freely on the body), the profile — 0° / 180° (the outlet is at an end), the point drain — 90°. */
function sdOf(c) {
  const v = (((+c.sd || 0) % 4) + 4) % 4,
    ln = (DRT[c.model] || {}).tece;
  if (ln === 'dp') return v >= 1 && v < 3 ? 2 : 0;
  if (ln === 'pt') return Math.round(v) % 4;
  return (Math.round(v * 2) / 2) % 4;
}
/** A local point (x, y) turned by a. */
const turn = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

/** The sewer port of the siphon in the axes of the fixture: { x, y, z (from the top of the grate: dz), d, dir (unit, the plan), n }, y is the place of the unit. */
export function tdPort(c, yc) {
  const S = tdSet(c),
    P = S.sif && S.sif.ports.find(q => q.id === 'out');
  if (!P) return null;
  const a = rotOf(c);
  const [x, y] = turn(P.p[0], P.p[1], a),
    [dx, dy] = turn(P.dir[0], P.dir[1], a);
  return {
    x,
    y: yc + y,
    dz: P.p[2] - S.stack,
    d: P.d,
    dir: [Math.round(dx * 1e6) / 1e6, Math.round(dy * 1e6) / 1e6, 0],
    n: `${S.M.sh}: выпуск сифона ${S.sif.art}, DN${P.d}`
  };
}
/** The contours of the plan: [{ poly, dash?, open? }] in the axes of the fixture (yc — the middle of the unit across). */
export function tdPlan(c, yc) {
  const S = tdSet(c),
    M = S.M;
  const rect = (x0, y0, x1, y1) => [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1]
  ];
  const out = [];
  if (M.ln) {
    const L = S.L,
      bw = M.body,
      v = M.vis;
    // the outline of the body (dashed), the visible slot (the tile base or the profile), the middle line
    out.push({ poly: rect(-L / 2 - 6, yc - bw / 2, L / 2 + 6, yc + bw / 2), dash: true });
    const lv = S.line === 'dl' ? (S.base ? L - 56 : L - 20) : L;
    out.push({ poly: rect(-lv / 2, yc - v / 2, lv / 2, yc + v / 2) });
    out.push({
      poly: [
        [-lv / 2 + 10, yc],
        [lv / 2 - 10, yc]
      ],
      open: true
    });
  } else {
    const a = (S.unit ? S.unit.meta.w : 110) / 2;
    out.push({ poly: rect(-a - 25, -a - 25, a + 25, a + 25), dash: true });
    out.push({ poly: rect(-S.size / 2, -S.size / 2, S.size / 2, S.size / 2) });
    for (const k of [-0.2, 0.2])
      out.push({
        poly: [
          [-S.size * 0.3, S.size * k],
          [S.size * 0.3, S.size * k]
        ],
        open: true
      });
  }
  // the siphon: its outline under the unit and the way of the outlet
  const P = tdPort(c, yc);
  if (P) {
    const sx = S.sif.bbox[3] - S.sif.bbox[0],
      sy = S.sif.bbox[4] - S.sif.bbox[1];
    const a = rotOf(c),
      cx = (S.sif.bbox[0] + S.sif.bbox[3]) / 2,
      cy = (S.sif.bbox[1] + S.sif.bbox[4]) / 2;
    const [ox, oy] = turn(cx, cy, a);
    const q = [
      Math.abs(sx * Math.cos(a)) + Math.abs(sy * Math.sin(a)),
      Math.abs(sx * Math.sin(a)) + Math.abs(sy * Math.cos(a))
    ];
    out.push({ poly: rect(ox - q[0] / 2, yc + oy - q[1] / 2, ox + q[0] / 2, yc + oy + q[1] / 2), dash: true });
    out.push({
      poly: [
        [0, yc],
        [P.x, P.y]
      ],
      open: true
    });
  }
  return out;
}
/** Puts the models of the set into the mesh builder: the siphon turned by its quarter turns; false while a model needed is not loaded (the caller draws the stub). */
export function tdBuild(mb, c, yc, zTop) {
  const S = tdSet(c);
  const items = [
    [S.unit, 0, 0, 0],
    [S.base, 0, 0, 0],
    [S.tile, 0, 0, 0],
    [S.hair, 0, 0, S.hair ? S.hair.meta.at : 0],
    [S.sif, rotOf(c), 0, -S.stack]
  ].filter(x => x[0]);
  const ms = items.map(x => libModel(x[0].id));
  if (ms.some(m => !m)) return false;
  items.forEach(([r, a, , dz], i) => {
    const ca = Math.cos(a),
      sa = Math.sin(a);
    mb.tag(r.name);
    libModelPut(mb, ms[i], ['body'], (x, y, z) => [x * ca - y * sa, yc + x * sa + y * ca, zTop + dz + z], false);
  });
  return true;
}
/** Part of the 3D key of the fixture: which models of the set are loaded (the fixture is rebuilt when one arrives). */
export function tdKey(c) {
  const S = tdSet(c);
  return (
    [S.unit, S.base, S.tile, S.hair, S.sif, S.leg].map(r => (r && libModelReady(r.id) ? 1 : 0)).join('') +
    '|' +
    (c.sd || 0)
  );
}
/**
 * The seats of the supports on the body, from the ports leg1…legN of the model of the body (the channel, the profile) or of the siphon (the point drain: it carries the flange):
 * [{ x, y, a (where the sole of the leg faces, rad), dz (the height of the contact under the top of the grate, ≤ 0) }] in the axes of the fixture; yc — the middle of the unit across.
 * The ports are in the database record, so the seats are known before the geometry is loaded.
 */
function tdLegSeats(c, yc) {
  const S = tdSet(c);
  const pt = S.line === 'pt',
    src = pt ? S.sif : S.unit;
  if (!src) return [];
  const a = pt ? rotOf(c) : 0,
    dz0 = pt ? -S.stack : 0;
  return src.ports
    .filter(q => /^leg\d+$/.test(q.id))
    .map(q => {
      const [x, y] = turn(q.p[0], q.p[1], a),
        [dx, dy] = turn(q.dir[0], q.dir[1], a);
      return { x, y: yc + y, a: Math.atan2(dy, dx), dz: dz0 + q.p[2] };
    });
}
/** How deep under the top of the grate the supports touch the body, mm (the deepest seat; the stack of the set if the model has no seats). */
export function tdLegDepth(c, yc) {
  const L = tdLegSeats(c, yc);
  return L.length ? Math.round(-Math.min(...L.map(q => q.dz)) * 10) / 10 : tdSet(c).stack;
}
/**
 * Puts the supports of the manufacturer (the model drleg of the set) into the seats of the body: the sole with the red nut stands on the slab (zPlate), the clip grips the body
 * at its seat, the threaded rod between them is stretched to the height (one model for every height: the sole and the nut stay, the rod is longer, the clip rides up).
 * Returns the number of legs put; 0 while the model is not loaded or when the seat is not above the slab (nothing is drawn instead: there are no stand-in legs).
 */
export function tdLegsBuild(mb, c, yc, zTop, zPlate) {
  const S = tdSet(c),
    L = S.leg && S.leg.meta && S.leg.meta.leg;
  const m = S.leg && L ? libModel(S.leg.id) : null;
  if (!m) return 0;
  const [r0, r1] = L.rod;
  let n = 0;
  mb.tag(S.leg.name);
  for (const q of tdLegSeats(c, yc)) {
    const h = zTop + q.dz - zPlate;
    if (h < 3) continue;
    const dl = h - L.seat,
      k = Math.max(0.5, r1 - r0 + dl) / (r1 - r0),
      ca = Math.cos(q.a),
      sa = Math.sin(q.a);
    const put = (ids, fz) =>
      libModelPut(mb, m, ids, (x, y, z) => [q.x + x * ca - y * sa, q.y + x * sa + y * ca, zPlate + fz(z)], false);
    put(['sole', 'nut'], z => z);
    put(['rod'], z => r0 + (z - r0) * k);
    put(['clip', 'fix'], z => z + dl);
    put(['top'], z => Math.min(z, L.stick ? L.seat + L.stick : 1e9) + dl);
    n++;
  }
  return n;
}
/** The half sizes and the middle of the outline that replaces the covering over the unit (the floor layers are cut around it): [hx, hy, yc]. */
export function tdCut(c, yc) {
  const S = tdSet(c);
  if (!S.M.ln) return [S.size / 2, S.size / 2, 0];
  return [(S.line === 'dl' ? (S.base ? S.L - 56 : S.L - 20) : S.L) / 2, S.M.vis / 2, yc];
}
/** The bill of materials of the set: [[key, name, quantity]] with the TECE articles (the supports — one kit per drain, the hair grate — the kit of 2, the Seal System tape / sleeve). */
export function tdSpec(c) {
  const S = tdSet(c),
    out = [];
  const put = (r, q = 1) => r && out.push(['tece' + r.art, `TECE ${r.art} ${r.name}`, q]);
  put(S.unit);
  put(S.base);
  put(S.tile);
  put(S.sif);
  put(S.leg, S.kits);
  put(S.hair);
  if (S.seal) out.push(['tece' + S.seal[0], `TECE ${S.seal[0]} ${S.seal[1]}`, 1]);
  return out;
}
/** The panel rows of a TECE model: [[label, path, type, options]]; the readings are added by the fixture. */
export function tdPanel(c) {
  const S = tdSet(c),
    M = S.M;
  const rows = [];
  if (S.line === 'dl') {
    rows.push(['Длина канала, мм', 'cfg.L', 's', M.Ls.map(v => [v, String(v)])]);
    rows.push(['Основа под плитку plate II', 'cfg.base', 'b']);
    rows.push(['Сифон низкий (0,7 л)', 'cfg.low', 'b']);
  } else if (S.line === 'dp') {
    rows.push(['Длина профиля, мм', 'cfg.L', 's', M.Ls.map(v => [v, String(v)])]);
    rows.push([
      'Отделка',
      'cfg.fin',
      's',
      [
        ['satin', 'сатин'],
        ['gloss', 'глянец']
      ]
    ]);
    rows.push(['Сифон низкий DN40', 'cfg.low', 'b']);
    rows.push(['Решётка для волос', 'cfg.hair', 'b']);
  } else {
    rows.push([
      'Размер',
      'cfg.size',
      's',
      [
        [100, '100×100'],
        [150, '150×150']
      ]
    ]);
    rows.push([
      'Покрытие',
      'cfg.grate',
      's',
      [
        ['grate', 'решётка (пластик)'],
        ['tile', 'основа под плитку']
      ]
    ]);
    rows.push(['Сифон низкий', 'cfg.low', 'b']);
  }
  if (S.line === 'dl' || S.line === 'pt')
    rows.push([
      'Гидроизоляция Seal System',
      'cfg.seal',
      's',
      [
        ['yes', 'в спецификации'],
        ['no', 'нет (своя)']
      ]
    ]);
  const sides =
    S.line === 'dp'
      ? TD_SIDES.filter(x => x[0] === 0 || x[0] === 2)
      : S.line === 'pt'
        ? TD_SIDES.filter(x => x[0] % 1 === 0)
        : TD_SIDES;
  rows.push(['Выпуск сифона', 'cfg.sd', 's', sides]);
  return rows;
}
/** The figures of the manufacturer for the panel and the floor check: { H, Hmax, iMin, iMax, q (text), seal, feet (text) } or null. */
export function tdFacts(c) {
  const S = tdSet(c),
    D = S.doc,
    sl = TD_SLOPE[S.line];
  const f = v => String(v).replace('.', ',');
  return {
    H: S.H,
    Hmax: S.Hmax,
    iMin: sl[0],
    iMax: sl[1],
    q: `${f(D.q[0])}–${f(D.q[1])} л/с (EN 1253, слой 10 / 20 мм)`,
    seal: D.seal,
    feet: `${S.leg ? S.leg.art : D.feet}: ${D.fMin}–${D.fMax} мм${D.flange ? ' до верха универсального фланца' : ''}, ${D.nFeet} шт`
  };
}
