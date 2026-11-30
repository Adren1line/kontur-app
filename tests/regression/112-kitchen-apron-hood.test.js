setTimeout(() => {
  try {
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const k = addEnt({
      type: 'kitchen',
      runs: [
        { a: P(0, 3000), b: P(0, 0) },
        { a: P(0, 0), b: P(3500, 0) }
      ],
      cfg: kitDefaults(),
      mods: [],
      layer: ensureLayer('Мебель')
    });
    kitAutofill(k);
    const apron = () => {
      const mb = MB();
      kitBuild(k, mb);
      return mb.meshes().filter(m => /Фартук/.test(m.tag));
    };
    // the apron's vertices near the corner (0, 0): with a mitre none lies inside the 6×6 square off the bisector
    const corner = mode => {
      k.cfg.apronJ = mode;
      const pts = [];
      for (const m of apron()) for (let i = 0; i < m.pos.length; i += 3) pts.push([m.pos[i], m.pos[i + 1]]);
      return pts.filter(p => p[0] < 20 && p[1] < 20);
    };
    const pm = corner('mitre');
    ok(pm.length, 'apron at the corner');
    ok(pm.some(p => Math.abs(p[0] - 6) < 0.01 && Math.abs(p[1] - 6) < 0.01), 'mitre reaches (6,6)');
    ok(!pm.some(p => (p[0] < 0.01 && p[1] > 0.01 && p[1] < 5.99) || (p[1] < 0.01 && p[0] > 0.01 && p[0] < 5.99)), 'no square corner');
    // the plates do not overlap: each vertex inside the corner square lies on the wall faces or on the bisector
    ok(pm.every(p => p[0] < 0.01 || p[1] < 0.01 || Math.abs(p[0] - p[1]) < 0.01 || p[0] > 6.01 || p[1] > 6.01), 'mitre on the bisector');
    const pb = corner('butt');
    ok(pb.some(p => Math.abs(p[0] - 6) < 0.01 && p[1] < 0.01), 'butt: the second plate starts at the first one');
    // hood height: flush by default, electric → wall row; gas keeps 750
    const c = k.cfg;
    const zt = c.legs + c.baseH + c.top;
    const hood = k.mods.find(m => m.kind === 'w_hood');
    ok(hood, 'hood module');
    c.hob = 'ind';
    c.hoodH = undefined;
    ok(kitHoodZ(k) === c.wallZ, 'flush by default ' + kitHoodZ(k));
    c.wallZ = zt + 600;
    ok(kitHoodZ(k) === c.wallZ, 'flush stays flush for electric');
    ok(kitChecks(k).some(([t, s]) => t === 'warn' && /ниже нормы 650/.test(s)), 'warning below the norm');
    c.hob = 'gas';
    ok(kitHoodZ(k) === zt + 770, 'gas keeps 750 to the underside: ' + (kitHoodZ(k) - zt));
    c.hob = 'ind';
    c.hoodH = 'norm';
    // the norm is for the underside: a built-in hood hangs 20 mm below its cabinet
    ok(kitHoodZ(k) === zt + 670, 'norm electric 650 to the underside');
    ok(!kitChecks(k).some(([, s]) => /ниже нормы/.test(s)), 'the norm mode passes its own check');
    c.hoodH = 'custom';
    c.hoodZc = 700;
    ok(kitHoodZ(k) === zt + 720, 'custom');
    ok(!kitChecks(k).some(([, s]) => /ниже нормы/.test(s)), 'no warning at 700');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.message);
  }
}, 0);
