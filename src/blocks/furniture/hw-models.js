/**
 * blocks/furniture/hw-models
 *
 * Blum hardware from the model library (models/src/furniture, tools/gen-blum.js) in the 3D of furniture: hinges with their
 * mounting plates, the TANDEMBOX antaro drawer box. The model replaces the generated graphics (there is none for hinges: the cup
 * and the plate were only drilled, not drawn); until the file is loaded (libModel → null) the old graphics stays. The choice
 * of a model depends only on the database record (the specification does not wait for the geometry).
 * Frame of a hinge and a plate (one frame, mm): X = 0 is the plane of the side panel (the panel at X ≥ backX, the interior is −X),
 * Y = 0 is the plate centre, Y grows from the door into the carcass, Z up; the door face is at Y = meta.doorY.
 */
import { libModel, libModelDef, libModelPut, libModelReady, libModelsOf } from '../catalog/index.js';

/** Distance from the door edge to the centre of the cup, mm: the same number as the drilling (drilling.js, cup). */
const HW_CUP_EDGE = 22.5;

/** The hinge and the plate for a door whose edge overhangs the inner face of the panel by ov mm (negative — inset): records or null. */
export function hwHingePick(ov) {
  const want = HW_CUP_EDGE - ov;
  const hs = libModelsOf('furniture', 'hinge').filter(
    m => m.meta && m.meta.frame === 'plate' && m.meta.fix === 'press'
  );
  const pl = libModelDef('furniture', 'plate');
  if (!hs.length || !pl) return null;
  let best = hs[0];
  for (const h of hs) if (Math.abs(h.meta.cupIn - want) < Math.abs(best.meta.cupIn - want)) best = h;
  return { hinge: best, plate: pl, ov, want };
}
/** Heights of the hinges along a door of height L for n hinges (the rule of drilling.js: 70 / 100 mm from the ends). */
export function hwHingeZs(L, n) {
  const e0 = L < 400 ? 70 : 100;
  const zs = [];
  for (let i = 0; i < n; i++) zs.push(n === 1 ? L / 2 : e0 + ((L - 2 * e0) * i) / (n - 1));
  return zs;
}
/**
 * Puts the hinges of one door into `mbH` (rides with the door) and their plates into `mbP` (stays on the panel).
 * side 'L' / 'R' — the hinge side, xi — x of the inner face of the panel on that side, yD — y of the inner face of the door
 * (the cups go into the door, y grows to the front), z0 — the bottom of the door, zs — heights of the hinges above it.
 * Returns false while a model is not loaded (nothing is drawn: the caller keeps its graphics).
 */
export function hwPutHinges(mbH, mbP, pick, side, xi, yD, z0, zs) {
  const hm = libModel(pick.hinge.id),
    pm = libModel(pick.plate.id);
  if (!hm || !pm) return false;
  const L = side === 'L',
    dy = pick.hinge.meta.doorY,
    bx = pick.plate.meta.backX;
  const flip = !L; // x → −x with y → −y keeps the winding; x → x with y → −y mirrors it
  for (const zz of zs) {
    const z = z0 + zz;
    libModelPut(mbH, hm, ['body'], (fx, fy, fz) => [L ? xi - fx : xi + fx, yD - (fy - dy), z + fz], flip);
    libModelPut(mbP, pm, ['body'], (fx, fy, fz) => [L ? xi - (fx - bx) : xi + (fx - bx), yD - (fy - dy), z + fz], flip);
  }
  return true;
}

/** The TANDEMBOX antaro record of the nearest length NL (the models are 270 … 500), or null. */
function hwDrawerPick(nl) {
  const ds = libModelsOf('furniture', 'drawer');
  if (!ds.length) return null;
  let best = ds[0];
  for (const d of ds) if (Math.abs(d.meta.nl - nl) < Math.abs(best.meta.nl - nl)) best = d;
  return best;
}
/**
 * Puts a drawer box into `mb`: the front end at y0 (the inner face of the drawer front), the box goes to −y, the middle is at xc,
 * the outer width is W (the sides keep their shape, the bottom and the back stretch: meta.sideX), the bottom at z0.
 * Returns false while the model is not loaded.
 */
export function hwPutDrawer(mb, rec, xc, W, y0, z0) {
  const m = libModel(rec.id);
  if (!m) return false;
  const half = rec.meta.width / 2,
    inner = half - rec.meta.sideX[0], // x of the inner edge of a side wall from the middle
    dW = (W - rec.meta.width) / 2;
  const sx = x => {
    const a = Math.abs(x),
      s = x < 0 ? -1 : 1;
    return s * (a <= inner ? (a * (inner + dW)) / inner : a + dW);
  };
  libModelPut(mb, m, ['body'], (x, y, z) => [xc + sx(x), y0 + y, z0 + z], false);
  return true;
}
/** Key for the 3D cache of the furniture: how many Blum models are loaded (the 3D is rebuilt when a file arrives). */
export function hwReady() {
  let n = 0;
  for (const t of ['hinge', 'plate', 'drawer'])
    for (const m of libModelsOf('furniture', t)) if (libModelReady(m.id)) n++;
  return n;
}
/** The drawer record for NL when its file is loaded, otherwise null (the caller keeps the old graphics until then). */
export function hwDrawerModel(nl) {
  const r = hwDrawerPick(nl);
  return r && libModel(r.id) ? r : null;
}
