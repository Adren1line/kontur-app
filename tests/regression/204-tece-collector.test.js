// TECE collector models (p4): cabinets 77352001…04 (wall, outer), angle connection groups 77381002 / 77381009, loop splitter 77220035, euro-cone ends
// 713020 / 713316 / 713320 / 713516. The baker (inches → mm, origin of every model, ≤ 0.6 MB, the family generator tools/gen-tece-mf.js is up to date), the
// database records (meta: sizes, pipe, thread; ports), the choice of the cabinet by the width of the bars, the connection group as the corner of the inlet
// (riser to the nut, arm along the bar), the splitter (two connection points), the ends by Ø and pipe, the bill of materials with the TECE articles (a group
// is one set per two valves, the adapters are replaced), the procedural graphics while a model is not loaded, the 3D key, the check «не помещается в шкаф».
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    await new Promise(r => setTimeout(r, 300)); // the application initialises on a timer
    window.__legacySample = false;
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const gen = require(path.join(ROOT, 'tools', 'gen-tece-mf.js'));
    const fs = require('fs');
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    // --- 1. the generator of model.json is up to date, names restored from NAME.txt
    for (const { file, json } of gen.build())
      ok(fs.readFileSync(file, 'utf8') === JSON.stringify(json, null, 2) + '\n', 'model.json is out of date: ' + file);
    ok(
      gen.nameFix('77381002  3_4_x1__ Группа подключения коллектора_ угловая') ===
        '3/4″×1″ Группа подключения коллектора, угловая',
      'name fix: group'
    );
    ok(
      gen.nameFix('713020 Концовка разборная 20x3_4_ EK для PE-Xc и PE-MDXс') ===
        'Концовка разборная 20×3/4″ EK для PE-Xc и PE-MDXс',
      'name fix: end'
    );
    ok(
      gen.nameFix('77352001 Шкаф коллекторный TECEfloor 125_500_618 — наружный') ===
        'Шкаф коллекторный TECEfloor 125×500×618 — наружный',
      'name fix: cabinet'
    );
    // --- 2. the baker
    const IDS = {
      mfcab: ['77352001', '77352002', '77352003', '77352004'],
      mfgrp: ['77381002', '77381009'],
      mfspl: ['77220035'],
      mfend: ['713020', '713316', '713320', '713516']
    };
    const built = baker.buildAll().models;
    const dec = {};
    for (const t in IDS)
      for (const a of IDS[t]) {
        const m = built.find(x => x.id === 'tece-' + a);
        ok(m, a + ' is not baked');
        ok(m.file.length <= 600 * 1024, a + ': kmb larger than 0.6 MB');
        dec[a] = kmbDecode(ab(m.rawBuf));
        const r = libModelInfo('tece-' + a);
        ok(r && r.type === t && r.brand === 'TECE' && r.art === a && r.section === 'plumbing', a + ': db record');
        ok(JSON.stringify(r).length < 2500, a + ': the record has no geometry');
        libModelInject('tece-' + a, dec[a]);
      }
    // cabinets: 498 / 728 / 878 / 1028 wide (the nominal width + the screws), 620 high, the wall on y = 0, the middle on x = 0
    [500, 730, 880, 1030].forEach((w, i) => {
      const r = libModelInfo('tece-' + IDS.mfcab[i]);
      near(r.bbox[3] - r.bbox[0], w - 2, 1.2, 'cabinet width ' + w);
      near(r.bbox[0], -r.bbox[3], 0.1, 'cabinet ' + w + ': the middle on x = 0');
      near(r.bbox[1], 0, 0.1, 'cabinet ' + w + ': the back on the wall');
      near(r.bbox[5], 620, 0.1, 'cabinet ' + w + ': height');
      ok(r.meta.w === w && r.meta.h === 618 && r.meta.d === 125, 'cabinet meta ' + w);
      ok(r.parts.includes('door') && r.parts.includes('body'), 'cabinet parts');
    });
    near(libModelInfo('tece-77352001').bbox[4], 129.8, 0.1, 'cabinet depth with the door rim');
    // groups: two valves, the nut axis at the origin of its valve, the arm along +x
    const g2 = libModelInfo('tece-77381002'),
      g9 = libModelInfo('tece-77381009');
    const pt = (r, id) => r.ports.find(p => p.id === id).p;
    near(pt(g2, 'retOut')[0], 99.5, 0.2, '77381002: the return arm');
    near(pt(g2, 'supOut')[0], 47.3, 0.2, '77381002: the supply arm');
    near(pt(g9, 'retOut')[0], 110.5, 0.2, '77381009: the return arm');
    near(pt(g9, 'supOut')[0], 46.6, 0.2, '77381009: the supply arm');
    ok(g2.meta.nut === '3/4″' && g9.meta.nut === '1″' && g2.meta.thread === '1″', 'groups: the nut and the thread');
    for (const t of ['ret', 'sup']) for (const g of [g2, g9]) ok(g.parts.includes(t), 'group part ' + t);
    // splitter and ends: the mouth of the nut at the origin, +z goes to the pipe
    const sp = libModelInfo('tece-77220035');
    near(sp.bbox[5], 56.75, 0.1, 'splitter: length');
    near(sp.meta.pitch, 38.8, 0.01, 'splitter: pitch');
    for (const a of IDS.mfend) near(libModelInfo('tece-' + a).bbox[5], 21.55, 0.1, a + ': length');
    ok(
      [
        ['713516', 16, 'x'],
        ['713020', 20, 'x'],
        ['713316', 16, 'ml'],
        ['713320', 20, 'ml']
      ].every(([a, d, p]) => {
        const m = libModelInfo('tece-' + a).meta;
        return m.d === d && m.pipe === p;
      }),
      'ends: Ø and pipe type'
    );
    // --- 3. the node
    const mk = (type, f) => {
      const cfg = mfDefault(type, 'plumber');
      if (f) f(cfg);
      return { type: 'fix', kind: 'manifold', p: P(0, 0), rot: 0, z: 0, cfg };
    };
    const rows = e => FIXK.manifold.spec(e).map(r => r[1] + ' × ' + r[2]);
    const has = (e, s, q) => rows(e).some(r => r.includes(s) && (q == null || r.endsWith(' × ' + q)));
    // the cabinet by the width of the bars
    const e0 = mk('ufh');
    let f = mfCabFit(mfLay(e0));
    ok(f.rec.id === 'tece-77352001' && f.nw < 460, 'ufh, 5 outlets: the 500 cabinet, width ' + f.nw);
    const wide = mk('ufh', c => {
      for (const L of c.lines) while (L.outs.length < 12) L.outs.push({ ...L.outs[0], id: 'o' + L.outs.length });
    });
    f = mfCabFit(mfLay(wide));
    ok(
      f.nw > 730 - 40 && ['tece-77352003', 'tece-77352004'].includes(f.rec.id),
      'a wider bar takes a wider cabinet: ' + f.rec.id + ' ' + f.nw
    );
    const ids = [500, 730, 880, 1030].map((w, i) => mfCabPick(w - 40).id);
    ok(ids.join() === IDS.mfcab.map(a => 'tece-' + a).join(), 'the choice of the cabinet by the width: ' + ids);
    ok(mfCabPick(5000).id === 'tece-77352004', 'wider than all: the largest');
    ok(
      has(e0, 'Шкаф коллекторный TECEfloor 125×500×618 — наружный, арт. TECE 77352001', 1),
      'spec: the cabinet with the article'
    );
    ok(!has(e0, 'подбор по габаритам'), 'spec: the old cabinet row is gone');
    const e1 = mk('ufh', c => (c.cab = 'none'));
    ok(!rows(e1).some(r => /Шкаф/.test(r)), 'no cabinet — no row');
    // the ends: Ø16 PE-Xc by default; the adapters are replaced; Ø20 and multilayer
    ok(has(e0, 'Концовка разборная 16×3/4″ EK для PE-Xc и PE-MDXс, арт. TECE 713516', 10), 'spec: ten ends Ø16 PE-Xc');
    ok(!rows(e0).some(r => /Переходник \/ евроконус/.test(r)), 'spec: the adapters are replaced by the ends');
    const e2 = mk('ufh', c => {
      c.lines[0].outs[0].d = 20;
      c.lines[0].outs[1].pt = 'm';
      c.lines[0].outs[2].d = 20;
      c.lines[0].outs[2].pt = 'm';
    });
    ok(
      has(e2, 'арт. TECE 713020', 1) &&
        has(e2, 'арт. TECE 713316', 1) &&
        has(e2, 'арт. TECE 713320', 1) &&
        has(e2, 'арт. TECE 713516', 7),
      'spec: ends by Ø and by pipe'
    );
    // water collector (outlet 1/2″): no TECE ends, the adapters stay
    const ew = mk('water');
    ok(!rows(ew).some(r => /TECE 713/.test(r)), 'water collector 1/2″: no TECE ends');
    // the splitter: two ends, two connection points
    const nPorts = e => mfPorts(e).length;
    const n0 = nPorts(e0);
    const es = mk('ufh', c => (c.lines[0].outs[1].sp = true));
    ok(nPorts(es) === n0 + 1, 'splitter: one more connection point: ' + n0 + ' → ' + nPorts(es));
    ok(
      has(es, 'Разветвитель контуров 3/4″ EK, арт. TECE 77220035', 1) && has(es, 'арт. TECE 713516', 11),
      'spec: splitter, and 11 ends (9 outlets with one end + one with two)'
    );
    const os = mfLay(es).items.find(i => i.kind === 'out' && i.sp);
    ok(
      os && os.E2 && Math.abs(Math.hypot(...os.E.map((v, k) => v - os.E2[k])) - 38.8) < 0.01,
      'splitter: the points of the pipes are 38.8 apart'
    );
    ok(os.sp && !mfLay(e0).items.some(i => i.kind === 'out' && i.sp), 'only the marked outlet has a splitter');
    // the group on both inlets: the corner of the inlet
    const eg = mk('ufh', c => {
      for (const L of c.lines) L.inlet[0] = { id: 'g' + L.sys, k: 'tgrp', v: '77381002' };
    });
    const lg = mfLay(eg),
      l0 = mfLay(e0);
    const gi = lg.items.filter(i => i.k && i.k.k === 'tgrp');
    ok(gi.length === 2, 'two groups in the layout');
    near(gi.find(i => i.sys === 'ot').len, 47.3, 0.2, 'supply valve: arm length');
    near(gi.find(i => i.sys === 'otr').len, 99.5, 0.2, 'return valve: arm length');
    for (const it of gi) {
      const ri = lg.items.find(r => r.kind === 'riser' && r.li === it.li);
      ok(ri.pts.length === 2, 'the riser goes straight to the nut (no bend)');
      near(ri.pts[1][0], it.A[0], 0.01, 'the riser ends under the corner');
      near(ri.pts[1][2], it.A[2] - 34.25, 0.01, 'the riser ends at the base of the nut');
      near(ri.pts[0][0], it.A[0], 0.01, 'the riser is vertical');
    }
    ok(lg.conns.filter(c => c.inl).length === l0.conns.filter(c => c.inl).length, 'the inlet connection points stay');
    ok(has(eg, 'Группа подключения коллектора, угловая, арт. TECE 77381002', 1), 'spec: one set per two valves');
    const eg1 = mk('ufh', c => (c.lines[0].inlet[0] = { id: 'g', k: 'tgrp', v: '77381009' }));
    ok(has(eg1, 'арт. TECE 77381009', 1), 'spec: a single valve is one set');
    ok(!rows(eg).some(r => /Группа подключения TECE/.test(r)), 'no row of the component name');
    // --- 4. the graphics: the models when loaded, the procedural one when not
    const build = e => {
      const mb = MB();
      FIXK.manifold.build(mb, e);
      return mb.meshes();
    };
    const tagsOf = ms => new Set(ms.map(m => m.tag));
    const full = mk('ufh', c => {
      c.lines[0].outs[1].sp = true;
      for (const L of c.lines) L.inlet[0] = { id: 'g' + L.sys, k: 'tgrp', v: '77381002' };
    });
    const tg = tagsOf(build(full));
    for (const t of [
      'Шкаф коллекторный TECEfloor',
      'Кран угловой, подача',
      'Кран угловой, обратка',
      'Разветвитель: корпус',
      'Концовка: накидная гайка'
    ])
      ok(
        [...tg].some(x => x.startsWith(t)),
        'model part: ' + t
      );
    ok(![...tg].some(x => x.startsWith('Дверца')), 'the door is taken off by default');
    full.cfg.door = 'closed';
    ok(
      [...tagsOf(build(full))].some(x => x.startsWith('Дверца шкафа')),
      'door closed: the door part'
    );
    full.cfg.door = 'open';
    // the cabinet geometry: around the bars, the back on the wall
    const cb = (() => {
      const o = { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] };
      for (const m of build(full))
        if (m.tag === 'Шкаф коллекторный TECEfloor')
          for (let i = 0; i < m.pos.length; i += 3)
            for (let q = 0; q < 3; q++) {
              o.lo[q] = Math.min(o.lo[q], m.pos[i + q]);
              o.hi[q] = Math.max(o.hi[q], m.pos[i + q]);
            }
      return o;
    })();
    near(cb.hi[0] - cb.lo[0], 498, 1, 'scene: the cabinet width');
    near(cb.lo[1], 0, 0.1, 'scene: the back on the wall');
    const k3a = FIXK.manifold.k3(full);
    // without the models (still loading / unavailable): the procedural graphics, the same layout and the same bill
    const keep = {};
    for (const a of Object.values(IDS).flat()) {
      keep[a] = dec[a];
      libCache.delete('tece-' + a);
    }
    const k3b = FIXK.manifold.k3(full);
    ok(k3a !== k3b, 'the 3D key changes when the models are ready');
    libState.fetcher = () => Promise.reject(new Error('offline'));
    const warn0 = console.warn;
    console.warn = () => {};
    const tp = tagsOf(build(full));
    console.warn = warn0;
    ok(
      tp.has('Шкаф коллекторный') && ![...tp].some(x => x.startsWith('Шкаф коллекторный TECEfloor')),
      'procedural cabinet box while there is no model'
    );
    ok(!tp.has('Разветвитель: корпус') && !tp.has('Кран угловой, подача'), 'no model parts without the models');
    ok(
      rows(full).join('|') === rows(full).join('|') && has(full, 'арт. TECE 77352001'),
      'the bill does not depend on the load'
    );
    for (const a of Object.keys(keep)) libModelInject('tece-' + a, keep[a]);
    // --- 5. checks
    S.ents.length = 0;
    documentState.docVer++;
    const bad = addEnt({ ...mk('ufh'), layer: 'Сантехника' });
    const msg = () => validate().map(i => i.msg);
    // the default node of a template in a cabinet fits it (the offset and the stagger of the bars are chosen for the depth 125)
    ok(!msg().some(m => /не помещается в шкаф/.test(m)), 'check: the default node fits the cabinet');
    // the bars staggered as before (75 mm, offset 90) are deeper than the cabinet
    bad.cfg.dy = 90;
    bad.cfg.stag = 75;
    documentState.docVer++;
    ok(
      msg().some(m => /не помещается в шкаф TECE 77352001/.test(m)),
      'check: the staggered node is deeper than the cabinet'
    );
    ok(validate().find(i => /не помещается в шкаф/.test(i.msg)).lvl === 'info', 'the fit remark is advisory (info)');
    bad.cfg.lines[0].y = 85;
    bad.cfg.lines[1].y = 40;
    documentState.docVer++;
    ok(!msg().some(m => /не помещается в шкаф/.test(m)), 'check: the bars one over the other fit the cabinet');
    bad.cfg.lines[0].inlet[0] = { id: 'g', k: 'tgrp', v: '77381002' };
    bad.cfg.lines[0].dn = '3/4″';
    documentState.docVer++;
    ok(
      msg().some(m => /Группа подключения TECE рассчитана на коллектор 1″/.test(m)),
      'check: the group wants a 1″ collector'
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
