/**
 * blocks/furniture/tv-swivel
 *
 * The swivel (telescopic) wall bracket of a TV as the model of the manufacturer with its kinematics: the pose of the two arms and
 * of the head from the properties of the TV («Вылет» `ext` and «Поворот экрана» `swa`), the limits, the TV on the VESA plate.
 * The links, the axes and the shapes are in the record `soporte-swivel` (`meta.kin`, written by tools/gen-tvswivel.js); the pure
 * mathematics is swivel-kin.js. The frame is the one of the TV: x along the wall, y from the wall into the room, z up.
 */
import { D2R } from '../../core/env.js';
import { prism3 } from '../../core/solids.js';
import { libModel, libModelInfo, libModelPut } from '../catalog/index.js';
import { swHits, swMap, swSegPolyDist, swSolve } from './swivel-kin.js';

/** The remark «VESA of the TV is larger than the plate of the bracket» is off until the owner decides (asked 2026-12-06): set vesaCheck to true to issue it. */
export const TVSW = { vesaCheck: false };
/** The record of the swivel bracket in the library of models. */
export const TVSW_ID = 'soporte-swivel';
/** Depth of the rear bulge of the TV between the VESA plate and the body (the rear cover of the TV drawn by tvBuild). */
const TVSW_BULGE = 25;
/** The clearance kept between the arms and the TV, mm (the arm is a strap 20 mm wide with a round end). */
const TVSW_CLEAR = 12;
/** The nearest the TV may come to the wall, mm. */
const TVSW_WALLGAP = 3;

/** Memory of the poses: the search of the limits is a scan, the pose is asked by the plan, the 3D, the panel and the checks. */
const tvSwMemo = new Map();

/**
 * The footprint of the TV on a bracket in plan: the body (width W, depth D.D) behind which the rear bulge sits (0,7 W wide, 25 deep),
 * both turned by `sw` about the head pivot. Returns { C, n, r, body, bulge, bc }: C — the centre of the VESA field on the plate,
 * n — the direction of the screen, r — the right of the TV, body / bulge — counter-clockwise polygons, bc — the centre of the body.
 */
function tvFoot(kin, P2, sw, D) {
  const n = [-Math.sin(sw), Math.cos(sw)],
    r = [Math.cos(sw), Math.sin(sw)],
    t = [-n[1], n[0]];
  const C = [P2[0] + n[0] * kin.head.dN + t[0] * kin.head.dT, P2[1] + n[1] * kin.head.dN + t[1] * kin.head.dT];
  const at = (a, b) => [C[0] + r[0] * a + n[0] * b, C[1] + r[1] * a + n[1] * b];
  const W = D.W / 2,
    B = D.W * 0.35;
  return {
    C,
    n,
    r,
    body: [at(-W, TVSW_BULGE), at(W, TVSW_BULGE), at(W, TVSW_BULGE + D.D), at(-W, TVSW_BULGE + D.D)],
    bulge: [at(-B, 0), at(B, 0), at(B, TVSW_BULGE), at(-B, TVSW_BULGE)],
    bc: at(0, TVSW_BULGE + D.D / 2)
  };
}
/** Is the pose with the head pivot at P2 and the screen turned by `sw` free: reachable, no part of the bracket meets another or the wall, the TV meets neither the wall nor the arms? */
function tvSwFree(kin, P2, sw, D) {
  const pose = swSolve(kin, P2, Math.PI / 2 + sw);
  if (!pose || swHits(kin, pose).length) return null;
  const f = tvFoot(kin, P2, sw, D);
  for (const poly of [f.body, f.bulge]) {
    if (poly.some(p => p[1] < TVSW_WALLGAP)) return null;
    for (const [a, b] of [
      [pose.P[0], pose.P[1]],
      [pose.P[1], pose.P[2]]
    ])
      if (swSegPolyDist(a, b, poly) < TVSW_CLEAR) return null;
  }
  return { pose, foot: f };
}
/** The head pivot for the reach `ext` (from the wall to the rear of the TV body with the screen parallel to the wall: 70 + ext, as the bracket was before it had a model). */
function tvSwP2(kin, ext) {
  return [kin.head.dT, ext + 45 - kin.head.dN];
}
/**
 * The pose of the swivel bracket of a TV: the reach `ext` and the turn `swa` of the properties are held within the limits of the
 * geometry (the reach from the folded bracket to the sum of the arms and the least that keeps the TV off the elbow, the turn
 * until the TV meets the wall or the arms, or the head the arm 2) and the pose is solved for the held values. null while the
 * record of the model is not in the database.
 * @param {object} e the TV (ext, swa)
 * @param {{W:number, D:number}} D the size of the TV (tvDims)
 * @returns {{ rec: object, kin: object, ext: number, sw: number, req: {ext:number, sw:number}, lim: {ext:number[], sw:number[]}, held: string[], pose: object, foot: object, P: number[][], off: number }|null}
 */
export function tvSwPose(e, D) {
  const rec = libModelInfo(TVSW_ID);
  const kin = rec && rec.meta && rec.meta.kin;
  if (!kin) return null;
  const reqE = +e.ext || 0,
    reqS = (+e.swa || 0) * D2R;
  const key = [reqE, reqS, D.W, D.D].join();
  let R = tvSwMemo.get(key);
  if (R) return R;
  const P0 = kin.pins[0].p;
  // the reach: from the folded bracket (the geometry and the TV off the elbow) to the arms stretched
  const exLo = Math.ceil(P0[1] + kin.limits.dMin + kin.head.dN - 45),
    exHi = Math.floor(P0[1] + kin.limits.dMax + kin.head.dN - 45);
  let lo = exHi;
  for (let x = exLo; x <= exHi; x++)
    if (tvSwFree(kin, tvSwP2(kin, x), 0, D)) {
      lo = x;
      break;
    }
  const ext = Math.max(lo, Math.min(exHi, reqE));
  const P2 = tvSwP2(kin, ext);
  // the turn: step by half a degree until something is met
  const STEP = 0.5 * D2R;
  let a = 0,
    b = 0;
  if (tvSwFree(kin, P2, 0, D)) {
    while (a > -Math.PI && tvSwFree(kin, P2, a - STEP, D)) a -= STEP;
    while (b < Math.PI && tvSwFree(kin, P2, b + STEP, D)) b += STEP;
  }
  const sw = Math.max(a, Math.min(b, reqS));
  const ok = tvSwFree(kin, P2, sw, D) || tvSwFree(kin, P2, 0, D);
  const held = [];
  if (Math.abs(ext - reqE) > 0.5) held.push('ext');
  if (Math.abs(sw - reqS) > 0.2 * D2R) held.push('sw');
  R = {
    rec,
    kin,
    ext,
    sw,
    req: { ext: reqE, sw: reqS },
    lim: { ext: [lo, exHi], sw: [a, b] },
    held,
    pose: ok ? ok.pose : null,
    foot: ok ? ok.foot : null,
    P: ok ? ok.pose.P : [],
    off: ok ? Math.round(ok.foot.C[1] + ok.foot.n[1] * TVSW_BULGE) : 70 + ext
  };
  if (tvSwMemo.size > 300) tvSwMemo.clear();
  tvSwMemo.set(key, R);
  return R;
}
/**
 * Puts the bracket into the mesh builder in its pose: each link of the model is turned about its pivot, the centre of the VESA field is at
 * height `zc`. Until the model is loaded the shapes of the parts (the hulls of the record) stand in its place as plain prisms.
 * @param {object} mb mesh builder in the frame of the TV
 * @param {object} R the result of tvSwPose
 * @param {number} zc height of the centre of the VESA field
 */
export function tvSwPut(mb, R, zc) {
  if (!R.pose) return;
  const m = libModel(TVSW_ID);
  const role = { wall: 'wall', arm1: 'arm1', arm2: 'arm2', head: 'head' };
  if (m) {
    for (const k of Object.keys(role)) {
      const f = swMap(R.kin, R.pose, k);
      libModelPut(mb, m, R.kin.parts[k], (x, y, z) => {
        const q = f(x, y, z);
        return [q[0], q[1], zc + q[2]];
      });
    }
    return;
  }
  mb.tag('Кронштейн поворотный (модель загружается)');
  const Z = R.kin.shapes;
  for (const [name, rl] of [
    ['wall', 'wall'],
    ['arm1', 'arm1'],
    ['arm2', 'arm2'],
    ['plate', 'head']
  ]) {
    const f = swMap(R.kin, R.pose, rl);
    for (const [z0, z1] of Z[name].z)
      prism3(
        mb,
        Z[name].poly.map(([x, y]) => [...f(x, y, 0).slice(0, 2), zc + z0]),
        [0, 0, z1 - z0],
        '#3d4248'
      );
  }
}
