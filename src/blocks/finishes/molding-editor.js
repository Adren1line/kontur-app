/**
 * blocks/finishes/molding-editor
 *
 * The molding layout editor: an elevation of the wall face with its openings, where frames and lines are drawn,
 * moved and resized by hand (snapping to each other, to the openings and to the wall ends), and a generator that
 * fills the face with an arbitrary, also asymmetric, grid: column widths per zone («600 * 300 *»), rails between
 * zones at any heights, openings skipped, split around or framed. The result is the molding's own item list
 * (mode «custom»), still editable by hand afterwards.
 */
import { S } from '../../core/document.js';
import { $ } from '../../core/env.js';
import { add, fmtNum, mul, plural } from '../../core/geom.js';
import { changed, pushUndo } from '../../core/history.js';
import { apexXZ, byId, insetXZ, isArched, isRectOutline, opOutline, sideXZ, wallInfo } from '../building/index.js';
import { esc, log, openWindow } from '../uikit/index.js';
import {
  ML_CE,
  ML_CORNER,
  ML_DECOR,
  ML_DECOR_SZ,
  mlArc3,
  mlChains,
  mlFramePath,
  mlFrames,
  mlLayout,
  mlProf,
  mlSpline
} from './moldings.js';

/* ---------- geometry of the face ---------- */
/** Elevation frame of a molding: wall length, height, openings, and s ↔ x (x — left to right as seen from the face). */
function mleFace(e) {
  const w = byId(e.host);
  if (!w || w.type !== 'wall') return null;
  const wi = wallInfo(w);
  const L = wi.L,
    H = +w.h || S.ceil || 2700;
  const side = e.side || 1;
  // looking at side A (normal +n) the wall's u runs to the left
  const X = s => (side > 0 ? L - s : s);
  const ops = wi.ops.map(o => {
    const z0 = o.o.type === 'door' ? 0 : +o.o.sill || 0;
    const a = X(o.s0),
      b = X(o.s1);
    const r = {
      x0: Math.min(a, b),
      x1: Math.max(a, b),
      z0,
      z1: z0 + (+o.o.h || 2100),
      door: o.o.type === 'door',
      o: o.o
    };
    // an arched opening: its outline in the frame of the face (the arches are symmetric)
    if (!isRectOutline(o.o) && isArched(o.o)) r.outline = opOutline(o.o).map(([x, z]) => [x + (r.x0 + r.x1) / 2, z]);
    return r;
  });
  return { w, wi, L, H, side, X, ops };
}
/** Items of a molding in face coordinates (x, z); generated layouts are converted on the first edit. */
function mleItems(e, F) {
  if (e.mode === 'custom' && Array.isArray(e.items)) return e.items.map(it => mleToX(it, F));
  // the current generated layout as editable items
  const out = [];
  for (const it of mlLayout(e)) {
    if (it.hidden && it.box) {
      const a = F.X(it.box[0]),
        b = F.X(it.box[2]);
      out.push({
        k: 'f',
        x0: Math.min(a, b),
        x1: Math.max(a, b),
        z0: it.box[1],
        z1: it.box[3],
        c: 'elem',
        R: 0,
        ce: it.ce,
        cs: it.cs
      });
      continue;
    }
    if (it.piece || it.decor || it.hidden) continue;
    const xs = it.path.map(p => F.X(p[0])),
      zs = it.path.map(p => p[1]);
    if (it.frame)
      out.push({
        k: 'f',
        x0: Math.min(...xs),
        x1: Math.max(...xs),
        z0: Math.min(...zs),
        z1: Math.max(...zs),
        c: e.corner || 'miter',
        R: +e.R || 60
      });
    else out.push({ k: 'l', a: [xs[0], zs[0]], b: [xs[xs.length - 1], zs[zs.length - 1]] });
  }
  return out;
}
/** Stored item (s along the wall) → face item (x), and back. */
function mleToX(it, F) {
  const px = p => [F.X(p[0]), p[1]];
  if (it.k === 'f') {
    const a = F.X(it.s0),
      b = F.X(it.s1);
    return {
      k: 'f',
      x0: Math.min(a, b),
      x1: Math.max(a, b),
      z0: it.z0,
      z1: it.z1,
      c: it.c || 'miter',
      R: it.R ?? 60,
      ce: it.ce,
      cs: it.cs
    };
  }
  if (it.k === 'a') return { k: 'a', a: px(it.a), b: px(it.b), m: px(it.m) };
  if (it.k === 's') return { k: 's', pts: (it.pts || []).map(px) };
  if (it.k === 'o') return { k: 'o', t: it.t, x: F.X(it.s), z: it.z, w: it.w, h: it.h };
  if (it.k === 'd') return { k: 'd', a: px(it.a), b: px(it.b), off: it.off ?? -40 };
  return { k: 'l', a: px(it.a), b: px(it.b) };
}
function mleToS(it, F) {
  const r = v => Math.round(v * 10) / 10;
  const ps = p => [r(F.X(p[0])), r(p[1])];
  if (it.k === 'f') {
    const a = F.X(it.x0),
      b = F.X(it.x1);
    return {
      k: 'f',
      s0: r(Math.min(a, b)),
      s1: r(Math.max(a, b)),
      z0: r(it.z0),
      z1: r(it.z1),
      c: it.c,
      R: it.R,
      ce: it.ce,
      cs: it.cs
    };
  }
  if (it.k === 'a') return { k: 'a', a: ps(it.a), b: ps(it.b), m: ps(it.m) };
  if (it.k === 's') return { k: 's', pts: it.pts.map(ps) };
  if (it.k === 'o') return { k: 'o', t: it.t, s: r(F.X(it.x)), z: r(it.z), w: r(it.w), h: r(it.h) };
  if (it.k === 'd') return { k: 'd', a: ps(it.a), b: ps(it.b), off: it.off };
  return { k: 'l', a: ps(it.a), b: ps(it.b) };
}
/** Points of an item (for snapping, moving, mirroring, range). */
function mlePts(it) {
  if (it.k === 'f')
    return [
      [it.x0, it.z0],
      [it.x1, it.z1]
    ];
  if (it.k === 'a') return [it.a, it.m, it.b];
  if (it.k === 's') return it.pts;
  if (it.k === 'o')
    return [
      [it.x, it.z],
      [it.x - it.w / 2, it.z - it.h / 2],
      [it.x + it.w / 2, it.z + it.h / 2]
    ];
  return [it.a, it.b];
}
/** Moves an item by dx, dz (from its copy o). */
function mleShift(it, o, dx, dz) {
  const sh = p => [p[0] + dx, p[1] + dz];
  if (o.k === 'f') Object.assign(it, { x0: o.x0 + dx, x1: o.x1 + dx, z0: o.z0 + dz, z1: o.z1 + dz });
  else if (o.k === 'a') Object.assign(it, { a: sh(o.a), b: sh(o.b), m: sh(o.m) });
  else if (o.k === 's') it.pts = o.pts.map(sh);
  else if (o.k === 'o') Object.assign(it, { x: o.x + dx, z: o.z + dz });
  else Object.assign(it, { a: sh(o.a), b: sh(o.b) });
}

/* ---------- generator ---------- */
/**
 * Column widths of a zone from a spec: numbers are millimetres, «*» shares what is left equally, «2*» takes two
 * shares; an empty spec or «авто» gives frames about `auto` wide.
 */
function mleCols(spec, W, gap, auto = 800) {
  const t = String(spec || '')
    .trim()
    .toLowerCase()
    .replace(/,/g, ' ');
  if (!t || t === 'авто' || t === 'auto') {
    const n = Math.max(1, Math.round((W + gap) / (auto + gap)));
    return Array(n).fill((W - (n - 1) * gap) / n);
  }
  const toks = t.split(/\s+/).filter(Boolean);
  let fixed = 0,
    shares = 0;
  const parsed = toks.map(k => {
    const m = /^(\d*(?:\.\d+)?)\*$/.exec(k);
    if (m) {
      const s = m[1] ? +m[1] : 1;
      shares += s;
      return { s };
    }
    const v = Math.max(0, parseFloat(k) || 0);
    fixed += v;
    return { v };
  });
  const free = W - fixed - (parsed.length - 1) * gap;
  return parsed.map(p => (p.s ? (shares ? (Math.max(0, free) * p.s) / shares : 0) : p.v));
}
/**
 * Generates face items. g: {x0, x1, z0, z1, rails: [z…], cols: ['spec' per zone, the last repeats], gap, vgap,
 * ops: 'skip' | 'split' | 'keep', wrap: frame the openings, wrapOff, c, R}.
 */
function mleGenerate(F, g, pw) {
  const out = [];
  const rails = (g.rails || []).filter(z => z > g.z0 + 50 && z < g.z1 - 50).sort((a, b) => a - b);
  const bounds = [g.z0, ...rails, g.z1];
  // with the openings framed, the other frames keep clear of that frame too
  const og = g.wrap ? Math.max(g.opGap, g.wrapOff + pw + g.gap) : g.opGap;
  const ops = F.ops.map(o => ({ ...o, X0: o.x0 - og, X1: o.x1 + og, Z0: o.z0 - og, Z1: o.z1 + og }));
  const MIN = 120;
  const frame = (x0, z0, x1, z1) => {
    if (x1 - x0 >= MIN && z1 - z0 >= MIN) out.push({ k: 'f', x0, x1, z0, z1, c: g.c, R: g.R, ce: g.ce, cs: g.cs });
  };
  // a cell, possibly cut around the openings that cross it
  const cell = (x0, z0, x1, z1) => {
    const hit = ops.filter(o => o.X0 < x1 && o.X1 > x0 && o.Z0 < z1 && o.Z1 > z0);
    if (!hit.length || g.ops === 'keep') return frame(x0, z0, x1, z1);
    if (g.ops === 'skip') return;
    // split: the parts of the cell left / right of the openings at full height, and above / below each one
    const xs = [x0, ...hit.flatMap(o => [Math.max(x0, o.X0), Math.min(x1, o.X1)]), x1].sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i++) {
      const a = xs[i],
        b = xs[i + 1];
      if (b - a < MIN) continue;
      const inside = hit.filter(o => o.X0 < b - 1 && o.X1 > a + 1);
      if (!inside.length) {
        frame(a, z0, b, z1);
        continue;
      }
      const lo = Math.max(...inside.map(o => o.Z1)),
        hi = Math.min(...inside.map(o => o.Z0));
      if (z1 - lo >= MIN) frame(a, Math.max(z0, lo), b, z1);
      if (hi - z0 >= MIN) frame(a, z0, b, Math.min(z1, hi));
    }
  };
  for (let zi = 0; zi + 1 < bounds.length; zi++) {
    const zA = bounds[zi] + (zi > 0 ? pw / 2 + g.vgap : 0),
      zB = bounds[zi + 1] - (zi + 1 < bounds.length - 1 ? pw / 2 + g.vgap : 0);
    if (zB - zA < MIN) continue;
    const spec = g.cols[Math.min(zi, g.cols.length - 1)];
    const ws = mleCols(spec, g.x1 - g.x0, g.gap, g.auto || 800);
    let x = g.x0;
    for (const w of ws) {
      if (w > 1) cell(x, zA, x + w, zB);
      x += w + g.gap;
    }
  }
  // rails, cut at the openings
  for (const z of rails) {
    let segs = [[g.x0 - g.railExt, g.x1 + g.railExt]];
    for (const o of ops)
      if (z > o.Z0 && z < o.Z1)
        segs = segs.flatMap(([a, b]) =>
          o.X1 <= a || o.X0 >= b
            ? [[a, b]]
            : [
                [a, o.X0],
                [o.X1, b]
              ].filter(([p, q]) => q - p > 60)
        );
    for (const [a, b] of segs) out.push({ k: 'l', a: [Math.max(0, a), z], b: [Math.min(F.L, b), z] });
  }
  // frames around the openings (a door's frame is open at the floor: three lines)
  if (g.wrap)
    for (const o of F.ops) {
      const d = g.wrapOff + pw / 2;
      const x0 = o.x0 - d,
        x1 = o.x1 + d,
        z1 = o.z1 + d;
      if (o.outline) out.push(...mleArchFrame(o, d));
      else if (o.door || o.z0 - d < 20)
        out.push(
          { k: 'l', a: [x0, 0], b: [x0, z1] },
          { k: 'l', a: [x0, z1], b: [x1, z1] },
          { k: 'l', a: [x1, z1], b: [x1, 0] }
        );
      else out.push({ k: 'f', x0, x1, z0: o.z0 - d, z1, c: 'miter', R: 0 });
    }
  return out;
}

/**
 * The molding round an arched opening at the distance d from its edge: the straight sides, the curve (one arc, two arcs of a pointed arch, a spline
 * for the others) and the bottom, if the opening does not stand on the floor.
 */
function mleArchFrame(o, d) {
  const q = insetXZ(o.outline, -d),
    L = sideXZ(q, false),
    R = sideXZ(q, true),
    top = apexXZ(q);
  const zb = o.z0 - d < 20 ? 0 : o.z0 - d;
  const out = [
    { k: 'l', a: [L.x, zb], b: [L.x, L.z1] },
    { k: 'l', a: [R.x, L.z1], b: [R.x, zb] }
  ];
  const s = o.o.shape;
  if (s === 'arch' || s === 'segment') out.push({ k: 'a', a: [L.x, L.z1], m: top, b: [R.x, R.z1] });
  else {
    // the curve from left to right
    const pts = q.filter(p => p[1] > L.z1 + 0.5).sort((a, b) => a[0] - b[0]);
    const half = pts.filter(p => p[0] < top[0] - 1);
    if (s === 'gothic' && half.length) {
      const m = half[half.length >> 1];
      out.push({ k: 'a', a: [L.x, L.z1], m, b: top }, { k: 'a', a: top, m: [2 * top[0] - m[0], m[1]], b: [R.x, R.z1] });
    } else {
      const st = Math.max(1, Math.floor(pts.length / 10));
      out.push({
        k: 's',
        pts: [[L.x, L.z1], ...pts.filter((p, i) => i % st === st - 1 && i < pts.length - 1), [R.x, R.z1]]
      });
    }
  }
  if (zb > 0) out.push({ k: 'l', a: [L.x, zb], b: [R.x, zb] });
  return out;
}

/* ---------- the dialog ---------- */
const MLE = {
  e: null,
  F: null,
  items: [],
  sel: -1,
  tool: 'sel',
  drag: null,
  k: 1,
  gen: null,
  spl: null,
  decor: 'rosette',
  anno: false,
  key: null
};
const MLE_TOOLS = { sel: 'Выбор', f: 'Рамка', l: 'Линия', a: 'Дуга', s: 'Сплайн', o: 'Декор', d: 'Размер' };

export function openMoldingEditor(e) {
  const F = mleFace(e);
  if (!F) return log('Молдинг не на стене', true);
  MLE.e = e;
  MLE.F = F;
  MLE.items = mleItems(e, F);
  MLE.sel = -1;
  MLE.tool = 'sel';
  MLE.spl = null;
  MLE.anno = !!e.anno;
  const pr = mlProf(e.prof);
  MLE.pw = Math.max(...pr.pts.map(p => p[1]));
  MLE.gen = Object.assign(
    {
      x0: 150,
      x1: Math.round(F.L - 150),
      z0: 160,
      z1: Math.round(F.H - 200),
      rails: e.mode === 'frames' ? '' : String(+e.railZ || 900),
      cols: 'авто',
      gap: 100,
      vgap: 100,
      ops: 'split',
      opGap: 100,
      wrap: false,
      wrapOff: 60,
      c: e.corner || 'miter',
      R: +e.R || 60,
      ce: e.ce || 'square',
      cs: +e.cs || 80,
      railExt: 0
    },
    e.gen || {}
  );
  if (MLE.key) document.removeEventListener('keydown', MLE.key, true);
  const win = openWindow({
    id: 'mledlg',
    title: 'Раскладка молдингов',
    sub: `${pr.name} · стена ${Math.round(F.L)} × ${Math.round(F.H)} мм, сторона ${F.side > 0 ? 'А' : 'Б'}`,
    size: 'xl',
    cls: 'mlewin',
    closeId: 'mleX',
    // the three main buttons stay in the header, the rest is in «⋮»; the tools and the dimensions switch are a bar above the drawing
    actions: [
      {
        n: 'Готово',
        id: 'mleOk',
        pri: true,
        a: w => {
          mleApply();
          w.close();
        }
      },
      { n: 'Удалить', id: 'mleDel', title: 'Удалить выбранное (Delete)', a: () => mleDelete() },
      { n: 'Копия', id: 'mleDup', title: 'Копия выбранного правее', a: () => mleDuplicate() },
      { n: 'Отразить', id: 'mleMir', title: 'Отразить всю раскладку по ширине стены', a: () => mleMirror(F) },
      { n: 'Очистить', id: 'mleClr', a: () => mleClear() }
    ],
    body: `<div class="mle-bar"><div class="seg" id="mleTools">${Object.entries(MLE_TOOLS)
      .map(([k, n]) => `<button data-t="${k}">${n}</button>`)
      .join('')}</div>
   <label class="chk mle-anno" title="Цепочки размеров: отступы рамок от краёв стены и между собой, высоты от пола"><input type="checkbox" id="mleAnno" ${MLE.anno ? 'checked' : ''}> Размеры отступов</label></div>
   <div class="mle-view"><svg id="mleSvg"></svg><div class="mle-tip" id="mleTip"></div></div>`,
    right: `<div class="mle-side">
    <section><h4>Выбранное</h4><div id="mleSel"></div></section>
    <section id="mleDecS"><h4>Лепной декор</h4><label>Элемент <select id="mleDecK">${Object.entries(ML_DECOR)
      .map(([k, n]) => `<option value="${k}">${esc(n)}</option>`)
      .join(
        ''
      )}</select></label><p class="hint">Инструмент «Декор» — щелчок по стене ставит выбранный элемент; размеры — в «Выбранном».</p></section>
    <section><h4>Генератор</h4>
     <label>Колонки по зонам <input type="text" id="mgCols" placeholder="авто"></label>
     <p class="hint">Ширины в мм через пробел, «*» — остаток поровну, «2*» — две доли. Зоны снизу вверх через «|»: <code>* 400 *&nbsp;|&nbsp;600 * 600</code>.</p>
     <label>Пояски, высоты <input type="text" id="mgRails" placeholder="900, 2100"></label>
     <div class="two"><label>Слева <input type="number" id="mgX0"></label><label>Справа до <input type="number" id="mgX1"></label></div>
     <div class="two"><label>Низ <input type="number" id="mgZ0"></label><label>Верх <input type="number" id="mgZ1"></label></div>
     <div class="two"><label>Между рамками <input type="number" id="mgGap"></label><label>Зазор у пояска <input type="number" id="mgVgap"></label></div>
     <label>Проёмы <select id="mgOps"><option value="split">рамки обходят проём</option><option value="skip">рамку на проёме убрать</option><option value="keep">не учитывать</option></select></label>
     <div class="two"><label>Отступ от проёма <input type="number" id="mgOpGap"></label><label>Углы <select id="mgC">${Object.entries(
       ML_CORNER
     )
       .map(([k, n]) => `<option value="${k}">${esc(n)}</option>`)
       .join('')}</select></label></div>
     <div class="two"><label>Радиус <input type="number" id="mgR"></label><label class="chk"><input type="checkbox" id="mgWrap"> обрамить проёмы</label></div>
     <div class="two"><label>Угловой элемент <select id="mgCe">${Object.entries(ML_CE)
       .map(([k, n]) => `<option value="${k}">${esc(n)}</option>`)
       .join('')}</select></label><label>Его размер <input type="number" id="mgCs"></label></div>
     <button class="btn" id="mgGo">Заполнить стену</button>
     <p class="hint">Генератор заменяет раскладку; дальше её можно править руками: тянуть рамки и углы, дорисовывать, удалять.</p>
    </section>
   </div>`,
    onClose: () => {
      if (MLE.key) document.removeEventListener('keydown', MLE.key, true);
      MLE.key = null;
    }
  });
  const m = win.el;
  const G = MLE.gen;
  const bindG = (id, key, num) => {
    const el = m.querySelector('#' + id);
    if (el.type === 'checkbox') el.checked = !!G[key];
    else el.value = G[key];
    el.onchange = () => {
      G[key] = el.type === 'checkbox' ? el.checked : num ? +el.value || 0 : el.value;
    };
  };
  bindG('mgCols', 'cols');
  bindG('mgRails', 'rails');
  bindG('mgX0', 'x0', 1);
  bindG('mgX1', 'x1', 1);
  bindG('mgZ0', 'z0', 1);
  bindG('mgZ1', 'z1', 1);
  bindG('mgGap', 'gap', 1);
  bindG('mgVgap', 'vgap', 1);
  bindG('mgOps', 'ops');
  bindG('mgOpGap', 'opGap', 1);
  bindG('mgC', 'c');
  bindG('mgR', 'R', 1);
  bindG('mgWrap', 'wrap');
  bindG('mgCe', 'ce');
  bindG('mgCs', 'cs', 1);
  const dk = m.querySelector('#mleDecK');
  dk.value = MLE.decor;
  dk.onchange = () => {
    MLE.decor = dk.value;
    const it = MLE.items[MLE.sel];
    if (it && it.k === 'o') {
      it.t = dk.value;
      [it.w, it.h] = ML_DECOR_SZ[it.t] || [200, 200];
    }
    mleRender();
  };
  m.querySelector('#mleAnno').onchange = ev => {
    MLE.anno = ev.target.checked;
    mleRender();
  };
  m.querySelector('#mgGo').onclick = () => {
    MLE.items = mleGenerate(
      F,
      {
        ...G,
        rails: String(G.rails || '')
          .split(/[,;\s]+/)
          .map(Number)
          .filter(v => v > 0),
        cols: String(G.cols || '')
          .split('|')
          .map(s => s.trim())
      },
      MLE.pw
    );
    MLE.sel = -1;
    mleRender();
  };
  m.querySelector('#mleTools').onclick = ev => {
    const b = ev.target.closest('button');
    if (b) {
      MLE.tool = b.dataset.t;
      mleRender();
    }
  };
  const close = () => win.close();
  const key = ev => {
    if (m.hidden) return;
    if (ev.target.closest && ev.target.closest('input,select,textarea')) return;
    if (ev.key === 'Delete' || ev.key === 'Backspace') {
      mleDelete();
      ev.preventDefault();
      ev.stopPropagation();
    } else if (ev.key === 'Enter' && MLE.spl) {
      mleEndSpline();
      ev.preventDefault();
      ev.stopPropagation();
    } else if (ev.key === 'Escape') {
      if (MLE.spl) {
        MLE.spl = null;
        mleRender();
      } else if (MLE.tool !== 'sel' || MLE.sel >= 0) {
        MLE.tool = 'sel';
        MLE.sel = -1;
        mleRender();
      } else close();
      ev.stopPropagation();
    }
  };
  MLE.key = key;
  document.addEventListener('keydown', key, true);
  mleBindSvg(m.querySelector('#mleSvg'));
  mleRender();
}
/** Puts a copy of the selected item to the right of it and selects the copy. */
function mleDuplicate() {
  const it = MLE.items[MLE.sel];
  if (!it) return;
  const c = JSON.parse(JSON.stringify(it));
  const xs = mlePts(it).map(p => p[0]);
  const w = Math.max(...xs) - Math.min(...xs) + 100 || 300;
  mleShift(c, JSON.parse(JSON.stringify(it)), w, 0);
  MLE.items.push(c);
  MLE.sel = MLE.items.length - 1;
  mleRender();
}
/** Mirrors the whole layout across the width of the wall face `F`. */
function mleMirror(F) {
  const L = F.L;
  const mx = p => [L - p[0], p[1]];
  for (const it of MLE.items)
    if (it.k === 'f') [it.x0, it.x1] = [L - it.x1, L - it.x0];
    else if (it.k === 'o') it.x = L - it.x;
    else if (it.k === 's') it.pts = it.pts.map(mx);
    else {
      it.a = mx(it.a);
      it.b = mx(it.b);
      if (it.m) it.m = mx(it.m);
    }
  mleRender();
}
/** Removes every item of the layout. */
function mleClear() {
  MLE.items = [];
  MLE.sel = -1;
  mleRender();
}
function mleDelete() {
  if (MLE.sel < 0) return;
  MLE.items.splice(MLE.sel, 1);
  MLE.sel = -1;
  mleRender();
}
/** Writes the items into the molding (mode «custom»), with its range on the wall for the plan. */
function mleApply() {
  const e = MLE.e,
    F = MLE.F;
  pushUndo();
  e.mode = 'custom';
  e.items = MLE.items.map(it => mleToS(it, F));
  e.gen = { ...MLE.gen };
  e.anno = MLE.anno;
  const ss = e.items.flatMap(it =>
    it.k === 'f'
      ? [it.s0, it.s1]
      : it.k === 'o'
        ? [it.s - it.w / 2, it.s + it.w / 2]
        : it.k === 's'
          ? it.pts.map(p => p[0])
          : it.k === 'a'
            ? [it.a[0], it.b[0], it.m[0]]
            : [it.a[0], it.b[0]]
  );
  if (ss.length) {
    e.s0 = Math.max(0, Math.floor(Math.min(...ss)));
    e.s1 = Math.min(Math.round(F.L), Math.ceil(Math.max(...ss)));
  }
  changed();
  const L = mlLayout(e);
  log(
    `Молдинги: ${mlFrames(L)} ${plural(mlFrames(L), 'рамка', 'рамки', 'рамок')}, линии и кривые ${L.filter(x => x.rail).length} шт, декор ${L.filter(x => x.decor).length} шт, ${fmtNum(L.reduce((a, x) => a + x.len, 0) / 1000, 2)} м`
  );
}

/* ---------- drawing and interaction ---------- */
const MLE_PAD = 60;
function mleView() {
  const svg = $('#mleSvg');
  const r = svg.getBoundingClientRect();
  const F = MLE.F;
  const W = Math.max(200, r.width),
    H = Math.max(200, r.height);
  const k = Math.min((W - 2 * MLE_PAD) / F.L, (H - 2 * MLE_PAD) / F.H);
  const ox = (W - F.L * k) / 2,
    oy = (H + F.H * k) / 2;
  return { W, H, k, sx: x => ox + x * k, sy: z => oy - z * k, wx: px => (px - ox) / k, wz: py => (oy - py) / k };
}
/** SVG path (screen) of a line item: frame, line, arc or spline. */
function mleItemD(it, V) {
  const { sx, sy } = V;
  const pl = pts => pts.map((p, j) => `${j ? 'L' : 'M'}${sx(p[0]).toFixed(1)} ${sy(p[1]).toFixed(1)}`).join('');
  if (it.k === 'f') {
    if (it.c === 'elem') {
      const g = (+it.cs || 80) / 2 + 2;
      return (
        pl([
          [it.x0 + g, it.z0],
          [it.x1 - g, it.z0]
        ]) +
        pl([
          [it.x1, it.z0 + g],
          [it.x1, it.z1 - g]
        ]) +
        pl([
          [it.x1 - g, it.z1],
          [it.x0 + g, it.z1]
        ]) +
        pl([
          [it.x0, it.z1 - g],
          [it.x0, it.z0 + g]
        ])
      );
    }
    return pl(mlFramePath(it.x0, it.z0, it.x1, it.z1, it.c, it.R)) + 'Z';
  }
  if (it.k === 'a') return pl(mlArc3(it.a, it.m, it.b));
  if (it.k === 's') return pl(mlSpline(it.pts));
  return pl([it.a, it.b]);
}
/** SVG of a decor element (or a corner element of a frame) at x, z of size w × h. */
function mleDecorSvg(t, x, z, w, h, V, cls) {
  const { sx, sy, k } = V;
  const cx = sx(x),
    cy = sy(z),
    rx = (w * k) / 2,
    ry = (h * k) / 2;
  if (t === 'rosette' || t === 'ce_rosette' || t === 'ring')
    return `<g class="${cls}"><circle cx="${cx}" cy="${cy}" r="${rx}"/><circle cx="${cx}" cy="${cy}" r="${rx * (t === 'ring' ? 0.72 : 0.55)}"/>${t === 'ring' ? '' : `<circle cx="${cx}" cy="${cy}" r="${rx * 0.18}"/>`}</g>`;
  if (t === 'oval' || t === 'shield')
    return `<g class="${cls}"><ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/><ellipse cx="${cx}" cy="${cy}" rx="${rx * 0.65}" ry="${ry * 0.65}"/>${t === 'shield' ? `<path d="M${cx - rx} ${cy - ry * 0.8}H${cx + rx}M${cx - rx} ${cy + ry * 0.8}H${cx + rx}"/>` : ''}</g>`;
  if (t === 'leaf')
    return `<g class="${cls}"><path d="M${cx} ${cy + ry}L${cx + rx} ${cy + ry * 0.2}L${cx + rx * 0.4} ${cy - ry}L${cx - rx * 0.4} ${cy - ry}L${cx - rx} ${cy + ry * 0.2}Z M${cx} ${cy + ry}V${cy - ry * 0.9}"/></g>`;
  if (t === 'console')
    return `<g class="${cls}"><path d="M${cx - rx} ${cy - ry}H${cx + rx}V${cy - ry + 30 * k}H${cx - rx}Z M${cx - rx * 0.8} ${cy - ry + 30 * k}V${cy + ry}H${cx + rx * 0.8}V${cy - ry + 30 * k}"/><circle cx="${cx}" cy="${cy + ry * 0.4}" r="${rx * 0.5}"/></g>`;
  // corner elements: a square with a boss or a leaf
  return `<g class="${cls}"><rect x="${cx - rx}" y="${cy - ry}" width="${rx * 2}" height="${ry * 2}"/>${t === 'ce_leaf' ? `<path d="M${cx - rx * 0.6} ${cy + ry * 0.6}Q${cx + rx * 0.6} ${cy + ry * 0.4} ${cx + rx * 0.4} ${cy - rx * 0.6}Q${cx - rx * 0.2} ${cy - ry * 0.2} ${cx - rx * 0.6} ${cy + ry * 0.6}Z"/>` : `<circle cx="${cx}" cy="${cy}" r="${rx * 0.5}"/>`}</g>`;
}
function mleRender() {
  const svg = $('#mleSvg');
  if (!svg) return;
  const V = mleView(),
    F = MLE.F;
  MLE.V = V;
  document.querySelectorAll('#mleTools button').forEach(b => b.classList.toggle('on', b.dataset.t === MLE.tool));
  svg.setAttribute('viewBox', `0 0 ${V.W} ${V.H}`);
  const { sx, sy, k } = V;
  let s = '';
  s += `<rect x="${sx(0)}" y="${sy(F.H)}" width="${F.L * k}" height="${F.H * k}" class="mle-wall"/>`;
  if (k * 100 > 9) {
    let g = '';
    for (let x = 100; x < F.L; x += 100) g += `M${sx(x).toFixed(1)} ${sy(0)}V${sy(F.H)}`;
    for (let z = 100; z < F.H; z += 100) g += `M${sx(0)} ${sy(z).toFixed(1)}H${sx(F.L)}`;
    s += `<path d="${g}" class="mle-grid"/>`;
  }
  for (const o of F.ops)
    s += `${o.outline ? `<polygon points="${o.outline.map(([x, z]) => sx(x).toFixed(1) + ',' + sy(z).toFixed(1)).join(' ')}" class="mle-op"/>` : `<rect x="${sx(o.x0)}" y="${sy(o.z1)}" width="${(o.x1 - o.x0) * k}" height="${(o.z1 - o.z0) * k}" class="mle-op"/>`}<text x="${sx((o.x0 + o.x1) / 2)}" y="${sy((o.z0 + o.z1) / 2)}" class="mle-opt">${o.door ? 'дверь' : 'окно'} ${Math.round(o.x1 - o.x0)}×${Math.round(o.z1 - o.z0)}</text>`;
  const pwk = Math.max(2, MLE.pw * k);
  MLE.items.forEach((it, i) => {
    const on = i === MLE.sel;
    if (it.k === 'o') {
      s += mleDecorSvg(it.t, it.x, it.z, it.w, it.h, V, `mle-dec${on ? ' on' : ''}`).replace(
        '<g ',
        `<g data-i="${i}" `
      );
      s += `<rect x="${sx(it.x - it.w / 2)}" y="${sy(it.z + it.h / 2)}" width="${it.w * k}" height="${it.h * k}" class="mle-hit" data-i="${i}"/>`;
      return;
    }
    if (it.k === 'd') {
      s += mleDimSvg(
        V,
        it.a[0],
        it.a[1],
        it.b[0],
        it.b[1],
        it.off ?? -40,
        Math.round(Math.hypot(it.b[0] - it.a[0], it.b[1] - it.a[1])),
        false,
        on ? 'on' : 'user'
      );
      s += `<path d="M${sx(it.a[0])} ${sy(it.a[1])}L${sx(it.b[0])} ${sy(it.b[1])}" class="mle-hitl" data-i="${i}"/>`;
      return;
    }
    const d = mleItemD(it, V);
    s += `<path d="${d}" class="mle-pb${on ? ' on' : ''}" stroke-width="${pwk.toFixed(1)}" data-i="${i}"/><path d="${d}" class="mle-ax${on ? ' on' : ''}" data-i="${i}"/>`;
    if (it.k === 'f' && it.c === 'elem') {
      const cs = +it.cs || 80;
      for (const [x, z] of [
        [it.x0, it.z0],
        [it.x1, it.z0],
        [it.x1, it.z1],
        [it.x0, it.z1]
      ])
        s += mleDecorSvg('ce_' + (it.ce || 'square'), x, z, cs, cs, V, `mle-dec${on ? ' on' : ''}`).replace(
          '<g ',
          `<g data-i="${i}" `
        );
    }
  });
  // the chains of offsets (when switched on)
  if (MLE.anno)
    for (const d of mlChains(MLE.items, F.L, F.H))
      s += mleDimSvg(
        V,
        d.a[0],
        d.a[1],
        d.b[0],
        d.b[1],
        d.off,
        Math.round(Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1])),
        false,
        'anno'
      );
  const it = MLE.items[MLE.sel];
  if (it) {
    for (const [hk, x, z] of mleHandles(it))
      s += `<rect x="${sx(x) - 5}" y="${sy(z) - 5}" width="10" height="10" class="mle-h" data-h="${hk}"/>`;
    if (it.k === 'f') {
      s += mleDimSvg(V, it.x0, it.z0, it.x1, it.z0, -22, Math.round(it.x1 - it.x0));
      s += mleDimSvg(V, it.x1, it.z0, it.x1, it.z1, -22, Math.round(it.z1 - it.z0));
      if (!MLE.anno) {
        s += mleDimSvg(V, 0, it.z0, it.x0, it.z0, 40, Math.round(it.x0), true);
        s += mleDimSvg(V, it.x1, it.z1, F.L, it.z1, -40, Math.round(F.L - it.x1), true);
        s += mleDimSvg(V, it.x0, 0, it.x0, it.z0, -40, Math.round(it.z0), true);
      }
    } else if (it.k === 'l')
      s += mleDimSvg(
        V,
        it.a[0],
        it.a[1],
        it.b[0],
        it.b[1],
        18,
        Math.round(Math.hypot(it.b[0] - it.a[0], it.b[1] - it.a[1]))
      );
    else if (it.k === 'o') {
      s += mleDimSvg(V, 0, it.z, it.x, it.z, 0, Math.round(it.x), true);
      s += mleDimSvg(V, it.x, 0, it.x, it.z, 0, Math.round(it.z), true);
    }
  }
  if (MLE.spl && MLE.spl.length) {
    const pts = MLE.spl.concat(MLE.splCur ? [MLE.splCur] : []);
    s += `<path d="${mleItemD({ k: 's', pts }, V)}" class="mle-ghost"/>`;
    for (const p of MLE.spl) s += `<circle cx="${sx(p[0])}" cy="${sy(p[1])}" r="3.5" class="mle-sp"/>`;
  }
  if (MLE.drag && MLE.drag.ghost) s += MLE.drag.ghost;
  s += mleDimSvg(V, 0, 0, F.L, 0, -30, Math.round(F.L), true);
  s += mleDimSvg(V, 0, F.H, 0, 0, -30, Math.round(F.H), true);
  svg.innerHTML = s;
  mleSelPanel();
  const L = MLE.items;
  const tips = {
    f: 'Рамка: протяните прямоугольник. Привязка к рамкам, проёмам и краям стены.',
    l: 'Линия: протяните от точки до точки; почти горизонтальная или вертикальная выпрямляется.',
    a: 'Дуга: протяните хорду от начала до конца, затем тяните среднюю ручку — изгиб.',
    s: 'Сплайн: щелчками ставьте точки кривой; Enter или двойной щелчок — готово, Esc — отмена.',
    o: 'Декор: щелчок по стене ставит элемент, выбранный справа («Лепной декор»).',
    d: 'Размер: протяните от точки до точки — размер останется на раскладке и попадёт на развёртку.'
  };
  $('#mleTip').textContent =
    tips[MLE.tool] ||
    `Рамок ${L.filter(x => x.k === 'f').length}, линий и кривых ${L.filter(x => x.k === 'l' || x.k === 'a' || x.k === 's').length}, декора ${L.filter(x => x.k === 'o').length}, размеров ${L.filter(x => x.k === 'd').length}. Тяните элементы и ручки; Delete — удалить; Esc — снять выбор.`;
}
function mleDimSvg(V, x0, z0, x1, z1, off, txt, faint, cls = '') {
  const a = [V.sx(x0), V.sy(z0)],
    b = [V.sx(x1), V.sy(z1)];
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (L < 14) return '';
  const ux = (b[0] - a[0]) / L,
    uy = (b[1] - a[1]) / L,
    nx = uy,
    ny = -ux;
  const A = [a[0] + nx * off, a[1] + ny * off],
    B = [b[0] + nx * off, b[1] + ny * off];
  const ang = (Math.atan2(uy, ux) * 180) / Math.PI;
  const rot = ang > 90 || ang < -90 ? ang + 180 : ang;
  const sg = Math.sign(off) || 1;
  const mx = (A[0] + B[0]) / 2 + nx * 4 * sg,
    my = (A[1] + B[1]) / 2 + ny * 4 * sg;
  return `<g class="mle-dim${faint ? ' faint' : ''}${cls ? ' ' + cls : ''}"><path d="M${esc(a[0])} ${esc(a[1])}L${A[0]} ${A[1]}M${b[0]} ${b[1]}L${B[0]} ${B[1]}M${A[0]} ${A[1]}L${B[0]} ${B[1]}"/><path class="tk" d="M${A[0] - 3} ${A[1] + 3}L${A[0] + 3} ${A[1] - 3}M${B[0] - 3} ${B[1] + 3}L${B[0] + 3} ${B[1] - 3}"/><text x="${mx}" y="${my}" transform="rotate(${rot} ${mx} ${my})" dominant-baseline="${sg > 0 ? 'text-before-edge' : 'text-after-edge'}">${txt}</text></g>`;
}
function mleHandles(it) {
  if (it.k === 'f')
    return [
      ['x0z0', it.x0, it.z0],
      ['x1z0', it.x1, it.z0],
      ['x1z1', it.x1, it.z1],
      ['x0z1', it.x0, it.z1],
      ['x0', it.x0, (it.z0 + it.z1) / 2],
      ['x1', it.x1, (it.z0 + it.z1) / 2],
      ['z0', (it.x0 + it.x1) / 2, it.z0],
      ['z1', (it.x0 + it.x1) / 2, it.z1]
    ];
  if (it.k === 'a')
    return [
      ['a', it.a[0], it.a[1]],
      ['m', it.m[0], it.m[1]],
      ['b', it.b[0], it.b[1]]
    ];
  if (it.k === 's') return it.pts.map((p, i) => ['p' + i, p[0], p[1]]);
  if (it.k === 'o') return [['ow', it.x + it.w / 2, it.z + it.h / 2]];
  return [
    ['a', it.a[0], it.a[1]],
    ['b', it.b[0], it.b[1]]
  ];
}
/** Snap values: wall ends, floor / top, openings, other items. */
function mleSnapLines(skip) {
  const F = MLE.F;
  const xs = [0, F.L],
    zs = [0, F.H];
  for (const o of F.ops) {
    xs.push(o.x0, o.x1);
    zs.push(o.z0, o.z1);
  }
  MLE.items.forEach((it, i) => {
    if (i === skip) return;
    for (const p of mlePts(it)) {
      xs.push(p[0]);
      zs.push(p[1]);
    }
  });
  return { xs, zs };
}
function mleSnap(v, list, tol) {
  let best = null,
    bd = tol;
  for (const c of list) {
    const d = Math.abs(c - v);
    if (d < bd) {
      bd = d;
      best = c;
    }
  }
  return best != null ? best : Math.round(v / 10) * 10;
}
/** Finishes the spline being drawn. */
function mleEndSpline() {
  const pts = MLE.spl || [];
  MLE.spl = null;
  MLE.splCur = null;
  if (pts.length >= 2) {
    MLE.items.push({ k: 's', pts });
    MLE.sel = MLE.items.length - 1;
  }
  mleRender();
}
function mleBindSvg(svg) {
  const pt = ev => {
    const r = svg.getBoundingClientRect();
    const V = MLE.V;
    const cl = (v, a, b) => Math.max(a, Math.min(b, v));
    return [cl(V.wx(ev.clientX - r.left), 0, MLE.F.L), cl(V.wz(ev.clientY - r.top), 0, MLE.F.H)];
  };
  const snapPt = (x, z, skip = -1) => {
    const tol = 8 / MLE.V.k;
    const S_ = mleSnapLines(skip);
    return [mleSnap(x, S_.xs, tol), mleSnap(z, S_.zs, tol)];
  };
  svg.ondblclick = () => {
    if (MLE.spl) mleEndSpline();
  };
  svg.onpointerdown = ev => {
    const [x, z] = pt(ev);
    svg.setPointerCapture(ev.pointerId);
    const h = ev.target.dataset && ev.target.dataset.h;
    if (h && MLE.sel >= 0) {
      MLE.drag = { kind: 'h', h, it0: JSON.parse(JSON.stringify(MLE.items[MLE.sel])) };
      return;
    }
    if (MLE.tool === 's') {
      const p = snapPt(x, z);
      if (!MLE.spl) MLE.spl = [];
      const last = MLE.spl[MLE.spl.length - 1];
      if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 5) MLE.spl.push(p);
      mleRender();
      return;
    }
    if (MLE.tool === 'o') {
      const p = snapPt(x, z);
      const [w, hh] = ML_DECOR_SZ[MLE.decor] || [200, 200];
      MLE.items.push({ k: 'o', t: MLE.decor, x: p[0], z: p[1], w, h: hh });
      MLE.sel = MLE.items.length - 1;
      mleRender();
      return;
    }
    if (MLE.tool === 'f' || MLE.tool === 'l' || MLE.tool === 'a' || MLE.tool === 'd') {
      MLE.drag = { kind: MLE.tool, p0: snapPt(x, z) };
      return;
    }
    const g = ev.target.closest && ev.target.closest('[data-i]');
    const i = g ? +g.dataset.i : -1;
    MLE.sel = i;
    if (i >= 0) MLE.drag = { kind: 'move', p0: [x, z], it0: JSON.parse(JSON.stringify(MLE.items[i])) };
    mleRender();
  };
  svg.onpointermove = ev => {
    const V = MLE.V;
    if (MLE.spl && !MLE.drag) {
      MLE.splCur = snapPt(...pt(ev));
      mleRender();
      return;
    }
    const D = MLE.drag;
    if (!D) return;
    const tol = 8 / V.k;
    let [x, z] = pt(ev);
    const S_ = mleSnapLines(D.kind === 'move' || D.kind === 'h' ? MLE.sel : -1);
    if (D.kind === 'f' || D.kind === 'l' || D.kind === 'a' || D.kind === 'd') {
      x = mleSnap(x, S_.xs, tol);
      z = mleSnap(z, S_.zs, tol);
      if (D.kind !== 'f') {
        if (Math.abs(z - D.p0[1]) < Math.abs(x - D.p0[0]) * 0.18) z = D.p0[1];
        else if (Math.abs(x - D.p0[0]) < Math.abs(z - D.p0[1]) * 0.18) x = D.p0[0];
      }
      if (D.kind === 'l' || D.kind === 'd') {
        D.cur =
          D.kind === 'd' ? { k: 'd', a: D.p0.slice(), b: [x, z], off: -40 } : { k: 'l', a: D.p0.slice(), b: [x, z] };
        D.ghost = `<path d="M${V.sx(D.p0[0])} ${V.sy(D.p0[1])}L${V.sx(x)} ${V.sy(z)}" class="mle-ghost"/>`;
      } else if (D.kind === 'a') {
        // the middle point off the chord by a quarter of its length (up for a horizontal chord)
        const dx = x - D.p0[0],
          dz = z - D.p0[1],
          L = Math.hypot(dx, dz) || 1;
        let nx = -dz / L,
          nz = dx / L;
        if (nz < 0 || (Math.abs(nz) < 1e-6 && nx > 0)) {
          nx = -nx;
          nz = -nz;
        }
        const m = [(D.p0[0] + x) / 2 + nx * L * 0.25, (D.p0[1] + z) / 2 + nz * L * 0.25];
        D.cur = { k: 'a', a: D.p0.slice(), b: [x, z], m };
        D.ghost = `<path d="${mleItemD(D.cur, V)}" class="mle-ghost"/>`;
      } else {
        D.cur = {
          k: 'f',
          x0: Math.min(D.p0[0], x),
          x1: Math.max(D.p0[0], x),
          z0: Math.min(D.p0[1], z),
          z1: Math.max(D.p0[1], z),
          c: MLE.gen.c,
          R: MLE.gen.R,
          ce: MLE.gen.ce,
          cs: MLE.gen.cs
        };
        const c = D.cur;
        D.ghost = `<rect x="${V.sx(c.x0)}" y="${V.sy(c.z1)}" width="${(c.x1 - c.x0) * V.k}" height="${(c.z1 - c.z0) * V.k}" class="mle-ghost"/><text x="${V.sx(c.x1) + 6}" y="${V.sy(c.z1) - 6}" class="mle-gt">${Math.round(c.x1 - c.x0)} × ${Math.round(c.z1 - c.z0)}</text>`;
      }
      mleRender();
      return;
    }
    const it = MLE.items[MLE.sel];
    if (!it) return;
    if (D.kind === 'move') {
      let dx = x - D.p0[0],
        dz = z - D.p0[1];
      const o = D.it0;
      const P0 = mlePts(o);
      const sdx = P0.map(p => mleSnap(p[0] + dx, S_.xs, tol) - (p[0] + dx)).find(
        d => Math.abs(d) > 1e-9 && Math.abs(d) < tol
      );
      const sdz = P0.map(p => mleSnap(p[1] + dz, S_.zs, tol) - (p[1] + dz)).find(
        d => Math.abs(d) > 1e-9 && Math.abs(d) < tol
      );
      dx = sdx != null ? dx + sdx : Math.round(dx / 10) * 10;
      dz = sdz != null ? dz + sdz : Math.round(dz / 10) * 10;
      mleShift(it, o, dx, dz);
    } else if (D.kind === 'h') {
      x = mleSnap(x, S_.xs, tol);
      z = mleSnap(z, S_.zs, tol);
      const h = D.h;
      if (it.k === 'f') {
        if (h.includes('x0')) it.x0 = Math.min(x, it.x1 - 60);
        if (h.includes('x1')) it.x1 = Math.max(x, it.x0 + 60);
        if (h.includes('z0')) it.z0 = Math.min(z, it.z1 - 60);
        if (h.includes('z1')) it.z1 = Math.max(z, it.z0 + 60);
      } else if (it.k === 's') it.pts[+h.slice(1)] = [x, z];
      else if (it.k === 'o') {
        it.w = Math.max(30, 2 * Math.abs(x - it.x));
        it.h = Math.max(30, 2 * Math.abs(z - it.z));
      } else it[h] = [x, z];
    }
    mleRender();
  };
  svg.onpointerup = () => {
    const D = MLE.drag;
    MLE.drag = null;
    if (D && D.cur && D.kind !== 'move' && D.kind !== 'h') {
      const c = D.cur;
      const big =
        c.k === 'f' ? c.x1 - c.x0 >= 60 && c.z1 - c.z0 >= 60 : Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1]) >= 40;
      if (big) {
        MLE.items.push(c);
        MLE.sel = MLE.items.length - 1;
      }
    }
    mleRender();
  };
  new ResizeObserver(() => mleRender()).observe(svg);
}
/** Numeric fields of the selected item (from the left end of the face, from the floor). */
function mleSelPanel() {
  const el = $('#mleSel');
  if (!el) return;
  const it = MLE.items[MLE.sel];
  if (!it) {
    el.innerHTML =
      '<p class="hint">Щёлкните рамку, линию, дугу, сплайн, декор или размер на стене, чтобы задать числа.</p>';
    return;
  }
  const num = (id, l, v) => `<label>${l}<input type="number" id="${id}" value="${Math.round(v)}"></label>`;
  const two = (a, b) => `<div class="two">${a}${b}</div>`;
  if (it.k === 'f')
    el.innerHTML =
      two(num('msX', 'От левого края', it.x0), num('msZ', 'От пола', it.z0)) +
      two(num('msW', 'Ширина', it.x1 - it.x0), num('msH', 'Высота', it.z1 - it.z0)) +
      `<div class="two"><label>Углы<select id="msC">${Object.entries(ML_CORNER)
        .map(([k, n]) => `<option value="${k}" ${k === it.c ? 'selected' : ''}>${esc(n)}</option>`)
        .join(
          ''
        )}</select></label>${it.c === 'elem' ? num('msCs', 'Угловой элемент, мм', +it.cs || 80) : num('msR', 'Радиус', it.R || 0)}</div>` +
      (it.c === 'elem'
        ? `<label>Вид углового элемента<select id="msCe">${Object.entries(ML_CE)
            .map(([k, n]) => `<option value="${k}" ${k === (it.ce || 'square') ? 'selected' : ''}>${esc(n)}</option>`)
            .join('')}</select></label>`
        : '');
  else if (it.k === 'o')
    el.innerHTML =
      `<label>Элемент<select id="msT">${Object.entries(ML_DECOR)
        .map(([k, n]) => `<option value="${k}" ${k === it.t ? 'selected' : ''}>${esc(n)}</option>`)
        .join('')}</select></label>` +
      two(num('msOx', 'Центр: от края', it.x), num('msOz', 'от пола', it.z)) +
      two(num('msOw', 'Ширина', it.w), num('msOh', 'Высота', it.h));
  else if (it.k === 's')
    el.innerHTML = `<p class="hint">Сплайн: ${it.pts.length} ${plural(it.pts.length, 'точка', 'точки', 'точек')}, длина ${Math.round(mlSpline(it.pts).reduce((a, p, i, A) => (i ? a + Math.hypot(p[0] - A[i - 1][0], p[1] - A[i - 1][1]) : 0), 0))} мм. Тяните точки ручками.</p><button class="btn" id="msSpAdd">+ точка в середине</button>`;
  else if (it.k === 'a')
    el.innerHTML =
      two(num('msAx', 'Начало: от края', it.a[0]), num('msAz', 'от пола', it.a[1])) +
      two(num('msBx', 'Конец: от края', it.b[0]), num('msBz', 'от пола', it.b[1])) +
      two(num('msMx', 'Вершина: от края', it.m[0]), num('msMz', 'от пола', it.m[1]));
  else
    el.innerHTML =
      two(num('msAx', 'Начало: от края', it.a[0]), num('msAz', 'от пола', it.a[1])) +
      two(num('msBx', 'Конец: от края', it.b[0]), num('msBz', 'от пола', it.b[1])) +
      (it.k === 'd' ? num('msOff', 'Отступ размерной линии, мм экрана', it.off ?? -40) : '');
  const on = (id, f) => {
    const i = el.querySelector('#' + id);
    if (i)
      i.onchange = () => {
        f(i.tagName === 'SELECT' ? i.value : +i.value || 0);
        mleRender();
      };
  };
  on('msX', v => {
    const w = it.x1 - it.x0;
    it.x0 = v;
    it.x1 = v + w;
  });
  on('msZ', v => {
    const h = it.z1 - it.z0;
    it.z0 = v;
    it.z1 = v + h;
  });
  on('msW', v => (it.x1 = it.x0 + Math.max(60, v)));
  on('msH', v => (it.z1 = it.z0 + Math.max(60, v)));
  on('msC', v => (it.c = v));
  on('msR', v => (it.R = Math.max(0, v)));
  on('msCs', v => (it.cs = Math.max(20, v)));
  on('msCe', v => (it.ce = v));
  on('msT', v => {
    it.t = v;
    [it.w, it.h] = ML_DECOR_SZ[v] || [it.w, it.h];
  });
  on('msOx', v => (it.x = v));
  on('msOz', v => (it.z = v));
  on('msOw', v => (it.w = Math.max(20, v)));
  on('msOh', v => (it.h = Math.max(20, v)));
  on('msAx', v => (it.a[0] = v));
  on('msAz', v => (it.a[1] = v));
  on('msBx', v => (it.b[0] = v));
  on('msBz', v => (it.b[1] = v));
  on('msMx', v => (it.m[0] = v));
  on('msMz', v => (it.m[1] = v));
  on('msOff', v => (it.off = v));
  const sa = el.querySelector('#msSpAdd');
  if (sa)
    sa.onclick = () => {
      const n = it.pts.length;
      const i = Math.floor((n - 1) / 2);
      const a = it.pts[i],
        b = it.pts[i + 1];
      it.pts.splice(i + 1, 0, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 60]);
      mleRender();
    };
}

/**
 * Dimensions of a molding for a 3D view on a sheet (an elevation): the chains of offsets and the molding's own
 * dimensions, as 3D dimensions (sheet-render dim3Geo): {a, b, pl, m, off, ml}.
 */
export function mlSheetDims(e) {
  const F = mleFace(e);
  if (!F) return [];
  const items = mleItems(e, F);
  const w = F.w,
    wi = F.wi;
  const n = mul(wi.n, F.side);
  const o = add(w.a, mul(wi.n, (F.side * w.th) / 2));
  const W = (x, z) => {
    const p = add(add(o, mul(wi.u, F.X(x))), mul(n, 5));
    return [p.x, p.y, z + (+w.z || 0)];
  };
  const pl = Math.abs(wi.u.x) >= Math.abs(wi.u.y) ? 'xz' : 'yz';
  const N = pl === 'xz' ? [0, 1, 0] : [1, 0, 0];
  // the face's x direction in the world
  const ex = (() => {
    const a = W(0, 0),
      b = W(1, 0);
    return [b[0] - a[0], b[1] - a[1], 0];
  })();
  const out = [];
  const add3 = (a2, b2, want) => {
    const A = W(...a2),
      B = W(...b2);
    const D = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
    const k = D[0] * N[0] + D[1] * N[1] + D[2] * N[2];
    let dir = [D[0] - N[0] * k, D[1] - N[1] * k, D[2] - N[2] * k];
    const l = Math.hypot(...dir);
    if (l < 1) return;
    dir = dir.map(v => v / l);
    let oo = [N[1] * dir[2] - N[2] * dir[1], N[2] * dir[0] - N[0] * dir[2], N[0] * dir[1] - N[1] * dir[0]];
    const lo = Math.hypot(...oo) || 1;
    oo = oo.map(v => v / lo);
    out.push({
      a: A,
      b: B,
      pl,
      m: 'al',
      off: Math.round(want[0] * oo[0] + want[1] * oo[1] + want[2] * oo[2]),
      ml: e.id,
      h: 2.5
    });
  };
  const lx = Math.hypot(ex[0], ex[1]) || 1;
  const left = [-ex[0] / lx, -ex[1] / lx, 0];
  for (const d of mlChains(items, F.L, F.H)) {
    const horiz = Math.abs(d.b[1] - d.a[1]) < 1;
    add3(d.a, d.b, horiz ? [0, 0, -140] : left.map(v => v * 160));
  }
  for (const d of items.filter(i => i.k === 'd')) add3(d.a, d.b, [0, 0, (d.off ?? -40) < 0 ? -200 : 200]);
  return out;
}
/** Does a molding face the view direction f (looking along f)? */
export function mlFacing(e, f) {
  const F = mleFace(e);
  if (!F) return false;
  const n = mul(F.wi.n, F.side);
  return n.x * f[0] + n.y * f[1] < -0.3;
}
