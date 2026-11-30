import { cross3, norm3 } from './mixers.js';
import { clamp } from '../../core/geom.js';

/**
 * blocks/plumbing/manifold-3d
 *
 * WebGL view of the collector node editor: the camera (orbit, pan, zoom to the cursor), the projection of a point and the ray of the cursor, the GL program and
 * the normals shared with other 3D views, the picking of a mesh. The editor itself (commands, snaps, panels) is in manifold-ed.js.
 */



/* ---- the WebGL view of the collector editor ---- */
export const MF3 = {
  cam: null,
  snap: 10,
  sel: null,
  hov: null,
  drag: null,
  id: null,
  gl: null,
  cv: null,
  ov: null,
  meshes: [],
  lines: null,
  lay: null,
  clash: [],
  mats: null
};
export const v3sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  v3add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  v3mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  v3dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/**
 * Puts the camera in front of the layout g: the target is the centre of its bounds, the distance is the smallest one at which all eight corners of the box
 * stay inside the view (the vertical field of view and the aspect of the canvas), with a margin.
 */
export function mf3Fit(g) {
  const cx = (g.xMin + g.xMax) / 2,
    cz = (g.zMin + g.zMax) / 2;
  const ext = Math.max(g.xMax - g.xMin, g.zMax - g.zMin, 400);
  const cam = { t: [cx, g.yMax / 2, cz], dist: ext * 1.45, az: -0.45, el: 0.25 };
  MF3.cam = cam;
  let a = 1.5;
  try {
    const r = MF3.cv && MF3.cv.getBoundingClientRect();
    if (r && r.width > 0 && r.height > 0) a = r.width / r.height;
  } catch (err) {
    a = 1.5;
  }
  const { f, rt, up } = mf3Basis();
  const th = Math.tan(MF3_FOV / 2);
  let need = 0;
  for (const x of [g.xMin, g.xMax])
    for (const y of [0, g.yMax])
      for (const z of [g.zMin, g.zMax]) {
        const d = v3sub([x, y, z], cam.t);
        const zf = v3dot(d, f);
        need = Math.max(
          need,
          (Math.abs(v3dot(d, rt)) * 1.12) / (th * a) - zf,
          (Math.abs(v3dot(d, up)) * 1.12) / th - zf
        );
      }
  cam.dist = Math.max(need, 300);
}
/** The camera basis: the eye, the forward, right and up vectors (the elevation is kept in a range). */
export function mf3Basis() {
  const c = MF3.cam;
  c.el = clamp(c.el, -1.45, 1.45);
  const ce = Math.cos(c.el);
  const eye = [
    c.t[0] + c.dist * ce * Math.sin(c.az),
    c.t[1] + c.dist * ce * Math.cos(c.az),
    c.t[2] + c.dist * Math.sin(c.el)
  ];
  const f = norm3(v3sub(c.t, eye));
  const rt = norm3(cross3(f, [0, 0, 1]));
  const up = cross3(rt, f);
  return { eye, f, rt, up };
}
export const MF3_FOV = 0.62;
/** The view-projection matrix of the editor camera (column-major) and the eye. */
export function mf3Mats() {
  const { eye, f, rt, up } = mf3Basis();
  const W = MF3.cv.width,
    H = MF3.cv.height,
    a = W / H;
  const n = Math.max(5, MF3.cam.dist * 0.02),
    fa = MF3.cam.dist * 20;
  const V = [
    rt[0],
    up[0],
    -f[0],
    0,
    rt[1],
    up[1],
    -f[1],
    0,
    rt[2],
    up[2],
    -f[2],
    0,
    -v3dot(rt, eye),
    -v3dot(up, eye),
    v3dot(f, eye),
    1
  ];
  const t = 1 / Math.tan(MF3_FOV / 2);
  const P = [t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (fa + n) / (n - fa), -1, 0, 0, (2 * fa * n) / (n - fa), 0];
  const M = new Array(16).fill(0);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) M[j * 4 + i] += P[k * 4 + i] * V[j * 4 + k];
  return { M, eye };
}
export function mf3Proj(p) {
  const { M } = MF3.mats;
  const x = M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12],
    y = M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13],
    w = M[3] * p[0] + M[7] * p[1] + M[11] * p[2] + M[15];
  const r = MF3.cv.getBoundingClientRect();
  return { x: ((x / w) * 0.5 + 0.5) * r.width, y: (0.5 - (y / w) * 0.5) * r.height, ok: w > 0 };
}
/** The ray of the cursor of a pointer event: { o (the eye), d (unit direction) }. */
export function mf3Ray(ev) {
  const r = MF3.cv.getBoundingClientRect();
  const nx = ((ev.clientX - r.left) / r.width) * 2 - 1,
    ny = 1 - ((ev.clientY - r.top) / r.height) * 2;
  const { eye, f, rt, up } = mf3Basis();
  const t = Math.tan(MF3_FOV / 2),
    a = r.width / r.height;
  return { o: eye, d: norm3(v3add(f, v3add(v3mul(rt, nx * t * a), v3mul(up, ny * t)))) };
}
export function mf3GL(cv) {
  const gl = cv.getContext('webgl', { antialias: true, preserveDrawingBuffer: true });
  if (!gl) return null;
  gl.getExtension('OES_standard_derivatives');
  const vs = `attribute vec3 p;attribute vec3 n;uniform mat4 M;varying vec3 vn;varying vec3 vp;void main(){vn=n;vp=p;gl_Position=M*vec4(p,1.0);}`;
  const fs = `#extension GL_OES_standard_derivatives : enable
precision mediump float;varying vec3 vn;varying vec3 vp;uniform vec3 col;uniform float op;uniform vec3 eye;uniform float flat_;void main(){if(flat_>0.5){gl_FragColor=vec4(col,op);return;}vec3 N=normalize(vn);vec3 V=normalize(eye-vp);if(dot(N,V)<0.0)N=-N;vec3 L1=normalize(vec3(0.35,0.8,0.9)),L2=normalize(vec3(-0.6,0.4,-0.3));float d=0.38+0.52*max(dot(N,L1),0.0)+0.22*max(dot(N,L2),0.0);vec3 H=normalize(L1+V);float s=pow(max(dot(N,H),0.0),48.0)*0.32;gl_FragColor=vec4(col*d+s,op);}`;
  const sh = (t, s) => {
    const o = gl.createShader(t);
    gl.shaderSource(o, s);
    gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
    return o;
  };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(pr);
  gl.useProgram(pr);
  const L = {
    M: gl.getUniformLocation(pr, 'M'),
    col: gl.getUniformLocation(pr, 'col'),
    op: gl.getUniformLocation(pr, 'op'),
    eye: gl.getUniformLocation(pr, 'eye'),
    flat: gl.getUniformLocation(pr, 'flat_'),
    p: gl.getAttribLocation(pr, 'p'),
    n: gl.getAttribLocation(pr, 'n')
  };
  return { gl, pr, L };
}
export function mf3Normals(pos) {
  const n = new Float32Array(pos.length);
  for (let o = 0; o < pos.length; o += 9) {
    const ax = pos[o + 3] - pos[o],
      ay = pos[o + 4] - pos[o + 1],
      az = pos[o + 5] - pos[o + 2],
      bx = pos[o + 6] - pos[o],
      by = pos[o + 7] - pos[o + 1],
      bz = pos[o + 8] - pos[o + 2];
    let x = ay * bz - az * by,
      y = az * bx - ax * bz,
      z = ax * by - ay * bx;
    const l = Math.hypot(x, y, z) || 1;
    for (let k = 0; k < 3; k++) {
      n[o + k * 3] = x / l;
      n[o + k * 3 + 1] = y / l;
      n[o + k * 3 + 2] = z / l;
    }
  }
  return n;
}
// zoom towards the point under the cursor; steps never shrink below a minimum, the pivot follows the camera
export function mf3Zoom(ev) {
  const { eye, f } = mf3Basis();
  const { d: dir } = mf3Ray(ev);
  let P = null;
  try {
    const h = mf3Pick(ev);
    if (h) P = h.p;
  } catch (err) {}
  if (!P) {
    const den = v3dot(dir, f);
    const t = den > 1e-4 ? v3dot(v3sub(MF3.cam.t, eye), f) / den : MF3.cam.dist;
    P = v3add(eye, v3mul(dir, t));
  }
  const dy = ev.deltaY * (ev.deltaMode === 1 ? 33 : ev.deltaMode === 2 ? 400 : 1);
  const k = Math.exp(-dy * 0.0015);
  const d = Math.hypot(...v3sub(P, eye));
  let step = d * (1 - 1 / k);
  if (k > 1) step = Math.max(step, 25);
  const e2 = v3add(eye, v3mul(dir, step));
  const dist = clamp(v3dot(v3sub(P, e2), f), 60, 30000);
  MF3.cam.t = v3add(e2, v3mul(f, dist));
  MF3.cam.dist = dist;
}
/** Ray against one mesh: reports a nearer hit through set(hit); get() gives the best so far. */
function mf3PickMesh(m, o, d, set, get) {
  let best = get();
  // slab test against the mesh box
  let t0 = -1e9,
    t1 = 1e9;
  for (let k = 0; k < 3; k++) {
    if (Math.abs(d[k]) < 1e-9) {
      if (o[k] < m.mn[k] - 1 || o[k] > m.mx[k] + 1) {
        t0 = 1;
        t1 = 0;
        break;
      }
      continue;
    }
    let a = (m.mn[k] - 1 - o[k]) / d[k],
      b = (m.mx[k] + 1 - o[k]) / d[k];
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
  }
  if (t0 > t1 || t1 < 0 || (best && t0 > best.t)) return;
  const p = m.pos;
  for (let i = 0; i < p.length; i += 9) {
    const e1 = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]],
      e2 = [p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]];
    const h = cross3(d, e2),
      a = v3dot(e1, h);
    if (Math.abs(a) < 1e-9) continue;
    const f = 1 / a,
      s = [o[0] - p[i], o[1] - p[i + 1], o[2] - p[i + 2]],
      u = f * v3dot(s, h);
    if (u < 0 || u > 1) continue;
    const q = cross3(s, e1),
      v = f * v3dot(d, q);
    if (v < 0 || u + v > 1) continue;
    const t = f * v3dot(e2, q);
    if (t > 1 && (!best || t < best.t)) best = { t, addr: m.addr, p: v3add(o, v3mul(d, t)) };
  }
  if (best !== get()) set(best);
}
/** The mesh under the cursor: { t, addr, p } for the nearest hit of a mesh with an address, or null. */
export function mf3Pick(ev) {
  const { o, d } = mf3Ray(ev);
  let best = null;
  for (const m of MF3.meshes) {
    if (!m.addr) continue;
    mf3PickMesh(
      m,
      o,
      d,
      h => (best = h),
      () => best
    );
  }
  return best;
}
/** The parameter along the line P0 + t·d that is nearest to the ray of the cursor (null when the line is along the ray). */
export function mf3AxisT(ev, P0, d) {
  const { o, d: r } = mf3Ray(ev);
  const w = v3sub(P0, o);
  const b = v3dot(d, r),
    den = 1 - b * b;
  if (Math.abs(den) < 1e-4) return null;
  return (b * v3dot(r, w) - v3dot(d, w)) / den;
}

