import { applySel3D } from './build.js';
import { V3, req3 } from './scene.js';
import { S, documentState, uiHooks } from '../../core/document.js';
import { $ } from '../../core/env.js';

/**
 * blocks/view3d/flow-fx
 *
 * Подсветка пути и анимация течения в 3D (и в AR, где корень модели лежит в калиброванной группе): путь выделенной трубы или
 * провода (`FlowPath` блока routing, берётся через `uiHooks.flowPathOf`) рисуется поверх сцены цветной трассой, остальные
 * объекты приглушаются (через applySel3D), по трассе бегут стрелки по ходу потока, у приёмников — подписи (название,
 * мощность, автомат). Анимация выключается кнопкой «Течение» / командой ТЕЧЕНИЕ (путь и подсветка остаются).
 *
 * Объекты эффекта лежат в группе `V3.root` с пометкой `userData.fx` — выбор лучом их пропускает.
 */





/** State of the effect: `anim` — arrows move; `path` — the path on show; `external` — somebody else calls `flowFxTick` (AR). */
export const flowFxState = {
  anim: true,
  path: null,
  group: null,
  markers: [],
  t: 0,
  loop: 0,
  external: false,
  keep: null,
  // overview: with nothing selected the arrows run on every network of the model (AR turns it on); allKey — what is built
  overview: false,
  allKey: '',
  // how many networks the project has (overview, visible or not); -1 — not counted yet
  nets: -1,
  labels: []
};

/** True when the object of the element `id` must be dimmed because a path is on show and the element is not on it. */
function flowFxDims(id) {
  const P = flowFxState.path;
  if (!P) return false;
  return !(P.ids.includes(id) || (P.touch || []).includes(id));
}
/** Adds a prism (a thick segment a–b of radius r) to the position / index arrays of a mesh. */
function prism(pos, idx, a, b, r) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const L = Math.hypot(d[0], d[1], d[2]);
  if (L < 1) return;
  const u = d.map(x => x / L);
  const h = Math.abs(u[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  let n1 = [u[1] * h[2] - u[2] * h[1], u[2] * h[0] - u[0] * h[2], u[0] * h[1] - u[1] * h[0]];
  const l1 = Math.hypot(...n1);
  n1 = n1.map(x => x / l1);
  const n2 = [u[1] * n1[2] - u[2] * n1[1], u[2] * n1[0] - u[0] * n1[2], u[0] * n1[1] - u[1] * n1[0]];
  const base = pos.length / 3;
  for (const P of [a, b])
    for (let i = 0; i < 6; i++) {
      const t = (i / 6) * Math.PI * 2,
        c = Math.cos(t) * r,
        s = Math.sin(t) * r;
      pos.push(P[0] + n1[0] * c + n2[0] * s, P[1] + n1[1] * c + n2[1] * s, P[2] + n1[2] * c + n2[2] * s);
    }
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    idx.push(base + i, base + j, base + 6 + i, base + j, base + 6 + j, base + 6 + i);
  }
}
/** Text label sprite (two lines) at the point p of the model (mm). */
function labelSprite(p, l1, l2, col) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(20,22,26,.86)';
  x.strokeStyle = col;
  x.lineWidth = 6;
  x.beginPath();
  x.rect(4, 4, 504, 120);
  x.fill();
  x.stroke();
  x.fillStyle = '#fff';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const fit = (t, sz, y, w) => {
    x.font = `700 ${sz}px system-ui, sans-serif`;
    while (x.measureText(t).width > w && sz > 14) x.font = `700 ${--sz}px system-ui, sans-serif`;
    x.fillText(t, 256, y);
  };
  fit(l1, 38, l2 ? 44 : 64, 480);
  if (l2) {
    x.fillStyle = col;
    fit(l2, 34, 90, 480);
  }
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true })
  );
  sp.center.set(0.5, 0);
  sp.scale.set(900, 225, 1);
  sp.position.set(p[0], p[1], p[2] + 120);
  sp.renderOrder = 12;
  sp.userData.fx = true;
  sp.userData.size = [900, 225];
  flowFxState.labels.push(sp);
  return sp;
}
/** Removes the effect objects (geometry, materials, label textures) from the scene. */
function flowFxDispose() {
  const g = flowFxState.group;
  if (g) {
    if (g.parent) g.parent.remove(g);
    // the arrows of a path share one cone geometry and two materials: each is released once
    const geos = new Set(),
      mats = new Set();
    g.traverse(o => {
      if (o.geometry) geos.add(o.geometry);
      if (o.material) mats.add(o.material);
    });
    geos.forEach(x => x.dispose());
    mats.forEach(m => {
      if (m.map) m.map.dispose();
      m.dispose();
    });
  }
  flowFxState.group = null;
  flowFxState.markers = [];
  flowFxState.labels = [];
}
/** Builds the effect group of a path: the traced line, the arrows, the labels of the sources and the sinks. */
function flowFxBuild(P, lite) {
  const g = new THREE.Group();
  g.userData.fx = true;
  const col = new THREE.Color(P.col || '#4a8ef0');
  const lum = new THREE.Color().copy(col).lerp(new THREE.Color(0xffffff), 0.25);
  const pos = [],
    idx = [];
  const r = (P.kind === 'power' ? 14 : 20) * (lite ? 0.6 : 1);
  for (const run of P.runs) for (let i = 0; i + 1 < run.pts.length; i++) prism(pos, idx, run.pts[i], run.pts[i + 1], r);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const line = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({
      color: lum,
      transparent: true,
      opacity: lite ? 0.45 : 0.8,
      depthTest: false,
      side: THREE.DoubleSide
    })
  );
  line.renderOrder = 8;
  line.userData.fx = true;
  g.add(line);
  // arrows along the flow
  const total = P.runs.reduce((s, x) => s + (x.known ? x.len || 0 : 0), 0);
  let allLen = 0;
  for (const run of P.runs) {
    run.cum = [0];
    for (let i = 1; i < run.pts.length; i++)
      run.cum.push(run.cum[i - 1] + Math.hypot(...run.pts[i].map((v, k) => v - run.pts[i - 1][k])));
    run.len = run.cum[run.cum.length - 1];
    allLen += run.known ? run.len : 0;
  }
  void total;
  const space = Math.max(lite ? 800 : 450, allLen / (lite ? 60 : 320));
  const ah = (P.kind === 'power' ? 90 : 120) * (lite ? 0.75 : 1);
  const speed = P.kind === 'power' ? 900 : 500;
  const cone = new THREE.ConeGeometry(ah * 0.34, ah, 8);
  const amat = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, opacity: 0.95 });
  const outl = new THREE.MeshBasicMaterial({ color: col, depthTest: false, transparent: true, opacity: 0.95 });
  P.runs.forEach((run, ri) => {
    if (!run.known || run.len < 60) return;
    const n = Math.max(1, Math.round(run.len / space));
    for (let k = 0; k < n; k++) {
      const m = new THREE.Mesh(cone, k % 2 ? amat : outl);
      m.userData.fx = true;
      m.userData.shared = true;
      m.renderOrder = 10;
      m.frustumCulled = false;
      flowFxState.markers.push({ m, run, speed, off: (k / n) * run.len, n, ah });
      g.add(m);
    }
  });
  if (lite) return g;
  // a line with no source: the label says so (the arrows are not drawn, the direction is unknown)
  if (P.noSource && P.noSourceText && P.runs.length) {
    const r0 = P.runs[0];
    g.add(labelSprite(r0.pts[0], P.noSourceText, '', '#ff9f0a'));
  }
  // labels
  const lab = (arr, pre, c, max) => {
    for (const s of arr.slice(0, max)) g.add(labelSprite(s.p, (pre ? pre + ' ' : '') + s.name, s.note || '', c));
  };
  lab(P.sinks, '', P.kind === 'sewer' ? '#c9a27a' : '#6ee7a3', 40);
  lab(P.sources, P.kind === 'sewer' ? 'Из:' : 'От:', '#ffd166', 6);
  return g;
}
/** Puts the arrows in place for the time t (seconds): along the runs by the speed of the flow, still when the animation is off. */
export function flowFxTick(now, cam) {
  const F = flowFxState;
  if (!F.group) return;
  const t = F.anim ? now / 1000 : 0;
  F.t = t;
  const up = new THREE.Vector3(0, 1, 0),
    dv = new THREE.Vector3();
  for (const k of F.markers) {
    const run = k.run;
    let s = (k.off + t * k.speed) % run.len;
    if (s < 0) s += run.len;
    let i = 1;
    while (i < run.cum.length - 1 && run.cum[i] < s) i++;
    const a = run.pts[i - 1],
      b = run.pts[i],
      L = run.cum[i] - run.cum[i - 1] || 1,
      f = (s - run.cum[i - 1]) / L;
    k.m.position.set(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f);
    dv.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    k.m.quaternion.setFromUnitVectors(up, dv);
  }
  flowFxScale(cam);
}
/** Fraction of the view height an arrow / a label takes on the screen, and how far it may differ from its drawn size. */
const FX_ARROW = 0.03,
  FX_LABEL = 0.055,
  FX_MIN = 0.35,
  FX_MAX = 3;
/**
 * Keeps the arrows and the labels at a steady size on the screen: scaled by the distance to the camera (the base size
 * is the drawn one, the factor stays within FX_MIN…FX_MAX). `cam` — the camera of the view (AR passes its own, the 3D window uses its own).
 */
function flowFxScale(cam) {
  const F = flowFxState;
  cam = cam || V3.cam;
  if (!F.group || !cam || typeof THREE === 'undefined' || !V3.root) return;
  V3.root.updateMatrixWorld();
  const inv = new THREE.Matrix4().copy(V3.root.matrixWorld).invert();
  const c = new THREE.Vector3();
  cam.getWorldPosition(c);
  c.applyMatrix4(inv);
  // the camera is taken into the model units (in AR the model sits in a 0.001 scaled group), distances come out in them
  const k = 2 * Math.tan(((cam.fov || 45) * Math.PI) / 360);
  const f = (d, share, base) => Math.max(FX_MIN, Math.min(FX_MAX, (d * k * share) / base));
  for (const m of F.markers) m.m.scale.setScalar(f(m.m.position.distanceTo(c), FX_ARROW, m.ah));
  for (const sp of F.labels) {
    const z = f(sp.position.distanceTo(c), FX_LABEL, sp.userData.size[1]);
    sp.scale.set(sp.userData.size[0] * z, sp.userData.size[1] * z, 1);
  }
}
uiHooks.flowFxScale = () => flowFxScale();
/** Internal frame loop of the 3D window while the arrows move (AR runs its own frames and calls flowFxTick). */
function flowFxLoop() {
  const F = flowFxState;
  F.loop = 0;
  if (!F.group || !F.anim || F.external) return;
  flowFxTick(performance.now());
  req3();
  F.loop = requestAnimationFrame(flowFxLoop);
}
/** Shows the path (null — hides it): the line, arrows and labels over the scene, the rest of the model dimmed. */
export function flowFxShow(P) {
  const F = flowFxState;
  if (F.path === P && !F.allKey) return;
  flowFxDispose();
  F.allKey = '';
  F.path = P || null;
  if (P && typeof THREE !== 'undefined' && V3.inited) {
    F.group = flowFxBuild(P);
    V3.root.add(F.group);
    flowFxTick(performance.now());
    if (!F.loop && !F.external) F.loop = requestAnimationFrame(flowFxLoop);
  }
  applySel3D();
  req3();
}
/** Takes the path from the selection: exactly one pipe or cable route selected shows its line, anything else hides it. */
export function flowFxSync() {
  if (!V3.inited || !uiHooks.flowPathOf) return;
  let P = null;
  if (S.sel.size === 1) {
    const id = [...S.sel][0];
    const e = S.ents.find(x => x.id === id);
    if (e) P = uiHooks.flowPathOf(e);
  }
  if (P !== flowFxState.path) flowFxShow(P);
  if (!P) flowFxAll();
}
/**
 * Overview of the flows (nothing is selected, the overview and the animation are on): light lines and arrows on every visible
 * network of the model — each network once, without labels and without dimming; rebuilt when the document or the layers change.
 */
function flowFxAll() {
  const F = flowFxState;
  const want = F.overview && F.anim && !F.path && typeof THREE !== 'undefined' && V3.inited;
  if (!want) {
    if (F.allKey) {
      flowFxDispose();
      F.allKey = '';
      req3();
    }
    return;
  }
  // seen: the object is on the screen (not hidden, not turned fully transparent by the layers of AR)
  const seen = id => {
    const o = V3.objs && V3.objs.get(id);
    if (!o || !o.obj) return true;
    if (o.obj.visible === false) return false;
    let any = false,
      meshes = 0;
    o.obj.traverse(m => {
      if (!m.isMesh || m.userData.edge || m.userData.fx) return;
      meshes++;
      if (m.visible) any = true;
    });
    return !meshes || any;
  };
  const done = new Set(),
    paths = [];
  let nets = 0;
  for (const e of S.ents) {
    if (done.has(e.id)) continue;
    const P = uiHooks.flowPathOf(e);
    if (!P) continue;
    for (const id of P.ids) done.add(id);
    nets++;
    if (P.ids.some(seen)) paths.push(P);
  }
  F.nets = nets;
  const key = documentState.docVer + ':' + paths.map(P => P.ids[0]).join(',');
  if (key === F.allKey) return;
  flowFxDispose();
  F.allKey = key;
  if (!paths.length) return;
  const g = new THREE.Group();
  g.userData.fx = true;
  for (const P of paths.slice(0, 60)) g.add(flowFxBuild(P, true));
  F.group = g;
  V3.root.add(g);
  flowFxTick(performance.now());
  if (!F.loop && !F.external) F.loop = requestAnimationFrame(flowFxLoop);
  req3();
}
/** Turns the overview of all flows on or off (AR: on while the camera view is open). */
export function flowFxOverview(on) {
  flowFxState.overview = !!on;
  flowFxState.allKey = flowFxState.allKey && !on ? flowFxState.allKey : '';
  flowFxSync();
}
/** Turns the animation of the flow on or off (the path stays shown); returns the new state. */
export function flowFxToggle() {
  const F = flowFxState;
  F.anim = !F.anim;
  const b = $('#bFlow');
  if (b) b.textContent = F.anim ? 'Течение' : 'Течение: выкл';
  flowFxAll();
  if (F.anim && F.group && !F.loop && !F.external) F.loop = requestAnimationFrame(flowFxLoop);
  else flowFxTick(performance.now());
  req3();
  if (uiHooks.log)
    uiHooks.log(F.anim ? 'Течение: анимация включена' : 'Течение: анимация выключена, путь остаётся подсвеченным');
  return F.anim;
}
/* applySel3D (build.js) asks the effect through the hooks: the dimming of the other objects and the path of the selection */
uiHooks.flowFxDims = flowFxDims;
uiHooks.flowFxSync = flowFxSync;

