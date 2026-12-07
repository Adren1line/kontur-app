/**
 * blocks/furniture/drill-3d
 *
 * The drilling (drilling.js) in the 3D of the furniture: the holes of the parts are cut into their boxes (mb.bores: round holes in any face and in the end, with
 * walls and a floor) and the confirmats with their caps stand in them. The holes come from drillUnit (the same as the drawings and the CSV), the screw is the model
 * of the type `screw` (tools/gen-confirmat.js). Near the camera only (lod 'n'): from afar and on a phone the panel is a plain box.
 */
import { meshState } from '../../core/mesh.js';
import { libModel, libModelPut, libModelsOf } from '../catalog/index.js';
import { drBores, drillUnit } from './index.js';

/**
 * The records of the confirmat and its cap from the library, null while the library has none.
 * @returns {{ conf: object, cap: object|null }|null}
 */
function dr3Recs() {
  const all = libModelsOf('furniture', 'screw');
  const conf = all.find(r => r.meta && r.meta.kind === 'confirmat');
  return conf ? { conf, cap: all.find(r => r.meta && r.meta.kind === 'cap') || null } : null;
}
/**
 * Drills the parts of a unit and returns their bores: `parts` are the parts with `box` (as for drillUnit; the holes are written to them),
 * `off` is the offset of their boxes in the coordinates of the mesh builder.
 * @param {object[]} parts parts of one carcass
 * @param {object} opts options of drillUnit ({ join, shelfFix, handle, hSize })
 * @param {number[]} [off] offset [dx, dy, dz]
 * @returns {Map<object, object[]>} part → bores
 */
function dr3Drill(parts, opts, off) {
  drillUnit({ parts }, opts);
  return drBores(parts, off);
}
/**
 * A box of a part into `mb`: with its bores near the camera (lod 'n') and a plain box from afar (lod 'f'); on a phone (meshState.lite) a plain box.
 * @param {object} mb mesh builder
 * @param {number[]} b box [x0, y0, z0, x1, y1, z1]
 * @param {string} col colour
 * @param {object[]|undefined} bores bores of the part (drBores)
 */
export function dr3Box(mb, b, col, bores) {
  if (!bores || !bores.length || meshState.lite) return mb.box(b[0], b[1], b[2], b[3], b[4], b[5], col);
  mb.lod('f');
  mb.box(b[0], b[1], b[2], b[3], b[4], b[5], col);
  mb.lod('n');
  mb.bores(bores);
  mb.box(b[0], b[1], b[2], b[3], b[4], b[5], col);
  mb.bores(null);
  mb.lod('');
}
/**
 * The confirmats (and the caps over the heads) of the bores of all parts: a screw in every bore of a head (`head`), the axis on the axis of the bore, the head flush with the face.
 * Returns the number of screws placed (0 while the models are not loaded).
 * @param {object} mb mesh builder
 * @param {Map<object, object[]>} bores from dr3Drill
 * @param {string} capCol colour of the caps (the panel)
 * @returns {number}
 */
export function dr3Screws(mb, bores, capCol) {
  const R = dr3Recs();
  if (!R || meshState.lite) return 0;
  const ms = libModel(R.conf.id),
    mc = R.cap ? libModel(R.cap.id) : null;
  if (!ms) return 0;
  let n = 0;
  mb.lod('n');
  mb.hw(true);
  for (const list of bores.values())
    for (const b of list) {
      if (!b.head) continue;
      const ia = b.a,
        ib = (ia + 1) % 3,
        ic = (ia + 2) % 3,
        c = b.p;
      const map =
        b.s > 0
          ? (x, y, z) => {
              const o = [0, 0, 0];
              o[ib] = c[ib] + x;
              o[ic] = c[ic] + y;
              o[ia] = c[ia] + z;
              return o;
            }
          : (x, y, z) => {
              const o = [0, 0, 0];
              o[ic] = c[ic] + x;
              o[ib] = c[ib] + y;
              o[ia] = c[ia] - z;
              return o;
            };
      libModelPut(mb, ms, ['screw'], map, false);
      if (mc) libModelPut(mb, mc, ['cap'], map, false, capCol);
      n++;
    }
  mb.hw(false);
  mb.lod('');
  return n;
}
/**
 * Switches the bores of the following boxes on (the front of a door or a drawer with its handle and INSERTA holes, one pass: the holes are small) or off (`null`); on a phone nothing is cut.
 * @param {object} mb mesh builder
 * @param {object[]|null} bores bores of the front (dr3FrontBores)
 */
export function dr3Cut(mb, bores) {
  mb.bores(bores && bores.length && !meshState.lite ? bores : null);
}
/**
 * The bores of one front: the entry of `bores` (Map part → bores of drBores) whose part has the box of the front `f` (x0, x1, z0, z1; the box of the part is shifted by `dx`, `dz`
 * to the frame of `f`). Gives the handle holes (`hdl`), the INSERTA holes (`ins`) and, when drBores was asked for them, the cups.
 * @param {Map<object, object[]>} bores from drBores
 * @param {{ x0: number, x1: number, z0: number, z1: number }} f front
 * @param {number} [dx] shift of the boxes of the parts along x
 * @param {number} [dz] shift of the boxes of the parts along z
 * @returns {object[]} bores of the front ([] when it has none)
 */
export function dr3FrontBores(bores, f, dx = 0, dz = 0) {
  for (const [p, list] of bores) {
    const b = p.box;
    if (
      b &&
      Math.abs(b[0] + dx - f.x0) < 1.5 &&
      Math.abs(b[3] + dx - f.x1) < 1.5 &&
      Math.abs(b[2] + dz - f.z0) < 1.5 &&
      Math.abs(b[5] + dz - f.z1) < 1.5
    )
      return list.filter(q => q.k === 'hdl' || q.k === 'ins' || q.k === 'cup');
  }
  return [];
}
/**
 * The centres [x, z] of the handle holes of a list of bores (dr3FrontBores), in the frame of the bores.
 * @param {object[]} list bores of one front
 * @returns {number[][]}
 */
export function dr3HandleSpots(list) {
  return list.filter(q => q.k === 'hdl').map(q => [q.p[0], q.p[2]]);
}
/**
 * A handle of a front on the axes of its holes: a bar on two posts (two holes), a knob (one). `y` is the outer face of the front; `col` the colour of the metal.
 * Used for the fronts that the handle is not drawn on otherwise (an item of sheets, a module of own parts).
 * @param {object} mb mesh builder
 * @param {number[][]} spots hole centres [x, z]
 * @param {number} y outer face of the front
 * @param {string} [col] colour
 */
export function dr3Handle(mb, spots, y, col = '#9aa1a9') {
  if (!spots.length || meshState.lite) return;
  mb.tag('Ручки');
  mb.hw(true);
  mb.smooth(true);
  if (spots.length === 1) {
    const [x, z] = spots[0];
    mb.tube([x, y, z], [x, y + 20, z], 6, col, 16);
    mb.rbox(x - 15, y + 18, z - 15, x + 15, y + 32, z + 15, 7, col, 4);
  } else {
    const [a, b] = spots;
    for (const [x, z] of [a, b]) mb.tube([x, y, z], [x, y + 26, z], 4.5, col, 14);
    mb.tube([a[0], y + 30, a[1]], [b[0], y + 30, b[1]], 6, col, 14);
  }
  mb.smooth(false);
  mb.hw(false);
}
