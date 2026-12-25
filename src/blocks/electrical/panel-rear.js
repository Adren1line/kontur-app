/**
 * blocks/electrical/panel-rear
 *
 * The wires of a panel without a cable duct between the rows (em4; the owner: the white block between the rails is not in the real enclosures): every wire runs behind the rails and the devices —
 * a vertical trunk near the back of the box and, when its two ends stand at different places, one run along the row hidden behind the devices of that row. A wire comes out from behind only at its
 * clamp: into the gap between the rows and straight into the window. So in the gaps and under the last row only vertical wires are seen, and nothing crosses. The trunks that stand side by side
 * are tied up (`rearTies`).
 *
 * y is measured down from the top of the box, d — the depth of the panel 3D (−y out of the wall).
 */
/** Pitch of the wires behind the devices, mm: the wire of 4 mm² and a gap. */
const REAR_PITCH = 4.4;
/** The places of the runs behind a row: the distance from the axis of the rail (past the rail, under the edge of the bodies), mm. */
const RUN_FROM = 20.5,
  RUN_TO = 38.2;
/** How far a trunk may stand from the clamp it goes to, in pitches: usually, round the insulators of the open bars. */
const REACH = 14,
  REACH_BAR = 18;
/** The back of the rail behind its flanges, mm. */
const RAIL_BACK = 7.5;
/** Between the two layers of wires, mm: 3.4 mm of a wire of 2.5 mm² and a gap. */
const LAYERS = 3.8,
  WIDE = 5.2;
/** The least room between the seat of the devices on the rail and the back of the box for two layers of wires, mm. */
const REAR_MIN = 13;

/**
 * The depths of the two layers behind the devices: h — the runs along the rows, v — the trunks (nearer to the back); null — the box is too shallow (a small surface box).
 * @param {number} yFl depth of the flanges of the rails
 * @param {number} yB depth of the back of the box
 * @param {boolean} [bars] open bars stand on the back: the layers go behind them, at the very back
 * @returns {{h: number, v: number}|null}
 */
export function rearDepths(yFl, yB, bars = false) {
  if (yB - yFl < REAR_MIN) return null;
  // at the very back both layers of 2.5 mm² (3.4 mm) go behind the rail even in a shallow box
  // (a thick wire touches the runs there), in a deep one there is a place for a wire of 10 mm² too
  const deep = yB - yFl - RAIL_BACK > 2 * WIDE,
    v = deep ? yB - 3.1 : yB - 1.75,
    back = deep ? v - WIDE : v - LAYERS,
    h = bars ? back : Math.min(back, yFl + RAIL_BACK + 3.5);
  return { h, v: h + v - back };
}
/** The clamp q stands under the clamp p in the next row, both open into the gap between the rows. */
const facing = (p, q) =>
  p.o === 1 && q.o === -1 && q.row === p.row + 1 && !p.face && !q.face && Math.abs(p.x - q.x) < 9;
/** What a place costs: a touch in the layer, a crossing in sight, a mm of a run in sight, the half of the row behind the rail, a shift from the clamp (per pitch). */
const COST = {
  // past the way of another wire from its clamp to the back: avoided where there is another place (no search for it — it often stays)
  leg: 1.5,
  touch: 20,
  cross: 4,
  mm: 0.03,
  half: 0.4,
  shift: 0.02,
  deep: 0.05,
  fore: 2,
  tight: 0.3,
  steep: 0.6,
  pair: 1.5
};
/** The gap between two wires, mm (the check of the panel takes 0.35). */
const REAR_GAP = 0.4;
/** Passes over all the wires, then the tries to make room for the wires that still touch or cross. */
const PASSES = 3,
  TRIES = 100;
/** The layer of a piece that goes from the clamp to the back: it is in the way of every trunk and run. */
const REAR_LEG = 9;
/** The last routes by their data: the picture, the check and the list of the panel ask for the same ones. */
const REAR_MEMO = new Map();
/** The bodies in front of the wires as a map of 1 mm: { at(x, y) — hidden, bare(x0, x1, y) — mm of a run in sight }. */
function coverMap(cov) {
  const X = Math.ceil(Math.max(0, ...cov.map(b => b[1]))) + 1,
    Y = Math.ceil(Math.max(0, ...cov.map(b => b[3]))) + 1,
    M = new Uint8Array(X * Y),
    sums = new Map();
  for (const [x0, x1, y0, y1] of cov)
    for (let y = Math.max(0, Math.ceil(y0)); y < Math.min(Y, Math.floor(y1)); y++)
      M.fill(1, y * X + Math.max(0, Math.ceil(x0)), y * X + Math.max(0, Math.floor(x1)));
  const line = y => {
    let s = sums.get(y);
    if (!s) {
      sums.set(y, (s = new Uint16Array(X + 1)));
      for (let x = 0; x < X; x++) s[x + 1] = s[x] + (y >= 0 && y < Y ? M[y * X + x] : 0);
    }
    return s;
  };
  const cl = x => Math.max(0, Math.min(X, Math.round(x)));
  return {
    at: (x, y) => x >= 0 && y >= 0 && x < X && y < Y && M[Math.floor(y) * X + Math.floor(x)] === 1,
    bare: (x0, x1, y) => {
      const s = line(Math.floor(y));
      return x1 - x0 - (s[cl(x1)] - s[cl(x0)]);
    }
  };
}
/**
 * The routes: for every wire the points [x, y, d] from its end a to its end b. A wire changes its place along the row only behind the devices of a row, so in the gaps between the rows it is always
 * upright: at a clamp — in front of the trunks, else — a trunk. The place of the trunk and the heights of the runs are chosen so that the wire touches no other in its layer and crosses none in sight
 * (`COST`); the short wires take their places first, then every wire looks for a better one, at last the wires in the way of one that still touches are laid anew after it (kept when the sum is less).
 * @param {{a: object, b: object, r: number}[]} list0 ends of the wires: { x, y, o (−1 up, +1 down — where the wire goes out of the clamp), ap (the height it turns back at), row, dOut (the depth of its
 *   straight line out of the box), face (the clamp takes the wire from its face), straight (a line that leaves the box on the side of its clamp with no row between), front: [[x, y, d], …] (the points in
 *   front, from the clamp to the turn), out (outside the box) }; r — the radius of the wire
 * @param {{rowY: number[], h: number, v: number, x0: number, x1: number, dOut: number, back: number, yB: number, yF: number|null, bar: (function(number): boolean), shut: {x: number, w: number, y: number}[], cov: number[][]}} P
 *   rowY — the axes of the rails, x0…x1 — the walls of the box, dOut — the depth of a line straight out of the box, back — the back of the rails, yB — the back of the box, bar(row) — the row is an open bar,
 *   yF — the gap under the last rail when there are open bars under it: a line may go on in front of them from there, shut — the insulators of the bars no trunk goes through, cov — the bodies of the devices that hide the back of the box [x0, x1, y0, y1]
 * @param {number} [seed] of the tries: another one — another result
 * @returns {{pts: number[][], trunk: {x: number, y0: number, y1: number}|null, bad: number}[]} bad — what a wire that touches or crosses another one in sight costs
 */
export function rearRoutes(list0, P, seed = 7) {
  // a wire that comes to an open bar from above hooks into its clamp from below: in front of the bars, from the gap under the last rail
  const last = P.rowY.length - 1 - P.rowY.filter((_, q) => P.bar && P.bar(q)).length,
    hook = (E, o) => {
      if (E.out || !P.bar || !P.bar(E.row) || (o.out && o.y > P.yF)) return E;
      return {
        ...E,
        ap: P.yF,
        row: last,
        row0: E.row,
        o: 1,
        straight: false,
        cut: P.yF,
        front: [...E.front, [E.x, E.ap, P.dOut], [E.x, P.yF, P.dOut]]
      };
    },
    list = list0.map(w => ({ ...w, a: hook(w.a, w.b), b: hook(w.b, w.a) }));
  // the hooks stand one beside the other: the one of an upper bar steps aside of the one of a lower bar and of the lines that go down straight
  const taken = list.flatMap(w =>
      [w.a, w.b].filter(E => E.straight && E.o > 0 && !P.bar?.(E.row)).map(E => ({ x: E.x, r: w.r }))
    ),
    hooks = list.flatMap(w => [w.a, w.b].filter(E => E.cut).map(E => ({ E, r: w.r })));
  const clamps = list.flatMap(w => [w.a, w.b].filter(E => !E.out && P.bar?.(E.cut ? E.row0 : E.row)));
  for (const { E, r } of hooks.sort((p, q) => q.E.front[0][1] - p.E.front[0][1])) {
    const x =
      [0, -1, -2, -3, -4, -5, 1, 2, 3]
        .map(k => E.x + (k * REAR_PITCH) / 2)
        .find(
          v =>
            taken.every(q => Math.abs(q.x - v) >= q.r + r + REAR_GAP + (q.hook ? 0.5 : 0)) &&
            (v === E.x ||
              !clamps.some(
                c =>
                  c.y === E.y &&
                  (c.x - E.x) * Math.sign(v - E.x) > 0.1 &&
                  (c.x - E.x) * Math.sign(v - E.x) < Math.abs(v - E.x) + r + 1
              ))
        ) ?? E.x;
    taken.push({ x, r, hook: true });
    E.x = x;
    E.front.slice(-2).forEach(p => (p[0] = x));
  }
  const key = JSON.stringify([seed, list, P, P.rowY.map((_, r) => !!(P.bar && P.bar(r)))]);
  if (REAR_MEMO.has(key)) return REAR_MEMO.get(key);
  const map = coverMap(P.cov);
  // the pieces of the placed wires seen from the front: up — upright, p — its place across, lo…hi, l — the layer (3 — over the open bars, 2 — the runs, 1 — the trunks, 0 — in front), r — the radius
  const segs = list.map(() => []),
    shut = [];
  for (const s of P.shut || []) shut.push({ x0: s.x - 2.2, x1: s.x + s.w + 2.2, y0: s.y - 9.6, y1: s.y + 9.6 });
  const seg = (up, p, a, b, l, r) => ({ up, p, lo: Math.min(a, b), hi: Math.max(a, b), l, r });
  /** What two pieces cost together. */
  const meet = (s, o) => {
    if (s.l === REAR_LEG || o.l === REAR_LEG) {
      const [g, q] = s.l === REAR_LEG ? [s, o] : [o, s];
      if (q.l !== 1 && q.l !== 2) return 0;
      const a = g.r + q.r + REAR_GAP,
        [across, y] = q.up ? [q.p - g.p, g.lo] : [q.p - g.lo, g.p];
      return Math.abs(across) < a && y > q.lo - a && y < q.hi + a ? (Math.abs(across) < 2 ? 2 : 1) * COST.leg : 0;
    }
    if (s.up === o.up)
      return s.l &&
        s.l === o.l &&
        s.hi > o.lo - 3 &&
        s.lo < o.hi + 3 &&
        Math.abs(s.p - o.p) < s.r + o.r + REAR_GAP + (s.l === 3 ? 0.6 : 0)
        ? COST.touch
        : 0;
    const h = s.up ? o : s,
      v = s.up ? s : o;
    const near = h.r + v.r + REAR_GAP,
      one = h.l && h.l === v.l;
    if (one) {
      // the runs and their rises to the clamps lie in one layer
      if (v.p > h.lo - near && v.p < h.hi + near && h.p > v.lo - near && h.p < v.hi + near) return COST.touch;
      return 0;
    }
    if (v.p <= h.lo || v.p >= h.hi || h.p <= v.lo || h.p >= v.hi) return 0;
    const seen = map.at(v.p, h.p) ? 0 : COST.cross;
    if (h.l && v.l && near > P.v - P.h + 0.05) return P.v - P.h < WIDE ? COST.tight + seen : COST.touch;
    return seen;
  };
  // what a piece costs among the placed ones; past `max` nobody asks
  const price = (S, i, max = 1e9) => {
    let c = 0;
    for (const s of S) {
      if (s.l === 1 || s.l === 2)
        for (const o of shut)
          if (
            s.up
              ? s.p > o.x0 && s.p < o.x1 && s.hi > o.y0 && s.lo < o.y1
              : s.p > o.y0 && s.p < o.y1 && s.hi > o.x0 && s.lo < o.x1
          )
            c += COST.touch;
      if (!s.up) c += COST.mm * map.bare(s.lo, s.hi, s.p);
      for (let j = 0; j < segs.length; j++) {
        if (j === i) continue;
        const Q = segs[j];
        for (let k = 0; k < Q.length; k++) c += meet(s, Q[k]);
        if (c >= max) return c;
      }
    }
    return c;
  };
  const far = shut.length ? REACH_BAR : REACH,
    near = x =>
      Array.from({ length: 4 * far + 1 }, (_, k) => x + ((k % 2 ? 1 : -1) * Math.ceil(k / 2) * REAR_PITCH) / 2).filter(
        v => v > P.x0 && v < P.x1
      ),
    bar = row => !!(P.bar && P.bar(row));
  /** Heights of the runs behind a row: [y, its price, beyond the rail]; o — the side the wire comes from. */
  const lanes = (row, o, deep) => {
    if (bar(row)) return [0, REAR_PITCH, -REAR_PITCH, -11.5, -15.5].map(z => [P.rowY[row] + z, 0, false]);
    const L = [];
    for (const q of [o, -o])
      for (let z = RUN_FROM; z <= RUN_TO; z += REAR_PITCH)
        L.push([P.rowY[row] + q * z, q === o ? 0 : COST.half, q !== o]);
    // behind the rail itself, when the layer is deep enough
    if (deep) for (let z = -3; z <= 3; z++) L.push([P.rowY[row] + z * REAR_PITCH, COST.half / 2, true]);
    return L;
  };
  const front = (E, r) => [
    ...E.front.slice(1).map((p, k) => seg(true, p[0], E.front[k][1], p[1], E.cut && k > E.front.length - 3 ? 3 : 0, r)),
    // the wire goes through between two devices to the back
    seg(true, E.x, E.ap, E.ap, REAR_LEG, r)
  ];
  // over the open bars: a line leaves the box in front of them, as the lines of the last row do
  const fore = P.yF != null;
  // the short wires between two clamps one under the other: only while no two of them cross
  const pairs = list
      .map((w, i) => ({ i, p: facing(w.a, w.b) ? w.a : facing(w.b, w.a) ? w.b : null, w }))
      .filter(q => q.p && !q.w.a.out && !q.w.b.out),
    low = q => (q.p === q.w.a ? q.w.b : q.w.a).x,
    short = new Set();
  for (const q of pairs)
    if (!pairs.some(o => short.has(o.i) && o.p.row === q.p.row && (o.p.x - q.p.x) * (low(o) - low(q)) < 0))
      short.add(q.i);
  const route = i => {
    const w = list[i],
      r = w.r,
      flip = !!w.a.out,
      [e, t] = flip ? [w.b, w.a] : [w.a, w.b],
      done = (pts, S, trunk, c = 0) => ({
        pts: flip ? [...pts].reverse() : pts,
        S,
        trunk,
        c,
        out: t.out ? pts[pts.length - 1][0] : null
      });
    if (t.out && e.straight)
      return done(
        [...(e.face ? e.front : e.front.slice(0, 1)), [e.x, t.y, e.dOut ?? P.dOut]],
        fore && !bar(e.row) && t.y > P.yF
          ? [seg(true, e.x, e.front[0][1], P.yF, 0, r), seg(true, e.x, P.yF, t.y, 3, r)]
          : [seg(true, e.x, e.front[0][1], t.y, 0, r)],
        null
      );
    if (short.has(i))
      // two clamps one under the other over one gap: a short wire in front, straight from clamp to clamp
      return done(
        [
          ...e.front.slice(0, 1),
          [e.x, e.y + (t.y - e.y) * 0.4, e.front[0][2]],
          [t.x, e.y + (t.y - e.y) * 0.6, t.front[0][2]],
          ...t.front.slice(0, 1)
        ],
        [seg(true, (e.x + t.x) / 2, e.y, t.y, 0, r), seg(false, (e.y + t.y) / 2, e.x, t.x, 0, r)],
        null
      );
    // e — the end the route begins at (a clamp when the wire leaves the box), t — the other one
    const ye = t.out ? t.y : t.ap,
      dir = ye > e.ap ? 1 : -1,
      // the layer of the runs passes behind the rail
      clear = 2 * r < P.yB - P.back - 0.1,
      // a thick wire lies as far from the rail and from the back as it can
      dh = Math.max(P.h, Math.min(P.back + r + 0.05, P.yB - r - 0.05)),
      dv = Math.min(P.v, P.yB - r - 0.05),
      F = [...front(e, r), ...(t.out ? [] : front(t, r))];
    // the pieces near a run by its height: a run is tried many times at one height
    const nearY = new Map();
    const along = (H, max) => {
      let L = nearY.get(H.p);
      if (!L) {
        nearY.set(H.p, (L = []));
        for (let j = 0; j < segs.length; j++)
          if (j !== i)
            for (const o of segs[j])
              if (o.up ? o.lo < H.p + 7 && o.hi > H.p - 7 : o.l === 2 && Math.abs(o.p - H.p) < 7) L.push(o);
      }
      let c = COST.mm * map.bare(H.lo, H.hi, H.p);
      for (const o of shut) if (H.p > o.y0 && H.p < o.y1 && H.hi > o.x0 && H.lo < o.x1) c += COST.touch;
      for (let k = 0; k < L.length && c < max; k++) c += meet(H, L[k]);
      return c;
    };
    // the rises from the clamps do not depend on the trunk: counted once
    const rises = new Map([e, t].map(E => [E, { at: null, 1: new Map(), 2: new Map() }]));
    const rise = (E, y, l) => {
      const q = rises.get(E),
        kept = q[l].get(y);
      if (kept !== undefined) return kept;
      if (!q.at) {
        q.at = [];
        for (let j = 0; j < segs.length; j++)
          if (j !== i)
            for (const o of segs[j])
              if (o.up ? Math.abs(o.p - E.x) < 7 : o.lo < E.x + 7 && o.hi > E.x - 7) q.at.push(o);
      }
      const H = seg(true, E.x, E.ap, y, l, r);
      let c = 0;
      for (const o of shut) if (H.p > o.x0 && H.p < o.x1 && H.hi > o.y0 && H.lo < o.y1) c += COST.touch;
      for (const o of q.at) c += meet(H, o);
      q[l].set(y, c);
      return c;
    };
    // the way from the clamp E to the trunk x: behind a row (`rows`), the points and the pieces
    const side = (E, x, rows, max) => {
      if (Math.abs(x - E.x) < 0.1) return { c: E.many && !E.nth ? COST.pair : 0, y: E.ap, pts: [[x, E.ap, dv]], S: [] };
      let best = null;
      for (const [row, on] of rows)
        for (const [y, c1, deep] of lanes(row, on ? -E.o : E.o, clear))
          for (const v of deep || on ? (clear ? [true, false] : [true]) : [false, true]) {
            // past the rail the wire goes in the deeper layer first
            const c0 =
              c1 +
              (v === (deep || on) ? 0 : COST.deep) +
              (Math.abs(y - E.ap) < 18 ? COST.steep : 0) +
              // two wires of one clamp: the one that turns back farther out goes deeper
              (E.many && v !== E.nth > 0 ? COST.pair : 0);
            const top = best ? best.c : max;
            let c = c0 + rise(E, y, v ? 1 : 2);
            if (c >= top) continue;
            const H = seg(false, y, E.x, x, 2, r);
            c += along(H, top - c);
            if (c < top - 1e-9)
              best = {
                c,
                y,
                S: [seg(true, E.x, E.ap, y, v ? 1 : 2, r), H],
                pts: [
                  [E.x, E.ap, v ? dv : dh],
                  [E.x, y, v ? dv : dh],
                  ...(v ? [[E.x, y, dh]] : []),
                  [x, y, dh],
                  [x, y, dv]
                ]
              };
          }
      return best;
    };
    // behind its own row or, when the wire goes that way, behind any of the next ones
    const rowsE = [[e.row, false]];
    // (not past the clamp just opposite: its wire goes to the back there)
    const facingIt = list.some(
      (q, j) =>
        j !== i &&
        [q.a, q.b].some(E => !E.out && !E.cut && E.row === e.row + e.o && E.o === -e.o && Math.abs(E.x - e.x) < 2)
    );
    if (e.o === dir && !bar(e.row) && !facingIt)
      for (let q = e.row + dir; P.rowY[q] !== undefined && !bar(q) && (q - (t.row ?? 99 * dir)) * dir <= 0; q += dir)
        rowsE.push([q, true]);
    let best = null;
    for (const x of new Set(
      t.out ? (t.x == null ? near(e.x) : [t.x, ...near(e.x), ...near(t.x)]) : [e.x, t.x, ...near(t.x), ...near(e.x)]
    )) {
      const k = Math.min(Math.abs(x - (t.x ?? e.x)), t.out ? 1e9 : Math.abs(x - t.x)) / REAR_PITCH;
      let c = COST.shift * k;
      const top = best ? best.c : 1e9;
      if (c >= top) continue;
      const A = side(e, x, rowsE, top - c);
      if (!A) continue;
      c += A.c;
      const B = t.out ? { c: 0, y: t.y, pts: [], S: [] } : side(t, x, [[t.row, false]], top - c);
      if (!B) continue;
      c += B.c;
      const T = [seg(true, x, A.y, B.y, 1, r)],
        ct = c + price(T, i, top - c);
      if (ct < top - 1e-9) best = { c: ct, x, A, B, T };
      if (!fore || !t.out || t.y < P.yF) continue;
      // in front of the bars: a line of a device — from the gap under the last rail, a wire of a bar — at once
      const low = bar(e.row);
      if (low && x !== e.x) continue;
      const y = low ? e.ap : P.yF,
        Q = [...(low ? [] : [seg(true, x, A.y, y, 1, r)]), seg(true, x, y, t.y, 3, r)],
        cq = c + COST.fore + price(Q, i, (best ? best.c : 1e9) - c);
      if (cq < (best ? best.c : 1e9) - 1e-9)
        best = { c: cq, x, A, B, T: Q, over: [...(low ? [] : [[x, y, dv]]), [x, y, P.dOut], [x, t.y, P.dOut]] };
    }
    const { x, A, B, T, over } = best;
    return done(
      [
        ...e.front,
        ...(over && bar(e.row) ? [] : A.pts),
        ...(over || (t.out ? [[x, t.y, dv]] : [...B.pts].reverse())),
        ...(t.out ? [] : [...t.front].reverse())
      ],
      [...F, ...A.S, ...B.S, ...T],
      over && bar(e.row) ? null : { x, y0: A.y, y1: over ? P.yF : B.y },
      best.c
    );
  };
  // the pieces in front stand where the clamps are: every wire knows them from the start
  const bare = w => [w.a, w.b].flatMap(E => (E.out ? [] : front(E, w.r)));
  list.forEach((w, i) => (segs[i] = bare(w)));
  const out = [],
    lay = i => {
      out[i] = route(i);
      segs[i] = out[i].S;
    };
  const order = list
    .map((w, i) => ({ i, l: Math.abs((w.a.ap ?? w.a.y) - (w.b.ap ?? w.b.y)) }))
    .sort((p, q) => p.l - q.l || p.i - q.i)
    .map(q => q.i);
  for (let pass = 0; pass < PASSES; pass++) for (const i of order) lay(i);
  // the wires in the way of i
  const foes = i =>
    list.map((_, j) => j).filter(j => j !== i && segs[i].some(s => segs[j].some(o => meet(s, o) >= COST.cross)));
  const cost = i => price(segs[i], i);
  let bad = order.filter(i => cost(i) >= COST.cross),
    rnd = seed;
  const rand = n => (rnd = (rnd * 1103515245 + 12345) & 0x7fffffff) % n;
  for (let k = 0, idle = 0; k < TRIES && bad.length && idle < (bad.length > 20 ? 6 : 30); k++, idle++) {
    const i = bad[rand(bad.length)],
      kept = segs.slice(),
      outs = out.slice(),
      best = k % 3 === 0;
    if (best) {
      // the place it would take alone: the others make way
      list.forEach((w, j) => j !== i && (segs[j] = bare(w)));
      lay(i);
      kept.forEach((S, j) => j !== i && (segs[j] = S));
    }
    // two neighbours of its trunk are laid anew with it
    const at = q => (out[q].trunk ? out[q].trunk.x : -1e3),
      side2 = order.filter(q => q !== i && Math.abs(at(q) - at(i)) < 24),
      other = () => (side2.length ? side2 : order)[rand((side2.length ? side2 : order).length)],
      set = [...new Set([i, ...foes(i), ...(best ? [] : [other(), other(), other()])])],
      sum = () => set.reduce((c, j) => c + cost(j), 0);
    const mine = segs[i];
    segs[i] = kept[i];
    const c0 = sum();
    segs[i] = mine;
    // the others in a new order, sometimes before it
    const seq = set.slice(1).sort(() => (rand(8) < 4 ? -1 : 1));
    if (!best) seq.splice(k % 2 ? 0 : seq.length, 0, i);
    for (const j of seq) segs[j] = bare(list[j]);
    for (const j of seq) lay(j);
    for (const j of [i, ...seq]) lay(j);
    const c1 = sum();
    if (c1 > c0 + 1e-6) for (const j of set) [segs[j], out[j]] = [kept[j], outs[j]];
    else if (c1 < c0 - 1e-6) ((idle = 0), (bad = order.filter(j => cost(j) >= COST.cross)));
  }
  const res = out.map((r, i) => {
    const c = cost(i);
    return { pts: r.pts, trunk: r.trunk, bad: c >= COST.cross ? c : 0 };
  });
  if (REAR_MEMO.size > 7) REAR_MEMO.delete(REAR_MEMO.keys().next().value);
  REAR_MEMO.set(key, res);
  return res;
}
/**
 * The cable ties: a strap round every bundle of trunks (two and more side by side) in each gap between the rows and under the last row.
 * @param {{trunk: object|null}[]} R `rearRoutes`
 * @param {number[]} ys heights of the ties
 * @returns {{x0: number, x1: number, y: number}[]}
 */
export function rearTies(R, ys) {
  const T = [];
  for (const y of ys) {
    const xs = R.filter(
      r => r.trunk && Math.min(r.trunk.y0, r.trunk.y1) < y - 4 && Math.max(r.trunk.y0, r.trunk.y1) > y + 4
    )
      .map(r => r.trunk.x)
      .sort((p, q) => p - q);
    let g = [];
    const end = () => {
      if (g.length > 1) T.push({ x0: g[0] - 2.8, x1: g[g.length - 1] + 2.8, y });
      g = [];
    };
    for (const x of xs) {
      if (g.length && x - g[g.length - 1] > REAR_PITCH + 1.5) end();
      g.push(x);
    }
    end();
  }
  return T;
}
