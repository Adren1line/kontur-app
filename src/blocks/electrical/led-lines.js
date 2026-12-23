/**
 * blocks/electrical/led-lines
 *
 * Lighting of shelves and niches («Подсветка», ПОДСВЕТКА) — one tool: a click on a niche (or on anything that
 * offers lighting lines: XT[type].ledSegs(e, mode) — niches, wall shelves, hanging furniture) puts an LED strip in an
 * aluminium profile where it belongs: under the top of the niche, under every shelf, along the reveals, round the
 * niche; a click elsewhere — a free line by two points. The line follows its object when the object changes.
 *
 * Strip: 12 / 24 V, 4.8…19.2 W/m, colour temperature; profile: surface, recessed, corner; diffuser. The load goes
 * into the low-voltage plan (power-supplies.js → psuPlan): a power supply in the panel, in a PSU box or next to the
 * strip, the cable by voltage drop. Specification: strip (reels of 5 m), profiles of 2 m, diffuser, end caps,
 * connectors, switch / sensor.
 */
import { S, documentState, ovDraw, overlayVis, view, visible } from '../../core/document.js';
import { ctx } from '../../core/env.js';
import { P, dist, fmt, fmtNum, segPt } from '../../core/geom.js';
import { afterChange, changed, pushUndo } from '../../core/history.js';
import { MB } from '../../core/mesh.js';
import { entsPush, newId } from '../../core/model-api.js';
import { query } from '../../core/query.js';
import { TN, XT } from '../../core/xt.js';
import { byId } from '../building/index.js';
import { defineTools } from '../commands/index.js';
import { cR, grpOpts, log, xGroups } from '../uikit/index.js';
import { cadKeep, hexA, snapHooks, w2s } from '../view2d/index.js';
import { W3, meshGroup } from '../view3d/index.js';
import { segKeys } from './light-snap.js';
import { PSU_EFF, targetOptions } from './power-supplies.js';

const LED_W = [4.8, 9.6, 14.4, 19.2];
const LED_PROF = { surf: 'накладной', rec: 'врезной (в паз)', corner: 'угловой 45°', none: 'без профиля' };
const LED_CT = { 2700: '2700 К тёплый', 3000: '3000 К', 4000: '4000 К нейтральный' };
/** Where on a niche the lines go. */
const LED_MODE = {
  top: 'под верхом (вдоль фронта)',
  shelves: 'под каждой полкой',
  sides: 'по боковым откосам',
  perim: 'по периметру ниши'
};
/** Where the power comes to the strip (property `feed`). */
const LED_FEED = { start: 'начало', end: 'конец', mid: 'середина', pt: 'точка вручную' };
/** Colour of the strip on the plan: the electrical amber, stronger than the old pale line. */
const LED_COL = '#ff8a00';
/** Pen of the strip on the plan, px: 3 px on the screen at any scale, 0.75 mm on a sheet (4 px per mm), 0.5 mm in DXF (CAD_PEN.ledline). */
const LED_PEN = 3;
/** Dash-dot of the strip, px. */
const LED_DASH = [8, 3, 2, 3];
TN.ledline = 'Подсветка (LED-лента)';
/**
 * The point where the power comes to a strip: by the property `feed` (start / end / middle of the length / a point of the
 * strip nearest to `feedPt`). dir — the unit direction in the plan along the strip, into it.
 * @param {object} e ledline
 * @returns {{p: {x:number,y:number}, z: number, feed: string, dir: {x:number,y:number}}|null}
 */
export function ledFeed(e) {
  const sg = ledSegs(e);
  if (!sg.length) return null;
  const unit = (a, b) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return { x: (b[0] - a[0]) / l, y: (b[1] - a[1]) / l };
  };
  const f = LED_FEED[e.feed] ? e.feed : 'start';
  const at = (a, b, t) => ({
    p: P(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t),
    z: a[2] + (b[2] - a[2]) * t,
    feed: f,
    dir: unit(a, b)
  });
  if (f === 'end') {
    const [a, b] = sg[sg.length - 1];
    return at(b, a, 0);
  }
  if (f === 'mid') {
    let h = ledLen(e) / 2;
    for (let i = 0; i < sg.length; i++) {
      const [a, b] = sg[i];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      if (h <= l || i === sg.length - 1) return at(a, b, l ? Math.min(1, h / l) : 0);
      h -= l;
    }
  }
  if (f === 'pt' && e.feedPt && isFinite(+e.feedPt.x) && isFinite(+e.feedPt.y)) {
    const q = P(+e.feedPt.x, +e.feedPt.y);
    let best = null;
    for (const [a, b] of sg) {
      const A = P(a[0], a[1]),
        B = P(b[0], b[1]);
      const m = segPt(A, B, q);
      const d = dist(m, q);
      if (!best || d < best.d) {
        const l = dist(A, B);
        best = { d, ...at(a, b, l ? dist(A, m) / l : 0) };
      }
    }
    if (best) return { p: best.p, z: best.z, feed: f, dir: best.dir };
  }
  const [a, b] = sg[0];
  return { ...at(a, b, 0), feed: 'start' };
}
/** How near (mm) to the start, the end or the middle of the length a click on the strip joins that place instead of a point by hand. */
const LED_JOIN_SNAP = 150;
/**
 * The place where a wire joins the strip itself at the point `p` of the plan: the nearest point of the strip within `tol` mm. Near the
 * start, the end or the middle of the length (LED_JOIN_SNAP) the place is that feed («начало», «конец», «середина»), elsewhere a point
 * by hand (`feed` = 'pt', `feedPt`). The strip is not changed: `set` holds what the caller puts into it.
 * @param {object} e ledline
 * @param {{x:number,y:number}} p plan point
 * @param {number} [tol=Infinity] largest distance from the strip, mm
 * @returns {{p:{x:number,y:number}, z:number, d:number, set:{feed:string, feedPt?:{x:number,y:number}}}|null}
 */
function ledJoin(e, p, tol = Infinity) {
  let best = null;
  for (const [a, b] of ledSegs(e)) {
    const m = segPt(P(a[0], a[1]), P(b[0], b[1]), p);
    const d = dist(m, p);
    if (!best || d < best.d) best = { m, d };
  }
  if (!best || best.d > tol) return null;
  for (const f of ['start', 'end', 'mid']) {
    const F = ledFeed({ ...e, feed: f });
    if (F && dist(F.p, best.m) <= LED_JOIN_SNAP) return { p: F.p, z: F.z, d: best.d, set: { feed: f } };
  }
  const feedPt = { x: Math.round(best.m.x), y: Math.round(best.m.y) };
  const F = ledFeed({ ...e, feed: 'pt', feedPt });
  return F ? { p: F.p, z: F.z, d: best.d, set: { feed: 'pt', feedPt } } : null;
}
/** The feed point in words for the ведомость and the callout: «начало · X 1200, Y 340, Z 2200 мм». */
function ledFeedText(e) {
  const F = ledFeed(e);
  return F
    ? `${LED_FEED[F.feed]} · X ${fmt(Math.round(F.p.x))}, Y ${fmt(Math.round(F.p.y))}, Z ${fmt(Math.round(F.z))} мм`
    : '';
}
/** Fonts of the callout: upright bold; on a sheet 4 px = 1 mm, so 15 px = 3.75 mm (cap height 2.6 mm), 11 px = 2.75 mm (1.9 mm). */
const LED_F1 = 'bold 15px "IBM Plex Sans", Arial, sans-serif';
const LED_F2 = 'bold 11px "IBM Plex Sans", Arial, sans-serif';
/** Cache of the callouts of all strips: the key (version, screen), the map, the number of calculations. */
const LC = { key: '', map: null, calc: 0 };
/** How far (px) from the strip a caption still counts as a neighbour of its callout. */
const LED_NEAR = 320;
/** Types whose captions the callouts keep off: every type with the hook labelBox, except the strips themselves (see ledCalloutAll). */
function captionTypes() {
  return Object.keys(XT).filter(t => t !== 'ledline' && XT[t] && XT[t].labelBox);
}
/**
 * Screen boxes of the captions on the plan that are read through the hook labelBox of their types (query by type, R5).
 * A hook may return one box, an array of boxes or null (the caption is not drawn).
 * @returns {{x0:number,y0:number,x1:number,y1:number}[]}
 */
function captionBoxes() {
  const out = [];
  for (const o of query(captionTypes())) {
    try {
      for (const b of [].concat(XT[o.type].labelBox(o) || [])) if (b) out.push(b);
    } catch (err) {
      /* the caption of this element is not drawn: nothing to keep off */
    }
  }
  return out;
}
/** Area of the overlap of the box r with the box q grown by 4 px (0 — no overlap). */
function ledOverlap(r, q) {
  const w = Math.min(r.x1, q.x1 + 4) - Math.max(r.x0, q.x0 - 4),
    h = Math.min(r.y1, q.y1 + 4) - Math.max(r.y0, q.y0 - 4);
  return w > 0 && h > 0 ? w * h : 0;
}
/**
 * The callout of one strip: the first of the places (the middle of the longest segment, the side, the distance) where its box
 * does not cover the boxes in `avoid`; if there is no free place — the place with the least overlap.
 * @param {object} e ledline
 * @param {{x0:number,y0:number,x1:number,y1:number}[]} avoid the boxes to keep off
 * @returns {object|null}
 */
function ledPlace(e, avoid) {
  const sg = ledSegs(e);
  if (!sg.length) return null;
  let [a, b] = sg[0];
  for (const q of sg)
    if (Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) > Math.hypot(b[0] - a[0], b[1] - a[1])) [a, b] = q;
  const C = ledCfg(e);
  const t1 = `LED ${String(C.W).replace('.', ',')} Вт/м · ${(ledLen(e) / 1000).toFixed(2).replace('.', ',')} м · ${C.U} В`;
  const t2 = 'подвод: ' + ledFeedText(e);
  ctx.save();
  ctx.font = LED_F1;
  const w1 = ctx.measureText(t1).width;
  ctx.font = LED_F2;
  const w = Math.max(w1, ctx.measureText(t2).width);
  ctx.restore();
  let best = null,
    bestOv = Infinity;
  const sides = [
    [1, -1],
    [1, 1],
    [-1, -1],
    [-1, 1]
  ];
  // the first tier is the place as it always was (three places along the longest segment, two distances); a crowded plan goes on to the
  // second tier: more places along the segment, farther from it and farther aside — the first free one is taken
  const tiers = [
    { ts: [0.5, 0.2, 0.8], dys: [26, 56], dxs: [36] },
    { ts: [0.5, 0.35, 0.65, 0.2, 0.8, 0.08, 0.92], dys: [26, 56, 90, 130, 180], dxs: [36, 110, 190] }
  ];
  for (const T of tiers)
    for (const dx of T.dxs)
      for (const t of T.ts)
        for (const [sx, sy] of sides)
          for (const dy of T.dys) {
            const s = w2s(P(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t));
            const ey = s.y + sy * dy;
            const x0 = sx > 0 ? s.x + dx : s.x - dx - w;
            const r = { t1, t2, s, sx, sy, ey, w1, dx, box: { x0, x1: x0 + w, y0: ey - 14, y1: ey + 16 } };
            let ov = 0;
            for (const q of avoid) ov += ledOverlap(r.box, q);
            if (ov === 0) return r;
            if (ov < bestOv) {
              best = r;
              bestOv = ov;
            }
          }
  return best;
}
/**
 * The callouts of all strips of the plan, placed one after another in the order of the model: each strip keeps off the captions
 * of the other types (captionBoxes, near it) and the callouts of the strips placed before it. Returns Map id → callout.
 * The strips do not read each other's labelBox, so there is no recursion. The result is kept for the version of the document and
 * the screen of the plan (LC.calc counts the calculations — the test of «one per frame»).
 * @returns {Map<number, object>}
 */
function ledCalloutAll() {
  // one calculation per frame: the key is the version of the document and the screen of the plan (the scale, the shift, the turn
  // — all in the screen point of two world points); the other things the callouts depend on change the document (changed()).
  const o = w2s(P(0, 0)),
    u = w2s(P(1000, 0));
  const key = [documentState.docVer, view.k, o.x, o.y, u.x, u.y, overlayVis('len'), overlayVis('cable')].join('|');
  if (LC.key === key && LC.map) return LC.map;
  LC.calc++;
  const caps = captionBoxes();
  const placed = [];
  const out = new Map();
  for (const e of query('ledline')) {
    const sg = ledSegs(e);
    if (!sg.length) continue;
    const len = q => Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]);
    const L = sg.reduce((m, q) => (len(q) > len(m) ? q : m), sg[0]);
    const mid = w2s(P((L[0][0] + L[1][0]) / 2, (L[0][1] + L[1][1]) / 2));
    const near = q => Math.abs((q.x0 + q.x1) / 2 - mid.x) < LED_NEAR && Math.abs((q.y0 + q.y1) / 2 - mid.y) < LED_NEAR;
    const avoid = caps.filter(near).concat(placed);
    const r = ledPlace(e, avoid);
    if (!r) continue;
    out.set(e.id, r);
    placed.push(r.box);
  }
  LC.key = key;
  LC.map = out;
  return out;
}
/**
 * The callout of a strip on the screen: the leader and the two lines placed beside the middle of the longest segment, on the first
 * of the free places (see ledPlace): clear of the captions of the other types (XT.<type>.labelBox) and of the other callouts.
 * @param {object} e ledline
 * @returns {{t1:string,t2:string,s:{x:number,y:number},sx:number,sy:number,ey:number,box:{x0:number,y0:number,x1:number,y1:number}}|null}
 */
export function ledCallout(e) {
  return ledCalloutAll().get(e.id) || null;
}
/**
 * The drawing of a strip in plan units (mm) for the scale k (px per mm): pen, dash, colour, the ticks across both ends of every
 * segment and the sign of the feed point (circle with a dot and an arrow into the strip). Pure: draw() and the tests use it.
 * @param {object} e ledline
 * @param {number} k px per mm
 */
function ledGlyph(e, k) {
  const sg = ledSegs(e);
  const h = 5 / k;
  const ticks = [];
  for (const [a, b] of sg) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / l,
      ny = (b[0] - a[0]) / l;
    for (const q of [a, b]) ticks.push({ a: P(q[0] - nx * h, q[1] - ny * h), b: P(q[0] + nx * h, q[1] + ny * h) });
  }
  const F = ledFeed(e);
  const feed = F && {
    p: F.p,
    z: F.z,
    feed: F.feed,
    r: 7 / k,
    arrow: {
      a: P(F.p.x - (F.dir.x * 38) / k, F.p.y - (F.dir.y * 38) / k),
      b: P(F.p.x - (F.dir.x * 11) / k, F.p.y - (F.dir.y * 11) / k)
    }
  };
  return { pen: LED_PEN, dash: LED_DASH, col: LED_COL, segs: sg, ticks, feed };
}
/** The data of a strip line for the ведомость: length (m), W/m, V, colour temperature, profile (kind and name), number of segments, first point. */
export function ledInfo(e) {
  const C = ledCfg(e);
  const sg = ledSegs(e);
  return {
    L: ledLen(e) / 1000,
    W: C.W,
    U: C.U,
    ct: C.ct,
    prof: C.prof,
    profName: LED_PROF[C.prof],
    n: sg.length,
    feed: ledFeedText(e),
    group: e.group != null ? e.group : null,
    wires: ledWires(e).length,
    p: sg.length ? P(sg[0][0][0], sg[0][0][1]) : null
  };
}
/** Segments of a line: from its object (src) by the mode, or its own points. [[x,y,z],[x,y,z], {w,t,sec}?] — the box and the long edges of a strip that lies in a profile of its object. */
function ledSegs(e) {
  if (e.src != null) {
    const o = byId(e.src);
    const X = o && XT[o.type];
    if (X && X.ledSegs) {
      try {
        return X.ledSegs(o, e.mode || 'top') || [];
      } catch (err) {
        return [];
      }
    }
    return [];
  }
  return e.segs || [];
}
const ledLen = e => ledSegs(e).reduce((a, [p, q]) => a + Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), 0);
const ledCfg = e => ({
  W: LED_W.includes(+e.wpm) ? +e.wpm : 9.6,
  U: +e.volt === 12 ? 12 : 24,
  prof: LED_PROF[e.prof] ? e.prof : 'surf',
  ct: LED_CT[e.ct] ? +e.ct : 3000
});
/** Fields of the manual feed point (the point is made from the start of the strip when it is not set yet). */
function feedFields(e) {
  if (!e.feedPt) {
    const F = ledFeed({ ...e, feed: 'start' });
    if (F) e.feedPt = { x: Math.round(F.p.x), y: Math.round(F.p.y) };
  }
  return [
    ['Подвод X, мм', 'feedPt.x', 'n', 1],
    ['Подвод Y, мм', 'feedPt.y', 'n', 1]
  ];
}
/**
 * The wires of the electrics that are joined to a strip (`from` / `to` = its id): they end at its feed point.
 * @param {object} e ledline
 * @returns {object[]}
 */
function ledWires(e) {
  return query('wire', w => w.from === e.id || w.to === e.id);
}
/**
 * The input power of a strip from the group of the panel, W at 230 V: the power of the strip (W/m × length) over the efficiency of the
 * power supply (PSU_EFF — the same number as the plan of power supplies, power-supplies.js). 0 — the strip is not in a group.
 * @param {object} e ledline
 * @returns {number}
 */
function ledGroupW(e) {
  if (e.group == null) return 0;
  const P_ = (ledLen(e) / 1000) * ledCfg(e).W;
  return Math.round((P_ / PSU_EFF) * 10) / 10;
}
/**
 * The state of the connection of a strip: the number of the wires that end at its feed point, and the group it is in.
 * @param {object} e ledline
 * @returns {{wires:number, group:(number|null), connected:boolean}}
 */
function ledConn(e) {
  const n = ledWires(e).length;
  return { wires: n, group: e.group != null ? e.group : null, connected: n > 0 };
}
/**
 * The check «the strip is not connected»: a strip that has no wire at its feed point and no group of the panel (the load of the strip is
 * not in any group). Only strips with a length; `add_` — the function of the checks (element, level, text, point).
 * @param {(e:object,lvl:string,msg:string,p:object)=>void} add_
 */
export function ledIssues(add_) {
  for (const e of query('ledline')) {
    if (!visible(e) || ledLen(e) < 1) continue;
    const C = ledConn(e);
    const F = ledFeed(e);
    if (!F) continue;
    if (!C.connected)
      add_(
        e,
        'info',
        'Подсветка не подключена: нет провода к точке подвода питания' +
          (C.group == null ? ' и группы щита — нагрузка ленты не учтена в щите.' : '.'),
        F.p
      );
    else if (C.group == null)
      add_(e, 'warn', 'Подсветка подключена проводом, но не входит в группу щита — нагрузка ленты не учтена.', F.p);
  }
}
/** The wire ends follow the feed points of the strips after every change (the strip follows its niche, the feed is changed in the properties). */
function followLedWires() {
  let moved = false;
  for (const w of query('wire')) {
    if (!w.pts || w.pts.length < 2) continue;
    for (const [id, i] of [
      [w.from, 0],
      [w.to, w.pts.length - 1]
    ]) {
      const o = id != null ? byId(id) : null;
      if (!o || o.type !== 'ledline') continue;
      const F = ledFeed(o);
      if (F && dist(F.p, w.pts[i]) > 0.5) {
        w.pts[i] = P(F.p.x, F.p.y);
        moved = true;
      }
    }
  }
  if (moved) documentState.docVer++;
}
afterChange(followLedWires, 5);
/** Snap ports of the plan: the feed point of every strip is a point the cable of the electrics snaps to. Called once by app/boot.js. */
export function initLedPorts() {
  const prev = snapHooks.ports;
  snapHooks.ports = (w, R) => {
    const out = prev ? prev(w, R) : [];
    for (const e of S.ents)
      if (e.type === 'ledline') {
        const F = ledFeed(e);
        if (F && dist(F.p, w) <= R)
          out.push({ p: P(F.p.x, F.p.y), z: F.z, n: 'подвод питания LED ' + ledCfg(e).U + ' В' });
        // the other places a wire may join: the start, the end and the middle of the length of the strip
        for (const f of ['start', 'end', 'mid']) {
          const G = ledFeed({ ...e, feed: f });
          if (G && G.feed === f && dist(G.p, w) <= R && !(F && dist(G.p, F.p) < 1))
            out.push({ p: P(G.p.x, G.p.y), z: G.z, n: 'LED: ' + LED_FEED[f] + ' ленты' });
        }
      }
    return out;
  };
}
XT.ledline = {
  layer: 'Освещение',
  net: 'el',
  /** The strips made from an object: of a niche, a shelf, a profile with a groove for the strip. */
  srcLines: o => query('ledline', x => x.src === o.id),
  /** Adds a strip that lies in the groove of a profile (the segments of its ledSegs carry the box of the strip); it follows the profile. */
  srcAdd: o => {
    const e = {
      type: 'ledline',
      id: newId(),
      src: o.id,
      mode: 'top',
      wpm: 9.6,
      volt: 24,
      ct: 3000,
      prof: 'none',
      psu: 'local',
      ctl: 'sw',
      layer: 'Освещение'
    };
    entsPush(e);
    return e;
  },
  /** screen box of the callout «LED …» with the feed line (the other strips' callouts and the captions keep off it); none when the callout is not drawn */
  labelBox: e => {
    if (!(view.k > 0.08) || overlayVis('len') === 'off') return null;
    const L = ledCallout(e);
    return L ? L.box : null;
  },
  prims: e => ledSegs(e).map(([a, b]) => ({ t: 's', a: P(a[0], a[1]), b: P(b[0], b[1]) })),
  /** Ends and middles of the segments of the strip. */
  keys: e => segKeys(ledSegs(e).map(([a, b]) => [P(a[0], a[1]), P(b[0], b[1])])),
  snapOnly: () => true,
  /** the wire to the strip ends at its feed point (relinkWires moves it after the point moves) */
  wirePort(e) {
    const F = ledFeed(e);
    return F ? { p: F.p, z: F.z } : null;
  },
  /** the wire joins the strip itself: any place of it (start / end / middle / a point by hand), see ledJoin */
  wireJoin: (e, p, tol) => ledJoin(e, p, tol),
  /** the grip of the feed point: dragged along the strip it moves the place of the connection (the wires follow) */
  grips: (e, set) => {
    const F = ledFeed(e);
    return F
      ? [
          {
            p: F.p,
            apply: set((n, p) => {
              const j = ledJoin(n, p);
              if (j) Object.assign(n, j.set);
            })
          }
        ]
      : [];
  },
  /** the strip takes its power from its group of the panel: the load over the efficiency of the power supply */
  groupLoad: e => ledGroupW(e),
  sample: e => ledSegs(e).flatMap(([a, b]) => [P(a[0], a[1]), P(b[0], b[1])]),
  map(n, e, f) {
    if (e.src != null || !e.segs) return;
    n.segs = e.segs.map(([a, b]) => {
      const A = f(P(a[0], a[1])),
        B = f(P(b[0], b[1]));
      return [
        [A.x, A.y, a[2]],
        [B.x, B.y, b[2]]
      ];
    });
  },
  draw(e, color, o, ghost, col) {
    const k = view.k;
    const G = ledGlyph(e, k);
    if (!G.segs.length) return;
    const c = o && o.sel ? '#5b8def' : ghost && col ? col : G.col;
    ctx.save();
    ctx.lineCap = 'butt';
    const path = () => {
      for (const [a, b] of G.segs) {
        const A = w2s(P(a[0], a[1])),
          B = w2s(P(b[0], b[1]));
        ctx.beginPath();
        ctx.moveTo(A.x, A.y);
        ctx.lineTo(B.x, B.y);
        ctx.stroke();
      }
    };
    // a soft wide halo under the line, so that it does not get lost on the walls and the grid
    if (!ghost) {
      ctx.strokeStyle = hexA(c, 0.25);
      ctx.lineWidth = 7;
      path();
    }
    ctx.strokeStyle = c;
    ctx.lineWidth = G.pen;
    ctx.setLineDash(G.dash);
    path();
    ctx.setLineDash([]);
    if (!ghost)
      ovDraw('led', () => {
        ctx.strokeStyle = c;
        ctx.fillStyle = c;
        ctx.lineWidth = G.pen;
        for (const t of G.ticks) {
          const A = w2s(t.a),
            B = w2s(t.b);
          ctx.beginPath();
          ctx.moveTo(A.x, A.y);
          ctx.lineTo(B.x, B.y);
          ctx.stroke();
        }
        const F = G.feed;
        if (F) {
          const C = w2s(F.p),
            a = w2s(F.arrow.a),
            b = w2s(F.arrow.b);
          // the arrow of the input into the strip, the circle with a dot
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
          const an = Math.atan2(C.y - a.y, C.x - a.x);
          ctx.beginPath();
          ctx.moveTo(b.x + Math.cos(an) * 2, b.y + Math.sin(an) * 2);
          ctx.lineTo(b.x - Math.cos(an - 0.45) * 11, b.y - Math.sin(an - 0.45) * 11);
          ctx.lineTo(b.x - Math.cos(an + 0.45) * 11, b.y - Math.sin(an + 0.45) * 11);
          ctx.closePath();
          ctx.fill();
          ctx.beginPath();
          ctx.arc(C.x, C.y, 11, 0, Math.PI * 2);
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(C.x, C.y, 7, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    if (!ghost && k > 0.08)
      ovDraw('len', () => {
        // the callout: a leader and a bold upright two-line caption (the CAD slant is switched off for it)
        const L = ledCallout(e);
        if (!L) return;
        const x = L.sx > 0 ? L.s.x + L.dx : L.s.x - L.dx;
        ctx.strokeStyle = c;
        ctx.fillStyle = '#c25a00';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(L.s.x, L.s.y);
        ctx.lineTo(L.s.x + L.sx * 10, L.ey);
        ctx.lineTo(x - L.sx * 2, L.ey);
        ctx.stroke();
        ctx.textAlign = L.sx > 0 ? 'left' : 'right';
        ctx.textBaseline = 'alphabetic';
        cadKeep.on = true;
        try {
          ctx.font = LED_F1;
          ctx.fillText(L.t1, x, L.ey - 1);
          ctx.font = LED_F2;
          ctx.fillText(L.t2, x, L.ey + 13);
        } finally {
          cadKeep.on = false;
        }
      });
    ctx.restore();
  },
  k3: e => [ledSegs(e), e.prof, e.ct, e.feed, e.feedPt],
  build3(e) {
    const sg = ledSegs(e);
    if (!sg.length) return null;
    const C = ledCfg(e);
    const mb = MB();
    const glow = C.ct <= 2700 ? '#ffd27a' : C.ct >= 4000 ? '#f4f7ff' : '#ffe6a8';
    for (const [a, b, bx] of sg) {
      if (bx) {
        // the strip lies in the groove of a profile (XT.trim.ledSegs): the axis and the box of the strip are the section's
        mb.tag(`LED-лента ${C.U} В ${String(C.W).replace('.', ',')} Вт/м, ${C.ct} К`);
        const q = bx.sec,
          n = q.length;
        for (let i = 0; i < n; i++) {
          const [c, d] = q[i],
            [f, g] = q[(i + 1) % n];
          mb.tri3(glow, c, d, g);
          mb.tri3(glow, c, g, f);
          if (i && i + 1 < n) for (const k of [0, 1]) mb.tri3(glow, q[0][k], q[i][k], q[i + 1][k]);
        }
        continue;
      }
      if (C.prof !== 'none') {
        mb.tag(`Профиль ${LED_PROF[C.prof]}`);
        mb.obox(a, b, 17, 8, '#c9ced4');
      }
      mb.tag(`LED-лента ${C.U} В ${String(C.W).replace('.', ',')} Вт/м, ${C.ct} К`);
      mb.obox([a[0], a[1], a[2] - 4.5], [b[0], b[1], b[2] - 4.5], 11, 1.5, glow);
    }
    // the feed point: a small bright marker on the strip (not in the groove of a profile: it would cover the section)
    const F = ledFeed(e);
    if (F && !sg.some(q => q[2])) {
      mb.tag(`Подвод питания LED, X ${Math.round(F.p.x)} Y ${Math.round(F.p.y)} Z ${Math.round(F.z)}`);
      mb.obox([F.p.x, F.p.y, F.z - 34.5], [F.p.x, F.p.y, F.z + 25.5], 36, 36, '#e8590c');
    }
    return meshGroup(mb.meshes(), { edges: false });
  },
  group: e => `Подсветка ${fmtNum(ledLen(e) / 1000, 2)} м`,
  panel(e) {
    const C = ledCfg(e);
    const L = ledLen(e) / 1000;
    const o = e.src != null ? byId(e.src) : null;
    return (
      xGroups(e, [
        [
          'Подсветка',
          `${fmtNum(L, 2)} м · ${Math.round(L * C.W)} Вт`,
          [
            ...(o && XT[o.type] && XT[o.type].ledSegs ? [['Где', 'mode', 's', Object.entries(LED_MODE)]] : []),
            ['Мощность ленты, Вт/м', 'wpm', 's', LED_W.map(v => [v, String(v).replace('.', ',')])],
            [
              'Напряжение',
              'volt',
              's',
              [
                [24, '24 В'],
                [12, '12 В']
              ]
            ],
            ['Цветовая температура', 'ct', 's', Object.entries(LED_CT)],
            ['Профиль', 'prof', 's', Object.entries(LED_PROF)],
            ['Подвод питания', 'feed', 's', Object.entries(LED_FEED)],
            ...(e.feed === 'pt' ? feedFields(e) : []),
            ['Группа щита', 'group', 's', [['', 'нет'], ...grpOpts()]],
            ['Блок питания', 'psu', 's', targetOptions(e)],
            [
              'Управление',
              'ctl',
              's',
              [
                ['sw', 'выключатель / общая группа'],
                ['sensor', 'датчик движения / касания в профиле'],
                ['dim', 'диммер']
              ]
            ]
          ]
        ]
      ]) + cR('Длина и мощность', `${fmtNum(L, 2)} м · ${fmtNum(L * C.W, 1)} Вт · ${C.U} В`)
    );
  },
  /** load for the low-voltage plan (power-supplies.js): a power supply in the panel / a PSU box / next to the strip */
  lvLoad(e) {
    const sg = ledSegs(e);
    if (!sg.length) return null;
    const C = ledCfg(e);
    const F = ledFeed(e);
    return {
      P: Math.round((ledLen(e) / 1000) * C.W * 10) / 10,
      U: C.U,
      target: e.psu || 'local',
      p: F.p,
      z: F.z,
      du: 5
    };
  },
  spec(e, put) {
    const C = ledCfg(e);
    const L = ledLen(e);
    if (L < 1) return;
    const S_ = 'Подсветка полок и ниш';
    const row = (k, name, u, v, dec = 0) =>
      v > 0 &&
      put(S_, k, { name, u }, r => {
        r.q = Math.round((r.q + v) * 10 ** dec) / 10 ** dec;
        r.ids.push(e.id);
      });
    const n = ledSegs(e).length;
    row(
      `led${C.U}-${C.W}-${C.ct}`,
      `Лента светодиодная ${C.U} В, ${String(C.W).replace('.', ',')} Вт/м, ${C.ct} К, IP20 (катушка 5 м)`,
      'шт',
      Math.ceil((L * 1.05) / 5000)
    );
    row(
      `ledm${C.U}-${C.W}-${C.ct}`,
      `Лента светодиодная ${C.U} В ${String(C.W).replace('.', ',')} Вт/м — длина по проекту`,
      'м',
      L / 1000,
      2
    );
    if (C.prof !== 'none') {
      row(
        'ledp' + C.prof,
        `Профиль алюминиевый ${LED_PROF[C.prof]} для LED-ленты, L = 2 м`,
        'шт',
        Math.ceil((L * 1.05) / 2000)
      );
      row('ledd' + C.prof, 'Рассеиватель матовый для профиля, L = 2 м', 'шт', Math.ceil((L * 1.05) / 2000));
      row('ledc' + C.prof, 'Заглушки торцевые профиля (пара)', 'шт', n);
      row('ledh' + C.prof, 'Клипсы крепления профиля', 'шт', Math.ceil(L / 500) + n);
    }
    row('ledk', 'Коннектор / провод питания ленты', 'шт', n);
    if (e.ctl === 'sensor') row('leds', 'Датчик для LED-профиля (движение / касание)', 'шт', 1);
    if (e.ctl === 'dim') row('ledim', `Диммер для LED-ленты ${C.U} В`, 'шт', 1);
  }
};

/** Command ПОДСВЕТКА: a click on a niche / shelf — lines where they belong; elsewhere — a free line by two points. */
function mkLedLine() {
  let first = null;
  const D = (S.x.led = S.x.led || { mode: 'top', wpm: 9.6, z: 2200 });
  const findSrc = p => {
    let best = null,
      bd = Infinity;
    for (const o of S.ents) {
      const X = XT[o.type];
      if (!X || !X.ledSegs) continue;
      // a profile without a groove for a strip (an ordinary plinth, a rail) is not an object to light
      if (X.ledSegs(o, D.mode) === null) continue;
      // distance to the outline (segments of prims), else to the sample points
      let segs = [];
      try {
        segs = (X.prims ? X.prims(o) : []).filter(q => q.t === 's');
      } catch (err) {
        segs = [];
      }
      const pts = segs.length ? [] : (X.sample ? X.sample(o) : []) || [];
      for (const q of segs) {
        const d = dist(segPt(q.a, q.b, p), p);
        if (d < bd) {
          bd = d;
          best = o;
        }
      }
      for (const q of pts) {
        const d = dist(q, p);
        if (d < bd) {
          bd = d;
          best = o;
        }
      }
    }
    return bd < Math.max(250, 20 / view.k) ? best : null;
  };
  const make = o => {
    pushUndo();
    const e = {
      type: 'ledline',
      id: newId(),
      wpm: D.wpm,
      volt: 24,
      ct: 3000,
      prof: 'surf',
      psu: 'local',
      ctl: 'sw',
      layer: 'Освещение',
      ...o
    };
    entsPush(e);
    changed();
    log(`Подсветка: ${fmtNum(ledLen(e) / 1000, 2)} м, ${Math.round((ledLen(e) / 1000) * e.wpm)} Вт`);
    return e;
  };
  return {
    name: 'ledline',
    prompt: () =>
      first
        ? 'Подсветка: вторая точка линии:'
        : `Подсветка: щёлкните нишу или полку (или первую точку свободной линии) [Где: ${LED_MODE[D.mode]} — Верх/Полки/Бока/Периметр; Высота ${D.z}]:`,
    onInput(s) {
      const t = s.trim().toLowerCase();
      const m = {
        в: 'top',
        верх: 'top',
        п: 'shelves',
        полки: 'shelves',
        б: 'sides',
        бока: 'sides',
        пер: 'perim',
        периметр: 'perim'
      }[t];
      if (m) {
        D.mode = m;
        return true;
      }
      const z = t.match(/^(высота|h)?\s*(\d+)$/);
      if (z) {
        D.z = +z[2];
        return true;
      }
      return false;
    },
    onPoint(p) {
      const z3 = W3.last && Date.now() - W3.last.t < 600 ? W3.last.z : null;
      if (!first) {
        const o = findSrc(p);
        if (o) {
          make({ src: o.id, mode: D.mode });
          return;
        }
        first = { p, z: z3 != null ? z3 : D.z };
        return;
      }
      make({
        segs: [
          [
            [first.p.x, first.p.y, first.z],
            [p.x, p.y, z3 != null ? z3 : first.z]
          ]
        ]
      });
      first = null;
    },
    onEnter() {
      if (first) {
        first = null;
        return;
      }
      return 'end';
    }
  };
}
defineTools({
  ledline: {
    command: { t: 'ПОДСВЕТКА ПОЛОК', m: mkLedLine, a: ['ledline', 'подсветкаполок', 'лента', 'led'] },
    title: 'Подсветка полок и ниш (LED-лента в профиле) · ПОДСВЕТКА ПОЛОК',
    icon: '<path d="M3 6h14M3 6v3M17 6v3"/><path d="M5 12l-1 2M10 12v3M15 12l1 2"/>',
    help: 'Щелчок по нише или полке — LED-лента в профиле там, где нужно: под верхом, под каждой полкой, по откосам или по периметру (опция «Где»). Щелчок в другом месте — свободная линия по двум точкам. В свойствах — мощность, напряжение, температура, профиль, блок питания (в щите, в щитке БП или рядом), управление. Нагрузка уходит в расчёт блоков питания и кабелей.'
  }
});
void fmt;
