/**
 * blocks/assembly/asm-ports
 *
 * The port of an assembly part, the registry of the joint rules and the registry of the systems.
 *
 * A port is described by one record for all the disciplines — a superset of what the kinds already give (the ports of a collector part: thr, pd, sys; the
 * ports of a model of the library, model.json: id, n, p, dir, s, d and meta.pipe: kind, stop):
 *   { id, p, d,            place and unit direction outward, in the axes of the assembly
 *     med,                 medium: 'k' | 'hvs' | 'gvs' | 't1' | 't2' | 'air' | 'el' | … (the system of the port)
 *     conn,                kind of the joint: 'sock' | 'spig' | 'thr' | 'pipe' | 'press' | 'euro' | 'weld' | 'nipple' | 'flange' | 'term' | 'entry' | null
 *     size,                DN, thread name, section — what the rule of the joint compares
 *     flow,                'in' | 'out' | 'any' — the direction of the flow when the part sets it
 *     stop,                depth of the seat (the stop of a socket), mm, or 0
 *     closed }             the port is plugged
 * The raw fields of the kind stay on the record (thr, pd, sys, n), so the old readers keep working.
 *
 * A joint rule says whether two ports may be joined: «ok», «via» (through a transition part, with its article) or «bad» (and why). The rules are
 * registered by the disciplines (asmJoint), the core only looks them up (asmJointOf): there is no `if` by the kind of a part in the core.
 *
 * A system (asmSystem) is the supplier of one family of parts: its kit (see AsmKit in asm-core.js), the palette, the 3D build, the plan, the specification
 * rows. The collector node of the plumbing block is the first registered system ('mf').
 */
/**
 * The port q of a kind as the common record (see the header): the fields the kind gave stay, the common ones are added. A port that already has `conn`
 * is returned as it is.
 * @param {object} q  { id, p, d, thr?, pd?, sys?, closed?, kind?, stop?, s?, size?, flow? }
 * @returns {object}
 */
export function asmPort(q) {
  if (q.conn !== undefined && q.med !== undefined) return q;
  const conn = q.conn || q.kind || (q.thr ? 'thr' : q.pd ? 'pipe' : null);
  return {
    ...q,
    med: q.med || q.sys || q.s || null,
    conn,
    size: q.size != null ? q.size : conn === 'thr' ? q.thr : q.pd != null ? q.pd : q.dn != null ? q.dn : null,
    flow: q.flow || 'any',
    stop: +q.stop || 0,
    closed: !!q.closed
  };
}

/** The joint rules: [{ a, b, test, n }]. */
const ASM_JOINTS = [];
/**
 * Registers a rule of the joint of the port kinds a and b (conn of asmPort; the order of the pair does not matter; the same pair of the same medium
 * replaces the earlier rule). med — the rule holds only between two ports of this medium ('k' — sewer); without it the rule is common.
 * @param {{a:string,b:string,med?:string,n?:string,test:(pa:object,pb:object)=>({st:'ok'|'via'|'bad',why?:string,via?:{art:string,name:string,id?:string,part?:{kind:string,prm:object,a?:string,b?:string}},seat?:number})}} rule
 *   test gets the ports in the order (a, b) of the rule; why — the reason («Не совпадает резьба»), via — the transition part that makes the joint possible
 *   (via.part — the part an operation may put between by itself: its port `a` joins the port a of the rule, its port `b` the port b; asmJointOf gives it
 *   for the order of its own arguments), seat — how deep the port b goes into the port a, mm.
 */
export function asmJoint(rule) {
  const same = r =>
    ((r.a === rule.a && r.b === rule.b) || (r.a === rule.b && r.b === rule.a)) && (r.med || '') === (rule.med || '');
  const i = ASM_JOINTS.findIndex(same);
  if (i >= 0) ASM_JOINTS.splice(i, 1);
  ASM_JOINTS.push(rule);
}
/**
 * The verdict of the joint of two ports: { st: 'ok' | 'via' | 'bad' | 'free', why, via, seat, rule }. 'free' — no rule is registered for the pair of the kinds
 * (the joint is not judged: allowed without a remark, as before the registry). A rule of the medium of the two ports is taken before a common one.
 */
export function asmJointOf(qa, qb) {
  const pa = asmPort(qa),
    pb = asmPort(qb);
  const pair = x => (x.a === pa.conn && x.b === pb.conn) || (x.a === pb.conn && x.b === pa.conn);
  const med = pa.med === pb.med ? pa.med : null;
  const r = ASM_JOINTS.find(x => pair(x) && x.med && x.med === med) || ASM_JOINTS.find(x => pair(x) && !x.med);
  if (!r) return { st: 'free', rule: null };
  const fwd = r.a === pa.conn && r.b === pb.conn;
  const res = fwd ? r.test(pa, pb) : r.test(pb, pa);
  // the transition part of the verdict is given for the order (qa, qb) of this call: its port `a` joins qa, its port `b` joins qb
  if (!fwd && res.via && res.via.part)
    res.via = { ...res.via, part: { ...res.via.part, a: res.via.part.b || 'b', b: res.via.part.a || 'a' } };
  return { seat: 0, ...res, rule: r };
}
/** The registered joint rules as [{ a, b, n }] (for the help and the tests). */
export const asmJoints = () => ASM_JOINTS.map(r => ({ a: r.a, b: r.b, n: r.n || '' }));

/** The systems by id. */
const ASM_SYS = new Map();
/**
 * Registers a system of assembly parts (the same id replaces the earlier record).
 * @param {string} id  'mf' (collector node), 'polokal' (sewer POLO-KAL NG) …
 * @param {{n:string, kit:object, layer?:string, sec?:string, med?:string,
 *   palette?:()=>object[], build?:(pt:object,mb:object,o?:object)=>void, bodies?:(pt:object)=>object[],
 *   plan?:(pt:object)=>object[], spec?:(pt:object)=>Array<{key:string,name:string,u:string,q:number}>,
 *   label?:(pt:object)=>string, ready?:(pt:object)=>any, stock?:(d:number)=>number[],
 *   pipeOf?:(d:number,len:number)=>({kind:string,prm:object,len:number}|null), joinOf?:(d:number)=>({kind:string,prm:object}|null),
 *   family?:(pt:object)=>Array<{kind:string,prm:object,n:string}>, local?:(pt:object)=>boolean}} o
 *   kit — the supplier of the kinds (ports, make, name …); build — the 3D of a part into the mesh builder; bodies — the bodies of a part for the
 *   intersection checks ({ a, b, r } capsules or { mn, mx } boxes, in the axes of the assembly); plan — the plan symbols of a part; spec — its specification
 *   rows; ready — the key of the readiness of the model files the part draws; stock — the stock lengths of the pipes of DN d, mm (longest first);
 *   pipeOf — the pipe part of DN d and of the stock length len; joinOf — the part that joins two plain pipe ends of DN d (a coupling);
 *   family — the parts a part may be replaced with; local — true when the 3D of the part (build) depends only on its kind and prm in its own
 *   axes p / r (the default without build: the library parts of asmLibBuild): such a part is built once per kind and placed, a change of the
 *   assembly builds again only the parts that changed (XT.asm.build3).
 */
export function asmSystem(id, o) {
  ASM_SYS.set(id, { id, ...o });
  return ASM_SYS.get(id);
}
/** The record of a system by id (or null). */
export const asmSys = id => ASM_SYS.get(id) || null;
/** The ids of the registered systems, in the order of registration. */
export const asmSystems = () => [...ASM_SYS.keys()];
