// W11a. The niche of the built-in trap Viega is closed from the room side: with no drawn finish zone («Заделка ниши» as thick as the sleeve and flush with the finished face, of the size of the niche, the body sunk behind it, the niche deeper, the hole only for the sleeve
// Ø1″ + play, the rosette Ø70 covers it, the body stays behind it); with a drawn finish zone (the zone covers the niche) and for a free trap there is no closing piece; the niche in the body of the wall stays.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const gb = addEnt({
      type: 'wall',
      a: P(-500, 0),
      b: P(6500, 0),
      th: 200,
      h: 2700,
      z: 0,
      wt: 'wt_gb',
      layer: 'Стены'
    });
    const vt = addEnt({
      type: 'fix',
      kind: 'vtrap',
      p: P(1000, -100),
      rot: 0,
      host: gb.id,
      z: 0,
      cfg: { ...FIXK.vtrap.cfg(), z: 600 },
      layer: 'Сантехника'
    });
    const parts = e => {
      const mb = MB();
      FIXK.vtrap.build(mb, e);
      const o = {};
      for (const m of mb.meshes()) (o[m.tag] = o[m.tag] || []).push(m);
      return o;
    };
    const box = ms => {
      const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
      for (const m of ms)
        for (let i = 0; i < m.pos.length; i += 3)
          for (let k = 0; k < 3; k++) {
            b[k] = Math.min(b[k], m.pos[i + k]);
            b[k + 3] = Math.max(b[k + 3], m.pos[i + k]);
          }
      return b;
    };
    // --- 1. a bare wall and a finish by the thickness only (fa / fb): the niche is open, so it is closed: the part of the closing layer inside the wall is the wall's own layer (flush with the face,
    // with a hole for the sleeve only), the part of the finish in front of the face is the mesh «Заделка ниши»
    for (const fin of [0, 12, 30, 80]) {
      gb.fa = gb.fb = fin ? { k: 'tile', th: fin } : undefined;
      documentState.docVer++;
      ok(vtNicheOpen(vt), 'no drawn zone: the niche is open (fin ' + fin + ')');
      const p = parts(vt),
        pl = p['Заделка ниши'],
        g = vtGeo(vt),
        N = vtOf(vt).niche,
        sk = Math.max(0, -g.dy);
      near(g.dy, fin - Math.min(60, Math.max(20, fin)), 0.01, 'the sinking: finish less the layer');
      near(g.yR, fin, 0.01, 'the rosette lies on the finished face');
      // the body is behind the layer, its depth is as on the drawing
      const Bd = box(p['Корпус сифона Viega']);
      near(Bd[4], g.dy, 0.5, 'the front of the body is behind the layer: ' + Bd[4]);
      near(Bd[4] - Bd[1], 50, 1, 'body depth 50 as on the drawing');
      near(portsOf(vt)[0].y, -25 + g.dy, 0.5, 'the port sinks with the body');
      // the wall: the niche is deeper by the sinking; the layer in front of it stays (skip) and has a hole for the sleeve only
      const nich = wallNiches(gb).filter(n => n.id === vt.id),
        main = nich.find(n => /Ниша под/.test(n.n)),
        hole = nich.find(n => /Отверстие под гильзу/.test(n.n));
      near(main.depth, 55 - g.dy, 1, 'niche depth: ' + main.depth);
      near(main.skip || 0, sk, 0.01, 'the layer that stays in the wall');
      ok(-Bd[1] <= main.depth + 0.5, 'the body is inside the niche');
      if (sk > 0) {
        ok(hole && Math.abs(hole.depth - sk) < 0.5, 'a hole in the layer only: ' + (hole && hole.depth));
        const w = hole.x1 - hole.x0;
        ok(w >= 33.3 && w <= 33.3 + 6.5, 'the hole is the sleeve + play: ' + w);
        ok(Math.abs(hole.z1 - hole.z0 - w) < 0.5, 'a square-bounded hole');
        // the layer (the band at the face): only the hole is cut; behind it: the niche
        const h = gb.th / 2,
          front = nicheHoles(gb, nich, -h, -h + sk),
          behind = nicheHoles(gb, nich, -h + sk, -h + main.depth);
        ok(front.length === 1 && Math.abs(front[0].x1 - front[0].x0 - w) < 0.5, 'in the layer only the hole is cut');
        ok(
          behind.length === 1 && Math.abs(behind[0].x1 - behind[0].x0 - 80) < 0.5,
          'behind the layer: the niche 80 wide'
        );
      } else ok(!hole, 'no layer in the wall: no hole entry');
      ok(
        wallNiches(gb).filter(n => n.id === vt.id && /Ниша под/.test(n.n)).length === 1,
        'the niche in the wall stays'
      );
      if (fin < 0.5) {
        ok(!pl, 'a bare wall: the layer is the wall itself, no mesh in front of the face');
        continue;
      }
      // the mesh part of the finish: from the structural face to the finished face, the size of the niche, a hole for the sleeve
      ok(pl && pl.length, 'the finish piece is built (fin ' + fin + ')');
      const B = box(pl);
      ok(Math.abs(B[0] + N.hw) < 0.5 && Math.abs(B[3] - N.hw) < 0.5, 'as wide as the niche');
      ok(Math.abs(B[2] - (600 + N.z0)) < 0.5 && Math.abs(B[5] - (600 + N.z1)) < 0.5, 'as high as the niche');
      near(B[1], 0, 0.5, 'from the structural face');
      near(B[4], fin, 0.5, 'flush with the finished face');
      if (fin <= 60) near(B[4] - B[1] + sk, g.L, 0.5, 'the layer in the wall + in front = the sleeve');
      const R = VT_HOLE();
      let hx = 1e9;
      for (const m of pl)
        for (let i = 0; i < m.pos.length; i += 3) {
          const x = m.pos[i],
            z = m.pos[i + 2];
          if (Math.abs(z - 600) < 0.01 && Math.abs(x) < N.hw - 0.5) hx = Math.min(hx, Math.abs(x));
        }
      ok(hx > 5 && hx <= R + 0.01, 'there is a hole in the piece around the axis: ' + hx);
      let bad = 0;
      for (const m of pl)
        for (let i = 0; i < m.pos.length; i += 3) if (Math.hypot(m.pos[i], m.pos[i + 2] - 600) < 33.3 / 2 - 0.01) bad++;
      ok(!bad, 'the piece has no material inside the hole: ' + bad);
      let hr = 0;
      for (const m of pl)
        for (let i = 0; i < m.pos.length; i += 3) {
          const d = Math.hypot(m.pos[i], m.pos[i + 2] - 600);
          if (d < 25) hr = Math.max(hr, d);
        }
      ok(hr * 2 <= 33.3 + 6.5, 'the hole is not wider than the sleeve + play: ' + hr * 2);
      const Ro = box(p['Розетка (нерж.)']);
      ok((Ro[3] - Ro[0]) / 2 > R + 5, 'the rosette Ø70 covers the hole');
    }
    // --- 1b. a wall too thin for the sunk body: the niche leaves 15 mm and the check says so
    gb.fa = gb.fb = undefined;
    const th0 = gb.th;
    gb.th = 80;
    documentState.docVer++;
    const nt = wallNiches(gb).find(n => n.id === vt.id);
    ok(nt && Math.abs(nt.depth - 65) <= 0.5, 'the niche leaves 15 mm: ' + (nt && nt.depth));
    const tm = validate().filter(
      i => i.id === vt.id && /тонка для встраиваемого сифона Viega 636364: нужно не меньше 90 мм/.test(i.msg)
    );
    ok(
      tm.length === 1,
      'the thin wall remark: ' +
        validate()
          .filter(i => i.id === vt.id)
          .map(i => i.msg)
    );
    gb.th = th0;
    documentState.docVer++;
    ok(!validate().some(i => i.id === vt.id && /тонка/.test(i.msg)), 'no remark on a thick wall');
    // --- 2. a drawn finish zone covers the niche: no closing piece
    gb.fa = gb.fb = undefined;
    gb.zones = [
      {
        id: 'zf',
        side: -1,
        k: 'veneer',
        x0: 0,
        x1: 6000,
        z0: 0,
        z1: 2700,
        mount: 'surface',
        th: 30,
        col: '#c9b79c',
        joint: 'none'
      }
    ];
    documentState.docVer++;
    ok(!vtNicheOpen(vt), 'the zone covers the niche');
    ok(!parts(vt)['Заделка ниши'], 'with a drawn zone there is no closing piece');
    // --- 3. a free trap: nothing to close
    const fr = addEnt({
      type: 'fix',
      kind: 'vtrap',
      p: P(3000, 0),
      rot: 0,
      z: 0,
      cfg: { ...FIXK.vtrap.cfg(), z: 600 },
      layer: 'Сантехника'
    });
    ok(!vtNicheOpen(fr) && !parts(fr)['Заделка ниши'], 'a free trap has no closing piece');
    // --- 4. the spec does not count the closing piece
    ok(FIXK.vtrap.spec(vt).length === 1, 'the spec is one row');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
  function VT_HOLE() {
    return 33.3 / 2 + 1.35;
  }
})();
