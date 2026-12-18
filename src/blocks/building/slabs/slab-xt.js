/**
 * blocks/building/slabs/slab-xt.js
 *
 * XT.slab — the element type «slab» (floor slab, ceiling slab) in the registry of element types: plan primitives,
 * snap points, grips, mapping (move / rotate / mirror), plan drawing, 3D (cache key and model), project browser
 * group, the properties panel and its button, simple fields, the specification row and the IFC class. The bodies
 * are the existing functions (railings.js, second-light.js, view3d/build.js, ui/properties.js …); the generic code
 * reaches them only through XT.slab.
 * Entity: { type:'slab', pts, th, z, role? ('ceil' — a ceiling slab) } — see commands/commands.js (mkSlab).
 */
import { closedSegs } from '../../../core/entity-geometry.js';
import { $, ctx } from '../../../core/env.js';
import { fmt, mid } from '../../../core/geom.js';
import { pushUndo } from '../../../core/history.js';
import { XT } from '../../../core/xt.js';
import { startCmd } from '../../commands/index.js';
import { edgeGrips } from '../../drafting/index.js';
import { escNum, log } from '../../uikit/index.js';
import { pathPoly, pickAt } from '../../view2d/index.js';
import { buildSlab3 } from '../../view3d/index.js';
import { slabArea, slabHoles, slabOutline, slabRiserHoles } from './railings.js';
import { slabPierce } from './second-light.js';

XT.slab = {
  layer: 'Перекрытия',
  prims: e => closedSegs(e.pts),
  keys: e => {
    const r = [];
    e.pts.forEach(p => r.push({ p, k: 'end' }));
    closedSegs(e.pts).forEach(s => r.push({ p: mid(s.a, s.b), k: 'mid' }));
    return r;
  },
  sample: e => e.pts,
  map: (n, e, f) => {
    n.pts = e.pts.map(f);
  },
  /** Mirror: the bulges of a polyline outline change their sign. */
  mirror: (n, e) => {
    if (e.b) n.b = e.b.map(x => -(x || 0));
  },
  grips: (e, set) =>
    e.pts
      .map((v, i) => ({ p: v, apply: set((n, p) => (n.pts[i] = p)) }))
      .concat(e.pts.length <= 200 ? edgeGrips(e, set) : []),
  draw: (e, color, o) => {
    pathPoly(e.pts);
    ctx.lineWidth = o.hover ? 2 : 1;
    ctx.stroke();
    slabPassMarks(e);
  },
  k3own: true,
  k3: e => [slabOutline(e), e.th, e.z, slabHoles(e), slabPierce(e)],
  build3: e => buildSlab3(e),
  group: e => `Перекрытие ${fmt(e.th)} мм`,
  panel: e => slabPanel(e),
  panelAfter: e => slabPanelAfter(e),
  bind: (el, e, changed) => bindSlabLine(el, e, changed),
  fields: () => [
    { l: 'Толщина', k: 'th', num: true },
    { l: 'Отметка верха', k: 'z', num: true }
  ],
  spec: (e, put) => {
    put('Конструкции', 's' + e.th, { name: `Перекрытие ${fmt(e.th)} мм`, u: 'м²', base: true }, r => {
      // the area of the slab: its outline without the openings (shole) that cut it
      r.q += slabArea(e).net / 1e6;
      r.ids.push(e.id);
    });
  },
  ifc: () => ['IFCSLAB', 'FLOOR', 'Pset_SlabCommon'],
  /** The slab as a solid for the IFC export: a prism over its outline (the holes of the stairs and shafts as voids of the profile), from the underside to the top `z`. */
  ifcSolids: e => {
    if (!e.pts || e.pts.length < 3 || !(e.th > 0)) return null;
    const holes = (slabHoles(e) || []).map(h => h.map(p => [p.x, p.y])).filter(h => h.length > 2);
    return [
      { k: 'ext', pts: slabOutline(e).map(p => [p.x, p.y]), holes, z0: (e.z || 0) - e.th, depth: e.th, col: '#b9b4ab' }
    ];
  }
};

/** Plan symbol of the holes that risers and shafts make in the slab: the dashed contour and a cross, like an opening (shole). */
function slabPassMarks(e) {
  const hs = slabRiserHoles(e);
  if (!hs.length) return;
  ctx.save();
  ctx.strokeStyle = '#e07a5f';
  ctx.lineWidth = 1.3;
  ctx.setLineDash([4, 3]);
  for (const h of hs) {
    pathPoly(h);
    ctx.stroke();
    const n = h.length,
      k = n >> 1;
    ctx.setLineDash([]);
    pathPoly([h[0], h[k]], false);
    ctx.stroke();
    pathPoly([h[n >> 2], h[(3 * n) >> 2]], false);
    ctx.stroke();
    ctx.setLineDash([4, 3]);
  }
  ctx.restore();
}
/** Properties panel of a slab (XT.slab.panel): the area without the openings (and what the openings take), the volume. */
function slabPanel(e) {
  const A = slabArea(e);
  return (
    `<dt>Площадь</dt><dd>${(A.net / 1e6).toFixed(2)} м²` +
    (A.n
      ? ` <span class="hint">контур ${(A.gross / 1e6).toFixed(2)} − отверстия ${(A.holes / 1e6).toFixed(2)} (${escNum(A.n)} шт)</span>`
      : '') +
    `</dd><dt>Объём</dt><dd>${((A.net / 1e6) * ((e.th || 0) / 1000)).toFixed(2)} м³</dd>`
  );
}
/** Button row of a slab under the properties table (XT.slab.panelAfter). */
function slabPanelAfter() {
  return `<div class="btnrow"><button class="btn" id="bSlabLine">Контур из полилинии…</button></div>`;
}
/** Binds the slab panel (XT.slab.bind): «outline from a polyline». */
function bindSlabLine(el, e, changed) {
  const bsl = $('#bSlabLine');
  if (bsl)
    bsl.onclick = () => {
      const sl = e;
      startCmd('slabfrom', {
        name: 'slabfrom',
        noSnap: true,
        prompt: () => 'Замкнутая полилиния для контура:',
        onPoint(p) {
          const x = pickAt(p, y => y.type === 'pline' && y.closed);
          if (!x) {
            log('Нужна замкнутая полилиния', true);
            return;
          }
          pushUndo();
          sl.pts = x.pts.slice();
          changed();
          return 'end';
        },
        onEnter: () => 'end'
      });
    };
}
