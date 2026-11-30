import { computeType } from '../building/walls/wall-types.js';
import { byId, locOffT } from '../building/walls/walls.js';
import { commandsState, deliverPoint, getBase, mkDevice, mkWall, wantsPoint } from '../commands/commands.js';
import { prev3, ray3 } from '../commands/element-commands.js';
import { cur, dirty } from '../view2d/render.js';
import { disposeObj } from './build.js';
import { cutAbove } from './cutaway.js';
import { V3, meshGroup, req3 } from './scene.js';
import { S, modes, osTypes, visible } from '../../core/document.js';
import { entDist, keyPts } from '../../core/entity-geometry.js';
import { $ } from '../../core/env.js';
import { P, dist, fmt, nrm, sub } from '../../core/geom.js';
import { MB } from '../../core/mesh.js';
import { updateProps } from '../../ui/properties.js';

/**
 * view3d/placing.js
 *
 * Drawing and placing in 3D: points from surfaces or the work plane.
 */













/* ---------- drawing & placing in 3D — any command takes points from surfaces or the work plane ---------- */
export const W3 = { z: 0, lastZ: 0, mk: null, gh: null };
function wpZ() {
  return W3.z;
}
/** Screen-space snapping on the real 3D geometry: edge endpoints, midpoints, points on edges, axis inference. */
const SNAP3N = {
  end: 'Конечная точка',
  mid: 'Середина',
  edge: 'На ребре',
  key: 'Точка объекта',
  axisX: 'По оси X',
  axisY: 'По оси Y',
  axisZ: 'По вертикали Z',
  face: 'На поверхности',
  plane: 'Рабочая плоскость'
};
function snap3(hits, mx, my, rect, ray) {
  const cam = V3.cam;
  const proj = v => {
    const q = v.clone().project(cam);
    return { x: ((q.x + 1) / 2) * rect.width, y: ((1 - q.y) / 2) * rect.height, z: q.z };
  };
  const objs = [];
  for (const h of hits) {
    let o = h.object;
    while (o && o.userData.id === undefined) o = o.parent;
    if (o && !objs.includes(o)) objs.push(o);
    if (objs.length >= 4) break;
  }
  let best = null;
  const consider = (p3, k, d, prio) => {
    if (!best || prio < best.prio || (prio === best.prio && d < best.d)) best = { p3, k, d, prio };
  };
  const A = new THREE.Vector3(),
    B = new THREE.Vector3(),
    M = new THREE.Vector3();
  let segs = 0;
  if (osTypes.end !== false || osTypes.mid || osTypes.near)
    for (const o of objs) {
      o.updateMatrixWorld(true);
      o.traverse(ch => {
        if (!ch.userData.edge || !ch.geometry || !ch.geometry.attributes || segs > 60000) return;
        const pa = ch.geometry.attributes.position;
        if (!pa) return;
        for (let i = 0; i + 1 < pa.count; i += 2) {
          segs++;
          A.fromBufferAttribute(pa, i).applyMatrix4(ch.matrixWorld);
          B.fromBufferAttribute(pa, i + 1).applyMatrix4(ch.matrixWorld);
          const sa = proj(A),
            sb = proj(B);
          if (sa.z > 1 || sb.z > 1) continue;
          const da = Math.hypot(sa.x - mx, sa.y - my),
            db = Math.hypot(sb.x - mx, sb.y - my);
          if (da < 14) consider(A.clone(), 'end', da, 0);
          if (db < 14) consider(B.clone(), 'end', db, 0);
          M.copy(A).add(B).multiplyScalar(0.5);
          const sm = proj(M),
            dm = Math.hypot(sm.x - mx, sm.y - my);
          if (dm < 12) consider(M.clone(), 'mid', dm, 1);
          const vx = sb.x - sa.x,
            vy = sb.y - sa.y,
            L2 = vx * vx + vy * vy;
          if (L2 < 1) continue;
          const t = Math.max(0, Math.min(1, ((mx - sa.x) * vx + (my - sa.y) * vy) / L2));
          const d = Math.hypot(sa.x + vx * t - mx, sa.y + vy * t - my);
          if (d < 8) {
            // exact point on the 3D edge closest to the view ray
            const q = closestOnSeg(A, B, ray);
            consider(q, 'edge', d, 3);
          }
        }
      });
    }
  // axis inference from the base point (SketchUp-like): red X, green Y, blue Z
  const base = getBase();
  if (base && W3.last && (!best || best.prio > 1)) {
    const b3 = new THREE.Vector3(base.x, base.y, W3.lastZ ?? W3.last.z ?? 0);
    const sb = proj(b3);
    for (const [k, ax] of [
      ['axisX', new THREE.Vector3(1, 0, 0)],
      ['axisY', new THREE.Vector3(0, 1, 0)],
      ['axisZ', new THREE.Vector3(0, 0, 1)]
    ]) {
      const s2 = proj(b3.clone().add(ax.clone().multiplyScalar(1000)));
      const vx = s2.x - sb.x,
        vy = s2.y - sb.y,
        L = Math.hypot(vx, vy);
      if (L < 1) continue;
      const d = Math.abs((mx - sb.x) * vy - (my - sb.y) * vx) / L;
      if (d < 9) {
        const q = closestOnLine(b3, ax, ray);
        if (q) consider(q, k, d, 2);
      }
    }
  }
  return best;
}
function closestOnLine(p0, dir, ray) {
  // closest point on the line p0 + t·dir to the ray o + s·d
  const o = ray.origin,
    d = ray.direction;
  const w = p0.clone().sub(o);
  const a = dir.dot(dir),
    b = dir.dot(d),
    c = d.dot(d),
    dd = dir.dot(w),
    e = d.dot(w);
  const den = a * c - b * b;
  if (Math.abs(den) < 1e-9) return null;
  const t = (b * e - c * dd) / den;
  return p0.clone().add(dir.clone().multiplyScalar(t));
}
function closestOnSeg(A, B, ray) {
  const dir = B.clone().sub(A);
  const L = dir.length();
  if (L < 1e-6) return A.clone();
  dir.multiplyScalar(1 / L);
  const q = closestOnLine(A, dir, ray);
  if (!q) return A.clone();
  const t = Math.max(0, Math.min(L, q.clone().sub(A).dot(dir)));
  return A.clone().add(dir.multiplyScalar(t));
}
function gen3Pick(ev) {
  const { rc, mx, my, rect } = ray3(ev);
  let p3 = null,
    hitE = null,
    nrmv = null;
  const hits = rc
    .intersectObjects(V3.root.children, true)
    .filter(h => !h.object.userData.edge && h.object.visible && !cutAbove(h));
  const okHits = [];
  for (const h of hits) {
    let o = h.object;
    while (o && o.userData.id === undefined) o = o.parent;
    const e = o ? byId(o.userData.id) : null;
    if (e && (e.type === 'wire' || e.type === 'dim' || e.type === 'text' || e.type === 'note')) continue;
    okHits.push(h);
    if (!p3) {
      p3 = h.point.clone();
      hitE = e;
      nrmv = h.face ? h.face.normal : null;
    }
  }
  let kind = p3 ? 'face' : 'plane';
  if (!p3) {
    const pl = new THREE.Plane(new THREE.Vector3(0, 0, 1), -wpZ());
    const t = new THREE.Vector3();
    if (rc.ray.intersectPlane(pl, t)) p3 = t;
    else return null;
  }
  let snap = null;
  if (modes.osnap) {
    const s3 = snap3(okHits, mx, my, rect, rc.ray);
    if (s3) {
      p3 = s3.p3;
      kind = s3.k;
      snap = { p: P(p3.x, p3.y), k: s3.k === 'end' || s3.k === 'mid' ? s3.k : 'near' };
    }
  }
  let p = P(p3.x, p3.y);
  if (modes.osnap && !snap) {
    // insertion / key points of the elements (sockets, fixtures…) at the hit height
    const dCam = V3.cam.position.distanceTo(p3);
    const tolW = Math.max(60, dCam * 0.03);
    let best = null,
      bd = 14;
    for (const e of S.ents) {
      if (!visible(e) || e.type === 'dim' || e.type === 'text') continue;
      if (entDist(e, p) > tolW) continue;
      for (const kp of keyPts(e)) {
        if (!osTypes[kp.k] && kp.k !== 'end') continue;
        const v = new THREE.Vector3(kp.p.x, kp.p.y, p3.z).project(V3.cam);
        const sx = ((v.x + 1) / 2) * rect.width,
          sy = ((1 - v.y) / 2) * rect.height;
        const d = Math.hypot(sx - mx, sy - my);
        if (d < bd) {
          bd = d;
          best = { p: kp.p, k: kp.k };
        }
      }
    }
    if (best) {
      p = best.p;
      snap = best;
      kind = 'key';
    }
  }
  const base = getBase();
  if (!snap && base && modes.ortho) {
    const d = sub(p, base);
    p = Math.abs(d.x) >= Math.abs(d.y) ? P(p.x, base.y) : P(base.x, p.y);
  }
  return { p, z: p3.z, hitE, snap, n: nrmv, kind, mx, my };
}
function mark3(r) {
  if (!V3.inited) return;
  if (!W3.mk) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(
      new THREE.OctahedronGeometry(1, 0),
      new THREE.MeshBasicMaterial({ color: 0xf0b44c, depthTest: false, transparent: true })
    );
    m.renderOrder = 1000;
    g.add(m);
    W3.mk = g;
    V3.scene.add(g);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 3));
    W3.guide = new THREE.Line(
      lg,
      new THREE.LineBasicMaterial({ color: 0xf0b44c, depthTest: false, transparent: true })
    );
    W3.guide.renderOrder = 999;
    W3.guide.frustumCulled = false;
    V3.scene.add(W3.guide);
  }
  W3.mk.visible = !!r;
  const lab = snapLabel();
  if (!r) {
    if (W3.guide) W3.guide.visible = false;
    if (lab) lab.hidden = true;
    return;
  }
  const s = Math.max(25, V3.cam.position.distanceTo(new THREE.Vector3(r.p.x, r.p.y, r.z)) * 0.008);
  W3.mk.position.set(r.p.x, r.p.y, r.z);
  W3.mk.scale.setScalar(s * (r.kind === 'end' || r.kind === 'mid' ? 1.3 : 1));
  const COL = {
    end: 0xf0b44c,
    mid: 0x7fd6a5,
    edge: 0xf08c4c,
    axisX: 0xe8584f,
    axisY: 0x5fc46a,
    axisZ: 0x4a8ef0,
    key: 0xf0b44c
  };
  const mc = W3.mk.children[0].material.color;
  if (mc && mc.set) mc.set(COL[r.kind] || 0x8db6ff);
  // guide line from the base point and the label at the cursor
  const base = getBase();
  let txt = SNAP3N[r.kind] || '';
  if (base && W3.last) {
    const z0 = W3.lastZ ?? W3.last.z ?? 0;
    const pa = W3.guide.geometry.attributes.position;
    pa.setXYZ(0, base.x, base.y, z0);
    pa.setXYZ(1, r.p.x, r.p.y, r.z);
    pa.needsUpdate = true;
    W3.guide.material.color.set(COL[r.kind] || 0x9aa1a9);
    W3.guide.visible = true;
    const L = Math.hypot(r.p.x - base.x, r.p.y - base.y, r.z - z0);
    txt += ` · ${fmt(Math.round(L))} мм`;
  } else W3.guide.visible = false;
  if (lab) {
    lab.hidden = false;
    lab.textContent = `${txt}${txt ? ' · ' : ''}Z ${fmt(Math.round(r.z))}`;
    lab.style.left = r.mx + 16 + 'px';
    lab.style.top = r.my + 14 + 'px';
  }
}
function snapLabel() {
  if (!V3.host) return null;
  let l = V3.host.querySelector('#snap3');
  if (!l) {
    l = document.createElement('div');
    l.id = 'snap3';
    l.style.cssText =
      'position:absolute;z-index:6;pointer-events:none;font:11px "IBM Plex Sans",sans-serif;background:rgba(27,31,37,.88);color:#f0d9a8;border:1px solid #5a4a2a;border-radius:4px;padding:2px 6px;white-space:nowrap';
    V3.host.appendChild(l);
  }
  return l;
}
function ghost3(r) {
  if (!V3.inited) return;
  if (W3.gh) {
    V3.scene.remove(W3.gh);
    disposeObj(W3.gh);
    W3.gh = null;
  }
  const base = getBase();
  if (!r || !base) {
    prev3(null);
    return;
  }
  const z0 = W3.lastZ;
  prev3(
    [
      [base.x, base.y, z0],
      [r.p.x, r.p.y, commandsState.cmd && commandsState.cmd.name === 'wall' ? z0 : r.z]
    ],
    '#f0b44c'
  );
  if (commandsState.cmd && commandsState.cmd.name === 'wall' && dist(base, r.p) > 10) {
    const t = S.wtypes.find(x => x.id === S.curWt) || S.wtypes[0];
    const th = computeType(t).total,
      h = mkWall.h || 2700;
    const u = nrm(sub(r.p, base)),
      n = P(-u.y, u.x);
    const off = locOffT(t, mkWall.loc || 'c');
    const mb = MB((x, y, z) => [base.x + u.x * x + n.x * (y - off), base.y + u.y * x + n.y * (y - off), z]);
    mb.box(0, -th / 2, 0, dist(base, r.p), th / 2, h, '#9cc6ff', 0.35);
    W3.gh = meshGroup(mb.meshes(), {});
    V3.scene.add(W3.gh);
  }
  req3();
}
export function clear3pick() {
  mark3(null);
  if (W3.gh) {
    V3.scene.remove(W3.gh);
    disposeObj(W3.gh);
    W3.gh = null;
  }
  prev3(null);
}
export function gen3Move(ev) {
  const r = gen3Pick(ev);
  if (!r) return;
  cur.r = { p: r.p, snap: r.snap ? { p: r.snap.p, k: r.snap.k } : null };
  mark3(r);
  ghost3(r);
  dirty();
  const c = $('#coords');
  if (c) c.textContent = `X ${fmt(r.p.x)}  Y ${fmt(r.p.y)}  Z ${fmt(Math.round(r.z))}`;
}
export function gen3Click(ev) {
  const r = gen3Pick(ev);
  if (!r) return;
  W3.last = { p: r.p, z: r.z, t: Date.now() };
  mkDevice.z3 =
    commandsState.cmd && /^dev_/.test(commandsState.cmd.name) && r.hitE && r.hitE.type === 'wall'
      ? Math.round(r.z / 10) * 10
      : null;
  W3.lastZ =
    commandsState.cmd && commandsState.cmd.name === 'wall' ? (r.hitE && r.hitE.type === 'slab' ? r.z : wpZ()) : r.z;
  deliverPoint(r.p);
  mkDevice.z3 = null;
  updateProps();
  if (!wantsPoint()) clear3pick();
  else gen3Move(ev);
}

export function clearMarks3() {
  if (V3.pm) {
    V3.scene.remove(V3.pm);
    V3.pm = null;
  }
}

