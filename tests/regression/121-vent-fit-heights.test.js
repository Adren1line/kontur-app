setTimeout(() => {
  try {
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sceneState.raw = true;
    S.ceil = 2700;
    S.vent = defaultVent();
    const lay = ensureLayer('Вентиляция');
    const near = (p, q, t = 0.6) => Math.hypot(p.x - q[0], p.y - q[1]) < t && Math.abs((p.z != null ? p.z : 0) - q[2]) < 1.1;
    // a run at 2400, a reducer into it: Ø of the duct, the smaller Ø next, the part at the run height
    const c = mkDuct();
    c.onInput('в');
    c.onValue(2400);
    c.onPoint(P(0, 0));
    c.onPoint(P(6000, 0));
    c.onEnter();
    const m = S.ents.find(e => e.type === 'duct');
    ok(m.z === 2400 && m.d === 160, 'run ' + m.z + ' ø' + m.d);
    const r = insertInline('red', m, 1, P(2000, 0), { d2: 250 });
    ok(r && r.d === 160 && r.d2 === 125 && r.z === 2400, 'reducer down from the duct Ø: ' + (r && [r.d, r.d2, r.z]));
    const ducts = () => S.ents.filter(e => e.type === 'duct').sort((a, b) => a.pts[0].x - b.pts[0].x);
    const [d1, d2] = ducts();
    const sp = hvSpigots(r);
    ok(near(Object.assign({ z: d1.z }, d1.pts[1]), sp[0].p) && near(Object.assign({ z: d2.z }, d2.pts[0]), sp[1].p), 'the ends on the spigots');
    ok(d2.d === 125, 'after the reducer — the smaller Ø');
    // the height of the reducer: the duct ends go with it by vertical steps
    pushUndo();
    const tok = XT.hvu.portsOf(r);
    ok(tok.length === 2, 'two linked ends');
    r.z = 2200;
    XT.hvu.followPorts(r, tok);
    const s2 = hvSpigots(r);
    const e1 = d1.pts[d1.pts.length - 1],
      e2 = d2.pts[0];
    ok(e1.z === 2200 && e2.z === 2200, 'ends at 2200: ' + e1.z + ' ' + e2.z);
    ok(d1.pts[d1.pts.length - 2].z === 2400 && Math.hypot(d1.pts[d1.pts.length - 2].x - e1.x, d1.pts[d1.pts.length - 2].y - e1.y) < 2, 'vertical step in the duct before');
    ok(Math.hypot(e1.x - s2[0].p[0], e1.y - s2[0].p[1]) < 0.6, 'still on the spigot');
    for (const d of ducts()) ok(build3(d).raw.length, 'builds');
    // the duct height in properties: the whole run moves, its steps stay
    fieldSet(d2, 'z', '2600');
    ok(d2.z === 2600, 'duct axis');
    // the tee Ø: the duct follows
    const t = insertInline('tee', d2, d2.pts.length - 1, P(4500, 0), {});
    ok(t && t.z === 2600 && t.d === 125, 'tee at the run height and Ø: ' + (t && [t.z, t.d]));
    const tk = XT.hvu.portsOf(t);
    t.d = 160;
    XT.hvu.followPorts(t, tk);
    ok(ducts().filter(d => tk.some(l => l.d === d)).every(d => d.d === 160), 'the ducts take the new Ø');
    // a fitting clicked at a free duct end goes onto it
    const last = ducts()[ducts().length - 1];
    const end = last.pts[last.pts.length - 1];
    const f = attachAtEnd('red', P(end.x + 30, end.y + 20), {});
    ok(f && f.z === Math.round(last.pts[last.pts.length - 1].z ?? last.z) && f.d === last.d, 'on the free end: ' + (f && [f.z, f.d, f.d2]));
    const fs = hvSpigots(f)[0];
    ok(Math.hypot(fs.p[0] - end.x, fs.p[1] - end.y) < 0.6, 'inlet on the end');
    // a vertical duct end refuses
    const v = mkDuct();
    v.onPoint(P(0, 3000));
    v.onPoint(P(2000, 3000));
    v.onInput('в');
    v.onValue(1500);
    v.onEnter();
    const vd = S.ents[S.ents.length - 1];
    ok(vd.pts.length === 3, 'riser at the end');
    ok(!attachAtEnd('red', vd.pts[2], {}), 'no fitting on a vertical end');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack);
  }
}, 0);
