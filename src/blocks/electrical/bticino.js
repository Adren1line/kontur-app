/**
 * blocks/electrical/bticino
 *
 * BTicino Living Now: a block is a support frame (or a row of them) with modules clicked into it, not a row of posts 71 mm apart. The way of installation is
 * chosen in the block (`blk.inst`) and changes the support, the box, the number of modules, the plates, the specification and the hole in the wall:
 *  - 'bt' — in a box of BTicino: one support of `blk.sup` = 2, 3, 4 or 6 modules in 502E / 503E / 504E / 506L (masonry) or PB502N … PB506N (plasterboard);
 *  - 'round' — in ordinary round boxes: `blk.sup` = 1–4 supports K4702 of 2 modules each, 71 mm apart (catalogue 2025, p. 122).
 * `blk.mods` is the list of the mechanisms from left to right, blanks included, `blk.posts` — their number, so the keys, the cables and the plan read the block as
 * any other; `blk.vers` — the article of a mechanism, it also gives the width (1–3 modules). `blk.col` — the colour of the covers, `blk.fin` — the finish of the plate.
 * Everything about the articles is in `meta` of the records of the library: `mech-bt` (the mechanisms), `mech-bt-sup`, `mech-bt-frame`, `backbox-bt`.
 */
import { S } from '../../core/document.js';
import { plural } from '../../core/geom.js';
import { changed, pushUndo } from '../../core/history.js';
import { backboxRow, libModelsOf } from '../catalog/index.js';
import { DEV_OPTS } from '../commands/index.js';
import { cGrp, cR, esc, log, xRows } from '../uikit/index.js';
import { boxMarkOf, devBackbox } from './backboxes.js';
import { SERIES, SER_BT, defBlk } from './device-series.js';
import { MODK, boxChoices, keyRows, modGroup } from './devices.js';
import { switchKeys } from './wiring.js';

/** The ways of installation: [value, the name in the properties, the words of the command]. */
const BT_INST = [
  ['bt', 'В подрозетник BTicino (прямоугольный)', ['BTicino', 'Прямоугольный', 'bt']],
  ['round', 'В обычный подрозетник (круглый, винты 60 мм)', ['Обычный', 'Круглый', 'round']]
];
/** Sizes of a support by the way of installation: modules of the only one / the number of the 2-module ones. */
const SUPS = { bt: [2, 3, 4, 6], round: [1, 2, 3, 4] };
/** A module along the block and the step of the round boxes, mm. */
const MODULE = 22.5,
  PITCH = 71;
/** Modules a support block holds. */
const btCap = b => (b.inst === 'round' ? 2 : 1) * btSup(b);
/** The size of the support of a block; a value the way of installation does not have — the nearest one (the check tells about it). */
export function btSup(b) {
  const L = SUPS[b.inst] || SUPS.bt;
  return L.includes(+b.sup) ? +b.sup : L.find(n => n >= +b.sup) || L[L.length - 1];
}
/** The record of the plates (one for all of them). */
export const btPlateRec = () => libModelsOf('electrical', 'mech-bt-frame')[0] || null;
/** The support frame of a block. */
export const btSupRec = b =>
  libModelsOf('electrical', 'mech-bt-sup').find(r => r.meta.mods === (b.inst === 'round' ? 2 : btSup(b))) || null;
/** Articles of the kind k: [{ rec, a }]. */
const btArts = k =>
  libModelsOf('electrical', 'mech-bt').flatMap(rec => rec.meta.arts.filter(a => a.mod === k).map(a => ({ rec, a })));
/** The article of the mechanism i of a block: the chosen one, else the first one of its kind; null — the series has no such mechanism. */
function btMech(b, i) {
  const L = btArts(b.mods[i]),
    v = (b.vers || {})[i];
  return L.find(q => q.a.k === v) || L[0] || null;
}
/** A full article or a cover with the letter of the colour: 'K•4141' → 'KW4141'. */
const btColored = (b, art) => art.replace('•', btLetter(b));
/** The letter of the colour of the covers in an article: W, G, M. */
const btLetter = b => {
  const r = libModelsOf('electrical', 'mech-bt')[0];
  return (r && r.meta.cols[b.col]) || 'W';
};
/** The plate of a block: { art, L, H, front, fin } — the article, the outline along and across, how far its face stands out, the finish. */
export function btPlate(b) {
  const M = btPlateRec().meta,
    [art, L, front] = M.plates[b.inst === 'round' ? 'round' : 'bt'][btSup(b)],
    fin = M.fin.find(f => f.n === b.fin) || M.fin[0];
  return { art: art + fin.code, L, H: M.h, front, fin };
}
/**
 * Where the mechanisms of a block stand.
 * @param {object} b block
 * @returns {{at:{i:number, k:string, q:object|null, w:number, m:number, x:number}[], used:number, cap:number, bad:string}} at — the mechanisms: m — the first
 *   module, x — the middle along the block from its centre, mm; bad — '' or why it does not fit: 'over' (too many modules), 'split' (a wide mechanism over two
 *   supports), 'wide' (3 modules in a support of 2), 'kind' (the series has no such mechanism), 'sup' (no such support)
 */
export function btLayout(b) {
  const cap = btCap(b),
    n = btSup(b),
    rnd = b.inst === 'round',
    at = [];
  let m = 0,
    bad = SUPS[rnd ? 'round' : 'bt'].includes(+b.sup) ? '' : 'sup';
  b.mods.slice(0, Math.max(1, b.posts | 0)).forEach((k, i) => {
    const q = btMech(b, i),
      w = q ? q.a.w : 1;
    if (!q) bad = bad || 'kind';
    if (rnd && w > 2) bad = bad || 'wide';
    else if (rnd && w === 2 && m % 2) bad = bad || 'split';
    if (m + w > cap) bad = bad || 'over';
    const x = rnd
      ? (Math.floor(m / 2) - (n - 1) / 2) * PITCH + ((m % 2) + w / 2 - 1) * MODULE
      : (m + w / 2 - n / 2) * MODULE;
    at.push({ i, k, q, w, m, x });
    m += w;
  });
  return { at, used: m, cap, bad };
}
/** The keys of a block as they are bound to the lights and cables: { key id → [mechanism, number of the key] } (switchKeys). */
const keysBy = e => new Map(switchKeys(e).map(k => [k.id, [k.post - 1, k.n]]));
/**
 * Fits the list of the mechanisms to the support: blanks fill the free modules and give way to the mechanisms, a wide mechanism does not lie over two supports.
 * @param {object} b block, changed
 * @param {boolean} [grow] take a larger support when the mechanisms do not fit
 * @returns {number[]|null} the old index of every mechanism (−1 — a new blank); null — it cannot be fitted, the block is not changed
 */
function btFit(b, grow = true) {
  const items = b.mods.map((k, i) => ({ k, v: (b.vers || {})[i], i, w: (btMech(b, i) || { a: { w: 1 } }).a.w }));
  const lone = [{ k: 'blank', v: undefined, i: -1, w: 1 }];
  const rnd = b.inst === 'round',
    solid = items.filter(q => q.k !== 'blank'),
    sups = SUPS[rnd ? 'round' : 'bt'].filter(n => (grow ? n >= btSup(b) : n === btSup(b)));
  if (rnd && solid.some(q => q.w > 2)) return null;
  /** The list on `cap` modules or null: blanks before a wide one on an odd module (round boxes), blanks at the end. */
  const lay = (L, cap) => {
    const out = [];
    let m = 0;
    for (const q of L) {
      if (rnd && q.w === 2 && m % 2) (out.push(...lone), m++);
      out.push(q);
      m += q.w;
    }
    while (m < cap) (out.push(...lone), m++);
    return m === cap ? out : null;
  };
  for (const n of sups) {
    const cap = rnd ? 2 * n : n;
    let L = items.slice(),
      r = lay(L, cap);
    // the blanks go one by one from the end
    while (!r && L.some(q => q.k === 'blank')) {
      const j = L.map(q => q.k).lastIndexOf('blank');
      L = L.filter((_, i) => i !== j);
      r = lay(L, cap);
    }
    if (!r) continue;
    b.sup = n;
    b.mods = r.map(q => q.k);
    b.posts = r.length;
    b.vers = Object.fromEntries(r.map((q, i) => [i, q.v]).filter(q => q[1]));
    return r.map(q => q.i);
  }
  return null;
}
/**
 * Moves the lights and the cables bound to the keys of a block after its mechanisms.
 * @param {object} e device, already changed
 * @param {Map} was keysBy before the change
 * @param {(number|number[])[]} map for every mechanism — its old index, or [old index, the old number of its first key] (one mechanism of two keys became two)
 */
function rebind(e, was, map) {
  const now = new Map();
  for (const [id, [i, n]] of keysBy(e)) {
    const q = [].concat(map[i] ?? -1);
    now.set(`${q[0]}|${(q[1] || 1) + n - 1}`, id);
  }
  const to = key => {
    const q = was.get(String(key));
    return q && now.get(q.join('|'));
  };
  for (const o of S.ents) {
    const d = o.swk ? String(o.swk).split('|') : null;
    if (d && +d[0] === e.id && to(d[1])) o.swk = d[0] + '|' + to(d[1]);
    if (o.type === 'wire' && o.sw && o.sw.dev === e.id && to(o.sw.key)) o.sw = { dev: o.sw.dev, key: to(o.sw.key) };
  }
}
/** Fills in what a block of the series must have; what does not fit is left as it is (btIssues). */
export function btNorm(b) {
  if (!BT_INST.some(q => q[0] === b.inst)) b.inst = 'bt';
  if (!Array.isArray(b.mods) || !b.mods.length) b.mods = ['blank'];
  b.posts = Math.max(1, Math.min(b.mods.length, b.posts | 0 || b.mods.length));
  if (!(+b.sup > 0)) {
    b.sup = SUPS[b.inst][0];
    btFit(b);
  }
  const r = libModelsOf('electrical', 'mech-bt')[0],
    fin = btPlateRec().meta.fin;
  if (!r.meta.cols[b.col]) b.col = 'белый';
  if (!fin.some(f => f.n === b.fin)) b.fin = fin.some(f => f.n === b.col) ? b.col : 'белый';
  b.frameCol = btPlate(b).fin.col;
  return b;
}
/** The mechanisms a device of a kind starts with; no kind — the series has no such mechanism (a socket IP44, 32 A). */
const START = {
  sock1: ['s'],
  sock2: ['s', 's'],
  sockUSB: ['su'],
  tv: ['tv'],
  rj45: ['rj'],
  sw1: ['sw1'],
  sw2: ['sw1', 'sw1'],
  swp: ['swp'],
  swp2: ['swp', 'swp'],
  swx: ['swx'],
  dim: ['dim']
};
/** Is there a mechanism of the series for the kind of a device. */
const btHas = kind => !!START[kind];
/**
 * A new block. In a round box a lone mechanism takes its version of 2 modules (the cover over the whole support); in the box of BTicino the smallest support is the
 * one of 3 modules: a lone mechanism stands in the middle, a socket takes its cover of 3 modules.
 * @param {string} kind kind of the device
 * @param {string} inst way of installation
 */
function btNew(kind, inst) {
  const src = START[kind] || ['s'];
  const wide = (k, w) => btArts(k).find(q => q.a.w === w);
  const b = { series: SER_BT, orient: 'h', col: 'белый', fin: 'белый', inst, box: 'auto', mods: src.slice(), vers: {} };
  const vers = {};
  if (src.length === 1) {
    const q = wide(src[0], inst === 'round' ? 2 : 3);
    if (q) vers[0] = q.a.k;
    else if (inst !== 'round' && wide(src[0], 1)) b.mods = ['blank', src[0], 'blank'];
  } else if (inst !== 'round' && src.length === 2 && wide(src[0], 1)) b.mods = [src[0], 'blank', src[1]];
  b.mods.forEach((k, i) => {
    const q = btArts(k)[0];
    if (k !== 'blank') b.vers[i] = vers[i] || (q && q.a.k);
  });
  b.sup = inst === 'round' ? 1 : 3;
  b.posts = b.mods.length;
  btFit(b);
  return btNorm(b);
}
/** The block of a device just given this series (it had posts): the mechanisms go on the supports, the kinds the series has not are left for the check. */
export function btFrom(e) {
  const b = e.blk,
    was = keysBy(e);
  const two = {
      sw2: ['sw1', 'sw1'],
      swp2: ['swp', 'swp'],
      swx2: ['swx', 'swx'],
      btn2: ['btn', 'btn'],
      sw3: ['sw1', 'sw1', 'sw1']
    },
    more = { rj2: ['rj', 'rj'], tvrj: ['tv', 'rj'], rjh: ['rj', 'hdmi'] };
  const map = [];
  const mods = b.mods.slice(0, b.posts).flatMap((k, i) => {
    const L = two[k] || more[k] || [k];
    L.forEach((_, j) => map.push([i, two[k] ? j + 1 : 1]));
    return L;
  });
  Object.assign(b, { mods, posts: mods.length, vers: {}, inst: LAST.inst, sup: 0, fin: b.col });
  mods.forEach((k, i) => {
    const q = btArts(k)[0];
    if (q && k !== 'blank') b.vers[i] = q.a.k;
  });
  for (const k of ['frame', 'fcol', 'fmat', 'term']) delete b[k];
  b.sup = SUPS[b.inst].at(b.inst === 'round' ? 0 : 1);
  const fit = btFit(b);
  btNorm(b);
  remember({ ser: 'bt' });
  rebind(
    e,
    was,
    (fit || mods.map((_, i) => i)).map(i => map[i] || [-1, 1])
  );
}
/** The block of a device just given another series: the mechanisms without the blanks on 1–5 posts. */
export function btLeave(e) {
  const b = e.blk,
    was = keysBy(e);
  const L = b.mods
    .map((k, i) => ({ k, i }))
    .filter(q => q.k !== 'blank')
    .slice(0, 5);
  b.mods = L.length ? L.map(q => q.k) : ['blank'];
  b.posts = b.mods.length;
  for (const k of ['inst', 'sup', 'fin', 'vers']) delete b[k];
  b.box = 'auto';
  remember({ ser: '' });
  rebind(
    e,
    was,
    L.map(q => q.i)
  );
}

/* ---------- the choice while placing: it is kept for the next device and for the next session ---------- */
const STORE = 'kontur.elser';
/** The last choice: ser — '' (the usual series) or 'bt', inst — the way of installation. */
const LAST = { ser: '', inst: 'bt' };
try {
  Object.assign(LAST, JSON.parse(localStorage.getItem(STORE) || '{}'));
} catch (_) {
  /* no storage: the choice lives till the end of the session */
}
/** Remembers the series and the way of installation for the next device. */
function remember(o) {
  Object.assign(LAST, o);
  try {
    localStorage.setItem(STORE, JSON.stringify(LAST));
  } catch (_) {
    /* no storage */
  }
}
/**
 * The block of a device placed now or given another kind: of the series chosen last, or of the one the device has.
 * @param {string} kind kind of the device
 * @param {object} [old] the block it had
 */
export function newBlk(kind, old) {
  const bt = old ? old.series === SER_BT : LAST.ser === 'bt';
  if (!bt) return defBlk(kind);
  if (!btHas(kind)) {
    log(`У BTicino Living Now такого механизма нет — блок ${SERIES[0]}.`, true);
    return defBlk(kind);
  }
  return btNew(kind, old ? old.inst : LAST.inst);
}
/** The options «Серия» and «Установка» of the commands РОЗЕТКА and ВЫКЛЮЧАТЕЛЬ. */
const OPTS = {
  // the same in the bar over the drawing; the way of installation — when the series is BTicino
  bar: kind =>
    !btHas(kind)
      ? null
      : [
          {
            n: 'Серия',
            sel: [
              ['', SERIES[0]],
              ['bt', SER_BT]
            ],
            v: LAST.ser,
            a: v => remember({ ser: v }),
            t: 'Серия новых розеток и выключателей'
          },
          ...(LAST.ser === 'bt'
            ? [
                {
                  n: 'Установка',
                  sel: BT_INST.map(q => q.slice(0, 2)),
                  v: LAST.inst,
                  a: v => remember({ inst: v }),
                  t: 'В какой подрозетник ставится блок BTicino'
                }
              ]
            : [])
        ],
  opts: [
    {
      id: 'ser',
      kw: ['серия', 'ser'],
      title: 'Серия',
      kinds: Object.keys(START),
      list: () => [
        ['', SERIES[0], ['AtlasDesign']],
        ['bt', SER_BT, ['BTicino']]
      ],
      pick: (sel, v) => {
        remember({ ser: v });
        log(v ? `Серия: ${SER_BT}, ${btInstName(LAST.inst)}` : `Серия: ${SERIES[0]}`);
      }
    },
    {
      id: 'inst',
      kw: ['установка', 'подрозетник', 'inst'],
      title: 'Установка BTicino',
      kinds: Object.keys(START),
      list: () => BT_INST,
      pick: (sel, v) => {
        remember({ ser: 'bt', inst: v });
        log(`Серия: ${SER_BT}, ${btInstName(v)}`);
      }
    }
  ]
};
/** The way of installation in words, inside a sentence. */
const btInstName = v => (v === 'round' ? 'в обычный подрозетник' : 'в подрозетник BTicino');
for (const f of ['socket', 'switch']) DEV_OPTS[f] = OPTS;

/* ---------- properties ---------- */
/** A copy of a block with the mechanism i replaced, on the same support: does it fit. */
function tryMech(b, i, k, v) {
  const c = { ...b, mods: b.mods.slice(), vers: { ...b.vers } };
  c.mods[i] = k;
  if (v) c.vers[i] = v;
  else delete c.vers[i];
  return !!btFit(c, false);
}
/** The widest article of the kind k that fits in the place of the mechanism i: it keeps the width when it can. */
function bestArt(b, i, k) {
  const w = (btMech(b, i) || { a: { w: 1 } }).a.w,
    L = btArts(k);
  return [...L.filter(q => q.a.w === w), ...L].find(q => tryMech(b, i, k, q.a.k)) || null;
}
/** The name of an article for a list. */
const artName = (b, a) => `${btColored(b, a.art)} — ${a.name}, ${a.w} мод.`;
/** The supports a block can be given: [value, name]. */
function supChoices(b) {
  return SUPS[b.inst]
    .filter(n => btFit({ ...b, sup: n, mods: b.mods.slice(), vers: { ...b.vers } }, false))
    .map(n => {
      const c = { ...b, sup: n },
        P = btPlate(c);
      return [
        n,
        b.inst === 'round'
          ? `${n} × K4702 (${Array(n).fill(2).join('+')} мод.), рамка ${P.art}`
          : `${btSupRec(c).art} — ${n} ${plural(n, 'модуль', 'модуля', 'модулей')}, рамка ${P.art}`
      ];
    });
}
/** Records of the boxes of BTicino for the support of a block. */
const btBoxes = b => libModelsOf('electrical', 'backbox-bt').filter(r => r.meta.mods === btSup(b));
/**
 * The box of a block in the way 'bt': the chosen mark or the one for the wall.
 * @param {object} b block
 * @param {boolean} hollow a wall of plasterboard on a frame
 * @returns {object|null} record
 */
export function btBox(b, hollow) {
  const L = btBoxes(b);
  return L.find(r => r.meta.mark === b.box) || L.find(r => r.meta.wall === (hollow ? 'hollow' : 'solid')) || null;
}
/** The panel of a block of the series (blkPanel). */
export function btPanel(e) {
  const b = btNorm(e.blk),
    P = btPlate(b),
    L = btLayout(b),
    M = btPlateRec().meta,
    cols = Object.keys(libModelsOf('electrical', 'mech-bt')[0].meta.cols);
  let rows = '';
  for (const { i, k, q } of L.at) {
    const kinds = Object.entries(MODK)
      .filter(([v]) => v === k || (btArts(v).length && bestArt(b, i, v)))
      .map(([v, o]) => [v, o.n, modGroup(o)]);
    rows += xRows(e, [[`Механизм ${i + 1}`, 'blk.mods.' + i, 's', kinds]]);
    if (!q) {
      rows += cR('↳ артикул', 'нет в серии Living Now');
      continue;
    }
    // the first article stands in the list also when nothing is written in the block
    if (!(b.vers || {})[i]) b.vers = { ...b.vers, [i]: q.a.k };
    const V = btArts(k).filter(x => x === q || x.a.k === q.a.k || tryMech(b, i, k, x.a.k));
    rows += xRows(e, [['↳ артикул', 'blk.vers.' + i, 's', V.map(x => [x.a.k, artName(b, x.a)])]]);
  }
  const bx = devBackbox(e),
    boxes =
      b.inst === 'round'
        ? boxChoices()
        : [
            ['auto', 'По стене (авто)'],
            ...btBoxes(b).map(r => [r.meta.mark, r.meta.label]),
            ['none', 'Без подрозетника (накладной монтаж)']
          ];
  if (boxMarkOf(b.box) !== 'none' && !boxes.some(q => q[0] === b.box)) b.box = 'auto';
  const n = b.inst === 'round' ? btSup(b) : 1;
  return cGrp(
    'Блок BTicino: суппорт и модули',
    `${btCap(b)} мод. · ${b.orient === 'v' ? 'верт.' : 'гор.'}`,
    xRows(e, [
      ['Серия', 'blk.series', 's', SERIES.map(s => [s, s])],
      ['Установка', 'blk.inst', 's', BT_INST.map(q => q.slice(0, 2))],
      ['Суппорт', 'blk.sup', 's', supChoices(b)],
      [
        'Ориентация',
        'blk.orient',
        's',
        [
          ['h', 'горизонтально'],
          ['v', 'вертикально']
        ]
      ],
      ['Цвет клавиш', 'blk.col', 's', cols.map(c => [c, c])],
      ['Рамка', 'blk.fin', 's', M.fin.map(f => [f.n, `${f.n} (${f.mat})`, ''])]
    ]) +
      cR('Артикул рамки', `${P.art}, ${dec(b.orient === 'v' ? P.H : P.L)} × ${dec(b.orient === 'v' ? P.L : P.H)} мм`) +
      rows +
      keyRows(e) +
      xRows(e, [['Подрозетник', 'blk.box', 's', boxes]]) +
      cR('Принят', esc(bx ? bx.name.replace('Подрозетник ', '') : 'без подрозетника')) +
      (n > 1 && bx ? cR('Подрозетники', `${n} шт, сцеплены замками, шаг ${bx.meta.pitch} мм`) : '')
  );
}
/** A size with the decimal comma. */
const dec = v => String(v).replace('.', ',');
/**
 * After a `blk.*` field of a block of the series was edited (onBlockFieldSet).
 * @param {object} e device
 * @param {string} p path of the field
 * @param {*} v its value
 */
export function btOnSet(e, p, v) {
  const b = e.blk,
    was = keysBy(e);
  if (p === 'blk.inst') {
    b.box = 'auto';
    // another support: as many as the mechanisms need, without the blanks; the smallest box of BTicino for one mechanism is the one of 3 modules
    const L = b.mods.map((k, i) => ({ k, i, v: (b.vers || {})[i] })).filter(q => q.k !== 'blank');
    const src = L.length ? L : [{ k: 'blank', i: 0 }];
    const c = {
      ...b,
      mods: src.map(q => q.k),
      vers: Object.fromEntries(src.map((q, i) => [i, q.v]).filter(q => q[1]))
    };
    // the versions follow the support: a lone mechanism fills it, more of them take one module each where they can
    c.mods.forEach((k, i) => {
      const w = v === 'round' ? (c.mods.length === 1 ? 2 : 1) : k === 's' && c.mods.length === 1 ? 3 : 1;
      const cur = btMech(c, i),
        same = cur && btArts(k).filter(x => family(x.a) === family(cur.a));
      const q = same && (same.find(x => x.a.w === w) || (cur.a.w > 2 && same.find(x => x.a.w === 2)));
      if (q) c.vers[i] = q.a.k;
    });
    c.sup = v === 'round' ? 1 : 3;
    const lone = v === 'bt' && c.mods.length === 1 && (btMech(c, 0) || { a: { w: 1 } }).a.w === 1;
    if (lone) {
      c.mods = ['blank', c.mods[0], 'blank'];
      c.vers = c.vers[0] ? { 1: c.vers[0] } : {};
    }
    const f = btFit(c);
    if (f) {
      Object.assign(b, { mods: c.mods, vers: c.vers, posts: c.posts, sup: c.sup });
      rebind(
        e,
        was,
        f.map(j => (j < 0 ? -1 : lone ? (j === 1 ? src[0].i : -1) : src[j].i))
      );
    } else log('Механизмы не помещаются в суппорты на 2 модуля — см. замечание проверки.', true);
    remember({ ser: 'bt', inst: v });
  } else if (p === 'blk.sup') {
    b.sup = +v;
    refit(e, was, false);
    b.box = 'auto';
  } else if (p.startsWith('blk.mods.')) {
    const i = +p.slice(9),
      q = bestArt({ ...b, vers: { ...b.vers } }, i, v) || btArts(v)[0];
    b.vers = { ...b.vers };
    if (q) b.vers[i] = q.a.k;
    else delete b.vers[i];
    refit(e, was, true);
  } else if (p.startsWith('blk.vers.')) refit(e, was, true);
  btNorm(b);
}
/** One mechanism in its versions of 1, 2 and 3 modules: 'K4001' and 'K4001M2A', 'K•4141' and 'K•4141-3'. */
const family = a => a.k.replace(/(M2A?|-\d)$/, '');
/** Fits a block after an edit and moves what is bound to its keys. */
function refit(e, was, grow) {
  const f = btFit(e.blk, grow);
  if (f) rebind(e, was, f);
}

/* ---------- specification and checks ---------- */
/** Rows of the specification of a block (blkSpec): the support, the plate, the mechanisms with their covers and blanks, the boxes. */
export function btSpec(e, put) {
  const b = btNorm(e.blk),
    T = 'Электроустановочные изделия (модульно)',
    P = btPlate(b),
    n = b.inst === 'round' ? btSup(b) : 1,
    sup = btSupRec(b);
  const row = (key, name, q) =>
    put(T, 'bt' + key, { name, u: 'шт' }, r => {
      r.q += q;
      r.ids.push(e.id);
    });
  const size = b.orient === 'v' ? [P.H, P.L] : [P.L, P.H];
  row(
    P.art + b.orient,
    `Рамка ${b.inst === 'round' && n > 1 ? Array(n).fill(2).join('+') : btCap(b)} мод. ${size.map(dec).join(' × ')} мм · ${SER_BT}, ${P.fin.n}, ${P.art}`,
    1
  );
  row(sup.art, `${sup.name.replace(' ' + sup.art, '')} · BTicino, ${sup.art}`, n);
  for (const { k, q } of btLayout(b).at) {
    if (!q) {
      row('?' + k, `${(MODK[k] || {}).n || k} · ${SER_BT}: нет в серии`, 1);
      continue;
    }
    const art = btColored(b, q.a.art),
      cov = q.a.cover && btColored(b, q.a.cover);
    row(art, `${q.a.name} · ${SER_BT}, ${art}`, 1);
    // the thermostat has a face of its own
    if (cov)
      row(cov, `Клавиша ${q.a.w} ${plural(q.a.w, 'модуль', 'модуля', 'модулей')} · ${SER_BT}, ${b.col}, ${cov}`, 1);
    for (const [x, m, name] of q.a.extra || []) row(x, `${name} · BTicino, ${x}`, m);
  }
  backboxRow((k, init, f) => put(T, k, init, f), devBackbox(e), n, e.id);
}
/** What does not fit in a block, in words; '' — all is well. */
function btWhy(b) {
  const L = btLayout(b);
  const names = f => [...new Set(L.at.filter(f).map(q => `«${(MODK[q.k] || { n: q.k }).n}»`))].join(', ');
  if (!L.bad) return '';
  return {
    sup: `Такого суппорта у BTicino нет (${b.sup}): ${b.inst === 'round' ? 'в обычные подрозетники — 1–4 суппорта на 2 модуля' : 'есть на 2, 3, 4 и 6 модулей'}.`,
    kind: `В серии BTicino Living Now нет механизма ${names(q => !q.q)}. Смените механизм или серию.`,
    wide: `Механизм на 3 модуля ${names(q => q.w > 2)} не ставится в обычный подрозетник: суппорт K4702 — на 2 модуля.`,
    split: `Механизм на 2 модуля ${names(q => q.w === 2 && q.m % 2)} попал на стык двух суппортов K4702.`,
    over: `Механизмы не помещаются в суппорт: занято ${L.used} мод., есть ${L.cap}.`
  }[L.bad];
}
/**
 * The remarks about a block of the series with the buttons that put it right: what cannot be put together (a project made elsewhere or edited by hand).
 * @param {object} e device
 * @param {Function} add add(element, level, text, point, acts)
 */
export function btIssues(e, add) {
  const b = btNorm(e.blk),
    why = btWhy(b);
  if (!why) return;
  const acts = [];
  const offer = (l, t, mk) => {
    const c = JSON.parse(JSON.stringify(b));
    mk(c);
    const f = btFit(c);
    if (!f || btWhy(c)) return;
    acts.push({
      l: typeof l === 'function' ? l(c) : l,
      t,
      run: () => {
        pushUndo();
        const was = keysBy(e);
        Object.assign(e.blk, c);
        rebind(e, was, f);
        changed();
        log(`№${e.id}: ${btInstName(c.inst)}, ${btCap(c)} мод.`);
      }
    });
  };
  offer(
    c => `Подобрать суппорт на ${btCap(c)} мод.`,
    'Свободные места займут заглушки, механизмы останутся.',
    c => (c.sup = btSup(c))
  );
  if (b.inst === 'round')
    offer('Поставить в подрозетник BTicino', 'Режим установки сменится на прямоугольный подрозетник BTicino.', c =>
      Object.assign(c, { inst: 'bt', sup: 3, box: 'auto' })
    );
  if (btLayout(b).bad === 'kind')
    acts.push({
      l: `Вернуть серию ${SERIES[0]}`,
      t: 'Механизмы встанут на посты с шагом 71 мм.',
      run: () => {
        pushUndo();
        b.series = SERIES[0];
        btLeave(e);
        changed();
      }
    });
  add(e, 'warn', why, e.p, acts);
}
/** The deepest mechanism of a block: { name, back, gap } — back — the depth behind the finish, gap — the place for the wires it needs. */
export function btDeepest(b) {
  let r = null;
  for (const { q } of btLayout(b).at)
    if (q && (!r || q.a.back > r.back)) r = { name: q.a.name, back: q.a.back, gap: q.rec.meta.wireGap };
  return r;
}
