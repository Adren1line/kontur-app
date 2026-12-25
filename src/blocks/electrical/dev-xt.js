/**
 * blocks/electrical/dev-xt
 *
 * XT.dev — the element type «dev» (a device: socket, switch, light, panel, junction box, … and the ventilation
 * terminals and units of kind vterm) in the registry of element types: plan primitives and picking distance, snap
 * point, grip (a device is placed on a wall or under the ceiling by its kind), mapping, plan drawing, 3D (cache key
 * and model), the network view, project browser group, the properties panel, the object dialog form, simple fields,
 * the revision hatch rules, the specification of the block of mechanisms and the IFC class. The bodies are the
 * existing functions (view2d/render.js, view3d/build.js, ui/properties.js); what depends on the kind comes from the
 * hooks of DEVK[kind] (panel, bind, onSet, access, k3 …), the type itself is not split.
 * The ventilation terminals (DEVK[kind].f === 'vterm') belong to the hvac block by the table of types, but they are
 * the same entity type: the single record stays here (the split is a later step).
 * Entity: { type:'dev', kind (key of DEVK), p, rot, z, group | sys + flow + size, blk, host, … } — see devices.js.
 */
import { S, documentState, overlayVis, visible } from '../../core/document.js';
import { P, dist } from '../../core/geom.js';
import { NV, XT } from '../../core/xt.js';
import { devDialogPanel } from '../../ui/properties.js';
import { byId, isKnauf } from '../building/index.js';
import { placeOnWall } from '../commands/index.js';
import { DEVK, devCenter, devR, groupOf, sysOf } from '../routing/index.js';
import { esc, grpOpts, sysOpts } from '../uikit/index.js';
import { captionBox, devTagSpec, drawDev } from '../view2d/index.js';
import { buildDev3 } from '../view3d/index.js';
import { backboxGroup, backboxKey, boxWallHoles } from './backboxes.js';
import { devFrameBodies } from './box-frame.js';
import { ceilSpotCuts, ceilSpotZones } from './ceiling-lights.js';
import { devSetZ, devZEff } from './dev-height.js';
import { devHostFlip } from './dev-host.js';
import { blkSpec } from './devices-3d.js';
import { MODK, blkPanel, onBlockFieldSet } from './devices.js';
import { jbOfDev, jbSig } from './junction-boxes.js';
import { isLightDev, lightKeys } from './light-snap.js';
import { devCfgPanel } from './lights.js';
import { mechKey } from './mech-models.js';
import { DEDICATED } from './wire-colors.js';
import { allKeys, isLight, isSwitch } from './wiring.js';

XT.dev = {
  /** The holes of the recessed spots in a plasterboard ceiling, [{ p, r }]: its frame is laid by them (building/slabs/ceil-spots.js). */
  ceilHoles: c => ceilSpotZones(c),
  /** The wall was flipped (flipWall): a wall device stays on the same face of the room (devHostFlip). */
  hostFlip: (e, w, L) => devHostFlip(e, w, L),
  /** Miniature of a row: the device itself for the rows «Выключатель …» / «Розетка …» (frames and boxes are its parts); a cable outlet has no picture of its own (a placeholder box). */
  specThumb: (e, row) =>
    e.kind === 'eout' ? false : /^(Выключатель|Розетка)\s/.test(row.name || '') ? true : undefined,
  net: e => {
    const d = DEVK[e.kind] || {};
    return d.f === 'vterm' ? 'vt' : d.weak ? 'low' : 'el';
  },
  prims: e => [{ t: 'c', c: devCenter(e), r: devR() }],
  /** Inside the symbol: −2 (outside — the distance to its circle). */
  dist: (e, p) => {
    const d = dist(devCenter(e), p);
    return d < devR() * 1.1 ? -2 : d - devR();
  },
  /** A light: centre, quadrants (a linear one — corners too); the rest of devices: the insertion point. */
  keys: e => (isLightDev(e) ? lightKeys(e) : [{ p: e.p, k: 'ins' }]),
  /** The snaps of a light are only its keys (no symbol strokes, no edges of its 3D). */
  snapOnly: e => isLightDev(e),
  sample: e => {
    const c = devCenter(e),
      r = devR();
    return [P(c.x - r, c.y - r), P(c.x + r, c.y - r), P(c.x + r, c.y + r), P(c.x - r, c.y + r)];
  },
  map: (n, e, f, dA) => {
    n.p = f(e.p);
    n.rot = (e.rot || 0) + dA;
  },
  grips: (e, set) => [
    {
      p: e.p,
      apply: set((n, p) => {
        const d = DEVK[n.kind];
        const pl = placeOnWall(p, d ? d.mount : 'ceil');
        n.p = pl.p;
        if (pl.host) {
          n.rot = pl.rot;
          n.host = pl.host;
        }
      })
    }
  ],
  draw: (e, color, o) => drawDev(e, color, o),
  /** Screen box of the group caption of the device (the same descriptor devTag draws); null — no caption drawn now. The LED callouts keep off it. */
  labelBox: e => {
    if (!visible(e) || overlayVis('cable') === 'off') return null;
    const T = devTagSpec(e);
    return T ? captionBox(T.t, T.s, T.font, T.align, T.base) : null;
  },
  k3own: true,
  k3: e => [
    e.lc || 0,
    e.kind,
    e.p,
    e.rot,
    e.z,
    devZEff(e),
    e.size,
    e.group != null ? groupOf(e.group).col : 0,
    e.sys ? sysOf(e.sys).col : 0,
    e.blk || 0,
    e.kind === 'panel' ? S.x.panel : 0,
    NV.on && (DEVK[e.kind] || {}).box ? documentState.docVer : 0,
    (DEVK[e.kind] || {}).k3 ? DEVK[e.kind].k3(e) : 0
  ],
  /** A junction box also depends on the cables that end in it, a backbox — on the wall and on the conduits that open its knock-outs. */
  k3tail: e => (e.kind === 'jbox' || e.kind === 'jboxc' ? jbSig(jbOfDev(e)) : backboxKey(e) + mechKey(e)),
  /** The niches of the backboxes in the wall. */
  wallPass: e => boxWallHoles(e),
  /** The niches of the boxes and of the flush panel for the frame of the wall: the studs give way to them. */
  frameBodies: e => devFrameBodies(e),
  /** The round holes of the spots drawn by a model in a ceiling (building buildCeil3 cuts them). */
  ceilHoles: c => ceilSpotCuts(c),
  build3: e => {
    const z = devZEff(e);
    const d = z === e.z ? e : { ...e, z };
    const g = buildDev3(d),
      bx = backboxGroup(d);
    if (bx) g.add(bx);
    return g;
  },
  group: e => (DEVK[e.kind] || {}).n || 'Устройство',
  name: e => (DEVK[e.kind] || {}).n || 'Устройство',
  panel: e => devPanel(e),
  panelAfter: e => devPanelAfter(e),
  dialogPanel: e => devDialogPanel(e),
  fields: e => devFields(e),
  /** «Отметка потолка» / «Высота установки»: held under the slab / inside the wall (dev-height.js). */
  set: (e, k, raw) => devSetZ(e, k, raw),
  /** The panel shows the height the device is drawn at (a typed one that the slab above holds lower shows as held). */
  get: (e, k) => (k === 'z' && e.z > 0 ? Math.round(devZEff(e)) : undefined),
  /** The ventilation tab for a terminal, the electrical one for the rest. */
  mepTab: e => ((DEVK[e.kind] || {}).f === 'vterm' ? 'vt' : 'el'),
  /** The form of the kind (DEVK[kind].bind). */
  bind: (el, e, changed) => {
    if (DEVK[e.kind] && DEVK[e.kind].bind) DEVK[e.kind].bind(el, e, changed);
  },
  onSet: (e, p, v) => {
    if (p.startsWith('blk.')) onBlockFieldSet(e, p, v);
    if (DEVK[e.kind] && DEVK[e.kind].onSet) DEVK[e.kind].onSet(e, p, v);
    // the height typed in a panel of the kind (a wall light's «Высота, мм») is held like the one of the table
    if (p === 'z') devSetZ(e, 'z', e.z);
  },
  accessPoints: e => [{ p: e.p, z: e.z || 0 }],
  needsAccess: e => {
    if (DEVK[e.kind] && DEVK[e.kind].access) return DEVK[e.kind].access(e);
    if (e.kind === 'jboxc')
      return 'Распаячная коробка над потолком должна оставаться доступной (ПУЭ 2.1.23) — люк в потолке под коробкой';
    if (e.kind === 'jbox') {
      const w = e.host != null ? byId(e.host) : null;
      if ((w && w.type === 'wall' && isKnauf(w)) || (e.z || 0) >= S.ceil - 60)
        return 'Распаячная коробка должна оставаться доступной (ПУЭ 2.1.23) — люк или съёмная крышка';
    }
    return null;
  },
  /** Rows of the block of mechanisms (the rest of a device goes into the tables of the specification by its kind). */
  spec: (e, put) => {
    if (e.blk) blkSpec(e, put);
  },
  ifc: e => {
    if (isLight(e)) return ['IFCLIGHTFIXTURE', 'NOTDEFINED', null];
    if (isSwitch(e)) return ['IFCSWITCHINGDEVICE', 'SWITCH', null];
    return ['IFCOUTLET', /tv|lan|data|rj|тв|интернет/i.test(e.kind || '') ? 'DATAOUTLET' : 'POWEROUTLET', null];
  }
};

/** Simple fields of a device for the properties table (XT.dev.fields). */
function devFields(e) {
  const d = DEVK[e.kind] || {};
  const F = [
    {
      l: 'Тип',
      k: 'kind',
      sel: Object.keys(DEVK)
        .filter(k => DEVK[k].f === d.f)
        .map(k => [k, DEVK[k].n])
    },
    d.noZ
      ? {
          l: 'Высота установки',
          ro: 'по осям трасс',
          tip: 'У перехода между этажами нет своей высоты: его вертикаль идёт от оси трассы этажа до оси трассы выше'
        }
      : d.mount === 'floor'
        ? {
            l: 'Высота установки',
            ro: 'по уровню пола',
            tip: 'Устройство в полу: его высоту задаёт покрытие пола, ввести её нельзя'
          }
        : { l: d.mount === 'ceil' ? 'Отметка потолка' : 'Высота установки', k: 'z', num: true }
  ];
  if (d.f === 'vterm')
    F.push(
      { l: 'Система', k: 'sys', sel: sysOpts() },
      { l: 'Расход, м³/ч', k: 'flow', num: true },
      { l: 'Размер (Ø или Ш×В)', k: 'size', txt: true }
    );
  else if (e.kind !== 'panel')
    F.push({ l: 'Группа', k: 'group', sel: grpOpts() }, { l: 'Мощность, Вт', k: 'pw', num: true });
  if (d.f === 'socket' && !d.weak) F.push({ l: 'Назначение', k: 'ded', sel: Object.entries(DEDICATED) });
  if (d.f === 'light')
    F.push({
      l: 'Выключатель (клавиша)',
      k: 'swk',
      sel: [
        ['', '— не назначен'],
        ...allKeys().map(k => [
          k.dev + '|' + k.key,
          `№${k.dev} · ${k.name} (${(MODK[k.mod] || DEVK[k.mod] || { n: k.mod }).n})`
        ])
      ]
    });
  F.push({ l: 'Поворот, °', k: 'rotd', num: true });
  return F;
}
/**
 * Properties panel of a device (XT.dev.panel): the system or the group data, the light options (devCfgPanel), the panel
 * of its kind (DEVK[kind].panel) and the block of mechanisms (blkPanel).
 */
function devPanel(e) {
  let h = '';
  const ro = (k, v) => (h += `<dt>${k}</dt><dd>${v}</dd>`);
  const d = DEVK[e.kind] || {};
  if (d.f === 'vterm') {
    const sy = sysOf(e.sys);
    ro('Система', `${esc(sy.id)} · ${esc(sy.kind)}`);
  } else if (e.group != null) {
    const g = groupOf(e.group);
    ro('Автомат группы', esc(g.brk));
    ro('Кабель группы', esc(g.cable));
  }
  if (typeof devCfgPanel === 'function') h += devCfgPanel(e);
  if (DEVK[e.kind] && DEVK[e.kind].panel) h += DEVK[e.kind].panel(e);
  if (e.blk) h += blkPanel(e);
  return h;
}
/** Button row of a device under the properties table (XT.dev.panelAfter). */
function devPanelAfter(e) {
  const d = DEVK[e.kind] || {};
  return `<div class="btnrow"><button class="btn" id="bMEPopen">${d.f === 'vterm' ? 'Системы вентиляции…' : 'Группы электрики…'}</button></div>`;
}
