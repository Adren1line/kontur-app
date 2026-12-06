/**
 * blocks/furniture/swivel-kin
 *
 * Kinematics of the swivel TV bracket: a wall pivot, two arms and the head with the VESA plate, all on vertical axes (the plan of
 * a two-link chain). Pure functions of the record `meta.kin` (type 'swivel2') of the model: no imports, so that
 * tools/gen-tvswivel.js loads this very file (it strips `export`) to find the limits it writes into the record.
 *
 * The frame is the one of the model after the axes and the origin of model.json: x along the wall, y from the wall into the room,
 * z up; the wall pivot p0 lies on x = 0. Angles are in radians, counted from +x counter-clockwise (the plan looks down); only kin.head.nu and the limits of the record are in degrees.
 */
/** Angle of the vector a → b. */
function swAng(a, b) {
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
}
/** The point p turned about c by `a`. */
function swRot(p, c, a) {
  const s = Math.sin(a),
    k = Math.cos(a);
  return [c[0] + k * (p[0] - c[0]) - s * (p[1] - c[1]), c[1] + s * (p[0] - c[0]) + k * (p[1] - c[1])];
}
/**
 * The pose of the chain for the head pivot at P2 and the head normal (the direction the screen looks to) at angle `nu`:
 * the elbow p1 from the lengths of the arms (the branch is kin.elbow: +1 — to the left of the line from the wall pivot to the head
 * pivot), the turn of each link against the pose of the model. Returns null when P2 is out of reach.
 * @returns {{ P: number[][], f1: number, f2: number, fh: number, d: number }|null}
 */
export function swSolve(kin, P2, nu) {
  const [p0, p1, p2] = kin.pins.map(p => p.p);
  const L1 = kin.len.arm1,
    L2 = kin.len.arm2;
  const vx = P2[0] - p0[0],
    vy = P2[1] - p0[1],
    d = Math.hypot(vx, vy);
  if (d > L1 + L2 + 1e-9 || d < Math.abs(L1 - L2) - 1e-9 || d < 1e-9) return null;
  const a = (d * d + L1 * L1 - L2 * L2) / (2 * d),
    h = Math.sqrt(Math.max(0, L1 * L1 - a * a)),
    ux = vx / d,
    uy = vy / d;
  const P1 = [p0[0] + a * ux - kin.elbow * h * uy, p0[1] + a * uy + kin.elbow * h * ux];
  return {
    P: [p0.slice(), P1, P2.slice()],
    f1: swAng(p0, P1) - swAng(p0, p1),
    f2: swAng(P1, P2) - swAng(p1, p2),
    fh: nu - (kin.head.nu * Math.PI) / 180,
    d
  };
}
/**
 * The motion of a part of the model in the pose: a function (x, y, z) → [x, y, z] from the frame of the model to the frame of the
 * room (the first link turns about the wall pivot, the second about the elbow, the head about the head pivot; the plate stays).
 * @param {'wall'|'arm1'|'arm2'|'head'} role
 */
export function swMap(kin, pose, role) {
  const [p0, p1, p2] = kin.pins.map(p => p.p);
  const [Q0, Q1, Q2] = pose.P;
  if (role === 'arm1') return (x, y, z) => [...swRot([x, y], p0, pose.f1), z];
  if (role === 'arm2') {
    const c = Math.cos(pose.f2),
      s = Math.sin(pose.f2);
    return (x, y, z) => [Q1[0] + c * (x - p1[0]) - s * (y - p1[1]), Q1[1] + s * (x - p1[0]) + c * (y - p1[1]), z];
  }
  if (role === 'head') {
    const c = Math.cos(pose.fh),
      s = Math.sin(pose.fh);
    return (x, y, z) => [Q2[0] + c * (x - p2[0]) - s * (y - p2[1]), Q2[1] + s * (x - p2[0]) + c * (y - p2[1]), z];
  }
  return (x, y, z) => [x, y, z];
}
/** The convex shape of a part (kin.shapes[name]) in the pose: { poly: [[x, y]…], z: [[lo, hi]…] }; role as in swMap. */
function swShape(kin, pose, name, role) {
  const S = kin.shapes[name],
    f = swMap(kin, pose, role);
  return { poly: S.poly.map(([x, y]) => f(x, y, 0).slice(0, 2)), z: S.z };
}
/** Do two convex polygons overlap by more than `tol` mm (the separating axis test; touching does not count)? */
function swPolyHit(A, B, tol = 0.3) {
  for (const P of [A, B])
    for (let i = 0; i < P.length; i++) {
      const a = P[i],
        b = P[(i + 1) % P.length];
      const nx = b[1] - a[1],
        ny = a[0] - b[0],
        n = Math.hypot(nx, ny);
      if (n < 1e-9) continue;
      let lo1 = 1e9,
        hi1 = -1e9,
        lo2 = 1e9,
        hi2 = -1e9;
      for (const p of A) {
        const v = (p[0] * nx + p[1] * ny) / n;
        lo1 = Math.min(lo1, v);
        hi1 = Math.max(hi1, v);
      }
      for (const p of B) {
        const v = (p[0] * nx + p[1] * ny) / n;
        lo2 = Math.min(lo2, v);
        hi2 = Math.max(hi2, v);
      }
      if (hi1 <= lo2 + tol || hi2 <= lo1 + tol) return false;
    }
  return true;
}
/**
 * The pairs of the bracket that overlap in the pose (the bodies of the parts overlap in plan and in height) and the parts that go
 * through the wall (y < −tol): a list of strings 'arm1~head', 'wall~arm2' … The neighbours at a pivot (wall–arm1, arm1–arm2,
 * arm2–knuckle) share their pin and are not compared.
 * @returns {string[]}
 */
export function swHits(kin, pose, tol = 0.3) {
  const sh = {
    plate: swShape(kin, pose, 'plate', 'head'),
    knuckle: swShape(kin, pose, 'knuckle', 'head'),
    arm1: swShape(kin, pose, 'arm1', 'arm1'),
    arm2: swShape(kin, pose, 'arm2', 'arm2'),
    wall: swShape(kin, pose, 'wall', 'wall')
  };
  const out = [];
  // z — a list of height ranges [lo, hi] (the two straps of the arm 1 have a gap between them where the arm 2 and the knuckle sit)
  const zov = (a, b) => a.z.some(u => b.z.some(v => Math.min(u[1], v[1]) - Math.max(u[0], v[0]) > 0.5));
  const pairs = [
    ['wall', 'arm2'],
    ['wall', 'plate'],
    ['wall', 'knuckle'],
    ['arm1', 'plate'],
    ['arm1', 'knuckle'],
    ['arm2', 'plate']
  ];
  for (const [a, b] of pairs) if (zov(sh[a], sh[b]) && swPolyHit(sh[a].poly, sh[b].poly, tol)) out.push(a + '~' + b);
  for (const k of ['arm1', 'arm2', 'plate', 'knuckle'])
    if (sh[k].poly.some(p => p[1] < -tol)) out.push('through-the-wall:' + k);
  return out;
}
/** Distance from the point p to the segment a–b. */
function swSegDist(p, a, b) {
  const vx = b[0] - a[0],
    vy = b[1] - a[1],
    l = vx * vx + vy * vy;
  const t = l < 1e-12 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / l));
  return Math.hypot(p[0] - a[0] - t * vx, p[1] - a[1] - t * vy);
}
/** The part of the segment a–b inside the convex polygon (or the shortest distance from it to the polygon): the distance, 0 inside; the polygon is counter-clockwise. */
export function swSegPolyDist(a, b, poly) {
  let best = 1e9;
  const n = poly.length;
  const inside = p => {
    for (let i = 0; i < n; i++) {
      const u = poly[i],
        v = poly[(i + 1) % n];
      if ((v[0] - u[0]) * (p[1] - u[1]) - (v[1] - u[1]) * (p[0] - u[0]) < 0) return false;
    }
    return true;
  };
  if (inside(a) || inside(b)) return 0;
  for (let i = 0; i < n; i++) {
    const u = poly[i],
      v = poly[(i + 1) % n];
    // segments cross?
    const d1 = (b[0] - a[0]) * (u[1] - a[1]) - (b[1] - a[1]) * (u[0] - a[0]),
      d2 = (b[0] - a[0]) * (v[1] - a[1]) - (b[1] - a[1]) * (v[0] - a[0]),
      d3 = (v[0] - u[0]) * (a[1] - u[1]) - (v[1] - u[1]) * (a[0] - u[0]),
      d4 = (v[0] - u[0]) * (b[1] - u[1]) - (v[1] - u[1]) * (b[0] - u[0]);
    if (d1 * d2 < 0 && d3 * d4 < 0) return 0;
    best = Math.min(best, swSegDist(u, a, b), swSegDist(v, a, b), swSegDist(a, u, v), swSegDist(b, u, v));
  }
  return best;
}
