// Collector node of version 2 (free assembly, p5): migration of a node of the old format (lines with chains) into parts and links. The 3D (mesh count and
// bounds), the external ports, the bill of materials, the power and the checks of the migrated node equal the old ones; every link joins ports that meet;
// the old and the new node answer the same functions (mfLay, mfClash, mfItems, FIXK.manifold.ports / spec / panel / info / plan / build, mfSvg).
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const w = S.ents.find(w => w.type === 'wall');
    const wi = wallInfo(w);
    const pl = placeOnWall(add(w.a, mul(wi.u, 900)), 'wall');
    const mk = cfg =>
      addEnt({ type: 'fix', kind: 'manifold', p: pl.p, rot: pl.rot, host: pl.host, z: 0, cfg, layer: ensureLayer('Сантехника') });
    const rows = e => mfItems(e).map(x => x.join(' × ')).sort();
    const portsKey = e =>
      portsOf(e)
        .map(q => [q.s, q.d, Math.round(q.x), Math.round(q.y), Math.round(q.z), q.n].join('|'))
        .sort();
    const bounds = e => {
      const mb = MB();
      FIXK.manifold.build(mb, e);
      let mn = [1e9, 1e9, 1e9],
        mx = [-1e9, -1e9, -1e9],
        tri = 0;
      // the translucent placeholder of a cabinet whose model is not loaded is not compared
      for (const m of mb.meshes()) {
        if (m.op < 1) continue;
        tri += m.pos.length / 9;
        for (let i = 0; i < m.pos.length; i += 3)
          for (let j = 0; j < 3; j++) {
            mn[j] = Math.min(mn[j], m.pos[i + j]);
            mx[j] = Math.max(mx[j], m.pos[i + j]);
          }
      }
      return { mn, mx, tri };
    };
    const cases = [];
    for (const t of ['water', 'heat', 'ufh'])
      for (const mode of ['plumber', 'owner']) for (const pr of Object.keys(MFP[t])) cases.push([t, mode, pr]);
    let n = 0;
    for (const [t, mode, pr] of cases) {
      const mkCfg = () => {
        const c = mfTemplateCfg(t, mode, pr);
        c.cab = t === 'water' ? 'none' : 'cab';
        return c;
      };
      const a = mk(mkCfg()),
        b = mk(mkCfg());
      const tag = `${t}/${mode}/${pr}`;
      ok(mfMigrate(b) === true && b.cfg.v === 2 && !b.cfg.lines, tag + ': migrated');
      ok(mfMigrate(b) === false, tag + ': idempotent');
      ok(rows(a).join('\n') === rows(b).join('\n'), tag + ': the bill of materials\n' + rows(a).join('\n') + '\n---\n' + rows(b).join('\n'));
      ok(portsKey(a).join('\n') === portsKey(b).join('\n'), tag + ': the external ports\n' + portsKey(a).slice(0, 4).join('\n') + '\n---\n' + portsKey(b).slice(0, 4).join('\n'));
      const A = bounds(a),
        B = bounds(b);
      ok(Math.abs(A.tri - B.tri) <= A.tri * 0.01, `${tag}: triangles ${A.tri} vs ${B.tri}`);
      for (let j = 0; j < 3; j++) ok(Math.abs(A.mn[j] - B.mn[j]) < 1 && Math.abs(A.mx[j] - B.mx[j]) < 1, `${tag}: bounds ${j}: ${A.mn[j]}..${A.mx[j]} vs ${B.mn[j]}..${B.mx[j]}`);
      ok(mfPower(a).W === mfPower(b).W, tag + ': power');
      // every link joins ports that meet
      for (const l of b.cfg.links) {
        const p1 = mpPortPos(b.cfg, l.a),
          p2 = mpPortPos(b.cfg, l.b);
        ok(p1 && p2 && Math.hypot(p1[0] - p2[0], p1[1] - p2[1], p1[2] - p2[2]) < 0.6, tag + ': link ' + JSON.stringify(l) + ' ' + p1 + ' / ' + p2);
      }
      // the checks of the project give the same warnings about the collector
      const ca = mfClash(a).length,
        cb = mfClash(b).length;
      ok(ca === cb, `${tag}: clashes ${ca} vs ${cb} ` + mfClash(b).map(x => x.msg).join(' // '));
      ok(FIXK.manifold.plan(b).length === FIXK.manifold.plan(a).length, tag + ': plan');
      ok(/<svg/.test(mfSvg(b)) && FIXK.manifold.panel(b).length > 2 && FIXK.manifold.info(b).length, tag + ': scheme, panel, info');
      n++;
    }
    // a node with a connection group, a splitter, a turn chain, a wall tank and pipes of the editor
    {
      const cfg = mfDefault('ufh', 'plumber');
      cfg.cab = 'cab';
      cfg.lines[0].y = 85;
      cfg.lines[1].y = 40;
      for (const L of cfg.lines) {
        L.inlet[0] = { id: 'g' + L.sys, k: 'tgrp', v: '77381002' };
        L.outs.length = 4;
      }
      cfg.lines[0].outs[1].sp = true;
      cfg.lines[0].outs[2].d = 20;
      cfg.lines[0].inlet.push(mfc('elbow', { dir: 'up' }), mfc('pipe', { len: 200 }), mfc('tee'));
      cfg.lines[1].inlet.push(mfc('tank', { vol: 12 }));
      cfg.lines[1].outs[0].chain.push(mfc('tvalve', { servo: true, gap: 12, rot: 90 }));
      const a = mk(JSON.parse(JSON.stringify(cfg))),
        b = mk(JSON.parse(JSON.stringify(cfg)));
      const ga = mfLay(a);
      const q = ga.conns.find(x => x.port);
      a.cfg.pipes = [{ sys: 'ot', d: 20, pts: [q.p, [q.p[0], q.p[1], q.p[2] - 150], [q.p[0] - 120, q.p[1], q.p[2] - 150]], ra: q.key }];
      b.cfg.pipes = JSON.parse(JSON.stringify(a.cfg.pipes));
      mfMigrate(b);
      ok(rows(a).join('\n') === rows(b).join('\n'), 'big node: the bill of materials\n' + rows(a).join('\n') + '\n---\n' + rows(b).join('\n'));
      ok(portsKey(a).join('\n') === portsKey(b).join('\n'), 'big node: ports\n' + portsKey(a).join('\n') + '\n---\n' + portsKey(b).join('\n'));
      const A = bounds(a),
        B = bounds(b);
      ok(Math.abs(A.tri - B.tri) <= A.tri * 0.01, `big node: triangles ${A.tri} vs ${B.tri}`);
      for (const l of b.cfg.links) {
        const p1 = mpPortPos(b.cfg, l.a),
          p2 = mpPortPos(b.cfg, l.b);
        ok(Math.hypot(p1[0] - p2[0], p1[1] - p2[1], p1[2] - p2[2]) < 0.6, 'big node: link ' + p1 + ' / ' + p2);
      }
      ok(b.cfg.parts.some(p => p.k === 'grp') && b.cfg.parts.some(p => p.k === 'cab') && b.cfg.parts.some(p => p.k === 'pipe' && !p.prm.as), 'big node: group, cabinet, pipe parts');
    }
    console.log('ALL OK', n);
  } catch (err) {
    console.log('FAIL', err.message.replace(/\n/g, ' ; '), (err.stack || '').split('\n')[1]);
  }
}, 0);
