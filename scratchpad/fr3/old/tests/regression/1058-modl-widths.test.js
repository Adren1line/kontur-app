// fe2: the widths of the devices of the panel by the documents of the makers (table in «База знаний Контур/10 Производители/Ширины аппаратов щита.md»):
// 25 A 2P contactor 1 module (Schneider iCT, IEK KM; ABB ESB 2 — the property), 4P 40–63 A 3 modules (ABB ESB40/63, Schneider iCT 40 A 4P 54 mm),
// DIN socket 2.5 modules (IEK, ABB M1170, Schneider 45 mm), 1P+N breaker and RCBO 1 or 2 modules (the property, 2 by default — the library models).
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const T = {
      cont: [1, [1, 2]],
      cont4: [3, null],
      dinsock: [2.5, null],
      mcb1n: [2, [1, 2]],
      rcbo: [2, [1, 2]],
      mcb1: [1, null],
      mcb2: [2, null],
      mcb3: [3, null],
      mcb4: [4, null],
      main2: [2, null]
    };
    for (const [k, [w, wv]] of Object.entries(T)) {
      ok(MODL[k].w === w, `${k}: ${MODL[k].w} modules, by the table ${w}`);
      ok(
        JSON.stringify(MODL[k].wv || null) === JSON.stringify(wv),
        `${k}: the choice of widths ${JSON.stringify(MODL[k].wv)}`
      );
    }
    ok(
      modW({ k: 'mcb1n' }) === 2 && modW({ k: 'mcb1n', wd: 1 }) === 1 && modW({ k: 'mcb1n', wd: 3 }) === 2,
      'the property: allowed values only'
    );
    ok(modW({ k: 'mcb1', wd: 2 }) === 1, 'a kind without the choice ignores the property');
    // the layout follows the property
    S.x.panel.box = 0;
    const mk = (k, wd) => ({ id: uid(), k, r: '', g: [], label: '', ...(wd ? { wd } : {}) });
    S.x.panel.mods = [mk('main2'), mk('mcb1n'), mk('mcb1n', 1), mk('dinsock'), mk('cont'), mk('cont', 2)];
    const L = panelLayout();
    const its = L.rowsL.flatMap(R => R.items);
    ok(its.map(i => i.w).join() === '2,2,1,2.5,1,2', 'widths in the layout: ' + its.map(i => i.w));
    ok(panelSize().used === 10.5, 'used modules ' + panelSize().used);
    // the places of neighbours do not overlap (2.5 modules)
    for (const R of L.rowsL)
      for (let i = 1; i < R.items.length; i++)
        ok(
          Math.abs(R.items[i].x - (R.items[i - 1].x + R.items[i - 1].w)) < 1e-9 || R.items[i].m.row != null,
          'neighbours in a row'
        );
    const T2 = panelTerms(L);
    const sock = its.find(i => i.m.k === 'dinsock');
    ok(T2.has(`${sock.m.id}|2|t`) && !T2.has(`${sock.m.id}|3|t`), 'the DIN socket has three terminals (L, N, PE)');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 0);
