import { FONTS, drawTextE, textBoxE, textEditor, textPanel } from './text.js';
import { drawTextW, pathPoly, strokePrims } from '../view2d/render.js';
import { dimStyle } from '../../core/document.js';
import { closedSegs, dimGeom } from '../../core/entity-geometry.js';
import { DS, ctx } from '../../core/env.js';
import { P, add, inPoly, mul, nrm, sub } from '../../core/geom.js';
import { XT } from '../../core/xt.js';

/**
 * blocks/drafting/annot-xt
 *
 * XT.dim, XT.text — the linear dimension and the text in the registry of element types: plan primitives, picking
 * distance, snap points, sample points, mapping (move / rotate / mirror), grips, plan drawing, the rows and the button
 * of the properties panel, the simple fields of a text. The bodies are the former cases of the generic dispatchers
 * (core/entity-geometry.js, view2d/picking.js, view2d/render.js, ui/properties.js, blocks/drafting/modify-commands);
 * the generic code reaches them only through XT.
 * Entities: dim { kind: 'al' | …, a, b, loc }, text { p, s, h | ph (anno), rot, font, align, … } — see
 * dim-commands.js, text.js.
 */








XT.dim = {
  prims: e => {
    const g = dimGeom(e);
    return g.segs.concat(g.ticks).map(([a, b]) => ({ t: 's', a, b }));
  },
  keys: e => [
    { p: e.a, k: 'end' },
    { p: e.b, k: 'end' }
  ],
  sample: e => {
    const g = dimGeom(e);
    return g.segs.flat().concat([g.tp]);
  },
  map: (n, e, f) => {
    n.a = f(e.a);
    n.b = f(e.b);
    n.loc = f(e.loc);
  },
  grips: (e, set) => [
    { p: e.a, apply: set((n, p) => (n.a = p)) },
    { p: e.b, apply: set((n, p) => (n.b = p)) },
    {
      p: dimGeom(e).tp,
      apply: set((n, p, o) => {
        n.loc = add(o.loc, sub(p, dimGeom(o).tp));
      })
    }
  ],
  draw: (e, color, o, ghost, col) => {
    const g = dimGeom(e);
    ctx.lineWidth = o.hover ? 1.8 : 0.9;
    strokePrims(g.segs.map(([a, b]) => ({ t: 's', a, b })));
    ctx.setLineDash([]);
    ctx.lineWidth = o.hover ? 2.6 : 1.8;
    if (dimStyle().arrow && g.p1 && g.p2) {
      // filled arrows pointing out to the extension lines
      const u = nrm(sub(g.p2, g.p1)),
        n = P(-u.y, u.x),
        L = DS.tick * 2.2,
        hw = DS.tick * 0.45;
      ctx.fillStyle = col;
      for (const [p, d] of [
        [g.p1, 1],
        [g.p2, -1]
      ]) {
        const b = add(p, mul(u, L * d));
        pathPoly([p, add(b, mul(n, hw)), sub(b, mul(n, hw))]);
        ctx.fill();
      }
    } else strokePrims(g.ticks.map(([a, b]) => ({ t: 's', a, b })));
    drawTextW(g.tp, g.txt, DS.th, g.rot, col, 'center');
  },
  panel: e => `<dt>Значение</dt><dd>${dimGeom(e).txt}</dd>`
};

XT.text = {
  prims: e => closedSegs(textBoxE(e)),
  /** Inside the text box: distance 0 (outside — the generic distance to the box). */
  dist: (e, p) => (inPoly(p, textBoxE(e)) ? 0 : null),
  keys: e => [{ p: e.p, k: 'ins' }],
  sample: e => textBoxE(e),
  map: (n, e, f, dA) => {
    n.p = f(e.p);
    n.rot = (e.rot || 0) + dA;
  },
  /** Mirror: the text is moved but not turned (it stays readable). */
  mirror: (n, e) => {
    if (e.rot === undefined) delete n.rot;
    else n.rot = e.rot;
  },
  grips: (e, set) => [{ p: e.p, apply: set((n, p) => (n.p = p)) }],
  draw: (e, color, o, ghost, col) => {
    drawTextE(e, col, o);
    if (o.sel || o.hover) {
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      strokePrims(XT.text.prims(e));
    }
  },
  fields: e => [
    { l: 'Шрифт', k: 'font', sel: FONTS.map(f => [f, f]) },
    { l: 'Аннотативный (мм на листе)', k: 'anno', bool: true },
    e.anno ? { l: 'Высота на листе, мм', k: 'ph', num: true } : { l: 'Высота в модели, мм', k: 'h', num: true },
    { l: 'Жирный', k: 'bold', bool: true },
    { l: 'Курсив', k: 'ital', bool: true },
    {
      l: 'Выравнивание',
      k: 'align',
      sel: [
        ['left', 'влево'],
        ['center', 'по центру'],
        ['right', 'вправо']
      ]
    },
    { l: 'Поворот, °', k: 'rotd', num: true },
    { l: 'Сжатие по ширине', k: 'wf', num: true },
    { l: 'Межстрочный', k: 'ls', num: true },
    { l: 'Маскировка фона', k: 'bg', bool: true }
  ],
  /** Values of the fields that have a default (undefined — the generic reading e[k]). */
  get: (e, k) =>
    k === 'wf'
      ? e.wf || 1
      : k === 'ls'
        ? e.ls || 1.35
        : k === 'font'
          ? e.font || 'IBM Plex Sans'
          : k === 'align'
            ? e.align || 'left'
            : k === 'ph'
              ? e.ph || 3.5
              : undefined,
  panel: textPanel,
  panelAfter: () => `<div class="btnrow"><button class="btn pri" id="pTextEd">Редактировать текст…</button></div>`,
  bind: (el, e) => {
    const pt = el.querySelector('#pTextEd');
    if (pt) pt.onclick = () => textEditor({ e });
  }
};

