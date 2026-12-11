/**
 * views/cam-math.js
 *
 * The camera of the project («Камера», element `cam`) as pure numbers, no DOM and no three.js: focal length ↔ field of view (frame width 36 mm),
 * the frame formats, the pose (eye, target, direction) of a targeted or a free camera, the fitting of the frame into a window, the lens shift of the
 * vertical correction, and the camera as a source of a render on a sheet (`camSheetSrc`, the same data that `pic3dCam` of sheet-pic.js gives).
 * The element itself, its drawing, its grips and the view from the camera are in camera.js.
 */
/** Width of the frame the focal length is counted for, mm (a full frame): the field of view across the frame is 2·atan(18 / f). */
export const CAM_SENSOR = 36;
/** Limits of the focal length, mm (a wide lens … a long one) and its default; the plan grips of the cone keep the focal length inside. */
export const CAM_F = { min: 10, max: 300, def: 35 };
/** Frame formats: [id, name, width / height]. «A» is the format of a drawing sheet (A4 … A0), √2 : 1. */
export const CAM_FORMATS = [
  ['16:9', '16 : 9', 16 / 9],
  ['4:3', '4 : 3', 4 / 3],
  ['3:2', '3 : 2', 3 / 2],
  ['1:1', '1 : 1', 1],
  ['A', 'Лист A (√2 : 1)', Math.SQRT2]
];
/** Defaults of a new camera (heights above the floor of the level, mm; clip planes, mm). */
export const CAM_DEF = { h: 1600, th: 1500, f: CAM_F.def, fmt: '16:9', near: 100, far: 100000, vc: false, d: 4000 };
/** Safe frames drawn over the view from the camera, share of the frame: [action safe, title safe]. */
const CAM_SAFE = [0.9, 0.8];
const RAD = Math.PI / 180;

/** Aspect (width / height) of a frame format; an unknown one is 16 : 9. */
export function camAspect(fmt) {
  const f = CAM_FORMATS.find(x => x[0] === fmt);
  return f ? f[2] : 16 / 9;
}
/** Field of view across the frame (deg) of the focal length f (mm). */
export function fovFromF(f, sensor = CAM_SENSOR) {
  return (2 * Math.atan(sensor / 2 / Math.max(1e-6, f)) * 180) / Math.PI;
}
/** Focal length (mm) that gives the field of view `fov` (deg) across the frame. */
export function fFromFov(fov, sensor = CAM_SENSOR) {
  return sensor / 2 / Math.tan((Math.max(1e-3, Math.min(179.9, fov)) * RAD) / 2);
}
/** Field of view across the height of the frame (deg) for the focal length f and the aspect of the frame. */
function vfovFromF(f, aspect) {
  return (2 * Math.atan(CAM_SENSOR / 2 / Math.max(1e-6, f) / (aspect || 1)) * 180) / Math.PI;
}
/** Focal length held inside the limits of `CAM_F`. */
export function clampF(f) {
  return Math.min(CAM_F.max, Math.max(CAM_F.min, +f || CAM_F.def));
}
/** True for a free camera (a position and a direction); a targeted one has a target point. */
export const camFree = e => e.kind === 'free';
/**
 * The pose of a camera in the world, mm: { eye, tgt, dir (unit), yaw (rad), pitch (rad, down is negative), dist (eye → target), hdist (on the plan) }.
 * `z0` is the elevation of the floor of the level the camera stands on. A targeted camera looks at (tp, z0 + th); a free one along (a, pitch°) and its
 * `d` is the length of the cone and the distance to the orbit target of the view.
 */
export function camPose(e, z0 = 0) {
  const eye = [e.p.x, e.p.y, z0 + (+e.h || 0)];
  let dir;
  let dist;
  if (camFree(e)) {
    const a = +e.a || 0,
      p = (+e.pitch || 0) * RAD;
    dir = [Math.cos(a) * Math.cos(p), Math.sin(a) * Math.cos(p), Math.sin(p)];
    dist = Math.max(100, +e.d || CAM_DEF.d);
  } else {
    const t = e.tp || { x: e.p.x + 1000, y: e.p.y };
    const d = [t.x - eye[0], t.y - eye[1], z0 + (+e.th || 0) - eye[2]];
    dist = Math.hypot(...d);
    dir = dist > 1e-6 ? d.map(v => v / dist) : [1, 0, 0];
    dist = Math.max(100, dist);
  }
  const tgt = [eye[0] + dir[0] * dist, eye[1] + dir[1] * dist, eye[2] + dir[2] * dist];
  const hd = Math.hypot(dir[0], dir[1]);
  return {
    eye,
    tgt,
    dir,
    yaw: Math.atan2(dir[1], dir[0]),
    pitch: Math.atan2(dir[2], hd),
    dist,
    hdist: dist * hd
  };
}
/**
 * The fields that make a pose of the view: `eye` and `tgt` in the world (mm), z0 the floor of the level. For a targeted camera { p, tp, h, th }, for a free
 * one { p, a, pitch (deg), h, d }; the caller writes them into the element.
 */
export function camFieldsFromPose(e, eye, tgt, z0 = 0) {
  const d = [tgt[0] - eye[0], tgt[1] - eye[1], tgt[2] - eye[2]];
  const L = Math.hypot(...d) || 1;
  const out = { p: { x: eye[0], y: eye[1] }, h: eye[2] - z0 };
  if (camFree(e)) {
    out.a = Math.atan2(d[1], d[0]);
    out.pitch = Math.asin(Math.max(-1, Math.min(1, d[2] / L))) / RAD;
    out.d = Math.max(100, L);
  } else {
    out.tp = { x: tgt[0], y: tgt[1] };
    out.th = tgt[2] - z0;
  }
  return out;
}
/**
 * The cone of view on the plan: the points of the two edges at the length `len` and the half angle (rad): { l, r, half } with l, r = { x, y }.
 */
export function camCone(e, z0, len) {
  const P = camPose(e, z0);
  const half = Math.atan(CAM_SENSOR / 2 / clampF(e.f));
  const y = P.yaw;
  return {
    half,
    l: { x: e.p.x + Math.cos(y + half) * len, y: e.p.y + Math.sin(y + half) * len },
    r: { x: e.p.x + Math.cos(y - half) * len, y: e.p.y + Math.sin(y - half) * len }
  };
}
/** The focal length (mm) that a grip of a cone edge at the plan point `q` gives: the half angle is the angle between the view direction and the edge. */
export function camFFromEdge(e, z0, q) {
  const P = camPose(e, z0);
  let d = Math.atan2(q.y - e.p.y, q.x - e.p.x) - P.yaw;
  d = Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
  return clampF(CAM_SENSOR / 2 / Math.tan(Math.max(0.02, Math.min(Math.PI / 2 - 0.01, d))));
}
/**
 * The frame of a camera inside a window of w × h px: { tanV (tangent of the half vertical angle of the WINDOW), fw, fh, fx, fy (the frame rectangle, px) }.
 * The frame takes the share `q` of the window along the side that limits it, so that the camera sees exactly the frame (what is outside is only the dimmed rest).
 */
function camFrameFit(f, aspect, w, h, q = 0.94) {
  const tanVF = CAM_SENSOR / 2 / clampF(f) / aspect;
  let fw, fh;
  if (aspect >= w / h) {
    fw = w * q;
    fh = fw / aspect;
  } else {
    fh = h * q;
    fw = fh * aspect;
  }
  return { tanV: tanVF * (h / fh), fw, fh, fx: (w - fw) / 2, fy: (h - fh) / 2 };
}
/**
 * The vertical correction: the lens is shifted instead of the camera tilted, so that the vertical lines stay vertical. The camera looks along the horizon
 * and the picture is moved up by `s` of the half height of the window (NDC, > 0 — up) so that the centre of the frame shows the point at the pitch
 * `pitch` (rad). tanV is the tangent of the half vertical angle of the window.
 */
function camShiftNdc(pitch, tanV) {
  return -Math.tan(pitch) / tanV;
}
/** The pitch (rad) of the centre of the frame of a horizontal camera whose picture is shifted by `s` (see camShiftNdc). */
function camPitchOfShift(s, tanV) {
  return Math.atan(-s * tanV);
}
/**
 * A camera as a source of a render on a sheet: the data of a camera viewport (`src`) and the frame in mm. The perspective is the one of the focal length
 * for the frame of the format; the clip planes and the vertical correction go with it (camOf of soft3d.js reads them).
 * @param {object} e element `cam`
 * @param {number} z0 elevation of the floor of its level, mm
 * @param {number} [wMm] width of the frame, mm
 * @returns {{src:object,w:number,h:number}}
 */
export function camSheetSrc(e, z0 = 0, wMm = 180) {
  const P = camPose(e, z0);
  const A = camAspect(e.fmt);
  return {
    src: {
      k: 'cam',
      view: 'iso',
      dir: P.dir.map(v => Math.round(v * 1e6) / 1e6),
      tgt: P.tgt.map(v => Math.round(v)),
      from: null,
      ids: null,
      style: 'color',
      persp: true,
      fov: vfovFromF(e.f, A),
      dist: Math.round(P.dist),
      fit: false,
      allLv: true,
      cutZ: 0,
      near: +e.near || CAM_DEF.near,
      far: +e.far || CAM_DEF.far,
      vc: !!e.vc,
      camId: e.id
    },
    w: wMm,
    h: Math.round((wMm / A) * 10) / 10
  };
}
