// Output graphic of the collector node (W12): the model of the isometric sheet — the meshes by the parts, the positions of the table (name without the article,
// quantity), numbering by the categories of the catalogue, the parts taken out in the «С выносом» variant (meters, leak-protection valves, the controller),
// the pipes in grey; one undo-free read of the node (the node is not changed).
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const mk = (type, mode, preset) => {
      const e = addEnt({ type: 'fix', kind: 'manifold', p: P(0, 0), rot: 0, host: null, z: 0, cfg: mfTemplateCfg(type, mode, preset), layer: ensureLayer('Сантехника') });
      mfMigrate(e);
      return e;
    };
    const e = mk('water', 'plumber', 'leak');
    const before = JSON.stringify(e.cfg);
    const A = mfIsoModel(e, 'asm'),
      X = mfIsoModel(e, 'exp');
    ok(JSON.stringify(e.cfg) === before, 'the node is not changed');
    ok(A.parts.length > 10 && A.parts.every(p => p.meshes.length && p.meshes.every(m => m.pos.length >= 9 && m.pos.length % 9 === 0)), 'parts with triangles: ' + A.parts.length);
    ok(A.moved === 0 && A.parts.every(p => !p.exp), 'the assembly takes nothing out');
    ok(X.moved > 0 && X.parts.some(p => p.exp && p.kind === 'meter') && X.parts.some(p => p.exp && p.kind === 'evalve') && X.parts.some(p => p.exp && p.kind === 'ctrl'), 'the variant takes out the meters, the valves and the controller: ' + X.moved);
    ok(X.parts.filter(p => p.exp && ['meter', 'evalve'].includes(p.kind)).every(p => p.bridge && p.bridge.pos.length >= 9), 'the line stays whole: a tube in the place of every part taken out');
    ok(X.parts.filter(p => p.exp).length === X.moved && X.parts.every(p => !p.exp || ['meter', 'evalve', 'ctrl'].includes(p.kind)), 'only those');
    // the table: one row per name, numbered 1…n by the category, the quantity is the number of the parts
    ok(A.rows.length > 5 && A.rows.every((r, i) => r.no === i + 1), 'rows are numbered');
    ok(A.rows.reduce((s, r) => s + r.ids.length, 0) === A.parts.length, 'every part is in a row');
    ok(A.rows.every(r => !/арт\.|\d{6,}/.test(r.name)), 'no article in the names: ' + A.rows.map(r => r.name).filter(n => /арт\.|\d{6,}/.test(n)));
    const cats = A.rows.map(r => A.parts.find(p => p.id === r.ids[0]).ci);
    ok(cats.every((c, i) => !i || c >= cats[i - 1]), 'the rows go by the categories of the catalogue');
    ok(A.rows.some(r => /Счётчик/.test(r.name) && r.qty === '2') && A.rows.some(r => /Электрокран/.test(r.name)), 'meters and valves are in the table');
    // pipes: the quantity is a length, the colour is neutral grey
    const pr = A.rows.find(r => /^Труба/.test(r.name));
    ok(!pr || /(м|мм)$/.test(pr.qty), 'the pipe quantity is a length: ' + (pr && pr.qty));
    const pp = A.parts.filter(p => p.pt && ['pipe', 'oend'].includes(mpKind(p.pt).fam));
    ok(pp.length && pp.every(p => p.meshes.every(m => !(m.color[0] > 0.6 && m.color[1] < 0.35 && m.color[2] > 0.6))), 'no magenta pipes');
    // a node of another type: the assembly works, the variant falls back (no meters) to the flow meters / the pump
    const u = mk('ufh', 'plumber');
    const U = mfIsoModel(u, 'exp');
    ok(U.parts.length > 10 && U.rows.length > 5, 'ufh node: the table');
    ok(U.moved === 0 || U.parts.filter(p => p.exp).every(p => ['flowm', 'pump', 'tvalve', 'ctrl', 'meter', 'evalve'].includes(p.kind)), 'fallback group');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.message.replace(/\n/g, ' ; '), (err.stack || '').split('\n')[1]);
  }
}, 0);
