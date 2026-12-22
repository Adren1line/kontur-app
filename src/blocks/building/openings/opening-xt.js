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
import { log, zHold } from '../../uikit/index.js';
import { drawOpening } from '../../view2d/index.js';
import { buildDoor3, oa3Action } from '../../view3d/index.js';
import { getProf } from '../walls/profiles.js';
import { isFramedType, typeOf } from '../walls/wall-types.js';
import { RFK, byId, opInfo } from '../walls/walls.js';
import { aluArchFit, aluArchRows } from './curtain-walls.js';
import { doorHwPlan, doorModelsReady } from './door-models.js';
import { defDoorCfg, defEntry } from './doors.js';
import { WIN_TOP, archHold, archOf, hasRise, isArched } from './opening-outline.js';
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
import { buildWin3 } from './window-3d.js';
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
      e.type === 'door' ? doorModelsReady() : 0,
      ...(isArched(e) ? [e.shape, e.rise] : [])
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

/** The fields of the top of a window: its shape, the rise of an arch and what follows from them; a window with a balcony door has a straight top. */
function winTopFields(e) {
  const c = e.cfg || {};
  if (c.kind !== 'alu' && c.door && c.door.on) return [];
  const A = archOf(e);
  return [
    { l: 'Верх окна', k: 'shape', sel: Object.entries(WIN_TOP), adv: false },
    ...(hasRise(e) ? [{ l: 'Стрела арки', k: 'rise', num: true, adv: false }] : []),
    ...(A ? [{ l: 'Прямая часть (до пяты)', ro: `${fmt(Math.round(A.straight))} мм, ${A.rTxt}`, adv: false }] : [])
  ];
}
/**
 * The set hook of a window: the shape of the top, the rise, and the width and the height of an arched window — held inside the limits of the arch
 * (archHold) with a note in the log. true — handled here.
 */
function winTopSet(e, k, raw) {
  if (k === 'shape') {
    if (!(raw in WIN_TOP)) return true;
    if (raw === 'rect') {
      delete e.shape;
      delete e.rise;
      return true;
    }
    // the first value of the rise: a flat segment, a third of the width, an equilateral pointed arch
    const rise = { segment: Math.min(300, e.w / 4), three: e.w / 3, ellipse: e.w / 3, gothic: e.w * 0.866 }[raw];
    return winTopTake(e, { shape: raw, rise: Math.round(rise || 0) });
  }
  if (!isArched(e) || !['w', 'h', 'rise'].includes(k)) return false;
  const v = typeof raw === 'string' ? parseFloat(raw.replace(',', '.')) : raw;
  if (!isFinite(v) || v <= 0) return true;
  return winTopTake(e, { [k]: k === 'h' ? zHold(e, k, v) : v });
}
/** Writes the sizes of an arched window held inside its limits; when the arch does not fit under the top of the wall — a refusal in the log. */
function winTopTake(e, d) {
  const n = { ...e, ...d },
    q = archHold(n);
  const L = openingZLim(e, 'h');
  if (L && q.h > L.hi + 0.5 && q.h > +n.h) {
    log(`Арка не помещается: нужна высота окна ${fmt(q.h)} мм, до верха стены — ${fmt(Math.round(L.hi))} мм`, true);
    return true;
  }
  const alu = e.cfg && e.cfg.kind === 'alu',
    was = alu ? aluArchRows(e) : '';
  Object.assign(e, d, { h: q.h });
  if (hasRise(e)) e.rise = q.rise;
  else delete e.rise;
  if (q.notes.length) log(q.notes.join('; '), true);
  if (alu) aluArchFit(e, was || null);
  return true;
}

XT.window = {
  /** Miniature of a row: the window itself for the rows «Окно …» / «Витраж …» (the sill, the fittings, the slopes are its parts). */
  specThumb: (e, row) => /^(Окно|Витраж|Балконная дверь)/.test(row.name || ''),
  ...hostedOpening,
  build3: e => buildWin3(e),
  group: e =>
    `${e.cfg && e.cfg.kind === 'alu' ? 'Витраж' : e.cfg && e.cfg.door && e.cfg.door.on ? 'Балконный блок' : 'Окно'}${isArched(e) ? (e.cfg && e.cfg.kind === 'alu' ? ' арочный' : ' арочное') : ''} ${fmt(e.w)}×${fmt(e.h)}`,
  panel: e => {
    if (!e.cfg) e.cfg = defWinCfg(e.w);
    return winPanel(e);
  },
  set: (e, k, raw) => winTopSet(e, k, raw),
  get: (e, k) => (k === 'shape' ? e.shape || 'rect' : undefined),
  fields: e => [
    { l: 'Проём, ширина', k: 'w', num: true },
    { l: isArched(e) ? 'Проём, высота (до верха арки)' : 'Проём, высота', k: 'h', num: true },
    ...winTopFields(e),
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
      put: dst => {
        dst.cfg = JSON.parse(JSON.stringify(e.cfg || defWinCfg(e.w)));
        winTopSet(dst, 'shape', e.shape || 'rect');
        if (hasRise(e)) winTopSet(dst, 'rise', e.rise);
      }
    }
  ]
};
