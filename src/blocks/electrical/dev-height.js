/**
 * blocks/electrical/dev-height
 *
 * The mounting height of a device («Отметка потолка» / «Высота установки», `e.z`) and its limits. One rule for every device (socket,
 * switch, light, junction box, panel, ventilation terminal):
 * - on / under the ceiling (`DEVK[kind].mount === 'ceil'`): not above the underside of the slab over it (`slabUnder`), not below the floor;
 * - on a wall: inside the wall — not above its top;
 * - a junction box in / on the ceiling (`jboxc`): `e.z` is the plane the box is fixed to, the box hangs from it (see `jbMark`).
 * What was typed is kept in `e.z` (the panel shows it); a height that became wrong later (a slab put in over it) is held at the limit
 * when drawn (`devZEff`) and the old value comes back with the limit.
 */
import { S } from '../../core/document.js';
import { byId, slabUnder } from '../building/index.js';
import { DEVK } from '../routing/index.js';
import { log } from '../uikit/index.js';

/** The lowest mark of a junction box in the ceiling: its own height and a little more. */
const JB_LOW = 150;

/**
 * The limits of the height of a device.
 * @param {object} e device (type 'dev')
 * @returns {{lo:number,hi:number,under:number,why:string}} `lo` / `hi` — the lowest / highest height, mm (±Infinity — no limit),
 *   `under` — the underside of the slab over it, `why` — what the upper limit is («плиты» / «стены»)
 */
function devZRange(e) {
  const d = DEVK[e.kind] || {};
  const under = e.p ? slabUnder([e.p]) : S.ceil;
  if (d.mount === 'ceil') return { lo: e.kind === 'jboxc' ? JB_LOW : 0, hi: under, under, why: 'низа плиты' };
  if (d.mount === 'wall') {
    const w = e.host != null ? byId(e.host) : null;
    const top = w && w.type === 'wall' ? (+w.z || 0) + (+w.h || S.ceil) : S.ceil;
    return { lo: 0, hi: top, under, why: 'верха стены' };
  }
  return { lo: -Infinity, hi: Infinity, under, why: '' };
}
/**
 * The height a device is drawn at: the typed one held inside its limits. A device without a height (old projects) stays as it was.
 * @param {object} e device
 * @returns {number} height, mm
 */
export function devZEff(e) {
  if (e.kind === 'jboxc') return jbMark(e);
  const z = +e.z;
  if (!(z > 0)) return e.z;
  const r = devZRange(e);
  return Math.min(r.hi, Math.max(r.lo, z));
}
/**
 * The mark of a junction box in / on the ceiling: the plane it is fixed to. By default (nothing typed, or the old room height) it is the underside of
 * the slab over it; a lower typed mark is kept (the box hangs from it), a higher one is held at the slab.
 * @param {object} e box device (kind 'jboxc')
 * @returns {number} height, mm
 */
export function jbMark(e) {
  const r = devZRange(e);
  return Math.min(r.hi, Math.max(r.lo, +e.z > 0 ? +e.z : r.hi));
}
/**
 * The field «Высота установки» / «Отметка потолка» of a device (XT.dev.set): the typed value is held inside the limits of its place
 * (under the slab, inside the wall); a refused part is told in the log. Other fields are not handled here.
 * @param {object} e device
 * @param {string} k field key
 * @param {string|number} raw typed value
 * @returns {boolean} true when the field is handled
 */
export function devSetZ(e, k, raw) {
  if (k !== 'z') return false;
  // a device in the floor has no height to type: the floor covering sets it
  if ((DEVK[e.kind] || {}).mount === 'floor') return true;
  const v = typeof raw === 'string' ? parseFloat(raw.replace(',', '.')) : raw;
  if (!isFinite(v)) return true;
  const r = devZRange(e);
  let z = Math.round(v);
  if (z > r.hi) {
    z = Math.floor(r.hi);
    log(`Отметка ${Math.round(v)} мм выше ${r.why}: принята ${z} мм`, true);
  } else if (z < r.lo) {
    z = Math.ceil(r.lo);
    log(`Отметка ${Math.round(v)} мм ниже допустимой: принята ${z} мм`, true);
  }
  e.z = z;
  return true;
}
