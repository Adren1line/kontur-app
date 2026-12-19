/**
 * blocks/building/walls/wall-taper.js
 *
 * Wedge walls and the levelling build-up (ws3, words of the owner: «клиновидные стены с замеров… прямолинейный нарост
 * с пересчётом каркаса (20…100 мм), где каркас не встаёт — штукатурка»).
 *
 * The data live on the wall, not on its type: `w.tp = { c?: [d0, d1], a?: [t0, t1], b?: [t0, t1] }`
 *  - `c` — what the base (the core: masonry) gets on top of its thickness in the type, at the start and at the end of
 *    the wall, mm (a wall measured 200 at one end and 260 at the other: `c: [0, 60]`);
 *  - `a` / `b` — the full thickness of the build-up of the side А / Б at the start and at the end (a composite wall
 *    «основа + нарост»): the plane of the build-up is straight, the gap to the base changes along the wall.
 * A wall without `w.tp` is what it was (old projects do not change).
 *
 * `w.th` stays the thickness of the type and the line a → b stays the axis of that nominal wall: the location line
 * (ось + n · ro, walls.js) is where the wedge wall and the nominal one coincide — the chosen face / axis is held, the
 * wedge goes to the other side (the Revit rule of the owner). Everything else is counted from that line:
 * `wallTaper(w).y(s, x)` gives the place across the wall of the boundary that lies `s` deep in the nominal build-up
 * (from the face А) at the distance `x` along the wall; it is linear in `x`, so the faces and the layers are planes.
 */
import { P, add, clamp, dist, len, mul, sub } from '../../../core/geom.js';
import {
  BUILDUP_FREE_GAP,
  buildupFree,
  buildupOf,
  clipY,
  computeType,
  coreRangeT,
  hosted,
  isMasonryCls,
  locOffT,
  typeOf,
  wallBaseOf
} from '../index.js';

/**
 * The plaster that closes the part of a levelling build-up where the frame does not fit. Numbers of the
 * manufacturer: КНАУФ-Ротбанд, «Толщина слоя: стена 5 – 50 мм (локально до 100 мм)», «Расход при нанесении слоя
 * 10 мм: ~8,5 кг/м²» (knauf.ru, the page of the product; информационный лист 06/2020 «стена мин./макс.: 5/50 мм») —
 * «База знаний Контур/10 Производители/Knauf/Выравнивание стен — штукатурка и каркас (ws3).md».
 */
export const LEVEL_PLASTER = {
  n: 'Штукатурка гипсовая КНАУФ-Ротбанд',
  min: 5,
  max: 50,
  maxLocal: 100,
  kg10: 8.5
};

/** The value between the two of a pair `[start, end]` at the part `f` of the way (0 — the start, 1 — the end). */
const lerp2 = (v, f) => v[0] + (v[1] - v[0]) * f;
/** A pair of numbers `[start, end]` of the wedge, or null if the value is not one. */
const pair = v => (Array.isArray(v) && v.length === 2 && v.every(x => Number.isFinite(+x)) ? [+v[0], +v[1]] : null);

/**
 * Can the wall be a wedge / carry a levelling build-up: a straight wall whose type has a base of masonry / concrete
 * (a type of layers or of the constructor). A Knauf partition and a curved wall cannot.
 * @param {object} w wall
 * @returns {string} '' — it can; otherwise the reason, for the user
 */
function taperDenied(w) {
  if (!w || w.type !== 'wall') return 'не стена';
  if (w.arc)
    return 'Клин и выравнивающий нарост на дуговой стене не делаются: грани дуги не плоскости — выпрямите стену';
  const t = typeOf(w);
  if (!t || !wallBaseOf(t))
    return 'Клин задаётся стене с основой из кладки или бетона (каркасная перегородка — постоянной толщины)';
  return '';
}

/**
 * The wedge of a wall: where its faces and its layers really are.
 * @param {object} w wall
 * @returns {null|{L:number,th:number,T:(x:number)=>number,y:(s:number,x:number)=>number,yA:(x:number)=>number,
 *   yB:(x:number)=>number,yn:(yNom:number,x:number)=>number,c:number[],sides:object[]}} null — an ordinary wall;
 *   T — the full thickness at x; y — the place across the wall (from the line a → b, + to the side А) of the boundary
 *   `s` deep in the nominal build-up; yA / yB — the faces; yn — the same for a nominal place `yNom` (th / 2 − s);
 *   c — the extra thickness of the base at the ends; sides — the levelling build-ups `{ side: 1 | -1, key: 'a' | 'b',
 *   nom, need, t: [t0, t1], at(x), yFace(x), yBase(x) }`: nom — the thickness of the build-up in the type, need — its
 *   boards and profile (the least the frame takes), at(x) — the thickness at x, yFace / yBase — its plane and the
 *   face of the base under it
 */
export function wallTaper(w) {
  const tp = w && w.tp;
  if (!tp || w.arc) return null;
  const t = typeOf(w);
  const bi = t && wallBaseOf(t);
  if (!bi) return null;
  const c = pair(tp.c) || [0, 0];
  const bu = buildupOf(t);
  const ct = computeType(t),
    th = ct.total;
  const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
  if (!(L > 1)) return null;
  // the nominal build-up: depths from the face А
  let s = 0;
  const Ls = ct.layers.map(l => {
    const r = { l, s0: s, s1: s + l.th };
    s += l.th;
    return r;
  });
  const mas = Ls.filter(r => !r.l.frame && isMasonryCls(r.l.cls));
  if (!mas.length) return null;
  const sM0 = Math.min(...mas.map(r => r.s0)),
    sM1 = Math.max(...mas.map(r => r.s1));
  // the base that takes the wedge: the masonry of a composite wall, the core of a wall of layers
  const framed = Ls.some(r => r.l.frame);
  let sC0 = sM0,
    sC1 = sM1;
  if (!framed) {
    const cr = coreRangeT(t, th);
    sC0 = th / 2 - cr.y1;
    sC1 = th / 2 - cr.y0;
  }
  const sides = [];
  const side = (key, sd, nom, ls) => {
    const v = pair(tp[key]);
    const info = bu && bu[key];
    if (!v || !info) return null;
    const need = Math.round((nom - info.gap) * 10) / 10;
    const o = { side: sd, key, nom, need, gapNom: info.gap, t: v, at: x => lerp2(v, x / L), ls };
    sides.push(o);
    return o;
  };
  const sa = side(
    'a',
    1,
    sM0,
    Ls.filter(r => r.s1 <= sM0 + 0.01)
  );
  const sb = side(
    'b',
    -1,
    th - sM1,
    Ls.filter(r => r.s0 >= sM1 - 0.01)
  );
  if (!sides.length && Math.abs(c[0]) < 0.05 && Math.abs(c[1]) < 0.05) return null;
  const gA = x => (sa ? sa.at(x) - sa.nom : 0),
    gB = x => (sb ? sb.at(x) - sb.nom : 0),
    cx = x => lerp2(c, x / L);
  /** the real depth from the face А of the boundary `s` deep in the nominal build-up */
  const D = (s_, x) => {
    let d = s_;
    if (s_ >= sM0 - 0.01) d += gA(x);
    if (s_ >= sC1 - 0.01) d += cx(x);
    else if (s_ > sC0) d += (cx(x) * (s_ - sC0)) / Math.max(1, sC1 - sC0);
    if (s_ > sM1 + 0.01) d += gB(x);
    return d;
  };
  const T = x => th + gA(x) + cx(x) + gB(x);
  const loc = w.loc || 'c';
  const ro = w.ro ?? locOffT(t, loc, th);
  const cr = coreRangeT(t, th);
  const sK0 = th / 2 - cr.y1,
    sK1 = th / 2 - cr.y0;
  const yA = x => {
    switch (loc) {
      case 'fa':
        return ro;
      case 'fb':
        return ro + T(x);
      case 'ka':
        return ro + D(sK0, x);
      case 'kb':
        return ro + D(sK1, x);
      case 'core':
        return ro + (D(sK0, x) + D(sK1, x)) / 2;
    }
    return ro + T(x) / 2;
  };
  const y = (s_, x) => yA(x) - D(s_, x);
  if (sa) {
    sa.yFace = x => yA(x);
    sa.yBase = x => y(sM0, x);
  }
  if (sb) {
    sb.yFace = x => y(th, x);
    sb.yBase = x => y(sM1, x);
  }
  const yB = x => y(th, x);
  const yMid = th / 2 - (sM0 + sM1) / 2;
  const cl = x => clamp(x, 0, L);
  // the frame of a build-up is laid out in the nominal build-up and rides on the face of its side
  const fy = (yNom, x) => (yNom >= yMid ? yNom + yA(cl(x)) - th / 2 : yNom + yB(cl(x)) + th / 2);
  for (const sd of sides) sd.yBaseN = x => (sd.side > 0 ? th / 2 - sd.at(cl(x)) : -th / 2 + sd.at(cl(x)));
  return { L, th, T, y, yA, yB, yn: (yNom, x) => y(th / 2 - yNom, x), fy, c, sides, sM0, sM1 };
}

/**
 * The transform of the frame of a wall: the frame is laid out across the nominal build-up (gklWall) and in a wedge
 * wall it rides on the face of its side — the places across the wall are moved onto the real faces.
 * @param {object} w wall
 * @param {(x:number,y:number,z:number)=>number[]} xf local → world of the wall (wallFrame(w).xf)
 * @returns {(x:number,y:number,z:number)=>number[]}
 */
export function taperXf(w, xf) {
  const W = wallTaper(w);
  return W ? (x, y, z) => xf(x, W.fy(y, x), z) : xf;
}

/**
 * The full thickness of a wall at the distance `x` along it (a wedge wall: by the place).
 * @param {object} w wall
 * @param {number} x mm from the start `a`
 * @returns {number}
 */
function wallThAt(w, x) {
  const W = wallTaper(w);
  return W ? W.T(clamp(x, 0, W.L)) : w.th;
}

/**
 * The faces of a wall at the place `x`: the offsets from its line a → b to the face А and to the face Б.
 * @param {object} w wall
 * @param {number} x mm from the start `a`
 * @returns {{ya:number,yb:number}}
 */
export function wallFacesAt(w, x) {
  const W = wallTaper(w);
  if (!W) return { ya: w.th / 2, yb: -w.th / 2 };
  x = clamp(x, 0, W.L);
  return { ya: W.yA(x), yb: W.yB(x) };
}

/**
 * The faces of a wall at one of its ends, for the joints (endCut of walls.js): a point and a direction of the face on
 * the left and on the right of the direction `d` that looks from the end into the wall.
 * @param {object} w wall
 * @param {0|1} end 0 — the start `a`, 1 — the end `b`
 * @param {{x:number,y:number}} P_ the point of the end
 * @param {{x:number,y:number}} d unit direction from the end into the wall
 * @returns {{fl:object,fr:object,dl:object,dr:object}}
 */
export function wallEndFaces(w, end, P_, d) {
  const W = wallTaper(w);
  const l = P(-d.y, d.x);
  if (!W) {
    const h = w.th / 2;
    return { fl: add(P_, mul(l, h)), fr: sub(P_, mul(l, h)), dl: d, dr: d };
  }
  const u = mul(sub(w.b, w.a), 1 / W.L),
    n = P(-u.y, u.x);
  const dir = f => {
    const v = add(mul(u, W.L), mul(n, f(W.L) - f(0)));
    return mul(v, 1 / len(v));
  };
  const dA = dir(W.yA),
    dB = dir(W.yB);
  return end
    ? { fl: add(P_, mul(n, W.yB(W.L))), fr: add(P_, mul(n, W.yA(W.L))), dl: mul(dB, -1), dr: mul(dA, -1) }
    : { fl: add(P_, mul(n, W.yA(0))), fr: add(P_, mul(n, W.yB(0))), dl: dA, dr: dB };
}

/**
 * The line of a face of a wall (for a wall that another one butts against).
 * @param {object} w wall
 * @param {1|-1} sd +1 — the face А (on the left of a → b), −1 — the face Б
 * @returns {{q:object,dir:object}} a point of the face and its direction
 */
export function wallFaceLine(w, sd) {
  const F = wallEndFaces(w, 0, w.a, mul(sub(w.b, w.a), 1 / Math.max(1e-9, dist(w.a, w.b))));
  return sd > 0 ? { q: F.fl, dir: F.dl } : { q: F.fr, dir: F.dr };
}

/**
 * The outline of a wall without joints in its own frame (x along a → b, y across): a rectangle, a trapezium for a
 * wedge wall.
 * @param {object} w wall
 * @param {number} L length
 * @returns {number[][]} from the start of the face Б counter-clockwise
 */
export function wallRectLocal(w, L) {
  const W = wallTaper(w);
  const h = w.th / 2;
  if (!W)
    return [
      [0, -h],
      [L, -h],
      [L, h],
      [0, h]
    ];
  return [
    [0, W.yB(0)],
    [L, W.yB(L)],
    [L, W.yA(L)],
    [0, W.yA(0)]
  ];
}

/** Half-plane clip of a local polygon: keeps f(p) ≥ 0. */
function clipF(poly, f) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length];
    const fa = f(a),
      fb = f(b);
    if (fa >= 0) out.push(a);
    if (fa >= 0 !== fb >= 0) {
      const k = fa / (fa - fb);
      out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
    }
  }
  return out;
}

/**
 * The band of a layer in the outline of a wall: between the nominal places y0 and y1 across the wall (as the layers
 * of the type lie, from −th / 2 to th / 2). In a wedge wall the band follows the real planes of the layer.
 * @param {object} w wall
 * @param {number[][]} lp outline of the wall in its frame (wallInfo(w).lp)
 * @param {number} y0 lower nominal bound
 * @param {number} y1 upper nominal bound
 * @returns {number[][]} polygon (may be empty)
 */
export function wallBand(w, lp, y0, y1) {
  const W = wallTaper(w);
  if (!W) return clipY(lp, y0, y1);
  // the outer bounds of the wall are its faces wherever they are
  const lo = y0 <= -W.th / 2 + 0.01 ? null : q => q[1] - W.yn(y0, q[0]),
    hi = y1 >= W.th / 2 - 0.01 ? null : q => W.yn(y1, q[0]) - q[1];
  let p = lp;
  if (lo) p = clipF(p, lo);
  if (hi) p = clipF(p, hi);
  return p;
}

/**
 * The parts of the levelling build-ups along the wall, three kinds of them (ws3, ws4):
 *  - «штукатурка» — the gap is too small for the frame: plaster of a changing thickness. The border is where the
 *    build-up is exactly as thick as its boards and its profile (`need`): thinner — the profile does not fit between
 *    the base and the boards;
 *  - «каркас на прямых подвесах» — the frame stands and is hung on the base: the gap between the frame and the base
 *    is up to BUILDUP_FREE_GAP;
 *  - «каркас как перегородка» (`free`) — the gap is larger: the frame is not fixed to the base (rule of the owner,
 *    wall-types.js BUILDUP_FREE_GAP), it is a stud frame held by the floor, the ceiling and the adjoining walls.
 * @param {object} w wall
 * @returns {{side:number,key:string,kind:'frame'|'plaster',free:boolean,x0:number,x1:number,t0:number,t1:number,
 *   need:number,yN:number,yBaseN:Function}[]} kind 'frame' with free false — on hangers, with free true — as a
 *   partition; t0 / t1 — the thickness of the build-up at x0 / x1; yN — the plane of the build-up and yBaseN(x) —
 *   the face of the base under it, both across the nominal build-up (the frame of gklWall; taperXf puts them in
 *   place); empty — no levelling build-up
 */
export function levelZones(w) {
  const W = wallTaper(w);
  if (!W) return [];
  const out = [];
  for (const s of W.sides) {
    const [t0, t1] = s.t;
    // the borders: where the build-up is as thick as its boards and profile, and where the gap behind the frame
    // reaches the limit of fixing to the base
    const xs = [0, W.L];
    if (Math.abs(t1 - t0) > 1e-9)
      for (const lim of [s.need, s.need + BUILDUP_FREE_GAP]) {
        const x = (W.L * (lim - t0)) / (t1 - t0);
        if (x > 0.5 && x < W.L - 0.5) xs.push(x);
      }
    xs.sort((p, q) => p - q);
    for (let i = 0; i + 1 < xs.length; i++) {
      const x0 = xs[i],
        x1 = xs[i + 1];
      if (x1 - x0 <= 0.5) continue;
      const tm = s.at((x0 + x1) / 2);
      const frame = tm >= s.need - 0.01;
      out.push({
        side: s.side,
        key: s.key,
        kind: frame ? 'frame' : 'plaster',
        free: frame && buildupFree(tm - s.need),
        x0,
        x1,
        t0: s.at(x0),
        t1: s.at(x1),
        need: s.need,
        yN: s.side * (W.th / 2),
        yBaseN: s.yBaseN
      });
    }
  }
  return out;
}

/**
 * Sets one number of the wedge of a wall (the panel of properties, the grips of the faces). No undo step, no
 * redraw: the caller makes them.
 * @param {object} w wall
 * @param {'c'|'a'|'b'} key the base (the extra thickness) or the build-up of a side (its full thickness)
 * @param {0|1} i the start or the end of the wall
 * @param {number} v mm
 * @returns {string} '' — set; otherwise why not, for the user
 */
function setTaper(w, key, i, v) {
  const no = taperDenied(w);
  if (no) return no;
  if (!Number.isFinite(v)) return 'Нужно число, мм';
  const t = typeOf(w),
    ct = computeType(t);
  const tp = { ...(w.tp || {}) };
  if (key === 'c') {
    const base = ct.layers.filter(l => !l.frame && isMasonryCls(l.cls)).reduce((a, l) => a + l.th, 0);
    if (base + v < 20) return 'Основа получается тоньше 20 мм — проверьте замер';
    const c = pair(tp.c) || [0, 0];
    c[i] = Math.round(v * 10) / 10;
    tp.c = c;
    if (!c[0] && !c[1]) delete tp.c;
  } else {
    const bu = buildupOf(t);
    const s = bu && bu[key];
    if (!s) return 'У типа стены нет нароста на каркасе с этой стороны';
    if (v < 0) return 'Толщина нароста не может быть меньше нуля';
    const p = pair(tp[key]) || [s.th, s.th];
    p[i] = Math.round(v * 10) / 10;
    tp[key] = p;
    if (Math.abs(p[0] - s.th) < 0.05 && Math.abs(p[1] - s.th) < 0.05) delete tp[key];
  }
  if (Object.keys(tp).length) w.tp = tp;
  else delete w.tp;
  return '';
}

/**
 * The plaster of the levelling build-ups of a wall for the specification and the checks: by the real volume.
 * @param {object} w wall
 * @returns {{side:number,x0:number,x1:number,t0:number,t1:number,area:number,vol:number,avg:number,tMin:number,
 *   tMax:number}[]} area — m² of the face (openings are not taken out here), vol — m³, avg — the mean layer, mm
 */
export function levelPlaster(w) {
  return levelZones(w)
    .filter(z => z.kind === 'plaster')
    .map(z => {
      const area = ((z.x1 - z.x0) * w.h) / 1e6,
        avg = (z.t0 + z.t1) / 2;
      return {
        side: z.side,
        x0: z.x0,
        x1: z.x1,
        t0: z.t0,
        t1: z.t1,
        area,
        avg,
        vol: (area * avg) / 1000,
        tMin: Math.min(z.t0, z.t1),
        tMax: Math.max(z.t0, z.t1)
      };
    });
}

/**
 * What the specification of a wedge wall / of a wall with a levelling build-up counts by the real geometry.
 * @param {object} w wall
 * @returns {null|{cAvg:number,frac:(side:number)=>number,lev:(side:number)=>boolean,plaster:object[]}} null — an
 *   ordinary wall; cAvg — the mean extra thickness of the base, mm; frac(side) — the part of the length of the wall
 *   where the frame of the build-up of that side stands (1 — no levelling on the side); fracFree(side) — the part of
 *   the length where that frame works as a partition (0 — no levelling on the side); lev(side) — the side is
 *   levelled; plaster — levelPlaster with `area` net of the openings (`vol` by it)
 */
export function levelSpec(w) {
  const W = wallTaper(w);
  if (!W) return null;
  const zs = levelZones(w);
  const frac = side => {
    const z = zs.filter(q => q.side === side);
    if (!z.length) return 1;
    return z.filter(q => q.kind === 'frame').reduce((a, q) => a + q.x1 - q.x0, 0) / W.L;
  };
  const fracFree = side =>
    zs.filter(q => q.side === side && q.kind === 'frame' && q.free).reduce((a, q) => a + q.x1 - q.x0, 0) / W.L;
  const ops = hosted(w.id);
  const plaster = levelPlaster(w).map(p => {
    let cut = 0;
    for (const o of ops) {
      const x0 = Math.max(p.x0, o.t - o.w / 2),
        x1 = Math.min(p.x1, o.t + o.w / 2);
      if (x1 > x0) cut += ((x1 - x0) * Math.max(0, Math.min(o.h, w.h - (o.sill || 0)))) / 1e6;
    }
    const area = Math.max(0, p.area - cut);
    return { ...p, area, vol: (area * p.avg) / 1000 };
  });
  return { cAvg: (W.c[0] + W.c[1]) / 2, frac, fracFree, lev: side => zs.some(q => q.side === side), plaster };
}

/* ---------- the panel of properties and the grips ---------- */
/** The fields of the wedge in the panel: key of the field → the key of `w.tp` and the end (0 — the start, 1 — the end). */
const TF = { tw0: ['c', 0], tw1: ['c', 1], bua0: ['a', 0], bua1: ['a', 1], bub0: ['b', 0], bub1: ['b', 1] };

/**
 * The fields of the wedge in the panel of a wall: the full thickness at the start and at the end (the base takes the
 * difference), and for a composite wall the thickness of the build-up of a side at the start and at the end.
 * @param {object} e wall
 * @returns {object[]} fields of the panel (empty — the wall cannot be a wedge)
 */
export function taperFields(e) {
  if (taperDenied(e)) return [];
  const F = [
    { l: 'Клин: толщина в начале', k: 'tw0', num: true },
    { l: 'Клин: толщина в конце', k: 'tw1', num: true }
  ];
  const bu = buildupOf(typeOf(e));
  for (const k of ['a', 'b'])
    if (bu && bu[k])
      F.push(
        { l: `Нарост ${k === 'a' ? 'А' : 'Б'}: толщина в начале`, k: `bu${k}0`, num: true },
        { l: `Нарост ${k === 'a' ? 'А' : 'Б'}: толщина в конце`, k: `bu${k}1`, num: true }
      );
  return F;
}

/**
 * The value of a field of the wedge (XT.wall.get).
 * @param {object} e wall
 * @param {string} k key of the field
 * @returns {number|undefined} undefined — not a field of the wedge
 */
export function taperField(e, k) {
  const f = TF[k];
  if (!f) return undefined;
  const r = v => Math.round(v * 10) / 10;
  if (f[0] === 'c') return r(wallThAt(e, f[1] ? 1e9 : 0));
  const bu = buildupOf(typeOf(e)),
    s = bu && bu[f[0]];
  const p = pair(e.tp && e.tp[f[0]]);
  return p ? r(p[f[1]]) : s ? r(s.th) : 0;
}

/**
 * Writes a field of the wedge (XT.wall.set): the full thickness at an end goes into the base, the thickness of a
 * build-up — into the gap of that build-up.
 * @param {object} e wall
 * @param {string} k key of the field
 * @param {*} raw entered value
 * @param {(m:string,bad?:boolean)=>void} [say] message to the user
 * @returns {boolean} true — the field is one of the wedge (handled)
 */
export function taperFieldSet(e, k, raw, say) {
  const f = TF[k];
  if (!f) return false;
  const v = parseFloat(String(raw).replace(',', '.'));
  let why;
  if (f[0] === 'c') {
    const c = pair(e.tp && e.tp.c) || [0, 0];
    why = setTaper(e, 'c', f[1], c[f[1]] + v - wallThAt(e, f[1] ? 1e9 : 0));
  } else why = setTaper(e, f[0], f[1], v);
  if (why && say) say(why, true);
  return true;
}

/**
 * The grips of the faces of a wedge wall: at each end, the face that the wedge moves (a face that lies on the
 * location line does not move and has no grip). Dragging sets the thickness at that end: of the build-up of the
 * side if the wall has one there, of the base otherwise.
 * @param {object} e wall
 * @returns {{p:{x:number,y:number},tip:string,put:(n:object,p:object)=>void}[]} empty — not a wedge wall
 */
export function taperGrips(e) {
  const W = wallTaper(e);
  if (!W) return [];
  const u = mul(sub(e.b, e.a), 1 / W.L),
    n = P(-u.y, u.x);
  const bu = buildupOf(typeOf(e)) || {};
  const out = [];
  for (const i of [0, 1])
    for (const sd of [1, -1]) {
      const x = i ? W.L : 0;
      const key = bu[sd > 0 ? 'a' : 'b'] ? (sd > 0 ? 'a' : 'b') : 'c';
      const yOf = w_ => {
        const f = wallFacesAt(w_, x);
        return sd > 0 ? f.ya : f.yb;
      };
      const cur = w_ => (key === 'c' ? (pair(w_.tp && w_.tp.c) || [0, 0])[i] : taperField(w_, `bu${key}${i}`));
      // how the face moves per millimetre of the thickness: 0 — it lies on the location line
      const probe = { ...e, tp: JSON.parse(JSON.stringify(e.tp)) };
      const y0 = yOf(e);
      if (setTaper(probe, key, i, cur(e) + 10)) continue;
      const kf = (yOf(probe) - y0) / 10;
      if (Math.abs(kf) < 1e-6) continue;
      out.push({
        p: add(add(e.a, mul(u, x)), mul(n, y0)),
        tip: key === 'c' ? 'Клин: толщина стены у этого конца' : 'Нарост: толщина у этого конца',
        put: (w_, p) => {
          const y = (p.x - w_.a.x) * n.x + (p.y - w_.a.y) * n.y;
          setTaper(w_, key, i, Math.round(cur(w_) + (y - yOf(w_)) / kf));
        }
      });
    }
  return out;
}

/** Why a composite wall cannot be bent into an arc (the frame and the boards of a build-up are planes). */
export const ARC_BUILDUP_NO =
  'Нарост на каркасе на дуговой стене не строится (каркас, листы и откосы нароста — плоские): оставьте стену прямой или смените тип стены на однослойный';

/**
 * Refuses to bend a wall that carries a build-up on a frame or a wedge (the field «Дуга» of the panel).
 * @param {object} e wall
 * @param {string} k key of the field
 * @param {*} raw entered value
 * @param {(m:string,bad?:boolean)=>void} [say] message to the user
 * @returns {boolean} true — refused (the field is handled, nothing changed)
 */
export function arcBuildupDenied(e, k, raw, say) {
  if (k !== 'arc' || !(Math.abs(parseFloat(String(raw).replace(',', '.'))) > 0)) return false;
  const why = buildupOf(typeOf(e))
    ? ARC_BUILDUP_NO
    : e.tp
      ? 'Клиновидная стена не гнётся в дугу: сначала снимите клин (равные толщины в начале и в конце)'
      : '';
  if (!why) return false;
  if (say) say(why, true);
  return true;
}

/**
 * The ends of a wall swapped (a mirror, a flip round the location line): the wedge keeps its place in the room — what
 * was at the start is at the end now.
 * @param {object} w wall (changed in place)
 */
export function taperSwapEnds(w) {
  if (!w || !w.tp) return;
  const tp = {};
  for (const k of Object.keys(w.tp)) tp[k] = pair(w.tp[k]) ? [w.tp[k][1], w.tp[k][0]] : w.tp[k];
  w.tp = tp;
}
