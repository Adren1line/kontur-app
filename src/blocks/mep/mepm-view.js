/**
 * blocks/mep/mepm-view
 *
 * The view of the MEP mode in the main 3D scene (three.js): the projection of a point and the ray of the cursor in the axes of the assembly being edited,
 * the part under the cursor (the ray against the bodies of the assembly), the ports of the other elements under the cursor, and the overlay drawn over the
 * 3D window — the ports (a free one — a ring of the colour of the system, a joined one — a green dot, a forbidden joint — red, the active one — a double
 * ring), the ports of the fixtures and of the riser, the selected and the hovered parts, the ghost of the part being inserted, the line being drawn, the
 * arrow of the flow, the two points of a fastener and the fasteners offered by the step. Nothing here changes the document.
 */
import { MB } from '../../core/mesh.js';
import { asmBodies, asmW } from '../assembly/index.js';
import { lvCur } from '../building/index.js';
import { V3, disposeObj, hit3, meshGroup, req3 } from '../view3d/index.js';
import { MEPM, mepmAsm, mepmPorts, mepmRun, mepmSys, mepmXPorts } from './mepm-core.js';

/** The data of the overlay that are rebuilt after every change: the ports of the other elements, the parts with remarks. */
export const MEPV = {
  g3: null,
  g3key: '',
  cv: null,
  xports: [],
  bad: new Map(),
  dirty: true,
  sig: '',
  raf: 0,
  line: null,
  tip: '',
  /** Called after each redraw of the overlay (the camera moved or the data changed): the panel at the selected part follows it (mepm-ui.js). */
  after: null,
  /** What other files of the mode draw over the scene, in this order: [(g, { seg, label }) => void] by points of the level (the sketch of a route: mepm-sketch-ed.js). */
  layers: [],
  /** The parts seen through the structures (mepmXray): the group in the scene, the object of the 3D view it is a copy of. */
  xr: null,
  xrOf: null,
  /** The simulation shows the water in the pipes (mepsim-view.js). */
  flow: false
};
const xrayM = new Map();
/**
 * The assembly being edited seen through the floor, the walls and the fixtures: a copy of its object of the 3D view (the geometries are shared) in the colour of the system, drawn after
 * everything else over a cleared depth. Follows the object: a new one after a change — a new copy.
 */
function mepmXray(on) {
  const e = on ? mepmAsm() : null,
    o = e ? V3.objs.get(e.id) : null,
    src = o && o.obj.traverse ? o.obj : null;
  if (src === MEPV.xrOf) return;
  MEPV.xrOf = src;
  if (MEPV.xr) V3.scene.remove(MEPV.xr);
  MEPV.xr = null;
  if (!src || !src.clone) return req3();
  const Y = mepmSys(),
    col = (Y && Y.col && Y.col.port) || '#a08060';
  if (!xrayM.has(col))
    xrayM.set(
      col,
      new THREE.MeshLambertMaterial({
        // darker than the colour of the lines: the lights of the scene make it pale
        color: new THREE.Color(col).multiplyScalar(0.62),
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide
      })
    );
  const g = src.clone();
  let first = true;
  g.traverse(m => {
    m.userData = {};
    if (m.isLineSegments) m.visible = false;
    if (!m.isMesh) return;
    m.material = xrayM.get(col);
    m.castShadow = m.receiveShadow = false;
    m.renderOrder = first ? 900 : 901;
    // the depth is cleared once, by the first of them: among themselves the parts hide one another as they should
    if (first) {
      m.onBeforeRender = r => {
        // a translucent thing drawn before may have shut the writing of the depth: the clearing obeys it
        r.state.buffers.depth.setMask(true);
        r.clearDepth();
      };
      // it is to be drawn even when it is out of the picture
      m.frustumCulled = false;
    }
    first = false;
  });
  g.userData.fx = true;
  MEPV.xr = g;
  V3.scene.add(g);
  req3();
}

/** The map of the axes of the assembly being edited to the level (the identity while there is no assembly). */
export function mepmW() {
  const e = mepmAsm();
  return e ? asmW(e) : { pt: q => q.slice(), vec: v => v.slice(), inv: w => w.slice() };
}
let rc0 = null,
  rcT = -1e9;
/**
 * The rectangle of the 3D window on the page, read once per frame: the overlay projects hundreds of points per drawing, and a read of the
 * layout after a change of the page (a panel, a hint) makes the browser lay it out again each time.
 * @returns {{left:number, top:number, width:number, height:number}}
 */
export function mepmRect() {
  const t = performance.now();
  if (!rc0 || t - rcT > 30) {
    rc0 = V3.r.domElement.getBoundingClientRect();
    rcT = t;
  }
  return rc0;
}
/** The screen image of a level point: { x, y (px from the corner of the 3D window), ok }. */
export function mepmProjW(pw) {
  const v = new THREE.Vector3(pw[0], pw[1], pw[2]).project(V3.cam);
  const r = mepmRect();
  return { x: ((v.x + 1) / 2) * r.width, y: ((1 - v.y) / 2) * r.height, ok: v.z > -1 && v.z < 1 };
}
/** The ray of the cursor in the level: { o, d }. */
export function mepmRayW(ev) {
  const r = mepmRect();
  const m = new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, (-(ev.clientY - r.top) / r.height) * 2 + 1);
  const rc = new THREE.Raycaster();
  rc.setFromCamera(m, V3.cam);
  return { o: rc.ray.origin.toArray(), d: rc.ray.direction.toArray() };
}
/** The ray of the cursor in the axes of the assembly. */
export function mepmRay(ev) {
  const W = mepmW(),
    R = mepmRayW(ev);
  const o = W.inv(R.o),
    q = W.inv([R.o[0] + R.d[0], R.o[1] + R.d[1], R.o[2] + R.d[2]]);
  return { o, d: [q[0] - o[0], q[1] - o[1], q[2] - o[2]] };
}
/** The nearest points of the ray (o, d) and of the segment [a, b]: { t (along the ray), s (0…1 along the segment), gap, over (mm beyond an end) }. */
function raySeg(o, d, a, b) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    w = [o[0] - a[0], o[1] - a[1], o[2] - a[2]];
  const A = d[0] * d[0] + d[1] * d[1] + d[2] * d[2],
    B = d[0] * u[0] + d[1] * u[1] + d[2] * u[2],
    C = u[0] * u[0] + u[1] * u[1] + u[2] * u[2],
    D = d[0] * w[0] + d[1] * w[1] + d[2] * w[2],
    E = u[0] * w[0] + u[1] * w[1] + u[2] * w[2];
  const den = A * C - B * B;
  let s = C < 1e-9 ? 0 : den < 1e-9 ? 0 : (A * E - B * D) / den;
  s = Math.max(0, Math.min(1, s));
  const t = Math.max(0, (B * s - D) / A);
  const g = [o[0] + d[0] * t - a[0] - u[0] * s, o[1] + d[1] * t - a[1] - u[1] * s, o[2] + d[2] * t - a[2] - u[2] * s];
  // how far the ray passes beyond an end of the segment along its axis (a body is a cylinder, not a capsule)
  const ul = Math.sqrt(C) || 1;
  const over = Math.abs(g[0] * u[0] + g[1] * u[1] + g[2] * u[2]) / ul;
  return { t, s, gap: Math.hypot(...g), over };
}
/** The parameter along the line P0 + t·d (the axes of the assembly) nearest to the ray of the cursor (null when the line is along the ray). */
export function mepmAxisT(ev, P0, d) {
  const R = mepmRay(ev);
  const w = [P0[0] - R.o[0], P0[1] - R.o[1], P0[2] - R.o[2]];
  const a = d[0] * d[0] + d[1] * d[1] + d[2] * d[2],
    b = d[0] * R.d[0] + d[1] * R.d[1] + d[2] * R.d[2],
    c = R.d[0] * R.d[0] + R.d[1] * R.d[1] + R.d[2] * R.d[2],
    dd = d[0] * w[0] + d[1] * w[1] + d[2] * w[2],
    e = R.d[0] * w[0] + R.d[1] * w[1] + R.d[2] * w[2];
  const den = a * c - b * b;
  return Math.abs(den) < 1e-9 ? null : (b * e - c * dd) / den;
}
/**
 * The part of the assembly under the cursor: the nearest body the ray passes through (a pipe, an arm of a fitting, a fastener).
 * Returns { part, s (0…1 along the body), a, b (the ends of the body in the level), key (the less, the nearer to the camera) } or null. e — another assembly
 * of the level instead of the one being edited (a riser: mepm-riser.js).
 */
export function mepmPickAt(ev, e = mepmAsm()) {
  if (!e) return null;
  const R = mepmRayW(ev),
    W = asmW(e);
  const bs = asmBodies(e).filter(b => b.a);
  for (const pt of e.parts)
    if (pt.prm.host) {
      const a = W.pt(pt.p);
      const t = Math.min(pt.prm.t || 60, 400);
      bs.push({ a, b: W.pt([0, 1, 2].map(i => pt.p[i] + pt.r[1][i] * t)), r: 14, part: pt.id, fix: true });
    }
  let best = null;
  for (const b of bs) {
    const h = raySeg(R.o, R.d, b.a, b.b);
    // a few pixels of tolerance: the size of a pixel at the distance of the hit
    const px = (h.t * Math.tan(((V3.cam.fov || 50) * Math.PI) / 360) * 2) / Math.max(1, V3.r.domElement.clientHeight);
    if (h.gap > b.r + px * 5 || h.over > px * 1.5 + 1) continue;
    // the nearer to the camera wins; of two bodies at one depth — the one whose axis the ray passes nearer to
    const key = h.t - Math.sqrt(Math.max(0, b.r * b.r - h.gap * h.gap)) + h.gap * 0.02 - (b.fix ? 30 : 0);
    if (!best || key < best.key) best = { key, part: b.part, s: h.s, a: b.a, b: b.b };
  }
  return best;
}
/** The port of another element under the cursor (within 16 px), or null: an item of MEPV.xports. */
export function mepmXPortAt(ev) {
  const r = V3.r.domElement.getBoundingClientRect();
  let best = null,
    bd = 16;
  for (const x of MEPV.xports) {
    if (x.used) continue;
    const q = mepmProjW(x.pw);
    if (!q.ok) continue;
    const d = Math.hypot(ev.clientX - r.left - q.x, ev.clientY - r.top - q.y);
    if (d < bd) {
      bd = d;
      best = x;
    }
  }
  return best;
}
/** A point of a surface of the model under the cursor in the axes of the assembly (a wall, a slab, a fixture), or null. */
export function mepmSurfAt(ev) {
  const h = hit3(ev, true);
  return h ? mepmW().inv([h.point.x, h.point.y, h.point.z]) : null;
}
/** Rebuilds the data of the overlay after a change: the ports of the assembly with their state, the ports of the other elements, the remarks. */
export function mepmViewData(checks) {
  const e = mepmAsm(),
    Y = mepmSys();
  MEPM.ed.ports = mepmPorts(e);
  MEPV.xports = Y
    ? mepmXPorts(e, Y).map(x => {
        const k = Y.xport ? Y.xport(x.raw) : { conn: 'spig', dir: x.dw };
        return { ...x, conn: k.conn, dw: k.dir || x.dw, sink: !!k.sink };
      })
    : [];
  MEPV.bad = new Map();
  for (const c of checks || []) if (c.part && (c.sev === 'bad' || !MEPV.bad.has(c.part))) MEPV.bad.set(c.part, c.sev);
  MEPV.dirty = true;
}
let ghostM3 = null;
/**
 * The ghost of the parts being inserted as translucent models of the library in the scene (the 3D of the system: the same build as the assembly itself);
 * parts — the parts in the axes of the assembly, null or [] removes the ghost. The group is not under the root of the model: the picking does not see it.
 */
function mepmGhost3(parts) {
  const key =
    parts && parts.length
      ? JSON.stringify(parts.map(p => [p.k, p.p, p.r, p.prm])) + '|' + (mepmAsm() ? mepmAsm().id : '-')
      : '';
  if (key === MEPV.g3key) return;
  MEPV.g3key = key;
  if (MEPV.g3) {
    V3.scene.remove(MEPV.g3);
    disposeObj(MEPV.g3);
    MEPV.g3 = null;
  }
  const Y = mepmSys();
  if (!key || !Y || !Y.build) return req3();
  const W = mepmW();
  const mb = MB((x, y, z) => W.pt([x, y, z]));
  for (const pt of parts) Y.build(pt, mb, { ...(Y.col || {}), tag: '' });
  const g = meshGroup(mb.meshes(), { edges: false });
  if (!g || !g.traverse) return req3();
  if (!ghostM3)
    ghostM3 = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      side: THREE.DoubleSide
    });
  g.traverse(m => {
    if (m.isMesh) {
      m.material = ghostM3;
      m.castShadow = false;
    } else if (m.isLineSegments) m.visible = false;
  });
  g.userData.fx = true;
  MEPV.g3 = g;
  V3.scene.add(g);
  req3();
}
/** Asks for a redraw of the overlay. */
export function mepmDraw() {
  MEPV.dirty = true;
}
/** Creates the overlay canvas over the 3D window and starts its loop (redrawn when the camera or the data change). */
export function mepmOverlayOn() {
  if (!MEPV.cv) {
    const cv = document.createElement('canvas');
    cv.id = 'mepmOv';
    cv.className = 'mepm-ov';
    MEPV.cv = cv;
  }
  if (MEPV.cv.parentNode !== V3.host) V3.host.appendChild(MEPV.cv);
  MEPV.dirty = true;
  const loop = () => {
    if (!MEPM.on) return;
    MEPV.raf = requestAnimationFrame(loop);
    const c = V3.cam;
    const sig =
      c.matrixWorld.elements.join() +
      c.projectionMatrix.elements.join() +
      V3.host.clientWidth +
      'x' +
      V3.host.clientHeight;
    // the water of the simulation is drawn inside the pipes themselves
    mepmXray(!MEPV.flow);
    if (sig !== MEPV.sig || MEPV.dirty) {
      MEPV.sig = sig;
      MEPV.dirty = false;
      try {
        mepmOverlay();
        if (MEPV.after) MEPV.after();
      } catch (err) {
        console.error('mep overlay', err);
      }
    }
  };
  cancelAnimationFrame(MEPV.raf);
  loop();
}
/** Removes the overlay. */
export function mepmOverlayOff() {
  cancelAnimationFrame(MEPV.raf);
  mepmGhost3(null);
  mepmXray(false);
  if (MEPV.cv && MEPV.cv.parentNode) MEPV.cv.parentNode.removeChild(MEPV.cv);
}
/** The middle of a part in the axes of the assembly: the middle of its axes (Y.axes), else of its ports, else its place. */
function mepmMid(Y, pt) {
  const ax = Y.axes ? Y.axes(pt) : [];
  const pts = ax.length ? ax.flatMap(s => [s.a, s.b]) : Y.kit.ports(pt).map(q => q.p);
  if (!pts.length) return pt.p;
  return [0, 1, 2].map(i => pts.reduce((s, p) => s + p[i], 0) / pts.length);
}
/**
 * The screen place of the parts ids of the assembly being edited (px from the corner of the 3D window): { x, y — the middle, x0, y0, x1, y1 — the box
 * of their ports and middles, ok — all in front of the camera }, or null when there is no assembly or no such part. The panel of the actions at the
 * selected part stands by it (over the box, so that it covers neither the part nor its neighbours along it).
 */
export function mepmPartScreen(ids) {
  const e = mepmAsm(),
    Y = mepmSys();
  if (!e || !Y || !ids || !ids.length) return null;
  const W = mepmW();
  const pts = ids.map(id => e.parts.find(p => p.id === id)).filter(Boolean);
  if (!pts.length) return null;
  const mids = pts.map(pt => mepmProjW(W.pt(mepmMid(Y, pt))));
  const all = mids.concat(pts.flatMap(pt => Y.kit.ports(pt).map(q => mepmProjW(W.pt(q.p)))));
  return {
    x: mids.reduce((s, q) => s + q.x, 0) / mids.length,
    y: mids.reduce((s, q) => s + q.y, 0) / mids.length,
    x0: Math.min(...all.map(q => q.x)),
    x1: Math.max(...all.map(q => q.x)),
    y0: Math.min(...all.map(q => q.y)),
    y1: Math.max(...all.map(q => q.y)),
    ok: mids.every(q => q.ok)
  };
}
/**
 * The screen points of the whole assembly being edited (px from the corner of the 3D window): of each part its ports, its middle and the points between
 * them — the panel at the selected part looks for the place that covers the fewest of them.
 */
export function mepmScreenPts() {
  const e = mepmAsm(),
    Y = mepmSys();
  if (!e || !Y) return [];
  const W = mepmW();
  const out = [];
  for (const pt of e.parts) {
    const m = mepmMid(Y, pt);
    out.push(mepmProjW(W.pt(m)));
    for (const q of Y.kit.ports(pt))
      for (const t of [0.25, 0.5, 0.75, 1]) out.push(mepmProjW(W.pt([0, 1, 2].map(i => m[i] + (q.p[i] - m[i]) * t))));
  }
  return out.filter(q => q.ok);
}
/** Draws a padlock (the sign of a locked part, `part.lock`) at the screen point q of the overlay context g. */
function mepmLockIcon(g, q) {
  if (!q || !q.ok) return;
  g.save();
  g.translate(q.x, q.y - 14);
  g.fillStyle = 'rgba(24,28,34,.9)';
  g.beginPath();
  if (g.roundRect) g.roundRect(-11, -11, 22, 22, 5);
  else g.rect(-11, -11, 22, 22);
  g.fill();
  g.strokeStyle = '#ffd34d';
  g.fillStyle = '#ffd34d';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(0, -2, 4.2, Math.PI, 0);
  g.stroke();
  g.fillRect(-6, -2, 12, 9);
  g.restore();
}
/** The longest text of a label over the 3D window, characters: the whole text is in the panel. */
const MEPV_TEXT = 40;
/** A text for a label: not longer than MEPV_TEXT. */
const mepmCut = t => (t.length > MEPV_TEXT ? t.slice(0, MEPV_TEXT - 1).trimEnd() + '…' : t);
/** The rectangles of the panels over the 3D window, px from its corner: no label goes under them. */
function mepmPanels() {
  const r = mepmRect();
  const res = [];
  for (const el of document.querySelectorAll(
    '#mepmBar,#mepmTools,#mepmPal,#mepmFloat,#mepmSide>.mepm-card,#mepmHint,#mepsim,#dock,#mepmProg'
  )) {
    if (el.hidden) continue;
    const q = el.getBoundingClientRect();
    if (q.width > 1 && q.height > 1) res.push([q.left - r.left, q.top - r.top, q.right - r.left, q.bottom - r.top]);
  }
  return res;
}
/** Draws the labels [{ x, y, text, bg }] (the first ones are the more important): each beside its point where it covers neither a panel nor another label; one that finds no place is left out. */
function mepmLabels(g, list, w, h) {
  if (!list.length) return;
  const busy = mepmPanels();
  const hit = (a, b) => a[0] < b[2] + 2 && a[2] > b[0] - 2 && a[1] < b[3] + 2 && a[3] > b[1] - 2;
  g.font = '12px system-ui, sans-serif';
  for (const q of list) {
    const tw = g.measureText(q.text).width + 14,
      th = 20;
    let at = null;
    for (const [dx, dy] of [
      [10, -24],
      [10, 6],
      [-10 - tw, -24],
      [-10 - tw, 6],
      [-tw / 2, -34],
      [-tw / 2, 14],
      [16, -48],
      [16, 30],
      [-16 - tw, -48],
      [-16 - tw, 30],
      [16, -72],
      [16, 54]
    ]) {
      const x = Math.max(4, Math.min(w - tw - 4, q.x + dx)),
        y = Math.max(4, Math.min(h - th - 4, q.y + dy));
      const box = [x, y, x + tw, y + th];
      if (busy.some(b => hit(box, b))) continue;
      at = box;
      break;
    }
    if (!at) continue;
    busy.push(at);
    g.fillStyle = q.bg || 'rgba(24,28,34,.88)';
    g.beginPath();
    if (g.roundRect) g.roundRect(at[0], at[1], tw, th, 6);
    else g.rect(at[0], at[1], tw, th);
    g.fill();
    g.fillStyle = '#fff';
    g.textBaseline = 'middle';
    g.fillText(q.text, at[0] + 7, at[1] + 10);
  }
}
/** Draws the overlay (see the header). */
function mepmOverlay() {
  const cv = MEPV.cv,
    host = V3.host;
  const w = host.clientWidth,
    h = host.clientHeight,
    dpr = Math.min(2, window.devicePixelRatio || 1);
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
  }
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const e = mepmAsm(),
    Y = mepmSys(),
    st = MEPM.ed,
    W = mepmW();
  if (!Y) return;
  const col = (Y.col && Y.col.port) || '#a08060';
  const P2 = p => mepmProjW(W.pt(p));
  /** The width in pixels of a length r (mm) at the point p. */
  const pxAt = (p, r) => {
    const a = P2(p),
      c = V3.cam,
      up = new THREE.Vector3().setFromMatrixColumn(c.matrixWorld, 1);
    const pw = W.pt(p);
    const b = mepmProjW([pw[0] + up.x * r, pw[1] + up.y * r, pw[2] + up.z * r]);
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const seg = (a, b, wd, style, dash) => {
    const A = P2(a),
      B = P2(b);
    if (!A.ok || !B.ok) return;
    g.save();
    g.lineCap = 'round';
    g.lineWidth = wd;
    g.strokeStyle = style;
    if (dash) g.setLineDash(dash);
    g.beginPath();
    g.moveTo(A.x, A.y);
    g.lineTo(B.x, B.y);
    g.stroke();
    g.restore();
  };
  const axesOf = pt => (Y.axes ? Y.axes(pt) : []);
  const body = (pt, style, grow, dash) => {
    for (const s of axesOf(pt)) seg(s.a, s.b, Math.max(3, pxAt(s.a, s.d) + grow), style, dash);
    if (pt.prm.host) {
      const t = pt.prm.t || 0;
      const wp = [0, 1, 2].map(i => pt.p[i] + pt.r[1][i] * t);
      if (t) seg(pt.p, wp, 3, style, dash);
      for (const p of t ? [pt.p, wp] : [pt.p]) {
        const q = P2(p);
        if (!q.ok) continue;
        g.fillStyle = style;
        g.beginPath();
        g.rect(q.x - 4.5, q.y - 4.5, 9, 9);
        g.fill();
      }
    }
  };
  const labels = [];
  /** A label at the point p: they are placed together when the picture is ready (mepmLabels). */
  const label = (p, text, bg) => {
    const q = Array.isArray(p) ? P2(p) : p;
    if (q.ok && text) labels.push({ x: q.x, y: q.y, text: mepmCut(text), bg });
  };
  if (e) {
    // the parts with remarks, the hovered and the selected ones
    for (const pt of e.parts) {
      const sev = MEPV.bad.get(pt.id);
      if (sev === 'bad') body(pt, 'rgba(226,60,60,.55)', 4);
    }
    // the locked parts: a padlock at the middle of the part
    for (const pt of e.parts) if (pt.lock) mepmLockIcon(g, P2(mepmMid(Y, pt)));
    const hov = st.hov && !st.sel.includes(st.hov.part) ? e.parts.find(p => p.id === st.hov.part) : null;
    if (hov && !MEPM.ro) body(hov, 'rgba(60,130,246,.28)', 3);
    for (const id of st.sel) {
      const pt = e.parts.find(p => p.id === id);
      if (pt) body(pt, 'rgba(37,99,235,.3)', 3);
    }
    // the command «Выставить»: the parts the solver may change (green), the locked ones that hold the chain (red), the first port (a ring)
    const T = st.tool;
    if (T && T.k === 'align' && !MEPM.ro) {
      const of = id => e.parts.find(p => p.id === id);
      if (T.chain && !T.plan) for (const id of T.chain.parts) if (of(id)) body(of(id), 'rgba(16,185,129,.42)', 5);
      if (T.chain && !T.plan) for (const id of T.chain.locked || []) if (of(id)) body(of(id), 'rgba(226,60,60,.4)', 5);
      const qa = T.A ? st.ports.find(q => q.part === T.A.part && q.port === T.A.port) : null;
      const s = qa ? P2(qa.p) : null;
      if (s && s.ok) {
        g.save();
        g.strokeStyle = '#10b981';
        g.lineWidth = 3;
        g.beginPath();
        g.arc(s.x, s.y, 10, 0, Math.PI * 2);
        g.stroke();
        g.restore();
        label(s, '1');
      }
    }
    // the arrow of the flow on the selected piece
    if (st.sel.length === 1) {
      const pt = e.parts.find(p => p.id === st.sel[0]);
      const R = pt ? mepmRun(Y, pt) : null;
      if (R) {
        const m = [0, 1, 2].map(i => (R.from[i] + R.to[i]) / 2);
        const u = [0, 1, 2].map(i => (R.to[i] - R.from[i]) / (R.len || 1));
        const a = P2([0, 1, 2].map(i => m[i] - u[i] * Math.min(120, R.len / 3))),
          b = P2([0, 1, 2].map(i => m[i] + u[i] * Math.min(120, R.len / 3)));
        if (a.ok && b.ok) {
          const ang = Math.atan2(b.y - a.y, b.x - a.x);
          g.save();
          g.strokeStyle = g.fillStyle = '#fff';
          g.lineWidth = 2.2;
          g.beginPath();
          g.moveTo(a.x, a.y);
          g.lineTo(b.x, b.y);
          g.stroke();
          g.translate(b.x, b.y);
          g.rotate(ang);
          g.beginPath();
          g.moveTo(5, 0);
          g.lineTo(-7, -5.5);
          g.lineTo(-7, 5.5);
          g.closePath();
          g.fill();
          g.restore();
        }
      }
    }
  }
  // the ghost of the part being inserted or moved
  // the ghost: translucent models of the library in the scene; the two points of a fastener are marked over them
  mepmGhost3(st.ghost && st.ghost.meshes ? st.ghost.meshes : null);
  // a ghost that is only moved (a handle of the riser is dragged) is not built again: turned by ang about the vertical through the level point o, moved by d
  const tr = st.ghost && st.ghost.tr;
  if (MEPV.g3 && MEPV.g3.position) {
    const { o, ang, d } = tr || { o: [0, 0, 0], ang: 0, d: [0, 0, 0] },
      c = Math.cos(ang),
      s = Math.sin(ang);
    MEPV.g3.position.set(o[0] + d[0] - c * o[0] + s * o[1], o[1] + d[1] - s * o[0] - c * o[1], d[2]);
    MEPV.g3.rotation.z = ang;
  }
  if (st.ghost && st.ghost.meshes)
    for (const pt of st.ghost.meshes) if (pt.prm.host) body(pt, 'rgba(37,99,235,.6)', 1, null);
  // the fasteners offered by the step
  if (MEPM.offer) for (const pt of MEPM.offer.parts) body(pt, 'rgba(234,120,20,.85)', 0, [5, 4]);
  // the vertical working plane (a wall, the axis of a riser, two points): its frame 3 m wide over the height of the level about its point
  const wp = MEPM.wp;
  if (wp && wp.n) {
    const W = mepmW(),
      u = [-wp.n[1], wp.n[0]];
    const c = (s, z) => W.inv([wp.o[0] + u[0] * s, wp.o[1] + u[1] * s, z]);
    const H = lvCur().h || 3000;
    const fr = [c(-1500, 0), c(1500, 0), c(1500, H), c(-1500, H)];
    for (let i = 0; i < 4; i++) seg(fr[i], fr[(i + 1) % 4], 1.2, 'rgba(147,51,234,.75)', [8, 5]);
    for (let s0 = -1000; s0 <= 1000; s0 += 500) seg(c(s0, 0), c(s0, H), 0.6, 'rgba(147,51,234,.3)', [2, 6]);
    label(fr[3], 'Плоскость: ' + ({ wall: 'стена', riser: 'ось стояка', free: 'две точки' }[wp.k] || ''));
  }
  // the line being drawn
  if (MEPV.line) {
    seg(MEPV.line.a, MEPV.line.b, Math.max(3, pxAt(MEPV.line.a, MEPV.line.d)), 'rgba(37,99,235,.45)');
    seg(MEPV.line.a, MEPV.line.b, 1.4, '#1d4ed8', [6, 4]);
    label(MEPV.line.b, MEPV.line.text);
  }
  // the ports of the other elements
  for (const x of MEPV.xports) {
    const q = mepmProjW(x.pw);
    if (!q.ok) continue;
    g.save();
    g.lineWidth = 2;
    g.strokeStyle = x.used ? '#1e9e6a' : col;
    g.fillStyle = x.used ? '#1e9e6a' : 'rgba(255,255,255,.92)';
    g.beginPath();
    g.rect(q.x - 5.5, q.y - 5.5, 11, 11);
    g.fill();
    g.stroke();
    g.restore();
  }
  // the ports of the assembly
  const act = MEPM.port;
  for (const q of st.ports) {
    if (q.state === 'closed') continue;
    // a joint that is in order is shown at the part looked at only: the free ends and the remarks are what is to be seen
    if (q.state !== 'free' && q.state !== 'bad' && !MEPM.ro && (!st.tool || st.tool.k === 'sketch')) {
      const on = id => st.sel.includes(id) || (st.hov && st.hov.part === id);
      if (!on(q.part)) continue;
    }
    const s = P2(q.p);
    if (!s.ok) continue;
    const hot = st.hov && st.hov.part === q.part && st.hov.port === q.port;
    g.save();
    if (q.state === 'free') {
      g.lineWidth = 2.4;
      g.strokeStyle = col;
      g.fillStyle = 'rgba(255,255,255,.95)';
      g.beginPath();
      g.arc(s.x, s.y, hot ? 7.5 : 6, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    } else {
      g.fillStyle = q.state === 'bad' ? '#e23c3c' : q.state === 'via' ? '#e8a020' : '#1e9e6a';
      g.strokeStyle = '#fff';
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(s.x, s.y, hot ? 6 : 4.5, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    if (act && act.part === q.part && act.port === q.port) {
      g.lineWidth = 2;
      g.strokeStyle = '#1d4ed8';
      g.beginPath();
      g.arc(s.x, s.y, 11, 0, Math.PI * 2);
      g.stroke();
    }
    g.restore();
  }
  if (MEPV.layers.length) {
    // the other pictures work in the axes of the level
    const inv = p => W.inv(p);
    const U = {
      seg: (a, b, wd, style, dash) => seg(inv(a), inv(b), wd, style, dash),
      label: (p, text, bg) => label(inv(p), text, bg)
    };
    for (const f of MEPV.layers) f(g, U);
  }
  if (MEPV.tip && st.cur && st.cur.p) label(st.cur.p, MEPV.tip);
  else if (MEPV.tip && MEPV.tipAt) label(MEPV.tipAt, MEPV.tip);
  mepmLabels(g, labels.reverse(), w, h);
}
