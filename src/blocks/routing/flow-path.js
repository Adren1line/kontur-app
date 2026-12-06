/**
 * blocks/routing/flow-path
 *
 * «Путь и направление» сети: по выделенной трубе или проводу находит всю связную линию (трасса) и ориентирует её по
 * топологии от источника к потребителям (или наоборот для канализации и обратки), а не по порядку точек.
 *
 * Общая часть — здесь: `flowSolve` принимает линии с ключами узлов на концах (порт прибора, устройство, свободная точка)
 * и находит узлы по геометрии (стык концов, врезка в середину другой линии), делит линии в врезках на участки и
 * ориентирует участки обходом в ширину от корней. Правила дисциплины (что источник, что потребитель, как называть узел)
 * задают блоки plumbing и electrical через `flowProvider(тип, трассировщик)`; блок view3d рисует результат и берёт
 * путь через `uiHooks.flowPathOf` (точка расширения: слои не импортируют друг друга).
 *
 * Формат пути (`FlowPath`): { kind: 'water'|'sewer'|'heat'|'power', sys, title, col, ids: [id элементов],
 * touch: [id приборов на концах], runs: [{ id, pts: [[x, y, z], …] (мм, по ходу потока; осевая нарисованного элемента), known, from, to (ключи узлов, по ним строится дерево потока) }], hubs: [{ p, name }] (коллекторы по пути), sources: [{ p, name, ent }], sinks: [{ p, name, ent, note }],
 * len (мм), notes: [строки], noSource, noSourceText (что сказать, когда источника нет),
 * load (необязательно): { q (л/с) | w (Вт), a (А), brk } — расчётная нагрузка линии из расчётов программы,
 * act (необязательно): 0…1 — как сильно загружена линия (скорость и яркость анимации); null — расчёта нет }.
 *
 * Данные участка для карточки в AR (`flowInfoOf`): блоки регистрируют `flowInfoProvider(тип, e => FlowInfo | null)`,
 * FlowInfo = { rows: [[название, значение, 'bad'?]], tag: короткая подпись для 3D }. В карточку попадают только числа,
 * которые программа считает сама; чего нет — строки нет.
 */
import { bus } from '../../core/bus.js';
import { documentState, uiHooks } from '../../core/document.js';

/** Distance between two [x, y, z] points (mm). */
const d3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], (a[2] || 0) - (b[2] || 0));
/** Nearest point of a 3D polyline to p: { s (distance along the line from its start), d (distance to it), i (segment), q (point) }. */
function nearOnLine(poly, p) {
  let best = null,
    cum = 0;
  for (let i = 0; i + 1 < poly.length; i++) {
    const a = poly[i],
      b = poly[i + 1],
      w = [b[0] - a[0], b[1] - a[1], (b[2] || 0) - (a[2] || 0)],
      L2 = w[0] * w[0] + w[1] * w[1] + w[2] * w[2],
      L = Math.sqrt(L2);
    const t =
      L2 < 1e-9
        ? 0
        : Math.max(
            0,
            Math.min(1, ((p[0] - a[0]) * w[0] + (p[1] - a[1]) * w[1] + ((p[2] || 0) - (a[2] || 0)) * w[2]) / L2)
          );
    const q = [a[0] + w[0] * t, a[1] + w[1] * t, (a[2] || 0) + w[2] * t];
    const d = d3(q, p);
    if (!best || d < best.d - 1e-9) best = { s: cum + L * t, d, i, q };
    cum += L;
  }
  return best;
}
/** The part of a 3D polyline between the distances s0 and s1 from its start; runs backwards when s0 > s1. Cut points are interpolated. */
function lineBetween(poly, s0, s1) {
  const rev = s0 > s1;
  const lo = Math.min(s0, s1),
    hi = Math.max(s0, s1);
  const out = [];
  let cum = 0;
  const at = (a, b, L, s) => {
    const t = L > 0 ? (s - cum) / L : 0;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (a[2] || 0) + ((b[2] || 0) - (a[2] || 0)) * t];
  };
  for (let i = 0; i + 1 < poly.length; i++) {
    const a = poly[i],
      b = poly[i + 1],
      L = d3(a, b),
      e = cum + L;
    if (e >= lo && cum <= hi && L > 0) {
      if (!out.length) out.push(cum >= lo ? [a[0], a[1], a[2] || 0] : at(a, b, L, lo));
      out.push(e <= hi ? [b[0], b[1], b[2] || 0] : at(a, b, L, hi));
    }
    cum = e;
  }
  if (out.length < 2) {
    const q = out[0] || (poly[0] ? [poly[0][0], poly[0][1], poly[0][2] || 0] : [0, 0, 0]);
    return [q, q.slice()];
  }
  return rev ? out.reverse() : out;
}
/**
 * Fits a run of the flow path to the drawn axis of its element: the part of the axis between the points nearest to the two ends of the
 * run (`pts` — the run as the solver cut it: the plan polyline of the line piece). The result goes the way of the run (start at the
 * start of `pts`). `pieces` — the polylines the element is drawn with (a pipe has one; a cable cut by a junction box has several):
 * when the ends fall in different pieces, the whole pieces in between are joined in order (the way through the box is a straight link).
 * @param {number[][]} pts the run, [x, y, z] points, mm
 * @param {number[][][]} pieces the drawn axes (3D polylines)
 * @returns {number[][]} the axis polyline of the run (at least two points), or `pts` when there is no axis
 */
export function flowAxisFit(pts, pieces) {
  const P = (pieces || []).filter(x => x && x.length > 1);
  if (!P.length || !pts || pts.length < 2) return pts;
  const a = pts[0],
    b = pts[pts.length - 1];
  const hit = p => {
    let best = null;
    P.forEach((L, k) => {
      const h = nearOnLine(L, p);
      if (h && (!best || h.d < best.h.d - 1e-9)) best = { k, h };
    });
    return best;
  };
  const A = hit(a),
    B = hit(b);
  if (A.k === B.k) return lineBetween(P[A.k], A.h.s, B.h.s);
  // the ends are in different pieces: A's piece to its far end, the pieces in between (by the nearest point to the run), B's piece from its near end
  const len = L => {
    let s = 0;
    for (let i = 1; i < L.length; i++) s += d3(L[i - 1], L[i]);
    return s;
  };
  const out = [];
  let cur = A.k,
    from = A.h.s;
  const used = new Set([A.k]);
  const join = seg => {
    if (!out.length) out.push(...seg);
    else out.push(...seg.slice(d3(out[out.length - 1], seg[0]) < 0.01 ? 1 : 0));
  };
  for (let guard = 0; guard < P.length; guard++) {
    const L = P[cur];
    // leave the piece by the end that is farther from B (A) / nearest to the target piece
    if (cur === B.k) {
      join(lineBetween(L, from, B.h.s));
      break;
    }
    const target = B.k;
    const ends = [0, len(L)];
    const tgt = nearOnLine(P[target], out.length ? out[out.length - 1] : a);
    const eEnd = ends.map(s => lineBetween(L, s, s)[0]).map(q => d3(q, tgt.q));
    const go = eEnd[0] < eEnd[1] ? 0 : 1;
    join(lineBetween(L, from, ends[go]));
    // next piece: the unused one nearest to the end we left by
    const last = out[out.length - 1];
    let nk = -1,
      nd = Infinity;
    P.forEach((M, k) => {
      if (used.has(k)) return;
      const h = nearOnLine(M, last);
      if (h.d < nd) {
        nd = h.d;
        nk = k;
      }
    });
    if (nk < 0) break;
    used.add(nk);
    cur = nk;
    from = nearOnLine(P[nk], last).s;
  }
  return out.length > 1 ? out : pts;
}

/** Registry of the flow tracers by element type: `flowProvider('pipe', e => FlowPath | null)`. */
const FLOW_PROV = new Map();
/** Registers the tracer of the element type `type`: a function (element) → FlowPath or null (the element has no flow). */
export function flowProvider(type, fn) {
  FLOW_PROV.set(type, fn);
}
/** True when the element type has a flow tracer (a pipe, a cable route). */
const hasFlow = e => !!e && FLOW_PROV.has(e.type);

const memo = { ver: -1, key: '', map: new Map(), epoch: 0 };
/** Flow path of the element (the whole line it belongs to, oriented), or null; kept per document version (C6). */
export function flowPathOf(e) {
  if (!e || !FLOW_PROV.has(e.type)) return null;
  const key = String(documentState.docVer);
  if (memo.key !== key) {
    memo.key = key;
    memo.map = new Map();
  }
  if (memo.map.has(e.id)) return memo.map.get(e.id);
  let p = null;
  try {
    p = FLOW_PROV.get(e.type)(e) || null;
  } catch (err) {
    console.warn('flowPathOf', err);
  }
  memo.map.set(e.id, p);
  return p;
}
uiHooks.flowPathOf = flowPathOf;
uiHooks.flowEpoch = () => memo.epoch;
/**
 * Drops the memory of the flow paths and of the piece data (they are kept per document version): called when something the drawn axis
 * depends on changes without the document changing — a model of a fitting has been loaded (the arcs and the stubs of the pipe come from it).
 */
export function flowPathsDrop() {
  memo.key = '';
  memo.epoch++;
  infoMemo.key = '';
}
bus.on('libmodel', () => {
  flowPathsDrop();
  if (uiHooks.flowFxSync) uiHooks.flowFxSync();
});

/** Registry of the data providers of a line piece by element type: `flowInfoProvider('pipe', e => FlowInfo | null)`. */
const INFO_PROV = new Map();
/** Registers the data provider of the element type `type`: a function (element) → { rows, tag } or null. */
export function flowInfoProvider(type, fn) {
  INFO_PROV.set(type, fn);
}
const infoMemo = { key: '', map: new Map() };
/** Data of the line piece for the card: { rows: [[name, value, 'bad'?]], tag } or null; kept per document version (C6). */
function flowInfoOf(e) {
  if (!e || !INFO_PROV.has(e.type)) return null;
  const key = String(documentState.docVer);
  if (infoMemo.key !== key) {
    infoMemo.key = key;
    infoMemo.map = new Map();
  }
  if (infoMemo.map.has(e.id)) return infoMemo.map.get(e.id);
  let r = null;
  try {
    r = INFO_PROV.get(e.type)(e) || null;
  } catch (err) {
    console.warn('flowInfoOf', err);
  }
  infoMemo.map.set(e.id, r);
  return r;
}
uiHooks.flowInfoOf = flowInfoOf;

/** Distance between two [x, y, …] points in the plan (mm). */
const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Length of a polyline of [x, y, z] points in the plan (mm). */
export function flowPlen(pts) {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += d2(pts[i - 1], pts[i]);
  return s;
}
/** Nearest point of the segment a–b to p in the plan: { q: [x, y, z], t } (t — the share along the segment, 0…1). */
function segNear(a, b, p) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    L2 = dx * dx + dy * dy;
  const t = L2 < 1e-9 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
  return { q: [a[0] + dx * t, a[1] + dy * t, (a[2] || 0) + ((b[2] || 0) - (a[2] || 0)) * t], t };
}
/** The part of a polyline between the plan-distances s0 and s1 from its start (with the cut points interpolated). */
function subLine(pts, s0, s1) {
  const out = [];
  let cum = 0;
  const at = (a, b, s) => {
    const L = d2(a, b) || 1,
      t = (s - cum) / L;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (a[2] || 0) + ((b[2] || 0) - (a[2] || 0)) * t];
  };
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i],
      b = pts[i + 1],
      L = d2(a, b),
      e = cum + L;
    if (e > s0 + 1e-6 && cum < s1 - 1e-6) {
      if (!out.length) out.push(cum >= s0 ? a : at(a, b, s0));
      out.push(e <= s1 ? b : at(a, b, s1));
    }
    cum = e;
  }
  if (out.length < 2) out.push(pts[pts.length - 1]);
  return out;
}

/**
 * Orients the line network that contains the line `start`.
 *  lines: [{ id, pts: [[x, y, z], …], a, b }] — a / b are the node keys of the first / last point (null — find by geometry);
 *  opt: { start (line id), root: key => boolean (source nodes), reverse (flow goes TO the roots), tol (mm, default 40),
 *         fallback: nodes => [keys] (roots when the component has none) }.
 * Returns { runs: [{ id, pts, from, to, known }], nodes: Map(key → { key, p, deg, root, leaf }), roots: [keys], leaves: [keys],
 * lineIds: [ids], noRoot }. A run is a line piece between two nodes (a line is cut at the branches that join it in the middle).
 */
export function flowSolve(lines, opt) {
  const tol = opt.tol || 40;
  const nodes = new Map();
  let jn = 0;
  const node = (key, p) => {
    let n = nodes.get(key);
    if (!n) nodes.set(key, (n = { key, p: [p[0], p[1], p[2] || 0], deg: 0 }));
    return n;
  };
  const ends = [];
  for (const L of lines) {
    ends.push({ L, i: 0, k: L.a, p: L.pts[0] }, { L, i: 1, k: L.b, p: L.pts[L.pts.length - 1] });
  }
  for (const en of ends) if (en.k != null) node(en.k, en.p);
  // loose ends: touching ends form a junction (or join the node that stands there)
  const freeEnds = ends.filter(en => en.k == null);
  for (const en of freeEnds) {
    let hit = null;
    for (const n of nodes.values())
      if (d2(n.p, en.p) <= tol) {
        hit = n;
        break;
      }
    if (!hit) hit = node('j' + jn++, en.p);
    en.k = hit.key;
    hit.deg++;
  }
  for (const en of ends) if (en.k != null && !freeEnds.includes(en)) node(en.k, en.p).deg++;
  // a single loose end lying on the middle of another line is a branch (tee): the host line is cut there
  const cuts = new Map();
  for (const en of freeEnds) {
    const n = nodes.get(en.k);
    if (n.deg !== 1 || n.tee) continue;
    let best = null;
    for (const H of lines) {
      if (H === en.L) continue;
      let cum = 0;
      for (let i = 0; i < H.pts.length - 1; i++) {
        const a = H.pts[i],
          b = H.pts[i + 1],
          sg = segNear(a, b, en.p),
          dd = d2(sg.q, en.p),
          L = d2(a, b);
        if (dd <= tol && (!best || dd < best.dd)) {
          const s = cum + L * sg.t;
          // the line end itself is an end-to-end joint, not a tee
          if (s > tol && s < flowPlen(H.pts) - tol) best = { H, s, q: sg.q, dd };
        }
        cum += L;
      }
    }
    if (best) {
      n.tee = true;
      n.p = best.q;
      if (!cuts.has(best.H)) cuts.set(best.H, []);
      cuts.get(best.H).push({ s: best.s, k: n.key });
    }
  }
  // edges: pieces of the lines between the nodes
  const edges = [];
  for (const L of lines) {
    const cs = (cuts.get(L) || []).slice().sort((x, y) => x.s - y.s);
    const total = flowPlen(L.pts);
    const marks = [{ s: 0, k: nodeKey(L, 0, ends) }, ...cs, { s: total, k: nodeKey(L, 1, ends) }];
    for (let i = 0; i + 1 < marks.length; i++)
      edges.push({
        id: L.id,
        a: marks[i].k,
        b: marks[i + 1].k,
        pts: marks.length === 2 ? L.pts : subLine(L.pts, marks[i].s, marks[i + 1].s)
      });
  }
  // the component of the start line
  const adj = new Map();
  for (const e of edges) {
    for (const k of [e.a, e.b]) if (!adj.has(k)) adj.set(k, []);
    adj.get(e.a).push(e);
    adj.get(e.b).push(e);
  }
  const comp = new Set(),
    seenN = new Set(),
    st = edges.filter(e => e.id === opt.start).flatMap(e => [e.a, e.b]);
  while (st.length) {
    const k = st.pop();
    if (seenN.has(k)) continue;
    seenN.add(k);
    for (const e of adj.get(k) || []) {
      comp.add(e);
      st.push(e.a === k ? e.b : e.a);
    }
  }
  // the degree of a node is counted by the pieces of the component
  const deg = new Map();
  for (const e of comp) {
    deg.set(e.a, (deg.get(e.a) || 0) + 1);
    deg.set(e.b, (deg.get(e.b) || 0) + 1);
  }
  let roots = [...seenN].filter(k => opt.root(k));
  let noRoot = false;
  if (!roots.length && opt.fallback)
    roots = opt.fallback(
      [...seenN].map(k => nodes.get(k)),
      [...comp]
    );
  if (!roots.length) noRoot = true;
  // breadth-first orientation away from the roots
  const depth = new Map(roots.map(k => [k, 0]));
  const q = roots.slice();
  const dir = new Map();
  for (let h = 0; h < q.length; h++) {
    const k = q[h];
    for (const e of adj.get(k) || []) {
      if (!comp.has(e) || dir.has(e)) continue;
      const o = e.a === k ? e.b : e.a;
      if (depth.has(o) && depth.get(o) < depth.get(k)) continue; // an edge back to the parent side
      dir.set(e, k);
      if (!depth.has(o)) {
        depth.set(o, depth.get(k) + 1);
        q.push(o);
      }
    }
  }
  const runs = [];
  for (const e of comp) {
    const from = dir.get(e);
    let a = e.a,
      b = e.b,
      pts = e.pts;
    const known = from != null;
    if (known && from === b) {
      [a, b] = [b, a];
      pts = pts.slice().reverse();
    }
    if (known && opt.reverse) {
      [a, b] = [b, a];
      pts = pts.slice().reverse();
    }
    runs.push({ id: e.id, pts, from: a, to: b, known });
  }
  const rootSet = new Set(roots);
  const out = new Map();
  for (const k of seenN) {
    const n = nodes.get(k);
    out.set(k, {
      key: k,
      p: n.p,
      deg: deg.get(k) || 0,
      root: rootSet.has(k),
      leaf: (deg.get(k) || 0) === 1 && !rootSet.has(k)
    });
  }
  return {
    runs,
    nodes: out,
    roots,
    leaves: [...out.values()].filter(n => n.leaf).map(n => n.key),
    lineIds: [...new Set(runs.map(r => r.id))],
    noRoot
  };
}
/** Node key of the end `i` (0 — first, 1 — last point) of the line L as resolved in `ends`. */
function nodeKey(L, i, ends) {
  return ends.find(en => en.L === L && en.i === i).k;
}
