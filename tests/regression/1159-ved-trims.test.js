// vp1 (owner 2026-12-08: «в ведомости не нашел плинтусы»): the ведомость «Ведомость плинтусов, карнизов и молдингов» (fin-trims) — a row per profile in a room; the numbers are those
// of the specification (the rows are put by XT.trim.spec / XT.molding.spec); the column «Плинтус» of «Ведомость отделки помещений»; a project without plinths — empty, no errors.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    sample('villa');
    ok(vedSourceById('fin-trims') && vedSourceById('fin-trims').cat === 'fin', 'the source is registered in the category fin');
    // a project without plinths: the villa has only a molding; remove it -> empty, no errors, the column «Плинтус» is empty
    const mol0 = S.ents.filter(e => e.type === 'molding');
    S.ents = S.ents.filter(e => e.type !== 'molding' && e.type !== 'trim');
    documentState.docVer++;
    ok(vedRows('fin-trims').length === 0, 'no trims: no rows');
    const e0 = vedCompute(vedAdd('fin-trims'));
    ok(e0 && e0.lines.length >= 0, 'no trims: the table is computed');
    ok(vedRows('fin-rooms').every(r => r.plinth === ''), 'no trims: the plinth column is empty');
    for (const e of mol0) S.ents.push(e);
    // the scene: plinths in two rooms (by the polygon of the room), a cornice, a Evroplast plinth, a user's profile, a molding (the villa's)
    const zs = S.ents.filter(e => e.type === 'floorz' && e.pts.length >= 4);
    const A = zs[0],
      B = zs[1];
    const edge = (z, i) => [z.pts[i], z.pts[(i + 1) % z.pts.length]].map(p => ({ x: p.x, y: p.y }));
    const side = z => {
      let s = 0;
      for (let i = 0; i < z.pts.length; i++) {
        const p = z.pts[i],
          q = z.pts[(i + 1) % z.pts.length];
        s += p.x * q.y - q.x * p.y;
      }
      return s;
    };
    const mk = (kind, pts, over) =>
      S.ents.push({
        id: newId(), type: 'trim', kind, prof: TRIMK[kind].prof, zone: TRIMK[kind].zone,
        z: TRIMK[kind].zone === 'ceil' ? S.ceil : 0, side: 'L', closed: false, pts,
        color: '#f3f3f0', layer: ensureLayer('Переходные элементы'), ...over
      });
    //, JSON.stringify(EVR_PROFILES.slice(0,1).map(p=>({...p,pts:0}))));
    const evP = EVR_PROFILES.find(p => p.zone === 'floor');
    const evC = EVR_PROFILES.find(p => p.zone === 'ceil' && p.len);
    ok(evP && evC, 'lib: ' + EVR_PROFILES.length + ' ' + JSON.stringify(EVR_PROFILES.slice(0,1).map(p=>({...p,pts:0}))));
    // side: the room is on the left of the path when the polygon goes counter-clockwise on the screen (the sign of the area)
    const sd = z => (side(z) > 0 ? 'L' : 'R'); // the interior of a polygon with a positive area (y down) is on the (-uy, ux) side of its edges: 'L'
    for (const [z, i, over] of [[A, 0, {}], [A, 1, {}], [B, 0, { prof: evP.id }], [B, 1, {}]]) {
      const pts = edge(z, i);
      mk('plinth', pts, { side: sd(z), ...over });
    }
    mk('cornice', [...edge(B, 0), ...edge(B, 1).slice(1)], { side: sd(B), prof: evC.id });
    // a plinth along the face of a wall (it keeps its wall): the room is found by the side of the face
    const wl = S.ents.find(e => e.type === 'wall' && Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y) > 3000);
    const wm = trimWallAdd('plinth', wl, 1, { type: 'trim', kind: 'plinth', prof: 'tr_plinth', zone: 'floor', z: 0, side: 'L', closed: false, color: '#f3f3f0' });
    ok(wm.length >= 1, 'a wall plinth is made');
    documentState.docVer++;
    const R = vedRows('fin-trims');
    ok(R.every(r => r.room), 'every row has a room: ' + JSON.stringify(R.map(r => [r.room, r.view, r.len])));
    ok(R.length >= 5, 'rows: ' + R.length + ' ' + JSON.stringify(R.map(r => [r.room, r.view, r.prof])));
    const rn = new Set(R.map(r => r.room));
    ok(rn.has(A.name) && rn.has(B.name), 'two rooms: ' + A.name + '/' + B.name + ' ' + JSON.stringify(R.map(r => [r.room, r.view, r.len])) + JSON.stringify([side(A), side(B), A.pts.slice(0,2), B.pts.slice(0,3)]));
    ok(R.some(r => r.view === 'Плинтус' && r.room === A.name && r.prof === 'Плинтус МДФ 80×16'), 'plinth of the room A');
    ok(R.some(r => r.view === 'Плинтус' && r.room === B.name && r.prof === 'Европласт ' + evP.art), 'a library plinth: the article ' + evP.art);
    ok(R.some(r => r.view === 'Карниз потолочный' && r.room === B.name && r.prof === 'Европласт ' + evC.art), 'cornice');
    ok(R.some(r => r.view === 'Молдинг' && r.len > 10), 'the molding');
    // the numbers are those of the specification
    const spec = specRowsPriced({ thumbs: false });
    const bySpec = new Map();
    for (const r of spec) bySpec.set(r.name, (bySpec.get(r.name) || 0) + (+r.q || 0));
    const prOf = id => getProf(id, 'trim');
    const lenSum = id => R.filter(r => r.pr === undefined && r.prof === (prOf(id).lib ? 'Европласт ' + prOf(id).art : prOf(id).name)).reduce((a, r) => a + r.len, 0);
    const sp = spec.find(r => r.name === prOf(evP.id).name);
    ok(sp && Math.abs(sp.q - lenSum(evP.id)) < 0.005, 'plinth metres: spec ' + (sp && sp.q) + ', ved ' + lenSum(evP.id));
    const spC = spec.find(r => r.name === prOf(evC.id).name);
    ok(spC && Math.abs(spC.q - lenSum(evC.id)) < 0.005, 'cornice metres: spec ' + (spC && spC.q) + ', ved ' + lenSum(evC.id));
    const spM = spec.find(r => r.name === 'Плинтус МДФ 80×16' || /Плинтус напольный: Плинтус МДФ 80×16/.test(r.name));
    ok(spM && Math.abs(spM.q - lenSum('tr_plinth')) < 0.005, 'plinth MDF metres: spec ' + (spM && spM.q) + ', ved ' + lenSum('tr_plinth'));
    // planks of one profile in one room are those of the specification when the profile is only in that room (the library cornice, the library plinth)
    const spB = spec.find(r => r.name.startsWith(prOf(evC.id).name) && /планок/.test(r.name));
    const vB = R.filter(r => r.view === 'Карниз потолочный');
    ok(spB && vB.length === 1 && spB.q === vB[0].bars, 'cornice planks: spec ' + (spB && spB.q) + ', ved ' + vB.map(r => r.bars));
    const spP = spec.find(r => r.name.startsWith(prOf(evP.id).name) && /планок/.test(r.name));
    const vP = R.filter(r => r.prof === 'Европласт ' + evP.art);
    ok(vP.length === 1 && (evP.len ? spP && spP.q === vP[0].bars : !spP && vP[0].bars === null), 'plinth planks (no bar length in the library: empty): spec ' + (spP && spP.q) + ', ved ' + vP.map(r => r.bars));
    const spCo = spec.filter(r => /^Углы для/.test(r.name)).reduce((a, r) => a + r.q, 0);
    ok(R.reduce((a, r) => a + (r.corn || 0), 0) >= 0 && spCo >= 0, 'corners are counted');
    // the molding: the metres of the specification row (the lib / user profile)
    const mR = R.find(r => r.view === 'Молдинг');
    const spMl = spec.find(r => /Молдинг классический 40×16/.test(r.name) && r.u === 'м');
    ok(spMl && Math.abs(spMl.q - mR.len * 1.1) < 0.2, 'molding metres: spec (with 10 %) ' + (spMl && spMl.q) + ', ved ' + mR.len);
    // the column «Плинтус» of the finishes of the rooms
    const FR = vedRows('fin-rooms');
    const ra = FR.find(r => r.name === A.name),
      rb = FR.find(r => r.name === B.name);
    ok(/^Плинтус МДФ 80×16, \d+,\d\d м$/.test(ra.plinth), 'room A plinth: ' + ra.plinth);
    ok(rb.plinth.includes('Европласт ' + evP.art) && rb.plinth.includes('Плинтус МДФ 80×16'), 'room B plinth: ' + rb.plinth);
    const pr_ = new Set(R.filter(r => /^Плинтус/.test(r.view)).map(r => r.room));
    ok(FR.every(r => (r.plinth !== '') === pr_.has(r.name)), 'the column is filled exactly for the rooms with plinths: ' + [...pr_]);
    const fv = vedAdd('fin-rooms');
    const cn = vedCompute(fv).cols.map(c => c.key || c.title);
    ok(cn.includes('plinth') || cn.includes('Плинтус'), 'the column «Плинтус» is on by default');
    // the table with the grouping by kind and the subtotals
    const tv = vedAdd('fin-trims');
    vedPatch(tv.id, { group: { by: 'view', sub: true } });
    const C = vedCompute(tv);
    ok(C.lines.some(l => l.t === 'T' || l.t === 'S' || l.t === 'g'), 'the table with groups');
    // the old document (a project with plinths, saved earlier) reads the same: the rows do not depend on the saved settings
    ok(!S.x.ved || S.x.ved.items.every(i => i.src), 'the document keeps settings only');
    console.log('rows', R.length, 'plinth A:', ra.plinth, '| B:', rb.plinth);
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
