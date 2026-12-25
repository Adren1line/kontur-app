/**
 * blocks/views/ar/ar
 *
 * Дополненная реальность в браузере телефона, без приложений и сервера.
 *
 * Привязка: на плане ставятся три точки по полу (команда AR-ТОЧКИ, A, B, C). На объекте телефон наводится
 * перекрестием на эти же точки на полу — по трём отметкам находятся положение телефона, поворот модели и высота,
 * на которой держат телефон.
 *
 * Отслеживание:
 *  - гироскоп (любой телефон): ориентация из датчиков, как в 360° фото; перемещение — джойстик, шаги
 *    (акселерометр) или быстрое уточнение по одной точке;
 *  - WebXR (Android Chrome с ARCore): полное отслеживание положения, точки берутся с найденного пола;
 *  - GPS (заготовка): положение по координатам точки A и направлению на север; точность 3–10 м.
 *
 * В режиме AR: прозрачность групп слоёв, показ фаз, свойства объекта по касанию, заметки с отметкой на плане
 * (blocks/views/ar/ar-notes). Нужен HTTPS (или файл, открытый локально) и разрешение на камеру и датчики.
 */
import { S, documentState, ensureLayer, phaseMode, uiHooks, view } from '../../../core/document.js';
import { TFONT, ctx } from '../../../core/env.js';
import { P, dist, fmt, plural } from '../../../core/geom.js';
import { changed, pushUndo } from '../../../core/history.js';
import { entsPush, entsSet, newId } from '../../../core/model-api.js';
import { query } from '../../../core/query.js';
import { XT } from '../../../core/xt.js';
import { groupName } from '../../../ui/browser-panel.js';
import { LSW_GROUPS } from '../../../ui/layer-switch.js';
import { byId } from '../../building/index.js';
import { defineTools, startCmd } from '../../commands/index.js';
import { setPhaseMode } from '../../drafting/index.js';
import { esc, escNum, log, openWindow } from '../../uikit/index.js';
import { dirty, w2s } from '../../view2d/index.js';
import {
  V3,
  applySel3D,
  disposeObj,
  flowFxHighlight,
  flowFxMode,
  flowFxOverview,
  flowFxShow,
  flowFxState,
  flowFxSync,
  flowFxTick,
  flowFxToggle,
  glRatio,
  glRegister,
  glTouch,
  hoverFxSet,
  init3D,
  lodApply,
  sync3D
} from '../../view3d/index.js';
import { catPreset, sceneVis, vwExtra } from '../views.js';
import { arFocusTick, arSelectFocus } from './ar-focus.js';

/* ---------- settings and anchors ---------- */
export function arCfg() {
  if (!S.x.ar) S.x.ar = { eye: 1.45, fov: 63, stride: 0.7, steps: true, layerOp: {}, geo: null };
  return S.x.ar;
}
const ARN = ['A', 'B', 'C'];
/** The three anchors of the current level, in order A, B, C (or fewer). */
function arAnchors() {
  return ARN.map(n => S.ents.find(e => e.type === 'arpt' && e.n === n)).filter(Boolean);
}
XT.arpt = {
  layer: 'Аннотации',
  anno: true,
  prims: e => [{ t: 's', a: P(e.p.x - 150, e.p.y), b: P(e.p.x + 150, e.p.y) }],
  dist: (e, p) => dist(e.p, p),
  keys: e => [{ p: e.p, k: 'ins' }],
  sample: e => [e.p],
  map: (n, e, f) => {
    n.p = f(e.p);
  },
  grips: (e, set, mv) => [{ p: e.p, apply: mv(e.p) }],
  draw(e, color, o, ghost) {
    const s = w2s(e.p);
    ctx.save();
    ctx.globalAlpha = ghost ? 0.6 : 1;
    ctx.fillStyle = o && o.sel ? '#2f7de1' : '#e0457b';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x - 8, s.y - 16);
    ctx.lineTo(s.x + 8, s.y - 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(s.x, s.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = `700 10px ${TFONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(e.n || '?', s.x, s.y - 11);
    if (view.k > 0.03) {
      ctx.fillStyle = '#e0457b';
      ctx.font = `600 10px ${TFONT}`;
      ctx.textAlign = 'left';
      ctx.fillText('AR ' + (e.n || ''), s.x + 10, s.y - 4);
    }
    ctx.restore();
  },
  k3: () => null,
  group: e => 'Точка привязки AR ' + (e.n || ''),
  spec() {}
};
function mkArPts() {
  const pts = [];
  return {
    name: 'arpt',
    base: () => pts[pts.length - 1] || null,
    prompt: () =>
      `Точки привязки AR: точка ${ARN[pts.length]} на полу (углы, колонны, дверные проёмы — то, что видно на объекте):`,
    onPoint(p) {
      pts.push(p);
      if (pts.length < 3) return;
      const area =
        Math.abs((pts[1].x - pts[0].x) * (pts[2].y - pts[0].y) - (pts[2].x - pts[0].x) * (pts[1].y - pts[0].y)) / 2;
      pushUndo();
      entsSet(S.ents.filter(e => e.type !== 'arpt'));
      pts.forEach((q, i) => entsPush({ id: newId(), type: 'arpt', n: ARN[i], p: q, layer: ensureLayer('Аннотации') }));
      changed();
      log(
        area < 1e6
          ? 'Точки AR поставлены, но лежат почти на одной линии: привязка будет неточной. Лучше треугольник со сторонами от 2 м.'
          : 'Точки AR A, B, C поставлены. На телефоне: кнопка «AR» — наведите перекрестие на эти точки на полу.'
      );
      return 'end';
    },
    onEnter: () => 'end'
  };
}

/* ---------- math ---------- */
/**
 * Best similarity transform F ≈ s·R(φ)·M + t of 2D point pairs (Umeyama): { s, phi, tx, ty, rms }.
 * Points are [[x, y]].
 */
function arSolve(M, F) {
  const n = M.length;
  const cm = [0, 0],
    cf = [0, 0];
  for (let i = 0; i < n; i++) {
    cm[0] += M[i][0] / n;
    cm[1] += M[i][1] / n;
    cf[0] += F[i][0] / n;
    cf[1] += F[i][1] / n;
  }
  let a = 0,
    b = 0,
    mm = 0;
  for (let i = 0; i < n; i++) {
    const mx = M[i][0] - cm[0],
      my = M[i][1] - cm[1],
      fx = F[i][0] - cf[0],
      fy = F[i][1] - cf[1];
    a += mx * fx + my * fy;
    b += mx * fy - my * fx;
    mm += mx * mx + my * my;
  }
  const phi = Math.atan2(b, a);
  const c = Math.cos(phi),
    sn = Math.sin(phi);
  const s = mm > 0 ? (a * c + b * sn) / mm : 1;
  const tx = cf[0] - s * (c * cm[0] - sn * cm[1]),
    ty = cf[1] - s * (sn * cm[0] + c * cm[1]);
  let e2 = 0;
  for (let i = 0; i < n; i++) {
    const x = s * (c * M[i][0] - sn * M[i][1]) + tx,
      y = s * (sn * M[i][0] + c * M[i][1]) + ty;
    e2 += (x - F[i][0]) ** 2 + (y - F[i][1]) ** 2;
  }
  return { s, phi, tx, ty, rms: Math.sqrt(e2 / n) };
}
/** Plan point (mm) in GPS terms: offset in metres east / north from the geo anchor, turned by the plan north. */
function arGeoToPlan(geo, lat, lon, a0) {
  const R = 6378137;
  const dN = ((lat - geo.lat) * Math.PI * R) / 180;
  const dE = ((lon - geo.lon) * Math.PI * R * Math.cos((geo.lat * Math.PI) / 180)) / 180;
  // geo.north — direction of north on the plan, degrees from +X counter-clockwise
  const nr = ((geo.north ?? 90) * Math.PI) / 180;
  const ex = Math.sin(nr),
    ey = -Math.cos(nr); // east is 90° clockwise from north
  return P(a0.x + (dE * ex + dN * Math.cos(nr)) * 1000, a0.y + (dE * ey + dN * Math.sin(nr)) * 1000);
}

/* ---------- the AR session ---------- */
/** A clean state of the AR session: every field a session may touch, so that nothing of the previous one survives. */
const freshAR = () => ({
  on: false,
  starting: false,
  mode: 'gyro', // gyro | xr | free (no sensors: drag to look)
  el: null,
  video: null,
  stream: null,
  r: null,
  scene: null,
  cam: null,
  world: null,
  pins: null,
  reticle: null,
  rootParent: null,
  ori: null,
  screenAng: 0,
  yaw: 0,
  pitch: 0,
  yawOff: 0,
  pos: [0, 1.45, 0],
  calib: null,
  solved: null,
  tool: 'look', // look | info | note
  joy: null,
  joyC: null,
  xr: null,
  hitSrc: null,
  hit: null,
  gps: null,
  heading0: null,
  panel: null,
  focus: null,
  focusT: 0,
  info: null,
  plaqueKey: '',
  perm: '',
  permHide: false,
  camOk: false,
  camErr: '',
  oriN: 0,
  oriRel: false,
  sensorQ: null,
  sensor: null,
  sensMsg: false,
  msgEl: null,
  foot: null,
  raf: 0,
  lastT: 0,
  drawKey: '',
  drawT: 0,
  drawEnd: 0,
  drawCost: 0,
  drawn: false,
  kickUntil: 0
});
const AR = freshAR();
/** Session counter: every await of the start checks that its session is still the current one (an exit or a new start bumps it). */
let SID = 0;
/** Puts every field of the session back to its initial value (the object itself stays: tests and the focus module hold it). */
function resetAR() {
  for (const k of Object.keys(AR)) delete AR[k];
  Object.assign(AR, freshAR());
  ST.up = false;
  ST.t = 0;
}
const Toff = () => new THREE.Matrix4().set(0.001, 0, 0, 0, 0, 0, 0.001, 0, 0, -0.001, 0, 0, 0, 0, 0, 1);
/** Model point (mm, plan) → model in three units (m, Y up), before the calibration. */
const m3 = p => [p.x / 1000, -p.y / 1000];

function el(tag, cls, html) {
  const d = document.createElement(tag);
  if (cls) d.className = cls;
  if (html != null) d.innerHTML = html;
  return d;
}
function arCss() {
  if (document.getElementById('arCss')) return;
  const st = el('style');
  st.id = 'arCss';
  st.textContent = `
#arView{position:fixed;inset:0;z-index:200;background:#000;color:#fff;font:14px var(--f-ui,system-ui,sans-serif);touch-action:none;user-select:none;-webkit-user-select:none;overflow:hidden}
#arView video,#arView canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
#arView,#arView *{touch-action:none}
#arView .arpanel{touch-action:pan-y}
#arView .arstat{position:absolute;left:10px;top:calc(env(safe-area-inset-top,0px) + 106px);font-size:11.5px;font-weight:600;background:rgba(0,0,0,.45);border-radius:8px;padding:4px 8px;max-width:70%;border:0;color:#fff;font-family:inherit;text-align:left}
#arView .arperm{position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);border:0;border-radius:16px;padding:16px 22px;background:#0a84ff;color:#fff;font-weight:700;font-size:16px;line-height:1.25;font-family:inherit;box-shadow:0 8px 30px rgba(0,0,0,.4);max-width:80%}
#arView .arstat.bad{background:rgba(255,69,58,.85)}
#arView .arbar{position:absolute;left:0;right:0;top:0;display:flex;gap:6px;align-items:center;padding:calc(env(safe-area-inset-top,0px) + 8px) 10px 8px;background:linear-gradient(rgba(0,0,0,.55),rgba(0,0,0,0));flex-wrap:wrap}
#arView .arbtn{border:0;border-radius:999px;padding:8px 13px;background:rgba(30,30,34,.72);color:#fff;font-weight:600;min-height:32px;font-size:13px;font-family:inherit;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
#arView .arbtn.on{background:#0a84ff}
#arView .arbtn.warn{background:#ff9f0a;color:#111}
#arView .arcross{position:absolute;left:50%;top:50%;width:44px;height:44px;margin:-22px 0 0 -22px;pointer-events:none}
#arView .arcross::before,#arView .arcross::after{content:'';position:absolute;background:#fff;box-shadow:0 0 3px #000}
#arView .arcross.hit::before,#arView .arcross.hit::after{background:#4cc3ff}
#arView{--g-bg:rgba(24,27,32,.88);--g-fg:#e9ecf0;--g-mut:#a1a1a6;--g-line:rgba(255,255,255,.22);--g-cell:rgba(255,255,255,.07);--g-in:#2c2c30;--g-solid:rgba(28,28,32,.97)}
@supports (color:color-mix(in srgb,red 50%,blue)){#arView{--g-bg:color-mix(in srgb,var(--panel,#1e2227) 80%,transparent);--g-fg:var(--fg,#e9ecf0);--g-mut:var(--muted,#a1a1a6);--g-line:color-mix(in srgb,var(--fg,#fff) 24%,transparent);--g-cell:color-mix(in srgb,var(--fg,#fff) 8%,transparent);--g-in:var(--panel2,#2c2c30);--g-solid:color-mix(in srgb,var(--panel,#1e2227) 97%,transparent)}}
#arView .arseg{display:flex;flex:none;gap:0;padding:2px;border-radius:999px;background:rgba(20,22,26,.6);border:1px solid rgba(255,255,255,.2);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
#arView .arseg .arbtn{display:inline-flex;align-items:center;gap:5px;background:transparent;backdrop-filter:none;-webkit-backdrop-filter:none;padding:6px 10px}
#arView .arseg .arbtn.on{background:#0a84ff;box-shadow:0 0 12px rgba(10,132,255,.55)}
#arView .arhover{position:absolute;left:146px;right:10px;bottom:calc(env(safe-area-inset-bottom,0px) + 14px);background:var(--g-bg);color:var(--g-fg);border:1px solid var(--g-line);box-shadow:0 8px 28px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.12);border-radius:16px;padding:10px 12px;font-size:13px;backdrop-filter:blur(14px) saturate(1.3);-webkit-backdrop-filter:blur(14px) saturate(1.3);max-height:40%;overflow:auto}
@media(min-width:700px){#arView .arhover{left:auto;width:min(460px,calc(100% - 160px))}}
#arView .arh-t{justify-content:flex-start}
#arView .arh-tt{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
#arView .arh-ic{flex:none;display:grid;place-items:center;width:38px;height:38px;border-radius:12px;color:var(--c,#4a8ef0);background:color-mix(in srgb,var(--c,#4a8ef0) 18%,transparent);border:1px solid color-mix(in srgb,var(--c,#4a8ef0) 55%,transparent);box-shadow:0 0 14px color-mix(in srgb,var(--c,#4a8ef0) 45%,transparent)}
#arView .arh-ic.power{color:#ffb020;border-color:rgba(255,176,32,.6);background:rgba(255,176,32,.16);box-shadow:0 0 14px rgba(255,176,32,.45)}
#arView .arhover .pill{flex:none;background:#0a84ff;color:#fff;border-radius:999px;padding:2px 8px;font-size:11px;font-weight:700}
#arView .arh-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;margin-top:7px}
#arView .arh-cell{display:flex;flex-direction:column;gap:0;padding:4px 8px;border-radius:10px;background:var(--g-cell);border:1px solid var(--g-line);min-width:0}
#arView .arh-cell i{font-style:normal;font-size:11px;color:var(--g-mut)}
#arView .arh-cell b{font-size:12.5px;font-weight:700;overflow-wrap:anywhere;line-height:1.2}
#arView .arh-cell.bad{border-color:#ff453a;background:rgba(255,69,58,.14)}
#arView .arh-fault{display:flex;gap:7px;align-items:flex-start;margin-top:7px;padding:6px 8px;border-radius:10px;font-size:12px;font-weight:600;color:#fff;background:rgba(229,53,43,.88);box-shadow:0 0 14px rgba(229,53,43,.4)}
#arView .arh-fault svg{flex:none;margin-top:1px}
#arView .arh-l{font-size:12.5px}
#arView .arhover .arbtn{background:var(--g-cell);color:var(--g-fg);border:1px solid var(--g-line);padding:6px 11px;font-size:12.5px}
#arView .arhover .arbtn.on{background:#0a84ff;border-color:#0a84ff;color:#fff}
#arView .arhover[hidden]{display:none}
#arView .arh-t{display:flex;gap:8px;align-items:center;justify-content:space-between;font-size:14px}
#arView .arh-l{margin-top:3px}
#arView .arhover .muted{color:var(--g-mut);font-size:12px}
#arView .arhover .row{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
#arView .arcross::before{left:21px;top:0;width:2px;height:44px}
#arView .arcross::after{top:21px;left:0;height:2px;width:44px}
#arView .armsg{position:absolute;left:12px;right:12px;bottom:calc(env(safe-area-inset-bottom,0px) + var(--ar-msgb,206px));max-height:calc(50% - var(--ar-msgb,206px) - 36px);overflow:hidden;text-align:center;font-weight:600;font-size:15px;font-family:inherit;text-shadow:0 1px 3px #000;pointer-events:none}
#arView .arfoot{position:absolute;left:0;right:0;bottom:0;display:flex;justify-content:center;gap:8px;padding:10px 10px calc(env(safe-area-inset-bottom,0px) + 14px);background:linear-gradient(rgba(0,0,0,0),rgba(0,0,0,.55));flex-wrap:wrap}
#arView .arbig{border:0;border-radius:999px;padding:13px 22px;background:#fff;color:#111;font-weight:700;font-size:15px;font-family:inherit}
#arView .arjoy{position:absolute;left:18px;bottom:calc(env(safe-area-inset-bottom,0px) + 86px);width:112px;height:112px;border-radius:50%;background:rgba(255,255,255,.14);border:1.5px solid rgba(255,255,255,.45)}
#arView .arjoy i{position:absolute;left:36px;top:36px;width:40px;height:40px;border-radius:50%;background:rgba(255,255,255,.8)}
#arView .arpanel{position:absolute;right:10px;top:var(--ar-top,140px);width:min(330px,calc(100% - 20px));max-height:calc(100% - var(--ar-top,140px) - var(--ar-bot,16px));overflow:auto;box-sizing:border-box;background:var(--g-bg);color:var(--g-fg);border:1px solid var(--g-line);box-shadow:0 8px 28px rgba(0,0,0,.35);border-radius:16px;padding:12px;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);font-size:13px}
#arView .arpanel h4{margin:0 0 8px;font-size:14px}
#arView .arpanel label{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:6px 0}
#arView .arpanel input[type=range]{width:140px;accent-color:#0a84ff}
#arView .arpanel select,#arView .arpanel textarea,#arView .arpanel input[type=number],#arView .arpanel input[type=text]{background:var(--g-in);color:var(--g-fg);border:0;border-radius:8px;padding:6px 8px;font-family:inherit;font-size:13px}
#arView .arpanel textarea{width:100%;min-height:70px;box-sizing:border-box}
#arView .arpanel .row{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
#arView .arpanel .muted{color:var(--g-mut);font-size:12px}
#arView .arnote{padding:8px 0;border-top:1px solid rgba(255,255,255,.12)}
#arView .arnote b{font-weight:650}
#arView .pill{display:inline-block;border-radius:999px;padding:1px 8px;font-size:11px;font-weight:700;margin-right:6px}
#arView [hidden]{display:none!important}
#arView .arpanel img{display:block;max-width:100%;max-height:150px;object-fit:cover}
#arView .arpanel>.row:last-child{position:sticky;bottom:-12px;margin:8px -12px -12px;padding:8px 12px 12px;background:var(--g-solid)}
@media (orientation:landscape) and (max-height:560px){
#arView .arbar{flex-wrap:nowrap;overflow-x:auto;gap:4px;padding:calc(env(safe-area-inset-top,0px) + 4px) 8px 4px;scrollbar-width:none}
#arView .arbtn,#arView .arseg .arbtn{padding:6px 8px;font-size:12px;white-space:nowrap;flex:none}
#arView .arstat{max-width:46%;font-size:11px;padding:3px 7px}
#arView .arpanel{top:var(--ar-bar,50px);bottom:8px;right:calc(env(safe-area-inset-right,0px) + 8px);max-height:none;width:min(340px,46%);padding:10px}
#arView .arpanel>.row:last-child{bottom:-10px;margin:8px -10px -10px;padding:8px 10px 10px}
#arView .arpanel textarea{min-height:44px}
#arView .arpanel img{max-height:80px}
#arView .armsg{bottom:auto;top:var(--ar-top,90px);max-height:calc(50% - var(--ar-top,90px) - 30px);font-size:13px}
#arView.haspanel .armsg{right:calc(min(340px,46%) + 22px)}
#arView.haspanel .arhover{right:calc(min(340px,46%) + 22px)}
#arView .arhover{max-height:45%;padding:8px 10px}
#arView .arjoy{bottom:calc(env(safe-area-inset-bottom,0px) + 12px)}
}
`;
  document.head.appendChild(st);
}
function msg(t) {
  if (AR.msgEl) AR.msgEl.textContent = t || '';
}
/** Lights the button of the viewing mode in the bar and the «Течение» button of the card. */
function modeBtns() {
  if (!AR.el) return;
  const F = flowFxState;
  AR.el.querySelectorAll('.arseg [data-fm]').forEach(x => x.classList.toggle('on', x.dataset.fm === F.mode));
  AR.el.querySelectorAll('.arhover [data-ar="flow"]').forEach(x => x.classList.toggle('on', F.anim));
}
function setBtns() {
  if (!AR.el) return;
  AR.el.querySelectorAll('[data-art]').forEach(b => b.classList.toggle('on', b.dataset.art === AR.tool));
  const c = AR.el.querySelector('[data-ar="calib"]');
  if (c) {
    c.classList.toggle('warn', !!AR.calib);
    c.textContent = AR.calib ? 'Привязка…' : AR.solved ? 'Привязка ✓' : 'Привязка';
  }
  // the label may wrap the bar into another row: the status line goes under it again
  status();
}

/** Stops the camera of the AR session (the tab is hidden or being left); the session stays open. */
function arCamPause() {
  if (AR.stream) {
    AR.stream.getTracks().forEach(t => t.stop());
    AR.stream = null;
  }
}
/** The camera follows the visibility of the tab: off while hidden, on again when the AR view is shown. */
async function arCamVis() {
  if (document.hidden) return arCamPause();
  if (!AR.on || AR.mode === 'xr' || AR.stream || !AR.camOk || !AR.video) return;
  try {
    const s = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
      audio: false
    });
    if (!AR.on || document.hidden) return s.getTracks().forEach(t => t.stop());
    AR.stream = s;
    AR.video.srcObject = s;
    await AR.video.play().catch(() => {});
  } catch (_) {}
}
/** Opens AR. Must be called from a click (iOS asks for the sensors only in a user gesture). */
export async function arStart() {
  if (AR.on || AR.starting) return;
  // one XR view at a time: the VR session owns the model root and the renderer
  if (uiHooks.vrOn && uiHooks.vrOn()) {
    log('Сначала выйдите из VR', true);
    return;
  }
  if (typeof THREE === 'undefined') {
    log('AR: 3D-библиотека не загружена. Откройте автономный файл программы или проверьте интернет.', true);
    return;
  }
  const A = arAnchors();
  if (A.length < 3) {
    log(
      'AR: сначала поставьте на плане три точки привязки по полу — команда AR-ТОЧКИ (раздел «Виды», группа «Объект (AR)»)',
      true
    );
    // on a phone the command line is easy to miss: say it in a window and offer to place the points
    if (typeof window !== 'undefined' && window.confirm) {
      const ok = window.confirm(
        `Для AR нужны три точки привязки на полу (A, B, C), сейчас ${A.length} из 3.\n\n` +
          'Поставьте их на плане в местах, которые легко найти в комнате (углы, дверной проём). Поставить сейчас?'
      );
      if (ok) startCmd('arpt');
    }
    return;
  }
  const C = arCfg();
  // the flag goes up before the first await: a second tap while the sensors are asked starts nothing
  resetAR();
  AR.starting = true;
  const my = ++SID;
  // sensors permission (iOS 13+): only inside the click
  let perm = '';
  try {
    const asks = [];
    if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission)
      asks.push(DeviceOrientationEvent.requestPermission());
    if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission)
      asks.push(DeviceMotionEvent.requestPermission());
    // both requests go out inside the same tap (iOS forgets the tap after the first await)
    const res = await Promise.all(asks.map(a => a.catch(() => 'denied')));
    if (res.includes('denied')) perm = 'denied';
  } catch (err) {
    perm = 'denied';
  }
  if (my !== SID) return;
  try {
    init3D();
    sync3D(true);
  } catch (err) {
    AR.starting = false;
    log('AR: не удалось запустить 3D (WebGL) на этом устройстве', true);
    return;
  }
  arCss();
  AR.on = true;
  AR.starting = false;
  AR.perm = perm;
  AR.pos = [0, C.eye, 0];
  const v = el('div');
  v.id = 'arView';
  v.innerHTML = `<video playsinline muted autoplay></video><div class="arcross"></div>
<div class="arbar"><button class="arbtn" data-ar="exit">✕ Выход</button><button class="arbtn" data-ar="calib">Привязка</button><button class="arbtn" data-ar="pick">Выбрать</button><button class="arbtn" data-ar="notehere">+ Заметка</button><button class="arbtn" data-ar="notes">Заметки</button><button class="arbtn" data-ar="layers">Слои</button><div class="arseg" role="group" aria-label="Режим просмотра"><button class="arbtn" data-ar="fmode" data-fm="view"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4 7.5v9L12 21l8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/></svg>Обзор</button><button class="arbtn on" data-ar="flow" data-fm="run"><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M7 4.5v15l12-7.5z"/></svg>Работа системы</button><button class="arbtn" data-ar="fmode" data-fm="eng"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg>Инженерный</button></div><button class="arbtn" data-ar="more">Ещё</button></div>
<button class="arstat" data-ar="check"></button><button class="arperm" data-ar="perm" hidden>Разрешить датчики поворота</button><div class="armsg"></div><div class="arjoy"><i></i></div><div class="arfoot"></div>`;
  document.body.appendChild(v);
  AR.el = v;
  AR.video = v.querySelector('video');
  AR.msgEl = v.querySelector('.armsg');
  AR.foot = v.querySelector('.arfoot');
  // 3D: our renderer draws the model's scene root inside a calibrated group (one renderer for the life of the page: a new one per entry leaks WebGL contexts)
  const r = arRenderer();
  v.insertBefore(r.domElement, v.querySelector('.arcross'));
  AR.r = r;
  const sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight(0xffffff, 0xc4c9cf, 1.05));
  const sun = new THREE.DirectionalLight(0xffffff, 0.6);
  sun.position.set(3, 8, 5);
  sc.add(sun);
  const world = new THREE.Group();
  world.matrixAutoUpdate = false;
  world.matrix.copy(Toff());
  world.matrixWorldNeedsUpdate = true;
  sc.add(world);
  AR.rootParent = V3.root.parent;
  world.add(V3.root);
  const pins = new THREE.Group();
  world.add(pins);
  AR.scene = sc;
  AR.world = world;
  AR.pins = pins;
  const cam = new THREE.PerspectiveCamera(C.fov || 63, window.innerWidth / window.innerHeight, 0.05, 300);
  cam.rotation.order = 'YXZ';
  AR.cam = cam;
  // floor marker for WebXR
  const ret = new THREE.Mesh(
    new THREE.RingGeometry(0.07, 0.1, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  ret.visible = false;
  sc.add(ret);
  AR.reticle = ret;
  flowFxState.external = true;
  flowFxOverview(true);
  applyLayerOps();
  if (uiHooks.arPins) uiHooks.arPins(pins);
  bindUi();
  // camera: after every await the session is checked, a stream of a session that is gone is stopped at once
  const camMsg = [];
  let stream = null;
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia)
      throw Object.assign(new Error('no mediaDevices'), { name: window.isSecureContext ? 'NoApi' : 'Insecure' });
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
      audio: false
    });
    if (my !== SID || !AR.on) {
      stream.getTracks().forEach(t => t.stop());
      return;
    }
    AR.stream = stream;
    AR.video.srcObject = stream;
    AR.camOk = true;
    await AR.video.play().catch(() => {});
    if (my !== SID || !AR.on) return;
    // a hidden tab does not keep the camera on: stopped on hide, started again on return (SEC-18)
    document.addEventListener('visibilitychange', arCamVis);
    window.addEventListener('pagehide', arCamPause);
  } catch (err) {
    if (my !== SID || !AR.on) {
      if (stream) stream.getTracks().forEach(t => t.stop());
      return;
    }
    AR.video.style.background = '#3a3d42';
    AR.camErr = camReason(err);
    camMsg.push('Камера недоступна: ' + AR.camErr + '. Пока — модель без камеры.');
  }
  // sensors
  AR.ori = null;
  AR.oriN = 0;
  AR.oriRel = false;
  AR.yawOff = 0;
  AR.sensorQ = null;
  window.addEventListener('deviceorientation', onOri, true);
  window.addEventListener('deviceorientationabsolute', onOriAbs, true);
  window.addEventListener('devicemotion', onMotion, true);
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  startSensor();
  AR.mode = 'gyro';
  startFree();
  AR.raf = requestAnimationFrame(arLoop);
  AR.camOk = !!AR.stream;
  status();
  // the reason the camera is off stays on the screen first; the hint of the free view comes after it
  if (camMsg.length) {
    msg(camMsg[0]);
    setTimeout(() => {
      if (!(my === SID && AR.on && !AR.calib && AR.msgEl && AR.msgEl.textContent === camMsg[0])) return;
      msg(FREE_HINT);
      setTimeout(
        () => my === SID && AR.on && !AR.calib && AR.msgEl && AR.msgEl.textContent === FREE_HINT && msg(''),
        9000
      );
    }, 8000);
  }
  noNetsHint(my);
  setTimeout(() => {
    if (my === SID && AR.on && !AR.ori && !AR.sensorQ && AR.mode === 'gyro') {
      AR.mode = 'free';
      AR.sensMsg = true;
      status();
      // the reason the camera is off stays first (the status line already tells about the sensors)
      if (AR.msgEl && /^Камера недоступна/.test(AR.msgEl.textContent)) return;
      msg(
        'Датчики поворота не отвечают: ведите пальцем по экрану, чтобы осмотреться. ' + (AR.calib ? calibText() : '')
      );
    }
  }, 2000);
}
/** With the flow on and no network in the project, the arrows have nothing to show: say so (the hint of the free view comes back after a few seconds). */
function noNetsHint(my) {
  const F = flowFxState;
  if (!AR.on || !F.anim || !F.overview || F.nets !== 0 || (my != null && AR.camErr)) return;
  const t = 'В проекте нет сетей';
  msg(t);
  setTimeout(() => {
    if (!AR.on || (my != null && my !== SID) || !AR.msgEl || AR.msgEl.textContent !== t) return;
    msg(AR.calib ? calibText() : FREE_HINT);
  }, 4000);
}
/** The reason the camera did not start, in words: the refusal, no https, no camera, no API. */
function camReason(err) {
  const n = (err && err.name) || '';
  if (n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError')
    return 'доступ к камере запрещён';
  if (n === 'Insecure') return 'страница открыта не по https';
  if (n === 'NotFoundError' || n === 'OverconstrainedError' || n === 'DevicesNotFoundError') return 'камера не найдена';
  if (n === 'NotReadableError') return 'камеру занимает другое приложение';
  if (n === 'NoApi') return 'браузер не даёт доступ к камере';
  return 'камера не запустилась';
}
let ARR = null;
/** The one renderer of the AR view, created on the first entry and kept: a lost context drops it so that the next entry makes a new one. */
/** The one WebGL renderer of the AR and VR views (created on demand, kept in the context pool as 'ar'; the VR session turns `xr` on it). */
export function arRenderer() {
  if (!ARR) {
    const r = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    r.domElement.style.background = 'transparent';
    // the pool releases it a few seconds after the AR view is closed (its canvas leaves the page)
    glRegister(r, 'ar', {
      onLost: () => {
        if (ARR === r) ARR = null;
      },
      onRelease: () => {
        if (ARR === r) ARR = null;
      }
    });
    ARR = r;
  }
  ARR.setPixelRatio(glRatio(2, false));
  glTouch(ARR);
  ARR.setSize(window.innerWidth, window.innerHeight);
  return ARR;
}
function arStop() {
  SID++;
  if (!AR.on) {
    AR.starting = false;
    return;
  }
  AR.on = false;
  cancelAnimationFrame(AR.raf);
  if (AR.xr) AR.xr.end().catch(() => {});
  if (AR.sensor)
    try {
      AR.sensor.stop();
    } catch (err) {}
  window.removeEventListener('deviceorientation', onOri, true);
  window.removeEventListener('deviceorientationabsolute', onOriAbs, true);
  window.removeEventListener('devicemotion', onMotion, true);
  window.removeEventListener('resize', onResize);
  window.removeEventListener('orientationchange', onResize);
  if (AR.gps != null) navigator.geolocation.clearWatch(AR.gps);
  document.removeEventListener('visibilitychange', arCamVis);
  window.removeEventListener('pagehide', arCamPause);
  if (AR.stream) AR.stream.getTracks().forEach(t => t.stop());
  if (AR.video) AR.video.srcObject = null;
  // the model root goes back to the 3D window, materials back to normal
  hoverFxSet(null);
  restoreLayerOps();
  compFree();
  if (AR.rootParent) AR.rootParent.add(V3.root);
  V3.root.matrixAutoUpdate = true;
  if (AR.r) {
    AR.r.xr.enabled = false;
    AR.r.setAnimationLoop(null);
  }
  if (AR.pins)
    while (AR.pins.children.length) {
      const c = AR.pins.children.pop();
      if (c.material && c.material.map) c.material.map.dispose();
      if (c.material) c.material.dispose();
    }
  if (AR.el) AR.el.remove();
  flowFxState.external = false;
  flowFxOverview(false);
  flowFxShow(null);
  resetAR();
  applySel3D();
  flowFxSync();
  dirty();
}
function onResize() {
  if (!AR.r) return;
  AR.r.setSize(window.innerWidth, window.innerHeight);
  AR.cam.aspect = window.innerWidth / window.innerHeight;
  AR.cam.updateProjectionMatrix();
  status();
  // the sizes of a turned phone arrive a moment after the event
  const my = SID;
  setTimeout(() => {
    if (my !== SID || !AR.on) return;
    AR.r.setSize(window.innerWidth, window.innerHeight);
    AR.cam.aspect = window.innerWidth / window.innerHeight;
    AR.cam.updateProjectionMatrix();
    status();
  }, 350);
}
/**
 * Places what floats over the picture: the panels start under the button bar and the status, end above the plaque of the object,
 * the hint stays clear of the crosshair (CSS variables of #arView, the rest is in arCss).
 */
function arLayout() {
  const v = AR.el;
  if (!v) return;
  const vr = v.getBoundingClientRect();
  const bar = v.querySelector('.arbar'),
    st = v.querySelector('.arstat'),
    hv = v.querySelector('.arhover');
  const bb = bar ? bar.getBoundingClientRect().bottom - vr.top : 0;
  const sb = st && !st.hidden && st.offsetHeight ? st.getBoundingClientRect().bottom - vr.top : 0;
  const hh = hv && !hv.hidden ? hv.offsetHeight + 14 : 0;
  v.style.setProperty('--ar-bar', Math.round(bb + 6) + 'px');
  v.style.setProperty('--ar-top', Math.round(Math.max(bb, sb) + 6) + 'px');
  v.style.setProperty('--ar-bot', Math.round(hh ? hh + 8 : 16) + 'px');
  v.style.setProperty('--ar-msgb', Math.round(Math.max(206, hh + 14)) + 'px');
  v.classList.toggle('haspanel', !!v.querySelector('.arpanel'));
}
uiHooks.arLayout = arLayout;

/* ---------- sensors: device orientation → camera, steps ---------- */
function onOri(ev, abs) {
  if (ev.alpha == null && ev.beta == null) return;
  if (abs !== true && ev.type === 'deviceorientation') AR.oriRel = true;
  AR.ori = { a: ev.alpha || 0, b: ev.beta || 0, g: ev.gamma || 0, abs: ev.absolute, hd: ev.webkitCompassHeading };
  AR.oriN = (AR.oriN || 0) + 1;
  if (AR.mode === 'free') {
    AR.mode = 'gyro';
    status();
  }
  if (AR.oriN === 1) status();
  sensorsBack();
}
/** The sensors answered after all: the «do not respond» message goes away, the gyro mode is back. */
function sensorsBack() {
  if (!AR.sensMsg) return;
  AR.sensMsg = false;
  if (AR.msgEl && /^Датчики поворота не отвечают/.test(AR.msgEl.textContent)) msg('');
  status();
}
/** Some Android browsers send only the absolute (compass) event: use it if the relative one is silent. */
function onOriAbs(ev) {
  if (AR.oriRel) return;
  onOri(ev, true);
}
/** Chrome on Android: the orientation sensor API, if the classic event does not come. */
function startSensor() {
  try {
    if (typeof RelativeOrientationSensor === 'undefined') return;
    const sn = new RelativeOrientationSensor({ frequency: 60, referenceFrame: 'screen' });
    sn.addEventListener('reading', () => {
      if (AR.ori) return; // the classic event works: use it
      const q = sn.quaternion;
      // sensor frame (screen, Z up) → three (Y up): turn by −90° about X
      const s = new THREE.Quaternion(q[0], q[1], q[2], q[3]);
      AR.sensorQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2).multiply(s);
      if (AR.mode === 'free') {
        AR.mode = 'gyro';
        status();
      }
      sensorsBack();
    });
    sn.addEventListener('error', () => {});
    sn.start();
    AR.sensor = sn;
  } catch (err) {}
}
/** The state of the camera and the sensors, shown in the corner. */
function status() {
  const el_ = AR.el && AR.el.querySelector('.arstat');
  if (!el_) return;
  // under the button bar, however many rows it wrapped into on a narrow screen
  const bar = AR.el.querySelector('.arbar');
  if (bar && bar.offsetHeight) el_.style.top = bar.offsetHeight + 4 + 'px';
  const gy = AR.ori || AR.sensorQ;
  const inFrame = window.top !== window.self;
  const t = [
    AR.camOk ? 'Камера ✓' : 'Камера ✕' + (AR.camErr ? ` (${AR.camErr})` : ''),
    AR.mode === 'xr' ? 'WebXR ✓' : gy ? 'Гироскоп ✓' : AR.mode === 'free' ? 'Гироскоп ✕ — поворот пальцем' : 'Гироскоп…'
  ].join(' · ');
  let hint = '';
  if (!gy && AR.mode === 'free')
    hint =
      AR.perm === 'denied'
        ? ' Доступ к датчикам запрещён: разрешите «Движение и ориентация» в настройках браузера.'
        : inFrame
          ? ' Страница открыта внутри другого приложения — датчики и камера ему не даются. Откройте файл программы прямо в Chrome или Safari.'
          : ' Нужен https или локальный файл.';
  el_.textContent = t + hint + (!gy && AR.mode === 'free' ? ' Подробнее ›' : '');
  el_.classList.toggle('bad', !gy && AR.mode === 'free');
  const pb = AR.el.querySelector('.arperm');
  if (pb) pb.hidden = !!gy || AR.mode !== 'free' || AR.permHide;
  arLayout();
}

/* ---------- sensor access: request on a tap, and a check of what the browser allows ---------- */
/** Asks the sensors again inside a tap; then waits for the first reading. */
async function askSensors(inAr) {
  const r = {};
  try {
    // both requests leave synchronously inside the tap
    const o =
      typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission
        ? DeviceOrientationEvent.requestPermission()
        : null;
    const m =
      typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission
        ? DeviceMotionEvent.requestPermission()
        : null;
    r.ori = o ? await o.catch(() => 'error') : 'n/a';
    r.mot = m ? await m.catch(() => 'error') : 'n/a';
  } catch (err) {
    r.ori = 'error';
  }
  if (inAr && AR.on) {
    AR.perm = r.ori === 'denied' || r.ori === 'error' ? 'denied' : '';
    if (!AR.sensor) startSensor();
    AR.permHide = true;
    status();
    msg('Жду сигнал гироскопа… поверните телефон');
    setTimeout(() => {
      if (!AR.on) return;
      if (AR.ori || AR.sensorQ) msg('Гироскоп работает');
      else openSensorCheck(r);
    }, 1500);
  }
  return r;
}
/** What the browser gives this page: secure context, frame, policy, permissions, a live reading. */
async function sensorProbe(ask) {
  const rows = [];
  const add = (ok, t) => rows.push({ ok, t });
  const proto = location.protocol;
  const sec = !!window.isSecureContext;
  add(sec, sec ? `Защищённая страница (${proto.replace(':', '')})` : `Страница не защищённая: адрес ${proto}//…`);
  const inFrame = (() => {
    try {
      return window.top !== window.self;
    } catch (err) {
      return true;
    }
  })();
  add(!inFrame, inFrame ? 'Открыта внутри другой страницы или приложения' : 'Открыта напрямую в браузере');
  const pp = document.permissionsPolicy || document.featurePolicy;
  const pol = {};
  if (pp && pp.allowsFeature)
    for (const f of ['gyroscope', 'accelerometer', 'magnetometer', 'camera', 'xr-spatial-tracking']) {
      try {
        pol[f] = pp.allowsFeature(f);
      } catch (err) {}
    }
  if (Object.keys(pol).length) {
    const deny = Object.keys(pol).filter(f => pol[f] === false);
    add(
      !deny.includes('gyroscope') && !deny.includes('accelerometer') && !deny.includes('camera'),
      deny.length ? `Страница-владелец запретила: ${deny.join(', ')}` : 'Политика страницы: датчики и камера разрешены'
    );
  } else add(null, 'Политика страницы: браузер не сообщает');
  let req = null;
  if (ask) req = await askSensors(false);
  const ios = typeof DeviceOrientationEvent !== 'undefined' && !!DeviceOrientationEvent.requestPermission;
  if (ios) {
    const v = req ? req.ori : 'не запрашивалось';
    add(
      v === 'granted' ? true : v === 'не запрашивалось' ? null : false,
      `Разрешение iOS «Движение и ориентация»: ${v}`
    );
  }
  if (navigator.permissions && navigator.permissions.query)
    for (const [n, t] of [
      ['accelerometer', 'Акселерометр'],
      ['gyroscope', 'Гироскоп'],
      ['camera', 'Камера']
    ]) {
      try {
        const st = await navigator.permissions.query({ name: n });
        add(
          st.state === 'granted' ? true : st.state === 'denied' ? false : null,
          `${t}: ${st.state === 'granted' ? 'разрешено' : st.state === 'denied' ? 'запрещено' : 'спросит при входе'}`
        );
      } catch (err) {}
    }
  // a live reading for 1.5 s
  const got = await new Promise(res => {
    let n = 0;
    const h = ev => {
      if (ev.alpha != null || ev.beta != null) n++;
    };
    window.addEventListener('deviceorientation', h, true);
    window.addEventListener('deviceorientationabsolute', h, true);
    setTimeout(() => {
      window.removeEventListener('deviceorientation', h, true);
      window.removeEventListener('deviceorientationabsolute', h, true);
      res(n);
    }, 1500);
  });
  add(
    got > 0,
    got > 0
      ? `Гироскоп отвечает (${got} ${plural(got, 'сигнал', 'сигнала', 'сигналов')} за 1,5 с)`
      : 'Гироскоп не прислал ни одного сигнала'
  );
  add(
    !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
    navigator.mediaDevices ? 'Камера: доступ к устройствам есть' : 'Камера: браузер не даёт доступ к устройствам'
  );
  if (AR.on && AR.camErr) add(false, 'Камера не запустилась: ' + AR.camErr);
  // the advice
  let fix = '';
  if (got > 0) fix = '<b>Всё в порядке</b>Датчики работают — можно входить в AR.';
  else if (!sec)
    fix =
      '<b>Файл открыт не как защищённая страница</b>Так бывает, если открыть файл из «Загрузок» или файлового менеджера: адрес начинается с content:// или file://, и браузер не даёт таким страницам датчики и камеру. Откройте программу по https-адресу — например, загрузите файл на любой хостинг статических страниц и откройте ссылку в Chrome или Safari.';
  else if (inFrame && (pol.gyroscope === false || pol.accelerometer === false || !Object.keys(pol).length))
    fix =
      '<b>Программа открыта внутри другой страницы</b>Страница-владелец (например, приложение или сайт, где опубликован файл) не передаёт встроенным страницам доступ к датчикам. Откройте программу по прямой https-ссылке в браузере.';
  else if (req && req.ori === 'denied')
    fix =
      '<b>Доступ запрещён на iPhone</b>Safari запоминает отказ до закрытия вкладки. Закройте вкладку, откройте ссылку заново и нажмите «Разрешить». Если запрос не появляется: Настройки → Safari → Дополнения → Движение и ориентация.';
  else if (rows.some(r => r.ok === false && /Акселерометр|Гироскоп:/.test(r.t)))
    fix =
      '<b>Доступ к датчикам запрещён в браузере</b>Chrome: значок слева от адреса → Настройки сайтов → Датчики движения → Разрешить. Затем обновите страницу.';
  else if (ios && !req)
    fix = '<b>Нужно разрешение</b>Нажмите «Разрешить датчики» — iPhone спросит доступ к движению и ориентации.';
  else
    fix =
      '<b>Датчики молчат</b>Поверните телефон и нажмите «Проверить ещё раз». Если не помогло — в этом браузере или на этом устройстве нет гироскопа; работает поворот пальцем и джойстик.';
  return { rows, fix };
}
/** The check dialog (from the AR screen or the menu): a window on the common frame (openWindow, over the AR view), its rules are in zz-windows-furniture.css. */
async function openSensorCheck(pre) {
  if (typeof document === 'undefined') return;
  const win = openWindow({
    id: 'arChk',
    title: 'Датчики телефона',
    size: 's',
    over: true,
    body: '<div class="hint">Проверяю…</div>',
    footer: [
      {
        n: 'Разрешить датчики',
        pri: true,
        data: { k: 'ask' },
        a: () => {
          // the request leaves inside this tap
          draw(true).then(() => AR.on && status());
        }
      },
      { n: 'Проверить ещё раз', data: { k: 'again' }, a: () => draw(false) },
      { n: 'Закрыть', data: { k: 'close' }, a: w => w.close() }
    ]
  });
  const draw = async ask => {
    win.setBody('<div class="hint">Проверяю…</div>');
    const R = await sensorProbe(ask);
    win.setBody(
      `<div class="archk">${R.rows
        .map(
          r =>
            `<div class="r ${r.ok === true ? 'ok' : r.ok === false ? 'no' : 'na'}"><i>${r.ok === true ? '✓' : r.ok === false ? '✕' : '–'}</i><span>${esc(r.t)}</span></div>`
        )
        .join('')}<div class="fix">${R.fix}</div></div>`
    );
  };
  await draw(false);
  void pre;
}
const _z = typeof THREE !== 'undefined' ? new THREE.Vector3(0, 0, 1) : null;
/** Camera quaternion of the phone's back camera from alpha / beta / gamma (Y up, heading arbitrary). */
function oriQuat(o) {
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(
    THREE.MathUtils.degToRad(o.b),
    THREE.MathUtils.degToRad(o.a),
    -THREE.MathUtils.degToRad(o.g),
    'YXZ'
  );
  q.setFromEuler(e);
  q.multiply(new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)));
  const so = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
  q.multiply(new THREE.Quaternion().setFromAxisAngle(_z || new THREE.Vector3(0, 0, 1), -THREE.MathUtils.degToRad(so)));
  return q;
}
const ST = { up: false, t: 0 };
/** Top speed of the joystick, m/s (it was 0.02 m per frame: 1.2 m/s at 60 fps). */
const JOY_SPEED = 1.2;
function onMotion(ev) {
  const C = arCfg();
  if (!AR.on || !C.steps || AR.mode === 'xr' || AR.calib) return;
  const a = ev.accelerationIncludingGravity;
  if (!a) return;
  const m = Math.hypot(a.x || 0, a.y || 0, a.z || 0);
  const now = Date.now();
  if (!ST.up && m > 11.6 && now - ST.t > 320) {
    ST.up = true;
    ST.t = now;
  } else if (ST.up && m < 9.4) {
    ST.up = false;
    moveCam(0, +(C.stride || 0.7));
  }
}
/** Moves the camera in the floor plane: right, forward (metres) by the current heading. */
function moveCam(dx, dz) {
  const q = AR.cam.quaternion;
  const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
  // phone pointed at the floor (or the ceiling): "forward" is the top edge of the screen
  const u = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
  if (f.y < 0) f.add(u);
  else f.sub(u);
  f.y = 0;
  if (f.lengthSq() < 1e-6) return;
  f.normalize();
  const rt = new THREE.Vector3(-f.z, 0, f.x);
  AR.pos[0] += f.x * dz + rt.x * dx;
  AR.pos[2] += f.z * dz + rt.z * dx;
}

/* ---------- free view: the model around the camera before (or without) the binding ---------- */
/** Starts the free view: the camera stands in the model at the eye height, the joystick walks; picking, notes and the flow work. */
function startFree() {
  AR.calib = null;
  // stand in the middle of the plan (the walls of the floor), not at the origin of the drawing
  const W = query('wall', e => e.a && e.b);
  let cx = 0,
    cz = 0;
  if (W.length) {
    const xs = W.flatMap(e => [e.a.x, e.b.x]),
      ys = W.flatMap(e => [e.a.y, e.b.y]);
    [cx, cz] = m3({ x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 });
  }
  AR.pos = [cx, arCfg().eye, cz];
  AR.world.matrix.copy(Toff());
  AR.world.matrixWorldNeedsUpdate = true;
  AR.foot.innerHTML = '';
  setBtns();
  msg(FREE_HINT);
  // with the camera off the reason is shown first and the hint is cleared by its own timer
  setTimeout(() => AR.on && !AR.camErr && !AR.calib && AR.msgEl && AR.msgEl.textContent === FREE_HINT && msg(''), 9000);
}
const FREE_HINT =
  'Свободный осмотр: джойстик — ходить по модели, перекрестие — выбрать объект. «Привязка» совместит модель с помещением.';
/** Leaves the binding without finishing it: back to the previous binding or to the free view. */
function cancelCalib() {
  if (!AR.calib) return;
  const { pos0, m0 } = AR.calib;
  AR.calib = null;
  AR.foot.innerHTML = '';
  if (pos0) AR.pos = pos0;
  if (m0) {
    AR.world.matrix.copy(m0);
    AR.world.matrixWorldNeedsUpdate = true;
  } else if (AR.solved) setWorld(AR.solved.phi, AR.solved.tx, AR.solved.ty, AR.solved.tz);
  setBtns();
  msg(AR.solved ? 'Привязка не изменена' : FREE_HINT);
  setTimeout(() => AR.on && !AR.calib && msg(''), 5000);
}
/* ---------- calibration: three floor points through the crosshair ---------- */
function startCalib() {
  // the camera and the world are remembered: «Отмена» puts them back (the binding itself starts from the origin)
  AR.calib = { i: 0, F: [], pos0: AR.pos.slice(), m0: AR.world.matrix.clone() };
  AR.pos = [0, arCfg().eye, 0];
  AR.world.matrix.copy(Toff());
  AR.world.matrixWorldNeedsUpdate = true;
  msg(calibText());
  AR.foot.innerHTML = `<button class="arbig" data-ar="mark">Отметить точку ${ARN[0]}</button><button class="arbtn" data-ar="undo">Назад</button><button class="arbtn" data-ar="calibx">Отмена</button>`;
  setBtns();
}
function calibText() {
  const i = AR.calib ? AR.calib.i : 0;
  return AR.mode === 'xr'
    ? `Наведите кольцо на точку ${ARN[i]} на полу и нажмите «Отметить»`
    : `Встаньте неподвижно, наведите перекрестие на точку ${ARN[i]} на полу и нажмите «Отметить»`;
}
/** Floor point under the crosshair: WebXR hit, or the ray from the camera to the floor at the eye height. */
function floorAtCenter() {
  if (AR.mode === 'xr') return AR.hit ? [AR.hit.x, AR.hit.y, AR.hit.z] : null;
  const d = new THREE.Vector3(0, 0, -1).applyQuaternion(AR.cam.quaternion);
  if (d.y > -0.08) return null;
  const t = AR.pos[1] / -d.y;
  return [AR.pos[0] + d.x * t, 0, AR.pos[2] + d.z * t];
}
function markPoint() {
  const f = floorAtCenter();
  if (!f) {
    msg(
      AR.mode === 'xr' ? 'Пол ещё не найден: медленно поведите телефоном над полом' : 'Направьте телефон ниже — на пол'
    );
    return;
  }
  const c = AR.calib;
  c.F.push(f);
  c.i++;
  if (c.i < 3) {
    msg(calibText());
    AR.foot.querySelector('[data-ar="mark"]').textContent = `Отметить точку ${ARN[c.i]}`;
    return;
  }
  solveCalib();
}
function solveCalib() {
  const A = arAnchors();
  const C = arCfg();
  const M = A.map(a => m3(a.p));
  const F = AR.calib.F.map(f => [f[0], f[2]]);
  let R = arSolve(M, F);
  let eye = AR.pos[1];
  const floorY = AR.mode === 'xr' ? AR.calib.F.reduce((s, f) => s + f[1], 0) / 3 : 0;
  if (AR.mode !== 'xr') {
    // the measured floor points scale with the assumed eye height: the scale tells the real one
    const eyeT = eye / R.s;
    if (eyeT > 0.7 && eyeT < 2.3) {
      const k = 1 / R.s;
      const F2 = F.map(([x, z]) => [AR.pos[0] + (x - AR.pos[0]) * k, AR.pos[2] + (z - AR.pos[2]) * k]);
      eye = eyeT;
      R = arSolve(M, F2);
    }
  }
  // rigid placement (scale 1): world = T · Ry(−φ) · Toff
  const c = Math.cos(R.phi),
    s = Math.sin(R.phi);
  const cm = M.reduce((a, p) => [a[0] + p[0] / 3, a[1] + p[1] / 3], [0, 0]);
  const Fc = AR.calib.F.map(f => [f[0], f[2]]);
  const cf = Fc.reduce((a, p) => [a[0] + p[0] / 3, a[1] + p[1] / 3], [0, 0]);
  const k = AR.mode === 'xr' ? 1 : AR.pos[1] / eye; // the floor points shrink to the true eye height
  const tx =
      AR.mode === 'xr'
        ? cf[0] - (c * cm[0] - s * cm[1])
        : AR.pos[0] + (cf[0] - AR.pos[0]) / k - (c * cm[0] - s * cm[1]),
    tz =
      AR.mode === 'xr'
        ? cf[1] - (s * cm[0] + c * cm[1])
        : AR.pos[2] + (cf[1] - AR.pos[2]) / k - (s * cm[0] + c * cm[1]);
  setWorld(R.phi, tx, floorY, tz);
  if (AR.mode !== 'xr') {
    AR.pos[1] = eye;
    C.eye = Math.round(eye * 100) / 100;
  }
  AR.solved = { phi: R.phi, tx, ty: floorY, tz, rms: R.rms, s: R.s };
  AR.calib = null;
  AR.foot.innerHTML = '';
  setBtns();
  const err = Math.round(R.rms * 1000);
  msg(
    `Модель привязана. Погрешность по точкам ≈ ${err} мм${AR.mode === 'xr' ? '' : `, высота телефона ${fmt(eye * 1000)} мм`}. ${err > 150 ? 'Много — повторите привязку точнее.' : ''}`
  );
  setTimeout(() => AR.on && !AR.calib && msg(''), 6000);
  if (AR.mode !== 'xr') AR.el.querySelector('.arjoy').hidden = false;
}
function setWorld(phi, tx, ty, tz) {
  const m = new THREE.Matrix4().makeRotationY(-phi);
  m.setPosition(tx, ty, tz);
  m.multiply(Toff());
  AR.world.matrix.copy(m);
  AR.world.matrixWorldNeedsUpdate = true;
}
/** Quick fix of the position by one anchor (keeps the turn): aim at it and press. */
function relocate(n) {
  const a = arAnchors().find(x => x.n === n);
  const f = floorAtCenter();
  if (!a || !f || !AR.solved) {
    msg('Наведите перекрестие на точку на полу');
    return;
  }
  const [mx, mz] = m3(a.p);
  const c = Math.cos(AR.solved.phi),
    s = Math.sin(AR.solved.phi);
  AR.solved.tx = f[0] - (c * mx - s * mz);
  AR.solved.tz = f[2] - (s * mx + c * mz);
  setWorld(AR.solved.phi, AR.solved.tx, AR.solved.ty, AR.solved.tz);
  msg(`Положение уточнено по точке ${n}`);
  setTimeout(() => AR.on && msg(''), 2500);
}

/* ---------- WebXR (Android Chrome + ARCore): full tracking ---------- */
async function startXR() {
  if (!navigator.xr || !(await navigator.xr.isSessionSupported('immersive-ar').catch(() => false))) {
    msg('WebXR AR на этом устройстве недоступен: работает режим гироскопа');
    return;
  }
  try {
    const ses = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['hit-test', 'local'],
      optionalFeatures: ['dom-overlay'],
      domOverlay: { root: AR.el }
    });
    AR.xr = ses;
    AR.mode = 'xr';
    cancelAnimationFrame(AR.raf);
    if (AR.stream) AR.stream.getTracks().forEach(t => t.stop());
    AR.video.style.display = 'none';
    AR.el.querySelector('.arcross').hidden = true;
    AR.el.querySelector('.arjoy').hidden = true;
    AR.el.style.background = 'transparent';
    const r = AR.r;
    r.xr.enabled = true;
    r.xr.setReferenceSpaceType('local');
    await r.xr.setSession(ses);
    const vs = await ses.requestReferenceSpace('viewer');
    AR.hitSrc = await ses.requestHitTestSource({ space: vs });
    ses.addEventListener('end', () => {
      AR.xr = null;
      AR.hitSrc = null;
      if (AR.on) arStop();
    });
    startCalib();
    r.setAnimationLoop((t, frame) => {
      if (frame && AR.hitSrc) {
        const hs = frame.getHitTestResults(AR.hitSrc);
        const ref = r.xr.getReferenceSpace();
        if (hs.length && ref) {
          const p = hs[0].getPose(ref).transform.position;
          AR.hit = { x: p.x, y: p.y, z: p.z };
          AR.reticle.visible = !!AR.calib || AR.tool === 'note';
          AR.reticle.position.set(p.x, p.y, p.z);
        } else AR.reticle.visible = false;
      }
      arDraw();
    });
  } catch (err) {
    msg('WebXR не запустился: ' + (err.message || err));
  }
}

/* ---------- GPS (groundwork): position by the geo anchor ---------- */
function toggleGps(b) {
  const C = arCfg();
  if (AR.gps != null) {
    navigator.geolocation.clearWatch(AR.gps);
    AR.gps = null;
    b.classList.remove('on');
    msg('GPS выключен');
    return;
  }
  if (!C.geo || C.geo.lat == null) {
    msg('Для GPS задайте в настройках AR широту и долготу точки A и направление на север');
    return;
  }
  if (!navigator.geolocation) {
    msg('Геолокация недоступна');
    return;
  }
  b.classList.add('on');
  msg('GPS: ждём координаты… (точность 3–10 м, для улицы и больших объектов)');
  AR.gps = navigator.geolocation.watchPosition(
    pos => {
      if (!AR.on) return;
      const a0 = arAnchors()[0];
      if (!a0) return;
      const p = arGeoToPlan(C.geo, pos.coords.latitude, pos.coords.longitude, a0.p);
      // camera at that plan point: world position of the model point
      const v = new THREE.Vector3(p.x, p.y, 0).applyMatrix4(AR.world.matrix);
      AR.pos[0] = AR.pos[0] * 0.6 + v.x * 0.4;
      AR.pos[2] = AR.pos[2] * 0.6 + v.z * 0.4;
      msg(`GPS ± ${Math.round(pos.coords.accuracy)} м`);
    },
    err => msg('GPS: ' + err.message),
    { enableHighAccuracy: true, maximumAge: 1000 }
  );
}

/* ---------- render arLoop (gyro / free) ---------- */
function arLoop() {
  if (!AR.on || AR.mode === 'xr') return;
  AR.raf = requestAnimationFrame(arLoop);
  const C = arCfg();
  const now0 = performance.now();
  if (AR.cam.fov !== C.fov) {
    AR.cam.fov = C.fov;
    AR.cam.updateProjectionMatrix();
  }
  const gq = AR.ori ? oriQuat(AR.ori) : AR.sensorQ;
  if (AR.mode === 'gyro' && gq) {
    // the phone turns the view; a finger drag adds a turn about the vertical (heading correction)
    AR.cam.quaternion.copy(
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), AR.yawOff || 0).multiply(gq)
    );
  } else AR.cam.rotation.set(AR.pitch, AR.yaw, 0, 'YXZ');
  // the walking speed is metres per second, not per frame
  const dt = Math.min(0.1, AR.lastT ? (now0 - AR.lastT) / 1000 : 1 / 60);
  AR.lastT = now0;
  if (AR.joy) moveCam(AR.joy.x * JOY_SPEED * dt, -AR.joy.y * JOY_SPEED * dt);
  AR.cam.position.set(AR.pos[0], AR.pos[1], AR.pos[2]);
  AR.cam.updateMatrixWorld();
  const now = performance.now();
  flowFxTick(now, AR.cam);
  // the frames may be skipped below: the picking ray needs the world matrices of this moment, not of the last drawn frame
  if (now - (AR.focusT || 0) >= 160) AR.scene.updateMatrixWorld();
  arFocusTick(AR, now, arPickAt, groupName);
  // a still picture is drawn about once a second (a slow device keeps its main thread for the page); any move, tap, arrow animation or change of the focus / selection draws at once
  const key =
    AR.cam.matrixWorld.elements.join() +
    '|' +
    AR.world.matrix.elements.join() +
    '|' +
    AR.cam.fov +
    '|' +
    (AR.focus && AR.focus.e ? AR.focus.e.id : '') +
    '|' +
    [...S.sel].join() +
    '|' +
    (AR.pins ? AR.pins.children.length : 0) +
    '|' +
    AR.panel;
  const moving = key !== AR.drawKey || (flowFxState.anim && flowFxState.group) || now < (AR.kickUntil || 0);
  if (!moving && now - (AR.drawT || 0) < 1000) return;
  // a slow device (software GL, a weak phone) gets as much idle time as the last drawn frame took to come back, so that taps and the browser keep up
  if (AR.drawn) {
    AR.drawCost = now - AR.drawEnd > 50 ? Math.min(700, 2 * (now - AR.drawEnd)) : 0;
    AR.drawn = false;
  }
  if (now - AR.drawEnd < AR.drawCost) return;
  AR.drawKey = key;
  AR.drawT = now;
  arDraw();
  AR.drawEnd = now;
  AR.drawn = true;
}

/* ---------- layers: transparency by discipline groups; phases ---------- */
/** Choices of the composition in AR: walls and plasterboard ceilings by their layers (the presets of «Показ → Состав…»). */
const AR_COMP = [
  ['', 'Всё как есть'],
  ['nosheet', 'Без обшивки: каркас и сети'],
  ['frame', 'Только каркас'],
  ['xray', 'Рентген обшивки']
];
const COMP = { key: null, X: null, lodT: 0 };
/** Drops the detailed copies of walls and ceilings built for the composition of the AR view. */
function compFree() {
  if (COMP.X) {
    if (COMP.X.extra.parent) COMP.X.extra.parent.remove(COMP.X.extra);
    disposeObj(COMP.X.extra);
  }
  COMP.X = COMP.key = null;
}
/**
 * Draws a frame of the AR picture. With a composition chosen (`arCfg().comp`) the walls and plasterboard ceilings are replaced for the time of the
 * drawing by their layered models without the hidden categories; the scene itself is put back at once, so picking and layers work as before.
 */
function arDraw() {
  const set = catPreset(arCfg().comp),
    // the mineral wool hides the frame from the room: «каркас и сети» goes without it
    cats = set && arCfg().comp === 'nosheet' ? { ...set, ins: 'off' } : set;
  if (!cats) {
    if (COMP.X) compFree();
    AR.r.render(AR.scene, AR.cam);
    return;
  }
  const ops = arCfg().layerOp || {};
  if (COMP.key !== documentState.docVer || !COMP.X) {
    compFree();
    COMP.X = vwExtra({ detail: true, eng: false, cats }, () => true, null);
    COMP.key = documentState.docVer;
    COMP.lodT = 0;
    AR.kickUntil = performance.now() + 2500; // near parts are built lazily over several frames
  }
  const X = COMP.X,
    hid = X.hide.map(o => [o, o.visible]);
  X.cats = cats;
  X.extra.children.forEach((g, i) => {
    const e = byId(g.userData.eid);
    g.visible = !!e && (!X.hide[i] || X.hide[i].visible) && (ops[arGrpOf(e.layer)] ?? 1) > 0.02;
  });
  X.hide.forEach(o => (o.visible = false));
  AR.world.add(X.extra);
  const now = performance.now();
  if (now - COMP.lodT > 300) {
    // the size of the parts on the screen is taken from the place of the phone in the plan: for the time of the count the model stands in the plan (mm)
    COMP.lodT = now;
    const m0 = AR.world.matrix.clone(),
      was = V3.cam.position.clone(),
      pe = V3.cam.projectionMatrix.elements,
      p5 = pe[5];
    pe[5] = p5 * 2; // the frame is looked at from below at arm's length: the near stage of small details reaches twice as far
    V3.cam.position.copy(AR.cam.position).applyMatrix4(new THREE.Matrix4().copy(m0).invert());
    AR.world.matrix.identity();
    AR.world.updateMatrixWorld(true);
    try {
      lodApply(X.extra);
    } finally {
      pe[5] = p5;
      V3.cam.position.copy(was);
      AR.world.matrix.copy(m0);
      AR.world.updateMatrixWorld(true);
    }
  }
  const back = sceneVis(X);
  try {
    AR.r.render(AR.scene, AR.cam);
  } finally {
    back();
    AR.world.remove(X.extra);
    hid.forEach(([o, v]) => (o.visible = v));
  }
}
/** Groups of layers [id, name, layers] the AR and VR panels switch. */
export const arGroups = () => LSW_GROUPS;
const arGrpOf = name => {
  const g = LSW_GROUPS.find(([, , ls]) => ls.includes(name));
  return g ? g[0] : 'other';
};
/** Applies the transparency of the layer groups (`arCfg().layerOp`) to the materials of the model; shared by the AR and VR views. */
export function applyLayerOps() {
  const ops = arCfg().layerOp || {};
  // the materials by selection / dimming first, then the transparency of the layer groups over them
  applySel3D();
  for (const [, o] of V3.objs)
    o.obj.traverse(m => {
      if (m.userData.arBase && m.userData.base) delete m.userData.arBase;
    });
  for (const [id, o] of V3.objs) {
    const e = byId(id);
    if (!e) continue;
    const op = ops[arGrpOf(e.layer)] ?? 1;
    o.obj.traverse(m => {
      if (m.userData.edge) {
        m.visible = op > 0.35;
        return;
      }
      if (!m.isMesh) return;
      if (op >= 0.999) {
        if (m.userData.arBase) {
          m.material = m.userData.arBase;
          delete m.userData.arBase;
        }
        m.visible = true;
        return;
      }
      if (!m.userData.arBase) m.userData.arBase = m.material;
      const base = m.userData.arBase;
      const mat = Array.isArray(base) ? base.map(x => x.clone()) : base.clone();
      for (const x of Array.isArray(mat) ? mat : [mat]) {
        x.transparent = true;
        x.opacity = (x.opacity ?? 1) * op;
        x.depthWrite = op > 0.9;
      }
      m.material = mat;
      m.visible = op > 0.02;
    });
  }
  flowFxSync();
}
/** Puts the materials changed by applyLayerOps back. */
export function restoreLayerOps() {
  for (const [, o] of V3.objs)
    o.obj.traverse(m => {
      if (m.userData.arBase) {
        m.material = m.userData.arBase;
        delete m.userData.arBase;
      }
      if (m.isMesh) m.visible = true;
    });
}
function layersPanel() {
  const ops = arCfg().layerOp || {};
  const ph = phaseMode();
  return `<h4>Слои и фазы</h4>${LSW_GROUPS.map(
    ([g, n]) =>
      `<label>${esc(n)}<input type="range" min="0" max="100" value="${Math.round((ops[g] ?? 1) * 100)}" data-lop="${g}"></label>`
  ).join('')}<label>Фазы<select data-ph="1">${[
    ['model', 'Модель (без демонтажа)'],
    ['demo', 'Демонтаж'],
    ['new', 'Монтаж'],
    ['all', 'Всё вместе']
  ]
    .map(([k, n]) => `<option value="${k}" ${ph === k ? 'selected' : ''}>${n}</option>`)
    .join(
      ''
    )}</select></label><label>Состав<select data-comp="1">${AR_COMP.map(([k, n]) => `<option value="${esc(k)}" ${(arCfg().comp || '') === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label><div class="row"><button class="arbtn" data-lall="0">Скрыть всё</button><button class="arbtn" data-lall="1">Показать всё</button><button class="arbtn" data-lall="0.4">Всё 40 %</button></div>`;
}
function morePanel() {
  const C = arCfg();
  const g = C.geo || {};
  return `<h4>Отслеживание</h4>
<div class="row"><button class="arbtn" data-ar="xr">WebXR: точное отслеживание</button><button class="arbtn ${AR.gps != null ? 'on' : ''}" data-ar="gps">GPS</button></div>
<p class="muted">WebXR — Android Chrome с ARCore: положение отслеживается само. Без него — гироскоп: поворот телефона, перемещение джойстиком, шагами или уточнением по точке.</p>
<label>Шаги (акселерометр)<input type="checkbox" data-c="steps" ${C.steps ? 'checked' : ''}></label>
<label>Длина шага, м<input type="number" step="0.05" data-c="stride" value="${C.stride}"></label>
<label>Высота телефона, м<input type="number" step="0.01" data-c="eye" value="${C.eye}"></label>
<label>Угол обзора камеры, °<input type="range" min="40" max="90" data-c="fov" value="${C.fov}"></label>
<div class="row">${ARN.map(n => `<button class="arbtn" data-rel="${n}">Уточнить по ${n}</button>`).join('')}</div>
<h4 style="margin-top:12px">GPS-привязка (заготовка)</h4>
<label>Широта точки A<input type="number" step="0.000001" data-g="lat" value="${escNum(g.lat, '')}"></label>
<label>Долгота точки A<input type="number" step="0.000001" data-g="lon" value="${escNum(g.lon, '')}"></label>
<label>Север на плане, ° от оси X<input type="number" step="1" data-g="north" value="${escNum(g.north, 90)}"></label>`;
}
function infoCard(e, hitP) {
  const L = [];
  L.push(`<h4>${esc(groupName(e) || e.type)}</h4>`);
  L.push(
    `<div class="muted">Слой: ${esc(e.layer || '')}${e.phase ? ' · фаза: ' + (e.phase === 'demo' ? 'демонтаж' : 'монтаж') : ''}</div>`
  );
  const dims = [];
  for (const [k, n] of [
    ['w', 'Ширина'],
    ['h', 'Высота'],
    ['d', 'Глубина'],
    ['th', 'Толщина'],
    ['z', 'Отметка']
  ])
    if (typeof e[k] === 'number') dims.push(`${n}: ${fmt(e[k])} мм`);
  if (dims.length) L.push(`<p>${dims.join('<br>')}</p>`);
  const meta = e.meta || {};
  if (meta.note) L.push(`<p>${esc(meta.note)}</p>`);
  for (const d of meta.data || []) L.push(`<div>${esc(d.k || d[0] || '')}: <b>${esc(d.v || d[1] || '')}</b></div>`);
  if ((meta.files || []).length) L.push(`<div class="muted">Файлов: ${meta.files.length}</div>`);
  L.push(
    `<div class="row"><button class="arbtn" data-ar="noteat">Заметка к объекту</button>${uiHooks.helpOpenEnt && typeof e.id === 'number' ? '<button class="arbtn" data-ar="help">Справка</button>' : ''}<button class="arbtn" data-ar="close">Закрыть</button></div>`
  );
  AR.info = { e, p: hitP };
  return L.join('');
}
function showPanel(html) {
  let p = AR.el.querySelector('.arpanel');
  if (!html) {
    if (p) p.remove();
    arLayout();
    return null;
  }
  if (!p) {
    p = el('div', 'arpanel');
    AR.el.appendChild(p);
  }
  p.innerHTML = html;
  arLayout();
  return p;
}

/* ---------- picking: model point under a screen point ---------- */
/** True for the objects of the path / hover effects (they are not part of the model, a ray passes through). */
const isFx = o => {
  for (let x = o; x; x = x.parent) if (x.userData && x.userData.fx) return true;
  return false;
};
function arPickAt(cx, cy) {
  const ray = new THREE.Raycaster();
  const nd = new THREE.Vector2((cx / window.innerWidth) * 2 - 1, -(cy / window.innerHeight) * 2 + 1);
  let camR = AR.cam;
  if (AR.mode === 'xr') {
    const xc = AR.r.xr.getCamera(AR.cam);
    camR = xc && xc.cameras && xc.cameras[0] ? xc.cameras[0] : xc || AR.cam;
  }
  ray.setFromCamera(nd, camR);
  const hits = ray
    .intersectObject(V3.root, true)
    .filter(h => h.object.visible && !h.object.userData.edge && !isFx(h.object));
  const inv = new THREE.Matrix4().copy(AR.world.matrix).invert();
  if (hits.length) {
    let o = hits[0].object,
      id = null;
    while (o && id == null) {
      id = o.userData.id ?? null;
      o = o.parent;
    }
    const mp = hits[0].point.clone().applyMatrix4(inv);
    return { e: id != null ? byId(id) : null, p: { x: mp.x, y: mp.y, z: mp.z } };
  }
  // the floor plane
  const fl = AR.solved ? AR.solved.ty : 0;
  const o = ray.ray.origin,
    d = ray.ray.direction;
  if (d.y > -1e-3) return null;
  const t = (fl - o.y) / d.y;
  const mp = new THREE.Vector3(o.x + d.x * t, fl, o.z + d.z * t).applyMatrix4(inv);
  return { e: null, p: { x: mp.x, y: mp.y, z: 0 } };
}
const IN_CALIB = 'Идёт привязка: отметьте точки или нажмите «Отмена»';
/** Selects the element under the crosshair (nothing there — clears the selection), then shows its path and refreshes the layers. */
function arPick() {
  if (AR.calib) return msg(IN_CALIB);
  arFocusTick(AR, Infinity, arPickAt, groupName);
  const e = arSelectFocus(AR);
  if (e) AR.info = { e, p: AR.focus.p };
  applyLayerOps();
  arFocusTick(AR, Infinity, arPickAt, groupName);
  msg(e ? '' : 'Выделение снято: перекрестие смотрит не на объект');
  if (!e) setTimeout(() => AR.on && msg(''), 2000);
}
/** Starts a note at the surface point under the crosshair: the object, the point and the camera frame go into the form. */
function arNoteHere() {
  if (AR.calib) return msg(IN_CALIB);
  if (!uiHooks.arNoteForm) return msg('Заметки недоступны');
  const h = arPickAt(window.innerWidth / 2, window.innerHeight / 2);
  if (!h) return msg('Наведите перекрестие на объект или на пол, а не вверх');
  const frame = AR.video && AR.video.videoWidth > 0;
  AR.panel = 'noteform';
  showPanel(uiHooks.arNoteForm(h.p, h.e, frame ? arShot() : null));
  msg('');
}
/** Snapshot of the camera and the model (JPEG, ≤ 720 px) for a note. */
function arShot() {
  try {
    const W = 720,
      v = AR.video;
    const h = Math.round((W * window.innerHeight) / window.innerWidth);
    const c = document.createElement('canvas');
    c.width = W;
    c.height = h;
    const x = c.getContext('2d');
    if (v && v.videoWidth) {
      const s = Math.max(W / v.videoWidth, h / v.videoHeight);
      x.drawImage(v, (W - v.videoWidth * s) / 2, (h - v.videoHeight * s) / 2, v.videoWidth * s, v.videoHeight * s);
    }
    arDraw();
    x.drawImage(AR.r.domElement, 0, 0, W, h);
    return c.toDataURL('image/jpeg', 0.72);
  } catch (err) {
    return null;
  }
}
/** The live AR session object (tests and the focus module read it; nothing outside the block writes to it). */
export const arState = () => AR;

/* ---------- UI events ---------- */
function bindUi() {
  const v = AR.el;
  // any touch of the screen is followed by full-rate drawing for a moment (the panels and layers change the scene)
  for (const t of ['click', 'input', 'change', 'pointerdown', 'pointerup'])
    v.addEventListener(t, () => (AR.kickUntil = performance.now() + 800), true);
  v.addEventListener('click', ev => {
    const b = ev.target.closest('button');
    if (!b) return;
    ev.stopPropagation();
    const a = b.dataset.ar;
    if (b.dataset.rel) return relocate(b.dataset.rel);
    if (b.dataset.lall != null) {
      const C = arCfg();
      C.layerOp = Object.fromEntries(LSW_GROUPS.map(([g]) => [g, +b.dataset.lall]));
      applyLayerOps();
      showPanel(layersPanel());
      return;
    }
    if (a === 'exit') return arStop();
    if (a === 'perm') return askSensors(true);
    if (a === 'check') return openSensorCheck();
    if (a === 'calib') return AR.calib ? cancelCalib() : startCalib();
    if (a === 'calibx') return cancelCalib();
    if (a === 'mark') return markPoint();
    if (a === 'undo') {
      if (AR.calib && AR.calib.i > 0) {
        AR.calib.i--;
        AR.calib.F.pop();
        msg(calibText());
        AR.foot.querySelector('[data-ar="mark"]').textContent = `Отметить точку ${ARN[AR.calib.i]}`;
      }
      return;
    }
    if (a === 'layers') return toggle('layers', layersPanel);
    if (a === 'more') return toggle('more', morePanel);
    if (a === 'notes') return toggle('notes', () => (uiHooks.arNotesPanel ? uiHooks.arNotesPanel() : ''));
    if (a === 'pick') return arPick();
    if (a === 'unpick') {
      AR.focus = null;
      arSelectFocus(AR);
      applyLayerOps();
      return;
    }
    if (a === 'flow' || a === 'fmode') {
      // «Работа системы» is also the switch of the animation (as the old «Течение»): tapped while it runs, it goes back to «Обзор»
      if (a === 'fmode') flowFxMode(b.dataset.fm);
      else flowFxMode(flowFxState.mode === 'run' ? 'view' : 'run');
      AR.plaqueKey = '';
      modeBtns();
      noNetsHint();
      return;
    }
    if (a === 'notehere') return arNoteHere();
    if (a === 'detail' && AR.info) {
      AR.panel = 'info';
      return showPanel(infoCard(AR.info.e, AR.info.p));
    }
    if (a === 'close') {
      AR.panel = null;
      return showPanel(null);
    }
    if (a === 'xr') return startXR();
    if (a === 'gps') return toggleGps(b);
    if (a === 'noteat') return arNoteHere();
    // the same help as in the properties and the specification (ui/help-ui): the window of the program, no logic of its own
    if (a === 'help' && AR.info && uiHooks.helpOpenEnt) return uiHooks.helpOpenEnt(AR.info.e.id);
    if (uiHooks.arPanelClick) uiHooks.arPanelClick(b, showPanel);
  });
  v.addEventListener('input', ev => {
    const t = ev.target;
    const C = arCfg();
    if (t.dataset.lop) {
      C.layerOp = { ...(C.layerOp || {}), [t.dataset.lop]: +t.value / 100 };
      applyLayerOps();
    }
    if (t.dataset.c) {
      C[t.dataset.c] = t.type === 'checkbox' ? t.checked : +t.value;
      if (t.dataset.c === 'eye' && !AR.solved) AR.pos[1] = C.eye;
    }
    if (t.dataset.g) {
      C.geo = { ...(C.geo || {}), [t.dataset.g]: t.value === '' ? null : +t.value };
    }
  });
  v.addEventListener('change', ev => {
    const t = ev.target;
    if (uiHooks.arPanelChange) uiHooks.arPanelChange(t);
    if (t.dataset.comp) {
      arCfg().comp = t.value;
      AR.drawKey = null;
    }
    if (t.dataset.ph) {
      setPhaseMode(t.value);
      if (V3.inited) sync3D(true);
      applyLayerOps();
    }
  });
  // touches on the picture: look around without gyro, pick objects, place notes
  let down = null;
  v.addEventListener('pointerdown', ev => {
    if (ev.target.closest('button,input,select,textarea,.arpanel')) return;
    if (ev.target.closest('.arjoy')) {
      const r = v.querySelector('.arjoy').getBoundingClientRect();
      AR.joyC = { x: r.left + r.width / 2, y: r.top + r.height / 2, id: ev.pointerId };
      AR.joy = { x: 0, y: 0 };
      try {
        v.setPointerCapture(ev.pointerId);
      } catch (err) {}
      return;
    }
    down = {
      x: ev.clientX,
      y: ev.clientY,
      yaw: AR.yaw,
      pitch: AR.pitch,
      off: AR.yawOff || 0,
      t: Date.now(),
      id: ev.pointerId
    };
    try {
      v.setPointerCapture(ev.pointerId);
    } catch (err) {}
  });
  v.addEventListener('pointermove', ev => {
    if (AR.joyC && ev.pointerId === AR.joyC.id) {
      const dx = Math.max(-45, Math.min(45, ev.clientX - AR.joyC.x)),
        dy = Math.max(-45, Math.min(45, ev.clientY - AR.joyC.y));
      AR.joy = { x: dx / 45, y: dy / 45 };
      const k = v.querySelector('.arjoy i');
      k.style.transform = `translate(${dx}px,${dy}px)`;
      return;
    }
    if (down && ev.pointerId === down.id) {
      if (AR.mode === 'free') {
        AR.yaw = down.yaw + (ev.clientX - down.x) * 0.005;
        AR.pitch = Math.max(-1.5, Math.min(1.5, down.pitch + (ev.clientY - down.y) * 0.005));
      } else if (AR.mode === 'gyro' && !AR.calib) AR.yawOff = down.off + (ev.clientX - down.x) * 0.003;
    }
  });
  const up = ev => {
    if (AR.joyC && ev.pointerId === AR.joyC.id) {
      AR.joyC = null;
      AR.joy = null;
      v.querySelector('.arjoy i').style.transform = '';
      return;
    }
    if (!down) return;
    const moved = Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > 8;
    down = null;
    if (moved || ev.type !== 'pointerup') return;
    // a tap beside the open panel closes it and changes nothing else; a note form with typed text stays (the text is not lost by a stray tap)
    if (AR.panel) {
      const ta = AR.el.querySelector('.arpanel [data-arnt]');
      if (ta && ta.value.trim()) return;
      AR.panel = null;
      showPanel(null);
      return;
    }
    // a tap on the picture selects what is under the crosshair
    if (AR.calib) return;
    arPick();
  };
  v.addEventListener('pointerup', up);
  v.addEventListener('pointercancel', up);
}
function toggle(name, fn) {
  if (AR.panel === name) {
    AR.panel = null;
    showPanel(null);
    return;
  }
  AR.panel = name;
  showPanel(fn());
}
uiHooks.arRefreshPanel = () => {
  if (!AR.on) return;
  if (AR.panel === 'notes' && uiHooks.arNotesPanel) showPanel(uiHooks.arNotesPanel());
  if (uiHooks.arPins) uiHooks.arPins(AR.pins);
};
uiHooks.arShowPanel = (html, name) => {
  AR.panel = name || null;
  return showPanel(html);
};
uiHooks.arMsg = msg;
uiHooks.arSensorCheck = () => openSensorCheck();

/* ---------- entry points ---------- */
defineTools({
  flow: {
    command: {
      t: 'ТЕЧЕНИЕ',
      m: () => {
        flowFxToggle();
        modeBtns();
        return null;
      },
      a: ['flow', 'течение', 'поток']
    },
    title: 'Течение: анимация потока по подсвеченному пути трубы или провода (вкл / выкл) · ТЕЧЕНИЕ'
  },
  flowhl: {
    command: {
      t: 'ПОДСВЕТКА',
      m: () => {
        flowFxHighlight();
        modeBtns();
        return null;
      },
      a: ['flowhl', 'подсветка', 'подсветкатрасс']
    },
    title: 'Подсветка трасс: путь выбранной трубы или провода светится, остальное приглушено (вкл / выкл) · ПОДСВЕТКА'
  },
  arpt: {
    command: { t: 'AR-ТОЧКИ', m: mkArPts, a: ['arpt', 'арточки'] },
    title: 'Точки привязки AR: три точки на полу (A, B, C) для совмещения модели с объектом через камеру · AR-ТОЧКИ',
    icon: '<path d="M10 17l-4-7h8z"/><path d="M3 4h4M13 4h4M3 4v3M17 4v3" class="t"/>'
  },
  ar: {
    command: {
      t: 'AR',
      m: () => {
        arStart();
        return null;
      },
      a: ['ar', 'ар', 'дополненная']
    },
    title: 'Дополненная реальность: модель поверх камеры телефона · AR',
    icon: '<rect x="4" y="2.5" width="12" height="15" rx="2"/><path d="M7 12l3-5 3 5z" class="t"/>'
  }
});
if (typeof document !== 'undefined' && document.getElementById)
  setTimeout(() => {
    const hm = document.querySelector('#top .hmenu');
    if (!hm || document.getElementById('bAR')) return;
    const b = document.createElement('button');
    b.id = 'bAR';
    b.textContent = 'AR';
    b.title = 'Дополненная реальность: модель поверх камеры телефона';
    b.onclick = () => arStart();
    const pop = document.querySelector('.hgrp-pop') || document.querySelector('#hModes .hpop');
    if (pop) pop.appendChild(b);
    else hm.insertBefore(b, hm.firstChild);
  }, 0);
