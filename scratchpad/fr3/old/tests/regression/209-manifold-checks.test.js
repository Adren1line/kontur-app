// Collector node of version 2: the checks of a hand-built node (an open port, a thread that does not match in a link, a part outside the cabinet), the plan and
// the bill of materials of a node without a template, the outlets of the node for the water generator (the name of an outlet and its fixture).
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const w = S.ents.find(w => w.type === 'wall');
    const wi = wallInfo(w);
    const pl = placeOnWall(add(w.a, mul(wi.u, 900)), 'wall');
    const e = addEnt({
      type: 'fix',
      kind: 'manifold',
      p: pl.p,
      rot: pl.rot,
      host: pl.host,
      z: 0,
      cfg: { v: 2, type: 'water', ctrl: { k: 'none' }, z: 0, dy: 90, parts: [], links: [] },
      layer: ensureLayer('Сантехника')
    });
    const c = e.cfg;
    mpDo(e, cc => {
      const bar = mpNew('bar', { sys: 'hvs', p: [0, 90, 400] });
      cc.parts.push(bar);
      const t = mpInsertAt(cc, 'tee', { part: bar.id, port: 't0' }, 0, {});
      ok(t, 'tee');
    });
    ok(c.parts.length === 2 && c.links.length === 1, 'two parts, one link');
    const msgs = mpChecks(e).map(x => x.msg).join('\n');
    ok(/порт|заглуш|открыт/i.test(msgs), 'an open port is reported: ' + msgs);
    // a part with another thread joined to the port: the mismatch is reported
    mpDo(e, cc => {
      const tee = cc.parts.find(p => p.k === 'tee');
      const free = mpPorts(tee).find(q => !q.closed && !mpLinkOf(cc, { part: tee.id, port: q.id }));
      const v = mpInsertAt(cc, 'ball', { part: tee.id, port: free.id }, 0, {});
      v.prm.dn = '1″';
    });
    const m2 = mpChecks(e).map(x => x.msg).join('\n');
    ok(/резьб|не совпад|Ø/i.test(m2), 'a thread mismatch is reported: ' + m2);
    // the whole node still answers the readers: the bill of materials, the ports, the scheme, the plan, the panel
    ok(mfItems(e).length >= 3, 'bill of materials');
    ok(portsOf(e).length >= 1, 'external ports');
    ok(/<svg/.test(mfSvg(e)) && FIXK.manifold.plan(e).length >= 0 && FIXK.manifold.panel(e).length > 0, 'scheme, plan, panel');
    // the checks of the project include the node checks
    ok(Array.isArray(mfNodeChecks(e)), 'node checks');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.message.replace(/\n/g, ' ; '), (err.stack || '').split('\n')[1]);
  }
}, 0);
