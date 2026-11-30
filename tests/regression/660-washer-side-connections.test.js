// W7. The water and drain points of a washing machine, a dryer, a washer-dryer column and a drying cabinet stand on the wall BESIDE the body, not behind it (nobody can reach a tap behind a machine):
// the property «Подводы» (auto — the side with more free wall / left / right / over the machine), 50–150 mm off the side, the taps 900–1100 mm, the trap outlet 500–600 mm, over the machine only without furniture
// over it; the old project (no property) gets the new rule; the check «Подвод за стиральной машиной» (own ports, the outlet «Вывод со стены» of a washer, a trap) and «Шланг не дотягивается»; the button «+ Вывод со стены».
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    addEnt({ type: 'wall', a: P(-3000, 0), b: P(20000, 0), th: 120, h: 2700, z: 0, layer: 'Стены' });
    const host = S.ents[0].id;
    const mk = (kind, cfg, x = 5000) =>
      addEnt({
        type: 'fix',
        kind,
        p: P(x, -60),
        rot: 0,
        host,
        z: 0,
        cfg: { ...FIXK[kind].cfg(), ...cfg },
        layer: 'Сантехника'
      });
    const lx = (f, q) => (q.p.x - f.p.x) * Math.cos(f.rot || 0) + (q.p.y - f.p.y) * Math.sin(f.rot || 0); // local x
    const ly = (f, q) => (q.p.x - f.p.x) * Math.sin(f.rot || 0) - (q.p.y - f.p.y) * Math.cos(f.rot || 0); // local y
    const inProj = (f, q) => Math.abs(lx(f, q)) <= f.cfg.w / 2 + 30 && q.z <= f.cfg.h;
    const rules = (f, side) => {
      for (const q of portsOf(f)) {
        const off = Math.abs(lx(f, q)) - f.cfg.w / 2;
        ok(!inProj(f, q), f.kind + ' ' + q.s + ': not behind the body, x = ' + lx(f, q));
        ok(off >= 50 && off <= 160, f.kind + ' ' + q.s + ': 50–150 mm off the side: ' + off);
        if (q.s === 'hvs' || q.s === 'gvs') ok(q.z >= 900 && q.z <= 1100, 'tap height ' + q.z);
        else ok(q.z >= 400 && q.z <= 600, 'trap height ' + q.z);
        ok(Math.abs(ly(f, q)) < 2, 'on the wall face: y = ' + ly(f, q));
        if (side) ok(Math.sign(lx(f, q)) === side, 'the side ' + side + ' for ' + q.s);
      }
    };
    // --- 1. by default: the side with more free wall (a perpendicular wall 400 mm from the machine on one side)
    const wm = mk('washer', { water: 'ch' });
    wm.cfg.sup && ok(wm.cfg.sup === 'auto', 'default property auto');
    documentState.docVer++;
    let ps = portsOf(wm);
    ok(ps.map(q => q.s).join() === 'hvs,gvs,k', 'ports: ' + ps.map(q => q.s));
    rules(wm);
    ok(Math.abs(lx(wm, ps[0])) > 0 && ps.every(q => Math.sign(lx(wm, q)) === Math.sign(lx(wm, ps[0]))), 'one side');
    const side0 = Math.sign(lx(wm, ps[0]));
    // a partition near that side: the machine goes to the other
    const part = addEnt({ type: 'wall', a: P(5000 + side0 * 700, 0), b: P(5000 + side0 * 700, -3000), th: 100, h: 2700, z: 0, layer: 'Стены' });
    documentState.docVer++;
    ps = portsOf(wm);
    rules(wm, -side0);
    // and the other way
    S.ents.splice(S.ents.indexOf(part), 1);
    addEnt({ type: 'wall', a: P(5000 - side0 * 700, 0), b: P(5000 - side0 * 700, -3000), th: 100, h: 2700, z: 0, layer: 'Стены' });
    documentState.docVer++;
    rules(wm, side0);
    S.ents.splice(S.ents.length - 1, 1);
    // --- 2. explicit sides
    for (const [sup, sg] of [
      ['left', 1],
      ['right', -1]
    ]) {
      wm.cfg.sup = sup;
      documentState.docVer++;
      rules(wm, sg);
    }
    // over the machine: the taps over the body (above its top), the trap beside
    wm.cfg.sup = 'over';
    documentState.docVer++;
    ps = portsOf(wm);
    const tap = ps.filter(q => q.s !== 'k');
    ok(tap.length === 2 && tap.every(q => q.z >= 1000 && q.z <= 1200 && q.z > wm.cfg.h), 'over: taps 1000–1200 above the top: ' + tap.map(q => q.z));
    ok(tap.every(q => Math.abs(lx(wm, q)) < wm.cfg.w / 2), 'over: taps over the body');
    const kq = ps.find(q => q.s === 'k');
    ok(Math.abs(lx(wm, kq)) > wm.cfg.w / 2 + 30 && kq.z >= 500 && kq.z <= 600, 'over: the trap beside the body, 500–600 mm');
    ok(!validate().some(i => i.id === wm.id && /за стиральной/.test(i.msg)), 'over: the taps are reachable (above the machine)');
    // under a worktop (a cabinet over the machine) — beside, not over
    wm.cfg.type = 'built';
    documentState.docVer++;
    ok(portsOf(wm).filter(q => q.s !== 'k').every(q => Math.abs(lx(wm, q)) > wm.cfg.w / 2 + 30), 'built under a worktop: the taps beside, not over');
    wm.cfg.type = 'front';
    // --- 3. an old project: no new property → the new rule, not behind
    const old = mk('washer', {}, 8000);
    delete old.cfg.sup;
    delete old.cfg.hose;
    documentState.docVer++;
    rules(old);
    const ref = mk('washer', {}, 11000);
    documentState.docVer++;
    ok(
      portsOf(old).map(q => Math.round(lx(old, q)) + ':' + q.z).join() === portsOf(ref).map(q => Math.round(lx(ref, q)) + ':' + q.z).join(),
      'a machine without the property = «auto»'
    );
    // --- 4. dryer, column, drying cabinet
    const dr = mk('washer', { type: 'dryer', w: 600, d: 660, h: 850, pw: 1000 }, 14000);
    documentState.docVer++;
    ok(portsOf(dr).length === 1 && portsOf(dr)[0].s === 'k' && portsOf(dr)[0].d === 32, 'dryer: the condensate drain');
    rules(dr);
    const col = mk('washer', { type: 'column', w: 600, d: 660, h: 1720, drain: 'sewer', water: 'ch' }, 16500);
    documentState.docVer++;
    ps = portsOf(col);
    ok(ps.length === 4, 'column: cold, hot, drain, condensate: ' + ps.map(q => q.s + q.d));
    rules(col);
    ok(
      !validate().some(i => i.id === col.id && /за стиральной/.test(i.msg)),
      'column: nothing behind'
    );
    const dc = mk('drycab', {}, 2000);
    documentState.docVer++;
    ok(portsOf(dc).length === 1, 'cabinet: one port');
    rules(dc);
    dc.cfg.sup = 'left';
    documentState.docVer++;
    rules(dc, 1);
    ok(FIXK.drycab.panel(dc).some(r => r[1] === 'cfg.sup') && FIXK.washer.panel(wm).some(r => r[1] === 'cfg.sup'), 'panel: «Подводы»');
    ok(!FIXK.drycab.panel(dc).find(r => r[1] === 'cfg.sup')[3].some(o => o[0] === 'over'), 'cabinet: no «над машиной»');
    // --- 5. the check: a point behind the machine
    const bad = ids => validate().filter(i => /Подвод за/.test(i.msg) && ids.includes(i.id));
    ok(!bad([wm.id, old.id, dr.id, col.id, dc.id]).length, 'the new points are reachable: no warning');
    wm.cfg.sup = 'auto';
    documentState.docVer++;
    const wo = addEnt({
      type: 'fix',
      kind: 'wout',
      p: P(5000 + 40, -60),
      rot: 0,
      host,
      z: 0,
      cfg: { ...FIXK.wout.cfg(), use: 'washer', h: 900, sys: 'h' },
      layer: 'Сантехника'
    });
    documentState.docVer++;
    let b = bad([wm.id]);
    ok(b.length === 1 && /нет доступа к крану; вынесите сбоку/.test(b[0].msg) && /стиральной машиной/.test(b[0].msg), 'a washer outlet behind the machine: ' + b.map(i => i.msg));
    wo.p = P(5000 + 600, -60); // beside, ~300 mm from the body
    documentState.docVer++;
    ok(!bad([wm.id]).length, 'the outlet beside the machine: no warning');
    S.ents.splice(S.ents.indexOf(wo), 1);
    // a trap behind the drying cabinet
    const vt = addEnt({ type: 'fix', kind: 'vtrap', p: P(2000, -60), rot: 0, host, z: 0, cfg: FIXK.vtrap.cfg(), layer: 'Сантехника' });
    documentState.docVer++;
    b = bad([dc.id]);
    ok(b.length === 1 && /сушильным шкафом/.test(b[0].msg), 'a trap behind the cabinet: ' + b.map(i => i.msg));
    S.ents.splice(S.ents.indexOf(vt), 1);
    // --- 6. the hose
    const short = () => validate().filter(i => /Шланг не дотягивается — \d+ мм/.test(i.msg) && i.id === wm.id);
    ok(!short().length, 'a hose of 1.5 m reaches');
    wm.cfg.hose = 300;
    documentState.docVer++;
    ok(short().length >= 1, 'a hose of 300 mm does not reach: ' + validate().filter(i => i.id === wm.id).map(i => i.msg));
    wm.cfg.hose = 1500;
    // --- 7. «+ Вывод со стены»: beside the machine, cold + hot, the valve, the drain stub at the trap height
    documentState.docVer++;
    const n0 = S.ents.length;
    const w2 = woutAddFor(wm);
    ok(w2 && S.ents.length === n0 + 1, 'the outlet is added');
    ok(w2.cfg.use === 'washer' && w2.cfg.sys === 'hg' && w2.cfg.valve === true, 'washer outlet, cold + hot (the machine takes both), a valve');
    ok(w2.cfg.h >= 900 && w2.cfg.h <= 1100, 'the outlet height ' + w2.cfg.h);
    documentState.docVer++;
    const wp = portsOf(w2);
    ok(wp.length === 3 && wp.some(q => q.s === 'k' && q.z >= 500 && q.z <= 600), 'the drain stub at 500–600: ' + wp.map(q => q.s + ':' + q.z));
    ok(wp.every(q => !wmBehind(wm, q.p, q.z)), 'the outlet is not behind the machine');
    ok(!bad([wm.id]).length, 'no warning after the button');
    // the machine is connected through the outlet
    ok(woutFeeds(wm, portsOf(wm)[0]), 'the machine takes the outlet as its connection');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
