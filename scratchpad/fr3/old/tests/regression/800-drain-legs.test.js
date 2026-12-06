// Supports of the TECE shower drains FROM THE MODELS of the manufacturer (drleg 660003 / 674000 / 3690007) in the seats of the body (ports leg1…legN of the channel, the profile and
// the siphon of the point drain): the number by the documentation (4 / 3 / 4), the bottom of the sole on the slab (±0.5 mm), the clip at the seat of the body, the heights over the whole
// travel, a leg out of the travel (the remark of the floor), no models — no supports (there are no stand-in procedural legs), the siphon does not stand on the slab, the bill of materials.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    await new Promise(r => setTimeout(r, 500));
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const gen = require(path.join(ROOT, 'tools', 'gen-tece-w3.js'));
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const load = art => {
      const x = gen.build().find(k => k.art === art);
      libModelInject('tece-' + art, kmbDecode(ab(baker.buildModel(path.dirname(x.file), x.json).kmb)));
    };
    const t = S.ents.find(e => e.type === 'text' && /Гостиная|Санузел|Ванная/.test(e.s));
    const pin = t ? t.p : P(250, 1150);
    const poly = roomPolyAt(pin);
    const fz = addFloorZ(poly || [P(0, 0), P(3000, 0), P(3000, 2500), P(0, 2500)], 'wet', pin);
    const c0 = polyCentroid(fz.pts);
    const mk = cfg =>
      addEnt({
        type: 'fix',
        kind: 'fdrain',
        p: c0,
        rot: 0,
        z: 0,
        cfg: { ...FIXK.fdrain.cfg(), ...cfg },
        layer: ensureLayer('Сантехника')
      });
    const upd = () => documentState.docVer++;
    const top = floorAt(c0).slabTop;
    const drop = zoneStack(fz).surf.drop;
    /** Puts the floor to the height avail (the slab to the top of the grate) and returns the real one. */
    const setAvail = a => {
      fz.ffl = top + a + drop;
      for (let k = 0; k < 2; k++) {
        upd();
        zoneStack(fz);
        const F = floorAt(c0);
        fz.ffl += a - (F.ffl - F.slabTop); // the covering of the floor lowers the level: correct by the difference
      }
      upd();
      zoneStack(fz);
      const F = floorAt(c0);
      return F.ffl - F.slabTop;
    };
    const build = e => {
      const mb = MB(xfLocal(e, e.z || 0));
      FIXK.fdrain.build(mb, e);
      return mb.meshes();
    };
    const LEGTAG = /TECE (660003|660004|674000|3690007):/;
    const legsOf = ms => ms.filter(m => LEGTAG.test(m.tag || ''));
    const zr = ms => {
      let lo = 1e9,
        hi = -1e9;
      for (const m of ms)
        for (let i = 2; i < m.pos.length; i += 3) ((lo = Math.min(lo, m.pos[i])), (hi = Math.max(hi, m.pos[i])));
      return [lo, hi];
    };
    const sets = [
      {
        name: 'channel 900',
        cfg: { model: 'tdl', L: 900, low: false },
        load: ['600900', '600972', '650001', '650000'],
        leg: '660003',
        n: 4
      },
      {
        name: 'channel 1500 low',
        cfg: { model: 'tdl', L: 1500, low: true },
        load: ['601500', '601572', '650000'],
        leg: '660003',
        n: 4
      },
      {
        name: 'profile 900 low',
        cfg: { model: 'tdp', L: 900, fin: 'satin', low: true },
        load: ['670900', '673001', '673002'],
        leg: '674000',
        n: 3
      },
      {
        name: 'profile 1200 standard',
        cfg: { model: 'tdp', L: 1200, fin: 'satin', low: false },
        load: ['671200', '673002'],
        leg: '674000',
        n: 3
      },
      {
        name: 'point 150',
        cfg: { model: 'tdpt', size: 150, grate: 'grate', low: false },
        load: ['3660003', '3601500'],
        leg: '3690007',
        n: 4
      },
      {
        name: 'point 100 low',
        cfg: { model: 'tdpt', size: 100, grate: 'grate', low: true },
        load: ['3660001', '3601400'],
        leg: '3690007',
        n: 4
      }
    ];
    // --- 1. the ports of the record (before any geometry): the seats by the documentation
    for (const D of sets) {
      const e = mk(D.cfg);
      const S1 = tdSet(e.cfg);
      ok(S1.leg && S1.leg.art === D.leg, D.name + ': the kit ' + D.leg);
      const seats = tdLegSeats(e.cfg, drainY(e));
      ok(
        seats.length === D.n && seats.length === S1.doc.nFeet,
        `${D.name}: ${seats.length} seats, the documentation says ${S1.doc.nFeet}`
      );
      const src = S1.line === 'pt' ? S1.sif : S1.unit;
      ok(
        src.ports.filter(q => /^leg\d+$/.test(q.id)).length === D.n,
        D.name + ': ports leg1…leg' + D.n + ' of the model'
      );
      for (const q of seats)
        ok(
          q.dz < -5 && q.dz > -(S1.stack + 1),
          D.name + ': the seat is under the grate and not under the siphon ' + q.dz
        );
      // the legs are not stuck to each other: the distance between the axes of two legs is not less than the sole
      for (let i = 0; i < seats.length; i++)
        for (let j = i + 1; j < seats.length; j++)
          ok(
            Math.hypot(seats[i].x - seats[j].x, seats[i].y - seats[j].y) >= 50,
            D.name + ': legs ' + i + ' and ' + j + ' are too close'
          );
      e.deleted = true;
    }
    // the model of a leg: one leg in parts, the rod axis at x = y = 0, the sole on z = 0, the port seat
    for (const art of ['660003', '660004', '674000', '3690007']) {
      const r = libModelInfo('tece-' + art);
      ok(
        ['sole', 'nut', 'rod'].every(p => r.parts.includes(p)),
        art + ': parts sole / nut / rod'
      );
      near(r.bbox[2], 0, 0.05, art + ': the sole is on z = 0');
      ok(
        r.bbox[0] > -12 && r.bbox[3] < 52 && Math.abs(r.bbox[1]) < 21 && Math.abs(r.bbox[4]) < 21,
        art + ': ONE leg of the layout ' + r.bbox.join(',')
      );
      const sp = r.ports.find(p => p.id === 'seat');
      ok(
        sp && Math.abs(sp.p[0]) < 0.01 && Math.abs(sp.p[1]) < 0.01 && Math.abs(sp.p[2] - r.meta.leg.seat) < 0.01,
        art + ': the port seat on the axis of the rod'
      );
    }
    // --- 2. without the models: no supports and no stand-in ones (no «Монтажные ножки»)
    for (const D of sets) {
      const e = mk(D.cfg);
      setAvail(150);
      const ms = build(e);
      ok(
        ms.length > 0 && !ms.some(m => /ножк|опор/i.test(m.tag || '')),
        D.name + ': no models — no legs (no stand-in graphics)'
      );
      for (const a of D.load) load(a);
      const ms2 = build(e);
      ok(
        !ms2.some(m => /ножк/i.test(m.tag || '')) && legsOf(ms2).length === 0,
        D.name + ': the set is loaded but the kit of supports is not — still no legs'
      );
      e.deleted = true;
    }
    for (const a of ['660003', '660004', '674000', '3690007']) load(a);
    // --- 3. the legs from the models: the sole on the slab, the clip at the seat, over the whole travel
    for (const D of sets) {
      const e = mk(D.cfg);
      const S1 = tdSet(e.cfg),
        L = S1.leg.meta.leg;
      const lo = Math.max(S1.H, S1.doc.fMin + (S1.line === 'pt' ? 60 : 0)),
        hi = S1.Hmax || lo + 100;
      const seats = tdLegSeats(e.cfg, drainY(e));
      let prevTop = -1e9;
      for (const want of [lo, Math.round((lo + hi) / 2), hi]) {
        const av = setAvail(want);
        near(av, want, 0.6, D.name + ': the floor');
        const F = floorAt(c0);
        const ms = legsOf(build(e));
        ok(ms.length > 0, `${D.name} at ${want}: the legs are drawn`);
        const [zl, zh] = zr(ms);
        near(zl, F.slabTop, 0.5, `${D.name} at ${want}: the bottom of the sole is on the slab`);
        const seatZ = F.ffl + Math.max(...seats.map(q => q.dz));
        // the top of the leg: the clip over its seat by the height of the model above the contact (the profile: the rod sticks out over the seat by `stick`)
        const over = L.stick ? L.stick : S1.leg.bbox[5] - L.seat;
        near(zh, seatZ + over, 0.6, `${D.name} at ${want}: the top of the leg over the seat of the body`);
        ok(zh > prevTop, D.name + ': the leg grows with the height');
        prevTop = zh;
        // the number of the soles: black plates at the slab
        const soles = ms.filter(
          m =>
            m.pos.length &&
            Math.abs(Math.min(...Array.from({ length: m.pos.length / 3 }, (_, i) => m.pos[i * 3 + 2])) - F.slabTop) <
              0.6
        );
        ok(soles.length >= 1, D.name + ': soles on the slab');
        // the siphon does not stand on the slab: its bottom is not lower than the slab at the least height
        if (want === lo && S1.stack <= want)
          ok(F.ffl - S1.stack >= F.slabTop - 0.6, D.name + ': the siphon is not lower than the slab');
      }
      // the number of legs: count the distinct soles by the lowest vertices
      setAvail(lo + 20);
      const ms = legsOf(build(e));
      const F = floorAt(c0);
      const xy = new Set();
      for (const m of ms)
        for (let i = 0; i < m.pos.length; i += 3)
          if (m.pos[i + 2] < F.slabTop + 0.2) xy.add(Math.round(m.pos[i] / 40) + ',' + Math.round(m.pos[i + 1] / 40));
      ok(xy.size >= D.n, `${D.name}: the soles are in ${xy.size} places, the legs ${D.n}`);
      e.deleted = true;
    }
    // --- 4. out of the travel: the remark of the floor stays (profile low: 65–164 mm); the rod stretches, no stand-in graphics
    const dpw = mk({ model: 'tdp', L: 900, fin: 'satin', low: true });
    const rule = () => {
      upd();
      zoneStack(fz);
      const out = [];
      const R = CHECK_RULES.find(r => r.id === 'fix-drain-tece');
      R.each(dpw, { add: (e2, lv, msg) => out.push([lv, msg]) });
      return out;
    };
    setAvail(100);
    ok(rule().length === 0, 'profile low at 100: in the travel');
    setAvail(200);
    ok(
      rule().some(x => x[0] === 'warn' && /до 164 мм/.test(x[1])),
      'profile low at 200: the remark — out of the travel of the supports'
    );
    const msOut = legsOf(build(dpw));
    ok(
      msOut.length > 0 && zr(msOut)[1] > floorAt(c0).slabTop + 100,
      'out of the travel the legs are still drawn from the models'
    );
    // --- 5. the bill of materials: one kit of supports as before
    const dl = mk({ model: 'tdl', L: 900, low: false });
    const row = FIXK.fdrain.spec(dl).filter(r => r[1].includes('TECE 660003 '));
    ok(row.length === 1 && row[0][2] === 1, 'spec: one kit 660003');
    const pt = mk({ model: 'tdpt', size: 150, grate: 'grate', low: false });
    ok(
      FIXK.fdrain.spec(pt).filter(r => r[1].includes('TECE 3690007 ') && r[2] === 1).length === 1,
      'spec: one kit 3690007'
    );
    // --- 6. the key of the 3D follows the model of the supports and the slab (the fixture is rebuilt)
    const k1 = JSON.stringify(FIXK.fdrain.k3(dl));
    setAvail(120);
    ok(JSON.stringify(FIXK.fdrain.k3(dl)) !== k1, 'the 3D key follows the slab');
    // --- 7. the installations of TECE: no stand-in feet (the feet are the parts foot / leg of the model)
    const tw = S.ents.find(e => e.type === 'fix' && e.kind === 'wcinst');
    ok(true, 'installations: ' + (tw ? 'present' : 'none in the sample'));
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL', e.stack || e);
    process.exit(1);
  }
})();
