// Collector node of version 2, readers that used to know only the old format (BUGS-A 1, 4, 11 and the small ones): the cabinet and the TECE connection group of a
// node of either format (the service hatch of a concealed node with a cabinet part, the group check), the templates of heating and underfloor heating give a
// node without remarks (one reason — one remark), the frames of the migrated outlet chains are real frames (rotate and mirror work), the port under a pipe end is
// chosen by the height when the ports coincide in the plan (the specification does not depend on the order of the ports), the installation takes its mount by the wall.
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
    const msgs = e => validate().filter(i => i.id === e.id).map(i => i.msg);
    const det = r =>
      r[0][0] * (r[1][1] * r[2][2] - r[1][2] * r[2][1]) -
      r[0][1] * (r[1][0] * r[2][2] - r[1][2] * r[2][0]) +
      r[0][2] * (r[1][0] * r[2][1] - r[1][1] * r[2][0]);
    // 7. the numbers of the typed text: the comma is the decimal point, several numbers go through a space or «;»
    const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    ok(eq(mfeParseNums('10,5'), [10.5]), '10,5 is one number: ' + JSON.stringify(mfeParseNums('10,5')));
    ok(eq(mfeParseNums('10,5;0;0'), [10.5, 0, 0]), '10,5;0;0');
    ok(eq(mfeParseNums('1 2 3'), [1, 2, 3]) && eq(mfeParseNums('-50'), [-50]) && eq(mfeParseNums('12.5'), [12.5]), 'space, minus, point');
    ok(eq(mfeParseNums(' 100 ; 20,5 '), [100, 20.5]) && eq(mfeParseNums('abc'), []), 'blanks and garbage');
    // 1. the cabinet and the group of a node of the parts, read as of the old format
    const old = mk(mfDefault('heat', 'plumber'));
    ok(mfCabOf(old) && mfCabOf(old).art === null, 'old node: the cabinet is c.cab');
    ok(mfInletGroups(old).length === 0, 'old node without a group');
    mfMigrate(old);
    const cab = old.cfg.parts.find(p => p.k === 'cab');
    ok(cab && mfCabOf(old) && mfCabOf(old).art === cab.prm.art, 'migrated node: the cabinet is the part ' + JSON.stringify(mfCabOf(old)));
    ok(XT.fix.hasCabinet(old), 'the hook of the fixture knows the cabinet');
    old.cfg.parts = old.cfg.parts.filter(p => p.k !== 'cab');
    ok(!mfCabOf(old) && !XT.fix.hasCabinet(old), 'no cabinet part — no cabinet');
    // a group joined to a bar of another thread: the group check of the old node works for the parts too
    const g = mk({ v: 2, type: 'water', ctrl: { k: 'none' }, z: 900, dy: 90, parts: [], links: [] });
    mpDo(g, c => {
      const bar = mpNew('bar', { sys: 'hvs', p: [0, 90, 400], prm: { dn: '3/4″' } });
      c.parts.push(bar);
      const grp = mpInsertAt(c, 'grp', { part: bar.id, port: 'S' }, 0, {});
      ok(grp, 'a group is inserted');
    });
    const gr = mfInletGroups(g);
    ok(gr.length === 1 && gr[0].dn === '3/4″', 'the group knows the bar it feeds: ' + JSON.stringify(gr));
    ok(msgs(g).some(m => /Группа подключения TECE рассчитана на коллектор 1″/.test(m)), 'the group check works for the parts: ' + msgs(g).join(' | '));
    // the hatch: a node concealed in a box needs a hatch without a cabinet and does not with it (the node of the parts, as the old one)
    const hx = mk(mfDefault('heat', 'plumber'));
    mfMigrate(hx);
    const box = { id: 9999, type: 'gbody', layer: ensureLayer('Сантехника'), pts: [-5e4, 5e4].flatMap(a => [-5e4, 5e4].map(b => ({ x: a, y: b }))) };
    box.pts = [
      { x: hx.p.x - 600, y: hx.p.y - 600 },
      { x: hx.p.x + 600, y: hx.p.y - 600 },
      { x: hx.p.x + 600, y: hx.p.y + 600 },
      { x: hx.p.x - 600, y: hx.p.y + 600 }
    ];
    S.ents.push(box);
    const hatch = () => {
      const m = [];
      hatchIssues((el, lvl, msg) => el === hx && m.push(msg));
      return m.filter(x => /без шкафа/.test(x));
    };
    ok(mfCabOf(hx) && !hatch().length, 'a concealed node with a cabinet part needs no hatch: ' + hatch().join('|'));
    hx.cfg.parts = hx.cfg.parts.filter(p => p.k !== 'cab');
    ok(hatch().length === 1, 'a concealed node without a cabinet needs a hatch');
    S.ents.splice(S.ents.indexOf(box), 1);
    // 4. the templates give a node without remarks about the cabinet (the fit, the wall, the parts outside the cabinet)
    for (const [type, mode] of [
      ['heat', 'plumber'],
      ['heat', 'owner'],
      ['ufh', 'plumber'],
      ['ufh', 'owner'],
      ['water', 'plumber']
    ]) {
      const e = mk({ v: 2, type, ctrl: { k: 'none' }, z: 900, dy: 90, parts: [], links: [] });
      mpApplyTemplate(e, type, mode, null, false);
      const ms = [...mpChecks(e).map(x => x.msg), ...mfClash(e).map(x => x.msg)];
      ok(!ms.length, `template ${type}/${mode}: no remarks of the node: ` + ms.join(' | '));
      const proj = msgs(e).filter(m => /шкаф|заход|выход/i.test(m));
      ok(!proj.length, `template ${type}/${mode}: no remarks in the project: ` + proj.join(' | '));
    }
    // one reason — one remark: a node pushed out of the cabinet gives a single message
    const e5 = mk({ v: 2, type: 'ufh', ctrl: { k: 'none' }, z: 900, dy: 90, parts: [], links: [] });
    mpApplyTemplate(e5, 'ufh', 'plumber', null, false);
    mpDo(e5, c => {
      for (const p of c.parts) if (p.k !== 'cab') p.p = [p.p[0] + 400, p.p[1], p.p[2]];
    });
    const out = mpChecks(e5).filter(x => /за шкаф/.test(x.msg));
    ok(out.length === 1 && /\(\d+\)/.test(out[0].msg), 'the parts outside the cabinet: one remark: ' + JSON.stringify(out));
    // 11. the migrated parts have real frames: rotate and mirror work
    for (const [t, m] of [
      ['water', 'plumber'],
      ['water', 'owner'],
      ['heat', 'plumber'],
      ['ufh', 'plumber']
    ]) {
      const e = mk(mfDefault(t, m));
      mfMigrate(e);
      const flat = e.cfg.parts.filter(p => Math.abs(det(p.r)) < 0.5);
      ok(!flat.length, `${t}/${m}: no flat frames: ` + flat.map(p => p.k + JSON.stringify(p.r)).join(' '));
      const ball = e.cfg.parts.find(p => p.k === 'ball' || p.k === 'ballbf' || p.k === 'flag');
      const before = JSON.stringify(ball.r);
      mpDo(e, c => mpRotate(c, [ball.id], [0, 0, 1], 90, ball.p));
      ok(JSON.stringify(e.cfg.parts.find(p => p.id === ball.id).r) !== before, 'the part rotates');
    }
    // a project saved with flat frames is repaired when it is read
    const bad = mk(mfDefault('water', 'plumber'));
    mfMigrate(bad);
    const bp = bad.cfg.parts.find(p => p.k === 'ball');
    bp.r = [bp.r[0], [0, 1, 0], [0, 1, 0]];
    xMigrate();
    ok(Math.abs(det(bad.cfg.parts.find(p => p.id === bp.id).r)) > 0.5, 'a flat frame of a saved node is repaired on load');
    // the port under a pipe end: at the same place in the plan the nearest in height wins, whatever the order of the ports
    for (const x of S.ents.filter(x => x.kind === 'manifold')) S.ents.splice(S.ents.indexOf(x), 1);
    const mf = mk(mfDefault('water', 'plumber'));
    mfMigrate(mf);
    const ball = mf.cfg.parts.filter(p => p.k === 'ball')[3];
    mpDo(mf, c => {
      c.parts = c.parts.filter(p => p.id !== ball.id);
      c.links = c.links.filter(l => l.a.part !== ball.id && l.b.part !== ball.id);
    });
    const ps = portsOf(mf);
    const groups = new Map();
    for (const q of ps) {
      const k = Math.round(q.p.x) + '|' + Math.round(q.p.y);
      groups.set(k, (groups.get(k) || []).concat(q));
    }
    const col = [...groups.values()].find(g => new Set(g.map(q => Math.round(q.z))).size >= 3);
    ok(col, 'a column of ports at one place of the plan');
    for (const q of col) {
      const r = portAt({ x: q.p.x, y: q.p.y, z: q.z }, 30);
      ok(r && r.fix === mf && Math.abs(r.z - q.z) < 1, 'portAt: the port at the height of the point ' + Math.round(q.z) + ' → ' + (r && Math.round(r.z)));
    }
    // the installation: a new one takes its mount by the wall (no remark in a solid wall)
    ok(FIXK.wcinst.cfg().mount === 'auto', 'the default mount of an installation is by the wall');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.message.replace(/\n/g, ' ; '), (err.stack || '').split('\n')[1]);
  }
}, 0);
