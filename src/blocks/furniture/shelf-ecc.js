/**
 * blocks/furniture/shelf-ecc
 *
 * Eccentric shelf supports (task fe5) instead of the shelf pins: «Крепление полки» (cfg.shelfFix) — '' (pins Ø5, as before),
 * 'housing' (view A: an eccentric in a plastic housing Ø20 in the underside of the shelf + a pin 20 mm in the side panel),
 * 'cam' (view B: an eccentric Ø15 × 12 in the shelf + a rod 44 mm in the side panel). The models are the type `shelfsup`
 * of the library (models/src/furniture/shelfsup, tools/gen-shelf-ecc.js); the sizes of the drilling are in `meta.drill` of the
 * record, not in this file. Four supports per shelf: two at each side panel, 37 mm from the front edge (as the pins of system 32)
 * and the second one a multiple of 32 mm behind it. Only the 3D, the drilling, the bill and the check live here; the default
 * (cfg.shelfFix empty) draws and counts as before.
 * Frame of the models: see tools/gen-shelf-ecc.js (shelf models: Z out of the face, X from the edge into the interior; pin models:
 * X out of the panel plane).
 */
import { libModel, libModelPut, libModelsOf } from '../catalog/index.js';

/** Fixing of the loose shelves (cfg.shelfFix): '' — shelf pins Ø5 as before. */
export const SF_FIX = {
  '': 'полкодержатели-штыри Ø5 (как раньше)',
  housing: 'эксцентриковые в пластиковом корпусе (Ø20 + штифт 20 мм)',
  cam: 'эксцентриковые (стяжка: эксцентрик Ø15 + шток 44 мм)'
};
/** View of the model by the fixing: housing → A, cam → B. */
const SF_VIEW = { housing: 'A', cam: 'B' };
/** Distance of the first support from the front edge of the shelf, mm: the same number as the pins of the drilling (drilling.js, «pin»). */
const SF_FRONT = 37;
/** Clearance between the end of a loose shelf and the side panel in the unit, mm (the shelf box is 1 mm short on each side). */
const SF_GAP = 1;

/**
 * The fixing in force for a config: 'housing' | 'cam', or '' (pins).
 * @param {object} c casework cfg
 * @returns {string}
 */
export function sfFix(c) {
  return c && SF_VIEW[c.shelfFix] ? c.shelfFix : '';
}
/**
 * Records of the fixing from the library by data: the shelf part (`meta.kind` housing / cam) and the screw (pin / rod) of the view; null while the library has none.
 * @param {string} fix 'housing' | 'cam'
 * @returns {{sh: object, scr: object}|null}
 */
function sfRecs(fix) {
  const v = SF_VIEW[fix];
  if (!v) return null;
  const all = libModelsOf('furniture', 'shelfsup').filter(r => r.meta && r.meta.view === v);
  const sh = all.find(r => r.meta.kind === 'housing' || r.meta.kind === 'cam'),
    scr = all.find(r => r.meta.kind === 'pin' || r.meta.kind === 'rod');
  return sh && scr ? { sh, scr } : null;
}
/**
 * Places of the supports along the depth of a shelf as y from its back edge: the front one 37 mm from the front edge, the second a multiple of 32 mm behind it
 * (system 32, as the pins), at least 37 mm from the back edge.
 * @param {number} depth depth of the shelf, mm
 * @returns {number[]}
 */
export function sfYs(depth) {
  const yF = depth - SF_FRONT,
    span = Math.max(0, Math.floor((depth - 2 * SF_FRONT) / 32) * 32);
  return span >= 32 ? [yF, yF - span] : [yF, SF_FRONT];
}
/**
 * Specification rows [name, qty] of the supports for `n` shelves: the support and the screw (`q` of each, 4 per shelf by default; the bill passes the number of the pin holes
 * of the drilling); the article is «уточнить» until the owner names it.
 * @param {string} fix 'housing' | 'cam'
 * @param {number} n number of loose shelves
 * @param {number} [q] number of supports (= screws)
 * @returns {Array<[string, number]>}
 */
export function sfRows(fix, n, q = n * 4) {
  const R = sfRecs(fix);
  if (!R || !n || !q) return [];
  const a = R.sh.art || 'уточнить',
    b = R.scr.art || 'уточнить';
  return fix === 'housing'
    ? [
        [`Полкодержатель эксцентриковый в пластиковом корпусе Ø20 (корпус + эксцентрик), арт. ${a}`, q],
        [`Штифт-винт 20 мм к полкодержателю эксцентриковому (резьба 11, Ø6,3), арт. ${b}`, q]
      ]
    : [
        [`Полкодержатель эксцентриковый (стяжка): эксцентрик Ø15 × 12, арт. ${a}`, q],
        [`Шток к полкодержателю эксцентриковому 44 мм (тело 30, резьба Ø6,1 × 11), арт. ${b}`, q]
      ];
}
/**
 * The drilling of the fixing: `meta.drill` of the shelf record ({ D, depth, edge, axis, pinD, pinDepth… }), or null.
 * @param {string} fix 'housing' | 'cam'
 */
export function sfDrill(fix) {
  const R = sfRecs(fix);
  return R && R.sh.meta.drill ? R.sh.meta.drill : null;
}
/**
 * Remark of the check: the thickness of the shelf is not one the support is made for (`meta.thick`), or ''.
 * @param {string} fix 'housing' | 'cam'
 * @param {number} t thickness of the shelves, mm
 */
export function sfThickNote(fix, t) {
  const R = sfRecs(fix);
  if (!R || !R.sh.meta.thick || R.sh.meta.thick.includes(Math.round(t))) return '';
  return `Полкодержатель эксцентриковый (${SF_FIX[fix]}) рассчитан на плиту ${R.sh.meta.thick.join(' / ')} мм, полка ${t} мм: присадка не подходит.`;
}
/** libModelPut that marks the parts as hardware (the «Рентген» view keeps them solid). */
function put(mb, m, ids, map) {
  if (mb.hw) mb.hw(true);
  libModelPut(mb, m, ids, map, false);
  if (mb.hw) mb.hw(false);
}
/**
 * Puts the supports of one loose shelf into `mb`: the housing / eccentric in the underside of the shelf (4 per shelf), the screw in the side panel at the height of the axis.
 * Returns false while the models are not loaded (nothing is drawn).
 * @param {object} mb mesh builder
 * @param {number[]} b box of the shelf [x0, y0, z0, x1, y1, z1] in the coordinates of `mb`
 * @param {string} fix 'housing' | 'cam'
 * @returns {boolean}
 */
export function sfPut(mb, b, fix) {
  const R = sfRecs(fix);
  if (!R) return false;
  const ms = libModel(R.sh.id),
    mp = libModel(R.scr.id);
  const dr = R.sh.meta.drill;
  if (!ms || !mp || !dr) return false;
  const axis = dr.axis != null ? dr.axis : dr.axisOuter - 1; // axis of the screw above the underside of the shelf
  const ids = fix === 'housing' ? ['housing', 'cam'] : ['cam'],
    pid = fix === 'housing' ? ['pin'] : ['rod'];
  const z0 = b[2];
  mb.tag('Полкодержатели эксцентриковые');
  for (const y of sfYs(b[4] - b[1]).map(v => b[1] + v))
    for (const d of [1, -1]) {
      // d = +1: the support at the left end of the shelf (the interior is +x), −1: at the right end
      const xe = d > 0 ? b[0] : b[3],
        xc = xe + d * dr.edge, // centre of the hole: `edge` from the end of the shelf
        xp = xe - d * SF_GAP; // plane of the side panel
      // both maps are turns (no mirror): the shelf part looks out of the underside (−z), the screw goes along x out of the panel
      put(mb, ms, ids, (X, Y, Z) => [xc + d * X, y - d * Y, z0 - Z]);
      put(mb, mp, pid, (X, Y, Z) => [xp + d * X, y + d * Y, z0 + axis + Z]);
    }
  return true;
}
