/**
 * blocks/plumbing/manifold-parts
 *
 * Free assembly of the collector node (version 2 of the node record): the catalogue of parts, the part frame, the ports, the layout of the parts into the items
 * that the 3D build, the plan and the checks read, the external ports of the node, the bill of materials and the checks. A node of version 2 is a set of
 * separate parts (cfg.parts) and the explicit connections between their ports (cfg.links); nothing is joined by itself. The operations on the set are in
 * manifold-ops.js, the editor in manifold-ed.js.
 */
import { plural } from '../../core/geom.js';
import {
  asmClashBoxes,
  asmDot,
  asmFreePorts,
  asmJoint,
  asmJointOf,
  asmKey,
  asmLinkEnds,
  asmLinked,
  asmPortPos,
  asmSystem
} from '../assembly/index.js';
import { v3mul, v3sub } from './manifold-3d.js';
import { mfArmCard, mfCtrlSize, mfTeeArm } from './manifold-arm.js';
import {
  mfCabFit,
  mfCovRec,
  mfEndLen,
  mfGrpGeo,
  mfGrpRec,
  mfSplGeo,
  mfSplReach,
  mfSplRec,
  mfTeceRecs
} from './manifold-tece.js';
import {
  MFC,
  MFCTRL,
  MF_DNR,
  mfA,
  mfBoxes,
  mfHang,
  mfIsWall,
  mfLenS,
  mfNum,
  mfPipeLen,
  mfTankR,
  mfWallItem
} from './manifold.js';
import { cross3, norm3 } from './mixers.js';
import { PSYS } from './pipes.js';

/** Thread name → outer pipe diameter that fits it, mm (for the connection data of a free port). */
const MP_THRD = { '1/2″': 16, '3/4″': 20, '1″': 25, '1 1/4″': 32 };
/** Part frame: three directions in the node axes — the flow axis, the branch (side) and the top (handle). Not required to be orthogonal in migrated parts. */
const mpPt = (pt, x = 0, y = 0, z = 0) => {
  const [a, b, c] = pt.r;
  return [0, 1, 2].map(i => pt.p[i] + a[i] * x + b[i] * y + c[i] * z);
};
/** The direction of the local vector (x, y, z) of a part in the node axes. */
const mpDir = (pt, x = 0, y = 0, z = 0) => {
  const [a, b, c] = pt.r;
  return [0, 1, 2].map(i => a[i] * x + b[i] * y + c[i] * z);
};
/** Default frame for the flow axis d: [d, branch, top] — the top up (Z, or Y for a vertical axis), the branch across (top × d). */
export function mpFrame(d) {
  const a = norm3(d);
  const tp = Math.abs(a[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1];
  let br = cross3(tp, a);
  br = Math.hypot(...br) < 1e-6 ? [0, 1, 0] : norm3(br);
  return [a, br, tp];
}
/** A vector rounded to 6 digits. */
const mpRound = v => v.map(x => Math.round(x * 1e6) / 1e6);
/** Thread radius of a part (from its thread name dn), mm. */
const mpRad = pt => MF_DNR[pt.prm.dn] || 16.9;
/** A short label from a full name: the part before a bracket, comma or dash, whole words up to 22 characters, no trailing preposition. */
const mpShort = n => {
  const w = n.replace(/\s*[(,—].*$/, '').split(/\s+/);
  let out = w[0] || '';
  for (const x of w.slice(1)) {
    if ((out + ' ' + x).length > 22) break;
    out += ' ' + x;
  }
  return out.replace(/(\s+(с|и|в|на|для|под|по|из))+$/i, '').replace(/[\s/–-]+$/, '');
};

/** Thread name → its short written form for the labels. */
const MP_FR = { '1/2″': '½″', '3/4″': '¾″', '1″': '1″' };
/** Catalogue label of a TECE record: the kind and its size (the cabinet width, the group threads, the end Ø and pipe). */
function mpTeceLabel(t, r) {
  const m = r.meta || {},
    nm = r.name || '';
  if (t === 'mfcab') return 'Шкаф ' + (m.w || (nm.match(/_(\d{3,4})_/) || [])[1] || '');
  if (t === 'mfgrp')
    return 'Группа подключения ' + ((nm.match(/^\s*([\d/″"]+\s*[x×]\s*[\d/″"]+)/) || [])[1] || '').replace('x', '×');
  if (t === 'mfspl') return 'Разветвитель контуров';
  if (t === 'mfend') return `Концовка Ø${m.d || ''} ${m.pipe === 'ml' ? 'многослойн.' : 'PE-Xc'}`;
  if (t === 'mfcomb')
    return m.comb === 'single' ? `Универсальный ${m.n}` : `Коллектор ${m.n}${m.fam === 'valves' ? ' с клапанами' : ''}`;
  if (t === 'mfball')
    return `Кран ${MP_FR[m.thr] || m.thr} ${m.ball === 1 ? 'вн/вн' : m.ball === 2 ? 'вн/нар' : 'с отводом'}`;
  if (t === 'mfair') return `Воздухоотводчик ${MP_FR[m.thr] || m.thr}`;
  return '';
}

let MP_KINDS = null;
/**
 * The kinds of the parts: { id, n (name), s (short label), cat (group of the catalogue), fam (family: comp, tee3, turn, grp, pipe, bar, oend, vessel, trec,
 * cab), mfk (key of MFC for the drawing), col }. Built on the first call (MFC is filled when the module is loaded).
 */
function mpKinds() {
  if (MP_KINDS) return MP_KINDS;
  const K = {};
  const put = (id, o) => (K[id] = Object.assign({ id, s: mpShort(o.n) }, o));
  K.bar = {
    id: 'bar',
    n: 'Коллектор (гребёнка) на N выходов',
    s: 'Гребёнка',
    cat: 'Коллекторы',
    fam: 'bar',
    col: '#b8902f'
  };
  for (const [k, M] of Object.entries(MFC)) {
    if (['tgrp', 'pipe', 'elbow', 'teeturn'].includes(k)) continue;
    put(k, {
      // mo1: the catalogue names the strainer by both words the owner searches by; the bill of materials keeps the old name (MFC.filter.n)
      n: k === 'filter' ? 'Фильтр грубой очистки (сетчатый косой)' : M.n,
      cat: M.cat,
      fam: k === 'tee' || k === 'drain' ? 'tee3' : 'comp',
      mfk: k,
      col: M.col,
      friendly: M.friendly,
      hide: k === 'tank'
    });
  }
  put('elbow', { n: MFC.elbow.n, s: 'Угол 90°', cat: 'Фитинги', fam: 'turn', mfk: 'elbow', col: MFC.elbow.col });
  put('teeturn', {
    n: MFC.teeturn.n,
    s: 'Тройник-поворот',
    cat: 'Фитинги',
    fam: 'turn',
    mfk: 'teeturn',
    col: MFC.teeturn.col
  });
  put('seg', { n: MFC.pipe.n, s: 'Отрезок', cat: 'Фитинги', fam: 'comp', mfk: 'pipe', col: MFC.pipe.col });
  put('vessel', {
    n: 'Бак расширительный (на стене или сверху узла)',
    s: 'Бак',
    cat: 'Расширительные баки и гидроаккумуляторы',
    fam: 'vessel',
    col: MFC.tank.col
  });
  put('oend', {
    n: 'Выход: ниппель и конец трубы (евроконус)',
    s: 'Конец выхода',
    cat: 'Фитинги',
    fam: 'oend',
    col: '#c9a640'
  });
  put('pipe', { n: 'Труба (по точкам)', s: 'Труба', cat: 'Трубы', fam: 'pipe', col: '#9aa3ad' });
  put('grp', {
    n: MFC.tgrp.n,
    s: 'Группа TECE',
    cat: 'TECE',
    fam: 'grp',
    mfk: 'tgrp',
    col: MFC.tgrp.col,
    tece: 'mfgrp'
  });
  put('tspl', {
    n: 'Разветвитель на два контура TECE',
    s: 'Разветвитель',
    cat: 'TECE',
    fam: 'trec',
    tece: 'mfspl',
    col: '#c9a640'
  });
  put('tend', {
    n: 'Концовка разборная TECE (евроконус)',
    s: 'Концовка',
    cat: 'TECE',
    fam: 'trec',
    tece: 'mfend',
    col: '#c9a640'
  });
  put('tcomb', {
    n: 'Коллектор отопления TECE (гребёнки подачи и обратки / универсальный)',
    s: 'Коллектор TECE',
    cat: 'TECE',
    fam: 'tmod',
    tece: 'mfcomb',
    col: '#b8902f'
  });
  put('tball', { n: 'Кран шаровый TECE', s: 'Кран TECE', cat: 'TECE', fam: 'tmod', tece: 'mfball', col: '#d03030' });
  put('tair', {
    n: 'Воздухоотводчик автоматический TECE',
    s: 'Воздухоотводчик',
    cat: 'TECE',
    fam: 'tmod',
    tece: 'mfair',
    col: '#c9a640'
  });
  // the parts of the owner's archive (models with their own ports, any manufacturer), one kind per category of the catalogue
  for (const [id, type, n, col] of MFX_KINDS)
    put(id, { n, s: mpShort(n), cat: 'x', fam: 'tmod', tece: type, col, x: true });
  put('cab', { n: 'Шкаф коллекторный TECE', s: 'Шкаф', cat: 'TECE', fam: 'cab', tece: 'mfcab', col: '#d7dbe0' });
  for (const k of Object.values(K)) k.cat = mpCatOf(k.id);
  MP_KINDS = K;
  return K;
}
/** The kind record of a part (or of a kind id); an unknown kind falls back to a plain two-port component. */
export const mpKind = k =>
  mpKinds()[typeof k === 'string' ? k : k.k] || { id: 'x', n: String(k), s: '?', fam: 'comp', mfk: 'adapter' };
/** The TECE record of a part (cabinet, group, splitter, end) by its article, or the default one of the type (null without records). */
export function mpRec(pt) {
  const K = mpKind(pt);
  if (!K.tece) return null;
  if (pt.k === 'grp') return mfGrpRec({ v: pt.prm.v });
  const rs = mfTeceRecs(K.tece);
  if (K.x) {
    const xs = mpXRecs(K);
    return xs.find(r => r.id === pt.prm.mid) || xs[0] || null;
  }
  return rs.find(r => r.art === pt.prm.art) || rs.find(r => r.def) || rs[0] || null;
}
/** The kinds of the parts that come from the archive of the owner: [kind id, model type, name, colour]; their category is in MP_CAT_OF. */
const MFX_KINDS = [
  ['xcol', 'mfcol', 'Коллектор, гребёнка (модель)', '#b8902f'],
  ['xvlv', 'mfvlv', 'Кран, вентиль (модель)', '#d03030'],
  ['xfil', 'mffil', 'Фильтр (модель)', '#2a6fd0'],
  ['xrdc', 'mfrdc', 'Редуктор, манометр, термометр, клапан (модель)', '#9aa3ad'],
  ['xmtr', 'mfmtr', 'Счётчик воды (модель)', '#2a6fd0'],
  ['xpmp', 'mfpmp', 'Насос, смесительный узел (модель)', '#2f8f5f'],
  ['xtnk', 'mftnk', 'Бак расширительный, гидроаккумулятор (модель)', '#c03030'],
  ['xfit', 'mffit', 'Фитинг резьбовой (модель)', '#c9a640'],
  ['xbrk', 'mfbrk', 'Хомут, кронштейн (модель)', '#9aa3ad']
];
/** The records of the archive that belong to a kind of the catalogue. */
export const mpXRecs = K => mfTeceRecs(K.tece);
/** The categories of the catalogue of the constructor, in the order of the list. */
export const MP_CATS = [
  'Коллекторы и гребёнки',
  'Краны и вентили',
  'Защита от протечек',
  'Фильтры и водоподготовка',
  'Редукторы, манометры, термометры',
  'Счётчики',
  'Насосы и смесительные узлы',
  'Расширительные баки и гидроаккумуляторы',
  'Фитинги и переходы',
  'Трубы',
  'Шкафы и рамы',
  'Водонагреватели',
  'Слив'
];
/** The category of the catalogue by the kind id (a kind that is not listed is a fitting). */
const MP_CAT_OF = {
  bar: 0,
  tcomb: 0,
  ball: 1,
  ballbf: 1,
  ballam: 1,
  flag: 1,
  check: 1,
  balance: 1,
  tvalve: 6,
  grp: 1,
  tball: 1,
  evalve: 2,
  filter: 3,
  flush: 3,
  cart: 3,
  reducer: 4,
  safety: 4,
  gauge: 4,
  thermo: 4,
  flowm: 4,
  meter: 5,
  pump: 6,
  tank: 7,
  vessel: 7,
  sgroup: 6,
  mix3: 6,
  tmix: 6,
  pipe: 9,
  cab: 10,
  drain: 12,
  xcol: 0,
  xvlv: 1,
  xfil: 3,
  xrdc: 4,
  xmtr: 5,
  xpmp: 6,
  xtnk: 7,
  xfit: 8,
  xbrk: 10
};
/** The category name of a kind id. */
const mpCatOf = id => MP_CATS[MP_CAT_OF[id] ?? 8];
/** The manufacturer label of a kind: «TECE» for the models of the library, «Универсальные» for the parametric parts. */
const mpMfrOf = K => (K.tece && !K.x ? 'TECE' : 'Универсальные');
/** The manufacturer label of a record of the archive: the brand when it is known (it is in the name of the folder), «Универсальные» otherwise. */
const mpBrandOf = r => (!r.brand || r.brand === '—' ? 'Универсальные' : r.brand);
/** The label, the card and the size of a record of the archive in the catalogue: meta.label / card / var (the label is the name up to the first comma without them). */
function mpXInfo(r) {
  const m = r.meta || {};
  const label = m.label || r.name.replace(/,.*$/, '').replace(/\s*\(.*$/, '');
  return { label, card: m.card || '', var: m.var || label };
}
/** The name of a record of the archive for the list of the models in the property panel. */
export const mpXLabel = r => mpXInfo(r).label;
/** The article of a record of the archive for the lists: empty while it is not known. */
const mpArtOf = r => (!r.art || r.art === '—' || r.art === 'уточнить' ? '' : String(r.art));
/**
 * The parts of the catalogue for the constructor: [{ cat, items: [{ kind, prm, label, title, art, mfr, cat }] }] by the categories of MP_CATS (empty ones are left out).
 * The label is the short name without the article and the manufacturer; the full name with the article is in the title, the article is also in `art` (the search looks in all of them).
 */
export function mpCatalog() {
  const K = mpKinds(),
    by = new Map(MP_CATS.map(c => [c, []]));
  for (const k of Object.values(K))
    if (!k.hide && !k.tece && !mfArmCard(k.mfk || (k.id === 'vessel' ? 'vessel' : '')))
      by.get(k.cat).push({
        kind: k.id,
        prm: {},
        label: k.n + (k.friendly ? ' ★' : ''),
        title: k.n,
        art: '',
        mfr: mpMfrOf(k),
        cat: k.cat
      });
  const typeName = {
    mfcab: 'Шкаф',
    mfgrp: 'Группа',
    mfspl: 'Разветвитель',
    mfend: 'Концовка',
    mfcomb: 'Коллектор',
    mfball: 'Кран',
    mfair: 'Воздухоотводчик'
  };
  for (const [t, kind] of [
    ['mfcab', 'cab'],
    ['mfgrp', 'grp'],
    ['mfspl', 'tspl'],
    ['mfend', 'tend'],
    ['mfcomb', 'tcomb'],
    ['mfball', 'tball'],
    ['mfair', 'tair']
  ])
    for (const r of mfTeceRecs(t)) {
      const cat = K[kind].cat;
      by.get(cat).push({
        kind,
        prm: kind === 'grp' ? { v: r.art } : { art: r.art },
        label: mpTeceLabel(t, r) || typeName[t],
        title: `${r.name} · арт. ${r.art}`,
        art: String(r.art),
        mfr: 'TECE',
        cat
      });
    }
  // the models of the archive: every record is an item of the category of its kind (meta.label — the short name, meta.card / meta.var — the card of the series and the size in it)
  for (const k of Object.values(K).filter(x => x.x))
    for (const r of mpXRecs(k)) {
      const m = mpXInfo(r),
        art = mpArtOf(r),
        cat = by.has(r.meta && r.meta.cat) ? r.meta.cat : k.cat;
      by.get(cat).push({
        kind: k.id,
        prm: { mid: r.id },
        label: m.label,
        title: r.name + (art ? ` · арт. ${art}` : ''),
        art,
        mfr: mpBrandOf(r),
        cat,
        card: m.card,
        var: m.var
      });
    }
  // models of the same label (sizes that differ only by the article) are told apart by the name of the record
  for (const items of by.values()) {
    const n = new Map();
    for (const i of items) n.set(i.label, (n.get(i.label) || 0) + 1);
    for (const i of items)
      if (n.get(i.label) > 1 && i.art) {
        const tail = (i.title.split(' · арт.')[0].match(/(?:EK|HK|[A-Z]{2,}\b[^,]*)$/) || [])[0];
        if (tail && !i.label.includes(tail)) i.label += ' ' + tail.trim();
      }
  }
  return MP_CATS.map(cat => ({ cat, items: by.get(cat) })).filter(g => g.items.length);
}
/** The series of a catalogue item: [name of the card, label of the size in the card] or null when the item is a card of its own. */
function mpSeriesOf(i) {
  if (i.card) return [i.card, i.var || i.label];
  const n = (i.label.match(/(\d+)/) || [])[1];
  const a = String(i.art || '');
  switch (i.kind) {
    // the parametric parts are the first size of the card of their series (the models of the archive are the other sizes)
    case 'evalve':
      return ['Электрокран защиты от протечек', 'Neptun Profi, по линии узла'];
    case 'pump':
      return ['Насос циркуляционный', 'по линии узла'];
    case 'meter':
      return ['Счётчик воды', 'по линии узла'];
    case 'ball':
      return ['Кран шаровой с рычагом', 'по линии узла'];
    case 'ballbf':
      return ['Кран шаровой с «бабочкой»', 'по линии узла'];
    case 'vessel':
      return ['Бак расширительный', 'на стене или сверху узла'];
    case 'tcomb':
      return a.startsWith('3401')
        ? ['Коллектор TECE (EK) с клапанами', `${n} вых.`]
        : a.startsWith('7125')
          ? ['Коллектор TECE (EK)', `${n} вых.`]
          : ['Коллектор TECE универсальный', `${n} вых.`];
    case 'tball': {
      const m = i.label.match(/^Кран (\S+) (.+)$/);
      return m ? ['Кран шаровой TECE', `${m[1]} ${m[2]}`] : null;
    }
    case 'grp':
      return ['Группа подключения TECE', i.label.replace(/^Группа подключения\s*/, '')];
    case 'cab':
      return ['Шкаф коллекторный TECE', i.label.replace(/^Шкаф\s*/, 'Ширина ')];
    case 'tend':
      return ['Концовка TECE', i.label.replace(/^Концовка\s*/, '')];
    default:
  }
  if (/^(Воздухоотводчик|Концевая группа)/.test(i.label)) return ['Воздухоотводчик и концевая группа', i.label];
  if (/^Тройник/.test(i.label)) return ['Тройник', i.label];
  if (/^(Американка|Ниппель|Муфта|Переход)/.test(i.label)) return ['Муфты и переходы', i.label];
  if (/^(Заглушка|Выход:)/.test(i.label)) return ['Заглушка и конец выхода', i.label];
  return null;
}
/**
 * The catalogue of the constructor as cards: the sizes of one series (the 2…12 outlets of a collector, the thread of a ball valve, the width of a cabinet) are one card with the list
 * of the sizes. [{ cat, cards: [{ label, cat, variants: [{ kind, prm, label, title, art, mfr }] }] }]; a card of one variant is a part of its own.
 */
export function mpCatalogCards() {
  return mpCatalog().map(g => {
    const cards = [],
      by = new Map();
    for (const i of g.items) {
      const sr = mpSeriesOf(i);
      const v = { kind: i.kind, prm: i.prm, label: sr ? sr[1] : i.label, title: i.title, art: i.art, mfr: i.mfr };
      if (!sr) {
        cards.push({ label: i.label, cat: g.cat, variants: [v] });
        continue;
      }
      let c = by.get(sr[0]);
      if (!c) {
        c = { label: sr[0], cat: g.cat, variants: [] };
        by.set(sr[0], c);
        cards.push(c);
      }
      c.variants.push(v);
    }
    return { cat: g.cat, cards };
  });
}
/** A new part of a kind with the default parameters; o: { sys, dn, p, r, prm }. */
export function mpNew(kind, o = {}) {
  const K = mpKind(kind);
  const sys = o.sys || 'hvs';
  const dn = o.dn || '3/4″';
  let prm = { sys };
  const f = K.fam;
  if (f === 'bar') prm = { sys, n: 4, step: 50, dn: '1″', out: '1/2″' };
  else if (f === 'oend') prm = { sys, d: 16, thr: dn === '1/2″' ? '1/2″' : '3/4″', pt: 'x', tl: 28, sp: false };
  else if (f === 'pipe') prm = { sys, d: o.d || 20 };
  else if (f === 'vessel') prm = { sys, vol: 12, nip: 'up', dn };
  else if (f === 'cab') prm = { sys, art: null, door: 'open' };
  else if (f === 'trec') prm = { sys };
  else if (f === 'tmod') prm = { sys, art: null };
  else if (f === 'grp') prm = { sys, dn: '1″', v: '77381002' };
  else {
    prm = { sys, dn };
    if (kind === 'seg') prm.len = 100;
    if (kind === 'cap') prm.closed = ['b'];
    if (kind === 'reduce') prm.dn2 = dn === '3/4″' ? '1/2″' : '1/2″';
    if (kind === 'tank') prm.vol = 12;
    if (kind === 'tvalve') prm.servo = false;
  }
  Object.assign(prm, o.prm || {});
  const p = o.p ? o.p.slice() : [0, 0, 0];
  let r = o.r ? o.r.map(v => v.slice()) : mpFrame([1, 0, 0]);
  if (!o.r && (f === 'vessel' || f === 'cab'))
    r = [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1]
    ];
  else if (!o.r && f === 'bar')
    r = [
      [1, 0, 0],
      [0, 0, -1],
      [0, 1, 0]
    ];
  else if (!o.r && (f === 'oend' || f === 'trec')) r = mpFrame([0, 0, -1]);
  if (f === 'pipe') {
    const pts = (o.pts || [p, [p[0] - 100, p[1], p[2]]]).map(q => q.slice());
    return { id: mpId(), k: kind, p: pts[0].slice(), r, prm: { ...prm, pts } };
  }
  return { id: mpId(), k: kind, p, r, prm };
}
let MP_SEQ = 0;
/** A new part id: unique within the node (time + counter + random). */
export const mpId = () =>
  'p' + Date.now().toString(36) + (MP_SEQ++).toString(36) + Math.random().toString(36).slice(2, 4);

/** Length of an inline component along its axis (the elbow radius for the turn fittings, the arm of a connection group), mm. */
function mpLen(pt) {
  const K = mpKind(pt);
  const r = mpRad(pt);
  if (K.fam === 'grp') return (mfGrpGeo({ v: pt.prm.v }, pt.prm.sys) || { len: 100 }).len;
  return mfLenS({ k: K.mfk, len: pt.prm.len }, r, pt.prm.sys);
}
/** Geometry of a collector bar: { S, F (the ends), ax, od (the outlet direction), pos (the outlets on the axis), op (the outlet ports), tp (the top ports), rb, ro, mg, bw, step, n }. */
export function mpBar(pt) {
  const pr = pt.prm;
  const rb = MF_DNR[pr.dn] || 16.9,
    ro = MF_DNR[pr.out] || 10.6;
  const n = Math.max(1, Math.round(+pr.n) || 1),
    step = Math.max(36, mfNum(pr.step, 50));
  const mg = Math.max(45, rb + 30),
    bw = (n - 1) * step + 2 * mg;
  const ax = pt.r[0],
    od = pt.r[1];
  const S = mfA(pt.p, ax, -bw / 2),
    F = mfA(pt.p, ax, bw / 2);
  const pos = Array.from({ length: n }, (_, k) => mfA(S, ax, mg + k * step));
  return {
    S,
    F,
    ax,
    od,
    pos,
    rb,
    ro,
    mg,
    bw,
    step,
    n,
    op: pos.map(P => mfA(P, od, rb * 0.9 + 14)),
    tp: pos.map(P => mfA(P, od, -rb * 0.9))
  };
}
/** The wall vessel numbers of a vessel part: { R, H, ax (the body axis), nd (the nipple side), C (the centre), N (the nipple end) }. */
function mpVessel(pt) {
  const [R, H] = mfTankR(pt.prm);
  const ax = pt.r[2],
    nd = pt.prm.nip === 'down' ? v3mul(ax, -1) : ax;
  return { R, H, ax, nd, C: pt.p, N: mfA(pt.p, nd, H / 2 + 22) };
}
/** The end of the pipe of an outlet part: { E, E2 (the second end of a splitter), cv, spl }, the points where the pipes attach. */
function mpOutEnd(pt) {
  const pr = pt.prm;
  const cv = mfCovRec({ out: pr.thr }, { d: pr.d, pt: pr.pt });
  const spl = pr.sp && cv && mfSplRec();
  const tl = Math.max(10, mfNum(pr.tl, 28));
  const reach = spl ? mfSplReach(cv) : 0;
  const od = pt.r[0],
    sd = pt.r[1];
  const E0 = mfA(pt.p, od, (spl ? reach + Math.max(10, tl - 12) : tl) + Math.max(0, mfNum(pr.ext, 0)));
  const sp = mfSplGeo();
  return {
    cv,
    spl: !!spl,
    E: spl ? mfA(E0, sd, -sp.pitch / 2) : E0,
    E2: spl ? mfA(E0, sd, sp.pitch / 2) : null
  };
}
/** The ports of a part in the node axes: [{ id, p, d (outward direction), thr (thread), pd (pipe diameter), sys, closed }]. */
export function mpPorts(pt) {
  const K = mpKind(pt),
    pr = pt.prm,
    cl = new Set(pr.closed || []);
  const o = (id, p, d, x) => ({ id, p, d, thr: pr.dn, pd: MP_THRD[pr.dn], sys: pr.sys, closed: cl.has(id), ...x });
  const ax = pt.r[0];
  switch (K.fam) {
    case 'comp':
    case 'tee3': {
      const len = mpLen(pt),
        g = Math.max(0, +pr.gap || 0);
      const out = [
        o('a', mfA(pt.p, ax, -g), v3mul(ax, -1)),
        o('b', mfA(pt.p, ax, len), ax, pt.k === 'reduce' ? { thr: pr.dn2, pd: MP_THRD[pr.dn2] } : {})
      ];
      if (K.fam === 'tee3') {
        const C = mfA(pt.p, ax, len / 2),
          br = pt.r[1];
        out.push(
          o('c', mfA(C, br, mfTeeArm(mpRad(pt), MF_DNR) || mpRad(pt) + (pt.k === 'tee' ? 33 : 34)), br, { pd: 16 })
        );
      }
      return out;
    }
    case 'turn': {
      const len = mpLen(pt),
        d2 = pt.r[1];
      return [o('a', pt.p, v3mul(ax, -1)), o('b', mfA(mfA(pt.p, ax, len), d2, len), d2)];
    }
    case 'grp': {
      const G = mfGrpGeo({ v: pr.v }, pr.sys),
        tp = pt.r[2];
      const th = G && G.rec.meta ? G.rec.meta : {};
      return [
        o('a', mfA(pt.p, tp, -(G ? G.armZ : 0)), v3mul(tp, -1), { thr: th.nut || '3/4″' }),
        o('b', mfA(pt.p, ax, G ? G.len : 100), ax, { thr: th.thread || '1″' })
      ];
    }
    case 'pipe': {
      const n = pr.pts.length;
      const dA = norm3(v3sub(pr.pts[0], pr.pts[1])),
        dB = norm3(v3sub(pr.pts[n - 1], pr.pts[n - 2]));
      return [o('a', pr.pts[0], dA, { thr: null, pd: pr.d }), o('b', pr.pts[n - 1], dB, { thr: null, pd: pr.d })];
    }
    case 'bar': {
      const B = mpBar(pt);
      const out = [o('S', B.S, v3mul(B.ax, -1), { thr: pr.dn }), o('F', B.F, B.ax, { thr: pr.dn })];
      B.op.forEach((P, k) => out.push(o('o' + k, P, B.od, { thr: pr.out, pd: MP_THRD[pr.out] })));
      B.tp.forEach((P, k) => out.push(o('t' + k, P, v3mul(B.od, -1), { thr: pr.out, pd: MP_THRD[pr.out] })));
      return out;
    }
    case 'tmod': {
      // the ports of a TECE model with its own ports: the points and the directions of the record (local x, y, z of the model go along the frame of the part)
      const rec = mpRec(pt),
        m = (rec && rec.meta) || {};
      const shut = new Set(pr.closed || m.closed || []);
      return (rec ? rec.ports : []).map(q => {
        // m.tp — the thread of a port by its id (models of the archive); then the thread of the whole part, then the inlet / outlet threads of a collector
        const thr = (m.tp && m.tp[q.id]) || m.thr || (/^[sr]?[SF]$/.test(q.id) ? m.thrIn : m.thrOut) || null;
        return o(q.id, mpPt(pt, ...q.p), mpDir(pt, ...q.dir), {
          thr,
          pd: MP_THRD[thr] || q.d,
          sys: q.s || pr.sys,
          closed: shut.has(q.id)
        });
      });
    }
    case 'oend': {
      const E = mpOutEnd(pt);
      const out = [o('a', pt.p, v3mul(ax, -1), { thr: pr.thr }), o('b', E.E, ax, { thr: null, pd: pr.d })];
      if (E.E2) out.push(o('b2', E.E2, ax, { thr: null, pd: pr.d }));
      return out;
    }
    case 'vessel': {
      const V = mpVessel(pt);
      return [o('n', V.N, V.nd, { thr: pr.dn })];
    }
    case 'trec': {
      const rec = mpRec(pt),
        Z = ax,
        X = pt.r[1];
      if (pt.k === 'tspl') {
        const G = mfSplGeo();
        const L = mfA(pt.p, Z, G.leg);
        return [
          o('a', pt.p, v3mul(Z, -1), { thr: '3/4″' }),
          o('b', mfA(L, X, -G.pitch / 2), Z, { thr: '3/4″' }),
          o('c', mfA(L, X, G.pitch / 2), Z, { thr: '3/4″' })
        ];
      }
      return [
        o('a', pt.p, v3mul(Z, -1), { thr: '3/4″' }),
        o('b', mfA(pt.p, Z, mfEndLen(rec)), Z, { thr: null, pd: rec && rec.meta ? rec.meta.d : 16 })
      ];
    }
    default:
      return [];
  }
}
/** The key of a port reference { part, port } as a string. */
const mpKey = asmKey;
/** The set of the keys of the ports that are connected by a link. */
const mpLinked = asmLinked;
/** The point where a link joins: the position of the port on the part a, or null when a part or a port is missing. */
const mpPortPos = (c, ref) => asmPortPos(MP_KIT, c, ref);

/* ---- the node as a system of the core of an assembly (blocks/assembly) ---- */
/**
 * The kit of the collector node for the core of an assembly: the ports, the new part, the id and the name of a part, and what only the parts of the node have —
 * the wall place of a tank that moves with it, the link to a fixture that a copy does not keep, a TECE model that turns about its own top.
 */
export const MP_KIT = {
  ports: mpPorts,
  make: mpNew,
  id: mpId,
  name: (c, p) => `${mpKind(p).s} ${(PSYS[p.prm.sys] || PSYS.hvs).n}`,
  seed: (tp, tq) => ({ sys: tp.prm.sys, dn: tq && tq.thr ? tq.thr : undefined }),
  xf(pt, f) {
    const pr = pt.prm;
    if (pt.k === 'tank' && pr.wx != null && pr.wz != null) {
      const [R] = mfTankR(pr);
      const C = f.pt([pr.wx, (pr.wy != null ? pr.wy : 15) + R, pr.wz]);
      pr.wx = Math.round(C[0]);
      pr.wz = Math.round(C[2]);
      pr.wy = Math.max(5, Math.round(C[1] - R));
    }
  },
  onCopy(n) {
    if (n.prm.fix != null) delete n.prm.fix;
  },
  onMirror(pt) {
    if (pt.k === 'tank') delete pt.prm.wx;
  },
  // a TECE model turns about its own top (the handle of a valve stays up), the others about the axis across the port
  flipAxis: (pa, qa) => (mpKind(pa).fam === 'tmod' && Math.abs(asmDot(qa.d, pa.r[2])) < 0.2 ? pa.r[2] : null)
};
// the collector node is the first system of the core of an assembly: its kinds and its catalogue are the palette
asmSystem('mf', { n: 'Коллекторный узел', kit: MP_KIT, layer: 'Сантехника', palette: mpCatalog });
// the joints of the node: two threads are the same thread, two plain pipe ends are of one diameter
asmJoint({
  a: 'thr',
  b: 'thr',
  n: 'резьба — резьба',
  test: (a, b) => (a.size === b.size ? { st: 'ok' } : { st: 'bad', why: 'Не совпадает резьба', sa: a.size, sb: b.size })
});
asmJoint({
  a: 'pipe',
  b: 'pipe',
  n: 'труба — труба',
  test: (a, b) =>
    a.size === b.size ? { st: 'ok' } : { st: 'bad', why: 'Не совпадает диаметр', sa: 'Ø' + a.size, sb: 'Ø' + b.size }
});
/* ---- layout: parts → items ---- */
/** Items of one part for the 3D build / plan: pushes to items (and to lines for a bar); returns nothing. */
function mpPartItems(c, pt, items, lines) {
  const K = mpKind(pt),
    pr = pt.prm,
    sys = pr.sys || 'hvs';
  const base = { addr: pt.id, grp: pt.id, li: -1, sys };
  const ax = pt.r[0];
  switch (K.fam) {
    case 'comp':
    case 'tee3':
    case 'grp':
    case 'turn': {
      const r = mpRad(pt),
        len = mpLen(pt);
      const kobj = Object.assign({}, pr, { k: K.mfk, id: pt.id });
      delete kobj.closed;
      const gap = Math.max(0, +pr.gap || 0);
      const it = { ...base, kind: 'comp', k: kobj, A: pt.p, d: ax, len, r, gap, s: gap, br: pt.r[1], tp: pt.r[2] };
      if (pr.top) it.top = true;
      if (K.fam === 'turn') {
        const d2 = pt.r[1],
          corner = mfA(pt.p, ax, len);
        Object.assign(it, { turn: true, d2, corner, B: mfA(corner, d2, len) });
        delete it.tp;
      } else if (K.fam === 'grp') it.up = pt.r[2];
      else it.wall = mfIsWall(kobj);
      items.push(it);
      if (it.wall) items.push(mfWallItem(it, null, c.dy));
      return;
    }
    case 'pipe': {
      const as = pr.as;
      if (as === 'riser')
        items.push({
          ...base,
          kind: 'riser',
          pts: pr.pts,
          port: pr.pts[0],
          drop: 0,
          dd: [0, 0, 1],
          r: pr.rb || 16.9,
          bend: pr.bend || 50
        });
      else if (as === 'tail') items.push({ ...base, kind: 'tail', pts: pr.pts, r: pr.rb || 16.9, bend: pr.bend || 50 });
      else items.push({ ...base, kind: 'pipe', pts: pr.pts, d: +pr.d || 20, r: (+pr.d || 20) / 2, pi: items.length });
      return;
    }
    case 'bar': {
      const B = mpBar(pt);
      const li = lines.length;
      const tilt = Math.abs(ax[1]) < 0.35;
      items.push({
        ...base,
        li,
        kind: 'bar',
        S: B.S,
        F: B.F,
        ax,
        C: pt.p,
        bw: B.bw,
        y: pt.p[1],
        z: pt.p[2],
        cx: pt.p[0],
        r: B.rb,
        ro: B.ro,
        pos: B.pos,
        od: B.od,
        mg: B.mg,
        type: pr.ufh ? 'ufh' : c.type,
        ori: Math.abs(ax[2]) > 0.7 ? 'v' : 'h',
        dn: pr.dn,
        brk: tilt && pr.brk !== false
      });
      lines.push({
        L: { sys, dn: pr.dn, out: pr.out, id: pt.id },
        li,
        ori: Math.abs(ax[2]) > 0.7 ? 'v' : 'h',
        ax,
        S: B.S,
        F: B.F,
        C: pt.p,
        cx: pt.p[0],
        y: pt.p[1],
        z: pt.p[2],
        rb: B.rb,
        ro: B.ro,
        step: B.step,
        bw: B.bw,
        outs: [],
        ext: 0
      });
      return;
    }
    case 'oend': {
      const E = mpOutEnd(pt);
      items.push({
        ...base,
        kind: 'out',
        od: ax,
        top: pt.p,
        E: E.E,
        E2: E.E2,
        cv: E.cv,
        sp: E.spl,
        sd: pt.r[1],
        dpipe: pr.d,
        ext: 0,
        r: MF_DNR[pr.thr] || 10.6
      });
      return;
    }
    case 'vessel': {
      const V = mpVessel(pt);
      const brk = Math.abs(V.ax[2]) > 0.9 && V.C[1] - V.R < 80 && pr.brk !== false;
      items.push({ ...base, kind: 'vessel', k: pr, C: V.C, R: V.R, H: V.H, ax: V.ax, nd: V.nd, brk });
      return;
    }
    case 'trec': {
      const rec = mpRec(pt);
      items.push({ ...base, kind: 'trec', rec, p: pt.p, d: ax, br: pt.r[1] });
      return;
    }
    case 'tmod': {
      items.push({ ...base, kind: 'tmod', rec: mpRec(pt), p: pt.p, r: pt.r, pp: mpPorts(pt).map(q => q.p) });
      return;
    }
    case 'cab': {
      const rec = mpRec(pt);
      items.push({ ...base, kind: 'cab', rec, p: pt.p, door: pr.door || 'open', fb: pr.fb });
      return;
    }
    default:
  }
}
/** The layout of a node of version 2, in the shape of the old layout: { c, lines (one per bar), items, conns (external ports), xMin…yMax, outAvg }. */
export function mpLay(e) {
  const c = e.cfg;
  const items = [],
    lines = [];
  for (const pt of c.parts || []) {
    try {
      mpPartItems(c, pt, items, lines);
    } catch (err) {
      console.error('manifold part', pt && pt.k, err);
    }
  }
  const conns = mpExtPorts(e).map(q => ({
    key: 'x:' + q.part + ':' + q.port,
    p: [q.x, q.y, q.z],
    sys: q.s,
    d: q.d,
    n: q.n,
    port: true
  }));
  let xMin = Infinity,
    xMax = -Infinity,
    zMin = Infinity,
    zMax = -Infinity,
    yMax = 0;
  const grow = (p, rr = 0) => {
    xMin = Math.min(xMin, p[0] - rr);
    xMax = Math.max(xMax, p[0] + rr);
    zMin = Math.min(zMin, p[2] - rr);
    zMax = Math.max(zMax, p[2] + rr);
    yMax = Math.max(yMax, p[1] + rr);
  };
  for (const it of items) {
    if (it.kind === 'comp') {
      grow(it.A, it.r + 25);
      grow(mfA(it.A, it.d, it.len), it.r + 25);
      const h = mfHang(it.k);
      if (h && Math.abs(it.d[2]) < 0.5) grow(mfA(it.A, [0, 0, -1], h + it.r));
      if (['gauge', 'thermo', 'reducer', 'flush', 'meter', 'sgroup', 'air', 'endgrp', 'evalve'].includes(it.k.k))
        grow(mfA(it.A, Math.abs(it.d[2]) < 0.5 ? [0, 0, 1] : [0, 1, 0], it.r + 95));
    } else if (it.kind === 'bar') {
      grow(it.S, it.r + 30);
      grow(it.F, it.r + 30);
    } else if (it.kind === 'out') {
      grow(it.E, it.r);
      if (it.E2) grow(it.E2, it.r);
    } else if (it.kind === 'vessel') {
      grow(mfA(it.C, it.ax, it.H / 2), it.R);
      grow(mfA(it.C, it.ax, -it.H / 2), it.R);
    } else if (it.kind === 'wall') {
      grow([it.C[0], it.C[1], it.C[2] - it.H / 2], it.R);
      grow([it.C[0], it.C[1], it.C[2] + it.H / 2], it.R);
      (it.route || []).forEach(p => grow(p, 10));
    } else if (it.kind === 'trec') grow(it.p, 25);
    else if (it.kind === 'tmod') {
      grow(it.p, 25);
      it.pp.forEach(q => grow(q, 25));
    } else if (it.pts) it.pts.forEach(p => grow(p, (it.r || 8) + 4));
  }
  if (!isFinite(xMin)) {
    xMin = -200;
    xMax = 200;
    zMin = c.z - 300;
    zMax = c.z + 100;
    yMax = Math.max(yMax, c.dy || 90);
  }
  const ck = c.ctrl && c.ctrl.k && c.ctrl.k !== 'none' ? c.ctrl.k : null;
  if (ck) {
    const [W, H, D] = mfCtrlSize(ck);
    const wy = Math.max(0, mfNum(c.ctrl.wy, 0));
    const C = [
      mfNum(c.ctrl.wx, (isFinite(xMax) ? xMax : 0) + 90 + W / 2),
      wy + D / 2,
      mfNum(c.ctrl.wz, (isFinite(zMax) ? zMax : c.z) - H / 2)
    ];
    items.push({ addr: 'ctrl', grp: 'ctrl', kind: 'ctrl', k: c.ctrl, ck, C, W, H, D, wy, R: W / 2 });
    xMax = Math.max(xMax, C[0] + W / 2);
    xMin = Math.min(xMin, C[0] - W / 2);
    zMax = Math.max(zMax, C[2] + H / 2);
    zMin = Math.min(zMin, C[2] - H / 2);
    yMax = Math.max(yMax, C[1] + D / 2);
  }
  const bars = (c.parts || []).filter(q => q.k === 'bar');
  const outAvg = bars.length ? bars.reduce((a, q) => a + Math.max(1, +q.prm.n || 1), 0) / bars.length : 0;
  return { c, lines, items, conns, xMin, xMax, zMin, zMax, yMax, outAvg, v2: true };
}

/* ---- external ports, names ---- */
/** The name of a port for the lists of ports of the node: the inlet «ввод …», the outlet «… вых. N: потребитель», a pipe end, any other free port by its part. */
function mpPortName(c, pt, id) {
  const K = mpKind(pt),
    pr = pt.prm,
    sn = (PSYS[pr.sys] || PSYS.hvs).n;
  if (K.fam === 'pipe' && pr.as === 'riser' && id === 'a') return `ввод ${sn} ${pr.dn}`;
  if (K.fam === 'oend' && id !== 'a') {
    const no = mpOutNo(c, pt);
    return `${sn} вых. ${no}${pr.to ? ': ' + pr.to : ''}${pr.sp ? (id === 'b' ? ' (контур 1)' : ' (контур 2)') : ''}`;
  }
  if (K.fam === 'pipe') return `труба узла ${sn} Ø${pr.d}`;
  if (K.fam === 'tmod') {
    const rec = mpRec(pt),
      q = rec && rec.ports.find(x => x.id === id);
    if (q) return `${(PSYS[q.s || pr.sys] || PSYS.hvs).n}: ${q.n} (${rec.art})`;
  }
  return `${sn}: ${K.n.replace(/\s*\(.*$/, '')} (порт ${id})`;
}
/** The number of an outlet end among the ends of its system: pr.no, else the ordinal in the list of parts (from 1). */
function mpOutNo(c, pt) {
  if (pt.prm.no) return +pt.prm.no;
  const same = (c.parts || []).filter(q => q.k === 'oend' && q.prm.sys === pt.prm.sys);
  return same.indexOf(pt) + 1;
}
/**
 * The external ports of a node: its free (not connected and not blind) ports — the connections to the pipes of the building, to the generated water lines, to
 * the radiators and the floor loops: [{ s (system), d (pipe Ø), x, y, z, n (name), part, port, no (outlet number), fix (assigned fixture id) }].
 */
export function mpExtPorts(e) {
  const c = e.cfg,
    out = [];
  const lk = mpLinked(c);
  for (const pt of c.parts || []) {
    const K = mpKind(pt);
    for (const q of mpPorts(pt)) {
      if (q.closed || lk.has(mpKey(pt.id, q.id))) continue;
      const isEnd = K.fam === 'oend' && q.id !== 'a';
      out.push({
        s: q.sys || pt.prm.sys || 'hvs',
        d: pt.prm.d && (K.fam === 'oend' || K.fam === 'pipe') ? pt.prm.d : q.pd || 16,
        x: q.p[0],
        y: q.p[1],
        z: q.p[2],
        n: mpPortName(c, pt, q.id),
        part: pt.id,
        port: q.id,
        no: isEnd ? mpOutNo(c, pt) : 0,
        fix: isEnd ? pt.prm.fix : undefined
      });
    }
  }
  return out;
}
/** The component keys of the node ({k, servo, volt, nc, …}), for the electrical consumers and the power of the node. */
export function mpCompKs(c) {
  return (c.parts || [])
    .filter(p => ['comp', 'tee3', 'turn', 'grp'].includes(mpKind(p).fam))
    .map(p => ({ ...p.prm, k: mpKind(p).mfk }));
}

/* ---- bill of materials ---- */
/** The name of a position without the article («…, арт. TECE 713516» → «…»): for the tables of the constructor and of the sheet (the specification keeps the article). */
export const mpNoArt = n =>
  String(n)
    .replace(/[,\s·]*(?<![а-яё])арт\.?\s*(?:TECE\s*)?[\w-]+\s*$/i, '')
    .trim();
/** The bill of materials of a node of version 2: [[name, quantity]] by the parts (TECE articles for the TECE parts, the pipes in metres, the fittings in pieces). */
export function mpSpec(e) {
  const c = e.cfg,
    m = new Map();
  const add = (n, q = 1) => m.set(n, (m.get(n) || 0) + q);
  const nm = (k, dn) => {
    const M = MFC[k.k] || { n: k.k };
    return `${M.n}${dn ? ' ' + dn : ''}${k.k === 'tank' ? ` ${k.vol || 12} л` : ''}${(k.k === 'tvalve' || k.k === 'tvbal') && k.servo ? ` + привод M30×1,5 ${k.volt || 230} В ${k.nc || 'NC'}` : ''}`;
  };
  const tece = (r, q = 1) =>
    add(
      MFX_KINDS.some(x => x[1] === r.type)
        ? `${r.name}${r.brand && r.brand !== '—' ? ', ' + r.brand : ''}${mpArtOf(r) ? ', арт. ' + mpArtOf(r) : ''}`
        : `${r.name}, арт. TECE ${r.art}`,
      q
    );
  const grp = new Map(),
    pipes = new Map();
  const parts = c.parts || [];
  const byId = new Map(parts.map(p => [p.id, p]));
  // outlet ends: an adapter on the way from the bar to an end with a euro-cone model is replaced by the model
  const adapterEnd = new Map();
  const peer = (id, port) => {
    const l = (c.links || []).find(
      x => (x.a.part === id && x.a.port === port) || (x.b.part === id && x.b.port === port)
    );
    return l ? (l.a.part === id && l.a.port === port ? l.b : l.a) : null;
  };
  for (const oe of parts.filter(q => q.k === 'oend')) {
    let r = peer(oe.id, 'a');
    const seen = new Set();
    while (r && !seen.has(r.part)) {
      seen.add(r.part);
      const q = byId.get(r.part);
      if (!q || !['comp', 'tee3'].includes(mpKind(q).fam)) break;
      if (q.k === 'adapter') adapterEnd.set(q.id, oe);
      r = peer(q.id, 'a');
    }
  }
  const spk = pt => (pt.prm.sp && mpOutEnd(pt).cv ? 2 : 1);
  for (const pt of parts) {
    const K = mpKind(pt),
      pr = pt.prm;
    try {
      switch (K.fam) {
        case 'bar':
          add(
            `Коллектор ${PSYS[pr.sys].n} ${pr.dn} на ${Math.max(1, +pr.n || 1)} ${plural(Math.max(1, +pr.n || 1), 'выход', 'выхода', 'выходов')} ${pr.out}${pr.ufh ? ' (гребёнка ТП)' : ''}`
          );
          add('Кронштейн крепления коллектора', 2);
          break;
        case 'comp':
        case 'tee3':
        case 'turn': {
          const k = { ...pr, k: K.mfk };
          const oe = adapterEnd.get(pt.id);
          if (oe && mpOutEnd(oe).cv) tece(mpOutEnd(oe).cv, spk(oe));
          else add(nm(k, pr.dn + (pt.k === 'reduce' ? '→' + pr.dn2 : '')));
          if (mfIsWall(k)) {
            add('Кронштейн настенный для бака');
            add('Тройник подключения бака ' + pr.dn);
            add('Подводка бака (гибкая / труба), по месту');
          }
          break;
        }
        case 'grp': {
          const r = mfGrpRec({ v: pr.v });
          if (r) grp.set(r, (grp.get(r) || 0) + 1);
          else add(MFC.tgrp.n);
          break;
        }
        case 'vessel':
          add(`${MFC.tank.n} ${pr.vol || 12} л`);
          break;
        case 'oend': {
          const E = mpOutEnd(pt);
          if (E.spl) tece(mfSplRec());
          const ad = parts.some(q => adapterEnd.get(q.id) === pt);
          if (E.cv && !ad) tece(E.cv, E.spl ? 2 : 1);
          break;
        }
        case 'trec':
        case 'tmod':
        case 'cab': {
          const r = mpRec(pt);
          if (r) tece(r);
          else add(K.fam === 'cab' ? 'Шкаф коллекторный (подбор по габаритам узла)' : K.n);
          break;
        }
        case 'pipe': {
          if (pr.as) break;
          const q = mfPipeLen({ pts: pr.pts });
          const key = `${PSYS[pr.sys || 'hvs'].n} Ø${pr.d}`;
          const x = pipes.get(key) || { L: 0, el: 0 };
          x.L += q.L;
          x.el += q.el;
          pipes.set(key, x);
          break;
        }
        default:
      }
    } catch (err) {
      console.error('manifold spec', pt.k, err);
    }
  }
  for (const [k, v] of pipes) {
    add(`Труба в узле ${k}, м`, Math.round(v.L / 100) / 10);
    if (v.el) add(`Отвод / угольник 90° в узле ${k.split(' ')[1]}`, v.el);
  }
  const ck = c.ctrl && c.ctrl.k && c.ctrl.k !== 'none' ? c.ctrl.k : null;
  if (ck) {
    add(MFCTRL[ck] + (ck === 'smart' || ck === 'wc' ? `, выходы под приводы ${c.ctrl.volt || 230} В` : ''));
    if (ck === 'leak') add('Датчик протечки воды (проводной)', 3);
    if ((ck === 'smart' || ck === 'wc') && (c.ctrl.volt || '230') === '24')
      add('Трансформатор 230/24 В (если не встроен в контроллер)');
  }
  for (const [r, n] of grp) tece(r, Math.ceil(n / 2));
  return [...m];
}

/* ---- checks ---- */
/** Box of a cabinet part in the node axes: { x0, x1, z0, z1, d } or null without a record. */
export function mpCabBox(pt) {
  const r = mpRec(pt);
  if (!r || !r.meta) return null;
  return {
    x0: pt.p[0] - r.meta.w / 2,
    x1: pt.p[0] + r.meta.w / 2,
    z0: pt.p[2],
    z1: pt.p[2] + r.meta.h,
    d: r.meta.d,
    rec: r
  };
}
/**
 * Checks of the assembly of a node of version 2: an open port without a plug, a thread / DN that does not match in a link, a link whose ports do not meet,
 * a bar or an outlet outside the cabinet. Returns [{ sev ('warn' | 'info'), msg, part }]. The intersections of the parts are in mfClash.
 */
export function mpChecks(e) {
  const c = e.cfg,
    out = [];
  const parts = c.parts || [];
  const nameOf = pt => `${mpKind(pt).s} ${(PSYS[pt.prm.sys] || PSYS.hvs).n}`;
  for (const { pt, q } of asmFreePorts(MP_KIT, c)) {
    const K = mpKind(pt);
    if (K.fam === 'oend' && q.id !== 'a') continue;
    if (K.fam === 'pipe') continue;
    out.push({
      sev: 'warn',
      msg: `${nameOf(pt)}: порт «${q.id}» открыт — поставьте заглушку или соедините`,
      part: pt.id
    });
  }
  for (const { pa, pb, qa, qb } of asmLinkEnds(MP_KIT, c)) {
    // the rule of the joint (a thread to the same thread, a plain end to the same diameter) is in the registry of the core: asmJoint
    const j = asmJointOf(qa, qb);
    if (j.st === 'bad')
      out.push({
        sev: 'warn',
        msg: `${j.why} в соединении ${nameOf(pa)} — ${nameOf(pb)}: ${j.sa} и ${j.sb}`,
        part: pa.id
      });
    if (Math.hypot(...v3sub(qa.p, qb.p)) > 3)
      out.push({
        sev: 'warn',
        msg: `Порты соединения ${nameOf(pa)} — ${nameOf(pb)} не совпадают по месту`,
        part: pa.id
      });
  }
  const cab = parts.find(p => p.k === 'cab');
  if (cab) {
    const B = mpCabBox(cab);
    if (B) {
      const f = mfCabFit(mpLay(e), cab.prm.art);
      if (f && !f.fits)
        out.push({
          sev: 'info',
          msg: `Узел не помещается в шкаф TECE ${f.rec.art} (${f.rec.meta.w}×${f.rec.meta.h}, глубина ${f.rec.meta.d}): узел ${Math.round(f.nw)}×${Math.round(f.nh)}, глубина ${Math.round(f.dn)} мм`,
          part: cab.id
        });
      // one reason — one remark: the parts outside the cabinet are listed in a single message
      const outside = [];
      for (const pt of parts) {
        if (!['bar', 'oend'].includes(pt.k)) continue;
        const ps = pt.k === 'bar' ? [mpBar(pt).S, mpBar(pt).F] : [mpOutEnd(pt).E];
        if (ps.some(p => p[0] < B.x0 || p[0] > B.x1 || p[2] < B.z0 || p[2] > B.z1 || p[1] > B.d + 20)) outside.push(pt);
      }
      // a node that does not fit the cabinet is already reported above: the same reason is not repeated
      if (outside.length && !(f && !f.fits)) {
        const cnt = new Map();
        for (const pt of outside) cnt.set(nameOf(pt), (cnt.get(nameOf(pt)) || 0) + 1);
        const list = [...cnt].map(([n, k]) => (k > 1 ? `${n} ×${k}` : n)).join(', ');
        out.push({ sev: 'warn', msg: `Выходят за шкаф (${outside.length}): ${list}`, part: outside[0].id });
      }
    }
  }
  return out;
}
/** The intersections of the parts of a node of version 2 (the parts joined by a link and the pipes of the user are not counted), in the form of mfClash: [{ a, b, msg }]. */
export function mpClash(e) {
  const c = e.cfg;
  const parts = new Map((c.parts || []).map(p => [p.id, p]));
  return asmClashBoxes(mfBoxes(e), c.links, {
    // the cabinet and the pipes of the user are not checked
    skip: b => {
      const p = parts.get(b.a.split('|')[0]);
      return !p || p.k === 'cab' || (p.k === 'pipe' && !p.prm.as);
    },
    each: b =>
      b.mn[1] < -1 && !/Кронштейн/.test(b.n)
        ? { a: b.a, b: null, msg: `${b.n} заходит в стену на ${Math.round(-b.mn[1])} мм — увеличьте отступ от стены` }
        : null
  });
}
/** The checks of a node of version 2 for the project check rule: [{ sev, msg }] (empty for a node of the old format). */
export function mfNodeChecks(e) {
  return e.cfg && e.cfg.v === 2 ? mpChecks(e) : [];
}
