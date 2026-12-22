// @timeout 600
// da1 (the owner, 2026-12-22, «примени её в моей программе и анимируй»): the opening animation of the doors. The door is built once; a frame of
// the motion (open-anim.js oaMatrix by the moves of buildDoor3) is the door built at the same angle — every vertex within 0.01 mm: the leaf with its
// hardware, the links of the scissor of the concealed hinge, the magnetic tongue, the bars and the joint of the closer; card, barrel, butterfly and
// concealed hinges, one and two leaves, both hands and sides, the door built closed and built open. The groups do not split the meshes (runs).
// The time: 90° in 1 s, slow at the end. The document and the undo are not touched.
setTimeout(() => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    const ROOT = path.join(__dirname, '..', '..');
    const built = require(path.join(ROOT, 'tools', 'models.js')).buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    for (const m of built.models)
      if (/^(doorhinge|doorlock|doorcyl)$/.test((built.recs.find(r => r.id === m.id) || {}).type)) libModelInject(m.id, kmbDecode(ab(m.rawBuf)));
    S.ents.length = 0;
    documentState.docVer++;
    const w = addEnt({ type: 'wall', a: P(1000, 500), b: P(7000, 2500), th: 120, h: 2700, z: 100, wt: S.curWt, layer: 'Стены' });
    // the cells of the level of detail depend on the place: one cell keeps the order of the triangles comparable
    lodCells = p => [p];
    const build = (d, a) => {
      let ms = null, moves = null;
      const _mg = meshGroup, _at = oa3Attach, was = d.cfg.open;
      meshGroup = m => ((ms = m), { userData: {}, children: [] });
      oa3Attach = (e, g, m) => ((moves = m), g);
      d.cfg.open = a;
      try {
        buildDoor3(d);
      } finally {
        meshGroup = _mg;
        oa3Attach = _at;
        d.cfg.open = was;
      }
      return { ms, moves };
    };
    // the positions of the door by its moving groups
    const byGrp = (ms, mats) => ms.map(m => {
      const p = Array.from(m.pos);
      for (const [g, t, n] of m.runs || []) {
        const M = mats && mats.get(g);
        if (!M) {
          ok(!g || !mats, 'no motion of the group ' + g);
          continue;
        }
        for (let i = t * 9; i < (t + n) * 9; i += 3) {
          const v = oaPt(M, [p[i], p[i + 1], p[i + 2]]);
          p[i] = v[0];
          p[i + 1] = v[1];
          p[i + 2] = v[2];
        }
      }
      return p;
    });
    const mats = (moves, u) => {
      const r = new Map(moves.map(m => [m.gid, oaMatrix(m, u)]));
      for (const q of oaSubs(moves)) r.set(q.grp, oaMatrix(q.mv, u));
      return r;
    };
    let worst = 0, cases = 0;
    const same = (name, A, B) => {
      ok(A.length === B.length, name + ': the meshes ' + A.length + ' / ' + B.length);
      A.forEach((p, k) => {
        ok(p.length === B[k].length, name + ': mesh ' + k + ' ' + p.length + ' / ' + B[k].length);
        for (let i = 0; i < p.length; i++) {
          const d = Math.abs(p[i] - B[k][i]);
          if (d > worst) worst = d;
          if (d >= 0.01) throw new Error(name + ': mesh ' + k + ' is off by ' + d.toFixed(4));
        }
      });
    };
    const variants = {
      hidden: c => applyDoorMode(c, 'hidden'),
      'hidden, from the other side': c => (applyDoorMode(c, 'hidden'), (c.flushSide = 'opposite')),
      card: c => ((c.hinges.type = 'card'), (c.closer.type = 'arm')),
      butterfly: c => ((c.hinges.type = 'butterfly'), (c.lock.type = 'cyl')),
      barrel: c => (c.hinges.type = 'barrel'),
      entry: c => applyDoorMode(c, 'entry'),
      double: c => (applyDoorMode(c, 'hidden'), (c.leaf.count = 2), (c.closer.type = 'arm')),
      'double, card': c => (c.leaf.count = 2)
    };
    const seen = new Set();
    let t = 700;
    for (const [name, f] of Object.entries(variants))
      for (const [flip, hand] of name === 'double' || name === 'hidden' ? [[0, 0], [0, 1], [1, 0]] : [[0, 0]]) {
        const c = defDoorCfg();
        f(c);
        const d = addEnt({ type: 'door', host: w.id, t: 3000, w: c.leaf.count === 2 ? 1400 : 900, h: 2100, cfg: c, flip: !!flip, hand: !!hand, layer: 'Двери' });
        const shut = build(d, 0), wide = build(d, 110);
        ok(shut.moves.length === c.leaf.count && shut.moves.every(m => m.ref === 0), name + ': a move for every leaf');
        ok(wide.moves.every(m => m.ref === 1), name + ': built open — at its end');
        for (const m of shut.ms) for (const r of m.runs || []) seen.add(r[0].replace(/^d\d/, ''));
        ok(shut.ms.every(m => !m.grp), name + ': no mesh of its own for a group');
        for (const a of [0, 0.5, 13, 47.3, 90]) {
          same(name + ' ' + a + '° (closed)', byGrp(shut.ms, mats(shut.moves, a / 90)), byGrp(build(d, a).ms));
          cases++;
        }
        for (const a of [0, 31, 104, 110]) {
          same(name + ' ' + a + '° (open 110)', byGrp(wide.ms, mats(wide.moves, a / 110)), byGrp(build(d, a).ms));
          cases++;
        }
        S.ents.pop();
      }
    ok(['', 'k0', 'k1', 't0', 'c0', 'c1', 'c2'].every(k => seen.has(k)), 'the parts with a motion of their own: ' + [...seen]);
    // the time law
    const mv = (() => {
      const c = defDoorCfg();
      const d = addEnt({ type: 'door', host: w.id, t: 3000, w: 900, h: 2100, cfg: c, layer: 'Двери' });
      return build(d, 0).moves[0];
    })();
    const st = oaState();
    st.setMs('d0', mv.ms);
    st.set('d0', 1, 0);
    ok(mv.ms === 1000 && st.busy(990) && !st.busy(1001) && st.eased('d0', 1000) === 1, '90° in a second');
    ok(st.eased('d0', 500) === 0.5 && 1 - st.eased('d0', 900) < 0.021, 'slow at the end');
    // the document and the undo
    const doc = JSON.stringify(S.ents), un = documentState.undoS.length, ver = documentState.docVer;
    XT.door.action(S.ents[S.ents.length - 1], 'oatoggle');
    ok(JSON.stringify(S.ents) === doc && documentState.undoS.length === un && documentState.docVer === ver, 'only a show');
    ok(/data-xa="oatoggle"/.test(XT.door.panel(S.ents[S.ents.length - 1])), 'the button of the panel');
    S.ents.length = 0;
    documentState.docVer++;
    console.log('poses ' + cases + ', the largest difference ' + worst.toFixed(5) + ' mm');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 5).join(' | '));
  }
}, 300);
