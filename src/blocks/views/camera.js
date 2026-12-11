/**
 * views/camera.js
 *
 * «Камера» (element `cam`, `XT.cam`): a targeted camera (position + target) or a free one (position + direction) with the focal length, the frame format,
 * the clip planes and the vertical correction. On the plan: the icon, the line to the target and the cone of view with grips (position, target or direction,
 * the two edges of the cone — they change the focal length). The command «Камера» puts it by two clicks (position, target).
 * «Вид из камеры» (`camViewEnter`): the 3D window looks from the camera — its lens, the frame with the dimmed rest and the safe frames; the camera of the project
 * stays as it is until «Обновить камеру из вида» (`camViewUpdate`). A camera is also the source of a render on a sheet (`camSheetCfg`, used by sheet-pic.js).
 * The numbers (focal length ↔ angle, the pose, the lens shift) are in cam-math.js.
 */
import { S, ensureLayer, view } from '../../core/document.js';
import { C, TFONT, ctx } from '../../core/env.js';
import { P, dist, fmt } from '../../core/geom.js';
import { changed, pushUndo } from '../../core/history.js';
import { entsPush, newId, selSet } from '../../core/model-api.js';
import { query } from '../../core/query.js';
import { TN, XT } from '../../core/xt.js';
import { LV, lvCur, switchLevel } from '../building/index.js';
import { defineTools } from '../commands/index.js';
import { cR, esc, log, xGroups } from '../uikit/index.js';
import { dirty, drawEnt, ghostSeg, w2s } from '../view2d/index.js';
import { V3, init3D, req3, sceneState, setCamView, setView } from '../view3d/index.js';
import {
  CAM_DEF,
  CAM_F,
  CAM_FORMATS,
  CAM_SENSOR,
  camAspect,
  camCone,
  camFFromEdge,
  camFieldsFromPose,
  camFree,
  camPose,
  camSheetSrc,
  clampF,
  fFromFov,
  fovFromF
} from './cam-math.js';

TN.cam = 'Камера';

/** The state of the view from a camera: { id of the camera or null, z0 (floor of its level), vc, pitch (rad of the centre of the frame), dist (to the target, mm) }. */
export const camViewState = { id: null, z0: 0, vc: false, dist: 0 };

/** The elevation of the floor of the level of the entity `e` (the level being worked on, or another one that keeps it in S.x.lv.ents). */
function camZ0(e) {
  const L = LV();
  for (const l of L.list) {
    const list = l.id === L.cur ? S.ents : L.ents[l.id];
    if (list && list.includes(e)) return l.z || 0;
  }
  return lvCur().z || 0;
}
/**
 * The cameras of the project of all levels: [{ e, z0 (floor of the level, mm), lv (level id) }], the level being worked on first. Other levels are read
 * from S.x.lv.ents (the levels keep their entities there while they are not open).
 */
export function camList() {
  const L = LV();
  const out = [];
  for (const l of [L.list.find(x => x.id === L.cur), ...L.list.filter(x => x.id !== L.cur)]) {
    if (!l) continue;
    const list = l.id === L.cur ? S.ents : L.ents[l.id] || [];
    for (const e of list) if (e.type === 'cam') out.push({ e, z0: l.z || 0, lv: l.id });
  }
  return out;
}
/** A camera of the project by its id (any level): { e, z0, lv } or null. */
export function camById(id) {
  return camList().find(c => c.e.id === id) || null;
}
/** The camera as a source of a render on a sheet (see camSheetSrc), in the form of `pic3dCam` of sheet-pic.js; null when there is no such camera. */
export function camSheetCfg(id, style) {
  const c = camById(id);
  if (!c) return null;
  const r = camSheetSrc(c.e, c.z0);
  return { kind: 'c:' + id, src: r.src, scale: 0, w: r.w, h: r.h, layers: null, style: style || 'color' };
}
/** The name shown in the lists: «Камера 1» (the own name or the number). */
export function camName(e) {
  return e.name || 'Камера';
}
/** The names the cameras of the current level already have. */
const camNames = () => new Set(query('cam').map(e => e.name));
/** Free name «Камера N» for a new camera. */
function newCamName() {
  const used = camNames();
  for (let i = 1; ; i++) if (!used.has('Камера ' + i)) return 'Камера ' + i;
}
/** A camera of the project with the defaults, at `p` looking at `tp` (a targeted one) or along `a` (a free one). */
export function camNew(p, tp, o = {}) {
  const e = {
    id: newId(),
    type: 'cam',
    kind: o.free ? 'free' : 'target',
    name: newCamName(),
    p,
    h: CAM_DEF.h,
    f: CAM_DEF.f,
    fmt: CAM_DEF.fmt,
    near: CAM_DEF.near,
    far: CAM_DEF.far,
    vc: false,
    layer: ensureLayer('Аннотации')
  };
  if (o.free) {
    e.a = Math.atan2(tp.y - p.y, tp.x - p.x);
    e.pitch = 0;
    e.d = Math.max(1000, dist(p, tp));
  } else {
    e.tp = tp;
    e.th = CAM_DEF.th;
  }
  return e;
}
/** The length of the cone on the plan, mm: to the target, a free camera — its `d`; not shorter than 1 m. */
const coneLen = (e, P0) => Math.max(1000, P0.hdist || +e.d || CAM_DEF.d);

XT.cam = {
  layer: 'Аннотации',
  anno: true,
  prims: e => {
    const P0 = camPose(e, 0),
      c = camCone(e, 0, coneLen(e, P0));
    return [
      { t: 's', a: e.p, b: c.l },
      { t: 's', a: e.p, b: c.r },
      { t: 's', a: e.p, b: P(P0.eye[0] + P0.dir[0] * coneLen(e, P0), P0.eye[1] + P0.dir[1] * coneLen(e, P0)) }
    ];
  },
  dist: (e, p) => dist(e.p, p),
  keys: e =>
    e.tp && !camFree(e)
      ? [
          { p: e.p, k: 'ins' },
          { p: e.tp, k: 'end' }
        ]
      : [{ p: e.p, k: 'ins' }],
  sample: e => {
    const P0 = camPose(e, 0);
    return [e.p, P(P0.tgt[0], P0.tgt[1])];
  },
  map: (n, e, f) => {
    n.p = f(e.p);
    if (e.tp) n.tp = f(e.tp);
    if (camFree(e)) {
      // the direction through two mapped points: it follows a move, a turn and a mirror alike
      const q = f(P(e.p.x + Math.cos(e.a || 0) * 100, e.p.y + Math.sin(e.a || 0) * 100));
      n.a = Math.atan2(q.y - n.p.y, q.x - n.p.x);
    }
  },
  grips: (e, set) => {
    const P0 = camPose(e, 0),
      L = coneLen(e, P0),
      c = camCone(e, 0, L);
    const out = [{ p: e.p, apply: set((n, p) => (n.p = p)) }];
    if (camFree(e)) {
      out.push({
        p: P(e.p.x + Math.cos(P0.yaw) * L, e.p.y + Math.sin(P0.yaw) * L),
        apply: set((n, p) => {
          n.a = Math.atan2(p.y - n.p.y, p.x - n.p.x);
          n.d = Math.max(1000, dist(n.p, p));
        })
      });
    } else out.push({ p: e.tp, apply: set((n, p) => (n.tp = p)) });
    // the edges of the cone: the angle between an edge and the direction is the focal length
    out.push({ p: c.l, apply: set((n, p) => (n.f = camFFromEdge(n, 0, p))) });
    out.push({ p: c.r, apply: set((n, p) => (n.f = camFFromEdge(n, 0, p))) });
    return out;
  },
  draw(e, color, o, ghost) {
    const P0 = camPose(e, 0),
      L = coneLen(e, P0),
      c = camCone(e, 0, L);
    const on = !!(o && o.sel),
      cur = camViewState.id === e.id;
    const col = ghost ? C.ghost : on ? C.sel : cur ? '#ffb340' : '#35b6c9';
    const s0 = w2s(e.p);
    ctx.save();
    // the cone of view
    const sl = w2s(c.l),
      sr = w2s(c.r);
    ctx.globalAlpha = ghost ? 0.4 : 1;
    ctx.fillStyle = col + '22';
    ctx.strokeStyle = col;
    ctx.lineWidth = o && o.hover ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(s0.x, s0.y);
    ctx.lineTo(sl.x, sl.y);
    ctx.lineTo(sr.x, sr.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // the line to the target (or the axis of a free one) and the mark of the target
    const tp = camFree(e) ? P(P0.eye[0] + P0.dir[0] * L, P0.eye[1] + P0.dir[1] * L) : e.tp;
    const st = w2s(tp);
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(s0.x, s0.y);
    ctx.lineTo(st.x, st.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    if (camFree(e)) {
      ctx.moveTo(st.x - 4, st.y - 4);
      ctx.lineTo(st.x + 4, st.y);
      ctx.lineTo(st.x - 4, st.y + 4);
    } else {
      ctx.arc(st.x, st.y, 5, 0, Math.PI * 2);
      ctx.moveTo(st.x - 8, st.y);
      ctx.lineTo(st.x + 8, st.y);
      ctx.moveTo(st.x, st.y - 8);
      ctx.lineTo(st.x, st.y + 8);
    }
    ctx.stroke();
    // the icon: a body and a lens turned along the view direction (screen px, turned with the plan)
    const ax = st.x - s0.x,
      ay = st.y - s0.y,
      al = Math.hypot(ax, ay) || 1;
    const ux = ax / al,
      uy = ay / al,
      vx = -uy,
      vy = ux;
    const pt = (a, b) => [s0.x + ux * a + vx * b, s0.y + uy * a + vy * b];
    ctx.fillStyle = col;
    ctx.beginPath();
    for (const [i, q] of [pt(-9, -6), pt(5, -6), pt(5, 6), pt(-9, 6)].entries())
      ctx[i ? 'lineTo' : 'moveTo'](q[0], q[1]);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    for (const [i, q] of [pt(5, -3), pt(12, -7), pt(12, 7), pt(5, 3)].entries())
      ctx[i ? 'lineTo' : 'moveTo'](q[0], q[1]);
    ctx.closePath();
    ctx.fill();
    if (view.k > 0.02) {
      ctx.fillStyle = col;
      ctx.font = `600 11px ${TFONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${camName(e)} · ${fmt(clampF(e.f))} мм`, s0.x + 14, s0.y - 12);
    }
    ctx.restore();
  },
  k3: () => null,
  group: e => `${camName(e)} · ${fmt(clampF(e.f))} мм`,
  name: e => camName(e),
  panel: e => {
    const fr = camFree(e);
    return (
      xGroups(e, [
        [
          'Камера',
          fr ? 'свободная' : 'нацеленная',
          [
            ['Название', 'name', 't'],
            [
              'Тип',
              'kind',
              's',
              [
                ['target', 'Нацеленная (камера + цель)'],
                ['free', 'Свободная (камера + направление)']
              ]
            ],
            ['Высота камеры над полом, мм', 'h', 'n'],
            ...(fr
              ? [
                  ['Наклон вверх (°)', 'pitch', 'n'],
                  ['Длина конуса, мм', 'd', 'n']
                ]
              : [['Высота цели над полом, мм', 'th', 'n']])
          ]
        ],
        [
          'Объектив и кадр',
          `${fmt(clampF(e.f))} мм`,
          cR(
            `Фокусное расстояние, мм (${CAM_F.min}–${CAM_F.max})`,
            `<input type="number" step="any" data-x="f" data-xt="n" value="${fmt(clampF(e.f))}">`
          ) +
            cR(
              `Угол обзора по ширине кадра ${CAM_SENSOR} мм, °`,
              `<input type="number" step="any" data-x="fovd" data-xt="n" value="${fmt(Math.round(fovFromF(clampF(e.f)) * 10) / 10)}">`
            ) +
            cR(
              'Формат кадра',
              `<select data-x="fmt">${CAM_FORMATS.map(([k, n]) => `<option value="${esc(k)}" ${e.fmt === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`
            )
        ],
        [
          'Отсечение и перспектива',
          e.vc ? 'вертикали прямые' : '',
          [
            ['Ближняя плоскость отсечения, мм', 'near', 'n'],
            ['Дальняя плоскость отсечения, мм', 'far', 'n'],
            ['Коррекция вертикальной перспективы (вертикали параллельны)', 'vc', 'b']
          ]
        ]
      ]) +
      `<div class="btnrow"><button class="btn ${camViewState.id === e.id ? 'pri' : ''}" data-xa="view">${camViewState.id === e.id ? 'Выйти из камеры' : 'Вид из камеры'}</button>${camViewState.id === e.id ? '<button class="btn" data-xa="update">Обновить камеру из вида</button>' : ''}</div>` +
      `<p class="hint">Ручки на плане: камера, цель (у свободной — направление), края конуса меняют фокусное расстояние. Рендер на лист — в панели листа: источник «Камера: …».</p>`
    );
  },
  onSet(e, p) {
    if (p === 'fovd') {
      e.f = fFromFov(e.fovd);
      delete e.fovd;
    }
    if (p === 'f' || p === 'fovd') e.f = Math.round(clampF(e.f) * 100) / 100;
    if (p === 'kind') {
      // the other kind keeps the direction the camera looks along now
      const z0 = camZ0(e);
      const old = { ...e, kind: e.kind === 'free' ? 'target' : 'free' };
      const P0 = camPose(old, z0);
      Object.assign(e, camFieldsFromPose(e, P0.eye, P0.tgt, z0));
      if (e.kind === 'free') {
        delete e.tp;
        delete e.th;
      } else {
        delete e.a;
        delete e.pitch;
        delete e.d;
      }
    }
    if (p === 'near') e.near = Math.max(1, +e.near || CAM_DEF.near);
    if (p === 'far' || p === 'near') e.far = Math.max((+e.near || 1) * 2, +e.far || CAM_DEF.far);
    if (camViewState.id === e.id) camViewApply(e);
  },
  action(e, a) {
    if (a === 'view') {
      if (camViewState.id === e.id) camViewExit();
      else camViewEnter(e.id);
    }
    if (a === 'update') camViewUpdate();
  },
  spec() {}
};

/* ---------- the command «Камера»: two clicks, the position and the target ---------- */
/** The command «КАМЕРА»: the position, then the target; puts a targeted camera with the defaults and selects it. */
function mkCam() {
  let a = null;
  return {
    name: 'cam',
    base: () => a,
    prompt: () => (!a ? 'Камера: точка стояния (позиция):' : 'Камера: точка цели (куда смотрит):'),
    onPoint(p) {
      if (!a) {
        a = p;
        return;
      }
      if (dist(a, p) < 100) return log('Цель совпадает с позицией: укажите другую точку', true);
      const e = camNew(a, p);
      pushUndo();
      entsPush(e);
      selSet([e.id]);
      changed();
      log(`${e.name} поставлена: фокусное ${fmt(e.f)} мм, кадр ${e.fmt}. «Вид из камеры» — в свойствах.`);
      return 'end';
    },
    onEnter: () => 'end',
    preview(cur) {
      if (!a) return;
      ghostSeg(a, cur);
      if (dist(a, cur) > 100) drawEnt(camNew(a, cur), 'ghost');
    }
  };
}
defineTools({
  cam: {
    command: { t: 'КАМЕРА', m: mkCam, a: ['cam', 'camera', 'камера'] },
    title: 'Камера: позиция и цель двумя щелчками; фокусное, формат кадра, отсечение — в свойствах · КАМЕРА',
    icon: '<rect x="2.5" y="6" width="10" height="8" rx="1.5"/><path d="M12.5 8.5l5-2.5v8l-5-2.5z"/><circle cx="7.5" cy="10" r="1.6" class="t"/>'
  }
});

/* ---------- the view from a camera ---------- */
/** Puts the 3D window to the lens and the place of the camera `e` (z0 — the floor of its level). Does not touch the camera of the project. */
function camViewApply(e, z0 = camViewState.z0) {
  const P0 = camPose(e, z0);
  const A = camAspect(e.fmt),
    f = clampF(e.f);
  const vc = !!e.vc && Math.abs(P0.pitch) < 1.4;
  camViewState.id = e.id;
  camViewState.z0 = z0;
  camViewState.vc = vc;
  camViewState.dist = P0.dist;
  const eye = P0.eye;
  // the vertical correction: the axis of the camera is horizontal, the lens is shifted
  const tgt = vc ? [eye[0] + Math.cos(P0.yaw) * P0.hdist, eye[1] + Math.sin(P0.yaw) * P0.hdist, eye[2]] : P0.tgt;
  V3.cam.position.set(eye[0], eye[1], eye[2]);
  V3.ctl.target.set(tgt[0], tgt[1], tgt[2]);
  V3.ctl.update();
  setCamView({
    aspect: A,
    tanVF: CAM_SENSOR / 2 / f / A,
    near: Math.max(1, +e.near || CAM_DEF.near),
    far: Math.max(+e.near * 2 || 200, +e.far || CAM_DEF.far),
    vpitch: vc ? P0.pitch : 0,
    vc,
    safe: true,
    label: `${camName(e)} · ${fmt(f)} мм · ${CAM_FORMATS.find(x => x[0] === e.fmt)?.[1] || e.fmt}`
  });
  req3();
  dirty();
}
/** «Вид из камеры»: the 3D window looks from the camera `id` (opens the 3D window beside the plan when only the plan is shown). */
export function camViewEnter(id) {
  const c = camById(id);
  if (!c) return false;
  if (c.lv !== LV().cur) switchLevel(c.lv, true);
  if (sceneState.viewMode === 'plan' || sceneState.viewMode === 'spec') setView('split');
  if (!init3D()) return false;
  camViewApply(c.e, c.z0);
  camBar(true);
  log(
    `Вид из камеры «${camName(c.e)}»: орбита и сдвиг свободны, камера проекта не меняется, пока не нажато «Обновить камеру из вида»`
  );
  return true;
}
/** Leaves the view from a camera: the 3D window gets its own lens back (the position it stands in stays). */
export function camViewExit() {
  if (camViewState.id == null) return false;
  camViewState.id = null;
  setCamView(null);
  camBar(false);
  dirty();
  return true;
}
/**
 * «Обновить камеру из вида»: the camera of the project takes the place and the direction of the 3D window (with the vertical correction — the direction of
 * the centre of the frame, so that the picture of the camera stays as seen). One undo step. Returns the camera or null.
 */
export function camViewUpdate() {
  const c = camViewState.id != null ? camById(camViewState.id) : null;
  if (!c || !V3.inited) return null;
  const pos = V3.cam.position,
    tg = V3.ctl.target;
  const eye = [pos.x, pos.y, pos.z];
  let d = [tg.x - pos.x, tg.y - pos.y, tg.z - pos.z];
  const L = Math.hypot(...d) || 1;
  d = d.map(v => v / L);
  if (camViewState.vc && V3.camView && V3.camView.vc) {
    // the centre of the frame looks `shift` below the axis: the axis plus the up vector times (−shift · tanV)
    const k = -(V3.camShift || 0) * (V3.camFrame ? V3.camFrame.tanV : 0);
    const h = Math.hypot(d[0], d[1]) || 1;
    // the up vector of the camera at the pitch of the axis
    const up = [(-d[2] * d[0]) / h, (-d[2] * d[1]) / h, h];
    d = [d[0] + up[0] * k, d[1] + up[1] * k, d[2] + up[2] * k];
    const l2 = Math.hypot(...d);
    d = d.map(v => v / l2);
  }
  const dist0 = camViewState.dist || L;
  const tgt = [eye[0] + d[0] * dist0, eye[1] + d[1] * dist0, eye[2] + d[2] * dist0];
  pushUndo();
  Object.assign(c.e, camFieldsFromPose(c.e, eye, tgt, c.z0));
  changed();
  camViewApply(c.e, c.z0);
  log(`Камера «${camName(c.e)}» обновлена из вида`);
  return c.e;
}
/** The small bar over the 3D window in the view from a camera: «Обновить камеру из вида», «Выйти». */
function camBar(on) {
  const host = V3.host;
  if (!host) return;
  let bar = host.querySelector('#v3cambar');
  if (!on) {
    if (bar) bar.remove();
    return;
  }
  if (bar) return;
  bar = document.createElement('div');
  bar.id = 'v3cambar';
  bar.innerHTML =
    '<button class="btn pri" data-cb="update">Обновить камеру из вида</button><button class="btn" data-cb="exit">Выйти из камеры</button>';
  bar.addEventListener('pointerdown', ev => ev.stopPropagation());
  bar.querySelector('[data-cb="update"]').onclick = () => camViewUpdate();
  bar.querySelector('[data-cb="exit"]').onclick = () => camViewExit();
  host.appendChild(bar);
}
