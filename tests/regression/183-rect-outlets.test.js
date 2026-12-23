// v59.81: rectangular outlets of the machines — the form (round Ø / rectangular W×H) and the sizes of every spigot in the
// properties, the model's catalogue sizes by default; the ducts follow (a rigid one takes the section or gets a
// transition, a hose on a rectangular spigot gets the adapter «rectangle → round»); the fittings of rectangular ducts as
// parts (reducer, rectangle–round, jog, elbow, tee, cap, flange adapter) with the specification row and ζ
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ents.length = 0;
    documentState.docVer++;
    S.ceil = 2700;
    S.vent = defaultVent();
    S.sel = new Set();
    const lay = ensureLayer('Вентиляция');
    const specRows = () => {
      const rows = [];
      for (const e of S.ents)
        if (XT[e.type] && XT[e.type].spec) XT[e.type].spec(e, (s_, k, init) => rows.push(init.name));
      return rows;
    };
    // the same path as the properties panel: the follow-up of the ducts at the spigots included
    const setProp = (e, p, v) => {
      const tok = XT[e.type].portsOf ? XT[e.type].portsOf(e) : null;
      setPathX(e, p, v);
      if (XT[e.type].onSet) XT[e.type].onSet(e, p, v);
      if (tok && XT[e.type].followPorts) XT[e.type].followPorts(e, tok);
      documentState.docVer++;
    };
    const main = addEnt({
      type: 'duct',
      shape: 'round',
      d: 250,
      w: 250,
      hh: 250,
      pts: [P(4000, -3000), P(4000, 3000)],
      z: 2600,
      sys: 'П1',
      mat: 'Оцинкованная сталь',
      ins: 0,
      layer: lay
    });
    // 1. an air handling unit: round by the catalogue, the form of a spigot changed in the properties
    const ahu = addEnt({
      type: 'hvu',
      kind: 'ahu',
      p: P(1000, 0),
      rot: 0,
      model: 'komf-r700f',
      flow: 535,
      sysS: 'П1',
      sysE: 'В1',
      layer: lay
    });
    const sup = () => hvSpigots(ahu).find(q => q.role === 'sup');
    ok(!sup().shape && sup().d === 250, 'round Ø250 by the catalogue');
    const stub = addEnt({
      type: 'duct',
      shape: 'round',
      d: 250,
      w: 250,
      hh: 250,
      pts: [P(sup().p[0], sup().p[1]), P(sup().p[0] + 300, sup().p[1])],
      z: sup().p[2],
      sys: 'П1',
      mat: 'Оцинкованная сталь',
      ins: 0,
      layer: lay
    });
    documentState.docVer++;
    setProp(ahu, 'sp.sup.shape', 'rect');
    ok(
      sup().shape === 'rect' && sup().w > 0 && sup().hh > 0,
      'the spigot became rectangular: ' + JSON.stringify(ahu.sp)
    );
    setProp(ahu, 'sp.sup.w', 600);
    setProp(ahu, 'sp.sup.h', 300);
    ok(sup().w === 600 && sup().hh === 300, 'sizes 600×300');
    ok(
      stub.shape === 'rect' && stub.w === 600 && stub.hh === 300,
      'a short rigid stub takes the section of the spigot'
    );
    ok(XT.hvu.build3(ahu).children.length, '3D of the unit with a rectangular spigot');
    XT.hvu.draw(ahu, '#fff', {}, false);
    ok(/600×300/.test(XT.hvu.panel(ahu)), 'the panel shows the section');
    ok(
      specRows().some(r => /Вставка гибкая \(антивибрационная\) 600×300/.test(r)),
      'the spigot insert in the spec'
    );
    // a long rigid duct keeps its section: a transition appears
    stub.pts = [P(sup().p[0], sup().p[1]), P(sup().p[0] + 150, sup().p[1]), P(sup().p[0] + 150, 1500), P(3000, 1500)];
    stub.shape = 'round';
    stub.d = stub.w = stub.hh = 250;
    documentState.docVer++;
    const tr = ductTransitions(stub);
    ok(
      tr.length === 1 && tr[0].s2.shape === 'rect' && /600×300\/Ø250/.test(tr[0].name),
      'transition: ' + JSON.stringify(tr.map(t => t.name))
    );
    // back to round: the form of the stub follows
    S.ents.splice(S.ents.indexOf(stub), 1);
    const stub2 = addEnt({
      type: 'duct',
      shape: 'rect',
      d: 600,
      w: 600,
      hh: 300,
      pts: [P(sup().p[0], sup().p[1]), P(sup().p[0] + 300, sup().p[1])],
      z: sup().p[2],
      sys: 'П1',
      mat: 'Оцинкованная сталь',
      ins: 0,
      layer: lay
    });
    documentState.docVer++;
    setProp(ahu, 'sp.sup.shape', 'round');
    ok(!sup().shape && stub2.shape === 'round' && stub2.d === sup().d, 'back to round: the stub is round');
    S.ents.splice(S.ents.indexOf(stub2), 1);
    // catalogue models with rectangular spigots
    const ahu2 = addEnt({
      type: 'hvu',
      kind: 'ahu',
      p: P(1000, 2500),
      rot: 0,
      model: 'typ-rec1000',
      flow: 1000,
      sysS: 'П1',
      sysE: 'В1',
      layer: lay
    });
    const s2 = hvSpigots(ahu2);
    ok(
      s2.every(q => q.shape === 'rect' && q.w === 500 && q.hh === 250),
      'the model gives 500×250 at every spigot'
    );
    // a silencer and a plenum
    const sil = addEnt({
      type: 'hvu',
      kind: 'sil',
      p: P(-2000, 0),
      rot: 0,
      d: 250,
      L: 900,
      sys: 'П1',
      z: 2500,
      layer: lay
    });
    setProp(sil, 'sp.io.shape', 'rect');
    ok(
      hvSpigots(sil).every(q => q.shape === 'rect'),
      'rectangular silencer'
    );
    ok(
      XT.hvu.build3(sil).children.length && specRows().some(r => /Шумоглушитель прямоугольный \d+×\d+\/900/.test(r)),
      'its 3D and spec'
    );
    // 2. a ducted air conditioner: the outlet from the catalogue
    const ac = addEnt({
      type: 'ac',
      kind: 'duct',
      p: P(-3000, 2500),
      rot: 0,
      model: 'midea-mtiu18',
      cap: 5.28,
      flow: 911,
      layer: lay
    });
    const asup = () => acSpigots(ac).find(q => q.role === 'sup');
    ok(
      asup().shape === 'rect' && asup().w === 700 && asup().hh === 150,
      'outlet by the catalogue: ' + asup().w + '×' + asup().hh
    );
    setProp(ac, 'model', 'midea-mti24');
    ok(asup().w === 926 && asup().hh === 175, 'another model — the flange of its drawing: ' + asup().w + '×' + asup().hh);
    setProp(ac, 'sw', 1000);
    setProp(ac, 'sh', 200);
    ok(asup().w === 1000 && asup().hh === 200, 'the flange 1000×200 set in the properties');
    // 3. hoses: a hose on a rectangular spigot gets the adapter
    S.ents.length = 0;
    documentState.docVer++;
    const m2 = addEnt({
      type: 'duct',
      shape: 'round',
      d: 250,
      w: 250,
      hh: 250,
      pts: [P(4000, -3000), P(4000, 3000)],
      z: 2600,
      sys: 'П1',
      mat: 'Оцинкованная сталь',
      ins: 0,
      layer: lay
    });
    const u3 = addEnt({
      type: 'hvu',
      kind: 'ahu',
      p: P(1000, 0),
      rot: 0,
      model: 'typ-rec1000',
      flow: 1000,
      sysS: 'П1',
      sysE: 'В1',
      layer: lay
    });
    const n = flexConnect(u3, m2, {});
    ok(n >= 2, 'hoses to the rectangular spigots: ' + n);
    const hose = S.ents.find(d => d.type === 'duct' && d.flex);
    ok(hose && hose.shape === 'round', 'a hose is round');
    const ht = ductTransitions(hose);
    ok(
      ht.length === 1 && ht[0].flex && ht[0].s2.shape === 'rect' && /500×250\/Ø\d+/.test(ht[0].name),
      'the adapter rectangle → round on the hose: ' + JSON.stringify(ht.map(t => t.name))
    );
    ok(XT.duct.build3(hose).children.length, '3D of the hose with the adapter');
    ok(
      specRows().some(r => /Переход 500×250\/Ø\d+/.test(r)),
      'the adapter in the spec'
    );
    const nr = flexConnect(u3, m2, { rigid: true });
    ok(
      nr === 0 || S.ents.some(d => d.rigid && d.shape === 'rect'),
      'rigid ducts from rectangular spigots are rectangular'
    );
    // 4. the fittings of rectangular ducts: one row of the spec and ζ each
    S.ents.length = 0;
    documentState.docVer++;
    const mk = (kind, extra) =>
      addEnt({
        type: 'hvu',
        kind,
        p: P(0, 0),
        rot: 0,
        z: 2500,
        sys: 'П1',
        ...rfDefaults(kind, {}),
        ...extra,
        layer: lay
      });
    const parts = [
      mk('rred', { w: 600, hh: 300, w2: 400, hh2: 200 }),
      mk('rred', { w: 600, hh: 300, w2: 400, hh2: 200, ecc: 'bot' }),
      mk('rrc', { w: 500, hh: 250, d: 315 }),
      mk('rjog', { off: 250 }),
      mk('rbend', { ang: 90 }),
      mk('rbend', { ang: 45, plane: 'v', sgn: -1 }),
      mk('rtee', {}),
      mk('rtee', { br: 'rect', bw: 300, bh: 150, side: 'top' }),
      mk('rcap', {}),
      mk('rflg', { d: 250, w: 500, hh: 250 })
    ];
    documentState.docVer++;
    const rows = specRows();
    for (const e of parts) {
      ok(hvSpigots(e).length >= 1, e.kind + ' spigots');
      ok(XT.hvu.build3(e).children.length, e.kind + ' 3D');
      XT.hvu.draw(e, '#fff', {}, false);
      ok(XT.hvu.panel(e).length > 50, e.kind + ' panel');
      ok(
        rows.some(r => r.startsWith(rfLabel(e))),
        e.kind + ' spec row: ' + rfLabel(e)
      );
      const z = afZetaPart(e.kind, { ...e, ...rfAreas(e) });
      ok(Number.isFinite(z) && z >= 0 && (e.kind === 'rcap' || z > 0), e.kind + ' zeta ' + z);
      ok(hvLabel(e) === rfLabel(e), e.kind + ' label');
    }
    ok(
      hvSpigots(parts[1]).find(q => q.role === 'out').p[2] < hvSpigots(parts[0]).find(q => q.role === 'out').p[2],
      'one-sided reducer: the axis drops, the flat bottom stays'
    );
    ok(hvSpigots(parts[5]).find(q => q.role === 'out').dir[2] < -0.5, 'vertical 45° elbow down');
    ok(hvSpigots(parts[7]).find(q => q.role === 'br').shape === 'rect', 'rectangular branch');
    // placed by the command on the free end of a rectangular duct: the section of the duct, the duct is at the spigot
    S.ents.length = 0;
    const rd = addEnt({
      type: 'duct',
      shape: 'rect',
      d: 600,
      w: 600,
      hh: 300,
      pts: [P(0, 0), P(2000, 0)],
      z: 2500,
      sys: 'П1',
      mat: 'Оцинкованная сталь',
      ins: 0,
      layer: lay
    });
    documentState.docVer++;
    const rr = attachAtEnd('rred', P(2000, 0), {});
    ok(rr && rr.w === 600 && rr.hh === 300 && rr.w2 < 600, 'a reducer on the end takes the duct section');
    const inn = hvSpigots(rr).find(q => q.role === 'in');
    ok(Math.hypot(inn.p[0] - 2000, inn.p[1]) < 1, 'its inlet is at the end of the duct');
    // in the run: a reducer cuts the duct, the run after it takes the second section
    S.ents.length = 0;
    const rd2 = addEnt({
      type: 'duct',
      shape: 'rect',
      d: 600,
      w: 600,
      hh: 300,
      pts: [P(0, 0), P(4000, 0)],
      z: 2500,
      sys: 'П1',
      mat: 'Оцинкованная сталь',
      ins: 0,
      layer: lay
    });
    documentState.docVer++;
    const ins = insertInline('rred', rd2, 1, P(2000, 0), {});
    ok(
      ins && S.ents.filter(d => d.type === 'duct').some(d => d !== rd2 && d.w === ins.w2),
      'the run after the reducer takes the second section'
    );
    // the flow calculation sees the new parts: the piece of a reducer carries its own ζ, the section is not counted twice
    S.ents.length = 0;
    documentState.docVer++;
    const mkE = e => {
      e.id = S.nextId++;
      e.layer = 'Вентиляция';
      S.ents.push(e);
      return e;
    };
    const fan = mkE({ type: 'dev', kind: 'vfan', p: P(0, 0), z: 2700, sys: 'П1', flow: 300, size: '600x300', pa: 300 });
    const gr = mkE({ type: 'dev', kind: 'vgrille', p: P(5000, 0), z: 2700, sys: 'П1', flow: 300, size: '400x200' });
    const D = { shape: 'rect', mat: 'Оцинкованная сталь', ins: 0, sys: 'П1', z: 2500 };
    mkE({ type: 'duct', ...D, d: 600, w: 600, hh: 300, pts: [P(0, 0), P(2000, 0)], from: fan.id, to: null });
    const red = mkE({
      type: 'hvu',
      kind: 'rred',
      p: P(2250, 0), // L = 300 by НЕВАТОМ: the inlet spigot is at 2250 − 150 − 40 = 2060, as the old 400 mm reducer at 2300
      rot: 0,
      sys: 'П1',
      z: 2500,
      ...rfDefaults('rred', { w: 600, hh: 300, w2: 400, hh2: 200 })
    });
    mkE({
      type: 'duct',
      ...D,
      d: 400,
      w: 400,
      hh: 200,
      pts: [P(hvSpigots(red).find(q => q.role === 'out').p[0], 0), P(5000, 0)],
      from: null,
      to: gr.id
    });
    documentState.docVer++;
    const net = avNet('П1');
    const pr = net.ok && net.order.find(p => p.part === red);
    ok(pr, 'the reducer is a piece of the network: ' + (net.msg || ''));
    ok(pr.zeta >= 0.05 && pr.e.shape === 'rect', 'its ζ ' + pr.zeta + ' and its section is rectangular');
    // the loft of a transition: no degenerate triangles, nothing outside the sections, no fan to a point
    {
      const probe = [];
      const mbT = { tri3: (c, A, B, C) => probe.push([A, B, C]) };
      const area = (A, B, C) => {
        const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]],
          v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
        return 0.5 * Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
      };
      const cases = [
        [{ shape: 'rect', w: 500, hh: 250 }, { shape: 'round', d: 315 }, null],
        [{ shape: 'round', d: 315 }, { shape: 'rect', w: 500, hh: 250 }, null],
        [{ shape: 'rect', w: 1000, hh: 200 }, { shape: 'rect', w: 600, hh: 200 }, null],
        [
          { shape: 'rect', w: 1000, hh: 200 },
          { shape: 'rect', w: 600, hh: 200 },
          { s: [0, 1, 0], v: [0, 0, 1] }
        ],
        [{ shape: 'rect', w: 400, hh: 400 }, { shape: 'round', d: 400 }, null]
      ];
      for (const [sa, sb, fr] of cases) {
        probe.length = 0;
        const L = 600,
          nm = JSON.stringify([sa, sb]);
        ductTransition3(mbT, [0, 0, 0], [L, 0, 0], sa, sb, '#888', fr);
        ok(probe.length >= 32, 'the transition has triangles: ' + nm);
        const hw = Math.max(sa.w || sa.d, sb.w || sb.d) / 2 + 5,
          hz = Math.max(sa.hh || sa.d, sb.hh || sb.d) / 2 + 5;
        for (const t of probe) {
          ok(area(...t) > 1e-6, 'a degenerate triangle in the transition ' + nm);
          for (const q of t)
            ok(
              q[0] >= -1e-6 && q[0] <= L + 1e-6 && Math.abs(q[1]) <= hw && Math.abs(q[2]) <= hz,
              'a point outside the sections ' + nm
            );
        }
      }
      // the same section of the duct and of the spigot: no transition
      const sp = sup();
      const same = addEnt({
        type: 'duct',
        shape: sp.shape === 'rect' ? 'rect' : 'round',
        d: sp.d || 250,
        w: sp.w || sp.d || 250,
        hh: sp.hh || sp.d || 250,
        pts: [P(sp.p[0], sp.p[1]), P(sp.p[0] + 300, sp.p[1]), P(sp.p[0] + 300, 1500), P(3000, 1500)],
        z: sp.p[2],
        sys: 'П1',
        mat: 'Оцинкованная сталь',
        layer: lay
      });
      documentState.docVer++;
      ok(
        ductTransitions(same).length === 0,
        'the same section: no transition ' + JSON.stringify(ductTransitions(same).map(t => t.name))
      );
      S.ents.splice(S.ents.indexOf(same), 1);
      // a rectangular duct tapped into a round main: a flat frame of the saddle, not a round ring wider than the duct
      const tap = addEnt({
        type: 'duct',
        shape: 'rect',
        d: 600,
        w: 600,
        hh: 200,
        pts: [P(1000, 0), P(3900, 0)],
        z: 2600,
        sys: 'П1',
        tap: true,
        mat: 'Оцинкованная сталь',
        layer: lay
      });
      documentState.docVer++;
      let far = 0;
      const mbR = new Proxy(
        {},
        {
          get: (_, k) => (k === 'tube' ? (A, B, r) => (far = Math.max(far, r)) : () => {})
        }
      );
      ductDetails3(mbR, tap, 600, 200, '#fff', '#000');
      ok(far < 100, 'no round ring around a rectangular tap: ' + far);
      S.ents.splice(S.ents.indexOf(tap), 1);
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 4).join(' | '));
  }
}, 0);
