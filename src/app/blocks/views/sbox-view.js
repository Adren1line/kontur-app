import { dirty } from '../view2d/render.js';
import { applyVpLayers } from './sheet-model.js';
import { camClip, camFill, camGeo } from './sheet-render.js';
import { camFit, camOf, geoVer, soft3dPaint } from './soft3d.js';
import { vcDraw, vcOrbit, vcPick, vcTween } from './viewcube.js';
import { VW, viewsList } from './views.js';
import { S, uiHooks } from '../../core/document.js';
import { TFONT } from '../../core/env.js';
import { changed, save } from '../../core/history.js';

/**
 * blocks/views/sbox-view
 *
 * «3D-вид с секущим кубом» — обычный (не инженерный) 3D-вид как в Revit: модель внутри секущего куба,
 * тонировка материалов с чёрными кромками или «скрытые линии», тёмная заливка сечений на гранях куба,
 * видовой куб для смены точки обзора, вращение мышью и масштаб колесом. Рисуется программно (soft3d),
 * поэтому тот же вид без изменений ставится на лист проекта. Здесь же — видовой куб у выбранного 3D-вида на листе.
 */










const SBV = { ras: null, key: '', hover: null, drag: null, busy: false, fastUntil: 0 };
/** While the view is turned / zoomed frames are quick; the full picture follows a pause. */
function sbFast(redraw) {
  SBV.fastUntil = Date.now() + 200;
  clearTimeout(SBV.ft);
  SBV.ft = setTimeout(redraw, 230);
}
/** The pseudo viewport of a section-box view (the same object a sheet viewport made from it would have). */
function sbItem(v, cfg) {
  const e = v.e;
  return {
    id: 'sb' + e.id,
    t: 'vp',
    w: 100,
    h: 100,
    scale: cfg.scale || 50,
    layers: null,
    layNames: cfg.layers && Object.values(cfg.layers).includes(false) ? { ...cfg.layers } : null,
    src: {
      k: 'cam',
      from: e.id,
      allLv: false,
      style: cfg.style || 'revit',
      fill: cfg.fill || '',
      dir: cfg.dir,
      stage: cfg.stage ?? null,
      phase: cfg.phase || ''
    }
  };
}
/** The box of the section cube (model mm) for fitting the camera. */
function sbBox(e) {
  return [
    Math.min(e.a.x, e.b.x),
    Math.min(e.a.y, e.b.y),
    +e.z0 || 0,
    Math.max(e.a.x, e.b.x),
    Math.max(e.a.y, e.b.y),
    +e.z1 || S.ceil + 300
  ];
}
/** Renders the model inside the box into an off-screen canvas (cached by version, direction, zoom, size). */
function sbRender(v, cfg, wpx, hpx, dpr) {
  const it = sbItem(v, cfg);
  const dir = cfg.dir || [1, 1, -0.82];
  const fast = Date.now() < SBV.fastUntil;
  if (fast) dpr = 1;
  const key = JSON.stringify([
    geoVer(),
    fast,
    wpx,
    hpx,
    dpr,
    dir,
    cfg.zoom || 1,
    cfg.style,
    cfg.fill || '',
    cfg.layers,
    cfg.edges,
    sbBox(v.e),
    cfg.pan,
    cfg.stage ?? null,
    cfg.phase || ''
  ]);
  if (SBV.ras && SBV.key === key) return SBV.ras;
  const G = camGeo(it);
  const box = sbBox(v.e);
  const fit = camFit({ dir }, { box }, wpx, hpx, [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100]);
  // the fit picks a standard step: compute the exact one for a snug fit instead
  const ctr = fit.tgt;
  const c0 = camOf({ dir, tgt: ctr, N: 1 });
  let ex = 0,
    ey = 0;
  for (const x of [box[0], box[3]])
    for (const y of [box[1], box[4]])
      for (const z of [box[2], box[5]]) {
        const p = c0.project([x, y, z]);
        ex = Math.max(ex, Math.abs(p[0]));
        ey = Math.max(ey, Math.abs(p[1]));
      }
  const N = Math.max((2 * ex) / (wpx * 0.84), (2 * ey) / (hpx * 0.84), 0.001) / (cfg.zoom || 1);
  const pan = cfg.pan || [0, 0];
  const tgt = [
    ctr[0] + c0.r[0] * pan[0] * N + c0.u[0] * pan[1] * N,
    ctr[1] + c0.r[1] * pan[0] * N + c0.u[1] * pan[1] * N,
    ctr[2] + c0.r[2] * pan[0] * N + c0.u[2] * pan[1] * N
  ];
  const cam = camOf({ dir, tgt, N });
  const cv2 = (SBV.ras && SBV.ras.cv) || document.createElement('canvas');
  cv2.width = Math.ceil(wpx * dpr);
  cv2.height = Math.ceil(hpx * dpr);
  const c2 = cv2.getContext('2d');
  c2.setTransform(dpr, 0, 0, dpr, 0, 0);
  c2.fillStyle = '#ffffff';
  c2.fillRect(0, 0, wpx, hpx);
  const restore = applyVpLayers(it);
  try {
    soft3dPaint(c2, G, cam, {
      k: 1,
      w: wpx,
      h: hpx,
      clip: camClip(it),
      fill: camFill(it),
      style: cfg.style || 'revit',
      fast
    });
  } finally {
    restore();
  }
  if (cfg.edges !== false) {
    // the section box itself: thin lines like the selected box in Revit
    const P = (x, y, z) => {
      const q = cam.project([x, y, z]);
      return [wpx / 2 + q[0], hpx / 2 - q[1]];
    };
    const [x0, y0, z0, x1, y1, z1] = box;
    const E = [
      [x0, y0, z0, x1, y0, z0],
      [x1, y0, z0, x1, y1, z0],
      [x1, y1, z0, x0, y1, z0],
      [x0, y1, z0, x0, y0, z0],
      [x0, y0, z1, x1, y0, z1],
      [x1, y0, z1, x1, y1, z1],
      [x1, y1, z1, x0, y1, z1],
      [x0, y1, z1, x0, y0, z1],
      [x0, y0, z0, x0, y0, z1],
      [x1, y0, z0, x1, y0, z1],
      [x1, y1, z0, x1, y1, z1],
      [x0, y1, z0, x0, y1, z1]
    ];
    c2.strokeStyle = 'rgba(40,110,200,0.65)';
    c2.lineWidth = 1;
    c2.setLineDash([5, 3]);
    c2.beginPath();
    for (const s of E) {
      const a = P(s[0], s[1], s[2]),
        b = P(s[3], s[4], s[5]);
      c2.moveTo(a[0], a[1]);
      c2.lineTo(b[0], b[1]);
    }
    c2.stroke();
    c2.setLineDash([]);
  }
  SBV.ras = { cv: cv2, N, tris: G.n };
  SBV.key = key;
  return SBV.ras;
}
const VC_SIZE = 110;
/** Draws the preview of a section-box view into the dialog canvas, with the view cube. */
function sbPreview(cvs, v, cfg) {
  const r = cvs.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const wpx = Math.max(10, Math.round(r.width)),
    hpx = Math.max(10, Math.round(r.height));
  cvs.width = wpx * dpr;
  cvs.height = hpx * dpr;
  const c = cvs.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  let R = null;
  try {
    R = sbRender(v, cfg, wpx, hpx, dpr);
  } catch (err) {
    console.error('section box view', err);
  }
  if (R) c.drawImage(R.cv, 0, 0, wpx, hpx);
  else {
    c.fillStyle = '#fff';
    c.fillRect(0, 0, wpx, hpx);
  }
  vcDraw(c, wpx - VC_SIZE - 10, 10, VC_SIZE, cfg.dir || [1, 1, -0.82], SBV.hover);
  c.fillStyle = '#2b2f35';
  c.font = `600 13px ${TFONT}`;
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  c.fillText(`${v.name} · 1:${cfg.scale || 50}`, 14, hpx - 30);
  c.font = `12px ${TFONT}`;
  c.fillStyle = '#5b626b';
  c.fillText(
    'Видовой домик — стены, крыша, рёбра, углы, компас; мышь — вращать, Shift/средняя — сдвиг, колесо — масштаб',
    14,
    hpx - 12
  );
  bindSb(cvs, v, cfg);
}
function bindSb(cvs, v, cfg) {
  const cur = () => {
    const L = viewsList();
    return L.find(x => String(x.id) === String(VW.sel));
  };
  const ok = () => {
    const x = cur();
    return x && x.type === 'v3sb' && x.e === v.e;
  };
  const redraw = () => {
    if (ok()) sbPreview(cvs, v, cfg);
  };
  const cubeAt = ev => {
    const r = cvs.getBoundingClientRect();
    return vcPick(
      r.width - VC_SIZE - 10,
      10,
      VC_SIZE,
      cfg.dir || [1, 1, -0.82],
      ev.clientX - r.left,
      ev.clientY - r.top
    );
  };
  cvs.onpointerdown = ev => {
    if (!ok()) return;
    const hit = cubeAt(ev);
    if (hit) {
      vcTween(
        cfg.dir || [1, 1, -0.82],
        hit.dir,
        d => {
          cfg.dir = d.map(x => Math.round(x * 1e4) / 1e4);
          sbFast(redraw);
          redraw();
        },
        () => {
          if (hit.home) {
            cfg.zoom = 1;
            cfg.pan = [0, 0];
          }
          save();
          SBV.fastUntil = 0;
          redraw();
        }
      );
      return;
    }
    SBV.drag = { x: ev.clientX, y: ev.clientY, pan: ev.shiftKey || ev.button === 1, moved: false };
    try {
      cvs.setPointerCapture(ev.pointerId);
    } catch (_) {}
  };
  cvs.onpointermove = ev => {
    if (!ok()) return;
    const d = SBV.drag;
    if (!d) {
      const h = cubeAt(ev);
      const k = JSON.stringify(h && [h.face, h.z, h.compass, h.home]);
      if (k !== JSON.stringify(SBV.hover && [SBV.hover.face, SBV.hover.z, SBV.hover.compass, SBV.hover.home])) {
        SBV.hover = h;
        cvs.style.cursor = h ? 'pointer' : 'grab';
        redraw();
      }
      return;
    }
    const dx = ev.clientX - d.x,
      dy = ev.clientY - d.y;
    if (Math.abs(dx) + Math.abs(dy) < 2) return;
    d.x = ev.clientX;
    d.y = ev.clientY;
    d.moved = true;
    if (d.pan) {
      const p = cfg.pan || [0, 0];
      cfg.pan = [p[0] - dx / (cfg.zoom || 1), p[1] + dy / (cfg.zoom || 1)];
    } else cfg.dir = vcOrbit(cfg.dir || [1, 1, -0.82], dx, dy).map(x => Math.round(x * 1e4) / 1e4);
    sbFast(redraw);
    if (!SBV.busy) {
      SBV.busy = true;
      requestAnimationFrame(() => {
        SBV.busy = false;
        redraw();
      });
    }
  };
  cvs.onpointerup = () => {
    if (SBV.drag && SBV.drag.moved) save();
    SBV.drag = null;
  };
  cvs.onwheel = ev => {
    if (!ok()) return;
    ev.preventDefault();
    cfg.zoom = Math.max(0.2, Math.min(40, (cfg.zoom || 1) * (ev.deltaY < 0 ? 1.15 : 1 / 1.15)));
    clearTimeout(SBV.wt);
    SBV.wt = setTimeout(save, 300);
    sbFast(redraw);
    redraw();
  };
  cvs.ondblclick = () => {
    if (!ok()) return;
    cfg.zoom = 1;
    cfg.pan = [0, 0];
    save();
    redraw();
  };
}
uiHooks.sbPreview = sbPreview;
/** The dialog asks for a fresh render (e.g. after a layer switch). */
uiHooks.sbReset = () => {
  SBV.key = '';
};

/* ---------- view cube on a selected 3D viewport of a sheet ---------- */
const SVC = 84;
/** Screen rect of the cube for the selected camera viewport (px) or null. */
function sheetCubeRect(it, w2s) {
  if (!it || it.t !== 'vp' || it.src.k !== 'cam') return null;
  const a = w2s({ x: it.x + it.w, y: it.y + it.h });
  const b = w2s({ x: it.x, y: it.y });
  const size = Math.min(SVC, (a.x - b.x) * 0.4, (b.y - a.y) * 0.5);
  if (size < 40) return null;
  return { x: a.x - size - 4, y: a.y + 4, size };
}
const vpDir = it => it.src.dir || null;
function sheetCubeDraw(c2d, it, w2s, dirOf) {
  const R = sheetCubeRect(it, w2s);
  if (!R) return;
  c2d.save();
  c2d.fillStyle = 'rgba(255,255,255,0.72)';
  c2d.fillRect(R.x, R.y, R.size, R.size);
  vcDraw(c2d, R.x, R.y, R.size, vpDir(it) || dirOf(it), SHEET_VC.hover);
  c2d.restore();
}
const SHEET_VC = { hover: null };
/** Click on the cube of a selected sheet viewport: turns the view, keeps the scale, recentres. */
function sheetCubeClick(it, w2s, dirOf, sx, sy, pushUndo) {
  const R = sheetCubeRect(it, w2s);
  if (!R) return false;
  const hit = vcPick(R.x, R.y, R.size, vpDir(it) || dirOf(it), sx, sy);
  if (!hit) return false;
  pushUndo();
  it.src.dir = hit.dir.map(x => Math.round(x * 1e4) / 1e4);
  it.src.view = null;
  it.src.tgt = null;
  changed();
  dirty();
  return true;
}
function sheetCubeHover(it, w2s, dirOf, sx, sy) {
  const R = sheetCubeRect(it, w2s);
  const hit = R ? vcPick(R.x, R.y, R.size, vpDir(it) || dirOf(it), sx, sy) : null;
  const k = JSON.stringify(hit && [hit.face, hit.z, hit.compass, hit.home]);
  if (k !== SHEET_VC.k) {
    SHEET_VC.k = k;
    SHEET_VC.hover = hit;
    dirty();
  }
  return !!hit;
}
uiHooks.sheetCube = { draw: sheetCubeDraw, click: sheetCubeClick, hover: sheetCubeHover };

