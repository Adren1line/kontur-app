// ew1: the lugs of the wires of the panel — the choice by the section and the kind of the terminal, the sizes from the tables (ferrules: Phoenix Contact, DIN 46228-4; ring lugs: the table KYK of the owner), the faces of the ring lug look outwards, the rows of the specification (switched off by LUGS.spec).
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 500));
    // the tables
    ok(RINGS.length === 18, 'the table KYK: 18 rows');
    const r506 = RINGS.find(r => r.type === 'KYK-506');
    ok(r506.A === 5.3 && r506.B === 9.5 && r506.D === 6.6 && r506.L === 27 && r506.l === 13.5 && r506.col === 'жёлтый' && r506.code === '590031', 'KYK-506 from the table');
    const r1002 = RINGS.find(r => r.type === 'KYK-1002');
    ok(r1002.A === 10 && r1002.B === 14.5 && r1002.L === 32 && r1002.s0 === 1.5 && r1002.s1 === 2.5, 'KYK-1002');
    ok(ferruleFor(2.5).col === 'синий' && ferruleFor(2.5).l1 === 14 && ferruleFor(1.5).col === 'чёрный' && ferruleFor(6).col === 'жёлтый' && ferruleFor(6).l2 === 12, 'ferrules by the section');
    ok(ferruleFor(3).mm2 === 4 && ferruleFor(0.3).mm2 === 0.5 && ferruleFor(70).mm2 === 50, 'the nearest not less, the ends of the table');
    // the choice of the ring lug by the section and the screw
    ok(ringFor(1.5).col === 'красный' && ringFor(2.5).col === 'синий' && ringFor(4).col === 'жёлтый' && ringFor(6).col === 'жёлтый', 'colours by the section');
    ok(ringFor(2.5, 4.8).type === 'KYK-502' && ringFor(1, 4.8).type === 'KYK-501' && ringFor(4, 4.8).type === 'KYK-506', 'the smallest hole A >= the screw (M5: 5.3)');
    ok(ringFor(2.5, 8).type === 'KYK-802' && ringFor(4, 12).type === 'KYK-1206' && ringFor(4, 20).type === 'KYK-1206', 'a bigger screw, the largest of the group');
    ok(ringFor(10) === null, 'above 6 mm² the table has no lug');
    ok(lugKindOf({ bus: 'nbus' }) === 'ring' && lugKindOf({ x: 1 }) === 'ferrule', 'the bus screw — a ring, a clamp — a ferrule');
    // the contour: a closed smooth loop round the centre, the angle grows
    const c = ringContour(9.5, 2.2, 4, 5.2);
    ok(c.length > 40, 'a smooth contour, not 6 points: ' + c.length);
    let prev = -1;
    for (const p of c.slice(1)) {
      let t = Math.atan2(p[1], p[0]);
      if (t < 0) t += Math.PI * 2;
      ok(t >= prev - 1e-6, 'the angle grows round the centre');
      prev = t;
    }
    // the plate: the faces look out of the material (checked by the normals against the centre of each wall / the caps)
    const mb = MB();
    const hole = [];
    for (let i = 0; i < 24; i++) hole.push([2.65 * Math.cos((i / 24) * Math.PI * 2), 2.65 * Math.sin((i / 24) * Math.PI * 2)]);
    extrudeLoops(mb, (s, x, y) => [y, s, x], c, hole, [0, 0], -0.4, 0.4, '#ccc');
    let wrong = 0,
      n = 0,
      capUp = 0,
      capDn = 0;
    for (const m of mb.meshes()) {
      const P = m.pos;
      for (let i = 0; i < P.length; i += 9) {
        const a = [P[i], P[i + 1], P[i + 2]],
          b = [P[i + 3], P[i + 4], P[i + 5]],
          d = [P[i + 6], P[i + 7], P[i + 8]];
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
          v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
        const nr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const len = Math.hypot(...nr);
        if (len < 1e-9) continue;
        n++;
        if (Math.abs(nr[1]) / len > 0.99) {
          nr[1] > 0 ? capUp++ : capDn++;
          const ym = (a[1] + b[1] + d[1]) / 3;
          if ((nr[1] > 0) !== ym > 0) wrong++; // the top cap (s > 0) looks to +s, the bottom one to −s
        } else {
          // a wall: the normal looks away from the axis for the outline, to the axis for the wall of the hole
          const cx = (a[2] + b[2] + d[2]) / 3,
            cy = (a[0] + b[0] + d[0]) / 3; // (x, y) of the plate = (z, x) of the 3D point
          const rr = Math.hypot(cx, cy);
          const out = (nr[2] * cx + nr[0] * cy) / len;
          if (rr < 2.8 ? out > 1e-6 : out < -1e-6) wrong++;
        }
      }
    }
    ok(n > 100 && wrong === 0, `faces looking outwards: ${wrong} wrong of ${n}`);
    ok(capUp > 20 && capDn > 20, 'both caps: ' + capUp + '/' + capDn);
    // the lugs of a panel: ferrules on the clamps, rings on the bus screws, the section by the cable of the group
    S.x.panel.box = 0;
    S.x.panel.mods = [
      { id: uid(), k: 'main2', r: 'C40', g: [], label: '' },
      { id: uid(), k: 'mcb1', r: 'C16', g: [1], label: '' },
      { id: uid(), k: 'mcb1', r: 'C16', g: [2], label: '' },
      { id: uid(), k: 'nbus', r: '', g: [], label: '' },
      { id: uid(), k: 'pebus', r: '', g: [], label: '' }
    ];
    S.elec.groups = [
      { n: 1, name: 'Свет', brk: 'C10', cable: 'ВВГнг(А)-LS 3×1,5', col: '#fff' },
      { n: 2, name: 'Розетки', brk: 'C16', cable: 'ВВГнг(А)-LS 3×2,5', col: '#fff' }
    ];
    const L = panelLayout();
    const lugs = panelLugs(L);
    const fer = lugs.filter(l => l.kind === 'ferrule'),
      ring = lugs.filter(l => l.kind === 'ring' || l.kind === 'fork'); // ew2: neighbouring rings that overlap on the bar become forks (test 983)
    ok(fer.length > 0 && ring.length > 0, 'both kinds: ' + fer.length + ' / ' + ring.length);
    ok(ring.every(l => /\|bus$/.test(l.key)) && fer.every(l => /\|[tb]$/.test(l.key)), 'rings on the buses only');
    ok(fer.some(l => l.row.mm2 === 1.5) && fer.some(l => l.row.mm2 === 2.5), 'the section by the group cable: 1,5 and 2,5');
    // the specification: separate rows, switched off by the flag
    const rows = () => specRowsPriced().filter(r => /Щит/.test(r.sec) && /аконечник/.test(r.name));
    S.ents.push({ id: uid(), type: 'dev', kind: 'panel', p: P(1500, 0), rot: 0, z: 1700, layer: 'Электрика' });
    ok(LUGS.spec === false && rows().length === 0, 'by default the rows are off until the owner decides');
    LUGS.spec = true;
    const R = rows();
    ok(R.some(r => /Наконечник втулочный изолированный 2,5 мм²/.test(r.name) && r.u === 'шт'), 'ferrule row: ' + R.map(r => r.name).join(' | '));
    ok(R.some(r => /Наконечник кольцевой изолированный 2,5–6 мм², под винт M5 \(KYK-506\)/.test(r.name) || /Наконечник (кольцевой|вилочный) изолированный/.test(r.name)), 'screw lug row');
    ok(R.reduce((a, r) => a + r.q, 0) === lugs.length, 'the count = the number of the wire ends at terminals: ' + lugs.length);
    LUGS.spec = false;
    ok(rows().length === 0, 'switched off by the flag');
    LUGS.spec = true;
    ok(rows().length === R.length, 'on again');
    LUGS.spec = false;
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
