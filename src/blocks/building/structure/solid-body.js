/**
 * blocks/building/structure/solid-body.js
 *
 * Universal solid bodies («Тело»): boxes, podiums, niches, fireplaces, columns casings, furniture-like built-ins.
 * A body is a history of features, evaluated with CSG (core/csg.js):
 *   { op: 'add' | 'cut' | 'ins', F: plane frame {o,u,v,n}, pts: [[u,v]…], t0, t1, mat }
 *   add — push/pull outwards: material «mat» is added (and replaces other materials in that volume);
 *   cut — push/pull inwards: removed from every part (niches, recesses, through openings);
 *   ins — an insert inside the body (timber / plywood / steel reinforcement): its own part, kept inside.
 * The result is one polygon solid per material (parts). Faces carry tags «featureId:face» used for finishes
 * (paint, tiles, panels, plaster, stone), cladding layout, electrical points and dimensions.
 * Mass: solid materials by volume × density; framed materials (GKL, GVL, cement board, OSB on a frame) by the clad
 * area × sheet mass × layers + frame per m².
 */
import { csgFrame, csgPolyArea, csgSubtract, csgUnion, prismSolid, solidBBox, solidVolume } from '../../../core/csg.js';
import { S, ensureLayer, view } from '../../../core/document.js';
import { TFONT, ctx } from '../../../core/env.js';
import { P, fmtNum, inPoly } from '../../../core/geom.js';
import { MB } from '../../../core/mesh.js';
import { XT } from '../../../core/xt.js';
import { cR, esc, xGroups } from '../../uikit/index.js';
import { hexA, w2s } from '../../view2d/index.js';
import { meshGroup } from '../../view3d/index.js';
import { SH_W, packSheets } from '../walls/gkl-sheets.js';
import { WALL_FLOOR_REACH, floorBodyCut } from '../walls/wall-floor-cut.js';
import { wallInfo } from '../walls/walls.js';

/* ---------- materials ---------- */
/** Body materials. kind 'solid': density kg/m³; kind 'frame': sheathing on a frame (kg/m² per layer, frame kg/m²). */
export const SMAT = {
  gklf: { n: 'Каркас + ГКЛ (короб)', kind: 'frame', sheet: 'ГКЛ 12,5', kgm2: 8.5, frame: 1.6, col: '#ecebe5', ly: 2 },
  gklvf: {
    n: 'Каркас + ГКЛВ (влагостойкий)',
    kind: 'frame',
    sheet: 'ГКЛВ 12,5',
    kgm2: 9,
    frame: 1.6,
    col: '#dfe9e4',
    ly: 2
  },
  gvlf: { n: 'Каркас + ГВЛ 12,5', kind: 'frame', sheet: 'ГВЛ 12,5', kgm2: 15, frame: 1.6, col: '#e9e4da', ly: 2 },
  aquaf: {
    n: 'Каркас + аквапанель 12,5',
    kind: 'frame',
    sheet: 'Аквапанель 12,5',
    kgm2: 15,
    frame: 1.8,
    col: '#d5d6d2',
    ly: 1
  },
  osbf: {
    n: 'Деревянный каркас + ОСБ 12',
    kind: 'frame',
    sheet: 'ОСБ-3 12',
    kgm2: 7.5,
    frame: 3.2,
    col: '#d2b07a',
    ly: 1
  },
  aer: { n: 'Газобетон D500', kind: 'solid', rho: 500, col: '#dedad2' },
  pgp: { n: 'ПГП гипсовые 80/100', kind: 'solid', rho: 1150, col: '#e9e5dc' },
  brick: { n: 'Кирпич керамический', kind: 'solid', rho: 1800, col: '#b8735a' },
  conc: { n: 'Бетон / железобетон', kind: 'solid', rho: 2400, col: '#9a9ea4' },
  xps: { n: 'Экструдированный пенополистирол (XPS)', kind: 'solid', rho: 35, col: '#a9cbe0' },
  wood: { n: 'Массив дерева (сосна)', kind: 'solid', rho: 500, col: '#c99a5b' },
  oak: { n: 'Массив дуба', kind: 'solid', rho: 700, col: '#a77b4f' },
  ply: { n: 'Фанера', kind: 'solid', rho: 650, col: '#d8b98a' },
  mdf: { n: 'МДФ', kind: 'solid', rho: 750, col: '#cfc6b8' },
  ldsp: { n: 'ЛДСП', kind: 'solid', rho: 650, col: '#e6e2da' },
  stone: { n: 'Натуральный камень (мрамор)', kind: 'solid', rho: 2700, col: '#ebe8e2' },
  quartz: { n: 'Кварцевый агломерат', kind: 'solid', rho: 2400, col: '#e4e1db' },
  acryl: { n: 'Акриловый камень', kind: 'solid', rho: 1700, col: '#f3f2ee' },
  steel: { n: 'Сталь', kind: 'solid', rho: 7850, col: '#8d98a4' },
  glass: { n: 'Стекло', kind: 'solid', rho: 2500, col: '#bfe0ee' }
};
/** Inserts (reinforcement inside a body). */
export const SINS = {
  wood: 'Брус / доска (закладная)',
  ply: 'Фанера 18–21 мм (закладная)',
  osb: 'ОСБ 15–18 мм (закладная)',
  steel: 'Стальной профиль / уголок (закладная)',
  ua: 'Профиль ПУ 2 мм (усиление каркаса)'
};
const SINS_RHO = { wood: 500, ply: 650, osb: 650, steel: 7850, ua: 7850 };
/** Finishes applied to faces. kgm2 — mass per m² including adhesive. */
export const SFIN = {
  none: { n: 'Без отделки', col: null, kgm2: 0 },
  paint: { n: 'Шпаклёвка + покраска', col: '#ecebe5', kgm2: 1.2 },
  plaster: { n: 'Декоративная штукатурка / микроцемент', col: '#d9d3c8', kgm2: 3 },
  tile: { n: 'Плитка / керамогранит', col: '#e8e5df', kgm2: 26, grid: true },
  panel: { n: 'Панели (МДФ / шпон / рейка)', col: '#b98e62', kgm2: 8, grid: true },
  stone: { n: 'Камень / кварц (облицовка)', col: '#ebe8e2', kgm2: 52, grid: true },
  mirror: { n: 'Зеркало', col: '#cfe3ee', kgm2: 12 },
  hidden: { n: 'Примыкание (без отделки, не видно)', col: null, kgm2: 0 }
};
/** Electrical points on faces. */
export const SPTS = {
  sock: 'Розетка',
  sw: 'Выключатель',
  light: 'Вывод под светильник',
  led: 'Вывод под LED-ленту 24 В',
  tv: 'Вывод ТВ / слаботочка'
};

/* ---------- evaluation ---------- */
const EV = new Map();
/** The body as parts by material: { parts: [{ mat, P (polygons), ins }], faces: Map key → face }. Cached. */
export function solidEval(e) {
  const key = JSON.stringify([e.feats, e.fin, e.mat]);
  const c = EV.get(e.id);
  if (c && c.key === key) return c.r;
  const groups = new Map(); // mat → polygons
  const ins = [];
  for (const f of e.feats || []) {
    if (f.off) continue;
    let solid = prismSolid(f.F, f.pts, f.t0, f.t1, 'f' + f.id);
    for (const h of f.holes || []) solid = csgSubtract(solid, prismSolid(f.F, h, f.t0 - 1, f.t1 + 1, 'f' + f.id + 'h'));
    if (!solid.length) continue;
    if (f.op === 'add') {
      const m = f.mat || e.mat || 'gklf';
      for (const [k, g] of groups) if (k !== m) groups.set(k, csgSubtract(g, solid));
      groups.set(m, csgUnion(groups.get(m) || [], solid));
    } else if (f.op === 'cut') {
      for (const [k, g] of groups) groups.set(k, csgSubtract(g, solid));
    } else if (f.op === 'ins') ins.push({ f, P: solid });
  }
  // inserts stay inside the parts they reinforce
  const parts = [...groups].filter(([, g]) => g.length).map(([mat, P_]) => ({ mat, P: P_, ins: false }));
  for (const i of ins) {
    let Pi = i.P;
    const all = parts.reduce((a, p) => csgUnion(a, p.P), []);
    if (all.length) Pi = csgSubtract(Pi, csgSubtract(Pi, all)); // ∩ body
    if (Pi.length) parts.push({ mat: i.f.mat || 'wood', P: Pi, ins: true, f: i.f });
  }
  const faces = new Map();
  for (const p of parts) {
    if (p.ins) continue;
    for (const q of p.P) {
      const k = p.mat + '|' + q.s;
      let F = faces.get(k);
      if (!F) faces.set(k, (F = { key: k, tag: q.s, mat: p.mat, n: q.pl.n, w: q.pl.w, polys: [], area: 0 }));
      F.polys.push(q);
      F.area += csgPolyArea(q);
    }
  }
  const r = { parts, faces, bb: solidBBox(parts.flatMap(p => p.P)) };
  EV.set(e.id, { key, r });
  return r;
}
/** Is a point inside a polygon solid (ray casting along +x with a tiny skew)? */
function insideSolid(Pp, q) {
  const d = [1, 1e-3, 2e-3];
  let hits = 0;
  for (const p of Pp) {
    const n = p.pl.n,
      den = n[0] * d[0] + n[1] * d[1] + n[2] * d[2];
    if (Math.abs(den) < 1e-12) continue;
    const t = (p.pl.w - (n[0] * q[0] + n[1] * q[1] + n[2] * q[2])) / den;
    if (t <= 0) continue;
    const x = [q[0] + d[0] * t, q[1] + d[1] * t, q[2] + d[2] * t];
    if (pointInPoly3(p, x)) hits++;
  }
  return hits % 2 === 1;
}
function pointInPoly3(p, x) {
  const F = csgFrame(p.pl.n, p.v[0]);
  const to = q => {
    const r = [q[0] - F.o[0], q[1] - F.o[1], q[2] - F.o[2]];
    return [r[0] * F.u[0] + r[1] * F.u[1] + r[2] * F.u[2], r[0] * F.v[0] + r[1] * F.v[1] + r[2] * F.v[2]];
  };
  const pts = p.v.map(to),
    c = to(x);
  let ins = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i],
      b = pts[j];
    if (a[1] > c[1] !== b[1] > c[1] && c[0] < ((b[0] - a[0]) * (c[1] - a[1])) / (b[1] - a[1]) + a[0]) ins = !ins;
  }
  return ins;
}
/** Logical faces with their state: against a wall / floor / ceiling / another part (not finished, not clad). */
export function solidFaces(e) {
  const R = solidEval(e);
  const out = [];
  const walls = S.ents.filter(w => w.type === 'wall');
  const ceil = S.ceil || 2700;
  for (const F of R.faces.values()) {
    const big = F.polys.reduce((a, q) => (csgPolyArea(q) > csgPolyArea(a) ? q : a), F.polys[0]);
    const c = big.v.reduce((a, q) => [a[0] + q[0], a[1] + q[1], a[2] + q[2]], [0, 0, 0]).map(x => x / big.v.length);
    const o = [c[0] + F.n[0] * 15, c[1] + F.n[1] * 15, c[2] + F.n[2] * 15];
    let contact = null;
    if (F.n[2] < -0.9 && c[2] < 5) contact = 'пол';
    else if (F.n[2] > 0.9 && c[2] > ceil - 5) contact = 'потолок';
    else if (
      Math.abs(F.n[2]) < 0.2 &&
      walls.some(w => o[2] >= (w.z || 0) && o[2] <= (w.z || 0) + w.h && inPoly(P(o[0], o[1]), wallInfo(w).poly))
    )
      contact = 'стена';
    else
      for (const p of R.parts)
        if (!p.ins && p.mat !== F.mat && insideSolid(p.P, o)) contact = SMAT[p.mat] ? SMAT[p.mat].n : 'тело';
    const fin = (e.fin || {})[F.tag] || null;
    out.push({ ...F, c, contact, fin: fin || { k: contact ? 'hidden' : solidDefFin(F.mat) } });
  }
  return out;
}
const solidDefFin = mat =>
  SMAT[mat] && SMAT[mat].kind === 'frame'
    ? 'paint'
    : ['stone', 'quartz', 'acryl', 'glass', 'steel', 'oak', 'wood', 'ldsp', 'mdf'].includes(mat)
      ? 'none'
      : 'paint';

/* ---------- face frame, unfold and layout ---------- */
/** 2D frame of a face: u horizontal (or x for horizontal faces), v up / y. */
function faceFrame(F) {
  return csgFrame(F.n, F.polys[0].v[0]);
}
/** Face polygons in 2D (face frame), bbox in the frame. */
export function face2D(F) {
  const Fr = faceFrame(F);
  const to = q => {
    const r = [q[0] - Fr.o[0], q[1] - Fr.o[1], q[2] - Fr.o[2]];
    return [r[0] * Fr.u[0] + r[1] * Fr.u[1] + r[2] * Fr.u[2], r[0] * Fr.v[0] + r[1] * Fr.v[1] + r[2] * Fr.v[2]];
  };
  const polys = F.polys.map(p => p.v.map(to));
  const xs = polys.flat().map(p => p[0]),
    ys = polys.flat().map(p => p[1]);
  return { Fr, to, polys, bb: { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) } };
}
/** Area of the part of convex polygon (2D) inside an axis-aligned rect. */
function clipArea(poly, x0, y0, x1, y1) {
  let out = poly;
  for (const [k, v, g] of [
    [0, x0, true],
    [0, x1, false],
    [1, y0, true],
    [1, y1, false]
  ]) {
    const inp = out;
    out = [];
    const ins = p => (g ? p[k] >= v : p[k] <= v);
    for (let i = 0; i < inp.length; i++) {
      const a = inp[i],
        b = inp[(i + 1) % inp.length];
      if (ins(a)) out.push(a);
      if (ins(a) !== ins(b)) {
        const t = (v - a[k]) / (b[k] - a[k]);
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
    if (out.length < 3) return 0;
  }
  let A = 0;
  for (let i = 0; i < out.length; i++)
    A += out[i][0] * out[(i + 1) % out.length][1] - out[(i + 1) % out.length][0] * out[i][1];
  return Math.abs(A) / 2;
}
/**
 * Layout of a face: sheets (framed materials) or tiles / panels (finish): cells of the grid with the covered area.
 * Returns { cells: [{x0,y0,x1,y1,f}], full, cut, n, w, h, joint }.
 */
export function faceLayout(e, F, kind) {
  const D = face2D(F);
  let w, h, joint, x0, y0;
  if (kind === 'sheet') {
    w = SH_W;
    h = 2500;
    joint = 0;
    x0 = D.bb.x0;
    y0 = D.bb.y0;
  } else {
    const f = F.fin || {};
    w = +f.tw || (f.k === 'panel' ? 200 : 600);
    h = +f.th || (f.k === 'panel' ? 2800 : 1200);
    joint = f.k === 'tile' ? +f.j || 2 : f.k === 'stone' ? 1 : 0;
    // start: centre of the face (symmetric layout) or from the bottom-left corner
    const cx = (D.bb.x0 + D.bb.x1) / 2;
    x0 =
      f.start === 'corner'
        ? D.bb.x0
        : cx - (Math.ceil((cx - D.bb.x0) / (w + joint)) * (w + joint) - (f.start === 'joint' ? 0 : (w + joint) / 2));
    y0 = D.bb.y0;
  }
  const cells = [];
  let full = 0,
    cut = 0;
  for (let x = x0; x < D.bb.x1 - 0.5; x += w + joint)
    for (let y = y0; y < D.bb.y1 - 0.5; y += h + joint) {
      const A = D.polys.reduce((a, p) => a + clipArea(p, x, y, x + w, y + h), 0);
      if (A < 1) continue;
      const f = A / (w * h);
      cells.push({
        x0: x,
        y0: y,
        x1: x + w,
        y1: y + h,
        f,
        cw: Math.min(x + w, D.bb.x1) - Math.max(x, D.bb.x0),
        ch: Math.min(y + h, D.bb.y1) - Math.max(y, D.bb.y0)
      });
      if (f > 0.98) full++;
      else cut++;
    }
  return { D, cells, full, cut, n: full + cut, w, h, joint };
}

/* ---------- quantities and mass ---------- */
/** All quantities of the body: per part, finishes, points, totals. */
export function solidCalc(e) {
  const R = solidEval(e);
  const faces = solidFaces(e);
  const parts = [];
  let mass = 0;
  for (const p of R.parts) {
    const M = SMAT[p.mat] || SMAT.gklf;
    const V = solidVolume(p.P) / 1e9;
    const r = { mat: p.mat, n: p.ins ? SINS[p.mat] || M.n : M.n, V, ins: p.ins, kg: 0 };
    if (p.ins) r.kg = V * (SINS_RHO[p.mat] || 600);
    else if (M.kind === 'solid') r.kg = V * M.rho;
    else {
      // framed: sheathing on every visible face, frame per m², sheets by layout
      const fs = faces.filter(f => f.mat === p.mat && !f.contact);
      const A = fs.reduce((a, f) => a + f.area, 0) / 1e6;
      const ly = +e.ly || M.ly;
      // all pieces of all faces are packed together (offcuts of one face cover another)
      const pieces = [];
      for (const f of fs) for (const c of faceLayout(e, f, 'sheet').cells) pieces.push({ w: c.cw, h: c.ch });
      const sheets = packSheets(pieces, 2500) * ly;
      const FR = solidFrame(e, p.mat, fs);
      Object.assign(r, { A, ly, sheets, frameM: FR.total / 1000, frame: FR, kg: A * (M.kgm2 * ly + M.frame) });
    }
    mass += r.kg;
    parts.push(r);
  }
  const fins = new Map();
  for (const f of faces) {
    const k = f.fin.k;
    if (!k || k === 'none' || k === 'hidden') continue;
    const S_ = SFIN[k] || SFIN.paint;
    const key = k + (S_.grid ? `|${f.fin.tw || ''}x${f.fin.th || ''}` : '');
    const g = fins.get(key) || { k, n: S_.n, A: 0, kg: 0, pcs: 0, cut: 0, tw: f.fin.tw, th: f.fin.th, col: f.fin.col };
    g.A += f.area / 1e6;
    g.kg += (f.area / 1e6) * S_.kgm2;
    if (S_.grid) {
      const L = faceLayout(e, f, 'fin');
      g.pcs += L.n;
      g.cut += L.cut;
    }
    fins.set(key, g);
    mass += (f.area / 1e6) * S_.kgm2;
  }
  return { parts, fins: [...fins.values()], faces, mass, points: e.pts || [], bb: R.bb, miter: solidMiter(faces) };
}
/**
 * 45° mitre of tiles / stone on the outer edges of a body: the length of the convex edges where two faces with a
 * tile finish meet (e.g. the corners of a bath niche box, an installation box). Faces may be split into several
 * polygons by the CSG — edges are matched by collinear overlap. mm.
 */
function solidMiter(faces) {
  const tiled = f => !f.contact && f.fin && (f.fin.k === 'tile' || f.fin.k === 'stone') && f.fin.miter !== 'off';
  return solidEdgeLen(faces.filter(tiled), true);
}
/** Length of the edges shared by the faces of the list (convexOnly: the outer edges only), mm. */
function solidEdgeLen(T, convexOnly) {
  const edges = f => {
    const out = [];
    for (const q of f.polys) for (let i = 0; i < q.v.length; i++) out.push([q.v[i], q.v[(i + 1) % q.v.length]]);
    return out;
  };
  const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  let L = 0;
  for (let i = 0; i < T.length; i++)
    for (let j = i + 1; j < T.length; j++) {
      const f = T[i],
        g = T[j];
      // an outer (convex) edge: the other face lies behind the plane of this one
      if (Math.abs(dot3(f.n, g.n)) > 0.98) continue;
      if (convexOnly && dot3(sub3(g.c, f.c), f.n) > -1) continue;
      let len = 0;
      for (const [a, b] of edges(f)) {
        const d = sub3(b, a),
          l = Math.hypot(...d);
        if (l < 1) continue;
        const u = d.map(x => x / l);
        for (const [p, q] of edges(g)) {
          // both ends of g's edge on the line of f's edge
          const on = r => {
            const w = sub3(r, a),
              t = dot3(w, u);
            return Math.hypot(w[0] - u[0] * t, w[1] - u[1] * t, w[2] - u[2] * t) < 1 ? t : null;
          };
          const tp = on(p),
            tq = on(q);
          if (tp == null || tq == null) continue;
          len += Math.max(0, Math.min(l, Math.max(tp, tq)) - Math.max(0, Math.min(tp, tq)));
        }
      }
      L += len;
    }
  return L;
}

/* ---------- frame of the framed parts ---------- */
/** Frame systems of a body: runners along the base (walls / floor / ceiling), studs or ribs with a step, profiles
 * on the edges. */
const SFRAME = {
  pp: { n: 'ПП 60×27 + ПН 28×27', stud: 'Профиль ПП 60×27', run: 'Профиль ПН 28×27', len: 3000 },
  ps50: { n: 'ПС 50×50 + ПН 50×40', stud: 'Профиль ПС 50×50', run: 'Профиль ПН 50×40', len: 3000 },
  ps75: { n: 'ПС 75×50 + ПН 75×40', stud: 'Профиль ПС 75×50', run: 'Профиль ПН 75×40', len: 3000 },
  wood: { n: 'Брус 40×50', stud: 'Брус 40×50 (стойки, рёбра)', run: 'Брус 40×50 (по основанию)', len: 3000, wood: true }
};
/** Frame settings of a body: system and step of the studs (OSB — on a wooden frame by default). */
function solidFrameCfg(e, mat) {
  const fr = e.fr || {};
  const prof = SFRAME[fr.prof] ? fr.prof : mat === 'osbf' ? 'wood' : 'pp';
  return { prof, P: SFRAME[prof], step: +fr.step > 100 ? +fr.step : 400 };
}
/**
 * Frame of one framed material of a body: studs on every clad face (vertical faces — vertical studs across the width,
 * horizontal faces — ribs across the shorter side) with the step, profiles on the edges between clad faces, runners
 * where the body meets a wall / the floor / the ceiling or another part. Lengths in mm.
 */
function solidFrame(e, mat, fs) {
  const C = solidFrameCfg(e, mat);
  let studs = 0,
    nStud = 0,
    perim = 0;
  for (const f of fs) {
    const D = face2D(f);
    const w = D.bb.x1 - D.bb.x0,
      h = D.bb.y1 - D.bb.y0;
    for (const q of D.polys)
      for (let i = 0; i < q.length; i++) {
        const a = q[i],
          b = q[(i + 1) % q.length];
        perim += Math.hypot(b[0] - a[0], b[1] - a[1]);
      }
    const vert = Math.abs(f.n[2]) < 0.3;
    const across = vert ? w : Math.max(w, h),
      along = vert ? h : Math.min(w, h);
    const n = Math.max(0, Math.ceil(across / C.step - 1e-6) - 1);
    nStud += n;
    studs += n * along;
  }
  // a face split into several polygons by the CSG has inner seams: they are in the perimeter twice
  const shared = solidEdgeLen(fs, false);
  const base = Math.max(0, perim - 2 * shared - solidSplitLen(fs));
  const outer = solidEdgeLen(fs, true);
  return { ...C, studs, nStud, shared, base, outer, total: studs + shared + base };
}
/** Length of the seams inside faces (one face split into polygons by the CSG), counted twice — as in perimeters. */
function solidSplitLen(fs) {
  let L = 0;
  for (const f of fs) {
    if (f.polys.length < 2) continue;
    const segs = [];
    for (const q of f.polys) for (let i = 0; i < q.v.length; i++) segs.push([q.v[i], q.v[(i + 1) % q.v.length]]);
    for (let i = 0; i < segs.length; i++)
      for (let j = i + 1; j < segs.length; j++) {
        const [a, b] = segs[i],
          [p, q] = segs[j];
        const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
          l = Math.hypot(...d);
        if (l < 1) continue;
        const u = d.map(x => x / l);
        const on = r => {
          const w = [r[0] - a[0], r[1] - a[1], r[2] - a[2]],
            t = w[0] * u[0] + w[1] * u[1] + w[2] * u[2];
          return Math.hypot(w[0] - u[0] * t, w[1] - u[1] * t, w[2] - u[2] * t) < 1 ? t : null;
        };
        const tp = on(p),
          tq = on(q);
        if (tp == null || tq == null) continue;
        L += 2 * Math.max(0, Math.min(l, Math.max(tp, tq)) - Math.max(0, Math.min(tp, tq)));
      }
  }
  return L;
}

/* ---------- element type ---------- */
/** Plan outline polygons: projections of the faces looking up (tops) and the vertical faces (edges). */
function planPolys(e) {
  const R = solidEval(e);
  const tops = [],
    sides = [];
  for (const p of R.parts) {
    if (p.ins) continue;
    for (const q of p.P) {
      const pr = q.v.map(v => P(v[0], v[1]));
      if (q.pl.n[2] > 0.05) tops.push(pr);
      else if (Math.abs(q.pl.n[2]) <= 0.05) sides.push(pr);
    }
  }
  return { tops, sides };
}
function solidMaterialsName(e) {
  const R = solidEval(e);
  return [...new Set(R.parts.filter(p => !p.ins).map(p => (SMAT[p.mat] || {}).n))].join(' + ');
}
/** What a solid cuts out of the floor: the bottom faces of its parts that rest on the floor (no higher than WALL_FLOOR_REACH). */
function solidFloorCut(e, where) {
  if (where !== 'floor') return null;
  const polys = [];
  for (const p of solidEval(e).parts) {
    if (p.ins) continue;
    for (const q of p.P)
      if (q.pl.n[2] < -0.05 && q.v.every(v => v[2] <= WALL_FLOOR_REACH) && q.v.length > 2)
        polys.push(q.v.map(v => P(v[0], v[1])));
  }
  return polys.length ? floorBodyCut(polys) : null;
}
XT.solid = {
  layer: 'Конструкции',
  /** A solid has the property «Чистовой пол под элементом» (off by default): its footprint cuts the finish of the floor only. */
  floorFin: () => ({ def: false }),
  floorFinFoot: true,
  /** The footprint of the solid on the floor. */
  cut: solidFloorCut,
  prims: e => {
    const out = [];
    for (const s of planPolys(e).sides)
      for (let i = 0; i < s.length; i++) {
        const a = s[i],
          b = s[(i + 1) % s.length];
        if (Math.hypot(a.x - b.x, a.y - b.y) > 1) out.push({ t: 's', a, b });
      }
    return out.slice(0, 400);
  },
  dist: e => null,
  keys: e => {
    const R = solidEval(e);
    const seen = new Set(),
      out = [];
    for (const p of R.parts)
      for (const q of p.P)
        for (const v of q.v) {
          const k = Math.round(v[0]) + ',' + Math.round(v[1]);
          if (seen.has(k)) continue;
          seen.add(k);
          out.push({ p: P(v[0], v[1]), k: 'end' });
        }
    return out.slice(0, 200);
  },
  sample: e => {
    const b = solidEval(e).bb;
    if (!b || !Number.isFinite(b.mn[0]) || !Number.isFinite(b.mx[0])) return [];
    return [P(b.mn[0], b.mn[1]), P(b.mx[0], b.mn[1]), P(b.mx[0], b.mx[1]), P(b.mn[0], b.mx[1])];
  },
  inside: (e, p) => planPolys(e).tops.some(t => inPoly(p, t)),
  map: (n, e, f) => {
    const m3 = q => {
      const r = f(P(q[0], q[1]));
      return [r.x, r.y, q[2]];
    };
    const dir = (o, d) => {
      const a = f(P(o[0], o[1])),
        b = f(P(o[0] + d[0], o[1] + d[1]));
      return [b.x - a.x, b.y - a.y, d[2]];
    };
    n.feats = e.feats.map(ft => ({
      ...ft,
      F: { o: m3(ft.F.o), u: dir(ft.F.o, ft.F.u), v: dir(ft.F.o, ft.F.v), n: dir(ft.F.o, ft.F.n) }
    }));
    n.pts = (e.pts || []).map(p => ({ ...p, p: m3(p.p), n: dir(p.p, p.n) }));
    n.dims = (e.dims || []).map(d => ({ ...d, a: m3(d.a), b: m3(d.b), off: dir(d.a, d.off) }));
  },
  grips: (e, set) => {
    const b = solidEval(e).bb;
    if (!b || !Number.isFinite(b.mn[0])) return [];
    const c = P((b.mn[0] + b.mx[0]) / 2, (b.mn[1] + b.mx[1]) / 2);
    return [
      {
        p: c,
        apply: set((n, p) => {
          const dx = p.x - c.x,
            dy = p.y - c.y;
          XT.solid.map(n, e, q => P(q.x + dx, q.y + dy));
        })
      }
    ];
  },
  draw(e, color, o, ghost, col) {
    const { tops, sides } = planPolys(e);
    ctx.save();
    if (!ghost)
      for (const t of tops) {
        ctx.beginPath();
        t.forEach((p, i) => {
          const s = w2s(p);
          i ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y);
        });
        ctx.closePath();
        ctx.fillStyle = hexA(col, 0.07);
        ctx.fill();
      }
    ctx.strokeStyle = col;
    ctx.lineWidth = o.hover ? 2 : 1.2;
    for (const s of sides) {
      ctx.beginPath();
      s.forEach((p, i) => {
        const q = w2s(p);
        i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y);
      });
      ctx.stroke();
    }
    if (!ghost) {
      const b = solidEval(e).bb;
      if ((b.mx[0] - b.mn[0]) * view.k > 60) {
        const s = w2s(P(b.mn[0], b.mx[1]));
        ctx.font = `10px ${TFONT}`;
        ctx.fillStyle = col;
        ctx.textAlign = 'left';
        ctx.fillText(`${e.name || 'Тело'} · ${Math.round(solidCalc(e).mass)} кг`, s.x + 4, s.y - 6);
      }
    }
    ctx.restore();
  },
  k3: e => JSON.stringify([e.feats, e.fin, e.pts, e.mat]),
  build3(e) {
    return meshGroup(solidMeshes(e, false), { edges: true });
  },
  parts3(e) {
    return meshGroup(solidMeshes(e, true), { edges: true });
  },
  group: e => `${e.name || 'Тело'} (${solidMaterialsName(e)})`,
  panel(e) {
    const Q = solidCalc(e);
    const rows = Q.parts.map(p => [
      p.ins ? '↳ ' + p.n : p.n,
      `${p.A != null ? fmtNum(p.A, 2) + ' м² · ' : ''}${fmtNum(p.V, 3)} м³ · ${Math.round(p.kg)} кг`,
      'r'
    ]);
    return (
      xGroups(e, [
        [
          'Тело',
          `${Math.round(Q.mass)} кг`,
          [
            ['Название', 'name', 't'],
            ['Материал новых объёмов', 'mat', 's', Object.entries(SMAT).map(([k, v]) => [k, v.n])],
            ['Слоёв обшивки (каркас)', 'ly', 'n'],
            ['Каркас', 'fr.prof', 's', Object.entries(SFRAME).map(([k, v]) => [k, v.n])],
            [
              'Шаг стоек, мм',
              'fr.step',
              's',
              [
                [400, '400'],
                [600, '600'],
                [300, '300']
              ]
            ],
            ...Q.parts
              .filter(p => p.frame)
              .map(p => [
                'Каркас: ' + p.frame.P.n,
                `${fmtNum(p.frame.total / 1000, 1)} м · стоек ${p.frame.nStud} · по основанию ${fmtNum(p.frame.base / 1000, 1)} м`,
                'r'
              ]),
            ...rows,
            ...Q.fins.map(f => [
              f.n + (f.tw ? ` ${f.tw}×${f.th}` : ''),
              `${fmtNum(f.A, 2)} м²${f.pcs ? ' · ' + f.pcs + ' шт' : ''}`,
              'r'
            ]),
            ['Масса конструкции и отделки', `${Math.round(Q.mass)} кг`, 'r']
          ]
        ]
      ]) + `<dt></dt><dd><button class="btn" data-solid-edit="${esc(e.id)}">Открыть редактор тела…</button></dd>`
    );
  },
  onSet(e, p) {
    EV.delete(e.id);
  },
  spec(e, put) {
    const Q = solidCalc(e);
    const S_ = 'Тела и короба';
    const row = (k, name, u, v, dec = 2) =>
      v > 0 &&
      put(S_, k, { name, u }, r => {
        r.q = Math.round((r.q + v) * 10 ** dec) / 10 ** dec;
        r.ids.push(e.id);
      });
    for (const p of Q.parts) {
      const M = SMAT[p.mat] || {};
      if (p.ins) row('sins' + p.mat, `Закладная: ${p.n}`, 'м³', p.V, 3);
      else if (M.kind === 'frame') {
        row('ssh' + p.mat, `${M.sheet} — листы 1200×2500 по раскладке (${M.n})`, 'шт', p.sheets, 0);
        const FR = p.frame;
        const pcs = L => Math.ceil((L * 1.1) / FR.P.len);
        const ln = L => `${(L / 1000).toFixed(1).replace('.', ',')} м`;
        row(
          'sfs' + FR.prof,
          `${FR.P.stud}, L = 3 м — стойки/рёбра шаг ${FR.step} и рёбра тела (${ln(FR.studs + FR.shared)})`,
          'шт',
          pcs(FR.studs + FR.shared),
          0
        );
        row(
          'sfb' + FR.prof,
          `${FR.P.run}, L = 3 м — по основанию: стена / пол / потолок (${ln(FR.base)})`,
          'шт',
          pcs(FR.base),
          0
        );
        if (!FR.P.wood) {
          row('sfc', 'Соединитель профилей / прямой подвес (по 2 на стойку)', 'шт', FR.nStud * 2, 0);
          row(
            'sfl',
            'Саморезы LN 9 (металл — металл: 4 на стойку, 1 на 0,5 м ребра)',
            'шт',
            FR.nStud * 4 + Math.ceil(FR.shared / 500),
            0
          );
          row('sfd', 'Дюбель-гвоздь 6×40 (крепление к основанию, шаг 500)', 'шт', Math.ceil(FR.base / 500) + 2, 0);
          row('sft', 'Лента уплотнительная под профиль по основанию', 'м', FR.base / 1000, 1);
        } else row('sfd', 'Крепёж бруса к основанию (анкер / саморез, шаг 500)', 'шт', Math.ceil(FR.base / 500) + 2, 0);
        if (FR.outer > 1) row('sfu', 'Уголок перфорированный ПУ 31×31 на наружные рёбра', 'м', FR.outer / 1000, 1);
        row('sscr' + p.mat, 'Саморезы для обшивки (≈ 30 шт/м² на слой)', 'шт', Math.ceil(p.A * p.ly * 30), 0);
      } else row('svol' + p.mat, `${M.n} — объём тела`, 'м³', p.V, 3);
    }
    for (const f of Q.fins) {
      row('sfin' + f.k + (f.tw || ''), `${SFIN[f.k].n}${f.tw ? ' ' + f.tw + '×' + f.th : ''}`, 'м²', f.A, 2);
      if (f.pcs)
        row(
          'sfinp' + f.k + (f.tw || ''),
          `${SFIN[f.k].n}${f.tw ? ' ' + f.tw + '×' + f.th : ''} — штук (из них подрезка ${f.cut})`,
          'шт',
          f.pcs,
          0
        );
      if (f.k === 'tile') row('sglue', 'Клей плиточный (≈ 5 кг/м²)', 'кг', f.A * 5, 1);
    }
    row('smit', 'Запил плитки / камня под 45° на наружных рёбрах тел', 'м', Q.miter / 1000, 2);
    for (const p of Q.points)
      row('spt' + p.kind, `${SPTS[p.kind] || p.kind} в теле (подрозетник для полых стен / в массиве)`, 'шт', 1, 0);
    row('smass', `Масса: ${e.name || 'тело'} (конструкция + отделка)`, 'кг', Q.mass, 0);
  }
};
/** Meshes of a body: faces coloured by finish; parts view adds inserts and frame lines. */
function solidMeshes(e, parts) {
  const mb = MB();
  const faces = solidFaces(e);
  for (const f of faces) {
    const M = SMAT[f.mat] || SMAT.gklf;
    const fin = SFIN[f.fin.k];
    const col = f.fin.col || (fin && fin.col) || M.col;
    mb.tag(`${M.n}${fin && fin.col ? ' · ' + fin.n : ''}`);
    for (const q of f.polys) for (let i = 1; i + 1 < q.v.length; i++) mb.tri3(col, q.v[0], q.v[i], q.v[i + 1]);
  }
  if (parts) {
    for (const p of solidEval(e).parts)
      if (p.ins) {
        mb.tag(`Закладная: ${SINS[p.mat] || p.mat}`);
        for (const q of p.P) for (let i = 1; i + 1 < q.v.length; i++) mb.tri3('#c98f4e', q.v[0], q.v[i], q.v[i + 1]);
      }
  }
  for (const pt of e.pts || []) {
    mb.tag(SPTS[pt.kind] || 'Точка');
    const F = csgFrame(pt.n, pt.p);
    const s = pt.kind === 'light' || pt.kind === 'led' ? 40 : 43;
    const c = (x, y, t) => [
      pt.p[0] + F.u[0] * x + F.v[0] * y + F.n[0] * t,
      pt.p[1] + F.u[1] * x + F.v[1] * y + F.n[1] * t,
      pt.p[2] + F.u[2] * x + F.v[2] * y + F.n[2] * t
    ];
    const sq = t => [c(-s, -s, t), c(s, -s, t), c(s, s, t), c(-s, s, t)];
    const a = sq(0.5),
      b = sq(9);
    const col = pt.kind === 'led' ? '#f0b44c' : '#f4f5f6';
    mb.tri3(col, b[0], b[1], b[2]);
    mb.tri3(col, b[0], b[2], b[3]);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      mb.tri3('#d5d8dc', a[i], a[j], b[j]);
      mb.tri3('#d5d8dc', a[i], b[j], b[i]);
    }
  }
  return mb.meshes();
}
/** New body from a plan polygon: one 'add' feature from z0 to z1. */
export function newSolid(pts2, z0, z1, mat = 'gklf', name = 'Тело') {
  return {
    type: 'solid',
    name,
    mat,
    ly: 2,
    nextF: 2,
    feats: [
      {
        id: 1,
        op: 'add',
        F: { o: [0, 0, z0], u: [1, 0, 0], v: [0, 1, 0], n: [0, 0, 1] },
        pts: pts2.map(p => [p.x, p.y]),
        t0: 0,
        t1: z1 - z0,
        mat
      }
    ],
    fin: {},
    pts: [],
    dims: [],
    layer: ensureLayer('Конструкции')
  };
}
/** Adds a feature (push/pull result) and returns it. */
export function addFeature(e, f) {
  e.nextF = Math.max(e.nextF || 1, ...e.feats.map(x => x.id + 1));
  const ft = { id: e.nextF++, ...f };
  e.feats.push(ft);
  EV.delete(e.id);
  return ft;
}
export function solidTouch(e) {
  EV.delete(e.id);
}
/** Summary for tests / panels. */
function solidInfo(e) {
  const Q = solidCalc(e);
  return {
    mass: Q.mass,
    parts: Q.parts.map(p => ({ mat: p.mat, V: p.V, kg: p.kg, A: p.A, sheets: p.sheets })),
    faces: Q.faces.length,
    cR
  };
}
