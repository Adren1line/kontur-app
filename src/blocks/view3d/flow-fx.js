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
import { GLOW, glowLayout, glowLen, glowStep, pulseClock, pulseGain, pulseLife, pulseSpeed } from './flow-glow.js';
import { V3, req3 } from './scene.js';

/**
 * State of the effect: `hl` — the highlight of the path on the selection is on (the master switch: off — no path, no dimming, no
 * glow, no flow); `anim` — the glow moves (bands, flashes); `path` — the path on show; `external` — somebody else calls `flowFxTick`
 * (AR); `glows` — the particle clouds the frame loop drives; `seed` — seed of the flash intervals; `freeze` — a frozen time (tests,
 * pictures), null when the time runs, `flashAge` — the frozen age of the flash, s; `reduced` — the system asks for less motion: the glow stands still.
 */
export const flowFxState = {
  hl: true,
  anim: true,
  mode: 'run',
  path: null,
  group: null,
  glows: [],
  seed: GLOW.seed,
  freeze: null,
  flashAge: null,
  reduced: false,
  t: 0,
  loop: 0,
  lastDraw: 0,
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
  // the layer of a simulation (flowFxSim): its group, its labels, the factor of its time (0 — a pause) and its own time, s
  simGroup: null,
  simLabels: [],
  simRate: 1,
  simT: 0,
  simAt: 0,
  vReq: -1,
  vAt: 0
};

/** The time of the shaders, s: one object shared by all the materials of the effect. */
const FX_T = { value: 0 };
/** Shared uniforms of the glow: the strength of the light (AR), the smallest and the largest sprite on the screen, px. */
const FX_AR = { value: 1 };
const FX_MINPX = { value: 3 };
const FX_MAXPX = { value: 120 };
/** Sprite width on the screen (px) from which the light fades towards the camera (the glow of a line seen from very near is not a wall of light). */
const FX_NEAR = { value: 80 };

/** True when the object of the element `id` must be dimmed because a path is on show and the element is not on it. */
function flowFxDims(id) {
  const P = flowFxState.hl ? flowFxState.path : null;
  if (!P) return false;
  return !(P.ids.includes(id) || (P.touch || []).includes(id));
}
/** Flat materials of the bodies of the path lines, by the colour of the system and the selection. */
const BODY_MATS = new Map();
/**
 * Material of the body of a line of the path on show (a pipe or a cable of `P.ids`), or null for any other element. The body stays solid in
 * the colour of the system, unlit, one colour over all its parts (the dark marking strips and the clips do not show as dark marks) — it is the core of
 * the glow cloud; the selected line has a lighter core, so the choice is seen on the scene, not only in the card.
 * @param {number} id element id
 * @param {boolean} sel the element is selected
 * @returns {object|null} THREE.MeshBasicMaterial
 */
function flowFxBody(id, sel) {
  const P = flowFxState.hl ? flowFxState.path : null;
  if (!P || !P.ids.includes(id) || typeof THREE === 'undefined') return null;
  const key = (P.col || '#4a8ef0') + (sel ? '|s' : '|n');
  let m = BODY_MATS.get(key);
  if (!m) {
    const c = new THREE.Color(P.col || '#4a8ef0');
    if (sel) c.lerp(new THREE.Color('#ffffff'), 0.55);
    m = new THREE.MeshBasicMaterial({ color: c.convertSRGBToLinear(), side: THREE.DoubleSide });
    BODY_MATS.set(key, m);
  }
  return m;
}
/* The glow of a line is a cloud of soft round sprites (THREE.Points) along the axis of the drawn element, added together (no depth,
   no faces): the size of a sprite follows the distance, so a thin pipe far away stays a clear line and near the camera keeps its width. */
const GLOW_VS = `uniform float uSize;uniform float uStep;uniform float uK;uniform float uTime;uniform float uPer;uniform float uSpd;uniform float uBand;uniform float uGain;
uniform float uAR;uniform float uNear;uniform float uMinPx;uniform float uMaxPx;attribute float aS;attribute float aP;varying float vI;varying float vW;
void main(){
vec4 mv=modelViewMatrix*vec4(position,1.0);
float sc=length(modelViewMatrix[0].xyz);
float k=sc*uK/max(-mv.z,1e-3);
float px=uSize*k;
float sp=uStep*k;
float f=min(max(max(px,5.0*sp),uMinPx),uMaxPx);
float comp=pow(min(1.0,px/f),0.6);
float joined=clamp(f/(5.0*sp),0.0,1.0);comp*=joined*joined;
float nearF=clamp(uNear/max(px,1.0),0.0,1.0);comp*=nearF*nearF;
float band=1.0-uBand+uBand*(0.5+0.5*cos(6.2831853*(aS/uPer-uTime*uSpd)));
vI=uGain*uAR*band*comp*(1.0+aP*2.2);vW=aP;
gl_PointSize=min(f*(1.0+0.9*aP),uMaxPx);
gl_Position=projectionMatrix*mv;}`;
const GLOW_FS = `uniform vec3 uCol;varying float vI;varying float vW;
void main(){
vec2 c=gl_PointCoord-0.5;float r2=dot(c,c)*4.0;if(r2>=1.0)discard;
float fall=(1.0-r2);fall*=fall;
float halo=exp(-r2*5.0)*fall;float core=exp(-r2*14.0);
float a=clamp((halo*0.5+core*0.7)*vI*0.32,0.0,1.0);
vec3 col=mix(uCol,vec3(1.0,0.93,0.72),clamp(vW,0.0,1.0));
col=mix(col,vec3(1.0),clamp(core*(0.2+vW*0.8),0.0,1.0));
gl_FragColor=vec4(col*a*1.25,a*0.85);}`;
/**
 * Shader material of the glow: one per system colour and sprite size, shared by the paths of one build (`sh.mats`). The sprites are
 * soft (a gaussian profile): the light adds up on a dark background and tints a light one, nothing is written to the depth buffer.
 * @param {object} sh the shared things of one build: { mats: Map }
 * @param {object} col THREE.Color of the system
 * @param {number} size diameter of a sprite, mm
 * @param {number} step distance between the particles along the line, mm (the shader keeps the sprites joined: the size on the screen is at least 5 steps)
 * @param {number} gain brightness of the steady glow
 * @param {boolean} band true: bands of light run along the line (pipes)
 * @param {number} speed factor of the speed of the bands (from the load of the line)
 */
function flowGlowMat(sh, col, size, step, gain, band, speed) {
  const key = [col.getHexString(), Math.round(size), Math.round(step), gain.toFixed(2), band ? 1 : 0, speed || 1].join(
    '|'
  );
  let m = sh.mats.get(key);
  if (!m) {
    m = new THREE.ShaderMaterial({
      uniforms: {
        uCol: { value: col.clone() },
        uSize: { value: size },
        uStep: { value: step },
        uK: { value: 800 },
        uTime: FX_T,
        uPer: { value: GLOW.bandLen },
        uSpd: { value: (GLOW.bandSpeed / GLOW.bandLen) * (speed || 1) },
        uBand: { value: band && !flowFxState.reduced ? GLOW.bandDepth : 0 },
        uGain: { value: gain },
        // shared by all the materials: over the camera picture (AR) the light is a little stronger and the sprites are not smaller
        uAR: FX_AR,
        uNear: FX_NEAR,
        uMinPx: FX_MINPX,
        uMaxPx: FX_MAXPX
      },
      vertexShader: GLOW_VS,
      fragmentShader: GLOW_FS,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor
    });
    sh.mats.set(key, m);
  }
  return m;
}
/**
 * Sets the shared uniforms of the glow for the renderer that draws it: the largest sprite is below the point size the device can draw
 * (a sprite cut by the limit would turn into a square), the strength and the smallest sprite follow the AR mode (`external`).
 * @param {object} r THREE.WebGLRenderer
 */
function flowFxLimits(r) {
  let lim = 64;
  try {
    const gl = r.getContext();
    lim = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1] || lim;
  } catch (err) {
    /* the limit stays small */
  }
  FX_MAXPX.value = Math.max(8, Math.min(GLOW.maxPx, lim * 0.98));
  FX_AR.value = flowFxState.external ? GLOW.arGain : 1;
  FX_MINPX.value = flowFxState.external ? GLOW.minPxAR : GLOW.minPx;
  FX_NEAR.value = flowFxState.external ? GLOW.nearPxAR : GLOW.nearPx;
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
  // the clouds of the paths share their materials: each is released once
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
  flowFxState.glows = [];
  flowFxState.labels = [];
}
/** Opaque-ish scalar 0…1 of the load of a path: the program's number (`P.act`) or the middle when it has none. */
const actOf = P => (typeof P.act === 'number' ? P.act : 0.5);
/**
 * Builds the glow of a path: a cloud of particles along the axes of its runs, the colour of the system (`glow` in the list of the state
 * keeps what the frame loop animates). Returns the Points object, or null when the path has no length.
 * @param {object} P the FlowPath
 * @param {boolean} lite the overview of all networks: thinner and dimmer
 * @param {object} sh the shared things of one build: { mats: Map, mul: factor of the step that keeps the particle budget }
 */
function flowGlowBuild(P, lite, sh) {
  const power = P.kind === 'power';
  const col = new THREE.Color(P.col || '#4a8ef0');
  const act = actOf(P);
  const step = (power ? GLOW.stepWire : GLOW.step) * (sh.mul || 1) * (lite ? 1.25 : 1);
  const L = glowLayout(P, step);
  if (!L.count) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(L.pos, 3));
  geo.setAttribute('aS', new THREE.Float32BufferAttribute(L.s, 1));
  const aP = new THREE.Float32BufferAttribute(new Float32Array(L.count), 1);
  aP.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aP', aP);
  const size = step * (power ? 6 : 5);
  // a dark system colour (sewage) needs more light to read on a light background
  // the brightness and the speed follow the load of the line (`P.act`): the design flow of water, the current of a group
  const gain = (power ? 0.65 + 0.6 * act : (0.7 + 0.35 * act) * (P.kind === 'sewer' ? 2.1 : 1)) * (lite ? 0.36 : 1);
  const speed = Math.round((0.55 + 1.2 * act) * 4) / 4;
  const mat = flowGlowMat(sh, col, size, step, gain, !power, speed);
  const pts = new THREE.Points(geo, mat);
  pts.renderOrder = 8;
  pts.frustumCulled = false;
  pts.userData.fx = true;
  pts.userData.glow = true;
  // the size of the sprite on the screen comes from the camera and the drawing buffer of the renderer that draws it (3D window or AR)
  pts.onBeforeRender = (r, sc, cam) => {
    const h = r.getDrawingBufferSize(new THREE.Vector2()).y;
    mat.uniforms.uK.value = h / (2 * Math.tan(((cam.fov || 45) * Math.PI) / 360));
    flowFxLimits(r);
  };
  const gl = {
    pts,
    aP,
    L,
    power,
    key: P.sys,
    born: -1,
    lit: false,
    v: pulseSpeed(L.dmax),
    life: pulseLife(L.dmax),
    clock: power ? pulseClock(flowFxState.seed, P.sys) : null
  };
  flowFxState.glows.push(gl);
  return pts;
}
/**
 * Builds the effect group of a path: the glow cloud, and (not lite) the labels of the sources and the sinks;
 * in the engineering mode also the data tags of its pieces.
 * @param {object} P the FlowPath
 * @param {boolean} lite the overview of all networks: thinner, no labels
 * @param {object} sh the shared things of the build: { mats: Map, mul }
 */
function flowFxBuild(P, lite, sh) {
  sh = sh || { mats: new Map(), mul: flowGlowMul([P]) };
  const g = new THREE.Group();
  g.userData.fx = true;
  for (const run of P.runs) {
    run.cum = [0];
    for (let i = 1; i < run.pts.length; i++)
      run.cum.push(run.cum[i - 1] + Math.hypot(...run.pts[i].map((v, k) => v - run.pts[i - 1][k])));
    run.len = run.cum[run.cum.length - 1];
  }
  const cloud = flowGlowBuild(P, lite, sh);
  if (cloud) g.add(cloud);
  if (lite) return g;
  // a line with no source: the label says so (the glow does not run, the direction is unknown)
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
/**
 * The particle budget factor of a set of paths: 1 while all fit into the budget of the screen (desktop / phone in AR), more when the
 * lines are longer — the particles then stand farther from each other (and are larger), so the picture stays the same.
 */
function flowGlowMul(paths) {
  let tot = 0;
  for (const P of paths) for (const r of P.runs) tot += glowLen(r.pts);
  const limit = flowFxState.external ? GLOW.maxPhone : GLOW.maxDesktop;
  return Math.max(1, glowStep(tot, GLOW.step, limit) / GLOW.step);
}
/** Number of the particles of the glow on the screen now (all the clouds of the effect). */
export function flowFxParticles() {
  return flowFxState.glows.reduce((n, g) => n + g.L.count, 0);
}
/**
 * Sets the glow for the time: the bands of light that run along a pipe and the white flashes on a cable (the pulse of a circuit goes from
 * the panel to every consumer and back). With `reduced` (prefers-reduced-motion) or the animation off the glow stands still.
 * `now` is in ms; with a frozen time (`flowFxFreeze`) the flash of every circuit has that age in s.
 */
export function flowFxTick(now, cam) {
  const F = flowFxState;
  const still = !F.anim || F.reduced;
  const t = F.freeze != null ? F.freeze : still ? 0 : now / 1000;
  F.t = t;
  FX_T.value = t % 3600;
  // the time of the simulation layer runs by its own factor (a pause, ×0,5, ×4); a frozen time is taken as it is
  if (F.freeze != null) F.simT = F.freeze;
  else if (!still && F.simGroup) F.simT += Math.min(0.25, Math.max(0, (now - F.simAt) / 1000)) * F.simRate;
  F.simAt = now;
  SIM_T.value = F.simT % 3600;
  if (F.external) flowFxFaults();
  if (!F.group && !F.fgroup && !F.simGroup) return;
  for (const g of F.glows) {
    if (!g.power) continue;
    if (g.born < 0) g.born = t;
    const tl = F.freeze != null ? F.freeze : t - g.born;
    const tau =
      F.flashAge != null
        ? F.flashAge <= g.life
          ? F.flashAge
          : -1
        : still && F.freeze == null
          ? -1
          : g.clock.at(tl, g.life);
    if (tau < 0) {
      if (g.lit) {
        g.aP.array.fill(0);
        g.aP.needsUpdate = true;
        g.lit = false;
      }
      continue;
    }
    const a = g.aP.array;
    for (const r of g.L.ranges) {
      for (let k = r.from; k < r.to; k++) a[k] = pulseGain(g.L.s[k], r.leaves, tau, g.v);
    }
    g.aP.needsUpdate = true;
    g.lit = true;
  }
  flowFxScale(cam, now);
}
/**
 * Freezes the time of the effect: the bands of the pipes stand at the time `t` (s) and, when `age` is given, every circuit shows its
 * flash at that age (s from its start; 0 — it leaves the panel). `t = null` lets the time run again. For tests and pictures.
 * @param {number|null} t time of the bands, s
 * @param {number} [age] age of the flash, s
 */
export function flowFxFreeze(t, age) {
  const F = flowFxState;
  F.freeze = t == null ? null : +t;
  F.flashAge = t == null || age == null ? null : +age;
  flowFxTick(F.freeze != null ? F.freeze * 1000 : performance.now());
  req3();
}
/** Fraction of the view height a label / a fault mark takes on the screen, and how far it may differ from its drawn size. */
const FX_LABEL = 0.055,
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
  if (!(F.group || F.fgroup || F.simGroup) || !cam || typeof THREE === 'undefined' || !V3.root) return;
  V3.root.updateMatrixWorld();
  const inv = new THREE.Matrix4().copy(V3.root.matrixWorld).invert();
  const c = new THREE.Vector3();
  cam.getWorldPosition(c);
  c.applyMatrix4(inv);
  // the camera is taken into the model units (in AR the model sits in a 0.001 scaled group), distances come out in them
  const k = 2 * Math.tan(((cam.fov || 45) * Math.PI) / 360);
  const f = (d, share, base) => Math.max(FX_MIN, Math.min(FX_MAX, (d * k * share) / base));
  for (const sp of F.labels.concat(F.mlabels, F.simLabels)) {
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
/** Redraws a second of the moving glow in the 3D window. */
const FX_FPS = 30;
/** Internal frame loop of the 3D window while the glow moves (AR runs its own frames and calls flowFxTick). */
function flowFxLoop() {
  const F = flowFxState;
  F.loop = 0;
  if (!(F.group || F.simGroup) || !F.anim || F.reduced || F.external || F.freeze != null) return;
  // a paused simulation with no path on show needs no frames
  if (!F.group && !F.simRate) return;
  const now = performance.now();
  // the bands run by the clock, not by the frame: at most FX_FPS redraws a second (a full render of the model each time)
  if (now - F.lastDraw >= 1000 / FX_FPS - 1) {
    F.lastDraw = now;
    flowFxTick(now);
    req3();
  }
  F.loop = requestAnimationFrame(flowFxLoop);
}
/* ---- the layer of a simulation: the water in the pipes by a calculated field ---- */
/** The time of the simulation layer (its own: a pause and a factor of the speed). */
const SIM_T = { value: 0 };
/** The colours of the states of a piece of a simulation: no flow, in the norm, close to the limit, a breach. */
const SIM_COL = { idle: '#7f8a96', ok: '#2f9bff', warn: '#ffb020', bad: '#ff4040' };
/** The period of the running bands of the water, mm. */
const SIM_PER = 420;
const SIM_VS = `attribute vec3 aCol;attribute float aS;attribute float aV;attribute float aStill;varying vec3 vCol;varying float vS;varying float vV;varying float vStill;
void main(){vCol=aCol;vStill=aStill;vS=aS;vV=aV;
gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`;
const SIM_FS = `uniform float uTime;varying vec3 vCol;varying float vS;varying float vV;varying float vStill;
void main(){float ph=vS/${SIM_PER}.0-uTime*vV*1000.0/${SIM_PER}.0;
float run=0.5+0.5*cos(6.2831853*ph);run*=run;
float band=mix(run,0.6+0.12*sin(uTime*2.2),vStill);
vec3 c=mix(vCol*0.55,mix(vCol,vec3(1.0),0.6),band*(1.0-vStill*0.5));
gl_FragColor=vec4(c,mix(0.72+0.25*band,0.86,vStill));}`;
/**
 * The mesh data of the water of one leg a → b of a piece: a prism of the section of a round pipe of the radius r filled to `fill` (0…1) — a level leg
 * shows the level of the water, a vertical one a core of the flow. Appends to the arrays of `G` ({ pos, col, s, v, still, idx }).
 */
function simLeg(G, a, b, r, fill, col, s0, v, still) {
  const ax = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const L = ax.length();
  if (L < 0.5) return s0;
  ax.multiplyScalar(1 / L);
  const vert = Math.hypot(ax.x, ax.y) < 0.5;
  // the frame of the section: up — the vertical across the axis, side — across both
  const up = vert ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1).addScaledVector(ax, -ax.z).normalize();
  const side = new THREE.Vector3().crossVectors(ax, up);
  const prof = [];
  const N = 9;
  if (vert) {
    const rr = r * Math.sqrt(Math.max(0.12, Math.min(1, fill || 0.3)));
    for (let k = 0; k < N; k++) prof.push([Math.cos((k / N) * 6.2831853) * rr, Math.sin((k / N) * 6.2831853) * rr]);
  } else {
    const f = Math.max(0.04, Math.min(1, fill));
    const th = Math.acos(1 - 2 * f); // half of the central angle of the wetted arc
    for (let k = 0; k <= N; k++) {
      const t = -th + (2 * th * k) / N;
      prof.push([Math.sin(t) * r, -Math.cos(t) * r]);
    }
  }
  const base = G.pos.length / 3,
    n = prof.length;
  for (const [end, sv] of [
    [a, s0],
    [b, s0 + L]
  ])
    for (const [x, y] of prof) {
      G.pos.push(end[0] + side.x * x + up.x * y, end[1] + side.y * x + up.y * y, end[2] + side.z * x + up.z * y);
      G.col.push(col.r, col.g, col.b);
      G.s.push(sv);
      G.v.push(v);
      G.still.push(still ? 1 : 0);
    }
  for (let k = 0; k < n; k++) {
    const k2 = (k + 1) % n;
    G.idx.push(base + k, base + k2, base + n + k, base + k2, base + n + k2, base + n + k);
  }
  for (let k = 1; k < n - 1; k++) G.idx.push(base, base + k + 1, base + k, base + n, base + n + k, base + n + k + 1);
  return s0 + L;
}
/**
 * Shows the layer of a simulation over the scene (null — removes it): the water in the pieces and the marks of the errors. The layer does not depend on
 * the path on show; its bands run with the velocity of every piece by the clock of the effect (flowFxTick, flowFxFreeze, the wish for less motion).
 * @param {{segs:Array<{pts:number[][],r:number,fill:number,v:number,st:string,still?:boolean}>,marks?:Array<{at:number[],l1:string,l2?:string,sev:string}>}|null} o
 *   segs — pts in the level (mm) along the flow, r — the inner radius (mm), fill — h/d, v — m/s, st — 'idle' | 'ok' | 'warn' | 'bad', still — standing water
 * @returns {{segs:number,marks:number}|null} what is drawn
 */
export function flowFxSim(o) {
  const F = flowFxState;
  if (F.simGroup) release(F.simGroup);
  F.simGroup = null;
  F.simLabels = [];
  if (!o || typeof THREE === 'undefined' || !V3.inited) {
    req3();
    return null;
  }
  const g = new THREE.Group();
  g.userData.fx = true;
  const G = { pos: [], col: [], s: [], v: [], still: [], idx: [] };
  let n = 0;
  for (const sg of o.segs || []) {
    if (!(sg.fill > 0) && !sg.still) continue;
    const col = new THREE.Color(SIM_COL[sg.st] || SIM_COL.ok);
    let s0 = 0;
    for (let k = 1; k < sg.pts.length; k++)
      s0 = simLeg(G, sg.pts[k - 1], sg.pts[k], sg.r, sg.fill, col, s0, sg.still ? 0 : sg.v || 0, !!sg.still);
    n++;
  }
  if (G.idx.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(G.pos, 3));
    geo.setAttribute('aCol', new THREE.Float32BufferAttribute(G.col, 3));
    geo.setAttribute('aS', new THREE.Float32BufferAttribute(G.s, 1));
    geo.setAttribute('aV', new THREE.Float32BufferAttribute(G.v, 1));
    geo.setAttribute('aStill', new THREE.Float32BufferAttribute(G.still, 1));
    geo.setIndex(G.idx);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: SIM_T },
      vertexShader: SIM_VS,
      fragmentShader: SIM_FS,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const m = new THREE.Mesh(geo, mat);
    m.renderOrder = 9;
    m.frustumCulled = false;
    m.userData.fx = true;
    m.userData.sim = true;
    g.add(m);
  }
  for (const k of o.marks || []) {
    const sp = labelSprite(k.at, k.l1, k.l2 || '', SIM_COL[k.sev] || SIM_COL.bad, true, F.simLabels);
    sp.userData.simMark = true;
    g.add(sp);
  }
  F.simGroup = g;
  V3.root.add(g);
  F.simAt = performance.now();
  flowFxTick(F.simAt);
  if (!F.loop && !F.external) F.loop = requestAnimationFrame(flowFxLoop);
  req3();
  return { segs: n, marks: F.simLabels.length };
}
/** Sets the factor of the time of the simulation layer: 0 — a pause, 0,5, 1, 4. */
export function flowFxSimRate(k) {
  const F = flowFxState;
  F.simRate = Math.max(0, +k || 0);
  F.simAt = performance.now();
  if (F.simGroup && !F.loop && !F.external) F.loop = requestAnimationFrame(flowFxLoop);
  req3();
}
/** Shows the path (null — hides it): the glow and the labels over the scene, the rest of the model dimmed. With the highlight off nothing is shown. */
export function flowFxShow(P) {
  const F = flowFxState;
  if (!F.hl) P = null;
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
  if (flowFxState.hl && S.sel.size === 1) {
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
 * Overview of the flows (nothing is selected, the highlight, the overview and the animation are on): the light of every visible
 * network of the model — each network once, without labels and without dimming; rebuilt when the document or the layers change.
 */
function flowFxAll() {
  const F = flowFxState;
  const want = F.hl && F.overview && F.anim && !F.path && typeof THREE !== 'undefined' && V3.inited;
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
  const key =
    documentState.docVer +
    ':' +
    (uiHooks.flowEpoch ? uiHooks.flowEpoch() : 0) +
    ':' +
    F.mode +
    ':' +
    paths.map(P => P.ids[0]).join(',');
  if (key === F.allKey) return;
  flowFxDispose();
  F.allKey = key;
  if (!paths.length) return;
  const g = new THREE.Group();
  g.userData.fx = true;
  const shown = paths.slice(0, 60);
  const sh = { mats: new Map(), mul: flowGlowMul(shown) };
  for (const P of shown) g.add(flowFxBuild(P, true, sh));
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
  flowFxSave();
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
/** Key of the user's choice in the browser (not in the project): { hl, anim }. */
const FX_PREF = 'kontur.flowfx';
/** Saves the switches of the effect for this user (a browser without storage just forgets them). */
function flowFxSave() {
  try {
    localStorage.setItem(FX_PREF, JSON.stringify({ hl: flowFxState.hl, anim: flowFxState.mode !== 'view' }));
  } catch (err) {
    /* private window, blocked storage: the choice lives until the page is closed */
  }
}
/** The label of the button of the highlight switch: the state is in the text and in `aria-pressed`. */
function flowFxButtons() {
  const f = $('#bFlow');
  if (f) f.textContent = flowFxState.anim ? 'Течение' : 'Течение: выкл';
  const b = $('#bFlowHl');
  if (b) {
    b.textContent = flowFxState.hl ? '◎ Подсветка трасс' : '◎ Подсветка трасс: выкл';
    b.setAttribute('aria-pressed', flowFxState.hl ? 'true' : 'false');
  }
}
/**
 * Turns the highlight of pipes and cables on or off (the master switch; `on` omitted — the other way round). Off: the path of the
 * selection, its glow and flow, the overview of the networks and the dimming of the rest are gone and the selection and the editing work
 * as without the effect; on: the path of the selection comes back. The choice is kept in the browser. Returns the new state.
 * @param {boolean} [on]
 * @returns {boolean}
 */
export function flowFxHighlight(on) {
  const F = flowFxState;
  const want = on == null ? !F.hl : !!on;
  if (want === F.hl) {
    flowFxButtons();
    return F.hl;
  }
  F.hl = want;
  if (!want) {
    flowFxDispose();
    F.path = null;
    F.allKey = '';
    applySel3D();
    req3();
  } else if (V3.inited) {
    F.allKey = '';
    flowFxSync();
  }
  flowFxSave();
  flowFxButtons();
  if (uiHooks.log)
    uiHooks.log(
      want ? 'Подсветка трасс включена' : 'Подсветка трасс выключена: выбор труб и проводов без подсветки пути'
    );
  return F.hl;
}
/** Takes the saved choice of the user and the system wish for less motion (called once when the module loads). */
function flowFxInit() {
  const F = flowFxState;
  try {
    const v = JSON.parse(localStorage.getItem(FX_PREF) || 'null');
    if (v && typeof v === 'object') {
      if (v.hl === false) F.hl = false;
      if (v.anim === false) {
        F.mode = 'view';
        F.anim = false;
      }
    }
  } catch (err) {
    /* no storage or a broken record: the defaults stay */
  }
  try {
    const q = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
    if (q) {
      F.reduced = !!q.matches;
      const on = ev => {
        F.reduced = !!ev.matches;
        flowFxTick(performance.now());
        req3();
      };
      if (q.addEventListener) q.addEventListener('change', on);
    }
  } catch (err) {
    /* no matchMedia (a test host): the motion stays */
  }
}
flowFxInit();
/* applySel3D (build.js) asks the effect through the hooks: the dimming of the other objects and the path of the selection */
uiHooks.flowFxDims = flowFxDims;
uiHooks.flowFxBody = flowFxBody;
uiHooks.flowFxSync = flowFxSync;
