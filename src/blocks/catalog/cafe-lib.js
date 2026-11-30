/**
 * blocks/catalog/cafe-lib
 *
 * Built-in café furniture set («Кафе»): the registry of the parametric recipes (cafe-seating.js, cafe-tables.js) and the lazy
 * catalogue records made from them. Only the recipe lives in the program: a record carries its card (name, subcategory, code,
 * properties) and builds its mesh, bounding box and plan outline on the first access to meshes / bbox / hull / tris (a
 * non-enumerable accessor, so the record saved to IndexedDB or cloned stays small). The mesh is built at a fixed tessellation, so
 * it does not depend on the view quality and the cached thumbnail stays valid while CAFE_VER is the same.
 */
import { MB, meshState } from '../../core/mesh.js';
import { assetGeomInfo, normalizeAsset } from './assets.js';
import { cafeSeating } from './cafe-seating.js';
import { cafeTables } from './cafe-tables.js';

/** Version of the recipes: a thumbnail cached for another version is dropped. */
const CAFE_VER = 1;
/** Category of the set in the catalogue. */
const CAFE_CAT = 'Кафе';
/** Subcategories in the order of the catalogue and their code letters. */
export const CAFE_SUBS = [
  ['Стулья', 'СТУЛ'],
  ['Барные стулья', 'БАР'],
  ['Кресла', 'КРСЛ'],
  ['Пуфы', 'ПУФ'],
  ['Диваны и банкетки', 'ДИВ'],
  ['Столы', 'СТОЛ'],
  ['Барные и высокие столы', 'БСТЛ'],
  ['Кофейные и приставные столики', 'СТЛК'],
  ['Прочее', 'ПРЧ']
];
/** Fixed tessellation quality of the café meshes (core/mesh.js meshState.TQK). */
const CAFE_TQK = 0.7;

/** All recipes of the set, in the order of the subcategories. */
function cafeRecipes() {
  const all = [...cafeSeating(), ...cafeTables()];
  const ord = s => CAFE_SUBS.findIndex(x => x[0] === s);
  return all
    .map((r, i) => [r, i])
    .sort((a, b) => ord(a[0].sub) - ord(b[0].sub) || a[1] - b[1])
    .map(x => x[0]);
}

/** Builds the mesh of a recipe: { meshes, bbox, hull, tris } centred on the plan, standing on z = 0. */
function cafeBuild(r) {
  const q = meshState.TQK;
  meshState.TQK = CAFE_TQK;
  try {
    const mb = MB();
    r.build(mb);
    return normalizeAsset(assetGeomInfo({ meshes: mb.meshes() }));
  } finally {
    meshState.TQK = q;
  }
}

/** Installs the lazy meshes, bbox, hull and tris on the record `a` from the recipe `r` (non-enumerable, built together). */
function cafeLazy(a, r) {
  let built = null;
  for (const k of ['meshes', 'bbox', 'hull', 'tris'])
    Object.defineProperty(a, k, {
      configurable: true,
      enumerable: false,
      get() {
        if (!built) built = cafeBuild(r);
        return built[k];
      },
      set(v) {
        Object.defineProperty(a, k, { value: v, writable: true, configurable: true, enumerable: false });
      }
    });
  return a;
}

/** Re-installs the lazy geometry on a stored record of the set (after a start); a record of an older recipe version loses its thumbnail. */
export function cafeBind(a) {
  const r = cafeRecipes().find(x => x.id === a.recipe);
  if (!r) return a;
  if (a.rv !== CAFE_VER) {
    delete a.thumb;
    a.rv = CAFE_VER;
  }
  return cafeLazy(a, r);
}

/** The catalogue records of the café set (lazy geometry); ids `b_cf_<recipe>`, category «Кафе». */
export function cafeAssets() {
  const n = new Map();
  return cafeRecipes().map(r => {
    const code = CAFE_SUBS.find(x => x[0] === r.sub)[1];
    const num = (n.get(code) || 0) + 1;
    n.set(code, num);
    const dims = `${r.w}×${r.d}×${r.h}`;
    const props = {
      Код: `КФ-${code}-${String(num).padStart(4, '0')}`,
      'Класс IFC': `IfcFurniture.${r.ifc}`,
      Подкатегория: r.sub,
      'Габариты, мм': dims,
      Материалы: r.mat,
      Установка: 'на пол'
    };
    if (r.seat) props['Высота сиденья, мм'] = r.seat;
    if (r.top) props['Высота столешницы, мм'] = r.top;
    const a = {
      id: 'b_cf_' + r.id,
      name: r.name,
      cat: CAFE_CAT,
      tags: ['кафе', ...r.tags],
      props,
      cls: { cat: CAFE_CAT, ifc: 'IfcFurniture', predef: r.ifc, sub: r.sub, code: props['Код'] },
      source: 'builtin',
      inCatalog: true,
      builtin: true,
      created: 0,
      defZ: 0,
      recipe: r.id,
      rv: CAFE_VER
    };
    return cafeLazy(a, r);
  });
}
