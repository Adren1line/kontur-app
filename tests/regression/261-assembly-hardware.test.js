// v59.104: hardware of the assembly instruction — the quantities of the kit and of the steps are those of the hardware list (the same model as the
// hardware calculation sheet and the drilling), and every kind of hardware has a pictogram.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('modern');
    changed();
    const runs = [{ a: P(500, 300), b: P(3100, 300) }];
    const mk = (pr, join) => {
      const e = cwCreate(runs, pr, x => (((x.id = S.nextId++), S.ents.push(x)), x));
      if (join) e.cfg = { ...e.cfg, join };
      documentState.docVer++;
      return furnModel('casework', e.id);
    };
    const byName = rows => {
      const o = {};
      for (const r of rows) o[r.n || r[0]] = Math.round(((o[r.n || r[0]] || 0) + (r.q != null ? r.q : r[1])) * 100) / 100;
      return o;
    };
    // the kit sheet shows exactly the rows of the hardware list (rows with one name are summed)
    const same = (a, b, tag) => {
      for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) ok(Math.abs((a[k] || 0) - (b[k] || 0)) < 0.011, `${tag}: «${k}» ${a[k] || 0} / ${b[k] || 0}`);
    };
    const prods = [];
    for (const pr of ['wardrobe', 'coupe', 'tumba', 'wallcab', 'rack']) for (const j of ['conf', 'minifix']) prods.push([pr + '/' + j, mk(pr, j)]);
    const cab = S.ents.find(e => e.type === 'cab');
    prods.push(['cab', furnModel('cab', cab.id)]);
    for (const [tag, M] of prods) {
      same(byName(asmHwRows(M)), byName(M.hw), tag + ' kit');
      // the steps use each row exactly once: the sum over the steps is the list
      const sum = [];
      for (const st of asmModel(M).steps) sum.push(...st.hw);
      same(byName(sum), byName(M.hw), tag + ' steps');
      // the drilled hardware equals the counted holes
      const holes = k => M.units.reduce((a, U) => a + U.parts.reduce((b, p) => b + (p.holes || []).filter(h => h.k === k && (k === 'cam' || k === 'bolt' || h.f === 'E' || k === 'plate' || k === 'run' || k === 'hdl')).length, 0), 0);
      const row = re => M.hw.filter(h => re.test(h[0])).reduce((a, h) => a + h[1], 0);
      if (M.join === 'minifix') ok(row(/^Эксцентрик/) === holes('cam'), tag + ' cams');
      else ok(row(/^Конфирмат/) === holes('conf'), tag + ' confirmats ' + row(/^Конфирмат/) + '/' + holes('conf'));
      ok(row(/^Евровинт/) === holes('plate') + holes('run'), tag + ' eurovints');
      // pictograms: every row has a specific one
      for (const r of asmHwRows(M)) {
        ok(hwHasIcon(r.k) && r.k !== 'misc', `${tag}: no pictogram for «${r.n}» (${r.k})`);
        ok(/<g transform/.test(hwIcon(r.k, 10, 10, 16)) && !/NaN/.test(hwIcon(r.k, 10, 10, 16)), 'pictogram of ' + r.k);
      }
    }
    // every kind of the catalogue has a drawing
    for (const [k] of HWI_KINDS) ok(hwHasIcon(k), 'pictogram ' + k);
    ok(HWI_KINDS.length >= 40, 'kinds of hardware: ' + HWI_KINDS.length);
    // names of the kinds
    ok(hwKind('Конфирмат 7×50').k === 'conf' && hwKind('Заглушка конфирмата (в цвет ЛДСП)').k === 'confcap', 'confirmat and cap');
    ok(hwKind('Blum CLIP top BLUMOTION 110° (петля + планка)').k === 'hinge' && hwKind('Blum LEGRABOX pure, NL 500 мм').k === 'drawer', 'hinge, drawer');
    ok(hwKind('Эксцентрик Minifix 15 (корпус)').k === 'cam' && hwKind('Шток эксцентрика (под Ø5, ввинчиваемый)').k === 'bolt' && hwKind('Шкант 8×30').k === 'dowel', 'minifix');
    // kitchen: the kit is the list; the step of a module counts the holes of the module
    const kit = S.ents.find(e => e.type === 'kitchen');
    const KM_ = furnModel('kitchen', kit.id);
    same(byName(asmHwRows(KM_)), byName(KM_.hw), 'kitchen kit');
    for (const r of asmHwRows(KM_)) ok(hwHasIcon(r.k) && r.k !== 'misc', `kitchen: no pictogram for «${r.n}»`);
    furnSheets(KM_, null);
    for (const g of KM_._asm.groups) {
      const conf = g.U.parts.reduce((a, p) => a + (p.holes || []).filter(h => h.k === 'conf' && h.f === 'E').length, 0);
      const inSteps = g.steps.reduce((a, s) => a + s.hw.filter(h => h.k === 'conf').reduce((b, h) => b + h.q, 0), 0);
      ok(conf === inSteps, `module ${g.U.no}: confirmats ${inSteps} / ${conf}`);
    }
    // the totals of the kitchen steps are the list
    const legs = KM_._asm.kit.find(s => s.id === 'kbase').hw.find(h => h.k === 'leg');
    ok(legs && legs.q === byName(asmHwRows(KM_))[legs.n], 'legs of the kitchen step = list');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 4).join(' | '));
  }
}, 0);
