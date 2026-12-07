/**
 * blocks/furniture/mini3d
 *
 * Small WebGL viewer for furniture constructors (kitchen, case furniture): orbit, zoom, pan, picking,
 * translucent walls behind the runs, a floor grid and a selection box. The constructor supplies an adapter:
 *   meshes(e)      → MB meshes of the product
 *   runs(e)        → [{ a, u, n, L }] wall runs (drawn as translucent walls)
 *   sig(e)         → string that changes when the model has to be rebuilt
 *   selBox(e, sel) → 8 corner points [x, y, z] of the selected part, or null
 *   pick(e, hp)    → id of the part under the 3D point hp, or null
 *   getE(), getSel(), onPick(id)
 */
import { S } from '../../core/document.js';
import { add, clamp, mul } from '../../core/geom.js';
import { mf3GL, mf3Normals } from '../plumbing/index.js';
import { smoothNormals } from '../view3d/index.js';

export function mini3D(A) {
  const V = {
    gl: null,
    cv: null,
    meshes: [],
    lines: null,
    yaw: -2.3,
    pitch: 0.42,
    dist: 0,
    tgt: [0, 0, 1000],
    key: '',
    id: null,
    mode: '3d',
    bb: null
  };
  const m4mul = (a, b) => {
    const r = new Array(16).fill(0);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) r[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k];
    return r;
  };
  const m4look = (e, t) => {
    const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
      n3 = a => {
        const l = Math.hypot(...a) || 1;
        return a.map(v => v / l);
      },
      cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      d3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const z = n3(sub3(e, t)),
      x = n3(cr([0, 0, 1], z)),
      y = cr(z, x);
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -d3(x, e), -d3(y, e), -d3(z, e), 1];
  };
  const m4persp = (f, a, n, fa) => {
    const t = 1 / Math.tan(f / 2);
    return [t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (fa + n) / (n - fa), -1, 0, 0, (2 * fa * n) / (n - fa), 0];
  };
  const eyeOf = () => {
    const cp = Math.cos(V.pitch);
    return [
      V.tgt[0] + V.dist * cp * Math.cos(V.yaw),
      V.tgt[1] + V.dist * cp * Math.sin(V.yaw),
      V.tgt[2] + V.dist * Math.sin(V.pitch)
    ];
  };
  const init = cv => {
    if (V.cv === cv && V.gl) return;
    V.cv = cv;
    V.gl = mf3GL(cv);
    if (!V.gl) return;
    let drag = null;
    // fingers on a touch screen: one — orbit, two — pinch zoom (the page and the window do not scroll: touch-action none)
    const fingers = new Map();
    const span = () => {
      const [a, b] = [...fingers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y) || 1;
    };
    let pinch = 0;
    cv.addEventListener('contextmenu', ev => ev.preventDefault());
    cv.addEventListener('pointerdown', ev => {
      if (ev.pointerType === 'touch') {
        fingers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
        if (fingers.size === 2) pinch = span();
      }
      drag = { x: ev.clientX, y: ev.clientY, b: ev.button, sh: ev.shiftKey, moved: 0 };
      cv.setPointerCapture(ev.pointerId);
    });
    cv.addEventListener('pointermove', ev => {
      if (fingers.has(ev.pointerId)) {
        fingers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
        if (fingers.size >= 2) {
          const sp = span();
          V.dist = clamp((V.dist * pinch) / sp, 600, 40000);
          pinch = sp;
          if (drag) drag.moved = 99;
          drag && ((drag.x = ev.clientX), (drag.y = ev.clientY));
          V.draw();
          return;
        }
      }
      if (!drag) return;
      const dx = ev.clientX - drag.x,
        dy = ev.clientY - drag.y;
      drag.x = ev.clientX;
      drag.y = ev.clientY;
      drag.moved += Math.abs(dx) + Math.abs(dy);
      if (drag.b === 2 || drag.b === 1 || drag.sh) {
        const f = V.dist * 0.0011;
        const rx = -Math.sin(V.yaw),
          ry = Math.cos(V.yaw);
        V.tgt[0] -= rx * dx * f;
        V.tgt[1] -= ry * dx * f;
        V.tgt[2] += dy * f;
      } else {
        V.yaw -= dx * 0.008;
        V.pitch = clamp(V.pitch + dy * 0.006, -0.15, 1.45);
      }
      V.draw();
    });
    const lift = ev => {
      fingers.delete(ev.pointerId);
    };
    cv.addEventListener('pointercancel', ev => {
      lift(ev);
      drag = null;
    });
    cv.addEventListener('pointerup', ev => {
      const multi = fingers.size > 1;
      lift(ev);
      const d = drag;
      drag = fingers.size ? { x: ev.clientX, y: ev.clientY, b: 0, sh: false, moved: 99 } : null;
      if (d && !multi && d.moved < 5 && d.b === 0) A.onPick(pickAt(ev));
    });
    cv.addEventListener(
      'wheel',
      ev => {
        ev.preventDefault();
        V.dist = clamp(V.dist * Math.exp(ev.deltaY * 0.0012), 600, 40000);
        V.draw();
      },
      { passive: false }
    );
  };
  const build = e => {
    const R = V.gl;
    if (!R) return;
    const gl = R.gl;
    for (const m of V.meshes) {
      gl.deleteBuffer(m.bp);
      gl.deleteBuffer(m.bn);
    }
    V.meshes = [];
    const mn = [1e9, 1e9, 1e9],
      mx = [-1e9, -1e9, -1e9];
    for (const m of A.meshes(e)) {
      const nrmA = m.smooth ? smoothNormals(m.pos) : mf3Normals(m.pos);
      const bp = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, bp);
      gl.bufferData(gl.ARRAY_BUFFER, m.pos, gl.STATIC_DRAW);
      const bn = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, bn);
      gl.bufferData(gl.ARRAY_BUFFER, nrmA, gl.STATIC_DRAW);
      for (let i = 0; i < m.pos.length; i += 3)
        for (let j = 0; j < 3; j++) {
          const v = m.pos[i + j];
          if (v < mn[j]) mn[j] = v;
          if (v > mx[j]) mx[j] = v;
        }
      V.meshes.push({
        pos: m.pos,
        bp,
        bn,
        n: m.pos.length / 3,
        col: Array.from(m.color).map(v => Math.min(1, v * 1.16 + 0.03)),
        op: m.op
      });
    }
    if (mn[0] > mx[0]) {
      mn.splice(0, 3, 0, 0, 0);
      mx.splice(0, 3, 1000, 1000, 1000);
    }
    const runs = A.runs(e);
    const H = S.ceil || 2700,
      wq = [],
      fl = [];
    for (const r of runs) {
      const a = r.a,
        b = add(r.a, mul(r.u, r.L));
      const o = mul(r.n, -2);
      const P0 = add(a, o),
        P1 = add(b, o);
      wq.push(P0.x, P0.y, 0, P1.x, P1.y, 0, P1.x, P1.y, H, P0.x, P0.y, 0, P1.x, P1.y, H, P0.x, P0.y, H);
    }
    const pad = 900;
    const x0 = mn[0] - pad,
      x1 = mx[0] + pad,
      y0 = mn[1] - pad,
      y1 = mx[1] + pad;
    for (let x = Math.floor(x0 / 100) * 100; x <= x1; x += 100) fl.push(x, y0, 0.5, x, y1, 0.5);
    for (let y = Math.floor(y0 / 100) * 100; y <= y1; y += 100) fl.push(x0, y, 0.5, x1, y, 0.5);
    const mk = a => {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STATIC_DRAW);
      return { b, n: a.length / 3 };
    };
    if (V.lines) for (const k in V.lines) V.lines[k] && gl.deleteBuffer(V.lines[k].b);
    V.lines = { wall: wq.length ? mk(wq) : null, grid: mk(fl), sel: null };
    V.bb = { mn, mx };
    if (V.id !== e.id || !V.dist) {
      V.id = e.id;
      V.tgt = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, Math.min(1100, (mn[2] + mx[2]) / 2)];
      V.dist = Math.max(2500, Math.hypot(mx[0] - mn[0], mx[1] - mn[1], (mx[2] - mn[2]) * 0.8) * (A.fit || 1.25));
      let nx = 0,
        ny = 0;
      for (const r of runs) {
        nx += r.n.x;
        ny += r.n.y;
      }
      if (Math.hypot(nx, ny) > 0.1) V.yaw = Math.atan2(ny, nx) + 0.55;
    }
    V.key = A.sig(e);
  };
  const selBox = e => {
    const R = V.gl;
    if (!R) return;
    const gl = R.gl;
    if (V.lines && V.lines.sel) {
      gl.deleteBuffer(V.lines.sel.b);
      V.lines.sel = null;
    }
    const P8 = A.selBox(e, A.getSel());
    if (!P8) return;
    const E_ = [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
      [4, 5],
      [5, 6],
      [6, 7],
      [7, 4],
      [0, 4],
      [1, 5],
      [2, 6],
      [3, 7]
    ];
    const a = [];
    for (const [i, j] of E_) a.push(...P8[i], ...P8[j]);
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STATIC_DRAW);
    V.lines.sel = { b, n: a.length / 3 };
  };
  V.draw = () => {
    const R = V.gl,
      cv = V.cv;
    if (!R || !cv || cv.hidden) return;
    const gl = R.gl,
      L = R.L;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(100, cv.clientWidth | 0),
      h = Math.max(100, cv.clientHeight | 0);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    gl.viewport(0, 0, cv.width, cv.height);
    const eye = eyeOf();
    const M = m4mul(m4persp(0.75, cv.width / cv.height, 30, 80000), m4look(eye, V.tgt));
    gl.useProgram(R.pr);
    gl.uniformMatrix4fv(L.M, false, new Float32Array(M));
    gl.uniform3fv(L.eye, eye);
    gl.clearColor(0.93, 0.92, 0.9, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    const draw = m => {
      gl.uniform1f(L.flat, 0);
      gl.uniform3fv(L.col, m.col);
      gl.uniform1f(L.op, m.op);
      gl.bindBuffer(gl.ARRAY_BUFFER, m.bp);
      gl.enableVertexAttribArray(L.p);
      gl.vertexAttribPointer(L.p, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, m.bn);
      gl.enableVertexAttribArray(L.n);
      gl.vertexAttribPointer(L.n, 3, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, m.n);
    };
    const flat = (o, col, op, mode) => {
      if (!o) return;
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
    for (const m of V.meshes) if (m.op >= 1) draw(m);
    if (V.lines) {
      gl.disable(gl.DEPTH_TEST);
      flat(V.lines.sel, [0.88, 0.45, 0.1], 1, gl.LINES);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(false);
      flat(V.lines.grid, [0.62, 0.6, 0.56], 0.35, gl.LINES);
      flat(V.lines.wall, [0.8, 0.78, 0.74], 0.35, gl.TRIANGLES);
    }
    for (const m of V.meshes) if (m.op < 1) draw(m);
    gl.depthMask(true);
  };
  const rayOf = ev => {
    const cv = V.cv,
      r = cv.getBoundingClientRect();
    const nx = ((ev.clientX - r.left) / r.width) * 2 - 1,
      ny = 1 - ((ev.clientY - r.top) / r.height) * 2;
    const eye = eyeOf();
    const f = [V.tgt[0] - eye[0], V.tgt[1] - eye[1], V.tgt[2] - eye[2]];
    const fl = Math.hypot(...f);
    f[0] /= fl;
    f[1] /= fl;
    f[2] /= fl;
    let rt = [f[1], -f[0], 0];
    const rl = Math.hypot(...rt) || 1;
    rt = rt.map(v => v / rl);
    const up = [rt[1] * f[2] - rt[2] * f[1], rt[2] * f[0] - rt[0] * f[2], rt[0] * f[1] - rt[1] * f[0]];
    const th = Math.tan(0.375),
      a = r.width / r.height;
    const d = [0, 1, 2].map(i => f[i] + rt[i] * nx * th * a + up[i] * ny * th);
    const dl = Math.hypot(...d);
    return { o: eye, d: d.map(v => v / dl) };
  };
  const pickAt = ev => {
    const e = A.getE();
    if (!e) return null;
    const { o, d } = rayOf(ev);
    let best = Infinity;
    for (const m of V.meshes) {
      if (m.op < 0.5) continue;
      const p = m.pos;
      for (let i = 0; i < p.length; i += 9) {
        const e1 = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]],
          e2 = [p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]];
        const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
        const a = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
        if (Math.abs(a) < 1e-9) continue;
        const f = 1 / a;
        const s = [o[0] - p[i], o[1] - p[i + 1], o[2] - p[i + 2]];
        const u = f * (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]);
        if (u < 0 || u > 1) continue;
        const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
        const v = f * (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]);
        if (v < 0 || u + v > 1) continue;
        const t = f * (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]);
        if (t > 1 && t < best) best = t;
      }
    }
    if (!isFinite(best)) return null;
    return A.pick(e, [o[0] + d[0] * best, o[1] + d[1] * best, o[2] + d[2] * best]);
  };
  /** Draws product e in canvas cv; returns false when WebGL is unavailable. */
  V.show = (cv, e) => {
    init(cv);
    if (!V.gl) return false;
    if (e && (V.key !== A.sig(e) || V.id !== e.id)) build(e);
    if (e) selBox(e);
    V.draw();
    return true;
  };
  return V;
}
