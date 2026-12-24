// ew1: the lugs of the wires of the panel — the choice by the section and the kind of the terminal, the sizes from the tables (ferrules: Phoenix Contact, DIN 46228-4; ring lugs: the table KYK of the owner), the rows of the specification (switched off by LUGS.spec).
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 500));
    // the tables
    ok(RINGS.length === 18, 'the table KYK: 18 rows');
    const r506 = RINGS.find(r => r.type === 'KYK-506');
    ok(r506.A === 5.3 && r506.B === 9.5 && r506.D === 6.6 && r506.L === 27 && r506.l === 13.5 && r506.col === 'жёлтый' && r506.code === '590031', 'KYK-506 from the table');
    const r1002 = RINGS.find(r => r.type === 'KYK-1002');
    ok(r1002.A === 10 && r1002.B === 14.5 && r1002.L === 32 && r1002.s0 === 1.5 && r1002.s1 === 2.5, 'KYK-1002');
    ok(ferruleFor(2.5).col === 'синий' && ferruleFor(2.5).l1 === 14 && ferruleFor(1.5).col === 'чёрный' && ferruleFor(6).col === 'жёлтый' && ferruleFor(6).l2 === 12, 'ferrules by the section');
    ok(ferruleFor(3).mm2 === 4 && ferruleFor(0.3).mm2 === 0.5 && ferruleFor(70).mm2 === 50, 'the nearest not less, the ends of the table');
    // the choice of the ring lug by the section and the screw
    ok(ringFor(1.5).col === 'красный' && ringFor(2.5).col === 'синий' && ringFor(4).col === 'жёлтый' && ringFor(6).col === 'жёлтый', 'colours by the section');
    ok(ringFor(2.5, 4.8).type === 'KYK-502' && ringFor(1, 4.8).type === 'KYK-501' && ringFor(4, 4.8).type === 'KYK-506', 'the smallest hole A >= the screw (M5: 5.3)');
    ok(ringFor(2.5, 8).type === 'KYK-802' && ringFor(4, 12).type === 'KYK-1206' && ringFor(4, 20).type === 'KYK-1206', 'a bigger screw, the largest of the group');
    ok(ringFor(10) === null, 'above 6 mm² the table has no lug');
    // the contour and the faces of the plate are the model's now (tests 1190, 1191: sizes, orientation, mesh)
    // the lugs of a panel: ferrules, the section by the cable of the group
    S.x.panel.box = 0;
    S.x.panel.mods = [
      { id: uid(), k: 'main2', r: 'C40', g: [], label: '' },
      { id: uid(), k: 'mcb1', r: 'C16', g: [1], label: '' },
      { id: uid(), k: 'mcb1', r: 'C16', g: [2], label: '' },
      { id: uid(), k: 'nbus', r: '', g: [], label: '' },
      { id: uid(), k: 'pebus', r: '', g: [], label: '' }
    ];
    S.elec.groups = [
      { n: 1, name: 'Свет', brk: 'C10', cable: 'ВВГнг(А)-LS 3×1,5', col: '#fff' },
      { n: 2, name: 'Розетки', brk: 'C16', cable: 'ВВГнг(А)-LS 3×2,5', col: '#fff' }
    ];
    const L = panelLayout();
    const lugs = panelLugs(L);
    const fer = lugs;
    ok(fer.length > 6 && fer.every(l => l.kind === 'ferrule' && /\|([tb]|bus)$/.test(l.key)), 'a ferrule on every end, the terminals N / PE too: ' + fer.length);
    ok(fer.some(l => l.row.mm2 === 1.5) && fer.some(l => l.row.mm2 === 2.5), 'the section by the group cable: 1,5 and 2,5');
    // the specification: separate rows, switched off by the flag
    const rows = () => specRowsPriced().filter(r => /Щит/.test(r.sec) && /аконечник/.test(r.name));
    S.ents.push({ id: uid(), type: 'dev', kind: 'panel', p: P(1500, 0), rot: 0, z: 1700, layer: 'Электрика' });
    ok(LUGS.spec === false && rows().length === 0, 'by default the rows are off until the owner decides');
    LUGS.spec = true;
    const R = rows();
    ok(R.some(r => /Наконечник втулочный изолированный 2,5 мм²/.test(r.name) && r.u === 'шт'), 'ferrule row: ' + R.map(r => r.name).join(' | '));
    ok(R.reduce((a, r) => a + r.q, 0) === lugs.length, 'the count = the number of the wire ends at terminals: ' + lugs.length);
    LUGS.spec = false;
    ok(rows().length === 0, 'switched off by the flag');
    LUGS.spec = true;
    ok(rows().length === R.length, 'on again');
    LUGS.spec = false;
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
