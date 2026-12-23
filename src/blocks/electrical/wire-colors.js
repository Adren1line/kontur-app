/**
 * blocks/electrical/wire-colors
 *
 * Wire colours by purpose, shaded by the load the wire carries:
 * - sockets (230 V)            — orange, pale → deep as the load grows;
 * - lighting (230 V)           — yellow, the same way;
 * - dedicated power lines      — blue (a socket for one appliance: boiler, hob, oven, microwave, washer…);
 * - low current (UTP, TV)      — green;
 * - lighting strips 12–48 V    — lilac, lighter for a smaller load.
 * The load of a wire is the power of everything fed through it (away from the panel); without a panel —
 * the load of its group.
 */
import { S, documentState, visible } from '../../core/document.js';
import { byId } from '../building/index.js';
import { DEVK } from '../routing/index.js';
import { wireTopo } from './wiring.js';

/** Colour categories: name, the scale (W at the darkest shade), the two ends of the shade. */
export const WCAT = {
  sock: { n: 'Розетки', lo: [32, 100, 60], hi: [18, 100, 36], max: 3500 },
  light: { n: 'Освещение', lo: [48, 100, 42], hi: [38, 100, 28], max: 300 },
  pow: { n: 'Силовые', lo: [212, 85, 58], hi: [222, 80, 34], max: 7000 },
  weak: { n: 'Слаботочка', lo: [145, 55, 60], hi: [150, 65, 36], max: 0 },
  lv: { n: 'Подсветка 12–48 В', lo: [275, 70, 70], hi: [272, 60, 42], max: 240 },
  feed: { n: 'Прочие от щита', lo: [4, 75, 50], hi: [4, 75, 50], max: 0 }
};
/** Fine wire kinds (wireKind) → colour category. */
export const KIND_CAT = {
  sw: 'light',
  swp: 'light',
  swx: 'light',
  dim: 'light',
  light: 'light',
  sock: 'sock',
  sockIP: 'sock',
  sockPow: 'pow',
  rj45: 'weak',
  tv: 'weak',
  av: 'weak',
  lv: 'lv',
  feed: 'feed'
};
/** What a dedicated socket feeds (the property «Назначение» of a socket). */
export const DEDICATED = {
  '': 'Общая',
  boiler: 'Бойлер',
  hob: 'Варочная панель',
  oven: 'Духовой шкаф',
  mw: 'СВЧ',
  wash: 'Стиральная машина',
  dish: 'Посудомоечная машина',
  dry: 'Сушильная машина',
  ac: 'Кондиционер',
  other: 'Другая техника'
};
/** Typical power of the appliances, W (set on the socket when chosen). */
export const DEDICATED_PW = {
  boiler: 2000,
  hob: 7000,
  oven: 3500,
  mw: 1500,
  wash: 2200,
  dish: 2000,
  dry: 2500,
  ac: 2500,
  other: 2000
};
const DED_RX = /бойлер|водонагрев|варочн|плит[аыуе]?\b|электроплит|духов|свч|микроволн|стирал|посудомо|сушил|кондиц/i;

/** True when a group or socket is a dedicated line for one appliance. */
export function isDedicated(d, group) {
  if (d && d.type === 'dev' && d.ded) return true;
  // a 230 V outlet for an appliance (electrical outlet «Техника / прибор»)
  if (
    d &&
    d.type === 'dev' &&
    d.kind === 'eout' &&
    d.eo &&
    d.eo.use === 'appl' &&
    !(+d.eo.volt > 0 && +d.eo.volt < 100)
  )
    return true;
  return !!(group && DED_RX.test(group.name || ''));
}

/** The palette of the wire colours the owner assigns (12–16 distinguishable colours): [name, #rrggbb]. */
export const WIRE_PALETTE = [
  ['Красный', '#d32f2f'],
  ['Оранжевый', '#f57c00'],
  ['Жёлтый', '#fbc02d'],
  ['Салатовый', '#9ccc3c'],
  ['Зелёный', '#2e9d4a'],
  ['Изумрудный', '#00897b'],
  ['Бирюзовый', '#00acc1'],
  ['Голубой', '#1e88e5'],
  ['Синий', '#1a47c8'],
  ['Индиго', '#5e35b1'],
  ['Фиолетовый', '#8e24aa'],
  ['Розовый', '#e91e83'],
  ['Коричневый', '#6d4c41'],
  ['Серый', '#8a8f96'],
  ['Чёрный', '#202124'],
  ['Белый', '#ffffff']
];
/**
 * The warning for a colour that does not show on the plan: nearly white (white sheet, light plan) or nearly the dark screen background; '' when fine.
 * Not a ban: the colour is accepted.
 * @param {string} hex #rrggbb
 */
export function wireColorWarn(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return '';
  const n = parseInt(m[1], 16);
  const l = (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
  if (l > 0.88) return 'Цвет почти белый: на белом листе и светлом плане провод не виден';
  if (l < 0.1) return 'Цвет почти чёрный: на тёмном плане провод не виден';
  return '';
}
/** HSL → #rrggbb (canvas, SVG and three.js all take it). */
function hsl([h, s, l]) {
  s /= 100;
  l /= 100;
  const a = s * Math.min(l, 1 - l);
  const f = n => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return '#' + f(0) + f(8) + f(4);
}
/** The shade of a category for a load P, W (t 0..1 — pale..deep). */
export function wcatColor(cat, P) {
  const C = WCAT[cat] || WCAT.feed;
  const t = C.max ? Math.max(0, Math.min(1, Math.sqrt(Math.max(0, P) / C.max))) : 0.5;
  return hsl(C.lo.map((v, i) => v + (C.hi[i] - v) * t));
}
/** A gradient swatch of the category for legends (CSS background). */
export function catSwatch(cat) {
  const C = WCAT[cat];
  return C.max ? `linear-gradient(90deg,${hsl(C.lo)},${hsl(C.hi)})` : hsl(C.lo.map((v, i) => (v + C.hi[i]) / 2));
}

const wcDevPw = d =>
  d && d.type === 'dev' ? (d.pw != null && d.pw !== '' && isFinite(+d.pw) ? +d.pw : (DEVK[d.kind] || {}).pw || 0) : 0;
const wcPk = p => 'p' + Math.round(p.x / 20) + ':' + Math.round(p.y / 20);

const WL = { v: -1, m: new Map() };
/** Power fed through a wire, W (cached per document version). */
export function wireLoad(w) {
  if (WL.v !== documentState.docVer) {
    WL.v = documentState.docVer;
    WL.m = new Map();
    try {
      buildLoads(WL.m);
    } catch (err) {
      console.error(err);
    }
  }
  return WL.m.get(w.id) || 0;
}
function buildLoads(out) {
  // low-current cables (UTP, TV) carry no power: they would join the loads of different groups
  const ws = S.ents.filter(
    e => e.type === 'wire' && visible(e) && e.pts && e.pts.length >= 2 && !/UTP|RG/.test(String(e.cable || ''))
  );
  if (!ws.length) return;
  const nodeOf = (w, i) => {
    const id = i ? w.to : w.from;
    const d = id != null ? byId(id) : null;
    return d && d.type === 'dev' ? 'd' + d.id : wcPk(i ? w.pts[w.pts.length - 1] : w.pts[0]);
  };
  // a cable that another one branches off is split at the branch
  const splits = new Map();
  let T = null;
  try {
    T = wireTopo();
  } catch (_) {}
  for (const b of (T && T.br) || []) {
    if (!splits.has(b.o.id)) splits.set(b.o.id, []);
    splits.get(b.o.id).push(b);
  }
  const edges = [];
  for (const w of ws) {
    const sp = (splits.get(w.id) || []).slice().sort((a, b) => a.s - b.s);
    let prev = nodeOf(w, 0);
    for (const b of sp) {
      const k = wcPk(b.p);
      edges.push({ w, a: prev, b: k });
      prev = k;
    }
    edges.push({ w, a: prev, b: nodeOf(w, 1) });
  }
  const adj = new Map();
  const link = (n, e) => (adj.get(n) || adj.set(n, []).get(n)).push(e);
  for (const e of edges) {
    link(e.a, e);
    link(e.b, e);
  }
  const other = (e, n) => (e.a === n ? e.b : e.a);
  const nodeDev = n => (n[0] === 'd' ? byId(+n.slice(1)) : null);
  const panels = S.ents.filter(d => d.type === 'dev' && d.kind === 'panel' && visible(d));
  const dist = new Map();
  const q = panels.map(p => 'd' + p.id);
  for (const n of q) dist.set(n, 0);
  while (q.length) {
    const n = q.shift();
    for (const e of adj.get(n) || []) {
      const m = other(e, n);
      if (!dist.has(m)) {
        dist.set(m, dist.get(n) + 1);
        q.push(m);
      }
    }
  }
  const behind = (e, X) => {
    const seen = new Set([X]);
    const st = [other(e, X)];
    const devs = new Set();
    while (st.length) {
      const n = st.pop();
      if (seen.has(n)) continue;
      seen.add(n);
      const d = nodeDev(n);
      if (d && d.kind === 'panel') continue;
      if (d) devs.add(d);
      for (const f of adj.get(n) || []) st.push(other(f, n));
    }
    let P = 0;
    for (const d of devs) P += wcDevPw(d);
    return P;
  };
  const grpP = new Map();
  for (const d of S.ents)
    if (d.type === 'dev' && d.group != null && visible(d)) grpP.set(d.group, (grpP.get(d.group) || 0) + wcDevPw(d));
  for (const e of edges) {
    const da = dist.get(e.a),
      db = dist.get(e.b);
    let P;
    if (da == null && db == null) P = grpP.get(e.w.group) || Math.max(wcDevPw(nodeDev(e.a)), wcDevPw(nodeDev(e.b)));
    else P = behind(e, da == null ? e.b : db == null ? e.a : da <= db ? e.a : e.b);
    // a split cable: its heaviest part is its load
    out.set(e.w.id, Math.max(out.get(e.w.id) || 0, P));
  }
}
