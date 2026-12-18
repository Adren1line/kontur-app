/**
 * blocks/plumbing/pipe-wall-pass
 *
 * Where a pipe passes a wall: the hole the pipe makes itself (XT.pipe.wallPass → blocks/building/walls/wall-passes.js). The wall cuts
 * a round channel along the real axis of the run — a sewer pipe laid with a slope passes the wall at its slope, a run at an angle in
 * the plan leaves an ellipse on the faces. A rise steeper than 60° does not pass a wall sideways (it goes up inside the wall or
 * beside it), a run whose axis lies below the bottom of the wall goes under it, a run through a door or an opening needs no hole
 * (the wall drops such a pass itself).
 */
import { visible } from '../../core/document.js';
import { query } from '../../core/query.js';
import { wallAxisHit } from '../building/index.js';
import { insTh } from './pipe-network.js';
import { pipeZ } from './pipes.js';

/**
 * The hole is this much larger than the pipe with its insulation, mm on the diameter: the least gap the program itself accepts for a
 * pipe in a hole (the rule of the openings in slabs, building/slabs/slab-openings.js: «нужен зазор ≥ 10 мм»).
 */
const PIPE_PASS_GAP = 10;

/**
 * The passes of pipe e through the walls of the level: one per crossing of the axis of a run with the centre surface of a wall.
 * @param {object} e pipe
 * @returns {Array<{wall:object, p:number[], d:number[], n:number[], r:number}>} see XT.wallPass (core/xt.js)
 */
export function pipeWallPasses(e) {
  const out = [];
  if (!e.pts || e.pts.length < 2 || !(+e.d > 0)) return out;
  const zs = pipeZ(e);
  const r = (+e.d + 2 * insTh(e) + PIPE_PASS_GAP) / 2;
  let x0 = 1e18,
    y0 = 1e18,
    x1 = -1e18,
    y1 = -1e18;
  for (const p of e.pts) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  for (const w of query('wall')) {
    if (!visible(w) || !w.a || !w.b) continue;
    // far from the pipe: the box of the axis of the wall (a curved one bulges by its sagitta)
    const m = Math.abs(+w.arc || 0) + 1;
    if (
      Math.max(w.a.x, w.b.x) + m < x0 ||
      Math.min(w.a.x, w.b.x) - m > x1 ||
      Math.max(w.a.y, w.b.y) + m < y0 ||
      Math.min(w.a.y, w.b.y) - m > y1
    )
      continue;
    const w0 = +w.z || 0,
      w1 = w0 + (+w.h || 0);
    for (let i = 1; i < e.pts.length; i++) {
      const A = [e.pts[i - 1].x, e.pts[i - 1].y, zs[i - 1]],
        B = [e.pts[i].x, e.pts[i].y, zs[i]];
      const lh = Math.hypot(B[0] - A[0], B[1] - A[1]);
      if (lh < 1 || Math.abs(B[2] - A[2]) > lh * 1.75) continue;
      const hit = wallAxisHit(w, A, B);
      // the axis below the bottom of the wall or above its top: the run goes under the wall (in the floor) or over it
      if (!hit || hit.z <= w0 || hit.z >= w1) continue;
      if (out.some(x => x.wall === w && Math.hypot(x.p[0] - hit.p.x, x.p[1] - hit.p.y) < 2 * r)) continue;
      const l = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
      out.push({
        wall: w,
        p: [hit.p.x, hit.p.y, hit.z],
        d: [(B[0] - A[0]) / l, (B[1] - A[1]) / l, (B[2] - A[2]) / l],
        n: hit.n,
        r
      });
    }
  }
  return out;
}
