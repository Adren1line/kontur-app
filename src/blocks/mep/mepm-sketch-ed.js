/**
 * blocks/mep/mepm-sketch-ed
 *
 * The tool «Эскиз» of the MEP mode: a route drawn by clicks in 3D as a thin line of the colour of the system, its picture over the scene, the editing of a drawn line (a
 * vertex dragged, added, deleted; a segment deleted; an end let go) and the card of the sketch with «Собрать» and its results. The data and the operations are in
 * mepm-sketch.js, the assembly — in mepm-sketch-build.js.
 *
 * What a click is snapped to, in this order: a port (of a fixture, of a riser, a free one of an assembly), the axis of a riser (a cut into it), a vertex and a segment of the sketch
 * (a branch), the directions of the axes from the last point (the walls and the port give theirs), the surface under the cursor (a wall, the floor, a ceiling —
 * the point stays at the depth it is shown at), else the working plane. X / Y / Z hold an axis, a number is the length of the piece.
 */
import { S, documentState } from '../../core/document.js';
import { P } from '../../core/geom.js';
import { changed, pushUndo } from '../../core/history.js';
import { query } from '../../core/query.js';
import { asmPart, asmSys } from '../assembly/index.js';
import { byId, lvCur, roomAt } from '../building/index.js';
import { log } from '../uikit/index.js';
import { V3, hit3, req3 } from '../view3d/index.js';
import { MEPM, mepmAsm, mepmSys } from './mepm-core.js';
import { turnsOf } from './mepm-sketch-build.js';
import { pairEdges, pairHome, pairPort, pairToHome } from './mepm-sketch-pair.js';
import {
  skAddLine,
  skAt,
  skAxis,
  skDelEdge,
  skDelNode,
  skDetach,
  skEdge,
  skHas,
  skMove,
  skNode,
  skOf,
  skP,
  skPorts,
  skSection,
  skSplit
} from './mepm-sketch.js';
import { MEPV, mepmDraw, mepmProjW, mepmRayW, mepmRect } from './mepm-view.js';

/** The state of the tool (not a part of the document): sel — the selected vertex { n } or segment { e }, drag — the vertex being dragged, focus — the reason that is shown, pair — the lines drawn are pairs of the cold and the hot water. */
export const MSK = { sel: null, drag: null, focus: null, ports: new Map(), ver: -1, hov: null, pair: false };
/** The unit vector of v. */
const skUnit = v => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
/** The vector a − b. */
const skSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** The point p moved by k along the vector d. */
const skGo = (a, d, s) => [a[0] + d[0] * s, a[1] + d[1] * s, a[2] + d[2] * s];
/** The length of a vector. */
const skLenOf = v => Math.hypot(v[0], v[1], v[2]);
/** The sketch of the system of the mode on the open level (or null). */
const skCur = make => skOf(MEPM.sysId, make);
/** The ports of the level for the snaps and the places of the ends (memo by the version of the document). */
function portsNow() {
  if (MSK.ver !== documentState.docVer || MSK.sys !== MEPM.sysId) {
    const sk = skCur();
    MSK.ports = skPorts(mepmSys(), sk && sk.built ? sk.built.asm : null);
    MSK.ver = documentState.docVer;
    MSK.sys = MEPM.sysId;
  }
  return MSK.ports;
}
/** The distance on the screen from the cursor to the point p of the level, px. */
function skPx(ev, p) {
  const q = mepmProjW(p),
    r = mepmRect();
  return q.ok ? Math.hypot(ev.clientX - r.left - q.x, ev.clientY - r.top - q.y) : 1e9;
}
/** The point of the line a + d·t nearest to the ray of the cursor: { t, p } or null (the line goes along the ray). */
function onLine(ev, a, d) {
  const R = mepmRayW(ev);
  const w = skSub(a, R.o),
    b = d[0] * R.d[0] + d[1] * R.d[1] + d[2] * R.d[2],
    dd = d[0] * w[0] + d[1] * w[1] + d[2] * w[2],
    e = R.d[0] * w[0] + R.d[1] * w[1] + R.d[2] * w[2],
    den = 1 - b * b;
  if (Math.abs(den) < 1e-6) return null;
  const t = (b * e - dd) / den;
  return { t, p: skGo(a, d, t) };
}
/** The nearest point of the segment a–b to the ray of the cursor with the distance on the screen: { p, d, t (0…1) }. */
function onSeg(ev, a, b) {
  const v = skSub(b, a),
    L = skLenOf(v);
  if (L < 1) return { p: a, d: skPx(ev, a), t: 0 };
  const q = onLine(ev, a, skUnit(v));
  const t = q ? Math.max(0, Math.min(L, q.t)) : 0;
  const p = skGo(a, skUnit(v), t);
  return { p, d: skPx(ev, p), t: t / L };
}
/** The directions the next piece may be held along from the point P0: the vertical, the azimuths of the walls near it, the direction of the port it starts at. */
function axesAt(P0, q0) {
  const out = [[0, 0, 1]];
  const add = v => {
    const u = skUnit(v);
    if (!out.some(o => Math.abs(o[0] * u[0] + o[1] * u[1] + o[2] * u[2]) > 0.9995)) out.push(u);
  };
  if (q0 && q0.dir) add(q0.dir);
  for (const w of query('wall')) {
    if (!w.a || !w.b) continue;
    const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1,
      u = [(w.b.x - w.a.x) / L, (w.b.y - w.a.y) / L];
    const x = (P0[0] - w.a.x) * u[0] + (P0[1] - w.a.y) * u[1],
      y = -(P0[0] - w.a.x) * u[1] + (P0[1] - w.a.y) * u[0];
    if (x < -1500 || x > L + 1500 || Math.abs(y) > 2500) continue;
    add([u[0], u[1], 0]);
    add([-u[1], u[0], 0]);
  }
  add([1, 0, 0]);
  add([0, 1, 0]);
  return out;
}
/**
 * What the cursor points at for the sketch: { p, kind: 'port' | 'axis' | 'node' | 'edge' | 'line' | 'surf' | 'plane', at? (the object), node?, edge?, n (the caption) } or null.
 * from — the last point of the line being drawn { p, dir }, lock — the held axis, not — a vertex that is not snapped to itself.
 */
function skSnap(ev, from, lock, not) {
  const s = skSnap0(ev, from, lock, not);
  if (!from || !s || s.kind === 'line') return s;
  // the last point itself is no next one; along a held axis only what stands on it is snapped to
  const v = skSub(s.p, from.p);
  const ax = lock ? { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[lock] : null;
  const off = ax ? Math.sqrt(Math.max(0, skLenOf(v) ** 2 - (v[0] * ax[0] + v[1] * ax[1] + v[2] * ax[2]) ** 2)) : 0;
  return skLenOf(v) < 8 || off > 15 ? skSnap0(ev, from, lock, not, true) : s;
}
/** The work of skSnap; free — no objects: the axes, the surfaces, the plane. */
function skSnap0(ev, from, lock, not, free) {
  const sk = skCur(),
    ports = portsNow();
  let best = null,
    bd = 16;
  if (!free)
    for (const x of ports.values()) {
      const d = skPx(ev, x.seat);
      if (d < bd) {
        bd = d;
        best = {
          p: x.seat.slice(),
          kind: 'port',
          at: { ent: x.ent, port: x.port },
          x,
          n: `${x.n}${x.pd ? ' Ø' + x.pd : ''}`
        };
      }
    }
  if (best) return best;
  // the axis of a riser: a cut into it at this height
  bd = 11;
  if (!free && mepmSys().route && mepmSys().route.taps)
    for (const e of query('asm')) {
      const a = skAxis(e);
      if (!a || e.sys !== MEPM.sysId) continue;
      const q = onSeg(ev, [a.x, a.y, Math.max(a.z0, -400)], [a.x, a.y, a.z1]);
      if (q.d < bd) {
        bd = q.d;
        // a line comes to the riser at its own height
        const z = from ? Math.max(a.z0, Math.min(a.z1, from.p[2])) : q.p[2];
        best = {
          p: [a.x, a.y, z],
          kind: 'axis',
          at: { ent: e.id, ax: 1 },
          n: `${e.name || 'Стояк'}: врезка на ${skMm(z)}`
        };
      }
    }
  if (best) return best;
  if (!free && sk && sk.off !== 1) {
    bd = 12;
    for (const n of sk.nodes) {
      if (n.id === not) continue;
      const p = skP(n, ports),
        d = skPx(ev, p);
      if (d < bd) {
        bd = d;
        best = { p: p.slice(), kind: 'node', node: n.id, ...(n.at ? { at: n.at } : {}), n: 'вершина эскиза' };
      }
    }
    if (best) return best;
    bd = 8;
    for (const e of sk.edges) {
      if (not != null && (e.a === not || e.b === not)) continue;
      const q = onSeg(ev, skP(skNode(sk, e.a), ports), skP(skNode(sk, e.b), ports));
      if (q.d < bd) {
        bd = q.d;
        best = { p: q.p, kind: 'edge', edge: e.id, n: 'ответвление' };
      }
    }
    if (best) return best;
  }
  best = free ? null : skForeign(ev);
  if (best) return best;
  if (from) {
    if (lock) {
      const d = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[lock],
        q = onLine(ev, from.p, d);
      if (q) return { p: q.p, kind: 'line', d, n: 'ось ' + lock.toUpperCase() };
    }
    bd = 9;
    for (const d of axesAt(from.p, from)) {
      const q = onLine(ev, from.p, d);
      if (!q || Math.abs(q.t) < 20 || Math.abs(q.t) > 30000) continue;
      const s = skPx(ev, q.p);
      if (s < bd) {
        bd = s;
        best = { p: q.p, kind: 'line', d, n: Math.abs(d[2]) > 0.9 ? 'по вертикали' : 'вдоль оси' };
      }
    }
    if (best) return best;
  }
  const h = hit3(ev, skInRoom(mepmRayW(ev).d));
  if (h) return { p: [h.point.x, h.point.y, h.point.z], kind: 'surf', n: '' };
  // nothing under the cursor: the working plane of the mode, else the floor
  const R = mepmRayW(ev),
    W = MEPM.wp;
  const n = W && W.n ? W.n : [0, 0, 1],
    o = W && W.o ? W.o : [0, 0, from ? from.p[2] : 0];
  const dn = R.d[0] * n[0] + R.d[1] * n[1] + R.d[2] * n[2];
  if (Math.abs(dn) < 1e-4) return null;
  const t = ((o[0] - R.o[0]) * n[0] + (o[1] - R.o[1]) * n[1] + (o[2] - R.o[2]) * n[2]) / dn;
  return t > 0 && t < 2e5 ? { p: skGo(R.o, R.d, t), kind: 'plane', n: '' } : null;
}
/**
 * A line of the other water under the cursor: { kind: 'edge', edge, tw: true … } — a pair of the cold water while the hot one is drawn (the branch joins its hot thread), or { kind: 'no', n (why) } — a line of
 * another medium: nothing is joined to it; null — none.
 */
function skForeign(ev) {
  const Y = mepmSys();
  if (!Y || !Y.route || Y.route.gravity) return null;
  const home = pairHome(Y);
  let best = null,
    bd = 8;
  for (const id of ['hvs', 'gvs', 'gvc'].filter(m => m !== Y.med).map(m => Y.serKey + (m === 'hvs' ? '' : '-' + m))) {
    const o = skOf(id),
      Z = asmSys(id);
    if (!skHas(o) || o.off === 1 || !Z) continue;
    for (const e of o.edges) {
      const q = onSeg(ev, skNode(o, e.a).p, skNode(o, e.b).p);
      if (q.d >= bd) continue;
      bd = q.d;
      best =
        e.pair && home && home.id === id
          ? { p: q.p, kind: 'edge', edge: e.id, tw: true, n: `ответвление от пары: нитка ${Y.medN}` }
          : { p: q.p, kind: 'no', n: `Это линия ${Z.medN}: ответвление ${Y.medN} к ней не присоединяется` };
    }
  }
  return best;
}
/**
 * The test of a hit of the ray d for hit3: a surface seen from a room of the open level (its floor, its ceiling, the inner face of its wall). The roof, the
 * outer faces and what stands over the level between the camera and the room are passed through: in the mode they are translucent.
 */
function skInRoom(d) {
  const top = Math.min(+S.ceil || 2700, lvCur().h || 3000) + 60;
  return h => {
    const p = h.point;
    if (p.z > top || p.z < -600) return false;
    // a ceiling seen from over it
    if (
      d[2] < 0 &&
      p.z > 1900 &&
      h.face &&
      Math.abs(h.face.normal.clone().transformDirection(h.object.matrixWorld).z) > 0.7
    )
      return false;
    return !!roomAt(P(p.x - d[0] * 40, p.y - d[1] * 40));
  };
}
/** A height or a length for a caption: «+120», «1240». */
const skMm = v => (Math.round(v) > 0 ? '+' : '') + Math.round(v);

/** What the tool asks of the editor of the mode (mepm-ed.js fills it: the refresh, the hint, the end of a command, the look at a point) — the editor imports this file. */
export const MSKV = { refresh() {}, hint() {}, side() {}, end() {}, look() {}, build() {} };
/** One undo step over the sketch of the system of the mode: fn(sk, ports). */
function skDo(fn) {
  if (MEPM.ro) return null;
  pushUndo();
  const sk = skCur(true);
  const r = fn(sk, portsNow());
  if (!sk.nodes.length && !sk.built)
    delete S.x.mepSk[String(S.x.lv && S.x.lv.cur != null ? S.x.lv.cur : 0)][MEPM.sysId];
  changed();
  MSKV.refresh();
  return r;
}
/** Ends the line being drawn: it goes into the sketch by one undo step; the tool waits for the next one. */
function skFinish(T) {
  const pts = T.pts;
  T.pts = [];
  T.lock = null;
  T.cur = null;
  if (pts.length > 1) {
    if (MSK.pair && pairHome(mepmSys())) skPairLine(pts);
    else
      skDo(sk => {
        // an end on a pair: a vertex on the cold line, the end remembers it
        const home = pairHome(mepmSys());
        const line = pts.map(q => (q.tw ? { p: q.p, at: { tw: skSplit(skOf(home.id), q.edge, q.p) } } : q));
        skAddLine(sk, line);
      });
    const sk = skCur();
    MSKV.hint(SKH.done(sk));
  }
  mepmDraw();
}
/** Puts the line pts in the sketch of the cold water as a pair (mepm-sketch-pair.js), by one undo step. */
function skPairLine(pts) {
  const Y = mepmSys(),
    home = pairHome(Y),
    line = pairToHome(pts, Y);
  if (!line) return MSKV.hint('Пара: у прибора нет второго вывода — снимите «Пара» и ведите линию отдельно.');
  skDo(() => {
    const k = skOf(home.id, true);
    for (const id of skAddLine(k, line)) skEdge(k, id).pair = 1;
    if (k.off === 2) delete k.off;
  });
}
/** May the end s of a line be joined as it is drawn now: '' or why not (a pair goes on from a pair, a single line — from a line of its medium). */
function skJoinWhy(s) {
  if (s.kind === 'no') return s.n + '.';
  if (!MSK.pair || !pairHome(mepmSys()) || (s.kind !== 'edge' && s.kind !== 'node')) return '';
  const home = pairHome(mepmSys()),
    k = skOf(home.id),
    mine = home.id === MEPM.sysId;
  const es = s.kind === 'edge' ? [k && skEdge(k, s.edge)] : k && mine ? skAt(k, s.node) : [];
  return es.some(e => e && e.pair && (mine || s.tw))
    ? ''
    : 'Пара присоединяется только к паре: снимите «Пара» или ведите линию от пары.';
}
const SKH = {
  first:
    'Эскиз: первая точка — выпуск прибора, стояк, линия эскиза или точка на стене / полу. Дальше щелчки по ходу трубы; число — длина, X / Y / Z — вести по оси, Backspace — шаг назад, Enter или двойной щелчок — закончить, Esc — отменить линию.',
  next: 'Эскиз: следующая точка. Привязка к выпуску, стояку или линии эскиза закончит линию. Число — длина, X / Y / Z — ось, Backspace — шаг назад, Enter — закончить, Esc — отменить линию.',
  done: sk => `Эскиз: отрезков ${sk ? sk.edges.length : 0}. Нарисуйте следующую линию или нажмите «Собрать».`
};
/** The hint the tool starts with. */
export const MSK_HINT = SKH.first;
/** The tool «Эскиз» for the table of the commands of the editor (mepm-ed.js, MEP_VIEW.tools). */
export const MEP_SKETCH = {
  click(ev, T) {
    // the second click of a double one ends the line (v3Dbl): it adds no point
    const s = skSnap(ev, T.pts[T.pts.length - 1] || null, T.lock);
    if (!s) return;
    const last = T.pts[T.pts.length - 1];
    if (last && skLenOf(skSub(s.p, last.p)) < 8) return;
    const why = skJoinWhy(s);
    if (why) {
      log(why, true);
      return MSKV.hint(why);
    }
    T.pts.push({
      p: s.p,
      at: s.at,
      node: s.node,
      edge: s.edge,
      ...(s.tw ? { tw: true } : {}),
      dir: s.x ? s.x.dir : null
    });
    if (T.pts.length === 1) MSKV.side();
    T.lock = null;
    if (T.pts.length > 1 && ['port', 'axis', 'node', 'edge'].includes(s.kind)) return skFinish(T);
    MSKV.hint(SKH.next);
    mepmDraw();
  },
  move(ev, T) {
    T.cur = skSnap(ev, T.pts[T.pts.length - 1] || null, T.lock);
    MEPV.tip = '';
    mepmDraw();
  },
  dbl(T) {
    skFinish(T);
  },
  key(ev, T) {
    const k = ev.key;
    if (k === 'Enter') skFinish(T);
    else if (k === 'Backspace') {
      T.pts.pop();
      T.lock = null;
      mepmDraw();
    } else if (/^[xXчЧyYнНzZяЯ]$/.test(k) && T.pts.length) {
      const m = { x: 'x', ч: 'x', y: 'y', н: 'y', z: 'z', я: 'z' }[k.toLowerCase()];
      T.lock = T.lock === m ? null : m;
      MSKV.hint(`${SKH.next} Ось: ${T.lock ? T.lock.toUpperCase() : 'по курсору'}.`);
    } else return false;
    return true;
  },
  wants: T => T.pts.length > 0,
  typed(nums, dir, T) {
    const last = T.pts[T.pts.length - 1];
    if (!last) return;
    const held = T.lock ? { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[T.lock] : null;
    const c = T.cur && skLenOf(skSub(T.cur.p, last.p)) > 1 ? skUnit(skSub(T.cur.p, last.p)) : held || dir;
    const p = nums.length >= 3 ? [0, 1, 2].map(i => last.p[i] + nums[i]) : skGo(last.p, c, nums[0]);
    if (skLenOf(skSub(p, last.p)) < 1) return;
    T.pts.push({ p });
    T.lock = null;
    mepmDraw();
  },
  esc(T) {
    if (!T.pts.length) return false;
    T.pts = [];
    T.lock = null;
    MSKV.hint(SKH.first);
    mepmDraw();
    return true;
  }
};

/* ---- the editing of a drawn line ---- */
/** Which segments of the sketch sk are not shown: all of them when it is hidden, those assembled after «Собрать» (off = 2: the pipes stand in their place): (id) => boolean. */
function skHidden(sk) {
  if (!sk.off) return () => false;
  if (sk.off === 1) return () => true;
  const done = new Set((sk.built && sk.built.done) || []);
  const bad = new Set(sk.built ? sk.built.probs.flatMap(p => p.edges) : []);
  return id => done.has(id) && !bad.has(id);
}
/** A reason in a few words for the 3D window (the whole one is in the card). */
function skShort(p) {
  const mm = p.mm != null ? Math.round(Math.abs(p.mm)) : 0;
  switch (p.code) {
    case 'height':
      return `не хватает ${mm} мм высоты`;
    case 'clash':
      return 'мешает: ' + (p.what || 'другая труба');
    case 'short':
    case 'room':
      return 'не хватает места для трубы';
    case 'excess':
      return `лишняя высота ${mm} мм`;
    case 'tap':
      return 'на стояке нет места для врезки';
    case 'dn':
      return 'диаметр не подходит';
    case 'open':
      return 'конец не присоединён';
    case 'loop':
      return 'линия замкнута в кольцо';
    case 'two':
      return 'два выпуска у одной линии';
    case 'nosink':
      return 'линия не доведена до стояка';
    case 'pair':
      return 'у прибора нет второго вывода';
    case 'lone':
      return 'нет ни одного прибора';
    default:
      return 'повороты не собираются отводами';
  }
}
/** The vertex or the segment of the sketch under the cursor: { n } | { e, p } | null; noEdge — only the vertices. */
function skPick(ev, noEdge) {
  const sk = skCur();
  if (!skHas(sk) || sk.off === 1 || MEPM.ro) return null;
  const ports = portsNow(),
    hidden = skHidden(sk);
  let best = null,
    bd = 9;
  for (const n of sk.nodes) {
    if (skAt(sk, n.id).every(e => hidden(e.id))) continue;
    const d = skPx(ev, skP(n, ports));
    if (d < bd) {
      bd = d;
      best = { n: n.id };
    }
  }
  if (best || noEdge) return best;
  bd = 6;
  for (const e of sk.edges) {
    if (hidden(e.id)) continue;
    const q = onSeg(ev, skP(skNode(sk, e.a), ports), skP(skNode(sk, e.b), ports));
    if (q.d < bd) {
      bd = q.d;
      best = { e: e.id, p: q.p };
    }
  }
  return best;
}
/** Selects a vertex or a segment of the sketch (null — nothing). */
export function skSelect(x) {
  MSK.sel = x;
  mepmDraw();
  MSKV.side();
}
/** A command of the card of the sketch: 'skbuild' | 'skdel' | 'skvert' | 'skfree' | 'skhide' | 'skclear' | 'sklook' (arg — 'p<i>' a reason, 'n<i>' a remark) | 'skauto' (arg — the id of a part) | 'skkeep' (arg — the id of the node of an outlet: its own diameter or the larger one). */
export function skCmd(name, arg) {
  const sk = skCur(),
    s = MSK.sel;
  switch (name) {
    case 'skbuild':
      return MSKV.build();
    case 'skdel':
      if (!sk || !s) return null;
      MSK.sel = null;
      return skDo(k => (s.n != null ? skDelNode(k, s.n) : skDelEdge(k, s.e)));
    case 'skvert': {
      const e = sk && s && s.e ? skEdge(sk, s.e) : null;
      if (!e) return null;
      const P = portsNow(),
        a = skP(skNode(sk, e.a), P),
        b = skP(skNode(sk, e.b), P);
      const p = s.p || [0, 1, 2].map(i => (a[i] + b[i]) / 2);
      const id = skDo(k => skSplit(k, e.id, p));
      return skSelect({ n: id });
    }
    case 'skfree':
      return sk && s && s.n != null ? skDo((k, P) => skDetach(k, s.n, P)) : null;
    case 'skhide':
      return skDo(k => {
        if (k.off) delete k.off;
        else k.off = 1;
      });
    case 'skkeep': {
      // the own diameter of an outlet that gets a larger pipe (a bath): kept at the end of the line, or given up; the branch is laid again
      if (!sk || !skNode(sk, +arg)) return null;
      const depth = documentState.undoS.length;
      skDo(k => {
        const n = skNode(k, +arg);
        if (n.keep) delete n.keep;
        else n.keep = 1;
      });
      return MSKV.build(depth);
    }
    case 'skpair': {
      // of the line being drawn, or of the selected segment
      const e = sk && s && s.e ? skEdge(sk, s.e) : null;
      if (!e) {
        MSK.pair = !MSK.pair;
        MSKV.side();
        return mepmDraw();
      }
      return skDo(k => {
        const on = !e.pair;
        for (const id of skSection(k, e.id)) {
          if (on) skEdge(k, id).pair = 1;
          else delete skEdge(k, id).pair;
        }
      });
    }
    case 'skdn':
      // the diameter of the piece of the line between two branches; 0 — by the flow
      if (!sk || !s || !s.e) return null;
      return skDo(k => {
        for (const id of skSection(k, s.e)) {
          if (+arg) skEdge(k, id).d = +arg;
          else delete skEdge(k, id).d;
        }
      });
    case 'skturns':
      return skDo(k => {
        const home = pairHome(mepmSys()),
          o = (home && skOf(home.id)) || k;
        for (const q of [k, o]) {
          if (arg === 'auto') q.turns = 'auto';
          else delete q.turns;
        }
      });
    case 'skclear':
      MSK.sel = null;
      MSK.focus = null;
      return skDo(k => {
        k.nodes = [];
        k.edges = [];
        delete k.built;
      });
    case 'sklook': {
      const B = sk && sk.built;
      const it = B ? (arg[0] === 'p' ? B.probs : B.notes)[+arg.slice(1)] : null;
      if (!it) return null;
      MSK.focus = arg;
      const e = it.edges.length ? skEdge(sk, it.edges[0]) : null;
      const P = portsNow();
      const p = it.p || (e ? skP(skNode(sk, e.a), P) : null);
      if (p) MSKV.look(p);
      MSKV.side();
      return mepmDraw();
    }
    case 'skauto': {
      const a = mepmAsm();
      const pt = a ? asmPart(a, arg) : null;
      if (!pt) return null;
      pushUndo();
      delete pt.man;
      changed();
      return MSKV.refresh();
    }
    default:
      return null;
  }
}
/** Drags a vertex of the sketch with the pointer over the canvas el of the 3D window: the camera does not turn, the vertex is snapped as a new point; one undo step at the end. */
export function skDragOn(el) {
  const live = () =>
    MEPM.on && !MEPM.ro && !(MEPM.ed.tool && MEPM.ed.tool.k !== 'sketch') && !(MEPM.ed.tool && MEPM.ed.tool.pts.length);
  el.addEventListener(
    'pointerdown',
    ev => {
      if (ev.button !== 0 || !live()) return;
      const x = skPick(ev, true);
      if (!x) return;
      // with the tool on a click at a vertex starts a branch from it: a vertex is dragged when it is selected or no command is on
      if (MEPM.ed.tool && !(MSK.sel && MSK.sel.n === x.n)) return;
      MSK.drag = { n: x.n, x0: ev.clientX, y0: ev.clientY, on: false, to: null };
      ev.stopImmediatePropagation();
      ev.preventDefault();
      try {
        el.setPointerCapture(ev.pointerId);
      } catch (err) {
        // a synthetic event has no pointer to capture
      }
    },
    true
  );
  el.addEventListener(
    'pointermove',
    ev => {
      const D = MSK.drag;
      if (!D) return;
      ev.stopImmediatePropagation();
      if (!D.on && Math.hypot(ev.clientX - D.x0, ev.clientY - D.y0) < 4) return;
      D.on = true;
      const sk = skCur(),
        P = portsNow();
      const near = sk ? skAt(sk, D.n).map(e => skNode(sk, e.a === D.n ? e.b : e.a))[0] : null;
      D.to = skSnap(ev, near ? { p: skP(near, P) } : null, null, D.n);
      mepmDraw();
      req3();
    },
    true
  );
  el.addEventListener(
    'pointerup',
    ev => {
      const D = MSK.drag;
      if (!D) return;
      MSK.drag = null;
      ev.stopImmediatePropagation();
      if (!D.on || !D.to) return skSelect({ n: D.n });
      const t = D.to;
      skDo(sk =>
        skMove(
          sk,
          D.n,
          t.p,
          t.kind === 'port' || t.kind === 'axis' ? t.at : null,
          t.kind === 'node' ? t.node : t.kind === 'edge' ? skSplit(sk, t.edge, t.p) : null
        )
      );
      skSelect(skNode(skCur(true), D.n) ? { n: D.n } : null);
    },
    true
  );
}

/* ---- the picture ---- */
/** Draws the sketch over the 3D window: g — the context of the overlay, U — { seg(a, b, width, style, dash) and label(p, text, background) by points of the level }. */
function skDraw(g, U) {
  const Y = mepmSys(),
    sk = skCur(),
    T = MEPM.ed.tool && MEPM.ed.tool.k === 'sketch' ? MEPM.ed.tool : null;
  const col = (Y && Y.col && Y.col.port) || '#a08060';
  const ports = skHas(sk) || T ? portsNow() : null;
  const dot = (p, r, fill, stroke) => {
    const q = mepmProjW(p);
    if (!q.ok) return;
    g.save();
    g.beginPath();
    g.arc(q.x, q.y, r, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
    g.lineWidth = 1.6;
    g.strokeStyle = stroke;
    g.stroke();
    g.restore();
  };
  if (skHas(sk) && sk.off !== 1) {
    const B = sk.built;
    const D = MSK.drag && MSK.drag.on && MSK.drag.to ? MSK.drag : null;
    const at = id => (D && D.n === id ? D.to.p : skP(skNode(sk, id), ports));
    const done = new Set((B && B.done) || []);
    const bad = new Set(B ? B.probs.flatMap(p => p.edges) : []);
    const main = new Set(B ? B.probs.filter(p => p.code !== 'parent').flatMap(p => p.edges) : []);
    const hidden = skHidden(sk);
    // assembled lines are pale, those that could not be — red, the sketch that is not assembled — of the colour of the system
    for (const e of sk.edges) {
      if (hidden(e.id)) continue;
      const a = at(e.a),
        b = at(e.b);
      const sel = MSK.sel && MSK.sel.e === e.id;
      const red = bad.has(e.id);
      if (sel) U.seg(a, b, 8, 'rgba(37,99,235,.35)');
      U.seg(a, b, 4, 'rgba(255,255,255,.75)');
      U.seg(
        a,
        b,
        red ? (main.has(e.id) ? 3.4 : 2.2) : 2,
        red ? '#e23c3c' : done.has(e.id) ? col + '88' : col,
        red && !main.has(e.id) ? [6, 5] : null
      );
    }
    for (const n of sk.nodes) {
      if (skAt(sk, n.id).every(e => hidden(e.id))) continue;
      const sel = MSK.sel && MSK.sel.n === n.id;
      dot(at(n.id), sel ? 6 : 3.6, n.at ? col : '#fff', sel ? '#1d4ed8' : col);
    }
    if (B) {
      B.notes.forEach((n, i) => {
        if (!n.p || n.code !== 'far') return;
        if (n.to && !sk.off) U.seg(n.p, n.to, 1.6, '#c98a00', [4, 3]);
        dot(n.p, 4.5, '#ffd34d', '#8a6200');
        U.label(n.p, `сдвиг ${n.mm} мм`, MSK.focus === 'n' + i ? '#8a6200' : 'rgba(138,98,0,.86)');
      });
      B.probs.forEach((p, i) => {
        if (!p.p || p.code === 'parent') return;
        dot(p.p, 5.5, '#e23c3c', '#fff');
        U.label(p.p, skShort(p), MSK.focus === 'p' + i ? '#8f1515' : '#b42323');
      });
    }
  }
  // a pair is seen in both systems: a thin line of the other medium beside the drawn one
  const home = Y && pairHome(Y),
    kp = home ? skOf(home.id) : null;
  if (kp && kp.off !== 1) {
    const mine = home.id === MEPM.sysId,
      Z = asmSys(mine ? Y.route.mate : home.id),
      hid = skHidden(kp);
    for (const e of pairEdges(kp)) {
      if (hid(e.id)) continue;
      const a = skP(skNode(kp, e.a), mine ? ports : null),
        b = skP(skNode(kp, e.b), mine ? ports : null);
      if (!mine) U.seg(a, b, 2, col);
      U.seg(a, b, 2, Z.col.port, [10, 10]);
    }
  }
  if (!T) return;
  const ps = T.pts;
  for (let i = 0; i + 1 < ps.length; i++) {
    U.seg(ps[i].p, ps[i + 1].p, 4, 'rgba(255,255,255,.75)');
    U.seg(ps[i].p, ps[i + 1].p, 2.2, col);
  }
  for (const q of ps) dot(q.p, 4, q.at ? col : '#fff', col);
  const c = T.cur,
    last = ps[ps.length - 1];
  if (!c) return;
  if (last) {
    // the guide of the axis the piece is held along
    if (c.kind === 'line') U.seg(skGo(last.p, c.d, -3000), skGo(last.p, c.d, 3000), 1, 'rgba(37,99,235,.55)', [3, 5]);
    U.seg(last.p, c.p, 2, col, [7, 4]);
  }
  if (c.kind === 'no') {
    dot(c.p, 6, '#fff', '#e23c3c');
    return U.label(c.p, c.n, '#b42323');
  }
  const snapped = ['port', 'axis', 'node', 'edge'].includes(c.kind);
  dot(c.p, snapped ? 7 : 4, snapped ? 'rgba(37,99,235,.25)' : '#fff', snapped ? '#1d4ed8' : col);
  const t = [c.n, last ? `${Math.round(skLenOf(skSub(c.p, last.p)))} мм` : '', `отм. ${skMm(c.p[2])}`]
    .filter(Boolean)
    .join(' · ');
  U.label(c.p, t);
}
MEPV.layers.push(skDraw);

/** Has the element of the port `at` an outlet of the other medium of the pair. */
const skHasMate = (Y, at) => !!pairPort(at, portsNow(), skPorts(asmSys(Y.route.mate)));
/** The data of the card of the sketch for the panel (mepm-ui.js): null — nothing is drawn and the tool is off. */
export function skInfo() {
  const sk = skCur(),
    T = MEPM.ed.tool && MEPM.ed.tool.k === 'sketch' ? MEPM.ed.tool : null;
  if (!skHas(sk) && !T) return null;
  const Y = mepmSys();
  const s = MSK.sel && sk ? (MSK.sel.n != null ? skNode(sk, MSK.sel.n) : skEdge(sk, MSK.sel.e)) : null;
  if (!s) MSK.sel = null;
  const at = s && s.at ? byId(s.at.ent) : null;
  return {
    edges: sk ? sk.edges.length : 0,
    ends: sk ? sk.nodes.filter(n => n.at).length : 0,
    off: !!(sk && sk.off),
    can: !!(Y && Y.route),
    pair: Y && Y.route && Y.route.mate ? !!(s && MSK.sel.e ? s.pair : MSK.pair) : null,
    pairAt: !!(T && T.pts.length && T.pts[0].at && T.pts[0].at.port && skHasMate(Y, T.pts[0].at)),
    draw: !!T,
    turns: Y && Y.route && Y.route.turns ? turnsOf(MEPM.sysId) : null,
    dns: Y && Y.route && !Y.route.gravity && s && MSK.sel.e ? Y.route.dns() : null,
    dn: s && MSK.sel.e ? s.d || 0 : 0,
    built: sk ? sk.built || null : null,
    sel: s
      ? { node: MSK.sel.n != null, at: s.at ? (at && at.name) || (s.at.ax ? 'ось стояка' : 'порт прибора') : '' }
      : null,
    focus: MSK.focus
  };
}
/** Forgets what was selected and shown (the mode is entered or left, another system). */
export function skReset() {
  Object.assign(MSK, { sel: null, drag: null, focus: null, ver: -1 });
}
/** A click without a command: a vertex or a segment of the sketch under it is selected (parts of the assembly have the priority over segments: part). Returns true when it took the click. */
export function skTap(ev, part) {
  const x = skPick(ev, !!part);
  if (x) {
    skSelect(x);
    return true;
  }
  if (MSK.sel) skSelect(null);
  return false;
}
/** The 3D window of the scene the dragging listens to. */
export const skCanvas = () => V3.r && V3.r.domElement;
