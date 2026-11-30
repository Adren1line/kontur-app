setTimeout(() => {
  try {
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ceil = 2700;
    S.vent = defaultVent();
    const lay = ensureLayer('Вентиляция');
    const W = (a, b) => addEnt({ type: 'wall', a: P(...a), b: P(...b), th: 200, h: 2900, layer: ensureLayer('Стены') });
    W([0, 0], [8000, 0]);
    W([8000, 0], [8000, 6000]);
    W([8000, 6000], [0, 6000]);
    W([0, 6000], [0, 0]);
    const ahu = addEnt({
      type: 'hvu',
      kind: 'ahu',
      model: 'komf-r700f',
      flow: 535,
      sysS: 'П1',
      sysE: 'В1',
      p: P(1200, 1200),
      rot: 0,
      z: 2900,
      layer: lay
    });
    const d = addEnt({
      type: 'duct',
      pts: [P(2000, 1200), P(6000, 1200)],
      shape: 'round',
      d: 250,
      w: 250,
      hh: 250,
      z: 2600,
      sys: 'П1',
      flow: 300,
      mat: 'Оцинкованная сталь',
      ins: 0,
      layer: lay
    });
    // the drawing form: the mark and the figures, not the model of the catalogue
    const short = hvLabel(ahu, true);
    ok(short === 'П1/В1\nL=535 м³/ч', 'short label of the unit: ' + JSON.stringify(short));
    ok(/Komfovent/i.test(hvLabel(ahu)), 'the full label keeps the model: ' + hvLabel(ahu));
    ok(hvMark(ahu) === 'П1/В1', 'mark by the systems: ' + hvMark(ahu));
    ahu.name = 'ПВУ-1';
    ok(hvMark(ahu) === 'ПВУ-1', 'its own name wins');
    delete ahu.name;
    // the leader of the plan takes the short form
    const note = addEnt({ type: 'note', p: P(2400, 2400), target: ahu.id, auto: 'vent', layer: ensureLayer('Аннотации') });
    ok(noteText(note) === short, 'the leader says the short label: ' + JSON.stringify(noteText(note)));
    ok(hasLeader(ahu) && !hasLeader(d), 'a leader is seen on the unit, not on the duct');
    // the album: three sheets, leaders on everything, none of the boxes overlap
    const sheets = ventAlbum();
    ok(sheets && sheets.length === 3, 'three sheets of the album');
    const names = sheets.map(s => s.name);
    ok(new Set(names.map(sheetShort)).size === 3, 'the tabs tell the sheets apart: ' + names.map(sheetShort).join(' | '));
    const notes = S.ents.filter(n => n.type === 'note' && n.auto === 'vent');
    ok(notes.length >= 2, 'leaders put: ' + notes.length);
    const box = n => {
      const s = XT.note.sample(n);
      return { x0: Math.min(s[0].x, s[1].x), y0: Math.min(s[0].y, s[1].y), x1: Math.max(s[0].x, s[1].x), y1: Math.max(s[0].y, s[1].y) };
    };
    const bs = notes.map(box);
    for (let i = 0; i < bs.length; i++)
      for (let j = i + 1; j < bs.length; j++) {
        const a = bs[i],
          c = bs[j];
        ok(
          !(Math.min(a.x1, c.x1) - Math.max(a.x0, c.x0) > 1 && Math.min(a.y1, c.y1) - Math.max(a.y0, c.y0) > 1),
          `leaders ${i} and ${j} overlap`
        );
      }
    // the plan of the album stands in the middle of the field, not in a corner
    const vp = sheets[0].items.find(q => q.t === 'vp');
    const r = shInner(sheets[0]);
    ok(Math.abs(vp.x + vp.w / 2 - (r[0] + r[2]) / 2) < 3, 'the plan is centred across: ' + vp.x);
    // the 3D sheets carry the tags and show no ceiling
    ok(sheets[1].items[0].src.tags && sheets[2].items[0].src.tags, 'tags on the camera viewports');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack);
  }
}, 0);
