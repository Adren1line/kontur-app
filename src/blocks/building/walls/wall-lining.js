/**
 * blocks/building/walls/wall-lining.js
 *
 * Linings (облицовки) of a wall: a frame with boards that stands off its base (a masonry / concrete layer of the same wall, or the face
 * of the wall next to the base wall — Knauf С623 / С625) with a free air gap between them. Where the layers of the lining and the gap are
 * across the wall (offsets from the location line along wallInfo(w).n, the first layer of the type is at +th/2), and their outlines in the
 * plan. Used by the clamps of the sewer (a pipe in the gap is fixed to the base, not «in the wall»), by the check «труба пересекает
 * каркас облицовки» and by the reinforcements of a framed wall (they stand in the plane of the frame).
 */
import { add, mul } from '../../../core/geom.js';
import { wallTaper } from './wall-taper.js';
import { computeType, isMasonryCls, typeOf } from './wall-types.js';
import { wallInfo } from './walls.js';

/** Is a layer a free gap of a lining: air, no frame, some thickness. */
const isGapLayer = l => l && l.cls === 'air' && !l.frame && l.th > 0.5;
const LMEMO = new Map();
/**
 * The linings of the wall w: null when the type has none; else { gaps: [{ y0, y1 }], linings: [{ y0, y1, frame: { y0, y1 }, gap }] } —
 * offsets across the wall (y0 < y1) of the free gaps and of the linings standing off them (boards + frame; frame — the band of its frame
 * layers, gap — the index of its gap). A gap is free when one of its neighbours is the base (a masonry layer or the face of the wall) and
 * the other is a lining with a frame: the middle space of a double frame (С115 / С116) and the glue of С631 are not linings.
 * @param {object} w the wall
 * @returns {{gaps:{y0:number,y1:number}[], linings:{y0:number,y1:number,frame:{y0:number,y1:number},gap:number}[]}|null}
 */
export function wallLining(w) {
  const t = typeOf(w);
  if (!t || wallTaper(w)) return null; // a wedge wall: its layers change along it
  const ct = computeType(t);
  const key = t.id + '|' + w.th + '|' + JSON.stringify(t);
  const m = LMEMO.get(key);
  if (m) return m.v;
  const L = ct.layers;
  let y = w.th / 2;
  const sec = L.map(l => {
    const r = { l, y1: y, y0: y - l.th };
    y -= l.th;
    return r;
  });
  const base = j => j < 0 || j >= L.length || isMasonryCls(L[j].cls);
  const gaps = [],
    linings = [];
  for (let i = 0; i < L.length; i++) {
    if (!isGapLayer(L[i])) continue;
    for (const dir of [-1, 1]) {
      // the base on the side -dir, the lining on the side dir
      if (!base(i - dir) || base(i + dir)) continue;
      const part = [];
      for (let j = i + dir; j >= 0 && j < L.length && !base(j) && !isGapLayer(L[j]); j += dir) part.push(sec[j]);
      const fr = part.filter(s => s.l.frame);
      if (!fr.length) continue;
      gaps.push({ y0: sec[i].y0, y1: sec[i].y1 });
      linings.push({
        y0: Math.min(...part.map(s => s.y0)),
        y1: Math.max(...part.map(s => s.y1)),
        frame: { y0: Math.min(...fr.map(s => s.y0)), y1: Math.max(...fr.map(s => s.y1)) },
        gap: gaps.length - 1
      });
    }
  }
  const v = linings.length ? { gaps, linings } : null;
  if (LMEMO.size > 500) LMEMO.clear();
  LMEMO.set(key, { v });
  return v;
}
/**
 * The offset across the wall of the middle of the frame of its lining (the plane where a reinforcement of the frame stands), mm; 0 when
 * the wall has no lining (a partition: the frame is on the axis). Of two linings — the one nearer to the axis.
 * @param {object} w the wall
 * @returns {number}
 */
export function wallFrameMid(w) {
  const Ln = wallLining(w);
  if (!Ln) return 0;
  const mids = Ln.linings.map(l => (l.frame.y0 + l.frame.y1) / 2);
  return mids.reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a));
}
/**
 * The plan outline of the band of the wall w between the offsets y0 < y1 across it (the outline of the wall cut by two lines parallel to
 * its location line), or null for a curved wall or an empty band.
 * @param {object} w the wall
 * @param {number} y0
 * @param {number} y1
 * @returns {{x:number,y:number}[]|null}
 */
function wallBandPoly(w, y0, y1) {
  const I = wallInfo(w);
  if (!I || I.arc || !I.lp || I.lp.length < 3) return null;
  const clip = (pts, k, s) => {
    // keeps the part with s·(y − k) ≥ 0
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i],
        b = pts[(i + 1) % pts.length];
      const da = s * (a[1] - k),
        db = s * (b[1] - k);
      if (da >= 0) out.push(a);
      if (da * db < 0) {
        const f = da / (da - db);
        out.push([a[0] + (b[0] - a[0]) * f, k]);
      }
    }
    return out;
  };
  const lp = clip(clip(I.lp, y0, 1), y1, -1);
  if (lp.length < 3) return null;
  return lp.map(([x, yy]) => add(add(w.a, mul(I.u, x)), mul(I.n, yy)));
}
/**
 * The plan outlines of a wall with a lining for the clamps and the clashes: { gaps: [poly] (the free gaps), linings: [{ poly, frame }]
 * (boards + frame of a lining; frame — the outline of the frame band), solid: [poly] (the rest of the wall: the base layers) }, or null when
 * the wall has no lining or is curved.
 * @param {object} w the wall
 */
export function wallLiningPolys(w) {
  const Ln = wallLining(w);
  if (!Ln) return null;
  const gaps = Ln.gaps.map(g => wallBandPoly(w, g.y0, g.y1));
  if (gaps.some(g => !g)) return null;
  const linings = Ln.linings.map(l => ({
    poly: wallBandPoly(w, l.y0, l.y1),
    frame: wallBandPoly(w, l.frame.y0, l.frame.y1),
    band: l
  }));
  // the rest: the wall between the gaps and the linings (sorted bands across the wall)
  const used = [...Ln.gaps, ...Ln.linings].map(b => [b.y0, b.y1]).sort((a, b) => a[0] - b[0]);
  const solid = [];
  let y = -w.th / 2 - 1;
  for (const [a, b] of used) {
    if (a - y > 0.5) {
      const p = wallBandPoly(w, y, a);
      if (p) solid.push(p);
    }
    y = Math.max(y, b);
  }
  if (w.th / 2 + 1 - y > 0.5) {
    const p = wallBandPoly(w, y, w.th / 2 + 1);
    if (p) solid.push(p);
  }
  return { gaps, linings: linings.filter(l => l.poly), solid };
}
