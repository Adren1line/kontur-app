import { byId } from '../building/walls/walls.js';
import { wireHopsKey } from './cable-hops.js';
import { wireColor } from './cables.js';
import { MODK } from './devices.js';
import { jbWireKey } from './junction-boxes.js';
import { wireRoute, wireRouteKey } from './routing.js';
import { wireRoute3 } from './wire-flow.js';
import { allKeys } from './wiring.js';
import { CABLES, DEVK, METHODS, groupOf, sysOf, wireLen } from '../routing/engineering-data.js';
import { esc } from '../uikit/dom.js';
import { grpOpts } from '../uikit/forms.js';
import { log } from '../uikit/messages.js';
import { drawWire } from '../view2d/render.js';
import { buildWire3 } from '../view3d/build.js';
import { S } from '../../core/document.js';
import { P, dist, mid, segPt } from '../../core/geom.js';
import { pushUndo } from '../../core/history.js';
import { NV, XT } from '../../core/xt.js';

/**
 * blocks/electrical/wire-xt
 *
 * XT.wire — the element type «wire» (a cable route between devices, the panel and the light fittings) in the registry
 * of element types: plan primitives, picking distance (along the real route in the network view), snap points, grips,
 * mapping, plan drawing, 3D (cache key with the hops over other cables, and the model), the network view, project
 * browser group, the properties panel with its button rows, the «re-route» button and simple fields. The bodies are
 * the existing functions (routing.js, cable-hops.js, view2d/render.js, view3d/build.js, ui/properties.js).
 * The cable rows of the specification are still collected per level in docs/spec.js (they share the table with the devices).
 * Entity: { type:'wire', pts, z, from, to, group, cable, method, sw, manual, rt, … } — see wiring.js.
 */

















XT.wire = {
  net: e => (/UTP|RG/.test(e.cable) ? 'low' : 'el'),
  prims: e => {
    const r = [];
    for (let i = 0; i < e.pts.length - 1; i++) r.push({ t: 's', a: e.pts[i], b: e.pts[i + 1] });
    return r;
  },
  /** In the network view the distance to the real route (behind the ceiling, in the screed); otherwise null — to the plan line. */
  dist: (e, p) => {
    if (NV.on && S.elec.eng !== false && e.id != null) {
      try {
        const R = wireRoute(e);
        if (R.pts3.length > 1) {
          let m = Infinity;
          for (let i = 1; i < R.pts3.length; i++) {
            const a = R.pts3[i - 1],
              b = R.pts3[i];
            m = Math.min(m, dist(segPt(P(a[0], a[1]), P(b[0], b[1]), p), p));
          }
          return Math.max(0, m - R.gof / 2);
        }
      } catch (err) {}
    }
    return null;
  },
  keys: e => {
    const r = [];
    e.pts.forEach(p => r.push({ p, k: 'end' }));
    for (let i = 0; i < e.pts.length - 1; i++) r.push({ p: mid(e.pts[i], e.pts[i + 1]), k: 'mid' });
    return r;
  },
  sample: e => e.pts,
  map: (n, e, f) => {
    n.pts = e.pts.map(f);
  },
  grips: (e, set) => e.pts.map((v, i) => ({ p: v, apply: set((n, p) => (n.pts[i] = p)) })),
  draw: (e, color, o) => drawWire(e, color, o),
  k3own: true,
  k3: e => {
    const zs = [e.from, e.to].map(id => {
      const d = id != null ? byId(id) : null;
      return d ? d.z : null;
    });
    return [
      e.type,
      e.pts,
      e.z,
      e.d,
      e.w,
      e.hh,
      e.shape,
      e.ins,
      e.flex || 0,
      e.tap || 0,
      e.mat || 0,
      [wireColor(e), S.elec.eng !== false ? wireRouteKey(e) : 0, e.method, e.cable],
      e.group != null ? groupOf(e.group).col : 0,
      e.sys ? sysOf(e.sys).col : 0,
      zs
    ];
  },
  /** The hops over other cables and the junction boxes on the route. */
  k3tail: e => wireHopsKey(e) + jbWireKey(e),
  build3: e => buildWire3(e),
  /** The cable as a solid for the IFC export: a disk of the cable radius (8 mm) swept along its 3D route. */
  ifcSolids: e => {
    const pts = wireRoute3(e);
    return pts && pts.length > 1 ? [{ k: 'disk', pts, r: 8, col: wireColor(e) }] : null;
  },
  group: e => `Трасса гр.${e.group} · ${e.cable}`,
  panel: e => wirePanel(e),
  panelAfter: () => wirePanelAfter(),
  fields: () => wireFields(),
  /** The «re-route» button: drops the fixed route. */
  bind: (el, e, changed) => {
    const b = el.querySelector('#bReroute');
    if (b)
      b.onclick = () => {
        pushUndo();
        delete e.rt;
        changed();
        log('Трасса пересчитана');
      };
  }
};

/** Simple fields of a cable route for the properties table (XT.wire.fields). */
function wireFields() {
  return [
    {
      l: 'Клавиша выключателя',
      k: 'swkey',
      sel: [
        ['', '— (питание / розетки)'],
        ...allKeys().map(k => [
          k.dev + '|' + k.key,
          `№${k.dev} · ${k.name} (${(MODK[k.mod] || DEVK[k.mod] || { n: k.mod }).n})`
        ])
      ]
    },
    { l: 'Группа', k: 'group', sel: grpOpts() },
    { l: 'Кабель', k: 'cable', sel: CABLES.map(c => [c, c]) },
    { l: 'Прокладка', k: 'method', sel: Object.entries(METHODS).map(([k, m]) => [k, m.n]) },
    { l: 'Отметка трассы', k: 'z', num: true },
    {
      l: 'Монтажная трасса',
      k: 'manual',
      sel: [
        ['', 'авто (кратчайшая, пакетами)'],
        ['1', 'вручную — по линии провода']
      ]
    }
  ];
}
/** Properties panel of a cable route (XT.wire.panel): the cable length and its ends. */
function wirePanel(e) {
  let h = '';
  const ro = (k, v) => (h += `<dt>${k}</dt><dd>${v}</dd>`);
  const L = wireLen(e);
  h += `<div class="hd">Длина кабеля</div>`;
  ro('В плане', (L.plan / 1000).toFixed(2) + ' м');
  ro('Опуски к устройствам', (L.drops / 1000).toFixed(2) + ' м');
  ro('Запас на подключение', (L.reserve / 1000).toFixed(2) + ' м');
  if (L.extra) ro('Возврат до светильника', (L.extra / 1000).toFixed(2) + ' м');
  ro('Итого', `<b>${(L.total / 1000).toFixed(2)} м</b>`);
  const a = e.from != null ? byId(e.from) : null,
    b = e.to != null ? byId(e.to) : null;
  ro('Откуда', a ? esc(DEVK[a.kind].n) : '—');
  ro('Куда', b ? esc(DEVK[b.kind].n) : '—');
  return h;
}
/** Button rows of a cable route under the properties table (XT.wire.panelAfter). */
function wirePanelAfter() {
  return (
    `<div class="btnrow"><button class="btn" id="bReroute" title="Трасса зафиксирована и не меняется при правке стен или скрытии слоёв. Нажмите, чтобы проложить заново.">Перетрассировать</button></div>` +
    `<div class="btnrow"><button class="btn" id="bMEPopen">Группы электрики…</button></div>`
  );
}

