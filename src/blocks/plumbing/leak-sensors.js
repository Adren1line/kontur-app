/**
 * blocks/plumbing/leak-sensors
 *
 * Leak sensors of the Neptun system as separate plan objects (fixture kind `leaksens`, category 4): put on the floor where water appears first,
 * wired (SW005, the model of the library) or radio (Smart 868, a plain body of the datasheet size). Each sensor has
 *  • a control zone — a circle of the radius cfg.r clipped by the walls of its room (rays to the contour of the room), shown on the plan when
 *    the sensor is selected or the display «Зоны протечек» is on. The radius is an assumption of the program (LEAK.R_DEF), NOT of the datasheet: the sensor
 *    works when water reaches its plates, the documents name no «coverage area» (see «10 Производители/Neptun/Neptun — датчики протечки.md»);
 *  • a module of control — the collector node with the leak module (cfg.ctrl.k === 'leak'): the nearest one (cfg.node 'auto') or the chosen one;
 *  • for a wired sensor — the route of its cable in a corrugated hose Ø16 in the screed (own small router: the electrical block cannot be imported by plumbing),
 *    along the walls of the room, then up the wall to the module; cfg.via (middle points) holds a hand-made route.
 * Checks (rule «leak-sensors», order 73), the specification rows of the sensor and the display switch live here too.
 */
import { documentState, visible } from '../../core/document.js';
import { TAU, ctx } from '../../core/env.js';
import { dist, fmt, inPoly, plural } from '../../core/geom.js';
import { query } from '../../core/query.js';
import { floorAt, roomPolyAt } from '../building/index.js';
import { libModel, libModelPut, libModelReady, libModelsOf } from '../catalog/index.js';
import { checkRule } from '../checks/index.js';
import { defineTools, mkFix } from '../commands/index.js';
import { LP, devF, devS } from '../routing/index.js';
import { pathPoly } from '../view2d/index.js';
import { FIXK } from './fixtures.js';
import { mfLay } from './manifold.js';
import { gofra } from './plumb-parts.js';

/** Numbers of the leak sensors. R_DEF is an assumption of the program; all the others come from the datasheets (see the knowledge base). */
const LEAK = {
  /** Default radius of the control zone, mm: ASSUMPTION of the program, not of the datasheet. */
  R_DEF: 1000,
  R_MIN: 200,
  R_MAX: 5000,
  /** Neptun Base: the standard cable of the sensor, mm. */
  CABLE_STD: 2000,
  /** Neptun Base: the farthest sensor from the module, mm. */
  RUN_MAX: 100000,
  /** Neptun Base: sensors per module. */
  PER_MODULE: 20,
  /** Corrugated hose for the sensor cable: outer diameter, mm (the owner's task). */
  HOSE_D: 16,
  /** The body of the wired sensor SW005 (mm) and of the radio sensor Smart 868 (diameter, height). */
  W: 45,
  D: 52,
  H: 14,
  RADIO_D: 69,
  RADIO_H: 23,
  /** A flush-mounted sensor stands out of the floor by this much, mm (Neptun Base datasheet: 3–4 mm). */
  FLUSH_UP: 4
};
/** Display of the zones on the plan (a view state, not saved): the button «Зоны протечек». */
export const leakZones = { on: false };
/** Switches the display of the zones; returns the state. */
export function leakZonesSet(on) {
  leakZones.on = !!on;
  return leakZones.on;
}
/** Fixture kinds that have water (the places of the documents: under a sink, a closet, a washer, a boiler, a collector, a hygienic shower). */
const LEAK_WET = {
  sink: 'раковины',
  ksink: 'мойки',
  wcfloor: 'унитаза',
  wcinst: 'инсталляции',
  washer: 'стиральной / посудомоечной машины',
  boiler: 'бойлера',
  hyg: 'гигиенического душа',
  manifold: 'коллекторного узла'
};
/** A wired sensor? (the default of cfg.mode) */
const leakWired = e => (e.cfg && e.cfg.mode) !== 'radio';
/** The sensors of the project. */
const leakSensors = () => query('fix').filter(e => e.kind === 'leaksens');
/** The collector nodes with the leak module. */
const leakNodes = () =>
  query('fix').filter(e => e.kind === 'manifold' && e.cfg && e.cfg.ctrl && e.cfg.ctrl.k === 'leak');
/** The controller item of the layout of a node (leak module) or null. */
function leakCtrlItem(node) {
  try {
    const g = mfLay(node);
    return (g.items || []).find(q => q.kind === 'ctrl' && q.ck === 'leak') || null;
  } catch (err) {
    return null;
  }
}
/**
 * The module of control of a sensor: { node, p (the point of the module on the wall, plan), z (the bottom of the module, mm), top (its centre) } or null.
 * cfg.node 'auto' (or a missing / removed node) takes the nearest node with the leak module.
 */
function leakModule(e) {
  const nodes = leakNodes();
  let node = null;
  const w = e.cfg && e.cfg.node;
  if (w && w !== 'auto') node = nodes.find(n => String(n.id) === String(w)) || null;
  if (!node) node = nodes.slice().sort((a, b) => dist(a.p, e.p) - dist(b.p, e.p))[0] || null;
  if (!node) return null;
  const it = leakCtrlItem(node);
  if (!it) return null;
  const z0 = (node.z || 0) + it.C[2] - it.H / 2;
  return { node, p: LP(node, it.C[0], it.wy), z: z0, top: z0 + it.H / 2, dirOut: devF(node) };
}
const leakRoomCache = { v: -1, m: new Map() };
/** The room of a point: its contour (pts {x, y}) or null; cached by the version of the document. */
function leakRoom(p) {
  if (leakRoomCache.v !== documentState.docVer) {
    leakRoomCache.v = documentState.docVer;
    leakRoomCache.m.clear();
  }
  const k = Math.round(p.x / 50) + ',' + Math.round(p.y / 50);
  if (!leakRoomCache.m.has(k)) {
    let r = null;
    try {
      r = roomPolyAt(p);
    } catch (err) {
      r = null;
    }
    leakRoomCache.m.set(k, r && r.length > 2 ? r : null);
  }
  return leakRoomCache.m.get(k);
}
/** Where the ray from p along (cx, cy) meets the contour first (mm), or Infinity. */
function leakRayHit(p, cx, cy, poly) {
  let t = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length];
    const ex = b.x - a.x,
      ey = b.y - a.y;
    const den = cx * ey - cy * ex;
    if (Math.abs(den) < 1e-9) continue;
    const ax = a.x - p.x,
      ay = a.y - p.y;
    const s = (ax * cy - ay * cx) / den; // along the edge
    const u = (ax * ey - ay * ex) / den; // along the ray
    if (s >= -1e-9 && s <= 1 + 1e-9 && u > 1e-6 && u < t) t = u;
  }
  return t;
}
/**
 * The control zone of a sensor: the polygon [{x, y}] — a circle of the radius cfg.r clipped by the walls of the room of the sensor (water does not flow
 * through a wall; the rays go to the contour of the room: a place the sensor «sees»). Without a closed room around the sensor the zone is the whole circle.
 * Thresholds of doorways are not in the data of the program: the contour of the room is the border (a doorway ends the zone as a wall does).
 */
export function leakZone(e, room) {
  const r = Math.max(LEAK.R_MIN, +e.cfg.r || LEAK.R_DEF);
  const poly = room === undefined ? leakRoom(e.p) : room;
  const N = 72,
    out = [];
  const inside = poly && inPoly(e.p, poly);
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU,
      cx = Math.cos(a),
      cy = Math.sin(a);
    const t = inside ? Math.min(r, leakRayHit(e.p, cx, cy, poly)) : r;
    out.push({ x: e.p.x + cx * t, y: e.p.y + cy * t });
  }
  return out;
}
/** Area of a polygon, m². */
function leakZoneArea(pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i],
      b = pts[(i + 1) % pts.length];
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s / 2) / 1e6;
}
/** Does the zone of the sensor cover the point p (inside the clipped circle)? */
function leakCovers(e, p) {
  if (dist(e.p, p) > (+e.cfg.r || LEAK.R_DEF)) return false;
  const z = leakZone(e);
  return inPoly(p, z);
}
/* ---------- the route of the cable ---------- */
const LEAK_STEP = 100;
/** Distance from p to the contour, mm. */
function leakToContour(p, poly) {
  let m = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length];
    const vx = b.x - a.x,
      vy = b.y - a.y,
      L = vx * vx + vy * vy || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / L));
    m = Math.min(m, Math.hypot(p.x - a.x - vx * t, p.y - a.y - vy * t));
  }
  return m;
}
/** Removes the middle points of straight runs. */
function leakStraighten(pts) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = out[out.length - 1],
      b = pts[i],
      c = pts[i + 1];
    const col = Math.abs((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)) < 1;
    if (!col && dist(a, b) > 1) out.push(b);
  }
  out.push(pts[pts.length - 1]);
  return out;
}
/**
 * The orthogonal way over the floor of the room from a to b (A* on a grid of 100 mm, a turn costs more, cells near the walls are cheaper — the hose
 * goes along the walls); the points between a and b, or null when the room does not hold the way.
 */
function leakGridRoute(a, b, poly) {
  const WALL = 60;
  const ok = (x, y) => inPoly({ x, y }, poly) && leakToContour({ x, y }, poly) >= WALL;
  const key = (i, j) => i + ',' + j;
  const cell = p => [Math.round((p.x - a.x) / LEAK_STEP), Math.round((p.y - a.y) / LEAK_STEP)];
  const wx = i => a.x + i * LEAK_STEP,
    wy = j => a.y + j * LEAK_STEP;
  // the goal: the passable cell nearest to b
  const [bi0, bj0] = cell(b);
  let goal = null,
    gd = Infinity;
  for (let r = 0; r <= 12 && !goal; r++)
    for (let i = bi0 - r; i <= bi0 + r; i++)
      for (let j = bj0 - r; j <= bj0 + r; j++) {
        if (Math.max(Math.abs(i - bi0), Math.abs(j - bj0)) !== r) continue;
        if (!ok(wx(i), wy(j))) continue;
        const d = Math.hypot(wx(i) - b.x, wy(j) - b.y);
        if (d < gd) {
          gd = d;
          goal = [i, j];
        }
      }
  if (!goal) return null;
  const open = new Map(),
    seen = new Map();
  const h = (i, j) => (Math.abs(i - goal[0]) + Math.abs(j - goal[1])) * 0.8;
  const s0 = { i: 0, j: 0, g: 0, f: h(0, 0), dir: -1, par: null };
  open.set(key(0, 0), s0);
  seen.set(key(0, 0) + ',-1', 0);
  const D = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1]
  ];
  let end = null,
    guard = 0;
  while (open.size && guard++ < 40000) {
    let best = null;
    for (const n of open.values()) if (!best || n.f < best.f) best = n;
    open.delete(key(best.i, best.j) + ',' + best.dir);
    open.delete(key(best.i, best.j));
    if (best.i === goal[0] && best.j === goal[1]) {
      end = best;
      break;
    }
    for (let d = 0; d < 4; d++) {
      const ni = best.i + D[d][0],
        nj = best.j + D[d][1];
      if (!ok(wx(ni), wy(nj))) continue;
      const near = leakToContour({ x: wx(ni), y: wy(nj) }, poly) < 350;
      const g = best.g + (near ? 0.85 : 1.25) + (best.dir >= 0 && best.dir !== d ? 3 : 0);
      const k2 = key(ni, nj) + ',' + d;
      if (seen.has(k2) && seen.get(k2) <= g) continue;
      seen.set(k2, g);
      open.set(k2, { i: ni, j: nj, g, f: g + h(ni, nj), dir: d, par: best });
    }
  }
  if (!end) return null;
  const cells = [];
  for (let n = end; n; n = n.par) cells.push({ x: wx(n.i), y: wy(n.j) });
  return cells.reverse();
}
const leakRouteCache = { m: new Map(), v: -1 };
/**
 * The route of the cable of a wired sensor in plan: { pts [{x, y}] (from the sensor to the module), module, len (mm: along the plan + the rise in the wall),
 * rise (mm), z (the axis of the hose in the screed), man (a hand-made route), through (the module is in another room: the way goes through a wall, draw it by hand) }
 * or null (radio sensor, no module).
 */
export function leakRoute(e) {
  if (!leakWired(e)) return null;
  const M = leakModule(e);
  if (!M) return null;
  if (leakRouteCache.v !== documentState.docVer) {
    leakRouteCache.v = documentState.docVer;
    leakRouteCache.m.clear();
  }
  const via = Array.isArray(e.cfg.via) ? e.cfg.via : null;
  const key = [e.id, e.p.x, e.p.y, M.p.x, M.p.y, M.z, JSON.stringify(via)].join('|');
  if (leakRouteCache.m.has(key)) return leakRouteCache.m.get(key);
  const F = floorAt(e.p);
  const zAxis = F.slabTop + LEAK.HOSE_D / 2 + 5;
  let mid = [],
    through = false;
  if (via) mid = via;
  else {
    const room = leakRoom(e.p);
    // the module stands in the room of the sensor when a point in front of it is inside the contour
    const front = { x: M.p.x + M.dirOut.x * 150, y: M.p.y + M.dirOut.y * 150 };
    if (room && inPoly(front, room)) {
      const cells = leakGridRoute(e.p, M.p, room);
      if (cells) mid = cells.slice(1, -1);
      else through = true;
    } else through = true;
    if (through) mid = [{ x: M.p.x, y: e.p.y }];
  }
  // the end goes to the wall at right angles: a corner under the module
  let pts = [{ x: e.p.x, y: e.p.y }, ...mid.map(q => ({ x: q.x, y: q.y })), { x: M.p.x, y: M.p.y }];
  if (!via) {
    const l = pts[pts.length - 2];
    if (Math.abs(l.x - M.p.x) > 1 && Math.abs(l.y - M.p.y) > 1) pts.splice(pts.length - 1, 0, { x: M.p.x, y: l.y });
    pts = leakStraighten(pts);
  }
  let plan = 0;
  for (let i = 1; i < pts.length; i++) plan += dist(pts[i - 1], pts[i]);
  const rise = Math.max(0, M.z - zAxis);
  const r = { pts, module: M, plan, rise, len: plan + rise, z: zAxis, man: !!via, through };
  leakRouteCache.m.set(key, r);
  return r;
}
/**
 * What the sensor takes from the specification: { hose (m of the hose), ext (m of the extension cable beyond the standard cable), box (the junction box:
 * 1 where the cable is extended) } of a wired sensor; zeros for a radio one.
 */
function leakParts(e) {
  const R = leakRoute(e);
  if (!R) return { hose: 0, ext: 0, box: 0 };
  const ext = Math.max(0, R.len - LEAK.CABLE_STD);
  return { hose: R.len / 1000, ext: ext / 1000, box: ext > 0 ? 1 : 0 };
}
/* ---------- the object ---------- */
/** The record of the model of the wired sensor (library, type mfarm, meta.kind leaksens) or null. */
export function leakSensRec() {
  return libModelsOf('plumbing', 'mfarm').find(r => r.meta && r.meta.kind === 'leaksens') || null;
}
/** Height of the sensor body above the floor, mm (z of its bottom): on the floor 0, flush — the body sunk so that FLUSH_UP stands out. */
const leakBaseZ = e => (e.cfg.mount === 'flush' ? LEAK.FLUSH_UP - (leakWired(e) ? LEAK.H : LEAK.RADIO_H) : 0);
/** The point of the world in the frame of the sensor (x along its width, y along its depth). */
const leakToLocal = (e, p) => {
  const s = devS(e),
    f = devF(e),
    dx = p.x - e.p.x,
    dy = p.y - e.p.y;
  return [dx * s.x + dy * s.y, dx * f.x + dy * f.y];
};
FIXK.leaksens = {
  n: 'Датчик протечки Neptun',
  cat: 4,
  floor: true,
  cfg: () => ({ mode: 'wired', mount: 'floor', node: 'auto', r: LEAK.R_DEF, via: null }),
  ports: () => [],
  plan: e =>
    leakWired(e)
      ? [
          {
            poly: [
              [-LEAK.W / 2, -LEAK.D / 2],
              [LEAK.W / 2, -LEAK.D / 2],
              [LEAK.W / 2, LEAK.D / 2],
              [-LEAK.W / 2, LEAK.D / 2]
            ]
          },
          {
            poly: [
              [-LEAK.W / 2 + 8, 0],
              [LEAK.W / 2 - 8, 0]
            ],
            open: true
          }
        ]
      : [{ circ: [0, 0, LEAK.RADIO_D / 2] }, { circ: [0, 0, LEAK.RADIO_D / 4] }],
  /** The extra drawing of the plan: the zone (selected sensor or the display on) and the cable route with the sign of the sensor. */
  draw2(e, o, ghost) {
    if (ghost) return;
    if (o.sel || o.hover || leakZones.on) {
      const z = leakZone(e);
      pathPoly(z, true);
      ctx.fillStyle = 'rgba(40,150,255,.3)';
      ctx.fill();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = 'rgba(40,150,255,.8)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const R = leakRoute(e);
    if (R) {
      pathPoly(R.pts, false);
      ctx.strokeStyle = R.through ? '#e8584f' : '#8a5cd0';
      ctx.lineWidth = o.sel ? 2.4 : 1.6;
      ctx.setLineDash([9, 3, 2, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  },
  /** Handles of the middle points of a hand-made route. */
  grips: (e, set) =>
    (Array.isArray(e.cfg.via) ? e.cfg.via : []).map((q, i) => ({
      p: q,
      apply: set((n, p) => {
        n.cfg = { ...n.cfg, via: n.cfg.via.map((v, j) => (j === i ? { x: p.x, y: p.y } : v)) };
      })
    })),
  /** A move / rotate / mirror takes the hand-made route along. */
  map(n, e, f) {
    if (Array.isArray(e.cfg.via)) n.cfg = { ...e.cfg, via: e.cfg.via.map(q => f(q)) };
  },
  build(mb, e) {
    const z0 = leakBaseZ(e);
    mb.tag('Датчик протечки');
    if (leakWired(e)) {
      const rec = leakSensRec(),
        m = rec && libModel(rec.id);
      if (m) libModelPut(mb, m, ['body'], (x, y, z) => [x, y, z0 + z]);
      else mb.box(-LEAK.W / 2, -LEAK.D / 2, z0, LEAK.W / 2, LEAK.D / 2, z0 + LEAK.H, '#d8dde3');
    } else {
      mb.cyl(0, 0, z0, z0 + LEAK.RADIO_H, LEAK.RADIO_D / 2, '#eef0f2', 32);
    }
    const R = leakRoute(e);
    if (!R) return;
    // the hose in the screed: from under the sensor along the route to the wall, then up to the module
    const L = R.pts.map(q => leakToLocal(e, q));
    const pts = [[L[0][0], L[0][1], z0 + 2], ...L.map(q => [q[0], q[1], R.z])];
    const last = L[L.length - 1];
    pts.push([last[0], last[1], R.module.z - 30]);
    mb.tag('Гофра Ø16 для кабеля датчика');
    gofra(mb, pts, LEAK.HOSE_D / 2, '#8a8f96', 60);
  },
  k3: e => {
    const R = leakRoute(e);
    const rec = leakSensRec();
    return JSON.stringify([
      e.cfg.mode,
      e.cfg.mount,
      rec ? libModelReady(rec.id) : 0,
      R && R.pts.map(q => [Math.round(q.x), Math.round(q.y)]),
      R && Math.round(R.module.z)
    ]);
  },
  onSet(e, p) {
    if (p === 'cfg.mode' || p === 'cfg.node') e.cfg.via = null;
  },
  panel: e => {
    const R = leakRoute(e);
    const M = leakModule(e);
    const nodes = leakNodes();
    const room = leakRoom(e.p);
    const area = leakZoneArea(leakZone(e, room));
    return [
      [
        'Исполнение',
        'cfg.mode',
        's',
        [
          ['wired', 'проводной (SW005, кабель 2 м)'],
          ['radio', 'радио (Smart 868, Ø69×23)']
        ]
      ],
      [
        'Установка',
        'cfg.mount',
        's',
        [
          ['floor', 'на пол (контактами вниз)'],
          ['flush', 'врезной (выступ 3–4 мм)']
        ]
      ],
      [
        'Модуль управления',
        'cfg.node',
        's',
        [['auto', 'ближайший с модулем протечки'], ...nodes.map(n => [String(n.id), 'Узел №' + n.id])]
      ],
      ['Радиус зоны, мм', 'cfg.r', 'n'],
      ...(leakWired(e) ? [] : [['Модуль с радиоканалом (Smart+)', 'cfg.radioMod', 'b']]),
      [
        'Зона контроля',
        `${fmt(area)} м²${room ? ', обрезана стенами помещения' : ', без обрезки: помещение не замкнуто'}`,
        'r'
      ],
      [
        'О радиусе',
        `${LEAK.R_DEF} мм — допущение программы, не из паспорта: датчик срабатывает, когда вода дошла до его пластин, «зоны охвата» в документации Neptun нет`,
        'r'
      ],
      ['Модуль', M ? `Узел №${M.node.id}` : 'нет — поставьте узел с контроллером защиты от протечек', 'r'],
      ...(R
        ? [
            [
              'Трасса кабеля',
              `${fmt(R.len / 1000)} м в гофре Ø16 в стяжке (${R.man ? 'ручная' : 'авто'}), подъём ${fmt(R.rise)} мм`,
              'r'
            ],
            ['Трасса', R.man ? 'ручная — «Перестроить» вернёт автоматическую' : 'автоматическая', 'r']
          ]
        : [])
    ];
  },
  /** Buttons: a hand-made route from the automatic one / back to the automatic one. */
  action(e, a) {
    if (a === 'leak-manual') {
      const R = leakRoute(e);
      if (R) e.cfg.via = R.pts.slice(1, -1).map(q => ({ x: q.x, y: q.y }));
      return true;
    }
    if (a === 'leak-auto') {
      e.cfg.via = null;
      return true;
    }
  },
  info: e =>
    leakWired(e)
      ? [
          'Трасса',
          Array.isArray(e.cfg.via) ? 'ручная' : 'авто',
          `<div class="btnrow"><button class="btn" data-xa="leak-manual">Править вручную</button><button class="btn" data-xa="leak-auto">Перестроить</button></div>`
        ]
      : null,
  spec: e => {
    const rows = [];
    if (leakWired(e)) {
      const P = leakParts(e);
      rows.push(['leak-sw005', 'Датчик протечки Neptun SW005', 1, 'шт', { lib: leakSensRec() && leakSensRec().id }]);
      if (P.hose > 0) rows.push(['leak-hose16', 'Гофра Ø16 для кабеля датчика', Math.round(P.hose * 10) / 10, 'м']);
      if (P.ext > 0) rows.push(['leak-ftp', 'Кабель удлинения FTP 2×2×0,35', Math.round(P.ext * 10) / 10, 'м']);
      if (P.box > 0) rows.push(['leak-jbox', 'Коробка распаечная', P.box, 'шт']);
    } else rows.push(['leak-smart868', 'Радиодатчик протечки Neptun Smart 868', 1, 'шт']);
    return rows;
  }
};
/* ---------- the tool ---------- */
defineTools({
  leaksens: {
    command: { t: 'ДАТЧИКПРОТЕЧКИ', m: () => mkFix('leaksens'), a: ['leaksens', 'датчикпротечки', 'датчик'] },
    title: 'Датчик протечки Neptun: точка на пол, зона контроля и кабель в гофре · ДАТЧИКПРОТЕЧКИ',
    icon: '<circle cx="10" cy="11" r="6" stroke-dasharray="2 2"/><path d="M10 6.5c1.8 2.2 2.6 3.4 2.6 4.6a2.6 2.6 0 0 1-5.2 0c0-1.2.8-2.4 2.6-4.6z"/>',
    help: 'Датчик протечки: точка на полу там, где вода появится первой (под раковиной, у унитаза, у машины). Исполнение, зона и модуль — в свойствах.'
  }
});
/* ---------- checks ---------- */
checkRule('leak-sensors', {
  order: 73,
  run: ({ add }) => {
    const sens = leakSensors().filter(e => visible(e));
    const nodes = leakNodes();
    const per = new Map();
    for (const e of sens) {
      const M = leakModule(e);
      if (!M) {
        add(
          e,
          'warn',
          'Датчик протечки без модуля управления: поставьте коллекторный узел с контроллером защиты от протечек.',
          e.p
        );
        continue;
      }
      per.set(M.node.id, (per.get(M.node.id) || []).concat(e));
      const R = leakRoute(e);
      if (R && R.len > LEAK.RUN_MAX)
        add(
          e,
          'warn',
          `Проводной датчик дальше ${LEAK.RUN_MAX / 1000} м от модуля (${fmt(R.len / 1000)} м по трассе): предел Neptun Base.`,
          e.p
        );
      if (R && R.through)
        add(
          e,
          'info',
          'Датчик и модуль в разных помещениях: трасса кабеля идёт через стену, проложите её вручную через проём.',
          e.p
        );
      if (R && leakThin(e))
        add(
          e,
          'warn',
          'Стяжка тоньше, чем нужно для гофры Ø16 (нужно ≥ 31 мм): поднимите пол или проложите кабель по стене.',
          e.p
        );
      if (!leakWired(e) && !e.cfg.radioMod)
        add(
          e,
          'info',
          'Радиодатчик: модуль Neptun Base проводной, радиоканала нет — нужен модуль Neptun Smart+ (отметьте «Модуль с радиоканалом»).',
          e.p
        );
    }
    for (const [id, list] of per)
      if (list.length > LEAK.PER_MODULE)
        add(
          list[LEAK.PER_MODULE],
          'warn',
          `К модулю узла №${id} привязано ${list.length} ${plural(list.length, 'датчик', 'датчика', 'датчиков')}, предел — ${LEAK.PER_MODULE}.`,
          list[LEAK.PER_MODULE].p
        );
    // water fixtures with no sensor that covers them (only when the project has the leak protection)
    if (!nodes.length && !sens.length) return;
    for (const f of query('fix')) {
      const w = LEAK_WET[f.kind];
      if (!w || !visible(f)) continue;
      const q = LP(f, 0, 200);
      if (!sens.some(s => leakCovers(s, q)))
        add(f, 'info', `Нет датчика протечки у ${w}: поставьте датчик в 1 м или меньше от него.`, f.p);
    }
  }
});
/** The screed is thinner than the hose needs (the same rule as for pipes in the screed: diameter + 15 mm). */
function leakThin(e) {
  const R = leakRoute(e);
  return !!R && floorAt(e.p).scr < LEAK.HOSE_D + 15;
}
