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
/** Pin [x, y] of the hinge kinematics by id (armA, armB, cupA, cupB), in the frame of the card. */
function kinPin(kin, id) {
  return kin.pins.find(p => p.id === id).p;
}
const kinCache = new WeakMap();
/** Constants of the four-bar of a hinge record (link lengths of the closed pose, the branch of the closed pose); cached per record. */
function kinSetup(kin) {
  let k = kinCache.get(kin);
  if (k) return k;
  const A = kinPin(kin, 'armA'),
    B = kinPin(kin, 'armB'),
    Ca = kinPin(kin, 'cupA'),
    Cb = kinPin(kin, 'cupB');
  k = { A, B, Ca, Cb, la: Math.hypot(A[0] - Ca[0], A[1] - Ca[1]), lb: Math.hypot(B[0] - Cb[0], B[1] - Cb[1]), sg: 1 };
  const t0 = [hwKinT(k, 0, 1), hwKinT(k, 0, -1)];
  const n = t => (t ? Math.hypot(t[0], t[1]) : 1e9);
  k.sg = n(t0[0]) <= n(t0[1]) ? 1 : -1;
  kinCache.set(kin, k);
  return k;
}
/** Translation t of the cup for the cup turned by phi (rad) so that both links keep their lengths; sg picks one of the two solutions; null if there is none. */
function hwKinT(k, phi, sg) {
  const c = Math.cos(phi),
    s = Math.sin(phi);
  const rot = p => [c * p[0] - s * p[1], s * p[0] + c * p[1]];
  const ra = rot(k.Ca),
    rb = rot(k.Cb);
  const P1 = [k.A[0] - ra[0], k.A[1] - ra[1]],
    P2 = [k.B[0] - rb[0], k.B[1] - rb[1]];
  const dx = P2[0] - P1[0],
    dy = P2[1] - P1[1],
    d = Math.hypot(dx, dy);
  if (d > k.la + k.lb || d < Math.abs(k.la - k.lb) || d < 1e-9) return null;
  const a = (k.la * k.la - k.lb * k.lb + d * d) / (2 * d),
    h = Math.sqrt(Math.max(0, k.la * k.la - a * a));
  const ux = dx / d,
    uy = dy / d;
  return [P1[0] + a * ux - sg * h * uy, P1[1] + a * uy + sg * h * ux];
}
/**
 * Pose of a CLIP hinge with the door opened by `ang` rad (the frame of the card: X = 0 the side panel, Y from the door into the carcass):
 * the four-bar of meta.kin — the arm stays, the cup turns by ang about Z and shifts by `t`, each link turns about its arm pin
 * by `th[A|B]` so that its other end stays on the cup pin. The angle is held within [0, meta.angle]. Returns { phi, c, s, t, th }
 * (a point p of the cup goes to R(phi)·p + t) or null if the record has no kinematics.
 */
function hwHingePose(rec, ang) {
  const kin = rec && rec.meta && rec.meta.kin;
  if (!kin) return null;
  const k = kinSetup(kin);
  const phi = Math.max(0, Math.min(ang, ((rec.meta.angle || 110) * Math.PI) / 180));
  const t = hwKinT(k, phi, k.sg);
  if (!t) return null;
  const c = Math.cos(phi),
    s = Math.sin(phi);
  const th = {};
  for (const [n, A, C] of [
    ['A', k.A, k.Ca],
    ['B', k.B, k.Cb]
  ]) {
    const X = c * C[0] - s * C[1] + t[0],
      Y = s * C[0] + c * C[1] + t[1];
    th[n] = Math.atan2(Y - A[1], X - A[0]) - Math.atan2(C[1] - A[1], C[0] - A[0]);
  }
  return { phi, c, s, t, th };
}
/**
 * The motion of a door opened by `ang` rad as the hinge makes it: a function (x, y, z) → [x, y, z] in the frame of the carcass
 * (the same arguments as hwPutHinges: side 'L' / 'R', xi — the inner face of the panel on the hinge side, yD — the inner face of
 * the door). The door follows the cup of the four-bar (it turns and slides inwards as the real hinge lets it), not a pin on its
 * front edge. Without kinematics in the record the pin on the edge of the front face is not known here: returns null.
 */
export function hwDoorMotion(pick, side, xi, yD, ang) {
  const P = hwHingePose(pick.hinge, ang);
  if (!P) return null;
  const L = side === 'L',
    dy = pick.hinge.meta.doorY;
  return (x, y, z) => {
    const fx = L ? xi - x : x - xi,
      fy = yD + dy - y;
    const gx = P.c * fx - P.s * fy + P.t[0],
      gy = P.s * fx + P.c * fy + P.t[1];
    return [L ? xi - gx : xi + gx, yD + dy - gy, z];
  };
}
/**
 * The round pockets of the cups in the back of the door for MB.pockets: centre (x, z), radius cupD / 2, depth cupDepth, in the plane y = yD
 * of the inner face of the door (arguments as in hwPutHinges). Empty until the model of the hinge is loaded: the pocket is shown with
 * the cup that sits in it.
 */
export function hwCupPockets(pick, side, xi, yD, z0, zs) {
  const m = pick.hinge.meta;
  if (!libModel(pick.hinge.id)) return [];
  return zs.map(zz => ({
    x: side === 'L' ? xi + m.cupIn : xi - m.cupIn,
    z: z0 + zz,
    r: m.cupD / 2,
    d: m.cupDepth,
    y: yD
  }));
}
/**
 * Puts the hinges of one door into `mbH` (rides with the door: the cup) and `mbP` (stays on the panel: the plate, the arm, the
 * links, which turn about the pins of the arm when the door is open by `ang` rad).
 * side 'L' / 'R' — the hinge side, xi — x of the inner face of the panel on that side, yD — y of the inner face of the door
 * (the cups go into the door, y grows to the front), z0 — the bottom of the door, zs — heights of the hinges above it.
 * Returns false while a model is not loaded (nothing is drawn: the caller keeps its graphics).
 */
export function hwPutHinges(mbH, mbP, pick, side, xi, yD, z0, zs, ang = 0) {
  const hm = libModel(pick.hinge.id),
    pm = libModel(pick.plate.id);
  if (!hm || !pm) return false;
  const L = side === 'L',
    dy = pick.hinge.meta.doorY,
    bx = pick.plate.meta.backX;
  const flip = !L; // x → −x with y → −y keeps the winding; x → x with y → −y mirrors it
  const kin = pick.hinge.meta.kin;
  const P = kin ? hwHingePose(pick.hinge, ang) : null;
  const at = (fx, fy, fz, z) => [L ? xi - fx : xi + fx, yD - (fy - dy), z + fz];
  /** a link turned about its arm pin by th */
  const turned = (n, z) => {
    const A = kinPin(kin, 'arm' + n),
      c = Math.cos(P.th[n]),
      s = Math.sin(P.th[n]);
    return (fx, fy, fz) =>
      at(A[0] + c * (fx - A[0]) - s * (fy - A[1]), A[1] + s * (fx - A[0]) + c * (fy - A[1]), fz, z);
  };
  for (const zz of zs) {
    const z = z0 + zz;
    if (kin && hm.parts.cup) {
      libModelPut(mbH, hm, kin.door, (fx, fy, fz) => at(fx, fy, fz, z), flip);
      libModelPut(mbP, hm, kin.panel, (fx, fy, fz) => at(fx, fy, fz, z), flip);
      for (const n of ['A', 'B'])
        libModelPut(mbP, hm, [kin.links[n]], P ? turned(n, z) : (fx, fy, fz) => at(fx, fy, fz, z), flip);
    } else libModelPut(mbH, hm, ['body'], (fx, fy, fz) => at(fx, fy, fz, z), flip);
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
