import { MP_CATS, mpKind, mpNoArt, mpPorts, mpRec } from './manifold-parts.js';
import { MFCTRL, MFT, mfBuild, mfCfg } from './manifold.js';
import { PSYS } from './pipes.js';
import { MB, meshState } from '../../core/mesh.js';

/**
 * blocks/plumbing/manifold-iso
 *
 * The model of the output graphic of a collector node (the isometric sheet): the meshes of the node cut by parts, the part groups that are taken out
 * in the exploded variant, and the positions of the table (the name without the article, the quantity). The picture itself (the camera, the z-buffer
 * painter, the callouts, the table on the sheet) is drawn by views/mf-iso.js from this model, so the sheet needs nothing from the 3D constructor.
 */





/** Kinds of the parts that the exploded variant takes out of the node: the meters and the leak-protection valves (the controller goes with them). */
const MFISO_EXP = ['meter', 'evalve'];
/** Kinds taken out when the node has none of the first ones (the servo valves, the flow meters, the pump). */
const MFISO_EXP2 = ['flowm', 'pump', 'tvalve'];
/** The category index of the controller («Защита от протечек»). */
const MFISO_CICTRL = MP_CATS.indexOf('Защита от протечек');

/** The name of a part for the table of positions: the full name of the kind (or of the TECE record) with the system and the thread, no article. */
function mfIsoName(pt) {
  const K = mpKind(pt),
    pr = pt.prm || {};
  const sys = (PSYS[pr.sys] || {}).n;
  const rec = K.tece ? mpRec(pt) : null;
  if (rec) return mpNoArt(rec.name || K.n);
  if (K.fam === 'pipe') return `Труба Ø${pr.d || ''}${sys ? ' ' + sys : ''}`;
  if (K.fam === 'bar')
    return `Коллектор ${sys || ''} ${pr.dn || ''} на ${Math.max(1, +pr.n || 1)} вых.`.replace(/\s+/g, ' ');
  if (K.fam === 'oend') return `Конец выхода Ø${pr.d || ''}`;
  if (K.fam === 'vessel') return `Бак расширительный ${pr.vol || 12} л`;
  const base = String(K.n).replace(/\s*\(.*$/, '');
  // the same part of the cold and the hot line is one position of the table (the sheet counts the parts, not the lines)
  return [base, pr.dn].filter(Boolean).join(' ');
}
/** Length of a pipe part along its points, m. */
const mfIsoPipeLen = pt => {
  let L = 0;
  const p = (pt.prm && pt.prm.pts) || [];
  for (let i = 1; i < p.length; i++)
    L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1], p[i][2] - p[i - 1][2]);
  return L / 1000;
};
/** A tube of the radius r between the points a and b (12 sides, no caps needed): the triangles { pos, color, op } that fill the place of a part taken out of the line. */
function mfIsoTube(a, b, r, color) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    L = Math.hypot(...d) || 1;
  const f = d.map(x => x / L);
  const h = Math.abs(f[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  let u = [f[1] * h[2] - f[2] * h[1], f[2] * h[0] - f[0] * h[2], f[0] * h[1] - f[1] * h[0]];
  const ul = Math.hypot(...u) || 1;
  u = u.map(x => x / ul);
  const v = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]];
  const N = 12,
    pos = [];
  const q = (t, i) => {
    const an = (i / N) * Math.PI * 2,
      c = Math.cos(an) * r,
      s = Math.sin(an) * r,
      o = t ? b : a;
    return [o[0] + u[0] * c + v[0] * s, o[1] + u[1] * c + v[1] * s, o[2] + u[2] * c + v[2] * s];
  };
  for (let i = 0; i < N; i++) {
    const p0 = q(0, i),
      p1 = q(0, i + 1),
      p2 = q(1, i),
      p3 = q(1, i + 1);
    pos.push(...p0, ...p1, ...p2, ...p1, ...p3, ...p2);
  }
  return { pos: new Float32Array(pos), color, op: 1 };
}
/** The tube that stays in the line in place of a part taken out (between its two farthest ports; none for a part that is not in a line, as the controller). */
function mfIsoBridge(pt) {
  if (!pt) return null;
  let ps;
  try {
    ps = mpPorts(pt).filter(q => q.pd);
  } catch (err) {
    return null;
  }
  let best = null,
    bd = 0;
  for (let i = 0; i < ps.length; i++)
    for (let j = i + 1; j < ps.length; j++) {
      const dd = Math.hypot(ps[i].p[0] - ps[j].p[0], ps[i].p[1] - ps[j].p[1], ps[i].p[2] - ps[j].p[2]);
      if (dd > bd) {
        bd = dd;
        best = [ps[i], ps[j]];
      }
    }
  if (!best || bd < 5) return null;
  return mfIsoTube(best[0].p, best[1].p, Math.max(6, Math.min(best[0].pd, best[1].pd) / 2), [0.7, 0.73, 0.76]);
}
/**
 * The model of the output graphic of a node of version 2: { title, parts: [{ id, name, ci, exp, meshes: [{ pos, color, op }] }], rows: [{ no, name, qty, ids }], moved }.
 * `exp` marks the parts of the exploded variant (when mode is 'exp' and there is anything to take out; `moved` tells it). The positions are numbered by the category of
 * the catalogue, then by the first appearance in the node.
 */
export function mfIsoModel(e, mode) {
  const c = mfCfg(e);
  const mb = MB();
  const tq0 = meshState.TQK;
  meshState.TQK = Math.max(tq0, 2);
  try {
    mfBuild(mb, e, { ids: true });
  } finally {
    meshState.TQK = tq0;
  }
  const by = new Map();
  for (const m of mb.meshes()) {
    const a = ((m.tag || '').split('@')[1] || '').split('|')[0] || '_';
    if (!by.has(a)) by.set(a, []);
    by.get(a).push({ pos: m.pos, color: m.color, op: m.op == null ? 1 : m.op });
  }
  const recs = new Map((c.parts || []).map(p => [p.id, p]));
  // the pipes of the output graphic are neutral grey (as on the drawings of the manufacturers); the colour of the system stays on the screen
  for (const [id, ms] of by) {
    const pt = recs.get(id);
    if (!pt || !['pipe', 'oend'].includes(mpKind(pt).fam)) continue;
    const sc = ((PSYS[(pt.prm || {}).sys] || {}).col || '').replace('#', '');
    if (sc.length !== 6) continue;
    const rgb = [0, 2, 4].map(i => parseInt(sc.slice(i, i + 2), 16) / 255);
    for (const m of ms) {
      const col = m.color;
      if (Array.isArray(col) && Math.hypot(col[0] - rgb[0], col[1] - rgb[1], col[2] - rgb[2]) < 0.18)
        m.color = [0.7, 0.73, 0.76];
    }
  }
  const parts = [];
  for (const [id, meshes] of by) {
    const pt = recs.get(id);
    if (pt)
      parts.push({ id, kind: pt.k, name: mfIsoName(pt), ci: Math.max(0, MP_CATS.indexOf(mpKind(pt).cat)), pt, meshes });
    else if (id === 'ctrl')
      parts.push({
        id,
        kind: 'ctrl',
        name: MFCTRL[(c.ctrl && c.ctrl.k) || 'leak'] || 'Контроллер',
        ci: MFISO_CICTRL,
        pt: null,
        meshes
      });
  }
  const want = mode === 'exp';
  let kinds = MFISO_EXP;
  if (want && !parts.some(p => kinds.includes(p.kind))) kinds = MFISO_EXP2;
  let moved = 0;
  for (const p of parts) {
    p.exp =
      want && (kinds.includes(p.kind) || p.kind === 'ctrl') && (p.kind !== 'tvalve' || !!(p.pt && p.pt.prm.servo));
    if (p.exp) {
      moved++;
      p.bridge = mfIsoBridge(p.pt);
    }
  }
  // positions: one row per name, the order by the category of the catalogue, then by the first appearance
  const rows = new Map();
  parts.forEach((p, i) => {
    let r = rows.get(p.name);
    if (!r)
      rows.set(
        p.name,
        (r = { name: p.name, ci: p.ci, first: i, qty: 0, len: 0, ids: [], pipe: p.pt && mpKind(p.pt).fam === 'pipe' })
      );
    r.qty++;
    r.ids.push(p.id);
    if (r.pipe) r.len += mfIsoPipeLen(p.pt);
  });
  const list = [...rows.values()].sort((a, b) => a.ci - b.ci || a.first - b.first);
  list.forEach((r, i) => {
    r.no = i + 1;
    r.qtyText = r.pipe
      ? r.len < 1
        ? `${Math.round(r.len * 1000)} мм`
        : `${(Math.round(r.len * 10) / 10).toString().replace('.', ',')} м`
      : String(r.qty);
  });
  const byName = new Map(list.map(r => [r.name, r.no]));
  for (const p of parts) p.no = byName.get(p.name);
  return {
    title: `Коллекторный узел${MFT[c.type] ? ': ' + MFT[c.type] : ''}`,
    parts,
    rows: list.map(r => ({ no: r.no, name: r.name, qty: r.qtyText, ids: r.ids })),
    moved: want ? moved : 0
  };
}

