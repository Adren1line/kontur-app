/**
 * blocks/plumbing/plumb-cat
 *
 * Categories of the plumbing fixtures (1 rough-in, 2 sewer, 3 finish, 4 equipment) and the on-screen display switches of them.
 * The category of a kind is the field `cat` of its record FIXK.<kind> (a number 1..4 or a function of the element); a kind without it
 * is a finish fixture (3). The display switches are a view state (not the document S, not in the history, not on sheets and in exports):
 * they work through hideState.pred, so the plan, the picking, the snaps and the 3D scene follow them.
 */
import { hideState } from '../../core/document.js';
import { FIXK } from './fixtures.js';

/** The categories: short caption (palette, chips), full name (hints) and the section title of the specification. */
export const PLUMB_CATS = {
  1: {
    n: 'Закладная',
    sec: 'Сантехника: закладная',
    full: 'Закладная арматура: стояки, коллекторы, инсталляции, выводы, краны, фильтры, счётчики (тип 1)',
    col: '#4a8ef0'
  },
  2: {
    n: 'Канализация',
    sec: 'Сантехника: канализационные приборы',
    full: 'Канализационные приборы: стояк, выпуски, трапы, сифоны, ревизии (тип 2)',
    col: '#a08060'
  },
  3: {
    n: 'Чистовая',
    sec: 'Сантехника: чистовая',
    full: 'Чистовая сантехника: ванна, поддон, раковина, унитаз, смесители (тип 3)',
    col: '#9aa3ad'
  },
  4: {
    n: 'Оборудование',
    sec: 'Сантехника: оборудование',
    full: 'Инженерные сантехприборы: бойлер, насос, гидроаккумулятор, водоподготовка (тип 4)',
    col: '#e8584f'
  }
};
/**
 * Families of the fixture kinds (rule of the owner, 2026-12-05: «категории не пересекаются»): a fixture is placed by the tool of its own
 * family and its «Тип» can be changed only inside the family — a riser never turns into an installation frame, a bath into a mixer.
 * A kind that is in no family is alone in its own one.
 */
const PLUMB_FAMILIES = [
  ['riserW'],
  ['riserK'],
  ['manifold'],
  ['wout', 'floorout'],
  ['wcinst'],
  ['tecemod'],
  ['fdrain'],
  ['vtrap'],
  ['wcfloor'],
  ['sink', 'ksink'],
  ['bath', 'shower'],
  ['mixer', 'mixhid', 'shsys', 'hyg'],
  ['washer', 'drycab'],
  ['towel'],
  ['boiler', 'wheater']
];
/** The kinds a fixture of the kind may be switched to (its family, the kind itself first); only the kinds that exist. */
export function plumbFamily(kind) {
  const f = PLUMB_FAMILIES.find(x => x.includes(kind)) || [kind];
  return [kind, ...f.filter(k => k !== kind && FIXK[k])];
}
/** Display state: which categories are shown (true). Not saved in the project. */
export const plumbShow = { 1: true, 2: true, 3: true, 4: true };

/** Category 1..4 of a plumbing fixture by the field `cat` of its kind (default 3); 0 for an element that is not a fixture (a pipe). */
export function plumbCat(e) {
  if (!e || e.type !== 'fix') return 0;
  const K = FIXK[e.kind];
  const c = K && K.cat != null ? (typeof K.cat === 'function' ? K.cat(e) : K.cat) : 3;
  return c >= 1 && c <= 4 ? c | 0 : 3;
}

/** Hidden by the category switches: true for a fixture of a category that is switched off. */
function plumbCatHidden(e) {
  return e.type === 'fix' && plumbShow[plumbCat(e)] === false;
}

/** Switches the display of a category on or off (the plan and 3D redraw by the caller); returns the state. */
export function plumbShowSet(cat, on) {
  plumbShow[cat] = !!on;
  hideState.pred = Object.values(plumbShow).some(v => v === false) ? plumbCatHidden : null;
  return plumbShow[cat];
}
