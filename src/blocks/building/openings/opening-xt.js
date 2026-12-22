/**
 * blocks/building/openings/opening-xt.js
 *
 * XT.door and XT.window — the element types «door» and «window» in the registry of element types. They are hosted
 * in a wall and share the geometry of the opening in it (opInfo): plan primitives, picking, snap points, the grip,
 * mapping, the plan drawing (drawOpening), the 3D cache key and model, the project browser group, the properties
 * panel, simple fields, the IFC class and (a door) the specification rows of an entrance door. The bodies are the
 * existing functions (walls.js, doors.js, windows.js, view2d/render.js, view3d/build.js, ui/properties.js); the
 * generic code reaches them only through XT.door / XT.window.
 * Entity: { type:'door'|'window', host (wall id), t, w, h, sill, flip, hand, cfg, … } — see doors.js, windows.js.
 */
import { closedSegs } from '../../../core/entity-geometry.js';
import { dot, fmt, inPoly, mid, plural, sub } from '../../../core/geom.js';
import { XT } from '../../../core/xt.js';
import { drawOpening } from '../../view2d/index.js';
import { buildDoor3, buildWin3, oa3Action } from '../../view3d/index.js';
import { getProf } from '../walls/profiles.js';
import { isFramedType, typeOf } from '../walls/wall-types.js';
import { RFK, byId, opInfo } from '../walls/walls.js';
import { doorHwPlan, doorModelsReady } from './door-models.js';
import { defDoorCfg, defEntry } from './doors.js';
import { bindCfg, doorPanel, winPanel } from './opening-panels.js';
import {
  OPENING_BUSY_MSG,
  OPENING_OFF_MSG,
  openingOff,
  openingOffGroup,
  openingRehost,
  openingSlot
} from './opening-place.js';
import { openingZLim } from './openings.js';
import { defWinCfg } from './windows.js';

/** Hooks shared by a door and a window: the opening in the wall. */
const hostedOpening = {
  hosted: true,
  /** The wall was flipped (flipWall): the opening keeps its place, its swing and its hinges in the room (Revit: doors and windows do not flip with the wall). */
  hostFlip: (e, w, L) => {
    if (e.t != null) e.t = L - e.t;
    e.flip = !e.flip;
    if (e.type === 'door' || e.hand !== undefined) e.hand = !e.hand;
  },
  zLim: (e, k) => openingZLim(e, k),
  prims: e => {
    const I = opInfo(e);
    return I ? closedSegs(I.rect) : [];
  },
  /** Inside the opening: distance −1 (outside — the generic distance to the outline). */
  dist: (e, p) => {
    const I = opInfo(e);
    return I && inPoly(p, I.rect) ? -1 : null;
  },
  keys: e => {
    const r = [];
    const I = opInfo(e);
    if (I) {
      r.push({ p: I.c, k: 'mid' });
      I.rect.forEach(p => r.push({ p, k: 'end' }));
      // axis ends and the middles of both faces: floor boundaries to the middle of an opening
      r.push({ p: I.s0, k: 'mid' }, { p: I.s1, k: 'mid' });
      r.push({ p: mid(I.rect[0], I.rect[1]), k: 'mid' }, { p: mid(I.rect[2], I.rect[3]), k: 'mid' });
    }
    return r;
  },
  sample: e => {
    const I = opInfo(e);
    return I ? I.rect : [];
  },
  /** Move / copy / rotate / mirror without the wall: the opening stands on the wall under its new place (openingRehost). */
  map: (n, e, f) => openingRehost(n, e, f),
  /** The copy made by map cannot stand (no wall, or the place is taken by another opening): the message, '' otherwise. */
  mapOff: (n, except) => (n._off ? OPENING_OFF_MSG : openingOff(n, except) ? OPENING_BUSY_MSG : ''),
  /** The same for a whole group of pairs [original, copy]: judged by the final places of all of them (openingOffGroup). */
  mapOffGroup: (pairs, leaving) => openingOffGroup(pairs, leaving),
  /** The free place for an opening of the size o on the wall `host` nearest to t (null: none). */
  slot: (host, t, o) => openingSlot(host, t, o),
  grips: (e, set) => {
    const I = opInfo(e);
    return I
      ? [
          {
            p: I.c,
            apply: set((n, p) => {
              n.t = dot(sub(p, I.w.a), I.wi.u);
            })
          }
        ]
      : [];
  },
  draw: (e, color, o) => drawOpening(e, color, o),
  k3own: true,
  k3: e => {
    const w = byId(e.host);
    if (!w) return null;
    const c = e.cfg || {};
    const pr =
      e.type === 'door'
        ? [
            c.frame && getProf(c.frame.prof, 'frame'),
            c.ext && getProf(c.ext.prof, 'ext'),
            c.casing && getProf(c.casing.prof, 'casing')
          ]
        : 0;
    // the door is rebuilt when a file of its hardware models arrives (door-models.js)
    return [
      e.type,
      e.t,
      e.w,
      e.h,
      e.sill,
      e.flip,
      e.hand,
      w.a,
      w.b,
      w.th,
      w.z,
      c,
      pr,
      w.fa,
      w.fb,
      e.type === 'door' ? doorModelsReady() : 0
    ];
  },
  bind: (el, e) => bindCfg(el, e)
};

XT.door = {
  ...hostedOpening,
  /** Miniature of a row: the door itself for the rows «Дверь …» (the leaf, the lock, the threshold are its parts). */
  specThumb: (e, row) => /^Дверь\s/.test(row.name || ''),
  build3: e => buildDoor3(e),
  /** The hardware models of a leaf and their mortises (door-models.js doorHwPlan): buildDoor3 asks it before the frame and the leaf. */
  hwPlan: (l, M, c, hz) => doorHwPlan(l, M, c, hz),
  group: e => `Дверь ${fmt(e.w)}×${fmt(e.h)}`,
  panel: e => {
    if (!e.cfg) e.cfg = defDoorCfg();
    return doorPanel(e);
  },
  /** The buttons «Открыть / Закрыть» and «Рентген» of the panel (view3d open-anim-3d: only a show, the document is not changed). */
  action: (e, a) => {
    oa3Action(e, a);
  },
  fields: e => {
    const F = [
      { l: 'Проём в стене, ширина', k: 'w', num: true },
      { l: 'Проём, высота', k: 'h', num: true },
      { l: 'Положение по стене', k: 't', num: true }
    ];
    const hw = byId(e.host);
    const ht = hw && typeOf(hw);
    if (isFramedType(ht) && ht.sys !== 'С631')
      F.push(
        {
          l: 'Усиление стоек проёма',
          k: 'rf',
          sel: [['', 'по типу стены (' + RFK[ht.dr || 'wood'] + ')'], ...Object.entries(RFK)]
        },
        { l: 'Масса полотна, кг', k: 'mass', num: true }
      );
    return F;
  },
  spec: (e, put) => {
    if (e.cfg && e.cfg.mode === 'entry') {
      const en = e.cfg.entry || defEntry();
      const S_ = 'Входные двери';
      put(
        S_,
        'ed',
        {
          name: `Дверь входная металлическая, ${en.insul}, ${en.seal} ${plural(en.seal, 'контур', 'контура', 'контуров')} уплотнения`,
          u: 'шт'
        },
        r => {
          r.q++;
          r.ids.push(e.id);
        }
      );
      put(S_, 'el' + en.locks, { name: 'Замок (основной + дополнительный)', u: 'шт' }, r => {
        r.q += en.locks;
        r.ids.push(e.id);
      });
      if (en.peep)
        put(S_, 'ep', { name: 'Глазок / видеоглазок', u: 'шт' }, r => {
          r.q++;
          r.ids.push(e.id);
        });
      if (en.thr)
        put(S_, 'et', { name: 'Порог металлический', u: 'шт' }, r => {
          r.q++;
          r.ids.push(e.id);
        });
      put(S_, 'eo' + en.outFin, { name: `Отделка снаружи: ${en.outFin}`, u: 'шт' }, r => {
        r.q++;
        r.ids.push(e.id);
      });
      put(S_, 'ei' + en.inFin, { name: `Отделка изнутри: ${en.inFin}`, u: 'шт' }, r => {
        r.q++;
        r.ids.push(e.id);
      });
    }
  },
  ifc: () => ['IFCDOOR', 'DOOR', 'Pset_DoorCommon'],
  /** «Копирование свойств»: the whole configuration (frame, leaf, fittings, entry set) — the panel's own controls are not simple fields. */
  matchExtra: e => [
    {
      k: 'cfg',
      l: 'Конфигурация двери',
      g: 'type',
      put: dst => (dst.cfg = JSON.parse(JSON.stringify(e.cfg || defDoorCfg())))
    }
  ]
};

XT.window = {
  /** Miniature of a row: the window itself for the rows «Окно …» / «Витраж …» (the sill, the fittings, the slopes are its parts). */
  specThumb: (e, row) => /^(Окно|Витраж|Балконная дверь)/.test(row.name || ''),
  ...hostedOpening,
  build3: e => buildWin3(e),
  group: e =>
    `${e.cfg && e.cfg.kind === 'alu' ? 'Витраж' : e.cfg && e.cfg.door && e.cfg.door.on ? 'Балконный блок' : 'Окно'} ${fmt(e.w)}×${fmt(e.h)}`,
  panel: e => {
    if (!e.cfg) e.cfg = defWinCfg(e.w);
    return winPanel(e);
  },
  fields: () => [
    { l: 'Проём, ширина', k: 'w', num: true },
    { l: 'Проём, высота', k: 'h', num: true },
    { l: 'Низ проёма от пола', k: 'sill', num: true },
    { l: 'Положение по стене', k: 't', num: true }
  ],
  ifc: () => ['IFCWINDOW', 'WINDOW', 'Pset_WindowCommon'],
  /** «Копирование свойств»: the whole configuration (profile, glazing, leaves, sill, slopes). */
  matchExtra: e => [
    {
      k: 'cfg',
      l: 'Конфигурация окна',
      g: 'type',
      put: dst => (dst.cfg = JSON.parse(JSON.stringify(e.cfg || defWinCfg(e.w))))
    }
  ]
};
