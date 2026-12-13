// dv1: the catalogue of ducts (НЕВАТОМ, март 2022): sheet by the size, flange and section by the joint, the kit of the joint by the
// real layout, hangers by СП 73, the segmented round elbow (R = 1.5·D, 15°), the tightness class of the system
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    // ---- the data
    ok(nvSheetRect(300) === 0.5 && nvSheetRect(301) === 0.7 && nvSheetRect(800) === 0.7, 'sheet 0.5 / 0.7');
    ok(nvSheetRect(801) === 1 && nvSheetRect(1400) === 1 && nvSheetRect(1401) === 1.2, 'sheet 1 / 1.2');
    ok(nvSheetRound(355) === 0.5 && nvSheetRound(400) === 0.7 && nvSheetRound(900) === 1, 'spiral duct sheet');
    ok(nvSheetRound(315, true) === 0.5 && nvSheetRound(355, true) === 0.7, 'fitting sheet changes at 355');
    ok(nvFlange(400, 200).h === 20 && nvFlange(600, 400).h === 20 && nvFlange(600, 500).h === 30 && nvFlange(700, 100).h === 30, 'flange 20 / 30');
    ok(nvFlange(2600, 100).angle && nvFlange(2000, 2100).angle && !nvFlange(2000, 1900).angle, 'above TDC: angle 32');
    ok(nvBarRect('tdc', 400, 200) === 1410 && nvBarRect('tdc', 1000, 400) === 1390, 'TDC 20 / 30 sections');
    ok(nvBarRect('rail', 400, 200) === 1500 && nvBarRect('', 1000, 400) === 1500, 'rail section');
    ok(nvBarRect('weld', 400, 200) === 1480 && nvBarRect('weld', 1000, 400) === 1470, 'welded flange sections');
    ok(nvRedL(315, 250).L === 119 && nvRedL(315, 250, true).L === 112, 'reducer 315/250: 119 / 112');
    ok(nvRedL(1250, 1000).L === 393 && nvRedL(200, 100, true).L === 172, 'reducer 1250/1000, 200/100 one-sided');
    ok(nvRedL(315, 100).tab === false && nvRedL(315, 100).L === Math.ceil(215 / 0.73), 'a pair out of the table: the order formula');
    ok(nvTeeL(100) === 180 && nvTeeL(160) === 240 && nvTeeL(630) === 710 && nvTeeL(1250) === 1330, 'tee 90°: L by D1');
    ok(nvTeeL(160, 45) === 340, 'tee 45°: L min = 1.5·D1 + 100');
    ok(nvNipple(100).L === 80 && nvNipple(400).L === 120 && nvNipple(900).L === 210 && nvNipple(1250).A === 100, 'nipple L = 2A + 10');
    ok(nvCapRound(250).L === 50 && nvCapRound(500).L === 65 && nvCapRound(1000).L === 100, 'round cap 50 / 65 / 100');
    ok(nvCapRectH('', 400, 200) === 20 && nvCapRectH('', 1000, 400) === 30 && nvCapRectH('tdc', 400, 200) === 75, 'rectangular cap 20 / 30 / 75');
    ok(nvRectRedL(2500) === 300 && nvRectRedL(2501) === 500, 'rectangular reducer 300 / 500');
    ok(nvJogL(300, 200) === 400 && nvJogL(500, 300) === 600 && nvJogL(1500, 800) === 1500 && nvJogL(1000, 500) === 1000, 'jog table');
    ok(nvRrp(250).n === 1 && nvRrp(300).n === 2 && nvRrp(600).n === 3 && nvRrp(700).n === 4 && nvRrp(2000).n === 6, 'RRP vanes');
    ok(nvRrp(600).R === 150 && nvRrp(601).R === 300, 'RRP radius');
    ok(nvOffCatalog(100, 50) && !nvOffCatalog(200, 100) && AF_RND.includes(1250), '100×50 is off the catalogue; Ø1250 in the row');
    ok(NV_FIT_D[NV_FIT_D.length - 1] === 1250, 'fittings to Ø1250');
    // the segmented elbow of the owner: 6 × 15°, R = 1.5·D; 45° — 3 × 15°; the leg R·tg(θ/2) + A
    const g90 = nvBendGeom(250, 90),
      g45 = nvBendGeom(250, 45);
    ok(g90.n === 6 && g90.R === 375 && g90.leg === 410, 'Ø250 90°: ' + JSON.stringify(g90));
    ok(g45.n === 3 && Math.abs(g45.tan - 375 * Math.tan(Math.PI / 8)) < 1e-6, 'Ø250 45°: ' + JSON.stringify(g45));
    const pp = segBendPath([[0, 0, 0], [2000, 0, 0], [2000, 2000, 0]], 250);
    ok(pp.length === 1 + 1 + 5 + 1 + 1, '90°: start, arc start, 5 inner points, arc end, end: ' + pp.length);
    const turn = i => {
      const a = [pp[i][0] - pp[i - 1][0], pp[i][1] - pp[i - 1][1]],
        b = [pp[i + 1][0] - pp[i][0], pp[i + 1][1] - pp[i][1]];
      return (Math.acos((a[0] * b[0] + a[1] * b[1]) / Math.hypot(...a) / Math.hypot(...b)) * 180) / Math.PI;
    };
    ok(Math.abs(turn(1) - 7.5) < 1e-6 && Math.abs(turn(2) - 15) < 1e-6 && Math.abs(turn(6) - 15) < 1e-6 && Math.abs(turn(7) - 7.5) < 1e-6, 'joints 7.5° at the straight ends, 15° between the segments');
    ok(Math.abs(pp[1][0] - (2000 - 375)) < 1e-6 && Math.abs(pp[pp.length - 2][1] - 375) < 1e-6, 'arc starts R·tg45° = 375 from the corner');
    ok(pp.slice(1, -1).every(p => p[1] >= -1e-6 && p[0] <= 2000 + 1e-6), 'the arc stays inside the corner');
    const p45 = segBendPath([[0, 0, 0], [2000, 0, 0], [3500, 1500, 0]], 250);
    ok(p45.length === 1 + 1 + 2 + 1 + 1, '45°: 3 segments: ' + p45.length);
    {
      // the round elbow in 3D: a sweep per piece, hard edges between the neighbours, beads at the joints (near the camera only)
      const mb = MB();
      ductBody3(mb, [[0, 0, 0], [2000, 0, 0], [2000, 2000, 0]], 250, 0, '#5cb96b', 125, 0);
      const ms = mb.meshes();
      const tris = ms.reduce((a, m) => a + m.pos.length / 9, 0);
      ok(ms.filter(m => m.seam).length >= 2, 'the neighbouring pieces are in different smoothing groups with a seam threshold');
      const bd = ms.filter(m => m.lod === 'n' && m.tag === 'Шов отвода');
      ok(bd.length === 1 && bd[0].pos.length / 9 === 7 * 192, 'seven seam beads (6 chords + 2 ends − 1), near-camera only: ' + (bd[0] && bd[0].pos.length / 9));
      const mo = MB();
      mo.sweep(segBendPath([[0, 0, 0], [2000, 0, 0], [2000, 2000, 0]], 250), 125, '#5cb96b', 18);
      const old = mo.meshes().reduce((a, m) => a + m.pos.length / 9, 0);
      ok(tris < old * 2.5, 'the 90° elbow of Ø250: ' + tris + ' triangles against ' + old + ' of one smooth sweep');
      console.log('elbow 90° Ø250 triangles: now', tris, 'one sweep (before)', old);
    }
    // ---- the layout and the specification of a rectangular duct
    S.ents.length = 0;
    const mk = o => {
      const d = { type: 'duct', id: S.nextId++, shape: 'rect', w: 400, hh: 200, z: 2500, sys: 'П1', mat: 'Оцинкованная сталь', layer: 'Вентиляция', pts: [P(0, 0), P(6000, 0)], ...o };
      S.ents.push(d);
      changed();
      return d;
    };
    const row = (rows, re) => rows.find(r => re.test(r.name));
    let d = mk({ join: 'tdc' });
    let R = ductSysRows(d);
    ok(row(R, /L = 1410 мм.*TDC III 20/).q === 5, 'TDC 20, 6 m: 5 sections ' + JSON.stringify(R));
    ok(!R.some(r => /Шина/.test(r.name)), 'no rail with an integrated flange');
    ok(row(R, /Уголок TDC III/).q === 8 * 4 && row(R, /Болт M8×25/).q === 4 * 4, 'TDC: 4 joints, 8 corner pieces and 4 bolts each');
    d.join = 'rail';
    R = ductSysRows(d);
    ok(row(R, /L = 1500 мм.*шинорейка 20/).q === 4 && row(R, /Шина/).q === 7.2, 'rail: 4 sections, 3 joints × 2 frames × 1.2 m = 7.2 m');
    ok(row(R, /Уголок для шины 20/).q === 24 && row(R, /Болт M8×25/).q === 12, 'rail: 24 corner pieces, 12 bolts');
    ok(row(R, /Скоба/).q === 3 * 2 * (1 + 1) && row(R, /Лента-уплотнитель.*9×4/).q === 3.6, 'clips every 500 mm along the sides; tape = perimeter × joints');
    d.join = 'weld';
    R = ductSysRows(d);
    ok(row(R, /L = 1480 мм.*сварной фланец 20/).q === 5 && row(R, /Уголок 25×25×2/).q === 9.6, 'welded: 5 sections, the angle by the perimeter');
    d.w = 1000;
    d.hh = 400;
    d.join = 'tdc';
    R = ductSysRows(d);
    ok(row(R, /L = 1390 мм.*TDC III 30.*t=1 мм|t=1 мм.*TDC III 30/) && row(R, /Болт M10×25/), 'TDC 30, the sheet 1 mm by the side 1000, bolts M10');
    ok(ductLayout(d).bars === 5, 'layout bars of 1390');
    // a round duct: 3 m bars on nipples with the catalogue length
    S.ents.length = 0;
    d = mk({ shape: 'round', d: 250, w: 250, hh: 250, pts: [P(0, 0), P(9000, 0)] });
    R = ductSysRows(d);
    ok(row(R, /спирально-навивной Ø250, L = 3000 мм t=0,5 мм/).q === 3 && row(R, /Ниппель Ø250, L=80 мм, t=0,5 мм/).q === 2, 'Ø250: 3 bars, 2 nipples L=80 ' + JSON.stringify(R));
    // ---- hangers by СП 73 (6 m up to Ø630; a rectangular up to the perimeter 1600 — 6 m, else 3 m)
    S.ents.length = 0;
    mk({ shape: 'round', d: 250, w: 250, hh: 250, pts: [P(0, 0), P(13000, 0)] });
    mk({ pts: [P(0, 1000), P(7000, 1000)] });
    mk({ w: 1000, hh: 600, pts: [P(0, 2000), P(7000, 2000)] });
    documentState.docVer++;
    const Q = hvacQty().filter(r => r.grp === 'Крепёж');
    const qn = re => Q.filter(r => re.test(r.name)).reduce((s, r) => s + r.q, 0);
    ok(qn(/Хомут для воздуховода Ø250.*M8/) === 3, 'Ø250 13 m: a hanger per 6 m — 3 ' + JSON.stringify(Q));
    ok(qn(/Траверса подвеса 400×200/) === 2 && qn(/Шпилька.*400×200/) === 4, '400×200 7 m: 2 hangers, 2 studs each');
    ok(qn(/Траверса подвеса 1000×600: угловая сталь 50×5/) === 3, '1000×600 (P = 3200) 7 m: step 3 m — 3 hangers, the traverse 50×5 of the table');
    ok(!Q.some(r => /шаг 1,5 м/.test(r.name)), 'no 1.5 m step for rigid ducts');
    // ---- the tightness class of the system goes to the specification
    S.ents.length = 0;
    d = mk({ join: 'tdc' });
    const sy = S.vent.systems.find(x => x.id === 'П1');
    sy.tight = 'C';
    documentState.docVer++;
    renderSpec();
    ok(/класс герметичности C/.test($('#spec').innerHTML), 'the class C is in the specification');
    delete sy.tight;
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
