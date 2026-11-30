// v59.53: lighting of shelves and niches — one tool: a click on a niche puts the strip where it belongs (top, under
// the shelves, the reveals, round), elsewhere a free line; the load goes into the power supply plan
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ents.length = 0;
    const wt = S.wtypes[0].id;
    const w = { type: 'wall', id: S.nextId++, a: P(0, 0), b: P(3000, 0), th: 150, h: 2700, z: 0, wt, layer: 'Стены' };
    S.ents.push(w);
    const n = { type: 'wniche', id: S.nextId++, host: w.id, side: 1, t: 1300, w: 600, h: 900, z: 1000, d: 90, fin: { k: 'tile' }, shelves: { n: 2, mat: 'glass' }, layer: 'Стены' };
    S.ents.push(n);
    changed();
    const C = mkLedLine();
    C.onPoint(P(1300, 75));
    const e = S.ents.find(x => x.type === 'ledline');
    ok(e && e.src === n.id && e.mode === 'top', 'line on the niche: ' + JSON.stringify(e));
    ok(Math.abs(ledLen(e) - 580) < 1, 'top length: ' + ledLen(e));
    const [[a]] = ledSegs(e);
    ok(Math.abs(a[2] - 1890) < 1, 'under the top of the niche: ' + a[2]);
    e.mode = 'shelves';
    ok(ledSegs(e).length === 3, 'top + two shelves');
    e.mode = 'perim';
    ok(Math.abs(ledLen(e) - (2 * 580 + 2 * 880)) < 1, 'perimeter: ' + ledLen(e));
    // the line follows the niche
    e.mode = 'top';
    n.w = 800;
    changed();
    ok(Math.abs(ledLen(e) - 780) < 1, 'follows the niche: ' + ledLen(e));
    // the load in the power supply plan
    const PL = psuPlan();
    const ps = PL.psus.find(p => p.cs.includes(e.id));
    ok(ps && ps.U === 24 && Math.abs(ps.load - 0.78 * 9.6) < 0.2, 'power supply: ' + JSON.stringify(ps));
    ok(PL.lines.some(l => l.id === e.id), 'cable line');
    // spec
    const rows = [];
    XT.ledline.spec(e, (sec, k, h, f) => {
      const r = { k, name: h.name, q: 0, ids: [] };
      f(r);
      rows.push(r);
    });
    ok(rows.some(r => /Лента светодиодная 24 В, 9,6 Вт\/м/.test(r.name) && r.q === 1), 'reel: ' + JSON.stringify(rows));
    ok(rows.some(r => /Профиль алюминиевый накладной/.test(r.name) && r.q === 1), 'profile');
    // a free line by two points
    C.onInput('высота 2300');
    C.onPoint(P(2600, 1500));
    C.onPoint(P(2600, 2500));
    const f = S.ents.filter(x => x.type === 'ledline')[1];
    ok(f && !f.src && Math.abs(ledLen(f) - 1000) < 1 && f.segs[0][0][2] === 2300, 'free line');
    ok(build3(e) && build3(f), '3D');
    XT.ledline.draw(e, null, {}, false);
    ok(/Блок питания/.test(XT.ledline.panel(e)), 'panel');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
