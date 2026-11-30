import { DEF_MODS } from './devices.js';
import { cR, xRows } from '../uikit/forms.js';

/**
 * blocks/electrical/device-series
 *
 * Wiring-device series (Schneider AtlasDesign / ArtGallery / flush): palettes, frame materials, block defaults
 * and panel rows.
 */



/* электроустановка по мотивам Schneider Electric AtlasDesign и ArtGallery:
   рамки 85×85 / 156,5×85 / 227×85 … (шаг постов 71 мм), отдельное окно на каждый пост,
   механизмы-вставки 56×56. Блок теперь центрирован на точке вставки (как и знак на плане). */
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
    карбон: '#2a2b2d'
  },
  gal: {
    белый: '#f6f6f4',
    бежевый: '#ebe2cf',
    антрацит: '#38393c',
    сталь: '#9097a0',
    шампань: '#d9c7a0',
    графит: '#4b4e53',
    латунь: '#b89a5e'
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
export const serKey = b =>
  /ArtGallery/.test(b.series) ? 'gal' : /Безрамоч/.test(b.series) ? 'flush' : b.series === SER_OWN ? 'own' : 'atlas';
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
  const pal = SER_PAL[sk === 'gal' ? 'gal' : 'atlas'];
  if (!b.col || !pal[b.col]) b.col = 'белый';
  if (!b.fmat || sk !== 'gal') b.fmat = sk === 'gal' ? b.fmat || 'plastic' : 'plastic';
  const fp = framePal(b);
  if (!b.fcol || (b.fcol !== 'как механизм' && b.fcol !== 'свой' && !fp[b.fcol])) b.fcol = 'как механизм';
  b.frameCol = b.fcol === 'свой' ? b.frameCol || '#eef0f2' : b.fcol === 'как механизм' ? pal[b.col] : fp[b.fcol];
  return b;
}
export function framePal(b) {
  const sk = serKey(b);
  if (sk === 'gal') {
    const m = GAL_FMAT[b.fmat] || GAL_FMAT.plastic;
    return m.pal || SER_PAL.gal;
  }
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
    box: 'auto'
  });
}
/* frame / insert outline sizes, as in the catalogue */
export function blkSize(b) {
  const n = Math.max(1, b.posts | 0);
  const L = Math.round((85 + 71 * (n - 1)) * 10) / 10;
  return b.orient === 'v' ? `85 × ${L} мм` : `${L} × 85 мм`;
}

/** Wiring-device series (frames + mechanisms). Old project values are mapped by LEGACY_SER. */
export const SERIES = ['Schneider AtlasDesign', 'Schneider ArtGallery', 'Безрамочная (скрытого монтажа)', SER_OWN];

/** Series-dependent rows of the block panel: mechanism colour, frame material/colour, frame size. */
export function blkSeriesRows(e) {
  const b = blkNorm(e.blk);
  const sk = serKey(b);
  const pal = Object.keys(SER_PAL[sk === 'gal' ? 'gal' : 'atlas']);
  const fp = ['как механизм', ...Object.keys(framePal(b)), 'свой'];
  return (
    xRows(
      e,
      [['Цвет механизмов', 'blk.col', 's', pal.map(c => [c, c])]].concat(
        sk === 'flush'
          ? []
          : [
              sk === 'gal'
                ? ['Материал рамки', 'blk.fmat', 's', Object.entries(GAL_FMAT).map(([k, v]) => [k, v.n])]
                : null,
              ['Цвет рамки', 'blk.fcol', 's', fp.map(c => [c, c])]
            ].filter(Boolean)
      )
    ) +
    (b.fcol === 'свой' ? xRows(e, [['Свой цвет рамки', 'blk.frameCol', 'c']]) : '') +
    cR('Габарит рамки', sk === 'flush' ? 'без рамки — вставки заподлицо со стеной' : blkSize(b)) +
    cR(
      'Серия',
      sk === 'atlas'
        ? 'AtlasDesign: мягкая скруглённая рамка ~10 мм, выпуклые клавиши'
        : sk === 'gal'
          ? 'ArtGallery: тонкая плоская рамка ~9 мм, плоские клавиши заподлицо'
          : 'скрытый монтаж под шпаклёвку'
    )
  );
}

