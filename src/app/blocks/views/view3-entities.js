import { kw } from '../commands/commands.js';
import { defineTools } from '../commands/tools.js';
import { drawEnt, drawTextW, pathPoly, seg } from '../view2d/render.js';
import { w2s } from '../view2d/viewport.js';
import { openViews } from './views.js';
import { S, ensureLayer, view } from '../../core/document.js';
import { closedSegs } from '../../core/entity-geometry.js';
import { C, DS, TAU, TFONT, ctx } from '../../core/env.js';
import { P, add, dot, fmt, mul, nrm, sub } from '../../core/geom.js';
import { addEnt } from '../../core/history.js';
import { XT } from '../../core/xt.js';

/**
 * blocks/views/view3-entities
 *
 * View entities: horizontal and complex sections, 3D boxes.
 */










/* ---------- engineering view entities: horizontal / complex section, 3D box ---------- */
export const V3K = {
  h: 'Горизонтальный разрез',
  c: 'Сложный разрез',
  box: '3D-вид в кубе сечения',
  sb: '3D-вид с секущим кубом'
};
export function v3rect(e) {
  const x0 = Math.min(e.a.x, e.b.x),
    x1 = Math.max(e.a.x, e.b.x),
    y0 = Math.min(e.a.y, e.b.y),
    y1 = Math.max(e.a.y, e.b.y);
  return { x0, x1, y0, y1, pts: [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)] };
}
XT.view3 = {
  layer: 'Аннотации',
  anno: true,
  prims: e =>
    e.kind === 'c' ? e.pts.slice(1).map((p, i) => ({ t: 's', a: e.pts[i], b: p })) : closedSegs(v3rect(e).pts),
  keys: e => (e.kind === 'c' ? e.pts : v3rect(e).pts).map(p => ({ p, k: 'end' })),
  sample: e => (e.kind === 'c' ? e.pts : v3rect(e).pts),
  map: (n, e, f) => {
    if (e.kind === 'c') n.pts = e.pts.map(f);
    else {
      n.a = f(e.a);
      n.b = f(e.b);
    }
  },
  grips: (e, set) =>
    e.kind === 'c'
      ? e.pts.map((v, i) => ({ p: v, apply: set((n, p) => (n.pts[i] = p)) }))
      : [
          { p: e.a, apply: set((n, p) => (n.a = p)) },
          { p: e.b, apply: set((n, p) => (n.b = p)) }
        ],
  draw(e, color, o, ghost, col0) {
    if (e.vw && e.vw.hatch != null && !o.sel && !o.hover && !ghost) return;
    const col = ghost ? C.ghost : o.sel ? C.sel : '#8fd0e8';
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = o.hover ? 2 : 1.3;
    if (e.kind === 'c') {
      ctx.setLineDash([16, 4, 3, 4]);
      ctx.lineWidth = 1.6;
      pathPoly(e.pts, false);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineWidth = 3.2;
      for (let i = 1; i < e.pts.length - 1; i++) {
        const p = e.pts[i],
          q = w2s(p);
        ctx.beginPath();
        ctx.arc(q.x, q.y, 2.5, 0, TAU);
        ctx.fill();
      }
      const L = Math.max(300, 24 / view.k);
      if (e.orient !== 'h' && e.pts.length > 1) {
        for (const [i, j] of [
          [0, 1],
          [e.pts.length - 1, e.pts.length - 2]
        ]) {
          const p = e.pts[i];
          const seg0 = nrm(sub(e.pts[1], e.pts[0]));
          const dir = mul(P(-seg0.y, seg0.x), e.flip ? -1 : 1);
          ctx.lineWidth = 1.6;
          const tip_ = add(p, mul(dir, L));
          seg(p, tip_);
          drawTextW(add(tip_, mul(dir, L * 0.3)), e.name || '', DS.th * 1.2, 0, col, 'center');
        }
      } else if (e.pts.length > 1) {
        const m = e.pts[0];
        drawTextW(add(m, P(0, L * 0.4)), `${e.name} · +${fmt(e.z1)} / +${fmt(e.z2)}`, DS.th, 0, col, 'left');
      }
    } else {
      const r = v3rect(e);
      ctx.setLineDash(e.kind === 'box' ? [10, 4, 2, 4] : e.kind === 'sb' ? [3, 3] : [8, 4]);
      pathPoly(r.pts);
      ctx.stroke();
      ctx.setLineDash([]);
      if (!ghost) {
        const s = w2s(P(r.x0, r.y1));
        ctx.font = `600 11px ${TFONT}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillText(
          e.kind === 'box' || e.kind === 'sb'
            ? `${e.name} · ${e.kind === 'sb' ? 'секущий куб' : 'куб'} +${fmt(e.z0)}…+${fmt(e.z1)}`
            : `${e.name} · разрез на +${fmt(e.z)}`,
          s.x + 4,
          s.y - 3
        );
      }
    }
  },
  k3: () => null,
  group: e => `${V3K[e.kind]} ${e.name}`,
  panel: e =>
    `<div class="btnrow" style="grid-column:1/-1"><button class="btn pri" data-xa="openview">Открыть в «Проектных видах»</button></div>`,
  action(e, a) {
    if (a === 'openview') openViews(e.id);
  },
  spec() {}
};
function v3name(kind) {
  const pre = { h: 'ГР-', c: 'СР-', box: 'К-', sb: '3D-' }[kind];
  const used = new Set(S.ents.filter(e => e.type === 'view3').map(e => e.name));
  let k = 1;
  while (used.has(pre + k)) k++;
  return pre + k;
}
function mkHsect() {
  let a = null,
    b = null;
  return {
    name: 'hsect',
    base: () => (b ? null : a),
    prompt: () =>
      !a
        ? 'Горизонтальный разрез: первый угол области:'
        : !b
          ? 'Второй угол:'
          : 'Высота секущей плоскости, мм (Enter — 1200):',
    hasValue: () => !!b,
    onValue(v) {
      addEnt({
        type: 'view3',
        kind: 'h',
        a,
        b,
        z: v,
        name: v3name('h'),
        vw: { scale: 50, depth: v, detail: true, layers: {} },
        layer: ensureLayer('Аннотации')
      });
      return 'end';
    },
    onPoint(p) {
      if (!a) {
        a = p;
        return;
      }
      if (!b) {
        b = p;
        return;
      }
    },
    onEnter() {
      if (b) {
        addEnt({
          type: 'view3',
          kind: 'h',
          a,
          b,
          z: 1200,
          name: v3name('h'),
          vw: { scale: 50, depth: 1200, detail: true, layers: {} },
          layer: ensureLayer('Аннотации')
        });
        return 'end';
      }
      return 'end';
    },
    preview(cur) {
      if (a && !b) drawEnt({ type: 'view3', kind: 'h', a, b: cur, z: 1200, name: '' }, 'ghost');
    }
  };
}
const vbVw = kind =>
  kind === 'sb'
    ? { scale: 50, style: 'revit', dir: [1, 1, -0.82], layers: {} }
    : { scale: 20, detail: true, explode: null, f: 0.6, layers: {} };
function mkVbox(kind = 'box') {
  let a = null,
    b = null,
    z0 = null;
  return {
    name: kind === 'sb' ? 'sbox' : 'vbox',
    base: () => (b ? null : a),
    prompt: () =>
      !a
        ? `${kind === 'sb' ? '3D-вид с секущим кубом' : '3D-куб'}: первый угол в плане:`
        : !b
          ? 'Второй угол:'
          : z0 == null
            ? 'Низ куба, мм (Enter — 0):'
            : `Верх куба, мм (Enter — ${S.ceil + 300}):`,
    hasValue: () => !!b,
    onValue(v) {
      if (z0 == null) {
        z0 = v;
        return;
      }
      addEnt({
        type: 'view3',
        kind,
        a,
        b,
        z0,
        z1: v,
        name: v3name(kind),
        vw: vbVw(kind),
        layer: ensureLayer('Аннотации')
      });
      return 'end';
    },
    onPoint(p) {
      if (!a) {
        a = p;
        return;
      }
      if (!b) {
        b = p;
        return;
      }
    },
    onEnter() {
      if (b) {
        if (z0 == null) {
          z0 = 0;
          return;
        }
        addEnt({
          type: 'view3',
          kind,
          a,
          b,
          z0,
          z1: S.ceil + 300,
          name: v3name(kind),
          vw: vbVw(kind),
          layer: ensureLayer('Аннотации')
        });
        return 'end';
      }
      return 'end';
    },
    preview(cur) {
      if (a && !b) drawEnt({ type: 'view3', kind, a, b: cur, z0: 0, z1: 0, name: '' }, 'ghost');
    }
  };
}
function mkCsect() {
  const pts = [];
  let orient = mkCsect.o || 'v',
    ask = null,
    z1 = 1200,
    z2 = 600,
    side = false;
  const mk = flip => {
    addEnt({
      type: 'view3',
      kind: 'c',
      orient,
      pts: pts.slice(),
      flip,
      z1,
      z2,
      name: v3name('c'),
      vw: { scale: 50, depth: 4000, detail: true, layers: {} },
      layer: ensureLayer('Аннотации')
    });
    return 'end';
  };
  return {
    name: 'csect',
    base: () => (side || ask ? null : pts[pts.length - 1]),
    prompt: () =>
      ask === 'z1'
        ? `Высота сечения слева от линии, мм <${z1}>:`
        : ask === 'z2'
          ? `Высота справа, мм <${z2}>:`
          : side
            ? 'Сторона взгляда — щёлкните с нужной стороны:'
            : `Сложный разрез (${orient === 'v' ? 'вертикальный, развёрнутый' : 'горизонтальный, ступенчатый'}): ${pts.length ? 'следующая точка линии или Enter' : 'первая точка линии'} или [Вертикальный/Горизонтальный]:`,
    hasValue: () => !!ask,
    onValue(v) {
      if (ask === 'z1') {
        z1 = v;
        ask = 'z2';
        return;
      }
      if (ask === 'z2') {
        z2 = v;
        ask = null;
        return mk(false);
      }
    },
    onInput(s) {
      if (kw(s, 'в', 'вертикальный', 'v')) {
        orient = mkCsect.o = 'v';
        return true;
      }
      if (kw(s, 'г', 'горизонтальный', 'h')) {
        orient = mkCsect.o = 'h';
        return true;
      }
      return false;
    },
    onPoint(p) {
      if (ask) return;
      if (side) {
        const u = nrm(sub(pts[1], pts[0]));
        return mk(dot(sub(p, pts[0]), P(-u.y, u.x)) < 0);
      }
      pts.push(p);
    },
    onEnter() {
      if (ask) {
        if (ask === 'z1') {
          ask = 'z2';
          return;
        }
        ask = null;
        return mk(false);
      }
      if (pts.length < 2) return 'end';
      if (orient === 'v') {
        side = true;
        return;
      }
      ask = 'z1';
    },
    preview(cur) {
      if (pts.length && !side && !ask)
        drawEnt({ type: 'view3', kind: 'c', orient, pts: pts.concat([cur]), name: '' }, 'ghost');
    }
  };
}

/* ---------- tools ---------- */
defineTools({
  hsect: {
    command: { t: 'ГОР. РАЗРЕЗ', m: mkHsect, a: ['hsect', 'гр', 'горразрез'] },
    title: 'Горизонтальный разрез (секущая плоскость на высоте) · ГР',
    icon: '<rect x="3" y="5" width="14" height="10" stroke-dasharray="3 2"/><path d="M2 10h16"/><path d="M6 10v-3M14 10v-3"/>'
  },
  csect: {
    command: { t: 'СЛОЖНЫЙ РАЗРЕЗ', m: mkCsect, a: ['csect', 'ср', 'сложный'] },
    title: 'Сложный разрез по ломаной: вертикальный развёрнутый или горизонтальный ступенчатый · СР',
    icon: '<path d="M2 15h6V6h10" stroke-dasharray="4 2 1 2"/><path d="M2 15v3M18 6V3"/>'
  },
  vbox: {
    command: { t: '3D-КУБ', m: mkVbox, a: ['vbox', 'куб', '3dкуб'] },
    title: '3D-вид в кубе сечения + составные части объекта · КУБ',
    icon: '<path d="M4 7l6-3 6 3v7l-6 3-6-3z"/><path d="M4 7l6 3 6-3M10 10v7" stroke-dasharray="2 1.6"/>'
  },
  sbox: {
    command: { t: 'СЕККУБ', m: () => mkVbox('sb'), a: ['sbox', 'секкуб', 'секущийкуб', '3dвид'] },
    title: '3D-вид с секущим кубом: видовой домик, тонировка, заливка сечений · СЕККУБ',
    icon: '<path d="M4 7l6-3 6 3v7l-6 3-6-3z" stroke-dasharray="2 1.6"/><path d="M7 9l3 1.5 3-1.5v4l-3 1.5-3-1.5z"/>'
  }
});

