/**
 * blocks/electrical/panel-entries
 *
 * The entries of the enclosure of the panel and the cables that come through them (em5; the owner: «Учитывай их как у распредкоробок»):
 * - the entries are data of the enclosure (`meta.ent`, tools/sc-din.py): a knock-out ('ko'), a slot with a membrane ('slot'), a plate that is drilled or cut in place ('free'); the top and the bottom are
 *   the same; `est` — the maker gives no sizes, the place is conditional;
 * - a cable of the plan that ends at the panel comes from above (a route behind the ceiling) or from below (in the floor), a route in the wall — by its height, or as chosen for the whole panel
 *   (`S.x.panel.lineSide`); it keeps the entry it was drawn to (`fromPort` / `toPort` — the key of the entry), the others take the free ones in the order of their clamps;
 * - a line without a cable on the plan has a stub, so no core of the panel ends nowhere.
 * Keys of the entries: 't:m20_17_27' — the side and the id of the knock-out, 't:s@-45' — with the place along the edge, mm.
 */
import { S, documentState, visible } from '../../core/document.js';
import { P } from '../../core/geom.js';
import { changed, pushUndo } from '../../core/history.js';
import { byId } from '../building/index.js';
import { esc } from '../uikit/index.js';
import { snapHooks } from '../view2d/index.js';
import { SHEATH, cableOD, panelDims, panelLayout, panelWires, routeZ, wireRoute, wireTube } from './index.js';
import { wireCurve } from './panel-bends.js';

const LOWV = /UTP|FTP|RG|HDMI/;
/** The side a cable comes to the panel from: 't' — above, 'b' — below. */
function sideOf(w, d) {
  const P_ = S.x.panel;
  if (P_.lineSide === 't' || P_.lineSide === 'b') return P_.lineSide;
  const m = w.method || 'ceil';
  return m === 'floor' ? 'b' : m === 'wall' ? (routeZ(w) < (d.z || 0) ? 'b' : 't') : 't';
}
/** The panel of the open level. */
const panelDev = () => S.ents.find(d => d.type === 'dev' && d.kind === 'panel' && visible(d));
/**
 * The cables of the plan that end at the panel, by their numbers.
 * @returns {{w: object, end: 'from'|'to', side: 't'|'b', port: string|null, od: number, g: number|null, lv: boolean}[]}
 */
export function panelCables() {
  const d = panelDev(),
    out = [];
  if (!d) return out;
  for (const w of S.ents) {
    if (w.type !== 'wire' || !w.pts || w.pts.length < 2) continue;
    const end = w.from === d.id ? 'from' : w.to === d.id ? 'to' : null;
    if (!end || w.from === w.to) continue;
    const port = w[end + 'Port'];
    out.push({
      w,
      end,
      side: sideOf(w, d),
      port: typeof port === 'string' ? port : null,
      od: cableOD(w.cable),
      g: w.group ?? null,
      lv: LOWV.test(w.cable || '')
    });
  }
  return out.sort((a, b) => a.w.id - b.w.id);
}
/** Do the lines come from above: chosen by hand, else the most of the cables of the plan; without any — from below. */
export function linesUp() {
  const v = S.x.panel.lineSide;
  if (v === 't' || v === 'b') return v === 't';
  const L = panelCables().filter(c => !c.lv && c.g != null);
  return L.filter(c => c.side === 't').length * 2 > L.length;
}
/** Do the terminals N / PE stand above: chosen by hand (`S.x.panel.stripRow` 't' / 'b'), else on the side the lines come from. */
export const stripsUp = () =>
  S.x.panel.stripRow === 't' || S.x.panel.stripRow === 'b' ? S.x.panel.stripRow === 't' : linesUp();
/** The largest hole of an entry and the largest cable it takes, mm. */
const roomOf = q => (q.t === 'ko' ? q.dc : q.t === 'slot' ? 25 : Math.min(38, q.dMax));
/** How many cables a knock-out takes: a gland — one, a large break-out — as many as fill a half of it. */
const holds = (q, od) => (q.multi ? Math.max(1, Math.floor((0.5 * q.d * q.d) / (od * od))) : 1);
/** The entry by its key: { side, q, x }, null — there is none in this enclosure. */
function entryByKey(ents, key) {
  const m = /^([tb]):([^@]+)(?:@(-?\d+))?$/.exec(String(key || ''));
  const q = m && ents.find(e => e.id === m[2]);
  if (!q || (q.t !== 'ko' && m[3] == null)) return null;
  const x = q.t === 'ko' ? q.x : Math.max(q.x[0], Math.min(q.x[1], +m[3]));
  return { side: m[1], q, x };
}
/**
 * Gives an entry to every cable of a side: the ones with an entry of their own first, the others — in the order of their places, so that they do not pass one another; a knock-out large enough.
 * @param {{X: number, od: number, port?: string|null, dc: number}[]} list the cables from the left to the right, X — from the middle of the box; `entry` is written:
 *   { key, x, y, over — there is no free entry, thick — larger than any, est }
 * @param {object[]} ents `meta.ent`
 * @param {'t'|'b'} side
 */
export function giveEntries(list, ents, side) {
  const put = (c, q, x, o = {}) =>
    (c.entry = {
      key: `${side}:${q.id}${q.t === 'ko' ? '' : '@' + Math.round(x)}`,
      id: q.id,
      x,
      y: q.t === 'ko' ? q.y : Math.max(q.y[0] + c.od / 2, Math.min(q.y[1] - c.od / 2, c.dc)),
      ...(q.est ? { est: true } : {}),
      ...o
    });
  const taken = new Map(),
    seat = (q, od) => holds(q, od) - (taken.get(q.id) || 0),
    take = q => taken.set(q.id, (taken.get(q.id) || 0) + 1);
  for (const c of list) {
    const e = c.port ? entryByKey(ents, c.port) : null;
    if (!e || e.side !== side) continue;
    put(c, e.q, e.x, {
      own: true,
      ...(c.od > roomOf(e.q) ? { thick: true } : {}),
      ...(e.q.t === 'ko' && seat(e.q, c.od) < 1 ? { over: true } : {})
    });
    take(e.q);
  }
  const rest = list.filter(c => !c.entry);
  if (!rest.length || !ents.length) return;
  const any = ents.find(q => q.t !== 'ko');
  if (any) {
    for (const c of rest) {
      const r = c.od / 2 + 1;
      put(c, any, Math.max(any.x[0] + r, Math.min(any.x[1] - r, c.X)), c.od > roomOf(any) ? { thick: true } : {});
    }
    return;
  }
  // knock-outs: every seat from the left to the right; the cheapest way to give them in the order of the cables
  const seats = [],
    big = Math.max(...ents.map(q => q.dc)),
    od = Math.max(...rest.map(c => c.od));
  for (const q of ents) for (let k = 0; k < seat(q, od); k++) seats.push({ q, x: q.x, extra: 0 });
  // not enough of them: the large ones are shared
  const wide = [...ents].filter(q => q.dc === big);
  for (let k = 0; seats.filter(s => s.q.dc >= od).length < rest.length; k++)
    seats.push({ q: wide[k % wide.length], x: wide[k % wide.length].x, extra: 1e3 });
  seats.sort((a, b) => a.x - b.x || b.q.y - a.q.y || a.extra - b.extra);
  const n = rest.length,
    m = seats.length,
    D = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(1e9));
  D[0].fill(0);
  const price = (c, s) => Math.abs(c.X - s.x) + s.extra + (c.od > s.q.dc ? 1e5 : 0.05 * s.q.d);
  for (let i = 1; i <= n; i++)
    for (let j = i; j <= m; j++) D[i][j] = Math.min(D[i][j - 1], D[i - 1][j - 1] + price(rest[i - 1], seats[j - 1]));
  for (let i = n, j = m; i > 0; j--) {
    if (D[i][j] === D[i][j - 1]) continue;
    const s = seats[j - 1],
      c = rest[i - 1];
    put(c, s.q, s.x, { ...(s.extra ? { over: true } : {}), ...(c.od > s.q.dc ? { thick: true } : {}) });
    i--;
  }
}
const PENT = { ver: -1, key: '', by: null };
/** The cables of the panel by the wires of the plan: number of the wire → the cable of `panelWires().cables`. */
function cablesByWire() {
  const key = JSON.stringify(S.x.panel.lineSide || '') + panelLayout().rec.id;
  if (PENT.ver !== documentState.docVer || PENT.key !== key) {
    PENT.ver = documentState.docVer;
    PENT.key = key;
    PENT.by = new Map();
    for (const c of panelWires().cables || []) if (c.w) PENT.by.set(c.w.id, c);
  }
  return PENT.by;
}
/** How far from the box the cable of the plan turns to its entry, mm. */
const LINK = 45;
/**
 * The place where the route of a cable ends at the panel: over (under) its entry.
 * @param {object} d the device «Щит»
 * @param {object} w the cable
 * @returns {{dx: number, z: number}|null} dx — along the wall from the middle of the panel, z — the height
 */
export function panelRouteEnd(d, w) {
  const c = cablesByWire().get(w.id);
  if (!c || !c.entry) return null;
  const H = panelDims().H;
  return { dx: c.entry.x, z: (d.z || 0) + (c.side === 't' ? 1 : -1) * (H / 2 + LINK) };
}
/** The entry of a cable at the panel (for the 3D key and the properties), null — it does not end there. */
const panelEntryOf = w => (cablesByWire().get(w.id) || {}).entry || null;
/**
 * The entries of a panel as snap points of the plan: the knock-outs, the slot and the plate — by 20 mm.
 * @param {object} d the device «Щит»
 * @param {'t'|'b'} side
 * @returns {{k: string, n: string, p: {x: number, y: number}, z: number, d: number}[]}
 */
function panelPorts(d, side) {
  const D = panelDims(),
    c = Math.cos(d.rot || 0),
    s = Math.sin(d.rot || 0),
    z = (d.z || 0) + ((side === 't' ? 1 : -1) * D.H) / 2,
    out = [],
    put = (k, x, y, dia) =>
      out.push({
        k: `${side}:${k}`,
        n: 'ввод щита ' + (side === 't' ? 'сверху ' : 'снизу ') + (out.length + 1),
        p: { x: d.p.x + x * c - y * s, y: d.p.y + x * s + y * c },
        z,
        d: dia
      });
  for (const q of D.rec.meta.ent || []) {
    if (q.t === 'ko') put(q.id, q.x, q.y, q.d);
    else
      for (let x = Math.ceil(q.x[0] / 20) * 20; x <= q.x[1]; x += 20) put(`${q.id}@${x}`, x, (q.y[0] + q.y[1]) / 2, 20);
  }
  return out;
}
/** The entry of a panel under the point p of the plan: {dev, k, p, z}; only for a point set exactly on it (the snap). */
export function panelPortAt(p, method = 'ceil', tol = 3) {
  const d = panelDev();
  if (!d || Math.hypot(d.p.x - p.x, d.p.y - p.y) > 600 || Math.hypot(d.p.x - p.x, d.p.y - p.y) < 1) return null;
  const side = method === 'floor' ? 'b' : 't';
  const q = panelPorts(d, side).find(o => Math.hypot(o.p.x - p.x, o.p.y - p.y) < tol);
  return q ? { dev: d, ...q } : null;
}
/** The choice of the entry in the properties of a cable: [key, name], the first — by the programme; null — the cable does not end at the panel. */
function entryChoice(w) {
  const d = panelDev(),
    c = panelCables().find(q => q.w === w);
  if (!d || !c) return null;
  const E = panelEntryOf(w),
    ents = panelDims().rec.meta.ent || [],
    list = panelPorts(d, c.side).map(q => [q.k, entryName(ents, q.k)]);
  // a place set on the plan between the ones of the list
  if (c.port && !list.some(q => q[0] === c.port)) list.unshift([c.port, entryName(ents, c.port)]);
  return [['', 'авто' + (E && !E.own ? ` (${entryName(ents, E.key)})` : '')], ...list];
}
/** A short name of an entry: «сверху M20, x 17 мм». */
function entryName(ents, key) {
  const e = entryByKey(ents, key);
  if (!e) return String(key);
  const q = e.q,
    t = q.t === 'ko' ? (q.multi ? 'Ø' + q.d : 'M' + q.d) : q.t === 'slot' ? 'прорезь' : 'пластина';
  return `${e.side === 't' ? 'сверху' : 'снизу'} ${t}, x ${Math.round(e.x)} мм${q.est ? ' (условно)' : ''}`;
}
/** Is the wire tied to the panel at the end `end`. */
const atPanel = (w, end) => {
  const d = w[end] != null ? byId(w[end]) : null;
  return !!d && d.type === 'dev' && d.kind === 'panel';
};
/* ---------- 3D ---------- */
/** The colours of the entries: the outline, a closed one, an open one, the gland. */
const ENTRY_COL = { line: '#8c9196', shut: '#dcded9', open: '#3a3e42', gland: '#c3c7c9' };
/** The end of the route of a cable of the plan in the frame of the panel, null — there is no route. */
function routeEndAt(c, e, z0, H) {
  const R = c.w && wireRoute(c.w);
  if (!R || !R.pts3.length || !e.p) return null;
  const p = R.pts3[c.end === 'from' ? 0 : R.pts3.length - 1],
    [dx, dy] = [p[0] - e.p.x, p[1] - e.p.y],
    co = Math.cos(e.rot || 0),
    s = Math.sin(e.rot || 0),
    o = c.side === 't' ? 1 : -1;
  // only a route that ends over (under) its entry: else it has not been laid anew yet
  const z = (c.side === 't' ? z0 + H : z0) + o * LINK;
  return Math.abs(p[2] - z) < 2 ? [dx * co + dy * s, dy * co - dx * s, p[2]] : null;
}
/**
 * The entries of the enclosure and the cables outside it: the closed knock-outs, the open ones with a gland and the cable, the slot with its comb; every cable of the plan is joined to the end of its
 * route, a stub (`inside` only) is cut off 60 mm from the box.
 * @param {object} mb mesh builder
 * @param {object} L panelLayout()
 * @param {number} z0 the bottom of the box
 * @param {object} e the device «Щит»
 * @param {{inside: boolean, near: boolean}} o inside — the cover is off (the stubs are seen too)
 */
export function entries3D(mb, L, z0, e, o) {
  const M = L.rec.meta,
    list = (panelWires(L).cables || []).filter(c => c.entry && (c.w || o.inside)),
    ends = { t: [z0 + L.H, 1], b: [z0, -1] };
  const disc = (x, y, z, up, r, col, n = 8) => {
    const P = Array.from({ length: n }, (_, k) => [
      x + r * Math.cos((2 * Math.PI * k) / n),
      y + r * Math.sin((2 * Math.PI * k) / n),
      z
    ]);
    for (let k = 1; k + 1 < n; k++) up > 0 ? mb.tri3(col, P[0], P[k], P[k + 1]) : mb.tri3(col, P[0], P[k + 1], P[k]);
  };
  const rect = (x0, x1, y0, y1, z, up, col) => {
    const P = [
      [x0, y0, z],
      [x1, y0, z],
      [x1, y1, z],
      [x0, y1, z]
    ];
    if (up < 0) P.reverse();
    mb.tri3(col, P[0], P[1], P[2]);
    mb.tri3(col, P[0], P[2], P[3]);
  };
  if (o.near) {
    mb.tag('Ввод щита');
    for (const [side, [z, up]] of Object.entries(ends))
      for (const q of M.ent || []) {
        const used = list.some(c => c.side === side && c.entry.id === q.id);
        if (q.t === 'ko') {
          if (!used) disc(q.x, q.y, z + up * 0.2, up, q.d / 2, ENTRY_COL.line);
          disc(
            q.x,
            q.y,
            z + up * (used ? 0.2 : 0.35),
            up,
            q.d / 2 - (used ? 0 : 0.7),
            used ? ENTRY_COL.open : ENTRY_COL.shut
          );
          if (used && o.inside) disc(q.x, q.y, z - up * 1.9, -up, q.d / 2, ENTRY_COL.open);
          continue;
        }
        const [x0, x1] = q.x,
          [y0, y1] = q.y;
        if (q.t === 'slot') {
          for (const [zz, u] of [[z + up * 0.2, up], ...(o.inside ? [[z - up * 1.9, -up]] : [])]) {
            rect(x0, x1, y0, y1, zz, u, ENTRY_COL.open);
            for (let x = x0 + 7; x < x1; x += q.pitch)
              rect(x - 1.6, x + 1.6, y1 - 9, y1, zz + u * 0.15, u, ENTRY_COL.shut);
          }
        } else
          for (const r of [
            [x0, x1, y0, y0 + 0.6],
            [x0, x1, y1 - 0.6, y1],
            [x0, x0 + 0.6, y0, y1],
            [x1 - 0.6, x1, y0, y1]
          ])
            rect(...r, z + up * 0.2, up, ENTRY_COL.line);
      }
    // the knock-outs of the back
    for (const [x, z, d] of M.entBack || []) {
      const at = [x, M.back - 1.7, z0 + L.H / 2 + z];
      const P = Array.from({ length: 10 }, (_, k) => [
        at[0] + (d / 2) * Math.cos((Math.PI * k) / 5),
        at[1],
        at[2] + (d / 2) * Math.sin((Math.PI * k) / 5)
      ]);
      for (let k = 0; k < 10; k++) {
        const [a, b] = [P[k], P[(k + 1) % 10]],
          f = p => [at[0] + (p[0] - at[0]) * 0.94, at[1], at[2] + (p[2] - at[2]) * 0.94];
        mb.tri3(ENTRY_COL.line, a, b, f(b));
        mb.tri3(ENTRY_COL.line, a, f(b), f(a));
      }
    }
  }
  for (const c of list) {
    const [z, up] = ends[c.side],
      E = c.entry,
      r = c.od / 2;
    const q = (M.ent || []).find(p => p.id === E.id);
    if (o.near && q && q.t !== 'slot') {
      mb.tag('Сальник кабеля');
      wireTube(
        mb,
        [
          [E.x, E.y, z - up * 1.5],
          [E.x, E.y, z + up * 7]
        ],
        q.t === 'ko' && !q.multi ? q.d / 2 + 1 : r + 2.6,
        [ENTRY_COL.gland],
        8
      );
      disc(E.x, E.y, z + up * 7, up, q.t === 'ko' && !q.multi ? q.d / 2 + 1 : r + 2.6, ENTRY_COL.gland);
    }
    const to = c.w ? routeEndAt(c, e, z0, L.H) : null;
    mb.tag('Кабель (оболочка)');
    const pts = to
      ? [[E.x, E.y, z], [E.x, E.y, z + up * 14], [to[0], to[1], to[2] - up * 12], to]
      : [
          [E.x, E.y, z],
          [E.x, E.y, z + up * (c.w ? LINK : 60)]
        ];
    wireTube(mb, wireCurve(pts, c.od, 3, o.near ? 4 : 2).pts, r, [SHEATH], o.near ? 8 : 4);
  }
}
/** What the 3D of the panel depends on besides the panel itself: the cables of the plan and where their routes end. */
export function entriesKey(e) {
  const H = panelDims().H,
    z0 = (e.z || 1700) - H / 2;
  return (panelWires().cables || [])
    .map(
      c =>
        c.key +
        ':' +
        (c.entry ? c.entry.key : '') +
        ':' +
        c.od +
        ':' +
        (c.w ? (routeEndAt(c, e, z0, H) || []).map(Math.round) : '')
    )
    .join('|');
}
/* ---------- the drawing ---------- */
/**
 * The entries and the cables on the drawing of the front (SVG): at the edge of the box — the holes, over them the sheath with the group and the mark of the cable; a stub (no cable on the plan) — with a
 * dashed edge.
 * @param {object} L panelLayout()
 * @param {number} dx the shift of the panel on the drawing
 * @param {number} H height of the box on the drawing
 * @returns {string}
 */
export function entriesSvg(L, dx, H) {
  const f = v => Number((+v).toFixed(2)),
    ents = L.rec.meta.ent || [],
    cabs = panelWires(L).cables || [];
  let s = '';
  for (const side of ['t', 'b']) {
    const y = side === 't' ? -1.1 : H + 1.1,
      used = new Set(cabs.filter(c => c.side === side && c.entry).map(c => c.entry.id));
    for (const q of ents) {
      const [a, b] = (q.t === 'ko' ? [q.x - q.d / 2, q.x + q.d / 2] : q.x).map(v => v + L.W / 2 + dx);
      s += `<line x1="${Number(f(a))}" y1="${Number(f(y))}" x2="${Number(f(b))}" y2="${Number(f(y))}" stroke="${used.has(q.id) ? '#3a3e42' : '#a9b0b7'}" stroke-width="1.6"/>`;
    }
  }
  for (const c of cabs) {
    const x = c.X + dx,
      [y0, y1] = c.side === 't' ? [-27, 7.5] : [H - 7.5, H + 21],
      g = c.key === 'in' ? 'ввод' : c.g != null && c.g !== '' ? 'гр. ' + c.g : '',
      mark = c.w ? String(c.w.cable || '').replace(/^.*?(\d+\s*[×x]\s*[\d,.]+).*$/, '$1') : '',
      t = [g, mark].filter(Boolean).join(' · '),
      tip =
        (c.w ? c.w.cable : 'Кабеля на плане нет') +
        ', ' +
        (g || 'без группы') +
        (c.entry ? ', ' + entryName(ents, c.entry.key) : ''),
      fs = Math.min(4, c.od * 0.42, 50 / Math.max(6, t.length));
    s +=
      `<g class="pncab" data-cab="${esc(c.key)}"><title>${esc(tip)}</title>` +
      `<rect x="${Number(f(x - c.od / 2))}" y="${Number(f(y0))}" width="${Number(f(c.od))}" height="${Number(f(y1 - y0))}" rx="1" fill="${c.w ? '#3d4248' : '#6c737b'}" stroke="#1f2328" stroke-width="0.4"${c.w ? '' : ' stroke-dasharray="1.6 1.2"'}/>` +
      `<text transform="translate(${Number(f(x + fs * 0.36))} ${Number(f((y0 + y1) / 2))}) rotate(-90)" font-size="${Number(f(fs))}" fill="#ffffff" text-anchor="middle">${esc(t)}</text></g>`;
  }
  return s;
}
/* ---------- the plan ---------- */
/**
 * The entries of a panel for its symbol on the plan: the ones the cables of the plan come through and, on the side of the lines, the free knock-outs.
 * @param {object} d the device «Щит»
 * @returns {{p: {x: number, y: number}, r: number, used: boolean}[]}
 */
export function panelEntryMarks(d) {
  const by = new Map(),
    co = Math.cos(d.rot || 0),
    s = Math.sin(d.rot || 0);
  for (const q of panelPorts(d, linesUp() ? 't' : 'b')) by.set(q.k, { p: q.p, r: Math.min(10, q.d / 2), used: false });
  for (const { entry: E, od } of cablesByWire().values())
    if (E)
      by.set(E.key, {
        p: { x: d.p.x + E.x * co - E.y * s, y: d.p.y + E.x * s + E.y * co },
        r: od / 2,
        used: true
      });
  // a free place of a slot or a plate under a cable is not free
  const all = [...by.values()],
    used = all.filter(q => q.used);
  return all.filter(q => q.used || !used.some(o => Math.hypot(o.p.x - q.p.x, o.p.y - q.p.y) < o.r + q.r - 1));
}
/** The field «Ввод щита» of a cable of the plan that ends at the panel (XT.wire.fields), null — it does not end there. */
export function entryField(w) {
  const sel = w && w.type === 'wire' ? entryChoice(w) : null;
  return (
    sel && {
      l: 'Ввод щита',
      k: 'panelPort',
      sel,
      tip: 'Через какое отверстие корпуса кабель входит в щит. «Авто» — свободный ввод по порядку зажимов'
    }
  );
}
/** The end of a cable at the panel: 'fromPort' / 'toPort', '' — it does not end there. */
export const portKey = w => (atPanel(w, 'from') ? 'fromPort' : atPanel(w, 'to') ? 'toPort' : '');
/** Gives the cable an entry of the panel ('' — by the programme). */
export function entrySet(w, key) {
  const k = portKey(w);
  if (!k) return false;
  if (key) w[k] = String(key);
  else delete w[k];
  delete w.rt;
  return true;
}
/* ---------- checks ---------- */
/**
 * What is wrong with the entries: a cable larger than its hole, not enough entries on a side; a line without a cable on the plan; the places that the maker does not give.
 * @returns {{lvl: string, t: string, d: string}[]}
 */
export function entryChecks() {
  const out = [],
    L = panelLayout(),
    cabs = panelWires(L).cables || [],
    list = a =>
      a
        .map(c => (c.key === 'in' ? 'вводной кабель' : `кабель группы ${c.g ?? '—'}`) + (c.w ? ` №${c.w.id}` : ''))
        .join(', ');
  if (!cabs.length) return out;
  const real = cabs.filter(c => c.w),
    thick = real.filter(c => c.entry && c.entry.thick),
    over = real.filter(c => c.entry && c.entry.over),
    none = cabs.filter(c => !c.w && c.key !== 'in');
  if (thick.length)
    out.push({
      lvl: 'warn',
      t: 'Кабель толще ввода щита',
      d: `${list(thick)}: возьмите ввод больше (свойства кабеля, «Ввод щита») или другой корпус.`
    });
  if (over.length)
    out.push({
      lvl: 'warn',
      t: 'Не хватает вводов на стороне щита',
      d: `${list(over)}: ввод уже занят другим кабелем. Заведите часть кабелей с другой стороны или возьмите корпус больше.`
    });
  if (real.length && none.length)
    out.push({
      lvl: 'info',
      t: `Линии без кабеля на плане: ${none.map(c => c.g).join(', ')}`,
      d: 'В щите показана заглушка кабеля с подписью линии. Проложите кабель от щита на плане.'
    });
  if (S.x.panel.bars === 'open' && linesUp())
    out.push({
      lvl: 'warn',
      t: 'Открытые шины внизу, а кабели входят сверху',
      d: 'Нули и земля каждой линии идут через весь щит и теснят друг друга. Клеммы в ряд встанут наверху, у кабелей.',
      acts: [
        {
          l: 'Клеммы в ряд',
          run: () => {
            pushUndo();
            S.x.panel.bars = 'row';
            changed();
          }
        }
      ]
    });
  if ((L.rec.meta.ent || []).some(q => q.est))
    out.push({
      lvl: 'info',
      t: 'Места вводов корпуса условные',
      d: 'Изготовитель не даёт размеров вводов этого корпуса: отверстия сверлят по месту.'
    });
  return out;
}
/** The entries of the panel are snap points of the plan, as the entries of a junction box. Called once by app/boot.js. */
export function initPanelEntries() {
  const prev = snapHooks.ports;
  snapHooks.ports = (w, R) => {
    const out = prev ? prev(w, R) : [],
      d = panelDev(),
      far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    if (d && far(d.p, w) < R + 400)
      for (const side of ['t', 'b'])
        for (const q of panelPorts(d, side))
          if (far(q.p, w) <= R && !out.some(o => far(o.p, q.p) < 0.5)) out.push({ p: P(q.p.x, q.p.y), z: q.z, n: q.n });
    return out;
  };
}
