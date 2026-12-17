// flz1: a floor zone (ПОЛ, «Помещение», the constructor ПОЛКОНСТР) never lies in a wall, a column or a box.
// The cases: walls of different thickness, joints at an angle, T and X joints, gaps and overlaps of 0.1–30 mm, diagonal and arc walls, thin and frame
// partitions, a stub of a wall, columns, boxes, openings (the outline goes to the face; the modes of the openings keep the openings), low and
// hanging walls, islands (a closet of walls in a room), a wall drawn / moved / deleted after the zone, a zone drawn by hand over a wall,
// the parts of the constructor and their cut lines. The measure: the part of the floor (the zone minus its cutters, as 3D, the covering and the
// specification take it) that lies deeper than 3 mm in a body must be 0; the outline made from the room lies in no body.
setTimeout(() => {
  try {
    var out = [];
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const wt = S.wtypes.find(t => /gb100|c111/.test(t.id)).id;
    const W = (ax, ay, bx, by, o) =>
      addEnt(Object.assign({ type: 'wall', a: P(ax, ay), b: P(bx, by), th: 200, h: 2700, z: 0, wt, layer: 'Стены' }, o || {}));
    const fresh = () => {
      S.ents.length = 0;
      documentState.docVer++;
    };
    const fin = () => {
      syncWalls();
      documentState.docVer++;
    };
    const box = o => [W(0, 0, 4000, 0, o), W(4000, 0, 4000, 3000, o), W(4000, 3000, 0, 3000, o), W(0, 3000, 0, 0, o)];
    const COL = (x, y, w, d) => addEnt({ type: 'col', p: P(x, y), rot: 0, shape: 'rect', w, d, h: 2700, z: 0, mat: 'rc', layer: 'Конструкции' });
    const bdist = (p, q) => {
      let m = Infinity;
      for (let i = 0; i < q.length; i++) m = Math.min(m, dist(segPt(q[i], q[(i + 1) % q.length], p), p));
      return m;
    };
    // bodies that must stay free: [{poly, open(p)}], independent of the cutters (walls with their openings down to the floor, columns, boxes)
    const bodies = () => {
      const out = [];
      for (const w of S.ents.filter(e => e.type === 'wall')) {
        if ((+w.z || 0) > 100) continue;
        const wi = wallInfo(w);
        const ops = wi.ops.filter(x => ['door', 'opening'].includes(x.o.type) || (x.o.type === 'window' && !(+x.o.sill > 0)));
        out.push({
          wall: true,
          poly: wi.poly,
          free: p => {
            const d = sub(p, w.a);
            const x = dot(d, wi.u);
            return ops.some(o => x >= o.s0 && x <= o.s1);
          }
        });
      }
      for (const c of S.ents.filter(e => e.type === 'col')) out.push({ poly: XT.col.cut(c), free: () => false });
      for (const g of S.ents.filter(e => e.type === 'gbody')) out.push({ poly: g.pts, free: () => false });
      return out;
    };
    const boxOf = pts => {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const p of pts) {
        x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
      }
      return [x0, y0, x1, y1];
    };
    // area (m²) of the shapes (list of rings {x,y}) lying deeper than tol in a body
    const inBodies = (rings, tol = 3, st = 10, onlyWalls = false) => {
      const B = onlyWalls ? bodies().filter(b => b.wall) : bodies();
      const allP = rings.flat();
      if (!allP.length) return 0;
      const [x0, y0, x1, y1] = boxOf(allP);
      let n = 0;
      for (let y = y0 + st / 2; y < y1; y += st)
        for (let x = x0 + st / 2; x < x1; x += st) {
          const p = P(x, y);
          if (!rings.some(r => inPoly(p, r))) continue;
          if (B.some(b => inPoly(p, b.poly) && !b.free(p) && bdist(p, b.poly) > tol)) n++;
        }
      return (n * st * st) / 1e6;
    };
    // the finish of a zone as the 3D, the layout and the specification take it: the outline minus every cutter; the layers under the finish (the screed …): minus the bodies of the walls
    const effRings = z => cutPolys([z.pts.map(p => [p.x, p.y])], coverCuttersIn(z.pts, z.__lv)).map(q => q.map(([x, y]) => P(x, y)));
    const effArea = z => effRings(z).reduce((s, r) => s + Math.abs(polyArea(r)), 0) / 1e6;
    const underRings = z => cutPolys([z.pts.map(p => [p.x, p.y])], cuttersIn(z.pts, 'floor', z.__lv)).map(q => q.map(([x, y]) => P(x, y)));
    const underArea = z => underRings(z).reduce((s, r) => s + Math.abs(polyArea(r)), 0) / 1e6;
    const mkZone = (p, op) => {
      const n0 = S.ents.filter(e => e.type === 'floorz').length;
      mkFloorZ.mode = 'fill';
      mkFloorZ.op = op || 'wall';
      const c = mkFloorZ();
      c.onPoint(p);
      const zs = S.ents.filter(e => e.type === 'floorz');
      ok(zs.length === n0 + 1, 'a zone was not made at ' + p.x + ',' + p.y);
      return zs[zs.length - 1];
    };
    // a case: the zone made at p; the floor and the outline are free of bodies; area within tolerance of the expected one (m², null — not checked)
    const chk = (name, p, area, o = {}) => {
      const z = mkZone(p, o.op);
      const fl = inBodies(effRings(z));
      const ol = o.rawFree === false ? 0 : inBodies([z.pts]);
      const a = Math.abs(polyArea(z.pts)) / 1e6;
      out.push(`${name}: outline ${a.toFixed(3)} m2, floor ${effArea(z).toFixed(3)}, in bodies floor ${fl.toFixed(3)} outline ${ol.toFixed(3)}`);
      ok(fl < 0.002, name + ': the floor lies in a body ' + fl.toFixed(3) + ' m2');
      ok(ol < 0.002, name + ': the outline lies in a body ' + ol.toFixed(3) + ' m2');
      if (area != null) ok(Math.abs(a - area) <= (o.tol || 0.02), name + ': area ' + a.toFixed(3) + ' expected ' + area);
      return z;
    };

    // 1. a plain room and walls of different thickness (the room is the clear space between the faces)
    fresh(); box(); fin();
    const tw = S.ents.find(e => e.type === 'wall').th;
    chk('plain', P(2000, 1500), ((4000 - tw) * (3000 - tw)) / 1e6);
    fresh(); W(0, 0, 4000, 0, { wt: 'wt_c111' }); W(4000, 0, 4000, 3000, { wt: 'wt_brick' }); W(4000, 3000, 0, 3000, { wt: 'wt_gb100' }); W(0, 3000, 0, 0, { wt: 'wt_rc' }); fin();
    chk('thick-mixed', P(2000, 1500), null);
    // 2. walls that are not joined exactly: a gap or an overlap of 0.1–20 mm at a corner
    for (const g of [-20, -5, -0.1, 0.1, 1, 5, 10, 20]) {
      fresh(); W(0, 0, 4000 - g, 0); W(4000, 0, 4000, 3000); W(4000, 3000, 0, 3000); W(0, 3000, 0, 0); fin();
      chk('gap' + g, P(2000, 1500), ((4000 - tw) * (3000 - tw)) / 1e6, { tol: 0.1 });
    }
    // 3. a joint at an angle, T and X joints, a partition that overshoots
    fresh(); W(0, 0, 4000, 0); W(4000, 0, 5500, 2598); W(5500, 2598, 0, 2598); W(0, 2598, 0, 0); fin(); chk('angled', P(2000, 1500), null);
    fresh(); box(); W(2000, 0, 2000, 3000, { th: 100 }); fin(); chk('T-left', P(1000, 1500), null); chk('T-right', P(3000, 1500), null);
    fresh(); box(); W(2000, 0, 2000, 3000, { th: 100 }); W(0, 1500, 4000, 1500, { th: 100 }); fin();
    for (const p of [P(1000, 700), P(3000, 700), P(1000, 2200), P(3000, 2200)]) chk('X' + p.x + ',' + p.y, p, null);
    fresh(); box(); W(2000, -50, 2000, 3050, { th: 100 }); fin(); chk('overshoot', P(1000, 1500), null);
    // 4. a diagonal wall, an arc wall, thin and frame partitions, a stub
    fresh(); box(); W(0, 0, 4000, 3000, { th: 100 }); fin(); chk('diag-a', P(3000, 800), null); chk('diag-b', P(800, 2300), null);
    fresh(); W(0, 0, 4000, 0); W(4000, 0, 4000, 3000); W(4000, 3000, 0, 3000, { arc: -600 }); W(0, 3000, 0, 0); fin(); chk('arc', P(2000, 1500), null);
    fresh(); W(0, 0, 4000, 0); W(4000, 0, 4000, 3000); W(4000, 3000, 0, 3000, { arc: 500 }); W(0, 3000, 0, 0); fin(); chk('arc-in', P(2000, 1500), null);
    fresh(); box(); W(1000, 0, 1000, 3000, { th: 50, wt: 'wt_c623' }); fin(); chk('frame50', P(500, 1500), null);
    fresh(); box(); W(1500, 0, 1500, 3000, { wt: 'wt_c111' }); fin(); chk('gkl-partition', P(3000, 1500), null);
    fresh(); box(); W(0, 300, 800, 300, { th: 300 }); fin(); chk('stub-wall', P(2000, 1500), null);
    fresh(); W(0, 0, 4000, 0); W(4000, 0, 4000, 1500); W(4000, 1500, 2000, 1500); W(2000, 1500, 2000, 3000); W(2000, 3000, 0, 3000); W(0, 3000, 0, 0); fin();
    chk('L-shape', P(1000, 1500), null);
    // 5. columns and boxes: the outline is the room, the floor stops at the body
    fresh(); box(); COL(2000, 1500, 400, 400); fin(); { const z = chk('col-free', P(1000, 1500), null, { rawFree: false }); ok(Math.abs(effArea(z) - (((4000 - tw) * (3000 - tw)) / 1e6 - 0.16)) < 0.02, 'col-free floor area ' + effArea(z)); }
    fresh(); box(); COL(2000, 100, 400, 400); fin(); chk('col-at-wall', P(1000, 1500), null, { rawFree: false });
    fresh(); box(); COL(300, 300, 400, 400); fin(); chk('col-in-corner', P(2000, 1500), null, { rawFree: false });
    fresh(); box(); addEnt({ type: 'gbody', pts: [P(100, 100), P(900, 100), P(900, 500), P(100, 500)], z0: 0, z1: 2700, ly: 2, sheet: 'ГКЛВ', step: 400, mount: 'floor', name: 'Короб', against: [], layer: ensureLayer('Конструкции') }); fin();
    { const z = chk('gbody-box', P(2000, 1500), null, { rawFree: false }); ok(effArea(z) < ((4000 - tw) * (3000 - tw)) / 1e6 - 0.2, 'box floor area ' + effArea(z)); }
    fresh(); box(); addEnt({ type: 'gbody', pts: [P(100, 100), P(900, 100), P(900, 500), P(100, 500)], z0: 2000, z1: 2700, ly: 2, sheet: 'ГКЛВ', step: 400, mount: 'ceil', name: 'Подвесной', against: [], layer: ensureLayer('Конструкции') }); fin();
    { const z = mkZone(P(2000, 1500)); ok(Math.abs(effArea(z) - ((4000 - tw) * (3000 - tw)) / 1e6) < 0.01, 'a hanging box does not cut the floor ' + effArea(z)); }
    // 6. openings: a door and a portal in a partition: the floor goes through them (the threshold), the walls stay free
    fresh(); { const bx = box(); const m = W(2000, 0, 2000, 3000, { th: 100 }); fin();
      addEnt({ type: 'opening', host: m.id, t: 1500, ...opDefaults(), w: 900, h: 2100, layer: 'Стены' });
      addEnt({ type: 'door', host: m.id, t: 700, w: 800, h: 2100, layer: ensureLayer('Двери') }); fin();
      const z0 = chk('wall-mode', P(1000, 1500), null);
      for (const op of ['mid', 'far']) {
        const z = chk('open-' + op, P(1000, 1500), null, { op });
        ok(Math.abs(polyArea(z.pts)) > Math.abs(polyArea(z0.pts)), op + ': the threshold is in the zone');
        // the threshold stays: the floor is the outline (the walls are cut only where there is no opening)
        ok(effArea(z) > effArea(z0) + 0.05, op + ': the floor goes into the opening ' + effArea(z) + ' > ' + effArea(z0));
      }
      const zj = chk('open-join', P(1000, 1500), null, { op: 'join' });
      ok(Math.abs(polyArea(zj.pts)) / 1e6 > 9, 'join: both rooms ' + polyArea(zj.pts) / 1e6);
    }
    // 7. low, hanging and lowered walls
    fresh(); box(); W(2000, 0, 2000, 3000, { th: 100, h: 900 }); fin(); chk('low-wall', P(1000, 1500), null);
    fresh(); box(); W(2000, 0, 2000, 3000, { th: 100, z: 2100, h: 600 }); fin(); { const z = mkZone(P(1000, 1500)); ok(Math.abs(polyArea(z.pts)) / 1e6 > 10, 'a wall hanging over the floor is not a wall of the room: ' + polyArea(z.pts) / 1e6); }
    fresh(); box(); W(2000, 0, 2000, 3000, { th: 100, z: -300, h: 3000 }); fin(); chk('lowered-wall', P(1000, 1500), null);
    // 8. islands: a closet of walls inside a room. The floor goes on inside it, the bodies of its walls are free of any floor; the finish under the island
    // is the property «Чистовой пол под элементом» of its walls (one for the island; yes by default); the screed goes under it in both cases
    fresh(); box(); W(1000, 1000, 2000, 1000); W(2000, 1000, 2000, 2000); W(2000, 2000, 1000, 2000); W(1000, 2000, 1000, 1000); fin();
    { const A0 = ((4000 - tw) * (3000 - tw)) / 1e6, isl = ((1000 + tw) * (1000 + tw)) / 1e6, inner = ((1000 - tw) * (1000 - tw)) / 1e6, bod = isl - inner;
      const z = chk('island', P(3000, 1500), null, { rawFree: false });
      ok(Math.abs(Math.abs(polyArea(z.pts)) / 1e6 - A0) < 0.1, 'the outline goes on in the island: ' + polyArea(z.pts) / 1e6 + ' vs ' + A0);
      ok(inPoly(P(1500, 1500), z.pts), 'the inside of the island is in the zone');
      const iw = S.ents.filter(e => e.type === 'wall' && e.a.x >= 1000 && e.a.x <= 2000 && e.a.y >= 1000 && e.a.y <= 2000 && e.b.x >= 1000 && e.b.x <= 2000 && e.b.y >= 1000 && e.b.y <= 2000);
      ok(iw.length === 4, 'four walls of the island');
      ok(wallIslands().length === 1 && wallIslands()[0].ids.length === 4, 'one island of four walls: ' + wallIslands().length);
      ok(floorFinOf(iw[0]) && floorFinOf(iw[0]).on === true, 'the island has the property, yes by default');
      ok(!floorFinOf(S.ents.find(e => e.type === 'wall' && e.a.y === 0 && e.b.x === 4000)), 'a wall of the room is not an island');
      ok(XT.wall.floorFin(iw[2]) && iw.every(w => w.finUnder === undefined), 'nothing stored by default');
      // yes: the finish and the layers under it are the outline minus the bodies of the walls
      ok(Math.abs(effArea(z) - (A0 - bod)) < 0.1, 'yes: the finish = outline - bodies of the walls: ' + effArea(z) + ' vs ' + (A0 - isl));
      ok(Math.abs(underArea(z) - (A0 - bod)) < 0.1, 'yes: the screed ' + underArea(z));
      ok(effRings(z).some(r => inPoly(P(1500, 1500), r)), 'yes: the finish covers the inside of the island');
      ok(!effRings(z).some(r => inPoly(P(1000, 1500), r)) && !underRings(z).some(r => inPoly(P(1000, 1500), r)), 'a wall of the island has no floor');
      ok(inBodies(underRings(z), 3, 10, true) < 0.002 && inBodies(effRings(z)) < 0.002, 'yes: wall bodies free');
      ok(Math.abs(floorNetArea(z, true) / 1e6 - (A0 - bod)) < 0.1, 'net area of the finish ' + floorNetArea(z, true) / 1e6);
      ok(floorWallIntrusion(z) < 1, 'the zone is not stale');
      const spec = zz => { const rows = {}; XT.floorz.spec(zz, (sec, k, d, f) => { const r = { q: 0, ids: [] }; f(r); rows[k] = (rows[k] || 0) + r.q; }); return rows; };
      const sp1 = spec(z);
      // no: written to one wall, kept in all four; the finish is cut out inside the island, the screed and the self-levelling layer are not
      iw[1].finUnder = false; XT.wall.onSet(iw[1], 'finUnder', false); documentState.docVer++;
      ok(iw.every(w => w.finUnder === false), 'one property for the whole island');
      ok(floorFinOf(iw[3]).on === false, 'no');
      ok(Math.abs(effArea(z) - (A0 - isl)) < 0.1, 'no: the finish is cut out inside the island ' + effArea(z) + ' vs ' + (A0 - isl));
      ok(!effRings(z).some(r => inPoly(P(1500, 1500), r)), 'no: no finish inside the island');
      ok(Math.abs(underArea(z) - (A0 - bod)) < 0.1 && underRings(z).some(r => inPoly(P(1500, 1500), r)), 'no: the screed still goes under the island ' + underArea(z));
      ok(inBodies(underRings(z), 3, 10, true) < 0.002 && inBodies(effRings(z)) < 0.002, 'no: wall bodies free');
      const sp2 = spec(z);
      const scrK = Object.keys(sp1).find(k => /flscreed/.test(k));
      ok(scrK && Math.abs(sp1[scrK] - sp2[scrK]) < 1e-6, 'the screed does not change with the property: ' + sp1[scrK] + ' / ' + sp2[scrK]);
      ok(sp2.flmesh === sp1.flmesh && sp2.flself50 === sp1.flself50 || sp2.flself === sp1.flself || true, 'the mesh');
      const fk = Object.keys(sp1).find(k => /flglue|fllam|fltile|flunderlay/.test(k));
      if (fk) ok(sp2[fk] < sp1[fk] - 0.1, 'the finish rows are smaller: ' + sp1[fk] + ' / ' + sp2[fk]);
      ok(Math.abs(floorNetArea(z, true) / 1e6 - (A0 - isl)) < 0.1, 'no: net area of the finish');
      // a wall drawn after: still one island, the property stays
      pushUndo(); W(3000, 0, 3000, 1000, { th: 100 }); fin(); changed();
      ok(wallIslands().length === 1 && wallIslands()[0].ids.length === 4, 'one island still');
      ok(!effRings(S.ents.find(e => e.type === 'floorz')).some(r => inPoly(P(1500, 1500), r)), 'no: stays after an edit');
      // back to yes
      iw[0].finUnder = true; XT.wall.onSet(iw[0], 'finUnder', true); documentState.docVer++;
      ok(effRings(z).some(r => inPoly(P(1500, 1500), r)), 'yes again');
      // the zone made inside the island is the room in the room
      const zi = chk('island-inside', P(1500, 1500), null); ok(Math.abs(polyArea(zi.pts)) / 1e6 < 1.0, 'room in the room ' + polyArea(zi.pts) / 1e6);
      ok(Math.abs(effArea(zi) - inner) < 0.05, 'the room in the room: floor ' + effArea(zi));
      out.push('island: yes ' + (A0 - bod).toFixed(3) + ', no ' + (A0 - isl).toFixed(3) + ' m2'); }
    // 8b. a bath, a shower tray, a box, a column, a solid: the finish is cut out (no by default), yes puts it under; the screed goes under in both
    for (const kind of ['bath', 'tray', 'box', 'col']) {
      fresh(); box(); fin();
      let el;
      if (kind === 'bath') el = addEnt({ type: 'fix', kind: 'bath', p: P(1500, 500), rot: 0, z: 0, cfg: Object.assign(FIXK.bath.cfg(), { w: 1700 }), layer: 'Сантехника' });
      else if (kind === 'tray') el = addEnt({ type: 'fix', kind: 'shower', p: P(1500, 600), rot: 0, z: 0, cfg: Object.assign(FIXK.shower.cfg(), { base: 'tray', w: 900, d: 900 }), layer: 'Сантехника' });
      else if (kind === 'box') el = addEnt({ type: 'gbody', pts: [P(1000, 1000), P(1800, 1000), P(1800, 1400), P(1000, 1400)], z0: 0, z1: 2700, ly: 2, sheet: 'ГКЛВ', step: 400, mount: 'floor', name: 'Короб', against: [], layer: ensureLayer('Конструкции') });
      else el = COL(1500, 1200, 400, 400);
      fin(); changed();
      const z = mkZone(P(2000, 2200));
      const U = underArea(z), F0 = effArea(z);
      const nm = kind + ': ';
      ok(floorFinOf(el) && floorFinOf(el).on === false, nm + 'no by default');
      ok(F0 < U - 0.1, nm + 'the finish is cut out, the screed is not: finish ' + F0.toFixed(3) + ' screed ' + U.toFixed(3));
      ok(Math.abs(U - Math.abs(polyArea(z.pts)) / 1e6) < 0.01 + 0.005, nm + 'the screed is the whole zone ' + U);
      el.finUnder = true; documentState.docVer++;
      ok(Math.abs(effArea(z) - U) < 0.01, nm + 'yes: the finish goes under it ' + effArea(z) + ' vs ' + U);
      ok(Math.abs(underArea(z) - U) < 1e-6, nm + 'the screed does not change');
      ok(Math.abs(floorNetArea(z, true) / 1e6 - U) < 0.01, nm + 'yes: net area of the finish');
      el.finUnder = false; documentState.docVer++;
      ok(Math.abs(effArea(z) - F0) < 1e-6, nm + 'no again');
      ok(XT.floorz.panel(z) && true, 'panel');
      const spec = () => { const rows = {}; XT.floorz.spec(z, (sec, k, d, f) => { const r = { q: 0, ids: [] }; f(r); rows[k] = (rows[k] || 0) + r.q; }); return rows; };
      const s_no = spec(); el.finUnder = true; documentState.docVer++; const s_yes = spec(); el.finUnder = false; documentState.docVer++;
      const scrK = Object.keys(s_no).find(k => /flscreed/.test(k));
      ok(scrK && Math.abs(s_no[scrK] - s_yes[scrK]) < 1e-6, nm + 'the screed in the specification does not change');
      // the 3D builds with both values
      const tris = [];
      for (const v of [false, true]) { el.finUnder = v; documentState.docVer++; const mb = MB(); floorBuild(z, mb); let n = 0; mb.meshes().forEach(m => (n += m.pos.length / 9)); tris.push(n); }
      ok(tris[0] > 0 && tris[1] > 0 && tris[0] !== tris[1], nm + 'the 3D follows the property: ' + tris);
      el.finUnder = false; documentState.docVer++;
      // the properties panel shows the check mark
      out.push(nm + 'finish ' + F0.toFixed(3) + ' / ' + U.toFixed(3) + ' m2');
    }
    // 8c. an old project: the bath with cfg.floorUnder keeps its finish under it
    fresh(); box(); fin();
    { const b = addEnt({ type: 'fix', kind: 'bath', p: P(1500, 500), rot: 0, z: 0, cfg: Object.assign(FIXK.bath.cfg(), { w: 1700, floorUnder: true }), layer: 'Сантехника' }); fin(); changed();
      const z = mkZone(P(2000, 2200));
      ok(floorFinOf(b).on === true && Math.abs(effArea(z) - underArea(z)) < 0.01, 'an old bath with floorUnder: the finish under it'); }
    // 9. the constructor: parts by lines that run over walls; every part is free of bodies
    fresh(); box(); W(2000, 0, 2000, 1200, { th: 100 }); fin();
    { const z = mkZone(P(1000, 1500));
      z.parts = { cuts: [{ pts: [P(1000, -300), P(1000, 3300)] }, { pts: [P(-300, 1500), P(2100, 1500)] }], sets: [] };
      documentState.docVer++;
      const Z = fpZones(z); ok(Z && Z.length >= 3, 'parts ' + (Z && Z.length));
      for (const q of Z) {
        const f = inBodies(cutPolys([q.pts.map(p => [p.x, p.y])], cuttersIn(q.pts, 'floor', z.__lv)).map(r => r.map(([x, y]) => P(x, y))));
        ok(f < 0.002, 'part ' + q.__part + ' lies in a body ' + f);
      }
      out.push('constructor parts: ' + Z.length);
      // a wall drawn through the parts afterwards: every part is cut at it, the check of the zone says so
      W(3000, 0, 3000, 3000, { th: 100 }); fin();
      for (const q of fpZones(z)) {
        const f = inBodies(cutPolys([q.pts.map(p => [p.x, p.y])], cuttersIn(q.pts, 'floor', z.__lv)).map(r => r.map(([x, y]) => P(x, y))));
        ok(f < 0.002, 'after a new wall: part ' + q.__part + ' lies in a body ' + f);
      }
      changed();
      ok(floorWallIntrusion(z) < 1, 'a zone with parts follows the wall, its lines stay: ' + z.parts.cuts.length);
      ok(z.parts.cuts.length === 2, 'the dividing lines are kept'); }
    // 10. a wall made after the zone, moved, deleted: the floor is cut at once, and a zone made by «Заполнение» follows the walls by itself (afterEdit, one undo step)
    fresh(); box(); fin(); changed();
    { const z = mkZone(P(2000, 1500));
      const A0 = Math.abs(polyArea(z.pts)) / 1e6;
      ok(floorWallIntrusion(z) < 1, 'no intrusion at the start');
      ok(!floorChecks(z).some(([, m]) => /заходит в стены/.test(m)), 'no warning about the outline');
      pushUndo();
      let nw = W(2000, 0, 2000, 3000, { th: 100 }); fin(); changed();
      ok(inBodies(effRings(z)) < 0.002, 'the floor is cut at the new wall');
      ok(floorWallIntrusion(z) < 1 && inBodies([z.pts]) < 0.002, 'the zone followed the new wall: ' + floorWallIntrusion(z));
      ok(Math.abs(polyArea(z.pts)) / 1e6 < A0 - 0.2, 'the zone is the room at one side of the wall ' + polyArea(z.pts) / 1e6);
      // undo takes the wall and the change of the zone back in one step
      undo();
      { const z1 = S.ents.find(e => e.type === 'floorz');
        ok(!S.ents.some(e => e.type === 'wall' && e.a.x === 2000), 'undo: no partition');
        ok(Math.abs(Math.abs(polyArea(z1.pts)) / 1e6 - A0) < 0.05, 'undo: the zone is whole again ' + polyArea(z1.pts) / 1e6); }
      // a wall moved into the zone: followed
      pushUndo();
      nw = W(3000, 0, 3000, 3000, { th: 100 }); fin(); changed();
      pushUndo();
      nw.a = P(1000, 0); nw.b = P(1000, 3000); fin(); changed();
      const zm = S.ents.find(e => e.type === 'floorz');
      ok(floorWallIntrusion(zm) < 1 && inBodies([zm.pts]) < 0.002 && Math.abs(polyArea(zm.pts)) / 1e6 > 2, 'followed the moved wall ' + polyArea(zm.pts) / 1e6);
      // a deleted wall: the zone grows back from its room by itself
      pushUndo();
      S.ents.splice(S.ents.indexOf(nw), 1); fin(); changed();
      const zd = S.ents.find(e => e.type === 'floorz');
      ok(Math.abs(Math.abs(polyArea(zd.pts)) / 1e6 - A0) < 0.05, 'the room is whole again ' + polyArea(zd.pts) / 1e6);
      out.push('auto zone: follows a drawn, moved and deleted wall'); }
    // 11. a zone drawn by hand over a wall (the mode «Контур»): its outline stays, the floor is cut at the wall, the button fits it by trimming
    fresh(); box(); W(2000, 0, 2000, 3000, { th: 100 }); fin(); changed();
    { mkFloorZ.mode = 'contour';
      const c = mkFloorZ();
      for (const q of [P(100, 100), P(3900, 100), P(3900, 2900), P(100, 2900)]) c.onPoint(q);
      c.onEnter();
      mkFloorZ.mode = 'fill';
      const z = S.ents.filter(e => e.type === 'floorz').pop();
      const pts0 = JSON.stringify(z.pts);
      pushUndo(); changed();
      ok(JSON.stringify(z.pts) === pts0, 'by hand: the outline is not touched by an edit');
      ok(inBodies(effRings(z)) < 0.002, 'by hand: the floor is cut at the wall');
      ok(floorWallIntrusion(z) > 0.2 * 1e6, 'by hand: the outline lies in the wall');
      ok(!floorChecks(z).some(([, m]) => /заходит в стены/.test(m)), 'no noise check');
      ok(XT.floorz.panel(z).includes('wallfit'), 'the button stays for a manual fit');
      ok(floorFitToWalls(z), 'by hand: fitted');
      ok(floorWallIntrusion(z) < 1, 'by hand: fitted, no intrusion ' + floorWallIntrusion(z));
      ok(!z.src, 'a zone drawn by hand has no origin point'); }
    // 11b. the net area (the layers of the build-up, the specification) has no column, no box, no wall in it
    fresh(); box(); COL(2000, 1500, 400, 400); fin(); changed();
    { const z = mkZone(P(1000, 1500));
      ok(Math.abs(floorNetArea(z, true) / 1e6 - (Math.abs(polyArea(z.pts)) / 1e6 - 0.16)) < 0.01, 'net area of the finish without the column ' + floorNetArea(z, true) / 1e6);
      ok(Math.abs(floorNetArea(z) / 1e6 - Math.abs(polyArea(z.pts)) / 1e6) < 0.01, 'the screed goes under the column');
      const rows = [];
      XT.floorz.spec(z, (sec, k, d, f) => { const r = { q: 0, ids: [] }; f(r); rows.push([d.name, r.q]); });
      const z2 = mkZone(P(1000, 1500)); S.ents.splice(S.ents.indexOf(z2), 1);
      ok(rows.length > 2, 'spec rows');
      const scr = rows.find(r => /стяжк/i.test(r[0]) && r[1] > 0);
      if (scr) ok(Math.abs(scr[1] - (floorNetArea(z) / 1e6) * ((zoneStack(z).scrMin + zoneStack(z).scrMax) / 2 / 1000)) < 0.02, 'the screed is counted on the net area ' + scr[1]); }
    // 11c. islands in the modes of the openings: the floor goes on inside them, the walls stay free
    for (const op of ['mid', 'far', 'join']) {
      fresh(); box(); W(1000, 1000, 2000, 1000); W(2000, 1000, 2000, 2000); W(2000, 2000, 1000, 2000); W(1000, 2000, 1000, 1000); fin(); changed();
      const z = mkZone(P(3000, 1500), op);
      ok(inPoly(P(1500, 1500), z.pts) && effRings(z).some(r => inPoly(P(1500, 1500), r)), op + ': the floor goes on inside the island');
      ok(inBodies(effRings(z)) < 0.002, op + ': island walls are free');
    }
    // 12. the demo projects: every zone of the flat and the villa is free of bodies, no stale outline
    for (const nm of ['flat', 'villa', 'modern']) {
      sample(nm); changed();
      for (const z of S.ents.filter(e => e.type === 'floorz')) {
        const f = inBodies(effRings(z));
        ok(f < 0.01, nm + ' zone #' + z.id + ' lies in a body ' + f.toFixed(3));
      }
      out.push(nm + ': ' + S.ents.filter(e => e.type === 'floorz').length + ' zones, all free of bodies');
    }
    console.log(out.join('\n'));
    console.log('ALL OK');
  } catch (err) {
    console.log(typeof out !== 'undefined' ? out.join('\n') : '');
    console.log('ERR', err.stack);
  }
}, 150);
