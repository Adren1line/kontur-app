/**
 * blocks/building/walls/wall-types.js
 *
 * Wall types: Knauf systems and layered walls, materials, finishes.
 */
import { migrate } from '../../../app/migrate.js';
import { S } from '../../../core/document.js';
import { fmt } from '../../../core/geom.js';
import { docDefaults } from '../../../core/history.js';
import { BRK, boardsAll, frameMaxH, insAll, matRho, profsAll, registerLib } from '../build-catalog.js';
import { sndWallSys } from '../sound-systems.js';

/* wall types: Knauf systems & layered walls */
export const SHEETS = {
  ГКЛ: { n: 'ГКЛ (тип A)', col: '#d6d3cc' },
  ГКЛВ: { n: 'ГКЛВ влагостойкий (H2)', col: '#b9d4b2' },
  ГКЛО: { n: 'ГКЛО огнестойкий (DF)', col: '#e2bcb7' },
  ГКЛВО: { n: 'ГКЛВО влаго-огнестойкий (DFH2)', col: '#c8c0d8' }
};
const FIRE = s => s === 'ГКЛО' || s === 'ГКЛВО';
// Technical data: KNAUF technical sheet C11 (02/2025) — consumption per 1 m², Rw ranges, EI, mass;
// max heights for С111 per profile from KNAUF tech card (step 600). Others: approximate (flagged).
export const KN = {
  С111: {
    n: 'С 111 · одинарный каркас, обшивка в 1 слой',
    kind: 'part',
    ly: 1,
    fr: 1,
    profs: [50, 75, 100],
    maxH: { 50: 3000, 75: 4500, 100: 5000 },
    Rw: { 50: 44, 75: 46, 100: 47 },
    EI: [45, 60],
    mass: 28,
    cons: { sheet: 2, pn: 0.7, ps: 2, tn25: 29, tn35: 0, tn55: 0, dowel: 1.6, seal: 1.2, arm: 1.5, fug: 0.6 }
  },
  С112: {
    n: 'С 112 · одинарный каркас, обшивка в 2 слоя',
    kind: 'part',
    ly: 2,
    fr: 1,
    profs: [50, 75, 100],
    maxH: { 50: 4000, 75: 5500, 100: 6500 },
    approxH: true,
    Rw: { 50: 51, 75: 53, 100: 55 },
    EI: [60, 90],
    mass: 53,
    cons: { sheet: 4, pn: 0.7, ps: 2, tn25: 13, tn35: 29, tn55: 0, dowel: 1.6, seal: 1.2, arm: 1.5, fug: 1.0 }
  },
  С113: {
    n: 'С 113 · одинарный каркас, обшивка в 3 слоя',
    kind: 'part',
    ly: 3,
    fr: 1,
    profs: [50, 75, 100],
    maxH: { 50: 4500, 75: 6000, 100: 7000 },
    approxH: true,
    Rw: { 50: 55, 75: 55, 100: 56 },
    EI: [90, 240],
    mass: 78,
    cons: { sheet: 6, pn: 0.7, ps: 2, tn25: 13, tn35: 21, tn55: 29, dowel: 1.6, seal: 1.2, arm: 1.5, fug: 1.4 }
  },
  С115: {
    n: 'С 115 · двойной каркас, обшивка в 2 слоя',
    kind: 'part',
    ly: 2,
    fr: 2,
    gap: 5,
    profs: [50, 75, 100],
    maxH: { 50: 4500, 75: 6000, 100: 6500 },
    approxH: true,
    Rw: { 50: 58, 75: 60, 100: 61 },
    EI: [90, 120],
    mass: 57,
    cons: { sheet: 4, pn: 1.4, ps: 4, tn25: 13, tn35: 29, tn55: 0, dowel: 3.2, seal: 2.9, arm: 1.5, fug: 1.0 }
  },
  С116: {
    n: 'С 116 · двойной разнесённый каркас (для коммуникаций)',
    kind: 'part',
    ly: 2,
    fr: 2,
    gap: 70,
    profs: [50, 75, 100],
    maxH: { 50: 4500, 75: 5500, 100: 6500 },
    approxH: true,
    Rw: { 50: 58, 75: 60, 100: 62 },
    EI: [90, 120],
    mass: 61,
    cons: { sheet: 4.1, pn: 1.4, ps: 4, tn25: 18, tn35: 29, tn55: 0, dowel: 3.2, seal: 2.4, arm: 1.5, fug: 1.4 }
  },
  С623: { n: 'С 623 · облицовка на каркасе ПП 60/27 с прямыми подвесами', kind: 'lin', ly: 1, profs: [27], gap: 10 },
  С625: {
    n: 'С 625 · облицовка на каркасе из ПС без крепления к стене',
    kind: 'lin',
    ly: 1,
    profs: [50, 75, 100],
    gap: 10
  },
  С631: { n: 'С 631 · бескаркасная облицовка, лист на клей', kind: 'lin', ly: 1, profs: [0], gap: 10 }
};
export const MATS = {
  'Газобетон D500': { cls: 'aer', col: '#dedad2' },
  'Кирпич керамический': { cls: 'brick', col: '#b8735a' },
  'Кирпич силикатный': { cls: 'brick', col: '#dcd7cb' },
  'ПГП Кнауф': { cls: 'pgp', col: '#e9e5dc' },
  'Керамзитобетонный блок': { cls: 'block', col: '#a19c93' },
  Железобетон: { cls: 'conc', col: '#9a9ea4' },
  'Штукатурка гипсовая': { cls: 'plas', col: '#efece6' },
  'Штукатурка цементная': { cls: 'plas', col: '#d3d0c9' },
  Шпаклёвка: { cls: 'plas', col: '#f3f1ec' },
  'Минеральная вата': { cls: 'ins', col: '#e7d58f' },
  'Воздушный зазор': { cls: 'air', col: '#3a4048' },
  'Кладка (обобщённо)': { cls: 'block', col: '#c9c3b8' }
};
export const RAL = [
  ['RAL 9016', 'Транспортный белый', '#f1f0ea'],
  ['RAL 9010', 'Белый', '#f1ece1'],
  ['RAL 9003', 'Сигнальный белый', '#ecece7'],
  ['RAL 9001', 'Кремово-белый', '#e9e0d2'],
  ['RAL 1013', 'Жемчужно-белый', '#e3d9c6'],
  ['RAL 1015', 'Светлая слоновая кость', '#e6d2b5'],
  ['RAL 1019', 'Серо-бежевый', '#a4957d'],
  ['RAL 7044', 'Шёлково-серый', '#cac4b0'],
  ['RAL 7035', 'Светло-серый', '#cbd0cc'],
  ['RAL 7047', 'Телегрей 4', '#d0d0d0'],
  ['RAL 7037', 'Пыльно-серый', '#7a7b7a'],
  ['RAL 7016', 'Антрацитово-серый', '#383e42'],
  ['RAL 6019', 'Пастельно-зелёный', '#bdecb6'],
  ['RAL 6021', 'Бледно-зелёный', '#89ac76'],
  ['RAL 5024', 'Пастельно-синий', '#5d9bc6'],
  ['RAL 3012', 'Бежево-красный', '#c6846d'],
  ['RAL 8025', 'Бледно-коричневый', '#755c48'],
  ['RAL 9005', 'Чёрный', '#0e0e10']
];
export const FIN = {
  paint: 'Покраска',
  wallpaper: 'Обои',
  tile: 'Плитка',
  plaster: 'Декор. штукатурка',
  none: 'Без отделки'
};
export const defFin = () => ({ k: 'paint', ral: 'RAL 9016', col: '#f1f0ea' });
export const tcache = new Map();
export function computeType(t) {
  if (!t) return { total: 200, layers: [{ m: 'Кладка (обобщённо)', th: 200, cls: 'block' }], info: {} };
  const key = JSON.stringify(t);
  const c = tcache.get(t.id);
  if (c && c.key === key) return c.r;
  let layers = [],
    info = {};
  if (t.kind === 'knauf') {
    const s = KN[t.sys] || KN['С111'];
    const prof = s.profs.includes(t.prof) ? t.prof : s.profs[0];
    const sh = side => ({ m: t[side] || 'ГКЛ', th: 12.5, cls: 'gkl', sheet: t[side] || 'ГКЛ' });
    const cav = () => ({
      m: `Каркас ПС ${prof}/50` + (t.ins ? ' + минвата' : ''),
      th: prof,
      cls: t.ins ? 'ins' : 'air',
      frame: true
    });
    if (s.kind === 'part') {
      for (let i = 0; i < s.ly; i++) layers.push(sh('sa'));
      layers.push(cav());
      if (s.fr === 2) {
        layers.push({
          m: t.sys === 'С116' ? 'Межкаркасное пространство' : 'Зазор с разделительной лентой',
          th: t.gap ?? s.gap,
          cls: 'air'
        });
        layers.push(cav());
      }
      for (let i = 0; i < s.ly; i++) layers.push(sh('sb'));
    } else {
      layers.push(sh('sa'));
      if (t.sys === 'С623')
        layers.push({
          m: 'Каркас ПП 60/27' + (t.ins ? ' + минвата' : ''),
          th: 27,
          cls: t.ins ? 'ins' : 'air',
          frame: true
        });
      else if (t.sys === 'С625') layers.push(cav());
      layers.push({ m: t.sys === 'С631' ? 'Клей Перлфикс' : 'Зазор до стены', th: t.gap ?? s.gap, cls: 'air' });
    }
    const fire = s.kind === 'part' ? FIRE(t.sa) && FIRE(t.sb) : FIRE(t.sa);
    info = {
      sys: t.sys,
      prof,
      lin: s.kind === 'lin',
      maxH: s.maxH ? s.maxH[prof] : null,
      approxH: !!s.approxH,
      Rw: s.Rw ? s.Rw[prof] - (t.ins ? 0 : 6) : null,
      EI: s.EI ? (fire ? s.EI[1] : s.EI[0]) : null,
      mass: s.mass || null,
      cons: s.cons ? { ...s.cons, ps: (s.cons.ps * 600) / (t.step || 600) } : null,
      step: t.step || 600
    };
  } else if (t.kind === 'custom') {
    const R = customLayers(t);
    layers = R.layers;
    info = R.info;
  } else layers = (t.layers || []).map(l => ({ m: l.m, th: +l.th || 0, cls: (MATS[l.m] || {}).cls || 'block' }));
  if (info.mass == null && t.kind !== 'knauf')
    info.mass = Math.round(layers.reduce((a, l) => a + (l.th / 1000) * matRho(l.m), 0));
  const total = Math.round(layers.reduce((a, l) => a + l.th, 0) * 10) / 10;
  const r = { total, layers, info };
  tcache.set(t.id, { key, r });
  return r;
}
/** Short names of materials in the auto name of a wall type («газобетон 180, штукатурка 10/10»). */
const MAT_SHORT = {
  'Газобетон D500': 'газобетон',
  'Кирпич керамический': 'кирпич',
  'Кирпич силикатный': 'кирпич силикатный',
  'ПГП Кнауф': 'ПГП',
  'Керамзитобетонный блок': 'керамзитоблок',
  Железобетон: 'монолит ЖБ',
  'Штукатурка гипсовая': 'штукатурка',
  'Штукатурка цементная': 'штукатурка цем.',
  Шпаклёвка: 'шпаклёвка',
  'Минеральная вата': 'минвата',
  'Воздушный зазор': 'зазор',
  'Кладка (обобщённо)': 'кладка'
};
/** A number of a name: one decimal, a comma. */
const fmc = v => fmt(v).replace('.', ',');
/** The short name of a material for the auto name of a wall type. */
const matShort = m => MAT_SHORT[m] || String(m || '').replace(/^./, c => c.toLowerCase());
const MASONRY = new Set(['aer', 'brick', 'pgp', 'block', 'conc']);
/** Is a layer class the masonry / concrete of a wall (its base — «основа»): aerated concrete, brick, ПГП, blocks, concrete. */
export const isMasonryCls = cls => MASONRY.has(cls);
/**
 * The auto name of a wall type (rule of the owner, 2026-12-18): the full outer thickness first, then the build-up —
 * «Стена 200 — газобетон 180, штукатурка 10/10», «Наружная 400 — газобетон 300, минвата 100»,
 * «Перегородка 100 — С111, ПС 75, ГКЛ/ГКЛ». The word: a Knauf partition / a frame wall with boards on both sides —
 * «Перегородка», a lining — «Облицовка», masonry with insulation — «Наружная», masonry thinner than 150 mm — «Перегородка»,
 * the rest — «Стена». A layered type whose insulation lies on the side Б (inside by the convention А — наружная)
 * gets «(утеплитель изнутри)».
 * @param {object} t wall type
 * @returns {string}
 */
function wallTypeName(t) {
  const ct = computeType({ ...t, id: '__n' });
  const tot = fmc(ct.total);
  if (t.kind === 'knauf') {
    const s = KN[t.sys];
    if (!s) return t.name || 'Стена';
    const pr = t.sys === 'С631' ? '' : t.sys === 'С623' ? 'ПП 60/27' : 'ПС ' + t.prof;
    const sh = s.kind === 'lin' ? t.sa : `${t.sa}/${t.sb}`;
    return `${s.kind === 'lin' ? 'Облицовка' : 'Перегородка'} ${tot} — ${[t.sys, pr, sh].filter(Boolean).join(', ')}`;
  }
  const L = ct.layers;
  const bu = buildupOf(t);
  if (bu) {
    // a composite wall (rule of the owner, ws2): «Стена 400 — газобетон 200, нарост ГКЛ 200»
    const sum = a => fmc(a.reduce((x, l) => x + l.th, 0));
    const parts = L.slice(bu.i0, bu.i1 + 1)
      .filter(l => l.th > 0 && l.cls !== 'air')
      .map(l => `${matShort(l.m)} ${fmc(l.th)}`);
    const LA = L.slice(0, bu.i0),
      LB = L.slice(bu.i1 + 1);
    if (bu.a && bu.b && bu.a.word === bu.b.word) parts.push(`нарост ${bu.a.word} ${sum(LA)}/${sum(LB)}`);
    else
      for (const [sd, ls, k] of [
        [bu.a, LA, 'А'],
        [bu.b, LB, 'Б']
      ]) {
        if (sd) parts.push(`нарост ${sd.word} ${sum(ls)}` + (bu.a && bu.b ? ` (${k})` : ''));
        else if (ls.some(l => l.th > 0)) parts.push(`${matShort(ls[0].m)} ${sum(ls)} (${k})`);
      }
    return `Стена ${tot} — ${parts.join(', ')}`;
  }
  const fin = l => l.cls === 'plas';
  let i0 = 0,
    i1 = L.length - 1;
  while (i0 <= i1 && fin(L[i0])) i0++;
  while (i1 >= i0 && fin(L[i1])) i1--;
  const fa = L.slice(0, i0),
    fb = L.slice(i1 + 1),
    mid = L.slice(i0, i1 + 1);
  const isCore = l => MASONRY.has(l.cls) || l.frame;
  const parts = [...mid.filter(isCore), ...mid.filter(l => !isCore(l))].map(l => `${matShort(l.m)} ${fmc(l.th)}`);
  const sum = a => fmc(a.reduce((x, l) => x + l.th, 0));
  if (fa.length && fb.length && matShort(fa[0].m) === matShort(fb[0].m))
    parts.push(`${matShort(fa[0].m)} ${sum(fa)}/${sum(fb)}`);
  else {
    if (fa.length) parts.push(`${matShort(fa[0].m)} ${sum(fa)} (А)`);
    if (fb.length) parts.push(`${matShort(fb[0].m)} ${sum(fb)} (Б)`);
  }
  const mas = mid.filter(l => MASONRY.has(l.cls));
  const insI = mid.findIndex(l => l.cls === 'ins' && !l.frame),
    masI = mid.findIndex(l => MASONRY.has(l.cls));
  const boards = L.filter(l => l.cls === 'gkl').length;
  let word = 'Стена';
  if (!mas.length && mid.some(l => l.frame))
    word =
      L[0] && L[L.length - 1] && L[0].cls === 'gkl' && L[L.length - 1].cls === 'gkl' && boards
        ? 'Перегородка'
        : 'Облицовка';
  else if (mas.length && insI >= 0) word = 'Наружная';
  else if (mas.length && mas.reduce((x, l) => x + l.th, 0) < 150) word = 'Перегородка';
  const tail =
    word === 'Наружная' && insI > masI && !L.slice(0, masI + i0).some(l => l.cls === 'ins')
      ? ' (утеплитель изнутри)'
      : '';
  return `${word} ${tot} — ${parts.join(', ') || matShort((L[0] || {}).m)}${tail}`;
}
/** The auto name of a Knauf type (kept for the callers of the former name; the same as wallTypeName). */
export function knName(t) {
  return wallTypeName(t);
}
/** Names of the base set before the names by the full thickness (v59.238): a type of an old project that still has it is renamed on opening. */
const OLD_KIT_NAMES = {
  wt_gb: 'Газобетон D500 180 + штукатурка 10/10',
  wt_gb100: 'Газобетон D500 100 + штукатурка 10/10',
  wt_brick: 'Кирпич керамический 250 + штукатурка 20/20',
  wt_brick120: 'Кирпич керамический 120 + штукатурка 15/15',
  wt_pgp: 'ПГП Кнауф 100 + шпаклёвка',
  wt_rc: 'Монолит ЖБ 200 + штукатурка 10/10',
  wt_gb300i: 'Газобетон D500 300 + минеральная вата 100'
};
/**
 * Renames the wall types whose name is automatic (`t.auto === true`) by their current build-up (wallTypeName); two
 * equal names get « (2)», « (3)». Called by syncWalls — the one path after a type, a wall or a build-up changed.
 * @returns {number} the number of renamed types
 */
export function syncTypeNames() {
  let n = 0;
  const seen = new Set();
  for (const t of S.wtypes || []) {
    if (t.auto !== true) {
      seen.add(t.name);
      continue;
    }
    let nm = wallTypeName(t);
    for (let k = 2; seen.has(nm); k++) nm = `${wallTypeName(t)} (${k})`;
    seen.add(nm);
    if (t.name !== nm) {
      t.name = nm;
      n++;
    }
  }
  return n;
}
export function defaultWallTypes() {
  const L = (id, name, layers) => {
    const t = { id, name, kind: 'layers', layers: layers.map(([m, th]) => ({ m, th })), auto: true };
    t.name = wallTypeName(t);
    return t;
  };
  const K = (id, sys, prof, sa, sb, ins = true) => {
    const t = { id, kind: 'knauf', sys, prof, step: 600, sa, sb, ins, gap: KN[sys].gap, auto: true };
    t.name = wallTypeName(t);
    return t;
  };
  return [
    L('wt_gb', 'Газобетон D500 180 + штукатурка 10/10', [
      ['Штукатурка гипсовая', 10],
      ['Газобетон D500', 180],
      ['Штукатурка гипсовая', 10]
    ]),
    L('wt_gb100', 'Газобетон D500 100 + штукатурка 10/10', [
      ['Штукатурка гипсовая', 10],
      ['Газобетон D500', 100],
      ['Штукатурка гипсовая', 10]
    ]),
    L('wt_brick', 'Кирпич керамический 250 + штукатурка 20/20', [
      ['Штукатурка цементная', 20],
      ['Кирпич керамический', 250],
      ['Штукатурка цементная', 20]
    ]),
    L('wt_brick120', 'Кирпич керамический 120 + штукатурка 15/15', [
      ['Штукатурка гипсовая', 15],
      ['Кирпич керамический', 120],
      ['Штукатурка гипсовая', 15]
    ]),
    L('wt_pgp', 'ПГП Кнауф 100 + шпаклёвка', [
      ['Шпаклёвка', 2],
      ['ПГП Кнауф', 100],
      ['Шпаклёвка', 2]
    ]),
    L('wt_rc', 'Монолит ЖБ 200 + штукатурка 10/10', [
      ['Штукатурка гипсовая', 10],
      ['Железобетон', 200],
      ['Штукатурка гипсовая', 10]
    ]),
    K('wt_c111', 'С111', 75, 'ГКЛ', 'ГКЛ'),
    K('wt_c112', 'С112', 75, 'ГКЛ', 'ГКЛ'),
    K('wt_c112w', 'С112', 50, 'ГКЛ', 'ГКЛВ'),
    K('wt_c113', 'С113', 100, 'ГКЛО', 'ГКЛО'),
    K('wt_c115', 'С115', 50, 'ГКЛ', 'ГКЛ'),
    K('wt_c116', 'С116', 50, 'ГКЛ', 'ГКЛ'),
    K('wt_c623', 'С623', 27, 'ГКЛ', 'ГКЛ', false),
    K('wt_c631', 'С631', 0, 'ГКЛ', 'ГКЛ', false),
    // the outer wall of a house: the masonry inside, the insulation outside (the first layer is on the left of a → b)
    L('wt_gb300i', 'Газобетон D500 300 + минеральная вата 100', [
      ['Газобетон D500', 300],
      ['Минеральная вата', 100]
    ]),
    // the same wall by the convention of Revit: the first layer (side А, on the left of a → b) is the outer one —
    // drawn clockwise, the insulation is outside (the button «Наружная» of the wall command)
    L('wt_gb300o', 'Наружная 400 — газобетон 300, минвата 100', [
      ['Минеральная вата', 100],
      ['Газобетон D500', 300]
    ])
  ];
}
/**
 * The three buttons of the wall command (like the presets of Revit): the kind, the word of the button and the type of
 * the base set behind it; the project may set another type for a button (S.x.wbtn[k], «Типы стен…»).
 */
export const WALL_PRESETS = [
  { k: 'ext', n: 'Наружная', wt: 'wt_gb300o', tip: 'Наружная стена: утеплитель — наружная сторона (слева по ходу)' },
  { k: 'int', n: 'Внутренняя', wt: 'wt_gb', tip: 'Внутренняя стена' },
  { k: 'part', n: 'Перегородка', wt: 'wt_c111', tip: 'Перегородка' }
];
/**
 * The type behind the button `k` of the wall command; a type of the base set that the project does not have yet
 * (an old project) is added from the set. null — no such button.
 * @param {string} k 'ext' | 'int' | 'part'
 * @returns {object|null} the wall type of the project
 */
export function presetType(k) {
  const p = WALL_PRESETS.find(x => x.k === k);
  if (!p) return null;
  const id = ((S.x && S.x.wbtn) || {})[k];
  let t = id && S.wtypes.find(x => x.id === id);
  if (t) return t;
  t = S.wtypes.find(x => x.id === p.wt);
  if (t) return t;
  const d = defaultWallTypes().find(x => x.id === p.wt);
  S.wtypes.push(d);
  return d;
}
/** The caption of the button `k`: its word and the full thickness of its type («Наружная 400»). */
export function presetLabel(k) {
  const p = WALL_PRESETS.find(x => x.k === k);
  const id = ((S.x && S.x.wbtn) || {})[k] || p.wt;
  const t = S.wtypes.find(x => x.id === id) || defaultWallTypes().find(x => x.id === p.wt);
  return `${p.n} ${fmt(computeType(t).total)}`;
}
export const typeOf = w => S.wtypes.find(t => t.id === w.wt) || null;
export function findOrMakeType(t) {
  const sig = x => JSON.stringify({ ...x, id: 0, name: 0, auto: 0 });
  const f = S.wtypes.find(x => sig(x) === sig(t));
  if (f) return f;
  t.id = 'wt_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  if (t.auto !== false) {
    t.auto = true;
    t.name = wallTypeName(t);
  }
  S.wtypes.push(t);
  return t;
}

/**
 * Layers of a custom («Конструктор») type in the common layer format of computeType:
 * boards → cls 'gkl' (sheet layout, screws), frames → frame: true (studs, tracks, insulation inside).
 */
function customLayers(t) {
  registerLib();
  const B = boardsAll(),
    PR = profsAll(),
    IN = insAll();
  const layers = [];
  let mass = 0;
  const frames = [];
  // a composite wall (ws4): the frame of a build-up whose gap to the base is larger than BUILDUP_FREE_GAP is not
  // fixed to the base — it works as a partition (no brackets, the height limit of a free frame)
  const bu = buildupOf(t),
    nL = (t.layers || []).length;
  const freeAt = new Map();
  if (bu) {
    if (bu.a && bu.a.free) freeAt.set(bu.a.fi, bu.a);
    if (bu.b && bu.b.free) freeAt.set(nL - 1 - bu.b.fi, bu.b);
  }
  for (const L of t.layers || []) {
    if (L.k === 'board') {
      const b = B[L.b] || B.gkl125;
      layers.push({ m: b.n, th: b.th, cls: 'gkl', sheet: 'b:' + (B[L.b] ? L.b : 'gkl125'), board: b });
      mass += b.kgm2;
    } else if (L.k === 'frame') {
      const p = PR[L.p] || PR.ps75;
      const ins = IN[L.ins] && L.ins !== 'none' ? IN[L.ins] : null;
      const d = p.depth;
      const iTh = ins ? Math.min(d, +L.insTh || d) : 0;
      const free = freeAt.get(layers.length);
      const brk = L.brk || (p.kind === 'furring' || L.fix === 'brackets' ? (p.vib ? 'vibro' : 'direct') : 'none');
      layers.push({
        m: `Каркас ${p.n}${ins ? ' + ' + ins.n.toLowerCase() : ''}`,
        th: d,
        cls: ins ? 'ins' : 'air',
        frame: true,
        prof: p,
        step: +L.step || 600,
        fix: free ? 'free' : L.fix || (p.kind === 'furring' ? 'brackets' : 'free'),
        bstep: +L.bstep || 800,
        // brackets / direct hangers to the base wall: kind, vertical step, every n-th stud
        brk: free ? 'none' : brk,
        // a build-up that works as a partition: `free` — its gap to the base in the type, mm; `brkHang` — the hanger
        // of the places where the gap of a levelling build-up gets small enough to hang the frame (gklWall)
        ...(free ? { free: free.gap, brkHang: brk === 'vibro' ? 'vibro' : 'direct' } : {}),
        bz: +L.bz || +L.bstep || 1000,
        bn: Math.max(1, +L.bn || 1),
        ins,
        insTh: iTh
      });
      frames.push({ p, step: +L.step || 600, fixed: layers[layers.length - 1].brk !== 'none' });
      mass += (p.kgm * 1000) / (+L.step || 600) + p.kgm * 0.7 + (ins ? (ins.rho * iTh) / 1000 : 0);
    } else if (L.k === 'ins') {
      const i = IN[L.i] || IN.mw37;
      layers.push({ m: i.n, th: +L.th || 50, cls: 'ins', insu: i });
      mass += (i.rho * (+L.th || 50)) / 1000;
    } else if (L.k === 'air') {
      layers.push({ m: L.n || 'Воздушный зазор', th: +L.th || 0, cls: 'air' });
    } else {
      const th = +L.th || 0;
      layers.push({ m: L.m || 'Кладка (обобщённо)', th, cls: (MATS[L.m] || {}).cls || 'block' });
      mass += (th / 1000) * matRho(L.m);
    }
  }
  // boards per side of the first frame (for the max height)
  const fi = layers.findIndex(l => l.frame),
    li = layers.length - 1 - [...layers].reverse().findIndex(l => l.frame);
  const nA = fi < 0 ? 0 : layers.slice(0, fi).filter(l => l.cls === 'gkl').length,
    nB = fi < 0 ? 0 : layers.slice(li + 1).filter(l => l.cls === 'gkl').length;
  const f0 = frames[0];
  // a frame fixed to the base wall with brackets has no free-span height limit
  const maxHs = frames
    .filter(f => !f.fixed)
    .map(f => frameMaxH(f.p, f.step, Math.max(nA, nB), frames.length))
    .filter(v => v != null);
  const lin = fi >= 0 && (nA === 0 || nB === 0);
  const info = {
    sys: f0 ? 'custom' : null,
    custom: true,
    prof: f0 ? f0.p.depth : null,
    profName: f0 ? f0.p.n : null,
    step: f0 ? f0.step : 600,
    frames: frames.length,
    // a lining whose back is a foreign base wall (no finish of the side Б). A composite wall («основа + нарост», ws2) has
    // its own masonry: its side Б is a real face with a finish
    lin:
      lin &&
      layers.slice(li + 1).some(l => l.cls !== 'gkl' && l.cls !== 'air' && l.cls !== 'ins') &&
      !layers.some(l => MASONRY.has(l.cls)),
    comp: fi >= 0 && layers.some(l => !l.frame && MASONRY.has(l.cls)),
    maxH: maxHs.length ? Math.min(...maxHs) : null,
    approxH: true,
    furring: !!(f0 && f0.p.kind === 'furring'),
    mass: Math.round(mass)
  };
  // a soundproofing system of the manufacturer (data of sound-systems.js): the rating is the document's, only for the unedited stack
  const snd = sndWallSys(t);
  if (snd) {
    info.snd = snd;
    info.Rw = snd.Rw;
  }
  return { layers, info };
}
/* ---------- composite wall: a base (masonry) + a build-up («нарост») on a frame, ws2 ---------- */
/** The short word of a board for the name of a build-up: «ГКЛ», «ГКЛВ», «ГВЛ», «Аквапанель». */
const boardWord = b =>
  (b &&
    (b.sheet ||
      String(b.n || '')
        .replace(/^Кнауф\s+/, '')
        .split(/[\s(]/)[0])) ||
  'на каркасе';
/**
 * The largest gap between the frame of a build-up and its base at which the frame is still fixed to the base, mm.
 * Rule of the owner (2026-12-19, «База знаний Контур/00 Правила владельца/Стены как в Revit и названия по толщине —
 * правило владельца.md»): «Если зазор выше 120 мм, мы уже не крепим к стене, там дальше уже работает как
 * перегородка и связки — стены, пол и потолок — достаточно».
 */
export const BUILDUP_FREE_GAP = 120;
/**
 * Does the frame of a build-up with this gap to the base work as a partition: not fixed to the base (no hangers, no
 * brackets), a stud frame held by the floor, the ceiling and the adjoining walls.
 * @param {number} gap mm, from the frame to the base
 * @returns {boolean}
 */
export const buildupFree = gap => gap > BUILDUP_FREE_GAP + 0.05;
/**
 * The fixing of the frame of a build-up to its base by the gap between them: the direct hanger up to
 * BUILDUP_FREE_GAP; no gap — the profile lies on the base; a larger gap — nothing either: the frame works as a
 * partition (buildupFree).
 * @param {number} gap mm
 * @returns {string} key of BRK: 'direct' | 'none'
 */
export function buildupBrk(gap) {
  if (!(gap > 0) || buildupFree(gap)) return 'none';
  return 'direct';
}
/**
 * The stud profile of a build-up that works as a partition, when its type asks for the ceiling profile (ПП 60/27
 * cannot stand without hangers): the shallowest ПС of the catalogue whose height limit — the one of the framed
 * partitions (frameMaxH: PROFS.maxH corrected for the pitch and the boards) — holds the height of the wall and that
 * fits between the boards and the base.
 * @param {number} H height of the wall, mm
 * @param {number} step pitch of the studs, mm
 * @param {number} n boards of the build-up
 * @param {number} room mm between the back of the boards and the base (Infinity — any depth fits)
 * @returns {{id:string,p:object,maxH:number,ok:boolean}|null} ok false — no profile that fits holds the height (the
 *   deepest that fits is given); null — nothing fits
 */
export function buildupStud(H, step, n, room = Infinity) {
  const fit = Object.entries(profsAll())
    .filter(([id, p]) => p.kind === 'stud' && !/^ua/.test(id) && p.depth <= room + 0.05)
    .map(([id, p]) => ({ id, p, maxH: frameMaxH(p, step, n, 1) }))
    .filter(q => q.maxH != null)
    .sort((a, b) => a.p.depth - b.p.depth);
  if (!fit.length) return null;
  const q = fit.find(x => x.maxH >= H) || fit[fit.length - 1];
  return { ...q, ok: q.maxH >= H };
}
/**
 * One side of a composite wall read from the layers of that side, ordered from the face of the wall to the base:
 * the boards, the frame, the gap to the base.
 * @param {object[]} ls layers of a custom type (`{ k: 'board' | 'frame' | 'air' | … }`), the outer one first
 * @returns {{th:number,n:number,b:string,p:string,step:number,ins:string,insTh:number,gap:number,brk:string,bz:number,bn:number,word:string,simple:boolean}|null}
 *   th — the full thickness of the build-up, n — the number of boards, b / p / ins — keys of the catalogue, gap — the
 *   distance from the frame to the base, simple — the side is exactly «boards, frame, gap» (the form of the
 *   constructor can rebuild it); free — the gap is larger than BUILDUP_FREE_GAP: the frame is not fixed to the base
 *   and works as a partition (`brk` is 'none' whatever the layer says); fi — the index of the frame in `ls`;
 *   null — no frame on this side (no build-up)
 */
function buildupSideOf(ls) {
  const fi = ls.findIndex(l => l.k === 'frame');
  if (fi < 0) return null;
  const B = boardsAll(),
    PR = profsAll();
  const f = ls[fi],
    p = PR[f.p] || PR.ps75;
  const bds = ls.slice(0, fi),
    rest = ls.slice(fi + 1);
  const bth = l => (B[l.b] || B.gkl125).th;
  const simple =
    bds.every(l => l.k === 'board' && l.b === bds[0].b) && rest.length <= 1 && rest.every(l => l.k === 'air');
  const thOf = l => (l.k === 'board' ? bth(l) : l.k === 'frame' ? (PR[l.p] || PR.ps75).depth : +l.th || 0);
  const gap = rest.reduce((a, l) => a + thOf(l), 0);
  const b0 = bds.find(l => l.k === 'board');
  const free = buildupFree(gap);
  return {
    fi,
    free,
    th: Math.round(ls.reduce((a, l) => a + thOf(l), 0) * 10) / 10,
    n: bds.filter(l => l.k === 'board').length,
    b: b0 ? b0.b : 'gkl125',
    p: PR[f.p] ? f.p : 'ps75',
    step: +f.step || 600,
    ins: f.ins || 'none',
    insTh: +f.insTh || 0,
    gap: Math.round(gap * 10) / 10,
    brk: free
      ? 'none'
      : f.brk || (p.kind === 'furring' || f.fix === 'brackets' ? (p.vib ? 'vibro' : 'direct') : 'none'),
    bz: +f.bz || +f.bstep || 1000,
    bn: Math.max(1, +f.bn || 1),
    word: boardWord(b0 ? B[b0.b] || B.gkl125 : null),
    simple
  };
}
/**
 * The base («основа») of a wall type of layers or of the constructor: its masonry / concrete layers.
 * @param {object} t wall type
 * @returns {{i0:number,i1:number}|null} indices of the first and the last masonry layer in `t.layers`; null — a Knauf
 *   system or a type without masonry
 */
export function wallBaseOf(t) {
  if (!t || (t.kind !== 'custom' && t.kind !== 'layers')) return null;
  registerLib();
  const ls = t.layers || [];
  const mas = l => (l.k === 'mat' || !l.k) && MASONRY.has((MATS[l.m] || {}).cls || 'block') && +l.th > 0;
  const i0 = ls.findIndex(mas);
  if (i0 < 0) return null;
  let i1 = i0;
  ls.forEach((l, i) => {
    if (mas(l)) i1 = i;
  });
  return { i0, i1 };
}
/**
 * A composite wall type read from its layers: a base of masonry / concrete and a build-up («нарост») on a frame on
 * the side А, the side Б or both (rule of the owner, ws2: «газоблок + нарост ГКЛ 200 мм»). It is an ordinary type of
 * the constructor (`kind: 'custom'`), not a kind of its own: the frame, the sheet layout and the specification are
 * the ones of the framed walls.
 * @param {object} t wall type
 * @returns {{i0:number,i1:number,a:object|null,b:object|null}|null} i0…i1 — the layers of the base (the first and the
 *   last masonry layer), a / b — the build-up of the side (buildupSideOf); null — not a composite wall
 */
export function buildupOf(t) {
  if (!t || t.kind !== 'custom') return null;
  const base = wallBaseOf(t);
  if (!base) return null;
  const ls = t.layers,
    { i0, i1 } = base;
  const a = buildupSideOf(ls.slice(0, i0)),
    b = buildupSideOf(ls.slice(i1 + 1).reverse());
  return a || b ? { i0, i1, a, b } : null;
}
/**
 * The layers of one build-up of the given full thickness, from the face of the wall to the base: `n` boards, the
 * frame, the gap that is left (th − boards − profile; a build-up thinner than its boards and profile has no gap and
 * comes out thicker). The bracket is the one that holds the gap (buildupBrk) unless given; a gap larger than
 * BUILDUP_FREE_GAP takes none (the frame works as a partition).
 * @param {{th:number,n?:number,b?:string,p?:string,step?:number,ins?:string,insTh?:number,brk?:string,bz?:number,bn?:number}} s
 * @returns {object[]} layers of a custom type
 */
function buildupSide(s) {
  const B = boardsAll(),
    PR = profsAll();
  const b = B[s.b] ? s.b : 'gkl125',
    p = PR[s.p] ? s.p : 'ps50',
    n = Math.max(1, Math.min(3, Math.round(+s.n || 1)));
  const gap = Math.max(0, Math.round((+s.th - n * B[b].th - PR[p].depth) * 10) / 10);
  const brk = buildupFree(gap) ? 'none' : s.brk && BRK[s.brk] ? s.brk : PR[p].vib ? 'vibro' : buildupBrk(gap);
  const fr = {
    k: 'frame',
    p,
    step: +s.step || 600,
    ins: s.ins || 'none',
    fix: 'free',
    brk,
    bz: +s.bz || 1000,
    bn: +s.bn || 1
  };
  if (+s.insTh > 0) fr.insTh = +s.insTh;
  const out = [];
  for (let i = 0; i < n; i++) out.push({ k: 'board', b });
  out.push(fr);
  if (gap > 0) out.push({ k: 'air', th: gap, n: 'Зазор до основы' });
  return out;
}
/**
 * Sets, changes or removes the build-up of a side of a wall type in place: the base and the other side stay. A type
 * of layers (`kind: 'layers'`: masonry with plaster) becomes a type of the constructor first; the plaster of the side
 * that gets a build-up is dropped (the frame stands against the masonry).
 * @param {object} t wall type (changed in place)
 * @param {'a'|'b'} side side А (the first layers, the outer one) or Б
 * @param {object|null} s build-up (see buildupSide); null — remove the build-up of the side
 * @returns {boolean} false — the type has no masonry base (nothing changed)
 */
export function setBuildup(t, side, s) {
  const bi = wallBaseOf(t);
  if (!bi) return false;
  let ls = t.layers;
  if (t.kind === 'layers') ls = ls.map(l => ({ k: 'mat', m: l.m, th: +l.th || 0 }));
  const { i0, i1 } = bi;
  const A = ls.slice(0, i0),
    base = ls.slice(i0, i1 + 1),
    Bs = ls.slice(i1 + 1);
  const nw = s ? buildupSide(s) : [];
  t.kind = 'custom';
  t.layers = side === 'b' ? [...A, ...base, ...nw.reverse()] : [...nw, ...base, ...Bs];
  delete t.ac;
  tcache.delete(t.id);
  return true;
}
/** A custom type from a Knauf system type (to continue editing it freely). */
export function knaufToCustom(t) {
  const ct = computeType(t);
  const bid = sh => ({ ГКЛ: 'gkl125', ГКЛВ: 'gklv125', ГКЛО: 'gklo125', ГКЛВО: 'gklvo125' })[sh] || 'gkl125';
  const pid = d => ({ 50: 'ps50', 65: 'ps65', 75: 'ps75', 100: 'ps100', 27: 'pp27' })[d] || 'ps75';
  const layers = ct.layers.map(l =>
    l.cls === 'gkl'
      ? { k: 'board', b: bid(l.sheet) }
      : l.frame
        ? {
            k: 'frame',
            p: t.sys === 'С623' ? 'pp27' : pid(ct.info.prof),
            step: t.step || 600,
            ins: t.ins ? 'mw37' : 'none'
          }
        : /клей/i.test(l.m)
          ? { k: 'mat', m: 'Клей гипсовый (Перлфикс)', th: l.th }
          : { k: 'air', th: l.th, n: l.m }
  );
  return { kind: 'custom', name: t.name + ' (конструктор)', layers, dr: t.dr, drw: t.drw };
}
export function coreOf(w) {
  const ct = computeType(typeOf(w));
  return ct.layers.reduce((a, l) => (l.th > a.th ? l : a), ct.layers[0] || { m: '', th: 0, cls: 'block' });
}
/** Framed (dry) construction: a Knauf system or a custom type with a frame layer. */
export const isFramedType = t =>
  !!(t && (t.kind === 'knauf' || (t.kind === 'custom' && (t.layers || []).some(l => l.k === 'frame'))));
export const isKnauf = w => isFramedType(typeOf(w));
export const isRC = w => coreOf(w).cls === 'conc';
export function cavityOf(w) {
  const t = typeOf(w);
  if (!isFramedType(t)) return 0;
  const ct = computeType(t);
  return ct.info.prof || 0;
}
export function sheetLayers(w, side) {
  const t = typeOf(w);
  if (!isFramedType(t)) return 0;
  if (t.kind === 'custom') {
    // boards outside the frames on the requested side (A: before the first frame, B: after the last)
    const ls = t.layers,
      fi = ls.findIndex(l => l.k === 'frame'),
      li = ls.length - 1 - [...ls].reverse().findIndex(l => l.k === 'frame');
    return (side > 0 ? ls.slice(0, fi) : ls.slice(li + 1)).filter(l => l.k === 'board').length;
  }
  const s = KN[t.sys];
  if (s.kind === 'lin') return side > 0 ? 1 : 0;
  return s.ly;
}

docDefaults.wtypes = defaultWallTypes;
/* names by the full thickness (v59.238): the types of an old project whose name was automatic get the new name; the walls do not move */
migrate.step(() => {
  for (const t of S.wtypes) {
    if (t.auto === false || t.auto === true) continue; // set by the dialog: kept
    if (
      t.kind === 'knauf' ||
      (OLD_KIT_NAMES[t.id] && t.name === OLD_KIT_NAMES[t.id]) ||
      /^Стена \d+(\.\d+)? мм$/.test(t.name || '') ||
      t.name === 'Новая стена'
    )
      t.auto = true;
  }
  syncTypeNames();
}, 11);
/* migration of older projects: every wall has a type and finishes of both sides */
migrate.step(() => {
  if (!S.wtypes.some(t => t.id === S.curWt)) S.curWt = S.wtypes[0].id;
  for (const e of S.ents)
    if (e.type === 'wall') {
      if (!e.wt || !S.wtypes.some(t => t.id === e.wt)) {
        let t = S.wtypes.find(t => t.kind === 'layers' && Math.abs(computeType(t).total - e.th) < 0.01);
        if (!t) {
          const id = 'wt_m' + Math.round(e.th * 10);
          t = S.wtypes.find(x => x.id === id);
          if (!t) {
            t = { id, name: `Стена ${fmt(e.th)} мм`, kind: 'layers', layers: [{ m: 'Кладка (обобщённо)', th: e.th }] };
            S.wtypes.push(t);
          }
        }
        e.wt = t.id;
      }
      if (!e.fa) e.fa = defFin();
      if (!e.fb) e.fb = defFin();
    }
}, 10);
