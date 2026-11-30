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
 * touch: [id приборов на концах], runs: [{ id, pts: [[x, y, z], …] (мм, по ходу потока), known }], hubs: [{ p, name }] (коллекторы по пути), sources: [{ p, name, ent }], sinks: [{ p, name, ent, note }],
 * len (мм), notes: [строки], noSource, noSourceText (что сказать, когда источника нет),
 * load (необязательно): { q (л/с) | w (Вт), a (А), brk } — расчётная нагрузка линии из расчётов программы,
 * act (необязательно): 0…1 — как сильно загружена линия (скорость и яркость анимации); null — расчёта нет }.
 *
 * Данные участка для карточки в AR (`flowInfoOf`): блоки регистрируют `flowInfoProvider(тип, e => FlowInfo | null)`,
 * FlowInfo = { rows: [[название, значение, 'bad'?]], tag: короткая подпись для 3D }. В карточку попадают только числа,
 * которые программа считает сама; чего нет — строки нет.
 */
import { documentState, uiHooks } from '../../core/document.js';

/** Registry of the flow tracers by element type: `flowProvider('pipe', e => FlowPath | null)`. */
const FLOW_PROV = new Map();
/** Registers the tracer of the element type `type`: a function (element) → FlowPath or null (the element has no flow). */
export function flowProvider(type, fn) {
  FLOW_PROV.set(type, fn);
}
/** True when the element type has a flow tracer (a pipe, a cable route). */
const hasFlow = e => !!e && FLOW_PROV.has(e.type);

const memo = { ver: -1, key: '', map: new Map() };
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
