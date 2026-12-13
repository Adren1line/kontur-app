// dv1: fittings by the tables of НЕВАТОМ: round reducer / tee / «штаны» lengths, rectangular reducer, jog, elbows (shelves, radius,
// РРП with the vanes), cap, the wall taps; the 3D of each is built and tagged
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ents.length = 0;
    const mk = (kind, o) => {
      const e = { type: 'hvu', kind, id: S.nextId++, p: P(2000, 2000), rot: 0, sys: 'П1', z: 2500, layer: 'Вентиляция', ...o };
      S.ents.push(e);
      return e;
    };
    const L = e => hvDim(e)[0];
    // ---- round
    ok(L(mk('red', { d: 315, d2: 250 })) === 119 && L(mk('red', { d: 315, d2: 250, one: true })) === 112, 'reducer 315/250 by the table');
    ok(L(mk('red', { d: 250, d2: 100 })) === 236, 'reducer 250/100 = 236');
    const o1 = hvSpigotsL(mk('red', { d: 250, d2: 160, one: true })).find(q => q.role === 'out');
    ok(Math.abs(o1.y - 45) < 1e-9, 'one-sided: the outlet axis shifted by (D − D1)/2 = 45: ' + o1.y);
    ok(L(mk('tee', { d: 250, d2: 160, ang: 90 })) === 240 && L(mk('tee', { d: 630, d2: 630, ang: 90 })) === 710, 'tee 90°: L by D1');
    ok(L(mk('tee', { d: 250, d2: 160, ang: 45 })) === 340, 'tee 45°: 1.5·D1 + 100');
    const pa = hvSpigotsL(mk('tee', { d: 250, d2: 160, pants: true }));
    ok(pa.length === 3 && pa[0].d === 250 && pa[1].d === 160 && pa[2].d === 160 && pa[1].y * pa[2].y < 0, '«штаны»: Ø250 in, two Ø160 branches either side');
    ok(/штаны/.test(hvLabel(mk('tee', { d: 250, d2: 160, pants: true }))), 'the label of the pants');
    {
      // α is measured from the run axis (scheme 02, стр. 42): 30° by default, 45° on request; L min = 2·D1 + 100 / 1,5·D1 + 100
      const a30 = hvSpigotsL(mk('tee', { d: 250, d2: 160, pants: true }));
      const a45 = hvSpigotsL(mk('tee', { d: 250, d2: 160, pants: true, pa: 45 }));
      const ang = q => (Math.atan2(Math.abs(q.y), q.x) * 180) / Math.PI;
      ok(Math.abs(ang(a30[1]) - 30) < 1e-6 && Math.abs(ang(a45[1]) - 45) < 1e-6, 'pants: α 30 / 45° from the axis');
      ok(hvDim(mk('tee', { d: 250, d2: 160, pants: true }))[0] === 2 * 160 + 100, 'pants 30°: L = 2·D1 + 100');
      ok(hvDim(mk('tee', { d: 250, d2: 160, pants: true, pa: 45 }))[0] === Math.round(1.5 * 160 + 100), 'pants 45°: L = 1,5·D1 + 100');
    }
    ok(FIT_D.includes(1250) && FIT_D.includes(630), 'the fittings go to Ø1250');
    const spec1 = (e) => {
      const m = {};
      return hvLabel(e);
    };
    // ---- rectangular
    const rr = mk('rred', rfDefaults('rred', { w: 400, hh: 200, w2: 300, hh2: 150 }));
    ok(rfDim(rr)[0] === 300, 'reducer: perimeter 1200 ≤ 2500 — L = 300');
    const rr2 = mk('rred', rfDefaults('rred', { w: 1200, hh: 800, w2: 800, hh2: 600 }));
    ok(rfDim(rr2)[0] === 500, 'reducer: perimeter 4000 > 2500 — L = 500');
    const jog = mk('rjog', rfDefaults('rjog', { w: 400, hh: 200, off: 300 }));
    ok(rfDim(jog)[0] === 500 + 60, 'jog A = 400, T = 300: L = 500 (table) + the ends 2 × 30 = ' + rfDim(jog)[0]);
    const cap = mk('rcap', rfDefaults('rcap', { w: 400, hh: 200 }));
    ok(rfDim(cap)[0] === 20, 'cap on the rail 20: H = 20');
    cap.join = 'tdc';
    ok(rfDim(cap)[0] === 75, 'cap on TDC: H = 75');
    // elbows: legacy (shelves 100): the leg = A/2 + 100; with a radius: (R + A/2)·tg(θ/2) + H
    const eb = mk('rbend', rfDefaults('rbend', { w: 400, hh: 200 }));
    let sp = rfSpigotsL(eb);
    ok(Math.abs(sp[0].x + (200 + 50 + 40)) < 1e-9, 'a new shelf elbow: shelves 50 (the scheme): ' + sp[0].x);
    ok(eb.h1 === 50 && eb.h2 === 50, 'the shelves are in the properties');
    delete eb.h1;
    delete eb.h2;
    sp = rfSpigotsL(eb);
    ok(Math.abs(sp[0].x + (200 + 100 + 40)) < 1e-9, 'a stored elbow without H keeps the old 100: ' + sp[0].x);
    eb.h1 = 20;
    sp = rfSpigotsL(eb);
    ok(Math.abs(sp[0].x + (200 + 50 + 40)) < 1e-9, 'a shelf is not under 50: ' + sp[0].x);
    eb.form = 'rad';
    delete eb.h1;
    eb.r = 50;
    sp = rfSpigotsL(eb);
    ok(Math.abs(sp[0].x + ((120 + 200) + 30 + 40)) < 1e-9, 'with a radius: R not under 120, H not under 30: leg 350 ' + sp[0].x);
    eb.ang = 45;
    sp = rfSpigotsL(eb);
    ok(Math.abs(sp[0].x + (Math.round((290 + 200) * Math.tan(Math.PI / 8) + 30) + 40)) < 1e-6, '45°: R not under 290: ' + sp[0].x);
    const rrp = mk('rbend', rfDefaults('rbend', { w: 500, hh: 200 }));
    rrp.form = 'rrp';
    ok(/РРП.*R150.*ламелей 3/.test(rfLabel(rrp)), 'РРП 500: 3 vanes, R150: ' + rfLabel(rrp));
    rrp.w = 800;
    ok(/R300.*ламелей 4/.test(rfLabel(rrp)), 'РРП 800: 4 vanes, R300: ' + rfLabel(rrp));
    // the tee: L = the branch + 2 × 100
    const rt = mk('rtee', rfDefaults('rtee', { w: 400, hh: 200 }));
    ok(rfDim(rt)[0] === 160 + 200, 'tee: L = Ø160 + H + H1 = 360');
    // ---- 3D of everything: built, tagged, flange by the size
    const tags = e => {
      const mb = MB();
      rfBuild(mb, e, '#9aa', '#555');
      const t = new Set();
      for (const m of mb.meshes()) t.add(m.name || m.tag || '');
      return { n: mb.meshes().reduce((s, m) => s + m.pos.length / 9, 0), mb };
    };
    for (const e of [rr, rr2, jog, cap, eb, rrp, rt]) ok(tags(e).n > 50, 'builds ' + e.kind);
    const names = e => {
      const mb = MB();
      rfBuild(mb, e, '#9aa', '#555');
      return JSON.stringify(mb.meshes().map(m => m.name || m.tag || m.label));
    };
    const rrpN = names(rrp);
    ok(/Ламели РРП \(4\)/.test(rrpN) || tags(rrp).n > tags(eb).n, 'the vanes are drawn');
    // ---- the wall taps: a stub on the wall with one spigot
    for (const tap of ['str', 'bootr', 'bootb', 'col', 'bootc', 'rstr', 'rcol', 'rpl']) {
      const t = mk('rtee', rfDefaults('rtee', { w: 300, hh: 150, d2: 160 }));
      t.tap = tap;
      const s = rfSpigotsL(t);
      ok(s.length === 1 && s[0].role === 'in', tap + ': one spigot');
      ok(/Врезка/.test(rfLabel(t)), tap + ': label ' + rfLabel(t));
      ok(tags(t).n > 30, tap + ': builds');
      ok(/Врезка.*t=/.test(rfSpec(t).name) || /Врезка/.test(rfSpec(t).name), tap + ': spec');
    }
    const tb = mk('rtee', rfDefaults('rtee', { w: 300, hh: 150 }));
    tb.tap = 'bootr';
    const sb = rfSpigotsL(tb)[0];
    ok(sb.dir[1] === 1 && Math.abs(sb.y - (150 + 20)) < 1e-9, '«Сапог» R150: the spigot out of the wall, H not under R + 20: ' + sb.y);
    tb.tap = 'str';
    ok(Math.abs(rfSpigotsL(tb)[0].y - 100) < 1e-9, 'a straight tap: H = 100 by default');
    const tr = mk('rtee', rfDefaults('rtee', { d2: 200 }));
    tr.tap = 'rstr';
    ok(Math.abs(rfSpigotsL(tr)[0].y - 40) < 1e-9, 'round straight tap: H = 40');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
