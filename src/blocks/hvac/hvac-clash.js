/**
 * blocks/hvac/hvac-clash
 *
 * Collisions of air ducts (with insulation) with other ducts, pipes, AC lines and units, ventilation units,
 * beams, columns, the slab, the false ceiling and walls (sleeves), plus the ventilation quantities that follow
 * from the same geometry (fittings, insulation, hangers, wall penetrations, flexible connectors).
 * Duct z is the AXIS height (build3 draws the section centred on z); units are mm.
 */
import { S, documentState, visible } from '../../core/document.js';
import { P, clamp, dist, inPoly, segPt, segSeg } from '../../core/geom.js';
import { query, queryAny } from '../../core/query.js';
import { byId, computeType, lvCur, opInfo, structBox, typeOf } from '../building/index.js';
import { PSYS, pipeZ } from '../plumbing/index.js';
import { DEVK, LP, ductArea, ductLen, ductPerim, ductW, plen, secTxt, sizeWH } from '../routing/index.js';
import { aclD, aclZ } from './ac-lines.js';
import { avFc, avFcDrawn, avSlabU, hvHooksAv } from './air-calc.js';
import { acDim, acZ } from './air-conditioners.js';
import { hvSpigots } from './air-units.js';
import { nvCapRectH, nvCapRound, nvHangRows, nvHangStep } from './duct-catalog.js';
import { ductTurns } from './duct-fittings.js';
import { ductJoints3, flexTrace } from './duct-joints.js';
import { ductWallCrossings, penetrationRows, wallPassKind } from './duct-penetrations.js';
import { isPvc } from './pvc-ducts.js';
import { RF_KIND } from './rect-fittings.js';

const HC_TOL = 2, // mm: overlap up to this is touching
  HC_SOFT = 50, // mm: assembly clearance
  HC_JOIN = 30, // mm: ends closer than this are a connection
  HC_CONN = 150, // mm: a duct end this close to a unit is its connection
  HC_FLEX = 5; // mm: a hose bends away: only a contact (not the assembly clearance; its own detour under a beam keeps ~11 mm at the edge) is a remark
const HC_NAME = {
  duct: ['воздуховод', 'воздуховода'],
  fduct: ['гибкий воздуховод', 'гибкого воздуховода'],
  pipe: ['трубу', 'трубы'],
  freon: ['линию фреона', 'линии фреона'],
  drain: ['дренаж кондиционера', 'дренажа кондиционера'],
  beam: ['ригель', 'ригеля'],
  col: ['колонну', 'колонны'],
  ac: ['кондиционер', 'кондиционера'],
  vunit: ['установку', 'установки'],
  vfan: ['вентилятор', 'вентилятора']
};
const hcCache = { key: null, v: null };

const hcSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const hcDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const hcV = (p, z) => [p.x, p.y, z];
/** Closest points of 3D segments p1q1 and p2q2: { v: c2 - c1, c1, c2 }. */
function hcClosest(p1, q1, p2, q2) {
  const d1 = hcSub(q1, p1),
    d2 = hcSub(q2, p2),
    r = hcSub(p1, p2);
  const a = hcDot(d1, d1),
    e = hcDot(d2, d2),
    f = hcDot(d2, r),
    c = hcDot(d1, r),
    b = hcDot(d1, d2),
    den = a * e - b * b;
  let s = 0,
    t = 0;
  if (a < 1e-9) t = e < 1e-9 ? 0 : clamp(f / e, 0, 1);
  else if (e < 1e-9) s = clamp(-c / a, 0, 1);
  else {
    s = den > 1e-9 ? clamp((b * f - c * e) / den, 0, 1) : 0;
    t = (b * s + f) / e;
    if (t < 0) {
      t = 0;
      s = clamp(-c / a, 0, 1);
    } else if (t > 1) {
      t = 1;
      s = clamp((b - c) / a, 0, 1);
    }
  }
  const c1 = p1.map((v, i) => v + d1[i] * s),
    c2 = p2.map((v, i) => v + d2[i] * t);
  return { v: hcSub(c2, c1), c1, c2, d: Math.hypot(...hcSub(c2, c1)) };
}
const hcPolyDist = (p, poly) => Math.min(...poly.map((a, i) => dist(p, segPt(a, poly[(i + 1) % poly.length], p))));

/** Half sizes of a duct section with insulation: plan half width and half height. */
const hcHalf = e => {
  const ins = e.ins || 0;
  return { hw: ductW(e) / 2 + ins, hh: (e.shape === 'rect' ? e.hh : e.d) / 2 + ins };
};
const hcDev = id => {
  const d = id != null ? byId(id) : null;
  return d && d.type === 'dev' ? d : null;
};
/**
 * Axis segments of a duct, including the vertical drops to linked terminals (as build3 draws them). A flexible duct
 * goes by its real 3D route: with the heights of its points and the detours, rounded like in the model and on the plan.
 */
function hcDuctSegs(e) {
  const z = e.z || 0,
    segs = [];
  let ends = [z, z];
  if (e.flex) {
    const q = flexTrace(e);
    for (let i = 1; i < q.length; i++) segs.push({ a: q[i - 1], b: q[i] });
    ends = [q[0][2], q[q.length - 1][2]];
  } else for (let i = 1; i < e.pts.length; i++) segs.push({ a: hcV(e.pts[i - 1], z), b: hcV(e.pts[i], z) });
  [
    [e.from, e.pts[0], ends[0]],
    [e.to, e.pts[e.pts.length - 1], ends[1]]
  ].forEach(([id, p, zp]) => {
    const d = hcDev(id);
    if (d && Math.abs((d.z || 0) - zp) > 1) segs.push({ a: hcV(p, zp), b: hcV(p, (d.z || 0) - 15), drop: true });
  });
  return segs;
}
/**
 * Where a flexible duct is joined to a unit or to a main duct: [{ p (3D), R, main: id, unit: id }]. A closest approach
 * inside such a zone is the joint itself (the hose on its spigot, the tap on its main, the neighbours at one unit).
 */
function hcZones(e, h) {
  if (!e.flex) return [];
  const q = flexTrace(e),
    R0 = Math.max(h.hw, h.hh);
  const out = [];
  ductJoints3(e).forEach((j, i) => {
    if (!j) return;
    const p = i === 0 ? q[0] : q[q.length - 1];
    if (j.kind === 'spigot') out.push({ p, R: 3 * R0 + HC_JOIN, main: null, unit: j.q.e.id });
    else {
      const M = hcHalf(j.M);
      out.push({ p, R: Math.max(M.hw, M.hh) + 2 * R0 + HC_JOIN, main: j.M.id, unit: null });
    }
  });
  return out;
}
/** The closest approach r of bodies A and B lies in a joint zone of a flexible duct: not a collision. */
function hcInJoint(A, B, r) {
  const d3 = (a, b) => Math.hypot(...hcSub(a, b));
  const za = A.zones || [],
    zb = B.zones || [];
  return (
    za.some(z => z.main === B.e.id && d3(r.c1, z.p) < z.R) ||
    zb.some(z => z.main === A.e.id && d3(r.c2, z.p) < z.R) ||
    za.some(a => a.unit != null && zb.some(b => b.unit === a.unit && d3(r.c1, a.p) < a.R && d3(r.c2, b.p) < b.R))
  );
}
const hcSecName = e => `${e.sys || ''} ${secTxt(e)}`.trim();

/** Linear bodies: ducts, pipes and AC lines as { e, kind, label, segs, hw, hh, flex, zones, devs }. */
function hcBodies(vis) {
  const out = { ducts: [], other: [] };
  for (const e of vis) {
    if (!e.pts || e.pts.length < 2) continue;
    if (e.type === 'duct')
      out.ducts.push({
        e,
        kind: 'duct',
        label: hcSecName(e),
        segs: hcDuctSegs(e),
        ...hcHalf(e),
        flex: !!e.flex,
        devs: new Set([e.from, e.to])
      });
    else if (e.type === 'pipe' || e.type === 'acl') {
      const zs = e.type === 'pipe' ? pipeZ(e) : aclZ(e),
        r = (e.type === 'pipe' ? e.d || 20 : aclD(e) + 20) / 2;
      out.other.push({
        e,
        kind: e.type === 'pipe' ? 'pipe' : e.kind === 'drain' ? 'drain' : 'freon',
        label: e.type === 'pipe' ? `${(PSYS[e.sys] || {}).n || ''} Ø${e.d || ''}`.trim() : '',
        segs: e.pts.slice(1).map((p, i) => ({ a: hcV(e.pts[i], zs[i]), b: hcV(p, zs[i + 1]) })),
        hw: r,
        hh: r
      });
    }
  }
  for (const D of out.ducts) D.zones = hcZones(D.e, D);
  return out;
}
/** Box obstacles: beams, columns, indoor AC units, ventilation units and fans. */
function hcBoxes(vis) {
  const out = [];
  for (const e of vis) {
    let poly, z0, z1, kind;
    if (e.type === 'col' || e.type === 'beam') {
      const b = structBox(e);
      if (!b) continue;
      ({ poly, z0, z1 } = b);
      kind = e.type;
    } else if (e.type === 'ac' && e.p && ['split', 'duct', 'cassette'].includes(e.kind)) {
      const D = acDim(e),
        z = acZ(e);
      poly = [LP(e, -D[0] / 2, 0), LP(e, D[0] / 2, 0), LP(e, D[0] / 2, D[1]), LP(e, -D[0] / 2, D[1])];
      [z0, z1, kind] = [z, z + D[2], 'ac'];
    } else if (e.type === 'dev' && (e.kind === 'vunit' || e.kind === 'vfan')) {
      const s = sizeWH(e.size || DEVK[e.kind].size),
        z = e.z || 0;
      const w = e.kind === 'vunit' ? s.w : 520,
        h = e.kind === 'vunit' ? s.h : s.d + 92;
      poly = [LP(e, -w / 2, -h / 2), LP(e, w / 2, -h / 2), LP(e, w / 2, h / 2), LP(e, -w / 2, h / 2)];
      [z0, z1, kind] = e.kind === 'vunit' ? [z - 380, z - 60, 'vunit'] : [z - 300 - h / 2, z - 300 + h / 2, 'vfan'];
    } else continue;
    out.push({ e, poly, z0, z1, kind });
  }
  return out;
}

/** Segment pair of two ducts that meet at an end (a connection, not a collision). */
function hcConnected(sa, sb, A, B) {
  // a branch on the side of the main (a saddle, a flexible tap) ends on its wall: up to the radius of the main
  const tol = HC_JOIN + Math.max(A.hh, B.hh, A.hw, B.hw);
  return (
    [sa.a, sa.b].some(p => hcClosest(p, p, sb.a, sb.b).d <= tol) ||
    [sb.a, sb.b].some(p => hcClosest(p, p, sa.a, sa.b).d <= tol)
  );
}
/** Gap between two bodies from the closest axis points: negative = overlap, mm. */
function hcGap(r, A, B) {
  if (r.d < 1e-6) return -(Math.min(A.hw, A.hh) + Math.min(B.hw, B.hh));
  const z = Math.abs(r.v[2]) / r.d,
    ext = h => z * h.hh + Math.sqrt(1 - z * z) * h.hw;
  return r.d - ext(A) - ext(B);
}
/** Worst (smallest) gap of a moving section (round for a hose) to a box obstacle, sampled along the segment. */
function hcBoxGap(seg, A, bx) {
  const L = Math.hypot(...hcSub(seg.b, seg.a)),
    n = clamp(Math.ceil(L / 25), 1, 400);
  let best = null;
  for (let i = 0; i <= n; i++) {
    const q = seg.a.map((v, k) => v + ((seg.b[k] - v) * i) / n),
      p = P(q[0], q[1]);
    let gap;
    if (A.flex) {
      // a hose is a round section on a sloped axis: the distance from the axis point to the box minus the radius
      const dp = inPoly(p, bx.poly) ? 0 : hcPolyDist(p, bx.poly),
        dz = Math.max(bx.z0 - q[2], q[2] - bx.z1, 0);
      gap =
        dp > 0 || dz > 0
          ? Math.hypot(dp, dz) - A.hw
          : -Math.min(hcPolyDist(p, bx.poly), q[2] - bx.z0, bx.z1 - q[2]) - A.hw;
    } else {
      const gp = (inPoly(p, bx.poly) ? 0 : hcPolyDist(p, bx.poly)) - A.hw,
        gz = Math.max(bx.z0 - q[2], q[2] - bx.z1, 0) - A.hh;
      gap = gp < 0 && gz < 0 ? Math.max(gp, gz) : Math.hypot(Math.max(gp, 0), Math.max(gz, 0));
    }
    if (!best || gap < best.gap) best = { gap, p, z: q[2] };
  }
  return best;
}
function hcWallFlags(w) {
  const t = typeOf(w),
    ms = t ? (t.layers || []).map(l => l.m || '').join('|') : '',
    th = w.th || (t ? computeType(t).total : 0);
  const k = !t
    ? 'other'
    : t.kind === 'knauf' || /ПГП/.test(ms)
      ? 'gkl'
      : /Газобетон/.test(ms)
        ? 'gas'
        : /Кирпич/.test(ms)
          ? 'brick'
          : /Железобетон/.test(ms)
            ? 'concrete'
            : 'other';
  return {
    load: w.load != null ? !!w.load : k === 'concrete' || (k === 'brick' && th >= 250),
    ext: w.ext != null ? !!w.ext : k !== 'gkl' && k !== 'other' && th >= 180
  };
}
/** Rough opening (door, window, shaped opening) of wall w that contains plan point p at heights z0..z1 (z0 null: any height). */
function hcInOpening(w, p, z0, z1) {
  for (const o of query(['door', 'window', 'opening'])) {
    if (o.host !== w.id) continue;
    const I = opInfo(o);
    if (I && inPoly(p, I.rect) && (z0 == null || (z0 >= (o.sill || 0) - HC_TOL && z1 <= (o.sill || 0) + o.h + HC_TOL)))
      return true;
  }
  return false;
}

/** The word for a duct in a message: hose or duct. */
const hcWho = A => (A.flex ? 'Гибкий воздуховод' : 'Воздуховод');
function hcFind() {
  const out = [],
    vis = S.ents.filter(visible),
    { ducts, other } = hcBodies(vis);
  if (!ducts.length) return out;
  const slabZ = avSlabU(),
    cand = [];
  const mid3 = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  // ducts joined through an inline part (silencer, reducer, tee) meet at the part, not at each other
  const viaPart = new Set();
  if (hvHooksAv.spigots)
    for (const u of vis) {
      if (u.type !== 'hvu' || !['sil', 'red', 'tee', ...Object.keys(RF_KIND)].includes(u.kind)) continue;
      const sp = hvHooksAv.spigots(u);
      const at = ducts
        .filter(D => [D.e.pts[0], D.e.pts[D.e.pts.length - 1]].some(p => sp.some(q => dist(p, P(q.p[0], q.p[1])) < 80)))
        .map(D => D.e.id);
      for (const a of at) for (const b of at) if (a !== b) viaPart.add(a + ':' + b);
    }
  // duct against ducts, pipes, AC lines: each element pair once per place, the worst gap first
  for (const A of ducts)
    for (const B of [...ducts, ...other]) {
      if (B.kind === 'duct' && B.e.id <= A.e.id) continue;
      if (B.kind === 'duct' && viaPart.has(A.e.id + ':' + B.e.id)) continue;
      for (const sa of A.segs)
        for (const sb of B.segs) {
          // a rigid pair meets at an end; a flexible duct is exempt only inside its own joint (hcZones)
          if (B.kind === 'duct' && !A.flex && !B.flex && hcConnected(sa, sb, A, B)) continue;
          const r = hcClosest(sa.a, sa.b, sb.a, sb.b),
            gap = hcGap(r, A, B);
          if (gap < (A.flex || B.flex ? HC_FLEX : HC_SOFT) && !((A.flex || B.flex) && hcInJoint(A, B, r)))
            cand.push({ A, B, gap, m: mid3(r.c1, r.c2) });
        }
    }
  // duct against boxes
  const boxes = hcBoxes(vis);
  for (const A of ducts)
    for (const bx of boxes) {
      if (A.devs.has(bx.e.id)) continue;
      const ends = [A.e.pts[0], A.e.pts[A.e.pts.length - 1]];
      if (
        bx.kind !== 'col' &&
        bx.kind !== 'beam' &&
        ends.some(p => inPoly(p, bx.poly) || hcPolyDist(p, bx.poly) <= HC_CONN)
      )
        continue; // the connection of the unit
      let best = null;
      for (const sg of A.segs) {
        const g = hcBoxGap(sg, A, bx);
        if (!best || g.gap < best.gap) best = g;
      }
      if (best && best.gap < (A.flex ? HC_FLEX : HC_SOFT))
        cand.push({ A, B: bx, gap: best.gap, m: [best.p.x, best.p.y, best.z] });
    }
  cand.sort((a, b) => a.gap - b.gap);
  const seen = [];
  for (const c of cand) {
    const bid = c.B.e.id;
    if (seen.some(s => s.a === c.A.e.id && s.b === bid && Math.hypot(s.x - c.m[0], s.y - c.m[1]) < 300)) continue;
    seen.push({ a: c.A.e.id, b: bid, x: c.m[0], y: c.m[1] });
    const hard = c.gap < -HC_TOL,
      bk = c.B.kind === 'duct' && c.B.e.flex ? 'fduct' : c.B.kind,
      nm = HC_NAME[bk],
      lab = c.B.label != null && c.B.label !== '' ? ' ' + c.B.label : c.B.label === '' ? '' : ' №' + bid;
    const msg = hard
      ? `${hcWho(c.A)} ${c.A.label} пересекает ${nm[0]}${lab} (на ${Math.round(-c.gap)} мм)`
      : `${hcWho(c.A)} ${c.A.label}: зазор до ${nm[1]}${lab} ${Math.round(Math.max(0, c.gap))} мм, нужно не менее ${c.A.flex || bk === 'fduct' ? HC_FLEX : HC_SOFT}`;
    out.push({
      kind: hard ? 'hard' : 'soft',
      lvl: hard ? 'bad' : 'warn',
      a: c.A.e.id,
      b: bid,
      p: P(c.m[0], c.m[1]),
      z: Math.round(c.m[2]),
      msg
    });
  }
  const walls = query('wall', e => e.a && e.b, vis);
  for (const A of ducts) {
    const e = A.e,
      hor = A.segs.filter(s => !s.drop),
      top = Math.max(...hor.map(s => Math.max(s.a[2], s.b[2]))) + A.hh;
    // slab; the piece of a riser link (vent-links) goes through the slab by the hole the link makes — not a clash
    const pierce = e.rlk != null && A.segs.every(s => Math.hypot(s.a[0] - s.b[0], s.a[1] - s.b[1]) < 2.5);
    if (!pierce && top > slabZ + HC_TOL) {
      const s = hor.reduce((m, t) => (Math.max(t.a[2], t.b[2]) > Math.max(m.a[2], m.b[2]) + 1e-9 ? t : m), hor[0]);
      out.push({
        kind: 'slab',
        lvl: 'bad',
        a: e.id,
        b: null,
        p: P((s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2),
        z: Math.round(top),
        msg: `${hcWho(A)} ${A.label}: верх +${Math.round(top)} выше низа плиты +${Math.round(slabZ)} (на ${Math.round(top - slabZ)} мм)`
      });
    }
    // false ceiling: lowest ceiling over the sample point (avFc: drawn ceiling or default drop below the slab), skipping the terminal ends
    let worst = null;
    const anyCeil = queryAny('ceil', c => visible(c));
    const endPts = [
      [e.pts[0], e.from],
      [e.pts[e.pts.length - 1], e.to]
    ].filter(([, id]) => hcDev(id));
    for (const s of hor) {
      const L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]),
        n = Math.max(1, Math.ceil(L / 100));
      for (let i = 0; i <= n; i++) {
        const p = P(s.a[0] + ((s.b[0] - s.a[0]) * i) / n, s.a[1] + ((s.b[1] - s.a[1]) * i) / n);
        if (endPts.some(([q]) => dist(p, q) < 150)) continue;
        const bot = s.a[2] + ((s.b[2] - s.a[2]) * i) / n - A.hh;
        // where the project has drawn ceilings, a point between them lies over a wall: no ceiling to clash with
        const ch = anyCeil ? avFcDrawn(p) : avFc(p);
        if (ch == null) continue;
        const depth = ch - bot;
        if (depth > HC_TOL && (!worst || depth > worst.depth)) worst = { depth, p, ch, bot };
      }
    }
    if (worst)
      out.push({
        kind: 'ceil',
        lvl: 'warn',
        a: e.id,
        b: null,
        p: worst.p,
        z: Math.round(worst.bot),
        msg: `${hcWho(A)} ${A.label}: низ +${Math.round(worst.bot)} ниже потолка +${Math.round(worst.ch)} на ${Math.round(worst.depth)} мм`
      });
    // walls: one sleeve per crossing
    const g = 2 * ((e.ins || 0) + 25),
      hole = e.shape === 'rect' ? `${Math.round(e.w + g)}×${Math.round(e.hh + g)}` : `Ø${Math.round(e.d + g)}`;
    const done = [];
    for (const w of walls) {
      const w0 = w.z || 0,
        w1 = w0 + (w.h || S.ceil || 2700);
      for (const s of hor) {
        const p = segSeg(P(s.a[0], s.a[1]), P(s.b[0], s.b[1]), w.a, w.b);
        if (!p) continue;
        // the axis height where the duct crosses the wall (a flexible duct goes at a slope)
        const lh = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]),
          zc = s.a[2] + (s.b[2] - s.a[2]) * (lh > 1e-6 ? Math.hypot(p.x - s.a[0], p.y - s.a[1]) / lh : 0),
          lo = zc - A.hh,
          hi = zc + A.hh;
        if (Math.min(hi, w1) - Math.max(lo, w0) <= 0) continue;
        if (done.some(d => d.w === w.id && dist(d.p, p) < 150) || hcInOpening(w, p, lo, hi)) continue;
        done.push({ w: w.id, p });
        const f = hcWallFlags(w),
          warn = f.load || f.ext;
        // a flexible duct through a wall where no pass (hole, foam) is made: a remark of its own
        // (the pass module leaves out a crossing in the plan area of an opening whatever the height: not judged here)
        if (
          e.flex &&
          !ductWallCrossings(e).some(c => c.w === w && dist(c.p, p) < 150) &&
          !hcInOpening(w, p, null, null)
        ) {
          out.push({
            kind: 'wall',
            lvl: 'warn',
            a: e.id,
            b: w.id,
            p,
            z: Math.round(zc),
            hole,
            msg: `${hcWho(A)} ${A.label} пересекает стену №${w.id} без проходки (участок круче 60° к стене): отверстие не предусмотрено`
          });
          continue;
        }
        out.push({
          kind: 'wall',
          lvl: warn ? 'warn' : 'info',
          a: e.id,
          b: w.id,
          p,
          z: Math.round(zc),
          hole,
          msg: `${hcWho(A)} ${A.label} проходит через ${warn ? (f.load ? 'несущую' : 'наружную') + ' стену' : 'стену'} №${w.id}: ${wallPassKind(w) === 'frame' ? 'обход в каркасе' : e.shape === 'rect' ? 'вырезка проёма' : 'алмазное бурение'} ${hole}${warn ? ', отверстие согласовать с конструктором' : ''}`
        });
      }
    }
  }
  return out;
}

/**
 * Collisions of the ducts on the current level, cached by docVer (opts.fresh recomputes).
 * Returns [{ kind: 'hard'|'soft'|'slab'|'ceil'|'wall', lvl: 'bad'|'warn'|'info', a, b, p, z, msg, hole? }].
 */
export function hvacClashes(opts) {
  const key = documentState.docVer + ':' + lvCur().id;
  if (hcCache.key !== key || (opts && opts.fresh)) {
    hcCache.v = hcFind();
    hcCache.key = key;
  }
  return hcCache.v;
}
/** Model check: 'bad' and 'warn' duct collisions go to validate(); wall crossings with 'info' do not. */
export function hvacClashIssues(add_) {
  for (const r of hvacClashes())
    if (r.lvl !== 'info') {
      const e = byId(r.a);
      if (e) add_(e, r.lvl, r.msg, r.p);
    }
}

/**
 * Hangers of a rigid duct by the step of СП 73.13330.2016 (6 m round up to Ø630 / rectangular up to the perimeter 1600,
 * else 4 m / 3 m; 4.5 m on a vertical piece) and the set of a hanger (clamp or traverse with studs): [{ name, u, q }].
 * Where the norm asks for it, one more hanger at every turn.
 * @param {object} e the duct
 */
function ductHangRows(e) {
  const sec = e.shape === 'rect' ? { shape: 'rect', w: +e.w, hh: +e.hh } : { shape: 'round', d: +e.d };
  const H = nvHangStep(sec, false);
  const n = Math.ceil(plen(e.pts) / H.step - 1e-9) + (H.extra ? ductTurns(e).length : 0);
  return nvHangRows(sec, Math.max(1, n)).map(r => ({ name: r.name, u: r.u, q: r.q }));
}
/** The catalogue length of the cap of a duct end for its name: round «, L=50 мм» (НЕВАТОМ стр. 34), rectangular «, H=75 мм» (стр. 21). */
function capDim(e) {
  if (isPvc(e) || e.flex) return '';
  return e.shape === 'rect'
    ? `, H=${nvCapRectH(e.join, +e.w, +e.hh)} мм`
    : `, L=${nvCapRound(+e.d).L} мм, t=${String(nvCapRound(+e.d).t).replace('.', ',')} мм`;
}
const HC_GRP = ['Фасонные части', 'Изоляция', 'Крепёж', 'Проходки', 'Гибкие вставки'];
const hcSizeTxt = s => {
  const w = sizeWH(s);
  return w.round ? `Ø${w.d}` : `${w.w}×${w.h}`;
};
/**
 * Ventilation quantities of the current level beyond duct length and bends: [{ grp, name, u, q, ids }].
 * Terminals are not repeated here: the specification already counts them as devices.
 */
export function hvacQty() {
  const rows = new Map();
  const put = (grp, name, u, q, ids) => {
    const k = grp + '|' + name;
    if (!rows.has(k)) rows.set(k, { grp, name, u, q: 0, ids: [] });
    const r = rows.get(k);
    r.q += q;
    r.ids.push(...ids);
  };
  const vis = S.ents.filter(visible),
    ds = vis.filter(e => e.type === 'duct' && e.pts && e.pts.length > 1);
  for (const e of ds) {
    const st = secTxt(e),
      sy = e.sys || '';
    if (e.ins > 0)
      put('Изоляция', `Изоляция воздуховодов ${e.ins} мм`, 'м²', (ductPerim(e) * ductLen(e)) / 1000, [e.id]);
    if (plen(e.pts) > 0 && !isPvc(e)) {
      if (e.flex || /Гибкий|Полужёсткий/.test(e.mat || ''))
        put('Крепёж', 'Подвес воздуховода (шаг 1,5 м)', 'шт', Math.ceil(plen(e.pts) / 1500 - 1e-9), [e.id]);
      else for (const r of ductHangRows(e)) put('Крепёж', r.name, r.u, r.q, [e.id]);
    }
    for (const [p, id] of [
      [e.pts[0], e.from],
      [e.pts[e.pts.length - 1], e.to]
    ]) {
      const q = hcV(p, e.z || 0);
      const hit = []; // other ducts touching this end: { B, atEnd }
      for (const B of ds) {
        if (B === e) continue;
        const t2 = HC_JOIN + Math.abs((e.shape === 'rect' ? e.hh : e.d) - (B.shape === 'rect' ? B.hh : B.d)) / 2;
        const onB = B.pts.slice(1).some((b, i) => hcClosest(q, q, hcV(B.pts[i], B.z || 0), hcV(b, B.z || 0)).d <= t2);
        if (!onB) continue;
        const atEnd = [B.pts[0], B.pts[B.pts.length - 1]].some(
          x => hcClosest(q, q, hcV(x, B.z || 0), hcV(x, B.z || 0)).d <= t2
        );
        hit.push({ B, atEnd });
      }
      const same = hit.filter(h => h.B.sys === e.sys);
      if (same.length) {
        const ends = same.filter(h => h.atEnd);
        if (same.some(h => !h.atEnd) || ends.length > 1) {
          // a tee: this end lands on a duct segment (counted by the branch), or three ends meet (counted once)
          if (same.some(h => !h.atEnd)) {
            const m = same.find(h => !h.atEnd).B;
            put('Фасонные части', `Тройник${isPvc(m) ? ' ПВХ' : ''} ${secTxt(m)} / ${st} · ${sy}`, 'шт', 1, [
              e.id,
              m.id
            ]);
          } else if (e.id < Math.min(...ends.map(h => h.B.id)))
            put('Фасонные части', `Тройник${isPvc(e) ? ' ПВХ' : ''} ${st} · ${sy}`, 'шт', 1, [
              e.id,
              ...ends.map(h => h.B.id)
            ]);
        } else if (ends.length === 1 && e.id < ends[0].B.id && secTxt(ends[0].B) !== st) {
          const B = ends[0].B,
            [big, small] = ductArea(e) >= ductArea(B) ? [e, B] : [B, e];
          put(
            'Фасонные части',
            `${isPvc(big) || isPvc(small) ? (isPvc(big) && isPvc(small) ? 'Переход ПВХ' : 'Переходник ПВХ горизонтальный') : 'Переход'} ${secTxt(big)} → ${secTxt(small)} · ${sy}`,
            'шт',
            1,
            [e.id, B.id]
          );
        }
      } else if (!hit.length && !hcDev(id) && !hcUnitNear(vis, p))
        put('Фасонные части', `Заглушка ${st}${capDim(e)} · ${sy}`, 'шт', 1, [e.id]);
    }
  }
  // passes through walls: a hole drilled / cut in a block or monolithic wall, a framed opening in a framed one, foam
  for (const e of ds) for (const r of penetrationRows(e)) put('Проходки', r.name, r.u, r.q, [e.id]);
  for (const e of vis) {
    if (e.type === 'dev' && (e.kind === 'vunit' || e.kind === 'vfan'))
      put('Гибкие вставки', `Гибкая вставка ${hcSizeTxt(e.size || DEVK[e.kind].size)} (виброизолирующая)`, 'шт', 2, [
        e.id
      ]);
    else if (e.type === 'ac' && e.kind === 'duct')
      put('Гибкие вставки', 'Гибкая вставка канального кондиционера (виброизолирующая)', 'шт', 1, [e.id]);
  }
  return [...rows.values()].sort((a, b) => HC_GRP.indexOf(a.grp) - HC_GRP.indexOf(b.grp));
}
/** A terminal or a ducted indoor unit at the plan point p: the duct end there is a connection, not a free end. */
function hcUnitNear(vis, p) {
  return vis.some(e => {
    if (e.type === 'dev') return DEVK[e.kind] && DEVK[e.kind].f === 'vterm' && dist(e.p, p) <= HC_CONN;
    // a duct end at a spigot of a unit / fitting / distribution box: connected, no cap
    if (e.type === 'hvu') return hvSpigots(e).some(q => Math.hypot(q.p[0] - p.x, q.p[1] - p.y) <= HC_CONN);
    if (e.type !== 'ac' || e.kind !== 'duct') return false;
    const D = acDim(e),
      poly = [LP(e, -D[0] / 2, 0), LP(e, D[0] / 2, 0), LP(e, D[0] / 2, D[1]), LP(e, -D[0] / 2, D[1])];
    return inPoly(p, poly) || hcPolyDist(p, poly) <= HC_CONN;
  });
}
