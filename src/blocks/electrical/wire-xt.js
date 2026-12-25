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
import { S, overlayVis } from '../../core/document.js';
import { P, dist, fmtNum, mid, segPt } from '../../core/geom.js';
import { pushUndo } from '../../core/history.js';
import { NV, XT } from '../../core/xt.js';
import { byId } from '../building/index.js';
import { CABLES, DEVK, METHODS, groupOf, methodZ, sysOf, wireLen } from '../routing/index.js';
import { esc, grpOpts, log } from '../uikit/index.js';
import { captionBoxRot, drawWire, wireCaption } from '../view2d/index.js';
import { buildWire3 } from '../view3d/index.js';
import { wireHopsKey } from './cable-hops.js';
import { gofraFor, wireColor } from './cables.js';
import { clipReady } from './conduit-clips.js';
import { devZEff } from './dev-height.js';
import { MODK } from './devices.js';
import { jbWireKey } from './junction-boxes.js';
import { entryField, entrySet, portKey } from './panel-entries.js';
import { routeZ, wireEngCaption, wireRoute, wireRouteKey, wireZRange } from './routing.js';
import { WIRE_PALETTE, wireColorWarn } from './wire-colors.js';
import { wireRoute3 } from './wire-flow.js';
import { allKeys } from './wiring.js';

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
  /** the screen box of the caption of the cable (the engineering view: kind, corrugation; the plain one: group, key, cable) */
  labelBox: e => {
    let T;
    const R = NV.on && S.elec.eng !== false && e.id != null ? wireRoute(e) : null;
    if (R && R.pts3.length) T = wireEngCaption(e, R);
    else if (overlayVis('cable') !== 'off') T = wireCaption(e);
    return T ? captionBoxRot(T.t, T.s, T.font, T.an, 'center', 'bottom', T.dy) : null;
  },
  draw: (e, color, o) => drawWire(e, color, o),
  k3own: true,
  k3: e => {
    const zs = [e.from, e.to].map(id => {
      const d = id != null ? byId(id) : null;
      return d ? devZEff(d) : null;
    });
    return [
      e.type,
      e.pts,
      e.z,
      e.zu || 0,
      e.d,
      e.w,
      e.hh,
      e.shape,
      e.ins,
      e.flex || 0,
      e.tap || 0,
      e.mat || 0,
      [wireColor(e), S.elec.eng !== false ? wireRouteKey(e) : 0, e.method, e.cable, clipReady(gofraFor(e.cable))],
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
  fields: e => wireFields(e),
  /** «Отметка трассы» shows the height of the axis the 3D draws (not the stored `e.z`, which only feeds the length of the drops). */
  get: (e, k) =>
    k === 'panelPort'
      ? e[portKey(e)] || ''
      : k === 'z' && (e.method || 'ceil') !== 'floor' && S.elec.eng !== false
        ? Math.round(routeZ(e))
        : undefined,
  set: (e, k, raw) => wireSet(e, k, raw),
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

/**
 * A field of a cable route that has its own rule (XT.wire.set): «Прокладка» takes the default height of the method and drops the typed one;
 * «Отметка трассы» is the height of the axis — it is held under the slab (`wireZRange`), a route in the screed has none to type.
 * @param {object} e cable route
 * @param {string} k field key
 * @param {string|number} raw typed value
 * @returns {boolean} true when the field is handled here
 */
function wireSet(e, k, raw) {
  if (k === 'method') {
    e.method = raw;
    e.z = methodZ(raw);
    delete e.zu;
    return true;
  }
  if (k === 'wc') {
    // the colour of the route itself: '' — as the group (the generic setter reads numbers only and dropped the colour)
    if (/^#[0-9a-f]{6}$/i.test(String(raw || ''))) e.wc = String(raw).toLowerCase();
    else delete e.wc;
    return true;
  }
  if (k === 'panelPort') return entrySet(e, raw);
  if (k !== 'z') return false;
  const v = typeof raw === 'string' ? parseFloat(raw.replace(',', '.')) : raw;
  if (!isFinite(v)) return true;
  const r = wireZRange(e);
  if (r.fixed) {
    log('В стяжке отметку трассы задаёт толщина стяжки — менять её здесь нельзя', true);
    return true;
  }
  let z = Math.round(v);
  if (z > r.hi) {
    z = Math.floor(r.hi);
    log(`Отметка трассы ограничена низом плиты: ${z} мм (выше — сквозь плиту)`, true);
  } else if (z < r.lo) z = Math.ceil(r.lo);
  e.z = z;
  e.zu = 1;
  return true;
}
/** Simple fields of a cable route for the properties table (XT.wire.fields). */
function wireFields(e) {
  const fixed = e && (e.method || 'ceil') === 'floor';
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
    {
      l: 'Цвет провода',
      k: 'wc',
      sel: [['', 'как у группы'], ...WIRE_PALETTE.map(([n, h]) => [h, n + (wireColorWarn(h) ? ' ⚠' : '')])],
      tip: 'Назначенный цвет действует на плане, в 3D и в ведомостях'
    },
    ...[entryField(e)].filter(Boolean),
    { l: 'Прокладка', k: 'method', sel: Object.entries(METHODS).map(([k, m]) => [k, m.n]) },
    fixed
      ? { l: 'Отметка трассы', ro: 'в стяжке — по её толщине', tip: 'Высоту трассы в полу задаёт толщина стяжки' }
      : { l: 'Отметка трассы', k: 'z', num: true },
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
  ro('В плане', fmtNum(L.plan / 1000, 2) + ' м');
  ro('Опуски к устройствам', fmtNum(L.drops / 1000, 2) + ' м');
  ro('Запас на подключение', fmtNum(L.reserve / 1000, 2) + ' м');
  if (L.extra) ro('Возврат до светильника', fmtNum(L.extra / 1000, 2) + ' м');
  ro('Итого', `<b>${fmtNum(L.total / 1000, 2)} м</b>`);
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
