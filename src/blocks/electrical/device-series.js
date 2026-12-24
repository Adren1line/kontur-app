/**
 * blocks/electrical/device-series
 *
 * Wiring-device series (Schneider AtlasDesign / ArtGallery / flush): palettes, frame materials, block defaults
 * and panel rows.
 */
import { skinGet } from '../catalog/index.js';
import { cR, xRows } from '../uikit/index.js';
import { btNorm } from './bticino.js';
import { DEF_MODS } from './devices.js';
import { frameArt, frameColRow, frameDims, frameRec, frameRecs } from './frame-models.js';
import { blkMono, defVers, postMech } from './mech-models.js';

/* электроустановка Schneider Electric AtlasDesign (рамки и механизмы — модели библиотеки, 83×83 / 154×83 / 225×83 …) и ArtGallery
   (рамки 83,5×83,5 / 154,5×83,5 …, накладки 71×71 во всё окно); шаг постов 71 мм, отдельное окно на каждый пост. Блок центрирован на точке вставки (как и знак на плане). */
export function shade(hex, d) {
  const n = parseInt(String(hex).slice(1), 16);
  if (isNaN(n)) return hex;
  const f = c => Math.max(0, Math.min(255, c + Math.round(d * 2.55)));
  return '#' + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map(x => x.toString(16).padStart(2, '0')).join('');
}
const SER_PAL = {
  atlas: {
    белый: '#f4f4f2',
    бежевый: '#e9dfca',
    антрацит: '#3a3c3f',
    алюминий: '#b9bdc1',
    сталь: '#8f949a',
    мокко: '#6b5546',
    карбон: '#2a2b2d',
    жемчуг: '#dcd9d4',
    шампань: '#a39a8a',
    грифель: '#566469',
    изумруд: '#2d5560',
    аквамарин: '#0f466e',
    песочный: '#cec5b9',
    лотос: '#eceeee',
    базальт: '#3d454a'
  },
  gal: {
    белый: '#f6f6f4',
    бежевый: '#ebe2cf',
    антрацит: '#38393c',
    сталь: '#9097a0',
    шампань: '#b9ab98',
    графит: '#4b4e53',
    латунь: '#b89a5e',
    алюминий: '#c4c5c8',
    мокко: '#6f6557',
    грифель: '#566069',
    карбон: '#2c2d2f',
    аквамарин: '#2c4a68',
    песочный: '#d2bdac',
    лотос: '#efefee',
    базальт: '#424344'
  }
};
export const GAL_FMAT = {
  plastic: { n: 'пластик', pal: null },
  glass: { n: 'стекло', pal: { 'стекло белое': '#eef1f2', 'стекло чёрное': '#16181b', 'стекло серое': '#7f868c' } },
  metal: {
    n: 'металл',
    pal: { 'металл: сталь': '#a2a8ae', 'металл: латунь': '#b39456', 'металл: алюминий': '#c5c9cd' }
  },
  wood: { n: 'дерево', pal: { 'дерево: дуб': '#b98a5a', 'дерево: орех': '#6e4a2f' } }
};
const LEGACY_SER = {
  'Стандарт, белый': ['Schneider AtlasDesign', 'белый', 'plastic'],
  'Стандарт, антрацит': ['Schneider AtlasDesign', 'антрацит', 'plastic'],
  'Дизайн: стекло': ['Schneider ArtGallery', 'белый', 'glass'],
  'Дизайн: металл': ['Schneider ArtGallery', 'сталь', 'metal']
};
/** The series whose frames and mechanisms are the user's own models (core/skins.js); what has no model is drawn as AtlasDesign. */
export const SER_OWN = 'Своя серия (свои модели)';
/** BTicino Living Now: a support with modules, not posts (bticino.js). */
export const SER_BT = 'BTicino Living Now';
export const serKey = b =>
  /ArtGallery/.test(b.series)
    ? 'gal'
    : /Безрамоч/.test(b.series)
      ? 'flush'
      : b.series === SER_OWN
        ? 'own'
        : b.series === SER_BT
          ? 'bt'
          : 'atlas';
export function blkNorm(b) {
  if (!b) return b;
  const L = LEGACY_SER[b.series];
  if (L) {
    b.series = L[0];
    b.col = b.col || L[1];
    b.fmat = b.fmat || L[2];
    b.fcol = null;
  }
  if (!SERIES.includes(b.series)) b.series = SERIES[0];
  const sk = serKey(b);
  if (sk === 'bt') return btNorm(b);
  const pal = SER_PAL[sk === 'gal' ? 'gal' : 'atlas'];
  if (!b.col || !pal[b.col]) b.col = 'белый';
  if (!b.fmat || sk !== 'gal' || b.frame) b.fmat = 'plastic';
  // a frame of the maker that has no colours of the mechanisms (Nature) or not all of them (Art, Aqua) takes its own first one
  const fr = b.frame && (sk === 'atlas' || sk === 'gal') ? frameRec(b) : null;
  if (
    fr &&
    !['std', 'antique', 'air'].includes(fr.meta.key) &&
    (!b.fcol || b.fcol === 'как механизм') &&
    !frameColRow(b)
  )
    b.fcol = fr.meta.cols[0].n;
  const fp = framePal(b);
  if (!b.fcol || (b.fcol !== 'как механизм' && b.fcol !== 'свой' && !fp[b.fcol])) b.fcol = 'как механизм';
  b.frameCol = b.fcol === 'свой' ? b.frameCol || '#eef0f2' : b.fcol === 'как механизм' ? pal[b.col] : fp[b.fcol];
  return b;
}
export function framePal(b) {
  const sk = serKey(b);
  const rec = (sk === 'atlas' || sk === 'gal') && b.frame && b.frame !== 'std' ? frameRec(b) : null;
  // the colours of the mechanisms and the golden one, or the old material of the frame
  if (sk === 'gal' && !(rec && rec.meta.key !== 'std'))
    return (GAL_FMAT[b.fmat] || GAL_FMAT.plastic).pal || { ...SER_PAL.gal, золото: '#ab9a63' };
  if (rec) return Object.fromEntries(rec.meta.cols.map(c => [c.n, c.frame || c.plate]));
  return SER_PAL.atlas;
}
export const mechHex = b => SER_PAL[serKey(b) === 'gal' ? 'gal' : 'atlas'][b.col] || '#f4f4f2';
export function defBlk(kind) {
  const m = DEF_MODS[kind] || ['s'];
  return blkNorm({
    posts: m.length,
    orient: 'h',
    series: SERIES[0],
    col: 'белый',
    fmat: 'plastic',
    fcol: 'как механизм',
    frameCol: '#f4f4f2',
    mods: m.slice(),
    vers: defVers(m),
    box: 'auto'
  });
}
/* frame / insert outline sizes, as in the catalogue */
export function blkSize(b) {
  if (blkMono(b)) return Array(2).fill(postMech(b, 0).rec.meta.cover).join(' × ') + ' мм';
  const n = Math.max(1, b.posts | 0);
  const rec = serKey(b) === 'own' && skinGet('el.frame.' + n) ? null : frameRec(b);
  const [L, H] = (rec ? frameDims(rec, n) : [85 + 71 * (n - 1), 85]).map(v => String(v).replace('.', ','));
  return b.orient === 'v' ? `${H} × ${L} мм` : `${L} × ${H} мм`;
}

/** Wiring-device series (frames + mechanisms). Old project values are mapped by LEGACY_SER. */
export const SERIES = [
  'Schneider AtlasDesign',
  'Schneider ArtGallery',
  'Безрамочная (скрытого монтажа)',
  SER_OWN,
  SER_BT
];

/** What a frame of the maker has besides its name: the numbers of posts when not all five, the protection. */
const frameNote = r =>
  (r.meta.ip ? ` IP${r.meta.ip}` : '') + (r.meta.posts.length < 5 ? ` (1–${r.meta.posts.length} поста)` : '');
/** Series-dependent rows of the block panel: mechanism colour, frame material/colour, frame size. */
export function blkSeriesRows(e) {
  const b = blkNorm(e.blk);
  const sk = serKey(b);
  const pal = Object.keys(SER_PAL[sk === 'gal' ? 'gal' : 'atlas']);
  const same =
    (sk !== 'atlas' && sk !== 'gal') ||
    ['std', 'antique', 'air'].includes(b.frame || 'std') ||
    frameColRow({ ...b, fcol: 'как механизм' });
  const fp = [...(same ? ['как механизм'] : []), ...Object.keys(framePal(b)), 'свой'];
  return (
    xRows(
      e,
      [['Цвет механизмов', 'blk.col', 's', pal.map(c => [c, c])]].concat(
        sk === 'flush'
          ? []
          : [
              sk === 'atlas' || sk === 'gal'
                ? [
                    'Серия рамки',
                    'blk.frame',
                    's',
                    [
                      // an old project: the material of the frame as it was, until a frame of the maker is chosen
                      ...(b.fmat !== 'plastic' ? [['', `прежняя: ${GAL_FMAT[b.fmat].n}`]] : []),
                      ...frameRecs(sk).map(r => [r.meta.key, r.series + frameNote(r)])
                    ]
                  ]
                : null,
              ['Цвет рамки', 'blk.fcol', 's', fp.map(c => [c, c])]
            ].filter(Boolean)
      )
    ) +
    (b.fcol === 'свой' ? xRows(e, [['Свой цвет рамки', 'blk.frameCol', 'c']]) : '') +
    cR('Габарит рамки', sk === 'flush' ? 'без рамки — вставки заподлицо со стеной' : blkSize(b)) +
    ((sk === 'atlas' || sk === 'gal') && !blkMono(b) ? cR('Артикул рамки', frameArt(b) || 'нет в каталоге') : '') +
    cR(
      'Серия',
      sk === 'atlas'
        ? 'AtlasDesign: прямая плоская рамка вровень с накладками, 11,8 мм от стены'
        : sk === 'gal'
          ? 'ArtGallery: накладки 71 × 71 мм встык во всё окно рамки, рамка 12 мм от стены'
          : 'скрытый монтаж под шпаклёвку'
    )
  );
}
