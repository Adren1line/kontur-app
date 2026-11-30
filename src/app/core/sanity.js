/**
 * core/sanity.js
 *
 * Limits of numbers and the checks of a project's shape: coordinates and sizes are bounded (no Infinity, NaN or 1e300 gets into the
 * document), and a project that is about to be loaded is checked before it replaces the open one. Pure functions, no state.
 * Used by the command line, the properties panel, the importers (DXF/IFC/JSON/catalog), the agent and restore() in core/history.js.
 */
/** Largest |coordinate| in millimetres that may be entered or imported (10 km). */
export const COORD_MAX = 1e7;
/** Largest |size| (thickness, width, height, radius…) in millimetres that a field of the properties panel accepts by default. */
export const SIZE_MAX = 1e6;
/** Largest |number| of a loaded element that is not a point: ids, colours and counters stay far below it. */
const LOAD_MAX = 1e9;

/** True for a finite number with |v| <= max. */
export const numSane = (v, max = COORD_MAX) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= max;
/** True for a point {x, y} whose coordinates are finite and within COORD_MAX. */
export const ptSane = p => !!p && typeof p === 'object' && numSane(p.x) && numSane(p.y);

/** Why an element of a loaded project cannot be used (null when it can): a non-number or out-of-range coordinate, NaN/Infinity, a missing id/type. */
export function entBad(e) {
  if (!e || typeof e !== 'object' || Array.isArray(e)) return 'не объект';
  if (typeof e.type !== 'string' || !e.type) return 'нет типа';
  if (!numSane(e.id, LOAD_MAX)) return 'нет номера';
  let nodes = 0;
  let why = null;
  const walk = (o, path, depth) => {
    if (why || depth > 7 || ++nodes > 60000) return;
    if (typeof o === 'number') {
      if (!Number.isFinite(o)) why = path + ' не число';
      else if (Math.abs(o) > LOAD_MAX) why = path + ' вне допустимых пределов';
      return;
    }
    if (!o || typeof o !== 'object') return;
    if (
      !Array.isArray(o) &&
      'x' in o &&
      'y' in o &&
      (typeof o.x !== 'number' || typeof o.y !== 'number' || o.x == null)
    ) {
      if (o.x === null || o.y === null || typeof o.x === 'string' || typeof o.y === 'string')
        return void (why = path + ': координаты не числа');
    }
    if (
      !Array.isArray(o) &&
      typeof o.x === 'number' &&
      typeof o.y === 'number' &&
      (Math.abs(o.x) > COORD_MAX || Math.abs(o.y) > COORD_MAX)
    )
      return void (why = path + ': координата за пределами ±' + COORD_MAX + ' мм');
    for (const k in o) walk(o[k], path + '.' + k, depth + 1);
  };
  walk(e, e.type + '#' + e.id, 0);
  return why;
}

/** Checks the form of a parsed project ({ents, layers, …}); returns a message in Russian or null when it is fit to be loaded. */
export function docShapeError(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return 'Это не проект Контура: нет данных проекта';
  if (!Array.isArray(o.ents)) return 'Неверный проект: список элементов («ents») должен быть массивом';
  for (let i = 0; i < o.ents.length; i++) {
    const e = o.ents[i];
    if (!e || typeof e !== 'object' || Array.isArray(e)) return `Неверный проект: элемент №${i + 1} — не объект`;
    if (typeof e.type !== 'string' || !e.type) return `Неверный проект: у элемента №${i + 1} нет типа`;
    if (typeof e.id !== 'number' || !Number.isFinite(e.id))
      return `Неверный проект: у элемента №${i + 1} нет номера (id)`;
  }
  if (!Array.isArray(o.layers)) return 'Неверный проект: список слоёв («layers») должен быть массивом';
  for (const l of o.layers)
    if (!l || typeof l !== 'object' || typeof l.name !== 'string') return 'Неверный проект: слой без имени';
  for (const k of ['wtypes', 'profiles'])
    if (o[k] != null && !Array.isArray(o[k])) return `Неверный проект: «${k}» должен быть массивом`;
  for (const k of ['elec', 'vent', 'x'])
    if (o[k] != null && (typeof o[k] !== 'object' || Array.isArray(o[k])))
      return `Неверный проект: «${k}» должен быть объектом`;
  if (o.cur != null && typeof o.cur !== 'string') return 'Неверный проект: «cur» должен быть строкой';
  if (o.nextId != null && !numSane(o.nextId, LOAD_MAX)) return 'Неверный проект: «nextId» должен быть числом';
  return null;
}

/** Removes from o.ents the elements entBad() rejects; returns [{id, type, why}] of the removed ones (o.nextId is repaired when it is missing). */
export function quarantineEnts(o) {
  const out = [];
  o.ents = o.ents.filter(e => {
    const why = entBad(e);
    if (why) out.push({ id: e && e.id, type: e && e.type, why, ent: e });
    return !why;
  });
  if (!numSane(o.nextId, LOAD_MAX)) o.nextId = o.ents.reduce((m, e) => Math.max(m, e.id), 0) + 1;
  return out;
}

