/**
 * blocks/hvac/ahu-models
 *
 * Air handling units by the drawings of the manufacturers (Midea HRV-D (C), Gree FHBQGL-D, Breezart 500 Lux RP SB, Komfovent
 * Domekt R … F): the numbers of the machine — body, axes of the spigots, points of the rods, cable entries, drain, hatch of
 * service — are the `meta` of its library model (type hvac/ahu, models/src/hvac/ahu/build_ahu.py), here they are turned into the
 * local frame of the unit and drawn (the model in 3D, the outline with the service zone on the plan).
 *
 * Axes. The model: x along the unit, the street on −x; y up on the view from above; z up, 0 — the bottom of the body. The local
 * frame of an element (routing: LP, xfLocal) looks the other way across: y_local = −y_model, which with it is a pure turn (no
 * mirror). The other execution (left / right) of a machine is the mirror y → −y, as the drawings of both makers show it.
 */
import { libModel, libModelInfo, libModelPut, libModelReady } from '../catalog/index.js';
import { LP } from '../routing/index.js';

/** Executions of a machine that has two: the text of the select. */
export const AHU_EXEC = { R: 'правое (R)', L: 'левое (L)' };
/** Whether the execution of the unit is the mirror of the one the model was built for. */
const mirrored = (g, e) => !!g.exec && (e.exec === 'R' || e.exec === 'L') && e.exec !== g.exec;

/**
 * The geometry of a unit with a library model in its local frame, or null (no model of this machine).
 * a — the catalogue record with `mdl`, e — the element ({ exec: 'R' | 'L', etb }).
 * Returns { id, L, W, H, d, do, serv, side, exec, sp: [{ role, n, x, y, z, dir, d, do, ext, etb? }], hang: [[x, y, z]], bolt,
 * box: [[x0, y0, x1, y1]], pwr, ctl, drain ({ x, y, z, dir, d }), hatch, zone ([x0, y0, x1, y1]), flip }.
 * A Komfovent of an older project (no `exec`) keeps the former places of supply and extract, swapped against R1 (`old: true`).
 */
export function ahuGeom(a, e) {
  const rec = a && a.mdl ? libModelInfo(a.mdl) : null;
  if (!rec || !rec.meta) return null;
  const g = rec.meta,
    mir = mirrored(g, e),
    s = mir ? 1 : -1;
  const pt = (p, d) => (p ? { x: p[0], y: s * p[1], z: p[2], dir: [p[3], s * p[4] || 0, p[5]], d } : null);
  const rc = r => (r ? [r[0], Math.min(s * r[1], s * r[3]), r[2], Math.max(s * r[1], s * r[3])] : null);
  const NM = { oda: 'Наружный воздух', eha: 'Выброс', sup: 'Приток', eta: 'Вытяжка' };
  const old = !!a.oldRoles && !e.exec;
  const sp = Object.keys(NM).map(role => {
    // the former layout of the program: supply opposite the outdoor air
    const q = g.sp[old ? { sup: 'eta', eta: 'sup' }[role] || role : role];
    const ext = Math.round((Math.abs(q[0]) - g.L / 2) * 10) / 10;
    return { role, n: NM[role], x: q[0], y: s * q[1], z: q[2], dir: [q[3], 0, 0], d: g.d, do: g.do, ext };
  });
  if (g.etb && e.etb)
    sp.push({
      role: 'eta',
      etb: true,
      n: 'Доп. вытяжка ETB (мимо рекуператора)',
      x: g.etb[0],
      y: s * g.etb[1],
      z: g.etb[2],
      dir: [0, -s, 0],
      d: g.etb[3],
      do: g.etb[3],
      ext: 17
    });
  return {
    id: rec.id,
    L: g.L,
    W: g.W,
    H: g.H,
    d: g.d,
    do: g.do,
    serv: g.serv,
    side: g.side,
    exec: g.exec,
    hasEtb: !!g.etb,
    old,
    sp,
    hang: g.hang.map(([x, y, z]) => [x, s * y, z]),
    bolt: g.bolt,
    box: (g.box || []).map(rc),
    pwr: pt(g.pwr),
    ctl: pt(g.ctl),
    drain: pt(g.drain, g.drain && g.drain[6]),
    hatch: rc(g.hatch),
    zone: rc(g.zone),
    s,
    flip: mir
  };
}
/** Whether the file of the model is loaded (the key of the 3D cache of the unit). */
export const ahuReady = g => (g ? libModelReady(g.id) : null);

/** Puts the machine into the mesh builder (local frame): the model, or its boxes while the file loads. */
export function ahuPut(mb, g, e) {
  const m = libModel(g.id);
  if (m) {
    libModelPut(
      mb,
      m,
      g.hasEtb && !e.etb ? ['body', 'etbCap'] : ['body'],
      (x, y, z) => [x, g.s * y, z],
      g.flip,
      null,
      true
    );
    return;
  }
  mb.box(-g.L / 2, -g.W / 2, 0, g.L / 2, g.W / 2, g.H, '#c9cdd1');
  for (const [x0, y0, x1, y1] of g.box) mb.box(x0, y0, 1, x1, y1, g.H - 1, '#c9cdd1');
  for (const q of g.sp)
    mb.tube([q.x - q.dir[0] * q.ext, q.y - q.dir[1] * q.ext, q.z], [q.x, q.y, q.z], q.do / 2, '#aeb5bb', 24);
}
/** Threaded rods from the slab to the lugs: the rod passes the lug at its point, a nut and a washer from below. `top` — the slab in the local z. */
export function ahuRods(mb, g, top) {
  const r = parseFloat(String(g.bolt).slice(1)) / 2 || 4;
  mb.tag(`Подвес установки: шпилька ${g.bolt}`);
  for (const [x, y, z] of g.hang) {
    mb.tube([x, y, z - 30], [x, y, Math.max(z + 60, top)], r, '#9aa1a9', 8);
    mb.lod('n');
    mb.tube([x, y, z - 14], [x, y, z - 5], r * 1.9, '#8a9199', 6);
    mb.tube([x, y, z + 3], [x, y, z + 11], r * 1.9, '#8a9199', 6);
    mb.lod('');
  }
}
/** Plan lines of the machine besides the body: [{ k: 'box' | 'lug' | 'hatch' | 'zone', pts: world points, closed }]. */
export function ahuPlan(g, e) {
  const R = ([x0, y0, x1, y1]) =>
    [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1]
    ].map(([x, y]) => LP(e, x, y));
  const out = g.box.map(r => ({ k: 'box', pts: R(r), closed: true }));
  for (const [x, y] of g.hang) {
    out.push({ k: 'lug', pts: R([x - 13, y - 13, x + 13, y + 13]), closed: true });
    out.push(
      { k: 'lug', pts: [LP(e, x - 22, y), LP(e, x + 22, y)] },
      { k: 'lug', pts: [LP(e, x, y - 22), LP(e, x, y + 22)] }
    );
  }
  if (e.noserv) return out;
  if (g.hatch) {
    const h = g.hatch;
    out.push({ k: 'hatch', pts: R(h), closed: true });
    out.push(
      { k: 'hatch', pts: [LP(e, h[0], h[1]), LP(e, h[2], h[3])] },
      { k: 'hatch', pts: [LP(e, h[0], h[3]), LP(e, h[2], h[1])] }
    );
  }
  if (g.zone) out.push({ k: 'zone', pts: R(g.zone), closed: true });
  return out;
}
