/**
 * blocks/furniture/kitchen-3d
 *
 * 3D view of the kitchen constructor (the shared mini 3D viewer with kitchen picking and selection).
 */
import { P, dot, sub } from '../../core/geom.js';
import { MB, meshState } from '../../core/mesh.js';
import { KD, kdE, kitBuild, kitLayout, kitModelsReady, kitXF, renderKitchen } from './kitchen.js';
import { mini3D } from './mini3d.js';

/* конструктор кухни в 3D: лёгкое WebGL-окно (вращение, масштаб, выбор модуля щелчком),
   развёртка 2D остаётся вторым режимом */
var K3A = {};
export var K3 = mini3D({
  meshes: e => {
    const mb = MB();
    K3A = { anim: true };
    kitBuild(e, mb, K3A);
    return mb.meshes();
  },
  moves: () => K3A.moves || [],
  onState: () => k3Btns(),
  runs: e => kitLayout(e).runs,
  sig: e => JSON.stringify([e.cfg, e.mods, e.runs, meshState.TQK, kitModelsReady()]),
  getE: () => kdE(),
  getSel: () => KD.sel,
  onPick: id => {
    KD.sel = id;
    renderKitchen();
  },
  selBox: k3SelBox,
  pick: k3Pick
});
function k3SelBox(e) {
  const m = e.mods.find(x => x.id === KD.sel);
  if (!m) return null;
  const L = kitLayout(e),
    c = e.cfg;
  const it = L.items.find(i => i.m === m);
  if (!it) return null;
  const xf = kitXF(it.r);
  const cd = c.depth - 40;
  const zt = c.legs + c.baseH;
  const z0 = it.row === 'low' ? 0 : c.wallZ,
    z1 = it.row === 'low' ? (it.tall ? c.wallZ + c.wallH : m.kind === 'b_fridgeF' ? 2000 : zt) : c.wallZ + c.wallH;
  const y1 = it.row === 'low' ? cd + 25 : c.wallD + 20;
  return [
    [it.s0, -3, z0],
    [it.s1, -3, z0],
    [it.s1, y1, z0],
    [it.s0, y1, z0],
    [it.s0, -3, z1],
    [it.s1, -3, z1],
    [it.s1, y1, z1],
    [it.s0, y1, z1]
  ].map(([x, y, z]) => xf(x, y, z));
}
function k3Pick(e, hp) {
  const L = kitLayout(e),
    c = e.cfg;
  const zt = c.legs + c.baseH;
  let hit = null,
    hd = Infinity;
  for (const it of L.items) {
    const r = it.r;
    const v = sub(P(hp[0], hp[1]), r.a);
    const x = dot(v, r.u),
      y = dot(v, r.n);
    const z0 = it.row === 'low' ? 0 : c.wallZ,
      z1 =
        it.row === 'low'
          ? it.tall
            ? c.wallZ + c.wallH
            : it.m.kind === 'b_fridgeF'
              ? 2000
              : zt + c.top + 5
          : c.wallZ + c.wallH;
    const y1 = it.row === 'low' ? c.depth + 40 : c.wallD + 40;
    if (x >= it.s0 - 3 && x <= it.s1 + 3 && y >= -10 && y <= y1 && hp[2] >= z0 - 3 && hp[2] <= z1 + 3) {
      const dd = Math.min(x - it.s0, it.s1 - x);
      const sc = -dd;
      if (sc < hd) {
        hd = sc;
        hit = it.m.id;
      }
    }
  }
  return hit;
}
/** The pressed state of the opening and x-ray buttons of the kitchen window. */
export function k3Btns() {
  const is3 = K3.mode === '3d';
  document.querySelectorAll('#kitdlg [data-kdm]').forEach(b => {
    const m = b.dataset.kdm;
    b.classList.toggle('pri', m === 'open' ? is3 && K3.isOpen() : m === 'xray' ? is3 && K3.xray : m === K3.mode);
  });
}
export function k3Draw() {
  K3.draw();
}
/** Draws the kitchen in the 3D canvas; returns false when WebGL is unavailable. */
export function drawKitchen3D(canvas, e) {
  return K3.show(canvas, e);
}
