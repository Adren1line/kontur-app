/**
 * blocks/finishes/trims
 *
 * Transition elements: plinths, shadow gaps, cornices.
 */
import { S, documentState, ensureLayer, ovDraw, view, visible } from '../../core/document.js';
import { TFONT, ctx } from '../../core/env.js';
import { ang, dist, fmt, fmtNum, mid, segPt, sub } from '../../core/geom.js';
import { addEnt, changed, pushUndo } from '../../core/history.js';
import { MB } from '../../core/mesh.js';
import { entsSplice, newId, selDel } from '../../core/model-api.js';
import { XT } from '../../core/xt.js';
import { PK, byId, getProf, joinsAll, profOpts, wallInfo } from '../building/index.js';
import { defineTools, startCmd } from '../commands/index.js';
import { plen } from '../routing/index.js';
import { log, openWindow, xGroups } from '../uikit/index.js';
import { offsetLine, pathPoly, w2s } from '../view2d/index.js';
import { meshGroup, sweepProfile } from '../view3d/index.js';
import { ceilEdgeProfile } from './ceiling-edges.js';
import { evrInfoHtml, evrOrnament, evrOrnamentAdd } from './evroplast.js';
import { fgCut, fgFind, fgInfoHtml, fgLed, fgLit, fgProf, fgSheetSvg, fgShift, fgSpec } from './fergipps.js';
import { facePath, faceSamples, finAt } from './finish-path.js';

/* ---------- transition elements: plinths, shadow gaps, cornices ---------- */
export const TRIMK = {
  plinth: { n: 'Плинтус напольный', zone: 'floor', prof: 'tr_plinth', bar: 2400 },
  hplinth: { n: 'Скрытый плинтус (алюминий, в плоскости стены)', zone: 'floor', prof: 'tr_hplinth', bar: 3000 },
  shadowF: { n: 'Теневой профиль у пола', zone: 'floor', prof: 'tr_shadowF', bar: 3000 },
  shadowC: { n: 'Теневой профиль потолочный', zone: 'ceil', prof: 'tr_shadowC', bar: 3000 },
  cornice: { n: 'Карниз потолочный (молдинг)', zone: 'ceil', prof: 'tr_cornice', bar: 2000 },
  curtain: { n: 'Карниз для штор (шина)', zone: 'ceil', prof: 'tr_curtain', bar: 3000 },
  led: { n: 'Профиль LED угловой', zone: 'ceil', prof: 'tr_led', bar: 2000 },
  ledR: { n: 'Профиль LED встраиваемый в потолок', zone: 'ceil', prof: 'tr_ledR', bar: 2000 },
  molding: { n: 'Молдинг настенный', zone: 'wall', prof: 'tr_molding', bar: 2000 },
  joint: { n: 'Разделительный профиль потолка (шов, щель)', zone: 'ceil', prof: 'fg_rp12', bar: 3000 },
  jointW: { n: 'Разделительный профиль стены (шов отделки)', zone: 'wall', prof: 'fg_p11w', bar: 3000 }
};
/** The sections of the built-in profiles before v50 (to recognise unedited copies in documents). */
const TRIM_OLD = {
  tr_hplinth: '[[-14,0],[1,0],[1,60],[-14,60]]',
  tr_shadowF: '[[-10,0],[0,0],[0,12],[-10,12]]',
  tr_shadowC: '[[-10,0],[0,0],[0,15],[-10,15]]',
  tr_led: '[[0,0],[18,0],[0,18]]',
  tr_molding: '[[0,0],[12,0],[12,40],[0,40]]'
};
/**
 * Sections to choose for a trim: the document's and the built-in ones, and of a manufacturer's library only those of the zone of the trim
 * (a plinth section has its flat on the floor, a cornice one on the ceiling — in the other zone it would hang upside down) and, when the library
 * names them (`kinds`), of the kinds the section is made for.
 */
function trimProfOpts(e) {
  const lib = new Set(
    profOpts('trim')
      .filter(o => {
        const p = getProf(o[0], 'trim');
        return p.lib && (p.zone !== e.zone || (p.kinds && !p.kinds.includes(e.kind)));
      })
      .map(o => o[0])
  );
  return profOpts('trim').filter(o => !lib.has(o[0]) || o[0] === e.prof);
}
export function trimProfiles() {
  return [
    {
      id: 'tr_plinth',
      kind: 'trim',
      name: 'Плинтус МДФ 80×16',
      color: '#f3f3f0',
      pts: [
        [0, 0],
        [16, 0],
        [16, 70],
        [12, 78],
        [0, 80]
      ],
      an: { W: [0, 0] }
    },
    {
      id: 'tr_hplinth',
      kind: 'trim',
      inset: true,
      tbd: true,
      name: 'Скрытый плинтус Al 60, заподлицо, с теневым швом',
      color: '#c3c8ce',
      pts: [
        [-14, 0],
        [1, 0],
        [1, 56],
        [-1.5, 56],
        [-1.5, 2],
        [-14, 2]
      ],
      parts: [
        {
          color: '#23272c',
          pts: [
            [-9, 56],
            [1, 56],
            [1, 64],
            [-9, 64]
          ]
        }
      ],
      an: { W: [0, 0] }
    },
    {
      id: 'tr_shadowF',
      kind: 'trim',
      inset: true,
      tbd: true,
      name: 'Теневой профиль у пола Al 10×12 (чёрный)',
      color: '#2c3036',
      pts: [
        [-11, 0],
        [0.5, 0],
        [0.5, 1.2],
        [-9.8, 1.2],
        [-9.8, 10.8],
        [0.5, 10.8],
        [0.5, 12],
        [-11, 12]
      ],
      parts: [
        {
          color: '#16181b',
          pts: [
            [-0.4, 1.2],
            [0.2, 1.2],
            [0.2, 10.8],
            [-0.4, 10.8]
          ]
        }
      ],
      an: { W: [0, 0] }
    },
    {
      id: 'tr_shadowC',
      kind: 'trim',
      inset: true,
      tbd: true,
      name: 'Теневой профиль потолочный Al 10×15 (чёрный)',
      color: '#2c3036',
      pts: [
        [-11, 0],
        [0.5, 0],
        [0.5, 1.2],
        [-9.8, 1.2],
        [-9.8, 13.8],
        [0.5, 13.8],
        [0.5, 15],
        [-11, 15]
      ],
      parts: [
        {
          color: '#16181b',
          pts: [
            [-0.4, 1.2],
            [0.2, 1.2],
            [0.2, 13.8],
            [-0.4, 13.8]
          ]
        }
      ],
      an: { W: [0, 0] }
    },
    {
      id: 'tr_cornice',
      kind: 'trim',
      name: 'Карниз полиуретановый 60×60',
      color: '#f1f0ea',
      pts: [
        [0, 0],
        [0, 60],
        [8, 58],
        [22, 44],
        [40, 26],
        [56, 10],
        [62, 0]
      ],
      an: { W: [0, 0] }
    },
    {
      id: 'tr_curtain',
      kind: 'trim',
      name: 'Шина потолочная 2-рядная',
      color: '#c3c8ce',
      pts: [
        [60, 0],
        [120, 0],
        [120, 22],
        [60, 22]
      ],
      an: { W: [0, 0] }
    },
    {
      id: 'tr_led',
      kind: 'trim',
      name: 'LED-профиль угловой Al 18×18 с рассеивателем',
      color: '#cfd4d9',
      pts: [
        [0, 0],
        [18, 0],
        [18, 1.5],
        [1.5, 1.5],
        [1.5, 18],
        [0, 18]
      ],
      parts: [
        {
          color: '#f7f7f1',
          pts: [
            [18, 1.2],
            [19.2, 2.4],
            [2.4, 19.2],
            [1.2, 18]
          ]
        },
        {
          color: '#f0de8c',
          pts: [
            [3, 1.5],
            [12, 1.5],
            [12, 2.6],
            [3, 2.6]
          ]
        }
      ],
      an: { W: [0, 0] }
    },
    {
      id: 'tr_molding',
      kind: 'trim',
      name: 'Молдинг 40×12',
      color: '#f1f0ea',
      pts: [
        [0, 0],
        [12, 0],
        [12, 4],
        [9, 7],
        [9, 12],
        [12, 16],
        [12, 27],
        [10, 31],
        [7, 34],
        [8, 37],
        [12, 38],
        [12, 40],
        [0, 40]
      ],
      an: { W: [0, 0] }
    },
    {
      id: 'tr_ledR',
      kind: 'trim',
      name: 'LED-профиль встраиваемый Al 28×12 с рассеивателем',
      color: '#cfd4d9',
      pts: [
        [46, 1.5],
        [46, 0],
        [50, 0],
        [50, -12],
        [70, -12],
        [70, 0],
        [74, 0],
        [74, 1.5],
        [68.5, 1.5],
        [68.5, -10.5],
        [51.5, -10.5],
        [51.5, 1.5]
      ],
      parts: [
        {
          color: '#f7f7f1',
          pts: [
            [51.5, 0.3],
            [68.5, 0.3],
            [68.5, 1.5],
            [51.5, 1.5]
          ]
        },
        {
          color: '#f0de8c',
          pts: [
            [55, -10.5],
            [65, -10.5],
            [65, -9.4],
            [55, -9.4]
          ]
        }
      ],
      an: { W: [0, 0] }
    }
  ];
}
PK.trim = {
  n: 'Переходный элемент',
  an: [['W', 'Прилегание', 'угол прилегания к стене и полу (у потолочных — к стене и потолку)']]
};
/* A trim made along a wall keeps its wall: e.wall = { id, side, s0, s1, w0, w1 } — the piece s0…s1 of the face
   (developed: straight face, arc, roundings) of that side; w0 / w1 — the end goes on around the rounding at the
   wall end (or to the true end of the face at a corner). The path is rebuilt from the wall, so it follows the wall
   when it is edited, bends with a curved wall and a rounded corner, and sits on the finish (panels, tiles) of the
   wall at the trim's height. A grip edit or a move turns it into a free polyline. */
const TRIMW = new WeakMap();
export function trimWallPath(e) {
  const W = e.wall,
    w = W && byId(W.id);
  if (!w || w.type !== 'wall') return null;
  const key = documentState.docVer + '|' + JSON.stringify(W) + '|' + e.z + '|' + e.zone;
  const m = TRIMW.get(e);
  if (m && m.key === key) return m.pts;
  const F = facePath(w, W.side, { ends: true });
  const a = W.w0 ? F.s0 : Math.max(F.s0, +W.s0),
    b = W.w1 ? F.s1 : Math.min(F.s1, +W.s1);
  const zc = e.zone === 'ceil' ? (+e.z || S.ceil) - 40 : e.zone === 'wall' ? +e.z || 900 : 40;
  const ss = faceSamples(F, a, b);
  // the corners of the face (the ends of the straight part) stay exact
  const pts = ss.map(s => F.at(s, finAt(w, W.side, s, zc)));
  const out = W.side > 0 ? pts : pts.reverse();
  TRIMW.set(e, { key, pts: out, bent: F.bentAt(a, b) });
  return out;
}
function trimPts(e) {
  return (e.wall && trimWallPath(e)) || e.pts;
}
function trimPath(e) {
  const p = trimPts(e).slice();
  if (e.closed && p.length > 2) p.push(p[0]);
  return p;
}
/**
 * Bounding box of a section in the frame of the trim (x from the surface the trim sits on, negative — into the wall / the finish; y from the floor up,
 * from the ceiling down), the details of the section included.
 * @param {object} pr section (kind «trim»)
 * @returns {{x0:number,x1:number,y0:number,y1:number}}
 */
function trimSecBox(pr) {
  const W0 = (pr.an && pr.an.W) || [0, 0];
  const ps = [...pr.pts, ...(pr.parts || []).flatMap(q => q.pts)].map(([x, y]) => [x - W0[0], y - W0[1]]);
  return {
    x0: Math.min(...ps.map(q => q[0])),
    x1: Math.max(...ps.map(q => q[0])),
    y0: Math.min(...ps.map(q => q[1])),
    y1: Math.max(...ps.map(q => q[1]))
  };
}
/** The section of a trim for the data that are not in a document copy (the flags `inset` / `tbd` of the built-in sections). */
function trimSecOf(e) {
  const pr = getProf(e.prof, 'trim');
  const D = trimProfiles().find(p => p.id === pr.id);
  return D && !pr.tbd && D.tbd ? { ...pr, inset: D.inset, tbd: D.tbd } : pr;
}
/** Can the trim be recessed: its section goes under the surface it sits on (negative x), by the geometry of the section. */
export function trimCanRecess(e) {
  return !!e.wall && trimSecBox(getProf(e.prof, 'trim')).x0 < -0.05;
}
const TRIMR = new WeakMap();
/**
 * The groove of a recessed trim (e.rec) in the wall it sits on: the section goes under the finished surface by its own depth (the geometry
 * of the section, not a number of the code), the finish ends on the profile (the groove in the finish: `faceCut`) and what is deeper than the
 * finish is cut into the build-up of the wall (a niche: `wallNiches`). Null: not recessed, no wall, a curved wall, nothing under the surface.
 * x along the axis of the wall (the straight part of the face), z absolute heights, mm.
 * @param {object} e element of type trim
 * @returns {{w:number,side:number,x0:number,x1:number,z0:number,z1:number,depth:number,fin:number,body:number}|null}
 */
export function trimRecess(e) {
  if (!e || !e.rec || !e.wall) return null;
  const key = documentState.docVer + '|' + JSON.stringify(e.wall) + '|' + e.z + '|' + e.zone + '|' + e.prof;
  const m = TRIMR.get(e);
  if (m && m.key === key) return m.r;
  let r = null;
  const w = byId(e.wall.id);
  if (w) {
    const box = trimSecBox(getProf(e.prof, 'trim'));
    const F = box.x0 < -0.05 ? facePath(w, e.wall.side, { ends: true }) : null;
    if (F && !F.curved) {
      const W = e.wall;
      const a = W.w0 ? F.s0 : Math.max(F.s0, +W.s0),
        b = W.w1 ? F.s1 : Math.min(F.s1, +W.s1);
      const x0 = Math.max(a, F.xa),
        x1 = Math.min(b, F.xb);
      if (x1 - x0 > 1) {
        const ceil = e.zone === 'ceil';
        const z = +e.z || (ceil ? S.ceil : 0);
        const zc = ceil ? z - 40 : +e.z || 40;
        let fin = Infinity;
        for (const s_ of [x0, (x0 + x1) / 2, x1]) fin = Math.min(fin, finAt(w, W.side, s_, zc));
        const depth = -box.x0,
          fg = fgProf(e);
        r = {
          w: w.id,
          side: W.side,
          x0,
          x1,
          z0: ceil ? z - box.y1 : z + box.y0,
          // a plinth with a shelf: the facing comes down to the shelf, the plate over it stays behind the facing
          z1: ceil ? z - box.y0 : z + (fg && fg.cutTop ? fg.cutTop : box.y1),
          depth,
          fin,
          body: Math.max(0, Math.round((depth - fin) * 10) / 10)
        };
      }
    }
  }
  TRIMR.set(e, { key, r });
  return r;
}
/**
 * Corners of a wall trim at its two ends, by kind: at an outer corner of the walls the face reaches its ridge beyond the axis, at an inner one
 * it is shorter (half a corner per end — the neighbour counts the other half, like the specification does for all corners). A join without a
 * break (a straight continuation, a free end) is neither.
 * @param {object} e element of type trim
 * @returns {{inn:number,out:number}}
 */
function trimCornerKinds(e) {
  const W = e.wall,
    r = { inn: 0, out: 0 };
  const w = W && byId(W.id);
  if (!w) return r;
  const F = facePath(w, W.side, { ends: true });
  const k = (on, rd, v) => {
    if (!on || rd || F.curved) return;
    if (v < -1) r.out += 0.5;
    else if (v > 1) r.inn += 0.5;
  };
  k(W.w0, trimRound(e, 0), F.xa);
  k(W.w1, trimRound(e, 1), F.L - F.xb);
  return r;
}
/**
 * Points beside the middle of the longest piece of the trim, 150 mm off the path to both hands: [the room side first, the other hand].
 * The room side is the hand of the trim (`side` 'L' — the room is on the `offsetLine` +d side of the path (the normal (-uy, ux)); a wall trim: the side of its wall face).
 * For the statements (ведомости): the room of a trim is the room that holds one of these points.
 * @param {object} e element of type trim
 * @returns {{x:number,y:number}[]}
 */
export function trimProbes(e) {
  const p = trimPath(e);
  let k = 0,
    best = -1;
  for (let i = 0; i < p.length - 1; i++) {
    const l = dist(p[i], p[i + 1]);
    if (l > best) ((best = l), (k = i));
  }
  if (best <= 0) return p.length ? [p[0]] : [];
  const a = p[k],
    b = p[k + 1],
    u = { x: (b.x - a.x) / best, y: (b.y - a.y) / best },
    m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const left = { x: m.x - u.y * 150, y: m.y + u.x * 150 },
    right = { x: m.x + u.y * 150, y: m.y - u.x * 150 };
  return e.side === 'R' ? [right, left] : [left, right];
}
/** Detaches a wall trim (its current path becomes a free polyline). */
function trimFree(n, e) {
  if (!e.wall) return;
  n.pts = trimPts(e).map(p => ({ ...p }));
  delete n.wall;
}
function trimLen(e) {
  return plen(trimPath(e));
}
/**
 * The walls of one face run from wall w (side sd): along the joins end to end, both ways — at each end the single
 * joined wall continues the face on the same hand (a wall met at its start keeps the side, at its end flips it).
 * Stops at a free end, a T or cross join, or back at the start.
 */
export function trimChain(w, sd) {
  const J = joinsAll();
  const out = [[w, sd]],
    seen = new Set([w.id]);
  for (const dir of [1, 0]) {
    let cw = w,
      cs = sd,
      end = dir;
    for (let k = 0; k < 60; k++) {
      const E_ = J.get(cw.id) && J.get(cw.id).ends[end];
      if (!E_ || E_.parts.length !== 1) break;
      const o = E_.parts[0].o,
        oe = E_.parts[0].end;
      if (seen.has(o.id)) break;
      // travelling forward off cw's end 1 / backward off its end 0: o is entered at oe
      const os = (end === 1) === (oe === 0) ? cs : -cs;
      seen.add(o.id);
      if (dir === 1) out.push([o, os]);
      else out.unshift([o, os]);
      cw = o;
      cs = os;
      end = oe === 0 ? 1 : 0;
    }
  }
  return out;
}
/**
 * Adds trims of a kind along the face of wall w (side sd) — the whole face, a floor trim broken at the doors; a
 * piece already there (same kind, wall, side and span) is not doubled. tpl — the fields of the new trims.
 */
export function trimWallAdd(kind, w, sd, tpl) {
  const wi = wallInfo(w);
  const F = facePath(w, sd, { ends: true });
  let segs = [[F.s0, F.s1]];
  if (TRIMK[kind].zone === 'floor')
    for (const o of wi.ops.filter(o => o.o.type === 'door'))
      segs = segs.flatMap(([a, b]) =>
        o.s1 <= a || o.s0 >= b
          ? [[a, b]]
          : [
              [a, o.s0],
              [o.s1, b]
            ].filter(([x, y]) => y - x > 30)
      );
  const made = [];
  for (const [a, b] of segs) {
    const W = { id: w.id, side: sd, s0: Math.round(a), s1: Math.round(b), w0: a <= F.s0 + 0.5, w1: b >= F.s1 - 0.5 };
    if (
      S.ents.some(
        x =>
          x.type === 'trim' &&
          x.kind === kind &&
          x.wall &&
          x.wall.id === w.id &&
          x.wall.side === sd &&
          Math.abs(x.wall.s0 - W.s0) < 5 &&
          Math.abs(x.wall.s1 - W.s1) < 5
      )
    )
      continue;
    const e = { ...tpl, wall: W, layer: ensureLayer('Переходные элементы') };
    e.pts = (trimWallPath(e) || []).map(q => ({ ...q }));
    if (F.bentAt(a, b)) e.flex = true;
    made.push(addEnt(e));
  }
  return made;
}
/* ---------- editing ---------- */
/** The developed s of a point on the face of a wall trim (nearest point of its face, the whole face). */
function trimSAt(e, p) {
  const w = byId(e.wall.id);
  const F = facePath(w, e.wall.side, { ends: true });
  let best = F.s0,
    bd = Infinity;
  const ss = faceSamples(F, F.s0, F.s1);
  let step = 0;
  for (let i = 0; i < ss.length - 1; i++) {
    const n = Math.max(4, Math.ceil((ss[i + 1] - ss[i]) / 50));
    for (let k = 0; k <= n; k++) {
      const s_ = ss[i] + ((ss[i + 1] - ss[i]) * k) / n;
      const d = dist(F.at(s_, 0), p);
      if (d < bd) {
        bd = d;
        best = s_;
        step = (ss[i + 1] - ss[i]) / n;
      }
    }
  }
  // refine to a fraction of a millimetre around the best sample
  let lo = Math.max(F.s0, best - step),
    hi = Math.min(F.s1, best + step);
  for (let k = 0; k < 40; k++) {
    const m1 = lo + (hi - lo) / 3,
      m2 = hi - (hi - lo) / 3;
    if (dist(F.at(m1, 0), p) < dist(F.at(m2, 0), p)) hi = m2;
    else lo = m1;
  }
  best = (lo + hi) / 2;
  return best;
}
/** Length parameter of the nearest point of a polyline (free trims). */
function plParam(pts, p) {
  let acc = 0,
    best = 0,
    bd = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i],
      b = pts[i + 1],
      L = dist(a, b);
    if (L < 1e-9) continue;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (L * L)));
    const q = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    const d = dist(q, p);
    if (d < bd) {
      bd = d;
      best = acc + t * L;
    }
    acc += L;
  }
  return best;
}
function plSub(pts, t0, t1) {
  const out = [];
  let acc = 0;
  const at = (a, b, L, t) => ({ x: a.x + ((b.x - a.x) * t) / L, y: a.y + ((b.y - a.y) * t) / L });
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i],
      b = pts[i + 1],
      L = dist(a, b);
    const s0 = acc,
      s1 = acc + L;
    if (s1 >= t0 && s0 <= t1 && L > 1e-9) {
      if (!out.length) out.push(at(a, b, L, Math.max(0, t0 - s0)));
      out.push(s1 <= t1 ? { ...b } : at(a, b, L, t1 - s0));
    }
    acc = s1;
  }
  return out;
}
/**
 * Removes the piece of a trim between points p1 and p2 (an unwanted run behind a cabinet, across a niche): a wall
 * trim stays two wall trims on the rest of the face, a free one two polylines. Returns the pieces left.
 */
function trimRemovePiece(e, p1, p2) {
  if (e.wall) {
    let a = trimSAt(e, p1),
      b = trimSAt(e, p2);
    if (a > b) [a, b] = [b, a];
    const W = e.wall,
      F = facePath(byId(W.id), W.side, { ends: true });
    const lo = W.w0 ? F.s0 : +W.s0,
      hi = W.w1 ? F.s1 : +W.s1;
    const out = [];
    if (a - lo > 20) out.push({ ...e, wall: { ...W, s1: Math.round(a), w1: false }, pts: [] });
    if (hi - b > 20) out.push({ ...e, wall: { ...W, s0: Math.round(b), w0: false }, pts: [] });
    for (const n of out) {
      delete n.id;
      n.pts = (trimWallPath(n) || []).map(q => ({ ...q }));
    }
    return out;
  }
  const pts = trimPath(e);
  let a = plParam(pts, p1),
    b = plParam(pts, p2);
  if (a > b) [a, b] = [b, a];
  const L = plen(pts);
  const out = [];
  if (a > 20) out.push({ ...e, closed: false, pts: plSub(pts, 0, a) });
  if (L - b > 20) out.push({ ...e, closed: false, pts: plSub(pts, b, L) });
  for (const n of out) delete n.id;
  return out;
}
function mkTrimGap() {
  let e = null,
    p1 = null;
  const near = p => {
    let best = null,
      bd = Infinity;
    for (const x of S.ents) {
      if (x.type !== 'trim' || !visible(x)) continue;
      const pts = trimPath(x);
      for (let i = 0; i < pts.length - 1; i++) {
        const d = dist(segPt(pts[i], pts[i + 1], p), p);
        if (d < bd) {
          bd = d;
          best = x;
        }
      }
    }
    return bd < Math.max(80, 12 / view.k) ? best : null;
  };
  return {
    name: 'trimgap',
    base: () => p1,
    prompt: () =>
      p1 ? 'Конец удаляемого участка:' : 'Удалить участок плинтуса / профиля: начало участка на элементе:',
    onPoint(p) {
      if (!p1) {
        e = (mkTrimGap.e && S.ents.includes(mkTrimGap.e) && mkTrimGap.e) || near(p);
        mkTrimGap.e = null;
        if (!e) return void log('Укажите точку на плинтусе или профиле', true);
        p1 = p;
        return;
      }
      pushUndo();
      const rest = trimRemovePiece(e, p1, p);
      const i = S.ents.indexOf(e);
      entsSplice(i, 1);
      selDel(e.id);
      rest.forEach((n, k) => {
        n.id = newId();
        entsSplice(i + k, 0, n);
      });
      changed();
      log(rest.length ? `Участок удалён, осталось кусков: ${rest.length}` : 'Элемент удалён целиком');
      return 'end';
    },
    onEnter: () => 'end',
    preview(cur) {
      if (!p1) return;
      ctx.save();
      ctx.strokeStyle = '#ef5f5f';
      ctx.lineWidth = 3;
      pathPoly([p1, cur], false);
      ctx.stroke();
      ctx.restore();
    }
  };
}
defineTools({
  trimgap: {
    command: { t: 'УДАЛИТЬ УЧАСТОК ПРОФИЛЯ', m: mkTrimGap, a: ['trimgap', 'удучасток'] },
    title: 'Удалить участок плинтуса / профиля между двумя точками',
    icon: '<path d="M2 14h5M13 14h5"/><path d="M8.5 11.5l3 3M11.5 11.5l-3 3"/>',
    help: 'Две точки на плинтусе или профиле — участок между ними удаляется, остальное остаётся (у плинтуса по стене — по стене).'
  }
});
/** True when the wall end of a wall trim is a rounding (the trim bends, no corner piece). */
function trimRound(e, end) {
  const w = byId(e.wall.id);
  if (!w) return false;
  const F = facePath(w, e.wall.side, { ends: true });
  return end ? F.s1 > F.xb + 1 : F.s0 < F.xa - 1;
}
/**
 * Rows of the panel of a trim that can be recessed: the switch «Встраиваемый», the groove it makes (the depth is the section's, what is in the
 * finish and what in the wall), the joints with the floor covering / the ceiling and a note when the sizes of the section are not from a passport.
 */
function trimRecessRows(e) {
  const r = trimRecess(e),
    pr = trimSecOf(e);
  const rows = [['Встраиваемый (паз в отделке стены)', 'rec', 'b']];
  if (e.rec && r)
    rows.push([
      'Паз',
      `${fmt(Math.round(r.depth * 10) / 10)} мм от поверхности отделки, высота ${fmt(Math.round((r.z1 - r.z0) * 10) / 10)} мм; в отделке ${fmt(Math.round(Math.min(r.depth, r.fin) * 10) / 10)} мм, в стене ${fmt(r.body)} мм. Отделка кончается на профиле`,
      'r'
    ]);
  if (e.rec)
    rows.push([
      'Стык',
      e.zone === 'ceil'
        ? 'с потолком: лист ГКЛ / натяжное полотно кончается у плоскости стены; зазор и заход — уточнить (паспорт производителя)'
        : 'с покрытием пола: зазор до покрытия — уточнить (паспорт производителя)',
      'r'
    ]);
  if (e.rec && pr.tbd)
    rows.push(['Сечение', 'размеры условные, не из паспорта производителя — уточнить (артикул, размеры)', 'r']);
  return rows;
}
/** Rows of the panel for a section of Fergipps: the data of the drawing, the colour of the card, the bar, the gap, the diffuser, a mismatch of the sheet. */
function fgRows(e) {
  const p = fgProf(e);
  const rows = [['Данные сечения', fgInfoHtml(p), 'r']];
  if (p.cols.length > 1 || p.cols[0][1] !== e.color)
    rows.push([
      'Цвет изготовителя',
      'color',
      's',
      [...p.cols.map(([n, c]) => [c, n]), ...(p.cols.some(c => c[1] === e.color) ? [] : [[e.color, 'свой']])]
    ]);
  if (p.lens.length > 1) rows.push(['Хлыст, мм', 'bar', 's', p.lens.map(v => [v, fmt(v)])]);
  if (p.gapMax) rows.push([`Зазор у стены, мм (${fmt(p.gap)}–${fmt(p.gapMax)})`, 'gapw', 'n']);
  if (p.parts.some(q => q.dif))
    rows.push([
      'Рассеиватель',
      'dif',
      's',
      [
        ['', 'установлен'],
        ['no', 'нет']
      ]
    ]);
  if (p.led.length)
    rows.push(['Лента', fgLit(e) ? 'установлена («Подсветка»)' : 'нет — кнопка «Лента в профиль»', 'r']);
  return rows;
}
/** Puts an LED strip into the profile: a line of the tool «Подсветка» that follows the profile (its own profile is not counted). */
function trimLed(e) {
  if (!fgProf(e) || !fgProf(e).led.length || fgLit(e)) return;
  pushUndo();
  XT.ledline.srcAdd(e);
  changed();
  log('Лента установлена в профиль: мощность, питание и группа — в её свойствах');
}
/** The window with all the sections of the library in one scale. */
function trimSheet() {
  openWindow({
    title: 'Профили Fergipps / Interior Center',
    size: 'l',
    body: '<div style="overflow:auto;max-height:75vh">' + fgSheetSvg() + '</div>'
  });
}
XT.trim = {
  layer: 'Переходные элементы',
  prims: e => {
    const p = trimPath(e),
      r = [];
    for (let i = 0; i < p.length - 1; i++) r.push({ t: 's', a: p[i], b: p[i + 1] });
    return r;
  },
  keys: e => {
    const p = trimPts(e);
    return e.wall ? [p[0], p[p.length - 1]].map(q => ({ p: q, k: 'end' })) : p.map(q => ({ p: q, k: 'end' }));
  },
  sample: e => trimPts(e),
  /** A mirrored trim: the path is reflected, so the room is on the other hand of it — the side turns over with it. */
  mirror: (n, e) => {
    n.side = e.side === 'R' ? 'L' : 'R';
  },
  map: (n, e, f) => {
    trimFree(n, e);
    n.pts = trimPts(n.wall ? e : n).map(f);
  },
  grips: (e, set) => {
    if (e.wall) {
      // a wall trim: its ends slide along the face of the wall (it stays on the wall)
      const P_ = trimPts(e);
      const first = e.wall.side > 0 ? 0 : 1;
      return [
        [P_[0], first === 0 ? 's0' : 's1'],
        [P_[P_.length - 1], first === 0 ? 's1' : 's0']
      ].map(([v, k]) => ({
        p: v,
        apply: set((n, p) => {
          const s_ = trimSAt(e, p);
          n.wall = { ...n.wall, [k]: Math.round(s_), [k === 's0' ? 'w0' : 'w1']: false };
          if (n.wall.s0 > n.wall.s1) [n.wall.s0, n.wall.s1] = [n.wall.s1, n.wall.s0];
          n.pts = [];
          n.pts = (trimWallPath(n) || []).map(q => ({ ...q }));
        })
      }));
    }
    return trimPts(e).map((v, i) => ({
      p: v,
      apply: set((n, p) => {
        trimFree(n, e);
        n.pts[i] = p;
      })
    }));
  },
  draw(e, color, o, ghost, col) {
    const pr = getProf(e.prof, 'trim');
    const mx = Math.max(4, ...pr.pts.map(p => p[0]));
    const p = trimPath(e);
    ctx.lineWidth = o.hover ? 2.6 : 1.6;
    pathPoly(p, false);
    ctx.stroke();
    const off = offsetLine(p, (e.side === 'R' ? -1 : 1) * mx);
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    pathPoly(off, false);
    ctx.stroke();
    ctx.setLineDash([]);
    // a recessed profile: the groove in the finish — a second dashed line at the depth of the section, on the other hand of the path
    const gr = trimRecess(e);
    if (gr) {
      ctx.setLineDash([7, 2, 1.5, 2]);
      ctx.lineWidth = 1.2;
      pathPoly(offsetLine(p, (e.side === 'R' ? 1 : -1) * gr.depth), false);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (!ghost && view.k * trimLen(e) > 120)
      ovDraw('len', () => {
        let bi = 0,
          bl = 0;
        for (let i = 0; i < p.length - 1; i++) {
          const l = dist(p[i], p[i + 1]);
          if (l > bl) {
            bl = l;
            bi = i;
          }
        }
        const a = p[bi],
          b = p[bi + 1],
          m = w2s(mid(a, b));
        let an = -ang(sub(b, a));
        if (an > Math.PI / 2) an -= Math.PI;
        if (an < -Math.PI / 2) an += Math.PI;
        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.rotate(an);
        ctx.font = `10.5px ${TFONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = col;
        ctx.fillText(`${(TRIMK[e.kind] || {}).n || ''} · ${fmtNum(trimLen(e) / 1000, 2)} м`, 0, -4);
        ctx.restore();
      });
  },
  k3: e => [
    getProf(e.prof, 'trim'),
    e.zone === 'ceil' ? S.ceil : 0,
    e.wall ? JSON.stringify(trimWallPath(e)) : 0,
    fgProf(e) ? [fgLit(e), e.dif, e.gapw] : 0
  ],
  /** A profile in the field of a ceiling (a light line, a joint, a curtain rail) and one at a wall that is not a shadow gap: the sheet ends at its fins. */
  cut: (e, where) => {
    const p = where === 'ceil' && e.zone === 'ceil' ? fgProf(e) : null;
    return p && p.seat && e.kind !== 'shadowC' ? fgCut(trimPath(e), p, e.side === 'R' ? 1 : -1) : null;
  },
  /** The edge of the ceiling along a profile is held by the profile: no board of a niche and no perimeter track. */
  cutFrame: (e, where) => (where === 'ceil' && XT.trim.cut(e, where) ? { depth: 0, kind: 'prof' } : null),
  /** The place of the LED strip in the section: the tool «Подсветка» (led-lines.js) puts the strip there. */
  ledSegs: e => {
    const p = fgProf(e);
    if (!p || !p.led.length) return null;
    const z = +e.z || 0;
    return fgLed(trimPath(e), p, e.side === 'R' ? 1 : -1, fgShift(e, p), Y => (e.zone === 'ceil' ? z - Y : z + Y));
  },
  build3(e) {
    let pr = getProf(e.prof, 'trim');
    if (pr.id !== e.prof) pr = trimProfiles().find(p => p.id === e.prof) || pr;
    // a document copy of an old built-in section (a plain rectangle) — the detailed built-in one instead
    const D = trimProfiles().find(p => p.id === pr.id);
    if (D && D.parts && !pr.parts && TRIM_OLD[pr.id] === JSON.stringify(pr.pts)) pr = D;
    const W0 = (pr.an && pr.an.W) || [0, 0];
    const sg = e.side === 'R' ? 1 : -1;
    const fg = fgProf(e),
      dx = fgShift(e, fg),
      lit = !!fg && fgLit(e);
    const pts = pr.pts.map(([x, y]) => [(x - W0[0] + dx) * sg, y - W0[1]]);
    const z = e.z;
    const zone = e.zone;
    const mb = MB((a, b, c) => [a, c, b]);
    mb.tag(pr.name);
    const ornament = evrOrnament(pr);
    // a section with a relief (Evroplast 1.53.501): the swept section is what is seen from afar and on a phone, the relief module — near the camera
    if (ornament) mb.lod('f');
    sweepProfile(mb, pts, e.color || pr.color, trimPath(e), Y => (zone === 'ceil' ? z - Y : z + Y));
    if (ornament) {
      mb.lod('n');
      evrOrnamentAdd(mb, pr, trimPath(e), sg, Y => (zone === 'ceil' ? z - Y : z + Y), e.color || pr.color);
      mb.lod('');
    }
    // details of the section: the shadow inside, the diffuser, the LED strip
    for (const pt of pr.parts || []) {
      if (pt.dif && e.dif === 'no') continue;
      mb.tag(pr.name + (fg ? (pt.n ? ' · ' + pt.n : '') : ' · деталь'));
      sweepProfile(
        mb,
        pt.pts.map(([x, y]) => [(x - W0[0] + dx) * sg, y - W0[1]]),
        pt.dif && lit ? '#fff3c4' : pt.color || e.color || pr.color,
        trimPath(e),
        Y => (zone === 'ceil' ? z - Y : z + Y)
      );
    }
    return meshGroup(mb.meshes(), { edges: false });
  },
  group: e => `${(TRIMK[e.kind] || {}).n || 'Профиль'} · ${getProf(e.prof, 'trim').name}`,
  panel: e =>
    xGroups(e, [
      [
        'Общее',
        (TRIMK[e.kind] || {}).n,
        [
          ['Вид', 'kind', 's', Object.entries(TRIMK).map(([k, v]) => [k, v.n])],
          ['Сечение', 'prof', 'sf', trimProfOpts(e)],
          ...(fgProf(e)
            ? fgRows(e)
            : getProf(e.prof, 'trim').lib
              ? [['Данные сечения', evrInfoHtml(getProf(e.prof, 'trim')), 'r']]
              : []),
          [
            'Сторона помещения',
            'side',
            's',
            [
              ['L', 'слева по ходу'],
              ['R', 'справа по ходу']
            ]
          ],
          ...(trimCanRecess(e) ? trimRecessRows(e) : []),
          ['Отметка', e.zone === 'ceil' ? 'z' : 'z', 'n'],
          ...(e.wall
            ? [
                ['Начало по стене, мм', 'wall.s0', 'n'],
                ['Конец по стене, мм', 'wall.s1', 'n'],
                ['Огибать начало стены', 'wall.w0', 'b'],
                ['Огибать конец стены', 'wall.w1', 'b']
              ]
            : [['Замкнутый контур', 'closed', 'b']]),
          ['Цвет', 'color', 'c'],
          ['Длина', fmtNum(trimLen(e) / 1000, 2) + ' м', 'r']
        ]
      ]
    ]) +
    `<div class="btnrow">${e.wall ? '<button class="btn pri" data-xa="trimchain" title="Поставить такой же элемент на соседние стены, соединённые с этой концами (дуги, скругления, углы)">Продолжить по соседним стенам</button>' : ''}<button class="btn" data-xa="trimgap" title="Две точки на элементе — участок между ними удаляется">Удалить участок…</button>${e.wall ? '<button class="btn" data-xa="trimfree" title="Сделать обычной ломаной: правка вершин, как при ручном вводе">Отвязать от стены</button>' : ''}${fgProf(e) && fgProf(e).led.length && !fgLit(e) ? '<button class="btn" data-xa="trimled" title="LED-лента в пазу профиля (инструмент «Подсветка»)">Лента в профиль</button>' : ''}${fgProf(e) ? '<button class="btn" data-xa="trimsheet" title="Все сечения Fergipps в одном масштабе с размерами">Лист «Профили»</button>' : ''}<button class="btn" data-xa="profiles">Сечения (DXF)…</button></div>`,
  action(e, a) {
    if (a === 'trimgap') {
      mkTrimGap.e = e;
      startCmd('trimgap');
      return;
    }
    if (a === 'trimled') return trimLed(e);
    if (a === 'trimsheet') return trimSheet();
    if (a === 'trimfree' && e.wall) {
      pushUndo();
      trimFree(e, e);
      delete e.flex;
      changed();
      return;
    }
    if (a !== 'trimchain' || !e.wall) return;
    const w = byId(e.wall.id);
    if (!w) return;
    pushUndo();
    let n = 0;
    const tpl = {
      type: 'trim',
      kind: e.kind,
      prof: e.prof,
      zone: e.zone,
      z: e.z,
      side: 'L',
      closed: false,
      pts: [],
      color: e.color
    };
    for (const k of ['rec', 'dif', 'gapw', 'bar']) if (e[k] !== undefined) tpl[k] = e[k];
    for (const [ww, sd] of trimChain(w, e.wall.side)) n += trimWallAdd(e.kind, ww, sd, tpl).length;
    changed();
    log(n ? `Добавлено по соседним стенам: ${n}` : 'Соседние стены уже с этим элементом');
  },
  onSet(e, p, v) {
    // a span edited by hand stops wrapping that end
    if (p === 'wall.s0') e.wall.w0 = false;
    if (p === 'wall.s1') e.wall.w1 = false;
    if (e.wall && e.wall.s0 > e.wall.s1) [e.wall.s0, e.wall.s1] = [e.wall.s1, e.wall.s0];
    if (p === 'kind') {
      const k = TRIMK[v];
      e.prof = k.prof;
      e.zone = k.zone;
      e.z = k.zone === 'ceil' ? S.ceil : k.zone === 'wall' ? 900 : 0;
      e.color = getProf(k.prof, 'trim').color;
    }
    if (p === 'prof') e.color = getProf(v, 'trim').color;
    // a section made for a groove (a hidden plinth of the library) sits in the finish at once
    if ((p === 'prof' || p === 'kind') && fgProf(e)) e.rec = !!fgProf(e).inset || undefined;
  },
  spec(e, put) {
    const k = TRIMK[e.kind] || { n: 'Профиль', bar: 2500 };
    const pr = getProf(e.prof, 'trim');
    const L = trimLen(e);
    const fg = fgProf(e);
    // a recessed profile (the groove in the finish) is its own set of rows: «— встраиваемый», the corners by kind, the connectors
    const rc = e.rec ? ' — встраиваемый' : '',
      rk = e.rec ? 'r' : '';
    // along a curved wall: the flexible version of the profile, no corners on the faceting points
    const bent = e.wall ? (trimWallPath(e), (TRIMW.get(e) || {}).bent) : e.flex;
    const fx = bent ? ' — гибкий (радиусный)' : '';
    // a library section (Evroplast): the name is the article name, the bars are the length of its bar (none when it is unknown)
    const bar = pr.lib ? pr.len : k.bar;
    if (!fg)
      put(
        'Переходные элементы',
        't' + e.prof + (bent ? 'f' : '') + rk,
        { name: (pr.lib ? `${pr.name}${fx}` : `${k.n}: ${pr.name}${fx}`) + rc, u: 'м' },
        r => {
          r.q += L / 1000;
          r.ids.push(e.id);
        }
      );
    if (bar && !fg)
      put(
        'Переходные элементы',
        'tb' + e.prof + (bent ? 'f' : '') + rk,
        { name: `${pr.name}${fx}${rc} — ${pr.lib ? 'планок' : 'хлыстов'} по ${fmt(bar)} мм (запас 8 %)`, u: 'шт' },
        r => {
          r.L = (r.L || 0) + L;
          r.q = Math.ceil((r.L * 1.08) / bar);
          r.ids.push(e.id);
        }
      );
    // a wall trim: a corner piece at each end that meets the next wall without a rounding (half — the neighbour
    // counts the other half), an end cap where it stops at a door
    const W = e.wall;
    const corners = W
      ? (W.w0 && !trimRound(e, 0) ? 0.5 : 0) + (W.w1 && !trimRound(e, 1) ? 0.5 : 0)
      : e.flex
        ? 0
        : Math.max(0, e.pts.length - (e.closed ? 0 : 2));
    if (fg) return fgSpec(e, fg, L, corners, put);
    const caps = W ? (W.w0 ? 0 : 1) + (W.w1 ? 0 : 1) : e.closed ? 0 : 2;
    if (e.rec) {
      // a recessed profile: inner and outer corners apart (the corners of the walls), the end caps, the connectors between the bars
      const ck = W ? trimCornerKinds(e) : { inn: corners, out: 0 };
      for (const [key, nm, v] of [
        ['tci', 'внутренние', ck.inn],
        ['tco', 'внешние', ck.out]
      ])
        if (v)
          put(
            'Переходные элементы',
            key + e.prof + rk,
            { name: `Углы ${nm} для «${pr.name}» (встраиваемый)`, u: 'шт' },
            r => {
              r.qq = (r.qq || 0) + v;
              r.q = Math.ceil(r.qq - 1e-9);
              r.ids.push(e.id);
            }
          );
      if (caps)
        put(
          'Переходные элементы',
          'te' + e.prof + rk,
          { name: `Заглушки торцевые для «${pr.name}» (встраиваемый)`, u: 'шт' },
          r => {
            r.q += caps;
            r.ids.push(e.id);
          }
        );
      const joints = bar ? Math.max(0, Math.ceil(L / bar - 1e-9) - 1) : 0;
      if (joints)
        put(
          'Переходные элементы',
          'tj' + e.prof + rk,
          { name: `Соединители для «${pr.name}» (встраиваемый)`, u: 'шт' },
          r => {
            r.q += joints;
            r.ids.push(e.id);
          }
        );
      return;
    }
    if ((e.kind === 'plinth' || e.kind === 'hplinth') && corners)
      put('Переходные элементы', 'tc' + e.prof, { name: `Углы для «${pr.name}»`, u: 'шт' }, r => {
        r.qq = (r.qq || 0) + corners;
        r.q = Math.ceil(r.qq - 1e-9);
        r.ids.push(e.id);
      });
    if ((e.kind === 'plinth' || e.kind === 'hplinth') && caps)
      put('Переходные элементы', 'te' + e.prof, { name: `Заглушки торцевые для «${pr.name}»`, u: 'шт' }, r => {
        r.q += caps;
        r.ids.push(e.id);
      });
  }
};
/**
 * The niche of a recessed trim in the build-up of the wall `w` (XT.trim.wallNiches): only what is deeper than the finish goes into the wall;
 * the sheets and layers of the wall are cut by it like by any niche (no frame: a niche of a few millimetres).
 */
XT.trim.wallNiches = (e, w) => {
  const r = trimRecess(e);
  if (!r || r.w !== w.id || r.body <= 0.05) return [];
  const L = wallInfo(w).L,
    z0 = +w.z || 0;
  const x0 = Math.max(0, r.x0),
    x1 = Math.min(L, r.x1);
  if (x1 - x0 <= 1) return [];
  return [
    {
      x0,
      x1,
      z0: r.z0 - z0,
      z1: r.z1 - z0,
      side: r.side > 0 ? 1 : -1,
      depth: Math.min(r.body, Math.max(5, w.th - 12.5)),
      raw: r.body,
      noFrame: true,
      n: 'Паз под встраиваемый профиль',
      id: e.id,
      trim: true
    }
  ];
};
/** The groove of a recessed trim in the finish of the side (XT.trim.faceCut): the finish of the zones ends on the profile. */
XT.trim.faceCut = (e, w, side) => {
  const r = trimRecess(e);
  if (!r || r.w !== w.id || Math.sign(r.side) !== Math.sign(side) || r.fin <= 0.05) return null;
  return { x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1 };
};
/** The library profile that holds the edge a→b of a plasterboard sheet (see ceiling-edges.js). */
XT.trim.ceilEdge = (a, b) => ceilEdgeProfile(a, b);
/** The sections of Fergipps by a part of the name (the input of the command ПРОФИЛЬ). */
XT.trim.findProf = s => fgFind(s);
