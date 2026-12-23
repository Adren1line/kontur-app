// TASK-dm1: «Проводка авто» и «Оптимизировать проводку» не сводят в один подрозетник больше кабелей, чем он принимает, пока есть другой путь; все
// светильники и выключатели остаются запитаны.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    await new Promise(r => setTimeout(r, 300));
    const build = () => {
      S.ents.length = 0;
      S.wtypes.push({ id: 'wt_dm1', kind: 'layers', layers: [{ m: 'Газобетон D500', th: 200 }], name: 'Газобетон 200', auto: false });
      const w = addEnt({ type: 'wall', a: P(0, 0), b: P(12000, 0), th: 200, h: 2700, z: 0, wt: 'wt_dm1', layer: 'Стены' });
      const D = (kind, x, y, z, o = {}) => addEnt({ type: 'dev', kind, p: P(x, y), rot: 0, z, group: 1, layer: 'Электрика', ...o });
      D('panel', 11500, 100, 1700, { group: null });
      // a switch in the middle, others on both sides at nearly equal distances: the shortest tree is a star round the middle one
      const sw = [2000, 4000, 6000, 8000, 10000].map(x => D('sw1', x, 100, 900));
      const mid = sw[2];
      // lights round the middle switch: the shortest tree is a star too
      const L = [[6000, 1500], [4600, 700], [7400, 700], [5000, 1300], [7000, 1300]].map(([x, y]) => D('lspot', x, y, 2700));
      uiHooks.onChanged();
      for (const e of [...sw, ...S.ents.filter(q => q.kind === 'panel')]) ok(e.host === w.id, 'on the wall');
      for (const l of L) l.swk = mid.id + '|' + switchKeys(mid)[0].id;
      documentState.docVer++;
      return { sw, mid, L };
    };
    let q = build();
    const R = boxRoom(q.mid);
    ok(R.up === 3 && R.all === 5, 'one box: three from above, two round it: ' + JSON.stringify(R));
    ok(boxRoom(q.L[0]).up === Infinity, 'a ceiling light has no such limit');
    S.elec.groups = S.elec.groups.filter(g => g.n === 1);
    const deg = d => S.ents.filter(w => w.type === 'wire' && (w.from === d.id || w.to === d.id)).length;
    const fed = devs => {
      const on = new Set(S.ents.filter(e => e.kind === 'panel').map(e => e.id));
      for (let i = 0; i < 50; i++) for (const w of S.ents) if (w.type === 'wire' && (on.has(w.from) || on.has(w.to))) on.add(w.from), on.add(w.to);
      return devs.every(d => on.has(d.id));
    };
    optimizeWiring();
    ok(fed([...q.sw, ...q.L]), 'everything has its feed');
    for (const s of q.sw) ok(deg(s) <= 5, `switch ${s.id}: ${deg(s)} cables`);
    ok(deg(q.mid) <= 4, 'the middle one: the lights are chained: ' + deg(q.mid));
    documentState.docVer++;
    issVer = -1;
    ok(!validate().some(i => /больше гофр/.test(i.msg)), 'no conduits over the knock-outs');
    // the lines that are missing: the same rule
    S.ents.splice(0, S.ents.length, ...S.ents.filter(w => w.type !== 'wire'));
    for (const l of q.L) l.swk = null;
    documentState.docVer++;
    autoWirePanel();
    ok(fed([...q.sw, ...q.L]), 'everything is joined');
    for (const s of q.sw) ok(deg(s) <= 5, `auto, switch ${s.id}: ${deg(s)} cables`);
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack);
  }
})();
