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
import { DIM_ENDS, dimOwn, docFont, view } from '../../core/document.js';
import { closedSegs, dimEndPrims, dimGeom } from '../../core/entity-geometry.js';
import { TAU, ctx } from '../../core/env.js';
import { FONT_WEIGHTS, fontWeight } from '../../core/fonts.js';
import { P, inPoly } from '../../core/geom.js';
import { XT } from '../../core/xt.js';
import { drawTextW, pathPoly, strokePrims, textWBox, w2s } from '../view2d/index.js';
import { FONTS, drawTextE, fontLabel, textBoxE, textEditor, textPanel } from './text.js';

/** Draws the endings of a dimension line: lines, filled arrows and dots (dimEndPrims). */
function drawDimEnds(g, col) {
  const pr = dimEndPrims(g);
  const lines = pr.filter(q => q.t === 's');
  if (lines.length) strokePrims(lines);
  ctx.fillStyle = col;
  for (const q of pr) {
    if (q.t === 'poly') {
      pathPoly(q.pts);
      ctx.fill();
    } else if (q.t === 'dot') {
      const c = w2s(q.c);
      ctx.beginPath();
      ctx.arc(c.x, c.y, Math.max(1, q.r * view.k), 0, TAU);
      ctx.fill();
    }
  }
}

XT.dim = {
  prims: e => {
    const g = dimGeom(e);
    return g.segs.concat(g.ticks).map(([a, b]) => ({ t: 's', a, b }));
  },
  /** The measured points: what stands on one of them is placed by the dimension. */
  dimPts: e => [e.a, e.b],
  // the measured points and the dimension line itself (its two ends and the middle): a new dimension snaps to the
  // line of another one, so chains and parallel rows line up
  keys: e => {
    const g = dimGeom(e);
    return [
      { p: e.a, k: 'end' },
      { p: e.b, k: 'end' },
      { p: g.p1, k: 'end' },
      { p: g.p2, k: 'end' },
      { p: P((g.p1.x + g.p2.x) / 2, (g.p1.y + g.p2.y) / 2), k: 'mid' }
    ];
  },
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
      // the dimension line goes through the point: a snap to the line of another dimension lines them up exactly
      apply: set((n, p) => {
        n.loc = p;
      })
    }
  ],
  draw: (e, color, o, ghost, col) => {
    const g = dimGeom(e);
    ctx.lineWidth = o.hover ? 1.8 : 0.9;
    strokePrims(g.segs.map(([a, b]) => ({ t: 's', a, b })));
    ctx.setLineDash([]);
    ctx.lineWidth = o.hover ? 2.6 : 1.8;
    drawDimEnds(g, col);
    drawTextW(g.tp, g.txt, g.D.th, g.rot, col, 'center', g.D.st);
  },
  /** the screen box of the figure of the dimension (the callouts of the LED strips keep off it) */
  labelBox: e => {
    const g = dimGeom(e);
    return g ? textWBox(g.tp, g.txt, g.D.th, g.rot, 'center', g.D.st) : null;
  },
  fields: e => {
    const own = [['def', 'как в стиле']];
    return [
      { l: 'Окончание', k: 'dend', sel: own.concat(Object.entries(DIM_ENDS)) },
      { l: 'Размер окончания, мм', k: 'dtick', num: true },
      { l: 'Шрифт', k: 'dfont', sel: own.concat(FONTS.map(f => [f, fontLabel(f)])) },
      { l: 'Начертание', k: 'dwt', sel: own.concat(FONT_WEIGHTS.map(([w, n]) => [String(w), n])) },
      { l: 'Высота текста на листе, мм', k: 'dth', num: true },
      {
        l: 'Положение текста',
        k: 'dpos',
        sel: own.concat([
          ['above', 'над линией'],
          ['break', 'в разрыве линии']
        ])
      },
      { l: 'Вернуть стиль размеров', k: 'dreset', bool: true, tip: e.ds ? 'есть свои параметры' : '' }
    ];
  },
  /** Values of the fields of a dimension: its own override, else (numbers) the value of the style. */
  get: (e, k) => {
    const o = e.ds || {},
      st = dimOwn(e);
    return k === 'dend'
      ? o.end || 'def'
      : k === 'dfont'
        ? o.font || 'def'
        : k === 'dwt'
          ? o.wt
            ? String(o.wt)
            : 'def'
          : k === 'dpos'
            ? o.pos || 'def'
            : k === 'dtick'
              ? st.tick
              : k === 'dth'
                ? st.th
                : k === 'dreset'
                  ? false
                  : undefined;
  },
  /** Writes a field of a dimension into its own style e.ds ('def' removes the override; «Вернуть стиль» removes all); true — handled. */
  set: (e, k, raw) => {
    const K = { dend: 'end', dtick: 'tick', dfont: 'font', dwt: 'wt', dth: 'th', dpos: 'pos' }[k];
    if (k === 'dreset') {
      if (raw) delete e.ds;
      return true;
    }
    if (!K) return false;
    const o = { ...(e.ds || {}) };
    if (raw === 'def' || raw === '') delete o[K];
    else if (K === 'tick' || K === 'th' || K === 'wt') {
      const v = parseFloat(String(raw).replace(',', '.'));
      if (!(v > 0)) return true;
      o[K] = v;
    } else if (K === 'end') {
      if (DIM_ENDS[raw]) o.end = raw;
    } else o[K] = String(raw);
    if (Object.keys(o).length) e.ds = o;
    else delete e.ds;
    return true;
  },
  panel: e => `<dt>Значение</dt><dd>${dimGeom(e).txt}</dd>`,
  /** All linear and aligned dimensions are one kind for «Копирование свойств» (the kind `al` / `h` / `v` is only how it is drawn). */
  like: () => true,
  matchStyle: true
};

XT.text = {
  /** «Копирование свойств»: every property of a text is the style of the text. */
  matchStyle: true,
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
    { l: 'Шрифт', k: 'font', sel: FONTS.map(f => [f, fontLabel(f)]) },
    { l: 'Аннотативный (мм на листе)', k: 'anno', bool: true },
    e.anno ? { l: 'Высота на листе, мм', k: 'ph', num: true } : { l: 'Высота в модели, мм', k: 'h', num: true },
    { l: 'Начертание', k: 'wt', sel: FONT_WEIGHTS.map(([w, n]) => [String(w), n]) },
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
      : k === 'wt'
        ? String(fontWeight(e))
        : k === 'ls'
          ? e.ls || 1.35
          : k === 'font'
            ? e.font || docFont()
            : k === 'align'
              ? e.align || 'left'
              : k === 'ph'
                ? e.ph || 3.5
                : undefined,
  /** Weight and bold of a text go together: wt is the weight, bold = wt >= 600 (true — handled). */
  set: (e, k, raw) => {
    if (k === 'wt') {
      const v = parseFloat(raw);
      if (v >= 100 && v <= 900) {
        e.wt = v;
        e.bold = v >= 600;
      }
      return true;
    }
    if (k === 'bold') {
      e.bold = !!raw;
      e.wt = raw ? 700 : 400;
      return true;
    }
    return false;
  },
  panel: textPanel,
  panelAfter: () => `<div class="btnrow"><button class="btn pri" id="pTextEd">Редактировать текст…</button></div>`,
  bind: (el, e) => {
    const pt = el.querySelector('#pTextEd');
    if (pt) pt.onclick = () => textEditor({ e });
  }
};
