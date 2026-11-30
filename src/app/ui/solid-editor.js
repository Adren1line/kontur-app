import {
  SFIN,
  SINS,
  SMAT,
  SPTS,
  addFeature,
  face2D,
  faceLayout,
  solidCalc,
  solidEval,
  solidFaces,
  solidTouch,
} from '../blocks/building/structure/solid-body.js';
import { byId, wallInfo } from '../blocks/building/walls/walls.js';
import { mf3GL } from '../blocks/plumbing/manifold-3d.js';
import { esc } from '../blocks/uikit/dom.js';
import { log } from '../blocks/uikit/messages.js';
import { openWindow } from '../blocks/uikit/window.js';
import { csgFrame, prismSolid } from '../core/csg.js';
import { safeCol } from '../core/doc-sanitize.js';
import { S } from '../core/document.js';
import { $ } from '../core/env.js';
import { fmt } from '../core/geom.js';
import { changed, pushUndo, undo } from '../core/history.js';
import { query } from '../core/query.js';

/**
 * ui/solid-editor.js
 *
 * Editor of solid bodies («Тело»), modelled on SketchUp:
 *   - draw on any face (or on the floor / a wall around the body): rectangle, line (polygon), circle;
 *   - Push/Pull: a sketch or a whole face — outwards adds material, inwards cuts (niche, recess, through hole);
 *   - inferences: vertices, edge midpoints, points on edges, face centre, axis locks along the face axes (red / green),
 *     typed values in the measurements box (600;400 — rectangle, 150 / −80 — push/pull distance, 300 — radius);
 *   - materials of parts, finishes of faces (paint, tiles, panels, stone…), inserts (reinforcement), electrical points;
 *   - views: perspective, isometry, front / back / left / right / top (parallel), and the unfold of all faces with
 *     sheet / tile layout; dimensions can be placed in every view and on the unfold; export of the view to SVG.
 * Renderer: own WebGL (shader of blocks/plumbing/manifold-3d), CPU picking against the CSG polygons.
 */











/* ---------- small linear algebra ---------- */
const sv3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  nrm: a => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  }
};
function sm4mul(a, b) {
  const o = new Array(16).fill(0);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k];
  return o;
}
function sm4persp(fov, asp, n, f) {
  const t = 1 / Math.tan(fov / 2);
  return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0];
}
function sm4ortho(w, h, n, f) {
  return [2 / w, 0, 0, 0, 0, 2 / h, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1];
}
function sm4look(eye, t, up) {
  const z = sv3.nrm(sv3.sub(eye, t)),
    x = sv3.nrm(sv3.cross(up, z)),
    y = sv3.cross(z, x);
  return [
    x[0],
    y[0],
    z[0],
    0,
    x[1],
    y[1],
    z[1],
    0,
    x[2],
    y[2],
    z[2],
    0,
    -sv3.dot(x, eye),
    -sv3.dot(y, eye),
    -sv3.dot(z, eye),
    1
  ];
}
function sm4inv(m) {
  const inv = new Array(16);
  inv[0] =
    m[5] * m[10] * m[15] -
    m[5] * m[11] * m[14] -
    m[9] * m[6] * m[15] +
    m[9] * m[7] * m[14] +
    m[13] * m[6] * m[11] -
    m[13] * m[7] * m[10];
  inv[4] =
    -m[4] * m[10] * m[15] +
    m[4] * m[11] * m[14] +
    m[8] * m[6] * m[15] -
    m[8] * m[7] * m[14] -
    m[12] * m[6] * m[11] +
    m[12] * m[7] * m[10];
  inv[8] =
    m[4] * m[9] * m[15] -
    m[4] * m[11] * m[13] -
    m[8] * m[5] * m[15] +
    m[8] * m[7] * m[13] +
    m[12] * m[5] * m[11] -
    m[12] * m[7] * m[9];
  inv[12] =
    -m[4] * m[9] * m[14] +
    m[4] * m[10] * m[13] +
    m[8] * m[5] * m[14] -
    m[8] * m[6] * m[13] -
    m[12] * m[5] * m[10] +
    m[12] * m[6] * m[9];
  inv[1] =
    -m[1] * m[10] * m[15] +
    m[1] * m[11] * m[14] +
    m[9] * m[2] * m[15] -
    m[9] * m[3] * m[14] -
    m[13] * m[2] * m[11] +
    m[13] * m[3] * m[10];
  inv[5] =
    m[0] * m[10] * m[15] -
    m[0] * m[11] * m[14] -
    m[8] * m[2] * m[15] +
    m[8] * m[3] * m[14] +
    m[12] * m[2] * m[11] -
    m[12] * m[3] * m[10];
  inv[9] =
    -m[0] * m[9] * m[15] +
    m[0] * m[11] * m[13] +
    m[8] * m[1] * m[15] -
    m[8] * m[3] * m[13] -
    m[12] * m[1] * m[11] +
    m[12] * m[3] * m[9];
  inv[13] =
    m[0] * m[9] * m[14] -
    m[0] * m[10] * m[13] -
    m[8] * m[1] * m[14] +
    m[8] * m[2] * m[13] +
    m[12] * m[1] * m[10] -
    m[12] * m[2] * m[9];
  inv[2] =
    m[1] * m[6] * m[15] -
    m[1] * m[7] * m[14] -
    m[5] * m[2] * m[15] +
    m[5] * m[3] * m[14] +
    m[13] * m[2] * m[7] -
    m[13] * m[3] * m[6];
  inv[6] =
    -m[0] * m[6] * m[15] +
    m[0] * m[7] * m[14] +
    m[4] * m[2] * m[15] -
    m[4] * m[3] * m[14] -
    m[12] * m[2] * m[7] +
    m[12] * m[3] * m[6];
  inv[10] =
    m[0] * m[5] * m[15] -
    m[0] * m[7] * m[13] -
    m[4] * m[1] * m[15] +
    m[4] * m[3] * m[13] +
    m[12] * m[1] * m[7] -
    m[12] * m[3] * m[5];
  inv[14] =
    -m[0] * m[5] * m[14] +
    m[0] * m[6] * m[13] +
    m[4] * m[1] * m[14] -
    m[4] * m[2] * m[13] -
    m[12] * m[1] * m[6] +
    m[12] * m[2] * m[5];
  inv[3] =
    -m[1] * m[6] * m[11] +
    m[1] * m[7] * m[10] +
    m[5] * m[2] * m[11] -
    m[5] * m[3] * m[10] -
    m[9] * m[2] * m[7] +
    m[9] * m[3] * m[6];
  inv[7] =
    m[0] * m[6] * m[11] -
    m[0] * m[7] * m[10] -
    m[4] * m[2] * m[11] +
    m[4] * m[3] * m[10] +
    m[8] * m[2] * m[7] -
    m[8] * m[3] * m[6];
  inv[11] =
    -m[0] * m[5] * m[11] +
    m[0] * m[7] * m[9] +
    m[4] * m[1] * m[11] -
    m[4] * m[3] * m[9] -
    m[8] * m[1] * m[7] +
    m[8] * m[3] * m[5];
  inv[15] =
    m[0] * m[5] * m[10] -
    m[0] * m[6] * m[9] -
    m[4] * m[1] * m[10] +
    m[4] * m[2] * m[9] +
    m[8] * m[1] * m[6] -
    m[8] * m[2] * m[5];
  let det = m[0] * inv[0] + m[1] * inv[4] + m[2] * inv[8] + m[3] * inv[12];
  det = det ? 1 / det : 0;
  return inv.map(x => x * det);
}
const hexRGB = h => {
  const n = parseInt(String(h).replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/* ---------- editor state ---------- */
const SOL_VIEWS = {
  persp: { n: 'Перспектива', yaw: -0.9, pitch: 0.45, ortho: false },
  iso: { n: 'Изометрия', yaw: -Math.PI / 4, pitch: Math.atan(1 / Math.SQRT2), ortho: true },
  front: { n: 'Спереди', yaw: -Math.PI / 2, pitch: 0, ortho: true },
  back: { n: 'Сзади', yaw: Math.PI / 2, pitch: 0, ortho: true },
  left: { n: 'Слева', yaw: Math.PI, pitch: 0, ortho: true },
  right: { n: 'Справа', yaw: 0, pitch: 0, ortho: true },
  top: { n: 'Сверху', yaw: -Math.PI / 2, pitch: Math.PI / 2 - 1e-4, ortho: true },
  unfold: { n: 'Развёртка', unfold: true }
};
const SOL_TOOLS = [
  ['select', 'Выбор', 'V', 'Выбор грани: свойства, отделка, удаление элемента истории'],
  ['rect', 'Прямоугольник', 'R', 'Прямоугольник на грани / полу / стене: две точки или размеры «600;400»'],
  ['line', 'Линия', 'L', 'Контур по точкам на плоскости грани; замкнуть — щелчок в первую точку'],
  ['circle', 'Окружность', 'C', 'Центр и радиус (или ввод «300»), 32 сегмента'],
  [
    'push',
    'Тяни / Толкай',
    'P',
    'Эскиз или грань: наружу — добавить материал, внутрь — вырез (ниша); ввод «150» / «−80»'
  ],
  ['ins', 'Усиление', 'I', 'Закладная внутри тела: эскиз на грани и глубина внутрь'],
  ['paint', 'Отделка', 'B', 'Нанести отделку на грань (Shift — на все грани этой плоскости)'],
  ['mat', 'Материал части', 'M', 'Сменить материал объёма, к которому относится грань'],
  ['point', 'Электроточка', 'E', 'Розетка / выключатель / вывод на грани'],
  ['dim', 'Размер', 'D', 'Две точки и положение размерной линии; работает в любом виде и на развёртке'],
  ['erase', 'Ластик', 'X', 'Удалить элемент истории, точку или размер под курсором']
];
const ED = {
  id: null,
  e: null,
  view: 'persp',
  tool: 'rect',
  cam: { t: [0, 0, 0], dist: 4000, yaw: -0.9, pitch: 0.45, ortho: false },
  sketches: [],
  draft: null,
  hover: null,
  sel: null,
  xray: false,
  layout: false,
  fin: { k: 'tile', tw: 600, th: 1200, j: 2, col: '#e8e5df', start: 'center' },
  mat: 'gklf',
  insMat: 'ply',
  ptKind: 'sock',
  vcb: '',
  uf: { x: 40, y: 40, k: 0.12 },
  ufFaces: []
};

/* ---------- open / close ---------- */
export function openSolidEditor(e) {
  if (!e) return;
  ED.id = e.id;
  ED.e = e;
  ED.mat = e.mat || 'gklf';
  ED.sketches = [];
  ED.draft = null;
  ED.sel = null;
  let d = $('#soldlg');
  if (!d) d = buildDialog();
  d.hidden = false;
  fitCamera();
  setTimeout(() => {
    solResize();
    solRenderAll();
  }, 0);
  solSetTool(ED.tool);
}
function solCur() {
  // after a global undo the entity object is replaced
  if (!ED.e || !S.ents.includes(ED.e)) ED.e = byId(ED.id);
  return ED.e;
}
/** Builds the solid editor window on the common frame: views are the tabs, tools on the left, the stage with its toolbar, the side panel on the right. */
function buildDialog() {
  const w = openWindow({
    id: 'soldlg',
    title: 'Тело',
    size: 'xl',
    cls: 'solwin',
    closeId: 'solClose',
    tabs: Object.entries(SOL_VIEWS).map(([k, v]) => ({ k, n: v.n })),
    tab: ED.view,
    onTab: k => solSetView(k),
    actions: [
      { n: '↶', id: 'solUndo', title: 'Отменить (Ctrl+Z)' },
      { n: 'SVG вида', id: 'solSvg' }
    ],
    left: `<div class="soltools">${SOL_TOOLS.map(([k, n, key, h]) => `<button data-t="${k}" title="${h} · ${key}"><b>${key}</b>${n}</button>`).join('')}</div>`,
    body: `<div class="sol-bar"><label class="chk"><input type="checkbox" id="solX"> Рентген</label><label class="chk"><input type="checkbox" id="solL"> Раскрой</label></div>
    <div class="solstage"><canvas id="solGL"></canvas><canvas id="solOV"></canvas>
      <div class="solvcb"><span id="solHint"></span><label>Значение <input id="solVCB" autocomplete="off"></label></div></div>`,
    right: '<div class="solside" id="solSide"></div>',
    onClose: () => changed()
  });
  ED.win = w;
  const d = w.el;
  d.querySelector('#solUndo').onclick = () => {
    undo();
    solidTouch(solCur() || {});
    solRenderAll();
  };
  d.querySelectorAll('.soltools button').forEach(b => (b.onclick = () => solSetTool(b.dataset.t)));
  d.querySelector('#solX').onchange = ev => {
    ED.xray = ev.target.checked;
    solRenderAll();
  };
  d.querySelector('#solL').onchange = ev => {
    ED.layout = ev.target.checked;
    solRenderAll();
  };
  d.querySelector('#solSvg').onclick = exportSVG;
  const ov = d.querySelector('#solOV');
  ov.addEventListener('pointermove', solOnMove);
  ov.addEventListener('pointerdown', solOnDown);
  ov.addEventListener('pointerup', solOnUp);
  ov.addEventListener('wheel', solOnWheel, { passive: false });
  ov.addEventListener('contextmenu', ev => ev.preventDefault());
  const vcb = d.querySelector('#solVCB');
  vcb.addEventListener('keydown', ev => {
    if (ev.key === 'Enter') {
      applyVCB(vcb.value);
      vcb.value = '';
      ev.preventDefault();
    }
    if (ev.key === 'Escape') cancelDraft();
    ev.stopPropagation();
  });
  d.addEventListener('keydown', solOnKey);
  d.tabIndex = -1;
  new ResizeObserver(() => {
    solResize();
    solRenderAll();
  }).observe(d.querySelector('.solstage'));
  return d;
}
function solSetTool(t) {
  ED.tool = t;
  ED.draft = null;
  document.querySelectorAll('#soldlg .soltools button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
  solHint();
  solRenderSide();
  solRenderAll();
}
function solSetView(v) {
  ED.view = v;
  if (ED.win) ED.win.setTab(v);
  const V = SOL_VIEWS[v];
  if (!V.unfold) Object.assign(ED.cam, { yaw: V.yaw, pitch: V.pitch, ortho: V.ortho });
  ED.draft = null;
  solRenderAll();
}
function fitCamera() {
  const e = solCur();
  const bb = solidEval(e).bb;
  if (!isFinite(bb.mn[0])) return;
  ED.cam.t = [0, 1, 2].map(k => (bb.mn[k] + bb.mx[k]) / 2);
  ED.cam.dist = Math.max(1500, sv3.len(sv3.sub(bb.mx, bb.mn)) * 1.9);
  if (ED.win) ED.win.setTab(ED.view);
}

/* ---------- camera / projection ---------- */
let SGL = null,
  SVP = null,
  SIVP = null,
  SW = 800,
  SH = 600;
function solResize() {
  const st = document.querySelector('#soldlg .solstage');
  if (!st) return;
  const r = st.getBoundingClientRect();
  SW = Math.max(200, Math.floor(r.width));
  SH = Math.max(200, Math.floor(r.height));
  const dpr = window.devicePixelRatio || 1;
  for (const id of ['#solGL', '#solOV']) {
    const c = $(id);
    c.width = SW * dpr;
    c.height = SH * dpr;
    c.style.width = SW + 'px';
    c.style.height = SH + 'px';
  }
}
function eyeOf() {
  const c = ED.cam;
  return sv3.add(
    c.t,
    sv3.mul([Math.cos(c.pitch) * Math.cos(c.yaw), Math.cos(c.pitch) * Math.sin(c.yaw), Math.sin(c.pitch)], c.dist)
  );
}
function updMatrices() {
  const c = ED.cam,
    eye = eyeOf();
  const up = Math.abs(Math.sin(c.pitch)) > 0.999 ? [0, 1, 0] : [0, 0, 1];
  const V = sm4look(eye, c.t, up);
  const Pm = c.ortho
    ? sm4ortho((c.dist * 0.75 * SW) / SH, c.dist * 0.75, 1, c.dist * 4 + 2e4)
    : sm4persp(0.7, SW / SH, 20, c.dist * 8 + 2e4);
  SVP = sm4mul(Pm, V);
  SIVP = sm4inv(SVP);
}
/** World → screen px (x, y, depth). */
function sproj(p) {
  const m = SVP;
  const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    z = m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
    w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
  return [((x / w + 1) / 2) * SW, ((1 - y / w) / 2) * SH, z / w];
}
/** Screen px → ray { o, d }. */
function rayAt(sx, sy) {
  const nx = (sx / SW) * 2 - 1,
    ny = 1 - (sy / SH) * 2;
  const un = (x, y, z) => {
    const m = SIVP;
    const X = m[0] * x + m[4] * y + m[8] * z + m[12],
      Y = m[1] * x + m[5] * y + m[9] * z + m[13],
      Z = m[2] * x + m[6] * y + m[10] * z + m[14],
      Wv = m[3] * x + m[7] * y + m[11] * z + m[15];
    return [X / Wv, Y / Wv, Z / Wv];
  };
  const a = un(nx, ny, -1),
    b = un(nx, ny, 1);
  return { o: a, d: sv3.nrm(sv3.sub(b, a)) };
}

/* ---------- scene: body faces + context (walls, floor) ---------- */
function contextPolys() {
  const e = solCur();
  const bb = solidEval(e).bb;
  const out = [];
  if (!isFinite(bb.mn[0])) return out;
  const pad = 1500;
  for (const w of query('wall')) {
    const poly = wallInfo(w).poly;
    if (!poly.some(p => p.x > bb.mn[0] - pad && p.x < bb.mx[0] + pad && p.y > bb.mn[1] - pad && p.y < bb.mx[1] + pad))
      continue;
    const F = { o: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], n: [0, 0, 1] };
    for (const q of prismSolid(
      F,
      poly.map(p => [p.x, p.y]),
      w.z || 0,
      (w.z || 0) + w.h,
      'w' + w.id
    ))
      out.push({ ...q, ctx: 'wall' });
  }
  const x0 = bb.mn[0] - pad,
    x1 = bb.mx[0] + pad,
    y0 = bb.mn[1] - pad,
    y1 = bb.mx[1] + pad;
  out.push({
    v: [
      [x0, y0, 0],
      [x1, y0, 0],
      [x1, y1, 0],
      [x0, y1, 0]
    ],
    s: 'floor',
    pl: { n: [0, 0, 1], w: 0 },
    ctx: 'floor'
  });
  return out;
}
let SSC = null; // { faces, ctxp, edges }
function buildScene() {
  const e = solCur();
  const faces = solidFaces(e);
  const ctxp = contextPolys();
  // visible edges: a polygon edge is drawn unless the polygon continues across it in the same plane
  // (CSG splits faces into convex fragments with T-junctions, so shared edges are found geometrically)
  const edges = [];
  const groups = new Map();
  for (const f of faces)
    for (const q of f.polys) {
      const k = q.pl.n.map(x => Math.round(x * 1000) + 0).join(',') + '|' + (Math.round(q.pl.w) + 0);
      if (!groups.has(k)) groups.set(k, { n: q.pl.n, polys: [] });
      groups.get(k).polys.push(q);
    }
  for (const G of groups.values()) {
    const Fr = csgFrame(G.n, G.polys[0].v[0]);
    const to = q => {
      const r = [q[0] - Fr.o[0], q[1] - Fr.o[1], q[2] - Fr.o[2]];
      return [r[0] * Fr.u[0] + r[1] * Fr.u[1] + r[2] * Fr.u[2], r[0] * Fr.v[0] + r[1] * Fr.v[1] + r[2] * Fr.v[2]];
    };
    const P2 = G.polys.map(q => q.v.map(to));
    for (const [qi, i, t0, t1] of outlineSegs(P2)) {
      const va = G.polys[qi].v[i],
        vb = G.polys[qi].v[(i + 1) % G.polys[qi].v.length];
      const at = t => [va[0] + (vb[0] - va[0]) * t, va[1] + (vb[1] - va[1]) * t, va[2] + (vb[2] - va[2]) * t];
      edges.push([at(t0), at(t1)]);
    }
  }
  SSC = { faces, ctxp, edges };
}

/**
 * Outline of coplanar convex fragments (2D): the parts of fragment edges that are not shared with another fragment.
 * CSG leaves T-junctions, so every edge is split at the vertices of the other fragments lying on it and each piece is
 * kept when the point just outside it is not covered. Returns [fragment, edge, t0, t1].
 */
function outlineSegs(P2) {
  const inside = (pts, c) => {
    let ins = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const A = pts[i],
        B = pts[j];
      if (A[1] > c[1] !== B[1] > c[1] && c[0] < ((B[0] - A[0]) * (c[1] - A[1])) / (B[1] - A[1]) + A[0]) ins = !ins;
    }
    return ins;
  };
  const out = [];
  P2.forEach((pts, qi) => {
    let ar = 0;
    for (let i = 0; i < pts.length; i++)
      ar += pts[i][0] * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * pts[i][1];
    const sg = ar >= 0 ? 1 : -1;
    for (let i = 0; i < pts.length; i++) {
      const A = pts[i],
        B = pts[(i + 1) % pts.length];
      const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
      if (L < 0.5) continue;
      const nx = (sg * (B[1] - A[1])) / L,
        ny = (-sg * (B[0] - A[0])) / L;
      const ts = [0, 1];
      P2.forEach((o, oi) => {
        if (oi === qi) return;
        for (const V of o) {
          const t = ((V[0] - A[0]) * (B[0] - A[0]) + (V[1] - A[1]) * (B[1] - A[1])) / (L * L);
          if (t <= 0.001 || t >= 0.999) continue;
          if (Math.hypot(A[0] + (B[0] - A[0]) * t - V[0], A[1] + (B[1] - A[1]) * t - V[1]) < 0.5) ts.push(t);
        }
      });
      ts.sort((x, y) => x - y);
      for (let k = 0; k + 1 < ts.length; k++) {
        if (ts[k + 1] - ts[k] < 1e-4) continue;
        const tm = (ts[k] + ts[k + 1]) / 2;
        const c = [A[0] + (B[0] - A[0]) * tm + nx * 0.8, A[1] + (B[1] - A[1]) * tm + ny * 0.8];
        if (P2.some((o, oi) => oi !== qi && inside(o, c))) continue;
        out.push([qi, i, ts[k], ts[k + 1]]);
      }
    }
  });
  return out;
}
/** Readable name of a face: side by its normal + the history element it came from. */
function faceName(f) {
  const n = f.n;
  const side =
    n[2] > 0.7
      ? 'Верх'
      : n[2] < -0.7
        ? 'Низ'
        : Math.abs(n[1]) >= Math.abs(n[0])
          ? n[1] < 0
            ? 'Фасад (−Y)'
            : 'Тыл (+Y)'
          : n[0] < 0
            ? 'Левая (−X)'
            : 'Правая (+X)';
  const id = +String(f.tag).replace(/^f(\d+).*/, '$1');
  return id > 1 ? `${side} · эл. №${id}` : side;
}

/* ---------- rendering ---------- */
function solRenderAll() {
  const d = $('#soldlg');
  if (!d || d.hidden) return;
  const e = solCur();
  if (!e) {
    d.hidden = true;
    return;
  }
  if (ED.win) ED.win.setTitle(`${e.name || 'Тело'} №${e.id} · ${Math.round(solidCalc(e).mass)} кг`);
  buildScene();
  if (SOL_VIEWS[ED.view].unfold) {
    $('#solGL').style.visibility = 'hidden';
    renderUnfold();
  } else {
    $('#solGL').style.visibility = '';
    updMatrices();
    renderGL();
    renderOverlay();
  }
  solRenderSide();
}
function renderGL() {
  const cv = $('#solGL');
  if (!SGL) {
    try {
      SGL = mf3GL(cv);
    } catch (err) {
      SGL = null;
    }
  }
  if (!SGL) return;
  const { gl, L } = SGL;
  gl.viewport(0, 0, cv.width, cv.height);
  gl.clearColor(0.11, 0.125, 0.145, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.uniformMatrix4fv(L.M, false, new Float32Array(SVP));
  gl.uniform3fv(L.eye, new Float32Array(eyeOf()));
  const draw = (tris, col, op = 1, flat = false, mode = gl.TRIANGLES) => {
    if (!tris.length) return;
    const pos = new Float32Array(tris.flat(2));
    const nor = new Float32Array(pos.length);
    if (mode === gl.TRIANGLES)
      for (let o = 0; o < pos.length; o += 9) {
        const a = [pos[o], pos[o + 1], pos[o + 2]],
          b = [pos[o + 3], pos[o + 4], pos[o + 5]],
          c = [pos[o + 6], pos[o + 7], pos[o + 8]];
        const n = sv3.nrm(sv3.cross(sv3.sub(b, a), sv3.sub(c, a)));
        for (let k = 0; k < 3; k++) nor.set(n, o + k * 3);
      }
    const bp = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, bp);
    gl.bufferData(gl.ARRAY_BUFFER, pos, gl.STREAM_DRAW);
    gl.enableVertexAttribArray(L.p);
    gl.vertexAttribPointer(L.p, 3, gl.FLOAT, false, 0, 0);
    const bn = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, bn);
    gl.bufferData(gl.ARRAY_BUFFER, nor, gl.STREAM_DRAW);
    gl.enableVertexAttribArray(L.n);
    gl.vertexAttribPointer(L.n, 3, gl.FLOAT, false, 0, 0);
    gl.uniform3fv(L.col, new Float32Array(hexRGB(col)));
    gl.uniform1f(L.op, op);
    gl.uniform1f(L.flat, flat ? 1 : 0);
    gl.drawArrays(mode, 0, pos.length / 3);
    gl.deleteBuffer(bp);
    gl.deleteBuffer(bn);
  };
  const tri = q => {
    const t = [];
    for (let i = 1; i + 1 < q.v.length; i++) t.push([q.v[0], q.v[i], q.v[i + 1]]);
    return t;
  };
  // context: floor and walls
  draw(SSC.ctxp.filter(q => q.ctx === 'floor').flatMap(tri), '#2a3038', 1, true);
  draw(SSC.ctxp.filter(q => q.ctx === 'wall').flatMap(tri), '#5d646c', 0.55);
  // grid on the floor
  const g = [];
  const fl = SSC.ctxp.find(q => q.ctx === 'floor');
  if (fl) {
    const [x0, y0] = fl.v[0],
      [x1, y1] = fl.v[2];
    for (let x = Math.ceil(x0 / 500) * 500; x < x1; x += 500)
      g.push([
        [x, y0, 0.5],
        [x, y1, 0.5]
      ]);
    for (let y = Math.ceil(y0 / 500) * 500; y < y1; y += 500)
      g.push([
        [x0, y, 0.5],
        [x1, y, 0.5]
      ]);
  }
  draw(g, '#39414b', 1, true, gl.LINES);
  // body faces by finish colour
  const byCol = new Map();
  for (const f of SSC.faces) {
    const M = SMAT[f.mat] || SMAT.gklf;
    const fin = SFIN[f.fin.k];
    const col = f.fin.col || (fin && fin.col) || M.col;
    const k = col;
    if (!byCol.has(k)) byCol.set(k, []);
    byCol.get(k).push(...f.polys.flatMap(tri));
  }
  gl.depthMask(!ED.xray);
  for (const [col, t] of byCol) draw(t, col, ED.xray ? 0.35 : 1);
  gl.depthMask(true);
  // inserts (x-ray)
  if (ED.xray) for (const p of solidEval(solCur()).parts) if (p.ins) draw(p.P.flatMap(tri), '#d08a3c', 0.9);
  // hover / selection highlight
  const hl = (key, col, op) => {
    const f = SSC.faces.find(x => x.key === key);
    if (f)
      draw(
        f.polys.flatMap(tri).map(t => t.map(p => p)),
        col,
        op,
        true
      );
  };
  gl.disable(gl.DEPTH_TEST);
  if (ED.sel) hl(ED.sel, '#5b8def', 0.22);
  if (ED.hover && ED.hover.face && ED.hover.face.key) hl(ED.hover.face.key, '#e9ab45', 0.16);
  gl.enable(gl.DEPTH_TEST);
  // edges
  gl.depthFunc(gl.LEQUAL);
  draw(SSC.edges, '#1b1e22', 1, true, gl.LINES);
  // layout lines (sheets / tiles) and frame
  {
    const ln = [];
    for (const f of SSC.faces) {
      const grid = SFIN[f.fin.k] && SFIN[f.fin.k].grid;
      const sheet = ED.layout && SMAT[f.mat] && SMAT[f.mat].kind === 'frame' && !f.contact;
      if (!grid && !sheet) continue;
      for (const s of layoutSegs(f, grid ? 'fin' : 'sheet')) ln.push(s);
    }
    draw(ln, ED.layout ? '#5b8def' : '#9b968c', 1, true, gl.LINES);
  }
  gl.depthFunc(gl.LESS);
}
/** Grid lines of a face layout clipped to the face polygons, in world coordinates (lifted 0.6 mm off the face). */
function layoutSegs(f, kind) {
  const L = faceLayout(solCur(), f, kind);
  const D = L.D;
  const xs = new Set(),
    ys = new Set();
  for (const c of L.cells) {
    xs.add(+c.x0.toFixed(2));
    xs.add(+(c.x1 + L.joint / 2).toFixed(2));
    ys.add(+c.y0.toFixed(2));
    ys.add(+(c.y1 + L.joint / 2).toFixed(2));
  }
  const W3 = (u, v) => sv3.add(sv3.add(sv3.add(D.Fr.o, sv3.mul(D.Fr.u, u)), sv3.mul(D.Fr.v, v)), sv3.mul(D.Fr.n, 0.6));
  const out = [];
  const clip = (a, b) => {
    for (const poly of D.polys) {
      const s = clipSeg(a, b, poly);
      if (s) out.push([W3(...s[0]), W3(...s[1])]);
    }
  };
  for (const x of xs) clip([x, D.bb.y0 - 1], [x, D.bb.y1 + 1]);
  for (const y of ys) clip([D.bb.x0 - 1, y], [D.bb.x1 + 1, y]);
  return out;
}
/** Cyrus–Beck: segment a–b clipped by a convex polygon (any orientation). */
function clipSeg(a, b, poly) {
  let t0 = 0,
    t1 = 1;
  let A = 0;
  for (let i = 0; i < poly.length; i++)
    A += poly[i][0] * poly[(i + 1) % poly.length][1] - poly[(i + 1) % poly.length][0] * poly[i][1];
  const sg = A >= 0 ? 1 : -1;
  const d = [b[0] - a[0], b[1] - a[1]];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i],
      q = poly[(i + 1) % poly.length];
    const n = [-(q[1] - p[1]) * sg, (q[0] - p[0]) * sg]; // inward
    const num = n[0] * (a[0] - p[0]) + n[1] * (a[1] - p[1]);
    const den = n[0] * d[0] + n[1] * d[1];
    if (Math.abs(den) < 1e-12) {
      if (num < 0) return null;
      continue;
    }
    const t = -num / den;
    if (den > 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return null;
  }
  if (t1 - t0 < 1e-6) return null;
  return [
    [a[0] + d[0] * t0, a[1] + d[1] * t0],
    [a[0] + d[0] * t1, a[1] + d[1] * t1]
  ];
}

/* ---------- overlay: sketches, drafts, snaps, points, dimensions ---------- */
function ovCtx() {
  const c = $('#solOV'),
    x = c.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  x.clearRect(0, 0, SW, SH);
  return x;
}
function renderOverlay() {
  const x = ovCtx();
  const e = solCur();
  const path = (pts, close) => {
    x.beginPath();
    pts.forEach((p, i) => {
      const s = sproj(p);
      i ? x.lineTo(s[0], s[1]) : x.moveTo(s[0], s[1]);
    });
    if (close) x.closePath();
  };
  // pending sketches
  for (const sk of ED.sketches) {
    path(
      sk.pts.map(q => sk3(sk.F, q)),
      true
    );
    x.fillStyle = 'rgba(91,141,239,.18)';
    x.fill();
    x.strokeStyle = '#5b8def';
    x.lineWidth = 1.5;
    x.stroke();
  }
  // draft shape
  const D = ED.draft;
  if (D && D.pts) {
    const pts = (D.push ? D.pts : D.preview || D.pts).map(q => sk3(D.F, q));
    path(pts, D.closed);
    x.strokeStyle = '#e9ab45';
    x.lineWidth = 1.6;
    x.setLineDash([]);
    x.stroke();
    if (D.push) {
      // push/pull preview: the moved outline and the side lines
      const top = pts.map(p => sv3.add(p, sv3.mul(D.F.n, D.d)));
      path(top, true);
      x.strokeStyle = D.d >= 0 ? '#5fd38a' : '#ef5f5f';
      x.stroke();
      for (let i = 0; i < pts.length; i++) {
        path([pts[i], top[i]]);
        x.stroke();
      }
    }
  }
  // axis inference line
  if (ED.hover && ED.hover.axis) {
    path(ED.hover.axis.seg);
    x.strokeStyle = ED.hover.axis.k === 'u' ? '#ef5f5f' : '#5fd38a';
    x.setLineDash([6, 4]);
    x.lineWidth = 1.2;
    x.stroke();
    x.setLineDash([]);
  }
  // electrical points
  for (const p of e.pts || []) {
    const s = sproj(p.p);
    x.fillStyle = p.kind === 'led' ? '#f0b44c' : '#f4f5f6';
    x.strokeStyle = '#1b1e22';
    x.beginPath();
    x.arc(s[0], s[1], 5, 0, 7);
    x.fill();
    x.stroke();
  }
  // dimensions (3D)
  for (const d of e.dims || []) drawDim3(x, d);
  if (D && D.dim && D.dim.a)
    drawDim3(x, { a: D.dim.a, b: D.dim.b || ED.hover?.p || D.dim.a, off: D.dim.off || [0, 0, 0] }, true);
  // snap marker
  const h = ED.hover;
  if (h && h.p) {
    const s = sproj(h.p);
    x.lineWidth = 2;
    const C =
      { v: '#5fd38a', m: '#5bc0eb', e: '#ef5f5f', c: '#e9ab45', f: '#8b939d', g: '#8b939d' }[h.snap] || '#8b939d';
    x.strokeStyle = C;
    x.beginPath();
    if (h.snap === 'v') x.arc(s[0], s[1], 6, 0, 7);
    else if (h.snap === 'm') {
      x.moveTo(s[0], s[1] - 7);
      x.lineTo(s[0] + 6, s[1] + 4);
      x.lineTo(s[0] - 6, s[1] + 4);
      x.closePath();
    } else if (h.snap === 'e') x.rect(s[0] - 5, s[1] - 5, 10, 10);
    else x.rect(s[0] - 3, s[1] - 3, 6, 6);
    x.stroke();
    if (h.label) {
      x.font = '11px var(--f-ui), sans-serif';
      x.fillStyle = C;
      x.fillText(h.label, s[0] + 10, s[1] - 10);
    }
  }
  // live size of the draft
  if (D && D.info) {
    x.font = '12px "IBM Plex Mono", monospace';
    x.fillStyle = '#e9ab45';
    x.fillText(D.info, 12, SH - 14);
  }
}
const sk3 = (F, q) => sv3.add(sv3.add(F.o, sv3.mul(F.u, q[0])), sv3.mul(F.v, q[1]));
function drawDim3(x, d, live) {
  const a = sv3.add(d.a, d.off),
    b = sv3.add(d.b, d.off);
  const A = sproj(d.a),
    B = sproj(d.b),
    A2 = sproj(a),
    B2 = sproj(b);
  x.strokeStyle = live ? '#e9ab45' : '#c8d0da';
  x.fillStyle = x.strokeStyle;
  x.lineWidth = 1;
  x.beginPath();
  x.moveTo(A[0], A[1]);
  x.lineTo(A2[0], A2[1]);
  x.moveTo(B[0], B[1]);
  x.lineTo(B2[0], B2[1]);
  x.moveTo(A2[0], A2[1]);
  x.lineTo(B2[0], B2[1]);
  x.stroke();
  const t = (k, P_) => {
    x.beginPath();
    x.moveTo(P_[0] - 4, P_[1] + 4);
    x.lineTo(P_[0] + 4, P_[1] - 4);
    x.stroke();
  };
  t(0, A2);
  t(0, B2);
  const L = sv3.len(sv3.sub(d.b, d.a));
  const m = [(A2[0] + B2[0]) / 2, (A2[1] + B2[1]) / 2];
  let an = Math.atan2(B2[1] - A2[1], B2[0] - A2[0]);
  if (an > Math.PI / 2) an -= Math.PI;
  if (an < -Math.PI / 2) an += Math.PI;
  x.save();
  x.translate(m[0], m[1]);
  x.rotate(an);
  x.font = '11px "IBM Plex Mono", monospace';
  x.textAlign = 'center';
  x.fillText(fmt(Math.round(L)), 0, -4);
  x.restore();
}

/* ---------- picking and inferences ---------- */
/** Ray vs convex polygon. */
function hitPoly(ray, q) {
  const n = q.pl.n,
    den = sv3.dot(n, ray.d);
  if (Math.abs(den) < 1e-9) return null;
  const t = (q.pl.w - sv3.dot(n, ray.o)) / den;
  if (t <= 0) return null;
  const x = sv3.add(ray.o, sv3.mul(ray.d, t));
  // inside test with edge cross products
  let sg = 0;
  for (let i = 0; i < q.v.length; i++) {
    const a = q.v[i],
      b = q.v[(i + 1) % q.v.length];
    const c = sv3.dot(sv3.cross(sv3.sub(b, a), sv3.sub(x, a)), n);
    if (Math.abs(c) < 1e-6) continue;
    if (sg && Math.sign(c) !== sg) return null;
    sg = Math.sign(c);
  }
  return { t, x };
}
/** Nearest face under the cursor: body face, context wall or floor. */
function pickFace(sx, sy) {
  const ray = rayAt(sx, sy);
  let best = null;
  for (const f of SSC.faces)
    for (const q of f.polys) {
      const h = hitPoly(ray, q);
      if (h && (!best || h.t < best.t)) best = { ...h, face: f, n: f.n, q };
    }
  for (const q of SSC.ctxp) {
    const h = hitPoly(ray, q);
    if (h && (!best || h.t < best.t - 1))
      best = { ...h, face: { key: null, ctx: q.ctx, tag: q.s, n: q.pl.n, polys: [q] }, n: q.pl.n, q };
  }
  return best;
}
/** Inference points near the cursor (vertices, midpoints, on-edge). */
function snapAt(sx, sy, plane) {
  const R = 12;
  let best = null;
  // only visible geometry snaps (as in SketchUp): points behind the face under the cursor are skipped
  const ray = rayAt(sx, sy);
  const hit = pickFace(sx, sy);
  const hidden = p => hit && sv3.dot(sv3.sub(p, ray.o), ray.d) > hit.t + 5;
  const consider = (p, snap, label) => {
    if (hidden(p)) return;
    const s = sproj(p);
    const d = Math.hypot(s[0] - sx, s[1] - sy);
    if (d < R && (!best || d < best.d - 0.5 || (snap === 'v' && best.snap !== 'v' && d < best.d + 4)))
      best = { p, snap, label, d };
  };
  const segs = [...SSC.edges];
  for (const sk of ED.sketches)
    for (let i = 0; i < sk.pts.length; i++)
      segs.push([sk3(sk.F, sk.pts[i]), sk3(sk.F, sk.pts[(i + 1) % sk.pts.length])]);
  for (const q of SSC.ctxp)
    if (q.ctx === 'wall') for (let i = 0; i < q.v.length; i++) segs.push([q.v[i], q.v[(i + 1) % q.v.length]]);
  for (const [a, b] of segs) {
    consider(a, 'v', 'Конечная точка');
    consider(b, 'v', 'Конечная точка');
    consider(sv3.mul(sv3.add(a, b), 0.5), 'm', 'Середина');
  }
  if (ED.draft && ED.draft.pts) for (const q of ED.draft.pts) consider(sk3(ED.draft.F, q), 'v', 'Точка контура');
  if (best) return best;
  // on edge
  for (const [a, b] of segs) {
    const A = sproj(a),
      B = sproj(b);
    const dx = B[0] - A[0],
      dy = B[1] - A[1],
      L2 = dx * dx + dy * dy;
    if (L2 < 4) continue;
    const t = Math.max(0, Math.min(1, ((sx - A[0]) * dx + (sy - A[1]) * dy) / L2));
    const d = Math.hypot(A[0] + dx * t - sx, A[1] + dy * t - sy);
    const q = sv3.add(a, sv3.mul(sv3.sub(b, a), t));
    if (d < 7 && !hidden(q) && (!best || d < best.d)) best = { p: q, snap: 'e', label: 'На ребре', d };
  }
  return best;
}
/** Point on a plane frame under the cursor. */
function onPlane(F, sx, sy) {
  const ray = rayAt(sx, sy);
  const den = sv3.dot(F.n, ray.d);
  if (Math.abs(den) < 1e-9) return null;
  const t = sv3.dot(F.n, sv3.sub(F.o, ray.o)) / den;
  return sv3.add(ray.o, sv3.mul(ray.d, t));
}
const to2 = (F, p) => {
  const r = sv3.sub(p, F.o);
  return [sv3.dot(r, F.u), sv3.dot(r, F.v)];
};
const r5 = x => Math.round(x / 5) * 5;
/** Hover state: face, snapped point, axis lock relative to the draft origin. */
function updateHover(sx, sy) {
  const hit = pickFace(sx, sy);
  const D = ED.draft;
  const F = D && D.F ? D.F : hit ? frameForFace(hit) : null;
  let p = null,
    snap = 'f',
    label = '',
    axis = null;
  const sn = snapAt(sx, sy);
  if (sn) {
    p = sn.p;
    snap = sn.snap;
    label = sn.label;
  } else if (F) {
    const q = onPlane(F, sx, sy);
    if (q) {
      const c = to2(F, q);
      p = sk3(F, [r5(c[0]), r5(c[1])]);
    }
  } else if (hit) p = hit.x;
  // axis inference from the last draft point
  if (D && D.F && D.pts && D.pts.length && p && !D.push) {
    const o = D.pts[D.pts.length - 1];
    const c = to2(D.F, p);
    const dx = c[0] - o[0],
      dy = c[1] - o[1];
    const L = Math.hypot(dx, dy);
    if (L > 1 && snap !== 'v') {
      if (Math.abs(dy) / L < 0.06) {
        p = sk3(D.F, [c[0], o[1]]);
        axis = { k: 'u', seg: [sk3(D.F, o), p] };
        label = 'По оси (красная)';
      } else if (Math.abs(dx) / L < 0.06) {
        p = sk3(D.F, [o[0], c[1]]);
        axis = { k: 'v', seg: [sk3(D.F, o), p] };
        label = 'По оси (зелёная)';
      }
    }
  }
  ED.hover = { face: hit ? hit.face : null, hit, p, snap, label, axis, F };
}
/** Frame of the face under the cursor for drawing: u horizontal, v up (or x / y on horizontal faces). */
function frameForFace(hit) {
  const F = csgFrame(hit.n, hit.x);
  F.o = [0, 0, 0].map((_, k) => F.o[k]);
  return F;
}

/* ---------- input ---------- */
let sdrag = null;
function solOnWheel(ev) {
  ev.preventDefault();
  if (SOL_VIEWS[ED.view].unfold) {
    const k = Math.exp(-ev.deltaY * 0.0012);
    const r = ev.target.getBoundingClientRect();
    const mx = ev.clientX - r.left,
      my = ev.clientY - r.top;
    ED.uf.x = mx - (mx - ED.uf.x) * k;
    ED.uf.y = my - (my - ED.uf.y) * k;
    ED.uf.k *= k;
    solRenderAll();
    return;
  }
  ED.cam.dist *= Math.exp(ev.deltaY * 0.0012);
  solRenderAll();
}
function solOnDown(ev) {
  const r = ev.target.getBoundingClientRect();
  const sx = ev.clientX - r.left,
    sy = ev.clientY - r.top;
  if (ev.button === 1 || ev.button === 2 || (ev.button === 0 && ev.altKey)) {
    sdrag = { sx, sy, cam: { ...ED.cam, t: ED.cam.t.slice() }, pan: ev.button === 2 || ev.shiftKey, uf: { ...ED.uf } };
    ev.target.setPointerCapture(ev.pointerId);
    return;
  }
  if (ev.button !== 0) return;
  if (SOL_VIEWS[ED.view].unfold) return unfoldClick(sx, sy, ev);
  updateHover(sx, sy);
  solClick(ev);
  solRenderAll();
}
function solOnUp(ev) {
  sdrag = null;
}
function solOnMove(ev) {
  const r = ev.target.getBoundingClientRect();
  const sx = ev.clientX - r.left,
    sy = ev.clientY - r.top;
  if (sdrag) {
    if (SOL_VIEWS[ED.view].unfold) {
      ED.uf.x = sdrag.uf.x + sx - sdrag.sx;
      ED.uf.y = sdrag.uf.y + sy - sdrag.sy;
    } else if (sdrag.pan) {
      const k = (ED.cam.dist * 0.75) / SH;
      const yaw = ED.cam.yaw,
        pit = ED.cam.pitch;
      const right = [-Math.sin(yaw), Math.cos(yaw), 0];
      const up = [-Math.sin(pit) * Math.cos(yaw), -Math.sin(pit) * Math.sin(yaw), Math.cos(pit)];
      ED.cam.t = sv3.add(sdrag.cam.t, sv3.add(sv3.mul(right, -(sx - sdrag.sx) * k), sv3.mul(up, (sy - sdrag.sy) * k)));
    } else {
      ED.cam.yaw = sdrag.cam.yaw - (sx - sdrag.sx) * 0.008;
      ED.cam.pitch = Math.max(-1.55, Math.min(1.55, sdrag.cam.pitch + (sy - sdrag.sy) * 0.008));
      if (ED.view !== 'persp') {
        ED.view = 'persp';
        ED.cam.ortho = false;
        if (ED.win) ED.win.setTab('persp');
      }
    }
    solRenderAll();
    return;
  }
  if (SOL_VIEWS[ED.view].unfold) {
    ED.ufHover = [sx, sy];
    renderUnfold();
    return;
  }
  updateHover(sx, sy);
  updateDraft(sx, sy);
  renderGL();
  renderOverlay();
}
function solOnKey(ev) {
  if (ev.target && ev.target.id === 'solVCB') return;
  const k = ev.key.toLowerCase();
  if ((ev.ctrlKey || ev.metaKey) && k === 'z') {
    undo();
    solRenderAll();
    ev.preventDefault();
    return;
  }
  if (ev.key === 'Escape') return cancelDraft();
  if (/^[0-9\-]$/.test(ev.key)) {
    const v = $('#solVCB');
    v.focus();
    return;
  }
  const t = SOL_TOOLS.find(x => x[2].toLowerCase() === k || (k === 'и' && x[0] === 'select'));
  if (t) solSetTool(t[0]);
}
function cancelDraft() {
  ED.draft = null;
  solRenderAll();
}
function solHint() {
  const t = SOL_TOOLS.find(x => x[0] === ED.tool);
  const h = $('#solHint');
  if (h) h.textContent = t ? t[3] : '';
}

/* ---------- tools ---------- */
function solClick(ev) {
  const h = ED.hover;
  const e = solCur();
  const T = ED.tool;
  if (T === 'select') {
    ED.sel = h.face && h.face.key ? h.face.key : null;
    return;
  }
  if (T === 'rect' || T === 'line' || T === 'circle') return drawClick(h, ev);
  if (T === 'push' || T === 'ins') return pushClick(h, ev);
  if (T === 'paint') {
    if (!h.face || !h.face.key) return;
    pushUndo();
    const fin = { ...ED.fin };
    const targets = ev.shiftKey
      ? SSC.faces.filter(f => Math.abs(sv3.dot(f.n, h.face.n) - 1) < 1e-4 && Math.abs(f.w - h.face.w) < 1)
      : [h.face];
    e.fin = e.fin || {};
    for (const f of targets) e.fin[f.tag] = fin;
    solidTouch(e);
    changed();
    return;
  }
  if (T === 'mat') {
    if (!h.face || !h.face.tag) return;
    const id = +String(h.face.tag).split(':')[0].slice(1);
    const f = e.feats.find(x => x.id === id);
    if (!f || f.op === 'cut') return log('Грань принадлежит вырезу — выберите грань объёма', true);
    pushUndo();
    f.mat = ED.mat;
    solidTouch(e);
    changed();
    log(`Материал объёма №${id}: ${SMAT[ED.mat].n}`);
    return;
  }
  if (T === 'point') {
    if (!h.face || !h.face.key || !h.p) return;
    pushUndo();
    e.pts = e.pts || [];
    e.pts.push({ id: Date.now() % 1e7, kind: ED.ptKind, p: h.p, n: h.face.n, face: h.face.tag });
    changed();
    return;
  }
  if (T === 'dim') {
    const D = ED.draft;
    if (!D || !D.dim) {
      if (h.p) ED.draft = { dim: { a: h.p } };
      return;
    }
    if (!D.dim.b) {
      if (h.p) D.dim.b = h.p;
      return;
    }
    pushUndo();
    e.dims = e.dims || [];
    e.dims.push({ a: D.dim.a, b: D.dim.b, off: D.dim.off || [0, 0, 0] });
    ED.draft = null;
    changed();
    return;
  }
  if (T === 'erase') {
    // dimension or point under the cursor first, then the feature that made the face
    const near = (p, R = 10) => {
      const s = sproj(p);
      return Math.hypot(s[0] - solLastXY[0], s[1] - solLastXY[1]) < R;
    };
    const di = (e.dims || []).findIndex(d => near(sv3.mul(sv3.add(sv3.add(d.a, d.off), sv3.add(d.b, d.off)), 0.5), 14));
    if (di >= 0) {
      pushUndo();
      e.dims.splice(di, 1);
      changed();
      return;
    }
    const pi = (e.pts || []).findIndex(p => near(p.p));
    if (pi >= 0) {
      pushUndo();
      e.pts.splice(pi, 1);
      changed();
      return;
    }
    const si = ED.sketches.findIndex(
      sk => h.p && Math.abs(sv3.dot(sv3.sub(h.p, sk.F.o), sk.F.n)) < 1 && inside2(sk.pts, to2(sk.F, h.p))
    );
    if (si >= 0) {
      ED.sketches.splice(si, 1);
      return;
    }
    if (h.face && h.face.tag) removeFeature(+String(h.face.tag).split(':')[0].slice(1));
  }
}
let solLastXY = [0, 0];
function removeFeature(id) {
  const e = solCur();
  const i = e.feats.findIndex(f => f.id === id);
  if (i < 0) return;
  if (e.feats.length === 1) return log('Это базовый объём тела — удалите тело целиком на плане', true);
  pushUndo();
  e.feats.splice(i, 1);
  solidTouch(e);
  changed();
  log(`Элемент №${id} удалён из истории`);
}
const inside2 = (pts, c) => {
  let ins = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i],
      b = pts[j];
    if (a[1] > c[1] !== b[1] > c[1] && c[0] < ((b[0] - a[0]) * (c[1] - a[1])) / (b[1] - a[1]) + a[0]) ins = !ins;
  }
  return ins;
};
/* drawing tools: rectangle, line (polygon), circle — sketches on a plane */
function drawClick(h) {
  const T = ED.tool;
  let D = ED.draft;
  if (!h.p) return;
  if (!D) {
    if (!h.F) return;
    // the sketch plane: the face under the cursor (its frame, origin at the first point)
    const F = { ...h.F, o: h.p.slice() };
    if (h.hit && h.hit.face && h.hit.face.n) {
      // the sketch lies on the face under the cursor: the start point is projected onto its plane
      const n = h.hit.face.n;
      Object.assign(F, csgFrame(n, sv3.sub(h.p, sv3.mul(n, sv3.dot(sv3.sub(h.p, h.hit.x), n)))));
    }
    ED.draft = { F, pts: [[0, 0]], closed: T !== 'line', kind: T, base: h.hit && h.hit.face };
    return;
  }
  const c = to2(D.F, h.p);
  if (T === 'rect') {
    finishSketch(rectPts(D.pts[0], c));
  } else if (T === 'circle') {
    finishSketch(circPts(D.pts[0], Math.hypot(c[0] - D.pts[0][0], c[1] - D.pts[0][1])));
  } else {
    const f = D.pts[0];
    if (D.pts.length >= 3 && Math.hypot(c[0] - f[0], c[1] - f[1]) < 3) return finishSketch(D.pts.slice());
    D.pts.push([r5(c[0]), r5(c[1])]);
  }
}
const rectPts = (a, b) => [a, [b[0], a[1]], b, [a[0], b[1]]];
const circPts = (c, r) =>
  Array.from({ length: 32 }, (_, i) => [
    c[0] + r * Math.cos((i / 32) * 2 * Math.PI),
    c[1] + r * Math.sin((i / 32) * 2 * Math.PI)
  ]);
function finishSketch(pts) {
  const D = ED.draft;
  let A = 0;
  for (let i = 0; i < pts.length; i++)
    A += pts[i][0] * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * pts[i][1];
  if (Math.abs(A) < 100) {
    ED.draft = null;
    return;
  }
  ED.sketches.push({ F: D.F, pts, base: D.base });
  ED.draft = null;
  log('Эскиз на грани готов — инструмент «Тяни / Толкай» (P): наружу добавить, внутрь вырезать');
  if (ED.tool !== 'line') solSetTool('push');
}
function updateDraft(sx, sy) {
  solLastXY = [sx, sy];
  const D = ED.draft,
    h = ED.hover;
  if (!D) return;
  if (D.dim) {
    if (D.dim.a && D.dim.b) {
      // offset: perpendicular from the measured segment towards the cursor, in the view plane
      const q = onPlane({ o: D.dim.b, n: sv3.nrm(sv3.sub(eyeOf(), D.dim.b)) }, sx, sy);
      if (q) {
        const ab = sv3.nrm(sv3.sub(D.dim.b, D.dim.a));
        const r = sv3.sub(q, D.dim.b);
        D.dim.off = sv3.sub(r, sv3.mul(ab, sv3.dot(r, ab)));
      }
    }
    return;
  }
  if (D.push) {
    // distance along the normal: closest point between the cursor ray and the normal line through the base point
    const ray = rayAt(sx, sy);
    const n = D.F.n,
      o = D.base3;
    const w0 = sv3.sub(o, ray.o);
    const a = sv3.dot(n, n),
      b = sv3.dot(n, ray.d),
      c = sv3.dot(ray.d, ray.d),
      d = sv3.dot(n, w0),
      e2 = sv3.dot(ray.d, w0);
    const den = a * c - b * b;
    if (Math.abs(den) > 1e-9) {
      let t = (b * e2 - c * d) / den;
      // snap the height to points of the model
      const sn = snapAt(sx, sy);
      if (sn) t = sv3.dot(sv3.sub(sn.p, o), n);
      D.d = r5(t);
      D.info = `${D.d >= 0 ? (ED.tool === 'ins' ? 'Глубина' : 'Выдавить') : ED.tool === 'ins' ? 'Глубина' : 'Вдавить (вырез)'}: ${Math.abs(D.d)} мм`;
    }
    return;
  }
  if (!h.p) return;
  const c = to2(D.F, h.p);
  const a = D.pts[0];
  if (D.kind === 'rect') {
    D.view = rectPts(a, c);
    D.info = `${Math.abs(Math.round(c[0] - a[0]))} × ${Math.abs(Math.round(c[1] - a[1]))} мм`;
    D.pts = [a];
    D.preview = D.view;
  } else if (D.kind === 'circle') {
    const r = Math.hypot(c[0] - a[0], c[1] - a[1]);
    D.preview = circPts(a, r);
    D.info = `R ${Math.round(r)} мм`;
  } else {
    const l = D.pts[D.pts.length - 1];
    D.preview = [...D.pts, c];
    D.info = `Длина ${Math.round(Math.hypot(c[0] - l[0], c[1] - l[1]))} мм`;
  }
  // draw preview through the overlay
  D.pts0 = D.pts;
}
/* push / pull and inserts */
function pushClick(h) {
  const e = solCur();
  const D = ED.draft;
  if (D && D.push) return commitPush(D.d);
  if (!h.p) return;
  // a pending sketch under the cursor, or the whole face
  const sk = ED.sketches.find(
    s => Math.abs(sv3.dot(sv3.sub(h.p, s.F.o), s.F.n)) < 1.5 && inside2(s.pts, to2(s.F, h.p))
  );
  if (sk) {
    ED.draft = { push: true, F: sk.F, pts: sk.pts, closed: true, d: 0, base3: h.p, sketch: sk };
    return;
  }
  if (h.face && h.face.key) {
    const loops = faceLoops(h.face);
    if (!loops) return log('Сложная грань: нарисуйте на ней прямоугольник и тяните его', true);
    const F = csgFrame(h.face.n, h.face.polys[0].v[0]);
    ED.draft = {
      push: true,
      F,
      pts: loops.outer.map(p => to2(F, p)),
      holes: loops.holes.map(l => l.map(p => to2(F, p))),
      closed: true,
      d: 0,
      base3: h.p,
      face: h.face
    };
    return;
  }
  if (h.face && h.face.ctx) log('Сначала нарисуйте контур на стене или полу, затем тяните его', true);
}
function commitPush(d) {
  const e = solCur();
  const D = ED.draft;
  if (!D || !d) return;
  pushUndo();
  const ins = ED.tool === 'ins';
  const base = {
    F: { o: D.F.o, u: D.F.u, v: D.F.v, n: D.F.n },
    pts: D.pts.map(p => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10])
  };
  if (D.holes && D.holes.length) base.holes = D.holes;
  let f;
  if (ins) f = addFeature(e, { ...base, op: 'ins', t0: Math.min(0, d), t1: Math.max(0, d), mat: ED.insMat });
  else if (d > 0) f = addFeature(e, { ...base, op: 'add', t0: 0, t1: d, mat: ED.mat });
  else f = addFeature(e, { ...base, op: 'cut', t0: d, t1: 1, mat: null });
  if (D.sketch) ED.sketches = ED.sketches.filter(s => s !== D.sketch);
  ED.draft = null;
  solidTouch(e);
  changed();
  log(`${ins ? 'Усиление' : d > 0 ? 'Выдавлено' : 'Вырезано'} на ${Math.abs(d)} мм (элемент №${f.id})`);
}
/** Boundary loops of a face (merged convex fragments): outer loop and holes, in world coordinates. */
function faceLoops(face) {
  const K = q => q.map(x => Math.round(x * 10)).join(',');
  const edges = new Map();
  for (const q of face.polys)
    for (let i = 0; i < q.v.length; i++) {
      const a = q.v[i],
        b = q.v[(i + 1) % q.v.length];
      const rk = K(b) + '>' + K(a);
      if (edges.has(rk)) edges.delete(rk);
      else edges.set(K(a) + '>' + K(b), [a, b]);
    }
  const next = new Map();
  for (const [, [a, b]] of edges) next.set(K(a), [a, b]);
  const loops = [];
  const used = new Set();
  for (const [k0] of next) {
    if (used.has(k0)) continue;
    const loop = [];
    let k = k0,
      guard = 0;
    while (!used.has(k) && next.has(k) && guard++ < 10000) {
      used.add(k);
      const [a, b] = next.get(k);
      loop.push(a);
      k = K(b);
    }
    if (loop.length >= 3) loops.push(simplify(loop));
  }
  if (!loops.length) return null;
  const F = csgFrame(face.n, face.polys[0].v[0]);
  const area = l => {
    const p = l.map(x => to2(F, x));
    let A = 0;
    for (let i = 0; i < p.length; i++) A += p[i][0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * p[i][1];
    return A / 2;
  };
  loops.sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));
  return { outer: loops[0], holes: loops.slice(1) };
}
function simplify(loop) {
  const out = [];
  for (let i = 0; i < loop.length; i++) {
    const a = loop[(i - 1 + loop.length) % loop.length],
      b = loop[i],
      c = loop[(i + 1) % loop.length];
    if (sv3.len(sv3.cross(sv3.sub(b, a), sv3.sub(c, b))) > 1e-3 * sv3.len(sv3.sub(b, a)) * sv3.len(sv3.sub(c, b)))
      out.push(b);
  }
  return out.length >= 3 ? out : loop;
}
/* measurements box */
function applyVCB(s) {
  const D = ED.draft;
  const nums = String(s)
    .replace(',', '.')
    .split(/[;x×* ]+/)
    .map(Number)
    .filter(x => isFinite(x));
  if (!nums.length) return;
  if (D && D.push) return commitPush(nums[0]);
  if (D && D.kind === 'rect') {
    const a = D.pts[0];
    const sx = D.preview ? Math.sign(D.preview[2][0] - a[0]) || 1 : 1,
      sy = D.preview ? Math.sign(D.preview[2][1] - a[1]) || 1 : 1;
    return finishSketch(rectPts(a, [a[0] + sx * nums[0], a[1] + sy * (nums[1] ?? nums[0])]));
  }
  if (D && D.kind === 'circle') return finishSketch(circPts(D.pts[0], nums[0]));
  if (D && D.kind === 'line' && D.preview) {
    const l = D.pts[D.pts.length - 1],
      c = D.preview[D.preview.length - 1];
    const L = Math.hypot(c[0] - l[0], c[1] - l[1]) || 1;
    D.pts.push([l[0] + ((c[0] - l[0]) / L) * nums[0], l[1] + ((c[1] - l[1]) / L) * nums[0]]);
    solRenderAll();
    return;
  }
  if (!D && ED.tool === 'push' && ED.lastPush) return;
}

/* ---------- side panel ---------- */
function solRenderSide() {
  const el = $('#solSide');
  if (!el) return;
  const e = solCur();
  if (!e) return;
  const Q = solidCalc(e);
  const opt = (o, v) =>
    Object.entries(o)
      .map(
        ([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(typeof n === 'string' ? n : n.n)}</option>`
      )
      .join('');
  let h = '';
  if (ED.tool === 'push' || ED.tool === 'rect' || ED.tool === 'line' || ED.tool === 'circle' || ED.tool === 'mat')
    h += `<div class="sh">Материал объёма (выдавливание)</div><select data-ed="mat">${opt(SMAT, ED.mat)}</select>`;
  if (ED.tool === 'ins')
    h += `<div class="sh">Усиление (закладная)</div><select data-ed="insMat">${opt(SINS, ED.insMat)}</select>`;
  if (ED.tool === 'paint') {
    const f = ED.fin;
    h += `<div class="sh">Отделка грани</div><select data-ed="fin.k">${opt(SFIN, f.k)}</select>
      <label>Цвет <input type="color" data-ed="fin.col" value="${esc(f.col || '#e8e5df')}"></label>`;
    if (SFIN[f.k] && SFIN[f.k].grid)
      h += `<label>Ширина элемента, мм <input data-ed="fin.tw" value="${esc(f.tw)}"></label><label>Высота, мм <input data-ed="fin.th" value="${esc(f.th)}"></label>
      <label>Шов, мм <input data-ed="fin.j" value="${esc(f.j)}"></label>
      <label>Раскладка <select data-ed="fin.start"><option value="center" ${f.start === 'center' ? 'selected' : ''}>от центра (плитка по оси)</option><option value="joint" ${f.start === 'joint' ? 'selected' : ''}>шов по оси</option><option value="corner" ${f.start === 'corner' ? 'selected' : ''}>от угла</option></select></label>`;
    h += `<div class="mut">Shift + щелчок — на все грани этой плоскости.</div>`;
  }
  if (ED.tool === 'point')
    h += `<div class="sh">Электроточка</div><select data-ed="ptKind">${opt(SPTS, ED.ptKind)}</select>`;
  // selected face
  const sf = ED.sel && SSC && SSC.faces.find(f => f.key === ED.sel);
  if (sf) {
    const L = SFIN[sf.fin.k] && SFIN[sf.fin.k].grid ? faceLayout(e, sf, 'fin') : null;
    h += `<div class="sh">Грань ${esc(sf.tag)}</div>
      <div class="kv"><span>Материал</span><b>${esc(SMAT[sf.mat].n)}</b></div>
      <div class="kv"><span>Площадь</span><b>${(sf.area / 1e6).toFixed(3)} м²</b></div>
      <div class="kv"><span>Примыкание</span><b>${sf.contact || '—'}</b></div>
      <div class="kv"><span>Отделка</span><b>${esc((SFIN[sf.fin.k] || {}).n || '')}</b></div>
      ${L ? `<div class="kv"><span>Элементов</span><b>${L.n} (подрезка ${L.cut})</b></div>` : ''}`;
  }
  // totals
  h += `<div class="sh">Состав и масса</div>`;
  for (const p of Q.parts)
    h += `<div class="kv"><span>${p.ins ? '↳ ' : ''}${esc(p.n)}</span><b>${esc(p.A != null ? p.A.toFixed(2) + ' м², ' + p.sheets + ' л., ' : '')}${p.V.toFixed(3)} м³ · ${Math.round(p.kg)} кг</b></div>`;
  for (const f of Q.fins)
    h += `<div class="kv"><span>${esc(f.n)}${esc(f.tw ? ' ' + f.tw + '×' + f.th : '')}</span><b>${f.A.toFixed(2)} м²${esc(f.pcs ? ' · ' + f.pcs + ' шт' : '')} · ${Math.round(f.kg)} кг</b></div>`;
  for (const p of Q.parts)
    if (p.frame)
      h += `<div class="kv"><span>↳ каркас ${esc(p.frame.P.n)}, шаг ${esc(p.frame.step)}</span><b>${(p.frame.total / 1000).toFixed(1)} м · стоек ${esc(p.frame.nStud)}</b></div>`;
  if (Q.miter > 1)
    h += `<div class="kv"><span>Запил 45° на наружных рёбрах</span><b>${(Q.miter / 1000).toFixed(2)} м</b></div>`;
  if ((e.pts || []).length) h += `<div class="kv"><span>Электроточки</span><b>${e.pts.length}</b></div>`;
  h += `<div class="kv tot"><span>Итого масса</span><b>${Math.round(Q.mass)} кг</b></div>`;
  // history
  h += `<div class="sh">История</div>`;
  for (const f of e.feats) {
    const sz = `${Math.abs(Math.round(f.t1 - f.t0))} мм`;
    const n = f.op === 'add' ? 'Объём' : f.op === 'cut' ? 'Вырез' : 'Усиление';
    h += `<div class="hist ${f.off ? 'off' : ''}"><span>№${esc(f.id)} ${n} · ${sz}${f.op !== 'cut' ? ' · ' + esc(f.op === 'ins' ? SINS[f.mat] || f.mat : (SMAT[f.mat] || {}).n || '') : ''}</span>
      <button data-hoff="${esc(f.id)}" title="Скрыть / показать">${f.off ? '○' : '●'}</button><button data-hdel="${esc(f.id)}" title="Удалить">×</button></div>`;
  }
  el.innerHTML = h;
  el.querySelectorAll('[data-ed]').forEach(inp => {
    inp.onchange = () => {
      const k = inp.dataset.ed,
        v = inp.type === 'color' || isNaN(+inp.value) ? inp.value : +inp.value;
      if (k.startsWith('fin.')) ED.fin[k.slice(4)] = v;
      else ED[k] = v;
      if (k === 'fin.k') {
        const d = { tile: [600, 1200, 2], panel: [200, 2800, 0], stone: [1200, 600, 1] }[v];
        if (d) [ED.fin.tw, ED.fin.th, ED.fin.j] = d;
        ED.fin.col = SFIN[v] && SFIN[v].col ? SFIN[v].col : ED.fin.col;
      }
      if (k === 'mat') {
        const e2 = solCur();
        e2.mat = v;
      }
      solRenderSide();
    };
  });
  el.querySelectorAll('[data-hoff]').forEach(
    b =>
      (b.onclick = () => {
        const f = solCur().feats.find(x => x.id === +b.dataset.hoff);
        pushUndo();
        f.off = !f.off;
        solidTouch(solCur());
        changed();
        solRenderAll();
      })
  );
  el.querySelectorAll('[data-hdel]').forEach(
    b =>
      (b.onclick = () => {
        removeFeature(+b.dataset.hdel);
        solRenderAll();
      })
  );
}

/* ---------- unfold (развёртка) ---------- */
/** Faces laid out on a sheet: visible faces first (walls of the body), each with its 2D outline and offset. */
function unfoldLayout() {
  const faces = SSC.faces.filter(f => !f.contact || f.fin.k !== 'hidden');
  // order: vertical faces around the body, then top, then bottom
  const ang = f => Math.atan2(f.n[1], f.n[0]);
  const vert = faces.filter(f => Math.abs(f.n[2]) < 0.2).sort((a, b) => ang(a) - ang(b));
  const horiz = faces.filter(f => Math.abs(f.n[2]) >= 0.2);
  const out = [];
  let x = 0,
    y = 0,
    rowH = 0;
  const gap = 600,
    maxW = 9000;
  for (const f of [...vert, ...horiz]) {
    const D = face2D(f);
    const w = D.bb.x1 - D.bb.x0,
      h = D.bb.y1 - D.bb.y0;
    if (x > 0 && x + w > maxW) {
      x = 0;
      y += rowH + gap + 500;
      rowH = 0;
    }
    out.push({ f, D, ox: x - D.bb.x0, oy: y + h + D.bb.y0, w, h });
    x += w + gap;
    rowH = Math.max(rowH, h);
  }
  return out;
}
function renderUnfold() {
  const x = ovCtx();
  const e = solCur();
  const U = unfoldLayout();
  ED.ufFaces = U;
  const k = ED.uf.k;
  const T = (it, p) => [ED.uf.x + (it.ox + p[0]) * k, ED.uf.y + (it.oy - p[1]) * k];
  x.fillStyle = '#16191d';
  x.fillRect(0, 0, SW, SH);
  for (const it of U) {
    const f = it.f;
    const M = SMAT[f.mat] || SMAT.gklf;
    const fin = SFIN[f.fin.k];
    x.fillStyle = f.fin.col || (fin && fin.col) || M.col;
    for (const poly of it.D.polys) {
      x.beginPath();
      poly.forEach((p, i) => {
        const s = T(it, p);
        i ? x.lineTo(s[0], s[1]) : x.moveTo(s[0], s[1]);
      });
      x.closePath();
      x.fill();
    }
    // layout lines
    const grid = fin && fin.grid;
    const sheet = SMAT[f.mat] && SMAT[f.mat].kind === 'frame' && !f.contact;
    if (grid || sheet) {
      const L = faceLayout(e, f, grid ? 'fin' : 'sheet');
      x.strokeStyle = grid ? 'rgba(60,60,60,.55)' : 'rgba(91,141,239,.8)';
      x.lineWidth = 1;
      for (const c of L.cells) {
        for (const poly of it.D.polys)
          for (const [a, b] of [
            [
              [c.x0, c.y0],
              [c.x1, c.y0]
            ],
            [
              [c.x1, c.y0],
              [c.x1, c.y1]
            ],
            [
              [c.x1, c.y1],
              [c.x0, c.y1]
            ],
            [
              [c.x0, c.y1],
              [c.x0, c.y0]
            ]
          ]) {
            const s = clipSeg(a, b, poly);
            if (!s) continue;
            const A = T(it, s[0]),
              B = T(it, s[1]);
            x.beginPath();
            x.moveTo(A[0], A[1]);
            x.lineTo(B[0], B[1]);
            x.stroke();
          }
      }
    }
    // outline: merged boundary of the face fragments
    x.strokeStyle = '#1b1e22';
    x.lineWidth = 1.4;
    x.beginPath();
    for (const [qi, i, t0, t1] of outlineSegs(it.D.polys)) {
      const pa = it.D.polys[qi][i],
        pb = it.D.polys[qi][(i + 1) % it.D.polys[qi].length];
      const A = T(it, [pa[0] + (pb[0] - pa[0]) * t0, pa[1] + (pb[1] - pa[1]) * t0]),
        B = T(it, [pa[0] + (pb[0] - pa[0]) * t1, pa[1] + (pb[1] - pa[1]) * t1]);
      x.moveTo(A[0], A[1]);
      x.lineTo(B[0], B[1]);
    }
    x.stroke();
    // electrical points on this face
    for (const p of (e.pts || []).filter(p => p.face === f.tag)) {
      const c = it.D.to(p.p),
        s = T(it, c);
      x.fillStyle = '#f4f5f6';
      x.strokeStyle = '#1b1e22';
      x.beginPath();
      x.arc(s[0], s[1], 5, 0, 7);
      x.fill();
      x.stroke();
    }
    // automatic overall dimensions
    x.fillStyle = '#c8d0da';
    x.strokeStyle = '#c8d0da';
    x.lineWidth = 1;
    x.font = '11px "IBM Plex Mono", monospace';
    const b = it.D.bb;
    const A = T(it, [b.x0, b.y0]),
      B = T(it, [b.x1, b.y0]),
      C = T(it, [b.x1, b.y1]);
    x.beginPath();
    x.moveTo(A[0], A[1] + 14);
    x.lineTo(B[0], B[1] + 14);
    x.moveTo(B[0] + 14, B[1]);
    x.lineTo(C[0] + 14, C[1]);
    x.stroke();
    x.textAlign = 'center';
    x.fillText(fmt(Math.round(b.x1 - b.x0)), (A[0] + B[0]) / 2, A[1] + 26);
    x.save();
    x.translate(B[0] + 26, (B[1] + C[1]) / 2);
    x.rotate(-Math.PI / 2);
    x.fillText(fmt(Math.round(b.y1 - b.y0)), 0, 0);
    x.restore();
    x.textAlign = 'left';
    const lab = T(it, [b.x0, b.y1]);
    const maxW = Math.max(70, (b.x1 - b.x0) * k + 30);
    const fit = t => {
      if (x.measureText(t).width <= maxW) return t;
      while (t.length > 3 && x.measureText(t + '…').width > maxW) t = t.slice(0, -1);
      return t + '…';
    };
    x.font = '600 11px var(--f-ui), sans-serif';
    x.fillText(fit(faceName(f)), lab[0], lab[1] - 20);
    x.font = '10px var(--f-ui), sans-serif';
    x.fillStyle = '#8b939d';
    x.fillText(fit(f.contact ? 'примыкание: ' + f.contact : fin && fin.n ? fin.n : M.n), lab[0], lab[1] - 7);
  }
  // user dimensions on the unfold
  for (const d of e.udims || []) {
    const it = U.find(u => u.f.tag === d.face);
    if (!it) continue;
    drawDim2(
      x,
      T(it, d.a),
      T(it, d.b),
      T(it, [d.a[0] + d.off[0], d.a[1] + d.off[1]]),
      T(it, [d.b[0] + d.off[0], d.b[1] + d.off[1]]),
      Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1])
    );
  }
  const D = ED.draft;
  if (D && D.udim && D.udim.a && ED.ufHover) {
    const it = U.find(u => u.f.tag === D.udim.face);
    const s = T(it, D.udim.a);
    x.strokeStyle = '#e9ab45';
    x.beginPath();
    x.moveTo(s[0], s[1]);
    x.lineTo(ED.ufHover[0], ED.ufHover[1]);
    x.stroke();
  }
}
function drawDim2(x, A, B, A2, B2, L) {
  x.strokeStyle = '#e9ab45';
  x.fillStyle = '#e9ab45';
  x.lineWidth = 1;
  x.beginPath();
  x.moveTo(A[0], A[1]);
  x.lineTo(A2[0], A2[1]);
  x.moveTo(B[0], B[1]);
  x.lineTo(B2[0], B2[1]);
  x.moveTo(A2[0], A2[1]);
  x.lineTo(B2[0], B2[1]);
  x.stroke();
  for (const P_ of [A2, B2]) {
    x.beginPath();
    x.moveTo(P_[0] - 4, P_[1] + 4);
    x.lineTo(P_[0] + 4, P_[1] - 4);
    x.stroke();
  }
  let an = Math.atan2(B2[1] - A2[1], B2[0] - A2[0]);
  if (an > Math.PI / 2) an -= Math.PI;
  if (an < -Math.PI / 2) an += Math.PI;
  x.save();
  x.translate((A2[0] + B2[0]) / 2, (A2[1] + B2[1]) / 2);
  x.rotate(an);
  x.textAlign = 'center';
  x.font = '11px "IBM Plex Mono", monospace';
  x.fillText(fmt(Math.round(L)), 0, -4);
  x.restore();
}
/** Unfold: dimension tool (snap to outline vertices, layout corners and points). */
function unfoldClick(sx, sy) {
  if (ED.tool !== 'dim') return;
  const e = solCur();
  const k = ED.uf.k;
  const U = ED.ufFaces;
  const inv = (it, s) => [(s[0] - ED.uf.x) / k - it.ox, it.oy - (s[1] - ED.uf.y) / k];
  // snap
  let best = null;
  for (const it of U) {
    const cand = [...it.D.polys.flat(), ...(e.pts || []).filter(p => p.face === it.f.tag).map(p => it.D.to(p.p))];
    for (const c of cand) {
      const s = [ED.uf.x + (it.ox + c[0]) * k, ED.uf.y + (it.oy - c[1]) * k];
      const d = Math.hypot(s[0] - sx, s[1] - sy);
      if (d < 12 && (!best || d < best.d)) best = { it, c, d };
    }
  }
  const D = ED.draft;
  if (!D || !D.udim) {
    if (best) ED.draft = { udim: { face: best.it.f.tag, a: best.c } };
    return renderUnfold();
  }
  const it = U.find(u => u.f.tag === D.udim.face);
  if (!D.udim.b) {
    if (best && best.it === it) D.udim.b = best.c;
    return renderUnfold();
  }
  const m = inv(it, [sx, sy]);
  const a = D.udim.a,
    b = D.udim.b;
  const ab = [b[0] - a[0], b[1] - a[1]],
    L = Math.hypot(ab[0], ab[1]) || 1;
  const nrm2 = [-ab[1] / L, ab[0] / L];
  const t = (m[0] - a[0]) * nrm2[0] + (m[1] - a[1]) * nrm2[1];
  pushUndo();
  e.udims = e.udims || [];
  e.udims.push({ face: D.udim.face, a, b, off: [nrm2[0] * t, nrm2[1] * t] });
  ED.draft = null;
  changed();
  solRenderAll();
}

/* ---------- SVG export of the current view ---------- */
function exportSVG() {
  const e = solCur();
  let svg = '';
  if (SOL_VIEWS[ED.view].unfold) {
    const c = $('#solOV');
    svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SW}" height="${SH}"><image href="${c.toDataURL('image/png')}" width="${SW}" height="${SH}"/></svg>`;
  } else {
    // painter's algorithm: faces sorted by depth, white fill + edges, then dimensions
    updMatrices();
    const polys = [];
    for (const f of SSC.faces) {
      const M = SMAT[f.mat] || SMAT.gklf;
      const fin = SFIN[f.fin.k];
      const col = f.fin.col || (fin && fin.col) || M.col;
      for (const q of f.polys) {
        const s = q.v.map(sproj);
        polys.push({ s, z: s.reduce((a, p) => a + p[2], 0) / s.length, col });
      }
    }
    polys.sort((a, b) => b.z - a.z);
    svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SW}" height="${SH}" viewBox="0 0 ${SW} ${SH}" style="background:#fff">`;
    for (const p of polys)
      svg += `<polygon points="${p.s.map(q => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' ')}" fill="${safeCol(p.col, '#e8e5df')}" stroke="${safeCol(p.col, '#e8e5df')}" stroke-width="0.6"/>`;
    for (const [a, b] of SSC.edges) {
      const A = sproj(a),
        B = sproj(b);
      svg += `<line x1="${A[0].toFixed(1)}" y1="${A[1].toFixed(1)}" x2="${B[0].toFixed(1)}" y2="${B[1].toFixed(1)}" stroke="#222" stroke-width="1"/>`;
    }
    for (const d of e.dims || []) {
      const A = sproj(d.a),
        B = sproj(d.b),
        A2 = sproj(sv3.add(d.a, d.off)),
        B2 = sproj(sv3.add(d.b, d.off));
      svg += `<path d="M${A[0]},${A[1]}L${A2[0]},${A2[1]}M${B[0]},${B[1]}L${B2[0]},${B2[1]}M${A2[0]},${A2[1]}L${B2[0]},${B2[1]}" stroke="#333" fill="none" stroke-width="0.8"/>`;
      svg += `<text x="${(A2[0] + B2[0]) / 2}" y="${(A2[1] + B2[1]) / 2 - 4}" font-size="11" text-anchor="middle" font-family="monospace">${Math.round(sv3.len(sv3.sub(d.b, d.a)))}</text>`;
    }
    svg += `<text x="12" y="${SH - 12}" font-size="12" font-family="sans-serif">${esc(e.name || 'Тело')} · ${SOL_VIEWS[ED.view].n} · масса ${Math.round(solidCalc(e).mass)} кг</text></svg>`;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  a.download = `${(e.name || 'тело').replace(/\s+/g, '_')}_${ED.view}.svg`;
  a.click();
}

/** Wires double solClick on a body in the plan and the «Открыть редактор» buttons. Called by app/boot.js. */
export function initSolidEditor() {
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('[data-solid-edit]');
    if (b) openSolidEditor(byId(+b.dataset.solidEdit));
  });
}
/** Test hooks (no DOM): apply a push/pull on a face of a body programmatically. */
export function solidPushFace(e, tag, d, mat) {
  const f = solidFaces(e).find(x => x.tag === tag);
  if (!f) return null;
  const loops = faceLoops(f);
  const F = csgFrame(f.n, f.polys[0].v[0]);
  const base = { F, pts: loops.outer.map(p => to2(F, p)) };
  if (loops.holes.length) base.holes = loops.holes.map(l => l.map(p => to2(F, p)));
  return d > 0
    ? addFeature(e, { ...base, op: 'add', t0: 0, t1: d, mat: mat || e.mat })
    : addFeature(e, { ...base, op: 'cut', t0: d, t1: 1 });
}
/** Test hook: a rectangle sketch on a face (centre cu, cv in the face frame, size w × h) pushed by d. */
export function solidPushRect(e, tag, cu, cv, w, h, d, op, mat) {
  const f = solidFaces(e).find(x => x.tag === tag);
  if (!f) return null;
  const F = csgFrame(f.n, f.polys[0].v[0]);
  const pts = rectPts([cu - w / 2, cv - h / 2], [cu + w / 2, cv + h / 2]);
  if (op === 'ins')
    return addFeature(e, { F, pts, op: 'ins', t0: Math.min(0, d), t1: Math.max(0, d), mat: mat || 'ply' });
  return d > 0
    ? addFeature(e, { F, pts, op: 'add', t0: 0, t1: d, mat: mat || e.mat })
    : addFeature(e, { F, pts, op: 'cut', t0: d, t1: 1 });
}
export const solidEditorState = ED;

