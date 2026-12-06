/**
 * blocks/electrical/light-snap
 *
 * Object snaps of lights on the plan (owner 2026-12-06): a point light (spot, chandelier, pendant, ring, surface light,
 * wall light) gives its centre and four quadrants, nothing else; a linear light adds its corners; the strips and tracks
 * give the ends and the middles of their segments. The strokes of the plan symbol and the edges of the 3D model are
 * not snap sources (XT.<type>.snapOnly). The connection point of a light that the centre does not cover stays as «port»,
 * so the wiring commands (devAt) still find the light.
 */
import { view } from '../../core/document.js';
import { P, add, dist, mul } from '../../core/geom.js';
import { DEVK, devF, devR, devS } from '../routing/index.js';
import { pendFoot, pendIsNew } from './index.js';

/** Half sizes of the plan symbol of a light kind in units of devR(): [half width, half height, centre offset along the front, round]. */
const SYM = {
  lring: [1.05, 1.05, 0, true],
  lchand: [1.05, 1.05, 0, true],
  lspotG: [0.45, 0.45, 0, false],
  lwall: [0.45, 0.45, 0.75, true]
};
/** Is the device a light (the type of snaps of lights applies)? */
export const isLightDev = e => !!(e && e.type === 'dev' && DEVK[e.kind] && DEVK[e.kind].f === 'light');
/**
 * Outline of a light in its own axes (u along the device's side, v to the front): { c: [u, v] centre, hw, hh half sizes,
 * linear }. A pendant of the new model has its real outline; the others have the plan symbol.
 */
function lightBox(e) {
  const r = devR();
  if (pendIsNew(e)) {
    const F = pendFoot(e);
    if (F.length) {
      let x0 = 1e9,
        x1 = -1e9,
        y0 = 1e9,
        y1 = -1e9;
      for (const f of F) {
        const pts =
          f.t === 'c'
            ? [
                [f.x - f.r, f.y - f.r],
                [f.x + f.r, f.y + f.r]
              ]
            : f.pts;
        for (const [x, y] of pts) {
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
        }
      }
      const hw = (x1 - x0) / 2,
        hh = (y1 - y0) / 2;
      return {
        c: [(x0 + x1) / 2, (y0 + y1) / 2],
        hw,
        hh,
        linear: e.kind === 'lpendL' || hw > 2.5 * hh || hh > 2.5 * hw
      };
    }
  }
  if (e.kind === 'lpendL') {
    const ms = e.lc && e.lc.side === 'R' ? -1 : 1;
    return { c: [ms * 1.05 * r, 0], hw: 1.35 * r, hh: 0.25 * r, linear: true };
  }
  const s = SYM[e.kind] || [0.65, 0.65, 0, true];
  return { c: [0, s[2] * r], hw: s[0] * r, hh: s[1] * r, linear: false };
}
/**
 * Snap points of a light: { p, k } with k = 'cen' (area: capture radius around the centre), 'quad', 'end' (corners of a
 * linear light), 'port' (the connection point e.p when it is not the centre).
 */
export function lightKeys(e) {
  const B = lightBox(e),
    s = devS(e),
    f = devF(e);
  const at = (u, v) => add(add(e.p, mul(s, u)), mul(f, v));
  const [cu, cv] = B.c,
    r = [];
  const cen = at(cu, cv);
  r.push({ p: cen, k: 'cen', area: Math.min(B.hw, B.hh) * 0.7 });
  r.push({ p: at(cu + B.hw, cv), k: 'quad' }, { p: at(cu - B.hw, cv), k: 'quad' });
  r.push({ p: at(cu, cv + B.hh), k: 'quad' }, { p: at(cu, cv - B.hh), k: 'quad' });
  if (B.linear)
    for (const [a, b] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1]
    ])
      r.push({ p: at(cu + a * B.hw, cv + b * B.hh), k: 'end' });
  if (dist(cen, e.p) > 1) r.push({ p: e.p, k: 'port' });
  return r;
}
/** Quadrants of a small round head (a track module) of radius max(rr, 5 px) around c. */
export function headKeys(c) {
  const R = Math.max(30, 5 / view.k);
  return [
    { p: c, k: 'cen', area: R * 0.7 },
    { p: P(c.x + R, c.y), k: 'quad' },
    { p: P(c.x - R, c.y), k: 'quad' },
    { p: P(c.x, c.y + R), k: 'quad' },
    { p: P(c.x, c.y - R), k: 'quad' }
  ];
}
/** Ends and the middles of the segments of a strip or a track given as a list of [a, b] pairs. */
export function segKeys(segs) {
  const r = [];
  let last = null;
  for (const [a, b] of segs) {
    if (!last || dist(last, a) > 1e-6) r.push({ p: a, k: 'end' });
    r.push({ p: b, k: 'end' }, { p: P((a.x + b.x) / 2, (a.y + b.y) / 2), k: 'mid' });
    last = b;
  }
  return r;
}
