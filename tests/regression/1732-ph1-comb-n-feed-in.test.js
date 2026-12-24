// ph1 (owner 2026-12-20, sample use-3pn.jpg «Системы 3P+N»): the blue comb N over a run of devices 1P+N (above the phase comb, its pins into the
// poles N, the phase comb has no tooth there), one N wire feeds the run; the feed-in terminals on the combs instead of the wire to the first breaker
// («Ввод на гребёнку: клемма / провод»): 3P on the phase comb (one per phase), 1P on the comb N; the 3D, the front drawing, the specification and
// the list of the panel; the wires keep clear of the combs (R14).
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    // the model of the comb (one for the phase comb 1P and for the comb N)
    const baker = require(require('path').join(__dirname, '..', '..', 'tools', 'models.js')),
      src = baker
        .findModels(require('path').join(__dirname, '..', '..', 'models', 'src'))
        .find(k => k.json.id === 'em-gr-1p'),
      u = baker.buildModel(src.dir, src.json).kmb;
    libModelInject('em-gr-1p', kmbDecode(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength)));
    sample('flat');
    documentState.docVer++;
    const P_ = S.x.panel;
    const mk = (k, g, row) => ({ id: uid(), k, r: MODL[k].r, g: g || [], label: '', row });
    S.elec.groups = [1, 2, 3, 4].map(n => ({
      n,
      name: 'гр' + n,
      brk: 'Дифавтомат C16 30 мА',
      cable: 'ВВГнг(А)-LS 3×2,5'
    }));
    const main = mk('mcb4', [], 0);
    const rc = [1, 2, 3, 4].map(n => mk('rcbo', [n], 1));
    P_.auto = false;
    P_.box = 36;
    P_.mods = [main, ...rc, mk('nbus', [], 2), mk('pebus', [], 2)];
    P_.wires = [];
    P_.comb = { 1: '3p' };
    delete P_.feedIn;
    delete P_.combN;
    documentState.docVer++;
    // ---- the run: the comb N over the poles N, the teeth of the phase comb only on the poles L
    let runs = panelCombRuns();
    ok(runs.length === 1 && runs[0].ph === 3, 'one 3P run');
    const c = runs[0];
    ok(c.nx.join() === '1.5,3.5,5.5,7.5', 'the poles N (modules of the row): ' + c.nx);
    ok(c.skip.join() === '1,3,5,7', 'no phase tooth at the poles N: ' + c.skip);
    const mph = panelModPhases();
    ok(
      rc.map(m => mph.get(m.id)).join() === '1,3,2,1',
      'the phases of the teeth of the poles L: ' + rc.map(m => mph.get(m.id))
    );
    // ---- the wires: one N to the comb N, the 3P comb fed once per phase
    let W = panelWires();
    const nIn = W.filter(w => w.c === 'N' && typeof w.b === 'string' && rc.some(m => w.b === `${m.id}|1|t`));
    ok(
      nIn.length === 1 && nIn[0].fi && nIn[0].b === `${rc[0].id}|1|t`,
      'one N wire to the first pole N: ' + nIn.length
    );
    const lIn = W.filter(w => w.c === 'L' && w.fi);
    ok(
      lIn.length === 3 &&
        lIn
          .map(w => w.ph)
          .sort()
          .join() === '1,2,3',
      'the phase comb: one feed per phase'
    );
    // ---- 3D: the bar N above the phase comb, a pin in every pole N
    const draw = () => {
      S.x.panel.cover = false; // the inside is drawn without the cover only (em1)
      const e = { z: 1700, meshes: [] };
      panelMeshes(e);
      return e.meshes;
    };
    let ms = draw();
    const ext = pred => {
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      for (const m of ms)
        if (pred(m))
          for (let i = 0; i < m.pos.length; i += 3)
            for (let a = 0; a < 3; a++)
              ((lo[a] = Math.min(lo[a], m.pos[i + a])), (hi[a] = Math.max(hi[a], m.pos[i + a])));
      return { lo, hi };
    };
    const cn = ms.filter(m => m.tag === 'Шина-гребёнка N (синяя)');
    ok(cn.length > 0, 'the comb N in 3D');
    const ph = ext(m => /^Шина-гребёнка 3P/.test(m.tag)),
      nb = ext(m => m.tag === 'Шина-гребёнка N (синяя)');
    ok(
      nb.hi[2] <= ph.hi[2] + 0.01 && nb.hi[2] > ph.hi[2] - 3,
      'the top of the bar N — not over the housing of the phase comb (out of the duct): ' + nb.hi[2] + ' ' + ph.hi[2]
    );
    ok(
      nb.lo[2] < ph.hi[2] - 13.9 - 8,
      'its pins go down into the windows, 8 mm and more under their face: ' + nb.lo[2]
    );
    const L = panelLayout();
    // the pins: x of the poles N (the terminals), 4 of them
    const pinX = new Set();
    for (const m of cn)
      for (let i = 0; i < m.pos.length; i += 3)
        if (m.pos[i + 2] < ph.lo[2] + 11) pinX.add(Math.round(m.pos[i] * 2) / 2);
    const T = panelTerms(L);
    for (const r of rc) {
      const x = T.get(`${r.id}|1|t`).w3.x;
      ok(
        [...pinX].some(v => Math.abs(v - (x - 2)) < 0.6) && [...pinX].some(v => Math.abs(v - (x + 2)) < 0.6),
        'a pin over the pole N of ' + r.g[0]
      );
    }
    // ---- the feed-in terminals: none with «провод»
    ok(
      feedInPoints().length === 0 && !ms.some(m => /Клемма вводная/.test(m.tag)),
      'no terminals with the choice «провод»'
    );
    const specRows = () => specRowsPriced().filter(r => /Щит/.test(r.sec));
    let rows = specRows();
    const nRow = rows.find(r => /^Шина-гребёнка N \(синяя\) 1P, 12 полюсов/.test(r.name));
    ok(
      nRow && nRow.q === 1 && /отрезки 8 полюс\./.test(nRow.name),
      'the specification: the comb N: ' + rows.map(r => r.name + ' ' + r.q).join(' | ')
    );
    ok(!rows.some(r => /Клемма вводная/.test(r.name)), 'no terminals in the specification');
    // «клемма»: 3 on the phase comb, 1 on the comb N
    P_.feedIn = 'clamp';
    documentState.docVer++;
    const fi = feedInPoints();
    ok(
      fi.filter(f => !f.onN).length === 3 && fi.filter(f => f.onN).length === 1,
      'the terminals: 3 L + 1 N: ' + JSON.stringify(fi.map(f => [f.c, f.ph]))
    );
    ok(
      fi.every(f => f.comb === 3 && f.row === 1),
      'on the 3P comb of row 2'
    );
    ms = draw();
    ok(
      ms.filter(m => m.tag === 'Клемма вводная Feed-in').length > 0 &&
        ms.some(m => m.tag === 'Клемма вводная Feed-in 1P (N)'),
      'the terminals in 3D'
    );
    const fN = ext(m => m.tag === 'Клемма вводная Feed-in 1P (N)');
    const bN = ext(m => m.tag === 'Шина-гребёнка N (синяя)');
    ok(fN.lo[2] < bN.hi[2] && fN.hi[2] > bN.hi[2], 'the terminal N sits on the bar N (its pin into the bar)');
    rows = specRows();
    const f3 = rows.find(r => /^Клемма вводная на шину-гребёнку 3P/.test(r.name)),
      f1 = rows.find(r => /^Клемма вводная на шину-гребёнку 1P/.test(r.name));
    ok(f3 && f3.q === 3 && f1 && f1.q === 1, 'the specification: 3 terminals 3P, 1 terminal 1P');
    ok(
      /Клемма вводная на шину-гребёнку 3P/.test(listHTML()) &&
        /Шина-гребёнка N/.test(listHTML()) &&
        !/ABB/.test(listHTML()),
      'the list of the panel'
    );
    // the front drawing: the blue strip, the terminals, the room above the row grows
    const svg = panelSvgMM(null);
    ok((svg.match(/class="pncombn"/g) || []).length === 1, 'the strip of the comb N');
    ok((svg.match(/class="pnfeed"/g) || []).length === 4, 'four terminals on the drawing');
    const top = pfTop(L);
    near(top[1], 45 + PF_COMB + PF_COMBN + PF_FEED + PF_COMBN, 1e-9, 'the room above row 2');
    near(top[0], 45 + PF_COMB, 1e-9, 'row 1 as before');
    // R14: no wire through a comb; a feed-in terminal stands in the gutter above the row (the room between the rows of 125 mm is short for it,
    // MISSING-ph1.md) — the check sees it (the terminals are boxes of the check), so a wire that passes it is reported, not hidden
    const ck = panelWireClash();
    ok(
      !ck.some(q => q.kind === 'comb' && !/клемма/.test(q.b)),
      'no wire through a comb: ' + JSON.stringify(ck.filter(q => q.kind === 'comb')).slice(0, 300)
    );
    const L3 = panelLayout(),
      d3 = panelDepths(L3);
    const bx = panelBoxes(L3, d3.yM).filter(b => /клемма вводная/.test(b.n));
    ok(
      bx.length === 4 && bx.every(b => b.mods.length === 1),
      'the feed-in terminals are boxes of the clash check: ' + bx.length
    );
    console.log('clashes with the terminals: ' + ck.filter(q => /клемма/.test(q.b)).length);
    // ---- the comb N switched off: an N wire to every device again, all teeth of the phase comb
    P_.combN = false;
    documentState.docVer++;
    runs = panelCombRuns();
    ok(!runs[0].nx.length && !runs[0].skip.length, 'no comb N');
    W = panelWires();
    ok(
      W.filter(w => w.c === 'N' && typeof w.b === 'string' && rc.some(m => w.b === `${m.id}|1|t`)).length === 4,
      'an N wire to every device'
    );
    ok(!draw().some(m => m.tag === 'Шина-гребёнка N (синяя)'), 'no comb N in 3D');
    // the helpers
    near(COMBN.pitch * COMBN.poles, 210, 1e-9, 'BS9 1/12 NA: 12 poles over 210 mm');
    const sp = combNSpec([8, 14], { p3: 0, p1: 2 });
    ok(
      sp.find(r => r.key === 'combN').q === 3 &&
        sp.find(r => r.key === 'feed1').q === 2 &&
        !sp.some(r => r.key === 'feed3'),
      'pieces of 12 poles: 8 → 1, 14 → 2'
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
