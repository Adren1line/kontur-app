/**
 * blocks/building/walls/frame-bodies.js
 *
 * The bodies of the engineering routes (pipes, assemblies, risers, ducts, lines of air conditioners) and of the boxes in the wall against the frame of a framed wall: when the program adapts the frame to
 * the pipe itself, and when it reports an error and the pipe (or the wall) has to be moved — the rule of the owner of 2026-12-23
 * («База знаний Контур/00 Правила владельца/Трубы и каркас ГКЛ — правило владельца.md»).
 *
 * The elements give their bodies themselves (XT[type].frameBodies): this block knows nothing of the pipes. Everything here is computed, the
 * data of the wall are never written: `fitStuds` changes the list of the places of the studs before gklWall (walls.js) builds the frame, so the
 * 3D, the plan, the sheet view, the specification and the cutting of the bars follow by themselves, and without the pipe the stud is back.
 *
 * How a body goes (by its axis in the frame of the wall):
 *  • up — steeper than 60° (a riser, a rise to an outlet) and across — flatter, but turned to the wall by more than 45° (it enters through the
 *    boards): both ask for a gap between the studs. An ordinary stud moves by the least distance; the pitch over the design one is closed by an
 *    added stud; a stud that must stay (under a joint of the sheets, at the end, at an opening, at an adjoining wall) — a clash `stud`;
 *  • along the wall, through the studs — a body with `thru` (water and heating Ø16–20) makes a hole in the web of every stud (G.pholes) when the
 *    hole fits into the web, else a clash `hole`; any other body — a clash `along`.
 * A body up / along that leaves the cavity into the boards — a clash `board`; one that reaches the frame of a lining standing off its base
 * (wall-lining.js) without being wholly inside that frame — a clash `lining`.
 * The backboxes, the flush panels, the ducts and the lines of the air conditioners go the same way (the decision of the owner of the same day, pc2): a body
 * may have a rectangular section (`sec`), belong to one wall only (`wall`), and one that is wider than a bay of the studs and may be framed (`trim`: a duct,
 * a flush panel) cuts the ordinary studs — trimmers close the frame round it (`fit.wide`, walls.js), as at the passes of a build-up. All bodies of a wall
 * are fitted together: a stud moved from one stands clear of the others.
 * Not judged: a curved wall and a wedge wall (their layers change along the wall), the floor and ceiling tracks.
 */
import { S, documentState, visible } from '../../../core/document.js';
import { add, mul } from '../../../core/geom.js';
import { XT } from '../../../core/xt.js';
import { arcOf } from './wall-arc.js';
import { wallLining } from './wall-lining.js';
import { wallTaper } from './wall-taper.js';
import { isFramedType, typeOf } from './wall-types.js';
import { gklWall, wallInfo } from './walls.js';

/** The clearance from a pipe with its insulation / corrugation to a profile, mm (the owner: «10 мм норм, можно вообще 2–3 мм»): `keep` — what the program sets itself, `min` — less than that is an error. */
export const FRAME_GAP = { keep: 10, min: 3 };
/** Flange of a stud along the wall, mm (as the frame is drawn). */
const STUD_W = 50;
/** The studs of a doorway with a second stud (ПС + ПС): the pair is as wide, mm. */
const STUD_W2 = 100;
/** cos 45°: a run flatter to the wall than that goes along it. */
const ALONG = Math.SQRT1_2;
/** A run whose rise is more than this times its plan length goes up (60°, as the passes of the pipes through the walls). */
const STEEP = 1.75;
const EPS = 0.01;
/** A route farther than that from the framed walls is not asked for its bodies, mm (its radius with the insulation and the way of a rise into the wall are less). */
const NEAR = 300;

/** The words for a body that names none itself: nominative, accusative («сдвиньте …»), genitive («отходит от …»). */
export const PIPE_WORD = { nom: 'труба', acc: 'трубу', gen: 'трубы' };

const FB_MEMO = { ver: -1, all: [], by: new Map(), clash: null };
/** Starts the memo of a new document version. */
function fbMemo() {
  if (FB_MEMO.ver === documentState.docVer) return FB_MEMO;
  FB_MEMO.ver = documentState.docVer;
  FB_MEMO.by = new Map();
  FB_MEMO.clash = null;
  // while the bodies are collected the frame may be asked for: it is given without them then
  FB_MEMO.all = [];
  // only the routes near a framed wall are asked: the ends of a pipe at the ports are dear to find
  const boxes = [];
  for (const w of S.ents) {
    if (w.type !== 'wall' || !visible(w) || !isFramedType(typeOf(w)) || arcOf(w) || wallTaper(w)) continue;
    const m = w.th + NEAR;
    boxes.push([
      Math.min(w.a.x, w.b.x) - m,
      Math.min(w.a.y, w.b.y) - m,
      Math.max(w.a.x, w.b.x) + m,
      Math.max(w.a.y, w.b.y) + m
    ]);
  }
  if (!boxes.length) return FB_MEMO;
  /** May a run of the points of the element come to a framed wall (an element without points is always asked). */
  const nearWall = e =>
    !e.pts ||
    e.pts.some((q, i) => {
      const p = e.pts[i - 1] || q;
      return boxes.some(
        b =>
          Math.max(p.x, q.x) >= b[0] &&
          Math.min(p.x, q.x) <= b[2] &&
          Math.max(p.y, q.y) >= b[1] &&
          Math.min(p.y, q.y) <= b[3]
      );
    });
  const all = [];
  for (const e of S.ents) {
    const X = XT[e.type];
    if (!X || !X.frameBodies || !visible(e) || !nearWall(e)) continue;
    try {
      for (const b of X.frameBodies(e) || []) {
        // a rectangular section: the radius of the circle round it bounds the body
        const r = b.sec ? Math.hypot(...b.sec[0]) + Math.hypot(...b.sec[1]) : b.r;
        all.push({
          ...b,
          r,
          id: e.id,
          x0: Math.min(b.a[0], b.b[0]) - r,
          x1: Math.max(b.a[0], b.b[0]) + r,
          y0: Math.min(b.a[1], b.b[1]) - r,
          y1: Math.max(b.a[1], b.b[1]) + r
        });
      }
    } catch (err) {
      console.error(err);
    }
  }
  FB_MEMO.all = all;
  FB_MEMO.by = new Map();
  return FB_MEMO;
}
/**
 * The bodies of the routes near the wall w in its frame (x along the axis from w.a, y across it, z from the bottom of the wall).
 * @param {object} w wall
 * @returns {{id:number,src:object,A:number[],B:number[],r:number,rx:number,ry:number,rz:number,flat:boolean,up:boolean,across:boolean}[]} [] — none, or a
 *   wall that is not judged; rx, ry, rz — half the size of the section along the wall, across it and in height, flat — square ends (a rectangular section)
 */
function wallBodies(w) {
  const M = fbMemo();
  if (!M.all.length) return [];
  const had = M.by.get(w.id);
  if (had) return had;
  const out = [];
  M.by.set(w.id, out);
  if (arcOf(w) || wallTaper(w)) return out;
  const wi = wallInfo(w),
    m = w.th / 2 + FRAME_GAP.keep,
    z0 = +w.z || 0;
  const X0 = Math.min(w.a.x, w.b.x) - m,
    X1 = Math.max(w.a.x, w.b.x) + m,
    Y0 = Math.min(w.a.y, w.b.y) - m,
    Y1 = Math.max(w.a.y, w.b.y) + m;
  const loc = p => {
    const dx = p[0] - w.a.x,
      dy = p[1] - w.a.y;
    return [dx * wi.u.x + dy * wi.u.y, dx * wi.n.x + dy * wi.n.y, p[2] - z0];
  };
  for (const b of M.all) {
    if (b.wall != null && b.wall !== w.id) continue;
    if (b.x1 < X0 || b.x0 > X1 || b.y1 < Y0 || b.y0 > Y1) continue;
    const A = loc(b.a),
      B = loc(b.b);
    if (Math.min(A[1], B[1]) - b.r > m || Math.max(A[1], B[1]) + b.r < -m) continue;
    if (Math.max(A[2], B[2]) + b.r <= 0 || Math.min(A[2], B[2]) - b.r >= w.h) continue;
    if (Math.max(A[0], B[0]) + b.r < -m || Math.min(A[0], B[0]) - b.r > wi.L + m) continue;
    const lp = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const up = Math.abs(B[2] - A[2]) > lp * STEEP || lp < 1;
    const half = f => (b.sec ? Math.abs(f(b.sec[0])) + Math.abs(f(b.sec[1])) : b.r);
    out.push({
      id: b.id,
      src: b,
      A,
      B,
      r: b.r,
      rx: half(q => q[0] * wi.u.x + q[1] * wi.u.y),
      ry: half(q => q[0] * wi.n.x + q[1] * wi.n.y),
      rz: half(q => q[2]),
      flat: !!b.sec,
      up,
      across: !up && Math.abs(B[0] - A[0]) / lp < ALONG
    });
  }
  return out;
}
/**
 * The part of the cache key of the 3D of the wall that follows the routes in it (XT.wall.k3): the screws of the bare sheets stand on the studs.
 * @param {object} w wall
 * @returns {number|Array} 0 — nothing near the frame
 */
export function wallBodySig(w) {
  const L = wallBodies(w);
  return L.length ? L.map(b => [...b.A, ...b.B, b.rx, b.ry, b.rz].map(v => Math.round(v))) : 0;
}
/** The part [s0, s1] of the parameter of A–B where the coordinate k lies in [lo, hi]; null — nowhere. */
function clipK(b, k, lo, hi, s0 = 0, s1 = 1) {
  const a = b.A[k],
    d = b.B[k] - a;
  if (Math.abs(d) < 1e-6) return a < lo || a > hi ? null : [s0, s1];
  const p = (lo - a) / d,
    q = (hi - a) / d;
  const r = [Math.max(s0, Math.min(p, q)), Math.min(s1, Math.max(p, q))];
  return r[1] < r[0] ? null : r;
}
/** The coordinate k of the axis of the body b at the parameter s. */
const at = (b, k, s) => b.A[k] + (b.B[k] - b.A[k]) * s;
/**
 * The place a body (up or across) takes along the wall in a band of the frame, with the clearance g round it.
 * @returns {{x0:number,x1:number,z0:number,z1:number}|null} null — it does not come that close to the band
 */
function takes(b, y0, y1, g, Hh) {
  const R = b.ry + (b.flat ? 0 : g);
  let s = clipK(b, 1, y0 - R, y1 + R);
  s = s && clipK(b, 2, -b.rz, Hh + b.rz, s[0], s[1]);
  if (!s) return null;
  const ya = at(b, 1, s[0]),
    yb = at(b, 1, s[1]);
  const lo = Math.min(ya, yb),
    hi = Math.max(ya, yb);
  const d = Math.max(0, lo - y1, y0 - hi);
  // square ends: the body only touches the band
  if (b.flat ? hi + R < y0 + EPS || lo - R > y1 - EPS : d >= R - EPS) return null;
  const half = b.flat ? b.rx + g : Math.sqrt(R * R - d * d);
  const xa = at(b, 0, s[0]),
    xb = at(b, 0, s[1]),
    za = at(b, 2, s[0]),
    zb = at(b, 2, s[1]);
  return {
    x0: Math.min(xa, xb) - half,
    x1: Math.max(xa, xb) + half,
    z0: Math.min(za, zb) - b.rz,
    z1: Math.max(za, zb) + b.rz
  };
}
/** The lining (wall-lining.js) whose frame the body reaches without being wholly inside it: { l, mm, s } or null. Of the ends of the stretch the deeper one. */
function liningHit(w, b, L, Hh) {
  const Ln = wallLining(w);
  if (!Ln || b.across || (b.src.own || []).includes(w.id)) return null;
  let s = clipK(b, 0, 0, L);
  s = s && clipK(b, 2, -b.rz, Hh + b.rz, s[0], s[1]);
  if (!s) return null;
  let best = null;
  for (const l of Ln.linings)
    for (const q of s) {
      const y = at(b, 1, q);
      const mm = Math.min(l.frame.y1, y + b.ry) - Math.max(l.frame.y0, y - b.ry);
      if (mm <= 0.5 || (y - b.ry >= l.frame.y0 - EPS && y + b.ry <= l.frame.y1 + EPS)) continue;
      if (!best || mm > best.mm) best = { l, gap: Ln.gaps[l.gap], mm, s: q };
    }
  return best;
}
/** How deep the body goes from the cavity into the boards of the wall, mm (its axis is inside the wall): { mm, s, r0, r1 } (r0…r1 — the room between the boards) or null. */
function boardHit(w, b, sec, L, Hh) {
  if (b.across || (b.src.own || []).includes(w.id)) return null;
  let s = clipK(b, 0, 0, L);
  s = s && clipK(b, 2, 0, Hh, s[0], s[1]);
  s = s && clipK(b, 1, -w.th / 2, w.th / 2, s[0], s[1]);
  if (!s) return null;
  const cav = sec.filter(l => l.frame);
  if (!cav.length) return null;
  let best = null;
  for (const q of s) {
    const y = at(b, 1, q);
    // the room round the axis: up to the nearest layer that is neither a frame nor a free gap
    const hard = sec.filter(l => !l.frame && !(l.cls === 'air' && !/клей/i.test(l.m || '')));
    const r0 = Math.max(-1e9, ...hard.filter(l => (l.y0 + l.y1) / 2 < y).map(l => l.y1)),
      r1 = Math.min(1e9, ...hard.filter(l => (l.y0 + l.y1) / 2 >= y).map(l => l.y0));
    // the room must hold a frame: a pipe in the masonry of a composite wall is not judged here
    if (!cav.some(c => c.y0 >= r0 - EPS && c.y1 <= r1 + EPS)) continue;
    const gkl = l => l && l.cls === 'gkl';
    const mm = Math.max(
      hard.some(l => gkl(l) && Math.abs(l.y1 - r0) < EPS) ? r0 - (y - b.ry) : 0,
      hard.some(l => gkl(l) && Math.abs(l.y0 - r1) < EPS) ? y + b.ry - r1 : 0
    );
    if (mm > 0.5 && (!best || mm > best.mm)) best = { mm, s: q, r0, r1, y };
  }
  return best;
}
/** The body of a stud along the wall: [x0, x1]. */
const span = (x, dir, w = STUD_W) => (dir > 0 ? [x, x + w] : [x - w, x]);
/** Do two stretches along the wall overlap (a touch does not count). */
const hits = (p, q) => p[0] < q[1] - EPS && p[1] > q[0] + EPS;
/** The joints of the sheets of all sides and layers: [the place along the wall, the place by the distance from the start of the row, counted from fx0]. */
export function sheetJoints(sides, fx0) {
  const out = [];
  for (const sd of sides)
    for (const ly of sd.layers)
      for (const p of ly.pieces) if (p.x0 > ly.sx0 + 1 && p.x0 < ly.sx1 - 1) out.push([p.x0, p.x0 - ly.sx0 + fx0]);
  return out;
}
/** Is the stud at x (its flange to +x) under the joint q of sheetJoints. */
export const underJoint = (q, x) => (q[0] >= x - 10 && q[0] <= x + STUD_W + 10) || Math.abs(q[1] - x) <= 10;
/** Why a stud must stay where it is: '' — it may move. */
function staysWhy(c, joint) {
  if (c.k === 'door') return 'стойка у дверного проёма';
  if (c.k === 'op') return c.o && c.o.niche ? 'стойка у ниши' : 'стойка у проёма';
  if (c.k === 'join') return 'стойка примыкания стены';
  if (c.k === 'end') return 'крайняя стойка';
  return joint(c.x) ? 'стойка под стыком листов' : '';
}
/**
 * Fits the studs of a frame to the bodies of the routes: moves the ordinary ones, adds a stud where the pitch gets over the design one, reports
 * what cannot be solved. `xs` is changed in place: a moved stud has `mv` (its designed place), an added one — `add: true`.
 * @param {object} w wall
 * @param {{x:number,k:string,dir:number,o?:object}[]} xs the places of the studs (gklWall)
 * @param {object} o { step, fx0, fx1, Hh, L, sec (layers with y0, y1), bands: x => [[y0, y1]…] (the cavities of the frame there), sides (the sheet
 *   layout), trims — a frame that cuts a stud at a pass and closes it with trimmers itself:
 *   how much farther from the pass it stands, mm (0 — an ordinary frame), ops (the openings), rf (the reinforcement of a door stud) }
 * @returns {{moved:number,added:number,clash:object[],along:object[],wide:object[],by:string[]}} clash — see frameClash; along — the bodies that go through
 *   the studs; wide — the framed openings of the bodies wider than a bay ({ x0, x1, z0, z1, pass, wide }), by — what the studs gave way to
 */
export function fitStuds(w, xs, o) {
  const fit = { moved: 0, added: 0, clash: [], along: [], wide: [], by: [], tight: false };
  const bodies = wallBodies(w);
  if (!bodies.length) return fit;
  const { step, fx0, fx1, Hh } = o;
  const push = [];
  for (const b of bodies) {
    // a duct across a build-up: its frame has a framed pass of its own there (wall-buildup.js buildupPasses)
    if (o.trims && b.across && b.src.trim && !b.src.noTrim) continue;
    const li = liningHit(w, b, o.L, Hh);
    if (li) {
      fit.clash.push({ k: 'lining', b, mm: li.mm, s: li.s, y: at(b, 1, li.s), frame: li.l.frame, gap: li.gap });
      continue; // the pipe or the lining has to be moved: the studs are not fitted to it
    }
    const bd = boardHit(w, b, o.sec, o.L, Hh);
    if (bd) fit.clash.push({ k: 'board', b, mm: bd.mm, s: bd.s, y: bd.y, r0: bd.r0, r1: bd.r1 });
    if (!b.up && !b.across) fit.along.push(b);
    else push.push(b);
  }
  if (!push.length) return fit;
  // the joints of the sheets: a stud stands under a joint by its place, or by the same distance from the start of its row
  const joints = sheetJoints(o.sides, fx0);
  const joint = x => joints.some(q => underJoint(q, x));
  /** Does the frame of a build-up close the cut studs round this pass with trimmers itself. */
  const own = b => !!o.trims && b.across && !b.src.noTrim;
  const zones = push.map(b => {
    const m = new Map();
    return {
      b,
      /** wider than a bay and may be framed: the ordinary studs are cut there */
      wide: false,
      /** The place the body takes at x with the clearance g, over all cavities of the frame. */
      take(x, g) {
        const bs = o.bands(x),
          key = g + '|' + JSON.stringify(bs);
        // a frame with trimmers goes round the hole of a pass itself: farther from it (wall-buildup.js buildupPasses)
        if (own(b)) g += o.trims || 0;
        if (!m.has(key)) m.set(key, bs.map(([y0, y1]) => takes(b, y0, y1, g, Hh)).filter(Boolean));
        return m.get(key);
      }
    };
  });
  // a body wider than the bay between two studs: a duct or a flush panel gets a framed opening, anything else is told so
  for (const z of zones) {
    if (!z.b.across || own(z.b)) continue;
    const T = z.take((at(z.b, 0, 0) + at(z.b, 0, 1)) / 2, FRAME_GAP.min);
    if (!T.length || !T.some(t => t.x1 - t.x0 > step - STUD_W)) continue;
    z.big = Math.max(...T.map(t => t.x1 - t.x0)) - 2 * FRAME_GAP.min;
    if (!z.b.src.trim) continue;
    z.wide = true;
    const K = FRAME_GAP.keep - FRAME_GAP.min;
    fit.wide.push({
      x0: Math.min(...T.map(t => t.x0)) - K,
      x1: Math.max(...T.map(t => t.x1)) + K,
      z0: Math.min(...T.map(t => t.z0)) - FRAME_GAP.keep,
      z1: Math.max(...T.map(t => t.z1)) + FRAME_GAP.keep,
      pass: true,
      wide: true
    });
  }
  /** The heights of a stud: whole, or the parts over and under the opening it stands in. */
  const parts = c => {
    const q = (o.ops || []).find(p => c.x > p.x0 + 20 && c.x < p.x1 - 20);
    return q
      ? [
          [0, q.z0],
          [q.z1, Hh]
        ].filter(z => z[1] - z[0] > 50)
      : [[0, Hh]];
  };
  const width = c => (c.k === 'door' && o.rf && o.rf(c) === 'ps2' ? STUD_W2 : STUD_W);
  /** The bodies nearer than g to the stud c placed at x. */
  const near = (c, x, g) =>
    zones.filter(
      z =>
        !(z.wide && c.k === 'reg') &&
        z
          .take(x + c.dir * 25, g)
          .some(t => hits(span(x, c.dir, width(c)), [t.x0, t.x1]) && parts(c).some(p => p[0] < t.z1 && p[1] > t.z0))
    );
  const clear = (c, x) => !near(c, x, FRAME_GAP.keep).length;
  const apart = (c, x) =>
    xs.every(q => q === c || !hits(span(x, c.dir), span(q.x, q.dir, width(q)))) && x >= fx0 && x + STUD_W <= fx1;
  const sorted = () => xs.slice().sort((a, b) => a.x - b.x);
  /** The places beside the bodies where a stud (dir = 1) stands clear, nearest to x first. */
  const places = (c, x, lo, hi, g) =>
    zones
      .flatMap(z => z.take(x + 25, g))
      .flatMap(t => [Math.floor(t.x0 - STUD_W), Math.ceil(t.x1)])
      .filter(q => q > lo && q < hi && apart(c, q) && !near(c, q, g).length)
      .sort((a, b) => Math.abs(a - x) - Math.abs(b - x));
  for (const c of sorted()) {
    if (!near(c, c.x, FRAME_GAP.keep).length) continue;
    const bad = near(c, c.x, FRAME_GAP.min);
    const why = staysWhy(c, joint);
    if (!why) {
      const row = sorted(),
        i = row.indexOf(c);
      const lo = i ? row[i - 1].x : fx0,
        hi = i + 1 < row.length ? row[i + 1].x : fx1;
      const list = places(c, c.x, lo, hi, FRAME_GAP.keep);
      if (!list.length && bad.length) list.push(...places(c, c.x, lo, hi, FRAME_GAP.min));
      let best = list.find(q => q - lo <= step + 0.5 && hi - q <= step + 0.5),
        plus = null;
      // the pitch gets over the design one: one more stud in the wide bay, when that solves it (not for the sake of 3…10 mm)
      if (best == null && bad.length)
        for (const q of list) {
          const [p0, p1] = q - lo > step + 0.5 ? [lo, q] : [q, hi];
          const n = { x: 0, k: 'reg', dir: 1, add: true };
          const mid = Math.round((p0 + p1) / 2);
          const old = c.x;
          c.x = q; // the added one stands apart from the moved one
          const ok = x => x - p0 <= step + 0.5 && p1 - x <= step + 0.5 && apart(n, x) && clear(n, x);
          const x = ok(mid) ? mid : places(n, mid, p0, p1, FRAME_GAP.keep).find(ok);
          c.x = old;
          if (x == null) continue;
          best = q;
          plus = { ...n, x };
          break;
        }
      if (best != null) {
        // what the stud gives way to: the word for the names of the parts and the row of the properties
        const by = near(c, c.x, FRAME_GAP.keep)[0].b.src.word || PIPE_WORD;
        for (const [q, n] of [
          [c, 0],
          [plus, 1]
        ])
          if (q) {
            q.by = by;
            fit.by.push(by.nom);
            if (n) q.add = true;
          }
        c.mv = c.x;
        c.x = best;
        fit.moved++;
        if (plus) {
          xs.push(plus);
          fit.added++;
        }
        continue;
      }
    }
    for (const z of bad) {
      // a frame that closes the cut stud with trimmers (a build-up) is whole round the pass: no clash
      if (own(z.b)) continue;
      const t = z.take(c.x + c.dir * 25, 0).concat(z.take(c.x + c.dir * 25, FRAME_GAP.min))[0];
      const s = span(c.x, c.dir, width(c));
      fit.clash.push({
        k: 'stud',
        b: z.b,
        c,
        why: why || 'рядовую стойку некуда подвинуть',
        z,
        x: c.x,
        t,
        mm: Math.min(s[1] - t.x0, t.x1 - s[0]),
        ...(z.big && !z.wide ? { big: z.big, room: step - STUD_W } : {})
      });
    }
  }
  // how far the pipe itself has to go along the wall: past the studs that stay, on either side
  const still = xs.filter(c => staysWhy(c, joint));
  for (const h of fit.clash)
    if (h.k === 'stud') {
      const hc = h.c,
        hz = h.z;
      const t = hz.take(hc.x + hc.dir * 25, FRAME_GAP.keep)[0];
      const go = (sg, ok) => {
        let d = 0;
        for (let i = 0, n = ok ? 200 : 12; i < n; i++) {
          const p = [t.x0 + d, t.x1 + d];
          const st = (i ? still : [hc, ...still]).find(
            c => hits(p, span(c.x, c.dir, width(c))) && parts(c).some(q => q[0] < t.z1 && q[1] > t.z0)
          );
          if (st) {
            const s = span(st.x, st.dir, width(st));
            d += sg > 0 ? s[1] - p[0] : s[0] - p[1];
          } else {
            if (!ok) break;
            // past the other bodies in the wall, then on by 5 mm to the place that suits the element itself
            const o_ = zones
              .filter(q => q !== hz && q.b.id !== hz.b.id)
              .flatMap(q => q.take(hc.x + hc.dir * 25, 0))
              .find(q => hits(p, [q.x0, q.x1]) && q.z0 < t.z1 && q.z1 > t.z0);
            if (o_) d += sg > 0 ? o_.x1 - p[0] : o_.x0 - p[1];
            else {
              const free = ok(sg * Math.ceil(Math.abs(d) - EPS));
              if (free) break;
              if (free === null) return null;
              d += sg * 5;
            }
            if (t.x1 + d < fx0 || t.x0 + d > fx1) return null;
          }
          if (i === n - 1) return null;
        }
        const x = [t.x0 + d, t.x1 + d];
        if (x[0] < fx0 || x[1] > fx1) return null; // out of the frame
        if ((o.ops || []).some(q => !q.niche && x[0] < q.x1 && x[1] > q.x0 && t.z0 < q.z1 && t.z1 > q.z0)) return null; // into an opening
        return Math.ceil(Math.abs(d) - EPS);
      };
      h.minus = go(-1);
      h.plus = go(1);
      h.way = go;
      delete h.z;
      delete h.c;
    }
  xs.sort((a, b) => a.x - b.x);
  // for the shift of the whole layout (frame-shift.js): is an ordinary stud nearer than the clearance the program keeps, the places the bodies take
  const judged = z => !own(z.b) && !z.wide;
  fit.tight = xs.some(c => c.k === 'reg' && near(c, c.x, FRAME_GAP.keep).some(judged));
  fit.zones = g =>
    zones.filter(judged).flatMap(z => z.take((at(z.b, 0, 0) + at(z.b, 0, 1)) / 2, g).map(q => [q.x0, q.x1]));
  fit.jointX = xs.filter(c => c.k === 'reg' && joint(c.x)).map(c => c.x);
  return fit;
}
/**
 * The holes the bodies along the wall make in the webs of the studs, and the bodies that may not go through them (put into `fit.clash`).
 * @param {number} wid id of the wall
 * @param {object} fit result of fitStuds
 * @param {object[]} studs studs of the frame (gklWall)
 * @param {(x:number)=>number[][]} bands the cavities of the frame at x
 * @returns {{x:number,y:number,z:number,r:number,id:number,d:number,y0:number,y1:number}[]} holes: the web, the centre, the radius, the pipe
 */
export function studHoles(wid, fit, studs, bands) {
  const out = [];
  const seen = new Map();
  /** One clash of a kind for an element and a wall: the first place, the number of the studs. */
  const say = (k, b, st, q) => {
    const key = k + b.id;
    const h = seen.get(key);
    if (h) {
      h.xs.add(st.x);
      return;
    }
    const n = { k, b, x: st.x, xs: new Set([st.x]), ...q };
    seen.set(key, n);
    fit.clash.push(n);
  };
  for (const b of fit.along)
    for (const st of studs) {
      const d = b.B[0] - b.A[0];
      const s = (st.x + 0.5 - b.A[0]) / d; // at the web
      if (s < 0 || s > 1) {
        // a body that ends inside the stud: only what may not pass
        const sp = span(st.x, st.dir);
        const [xa, xb] = [Math.min(b.A[0], b.B[0]) - b.rx, Math.max(b.A[0], b.B[0]) + b.rx];
        if (b.src.thru || !hits([xa, xb], sp)) continue;
      }
      const q = Math.max(0, Math.min(1, s));
      const y = at(b, 1, q),
        z = at(b, 2, q);
      if (z + b.rz <= st.z0 || z - b.rz >= st.z1) continue;
      for (const [y0, y1] of bands(st.x + st.dir * 25)) {
        if (Math.max(0, y0 - y, y - y1) >= b.ry + FRAME_GAP.min - EPS) continue;
        if (!b.src.thru) {
          say('along', b, st, { s: q, y, y0, y1, mm: Math.min(y1, y + b.ry) - Math.max(y0, y - b.ry) });
          continue;
        }
        // a pipe that drains by itself: the holes go down from stud to stud with its slope, less than the least one — the water stays in it
        const fall = (b.A[2] - b.B[2]) / Math.hypot(d, b.B[1] - b.A[1]);
        if (b.src.fall && fall < b.src.fall - 1e-4) {
          say('slope', b, st, { s: q, y, fall, mm: b.src.fall - fall });
          continue;
        }
        const r = (b.src.rh || b.r) + FRAME_GAP.min;
        // the run that comes into the wall to its own rise (`own`) is drawn slanting from the room to the cavity: on the site it goes through the
        // middle of the web — the hole is put inside the web when it fits there by its size
        const own = (b.src.own || []).includes(wid) && 2 * r <= y1 - y0;
        if (own) {
          out.push({
            x: st.x,
            y: Math.max(y0 + r, Math.min(y1 - r, y)),
            z,
            r,
            id: b.id,
            d: b.src.d || Math.round(b.r * 2),
            y0,
            y1
          });
          continue;
        }
        if (y - r < y0 - EPS || y + r > y1 + EPS)
          say('hole', b, st, { s: q, y, y0, y1, r, mm: Math.max(y0 - (y - r), y + r - y1) });
        else out.push({ x: st.x, y, z, r, id: b.id, d: b.src.d || Math.round(b.r * 2), y0, y1 });
      }
    }
  return out;
}
/**
 * The clashes of the routes with the frames of the walls of the level that the program does not solve itself, by the element of the route.
 * @returns {Map<number, object[]>} id of the element → [{ w, k: 'stud' | 'along' | 'hole' | 'slope' | 'lining' | 'board', p (the place on the plan), mm (how deep), b
 *   (the body, `b.src` — as the element gave it), … }]: stud — why (the stud must stay), x (its place), minus / plus (the way of the pipe along the
 *   axis of the wall back / forth, mm; null — nowhere), way (sg, ok) — the same way past the other bodies of the wall to a place where ok(signed mm) holds (null — the end of the way), big / room (wider than the bay); along / hole — xs (the studs), r (the radius of the hole), y0…y1 (the web); lining — frame, gap
 *   (bands across the wall); board — r0…r1 (the room between the boards); y — the axis of the pipe across the wall
 */
export function frameClash() {
  const M = fbMemo();
  if (M.clash) return M.clash;
  const by = new Map();
  M.clash = by;
  if (!M.all.length) return by;
  for (const w of S.ents) {
    if (w.type !== 'wall' || !visible(w) || !wallBodies(w).length) continue;
    const G = gklWall(w);
    if (!G || !G.fit) continue;
    const wi = wallInfo(w);
    // one clash of a kind for an element and a wall (a route is many bodies): the deepest; the studs — each its own
    const one = new Map();
    for (const h of G.fit.clash) {
      const key = h.b.id + h.k + (h.k === 'stud' ? h.x : '');
      const was = one.get(key);
      if (!was || h.mm > was.mm) one.set(key, h);
    }
    for (const h of one.values()) {
      const s = h.s ?? 0.5;
      const x = h.k === 'stud' ? (h.t.x0 + h.t.x1) / 2 : at(h.b, 0, s),
        y = h.k === 'stud' ? at(h.b, 1, h.b.up ? 0 : 0.5) : at(h.b, 1, s);
      const rec = { ...h, w, p: add(add(w.a, mul(wi.u, x)), mul(wi.n, h.k === 'stud' && h.b.across ? 0 : y)) };
      if (!by.has(h.b.id)) by.set(h.b.id, []);
      by.get(h.b.id).push(rec);
    }
  }
  return by;
}
/**
 * The studs of a framed wall that never give way to a route (under a joint of the sheets, at the ends, at the openings, at the adjoining walls): an auto route
 * crosses the wall between them. The ordinary studs are not here — they move themselves (fitStuds).
 * @param {object} w wall
 * @returns {{x0:number,x1:number,z0:number,z1:number}[]} along the axis from w.a and in height from the bottom of the wall; [] — not a framed wall, a curved or a wedge one
 */
export function stayStuds(w) {
  const G = gklWall(w);
  if (!G || !G.fit) return [];
  const J = sheetJoints(G.sides, G.fx0);
  return G.studs
    .filter(
      s => !s.add && (!['reg', 'short'].includes(s.kind) || J.some(q => underJoint(q, s.dir > 0 ? s.x : s.x - STUD_W)))
    )
    .map(s => {
      const [x0, x1] = span(s.x, s.dir, s.rf === 'ps2' ? STUD_W2 : STUD_W);
      return { x0, x1, z0: s.z0, z1: s.z1 };
    });
}
/**
 * The remark about the fitted studs for the properties of the wall.
 * @param {object} w wall
 * @returns {{l:string, ro:string}|null} l — the caption, ro — «2», «2, добавлено 1», «1 (подрозетник, труба)»; null — nothing was fitted
 */
export function studFitRow(w) {
  if (!wallBodies(w).length) return null;
  const G = gklWall(w);
  if (!G || !G.fit || !G.fit.moved) return null;
  const by = [...new Set(G.fit.by)];
  const pipes = by.every(q => q === PIPE_WORD.nom);
  return {
    l: pipes ? 'Стойки подвинуты под трубы' : 'Стойки подвинуты',
    ro: `${G.fit.moved}${G.fit.added ? `, добавлено ${G.fit.added}` : ''}${pipes ? '' : ` (${by.join(', ')})`}`
  };
}
