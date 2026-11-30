import { LV, WLV, lvCur } from '../slabs/levels.js';
import { S, documentState } from '../../../core/document.js';
import { P, add, mul } from '../../../core/geom.js';

/**
 * blocks/building/walls/wall-tie.js
 *
 * How a wall meets the slabs. Walls are drawn from the finished floor (z = 0 of the level); the floor build-up
 * between the slab and the finished floor fills the rooms, but outside the building that band stayed open and grew
 * with every thicker floor. An outer wall now stands on the slab of its level and reaches the bottom of the slab
 * above, so the facade is continuous whatever the floors are; a partition stands on the finished floor (screed),
 * unless set otherwise (wall property «Опирание»: auto / slab / screed).
 */




const TIE = { ver: -1, lv: null, ext: new Map() };
/** Does a ray from p along d hit any other wall axis (thickness-aware) within maxD? */
function rayHitsWall(p, d, walls, self, maxD = 60000) {
  for (const w of walls) {
    if (w === self) continue;
    const ex = w.b.x - w.a.x,
      ey = w.b.y - w.a.y;
    const den = d.x * ey - d.y * ex;
    if (Math.abs(den) < 1e-9) continue;
    const qx = w.a.x - p.x,
      qy = w.a.y - p.y;
    const t = (qx * ey - qy * ex) / den,
      s = (qx * d.y - qy * d.x) / den;
    if (t > 1 && t < maxD && s >= -0.02 && s <= 1.02) return true;
  }
  return false;
}
/** Is the wall on the outer contour of its level (one face sees no other wall)? Cached per document version. */
function wallIsOuter(w) {
  const key = documentState.docVer + '|' + (WLV != null ? WLV : LV().cur);
  if (TIE.ver !== key) {
    TIE.ver = key;
    TIE.ext = new Map();
  }
  if (TIE.ext.has(w.id)) return TIE.ext.get(w.id);
  const walls = S.ents.filter(x => x.type === 'wall');
  const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
  let r = false;
  if (L > 1) {
    const u = P((w.b.x - w.a.x) / L, (w.b.y - w.a.y) / L),
      n = P(-u.y, u.x);
    // three probes along the wall; outer when most of them see nothing on one side
    let open = 0;
    for (const f of [0.25, 0.5, 0.75])
      for (const sd of [1, -1]) {
        const p = add(add(w.a, mul(u, L * f)), mul(n, sd * (w.th / 2 + 5)));
        if (!rayHitsWall(p, mul(n, sd), walls, w)) open++;
      }
    r = open >= 2;
  }
  TIE.ext.set(w.id, r);
  return r;
}
/**
 * Extra wall height below the finished floor and above the wall top in the 3D model: {below, above} (mm, ≥ 0).
 * Only for walls standing on the floor of their level (z ≈ 0) and reaching close to the slab above.
 */
export function wallTie(e) {
  try {
    const mode = e.base || 'auto';
    if (mode === 'screed' || (mode === 'auto' && !wallIsOuter(e))) return { below: 0, above: 0 };
    const lv = lvCur();
    const z = +e.z || 0;
    const below = z <= 1 && z > -500 && lv.top < 0 ? -lv.top + z : 0;
    let above = 0;
    const s = LV()
      .list.slice()
      .sort((a, b) => a.z - b.z);
    const i = s.findIndex(l => l.id === lv.id);
    const up = i >= 0 ? s[i + 1] : null;
    // the slab over the wall: the floor slab of the level above, or a ceiling slab of this level
    let slabBot = null;
    if (up) slabBot = up.z - lv.z + (up.top || 0) - (up.slab || 200);
    else {
      const cs = S.ents.find(x => x.type === 'slab' && x.role === 'ceil' && x.pts && x.pts.length > 2);
      if (cs) slabBot = (+cs.z || 0) - (+cs.th || 200);
    }
    if (slabBot != null) {
      const top = z + e.h;
      if (top < slabBot && slabBot - top < 600) above = slabBot - top;
    }
    return { below: Math.max(0, below), above: Math.max(0, above) };
  } catch (err) {
    return { below: 0, above: 0 };
  }
}

