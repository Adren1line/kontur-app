import { byId } from '../building/walls/walls.js';
import { ductPath3 } from './air-units.js';
import { DLIB, ductElbows, ductTurns } from './duct-fittings.js';
import { DEVK, secTxt } from '../routing/engineering-data.js';

/**
 * blocks/hvac/pvc-ducts
 *
 * Flat PVC duct system (plastic rectangular channels): channels of up to 2 m joined by connectors, horizontal and
 * vertical elbows, adapters from rectangular to round — straight (horizontal) and angled (vertical, to a ceiling
 * diffuser or a spigot below / above), tees, check valves, channel holders. A duct of the material PVC_MAT is
 * counted in these parts instead of the metal fittings; its 3D shows the connectors at the channel joints.
 * Horizontal elbow — the bend lies in the plane of the wide side (the channel turns lying flat); vertical — the
 * channel turns over its narrow side (goes up or down).
 */





export const PVC_MAT = 'ПВХ плоский канал (система)';
/** Standard flat channel sizes (width × height, mm): 50×100 is the common one. */
export const PVC_SIZES = [
  [100, 50],
  [110, 55],
  [120, 60],
  [150, 50],
  [204, 60],
  [220, 90]
];
/** Max channel length, mm. */
const PVC_BAR = 2000;
export const isPvc = e => e && e.type === 'duct' && e.mat === PVC_MAT && !e.flex;

/** Straight 3D pieces of the duct path: [{ a, b, L, vert }]. */
function pvcPieces(e) {
  const q = ductPath3(e),
    out = [];
  for (let i = 1; i < q.length; i++) {
    const a = q[i - 1],
      b = q[i];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (L < 1) continue;
    out.push({ a, b, L, vert: Math.abs(b[2] - a[2]) > 0.7 * L });
  }
  return out;
}
/** Bends: { ang (rounded to 15°), kind: 'h' | 'v' }. */
function pvcBends(e) {
  const P_ = pvcPieces(e),
    out = [];
  for (let i = 1; i < P_.length; i++) {
    const A = P_[i - 1],
      B = P_[i];
    const u = [A.b[0] - A.a[0], A.b[1] - A.a[1], A.b[2] - A.a[2]].map(x => x / A.L),
      v = [B.b[0] - B.a[0], B.b[1] - B.a[1], B.b[2] - B.a[2]].map(x => x / B.L);
    const cs = Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2]));
    const ang = Math.round((Math.acos(cs) * 180) / Math.PI / 15) * 15;
    if (ang < 15) continue;
    // both pieces level: the channel turns lying flat; otherwise it turns over its narrow side
    const level = Math.abs(u[2]) < 0.2 && Math.abs(v[2]) < 0.2;
    out.push({ ang, kind: level ? 'h' : 'v' });
  }
  return out;
}
/** Channels of ≤ 2 m on each straight piece: { bars, joints, cuts: lengths of the last piece of each run }. */
function pvcBars(e) {
  let bars = 0,
    joints = 0;
  const cuts = [];
  for (const p of pvcPieces(e)) {
    const n = Math.max(1, Math.ceil(p.L / PVC_BAR - 1e-9));
    bars += n;
    joints += n - 1;
    const rest = p.L - (n - 1) * PVC_BAR;
    if (rest < PVC_BAR - 1) cuts.push(Math.round(rest));
  }
  return { bars, joints, cuts };
}
/** Connector positions along the path (3D points) for the model. */
function pvcJointPts(e) {
  const out = [];
  for (const p of pvcPieces(e)) {
    const n = Math.max(1, Math.ceil(p.L / PVC_BAR - 1e-9));
    for (let k = 1; k < n; k++) {
      const t = (k * PVC_BAR) / p.L;
      out.push({
        c: [p.a[0] + (p.b[0] - p.a[0]) * t, p.a[1] + (p.b[1] - p.a[1]) * t, p.a[2] + (p.b[2] - p.a[2]) * t],
        u: [(p.b[0] - p.a[0]) / p.L, (p.b[1] - p.a[1]) / p.L, (p.b[2] - p.a[2]) / p.L]
      });
    }
  }
  return out;
}
/** Round diameter of what a duct end connects to (a terminal, a spigot): mm, or null. */
function roundAt(id) {
  const d = id != null ? byId(id) : null;
  if (!d) return null;
  if (d.type === 'dev' && DEVK[d.kind]) {
    const s = String(d.size || DEVK[d.kind].size || '');
    return /^\d+$/.test(s) ? +s : null;
  }
  if (d.type === 'duct' && d.shape !== 'rect') return +d.d || null;
  return null;
}
/**
 * The specification rows of a PVC duct: [{ k, name, u, q }]. Adapters at the ends that meet a round outlet:
 * vertical (angled) when the outlet is above / below the channel (a ceiling diffuser, a drop), straight otherwise.
 */
export function pvcSpec(e) {
  const st = secTxt(e);
  const rows = [];
  const add = (k, name, q, u = 'шт') => {
    if (q > 0) rows.push({ k, name, q, u });
  };
  const B = pvcBars(e);
  add('bar' + st, `Канал ПВХ плоский ${st}, L = 2 м`, B.bars);
  add('jn' + st, `Соединитель каналов ПВХ ${st}`, B.joints);
  // each turn made of the real elbows (45° / 90° lying flat, 90° over the narrow side)
  for (const t of ductTurns(e)) {
    const E = ductElbows(DLIB.pvcFlat, t.deg, t.vertical);
    for (const a of (E && E.c) || [])
      add(
        `el${t.vertical ? 'v' : 'h'}${a}${st}`,
        `Колено ${t.vertical ? 'вертикальное' : 'горизонтальное'} ${a}° ПВХ ${st}`,
        1
      );
  }
  const z = +e.z || 0;
  for (const id of [e.from, e.to]) {
    const D = roundAt(id);
    if (!D) continue;
    const d = byId(id);
    const vert =
      d.type === 'dev' &&
      (DEVK[d.kind].mount === 'ceil' || DEVK[d.kind].mount === 'floor' || Math.abs((+d.z || 0) - z) > 1);
    add(
      `ad${vert ? 'v' : 'h'}${st}${D}`,
      `Переходник ${vert ? 'вертикальный (угловой 90°)' : 'горизонтальный'} ПВХ ${st} → Ø${D}`,
      1
    );
  }
  if (+e.cv > 0) add('cv' + st, `Клапан обратный ПВХ ${st}`, +e.cv | 0);
  const L = pvcPieces(e).reduce((a, p) => a + p.L, 0);
  add('hold' + st, `Держатель канала ПВХ ${st} (шаг 1 м)`, Math.max(1, Math.ceil(L / 1000)));
  return rows;
}

