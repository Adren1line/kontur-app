setTimeout(() => {
  try {
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, e = 0.6) => Math.abs(a - b) <= e;
    sceneState.raw = true;
    const mk = (pts, cfg, doors) =>
      addEnt({
        type: 'glass',
        use: 'shower',
        layer: ensureLayer('Стекло'),
        pts: pts.map(([x, y]) => P(x, y)),
        cfg: { use: 'shower', ...cfg },
        doors: doors || {}
      });
    // a right corner with channel profiles below and above
    const e = mk(
      [
        [0, 1200],
        [1200, 1200],
        [1200, 0]
      ],
      { fixB: 'u', fixT: 'u', thr: 'alu' }
    );
    const R = XT.glass.calc(e);
    const t = +glassCfg(e).t;
    ok(R.panels.length === 2, 'two panes ' + R.panels.length);
    const [a, b] = R.panels;
    // the gap between the panes is 2 mm by default: one runs to the outer face, the other stops t/2 + 2 short
    const through = near(a.s1, 1200 + t / 2) ? a : b,
      butt = through === a ? b : a;
    const stop = through === a ? butt.s0 : butt.segL - butt.s1;
    ok(near(stop, t / 2 + 2), `the butting pane stops ${stop} from the vertex, want ${t / 2 + 2}`);
    // the profiles run to the vertex and are mitred on the bisector (tan 45° = 1)
    for (const p of R.panels) {
      const r = glassProfRun(p);
      ok(r.mL || r.mR, 'pane ' + p.i + ' has a mitred end');
      const c = r.mL ? p.cL : p.cR;
      ok(near(Math.abs(c.k), 1, 1e-6), 'mitre on the bisector ' + c.k);
      const vx = p.a.x + p.u.x * (r.mL ? r.s0 : r.s1),
        vy = p.a.y + p.u.y * (r.mL ? r.s0 : r.s1);
      ok(near(vx, 1200) && near(vy, 1200), `the profile reaches the vertex: ${vx}, ${vy}`);
      const tr = glassThrRun(p);
      ok(Math.abs(tr.kL) + Math.abs(tr.kR) > 0.99, 'the threshold is mitred too');
    }
    // the 3D builds (a missing mesh method used to break it) and the profile reaches the outer corner of the mitre
    const g = XT.glass.build3(e).raw || [];
    ok(g.length > 0, '3D built');
    let far = 0;
    for (const m of g)
      if (/Профиль .* нижний/.test(m.tag || ''))
        for (let i = 0; i < m.pos.length; i += 3) far = Math.max(far, Math.min(m.pos[i], m.pos[i + 1]));
    const PB = GL_PROF.u;
    ok(near(far, 1200 + PB.w / 2, 1), 'the outer corner of the mitre at ' + far);
    // the profile to order: by the long side of each mitre
    const row = R.items.find(i => /нижний/.test(i.n));
    const want = (glassProfRun(a).s1 - glassProfRun(a).s0 + glassProfRun(b).s1 - glassProfRun(b).s0 + PB.w) / 1000;
    ok(row && near(row.q, want, 0.002), `bottom profile ${row && row.q} m, want ${want}`);
    // 135° and a door: builds, the threshold runs under the door and is mitred at the corner
    const e2 = mk(
      [
        [0, 2600],
        [1200, 2600],
        [1700, 2100]
      ],
      { fixB: 'u', thr: 'alu' },
      { 0: { type: 'hinge', w: 600, pos: 'l' } }
    );
    ok((XT.glass.build3(e2).raw || []).length > 0, '3D of the 135° corner');
    const R2 = XT.glass.calc(e2);
    ok(
      R2.panels.some(p => glassThrRun(p).kL || glassThrRun(p).kR),
      'threshold mitred at 135°'
    );
    // the gap is a setting
    e.cfg.gapG = 1;
    documentState.docVer++;
    const R3 = XT.glass.calc(e);
    const b3 = R3.panels.find(p => p.i === butt.i);
    const stop3 = through === a ? b3.s0 : b3.segL - b3.s1;
    ok(near(stop3, t / 2 + 1), 'gap 1 mm: ' + stop3);
    sceneState.raw = false;
    console.log('ALL OK');
  } catch (err) {
    sceneState.raw = false;
    console.log('ERR', err.stack);
  }
}, 150);
