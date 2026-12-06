/**
 * blocks/plumbing/gofra-data
 *
 * Data of the corrugated stainless-steel pipe for water («Нержавеющая гофра»): the size row by the pipe diameter of the program (e.d 16 / 20 / 25 / 32), the thread of the
 * union nut, the minimal bend radius. Source: the catalogue of Stahlmann (ГК «ССТ»), DN 15A / 20A / 25A / 32A, wall 0,3 mm (see «База знаний Контур/10 Производители/Гофра
 * нержавеющая — размеры»). What the catalogue does not give is marked «допущение» below. Pure data and small helpers: no imports, no document access.
 */
/**
 * Size rows by the pipe diameter e.d of the program (the nominal 16 / 20 / 25 / 32 mm correspond to DN 15 / 20 / 25 / 32):
 * od — outer diameter over the crests, id — inner, peaks — the least number of crests per 100 mm (pitch = 100 / peaks, derived),
 * rmin — the least bend radius, mm: ann — annealed pipe, raw — not annealed; thr — the thread of the union nut, inches.
 * The thread is from the catalogue: the union nuts ½″, ¾″ (DN 15, DN 20) and the fittings «Муфта Stahlmann (F) 25×1 EF», «32×1 1/4 EF» (DN 25 — 1″, DN 32 — 1¼″);
 * the catalogue lists no separate union nut for 1″ and 1¼″. The pipe is not annealed by default (owner, 2026-12-06): `bendTool` 'tool' means annealed.
 */
const GOF = {
  16: { dn: 15, od: 18.1, id: 14.1, peaks: 20, rmin: { ann: 30, raw: 40 }, thr: '1/2' },
  20: { dn: 20, od: 25.6, id: 21.0, peaks: 19, rmin: { ann: 40, raw: 50 }, thr: '3/4' },
  25: { dn: 25, od: 32.0, id: 27.0, peaks: 18, rmin: { ann: 50, raw: 60 }, thr: '1' },
  32: { dn: 32, od: 37.6, id: 32.0, peaks: 18, rmin: { ann: 80, raw: 90 }, thr: '1 1/4' }
};
/** Major diameter of the pipe thread G (ISO 228-1), mm, by the inch name of the thread. */
export const GOF_THR_D = { '1/2': 20.955, '3/4': 26.441, 1: 33.249, '1 1/4': 41.91 };
/** The material name of the corrugated stainless pipe. */
export const GOF_MAT = 'Нержавеющая гофра';
/** The thread name of the models («1/2″», «1 1/4″») by the inch name. */
const gofThrName = t => t + '″';
/** The nominal Ø of the pipe at which the catalogue has no row (Ø40): it takes the row of DN 32 scaled by the diameter; the fittings are not offered for it. */
const GOF_BASE = 32;

/**
 * Row of the pipe of the diameter d: the catalogue row as is, or (a diameter without a row) the row of DN 32 scaled by d / 32 — an assumption (the fittings are
 * not planned for it: `fit` is false). Always returns a row.
 */
export function gofSpec(d) {
  const r = GOF[d];
  if (r) return { ...r, fit: true, d };
  const k = d / GOF_BASE,
    b = GOF[GOF_BASE];
  return {
    dn: null,
    od: +(b.od * k).toFixed(1),
    id: +(b.id * k).toFixed(1),
    peaks: b.peaks,
    rmin: { ann: b.rmin.ann * k, raw: b.rmin.raw * k },
    thr: null,
    fit: false,
    d
  };
}
/** Crest pitch of the corrugation, mm (100 / the least number of crests per 100 mm). */
export const gofPitch = s => 100 / s.peaks;
/** Depth of the corrugation, mm: half of the difference of the outer and inner diameters (an assumption: the catalogue gives no depth; the wall is inside it). */
export const gofDepth = s => (s.od - s.id) / 2;
/** Minimal bend radius, mm: 'tool' — annealed (soft) pipe, 'hand' — not annealed, the default (the two ways of the property «Гибка» of the pipe). */
export const gofRmin = (s, way) => (way === 'hand' ? s.rmin.raw : s.rmin.ann);
/** Nut over the pipe end: the hexagon across flats af, length ln (mm), by the thread; geometry proportions are an assumption (1,3·G and 0,6·G). */
export function gofNut(thr) {
  const G = GOF_THR_D[thr] || GOF_THR_D['1/2'];
  return { G, af: +(G * 1.3).toFixed(1), ln: +(G * 0.6).toFixed(1) };
}
/** Colour of the stainless steel in 3D (a light grey: the program has no metal shading, the shine is made by the shading of the crests). */
export const GOFS_COL = '#b4bdc6';
/** Colour of the brass fittings and nuts in 3D (the models of the collector set are grey in the data, the fittings of the corrugated pipe are brass as in the photos of the owner). */
export const GOFS_BRASS = '#c9a24d';
