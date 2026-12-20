// The manual assembly of the water «коллектор → тройник → водорозетка у раковины → кран» without the 3D — the same steps as the browser test 1642 (its
// page script runs here over the functions of the bundle): the eurocone connector on the outlet of the manifold, the coil down, the elbows 767016
// aimed by asmAim, the wall elbow 768516 docked with the sink and turned press end down, the angle valve Schell in it, the last pipe linked with the wall
// elbow, the tee 760016 in a cut, a holder on the floor run (on the floor). The only open port is the branch of the tee; no intersection, no bad joint.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__kontur = {
      S,
      P,
      addEnt,
      placeOnWall,
      mfDefault,
      ensureLayer,
      FIXK,
      changed,
      waterGenerate,
      setView: () => {},
      mep: {
        MEPM,
        mepmXPorts,
        mepmStartAt,
        mepmInsert,
        mepmRefresh: () => {},
        mepmW: () => asmW(S.ents.find(e => e.type === 'asm'))
      },
      asm: { asmSys, asmPart, asmDo, asmLine, asmLinkOf, asmAim, asmBranch, asmChecks, asmPortsW }
    };
    (() => {
      const K = window.__kontur,
        S = K.S,
        P = K.P;
      window.__legacySample = false;
      S.ents.length = 0;
      if (S.x) delete S.x.asmVar;
      const wt = S.wtypes[0].id;
      const W = (ax, ay, bx, by) =>
        K.addEnt({ type: 'wall', a: P(ax, ay), b: P(bx, by), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
      W(0, 0, 3600, 0);
      W(3600, 0, 3600, 2400);
      W(3600, 2400, 0, 2400);
      W(0, 2400, 0, 0);
      K.addEnt({
        type: 'slab',
        pts: [P(-100, -100), P(3700, -100), P(3700, 2500), P(-100, 2500)],
        z: 0,
        th: 200,
        layer: 'Перекрытия'
      });
      const pl = K.placeOnWall(P(900, 0), 'wall');
      K.addEnt({
        type: 'fix',
        kind: 'manifold',
        p: pl.p,
        rot: pl.rot,
        host: pl.host,
        z: 0,
        cfg: K.mfDefault('water', 'plumber'),
        layer: K.ensureLayer('Сантехника')
      });
      K.addEnt({ type: 'fix', kind: 'sink', p: P(2600, 2300), rot: 0, cfg: K.FIXK.sink.cfg(), layer: 'Сантехника' });
      K.changed();
      window.__wg = K.waterGenerate();
      K.changed();
      K.setView('3d');
    })();
    MEPM.sysId = 'teceflex';
    const r2 = (() => {
      const K = window.__kontur,
        M = K.mep,
        A = K.asm;
      const Y = A.asmSys('teceflex'),
        kit = Y.kit;
      const out = { sys: M.MEPM.sysId, msgs: [] };
      const pal = Y.palette();
      const item = id => pal.find(i => i.prm.rec === id);
      const xps = M.mepmXPorts(null, Y).map(x => ({ ...x, ...(k => ({ conn: k.conn, dw: k.dir }))(Y.xport(x.raw)) }));
      const xm = xps.find(x => x.port === 'hvs3');
      const xs = xps.find(x => K.S.ents.find(e => e.id === x.ent && e.kind === 'sink'));
      out.have = !!(xm && xs);
      if (!out.have) return out;
      // the eurocone connector on the outlet of the manifold starts the assembly
      const r0 = M.mepmStartAt(Y, null, item('tece-763616'), xm, 0, 0, 'ХВС · кухня');
      const e = r0.e;
      M.MEPM.asm = e.id;
      const P = ref => kit.ports(A.asmPart(e, ref.part)).find(q => q.id === ref.port);
      let next = r0.next;
      // the wall elbow at the sink: its thread on the port of the sink, its press end down (the turn that brings it down)
      let wl = null;
      for (const ang of [0, 90, 180, 270]) {
        const c2 = JSON.parse(JSON.stringify(e));
        const r = M.mepmStartAt(Y, c2, item('tece-768516'), xs, 0, ang);
        const qa = r.part && kit.ports(r.part).find(q => q.id === 'a');
        if (qa && qa.d[2] < -0.99) {
          wl = ang;
          break;
        }
      }
      out.wlAng = wl;
      let rw = null;
      A.asmDo(e, a => {
        rw = M.mepmStartAt(Y, a, item('tece-768516'), xs, 0, wl || 0);
      });
      // the angle valve into the wall elbow
      let rv = null;
      A.asmDo(e, a => {
        rv = M.mepmInsert(Y, a, item('tece-052170699'), { part: rw.part.id, port: 'b' }, 0, 0);
      });
      out.valve = !!(rv && rv.part);
      const T = kit.ports(A.asmPart(e, rw.part.id)).find(q => q.id === 'a').p;
      const off = 22.8; // the elbow 767016: from the end of the pipe in its port to the axis of its other port (the model)
      const leg = (dir, len) => {
        let r = null;
        A.asmDo(e, a => {
          r = A.asmLine(Y, a, null, null, 16, { from: next, len });
        });
        if (!r.ok) out.msgs.push(r.msgs.join(' '));
        const pid = r.ids[r.ids.length - 1];
        next = { part: pid, port: 'b' };
        return pid;
      };
      const elbow = dir => {
        let r = null;
        A.asmDo(e, a => {
          r = M.mepmInsert(Y, a, item('tece-767016'), next, 0, 0);
          if (r.part) {
            const pv = kit.ports(r.part).find(q => A.asmLinkOf(a, { part: r.part.id, port: q.id }));
            A.asmAim(kit, a, r.part.id, pv.id, r.next.port, dir);
          }
        });
        if (!r.part) out.msgs.push(r.msg);
        next = r.next;
        return r.part;
      };
      // down to the floor run (its axis 40 mm over the floor), along y to the line of the sink, along x under the wall elbow, up to it
      let q = P(next);
      leg([0, 0, -1], q.p[2] - (40 - (e.z || 0)) - off);
      const sy = Math.sign(T[1] - P(next).p[1]) || 1;
      elbow([0, sy, 0]);
      q = P(next);
      const runY = leg([0, sy, 0], Math.abs(T[1] - q.p[1]) - off);
      const sx = Math.sign(T[0] - P(next).p[0]) || 1;
      elbow([sx, 0, 0]);
      q = P(next);
      leg([sx, 0, 0], Math.abs(T[0] - q.p[0]) - off);
      elbow([0, 0, 1]);
      q = P(next);
      let rl = null;
      A.asmDo(e, a => {
        rl = A.asmLine(Y, a, null, null, 16, { from: next, len: T[2] - q.p[2], to: { part: rw.part.id, port: 'a' } });
      });
      out.last = rl.ok;
      out.lastMsgs = rl.msgs;
      out.linkedWall = !!A.asmLinkOf(e, { part: rw.part.id, port: 'a' });
      // the tee in the cut of the run along −y, its branch up (to a fixture of the next room, left open)
      let rt = null;
      A.asmDo(e, a => {
        const p = A.asmPart(a, runY);
        rt = A.asmBranch(Y, a, runY, p.prm.len / 2, { kind: 'lib', prm: { rec: 'tece-760016' } }, { side: [0, 0, 1] });
      });
      out.tee = rt.ok;
      // a holder on the floor run
      const host = e.parts.find(p => p.k === 'run' && Math.abs(p.r[2][1]) > 0.99 && p.prm.len > 200);
      const hc = Y.clampAt(e, host.id, 100, {});
      if (hc.part) A.asmDo(e, a => a.parts.push(hc.part));
      out.clamp = hc.part ? hc.part.prm.kind : hc.err;
      M.mepmRefresh();
      const ch = A.asmChecks(e);
      out.checks = ch.map(c => c.msg);
      out.free = A.asmPortsW(e)
        .filter(x => x.free)
        .map(x => x.part + ':' + x.id);
      out.parts = e.parts.length;
      out.box = (() => {
        const W = M.mepmW();
        const ps = e.parts.map(p => W.pt(p.p));
        const lo = [0, 1, 2].map(i => Math.min(...ps.map(p => p[i]))),
          hi = [0, 1, 2].map(i => Math.max(...ps.map(p => p[i])));
        return { c: lo.map((v, i) => (v + hi[i]) / 2), s: Math.max(hi[0] - lo[0], hi[1] - lo[1], 800), T: W.pt(T) };
      })();
      return out;
    })();
    ok(r2.have && r2.valve && r2.last && r2.linkedWall && r2.tee, 'the chain is assembled: ' + JSON.stringify(r2));
    ok(!r2.msgs.length, 'no refusal: ' + r2.msgs.join(' | '));
    ok(r2.clamp === 'slab', 'the holder of the floor run stands on the floor: ' + r2.clamp);
    ok(r2.free.length === 1, 'one open port — the branch of the tee: ' + JSON.stringify(r2.free));
    ok(
      !r2.checks.some(c => /Пересечение|нужен переход|не соединяются|не совпадают/.test(c)),
      'no intersection, no bad joint: ' + r2.checks.join(' | ')
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
