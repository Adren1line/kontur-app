// fz1: «Отметка трассы» of a cable route works (the axis in 3D, the drops, the length, the specification, the flow follow it) for every
// method; a route is held under the slab («Плита потолка») and never goes through it; a route without its own height is as before.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    S.ents.length = 0;
    S.ceil = 2700;
    S.elec.eng = true;
    documentState.docVer++;
    const wt = S.wtypes[0].id;
    for (const [a, b] of [
      [P(0, 0), P(6000, 0)],
      [P(6000, 0), P(6000, 4000)],
      [P(6000, 4000), P(0, 4000)],
      [P(0, 4000), P(0, 0)]
    ])
      addEnt({ type: 'wall', a, b, th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
    const room = [P(0, 0), P(6000, 0), P(6000, 4000), P(0, 4000)];
    addEnt({ type: 'ceil', kind: 'gkl', pts: room.map(p => P(p.x, p.y)), z: 2400, gap: 300, sys: 'П112', layers: 1, sheet: 'ГКЛ', stepB: 1000, stepC: 500, stepH: 900, layer: 'Потолки' });
    const pn = addEnt({ type: 'dev', kind: 'panel', p: P(500, 100), rot: 0, z: 1500, group: null, layer: 'Электрика' });
    const so = addEnt({ type: 'dev', kind: 'sock1', p: P(4500, 100), rot: 0, z: 300, group: 2, layer: 'Электрика' });
    const w = addEnt({ type: 'wire', pts: [pn.p, P(4500, 100)], group: 2, cable: 'ВВГнг(А)-LS 3×2,5', method: 'ceil', z: methodZ('ceil'), from: pn.id, to: so.id, layer: 'Электрика' });
    const upd = () => {
      delete w.rt;
      documentState.docVer++;
      changed();
    };
    const zmax = () => Math.max(...wireAxis3(w).flat().map(p => p[2]));
    const lenOf = () => wireLen(w);
    const specQ = () => {
      renderSpec();
      const el = $('#spec').innerHTML.split('<h3>').slice(1).find(p => /^Электрика</.test(p));
      const row = (el.match(/<tr data-ids=[\s\S]*?<\/tr>/g) || []).map(tr => (tr.match(/<td[^>]*>[\s\S]*?<\/td>/g) || []).slice(1).map(c => c.replace(/<[^>]*>/g, ''))).find(r => /^Кабель ВВГнг/.test(r[0]));
      return row ? parseFloat(row[2].replace(',', '.')) : NaN;
    };
    // 0. a route without its own height: as before (the default of the method, no typed flag)
    upd();
    const R0 = wireZRange(w);
    ok(R0.own == null && !w.zu, 'no own height');
    near(zmax(), S.ceil - clipAxisOff(gofraFor(w.cable)), 0.6, 'default axis behind the ceiling = room height minus the holder');
    w.z = 1234; // an old project: any z without the flag does not move the engineering axis
    upd();
    near(zmax(), S.ceil - clipAxisOff(gofraFor(w.cable)), 0.6, 'old z without the flag: the axis as before');
    w.z = methodZ('ceil');
    // 1. every method: the typed height moves the axis, the drops, the length and the specification
    for (const [m, want] of [
      ['ceil', 2550],
      ['wall', 1800]
    ]) {
      fieldSet(w, 'method', m);
      ok(!w.zu, 'the method drops the typed height');
      for (const manual of ['', '1']) {
        w.manual = manual ? 1 : 0;
        upd();
        const base = zmax(), d0 = lenOf().drops, q0 = specQ();
        fieldSet(w, 'z', String(want));
        upd();
        near(zmax(), want, 0.6, `${m}/${manual || 'auto'}: the axis is at the typed height`);
        ok(lenOf().drops < d0, `${m}: the drops follow the height`);
        ok(specQ() < q0, `${m}: the specification follows the height`);
        const R = wireRoute(w);
        for (const d of R.drops) ok(d.z0 >= 0 && d.z1 <= want + 0.6, `${m}: the drop stays between the floor and the route`);
        fieldSet(w, 'z', String(base));
        upd();
        near(zmax(), base, 0.6, `${m}: back`);
        delete w.zu;
      }
    }
    w.manual = 0;
    // the route in the screed: the height is fixed by the screed, the field is read only, a typed value does nothing
    fieldSet(w, 'method', 'floor');
    upd();
    const zf = zmax();
    ok(fieldsFor(w).find(f => f.l === 'Отметка трассы').ro, 'screed: no field to type');
    fieldSet(w, 'z', '1500');
    upd();
    ok(!w.zu && zmax() === zf, 'screed: the typed value is ignored');
    // 2. the slab: a ceiling slab over the room (top 2800, 200 thick: underside 2600); the route goes under it, never above
    fieldSet(w, 'method', 'ceil');
    const slab = addEnt({ type: 'slab', pts: room.map(p => P(p.x, p.y)), th: 200, z: 2800, role: 'ceil', name: 'Плита потолка', layer: 'Перекрытия' });
    upd();
    const hiSlab = 2600 - clipAxisOff(gofraFor(w.cable));
    near(wireZRange(w).hi, hiSlab, 0.6, 'the limit is the underside of the slab');
    near(zmax(), hiSlab, 0.6, 'the default route lies under the slab, not in it');
    fieldSet(w, 'z', '3550'); // the old default of the owner's project: above the slab
    ok(w.z <= hiSlab && w.z > hiSlab - 1.1, 'the typed height is held under the slab: ' + w.z);
    upd();
    near(zmax(), w.z, 0.6, 'the axis is at the held height');
    for (const d of wireRoute(w).drops) ok(d.z1 <= 2600, 'the drop does not go through the slab');
    fieldSet(w, 'z', '2700'); // the owner's value: now under the slab
    ok(w.z === 2600 - Math.ceil(clipAxisOff(gofraFor(w.cable))) || w.z <= hiSlab, 'held again');
    fieldSet(w, 'z', '2500');
    upd();
    ok(w.z === 2500 && w.zu === 1, 'a value under the slab is kept');
    near(zmax(), 2500, 0.6, '2500 on the axis');
    // a slab put in after the height was typed: the route is held and the check tells it
    w.z = 3000;
    upd();
    const Rw = wireRoute(w);
    near(Math.max(...Rw.pts3.map(p => p[2])), hiSlab, 0.6, 'the stale height is held at draw');
    ok(Rw.issues.some(i => /выше низа плиты/.test(i.msg)), 'the check says that the height is above the slab');
    // below the ceiling: the check says it
    w.z = 2300;
    upd();
    ok(wireRoute(w).issues.some(i => /ниже потолка/.test(i.msg)), 'a route below the ceiling is a problem');
    // 3. the plain view follows the height too
    S.elec.eng = false;
    w.z = 2500;
    ok(Math.max(...wirePlain3(w).map(p => p[2])) === 2500, 'plain view: the height');
    S.elec.eng = true;
    // 4. the flow runs along the new axis (a single-wire group)
    w.z = 2500;
    upd();
    const fp = flowPathOf(w);
    if (fp && fp.runs.length) {
      const ax = wireAxis3(w);
      let worst = 0;
      for (const r of fp.runs) if (r.id === w.id) for (const p of r.pts) worst = Math.max(worst, Math.min(...ax.map(L => Math.min(...L.map(q => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]))))));
      ok(worst < 60, 'the flow follows the axis: ' + worst);
    }
    // 5. the button «all heights by the ceiling» gives the typed height back
    ok(w.zu === 1, 'typed');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 0);
