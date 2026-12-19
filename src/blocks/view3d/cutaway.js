/**
 * view3d/cutaway.js
 *
 * 3D cutaway (walls between camera and view centre drop to a low stub; columns and beams across the cut are clipped and capped,
 * a beam wholly above the cut is hidden).
 */
import { S, documentState, layerOf, scrHidden, visible } from '../../core/document.js';
import { $, D2R } from '../../core/env.js';
import { MB } from '../../core/mesh.js';
import { query } from '../../core/query.js';
import { XT } from '../../core/xt.js';
import {
  MATS,
  SHEETS,
  arcPrism,
  byId,
  clipX,
  computeType,
  lvCur,
  nicheBands,
  nicheHoles,
  prismL,
  rectSub,
  typeOf,
  wallFrame,
  wallInfo,
  wallNiches,
  wallPieces
} from '../building/index.js';
import { wallBand } from '../building/walls/wall-taper.js';
import { hex2rgb } from '../catalog/index.js';
import { rgbHex } from '../routing/index.js';
import { disposeObj, sync3DSoon } from './build.js';
import { clipFill, netShown } from './network-view.js';
import { V3, groupAddMesh, meshGroup } from './scene.js';
import { capFillRule, renderScene } from './section-caps.js';

/* ---------- Sims-like cutaway: walls between camera and view centre drop to a low stub ---------- */
export const CUTM = { off: 'полные', cut: 'срез', low: 'низкие' },
  CUTH = [150, 400, 900, 1200];
export function cutCfg() {
  if (!S.x.cut) S.x.cut = { mode: 'off', h: 400 };
  return S.x.cut;
}
export function cutSet(obj, k, z0) {
  const u = obj.userData;
  if (!u.cut0) u.cut0 = { sz: obj.scale.z, pz: obj.position.z };
  if (k >= 0.999) {
    if (obj.scale.z !== u.cut0.sz || obj.position.z !== u.cut0.pz) {
      obj.scale.z = u.cut0.sz;
      obj.position.z = u.cut0.pz;
      obj.updateMatrixWorld && obj.updateMatrixWorld(true);
    }
    return;
  }
  obj.scale.z = u.cut0.sz * k;
  obj.position.z = u.cut0.pz * k + z0 * (1 - k);
  obj.updateMatrixWorld && obj.updateMatrixWorld(true);
}
/* ---------- «Потолок»: what is above the room is hidden by kind — roof, finished ceiling, floor slab above ---------- */
export const TOPK = { roof: 'Крыша', ceil: 'Чистовой потолок', slab: 'Перекрытие', beam: 'Ригели' };
/** Hidden kinds of the top of the room in 3D (true = hidden). */
export function topCfg() {
  if (!S.x.top) S.x.top = {};
  return S.x.top;
}
/**
 * Is a slab one over the rooms (not the floor slab of its level): a «Плита потолка» (role 'ceil', whatever its height —
 * it follows the room height, not the level one) or any slab whose top lies at the ceiling mark.
 * @param {object} e slab
 */
function slabAbove(e) {
  return e.role === 'ceil' || (+e.z || 0) >= (S.ceil || 2700) - 60;
}
/**
 * Kind of an element for the «Потолок» switch: roof, finished ceiling, slab over the level, beam (ригель, балка: the type `beam`
 * of every material; columns stay, and so do the lintels over openings — they are no elements) or null.
 */
function topKind(e) {
  const xk = XT[e.type] && XT[e.type].topKind; // the type says itself (XT.beam: 'beam')
  if (xk) return xk;
  if (e.type === 'roof') return 'roof';
  if (e.type === 'ceil') return 'ceil';
  if (e.type === 'slab' && slabAbove(e)) return 'slab';
  return null;
}
export function topLabels() {
  const T = topCfg(),
    n = Object.keys(TOPK).filter(k => T[k]).length;
  const b = $('#v3top');
  if (b) {
    b.textContent = n ? `Потолок: скрыто ${n} из ${Object.keys(TOPK).length}` : 'Потолок';
    const car = document.createElement('i'); // the caret stands on the line of the label (docs/UI-LAYOUT.md, buttons of lists)
    car.className = 'car';
    car.textContent = '▾';
    b.appendChild(car);
    b.classList.toggle('on', n > 0);
  }
  document
    .querySelectorAll('#v3gTop [data-top]:not([data-top="all"])')
    .forEach(x => x.classList.toggle('on', !T[x.dataset.top]));
}
// id → k (height factor) or 'hide'
function cutPlan() {
  const C = cutCfg(),
    res = new Map();
  const TH = topCfg();
  if (Object.keys(TOPK).some(k => TH[k]))
    for (const e of S.ents) {
      const k = topKind(e);
      if (k && TH[k]) res.set(e.id, 'hide');
    }
  if (C.mode === 'off' || !V3.inited) return res;
  const cam = V3.cam.position,
    T = V3.ctl.target;
  let dx = T.x - cam.x,
    dy = T.y - cam.y;
  const l = Math.hypot(dx, dy);
  const flat = l < 1 || Math.abs(cam.z - T.z) / l > 6;
  dx /= l || 1;
  dy /= l || 1;
  const sd = p => (p.x - T.x) * dx + (p.y - T.y) * dy;
  const lvz = S.x.lv ? lvCur().z || 0 : 0;
  for (const e of S.ents) {
    if (res.get(e.id) === 'hide') continue; // hidden by «Потолок»: no cut of its own (a beam is cut like a column otherwise)
    const sb = (XT[e.type] || {}).cutSpan ? XT[e.type].cutSpan(e) : null;
    if (sb) {
      // columns and beams: the part above the cut is clipped and the section is capped by the stencil (renderCut); a body that
      // lies wholly above the cut (a beam under the floor above) is hidden — in the cut area, and while the camera is above it
      const near = C.mode === 'low' || (!flat && C.mode === 'cut' && Math.min(...sb.pts.map(sd)) < -150);
      if (sb.z1 <= C.h + 1) continue;
      if (sb.z0 >= C.h - 1) {
        if (near || flat || cam.z > lvz + sb.z1) res.set(e.id, 'hide');
      } else if (near) res.set(e.id, C.h / sb.z1);
    } else if (e.type === 'wall') {
      const h = e.h || S.ceil || 2700;
      if (h <= C.h + 1) continue;
      let cut = C.mode === 'low';
      if (C.mode === 'cut' && !flat) {
        {
          const ux = e.b.x - e.a.x,
            uy = e.b.y - e.a.y,
            ul = Math.hypot(ux, uy) || 1,
            nx = -uy / ul,
            ny = ux / ul;
          const sc = (cam.x - e.a.x) * nx + (cam.y - e.a.y) * ny,
            stt = (T.x - e.a.x) * nx + (T.y - e.a.y) * ny;
          const sep =
            Math.sign(sc) !== Math.sign(stt) && Math.abs(sc) > (e.th || 0) / 2 && Math.abs(stt) > (e.th || 0) / 2 + 50;
          const px = -dy,
            py = dx,
            la = (e.a.x - T.x) * px + (e.a.y - T.y) * py,
            lb = (e.b.x - T.x) * px + (e.b.y - T.y) * py;
          const hw =
            Math.hypot(cam.x - T.x, cam.y - T.y, cam.z - T.z) *
            Math.tan(((V3.cam.fov || 45) * D2R) / 2) *
            (V3.cam.aspect || 1.5) *
            1.2;
          cut = sep && Math.max(la, lb) > -hw && Math.min(la, lb) < hw;
        }
      }
      if (cut) res.set(e.id, C.h / h);
    } else if (e.type === 'ceil') {
      // ceilings and ceiling slabs hide only while the camera looks from above them; from inside a room they stay
      if (cam.z > lvz + (+e.z || 0)) res.set(e.id, 'hide');
    } else if (e.type === 'slab' && slabAbove(e)) {
      if (cam.z > lvz + (+e.z || 0) - (+e.th || 200)) res.set(e.id, 'hide');
    }
  }
  for (const e of query(['door', 'window']))
    if (typeof res.get(e.host) === 'number' && (e.type === 'door' || (e.sill || 0) + 0 >= 0)) res.set(e.id, 'hide');
  return res;
}
/**
 * «Потолок» for the levels above the current one (3D «все этажи»): their roof, ceilings and slabs are over the rooms of the
 * current level too, so the same switches hide them. Not a wall cutaway: only the kinds switched off in the menu.
 * @param {Map} R plan of cutPlan (not changed)
 */
function hideUpperLevels(R) {
  if (!S.x.lv) return;
  const TH = topCfg(),
    cur = lvCur();
  for (const [id, o] of V3.objs) {
    if (o.lv == null || o.lv === cur.id) continue;
    const lv = S.x.lv.list.find(l => l.id === o.lv),
      e = lv && (S.x.lv.ents[o.lv] || []).find(x => x.id === id);
    if (!e || lv.z <= cur.z + 1) continue;
    const k = topKind(e);
    if (k && TH[k]) {
      if (o.obj.visible) {
        o.obj.visible = false;
        o.cutHid = true;
      }
    } else if (o.cutHid) {
      o.cutHid = false;
      sync3DSoon(); // the sync of levels puts the visibility back: it knows which levels are shown
    }
  }
}
export function applyCut(X) {
  if (!V3.inited) return;
  const R = cutPlan();
  const ids = new Set();
  for (const [id, v] of R) if (typeof v === 'number') ids.add(id);
  for (const e of query(['door', 'window'])) if (ids.has(e.host)) ids.add(e.id);
  for (const [id, o] of V3.objs) {
    const e = byId(id);
    if (!e) continue;
    if (o.obj.userData.cut0) cutSet(o.obj, 1, 0);
    const r = R.get(id);
    if (r === 'hide') {
      if (o.obj.visible) {
        o.obj.visible = false;
        o.cutHid = true;
      }
    } else if (o.cutHid) {
      const L = layerOf(e);
      o.obj.visible = !!(L && L.on && netShown(e)) && !scrHidden(e);
      o.cutHid = false;
    }
  }
  hideUpperLevels(R);
  if (X)
    for (const g of X.extra.children) {
      if (g.userData.cut0) cutSet(g, 1, 0);
      if (R.get(g.userData.eid) === 'hide') g.visible = false;
    }
  V3.cutIds = ids;
  // the cut height is counted from the floor of the current level (the 3D of that level is lifted by its elevation)
  V3.cutH = cutCfg().h + (S.x.lv ? lvCur().z || 0 : 0);
  V3.cutLv = S.x.lv ? lvCur().z || 0 : 0;
  V3.cutN = [...R.values()].filter(v => typeof v === 'number').length;
  if (V3.cutLbl !== cutCfg().mode + cutCfg().h) {
    V3.cutLbl = cutCfg().mode + cutCfg().h;
    cutLabels();
    topLabels();
  }
}
// section caps on cut walls (the other cut elements — columns, beams — are capped by the stencil in renderCut): every layer of the wall in its own colour (darker), openings and niches respected
function cutCaps(ids, h) {
  const key = documentState.docVer + '|' + h + '|' + [...ids].join(',');
  if (V3.capKey === key && V3.caps) return V3.caps;
  if (V3.caps) disposeObj(V3.caps);
  const g = new THREE.Group();
  for (const id of ids) {
    const w = byId(id);
    if (!w || w.type !== 'wall' || !visible(w)) continue;
    const wi = wallInfo(w),
      ct = computeType(typeOf(w)),
      F = wallFrame(w),
      mb = MB(F.xf),
      mbA = MB(null);
    const hz = h - (+w.z || 0);
    if (hz <= 0 || hz >= w.h) continue;
    const xs = wallPieces(wi, w.h).filter(p => p.z0 <= hz && p.z1 >= hz);
    const nich = wallNiches(w);
    let y = w.th / 2;
    mb.tag('Срез стены');
    for (const l of ct.layers) {
      const y1 = y,
        y0 = y - l.th;
      y = y0;
      const col =
        l.cls === 'gkl'
          ? (SHEETS[l.sheet] || SHEETS['ГКЛ']).col
          : l.cls === 'ins'
            ? '#d9c06a'
            : l.cls === 'air'
              ? '#3a4048'
              : (MATS[l.m] || { col: '#c9c3b8' }).col;
      for (const [b0, b1] of nicheBands(w, nich, y0, y1)) {
        const lyr = wallBand(w, wi.lp, b0, b1);
        const hs = nicheHoles(w, nich, b0, b1).filter(n => n.z0 < hz && n.z1 > hz);
        for (const p0 of xs)
          for (const p of rectSub(
            { x0: p0.x0, x1: p0.x1, z0: 0, z1: 1 },
            hs.map(n => ({ x0: n.x0, x1: n.x1, z0: 0, z1: 1 }))
          )) {
            const q = clipX(lyr, p.x0, p.x1);
            const cc = rgbHex(hex2rgb(col).map(v => v * 0.62));
            if (q.length >= 3 && wi.arc) arcPrism(mbA, wi.arc, q, hz - 3, hz - 0.6, cc, +w.z || 0);
            else if (q.length >= 3) prismL(mb, q, hz - 3, hz - 0.6, cc);
          }
      }
    }
    groupAddMesh(g, meshGroup(mb.meshes(), {}));
    if (wi.arc) groupAddMesh(g, meshGroup(mbA.meshes(), {}));
  }
  V3.caps = g;
  V3.capKey = key;
  return g;
}
// two passes: everything except the cut walls, then only the cut walls clipped at the cut height (+ caps). Geometry is never changed.
export function renderCut(extra) {
  const r = V3.r,
    ids = V3.cutIds;
  if (!ids || !ids.size || cutCfg().mode === 'off') {
    renderScene(r, V3.scene, V3.cam, { mode: capFillRule('v3', clipFill()) });
    return;
  }
  const h = V3.cutH,
    idOf = o => (o.userData.id != null ? o.userData.id : o.userData.eid);
  const list = [...V3.root.children, ...(extra ? extra.children : [])].map(o => ({
    o,
    v: o.visible,
    c: ids.has(idOf(o))
  }));
  const ac = r.autoClear,
    su = r.shadowMap.autoUpdate,
    cp = r.clippingPlanes,
    gv = V3.grid.visible,
    tv = V3.tc.visible,
    bg = V3.scene.background;
  let caps = null;
  try {
    for (const it of list) if (it.c) it.o.visible = false;
    r.render(V3.scene, V3.cam);
    for (const it of list) it.o.visible = it.c && it.v;
    V3.grid.visible = false;
    V3.tc.visible = false;
    caps = cutCaps(ids, h - (V3.cutLv || 0));
    caps.position.z = V3.cutLv || 0;
    caps.updateMatrixWorld && caps.updateMatrixWorld(true);
    V3.scene.add(caps);
    V3.scene.background = null;
    r.autoClear = false;
    r.shadowMap.autoUpdate = false;
    r.clippingPlanes = [...(cp || []), new THREE.Plane(new THREE.Vector3(0, 0, -1), h)];
    // the cut columns and beams are closed solids: stencil caps in the colour of their material (the walls have their own caps,
    // the other elements are not capped here)
    renderScene(r, V3.scene, V3.cam, {
      mode: 'mat',
      skip: own => {
        const e = byId(idOf(own));
        return !e || !(XT[e.type] || {}).cutSpan;
      }
    });
  } finally {
    V3.scene.background = bg;
    r.autoClear = ac;
    r.shadowMap.autoUpdate = su;
    r.clippingPlanes = cp;
    if (caps) V3.scene.remove(caps);
    V3.grid.visible = gv;
    V3.tc.visible = tv;
    for (const it of list) it.o.visible = it.v;
  }
}
// picking ignores the invisible upper part of cut walls
export function cutAbove(h) {
  // the hit lies in the part cut off by a clipping plane (section «Подрезать 3D», section plane of the camera): invisible, not pickable
  const pl = V3.r && V3.r.clippingPlanes;
  if (pl && pl.length && h.point && pl.some(q => q.distanceToPoint(h.point) < -0.5)) return true;
  if (!V3.cutIds || !V3.cutIds.size || cutCfg().mode === 'off') return false;
  let o = h.object;
  while (o && o.userData.id === undefined && o.userData.eid === undefined) o = o.parent;
  if (!o) return false;
  const id = o.userData.id != null ? o.userData.id : o.userData.eid;
  return V3.cutIds.has(id) && h.point.z > V3.cutH + 1;
}
export function cutReset() {
  if (!V3.inited) return;
  for (const [id, o] of V3.objs) {
    const e = byId(id);
    cutSet(o.obj, 1, 0);
    if (o.cutHid && e) {
      const L = layerOf(e);
      o.obj.visible = !!(L && L.on && netShown(e)) && !scrHidden(e);
      o.cutHid = false;
    }
  }
}
export function cutLabels() {
  const C = cutCfg();
  const a = $('#v3cut'),
    b = $('#v3cuth');
  if (a) {
    a.textContent = 'Стены: ' + CUTM[C.mode];
    a.classList.toggle('on', C.mode !== 'off');
  }
  if (b) {
    b.textContent = 'Срез: ' + C.h;
    b.hidden = C.mode === 'off';
  }
}
