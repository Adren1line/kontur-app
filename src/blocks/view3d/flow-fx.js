/**
 * blocks/view3d/flow-fx
 *
 * Подсветка пути и анимация течения в 3D (и в AR, где корень модели лежит в калиброванной группе): путь выделенной трубы или
 * провода (`FlowPath` блока routing, берётся через `uiHooks.flowPathOf`) рисуется поверх сцены светящейся «стеклянной» трубой
 * (вода: цветной поток внутри стекла по цвету системы) или кабелем с бегущими импульсами (электричество), остальные объекты
 * приглушаются (через applySel3D), по трассе бегут стрелки по ходу потока, у приёмников — подписи (название, мощность, автомат).
 *
 * Вид трассы — один шейдерный материал на систему и скорость (свечение — премультиплицированный вывод с обычным смешиванием, без
 * проходов по кадру): бег потока — униформа времени, а не пересоздание мешей; геометрия труб общая на путь, стрелки используют
 * одну геометрию и два материала. Скорость и яркость идут от нагрузки пути (`FlowPath.act`: расход воды, ток группы), если
 * программа её считает, иначе — средняя.
 *
 * Режимы просмотра (`flowFxState.mode`): `view` «Обзор» (потока нет, выбранный путь подсвечен, видны метки неисправностей),
 * `run` «Работа системы» (анимация, обзор всех сетей), `eng` «Инженерный» (анимация + данные участков и подписи неисправностей).
 * Метки неисправностей (только в AR) — из проверок проекта (`uiHooks.issuesNow`): труба / кабель с замечанием, «Не подключено»,
 * линия без источника; новых проверок здесь нет.
 *
 * Объекты эффекта лежат в группе `V3.root` с пометкой `userData.fx` — выбор лучом их пропускает.
 */
import { S, documentState, uiHooks, visible } from '../../core/document.js';
import { $ } from '../../core/env.js';
import { applySel3D } from './build.js';
import { V3, req3 } from './scene.js';

/** State of the effect: `anim` — arrows move; `path` — the path on show; `external` — somebody else calls `flowFxTick` (AR). */
export const flowFxState = {
  anim: true,
  mode: 'run',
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
  labels: [],
  // the marks of the faults (AR): their own group, sprites and the key of what is built
  fgroup: null,
  marks: [],
  mlabels: [],
  fkey: '',
  fIss: null,
  vReq: -1,
  vAt: 0
};

/** The time of the shaders, s: one object shared by all the materials of the effect. */
const FX_T = { value: 0 };

/** True when the object of the element `id` must be dimmed because a path is on show and the element is not on it. */
function flowFxDims(id) {
  const P = flowFxState.path;
  if (!P) return false;
  return !(P.ids.includes(id) || (P.touch || []).includes(id));
}
/**
 * Adds a tube piece (a thick segment a–b of radius r, 8 sides) to the arrays of a mesh: positions, ring normals and the uv
 * (u — the distance along the line in mm from `u0`, v — the way round 0…1). Returns the distance at the end of the piece.
 */
function tube(pos, nor, uv, idx, a, b, r, u0) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const L = Math.hypot(d[0], d[1], d[2]);
  if (L < 1) return u0;
  const u = d.map(x => x / L);
  const h = Math.abs(u[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  let n1 = [u[1] * h[2] - u[2] * h[1], u[2] * h[0] - u[0] * h[2], u[0] * h[1] - u[1] * h[0]];
  const l1 = Math.hypot(...n1);
  n1 = n1.map(x => x / l1);
  const n2 = [u[1] * n1[2] - u[2] * n1[1], u[2] * n1[0] - u[0] * n1[2], u[0] * n1[1] - u[1] * n1[0]];
  const base = pos.length / 3,
    N = 8;
  [a, b].forEach((P, k) => {
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * Math.PI * 2,
        c = Math.cos(t),
        s = Math.sin(t);
      pos.push(
        P[0] + (n1[0] * c + n2[0] * s) * r,
        P[1] + (n1[1] * c + n2[1] * s) * r,
        P[2] + (n1[2] * c + n2[2] * s) * r
      );
      nor.push(n1[0] * c + n2[0] * s, n1[1] * c + n2[1] * s, n1[2] * c + n2[2] * s);
      uv.push(u0 + (k ? L : 0), i / N);
    }
  });
  const W = N + 1;
  for (let i = 0; i < N; i++)
    idx.push(base + i, base + i + 1, base + W + i, base + i + 1, base + W + i + 1, base + W + i);
  return u0 + L;
}
/* The ring of the tube keeps a least width on the screen: the radius grows with the distance (up to four times the drawn one), so a thin
   pipe far from the camera stays a clear glowing line, near the camera it has its real width */
const TUBE_VS = `uniform float uR;uniform float uMin;varying vec2 vUv;varying vec3 vN;varying vec3 vV;
void main(){vUv=uv;
vec3 c=position-normal*uR;
float dd=length((modelViewMatrix*vec4(c,1.0)).xyz)/length(modelViewMatrix[0].xyz);
float rr=min(max(uR,dd*uMin),uR*4.0);
vec4 mv=modelViewMatrix*vec4(c+normal*rr,1.0);
vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}`;
/* Glass pipe: a tinted body, a bright rim (view-dependent), and comet-shaped streaks of the flow inside it (u / period − time · speed) */
const WATER_FS = `uniform vec3 uCol;uniform float uTime;uniform float uSpeed;uniform float uPer;uniform float uOp;
varying vec2 vUv;varying vec3 vN;varying vec3 vV;
void main(){
float nv=abs(dot(normalize(vN),normalize(vV)));
float rim=pow(1.0-nv,1.4);
float lane=floor(vUv.y*5.0);
float h=fract(sin(lane*91.7+3.1)*437.58);
float x=vUv.x/uPer+h*3.0-uTime*uSpeed*(0.75+0.5*h);
float s=fract(x);
float st=exp(-(1.0-s)*3.5)*smoothstep(0.0,0.04,s+0.04-0.0);
float core=pow(nv,1.1);
float glow=st*core;
vec3 hot=mix(uCol,vec3(1.0),0.55);
float a=clamp((0.66+rim*0.3)*uOp,0.0,1.0);
vec3 rgb=uCol*0.40*a+uCol*rim*1.1*uOp+hot*glow*1.7*uOp+hot*pow(nv,8.0)*0.12*uOp;
gl_FragColor=vec4(rgb,a);}`;
/* Cable: a dim coloured body and amber pulses with a bright head and a tail, the second train is dimmer; uInt — the brightness of the load */
const WIRE_FS = `uniform vec3 uCol;uniform float uTime;uniform float uSpeed;uniform float uPer;uniform float uOp;uniform float uInt;
varying vec2 vUv;varying vec3 vV;varying vec3 vN;
void main(){
float nv=abs(dot(normalize(vN),normalize(vV)));
float rim=pow(1.0-nv,2.0);
float x=vUv.x/uPer-uTime*uSpeed;
float p=exp(-(1.0-fract(x))*6.0);
float p2=exp(-(1.0-fract(x*0.5+0.37))*8.0)*0.5;
float core=pow(nv,0.8);
vec3 amber=vec3(1.0,0.72,0.2);
vec3 rgb=uCol*(0.28+rim*0.7)+amber*(p+p2)*(0.6+core*0.8)*uInt+vec3(1.0,0.95,0.8)*pow(p,3.0)*core*0.8*uInt;
float a=clamp((0.4+rim*0.4+p*0.6)*uOp,0.0,1.0);
gl_FragColor=vec4(rgb*uOp,a);}`;
/**
 * Shader material of a line: one per system colour / speed class, shared by the paths of one build (`sh.mats`).
 * @param {object} sh the shared things of one build: { mats: Map, cones: Map }
 * @param {string} kind 'power' for a cable, else a glass pipe
 * @param {object} col THREE.Color of the system
 * @param {number} speed periods per second
 * @param {number} per length of the period of the pattern, mm
 * @param {number} op opacity factor
 * @param {number} inten brightness of the pulses (cable)
 * @param {number} rad drawn radius of the tube, mm
 */
function tubeMat(sh, kind, col, speed, per, op, inten, rad) {
  const key = [kind, col.getHexString(), speed.toFixed(2), op, inten.toFixed(2), rad].join('|');
  let m = sh.mats.get(key);
  if (!m) {
    m = new THREE.ShaderMaterial({
      uniforms: {
        uCol: { value: col.clone() },
        uTime: FX_T,
        uSpeed: { value: speed },
        uPer: { value: per },
        uOp: { value: op },
        uInt: { value: inten },
        uR: { value: rad },
        uMin: { value: 0.0045 }
      },
      vertexShader: TUBE_VS,
      fragmentShader: kind === 'power' ? WIRE_FS : WATER_FS,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      side: THREE.FrontSide
    });
    sh.mats.set(key, m);
  }
  return m;
}
/** Draws a rounded rectangle path (the canvas of old Safari has no roundRect). */
function rrect(x, a, b, w, h, r) {
  x.beginPath();
  x.moveTo(a + r, b);
  x.arcTo(a + w, b, a + w, b + h, r);
  x.arcTo(a + w, b + h, a, b + h, r);
  x.arcTo(a, b + h, a, b, r);
  x.arcTo(a, b, a + w, b, r);
  x.closePath();
}
/**
 * Label sprite (two lines) at the point p of the model (mm): dark glass, a thin light frame, a bar of the system colour.
 * `small` makes the data tag of the engineering mode (one line, smaller on the screen); `into` — the list it joins (the labels of the effect).
 */
function labelSprite(p, l1, l2, col, small, into) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const x = c.getContext('2d');
  rrect(x, 6, 6, 500, 116, 22);
  x.fillStyle = 'rgba(14,18,24,.80)';
  x.fill();
  x.lineWidth = 3;
  x.strokeStyle = 'rgba(255,255,255,.30)';
  x.stroke();
  rrect(x, 6, 6, 18, 116, 9);
  x.fillStyle = col;
  x.fill();
  x.fillStyle = '#fff';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const fit = (t, sz, y, w) => {
    x.font = `700 ${sz}px system-ui, sans-serif`;
    while (x.measureText(t).width > w && sz > 14) x.font = `700 ${--sz}px system-ui, sans-serif`;
    x.fillText(t, 270, y);
  };
  fit(l1, 38, l2 ? 44 : 64, 440);
  if (l2) {
    x.fillStyle = col;
    fit(l2, 34, 90, 440);
  }
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true })
  );
  const sz = small ? [640, 160] : [900, 225];
  sp.center.set(0.5, 0);
  sp.scale.set(sz[0], sz[1], 1);
  sp.position.set(p[0], p[1], p[2] + 120);
  sp.renderOrder = 12;
  sp.userData.fx = true;
  sp.userData.size = sz;
  (into || flowFxState.labels).push(sp);
  return sp;
}
/** Releases the geometries, materials and textures of the objects under `g` (each once) and takes `g` out of its parent. */
function release(g) {
  if (!g) return;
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
/** Removes the effect objects (geometry, materials, label textures) from the scene. */
function flowFxDispose() {
  release(flowFxState.group);
  flowFxState.group = null;
  flowFxState.markers = [];
  flowFxState.labels = [];
}
/** Opaque-ish scalar 0…1 of the load of a path: the program's number (`P.act`) or the middle when it has none. */
const actOf = P => (typeof P.act === 'number' ? P.act : 0.5);
/**
 * Builds the effect group of a path: the glass pipe / cable, the arrows, and (not lite) the labels of the sources and the sinks;
 * in the engineering mode also the data tags of its pieces.
 * @param {object} P the FlowPath
 * @param {boolean} lite the overview of all networks: thinner, fewer arrows, no labels
 * @param {object} sh the shared things of the build: { mats: Map, cones: Map }
 */
function flowFxBuild(P, lite, sh) {
  sh = sh || { mats: new Map(), cones: new Map() };
  const g = new THREE.Group();
  g.userData.fx = true;
  const power = P.kind === 'power';
  const col = new THREE.Color(P.col || '#4a8ef0');
  const act = actOf(P);
  const kspd = 0.55 + 1.2 * act;
  const pos = [],
    nor = [],
    uv = [],
    idx = [];
  const r = (power ? 15 : 24) * (lite ? 0.6 : 1);
  for (const run of P.runs) {
    let u = 0;
    for (let i = 0; i + 1 < run.pts.length; i++) u = tube(pos, nor, uv, idx, run.pts[i], run.pts[i + 1], r, u);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const per = power ? 480 : 700;
  const mat = tubeMat(
    sh,
    power ? 'power' : 'glass',
    col,
    ((power ? 1.6 : 0.8) * Math.round(kspd * 4)) / 4,
    per,
    lite ? 0.7 : 1,
    0.55 + 0.75 * act,
    r
  );
  const line = new THREE.Mesh(geo, mat);
  line.renderOrder = 8;
  line.frustumCulled = false;
  line.userData.fx = true;
  g.add(line);
  // arrows along the flow
  let allLen = 0;
  for (const run of P.runs) {
    run.cum = [0];
    for (let i = 1; i < run.pts.length; i++)
      run.cum.push(run.cum[i - 1] + Math.hypot(...run.pts[i].map((v, k) => v - run.pts[i - 1][k])));
    run.len = run.cum[run.cum.length - 1];
    allLen += run.known ? run.len : 0;
  }
  const space = Math.max(lite ? 800 : 450, allLen / (lite ? 60 : 320));
  const ah = (power ? 70 : 90) * (lite ? 0.75 : 1);
  const speed = (power ? 900 : 500) * kspd;
  const ckey = String(ah);
  let cone = sh.cones.get(ckey);
  if (!cone) sh.cones.set(ckey, (cone = new THREE.ConeGeometry(ah * 0.34, ah, 8)));
  const glow = new THREE.Color(0xffffff).lerp(col, 0.15);
  const amat = new THREE.MeshBasicMaterial({
    color: power ? 0xffe9a8 : glow,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    opacity: 0.7,
    blending: THREE.AdditiveBlending
  });
  const outl = new THREE.MeshBasicMaterial({
    color: col,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    opacity: 0.8,
    blending: THREE.AdditiveBlending
  });
  P.runs.forEach(run => {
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
  // engineering mode: the data of the pieces (Ø and flow of a pipe, cross-section and current of a cable) from the program's numbers
  if (flowFxState.mode === 'eng' && uiHooks.flowInfoOf) {
    const byId = new Map(S.ents.map(e => [e.id, e]));
    let n = 0;
    for (const run of P.runs) {
      if (!run.known || run.len < 400 || n >= 10) continue;
      const e = byId.get(run.id),
        I = e && uiHooks.flowInfoOf(e);
      if (!I || !I.tag) continue;
      const mid = pointAt(run, run.len / 2);
      g.add(labelSprite(mid, I.tag, '', P.col || '#4a8ef0', true));
      n++;
    }
  }
  return g;
}
/** The point of a run at the distance s from its start (mm, [x, y, z]). */
function pointAt(run, s) {
  let i = 1;
  while (i < run.cum.length - 1 && run.cum[i] < s) i++;
  const a = run.pts[i - 1],
    b = run.pts[i],
    L = run.cum[i] - run.cum[i - 1] || 1,
    f = Math.max(0, Math.min(1, (s - run.cum[i - 1]) / L));
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}
/** Puts the arrows in place for the time t (seconds): along the runs by the speed of the flow, still when the animation is off. */
export function flowFxTick(now, cam) {
  const F = flowFxState;
  const t = F.anim ? now / 1000 : 0;
  F.t = t;
  FX_T.value = t % 3600;
  if (F.external) flowFxFaults();
  if (!F.group && !F.fgroup) return;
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
  flowFxScale(cam, now);
}
/** Fraction of the view height an arrow / a label / a fault mark takes on the screen, and how far it may differ from its drawn size. */
const FX_ARROW = 0.022,
  FX_LABEL = 0.055,
  FX_MARK = 0.075,
  FX_MIN = 0.35,
  FX_MAX = 3;
/**
 * Keeps the arrows and the labels at a steady size on the screen: scaled by the distance to the camera (the base size
 * is the drawn one, the factor stays within FX_MIN…FX_MAX). `cam` — the camera of the view (AR passes its own, the 3D window uses its own).
 * The fault marks pulse with `now` (ms).
 */
function flowFxScale(cam, now) {
  const F = flowFxState;
  cam = cam || V3.cam;
  if (!(F.group || F.fgroup) || !cam || typeof THREE === 'undefined' || !V3.root) return;
  V3.root.updateMatrixWorld();
  const inv = new THREE.Matrix4().copy(V3.root.matrixWorld).invert();
  const c = new THREE.Vector3();
  cam.getWorldPosition(c);
  c.applyMatrix4(inv);
  // the camera is taken into the model units (in AR the model sits in a 0.001 scaled group), distances come out in them
  const k = 2 * Math.tan(((cam.fov || 45) * Math.PI) / 360);
  const f = (d, share, base) => Math.max(FX_MIN, Math.min(FX_MAX, (d * k * share) / base));
  for (const m of F.markers) m.m.scale.setScalar(f(m.m.position.distanceTo(c), FX_ARROW, m.ah));
  for (const sp of F.labels.concat(F.mlabels)) {
    const z = f(sp.position.distanceTo(c), FX_LABEL, sp.userData.size[1]);
    sp.scale.set(sp.userData.size[0] * z, sp.userData.size[1] * z, 1);
  }
  const pulse = 1 + 0.1 * Math.sin((now || 0) / 180);
  for (const sp of F.marks) {
    const z = f(sp.position.distanceTo(c), FX_MARK, sp.userData.size[1]) * pulse;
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
  flowFxFaults();
}
/** True when the object of the element is on the screen (not hidden, not turned fully transparent by the layers of AR). */
function seen(id) {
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
  const key = documentState.docVer + ':' + F.mode + ':' + paths.map(P => P.ids[0]).join(',');
  if (key === F.allKey) return;
  flowFxDispose();
  F.allKey = key;
  if (!paths.length) return;
  const g = new THREE.Group();
  g.userData.fx = true;
  const sh = { mats: new Map(), cones: new Map() };
  for (const P of paths.slice(0, 60)) g.add(flowFxBuild(P, true, sh));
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
/**
 * Faults of an element from the checks of the project: a pipe or a cable with a remark (warning or error), a «Не подключено» remark
 * of any element. Returns [{ lvl, msg, p }]; nothing is computed here — the last result of the checks is read through the hooks.
 */
export function flowFxFaultsOf(id) {
  const I = uiHooks.issuesNow ? uiHooks.issuesNow() : [];
  const e = S.ents.find(x => x.id === id);
  if (!e) return [];
  return I.filter(i => i.id === id && faultKind(e, i));
}
/** True when the issue `i` of the element `e` is a fault of a network the effect shows. */
function faultKind(e, i) {
  if (/^Не подключено/.test(i.msg)) return true;
  // a pipe or a cable route is an element that has a flow path (the tracers are registered by the blocks)
  return (i.lvl === 'bad' || i.lvl === 'warn') && !!uiHooks.flowPathOf && !!uiHooks.flowPathOf(e);
}
/** Canvas of the fault mark: a red disc with a light ring and a warning triangle, a soft red glow round it. */
function faultCanvas() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(64, 64, 14, 64, 64, 62);
  gr.addColorStop(0, 'rgba(255,60,50,.55)');
  gr.addColorStop(1, 'rgba(255,60,50,0)');
  x.fillStyle = gr;
  x.fillRect(0, 0, 128, 128);
  x.beginPath();
  x.arc(64, 64, 36, 0, Math.PI * 2);
  x.fillStyle = '#e5352b';
  x.fill();
  x.lineWidth = 5;
  x.strokeStyle = 'rgba(255,255,255,.9)';
  x.stroke();
  x.fillStyle = '#fff';
  x.beginPath();
  x.moveTo(64, 44);
  x.lineTo(82, 78);
  x.lineTo(46, 78);
  x.closePath();
  x.fill();
  x.fillStyle = '#e5352b';
  x.fillRect(62, 56, 4, 12);
  x.fillRect(62, 70, 4, 4);
  return c;
}
/**
 * Marks of the faults (AR): a red mark with the warning icon on the place of each fault — a line with no source (from the flow
 * path), a pipe or a cable with a remark of the checks, a «Не подключено» port. In the engineering mode the mark carries
 * the first words of the remark. Rebuilt when the document, the checks, the mode or the layers change; gone when AR is left.
 */
function flowFxFaults() {
  const F = flowFxState;
  const want = F.external && typeof THREE !== 'undefined' && V3.inited && uiHooks.issuesNow;
  if (!want) {
    if (F.fgroup) {
      release(F.fgroup);
      F.fgroup = null;
      F.marks = [];
      F.mlabels = [];
      F.fkey = '';
      F.fIss = null;
    }
    F.vAt = 0;
    return;
  }
  // the checks of the project are asked for once the AR view has settled (they are computed in the idle slices, not in the first frames)
  if (!F.vAt) F.vAt = performance.now();
  if (
    performance.now() - F.vAt > 2500 &&
    uiHooks.issuesFresh &&
    !uiHooks.issuesFresh() &&
    F.vReq !== documentState.docVer
  ) {
    F.vReq = documentState.docVer;
    if (uiHooks.validateSoon) uiHooks.validateSoon(false);
  }
  const I = uiHooks.issuesNow();
  const key = documentState.docVer + ':' + F.mode + ':' + (F.path ? F.path.ids[0] : '') + ':' + F.allKey.length;
  if (I === F.fIss && key === F.fkey) return;
  F.fIss = I;
  F.fkey = key;
  release(F.fgroup);
  F.fgroup = null;
  F.marks = [];
  F.mlabels = [];
  const byId = new Map(S.ents.map(e => [e.id, e]));
  const list = [],
    got = new Set();
  const add = (id, p, msg) => {
    if (got.has(id) || list.length >= 24) return;
    got.add(id);
    list.push({ p, msg });
  };
  for (const i of I) {
    const e = byId.get(i.id);
    if (!e || !visible(e) || !faultKind(e, i) || !seen(e.id)) continue;
    let z = i.p && i.p.z != null ? i.p.z : e.z || 0;
    {
      // the height of the route at the place of the remark
      const P = uiHooks.flowPathOf && uiHooks.flowPathOf(e);
      let best = Infinity;
      if (P)
        for (const run of P.runs)
          for (const q of run.pts) {
            const d = Math.hypot(q[0] - i.p.x, q[1] - i.p.y);
            if (d < best) {
              best = d;
              z = q[2];
            }
          }
    }
    add(e.id, [i.p.x, i.p.y, z], i.msg);
  }
  // a line that has no source (the flow path says so): the mark at the beginning of its first piece, once per network
  const doneN = new Set();
  for (const e of S.ents) {
    if (doneN.has(e.id) || !visible(e)) continue;
    const P = uiHooks.flowPathOf(e);
    if (!P) continue;
    for (const id of P.ids) doneN.add(id);
    if (P.noSource && P.runs.length && P.ids.some(seen)) add('src' + P.ids[0], P.runs[0].pts[0], P.noSourceText || '');
  }
  if (!list.length) return;
  const g = new THREE.Group();
  g.userData.fx = true;
  const tex = new THREE.CanvasTexture(faultCanvas());
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true });
  for (const f of list) {
    const sp = new THREE.Sprite(mat);
    sp.center.set(0.5, 0.5);
    sp.scale.set(420, 420, 1);
    sp.position.set(f.p[0], f.p[1], f.p[2] + 80);
    sp.renderOrder = 14;
    sp.userData.fx = true;
    sp.userData.size = [420, 420];
    sp.userData.msg = f.msg;
    F.marks.push(sp);
    g.add(sp);
    if (F.mode === 'eng' && f.msg && F.mlabels.length < 8) {
      const t = f.msg.length > 38 ? f.msg.slice(0, 37) + '…' : f.msg;
      const lb = labelSprite(f.p, t, '', '#ff5a4f', true, F.mlabels);
      lb.position.z += 330;
      g.add(lb);
    }
  }
  F.fgroup = g;
  V3.root.add(g);
  req3();
}
/**
 * Sets the viewing mode: 'view' (no flow, the selected path stays lit), 'run' (the flow runs, all networks on show),
 * 'eng' (the flow runs, the data of the pieces and the texts of the faults). Returns the mode now.
 */
export function flowFxMode(m) {
  const F = flowFxState;
  if (m !== 'view' && m !== 'run' && m !== 'eng') m = 'run';
  if (F.mode === m) return m;
  F.mode = m;
  F.anim = m !== 'view';
  const b = $('#bFlow');
  if (b) b.textContent = F.anim ? 'Течение' : 'Течение: выкл';
  // everything built is built again for the mode (the data tags, the overview, the marks)
  const P = F.path;
  flowFxDispose();
  F.allKey = '';
  F.fkey = '';
  if (P && typeof THREE !== 'undefined' && V3.inited) {
    F.group = flowFxBuild(P);
    V3.root.add(F.group);
  } else flowFxAll();
  flowFxFaults();
  if (F.anim && F.group && !F.loop && !F.external) F.loop = requestAnimationFrame(flowFxLoop);
  else flowFxTick(performance.now());
  req3();
  if (uiHooks.log)
    uiHooks.log(
      m === 'view'
        ? 'Течение: обзор, анимация выключена, путь остаётся подсвеченным'
        : m === 'eng'
          ? 'Течение: инженерный режим — данные участков и неисправности'
          : 'Течение: работа системы, анимация включена'
    );
  return m;
}
/** Turns the animation of the flow on or off (the path stays shown); returns the new state. */
export function flowFxToggle() {
  flowFxMode(flowFxState.anim ? 'view' : 'run');
  return flowFxState.anim;
}
/* applySel3D (build.js) asks the effect through the hooks: the dimming of the other objects and the path of the selection */
uiHooks.flowFxDims = flowFxDims;
uiHooks.flowFxSync = flowFxSync;
