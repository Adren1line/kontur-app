// The core of an assembly by ports (blocks/assembly/asm-core.js) taken out of the collector constructor: the operations of the node (mpConnect, mpInsertAt,
// mpMove, mpRotate, mpMirror, mpCopy, mpDelete, mpDisconnect, mpAddPipe, mpFixLinks) are wrappers of the core with the kit of the node (MP_KIT) and give the
// same result as the core called directly; the node is the first registered system ('mf'); a kit of another system works with the same operations.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    // --- 1. the collector node is the first system, its kit is what the wrappers pass to the core
    ok(asmSystems()[0] === 'mf', 'the collector node is the first registered system');
    const MF = asmSys('mf');
    ok(MF.kit === MP_KIT && MF.kit.ports === mpPorts && MF.kit.make === mpNew && MF.kit.id === mpId, 'the kit of the node');
    ok(typeof MF.palette === 'function' && MF.palette().length >= 10, 'the catalogue of the node is the palette of the system');
    // --- 2. the same series of operations by the old names and by the core: the same configuration
    const w = S.ents.find(x => x.type === 'wall');
    const pl = placeOnWall(add(w.a, mul(wallInfo(w).u, 900)), 'wall');
    const e = addEnt({
      type: 'fix',
      kind: 'manifold',
      p: pl.p,
      rot: pl.rot,
      host: pl.host,
      z: 0,
      cfg: mfTemplateCfg('ufh', 'plumber', Object.keys(MFP.ufh)[0]),
      layer: ensureLayer('Сантехника')
    });
    ok(mfMigrate(e) && e.cfg.v === 2, 'a node of version 2');
    const A = JSON.parse(JSON.stringify(e.cfg)),
      B = JSON.parse(JSON.stringify(e.cfg));
    const free = c => {
      const out = [];
      for (const pt of c.parts)
        for (const q of mpPorts(pt)) if (!q.closed && !mpLinkOf(c, { part: pt.id, port: q.id })) out.push({ part: pt.id, port: q.id, thr: q.thr });
      return out;
    };
    // ids of new parts are random: the two runs are compared with the ids replaced by their order
    const norm = c => {
      const ids = new Map();
      const id = x => {
        if (!ids.has(x)) ids.set(x, 'P' + ids.size);
        return ids.get(x);
      };
      return JSON.stringify({
        parts: c.parts.map(p => ({ ...p, id: id(p.id) })),
        links: c.links.map(l => [id(l.a.part), l.a.port, id(l.b.part), l.b.port])
      });
    };
    const steps = [
      (c, mp) => {
        const l = c.links[3];
        return mp ? mpDisconnect(c, l.a) : asmDisconnect(c, l.a);
      },
      (c, mp) => {
        const f = free(c).find(x => x.thr) || free(c)[0];
        return mp ? mpInsertAt(c, 'ball', f, 0, {}) : asmInsertAt(MP_KIT, c, 'ball', f, 0, {});
      },
      (c, mp) => (mp ? mpMove(c, [c.parts[2].id], [0, 0, -80]) : asmMove(MP_KIT, c, [c.parts[2].id], [0, 0, -80])),
      (c, mp) =>
        mp ? mpRotate(c, [c.parts[3].id, c.parts[4].id], [0, 1, 0], 90) : asmRotate(MP_KIT, c, [c.parts[3].id, c.parts[4].id], [0, 1, 0], 90),
      (c, mp) => (mp ? mpMirror(c, []) : asmMirror(MP_KIT, c, [])),
      (c, mp) => (mp ? mpCopy(c, [c.parts[0].id, c.parts[1].id], [300, 0, 0]) : asmCopy(MP_KIT, c, [c.parts[0].id, c.parts[1].id], [300, 0, 0])).length,
      (c, mp) => {
        const f = free(c);
        const a = f[0],
          b = f.find(x => x.part !== a.part);
        const r = mp ? mpConnect(c, a, b) : asmConnect(MP_KIT, c, a, b);
        return [r.ok, r.msgs];
      },
      (c, mp) => {
        const l = c.links[0];
        return mp ? mpDisconnect(c, l.a) : asmDisconnect(c, l.a);
      },
      (c, mp) => {
        const f = free(c);
        const pa = mpPortPos(c, f[0]),
          pb = mpPortPos(c, f[1]);
        const pts = [pa, [pa[0], pa[1] + 40, pa[2]], [pb[0], pa[1] + 40, pb[2]], pb];
        return (mp ? mpAddPipe(c, pts, 'hvs', 16, f[0], f[1]) : asmAddPipe(MP_KIT, c, pts, 'hvs', 16, f[0], f[1])).k;
      },
      (c, mp) => (mp ? mpDelete(c, [c.parts[5].id]) : asmDelete(c, [c.parts[5].id])),
      (c, mp) => (mp ? mpFixLinks(c) : asmFixLinks(MP_KIT, c)),
      (c, mp) => (mp ? mpGroup(c, c.parts[0].id) : asmGroup(c, c.parts[0].id)).length
    ];
    steps.forEach((f, i) => {
      const ra = JSON.stringify(f(A, true)),
        rb = JSON.stringify(f(B, false));
      ok(ra === rb || /"p[a-z0-9]+"/.test(String(ra)), `step ${i}: the same result (${String(ra).slice(0, 80)} / ${String(rb).slice(0, 80)})`);
      ok(norm(A) === norm(B), `step ${i}: the same configuration by the old name and by the core`);
    });
    // --- 3. the operations keep the invariant of the node: a link lives while its ports meet
    for (const l of A.links) {
      const pa = mpPortPos(A, l.a),
        pb = mpPortPos(A, l.b);
      ok(pa && pb && Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]) <= 2, 'a link holds only while its ports meet');
    }
    // --- 4. the checks and the intersections of the node go through the core: the thread rule is in the registry of the joints
    const jr = asmJoints();
    ok(jr.some(r => r.a === 'thr' && r.b === 'thr') && jr.some(r => r.a === 'pipe' && r.b === 'pipe'), 'the joint rules of the node are registered');
    const e2 = addEnt({ type: 'fix', kind: 'manifold', p: pl.p, rot: pl.rot, host: pl.host, z: 0, cfg: mfTemplateCfg('water', 'plumber'), layer: 'Сантехника' });
    mfMigrate(e2);
    const base = mpChecks(e2).length;
    const c2 = e2.cfg;
    const le = asmLinkEnds(MP_KIT, c2).find(x => x.qa.thr && x.qa.thr === x.qb.thr && x.pa.k === 'ball');
    ok(le, 'a threaded joint of a valve');
    const np = le.pa;
    np.prm.dn = np.prm.dn === '1″' ? '1/2″' : '1″';
    const bad = mpChecks(e2).filter(x => /Не совпадает резьба в соединении/.test(x.msg));
    ok(bad.length >= 1 && bad.every(x => /: (1″|1\/2″|3\/4″) и (1″|1\/2″|3\/4″)$/.test(x.msg)), 'a thread that does not match is reported with the two threads: ' + JSON.stringify(bad));
    ok(mpChecks(e2).length >= base, 'the other remarks stay');
    ok(Array.isArray(mpClash(e2)), 'the intersections of the node');
    // the box check of the core: two boxes of parts that are not joined intersect, joined ones do not count
    const bx = [
      { a: 'p1|x', mn: [0, 0, 0], mx: [50, 50, 50], n: 'А' },
      { a: 'p2|x', mn: [30, 0, 0], mx: [80, 50, 50], n: 'Б' },
      { a: 'p3|x', mn: [200, 0, 0], mx: [250, 50, 50], n: 'В' }
    ];
    const cl = asmClashBoxes(bx, []);
    ok(cl.length === 1 && cl[0].a === 'p1|x' && cl[0].b === 'p2|x' && /≈20 мм/.test(cl[0].msg), 'two boxes that go into each other: ' + JSON.stringify(cl));
    ok(asmClashBoxes(bx, [{ a: { part: 'p1', port: 'a' }, b: { part: 'p2', port: 'a' } }]).length === 0, 'joined parts do not count');
    ok(asmClashBoxes(bx, [], { skip: b => b.a === 'p2|x' }).length === 0, 'a skipped box');
    // --- 5. the core does not know the kinds: a kit of two-port sticks works with the same operations
    const kit = {
      ports: pt => [
        { id: 'a', p: pt.p, d: pt.r[0].map(v => -v) },
        { id: 'b', p: [0, 1, 2].map(i => pt.p[i] + pt.r[0][i] * pt.prm.len), d: pt.r[0] }
      ],
      make: (kind, o) => ({ id: asmId(), k: kind, p: (o.p || [0, 0, 0]).slice(), r: o.r || asmFrame([1, 0, 0]), prm: { sys: o.sys || 'x', len: 100, ...(o.prm || {}) } })
    };
    const c = { parts: [], links: [] };
    const s1 = asmInsertFree(kit, c, 'stick', [0, 0, 0], asmFrame([0, 1, 0]), { len: 200 });
    const s2 = asmInsertAt(kit, c, 'stick', { part: s1.id, port: 'b' }, 0, { len: 300 });
    ok(s2 && c.links.length === 1, 'a part of another kit is inserted at a port');
    const b2 = asmPortPos(kit, c, { part: s2.id, port: 'b' });
    ok(Math.abs(b2[1] - 500) < 0.01 && Math.abs(b2[0]) < 0.01, 'the inserted part goes on along the port: ' + b2);
    ok(asmMove(kit, c, [s2.id], [0, 50, 0]).length === 1 && c.links.length === 0, 'a move tears the link, with a message');
    // the carried parts move together with the part that is joined
    const s3 = asmInsertAt(kit, c, 'stick', { part: s2.id, port: 'b' }, 0, { len: 100 });
    const r = asmConnect(kit, c, { part: s2.id, port: 'a' }, { part: s1.id, port: 'b' }, [s3.id]);
    ok(r.ok && r.msgs.length === 0 && c.links.length === 2, 'a tail carried with the joined part keeps its link: ' + JSON.stringify(r));
    ok(asmTail(c, { part: s1.id, port: 'b' }).length === 2 && asmMate(c, { part: s1.id, port: 'b' }).part === s2.id, 'the tail of a port');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
