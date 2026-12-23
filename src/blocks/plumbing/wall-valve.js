/**
 * blocks/plumbing/wall-valve
 *
 * The one truth about the depth of a wall water connection: the finished face of the wall (the structural face + the finish in front of it: tile, panels) is the plane where the thread
 * of a wall elbow ends and where the rosette of an angle valve Schell sits against the wall; the elbow itself and its mounting bar are sunk into the wall behind this plane (WV_ELB).
 * Used by the wall outlet (water-outlet.js) and by the taps of the washing machines (appliances.js): the valve stands on the finished face, its hand wheel outside, its outlet (¾″
 * union under the hose) looks down — the hoses end exactly there (wvOut).
 */
import { documentState } from '../../core/document.js';
import { libModel, libModelPut } from '../catalog/index.js';
import { CHR } from './fixtures.js';
import { fitXf } from './pipe-fit.js';
import { wallFinishAt } from './sanitary-lib.js';

/** The distance from the axis of the pipe in a wall elbow to the end of its thread, mm: the elbow stands this deep behind the finished face. */
export const WV_ELB = 27;
/** The threaded tail of the angle valve Schell from its end to the back of the rosette, mm: the origin of the model is the end of the tail, not the rosette. */
const WV_TAIL = 12.6;
/** The outlet (¾″ thread) of the angle valve relative to its rosette point: 27.4 mm out of the wall, 27 mm lower (the model Schell Comfort: `out` at [27, 0, 40] from the end of the tail, the branch looks down). */
const WV_OUT = [0, 40 - WV_TAIL, -27];
const wvMemo = new WeakMap();

/** The finish in front of the structural face of the host wall at the height z of the fixture e (mm; 0 without a host): where the finished face stands, measured from the face. */
export function wvFace(e, z) {
  const key = [documentState.docVer, e.p.x, e.p.y, e.host, e.rot || 0, Math.round(z)].join('|');
  const m = wvMemo.get(e);
  if (m && m.key === key) return m.v;
  let v = 0;
  try {
    v = Math.max(0, wallFinishAt(e, z) || 0);
  } catch (err) {
    console.error('wvFace', err);
  }
  wvMemo.set(e, { key, v });
  return v;
}
/** The hose outlet of the angle valve whose rosette stands at P = [x, y, z] (the local frame of a fixture): [x, y, z]. */
export const wvOut = P => [P[0] + WV_OUT[0], P[1] + WV_OUT[1], P[2] + WV_OUT[2]];
/**
 * Puts the angle valve Schell (the library model of the article art, or a simple body until it is loaded) with its rosette on the point P = [x, y, z]: the axis goes out of the wall (+y), the tail — WV_TAIL behind P in the thread,
 * the outlet looks down. Returns the outlet point (wvOut).
 */
export function wvValve(mb, art, P) {
  const M = art ? libModel('tece-' + art) : null;
  if (M) {
    libModelPut(mb, M, ['body'], fitXf(P, [0, 0, WV_TAIL], [0, 0, 1], [1, 0, 0], [0, 1, 0], [0, 0, -1]));
    return wvOut(P);
  }
  const [x, y, z] = P;
  mb.tag('Угловой вентиль Schell');
  mb.tube([x, y, z], [x, y + 6, z], 27, '#f2f3f4', 20);
  mb.tube([x, y, z], [x, y + 27.4, z], 10, CHR, 12);
  mb.tube([x, y + 27.4, z], [x, y + 27.4, z - 27], 9, CHR, 12);
  mb.tube([x, y + 42, z], [x, y + 70, z], 13, '#f2f3f4', 12);
  return wvOut(P);
}
