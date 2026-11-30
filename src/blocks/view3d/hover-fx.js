/**
 * blocks/view3d/hover-fx
 *
 * Подсветка объекта «под прицелом» (перекрестие AR): материал объекта заменяется светящимся, поверх контура рисуются рёбра
 * без проверки глубины. Один объект за раз; прежние материалы возвращаются при смене объекта и при `hoverFxSet(null)`.
 * Рёбра и копии материалов помечены `userData.fx`, выбор лучом их пропускает.
 */
import { V3, req3 } from './scene.js';

const hoverSt = { id: null, recs: [] };
const HOVER_MATS = new WeakMap();
const GEO_EDGES = new WeakMap();
/** Glowing copy of a material (kept per source material). */
function glowMat(m) {
  let g = HOVER_MATS.get(m);
  if (!g) {
    g = m.clone();
    if (g.emissive) {
      g.emissive.setHex(0x1f7aff);
      g.emissiveIntensity = 0.5;
    } else if (g.color) g.color.setHex(0x59a9ff);
    g.userData = { ...g.userData, hover: true };
    HOVER_MATS.set(m, g);
  }
  return g;
}
/** True when the material (or every one of an array) is a glowing copy of this module. */
const isGlow = m =>
  Array.isArray(m) ? m.every(x => x.userData && x.userData.hover) : !!(m.userData && m.userData.hover);
/** Returns every changed mesh to its own material and removes the outlines. */
function hoverFxRestore() {
  for (const r of hoverSt.recs) {
    const cur = r.m.material;
    if (isGlow(cur)) r.m.material = r.prev;
    if (r.line && r.line.parent) r.line.parent.remove(r.line);
  }
  hoverSt.recs = [];
}
/** Highlights the 3D object of the element `id` (null — nothing); safe to call every frame with the same id. */
export function hoverFxSet(id) {
  if (!V3.inited || typeof THREE === 'undefined') return;
  const o = id != null ? V3.objs.get(id) : null;
  if (hoverSt.id === id && o && hoverSt.recs.length && hoverSt.recs.every(r => isGlow(r.m.material))) return;
  hoverFxRestore();
  hoverSt.id = o ? id : null;
  if (!o) return req3();
  o.obj.traverse(m => {
    if (!m.isMesh || m.userData.edge || m.userData.fx || !m.visible) return;
    const prev = m.material;
    m.material = Array.isArray(prev) ? prev.map(glowMat) : glowMat(prev);
    let line = null;
    const g = m.geometry;
    // a geometry that is not built yet (an empty one) has no position: it gets the glow but no edges
    const n = g.index ? g.index.count : g.attributes && g.attributes.position ? g.attributes.position.count : Infinity;
    if (n < 6000) {
      let eg = GEO_EDGES.get(g);
      if (!eg) GEO_EDGES.set(g, (eg = new THREE.EdgesGeometry(g, 30)));
      line = new THREE.LineSegments(
        eg,
        new THREE.LineBasicMaterial({ color: 0xbfe3ff, depthTest: false, transparent: true, opacity: 0.95 })
      );
      line.renderOrder = 11;
      line.userData.fx = true;
      m.add(line);
    }
    hoverSt.recs.push({ m, prev, line });
  });
  req3();
}
