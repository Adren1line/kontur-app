// W11. The built-in trap Viega (the record 636364) by the drawing of the maker: the body 70 × 125 × 50 in the wall, the axis of the hose connection 105 mm over the foot of the body, the outlet Ø40 × 55 and the socket
// Ø50 × 55, the sleeve 20–60 mm by the finish of the wall (the rosette on the finished face, the check outside the range), the niche of the wall by the body, the port at the foot of the socket, the hose of a washer
// pushed on the barb of the elbow (no trap of its own, no hook), the plan and the spec as before.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, m + ': ' + a + ' vs ' + b);
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const gb = addEnt({ type: 'wall', a: P(-500, 0), b: P(6500, 0), th: 200, h: 2700, z: 0, wt: 'wt_gb', layer: 'Стены' });
    const fix = (kind, x, cfg) =>
      addEnt({ type: 'fix', kind, p: P(x, -100), rot: 0, host: gb.id, z: 0, cfg: { ...FIXK[kind].cfg(), ...cfg }, layer: 'Сантехника' });
    const fin = th => {
      gb.fa = gb.fb = { k: 'tile', th };
      documentState.docVer++;
    };
    const vt = fix('vtrap', 1000, { z: 600 });
    ok(vt.cfg.v === '636364' && vtOf(vt).mount === 'in', 'the default record 636364, built-in');
    const bbox = (mb, tag) => {
      const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
      for (const m of mb.meshes())
        if (m.tag === tag)
          for (let i = 0; i < m.pos.length; i += 3)
            for (let k = 0; k < 3; k++) {
              b[k] = Math.min(b[k], m.pos[i + k]);
              b[k + 3] = Math.max(b[k + 3], m.pos[i + k]);
            }
      ok(b[0] < 1e8, 'part «' + tag + '» is built');
      return b;
    };
    const build = e => {
      const mb = MB();
      FIXK.vtrap.build(mb, e);
      return mb;
    };
    // --- 1. the sizes of the drawing: 70 × 125 × 50, 105 from the axis to the foot, 55 + 55, Ø40 and Ø50
    fin(30);
    const mb = build(vt),
      z = 600;
    const B = bbox(mb, 'Корпус сифона Viega');
    near(B[3] - B[0], 70, 1, 'body width 70');
    near(B[5] - B[2], 125, 1, 'body height 125');
    near(B[4] - B[1], 50, 1, 'body depth 50');
    near(z - B[2], 105, 1, 'the axis of the hose connection is 105 over the foot of the body');
    const O = bbox(mb, 'Выпуск Ø40'),
      R = bbox(mb, 'Раструб Ø50');
    near(O[3] - O[0], 40, 1, 'the outlet Ø40');
    near(B[2] - O[2], 55, 1, 'the outlet 55 long');
    near(R[3] - R[0], 50, 1, 'the socket Ø50');
    near(O[2] - R[2], 55, 1, 'the socket 55 long');
    // --- 2. the sleeve by the finish: 20–60 mm, the rosette on the finished face
    for (const [t, L] of [[20, 20], [30, 30], [60, 60], [10, 20], [75, 60]]) {
      fin(t);
      const g = vtGeo(vt);
      near(g.L, L, 0.01, 'sleeve for the finish ' + t);
      ok(g.ok === t <= 60, 'in range (the niche is closed by the program: only a finish over 60 is a fault) ' + t);
      near(bbox(build(vt), 'Розетка (нерж.)')[1], t, 0.01, 'the rosette stands on the finished face ' + t);
    }
    fin(0);
    near(vtGeo(vt).L, 20, 0.01, 'a wall without a finish: the closing layer 20 = the shortest sleeve');
    near(vtGeo(vt).dy, -20, 0.01, 'the body sinks by 20 mm so that the layer is flush with the face');
    near(wallNiches(gb).find(n => n.id === vt.id).depth, 75, 1, 'the niche is deeper: 20 + body 50 + 5');
    const msg = () => validate().filter(i => i.id === vt.id && /толщина облицовки/i.test(i.msg));
    fin(30);
    ok(!msg().length, 'finish 30: no remark: ' + msg().map(i => i.msg));
    fin(12);
    ok(!msg().length, 'finish 12 mm (not drawn): the program closes the niche with a 20 mm layer, no remark: ' + msg().map(i => i.msg));
    fin(70);
    ok(msg().length === 1 && /70 мм вне 20–60/.test(msg()[0].msg), 'finish 70 mm: the remark');
    fin(30);
    // --- 3. the niche of the wall: 80 × 245 (down to the foot of the socket) × 55 from the structural face
    const nz = () => wallNiches(gb).filter(n => n.id === vt.id);
    const ni = nz();
    ok(ni.length === 1, 'the niche of the trap: ' + ni.length);
    near(ni[0].x1 - ni[0].x0, 80, 1, 'niche width 80 (body 70 + play)');
    near(ni[0].z1 - ni[0].z0, 245, 1, 'niche height 245');
    near(ni[0].depth, 55, 1, 'niche depth 55 (body 50 + play)');
    ok(ni[0].z0 < z - 105 - 110 + 1 && ni[0].z1 > z + 20, 'the niche holds the body and the outlet');
    // --- 4. the port at the foot of the socket, DN50, in the body of the wall
    const ps = portsOf(vt);
    ok(ps.length === 1 && ps[0].s === 'k' && ps[0].d === 50, 'one drain port DN50: ' + JSON.stringify(ps));
    near(ps[0].z, R[2] + 0, 1, 'the port at the foot of the socket');
    near(ps[0].p.x, 1000 - 10, 1, 'the port on the axis of the socket');
    // --- 5. the hose of the washer is on the barb; no trap of its own, no hook; without the trap as before
    const wm = fix('washer', 1000, { water: 'ch' });
    documentState.docVer++;
    const sp = wmSpots(wm).find(q => q.role === 'k');
    vt.p = P(1000 + sp.x - 0, -100);
    vt.cfg.z = 600;
    documentState.docVer++;
    const bb = vtHoseFor(wm, sp);
    ok(bb, 'the trap beside the point of the drain is found');
    const G = vtGeo(vt);
    near(bb[0], sp.x, 1, 'the hose end over the axis of the trap');
    near(bb[1], G.yE, 1, 'the hose end at the elbow');
    near(bb[2], 600 + G.zTip + 24, 1, 'the hose end on the barb');
    const hb = new Set(),
      mbw = MB();
    FIXK.washer.build(mbw, wm);
    for (const m of mbw.meshes()) hb.add(m.tag);
    ok(!hb.has('Сифон для стиральной машины') && !hb.has('U-крюк на сифоне') && hb.has('Шланг сливной (гофра)'), 'with the trap: no own trap, no hook: ' + [...hb].join('|'));
    let dmin = 1e9;
    for (const m of mbw.meshes())
      if (m.tag === 'Шланг сливной (гофра)')
        for (let i = 0; i < m.pos.length; i += 3) dmin = Math.min(dmin, Math.hypot(m.pos[i] - bb[0], m.pos[i + 1] - bb[1], m.pos[i + 2] - bb[2]));
    ok(dmin < 14, 'the hose ends on the barb: ' + dmin);
    S.ents.splice(S.ents.indexOf(vt), 1);
    documentState.docVer++;
    const hb2 = new Set(),
      mbw2 = MB();
    FIXK.washer.build(mbw2, wm);
    for (const m of mbw2.meshes()) hb2.add(m.tag);
    // since 2026-12-05 the siphon of the machine is the model Alca APS6 (test 810): the old box and the U-hook are gone, the hose is pushed on the barb of its elbow
    ok(!hb2.has('Сифон для стиральной машины') && !hb2.has('U-крюк на сифоне') && hb2.has('Шланг сливной (гофра)'), 'without the Viega trap: no old box and hook, the hose stays');
    // --- 6. the spec and the other models are not changed
    const vt2 = fix('vtrap', 3000, {});
    ok(JSON.stringify(FIXK.vtrap.spec(vt2)) === JSON.stringify([['vt636364', 'Viega сифон встраиваемый для стиральной / посудомоечной машины, арт. 636364', 1, 'шт']]), 'spec');
    for (const v of ['5636.1', '102593']) {
      const e = fix('vtrap', 4000, { v });
      build(e);
      ok(portsOf(e).length === 1, 'the model ' + v + ' is built');
    }
    ok(/по чертежу производителя/.test(vtOf(vt2).note), 'the note says the sizes are by the drawing');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
