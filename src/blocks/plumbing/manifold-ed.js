/**
 * blocks/plumbing/manifold-ed
 *
 * The constructor of the collector node (window «Конструктор коллектора…»): free assembly from separate parts. On the left the catalogue of the parts by groups
 * (the TECE group always open), on top the template and the command bar (insert, move, copy, rotate, mirror, connect, disconnect, pipe, delete, undo / redo),
 * on the right the properties of the selected part with its ports, in the middle the 3D view. A command works as in the main window: the selection → the command →
 * the base point → a point or a number. Nothing is dragged along an axis and nothing is joined by itself: parts meet only by the command «Соединить» or by
 * inserting a part at a free port. Every operation is one step of undo.
 */
import { bus } from '../../core/bus.js';
import { $, TAU } from '../../core/env.js';
import { clamp } from '../../core/geom.js';
import { changed, pushUndo, redo, undo } from '../../core/history.js';
import { MB, meshState } from '../../core/mesh.js';
import { byId } from '../building/index.js';
import { esc, fitPop, log } from '../uikit/index.js';
import { smoothNormals } from '../view3d/index.js';
import {
  MF3,
  MF3_FOV,
  mf3AxisT,
  mf3Basis,
  mf3Fit,
  mf3GL,
  mf3Mats,
  mf3Normals,
  mf3Pick,
  mf3Proj,
  mf3Ray,
  mf3Zoom,
  v3add,
  v3dot,
  v3mul,
  v3sub
} from './manifold-3d.js';
import { mfPumpSizes } from './manifold-arm.js';
import {
  mfMigrate,
  mpAddPipe,
  mpApplyTemplate,
  mpConnect,
  mpCopy,
  mpDelete,
  mpDisconnect,
  mpDo,
  mpFixLinks,
  mpGroup,
  mpInsertAt,
  mpInsertFree,
  mpLinkOf,
  mpMirror,
  mpMove,
  mpName,
  mpPart,
  mpRotate,
  mpXf
} from './manifold-ops.js';
import {
  MP_CATS,
  mpBar,
  mpCatalog,
  mpCatalogCards,
  mpChecks,
  mpKind,
  mpNew,
  mpNoArt,
  mpPorts,
  mpRec,
  mpXLabel,
  mpXRecs
} from './manifold-parts.js';
import { mfCabFit, mfTeceRecs } from './manifold-tece.js';
import {
  MFCTRL,
  MFP,
  MFT,
  MF_DN,
  MF_LSYS,
  manifoldState,
  mfBuild,
  mfCfg,
  mfClash,
  mfItems,
  mfLay,
  mfNodes,
  mfPowerHTML,
  mfRotP,
  mfSchemeTab
} from './manifold.js';
import { PSYS } from './pipes.js';

let mfeBusOn = false;
/** Rebuilds the open constructor when a model of the library arrives (the cabinet, the group, the splitter, the ends are drawn by their models). */
function mfeOnModel() {
  if (MFMODE !== '3d' || !MF3.cv || !document.body.contains(MF3.cv) || !MF3.gl) return;
  clearTimeout(mfeOnModel.t);
  mfeOnModel.t = setTimeout(() => {
    if (MF3.cv && document.body.contains(MF3.cv) && MF3.gl) {
      mfeBuild();
      mfeDraw();
    }
  }, 60);
}
/** Mode of the collector tab: 'scheme' or '3d' (the constructor opens in the 3D editor). */
let MFMODE = '3d';
/** State of the constructor: the node id, the selection (part ids), the active command, the working plane, the snap step and the cursor data. */
export const MFE = {
  id: null,
  sel: [],
  tool: null,
  snap: 5,
  plane: 'wall',
  ortho: true,
  rot: 0,
  tab: 0,
  lock: null,
  hov: null,
  cur: null,
  ports: [],
  ghost: null,
  hint: '',
  tpl: false,
  q: '',
  cat: MP_CATS[0],
  mfr: '',
  catOpen: null,
  secs: null
};
/** The part id of a mesh address «id|…». */
const pid = a => (a ? a.split('|')[0] : null);
/** The node being edited (re-read by id: undo replaces the entities). */
const mfeNode = () => (MFE.id != null ? byId(MFE.id) : null);
/** True when two points are less than 1.5 mm apart. */
const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1.5;
/** The value rounded to the step s (as is when s is 0). */
const rnd = (v, s) => (s > 0 ? Math.round(v / s) * s : v);
/** The value rounded to 0.1. */
const rnd1 = v => Math.round(v * 10) / 10;
const SYSN = Object.fromEntries(MF_LSYS());

/* ---- build and draw of the view ---- */
/** A GL mesh record (position / normal buffers, colour, opacity, box, address, name) of a mesh of the mesh builder. */
function mfeMesh(gl, m) {
  const sm = m.smooth ? smoothNormals(m.pos) : mf3Normals(m.pos);
  const bp = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, bp);
  gl.bufferData(gl.ARRAY_BUFFER, m.pos, gl.STATIC_DRAW);
  const bn = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, bn);
  gl.bufferData(gl.ARRAY_BUFFER, sm, gl.STATIC_DRAW);
  const mn = [1e9, 1e9, 1e9],
    mx = [-1e9, -1e9, -1e9];
  for (let i = 0; i < m.pos.length; i += 3)
    for (let j = 0; j < 3; j++) {
      const v = m.pos[i + j];
      if (v < mn[j]) mn[j] = v;
      if (v > mx[j]) mx[j] = v;
    }
  return {
    pos: m.pos,
    bp,
    bn,
    n: m.pos.length / 3,
    col: m.color,
    op: m.op,
    addr: (m.tag || '').split('@')[1] || null,
    name: (m.tag || '').split('@')[0],
    mn,
    mx
  };
}
/** Frees the GL buffers of a list of mesh records. */
function mfeFree(list) {
  const gl = MF3.gl && MF3.gl.gl;
  if (!gl) return;
  for (const m of list || []) {
    gl.deleteBuffer(m.bp);
    gl.deleteBuffer(m.bn);
  }
}
/** Builds the meshes of a list of parts as a scratch node of the node e (for the ghost of a command): returns GL mesh records. */
function mfeGhostMeshes(e, parts) {
  const R = MF3.gl;
  if (!R) return [];
  const c = mfCfg(e);
  const tmp = { cfg: { v: 2, type: c.type, z: c.z, dy: c.dy, ctrl: { k: 'none' }, parts, links: [] } };
  const mb = MB();
  const tq0 = meshState.TQK;
  meshState.TQK = Math.max(tq0, 2);
  try {
    mfBuild(mb, tmp, { ids: false, nocab: true });
  } finally {
    meshState.TQK = tq0;
  }
  return mb.meshes().map(m => mfeMesh(R.gl, m));
}
/** The ports of all the parts of the node with their state, for the picking and the overlay: [{ part, port, p, d, q, state }]. */
function mfePorts(c) {
  const lk = new Map();
  for (const l of c.links || []) {
    lk.set(l.a.part + ':' + l.a.port, l.b);
    lk.set(l.b.part + ':' + l.b.port, l.a);
  }
  const out = [];
  for (const pt of c.parts || [])
    for (const q of mpPorts(pt)) {
      const o = lk.get(pt.id + ':' + q.id);
      let state = q.closed ? 'closed' : o ? 'linked' : 'free';
      if (o) {
        const pb = mpPart(c, o.part),
          qb = pb && mpPorts(pb).find(x => x.id === o.port);
        if (qb && ((q.thr && qb.thr && q.thr !== qb.thr) || (!q.thr && !qb.thr && q.pd && qb.pd && q.pd !== qb.pd)))
          state = 'bad';
      }
      out.push({ part: pt.id, port: q.id, p: q.p, d: q.d, q, state, to: o || null });
    }
  return out;
}
/** Rebuilds the meshes, the layout, the ports and the clashes of the node being edited. */
function mfeBuild() {
  const e = mfeNode(),
    R = MF3.gl;
  if (!R || !e) return;
  const gl = R.gl;
  mfeFree(MF3.meshes);
  MF3.meshes = [];
  const tq0 = meshState.TQK;
  meshState.TQK = Math.max(tq0, 2);
  const mb = MB();
  try {
    mfBuild(mb, e, { ids: true, cabbox: true });
  } finally {
    meshState.TQK = tq0;
  }
  MF3.lay = mfLay(e);
  MFE.ports = mfePorts(mfCfg(e));
  for (const m of mb.meshes()) MF3.meshes.push(mfeMesh(gl, m));
  const g = MF3.lay,
    x0 = Math.floor((g.xMin - 500) / 100) * 100,
    x1 = Math.ceil((g.xMax + 500) / 100) * 100,
    z0 = Math.max(0, Math.floor((g.zMin - 400) / 100) * 100),
    z1 = Math.ceil((g.zMax + 400) / 100) * 100;
  const ln = [];
  for (let x = x0; x <= x1; x += 100) ln.push(x, -0.5, z0, x, -0.5, z1);
  for (let z = z0; z <= z1; z += 100) ln.push(x0, -0.5, z, x1, -0.5, z);
  const fl = [];
  if (z0 <= 1) for (let x = x0; x <= x1; x += 100) fl.push(x, 0, 0.5, x, 600, 0.5);
  for (let y = 0; y <= 600 && z0 <= 1; y += 100) fl.push(x0, y, 0.5, x1, y, 0.5);
  const quad = [x0, -1, z0, x1, -1, z0, x1, -1, z1, x0, -1, z0, x1, -1, z1, x0, -1, z1];
  const mk = a => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STATIC_DRAW);
    return { b, n: a.length / 3 };
  };
  if (MF3.lines) for (const k of ['grid', 'floor', 'wall']) MF3.lines[k] && gl.deleteBuffer(MF3.lines[k].b);
  MF3.lines = { grid: mk(ln), floor: fl.length ? mk(fl) : null, wall: mk(quad) };
  try {
    MF3.clash = mfClash(e);
  } catch (err) {
    MF3.clash = [];
  }
}
/** Draws the 3D view: the meshes (selected and hovered parts tinted, the clashing ones red), the wall, the grid, the ghost of the command; then the overlay. */
function mfeDraw() {
  const R = MF3.gl;
  if (!R || !MF3.cv || !MF3.lines) return;
  const gl = R.gl,
    L = R.L,
    cv = MF3.cv;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(200, cv.clientWidth | 0),
    h = Math.max(200, cv.clientHeight | 0);
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
  }
  gl.viewport(0, 0, cv.width, cv.height);
  MF3.mats = mf3Mats();
  gl.uniformMatrix4fv(L.M, false, new Float32Array(MF3.mats.M));
  gl.uniform3fv(L.eye, MF3.mats.eye);
  gl.clearColor(0.13, 0.15, 0.18, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  const bad = new Set((MF3.clash || []).flatMap(c => [pid(c.a), pid(c.b)]).filter(Boolean));
  const sel = new Set(MFE.sel);
  const hov = MFE.hov && MFE.hov.part;
  const draw = (m, tint) => {
    let c = m.col;
    const id = pid(m.addr);
    if (tint) c = c.map((v, i) => v * 0.55 + tint[i] * 0.45);
    else if (id && sel.has(id)) c = c.map((v, i) => v * 0.45 + [1, 0.62, 0.2][i] * 0.55);
    else if (id && bad.has(id)) c = c.map((v, i) => v * 0.5 + [0.95, 0.25, 0.25][i] * 0.5);
    else if (id && id === hov) c = c.map((v, i) => v * 0.8 + [1, 0.8, 0.4][i] * 0.2);
    gl.uniform1f(L.flat, 0);
    gl.uniform3fv(L.col, c);
    gl.uniform1f(L.op, tint ? Math.min(m.op, 0.6) : m.op);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.bp);
    gl.enableVertexAttribArray(L.p);
    gl.vertexAttribPointer(L.p, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.bn);
    gl.enableVertexAttribArray(L.n);
    gl.vertexAttribPointer(L.n, 3, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, m.n);
  };
  const flat = (o, col, op, mode) => {
    gl.uniform1f(L.flat, 1);
    gl.uniform3fv(L.col, col);
    gl.uniform1f(L.op, op);
    gl.bindBuffer(gl.ARRAY_BUFFER, o.b);
    gl.enableVertexAttribArray(L.p);
    gl.vertexAttribPointer(L.p, 3, gl.FLOAT, false, 0, 0);
    gl.disableVertexAttribArray(L.n);
    gl.vertexAttrib3f(L.n, 0, 0, 1);
    gl.drawArrays(mode, 0, o.n);
  };
  for (const m of MF3.meshes) if (m.op >= 1) draw(m);
  gl.depthMask(false);
  flat(MF3.lines.wall, [0.55, 0.57, 0.6], 0.22, gl.TRIANGLES);
  flat(MF3.lines.grid, [0.62, 0.66, 0.72], 0.28, gl.LINES);
  if (MF3.lines.floor) flat(MF3.lines.floor, [0.6, 0.6, 0.55], 0.3, gl.LINES);
  for (const m of MF3.meshes) if (m.op < 1) draw(m);
  if (MFE.ghost) for (const m of MFE.ghost.meshes) draw(m, [0.3, 0.9, 0.5]);
  gl.depthMask(true);
  mfeOverlay();
}
/** The 2D overlay over the view: ports (a free one — the colour of its system, a connected one — a green dot, a mismatch — red), the labels and the measures of the command. */
function mfeOverlay() {
  const ov = MF3.ov;
  if (!ov || !MF3.cv) return;
  const r = MF3.cv.getBoundingClientRect();
  ov.width = r.width;
  ov.height = r.height;
  const c = ov.getContext('2d');
  c.clearRect(0, 0, ov.width, ov.height);
  c.font = '12px "IBM Plex Mono", monospace';
  c.textBaseline = 'middle';
  const lab = (p, t, col) => {
    const q = mf3Proj(p);
    if (!q.ok) return;
    const w = c.measureText(t).width + 10;
    // the label stays inside the view: near an edge it slides in instead of being cut
    const x = Math.max(w / 2 + 1, Math.min(ov.width - w / 2 - 1, q.x)),
      y = Math.max(11, Math.min(ov.height - 11, q.y));
    c.fillStyle = 'rgba(20,23,28,.88)';
    c.fillRect(x - w / 2, y - 10, w, 20);
    c.fillStyle = col || '#f0b45e';
    c.textAlign = 'center';
    c.fillText(t, x, y);
  };
  const ring = (p, rad, col, w, fill) => {
    const q = mf3Proj(p);
    if (!q.ok) return;
    c.beginPath();
    c.arc(q.x, q.y, rad, 0, TAU);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (col) {
      c.strokeStyle = col;
      c.lineWidth = w || 2;
      c.stroke();
    }
  };
  const sel = new Set(MFE.sel);
  for (const q of MFE.ports) {
    const big = sel.has(q.part);
    const col = (PSYS[(mpPart(mfCfg(mfeNode() || { cfg: { parts: [] } }), q.part) || { prm: {} }).prm.sys] || PSYS.hvs)
      .col;
    if (q.state === 'closed') ring(q.p, 2.5, null, 0, '#6b727b');
    else if (q.state === 'linked') ring(q.p, big ? 4 : 3, null, 0, '#3ec46d');
    else if (q.state === 'bad') ring(q.p, 6, '#ff4d4d', 2.5);
    else ring(q.p, big ? 7 : 5.5, col, big ? 2.5 : 2);
    if (big && q.state !== 'closed') lab(v3add(q.p, v3mul(q.d, 14)), q.port, '#c9ced6');
  }
  const hv = MFE.hov;
  if (hv && hv.port) {
    const q = MFE.ports.find(x => x.part === hv.part && x.port === hv.port);
    if (q) {
      ring(q.p, 10, '#f0b45e', 2);
      const pt = mpPart(mfCfg(mfeNode()), q.part);
      lab(
        v3add(q.p, v3mul(q.d, 30)),
        `${pt ? mpKind(pt).s : ''}:${q.port} ${q.q.thr || (q.q.pd ? 'Ø' + q.q.pd : '')}`,
        '#e6e9ee'
      );
    }
  }
  const T = MFE.tool;
  const line = (pts, col, w, dash) => {
    c.strokeStyle = col;
    c.lineWidth = w;
    c.setLineDash(dash || []);
    c.beginPath();
    pts.forEach((p, i) => {
      const q = mf3Proj(p);
      i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y);
    });
    c.stroke();
    c.setLineDash([]);
  };
  if (T && (T.k === 'move' || T.k === 'copy') && T.ph === 'to' && T.base && MFE.cur) {
    line([T.base, MFE.cur.p], '#f0b45e', 1.5, [5, 4]);
    ring(T.base, 5, null, 0, '#f0b45e');
    const d = v3sub(MFE.cur.p, T.base);
    lab(MFE.cur.p, `${Math.round(Math.hypot(...d))} мм · ${d.map(v => Math.round(v)).join(', ')}`);
  } else if (T && T.k === 'pipe') {
    const pts = T.pts.concat(MFE.cur ? [MFE.cur.p] : []);
    if (pts.length > 1) line(pts, (PSYS[T.sys] || PSYS.hvs).col, 4, []);
    if (MFE.cur && T.pts.length) {
      const a = T.pts[T.pts.length - 1];
      lab(MFE.cur.p, `${Math.round(Math.hypot(...v3sub(MFE.cur.p, a)))} мм`);
    }
  } else if (T && T.k === 'conn' && T.a) {
    const q = MFE.ports.find(x => x.part === T.a.part && x.port === T.a.port);
    if (q) ring(q.p, 11, '#3ec46d', 2.5);
  }
  if (MFE.cur && MFE.cur.kind && MFE.cur.kind !== 'plane') ring(MFE.cur.p, 8, '#f0b45e', 1.5);
  // one selected part: its position and the distances
  const e = mfeNode();
  if (e && MFE.sel.length === 1) {
    const pt = mpPart(mfCfg(e), MFE.sel[0]);
    if (pt)
      lab(
        v3add(pt.p, [0, 0, 70]),
        `${mpKind(pt).s} · X ${Math.round(pt.p[0])} · от стены ${Math.round(pt.p[1])} · Z ${Math.round(pt.p[2])}`,
        '#e6e9ee'
      );
  }
}

/* ---- snaps and the working plane ---- */
/** The point of the ray of the event on the working plane: the wall plane (parallel to the wall, y = y0) or the floor plane (z = z0); null when parallel. */
function mfePlanePt(ev, ref) {
  const e = mfeNode(),
    c = mfCfg(e);
  const { o, d } = mf3Ray(ev);
  const wall = MFE.plane === 'wall';
  const a = wall ? 1 : 2;
  const v0 = ref ? ref[a] : wall ? c.dy : c.z;
  if (Math.abs(d[a]) < 1e-4) return null;
  const t = (v0 - o[a]) / d[a];
  if (t < 0) return null;
  const p = v3add(o, v3mul(d, t));
  p[a] = v0;
  return p;
}
/** The distance in pixels from the cursor of the event to the screen image of the point p. */
const mfeSc = (ev, p) => {
  const q = mf3Proj(p),
    r = MF3.cv.getBoundingClientRect();
  return q.ok ? Math.hypot(ev.clientX - r.left - q.x, ev.clientY - r.top - q.y) : 1e9;
};
/**
 * The port under the cursor (within 14 px, the nearest) or null: { part, port, p, d, state }. Ports that lie at the same point (within a pixel) are told apart
 * the same way every time: not the port of the part the command has already taken (connect), not the port of a selected part, then by the name.
 */
function mfePortAt(ev) {
  const cand = [];
  for (const q of MFE.ports) {
    if (q.state === 'closed') continue;
    const d = mfeSc(ev, q.p);
    if (d < 14) cand.push({ q, d });
  }
  if (!cand.length) return null;
  const dmin = Math.min(...cand.map(x => x.d));
  const T = MFE.tool;
  const taken = T && T.a ? T.a.part : null;
  const rank = q => (q.part === taken ? 2 : 0) + (MFE.sel.includes(q.part) ? 1 : 0);
  const tie = cand.filter(x => x.d <= dmin + 1);
  tie.sort((a, b) => rank(a.q) - rank(b.q) || (a.q.part + ':' + a.q.port < b.q.part + ':' + b.q.port ? -1 : 1));
  return tie[0].q;
}
/**
 * The snap point under the cursor: { p, kind ('port' | 'center' | 'end' | 'plane'), ref }. Ports first, then the centres of the parts and the ends of the pipes,
 * else the point of the working plane (the step of the grid). ref — the plane point of the base (the plane passes through it).
 */
function mfeSnap(ev, ref) {
  const e = mfeNode();
  if (!e) return null;
  const c = mfCfg(e);
  const q = mfePortAt(ev);
  if (q) return { p: q.p, kind: 'port', ref: { part: q.part, port: q.port }, state: q.state };
  let best = null,
    bd = 12;
  for (const pt of c.parts) {
    const ps = mpPorts(pt);
    const cn = ps.length > 1 ? [0, 1, 2].map(i => (ps[0].p[i] + ps[1].p[i]) / 2) : pt.p;
    for (const [p, k] of [
      [cn, 'center'],
      [pt.p, 'end']
    ]) {
      const d = mfeSc(ev, p);
      if (d < bd) {
        bd = d;
        best = { p, kind: k, part: pt.id };
      }
    }
  }
  if (best) return best;
  let p = null;
  if (MFE.lock && ref) {
    const ax = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[MFE.lock];
    const t = mf3AxisT(ev, ref, ax);
    if (t != null) p = v3add(ref, v3mul(ax, rnd(t, MFE.snap)));
  } else {
    p = mfePlanePt(ev, ref);
    if (p) p = p.map((v, i) => ((MFE.plane === 'wall' ? i !== 1 : i !== 2) ? rnd(v, MFE.snap) : v));
  }
  return p ? { p, kind: 'plane' } : null;
}
/** The direction and the length of the move from the base to the point p: the dominant axis when the orthogonal mode is on; { p, d (unit), len }. */
function mfeOrtho(base, p) {
  let v = v3sub(p, base);
  if (MFE.ortho && !MFE.lock) {
    const k = [0, 1, 2].reduce((m, i) => (Math.abs(v[i]) > Math.abs(v[m]) ? i : m), 0);
    v = v.map((x, i) => (i === k ? x : 0));
  }
  const len = Math.hypot(...v);
  return { p: v3add(base, v), d: len > 1e-6 ? v3mul(v, 1 / len) : [1, 0, 0], len };
}

/* ---- commands ---- */
const HINT = {
  none: 'Выберите деталь щелчком (Shift — добавить, двойной щелчок — всё связанное) или выберите деталь в каталоге слева, чтобы вставить её. Колесо — масштаб к курсору, СКМ — панорама, Ctrl + ЛКМ — орбита.',
  ins: 'Вставка: щелчок по свободному порту — деталь встанет к нему (Tab — другой порт детали), по пустому месту — на рабочую плоскость. R — повернуть на 90°, Esc — выйти.',
  move1: 'Перенести: выберите детали, затем команду.',
  moveB: 'Перенести: укажите базовую точку (порты, центры, концы).',
  moveT:
    'Перенести: вторая точка, или число — длина вдоль направления курсора, или три числа dx dy dz через пробел или «;» (десятичная запятая: 10,5). X / Y / Z — зафиксировать ось. Esc — отмена.',
  conn: 'Соединить: щелчок по порту первой детали (она переедет), затем по порту второй.',
  connB: 'Соединить: теперь порт второй детали, к которой стыкуется первая.',
  disc: 'Разъединить: щелчок по соединённому порту (зелёная точка).',
  pipe: 'Труба: щелчок — точка (или порт), участки по осям; число — длина участка (10,5; три числа dx dy dz — через пробел или «;»); щелчок по порту, Enter или двойной щелчок — закончить, Backspace — убрать точку.',
  rot: 'Повернуть выбранное: кнопки ±90° по осям или угол числом.'
};
/** Sets the hint of the command line and the status of the view. */
function mfeHint(t) {
  MFE.hint = t;
  const h = document.getElementById('mf3hint');
  if (h) h.textContent = t;
}
/** Starts a command (or ends the active one when tool is null) and shows its hint. */
function mfeTool(tool) {
  MFE.tool = tool;
  MFE.lock = null;
  mfeFree(MFE.ghost && MFE.ghost.meshes);
  MFE.ghost = null;
  MFE.cur = null;
  const k = tool ? tool.k : 'none';
  let h = HINT[k] || HINT.none;
  if (tool && (k === 'move' || k === 'copy'))
    h = tool.ph === 'to' ? HINT.moveT : tool.ph === 'base' ? HINT.moveB : HINT.move1;
  if (tool && k === 'conn') h = HINT.conn;
  mfeHint(h);
  mfeToolbar();
  mfeDraw();
  mfeSide();
}
/** Selects the parts ids (replacing the selection) and refreshes the panels. */
export function mfeSelect(ids) {
  MFE.sel = ids.filter((v, i) => ids.indexOf(v) === i);
  manifoldState.MFSEL = MFE.sel.length === 1 ? MFE.sel[0] : null;
  mfeDraw();
  mfeSide();
}
/** Rebuilds everything after the node changed (an operation or an undo): re-reads the node, drops selected ids that are gone, redraws and refreshes the panels. */
function mfeRefresh() {
  const e = mfeNode();
  if (!e) return;
  const c = mfCfg(e);
  MFE.sel = MFE.sel.filter(id => mpPart(c, id));
  mfeBuild();
  mfeDraw();
  mfeSide();
  mfeToolbar();
}
/** Runs an operation on the node as one undo step, shows its messages, rebuilds the view. fn(c) returns the messages. */
function mfeOp(fn) {
  const e = mfeNode();
  if (!e) return;
  let msgs = [];
  try {
    msgs = mpDo(e, fn) || [];
  } catch (err) {
    console.error('manifold constructor', err);
    log('Ошибка операции: ' + err.message, true);
  }
  for (const m of msgs) log(m);
  mfeRefresh();
  return msgs;
}
/** The kind the insert command is armed with and its default parameters (current system / thread of the last part). */
function mfeArm(kind, prm) {
  mfeTool({ k: 'ins', kind, prm: prm || {} });
}
/** The frame of a new part placed free on the working plane: the default one turned by R (90° steps) about the normal of the plane. */
function mfeFreePart(kind, prm, p) {
  const e = mfeNode(),
    c = mfCfg(e);
  const last = c.parts[c.parts.length - 1];
  const pt = mpNew(kind, {
    p,
    prm,
    sys: last ? last.prm.sys : 'hvs',
    dn: last && last.prm.dn ? last.prm.dn : undefined
  });
  const ax = MFE.plane === 'wall' ? [0, 1, 0] : [0, 0, 1];
  if (MFE.rot) pt.r = pt.r.map(v => mfRotP(v, [0, 0, 0], ax, (MFE.rot * Math.PI) / 2));
  return pt;
}
/** Hover / ghost update of the insert command: the part that would be placed at the cursor, drawn translucent. */
function mfeGhostIns(ev) {
  const T = MFE.tool,
    e = mfeNode();
  if (!e || !T || T.k !== 'ins') return;
  const c = mfCfg(e);
  const sn = mfeSnap(ev);
  if (!sn) return;
  MFE.cur = sn;
  const tgt = sn.kind === 'port' && sn.state === 'free' ? sn.ref : null;
  const key = JSON.stringify([T.kind, T.prm, MFE.tab, MFE.rot, MFE.plane, tgt, sn.p.map(v => Math.round(v))]);
  if (MFE.ghost && MFE.ghost.key === key) return;
  let part = null;
  try {
    if (tgt) {
      const tp = mpPart(c, tgt.part);
      const scratch = { parts: [JSON.parse(JSON.stringify(tp))], links: [] };
      part = mpInsertAt(scratch, T.kind, tgt, MFE.tab, T.prm);
      if (part) {
        const mine = mpPorts(part).filter(q => !q.closed);
        T.tabN = mine.length;
      }
    } else part = mfeFreePart(T.kind, T.prm, sn.p);
  } catch (err) {
    part = null;
  }
  mfeFree(MFE.ghost && MFE.ghost.meshes);
  MFE.ghost = part ? { key, meshes: mfeGhostMeshes(e, [part]) } : null;
}
/** Applies the insert command at the point of the event. */
function mfeInsertClick(ev) {
  const T = MFE.tool;
  const sn = mfeSnap(ev);
  if (!sn) return;
  const tgt = sn.kind === 'port' ? sn.ref : null;
  if (tgt && sn.state !== 'free') {
    log('Порт уже соединён: сначала разъедините его', true);
    return;
  }
  let id = null;
  mfeOp(c => {
    let pt = tgt ? mpInsertAt(c, T.kind, tgt, MFE.tab, T.prm) : null;
    if (!pt) {
      const f = mfeFreePart(T.kind, T.prm, sn.p);
      pt = mpInsertFree(c, T.kind, f.p, f.r, f.prm, f.prm.sys);
    }
    id = pt.id;
  });
  MFE.sel = id ? [id] : [];
  MFE.ghost = null;
  mfeRefresh();
}
/** The selected parts as they would stand after the move by d (clones), for the ghost of «Перенести» / «Копировать». */
function mfeMovedParts(c, d) {
  return MFE.sel.map(id => {
    const n = JSON.parse(JSON.stringify(mpPart(c, id)));
    mpXf(n, { pt: p => [p[0] + d[0], p[1] + d[1], p[2] + d[2]], vec: v => v });
    return n;
  });
}
/** Moves or copies the selection by d as one step (the number or the second point). */
function mfeApplyMove(d) {
  const T = MFE.tool;
  if (Math.hypot(...d) < 0.01) return;
  const ids = MFE.sel.slice();
  if (T.k === 'copy') {
    let nw = [];
    mfeOp(c => {
      nw = mpCopy(c, ids, d);
    });
    MFE.sel = nw;
  } else mfeOp(c => mpMove(c, ids, d));
  mfeRefresh();
  if (T.k === 'copy') {
    T.ph = 'to';
    mfeTool(T);
  } else mfeTool(null);
}
/** A click on the view with the active command (or a plain selection when there is none). */
function mfeClick(ev) {
  const T = MFE.tool,
    e = mfeNode();
  if (!e) return;
  const c = mfCfg(e);
  if (T && T.k === 'ins') return mfeInsertClick(ev);
  if (T && (T.k === 'move' || T.k === 'copy')) {
    if (T.ph === 'sel') {
      const h = mf3Pick(ev);
      if (h && pid(h.addr)) {
        MFE.sel = [pid(h.addr)];
        T.ph = 'base';
        mfeTool(T);
      }
      return;
    }
    const sn = mfeSnap(ev, T.ph === 'to' ? T.base : null);
    if (!sn) return;
    if (T.ph === 'base') {
      T.base = sn.p.slice();
      T.ph = 'to';
      mfeTool(T);
      return;
    }
    const o = mfeOrtho(T.base, sn.p);
    return mfeApplyMove(v3sub(sn.kind === 'plane' || MFE.ortho ? o.p : sn.p, T.base));
  }
  if (T && T.k === 'conn') {
    const q = mfePortAt(ev);
    if (!q) return;
    if (!T.a) {
      T.a = { part: q.part, port: q.port };
      mfeHint(HINT.connB);
      mfeDraw();
      return;
    }
    if (q.state !== 'free') {
      log('Порт второй детали занят: сначала разъедините его', true);
      return;
    }
    const a = T.a;
    T.a = null;
    const res = { ok: false };
    mfeOp(cc => {
      Object.assign(res, mpConnect(cc, a, { part: q.part, port: q.port }));
      return res.msgs;
    });
    if (!res.ok) log((res.msgs || []).join(' '), true);
    else MFE.sel = [a.part];
    mfeHint(HINT.conn);
    mfeRefresh();
    return;
  }
  if (T && T.k === 'disc') {
    const q = mfePortAt(ev);
    if (!q) return;
    if (q.state === 'free') {
      log('Порт и так свободен');
      return;
    }
    mfeOp(cc => {
      mpDisconnect(cc, { part: q.part, port: q.port });
    });
    return;
  }
  if (T && T.k === 'pipe') return mfePipeClick(ev);
  // select
  const h = mf3Pick(ev);
  const id = h && pid(h.addr);
  if (!id || !mpPart(c, id)) {
    if (!ev.shiftKey) mfeSelect([]);
    return;
  }
  if (ev.shiftKey) mfeSelect(MFE.sel.includes(id) ? MFE.sel.filter(x => x !== id) : MFE.sel.concat(id));
  else mfeSelect([id]);
}
/** A click of the pipe command: a point (snapped to a port, a centre, an end or the plane), the runs are orthogonal. */
function mfePipeClick(ev) {
  const T = MFE.tool;
  const last = T.pts[T.pts.length - 1];
  const sn = mfeSnap(ev, last || null);
  if (!sn) return;
  let p = sn.p.slice();
  if (last && sn.kind === 'plane') p = mfeOrtho(last, p).p;
  const isPort = sn.kind === 'port' && sn.state === 'free';
  if (!T.pts.length) {
    T.pts.push(p);
    if (isPort) T.a = sn.ref;
    mfeHint(HINT.pipe);
    return mfeDraw();
  }
  // a run to a port that is off the axes: legs by the axes (x, then y, then z)
  const legs = mfeLegs(last, p);
  for (const q of legs) if (Math.hypot(...v3sub(q, T.pts[T.pts.length - 1])) > 0.5) T.pts.push(q);
  if (isPort) {
    T.b = sn.ref;
    return mfePipeFinish();
  }
  mfeDraw();
}
/** Orthogonal legs from a to b: x, then y, then z (the points after a). */
function mfeLegs(a, b) {
  const out = [],
    cur = a.slice();
  for (const k of [0, 1, 2])
    if (Math.abs(b[k] - cur[k]) > 0.5) {
      cur[k] = b[k];
      out.push(cur.slice());
    }
  return out.length ? out : [b.slice()];
}
/** Finishes the pipe: a part «pipe» by the points, joined to the ports at its ends (one step). */
function mfePipeFinish() {
  const T = MFE.tool;
  if (!T || T.pts.length < 2) {
    T.pts = [];
    T.a = T.b = null;
    mfeDraw();
    return;
  }
  const pts = T.pts.map(p => p.slice()),
    a = T.a,
    b = T.b;
  let id = null;
  mfeOp(c => {
    id = mpAddPipe(c, pts, T.sys, T.d, a, b).id;
  });
  T.pts = [];
  T.a = T.b = null;
  MFE.sel = id ? [id] : [];
  mfeRefresh();
}
/**
 * The numbers of a typed text: the comma is the decimal separator («10,5» is 10.5), several numbers are separated by a space or «;» («10,5;0;0»).
 * Returns the numbers that parse.
 */
function mfeParseNums(txt) {
  return String(txt)
    .split(/[\s;]+/)
    .map(s => s.trim().replace(/,/g, '.').replace('·', '.'))
    .filter(s => s !== '')
    .map(s => (/^[-+]?(\d+\.?\d*|\.\d+)$/.test(s) ? parseFloat(s) : NaN))
    .filter(v => isFinite(v));
}
/** The number typed in the dynamic field: the length (along the direction of the cursor), or dx dy dz (three numbers separated by a space or «;»). */
function mfeTyped(txt) {
  const T = MFE.tool;
  const nums = mfeParseNums(txt);
  if (!nums.length) return;
  const cd = MFE.cur && T && (T.base || T.pts.length) ? v3sub(MFE.cur.p, T.base || T.pts[T.pts.length - 1]) : [1, 0, 0];
  const dir = (() => {
    const k = [0, 1, 2].reduce((m, i) => (Math.abs(cd[i]) > Math.abs(cd[m]) ? i : m), 0);
    if (MFE.lock)
      return { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[MFE.lock].map(
        v => v * (cd[{ x: 0, y: 1, z: 2 }[MFE.lock]] < 0 ? -1 : 1)
      );
    const u = [0, 0, 0];
    u[k] = cd[k] < 0 ? -1 : 1;
    return u;
  })();
  if (T && (T.k === 'move' || T.k === 'copy') && T.ph === 'to') {
    const d = nums.length >= 3 ? nums.slice(0, 3) : v3mul(dir, nums[0]);
    return mfeApplyMove(d);
  }
  if (T && T.k === 'pipe' && T.pts.length) {
    const a = T.pts[T.pts.length - 1];
    const p = nums.length >= 3 ? v3add(a, nums.slice(0, 3)) : v3add(a, v3mul(dir, nums[0]));
    T.pts.push(p.map(rnd1));
    mfeDraw();
  }
}
/** Opens the dynamic input with the first typed character when a command is waiting for a number. */
function mfeDynOpen(ch) {
  const w = document.getElementById('mf3dynw'),
    inp = document.getElementById('mf3dyn');
  if (!w) return;
  const T = MFE.tool;
  document.getElementById('mf3dynl').textContent =
    T && T.k === 'pipe'
      ? 'длина участка, мм (или dx dy dz через пробел или «;»)'
      : 'длина, мм (или dx dy dz через пробел или «;»)';
  w.hidden = false;
  inp.value = ch || '';
  inp.focus();
  inp.onkeydown = ev => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      const v = inp.value;
      w.hidden = true;
      MF3.cv.focus();
      mfeTyped(v);
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopPropagation();
      w.hidden = true;
      MF3.cv.focus();
    }
  };
  inp.onblur = () => {
    setTimeout(() => {
      w.hidden = true;
    }, 150);
  };
}
/** True when a number can be typed now (a command waits for a length). */
const mfeWantsNumber = () => {
  const T = MFE.tool;
  return !!T && (((T.k === 'move' || T.k === 'copy') && T.ph === 'to') || (T.k === 'pipe' && T.pts.length > 0));
};
/** Closes what Esc closes first: the dynamic field, the command (phase), the selection; true when something was closed (for the keyboard handler of the window). */
export function mf3Esc() {
  const mn = document.querySelector('.mfx-menu');
  if (mn) {
    mn.remove();
    return true;
  }
  const w = document.getElementById('mf3dynw');
  if (w && !w.hidden) {
    w.hidden = true;
    MF3.cv && MF3.cv.focus();
    return true;
  }
  const dlg = document.getElementById('mepdlg');
  if (!dlg || dlg.hidden || MFMODE !== '3d' || !MF3.cv || !document.body.contains(MF3.cv)) return false;
  const T = MFE.tool;
  if (T) {
    if ((T.k === 'move' || T.k === 'copy') && T.ph === 'to') {
      T.ph = 'base';
      T.base = null;
      mfeTool(T);
    } else if (T.k === 'pipe' && T.pts.length) {
      T.pts = [];
      T.a = T.b = null;
      mfeDraw();
    } else if (T.k === 'conn' && T.a) {
      T.a = null;
      mfeHint(HINT.conn);
      mfeDraw();
    } else mfeTool(null);
    return true;
  }
  if (MFE.sel.length) {
    mfeSelect([]);
    return true;
  }
  return false;
}

/* ---- panels ---- */
const FLD = {
  sel: (n, opts, v) =>
    `<select data-mfp="${esc(n)}">${opts.map(([a, b]) => `<option value="${esc(String(a))}" ${String(a) === String(v) ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>`,
  num: (n, v, st, mn) =>
    `<input type="number" data-mfp="${esc(n)}" step="${st || 1}" ${mn != null ? `min="${mn}"` : ''} value="${esc(String(v))}">`,
  txt: (n, v) => `<input data-mfp="${n}" value="${esc(String(v == null ? '' : v))}">`,
  chk: (n, v, t) => `<label class="chk"><input type="checkbox" data-mfp="${n}" ${v ? 'checked' : ''}> ${esc(t)}</label>`
};
/** The parameter fields of a part for the property panel: [[label, html]] by its kind. */
function mfeFields(pt) {
  const K = mpKind(pt),
    pr = pt.prm,
    F = FLD,
    out = [];
  const sysOpts = MF_LSYS();
  // a cabinet belongs to no system
  const pair = K.fam === 'tmod' && ((mpRec(pt) || {}).meta || {}).comb === 'pair'; // the bars of a pair have their own systems
  if (K.fam !== 'cab' && !pair) out.push(['Система', F.sel('sys', sysOpts, pr.sys)]);
  const dnOpts = MF_DN.map(v => [v, v]);
  if (K.fam === 'bar') {
    out.push(['Выходов', F.num('n', pr.n, 1, 1)], ['Шаг выходов, мм', F.num('step', pr.step, 5, 36)]);
    out.push(['Коллектор', F.sel('dn', dnOpts, pr.dn)], ['Выходы', F.sel('out', dnOpts.slice(0, 2), pr.out)]);
  } else if (K.fam === 'pipe')
    out.push([
      'Ø трубы, мм',
      F.sel(
        'd',
        [16, 20, 25, 32, 40].map(v => [v, 'Ø' + v]),
        pr.d
      )
    ]);
  else if (K.fam === 'oend') {
    out.push(
      [
        'Ø трубы',
        F.sel(
          'd',
          [16, 20, 25].map(v => [v, 'Ø' + v]),
          pr.d
        )
      ],
      ['Резьба выхода', F.sel('thr', dnOpts, pr.thr)],
      [
        'Труба',
        F.sel(
          'pt',
          [
            ['x', 'PE-Xc (PEX) / PE-MDXc'],
            ['m', 'многослойная']
          ],
          pr.pt || 'x'
        )
      ],
      ['Длина трубы, мм', F.num('tl', pr.tl, 5, 10)],
      ['Потребитель', F.txt('to', pr.to)],
      ['', F.chk('sp', pr.sp, 'разветвитель на 2 контура (TECE)')]
    );
  } else if (K.fam === 'vessel')
    out.push(
      [
        'Объём, л',
        F.sel(
          'vol',
          [8, 12, 18, 24].map(v => [v, v + ' л']),
          pr.vol
        )
      ],
      [
        'Патрубок',
        F.sel(
          'nip',
          [
            ['up', 'сверху'],
            ['down', 'снизу']
          ],
          pr.nip
        )
      ],
      ['Резьба', F.sel('dn', dnOpts, pr.dn)]
    );
  else if (K.fam === 'cab') {
    const rs = mfTeceRecs('mfcab');
    out.push(
      [
        'Шкаф',
        F.sel(
          'art',
          [['', 'по узлу (подобрать)']].concat(rs.map(r => [r.art, `${r.art} · ${r.meta ? r.meta.w : ''}`])),
          pr.art || ''
        )
      ],
      [
        'Дверца',
        F.sel(
          'door',
          [
            ['open', 'снята'],
            ['closed', 'закрыта']
          ],
          pr.door || 'open'
        )
      ]
    );
  } else if (K.x) {
    // the models of the archive have no article: a model is chosen by its id among the models of the kind
    out.push([
      'Модель',
      F.sel(
        'mid',
        mpXRecs(K).map(r => [r.id, mpXLabel(r).slice(0, 48)]),
        (mpRec(pt) || {}).id
      )
    ]);
  } else if (K.fam === 'trec' || K.fam === 'tmod') {
    const rs = mfTeceRecs(K.tece);
    out.push([
      'Артикул',
      F.sel(
        'art',
        rs.map(r => [r.art, `${r.art} · ${r.name}`.slice(0, 48)]),
        (mpRec(pt) || {}).art
      )
    ]);
  } else if (K.fam === 'grp') {
    out.push([
      'Группа',
      F.sel(
        'v',
        mfTeceRecs('mfgrp').map(r => [r.art, `${r.art} · ${r.name}`.slice(0, 48)]),
        (mpRec(pt) || {}).art
      )
    ]);
  } else {
    out.push(['Резьба / DN', F.sel('dn', dnOpts, pr.dn)]);
    if (pt.k === 'reduce') out.push(['Резьба на выходе', F.sel('dn2', dnOpts, pr.dn2)]);
    if (pt.k === 'seg') out.push(['Длина, мм', F.num('len', pr.len || 100, 5, 10)]);
    // mo1: the size of a pump: a model of the library (the thread / bore and the length from port to port are read from it); «по линии» — the pump of the chain
    if (pt.k === 'pump')
      out.push([
        'Типоразмер',
        F.sel(
          'mid',
          [['', 'по линии узла']].concat(mfPumpSizes().map(s => [s.id, `${s.sz} — ${s.label}`.slice(0, 48)])),
          pr.mid || ''
        )
      ]);
    if (pt.k === 'tvalve' || pt.k === 'tvbal')
      out.push(['', F.chk('servo', pr.servo, 'привод (умный дом / термостат)')]);
    if (pt.k === 'reducer' || pt.k === 'safety') out.push(['Настройка, бар', F.txt('bar', pr.bar || '3')]);
    if (pt.k === 'flag' || pt.k === 'tee' || pt.k === 'ball') out.push(['Подпись / бирка', F.txt('label', pr.label)]);
    if (pt.k === 'tank')
      out.push([
        'Объём, л',
        F.sel(
          'vol',
          [8, 12, 18, 24].map(v => [v, v + ' л']),
          pr.vol || 12
        )
      ]);
    out.push(['Зазор до соседа, мм', F.num('gap', pr.gap || 0, 5, 0)]);
  }
  return out;
}
/** Fills the property panel for the selection: the node (nothing selected), a part (fields, position, rotation, ports) or several parts. */
function mfeSide() {
  const box = document.getElementById('mf3side'),
    e = mfeNode();
  if (!box || !e) return;
  const c = mfCfg(e);
  const T = MFE.tool;
  let h = '';
  if (T && T.k === 'pipe')
    h = `<div class="mfx-h">Труба</div><div class="form mep-form1"><label>Система${FLD.sel('psys', MF_LSYS(), T.sys)}</label><label>Ø, мм${FLD.sel(
      'pd',
      [16, 20, 25, 32, 40].map(v => [v, 'Ø' + v]),
      T.d
    )}</label></div><div class="btnrow"><button class="btn" data-mfe="pipefin">Готово</button></div>`;
  else if (T && T.k === 'ins') {
    const K = mpKind(T.kind);
    h = `<div class="mfx-h" title="${esc(K.n)}">Вставка: ${esc(K.s)}</div><p class="hint">${HINT.ins}</p><div class="btnrow"><button class="btn" data-mfe="tab">Tab: другой порт</button><button class="btn" data-mfe="rot90">R: повернуть</button><button class="btn" data-mfe="plane">Плоскость: ${MFE.plane === 'wall' ? 'стена узла' : 'пол'}</button></div>`;
  } else if (MFE.sel.length === 1) {
    const pt = mpPart(c, MFE.sel[0]);
    if (pt) h = mfeSideOne(c, pt);
  } else if (MFE.sel.length > 1)
    h = `<div class="mfx-h">Выбрано деталей: ${MFE.sel.length}</div>${mfeSec('rot', 'Поворот', mfeRotHTML())}<p class="hint">Перенести, копировать, зеркало, удалить — в панели команд и в меню «⋮».</p>`;
  if (!h || (!MFE.sel.length && !(T && (T.k === 'pipe' || T.k === 'ins')))) h = (h || '') + mfeNodeHTML(e, c);
  box.innerHTML = h;
  mfeSideBind(box, e);
}
/** Marks a string that is ready markup (its pieces are escaped where it is built), for the HTML lint. */
const mfeHtml = s => s;
/** A collapsible section of the property panel; its state is kept by the key between redraws (MFE.secs). */
function mfeSec(key, title, body, open) {
  const o = MFE.secs && key in MFE.secs ? MFE.secs[key] : !!open;
  return `<details class="mfx-sec" data-mfsec="${esc(key)}" ${o ? 'open' : ''}><summary>${esc(title)}</summary><div class="mfx-secb">${mfeHtml(body)}</div></details>`;
}
/** The rotation controls (buttons ±90° about each axis and an angle). */
function mfeRotHTML() {
  return `<div class="btnrow mfx-rot">${['x', 'y', 'z']
    .map(
      a =>
        `<button class="btn" data-mfrot="${a}:-90" title="Повернуть на −90° вокруг оси ${esc(a.toUpperCase())}">${esc(a.toUpperCase())} −90°</button><button class="btn" data-mfrot="${a}:90" title="Повернуть на +90° вокруг оси ${esc(a.toUpperCase())}">${esc(a.toUpperCase())} +90°</button>`
    )
    .join('')}</div><div class="form mep-form1"><label>Ось${FLD.sel(
    'rax',
    [
      ['x', 'X (вдоль узла)'],
      ['y', 'Y (от стены)'],
      ['z', 'Z (по высоте)']
    ],
    MFE.rax || 'y'
  )}</label><label>Угол, °<input type="number" id="mfRotAng" step="15" value="45"></label></div><div class="btnrow"><button class="btn" data-mfe="rotang">Повернуть на угол</button></div>`;
}
/** Short captions of the fields of a part: the full text stays in the tooltip. */
const MFE_SHORT = {
  'Ø трубы, мм': 'Ø, мм',
  'Ø трубы': 'Ø',
  'Шаг выходов, мм': 'Шаг, мм',
  'Резьба выхода': 'Резьба',
  'Длина трубы, мм': 'Длина, мм',
  'Подпись / бирка': 'Бирка',
  'Зазор до соседа, мм': 'Зазор, мм',
  'Резьба / DN': 'Резьба',
  'Резьба на выходе': 'Резьба 2'
};
/** The panel of one part: the name, the parameters, then the collapsed position, rotation and ports. */
function mfeSideOne(c, pt) {
  const K = mpKind(pt);
  const lk = new Map();
  for (const l of c.links || []) {
    lk.set(l.a.part + ':' + l.a.port, l.b);
    lk.set(l.b.part + ':' + l.b.port, l.a);
  }
  const pl = mpPorts(pt);
  const ports = pl
    .map(q => {
      const o = lk.get(pt.id + ':' + q.id);
      const st = q.closed ? 'заглушён' : o ? `соединён с ${esc(mpName(c, o.part))}:${esc(o.port)}` : 'свободен';
      return `<tr><td>${esc(q.id)}</td><td>${esc(q.thr || (q.pd ? 'Ø' + q.pd : ''))}</td><td>${st}</td><td>${o ? `<button class="btn" data-mfdisc="${esc(q.id)}" title="Разъединить порт">✕</button>` : ''}</td></tr>`;
    })
    .join('');
  const f = mfeFields(pt)
    .map(([l, x]) => (l ? `<label title="${esc(l)}">${esc(MFE_SHORT[l] || l)}${x}</label>` : x))
    .join('');
  const cab =
    K.fam === 'cab'
      ? '<div class="btnrow"><button class="btn" data-mfe="cabfit">Подобрать шкаф по узлу</button></div>'
      : '';
  const sys = (PSYS[pt.prm.sys] || {}).n;
  return `<div class="mfx-h" title="${esc(K.n)}">${esc(K.s)}${sys && K.fam !== 'cab' ? `<span class="mfx-sub">${esc(sys)}</span>` : ''}</div><div class="form mep-form1">${f}</div>${cab}
  ${mfeSec('pos', 'Положение, мм', `<div class="form mep-form1"><label>X<input type="number" data-mfpos="0" step="5" value="${rnd1(pt.p[0])}"></label><label title="От стены (Y)">Y<input type="number" data-mfpos="1" step="5" value="${rnd1(pt.p[1])}"></label><label title="Высота (Z)">Z<input type="number" data-mfpos="2" step="5" value="${rnd1(pt.p[2])}"></label></div>`)}
  ${mfeSec('rot', 'Поворот', mfeRotHTML())}
  ${mfeSec('ports', `Порты (${pl.length})`, `<div class="tblwrap"><table class="mtbl"><thead><tr><th>Порт</th><th>Резьба</th><th>Состояние</th><th></th></tr></thead><tbody>${ports}</tbody></table></div>`, true)}
  <div class="btnrow"><button class="btn" data-mfe="group" title="Выбрать детали, соединённые с этой">Выбрать связанные</button></div>`;
}
/** The panel of the node (nothing selected): the composition and checks first; the template and the parameters of the node are collapsed. */
function mfeNodeHTML(e, c) {
  const items = mfItems(e);
  const checks = mpChecks(e).slice(0, 12);
  const types = Object.entries(MFT);
  const tp = MFE.tplSel || { type: c.type, mode: c.mode || 'plumber', preset: c.preset };
  const presets = Object.entries(MFP[tp.type] || MFP.water);
  const tpl = `<div class="form mep-form1"><label>Тип${FLD.sel('tpltype', types, tp.type)}</label><label>Краны${FLD.sel(
    'tplmode',
    [
      ['plumber', 'сантехнические'],
      ['owner', 'удобные владельцу']
    ],
    tp.mode
  )}</label><label>Исполнение${FLD.sel(
    'tplpreset',
    presets.map(([k, v]) => [k, v.n]),
    tp.preset && MFP[tp.type][tp.preset] ? tp.preset : presets[0][0]
  )}</label>${tp.type === 'water' ? FLD.chk('tplauto', MFE.tplAuto, 'выходы по сантехнике проекта') : ''}</div><p class="hint">Повторное применение заменяет все детали узла (после подтверждения).</p><div class="btnrow"><button class="btn pri" data-mfe="tpl">Применить шаблон…</button></div>`;
  const prm = `<div class="form mep-form1"><label>Вставка на${FLD.sel(
    'plane',
    [
      ['wall', 'стену узла'],
      ['floor', 'пол']
    ],
    MFE.plane
  )}</label><label title="Отступ от стены, мм">Отступ, мм<input type="number" data-mfnode="dy" step="5" value="${esc(c.dy)}"></label><label title="Высота узла, мм">Высота, мм<input type="number" data-mfnode="z" step="10" value="${esc(c.z)}"></label><label>Контроллер${FLD.sel('ctrl', Object.entries(MFCTRL), (c.ctrl && c.ctrl.k) || 'none')}</label></div><p class="hint mep-hint">${mfPowerHTML(e)}</p>`;
  return `<div class="mfx-h">Узел</div><p class="hint mfx-sum">${esc(MFT[c.type] || '')} · деталей ${c.parts.length} · соединений ${c.links.length}</p>
  ${checks.length ? `<ul class="mf-chk">${checks.map(k => `<li class="${k.sev === 'warn' ? 'bad' : 'hint'}">${esc(k.msg)}</li>`).join('')}</ul>` : ''}
  ${mfeSec('items', `Состав (${items.length})`, `<div class="tblwrap"><table class="mtbl"><thead><tr><th>Позиция</th><th class="n">Кол-во</th></tr></thead><tbody>${items.map(([n, q]) => `<tr><td>${esc(mpNoArt(n))}</td><td class="n">${q}</td></tr>`).join('')}</tbody></table></div>`, true)}
  ${mfeSec('prm', 'Параметры узла', prm)}
  ${mfeSec('tpl', 'Шаблон', tpl)}`;
}
/** Changes a field of a part from the property panel (one step); keeps the inlet end of a bar when its size changes; cuts the links torn. */
function mfeSetField(e, id, f, raw) {
  mfeOp(c => {
    const pt = mpPart(c, id);
    if (!pt) return;
    const pr = pt.prm;
    const num = ['n', 'step', 'd', 'tl', 'len', 'vol', 'gap'];
    const v = f === 'sp' || f === 'servo' ? !!raw : num.includes(f) ? +raw : raw;
    if (pt.k === 'bar' && ['n', 'step', 'dn', 'out'].includes(f)) {
      const S0 = mpBar(pt).S;
      pr[f] = f === 'n' ? Math.max(1, Math.round(v)) : v;
      const B = mpBar(pt);
      const sh = v3sub(S0, B.S);
      pt.p = pt.p.map((x, i) => Math.round((x + sh[i]) * 1000) / 1000);
    } else if (f === 'art' && v === '') delete pr.art;
    else if (f === 'sys') pr.sys = v;
    else pr[f] = v;
    if (f === 'pt' && v === 'x') delete pr.pt;
    if (pt.k === 'pipe' && f === 'd') pr.d = +v;
    return mpFixLinks(c);
  });
}
/** Wires the controls of the property panel. */
function mfeSideBind(box, e) {
  const q = s => box.querySelectorAll(s);
  const T = MFE.tool;
  q('[data-mfp]').forEach(
    inp =>
      (inp.onchange = () => {
        const f = inp.dataset.mfp;
        if (f === 'psys' && T) {
          T.sys = inp.value;
          return;
        }
        if (f === 'pd' && T) {
          T.d = +inp.value;
          return;
        }
        if (MFE.sel.length === 1) mfeSetField(e, MFE.sel[0], f, inp.type === 'checkbox' ? inp.checked : inp.value);
      })
  );
  q('[data-mfsec]').forEach(
    d =>
      (d.ontoggle = () => {
        MFE.secs = Object.assign(MFE.secs || {}, { [d.dataset.mfsec]: d.open });
      })
  );
  q('[data-mfpos]').forEach(
    inp =>
      (inp.onchange = () => {
        const k = +inp.dataset.mfpos,
          id = MFE.sel[0];
        const v = parseFloat(inp.value);
        if (!isFinite(v)) return;
        mfeOp(c => {
          const pt = mpPart(c, id);
          const d = [0, 0, 0];
          d[k] = v - pt.p[k];
          return mpMove(c, [id], d);
        });
      })
  );
  q('[data-mfdisc]').forEach(
    b =>
      (b.onclick = () => {
        const id = MFE.sel[0],
          port = b.dataset.mfdisc;
        mfeOp(c => {
          mpDisconnect(c, { part: id, port });
        });
      })
  );
  q('[data-mfrot]').forEach(
    b =>
      (b.onclick = () => {
        const [a, d] = b.dataset.mfrot.split(':');
        mfeRotate(a, +d);
      })
  );
  q('[data-mfe]').forEach(b => (b.onclick = () => mfeCmd(b.dataset.mfe)));
  const sel = (n, fn) => {
    const el = box.querySelector(`[data-mfp="${n}"]`);
    if (el) el.onchange = () => fn(el.value);
  };
  sel('rax', v => (MFE.rax = v));
  sel('plane', v => {
    MFE.plane = v;
    mfeSide();
  });
  const tplSel = () => {
    const g = n => (box.querySelector(`[data-mfp="${n}"]`) || {}).value;
    MFE.tplSel = { type: g('tpltype'), mode: g('tplmode'), preset: g('tplpreset') };
    const a = box.querySelector('[data-mfp="tplauto"]');
    MFE.tplAuto = a ? a.checked : false;
  };
  sel('tpltype', () => {
    tplSel();
    MFE.tplSel.preset = null;
    mfeSide();
  });
  sel('tplmode', () => {
    tplSel();
  });
  sel('tplpreset', () => tplSel());
  sel('tplauto', () => tplSel());
  sel('ctrl', v => {
    mfeOp(c => {
      c.ctrl = Object.assign(c.ctrl || {}, { k: v });
    });
  });
  q('[data-mfnode]').forEach(
    inp =>
      (inp.onchange = () => {
        const v = parseFloat(inp.value);
        if (!isFinite(v)) return;
        mfeOp(c => {
          c[inp.dataset.mfnode] = inp.dataset.mfnode === 'dy' ? Math.max(0, v) : v;
        });
      })
  );
}
/** Rotates the selection by deg degrees about the node axis a ('x', 'y', 'z'): one step. */
function mfeRotate(a, deg) {
  if (!MFE.sel.length) {
    log('Выберите детали для поворота', true);
    return;
  }
  const ax = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[a];
  mfeOp(c => mpRotate(c, MFE.sel, ax, deg));
}
/** A command of the command bar or of the panel by its name. */
export function mfeCmd(k) {
  const e = mfeNode();
  if (!e) return;
  const c = mfCfg(e);
  const need = () => {
    if (MFE.sel.length) return true;
    log('Выберите детали, затем команду', true);
    return false;
  };
  switch (k) {
    case 'move':
    case 'copy':
      mfeTool({ k, ph: MFE.sel.length ? 'base' : 'sel', base: null });
      break;
    case 'rot':
      if (!need()) return;
      mfeTool({ k: 'rot' });
      break;
    case 'rotang': {
      const v = parseFloat((document.getElementById('mfRotAng') || {}).value);
      if (isFinite(v)) mfeRotate(MFE.rax || 'y', v);
      break;
    }
    case 'mirror':
      mfeOp(cc => mpMirror(cc, MFE.sel));
      break;
    case 'conn':
      mfeTool({ k: 'conn', a: null });
      break;
    case 'disc':
      mfeTool({ k: 'disc' });
      break;
    case 'pipe': {
      const last = c.parts[c.parts.length - 1];
      mfeTool({ k: 'pipe', pts: [], sys: last ? last.prm.sys : 'hvs', d: 20, a: null, b: null });
      break;
    }
    case 'pipefin':
      mfePipeFinish();
      break;
    case 'del':
      if (!need()) return;
      {
        const ids = MFE.sel.slice();
        MFE.sel = [];
        mfeOp(cc => {
          mpDelete(cc, ids);
        });
      }
      break;
    case 'undo':
      undo();
      mfeRefresh();
      break;
    case 'redo':
      redo();
      mfeRefresh();
      break;
    case 'all':
      mfeSelect(c.parts.map(p => p.id));
      break;
    case 'group':
      if (MFE.sel.length) mfeSelect(mpGroup(c, MFE.sel[0]));
      break;
    case 'tab':
      MFE.tab++;
      MFE.ghost = null;
      mfeDraw();
      break;
    case 'rot90':
      MFE.rot = (MFE.rot + 1) % 4;
      MFE.ghost = null;
      mfeDraw();
      break;
    case 'plane':
      MFE.plane = MFE.plane === 'wall' ? 'floor' : 'wall';
      MFE.ghost = null;
      mfeSide();
      break;
    case 'cabfit':
      mfeOp(cc => {
        const cab = mpPart(cc, MFE.sel[0]);
        mfeFitCab(e, cc, cab);
      });
      break;
    case 'tpl': {
      const tp = MFE.tplSel || { type: c.type, mode: c.mode || 'plumber', preset: c.preset };
      if (
        typeof confirm === 'function' &&
        !confirm('Шаблон заменит все детали узла. Применить? (Ctrl+Z вернёт прежнее)')
      )
        return;
      MFE.sel = [];
      mfeOp(() => {
        mpApplyTemplate(e, tp.type, tp.mode, tp.preset, MFE.tplAuto);
      });
      mf3Fit(MF3.lay);
      mfeNodeList();
      mfeDraw();
      break;
    }
    case 'ortho':
      MFE.ortho = !MFE.ortho;
      mfeToolbar();
      break;
    case 'catalog': {
      MFE.catOpen = !MFE.catOpen;
      const m = document.querySelector('.mfx');
      if (m) m.classList.toggle('cat-open', MFE.catOpen);
      mfeToolbar();
      const inp = document.getElementById('mfeq');
      if (MFE.catOpen && inp) inp.focus();
      requestAnimationFrame(() => mfeDraw());
      break;
    }
    case 'notpl': {
      mfeSelect([]);
      mfeTool(null);
      MFE.secs = Object.assign(MFE.secs || {}, { tpl: true });
      mfeSide();
      const b = document.getElementById('mf3side');
      if (b) b.scrollTop = 0;
      break;
    }
    case 'go':
      $('#mepdlg').hidden = true;
      manifoldState.show(e.id);
      break;
    default:
  }
}
/** Rewrites the names in the node list of the window (the type of a node changes with a template). */
function mfeNodeList() {
  const sel = document.getElementById('mfNode');
  if (!sel) return;
  const nodes = mfNodes();
  [...sel.options].forEach(o => {
    const i = nodes.findIndex(n => String(n.id) === o.value);
    if (i >= 0) o.textContent = `Узел ${i + 1}: ${MFT[mfCfg(nodes[i]).type] || ''}`;
  });
}
/** Chooses the cabinet by the bars of the node and puts it around them (the middle of the bars, the back on the wall). */
function mfeFitCab(e, c, cab) {
  const g = mfLay(e);
  const f = mfFitFor(g);
  if (!cab || !f) return;
  cab.prm.art = f.rec.art;
  cab.p = [(f.box[0] + f.box[1]) / 2, 0, (f.box[2] + f.box[3]) / 2 - f.rec.meta.h / 2];
}
/** The cabinet chosen for the layout g (the record and the box), or null. */
const mfFitFor = g => mfCabFit(g);

/* ---- the tab ---- */
/** HTML of the «Конструктор / Схема» mode tabs of the collector tab (the common sub-tabs of the windows). */
function mfModeBar() {
  const mfModeTab = (k, n, tip) =>
    `<button role="tab" class="${MFMODE === k ? 'on' : ''}" aria-selected="${MFMODE === k ? 'true' : 'false'}" data-mfmode="${esc(k)}" title="${esc(tip)}">${n}</button>`;
  return `<div class="wtabs sub mfx-tabs" role="tablist" aria-label="Режим узла">${mfModeTab('3d', 'Конструктор', 'Сборка узла из деталей в 3D')}${mfModeTab('scheme', 'Схема', 'Схема узла, состав и питание')}</div>`;
}
/** Marks the active command button and the toggles in the command bar. */
function mfeToolbar() {
  const T = MFE.tool;
  document.querySelectorAll('[data-mfe]').forEach(b => {
    const k = b.dataset.mfe;
    b.classList.toggle('pri', !!T && T.k === k);
  });
  const o = document.querySelector('[data-mfe="ortho"]');
  if (o) o.classList.toggle('pri', MFE.ortho);
  document.querySelectorAll('[data-mfk]').forEach(b => {
    b.classList.toggle(
      'pri',
      !!T && T.k === 'ins' && T.kind === b.dataset.mfk && JSON.stringify(T.prm) === b.dataset.mfprm
    );
  });
  const cb = document.querySelector('[data-mfe="catalog"]');
  if (cb) cb.classList.toggle('pri', !!MFE.catOpen);
  if (MF3.cv) MF3.cv.style.cursor = T ? 'crosshair' : 'default';
}
/** The catalogue of the parts (left): the categories (the one used last is open), a filter by the text (name, article, manufacturer) and by the manufacturer. */
function mfeCatalogHTML() {
  const q = (MFE.q || '').toLowerCase().trim();
  const html = mpCatalogCards()
    .map(g => {
      const cards = [];
      for (const c of g.cards) {
        const byMfr = c.variants.filter(v => !MFE.mfr || v.mfr === MFE.mfr);
        const hitC = !q || c.label.toLowerCase().includes(q);
        const vs = hitC
          ? byMfr
          : byMfr.filter(v => `${v.label} ${v.title} ${v.art} ${v.mfr}`.toLowerCase().includes(q));
        if (vs.length) cards.push({ ...c, variants: vs });
      }
      if (!cards.length) return '';
      const open = q ? true : MFE.cat === g.cat;
      return `<div class="mfx-grp"><button class="mfx-gh" data-mfcat="${esc(g.cat)}" aria-expanded="${open ? 'true' : 'false'}"><span class="mfx-ch" aria-hidden="true">${open ? '▾' : '▸'}</span><span class="mfx-gn">${esc(g.cat)}</span><span class="mfx-cnt">${cards.length}</span></button><div class="mfx-gb" ${open ? '' : 'hidden'}>${cards
        .map(c => {
          const v = c.variants[0],
            tece = c.variants.every(x => x.mfr === 'TECE');
          const sel =
            c.variants.length > 1
              ? `<select class="mfx-var" data-mfvars="${esc(JSON.stringify(c.variants.map(x => [x.kind, x.prm, x.title + (x.mfr === 'TECE' ? ' · TECE' : '')])))}" aria-label="Типоразмер: ${esc(c.label)}" title="Типоразмер">${c.variants.map((x, n) => `<option value="${n}">${esc(x.label)}</option>`).join('')}</select>`
              : '';
          return `<div class="mfx-card"><button class="btn mfx-it" data-mfk="${esc(v.kind)}" data-mfcatof="${esc(g.cat)}" data-mfprm="${esc(JSON.stringify(v.prm))}" title="${esc(v.title + (v.mfr === 'TECE' ? ' · ' + v.mfr : ''))}"><span class="mfx-in">${esc(c.label)}</span>${tece ? '<span class="mfx-tag">TECE</span>' : ''}</button>${mfeHtml(sel)}</div>`;
        })
        .join('')}</div></div>`;
    })
    .join('');
  return html || '<p class="hint mfx-none">Ничего не найдено</p>';
}
/** The manufacturers of the catalogue for the filter list: [name, …] (empty when there is only one). */
function mfeMfrs() {
  const m = new Set();
  for (const g of mpCatalog()) for (const i of g.items) m.add(i.mfr);
  return m.size > 1 ? [...m] : [];
}
/** Opens or closes the menu «⋮» / «На лист»: items [[label, action, checked]] (null — a separator); the action is a command of mfeCmd or 'view:…', 'snap:…', 'sheet:…'. */
function mfeMenu(anchor, items) {
  const old = document.querySelector('.mfx-menu');
  const same = old && old.dataset.for === anchor.id;
  if (old) old.remove();
  if (same) return;
  const m = document.createElement('div');
  m.className = 'win-menu mfx-menu';
  m.setAttribute('role', 'menu');
  m.dataset.for = anchor.id;
  m.innerHTML = items
    .map(i =>
      i
        ? `<button class="win-mi" role="menuitem" data-mfmi="${esc(i[1])}">${i[2] ? '✓ ' : ''}${esc(i[0])}</button>`
        : '<hr class="mfx-hr">'
    )
    .join('');
  document.body.appendChild(m);
  fitPop(m, { anchor: anchor.getBoundingClientRect(), align: 'right', gap: 4 });
  const close = () => {
    m.remove();
    document.removeEventListener('pointerdown', away, true);
  };
  const away = ev => {
    if (!m.contains(ev.target) && ev.target !== anchor) close();
  };
  setTimeout(() => document.addEventListener('pointerdown', away, true), 0);
  m.onclick = ev => {
    const b = ev.target.closest('[data-mfmi]');
    if (!b) return;
    const [k, v] = b.dataset.mfmi.split(':');
    close();
    if (k === 'snap') MFE.snap = +v;
    else if (k === 'sheet') manifoldState.toSheet(MFE.id, v);
    else if (k === 'view') mfeView(v);
    else mfeCmd(k);
  };
}
/** Sets a standard camera of the view by its name (front, side, top, iso, fit). */
function mfeView(v) {
  const cm = MF3.cam;
  if (!cm) return;
  if (v === 'fit') {
    const a = cm.az,
      el_ = cm.el;
    mf3Fit(MF3.lay);
    MF3.cam.az = a;
    MF3.cam.el = el_;
  } else
    Object.assign(
      cm,
      {
        front: { az: 0, el: 0.02 },
        side: { az: Math.PI / 2 - 0.02, el: 0.02 },
        top: { az: 0, el: 1.44 },
        iso: { az: -0.45, el: 0.25 }
      }[v]
    );
  mfeDraw();
}
/** Draws the constructor of the node e into el: the mode tabs, one command bar (the rest in the menu «⋮»), the catalogue, the 3D view with the hint and the dynamic input, the property panel. */
function mfeRender(el, e) {
  const nodes = mfNodes();
  if (MFE.id !== e.id) {
    MFE.id = e.id;
    MFE.sel = [];
    MFE.tool = null;
    MFE.ghost = null;
    MF3.cam = null;
  }
  try {
    if (MF3.gl) {
      const x = MF3.gl.gl.getExtension('WEBGL_lose_context');
      x && x.loseContext();
    }
  } catch (err) {}
  if (!mfeBusOn) {
    mfeBusOn = true;
    bus.on('libmodel', mfeOnModel);
  }
  MF3.gl = null;
  MF3.meshes = [];
  MF3.lines = null;
  if (MFE.catOpen == null) MFE.catOpen = window.innerWidth >= 980;
  const mfeBtn = (k, t, title) =>
    `<button class="btn" data-mfe="${esc(k)}" aria-label="${esc(title)}" title="${esc(title)}">${esc(t)}</button>`;
  const mfrs = mfeMfrs();
  el.innerHTML = `<div class="mfx ${MFE.catOpen ? 'cat-open' : ''}">
   <div class="mfx-top">${mfModeBar()}${nodes.length > 1 ? `<select id="mfNode" aria-label="Узел">${nodes.map((n, i) => `<option value="${esc(n.id)}" ${n.id === e.id ? 'selected' : ''}>Узел ${i + 1}: ${esc(MFT[mfCfg(n).type] || '')}</option>`).join('')}</select>` : ''}
    <span class="mfx-fill"></span><button class="btn" id="mfSheet" aria-haspopup="menu" title="Выходная графика узла на лист: изометрия с позициями и таблицей (схема остаётся отдельным листом)">На лист ▾</button><button class="btn" id="mfMore" aria-haspopup="menu" aria-label="Ещё команды" title="Ещё команды: копировать, зеркало, труба, привязка, шаблон…">⋮</button></div>
   <div class="mfx-bar" role="toolbar" aria-label="Команды конструктора">${mfeBtn('catalog', 'Вставить', 'Вставить деталь: выберите её в каталоге, затем щёлкните порт или рабочую плоскость')}${mfeBtn('move', 'Перенести', 'Перенести: базовая точка → точка или число')}${mfeBtn('rot', 'Повернуть', 'Повернуть выбранное: ±90° по осям или угол числом')}${mfeBtn('conn', 'Соединить', 'Соединить порт детали с портом другой: первая переедет и повернётся')}${mfeBtn('del', 'Удалить', 'Удалить выбранные детали (соседи остаются на месте)')}<span class="mfx-sep" aria-hidden="true"></span>${mfeBtn('undo', '↶', 'Отменить (Ctrl+Z)')}${mfeBtn('redo', '↷', 'Вернуть (Ctrl+Y)')}</div>
   <div class="mfx-main"><aside class="mfx-cat" aria-label="Каталог деталей"><input id="mfeq" type="search" placeholder="Найти деталь…" aria-label="Найти деталь по названию или артикулу" value="${esc(MFE.q || '')}">${mfrs.length ? `<select id="mfmfr" aria-label="Производитель"><option value="">Все производители</option>${mfrs.map(m => `<option value="${esc(m)}" ${MFE.mfr === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select>` : ''}<div id="mfcat" class="mfx-list">${mfeCatalogHTML()}</div></aside>
   <div class="pnsvg mf3box"><canvas id="mf3cv" tabindex="0" aria-label="3D-конструктор коллекторного узла"></canvas><canvas id="mf3ov"></canvas><div id="mf3hud" class="mf3hud"><span id="mf3hint" class="mf3hs"></span></div><div class="mfx-views" role="group" aria-label="Вид">${[
     ['iso', '3D', 'Изометрия'],
     ['front', 'Спереди', 'Вид спереди (из комнаты)'],
     ['side', 'Сбоку', 'Вид сбоку'],
     ['top', 'Сверху', 'Вид сверху'],
     ['fit', '⤢', 'Вписать узел в окно']
   ]
     .map(([a, b, t]) => `<button class="btn" data-m3v="${a}" title="${t}" aria-label="${t}">${b}</button>`)
     .join(
       ''
     )}</div><div id="mf3dynw" class="mf3dynw" hidden><span id="mf3dynl"></span><input id="mf3dyn" inputmode="decimal" aria-label="Значение, мм"></div></div>
   <aside class="mfx-side" id="mf3side" aria-label="Свойства"></aside></div></div>`;
  const q = x => el.querySelector(x);
  el.querySelectorAll('[data-mfmode]').forEach(
    b =>
      (b.onclick = () => {
        MFMODE = b.dataset.mfmode;
        manifoldState.render();
      })
  );
  if (q('#mfNode'))
    q('#mfNode').onchange = ev => {
      manifoldState.MFNODE = +ev.target.value;
      manifoldState.MFSEL = null;
      manifoldState.render();
    };
  q('#mfSheet').onclick = ev =>
    mfeMenu(ev.currentTarget, [
      ['Сборка (общий вид)', 'sheet:asm'],
      ['С выносом (счётчики, краны защиты, контроллер)', 'sheet:exp']
    ]);
  q('#mfMore').onclick = ev =>
    mfeMenu(ev.currentTarget, [
      ['Копировать', 'copy'],
      ['Зеркало', 'mirror'],
      ['Разъединить', 'disc'],
      ['Труба', 'pipe'],
      ['Выбрать всё', 'all'],
      ['Выбрать связанные', 'group'],
      null,
      ['Орто', 'ortho', MFE.ortho],
      ...[1, 5, 10, 25, 50].map(v => ['Привязка ' + v + ' мм', 'snap:' + v, MFE.snap === v]),
      null,
      ['Шаблон узла…', 'notpl'],
      ['Показать в сцене', 'go']
    ]);
  q('#mfeq').oninput = ev => {
    MFE.q = ev.target.value;
    q('#mfcat').innerHTML = mfeCatalogHTML();
    mfeCatBind(el);
    mfeToolbar();
  };
  if (q('#mfmfr'))
    q('#mfmfr').onchange = ev => {
      MFE.mfr = ev.target.value;
      q('#mfcat').innerHTML = mfeCatalogHTML();
      mfeCatBind(el);
      mfeToolbar();
    };
  mfeCatBind(el);
  el.querySelectorAll('[data-mfe]').forEach(b => (b.onclick = () => mfeCmd(b.dataset.mfe)));
  const cv = q('#mf3cv');
  MF3.cv = cv;
  MF3.ov = q('#mf3ov');
  try {
    MF3.gl = mf3GL(cv);
  } catch (err) {
    MF3.gl = null;
  }
  if (!MF3.gl) {
    q('.pnsvg').innerHTML = '<p class="hint mep-pad">WebGL недоступен в этом браузере — используйте режим «Схема».</p>';
    return;
  }
  mfeBuild();
  if (!MF3.cam) mf3Fit(MF3.lay);
  mfeHint(MFE.tool ? MFE.hint : HINT.none);
  const hud = q('#mf3hud');
  hud.style.top = '6px';
  hud.style.left = '6px';
  requestAnimationFrame(() => {
    mfeDraw();
    mfeSide();
  });
  mfeSide();
  mfeToolbar();
  el.querySelectorAll('[data-m3v]').forEach(b => (b.onclick = () => mfeView(b.dataset.m3v)));
  mfeInput(cv);
}
/** Wires the catalogue: the category headers (one open at a time, the last used stays open) and the buttons of the parts (insert command). */
function mfeCatBind(el) {
  el.querySelectorAll('[data-mfcat]').forEach(
    h =>
      (h.onclick = () => {
        MFE.cat = MFE.cat === h.dataset.mfcat && !MFE.q ? null : h.dataset.mfcat;
        const box = el.querySelector('#mfcat');
        box.innerHTML = mfeCatalogHTML();
        mfeCatBind(el);
        mfeToolbar();
      })
  );
  // a size of a series: the button of the card takes the chosen one and arms the insertion
  el.querySelectorAll('[data-mfvars]').forEach(
    sel =>
      (sel.onchange = () => {
        const v = JSON.parse(sel.dataset.mfvars)[+sel.value],
          b = sel.parentNode.querySelector('[data-mfk]');
        b.dataset.mfk = v[0];
        b.dataset.mfprm = JSON.stringify(v[1]);
        b.title = v[2];
        b.onclick();
      })
  );
  el.querySelectorAll('[data-mfk]').forEach(
    b =>
      (b.onclick = () => {
        MFE.tab = 0;
        MFE.rot = 0;
        MFE.cat = b.dataset.mfcatof || MFE.cat;
        mfeArm(b.dataset.mfk, JSON.parse(b.dataset.mfprm || '{}'));
        if (MF3.cv) MF3.cv.focus();
      })
  );
}
/** The pointer and keyboard of the view: the camera as in the main 3D (wheel — to the cursor, MMB / RMB — pan, Ctrl + LMB — orbit), a click with the command, keys. */
function mfeInput(cv) {
  let drag = null;
  cv.addEventListener('contextmenu', ev => ev.preventDefault());
  cv.addEventListener('pointerdown', ev => {
    cv.focus();
    cv.setPointerCapture(ev.pointerId);
    const ctrl = ev.ctrlKey || ev.metaKey;
    if (ev.button === 1 || ev.button === 2)
      drag = { cam: 'pan', x: ev.clientX, y: ev.clientY, click: true, btn: ev.button };
    else if (ctrl && ev.button === 0) {
      drag = { cam: 'orbit', x: ev.clientX, y: ev.clientY, click: false };
      cv.style.cursor = 'grabbing';
    } else if (ev.button === 0) drag = { cam: null, x: ev.clientX, y: ev.clientY, click: true, shift: ev.shiftKey };
  });
  cv.addEventListener('pointermove', ev => {
    const r = cv.getBoundingClientRect();
    if (drag && drag.cam) {
      const dx = ev.clientX - drag.x,
        dy = ev.clientY - drag.y;
      if (Math.hypot(dx, dy) > 3) drag.click = false;
      drag.x = ev.clientX;
      drag.y = ev.clientY;
      if (drag.cam === 'orbit') {
        MF3.cam.az -= dx * 0.008;
        MF3.cam.el += dy * 0.008;
      } else {
        const { rt, up } = mf3Basis();
        const k = (MF3.cam.dist * Math.tan(MF3_FOV / 2) * 2) / r.height;
        MF3.cam.t = v3add(MF3.cam.t, v3add(v3mul(rt, -dx * k), v3mul(up, dy * k)));
      }
      mfeDraw();
      return;
    }
    if (drag && Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) > 6) drag.click = false;
    if (!MF3.lines) return;
    const T = MFE.tool;
    if (T && T.k === 'ins') mfeGhostIns(ev);
    else if (T && (T.k === 'move' || T.k === 'copy') && T.ph !== 'sel') {
      const sn = mfeSnap(ev, T.ph === 'to' ? T.base : null);
      if (sn) {
        if (T.ph === 'to') {
          const o = mfeOrtho(T.base, sn.p);
          sn.p = sn.kind === 'plane' || MFE.ortho ? o.p : sn.p;
          const d = v3sub(sn.p, T.base);
          const e = mfeNode();
          const key = d.map(Math.round).join(',') + MFE.sel.join();
          if (MFE.sel.length <= 6 && (!MFE.ghost || MFE.ghost.key !== key)) {
            mfeFree(MFE.ghost && MFE.ghost.meshes);
            MFE.ghost = { key, meshes: mfeGhostMeshes(e, mfeMovedParts(mfCfg(e), d)) };
          }
        }
        MFE.cur = sn;
      }
    } else if (T && (T.k === 'pipe' || T.k === 'conn' || T.k === 'disc')) {
      const sn = T.k === 'pipe' ? mfeSnap(ev, T.pts[T.pts.length - 1] || null) : null;
      if (sn && T.pts.length && sn.kind === 'plane') sn.p = mfeOrtho(T.pts[T.pts.length - 1], sn.p).p;
      MFE.cur = sn;
    } else MFE.cur = null;
    const q = mfePortAt(ev);
    const h = q
      ? { part: q.part, port: q.port }
      : (() => {
          const m = mf3Pick(ev);
          return m && pid(m.addr) ? { part: pid(m.addr) } : null;
        })();
    MFE.hov = h;
    cv.style.cursor = h && !T ? 'pointer' : T ? 'crosshair' : 'default';
    mfeDraw();
  });
  cv.addEventListener('pointerup', ev => {
    try {
      cv.releasePointerCapture(ev.pointerId);
    } catch (err) {}
    const d = drag;
    drag = null;
    if (!d) return;
    if (d.cam) {
      cv.style.cursor = MFE.tool ? 'crosshair' : 'default';
      if (d.click && d.btn === 2 && MFE.tool && MFE.tool.k === 'pipe') mfePipeFinish();
      return;
    }
    if (d.click && ev.button === 0) mfeClick(ev);
  });
  cv.addEventListener('dblclick', ev => {
    const T = MFE.tool;
    if (T && T.k === 'pipe') {
      mfePipeFinish();
      return;
    }
    if (T) return;
    const h = mf3Pick(ev);
    const e = mfeNode();
    if (h && pid(h.addr) && e) mfeSelect(mpGroup(mfCfg(e), pid(h.addr)));
  });
  cv.addEventListener(
    'wheel',
    ev => {
      ev.preventDefault();
      mf3Zoom(ev);
      mfeDraw();
    },
    { passive: false }
  );
  if (!mfeKeysOn) {
    mfeKeysOn = true;
    document.addEventListener('keydown', mfeDocKey);
  }
}
let mfeKeysOn = false;
/** The keys of the constructor from the whole page, not only from the canvas: while the 3D editor is open and the focus is not in a field (a button, the template list, the body). */
function mfeDocKey(ev) {
  if (ev.defaultPrevented) return;
  const dlg = document.getElementById('mepdlg');
  if (!dlg || dlg.hidden || MFMODE !== '3d' || !MF3.cv || !document.body.contains(MF3.cv)) return;
  const t = ev.target || {};
  if (/INPUT|SELECT|TEXTAREA/.test(t.tagName || '') || t.isContentEditable) return;
  if (t.tagName === 'BUTTON' && (ev.key === 'Enter' || ev.key === ' ')) return; // the button takes it
  mfeKey(ev);
}
/** Keys of the view: a digit opens the numeric field when a command waits for a number; X / Y / Z lock the axis; R, Tab, Delete, Enter, Backspace. */
function mfeKey(ev) {
  if (/INPUT|SELECT|TEXTAREA/.test((ev.target || {}).tagName || '')) return;
  const T = MFE.tool;
  const k = ev.key;
  if (ev.ctrlKey || ev.metaKey) {
    if (/^[zяZЯ]$/.test(k)) {
      ev.preventDefault();
      mfeCmd(ev.shiftKey ? 'redo' : 'undo');
    } else if (/^[yнYН]$/.test(k)) {
      ev.preventDefault();
      mfeCmd('redo');
    } else if (/^[aфAФ]$/.test(k)) {
      ev.preventDefault();
      mfeCmd('all');
    }
    return;
  }
  if (/^[0-9.,\-]$/.test(k) && mfeWantsNumber()) {
    ev.preventDefault();
    mfeDynOpen(k);
    return;
  }
  if (T && T.k === 'ins') {
    if (k === 'Tab') {
      ev.preventDefault();
      mfeCmd('tab');
    } else if (/^[rRкК]$/.test(k)) mfeCmd('rot90');
    return;
  }
  if (T && (T.k === 'move' || T.k === 'copy' || T.k === 'pipe') && /^[xXчЧyYнНzZяЯ]$/.test(k)) {
    const m = { x: 'x', ч: 'x', y: 'y', н: 'y', z: 'z', я: 'z' }[k.toLowerCase()];
    MFE.lock = MFE.lock === m ? null : m;
    mfeHint(`${HINT[T.k === 'pipe' ? 'pipe' : 'moveT']} Ось: ${MFE.lock ? MFE.lock.toUpperCase() : 'по курсору'}.`);
    return;
  }
  if (T && T.k === 'pipe') {
    if (k === 'Enter') {
      ev.preventDefault();
      mfePipeFinish();
    } else if (k === 'Backspace') {
      ev.preventDefault();
      T.pts.pop();
      mfeDraw();
    }
    return;
  }
  if (k === 'Delete' || k === 'Backspace') {
    // while a command is active the keys belong to it (Backspace edits a typed number), they do not delete the parts
    if (MFE.sel.length && !T) {
      ev.preventDefault();
      mfeCmd('del');
    }
  } else if (/^[rRкК]$/.test(k) && MFE.sel.length) {
    ev.preventDefault();
    mfeRotate('y', ev.shiftKey ? -90 : 90);
  }
}
/** Opens the 3D constructor on the node id (the mode and the node of the collector tab); the caller opens the window (openMEP('coll')). */
export function mfeOpen3D(id) {
  MFMODE = '3d';
  manifoldState.MFNODE = id;
}
/** The collector tab of the window: for the node being edited the scheme or the 3D constructor; a node of the old format is moved to parts when the tab opens. */
export function renderCollTab(el) {
  const nodes = mfNodes();
  if (!manifoldState.MFNODE || !nodes.includes(byId(manifoldState.MFNODE)))
    manifoldState.MFNODE = nodes[0] ? nodes[0].id : null;
  const e = manifoldState.MFNODE != null ? byId(manifoldState.MFNODE) : null;
  if (e && mfMigrate(e)) {
    changed();
    log('Узел переведён на детали: вид, состав и порты те же, теперь его можно собирать вручную');
  }
  if (e && MFMODE === '3d') {
    mfeRender(el, e);
    return;
  }
  mfSchemeTab(el);
  if (nodes.length) {
    el.insertAdjacentHTML('afterbegin', `<div class="mfx-top">${mfModeBar()}</div>`);
    el.querySelectorAll('[data-mfmode]').forEach(
      b =>
        (b.onclick = () => {
          MFMODE = b.dataset.mfmode;
          manifoldState.render();
        })
    );
  }
}
void clamp;
void v3dot;
void mpLinkOf;
void pushUndo;
void near;
void mfeFitCab;
