// Furniture sheets: a bar counter / island without cabinets opens (no TypeError in kitRuns) and gets a plan sheet; the section marks of «Наполнение и зазоры»
// stand above the carcass (not on the zone names); the hole numbers of a drilling sheet do not lie on each other; «Комплект: детали» goes by the position numbers.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('modern');
    changed();
    const texts = svg =>
      [...svg.matchAll(/<text x="([-\d.]+)" y="([-\d.]+)" font-size="([\d.]+)" text-anchor="(\w+)"[^>]*>([^<]*)<\/text>/g)].map(m => ({
        x: +m[1],
        y: +m[2],
        fs: +m[3],
        a: m[4],
        t: m[5]
      }));
    // islands without cabinets, every kind
    const kit = addEnt({ type: 'kitchen', runs: [{ a: P(500, 0), b: P(4500, 0), n: P(0, 1) }], cfg: kitDefaults(), mods: [], layer: 'Кухня' });
    const kinds = ['bar_wall', 'bar_window', 'bar_legs', 'bar_column', 'bar_corner', 'bar_arc', 'bar_pen'];
    for (const kind of kinds) {
      const isl = addEnt({ type: 'kisland', kind, p: P(3000, 2400), rot: 0, cfg: {}, mods: null, kit: kit.id, layer: 'Кухня' });
      documentState.docVer++;
      let M;
      try {
        M = furnModel('kisland', isl.id);
      } catch (err) {
        throw new Error(kind + ': furnModel ' + err.message);
      }
      const sh = furnSheets(M, KD.sel);
      ok(sh.length >= 1, kind + ': sheets');
      for (const s of sh) {
        const svg = s.svg();
        ok(!/NaN|undefined|Infinity/.test(svg), kind + ': NaN in «' + s.n + '»');
      }
      if (M.plan) ok(sh.length === 1 && /<polygon/.test(sh[0].svg()), kind + ': plan sheet');
      S.ents.splice(S.ents.indexOf(isl), 1);
    }
    // casework: the interior sheet and a drilling sheet
    const e = cwCreate([{ a: P(500, 300), b: P(3100, 300) }], 'wardrobe', x => (((x.id = S.nextId++), S.ents.push(x)), x));
    documentState.docVer++;
    const M = furnModel('casework', e.id);
    const sh = furnSheets(M, KD.sel);
    const inner = sh.find(s => s.n === 'Наполнение и зазоры').svg();
    const T = texts(inner);
    const marks = T.filter(q => /^С\d$/.test(q.t));
    const zones = T.filter(q => /Полки|Штанга|Ящики/.test(q.t));
    ok(marks.length >= 2 && zones.length >= 2, 'marks / zones ' + marks.length + ' ' + zones.length);
    for (const m of marks) for (const z of zones) ok(!(Math.abs(m.x - z.x) < 30 && Math.abs(m.y - z.y) < 3.5), `«${m.t}» is on «${z.t}»`);
    ok(Math.max(...marks.map(m => m.y)) < Math.min(...zones.map(z => z.y)), 'marks are above the zone names');
    const dr = sh.find(s => /^Присадка/.test(s.n));
    ok(dr, 'drilling sheet');
    const nums = texts(dr.svg()).filter(q => q.fs === 1.7 && /^\d+$/.test(q.t));
    ok(nums.length > 20, 'hole numbers ' + nums.length);
    const box = q => {
      const w = q.t.length * 0.95;
      return [q.a === 'end' ? q.x - w : q.a === 'middle' ? q.x - w / 2 : q.x, q.y - 1.4, q.a === 'end' ? q.x : q.a === 'middle' ? q.x + w / 2 : q.x + w, q.y];
    };
    let ov = 0;
    for (let i = 0; i < nums.length; i++)
      for (let j = i + 1; j < nums.length; j++) {
        const a = box(nums[i]),
          b = box(nums[j]);
        if (a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]) ov++;
      }
    ok(ov === 0, 'hole numbers overlap: ' + ov);
    // the kit sheet: the position numbers in ascending order
    const kp = sh.find(s => /^Комплект: детали/.test(s.n)).svg();
    const pos = [...kp.matchAll(/font-size="3\.2" text-anchor="middle"[^>]*>(\d+)</g)].map(m => +m[1]);
    ok(pos.length >= 5 && pos.every((v, i) => !i || v > pos[i - 1]), 'positions in order: ' + pos.join());
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.message.replace(/\n/g, ' ; '), (err.stack || '').split('\n')[1]);
  }
}, 150);
