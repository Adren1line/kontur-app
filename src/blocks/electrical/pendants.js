/**
 * blocks/electrical/pendants
 *
 * Pendant lights and chandeliers: the catalogue of shades (forms), suspensions and canopies, the layout of a fixture (where the
 * shades hang, how deep it reaches), the length of the suspension or the height of the lowest point above the floor, lamps and power,
 * the specification name, the rows of the properties panel, the plan outline.
 * A light that has none of the new parameters (lc.arr, lc.susp, lc.by, lc.canopy … or a new shape / style) is «old»: it keeps its
 * former model and plan symbol (see pendIsNew), so old projects look as before. The 3D meshes are in pendants-3d.js, the height
 * checks in pendants-checks.js, the options of the command СВЕТИЛЬНИК are registered in lights.js.
 */
import { S } from '../../core/document.js';
import { TAU } from '../../core/env.js';
import { clamp, plural } from '../../core/geom.js';

/** The kinds of lights that hang on a suspension. */
export const PEND_KINDS = ['lpend', 'lchand', 'lpendL', 'lring'];
/** Defaults of the old parameters of the four kinds (the same numbers as LCD in lights.js). */
const PEND_DEF = {
  lpend: { shape: 'dome', drop: 700, dia: 350, n: 1 },
  lchand: { style: 'globes', arms: 8, drop: 500, dia: 800 },
  lpendL: { L: 1200, drop: 700 },
  lring: { dia: 800, sec: 40, h: 50, drop: 700 }
};
/** Shapes and styles the old models know; any other value is a new form. */
const OLD_SHAPE = new Set(['dome', 'sphere', 'cylinder']);
const OLD_STYLE = new Set(['globes', 'rings', 'cluster']);
/** Parameters that exist only in the new model (their presence switches a light to the new model). */
const NEW_KEYS = [
  'arr',
  'step',
  'dh',
  'susp',
  'scol',
  'nsus',
  'swag',
  'by',
  'low',
  'canopy',
  'rings',
  'base',
  'lampW',
  'pcol',
  'pmat'
];
/** Is the value set (not null and not an empty string)? */
const pendHas = v => v != null && v !== '';

/** Forms: id, name, words of the command line, kind of the light and the patch of lc that gives the form. */
const PEND_FORMS = [
  { id: 'dome', n: 'Купол металлический', kw: ['купол', 'dome'], kind: 'lpend', lc: { shape: 'dome' } },
  { id: 'cone', n: 'Конус металлический', kw: ['конус', 'cone'], kind: 'lpend', lc: { shape: 'cone' } },
  { id: 'cylinder', n: 'Цилиндр металлический', kw: ['цилиндр', 'cyl'], kind: 'lpend', lc: { shape: 'cylinder' } },
  { id: 'sphere', n: 'Шар стеклянный матовый (опал)', kw: ['шар', 'опал'], kind: 'lpend', lc: { shape: 'sphere' } },
  {
    id: 'globeClear',
    n: 'Шар стеклянный прозрачный',
    kw: ['прозрачный', 'стекло'],
    kind: 'lpend',
    lc: { shape: 'globeClear' }
  },
  {
    id: 'globeSmoke',
    n: 'Шар стеклянный дымчатый',
    kw: ['дымчатый', 'дым'],
    kind: 'lpend',
    lc: { shape: 'globeSmoke' }
  },
  { id: 'bell', n: 'Колокол', kw: ['колокол', 'bell'], kind: 'lpend', lc: { shape: 'bell' } },
  {
    id: 'edison',
    n: 'Лампа Эдисона на патроне (без плафона)',
    kw: ['эдисон', 'лампа', 'edison'],
    kind: 'lpend',
    lc: { shape: 'edison' }
  },
  { id: 'rattan', n: 'Абажур плетёный ротанговый', kw: ['ротанг', 'rattan'], kind: 'lpend', lc: { shape: 'rattan' } },
  { id: 'fabCyl', n: 'Абажур тканевый цилиндр', kw: ['барабан', 'ткань'], kind: 'lpend', lc: { shape: 'fabCyl' } },
  { id: 'fabCone', n: 'Абажур тканевый конус', kw: ['абажур'], kind: 'lpend', lc: { shape: 'fabCone' } },
  { id: 'paper', n: 'Шар бумажный', kw: ['бумажный', 'бумага'], kind: 'lpend', lc: { shape: 'paper' } },
  {
    id: 'industrial',
    n: 'Индустриальный с решёткой',
    kw: ['индустриальный', 'решётка', 'решетка'],
    kind: 'lpend',
    lc: { shape: 'industrial' }
  },
  { id: 'plate', n: 'Тарелка плоская', kw: ['тарелка', 'plate'], kind: 'lpend', lc: { shape: 'plate' } },
  { id: 'drop', n: 'Капля стеклянная', kw: ['капля', 'drop'], kind: 'lpend', lc: { shape: 'drop' } },
  { id: 'tube', n: 'Труба-спот подвесной', kw: ['труба', 'tube'], kind: 'lpend', lc: { shape: 'tube' } },
  { id: 'linear', n: 'Линейный профиль', kw: ['линейный', 'профиль', 'linear'], kind: 'lpendL', lc: {} },
  { id: 'ring1', n: 'Кольцо одно', kw: ['кольцо', 'кольцо1', 'ring'], kind: 'lring', lc: { rings: 1 } },
  { id: 'ring2', n: 'Кольца два разновысоких', kw: ['кольцо2', 'ring2'], kind: 'lring', lc: { rings: 2 } },
  { id: 'ring3', n: 'Кольца три разновысоких', kw: ['кольцо3', 'ring3'], kind: 'lring', lc: { rings: 3 } },
  { id: 'globes', n: 'Люстра с ветвями и шарами', kw: ['люстра', 'ветви'], kind: 'lchand', lc: { style: 'globes' } },
  { id: 'chRings', n: 'Люстра с тремя кольцами', kw: ['люстра-кольца'], kind: 'lchand', lc: { style: 'rings' } },
  { id: 'chCluster', n: 'Люстра-гроздь шаров', kw: ['гроздь'], kind: 'lchand', lc: { style: 'cluster' } },
  {
    id: 'sputnik',
    n: 'Люстра многорожковая «спутник»',
    kw: ['спутник', 'sputnik'],
    kind: 'lchand',
    lc: { style: 'sputnik' }
  },
  {
    id: 'spider',
    n: 'Люстра-паук (подвесы от одной чаши)',
    kw: ['паук', 'spider'],
    kind: 'lchand',
    lc: { style: 'spider' }
  },
  {
    id: 'cluster3',
    n: 'Кластер из 3 плафонов',
    kw: ['кластер3', 'кластер'],
    kind: 'lpend',
    lc: { arr: 'cluster', n: 3 }
  },
  { id: 'cluster5', n: 'Кластер из 5 плафонов', kw: ['кластер5'], kind: 'lpend', lc: { arr: 'cluster', n: 5 } },
  { id: 'cluster7', n: 'Кластер из 7 плафонов', kw: ['кластер7'], kind: 'lpend', lc: { arr: 'cluster', n: 7 } },
  { id: 'bar3', n: 'Три плафона на общей планке', kw: ['планка', 'планка3'], kind: 'lpend', lc: { arr: 'bar', n: 3 } }
];
/** Suspensions: id, name, words of the command line. */
const PEND_SUSP = [
  ['wire', 'Тонкий провод', ['провод']],
  ['textile', 'Провод в текстильной оплётке', ['оплётка', 'оплетка', 'текстиль']],
  ['chain', 'Цепь', ['цепь']],
  ['rod', 'Жёсткая штанга', ['штанга']],
  ['cable', 'Стальные тросы (1–4)', ['трос', 'тросы']],
  ['rope', 'Верёвка / канат', ['канат', 'верёвка', 'веревка']],
  ['swag', 'Шнур с отводом через крюк (swag)', ['крюк', 'swag']],
  ['leather', 'Кожаные ремни', ['ремни', 'кожа']]
];
/** Canopies at the ceiling. */
const PEND_CANOPY = [
  ['round', 'круглая'],
  ['square', 'квадратная'],
  ['bar', 'планка'],
  ['shared', 'общая на несколько подвесов']
];
/** Materials of metal shades (a colour of the shade of its own wins over them). */
export const PEND_MATS = {
  brass: '#b8923e',
  copper: '#b4693f',
  chrome: '#c9cdd1',
  nickel: '#a8adb3',
  gold: '#c2a35a',
  black: '#1c1c1c',
  white: '#f1efe9'
};
/** Lamp bases: default power of a lamp, W. */
export const PEND_BASES = { E27: 8, E14: 5, GU10: 6, LED: 0 };

/** Name of a form by its id ('' when unknown). */
function pendFormName(id) {
  const f = PEND_FORMS.find(x => x.id === id);
  return f ? f.n : '';
}
/** Name of a suspension by its id. */
function pendSuspName(id) {
  const s = PEND_SUSP.find(x => x[0] === id);
  return s ? s[1] : '';
}
/** Is the light a pendant that uses the new model (a new form or any new parameter is set)? Old lights return false. */
export function pendIsNew(e) {
  if (!e || e.type !== 'dev' || !PEND_KINDS.includes(e.kind) || !e.lc) return false;
  const c = e.lc;
  if (NEW_KEYS.some(k => pendHas(c[k]))) return true;
  if (e.kind === 'lpend') return pendHas(c.shape) && !OLD_SHAPE.has(c.shape);
  if (e.kind === 'lchand') return pendHas(c.style) && !OLD_STYLE.has(c.style);
  return false;
}
/** The id of the form of a light: the shade of a pendant, the style of a chandelier, 'ringN' of a ring, 'linear'. */
function pendFormId(e) {
  const c = e.lc || {};
  if (e.kind === 'lpend') return pendHas(c.shape) ? c.shape : 'dome';
  if (e.kind === 'lchand') return pendHas(c.style) ? c.style : 'globes';
  if (e.kind === 'lring') return 'ring' + clamp(Math.round(+c.rings || 1), 1, 3);
  return 'linear';
}
/** Height of a shade from the point where the suspension is fixed to its lowest point, mm, for the radius R. */
export function pendShadeH(form, R) {
  switch (form) {
    case 'cone':
      return R * 1.0;
    case 'cylinder':
      return R * 1.4;
    case 'sphere':
    case 'globeClear':
    case 'globeSmoke':
    case 'paper':
      return R * 2;
    case 'bell':
      return R * 1.15;
    case 'edison':
      return 62 + R * 3.3;
    case 'rattan':
      return R * 1.45;
    case 'fabCyl':
      return R * 1.2;
    case 'fabCone':
      return R * 1.1;
    case 'industrial':
      return R * 1.2;
    case 'plate':
      return R * 0.22 + 36;
    case 'drop':
      return R * 2.6;
    case 'tube':
      return R * 1.7;
    default:
      return R * 0.7; // dome
  }
}
/** Level 0 … 1 of the i-th of n shades of a cluster: a fixed pseudo-random order. */
const lvl = (i, n) => {
  // heights of the shades of a cluster: a pseudo-random but fixed order, 0 … 1
  if (n < 2) return 0;
  const f = j => (j * 0.6180339887) % 1;
  let mx = 0;
  for (let j = 0; j < n; j++) mx = Math.max(mx, f(j));
  return mx > 0 ? f(i) / mx : 0;
};
/**
 * The layout of a new-model fixture, in the local coordinates of the light (x along its rotation, y across, mm):
 * { k, form, c, R, units: [{ x, y, dz, R, form }], arms, depth, n, lamps, arr, rc }.
 * dz — how much a unit hangs lower than the top one (≥ 0), depth — from the fixing point of the top unit (the top of its shade, the hub of a
 * chandelier) down to the lowest point of the fixture, rc — the radius of the group of suspension points.
 */
export function pendLayout(e) {
  const k = e.kind,
    c = e.lc || {},
    d0 = PEND_DEF[k] || {};
  const g = (key, def) => (pendHas(c[key]) ? c[key] : def);
  const form = pendFormId(e);
  const L = { k, form, c, units: [], arms: [], depth: 0, n: 1, lamps: 1, arr: 'one', rc: 0, R: 0 };
  if (k === 'lpend') {
    const R0 = (+g('dia', d0.dia) || 350) / 2,
      R = form === 'edison' ? clamp(R0, 30, 65) : R0;
    let arr = g('arr', 'row');
    const n = clamp(Math.round(+g('n', 1)) || 1, 1, 12);
    if (n < 2) arr = 'one';
    const dh = +g('dh', arr === 'cluster' ? 300 : 0) || 0;
    L.R = R;
    L.n = n;
    L.arr = arr;
    if (arr === 'cluster') {
      const cc = 2.1 * R;
      for (let i = 0; i < n; i++) {
        const a = i * 2.39996,
          r = cc * Math.sqrt(i);
        L.units.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, dz: dh * lvl(i, n), R, form });
      }
      L.rc = cc * Math.sqrt(n - 1);
    } else {
      const step = Math.max(40, +c.step || 2 * R + (arr === 'bar' ? 120 : 150));
      for (let i = 0; i < n; i++)
        L.units.push({ x: (i - (n - 1) / 2) * step, y: 0, dz: n > 1 ? (dh * i) / (n - 1) : 0, R, form });
      L.rc = ((n - 1) * step) / 2;
    }
    if (c.susp === 'swag') {
      const sw = +c.swag || 600;
      for (const u of L.units) u.x += sw;
    }
    L.depth = Math.max(...L.units.map(u => u.dz + pendShadeH(form, u.R)));
    L.lamps = n;
  } else if (k === 'lring') {
    const R = (+g('dia', d0.dia) || 800) / 2,
      cnt = clamp(Math.round(+g('rings', 1)) || 1, 1, 3),
      dh = +g('dh', 110) || 0,
      h = +g('h', d0.h) || 50,
      rs = cnt === 1 ? [1] : cnt === 2 ? [1, 0.62] : [1, 0.68, 0.4];
    L.R = R;
    L.n = cnt;
    L.arr = cnt > 1 ? 'rings' : 'one';
    for (let j = 0; j < cnt; j++) L.units.push({ x: 0, y: 0, dz: j * dh, R: R * rs[j], form: 'ring' });
    if (c.susp === 'swag') for (const u of L.units) u.x += +c.swag || 600;
    L.rc = R;
    L.depth = (cnt - 1) * dh + h;
    L.lamps = cnt;
  } else if (k === 'lpendL') {
    L.R = (+g('L', d0.L) || 1200) / 2;
    L.units.push({ x: c.susp === 'swag' ? +c.swag || 600 : 0, y: 0, dz: 0, R: L.R, form: 'linear' });
    L.depth = 70;
    L.rc = L.R;
  } else {
    const R = (+g('dia', d0.dia) || 800) / 2,
      st = form,
      n = clamp(Math.round(+g('arms', 8)) || 6, 3, 14),
      pr = clamp(R * 0.18, 40, 100);
    L.R = R;
    L.n = n;
    if (st === 'sputnik') {
      L.arms = pendArms(R, n);
      L.units = L.arms.map(a => ({ x: a.e[0], y: a.e[1], dz: -a.e[2], R: pr, form: 'edison', arm: a }));
      let low = 0;
      for (const a of L.arms) low = Math.max(low, -(a.e[2] + a.d[2] * (30 + pr)) + pr);
      L.depth = Math.max(low, 30) + 20;
      L.arr = 'sputnik';
      L.lamps = n;
    } else if (st === 'spider') {
      const dh = +g('dh', 400) || 0,
        sh = pendHas(c.shape) ? c.shape : 'sphere';
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU,
          r = R * (i % 2 ? 0.62 : 1);
        L.units.push({
          x: Math.cos(a) * r,
          y: Math.sin(a) * r,
          dz: dh * lvl(i, n),
          R: pr,
          form: sh === 'dome' && !pendHas(c.shape) ? 'sphere' : sh
        });
      }
      L.rc = R;
      L.depth = Math.max(...L.units.map(u => u.dz + pendShadeH(u.form, u.R)));
      L.arr = 'spider';
      L.lamps = n;
    } else if (st === 'rings') {
      L.depth = 26;
      L.lamps = 3;
    } else if (st === 'cluster') {
      const cnt = Math.max(3, +c.arms | 0 || 3);
      let dp = 0;
      for (let i = 0; i < cnt; i++) dp = Math.max(dp, ((i * 173) % 480) - 240 + [55, 72, 45][i % 3]);
      L.depth = dp;
      L.lamps = cnt;
    } else {
      L.depth = 0.25 * R + clamp(R * 0.16, 45, 90);
      L.lamps = n;
    }
  }
  return L;
}
/** Arms of a «спутник» chandelier: [{ a: azimuth, el: elevation, len, d: unit direction, e: end point relative to the hub }]. */
function pendArms(R, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + (i % 2 ? Math.PI / n : 0),
      el = [0.55, 0, -0.35][i % 3],
      len = R * [0.9, 1, 0.8][i % 3],
      d = [Math.cos(el) * Math.cos(a), Math.cos(el) * Math.sin(a), Math.sin(el)];
    out.push({ a, el, len, d, e: [d[0] * len, d[1] * len, d[2] * len] });
  }
  return out;
}
/** Length of the suspension of a light, mm: as set (lc.drop), or from the height of the lowest point when the mode is «низ на высоте». */
export function pendDrop(e, zc = e.z || S.ceil || 2700) {
  const c = e.lc || {},
    d0 = PEND_DEF[e.kind] || {};
  if (c.by === 'floor' && +c.low > 0) {
    const L = pendLayout(e);
    return Math.max(60, Math.round(zc - c.low - L.depth));
  }
  return +c.drop || d0.drop || 500;
}
/** Height of the lowest point of the fixture above the floor, mm. */
function pendBottom(e, zc = e.z || S.ceil || 2700) {
  return Math.round(zc - pendDrop(e, zc) - pendLayout(e).depth);
}
/** Number of lamps of a fixture (the shades, the arms, the rings). */
export function pendLamps(e) {
  return pendLayout(e).lamps;
}
/** Power of one lamp, W: as set or by the base (0 for built-in LED). */
function pendLampW(e) {
  const c = e.lc || {};
  if (+c.lampW > 0) return +c.lampW;
  return PEND_BASES[c.base] || 0;
}
/** Name of a new-model fixture for the specification: the kind, the form, the number of shades, the suspension and its length. */
export function pendName(e, base) {
  if (!pendIsNew(e)) return base;
  const c = e.lc || {},
    L = pendLayout(e),
    fn = pendFormName(pendFormId(e)),
    parts = [fn || base];
  if (L.k === 'lpend' && L.n > 1)
    parts.push(
      `${L.n} ${plural(L.n, 'плафон', 'плафона', 'плафонов')}${L.arr === 'bar' ? ' на планке' : L.arr === 'cluster' ? ' (кластер)' : ' в ряд'}`
    );
  if (L.k === 'lchand' && (L.form === 'sputnik' || L.form === 'spider'))
    parts.push(`${L.n} ${plural(L.n, 'рожок', 'рожка', 'рожков')}`);
  const sn = pendSuspName(c.susp);
  parts.push(
    'подвес' +
      (sn ? ': ' + sn.toLowerCase() : '') +
      ', ' +
      (c.by === 'floor' && +c.low > 0 ? `низ ${c.low} мм от пола` : `${pendDrop(e)} мм`)
  );
  return `${base}: ${parts.join(', ')}`;
}
/** The lamps of a fixture for the specification: put(section key, { name, u }, row => …). */
export function pendSpec(e, put) {
  if (!pendIsNew(e)) return;
  const c = e.lc || {};
  if (!c.base || c.base === 'LED') return;
  const w = pendLampW(e),
    nm = `Лампа светодиодная ${c.base}${w ? ' ' + w + ' Вт' : ''}${+c.cct ? ' ' + c.cct + ' К' : ''}`,
    q = pendLamps(e);
  put('pendlamp' + nm, { name: nm, u: 'шт' }, r => {
    r.q += q;
    r.ids.push(e.id);
  });
}
/** After a field of a new-model light changed: the power of the light follows the lamps (lamp power × number of lamps). */
export function pendOnSet(e, path) {
  if (!pendIsNew(e) || !/^lc\.(base|lampW|n|arms|arr|rings|shape|style)$/.test(path)) return;
  const c = e.lc || {};
  if (!c.base || c.base === 'LED') return;
  const w = pendLampW(e);
  if (w > 0) e.pw = Math.round(w * pendLamps(e) * 10) / 10;
}
/** Colour of the light of the lamps by the colour temperature. */
export function pendLampColor(c) {
  const t = +c.cct || 2700;
  return t <= 2400 ? '#ffd48a' : t <= 2800 ? '#ffe3ae' : t <= 3200 ? '#fff0c8' : t <= 4200 ? '#fff8e8' : '#eef4ff';
}
/** The outline of the fixture in the local plan coordinates: [{ t: 'c', x, y, r } | { t: 'p', pts }]; empty for old lights. */
export function pendFoot(e) {
  if (!pendIsNew(e)) return [];
  const L = pendLayout(e),
    c = L.c,
    sw = c.susp === 'swag' ? +c.swag || 600 : 0;
  if (L.k === 'lpendL')
    return [
      {
        t: 'p',
        pts: [
          [sw - L.R, -30],
          [sw + L.R, -30],
          [sw + L.R, 30],
          [sw - L.R, 30]
        ]
      }
    ];
  if (L.k === 'lring') return [{ t: 'c', x: sw, y: 0, r: L.R + 20 }];
  if (L.k === 'lchand')
    return [{ t: 'c', x: 0, y: 0, r: L.form === 'sputnik' ? L.R + 40 : L.R + (L.units[0] ? L.units[0].R : 0) }];
  if (L.arr === 'cluster') return [{ t: 'c', x: sw, y: 0, r: L.rc + L.R }];
  const x0 = Math.min(...L.units.map(u => u.x)) - L.R,
    x1 = Math.max(...L.units.map(u => u.x)) + L.R;
  if (L.n === 1) return [{ t: 'c', x: L.units[0].x, y: 0, r: L.R }];
  return [
    {
      t: 'p',
      pts: [
        [x0, -L.R],
        [x1, -L.R],
        [x1, L.R],
        [x0, L.R]
      ]
    }
  ];
}
/** Draws the outline of a new-model light on the plan: dashed, at the real size (called from drawDev through DEVK[kind].planX). */
export function pendPlan(e, api) {
  const F = pendFoot(e);
  if (!F.length) return;
  const { ctx, L, circ, poly } = api;
  ctx.save();
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1;
  for (const f of F) {
    if (f.t === 'c') circ(L(f.x, f.y), f.r);
    else poly(f.pts.map(([x, y]) => L(x, y)));
  }
  ctx.restore();
}
/** Rows of the properties panel of a pendant for the xRows form: [label, path, type, options]. */
export function pendRows(e) {
  const c = e.lc || {},
    k = e.kind,
    L = pendLayout(e),
    R = [];
  const opts = list => list.map(([a, b]) => [a, b]);
  const formsOf = kd => PEND_FORMS.filter(f => f.kind === kd && !/^(cluster|bar)/.test(f.id));
  if (k === 'lpend') {
    R.push(['Форма плафона', 'lc.shape', 's', opts(formsOf('lpend').map(f => [f.id, f.n]))]);
    R.push([
      'Расположение',
      'lc.arr',
      's',
      [
        ['', 'один или ряд (как раньше)'],
        ['row', 'ряд с шагом и перепадом'],
        ['bar', 'на общей планке в ряд'],
        ['cluster', 'кластер на разной высоте']
      ]
    ]);
    R.push(['Количество плафонов (2–12)', 'lc.n', 'n']);
    if (L.n > 1 && L.arr !== 'cluster') R.push(['Шаг между плафонами, мм (0 — авто)', 'lc.step', 'n']);
    if (L.n > 1) R.push(['Перепад высот, мм', 'lc.dh', 'n']);
  }
  if (k === 'lchand') {
    R.push(['Вид', 'lc.style', 's', PEND_FORMS.filter(f => f.kind === 'lchand').map(f => [f.lc.style, f.n])]);
    const st = pendFormId(e);
    if (st === 'spider' || st === 'sputnik') R.push(['Рожков', 'lc.arms', 'n']);
    else R.push([st === 'cluster' ? 'Шаров' : st === 'rings' ? 'Рожков (не используется)' : 'Ветвей', 'lc.arms', 'n']);
    if (st === 'spider') {
      R.push(['Форма плафона', 'lc.shape', 's', formsOf('lpend').map(f => [f.id, f.n])]);
      R.push(['Перепад высот, мм', 'lc.dh', 'n']);
    }
  }
  if (k === 'lring') {
    R.push([
      'Число колец',
      'lc.rings',
      's',
      [
        ['', 'одно (как раньше)'],
        [1, 'одно'],
        [2, 'два разновысоких'],
        [3, 'три разновысоких']
      ]
    ]);
    if (L.n > 1) R.push(['Перепад высот колец, мм', 'lc.dh', 'n']);
  }
  R.push(['Подвес', 'lc.susp', 's', [['', 'как раньше (по умолчанию)'], ...PEND_SUSP.map(([id, n]) => [id, n])]]);
  if (c.susp === 'cable' || c.susp === 'leather' || (k !== 'lpend' && c.susp))
    R.push(['Число подвесов (тросов, ремней), 1–4', 'lc.nsus', 'n']);
  if (c.susp === 'textile' || c.susp === 'rope' || c.susp === 'leather' || c.susp === 'wire' || c.susp === 'swag')
    R.push([
      'Цвет подвеса',
      'lc.scol',
      'c',
      c.susp === 'rope' ? '#b08d57' : c.susp === 'leather' ? '#6b4325' : '#1d1f22'
    ]);
  if (c.susp === 'swag') R.push(['Вынос до крюка, мм', 'lc.swag', 'n']);
  R.push(['Потолочная чаша', 'lc.canopy', 's', [['', 'по умолчанию'], ...PEND_CANOPY.map(([id, n]) => [id, n])]]);
  R.push([
    'Длина задаётся',
    'lc.by',
    's',
    [
      ['', 'длиной подвеса'],
      ['drop', 'длиной подвеса'],
      ['floor', 'низом на высоте от пола']
    ]
  ]);
  if (c.by === 'floor') R.push(['Низ светильника на высоте, мм от пола', 'lc.low', 'n']);
  else R.push(['Длина подвеса, мм', 'lc.drop', 'n']);
  if (k === 'lpendL') R.push(['Длина светильника, мм', 'lc.L', 'n']);
  else if (k === 'lring')
    R.push(
      ['Диаметр кольца, мм', 'lc.dia', 'n'],
      ['Ширина сечения, мм', 'lc.sec', 'n'],
      ['Высота сечения, мм', 'lc.h', 'n']
    );
  else R.push([k === 'lchand' ? 'Диаметр, мм' : 'Размер плафона (диаметр), мм', 'lc.dia', 'n']);
  if (k === 'lring')
    R.push([
      'Свет',
      'lc.lit',
      's',
      [
        ['down', 'вниз'],
        ['updown', 'вниз и вверх'],
        ['in', 'внутрь кольца'],
        ['out', 'наружу']
      ]
    ]);
  if (k === 'lpendL')
    R.push([
      'Вывод питания',
      'lc.side',
      's',
      [
        ['L', 'с одного конца (точка установки — у левого троса)'],
        ['R', 'с другого конца']
      ]
    ]);
  R.push(['Цвет арматуры', 'lc.col', 'c']);
  if (k === 'lpend' || k === 'lchand') {
    R.push([
      'Материал плафона',
      'lc.pmat',
      's',
      [
        ['', 'эмаль (цвет ниже)'],
        ['brass', 'латунь'],
        ['copper', 'медь'],
        ['chrome', 'хром'],
        ['nickel', 'никель'],
        ['gold', 'золото'],
        ['black', 'чёрный'],
        ['white', 'белый']
      ]
    ]);
    R.push(['Цвет плафона', 'lc.pcol', 'c', '#f2efe6']);
  }
  R.push([
    'Цоколь лампы',
    'lc.base',
    's',
    [
      ['', 'не задан (мощность вручную)'],
      ...Object.keys(PEND_BASES).map(b => [b, b === 'LED' ? 'LED (встроенные диоды)' : b])
    ]
  ]);
  if (c.base && c.base !== 'LED') R.push(['Мощность лампы, Вт', 'lc.lampW', 'n']);
  R.push([
    'Цветовая температура, К',
    'lc.cct',
    's',
    [
      [2200, '2200 К'],
      [2700, '2700 К'],
      [3000, '3000 К'],
      [4000, '4000 К']
    ]
  ]);
  R.push(['Мощность светильника, Вт', 'pw', 'n']);
  R.push([
    'Над столом / стойкой',
    'lc.over',
    's',
    [
      ['', 'определять по мебели под светильником'],
      ['table', 'да (задать высоту столешницы)'],
      ['pass', 'нет — над проходом']
    ]
  ]);
  if (c.over === 'table') R.push(['Высота столешницы, мм', 'lc.topz', 'n']);
  R.push(['Низ светильника над полом, мм', `${pendBottom(e)}`, 'r']);
  return R;
}
/** The words and values of the options of the command СВЕТИЛЬНИК: the forms (kind + patch of lc), the suspensions, the arrangements. */
export function pendCmdOptions() {
  const forms = PEND_FORMS.map(f => [f.id, f.n, f.kw]);
  return [
    {
      id: 'form',
      kw: ['форма', 'form', 'ф'],
      title: 'Форма',
      kinds: ['lpend', 'lchand', 'lpendL', 'lring'],
      list: () => forms,
      pick(sel, id) {
        const f = PEND_FORMS.find(x => x.id === id);
        if (!f) return;
        sel.kind = f.kind;
        for (const kk of ['shape', 'style', 'rings', 'arr']) delete sel.lc[kk];
        Object.assign(sel.lc, f.lc);
      }
    },
    {
      id: 'susp',
      kw: ['подвес', 'susp'],
      title: 'Подвес',
      kinds: PEND_KINDS,
      list: () => PEND_SUSP,
      pick(sel, id) {
        sel.lc.susp = id;
      }
    },
    {
      id: 'arr',
      kw: ['расположение', 'arr'],
      title: 'Расположение',
      kinds: ['lpend'],
      list: () => [
        ['one', 'один плафон', ['один']],
        ['row', 'в ряд', ['ряд']],
        ['bar', 'на общей планке', ['планка']],
        ['cluster', 'кластер на разной высоте', ['кластер']]
      ],
      pick(sel, id) {
        if (id === 'one') {
          delete sel.lc.arr;
          sel.lc.n = 1;
        } else {
          sel.lc.arr = id;
          if (!(+sel.lc.n > 1)) sel.lc.n = id === 'cluster' ? 3 : 3;
        }
      }
    },
    {
      id: 'n',
      kw: ['число', 'количество', 'n'],
      title: 'Число плафонов',
      kinds: ['lpend', 'lchand'],
      num: true,
      pick(sel, v) {
        if (sel.kind === 'lchand') sel.lc.arms = Math.max(3, Math.round(v));
        else sel.lc.n = Math.max(1, Math.min(12, Math.round(v)));
      }
    },
    {
      id: 'drop',
      kw: ['длина', 'drop'],
      title: 'Длина подвеса, мм',
      kinds: PEND_KINDS,
      num: true,
      pick(sel, v) {
        sel.lc.drop = v;
        delete sel.lc.by;
        delete sel.lc.low;
      }
    },
    {
      id: 'low',
      kw: ['низ', 'low'],
      title: 'Низ на высоте от пола, мм',
      kinds: PEND_KINDS,
      num: true,
      pick(sel, v) {
        sel.lc.by = 'floor';
        sel.lc.low = v;
      }
    }
  ];
}
/** The bounding box of the outline of a new-model fixture in local coordinates [x0, x1, y0, y1] when it is wider than a plain board (360 mm); else null. */
export function pendBox(e) {
  const F = pendFoot(e);
  if (!F.length) return null;
  let x0 = 1e9,
    x1 = -1e9,
    y0 = 1e9,
    y1 = -1e9;
  for (const f of F) {
    const pts =
      f.t === 'c'
        ? [
            [f.x - f.r, f.y - f.r],
            [f.x + f.r, f.y + f.r]
          ]
        : f.pts;
    for (const [x, y] of pts) {
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }
  return x1 - x0 > 360 || y1 - y0 > 360 ? [x0, x1, y0, y1].map(Math.round) : null;
}
