import { byId } from '../building/walls/walls.js';
import { skinFit, skinGet, skinPut } from '../catalog/skins.js';
import { placeOnWall, selEnts } from '../commands/commands.js';
import { mkFix } from '../commands/element-commands.js';
import { defBlk } from '../electrical/device-series.js';
import { DEF_MODS } from '../electrical/devices.js';
import { FIXK } from './fixtures.js';
import { v3dot, v3mul, v3sub } from './manifold-3d.js';
import { mpClash, mpCompKs, mpExtPorts, mpLay, mpNoArt, mpSpec } from './manifold-parts.js';
import { mpPanel, mpSchemeTab, mpSvg } from './manifold-scheme.js';
import {
  mfCabFit,
  mfCovRec,
  mfGrpGeo,
  mfGrpRec,
  mfModelsKey,
  mfPutCab,
  mfPutCabPart,
  mfPutEnds,
  mfPutGrp,
  mfPutMod,
  mfPutRec,
  mfSplPitch,
  mfSplReach,
  mfSplRec,
} from './manifold-tece.js';
import { cross3, norm3 } from './mixers.js';
import { PSYS, portsOf } from './pipes.js';
import { sanInfoHTML } from './sanitary-lib.js';
import { DEVK, FAMS, LP } from '../routing/engineering-data.js';
import { esc } from '../uikit/dom.js';
import { log } from '../uikit/messages.js';
import { S, ensureLayer, visible } from '../../core/document.js';
import { $, D2R, TAU } from '../../core/env.js';
import { clamp, dist } from '../../core/geom.js';
import { addEnt, changed, pushUndo } from '../../core/history.js';
import { sanPipe } from '../../core/loft.js';
import { MB, segQ } from '../../core/mesh.js';
import { queryFirst } from '../../core/query.js';
import { run } from '../../ui/menubar.js';
import { openMEP, renderMEP } from '../../ui/mep-dialog.js';
import { selectAndShow } from '../../ui/side-panel.js';

/**
 * blocks/plumbing/manifold
 *
 * Manifold node constructor (water / heating / underfloor): components, layout, ports, checks.
 */

























/* manifold node constructor (water / heating / underfloor):
   chains of real components on inlets and outlets, plumber or owner-friendly
   valves, auto-build from fixtures, 3D block with connection points */
// L — length along the pipe, мм (ориентировочно); cat — group in the palette
export const MFC = {
  ball: { n: 'Кран шаровой (рычаг)', cat: 'Краны', L: 70, col: '#c9a640' },
  ballbf: { n: 'Кран шаровой (бабочка)', cat: 'Краны', L: 60, col: '#c9a640' },
  ballam: { n: 'Кран шаровой с американкой', cat: 'Краны', L: 90, col: '#c9a640' },
  flag: { n: 'Кран с цветным флажком и биркой потребителя', cat: 'Краны', L: 62, col: '#c7ccd2', friendly: true },
  evalve: { n: 'Электрокран защиты от протечек', cat: 'Краны', L: 110, col: '#c7ccd2', friendly: true },
  check: { n: 'Обратный клапан', cat: 'Арматура', L: 60, col: '#c9a640' },
  reducer: { n: 'Редуктор давления с манометром', cat: 'Арматура', L: 95, col: '#c9a640' },
  safety: { n: 'Клапан предохранительный', cat: 'Арматура', L: 60, col: '#d64545' },
  balance: { n: 'Клапан балансировочный', cat: 'Арматура', L: 75, col: '#c9a640' },
  tvalve: { n: 'Клапан термостатический (под сервопривод)', cat: 'Арматура', L: 55, col: '#c7ccd2' },
  mix3: { n: 'Клапан трёхходовой смесительный', cat: 'Арматура', L: 90, col: '#c9a640' },
  tmix: { n: 'Термостатический смесительный клапан', cat: 'Арматура', L: 90, col: '#c7ccd2' },
  filter: { n: 'Фильтр сетчатый косой', cat: 'Фильтры', L: 80, col: '#c9a640' },
  flush: { n: 'Фильтр самопромывной с манометром', cat: 'Фильтры', L: 95, col: '#c9a640', hang: 260 },
  cart: { n: 'Фильтр магистральный (колба 10″)', cat: 'Фильтры', L: 110, col: '#9aa3ad', hang: 330 },
  meter: { n: 'Счётчик воды', cat: 'Учёт и контроль', L: 110, col: '#c9a640' },
  gauge: { n: 'Манометр', cat: 'Учёт и контроль', L: 45, col: '#c7ccd2' },
  thermo: { n: 'Термометр', cat: 'Учёт и контроль', L: 45, col: '#c7ccd2' },
  flowm: { n: 'Расходомер (ротаметр)', cat: 'Учёт и контроль', L: 70, col: '#c7ccd2' },
  pump: { n: 'Насос циркуляционный', cat: 'Насосы и баки', L: 180, col: '#2f6db5' },
  tank: { n: 'Бак расширительный мембранный', cat: 'Насосы и баки', L: 70, col: '#c94b4b' },
  air: { n: 'Воздухоотводчик автоматический', cat: 'Насосы и баки', L: 45, col: '#c9a640' },
  sgroup: { n: 'Группа безопасности', cat: 'Насосы и баки', L: 80, col: '#c9a640' },
  drain: { n: 'Кран дренажный', cat: 'Фитинги', L: 40, col: '#c9a640' },
  american: { n: 'Американка', cat: 'Фитинги', L: 50, col: '#c9a640' },
  adapter: { n: 'Переходник / евроконус', cat: 'Фитинги', L: 40, col: '#c9a640' },
  // TECE angle connection group: the valve of the supply (red handle) or the return (blue) line, chosen by the system of the line; the model is in the library
  tgrp: { n: 'Группа подключения TECE (угловой кран)', cat: 'Краны', L: 100, col: '#c7ccd2', grp: true },
  tee: { n: 'Тройник', cat: 'Фитинги', L: 50, col: '#c9a640' },
  cap: { n: 'Заглушка', cat: 'Фитинги', L: 20, col: '#c9a640' },
  endgrp: { n: 'Концевая группа (воздухоотводчик + дренаж)', cat: 'Фитинги', L: 70, col: '#c9a640' },
  // the chain turns on these: a 90° elbow, a tee taking the flow into its branch (a gauge or a plug on the run),
  // a straight piece of pipe to change the level or to move the next part away
  elbow: { n: 'Угол 90° (поворот трассы)', cat: 'Повороты и уровни', L: 0, col: '#c7ccd2', turn: true },
  teeturn: {
    n: 'Тройник с поворотом (на проходе — манометр / заглушка)',
    cat: 'Повороты и уровни',
    L: 0,
    col: '#c9a640',
    turn: true
  },
  pipe: { n: 'Отрезок трубы (перепад уровня, вынос)', cat: 'Повороты и уровни', L: 150, col: '#c7ccd2' }
};
/** Directions a turn can take, in the node frame (seen from the front: +X to the left, +Y towards the room). */
const MF_TURN = {
  up: ['вверх', [0, 0, 1]],
  down: ['вниз', [0, 0, -1]],
  left: ['влево', [1, 0, 0]],
  right: ['вправо', [-1, 0, 0]],
  front: ['вперёд, от стены', [0, 1, 0]],
  back: ['назад, к стене', [0, -1, 0]]
};
/** Bend radius of a turn fitting on a pipe of radius r (press elbow, centre line). */
const mfElbR = r => Math.max(22, Math.round(r * 1.8));
/** Direction after a turn: the one asked; one along the pipe (no turn possible) falls back to up, or forward on a riser. */
function mfTurnDir(k, d) {
  const t = (MF_TURN[k.dir] || MF_TURN.up)[1];
  const dt = t[0] * d[0] + t[1] * d[1] + t[2] * d[2];
  if (Math.abs(dt) < 0.5) return t;
  return Math.abs(d[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1];
}
/**
 * The pipe from the end of a chain that turned (E, going along dE) to the start of the bar S, entering it along its
 * axis ax: straight pieces along the node axes, the bends of radius bend drawn by the pipe itself.
 */
function mfTailRoute(E, dE, S, ax, bend) {
  const T = mfA(S, ax, -Math.max(bend * 2, 40));
  const pts = [E.slice()];
  const k0 = [0, 1, 2].reduce((m, k) => (Math.abs(dE[k]) > Math.abs(dE[m]) ? k : m), 0);
  // leave the last fitting straight before the first bend: clear of its body and of a gauge on a tee
  const cur = mfA(E, dE, Math.max(bend * 1.5, 60));
  const fwd = Math.sign(T[k0] - cur[k0]) === Math.sign(dE[k0]) && Math.abs(T[k0] - cur[k0]) > 0.5;
  if (!fwd) pts.push(cur.slice());
  const order = [...(fwd ? [k0] : []), ...[2, 0, 1].filter(k => k !== k0), ...(fwd ? [] : [k0])];
  for (const k of order)
    if (Math.abs(T[k] - cur[k]) > 0.5) {
      cur[k] = T[k];
      pts.push(cur.slice());
    }
  pts.push(S.slice());
  // drop points on one line
  return pts.filter((p, i) => {
    if (i === 0 || i === pts.length - 1) return true;
    const a = pts[i - 1],
      b = pts[i + 1];
    const u = v3sub(p, a),
      w = v3sub(b, p);
    const c = cross3(u, w);
    return Math.hypot(...c) > 1e-3 * (Math.hypot(...u) * Math.hypot(...w) || 1);
  });
}
export const MFT = {
  water: 'Водоснабжение (ХВС / ГВС)',
  heat: 'Отопление (подача / обратка)',
  ufh: 'Тёплый пол (гребёнка со смесительным узлом)'
};
export const MF_DN = ['1/2″', '3/4″', '1″', '1 1/4″'];
const mfId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const mfc = (k, p) => ({ id: mfId(), k, ...(p || {}) });
function mfOutChain(type, sys, mode, label, p) {
  const SV = { servo: true, volt: '230', nc: 'NC' };
  if (type === 'water') {
    p = p || (mode === 'owner' ? 'leak' : 'basic');
    return p === 'basic' ? [mfc('ball'), mfc('adapter')] : [mfc('flag', { label }), mfc('adapter')];
  }
  if (type === 'heat') {
    p = p || 'basic';
    if (sys !== 'ot') return [mfc('balance'), mfc('adapter')];
    return p === 'tv'
      ? [mfc('tvalve'), mfc('adapter')]
      : p === 'smart'
        ? [mfc('tvalve', SV), mfc('adapter')]
        : [mfc(mode === 'owner' ? 'flag' : 'ballbf'), mfc('adapter')];
  }
  p = p || 'flow';
  if (sys === 'ot')
    return p === 'bal'
      ? [mfc('balance'), mfc('adapter')]
      : p === 'basic'
        ? [mfc('ballbf'), mfc('adapter')]
        : [mfc('flowm'), mfc('adapter')];
  return p === 'bal'
    ? [mfc('tvbal'), mfc('adapter')]
    : p === 'basic'
      ? [mfc('ballbf'), mfc('adapter')]
      : p === 'smart'
        ? [mfc('tvalve', SV), mfc('adapter')]
        : [mfc('tvalve'), mfc('adapter')];
}
function mfInChain(type, sys, mode, p) {
  const V = mode === 'owner' ? 'ballam' : 'ball';
  const lk = type === 'water' && (p ? p === 'leak' : mode === 'owner');
  if (type === 'water')
    return sys === 'hvs'
      ? [mfc(V), mfc('flush'), mfc('meter'), mfc('check'), mfc('reducer'), ...(lk ? [mfc('evalve')] : [])]
      : [mfc(V), mfc('filter'), mfc('meter'), mfc('check'), ...(lk ? [mfc('evalve')] : [])];
  if (type === 'heat')
    return sys === 'ot'
      ? [mfc(V), mfc('filter'), mfc('thermo')]
      : [mfc(V), mfc('tank', { vol: 12 }), mfc('sgroup'), mfc('pump')];
  return sys === 'ot' ? [mfc(V), mfc('tmix'), mfc('pump'), mfc('thermo')] : [mfc(V), mfc('thermo')];
}
/** The offset from the wall of the bars and the depth stagger of the two bars for a node in a cabinet (so that the node of a template stays inside a 125 mm cabinet and out of the wall). */
const MF_CAB_DY = 32,
  MF_CAB_STAG = 67;
/** The default configuration (version 1, lines of chains) of a node of the type (water / heat / ufh) and the mode (plumber / owner). */
export function mfDefault(type, mode) {
  mode = mode || 'plumber';
  const sys = type === 'water' ? ['hvs', 'gvs'] : ['ot', 'otr'];
  const n = type === 'ufh' ? 5 : 4;
  const preset = type === 'water' ? (mode === 'owner' ? 'leak' : 'basic') : type === 'heat' ? 'basic' : 'flow';
  return {
    type,
    mode,
    preset,
    ctrl: { k: preset === 'leak' ? 'leak' : 'none' },
    z: 900,
    // a node in a cabinet (125 mm deep) stands closer to the wall and its two bars are staggered less in depth, so that it fits the cabinet
    dy: type === 'water' ? 90 : MF_CAB_DY,
    ...(type === 'water' ? {} : { stag: MF_CAB_STAG }),
    cab: type === 'water' ? 'none' : 'cab',
    lines: sys.map(s => ({
      sys: s,
      dn: '1″',
      out: type === 'water' ? '1/2″' : '3/4″',
      inlet: mfInChain(type, s, mode),
      end: type === 'water' ? [mfc('cap')] : [mfc('endgrp')],
      outs: Array.from({ length: n }, (_, i) => ({
        id: mfId(),
        to: type === 'ufh' ? `Контур ${i + 1}` : '',
        d: type === 'water' ? 16 : 16,
        chain: mfOutChain(type, s, mode, '', preset)
      }))
    }))
  };
}
// one outlet per consumer port (radial layout)
export function mfAutoWater(e) {
  const c = e.cfg;
  const outs = { hvs: [], gvs: [] };
  for (const f of S.ents) {
    if (f.type !== 'fix' || f === e || !visible(f)) continue;
    const K = FIXK[f.kind];
    if (!K || K.src || f.kind === 'manifold') continue;
    for (const q of portsOf(f))
      if (q.s === 'hvs' || q.s === 'gvs')
        outs[q.s].push({
          name: K.n.replace(/\s*\(.*\)$/, '') + (f.meta && f.meta.note ? ` · ${f.meta.note.slice(0, 14)}` : ''),
          d: q.d <= 16 ? 16 : 20,
          fix: f.id
        });
  }
  for (const L of c.lines) {
    const o = outs[L.sys] || [];
    L.outs = o.map(x => ({
      id: mfId(),
      to: x.name,
      d: x.d,
      fix: x.fix,
      chain: mfOutChain('water', L.sys, c.mode, x.name, mfPresetOf(c))
    }));
    if (!L.outs.length) L.outs = [{ id: mfId(), to: 'резерв', d: 16, chain: [mfc('ball'), mfc('cap')] }];
  }
}
function mfSetMode(e, mode) {
  const c = e.cfg;
  c.mode = mode;
  if (c.type === 'water') {
    mfApplyPreset(e, mode === 'owner' ? 'leak' : 'basic');
    return;
  }
  const p = mfPresetOf(c);
  for (const L of c.lines) {
    L.inlet = mfInChain(c.type, L.sys, mode, p);
    for (const o of L.outs) o.chain = mfOutChain(c.type, L.sys, mode, o.to, p);
  }
}

/* ---- manifold versions, zone actuators / smart-home controller, power supply ---- */
MFC.tvbal = {
  n: 'Клапан термостатический с преднастройкой (балансировочный)',
  cat: 'Арматура',
  L: 60,
  col: '#c7ccd2',
  top: true
};
export const MFP = {
  water: {
    basic: { n: 'Базовый: шаровые краны на выходах' },
    flag: { n: 'Краны с цветными флажками и бирками' },
    leak: { n: 'С защитой от протечек: электрокраны + контроллер', power: true }
  },
  heat: {
    basic: { n: 'Запорные краны на подаче, балансировочные вентили на обратке' },
    tv: { n: 'Термоклапаны на подаче (ручные головки), балансировка на обратке' },
    smart: { n: 'Умный дом: термоклапаны с приводами, контроллер зон', power: true }
  },
  ufh: {
    flow: { n: 'С расходомерами на подаче, термоклапанами на обратке' },
    bal: { n: 'С балансировочными термоклапанами (преднастройка), без расходомеров' },
    basic: { n: 'Простая: запорные вентили, без регулировки' },
    smart: { n: 'Умный дом: расходомеры + приводы на обратке, контроллер зон', power: true }
  }
};
export const MFCTRL = {
  none: 'нет',
  wc: 'Коммутационный модуль (проводные термостаты)',
  smart: 'Контроллер умного дома (Wi-Fi / Zigbee)',
  leak: 'Модуль защиты от протечек (датчики + электрокраны)'
};
const mfPresetOf = c =>
  c.preset && MFP[c.type][c.preset]
    ? c.preset
    : c.type === 'water'
      ? c.mode === 'owner'
        ? 'leak'
        : 'basic'
      : c.type === 'heat'
        ? 'basic'
        : 'flow';
function mfApplyPreset(e, key) {
  const c = mfCfg(e);
  c.preset = key;
  const p = mfPresetOf(c);
  for (const L of c.lines) {
    L.inlet = mfInChain(c.type, L.sys, c.mode, p);
    for (const o of L.outs) o.chain = mfOutChain(c.type, L.sys, c.mode, o.to, p);
  }
  c.ctrl =
    p === 'smart'
      ? { k: 'smart', volt: (c.ctrl && c.ctrl.volt) || '230' }
      : p === 'leak'
        ? { k: 'leak' }
        : { k: 'none' };
  if (mfPower(e).W > 0 && !mfSock(e)) mfAddSocket(e);
}
/**
 * Old-format configuration of a template: the node of a type with the chains of a mode and a version (preset), without
 * touching the document (no socket is added). The parts of a v2 node are laid out from it.
 */
export function mfTemplateCfg(type, mode, preset) {
  const c = mfDefault(type, mode);
  const p = preset && MFP[type][preset] ? preset : mfPresetOf(c);
  c.preset = p;
  for (const L of c.lines) {
    L.inlet = mfInChain(c.type, L.sys, c.mode, p);
    for (const o of L.outs) o.chain = mfOutChain(c.type, L.sys, c.mode, o.to, p);
  }
  c.ctrl = p === 'smart' ? { k: 'smart', volt: '230' } : p === 'leak' ? { k: 'leak' } : { k: 'none' };
  return c;
}
/** The fixture id assigned to the outlet number k (1-based) of the line of the system sys, or undefined: for the water generator. */
export function mfOutFix(m, sys, k) {
  const c = m.cfg;
  if (c && c.v === 2) {
    const q = mpExtPorts(m).find(x => x.s === sys && x.no === k);
    return q && q.fix;
  }
  const L = c && c.lines && c.lines.find(l => l.sys === sys);
  return L && L.outs[k - 1] && L.outs[k - 1].fix;
}
// electrical consumers of the node (typical ratings; check the chosen models)
export function mfPower(e) {
  const c = mfCfg(e),
    list = [];
  let W = 0;
  const add = (n, w, q = 1) => {
    if (q <= 0) return;
    list.push([n, q, w]);
    W += w * q;
  };
  let sv = {},
    ev = 0,
    pu = 0;
  const comps =
    c.v === 2 ? mpCompKs(c) : c.lines.flatMap(L => [L.inlet, L.end || [], ...L.outs.map(o => o.chain)]).flat();
  for (const k of comps) {
    if ((k.k === 'tvalve' || k.k === 'tvbal') && k.servo) {
      const key = `${k.volt || '230'} В ${k.nc || 'NC'}`;
      sv[key] = (sv[key] || 0) + 1;
    }
    if (k.k === 'evalve') ev++;
    if (k.k === 'pump') pu++;
  }
  for (const [key, q] of Object.entries(sv)) add(`Привод термоэлектрический M30×1,5, ${key}`, 2, q);
  add('Электрокран защиты от протечек', 6, ev);
  add('Насос циркуляционный (макс.)', 45, pu);
  const ct = c.ctrl && c.ctrl.k && c.ctrl.k !== 'none' ? c.ctrl.k : null;
  if (ct) add(MFCTRL[ct], 5);
  return { W, list, need: W > 0, v24: Object.keys(sv).some(k => k.startsWith('24')) };
}
export function mfSock(e) {
  return queryFirst(
    'dev',
    d => DEVK[d.kind] && DEVK[d.kind].f === 'socket' && !DEVK[d.kind].weak && visible(d) && dist(d.p, e.p) < 1500
  );
}
/** Adds the 230 V socket next to the node when its parts need power and no socket is near yet; returns the new socket or undefined. */
export function mfEnsureSocket(e) {
  return mfPower(e).W > 0 && !mfSock(e) ? mfAddSocket(e) : undefined;
}
function mfAddSocket(e) {
  const g = mfLay(e),
    ct = g.items.find(i => i.kind === 'ctrl');
  const x = ct ? ct.C[0] + ct.W / 2 + 90 : g.xMax + 150,
    z = clamp(Math.round((ct ? ct.C[2] : g.zMax + 120) / 10) * 10, 300, 1900);
  const pl = placeOnWall(LP(e, x, 0), 'wall');
  const W = mfPower(e).W;
  const s = addEnt({
    type: 'dev',
    kind: 'sock1',
    blk: DEF_MODS.sock1 ? defBlk('sock1') : undefined,
    p: pl.p,
    rot: pl.rot,
    z,
    group: S.elec.cur || 1,
    pw: Math.max(50, W),
    host: pl.host,
    layer: ensureLayer(FAMS.socket.cat),
    meta: { note: 'Питание коллекторного узла (' + (MFT[mfCfg(e).type] || '') + ')' }
  });
  log('Добавлена розетка 230 В рядом с коллекторным узлом');
  return s;
}
export function mfPowerHTML(e) {
  const P = mfPower(e);
  if (!P.need) return '<span class="hint">Электрических потребителей в узле нет — розетка не нужна.</span>';
  const s = mfSock(e);
  return `<span>Питание 230 В: ≈${P.W} Вт (${P.list.map(([n, q]) => `${esc(n)}${q > 1 ? ' ×' + q : ''}`).join(', ')})${P.v24 ? ' · приводы 24 В — через контроллер/трансформатор' : ''}. </span>${s ? '<span class="ok">Розетка рядом есть ✓</span>' : '<span class="bad">Розетки рядом нет.</span> <button class="btn" data-mfsock="1">Добавить розетку рядом</button>'}`;
}
/** Type of a collector node whose bars are underfloor-heating combs. */
export const MF_UFH = 'ufh';
/** Mutable state of this module that other modules read or change; render / show are the window hooks set by initManifold (redraw of the window, select and show in the scene). */
export const manifoldState = {
  MFSEL: null,
  MFNODE: null,
  render: () => {},
  show: () => {},
  /** Puts the isometric sheet of the node id (mode 'asm' or 'exp') into the project: set by the shell (the sheets belong to the views block). */
  toSheet: () => {}
};
export function mfCfg(e) {
  if (e.cfg && e.cfg.v === 2) return e.cfg;
  if (!e.cfg || !e.cfg.lines) e.cfg = mfDefault((e.cfg && e.cfg.type) || 'water');
  for (const L of e.cfg.lines) if (!L.id) L.id = mfId();
  return e.cfg;
}
// a new collector (bar) of any water / heating system inside the node
function mfNewLine(c, sys) {
  const kind = (PSYS[sys] || {}).kind;
  const p = mfPresetOf(c);
  const n = c.type === 'ufh' ? 4 : 3;
  return {
    id: mfId(),
    sys,
    dn: '1″',
    out: c.type === 'water' ? '1/2″' : '3/4″',
    inlet: mfInChain(c.type, sys, c.mode, p),
    end: kind === 'heat' ? [mfc('endgrp')] : [mfc('cap')],
    outs: Array.from({ length: n }, (_, i) => ({
      id: mfId(),
      to: c.type === 'ufh' ? `Контур ${i + 1}` : '',
      d: 16,
      chain: mfOutChain(c.type, sys, c.mode, '', p)
    }))
  };
}
export const MF_LSYS = () =>
  Object.entries(PSYS)
    .filter(([k, v]) => v.kind !== 'sewer')
    .map(([k, v]) => [k, `${v.n} · ${v.full}`]);
// rotation of a part about its own pipe axis
// mirror one collector (inlet from the other end) or the whole node about its centre line
function mfFlipLine(e, li) {
  const c = mfCfg(e),
    L = c.lines[li];
  L.flip = !L.flip;
  const l = mfLay(e).lines[li];
  if (l.ori === 'v' && L.outDir !== 'front') L.outDir = l.od === 'left' ? 'right' : 'left';
}
function mfMirror(e) {
  const c = mfCfg(e),
    g = mfLay(e);
  const sw = { left: 'right', right: 'left' };
  g.lines.forEach((l, li) => {
    const L = c.lines[li];
    L.flip = !L.flip;
    L.x = Math.round(-l.cx);
    if (sw[l.od]) L.outDir = sw[l.od];
  });
  for (const it of g.items) {
    if (it.kind === 'wall') it.k.wx = Math.round(-it.C[0]);
    if (it.kind === 'ctrl') c.ctrl.wx = Math.round(-it.C[0]);
    if (it.kind === 'comp' && it.k.rot) it.k.rot = (360 - +it.k.rot) % 360;
  }
  for (const p of c.pipes || []) p.pts = p.pts.map(q => [-q[0], q[1], q[2]]);
}
export function mfRotP(p, A, d, a) {
  const v = v3sub(p, A),
    c = Math.cos(a),
    s = Math.sin(a),
    x = cross3(d, v),
    k = v3dot(d, v) * (1 - c);
  return [
    A[0] + v[0] * c + x[0] * s + d[0] * k,
    A[1] + v[1] * c + x[1] * s + d[1] * k,
    A[2] + v[2] * c + x[2] * s + d[2] * k
  ];
}
function mfMerge(mb, sub) {
  for (const m of sub.meshes()) {
    mb.tag(m.tag || '');
    mb.smooth(!!m.smooth);
    const p = m.pos;
    for (let i = 0; i < p.length; i += 9)
      mb.tri3(
        m.color,
        [p[i], p[i + 1], p[i + 2]],
        [p[i + 3], p[i + 4], p[i + 5]],
        [p[i + 6], p[i + 7], p[i + 8]],
        m.op
      );
  }
  mb.smooth(false);
  mb.tag('');
}
/* ---- geometry: bars stacked, outlets down, inlets rise from below on alternating sides ---- */
const MF_STEP = 50,
  MF_ROW = 200;
// real lengths along the pipe for 1″ (scaled for other sizes), thread OD radius per size
Object.entries({
  ball: 85,
  ballbf: 75,
  ballam: 105,
  flag: 72,
  evalve: 95,
  check: 65,
  reducer: 100,
  safety: 62,
  balance: 90,
  tvalve: 60,
  mix3: 100,
  tmix: 100,
  filter: 95,
  flush: 110,
  cart: 120,
  meter: 130,
  gauge: 50,
  thermo: 50,
  flowm: 80,
  pump: 180,
  tank: 60,
  air: 50,
  sgroup: 90,
  drain: 45,
  american: 55,
  adapter: 40,
  tee: 55,
  cap: 26,
  endgrp: 80
}).forEach(([k, v]) => {
  if (MFC[k]) MFC[k].L = v;
});
MFC.flowm.top = true;
MFC.tvalve.top = true;
MFC.balance.top = true;
export const MF_DNR = { '1/2″': 10.6, '3/4″': 13.4, '1″': 16.9, '1 1/4″': 21.2 };
export const mfNum = (v, d) => (v === '' || v == null || !isFinite(+v) ? d : +v);
const mfLen = (k, r) =>
  k.k === 'pipe'
    ? Math.max(20, +k.len || 150)
    : (MFC[k.k] || {}).turn
      ? mfElbR(r)
      : Math.round((MFC[k.k] || { L: 40 }).L * (0.55 + (0.45 * r) / 16.9));
export const mfA = (A, d, s) => [A[0] + d[0] * s, A[1] + d[1] * s, A[2] + d[2] * s];
/** Length of a chain part on a line of the system sys: a connection group is as long as its arm (nut axis → thread of the collector). */
export const mfLenS = (k, r, sys) => (k.k === 'tgrp' ? (mfGrpGeo(k, sys) || { len: 100 }).len : mfLen(k, r));
const mfChainLen = (ch, r, sys) => ch.reduce((a, k) => a + Math.max(0, +k.gap || 0) + mfLenS(k, r, sys), 0);
export const mfHang = k => (k.k === 'flush' ? 300 : k.k === 'cart' ? 360 : k.k === 'filter' ? 70 : 0);
/* one layout shared by the 3D block, the 3D editor, ports, plan and clash checks */
export const mfTankR = k => {
  const v = +k.vol || 12;
  return v <= 8 ? [103, 290] : v <= 12 ? [135, 280] : v <= 18 ? [160, 330] : [180, 370];
};
function mfRev(mb, A, d, prof, col, seg, op) {
  seg = segQ(seg || 20, Math.max(0, ...prof.map(p => p[1])));
  d = norm3(d);
  let u = Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const k = u[0] * d[0] + u[1] * d[1] + u[2] * d[2];
  u = norm3([u[0] - d[0] * k, u[1] - d[1] * k, u[2] - d[2] * k]);
  const v = cross3(d, u);
  const ph = seg === 6 ? Math.PI / 6 : 0;
  const ring = ([s, r]) => {
    const C = mfA(A, d, s),
      o = [];
    for (let i = 0; i < seg; i++) {
      const t = (i / seg) * TAU + ph,
        c = Math.cos(t) * r,
        sn = Math.sin(t) * r;
      o.push([C[0] + u[0] * c + v[0] * sn, C[1] + u[1] * c + v[1] * sn, C[2] + u[2] * c + v[2] * sn]);
    }
    return o;
  };
  const R = prof.map(ring);
  for (let j = 0; j < R.length - 1; j++) {
    if (prof[j][1] <= 0 && prof[j + 1][1] <= 0) continue;
    for (let i = 0; i < seg; i++) {
      const i2 = (i + 1) % seg;
      mb.tri3(col, R[j][i], R[j + 1][i], R[j + 1][i2], op);
      mb.tri3(col, R[j][i], R[j + 1][i2], R[j][i2], op);
    }
  }
  const cap = j => {
    if (prof[j][1] <= 0) return;
    const C = mfA(A, d, prof[j][0]);
    for (let i = 0; i < seg; i++) mb.tri3(col, C, R[j][i], R[j][(i + 1) % seg], op);
  };
  cap(0);
  cap(prof.length - 1);
}
const MFK = {
  BR: '#c9a640',
  BRD: '#a98a3a',
  NI: '#c9ced4',
  WH: '#f1f2f4',
  DK: '#2b2f35',
  RED: '#d64545',
  BLUE: '#2f6db5',
  GL: '#cfe6f2'
};
function mfDial(mb, P0, stem, len, R, face, needle) {
  const { BRD, DK, WH } = MFK;
  mfRev(
    mb,
    P0,
    stem,
    [
      [0, 9],
      [8, 9]
    ],
    BRD,
    6
  );
  mfRev(
    mb,
    mfA(P0, stem, 8),
    stem,
    [
      [0, 4],
      [len, 4]
    ],
    MFK.BR,
    10
  );
  const C = mfA(P0, stem, len + R);
  mfRev(
    mb,
    mfA(C, face, -7),
    face,
    [
      [0, R],
      [2, R + 1.5],
      [12, R + 1.5],
      [14, R]
    ],
    DK,
    28
  );
  mfRev(
    mb,
    mfA(C, face, 7),
    face,
    [
      [0, R - 2.5],
      [0.8, R - 2.5]
    ],
    WH,
    28
  );
  const sx = norm3(cross3(face, stem));
  mb.tag(needle || 'Стрелка');
  mb.obox(mfA(C, face, 8.2), mfA(mfA(mfA(C, face, 8.2), sx, (R - 6) * 0.7), stem, (R - 6) * 0.5), 2.4, 0.8, MFK.RED);
}
/* ---- one detailed part on a straight run (A, d, len, r) ---- */
/** A turn fitting: a press elbow, or a tee taking the flow into its branch with a gauge or a plug on the run. */
function mfTurnPart(mb, it) {
  const { BR, BRD, NI } = MFK;
  const k = it.k,
    r = it.r,
    R0 = it.len;
  mb.smooth(true);
  if (k.k === 'elbow') {
    sanPipe(mb, [it.A, it.corner, it.B], r + 2, NI, R0 * 0.9, 18);
    // press collars at both ends
    for (const [P, dd] of [
      [it.A, it.d],
      [it.B, v3mul(it.d2, -1)]
    ])
      mfRev(
        mb,
        P,
        dd,
        [
          [0, r + 4],
          [Math.min(14, R0 * 0.5), r + 4]
        ],
        NI,
        20
      );
  } else {
    // the run goes on past the corner and ends with a gauge or a plug; the branch carries the flow on
    const runEnd = mfA(it.corner, it.d, R0 * 0.8);
    mfRev(
      mb,
      it.A,
      it.d,
      [
        [0, r + 4],
        [R0 * 1.8, r + 4]
      ],
      BR,
      20
    );
    mfRev(
      mb,
      it.corner,
      it.d2,
      [
        [r, r + 4],
        [R0, r + 4]
      ],
      BR,
      20
    );
    if (k.run === 'cap')
      mfRev(
        mb,
        runEnd,
        it.d,
        [
          [0, (r + 5) / 0.866],
          [8, (r + 5) / 0.866],
          [9, 0.1]
        ],
        BRD,
        6
      );
    else {
      const up = Math.abs(it.d[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1];
      const face = Math.abs(it.d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0];
      mfDial(mb, runEnd, it.d, 12, 24, Math.abs(v3dot(it.d, face)) > 0.9 ? up : face);
    }
  }
  mb.smooth(false);
}
function mfPart(mb, it, hot, name) {
  if (it.turn) return mfTurnPart(mb, it);
  if (it.k.k === 'tgrp' && mfPutGrp(mb, it)) return;
  const k = it.k,
    M = MFC[k.k] || { n: k.k, col: MFK.BR },
    d = it.d,
    len = it.len,
    r = it.r,
    A = it.A;
  const { BR, BRD, NI, WH, DK, RED, BLUE, GL } = MFK;
  // the parts of version 2 carry their own frame: the branch (it.br) and the top (it.tp)
  const vert = Math.abs(d[2]) > 0.9,
    fr = it.br || [0, 1, 0],
    top = it.tp || (vert ? fr : [0, 0, 1]),
    side = norm3(cross3(d, top)),
    down = vert ? fr : it.tp ? v3mul(top, -1) : [0, 0, -1];
  const at = (s, a = 0, b = 0) => {
    const p = mfA(A, d, s);
    return [p[0] + top[0] * a + side[0] * b, p[1] + top[1] * a + side[1] * b, p[2] + top[2] * a + side[2] * b];
  };
  const R = (s, prof, col, seg, op) => mfRev(mb, at(s), d, prof, col, seg, op);
  const hx = (s, l, rr, col) =>
    R(
      s,
      [
        [0, rr / 0.866],
        [l, rr / 0.866]
      ],
      col || BRD,
      6
    );
  const body = (s0, s1, rr, col, seg) =>
    R(
      s0,
      [
        [0, rr * 0.86],
        [Math.min(4, (s1 - s0) / 4), rr],
        [s1 - s0 - Math.min(4, (s1 - s0) / 4), rr],
        [s1 - s0, rr * 0.86]
      ],
      col || M.col || BR,
      seg || 22
    );
  const nuts = (l = 13, rr = r + 5) => {
    hx(0, l, rr);
    hx(len - l, l, rr);
  };
  const lever = hot ? RED : BLUE;
  const mid = len / 2,
    C = at(mid);
  const up = (s, h, rr, col, seg) =>
    mfRev(
      mb,
      at(s, 0),
      top,
      [
        [0, rr],
        [h, rr]
      ],
      col,
      seg || 16
    );
  mb.smooth(true);
  if (it.top && (k.k === 'tvalve' || k.k === 'tvbal' || k.k === 'balance')) {
    hx(0, 10, r + 4);
    R(
      10,
      [
        [0, r - 1],
        [16, r - 1]
      ],
      NI,
      20
    );
    if (k.k === 'tvbal') {
      mb.tag('Кольцо преднастройки');
      R(
        18,
        [
          [0, r + 1],
          [6, r + 1]
        ],
        RED,
        20
      );
    }
    if (k.k !== 'balance' && k.servo) {
      mb.tag(`Привод ${k.volt || 230} В ${k.nc || 'NC'}`);
      R(
        26,
        [
          [0, 20],
          [48, 20],
          [54, 15],
          [55, 0.1]
        ],
        WH,
        28
      );
      mb.tag('Индикатор');
      R(
        81,
        [
          [0, 5],
          [6, 5]
        ],
        BLUE,
        12
      );
      mb.tag('Кабель привода');
      mfRev(
        mb,
        mfA(at(50), fr, 18),
        fr,
        [
          [0, 2.5],
          [30, 2.5]
        ],
        DK,
        6
      );
    } else if (k.k !== 'balance') {
      mb.tag('Колпачок');
      R(
        26,
        [
          [0, 13],
          [20, 13],
          [22, 0.1]
        ],
        WH,
        20
      );
    } else {
      mb.tag('Рукоятка настройки');
      R(
        26,
        [
          [0, r + 4],
          [24, r + 4],
          [28, r]
        ],
        DK,
        20
      );
    }
    mb.smooth(false);
    return;
  }
  // the user's own model of this part kind: laid along the run and stretched to its length
  const own = 'mf.' + k.k,
    ownS = skinGet(own);
  if (ownS) {
    const f = skinFit(own, ownS);
    const sc = f && f.size[0] > 1 ? len / (f.size[0] * (+ownS.scale > 0 ? +ownS.scale : 1)) : 1;
    if (skinPut(mb, own, (x, y, z) => at(x * sc, z * sc, y * sc), name || M.n, M.col || BR)) return;
  }
  switch (k.k) {
    case 'ball':
    case 'ballam':
    case 'flag': {
      nuts(13);
      body(11, len - 11, r + 5, BR);
      R(
        mid - r * 0.9,
        [
          [0, r + 3],
          [r * 0.9, r + 8],
          [r * 1.8, r + 3]
        ],
        BR,
        24
      );
      up(mid, r + 8, 6, NI, 12);
      mfRev(
        mb,
        at(mid, r + 8),
        top,
        [
          [0, 8],
          [6, 8]
        ],
        BRD,
        6
      );
      if (k.k === 'flag') {
        mb.tag('Флажок с биркой');
        const fs = vert ? 38 : -38;
        mb.obox(at(mid, r + 16), at(mid + fs, r + 16), 18, 6, lever);
        mb.obox(at(mid + fs, r + 19), at(mid + fs, r + 20), 40, 30, lever);
        mb.obox(at(mid + fs, r + 20), at(mid + fs, r + 20.6), 34, 22, WH);
      } else {
        const ls = vert ? 80 : -80;
        mb.tag('Рычаг');
        mb.obox(at(mid, r + 16), at(mid + ls, r + 20), 20, 5, lever);
        mfRev(
          mb,
          at(mid + ls, r + 20),
          d,
          [
            [-4, 9],
            [4, 9]
          ],
          lever,
          12
        );
      }
      if (k.k === 'ballam') {
        mb.tag('Американка');
        hx(len - 28, 16, r + 9, NI);
        R(
          len - 12,
          [
            [0, r + 6],
            [12, r + 6]
          ],
          BRD,
          24
        );
      }
      break;
    }
    case 'ballbf':
      nuts(12);
      body(10, len - 10, r + 5, BR);
      up(mid, r + 8, 6, NI, 12);
      mb.tag('Ручка-бабочка');
      mb.obox(at(mid, r + 12, -21), at(mid, r + 12, 21), 13, 5, lever);
      break;
    case 'evalve': {
      nuts(13);
      body(11, len - 11, r + 6, NI);
      up(mid, r + 10, 8, DK, 12);
      mb.tag('Сервопривод электрокрана');
      const B0 = at(mid, r + 10);
      mb.box(B0[0] - 36, B0[1] - 30, B0[2], B0[0] + 36, B0[1] + 34, B0[2] + 64, WH);
      mb.box(B0[0] - 30, B0[1] + 34, B0[2] + 44, B0[0] + 30, B0[1] + 35, B0[2] + 50, BLUE);
      mb.tag('Кабель');
      mfRev(
        mb,
        [B0[0] + 36, B0[1], B0[2] + 20],
        [1, 0, 0],
        [
          [0, 4],
          [40, 4]
        ],
        DK,
        8
      );
      break;
    }
    case 'check':
      nuts(12);
      body(10, len - 10, r + 6, BR);
      R(
        mid - 6,
        [
          [0, r + 7.5],
          [12, r + 7.5]
        ],
        BRD,
        24
      );
      break;
    case 'reducer': {
      nuts(14);
      body(12, len - 12, r + 8, BR);
      up(mid, r + 30, r + 2, BR, 24);
      mfRev(
        mb,
        at(mid, r + 30),
        top,
        [
          [0, r + 6],
          [18, r + 6],
          [24, r]
        ],
        NI,
        24
      );
      mb.tag('Манометр редуктора');
      mfDial(mb, at(mid, 0, r + 6), side, 14, 24, fr);
      break;
    }
    case 'safety':
      nuts(12);
      body(10, len - 10, r + 5, BR);
      up(mid, r + 18, r + 1, BR, 20);
      mb.tag('Колпачок клапана');
      mfRev(
        mb,
        at(mid, r + 18),
        top,
        [
          [0, r + 4],
          [30, r + 4],
          [36, r]
        ],
        RED,
        20
      );
      break;
    case 'balance':
      nuts(12);
      body(10, len - 10, r + 6, BR);
      up(mid, r + 22, r, BR, 20);
      mb.tag('Рукоятка настройки');
      mfRev(
        mb,
        at(mid, r + 22),
        top,
        [
          [0, r + 5],
          [26, r + 5],
          [30, r + 2]
        ],
        DK,
        20
      );
      break;
    case 'tvalve':
    case 'tvbal': {
      nuts(12);
      body(10, len - 10, r + 5, NI);
      up(mid, r + 16, r - 1, NI, 20);
      if (k.k === 'tvbal') {
        mb.tag('Кольцо преднастройки');
        mfRev(
          mb,
          at(mid, r + 10),
          top,
          [
            [0, r + 2],
            [6, r + 2]
          ],
          RED,
          20
        );
      }
      if (k.servo) {
        mb.tag(`Привод ${k.volt || 230} В ${k.nc || 'NC'}`);
        mfRev(
          mb,
          at(mid, r + 16),
          top,
          [
            [0, 20],
            [50, 20],
            [56, 15],
            [57, 0]
          ],
          WH,
          24
        );
        mb.tag('Индикатор');
        mfRev(
          mb,
          at(mid, r + 66),
          top,
          [
            [0, 5],
            [8, 5]
          ],
          BLUE,
          12
        );
      } else {
        mb.tag('Колпачок');
        mfRev(
          mb,
          at(mid, r + 16),
          top,
          [
            [0, 13],
            [22, 13],
            [24, 0]
          ],
          WH,
          20
        );
      }
      break;
    }
    case 'mix3':
    case 'tmix': {
      nuts(14);
      body(12, len - 12, r + 9, k.k === 'tmix' ? NI : BR);
      mfRev(
        mb,
        at(mid),
        fr,
        [
          [r, r],
          [r + 18, r + 3]
        ],
        BR,
        16
      );
      mb.tag(k.k === 'tmix' ? 'Рукоятка термосмесителя' : 'Привод клапана');
      mfRev(
        mb,
        mfA(at(mid), fr, r + 18),
        fr,
        [
          [0, 22],
          [24, 22],
          [28, 18]
        ],
        k.k === 'tmix' ? WH : DK,
        28
      );
      if (k.k === 'tmix') {
        mfRev(
          mb,
          mfA(at(mid), fr, r + 30),
          fr,
          [
            [0, 22.6],
            [5, 22.6]
          ],
          RED,
          28
        );
      }
      mb.tag('Третий патрубок');
      mfRev(
        mb,
        at(mid),
        down,
        [
          [r, r + 3],
          [r + 30, r + 3]
        ],
        BR,
        20
      );
      mfRev(
        mb,
        mfA(at(mid), down, r + 30),
        down,
        [
          [0, (r + 6) / 0.866],
          [12, (r + 6) / 0.866]
        ],
        BRD,
        6
      );
      break;
    }
    case 'filter': {
      nuts(13);
      body(11, len - 11, r + 6, BR);
      mb.tag('Отстойник фильтра');
      const P = at(mid - 8);
      const dd = norm3([down[0] - d[0] * 0.6, down[1] - d[1] * 0.6, down[2] - d[2] * 0.6]);
      mfRev(
        mb,
        P,
        dd,
        [
          [0, r + 2],
          [r + 40, r + 4]
        ],
        BR,
        20
      );
      mfRev(
        mb,
        mfA(P, dd, r + 40),
        dd,
        [
          [0, (r + 7) / 0.866],
          [14, (r + 7) / 0.866]
        ],
        BRD,
        6
      );
      break;
    }
    case 'flush':
    case 'cart': {
      const f = k.k === 'flush';
      nuts(14);
      body(12, len - 12, r + 9, f ? BR : '#e4e7ea');
      const h = mfHang(k),
        rr = f ? 40 : 58;
      const O = vert ? mfA(at(mid), fr, r + rr + 16) : at(mid),
        hd = [0, 0, -1];
      if (vert) {
        mb.tag('Поворотное подключение колбы');
        mfRev(
          mb,
          at(mid),
          fr,
          [
            [r, r + 6],
            [r + rr + 16 + r + 6, r + 6]
          ],
          f ? BR : '#e4e7ea',
          22
        );
        mfRev(
          mb,
          mfA(O, [0, 0, 1], r + 6),
          hd,
          [
            [0, rr * 0.6],
            [r + 6, rr * 0.6]
          ],
          f ? BR : '#e4e7ea',
          22
        );
      }
      mb.tag(f ? 'Колба самопромывного фильтра' : 'Колба магистрального фильтра');
      mfRev(
        mb,
        O,
        hd,
        [
          [r, rr + 5],
          [r + 16, rr + 5]
        ],
        f ? BR : BLUE,
        32
      );
      mfRev(
        mb,
        mfA(O, hd, r + 16),
        hd,
        [
          [0, rr],
          [h - r - 50, rr],
          [h - r - 30, rr * 0.75],
          [h - r - 20, 14]
        ],
        f ? GL : '#aeb6bf',
        32,
        f ? 0.45 : 1
      );
      if (f) {
        mb.tag('Сетка');
        mfRev(
          mb,
          mfA(O, hd, r + 20),
          hd,
          [
            [0, rr * 0.55],
            [h - r - 70, rr * 0.55]
          ],
          '#9aa3ad',
          20
        );
        mb.tag('Кран промывки');
        mfRev(
          mb,
          mfA(O, hd, h - 20),
          hd,
          [
            [0, 10],
            [30, 10]
          ],
          BR,
          12
        );
        mb.obox(mfA(O, hd, h + 4), mfA(mfA(O, hd, h + 4), [1, 0, 0], 40), 12, 4, RED);
        mb.tag('Манометр фильтра');
        mfDial(mb, at(mid, r + 6), top, 12, 24, fr);
      }
      break;
    }
    case 'meter': {
      mb.tag('Американки счётчика');
      hx(0, 16, r + 6, NI);
      hx(len - 16, 16, r + 6, NI);
      body(14, len - 14, r + 4, BR);
      up(mid, r + 6, r + 8, BR, 24);
      mb.tag('Счётный механизм');
      mfRev(
        mb,
        at(mid, r + 6),
        top,
        [
          [0, 30],
          [18, 30]
        ],
        DK,
        32
      );
      mfRev(
        mb,
        at(mid, r + 24),
        top,
        [
          [0, 27],
          [1, 27]
        ],
        WH,
        32
      );
      mfRev(
        mb,
        at(mid, r + 25),
        top,
        [
          [0, 27],
          [3, 27]
        ],
        GL,
        32,
        0.4
      );
      break;
    }
    case 'gauge':
    case 'thermo':
      nuts(10, r + 4);
      body(8, len - 8, r + 4, BR);
      mb.tag(k.k === 'gauge' ? 'Манометр' : 'Термометр');
      mfDial(mb, at(mid, r + 4), top, 14, k.k === 'gauge' ? 25 : 22, fr);
      break;
    case 'flowm': {
      mb.tag('Расходомер');
      hx(0, 12, r + 5, NI);
      mfRev(
        mb,
        at(12),
        d,
        [
          [0, r + 2],
          [len - 30, r + 2]
        ],
        GL,
        20,
        0.5
      );
      mfRev(
        mb,
        at(14),
        d,
        [
          [0, r - 5],
          [len - 34, r - 5]
        ],
        '#e8ecef',
        12
      );
      mfRev(
        mb,
        at(len * 0.45),
        d,
        [
          [0, r - 2],
          [6, r - 2]
        ],
        RED,
        16
      );
      mfRev(
        mb,
        at(len - 18),
        d,
        [
          [0, r + 5],
          [18, r + 5],
          [22, r]
        ],
        RED,
        20
      );
      break;
    }
    case 'pump': {
      mb.tag('Американки насоса');
      hx(0, 18, r + 8, NI);
      hx(len - 18, 18, r + 8, NI);
      body(16, len - 16, r + 6, DK);
      mb.tag('Корпус насоса');
      const C0 = at(mid);
      mfRev(
        mb,
        mfA(C0, fr, -r - 6),
        fr,
        [
          [0, r + 26],
          [r * 2 + 28, r + 26]
        ],
        DK,
        32
      );
      mb.tag('Электродвигатель насоса');
      mfRev(
        mb,
        mfA(C0, fr, r + 22),
        fr,
        [
          [0, 44],
          [100, 44],
          [108, 34],
          [110, 0]
        ],
        '#3c6e9e',
        32
      );
      mb.tag('Клеммная коробка');
      const Bx = mfA(mfA(C0, fr, r + 40), top, 44);
      mb.obox(Bx, mfA(Bx, top, 26), 56, 50, '#1d3f63');
      break;
    }
    case 'tank': {
      nuts(10, r + 4);
      body(8, len - 8, r + 5, BR);
      const [RR, H] = mfTankR(k);
      mb.tag('Подводка бака');
      const S0 = at(mid);
      mfRev(
        mb,
        S0,
        fr,
        [
          [r, 8],
          [60, 8]
        ],
        BR,
        12
      );
      const Ct = mfA(S0, fr, 60 + RR);
      mb.tag(`Бак расширительный ${k.vol || 12} л`);
      mfRev(
        mb,
        mfA(Ct, [0, 0, 1], -H / 2),
        [0, 0, 1],
        [
          [0, 0.1],
          [6, RR * 0.45],
          [18, RR * 0.82],
          [40, RR],
          [H - 40, RR],
          [H - 18, RR * 0.82],
          [H - 6, RR * 0.45],
          [H, 0.1]
        ],
        M.col || RED,
        36
      );
      mb.tag('Ниппель подкачки');
      mfRev(
        mb,
        mfA(Ct, [0, 0, 1], H / 2),
        [0, 0, 1],
        [
          [0, 7],
          [14, 7]
        ],
        DK,
        10
      );
      break;
    }
    case 'air':
      nuts(10, r + 4);
      body(8, len - 8, r + 4, BR);
      mb.tag('Воздухоотводчик');
      up(mid, r + 6, r - 2, BR, 20);
      mfRev(
        mb,
        at(mid, r + 6),
        top,
        [
          [0, 17],
          [42, 17],
          [48, 8],
          [56, 5]
        ],
        NI,
        24
      );
      break;
    case 'sgroup': {
      nuts(12);
      body(10, len - 10, r + 5, BR);
      up(mid, r + 30, 9, BR, 16);
      const T = at(mid, r + 30);
      mb.tag('Коллектор группы безопасности');
      mfRev(
        mb,
        mfA(T, d, -50),
        d,
        [
          [0, 10],
          [100, 10]
        ],
        BR,
        16
      );
      mb.tag('Манометр');
      mfDial(mb, mfA(T, d, -40), top, 10, 22, fr);
      mb.tag('Клапан предохранительный');
      mfRev(
        mb,
        mfA(T, top, 10),
        top,
        [
          [0, 13],
          [30, 13],
          [42, 9]
        ],
        RED,
        20
      );
      mb.tag('Воздухоотводчик');
      mfRev(
        mb,
        mfA(mfA(T, d, 40), top, 10),
        top,
        [
          [0, 13],
          [36, 13],
          [44, 5]
        ],
        NI,
        20
      );
      break;
    }
    case 'endgrp': {
      nuts(10, r + 4);
      body(8, len - 8, r + 5, BR);
      mb.tag('Воздухоотводчик');
      up(mid, r + 6, r - 3, BR, 20);
      mfRev(
        mb,
        at(mid, r + 6),
        top,
        [
          [0, 15],
          [36, 15],
          [42, 5]
        ],
        NI,
        20
      );
      mb.tag('Кран дренажный');
      mfRev(
        mb,
        at(mid),
        down,
        [
          [r, 9],
          [r + 34, 9]
        ],
        BR,
        14
      );
      mfRev(
        mb,
        mfA(at(mid), down, r + 34),
        down,
        [
          [0, 6],
          [16, 6],
          [18, 8],
          [22, 4]
        ],
        BR,
        12
      );
      mb.obox(mfA(at(mid), down, r + 14), mfA(mfA(at(mid), down, r + 14), side, 30), 10, 4, RED);
      break;
    }
    case 'drain':
      nuts(10, r + 3);
      body(8, len - 8, r + 4, BR);
      mb.tag('Штуцер шланга');
      mfRev(
        mb,
        at(mid),
        fr,
        [
          [r, 8],
          [r + 26, 8],
          [r + 28, 10],
          [r + 34, 5]
        ],
        BR,
        12
      );
      mb.obox(at(mid, r + 6), at(mid, r + 6, 28), 10, 4, RED);
      break;
    case 'american':
      hx(0, 18, r + 7, NI);
      R(
        18,
        [
          [0, r + 5],
          [len - 36, r + 5]
        ],
        BRD,
        24
      );
      hx(len - 18, 18, r + 5, BRD);
      break;
    case 'adapter':
      hx(0, 14, r + 5, BRD);
      R(
        14,
        [
          [0, r + 1],
          [len - 14, r + 1]
        ],
        BR,
        20
      );
      break;
    case 'tee':
      body(0, len, r + 5, BR);
      mfRev(
        mb,
        at(mid),
        fr,
        [
          [r, r + 4],
          [r + 24, r + 4]
        ],
        BR,
        20
      );
      mfRev(
        mb,
        mfA(at(mid), fr, r + 24),
        fr,
        [
          [0, (r + 6) / 0.866],
          [8, (r + 6) / 0.866],
          [9, 0.1]
        ],
        BRD,
        6
      );
      break;
    case 'cap':
      hx(0, len * 0.6, r + 5, BRD);
      R(
        len * 0.6,
        [
          [0, r + 3],
          [len * 0.3, r + 2],
          [len * 0.4, r * 0.6],
          [len * 0.42, 0.1]
        ],
        BR,
        20
      );
      break;
    default:
      nuts(10);
      body(8, len - 8, r + 5, M.col || BR);
  }
  mb.smooth(false);
}
const mfHot = s => s === 'gvs' || s === 'gvc' || s === 'ot';
/* v14.2 layout: horizontal or vertical bars, inlet along the bar or on the riser, outlets down/up/front/sideways,
   wall-hung devices on brackets (expansion tank), pipes drawn in the editor */
MFC.tank.wall = true;
// plain fittings for the free assembly of a node (v2): nipple, coupling, reducer
Object.assign(MFC, {
  nipple: { n: 'Ниппель (бочонок)', cat: 'Фитинги', L: 36, col: '#c9a640' },
  coupling: { n: 'Муфта', cat: 'Фитинги', L: 34, col: '#c9a640' },
  reduce: { n: 'Переход (редукция резьбы)', cat: 'Фитинги', L: 42, col: '#c9a640' }
});
const MF_OD = { down: [0, 0, -1], up: [0, 0, 1], front: [0, 1, 0], left: [1, 0, 0], right: [-1, 0, 0] };
const MF_ODN = {
  down: 'вниз',
  up: 'вверх',
  front: 'вперёд',
  left: 'влево (вид спереди)',
  right: 'вправо (вид спереди)'
};
export const mfIsWall = k => !!(MFC[k.k] || {}).wall && k.mount !== 'pipe';
function mfLineOpt(L, li) {
  const ori = L.ori === 'v' ? 'v' : 'h';
  const ps = li % 2 ? -1 : 1,
    sd = ps * (L.flip ? -1 : 1);
  let od = L.outDir || (ori === 'h' ? 'down' : ps > 0 ? 'left' : 'right');
  if (ori === 'h' && (od === 'left' || od === 'right')) od = 'down';
  if (ori === 'v' && (od === 'down' || od === 'up')) od = ps > 0 ? 'left' : 'right';
  return {
    ori,
    sd,
    od,
    inMode: ori === 'v' ? 'up' : L.inMode === 'up' ? 'up' : 'axis',
    rv: L.inFrom === 'up' ? 1 : -1
  };
}
/**
 * The cabinet of a node of either format: { art } (art — the TECE article of the cabinet part, null for the old record or an unknown article), or null without a cabinet.
 */
export function mfCabOf(e) {
  const c = e.cfg || {};
  if (c.v === 2) {
    const cab = (c.parts || []).find(p => p.k === 'cab');
    return cab ? { art: (cab.prm && cab.prm.art) || null, part: cab.id } : null;
  }
  return c.cab === 'cab' ? { art: null, part: null } : null;
}
/**
 * The TECE connection groups at the inlets of a node of either format: [{ dn }], dn — the thread of the collector bar the group feeds
 * (an old node: the line dn; a node of parts: the bar reached through the links from the group).
 */
export function mfInletGroups(e) {
  const c = e.cfg || {};
  const out = [];
  if (c.v !== 2) {
    for (const L of c.lines || []) if (L.inlet.some(k => k.k === 'tgrp')) out.push({ dn: L.dn });
    return out;
  }
  const parts = c.parts || [],
    byIdp = new Map(parts.map(p => [p.id, p]));
  const nb = new Map();
  for (const l of c.links || []) {
    for (const [x, y] of [
      [l.a.part, l.b.part],
      [l.b.part, l.a.part]
    ]) {
      if (!nb.has(x)) nb.set(x, []);
      nb.get(x).push(y);
    }
  }
  for (const g of parts) {
    if (g.k !== 'grp') continue;
    const seen = new Set([g.id]);
    let q = [g.id],
      bar = null;
    while (q.length && !bar) {
      const nx = [];
      for (const id of q)
        for (const o of nb.get(id) || []) {
          if (seen.has(o)) continue;
          seen.add(o);
          const po = byIdp.get(o);
          if (po && po.k === 'bar') {
            bar = po;
            break;
          }
          nx.push(o);
        }
      q = nx;
    }
    if (bar) out.push({ dn: bar.prm.dn });
  }
  return out;
}
/** Layout of a collector node: items, connection points and bounds. Nodes of version 2 (parts) come from mpLay, old ones from mfLayLegacy. */
export function mfLay(e) {
  return e.cfg && e.cfg.v === 2 ? mpLay(e) : mfLayLegacy(e);
}
/** Layout of a node of the old format (lines with chains of components): the base of the migration to parts. */
export function mfLayLegacy(e) {
  const c = mfCfg(e);
  const water = c.type === 'water',
    NL = c.lines.length;
  const items = [],
    lines = [],
    conns = [];
  const defZ = j => (water ? c.z - Math.floor(j / 2) * Math.round(MF_ROW * 1.4) : c.z - j * MF_ROW);
  const zLow = Math.min(...c.lines.map((L, j) => (L.ori === 'v' ? 1e9 : mfNum(L.z, defZ(j)))));
  c.lines.forEach((L, li) => {
    const i0 = items.length,
      c0 = conns.length;
    const o = mfLineOpt(L, li),
      { ori, sd, rv } = o;
    const ps = li % 2 ? -1 : 1;
    const n = Math.max(1, L.outs.length),
      step = Math.max(36, mfNum(L.step, o.ori === 'v' ? 60 : MF_STEP));
    const rb = MF_DNR[L.dn] || 16.9,
      ro = MF_DNR[L.out] || 10.6;
    const mg = Math.max(45, rb + 30),
      bw = (n - 1) * step + 2 * mg;
    const cx = mfNum(
        L.x,
        water && NL > 1 ? ps * (ori === 'h' ? bw / 2 + 90 : 150) : ori === 'v' && NL > 1 ? ps * 150 : 0
      ),
      z = mfNum(L.z, ori === 'v' ? c.z - bw / 2 + 60 : defZ(li)),
      y = mfNum(L.y, water || ori === 'v' ? c.dy : c.dy + (NL - 1 - li) * mfNum(c.stag, 75));
    const ax = ori === 'h' ? [-sd, 0, 0] : [0, 0, -rv],
      C0 = [cx, y, z],
      S = mfA(C0, ax, -bw / 2),
      F = mfA(C0, ax, bw / 2),
      od = MF_OD[o.od];
    const ext = !water && ori === 'h' && o.od === 'down' ? Math.max(0, z - zLow) : 0;
    const place = (ch, A, d, grp, r) => {
      let s = 0;
      // the current point and direction: a turn fitting changes them, the next parts follow
      let Pc = A;
      ch.forEach((k, i) => {
        const g = Math.max(0, +k.gap || 0);
        s += g;
        Pc = mfA(Pc, d, g);
        const len = mfLenS(k, r, L.sys);
        if ((MFC[k.k] || {}).turn) {
          const d2 = mfTurnDir(k, d);
          const corner = mfA(Pc, d, len),
            B = mfA(corner, d2, len);
          items.push({
            addr: `${grp}|${i}`,
            grp,
            kind: 'comp',
            k,
            A: Pc,
            d,
            d2,
            corner,
            B,
            len,
            r,
            li,
            sys: L.sys,
            gap: g,
            s,
            turn: true
          });
          Pc = B;
          d = d2;
          s += 2 * len;
          return;
        }
        const it = {
          addr: `${grp}|${i}`,
          grp,
          kind: 'comp',
          k,
          A: Pc,
          d,
          len,
          r,
          li,
          sys: L.sys,
          gap: g,
          s,
          wall: mfIsWall(k),
          up: k.k === 'tgrp' ? [0, 0, -rv] : undefined
        };
        items.push(it);
        if (it.wall) items.push(mfWallItem(it, L, y));
        if (k.k === 'tee' || k.k === 'drain') {
          const C = mfA(it.A, d, len / 2);
          const rot = (+k.rot || 0) * D2R;
          const P0 = k.k === 'tee' ? [C[0], C[1] + r + 33, C[2]] : [C[0], C[1] + r + 34, C[2]];
          conns.push({
            key: 'k:' + k.id,
            p: rot ? mfRotP(P0, it.A, d, rot) : P0,
            sys: L.sys,
            d: 16,
            n: (MFC[k.k] || {}).n
          });
        }
        s += len;
        Pc = mfA(Pc, d, len);
      });
      place.E = Pc;
      place.d = d;
      return s;
    };
    const turns = ch => ch.some(k => (MFC[k.k] || {}).turn);
    // inlet
    const bend = rb * 3,
      tail = 24 + Math.max(0, +L.tail || 0),
      Tin = mfChainLen(L.inlet, rb, L.sys),
      hang = Math.max(0, ...L.inlet.map(mfHang)),
      up = [0, 0, -rv];
    let port, drop, riser, tailP, dd;
    if (ori === 'v') {
      drop = Math.max(40, mfNum(L.drop, 120));
      port = mfA(S, ax, -(tail + Tin + drop));
      const Q0 = mfA(port, ax, drop);
      riser = [port, Q0];
      place(L.inlet, Q0, ax, `${li}|in`, rb);
      tailP = turns(L.inlet) ? mfTailRoute(place.E, place.d, S, ax, bend) : [mfA(Q0, ax, Tin), S];
      dd = v3mul(ax, -1);
    } else if (o.inMode === 'axis') {
      // an angle group on the inlet is the corner itself: the riser ends at the nut, the arm leaves along the bar
      const g0 = L.inlet[0] && L.inlet[0].k === 'tgrp' ? mfGrpGeo(L.inlet[0], L.sys) : null;
      const Cn = mfA(S, ax, -(Tin + (g0 ? 0 : bend) + tail));
      drop = Math.max(bend + 40, mfNum(L.drop, Math.max(240, hang + 110)));
      port = [Cn[0], Cn[1], Cn[2] + rv * drop];
      const P0 = g0 ? Cn : mfA(Cn, ax, bend);
      riser = g0 ? [port, [Cn[0], Cn[1], Cn[2] + rv * g0.armZ]] : [port, Cn, P0];
      place(L.inlet, P0, ax, `${li}|in`, rb);
      tailP = turns(L.inlet) ? mfTailRoute(place.E, place.d, S, ax, bend) : [mfA(P0, ax, Tin), S];
      dd = [0, 0, rv];
    } else {
      const Cn = mfA(S, ax, -(bend + tail));
      drop = Math.max(40, mfNum(L.drop, 120));
      port = [Cn[0], Cn[1], Cn[2] + rv * (bend + Tin + drop)];
      const Q0 = mfA(port, up, drop);
      riser = [port, Q0];
      place(L.inlet, Q0, up, `${li}|in`, rb);
      tailP = turns(L.inlet) ? mfTailRoute(place.E, place.d, S, ax, bend) : [mfA(Q0, up, Tin), Cn, S];
      dd = [0, 0, rv];
    }
    items.push({
      addr: `${li}|riser`,
      grp: `${li}|riser`,
      kind: 'riser',
      li,
      sys: L.sys,
      pts: riser,
      port,
      drop,
      dd,
      r: rb,
      bend
    });
    items.push({ addr: `${li}|tail`, grp: `${li}|in`, kind: 'tail', li, sys: L.sys, pts: tailP, r: rb, bend });
    conns.push({
      key: 'in:' + L.id,
      p: port,
      sys: L.sys,
      d: L.dn === '1 1/4″' ? 40 : L.dn === '1″' ? 32 : 25,
      n: `ввод ${PSYS[L.sys].n} ${L.dn}`,
      port: true,
      inl: true
    });
    const pos = L.outs.map((_, k) => mfA(S, ax, mg + k * step));
    items.push({
      addr: `${li}|bar`,
      grp: `${li}|bar`,
      kind: 'bar',
      li,
      sys: L.sys,
      S,
      F,
      ax,
      C: C0,
      bw,
      y,
      z,
      cx,
      r: rb,
      ro,
      pos,
      od,
      mg,
      type: c.type,
      ori
    });
    place(L.end || [], F, ax, `${li}|end`, rb);
    const outs = L.outs.map((ob, k) => {
      const P = pos[k];
      let nt = 0;
      while (nt < ob.chain.length && (MFC[ob.chain[nt].k] || {}).top) nt++;
      const nd = v3mul(od, -1);
      let s = 0;
      ob.chain.slice(0, nt).forEach((q, i) => {
        const g = Math.max(0, +q.gap || 0);
        s += g;
        const len = mfLen(q, ro);
        items.push({
          addr: `${li}|o${k}|${i}`,
          grp: `${li}|o${k}`,
          kind: 'comp',
          top: true,
          k: q,
          A: mfA(P, nd, rb * 0.9 + s),
          d: nd,
          len,
          r: ro,
          li,
          sys: L.sys,
          gap: g,
          s
        });
        s += len;
      });
      const A = mfA(P, od, rb * 0.9 + 14);
      s = 0;
      ob.chain.slice(nt).forEach((q, j) => {
        const g = Math.max(0, +q.gap || 0);
        s += g;
        const len = mfLen(q, ro);
        items.push({
          addr: `${li}|o${k}|${nt + j}`,
          grp: `${li}|o${k}`,
          kind: 'comp',
          k: q,
          A: mfA(A, od, s),
          d: od,
          len,
          r: ro,
          li,
          sys: L.sys,
          gap: g,
          s
        });
        s += len;
      });
      const tl = Math.max(10, mfNum(ob.len, 28));
      // TECE ends: the euro-cone end of the pipe (Ø16 / Ø20), and the splitter of the outlet into two loops (two ends, two connection points)
      const cv = mfCovRec(L, ob),
        spl = ob.sp && cv && mfSplRec();
      const sd0 = norm3(cross3(od, ax));
      const sdv = Math.hypot(...sd0) > 0.5 ? sd0 : [0, 1, 0];
      const reach = spl ? mfSplReach(cv) : 0;
      const E0 = mfA(A, od, s + (spl ? reach + Math.max(10, tl - 12) : tl) + ext);
      const E = spl ? mfA(E0, sdv, -mfSplPitch() / 2) : E0,
        E2 = spl ? mfA(E0, sdv, mfSplPitch() / 2) : null;
      items.push({
        addr: `${li}|out${k}`,
        grp: `${li}|o${k}`,
        kind: 'out',
        li,
        sys: L.sys,
        P,
        A,
        od,
        top: mfA(A, od, s),
        E,
        E2,
        cv,
        sp: !!spl,
        sd: sdv,
        dpipe: ob.d,
        ext,
        r: ro,
        rb,
        ax
      });
      conns.push({
        key: 'out:' + L.id + ':' + ob.id,
        p: E,
        sys: L.sys,
        d: ob.d,
        n: `${PSYS[L.sys].n} вых. ${k + 1}${ob.to ? ': ' + ob.to : ''}${spl ? ' (контур 1)' : ''}`,
        port: true
      });
      if (spl)
        conns.push({
          key: 'out:' + L.id + ':' + ob.id + ':b',
          p: E2,
          sys: L.sys,
          d: ob.d,
          n: `${PSYS[L.sys].n} вых. ${k + 1}${ob.to ? ': ' + ob.to : ''} (контур 2)`,
          port: true
        });
      return { E, d: ob.d };
    });
    const ln = { L, li, ...o, ax, S, F, C: C0, cx, y, z, rb, ro, step, bw, port, drop, outs, ext };
    mfTurnLine(L, o, ln, items.slice(i0), conns.slice(c0), C0, ax);
    lines.push(ln);
  });
  // pipes drawn in the editor
  (c.pipes || []).forEach(p => {
    if (!p.pts || p.pts.length < 2) return;
    const cm = new Map(conns.map(q => [q.key, q.p]));
    const n = p.pts.length;
    const fix = (ref, i0, dir) => {
      const C = ref && cm.get(ref);
      if (!C) return;
      const O = p.pts.map(q => q.slice());
      let r = v3sub(C, O[i0]);
      if (Math.hypot(...r) < 0.05) return;
      let i = i0;
      // shift the attached end; each next segment absorbs the shift along its own axis, so the run stays orthogonal
      for (;;) {
        p.pts[i] = O[i].map((v, k) => Math.round((v + r[k]) * 10) / 10);
        const j = i + dir;
        if (j < 0 || j >= n) break;
        const ax = [0, 1, 2].find(k => Math.abs(O[j][k] - O[i][k]) > 0.5);
        if (ax == null) break;
        r = r.slice();
        r[ax] = 0;
        if (Math.hypot(...r) < 0.05) break;
        i = j;
      }
    };
    if (p.ra && !p.rb && !cm.has(p.rb)) {
      const C = cm.get(p.ra);
      if (C) {
        const dl = v3sub(C, p.pts[0]);
        if (Math.hypot(...dl) > 0.05) p.pts = p.pts.map(q => q.map((v, k) => Math.round((v + dl[k]) * 10) / 10));
      }
    } else if (p.rb && !p.ra) {
      const C = cm.get(p.rb);
      if (C) {
        const dl = v3sub(C, p.pts[n - 1]);
        if (Math.hypot(...dl) > 0.05) p.pts = p.pts.map(q => q.map((v, k) => Math.round((v + dl[k]) * 10) / 10));
      }
    } else {
      fix(p.ra, 0, 1);
      fix(p.rb, n - 1, -1);
    }
  });
  (c.pipes || []).forEach((p, i) => {
    if (!p.pts || p.pts.length < 2) return;
    items.push({
      addr: `p|${i}`,
      grp: `p|${i}`,
      kind: 'pipe',
      pi: i,
      pts: p.pts,
      d: +p.d || 20,
      sys: p.sys || 'hvs',
      r: (+p.d || 20) / 2
    });
  });
  let xMin = Infinity,
    xMax = -Infinity,
    zMin = Infinity,
    zMax = -Infinity,
    yMax = 0;
  const grow = (p, rr = 0) => {
    xMin = Math.min(xMin, p[0] - rr);
    xMax = Math.max(xMax, p[0] + rr);
    zMin = Math.min(zMin, p[2] - rr);
    zMax = Math.max(zMax, p[2] + rr);
    yMax = Math.max(yMax, p[1] + rr);
  };
  for (const it of items) {
    if (it.kind === 'comp') {
      grow(it.A, it.r + 25);
      grow(mfA(it.A, it.d, it.len), it.r + 25);
      const h = mfHang(it.k);
      if (h && Math.abs(it.d[2]) < 0.5) grow(mfA(it.A, [0, 0, -1], h + it.r));
      if (['gauge', 'thermo', 'reducer', 'flush', 'meter', 'sgroup', 'air', 'endgrp', 'evalve'].includes(it.k.k))
        grow(mfA(it.A, Math.abs(it.d[2]) < 0.5 ? [0, 0, 1] : [0, 1, 0], it.r + 95));
    } else if (it.kind === 'bar') {
      grow(it.S, it.r + 30);
      grow(it.F, it.r + 30);
    } else if (it.pts) it.pts.forEach(p => grow(p, it.r + 4));
    else if (it.kind === 'out') {
      grow(it.E, it.r);
      if (it.E2) grow(it.E2, it.r);
    }
    if (it.kind === 'wall') {
      grow([it.C[0], it.C[1], it.C[2] - it.H / 2], it.R);
      grow([it.C[0], it.C[1], it.C[2] + it.H / 2], it.R);
      (it.route || []).forEach(p => grow(p, 10));
    }
  }
  const ck = c.ctrl && c.ctrl.k && c.ctrl.k !== 'none' ? c.ctrl.k : null;
  if (ck) {
    const W = ck === 'leak' ? 170 : ck === 'wc' ? 260 : 300,
      H = ck === 'leak' ? 120 : 90,
      D = 55;
    const wy = Math.max(0, mfNum(c.ctrl.wy, 0));
    const C = [
      mfNum(c.ctrl.wx, (isFinite(xMax) ? xMax : 0) + 90 + W / 2),
      wy + D / 2,
      mfNum(c.ctrl.wz, (isFinite(zMax) ? zMax : c.z) - H / 2)
    ];
    items.push({ addr: 'ctrl', grp: 'ctrl', kind: 'ctrl', k: c.ctrl, ck, C, W, H, D, wy, R: W / 2 });
    xMax = Math.max(xMax, C[0] + W / 2);
    xMin = Math.min(xMin, C[0] - W / 2);
    zMax = Math.max(zMax, C[2] + H / 2);
    zMin = Math.min(zMin, C[2] - H / 2);
    yMax = Math.max(yMax, C[1] + D / 2);
  }
  return { c, lines, items, conns, xMin, xMax, zMin, zMax, yMax };
}
/** A plate on the wall (y 0..t): half-sizes a along u (a direction in the wall plane) and b across it. */
function mfPlate(mb, B, u, a, b, t, col) {
  const v = [-u[2], 0, u[0]];
  const q = [
    [-a, -b],
    [a, -b],
    [a, b],
    [-a, b]
  ].map(([i, j]) => [B[0] + u[0] * i + v[0] * j, B[2] + u[2] * i + v[2] * j]);
  // wound counter-clockwise seen from the room (+Y): in (−x, z)
  let ar = 0;
  for (let i = 0; i < 4; i++) {
    const p = q[i],
      n = q[(i + 1) % 4];
    ar += -p[0] * n[1] - -n[0] * p[1];
  }
  if (ar < 0) q.reverse();
  const V = [...q.map(([x, z]) => [x, 0, z]), ...q.map(([x, z]) => [x, t, z])];
  for (const f of [
    [0, 2, 1],
    [0, 3, 2],
    [4, 5, 6],
    [4, 6, 7],
    [0, 1, 5],
    [0, 5, 4],
    [1, 2, 6],
    [1, 6, 5],
    [2, 3, 7],
    [2, 7, 6],
    [3, 0, 4],
    [3, 4, 7]
  ])
    mb.tri3(col, V[f[0]], V[f[1]], V[f[2]]);
}
/** Angles of a collector: ang — turn in the wall plane (about the wall normal, through the bar centre), 45° steps;
 *  tilt — the outlets turned away from the wall about the bar axis (0 — in the wall plane, 90 — straight out). */
const mfAng = L => (((Math.round((+L.ang || 0) / 45) * 45) % 360) + 360) % 360;
const mfTilt = L => Math.max(0, Math.min(90, Math.round((+L.tilt || 0) / 45) * 45));
// point / vector fields of the layout items that turn with the collector
const MF_PTS = ['A', 'C', 'S', 'F', 'P', 'E', 'E2', 'top', 'port', 'N', 'p', 'corner', 'B'],
  MF_VEC = ['d', 'ax', 'od', 'dd', 'd2', 'up', 'sd'],
  MF_ARR = ['pos', 'pts', 'route'];
function mfTurnLine(L, o, ln, its, cs, C0, ax) {
  const ang = mfAng(L) * D2R,
    tilt = o.od === 'front' ? 0 : mfTilt(L) * D2R;
  if (!ang && !tilt) return;
  // the outlets first: about the bar axis through their point on the bar, towards the room (+Y)
  if (tilt) {
    const od0 = MF_OD[o.od];
    const cr = cross3(ax, od0);
    const sg = cr[1] >= 0 ? 1 : -1;
    const done = new Set();
    const turnOut = (obj, P) => {
      if (!obj || done.has(obj)) return;
      done.add(obj);
      for (const f of MF_PTS) if (Array.isArray(obj[f]) && f !== 'P') obj[f] = mfRotP(obj[f], P, ax, sg * tilt);
      for (const f of ['d', 'od', 'sd']) if (Array.isArray(obj[f])) obj[f] = mfRotP(obj[f], [0, 0, 0], ax, sg * tilt);
    };
    for (const it of its)
      if (it.kind === 'out') {
        const g = `${it.li}|o${it.addr.split('|')[1].slice(3)}`;
        const P = it.P;
        for (const q of its) if (q.kind === 'comp' && q.grp === g) turnOut(q, P);
        const E0 = it.E,
          F0 = it.E2;
        turnOut(it, P);
        for (const q of cs) {
          if (q.p === E0) q.p = it.E;
          else if (F0 && q.p === F0) q.p = it.E2;
        }
      }
    const bar = its.find(q => q.kind === 'bar');
    if (bar) bar.od = mfRotP(od0, [0, 0, 0], ax, sg * tilt);
  }
  if (!ang) return;
  const Y = [0, 1, 0],
    O = [0, 0, 0];
  const memo = new Map();
  const tp = v => {
    if (!memo.has(v)) memo.set(v, mfRotP(v, C0, Y, ang));
    return memo.get(v);
  };
  const tv = v => {
    if (!memo.has(v)) memo.set(v, mfRotP(v, O, Y, ang));
    return memo.get(v);
  };
  const turn = obj => {
    for (const f of MF_PTS) if (Array.isArray(obj[f]) && typeof obj[f][0] === 'number') obj[f] = tp(obj[f]);
    for (const f of MF_VEC) if (Array.isArray(obj[f]) && typeof obj[f][0] === 'number') obj[f] = tv(obj[f]);
    for (const f of MF_ARR) if (Array.isArray(obj[f])) obj[f] = obj[f].map(tp);
  };
  for (const it of its) if (it.kind !== 'wall') turn(it);
  // a wall device keeps its own place on the wall; its connection follows the turned tee
  for (const it of its) if (it.kind === 'wall') Object.assign(it, mfWallItem(it.tee, L, ln.y));
  for (const q of cs) q.p = tp(q.p);
  turn(ln);
  ln.ang = ang;
}
// a wall-hung device: own position on the wall, bracket, connection pipe from the tee in the chain
export function mfWallItem(it, L, yLine) {
  const k = it.k;
  const [R, H] = mfTankR(k);
  const T = mfA(it.A, it.d, it.len / 2);
  const wy = Math.max(5, mfNum(k.wy, 15));
  const cx = mfNum(k.wx, T[0] + (Math.abs(it.d[0]) > 0.5 ? 0 : (T[0] >= 0 ? 1 : -1) * (R + 110))),
    cz = mfNum(k.wz, T[2] - (Math.abs(it.d[2]) > 0.5 ? 0 : it.r + 140 + H / 2)),
    C = [cx, wy + R, cz];
  const up = k.nip !== 'down';
  const N = [cx, wy + R, cz + (up ? H / 2 + 22 : -H / 2 - 22)];
  const A = T;
  const pts = [A];
  const add_ = p => {
    const l = pts[pts.length - 1];
    if (Math.hypot(p[0] - l[0], p[1] - l[1], p[2] - l[2]) > 1) pts.push(p);
  };
  const zMid = up ? Math.max(N[2] + 40, Math.min(A[2], N[2] + 40)) : Math.min(N[2] - 40, A[2]);
  add_([A[0], A[1] + it.r + 30, A[2]]);
  add_([A[0], A[1] + it.r + 30, zMid]);
  add_([N[0], A[1] + it.r + 30, zMid]);
  add_([N[0], N[1], zMid]);
  add_(N);
  return {
    addr: `${it.addr}|w`,
    grp: it.grp,
    kind: 'wall',
    k,
    li: it.li,
    sys: it.sys,
    C,
    R,
    H,
    wy,
    N,
    up,
    route: pts,
    r: 8,
    tee: it
  };
}
function mfPorts(e) {
  if (e.cfg && e.cfg.v === 2) return mpExtPorts(e);
  const g = mfLay(e);
  const P_ = [];
  const pe = [];
  for (const p of g.items)
    if (p.kind === 'pipe') pe.push({ p: p.pts[0], it: p }, { p: p.pts[p.pts.length - 1], it: p });
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 8;
  for (const q of g.conns)
    if (q.port && !pe.some(x => near(x.p, q.p))) P_.push({ s: q.sys, d: q.d, x: q.p[0], y: q.p[1], z: q.p[2], n: q.n });
  for (const x of pe) {
    if (g.conns.some(q => near(q.p, x.p))) continue;
    if (pe.some(y => y !== x && y.it !== x.it && near(y.p, x.p))) continue;
    if (g.items.some(i => i.kind === 'pipe' && i !== x.it && i.pts.slice(1, -1).some(v => near(v, x.p)))) continue;
    P_.push({
      s: x.it.sys,
      d: x.it.d,
      x: x.p[0],
      y: x.p[1],
      z: x.p[2],
      n: `труба узла ${PSYS[x.it.sys].n} Ø${x.it.d}`
    });
  }
  return P_;
}
/** An expansion vessel of the free assembly: the body about its axis it.ax, the connection nipple on the side it.nd, the wall bracket when it.brk. */
function mfBuildVessel(mb, it, w) {
  const { BR, BRD, DK } = MFK;
  const k = it.k,
    { C, R, H, ax, nd } = it;
  mb.smooth(true);
  w.tag(`Бак расширительный ${k.vol || 12} л`);
  mfRev(
    w,
    mfA(C, ax, -H / 2),
    ax,
    [
      [0, 0.1],
      [6, R * 0.45],
      [18, R * 0.82],
      [40, R],
      [H - 40, R],
      [H - 18, R * 0.82],
      [H - 6, R * 0.45],
      [H, 0.1]
    ],
    (MFC.tank || {}).col || '#c94b4b',
    36
  );
  w.tag('Патрубок бака');
  mfRev(
    w,
    mfA(C, nd, H / 2 - 4),
    nd,
    [
      [0, 12],
      [16, 12]
    ],
    BR,
    16
  );
  mfRev(
    w,
    mfA(C, nd, H / 2 + 8),
    nd,
    [
      [0, 15 / 0.866],
      [12, 15 / 0.866]
    ],
    BRD,
    6
  );
  w.tag('Ниппель подкачки');
  mfRev(
    w,
    mfA(C, nd, -H / 2),
    v3mul(nd, -1),
    [
      [0, 7],
      [14, 7]
    ],
    DK,
    10
  );
  if (it.brk) {
    w.tag('Кронштейн бака');
    mb.box(C[0] - 40, 0, C[2] - 60, C[0] + 40, 4, C[2] + 60, '#5a626b');
    mfRev(
      w,
      [C[0], 4, C[2] + H * 0.18],
      [0, 1, 0],
      [
        [0, 9],
        [Math.max(2, C[1] - R - 4), 9]
      ],
      '#6c747d',
      12
    );
    mfRev(
      w,
      [C[0], C[1], C[2] + H * 0.18 - 14],
      [0, 0, 1],
      [
        [0, R + 3],
        [28, R + 3]
      ],
      DK,
      40
    );
  }
  mb.smooth(false);
}
export function mfBuild(mb, e, opt) {
  opt = opt || {};
  const g = mfLay(e),
    c = g.c,
    { BR, BRD, NI, DK, WH } = MFK;
  const T = (n, a) => mb.tag(opt.ids ? `${n}@${a}` : n);
  const W = a => (opt.ids ? Object.assign(Object.create(mb), { tag: t => mb.tag(`${t}@${a}`) }) : mb);
  for (const it of g.items) {
    const s = PSYS[it.sys] || PSYS.hvs,
      sc = s.col,
      hot = mfHot(it.sys);
    if (it.kind === 'comp') {
      T((MFC[it.k.k] || { n: it.k.k }).n, it.addr);
      if (it.gap > 0) {
        mb.smooth(true);
        mfRev(
          mb,
          mfA(it.A, it.d, -it.gap - 2),
          it.d,
          [
            [0, it.r],
            [it.gap + 4, it.r]
          ],
          BR,
          18
        );
        mb.smooth(false);
      }
      const rot = (((+it.k.rot || 0) % 360) + 360) % 360;
      const tgt = rot ? MB((x, y, z) => mfRotP([x, y, z], it.A, it.d, rot * D2R)) : mb;
      const W2 = a => (opt.ids ? Object.assign(Object.create(tgt), { tag: t => tgt.tag(`${t}@${a}`) }) : tgt);
      if (it.wall) {
        const w = W2(it.addr);
        w.tag('Тройник подключения бака');
        mfPart(w, { ...it, k: { k: 'tee' } }, hot);
      } else mfPart(W2(it.addr), it, hot);
      if (rot) mfMerge(mb, tgt);
    } else if (it.kind === 'tail') {
      T('Ниппель', it.addr);
      mb.smooth(true);
      if (it.pts.length > 2) sanPipe(mb, it.pts, it.r, BR, it.bend, 18);
      else
        mfRev(
          mb,
          mfA(it.pts[0], norm3(v3sub(it.pts[1], it.pts[0])), -2),
          norm3(v3sub(it.pts[1], it.pts[0])),
          [
            [0, it.r],
            [Math.hypot(...v3sub(it.pts[1], it.pts[0])) + 4, it.r]
          ],
          BR,
          18
        );
      mb.smooth(false);
    } else if (it.kind === 'riser') {
      T(`Ввод ${s.n}`, it.addr);
      mb.smooth(true);
      const r = it.r + 3;
      if (it.pts.length > 2) sanPipe(mb, it.pts, r, sc, it.bend, 20);
      else {
        const d = norm3(v3sub(it.pts[1], it.pts[0]));
        mfRev(
          mb,
          it.pts[0],
          d,
          [
            [0, r],
            [Math.hypot(...v3sub(it.pts[1], it.pts[0])) + 2, r]
          ],
          sc,
          20
        );
      }
      const d0 = norm3(v3sub(it.pts[1], it.pts[0]));
      mb.tag(opt.ids ? `Маркировка ${s.n}@${it.addr}` : `Маркировка ${s.n}`);
      mfRev(
        mb,
        mfA(it.pts[0], d0, 20),
        d0,
        [
          [0, r + 1.5],
          [24, r + 1.5]
        ],
        '#ffffff',
        20
      );
      mb.smooth(false);
    } else if (it.kind === 'bar') {
      const r = it.r + 4,
        ax = it.ax;
      T(`Коллектор ${s.n} ${it.dn || c.lines[it.li].dn} на ${it.pos.length} вых.`, it.addr);
      mb.smooth(true);
      const col = it.type === 'ufh' ? NI : BR;
      const hx = (r + 3) / 0.866;
      mfRev(
        mb,
        it.S,
        ax,
        [
          [0, hx],
          [16, hx]
        ],
        BRD,
        6
      );
      mfRev(
        mb,
        mfA(it.S, ax, 16),
        ax,
        [
          [0, r],
          [it.bw - 32, r]
        ],
        col,
        28
      );
      mfRev(
        mb,
        mfA(it.F, ax, -16),
        ax,
        [
          [0, hx],
          [16, hx]
        ],
        BRD,
        6
      );
      mfRev(
        mb,
        mfA(it.S, ax, 20),
        ax,
        [
          [0, r + 1],
          [14, r + 1]
        ],
        sc,
        28
      );
      for (const P of it.pos) {
        mfRev(
          mb,
          mfA(P, it.od, r - 2),
          it.od,
          [
            [0, it.ro + 2],
            [6, it.ro + 2]
          ],
          col,
          20
        );
        mfRev(
          mb,
          mfA(P, it.od, r + 4),
          it.od,
          [
            [0, (it.ro + 5) / 0.866],
            [10, (it.ro + 5) / 0.866]
          ],
          BRD,
          6
        );
      }
      T('Кронштейн', it.addr);
      const wn = [0, -1, 0];
      for (const t of it.brk === false ? [] : [it.mg * 0.45, it.bw - it.mg * 0.45]) {
        const B = mfA(it.S, ax, t);
        // the plate on the wall, across the bar (the bar may be turned in the wall plane)
        mfPlate(mb, B, ax, 14, r + 28, 4, '#5a626b');
        mfRev(
          mb,
          [B[0], 4, B[2]],
          [0, 1, 0],
          [
            [0, 6],
            [Math.max(4, it.y - r - 8), 6]
          ],
          '#6c747d',
          12
        );
        mfRev(
          mb,
          mfA(B, ax, -8),
          ax,
          [
            [0, r + 5],
            [16, r + 5]
          ],
          DK,
          24
        );
      }
      mb.smooth(false);
    } else if (it.kind === 'out') {
      T('Выход', it.addr);
      mb.smooth(true);
      const od = it.od;
      // TECE end models replace the procedural nut and stub of the outlet; the pipe goes from them to the connection point(s)
      if ((it.cv || it.sp) && mfPutEnds(mb, it, sc)) {
        mb.smooth(false);
        continue;
      }
      mfRev(
        mb,
        mfA(it.top, od, -1),
        od,
        [
          [0, it.r - 1],
          [18, it.r - 1]
        ],
        BR,
        18
      );
      mfRev(
        mb,
        mfA(it.top, od, 16),
        od,
        [
          [0, (it.r + 4) / 0.866],
          [12, (it.r + 4) / 0.866]
        ],
        BRD,
        6
      );
      const Lx = Math.hypot(...v3sub(it.E, it.top)) - 27;
      if (Lx > 1) {
        mb.tag(opt.ids ? `Труба выхода@${it.addr}` : 'Труба выхода');
        mfRev(
          mb,
          mfA(it.top, od, 27),
          od,
          [
            [0, 8],
            [Lx, 8]
          ],
          sc,
          16
        );
      }
      mb.smooth(false);
    } else if (it.kind === 'vessel') {
      mfBuildVessel(mb, it, W(it.addr));
    } else if (it.kind === 'trec') {
      mfPutRec(mb, it, opt.ids);
    } else if (it.kind === 'tmod') {
      mfPutMod(mb, it, opt.ids);
    } else if (it.kind === 'cab') {
      if (!opt.nocab) mfPutCabPart(mb, it, opt.ids);
    } else if (it.kind === 'wall') {
      const k = it.k,
        w = W(it.addr);
      mb.smooth(true);
      w.tag(`Бак расширительный ${k.vol || 12} л (на стене)`);
      const { C, R, H } = it;
      mfRev(
        w,
        [C[0], C[1], C[2] - H / 2],
        [0, 0, 1],
        [
          [0, 0.1],
          [6, R * 0.45],
          [18, R * 0.82],
          [40, R],
          [H - 40, R],
          [H - 18, R * 0.82],
          [H - 6, R * 0.45],
          [H, 0.1]
        ],
        (MFC.tank || {}).col || '#c94b4b',
        36
      );
      w.tag('Патрубок бака');
      const nd = it.up ? [0, 0, 1] : [0, 0, -1];
      mfRev(
        w,
        mfA(C, nd, H / 2 - 4),
        nd,
        [
          [0, 12],
          [16, 12]
        ],
        BR,
        16
      );
      mfRev(
        w,
        mfA(C, nd, H / 2 + 8),
        nd,
        [
          [0, 15 / 0.866],
          [12, 15 / 0.866]
        ],
        BRD,
        6
      );
      w.tag('Ниппель подкачки');
      mfRev(
        w,
        mfA(C, nd, -H / 2),
        v3mul(nd, -1),
        [
          [0, 7],
          [14, 7]
        ],
        DK,
        10
      );
      w.tag('Кронштейн бака');
      mb.box(C[0] - 40, 0, C[2] - 60, C[0] + 40, 4, C[2] + 60, '#5a626b');
      mfRev(
        w,
        [C[0], 4, C[2] + H * 0.18],
        [0, 1, 0],
        [
          [0, 9],
          [it.wy - 4, 9]
        ],
        '#6c747d',
        12
      );
      mfRev(
        w,
        [C[0], C[1], C[2] + H * 0.18 - 14],
        [0, 0, 1],
        [
          [0, R + 3],
          [28, R + 3]
        ],
        DK,
        40
      );
      w.tag(`Подводка бака ${PSYS[it.sys].n}`);
      sanPipe(w, it.route, it.r, '#9aa3ad', 30, 14);
      mb.smooth(false);
    } else if (it.kind === 'pipe') {
      T(`Труба ${s.n} Ø${it.d}`, it.addr);
      mb.smooth(true);
      const pts = it.pts;
      if (pts.length > 2) sanPipe(mb, pts, it.r, sc, Math.max(25, it.d * 1.5), 16);
      else {
        const d = norm3(v3sub(pts[1], pts[0]));
        mfRev(
          mb,
          pts[0],
          d,
          [
            [0, it.r],
            [Math.hypot(...v3sub(pts[1], pts[0])), it.r]
          ],
          sc,
          16
        );
      }
      mb.smooth(false);
    }
  }
  for (const it of g.items)
    if (it.kind === 'ctrl') {
      const w = W('ctrl'),
        { C, W: Wd, H, D } = it;
      w.tag(MFCTRL[it.ck]);
      mb.box(C[0] - Wd / 2, C[1] - D / 2, C[2] - H / 2, C[0] + Wd / 2, C[1] + D / 2, C[2] + H / 2, '#eef0f2');
      w.tag('Панель контроллера');
      mb.box(
        C[0] - Wd / 2 + 10,
        C[1] + D / 2,
        C[2] - H / 2 + 10,
        C[0] + Wd / 2 - 10,
        C[1] + D / 2 + 2,
        C[2] + H / 2 - 30,
        '#2b2f35'
      );
      const n =
        it.ck === 'leak'
          ? 4
          : Math.min(
              10,
              Math.max(
                2,
                g.outAvg != null
                  ? g.outAvg
                  : c.lines.reduce((a, L) => a + L.outs.length, 0) / Math.max(1, c.lines.length)
              )
            );
      for (let i = 0; i < n; i++) {
        const x = C[0] - Wd / 2 + 24 + i * ((Wd - 48) / Math.max(1, n - 1));
        mb.box(
          x - 4,
          C[1] + D / 2 + 2,
          C[2] + H / 2 - 22,
          x + 4,
          C[1] + D / 2 + 4,
          C[2] + H / 2 - 14,
          i % 3 ? '#3ec46d' : '#f0b45e'
        );
      }
      w.tag('Кабель питания');
      mfRev(
        w,
        [C[0] + Wd / 2 - 20, C[1], C[2] - H / 2],
        [0, 0, -1],
        [
          [0, 4],
          [60, 4]
        ],
        '#2b2f35',
        8
      );
    }
  if (c.cab === 'cab' && !opt.nocab) {
    const x0 = g.xMin - 60,
      x1 = g.xMax + 60;
    mb.tag('Шкаф коллекторный');
    // the TECE cabinet model around the node; the translucent box only while the model is loading or when there is none
    if (!mfPutCab(mb, g, c)) mb.box(x0, 0, g.zMin - 60, x1, g.yMax + 60, g.zMax + 80, '#d7dbe0', 0.16);
  }
}
function mfPlan(e) {
  const g = mfLay(e);
  const x0 = g.xMin - 40,
    x1 = g.xMax + 40;
  return [
    {
      poly: [
        [x0, 0],
        [x1, 0],
        [x1, g.yMax + 40],
        [x0, g.yMax + 40]
      ]
    },
    ...g.lines.map(l => ({
      poly: [
        [l.S[0], l.y],
        [l.F[0], l.y]
      ],
      open: true
    }))
  ];
}
export function mfPipeLen(p) {
  let L = 0,
    el = 0;
  for (let i = 1; i < p.pts.length; i++) L += Math.hypot(...v3sub(p.pts[i], p.pts[i - 1]));
  for (let i = 1; i < p.pts.length - 1; i++) {
    const a = norm3(v3sub(p.pts[i], p.pts[i - 1])),
      b = norm3(v3sub(p.pts[i + 1], p.pts[i]));
    if (v3dot(a, b) < 0.99) el++;
  }
  return { L, el };
}

export function mfBoxes(e) {
  const mb = MB();
  mfBuild(mb, e, { ids: true });
  const B = new Map();
  for (const m of mb.meshes()) {
    const a = (m.tag || '').split('@')[1];
    if (!a) continue;
    const p = m.pos;
    let b = B.get(a);
    if (!b) B.set(a, (b = { a, mn: [1e9, 1e9, 1e9], mx: [-1e9, -1e9, -1e9], n: (m.tag || '').split('@')[0] }));
    for (let i = 0; i < p.length; i += 3)
      for (let j = 0; j < 3; j++) {
        if (p[i + j] < b.mn[j]) b.mn[j] = p[i + j];
        if (p[i + j] > b.mx[j]) b.mx[j] = p[i + j];
      }
  }
  return [...B.values()];
}
/* The clash check builds the node's 3D (50–100 ms on a big node), and the project checks ask for it after every edit
   of anything. The node's geometry depends only on its own record, so the answer is kept per node and reused
   until the record changes (any field: position, lines, outlets, fittings). */
const mfClashMemo = new WeakMap();
export function mfClash(e) {
  mfCfg(e);
  const sig = JSON.stringify(e);
  const m = mfClashMemo.get(e);
  if (m && m.sig === sig) return m.out.slice();
  const out = e.cfg.v === 2 ? mpClash(e) : mfClash0(e);
  mfClashMemo.set(e, { sig, out });
  return out.slice();
}
function mfClash0(e) {
  const g = mfLay(e),
    bx = mfBoxes(e),
    out = [];
  const grp = a => {
    const s = a.split('|');
    return s[1] === 'bar' || s[1] === 'riser' || s[1] === 'tail'
      ? s[0] + '|' + s[1]
      : /^out\d+$/.test(s[1])
        ? s[0] + '|o' + s[1].slice(3)
        : s[0] + '|' + s[1];
  };
  const it = new Map(g.items.map(i => [i.addr, i]));
  for (let i = bx.length - 1; i >= 0; i--) if (bx[i].a.startsWith('p|')) bx.splice(i, 1);
  for (const b of bx)
    if (b.mn[1] < -1 && !/Кронштейн/.test(b.n))
      out.push({
        a: b.a,
        b: null,
        msg: `${b.n} заходит в стену на ${Math.round(-b.mn[1])} мм — увеличьте отступ от стены`
      });
  for (let i = 0; i < bx.length; i++)
    for (let j = i + 1; j < bx.length; j++) {
      const A = bx[i],
        B = bx[j];
      const ga = grp(A.a),
        gb = grp(B.a);
      if (ga === gb) continue;
      const la = ga.split('|')[0],
        lb = gb.split('|')[0];
      if (
        la === lb &&
        (ga.endsWith('|bar') ||
          gb.endsWith('|bar') ||
          (ga.endsWith('|riser') && gb.endsWith('|in')) ||
          (gb.endsWith('|riser') && ga.endsWith('|in')) ||
          (ga.endsWith('|in') && gb.endsWith('|tail')) ||
          (gb.endsWith('|in') && ga.endsWith('|tail')) ||
          (ga.endsWith('|riser') && gb.endsWith('|tail')) ||
          (gb.endsWith('|riser') && ga.endsWith('|tail')))
      )
        continue;
      const tol = 2;
      let ov = true;
      for (let k = 0; k < 3; k++)
        if (A.mx[k] - tol <= B.mn[k] || B.mx[k] - tol <= A.mn[k]) {
          ov = false;
          break;
        }
      if (ov) {
        const dpt = Math.min(...[0, 1, 2].map(k => Math.min(A.mx[k], B.mx[k]) - Math.max(A.mn[k], B.mn[k])));
        if (dpt > 3) out.push({ a: A.a, b: B.a, msg: `Пересечение: ${A.n} и ${B.n} (≈${Math.round(dpt)} мм)` });
      }
    }
  return out;
}

// bill of materials
export function mfItems(e) {
  if (e.cfg && e.cfg.v === 2) return mpSpec(e);
  const c = mfCfg(e),
    m = new Map();
  const add = (n, q = 1) => m.set(n, (m.get(n) || 0) + q);
  const nm = (k, dn) => {
    const M = MFC[k.k] || { n: k.k };
    return `${M.n}${dn ? ' ' + dn : ''}${k.k === 'tank' ? ` ${k.vol || 12} л` : ''}${(k.k === 'tvalve' || k.k === 'tvbal') && k.servo ? ` + привод M30×1,5 ${k.volt || 230} В ${k.nc || 'NC'}` : ''}`;
  };
  const tece = (r, q = 1) => add(`${r.name}, арт. TECE ${r.art}`, q);
  const grp = new Map();
  for (const L of c.lines) {
    add(
      `Коллектор ${PSYS[L.sys].n} ${L.dn} на ${L.outs.length} выходов ${L.out}${c.type === 'ufh' ? ' (гребёнка ТП)' : ''}`
    );
    for (const k of L.inlet)
      if (k.k === 'tgrp' && mfGrpRec(k)) grp.set(mfGrpRec(k), (grp.get(mfGrpRec(k)) || 0) + 1);
      else add(nm(k, L.dn));
    for (const k of L.end || []) add(nm(k, L.dn));
    for (const o of L.outs) {
      const cv = mfCovRec(L, o),
        sp = o.sp && cv && mfSplRec();
      if (sp) tece(sp);
      for (const k of o.chain)
        if (k.k === 'adapter' && cv) tece(cv, sp ? 2 : 1);
        else add(nm(k, L.out));
    }
    add('Кронштейн крепления коллектора', 2);
  }
  for (const L of c.lines)
    for (const ch of [L.inlet, L.end || [], ...L.outs.map(o => o.chain)])
      for (const k of ch)
        if (mfIsWall(k)) {
          add('Кронштейн настенный для бака');
          add('Тройник подключения бака ' + L.dn);
          add('Подводка бака (гибкая / труба), по месту');
        }
  {
    const P_ = new Map();
    for (const p of c.pipes || []) {
      const q = mfPipeLen(p);
      const key = `${PSYS[p.sys || 'hvs'].n} Ø${p.d}`;
      const r = P_.get(key) || { L: 0, el: 0 };
      r.L += q.L;
      r.el += q.el;
      P_.set(key, r);
    }
    for (const [k, v] of P_) {
      add(`Труба в узле ${k}, м`, Math.round(v.L / 100) / 10);
      if (v.el) add(`Отвод / угольник 90° в узле ${k.split(' ')[1]}`, v.el);
    }
  }
  {
    const ck = c.ctrl && c.ctrl.k && c.ctrl.k !== 'none' ? c.ctrl.k : null;
    if (ck) {
      add(MFCTRL[ck] + (ck === 'smart' || ck === 'wc' ? `, выходы под приводы ${c.ctrl.volt || 230} В` : ''));
      if (ck === 'leak') add('Датчик протечки воды (проводной)', 3);
      if ((ck === 'smart' || ck === 'wc') && (c.ctrl.volt || '230') === '24')
        add('Трансформатор 230/24 В (если не встроен в контроллер)');
    }
  }
  // a connection group is a pair of valves (the supply and the return line): one set per two valves
  for (const [r, n] of grp) tece(r, Math.ceil(n / 2));
  if (c.cab === 'cab') {
    const f = mfCabFit(mfLay(e));
    if (f) tece(f.rec);
    else add('Шкаф коллекторный (подбор по габаритам узла)');
  }
  return [...m];
}
FIXK.manifold = {
  n: 'Коллекторный узел',
  cat: 1,
  cfg: () => mfDefault('water', 'plumber'),
  ports: mfPorts,
  plan: mfPlan,
  build: mfBuild,
  k3: () => mfModelsKey(),
  panel: e => {
    const c = mfCfg(e);
    if (c.v === 2) return mpPanel(e);
    return [
      ['Тип узла', esc(MFT[c.type]), 'r'],
      ['Краны', c.mode === 'owner' ? 'удобные владельцу (флажки, электрокраны)' : 'сантехнические', 'r'],
      ['Исполнение', esc(MFP[c.type][mfPresetOf(c)].n), 'r'],
      ['Питание', mfPowerHTML(e), 'r'],
      ['Высота верхнего коллектора', 'cfg.z', 'n'],
      ['Отступ от стены', 'cfg.dy', 'n'],
      [
        'Шкаф',
        'cfg.cab',
        's',
        [
          ['none', 'без шкафа'],
          ['cab', 'в коллекторном шкафу']
        ]
      ],
      [
        'Дверца шкафа',
        'cfg.door',
        's',
        [
          ['open', 'снята (виден узел)'],
          ['closed', 'закрыта']
        ]
      ],
      ['Выходов', c.lines.map(L => `${PSYS[L.sys].n}: ${L.outs.length}`).join(' · '), 'r'],
      ['', '<button class="btn pri" data-mfopen="1">Конструктор коллектора…</button>', 'r'],
      [
        '',
        '<div class="btnrow"><button class="btn" data-mfsheet="asm" title="Выходная графика узла на лист: изометрия с позициями">На лист: сборка</button><button class="btn" data-mfsheet="exp" title="Счётчики, краны защиты и контроллер вынесены в сторону">С выносом</button></div>',
        'r'
      ]
    ];
  },
  info: e => [
    'Состав узла',
    `${mfItems(e).reduce((a, x) => a + x[1], 0)} поз.`,
    sanInfoHTML(
      mfItems(e).map(([n, q]) => [mpNoArt(n), q + ' шт']),
      [],
      'Габариты арматуры в 3D ориентировочные; точный подбор — по паспортам выбранных производителей.'
    )
  ],
  spec: e => mfItems(e).map(([n, q]) => ['mf:' + n, n, q, 'шт'])
};
/* ---- constructor UI (MEP dialog, tab «Коллектор») ---- */
export function mfNodes() {
  return S.ents.filter(x => x.type === 'fix' && x.kind === 'manifold');
}
function mfChain(c, addr) {
  const [li, ck] = addr;
  const L = c.lines[li];
  if (!L) return null;
  if (ck === 'in') return L.inlet;
  if (ck === 'end') return (L.end = L.end || []);
  const o = L.outs[+ck.slice(1)];
  return o ? o.chain : null;
}
export function mfSvg(e) {
  if (e.cfg && e.cfg.v === 2) return mpSvg(e);
  const c = mfCfg(e);
  const SC = 0.42;
  const n = Math.max(...c.lines.map(L => L.outs.length), 1);
  const colW = 64;
  let x0 = 40,
    y = 30;
  let h = '';
  const rows = [];
  c.lines.forEach((L, li) => {
    const s = PSYS[L.sys] || PSYS.hvs;
    const inW = L.inlet.length * 64 + 20;
    const barX = x0 + inW,
      barW = Math.max(1, L.outs.length) * colW + 40;
    const yb = y + 18;
    h += `<text x="${x0}" y="${y}" fill="${esc(s.col)}" font-size="12" font-weight="600">${esc(s.n)} · ${esc(s.full)} · ${L.dn}</text>`;
    // inlet chain (left → bar)
    h += `<line x1="${x0}" y1="${yb + 22}" x2="${barX}" y2="${yb + 22}" stroke="${esc(s.col)}" stroke-width="5"/>`;
    L.inlet.forEach((k, i) => {
      const M = MFC[k.k] || { n: k.k, col: '#999' };
      const x = x0 + 8 + i * 64,
        sel = manifoldState.MFSEL === `${li}|in|${i}`;
      h += `<g data-ci="${li}|in|${i}" style="cursor:grab"><rect x="${x}" y="${yb + 6}" width="56" height="32" rx="5" fill="${M.friendly ? '#2c4a3a' : '#23282f'}" stroke="${sel ? '#f0b45e' : M.col}" stroke-width="${sel ? 2.5 : 1.2}"/><text x="${x + 28}" y="${yb + 18}" fill="#e6e9ee" font-size="8.5" text-anchor="middle">${esc(M.n.split(' ')[0])}</text><text x="${x + 28}" y="${yb + 30}" fill="#9aa3ad" font-size="7.5" text-anchor="middle">${esc(M.n.split(' ').slice(1, 3).join(' ').slice(0, 14))}</text></g>`;
    });
    h += `<rect data-slot="${li}|in|end" x="${x0 + 8 + L.inlet.length * 64}" y="${yb + 6}" width="10" height="32" fill="transparent"/>`;
    // bar
    h += `<rect x="${barX}" y="${yb + 14}" width="${barW}" height="16" rx="4" fill="${c.type === 'ufh' ? '#9aa3ad' : '#b8902f'}"/><rect x="${barX}" y="${yb + 14}" width="14" height="16" fill="${esc(s.col)}"/>`;
    // end items
    (L.end || []).forEach((k, i) => {
      const M = MFC[k.k] || { n: k.k, col: '#999' };
      const x = barX + barW + 4 + i * 44,
        sel = manifoldState.MFSEL === `${li}|end|${i}`;
      h += `<g data-ci="${li}|end|${i}" style="cursor:grab"><rect x="${x}" y="${yb + 8}" width="40" height="28" rx="5" fill="#23282f" stroke="${sel ? '#f0b45e' : M.col}" stroke-width="${sel ? 2.5 : 1.2}"/><text x="${x + 20}" y="${yb + 25}" fill="#e6e9ee" font-size="8" text-anchor="middle">${esc(M.n.split(' ')[0])}</text></g>`;
    });
    // outlets
    let maxD = 0;
    L.outs.forEach((o, oi) => {
      const x = barX + 30 + oi * colW;
      h += `<line x1="${x}" y1="${yb + 30}" x2="${x}" y2="${yb + 44 + o.chain.length * 40}" stroke="${esc(s.col)}" stroke-width="4"/>`;
      o.chain.forEach((k, i) => {
        const M = MFC[k.k] || { n: k.k, col: '#999' };
        const yy = yb + 40 + i * 40,
          sel = manifoldState.MFSEL === `${li}|o${oi}|${i}`;
        h += `<g data-ci="${li}|o${oi}|${i}" style="cursor:grab"><rect x="${x - 26}" y="${yy}" width="52" height="32" rx="5" fill="${M.friendly ? '#2c4a3a' : '#23282f'}" stroke="${sel ? '#f0b45e' : M.col}" stroke-width="${sel ? 2.5 : 1.2}"/><text x="${x}" y="${yy + 13}" fill="#e6e9ee" font-size="8" text-anchor="middle">${esc(M.n.split(' ')[0])}</text><text x="${x}" y="${yy + 25}" fill="#9aa3ad" font-size="7" text-anchor="middle">${esc((k.label || M.n.split(' ').slice(1, 3).join(' ')).slice(0, 12))}</text></g>`;
      });
      const ye = yb + 44 + o.chain.length * 40;
      h += `<rect data-slot="${li}|o${oi}|end" x="${x - 26}" y="${ye - 6}" width="52" height="10" fill="transparent"/><g data-out="${li}|${oi}" style="cursor:pointer"><circle cx="${x}" cy="${ye + 6}" r="5" fill="${esc(s.col)}"/><text x="${x}" y="${ye + 22}" fill="${manifoldState.MFSEL === `${li}|o${oi}|-1` ? '#f0b45e' : '#c9ced6'}" font-size="8.5" text-anchor="middle">${esc((o.to || 'выход ' + (oi + 1)).slice(0, 12))}</text><text x="${x}" y="${ye + 33}" fill="#8b939d" font-size="7.5" text-anchor="middle">Ø${esc(o.d)}</text></g>`;
      maxD = Math.max(maxD, ye + 40 - y);
    });
    y += Math.max(110, maxD + 16);
  });
  const W_ = Math.max(
    700,
    ...c.lines.map(
      L => 40 + L.inlet.length * 64 + 20 + Math.max(1, L.outs.length) * colW + 40 + (L.end || []).length * 44 + 40
    )
  );
  return `<svg id="mfsvg" viewBox="0 0 ${W_} ${y}" width="${W_}" height="${y}" style="max-width:none;touch-action:none" role="img" aria-label="Схема коллекторного узла">${h}</svg>`;
}
/** Draws the scheme mode of the «Коллектор» tab into `el`. */
export function mfSchemeTab(el) {
  const nodes = mfNodes();
  if (!manifoldState.MFNODE || !nodes.includes(byId(manifoldState.MFNODE)))
    manifoldState.MFNODE = nodes[0] ? nodes[0].id : null;
  const e = manifoldState.MFNODE != null ? byId(manifoldState.MFNODE) : null;
  if (!e) {
    el.innerHTML = `<p class="hint">Коллекторных узлов в проекте нет. Поставьте узел на стену (Вставка → Коллекторный узел или кнопка ниже), затем соберите его здесь: водоснабжение, отопление или тёплый пол.</p><div class="btnrow"><button class="btn pri" id="mfPlace">Поставить коллекторный узел</button></div>`;
    $('#mfPlace').onclick = () => {
      $('#mepdlg').hidden = true;
      mkFix.k = 'manifold';
      run('fix');
    };
    return;
  }
  if (e.cfg && e.cfg.v === 2) {
    mpSchemeTab(el, e);
    return;
  }
}

/** Wires this module to the page (DOM events, initial UI state). Called once by app/boot.js. */
export function initManifold() {
  manifoldState.render = renderMEP;
  manifoldState.show = selectAndShow;
  try {
    document.addEventListener('click', ev => {
      const b = ev.target && ev.target.closest && ev.target.closest('[data-mfsock]');
      if (b) {
        const e = byId(manifoldState.MFNODE) || selEnts().find(x => x.type === 'fix' && x.kind === 'manifold');
        if (e) {
          pushUndo();
          mfAddSocket(e);
          changed();
          try {
            renderMEP();
          } catch (err) {}
        }
      }
    });
  } catch (e) {}
  try {
    document.addEventListener('click', ev => {
      const b = ev.target && ev.target.closest && ev.target.closest('[data-mfsheet]');
      if (!b) return;
      const e = byId(manifoldState.MFNODE) || selEnts().find(x => x.type === 'fix' && x.kind === 'manifold');
      if (e) manifoldState.toSheet(e.id, b.dataset.mfsheet);
    });
  } catch (e) {}
  try {
    document.addEventListener('click', ev => {
      const b = ev.target && ev.target.closest && ev.target.closest('[data-mfopen]');
      if (b) {
        const e = selEnts().find(x => x.type === 'fix' && x.kind === 'manifold');
        if (e) manifoldState.MFNODE = e.id;
        manifoldState.MFSEL = null;
        openMEP('coll');
      }
    });
  } catch (e) {}
}

