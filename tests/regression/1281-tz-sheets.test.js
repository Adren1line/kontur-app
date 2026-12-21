// gen1: the common sheet of the technical task (tz-sheet.js) of the door, the glass and the furniture front: the views with the sizes, the blanks of the hardware from the library in their places, the table of the hardware, «уточнить» where the sources are silent;
// the sheets go to the DXF (furnCad) with the sizes and the texts.
(async () => {
  try {
    await new Promise(r => setTimeout(r, 300)); // the program finishes its start (the levels of the document) after the first timers
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const eq = (a, b, m) => ok(a === b, `${m}: ${a} vs ${b}`);
    const clean = (svg, m) => ok(!/NaN|undefined|Infinity/.test(svg), 'clean ' + m);
    const cad = SH => {
      const c = furnCad('x', 0, undefined, SH);
      return { c, txt: c.ents.filter(e => e.t === 'text').map(e => e.s), dxf: writeDXF(c) };
    };
    window.__legacySample = false;
    S.ents.length = 0;
    // ---- 1. door: the leaf with hinges, lock, handle; the blanks of LOCK_MILL / HINGE_MILL
    const w = addEnt({ type: 'wall', a: P(0, 0), b: P(6000, 0), th: 120, h: 2700, z: 0, wt: S.curWt, layer: 'Стены' });
    const c1 = defDoorCfg();
    c1.hinges.type = 'card';
    c1.lock.type = 'cyl';
    c1.handle.type = 'norose';
    const d1 = addEnt({ type: 'door', host: w.id, t: 1000, w: 900, h: 2100, cfg: c1, layer: 'Двери' });
    changed();
    const D = doorDrawModel(d1);
    const SD = doorSheets(D);
    const iz = SD.findIndex(s => s.n === 'ТЗ: полотно и фурнитура');
    ok(iz > 0, 'the TZ sheet of the door is in the set');
    // dd2: the technical task of the door is a set of sheets; the checks of the sheet run over the whole set
    const sv = SD.filter(s => /^ТЗ/.test(s.n))
      .map(s => s.svg())
      .join('');
    clean(sv, 'door');
    const leaf = D.parts.find(p => p.key === 'leaf');
    const LM = LOCK_MILL.cyl;
    for (const t of [
      String(leaf.B),
      String(leaf.L),
      `${LM.face[0]}×${LM.face[1]}×${LM.face[2]}`,
      `${LM.body[0]}×${LM.body[1]}×${LM.body[2]}`,
      `${LM.strike[0]}×${LM.strike[1]}×${LM.strike[2]}`,
      '31,5×100×2,5',
      'Петля',
      'Прочие изделия',
      'Обозначение',
      'уточнить',
      'петельная кромка',
      'замочная кромка'
    ])
      ok(sv.includes(t), 'door sheet has «' + t + '»');
    ok(/Источники размеров/.test(sv) && /LOCK_MILL/.test(sv), 'door sheet names the source of the sizes');
    // the hinge marks are at the hinge heights of the model: as many rects in red/blue as hinges + lock
    ok(D.hz.length >= 2, 'hinges');
    ok(sv.includes('Технологическое задание на полотно'), 'the name of the document in the title block');
    // every hinge and lock type builds the sheet
    for (const ht of Object.keys(HINGE_T))
      for (const lt of ['magnetic', 'latch', 'wc', 'cyl', 'none']) {
        const c = defDoorCfg();
        c.hinges.type = ht;
        c.lock.type = lt;
        const d = addEnt({ type: 'door', host: w.id, t: 2500, w: 900, h: 2100, cfg: c, layer: 'Двери' });
        changed();
        const X = doorDrawModel(d);
        const s = doorSheets(X)
          .filter(q => /^ТЗ/.test(q.n))
          .map(q => q.svg())
          .join('');
        clean(s, ht + ' ' + lt);
        S.ents.splice(S.ents.indexOf(d), 1);
      }
    // DXF of the door set: the sizes are on the sheet
    const X1 = cad({ M: D, SH: SD });
    ok(
      X1.txt.includes(String(Math.round(leaf.B))) && X1.txt.includes(String(Math.round(leaf.L))),
      'DXF: the overall sizes of the leaf'
    );
    ok(
      X1.txt.some(t => /^Ø|×/.test(t)),
      'DXF: texts of the blanks'
    );
    ok(X1.dxf.length > 1000, 'DXF is written');
    // ---- 2. glass: a shower with a hinged door — the notches of the hinges and the holes of the handle
    const mkg = (use, pts, cfg, doors) => {
      const e = {
        type: 'glass',
        use,
        pts: pts.map(([x, y]) => P(x, y)),
        cfg: { use, ...cfg },
        doors: doors || {},
        layer: ensureLayer('Стекло')
      };
      Object.assign(e.cfg, glassCfg(e), e.cfg);
      return addEnt(e);
    };
    const g = mkg(
      'shower',
      [
        [1000, 3000],
        [1000, 3900],
        [1900, 3900]
      ],
      { sys: 'cs' },
      { 1: { type: 'hinge', w: 700, pos: 'r', swing: 'out' } }
    );
    const GR = glassSheets(g);
    ok(GR && GR.SH.length >= 1, 'glass sheets ' + (GR && GR.SH.length));
    const R = glassCalcOf(g);
    const holes = R.panels.reduce((a, p) => a + p.holes.length, 0),
      notches = R.panels.reduce((a, p) => a + p.notches.length, 0);
    ok(holes + notches > 0, 'the construction has holes or notches');
    let seenD = 0,
      seenN = 0;
    for (const sh of GR.SH) {
      const s = sh.svg();
      clean(s, 'glass ' + sh.n);
      ok(/Фурнитура/.test(s) && /уточнить/.test(s), 'glass: table and «уточнить»');
      // the sheets of the panels carry the processing rules; the last sheet is the common list of the construction (gen1 review)
      if (/^ТЗ: панель/.test(sh.n)) ok(/радиус не меньше/.test(s), 'glass: processing rules');
      else
        ok(
          sh.n === 'Фурнитура ограждения' && sh === GR.SH[GR.SH.length - 1],
          'glass: the common list is the last sheet'
        );
    }
    for (const p of R.panels) {
      const i = GR.SH.findIndex(q => q.n.startsWith(`ТЗ: панель ${p.i + 1} `));
      if (i < 0) continue;
      const s = GR.SH[i].svg();
      ok(s.includes(String(Math.round(p.w))) && s.includes(String(Math.round(p.h))), 'panel sizes on the sheet ' + p.i);
      for (const h of p.holes) {
        ok(s.includes(`Ø${String(h.d).replace('.', ',')} сквозное`), 'hole Ø' + h.d + ' detail');
        ok(
          s.includes('>' + Math.round(h.x) + '<') || s.includes('>' + Math.round(h.y) + '<'),
          'hole coordinate on the sheet'
        );
        seenD++;
      }
      for (const n of p.notches) {
        ok(
          s.includes(`${String(n.d).replace('.', ',')}×${String(n.w).replace('.', ',')}`) ||
            s.includes(`${n.w}×${n.d}`),
          'notch ' + n.kind + ' sizes on the sheet'
        );
        seenN++;
      }
    }
    ok(seenD + seenN > 0, 'at least one hole or notch checked on a sheet');
    const X2 = cad(GR);
    ok(X2.txt.some(t => /Ø/.test(t)) || seenD === 0, 'glass DXF: hole texts');
    ok(
      X2.txt.some(t => /Панель/.test(t)),
      'glass DXF: panel titles'
    );
    // the dialog of the drawings opens for the glass
    openFurnDraw('glass', g.id);
    ok(
      /ТЗ: панель/.test($('#fdList').innerHTML) && !$('#fdCad').hidden && $('#fdCsv').hidden,
      'glass dialog: sheets and the DXF button'
    );
    // ---- 3. furniture: the front of a wardrobe with hinges and a handle
    const cb = addEnt({
      type: 'cab',
      p: P(5000, 300),
      rot: 0,
      cfg: { ...cbDefaults('wardrobe'), handle: 'bar' },
      layer: 'Мебель'
    });
    const M = furnModel('cab', cb.id);
    const SF = furnSheets(M);
    const tz = SF.filter(s => /^ТЗ фасада/.test(s.n));
    ok(tz.length >= 1, 'the TZ sheet of a front is in the set');
    const front = M.P.find(p => (p.ex.holes || []).some(h => h.k === 'cup'));
    ok(front, 'a front with cups');
    const sf = tz[0].svg();
    clean(sf, 'front');
    for (const t of [
      'Ø35×13',
      'Ø8×11',
      String(front.L),
      String(front.W),
      'Фурнитура',
      'Артикул',
      'Петля',
      'кромка',
      'Материал',
      'Источники размеров',
      'уточнить'
    ])
      ok(sf.includes(t), 'front sheet has «' + t + '»');
    // the cups on the sheet are the cups of the drilling: the same ordinates, written exactly (22,5 is not 23)
    const T1 = v => String(Math.round(v * 10) / 10).replace('.', ',');
    for (const h of front.ex.holes.filter(h => h.k === 'cup'))
      ok(sf.includes('>' + T1(h.y) + '<') && sf.includes('>' + T1(h.x) + '<'), 'cup ordinates ' + h.x + '/' + h.y);
    ok(sf.includes('>22,5<'), 'the cup axis 22,5 from the edge is not rounded');
    const X3 = cad({ M, SH: SF });
    ok(
      X3.txt.some(t => /^Ø35/.test(t)),
      'front DXF: cup size'
    );
    // the old sheets of the set are still there
    ok(SF.some(s => /^Присадка поз/.test(s.n)) && SF.some(s => /^Спецификация/.test(s.n)), 'the other sheets stay');
    // ---- 4. one truth about the material: the field «Материал» of the sheet = the stamp, built from the data of the part; the same style on the three sheets
    const stampMat = svg =>
      (svg.match(/<text x="330\.00" y="2(8[3-9]|9\d)[^>]*font-size="2\.6"[^>]*>([^<]*)<\/text>/g) || [])
        .map(t => t.replace(/<[^>]+>/g, ''))
        .join(' ');
    const fieldMat = svg => ((svg.match(/>Материал: ([^<]*)</) || [])[1] || '').trim();
    const eT = (sv0, what) => {
      const f = fieldMat(sv0);
      ok(
        f && stampMat(sv0) === f,
        what + ': the material of the field = the stamp «' + f + '» / «' + stampMat(sv0) + '»'
      );
      return f;
    };
    // dd2: the door sheet is a drawing — the material is written once, in the graph 3 of the title block (form 1), from the model of the door
    const sv0 = SD[iz].svg();
    const g3 = (sv0.match(/<text [^>]*font-size="3"[^>]*>([^<]*)<\/text>/g) || [])
      .map(t => t.replace(/<[^>]+>/g, ''))
      .join(' ');
    ok(
      g3.includes(D.mat.split(' · ')[0]) && g3.includes('полотно ' + leaf.T + ' мм'),
      'door: the material from the model of the door ' + g3
    );
    const mFront = eT(sf, 'front');
    const eiF = edgeInfo(front.edge, front.L, front.W);
    ok(
      mFront.includes(String(front.t) + ' мм') && mFront.includes(eiF.label),
      'front: thickness and edge from the part ' + mFront
    );
    ok(!/ЛДСП 16 · кромка ПВХ/.test(sf), 'front: the stamp is not the default text');
    const gSheets = GR.SH.map(q => q.svg());
    const mGlass = eT(gSheets[0], 'glass');
    ok(mGlass.includes(GL_T[R.c.t]), 'glass: the thickness from the config ' + mGlass);
    for (const g1 of gSheets) eT(g1, 'glass ' + 'sheet');
    // one style: no italic and no serif on the three sheets, the same sizes of the headings of the tables
    // dd2: the door sheets are drawings — the draughting type of GOST 2.304 (type B, italic) in every text
    ok(/GOST type B/.test(sv) && !/IBM Plex/.test(sv), 'door: the draughting type');
    for (const [nm, sv1] of [
      ['front', sf],
      ['glass', gSheets[0]]
    ]) {
      ok(!/font-style="italic"|ISOCPEUR/.test(sv1), nm + ': the type of the frame set, not the italic');
      ok(/font-size="3"[^>]*>Фурнитура</.test(sv1), nm + ': the heading of the table has the common size');
    }
    // the sheet of a panel lists only what is cut into the panel; the common list has the rest
    const lastG = gSheets[gSheets.length - 1];
    ok(/Герметик|Уплотнитель/.test(lastG), 'the common list has the seals and the sealant');
    for (const g1 of gSheets.slice(0, -1))
      ok(!/Герметик|Уплотнитель|Бронеплёнка/.test(g1), 'a panel sheet has no seals, no sealant, no film');
    // the stamp: a long name is on two lines of one size, not shrunk and not cut
    ok(!/…/.test(sf) && !/…/.test(gSheets[0]), 'stamp: no cut text');
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL: 1281 — ' + String(e.stack).split('\n').slice(0, 4).join(' | '));
  }
})();
