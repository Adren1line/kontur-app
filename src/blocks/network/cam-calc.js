/**
 * blocks/network/cam-calc
 *
 * Video surveillance of the network block (kinds `cam` and `nvr` of the type `net`): the field of view of a camera on the plan and in 3D with the shadow of the walls (the scene of wifi-model: a wall stops the
 * view, a window and an opening do not, a door does), the pixel density along the view and the distances of the four requirements of IEC 62676-4:2014 (detection 25, observation 63, recognition 125,
 * identification 250 px/m), the Wi-Fi level at the place of a Wi-Fi camera, the archive of a recorder (days = disks / (bit rate × cameras)). Pure numbers from the entity and the scene; no drawing.
 * The angle across the frame is the datasheet one (a wide lens bends the image, so the focal length and the sensor give a different, rectilinear angle); the density along the view is tied to the
 * datasheet DORI distances of the lens: density = K / distance, K = 25 px/m × the datasheet detection distance (scaled by tan(angle / 2) for another zoom position).
 */
import { netModel } from './net-data.js';
import { netReachable } from './net-links.js';
import { netWifiLevel, sceneSig, wifiScene } from './wifi-model.js';

/** Requirements of IEC 62676-4:2014 (the DORI of the datasheets): id, name, pixels per metre of the target, colour of the zone on the plan. */
const DORI = [
  { id: 'detect', n: 'Обнаружение', px: 25, col: '#f2c230' },
  { id: 'observe', n: 'Наблюдение', px: 63, col: '#9ccc3c' },
  { id: 'recognize', n: 'Распознавание', px: 125, col: '#2eb85c' },
  { id: 'identify', n: 'Идентификация', px: 250, col: '#2e9be0' }
];
/** Height of the target the view is counted to (the face of a standing person), mm. */
const CAM_TARGET_Z = 1500;
/** Default tilt of a camera below the horizon, degrees (a setting of the user, not a datasheet number). */
const CAM_TILT = 25;
/** The bit rate (kbit/s) taken for a model whose datasheet gives none: the stream of the 2560 × 1440 Wi-Fi camera of the same maker (4096). Replaced by the `kbps` of the element. */
const KBPS_ASSUMED = 4096;
/** Wi-Fi level (dBm) below which a Wi-Fi camera's video is not reliable (the «good» class of the coverage map). */
export const CAM_WIFI_MIN = -67;
const CAM_RAD = Math.PI / 180;
/** The camera part of the model of a device, or null for a device that is not a camera. */
export const camData = e => (e.kind === 'cam' ? netModel(e).cam || null : null);
/** The recorder part of the model of a device, or null. */
export const nvrData = e => (e.kind === 'nvr' ? netModel(e).nvr || null : null);
/** The lens of the element: [focal, horizontal °, vertical ° or null, DORI or null] (the chosen one, the first by default). */
function camLens(e) {
  const c = camData(e);
  return c.lenses[Math.min(c.lenses.length - 1, Math.max(0, +e.lens || 0))];
}
/** Angle of view across the frame, degrees: the datasheet angle of the lens; a zoom lens takes the `fov` of the element between its two ends. */
function camFov(e) {
  const c = camData(e);
  if (!c.zoom) return camLens(e)[1];
  const a = c.lenses[0][1],
    b = c.lenses[c.lenses.length - 1][1];
  const v = e.fov != null && e.fov !== '' ? +e.fov : a;
  return Math.min(Math.max(a, b), Math.max(Math.min(a, b), v));
}
/** Angle of view across the height of the frame, degrees: the datasheet one, scaled with the zoom; a lens without it takes the rectilinear angle of the frame ratio. */
function camVFov(e) {
  const c = camData(e),
    L = camLens(e),
    f = camFov(e);
  const asp = c.res[1] / c.res[0];
  if (L[2] && !c.zoom) return L[2];
  return (2 * Math.atan(Math.tan((f * CAM_RAD) / 2) * asp)) / CAM_RAD;
}
/** Tilt below the horizon, degrees. */
export const camTilt = e => (e.tilt != null && e.tilt !== '' ? +e.tilt : CAM_TILT);
/** K of the camera: pixels per metre × metres (density = K / distance along the view) at the angle in use, from the datasheet detection distance (a rectilinear count of the frame when the lens has none). */
function camK(e) {
  const c = camData(e),
    f = camFov(e);
  let ref = camLens(e);
  if (!ref[3]) ref = c.lenses.find(l => l[3]) || null;
  if (!ref) return c.res[0] / (2 * Math.tan((f * CAM_RAD) / 2));
  return (DORI[0].px * ref[3][0] * Math.tan((ref[1] * CAM_RAD) / 2)) / Math.tan((f * CAM_RAD) / 2);
}
/** Distance along the view (m) at which the camera gives px pixels per metre. */
const camDist = (e, px) => camK(e) / px;
/** Pixel density (px/m) at a distance along the view (m). */
const camDensity = (e, d) => (d > 0 ? camK(e) / d : Infinity);
/** Bit rate of the stream, kbit/s: the `kbps` of the element, else the highest rate of the datasheet, else KBPS_ASSUMED. */
export function camKbps(e) {
  if (e.kbps != null && e.kbps !== '' && +e.kbps > 0) return +e.kbps;
  return camData(e).kbps || KBPS_ASSUMED;
}
/**
 * Distance (mm) a view ray goes from (ox, oy) along the unit vector (dx, dy) before a wall stops it, at most rmax. The wall is stopped at its near face (half thickness before the axis);
 * a window and an opening let the view through where the ray passes them at the height z, a door does not.
 */
function camRay(scene, ox, oy, dx, dy, rmax, z) {
  let best = rmax;
  for (const w of scene.walls) {
    const ex = w.bx - w.ax,
      ey = w.by - w.ay;
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) continue;
    const qx = w.ax - ox,
      qy = w.ay - oy;
    const t = (qx * ey - qy * ex) / den,
      u = (qx * dy - qy * dx) / den;
    if (t <= 1e-6 || t >= best + w.th || u < 0 || u > 1) continue;
    if (z < w.z0 || z > w.z1) continue;
    const s = u * w.L;
    if (w.ops.some(o => (o.t === 'window' || o.t === 'opening') && s >= o.s0 && s <= o.s1 && z >= o.z0 && z <= o.z1))
      continue;
    const cos = Math.max(0.2, Math.abs(dx * w.nx + dy * w.ny));
    const face = Math.max(0, t - w.th / 2 / cos);
    if (face < best) best = face;
  }
  return best;
}
/** Direction the camera looks in on the plan, radians (local +y of the device turned by `rot`). */
const camDir = e => (e.rot || 0) + Math.PI / 2;
/**
 * Geometry of the view of a camera on the ground (the plane of the target): { dir, fov, near, far (mm; horizontal limits of the tilt and the vertical angle), levels: [{ ...DORI, d (m along the view), r (mm on the plan) }] }.
 * The vertical angle with the tilt gives the nearest and the farthest point the frame reaches on the target plane.
 */
export function camGeom(e) {
  const fov = camFov(e),
    v = camVFov(e),
    t = camTilt(e);
  const dz = Math.max(0, (+e.z || 0) - CAM_TARGET_Z);
  const lo = t - v / 2,
    hi = t + v / 2;
  const far = dz > 0 && lo > 0.5 ? dz / Math.tan(lo * CAM_RAD) : Infinity;
  const near = dz > 0 && hi < 89.5 ? dz / Math.tan(hi * CAM_RAD) : 0;
  const levels = DORI.map(l => {
    const d = camDist(e, l.px);
    return { ...l, d, r: Math.sqrt(Math.max(0, (d * 1000) ** 2 - dz * dz)) };
  });
  return { dir: camDir(e), fov, v, tilt: t, near, far, levels, dz };
}
const ZC = new Map();
/**
 * The field of view with the shadow of the walls: { key, g (camGeom), levels: [{ ...DORI, r, poly: [{x, y}], out (far edge by rays), inn (near edge by rays or null) }] } — nested polygons (identification inside, detection outside), cut by the walls of the
 * current level and by the tilt (nearest and farthest point). Cached by the scene signature and the fields that matter.
 */
export function camZone(e) {
  const key = [sceneSig(), e.p.x, e.p.y, e.rot, e.z, e.model, e.fov, e.lens, e.tilt].join('|');
  const id = e.id == null ? 'ghost' : e.id;
  const c = ZC.get(id);
  if (c && c.key === key) return c;
  const g = camGeom(e),
    scene = wifiScene();
  const rmax = Math.min(g.far, g.levels[0].r);
  const n = Math.max(8, Math.ceil(g.fov / 1.5));
  const rays = [];
  for (let k = 0; k <= n; k++) {
    const a = g.dir - (g.fov * CAM_RAD) / 2 + (k * g.fov * CAM_RAD) / n;
    const dx = Math.cos(a),
      dy = Math.sin(a);
    rays.push({ dx, dy, L: rmax > 0 ? camRay(scene, e.p.x, e.p.y, dx, dy, rmax, CAM_TARGET_Z) : 0 });
  }
  const levels = g.levels.map(l => {
    const R = Math.min(l.r, g.far);
    const out = rays.map(q => {
      const r = Math.min(R, q.L);
      return { x: e.p.x + q.dx * r, y: e.p.y + q.dy * r, r };
    });
    let poly,
      inn = null;
    if (g.near > 0) {
      inn = rays.map((q, i) => {
        const r = Math.min(g.near, out[i].r);
        return { x: e.p.x + q.dx * r, y: e.p.y + q.dy * r };
      });
      poly = out.concat(inn.slice().reverse());
    } else poly = [{ x: e.p.x, y: e.p.y }].concat(out);
    return { ...l, r: R, out: out.map(p => ({ x: p.x, y: p.y })), inn, poly: poly.map(p => ({ x: p.x, y: p.y })) };
  });
  const z = { key, g, levels };
  ZC.set(id, z);
  return z;
}
/**
 * What a camera sees at a point of the plan: { see (the point is in the field of view and not behind a wall), ppm (pixels per metre, 0 when not seen), level (index in DORI of the best requirement met, −1 when below detection), why ('angle' | 'range' | 'near' | 'wall' | '') }.
 */
function camSees(e, x, y) {
  const g = camGeom(e);
  const dx = x - e.p.x,
    dy = y - e.p.y,
    r = Math.hypot(dx, dy);
  const out = { see: false, ppm: 0, level: -1, why: '' };
  if (r < 1) return out;
  let da = Math.atan2(dy, dx) - g.dir;
  da = Math.atan2(Math.sin(da), Math.cos(da));
  if (Math.abs(da) > (g.fov * CAM_RAD) / 2 + 1e-9) return { ...out, why: 'angle' };
  if (r < g.near) return { ...out, why: 'near' };
  const slant = Math.hypot(r, g.dz) / 1000;
  const ppm = camDensity(e, slant);
  if (r > g.far || ppm < DORI[0].px) return { ...out, why: 'range' };
  if (camRay(wifiScene(), e.p.x, e.p.y, dx / r, dy / r, r, CAM_TARGET_Z) < r - 1) return { ...out, why: 'wall' };
  let level = 0;
  while (level < DORI.length - 1 && ppm >= DORI[level + 1].px) level++;
  return { see: true, ppm, level, why: '' };
}
/** Signature of what the 3D model of the zone depends on (the key of the cached zone), for k3 of the element. */
export const camZoneKey = e => (e.kind === 'cam' && e.p ? camZone(e).key : 0);
/** Wi-Fi level (dBm) at the place of a Wi-Fi camera on its band (2,4 GHz for the camera of the catalogue), null when the project has no source. */
export function camWifiLevel(e) {
  return netWifiLevel('2.4', e.p.x, e.p.y, +e.z || 0);
}
/** Cameras of the current level (visible elements of kind cam): [element]. */
export const camsOf = G => G.nets.filter(n => n.kind === 'cam');
/**
 * Load of a recorder: { cams (cameras it records), ch (channels), kbps (sum), mbps, inMbps, perDay (bytes a day), cap (bytes of the disks), days (the archive), tb (TB of the disks), hdd }.
 * A camera belongs to the nearest recorder along the cables; cameras without a cable (Wi-Fi) belong to the only recorder of the level. Disks: `hdd` × `hddTb` TB (1 TB = 10^12 bytes) of the element.
 */
export function nvrLoad(G, e) {
  const d = nvrData(e);
  const nvrs = G.nets.filter(n => n.kind === 'nvr');
  const cams = camsOf(G).filter(c => {
    const own = netReachable(G, c, n => n.kind === 'nvr')[0];
    return own ? own.id === e.id : nvrs.length === 1;
  });
  const kbps = cams.reduce((a, c) => a + camKbps(c), 0);
  const hdd = Math.max(0, Math.min(d.hdd, e.hdd != null && e.hdd !== '' ? +e.hdd : 1));
  const tb = Math.max(0, Math.min(d.hddTb, e.hddTb != null && e.hddTb !== '' ? +e.hddTb : 4));
  const perDay = (kbps * 1000 * 86400) / 8;
  const cap = hdd * tb * 1e12;
  return {
    cams,
    ch: d.ch,
    kbps,
    mbps: kbps / 1000,
    inMbps: d.inMbps,
    perDay,
    cap,
    days: perDay > 0 ? cap / perDay : Infinity,
    tb: hdd * tb,
    hdd
  };
}
/** Days the archive of a recorder has to hold (the `days` of the element, 14 by default — a setting of the user). */
export const nvrDays = e => (e.days != null && e.days !== '' && +e.days > 0 ? +e.days : 14);
