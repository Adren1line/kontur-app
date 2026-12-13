/**
 * blocks/building/slabs/floor-parts
 *
 * Parts of a floor zone (floorz.parts, «Конструктор пола»): the dividing lines and closed outlines drawn inside a zone (polylines
 * with arc segments, the same data the PLINE command makes) cut its area into regions (a planar partition: every line is split at the
 * crossings, a closed outline inside a region makes a hole of it and a region of its own). A region is a virtual floor zone
 * (`fpZone`): the same record as the zone itself with its own outline, covering, layers and finished-floor mark, so the build-up, the
 * layout of the covering, the specification and the checks of the zone run on it unchanged. The line between two regions is a joint
 * (`fpJoints`): its kind is chosen by hand or follows from the difference of the heights and of the coverings (`fpKind`).
 *
 * Data (all optional, a zone without `parts.cuts` is a plain zone): `parts = { cuts: [{ pts, b?, closed?, j? }], sets: [{ p, cover?,
 * layers?, ffl? }], seal? }` — `sets[i].p` is a point inside the region the settings belong to (so they stay with the region while the lines
 * are edited); `cuts[i].j = { kind, mat?, w?, bar? }`.
 *
 * Pure geometry and data: no document access (the covering, the heights of the openings come from the caller).
 */
import { P, dist, inPoly, polyArea, polyCentroid, sub } from '../../../core/geom.js';

/** Snap tolerance of the partition, mm: ends of lines closer than this to another line (or the wall) are joined to it. */
const FP_TOL = 1.5;
/** Sag of a flattened arc, mm. */
const FP_SAG = 1.5;
/** Regions smaller than this, mm², are dropped (slivers). */
const FP_MIN = 100;

/**
 * Joint kinds of a dividing line. The names of the profile kinds (t, thr, step, flex, cork) come from the transitions of the openings
 * (TRANS_K of the covering) and are put into the table by `fpJointNames`; the others are named here.
 * `prof` — a profile sold by the bar (length, bars), `len` — counted by length only.
 */
export const FP_JOINT = {
  auto: { n: 'По перепаду и покрытиям (авто)' },
  none: { n: 'Без стыка' },
  grout: { n: 'Шов с затиркой', len: true },
  def: { n: 'Деформационный шов', len: true },
  seal: { n: 'Герметик', len: true },
  t: { n: 'Т-профиль', prof: true },
  thr: { n: 'Порог-накладка', prof: true },
  step: { n: 'Порог с перепадом высот', prof: true },
  flex: { n: 'Гибкий профиль (радиусный стык)', prof: true },
  cork: { n: 'Пробковый компенсатор', prof: true }
};
/** The materials of a profile (a name only: the sizes of the profiles are not in the program, see the specification «уточнить»). */
const FP_PMAT = { al: 'алюминий', br: 'латунь' };

/**
 * Takes the names of the profile kinds from the table of the transitions of the openings (the single list of the program).
 * @param {Object<string,string>} T kind → name
 */
export function fpJointNames(T) {
  for (const k of ['t', 'thr', 'step', 'flex', 'cork']) if (T && T[k]) FP_JOINT[k].n = T[k];
}

/** True when the zone has dividing lines. */
export const fpOn = e => !!(e && e.type === 'floorz' && e.parts && Array.isArray(e.parts.cuts) && e.parts.cuts.length);

/** The cuts of a zone (a stored list, `[]` for a plain zone). */
const fpCuts = e => (e && e.parts && Array.isArray(e.parts.cuts) ? e.parts.cuts : []);

/**
 * Flattens a polyline with bulges into points (an arc by a sag of FP_SAG).
 * @param {{pts:{x:number,y:number}[], b?:number[], closed?:boolean}} c cut
 * @returns {{pts:{x:number,y:number}[], closed:boolean, curved:boolean}}
 */
export function fpFlat(c) {
  const n = c.pts.length,
    closed = !!c.closed && n > 2,
    out = [],
    m = closed ? n : n - 1;
  let curved = false;
  for (let i = 0; i < m; i++) {
    const a = c.pts[i],
      b = c.pts[(i + 1) % n],
      bu = (c.b && c.b[i]) || 0;
    out.push(P(a.x, a.y));
    if (Math.abs(bu) > 1e-9) {
      curved = true;
      const th = 4 * Math.atan(bu),
        ch = dist(a, b),
        r = ch / (2 * Math.sin(Math.abs(th) / 2)),
        d = sub(b, a),
        s = (1 - bu * bu) / (4 * bu),
        cx = (a.x + b.x) / 2 - d.y * s,
        cy = (a.y + b.y) / 2 + d.x * s;
      const step = 2 * Math.acos(Math.max(0, 1 - FP_SAG / r));
      const k = Math.max(2, Math.min(90, Math.ceil(Math.abs(th) / (step || 0.2))));
      const a0 = Math.atan2(a.y - cy, a.x - cx);
      for (let q = 1; q < k; q++)
        out.push(P(cx + r * Math.cos(a0 + (th * q) / k), cy + r * Math.sin(a0 + (th * q) / k)));
    }
  }
  if (!closed) out.push(P(c.pts[n - 1].x, c.pts[n - 1].y));
  return { pts: out, closed, curved };
}

/** Length of a cut, mm (arcs by the flattened line). */
export function fpCutLen(c) {
  const f = fpFlat(c);
  let L = 0;
  for (let i = 0; i + 1 < f.pts.length; i++) L += dist(f.pts[i], f.pts[i + 1]);
  if (f.closed) L += dist(f.pts[f.pts.length - 1], f.pts[0]);
  return L;
}

/** Distance from a point to a segment and the parameter of the foot (0..1). */
function segDist(p, a, b) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    L2 = dx * dx + dy * dy;
  const t = L2 < 1e-12 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2));
  return { d: Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t)), t };
}
/** Proper crossing of two segments: the parameter on the first and the point, or null (parallel ones do not cross). */
function segCross(a, b, c, d) {
  const rx = b.x - a.x,
    ry = b.y - a.y,
    sx = d.x - c.x,
    sy = d.y - c.y,
    den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / den,
    u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { t, p: P(a.x + rx * t, a.y + ry * t) };
}

/**
 * The planar partition of a polygon by lines.
 * @param {{x:number,y:number}[]} poly outline of the zone
 * @param {{pts:object[], b?:number[], closed?:boolean}[]} cuts dividing lines and closed outlines
 * @returns {{faces:{pts:object[], area:number, hes:{a:object,b:object,wall:boolean,cut:number,nb:number}[]}[], dangling:{cut:number,p:object}[]}}
 *   faces (counter-clockwise, in no particular order; a face with an island inside has its outline joined to the island's by a zero-width bridge);
 *   `hes` — the sides of a face with the cut they belong to and the face over the side (−1 — outside); `dangling` — free ends of lines
 */
function fpPartition(poly, cuts) {
  const W = polyArea(poly) < 0 ? poly.slice().reverse() : poly.slice();
  /** @type {{a:object,b:object,tag:number}[]} tag −1 — the wall, otherwise the number of the cut */
  const segs = [];
  for (let i = 0; i < W.length; i++) {
    const a = W[i],
      b = W[(i + 1) % W.length];
    if (dist(a, b) > 1e-6) segs.push({ a: P(a.x, a.y), b: P(b.x, b.y), tag: -1 });
  }
  const nWall = segs.length;
  cuts.forEach((c, ci) => {
    if (!c || !c.pts || c.pts.length < 2) return;
    const f = fpFlat(c),
      m = f.closed ? f.pts.length : f.pts.length - 1;
    for (let i = 0; i < m; i++) {
      const a = f.pts[i],
        b = f.pts[(i + 1) % f.pts.length];
      if (dist(a, b) > 1e-6) segs.push({ a, b, tag: ci });
    }
  });
  // split every segment at the crossings and at the ends of the other segments lying on it
  const pieces = [];
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i],
      L = dist(s.a, s.b);
    const ts = [{ t: 0, p: s.a }];
    for (let j = 0; j < segs.length; j++) {
      if (i === j) continue;
      const o = segs[j];
      const x = segCross(s.a, s.b, o.a, o.b);
      if (x && x.t * L > FP_TOL && (1 - x.t) * L > FP_TOL) ts.push(x);
      for (const q of [o.a, o.b]) {
        const sd = segDist(q, s.a, s.b);
        if (sd.d < FP_TOL && sd.t * L > FP_TOL && (1 - sd.t) * L > FP_TOL) ts.push({ t: sd.t, p: q });
      }
    }
    ts.push({ t: 1, p: s.b });
    ts.sort((p, q) => p.t - q.t);
    for (let k = 0; k + 1 < ts.length; k++)
      if (dist(ts[k].p, ts[k + 1].p) > 1e-6) pieces.push({ a: ts[k].p, b: ts[k + 1].p, tag: s.tag });
  }
  // vertices (ends closer than the tolerance are one vertex)
  const V = [],
    grid = new Map();
  const cell = (x, y) => Math.round(x / (FP_TOL * 2)) + ',' + Math.round(y / (FP_TOL * 2));
  const vid = p => {
    const cx = Math.round(p.x / (FP_TOL * 2)),
      cy = Math.round(p.y / (FP_TOL * 2));
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) {
        const l = grid.get(cx + dx + ',' + (cy + dy));
        if (l) for (const i of l) if (Math.hypot(V[i].x - p.x, V[i].y - p.y) <= FP_TOL) return i;
      }
    V.push(P(p.x, p.y));
    const k = cell(p.x, p.y);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(V.length - 1);
    return V.length - 1;
  };
  // edges, the wall first (so that the wall vertices win the clustering)
  const E = new Map();
  pieces.sort((p, q) => (p.tag < 0 ? 0 : 1) - (q.tag < 0 ? 0 : 1));
  for (const pc of pieces) {
    const u = vid(pc.a),
      v = vid(pc.b);
    if (u === v) continue;
    if (pc.tag >= 0) {
      // a piece of a line outside the zone, or lying along the wall, is not a division
      const m = P((V[u].x + V[v].x) / 2, (V[u].y + V[v].y) / 2);
      let onWall = false;
      for (let i = 0; i < W.length; i++) if (segDist(m, W[i], W[(i + 1) % W.length]).d < FP_TOL) onWall = true;
      if (onWall || !inPoly(m, W)) continue;
    }
    const k = u < v ? u + '_' + v : v + '_' + u;
    const ex = E.get(k);
    if (!ex) E.set(k, { u: Math.min(u, v), v: Math.max(u, v), wall: pc.tag < 0, cut: pc.tag });
    else if (pc.tag < 0) ex.wall = true;
    else if (ex.cut < 0 || (!ex.wall && pc.tag < ex.cut)) ex.cut = pc.tag;
  }
  // free ends: the edges leading to a vertex of degree one are dropped (and remembered)
  const dangling = [];
  let edges = [...E.values()];
  for (;;) {
    const deg = new Map();
    for (const e of edges) {
      deg.set(e.u, (deg.get(e.u) || 0) + 1);
      deg.set(e.v, (deg.get(e.v) || 0) + 1);
    }
    const bad = edges.filter(e => deg.get(e.u) === 1 || deg.get(e.v) === 1);
    if (!bad.length) break;
    for (const e of bad) {
      if (deg.get(e.u) === 1 && !e.wall) dangling.push({ cut: e.cut, p: V[e.u] });
      else if (deg.get(e.v) === 1 && !e.wall) dangling.push({ cut: e.cut, p: V[e.v] });
    }
    const set = new Set(bad);
    edges = edges.filter(e => !set.has(e));
  }
  // half-edges, the next one is the first to the left
  const out = new Map();
  const H = [];
  for (const e of edges) {
    for (const [u, v] of [
      [e.u, e.v],
      [e.v, e.u]
    ]) {
      const h = { u, v, e, ang: Math.atan2(V[v].y - V[u].y, V[v].x - V[u].x), face: -1, next: null, twin: null };
      H.push(h);
      if (!out.has(u)) out.set(u, []);
      out.get(u).push(h);
    }
  }
  for (const l of out.values()) l.sort((p, q) => p.ang - q.ang);
  for (const l of out.values())
    for (const h of l) {
      const back = out.get(h.v).find(x => x.v === h.u && x.e === h.e);
      h.twin = back;
      const lv = out.get(h.v),
        i = lv.indexOf(back);
      h.next = lv[(i - 1 + lv.length) % lv.length];
    }
  const cycles = [];
  for (const h0 of H) {
    if (h0.face >= 0) continue;
    const cyc = [];
    let h = h0;
    do {
      h.face = cycles.length;
      cyc.push(h);
      h = h.next;
    } while (h !== h0 && cyc.length < 100000);
    let A = 0;
    for (const x of cyc) A += V[x.u].x * V[x.v].y - V[x.v].x * V[x.u].y;
    cycles.push({ hs: cyc, A: A / 2 });
  }
  const pos = cycles.map((c, i) => i).filter(i => cycles[i].A > FP_MIN);
  const neg = cycles.map((c, i) => i).filter(i => cycles[i].A < -FP_MIN);
  const faceOf = new Map(); // cycle → face index
  const faces = [];
  for (const ci of pos) {
    faceOf.set(ci, faces.length);
    faces.push({ ring: cycles[ci].hs.map(h => V[h.u]), holes: [], cyc: ci, area: cycles[ci].A });
  }
  // islands: the outer cycle of a component that is not the wall belongs to the smallest face around it
  for (const ci of neg) {
    const c = cycles[ci];
    if (c.hs.every(h => h.e.wall)) continue;
    const h = c.hs[0],
      a = V[h.u],
      b = V[h.v];
    const nx = -(b.y - a.y),
      ny = b.x - a.x,
      nl = Math.hypot(nx, ny) || 1;
    const q = P((a.x + b.x) / 2 + (nx / nl) * 0.4, (a.y + b.y) / 2 + (ny / nl) * 0.4);
    let best = -1;
    for (let k = 0; k < faces.length; k++)
      if (inPoly(q, faces[k].ring) && (best < 0 || faces[k].area < faces[best].area)) best = k;
    if (best >= 0) faces[best].holes.push(c.hs.map(x => V[x.u]));
  }
  const res = faces.map((f, k) => {
    let ring = f.ring;
    for (const hole of f.holes) ring = fpBridge(ring, hole);
    ring = fpClean(ring);
    const hes = cycles[f.cyc].hs.map(h => ({
      a: V[h.u],
      b: V[h.v],
      wall: h.e.wall,
      cut: h.e.wall ? -1 : h.e.cut,
      nb: h.twin && h.twin.face >= 0 && faceOf.has(h.twin.face) ? faceOf.get(h.twin.face) : -1
    }));
    for (const hole of f.holes) {
      // the island's own sides: the region around is the neighbour of the island
      const hc = cycles.find(
        c => c.hs[0] && c.hs[0].u !== undefined && c.hs.length === hole.length && V[c.hs[0].u] === hole[0]
      );
      if (!hc) continue;
      for (const h of hc.hs)
        hes.push({
          a: V[h.u],
          b: V[h.v],
          wall: false,
          cut: h.e.cut,
          nb: h.twin && faceOf.has(h.twin.face) ? faceOf.get(h.twin.face) : -1
        });
    }
    return { pts: ring.map(p => P(p.x, p.y)), area: Math.abs(polyArea(ring)), hes, k };
  });
  return { faces: res, dangling, nWall };
}

/** Joins a hole (clockwise) to the outer ring (counter-clockwise) by a bridge between the nearest pair of vertices that sees each other. */
function fpBridge(ring, hole) {
  let best = null;
  const blocks = (a, b) => {
    for (const R of [ring, hole])
      for (let i = 0; i < R.length; i++) {
        const c = R[i],
          d = R[(i + 1) % R.length];
        if (c === a || c === b || d === a || d === b) continue;
        const x = segCross(a, b, c, d);
        if (x && x.t > 1e-6 && x.t < 1 - 1e-6) return true;
      }
    return false;
  };
  for (let j = 0; j < hole.length; j++)
    for (let i = 0; i < ring.length; i++) {
      const d = dist(hole[j], ring[i]);
      if ((!best || d < best.d) && !blocks(ring[i], hole[j])) best = { d, i, j };
    }
  if (!best) best = { i: 0, j: 0 };
  const out = ring.slice(0, best.i + 1);
  for (let k = 0; k <= hole.length; k++) out.push(hole[(best.j + k) % hole.length]);
  out.push(ring[best.i]);
  return out.concat(ring.slice(best.i + 1));
}
/** Drops the repeated and the collinear vertices of a ring (the bridge of an island is kept: its two copies are not neighbours). */
function fpClean(ring) {
  const out = [];
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const a = ring[(i + n - 1) % n],
      b = ring[i],
      c = ring[(i + 1) % n];
    if (dist(a, b) < 1e-6) continue;
    const cr = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    const dt = (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y);
    if (Math.abs(cr) < 1e-6 * Math.max(1, dist(a, b) * dist(b, c)) && dt > 0) continue;
    out.push(b);
  }
  return out.length >= 3 ? out : ring;
}

const FPC = new Map();
/**
 * The regions of a zone: the partition by its cuts with the settings (`parts.sets`) matched by the points inside, numbered from the
 * lower left. Cached by the outline and the cuts.
 * @param {object} e floor zone
 * @returns {{regs:{n:number,pts:object[],area:number,set:number,hes:object[]}[], joints:{cut:number,a:number,b:number,len:number,segs:object[][]}[], dangling:{cut:number,p:object}[], walls:number[]}|null}
 *   null for a zone without cuts; `walls[n−1]` — the length of the wall sides of the region, mm
 */
export function fpRegions(e) {
  if (!fpOn(e)) return null;
  const cuts = e.parts.cuts,
    sets = e.parts.sets || [];
  const key = JSON.stringify([e.pts, cuts.map(c => [c.pts, c.b, c.closed]), sets.map(s => s.p)]);
  const hit = FPC.get(e.id);
  if (hit && hit.key === key) return hit.R;
  const PR = fpPartition(e.pts, cuts);
  const order = PR.faces
    .map((f, k) => {
      const ys = f.pts.map(p => p.y),
        xs = f.pts.map(p => p.x);
      return { k, y: Math.round(Math.min(...ys)), x: Math.round(Math.min(...xs)) };
    })
    .sort((p, q) => p.y - q.y || p.x - q.x);
  const num = new Map(order.map((o, i) => [o.k, i + 1]));
  const regs = order.map((o, i) => {
    const f = PR.faces[o.k];
    let set = -1;
    sets.forEach((s, si) => {
      if (set < 0 && s && s.p && inPoly(s.p, f.pts)) set = si;
    });
    return {
      n: i + 1,
      pts: f.pts,
      area: f.area,
      set,
      hes: f.hes.map(h => ({ ...h, nb: h.nb >= 0 ? num.get(h.nb) : -1 }))
    };
  });
  const J = new Map();
  for (const r of regs)
    for (const h of r.hes) {
      if (h.wall || h.cut < 0 || h.nb < 0 || h.nb === r.n) continue;
      const a = Math.min(r.n, h.nb),
        b = Math.max(r.n, h.nb);
      if (r.n !== a) continue; // each side is seen from both regions: counted once
      const k = h.cut + '_' + a + '_' + b;
      if (!J.has(k)) J.set(k, { cut: h.cut, a, b, len: 0, segs: [] });
      const j = J.get(k);
      j.len += dist(h.a, h.b);
      j.segs.push([h.a, h.b]);
    }
  const walls = regs.map(r => r.hes.filter(h => h.wall).reduce((s, h) => s + dist(h.a, h.b), 0));
  const R = {
    regs,
    joints: [...J.values()].sort((p, q) => p.cut - q.cut || p.a - q.a || p.b - q.b),
    dangling: PR.dangling,
    walls
  };
  FPC.set(e.id, { key, R });
  return R;
}

/**
 * The virtual floor zone of a region: the zone's record with the outline of the region and the settings of its set (covering, layers,
 * mark of the finished floor). Its id is `<zone id>~<number>` (the caches of the covering and of the surface are per id), `__base` — the zone.
 * @param {object} e floor zone
 * @param {{n:number,pts:object[],set:number}} r region of `fpRegions`
 * @returns {object}
 */
export function fpZone(e, r) {
  const s = r.set >= 0 ? e.parts.sets[r.set] : null;
  const z = { ...e, id: `${e.id}~${r.n}`, pts: r.pts, parts: undefined, __base: e.id, __part: r.n };
  z.name = `${e.name || ''}${e.name ? ' · ' : ''}участок ${r.n}`;
  if (s) {
    if (s.cover) z.cover = { ...(e.cover || {}), ...s.cover };
    if (s.layers) z.layers = s.layers;
    if (s.ffl != null && s.ffl !== '' && isFinite(+s.ffl)) z.ffl = +s.ffl;
    if (s.slope) z.slope = { ...(e.slope || {}), ...s.slope };
  }
  return z;
}

/** The virtual zones of a zone (null for a plain zone), cached by the zone record. */
export function fpZones(e) {
  const R = fpRegions(e);
  return R ? R.regs.map(r => fpZone(e, r)) : null;
}

/** The virtual zone under a point, or null. */
export function fpZoneAt(e, p) {
  const R = fpRegions(e);
  if (!R) return null;
  const r = R.regs.find(q => inPoly(p, q.pts));
  return r ? fpZone(e, r) : null;
}

/**
 * The kind of a joint: the one set by hand, or by the difference of heights (a step needs a transition profile), of the coverings
 * (different ones need a profile, curved line — a flexible one) and of the material (tile and stone — a grouted seam).
 * @param {{kind?:string}|undefined} j settings of the cut
 * @param {{top:number, mat:string, grout:boolean}} A first region
 * @param {{top:number, mat:string, grout:boolean}} B second region
 * @param {boolean} curved the line has arcs
 * @returns {string} key of FP_JOINT (not `auto`)
 */
export function fpKind(j, A, B, curved) {
  const k = j && j.kind && j.kind !== 'auto' && FP_JOINT[j.kind] ? j.kind : null;
  if (k) return k;
  if (Math.abs(A.top - B.top) > 0.5) return 'step';
  if (A.mat !== B.mat) return curved ? 'flex' : 't';
  return A.grout ? 'grout' : 'none';
}

/**
 * The profile name: the kind, the material of a profile (the metal), the way it is counted.
 * @param {string} kind key of FP_JOINT
 * @param {{mat?:string, w?:number}|undefined} j settings of the cut
 */
export function fpJointName(kind, j) {
  const K = FP_JOINT[kind] || FP_JOINT.none;
  const m = K.prof && j && FP_PMAT[j.mat] ? `, ${FP_PMAT[j.mat]}` : '';
  const w = (kind === 'grout' || kind === 'def' || kind === 'seal') && j && +j.w > 0 ? `, ширина ${+j.w} мм` : '';
  return K.n + m + w;
}

/** Number of bars of a profile of the length L (mm) by the bar length: the bars of 8% reserve for cuts, as the profiles of the finish (trims). */
export const fpBars = (L, bar) => (+bar > 0 ? Math.ceil((L * 1.08) / +bar - 1e-9) : 0);

/** Moves the zone's parts with a transform of points (copy, move, rotate, mirror): cuts and the seeds of the sets. */
export function fpMap(parts, f) {
  const m = p => {
    const q = f(P(p.x, p.y));
    return P(q.x, q.y);
  };
  const o = { ...parts };
  if (parts.cuts) o.cuts = parts.cuts.map(c => ({ ...c, pts: c.pts.map(m), b: c.b ? c.b.slice() : undefined }));
  if (parts.sets) o.sets = parts.sets.map(s => ({ ...s, p: m(s.p) }));
  return o;
}

/**
 * A point well inside a region (the centroid, or the middle of the widest horizontal chord when the centroid falls outside): the seed of
 * the region's settings.
 * @param {{x:number,y:number}[]} pts outline of the region
 */
export function fpInner(pts) {
  const c = polyCentroid(pts);
  if (inPoly(c, pts)) return P(Math.round(c.x), Math.round(c.y));
  const ys = pts.map(p => p.y),
    y0 = Math.min(...ys),
    y1 = Math.max(...ys);
  let best = null;
  for (let k = 1; k < 20; k++) {
    const y = y0 + ((y1 - y0) * k) / 20,
      xs = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i],
        b = pts[(i + 1) % pts.length];
      if (a.y <= y !== b.y <= y) xs.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x));
    }
    xs.sort((p, q) => p - q);
    for (let i = 0; i + 1 < xs.length; i += 2)
      if (!best || xs[i + 1] - xs[i] > best.w)
        best = { w: xs[i + 1] - xs[i], p: P(Math.round((xs[i] + xs[i + 1]) / 2), Math.round(y)) };
  }
  return best ? best.p : P(Math.round(c.x), Math.round(c.y));
}
