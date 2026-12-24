/**
 * blocks/building/walls/profile-stock.js
 *
 * Frame profiles of plasterboard systems: marks, standard lengths, mass of 1 m and the cutting plan of the bars (studs, tracks, ceiling profiles).
 * Source of the numbers: the table sent by the owner (2026-12-13, sdelalremont.ru): `База знаний Контур/10 Производители/Каркас ГКЛ/Профили — сечения, длины, масса.md`.
 * Units: mm, kg.
 */
/** Mark → { mass of 1 m, kg; kind }. Lengths of all marks: STOCK_STD (the bent ПП — up to STOCK_BENT). */
const PROF_STD = {
  'ПН 50/40': { kind: 'pn', mass: 0.61 },
  'ПН 65/40': { kind: 'pn', mass: 0.68 },
  'ПН 75/40': { kind: 'pn', mass: 0.73 },
  'ПН 100/40': { kind: 'pn', mass: 0.85 },
  'ПС 50/50': { kind: 'ps', mass: 0.73 },
  'ПС 65/50': { kind: 'ps', mass: 0.81 },
  'ПС 75/50': { kind: 'ps', mass: 0.85 },
  'ПС 100/50': { kind: 'ps', mass: 0.97 },
  'ПП 60/27': { kind: 'pp', mass: 0.6 },
  'ПН 28/27': { kind: 'pnp', mass: 0.4 },
  'ПУ 31/31': { kind: 'pu', mass: 0.2 }
};
/** Standard lengths of the bars, mm (all marks of the table). */
const STOCK_STD = [2750, 3000, 4000, 4500];
/** The longest bar of a bent ПП (radius of the bend not less than 500 mm), mm. */
const STOCK_BENT = 6000;
/** The longest standard bar: a longer piece is spliced from bars, mm. */
export const STOCK_MAX = STOCK_STD[STOCK_STD.length - 1];
/** Mass of 1 m of a mark, kg, or null when the table has no such mark. */
export function profMass(mark) {
  const p = PROF_STD[mark];
  return p ? p.mass : null;
}
/** Shortest standard bar that holds a piece of length h, mm; null when the piece is longer than the longest bar. */
export function stdStock(h) {
  return STOCK_STD.find(l => l >= h) || null;
}
/** First-fit-decreasing packing of pieces into bars of the length `stock` (no cut width, as the sheet packing): the bars as arrays of the pieces. */
function pack(pieces, stock) {
  const bars = [];
  for (const h of pieces.slice().sort((a, b) => b - a)) {
    const b = bars.find(x => x.free >= h - 1e-9);
    if (b) {
      b.free -= h;
      b.cuts.push(h);
    } else bars.push({ free: stock - h, cuts: [h] });
  }
  return bars;
}
/**
 * Cutting plan of the pieces of one mark. A piece longer than the longest standard bar is spliced (the splice needs a profile connector; the overlap
 * is not given by the table — the pieces are butted, the splice count is returned for the message): pieces = bars of STOCK_MAX + the rest.
 * opt.stock — the length of the bar to cut from (a stud: the standard length that holds the wall height); without it the standard length that gives the
 * fewest metres to buy is taken. Returns { stock, n (bars), metres (bars × stock, m), waste (mm in the bars), spl (splices), lens: { length: bars } }.
 */
export function barPlan(pieces, opt = {}) {
  const parts = [];
  let spl = 0;
  for (const h of pieces) {
    if (!(h > 0)) continue;
    if (h > STOCK_MAX) {
      const k = Math.ceil(h / STOCK_MAX);
      spl += k - 1;
      for (let i = 0; i < k - 1; i++) parts.push(STOCK_MAX);
      parts.push(h - STOCK_MAX * (k - 1));
    } else parts.push(h);
  }
  if (!parts.length) return { stock: opt.stock || 0, n: 0, metres: 0, waste: 0, spl: 0, lens: {} };
  const big = Math.max(...parts);
  let best = null;
  for (const S of opt.stock ? [Math.max(opt.stock, big)] : STOCK_STD.filter(s => s >= big)) {
    const bars = pack(parts, S);
    if (!best || bars.length * S < best.n * best.stock) best = { stock: S, n: bars.length, bars };
  }
  const used = parts.reduce((a, b) => a + b, 0);
  return {
    stock: best.stock,
    n: best.n,
    metres: (best.n * best.stock) / 1000,
    waste: best.n * best.stock - used,
    spl,
    lens: { [best.stock]: best.n }
  };
}
/**
 * Hanger with a clamp for ПП 60×27 and its rod (TU 25.11.23-003-19209435-2017, the table of the owner 2026-12-13): the rod Ø4 is made in a fixed series
 * ROD_SERIES (250 / 500 / 750 / 1000 — the owner's rule: an intermediate length takes the longer rod and it is cut to size). The rod goes through the wings of the
 * clamp down to ROD_LOW_Z above the web of the profile, the eye of the rod is ROD_EYE_H high and lies on the slab.
 */
const ROD_SERIES = [250, 500, 750, 1000];
/** The lower end of the rod over the web of the profile, mm: the clamp stands 3 mm over the web (its head holds the lips of the profile), the hole of its lower wing is at 44 by the scheme of the table, the rod goes 4 mm through it: 3 + 44 − 4. */
export const ROD_LOW_Z = 43;
/** The height of the eye of the rod, mm (the drawing of the rod: the drop-shaped eye 17 across × 21 along). */
export const ROD_EYE_H = 21;
/** The length (mm, without the eye) of the rod for a gap g (mm, from the web of the profile to the slab): one rule for the 3D and the specification. */
export const rodNeed = g => g - ROD_EYE_H - ROD_LOW_Z;
/**
 * The longest gap (from the web of the profile to the slab, mm) a direct hanger still reaches, from the geometry of its model: the lowest hole Ø4 of the leg
 * (its centre `holeLow` from the base, `holeD`) must lie wholly on the flange of the profile (`flange`, the model of the ПП): flange top = gap − flange ≤ holeLow − holeD / 2.
 * Models: gp-hanger-u (meta.holeLow 115.5, holeD 4), gp-pp-60x27 (meta.flange 27) → 115.5 − 2 + 27 = 140.5. null when a record is missing.
 */
export function directReach(hangerMeta, ppMeta) {
  if (!hangerMeta || !ppMeta || !(hangerMeta.holeLow > 0) || !(ppMeta.flange > 0)) return null;
  return hangerMeta.holeLow - (hangerMeta.holeD || 0) / 2 + ppMeta.flange;
}
/**
 * The hanger for a gap g (mm, from the web of the profile to the slab): `always` (the flag of the ceiling «Всегда подвес с зажимом на тяге») — the clamp hanger on a rod,
 * otherwise the direct hanger while the gap is within its reach (`reach`), then the clamp one. Returns { kind: 'direct' | 'clamp', rod: { need, len, cut, over } | null }:
 * need — the rod length the gap asks for, len — the rod of the series to take (the next longer one), cut — how much to shorten it to size (len − need), over — longer than the series (1000).
 */
export function hangerFor(always, g, reach) {
  const kind = always || !(g <= reach) ? 'clamp' : 'direct';
  if (kind === 'direct') return { kind, rod: null };
  const need = rodNeed(g);
  const len = ROD_SERIES.find(l => l >= need) || ROD_SERIES[ROD_SERIES.length - 1];
  return { kind, rod: { need, len, cut: Math.max(0, len - need), over: need > ROD_SERIES[ROD_SERIES.length - 1] } };
}
