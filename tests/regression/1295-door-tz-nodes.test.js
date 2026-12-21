// dz1: the nodes of the door technical-task sheet are drawn as on the makers' drawings: the hidden hinge (Morelli HH) — two views, the frame and the leaf, with the chains of sizes;
// the lock under a cylinder 85 — the backset 50, the axis spacing 85, the euro profile 17 / 33 / R5; the card hinge (Punto) — holes Ø6 with the step 27; the magnetic lock — Ø18 holes; the entry door keeps its own typical record.
(async () => {
  try {
    await new Promise(r => setTimeout(r, 300)); // the program finishes its start (the levels of the document) after the first timers
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const cnt = (s, t) => s.split(t).length - 1;
    window.__legacySample = false;
    S.ents.length = 0;
    const w = addEnt({ type: 'wall', a: P(0, 0), b: P(6000, 0), th: 120, h: 2700, z: 0, wt: S.curWt, layer: 'Стены' });
    const mk = (ht, lt, mode) => {
      const c = defDoorCfg();
      c.hinges.type = ht;
      c.lock.type = lt;
      if (mode) c.mode = mode;
      const d = addEnt({ type: 'door', host: w.id, t: 1000, w: 900, h: 2100, cfg: c, layer: 'Двери' });
      changed();
      const D = doorDrawModel(d);
      // dd2: the technical task is a set of sheets (the leaf, the nodes, the specification, the list of the millings): the checks run over the whole set
      const sv = doorSheets(D)
        .filter(q => /^ТЗ/.test(q.n))
        .map(q => q.svg())
        .join('');
      ok(!/NaN|undefined|Infinity/.test(sv), 'clean ' + ht + ' ' + lt);
      S.ents.splice(S.ents.indexOf(d), 1);
      return { D, sv };
    };
    // 1. the hidden hinge (Morelli, the scheme of the mortise of the maker, mh3): the frame and the leaf, the chains 110, 92, 78, 12 + 12,
    // the depth 27, the plate pocket 5 (frame) / 7 (leaf), Ø5; the halves named: the frame — 110 / 26, the leaf — 105 / 25,5
    const h = mk('hidden', 'magnetic');
    for (const t of [
      'Дверная коробка',
      'Дверное полотно',
      '>110<',
      '>78<',
      '>5<',
      '>7<',
      'карта 24×110×5',
      'карта 24×110×7',
      'картой 110 и корпусом 26',
      'картой 105 и корпусом 25,5',
      '>92<',
      '>24<',
      '>27<',
      '>12<',
      'Ø5 под шурупы'
    ])
      ok(h.sv.includes(t), 'hidden hinge: «' + t + '»');
    ok(cnt(h.sv, '>92<') >= 2, 'hidden hinge: the chain 92 in both views');
    ok(/Morelli/.test(h.sv), 'the source Morelli is named');
    // 2. the lock under a cylinder 85: backset 50, axis spacing 85, the euro profile
    const l = mk('card', 'cyl');
    ok(l.D.bs === 50, 'backset 50');
    const lm = l.D.mills.find(m => m.kind === 'lock'),
      cy = l.D.mills.find(m => m.kind === 'cyl'),
      hd = l.D.mills.find(m => m.kind === 'handle');
    ok(cy.z === hd.z - 85, 'the cylinder is 85 below the spindle');
    ok(lm.z === hd.z - 45, 'the lock middle is 45 below the spindle (the drawing)');
    for (const t of [
      '>85<',
      '>50<',
      '>45<',
      '>132<',
      '>196<',
      'бэксет 50',
      'межосевое 85',
      'Ø17',
      'R5',
      '22×82×2',
      'Ответная планка',
      'Замок: торец полотна',
      'Замок: пласть полотна'
    ])
      ok(l.sv.includes(t), 'cylinder lock: «' + t + '»');
    // 3. the card hinge (Punto): holes Ø6, the step 27
    ok(/Ø6 ×4, шаг 27/.test(l.sv), 'card: Ø6 ×4, step 27');
    ok(cnt(l.sv, '>27<') >= 6, 'card: three steps of 27 in each of the two views, ' + cnt(l.sv, '>27<'));
    ok(cnt(l.sv, '>9,5<') >= 4, 'card: 9.5 from the ends');
    ok(l.sv.includes('>15<') && l.sv.includes('>9<'), 'card: 15 and 9 from the edge');
    ok(
      l.sv.includes('Коробка: врезка карточной петли') && l.sv.includes('Полотно: врезка карточной петли'),
      'card: both views'
    );
    // 4. the magnetic lock: Ø18 at 45 and 51, E
    const m = mk('card', 'magnetic');
    for (const t of ['Ø18', '>45<', '>51<', '>28<', '>150<', '18×196×3', '16×132×78'])
      ok(m.sv.includes(t), 'magnetic lock: «' + t + '»');
    // 5. the choice of the hardware changes the nodes
    ok(!l.sv.includes('Дверная коробка'), 'the card hinge has no Morelli views (cylinder)');
    // 6. the entry door keeps its typical lock record
    const en = mk('card', 'cyl', 'entry');
    ok(en.D.bs === 62, 'entry backset 62');
    ok(!/Замок: торец полотна/.test(en.sv), 'entry door: no interior lock nodes');
    // 7. the cylinder row says what is not known
    ok(/A\+B/.test(l.sv), 'cylinder row: the length L');
    // 8. the euro profile is a feature of the handle blank: circle + slot, through
    const b = hwBlank('door-handle', { handle: { spindle: 20, bolts: [], bd: 8 }, lock: { cyl: 85 } });
    const pf = b.feats.find(f => f.t === 'prof');
    ok(pf && pf.d === 17 && pf.len === 33 && pf.w === 10 && pf.r === 5 && pf.v === -85, 'the profile feature');
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL: 1295 — ' + (e.stack || e).toString().replace(/\n/g, ' | '));
    process.exitCode = 1;
  }
})();
