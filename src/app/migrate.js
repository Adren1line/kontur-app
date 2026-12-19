/**
 * app/migrate.js
 *
 * Upgrades older project data (fields added in later versions) when a project is loaded. The model owns only the
 * registry and the migrations of its own data; every block registers the migration of its data from its own module:
 * migrate.step(fn, order) — steps run in the order of `order` (equal orders: registration order).
 * Orders in use: 10 wall types and walls, 20 profiles, 30-31 doors / windows, 40 document extras (S.x), 41 wiring keys,
 * 50 air system colours, 60-62 furniture / door entry / devices, 70 layers of old element kinds, 89 location line of
 * composite walls, 90 wall joints.
 */
import { S, ensureLayer } from '../core/document.js';
import { XT, defaultX } from '../core/xt.js';

const steps = [];
export const migrate = {
  step(fn, order = 50) {
    steps.push({ fn, order });
    steps.sort((a, b) => a.order - b.order);
  }
};
/** Runs every registered migration (called by restore()). */
export function xMigrate() {
  for (const s of steps) s.fn();
}

migrate.step(() => {
  S.x = S.x || defaultX(1); // a project without S.x is older than the font version: it keeps the former font
  const dx = defaultX();
  for (const k of Object.keys(dx)) if (S.x[k] == null) S.x[k] = dx[k];
}, 40);
migrate.step(() => {
  for (const L of [
    ['Потолки'],
    ['Переходные элементы'],
    ['Водоснабжение'],
    ['Канализация'],
    ['Усиления'],
    ['Аннотации']
  ])
    if (!S.layers.some(l => l.name === L[0]) && S.ents.some(e => e.layer === L[0])) ensureLayer(L[0]);
}, 70);

/** Writes the defaults that the panel of an element fills in lazily (so the project file does not depend on what was looked at). */
export function settleDefaults(e) {
  const X = XT[e.type];
  if (!X || !X.panel || X.lazyDefaults) return;
  try {
    X.panel(e);
  } catch (_) {}
}
// a project is opened: every element gets its panel defaults once
migrate.step(() => {
  for (const e of S.ents) settleDefaults(e);
}, 95);
