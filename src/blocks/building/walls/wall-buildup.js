/**
 * blocks/building/walls/wall-buildup.js
 *
 * Composite wall «основа + нарост» (ws2, rule of the owner: «газоблок + нарост ГКЛ 200 мм с замкнутым контуром каркаса»):
 * what the frame of a build-up needs on top of the frame of a partition (walls.js gklWall) so that its contour is closed.
 *
 *  - the sides of the wall that carry a build-up: the cavity of the frame, the face of the base (masonry), the gap;
 *  - the reveals: at every opening (a door, a window, an opening) and at a free end of the wall the build-up returns
 *    to the base — a strip of board across the depth of the build-up, a second stud / track on the base under it;
 *  - the passes of the routes (a duct, a pipe: wall-passes.js): a stud that would cross the channel is cut, trimmers
 *    close the frame above and below.
 *
 * Only data: the 3D (gklFrame3D), the plan (drawBuildupPlan) and the specification (XT.wall.spec) read them from the
 * result of gklWall. Nothing here is a new frame: the studs, the tracks and the sheet layout are the ones of gklWall.
 */
import { ctx } from '../../../core/env.js';
import { add, mul } from '../../../core/geom.js';
import { pathPoly } from '../../view2d/index.js';
import { SHEETS, archOf, isMasonryCls, opOutline, passSpan, wallPasses } from '../index.js';
import { wallTaper } from './wall-taper.js';

/** The frame goes round a pass with this clearance, mm (as the framed opening of hvac/duct-penetrations.js: 20 mm larger). */
const PASS_GAP = 20;
/** How much farther from a pass the frame of a build-up stands than the ordinary clearance of a pipe to a stud (frame-bodies.js): the clearance above and half of the gap of the hole, mm. */
export const BUILDUP_PASS_MORE = 16;

/**
 * The build-ups of a composite wall across its thickness.
 * @param {object} w wall
 * @param {object[]} sec layers of the type with their place across the wall (`y0`, `y1` from the axis, + to the side А)
 * @returns {{mY0:number,mY1:number,tb:number,sides:object[]}|null} mY0…mY1 — the base (masonry); tb — the thickness of
 *   the reveal board (the thickest outer board of the build-ups); sides — `{ side, c, yBase, yBd, y0, y1, gap, depth,
 *   sheet, tb, base }`: the cavity `c`, the face of the base `yBase`, the back of the boards `yBd`, the reveal strip
 *   spans y0…y1, `base` — a second stud stands on the base (the gap holds a profile); null — not a composite wall
 */
export function buildupSides(w, sec) {
  const mas = sec.filter(l => !l.frame && isMasonryCls(l.cls));
  const cav = sec.filter(l => l.frame);
  if (!mas.length || !cav.length) return null;
  const mY0 = Math.min(...mas.map(l => l.y0)),
    mY1 = Math.max(...mas.map(l => l.y1));
  const sides = [];
  for (const c of cav) {
    const side = c.y0 >= mY1 - 0.01 ? 1 : c.y1 <= mY0 + 0.01 ? -1 : 0;
    if (!side) continue;
    const bds = sec.filter(l => l.cls === 'gkl' && (side > 0 ? l.y0 >= c.y1 - 0.01 : l.y1 <= c.y0 + 0.01));
    const outer = bds.length ? (side > 0 ? bds[0] : bds[bds.length - 1]) : null;
    const yBase = side > 0 ? mY1 : mY0,
      yBd = side > 0 ? c.y1 : c.y0;
    const depth = c.y1 - c.y0,
      gap = Math.abs((side > 0 ? c.y0 : c.y1) - yBase);
    sides.push({
      side,
      c,
      yBase,
      yBd,
      y0: Math.min(yBase, yBd),
      y1: Math.max(yBase, yBd),
      gap,
      depth,
      sheet: outer ? outer.sheet : null,
      tb: outer ? outer.th : 12.5,
      base: gap >= depth + 5
    });
  }
  if (!sides.length) return null;
  return { mY0, mY1, tb: Math.max(...sides.map(s => s.tb)), sides };
}

/**
 * The passes of the routes through the wall as boxes of its frame (wall-local x along the wall, z from its bottom),
 * with the clearance of the frame round them.
 * @param {object} w wall
 * @param {{u:{x:number,y:number}}} wi wallInfo of the wall
 * @returns {{x0:number,x1:number,z0:number,z1:number,pass:true}[]}
 */
export function buildupPasses(w, wi) {
  const out = [];
  for (const c of wallPasses(w)) {
    // the niche of a backbox needs no frame round it
    if (c.dep || (c.wall !== w && c.wall.id !== w.id)) continue;
    const sp = passSpan(c);
    const xc = (c.p[0] - w.a.x) * wi.u.x + (c.p[1] - w.a.y) * wi.u.y,
      sg = sp.t[0] * wi.u.x + sp.t[1] * wi.u.y < 0 ? -1 : 1;
    const xa = xc + sg * sp.x0,
      xb = xc + sg * sp.x1,
      z = w.z || 0;
    out.push({
      x0: Math.min(xa, xb) - PASS_GAP,
      x1: Math.max(xa, xb) + PASS_GAP,
      z0: sp.z0 - z - PASS_GAP,
      z1: sp.z1 - z + PASS_GAP,
      pass: true
    });
  }
  return out;
}

/**
 * Closes the contour of the build-ups: the reveals of the openings and of the free ends of the wall.
 * @param {{tb:number,sides:object[]}} B build-ups (buildupSides)
 * @param {{x0:number,x1:number,z0:number,z1:number,id?:number,door?:boolean}[]} ops through openings of the wall
 * @param {{x:number,dir:number}[]} ends free ends of the frame: x — the web of the end stud, dir — into the wall
 * @param {number} Hh height of the wall
 * @returns {{boards:object[],studs:object[],tracks:object[]}} boards — reveal strips `{ side, kind: 'jamb' | 'head' |
 *   'sill' | 'end', x0, x1, z0, z1, y0, y1, sheet, w, h, op }` (w × h — the strip for the sheet count); studs / tracks —
 *   the second contour on the base `{ side, x, dir, z0, z1, y0, y1 }` / `{ side, x0, x1, z, up, y0, y1 }`
 */
export function buildupReveals(B, ops, ends, Hh) {
  const boards = [],
    studs = [],
    tracks = [];
  const tb = B.tb;
  for (const s0 of B.sides) {
    if (s0.y1 - s0.y0 < 1 && !s0.lev) continue;
    // a levelling build-up (wall-taper.js): the base is at its own distance at every place — the reveal is as deep
    // as the build-up is there, the second contour stands where the gap holds a profile there
    const at = x => {
      if (!s0.lev) return s0;
      const yBase = s0.lev.yBaseN(x),
        gap = Math.abs((s0.side > 0 ? s0.c.y0 : s0.c.y1) - yBase);
      return {
        ...s0,
        yBase,
        y0: Math.min(yBase, s0.yBd),
        y1: Math.max(yBase, s0.yBd),
        gap,
        base: gap >= s0.depth + 5
      };
    };
    let s = s0,
      wd = s.y1 - s.y0,
      by0 = 0,
      by1 = 0;
    /** the section of the build-up at the place x of the reveal */
    const put = x => {
      s = at(x);
      wd = s.y1 - s.y0;
      // the place of the second contour: on the base, as deep as the profile
      by0 = s.side > 0 ? s.yBase : s.yBase - s.depth;
      by1 = by0 + s.depth;
    };
    put(0);
    const board = (kind, x0, x1, z0, z1, op) =>
      wd >= 1 &&
      boards.push({
        side: s.side,
        kind,
        x0,
        x1,
        z0,
        z1,
        y0: s.y0,
        y1: s.y1,
        sheet: s.sheet,
        w: wd,
        h: kind === 'head' || kind === 'sill' ? x1 - x0 : z1 - z0,
        op
      });
    for (const o of ops) {
      put((o.x0 + o.x1) / 2);
      const top = o.z1 < Hh - 1,
        bot = o.z0 > 1;
      const za = bot ? o.z0 - tb : 0,
        zb = top ? o.z1 + tb : Hh;
      // an arched top: the jambs go to the springing line, a bent strip follows the curve
      const A = top ? archOf(o.d) : null,
        zj = A ? o.z1 - A.rise : zb;
      board('jamb', o.x0 - tb, o.x0, za, zj, o.id);
      board('jamb', o.x1, o.x1 + tb, za, zj, o.id);
      if (A) {
        const xc = (o.x0 + o.x1) / 2;
        const pts = opOutline(o.d)
          .slice(2)
          .map(([x, z]) => [x + xc, z]);
        if (board('head', o.x0, o.x1, zj, zb, o.id)) Object.assign(boards[boards.length - 1], { pts, tb, h: A.len });
      } else if (top) board('head', o.x0, o.x1, o.z1, o.z1 + tb, o.id);
      if (bot) board('sill', o.x0, o.x1, o.z0 - tb, o.z0, o.id);
      if (!s.base) continue;
      studs.push(
        { side: s.side, x: o.x0 - tb, dir: -1, z0: za, z1: zb, y0: by0, y1: by1, op: o.id },
        { side: s.side, x: o.x1 + tb, dir: 1, z0: za, z1: zb, y0: by0, y1: by1, op: o.id }
      );
      if (top) tracks.push({ side: s.side, x0: o.x0 - tb, x1: o.x1 + tb, z: zb, up: true, y0: by0, y1: by1, op: o.id });
      if (bot)
        tracks.push({ side: s.side, x0: o.x0 - tb, x1: o.x1 + tb, z: za, up: false, y0: by0, y1: by1, op: o.id });
    }
    for (const e of ends) {
      put(e.x);
      board('end', e.dir > 0 ? e.x - tb : e.x, e.dir > 0 ? e.x : e.x + tb, 0, Hh, null);
      if (s.base) studs.push({ side: s.side, x: e.x, dir: e.dir, z0: 0, z1: Hh, y0: by0, y1: by1, op: null });
    }
  }
  return { boards, studs, tracks };
}

/**
 * The reveals of a composite wall on the plan: the strip of board that closes the build-up at the jambs of the
 * openings and at the free ends of the wall (the gap of the build-up does not open into the opening). Also the parts
 * of a levelling build-up: the plaster wedge and the border «on hangers / as a partition» (gklWall `free`).
 * @param {object} w wall
 * @param {object|null} G frame of the wall (gklWall); nothing is drawn without reveals (`G.rev`)
 * @param {{u:{x:number,y:number},n:{x:number,y:number}}} wi wallInfo of the wall
 */
export function drawBuildupPlan(w, G, wi) {
  if (!G || (!G.rev && !(G.lev || []).some(z => z.kind === 'plaster') && !(G.free || []).length)) return;
  const TW = wallTaper(w);
  const P0 = (t, d) => add(add(w.a, mul(wi.u, t)), mul(wi.n, TW ? TW.fy(d, t) : d));
  ctx.save();
  ctx.lineJoin = 'miter';
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = 'rgba(15,17,20,.7)';
  // a levelling build-up: the part that is plaster (the frame does not fit) — a filled wedge on the base
  for (const z of G.lev || []) {
    if (z.kind !== 'plaster') continue;
    ctx.fillStyle = 'rgba(190,178,150,.9)';
    pathPoly([P0(z.x0, z.yBaseN(z.x0)), P0(z.x1, z.yBaseN(z.x1)), P0(z.x1, z.yN), P0(z.x0, z.yN)]);
    ctx.fill();
    ctx.stroke();
  }
  // where the frame stops being hung on the base and goes on as a partition (ws4): a dashed line across the build-up
  // at the border of the two parts
  const sideOf = z => G.bu && G.bu.sides.find(s => s.side === z.side);
  for (const z of G.free || []) {
    const bs = sideOf(z);
    if (!bs || z.whole) continue;
    ctx.save();
    ctx.strokeStyle = 'rgba(233,171,69,.95)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([5, 3]);
    for (const xb of [z.x0, z.x1]) {
      if (xb < G.fx0 + 1 || xb > G.fx1 - 1) continue;
      const yb = bs.lev ? bs.lev.yBaseN(xb) : bs.yBase;
      pathPoly([P0(xb, bs.yBd), P0(xb, yb)], false);
      ctx.stroke();
    }
    ctx.restore();
  }
  for (const b of (G.rev || { boards: [] }).boards) {
    if (b.kind !== 'jamb' && b.kind !== 'end') continue;
    ctx.fillStyle = (SHEETS[b.sheet] || SHEETS['ГКЛ']).col;
    pathPoly([P0(b.x0, b.y0), P0(b.x1, b.y0), P0(b.x1, b.y1), P0(b.x0, b.y1)]);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
