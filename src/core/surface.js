/**
 * core/surface.js
 *
 * The surface of a material in 3D: a plain descriptor `{ k, fin, … }` that a mesh group carries (MB.surf), without three.js.
 * `fin` — the finish (matt / semi-matt / gloss) is a property of the material, not a new type of element; `k` — the look of
 * the texture (plaster, veneer, parquet, tile, concrete, brick, plasterboard …). Textures are drawn procedurally by
 * view3d/surface.js; the UV of a mesh is in the sizes of the material (mm), so the scale is real and the turn follows the layout.
 */
/** Finishes of a surface: name and the parameters of the material (roughness, strength of the reflection of the surroundings). */
export const FIN_MODES = {
  mat: { n: 'Матовая', rough: 0.92, env: 0 },
  semi: { n: 'Полуматовая', rough: 0.45, env: 0.35 },
  gloss: { n: 'Глянцевая', rough: 0.12, env: 0.85 }
};
/** The finish named f, or the one of the kind k when f is not a finish. */
export const surfFin = (f, k) => (FIN_MODES[f] ? f : (SURF_KINDS[k] || SURF_KINDS.plain).fin);
/**
 * Kinds of the look: default finish, period of the texture in mm [along u, along v] (real sizes), how the texture is read.
 * Sizes are from the program (brick 250 × 65 and the joint 10 mm — building/structure/steel-profiles.js: the sheet width 1200 —
 * building/walls/gkl-sheets.js); sizes of the panels of the formwork and of a block of aerated concrete are not in the program —
 * the concrete and the block carry only pores (see MISSING-mt1.md).
 */
const SURF_KINDS = {
  plain: { fin: 'mat', per: [600, 600] },
  plaster: { fin: 'mat', per: [600, 600] },
  veneer: { fin: 'semi', per: [1000, 1000] },
  wood: { fin: 'semi', per: [1200, 240] },
  tile: { fin: 'semi', per: [600, 600] },
  concrete: { fin: 'mat', per: [1200, 1200] },
  brick: { fin: 'mat', per: [520, 150] },
  block: { fin: 'mat', per: [600, 600] },
  gkl: { fin: 'mat', per: [1200, 600] },
  tape: { fin: 'mat', per: [30, 30] },
  // heads of the screws along a stud: a strip 10 mm wide, a dot per period (alpha), the pitch is set by the caller (sz)
  screws: { fin: 'semi', per: [10, 60], alpha: true },
  // a text printed on a face (a device of the panel): `lab` — lines through «|», the period is the size of the print
  label: { fin: 'mat', per: [14, 18] },
  // the print on the face of a device (pad printing): `lab` — the list of its marks in mm as JSON (din-print.js), one picture for the whole face
  print: { fin: 'mat', per: [18, 80], fine: true },
  // the glass face of a device: no texture, a reflection of the surroundings; a sign of its screen: it shines in its own colour
  glass: { fin: 'gloss', per: [600, 600], flat: true, env: 3 },
  lit: { fin: 'mat', per: [600, 600], flat: true, lit: true },
  // a small metal part (the DIN rail, the screws and the brass of the terminals): an even sheen, no texture
  metal: { fin: 'semi', per: [600, 600], flat: true, env: 0.2 }
};
/** The ink of the pad printing (dark grey, not black) and how narrow its technical type is. */
export const PRINT_INK = '#4a4f55',
  PRINT_NARROW = 0.8;
/** Quarter-turn-free normalisation of a turn: degrees in 0…359 (an integer, so that planks of one direction share a group). */
const rotN = r => (((Math.round(+r || 0) % 360) + 360) % 360) | 0;
/** True for a plain finish name. */
const finOk = f => !!FIN_MODES[f];
/**
 * A descriptor of a surface: kind k, finish fin (the default of the kind when absent), the turn rot of the texture (degrees),
 * the period sz [mm, mm] when it is not the default of the kind, pic — the reference of an own picture (S.x.pics), lab — a
 * short text printed on the surface (plasterboard), flip — the texture runs against u (a wall seen from the side where u grows to the left: the
 * text and the picture read right; the caller then puts the origin at the far edge of the sheet / tile), dir — the grain of a veneer: 'v' along the height, 'h' across.
 * @param {string} k
 * @param {object} [o]
 * @returns {{k:string, fin:string, rot:number, sz:number[]|null, pic:string, lab:string, dir:string, fl:number}}
 */
export function surfDesc(k, o = {}) {
  const K = SURF_KINDS[k] ? k : 'plain';
  const sz = Array.isArray(o.sz) && o.sz[0] > 0 && o.sz[1] > 0 ? [+o.sz[0], +o.sz[1]] : null;
  return {
    k: K,
    fin: surfFin(o.fin, K),
    rot: rotN(o.rot) + (o.dir === 'h' && K === 'veneer' ? 90 : 0),
    sz,
    pic: typeof o.pic === 'string' ? o.pic : '',
    lab: o.lab ? String(o.lab).slice(0, K === 'print' ? 6000 : 40) : '',
    dir: o.dir === 'h' ? 'h' : 'v',
    fl: o.flip ? 1 : 0
  };
}
/** The period of the texture of a descriptor in mm: its own size, else the default of the kind. */
const surfPer = d => d.sz || (SURF_KINDS[d.k] || SURF_KINDS.plain).per;
/** The key of a descriptor: equal keys — one group of a mesh and one material (the origin of the UV is not in it). */
export const surfKey = d => [d.k, d.fin, d.rot % 360, surfPer(d).join('x'), d.pic, d.lab, d.fl ? 'f' : ''].join('|');
/**
 * The parameters of the material of a descriptor: roughness, strength of the reflection of the surroundings, the key of the
 * texture (kind, period, picture, label; the finish and the turn do not change the picture), bump (a relief by the picture).
 * @param {object} d descriptor (surfDesc)
 * @param {boolean} [lite] the light build for a phone: no relief, no reflection of the surroundings except a gloss
 * @returns {{key:string, tex:string, per:number[], rough:number, env:number, bump:number, px:number, alpha:boolean, flat:boolean, lit:boolean}} flat — no texture, lit — it shines in its colour
 */
export function surfSpec(d, lite = false) {
  const F = FIN_MODES[d.fin] || FIN_MODES.mat,
    per = surfPer(d);
  const relief = { plaster: 1.2, concrete: 1.6, brick: 1.8, block: 1.4, gkl: 0, tape: 0.5 }[d.k] || 0;
  // a print is read from close up: 13 px per mm (a phone — half of it)
  const px = (SURF_KINDS[d.k] || {}).fine
    ? Math.min(2048, Math.round(Math.max(...per) * 13)) >> (lite ? 1 : 0)
    : lite
      ? 64
      : 256;
  return {
    key: surfKey(d) + (lite ? '|L' : ''),
    tex: [d.k, per.join('x'), d.pic, d.lab, d.k === 'veneer' ? d.dir : '', px].join('|'),
    per,
    rough: F.rough,
    env: (SURF_KINDS[d.k] || {}).env || (lite && d.fin !== 'gloss' ? 0 : F.env),
    bump: lite ? 0 : relief,
    alpha: !!(SURF_KINDS[d.k] || {}).alpha,
    flat: !!(SURF_KINDS[d.k] || {}).flat,
    lit: !!(SURF_KINDS[d.k] || {}).lit,
    px
  };
}
/**
 * UV of the point of a plane: (a, b) in mm from the origin of the surface, turned by rot degrees, in periods of the texture.
 * @param {object} d descriptor
 * @param {number} a
 * @param {number} b
 * @returns {number[]} [u, v]
 */
export function surfUV(d, a, b) {
  const per = surfPer(d);
  if (d.fl) a = -a;
  if (d.rot) {
    const r = (d.rot * Math.PI) / 180,
      c = Math.cos(r),
      s = Math.sin(r);
    [a, b] = [a * c + b * s, -a * s + b * c];
  }
  return [a / per[0], b / per[1]];
}
/**
 * The plane of a triangle in the frame of the builder: which two coordinates make the UV (the dominant axis of the normal):
 * 2 — the plan (x, y), 1 — a wall along x (x, z), 0 — a wall along y (y, z).
 */
export function surfAxis(p, q, r) {
  const ux = q[0] - p[0],
    uy = q[1] - p[1],
    uz = q[2] - p[2],
    vx = r[0] - p[0],
    vy = r[1] - p[1],
    vz = r[2] - p[2];
  const nx = Math.abs(uy * vz - uz * vy),
    ny = Math.abs(uz * vx - ux * vz),
    nz = Math.abs(ux * vy - uy * vx);
  return nz >= nx && nz >= ny ? 2 : ny >= nx ? 1 : 0;
}
/** Hash of a string to an unsigned 32-bit integer (the seed of a texture, the choice of a variant of a tile). */
export function surfHash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
