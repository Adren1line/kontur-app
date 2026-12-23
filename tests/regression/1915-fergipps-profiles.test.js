// pf1: the library of the profiles Fergipps / Interior Center — the sizes of every section against the drawings, closed simple contours with cavities, the choice
// by the kind of a trim, the gap of the sheet at a shadow profile, the slot of a profile in the field, the strip in the groove, the rails, the slot exhaust, the specification.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t = 0.06) => Math.abs(a - b) <= t;
    // 1. the sizes signed on the drawings: [width, height] of the contour
    const SZ = {
      'tp20-12': [47.14, 41.17],
      'tp20-95': [44.2, 38.4],
      'tp12-12': [33.5, 35],
      'tp12-95': [33.5, 32.3],
      bp80: [44.63, 68.98],
      tv50: [72.4, 53.9],
      ok40: [42.6, 12.5],
      sk60: [118.09, 68.98],
      vp23: [51.7, 104],
      st50: [113.28, 47.8],
      sl35: [83.11, 32.29],
      micro: [16, 5.8],
      microl: [16.2, 25.8],
      lmax: [16.2, 35.6],
      pp30: [12.7, 30],
      rev15: [17.5, 36],
      rev20: [17.5, 36],
      p11: [15, 11.2],
      p8: [12, 11.2]
    };
    ok(
      FG_PROFILES.length === FERGIPPS_ROWS.length + 3,
      'the profiles and the three joints of a wall: ' + FG_PROFILES.length
    );
    for (const [k, [w, h]] of Object.entries(SZ)) {
      const p = getProf('fg_' + k, 'trim');
      ok(p.id === 'fg_' + k, 'in the registry: ' + k);
      ok(near(p.d, w, 0.08) && near(p.h, h, 0.08), `${k}: ${p.d} × ${p.h}, the drawing ${w} × ${h}`);
    }
    // the sizes inside of the contour: the clear gap and the width of the slot
    const xsAt = (p, y) => {
      const o = [];
      for (let i = 0; i < p.pts.length; i++) {
        const a = p.pts[i],
          b = p.pts[(i + 1) % p.pts.length];
        if (a[1] > y !== b[1] > y) o.push(a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]));
      }
      return o.sort((a, b) => a - b);
    };
    const slot = (id, y, w) => {
      const x = xsAt(getProf('fg_' + id, 'trim'), y),
        l = Math.max(...x.filter(v => v < 0)),
        r = Math.min(...x.filter(v => v > 0));
      ok(near(r - l, w, 0.1), `${id}: the slot ${r - l}, the drawing ${w}`);
    };
    slot('sk60', 0, 81.32);
    slot('st50', 0, 48.6);
    slot('sl35', -5, 36.51);
    slot('rp12', 0, 12.3);
    slot('p11', -5, 11);
    slot('p8', -5, 8);
    slot('ok40', -0.5, 6);
    slot('vp23', 0, 23.7);
    slot('m02-mid', 0, 2 * 52.26);
    for (const [id, g] of [
      ['pp6', 6],
      ['tp20-12', 20],
      ['tp20-95', 20],
      ['tp12-12', 12.3],
      ['tp12-95', 12.3],
      ['bp80', 20.49]
    ])
      ok(near(xsAt(getProf('fg_' + id, 'trim'), 0)[0], g), `${id}: the clear gap at the plane of the ceiling`);
    // 2. contours: closed, not degenerate, without crossings (the cuts to the cavities touch), the cavities are not filled
    const cross = (a, b, c, d) => {
      const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
      return o(a, b, c) * o(a, b, d) < -1e-6 && o(c, d, a) * o(c, d, b) < -1e-6;
    };
    for (const p of FG_PROFILES) {
      for (const q of [p.pts, ...p.parts.map(x => x.pts), ...p.led]) {
        ok(q.length >= 3 && q.every(v => v.length === 2 && v.every(Number.isFinite)), p.id + ': points');
        let A = 0;
        for (let i = 0; i < q.length; i++) {
          const a = q[i],
            b = q[(i + 1) % q.length];
          A += a[0] * b[1] - b[0] * a[1];
          ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-6, p.id + ': no zero edges');
          for (let j = i + 2; j < q.length; j++)
            if (!(i === 0 && j === q.length - 1))
              ok(!cross(a, b, q[j], q[(j + 1) % q.length]), `${p.id}: edges ${i} and ${j} cross`);
        }
        ok(Math.abs(A) > 0.5, p.id + ': area');
      }
      ok(
        p.group.startsWith('Fergipps · ') && p.len >= 2000 && p.kinds && p.kinds.every(k => TRIMK[k]),
        p.id + ': the group, the bar, the kinds'
      );
    }
    ok(
      getProf('fg_sk60', 'trim').cav === 3 &&
        getProf('fg_bp80', 'trim').cav === 1 &&
        getProf('fg_sl35', 'trim').cav === 1,
      'cavities'
    );
    for (const k of ['pp6', 'delta', 'contour', 'hp70', 'hp80', 'v2', 'microled', 'p8'])
      ok(getProf('fg_' + k, 'trim').tbd, k + ': «уточнить»');
    ok(fgFind('БП80').length === 1 && fgFind('реверс').length === 0 && fgFind('reverse').length === 2, 'search');

    // 3. a small scene: one wall, a GKL ceiling, a profile at the wall
    sample('villa');
    const wt = S.wtypes.find(t => t.kind === 'knauf') || S.wtypes[0];
    const scene = () => {
      S.ents.length = 0;
      S.x.cut = { mode: 'low', h: 40 };
      const w = addEnt({ type: 'wall', a: P(0, 0), b: P(3000, 0), th: 150, h: 2700, z: 0, wt: wt.id, layer: 'Стены' });
      const c = addEnt({
        type: 'ceil',
        kind: 'gkl',
        sys: 'П113',
        layers: 1,
        sheet: 'ГКЛ',
        z: 2500,
        gap: 200,
        stepC: 500,
        stepB: 1000,
        stepH: 900,
        pts: [P(0, 75), P(3000, 75), P(3000, 2000), P(0, 2000)],
        layer: 'Потолки'
      });
      changed();
      return { w, c };
    };
    const trim = (o, pts) =>
      addEnt({
        type: 'trim',
        zone: 'ceil',
        z: 2500,
        side: 'L',
        closed: false,
        pts: pts || [P(0, 75), P(3000, 75)],
        layer: 'Переходные элементы',
        ...o,
        color: getProf(o.prof, 'trim').color
      });
    const spec = () => specRowsPriced({ thumbs: false });
    const rowQ = re => {
      const r = spec().filter(x => re.test(x.name));
      return r.length ? r.reduce((a, x) => a + x.q, 0) : null;
    };
    const minY = c => Math.min(...ceilOutline(c).map(p => p.y));
    for (const id of ['pp6', 'tp12-12', 'tp20-12', 'bp80']) {
      const { c } = scene();
      const pn0 = ceilLayout(c).profL;
      const t = trim({ kind: 'shadowC', prof: 'fg_' + id });
      changed();
      const p = getProf('fg_' + id, 'trim');
      ok(near(minY(c), 75 + p.seat, 0.01), `${id}: the sheet ends on the fin, ${minY(c) - 75} / ${p.seat}`);
      // the fin is outside of the sheet, the flange over it: no metal inside of the sheet
      const inSheet = xsAt(p, -6).filter(x => x > p.seat + 0.35 && x < p.seat + 0.01);
      ok(!inSheet.length && p.seat > p.gap, id + ': the metal is not in the sheet');
      ok(
        pn0 === 0 && near(ceilLayout(c).profL, 3),
        id + ': no perimeter track along the profile: ' + ceilLayout(c).profL
      );
      ok(XT.trim.build3(t), id + ': 3D');
    }
    {
      const { c } = scene();
      const t = trim({ kind: 'shadowC', prof: 'fg_bp80' });
      t.gapw = 35;
      changed();
      ok(near(minY(c), 75 + 35 + (29.1 - 20.49), 0.01), 'БП80: the gap 35 mm moves the sheet: ' + (minY(c) - 75));
      t.gapw = 90;
      changed();
      ok(minY(c) < 75 + 49, 'БП80: not more than 40 mm');
    }
    {
      // the sheet 9,5 and the profile for it
      const { c } = scene();
      c.sht = 9.5;
      trim({ kind: 'shadowC', prof: 'fg_tp12-95' });
      changed();
      ok(ceilTh(c) === 9.5 && !validate().some(i => /под ГКЛ/.test(i.msg)), 'the sheet 9,5 fits the profile');
      c.sht = '';
      changed();
      ok(
        validate().some(i => /под ГКЛ 9,5/.test(i.msg)),
        'a mismatch of the sheet is told'
      );
      ok(
        spec().some(r => /1200×2500×12,5/.test(r.name)),
        'the sheet 12,5 in the specification'
      );
    }
    // 4. a profile in the field: the slot in the ceiling, no board, the strip, the specification
    {
      const { c } = scene();
      const A0 = ceilLayout(c).A;
      const t = trim({ kind: 'ledR', prof: 'fg_sl35' }, [P(300, 1000), P(2800, 1000)]);
      changed();
      ok(
        near(A0 - ceilLayout(c).A, (2.5 * 2 * 19.5) / 1000, 0.004),
        'the slot of the light line: ' + (A0 - ceilLayout(c).A)
      );
      ok(
        !ceilBoards(c).some(b => Math.abs(b.a.y - 1000) < 60 && Math.abs(b.b.y - 1000) < 60),
        'no board along the slot'
      );
      ok(XT.trim.ledSegs(t).length === 1, 'one strip');
      XT.trim.action(t, 'trimled');
      const L = S.ents.find(e => e.type === 'ledline');
      ok(L && L.src === t.id && L.prof === 'none', 'the strip follows the profile');
      XT.trim.action(t, 'trimled');
      ok(S.ents.filter(e => e.type === 'ledline').length === 1, 'not twice');
      const [a, b, bx] = XT.trim.ledSegs(t)[0];
      ok(
        near(a[0], 300) && near(b[0], 2800) && near(a[1], 1000, 0.3) && a[2] > 2514 && a[2] < 2517 && bx.w > 5,
        'the place of the strip: ' + JSON.stringify([a, b, bx])
      );
      ok(XT.ledline.build3(L) && ledLen(L) === 2500, 'the strip in 3D');
      ok(
        near(rowQ(/^Fergipps Световая линия СЛ-ТР 35, [^—]*$/), 2.5),
        'metres: ' + rowQ(/^Fergipps Световая линия СЛ-ТР 35/)
      );
      ok(
        rowQ(/СЛ-ТР 35, .* — хлыстов по 2.?000 мм/) === 2,
        'bars: ' +
          spec()
            .map(r => r.name)
            .filter(n => /СЛ-ТР/.test(n))
      );
      ok(
        rowQ(/Стыки хлыстов: Fergipps Световая/) === 1 && near(rowQ(/Рассеиватель силиконовый для «Световая/), 2.5),
        'joints and the diffuser'
      );
      ok(!spec().some(r => /Профиль алюминиевый .* для LED-ленты/.test(r.name)), 'the strip has no profile of its own');
      t.dif = 'no';
      changed();
      ok(rowQ(/Рассеиватель силиконовый/) == null, 'without the diffuser');
    }
    // the damper of a stretch ceiling, the clamps, the insert
    {
      scene();
      trim({ kind: 'shadowC', prof: 'fg_delta' });
      trim({ kind: 'plinth', prof: 'fg_micro', zone: 'floor', z: 0 });
      trim({ kind: 'hplinth', prof: 'fg_hp70', zone: 'floor', z: 0 });
      changed();
      ok(near(rowQ(/Демпфер для натяжного потолка/), 3), 'the damper');
      ok(rowQ(/Зажимы .*7 на хлыст/) === 14, 'the clamps: 2 bars × 7 = ' + rowQ(/Зажимы/));
      ok(near(rowQ(/Вставка плинтуса 70 мм/), 3), 'the insert');
    }
    // the floating edge ТВ50: no board at the free edge
    {
      const { c } = scene();
      const b0 = ceilBoards(c).filter(b => Math.abs(b.a.y - 2000) < 5 && Math.abs(b.b.y - 2000) < 5).length;
      trim({ kind: 'shadowC', prof: 'fg_tv50' }, [P(3000, 2000), P(0, 2000)]);
      changed();
      const b1 = ceilBoards(c).filter(b => b.a.y > 1950 && b.b.y > 1950).length;
      ok(b0 === 1 && b1 === 0, `the free edge: the board ${b0} → ${b1}`);
      const top = Math.max(
        ...ceilLayout(c)
          .bear.flat()
          .map(q => ceilLayout(c).R.back(q).y)
      );
      ok(top < 2000 - 72, 'the bars stop behind the body: ' + top);
    }
    // 5. the choice of the section by the kind
    {
      const o = k =>
        trimProfOpts({ zone: TRIMK[k].zone, kind: k, prof: 'x' })
          .map(q => q[0])
          .filter(i => String(i).startsWith('fg_'));
      ok(
        o('shadowC').length === 9 && o('curtain').length === 4 && o('ledR').length === 2,
        'the sections of the kinds: ' + [o('shadowC').length, o('curtain').length, o('ledR').length]
      );
      ok(
        o('joint').length === 4 && o('jointW').length === 3 && o('plinth').length === 4 && o('hplinth').length === 7,
        'plinths and joints: ' + [o('joint').length, o('jointW').length, o('plinth').length, o('hplinth').length]
      );
      ok(o('cornice').length === 0, 'not among the cornices');
    }
    // a recessed plinth: the groove by its section
    {
      const { w } = scene();
      const m = trimWallAdd('hplinth', w, 1, {
        type: 'trim',
        kind: 'hplinth',
        prof: 'fg_pp30',
        zone: 'floor',
        z: 0,
        side: 'L',
        closed: false,
        color: '#c3c8ce',
        rec: true
      });
      changed();
      const R = trimRecess(m[0]);
      ok(R && near(R.depth, 12.7) && near(R.z1 - R.z0, 30), 'ПП30: the groove 12,7 × 30: ' + JSON.stringify(R));
    }
    {
      const { w } = scene();
      const m = trimWallAdd('hplinth', w, 1, {
        type: 'trim',
        kind: 'hplinth',
        prof: 'fg_rev20',
        zone: 'floor',
        z: 0,
        side: 'L',
        closed: false,
        color: '#c3c8ce',
        rec: true
      });
      changed();
      ok(near(trimRecess(m[0]).z1, 21.3), 'REVERSE: the facing comes down to the shelf: ' + trimRecess(m[0]).z1);
    }
    // 6. the rails
    for (const [k, rows] of [
      ['fg_ok40', 1],
      ['fg_sk60', 2],
      ['fg_m02', 2],
      ['fg_m02w', 2]
    ]) {
      const { c } = scene();
      const A0 = ceilLayout(c).A;
      const e = addEnt({ ...curtainAtWindow(P(1500, 100), k), layer: 'Отделка' });
      e.ceil = 2500;
      changed();
      ok(crRows(e).length === rows, k + ': the rows');
      ok(ceilLayout(c).A < A0 - 0.02, k + ': the slot in the ceiling');
      ok(!ceilNicheTaken(e.id) && !ceilBoards(c).some(b => b.kind === 'niche'), k + ': no board of a niche');
      ok(XT.curtain.build3(e) && XT.curtain.panel(e).length > 100, k + ': 3D and the panel');
      ok(
        rowQ(/— хлыстов по 2.?000 мм/) >= 1 && rowQ(/Бегунки/) > 0 && rowQ(/Ниша под карниз/) == null,
        k + ': the specification'
      );
    }
    // 7. the slot exhaust ВП23: the profile instead of the box, a flat duct at the side
    {
      const { c } = scene();
      const e = addEnt({
        type: 'hvu',
        kind: 'plen',
        gr: 'fg_vp23',
        p: P(1500, 1000),
        rot: 0,
        L: 1200,
        n: 2,
        z: 2500,
        flow: 100,
        layer: 'Вентиляция'
      });
      changed();
      ok(JSON.stringify(hvDim(e)) === JSON.stringify([1200, 51.7, 102.5]), 'the body: ' + hvDim(e));
      const sp = hvSpigots(e);
      ok(
        sp.length === 2 &&
          sp.every(
            q =>
              q.shape === 'rect' &&
              q.w === 110 &&
              q.hh === 55 &&
              Math.abs(q.dir[2]) < 1e-6 &&
              q.p[2] - q.hh / 2 > 2513 &&
              q.p[2] + q.hh / 2 < 2602
          ),
        'the spigots are at the side over the sheet: ' + JSON.stringify(sp.map(q => [q.p, q.w, q.hh]))
      );
      ok(plenSlot(e).ns === 1 && plenSlot(e).sw === 23.7 && ceilLayout(c).A < 5.8, 'the slot');
      ok(
        near(rowQ(/^Fergipps Линейная вытяжка ВП23, щель 23,7 мм$/), 1.2) &&
          rowQ(/Врезка боковая 110×55/) === 2 &&
          rowQ(/Адаптер решётки/) == null,
        'the specification: ' +
          spec()
            .map(r => r.name)
            .filter(n => /ВП23|Врезка|Адаптер/.test(n))
      );
      e.gr = '';
      changed();
      ok(hvDim(e)[1] === 150 && rowQ(/Адаптер решётки/) === 1, 'the old adapter as before');
    }
    // 8. the project keeps the ids only
    scene();
    trim({ kind: 'shadowC', prof: 'fg_tp12-12' });
    changed();
    ok(!S.profiles.some(p => String(p.id).startsWith('fg_')), 'nothing of the library in the document');
    const svg = fgSheetSvg();
    ok(
      /68,98/.test(svg) && (svg.match(/УТОЧНИТЬ/g) || []).length >= 8 && !/NaN|undefined/.test(svg),
      'the sheet «Профили»'
    );
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL ' + (e.stack || e));
  }
}, 50);
