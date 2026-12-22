/**
 * view3d/build.js
 *
 * Builds three.js objects for entities and keeps the 3D scene in sync with the model.
 */
import {
  S,
  documentState,
  elemVis,
  hideState,
  layerOf,
  pickable,
  scrDimmed,
  scrHidden,
  uiHooks,
  visible
} from '../../core/document.js';
import { $, D2R, cin } from '../../core/env.js';
import { P, clamp } from '../../core/geom.js';
import { afterChange, save } from '../../core/history.js';
import { MB, meshState, roundPath } from '../../core/mesh.js';
import { selAdd, selClear, selDel } from '../../core/model-api.js';
import { NV, XT } from '../../core/xt.js';
import { run } from '../../ui/menubar.js';
import {
  SILL_M,
  buildAlu3,
  byId,
  closerSet,
  doorInner3,
  doorModel,
  doorSeal3,
  entryFrame,
  entryLeaf,
  handleSet,
  hingeAtHigh,
  hingeSet,
  leafBody,
  leafRot,
  lvEntById,
  slabCsgMeshes,
  slabHoles,
  slabOutline,
  slabPierce,
  stopSet,
  sync3DLevels,
  winBar,
  winDrip,
  winFixedBead,
  winFrameRing,
  winHandle,
  winHinges,
  winModel,
  winSashRing,
  winSill
} from '../building/index.js';
import { ASSETS, hex2rgb, skinsState } from '../catalog/index.js';
import { commandsState, finishIf, selEnts } from '../commands/index.js';
import { DEF_MODS, LCD, blkMeshes, defBlk, lightMesh, panelMeshes, wireColor, wireEng3D } from '../electrical/index.js';
import { ductBody3, ductDetails3, ductPath3, flexBuild, hvShade, penetrationMesh } from '../hvac/index.js';
import { DEVK, devF, ductW, rgbHex, sizeWH, sysOf } from '../routing/index.js';
import { renderSpec } from '../spec/index.js';
import { esc, log, progressStart } from '../uikit/index.js';
import { leafColor, offsetLine, resize, selChanged, stopPos } from '../view2d/index.js';
import { bindCats, catsUI, sceneVis, vwExtra } from '../views/index.js';
import { batchBegin } from './batch.js';
import { CUTH, CUTM, TOPK, applyCut, cutAbove, cutCfg, cutLabels, renderCut, topCfg, topLabels } from './cutaway.js';
import { applyClip, ghostMat, isNetEnt, netShown } from './network-view.js';
import { oa3Attach, oaHitGrp } from './open-anim-3d.js';
import { W3 } from './placing.js';
import { tqCycle } from './quality.js';
import {
  MATC,
  V3,
  camLocked,
  cats3,
  edgeMat,
  fitPixelRatio,
  geoRelease,
  init3D,
  is3D,
  lodApply,
  lodOk,
  matFor,
  meshGroup,
  req3,
  sceneState,
  xrayMat
} from './scene.js';

const M3X = { key: null, X: null };
/** Does the view leave the scene as it is (no x-ray, cutaway, section, categories): then batch.js may draw the merged copies. «Потолок» (hidden roof, ceilings) only hides objects: the chunks with them fall back and are built again without them. */
function batchPlain(cats) {
  return (
    !V3.xray &&
    cutCfg().mode === 'off' &&
    S.x.clip == null &&
    !Object.keys(cats).length &&
    !(V3.r.clippingPlanes && V3.r.clippingPlanes.length)
  );
}
export function render3Main() {
  const cats = cats3();
  if (!Object.keys(cats).length || typeof sceneVis !== 'function') {
    try {
      applyCut(null);
    } catch (err) {
      console.error(err);
    }
    try {
      lodApply(); // the window or the lens may have changed: the size of the parts on the screen with it
    } catch (err) {
      console.error(err);
    }
    // lod2: the merged copies of the small meshes (batch.js), when nothing in the view changes the scene
    const bk = batchBegin({ plain: batchPlain(cats), busy: sync3DBusy() });
    try {
      renderCut(null);
    } finally {
      bk();
    }
    return;
  }
  try {
    if (M3X.key !== documentState.docVer || !M3X.X) {
      if (M3X.X) disposeObj(M3X.X.extra);
      M3X.X = vwExtra({ detail: true, cats }, () => true, null);
      M3X.key = documentState.docVer;
    }
    const X = M3X.X;
    X.cats = cats;
    const hid = X.hide.map(o => [o, o.visible]);
    X.hide.forEach(o => (o.visible = false));
    X.extra.children.forEach(g => {
      const e = byId(g.userData.eid);
      g.visible = !!e && visible(e);
    });
    try {
      applyCut(X);
    } catch (err) {
      console.error(err);
    }
    try {
      lodApply(X.extra);
    } catch (err) {
      console.error(err);
    }
    V3.scene.add(X.extra);
    const rv = sceneVis(X);
    try {
      renderCut(X.extra);
    } finally {
      rv();
      V3.scene.remove(X.extra);
      hid.forEach(([o, v]) => (o.visible = v));
    }
  } catch (err) {
    console.error(err);
    V3.r.render(V3.scene, V3.cam);
  }
}
function renderCats3() {
  const p = $('#v3cats');
  if (!p || p.hidden) return;
  S.x.cats3 = S.x.cats3 || {};
  const e = S.x.clip != null ? byId(S.x.clip) : null;
  p.innerHTML =
    `<div class="v3cats-h"><b>Состав в 3D</b><button class="x" data-close aria-label="Закрыть">×</button></div>` +
    catsUI({ cats: S.x.cats3 }) +
    (e
      ? `<p class="hint">Включена подрезка по разрезу «${esc(e.name || '')}» — к этим настройкам добавляются настройки состава этого разреза из «Проектных видов».</p>`
      : '<p class="hint">Стены при фильтре показываются послойно: листы, каркас, утеплитель.</p>');
  p.querySelector('[data-close]').onclick = () => {
    p.hidden = true;
  };
  bindCats(p, { cats: S.x.cats3 }, () => {
    save();
    req3();
  });
  $('#v3catsBtn').classList.toggle('on', Object.keys(cats3()).length > 0);
}
/**
 * The first visible hit of the ray through the pointer: what a clipping plane (section «Подрезать 3D», section plane of the camera) or the cutaway
 * cuts off is skipped (see cutAbove).
 * @param {{clientX:number,clientY:number}} e pointer event
 * @param {boolean} [anyMesh] the first visible mesh of any object (a point for a command); otherwise the first pickable element
 * @returns {null|{e:object|null,point:object,grp:*}}
 */
export function hit3(e, anyMesh) {
  const rect = V3.r.domElement.getBoundingClientRect();
  const m = new THREE.Vector2(
    ((e.clientX - rect.left) / rect.width) * 2 - 1,
    (-(e.clientY - rect.top) / rect.height) * 2 + 1
  );
  const rc = new THREE.Raycaster();
  rc.params.Line.threshold = 25;
  rc.setFromCamera(m, V3.cam);
  const hits = rc
    .intersectObjects(V3.root.children, true)
    .filter(h => !h.object.userData.edge && h.object.visible && (!anyMesh || h.object.isMesh) && !cutAbove(h));
  if (anyMesh) return hits.length ? { e: null, point: hits[0].point, grp: undefined } : null;
  for (const h of hits) {
    let o = h.object;
    while (o && o.userData.id === undefined) o = o.parent;
    if (o && o.visible) {
      const e = byId(o.userData.id);
      if (e && pickable(e)) return { e, point: h.point, grp: oaHitGrp(h) };
    }
  }
  return null;
}
export function pick3(ev) {
  if (commandsState.cmd && commandsState.cmd.pick3) {
    const p = commandsState.cmd.pick3(ev);
    if (p) {
      finishIf(commandsState.cmd.onPoint(p));
      if (commandsState.cmd && commandsState.cmd.preview3) commandsState.cmd.preview3(commandsState.cmd.pick3(ev));
    }
    return;
  }
  const h = hit3(ev);
  // a command that takes the clicked objects itself (КОПИРОВАТЬСВОЙСТВА)
  if (commandsState.cmd && commandsState.cmd.pickEnts) {
    if (h) finishIf(commandsState.cmd.pickEnts([h.e], 'click'));
    return;
  }
  if (!h) {
    if (!ev.shiftKey) selClear();
  } else if (
    h.grp &&
    !ev.shiftKey &&
    S.sel.size === 1 &&
    S.sel.has(h.e.id) &&
    uiHooks.frontTap &&
    uiHooks.frontTap(h.e, h.grp)
  ) {
    // a tap on a front of the selected furniture or on the leaf of the selected door opens / closes it (open-anim-3d), the selection stays
    return;
  } else if (ev.shiftKey) {
    S.sel.has(h.e.id) ? selDel(h.e.id) : selAdd(h.e.id);
  } else {
    selClear();
    selAdd(h.e.id);
  }
  selChanged();
}
function key3Base(e) {
  if (e.type === 'inst') return JSON.stringify([e.asset, ASSETS.has(e.asset), e.p, e.rot, e.z]);
  const X = XT[e.type];
  if (X && X.build3) {
    const k = X.k3 ? X.k3(e) : 0;
    return k === null ? null : X.k3own ? JSON.stringify(k) : JSON.stringify([e, k]);
  }
  return null;
}
export function boxesGroup(xf, build, opts) {
  const mb = MB(xf);
  build(mb);
  return meshGroup(mb.meshes(), opts);
}
/** 3D model of a slab (XT.slab.build3): extruded outline with holes, cut by CSG where walls of the level below rise through it. */
export function buildSlab3(e) {
  if (e.pts.length < 3) return null;
  // walls of the level below rising through the slab (second light): cut by CSG
  const cuts = slabPierce(e);
  if (cuts.length) {
    const g = meshGroup(slabCsgMeshes(e, slabOutline(e), slabHoles(e), cuts, MATC.slab), { edges: true });
    g.position.z = (e.z || 0) - e.th;
    return g;
  }
  const sh = new THREE.Shape(slabOutline(e).map(p => new THREE.Vector2(p.x, p.y)));
  try {
    for (const h of slabHoles(e)) sh.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p.x, p.y))));
  } catch (err) {}
  const geo = new THREE.ExtrudeGeometry(sh, { depth: e.th, bevelEnabled: false });
  const m = new THREE.Mesh(geo, matFor(hex2rgb(MATC.slab)));
  m.userData.base = m.material;
  m.receiveShadow = true;
  m.castShadow = true;
  const g = new THREE.Group();
  g.add(m);
  const l = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 28), edgeMat());
  l.userData.edge = true;
  l.visible = V3.edges;
  g.add(l);
  g.position.z = (e.z || 0) - e.th;
  return g;
}
/** 3D model of a duct (XT.duct.build3): rectangular body or swept round duct, flex, fittings, taps, penetrations. */
export function buildDuct3(e, trans = []) {
  const sy = sysOf(e.sys),
    ins = e.ins || 0;
  // the colour of the system (7.1): saturated, a little lighter; insulated — the system tint on the jacket
  const col = rgbHex(hex2rgb(sy.col).map(c => c * (ins ? 0.45 : 0.82) + (ins ? 0.85 * 0.55 : 0.18)));
  const mb = MB(),
    z = e.z || 0,
    W = ductW(e) + 2 * ins,
    Hh = (e.shape === 'rect' ? e.hh : e.d) + 2 * ins,
    rr = W / 2;
  if (e.flex) {
    flexBuild(e, mb, col);
    try {
      penetrationMesh(mb, e);
    } catch (err) {
      console.error(err);
    }
    return meshGroup(mb.meshes(), {});
  }
  const pts = ductPath3(e);
  // a transition at an end (a spigot of another section): a short cone / loft instead of the first part of the duct
  const body = pts.map(p => p.slice());
  for (const t of trans) {
    const i = t.i === 0 ? 0 : body.length - 1,
      n = body[t.i === 0 ? 1 : body.length - 2];
    if (!n) continue;
    const a = body[i],
      l = Math.hypot(n[0] - a[0], n[1] - a[1], n[2] - a[2]) || 1;
    const k = Math.min(t.len, l * 0.9) / l;
    const b = [a[0] + (n[0] - a[0]) * k, a[1] + (n[1] - a[1]) * k, a[2] + (n[2] - a[2]) * k];
    mb.tag(`Переход ${t.name}`);
    const dark = rgbHex(hex2rgb(col).map(c => c * 0.75));
    if (t.s1.shape === 'round' && t.s2.shape === 'round') {
      mb.smooth(true);
      mb.sweep([a, b], [t.d2 / 2, rr], dark, 24);
      mb.smooth(false);
    } else
      t.loft(
        mb,
        a,
        b,
        t.s2,
        e.shape === 'rect' ? { shape: 'rect', w: W, hh: Hh } : { shape: 'round', d: 2 * rr },
        dark
      );
    body[i] = b;
  }
  // a rectangular duct: one body with mitred corners (nothing past the elbows)
  if (e.shape === 'rect') ductBody3(mb, body, W, Hh, col);
  if (e.shape !== 'rect') {
    const ends = [
      [e.from, 0],
      [e.to, pts.length - 1]
    ].map(([id, i]) => {
      const d = id != null ? byId(id) : null;
      return d && d.type === 'dev' && Math.abs(d.z - z) > 1 ? [pts[i][0], pts[i][1], d.z - 15] : null;
    });
    ductBody3(mb, [...(ends[0] ? [ends[0]] : []), ...body, ...(ends[1] ? [ends[1]] : [])], 2 * rr, 0, col, rr, ins);
  }
  [
    [e.from, 0],
    [e.to, pts.length - 1]
  ].forEach(([id, i]) => {
    const d = id != null ? byId(id) : null;
    if (d && d.type === 'dev') {
      const p = pts[i],
        top = [p[0], p[1], d.z - 15];
      if (Math.abs(d.z - z) > 1) {
        if (e.shape === 'rect') mb.obox([p[0], p[1], z - Hh / 2], top, W, Hh, col);
      }
    }
  });
  // the parts it is made of: joints of the straight bars, the ends of the elbows
  ductDetails3(mb, e, W, Hh, col, hvShade(col, -0.28));
  try {
    penetrationMesh(mb, e);
  } catch (err) {
    console.error(err);
  }
  return meshGroup(mb.meshes(), { edges: e.shape === 'rect' });
}
/** 3D model of a device (XT.dev.build3): socket/switch blocks, light fittings, the symbol model. */
export function buildDev3(e) {
  const g = devMeshes(e);
  g.position.set(e.p.x, e.p.y, 0);
  g.rotation.z = e.rot || 0;
  return g;
}
/**
 * The line a cable route is drawn along when the engineering view is off: the plan points at the cable height, the drops inside the
 * wall to the boxes at the ends, the corners rounded (R 45). The flow effect follows the same line.
 * @param {object} e the cable route
 * @returns {number[][]} points [x, y, z], mm
 */
export function wirePlain3(e) {
  const z = e.z || 0,
    pts = e.pts.map(p => [p.x, p.y, z]);
  const ends = [
    [e.from, 0],
    [e.to, pts.length - 1]
  ].map(([id, i]) => {
    const d = id != null ? byId(id) : null;
    if (!(d && d.type === 'dev' && Math.abs(d.z - z) > 1)) return null;
    // the drop goes inside the wall, not on its face
    const f = devF(d);
    pts[i] = [pts[i][0] - f.x * 25, pts[i][1] - f.y * 25, z];
    return [pts[i][0], pts[i][1], d.z];
  });
  return roundPath([...(ends[0] ? [ends[0]] : []), ...pts, ...(ends[1] ? [ends[1]] : [])], 45).pts;
}
/** 3D model of a cable route (XT.wire.build3): the real route (ceiling, screed, chases) or a plain tube with drops to the boxes. */
export function buildWire3(e) {
  // the real route: behind the ceiling / in the screed / in chases, drops inside the wall to the box
  if (S.elec.eng !== false) {
    const g = wireEng3D(e);
    if (g) return g;
  }
  const mb = MB();
  mb.sweep(wirePlain3(e), 8, wireColor(e), 8);
  return meshGroup(mb.meshes(), {});
}
export function build3(e) {
  if (e.type === 'inst') {
    const a = ASSETS.get(e.asset);
    let g;
    if (!a) {
      g = boxesGroup(null, mb => mb.box(-150, -150, 0, 150, 150, 300, '#d06060'), {});
    } else {
      if (!V3.geo.has(a.id)) V3.geo.set(a.id, new Map());
      g = meshGroup(a.meshes, { edges: a.tris < 20000, shared: V3.geo.get(a.id) });
    }
    g.position.set(e.p.x, e.p.y, e.z || 0);
    g.rotation.z = e.rot || 0;
    return g;
  }
  const X = XT[e.type];
  if (X && X.build3) return X.build3(e);
  return null;
}
export function sweepProfile(mb, pts, col, path, depth) {
  const n = pts.length,
    m = path.length;
  const off = pts.map(([X, Y]) => ({ q: offsetLine(path, -X), d: depth(Y) }));
  for (let i = 0; i < n; i++) {
    const A = off[i],
      B = off[(i + 1) % n];
    for (let k = 0; k < m - 1; k++) {
      const a = [A.q[k].x, A.d, A.q[k].y],
        b = [A.q[k + 1].x, A.d, A.q[k + 1].y],
        c = [B.q[k + 1].x, B.d, B.q[k + 1].y],
        d = [B.q[k].x, B.d, B.q[k].y];
      mb.tri3(col, a, b, c);
      mb.tri3(col, a, c, d);
    }
  }
  let tris = [];
  try {
    tris = THREE.ShapeUtils.triangulateShape(
      pts.map(p => new THREE.Vector2(p[0], p[1])),
      []
    );
  } catch (_) {}
  // the caps wound like the sides (the swept profile is a closed solid: MB.solid cuts the mortises of the door hardware out of the frame):
  // the sides look outwards when the profile (X, depth) runs clockwise; a cap looks back along the path at the start and on at the end
  let ar = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i],
      b = pts[(i + 1) % n];
    ar += a[0] * depth(b[1]) - b[0] * depth(a[1]);
  }
  const out = ar < 0 ? 1 : -1;
  for (const k of [0, m - 1]) {
    const a = path[k === 0 ? 0 : m - 2],
      b = path[k === 0 ? 1 : m - 1];
    const sg = (k === 0 ? -1 : 1) * out,
      hint = [(b.x - a.x) * sg, 0, (b.y - a.y) * sg];
    for (const t of tris) {
      const v = t.map(i => [off[i].q[k].x, off[i].d, off[i].q[k].y]);
      const u = [v[1][0] - v[0][0], v[1][1] - v[0][1], v[1][2] - v[0][2]],
        w = [v[2][0] - v[0][0], v[2][1] - v[0][1], v[2][2] - v[0][2]];
      const nn = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      if (nn[0] * hint[0] + nn[1] * hint[1] + nn[2] * hint[2] < 0) mb.tri3(col, v[0], v[2], v[1]);
      else mb.tri3(col, v[0], v[1], v[2]);
    }
  }
}
export function buildDoor3(e) {
  const M = doorModel(e);
  if (!M) return null;
  const c = M.c,
    z0 = M.I.w.z || 0;
  const P3 = (s, d, z) => {
    const p = M.Wp(s, d);
    return [p.x, p.y, z + z0];
  };
  const mb = MB(P3);
  // the moving groups of the leaves (open-anim-3d) do not split the meshes: a closed door is drawn as before
  mb.grpRuns(true);
  const moves = [];
  const U = [P(0, 0), P(0, M.H), P(M.W, M.H), P(M.W, 0)];
  const sw = (pts, col, dfn) => sweepProfile(mb, pts, col, U, dfn);
  // hinges positions
  const hz = [];
  const n = Math.max(2, c.hinges.count | 0);
  const zt = M.zt - c.hinges.top,
    zb_ = M.zb + c.hinges.bottom;
  for (let i = 0; i < n; i++)
    hz.push(n === 3 && c.hinges.count === 3 && i === 1 ? zt - 500 : zt - ((zt - zb_) * i) / (n - 1));
  if (n === 3) hz.sort((a, b) => b - a);
  // the hardware models of the leaves and their mortises in the leaf and the frame (door-models.js)
  M.leaves.forEach((l, i) => (l.gid = 'd' + i));
  for (const l of M.leaves) l.hw = XT.door && XT.door.hwPlan ? XT.door.hwPlan(l, M, c, hz) : null;
  mb.tag('Коробка');
  mb.cuts(M.leaves.flatMap(l => (l.hw ? l.hw.frameCuts : [])));
  mb.solid(() => sw(M.frPts, c.frame.color, y => M.Dm(y)));
  mb.cuts(null);
  mb.tag('Доборы');
  if (M.ext) sw(M.ext.pts, c.ext.color, y => M.Dm(y));
  for (const cs of [M.casA, M.casB]) {
    if (!cs) continue;
    mb.tag(cs === M.casA ? 'Наличник А' : 'Наличник Б');
    if (c.casing.join === '90') {
      const out = Math.max(...cs.pts.map(p => -p[0]));
      sweepProfile(mb, cs.pts, c.casing.color, [P(0, 0), P(0, M.H)], y => M.Dm(y));
      sweepProfile(mb, cs.pts, c.casing.color, [P(M.W, M.H), P(M.W, 0)], y => M.Dm(y));
      sweepProfile(mb, cs.pts, c.casing.color, [P(-out, M.H), P(M.W + out, M.H)], y => M.Dm(y));
    } else sw(cs.pts, c.casing.color, y => M.Dm(y));
  }
  const open = clamp(+c.open || 0, 0, 110);
  const lc = leafColor(e, M);
  for (const l of M.leaves) {
    const lm = MB((s, d, z) => {
      const q = leafRot(l, s, d, open);
      return P3(q[0], q[1], z);
    });
    lm.cuts(l.hw && l.hw.leafCuts);
    leafBody(lm, l, M, c, lc);
    lm.cuts(null);
    hingeSet(mb, lm, l, M, c, hz);
    if (c.mode === 'entry') entryLeaf(lm, mb, l, M, c);
    if (l.act) {
      if (c.handle.type !== 'none' || c.lock.type !== 'none') handleSet(lm, mb, l, M, c);
      stopSet(mb, l, M, c, c.stop.type === 'floor' ? stopPos(M, l) : null);
    }
    const arms = closerSet(mb, lm, l, M, c, open);
    doorInner3(mb, lm, l, M, c);
    moves.push(doorMove(l, P3, open, [...((l.hw && l.hw.subs) || []), ...(arms || [])]));
    lm.meshes().forEach(m => {
      mb.grp(m.grp || l.gid);
      mb.tag(m.tag);
      mb.lod(m.lod);
      mb.hw(!!m.hw);
      mb.det(!!m.det);
      mb.smooth(!!m.smooth);
      mb.raw(m.color, m.op, m.pos);
    });
    mb.grp('');
    mb.hw(false);
    mb.det(false);
    mb.lod('');
    mb.smooth(false);
    mb.tag('');
  }
  if (c.mode === 'entry') entryFrame(mb, M, c);
  doorSeal3(mb, M, c);
  return oa3Attach(e, meshGroup(mb.meshes(), { edges: true }), moves, open, { shell: false });
}
/** Angle of a door opened by the animation when its field «Открыть в 3D, °» is 0, °. */
const DOOR_OPEN = 90;
/** Time of the door for 90°, ms (a front of furniture — 700, open-anim.js). */
const DOOR_MS = 1000;
/**
 * The motion of a leaf for the opening animation (open-anim.js): the leaf with everything on it (group l.gid) goes by leafRot, the same
 * function that builds the door at a given angle; the parts with a motion of their own (`subs`: the links of a concealed hinge, a magnetic
 * tongue, the arm of a closer) — by the functions that draw them. A door built open (the field «Открыть в 3D, °») has its static pose at
 * the progress 1 (`ref`), a closed one — at 0.
 * @param {object} l the leaf (doors.js doorModel)
 * @param {Function} P3 (s, d, z) of the door → the point of the level
 * @param {number} open the angle the door is built at, °
 * @param {Array<{grp:string, at:function(number):Function}>} subs `at(a)` — the affine frame → door map of the part at the angle a
 * @returns {object} the move
 */
function doorMove(l, P3, open, subs) {
  const full = open || DOOR_OPEN,
    ang = u => full * u;
  return {
    gid: l.gid,
    kind: 'leaf',
    name: 'Полотно',
    base: P3,
    ref: open ? 1 : 0,
    ms: (DOOR_MS * full) / 90,
    local: u => (s, d, z) => [...leafRot(l, s, d, ang(u)), z],
    sub: subs.map(q => ({ grp: q.grp, local: u => q.at(ang(u)) }))
  };
}
export function buildWin3(e) {
  if (e.cfg && e.cfg.kind === 'alu') return buildAlu3(e);
  const M = winModel(e);
  if (!M) return null;
  const c = M.c,
    z0 = M.I.w.z || 0;
  const P3 = (s, d, z) => {
    const p = M.Wp(s, d);
    return [p.x, p.y, z + z0];
  };
  const mb = MB(P3);
  const { dOut, dIn, x0, x1, z0: fz0, z1: fz1, fw, mw } = M;
  const half = (dOut + dIn) / 2;
  const ring = (a0, a1, b0, b1, w_, da, db, col) => {
    mb.box(a0, da, b0, a1, db, b0 + w_, col);
    mb.box(a0, da, b1 - w_, a1, db, b1, col);
    mb.box(a0, da, b0 + w_, a0 + w_, db, b1 - w_, col);
    mb.box(a1 - w_, da, b0 + w_, a1, db, b1 - w_, col);
  };
  const twoTone = fn => {
    fn(dOut, half, c.colOut);
    fn(half, dIn, c.colIn);
  };
  mb.tag('Рама');
  winFrameRing(mb, x0, x1, fz0, fz1, fw, dOut, dIn, c.colOut, c.colIn);
  if (M.door) {
    const F = M.door;
    mb.tag('Рама балконной двери');
    twoTone((da, db, col) => {
      mb.box(F.fx0, da, F.fz0 + 30, F.fx0 + fw, db, F.fz1, col);
      mb.box(F.fx1 - fw, da, F.fz0 + 30, F.fx1, db, F.fz1, col);
      mb.box(F.fx0 + fw, da, F.fz1 - fw, F.fx1 - fw, db, F.fz1, col);
    });
    mb.tag('Порог');
    mb.box(F.fx0, dOut, F.fz0, F.fx1, dIn, F.fz0 + 30, '#b9bec4');
  }
  mb.tag('Импосты');
  for (const [a, b] of M.mulls) winBar(mb, a, b, fz0 + fw, M.mainTop, dOut, dIn, c.colOut, c.colIn, true);
  if (M.tr) winBar(mb, x0 + fw, x1 - fw, M.mainTop, M.mainTop + mw, dOut, dIn, c.colOut, c.colIn, false);
  const lines = [];
  const gl = M.gl.t;
  for (const s of M.secs) {
    let gx0 = s.x0,
      gx1 = s.x1,
      gz0 = s.z0,
      gz1 = s.z1;
    mb.tag('Створки');
    if (s.t !== 'fixed') {
      const o = 8,
        sw_ = s.door ? 95 : 70;
      const a0 = s.x0 - o,
        a1 = s.x1 + o,
        b0 = s.z0 - o,
        b1 = s.z1 + o;
      winSashRing(mb, a0, a1, b0, b1, sw_, dOut, dIn, gl, c.colOut, c.colIn);
      gx0 = a0 + sw_;
      gx1 = a1 - sw_;
      gz0 = b0 + sw_;
      gz1 = b1 - sw_;
      const hi = hingeAtHigh(M, s);
      const fs = hi ? a0 + sw_ / 2 : a1 - sw_ / 2;
      if (s.t === 'tilt') winHandle(mb, (a0 + a1) / 2, dIn + 6, b1 - sw_ / 2, c.handleCol, true);
      else {
        const hz = s.door ? e.sill + 1050 : (b0 + b1) / 2;
        winHandle(mb, fs, dIn + 6, hz, c.handleCol, false);
        if (s.door) {
          // outer pull handle («ракушка») and the balcony latch
          mb.tag('Ручка-ракушка');
          mb.rbox(fs - 14, dOut - 6, hz - 60, fs + 14, dOut + 6, hz + 60, 6, c.handleCol, 3);
          if (c.door && c.door.latch)
            mb.rbox(fs - 10, dIn + 6, b1 - sw_ - 60, fs + 10, dIn + 18, b1 - sw_ - 20, 4, '#c7ccd2', 2);
        }
      }
      if (s.t === 'turn' || s.t === 'tt')
        winHinges(mb, hi ? a1 - 6 : a0 + 6, dIn + 6, b0, b1, c.colIn === '#f4f5f3' ? '#eef0ef' : c.colIn, s.t === 'tt');
      if (s.t === 'tilt') {
        winHinges(mb, a0 + 40, dIn + 6, b0 - 60, b0 + 40, '#eef0ef', false);
        winHinges(mb, a1 - 40, dIn + 6, b0 - 60, b0 + 40, '#eef0ef', false);
      }
      mb.tag('Створки');
      if (s.door && s.panel === 'half') {
        const pz = gz0 + Math.min(700, (gz1 - gz0) * 0.38);
        mb.tag('Сэндвич-панель');
        mb.box(gx0, half - 12, gz0, gx1, half + 12, pz, c.colIn);
        mb.box(gx0, dIn - 2, pz - 30, gx1, dIn + 4, pz + 30, c.colIn);
        gz0 = pz + 30;
      }
      if (s.net) {
        mb.tag('Москитная сетка');
        mb.box(gx0 - 20, dOut - 12, gz0 - 20, gx1 + 20, dOut - 2, gz0 - 4, '#e9ebec');
        mb.box(gx0 - 20, dOut - 12, gz1 + 4, gx1 + 20, dOut - 2, gz1 + 20, '#e9ebec');
        mb.box(gx0 - 20, dOut - 12, gz0 - 4, gx0 - 4, dOut - 2, gz1 + 4, '#e9ebec');
        mb.box(gx1 + 4, dOut - 12, gz0 - 4, gx1 + 20, dOut - 2, gz1 + 4, '#e9ebec');
        mb.box(gx0, dOut - 8, gz0, gx1, dOut - 7, gz1, '#5b6068', 0.45);
      }
      const dl = dIn + 7;
      const hingeSide = hi ? gx1 : gx0,
        handleSide = hi ? gx0 : gx1;
      if (s.t === 'turn' || s.t === 'tt') {
        lines.push(
          [handleSide, dl, gz1, hingeSide, dl, (gz0 + gz1) / 2],
          [handleSide, dl, gz0, hingeSide, dl, (gz0 + gz1) / 2]
        );
      }
      if (s.t === 'tilt' || s.t === 'tt') {
        lines.push([gx0, dl, gz1, (gx0 + gx1) / 2, dl, gz0], [gx1, dl, gz1, (gx0 + gx1) / 2, dl, gz0]);
      }
    } else {
      mb.tag('Штапик');
      winFixedBead(mb, s.x0, s.x1, s.z0, s.z1, dOut, dIn, gl, c.colIn);
    }
    mb.tag('Стеклопакет');
    mb.box(gx0, half - gl / 2, gz0, gx1, half + gl / 2, gz1, '#a9d6ef', 0.3);
    mb.lod('n');
    // the spacer frame of the double glazing (seen through the glass)
    mb.tag('Дистанционная рамка');
    const sp = 9;
    mb.box(gx0, half - gl / 2 + 4, gz0, gx1, half + gl / 2 - 4, gz0 + sp, '#9aa0a6');
    mb.box(gx0, half - gl / 2 + 4, gz1 - sp, gx1, half + gl / 2 - 4, gz1, '#9aa0a6');
    mb.box(gx0, half - gl / 2 + 4, gz0 + sp, gx0 + sp, half + gl / 2 - 4, gz1 - sp, '#9aa0a6');
    mb.box(gx1 - sp, half - gl / 2 + 4, gz0 + sp, gx1, half + gl / 2 - 4, gz1 - sp, '#9aa0a6');
    mb.lod('');
  }
  // sill and drip only under the window part (a balcony door has a threshold instead)
  const sx0 = M.wx0 > 0 ? M.wx0 : -c.sill.side,
    sx1 = M.wx1 < M.W ? M.wx1 : M.W + c.sill.side;
  if (c.sill.on) {
    const sm = SILL_M[c.sill.mat] || SILL_M.pvc;
    winSill(mb, sx0, sx1, dIn - 20, c.sill.over, fz0, c.sill.th, sm[1], c.sill.mat || 'pvc');
  }
  if (c.drip.on)
    winDrip(
      mb,
      M.wx0 > 0 ? M.wx0 : -20,
      M.wx1 < M.W ? M.wx1 : M.W + 20,
      dOut + 20,
      -M.T - c.drip.over,
      fz0 - c.sill.th,
      c.colOut === '#f4f5f3' ? '#e6e8ea' : c.colOut
    );
  mb.tag('Откосы');
  if (c.slopes !== 'none') {
    const host = M.I.w;
    const inA = (e.flip ? -1 : 1) > 0;
    const f = inA ? host.fa : host.fb;
    const sc = c.slopes === 'plaster' && f && f.k !== 'none' ? f.col : '#f1f2f4';
    const zb = e.sill,
      zt = e.sill + M.H;
    mb.box(0, dIn, zb, 10, 0, zt, sc);
    mb.box(M.W - 10, dIn, zb, M.W, 0, zt, sc);
    mb.box(0, dIn, zt - 10, M.W, 0, zt, sc);
  }
  const g = meshGroup(mb.meshes(), { edges: true });
  if (lines.length && g && g.add) {
    const arr = [];
    for (const L of lines) {
      const a = P3(L[0], L[1], L[2]),
        b = P3(L[3], L[4], L[5]);
      arr.push(...a, ...b);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    const ls = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x3a3f45 }));
    ls.userData.edge = true;
    g.add(ls);
  }
  return g;
}
function devMeshesGeneric(e) {
  if (e.blk && DEVK[e.kind] && (DEVK[e.kind].f === 'socket' || DEVK[e.kind].f === 'switch')) return blkMeshes(e);
  const d = DEVK[e.kind] || {};
  const mb = MB();
  const z = e.z || 0;
  const W = '#eef0f2',
    G = '#cfd4da',
    Dk = '#2b2f35',
    lamp = '#f4f1e6';
  const k = e.kind;
  switch (k) {
    case 'sock1':
    case 'sockUSB':
    case 'tv':
    case 'rj45':
      mb.box(-40, -12, z - 40, 40, 0, z + 40, W);
      mb.cyl(0, -14, z - 26, z + 26, 26, G, 20);
      break;
    case 'sock2':
      mb.box(-78, -12, z - 40, 78, 0, z + 40, W);
      mb.box(-66, -14, z - 28, -10, -12, z + 28, G);
      mb.box(10, -14, z - 28, 66, -12, z + 28, G);
      break;
    case 'sockIP':
      mb.box(-45, -14, z - 45, 45, 0, z + 45, '#d7dbe0');
      mb.box(-40, -34, z - 20, 40, -14, z + 42, '#c3c9cf');
      break;
    case 'sock32':
      mb.box(-50, -16, z - 50, 50, 0, z + 50, '#e3e6ea');
      mb.box(-30, -20, z - 30, 30, -16, z + 30, '#c94a3a');
      break;
    case 'sw1':
    case 'dim':
    case 'swx':
      mb.box(-40, -12, z - 40, 40, 0, z + 40, W);
      mb.box(-30, -17, z - 30, 30, -12, z + 30, G);
      break;
    case 'sw2':
    case 'swp':
    case 'swp2':
      mb.box(-40, -12, z - 40, 40, 0, z + 40, W);
      mb.box(-30, -17, z - 30, -2, -12, z + 30, G);
      mb.box(2, -17, z - 30, 30, -12, z + 30, G);
      break;
    case 'lspot':
      mb.cyl(0, 0, z - 14, z, 46, lamp, 24);
      mb.cyl(0, 0, z - 16, z - 14, 30, '#fffbe8', 20);
      break;
    case 'lpend':
      mb.cyl(0, 0, z - 460, z, 4, Dk, 8);
      mb.cyl(0, 0, z - 660, z - 460, 200, '#f2efe6', 28, 1, 70);
      mb.cyl(0, 0, z - 14, z, 50, Dk, 16);
      break;
    case 'lsurf':
      mb.cyl(0, 0, z - 60, z, 180, lamp, 32);
      break;
    case 'lwall':
      mb.box(-60, -20, z - 60, 60, 0, z + 60, '#d8d2c6');
      mb.cyl(0, -110, z - 10, z + 170, 40, '#f2efe6', 20, 1, 110);
      break;
    case 'panel':
      return panelMeshes(e);
    case 'vdiff': {
      const r = (sizeWH(e.size).d || 160) / 2;
      mb.cyl(0, 0, z - 25, z, r + 45, '#e6e9ec', 32);
      mb.cyl(0, 0, z - 38, z - 25, r - 8, '#b8bec6', 32);
      break;
    }
    case 'vgrille': {
      const s = sizeWH(e.size);
      mb.box(-s.w / 2 - 25, -s.h / 2 - 25, z - 12, s.w / 2 + 25, s.h / 2 + 25, z, '#dfe3e8');
      for (let i = 1; i < 6; i++) {
        const y = -s.h / 2 + (s.h * i) / 6;
        mb.box(-s.w / 2, y - 4, z - 30, s.w / 2, y + 4, z - 12, '#b8bec6');
      }
      break;
    }
    case 'vwall': {
      const s = sizeWH(e.size);
      mb.box(-s.w / 2 - 25, -14, z - s.h / 2 - 25, s.w / 2 + 25, 0, z + s.h / 2 + 25, '#dfe3e8');
      break;
    }
    case 'vvalve':
      mb.box(-70, -28, z - 70, 70, 0, z + 70, '#e6e9ec');
      mb.cyl(0, -30, z - 40, z + 40, 40, '#b8bec6', 20);
      break;
    case 'vunit': {
      const s = sizeWH(e.size);
      mb.box(-s.w / 2, -s.h / 2, z - 380, s.w / 2, s.h / 2, z - 60, '#b9c0c8');
      mb.cyl(-s.w / 2 + 40, 0, z - 60, z, 8, Dk, 8);
      mb.cyl(s.w / 2 - 40, 0, z - 60, z, 8, Dk, 8);
      break;
    }
    case 'vfan':
      mb.box(-150, -150, z - 460, 150, 150, z - 160, '#9aa1a9');
      mb.cyl(0, 0, z - 160, z, 8, Dk, 8);
      break;
    default:
      mb.box(-50, -50, z - 50, 50, 50, z + 50, '#d06060');
  }
  return meshGroup(mb.meshes(), { edges: true });
}
export function disposeObj(o) {
  o.traverse(c => {
    if (c.userData.shared) return;
    if (c.geometry) geoRelease(c.geometry);
    if (c.isLineSegments && !c.userData.edge && c.material) c.material.dispose();
  });
}
let s3T = null;
export function sync3DSoon() {
  if (!V3.inited || !is3D()) return;
  clearTimeout(s3T);
  s3T = setTimeout(sync3D, 40);
}
/* Building the 3D of a big project takes seconds. Called without `force`, the work is cut into slices of
   S3_SLICE ms with a frame painted between them: the scene fills in front of the user, the page stays alive, and an
   edit in the meantime simply restarts the pass (what is built is kept). `force` = everything now, synchronously
   (sheets, AR, views, tests). Elements waiting for their turn keep their old 3D. */
const S3_SLICE = 45;
let s3Tok = 0;
const s3Done = [];
export function sync3D(force, then) {
  if (!V3.inited || (!is3D() && !force)) return;
  if (then) s3Done.push(then);
  const tok = ++s3Tok;
  sync3DPass(force ? Infinity : S3_SLICE, tok);
}
/** True while a sliced pass is still building. */
export function sync3DBusy() {
  return s3Tok > 0 && s3Busy;
}
let s3Busy = false,
  s3Paint = 0,
  s3Frame = 0,
  s3End = 0,
  s3Painted = false;
function sync3DNext(tok, paint) {
  let fired = false;
  const go = () => {
    if (fired || tok !== s3Tok) return;
    fired = true;
    if (V3.inited && is3D()) sync3DPass(S3_SLICE, tok);
    else {
      s3Busy = false;
      s3ProgEnd();
    }
  };
  if (!paint) return void setTimeout(go, 0);
  // after the next paint; the timer is the fallback for a hidden tab (no frames there)
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => setTimeout(go, 0));
  setTimeout(go, 120);
}
/** Timing of the last build (for the bench): slices, the longest one and the sum, ms; byType — ms of build3 per element type. */
export const s3Stat = { slices: 0, maxMs: 0, sumMs: 0 };
function sync3DPass(budget, tok) {
  const t0 = performance.now();
  // the page was blocked by the frame painted after the previous slice (a software renderer takes seconds): remember its cost
  if (s3Painted) s3Frame = Math.min(30000, t0 - s3End);
  s3Painted = false;
  if (!s3Stat.open) Object.assign(s3Stat, { slices: 0, maxMs: 0, sumMs: 0, byType: {} });
  try {
    sync3DPass0(budget, tok, t0);
  } finally {
    s3End = performance.now();
    const d = s3End - t0;
    s3Stat.open = true;
    s3Stat.slices++;
    s3Stat.maxMs = Math.max(s3Stat.maxMs, Math.round(d));
    s3Stat.sumMs += Math.round(d);
    if (!s3Busy) s3Stat.open = false;
  }
}
/** The operation of the indicator of heavy operations (uikit/progress.js) while a sliced pass builds: a small plate that takes no input. */
let s3Job = null;
/**
 * Shows the share of the elements of the project passed by the sliced build (the plate appears only when the build lasts).
 * The bar never goes back: a pass restarted by an edit starts from the beginning of the list, but what is built is kept.
 */
function s3Prog(f) {
  if (!s3Job) s3Job = progressStart('Строю 3D-модель', { passive: true });
  s3Job.step(f == null ? null : Math.max(s3Job.frac || 0, f));
}
/** Ends the plate of the 3D build. */
function s3ProgEnd() {
  if (s3Job) s3Job.done();
  s3Job = null;
}
/** Elements whose 3D model failed, by id → the cache key it failed with (so a broken element is not rebuilt every pass). */
const s3Failed = new Map();
/** The cache keys of the elements within one build (key3 of every element is read by every slice of a sliced pass): element → { at, k }. */
const s3Keys = new WeakMap();
/**
 * key3 of an element, read once per build: the slices of one sliced pass (the same tok, the same docVer) take it from the cache; a new
 * sync3D or a change of the document reads it again.
 * @param {object} e the element
 * @param {string} at the stamp of the build (tok and docVer)
 * @returns {string|null}
 */
function key3At(e, at) {
  const c = s3Keys.get(e);
  if (c && c.at === at) return c.k;
  const k = key3(e);
  s3Keys.set(e, { at, k });
  return k;
}
/** One pass of the 3D build: new and changed elements within the time budget (a part of sync3DPass). */
function sync3DPass0(budget, tok, t0) {
  const at = tok + '|' + documentState.docVer;
  const seen = new Set();
  let more = false,
    idx = -1,
    miss = -1;
  for (const e of S.ents) {
    idx++;
    const L = layerOf(e);
    if (!L) continue;
    const k0 = key3At(e, at);
    if (k0 === null) continue;
    const k = key3Q(e, k0);
    seen.add(e.id);
    let o = V3.objs.get(e.id);
    if (!o || o.key !== k) {
      if (performance.now() - t0 > budget) {
        more = true;
        if (miss < 0) miss = idx;
        if (!o) continue;
      } else {
        // the old object goes after the new one is built: the geometries shared by key (the parts of an assembly that did not change)
        // pass from the old object to the new one instead of being freed and built again
        const old = o;
        const drop = () => {
          if (!old) return;
          if (V3.tc.object === old.obj) V3.tc.detach();
          V3.root.remove(old.obj);
          disposeObj(old.obj);
        };
        let obj = null;
        // one broken element is skipped with a warning: it must not stop the build of the rest (C9)
        if (s3Failed.get(e.id) === k) {
          drop();
          continue;
        }
        const tb = performance.now();
        try {
          obj = build3(e);
          s3Failed.delete(e.id);
        } catch (err) {
          s3Failed.set(e.id, k);
          console.warn('3D: element ' + e.id + ' (' + e.type + ') is skipped: ' + (err && err.message));
          drop();
          V3.objs.delete(e.id);
          continue;
        }
        drop();
        const bt = s3Stat.byType || (s3Stat.byType = {});
        bt[e.type] = (bt[e.type] || 0) + (performance.now() - tb);
        if (!obj) {
          V3.objs.delete(e.id);
          continue;
        }
        obj.userData.id = e.id;
        V3.root.add(obj);
        o = { key: k, obj, net: (isNetEnt(e) && e.type !== 'fix') || e.type === 'reinf' || e.type === 'load' };
        V3.objs.set(e.id, o);
      }
    }
    o.obj.visible = L.on && netShown(e) && elemVis(e);
  }
  if (more) {
    s3Busy = true;
    // a picture of the progress a few times a second: painting the scene after every slice would cost more than
    // the slices themselves on a weak graphics card
    // On a software renderer (no graphics card) one frame takes seconds and the next slice waits for it: the interval grows
    // with the measured cost of a frame (s3Frame, ms), so that painting never takes more than about an eighth of the build.
    const now = performance.now();
    const paint = now - s3Paint > Math.max(300, s3Frame * 8);
    if (paint) {
      s3Paint = now;
      s3Painted = true;
      try {
        lodApply(); // the objects of the slice start with every part visible: pick near / far by the camera now
      } catch (err) {
        console.error(err);
      }
      applySel3D();
      applyClip();
      req3();
    }
    s3Prog(S.ents.length ? miss / S.ents.length : null);
    sync3DNext(tok, paint);
    return;
  }
  s3Busy = false;
  s3ProgEnd();
  try {
    sync3DLevels(seen);
  } catch (err) {
    console.error(err);
  }
  for (const [id, o] of V3.objs)
    if (!seen.has(id)) {
      if (V3.tc.object === o.obj) V3.tc.detach();
      V3.root.remove(o.obj);
      disposeObj(o.obj);
      V3.objs.delete(id);
    }
  // rebuilt objects start with both the near and the far parts visible: pick them by the distance of the camera now
  try {
    lodApply();
  } catch (err) {
    console.error(err);
  }
  applySel3D();
  applyClip();
  fitShadow();
  fitPixelRatio();
  req3();
  for (const f of s3Done.splice(0))
    try {
      f();
    } catch (err) {
      console.error(err);
    }
}
/**
 * Materials of the 3D objects by selection, dimmed layers and the on-screen visibility buttons: the selected ones in the
 * selection material, the faded ones ghost, the hidden ones invisible (nothing is rebuilt). Objects that stopped being
 * hidden get their visibility back through a normal sync.
 */
export function applySel3D() {
  if (!V3.inited) return;
  let unhid = false;
  for (const [id, o] of V3.objs) {
    const sel = S.sel.has(id);
    const en = byId(id) || (o.lv != null && S.x.lv && o.lv !== S.x.lv.cur ? lvEntById(o.lv, id) : null);
    const Ld = en && layerOf(en);
    // the look a mode asks for (the MEP mode, blocks/mep): 'hide', 'ghost', 'solid' (not dimmed by the network view) or a material of its own
    const look = en && uiHooks.v3Look ? uiHooks.v3Look(en) : null;
    const lookMat = look && look.isMaterial ? look : null;
    if (en && (scrHidden(en) || look === 'hide')) {
      o.obj.visible = false;
      o.hid3 = true;
    } else if (o.hid3) {
      o.hid3 = false;
      unhid = true;
    }
    const gh =
      look === 'solid' || lookMat
        ? false
        : (NV.on && !o.net) ||
          look === 'ghost' ||
          !!(Ld && Ld.dim) ||
          !!(en && scrDimmed(en)) ||
          !!(uiHooks.flowFxDims && uiHooks.flowFxDims(id));
    // a line of the path on show: a flat body in the colour of the system, the core of the glow (the selected one is lighter)
    const pathLine = uiHooks.flowFxBody ? uiHooks.flowFxBody(id, sel) : null;
    const ph = en && uiHooks.phaseMat3 ? uiHooks.phaseMat3(en) : null;
    const xr = V3.xray && !!o.obj.userData.hasHw && !pathLine;
    o.obj.traverse(m => {
      if (m.isMesh && m.userData.base && m.userData.xrOn !== xr && m.userData.rgb) {
        m.userData.xrOn = xr;
        m.castShadow = !xr && m.userData.base.opacity >= 1;
      }
      if (m.isMesh && m.userData.base)
        m.material = pathLine
          ? pathLine
          : xr && !m.userData.hw && m.userData.rgb
            ? xrayMat(m.userData.rgb)
            : sel
              ? m.userData.base.userData.selMat
              : ph
                ? ph
                : lookMat
                  ? lookMat
                  : gh
                    ? ghostMat()
                    : m.userData.base;
      if (m.userData.edge) m.visible = (V3.edges || xr) && !gh && !lookMat && !pathLine && lodOk(m);
      else if (m.isMesh && m.userData.hw) m.visible = V3.hw !== false && lodOk(m);
    });
  }
  if (unhid && !hideState.skip) sync3D();
  if (uiHooks.flowFxSync) uiHooks.flowFxSync();
  const es = selEnts();
  const one = es.length === 1 && es[0].type === 'inst' ? V3.objs.get(es[0].id) : null;
  if (one && V3.gizmo) {
    V3.tc.attach(one.obj);
    V3.tc.setMode(V3.gizmo === 'rot' ? 'rotate' : 'translate');
    V3.tc.showX = V3.gizmo !== 'rot';
    V3.tc.showY = V3.gizmo !== 'rot';
    V3.tc.showZ = true;
  } else V3.tc.detach();
  req3();
}
/**
 * Switches the «Рентген» view of the furniture in the main 3D: the carcass, the fronts and the shelves translucent with thin edges, the
 * hardware (hinges, runners, drawer boxes, handles, legs, rods) solid. Only materials change, nothing is rebuilt.
 * @param {boolean} on
 */
export function setXray3(on) {
  V3.xray = !!on;
  const b = document.querySelector('#v3gShow [data-a="xray"]');
  if (b) b.classList.toggle('on', V3.xray);
  applySel3D();
}
/** Shows everything for a moment (a 3D view for a sheet): hidden objects visible, faded ones in their own material. */
export function hide3Pause() {
  hideState.skip++;
  for (const o of V3.objs.values())
    if (o.hid3) {
      o.obj.visible = true;
      o.hid3 = false;
    }
  applySel3D();
}
/** Ends hide3Pause: the on-screen visibility buttons act again. */
export function hide3Resume() {
  hideState.skip--;
  applySel3D();
}
function sceneBox() {
  const b = new THREE.Box3();
  for (const o of V3.objs.values()) if (o.obj.visible) b.expandByObject(o.obj);
  if (b.isEmpty()) b.set(new THREE.Vector3(-3000, -3000, 0), new THREE.Vector3(3000, 3000, 2700));
  return b;
}
function fitShadow() {
  const b = sceneBox(),
    c = b.getCenter(new THREE.Vector3()),
    s = b.getSize(new THREE.Vector3()).length() || 10000;
  const sun = V3.sun;
  sun.position.copy(c).add(new THREE.Vector3(-0.55, -0.8, 1.1).multiplyScalar(s));
  sun.target.position.copy(c);
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -s * 0.6;
  sc.right = sc.top = s * 0.6;
  sc.near = 1;
  sc.far = s * 3;
  sc.updateProjectionMatrix();
  sun.castShadow = V3.shadows;
}
export function camTo(kind) {
  if (!V3.inited) return;
  // the view from a locked camera of the project does not move («Изометрия», «К выделенному» and the like are ignored)
  if (camLocked()) return;
  const b = sceneBox(),
    c = b.getCenter(new THREE.Vector3()),
    s = b.getSize(new THREE.Vector3());
  const R = Math.max(s.x, s.y, s.z, 1000);
  const fov = V3.cam.fov * D2R,
    d = (R / Math.tan(fov / 2)) * 0.75;
  const DIRS = { front: [0, -1, 0.18], back: [0, 1, 0.18], left: [-1, 0, 0.18], right: [1, 0, 0.18] };
  if (kind === 'sel') {
    // fit the selection: box of the selected objects, keep the current view direction
    const bs = new THREE.Box3();
    for (const id of S.sel) {
      const o = V3.objs.get(id);
      if (o && o.obj.visible) bs.expandByObject(o.obj);
    }
    if (bs.isEmpty()) return log('Нечего показать: выберите объекты', true);
    const cc = bs.getCenter(new THREE.Vector3()),
      r = Math.max(600, bs.getSize(new THREE.Vector3()).length());
    const dir = V3.cam.position.clone().sub(V3.ctl.target).normalize();
    V3.cam.position.copy(cc).add(dir.multiplyScalar((r / Math.tan(fov / 2)) * 0.7));
    V3.ctl.target.copy(cc);
    V3.ctl.update();
    req3();
    return;
  }
  if (kind === 'top') V3.cam.position.set(c.x, c.y - d * 0.001, c.z + d * 1.1);
  else if (DIRS[kind])
    V3.cam.position.copy(c).add(new THREE.Vector3(...DIRS[kind]).normalize().multiplyScalar(d * 1.15));
  else V3.cam.position.copy(c).add(new THREE.Vector3(-0.62, -0.85, 0.72).normalize().multiplyScalar(d * 1.15));
  V3.ctl.target.copy(c);
  V3.ctl.update();
  req3();
}
export function setView(v) {
  sceneState.viewMode = v;
  const st = $('#stage');
  st.className = 'v-' + v;
  // task sp1: «Спецификация» shows nothing but the table and the view switch (rules in styles/zzzzzz-ui-rules.css, section 5)
  document.body.classList.toggle('mode-spec', v === 'spec');
  document.querySelectorAll('#views button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  if (is3D()) {
    if (init3D()) {
      const sb = document.querySelector('#v3bar [data-a="shadow"]');
      if (sb) sb.classList.toggle('on', !!V3.shadows);
      const first = !V3.fitted;
      if (first) V3.fitted = true;
      // the build goes in slices: the camera is fitted to what the first slice built, and fitted again to the whole
      // model at the end — unless the user has moved it meanwhile
      let at = null;
      const fit = () => {
        if (V3.camView) return; // the view from a camera of the project keeps its place
        camTo('iso');
        at = V3.cam.position.clone();
      };
      sync3D(
        false,
        first
          ? () =>
              setTimeout(() => {
                if (!at || V3.cam.position.distanceTo(at) < 1) fit();
              }, 30)
          : null
      );
      if (first) setTimeout(() => sync3DBusy() && fit(), 30);
    }
  }
  if (v === 'spec') renderSpec();
  setTimeout(() => {
    resize();
    req3();
  }, 20);
}
/** 3D model of a device: socket/switch blocks, detailed light fittings, otherwise the generic symbol model. */
function devMeshes(e) {
  const d = DEVK[e.kind] || {};
  if (d.mesh) return d.mesh(e);
  if ((d.f === 'socket' || d.f === 'switch') && !e.blk && DEF_MODS[e.kind])
    return blkMeshes({ ...e, blk: defBlk(e.kind) });
  if (d.f === 'light' && LCD[e.kind]) {
    const mb = MB();
    lightMesh(e, mb);
    return meshGroup(mb.meshes(), { edges: false });
  }
  return devMeshesGeneric(e);
}

/**
 * The key a built 3D object is kept under: key3 and, for the elements with curved surfaces or textures, the surface quality and the version of the
 * skins (a change of either builds them again). k0 — key3(e) when already known.
 * @param {object} e the element
 * @param {string|null} [k0]
 * @returns {string|null}
 */
function key3Q(e, k0) {
  const k = k0 === undefined ? key3(e) : k0;
  if (k === null) return null;
  return e.type === 'wall' || e.type === 'inst' || e.type === 'slab'
    ? k
    : k + '|q' + meshState.TQK + '|s' + skinsState.ver;
}
/** Cache key of the 3D model of an element (null = no 3D). */
export function key3(e) {
  const k = key3Base(e);
  const X = XT[e.type];
  return k && X && X.k3tail ? k + X.k3tail(e) : k;
}

/** Wires this module to the page (DOM events, initial UI state). Called once by app/boot.js. */
export function initBuild() {
  // grouped menus of the 3D bar: a group button opens its list; picking an item closes it
  $('#v3bar').addEventListener('click', e => {
    const g = e.target.closest('.v3g');
    const menus = [...document.querySelectorAll('#v3bar .v3menu')];
    if (g) {
      const m = g.nextElementSibling;
      const open = m.hidden;
      menus.forEach(x => (x.hidden = true));
      m.hidden = !open;
      document.querySelectorAll('#v3bar .v3g').forEach(x => x.classList.toggle('open', x === g && open));
      return;
    }
    if (e.target.closest('.v3menu button') && !e.target.closest('[data-top]')) {
      menus.forEach(x => (x.hidden = true));
      document.querySelectorAll('#v3bar .v3g').forEach(x => x.classList.remove('open'));
    }
  });
  // closed by any press outside — caught before the view cube and the orbit control swallow the event — and by Esc
  const closeV3Menus = () => {
    document.querySelectorAll('#v3bar .v3menu').forEach(x => (x.hidden = true));
    document.querySelectorAll('#v3bar .v3g').forEach(x => x.classList.remove('open'));
  };
  document.addEventListener(
    'pointerdown',
    e => {
      if (e.target.closest && e.target.closest('#v3bar')) return;
      closeV3Menus();
    },
    true
  );
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeV3Menus();
  });
  $('#v3bar').addEventListener('click', e => {
    const cb = e.target.closest('button[data-a="cut"],button[data-a="cuth"]');
    if (cb) {
      const C = cutCfg();
      if (cb.dataset.a === 'cut') {
        const ks = Object.keys(CUTM);
        C.mode = ks[(ks.indexOf(C.mode) + 1) % ks.length];
      } else {
        C.h = CUTH[(CUTH.indexOf(C.h) + 1) % CUTH.length];
      }
      cutLabels();
      save();
      req3();
      log(C.mode === 'off' ? 'Стены в 3D: полные' : `Стены в 3D: ${CUTM[C.mode]} до ${C.h} мм, потолок скрыт`);
      return;
    }
    const tb = e.target.closest('button[data-top]');
    if (tb) {
      const T = topCfg(),
        k = tb.dataset.top;
      if (k === 'all') {
        const any = Object.keys(TOPK).some(x => !T[x]);
        for (const x of Object.keys(TOPK)) T[x] = any;
      } else T[k] = !T[k];
      topLabels();
      save();
      req3();
      const hid = Object.keys(TOPK).filter(x => T[x]);
      log(
        hid.length
          ? 'Скрыто в 3D: ' + hid.map(x => TOPK[x].toLowerCase()).join(', ')
          : 'Крыша, потолок, перекрытие и ригели видны'
      );
      return;
    }
    const w = e.target.closest('button[data-a="wp"]');
    if (w) {
      const opts = [
        [0, 'пол'],
        [900, '+900'],
        [S.ceil, 'потолок']
      ];
      const i = opts.findIndex(o => o[0] === W3.z);
      const nx = opts[(i + 1) % opts.length];
      W3.z = nx[0];
      w.textContent = 'Плоскость: ' + nx[1];
      log('Рабочая плоскость 3D: ' + nx[1] + ' (z=' + nx[0] + ')');
      return;
    }
    const b = e.target.closest('button[data-a="cats"]');
    if (!b) return;
    const p = $('#v3cats');
    p.hidden = !p.hidden;
    renderCats3();
  });
  $('#v3bar').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b || !V3.inited) return;
    const a = b.dataset.a;
    if (a === 'iso' || a === 'fit') camTo('iso');
    if (a === 'top') camTo('top');
    if (a === 'front' || a === 'back' || a === 'left' || a === 'right' || a === 'sel') camTo(a);
    if (a === 'move' || a === 'rot') {
      V3.gizmo = V3.gizmo === a ? null : a;
      document
        .querySelectorAll('#v3bar [data-a=move],#v3bar [data-a=rot]')
        .forEach(x => x.classList.toggle('on', x.dataset.a === V3.gizmo));
      if (V3.gizmo && !(selEnts().length === 1 && selEnts()[0].type === 'inst'))
        log('Выберите один объект из каталога, чтобы двигать его в 3D');
      applySel3D();
    }
    if (a === 'pipe3') {
      run('pipe');
      return;
    }
    if (a === 'tq') {
      tqCycle();
      return;
    }
    if (a === 'shadow') {
      V3.shadows = !V3.shadows;
      V3.shadowsSet = true;
      b.classList.toggle('on', V3.shadows);
      V3.r.shadowMap.enabled = V3.shadows;
      V3.mats.forEach(m => (m.needsUpdate = true));
      fitShadow();
      req3();
    }
    if (a === 'xray') {
      setXray3(!V3.xray);
    }
    if (a === 'hw') {
      V3.hw = !V3.hw;
      b.classList.toggle('on', V3.hw);
      applySel3D();
      req3();
    }
    if (a === 'edges') {
      V3.edges = !V3.edges;
      b.classList.toggle('on', V3.edges);
      V3.root.traverse(o => {
        if (o.userData.edge) o.visible = V3.edges && lodOk(o);
      });
      req3();
    }
  });
  document.querySelectorAll('#views button').forEach(
    b =>
      (b.onclick = () => {
        setView(b.dataset.v);
        cin.focus({ preventScroll: true });
      })
  );
}

afterChange(() => sync3DSoon(), 40);
