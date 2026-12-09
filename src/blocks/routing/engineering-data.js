/**
 * mep/engineering-data.js
 *
 * Engineering reference data: cables, breakers, laying methods, device kinds, groups, ventilation systems and
 * ducts.
 */
import { S, view, visible } from '../../core/document.js';
import { D2R } from '../../core/env.js';
import { P, add, clamp, dist, dot, fmt, mul, nrm, sub } from '../../core/geom.js';
import { docDefaults } from '../../core/history.js';
import { query } from '../../core/query.js';
import { XT } from '../../core/xt.js';
import { byId } from '../building/index.js';
import { wireExtra } from '../electrical/index.js';

/* engineering: electrics & ventilation */
export const CABLES = [
  'ВВГнг(А)-LS 3×1,5',
  'ВВГнг(А)-LS 3×2,5',
  'ВВГнг(А)-LS 3×4',
  'ВВГнг(А)-LS 3×6',
  'ВВГнг(А)-LS 5×2,5',
  'UTP cat.6',
  'RG-6 (ТВ)'
];
export const cableMm = c => {
  const m = String(c).match(/×(\d+(?:,\d+)?)/);
  return m ? parseFloat(m[1].replace(',', '.')) : null;
};
export const CABLE_MAXA = { 1.5: 10, 2.5: 16, 4: 25, 6: 32 };
export const BREAKERS = [
  'C6',
  'C10',
  'C16',
  'C20',
  'C25',
  'C32',
  'C10 + УЗО 30 мА',
  'C16 + УЗО 30 мА',
  'Дифавтомат C16 30 мА',
  'Дифавтомат C32 30 мА',
  '—'
];
export const brkA = b => {
  const m = String(b).match(/C(\d+)/);
  return m ? +m[1] : null;
};
export const METHODS = {
  ceil: { n: 'за потолком', kw: 'Потолок', dz: -100 },
  wall: { n: 'в штробе по стене', kw: 'Стена', dz: -150 },
  floor: { n: 'в полу (стяжка)', kw: 'Пол', abs: 30 }
};
export const methodZ = m => (METHODS[m] ? (METHODS[m].abs ?? S.ceil + METHODS[m].dz) : S.ceil - 100);
export const DEVK = {
  sock1: { f: 'socket', n: 'Розетка с заземлением', kw: 'Одинарная', mount: 'wall', z: 300, pw: 500, box: 1 },
  sock2: { f: 'socket', n: 'Розетка двойная с заземлением', kw: 'Двойная', mount: 'wall', z: 300, pw: 1000, box: 2 },
  sockIP: { f: 'socket', n: 'Розетка влагозащищённая IP44', kw: 'IP44', mount: 'wall', z: 1100, pw: 1500, box: 1 },
  sock32: {
    f: 'socket',
    n: 'Силовая розетка 32 А (варочная панель)',
    kw: 'Силовая',
    mount: 'wall',
    z: 150,
    pw: 7000,
    box: 1
  },
  eout: {
    f: 'socket',
    n: 'Электровывод (кабель под оборудование)',
    kw: 'Вывод',
    mount: 'wall',
    z: 2400,
    pw: 500,
    box: 1
  },
  sockUSB: { f: 'socket', n: 'Розетка с USB', kw: 'USB', mount: 'wall', z: 900, pw: 300, box: 1 },
  tv: { f: 'socket', n: 'Розетка ТВ', kw: 'ТВ', mount: 'wall', z: 300, pw: 0, box: 1, weak: true },
  rj45: {
    f: 'socket',
    n: 'Розетка компьютерная RJ45',
    kw: 'Интернет',
    mount: 'wall',
    z: 300,
    pw: 0,
    box: 1,
    weak: true
  },
  sw1: { f: 'switch', n: 'Выключатель одноклавишный', kw: 'Одноклавишный', mount: 'wall', z: 900, pw: 0, box: 1 },
  sw2: { f: 'switch', n: 'Выключатель двухклавишный', kw: 'Двухклавишный', mount: 'wall', z: 900, pw: 0, box: 1 },
  swp: { f: 'switch', n: 'Переключатель проходной', kw: 'Проходной', mount: 'wall', z: 900, pw: 0, box: 1 },
  dim: { f: 'switch', n: 'Светорегулятор (диммер)', kw: 'Диммер', mount: 'wall', z: 900, pw: 0, box: 1 },
  lspot: { f: 'light', n: 'Светильник точечный встраиваемый', kw: 'Точечный', mount: 'ceil', pw: 7 },
  lpend: { f: 'light', n: 'Светильник подвесной', kw: 'Подвесной', mount: 'ceil', pw: 15 },
  lsurf: { f: 'light', n: 'Светильник накладной', kw: 'Накладной', mount: 'ceil', pw: 24 },
  lwall: { f: 'light', n: 'Бра', kw: 'Бра', mount: 'wall', z: 1700, pw: 10 },
  jbox: { f: 'eq', n: 'Распаячная коробка', kw: 'Коробка', mount: 'wall', z: 2550, pw: 0 },
  jboxc: { f: 'eq', n: 'Распаячная коробка в потолке (на плите)', kw: 'Коробка в потолке', mount: 'ceil', pw: 0 },
  panel: { f: 'eq', n: 'Щит квартирный (ЩК)', kw: 'Щит', mount: 'wall', z: 1700, pw: 0 },
  vdiff: { f: 'vterm', n: 'Диффузор потолочный', kw: 'Диффузор', mount: 'ceil', flow: 60, size: '160' },
  vgrille: { f: 'vterm', n: 'Решётка потолочная', kw: 'Решётка', mount: 'ceil', flow: 60, size: '300x150' },
  vwall: { f: 'vterm', n: 'Решётка настенная', kw: 'Настенная', mount: 'wall', z: 2450, flow: 60, size: '200x100' },
  vvalve: { f: 'vterm', n: 'Приточный клапан (КИВ)', kw: 'Клапан', mount: 'wall', z: 2200, flow: 30, size: '125' },
  vunit: { f: 'vterm', n: 'Приточная установка', kw: 'Установка', mount: 'ceil', flow: 300, size: '700x450' },
  vfan: { f: 'vterm', n: 'Вентилятор канальный', kw: 'Вентилятор', mount: 'ceil', flow: 200, size: '160' }
};
export const FAMS = {
  socket: { n: 'Розетка', cat: 'Электрика' },
  switch: { n: 'Выключатель', cat: 'Электрика' },
  light: { n: 'Светильник', cat: 'Освещение' },
  eq: { n: 'Щит / коробка', cat: 'Электрика' },
  vterm: { n: 'Вентиляционное устройство', cat: 'Вентиляция' }
};
export const DUCT_MATS = [
  'Оцинкованная сталь',
  'ПВХ (пластиковый)',
  'ПВХ плоский канал (система)',
  'Гибкий алюминиевый',
  'Полужёсткий алюминиевый'
];
export const DUCT_INS = [0, 10, 25, 50];
export const VKINDS = ['Приток', 'Вытяжка', 'Кондиционер: подача', 'Кондиционер: забор', 'Рециркуляция'];
/** Standard colours of the systems (7.1): supply blue, extract red, AC supply magenta, AC return light blue. */
export const VKCOL = {
  Приток: '#2e9d4a',
  Вытяжка: '#e868a2',
  'Кондиционер: подача': '#4fb3e8',
  'Кондиционер: забор': '#d64545',
  Рециркуляция: '#38b2ac'
};
/** Earlier standard colours: systems that still have them follow the standard. */
export const VKCOL_OLD = ['#2f6fd6', '#d64545', '#c2185b', '#4fb3e8', '#5b8def', '#e0805a'];
/** Freon and condensate drain. */
export const ACL_STD = { freon: '#8a6d1f', drain: '#e6b800' };
export const GPAL = [
  '#f2d15e',
  '#c97cf0',
  '#f08a6c',
  '#62c7f0',
  '#7fd6a5',
  '#e88f8f',
  '#8fd0e8',
  '#d6e88f',
  '#e8c38f',
  '#c08fe8'
];
export function defaultElec() {
  return {
    groups: [
      { n: 1, name: 'Освещение', brk: 'C10', cable: 'ВВГнг(А)-LS 3×1,5', col: '#f2d15e' },
      { n: 2, name: 'Розетки гостиной', brk: 'C16 + УЗО 30 мА', cable: 'ВВГнг(А)-LS 3×2,5', col: '#c97cf0' },
      { n: 3, name: 'Розетки кухни', brk: 'Дифавтомат C16 30 мА', cable: 'ВВГнг(А)-LS 3×2,5', col: '#f08a6c' },
      { n: 4, name: 'Слаботочные сети', brk: '—', cable: 'UTP cat.6', col: '#62c7f0' }
    ],
    reserve: 200,
    cur: 2,
    curL: 1
  };
}
export function defaultVent() {
  return {
    systems: [
      { id: 'П1', name: 'Приток', kind: 'Приток', col: '#2e9d4a' },
      { id: 'В1', name: 'Вытяжка', kind: 'Вытяжка', col: '#e868a2' },
      { id: 'К1п', name: 'Кондиционер: подача', kind: 'Кондиционер: подача', col: '#4fb3e8' },
      { id: 'К1з', name: 'Кондиционер: забор', kind: 'Кондиционер: забор', col: '#d64545' }
    ],
    vmax: 4,
    flexMax: 3000,
    cur: 'П1'
  };
}
export function groupOf(n) {
  return (
    S.elec.groups.find(g => g.n === n) || {
      n,
      name: 'Группа ' + n,
      brk: 'C16',
      cable: CABLES[1],
      col: GPAL[((n || 1) - 1) % GPAL.length]
    }
  );
}
export function ensureGroup(n) {
  if (n == null || isNaN(n)) return;
  if (!S.elec.groups.some(g => g.n === n)) {
    S.elec.groups.push({ ...groupOf(n) });
    S.elec.groups.sort((a, b) => a.n - b.n);
  }
}
export function sysOf(id) {
  return S.vent.systems.find(s => s.id === id) || { id, name: id, kind: 'Приток', col: '#8b939d' };
}
export function secParse(s) {
  s = String(s)
    .trim()
    .replace(/[øØ⌀\s]/g, '')
    .replace(/[хХxX×*]/, 'x');
  let m;
  if ((m = s.match(/^(\d+(?:\.\d+)?)$/))) return { shape: 'round', d: +m[1] };
  if ((m = s.match(/^(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)$/))) return { shape: 'rect', w: +m[1], hh: +m[2] };
  return null;
}
export const secTxt = e => (e.shape === 'rect' ? `${fmt(e.w)}×${fmt(e.hh)}` : `Ø${fmt(e.d)}`);
export const ductW = e => (e.shape === 'rect' ? e.w : e.d);
export const ductArea = e => (e.shape === 'rect' ? (e.w * e.hh) / 1e6 : (Math.PI * e.d * e.d) / 4e6);
export const ductPerim = e => (e.shape === 'rect' ? (2 * (e.w + e.hh)) / 1000 : (Math.PI * e.d) / 1000);
/** Calculated state of a duct, set by the hvac block (the flow of a duct is never typed): flowHooks.duct(e) → { flow, v, vmax, ratio } | null. */
export const flowHooks = { duct: null };
/** Wi-Fi level (dBm, −120 — no signal) at a point, set by the network block: climHooks.wifiAt(x, y, z) → number | null (null — no radios in the project). */
export const climHooks = { wifiAt: null };
/** Calculated state of a duct: { flow, v, vmax, ratio } or null outside a network. */
export const ductCalc = e => (flowHooks.duct ? flowHooks.duct(e) : null);
/** Calculated flow of a duct, m³/h (0 outside a network). */
const ductFlow = e => (flowHooks.duct && flowHooks.duct(e) ? flowHooks.duct(e).flow : 0);
/** Calculated air velocity in a duct, m/s (0 outside a network). */
export const ductVel = e => (flowHooks.duct && flowHooks.duct(e) ? flowHooks.duct(e).v : 0);
export const plen = pts => {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]);
  return s;
};
function linkLen(e) {
  let drops = 0,
    n = 0;
  for (const id of [e.from, e.to]) {
    const d = id != null ? byId(id) : null;
    // a riser to another floor has no height of its own: the vertical is counted by it (electrical/level-risers)
    if (d && d.type === 'dev' && d.kind !== 'crise') {
      drops += Math.abs((e.z || 0) - (d.z || 0));
      n++;
    }
  }
  return { plan: plen(e.pts), drops, n };
}
export function wireLen(e) {
  const l = linkLen(e);
  const res = l.n * (S.elec.reserve || 0);
  const ex = typeof wireExtra === 'function' ? wireExtra(e) : 0;
  return { ...l, reserve: res, extra: ex, total: l.plan + l.drops + res + ex };
}
export function ductLen(e) {
  const l = linkLen(e);
  return l.plan + l.drops;
}
export function ductBends(e) {
  const out = [];
  for (let i = 1; i < e.pts.length - 1; i++) {
    const a = nrm(sub(e.pts[i], e.pts[i - 1])),
      b = nrm(sub(e.pts[i + 1], e.pts[i]));
    const ang_ = Math.round(Math.acos(clamp(dot(a, b), -1, 1)) / D2R / 15) * 15;
    if (ang_ >= 15) out.push(ang_);
  }
  return out;
}
export function devAt(p, fam) {
  for (const e of query('dev')) {
    if (!visible(e)) continue;
    const d = DEVK[e.kind];
    if (!d) continue;
    if (fam === 'vterm' ? d.f !== 'vterm' : d.f === 'vterm') continue;
    if (dist(e.p, p) < 2) return e;
  }
  return null;
}
export const devF = e => P(Math.sin(e.rot || 0), -Math.cos(e.rot || 0));
export const devS = e => P(Math.cos(e.rot || 0), Math.sin(e.rot || 0));
export const devR = () => Math.max(90, 6 / view.k);
export function devCenter(e) {
  const d = DEVK[e.kind];
  if (!d || d.mount === 'ceil' || d.mount === 'floor') return e.p;
  return add(e.p, mul(devF(e), devR()));
}
export function sizeWH(s) {
  const p = secParse(s || '');
  if (!p) return { w: 200, h: 200, round: true, d: 200 };
  return p.shape === 'round' ? { w: p.d, h: p.d, round: true, d: p.d } : { w: p.w, h: p.hh, round: false };
}
/** The plan point where a wire / duct ends at the element `o`: a device — its point; any other element — the point of its hook `XT.<type>.wirePort` (a LED strip: the feed point); else null. */
function wireEnd(o) {
  if (!o) return null;
  if (o.type === 'dev') return o.p;
  const X = XT[o.type];
  const q = X && X.wirePort ? X.wirePort(o) : null;
  return q ? P(q.p.x, q.p.y) : null;
}
/** Puts the ends of the wires and ducts back at the elements they are joined to (devices and the elements with the hook `wirePort`). */
export function relinkWires() {
  for (const e of query(['wire', 'duct'])) {
    const a = wireEnd(e.from != null ? byId(e.from) : null),
      b = wireEnd(e.to != null ? byId(e.to) : null);
    if (a) e.pts[0] = a;
    if (b) e.pts[e.pts.length - 1] = b;
  }
}
export const rgbHex = c =>
  '#' +
  c
    .map(v =>
      Math.round(clamp(v, 0, 1) * 255)
        .toString(16)
        .padStart(2, '0')
    )
    .join('');
export const LP = (e, x, y) => {
  const s = devS(e),
    f = devF(e);
  return add(add(e.p, mul(s, x)), mul(f, y));
};
export const xfLocal = (e, z0 = 0) => {
  const s = devS(e),
    f = devF(e);
  return (x, y, z) => [e.p.x + s.x * x + f.x * y, e.p.y + s.y * x + f.y * y, z + z0];
};

docDefaults.elec = defaultElec;
docDefaults.vent = defaultVent;
