// TASK mpf1 (the MEP mode hangs): the pieces of the incremental update, checked without a browser.
// 1. entPortsMany (routing/asset-ports.js) gives every element the same ports as entPorts one by one — the MEP mode reads the ports of the whole level
//    after each operation once (the hooks portHooks.ext are asked once, not once per element).
// 2. The 3D of an assembly is built part by part (asmPartMeshes, assembly/asm-type.js): two parts of one kind at different places and turns share one key
//    (one geometry), a mirrored part and a part of another length do not; the key of a fastener keeps its place (it is built in the axes of the assembly).
// 3. The signature of another level for its 3D (lvSig3, building/slabs/levels.js) does not depend on the objects (an undo gives new ones with the same
//    content), it changes with the content.
// 4. The clash check of a collector (mfClash) is remembered by the text of its record: a copy (an undo, a redo) takes the answer without building the node.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    // --- 1. the ports of all the elements at once
    sample('villa');
    sewerGenerate();
    changed();
    const ents = S.ents.filter(e => visible(e));
    const many = entPortsMany(ents);
    let n = 0;
    for (const e of ents) {
      const a = JSON.stringify(entPorts(e)),
        b = JSON.stringify(many.get(e));
      ok(a === b, 'the ports of ' + e.type + ' ' + e.id + ' are the same: ' + a + ' / ' + b);
      n += many.get(e).length;
    }
    ok(n > 10, 'the villa has ports to compare: ' + n);
    // --- 4. the clash of a collector remembered by its record
    const mf = S.ents.find(e => e.type === 'fix' && e.kind === 'manifold');
    ok(mf, 'the villa has a collector');
    const c1 = JSON.stringify(mfClash(mf));
    const size = mfClashMemo.size;
    const copy = JSON.parse(JSON.stringify(mf));
    ok(JSON.stringify(mfClash(copy)) === c1 && mfClashMemo.size === size, 'a copy of the record takes the remembered answer');
    // --- 2. the parts of an assembly by kinds
    S.ents.length = 0;
    documentState.docVer++;
    const Y = asmSys('polokal');
    const E45 = pkFind('elbow', mt => mt.dn.a === 50 && mt.ang === 45).id;
    const e = asmAdd('polokal', {
      name: 'проба',
      p: P(0, 0),
      z: 0,
      fill(a) {
        const r1 = asmLine(Y, a, [0, 0, 0], [1000, 0, 0], 50);
        const el = asmChain(Y, a, 'lib', { part: r1.ids[0], port: 'b' }, 0, { rec: E45 });
        asmChain(Y, a, 'lib', { part: el.part.id, port: 'b' }, 0, { rec: E45 });
      }
    });
    const els = e.parts.filter(p => p.k === 'lib');
    ok(els.length === 2, 'two elbows');
    const k0 = asmPartMeshes(Y, els[0], true).key,
      k1 = asmPartMeshes(Y, els[1], true).key;
    ok(k0 === k1, 'two elbows of one kind at different places share one key');
    const m0 = asmPartMeshes(Y, els[0], true).meshes;
    ok(m0 === asmPartMeshes(Y, els[1], true).meshes && m0.length > 0, 'and one set of meshes, built once');
    const mir = { ...els[0], r: [els[0].r[0], els[0].r[1], els[0].r[2].map(v => -v)] };
    ok(asmPartMeshes(Y, mir, true).key !== k0, 'a mirrored elbow has its own key (the winding of the model)');
    const run = e.parts.find(p => p.k === 'run');
    ok(
      asmPartMeshes(Y, { ...run, prm: { ...run.prm, len: run.prm.len - 40 } }, true).key !== asmPartMeshes(Y, run, true).key,
      'a pipe of another length has its own key'
    );
    ok(
      asmPartMeshes(Y, { ...run, p: [5, 0, 0] }, false).key !== asmPartMeshes(Y, run, false).key,
      'a part built in the axes of the assembly (a fastener) keeps its place in the key'
    );
    ok(Y.local(run) && Y.local(els[0]), 'the pipes and the fittings of POLO-KAL NG are local parts');
    const g = XT.asm.build3(e);
    ok(g && g.children.length === e.parts.length, 'the 3D of the assembly is a group of its parts: ' + (g && g.children.length));
    // --- 3. the signature of another level
    sample('house');
    const L = S.x.lv;
    const other = L.list.find(l => l.id !== L.cur);
    ok(other && L.ents[other.id].length > 10, 'the house has a second level');
    const s0 = lvSig3(L.ents[other.id]);
    // an undo gives the level a new array of new objects with the same content (restore of the undo step)
    L.ents[other.id] = JSON.parse(JSON.stringify(L.ents[other.id]));
    ok(lvSig3(L.ents[other.id]) === s0, 'the same content in new objects: the same signature');
    const w = L.ents[other.id].find(x => x.type === 'wall');
    w.h = (w.h || 2700) + 10;
    ok(lvSig3(L.ents[other.id]) !== s0, 'a changed wall: another signature');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
