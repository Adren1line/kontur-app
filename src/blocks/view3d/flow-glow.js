/**
 * blocks/view3d/flow-glow
 *
 * Расчёт свечения-«облака» вдоль пути трубы или провода (без three.js, считается и в Node): частицы ставятся по осевой линии
 * нарисованного элемента с постоянным шагом по длине дуги (не по вершинам — на поворотах нет сгустков), дерево потока (от источника
 * к потребителям по `run.from` / `run.to`), расписание вспышек электрики и яркость импульса в точке. Рисует это `flow-fx.js`.
 *
 * Вспышка электрики: раз в 5–10 с (случайный интервал на цепь с детерминированным зерном) из источника по проводу идёт яркий
 * белый импульс до каждого потребителя ветки (на разветвлении он делится), у потребителя разворачивается и возвращается в щит по
 * тому же пути. Скорость — в м/с, ограничена, так что путь до самого дальнего потребителя занимает около 1,25 с.
 * Все числа эффекта — в одном месте, в `GLOW`.
 */
/** Numbers of the effect (mm, s, mm/s): one place for the look and the timing. */
export const GLOW = {
  /** Distance between the particles along the line, mm (the glow cloud is 5 steps wide: the gaussians merge without beads). */
  step: 30,
  /** Least step of a thin cable (denser, as the cloud of a cable is thinner), mm. */
  stepWire: 22,
  /** Particle budget of one scene: desktop / phone (AR); the step grows when the lines are longer. */
  maxDesktop: 9000,
  maxPhone: 3500,
  /** Sprite on the screen, px: the smallest (3D / AR) and the largest (the device limit of the point size is kept below this too). */
  minPx: 3,
  minPxAR: 5,
  maxPx: 240,
  /** The sprite width, px, from which the light fades towards the camera (3D window / AR: over the camera picture it fades earlier). */
  nearPx: 2000,
  nearPxAR: 40,
  /** The light over the camera picture (AR) relative to the 3D window. */
  arGain: 2.0,
  /** Depth of the running bands of a pipe (0…1 of the brightness; the same colour, a smooth wave). */
  bandDepth: 0.22,
  /** The flash of the electric circuit: the interval between two flashes, s (a random one per circuit within these limits). */
  pulseMin: 5,
  pulseMax: 10,
  /** The first flash comes this many s after the circuit is shown (a random one within the limits). */
  firstMin: 1,
  firstMax: 3,
  /** The time the flash takes to reach the farthest consumer, s; the speed is kept within vMin…vMax. */
  pulseOut: 1.25,
  vMin: 2500,
  vMax: 50000,
  /** The width of the flash (the gaussian sigma along the line), mm. */
  pulseSigma: 260,
  /** Where the drawn axes of two runs stand apart at a node by more than joinMin and up to joinMax mm, the glow gets a lead through the node. */
  joinMin: 1,
  joinMax: 250,
  /** The pipe flow: the length of one bright band along the line, mm, and its speed, mm/s. */
  bandLen: 1600,
  bandSpeed: 450,
  /** The seed of the flash intervals (tests set their own). */
  seed: 1
};

/** Deterministic random 0…1 of three integers (mulberry-like hash of the seed, the circuit and the number of the flash). */
function glowRand(seed, key, k) {
  let h = (seed | 0) ^ 0x9e3779b9;
  const mix = x => {
    h = Math.imul(h ^ (x | 0), 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
  };
  const s = String(key);
  for (let i = 0; i < s.length; i++) mix(s.charCodeAt(i));
  mix(k);
  mix(k * 7 + 3);
  return (h >>> 0) / 4294967296;
}

/** Length of a 3D polyline, mm. */
export function glowLen(pts) {
  let s = 0;
  for (let i = 1; i < pts.length; i++)
    s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
  return s;
}

/**
 * Puts points along a polyline at an even distance along the arc: n = round(len / step) points at the middles of n equal parts, so the
 * distance between neighbours is the same on a straight piece and on a bend, and the parts of two runs that meet leave no gap or lump.
 * @param {number[][]} pts the line, [x, y, z] mm
 * @param {number} step wanted distance between points, mm
 * @returns {{p: number[][], s: number[], len: number, step: number}} the points, their distances from the start, the length, the step used
 */
function glowResample(pts, step) {
  const len = glowLen(pts);
  const n = Math.max(1, Math.round(len / step));
  const st = len / n;
  const p = [],
    s = [];
  let i = 0,
    cum = 0;
  for (let k = 0; k < n; k++) {
    const d = (k + 0.5) * st;
    while (
      i + 1 < pts.length - 1 &&
      cum + Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1], pts[i + 1][2] - pts[i][2]) < d
    ) {
      cum += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1], pts[i + 1][2] - pts[i][2]);
      i++;
    }
    const a = pts[i],
      b = pts[Math.min(i + 1, pts.length - 1)];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
    const t = Math.max(0, Math.min(1, (d - cum) / L));
    p.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    s.push(d);
  }
  return { p, s, len, step: st };
}

/**
 * The tree of the flow of a path: for each run the distance of its start from the source along the line (`d0`), its length, and the
 * distances of the consumers (the ends nobody continues from) that lie after it (`leaves`, at most 8, rounded to 100 mm). `dmax` is
 * the distance to the farthest consumer; `roots` — the nodes the flow starts from.
 * @param {object[]} runs runs of a FlowPath: { pts, known, from, to }
 * @returns {{runs: object[], dmax: number, roots: string[]}}
 */
function glowTree(runs) {
  const R = runs.map((r, i) => ({ i, r, len: glowLen(r.pts), d0: 0, leaves: null, known: r.known !== false }));
  const outOf = new Map(),
    ins = new Set();
  for (const x of R) {
    if (!x.known || x.r.from == null) continue;
    if (!outOf.has(x.r.from)) outOf.set(x.r.from, []);
    outOf.get(x.r.from).push(x);
    ins.add(x.r.to);
  }
  const roots = [...outOf.keys()].filter(k => !ins.has(k));
  const seen = new Set();
  const st = roots.slice();
  const dist = new Map(roots.map(k => [k, 0]));
  while (st.length) {
    const k = st.shift();
    for (const x of outOf.get(k) || []) {
      if (seen.has(x)) continue;
      seen.add(x);
      x.d0 = dist.get(k);
      if (!dist.has(x.r.to)) {
        dist.set(x.r.to, x.d0 + x.len);
        st.push(x.r.to);
      }
    }
  }
  // several sources (sewage from the fixtures, a heating return) merge into one line: the coordinate of the flow is then counted back from the
  // sink, so that it is the same at a merge node whichever branch comes in and grows toward the sink
  if (roots.length > 1) {
    const into = new Map();
    for (const x of R) {
      if (!x.known || x.r.from == null) continue;
      if (!into.has(x.r.to)) into.set(x.r.to, []);
      into.get(x.r.to).push(x);
    }
    const sinks = [...ins].filter(k => !outOf.has(k));
    const back = new Map(sinks.map(k => [k, 0]));
    const q = sinks.slice(),
      done = new Set();
    while (q.length) {
      const k = q.shift();
      for (const x of into.get(k) || []) {
        if (done.has(x)) continue;
        done.add(x);
        if (!back.has(x.r.from)) {
          back.set(x.r.from, back.get(k) + x.len);
          q.push(x.r.from);
        }
      }
    }
    const tot = Math.max(0, ...roots.map(k => back.get(k) || 0));
    for (const x of R) if (x.known && back.has(x.r.from)) x.d0 = Math.max(0, tot - back.get(x.r.from));
    seen.clear();
    for (const x of R) if (x.known && back.has(x.r.from)) seen.add(x);
  }
  // the consumers after each run (depth first from the leaves up; a loop is cut by the visit mark)
  const memo = new Map();
  const leavesOf = (x, guard) => {
    if (memo.has(x)) return memo.get(x);
    if (guard.has(x)) return [];
    guard.add(x);
    const nx = outOf.get(x.r.to) || [];
    let L;
    if (!nx.length) L = [Math.round((x.d0 + x.len) / 100) * 100];
    else {
      const set = new Set();
      for (const y of nx) for (const v of leavesOf(y, guard)) set.add(v);
      L = [...set].sort((a, b) => a - b);
    }
    if (L.length > 8) L = L.filter((_, i) => i % Math.ceil(L.length / 8) === 0 || i === L.length - 1).slice(0, 8);
    guard.delete(x);
    memo.set(x, L);
    return L;
  };
  let dmax = 0;
  for (const x of R) {
    if (!seen.has(x)) {
      x.leaves = [];
      continue;
    }
    x.leaves = leavesOf(x, new Set());
    for (const v of x.leaves) dmax = Math.max(dmax, v);
  }
  return { runs: R, dmax, roots };
}

/** Speed of the flash, mm/s: the farthest consumer in `GLOW.pulseOut` seconds, kept within `GLOW.vMin` … `GLOW.vMax`. */
export function pulseSpeed(dmax) {
  return Math.max(GLOW.vMin, Math.min(GLOW.vMax, dmax / GLOW.pulseOut));
}
/** How long a flash lives, s: there to the farthest consumer and back, with a little room for the width of the pulse. */
export function pulseLife(dmax) {
  const v = pulseSpeed(dmax);
  return (2 * dmax + 4 * Math.max(GLOW.pulseSigma, v * 0.035)) / v;
}

/**
 * The schedule of the flashes of one circuit: `starts(n)` — the first n start times, s (the first one after `firstMin…firstMax`,
 * then an interval `pulseMin…pulseMax` after each); `at(t, life)` — the age τ of the flash that is on at the time t (s), or -1.
 * The same seed and circuit key give the same times.
 * @param {number} seed seed of the random numbers
 * @param {string} key circuit key (the path system)
 */
export function pulseClock(seed, key) {
  const st = [];
  const grow = n => {
    while (st.length < n) {
      const k = st.length;
      st.push(
        k === 0
          ? GLOW.firstMin + (GLOW.firstMax - GLOW.firstMin) * glowRand(seed, key, 0)
          : st[k - 1] + GLOW.pulseMin + (GLOW.pulseMax - GLOW.pulseMin) * glowRand(seed, key, k)
      );
    }
  };
  return {
    starts(n) {
      grow(n);
      return st.slice(0, n);
    },
    at(t, life) {
      if (t < 0) return -1;
      // the number of the last flash that began by t (the schedule grows until it passes t)
      let n = Math.max(1, st.length);
      grow(n);
      while (st[st.length - 1] <= t) grow(st.length + 32);
      let lo = 0,
        hi = st.length - 1;
      while (lo < hi) {
        const m = (lo + hi + 1) >> 1;
        if (st[m] <= t) lo = m;
        else hi = m - 1;
      }
      if (st[lo] > t) return -1;
      const tau = t - st[lo];
      return tau <= life ? tau : -1;
    }
  };
}

/**
 * Brightness 0…1+ of the flash at the distance x from the source on a run with the consumers `leaves` after it, at the age τ (s) of the
 * flash that goes at the speed v (mm/s): the pulse that goes out (x = v·τ) and the pulses that come back from each consumer
 * (x = 2L − v·τ, from the moment τ = L / v). The width is `GLOW.pulseSigma`.
 */
export function pulseGain(x, leaves, tau, v) {
  if (tau < 0) return 0;
  // a fast pulse is wider (about two frames of its way), so it does not skip between two frames
  const w = Math.max(GLOW.pulseSigma, v * 0.035);
  let g = 0;
  let d = (x - v * tau) / w;
  if (d > -3 && d < 3) g += Math.exp(-d * d);
  for (const L of leaves) {
    if (tau * v < L) continue;
    d = (x - (2 * L - v * tau)) / w;
    if (d > -3 && d < 3) g += Math.exp(-d * d);
  }
  return Math.min(1.4, g);
}

/**
 * Layout of the particles of a path: for every run the points at an even step along its axis, the distance from the source (`s`: the
 * flow coordinate for the bands and the flash) and the index range of the run.
 * @param {object} P a FlowPath
 * @param {number} step distance between particles, mm
 * @returns {{pos: number[], s: number[], ranges: {i: number, from: number, to: number, d0: number, leaves: number[]}[], count: number, dmax: number, step: number}}
 */
export function glowLayout(P, step) {
  const T = glowTree(P.runs);
  const pos = [],
    s = [],
    ranges = [];
  let n = 0;
  // the ends of the runs that arrive at a node: a run that starts there gets a short lead from the nearest of them when the drawn axes
  // stand a little apart at the node (a fitting, a tee body, a pipe lifted to a port), so the glow runs through the node without a gap
  const arrive = new Map();
  for (const x of T.runs) {
    if (x.r.to == null || !x.r.pts) continue;
    if (!arrive.has(x.r.to)) arrive.set(x.r.to, []);
    arrive.get(x.r.to).push(x.r.pts[x.r.pts.length - 1]);
  }
  for (const x of T.runs) {
    if (x.len < 1) continue;
    let pts = x.r.pts,
      d0 = x.d0;
    const near = (arrive.get(x.r.from) || [])
      .map(e => ({ e, d: Math.hypot(e[0] - pts[0][0], e[1] - pts[0][1], e[2] - pts[0][2]) }))
      .filter(c => c.d > GLOW.joinMin && c.d <= GLOW.joinMax)
      .sort((a, b) => a.d - b.d)[0];
    if (near && x.known) {
      pts = [near.e, ...pts];
      d0 = Math.max(0, d0 - near.d);
    }
    const q = glowResample(pts, step);
    const from = n;
    for (let k = 0; k < q.p.length; k++) {
      pos.push(q.p[k][0], q.p[k][1], q.p[k][2]);
      s.push(d0 + q.s[k]);
      n++;
    }
    ranges.push({ i: x.i, from, to: n, d0, leaves: x.leaves, known: x.known, lead: pts !== x.r.pts });
  }
  return { pos, s, ranges, count: n, dmax: T.dmax, step };
}

/**
 * The step of the particles for the paths of a scene: the wanted one, grown so that the total number stays within `limit`.
 * @param {number} total total length of the lines, mm
 * @param {number} want the wanted step, mm
 * @param {number} limit the particle budget
 */
export function glowStep(total, want, limit) {
  return Math.max(want, total / Math.max(1, limit));
}
