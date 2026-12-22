/**
 * blocks/views/pie3d
 *
 * Wall "pie" in 3D and layered walls for views.
 */
import { D2R, HAS3 } from '../../core/env.js';
import { dot, fmt, sub } from '../../core/geom.js';
import { MB } from '../../core/mesh.js';
import { XT } from '../../core/xt.js';
import { labelsApart, odAxis } from '../../ui/object-dialog.js';
import {
  HANGER_H,
  HANGER_W,
  KN,
  MATS,
  SHEETS,
  arcPrism,
  arcR,
  clipX,
  clipY,
  computeType,
  cornerArcs,
  gklFrame3D,
  gklWall,
  hangerPut,
  isFramedType,
  joinsAll,
  liningProfPut,
  liningTrackPut,
  mortarFill,
  nicheBands,
  nicheHoles,
  openingFills,
  prismL,
  prismXZ,
  rectSub,
  studPut,
  trackPut,
  typeOf,
  wallFrame,
  wallNiches,
  wallPassCuts,
  wallPieces
} from '../building/index.js';
import { wallBand } from '../building/walls/wall-taper.js';
import { blkMeshes } from '../electrical/index.js';
import { withZones } from '../finishes/index.js';
import { esc } from '../uikit/index.js';
import { build3, disposeObj, glCreate, meshGroup } from '../view3d/index.js';
import { VST, applyVis, bindCats, catsUI, partCat } from './views.js';

/* 3D wall "pie", layered walls in views, engineering views
   (horizontal / complex sections, 3D section box, components) */
/**
 * A small orbit 3D view in `host` (wall pie, section box) on its own renderer taken from the GL pool: when the host is
 * hidden for long the context is released and onRelease tells the owner to build a new view on the next use.
 * @param {HTMLElement} host the container
 * @param {number} [bg] background colour
 * @param {Function} [onRelease] called when the pool has released the renderer
 * @returns {object} the view (r, scene, cam, ctl, set, fit, render …)
 */
export function make3View(host, bg, onRelease) {
  const r = glCreate('pie', { antialias: true, preserveDrawingBuffer: true }, { onRelease });
  if (!r) throw new Error('WebGL недоступен');
  r.outputEncoding = THREE.sRGBEncoding;
  r.localClippingEnabled = true;
  host.appendChild(r.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(bg ?? 0x1b1f25);
  scene.add(new THREE.HemisphereLight(0xf4f1ea, 0x3a4048, 0.78));
  const d = new THREE.DirectionalLight(0xffffff, 0.65);
  d.position.set(-1, -1.6, 2.2);
  scene.add(d);
  const cam = new THREE.PerspectiveCamera(30, 1, 5, 1e7);
  cam.up.set(0, 0, 1);
  const ctl = new THREE.OrbitControls(cam, r.domElement);
  ctl.screenSpacePanning = true;
  const lab = document.createElement('div');
  lab.className = 'p3lab';
  host.appendChild(lab);
  const V = {
    r,
    scene,
    cam,
    ctl,
    host,
    lab,
    obj: null,
    parts: [],
    before: null,
    after: null,
    render() {
      const w = host.clientWidth,
        h = host.clientHeight;
      if (!w || !h) return;
      V.depthRange();
      if (V.before) V.before();
      r.render(scene, cam);
      if (V.after) V.after();
      lab.innerHTML = labelsApart(
        V.parts.slice(0, 30).map(p => {
          const v = p.pc.clone().project(cam);
          return v.z > 1 ? null : { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h, t: p.label || p.name };
        })
      )
        .map(q => `<span style="left:${q.x.toFixed(0)}px;top:${q.y.toFixed(0)}px">${esc(q.t)}</span>`)
        .join('');
    },
    set(g, fit) {
      if (V.obj) {
        scene.remove(V.obj);
        disposeObj(V.obj);
      }
      V.obj = g;
      if (g) scene.add(g);
      if (fit) V.fit();
      V.render();
    },
    /** Near/far planes by the size of the fitted box and the distance to the target: a tight depth range keeps coplanar faces (floor covering on the slab) from z-fighting. */
    depthRange() {
      if (!V.R) return;
      const dist = cam.position.distanceTo(ctl.target);
      const near = Math.max(V.R / 100, (dist - V.R * 1.5) * 0.9),
        far = dist + V.R * 2.5;
      if (Math.abs(near - cam.near) > near * 0.02 || Math.abs(far - cam.far) > far * 0.02) {
        cam.near = near;
        cam.far = far;
        cam.updateProjectionMatrix();
      }
    },
    fit(box) {
      const b = box || (V.obj ? new THREE.Box3().setFromObject(V.obj) : null);
      if (!b || b.isEmpty()) return;
      const c = b.getCenter(new THREE.Vector3()),
        R = b.getSize(new THREE.Vector3()).length() / 2 || 500;
      const dd = (R / Math.sin((cam.fov * D2R) / 2)) * 1.0;
      cam.position.copy(c).add(new THREE.Vector3(0.55, -0.85, 0.5).normalize().multiplyScalar(dd));
      V.R = R;
      cam.near = dd / 300;
      cam.far = dd * 30;
      cam.updateProjectionMatrix();
      ctl.target.copy(c);
      ctl.update();
    }
  };
  ctl.addEventListener('change', () => V.render());
  new ResizeObserver(() => {
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    r.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    V.render();
  }).observe(host);
  return V;
}
export function partsList(g) {
  const parts = new Map();
  g.updateMatrixWorld(true);
  g.traverse(m => {
    if ((m.isMesh || m.isLineSegments) && m.userData.part) {
      if (!parts.has(m.userData.part)) parts.set(m.userData.part, []);
      parts.get(m.userData.part).push(m);
    }
  });
  return [...parts].map(([name, ms]) => {
    const b = new THREE.Box3();
    ms.forEach(m => b.expandByObject(m));
    return { name, ms, pc: b.getCenter(new THREE.Vector3()) };
  });
}
function explodeGroup(g, ax, f) {
  const list = partsList(g);
  if (!f || list.length < 2) return list;
  const B = new THREE.Box3().setFromObject(g);
  const c = B.getCenter(new THREE.Vector3());
  const R = B.getSize(new THREE.Vector3()).length() || 1000;
  list.forEach(p => (p.pr = p.pc.clone().sub(c).dot(ax)));
  list.sort((a, b) => a.pr - b.pr);
  const mid_ = (list.length - 1) / 2;
  const gap = f * Math.max(200, R * 0.18);
  list.forEach((p, i) => {
    const off = ax.clone().multiplyScalar((i - mid_) * gap);
    p.ms.forEach(m => m.position.add(off));
    p.pc.add(off);
  });
  return list;
}

/* ---------- 3D wall pie (cutaway like a manufacturer's scheme) ---------- */
function wallPie3D(t) {
  const ct = computeType(t);
  const Lw = 1300,
    H = 1500;
  const mb = MB();
  const leg = [];
  const tag = n => {
    if (!leg.includes(n)) leg.push(n);
    mb.tag(n);
  };
  let y = ct.total / 2;
  const sec = ct.layers.map(l => {
    const r = { ...l, y1: y, y0: y - l.th };
    y -= l.th;
    return r;
  });
  const isK = isFramedType(t);
  const sd = t.kind === 'knauf' ? KN[t.sys] : isK ? { kind: ct.info.lin ? 'lin' : 'part' } : null;
  const cav = sec.filter(l => l.frame);
  const iA = sec.findIndex(l => l.frame || (l.cls === 'ins' && isK));
  // base slab
  tag('Основание (перекрытие)');
  mb.box(-120, -ct.total / 2 - 260, -120, Lw + 120, ct.total / 2 + 260, 0, '#8f949a');
  if (t.kind === 'knauf' && sd.kind === 'lin') {
    tag('Основание (несущая стена)');
    mb.box(-60, sec[sec.length - 1].y0 - 200, 0, Lw + 60, sec[sec.length - 1].y0, H + 60, '#a9a49b');
  }
  // steps: outer layers are cut back to reveal inner ones
  const n = sec.length;
  const stepOf = i => {
    if (isK) {
      const ci = cav.length ? sec.indexOf(cav[0]) : Math.floor(n / 2),
        cj = cav.length ? sec.indexOf(cav[cav.length - 1]) : ci;
      if (i < ci) return ci - i;
      if (i > cj) return i - cj;
      return 0;
    }
    return Math.abs(i - (n - 1) / 2);
  };
  sec.forEach((l, i) => {
    const s = stepOf(i);
    const x1 = Lw - s * 150,
      z1 = H - s * 110;
    if (l.th <= 0) return;
    if (l.cls === 'gkl') {
      tag(`Лист ${(SHEETS[l.sheet] || SHEETS['ГКЛ']).n}, ${String(l.th).replace('.', ',')} мм`);
      mb.box(0, l.y0, 0, x1, l.y1, z1, (SHEETS[l.sheet] || SHEETS['ГКЛ']).col);
    } else if (l.cls === 'ins') {
      tag(l.ins ? l.ins.n : l.insu ? l.insu.n : 'Плита минераловатная');
      mb.box(40, l.y0 + 1, 40, Lw - 260, l.y1 - 1, H - 220, '#d9c06a');
    } else if (l.cls === 'air') {
      if (!l.frame && isK && /клей/i.test(l.m)) {
        tag('Клей гипсовый');
        for (let x = 100; x < x1; x += 300)
          for (let z = 150; z < z1; z += 350) mb.box(x, l.y0, z, x + 90, l.y1, z + 90, '#e9e4d6');
      }
    } else {
      const md = MATS[l.m] || { col: '#c9c3b8' };
      tag(`${l.m}, ${fmt(l.th)} мм`);
      mb.box(0, l.y0, 0, x1, l.y1, z1, md.col);
    }
  });
  if (isK && t.sys !== 'С631') {
    const pr = ct.info.prof || 50;
    let step = t.step || ct.info.step || 600;
    const stl = '#b9c0c8',
      st2 = '#a7afb8';
    for (const c of cav) {
      const y0 = c.y0,
        y1 = c.y1,
        dpth = y1 - y0;
      const isPP = t.sys === 'С623' || (c.prof && c.prof.kind === 'furring');
      if (c.step) step = c.step;
      const pn = c.prof ? c.prof.n.split(' + ')[0] : isPP ? 'Профиль ПП 60/27' : `Профиль стоечный ПС ${pr}/50`;
      tag(pn);
      // Knauf sections (frame-parts.js: ПС on the stud pitch, ПП 60/27 for linings); the boxes are the stand-in until the models load
      const wallSide = Math.sign(sec[sec.length - 1].y0 - y0) || 1;
      for (let x = 120; x < Lw - 40; x += step) {
        if (
          isPP
            ? liningProfPut(mb, x + 30, wallSide > 0 ? y0 : y1, wallSide > 0 ? 1 : -1, 8, H, pn)
            : studPut(mb, x, 1, y0, y1, 8, H, pn)
        )
          continue;
        mb.box(x, y0, 8, x + 2, y1, H, stl);
        mb.box(x, y0, 8, x + 50, y0 + 2, H, stl);
        mb.box(x, y1 - 2, 8, x + 50, y1, H, stl);
        mb.box(x + 48, y0, 8, x + 50, y0 + 8, H, stl);
        mb.box(x + 48, y1 - 8, 8, x + 50, y1, H, stl);
      }
      const trn = c.prof ? c.prof.track : isPP ? 'Профиль ПН 28/27' : `Профиль направляющий ПН ${pr}/40`;
      tag(trn);
      if (!(isPP ? liningTrackPut(mb, 0, Lw, (y0 + y1) / 2, 4, trn) : trackPut(mb, 0, Lw, y0, y1, 4, true, trn))) {
        mb.box(0, y0, 4, Lw, y1, 6, st2);
        mb.box(0, y0, 4, Lw, y0 + 2, 44, st2);
        mb.box(0, y1 - 2, 4, Lw, y1, 44, st2);
      }
      tag('Лента уплотнительная');
      mb.box(0, y0 + 4, 0, Lw, y1 - 4, 4, '#3a3f45');
      tag('Дюбель К 6/35');
      for (let x = 260; x < Lw; x += 500) mb.cyl(x, (y0 + y1) / 2, -30, 10, 4, '#d6d8dc', 10);
      if (isPP) {
        tag('Подвес прямой');
        for (let x = 120; x < Lw; x += step)
          for (let z = 300; z < H; z += 600) {
            const yw = sec[sec.length - 1].y0;
            const gap = Math.abs(y0 - yw) || 1;
            // the U strap: the base on the base wall, the legs along the flanges of the profile (60 wide)
            hangerPut(
              mb,
              [x + 30, yw, z],
              [1, 0, 0],
              [0, 0, 1],
              [0, Math.sign(y0 - yw) || 1, 0],
              62 / HANGER_W,
              Math.min(1.3, Math.max(0.3, gap / HANGER_H))
            ) || mb.box(x - 10, yw, z, x + 60, y0, z + 3, '#9aa1a9');
          }
      }
    }
    // screws on the outermost sheet of side A along studs
    const outer = sec.find(l => l.cls === 'gkl');
    if (outer) {
      tag('Шуруп TN 25');
      for (let x = 120; x < Lw - 150 - 40; x += step)
        for (let z = 150; z < H - 110; z += 250)
          mb.tube([x + 25, outer.y1, z], [x + 25, outer.y1 + 3, z], 5, '#3f444b', 8);
      tag('Шпаклёвка и лента армирующая (стык)');
      mb.box(
        Math.min(Lw - 200, 720) - 30,
        outer.y1,
        0,
        Math.min(Lw - 200, 720) + 30,
        outer.y1 + 1.2,
        H - 120,
        '#f3efe4'
      );
    }
  }
  const g = meshGroup(mb.meshes(), { edges: true });
  return { g, legend: leg };
}
const WT3 = { v: null, tid: null, host: null };
export function renderPie3D(t, root) {
  WT3.root = root || document;
  const ph = WT3.root.querySelector('#wtPieHost');
  if (!ph) return;
  if (!HAS3() || !THREE.OrbitControls) {
    ph.innerHTML = '<div class="hint" style="padding:10px">3D-библиотека не загрузилась</div>';
    return;
  }
  if (!WT3.host) {
    WT3.host = document.createElement('div');
    WT3.host.className = 'pie3';
    WT3.v = make3View(WT3.host, undefined, () => {
      WT3.host = null;
      WT3.v = null;
    });
  }
  ph.appendChild(WT3.host);
  const { g, legend } = wallPie3D(t);
  const parts = partsList(g);
  const idx = new Map(legend.map((n, i) => [n, i + 1]));
  parts.forEach(p => {
    p.label = String(idx.get(p.name) || '');
  });
  WT3.v.parts = parts;
  const fit = WT3.tid !== t.id;
  if (fit) WT3.st = { parts: {}, cats: {} };
  WT3.tid = t.id;
  WT3.undo = null;
  WT3.v.set(g, fit);
  WT3.all = parts;
  WT3.legend = legend;
  pieVis();
  setTimeout(() => {
    if (fit) WT3.v.fit();
    WT3.v.render();
  }, 30);
}
function pieVis() {
  const st = WT3.st || (WT3.st = { parts: {}, cats: {} });
  if (WT3.undo) WT3.undo();
  const S_ = n => st.parts[n] || st.cats[partCat(n) || 'struct'] || 'on';
  WT3.undo = applyVis(WT3.v.obj, m => S_(m.userData.part));
  WT3.v.parts = WT3.all.filter(p => S_(p.name) !== 'off');
  const RT = WT3.root || document;
  const L = RT.querySelector('#wtLegend');
  if (L) {
    L.innerHTML = WT3.legend
      .map(
        (n, i) =>
          `<li class="st-${S_(n)}" data-pp="${esc(n)}" title="${VST[S_(n)]} — щёлкните, чтобы переключить"><b>${i + 1}</b>${esc(n)}</li>`
      )
      .join('');
    L.querySelectorAll('[data-pp]').forEach(
      li =>
        (li.onclick = () => {
          const n = li.dataset.pp;
          st.parts[n] = { on: 'ghost', ghost: 'off', off: 'on' }[S_(n)];
          pieVis();
        })
    );
  }
  const C_ = RT.querySelector('#wtCats');
  if (C_) {
    const pres = new Set(WT3.legend.map(n => partCat(n) || 'struct'));
    C_.innerHTML = catsUI({ cats: st.cats }, pres);
    bindCats(C_, { cats: st.cats }, () => {
      st.parts = {};
      pieVis();
    });
  }
  WT3.v.render();
}

/* ---------- layered 3D walls for views ---------- */
export function wallLayers3D(w, exp = 0) {
  const t = typeOf(w);
  const ct = computeType(t);
  const F = wallFrame(w);
  const wi = F.wi;
  // a curved wall: its layers bent along the arc (no openings or niches on it)
  if (wi.arc) {
    const mbA = MB(null);
    let yy = w.th / 2;
    ct.layers.forEach((l, i) => {
      const y1 = yy,
        y0 = yy - l.th;
      yy = y0;
      const lyr = clipY(wi.lp, y0, y1);
      const col = l.cls === 'gkl' ? (SHEETS[l.sheet] || SHEETS['ГКЛ']).col : (MATS[l.m] || { col: '#d9d5cd' }).col;
      if (lyr.length >= 3) arcPrism(mbA, wi.arc, lyr, 0, w.h, col, (w.z || 0) + 0);
      void i;
    });
    return withZones(w, meshGroup(mbA.meshes(), { edges: true }));
  }
  const mb = MB(F.xf);
  let y = w.th / 2;
  const H = w.h;
  const nich = wallNiches(w);
  // a Knauf system and a composite wall «основа + нарост» (ws2): the sheets, the frame and the reveals come from the
  // frame model (gklFrame3D), the other layers are strips
  const isK = !!t && (t.kind === 'knauf' || !!ct.info.comp);
  // solid walls with rounded outer corners: the body is sawn off / dressed (chamfer cuts) and rounded with mortar,
  // the plaster layer follows the radius
  const toL = q => [dot(sub(q, w.a), wi.u), dot(sub(q, w.a), wi.n)];
  const rnd = cornerArcs(w, joinsAll().get(w.id))
    .map(A => {
      const side = Math.sign(dot(A.no, wi.n));
      const L = side > 0 ? ct.layers : ct.layers.slice().reverse();
      let fin = 0;
      for (const l of L) {
        if (l.cls !== 'plas') break;
        fin += l.th;
      }
      const rb = A.R - fin;
      if (rb < 20) return null;
      if (A.seg || isK) return { A, side, fin, rb, seg: A.seg, clips: [] };
      const mf = mortarFill(A, rb);
      const Cl = toL(A.C);
      // keep the side of each cut that contains the centre of the radius
      const clips = mf.cuts.map(([a, b]) => {
        const qa = toL(a),
          qb = toL(b);
        let n = [-(qb[1] - qa[1]), qb[0] - qa[0]];
        if ((Cl[0] - qa[0]) * n[0] + (Cl[1] - qa[1]) * n[1] < 0) n = [-n[0], -n[1]];
        return { q: qa, n };
      });
      return { A, side, fin, rb, mf, clips };
    })
    .filter(Boolean);
  // the holes of the routes that pass the wall (wall-passes.js) go through every layer, as in the body of the wall
  const pcs = wallPassCuts(w);
  if (pcs.length) mb.cuts(pcs, { whole: true });
  // a composite wall: the filling of the cavity of a build-up stops at the reveal boards of the openings and of the free ends
  const G = isK && ct.info.comp ? gklWall(w) : null;
  const tb = G && G.bu ? G.bu.tb : 0;
  const revHoles =
    G && G.rev
      ? [
          ...G.ops.map(o => ({ x0: o.x0 - tb, x1: o.x1 + tb, z0: o.z0 - tb, z1: o.z1 + tb })),
          ...G.rev.boards.filter(b => b.kind === 'end').map(b => ({ x0: b.x0 - 1, x1: b.x1 + 1, z0: -1, z1: H + 1 })),
          { x0: -1e6, x1: G.fx0 - tb, z0: -1, z1: H + 1 },
          { x0: G.fx1 + tb, x1: 1e6, z0: -1, z1: H + 1 }
        ]
      : [];
  const strip = (Y0, Y1, col, dy = 0, body = false, cavity = false) => {
    for (const [y0, y1] of nicheBands(w, nich, Y0, Y1)) {
      const lyr = wallBand(w, wi.lp, y0, y1);
      const hs = [...nicheHoles(w, nich, y0, y1), ...(cavity ? revHoles : [])];
      for (const pc0 of wallPieces(wi, H))
        for (const pc of rectSub(pc0, hs)) {
          let q = clipX(lyr, pc.x0, pc.x1);
          if (body) for (const r of rnd) q = clipKeep(q, r.clips);
          if (q.length < 3) continue;
          if (pcs.length) mb.solid(() => prismL(mb, q, pc.z0, pc.z1, col, dy));
          else prismL(mb, q, pc.z0, pc.z1, col, dy);
        }
      // the layer over an arched opening
      for (const op of wi.ops)
        for (const poly of openingFills(op.o, (op.s0 + op.s1) / 2)) prismXZ(mb, poly, y0 + dy, y1 + dy, col, col, col);
    }
  };
  let k = 0;
  for (const l of ct.layers) {
    const y1 = y,
      y0 = y - l.th;
    y = y0;
    const off = exp * (y1 > 0 ? 1 : -1) * ++k;
    if (l.cls === 'air' || (l.frame && !(l.cls === 'ins'))) continue;
    // curved wall segment at a large-radius corner: each layer is a ring sector
    for (const r of rnd)
      if (r.seg && r.A.own && !(l.cls === 'gkl' && isK)) {
        const rA = yy => r.A.R - (w.th / 2 - r.side * yy);
        const ra = Math.max(rA(y0), rA(y1)),
          rb2 = Math.min(rA(y0), rA(y1));
        if (rb2 > 1) {
          mb.tag(`${l.cls === 'ins' ? 'Минвата' : l.m} — радиусный участок R${Math.round(ra)}`);
          const colS =
            l.cls === 'ins'
              ? '#d9c06a'
              : l.cls === 'gkl'
                ? (SHEETS[l.sheet] || SHEETS['ГКЛ']).col
                : (MATS[l.m] || { col: '#c9c3b8' }).col;
          prismL(mb, [...arcR(r.A, ra, 24), ...arcR(r.A, rb2, 24).reverse()].map(toL), 0, H, colS, off);
        }
      }
    if (l.cls === 'gkl' && isK) continue;
    const col =
      l.cls === 'ins'
        ? '#d9c06a'
        : l.cls === 'gkl'
          ? (SHEETS[l.sheet] || SHEETS['ГКЛ']).col
          : (MATS[l.m] || { col: '#c9c3b8' }).col;
    mb.tag(l.cls === 'ins' ? 'Минвата' : l.m);
    strip(y0 + (l.cls === 'ins' ? 1 : 0), y1 - (l.cls === 'ins' ? 1 : 0), col, off, l.cls !== 'plas', !!l.frame);
  }
  mb.cuts();
  for (const r of rnd) {
    if (!r.A.own || r.seg || isK) continue;
    mb.tag(`Раствор: скругление угла R${Math.round(r.rb)} по спилу (угол спилен и стёсан)`);
    prismL(mb, r.mf.poly.map(toL), 0, H, '#b9b2a6', r.side * exp * 0.5);
    if (r.fin > 0) {
      mb.tag(`Штукатурка по радиусу R${Math.round(r.A.R)} (повторяет скругление)`);
      const band = [...arcR(r.A, r.A.R, 24), ...arcR(r.A, r.rb, 24).reverse()].map(toL);
      prismL(mb, band, 0, H, (MATS['Штукатурка гипсовая'] || { col: '#efece6' }).col, r.side * exp);
    }
  }
  const g = meshGroup(mb.meshes(), { edges: true });
  if (isK) {
    const f = gklFrame3D(w, exp, pcs);
    if (f) g.add(f);
  }
  return withZones(w, g);
}
export function partsOf(e, f) {
  if (e.type === 'wall') return wallLayers3D(e, f * 120);
  const X = XT[e.type];
  if (X && X.parts3) {
    const g = X.parts3(e);
    if (['ceil', 'gbody'].includes(e.type)) {
      const L = partsList(g).sort((a, b) => a.pc.z - b.pc.z);
      L.forEach((p, i) => {
        const off = new THREE.Vector3(0, 0, (i - (L.length - 1) / 2) * f * 240);
        p.ms.forEach(m => m.position.add(off));
      });
    }
    return g;
  }
  let g;
  if (e.type === 'dev' && e.blk) {
    g = blkMeshes(e);
    g.position.set(e.p.x, e.p.y, 0);
    g.rotation.z = e.rot || 0;
  } else g = build3(e);
  if (!g) return null;
  explodeGroup(g, odAxis(e), f);
  return g;
}

/** Clips a polygon (array points) by half-planes { q, n }: keeps the side n points to, for all of them. */
function clipKeep(poly, clips) {
  let out = poly;
  for (const c of clips) {
    const r = [];
    for (let i = 0; i < out.length; i++) {
      const a = out[i],
        b = out[(i + 1) % out.length];
      const fa = (a[0] - c.q[0]) * c.n[0] + (a[1] - c.q[1]) * c.n[1],
        fb = (b[0] - c.q[0]) * c.n[0] + (b[1] - c.q[1]) * c.n[1];
      if (fa >= 0) r.push(a);
      if (fa >= 0 !== fb >= 0) {
        const k = fa / (fa - fb);
        r.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
      }
    }
    out = r;
    if (out.length < 3) return [];
  }
  return out;
}
