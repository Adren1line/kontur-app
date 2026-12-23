// The water by a sketch (assembly/asm-route-press.js) on 40 crooked sketches of the scene of a bathroom and a kitchen (tests/wa1-scene.js; a fixed seed, the vertices shaken by up to 150 mm,
// both series, single lines and pairs): not less than 90 % of the branches are assembled, the ends stand in their ports (≤ 1 mm), the joints meet, no intersections, no errors of the assembly.
// @timeout 600
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 300));
    const scene = require('./wa1-scene.js');
    let seed = 20261223;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const sh = (p, m = 150) => p.map((v, k) => v + (rnd() - 0.5) * 2 * (k === 2 ? m / 3 : m));
    const tot = { all: 0, ok: 0, why: {}, ms: 0, far: 0 };
    for (const sk of ['teceflex', 'ppr']) {
      const I = scene({ S, P, addEnt, FIXK, defaultWallTypes, mfDefault, changed }, sk === 'ppr' ? 'ppr' : 'pex');
      documentState.docVer++;
      const C = asmSys(sk),
        H = asmSys(sk + '-gvs');
      for (let n = 0; n < 20; n++) {
        S.ents = S.ents.filter(e => e.type !== 'asm');
        S.x.mepSk = {};
        documentState.docVer++;
        const pair = n % 2 === 1,
          hot = !pair && n % 4 === 2;
        const Y = hot ? H : C,
          ps = [...skPorts(Y).values()];
        const at = (e, no) => {
          const q = ps.find(v => v.ent === e && (!no || v.n.includes(no)));
          return { p: q.seat, at: { ent: q.ent, port: q.port } };
        };
        const a = skOf(Y.id, true);
        const m = at(I.mf, 'вых. ' + (1 + Math.floor(rnd() * 4))),
          b = at(I.basin),
          k = at(I.sink),
          z = 20 + rnd() * 30;
        const lay = pts => skAddLine(a, pts).forEach(id => pair && (a.edges.find(e => e.id === id).pair = 1));
        const y = 900 + rnd() * 900;
        // the trunk: the manifold → the floor → the washbasin
        lay([
          m,
          { p: sh([m.p[0], m.p[1] + 60, z], 60) },
          { p: sh([m.p[0], y, z]) },
          { p: sh([b.p[0], y, z]) },
          { p: sh([b.p[0], 2850, z], 60) },
          b
        ]);
        // the kitchen: from the middle of the second segment of the trunk
        const e = a.edges[1 + Math.floor(rnd() * 2)],
          N = id => a.nodes.find(q => q.id === id).p,
          t = 0.3 + rnd() * 0.4,
          j = [0, 1, 2].map(i => N(e.a)[i] + (N(e.b)[i] - N(e.a)[i]) * t);
        lay([{ p: j, edge: e.id }, { p: sh([2450, j[1], z]) }, { p: sh([2560, 1425 + (hot ? 150 : 0), z], 60) }, k]);
        // the toilet: a single line of the cold water
        if (!hot && n % 3) {
          const w = at(I.wc);
          const l = a.edges[1];
          skAddLine(a, [
            { p: [0, 1, 2].map(i => (N(l.a)[i] + N(l.b)[i]) / 2), edge: l.id },
            { p: sh([600, y - 200, z]) },
            { p: sh([600, 2800, z]) },
            { p: sh([600, 2843, 940], 50) },
            w
          ]);
        }
        changed();
        const t0 = Date.now();
        const r = skBuild(Y.id);
        tot.ms = Math.max(tot.ms, Date.now() - t0);
        ok(!r.err, 'built: ' + r.err);
        for (const id of pair ? [C.id, H.id] : [Y.id]) {
          const B = skOf(id).built;
          tot.all += B.sum.all;
          tot.ok += B.sum.ok;
          tot.far += B.notes.filter(q => q.code === 'far').length;
          for (const p of B.probs.filter(q => q.msg)) tot.why[n + ' ' + id + ': ' + p.msg] = 1;
          const A = B.asm != null ? byId(B.asm) : null;
          ok(B.sum.ok === B.sum.all || B.probs.length, 'a line that is not assembled has its reason');
          if (!A) continue;
          const tag = `${sk} ${n} ${id}: `;
          for (const d of asmDocks(A)) ok(d.gap <= 1, tag + 'the end is out of its port by ' + d.gap);
          const kit = Y.kit;
          for (const l of A.links) {
            const [p, q] = [l.a, l.b].map(x => kit.ports(asmPart(A, x.part)).find(v => v.id === x.port));
            ok(Math.hypot(...p.p.map((v, i) => v - q.p[i])) <= 1, tag + 'the joint is open: ' + JSON.stringify(l));
          }
          ok(!asmClash(A).length, tag + 'the assembly goes into itself: ' + JSON.stringify(asmClash(A)[0]));
          ok(!asmClashOthers(A).length, tag + 'the assembly goes into another one: ' + JSON.stringify(asmClashOthers(A)[0]));
          const bad = asmChecks(A).filter(c => c.sev !== 'info');
          ok(!bad.length, tag + bad.map(c => c.msg).join('; '));
        }
      }
    }
    console.log(`branches ${tot.ok} of ${tot.all}, moved farther than 150 mm: ${tot.far}, the longest assembly ${tot.ms} ms`);
    console.log(Object.keys(tot.why).join('\n'));
    ok(tot.ok / tot.all >= 0.9, 'assembled branches: ' + tot.ok + ' of ' + tot.all);
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
  process.exit();
})();
