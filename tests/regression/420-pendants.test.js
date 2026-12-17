// Pendant lights and chandeliers of the new model: every form x every suspension builds without errors, the length of the suspension or the
// height of the lowest point, the number of shades and the power of the group, the height checks (passage / over a table), the name and the
// lamps in the specification, the command СВЕТИЛЬНИК, and old projects keep their former model (pendIsNew is false, nothing is checked).
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('modern');
    changed();
    S.ceil = 2700;
    const mk = (kind, lc, extra) => ({ type: 'dev', kind, p: P(1000, 1000), rot: 0, z: 2700, group: 1, pw: 15, lc, ...extra });
    // 1. forms x suspensions
    const forms = PEND_FORMS.filter(f => f.kind === 'lpend' && !/^(cluster|bar)/.test(f.id));
    ok(forms.length >= 16, 'at least 16 shades: ' + forms.length);
    ok(PEND_SUSP.length >= 8, 'at least 8 suspensions: ' + PEND_SUSP.length);
    let built = 0;
    for (const f of forms)
      for (const [s] of PEND_SUSP) {
        const e = mk('lpend', { shape: f.id, susp: s, nsus: s === 'cable' || s === 'leather' ? 2 : undefined });
        ok(pendIsNew(e), 'new model: ' + f.id);
        const mb = MB();
        lightMesh(e, mb);
        const ms = mb.meshes();
        ok(ms.length > 0 && ms.every(m => m.pos.length % 9 === 0 && m.pos.every(Number.isFinite)), 'mesh of ' + f.id + '/' + s);
        built++;
      }
    for (const c of [1, 2, 3, 4])
      for (const [s] of PEND_SUSP) {
        for (const e of [
          mk('lpendL', { susp: s, nsus: c, L: 1500 }),
          mk('lring', { susp: s, nsus: c, rings: Math.min(3, c) }),
          mk('lchand', { style: 'sputnik', susp: s, arms: 6 + c }),
          mk('lchand', { style: 'spider', susp: s, arms: 3 + c, shape: 'edison' }),
          mk('lchand', { style: 'globes', susp: s }),
          mk('lchand', { style: 'rings', susp: s }),
          mk('lchand', { style: 'cluster', susp: s, arms: 4 }),
          mk('lpend', { shape: 'dome', arr: ['row', 'bar', 'cluster', 'row'][c - 1], n: c + 1, susp: s, canopy: ['round', 'square', 'bar', 'shared'][c - 1] })
        ]) {
          const mb = MB();
          lightMesh(e, mb);
          ok(mb.meshes().length > 0, 'mesh ' + e.kind + ' ' + JSON.stringify(e.lc));
          built++;
        }
      }
    console.log('built', built);
    // 2. the length of the suspension and the bottom height
    const a = mk('lpend', { shape: 'dome', dia: 350, drop: 900, susp: 'chain' });
    ok(pendDrop(a) === 900, 'drop as set');
    ok(Math.abs(pendBottom(a) - (2700 - 900 - 0.7 * 175)) <= 1, 'bottom of a dome: ' + pendBottom(a));
    const b = mk('lpend', { shape: 'dome', dia: 350, by: 'floor', low: 1900 });
    ok(Math.abs(pendBottom(b) - 1900) <= 1, 'bottom from the floor: ' + pendBottom(b));
    ok(pendDrop(b) === Math.round(2700 - 1900 - 0.7 * 175), 'drop from the bottom: ' + pendDrop(b));
    const bb = mk('lpend', { shape: 'sphere', dia: 300, by: 'floor', low: 1000, arr: 'cluster', n: 5, dh: 400 });
    ok(Math.abs(pendBottom(bb) - 1000) <= 1, 'bottom of a cluster with steps: ' + pendBottom(bb));
    ok(pendLayout(bb).units.length === 5 && Math.max(...pendLayout(bb).units.map(u => u.dz)) === 400, 'steps of a cluster');
    for (const [kd, lc] of [['lring', { rings: 3, dh: 150, by: 'floor', low: 1800 }], ['lpendL', { by: 'floor', low: 2000 }], ['lchand', { style: 'spider', by: 'floor', low: 1700, arms: 5 }], ['lchand', { style: 'sputnik', by: 'floor', low: 1900 }], ['lchand', { style: 'globes', by: 'floor', low: 1900 }]]) {
      const e = mk(kd, lc);
      ok(Math.abs(pendBottom(e) - lc.low) <= 1, kd + ' ' + lc.style + ' bottom ' + pendBottom(e));
    }
    // 3. the number of shades and the power of the group
    const c = mk('lpend', { shape: 'cone', arr: 'bar', n: 4, base: 'E27', lampW: 10 });
    ok(pendLamps(c) === 4, 'four lamps');
    pendOnSet(c, 'lc.n');
    ok(c.pw === 40, 'power 4 x 10 = ' + c.pw);
    c.lc.n = 6;
    pendOnSet(c, 'lc.n');
    ok(c.pw === 60, 'power of 6: ' + c.pw);
    ok(pendLayout(mk('lpend', { shape: 'dome', arr: 'bar', n: 6 })).units.length === 6, 'a bar of 6');
    ok(pendLamps(mk('lchand', { style: 'sputnik', arms: 9 })) === 9, 'sputnik arms are lamps');
    const g0 = S.ents.filter(x => x.type === 'dev' && x.group === 1).reduce((s, x) => s + (x.pw || 0), 0);
    const cd = addEnt({ ...mk('lpend', { shape: 'cone', arr: 'bar', n: 3, base: 'E14', lampW: 5 }), layer: S.ents.find(x => x.type === 'dev').layer });
    pendOnSet(cd, 'lc.base');
    ok(cd.pw === 15, 'E14 5 W x 3: ' + cd.pw);
    const g1 = S.ents.filter(x => x.type === 'dev' && x.group === 1).reduce((s, x) => s + (x.pw || 0), 0);
    ok(g1 - g0 === 15, 'the group load grows by the power of the fixture');
    // 4. the checks
    const iss = [];
    const add = (e, l, m) => iss.push([e, l, m]);
    cd.lc.drop = 1500; // bottom ~ 1100: over a passage
    pendIssues(add);
    ok(iss.some(i => i[0] === cd && i[1] === 'warn' && /2100/.test(i[2])), 'passage below 2100: ' + JSON.stringify(iss.map(i => i[2])));
    iss.length = 0;
    cd.lc.over = 'table';
    cd.lc.topz = 750;
    pendIssues(add); // bottom = 2700 - 1500 - 0.7*R(=0.7*... ) over 750: far above the norm
    ok(!iss.some(i => /2100/.test(i[2])), 'over a table the passage rule does not apply');
    const dh = pendBottom(cd) - 750;
    ok(iss.length === 0 || /700–900/.test(iss[0][2]), 'norm hint');
    cd.lc.drop = 2700 - 750 - 800 - pendLayout(cd).depth; // exactly 800 above the tabletop
    iss.length = 0;
    pendIssues(add);
    ok(iss.length === 0, 'norm 800 mm gives no remark: ' + JSON.stringify(iss.map(i => i[2])) + ' dh ' + dh);
    cd.lc.drop = 2700 - 750 - 300 - pendLayout(cd).depth;
    pendIssues(add);
    ok(iss.length === 1 && /Подсказка: подвес/.test(iss[0][2]) && iss[0][1] === 'warn', 'too low over a table: ' + JSON.stringify(iss));
    // a table found by the furniture under the light (XT[type].surf)
    delete cd.lc.over;
    cd.p = P(5000, 5000);
    cd.lc.drop = 2700 - 1050 - 800 - pendLayout(cd).depth;
    XT.pendTest = { surf: () => [{ poly: [P(4000, 4000), P(6000, 4000), P(6000, 6000), P(4000, 6000)], top: 1050 }] };
    const tbl = addEnt({ type: 'pendTest', layer: cd.layer });
    iss.length = 0;
    pendIssues(add);
    ok(iss.length === 0, 'over a counter (found by the hook) 800 mm: ' + JSON.stringify(iss.map(i => i[2])));
    S.ents = S.ents.filter(x => x !== tbl);
    delete XT.pendTest;
    // a counter of the kitchen block gives its surface
    const isl = addEnt({ type: 'kisland', kind: 'bar_legs', p: P(8000, 8000), rot: 0, cfg: {}, mods: null, layer: 'Кухня' });
    const sf = XT.kisland.surf(isl);
    ok(sf.length && sf[0].top > 900 && sf[0].poly.length > 2, 'bar counter surface: ' + JSON.stringify(sf.map(s => s.top)));
    S.ents = S.ents.filter(x => x !== isl);
    S.ents = S.ents.filter(x => x !== cd);
    // 5. specification name and lamps
    const sp = mk('lpend', { shape: 'rattan', arr: 'cluster', n: 3, susp: 'textile', drop: 1200, base: 'E27', lampW: 8, cct: 2700 });
    const nm = DEVK.lpend.specName(sp);
    ok(/Абажур плетёный ротанговый/.test(nm) && /3 плафона/.test(nm) && /оплётк/.test(nm) && /1200/.test(nm), 'spec name: ' + nm);
    const rows = [];
    DEVK.lpend.spec(sp, (k, init, f) => {
      const r = { q: 0, ids: [] };
      f(r);
      rows.push([k, init, r]);
    });
    ok(rows.length === 1 && rows[0][2].q === 3 && /E27 8 Вт 2700 К/.test(rows[0][1].name), 'lamp row: ' + JSON.stringify(rows));
    // 6. old lights keep their former look and name
    for (const e of S.ents.filter(x => x.type === 'dev' && PEND_KINDS.includes(x.kind))) {
      ok(!pendIsNew(e), 'old light #' + e.id + ' stays on the old model');
      ok(DEVK[e.kind].specName(e) === DEVK[e.kind].n, 'old name');
    }
    ok(S.ents.some(x => x.type === 'dev' && x.kind === 'lpend'), 'the demo has pendants');
    const oldL = { type: 'dev', kind: 'lpend', p: P(0, 0), rot: 0, z: 2700, lc: { shape: 'dome', n: 3, drop: 900, dia: 260, col: '#2b2f35' } };
    ok(!pendIsNew(oldL) && pendFoot(oldL).length === 0 && !pendBox(oldL), 'old pendant: no outline, no new checks');
    const iss2 = [];
    pendIssues((e, l, m) => iss2.push(m));
    ok(iss2.length === 0, 'no pendant remarks in the old demo');
    // 7. the command line
    const cmd = mkDevice('light');
    cmd.onInput('Люстра');
    cmd.onInput('форма');
    ok(/Форма \[/.test(cmd.prompt()), 'prompt of the form: ' + cmd.prompt());
    cmd.onInput('паук');
    cmd.onInput('подвес');
    cmd.onInput('цепь');
    cmd.onInput('длина');
    ok(cmd.hasValue(), 'a number is expected');
    cmd.onValue(700);
    cmd.onInput('число');
    cmd.onValue(5);
    const n0 = S.ents.length;
    cmd.onPoint(P(3000, 3000));
    const ne = S.ents[S.ents.length - 1];
    ok(S.ents.length === n0 + 1 && ne.kind === 'lchand' && ne.lc.style === 'spider' && ne.lc.susp === 'chain' && ne.lc.drop === 700 && ne.lc.arms === 5, 'made by the command: ' + JSON.stringify(ne.lc));
    ok(ne.pw === 40, 'power of 5 bulbs: ' + ne.pw);
    const cmd2 = mkDevice('light');
    cmd2.onInput('Подвесной');
    cmd2.onInput('форма');
    cmd2.onInput('эдисон');
    cmd2.onInput('низ');
    cmd2.onValue(1900);
    cmd2.onPoint(P(3500, 3000));
    const n2 = S.ents[S.ents.length - 1];
    ok(n2.kind === 'lpend' && n2.lc.shape === 'edison' && n2.lc.by === 'floor' && n2.lc.low === 1900 && Math.abs(pendBottom(n2) - 1900) <= 1, 'low by the command: ' + JSON.stringify(n2.lc));
    // 8. the plan and the panel
    drawEnt(n2, '#000', {});
    ok(pendFoot(n2).length === 1, 'outline of the new fixture');
    const html = devCfgPanel(ne);
    ok(/lc\.susp/.test(html) && /lc\.dh/.test(html) && /Низ светильника над полом/.test(html), 'panel rows');
    const mbn = MB();
    lightMesh(n2, mbn);
    ok(mbn.meshes().some(m => m.lod === 'n'), 'the Edison filament is a near detail');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack || err);
  }
}, 100);
