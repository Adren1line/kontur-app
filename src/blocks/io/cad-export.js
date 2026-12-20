/**
 * io/cad-export.js
 *
 * Export to DWG (AutoCAD 2000) and DXF: the plan of a level or of all levels, the sheets,
 * the furniture drawings, the drilling of the parts for CNC machines, the 3D model as faces.
 * Plan and sheets are recorded from the renderers themselves (io/cad-record.js), so the file shows
 * exactly what is on the screen — on the layers of the project, with pens as lineweights.
 */
import { S, docView, hideState, in2d, layerOf, ovState, view, visible, wsHide } from '../../core/document.js';
import { samplePts } from '../../core/entity-geometry.js';
import { $, C, swapCtx } from '../../core/env.js';
import { plural } from '../../core/geom.js';
import { selAssign, selSet } from '../../core/model-api.js';
import { OV_DIM } from '../../core/overlays.js';
import { NV } from '../../core/xt.js';
import { inkC, paperColors } from '../../ui/theme.js';
import { LV, lvCur } from '../building/index.js';
import {
  DR_K,
  FD_KERF,
  FD_SHEET,
  FD_TRIM,
  edgeInfo,
  fdBlobSave,
  furnModel,
  furnSheets,
  kitFrontsOf,
  kitLayout
} from '../furniture/index.js';
import { log, openWindow } from '../uikit/index.js';
import { CAD, dirty, drawModel, renderState, s2w, swapWH, zoomExtents } from '../view2d/index.js';
import { SHT, drawSheet, entTris, proj, shSize, withLv } from '../views/index.js';
import { aciOf, cadAdd, cadLayer, cadLtype, cadMerge, cadNew, cadShift } from './cad-doc.js';
import { DWG_VERS, cadFromFile, cadToPlan, scaleCad } from './cad-import.js';
import { cadRecorder } from './cad-record.js';
import { writeDWG } from './dwg-write.js';
import { INSUNITS_MM } from './dxf-read.js';
import { writeDXF } from './dxf-write.js';
import { busy, openImportWindow, readFile } from './import.js';
import { svgToCad } from './svg-cad.js';

/** Bounding box of the visible plan entities of the current level. */
function planBox() {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  // the export draws the whole model: what the visibility buttons hide on the screen counts too
  hideState.skip++;
  for (const e of S.ents) {
    if (!visible(e) || (!in2d(e) && !(wsHide(e) && typeof docView.vp !== 'string'))) continue;
    let ps = [];
    try {
      ps = samplePts(e) || [];
    } catch (err) {}
    for (const p of ps)
      if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
        x0 = Math.min(x0, p.x);
        y0 = Math.min(y0, p.y);
        x1 = Math.max(x1, p.x);
        y1 = Math.max(y1, p.y);
      }
  }
  hideState.skip--;
  return x0 <= x1 ? { x0, y0, x1, y1 } : null;
}
/**
 * Runs `draw` with the shared 2D context replaced by a recorder into `cad`.
 * box — the world box to frame, k — screen px per world mm, layer() — the layer of what is drawn.
 */
function recordInto(cad, box, k, draw, layer) {
  const pad = 40 / k;
  const Wp = Math.ceil((box.x1 - box.x0 + 2 * pad) * k),
    Hp = Math.ceil((box.y1 - box.y0 + 2 * pad) * k);
  const keepV = { ...view },
    oldWH = swapWH(Wp, Hp, 1),
    keepSel = S.sel,
    keepHover = renderState.hoverEnt,
    keepNV = NV.on;
  selSet();
  renderState.hoverEnt = null;
  Object.assign(view, { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2, k });
  const rec = cadRecorder(cad, {
    toWorld: (x, y) => {
      const p = s2w(x, y);
      return [p.x, p.y];
    },
    layer,
    pen: () => CAD.pen,
    bg: C.canvas
  });
  const old = swapCtx(rec);
  try {
    draw();
    // the overlays shown «тускло» are on their own layer with a pale colour (core/overlays.js)
    if (cad.ents.some(e => e.layer === OV_DIM.dxf)) cadLayer(cad, OV_DIM.dxf, { color: OV_DIM.aci }).color = OV_DIM.aci;
  } finally {
    swapCtx(old);
    swapWH(...oldWH);
    Object.assign(view, keepV);
    selAssign(keepSel);
    renderState.hoverEnt = keepHover;
    NV.on = keepNV;
    dirty();
  }
}
const entLayer = def => () => {
  if (ovState.dim > 0) return OV_DIM.dxf;
  const e = CAD.ent;
  const L = e && layerOf(e);
  return L ? L.name : def;
};
/** Layers of the project into a CAD document (paper colours: the ink the plan is printed with). */
function projLayers(cad, prefix = '') {
  for (const L of S.layers) cadLayer(cad, prefix + L.name, { color: aciOf(inkC(L.color)), off: !L.on });
}

/** The plan of the current level → CAD document (world mm). */
function planCad(o = {}) {
  const N = o.scale || (S.x && S.x.ascale) || 50;
  const cad = cadNew();
  const rc = paperColors();
  try {
    projLayers(cad);
    const box = planBox();
    if (!box) return cad;
    // ≈4 px per paper mm (like the sheets), at least 0.13 px/mm so that details of the plan are drawn
    recordInto(cad, box, Math.max(4 / N, 0.13), () => drawModel({ plain: true, noLv: true }), entLayer('0'));
  } finally {
    rc();
  }
  return cad;
}
/** All levels side by side (layers prefixed with the level name). */
function levelsCad(o = {}) {
  const L = LV();
  const out = cadNew();
  let x = 0;
  for (const l of L.list) {
    let c = null;
    withLv(l.id, () => {
      c = planCad(o);
    });
    if (!c || !c.ents.length) continue;
    const E = c.ext;
    const pre = (l.name || 'Этаж') + ' · ';
    const dx = x - E.x0,
      dy = -E.y0;
    for (const Ly of c.layers.values()) cadLayer(out, Ly.name === '0' ? '0' : pre + Ly.name, Ly);
    for (const [k, t] of c.ltypes) if (!out.ltypes.has(k)) out.ltypes.set(k, t);
    cadShift(c, dx, dy);
    for (const e of c.ents) {
      if (e.layer !== '0') e.layer = pre + e.layer;
      cadAdd(out, e);
    }
    cadAdd(out, { t: 'text', p: [x, E.y1 - E.y0 + 600], h: 350, s: l.name || 'Этаж', layer: 'Надписи' });
    x += E.x1 - E.x0 + 3000;
  }
  return out;
}
/** Sheets of the project → CAD document in paper mm, side by side. */
function sheetsCad(list) {
  const cad = cadNew();
  const P_ = proj();
  const sheets = list || P_.sheets;
  const rc = paperColors();
  let x = 0;
  try {
    projLayers(cad);
    cadLayer(cad, 'Лист', { color: 7 });
    for (const sh of sheets) {
      const [Wm, Hm] = shSize(sh);
      const c = cadNew();
      for (const L of cad.layers.values()) cadLayer(c, L.name, L);
      const keepVp = docView.vp,
        keepMs = SHT.ms;
      recordInto(
        c,
        { x0: 0, y0: 0, x1: Wm, y1: Hm },
        4,
        () => {
          drawSheet(sh, { direct: true });
          docView.vp = 'P' + sh.id;
          drawModel({ plain: true, noLv: true });
        },
        entLayer('Лист')
      );
      docView.vp = keepVp;
      SHT.ms = keepMs;
      cadMerge(cad, c, x, 0);
      x += Wm + 20;
    }
  } finally {
    rc();
  }
  return cad;
}

/* ---------- furniture ---------- */
/** Layer of an SVG element of a furniture sheet: holes by their kind, texts, the rest. */
function furnLayer(el, st) {
  if (!el) return 'Чертёж';
  if (el.nodeName === 'text') return 'Текст';
  const col = String((st && (st.stroke !== 'none' ? st.stroke : st.fill)) || '').toLowerCase();
  for (const [k, [n, c]] of Object.entries(DR_K))
    if (c.toLowerCase() === col && k !== 'conf') return 'Присадка · ' + n.split(/[:,(]/)[0].trim();
  if ((el.nodeName === 'circle' || el.nodeName === 'line') && col === '#111') return 'Присадка · Конфирмат';
  const w = parseFloat((st && st['stroke-width']) || 0);
  return w >= 0.5 ? 'Контуры' : 'Чертёж';
}
/** Furniture drawings (all sheets, or one) → CAD document in sheet mm. pre: { M, SH } of the drawings of a door or a glass. */
export function furnCad(kind, id, only, pre) {
  // pre — the model and the sheets of an item the furniture does not know (a door, a glass): { M, SH }
  const M = pre ? pre.M : furnModel(kind, id);
  if (!M) return null;
  const SH = pre ? pre.SH : furnSheets(M);
  const cad = cadNew();
  cadLayer(cad, 'Чертёж', { color: 7, lw: 25 });
  cadLayer(cad, 'Контуры', { color: 7, lw: 50 });
  cadLayer(cad, 'Текст', { color: 7 });
  for (const [, [n, c]] of Object.entries(DR_K))
    cadLayer(cad, 'Присадка · ' + n.split(/[:,(]/)[0].trim(), { color: c });
  const list = only != null ? [SH[only]] : SH;
  // the sheets side by side, each at its own width (A3 landscape, A3 upright, A4) and 20 mm apart
  let dx = 0;
  for (const sh of list) {
    svgToCad(cad, sh.svg(), { dx, dy: 0, layer: furnLayer });
    dx += (sh.w || 420) + 20;
  }
  cad.title = M.title;
  return cad;
}
/* ---------- furniture at 1:1 (model space, real millimetres) ---------- */
/** A linear dimension: extension lines, dimension line with 45° ticks, the value above it. */
function cadDim(cad, a, b, off, txt, layer = 'Размеры', th = 30) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    L = Math.hypot(dx, dy);
  if (L < 1e-6) return;
  const ux = dx / L,
    uy = dy / L,
    nx = -uy,
    ny = ux;
  const A = [a[0] + nx * off, a[1] + ny * off],
    B = [b[0] + nx * off, b[1] + ny * off];
  const s = Math.sign(off) || 1,
    g = 15 * s,
    ov = 20 * s;
  cadAdd(cad, { t: 'line', a: [a[0] + nx * g, a[1] + ny * g], b: [A[0] + nx * ov, A[1] + ny * ov], layer });
  cadAdd(cad, { t: 'line', a: [b[0] + nx * g, b[1] + ny * g], b: [B[0] + nx * ov, B[1] + ny * ov], layer });
  cadAdd(cad, { t: 'line', a: [A[0] - ux * 20, A[1] - uy * 20], b: [B[0] + ux * 20, B[1] + uy * 20], layer });
  const tk = 12;
  for (const P_ of [A, B])
    cadAdd(cad, {
      t: 'line',
      a: [P_[0] - (ux + nx) * tk, P_[1] - (uy + ny) * tk],
      b: [P_[0] + (ux + nx) * tk, P_[1] + (uy + ny) * tk],
      layer
    });
  let rot = (Math.atan2(uy, ux) * 180) / Math.PI;
  if (rot > 90.01 || rot <= -90) rot += 180;
  const r = (rot * Math.PI) / 180;
  const M = [(A[0] + B[0]) / 2 - Math.sin(r) * th * 0.5, (A[1] + B[1]) / 2 + Math.cos(r) * th * 0.5];
  cadAdd(cad, {
    t: 'text',
    p: M,
    h: th,
    s: String(txt),
    rot: Math.abs(rot) < 1e-9 ? 0 : rot,
    ha: 1,
    va: 1,
    layer: 'Размеры'
  });
}
const T11 = (cad, p, s, h, layer = 'Текст', o = {}) => cadAdd(cad, { t: 'text', p, h, s, layer, ...o });
/**
 * Furniture drawings in real size (1:1, mm) for work in CAD: module fronts, every part with its edging, holes and
 * sizes, and the cutting maps of the boards — each block below the previous one.
 */
export function furnCad11(kind, id) {
  const M = furnModel(kind, id);
  if (!M) return null;
  const cad = cadNew();
  cadLayer(cad, 'Детали', { color: 7, lw: 50 });
  cadLayer(cad, 'Фасады', { color: 30, lw: 35 });
  cadLayer(cad, 'Кромка 2 мм', { color: 1, lw: 70 });
  cadLayer(cad, 'Кромка 0,4 мм', { color: 5, lw: 50 });
  cadLayer(cad, 'Размеры', { color: 8, lw: 18 });
  cadLayer(cad, 'Текст', { color: 7 });
  cadLayer(cad, 'Листы', { color: 7, lw: 70 });
  cadLayer(cad, 'Обзол', { color: 8, lw: 13 });
  const holeLayer = h => 'Присадка · ' + ((DR_K[h.k] || [h.k || 'Отверстие'])[0] || '').split(/[:,(]/)[0].trim();
  for (const [, [n, c]] of Object.entries(DR_K))
    cadLayer(cad, 'Присадка · ' + n.split(/[:,(]/)[0].trim(), { color: c, lw: 25 });
  const dashB = cadLtype(cad, [6, 3], 'Пласть Б');
  const MAXW = 9000;
  let y = 0;
  const block = title => {
    T11(cad, [0, y], title, 120, 'Текст');
    y -= 400;
  };
  T11(cad, [0, 250], M.title || 'Изделие', 160);
  /* 1a. kitchen: wall elevations with the fronts, at their real heights */
  if (M.kind === 'kitchen') {
    const e = M.e,
      c = e.cfg,
      KL = kitLayout(e);
    const H = Math.max(c.wallZ + c.wallH, S.ceil || 2700),
      zt = c.legs + c.baseH;
    let x = 0;
    block('Развёртка — вид на фасады, 1:1');
    const top = y,
      Z = z => top - H + z;
    for (const r of KL.runs) {
      const X = v => x + v;
      T11(cad, [X(0), Z(H) + 80], `Стена ${r.i + 1}`, 60);
      cadAdd(cad, { t: 'line', a: [X(0), Z(0)], b: [X(r.L), Z(0)], layer: 'Детали' });
      for (const it of KL.items.filter(i => i.r === r)) {
        const m = it.m;
        if (m.kind === 'gap' || m.kind === 'wgap') continue;
        const t_ =
            it.row === 'low' ? (it.tall ? c.wallZ + c.wallH : m.kind === 'b_fridgeF' ? 2000 : zt) : c.wallZ + c.wallH,
          b_ = it.row === 'low' ? 0 : c.wallZ;
        cadAdd(cad, {
          t: 'pline',
          pts: [
            [X(it.s0), Z(b_)],
            [X(it.s1), Z(b_)],
            [X(it.s1), Z(t_)],
            [X(it.s0), Z(t_)]
          ],
          closed: true,
          layer: 'Детали'
        });
        for (const f of kitFrontsOf(e, it))
          cadAdd(cad, {
            t: 'pline',
            pts: [
              [X(it.s0 + f.x0), Z(f.z0)],
              [X(it.s0 + f.x1), Z(f.z0)],
              [X(it.s0 + f.x1), Z(f.z1)],
              [X(it.s0 + f.x0), Z(f.z1)]
            ],
            closed: true,
            layer: 'Фасады'
          });
        const U = M.units.find(u => u.mod === m.id);
        if (U) T11(cad, [X((it.s0 + it.s1) / 2), Z((t_ + b_) / 2)], 'М' + U.no, 70, 'Текст', { ha: 1, va: 2 });
        cadDim(
          cad,
          [X(it.s0), Z(it.row === 'low' ? 0 : t_)],
          [X(it.s1), Z(it.row === 'low' ? 0 : t_)],
          it.row === 'low' ? -100 : 100,
          Math.round(it.s1 - it.s0)
        );
      }
      for (const it of KL.items.filter(
        i => i.r === r && i.row === 'low' && !i.tall && !['gap', 'b_fridgeF'].includes(i.m.kind)
      ))
        cadAdd(cad, {
          t: 'pline',
          pts: [
            [X(it.s0), Z(zt)],
            [X(it.s1), Z(zt)],
            [X(it.s1), Z(zt + c.top)],
            [X(it.s0), Z(zt + c.top)]
          ],
          closed: true,
          layer: 'Детали'
        });
      cadDim(cad, [X(0), Z(0)], [X(r.L), Z(0)], -260, Math.round(r.L));
      x += r.L + 1500;
    }
    cadDim(cad, [-150, Z(0)], [-150, Z(c.legs)], 0.001, c.legs);
    for (const [z0, z1] of [
      [c.legs, zt],
      [zt, zt + c.top],
      [c.wallZ, c.wallZ + c.wallH]
    ])
      cadDim(cad, [0, Z(z1)], [0, Z(z0)], -150, Math.round(z1 - z0));
    cadDim(cad, [0, Z(c.wallZ)], [0, Z(0)], -400, Math.round(c.wallZ));
    y = top - H - 900;
  }
  /* 1b. modules: front view of every carcass (with its fronts for single cabinets) */
  block(M.kind === 'kitchen' ? 'Модули — каркас без фасадов, 1:1' : 'Модули — вид спереди, 1:1');
  {
    let x = 0,
      rowH = 0,
      top = y;
    for (const U of M.units) {
      const bx = U.parts.filter(p => p.box && p.mat !== 'hdf' && p.grp !== 'Фасады');
      if (!bx.length) continue;
      const x0 = Math.min(...bx.map(p => Math.min(p.box[0], p.box[3]))),
        x1 = Math.max(...bx.map(p => Math.max(p.box[0], p.box[3]))),
        z0 = Math.min(...bx.map(p => Math.min(p.box[2], p.box[5]))),
        z1 = Math.max(...bx.map(p => Math.max(p.box[2], p.box[5])));
      const w = x1 - x0,
        h = z1 - z0;
      const name =
        String(U.name || '')
          .split(' · ')
          .slice(1)
          .join(' · ') ||
        U.name ||
        '';
      const span = Math.max(w + 600, Math.min(2400, name.length * 26) + 200);
      if (x > 0 && x + span > MAXW) {
        x = 0;
        top -= rowH + 500;
        rowH = 0;
      }
      const X = v => x + v - x0,
        Z = v => top - 260 - h + (v - z0);
      for (const p of bx) {
        const b = p.box;
        cadAdd(cad, {
          t: 'pline',
          pts: [
            [X(b[0]), Z(b[2])],
            [X(b[3]), Z(b[2])],
            [X(b[3]), Z(b[5])],
            [X(b[0]), Z(b[5])]
          ],
          closed: true,
          layer: 'Детали'
        });
      }
      if (M.kind !== 'kitchen')
        for (const f of (U.R && U.R.fronts) || []) {
          if (f.kind === 'rod') continue;
          cadAdd(cad, {
            t: 'pline',
            pts: [
              [X(f.x0), Z(f.z0)],
              [X(f.x1), Z(f.z0)],
              [X(f.x1), Z(f.z1)],
              [X(f.x0), Z(f.z1)]
            ],
            closed: true,
            layer: 'Фасады'
          });
          if (f.kind === 'door') {
            const hx = f.hinge === 'L' ? f.x0 : f.x1,
              ox = f.hinge === 'L' ? f.x1 : f.x0;
            cadAdd(cad, {
              t: 'pline',
              pts: [
                [X(ox), Z(f.z1)],
                [X(hx), Z((f.z0 + f.z1) / 2)],
                [X(ox), Z(f.z0)]
              ],
              closed: false,
              layer: 'Фасады',
              lt: dashB
            });
          }
        }
      T11(cad, [X(x0), top - 80], 'М' + (U.no || ''), 80);
      if (name) T11(cad, [X(x0), top - 170], name.length > 90 ? name.slice(0, 88) + '…' : name, 36);
      cadDim(cad, [X(x0), Z(z0)], [X(x1), Z(z0)], -120, Math.round(w));
      cadDim(cad, [X(x0), Z(z1)], [X(x0), Z(z0)], -120, Math.round(h));
      rowH = Math.max(rowH, h + 520);
      x += span;
    }
    y = top - rowH - 600;
  }
  /* 2. parts */
  block('Детали — пласть А, 1:1 (пунктир — отверстия пласти Б)');
  {
    let x = 0,
      rowH = 0,
      top = y;
    for (const p of M.P) {
      const L = p.L,
        W = p.W;
      const ei = edgeInfo(p.edge, L, W);
      const t1 = `Поз. ${p.no} · ${p.name} · ${p.qty} шт`,
        t2 = `${L}×${W}×${p.t} · кромка: ${ei.label}`;
      // text width ≈ 0.8 × cap height per character (Arial-like fonts)
      const lw = Math.max(L + 150, t1.length * 0.8 * 40, t2.length * 0.8 * 30);
      if (x > 0 && x + lw > MAXW) {
        x = 0;
        top -= rowH + 600;
        rowH = 0;
      }
      const o = [x, top - W];
      cadAdd(cad, {
        t: 'pline',
        pts: [o, [o[0] + L, o[1]], [o[0] + L, o[1] + W], [o[0], o[1] + W]],
        closed: true,
        layer: 'Детали'
      });
      const el = ei.t === '0,4' ? 'Кромка 0,4 мм' : 'Кромка 2 мм';
      const side = {
        b: [
          [0, 0],
          [L, 0]
        ],
        t: [
          [0, W],
          [L, W]
        ],
        l: [
          [0, 0],
          [0, W]
        ],
        r: [
          [L, 0],
          [L, W]
        ]
      };
      for (const sd of ei.sides) {
        const [a, b] = side[sd];
        cadAdd(cad, { t: 'line', a: [o[0] + a[0], o[1] + a[1]], b: [o[0] + b[0], o[1] + b[1]], layer: el });
      }
      for (const h of (p.ex && p.ex.holes) || []) {
        if (h.f === 'E') {
          const dir = { x0: [1, 0], x1: [-1, 0], y0: [0, 1], y1: [0, -1] }[h.e] || [1, 0];
          cadAdd(cad, {
            t: 'line',
            a: [o[0] + h.x, o[1] + h.y],
            b: [o[0] + h.x + dir[0] * h.dep, o[1] + h.y + dir[1] * h.dep],
            layer: holeLayer(h)
          });
          continue;
        }
        cadAdd(cad, {
          t: 'circle',
          c: [o[0] + h.x, o[1] + h.y],
          r: h.d / 2,
          layer: holeLayer(h),
          ...(h.f === 'B' ? { lt: dashB } : {})
        });
      }
      T11(cad, [o[0], o[1] + W + 70], t1, 40);
      T11(cad, [o[0], o[1] + W + 20], t2, 30);
      cadDim(cad, [o[0], o[1]], [o[0] + L, o[1]], -90, L);
      cadDim(cad, [o[0] + L, o[1]], [o[0] + L, o[1] + W], -90, W);
      rowH = Math.max(rowH, W + 350);
      x += lw + 400;
    }
    y = top - rowH - 600;
  }
  /* 3. cutting maps */
  for (const mat of Object.keys(M.cut)) {
    const C = M.cut[mat];
    block(`Раскрой: ${FD_SHEET[mat].n} ${C.SW}×${C.SH}, пропил ${FD_KERF} мм, обзол ${FD_TRIM} мм — 1:1`);
    let x = 0;
    const top = y;
    C.sheets.forEach((S_, i) => {
      const o = [x, top - C.SH];
      cadAdd(cad, {
        t: 'pline',
        pts: [o, [o[0] + C.SW, o[1]], [o[0] + C.SW, o[1] + C.SH], [o[0], o[1] + C.SH]],
        closed: true,
        layer: 'Листы'
      });
      cadAdd(cad, {
        t: 'pline',
        pts: [
          [o[0] + FD_TRIM, o[1] + FD_TRIM],
          [o[0] + C.SW - FD_TRIM, o[1] + FD_TRIM],
          [o[0] + C.SW - FD_TRIM, o[1] + C.SH - FD_TRIM],
          [o[0] + FD_TRIM, o[1] + C.SH - FD_TRIM]
        ],
        closed: true,
        layer: 'Обзол'
      });
      T11(
        cad,
        [o[0], o[1] + C.SH + 60],
        `Лист ${i + 1} из ${C.sheets.length} · использование ${(S_.util * 100).toFixed(0)} %`,
        60
      );
      for (const q of S_.placed) {
        // the packer counts y from the top edge of the sheet
        const px = o[0] + FD_TRIM + q.x,
          py = o[1] + C.SH - FD_TRIM - q.y - q.rh;
        cadAdd(cad, {
          t: 'pline',
          pts: [
            [px, py],
            [px + q.rw, py],
            [px + q.rw, py + q.rh],
            [px, py + q.rh]
          ],
          closed: true,
          layer: 'Детали'
        });
        const th = Math.min(60, q.rh * 0.25, q.rw * 0.12);
        if (th >= 8) {
          const rot = q.rh > q.rw * 1.5 ? 90 : 0;
          const c = [px + q.rw / 2, py + q.rh / 2];
          T11(cad, c, `${q.pos} · ${Math.round(q.w)}×${Math.round(q.h)}${q.rot ? ' ↻' : ''}`, th, 'Текст', {
            ha: 1,
            va: 2,
            rot
          });
        }
      }
      x += C.SW + 500;
    });
    y = top - C.SH - 900;
  }
  cad.title = M.title;
  return cad;
}
const DR_LAYER = (face, h, t) => {
  const d = String(h.d).replace('.', ',');
  const z = h.thr || (face !== 'E' && h.dep >= t - 0.05) ? 'THRU' : 'Z' + String(h.dep).replace('.', ',');
  return face === 'E' ? `DRILL_E_${(h.e || '').toUpperCase()}_D${d}_${z}` : `DRILL_${face}_D${d}_${z}`;
};
/**
 * Drilling of the parts for CNC: every part with holes as a contour L × W from (0,0), the holes of face A as circles
 * (layer DRILL_A_D<Ø>_Z<depth> or …_THRU), face B mirrored next to it (DRILL_B_…), edge holes as lines into the part
 * as deep as the hole (DRILL_E_<edge>_…). Text labels on TEXT. One part → its own document; all parts → a layout.
 */
function cncCad(M, part) {
  const cad = cadNew();
  cadLayer(cad, 'CONTOUR', { color: 7, lw: 35 });
  cadLayer(cad, 'TEXT', { color: 8 });
  const parts = (part ? [part] : M.P).filter(p => p.ex && p.ex.holes && p.ex.holes.length);
  let x = 0,
    y = 0,
    rowH = 0;
  const maxW = 6000;
  for (const p of parts) {
    const L = p.L,
      W = p.W,
      t = p.t || 16;
    const hasB = p.ex.holes.some(h => h.f === 'B');
    const span = hasB ? 2 * L + 300 : L;
    if (!part && x > 0 && x + Math.max(span, 1200) > maxW) {
      x = 0;
      y -= rowH + 400;
      rowH = 0;
    }
    const face = (ox, mirror, label) => {
      cadAdd(cad, {
        t: 'pline',
        pts: [
          [ox, y],
          [ox + L, y],
          [ox + L, y + W],
          [ox, y + W]
        ],
        closed: true,
        layer: 'CONTOUR'
      });
      cadAdd(cad, { t: 'text', p: [ox, y + W + 70], h: 28, s: label[0], layer: 'TEXT' });
      cadAdd(cad, { t: 'text', p: [ox, y + W + 25], h: 28, s: label[1], layer: 'TEXT' });
      for (const h of p.ex.holes) {
        const hx = mirror ? L - h.x : h.x;
        if (h.f === 'E') {
          if (mirror) continue;
          const d = h.dep;
          const dir = { x0: [1, 0], x1: [-1, 0], y0: [0, 1], y1: [0, -1] }[h.e] || [1, 0];
          cadAdd(cad, {
            t: 'line',
            a: [ox + hx, y + h.y],
            b: [ox + hx + dir[0] * d, y + h.y + dir[1] * d],
            layer: DR_LAYER('E', h, t)
          });
          continue;
        }
        if ((h.f === 'B') !== mirror) continue;
        cadAdd(cad, { t: 'circle', c: [ox + hx, y + h.y], r: h.d / 2, layer: DR_LAYER(h.f, h, t) });
      }
    };
    const nm = `Поз. ${p.no} · ${p.name}`,
      sz = `${L}×${W}×${t}`;
    const lw = Math.max(nm.length, sz.length + 22) * 28 * 0.62;
    face(x, false, [nm, sz + ' · пласть А']);
    if (hasB) face(x + Math.max(L, lw) + 300, true, [nm, sz + ' · пласть Б (перевёрнута)']);
    rowH = Math.max(rowH, W + 120);
    x += Math.max(span, hasB ? Math.max(L, lw) * 2 + 300 : lw) + 400;
  }
  return cad;
}
/** 3D model (all levels at their elevations) → 3D faces, layers of the project, colours of the materials. */
function model3dCad() {
  const cad = cadNew();
  projLayers(cad);
  const L = LV();
  for (const l of L.list)
    withLv(l.id, () => {
      for (const e of S.ents) {
        if (!visible(e)) continue;
        let parts = [];
        try {
          parts = entTris(e, l.z || 0);
        } catch (err) {
          continue;
        }
        const layer = (layerOf(e) || { name: '0' }).name;
        for (const m of parts) {
          const c = m.color || [0.8, 0.8, 0.8];
          const aci = aciOf({ r: c[0] * 255, g: c[1] * 255, b: c[2] * 255 });
          for (const v of trisToFaces(m.pos)) cadAdd(cad, { t: 'face', v, layer, color: aci });
        }
      }
    });
  return cad;
}

/**
 * Triangles (xyz × 3 each) → 3DFACE corner lists: two neighbouring coplanar triangles sharing an edge
 * (a quad of the mesh builder) become one four-cornered face, degenerate triangles are dropped.
 */
function trisToFaces(P) {
  const R = v => Math.round(v * 10) / 10;
  const out = [];
  const tri = i => [
    [R(P[i]), R(P[i + 1]), R(P[i + 2])],
    [R(P[i + 3]), R(P[i + 4]), R(P[i + 5])],
    [R(P[i + 6]), R(P[i + 7]), R(P[i + 8])]
  ];
  const nrm3 = t => {
    const u = [t[1][0] - t[0][0], t[1][1] - t[0][1], t[1][2] - t[0][2]],
      v = [t[2][0] - t[0][0], t[2][1] - t[0][1], t[2][2] - t[0][2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n);
    return l < 1e-6 ? null : n.map(x => x / l);
  };
  const eq = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
  for (let i = 0; i + 8 < P.length; i += 9) {
    const A = tri(i),
      nA = nrm3(A);
    if (!nA) continue;
    if (i + 17 < P.length) {
      const B = tri(i + 9),
        nB = nrm3(B);
      if (nB && nA[0] * nB[0] + nA[1] * nB[1] + nA[2] * nB[2] > 0.9999) {
        const sh = A.map(a => B.findIndex(b => eq(a, b)));
        const shared = sh.filter(k => k >= 0).length;
        if (shared === 2) {
          const x = sh.findIndex(k => k < 0);
          const d = B.find((b, k) => !sh.includes(k));
          const s1 = A[(x + 1) % 3],
            s2 = A[(x + 2) % 3];
          out.push([A[x], s1, d, s2]);
          i += 9;
          continue;
        }
      }
    }
    out.push([A[0], A[1], A[2], A[2]]);
  }
  return out;
}

/* ---------- files ---------- */
/** CAD document → Blob of the format ('dwg' | 'dxf'). */
function cadBlob(cad, fmt) {
  if (fmt === 'dxf') return new Blob([writeDXF(cad)], { type: 'application/dxf' });
  return new Blob([writeDWG(cad)], { type: 'application/acad' });
}
const safeName = s =>
  String(s || 'Контур')
    .replace(/[\\/:*?"<>|×]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
export function saveCad(cad, base, fmt) {
  if (!cad || !cad.ents.length) return log('Нечего выгружать: на чертеже нет видимых элементов', true);
  fdBlobSave(`${safeName(base)}.${fmt}`, cadBlob(cad, fmt));
}
/** ZIP (stored, UTF-8 names) of [name, Uint8Array] pairs. */
export function zipStore(files) {
  const crcT = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[i] = c >>> 0;
    }
    return t;
  })();
  const crc = b => {
    let c = 0xffffffff;
    for (let i = 0; i < b.length; i++) c = crcT[(c ^ b[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const enc = new TextEncoder();
  const chunks = [],
    central = [];
  let off = 0;
  const u16 = v => [v & 255, (v >>> 8) & 255],
    u32 = v => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
  for (const [name, data] of files) {
    const nb = enc.encode(name),
      c = crc(data);
    const hdr = [
      0x50,
      0x4b,
      3,
      4,
      ...u16(20),
      ...u16(0x0800),
      ...u16(0),
      ...u16(0),
      ...u16(0x21),
      ...u32(c),
      ...u32(data.length),
      ...u32(data.length),
      ...u16(nb.length),
      ...u16(0)
    ];
    chunks.push(new Uint8Array(hdr), nb, data);
    central.push(
      [
        0x50,
        0x4b,
        1,
        2,
        ...u16(20),
        ...u16(20),
        ...u16(0x0800),
        ...u16(0),
        ...u16(0),
        ...u16(0x21),
        ...u32(c),
        ...u32(data.length),
        ...u32(data.length),
        ...u16(nb.length),
        ...u16(0),
        ...u16(0),
        ...u16(0),
        ...u16(0),
        ...u32(0),
        ...u32(off)
      ],
      nb
    );
    off += hdr.length + nb.length + data.length;
  }
  let csz = 0;
  for (const c of central) csz += c.length;
  const endRec = [
    0x50,
    0x4b,
    5,
    6,
    0,
    0,
    0,
    0,
    ...u16(files.length),
    ...u16(files.length),
    ...u32(csz),
    ...u32(off),
    0,
    0
  ];
  return new Blob(
    [...chunks, ...central.map(c => (c instanceof Uint8Array ? c : new Uint8Array(c))), new Uint8Array(endRec)],
    { type: 'application/zip' }
  );
}
const cadBytes = (cad, fmt) => (fmt === 'dxf' ? new TextEncoder().encode(writeDXF(cad)) : writeDWG(cad));
/** CNC files of a furniture item: one layout file, or a ZIP with one file per part. */
export function saveCnc(M, fmt, perPart) {
  const base = safeName(M.title) + ' — ЧПУ';
  const parts = M.P.filter(p => p.ex && p.ex.holes && p.ex.holes.length);
  if (!parts.length) return log('У деталей нет присадки', true);
  if (!perPart) return saveCad(cncCad(M), base, fmt);
  const files = parts.map(p => [`Поз ${p.no} — ${safeName(p.name)} ${p.L}x${p.W}.${fmt}`, cadBytes(cncCad(M, p), fmt)]);
  fdBlobSave(base + '.zip', zipStore(files));
}

/* ---------- dialog ---------- */
const CADX = { what: 'plan', fmt: 'dwg' };
/** Opens the «Экспорт в DWG / DXF» window: what to export, the format and the annotation scale; «Сохранить» builds and downloads the file. */
export function openCadExport() {
  const shN = proj().sheets.length,
    lvN = LV().list.length;
  const opt = (v, t, dis) =>
    `<label class="radio"><input type="radio" name="cadxw" value="${v}" ${CADX.what === v ? 'checked' : ''} ${dis ? 'disabled' : ''}> ${t}</label>`;
  const win = openWindow({
    id: 'cadxdlg',
    title: 'Экспорт в DWG / DXF',
    size: 's',
    over: true,
    closeId: 'cadxClose',
    body: `<div class="win-form">
  <div>${opt('plan', 'План текущего этажа — как на экране, по слоям проекта')}${opt('levels', `Все этажи рядом (${lvN})`, lvN < 2)}${opt('sheets', `Листы (${shN}) — в масштабе 1:1 на бумаге`, !shN)}${opt('3d', '3D-модель — грани (3DFACE)')}</div>
  <label>Формат<select id="cadxFmt"><option value="dwg" ${CADX.fmt === 'dwg' ? 'selected' : ''}>DWG (AutoCAD 2000) — открывают все CAD</option><option value="dxf" ${CADX.fmt === 'dxf' ? 'selected' : ''}>DXF (AutoCAD 2000)</option></select></label>
  <label>Масштаб аннотаций плана (толщины, тексты, условные знаки)<select id="cadxSc">${[20, 25, 50, 75, 100, 200].map(s => `<option value="${s}" ${s === ((S.x && S.x.ascale) || 50) ? 'selected' : ''}>1:${s}</option>`).join('')}</select></label>
  <p class="hint">Единицы — миллиметры. Слои, цвета и веса линий берутся из проекта. Мебель и присадка для ЧПУ выгружаются из окна «Чертежи» изделия.</p></div>`,
    footer: [
      { n: 'Сохранить', id: 'cadxGo', pri: true, a: () => cadxGo(win) },
      { n: 'Отмена', id: 'cadxCancel', a: w => w.close() }
    ]
  });
}
/** Reads the options of the export window, closes it and saves the chosen drawing as DWG or DXF. */
function cadxGo(win) {
  const d = win.el;
  CADX.what = (d.querySelector('input[name=cadxw]:checked') || {}).value || 'plan';
  CADX.fmt = d.querySelector('#cadxFmt').value;
  const sc = +d.querySelector('#cadxSc').value || 50;
  win.close();
  busy('Готовлю ' + CADX.fmt.toUpperCase() + '…');
  setTimeout(() => {
    try {
      const T = proj().tpl.fields;
      const base = safeName(T.code || T.object || 'Проект');
      if (CADX.what === 'plan')
        saveCad(
          planCad({ scale: sc }),
          `${base} — план${LV().list.length > 1 ? ' ' + ((lvCur() || {}).name || '') : ''}`,
          CADX.fmt
        );
      else if (CADX.what === 'levels') saveCad(levelsCad({ scale: sc }), `${base} — этажи`, CADX.fmt);
      else if (CADX.what === 'sheets') saveCad(sheetsCad(), `${base} — листы`, CADX.fmt);
      else saveCad(model3dCad(), `${base} — 3D`, CADX.fmt);
    } catch (err) {
      console.error(err);
      log('Экспорт не удался: ' + (err.message || err), true);
    } finally {
      busy(false);
    }
  }, 30);
}

/* ---------- import dialog ---------- */
export async function openCadImport(f) {
  const ext = f.name.split('.').pop().toLowerCase();
  let bytes;
  try {
    bytes = await readFile(f, false);
  } catch (err) {
    return log('Файл не прочитан: ' + (err.message || err), true);
  }
  const u = new Uint8Array(bytes);
  const ver = String.fromCharCode(...u.subarray(0, 6));
  const isDwg = /^AC1\d{3}$/.test(ver);
  const needLib = isDwg && ver !== 'AC1015';
  openImportWindow(
    'Импорт чертежа · ' + f.name,
    `
    <label>Размещение<select id="cadiMove"><option value="auto">Как в файле (далёкие координаты — к началу)</option><option value="keep">Строго как в файле</option><option value="origin">Левый нижний угол — в начало координат</option><option value="view">По центру экрана</option></select></label>
    <div class="two"><label>Единицы, если не указаны в файле<select id="cadiUnit"><option value="4">миллиметры</option><option value="5">сантиметры</option><option value="6">метры</option></select></label>
    <label>Префикс слоёв<input type="text" id="cadiPre" value="${ext.toUpperCase()} · "></label></div>
    <div class="note">${
      needLib
        ? `Файл DWG ${DWG_VERS[ver] || ver}: для чтения загрузится модуль LibreDWG (≈11 МБ, лицензия GPL-3.0) — нужен интернет. Файлы DWG 2000 и DXF читаются без него.`
        : 'Чертёж ляжет на текущий этаж отдельными слоями: линии, полилинии, дуги, тексты и заливки можно привязывать, редактировать и скрывать. Блоки и размеры разбиваются на примитивы.'
    } После импорта выделите линии стен и выполните «Стены по линиям» (меню «Чертёж»).</div>`,
    async () => {
      const move = $('#cadiMove').value,
        unit = +$('#cadiUnit').value,
        prefix = $('#cadiPre').value;
      $('#impdlg').hidden = true;
      busy(needLib ? 'Загружаю LibreDWG и читаю DWG…' : 'Читаю чертёж…');
      try {
        let cad = await cadFromFile(f.name, bytes);
        if (!cad.units && unit !== 4) cad = scaleCad(cad, INSUNITS_MM[unit]);
        const r = cadToPlan(cad, { prefix, move: move === 'auto' ? null : move });
        zoomExtents();
        log(
          `Импорт ${f.name} (${cad.via || ''}): ${r.n} ${plural(r.n, 'элемент', 'элемента', 'элементов')} на ${r.layers} ${plural(r.layers, 'слое', 'слоях', 'слоях')}${r.shift[0] || r.shift[1] ? (move === 'view' ? ', поставлен в центр экрана' : ', сдвинут к началу координат') : ''}`
        );
      } catch (err) {
        console.error(err);
        log('Чертёж не прочитан: ' + (err.message || err), true);
      } finally {
        busy(false);
      }
    }
  );
}
