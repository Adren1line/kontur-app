/**
 * blocks/drafting/annotations
 *
 * Annotations: callouts (notes), section marks, node marks.
 */
import { S, view } from '../../core/document.js';
import { closedSegs, samplePts } from '../../core/entity-geometry.js';
import { C, DS, TAU, TFONT, ctx } from '../../core/env.js';
import { P, add, ang, clamp, dist, inPoly, mid, mul, nrm, polar, polyCentroid, sub } from '../../core/geom.js';
import { changed } from '../../core/history.js';
import { XT } from '../../core/xt.js';
import { groupName } from '../../ui/browser-panel.js';
import { byId } from '../building/index.js';
import { ventLabel } from '../hvac/index.js';
import { esc, xGroups } from '../uikit/index.js';
import { drawTextW, pathPoly, seg, textWBox, w2s } from '../view2d/index.js';
import { applyClip, sceneState, setView } from '../view3d/index.js';

/* ---------- annotations: callouts, sections, nodes ---------- */
export function noteText(e) {
  const t = e.target != null ? byId(e.target) : null;
  const own = (e.text || '').trim();
  if (own) return own;
  if (t && t.meta && t.meta.note) return t.meta.note;
  // ventilation and air conditioning: the text comes from the model — the drawing form, with the mark and
  // the figures read off the sheet; the catalogue model stays in the properties and the specification
  const v = t ? ventLabel(t, true) : null;
  if (v) return v;
  return t ? groupName(t) : 'Заметка';
}
function noteBox(e) {
  const s = noteText(e).split('\n').slice(0, 4);
  const h = DS.th * 0.9,
    w = Math.max(...s.map(l => l.length)) * h * 0.56 + h;
  return { lines: s, h, w, H: s.length * h * 1.35 + h * 0.6 };
}
function noteAnchor(e) {
  const t = e.target != null ? byId(e.target) : null;
  if (!t) return e.a || e.p;
  if (e.a) return e.a;
  const sp = samplePts(t);
  return sp.length ? polyCentroid(sp) : e.p;
}
/** A point of the callout in its own frame (x along the text, y up) in the model; the frame is turned by e.rot. */
function noteAt(e, x, y) {
  const r = e.rot || 0;
  return r ? add(e.p, P(x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r))) : add(e.p, P(x, y));
}
XT.note = {
  layer: 'Аннотации',
  anno: true,
  prims: e => {
    const b = noteBox(e);
    const p = e.p;
    return [
      { t: 's', a: noteAnchor(e), b: p },
      ...closedSegs([p, noteAt(e, b.w, 0), noteAt(e, b.w, b.H), noteAt(e, 0, b.H)])
    ];
  },
  dist: (e, p) => {
    const b = noteBox(e);
    return inPoly(p, [e.p, noteAt(e, b.w, 0), noteAt(e, b.w, b.H), noteAt(e, 0, b.H)]) ? 0 : null;
  },
  keys: e => [{ p: e.p, k: 'ins' }],
  sample: e => {
    const b = noteBox(e);
    return [e.p, noteAt(e, b.w, b.H), noteAnchor(e)];
  },
  map: (n, e, f) => {
    n.p = f(e.p);
    if (e.a) n.a = f(e.a);
  },
  grips: (e, set) => [
    { p: e.p, apply: set((n, p) => (n.p = p)) },
    { p: noteAnchor(e), apply: set((n, p) => (n.a = p)) }
  ],
  /** the screen boxes of the note: the lines of a leader of a system element, else the plate of the note */
  labelBox(e) {
    const b = noteBox(e);
    if (e.auto === 'vent')
      return b.lines.map((l, i) =>
        textWBox(noteAt(e, b.h * 0.3, b.h * 0.35 + (b.lines.length - 1 - i) * b.h * 1.35), l, b.h, e.rot || 0, 'left')
      );
    const q = [e.p, noteAt(e, b.w, 0), noteAt(e, b.w, b.H), noteAt(e, 0, b.H)].map(w2s);
    return {
      x0: Math.min(...q.map(v => v.x)),
      x1: Math.max(...q.map(v => v.x)),
      y0: Math.min(...q.map(v => v.y)),
      y1: Math.max(...q.map(v => v.y))
    };
  },
  draw(e, color, o, ghost, col) {
    const b = noteBox(e),
      A = noteAnchor(e);
    const tgt = e.target != null ? byId(e.target) : null;
    const c = ghost ? C.ghost : o.sel ? C.sel : '#f2c879';
    if (e.auto === 'vent') {
      // a leader of a system element: thin line to a shelf, the text above the shelf (lines from the model)
      const ink = ghost ? C.ghost : o.sel ? C.sel : col || '#d9dde1';
      ctx.strokeStyle = ink;
      ctx.fillStyle = ink;
      ctx.lineWidth = o.hover ? 1.6 : 0.8;
      const sh0 = e.p,
        sh1 = noteAt(e, b.w, 0);
      const r0 = e.rot || 0;
      const start = (A.x - e.p.x) * Math.cos(r0) + (A.y - e.p.y) * Math.sin(r0) <= b.w / 2 ? sh0 : sh1;
      seg(A, start);
      seg(sh0, sh1);
      const s = w2s(A);
      ctx.beginPath();
      ctx.arc(s.x, s.y, 2.2, 0, TAU);
      ctx.fill();
      b.lines.forEach((l, i) =>
        drawTextW(
          noteAt(e, b.h * 0.3, b.h * 0.35 + (b.lines.length - 1 - i) * b.h * 1.35),
          l,
          b.h,
          e.rot || 0,
          ink,
          'left'
        )
      );
      return;
    }
    ctx.strokeStyle = c;
    ctx.fillStyle = c;
    ctx.lineWidth = 1;
    const near = noteAt(e, 0, b.H / 2);
    seg(A, near);
    const s = w2s(A);
    ctx.beginPath();
    ctx.arc(s.x, s.y, 3, 0, TAU);
    ctx.fill();
    const q = [e.p, noteAt(e, b.w, 0), noteAt(e, b.w, b.H), noteAt(e, 0, b.H)];
    pathPoly(q);
    ctx.fillStyle = 'rgba(30,34,39,0.92)';
    ctx.fill();
    ctx.strokeStyle = c;
    ctx.lineWidth = o.hover ? 2 : 1.2;
    ctx.stroke();
    b.lines.forEach((l, i) =>
      drawTextW(
        noteAt(e, b.h * 0.5, b.H - b.h * 0.35 - (i + 1) * b.h * 1.35 + b.h * 0.35),
        l,
        b.h,
        e.rot || 0,
        c,
        'left'
      )
    );
    if (tgt && tgt.meta && (tgt.meta.data || []).length) {
      const t = w2s(noteAt(e, b.w, b.H));
      ctx.fillStyle = c;
      ctx.font = `600 9px ${TFONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(`+${tgt.meta.data.length} поля`, t.x - 3, t.y + 10);
    }
  },
  k3: () => null,
  group: e => 'Выноска',
  panel: e =>
    xGroups(e, [
      [
        'Выноска',
        '',
        [
          ['Свой текст (пусто — заметка элемента)', 'text', 't'],
          ['Элемент', e.target != null && byId(e.target) ? esc(groupName(byId(e.target))) : 'не привязана', 'r']
        ]
      ]
    ]),
  spec() {}
};
XT.sect = {
  layer: 'Аннотации',
  anno: true,
  prims: e => [{ t: 's', a: e.a, b: e.b }],
  keys: e => [
    { p: e.a, k: 'end' },
    { p: e.b, k: 'end' }
  ],
  sample: e => [e.a, e.b],
  map: (n, e, f) => {
    n.a = f(e.a);
    n.b = f(e.b);
  },
  grips: (e, set, mv) => [
    { p: e.a, apply: set((n, p) => (n.a = p)) },
    { p: e.b, apply: set((n, p) => (n.b = p)) },
    { p: mid(e.a, e.b), apply: mv(mid(e.a, e.b)) }
  ],
  /** Unit vector of the viewing direction of the section (hook dir of the contract). */
  dir: e => {
    const u = nrm(sub(e.b, e.a));
    return mul(P(-u.y, u.x), e.flip ? -1 : 1);
  },
  /** the screen boxes of the two section marks (the letters at the ends of the cut line) */
  labelBox(e) {
    const u = nrm(sub(e.b, e.a)),
      d = XT.sect.dir(e),
      L = Math.max(300, 24 / view.k);
    return [
      [e.a, -1],
      [e.b, 1]
    ].map(([p, sg]) =>
      textWBox(add(add(p, mul(d, L * 1.1)), mul(u, sg * L * 0.25)), e.name || 'А', DS.th * 1.3, 0, 'center')
    );
  },
  draw(e, color, o, ghost, col) {
    const c = ghost ? C.ghost : o.sel ? C.sel : S.x.clip === e.id ? '#e9ab45' : '#f2c879';
    ctx.strokeStyle = c;
    ctx.fillStyle = c;
    ctx.lineWidth = 1;
    ctx.setLineDash([16, 4, 3, 4]);
    seg(e.a, e.b);
    ctx.setLineDash([]);
    const u = nrm(sub(e.b, e.a)),
      d = XT.sect.dir(e),
      L = Math.max(300, 24 / view.k);
    for (const [p, sg] of [
      [e.a, -1],
      [e.b, 1]
    ]) {
      ctx.lineWidth = 3.2;
      seg(p, sub(p, mul(u, sg * L * 0.8)));
      ctx.lineWidth = 1.6;
      const tip_ = add(p, mul(d, L));
      seg(p, tip_);
      const s = w2s(tip_),
        t = w2s(p);
      const an = Math.atan2(s.y - t.y, s.x - t.x);
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - 9 * Math.cos(an - 0.4), s.y - 9 * Math.sin(an - 0.4));
      ctx.lineTo(s.x - 9 * Math.cos(an + 0.4), s.y - 9 * Math.sin(an + 0.4));
      ctx.closePath();
      ctx.fill();
      drawTextW(add(add(p, mul(d, L * 1.1)), mul(u, sg * L * 0.25)), e.name || 'А', DS.th * 1.3, 0, c, 'center');
    }
  },
  k3: () => null,
  group: e => `Разрез ${e.name}`,
  panel: e =>
    xGroups(e, [
      [
        'Разрез',
        e.name,
        [
          ['Обозначение', 'name', 't'],
          ['Смотреть в обратную сторону', 'flip', 'b'],
          ['Лист / примечание', 'sheet', 't'],
          [
            'Заливка сечения при подрезке 3D',
            'capFill',
            's',
            [
              ['', 'Чёрная (обычный 3D)'],
              ['mat', 'По материалам слоёв']
            ]
          ]
        ]
      ]
    ]) +
    `<div class="btnrow"><button class="btn ${S.x.clip === e.id ? 'pri' : ''}" data-xa="clip">${S.x.clip === e.id ? 'Снять подрезку 3D' : 'Подрезать 3D по разрезу'}</button></div>`,
  onSet(e, p) {
    if (p === 'capFill') applyClip();
  },
  action(e, a) {
    if (a === 'clip') {
      S.x.clip = S.x.clip === e.id ? null : e.id;
      if (S.x.clip && sceneState.viewMode === 'plan') setView('split');
      applyClip();
      changed();
    }
  },
  spec() {}
};
XT.node = {
  layer: 'Аннотации',
  anno: true,
  prims: e => [{ t: 'c', c: e.c, r: e.r }],
  keys: e => [{ p: e.c, k: 'cen' }],
  sample: e => [add(e.c, P(-e.r, -e.r)), add(e.c, P(e.r, e.r))],
  map: (n, e, f) => {
    n.c = f(e.c);
    if (e.tag) n.tag = f(e.tag);
  },
  grips: (e, set) => [
    {
      p: e.c,
      apply: set((n, p) => {
        const d = sub(p, e.c);
        n.c = p;
        if (e.tag) n.tag = add(e.tag, d);
      })
    },
    { p: add(e.c, P(e.r, 0)), apply: set((n, p) => (n.r = Math.max(50, dist(p, n.c)))) },
    { p: e.tag || add(e.c, P(e.r * 1.6, e.r * 1.2)), apply: set((n, p) => (n.tag = p)) }
  ],
  draw(e, color, o, ghost, col) {
    const c = ghost ? C.ghost : o.sel ? C.sel : '#f2c879';
    ctx.strokeStyle = c;
    ctx.fillStyle = c;
    ctx.lineWidth = o.hover ? 2 : 1.2;
    ctx.setLineDash([8, 4]);
    pathPoly(Array.from({ length: 40 }, (_, i) => polar(e.c, (i / 40) * TAU, e.r)));
    ctx.stroke();
    ctx.setLineDash([]);
    const tg = e.tag || add(e.c, P(e.r * 1.6, e.r * 1.2));
    const R = Math.max(DS.th * 1.4, 14 / view.k);
    seg(polar(e.c, ang(sub(tg, e.c)), e.r), tg);
    const s = w2s(tg);
    ctx.beginPath();
    ctx.arc(s.x, s.y, R * view.k, 0, TAU);
    ctx.fillStyle = 'rgba(30,34,39,0.95)';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s.x - R * view.k, s.y);
    ctx.lineTo(s.x + R * view.k, s.y);
    ctx.stroke();
    ctx.fillStyle = c;
    ctx.font = `600 ${clamp(R * view.k * 0.7, 9, 16)}px ${TFONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(e.num || '1', s.x, s.y - R * view.k * 0.45);
    ctx.font = `${clamp(R * view.k * 0.5, 8, 12)}px ${TFONT}`;
    ctx.fillText(e.sheet || '—', s.x, s.y + R * view.k * 0.48);
  },
  k3: () => null,
  group: e => `Узел ${e.num}`,
  panel: e =>
    xGroups(e, [
      [
        'Узел',
        e.num,
        [
          ['Номер', 'num', 't'],
          ['Лист', 'sheet', 't'],
          ['Название', 'title', 't'],
          ['Радиус', 'r', 'n']
        ]
      ]
    ]) +
    `<p class="hint">Узел — точка привязки детального чертежа. Данные, файлы (DXF/PDF узла) и заметки прикрепляются ниже в «Заметка и данные».</p>`,
  spec() {}
};
