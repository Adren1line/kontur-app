/**
 * blocks/assembly/asm-lib
 *
 * The kit of the parts that come from the library of models (blocks/catalog, model.json) — the common supplier of the kinds for the systems whose parts are
 * manufacturer models: the sewer POLO-KAL NG is the first one (plumbing/asm-sewer.js registers the system). Two kinds:
 *   'lib' — a model of the library: prm.rec is the id of the record; the ports, the article and the name are those of the record; the frame of the part is
 *           the three axes of the model (x, y, z of the file) in the axes of the assembly, the place — the origin of the model;
 *   'run' — a straight piece of a pipe: prm.d (DN / Ø), prm.len (the length of the pipe itself, mm), prm.sock (the id of the record whose socket stands on the
 *           end b, or nothing for a plain tube), prm.stock (the stock length it is cut from), prm.cut. The place is the tip of the end a, the axis z of the
 *           frame runs from a to b.
 * A socket port stands where the pipe that goes into it stops (the mouth moved inward by the stop of the record), a plain end — at its tip: two joined ports
 * meet at one point, as everywhere in the core. The mouth of a socket is kept in `tip`.
 */
import { libModel, libModelInfo, libModelPut, libModelReady } from '../catalog/index.js';
import { asmAt, asmCross, asmDot, asmId, asmSub, asmUnit } from './asm-core.js';

/** The axes of a new part: the axes of the assembly. */
const ASM_AXES = () => [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1]
];
/** The point (x, y, z) of the model of a part in the axes of the assembly. */
const asmLocal = (pt, x = 0, y = 0, z = 0) => {
  const [a, b, c] = pt.r;
  return [0, 1, 2].map(i => pt.p[i] + a[i] * x + b[i] * y + c[i] * z);
};
/** The direction (x, y, z) of the model of a part in the axes of the assembly. */
const asmLocalDir = (pt, x = 0, y = 0, z = 0) => {
  const [a, b, c] = pt.r;
  return [0, 1, 2].map(i => a[i] * x + b[i] * y + c[i] * z);
};
/** The record of the library a part stands for ('lib': prm.rec; 'run': prm.sock — the record of its socket), or null. */
export const asmRecOf = pt => libModelInfo(pt.k === 'run' ? pt.prm.sock : pt.prm.rec) || null;
/** The data of the port id of a record: the port of the record joined with its pipe data (meta.pipe: kind 'sock' | 'spig', stop). */
const asmRecPort = (m, id) => ({
  ...m.ports.find(p => p.id === id),
  ...((m.meta && m.meta.pipe) || []).find(p => p.id === id)
});
/** How far the end b of a piece 'run' stands beyond the length of its pipe: the socket length minus the stop (0 for a plain tube), mm. */
function asmRunExt(pt) {
  const m = asmRecOf(pt);
  if (!m || !m.meta) return 0;
  return (m.meta.ext || 0) - (+asmRecPort(m, 'b').stop || 0);
}
/** The determinant of the frame of a part: negative for a mirrored part (its model is drawn with the winding flipped). */
const asmDet = r =>
  r[0][0] * (r[1][1] * r[2][2] - r[1][2] * r[2][1]) -
  r[0][1] * (r[1][0] * r[2][2] - r[1][2] * r[2][0]) +
  r[0][2] * (r[1][0] * r[2][1] - r[1][1] * r[2][0]);

/**
 * The kit of library parts for a system (see AsmKit in asm-core.js).
 * @param {{med:string, name?:(pt:object)=>string}} o  med — the medium (system) of the parts; name — the name of a part for the messages
 * @returns {object} kit: ports, make, id, name, seed
 */
export function asmLibKit(o) {
  const kit = {
    id: asmId,
    make(kind, q = {}) {
      const prm = { sys: q.sys || o.med };
      if (kind === 'run') Object.assign(prm, { d: q.d || 50, len: 500 });
      Object.assign(prm, q.prm || {});
      return {
        id: asmId(),
        k: kind,
        p: (q.p || [0, 0, 0]).slice(),
        r: q.r ? q.r.map(v => v.slice()) : ASM_AXES(),
        prm
      };
    },
    ports(pt) {
      const pr = pt.prm,
        shut = new Set(pr.closed || []);
      if (pt.k === 'run') {
        const z = pt.r[2],
          m = asmRecOf(pt),
          sk = m ? asmRecPort(m, 'b') : null;
        const L = (+pr.len || 0) + asmRunExt(pt);
        const end = id => ({ sys: pr.sys, pd: pr.d, thr: null, closed: shut.has(id) });
        return [
          { id: 'a', p: pt.p.slice(), d: z.map(v => -v), kind: 'spig', stop: 0, tip: pt.p.slice(), ...end('a') },
          {
            id: 'b',
            p: asmAt(pt.p, z, L),
            d: z.slice(),
            kind: m ? 'sock' : 'spig',
            stop: sk ? +sk.stop || 0 : 0,
            tip: asmAt(pt.p, z, (+pr.len || 0) + (m && m.meta ? m.meta.ext || 0 : 0)),
            ...end('b')
          }
        ];
      }
      const m = asmRecOf(pt);
      if (!m) return [];
      return m.ports.map(q0 => {
        const q = asmRecPort(m, q0.id);
        const d = asmLocalDir(pt, ...q.dir),
          tip = asmLocal(pt, ...q.p);
        const stop = q.kind === 'sock' ? +q.stop || 0 : 0;
        return {
          id: q.id,
          p: asmAt(tip, d, -stop),
          d,
          tip,
          kind: q.kind,
          stop,
          sys: q.s || pr.sys,
          pd: q.d,
          thr: (m.meta && m.meta.tp && m.meta.tp[q.id]) || null,
          n: q.n,
          closed: shut.has(q.id)
        };
      });
    },
    name: (c, pt) => (o.name ? o.name(pt) : asmLibLabel(pt)),
    seed: tp => ({ sys: tp.prm.sys })
  };
  return kit;
}
/** A short label of a library part: the name of its record, or «Труба Ø50 × 500». */
export function asmLibLabel(pt) {
  if (pt.k === 'run') return `Труба Ø${pt.prm.d} × ${Math.round(pt.prm.len)}`;
  const m = asmRecOf(pt);
  return m ? m.name : String(pt.prm.rec || pt.k);
}
/** The model point «centre» of a record (meta.c: where the axes of its ports meet), or the middle of its ports. */
function asmRecCentre(m) {
  if (m.meta && m.meta.c) return m.meta.c;
  const ps = m.ports.map(p => p.p);
  if (!ps.length) return [0, 0, 0];
  return [0, 1, 2].map(i => ps.reduce((s, p) => s + p[i], 0) / ps.length);
}
/**
 * The axes of a library part in the axes of the assembly: [{ a, b, d, sock }] — a segment from the tip of every port to the centre of the model (a piece 'run':
 * one segment from end to end and one of its socket). They are the plan symbol of the part, its bodies for the intersection checks and its stand-in in 3D
 * while the file of the model is loading.
 */
export function asmLibAxes(kit, pt) {
  const ports = kit.ports(pt);
  if (pt.k === 'run') {
    const [a, b] = ports;
    if (!a || !b) return [];
    const out = [{ a: a.p, b: asmAt(a.p, pt.r[2], +pt.prm.len || 0), d: pt.prm.d, sock: false }];
    if (b.kind === 'sock')
      out.push({ a: asmAt(a.p, pt.r[2], +pt.prm.len || 0), b: b.tip, d: pt.prm.d + 14, sock: true });
    return out;
  }
  const m = asmRecOf(pt);
  // a part without a record (a kind of another kit): its ports to its origin
  const C = m ? asmLocal(pt, ...asmRecCentre(m)) : pt.p;
  return ports
    .filter(q => Math.hypot(...asmSub(q.tip || q.p, C)) > 0.5)
    .map(q => ({ a: q.tip || q.p, b: C, d: q.pd || 50, sock: q.kind === 'sock' }));
}
/**
 * The 3D of a library part into the mesh builder mb (the axes of the assembly): the model of the record at the place and in the frame of the part; a piece
 * 'run' — a tube and the socket of its record. While the file is not loaded (the load is started here) the part is drawn by its axes.
 * @param {object} kit  the kit of the system
 * @param {object} pt   the part
 * @param {object} mb   the mesh builder
 * @param {{pipe?:string,sock?:string,tag?:string}} [o]  the colours of the stand-in tube and socket; the tag of the meshes («name@part id»)
 */
export function asmLibBuild(kit, pt, mb, o = {}) {
  const col = o.pipe || '#b9bdc0',
    colS = o.sock || col;
  const flip = asmDet(pt.r) < 0;
  const tagOn = () => mb.tag(o.tag || '');
  const axes = () => {
    tagOn();
    for (const s of asmLibAxes(kit, pt)) mb.tube(s.a, s.b, s.d / 2, s.sock ? colS : col, 20);
    mb.tag('');
  };
  if (pt.k === 'run') {
    const m = asmRecOf(pt),
      mod = m ? libModel(m.id) : null;
    const A = pt.p,
      J = asmAt(pt.p, pt.r[2], +pt.prm.len || 0);
    tagOn();
    mb.tube(A, J, pt.prm.d / 2, col, 20);
    mb.tag('');
    if (mod) {
      // the socket: the junction of the pipe and the socket is the origin of the model, z — to the mouth
      const at = { p: J, r: pt.r };
      libModelPut(mb, mod, Object.keys(mod.parts), (x, y, z) => asmLocal(at, x, y, z), flip);
    } else if (m) {
      tagOn();
      mb.tube(J, asmAt(J, pt.r[2], m.meta.ext || 0), pt.prm.d / 2 + 7, colS, 20);
      mb.tag('');
    }
    return;
  }
  const m = asmRecOf(pt);
  if (!m) return;
  const mod = libModel(m.id);
  if (!mod) return axes();
  libModelPut(mb, mod, Object.keys(mod.parts), (x, y, z) => asmLocal(pt, x, y, z), flip);
}
/** The key of the readiness of the model file of a library part (the 3D is rebuilt when the file arrives). */
export const asmLibReady = pt => {
  const m = asmRecOf(pt);
  return m ? (libModelReady(m.id) ? 1 : 2) : 0;
};
/** The two ports of a part that lie on one line and look apart (the run of a tee, a coupling, a pipe), or null: [id1, id2]. */
function asmThru(kit, pt) {
  const ps = kit.ports(pt);
  let best = null,
    bd = -0.98;
  for (let i = 0; i < ps.length; i++)
    for (let j = i + 1; j < ps.length; j++) {
      const dd = asmDot(ps[i].d, ps[j].d);
      // look apart and stand on one line
      const off = Math.hypot(...asmCross(asmSub(ps[j].p, ps[i].p), ps[i].d));
      if (dd < bd && off < 1) {
        bd = dd;
        best = [ps[i].id, ps[j].id];
      }
    }
  return best;
}
/** The unit direction of the axis of a straight part from its port a to its port b (null for a part without the two ends). */
function asmAxisOf(kit, pt, a = 'a', b = 'b') {
  const ps = kit.ports(pt);
  const qa = ps.find(q => q.id === a),
    qb = ps.find(q => q.id === b);
  if (!qa || !qb) return null;
  const v = asmSub(qb.p, qa.p);
  return Math.hypot(...v) < 1e-6 ? qb.d.slice() : asmUnit(v);
}
