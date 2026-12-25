/**
 * blocks/electrical/panel-strips
 *
 * The terminals N and PE of the panel (pb1; the owner, 2026-12-24: everything lies along the row, no upright bars). A device `nbus` / `pebus` of the panel is a strip of places of one role; what it is built
 * of is chosen for the whole panel (`S.x.panel.bars`, `STRIP_TYPES`):
 * - 'row' (the default) — rail terminals side by side: a terminal per wire, by its section, two end stops, the end plates on the open side, the jumpers of the groups N;
 * - 'quick' — quick-connect blocks along the rail, a block per group N;
 * - 'open' — open brass bars on insulators on the back of the box under the last row, a bar per group N (`barLevels`).
 * The lines N behind an RCD are a group of their own (its N must not meet the N of another RCD).
 *
 * A strip is a list of places (`stripPlans`): what comes to each (the feed, the line of a breaker, a link to the next part, a wire drawn by hand) and the models it is built of. The place i has the
 * keys `<id>|<2i>|bus` (the clamp on top) and `<id>|<2i + 1>|bus` (at the bottom; blocks and open bars have only this one). The models are data of tools/sc-pe.py (`em-kl-*`, `em-bk-b*`, `em-sho-*`).
 */
import { S } from '../../core/document.js';
import { surfDesc } from '../../core/surface.js';
import { libModel, libModelInfo, libModelPut } from '../catalog/index.js';
import { brkA, cableMm, groupOf } from '../routing/index.js';
import { esc } from '../uikit/index.js';
import { DIN_FINE, dinKind, dinRole, dinStages, modPoles } from './index.js';
import { linesUp, stripsUp } from './panel-entries.js';

/** What the terminals N and PE are: key → the name in the choice. */
export const STRIP_TYPES = { row: 'Клеммы в ряд', quick: 'Быстрозажимные блоки', open: 'Открытые шины под рядом' };
/** The kind of the terminals of the panel. */
export const stripType = () => (STRIP_TYPES[S.x.panel.bars] ? S.x.panel.bars : 'row');
const ROLE = { nbus: 'N', pebus: 'PE' };
/** The role of a strip by its kind: 'N' / 'PE'. */
export const stripRole = k => ROLE[k];

/** Smallest section (mm²) of the table of the permissible current of the programme (checks of the panel) for the current A; the largest of the table above it. */
const PW_IDOP = [
  [1.5, 17],
  [2.5, 25],
  [4, 35],
  [6, 42],
  [10, 60]
];
/** Section of the wire at a module, mm²: the cable of its groups, else by the rating (PW_IDOP); 0 — unknown (a bus bar, a terminal block). */
export function modSection(m) {
  const g = (m.g || []).map(n => cableMm(groupOf(n).cable) || 0).filter(Boolean);
  if (g.length) return Math.max(...g);
  const A = brkA(String(m.r || ''));
  if (!A) return 0;
  return (PW_IDOP.find(r => r[1] >= A) || PW_IDOP[PW_IDOP.length - 1])[0];
}
/** Number of poles of a device by its own width (`m.wd`), else of its kind. */
const polesOf = m => modPoles(m.k, +m.wd || (dinKind(m.k) || { w: 1 }).w);
/**
 * Who feeds whom in the panel: heads — the input chain, main — the input device, F — the last device of the chain (the feeder of the groups), rcds — the RCDs of the groups, src(m) — the feeder of a breaker.
 * @param {object[]} mods devices of the panel
 * @returns {{heads: object[], main: object|undefined, F: object|undefined, rcds: object[], src: function(object): object}}
 */
export function panelFeed(mods) {
  const heads = [];
  for (const m of mods) {
    if (dinRole(m.k, 'head') || dinRole(m.k, 'sur') || m.head) heads.push(m);
    else if (heads.length) break;
  }
  const main = heads.find(m => !dinRole(m.k, 'sur')) || mods.find(m => dinRole(m.k, 'brk'));
  const chain = heads.filter(m => m !== main && !dinRole(m.k, 'sur')),
    F = chain[chain.length - 1] || main,
    rcds = mods.filter(m => dinRole(m.k, 'rcd') && !heads.includes(m));
  return { heads, main, F, rcds, src: m => rcds.find(r => (r.g || []).some(g => (m.g || []).includes(g))) || F };
}
/** The places the scheme of the panel needs for a kind: the groups [{ g — the id of the feeder ('PE' for PE), slots: [{ t: 'feed' | 'line', id, mm }] }]. */
function stripNeed(k, mods) {
  const f = panelFeed(mods),
    lines = mods.filter(m => dinRole(m.k, 'brk') && m !== f.main && !f.heads.includes(m) && (m.g || []).length),
    line = m => ({ t: 'line', id: m.id, mm: modSection(m) || 2.5 });
  const feed = m => ({ t: 'feed', id: m.id, mm: modSection(m) || 2.5 });
  if (k === 'pebus') return [{ g: 'PE', slots: [...(f.main ? [feed(f.main)] : []), ...lines.map(line)] }];
  const out = [];
  for (const s of new Set([...f.rcds, f.F])) {
    const own = lines.filter(m => polesOf(m) === 1 && f.src(m) === s);
    if (s && own.length) out.push({ g: s.id, slots: [...(polesOf(s) > 1 ? [feed(s)] : []), ...own.map(line)] });
  }
  if (!out.length && f.F && polesOf(f.F) > 1) out.push({ g: f.F.id, slots: [feed(f.F)] });
  return out;
}
/** The library records of the models of a family, the smaller first. */
const stripRecs = ids => ids.map(libModelInfo).filter(Boolean);
/** The terminals of the row. */
const TERMS = () => stripRecs(['em-kl-25', 'em-kl-60', 'em-kl-160']);
/** The quick blocks. */
const BLOCKS = () => stripRecs([6, 10, 14, 18, 22, 26].map(n => 'em-bk-b' + n));
/** The open bars. */
const BARS = () => stripRecs([8, 12, 16, 24].map(n => 'em-sho-' + n));
/** Gap between two blocks / bars side by side, mm. */
const GAP = 1;
/** A wire of this section and less goes into a spring of a block, a thicker one — under a screw (the instruction of the sample), mm². */
const SPRING_MM = 4;
/** The terminal for a section, mm². */
const termFor = mm => {
  const L = TERMS();
  return L.find(r => r.meta.wire[1] >= mm) || L[L.length - 1];
};
/** The block for the places of a group: the smallest with enough clamps, the thick wires — under the screws; null — there is none so big. */
const blockFor = list => {
  const b = list.filter(p => p.mm > SPRING_MM).length;
  return BLOCKS().find(
    r => r.meta.places.screw >= b && r.meta.places.screw + r.meta.places.spring >= Math.max(list.length, 1)
  );
};
/** Is the group too big for one block / bar. */
const tooBig = (type, list) =>
  type === 'quick' ? !blockFor(list) : type === 'open' ? list.length > BARS().slice(-1)[0].meta.strip.n : false;
/**
 * Cuts the groups of a kind into parts: a part per device of the kind (`cnt`), about equal, at the edge of a group when there is one near; a group too big for one block or bar — into several. The parts of
 * one group are joined by a wire: a place `link` in both.
 * @returns {{g: string, slots: object[]}[][]} the groups of every device
 */
function stripCut(groups, cnt, type) {
  const all = groups.flatMap(g => g.slots.map(s => ({ ...s, g: g.g }))),
    n = all.length,
    marks = new Set();
  const edge = i => i > 0 && i < n && all[i].g !== all[i - 1].g;
  for (let j = 1; j < cnt; j++) {
    const c = Math.round((j * n) / cnt);
    let best = c;
    for (let d = 0; d <= n / cnt / 2; d++)
      if (edge(c - d) || edge(c + d)) ((best = edge(c - d) ? c - d : c + d), (d = n));
    if (best > 0 && best < n) marks.add(best);
  }
  const parts = [[]];
  let ln = 0;
  all.forEach((s, i) => {
    let P = parts[parts.length - 1],
      G = P[P.length - 1];
    if (marks.has(i)) parts.push((P = []));
    const same = G && G.g === s.g;
    const full = same && P.length && tooBig(type, [...G.slots, s, { mm: G.slots[0].mm }]);
    if (!P.length || !same || full) {
      const N = { g: s.g, slots: [] };
      if (same) {
        const l = { t: 'link', id: `${s.g}~${ln++}`, mm: G.slots[0].mm };
        G.slots.push(l);
        N.slots.push({ ...l });
      }
      P.push((G = N));
    }
    G.slots.push(s);
  });
  while (parts.length < cnt) parts.push([]);
  return parts;
}
/** The places of the strip that wires drawn by hand take: number of the place → section. */
function byHand(id, mods) {
  const out = new Map();
  for (const w of S.x.panel.wires || [])
    for (const [e, o] of [
      [w.a, w.b],
      [w.b, w.a]
    ]) {
      const [i, n, t] = String(e).split('|');
      if (i !== id || t !== 'bus') continue;
      const m = mods.find(q => q.id === String(o).split('|')[0]);
      out.set(n >> 1, Math.max(out.get(n >> 1) || 0, (m && !ROLE[m.k] && modSection(m)) || 2.5));
    }
  return out;
}
let STRIP_MEMO = { key: '', plans: null };
/**
 * The strips of the panel: id of the device → { k, role, type, places: [{ i, g, t: 'feed'|'line'|'link'|'man'|'spare', id, mm }], units, w } — `units` — what it is built of (`stripBuild`), w — the width along the rail,
 * mm; for the open bars — a unit per bar, w — 0 (they do not take the rail).
 * @param {object[]} [mods]
 * @param {string} [type]
 * @returns {Map<string, object>}
 */
export function stripPlans(mods = S.x.panel.mods || [], type = stripType()) {
  // a quick block has its clamps on one side: when the cables come from above, it stands upside down
  const flip = type === 'quick' && linesUp() && stripsUp();
  const key = JSON.stringify([
    type,
    flip,
    mods.map(m => [m.id, m.k, m.g, m.r, m.wd, m.head]),
    S.x.panel.wires,
    (S.elec.groups || []).map(g => [g.n, g.cable, g.brk])
  ]);
  if (STRIP_MEMO.key === key) return STRIP_MEMO.plans;
  const out = new Map();
  for (const k of Object.keys(ROLE)) {
    const own = mods.filter(m => m.k === k);
    if (!own.length) continue;
    const parts = stripCut(stripNeed(k, mods), own.length, type);
    own.forEach((m, j) => {
      const man = byHand(m.id, mods),
        places = [],
        free = () => {
          while (man.has(places.length)) {
            const i = places.length;
            places.push({ i, g: i ? places[i - 1].g : (parts[j][0] || { g: '' }).g, t: 'man', id: '', mm: man.get(i) });
          }
        };
      for (const G of parts[j]) {
        // the thick wires first: the smaller terminals follow them (fewer end plates); the feed before the lines of its size
        const L = G.slots.map((s, q) => [s, q]).sort((a, b) => termSize(b[0].mm) - termSize(a[0].mm) || a[1] - b[1]);
        for (const [s] of L) {
          free();
          places.push({ ...s, i: places.length, g: G.g });
        }
      }
      while (places.length <= Math.max(0, ...man.keys())) {
        free();
        if (places.length <= Math.max(0, ...man.keys()))
          places.push({ i: places.length, g: (places[places.length - 1] || { g: '' }).g, t: 'spare', id: '', mm: 2.5 });
      }
      free();
      out.set(m.id, { k, role: ROLE[k], type, places, ...stripBuild(type, places, ROLE[k]), flip });
    });
  }
  STRIP_MEMO = { key, plans: out };
  return out;
}
/** The size of the terminal for a section, mm². */
const termSize = mm => termFor(mm).meta.sec;
/** The lengths of the jumpers of one chain over c terminals: the neighbours of the chain share a terminal (its second slot). */
function jumperChain(c) {
  const out = [];
  let left = c;
  while (left > 1) {
    const k = [10, 5, 3, 2].find(q => q <= left);
    out.push(k);
    left -= k - 1;
  }
  return out;
}
/**
 * What a strip is built of.
 * @param {string} type
 * @param {object[]} places
 * @param {string} role
 * @returns {{w: number, units: {id: string, x: number, places: object[], [key: string]: *}[], jumps: object[], clamps: object[], z: number[]}} units — the models at x mm from the left end of the strip (an open bar — from
 *   its own left end); clamps — [{ i, u — the unit, port, top }]; z — how far it reaches below / above the axis of the rail
 */
function stripBuild(type, places, role) {
  const units = [],
    jumps = [],
    clamps = [],
    segs = [];
  let x = 0;
  const add = (rec, o) => {
    const u = { id: rec.id, x, ...o };
    units.push(u);
    x += rec.meta.w;
    return u;
  };
  const port = (rec, id) => (rec.ports || []).find(p => p.id === id);
  for (const p of places) {
    const s = segs[segs.length - 1];
    if (s && s[0].g === p.g && !(type !== 'row' && p.t === 'link' && s.some(q => q.t === 'link' && q.id === p.id)))
      s.push(p);
    else segs.push([p]);
  }
  if (type === 'row') {
    const stop = libModelInfo('em-kl-fix');
    add(stop, {});
    let last = 0;
    for (const s of segs) {
      const T = s.map(p => {
        const rec = termFor(p.mm);
        // the open side of a terminal is its left one: a plate at the start and over a smaller neighbour
        if (rec.meta.sec > last) add(libModelInfo(rec.id.replace('kl-', 'kl-kr-')), {});
        last = rec.meta.sec;
        const u = add(rec, { p });
        clamps.push({ i: p.i, u, port: port(rec, 't0'), top: true }, { i: p.i, u, port: port(rec, 'b0'), top: false });
        return { u, rec };
      });
      if (role !== 'N') continue; // the terminals PE are joined by the rail
      let slot = 1;
      const jump = (a, b) => {
        const A = T[a],
          B = T[b],
          q = port(A.rec, 'j' + slot),
          r = port(B.rec, 'j' + slot);
        jumps.push({
          k: b - a + 1,
          sec: A.rec.meta.sec,
          to: B.rec.meta.sec,
          x0: A.u.x + q.p[0],
          x1: B.u.x + r.p[0],
          z: (q.p[2] + r.p[2]) / 2,
          d: Math.min(-q.p[1], -r.p[1])
        });
        slot = 1 - slot;
      };
      for (let a = 0; a < T.length; ) {
        let b = a;
        while (b + 1 < T.length && T[b + 1].rec === T[a].rec) b++;
        for (const k of jumperChain(b - a + 1)) {
          jump(a, a + k - 1);
          a += k - 1;
        }
        if (b + 1 < T.length) jump(b, b + 1);
        a = b + 1;
      }
    }
    add(stop, {});
  } else
    for (const s of segs.length ? segs : [[]]) {
      const quick = type === 'quick',
        L = quick ? BLOCKS() : BARS(),
        rec = quick ? blockFor(s) || L[L.length - 1] : L.find(r => r.meta.strip.n >= s.length) || L[L.length - 1];
      if (units.length) x += GAP;
      const u = add(rec, { places: s });
      const w = rec.ports.filter(p => p.s === 'terminal'),
        thick = quick ? w.filter(p => p.id[0] === 'v') : [],
        thin = quick ? w.filter(p => p.id[0] === 'w') : w;
      for (const p of s) {
        const q = quick && p.mm > SPRING_MM ? thick.shift() || thin.shift() : thin.shift() || thick.shift();
        if (q) clamps.push({ i: p.i, u, port: q, top: false });
      }
      u.spare = [...thin, ...thick];
    }
  // the clamps nobody takes stay for the wires drawn by hand
  let i = places.length;
  for (const u of units) for (const q of u.spare || []) clamps.push({ i: i++, u, port: q, top: false });
  const zs = units.map(u => libModelInfo(u.id).meta.z).filter(Boolean);
  return {
    w: type === 'open' ? 0 : x,
    units,
    jumps,
    clamps,
    z: zs.length ? [Math.min(...zs.map(z => z[0])), Math.max(...zs.map(z => z[1]))] : [-7.5, 7.5]
  };
}
/** Width of a strip in modules of 17.5 mm, by halves; 0 — it does not stand on the rail. */
export function stripModules(m, type) {
  const P = stripPlans(S.x.panel.mods, type).get(m.id);
  return P && P.w ? Math.ceil(((P.w + 0.2) / 17.5) * 2 - 1e-9) / 2 : 0;
}
/** The open bars under the last row: the axis of the first level below the axis of the rail, the pitch of the levels, the room below the last one, the gap to the walls of the box, mm. */
const LEVEL = { y0: 70, pitch: 27, end: 21, side: 8 };
/**
 * The places of the open bars on the back of the box, level by level from the row down, in the order N, PE; every level in the middle.
 * @param {number} W width of the box, mm
 * @param {number} under from the axis of the last rail to the bottom of the box, mm
 * @param {object[]} [mods]
 * @returns {{levels: {y: number, items: {m: object, u: object, x: number, w: number}[]}[], fit: boolean}} y — below the axis of the rail, x — from the left wall
 */
export function barLevels(W, under, mods = S.x.panel.mods || []) {
  const plans = stripPlans(mods, 'open'),
    room = W - 2 * LEVEL.side,
    levels = [];
  for (const k of ['nbus', 'pebus'])
    for (const m of mods.filter(q => q.k === k))
      for (const u of plans.get(m.id).units) {
        const w = libModelInfo(u.id).meta.w;
        let l = levels.find(q => q.w + 6 + w <= room);
        if (!l) levels.push((l = { w: -6, its: [] }));
        l.its.push({ m, u, x: l.w + 6, w });
        l.w += 6 + w;
      }
  return {
    fit: !levels.length || LEVEL.y0 + (levels.length - 1) * LEVEL.pitch + LEVEL.end <= under + 0.01,
    levels: levels.map((l, i) => ({
      y: LEVEL.y0 + i * LEVEL.pitch,
      items: l.its.map(q => ({ ...q, x: q.x + (W - l.w) / 2 }))
    }))
  };
}
/**
 * The clamps of a strip in the coordinates of the panel 3D: a clamp is a point and a direction, the routing knows nothing else about it.
 * @param {object} P the strip (`stripPlans`)
 * @param {number} x0 its left end (an open bar — the end of the bar)
 * @param {number} zr axis of the rail / of the bar
 * @param {number} yS the plane it stands on: the flanges of the rail / the back of the box
 * @param {object} [u] the bar only
 * @returns {{k: number, x: number, y: number, z: number, g: -1|1, dz: number, front: boolean, edge: number, depth: number, sx: number, sy: number}[]} k — the number in the key; g — −1 the wire leaves up, +1 down;
 *   front — the wire is put in from the face; edge — how far the body reaches from the axis to that side, mm
 */
export function stripClamps(P, x0, zr, yS, u = null) {
  return P.clamps
    .filter(c => !u || c.u === u)
    .map(c => {
      const p = c.port,
        front = Math.abs(p.dir[1]) > 0.7,
        f = P.flip ? -1 : 1,
        g = (c.top ? -1 : 1) * f,
        z = libModelInfo(c.u.id).meta.z || P.z,
        x = (u ? 0 : c.u.x) + p.p[0];
      return {
        k: 2 * c.i + (c.top ? 0 : 1),
        x: x0 + (P.flip ? P.w - x : x),
        y: yS + p.p[1],
        z: zr + f * p.p[2],
        g,
        dz: g,
        front,
        edge: g * f < 0 ? z[1] : -z[0],
        depth: p.depth,
        sx: p.size[0],
        sy: p.size[1]
      };
    });
}
/* ---------- the list of parts ---------- */
/** A number as the lists write it: 2,5. */
const mmNum = v => String(v).replace('.', ',');
/**
 * The parts of the strips for the list of parts and the specification (the internal articles, no maker).
 * @param {object[]} [mods]
 * @param {string} [type]
 * @returns {{art: string, name: string, q: number}[]}
 */
export function stripParts(mods = S.x.panel.mods || [], type = stripType()) {
  const out = new Map(),
    put = (art, name, q = 1) => {
      const r = out.get(art) || out.set(art, { art, name, q: 0 }).get(art);
      r.q += q;
    };
  for (const P of stripPlans(mods, type).values()) {
    for (const u of P.units) {
      const M = libModelInfo(u.id).meta;
      if (u.p) put(M.art.replace('{роль}', P.role), `Клемма ${P.role} на рейку, ${mmNum(M.sec)} мм²`);
      else if (u.id === 'em-kl-fix') put('ЭМ-КЛ-ФК', 'Фиксатор концевой на рейку');
      else if (M.for) {
        const s = mmNum(libModelInfo(M.for).meta.sec);
        put('ЭМ-КЛ-КР-' + s, `Крышка торцевая для клемм ${s} мм²`);
      } else if (P.type === 'quick')
        put(M.art.replace('{роль}', P.role), `Клеммный блок быстрозажимной ${P.role}, ${M.strip.n} мест`);
      else {
        put(M.art.replace('{роль}', P.role), `Шина открытая ${P.role} на двух изоляторах, ${M.strip.n} отверстий`);
      }
    }
    for (const j of P.jumps)
      if (j.sec !== j.to)
        put(`ЭМ-КЛ-ПМ-${mmNum(j.sec)}/${mmNum(j.to)}`, `Перемычка с клеммы ${mmNum(j.sec)} на ${mmNum(j.to)} мм²`);
      else
        put(
          `ЭМ-КЛ-ПМ-${mmNum(j.sec)}-${j.k}`,
          `Перемычка на ${j.k} ${j.k < 5 ? 'клеммы' : 'клемм'} ${mmNum(j.sec)} мм²`
        );
  }
  return [...out.values()];
}
/** The article of a strip in the list of the devices: of its blocks and bars; a row of terminals — of the role and the number of terminals. */
export function stripArt(m, mods) {
  const P = stripPlans(mods).get(m.id);
  if (!P) return '';
  if (P.type === 'row') return `ЭМ-КЛ-${P.role}, ${P.places.length} шт`;
  return [...new Set(P.units.map(u => libModelInfo(u.id).meta.art.replace('{роль}', P.role)))].join(', ');
}
/* ---------- 3D ---------- */
/** The models the strips of the panel are drawn with (for the 3D key of the panel). */
export function stripModels(mods) {
  const ids = new Set();
  for (const P of stripPlans(mods).values()) {
    P.units.forEach(u => ids.add(u.id));
    P.jumps.forEach(j => ids.add('em-kl-pm-' + j.k));
  }
  return [...ids];
}
/** The parts of the near stage of the models of tools/sc-pe.py. */
const STRIP_NEAR = ['near', 'ins', 'pit', 'acc', 'str', 'leg', 'met', 'wht'];
/** Puts a model with the colours of its role; the metal shines (`meta.fin`). */
function putModel(mb, id, role, map, tag) {
  const m = libModel(id),
    M = libModelInfo(id).meta,
    C = (M.colors || {})[role] || {};
  if (!m) return false;
  for (const p of STRIP_NEAR) {
    if (!m.parts[p]) continue;
    if (p === 'met') mb.surf(surfDesc('metal'));
    libModelPut(mb, m, [p], map, false, C[p], true, { ownLod: true, tag });
    if (p === 'met') mb.surf(null);
  }
  return true;
}
/**
 * The print of a strip: one picture for all its plates — [marks, places] in the frame of the strip (x from its left end, z from the axis).
 * @returns {{z: number[], marks: Array, q: number[][]}|null}
 */
function stripPrint(P, units) {
  const its = units
    .filter(u => u.p || u.places)
    .map(u => [u, libModelInfo(u.id).meta])
    .filter(([, M]) => M.print);
  if (!its.length) return null;
  const z = [Math.min(...its.map(([, M]) => M.print.z[0])), Math.max(...its.map(([, M]) => M.print.z[1]))],
    marks = [],
    q = [];
  for (const [u, M] of its) {
    const C = (M.colors || {})[P.role] || {},
      art = (M.art || '').replace('{роль}', P.role),
      dz = z[1] - M.print.z[1];
    for (const [a, b, d, c, e, f] of M.print.q) {
      q.push([u.x + a, b, d, u.x + c, e, f]);
      // the paper of a coloured body
      if (!u.p)
        marks.push([
          'f',
          +(u.x + a - 0.2).toFixed(2),
          +(z[1] - e - 0.2).toFixed(2),
          +(c - a + 0.4).toFixed(2),
          +(e - b + 0.4).toFixed(2),
          C.ins
        ]);
    }
    for (const [t, x, y, h, s, bold, al, c] of M.marks)
      marks.push([
        t,
        +(u.x + x).toFixed(2),
        +(y + dz).toFixed(2),
        h,
        s
          .replace('{арт}', art)
          .replace('{роль}', P.role)
          .replace('{n}', u.p ? String(u.p.i + 1) : ''),
        bold,
        al,
        c === 'ink' ? C.ink || '#33383d' : c
      ]);
  }
  return { z, marks, q };
}
/** The strip far from the camera: a body per run of equal models, over it — the seams, the clamps, the white plates (`fine`). */
function stripPlain(mb, P, units, at, fine) {
  const runs = [];
  for (const u of units) {
    const M = libModelInfo(u.id).meta,
      r = runs[runs.length - 1];
    if (r && r.id === u.id && Math.abs(r.x1 - u.x) < 0.01) ((r.x1 = u.x + M.w), r.us.push(u));
    else runs.push({ id: u.id, x0: u.x, x1: u.x + M.w, us: [u], M });
  }
  const box = (x0, d0, z0, x1, d1, z1, c) => {
    const a = at(x0, -d1, z0),
      b = at(x1, -d0, z1);
    mb.box(Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2]), Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2]), c);
  };
  const quad = (x0, z0, x1, z1, d, c) => {
    const a = at(x0, -d, z0),
      b = at(x1, -d, z1);
    mb.tri3(c, a, [b[0], a[1], a[2]], b);
    mb.tri3(c, a, b, [a[0], a[1], b[2]]);
  };
  for (const { id, x0, x1, us, M } of runs) {
    const C = (M.colors || {})[P.role] || { ins: '#8d9398', acc: '#8d9398', pit: '#5c6166' };
    if (id.startsWith('em-sho')) {
      box(M.bar[0], M.bar[2], -M.bar[4], M.bar[1], M.bar[3] + 1.2, M.bar[4], '#b8963e');
      box(x0, 0, -7.5, x0 + 29, 12, 7.5, C.ins);
      box(x1 - 29, 0, -7.5, x1, 12, 7.5, C.ins);
      continue;
    }
    const z = M.z || [-21, 21],
      d = id === 'em-kl-fix' ? 28 : M.for ? 28 : (M.bd || 30) - (us[0].p ? 3.5 : 1);
    box(x0, 0, z[0], x1, d, z[1], C.ins);
    if (!us[0].p) continue;
    if (P.role === 'PE') {
      quad(x0, 14.5, x1, 19.5, d + 0.1, C.acc);
      quad(x0, -11, x1, -7, d + 0.1, C.acc);
    }
    if (!fine) quad(x0, 7.4, x1, 13.8, d + 0.15, '#f3f4f0');
    else
      for (const u of us) {
        const T = libModelInfo(u.id),
          c = u.x + T.meta.w / 2;
        if (u !== us[0]) quad(u.x - 0.12, z[0], u.x + 0.12, z[1], d + 0.12, C.pit);
        for (const p of T.ports)
          if (p.s === 'terminal') quad(c - 1.5, p.p[2] - 1.5, c + 1.5, p.p[2] + 1.5, d + 0.2, '#2f3338');
        quad(u.x + 0.5, T.meta.print.z[0], u.x + T.meta.w - 0.5, T.meta.print.z[1], d + 0.2, '#f3f4f0');
      }
  }
}
/**
 * A strip (or one open bar) in 3D by the models of its units.
 * @param {object} mb mesh builder
 * @param {object} P the strip (`stripPlans`)
 * @param {number} x0 left end
 * @param {number} zr axis of the rail / of the bar
 * @param {number} yS the plane it stands on
 * @param {{cell?: object|null, mode?: string}} o stages (`dinStages`)
 * @param {object} [bar] the unit of an open bar
 */
export function strip3D(mb, P, x0, zr, yS, o, bar = null) {
  const units = bar ? [{ ...bar, x: 0 }] : P.units,
    tag = bar ? 'Шина открытая ' + P.role : P.type === 'quick' ? 'Клеммный блок ' + P.role : 'Клеммы ' + P.role,
    at = (x, y, z) => (P.flip ? [x0 + P.w - x, yS + y, zr - z] : [x0 + x, yS + y, zr + z]);
  const near = () => {
    mb.tag(tag);
    let all = true;
    for (const u of units) all = putModel(mb, u.id, P.role, (x, y, z) => at(u.x + x, y, z), tag) && all;
    if (!all) return void stripPlain(mb, P, units, at, true);
    if (!bar)
      for (const j of P.jumps) {
        const m = libModel('em-kl-pm-' + j.k);
        if (!m) continue;
        const J = libModelInfo('em-kl-pm-' + j.k).meta,
          s = (j.x1 - j.x0) / (J.pitch * (j.k - 1));
        libModelPut(
          mb,
          m,
          ['near'],
          (x, y, z) => at(j.x0 + (x - 1.7) * s, y + 26.8 - j.d, z - 2.5 + j.z),
          false,
          undefined,
          true,
          {
            ownLod: true,
            tag: 'Перемычка'
          }
        );
      }
    print();
  };
  const print = () => {
    const pr = stripPrint(P, units);
    if (!pr || P.flip) return;
    const w = Math.max(...units.map(u => u.x + libModelInfo(u.id).meta.w)),
      a0 = at(0, 0, pr.z[0]),
      h = pr.z[1] - pr.z[0];
    mb.tag(tag);
    mb.surf(surfDesc('print', { lab: JSON.stringify([['s', w, h], ...pr.marks]), sz: [w, h] }));
    mb.surfAt(a0[0], 0, a0[2]);
    for (const [a, b, d, c, e, f] of pr.q) {
      const p = at(a, -d - 0.06, b),
        q = at(c, -f - 0.06, e);
      mb.tri3('#ffffff', p, [q[0], p[1], p[2]], q);
      mb.tri3('#ffffff', p, q, [p[0], q[1], q[2]]);
    }
    mb.surf(null);
    mb.surfAt(0, 0, 0);
  };
  const plain = fine => {
    mb.tag(tag);
    stripPlain(mb, P, units, at, fine);
  };
  if (o.cell && o.mode !== 'mid') {
    mb.spot({ ...o.cell, k: o.cell.k + '-fine', a: DIN_FINE, b: o.cell.a });
    mb.lod('n');
    near();
    mb.lod('m');
    plain(true);
    mb.lod('');
    mb.spot(null);
  }
  dinStages(mb, o, s => {
    if (s === 'near') return void (o.cell ? 0 : near());
    plain(false);
  });
}
/* ---------- the drawing ---------- */
/**
 * A strip (or one open bar) on the drawing of the front: the units at their places, the numbers of the terminals, the colour of the role.
 * @param {object} P the strip
 * @param {number} X left end, mm of the drawing
 * @param {number} Y the axis of the rail / of the bar
 * @param {boolean} on selected
 * @param {object} [bar] the unit of an open bar
 * @returns {string} SVG
 */
export function stripSvg(P, X, Y, on, bar = null) {
  const f = v => Number((+v).toFixed(2)),
    units = bar ? [{ ...bar, x: 0 }] : P.units;
  const rect = (x, y, w, h, c, st = '#3f454c', sw = 0.3, rx = 0.6) =>
    `<rect x="${Number(f(x))}" y="${Number(f(y))}" width="${Number(f(w))}" height="${Number(f(h))}" rx="${Number(f(rx))}" fill="${esc(c)}" stroke="${esc(st)}" stroke-width="${Number(f(sw))}"/>`;
  const hole = (x, y, r, c = '#23272b') =>
    `<circle cx="${Number(f(x))}" cy="${Number(f(y))}" r="${Number(f(r))}" fill="${esc(c)}"/>`;
  const text = (x, y, t, h, c, b = 0) =>
    `<text x="${Number(f(x))}" y="${Number(f(y))}" font-size="${Number(f(h))}"${b ? ' font-weight="700"' : ''} fill="${esc(c)}" text-anchor="middle">${esc(t)}</text>`;
  if (P.flip && !bar)
    return `<g transform="rotate(180 ${Number(f(X + P.w / 2))} ${Number(f(Y))})">${stripSvg({ ...P, flip: false }, X, Y, on)}</g>`;
  let s = '',
    x1 = 0;
  for (const u of units) {
    const R = libModelInfo(u.id),
      M = R.meta,
      C = (M.colors || {})[P.role] || {},
      x = X + u.x,
      w = M.w,
      z = M.z || [-21, 21];
    x1 = Math.max(x1, u.x + w);
    if (u.id.startsWith('em-sho')) {
      s +=
        rect(x, Y - 7.5, 29, 15, C.ins, '#3f454c', 0.3, 7.5) +
        rect(x + w - 29, Y - 7.5, 29, 15, C.ins, '#3f454c', 0.3, 7.5);
      s += rect(x + M.bar[0], Y - 4, M.bar[1] - M.bar[0], 8, '#d4a93a', '#7a5c14');
      for (const p of R.ports)
        if (p.s === 'screw')
          s += `<circle cx="${Number(f(x + p.p[0]))}" cy="${Number(f(Y))}" r="2.7" fill="#dfe2e4" stroke="#59616a" stroke-width="0.3"/><path d="M${Number(f(x + p.p[0] - 1.9))} ${Number(f(Y))}h3.8" stroke="#3f454c" stroke-width="0.5"/>`;
      s += text(x + 12.7, Y + 1.6, P.role, 4, C.ink || '#33383d', 1);
    } else if (u.p) {
      s += rect(x, Y - z[1], w, z[1] - z[0], C.ins);
      if (P.role === 'PE')
        s +=
          rect(x + 0.15, Y - 20.5, w - 0.3, 6, C.acc, C.acc, 0) +
          rect(x + 0.15, Y + 6.5, w - 0.3, 4.5, C.acc, C.acc, 0);
      for (const p of R.ports)
        if (p.s === 'terminal') s += hole(x + w / 2, Y - p.p[2], Math.min(p.size[0] / 2, w / 2 - 0.5));
      s +=
        rect(x + 0.4, Y - 13.8, w - 0.8, 6.4, '#ffffff', '#9aa1a9', 0.2) +
        text(x + w / 2, Y - 9.2, u.p.i + 1, u.p.i > 8 ? 3 : 3.8, '#1f2328', 1);
    } else if (u.places) {
      s += rect(x, Y - z[1], w, z[1] - z[0], C.ins);
      for (const p of R.ports)
        if (p.id[0] === 'v')
          s += `<circle cx="${Number(f(x + p.p[0]))}" cy="${Number(f(Y - 1.5))}" r="3.6" fill="#cfd4d9" stroke="#59616a" stroke-width="0.4"/><path d="M${Number(f(x + p.p[0] - 2.2))} ${Number(f(Y - 1.5))}h4.4M${Number(f(x + p.p[0]))} ${Number(f(Y - 3.7))}v4.4" stroke="#3f454c" stroke-width="0.5"/>`;
      s += rect(x + 1, Y + 11.5, w - 2, z[0] * -1 - 11.5, '#eceee9', '#9aa1a9', 0.2);
      for (const p of R.ports) if (p.id[0] === 'w') s += hole(x + p.p[0], Y + 14, 1.3);
      s += text(x + w / 2, Y - 8.2, P.role + ' ' + M.strip.n, 4, C.ink || '#33383d', 1);
    } else s += rect(x, Y - 20, w, 41, M.for ? '#7d8489' : '#a4aaaf');
  }
  for (const j of bar ? [] : P.jumps)
    s += rect(X + j.x0 - 1.7, Y - j.z - 1.6, j.x1 - j.x0 + 3.4, 3.2, '#e0602a', '#9c3f18', 0.3, 0.8);
  const h = P.type === 'open' ? 7.5 : Math.max(P.z[1], -P.z[0]);
  if (on)
    s += `<rect x="${Number(f(X - 0.8))}" y="${Number(f(Y - h - 0.8))}" width="${Number(f(x1 + 1.6))}" height="${Number(f(2 * h + 1.6))}" rx="2" fill="none" stroke="#3b78e7" stroke-width="2"/>`;
  return s;
}
