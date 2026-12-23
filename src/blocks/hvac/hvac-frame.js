/**
 * blocks/hvac/hvac-frame.js
 *
 * The ducts and the lines of the air conditioners against the frame of the framed walls (XT.duct / acl / ac.frameBodies — building/walls/frame-bodies.js) and
 * their remarks. The rule of the owner of 2026-12-23: across the wall — between the studs (an ordinary stud gives way), a duct wider than the bay gets a
 * framed opening; along the wall through the studs — only a drain up to Ø20 whose holes keep the slope, a freon pair in its insulation and a duct never;
 * upright inside the wall — as the pipes.
 */
import { frameClash, frameIssues } from '../building/index.js';
import { ACL_IMIN, aclPair, aclZ, drainOf } from './ac-lines.js';
import { acExact, acLineSet, acPipes, acPortW } from './air-conditioners.js';
import { ductPath3 } from './air-units.js';
import { rectDuctRuns } from './duct-fittings.js';

/** The largest drain that may go through the studs, mm (the rule of the pipes of water and heating: plumbing/pipe-frame.js). */
const DRAIN_THRU = 20;
const LINE = { nom: 'трасса', acc: 'трассу', gen: 'трассы' };
const DUCT = { nom: 'воздуховод', acc: 'воздуховод', gen: 'воздуховода' };
/** Why the freon pair does not go through the studs (after «… сквозь стойки каркаса:»). */
const NO_FREON = 'фреоновую пару в изоляции сквозь стойки не ведут';

/** A capsule per run of the points, with the common data. */
const lineRuns = (pts, r, o) =>
  pts
    .slice(1)
    .map((b, i) => ({ a: pts[i], b, r, i, ...o }))
    .filter(q => Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1], q.b[2] - q.a[2]) >= 1);
/** The two tubes of a freon pair: `side(dx)` — the axis moved across, g — half the distance between them. */
const freonPair = (side, g, pp, ins) =>
  [
    [-g, pp[2]],
    [g, pp[3]]
  ].flatMap(([dx, d]) =>
    lineRuns(side(dx, 0), d / 2 + ins, { d, label: 'Фреоновая трасса', word: LINE, no: NO_FREON, noTrim: true })
  );
/** A drain of the outer diameter d; fall — the least slope (none — a pump lifts the water). */
const drainRuns = (pts, d, fall) =>
  lineRuns(pts, d / 2, {
    rh: d / 2,
    d,
    thru: d <= DRAIN_THRU,
    label: `Дренаж кондиционера Ø${d}`,
    word: { nom: 'дренаж', acc: 'дренаж', gen: 'дренажа' },
    no: `сквозь стойки проходит только дренаж до Ø${DRAIN_THRU}`,
    noTrim: true,
    ...(fall ? { fall } : {})
  });
/**
 * The bodies of a line of an air conditioner (XT.acl.frameBodies).
 * @param {object} e line
 * @returns {object[]}
 */
export function aclFrameBodies(e) {
  if (!e.pts || e.pts.length < 2) return [];
  if (e.kind === 'freon') {
    const { pp, ins, g, side } = aclPair(e);
    return freonPair(side, g, pp, ins);
  }
  const zs = aclZ(e);
  return drainRuns(
    e.pts.map((p, i) => [p.x, p.y, zs[i]]),
    drainOf(e).d,
    e.dest === 'pump' ? 0 : ACL_IMIN
  );
}
/**
 * The bodies of the line set a unit draws itself (XT.ac.frameBodies). It is drawn level, with one height for the whole route: the slope is not judged.
 * @param {object} e air conditioner
 * @returns {object[]}
 */
export function acFrameBodies(e) {
  const L = acLineSet(e);
  if (!L) return [];
  return [
    ...(L.sepF ? [] : freonPair(L.off, 14, acPipes(e), 9)),
    ...(L.sepD ? [] : drainRuns(L.off(0, -38), acExact(e) ? acPortW(e, 'cond').d : 16, 0))
  ];
}
/**
 * The bodies of a duct with its insulation (XT.duct.frameBodies): a capsule per run of a round one, a box — of a rectangular one.
 * @param {object} e duct
 * @returns {object[]}
 */
export function ductFrameBodies(e) {
  if (!e.pts || e.pts.length < 2) return [];
  const q = ductPath3(e),
    ins = +e.ins || 0;
  const o = { word: DUCT, no: 'воздуховод сквозь стойки не ведут', trim: true };
  if (e.shape !== 'rect')
    return +e.d > 0
      ? lineRuns(q, e.d / 2 + ins, { ...o, d: +e.d, label: `${e.flex ? 'Гибкий воздуховод' : 'Воздуховод'} Ø${e.d}` })
      : [];
  if (!(+e.w > 0 && +e.hh > 0)) return [];
  const mul3 = (v, k) => v.map(c => c * k);
  return rectDuctRuns(q).map((g, i) => ({
    ...o,
    a: g.a,
    b: g.b,
    i,
    sec: [mul3(g.s, e.w / 2 + ins), mul3(g.u, e.hh / 2 + ins)],
    label: `Воздуховод ${e.w}×${e.hh}`
  }));
}
/** The remarks about a duct or a line on the frame of a wall (the rule «hvac-frame»); [] — none. */
export const hvacFrameIssues = e => (frameClash().has(e.id) ? frameIssues(e) : []);
