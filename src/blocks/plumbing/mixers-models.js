/**
 * blocks/plumbing/mixers-models
 *
 * Hansgrohe Tecturis basin mixers: the records of the catalogue of basin mixers and the placement of the manufacturer model into the mixer.
 * The records join the GROHE ones of mixers.js (category «mix»); the geometry comes from the library models (models/src/plumbing/mix),
 * the sizes are taken from the geometry of the models. The article and the price are unknown (not in the archive): «уточнить».
 */
import { libModel, libModelPut, libModelReady } from '../catalog/index.js';
import { SANLIB0 } from './sanitary-lib.js';

const TEC_NOTE = 'Артикул и цена — уточнить (в архиве модели их нет); размеры сняты с 3D-модели';
SANLIB0.push(
  {
    id: 'hansgrohe-tecturis-deck-1',
    lib: 'hansgrohe-tecturis-deck-1',
    cat: 'mix',
    brand: 'Hansgrohe',
    series: 'Tecturis',
    mount: 'deck',
    ctrl: '1',
    style: 'round',
    name: 'Hansgrohe Tecturis однорычажный на раковину, прямой излив',
    sizes: [{ k: '—', art: 'уточнить', price: 0, H: 150, spH: 90, reach: 129, n: 'прямой излив' }],
    def: '—',
    feats: ['Однорычажный, прямой излив', TEC_NOTE]
  },
  {
    id: 'hansgrohe-tecturis-deck-2',
    lib: 'hansgrohe-tecturis-deck-2',
    cat: 'mix',
    brand: 'Hansgrohe',
    series: 'Tecturis',
    mount: 'deck',
    ctrl: '1',
    style: 'round',
    name: 'Hansgrohe Tecturis однорычажный на раковину, изогнутый излив',
    sizes: [{ k: '—', art: 'уточнить', price: 0, H: 184, spH: 109, reach: 119, n: 'изогнутый излив' }],
    def: '—',
    feats: ['Однорычажный, изогнутый излив', TEC_NOTE]
  },
  {
    id: 'hansgrohe-tecturis-wall',
    lib: 'hansgrohe-tecturis-wall',
    cat: 'mix',
    brand: 'Hansgrohe',
    series: 'Tecturis',
    mount: 'wall',
    ctrl: '1',
    style: 'round',
    name: 'Hansgrohe Tecturis настенный (скрытый монтаж)',
    sizes: [{ k: '—', art: 'уточнить', price: 0, reach: 170, cc: 96, n: 'внешняя часть: излив и рычаг' }],
    def: '—',
    body: { art: 'уточнить', price: 0, n: 'Скрытая часть смесителя Hansgrohe Tecturis (артикул уточнить)' },
    feats: [
      'Вылет излива 170 мм, межосевое 96 мм',
      'Нужна скрытая часть (артикул уточнить) — закладывается до отделки',
      TEC_NOTE
    ]
  }
);

/** True when the record M of a basin mixer has a library model (Tecturis) and it is loaded. */
export function mixLibReady(M) {
  return !M || !M.lib || libModelReady(M.lib);
}
/**
 * Puts the library model of the mixer M into the mesh: map(x, y, z) places a point of the model (x across, y into the basin, z up from
 * the deck or from the axis of the wall mixer). Returns false when the mixer has no model or it is not loaded yet.
 */
export function mixLibPut(mb, M, map) {
  const m = M && M.lib ? libModel(M.lib) : null;
  if (!m) return false;
  libModelPut(mb, m, ['body'], map);
  return true;
}
