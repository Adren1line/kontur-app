// The scene of the browser tests of the simulation of the sewer (1610, 1611): a bathroom with a riser, a toilet, a basin, a bath and a washing machine and
// one assembly POLO-KAL NG put together by the operations of the core the way a user puts it together — every docking is whole (the port of the
// fixture stands in the socket of the assembly, asmDocks gap < 5 mm; the assembly gives no remark «стыковка разорвана»):
//  · the main DN110 of 2,2 m at 20 mm/m along the wall y = 180 from the socket of the riser (its tee looks along −x) to the toilet: an elbow 87,5° to the
//    room and a jog of two elbows 30° up to the outlet of the toilet;
//  · a tee 110/50 for the basin: a DN50 piece of 200 mm at 30 mm/m, an elbow up, a vertical pipe, an elbow to the outlet of the basin;
//  · a tee 110/50 for the bath: a DN50 branch of 1050 mm at 30 mm/m along +y and an elbow to the outlet of the bath (the bath is the lowest fixture: its
//    outlet at 100 mm sets the height of the whole assembly); on the branch a tee 50/50 for the washing machine: a DN50 piece along +x at 30 mm/m to the
//    wall behind the machine, an elbow up, a vertical pipe, an elbow to the outlet of the machine.
// The fixtures keep their kinds and turns; each is moved so that its outlet stands at the socket built for it. G — the names of the program the scene is
// built with ({ S, P, addEnt, FIXK, asmSys, asmAdd, asmLine, asmBranch, asmChain, asmAim, asmSetLen, asmPart, asmPortsW, pkFind, mepmSetSlope,
// entPorts }). Returns the ids.
module.exports = function simScene(G, o = {}) {
  const { S, P, addEnt, FIXK } = G;
  S.ents.length = 0;
  if (S.x) {
    delete S.x.sim;
    delete S.x.asmVar;
  }
  const wt = S.wtypes[0].id;
  const W = (ax, ay, bx, by) => addEnt({ type: 'wall', a: P(ax, ay), b: P(bx, by), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
  W(0, 0, 3600, 0);
  W(3600, 0, 3600, 2400);
  W(3600, 2400, 0, 2400);
  W(0, 2400, 0, 0);
  const F = (kind, x, y, rot, cfg) => addEnt({ type: 'fix', kind, p: P(x, y), rot, cfg: { ...FIXK[kind].cfg(), ...(cfg || {}) }, layer: 'Сантехника' });
  const kport = f => G.entPorts(f).find(q => q.s === 'k');
  // the riser by the wall y = 0; its tee is turned to look along −x (the main comes from there)
  const riser = F('riserK', 3300, 180, Math.PI, { sser: 'polokal', tees: [{ z: 300, dn: 110, ang: 87.5, dir: 'front' }] });
  let best = -2;
  for (let k = 0; k < 4; k++) {
    const r = (k * Math.PI) / 2;
    riser.rot = r;
    const q = kport(riser);
    const d = G.asmSys('polokal').xport(q).dir;
    if (-d[0] > best) {
      best = -d[0];
      riser.__r = r;
    }
  }
  riser.rot = riser.__r;
  delete riser.__r;
  // the riser stands with its socket on the line y = 180 (its centre is by the wall x = 3600)
  {
    const q = kport(riser);
    riser.p = P(riser.p.x, riser.p.y + (180 - q.p.y));
  }
  const S0 = kport(riser);
  const wc = F('wcfloor', 800, 420, Math.PI);
  const basin = F('sink', 2300, 300, Math.PI);
  const bath = F('bath', 2750, 1700, 0);
  const washer = F('washer', 2900, 900, 0);
  const Y = G.asmSys('polokal'),
    kit = Y.kit;
  const rec = (fit, test) => ({ kind: 'lib', prm: { rec: G.pkFind(fit, test).id } });
  const EL = (dn, ang) => rec('elbow', mt => mt.dn.a === dn && mt.ang === ang);
  const portOf = (c, ref) => kit.ports(G.asmPart(c, ref.part)).find(q => q.id === ref.port);
  const nrm = v => {
    const l = Math.hypot(...v) || 1;
    return v.map(x => x / l);
  };
  // the direction a socket looks to take the outlet q of a fixture: against the outlet, level
  const away = q => {
    const d = Y.xport(q).dir;
    return nrm([-d[0], -d[1], 0]);
  };
  const msgs = [];
  // a part on the free port ref: its plain end goes into the socket (the free port of the new part is a socket again, it looks against the flow), then
  // its free port is turned to the direction dir
  const put = (c, ref, it, dir) => {
    for (const idx of [0, 1]) {
      const r = G.asmChain(Y, c, it.kind, ref, idx, it.prm);
      if (!r.part) continue;
      const nx = portOf(c, r.next);
      const mine = kit.ports(r.part).find(q => q.id !== r.next.port && !q.closed);
      if (nx.kind === 'sock') {
        if (dir) G.asmAim(kit, c, r.part.id, mine.id, r.next.port, dir);
        return r;
      }
      c.parts = c.parts.filter(p => p.id !== r.part.id);
      c.links = c.links.filter(l => l.a.part !== r.part.id && l.b.part !== r.part.id);
    }
    msgs.push('a part does not go on ' + JSON.stringify(ref));
    return null;
  };
  // a straight piece from the free port ref along it
  const run = (c, ref, dn, len) => {
    const r = G.asmLine(Y, c, [0, 0, 0], [0, 0, 0], dn, { from: ref, len });
    if (!r.ok) msgs.push(JSON.stringify(r.msgs));
    const last = r.ids[r.ids.length - 1];
    const end = kit.ports(G.asmPart(c, last)).find(q => !c.links.some(l => (l.a.part === last && l.a.port === q.id) || (l.b.part === last && l.b.port === q.id)));
    return { ids: r.ids, end: { part: last, port: end.id } };
  };
  // up from the free port ref: an elbow up, a pipe, an elbow that looks to dir; the socket at the end stands at the height zTop (the axes of the assembly)
  const rise = (c, ref, dn, ang, zTop, dir) => {
    const e1 = put(c, ref, EL(dn, ang), [0, 0, 1]);
    const p1 = run(c, e1.next, dn, 300);
    const e2 = put(c, p1.end, EL(dn, ang), dir);
    const z = portOf(c, e2.next).p[2];
    const pv = G.asmPart(c, p1.ids[0]);
    const up = portOf(c, e1.next).d[2];
    const r = G.asmSetLen(Y, c, pv.id, pv.prm.len + (zTop - z) / up);
    if (!r.ok) msgs.push('rise: ' + JSON.stringify(r.msgs));
    return { end: e2.next, pipe: pv.id };
  };
  const info = {};
  const T87 = rec('tee', mt => mt.dn.a === 110 && mt.dn.b === 50 && mt.ang === 87.5);
  const T50 = rec('tee', mt => mt.dn.a === 50 && mt.dn.b === 50 && mt.ang === 87.5);
  const i50 = o.slope50 != null ? o.slope50 : 0.03;
  const a = G.asmAdd('polokal', {
    name: 'К1 · санузел',
    p: P(S0.p.x, S0.p.y),
    z: 0,
    fill(c) {
      // the main DN110: from the riser to the toilet, 2,2 m at 20 mm/m
      const m = G.asmLine(Y, c, [0, 0, 0], [-2200, 0, 44], 110);
      if (!m.ok) msgs.push(JSON.stringify(m.msgs));
      info.main = m.ids.slice();
      // the piece of the main under the point x (the axes of the assembly) and the distance from its end a
      const at = x => {
        for (const p of c.parts) {
          if (p.prm.len == null || !info.main.includes(p.id) && !c.__more.includes(p.id)) continue;
          const ps = kit.ports(p),
            A = ps.find(q => q.id === 'a').p,
            B = ps.find(q => q.id === 'b').p;
          if ((x - A[0]) * (x - B[0]) < 0) return { id: p.id, t: Math.abs(x - A[0]) };
        }
        return null;
      };
      c.__more = [];
      const t1 = (() => {
        const h = at(2300 - S0.p.x);
        return G.asmBranch(Y, c, h.id, h.t, T87, { side: [0, 1, 0] });
      })();
      c.__more.push(t1.piece.id);
      const t2 = (() => {
        const h = at(1800 - S0.p.x);
        return G.asmBranch(Y, c, h.id, h.t, T87, { side: [0, 1, 0] });
      })();
      for (const r of [m, t1, t2]) if (!r.ok) msgs.push(JSON.stringify(r.msgs));
      info.t1 = t1.tee.id;
      info.t2 = t2.tee.id;
      const b1 = run(c, { part: t1.tee.id, port: 'b' }, 50, 200);
      info.basin = b1.ids.slice();
      info.basinEnd = b1.end;
      const b2 = run(c, { part: t2.tee.id, port: 'b' }, 50, 1050);
      info.bath = b2.ids.slice();
      info.bathEnd = b2.end;
      // the tee of the washing machine at 600 mm from the main along the branch of the bath
      const pb = G.asmPart(c, b2.ids[0]);
      const t3 = G.asmBranch(Y, c, pb.id, 600, T50, { side: [1, 0, 0] });
      if (!t3.ok) msgs.push(JSON.stringify(t3.msgs));
      info.t3 = t3.tee.id;
      info.low = t3.piece.id;
      const b3 = run(c, { part: t3.tee.id, port: 'b' }, 50, 1180);
      info.washer = b3.ids.slice();
      info.washerEnd = b3.end;
      delete c.__more;
    }
  });
  // the riser takes the plain end at the origin of the assembly
  const end = a.parts.find(p => p.k === 'run' && Math.hypot(...kit.ports(p).find(q => q.id === 'a').p) < 1);
  a.ext.push({ part: end.id, port: 'a', to: { ent: riser.id, port: 'k' } });
  // the slopes of the DN50 branches (set while only the riser is docked: the side of the riser stays, the free side turns)
  for (const id of [info.basin[0], info.low, ...info.washer]) G.mepmSetSlope(Y, a, id, i50);
  for (const id of info.bath) if (id !== info.low) G.mepmSetSlope(Y, a, id, i50);
  // the bath is the lowest: an elbow to its outlet; its socket at the height of the outlet of the bath sets the height of the assembly
  const qb = kport(bath);
  const eb = put(a, info.bathEnd, EL(50, 87.5), away(qb));
  a.z = qb.z - portOf(a, eb.next).p[2];
  // the risers of the other fixtures, to the heights of their outlets
  const qs = kport(basin),
    qw = kport(washer),
    qc = kport(wc);
  const rs = rise(a, info.basinEnd, 50, 87.5, qs.z - a.z, away(qs));
  const rw = rise(a, info.washerEnd, 50, 87.5, qw.z - a.z, away(qw));
  // the toilet: an elbow 87,5° from the wall to the room, then a jog of two elbows 30°
  const e0 = put(a, info.main.length ? (() => {
    const last = info.main[info.main.length - 1];
    return { part: last, port: 'b' };
  })() : null, EL(110, 87.5), away(qc));
  const rc = rise(a, e0.next, 110, 30, qc.z - a.z, away(qc));
  info.rise = { basin: rs.pipe, washer: rw.pipe, wc: rc.pipe };
  // the tee of the riser at the height of the main; each fixture stands with its outlet in its socket
  riser.cfg.tees[0].z = a.z;
  const W0 = G.asmPortsW(a);
  const place = (f, ref) => {
    const w = W0.find(q => q.part === ref.part && q.id === ref.port);
    const q = kport(f);
    f.p = P(f.p.x + (w.p[0] - q.p.x), f.p.y + (w.p[1] - q.p.y));
    a.ext.push({ part: ref.part, port: ref.port, to: { ent: f.id, port: q.id } });
  };
  place(bath, eb.next);
  place(basin, rs.end);
  place(washer, rw.end);
  place(wc, rc.end);
  if (Y.settle) Y.settle(a);
  info.msgs = msgs;
  return { id: a.id, wc: wc.id, basin: basin.id, bath: bath.id, washer: washer.id, riser: riser.id, info };
};
