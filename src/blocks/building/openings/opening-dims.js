/**
 * blocks/building/openings/opening-dims.js
 *
 * Dimensions of an arched window or opening for a 3D view on a sheet (an elevation, a facade, a section): the width, the whole height, the height to
 * the springing line and the rise with the radius — 3D dimensions of the viewport (views/sheet-render.js dim3Geo), marked `ow` with the id of the opening.
 */
import { add, mul } from '../../../core/geom.js';
import { opInfo } from '../walls/walls.js';
import { archOf, isRectOutline } from './opening-outline.js';

/** True when the wall of the opening is seen from the front by a view looking along the unit vector f. */
const seenAlong = (I, f) => Math.abs(I.wi.n.x * f[0] + I.wi.n.y * f[1]) > 0.7;
/**
 * True when the opening stands in the depth of a section or an elevation and between its ends.
 * @param {object} e window or opening
 * @param {number[]} f unit direction of the view
 * @param {{a:{x:number,y:number},b:{x:number,y:number},depth:number}} cut the line of the view and its depth, mm
 */
export function archInView(e, f, cut) {
  const I = opInfo(e);
  if (!I) return false;
  const d = (I.c.x - cut.a.x) * f[0] + (I.c.y - cut.a.y) * f[1];
  if (d < 0 || d > cut.depth + I.w.th) return false;
  const L = Math.hypot(cut.b.x - cut.a.x, cut.b.y - cut.a.y) || 1,
    k = ((I.c.x - cut.a.x) * (cut.b.x - cut.a.x) + (I.c.y - cut.a.y) * (cut.b.y - cut.a.y)) / L;
  return k >= 0 && k <= L;
}
/**
 * The dimensions of an arched window or opening on the face of its wall that looks at the view.
 * @param {object} e window or opening
 * @param {number[]} f unit direction of the view [x, y, z]
 * @returns {{a:number[],b:number[],pl:string,m:string,off:number,h:number,ow:*,txt:(string|undefined)}[]} [] — a straight top or a wall seen from the side
 */
export function archSheetDims(e, f) {
  const A = isRectOutline(e) ? null : archOf(e),
    I = opInfo(e);
  if (!A || !I || !seenAlong(I, f)) return [];
  const s = I.wi.n.x * f[0] + I.wi.n.y * f[1] < 0 ? 1 : -1;
  const o = add(I.c, mul(I.wi.n, s * (I.w.th / 2 + 5)));
  const at = (x, z) => {
    const p = add(o, mul(I.wi.u, x));
    return [p.x, p.y, z + (+I.w.z || 0)];
  };
  const pl = Math.abs(I.wi.u.x) >= Math.abs(I.wi.u.y) ? 'xz' : 'yz',
    N = pl === 'xz' ? [0, 1, 0] : [1, 0, 0];
  const out = [],
    h2 = e.w / 2,
    z0 = +e.sill || 0,
    zs = z0 + A.straight,
    zt = zs + A.rise;
  /** A dimension between two points, moved by `want` (a world vector). */
  const put = (a, b, want, txt) => {
    const D = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      k = D[0] * N[0] + D[1] * N[1] + D[2] * N[2];
    let d = [D[0] - N[0] * k, D[1] - N[1] * k, D[2] - N[2] * k];
    const l = Math.hypot(...d);
    if (l < 1) return;
    d = d.map(v => v / l);
    const oo = [N[1] * d[2] - N[2] * d[1], N[2] * d[0] - N[0] * d[2], N[0] * d[1] - N[1] * d[0]],
      lo = Math.hypot(...oo) || 1;
    const off = Math.round((want[0] * oo[0] + want[1] * oo[1] + want[2] * oo[2]) / lo);
    out.push({ a, b, pl, m: 'al', off, h: 2.5, ow: e.id, ...(txt ? { txt } : {}) });
  };
  const side = k => [I.wi.u.x * k, I.wi.u.y * k, 0];
  put(at(-h2, z0), at(h2, z0), [0, 0, -200]);
  if (A.straight > 1) put(at(-h2, z0), at(-h2, zs), side(-200));
  put(at(h2, z0), at(h2, zt), side(200));
  put(at(0, zs), at(0, zt), [0, 0, 0], A.shape === 'arch' ? A.rTxt : `${Math.round(A.rise)} (${A.rTxt})`);
  return out;
}
