import { xMigrate } from '../app/migrate.js';
import { ceilSet, curWtSet, wtypesSet } from '../blocks/building/doc-api.js';
import { defaultProfiles } from '../blocks/building/walls/profiles.js';
import { defaultWallTypes } from '../blocks/building/walls/wall-types.js';
import { elecSet } from '../blocks/electrical/elec-api.js';
import { profilesSet } from '../blocks/finishes/profiles-api.js';
import { ventSet } from '../blocks/hvac/vent-api.js';
import { defaultElec, defaultVent } from '../blocks/routing/engineering-data.js';
import { CATS, catColor, documentState, hideReset } from '../core/document.js';
import { curSet, entsPush, entsSet, layersSet, newId, selClear, setNextId, xSet } from '../core/model-api.js';
import { defaultX } from '../core/xt.js';
import { sampleHouse } from './house.js';
import { sampleDuplex } from './studio.js';
import { sampleVilla } from './villa.js';

/**
 * samples/sample.js
 *
 * The demo project (a two-storey house, samples/studio.js) and the default layer set.
 */













/* ---- sample project ---- */
function defaultLayers() {
  return [
    ['0', '#d9dde3'],
    ...CATS.slice(0, 4),
    ['Мебель', catColor('Мебель')],
    ['Сантехника', catColor('Сантехника')],
    ['Освещение', catColor('Освещение')],
    ['Электрика', catColor('Электрика')],
    ['Вентиляция', catColor('Вентиляция')],
    ['Отопление', catColor('Отопление')],
    ['Отделка', catColor('Отделка')],
    ['Размеры', '#7fd6a5'],
    ['Текст', '#c9ced6']
  ].map(([name, color]) => ({ name, color, on: true, lock: false }));
}
/** Puts the empty document: the default layers, wall types, engineering data and settings, no elements, no levels, sheets or stages. Used by the start of the program and by «Новый чертёж». */
export function emptyDocument() {
  hideReset();
  layersSet(defaultLayers());
  curSet('Стены');
  entsSet([]);
  setNextId(1);
  selClear();
  wtypesSet(defaultWallTypes());
  elecSet(defaultElec());
  ventSet(defaultVent());
  ceilSet(2700);
  curWtSet('wt_gb');
  profilesSet(defaultProfiles());
  xSet(defaultX());
}
/** Builds a demo project: the house with the second light (default) or the two-level flat ('flat'). */
export function sample(kind) {
  // the regression tests start from their own fixture project
  if (typeof window !== 'undefined' && window.__legacySample && typeof window.__sampleFixture === 'function')
    return window.__sampleFixture();
  emptyDocument();
  const E = (layer, o) => {
    o.id = newId();
    o.layer = layer;
    entsPush(o);
    return o;
  };
  if (kind === 'villa') sampleVilla(E);
  else if (kind === 'flat') sampleDuplex(E);
  else sampleHouse(E);
  // the defaults of the fields are written once, here, as for a project that is opened (not by the first view or edit)
  xMigrate();
  documentState.undoS = [];
  documentState.redoS = [];
  documentState.newLayers.clear();
}

