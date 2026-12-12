// task 14 (soundproofing, stage 1): systems of the manufacturer as DATA over the wall-type constructor, the floor build-up and the Knauf frame
// ceiling. Wall: the thickness of the system from the document, area, specification (plates in pieces, tape / sealant along the perimeter,
// glue foam of the frameless one), the rating only for the unedited stack; floor: the plate raises the lowest mark of the finished floor,
// the damper tape along the perimeter, the row of the document's table; ceiling: plates, vibration hangers, the space; checks of sockets / pipes.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const rowsOf = () => specRowsPriced({ thumbs: false });
    const find = re => rowsOf().find(r => re.test(r.name));
    S.ents.length = 0;
    // --- wall: ТН-СТЕНА Акустик Стандарт, плиты 50, ГКЛ 1 слой (62,5 мм по документу) on aerated concrete 100
    const mk = id => {
      const t = { id: 'wt_' + id, kind: 'custom', name: CTPL[id].n, ac: id, layers: JSON.parse(JSON.stringify(CTPL[id].layers)) };
      S.wtypes.push(t);
      return t;
    };
    const t1 = mk('tn-wall-std-50-1');
    const ct = computeType(t1);
    ok(ct.info.snd && ct.info.Rw === 58, 'rating of the system: ' + JSON.stringify(ct.info.snd));
    const sys = ct.layers.filter(l => l.cls === 'gkl' || l.frame).reduce((a, l) => a + l.th, 0);
    ok(Math.abs(sys - 62.5) < 1e-6, 'system thickness 62.5: ' + sys);
    ok(Math.abs(ct.total - (62.5 + 5 + 100)) < 1e-6, 'total with the gap and the base: ' + ct.total);
    const W = addEnt({ type: 'wall', a: P(0, 0), b: P(3600, 0), th: ct.total, h: 2700, z: 0, wt: t1.id, layer: 'Стены' });
    syncWalls();
    documentState.docVer++;
    const A = (3.6 * 2.7);
    let r = find(/ТЕХНОАКУСТИК.*50 мм, плита 1200×600/);
    ok(r && r.q === Math.round(A / 0.72), 'plates by pieces: ' + (r && r.q));
    r = find(/ТЕХНОАКУСТИК.*50 мм$/);
    ok(r && Math.abs(r.q - A) < 0.02, 'plates by area: ' + (r && r.q));
    r = find(/Лента уплотнительная \(виброразвязка\)/);
    ok(r && Math.abs(r.q - (2 * (3.6 + 2.7) + 6 * 2.7)) < 0.05, 'tape perimeter + studs: ' + (r && r.q));
    r = find(/Герметик ТЕХНОНИКОЛЬ/);
    ok(r && Math.abs(r.q - 12.6) < 0.05, 'sealant perimeter: ' + (r && r.q));
    ok(!find(/^Лента уплотнительная$/), 'generic tape is not counted twice');
    // an edited stack loses the rating of the document
    t1.layers.push({ k: 'air', th: 10 });
    ok(!computeType(t1).info.snd, 'edited stack: no rating');
    t1.layers.pop();
    // frameless (Экспресс): 42,5 = plate 30 + ГКЛ; glue foam
    const t2 = mk('tn-wall-exp-30-1');
    const c2 = computeType(t2);
    ok(c2.info.Rw === 50 && Math.abs(c2.layers.filter(l => l.cls !== 'aer').reduce((a, l) => a + l.th, 0) - 42.5) < 1e-6, 'frameless 42.5 / Rw 50');
    S.ents.length = 0;
    addEnt({ type: 'wall', a: P(0, 0), b: P(3600, 0), th: c2.total, h: 2700, z: 0, wt: t2.id, layer: 'Стены' });
    syncWalls();
    documentState.docVer++;
    ok(find(/Клей-пена/), 'glue foam row for the frameless system');
    ok(!find(/Лента уплотнительная$/), 'no frame tape here');
    // --- checks: a socket in the soundproofed wall; a pipe through it
    const w2 = S.ents.find(e => e.type === 'wall');
    const sock = addEnt({ type: 'dev', kind: 'sock1', p: P(1000, 0), host: w2.id, z: 300, rot: 0, layer: ensureLayer('Электрика') });
    const pipe = addEnt({ type: 'pipe', sys: 'hvs', d: 20, mat: 'PE-Xc (PEX) сшитый полиэтилен', z: 300, pts: [P(2000, -600), P(2000, 600)], layer: S.cur });
    documentState.docVer++;
    issVer = -1;
    const iss = validate();
    ok(iss.some(i => i.id === pipe.id && /звукоизолированную стену/.test(i.msg)), 'pipe through the sound wall: node message');
    ok(iss.some(i => i.id === sock.id && /подрозетник для звукоизоляции/.test(i.msg)), 'socket in the sound wall: box message');
    // --- floor: plate 30 under the screed; the lowest finished floor, the damper tape, the row of the table
    S.ents.length = 0;
    const fz = addEnt({ type: 'floorz', pts: [P(0, 0), P(4000, 0), P(4000, 3000), P(0, 3000)], layers: floorLayersOf('tnpol'), ffl: 0, layer: ensureLayer('Полы') });
    documentState.docVer++;
    const fs0 = floorSound(fz);
    ok(fs0 && fs0.plate === 30, 'floor sound: ' + JSON.stringify(fs0));
    const top = lvCur().top;
    const others = fz.layers.reduce((a, l) => a + (FLK[l.k].screed ? 0 : l.th), 0);
    ok(Math.abs(fs0.minFfl - (top + others + 40)) < 1e-6, 'min finished floor = slab + layers + 40');
    fz.ffl = Math.round(fs0.minFfl) + 0;
    documentState.docVer++;
    const f1 = floorSound(fz);
    ok(f1.lift <= 0 && Math.round(f1.scr) === 40 && f1.row && f1.row.dLnw === 32 && f1.row.total === 70, 'table row 30 + 40 → ΔLnw 32: ' + JSON.stringify(f1));
    ok(!floorChecks(fz).some(c => c[0] === 'bad'), 'no errors at the minimum');
    fz.ffl = Math.round(fs0.minFfl) - 10;
    documentState.docVer++;
    ok(floorChecks(fz).some(c => c[0] === 'bad' && /тоньше 40/.test(c[1])), 'screed thinner than 40: error with the lift');
    fz.ffl = Math.round(fs0.minFfl);
    documentState.docVer++;
    r = find(/Лента демпферная по периметру/);
    ok(r && Math.abs(r.q - 14) < 0.05, 'damper tape on the perimeter 14 m: ' + (r && r.q));
    ok(find(/ТЕХНОФЛОР СТАНДАРТ.*30 мм, плита 1200×600/).q === Math.ceil((12 * 1.02) / 0.72), 'floor plates by pieces');
    // --- ceiling: plates, vibration hangers, tape, the space
    S.ents.length = 0;
    const ce = addEnt({ type: 'ceil', kind: 'gkl', sys: 'П113', layers: 1, sheet: 'ГКЛ', pts: [P(0, 0), P(4000, 0), P(4000, 3000), P(0, 3000)], z: 2500, gap: 60, stepC: 1200, stepB: 600, stepH: 600, ac: 'tn-ceil-50', achg: 'vibro', layer: ensureLayer('Потолки') });
    documentState.docVer++;
    ok(ceilSoundNotes(ce).some(n => n[0] === 'bad' && /не менее 77/.test(n[1])), 'space 60 < plate 50 + 27: ' + JSON.stringify(ceilSoundNotes(ce)));
    ce.gap = 77;
    ok(!ceilSoundNotes(ce).some(n => n[0] === 'bad'), 'space 77 is enough');
    ce.stepH = 1500;
    ok(ceilSoundNotes(ce).some(n => /вне диапазона/.test(n[1])), 'hanger step out of 400–1200');
    ce.stepH = 600;
    ok(sndCeilInfo(ce).ok && sndCeilInfo(ce).text === 'Rw 67 дБ, ΔLw 28 дБ', 'rating of 1 layer: ' + sndCeilInfo(ce).text);
    ce.layers = 2;
    ok(!sndCeilInfo(ce).ok, '2 layers: no rating of the document');
    ce.layers = 1;
    ok(find(/Виброподвес \(акустический\)/) && !find(/Подвес прямой/), 'vibration hangers instead of direct ones');
    ok(find(/ТЕХНОАКУСТИК 50 мм, плита/).q === Math.ceil(12 / 0.72), 'ceiling plates by pieces');
    ok(find(/Лента виброизоляционная/).q >= 13.9, 'ceiling tape on the perimeter');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
