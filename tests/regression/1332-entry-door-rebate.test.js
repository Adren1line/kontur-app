// ed1 (2026-12-14): the steel entry door — the leaf 80 does not go into the profile of the frame (R14). The rabbet of the steel frame
// (fr_steel) is 24 deep: the leaf is stepped (doors.js leafStep) — the lip lies in the rabbet with the gaps of ENTRY_GAP (lip back to
// the stop face — the seal; body to the stop edge), the body stands between the stops. No clash of the leaf with the frame in the plan
// section closed, open 90° and at every 5° between; in 3D (the leaf, its panels and the seal vs the frame) closed and open 90°; the
// interior door (leaf 40 in the rabbet 41) is not stepped; the size of the leaf in the specification is the same.
setTimeout(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    THREE.ShapeUtils.triangulateShape = pts => {
      const P = pts.map(v => [v.x, v.y]);
      let A = 0;
      for (let i = 0; i < P.length; i++) A += P[i][0] * P[(i + 1) % P.length][1] - P[(i + 1) % P.length][0] * P[i][1];
      const idx = P.map((_, i) => i);
      if (A < 0) idx.reverse();
      const cr = (a, b, c) => (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]);
      const inT = (p, a, b, c) => cr(a, b, p) >= -1e-9 && cr(b, c, p) >= -1e-9 && cr(c, a, p) >= -1e-9;
      const out = [];
      let g = 0;
      while (idx.length > 3 && g++ < 10000) {
        for (let i = 0; i < idx.length; i++) {
          const a = idx[(i + idx.length - 1) % idx.length],
            b = idx[i],
            c = idx[(i + 1) % idx.length];
          if (cr(a, b, c) <= 1e-9) continue;
          if (idx.some(k => k !== a && k !== b && k !== c && inT(k, a, b, c))) continue;
          out.push([a, b, c]);
          idx.splice(i, 1);
          break;
        }
      }
      out.push(idx.slice());
      return out;
    };
    S.ents.length = 0;
    documentState.docVer++;
    const w = addEnt({ type: 'wall', a: P(0, 0), b: P(8000, 0), th: 200, h: 2700, z: 0, wt: S.curWt, layer: 'Стены' });
    const mk = (t, mode, f) => {
      const c = defDoorCfg();
      if (mode) applyDoorMode(c, mode);
      if (f) f(c);
      return addEnt({ type: 'door', host: w.id, t, w: 960, h: 2050, cfg: c, layer: 'Двери' });
    };
    // polygons overlap (more than touching): a vertex deep inside the other, or two edges crossing properly
    const inPoly = (p, poly) => {
      let n = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i],
          [xj, yj] = poly[j];
        if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) n = !n;
      }
      return n;
    };
    const segD = (p, a, b) => {
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        L = dx * dx + dy * dy;
      const t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
      return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
    };
    const deepIn = (p, poly, tol) =>
      inPoly(p, poly) && poly.every((a, i) => segD(p, a, poly[(i + 1) % poly.length]) > tol);
    const cross = (a, b, c, d) => {
      const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
      return o(a, b, c) * o(a, b, d) < -1e-6 && o(c, d, a) * o(c, d, b) < -1e-6;
    };
    const overlap = (A, B, tol = 0.2) => {
      if (A.some(p => deepIn(p, B, tol)) || B.some(p => deepIn(p, A, tol))) return true;
      for (let i = 0; i < A.length; i++)
        for (let j = 0; j < B.length; j++)
          if (cross(A[i], A[(i + 1) % A.length], B[j], B[(j + 1) % B.length])) return true;
      return false;
    };
    const frames = M => {
      const f = M.frPts.map(p => [p[0], M.Dm(p[1])]);
      return [f, f.map(p => [M.W - p[0], p[1]])];
    };
    const leafAt = (l, a) => l.outline.map(([s, d]) => leafRot(l, s, d, a));

    // 1. the entry door: the leaf is stepped, the lip in the rabbet with the gaps
    const de = mk(1500, 'entry');
    const M = doorModel(de);
    const l = M.leaves[0];
    ok(M.th === 80 && M.c.frame.prof === 'fr_steel', 'entry: steel frame, leaf 80');
    const rb = frameRebate(M.frPts, M.Lx, M.Ly);
    ok(rb && rb.depth === 24, 'the rabbet of fr_steel is 24 deep: ' + JSON.stringify(rb));
    ok(l.st && l.outline.length === 8, 'the leaf 80 is stepped (lip + body): ' + JSON.stringify(l.st));
    const lip = Math.abs(l.st.d0 - l.st.d1);
    const gSeal = rb.depth - lip,
      gBodyA = l.st.ba - rb.x,
      gBodyB = M.W - rb.x - l.st.bb,
      // the rabbet wall: the vertex of the frame on its face just before the leaf edge
      wall = Math.max(...M.frPts.filter(p => Math.abs(p[1] - M.Ly) < 0.01 && p[0] < M.Lx).map(p => p[0])),
      gSide = M.Lx - wall,
      gTop = M.H - rb.x - l.st.zt;
    console.log(
      'gaps: lip edge — rabbet wall',
      gSide,
      '; lip back — stop face (seal)',
      gSeal,
      '; body — stop edge',
      gBodyA,
      '/',
      gBodyB,
      '; body top',
      gTop
    );
    ok(gSeal >= 3 && gSeal <= 4, 'the seal gap 3–4: ' + gSeal);
    ok(gSide >= 3 && gSide <= 4, 'the lip edge to the rabbet wall 3–4: ' + gSide);
    ok(
      gBodyA >= 3 && gBodyA <= 4 && gTop >= 3 && gTop <= 4,
      'the body to the stop edge (hinge side, top) 3–4: ' + gBodyA + ', ' + gTop
    );
    ok(gBodyB >= 3 && gBodyB <= 8, 'the body to the stop edge, free side 3–8: ' + gBodyB);
    ok(lip + Math.abs(l.st.d1 - (l.st.d0 === l.dhi ? l.dlo : l.dhi)) === 80, 'lip + body = 80');
    // the swing: no clash at 0°, 90° and every 5° between
    for (const F of frames(M))
      for (let a = 0; a <= 90; a += 5) ok(!overlap(leafAt(l, a), F), `entry leaf vs frame at ${a}°`);
    // the other hand (hinges on the right) — the same
    const dr = mk(4000, 'entry');
    dr.hand = 1;
    changed();
    const Mr = doorModel(dr);
    ok(Mr.leaves[0].dir < 0 && Mr.leaves[0].st, 'right hand stepped');
    for (const F of frames(Mr))
      for (const a of [0, 45, 90]) ok(!overlap(leafAt(Mr.leaves[0], a), F), `right hand leaf vs frame at ${a}°`);
    // the old (unstepped) leaf did clash: the rectangle 80 deep at the leaf anchor runs into the stop
    const rect = [
      [l.sa, l.dlo],
      [l.sb, l.dlo],
      [l.sb, l.dhi],
      [l.sa, l.dhi]
    ];
    ok(overlap(rect, frames(M)[0]), 'the plain leaf 80 runs into the stop (what was wrong)');
    // the size of the leaf is the overall size of the leaf (lip): the same as before
    ok(
      M.Lx === 31 + (M.c.frame.gap || 0) && Math.round(M.span) === 960 - 2 * M.Lx && leafSize(de).w === M.span,
      'leaf width by the lip: ' + M.span
    );

    // 2. 3D: the leaf, its panels, the seal — no vertex deep in the frame, no vertex of the frame deep in the leaf, closed and open 90°
    const build = d => {
      const CAP = [];
      const _mg = meshGroup;
      meshGroup = (ms, o) => {
        CAP.push(...ms);
        return _mg(ms, o);
      };
      try {
        buildDoor3(d);
      } finally {
        meshGroup = _mg;
      }
      return CAP;
    };
    // the boxes of the meshes in the coordinates of the door: s along the wall, d across, z up (the wall runs along x from the origin)
    const nA = M.nA;
    const toSD = (x, y) => {
      const rx = x - M.O.x,
        ry = y - M.O.y;
      return [rx * M.u.x + ry * M.u.y, rx * nA.x + ry * nA.y - M.T / 2];
    };
    for (const open of [0, 90]) {
      de.cfg.open = open;
      changed();
      const ms = build(de);
      const FR = ms.filter(m => m.tag === 'Коробка' && m.lod !== 'f');
      ok(FR.length, 'frame meshes');
      const LF = ms.filter(m => /^(Полотно|Панель снаружи|Панель изнутри|Уплотнитель)$/.test(m.tag) && m.lod !== 'f');
      ok(LF.some(m => m.tag === 'Полотно') && LF.some(m => m.tag === 'Уплотнитель'), 'leaf and seal meshes');
      // the frame posts in the section (the frame is a sweep: its section polygons at the height of the vertex)
      const [fL, fR] = frames(M);
      const H = M.H;
      let bad = 0,
        n = 0;
      for (const m of LF)
        for (let i = 0; i < m.pos.length; i += 3) {
          const [s, d] = toSD(m.pos[i], m.pos[i + 1]),
            z = m.pos[i + 2];
          n++;
          if (z < H - 60 && (deepIn([s, d], fL, 0.25) || deepIn([s, d], fR, 0.25))) bad++;
          // the head of the frame: the section turned (the profile x → down from the opening top)
          if (s > 70 && s < M.W - 70 && z > H - 60 && deepIn([H - z, d], fL, 0.25)) bad++;
        }
      ok(n > 100 && bad === 0, `3D: ${bad} vertices of the leaf / panels / seal deep in the frame at ${open}°`);
    }
    de.cfg.open = 0;

    // 3. the interior door: leaf 40 in the rabbet 41 — a plain leaf, as before
    const di = mk(6000, null);
    const Mi = doorModel(di);
    ok(!Mi.leaves[0].st && Mi.leaves[0].outline.length === 4, 'interior leaf not stepped');
    for (const F of frames(Mi))
      for (const a of [0, 90]) ok(!overlap(leafAt(Mi.leaves[0], a), F), `interior leaf vs frame at ${a}°`);

    // 4. the drawings: the section А–А of the entry door is drawn (the stepped leaf by bands), the sketch has the stepped outline
    const D = doorDrawModel(de);
    const TZ = doorSheets(D).filter(s => /^ТЗ/.test(s.n));
    const sv = TZ[0].svg();
    ok(sv.includes('А–А (1:'), 'the section А–А on the sheet of the entry door');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack || err);
    process.exitCode = 1;
  }
}, 100);
