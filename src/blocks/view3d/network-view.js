/**
 * view3d/network-view.js
 *
 * Network view: highlight engineering networks, x-ray other elements, clipping.
 */
import { S, hideState, ovDraw, uiHooks } from '../../core/document.js';
import { $, TAU, TFONT, ctx } from '../../core/env.js';
import { NV, XT } from '../../core/xt.js';
import { renderWS } from '../../ui/side-panel.js';
import { byId, isRC, wallInfo } from '../building/index.js';
import { issuesFresh, issuesNow, validateSoon } from '../checks/index.js';
import { defineTools } from '../commands/index.js';
import { drawArrayPreview } from '../drafting/index.js';
import { wireTopo } from '../electrical/index.js';
import { log } from '../uikit/index.js';
import { dirty, hexA, pathPoly, w2s } from '../view2d/index.js';
import { sync3D } from './build.js';
import { V3, req3 } from './scene.js';

/* ---------- network view & 3D clipping ---------- */
function netKey(e) {
  const X = XT[e.type];
  if (!X || !X.net) return null;
  return typeof X.net === 'function' ? X.net(e) : X.net;
}
export const isNetEnt = e => e.type === 'fix' || netKey(e) != null;
export function netShown(e) {
  if (!NV.on) return true;
  if (e.type === 'fix') return true;
  const k = netKey(e);
  return k == null ? true : !!NV.f[k];
}
let ghostM = null;
export function ghostMat() {
  if (!ghostM) {
    ghostM = new THREE.MeshStandardMaterial({
      color: 0x8b939d,
      transparent: true,
      opacity: 0.09,
      depthWrite: false,
      side: THREE.DoubleSide
    });
  }
  return ghostM;
}
export function setNV(on) {
  NV.on = on;
  $('#bNV').classList.toggle('on', on);
  renderWS();
  if (V3.inited) {
    sync3D();
  }
  dirty();
  log(on ? 'Вид инженерных сетей: архитектура приглушена, фильтр систем — в панели раздела' : 'Вид сетей выключен');
}
/**
 * The clipping planes of the main 3D window: the section «Подрезать 3D» (`S.x.clip`) and the section plane of the camera the view is from
 * (`V3.camView.cut` = { n, c }, see camCutPlane of views/cam-math.js). The cuts are capped by renderScene (section-caps.js) as any clipped view.
 */
export function applyClip() {
  if (!V3.inited) return;
  const e = S.x.clip != null ? byId(S.x.clip) : null;
  const pl = [];
  if (e && e.type === 'sect') {
    const d = XT.sect.dir(e);
    pl.push(new THREE.Plane(new THREE.Vector3(d.x, d.y, 0), -(d.x * e.a.x + d.y * e.a.y)));
  }
  const cc = V3.camView && V3.camView.cut;
  if (cc && cc.n) pl.push(new THREE.Plane(new THREE.Vector3(cc.n[0], cc.n[1], cc.n[2]), cc.c));
  // the box a mode cuts the view by (the MEP mode: the room of the assembly): planes [nx, ny, nz, c]
  if (uiHooks.v3Clip)
    for (const q of uiHooks.v3Clip() || []) pl.push(new THREE.Plane(new THREE.Vector3(q[0], q[1], q[2]), q[3]));
  V3.r.clippingPlanes = pl;
  req3();
}
/** Fill setting of the section caps of the clipped 3D view ('' = by the rule of the view, 'black', 'mat'). */
export function clipFill() {
  const e = S.x.clip != null ? byId(S.x.clip) : null;
  return (e && e.capFill) || '';
}
export function xHatch(vis) {
  for (const w of vis)
    if (w.type === 'wall' && (w.bearing || isRC(w))) {
      ctx.save();
      pathPoly(wallInfo(w).poly);
      ctx.clip();
      ctx.strokeStyle = hexA('#e9e2d3', isRC(w) ? 0.3 : 0.2);
      ctx.lineWidth = 1;
      const b = wallInfo(w).poly.map(w2s);
      const x0 = Math.min(...b.map(p => p.x)),
        x1 = Math.max(...b.map(p => p.x)),
        y0 = Math.min(...b.map(p => p.y)),
        y1 = Math.max(...b.map(p => p.y));
      for (let x = x0 - (y1 - y0); x < x1; x += 6) {
        ctx.beginPath();
        ctx.moveTo(x, y1);
        ctx.lineTo(x + (y1 - y0), y0);
        ctx.stroke();
      }
      ctx.restore();
    }
}
/** Mutable state of this module that other modules read or change. */
export const networkViewState = {
  showIss: true
};
export function xRenderOverlay() {
  drawArrayPreview();
  if (netShown({ type: 'wire', cable: '' })) {
    const T = wireTopo();
    ctx.save();
    for (const n of T.mode === 'wago' ? T.nodes : []) {
      const s = w2s(n.p);
      ctx.fillStyle = '#e9ab45';
      ctx.fillRect(s.x - 5, s.y - 5, 10, 10);
      ctx.fillStyle = '#16191d';
      ctx.font = `700 8px ${TFONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('W', s.x, s.y + 0.5);
    }
    if (T.mode === 'fixture')
      for (const b of T.br) {
        const s = w2s(b.p);
        ctx.strokeStyle = '#f0b45e';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 5, 0, TAU);
        ctx.stroke();
      }
    ctx.restore();
  }
  if (!networkViewState.showIss) return;
  // never computed here: the marks of the last check, the new one comes after the user pauses
  if (!issuesFresh()) validateSoon(false);
  const L = issuesNow();
  // the marks are an overlay («Значки проверок»): shown / dim / hidden per view and per viewport (core/overlays.js)
  ovDraw('marks', () => {
    for (const i of L) {
      if (i.lvl === 'info') continue;
      // the mark of an object hidden on the screen is hidden with it (the check itself stays)
      if (hideState.skip === 0 && hideState.hid.has(i.id)) continue;
      const s = w2s(i.p);
      ctx.save();
      ctx.fillStyle = i.lvl === 'bad' ? '#ef5f5f' : '#f0b45e';
      ctx.beginPath();
      ctx.moveTo(s.x + 10, s.y - 16);
      ctx.lineTo(s.x + 18, s.y - 2);
      ctx.lineTo(s.x + 2, s.y - 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#16191d';
      ctx.font = `700 10px ${TFONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('!', s.x + 10, s.y - 4);
      ctx.restore();
    }
  });
}
/* ---------- tools ---------- */
defineTools({
  nv: {
    command: {
      t: 'СЕТИ',
      m: () => {
        setNV(!NV.on);
        return null;
      },
      a: ['nv', 'сети']
    }
  }
});
