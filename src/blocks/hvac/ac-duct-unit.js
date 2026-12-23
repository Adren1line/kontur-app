/**
 * blocks/hvac/ac-duct-unit
 *
 * Ducted indoor units built to the drawings of the manufacturers (Midea MTIU / MTI, AUX ALLD / ALMD, Haier AD…S2PS1FA): the records
 * `hvac/acduct` of the model library (tools/sc-acduct.py → model.json). The ports of the record are the only source of the outlets, the pipes,
 * the cable entries and the threaded rods: in the local frame of the unit x is along the width (the connections at +x: on the right hand when one
 * looks at the supply opening), y — from the tip of the intake flange (0) to the tip of the supply flange, z — up from the bottom.
 */
import { libModel } from '../catalog/index.js';

/** Length of the flexible insert between a flange of the unit and the duct, mm (the place of the rectangular spigot since v59: 80 mm from the unit). */
export const ACD_INS = 80;
/** Distance from the tips of the refrigerant unions to the start of a line set, mm: on it the tubes come together to the pair of the line. */
export const ACD_LEAD = 60;
/**
 * Clearances and the hatch by the manufacturer. Midea, installation manual of MTIU / MTI …FNXD0, p. 11: more than 300 mm at the side of the electrical
 * box and the connections, more than 200 mm at the other one, a hatch 600×600 at the corner of the box; the place of the hatch is taken from the figure (±):
 * 200 mm out of the side, 100 mm behind the intake.
 */
const ACD_SVC = { Midea: { conn: 300, far: 200, hatch: 600, out: 200, back: 100, src: 'руководство Midea, стр. 11' } };

/** A port of a record by its id (sup, ret, retb, liq, gas, drain, drain2, pump, fresh, pwr, ctl, hang1…4) or null. */
export const acdPort = (rec, id) => rec.ports.find(p => p.id === id) || null;
/** The clearances of the manufacturer of a record or null (no figures in its papers). */
export const acdSvc = rec => ACD_SVC[rec.brand] || null;
/** Centre of the service hatch in the local frame of the unit [x, y] or null. */
export function acdHatch(rec) {
  const s = acdSvc(rec);
  return s ? [rec.meta.w / 2 + s.out - s.hatch / 2, s.hatch / 2 - s.back + rec.meta.body[0]] : null;
}
/** Outline of the unit on the plan in its local frame: [[x, y]…] rectangles { body, box, sup, ret (rear intake) or bot (bottom intake) }, the hangers and the unions. */
export function acdPlan(rec, bot) {
  const M = rec.meta,
    [y0, y1] = M.body,
    w = M.w / 2,
    R = (a, b, c, d) => [
      [a, b],
      [c, b],
      [c, d],
      [a, d]
    ];
  const sup = acdPort(rec, 'sup'),
    ret = acdPort(rec, bot ? 'retb' : 'ret'),
    out = [
      { k: 'body', q: R(-w, y0, w, y1) },
      { k: 'box', q: R(w - M.box[0], y0, w, y0 + M.box[1]) },
      { k: 'sup', q: R(sup.p[0] - sup.size[0] / 2, y1, sup.p[0] + sup.size[0] / 2, sup.p[1]) }
    ];
  if (bot)
    out.push({
      k: 'bot',
      q: R(
        ret.p[0] - ret.size[0] / 2,
        ret.p[1] - ret.size[1] / 2,
        ret.p[0] + ret.size[0] / 2,
        ret.p[1] + ret.size[1] / 2
      )
    });
  else if (y0 > 1) out.push({ k: 'ret', q: R(ret.p[0] - ret.size[0] / 2, 0, ret.p[0] + ret.size[0] / 2, y0) });
  for (let i = 1; i <= 4; i++) {
    const h = acdPort(rec, 'hang' + i),
      s = Math.sign(h.p[0]),
      e = Math.abs(h.p[0]) + 19;
    out.push({ k: 'hang', q: R(s * w, h.p[1] - 34, s * e, h.p[1] + 34), c: [h.p[0], h.p[1]] });
  }
  for (const k of ['liq', 'gas', 'drain', 'drain2']) {
    const p = acdPort(rec, k),
      s = Math.sign(p.p[0]);
    out.push({ k: 'pipe', q: R(s * w, p.p[1] - p.d / 2, p.p[0], p.p[1] + p.d / 2) });
  }
  return out;
}
/**
 * Puts the unit into the mesh builder: the model of the record, before it is loaded — a box of the body.
 * @param {object} mb mesh builder
 * @param {object} rec record hvac/acduct
 * @param {{bot:boolean, filt:boolean, pump:boolean, fresh:boolean}} o bottom intake, filter, spigot of the pump, spigot of the fresh air
 * @param {(x:number,y:number,z:number)=>number[]} L_ local point (z from the bottom of the unit) → the world
 */
export function acdPut(mb, rec, o, L_) {
  const m = libModel(rec.id);
  if (!m) {
    const M = rec.meta,
      w = M.w / 2,
      ring = z => [
        [-w, M.body[0], z],
        [w, M.body[0], z],
        [w, M.body[1], z],
        [-w, M.body[1], z]
      ];
    mb.tag('Канальный блок (модель загружается)');
    acdSleeve(mb, '#c4c9cd', ring(0), ring(M.h), L_, true);
    return;
  }
  const ids = ['base', o.bot ? 'inBot' : 'inRear', o.fresh ? 'freshRing' : 'freshCap'];
  if (o.filt) ids.push(o.bot ? 'filBot' : 'filRear');
  if (o.pump) ids.push('pump');
  // the local frame of the unit is a mirror one on the plan: libModelPut keeps the winding of the file, so the faces are turned
  acdModel(mb, m, ids, L_);
}
/** The parts of a loaded model by materials: every material keeps its name in the properties. */
function acdModel(mb, m, ids, L_) {
  mb.smooth(true);
  for (const id of ids)
    for (const c of m.parts[id] || []) {
      mb.tag(c.tag);
      const v = [];
      for (let k = 0; k < c.v.length; k += 3) v.push(L_(c.v[k], c.v[k + 1], c.v[k + 2]));
      for (let t = 0; t < c.i.length; t += 3) mb.tri3(c.col, v[c.i[t]], v[c.i[t + 2]], v[c.i[t + 1]], c.op);
    }
  mb.smooth(false);
  mb.tag('');
}
/** A sleeve between two outlines of four local points (a flexible insert, a chamber): the walls from both sides; caps — closed at the ends. */
export function acdSleeve(mb, col, A, B, L_, caps) {
  const a = A.map(p => L_(...p)),
    b = B.map(p => L_(...p)),
    two = (p, q, r) => {
      mb.tri3(col, p, q, r);
      mb.tri3(col, p, r, q);
    };
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    two(a[i], a[j], b[j]);
    two(a[i], b[j], b[i]);
  }
  if (caps)
    for (const q of [a, b]) {
      two(q[0], q[1], q[2]);
      two(q[0], q[2], q[3]);
    }
}
/** Threaded rods M8 in the slots of the brackets with nuts and washers above and below the plate, up to the slab (zTop — local height). */
export function acdRods(mb, rec, L_, zTop) {
  const h = rec.meta.h;
  mb.smooth(true);
  for (let i = 1; i <= 4; i++) {
    const [x, y] = acdPort(rec, 'hang' + i).p;
    mb.tag('Подвесы (шпильки М8)');
    mb.tube(L_(x, y, h - 24), L_(x, y, Math.max(h + 50, zTop)), 4, '#9aa1a9', 10);
    mb.lod('n');
    mb.tag('Гайки и шайбы подвеса');
    for (const [a, b, r, n] of [
      [h - 1, h + 1, 12, 16],
      [h - 5, h - 3, 12, 16],
      [h + 1, h + 7.5, 7.5, 6],
      [h - 11.5, h - 5, 7.5, 6]
    ])
      mb.tube(L_(x, y, a), L_(x, y, b), r, '#8d949a', n);
    mb.lod('');
  }
  mb.smooth(false);
}
