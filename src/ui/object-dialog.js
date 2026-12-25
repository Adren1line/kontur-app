/**
 * ui/object-dialog.js
 *
 * Object settings dialog: form + 3D / exploded preview.
 */
import {
  SHEETS,
  bindCfg,
  byId,
  gklFrame3D,
  gklWall,
  hatchAxis,
  hosted,
  isArched,
  opInfo,
  opOutline,
  syncWalls
} from '../blocks/building/index.js';
import { issuesPanel } from '../blocks/checks/index.js';
import { blkBoxes3D, blkMeshes } from '../blocks/electrical/index.js';
import { devF, devS } from '../blocks/routing/index.js';
import { cR, esc, openGroups, openWindow, scrollMode, xBindForm } from '../blocks/uikit/index.js';
import { hexA } from '../blocks/view2d/index.js';
import { build3, disposeObj, glCreate, meshGroup } from '../blocks/view3d/index.js';
import { $, D2R, HAS3 } from '../core/env.js';
import { fmt, fmtNum, mul, plural } from '../core/geom.js';
import { changed, pushUndo } from '../core/history.js';
import { XT } from '../core/xt.js';
import { groupName } from './browser-panel.js';
import { bindMeta, metaPanel } from './forms.js';
import { openProfiles } from './profiles-dialog.js';
import { fieldSet, fieldsFor, propRow } from './properties.js';

/* ---------- Archicad-like object settings: form + 3D / exploded preview ---------- */
[
  'Нагрузка',
  'Прибор',
  'Трубопровод',
  'Усиление',
  'Блок: рамка и механизмы',
  'Выноска',
  'Разрез',
  'Узел',
  'Тело из ГКЛ'
].forEach(g => openGroups.add(g));
export const OD = {
  win: null,
  id: null,
  view: '3d',
  side: 1,
  layer: 0,
  exp: 0.45,
  inited: false,
  obj: null,
  parts: []
};
export const odSupports = e =>
  ['door', 'window', 'wall', 'fix', 'col', 'beam', 'ceil', 'gbody', 'trim', 'reinf', 'load'].includes(e.type) ||
  (e.type === 'dev' && !!e.blk);
function odViews(e) {
  if (e.type === 'wall')
    return gklWall(e)
      ? [
          ['3d', '3D'],
          ['frame', 'Каркас и листы'],
          ['sheets', 'Раскладка листов']
        ]
      : [['3d', '3D']];
  if (e.type === 'ceil' && e.kind !== 'slab')
    return [
      ['3d', '3D'],
      ['exp', 'Каркас']
    ];
  if (e.type === 'gbody')
    return [
      ['3d', '3D'],
      ['exp', 'Каркас и обшивка']
    ];
  if (['load', 'reinf'].includes(e.type)) return [['3d', '3D']];
  return [
    ['3d', '3D'],
    ['exp', 'Разнесённо']
  ];
}
/**
 * The object settings window on the common frame (openWindow), built on the first opening: sections list on the left, the form in the middle,
 * the 3D / exploded preview with its view tabs on the right (on a phone they go one under another). Returns the window handle.
 */
function odWindow() {
  if (OD.win && document.body.contains(OD.win.el)) return OD.win;
  const w = openWindow({
    id: 'objdlg',
    title: 'Параметры объекта',
    size: 'xl',
    cls: 'odwin',
    closeId: 'odClose',
    left: '<nav id="odNav" aria-label="Разделы параметров"></nav>',
    body: '<div id="odForm"></div>',
    right:
      '<div class="win-tabs od-views" id="odViews"></div><div id="odPrev"><div id="od3"></div><canvas id="od2" hidden></canvas><div id="odLab"></div><div id="odBar"></div></div>',
    onClose: () => {
      OD.id = null;
    }
  });
  OD.win = w;
  $('#odViews').onclick = ev => {
    const b = ev.target.closest('button');
    if (!b) return;
    OD.view = b.dataset.v;
    odRefresh(true);
  };
  $('#odNav').onclick = ev => {
    const b = ev.target.closest('button');
    if (!b) return;
    const d = [...$('#odForm').querySelectorAll('details.cfg')].find(x => x.dataset.g === b.dataset.g);
    if (d) {
      d.open = true;
      openGroups.add(d.dataset.g);
      d.scrollIntoView({ block: 'start', behavior: scrollMode() });
    }
  };
  return w;
}
/** Opens the object settings window for element e. */
export function openObj(e) {
  if (!e) return;
  OD.id = e.id;
  const v = odViews(e);
  if (!v.some(x => x[0] === OD.view)) OD.view = v[0][0];
  odWindow().el.hidden = false;
  odInit();
  odRefresh(true);
}
function odInit() {
  if (OD.inited || !HAS3() || !THREE.OrbitControls) return;
  const host = $('#od3');
  const r = glCreate(
    'object',
    { antialias: true, alpha: true },
    {
      onRelease: () => {
        // the window is closed for long: the context is given back, the next opening builds a new one
        if (OD.ro) OD.ro.disconnect();
        OD.ro = null;
        OD.inited = false;
        OD.r = null;
        if (OD.obj) {
          OD.scene.remove(OD.obj);
          disposeObj(OD.obj);
        }
        OD.obj = null;
      },
      onRestored: () => odRender()
    }
  );
  if (!r) return;
  r.outputEncoding = THREE.sRGBEncoding;
  host.appendChild(r.domElement);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xf4f1ea, 0x3a4048, 0.75));
  const d = new THREE.DirectionalLight(0xffffff, 0.7);
  d.position.set(-1, -1.4, 2);
  scene.add(d);
  const cam = new THREE.PerspectiveCamera(35, 1, 5, 1e6);
  cam.up.set(0, 0, 1);
  const ctl = new THREE.OrbitControls(cam, r.domElement);
  ctl.screenSpacePanning = true;
  ctl.addEventListener('change', odRender);
  Object.assign(OD, { inited: true, r, scene, cam, ctl, host });
  OD.ro = new ResizeObserver(() => {
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    r.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    odRender();
    od2d();
  }).observe(host);
}
function odAxisDefault(e) {
  if (e.type === 'door' || e.type === 'window') {
    const I = opInfo(e);
    if (I) {
      const n = mul(I.wi.n, e.flip ? -1 : 1);
      return new THREE.Vector3(n.x, n.y, 0);
    }
  }
  if (e.type === 'dev' || e.type === 'fix') {
    const f = devF(e);
    return new THREE.Vector3(f.x, f.y, e.type === 'fix' ? 0.35 : 0).normalize();
  }
  if (e.type === 'col') {
    const s = devS(e);
    return new THREE.Vector3(s.x, s.y, 0);
  }
  return new THREE.Vector3(0, 0, 1);
}
function odBuildObj(e) {
  if (OD.view === 'frame' && e.type === 'wall') return gklFrame3D(e, OD.exp * 500);
  if (OD.view === 'exp') {
    const X = XT[e.type];
    if (X && X.parts3) return X.parts3(e);
    if (e.type === 'dev' && e.blk) {
      const g = blkMeshes(e);
      const bx = blkBoxes3D(e);
      g.add(meshGroup(bx.meshes(), {}));
      g.position.set(e.p.x, e.p.y, 0);
      g.rotation.z = e.rot || 0;
      return g;
    }
  }
  if (e.type === 'wall') {
    const g = new THREE.Group();
    const w = build3(e);
    if (w) g.add(w);
    for (const o of hosted(e.id)) {
      const x = build3(o);
      if (x) g.add(x);
    }
    return g;
  }
  const o = build3(e);
  return o;
}
function odExplode(e, g) {
  OD.parts = [];
  if (!g) return;
  const parts = new Map();
  g.updateMatrixWorld(true);
  g.traverse(m => {
    if ((m.isMesh || m.isLineSegments) && m.userData.part) {
      if (!parts.has(m.userData.part)) parts.set(m.userData.part, []);
      parts.get(m.userData.part).push(m);
    }
  });
  const ax = odAxis(e);
  const B = new THREE.Box3().setFromObject(g);
  const c = B.getCenter(new THREE.Vector3());
  const R = B.getSize(new THREE.Vector3()).length() || 1000;
  const list = [];
  for (const [name, ms] of parts) {
    const b = new THREE.Box3();
    ms.forEach(m => b.expandByObject(m));
    const pc = b.getCenter(new THREE.Vector3());
    list.push({ name, ms, pc, pr: pc.clone().sub(c).dot(ax) });
  }
  const doExp = OD.view === 'exp' && !(XT[e.type] && XT[e.type].parts3 && ['ceil', 'gbody'].includes(e.type));
  if (doExp) {
    list.sort((a, b) => a.pr - b.pr);
    const mid_ = (list.length - 1) / 2;
    const gap = OD.exp * Math.max(250, R * 0.22);
    list.forEach((p, i) => {
      const off = ax.clone().multiplyScalar((i - mid_) * gap);
      const side = new THREE.Vector3().copy(p.pc).sub(c);
      side.addScaledVector(ax, -side.dot(ax));
      if (side.length() > 1) off.addScaledVector(side.normalize(), OD.exp * R * 0.08);
      p.off = off;
      p.ms.forEach(m => {
        m.position.add(off);
      });
      p.pc.add(off);
    });
  } else if (['ceil', 'gbody'].includes(e.type) && OD.view === 'exp') {
    list.sort((a, b) => a.pc.z - b.pc.z);
    list.forEach((p, i) => {
      const off = new THREE.Vector3(0, 0, (i - (list.length - 1) / 2) * OD.exp * 240);
      p.ms.forEach(m => m.position.add(off));
      p.pc.add(off);
    });
  }
  OD.parts = list;
}
export function odRefresh(fit) {
  const e = byId(OD.id);
  if (!e) {
    if (OD.win) OD.win.el.hidden = true;
    OD.id = null;
    return;
  }
  odWindow().setTitle(groupName(e));
  const views = odViews(e);
  $('#odViews').innerHTML = views
    .map(([k, n]) => `<button type="button" data-v="${k}" class="${k === OD.view ? 'on' : ''}">${n}</button>`)
    .join('');
  const f = $('#odForm');
  const sc = f.scrollTop;
  f.innerHTML = odFormHtml(e);
  odBindForm(f, e);
  f.scrollTop = sc;
  $('#odNav').innerHTML = [...f.querySelectorAll('details.cfg')]
    .map(d => `<button data-g="${esc(d.dataset.g)}">${esc(d.dataset.g)}</button>`)
    .join('');
  const two = OD.view === 'sheets';
  $('#od3').hidden = two;
  $('#od2').hidden = !two;
  $('#odBar').innerHTML = odBarHtml(e);
  odBindBar(e);
  if (two) {
    $('#odLab').innerHTML = '';
    od2d();
    return;
  }
  if (!OD.inited) {
    $('#odLab').innerHTML = '<div class="hint od-none">3D-просмотр недоступен.</div>';
    return;
  }
  if (OD.obj) {
    OD.scene.remove(OD.obj);
    disposeObj(OD.obj);
  }
  const g = odBuildObj(e);
  OD.obj = g || null;
  if (g) {
    // the preview is always near: the stand-ins of the far view (a box for a profile) would cover the sections and the holes in the studs
    let near = false;
    g.traverse(m => (near = near || m.userData.lod === 'n'));
    if (near) g.traverse(m => m.userData.lod === 'f' && (m.visible = false));
    OD.scene.add(g);
    odExplode(e, g);
  }
  if (fit || !OD.fitted) {
    odFit();
    OD.fitted = true;
  }
  odRender();
}
function odFit() {
  if (!OD.obj) return;
  const b = new THREE.Box3().setFromObject(OD.obj);
  if (b.isEmpty()) return;
  const c = b.getCenter(new THREE.Vector3()),
    R = b.getSize(new THREE.Vector3()).length() / 2 || 500;
  const d = (R / Math.sin((OD.cam.fov * D2R) / 2)) * 1.05;
  const e = byId(OD.id);
  const ax = e ? odAxis(e) : new THREE.Vector3(0, -1, 0);
  const dir = new THREE.Vector3(ax.x || 0.01, ax.y || -1, 0)
    .normalize()
    .add(new THREE.Vector3(-0.6, -0.6, 0.55))
    .normalize();
  OD.cam.position.copy(c).addScaledVector(dir, d);
  OD.cam.near = d / 200;
  OD.cam.far = d * 20;
  OD.cam.updateProjectionMatrix();
  OD.ctl.target.copy(c);
  OD.ctl.update();
}
function odRender() {
  if (!OD.inited || !OD.win || OD.win.el.hidden) return;
  OD.r.render(OD.scene, OD.cam);
  const lab = $('#odLab');
  const w = OD.host.clientWidth,
    h = OD.host.clientHeight;
  lab.innerHTML = labelsApart(
    (OD.view === 'exp' || OD.view === 'frame' ? OD.parts : []).slice(0, 24).map(p => {
      const v = p.pc.clone().project(OD.cam);
      return v.z > 1 ? null : { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h, t: p.name };
    })
  )
    .map(q => `<span style="left:${q.x.toFixed(0)}px;top:${q.y.toFixed(0)}px">${esc(q.t)}</span>`)
    .join('');
}
function odFormHtml(e) {
  let h = '<dl class="props">';
  if (e.type === 'wall') {
    for (const f of fieldsFor(e)) h += propRow(f, [e]);
    const G = gklWall(e);
    if (G) {
      h += `<div class="hd">Раскладка (упрощённая)</div>`;
      for (const sd of G.sides)
        for (const l of sd.layers)
          h += cR(
            `Сторона ${sd.side > 0 ? 'А' : 'Б'}, слой ${esc(l.k + 1)}`,
            `${l.count} л. ${esc((SHEETS[l.sheet] || { n: l.sheet }).n)} (${l.pieces.length} ${plural(l.pieces.length, 'кусок', 'куска', 'кусков')})`
          );
      h +=
        cR(
          'Стойки ' + G.studName,
          `${G.studs.length * G.fr} шт → ${G.psCount} × L${G.psStock}${G.psPlan.spl ? ` + ${G.psPlan.spl} нарощ. (соединитель)` : ''}`
        ) +
        cR('Направляющие ' + G.trackName, `${fmtNum(G.pnLen / 1000, 1)} м → ${G.pnCount} × L${G.pnStock}`) +
        // a build-up that works as a partition (the gap to the base is larger than 120 mm): its part of the frame
        (G.free || [])
          .map(z =>
            cR(
              `Нарост ${z.side > 0 ? 'А' : 'Б'} как перегородка`,
              `${z.whole ? 'вся стена' : `${fmt(z.x0)}…${fmt(z.x1)} мм`} · без крепления к основе` +
                (z.sw
                  ? ` · ${esc(z.studName)}: ${z.psPlan.n} × L${z.psPlan.stock}, ${esc(z.trackName)}: ${z.pnPlan.n} × L${z.pnPlan.stock}`
                  : '')
            )
          )
          .join('') +
        (G.psPlan.spl || G.pnPlan.spl
          ? cR('Наращивание', 'выше 4500 мм — соединитель профилей, длина нахлёста не задана (уточнить)')
          : '') +
        (G.doorStuds ? cR('Стойки у дверей', `${G.doorStuds} — усилить брусом или UA`) : '');
    }
  } else if (XT[e.type] && (XT[e.type].dialogPanel || XT[e.type].panel))
    h += (XT[e.type].dialogPanel || XT[e.type].panel)(e);
  h += '</dl>' + metaPanel(e) + issuesPanel(e);
  return h;
}
function odBindForm(f, e) {
  if (e.type === 'door' || e.type === 'window') bindCfg(f, e);
  xBindForm(f, e);
  bindXA(f, e);
  bindMeta(f, e);
  f.querySelectorAll('[data-f]').forEach(
    inp =>
      (inp.onchange = () => {
        const k = inp.dataset.f;
        if (inp.tagName === 'SELECT' && inp.value === '') return;
        pushUndo();
        fieldSet(e, k, inp.type === 'checkbox' ? inp.checked : inp.value);
        syncWalls();
        changed();
      })
  );
}
function odBarHtml(e) {
  let h = '';
  if (OD.view === 'exp' || OD.view === 'frame')
    h += `<label>Разнос <input type="range" id="odExp" min="0" max="100" value="${Math.round(OD.exp * 100)}"></label>`;
  if (OD.view === 'sheets') {
    const G = gklWall(e);
    if (G) {
      h += `<div class="seg">${G.sides.map(s => `<button data-sd="${esc(s.side)}" class="${s.side === OD.side ? 'on' : ''}">Сторона ${s.side > 0 ? 'А' : 'Б'}</button>`).join('')}</div>`;
      const sd = G.sides.find(s => s.side === OD.side) || G.sides[0];
      if (sd && sd.layers.length > 1)
        h += `<div class="seg">${sd.layers.map(l => `<button data-ly="${esc(l.k)}" class="${l.k === OD.layer ? 'on' : ''}">Слой ${esc(l.k + 1)}</button>`).join('')}</div>`;
    }
  }
  if (OD.view !== 'sheets') h += `<button class="btn" id="odFit">Вписать</button>`;
  return h;
}
function odBindBar(e) {
  const r = $('#odExp');
  if (r)
    r.oninput = () => {
      OD.exp = +r.value / 100;
      odRefresh(false);
    };
  const f = $('#odFit');
  if (f)
    f.onclick = () => {
      odFit();
      odRender();
    };
  document.querySelectorAll('#odBar [data-sd]').forEach(
    b =>
      (b.onclick = () => {
        OD.side = +b.dataset.sd;
        OD.layer = 0;
        odRefresh();
      })
  );
  document.querySelectorAll('#odBar [data-ly]').forEach(
    b =>
      (b.onclick = () => {
        OD.layer = +b.dataset.ly;
        odRefresh();
      })
  );
}
function od2d() {
  const cvs = $('#od2');
  if (!cvs || cvs.hidden) return;
  const e = byId(OD.id);
  const G = e && gklWall(e);
  const r = cvs.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  cvs.width = Math.max(1, r.width * dpr);
  cvs.height = Math.max(1, r.height * dpr);
  const c = cvs.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.fillStyle = '#14171b';
  c.fillRect(0, 0, r.width, r.height);
  if (!G) return;
  const sd = G.sides.find(s => s.side === OD.side) || G.sides[0];
  if (!sd) return;
  const ly = sd.layers.find(l => l.k === OD.layer) || sd.layers[0];
  const pad = 40,
    padB = 70;
  const k = Math.min((r.width - pad * 2) / G.L, (r.height - pad - padB - 30) / G.Hh);
  const X = x => pad + (sd.side > 0 ? x : G.L - x) * k,
    Y = z => r.height - padB - z * k;
  c.strokeStyle = '#5d656f';
  c.lineWidth = 1;
  c.strokeRect(X(0) < X(G.L) ? X(0) : X(G.L), Y(G.Hh), G.L * k, G.Hh * k);
  for (const st of G.studs) {
    // a stud moved off a pipe or added by it stands out
    c.fillStyle = st.mv != null || st.add ? 'rgba(111,177,255,0.75)' : 'rgba(185,192,200,0.55)';
    const x = X(st.x) - 25 * k * (sd.side > 0 ? (st.x >= G.L - 1 ? 1 : 0) : st.x >= G.L - 1 ? 0 : 1);
    c.fillRect(Math.min(x, x + 50 * k * (sd.side > 0 ? 1 : -1)), Y(st.z1), 50 * k, (st.z1 - st.z0) * k);
  }
  // the holes of the pipes in the webs of the studs
  c.strokeStyle = '#6fb1ff';
  c.lineWidth = 1.5;
  for (const h of G.pholes || []) {
    c.beginPath();
    c.arc(X(h.x), Y(h.z), Math.max(2, h.r * k), 0, Math.PI * 2);
    c.stroke();
  }
  for (const t of G.tracks) {
    c.fillStyle = 'rgba(167,175,184,0.6)';
    const x0 = X(t.x0),
      x1 = X(t.x1);
    c.fillRect(Math.min(x0, x1), Y(t.z) - (t.kind === 'top' ? 0 : 40 * k), Math.abs(x1 - x0), 40 * k);
  }
  const col = (SHEETS[ly.sheet] || SHEETS['ГКЛ']).col;
  c.font = '11px "IBM Plex Mono", monospace';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  ly.pieces.forEach((p, i) => {
    const x0 = X(p.x0),
      x1 = X(p.x1);
    const xa = Math.min(x0, x1),
      w = Math.abs(x1 - x0);
    c.fillStyle = hexA(col, p.cut ? 0.32 : 0.45);
    c.fillRect(xa + 1, Y(p.z1) + 1, w - 2, p.h * k - 2);
    c.strokeStyle = col;
    c.lineWidth = 1.2;
    c.strokeRect(xa + 1, Y(p.z1) + 1, w - 2, p.h * k - 2);
  });
  for (const o of [...G.ops, ...(G.nich || []).filter(n => n.side === sd.side)]) {
    const x0 = X(o.x0),
      x1 = X(o.x1);
    c.fillStyle = '#14171b';
    c.strokeStyle = '#f0b45e';
    if (isArched(o.d)) {
      // an arched opening: its own outline
      c.beginPath();
      opOutline(o.d).forEach(([x, z], i) => c[i ? 'lineTo' : 'moveTo'](X((o.x0 + o.x1) / 2 + x), Y(z)));
      c.closePath();
      c.fill();
      c.setLineDash([5, 3]);
      c.stroke();
      c.setLineDash([]);
      continue;
    }
    c.fillRect(Math.min(x0, x1), Y(o.z1), Math.abs(x1 - x0), (o.z1 - o.z0) * k);
    c.setLineDash([5, 3]);
    c.strokeRect(Math.min(x0, x1), Y(o.z1), Math.abs(x1 - x0), (o.z1 - o.z0) * k);
    c.setLineDash([]);
  }
  c.textAlign = 'center';
  ly.pieces.forEach((p, i) => {
    const x0 = X(p.x0),
      x1 = X(p.x1);
    const xa = Math.min(x0, x1),
      w = Math.abs(x1 - x0);
    let zc = (p.z0 + p.z1) / 2;
    for (const o of G.ops)
      if (p.x0 < o.x1 && p.x1 > o.x0 && zc > o.z0 && zc < o.z1)
        zc = o.z1 + (p.z1 - o.z1) / 2 > o.z1 + 60 ? o.z1 + (p.z1 - o.z1) / 2 : Math.max(p.z0 + 60, o.z0 / 2);
    c.fillStyle = '#e8ebef';
    if (w > 26)
      c.fillText(`${sd.side > 0 ? 'А' : 'Б'}${ly.k + 1}-${String(i + 1).padStart(2, '0')}`, xa + w / 2, Y(zc) - 7);
    if (w > 40) c.fillText(`${fmt(p.w)}×${fmt(p.h)}${p.cut ? ' ✂' : ''}`, xa + w / 2, Y(zc) + 8);
  });
  c.fillStyle = '#8b939d';
  c.textAlign = 'left';
  c.fillText(
    `Сторона ${sd.side > 0 ? 'А' : 'Б'}, слой ${ly.k + 1}: ${(SHEETS[ly.sheet] || { n: ly.sheet }).n}, лист 1200×${G.Ls} — кусков ${ly.pieces.length}, листов ${ly.count} (упрощённый раскрой)${ly.badJoints ? ' · есть стыки у кромки проёма' : ''}`,
    pad,
    18
  );
  c.textAlign = 'center';
  c.fillText(`${fmt(G.L)} мм`, (X(0) + X(G.L)) / 2, r.height - padB + 18);
  c.save();
  c.translate(pad - 18, Y(G.Hh / 2));
  c.rotate(-Math.PI / 2);
  c.fillText(`${fmt(G.Hh)} мм`, 0, 0);
  c.restore();
}
export function bindXA(el, e) {
  el.querySelectorAll('[data-xa]').forEach(b => {
    const ev = b.type === 'checkbox' ? 'onchange' : 'onclick';
    b[ev] = () => {
      const a = b.dataset.xa;
      if (a === 'profiles') {
        openProfiles(e.prof);
        return;
      }
      if (a === 'obj') {
        openObj(e);
        return;
      }
      const X = XT[e.type];
      if (X && X.action) X.action(e, a, el, b);
    };
  });
}

/**
 * Labels of the parts over a 3D view, moved apart: a label that would cover another drops a row lower
 * (approximate box: 6.5 px a letter at 11 px, 20 px a row).
 */
export function labelsApart(list) {
  const out = [];
  for (const q of list.filter(Boolean).sort((a, b) => a.y - b.y)) {
    const w = String(q.t || '').length * 6.5 + 14;
    let y = q.y;
    for (let k = 0; k < 12; k++) {
      const hit = out.find(o => Math.abs(o.x - q.x) < (o.w + w) / 2 && Math.abs(o.y - y) < 20);
      if (!hit) break;
      y = hit.y + 20;
    }
    out.push({ ...q, y, w });
  }
  return out;
}
/** Axis along which the parts of an element are exploded in the object dialog. */
export function odAxis(e) {
  return (e && e.type === 'rhatch' && hatchAxis(e)) || odAxisDefault(e);
}
