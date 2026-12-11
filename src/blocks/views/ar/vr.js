/**
 * blocks/views/ar/vr
 *
 * VR в шлеме (Meta Quest 3 и другие WebXR-шлемы): сессия `immersive-vr`, модель в масштабе 1:1.
 *
 * Построен на AR-блоке: тот же рендерер (`arRenderer`, один WebGL-контекст на страницу), та же прозрачность групп слоёв
 * (`applyLayerOps`), тот же облегчённый режим сетки (`meshState.lite`, как на телефоне), та же 3D-сцена `V3.root`
 * (внутри группы-«мира» с переводом мм → м, как у AR).
 *
 * Управление:
 *  - телепорт — луч-дуга правого контроллера (курок, либо стик вперёд и отпустить); попадает только на пол текущего этажа,
 *    стена, потолок, мебель и пол другого этажа отклоняются (`vrAim`);
 *  - плавное движение — стик левого контроллера (по направлению взгляда);
 *  - поворот шагами по 30° — стик правого влево / вправо;
 *  - панель на левой руке (кнопка X / Y показывает и прячет): этажи, рентген, сети, фурнитура, группы слоёв, «Выйти»;
 *    выбирается лучом правого контроллера и курком;
 *  - выход — кнопка «Выйти» панели, кнопка на странице или системное меню шлема.
 *
 * Камера шлема живёт в «тележке» (`dolly`): телепорт и поворот двигают её, а не опорное пространство (в three.js r128 нет
 * `setReferenceSpace`; пространство — `local-floor`, нулевая высота — физический пол).
 * Этап 2 (не сделано): смешанная реальность, «кукольный домик», карточка элемента по лучу, заметки.
 */
import { uiHooks } from '../../../core/document.js';
import { meshState } from '../../../core/mesh.js';
import { query } from '../../../core/query.js';
import { NV } from '../../../core/xt.js';
import { LV, lvCur, roomPolyAt, switchLevel } from '../../building/index.js';
import { defineTools } from '../../commands/index.js';
import { log } from '../../uikit/index.js';
import { s2w } from '../../view2d/index.js';
import { V3, applySel3D, glTouch, init3D, setNV, setXray3, sync3D } from '../../view3d/index.js';
import { applyLayerOps, arCfg, arGroups, arRenderer, arState, restoreLayerOps } from './ar.js';

/** Step of the snap turn, degrees. */
const VR_TURN = 30;
/** Speed of the smooth walk, m/s. */
const WALK = 1.6;
/** The teleport accepts a floor point within this band around the level mark, m (floor finish, a threshold; not a table). */
const FLOOR_BAND = [-0.3, 0.25];
/** The arc: start speed m/s, gravity m/s², step s, number of steps. */
const ARC = { v: 6.5, g: 9.8, dt: 0.05, n: 40 };
/** Metres per model mm and the matrix mm (plan, Z up) → scene (m, Y up) — the same as the AR view uses. */
const vrToff = () => new THREE.Matrix4().set(0.001, 0, 0, 0, 0, 0, 0.001, 0, 0, -0.001, 0, 0, 0, 0, 0, 1);

/** A fresh state of the VR session (every field at its start value). */
const freshVR = () => ({
  on: false,
  starting: false,
  session: null,
  refType: '',
  refRequested: [],
  scene: null,
  world: null,
  dolly: null,
  cam: null,
  ctl: [],
  r: null,
  el: null,
  floorY: 0,
  yaw: 0,
  panelOn: true,
  panel: null,
  panelTex: null,
  hover: '',
  aim: null,
  aiming: false,
  arc: null,
  marker: null,
  pick: null,
  prevLite: false,
  prevTQK: 1,
  rootParent: null,
  moved: 0,
  turns: 0,
  raf: 0,
  dirty: true,
  lastT: 0,
  latch: {}
});
const VR = freshVR();
/** State of the VR session for the tests and the diagnostics. */
export const vrState = () => VR;
uiHooks.vrOn = () => VR.on || VR.starting;

/* ---------- support and the button ---------- */
/**
 * Whether the device can open an `immersive-vr` session.
 * @returns {Promise<boolean>}
 */
async function vrSupported() {
  try {
    return !!(navigator.xr && (await navigator.xr.isSessionSupported('immersive-vr')));
  } catch (err) {
    return false;
  }
}
/**
 * Shows the «Войти в VR» button only when the headset session is supported (hidden otherwise); creates the button once.
 * @returns {Promise<boolean>} the button is shown
 */
export async function vrRefreshButton() {
  const ok = await vrSupported();
  let b = document.getElementById('bVR');
  if (!b) {
    if (!ok) return false;
    const hm = document.querySelector('#top .hmenu');
    if (!hm) return false;
    b = document.createElement('button');
    b.id = 'bVR';
    b.textContent = 'Войти в VR';
    b.title = 'Виртуальная реальность: модель 1:1 в шлеме (Meta Quest 3 и др.) · VR';
    b.onclick = () => vrStart();
    const pop = document.querySelector('.hgrp-pop') || document.querySelector('#hModes .hpop');
    if (pop) pop.appendChild(b);
    else hm.insertBefore(b, hm.firstChild);
  }
  b.hidden = !ok;
  return ok;
}

/* ---------- start point and floor ---------- */
/**
 * Where to stand at the start: the room under the centre of the plan view (flood fill by the walls), else the centre of the
 * walls of the level, else the origin. Plan millimetres.
 * @returns {{x:number,y:number,room:boolean}}
 */
function vrStartPoint() {
  try {
    const c = s2w(window.innerWidth / 2, window.innerHeight / 2);
    const poly = roomPolyAt(c);
    if (poly && poly.length > 2) {
      let x = 0,
        y = 0;
      for (const v of poly) {
        x += v.x;
        y += v.y;
      }
      return { x: x / poly.length, y: y / poly.length, room: true };
    }
  } catch (err) {}
  const w = query('wall', e => e.a && e.b);
  if (w.length) {
    let x0 = 1e12,
      y0 = 1e12,
      x1 = -1e12,
      y1 = -1e12;
    for (const e of w)
      for (const p of [e.a, e.b]) {
        x0 = Math.min(x0, p.x);
        x1 = Math.max(x1, p.x);
        y0 = Math.min(y0, p.y);
        y1 = Math.max(y1, p.y);
      }
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, room: false };
  }
  return { x: 0, y: 0, room: false };
}
/** The floor mark of the current level in scene metres (the clean floor, `level.z` in mm). */
const vrFloorY = () => (lvCur().z || 0) / 1000;
/** Plan point (mm) → scene point (m, Y up). */
const planToScene = (x, y, h = 0) => [x / 1000, h, -y / 1000];

/* ---------- the arc and the floor test ---------- */
/**
 * Meshes of the model that the teleport arc can hit (visible, not edge lines), collected once per change of the scene.
 * @returns {Array<object>}
 */
function pickables() {
  if (VR.pick) return VR.pick;
  const list = [];
  V3.root.traverse(o => {
    if (
      o.isMesh &&
      o.visible &&
      !o.userData.edge &&
      !(o.material && o.material.transparent && o.material.opacity < 0.2)
    )
      list.push(o);
  });
  VR.pick = list;
  return list;
}
/**
 * The teleport arc from a point and a direction (scene metres). Returns the points of the arc and the landing:
 * `ok` only where the arc meets an upward face (a floor) within the band around the floor of the current level; a wall,
 * a ceiling, furniture, the floor of another level or the void → `ok:false` with `why`.
 * Where the arc crosses the level mark with nothing in the way (a model without a floor slab), the point on the mark is taken.
 * @param {number[]} o origin [x,y,z]
 * @param {number[]} d direction (need not be unit)
 * @param {{pick?:Array<object>}} [opt] meshes to test (default: the model)
 * @returns {{ok:boolean, p:number[]|null, why:string, pts:number[][]}}
 */
export function vrAim(o, d, opt = {}) {
  const dir = new THREE.Vector3(d[0], d[1], d[2]).normalize();
  const items = opt.pick || pickables();
  const ray = new THREE.Raycaster();
  const pts = [o.slice()];
  const fy = VR.floorY;
  let p0 = new THREE.Vector3(o[0], o[1], o[2]);
  for (let i = 1; i <= ARC.n; i++) {
    const t = i * ARC.dt;
    const p1 = new THREE.Vector3(
      o[0] + dir.x * ARC.v * t,
      o[1] + dir.y * ARC.v * t - 0.5 * ARC.g * t * t,
      o[2] + dir.z * ARC.v * t
    );
    const seg = p1.clone().sub(p0);
    const L = seg.length();
    if (L > 1e-6) {
      ray.set(p0, seg.clone().divideScalar(L));
      ray.near = 0;
      ray.far = L;
      const hits = items.length ? ray.intersectObjects(items, false) : [];
      for (const h of hits) {
        if (!h.face) continue;
        const n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
        const y = h.point.y - fy;
        // a face seen from behind (the back of a slab) is not a floor
        const up = n.y * (ray.ray.direction.dot(n) < 0 ? 1 : -1) > 0.85;
        if (!up) return { ok: false, p: null, why: n.y < -0.85 ? 'ceiling' : 'wall', pts: [...pts, h.point.toArray()] };
        if (y < FLOOR_BAND[0] || y > FLOOR_BAND[1])
          return { ok: false, p: null, why: 'level', pts: [...pts, h.point.toArray()] };
        return { ok: true, p: [h.point.x, h.point.y, h.point.z], why: '', pts: [...pts, h.point.toArray()] };
      }
    }
    // crossing the mark of the floor with nothing in the way
    if (p0.y > fy && p1.y <= fy) {
      const k = (p0.y - fy) / (p0.y - p1.y || 1);
      const q = p0.clone().lerp(p1, k);
      pts.push(q.toArray());
      return { ok: true, p: [q.x, fy, q.z], why: '', pts };
    }
    pts.push(p1.toArray());
    p0 = p1;
  }
  return { ok: false, p: null, why: 'none', pts };
}

/* ---------- moving the user ---------- */
/** Head position in scene metres (the camera of the headset, or the dolly where there is no pose yet). */
function headPos() {
  const v = new THREE.Vector3();
  if (VR.cam) {
    VR.cam.updateMatrixWorld(true);
    v.setFromMatrixPosition(VR.cam.matrixWorld);
  }
  return v;
}
/**
 * Moves the user so that the head stands over a point of the floor (scene metres); the floor of the dolly is the point's height.
 * @param {number[]} p [x,y,z]
 * @returns {boolean} moved
 */
export function vrTeleport(p) {
  if (!VR.dolly || !p) return false;
  const h = headPos();
  // the head is not above the dolly origin (the room-scale offset): keep it over the point
  const hx = h.x - VR.dolly.position.x,
    hz = h.z - VR.dolly.position.z;
  VR.dolly.position.set(p[0] - hx, p[1], p[2] - hz);
  VR.moved++;
  VR.dirty = true;
  return true;
}
/**
 * Snap turn about the head: the head stays in place, the view turns by `deg` (positive — to the left).
 * @param {number} deg
 */
export function vrTurn(deg) {
  if (!VR.dolly) return;
  const h = headPos();
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a),
    s = Math.sin(a);
  const rx = VR.dolly.position.x - h.x,
    rz = VR.dolly.position.z - h.z;
  VR.dolly.position.x = h.x + c * rx + s * rz;
  VR.dolly.position.z = h.z - s * rx + c * rz;
  VR.dolly.rotation.y += a;
  VR.yaw = VR.dolly.rotation.y;
  VR.turns++;
}
/** Puts the user on the floor of the current level at the start point (the room under the view, else the centre of the level). */
function vrToStart() {
  const sp = vrStartPoint();
  VR.floorY = vrFloorY();
  const q = planToScene(sp.x, sp.y, VR.floorY);
  vrTeleport(q);
  return q;
}

/* ---------- panel of the left hand ---------- */
const VR_PW = 512;
/**
 * The buttons of the hand panel: levels, modes, groups of layers, exit. Rectangles in canvas pixels (the panel is 512 wide).
 * @returns {{w:number,h:number,rows:Array<{id:string,label:string,on:boolean,x:number,y:number,w:number,h:number,head?:boolean}>}}
 */
export function vrPanelModel() {
  const rows = [];
  let y = 14;
  const head = t => {
    rows.push({ id: '', label: t, on: false, head: true, x: 16, y, w: VR_PW - 32, h: 34 });
    y += 38;
  };
  const btn = (id, label, on, x = 16, w = VR_PW - 32) => {
    rows.push({ id, label, on, x, y, w, h: 52 });
  };
  const nextRow = () => (y += 58);
  const L = LV(),
    cur = L.cur;
  head('Этаж');
  for (const l of L.list.slice().sort((a, b) => a.z - b.z)) {
    btn('lv:' + l.id, l.n, l.id === cur);
    nextRow();
  }
  head('Показ');
  btn('xray', 'Рентген', !!V3.xray, 16, 242);
  btn('nets', 'Сети', !!NV.on, 254, 242);
  nextRow();
  btn('hw', 'Фурнитура', !!V3.hw, 16, 480);
  nextRow();
  head('Слои');
  const ops = arCfg().layerOp || {};
  for (const [g, n] of arGroups()) {
    btn('grp:' + g, n, (ops[g] ?? 1) > 0.5);
    nextRow();
  }
  y += 6;
  btn('exit', 'Выйти из VR', false);
  y += 62;
  return { w: VR_PW, h: y, rows };
}
/** Draws the panel into its canvas texture. */
function drawPanel() {
  const m = vrPanelModel();
  if (!VR.panelCv) VR.panelCv = document.createElement('canvas');
  const cv = VR.panelCv;
  cv.width = m.w;
  cv.height = m.h;
  const g = cv.getContext('2d');
  g.fillStyle = 'rgba(24,28,34,0.92)';
  g.fillRect(0, 0, m.w, m.h);
  g.font = '600 26px sans-serif';
  g.textBaseline = 'middle';
  for (const r of m.rows) {
    if (r.head) {
      g.fillStyle = '#8fa3b8';
      g.font = '600 22px sans-serif';
      g.fillText(r.label.toUpperCase(), r.x, r.y + r.h / 2);
      continue;
    }
    const hov = VR.hover === r.id;
    g.fillStyle = r.on ? '#0a84ff' : hov ? '#3b4654' : '#2a313b';
    g.fillRect(r.x, r.y, r.w, r.h);
    g.strokeStyle = hov ? '#ffffff' : '#46505d';
    g.lineWidth = hov ? 4 : 2;
    g.strokeRect(r.x, r.y, r.w, r.h);
    g.fillStyle = r.id === 'exit' ? '#ff8f86' : '#ffffff';
    g.font = '600 26px sans-serif';
    g.fillText(r.label, r.x + 16, r.y + r.h / 2);
  }
  VR.panelModel = m;
  if (VR.panelTex) VR.panelTex.needsUpdate = true;
  if (VR.panel) {
    VR.panel.scale.set(1, m.h / m.w, 1);
  }
}
/**
 * Presses a panel button by its id (`lv:<id>`, `xray`, `nets`, `hw`, `grp:<group>`, `exit`).
 * @param {string} id
 * @returns {boolean} the id was known
 */
export function vrPress(id) {
  if (!VR.on || !id) return false;
  if (id === 'exit') {
    vrStop();
    return true;
  }
  if (id.startsWith('lv:')) {
    const lid = +id.slice(3);
    if (!LV().list.some(l => l.id === lid)) return false;
    vrSetLevel(lid);
    return true;
  }
  if (id === 'xray') setXray3(!V3.xray);
  else if (id === 'nets') {
    setNV(!NV.on);
    sync3D(true);
  } else if (id === 'hw') {
    V3.hw = !V3.hw;
    applySel3D();
  } else if (id.startsWith('grp:')) {
    const g = id.slice(4);
    const C = arCfg();
    C.layerOp = { ...(C.layerOp || {}), [g]: (C.layerOp || {})[g] === 0 ? 1 : 0 };
  } else return false;
  applyLayerOps();
  VR.pick = null;
  VR.dirty = true;
  return true;
}
/**
 * Switches the level (floor) and puts the user on its floor at the start point.
 * @param {number} id level id
 */
function vrSetLevel(id) {
  switchLevel(id, true);
  sync3D(true);
  applyLayerOps();
  VR.pick = null;
  vrToStart();
  VR.dirty = true;
}
/** The button of the panel under a ray (scene metres), or ''. */
function panelHit(o, d) {
  if (!VR.panel || !VR.panel.visible || !VR.panelModel) return '';
  VR.panel.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(o, d.clone().normalize(), 0, 3);
  const h = ray.intersectObject(VR.panel, false)[0];
  if (!h || !h.uv) return '';
  const m = VR.panelModel;
  const px = h.uv.x * m.w,
    py = (1 - h.uv.y) * m.h;
  const r = m.rows.find(r => !r.head && px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h);
  return r ? r.id : '';
}

/* ---------- session ---------- */
/**
 * Enters VR: the `immersive-vr` session with the `local-floor` space, the model at 1:1, the user at the start point.
 * The button of the page and the command VR call it. Does nothing where the device has no VR or an AR / VR view is already open.
 */
export async function vrStart() {
  if (VR.on || VR.starting) return;
  if (typeof THREE === 'undefined') {
    log('VR: 3D-библиотека не загружена', true);
    return;
  }
  if (arState().on) {
    log('Сначала выйдите из AR', true);
    return;
  }
  if (!(await vrSupported())) {
    log('VR: шлем или WebXR недоступны в этом браузере (нужен Meta Quest Browser / Chrome с WebXR)', true);
    return;
  }
  VR.starting = true;
  let ses = null;
  try {
    ses = await navigator.xr.requestSession('immersive-vr', {
      requiredFeatures: ['local-floor'],
      optionalFeatures: ['bounded-floor']
    });
  } catch (err) {
    VR.starting = false;
    log('VR: сеанс не открылся: ' + (err.message || err), true);
    return;
  }
  try {
    init3D();
    sync3D(true);
    // the same simplification as on a phone: no near-only details, the lowest surface quality
    VR.prevLite = !!meshState.lite;
    VR.prevTQK = meshState.TQK;
    if (!meshState.lite) {
      meshState.lite = true;
      meshState.TQK = 1;
      sync3D(true);
    }
    const r = arRenderer();
    r.shadowMap.enabled = false;
    r.setClearColor(0xc9d1d8, 1);
    VR.r = r;
    VR.session = ses;
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight(0xffffff, 0x8a8f96, 0.95));
    const sun = new THREE.DirectionalLight(0xffffff, 0.55);
    sun.position.set(3, 8, 5);
    sc.add(sun);
    const world = new THREE.Group();
    world.matrixAutoUpdate = false;
    world.matrix.copy(vrToff());
    world.matrixWorldNeedsUpdate = true;
    sc.add(world);
    VR.rootParent = V3.root.parent;
    world.add(V3.root);
    const dolly = new THREE.Group();
    const cam = new THREE.PerspectiveCamera(70, 1, 0.05, 300);
    dolly.add(cam);
    sc.add(dolly);
    Object.assign(VR, { scene: sc, world, dolly, cam, pick: null });
    buildControllers(r, sc, dolly);
    applyLayerOps();
    // the page card: the session is on, the exit
    VR.el = document.createElement('div');
    VR.el.id = 'vrView';
    VR.el.style.cssText =
      'position:fixed;left:12px;bottom:12px;z-index:9999;background:#181c22;color:#fff;border-radius:12px;padding:10px 14px;font:14px/1.3 sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.4);display:flex;gap:12px;align-items:center';
    VR.el.innerHTML = `<span>VR: сеанс идёт в шлеме</span><button data-vr="exit" style="border:0;border-radius:8px;padding:6px 12px;background:#0a84ff;color:#fff;font:inherit">Выйти</button>`;
    VR.el.querySelector('[data-vr="exit"]').onclick = () => vrStop();
    VR.el.appendChild(r.domElement);
    r.domElement.style.cssText = 'width:96px;height:54px;border-radius:6px';
    document.body.appendChild(VR.el);
    r.xr.enabled = true;
    // the standing height from the floor: `local-floor` (the real floor is the zero), `local` where the headset has no floor
    VR.refRequested = ['local-floor'];
    r.xr.setReferenceSpaceType('local-floor');
    await r.xr.setSession(ses);
    VR.refType = 'local-floor';
    ses.addEventListener('end', () => {
      VR.session = null;
      if (VR.on) vrStop();
    });
    VR.on = true;
    VR.starting = false;
    VR.floorY = vrFloorY();
    vrToStart();
    drawPanel();
    r.setAnimationLoop(vrFrame);
    log('VR: вы в модели. Стик левой руки — идти, правой — поворот; луч правой — телепорт на пол; X / Y — панель');
  } catch (err) {
    VR.starting = false;
    log('VR не запустился: ' + (err.message || err), true);
    VR.on = true; // let vrStop clean everything
    vrStop();
  }
}
/** Builds the controllers: the ray, the arc and the marker of the right one, the panel on the left one. */
function buildControllers(r, sc, dolly) {
  const tex = new THREE.CanvasTexture(VR.panelCv || (VR.panelCv = document.createElement('canvas')));
  VR.panelTex = tex;
  const panel = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.32),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide })
  );
  panel.visible = VR.panelOn;
  VR.panel = panel;
  VR.ctl = [];
  for (let i = 0; i < 2; i++) {
    const c = r.xr.getController(i);
    c.userData.hand = '';
    c.userData.src = null;
    c.addEventListener('connected', ev => {
      c.userData.src = ev.data;
      c.userData.hand = ev.data.handedness;
      attachPanel();
    });
    c.addEventListener('disconnected', () => {
      c.userData.src = null;
      c.userData.hand = '';
    });
    c.addEventListener('selectstart', () => onSelect(c));
    const ray = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -0.25)]),
      new THREE.LineBasicMaterial({ color: 0xffffff })
    );
    c.add(ray);
    dolly.add(c);
    VR.ctl.push(c);
  }
  // the arc and the marker live in the scene (world coordinates)
  const arcG = new THREE.BufferGeometry();
  arcG.setAttribute('position', new THREE.BufferAttribute(new Float32Array((ARC.n + 2) * 3), 3));
  const arc = new THREE.Line(arcG, new THREE.LineBasicMaterial({ color: 0x35d07f }));
  arc.frustumCulled = false;
  arc.visible = false;
  sc.add(arc);
  VR.arc = arc;
  const mk = new THREE.Mesh(
    new THREE.RingGeometry(0.12, 0.18, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x35d07f, side: THREE.DoubleSide })
  );
  mk.visible = false;
  sc.add(mk);
  VR.marker = mk;
  attachPanel();
}
/** Hangs the panel on the left controller (the one whose handedness is «left»; before they report, on the first). */
function attachPanel() {
  const left = VR.ctl.find(c => c.userData.hand === 'left') || (VR.ctl.every(c => !c.userData.hand) ? VR.ctl[0] : null);
  if (!left || !VR.panel || VR.panel.parent === left) return;
  VR.panel.position.set(0, 0.17, 0.02);
  VR.panel.rotation.set(-Math.PI / 4, 0, 0);
  left.add(VR.panel);
}
/** The controller object of a hand ('left' / 'right') or null. */
const hand = h => VR.ctl.find(c => c.userData.hand === h) || null;
/** World origin and direction of a controller ray. */
function ctlRay(c) {
  c.updateMatrixWorld(true);
  const o = new THREE.Vector3().setFromMatrixPosition(c.matrixWorld);
  const d = new THREE.Vector3(0, 0, -1).transformDirection(c.matrixWorld);
  return [o, d];
}
/** The trigger of a controller: a panel button under the ray, else the teleport to the arc landing. */
function onSelect(c) {
  if (!VR.on || c.userData.hand === 'left') return;
  const [o, d] = ctlRay(c);
  const id = panelHit(o, d);
  if (id) {
    vrPress(id);
    return;
  }
  const a = vrAim(o.toArray(), d.toArray());
  if (a.ok) vrTeleport(a.p);
}
/** One frame of the session: sticks, the arc, the panel, the picture. */
function vrFrame(t) {
  if (!VR.on || !VR.r) return;
  glTouch(VR.r);
  const dt = Math.min(0.1, VR.lastT ? (t - VR.lastT) / 1000 : 1 / 72);
  VR.lastT = t;
  const L = hand('left'),
    R = hand('right') || VR.ctl[1];
  const stick = c => {
    const gp = c && c.userData.src && c.userData.src.gamepad;
    if (!gp) return [0, 0, gp];
    const a = gp.axes;
    return a.length >= 4 ? [a[2] || 0, a[3] || 0, gp] : [a[0] || 0, a[1] || 0, gp];
  };
  // left stick: walk by the gaze
  if (L) {
    const [sx, sy] = stick(L);
    if (Math.hypot(sx, sy) > 0.15) {
      const q = new THREE.Quaternion();
      VR.cam.getWorldQuaternion(q);
      const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
      f.y = 0;
      if (f.lengthSq() < 1e-6) f.set(0, 0, -1);
      f.normalize();
      const rt = new THREE.Vector3(-f.z, 0, f.x);
      VR.dolly.position.addScaledVector(f, -sy * WALK * dt).addScaledVector(rt, sx * WALK * dt);
      VR.dirty = true;
    }
  }
  // right stick: left / right — snap turn; forward — aim the teleport, release — go
  if (R) {
    const [sx, sy] = stick(R);
    const lt = VR.latch;
    if (Math.abs(sx) > 0.7 && !lt.turn) {
      lt.turn = true;
      vrTurn(sx > 0 ? -VR_TURN : VR_TURN);
    } else if (Math.abs(sx) < 0.3) lt.turn = false;
    if (sy < -0.6) VR.aiming = true;
    else if (VR.aiming && sy > -0.3) {
      VR.aiming = false;
      if (VR.aim && VR.aim.ok) vrTeleport(VR.aim.p);
      VR.aim = null;
    }
    // buttons X / Y of the left hand show and hide the panel
    const gpL = L && L.userData.src && L.userData.src.gamepad;
    const pb = !!(
      gpL &&
      gpL.buttons &&
      ((gpL.buttons[4] && gpL.buttons[4].pressed) || (gpL.buttons[5] && gpL.buttons[5].pressed))
    );
    if (pb && !lt.pb) {
      VR.panelOn = !VR.panelOn;
      if (VR.panel) VR.panel.visible = VR.panelOn;
    }
    lt.pb = pb;
    // the ray of the right controller: a panel button under it, else the arc while aiming
    const [o, d] = ctlRay(R);
    const hv = panelHit(o, d);
    if (hv !== VR.hover) {
      VR.hover = hv;
      VR.dirty = true;
    }
    const show = VR.aiming && !hv;
    if (show && (VR.frame = (VR.frame || 0) + 1) % 2 === 0) {
      VR.aim = vrAim(o.toArray(), d.toArray());
      const pos = VR.arc.geometry.attributes.position;
      const pts = VR.aim.pts;
      for (let i = 0; i < pos.count; i++) {
        const p = pts[Math.min(i, pts.length - 1)];
        pos.setXYZ(i, p[0], p[1], p[2]);
      }
      pos.needsUpdate = true;
      VR.arc.material.color.setHex(VR.aim.ok ? 0x35d07f : 0xe5352b);
      VR.marker.material.color.setHex(VR.aim.ok ? 0x35d07f : 0xe5352b);
      VR.marker.visible = !!VR.aim.p;
      if (VR.aim.p) VR.marker.position.set(VR.aim.p[0], VR.aim.p[1] + 0.01, VR.aim.p[2]);
    }
    VR.arc.visible = show;
    if (!show) VR.marker.visible = false;
  }
  if (VR.dirty) {
    VR.dirty = false;
    drawPanel();
  }
  VR.r.render(VR.scene, VR.cam);
}
/** Leaves VR: ends the session, gives the model root back to the 3D window, restores the materials and the mesh quality. */
export function vrStop() {
  if (!VR.on) {
    VR.starting = false;
    return;
  }
  const ses = VR.session;
  const r = VR.r;
  VR.on = false;
  VR.session = null;
  if (r) {
    r.setAnimationLoop(null);
    r.xr.enabled = false;
  }
  if (ses && ses.end) ses.end().catch(() => {});
  restoreLayerOps();
  if (VR.rootParent && V3.root) VR.rootParent.add(V3.root);
  if (V3.root) V3.root.matrixAutoUpdate = true;
  if (r) {
    r.shadowMap.enabled = !!V3.shadows;
    r.setClearColor(0x000000, 0);
  }
  if (VR.panelTex) VR.panelTex.dispose();
  if (VR.el) VR.el.remove();
  const lite = VR.prevLite,
    tqk = VR.prevTQK;
  const rebuild = meshState.lite !== lite;
  meshState.lite = lite;
  meshState.TQK = tqk;
  Object.assign(VR, freshVR());
  if (rebuild) sync3D(true);
  applySel3D();
}

/* ---------- entry points ---------- */
defineTools({
  vr: {
    command: {
      t: 'VR',
      m: () => {
        vrStart();
        return null;
      },
      a: ['vr', 'вр', 'виртуальная']
    },
    title: 'Виртуальная реальность: модель 1:1 в шлеме (Meta Quest 3 и др.) · VR',
    icon: '<rect x="2.5" y="6" width="15" height="8" rx="3"/><path d="M7 14l1.5-2h3L13 14" class="t"/>'
  }
});
if (typeof document !== 'undefined' && document.getElementById) setTimeout(() => vrRefreshButton(), 0);
