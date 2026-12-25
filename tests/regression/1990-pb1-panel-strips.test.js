// pb1 (the owner, 2026-12-24): the terminals N / PE of the panel lie along the rail — a row of terminals (the default), quick blocks, open bars under the last row. Panels of 24, 36 and 48 modules, 1 and
// 3 phases, on the wall and in it: nothing crosses in sight, nothing touches, two wires in a clamp of a device at most, one in a terminal; the parts are counted; a project with the old upright bars opens
// with terminals in their place once and loses nothing; no room — the terminals are not drawn and the panel offers what to do, nothing changes by itself.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    // the cables of the panel are stubs: the plan is empty
    S.ents.length = 0;
    documentState.docVer++;
    const P_ = () => S.x.panel,
      rep = (a, n) => Array.from({ length: n }, () => a);
    const scene = (box, ph3, bars, mix, o = {}) => {
      S.elec.groups = mix.map((b, i) => ({
        n: i + 1,
        name: 'Г' + (i + 1),
        brk: b,
        cable: b.includes('32') ? 'ВВГнг(А)-LS 3×6' : i % 3 ? 'ВВГнг(А)-LS 3×2,5' : 'ВВГнг(А)-LS 3×1,5'
      }));
      Object.assign(P_(), {
        box,
        mount: o.mount || 'surface',
        cover: false,
        door: 'none',
        autoW: true,
        wires: [],
        comb: {},
        feedIn: '',
        duct: undefined,
        combN: undefined,
        bars,
        head: { relay: !o.small, uzoF: !o.small, surge: false, meter: false, ph3 }
      });
      buildPanel();
      return panelLayout();
    };
    const U = 'C16 УЗО',
      D = 'Диф C16',
      MIX = {
        '24 1': [...rep(U, 4), 'C32', 'C10'],
        '24 3': [...rep(U, 3), 'C10'],
        '36 1': [...rep(U, 7), D, 'C32', 'C10'],
        '36 3': [...rep(U, 5), D, 'C32', 'C10'],
        '48 1': [...rep(U, 8), D, D, 'C32', ...rep('C10', 3)],
        '48 3': [...rep(U, 8), D, 'C32', ...rep('C10', 3)]
      };
    const clean = (L, nm) => {
      const X = panelFrontCross(L),
        C = panelWireClash(L);
      ok(!X.length, `${nm}: ${X.length} crossings: ` + JSON.stringify(X[0]));
      ok(!C.length, `${nm}: touches: ` + C.map(q => q.msg).join(' | '));
    };
    let placed = 0;
    for (const mount of ['surface', 'flush'])
      for (const [key, mix] of Object.entries(MIX))
        for (const bars of ['row', 'quick', 'open']) {
          const [box, ph] = key.split(' ').map(Number),
            nm = `${mount}, ${box} modules, ${ph} ph, ${bars}`,
            L = scene(box, ph === 3, bars, mix, { mount });
          clean(L, nm);
          const T = panelTerms(L),
            W = panelWires(L),
            at = new Map();
          for (const w of W) for (const e of [w.a, w.b]) if (typeof e === 'string') at.set(e, (at.get(e) || 0) + 1);
          for (const e of at.keys()) ok(T.has(e), `${nm}: a wire to a clamp that does not exist: ${e}`);
          for (const [e, n] of at) ok(n <= (T.get(e).bus ? 1 : 2), `${nm}: ${n} wires in the clamp ${e}`);
          // nothing stands across the rail, nothing goes out of its row
          for (const R of L.rowsL) for (const it of R.items) ok(R.bar || it.x + it.w <= L.per + 1e-6, nm + ': out of the row');
          if (L.unplaced.length) {
            const q = panelChecks().find(c => c.lvl === 'bad' && /не хватает|не помещаются под/.test(c.t));
            ok(q && q.acts.length, nm + ': no room — said, with the ways out');
            ok(!L.rowsL.some(R => R.items.some(it => L.unplaced.includes(it.m))), nm + ': not drawn');
            continue;
          }
          placed++;
          // every line with one pole has its N at the terminals, every line — its PE
          const lines = P_().mods.filter(m => dinRole(m.k, 'brk') && (m.g || []).length),
            ends = k => W.filter(w => w.b && w.b.exit && typeof w.a === 'string' && T.get(w.a).bus && T.get(w.a).m.k === k).length;
          ok(ends('pebus') === lines.length, `${nm}: PE of the lines ${ends('pebus')} of ${lines.length}`);
          ok(ends('nbus') === lines.filter(m => modPoles(m.k, modW(m)) === 1).length, nm + ': N of the lines');
        }
    ok(placed >= 28, 'panels with the terminals in place: ' + placed);

    // ---- the check itself (1185): a wire through a device is found, a wire has the diameter of its section
    {
      const R = wirePaths3D(panelLayout(), 0, panelDepths(panelLayout()).yM),
        dv = R.boxes.find(b => b.kind === 'device'),
        mid = [0, 1, 2].map(k => (dv.lo[k] + dv.hi[k]) / 2),
        A = R.paths[0];
      const line = [[mid[0], mid[1], mid[2] - 10], [mid[0], mid[1], mid[2] + 10]],
        bad = pathsClash({ ...R, paths: [{ ...A, w: { ...A.w, a: { exit: { x: 9 } }, b: { exit: { x: 8 } } }, pts: line, R: line }] });
      ok(bad.some(c => c.kind === 'device'), 'a wire through a device is found');
      ok(R.paths.every(p => Math.abs(p.r - wireDia(p.mm) / 2) < 1e-9) && wireDia(6) > wireDia(2.5) && wireDia(1.5) < wireDia(2.5), 'the radius follows the section');
    }

    // ---- the parts of a row of terminals: 6 lines behind one device
    S.elec.groups = [];
    let id = 0;
    const mk = (k, r, g) => ({ id: 'q' + id++, k, r, g: g || [], label: '' }),
      six = () => [mk('main2', 'C40'), ...Array.from({ length: 6 }, (_, i) => mk('mcb1', 'C16', [i + 1])), mk('nbus', ''), mk('pebus', '')];
    Object.assign(P_(), { box: 24, mount: 'surface', auto: false, bars: 'row', mods: six() });
    const parts = () => Object.fromEntries(stripParts().map(q => [q.art, q.q]));
    let q = parts();
    const n25 = q['ЭМ-КЛ-N-2,5'],
      feed = q['ЭМ-КЛ-N-6'] || q['ЭМ-КЛ-N-16'];
    ok(n25 === 6 && feed === 1 && q['ЭМ-КЛ-PE-2,5'] === 6, 'six terminals N and PE and the feed: ' + JSON.stringify(q));
    ok(q['ЭМ-КЛ-ФК'] === 4, 'two stops a row: ' + q['ЭМ-КЛ-ФК']);
    ok(q['ЭМ-КЛ-КР-6'] === 2 && !q['ЭМ-КЛ-КР-2,5'], 'a plate at the open side of each row: ' + JSON.stringify(q));
    ok(q['ЭМ-КЛ-ПМ-2,5-5'] === 1 && q['ЭМ-КЛ-ПМ-2,5-2'] === 1, 'the jumpers of six terminals — 5 and 2: ' + JSON.stringify(q));
    const spec = () => specRowsPriced().filter(r => /Щит/.test(r.sec));
    addEnt({ type: 'dev', kind: 'panel', p: P(1500, 0), rot: 0, z: 1700, layer: 'Электрика' });
    ok(spec().find(r => /ЭМ-КЛ-PE-2,5$/.test(r.name)).q === 6, 'the specification: ' + spec().map(r => r.name + ' ' + r.q).join(' | '));
    ok(!spec().some(r => /iek|wago|hager|ШН-|Шина N на DIN/i.test(r.name)), 'no maker, no old bars');
    ok(/ЭМ-КЛ-ФК/.test(listHTML()), 'the list of the panel');
    P_().bars = 'quick';
    q = parts();
    ok(Object.keys(q).length === 2 && Object.keys(q).every(k => /^ЭМ-БК-(N|PE)-Б\d+$/.test(k)), 'the quick blocks: ' + JSON.stringify(q));
    P_().bars = 'open';
    q = parts();
    ok(q['ЭМ-ШО-N-8'] === 1 && q['ЭМ-ШО-PE-8'] === 1, 'the open bars: ' + JSON.stringify(q));
    ok(panelLayout().rowsL.filter(R => R.bar).length > 0 && !panelLayout().unplaced.length, 'under the last row');
    // the drawing: every kind is drawn, PE — yellow-green
    for (const b of ['row', 'quick', 'open']) {
      P_().bars = b;
      const s = panelSvgMM();
      ok(/data-mi=/.test(s) && s.length > 4000, b + ': the drawing');
      // (1182) the colour by the role: N — blue, PE — yellow-green / green with yellow stripes
      const ms = [];
      panelMeshes({ z: 1700, meshes: ms });
      const col = re => new Set(ms.filter(m => re.test(m.tag || '')).map(m => (typeof m.color === 'string' ? m.color : '#' + Array.from(m.color).map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join(''))));
      const roles = libModelInfo({ row: 'em-kl-25', quick: 'em-bk-b14', open: 'em-sho-8' }[b]).meta.colors,
        T_ = { row: 'Клеммы ', quick: 'Клеммный блок ', open: 'Шина открытая ' }[b];
      for (const k of ['N', 'PE']) ok(col(new RegExp('^' + T_ + k + '$')).has(roles[k].ins), `${b}: the colour of ${k}: ${[...col(new RegExp('^' + T_ + k + '$'))]} vs ${roles[k].ins}`);
      ok(roles.N.ins !== roles.PE.ins, b + ': two colours');
    }

    // ---- an old project: upright bars, a wire drawn by hand to a screw of each
    P_().bars = 'row';
    const mods = six().map((m, i) => ({ ...m, row: i > 6 ? 1 : 0, label: m.k === 'nbus' ? 'Шина N' : '' })),
      nb = mods.find(m => m.k === 'nbus').id,
      pb = mods.find(m => m.k === 'pebus').id,
      b1 = mods[1].id;
    Object.assign(P_(), { mods, wires: [{ a: b1 + '|0|b', b: nb + '|5|bus', c: 'N' }, { a: b1 + '|0|b', b: pb + '|4|bus', c: 'PE' }] });
    delete P_().bars;
    const old = snapshot(),
      groups = JSON.stringify(mods.map(m => [m.id, m.k, m.r, m.g]));
    restore(old);
    ok(P_().bars === 'row', 'the bars became a row of terminals');
    ok(JSON.stringify(P_().mods.map(m => [m.id, m.k, m.r, m.g])) === groups, 'the devices and the lines stay');
    ok(P_().mods.find(m => m.k === 'nbus').label === 'Клеммы N', 'the label');
    ok(P_().wires[0].b === nb + '|11|bus' && P_().wires[1].b === pb + '|8|bus', 'the wires drawn by hand go to the terminals of the same numbers: ' + JSON.stringify(P_().wires));
    const T = panelTerms(panelLayout());
    ok(P_().wires.every(w => T.has(w.a) && T.has(w.b)), 'their terminals are there');
    const once = JSON.stringify(P_());
    restore(snapshot());
    ok(JSON.stringify(P_()) === once, 'the second opening changes nothing');

    // ---- a small panel: no room for the terminals
    const L = scene(4, false, 'row', ['C16'], { small: true }),
      was = JSON.stringify(P_());
    ok(L.box === 4 && L.unplaced.length === 2, 'four modules: ' + L.box + ' ' + L.unplaced.length);
    const c = panelChecks().find(e => /не хватает/.test(e.t));
    ok(c && /в щите на 4/.test(c.t) && c.acts.some(a => /^Щит больше/.test(a.l)), 'the way out: ' + JSON.stringify(c));
    ok(JSON.stringify(P_()) === was, 'nothing changes by itself');
    c.acts.find(a => /^Щит больше/.test(a.l)).run();
    ok(P_().box > 4 && !panelLayout().unplaced.length, 'a bigger panel takes them: ' + P_().box);
    clean(panelLayout(), 'the bigger panel');
    // the enclosure chosen by the program has the place for the terminals
    P_().box = 0;
    ok(!panelLayout().unplaced.length, 'the enclosure by itself: ' + panelLayout().box);
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
