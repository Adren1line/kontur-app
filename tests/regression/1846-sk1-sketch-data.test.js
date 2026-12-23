// The sketch of a route as data of the project (mep/mepm-sketch.js): kept in S.x.mepSk by the level and the system, in the file and in the undo; its operations — a line, a branch into a segment, a vertex moved,
// joined, deleted, a segment deleted, an end let go; the end follows its fixture; the copy of a level takes the sketch with its ends let go, a deleted level — its sketch; nothing of
// it in the elements, in the specification and in the checks.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    sample('flat');
    documentState.docVer++;
    MEPM.sysId = 'polokal';
    const Y = asmSys('polokal');
    changed();
    const spec = () => JSON.stringify(specRowsPriced().rows || specRowsPriced());
    const n0 = S.ents.length,
      s0 = spec();
    const port = [...skPorts(Y).values()].find(x => byId(x.ent).kind === 'shower');
    pushUndo();
    const sk = skOf('polokal', true);
    skAddLine(sk, [
      { p: port.seat, at: { ent: port.ent, port: port.port } },
      { p: [450, 6900, 60] },
      { p: [1500, 6900, 40] }
    ]);
    changed();
    ok(
      S.x.mepSk && Object.keys(S.x.mepSk).length === 1 && sk.nodes.length === 3 && sk.edges.length === 2,
      'the sketch by the level and the system'
    );
    const s1 = spec();
    let di = 0;
    while (s1[di] === s0[di] && di < s1.length) di++;
    ok(
      S.ents.length === n0 && s1 === s0,
      'no element, no row of the specification: ' + s0.slice(di - 60, di + 60) + ' | ' + s1.slice(di - 60, di + 60)
    );
    // a branch into a segment divides it
    const long = sk.edges[1].id;
    skAddLine(sk, [{ p: [1000, 6000, 60] }, { p: [1000, 6900, 50], edge: long }]);
    ok(sk.edges.length === 4 && sk.nodes.length === 5, 'the segment is divided by the branch');
    const mid = sk.nodes.find(n => n.p[0] === 1000 && n.p[1] === 6900).id;
    ok(skAt(sk, mid).length === 3, 'three segments at the junction');
    // the end follows the fixture
    const e = byId(port.ent),
      before = skP(sk.nodes[0], skPorts(Y)).slice();
    e.p = P(e.p.x + 200, e.p.y);
    documentState.docVer++;
    const after = skP(sk.nodes[0], skPorts(Y));
    ok(Math.abs(after[0] - before[0] - 200) < 1, 'the end goes with the fixture');
    ok(
      skDetach(sk, sk.nodes[0].id, skPorts(Y)) && !sk.nodes[0].at && Math.abs(sk.nodes[0].p[0] - after[0]) < 0.2,
      'let go it stays'
    );
    // the vertices
    const v = sk.nodes.find(n => n.p[0] === 450 && n.p[1] === 6900).id;
    skMove(sk, v, [470, 6850, 61.234], null);
    ok(skNode(sk, v).p.join() === '470,6850,61.2', 'moved, 0,1 mm');
    skDelNode(sk, v);
    ok(sk.edges.length === 3 && sk.nodes.length === 4, 'a vertex between two segments joins them');
    const tail = sk.nodes.find(n => n.p[0] === 1500).id;
    skMove(sk, tail, [1000, 6000, 60], null, sk.nodes.find(n => n.p[1] === 6000).id);
    ok(
      sk.nodes.length === 3 && sk.edges.length === 2,
      'a vertex put on another one is joined with it: ' + JSON.stringify(sk)
    );
    skDelEdge(sk, sk.edges[0].id);
    ok(sk.edges.length === 1 && sk.nodes.length === 2, 'a segment deleted with the vertex nothing holds');
    // the file and the undo
    const js = JSON.stringify(S.x.mepSk);
    ok(JSON.stringify(JSON.parse(JSON.stringify(S)).x.mepSk) === js, 'in the file');
    undo();
    ok(!skHas(skOf('polokal')), 'undo takes the sketch back');
    redo();
    ok(JSON.stringify(S.x.mepSk) === js, 'redo returns it');
    // the levels
    const cur = S.x.lv.cur;
    const s2 = skOf('polokal');
    s2.nodes[0].at = { ent: port.ent, port: port.port };
    const lv = addLevel({ copyFrom: cur });
    const c = S.x.mepSk[String(lv.id)];
    ok(
      c && c.polokal.edges.length === 1 && c.polokal.nodes.every(n => !n.at) && !c.polokal.built,
      'the copy of a level takes the sketch, its ends are let go: ' + JSON.stringify([lv.id, cur, S.x.mepSk])
    );
    ok(S.x.mepSk[String(cur)].polokal.nodes[0].at, 'the sketch of the source keeps its end');
    switchLevel(cur, true);
    ok(S.x.mepSk[String(lv.id)] && skHas(skOf('polokal')), 'a switch of the level keeps both');
    window.confirm = () => true;
    delLevel(lv.id);
    ok(!S.x.mepSk[String(lv.id)], 'a deleted level — its sketch');
    // a system without a description of its series says so
    MEPM.sysId = 'polokal';
    ok(/нарисуйте линию/.test(skSolve('polokal-none').err) && !asmSys('polokal-none'), 'no sketch — said');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
  process.exit();
}, 0);
