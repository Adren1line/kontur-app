// The operations of the MEP mode over an assembly of the sewer POLO-KAL NG (blocks/mep/mepm-core.js, plumbing/asm-sewer-mep.js), without the 3D:
// the start from the outlet of a toilet (the part is docked and its free port is levelled), the refusal of a joint with the reason and the transition
// part, a pipe by a line cut into the pipes of the series, the slope of a piece and the checks of a gravity sewer (a back slope, a slope under the
// least one, a socket along the flow), the turn of a part, the fasteners set by hand (a clamp to the nearest wall, its turn, its point on the wall,
// the offer by the step of the manual of Poloplast), the specification rows, the captions of the plan and the block of the generators while the mode is on.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const wt = S.wtypes[0].id;
    const W = (ax, ay, bx, by) =>
      addEnt({ type: 'wall', a: P(ax, ay), b: P(bx, by), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
    W(0, 0, 3600, 0);
    W(3600, 0, 3600, 2400);
    W(3600, 2400, 0, 2400);
    W(0, 2400, 0, 0);
    const F = (kind, x, y, rot, cfg) =>
      addEnt({ type: 'fix', kind, p: P(x, y), rot, cfg: { ...FIXK[kind].cfg(), ...(cfg || {}) }, layer: 'Сантехника' });
    const wc = F('wcfloor', 900, 500, Math.PI);
    const riser = F('riserK', 3300, 300, Math.PI, { sser: 'polokal' });
    documentState.docVer++;
    const Y = asmSys('polokal'),
      kit = Y.kit;
    const item = (fit, test) => {
      const m = pkFind(fit, test);
      return { kind: 'lib', prm: { rec: m.id }, n: m.name, fit };
    };
    // --- 1. the ports the assembly may dock with: the outlet of the toilet (a plain end, level, into the wall), the tee of the riser (a socket, the sink of the flow)
    const xps = mepmXPorts(null, Y).map(x => ({
      ...x,
      ...(k => ({ conn: k.conn, dw: k.dir, sink: k.sink }))(Y.xport(x.raw))
    }));
    const xw = xps.find(x => x.ent === wc.id),
      xr = xps.find(x => x.ent === riser.id);
    ok(
      xw && xw.conn === 'spig' && Math.abs(xw.dw[2]) < 1e-9 && xw.dw[1] < -0.99,
      'the outlet of the toilet: a plain end that looks into the wall behind: ' + JSON.stringify(xw && xw.dw)
    );
    ok(xr && xr.conn === 'sock' && xr.sink, 'the tee of the riser: a socket, the flow ends there');
    // --- 2. an elbow on the outlet starts the assembly, is docked and its free end is level
    const depth = documentState.undoS.length;
    const r1 = mepmStartAt(
      Y,
      null,
      item('elbow', mt => mt.dn.a === 110 && mt.ang === 87.5),
      xw,
      0,
      0,
      'К1 · санузел'
    );
    const e = r1.e;
    ok(
      e && e.type === 'asm' && S.ents.includes(e) && documentState.undoS.length === depth + 1,
      'the assembly is created by one undo step'
    );
    ok(
      e.ext.length === 1 && e.ext[0].to.ent === wc.id && e.ext[0].to.port === 'k',
      'docked with the outlet by the id and the name: ' + JSON.stringify(e.ext)
    );
    const q1 = kit.ports(r1.part).find(q => q.id === r1.next.port);
    ok(
      q1.kind === 'spig' && Math.abs(q1.d[2]) < 0.02,
      'the socket took the outlet, the plain end looks level: ' + q1.d.map(v => v.toFixed(2))
    );
    ok(asmDocks(e)[0].gap < 1, 'the outlet stands in the socket');
    // --- 3. a joint the rules forbid: the reason
    const bad = mepmInsert(
      Y,
      e,
      item('elbow', mt => mt.dn.a === 50 && mt.ang === 45),
      r1.next,
      0,
      0
    );
    // (a DN50 elbow after a DN110 plain end would narrow the line along the flow: the series has no reducer for that, neither of its ports fits)
    ok(
      !bad.part && /Два гладких конца|не входит в раструб DN50/.test(bad.msg),
      'a DN50 elbow on a DN110 end: refused with the reason: ' + bad.msg
    );
    ok(e.parts.length === 1, 'a refused part is not left in the assembly');
    const two = mepmFit(
      Y,
      item('coupling', mt => mt.dn.a === 110),
      q1
    );
    ok(two.ok >= 1, 'a coupling goes on a plain end by a socket');
    // --- 4. a pipe by a line from the plain end: the socket of the pipe takes it, the line is cut into the pipes of the series
    const far = [0, 1, 2].map(i => q1.p[i] + q1.d[i] * 2600);
    const ln = asmLine(Y, e, far, q1.p, 110, { to: r1.next });
    ok(
      ln.ok && ln.pieces.length >= 2 && e.links.length === ln.pieces.length,
      'the line of 2600 mm is cut into pieces and joined: ' + JSON.stringify(ln.pieces.map(p => p.len))
    );
    ok(
      ln.pieces.every(p => Y.stock(110).includes(p.stock)),
      'the pieces are of the stock lengths of the series'
    );
    const pipe = asmPart(e, ln.ids[ln.ids.length - 1]);
    // --- 5. the slope of a piece and the checks of a gravity sewer
    const R0 = mepmRun(Y, pipe);
    ok(
      R0 && !R0.vert && Math.abs(R0.i) < 1e-6 && R0.flow.join() === 'b,a',
      'a level piece, the flow goes from the socket to the plain end'
    );
    ok(
      asmChecks(e).some(c => c.part === pipe.id && /уклон 0 мм\/м меньше наименьшего 9,1 мм\/м \(1\/D; СП 30\.13330\.2020, п\. 19\.1/.test(c.msg)),
      'a level pipe: the slope is under the least one'
    );
    mepmSetSlope(Y, e, pipe.id, 0.02);
    ok(
      Math.abs(mepmRun(Y, pipe).i - 0.02) < 1e-6 && e.links.length === ln.pieces.length,
      'the slope 20 mm/m is set, the links hold'
    );
    for (const id of ln.ids) if (id !== pipe.id) mepmSetSlope(Y, e, id, 0.02);
    ok(
      !asmChecks(e).some(c => /уклон|контруклон/.test(c.msg)),
      'no remarks about the slope: ' +
        asmChecks(e)
          .map(c => c.msg)
          .join(' ; ')
    );
    ok(Y.caption(pipe) === 'Ø110 · i 0,02', 'the caption of the plan: ' + Y.caption(pipe));
    mepmSetSlope(Y, e, pipe.id, -0.01);
    const back = asmChecks(e).find(c => c.part === pipe.id && /контруклон 10 мм\/м/.test(c.msg));
    ok(back && back.sev === 'bad', 'a back slope is an error');
    mepmSetSlope(Y, e, pipe.id, 0.02);
    // a pipe laid with its socket along the flow (its plain end to the fixture) on the way to the riser
    const t = asmAdd('polokal', {
      name: 'проба',
      p: P(1200, 1500),
      z: 150,
      fill(a) {
        asmLine(Y, a, [0, 0, 0], [800, 0, 0], 50);
        a.ext.push({ part: a.parts[0].id, port: 'a', to: { ent: riser.id, port: 'k' } });
        const el = asmChain(Y, a, 'lib', { part: a.parts[a.parts.length - 1].id, port: 'b' }, 0, {
          rec: pkFind('elbow', mt => mt.dn.a === 50 && mt.ang === 45).id
        });
        // the socket of a second pipe on the plain end of the elbow is right; a pipe that gives its socket downstream is found below
        void el;
      }
    });
    const flowMsgs = Y.checks(t).filter(c => /раструб смотрит по ходу стока/.test(c.msg));
    ok(flowMsgs.length === 0, 'plain ends go into the sockets down the flow: no remark: ' + flowMsgs.map(c => c.msg));
    eraseIds([t.id]);
    // --- 6. the turn of a part about its joined port: the chain turns with it
    const tip0 = kit
      .ports(pipe)
      .find(q => q.id === 'a')
      .p.slice();
    mepmTurn(Y, e, r1.part.id, 30);
    const tip1 = kit.ports(pipe).find(q => q.id === 'a').p;
    ok(
      Math.hypot(tip0[0] - tip1[0], tip0[1] - tip1[1], tip0[2] - tip1[2]) > 100 &&
        e.links.length === ln.pieces.length &&
        asmDocks(e)[0].gap < 1,
      'the elbow is turned on the outlet with the pipes on it'
    );
    mepmTurn(Y, e, r1.part.id, -30);
    // --- 7. the fasteners set by hand
    const c1 = Y.clampAt(e, pipe.id, 400, {});
    ok(
      c1.part &&
        c1.part.k === 'clamp' &&
        c1.part.prm.host === pipe.id &&
        (c1.part.prm.kind === 'wall' || c1.part.prm.kind === 'ceil') &&
        c1.part.prm.t > 50,
      'a clamp at a point of the pipe reaches the nearest surface: ' + JSON.stringify(c1.part && c1.part.prm)
    );
    e.parts.push(c1.part);
    ok(
      kit.ports(c1.part).length === 0 && asmChecks(e).every(c => c.part !== c1.part.id),
      'a fastener has no ports and gives no remarks'
    );
    const ax = pipe.r[2];
    ok(
      Math.abs(c1.part.r[1][0] * ax[0] + c1.part.r[1][1] * ax[1] + c1.part.r[1][2] * ax[2]) < 1e-6,
      'the rod is across the pipe'
    );
    const k0 = c1.part.prm.kind,
      t0 = c1.part.prm.t;
    Y.clampTurn(e, c1.part.id, 90);
    ok(
      c1.part.prm.man && (c1.part.prm.kind !== k0 || Math.abs(c1.part.prm.t - t0) > 1),
      'turned about the pipe: another surface or another distance: ' +
        JSON.stringify([k0, t0, c1.part.prm.kind, c1.part.prm.t])
    );
    Y.clampWall(e, c1.part.id, null);
    ok(
      !c1.part.prm.man && c1.part.prm.kind === k0 && Math.abs(c1.part.prm.t - t0) < 0.2,
      'back to the nearest surface'
    );
    const wp = [0, 1, 2].map(i => c1.part.p[i] + c1.part.r[1][i] * 50 + c1.part.r[2][i] * 50);
    Y.clampWall(e, c1.part.id, wp);
    ok(c1.part.prm.man && Math.abs(c1.part.r[1][0] * c1.part.r[2][0]) < 1, 'the point on the wall moved by hand');
    Y.clampWall(e, c1.part.id, null);
    // the clamp follows its pipe; the offer by the step of the manual
    mepmSetSlope(Y, e, pipe.id, 0.03);
    Y.settle(e);
    const on = [0, 1, 2].map(i => c1.part.p[i] - pipe.p[i] - pipe.r[2][i] * c1.part.prm.s);
    ok(Math.hypot(...on) < 0.01, 'the clamp stays on the axis of its pipe after the pipe moved');
    mepmSetSlope(Y, e, pipe.id, 0.02);
    Y.settle(e);
    e.parts = e.parts.filter(p => p.k !== 'clamp');
    const off = Y.clampOffer(e, {});
    const L = ln.pieces.reduce((s, p) => s + p.len, 0);
    ok(
      off.steps.length === 1 && off.steps[0].d === 110 && off.steps[0].step === 1650 && !off.steps[0].vert,
      'the step of DN110 on a horizontal run is 1650 mm (Poloplast, 7.2.1): ' + JSON.stringify(off.steps)
    );
    // a place where the pipe lies on the floor (the far end of the sloped run) gets no clamp, as in the auto route
    ok(
      off.parts.length >= 1 &&
        off.parts.length <= Math.ceil((L + 200) / 1650) &&
        off.parts.every(p => asmPart(e, p.prm.host) && (p.prm.kind === 'wall' || p.prm.kind === 'ceil')),
      'the clamps by the step: ' + off.parts.length + ' on ' + Math.round(L) + ' mm'
    );
    ok(
      e.parts.every(p => p.k !== 'clamp'),
      'the offered clamps are not in the assembly until confirmed'
    );
    for (const p of off.parts) e.parts.push(p);
    ok(Y.clampOffer(e, {}).parts.length === 0, 'with the clamps set nothing more is offered');
    // --- 8. the specification: the clamps by the article, the rods counted over the assembly
    const rows = asmSpecRows(e);
    ok(
      rows.some(r => /POLO-CLIP/.test(r.name) && /^pkclip/.test(r.key)),
      'the clamps are in the specification by the rows of the auto route'
    );
    ok(
      rows.some(r => /Шпилька/.test(r.name)),
      'and their rods: ' +
        rows
          .filter(r => /Шпилька|Анкер/.test(r.name))
          .map(r => r.name + ' ×' + r.q)
          .join(' ; ')
    );
    ok(
      asmSummary(e).fixes === off.parts.length && asmSummary(e).fits === 1,
      'the summary counts the fasteners apart from the fittings'
    );
    // --- 9. the settings of a part for the panel; a pipe is deleted with its fasteners
    const I = mepmPartInfo(Y, e, r1.part.id);
    ok(
      I.art === '02144' &&
        I.dn === '110' &&
        I.ang === 87.5 &&
        I.family.length >= 4 &&
        I.ports.find(p => p.state === 'docked'),
      'the panel of the elbow: ' + JSON.stringify([I.art, I.dn, I.ang, I.family.length])
    );
    const host = off.parts[0].prm.host;
    mepmDelete(Y, e, [host]);
    ok(!asmPart(e, host) && e.parts.every(p => p.prm.host !== host), 'the clamps of a deleted pipe go with it');
    // --- 10. the plan and the export
    ok(
      typeof XT.asm.labelBox === 'function' && XT.asm.ifc(e)[0] === 'IFCPIPESEGMENT',
      'the hooks labelBox and ifc of the type'
    );
    // --- 11. the generators do not run while the mode is on
    ok(asmAutoBlock('k') === '', 'outside the mode the generator may run');
    MEPM.on = true;
    const blk = asmAutoBlock('k'),
      gen = sewerGenerate();
    MEPM.on = false;
    ok(
      /MEP-режим — ручной/.test(blk) && gen && gen.err && !S.ents.some(x => x.type === 'pipe'),
      'in the mode the auto route is not laid: ' + JSON.stringify(gen && gen.err)
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
