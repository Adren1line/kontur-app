// «Открыть автотрассу в MEP» on three auto routes of the sewer POLO-KAL NG (plumbing/asm-sewer-mep.js: pkmFromAuto over sfitAsmParts): a toilet and a
// sink to a riser, the bathroom of the demo flat, the two levels of the demo house. After the opening the assembly has no open port at a joint of two of its
// parts, its parts do not intersect, the rows of pipes and fittings are those of the auto route, and the clamps of the auto route are fasteners of the
// assembly.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    const names = fn => {
      const m = new Map();
      fn((s_, k, init, f) => {
        const r = { q: 0, ids: [] };
        f(r);
        m.set(init.name, (m.get(init.name) || 0) + r.q);
      });
      return m;
    };
    const own = n => /POLO-KAL NG/.test(n) && !/ASV/.test(n);
    // the distance from the free port A of the assembly a (in its axes) to the port w of another element (in the level)
    const asmEndNear = (a, A, w) => {
      const p = asmW(a).pt(A.q.p);
      return Math.hypot(p[0] - w.p.x, p[1] - w.p.y, p[2] - (w.z || 0));
    };
    const open = (label, known = { lost: 0, ends: 0, clash: 0 }) => {
      const pipes = S.ents.filter(e => e.type === 'pipe' && e.gen === 'sewer' && e.sser === 'polokal');
      ok(pipes.length >= 2, label + ': the auto route is there: ' + pipes.length);
      // the auto route holds no piece of a pipe that is a socket alone (a run shorter than the socket: the fittings are joined directly)
      for (const e of pipes)
        for (const run of pipeModules(e).runs)
          for (const pc of run.pieces) ok(pc.L >= 5, label + ': no piece of a pipe shorter than 5 mm: ' + pc.L);
      const sp0 = new Map();
      for (const e of S.ents.filter(x => x.type === 'pipe' && x.gen === 'sewer'))
        for (const [n, q] of names(put => XT.pipe.spec(e, put))) sp0.set(n, (sp0.get(n) || 0) + q);
      const depth = documentState.undoS.length;
      MEPM.sysId = 'polokal';
      const st = mepmFromAuto();
      const as = S.ents.filter(e => e.type === 'asm' && e.view !== 'riser');
      ok(st && as.length === 1 && documentState.undoS.length === depth + 1, label + ': opened by one undo step');
      const a = as[0],
        Y = asmSys('polokal'),
        kit = Y.kit;
      const ch = asmChecks(a);
      // a joint that was not made: two free ports of two parts stand near one another (a free port alone is an end the auto route itself leaves free)
      const free = [];
      const freeK = new Set(
        asmPortsW(a)
          .filter(q => q.free)
          .map(q => q.part + ':' + q.id)
      );
      for (const pt of a.parts) for (const q of kit.ports(pt)) if (freeK.has(pt.id + ':' + q.id)) free.push({ pt, q });
      const lost = [];
      for (const A of free) {
        // every such pair is counted once
        const near = free
          .slice(free.indexOf(A) + 1)
          .find(B => B.pt !== A.pt && Math.hypot(A.q.p[0] - B.q.p[0], A.q.p[1] - B.q.p[1], A.q.p[2] - B.q.p[2]) < 150);
        if (near)
          lost.push(
            kit.name(a, A.pt) +
              '.' +
              A.q.id +
              ' ↔ ' +
              kit.name(a, near.pt) +
              '.' +
              near.q.id +
              ' ' +
              Math.round(Math.hypot(A.q.p[0] - near.q.p[0], A.q.p[1] - near.q.p[1], A.q.p[2] - near.q.p[2])) +
              ' мм'
          );
      }
      // an end that did not reach its port: a free port of the assembly within 150 mm of a sewer port of a fixture or of the riser nothing is docked to
      const taken = new Set(asmDocks(a).map(d => d.x.to.ent + ':' + d.x.to.port));
      const others = S.ents
        .filter(e => e.type === 'fix')
        .flatMap(e => entPorts(e).filter(w => w.s === 'k' && !taken.has(e.id + ':' + w.id)));
      const ends = free.filter(A => others.some(w => asmEndNear(a, A, w) < 150));
      const clash = ch.filter(c => /Пересечение/.test(c.msg)).map(c => c.msg);
      // no plug hangs on a stub: every plug of the assembly stands in a socket
      ok(!ch.some(c => /Заглушка.*открыт/.test(c.msg)), label + ': no plug with an open port');
      const sp1 = names(put => XT.asm.spec(a, put));
      const want = [...sp0].filter(([n]) => own(n)).sort(),
        got = [...sp1].filter(([n]) => own(n)).sort();
      console.log(label, JSON.stringify(st), 'free', freeK.size, 'lost', lost.length, 'clash', clash.length);
      console.log(lost.join(' ; '), clash.join(' ; '));
      ok(lost.length === known.lost, label + ': no joint is left open: ' + lost.join(' ; '));
      ok(
        ends.length === (known.ends || 0),
        label + ': every end reached its port: ' + ends.map(A => kit.name(a, A.pt) + '.' + A.q.id).join(' ; ')
      );
      ok(clash.length === known.clash, label + ': the parts do not intersect: ' + clash.join(' ; '));
      ok(
        JSON.stringify(want) === JSON.stringify(got),
        label +
          ': the rows of the series are those of the auto route: only auto ' +
          JSON.stringify(want.filter(x => !got.some(y => y.join() === x.join()))) +
          ' only asm ' +
          JSON.stringify(got.filter(x => !want.some(y => y.join() === x.join())))
      );
      ok(
        asmSummary(a).fixes === [...sp0].filter(([n]) => /POLO-CLIP/.test(n)).reduce((s, x) => s + x[1], 0),
        label + ': the clamps of the auto route are fasteners of the assembly: ' + asmSummary(a).fixes
      );
      undo();
      ok(
        !S.ents.some(e => e.type === 'asm' && e.view !== 'riser') && asmVariantOf('k') === 'auto',
        label + ': undo brings the auto route back'
      );
    };
    // --- 1. a toilet and a sink to a riser
    S.ents.length = 0;
    if (S.x) delete S.x.asmVar;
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
    F('wcfloor', 900, 500, 0);
    F('sink', 1900, 100, Math.PI);
    F('riserK', 3300, 300, Math.PI, { sser: 'polokal' });
    documentState.docVer++;
    ok(!sewerGenerate().err, 'the auto route is laid');
    documentState.docVer++;
    open('wc + sink');
    // the demo projects keep the old series of their risers: the riser is switched to POLO-KAL NG and the auto route is laid again
    const relay = label => {
      for (const e of S.ents) if (e.type === 'fix' && e.kind === 'riserK') e.cfg.sser = 'polokal';
      documentState.docVer++;
      const g = sewerGenerate();
      ok(g && !g.err, label + ': the auto route is laid: ' + JSON.stringify(g && g.err));
      documentState.docVer++;
      // a line whose outlet is too low still ends on its tee: every end of a pipe of the auto route stands on a port or on another pipe
      for (const e of S.ents.filter(x => x.type === 'pipe' && x.gen === 'sewer'))
        ok(
          !sfitRows(e).some(r => /Заглушка/.test(r.name)),
          label + ': no line of the auto route ends free with a plug'
        );
    };
    // --- 2. the bathroom of the demo flat (the outlets in the floor are too low for the slope: the lines come to their tees with the slope left)
    sample('flat');
    relay('flat');
    open('flat');
    // --- 3. the demo house «modern», level 1
    sample('modern');
    relay('modern');
    open('modern');
    // --- 4. the demo house «modern», level 2 (the bathrooms)
    switchLevel(LV().list.find(l => l.id !== LV().cur).id, true);
    documentState.docVer++;
    relay('modern 2');
    // the wall-hung toilet 250 mm from the riser and the washbasin 140 mm from the line it joins: the route with the full legs is taken however much
    // longer (sewer-gen.js: sewHolds) — no open joint, no intersection, no tolerance; the tray in the floor (outlet −40) cannot run to the riser by
    // gravity and is not laid (its error is the generator's)
    open('modern 2');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
