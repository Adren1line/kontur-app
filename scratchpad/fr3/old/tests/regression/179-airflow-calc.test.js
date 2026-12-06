// v59.79: aerodynamic calculation by formulas — the flow of a duct is calculated from the terminals below it, never typed;
// section, velocity, Altshul friction, local losses, the machine curve and its working point, the distribution among the
// branches, the suggested sections and the read-only flow field.
setTimeout(() => {
  try {
    S.ents.length = 0;
    S.vent = defaultVent();
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    // formulas
    near(afVel(100, afArea({ shape: 'round', d: 200 })), 100 / 3600 / (Math.PI * 0.01), 1e-9, 'v round');
    near(afVel(360, afArea({ shape: 'rect', w: 400, hh: 250 })), 360 / 3600 / 0.1, 1e-9, 'v rect');
    near(afDeq({ shape: 'rect', w: 400, hh: 200 }), (2 * 400 * 200) / 600 / 1000, 1e-9, 'd eq');
    const D200 = { shape: 'round', d: 200, mat: 'Оцинкованная сталь' };
    const q3 = 3 * 3600 * afArea(D200);
    const f3 = afSeg(D200, q3);
    ok(f3.R > 0.6 && f3.R < 0.7, 'R for Ø200 at 3 m/s ≈ 0.65 Pa/m: ' + f3.R);
    ok(f3.lam > 0.02 && f3.lam < 0.03, 'lambda order ' + f3.lam);
    const fx = afSeg({ ...D200, flex: true, mat: 'Гибкий алюминиевый' }, q3);
    ok(fx.R > f3.R * 1.5, 'flexible hose is much rougher: ' + fx.R + ' vs ' + f3.R);
    ok(afCapacity(D200, 3) === q3, 'capacity = 3600·v·F');
    // the fan curve through the nominal point and the working point
    const cv = afFanCurve({ q: 500, pa: 100, qmax: 700 });
    near(cv.P(500), 100, 1e-6, 'curve passes the nominal point');
    near(cv.P(700), 0, 1e-6, 'curve ends at qmax');
    const qw = afWorkPoint(cv, 100 / 400 / 400);
    near(cv.P(qw), (100 / 400 / 400) * qw * qw, 0.01, 'working point on both curves');
    // network: a fan, a main and a tee with two grilles
    const mk = e => {
      e.id = S.nextId++;
      e.layer = 'Вентиляция';
      S.ents.push(e);
      return e;
    };
    const fan = mk({ type: 'dev', kind: 'vfan', p: P(3000, 2500), z: 2700, sys: 'П1', flow: 300, size: '160', pa: 300 });
    const g1 = mk({ type: 'dev', kind: 'vgrille', p: P(1000, 1500), z: 2700, sys: 'П1', flow: 80, size: '300x150' });
    const g2 = mk({ type: 'dev', kind: 'vgrille', p: P(3000, 1500), z: 2700, sys: 'П1', flow: 40, size: '300x150' });
    const D = { shape: 'round', d: 100, w: 200, hh: 100, z: 2850, mat: 'Оцинкованная сталь', ins: 0 };
    // a stored (stale) flow on the ducts must be ignored
    const d1 = mk({ type: 'duct', ...D, sys: 'П1', flow: 9999, pts: [P(3000, 2500), P(3000, 2000), P(1000, 2000), P(1000, 1500)], from: null, to: g1.id });
    const d2 = mk({ type: 'duct', ...D, sys: 'П1', flow: 1, pts: [P(2000, 2000), P(2000, 1500), P(3000, 1500)], from: null, to: g2.id });
    documentState.docVer++;
    const net = avNet('П1');
    ok(net.ok, 'net ' + net.msg);
    const first = net.order.find(p => p.up === net.src);
    near(first.flow, 120, 1e-6, 'main flow = sum of the grilles');
    near(avDuctCalc(d1).flow, 120, 1e-6, 'duct flow is calculated, stale 9999 ignored');
    near(avDuctCalc(d2).flow, 40, 1e-6, 'branch flow = its grille');
    ok(net.order.every(p => p.F > 0 && p.v >= 0 && p.cap > 0), 'every piece has F, v, capacity');
    near(net.crit, Math.max(...net.terms.map(r => r.P)), 1e-9, 'critical pressure');
    // the flow field is read only
    const flds = XT.duct.fields(d1);
    const ff = flds.find(f => /Расход/.test(f.l));
    ok(ff && ff.ro != null && ff.k == null, 'flow field is read only');
    ok(flds.some(f => f.k === 'secStd' && f.sel.length > 10) && flds.some(f => f.k === 'sec'), 'standard row + own section');
    // a strong fan delivers the design flows; a weak one cannot
    ok(!net.short, 'strong fan is enough');
    near(net.Q, net.Qt, 1e-6, 'machine gives the design flow');
    fan.pa = 3;
    documentState.docVer++;
    const net2 = avNet('П1');
    ok(net2.short, 'weak fan: short');
    ok(net2.Q < net2.Qt * 0.95, 'actual flow below design: ' + net2.Q + ' < ' + net2.Qt);
    ok(net2.terms.every(r => r.flowAct < r.flowD), 'every grille gets less');
    ok(avIssues().some(i => /не вытягивает/.test(i.msg)), 'issue: the machine does not pull');
    fan.pa = 300;
    // branches share the flow by their resistance: the sum is kept, a long branch gets less than its design
    documentState.docVer++;
    const net3 = avNet('П1');
    near(net3.terms.reduce((s, r) => s + r.flowAct, 0), net3.Q, 0.5, 'branch flows sum up to the machine flow');
    // flexible gives more loss than galvanized of the same length
    const dpOf = flex => {
      d1.flex = flex;
      d1.mat = flex ? 'Гибкий алюминиевый' : 'Оцинкованная сталь';
      documentState.docVer++;
      return avNet('П1').order.filter(p => p.d === d1).reduce((s, p) => s + p.dp, 0);
    };
    const dg = dpOf(false),
      dfx = dpOf(true);
    ok(dfx > dg * 1.2, 'flexible loses more: ' + dfx + ' vs ' + dg);
    d1.flex = false;
    d1.mat = 'Оцинкованная сталь';
    // "Подобрать сечения" brings the velocity to the recommended one
    d1.d = 100;
    g1.flow = 400;
    g2.flow = 400;
    documentState.docVer++;
    const before = avNet('П1');
    ok(before.order.some(p => p.v > p.vmax * 1.1), 'too fast before');
    avApplyNet(true);
    documentState.docVer++;
    const after = avNet('П1');
    ok(after.order.every(p => !p.d || p.v <= p.vmax * 1.001), 'velocities within recommended after: ' + after.order.map(p => p.v.toFixed(1) + '/' + p.vmax).join(' '));
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
